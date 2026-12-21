"""Pure transformation: DSE corporate-action rows + market pack -> RAW / MARKET arrays for dseAgmData.js.
Faithful port of the v1.5/v1.6 derive.mjs; tests/test_derive.py checks it against the golden outputs."""
import re

MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MI = {m.lower(): i for i, m in enumerate(MON)}
FM = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def fx(x, n):
    """JS (+x.toFixed(n)) equivalent."""
    v = float(f"{x:.{n}f}")
    return int(v) if v == int(v) and abs(v) < 1e15 else v


def clean(s):
    return re.sub(r"\s+", " ", s or "").strip()


def norm_date(s):
    if not s:
        return s
    m = re.match(r"^(\d{1,2})-(\d{1,2})-(\d{4})(.*)$", s)
    if m:
        return f"{int(m[1])}-{MON[int(m[2]) - 1]}-{m[3][2:]}{m[4]}"
    m = re.match(r"^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})(.*)$", s)
    if m:
        return f"{int(m[1])}-{m[2][0].upper() + m[2][1:].lower()}-{m[3][-2:]}{m[4]}"
    return re.sub(r"\s+", " ", s).strip()


def iso_of(s):
    m = re.match(r"^(\d{1,2})-([A-Za-z]{3})-(\d{2})", s or "")
    if not m:
        return None
    return f"20{m[3]}-{MI[m[2].lower()] + 1:02d}-{int(m[1]):02d}"


def group_of(n):
    s = n.lower()
    if re.search(r"\bbank\b", s):
        return "Bank"
    if re.search(r"life", s):
        return "Life Ins"
    if re.search(r"insurance|reinsurance", s):
        return "Gen Ins"
    if re.search(r"finance|leasing|investment|lanka|ipdc|idlc|phoenix fin|midas|fas fin|premier leasing|gsp|bay leasing|union capital|prime fin|islamic fin|people.s leasing|national housing|delta brac|bd finance|ific|icb", s):
        return "NBFI"
    return "Other"


def _mode(venue, meet):
    low = (venue + " " + meet).lower()
    mode = "Physical"
    if re.search(r"postponed", low):
        mode = "Postponed"
    elif re.search(r"hybrid", low):
        mode = "Hybrid"
    elif re.search(r"digital|virtual|online|bdvirtual|zoom", low) and not re.search(r"physical", low) and not re.search(r"venue:", low):
        mode = "Digital"
    elif re.search(r"notified later|declared later|to be announced|to be notified|^n/a$|^$|later", (venue.lower() + " " + meet.lower())) and not re.search(r"club|hotel|tower|auditorium|centre|center|hall|road", low):
        mode = "TBA"
    if re.search(r"cancel", meet, re.I):
        mode = "Cancelled"
    return mode


def derive(rows, pack, prices_as_of):
    """rows: [[pg, name, yearEnd, purpose, meeting, record, venue, time], ...]
    pack: {res: {name: code}, fin: {code: [face, price, prev, nav, eps, cat, sponsor%, agmDate, yearEndMonth, [[year, eps, nav], ...]]},
           px: {"name|YYYY-MM-DD": ["date,close,nt", ...]}}
    Returns (RAW, MARKET, stats)."""
    RAW, MARKET = [], []
    stats = {"matched": 0, "fyMatch": 0, "withWindow": 0, "sme": 0}
    for r in rows:
        _pg, name, ye, purpose0, meet0, rec0, venue0, time0 = r
        if ye == "EGM":
            ye = ""
        q = re.match(r"^(\d{1,2})-([A-Za-z]{3})-(\d{2})$", ye)
        if q:
            ye = f"{FM[MI[q[2].lower()]]} {int(q[1])}, 20{q[3]}"
        purpose, meet, rec, venue, time = clean(purpose0), clean(meet0), clean(rec0), clean(venue0), clean(time0)
        typ = "AGM" if ye else "EGM"
        mode = _mode(venue, meet)
        meet_n, rec_n = norm_date(meet), norm_date(rec)
        nm = re.sub(r"\s+\.", ".", re.sub(r"\.+$", "", name))
        RAW.append([nm, typ, group_of(name), ye, purpose, meet_n, rec_n, venue[:170], mode, time])

        code = pack["res"].get(name)
        f = code and pack["fin"].get(code)
        if not f:
            MARKET.append(None)
            stats["sme"] += 1
            continue
        stats["matched"] += 1
        face, price, prev, _navL, _epsL, cat, sp, _agm, _yeM, my = f
        cm = re.search(r"(\d+(?:\.\d+)?)\s*%\s*(?:final\s*)?cash", purpose, re.I) or re.search(r"cash\s*dividend\s*@\s*(\d+(?:\.\d+)?)\s*%", purpose, re.I)
        sm = re.search(r"(\d+(?:\.\d+)?)\s*%\s*(?:stock|bonus)", purpose, re.I) or re.search(r"stock\s*dividend\s*@\s*(\d+(?:\.\d+)?)\s*%", purpose, re.I)
        cash = float(cm[1]) if cm else 0.0
        stock = float(sm[1]) if sm else 0.0
        if re.match(r"^\s*(\d+(?:\.\d+)?)\s*%\s*total", purpose, re.I):
            t = re.search(r"\((\d+(?:\.\d+)?)%\s*Cash\s*\+\s*(\d+(?:\.\d+)?)%\s*Bonus", purpose, re.I)
            if t:
                cash, stock = float(t[1]), float(t[2])
        cash, stock = fx(cash, 6), fx(stock, 6)
        has_div = cash > 0 or stock > 0
        _fm = re.search(r"(\d{4})", ye or "")
        fy = int(_fm[1]) if _fm else None
        m = {"code": code, "face": face, "faceFlag": False, "price": price,
             "chg": fx((price / prev - 1) * 100, 2) if prev else None, "cat": cat, "sponsorPct": sp}
        hit = next((x for x in my if x[0] == fy), None)
        if hit:
            m["eps"], m["nav"] = hit[1], hit[2]
            m["epsBasis"] = f"FY{fy} audited"
            m["navYear"] = fy
            stats["fyMatch"] += 1
        else:
            last = my[-1]
            m["eps"], m["nav"] = last[1], last[2]
            m["epsBasis"] = f"FY{last[0]} (latest approved; FY{fy} pending)" if fy else f"FY{last[0]} (latest approved)"
            m["navYear"] = last[0]
        m["pnav"] = fx(price / m["nav"], 2) if m["nav"] > 0 else None
        m["dps"] = fx(cash * face / 100, 4)
        m["stock"], m["cash"] = stock, cash
        excl = bool(re.search(r"(except|excluding|other than|only for general|general (?:public|shareholders)|for general|waived)", purpose, re.I)
                    and re.search(r"(sponsor|director|general)", purpose, re.I))
        m["exclSponsors"] = excl
        matched = hit is not None
        m["payout"] = fx(m["dps"] / m["eps"] * 100, 1) if (matched and m["eps"] > 0 and cash > 0) else None
        m["payoutCo"] = (fx(m["payout"] * (1 - sp / 100), 1) if excl else m["payout"]) if m["payout"] is not None else None
        m["payoutLast"] = fx(m["dps"] / m["eps"] * 100, 1) if (not matched and m["eps"] > 0 and cash > 0) else None
        m["lossLast"] = bool(not matched and m["eps"] <= 0 and has_div)
        m["lossPayer"] = bool(matched and m["eps"] <= 0 and has_div)
        m["indicative"] = not matched
        if not matched:
            if m["payoutLast"] is not None:
                m["payout"] = m["payoutLast"]
                m["payoutCo"] = fx(m["payoutLast"] * (1 - sp / 100), 1) if excl else m["payoutLast"]
            m["lossPayer"] = m["lossLast"]
        rd = iso_of(rec_n)
        w = pack["px"].get(f"{name}|{rd}")
        if w:
            arr = []
            for s in w:
                d, c, n = s.split(",")
                arr.append([d, float(c) if "." in c else int(c), int(n)])
            ri = next((i for i, x in enumerate(arr) if x[0] == rd), -1)
            if ri < 0:
                ri = len([x for x in arr if x[0] <= rd]) - 1
            if ri >= 0:
                ref = arr[ri][1]
                after = arr[ri + 1: ri + 6]
                m["ref"] = ref
                m["px"] = arr[max(0, ri - 5): ri + 6]
                m["nAfter"] = len(after)
                if after:
                    theo = fx((ref - m["dps"]) / (1 + stock / 100), 2)
                    m["theo"] = theo
                    c1, cl = after[0][1], after[-1][1]
                    m["exRaw"] = fx((c1 / ref - 1) * 100, 2)
                    m["exAdj"] = fx((c1 / theo - 1) * 100, 2)
                    m["d5Adj"] = fx((cl / theo - 1) * 100, 2)
                m["yield"] = fx(m["dps"] / ref * 100, 2) if cash > 0 else 0
                m["yBasis"] = "cum close"
                stats["withWindow"] += 1
        if m.get("yield") is None:
            stale = bool(rd) and rd < prices_as_of
            m["yield"] = None if stale else (fx(m["dps"] / price * 100, 2) if cash > 0 else 0)
            m["yBasis"] = "12 Nov price"
        MARKET.append(m)
    return RAW, MARKET, stats
