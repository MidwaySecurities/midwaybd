// Withdrawal Date Calculator: pure date logic. No React, no clock, no network. Everything it knows comes from withdraw-date-rules.json.
// Dates are ISO strings (YYYY-MM-DD) in Bangladesh time and are handled in UTC, so the result never depends on the visitor's time zone.
//
// Rules (owner decisions, 4 Dec 2026):
//   1. Sale proceeds settle N DSE trading days after the sale date (A, B, N: 2; Z: 3). The time of day of the sale does not matter.
//   2. A client may place the withdrawal request on the working day before settlement. The transfer goes out on the settlement day.
//   3. RTGS (Tk 1 lakh or more) arrives the same working day it is sent; BEFTN (below Tk 1 lakh) the next working day.
//   4. If banks are closed the DSE is closed, so one calendar (DSE holidays + Friday and Saturday) is used for trading, settlement and banks.
//   5. Outside the loaded calendar, or where a rule is not confirmed, the calculator says "check with us" and gives no date.

export class OutOfCalendar extends Error {}
const MS = 86400000;
export const toDate = (iso) => new Date(iso + "T00:00:00Z");
export const toISO = (d) => d.toISOString().slice(0, 10);
export const addDays = (iso, n) => toISO(new Date(toDate(iso).getTime() + n * MS));
export const weekday = (iso) => toDate(iso).getUTCDay();
export const isISO = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(toDate(s)) === s;
export const toBnDigits = (x) => String(x).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
export const fromBnDigits = (x) => String(x).replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d));
const toMinutes = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/**
 * Number, date, money and time wording for one language, from the content file's `labels` (weekdays, months, currency, digits...).
 * English: "Thursday, 17 December 2026", "Tk 2,50,000", "2:00 PM". Bangla (labels.bnDigits): Bangla digits, ৳, "দুপুর ২:০০টা".
 */
export function makeLocale(labels) {
  const num = (x) => (labels.bnDigits ? toBnDigits(x) : String(x));
  const unit = (n, key) => labels[key][n === 1 ? 0 : 1];
  return {
    num,
    long: (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${labels.weekdays[weekday(iso)]}, ${num(d)} ${labels.months[m - 1]} ${num(y)}`; },
    money: (n) => labels.currency + num(Number(n).toLocaleString("en-IN")),
    days: (n, dse = false) => `${num(n)} ${unit(n, dse ? "dseDay" : "day")}`,
    time: (hhmm) => {
      const [h, m] = hhmm.split(":").map(Number), h12 = h % 12 || 12, mm = String(m).padStart(2, "0");
      if (!labels.timePeriods) return `${h12}:${mm} ${h >= 12 ? labels.pm : labels.am}`;
      const period = labels.timePeriods.filter(([from]) => h >= from).pop()[1];
      return `${period} ${num(h12)}:${num(mm)}${m === 0 ? labels.timeSuffix || "" : ""}`;
    },
  };
}

/** Current date and minutes since midnight in Bangladesh time. Pass a Date to test. */
export function bdNow(rules, d = new Date()) {
  const t = new Date(d.getTime() + rules.utcOffsetMinutes * 60000);
  return { date: toISO(t), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

/** Working-day calendar built from the rules file. Every lookup outside the loaded calendar throws OutOfCalendar. */
export function makeCalendar(rules, lang = "en") {
  const { coveredFrom, coveredTo, holidays } = rules.calendar;
  const byDay = new Map();
  for (const h of holidays) {
    for (let d = h.from; d <= (h.to || h.from); d = addDays(d, 1)) {
      const names = byDay.get(d) || [];
      const nm = (lang === "bn" && h.bn) || h.name; // holiday names carry a Bangla spelling in `bn`
      if (!names.includes(nm)) names.push(nm);
      byDay.set(d, names);
    }
  }
  const covered = (iso) => iso >= coveredFrom && iso <= coveredTo;
  const day = (iso) => {
    if (!covered(iso)) throw new OutOfCalendar(iso);
    const weekend = rules.weekend.includes(weekday(iso));
    const names = byDay.get(iso);
    return { iso, weekend, holiday: names ? names.join(" / ") : null, working: !weekend && !names };
  };
  const isWorking = (iso) => day(iso).working;
  const nextWorking = (iso, n = 1) => { let d = iso; for (let i = 0; i < n; i++) { do { d = addDays(d, 1); } while (!isWorking(d)); } return d; };
  const prevWorking = (iso, n = 1) => { let d = iso; for (let i = 0; i < n; i++) { do { d = addDays(d, -1); } while (!isWorking(d)); } return d; };
  const onOrAfter = (iso) => (isWorking(iso) ? iso : nextWorking(iso));
  return { day, isWorking, nextWorking, prevWorking, onOrAfter, covered, coveredFrom, coveredTo };
}

/** Settlement days for a trade: { days } or { days: null, reason } when no confirmed rule applies. */
export function settlementDays(rules, category, tradeIso, spot = false) {
  const rule = rules.settlement.filter((r) => r.from <= tradeIso).sort((a, b) => (a.from < b.from ? 1 : -1))[0];
  if (!rule) return { days: null, reason: "norule" };
  const n = spot ? rule.spotDays : rule.days[category];
  return n == null ? { days: null, reason: "unconfirmed", note: rule.note } : { days: n };
}

export const railById = (rules, id) => rules.rails.find((r) => r.id === id);
/** The transfer type for an amount: the rail with the highest minAmount the amount reaches, else the rail with no minimum. */
export const railForAmount = (rules, amount) =>
  rules.rails.filter((r) => r.minAmount != null && amount >= r.minAmount).sort((a, b) => b.minAmount - a.minAmount)[0] || rules.rails.find((r) => r.minAmount == null);

/**
 * input: { mode: "sale", saleDate, category, spot }  or  { mode: "account", requestDate }, each with amount (Tk). Without an amount both transfer types are returned.
 * now:   { date, minutes }  (Bangladesh time; see bdNow).  lang: "en" or "bn" (only changes holiday names).
 * Returns { status: "ok" | "check" | "closed" | "invalid", ... }.
 *   ok: tradeDate, settlementDays, settlementDate, requestFrom, requestOpen, requestDay, transferDate, settled, rows[{rail, status, date, isToday}], skipped[{name, from, to}]
 *   closed: saleDate was not a trading day ({ why: "weekend" | "holiday", name })
 *   check: calendar or rule cannot answer ({ why: "calendar" | "unconfirmed" })
 *   invalid: { why: "date" | "future" | "past" | "category" | "amount" }
 */
export function calculate(rules, input, now, lang = "en") {
  const cal = makeCalendar(rules, lang);
  const cutoff = toMinutes(rules.request.requestCutoff);
  // The day a request placed on `iso` is acted on: a closed day moves to the next working day; today after the request cut-off counts as tomorrow's.
  const effective = (iso) => {
    let d = cal.onOrAfter(iso);
    if (iso === now.date && d === iso && now.minutes >= cutoff) d = cal.nextWorking(iso);
    return d;
  };
  if (input.amount != null && !(input.amount > 0)) return { status: "invalid", why: "amount" };
  const rails = input.amount == null ? rules.rails : [railForAmount(rules, input.amount)];
  try {
    let core;
    if (input.mode === "sale") {
      const { saleDate: T, category } = input;
      if (!isISO(T)) return { status: "invalid", why: "date" };
      if (!rules.categories.includes(category)) return { status: "invalid", why: "category" };
      if (T > now.date) return { status: "invalid", why: "future" };
      const d = cal.day(T);
      if (!d.working) return { status: "closed", why: d.holiday ? "holiday" : "weekend", name: d.holiday, saleDate: T };
      const sd = settlementDays(rules, category, T, !!input.spot);
      if (sd.days == null) return { status: "check", why: sd.reason, note: sd.note };
      const S = cal.nextWorking(T, sd.days);
      const E = cal.prevWorking(S, rules.request.workingDaysBeforeSettlement);
      const requestDay = effective(now.date > E ? now.date : E);
      core = { mode: "sale", tradeDate: T, category, spot: !!input.spot, settlementDays: sd.days, settlementDate: S, requestFrom: E, requestOpen: E <= now.date, requestDay, transferDate: requestDay > S ? requestDay : S, settled: S <= now.date, from: addDays(T, 1) };
    } else {
      const R = input.requestDate;
      if (!isISO(R)) return { status: "invalid", why: "date" };
      if (R < now.date) return { status: "invalid", why: "past" };
      const requestDay = effective(R);
      core = { mode: "account", requestDate: R, requestDay, transferDate: requestDay, from: addDays(R, 1) };
    }
    // Each transfer type is worked out on its own, so one can be dated while the other still needs a check.
    const rows = rails.map((r) => {
      try {
        const date = r.workingDaysAfterTransfer ? cal.nextWorking(core.transferDate, r.workingDaysAfterTransfer) : core.transferDate;
        return { rail: r.id, status: "ok", date, isToday: date === now.date };
      } catch (e) { if (e instanceof OutOfCalendar) return { rail: r.id, status: "check", why: "calendar" }; throw e; }
    });
    const last = rows.filter((r) => r.status === "ok").map((r) => r.date).sort().pop() || core.transferDate;
    const skipped = [];
    for (let d = core.from; d <= last && cal.covered(d); d = addDays(d, 1)) {
      const x = cal.day(d);
      if (!x.holiday || x.weekend) continue; // a holiday that falls on Friday or Saturday changes nothing
      const prev = skipped[skipped.length - 1];
      if (prev && prev.name === x.holiday) prev.to = d; else skipped.push({ name: x.holiday, from: d, to: d }); // a week-long holiday is one entry
    }
    const { from, ...rest } = core;
    return { status: "ok", ...rest, rows, skipped };
  } catch (e) {
    if (e instanceof OutOfCalendar) return { status: "check", why: "calendar" };
    throw e;
  }
}

/** Text values the page copy uses, derived from the rules in one language (a test checks each content file's `values` matches this). */
export function valuesFromRules(rules, loc) {
  const s = rules.settlement.filter((r) => Object.keys(r.days).length).sort((a, b) => (a.from < b.from ? 1 : -1))[0];
  const t1 = rules.settlement.find((r) => !Object.keys(r.days).length);
  return {
    settleAbn: loc.num(s.days.A),
    settleZ: loc.num(s.days.Z),
    spotDaysText: loc.days(s.spotDays),
    rtgsMin: loc.money(railById(rules, "RTGS").minAmount),
    calendarTo: loc.long(rules.calendar.coveredTo),
    cutoff: loc.time(rules.request.requestCutoff),
    t1Date: t1 ? loc.long(t1.from) : "",
  };
}
