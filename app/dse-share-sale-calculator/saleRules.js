// DSE Share Sale Calculator: pure logic. No React, no clock, no network.
// Rules come from shared/settlement-rules.json; securities, record dates and holidays come from the corporate calendar's
// daily data file (dseAgmData.js, written by agm_updater.py). Dates are ISO strings (YYYY-MM-DD) in Bangladesh time, handled in UTC.
//
// Rules (owner and Midway Operations, 21 Dec 2026):
//   1. Bought shares can be sold from their settlement day: A, B, N = 2 DSE trading days after the buy, Z = 3, spot market = 1.
//   2. Spot market = the two trading days before a share's record date. Any future record date counts (dividend or not).
//   3. A share does not trade on its own record date. A record date on a Friday, Saturday or holiday is treated as an error on DSE's list.
//   4. Fridays, Saturdays and DSE holidays are skipped. An order after the continuous-session close counts as the next trading day.
//   5. Outside the loaded holiday calendar, or where a rule is not confirmed, the result is "check with us". It never guesses.
//   6. Rule changes (T+1, scrip netting) are data: a regime or feature switches on by its status and date, with no code change.

export class OutOfCalendar extends Error {}
const MS = 86400000;
export const toDate = (iso) => new Date(iso + "T00:00:00Z");
export const toISO = (d) => d.toISOString().slice(0, 10);
export const addDays = (iso, n) => toISO(new Date(toDate(iso).getTime() + n * MS));
export const weekday = (iso) => toDate(iso).getUTCDay();
export const isISO = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toDate(s).getTime()) && toISO(toDate(s)) === s;
export const toBnDigits = (x) => String(x).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
const toMinutes = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/** Date and number wording for one language, from the content file's `labels`. */
export function makeLocale(labels) {
  const num = (x) => (labels.bnDigits ? toBnDigits(x) : String(x));
  return {
    num,
    long: (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${labels.weekdays[weekday(iso)]}, ${num(d)} ${labels.months[m - 1]} ${num(y)}`; },
    short: (iso) => { const [, m, d] = iso.split("-").map(Number); return `${num(d)} ${labels.months[m - 1]}`; },
    days: (n) => `${num(n)} ${labels.dseDay[n === 1 ? 0 : 1]}`,
    tPlus: (n) => "T+" + num(n),
  };
}

/** Current date and minutes since midnight in Bangladesh time. Pass a Date to test. */
export function bdNow(rules, d = new Date()) {
  const t = new Date(d.getTime() + rules.utcOffsetMinutes * 60000);
  return { date: toISO(t), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

/**
 * Trading calendar from the calendar data (HOLIDAYS [{name, from, to}] and HOLIDAYS_META {year, through}).
 * Covers 1 January of HOLIDAYS_META.year to HOLIDAYS_META.through; any lookup outside throws OutOfCalendar.
 * holidayName(name) translates a holiday name (Bangla page); default leaves it as is.
 */
export function makeCalendar(holidays, meta, weekend = [5, 6], holidayName = (n) => n) {
  const through = meta && meta.through;
  const from = meta && meta.year ? `${meta.year}-01-01` : (holidays[0] && holidays[0].from) || "9999-12-31";
  const byDay = new Map();
  for (const h of holidays || []) {
    for (let d = h.from; d <= (h.to || h.from); d = addDays(d, 1)) {
      const names = byDay.get(d) || []; const nm = holidayName(h.name);
      if (!names.includes(nm)) names.push(nm);
      byDay.set(d, names);
    }
  }
  const covered = (iso) => !!through && iso >= from && iso <= through;
  const day = (iso) => {
    if (!covered(iso)) throw new OutOfCalendar(iso);
    const we = weekend.includes(weekday(iso)); const names = byDay.get(iso);
    return { iso, weekend: we, holiday: names ? names.join(" / ") : null, working: !we && !names };
  };
  const isWorking = (iso) => day(iso).working;
  const nextWorking = (iso, n = 1) => { let d = iso; for (let i = 0; i < n; i++) { do { d = addDays(d, 1); } while (!isWorking(d)); } return d; };
  const prevWorking = (iso, n = 1) => { let d = iso; for (let i = 0; i < n; i++) { do { d = addDays(d, -1); } while (!isWorking(d)); } return d; };
  const onOrAfter = (iso) => (isWorking(iso) ? iso : nextWorking(iso));
  /** Trading days after `a` up to and including `b` (0 when b <= a). Stops quietly at the calendar's end. */
  const tradingDays = (a, b) => { let n = 0; for (let d = addDays(a, 1); d <= b && covered(d); d = addDays(d, 1)) if (isWorking(d)) n++; return n; };
  return { day, isWorking, nextWorking, prevWorking, onOrAfter, tradingDays, covered, from, through };
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");
/**
 * Record-date text from DSE's AGM/EGM list -> { status: "dates", dates:[iso], revised } | { status: "cancelled" } | { status: "text", text } | { status: "none" }.
 * Accepts "24-Sep-26", "15-Oct-26 (new)" (a revised date), "November 17, 2026 for cash dividend; January 14, 2027 for ..." (two dates).
 * "(Cancelled)" is ignored. Words such as "To be announced later" give no date.
 */
export function parseRecordDates(raw) {
  const s = String(raw || "").trim();
  if (!s) return { status: "none" };
  if (/cancel/i.test(s)) return { status: "cancelled" };
  const dates = [];
  for (const m of s.matchAll(/\b(\d{1,2})-([A-Za-z]{3})-(\d{2}|\d{4})\b/g)) {
    const mo = MON[m[2].toLowerCase()]; const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const iso = `${y}-${pad(mo)}-${pad(m[1])}`; if (mo && isISO(iso)) dates.push(iso);
  }
  for (const m of s.matchAll(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/gi)) {
    const iso = `${m[3]}-${pad(MON[m[1].slice(0, 3).toLowerCase()])}-${pad(m[2])}`; if (isISO(iso)) dates.push(iso);
  }
  if (dates.length) return { status: "dates", dates: [...new Set(dates)].sort(), revised: /\(new\)/i.test(s) };
  return { status: "text", text: s };
}

/**
 * One index over the calendar data:
 *   securities: from data.SECURITIES (every DSE equity, written by agm_updater.py v1.7). Without it (the calendar file alone), falls back
 *     to the companies on DSE's meeting list, and `partial` is true.
 *   records: code -> [{ iso, raw }] record dates; textRecords: code -> [raw] rows whose record date is words, not a date.
 */
export function buildIndex(data) {
  // Two shapes: the slim dseSaleData.js (RECORDS [code, recordRaw]) or the calendar's dseAgmData.js (RAW + MARKET aligned by row).
  const rows = Array.isArray(data.RECORDS) ? data.RECORDS.map(([code, raw]) => ({ code, raw, name: null, cat: null }))
    : (data.RAW || []).map((row, i) => { const m = (data.MARKET || [])[i]; return m && m.code ? { code: m.code, raw: row[6], name: row[0], cat: m.cat } : null; }).filter(Boolean);
  const records = new Map(), textRecords = new Map(), fromMarket = new Map();
  for (const x of rows) { // rows the updater could not match to a DSE code (no company name on DSE's list) never reach here
    if (x.name && !fromMarket.has(x.code)) fromMarket.set(x.code, { code: x.code, name: x.name, cat: x.cat });
    const p = parseRecordDates(x.raw);
    if (p.status === "dates") { const list = records.get(x.code) || []; p.dates.forEach((iso) => { if (!list.some((r) => r.iso === iso)) list.push({ iso, raw: x.raw }); }); records.set(x.code, list); }
    else if (p.status === "text") { const list = textRecords.get(x.code) || []; if (!list.includes(p.text)) list.push(p.text); textRecords.set(x.code, list); }
  }
  for (const l of records.values()) l.sort((a, b) => (a.iso < b.iso ? -1 : 1));
  const full = Array.isArray(data.SECURITIES) && data.SECURITIES.length > 0;
  const securities = (full ? data.SECURITIES.map((s) => ({ code: s.code, name: s.name || s.code, cat: s.cat, sector: s.sector || null }))
    : [...fromMarket.values()]).sort((a, b) => (a.code < b.code ? -1 : 1));
  const byCode = new Map(securities.map((s) => [s.code, s]));
  const src = data.SOURCE || {};
  return { securities, byCode, records, textRecords, partial: !full, asOf: (data.SECURITIES_META && data.SECURITIES_META.asOf) || src.pricesAsOf || src.fetched || null, listUpdated: src.lastUpdated || null, fetched: src.fetched || null };
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9&]+/g, " ").trim();
/** Search by code or company name: exact code, then code prefix, then a name word prefix, then contains. */
export function searchSecurities(index, q, limit = 8) {
  const n = norm(q); if (!n) return [];
  const nc = n.replace(/\s+/g, "");
  const scored = [];
  for (const s of index.securities) {
    const code = s.code.toLowerCase().replace(/[^a-z0-9&]/g, ""), name = norm(s.name);
    let sc = 0;
    if (code === nc) sc = 100; else if (code.startsWith(nc)) sc = 80; else if (name.startsWith(n)) sc = 70;
    else if (name.split(" ").some((w) => w.startsWith(n))) sc = 60; else if (code.includes(nc)) sc = 40; else if (name.includes(n)) sc = 30;
    if (sc) scored.push([sc, s]);
  }
  return scored.sort((a, b) => b[0] - a[0] || (a[1].code < b[1].code ? -1 : 1)).slice(0, limit).map((x) => x[1]);
}

/**
 * Spot status of a share on trade day T, from its record dates.
 *   { status: "spot", recordDate, window:[d1, d2] }   T is one of the two trading days before a record date
 *   { status: "normal", next }                         next = the nearest upcoming spot window, if known ({ recordDate, window })
 *   { status: "recordDay", recordDate }                T is the record date itself (the share does not trade)
 *   { status: "badRecord", recordDate }                a record date that matters falls on a closed day (likely an error on DSE's list)
 *   { status: "unknown", recordDate }                  a record date beyond the loaded calendar could still put T on spot
 */
export function spotStatus(cal, records, T) {
  let next = null;
  for (const r of records || []) {
    const R = r.iso; if (R < T) continue;
    if (!cal.covered(R)) {
      // Beyond the calendar: T can only be in the window if fewer than 2 known trading days lie after T.
      if (cal.tradingDays(T, cal.through) < 2) return { status: "unknown", recordDate: R };
      continue;
    }
    const d = cal.day(R);
    if (!d.working) { if (cal.tradingDays(T, R) <= 2) return { status: "badRecord", recordDate: R }; continue; }
    if (R === T) return { status: "recordDay", recordDate: R };
    let w; try { w = [cal.prevWorking(R, 2), cal.prevWorking(R, 1)]; } catch (e) { if (e instanceof OutOfCalendar) continue; throw e; }
    if (T === w[0] || T === w[1]) return { status: "spot", recordDate: R, window: w };
    if (!next && w[0] > T) next = { recordDate: R, window: w };
  }
  return { status: "normal", next };
}

/** The regime in force for a trade date (latest live regime effective on or before T) and any announced one that would apply. */
export function regimesFor(rules, T) {
  const eff = (r) => r.effectiveFrom && r.effectiveFrom <= T;
  const byDate = (a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1);
  const live = rules.regimes.filter((r) => r.status === "live" && eff(r)).sort(byDate)[0] || null;
  const announced = rules.regimes.filter((r) => r.status === "announced" && eff(r) && (!live || r.effectiveFrom > live.effectiveFrom)).sort(byDate)[0] || null;
  return { live, announced };
}
const cycle = (regime, cat, spot) => (!regime ? null : spot ? regime.spotDays : (regime.days || {})[cat]);

/** Scrip netting for share `code` on T: "eligible" | "notEligible" | "noList" | null (not live on T). */
export function nettingFor(rules, eligible, code, T) {
  const f = rules.features && rules.features.scripNetting;
  if (!f || f.status !== "live" || !f.effectiveFrom || f.effectiveFrom > T) return null;
  const codes = (eligible && eligible.codes) || [];
  if (!codes.length) return "noList";
  return code && codes.includes(code) ? "eligible" : "notEligible";
}

/**
 * input: { mode: "bought", tradeDate } | { mode: "plan" }, plus category (A, B, N, Z; anything else -> check), code (optional),
 *        records (the share's record dates; [] when not known), spot: true | false | null (null = work it out from the record dates).
 * now:   { date, minutes } in Bangladesh time (bdNow).
 * Returns { status: "ok" | "closed" | "check" | "invalid", ... }
 *   ok: tradeDate, moved (plan mode: why the trade day is not today), category, spot, spotInfo, days, regime, settleDate, sellFrom,
 *       recordDayShift, sellableNow, isToday, skipped[{name, from, to}], alt (announced regime: { regime, days, sellFrom } | { regime, days:null }),
 *       netting ("eligible" | "notEligible" | "noList" | null)
 *   closed: { why: "weekend" | "holiday" | "recordDay", name, tradeDate }
 *   check:  { why: "calendar" | "unconfirmed" | "category" | "spotUnknown" | "badRecord", recordDate }
 *   invalid: { why: "date" | "future" | "early" }
 */
export function calculate(rules, cal, input, now, eligible = null) {
  try {
    const records = input.records || [];
    let T, moved = null;
    if (input.mode === "plan") {
      T = cal.onOrAfter(now.date);
      if (T === now.date && now.minutes >= toMinutes(rules.tradingClose)) { T = cal.nextWorking(T); moved = "afterClose"; }
      else if (T !== now.date) moved = "closedToday";
      for (let i = 0; i < 3 && records.some((r) => r.iso === T); i++) { T = cal.nextWorking(T); moved = "recordDay"; } // the share does not trade on its record date
    } else {
      T = input.tradeDate;
      if (!isISO(T)) return { status: "invalid", why: "date" };
      if (T > now.date) return { status: "invalid", why: "future" };
      if (T < cal.from) return { status: "invalid", why: "early" };
      const d = cal.day(T);
      if (!d.working) return { status: "closed", why: d.holiday ? "holiday" : "weekend", name: d.holiday, tradeDate: T };
      if (records.some((r) => r.iso === T)) return { status: "closed", why: "recordDay", tradeDate: T };
    }
    const category = input.category;
    if (!rules.categories.includes(category)) return { status: "check", why: "category", tradeDate: T };
    const spotInfo = spotStatus(cal, records, T);
    let spot = input.spot;
    if (spot == null) {
      if (spotInfo.status === "unknown") return { status: "check", why: "spotUnknown", recordDate: spotInfo.recordDate, tradeDate: T };
      if (spotInfo.status === "badRecord") return { status: "check", why: "badRecord", recordDate: spotInfo.recordDate, tradeDate: T };
      spot = spotInfo.status === "spot";
    }
    const { live, announced } = regimesFor(rules, T);
    const days = cycle(live, category, spot);
    if (days == null) return { status: "check", why: "unconfirmed", tradeDate: T };
    const settleDate = cal.nextWorking(T, days);
    let sellFrom = settleDate, recordDayShift = false;
    while (records.some((r) => r.iso === sellFrom)) { sellFrom = cal.nextWorking(sellFrom); recordDayShift = true; }
    let alt = null;
    if (announced) {
      const ad = cycle(announced, category, spot);
      if (ad == null) alt = { regime: announced.id, effectiveFrom: announced.effectiveFrom, days: null };
      else { try { alt = { regime: announced.id, effectiveFrom: announced.effectiveFrom, days: ad, sellFrom: cal.nextWorking(T, ad) }; } catch (e) { if (!(e instanceof OutOfCalendar)) throw e; alt = { regime: announced.id, effectiveFrom: announced.effectiveFrom, days: ad, sellFrom: null }; } }
    }
    const skipped = [];
    for (let d = addDays(T, 1); d <= sellFrom; d = addDays(d, 1)) {
      const x = cal.day(d); if (!x.holiday || x.weekend) continue;
      const prev = skipped[skipped.length - 1];
      if (prev && prev.name === x.holiday) prev.to = d; else skipped.push({ name: x.holiday, from: d, to: d });
    }
    return {
      status: "ok", mode: input.mode, tradeDate: T, moved, category, spot, spotAuto: input.spot == null, spotInfo, days, regime: live.id,
      settleDate, sellFrom, recordDayShift, sellableNow: sellFrom <= now.date, isToday: sellFrom === now.date, skipped, alt,
      netting: nettingFor(rules, eligible, input.code, T),
    };
  } catch (e) {
    if (e instanceof OutOfCalendar) return { status: "check", why: "calendar" };
    throw e;
  }
}

/** Trading days since the calendar data was last refreshed (the page warns at 2 or more). */
export function staleDays(cal, fetched, today) {
  if (!fetched) return Infinity;
  try { return cal.tradingDays(fetched, today); } catch (e) { return Infinity; }
}

/** Text values the page copy uses, derived from the live regime (a test checks each content file's `values` against this). */
export function valuesFromRules(rules, loc) {
  const live = rules.regimes.filter((r) => r.status === "live").sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
  return { settleAbn: loc.num(live.days.A), settleZ: loc.num(live.days.Z), settleSpot: loc.num(live.spotDays) };
}
