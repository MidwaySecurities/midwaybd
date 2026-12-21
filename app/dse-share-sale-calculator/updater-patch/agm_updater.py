#!/usr/bin/env python3
"""End-of-day updater for the DSE AGM / EGM / IPO calendar (v1.7).

Run once after the DSE session closes (about 15:00 Dhaka time) on every trading day (Sun-Thu).
It rebuilds the data file the calendar imports (dseAgmData.js), validates it, backs up the old one,
and optionally runs a deploy command so the website picks it up.
v1.7 (21 Dec 2026): the same run also writes dseSaleData.js for the DSE Share Sale Calculator: every DSE equity
(code, name, category, sector) from the live snapshot, plus each company's record dates and the DSE holidays.

    python agm_updater.py                 # full run, writes the file named in config.json
    python agm_updater.py --dry-run       # full run, writes only to ./out/, never touches the site
    python agm_updater.py --from-fixtures # offline self-test using tests/fixtures (no network)
    python agm_updater.py --force         # run even on a Fri/Sat or when nothing changed

Requires: python 3.9+, playwright (pip install playwright && playwright install chromium), pdfplumber.
"""
import argparse, urllib.parse, datetime as dt, json, logging, os, re, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from derive import derive, iso_of, MI  # noqa: E402

log = logging.getLogger("agm")
SITE = "https://www.dse.com.bd"
PDF_URL = "https://old.dsebd.org/Company_AGM_EGM.pdf"
DEFAULTS = {
    "output_js": os.path.join(HERE, "out", "dseAgmData.js"),  # point this at the website repo file
    "output_sale_js": "",                                     # DSE Share Sale Calculator data; empty = dseSaleData.js beside output_js
    "min_securities": 300,                                    # fewer equities than this from the snapshot = keep the previous list
    "deploy_command": "",                                      # e.g. "git -C /srv/site add -A && git -C /srv/site commit -m agm-data && git -C /srv/site push"
    "keep_backups": 14,
    "min_rows": 100,
    "max_row_drop_pct": 15,
    "min_match_pct": 80,
    "headless": True,
}


# ───────────────────────── helpers ─────────────────────────
def load_config(path):
    cfg = dict(DEFAULTS)
    if os.path.exists(path):
        cfg.update(json.load(open(path)))
    return cfg


def dhaka_now():
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=6)))


def parse_trade_time(s):
    m = re.match(r"([A-Za-z]{3})[a-z]* (\d{1,2}), (\d{4})", s or "")
    return f"{m[3]}-{MI[m[1].lower()] + 1:02d}-{int(m[2]):02d}" if m else None


def norm_name(n):
    n = n.replace("\\u0026", "&").replace("&amp;", "&").lower().replace("&", " and ")
    n = re.sub(r"[^a-z0-9 ]", " ", n)
    n = re.sub(r"\b(plc|ltd|limited|company|co|and)\b", " ", n)
    return re.sub(r"\s+", " ", n).strip()


# ───────────────────────── PDF rows ─────────────────────────
HEAD_PATTERNS = [("name", r"company|name"), ("ye", r"year\s*end|financial"), ("purpose", r"purpose|dividend|agenda"),
                 ("meet", r"(agm|egm|meeting).*date|date.*(agm|egm|meeting)|meeting"), ("rec", r"record"), ("venue", r"venue|place"), ("time", r"time")]


def _colmap(header):
    """Map logical columns to indices from a header row; None if the header is not recognisable."""
    idx, used = {}, set()
    for key, pat in HEAD_PATTERNS:
        for i, h in enumerate(header):
            if i not in used and re.search(pat, h, re.I):
                idx[key] = i
                used.add(i)
                break
    return idx if {"name", "purpose", "rec"} <= set(idx) else None


def parse_pdf(path):
    """Corporate-actions PDF -> (rows, last_updated_iso). Row = [page, company, yearEnd, purpose, meeting, record, venue, time].
    Header-driven; falls back to the last 7 columns when a table has no header (continued pages). Continuation lines
    (blank company cell) are merged into the previous row."""
    import pdfplumber
    rows, updated, cmap = [], None, None
    with pdfplumber.open(path) as pdf:
        for pn, page in enumerate(pdf.pages, 1):
            if pn == 1:
                m = re.search(r"Last\s*Updated\s*[:\-]?\s*(\d{1,2}-[A-Za-z]{3}-\d{2,4})", page.extract_text() or "", re.I)
                if m:
                    updated = iso_of(re.sub(r"-(\d{4})$", lambda x: "-" + x[1][2:], m[1]))
            for tbl in page.extract_tables():
                for cells in tbl:
                    c = [re.sub(r"\s+", " ", (x or "")).strip() for x in cells]
                    hm = _colmap(c)
                    if hm:
                        cmap = hm
                        continue
                    if cmap is None:
                        cmap = {k: i for i, k in enumerate(["name", "ye", "purpose", "meet", "rec", "venue", "time"], max(0, len(c) - 7))}
                    get = lambda k: c[cmap[k]] if k in cmap and cmap[k] < len(c) else ""  # noqa: E731
                    rec = [get("name"), get("ye"), get("purpose"), get("meet"), get("rec"), get("venue"), get("time")]
                    if not rec[0]:
                        if rows and any(rec):
                            for k in range(1, 7):
                                if rec[k]:
                                    rows[-1][k + 1] = (rows[-1][k + 1] + " " + rec[k]).strip()
                        continue
                    rows.append([pn] + rec)
    rows = [r for r in rows if not re.search(r"record date information|agm/egm and record|^last\s*updated", r[1], re.I)]  # page-title lines
    return rows, updated


def match_name(name, by_name):
    """Exact normalised match, else a unique prefix match (DSE's PDF sometimes cuts a long name short,
    e.g. "Apex Weaving and" for "Apex Weaving and Finishing Mills Ltd.")."""
    n = norm_name(name)
    if n in by_name:
        return by_name[n]
    if len(n.split()) >= 2:
        hits = {c for k, c in by_name.items() if k.startswith(n + " ")}
        if len(hits) == 1:
            return hits.pop()
    return None


PDF_URLS = [PDF_URL, "https://www.dsebd.org/Company_AGM_EGM.pdf", "https://dsebd.org/Company_AGM_EGM.pdf",
            "http://old.dsebd.org/Company_AGM_EGM.pdf", "http://www.dsebd.org/Company_AGM_EGM.pdf"]


def _try_pdf(ctx, url):
    """One attempt at one URL. Strict TLS first, then (only on a certificate error) without certificate checks."""
    try:
        r = ctx.request.get(url, timeout=60000)
    except Exception as e:  # noqa: BLE001
        if "certificate" not in str(e).lower() and "ssl" not in str(e).lower():
            raise
        log.warning("TLS check failed for %s; retrying this one public file without certificate verification", url)
        loose = ctx.browser.new_context(ignore_https_errors=True)
        try:
            r = loose.request.get(url, timeout=60000)
            if not r.ok:
                raise RuntimeError(f"HTTP {r.status}")
            return r.body()
        finally:
            loose.close()
    if not r.ok:
        raise RuntimeError(f"HTTP {r.status}")
    return r.body()


def fetch_pdf(ctx, dest, local_pdf=None):
    """Get the public AGM/EGM PDF. Order: --pdf file you supply; the live download (several hosts, 3 rounds with
    pauses, because old.dsebd.org often times out); finally the last PDF that downloaded successfully (cached next
    to this script) so the daily run still completes, with a loud warning. The parsed result is validated either way."""
    cache = os.path.join(HERE, "last_good_agm.pdf")
    if local_pdf:
        data = open(local_pdf, "rb").read()
        if not data.startswith(b"%PDF"):
            raise RuntimeError(f"{local_pdf} is not a PDF")
        open(dest, "wb").write(data)
        log.info("Using PDF supplied with --pdf: %s", local_pdf)
        return dest
    errors = []
    for rnd in range(3):
        for url in PDF_URLS:
            try:
                data = _try_pdf(ctx, url)
                if not data.startswith(b"%PDF"):
                    raise RuntimeError("not a PDF")
                open(dest, "wb").write(data)
                shutil.copyfile(dest, cache)
                return dest
            except Exception as e:  # noqa: BLE001
                errors.append(f"{url}: {str(e).splitlines()[0]}")
                log.warning("PDF download failed (%s): %s", url, str(e).splitlines()[0])
        if rnd < 2:
            log.info("Waiting 20 s before trying again (round %d of 3)...", rnd + 2)
            time.sleep(20)
    if os.path.exists(cache) and "--allow-stale-pdf" in sys.argv:
        age = (time.time() - os.path.getmtime(cache)) / 86400
        log.warning("DSE PDF unreachable. Using the cached copy from %.1f day(s) ago (--allow-stale-pdf).", age)
        shutil.copyfile(cache, dest)
        return dest
    raise RuntimeError("Could not download the DSE AGM/EGM PDF from any address (this is a network problem between your PC and "
                       "old.dsebd.org, not a script bug). Try: open https://old.dsebd.org/Company_AGM_EGM.pdf in your browser; if it "
                       "opens, save it and run  python agm_updater.py --pdf path\\to\\Company_AGM_EGM.pdf . Otherwise wait and re-run, "
                       "or add --allow-stale-pdf to reuse the last good copy. Last errors: " + " | ".join(errors[-3:]))


# ───────────────────────── market pack ─────────────────────────
def build_pack(page, rows, today_iso, workers=1):
    from browser_js import COMPANY_JS, ARCHIVE_JS, SNAPSHOT_JS
    snap = page.evaluate(SNAPSHOT_JS)
    prices_as_of = parse_trade_time(snap["tradeTime"]) or today_iso
    # equities only (assetType EQ; the live feed also lists mutual funds and a corporate bond); they have no AGM rows. Fall back to all if the feed changes shape.
    codes = [r["code"] for r in snap["rows"] if r.get("type") == "EQ"] or [r["code"] for r in snap["rows"]]
    log.info("snapshot: %d instruments, session %s", len(codes), prices_as_of)
    wanted = {norm_name(r[1]): r[1] for r in rows}
    fin, by_name, names = {}, {}, {}
    # company pages: one fetch per instrument, 3 retries
    for i, code in enumerate(codes):
        for attempt in range(3):
            try:
                d = page.evaluate(COMPANY_JS, code)
                break
            except Exception as e:  # noqa: BLE001
                d = None
                time.sleep(1 + attempt)
        if d and d.get("name"):
            fin[code] = d["fin"]
            by_name[norm_name(d["name"])] = code
            names[code] = d["name"]
        if i % 50 == 0:
            log.info("company pages %d/%d", i, len(codes))
    overrides = {}
    p = os.path.join(HERE, "names_override.json")  # {"PDF company name": "CODE"} for the rare mismatch
    if os.path.exists(p):
        overrides = json.load(open(p))
    res, unmatched = {}, []
    for r in rows:
        name = r[1]
        code = overrides.get(name) or match_name(name, by_name)
        if code and code in fin:
            res[name] = code
        else:
            unmatched.append(name)
    log.info("matched %d / %d companies; unmatched (SME or new): %s", len(res), len(rows), sorted(set(unmatched)))
    # price windows around record dates (day-end archive keeps ~2 years)
    px = {}
    for r in rows:
        name, purpose = r[1], r[3]
        code = res.get(name)
        rd = iso_of(_nd(r[5]))
        if not code or not rd or rd > prices_as_of or re.search(r"no dividend", purpose, re.I) or not re.search(r"\d\s*%", purpose):
            continue
        if f"{name}|{rd}" in px:
            continue
        d0 = dt.date.fromisoformat(rd)
        arr = page.evaluate(ARCHIVE_JS, [code, str(d0 - dt.timedelta(days=12)), str(d0 + dt.timedelta(days=16))])
        if arr:
            px[f"{name}|{rd}"] = [f"{d},{c},{1 if d == rd else 0}" for d, c in arr]
    return {"res": res, "fin": fin, "px": px, "securities": securities_from(snap["rows"], names)}, prices_as_of


def securities_from(snap_rows, names):
    """Every DSE equity in the live snapshot as {code, name, cat, sector}, sorted by code (the Share Sale Calculator's share list).
    Name comes from the company page fetched above (the code itself when that page failed). Category is the snapshot's, the freshest."""
    eq = [r for r in snap_rows if r.get("type") == "EQ"] or list(snap_rows)
    out, seen = [], set()
    for r in eq:
        c = r.get("code")
        if not c or c in seen:
            continue
        seen.add(c)
        out.append({"code": c, "name": names.get(c) or c, "cat": r.get("cat"), "sector": r.get("sector")})
    return sorted(out, key=lambda x: x["code"])


def scrape_sme(page, pack, rows):
    """SME board (sme.dsebd.org): fetch company pages for SME codes whose names appear in the AGM rows; merge into pack."""
    from browser_js import SME_JS, SME_LIST_JS
    page.goto("https://sme.dsebd.org/sme_company_listing.php", wait_until="domcontentloaded", timeout=90000)
    codes = page.evaluate(SME_LIST_JS)
    by_name = {}
    for code in codes:
        try:
            d = page.evaluate(SME_JS, code)
        except Exception as e:  # noqa: BLE001
            log.warning("SME %s failed: %s", code, e)
            continue
        if d and d.get("name"):
            pack["fin"][code] = d["fin"]
            by_name[norm_name(d["name"])] = code
    n = 0
    for r in rows:
        code = match_name(r[1], by_name)
        if code and r[1] not in pack["res"]:
            pack["res"][r[1]] = code
            n += 1
    log.info("SME: %d codes listed, %d AGM rows matched", len(codes), n)


def _nd(s):
    from derive import norm_date
    return norm_date((s or "").strip())


# ───────────────────────── IPO ─────────────────────────
DATE_KEYS = {
    "subStart": ("subStart", "subscriptionStart", "subscriptionOpen", "openDate", "startDate", "subscriptionFrom", "from"),
    "subEnd": ("subEnd", "subscriptionEnd", "subscriptionClose", "closeDate", "endDate", "subscriptionTo", "to"),
    "lottery": ("lottery", "lotteryDate", "drawDate"),
    "listing": ("listing", "listingDate", "tradingStart", "listedOn"),
}


def _iso_any(v):
    if not v:
        return None
    v = str(v).strip()
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
        return v
    m = re.match(r"(\d{1,2})[-/ ]([A-Za-z]{3})[a-z]*[-/ ,]*(\d{2,4})", v)
    if m:
        y = m[3] if len(m[3]) == 4 else "20" + m[3]
        return f"{y}-{MI[m[2].lower()] + 1:02d}-{int(m[1]):02d}"
    m = re.match(r"(\d{1,2})[-/](\d{1,2})[-/](\d{4})", v)
    return f"{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}" if m else None


def scrape_ipo(page):
    """Pipeline from /ipo (draft + current prospectuses minus archived issuers). Dated records are mapped when DSE publishes them;
    unknown shapes are dumped to logs/ for a human to map (see DATE_KEYS)."""
    from browser_js import IPO_JS
    d = page.evaluate(IPO_JS)
    out, seen = [], set()
    archived = set()
    for g in d.get("circulars") or []:
        if re.search(r"archive", g.get("heading") or "", re.I):
            for x in g["documents"]:
                archived.add(norm_name(re.sub(r"\s+[—-]\s+.*$", "", x["title"])))
    href = lambda h: h if h.startswith("http") else SITE + h  # noqa: E731
    for method, v in (d.get("methods") or {}).items():
        for x in v.get("drafts", []):
            n = x["title"].strip()
            if norm_name(n) in archived or norm_name(n) in seen:
                continue
            seen.add(norm_name(n))
            stage = "IPO prospectus" if re.search(r"ipo prospectus", urllib.parse.unquote(x["href"]), re.I) else "Draft prospectus"
            out.append({"name": n, "method": method, "status": stage, "prospectus": href(x["href"])})
    for g in d.get("circulars") or []:
        if re.search(r"current", g.get("heading") or "", re.I):
            for x in g["documents"]:
                n = re.sub(r"\s+[—-]\s+.*$", "", x["title"]).strip()
                if norm_name(n) in archived or norm_name(n) in seen:
                    continue
                seen.add(norm_name(n))
                out.append({"name": n, "method": None, "status": re.sub(r"^.*[—-]\s+", "", x["title"]).strip().capitalize(), "prospectus": href(x["href"])})
    # Book Building (and any method) keeps its documents under named headings, not in "drafts"
    HEAD_OK = re.compile(r"road show|information memorandum|prospectus|bidding|forthcoming", re.I)
    HEAD_NO = re.compile(r"consent letter|company circular|allotment|forms?$|consolidated|registration", re.I)
    LABEL = [(r"road show", "Road show"), (r"information memorandum", "Information memorandum"), (r"red-?herring", "Red-herring prospectus"),
             (r"consent for commencement", "Awaiting bidding consent"), (r"approved for bidding", "Approved for bidding"),
             (r"approved by bsec", "BSEC approved"), (r"extract of prospectus", "Prospectus extract")]
    for method, v in (d.get("methods") or {}).items():
        for g in v.get("headings", []) or []:
            h = g.get("heading") or ""
            if not HEAD_OK.search(h) or HEAD_NO.search(h):
                continue
            label = next((l for p, l in LABEL if re.search(p, h, re.I)), h)
            for x in g.get("documents", []) or []:
                n = re.sub(r"\s+[—-]\s+.*$", "", x["title"]).strip()
                if not n or norm_name(n) in archived or norm_name(n) in seen:
                    continue
                seen.add(norm_name(n))
                out.append({"name": n, "method": method, "status": label, "prospectus": href(x["href"])})
    extra = [k for k in d.get("keys", []) if re.search(r"subscri|upcoming|lottery|cutoff|openIpo|recentlyListed|ipoList", k, re.I)]
    if extra:
        os.makedirs(os.path.join(HERE, "logs"), exist_ok=True)
        fn = os.path.join(HERE, "logs", f"ipo_unmapped_{dt.date.today()}.json")
        json.dump(d, open(fn, "w"), indent=1)
        log.warning("DSE /ipo now exposes new keys %s: raw page data saved to %s. Map them in scrape_ipo()/DATE_KEYS.", extra, fn)
    return out


def apply_ipo_overrides(ipos):
    """ipo_overrides.json: [{"name": "...", "subStart": "2026-12-01", "subEnd": "...", "lottery": "...", "listing": "...", "offerPrice": 10, "size": 500, "remove": false}]
    Lets a human fill dates the moment DSE announces them, before the scraper can read them."""
    p = os.path.join(HERE, "ipo_overrides.json")
    if not os.path.exists(p):
        return ipos
    by = {norm_name(i["name"]): i for i in ipos}
    for o in json.load(open(p)):
        k = norm_name(o["name"])
        if o.get("remove"):
            by.pop(k, None)
            continue
        cur = by.setdefault(k, {"name": o["name"], "method": o.get("method"), "status": "IPO"})
        for f in ("subStart", "subEnd", "lottery", "listing"):
            if o.get(f):
                cur[f] = _iso_any(o[f]) or o[f]
        for f in ("offerPrice", "size", "method", "status", "prospectus"):
            if o.get(f) is not None:
                cur[f] = o[f]
    return sorted(by.values(), key=lambda i: (i.get("subStart") or "9999", i["name"]))



# ───────────────────────── holidays & rights offers ─────────────────────────
def parse_holiday_dates(text, year):
    """'04 February' | '11-12 February' | '17 March - 23 March' | '28 May - 3 June' -> (from_iso, to_iso)."""
    t = re.sub(r"\s+", " ", text.replace("\u2013", "-").replace("\u2014", "-")).strip()
    mon = lambda n: MI[n[:3].lower()] + 1  # noqa: E731
    m = re.fullmatch(r"(\d{1,2}) ([A-Za-z]+)", t)
    if m:
        d = f"{year}-{mon(m[2]):02d}-{int(m[1]):02d}"
        return d, d
    m = re.fullmatch(r"(\d{1,2}) ?- ?(\d{1,2}) ([A-Za-z]+)", t)
    if m:
        return f"{year}-{mon(m[3]):02d}-{int(m[1]):02d}", f"{year}-{mon(m[3]):02d}-{int(m[2]):02d}"
    m = re.fullmatch(r"(\d{1,2}) ([A-Za-z]+) ?- ?(\d{1,2}) ([A-Za-z]+)", t)
    if m:
        return f"{year}-{mon(m[2]):02d}-{int(m[1]):02d}", f"{year}-{mon(m[4]):02d}-{int(m[3]):02d}"
    raise ValueError(f"unrecognised holiday date: {text!r}")


def holidays_from_rows(intro, rows):
    ym = re.search(r"Calendar Year (\d{4})", intro or "")
    year = int(ym[1]) if ym else dhaka_now().year
    out = []
    for r in rows:
        a, b = parse_holiday_dates(r["date"], year)
        out.append({"name": r["name"].strip(), "from": a, "to": b, "moon": bool(r.get("moon"))})
    return out, year


def scrape_holidays(page):
    from browser_js import HOLIDAYS_JS
    d = page.evaluate(HOLIDAYS_JS)
    if not d or not d.get("rows"):
        raise RuntimeError("holiday rows not found")
    hol, year = holidays_from_rows(d.get("intro"), d["rows"])
    if len(hol) < 8:
        raise RuntimeError(f"only {len(hol)} holidays parsed")
    last = max(h["to"] for h in hol)
    return hol, {"year": year, "complete": True, "through": f"{year}-12-31" if last <= f"{year}-12-31" else last}


RIGHTS_SHOW_DAYS = 60


def rights_filter(items, today_iso, seen_path=None):
    """DSE shows no dates on rights-offer documents, so "new" means "not seen before".
    First run: everything on the page is recorded as already seen (old offers stay hidden).
    Later runs: a document is shown for RIGHTS_SHOW_DAYS days after the run that first saw it."""
    seen_path = seen_path or os.path.join(HERE, "rights_seen.json")
    key = lambda r: norm_name(r.get("name") or r.get("title") or r.get("href") or json.dumps(r, sort_keys=True))  # noqa: E731
    first_run = not os.path.exists(seen_path)
    seen = {} if first_run else json.load(open(seen_path, encoding="utf-8"))
    out = []
    for r in items:
        k = key(r)
        if k not in seen:
            seen[k] = "baseline" if first_run else today_iso
        if seen[k] != "baseline" and (dt.date.fromisoformat(today_iso) - dt.date.fromisoformat(seen[k])).days <= RIGHTS_SHOW_DAYS:
            out.append(r)
    json.dump(seen, open(seen_path, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    if first_run:
        log.info("rights offers: %d documents on DSE recorded as already seen; none shown until a new one appears", len(items))
    return out


def scrape_rights(page, today_iso=None):
    from browser_js import RIGHTS_JS
    items = page.evaluate(RIGHTS_JS)
    return rights_filter(items, today_iso or str(dt.date.today()))


def previous_block(path, name):
    """Re-read a previously written JSON-per-line export (HOLIDAYS / RIGHTS) so a failed scrape never blanks the site."""
    try:
        t = open(path, encoding="utf-8").read()
        body = t.split(f"export const {name} = [")[1].split("\n];")[0]
        return [json.loads(x.strip().rstrip(",")) for x in body.strip().split("\n") if x.strip()]
    except Exception:  # noqa: BLE001
        return None


# ───────────────────────── output ─────────────────────────
def js(v):
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def render(RAW, MARKET, IPO, source, HOLIDAYS=None, HOL_META=None, RIGHTS=None):
    head = (
        "// Generated by agm_updater.py: do not edit by hand.\n"
        f"// Source: DSE \"Company's AGM/EGM and Record Date Information\" (Last Updated {source['lastUpdated']}); prices of the {source['pricesAsOf']} session; fetched {source['fetched']}.\n"
        "// RAW row: [company, type, group, yearEnd, purpose, meetingRaw, recordRaw, venue, mode, time]; MARKET[i] aligns with RAW[i] (null = no DSE market data).\n"
        "// IPO: {name, method, status, prospectus, subStart, subEnd, lottery, listing, offerPrice, size} (dates ISO; empty until DSE announces).\n"
    )
    out = head + "export const SOURCE = " + json.dumps(source, indent=2) + ";\n\nexport const RAW = [\n"
    out += ",\n".join("  " + js(r) for r in RAW) + "\n];\n\nexport const MARKET = [\n"
    out += ",\n".join("  " + js(m) for m in MARKET) + "\n];\n\nexport const IPO = [\n"
    out += ",\n".join("  " + js(i) for i in IPO) + "\n];\n"
    out += "\n// DSE holiday list (from/to inclusive; moon = subject to moon sighting). Fri/Sat are handled in code.\nexport const HOLIDAYS = [\n"
    out += ",\n".join("  " + js(h) for h in (HOLIDAYS or [])) + "\n];\n"
    out += "export const HOLIDAYS_META = " + js(HOL_META or {"complete": False}) + ";\n"
    out += "\n// Rights offer documents listed on dse.com.bd/companies/right-offers (DSE gives no dates there).\nexport const RIGHTS = [\n"
    out += ",\n".join("  " + js(r) for r in (RIGHTS or [])) + "\n];\n"
    return out


def render_sale(source, securities, RAW, MARKET, HOLIDAYS=None, HOL_META=None):
    """dseSaleData.js for the DSE Share Sale Calculator (slim: no prices). RECORDS row: [code, recordRaw] from the AGM/EGM list,
    for rows matched to a DSE code; the page parses the date text itself ("15-Oct-26 (new)", "(Cancelled)", words)."""
    records = [[m["code"], r[6]] for r, m in zip(RAW, MARKET) if m and m.get("code") and r[6]]
    meta = {"asOf": source.get("pricesAsOf"), "count": len(securities or [])}
    out = (
        "// Generated by agm_updater.py: do not edit by hand. Data for the DSE Share Sale Calculator.\n"
        f"// Securities from the DSE live snapshot ({meta['asOf']}); record dates from DSE's AGM/EGM list (Last Updated {source['lastUpdated']}); fetched {source['fetched']}.\n"
        "export const SOURCE = " + json.dumps(source, indent=2) + ";\n"
        "export const SECURITIES_META = " + js(meta) + ";\n\nexport const SECURITIES = [\n"
        + ",\n".join("  " + js(s) for s in (securities or [])) + "\n];\n\nexport const RECORDS = [\n"
        + ",\n".join("  " + js(r) for r in records) + "\n];\n\nexport const HOLIDAYS = [\n"
        + ",\n".join("  " + js(h) for h in (HOLIDAYS or [])) + "\n];\n"
        "export const HOLIDAYS_META = " + js(HOL_META or {"complete": False}) + ";\n"
    )
    return out


def previous_securities(path):
    """SECURITIES block of the last dseSaleData.js (kept when today's snapshot looks incomplete)."""
    try:
        t = open(path, encoding="utf-8").read()
        body = t.split("export const SECURITIES = [")[1].split("\n];")[0]
        return [json.loads(x.strip().rstrip(",")) for x in body.strip().splitlines() if x.strip()]
    except Exception:  # noqa: BLE001
        return []


def write_sale_file(cfg, target, source, securities, RAW, MARKET, holidays, hol_meta):
    """Writes dseSaleData.js beside the calendar file (or cfg output_sale_js). Never fails the calendar run."""
    sale_target = cfg.get("output_sale_js") or os.path.join(os.path.dirname(target), "dseSaleData.js")
    try:
        if len(securities or []) < cfg.get("min_securities", 300):
            prev = previous_securities(sale_target)
            log.warning("snapshot gave %d equities (min %d): keeping the previous list of %d", len(securities or []), cfg.get("min_securities", 300), len(prev))
            securities = prev or securities
        text = render_sale(source, securities, RAW, MARKET, holidays, hol_meta)
        os.makedirs(os.path.dirname(sale_target), exist_ok=True)
        tmp = sale_target + ".tmp"
        open(tmp, "w", encoding="utf-8").write(text)
        os.replace(tmp, sale_target)
        log.info("wrote %s (%d securities, %d bytes)", sale_target, len(securities or []), len(text))
    except Exception as e:  # noqa: BLE001
        log.error("share sale data not written: %s", e)


def validate(RAW, MARKET, stats, prev_count, cfg):
    errs = []
    n = len(RAW)
    if n < cfg["min_rows"]:
        errs.append(f"only {n} rows (min {cfg['min_rows']})")
    if prev_count and n < prev_count * (1 - cfg["max_row_drop_pct"] / 100):
        errs.append(f"row count fell from {prev_count} to {n}")
    dated = sum(1 for r in RAW if iso_of(r[5]) or iso_of(r[6]))
    if n and dated / n < 0.6:
        errs.append(f"only {dated}/{n} rows have a parseable date")
    non_sme = stats["matched"] + stats["sme"]
    if non_sme and stats["matched"] / non_sme * 100 < cfg["min_match_pct"]:
        errs.append(f"market match {stats['matched']}/{non_sme} below {cfg['min_match_pct']}%")
    bad_types = [r[0] for r in RAW if r[1] not in ("AGM", "EGM")]
    if bad_types:
        errs.append(f"bad type rows: {bad_types[:3]}")
    return errs


def previous_count(path):
    try:
        t = open(path, encoding="utf-8").read()
        return len(re.findall(r'^\s*\["', t.split("export const RAW")[1].split("export const MARKET")[0], re.M))
    except Exception:  # noqa: BLE001
        return 0


def write_atomic(path, text, keep):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path):
        bdir = os.path.join(os.path.dirname(path), "backups")
        os.makedirs(bdir, exist_ok=True)
        shutil.copy2(path, os.path.join(bdir, f"dseAgmData-{dt.datetime.now():%Y%m%d-%H%M%S}.js"))
        for old in sorted(os.listdir(bdir))[:-keep]:
            os.remove(os.path.join(bdir, old))
    tmp = path + ".tmp"
    open(tmp, "w", encoding="utf-8").write(text)
    os.replace(tmp, path)


# ───────────────────────── main ─────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default=os.path.join(HERE, "config.json"))
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--from-fixtures", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--pdf", default=None, help="use this local AGM/EGM PDF instead of downloading")
    ap.add_argument("--allow-stale-pdf", action="store_true", help="if the download fails, reuse the last good PDF")
    a = ap.parse_args()
    os.makedirs(os.path.join(HERE, "logs"), exist_ok=True)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s",
                        handlers=[logging.StreamHandler(), logging.FileHandler(os.path.join(HERE, "logs", f"update-{dt.date.today()}.log"))])
    cfg = load_config(a.config)
    now = dhaka_now()
    if not a.force and not a.from_fixtures and now.weekday() in (4, 5):  # Fri, Sat
        log.info("Dhaka weekend: DSE is closed, nothing to do (use --force to run anyway)")
        return 0
    lock = os.path.join(HERE, ".lock")
    if os.path.exists(lock) and time.time() - os.path.getmtime(lock) < 3 * 3600:
        log.error("another run is in progress (%s)", lock)
        return 2
    open(lock, "w").write(str(os.getpid()))
    try:
        if a.from_fixtures:
            F = os.path.join(HERE, "tests", "fixtures")
            rd = json.load(open(os.path.join(F, "rows.json")))
            rows, pack = rd["rows"], json.load(open(os.path.join(F, "pack2.json")))
            updated, prices_as_of, ipos = None, "2026-11-12", []
            holidays = hol_meta = rights = None
            updated = "2026-11-12"
        else:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as pw:
                br = pw.chromium.launch(headless=cfg["headless"])
                ctx = br.new_context(viewport={"width": 1280, "height": 900})
                page = ctx.new_page()
                page.goto(SITE + "/corporate-actions", wait_until="domcontentloaded", timeout=90000)
                tmp_pdf = os.path.join(HERE, "logs", "Company_AGM_EGM.pdf")
                fetch_pdf(ctx, tmp_pdf, a.pdf)
                rows, updated = parse_pdf(tmp_pdf)
                log.info("PDF: %d rows, last updated %s", len(rows), updated)
                pack, prices_as_of = build_pack(page, rows, str(now.date()))
                try:
                    scrape_sme(page, pack, rows)
                except Exception as e:  # noqa: BLE001
                    log.warning("SME step skipped: %s", e)
                page.goto(SITE + "/ipo", wait_until="domcontentloaded", timeout=90000)
                ipos = scrape_ipo(page)
                holidays = hol_meta = rights = None
                try:
                    page.goto(SITE + "/holidays", wait_until="domcontentloaded", timeout=90000)
                    holidays, hol_meta = scrape_holidays(page)
                except Exception as e:  # noqa: BLE001
                    log.warning("holiday scrape failed (%s): keeping the previous list", e)
                try:
                    page.goto(SITE + "/companies/right-offers", wait_until="domcontentloaded", timeout=90000)
                    rights = scrape_rights(page, str(now.date()))
                except Exception as e:  # noqa: BLE001
                    log.warning("rights-offer scrape failed (%s): keeping the previous list", e)
                br.close()
        RAW, MARKET, stats = derive(rows, pack, prices_as_of)
        ipos = apply_ipo_overrides(ipos)
        source = {"title": "Company's AGM/EGM and Record Date Information", "publisher": "Dhaka Stock Exchange PLC.", "url": SITE + "/corporate-actions",
                  "pdf": PDF_URL, "lastUpdated": updated or prices_as_of, "fetched": str(now.date()), "pricesAsOf": prices_as_of}
        target = os.path.join(HERE, "out", "dseAgmData.js") if (a.dry_run or a.from_fixtures) else cfg["output_js"]
        errs = validate(RAW, MARKET, stats, previous_count(target), cfg)
        log.info("derived %d rows, stats %s, %d IPO entries", len(RAW), stats, len(ipos))
        if errs:
            log.error("VALIDATION FAILED, site data left untouched: %s", "; ".join(errs))
            return 3
        if holidays is None:
            holidays = previous_block(target, "HOLIDAYS")
            hol_meta = None
            try:
                hol_meta = json.loads(re.search(r"export const HOLIDAYS_META = (\{.*?\});", open(target, encoding="utf-8").read(), re.S)[1])
            except Exception:  # noqa: BLE001
                pass
        if rights is None:
            rights = previous_block(target, "RIGHTS")
        text = render(RAW, MARKET, ipos, source, holidays, hol_meta, rights)
        write_sale_file(cfg, target, source, pack.get("securities"), RAW, MARKET, holidays, hol_meta)
        if os.path.exists(target) and not a.force:
            old = open(target, encoding="utf-8").read()
            strip = lambda t: re.sub(r"^//.*\n", "", t, flags=re.M)  # noqa: E731
            if strip(old) == strip(text):
                log.info("no change since last run")
                return 0
        write_atomic(target, text, cfg["keep_backups"])
        log.info("wrote %s (%d bytes)", target, len(text))
        if cfg["deploy_command"] and not (a.dry_run or a.from_fixtures):
            r = subprocess.run(cfg["deploy_command"], shell=True, capture_output=True, text=True, timeout=900)
            log.info("deploy exit %s\n%s%s", r.returncode, r.stdout[-800:], r.stderr[-800:])
            return 0 if r.returncode == 0 else 4
        return 0
    finally:
        if os.path.exists(lock):
            os.remove(lock)


if __name__ == "__main__":
    sys.exit(main())
