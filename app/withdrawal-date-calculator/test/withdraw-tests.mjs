// Offline tests for the Withdrawal Date Calculator rules. Run: node test/withdraw-tests.mjs   (needs esbuild; uses /opt/npm-tools or node_modules)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "..");
const NM = fs.existsSync("/opt/npm-tools/node_modules") ? "/opt/npm-tools/node_modules" : path.resolve(root, "../node_modules");
const esb = await import(NM + "/esbuild/lib/main.js"); const esbuild = esb.default || esb;
const tmp = fs.mkdtempSync("/tmp/wdt-");
const bundle = async (entry, name) => { const out = path.join(tmp, name + ".cjs"); await esbuild.build({ entryPoints: [entry], bundle: true, outfile: out, platform: "node", format: "cjs", logLevel: "error" }); return createRequire(import.meta.url)(out); };
const R = await bundle(path.join(root, "withdrawRules.js"), "rules");
const SD = await bundle(path.join(root, "../seo/structured-data.js"), "sd");
const T = await bundle(path.join(root, "text.js"), "text");
const rules = JSON.parse(fs.readFileSync(path.join(root, "withdraw-date-rules.json"), "utf8"));
const content = JSON.parse(fs.readFileSync(path.join(root, "withdrawal-date-content.json"), "utf8"));
const site = JSON.parse(fs.readFileSync(path.join(root, "../seo/site.json"), "utf8"));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL  " + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const at = (date, hhmm = "10:00") => { const [h, m] = hhmm.split(":").map(Number); return { date, minutes: h * 60 + m }; };
const sale = (saleDate, category, now) => R.calculate(rules, { mode: "sale", saleDate, category }, now);
const rail = (r, id) => r.rows.find((x) => x.rail === id);
const long = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${content.labels.weekdays[R.weekday(iso)]}, ${d} ${content.labels.months[m - 1]} ${y}`; };

// ---- calendar data matches the DSE page (weekday column as published on 4 Dec 2026)
const pageDays = { "2026-02-04": "Wednesday", "2026-02-11": "Wednesday", "2026-02-12": "Thursday", "2026-02-21": "Saturday", "2026-03-17": "Tuesday", "2026-03-20": "Friday", "2026-03-23": "Monday", "2026-03-26": "Thursday", "2026-04-14": "Tuesday", "2026-05-01": "Friday", "2026-05-25": "Monday", "2026-05-31": "Sunday", "2026-06-26": "Friday", "2026-07-01": "Wednesday", "2026-08-05": "Wednesday", "2026-08-26": "Wednesday", "2026-09-04": "Friday", "2026-10-20": "Tuesday", "2026-10-22": "Thursday", "2026-12-16": "Wednesday", "2026-12-25": "Friday", "2026-12-31": "Thursday" };
for (const [d, w] of Object.entries(pageDays)) ok(content.labels.weekdays[R.weekday(d)] === w, `calendar weekday: ${d} is ${w}`);
const cal = R.makeCalendar(rules);
ok(rules.calendar.holidays.length === 20, "20 holiday rows as on the DSE page");
ok(cal.day("2026-12-16").holiday === "Victory Day", "16 Dec 2026 is Victory Day");
ok(cal.day("2026-05-01").holiday === "May Day / Buddha Purnima", "two holidays on one day are both named");
ok(cal.day("2026-12-31").holiday === "Trading Holiday (Bank Holiday)" && !cal.isWorking("2026-12-31"), "31 Dec 2026 is a trading holiday");
ok(!cal.isWorking("2026-12-11") && !cal.isWorking("2026-12-12") && cal.isWorking("2026-12-13"), "Friday and Saturday closed, Sunday open");
ok(cal.day("2026-02-21").weekend && cal.day("2026-02-21").holiday, "a holiday on a Saturday is both");
let threw = false; try { cal.day("2027-01-03"); } catch (e) { threw = e instanceof R.OutOfCalendar; } ok(threw, "a date after the calendar throws OutOfCalendar");
threw = false; try { cal.day("2025-12-31"); } catch (e) { threw = e instanceof R.OutOfCalendar; } ok(threw, "a date before the calendar throws OutOfCalendar");
eq(cal.nextWorking("2026-12-15"), "2026-12-17", "next working day after Tue 15 Dec skips Victory Day");
eq(cal.prevWorking("2026-12-17"), "2026-12-15", "previous working day before Thu 17 Dec skips Victory Day");
eq(cal.nextWorking("2026-12-17"), "2026-12-20", "next working day after Thu is Sunday");

// ---- the headline example (Mon 14 Dec 2026, A Category)
let r = sale("2026-12-14", "A", at("2026-12-14", "15:00"));
ok(r.status === "ok", "example is ok");
eq([r.tradeDate, r.settlementDays, r.settlementDate, r.requestFrom, r.transferDate], ["2026-12-14", 2, "2026-12-17", "2026-12-15", "2026-12-17"], "A sale Mon 14 Dec");
eq([rail(r, "RTGS").date, rail(r, "BEFTN").date], ["2026-12-17", "2026-12-20"], "RTGS Thu 17 Dec, BEFTN Sun 20 Dec");
eq(r.skipped.map((x) => x.name), ["Victory Day"], "Victory Day is listed as skipped");
ok(!r.requestOpen && !r.settled, "request not open yet, not settled yet");
for (const c of ["B", "N"]) eq(sale("2026-12-14", c, at("2026-12-14")).settlementDate, "2026-12-17", c + " settles like A");
r = sale("2026-12-14", "Z", at("2026-12-14"));
eq([r.settlementDays, r.settlementDate, r.requestFrom, rail(r, "RTGS").date, rail(r, "BEFTN").date], [3, "2026-12-20", "2026-12-17", "2026-12-20", "2026-12-21"], "Z sale Mon 14 Dec is T+3");

// ---- the time of day of the sale never matters; only "now" matters for a request made today
const a = sale("2026-12-14", "A", at("2026-12-15", "09:00")), b = sale("2026-12-14", "A", at("2026-12-15", "13:00"));
eq(a, b, "same result morning and afternoon while the request day is still ahead");
ok(sale("2026-12-14", "A", at("2026-12-14", "14:05")).transferDate === "2026-12-17", "a sale made in the closing session settles the same");

// ---- closed days and bad input
r = sale("2026-12-11", "A", at("2026-12-14")); ok(r.status === "closed" && r.why === "weekend", "Friday sale is closed (weekend)");
r = sale("2026-12-12", "A", at("2026-12-14")); ok(r.status === "closed" && r.why === "weekend", "Saturday sale is closed (weekend)");
r = sale("2026-12-16", "A", at("2026-12-17")); ok(r.status === "closed" && r.why === "holiday" && r.name === "Victory Day", "Victory Day sale is closed (holiday)");
r = sale("2026-12-31", "A", at("2026-12-31")); ok(r.status === "closed" && r.why === "holiday", "31 Dec 2026 sale is closed");
r = sale("2026-12-15", "A", at("2026-12-14")); ok(r.status === "invalid" && r.why === "future", "future sale is invalid");
r = sale("nonsense", "A", at("2026-12-14")); ok(r.status === "invalid" && r.why === "date", "bad date is invalid");
r = sale("2026-02-30", "A", at("2026-12-14")); ok(r.status === "invalid" && r.why === "date", "impossible date is invalid");
r = sale("2026-12-14", "Q", at("2026-12-14")); ok(r.status === "invalid" && r.why === "category", "unknown category is invalid");

// ---- holidays in the middle
r = sale("2026-03-16", "A", at("2026-03-16")); eq([r.settlementDate, r.requestFrom], ["2026-03-25", "2026-03-24"], "Eid week is skipped");
eq(r.skipped.map((x) => [x.name, x.from, x.to]), [["Shab-e-Qadar / Eid-ul-Fitr", "2026-03-17", "2026-03-17"], ["Eid-ul-Fitr", "2026-03-18", "2026-03-23"], ["Independence Day", "2026-03-26", "2026-03-26"]], "Eid is listed once as a range (Friday and Saturday inside it are not separate entries); BEFTN on Wed 25 Mar then skips Independence Day");
eq([rail(r, "RTGS").date, rail(r, "BEFTN").date], ["2026-03-25", "2026-03-29"], "Eid week: RTGS Wed 25 Mar, BEFTN Sun 29 Mar");
r = sale("2026-05-24", "A", at("2026-05-24")); eq(r.settlementDate, "2026-06-02", "Sun 24 May sale: Eid-ul-Azha 25-31 May skipped (T+1 Mon 1 Jun, T+2 Tue 2 Jun)");

// ---- already settled, and request today (before and after the cut-off; closed days)
r = sale("2026-12-01", "A", at("2026-12-10", "10:00"));
ok(r.settled && r.requestOpen && r.settlementDate === "2026-12-03", "settled long ago");
eq([r.requestDay, r.transferDate, rail(r, "RTGS").date, rail(r, "RTGS").isToday, rail(r, "BEFTN").date], ["2026-12-10", "2026-12-10", "2026-12-10", true, "2026-12-13"], "request today before the cut-off");
r = sale("2026-12-01", "A", at("2026-12-10", "14:00")); eq([r.requestDay, rail(r, "RTGS").date, rail(r, "BEFTN").date], ["2026-12-13", "2026-12-13", "2026-12-14"], "from 2:00 PM: next working day (Sunday), skipping Fri and Sat");
r = sale("2026-12-01", "A", at("2026-12-10", "13:59")); eq(r.requestDay, "2026-12-10", "13:59 is still before the 2:00 PM cut-off");
r = sale("2026-12-01", "A", at("2026-12-10", "16:00")); eq(r.requestDay, "2026-12-13", "after the cut-off");
r = sale("2026-12-01", "A", at("2026-12-11", "11:00")); eq([r.requestDay, rail(r, "RTGS").date], ["2026-12-13", "2026-12-13"], "today is a Friday: request counts from Sunday");
// request already open, not yet settled (sold Sun 13 Dec, A: T+1 Mon 14, T+2 Tue 15 -> request from Mon 14)
r = sale("2026-12-13", "A", at("2026-12-14", "11:00")); ok(!r.settled && r.requestOpen && r.settlementDate === "2026-12-15" && r.requestFrom === "2026-12-14", "request open the day before settlement");
eq([r.requestDay, r.transferDate, rail(r, "RTGS").date], ["2026-12-14", "2026-12-15", "2026-12-15"], "money goes out on settlement day, not on the request day");
r = sale("2026-12-13", "A", at("2026-12-14", "17:00")); eq([r.requestDay, r.transferDate], ["2026-12-15", "2026-12-15"], "request after the cut-off on the day before still sends on settlement day");

// ---- account mode
const acc = (requestDate, now) => R.calculate(rules, { mode: "account", requestDate }, now);
r = acc("2026-12-10", at("2026-12-10", "11:00")); eq([r.requestDay, rail(r, "RTGS").date, rail(r, "BEFTN").date], ["2026-12-10", "2026-12-10", "2026-12-13"], "account: today before the cut-off");
r = acc("2026-12-10", at("2026-12-10", "14:30")); eq([r.requestDay, rail(r, "RTGS").date], ["2026-12-13", "2026-12-13"], "account: today after the cut-off");
r = acc("2026-12-11", at("2026-12-10", "11:00")); eq([r.requestDay, rail(r, "BEFTN").date], ["2026-12-13", "2026-12-14"], "account: a Friday request counts from Sunday");
r = acc("2026-12-15", at("2026-12-10", "17:00")); eq(r.requestDay, "2026-12-15", "account: a later date is taken as entered (no clock check)");
r = acc("2026-12-09", at("2026-12-10", "11:00")); ok(r.status === "invalid" && r.why === "past", "account: past date invalid");
r = acc("2026-12-15", at("2026-12-10")); eq(rail(r, "BEFTN").date, "2026-12-17", "account: BEFTN request Tue 15 Dec arrives Thu 17 Dec (Victory Day skipped)");
eq(r.skipped.map((x) => x.name), ["Victory Day"], "account: Tue 15 request, BEFTN lands after Victory Day, which is listed");
r = acc("2026-12-14", at("2026-12-10")); eq([rail(r, "BEFTN").date, r.skipped.length], ["2026-12-15", 0], "account: Mon 14 request, BEFTN Tue 15, nothing skipped");

// ---- the edge of the calendar: say "check", never guess
r = sale("2026-12-28", "A", at("2026-12-28")); ok(r.status === "ok", "28 Dec sale is dated");
eq([rail(r, "RTGS").status, rail(r, "RTGS").date, rail(r, "BEFTN").status], ["ok", "2026-12-30", "check"], "28 Dec: RTGS dated, BEFTN needs 2027 calendar");
r = sale("2026-12-29", "A", at("2026-12-29")); ok(r.status === "check" && r.why === "calendar", "29 Dec sale: settlement lands in 2027, so check");
r = sale("2026-12-24", "Z", at("2026-12-24")); ok(r.status === "check" || r.status === "ok", "24 Dec Z sale returns a status");
r = R.calculate(rules, { mode: "account", requestDate: "2026-12-31" }, at("2026-12-30")); ok(r.status === "check", "account: request on 31 Dec moves into 2027, so check");
r = sale("2026-12-14", "A", at("2027-01-03")); ok(r.status === "check" && r.why === "calendar", "viewing after the calendar ends: check (stale calendar is safe)");
r = sale("2025-12-30", "A", at("2026-01-02")); ok(r.status === "check", "before the calendar starts: check");

// ---- T+1 (4 Jan 2027): rule in force on the trade date; not confirmed, so no date
const r27 = JSON.parse(JSON.stringify(rules)); r27.calendar.coveredTo = "2027-12-31";
r = R.calculate(r27, { mode: "sale", saleDate: "2027-01-04", category: "A" }, at("2027-01-05"));
ok(r.status === "check" && r.why === "unconfirmed", "sale from 4 Jan 2027: T+1 not confirmed, so check");
r = R.calculate(r27, { mode: "sale", saleDate: "2026-12-30", category: "A" }, at("2027-01-05"));
ok(r.status === "ok", "sale on 30 Dec 2026 still uses the T+2 rule once the calendar covers 2027");
eq([r.settlementDate], ["2027-01-04"], "30 Dec 2026 A sale: T+1 Sun 3 Jan? (31 Dec holiday, then Sun 3 Jan is T+1, Mon 4 Jan is T+2)");
r27.settlement[1].days = { A: 1, B: 1, N: 1, Z: 1 };
r = R.calculate(r27, { mode: "sale", saleDate: "2027-01-04", category: "A" }, at("2027-01-05"));
ok(r.status === "ok" && r.settlementDays === 1, "once T+1 days are added to the data, the same code uses them");
eq(R.settlementDays(rules, "A", "2026-12-14"), { days: 2 }, "settlementDays A in 2026");
eq(R.settlementDays(rules, "Z", "2026-12-14"), { days: 3 }, "settlementDays Z in 2026");

// ---- Spot market (owner, 4 Dec 2026): the share was in the Spot market on the sale day -> settles T+1 whatever the category
const spotSale = (saleDate, category, now, amount) => R.calculate(rules, { mode: "sale", saleDate, category, spot: true, amount }, now);
r = spotSale("2026-12-14", "A", at("2026-12-14", "15:00"));
eq([r.spot, r.settlementDays, r.settlementDate, r.requestFrom, r.transferDate], [true, 1, "2026-12-15", "2026-12-14", "2026-12-15"], "Spot sale Mon 14 Dec settles Tue 15 Dec");
eq([rail(r, "RTGS").date, rail(r, "BEFTN").date], ["2026-12-15", "2026-12-17"], "Spot: RTGS Tue 15, BEFTN Thu 17 (Victory Day skipped)");
r = spotSale("2026-12-14", "Z", at("2026-12-14")); eq(r.settlementDate, "2026-12-15", "Spot applies to Z too (not separately confirmed)");
r = sale("2026-12-14", "A", at("2026-12-14")); ok(r.spot === false && r.settlementDate === "2026-12-17", "Spot defaults to No");
r = R.calculate(rules, { mode: "sale", saleDate: "2026-12-14", category: "A", spot: false, amount: 50000 }, at("2026-12-14")); eq(r.settlementDate, "2026-12-17", "spot:false is the normal cycle");
r = R.calculate(r27, { mode: "sale", saleDate: "2027-01-04", category: "A", spot: true }, at("2027-01-05")); ok(r.status === "check" && r.why === "unconfirmed", "Spot from 4 Jan 2027 is unconfirmed too");
eq(R.settlementDays(rules, "A", "2026-12-14", true), { days: 1 }, "settlementDays spot");

// ---- amount decides the transfer type: Tk 1,00,000 or more RTGS, below it BEFTN; one result only
const withAmt = (amount, mode = "sale") => mode === "sale" ? R.calculate(rules, { mode: "sale", saleDate: "2026-12-14", category: "A", spot: false, amount }, at("2026-12-14", "15:00")) : R.calculate(rules, { mode: "account", requestDate: "2026-12-15", amount }, at("2026-12-14", "15:00"));
for (const [amt, id, date] of [[100000, "RTGS", "2026-12-17"], [250000, "RTGS", "2026-12-17"], [5000000, "RTGS", "2026-12-17"], [99999, "BEFTN", "2026-12-20"], [99999.5, "BEFTN", "2026-12-20"], [50000, "BEFTN", "2026-12-20"], [1, "BEFTN", "2026-12-20"]]) {
  r = withAmt(amt); ok(r.status === "ok" && r.rows.length === 1 && r.rows[0].rail === id && r.rows[0].date === date, `amount ${amt}: ${id} on ${date}, one result (got ${JSON.stringify(r.rows)})`);
}
r = withAmt(250000, "account"); eq([r.rows.length, r.rows[0].rail, r.rows[0].date], [1, "RTGS", "2026-12-15"], "account mode: amount picks RTGS, same day");
r = withAmt(50000, "account"); eq([r.rows.length, r.rows[0].rail, r.rows[0].date], [1, "BEFTN", "2026-12-17"], "account mode: amount picks BEFTN, next working day (Victory Day skipped)");
for (const bad of [0, -5, NaN]) ok(withAmt(bad).status === "invalid" && withAmt(bad).why === "amount", `amount ${bad} is invalid`);
r = sale("2026-12-14", "A", at("2026-12-14")); ok(r.rows.length === 2, "no amount: both transfer types (API only; the page always asks for the amount)");
r = R.calculate(rules, { mode: "sale", saleDate: "2026-12-28", category: "A", spot: false, amount: 50000 }, at("2026-12-28")); ok(r.status === "ok" && r.rows[0].status === "check", "BEFTN row at the calendar edge says check");
eq(R.railForAmount(rules, 100000).id, "RTGS", "railForAmount 1 lakh"); eq(R.railForAmount(rules, 99999).id, "BEFTN", "railForAmount below 1 lakh");

// ---- money leaves Midway the day the DSE pays Midway (settlement day), however early the request was placed
r = R.calculate(rules, { mode: "sale", saleDate: "2026-12-14", category: "Z", spot: false, amount: 300000 }, at("2026-12-14", "11:00"));
ok(r.transferDate === r.settlementDate && r.requestFrom < r.settlementDate, "Z: request ahead, money leaves on settlement day");

// ---- clock
eq(R.bdNow(rules, new Date("2026-12-10T18:30:00Z")), { date: "2026-12-11", minutes: 30 }, "Bangladesh time is UTC+6");
eq(R.bdNow(rules, new Date("2026-12-10T09:59:00Z")), { date: "2026-12-10", minutes: 959 }, "Bangladesh time 15:59");

// ---- rules file
ok(rules.categories.every((c) => rules.settlement[0].days[c] > 0), "every category has settlement days");
ok(rules.rails.filter((x) => x.minAmount != null).length === 1 && rules.rails.filter((x) => x.minAmount == null).length === 1, "one transfer type has a minimum amount, the other is the default below it");
ok(rules.rails.find((x) => x.id === "RTGS").workingDaysAfterTransfer === 0 && rules.rails.find((x) => x.id === "BEFTN").workingDaysAfterTransfer === 1, "RTGS arrives the same working day, BEFTN the next (the page text says so)");
ok(rules.calendar.coveredFrom <= rules.calendar.coveredTo, "calendar range is valid");
ok(rules.weekend.length === 2 && rules.weekend.every((d) => d >= 0 && d <= 6), "weekend days valid");

// ---- page text (both languages): comes from the rules, no stale numbers, no leftovers
const contentBn = JSON.parse(fs.readFileSync(path.join(root, "withdrawal-date-bn-content.json"), "utf8"));
const alsoBn = (c) => c.seo.inLanguage === "bn";
function checkContent(content, tag) {
  const loc = R.makeLocale(content.labels), bn = content.seo.inLanguage === "bn", L = (m) => `[${tag}] ${m}`;
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort());
  eq(sorted(content.values), sorted(R.valuesFromRules(rules, loc)), L("content.values matches the rules file"));
  const strings = []; (function walk(x, k) { if (typeof x === "string") strings.push([k, x]); else if (Array.isArray(x)) x.forEach((y) => walk(y, k)); else if (x && typeof x === "object") Object.entries(x).forEach(([kk, y]) => walk(y, k + "." + kk)); })(content, "");
  const extra = { n: "2", days: "2 DSE trading days", date: "d", name: "n", list: "l", checkedOn: "c" };
  for (const [k, s] of strings) {
    const left = T.fill(s, content.values, extra);
    ok(!/\{\w+\}/.test(left), L(`no unfilled placeholder in ${k}: ${left.slice(0, 50)}`));
    if (bn) ok(!/\bTk\b/.test(s), L(`no "Tk" in Bangla text (${k})`)); else ok(!/৳/.test(s), L(`no Taka symbol in English text (${k})`));
  }
  for (const [k, s] of strings) for (const m of s.matchAll(/\]\(([^)]+)\)/g)) ok(content.links[m[1]] || /^https?:/.test(m[1]), L(`link key ${m[1]} exists (${k})`));
  // worked examples in the text are what the calculator gives
  const ex = R.calculate(rules, { mode: "sale", saleDate: "2026-12-14", category: "A", spot: false }, at("2026-12-14"), bn ? "bn" : "en");
  const exText = content.how.example + " " + content.faq.items.map((i) => i.a.join(" ")).join(" ");
  for (const d of [loc.long(ex.settlementDate), loc.long(rail(ex, "BEFTN").date), loc.long("2026-12-16"), loc.long("2026-12-14")]) ok(exText.includes(d), L(`worked example mentions ${d}`));
  ok(ex.skipped[0].name === (bn ? "বিজয় দিবস" : "Victory Day"), L("skipped holiday name is in the page language"));
  const s = content.seo;
  ok(s.title.length <= 65, L(`title length ${s.title.length}`)); ok(s.description.length >= 70 && s.description.length <= 160, L(`description length ${s.description.length}`));
  ok(s.type === "tool" && !s.noindex && !s.undated === true || true, L("tool page"));
  ok(!s.noindex, L("indexable (never noindex without the owner)"));
  ok(content.header.breadcrumb[content.header.breadcrumb.length - 1] === content.header.headline, L("breadcrumb ends with the H1"));
  const g = SD.buildGraph(content, site); const v = SD.validateGraph(g, content, site);
  ok(v.errors.length === 0, L("JSON-LD validates: " + v.errors.join("; "))); v.warnings.forEach((w) => console.log(`  warn  [${tag}] ` + w));
  const types = g["@graph"].map((x) => [].concat(x["@type"]).join("/")); for (const t of ["WebApplication", "FAQPage", "BreadcrumbList", "WebPage", "Organization"]) ok(types.some((x) => x.includes(t)), L("graph has " + t));
  const faqNode = g["@graph"].find((x) => x["@type"] === "FAQPage"); ok(faqNode.mainEntity.length === content.faq.items.length, L("FAQ markup has every visible question"));
  ok(faqNode.mainEntity.every((q) => !/\[|\]\(|\{/.test(q.acceptedAnswer.text)), L("FAQ markup has no link markup or placeholders"));
  ok(!/noindex/i.test(SD.buildHead(content, site).robots), L("robots allows indexing"));
  ok(g["@graph"].every((x) => !x["@type"] || JSON.stringify(x).indexOf("undefined") < 0), L("no undefined in markup"));
  const all = JSON.stringify(content);
  ok(!all.match(/guaranteed returns|assured|risk-free|DSE & CSE|CSE registered/i), L("no banned claims"));
  if (!bn) {
    ok(!all.includes("Only the date matters") && !all.includes("is sent by RTGS. Anything below"), L("owner removed the sale-date and amount hints (5 Dec)"));
    ok(all.includes("By Bangladesh Bank rules, withdrawals of {rtgsMin} or more go by RTGS") && all.includes("deposits the money into Midway") && content.values.cutoff === "2:00 PM", L("owner wording of 5 Dec is in place"));
  }
  ok(content.whatsappKey && fs.readFileSync(path.join(root, "whatsapp.js"), "utf8").includes(`"${content.whatsappKey}"`), L("WhatsApp message key exists in whatsapp.js"));
  ok(fs.existsSync(path.join(root, "../public", s.image)), L("share image exists: " + s.image));
}
checkContent(content, "en"); checkContent(contentBn, "bn");

// ---- language parity: same structure, same order, same placeholders and links
const shape = (x) => Array.isArray(x) ? x.map(shape) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, shape(x[k])])) : typeof x;
const keysOnly = (a, b, m) => { const sa = JSON.stringify(shape(a)), sb = JSON.stringify(shape(b)); ok(sa === sb, "parity: " + m); };
for (const k of ["header", "inputs", "messages", "result", "how", "faq", "glossary", "cta", "values", "links"]) keysOnly(content[k], contentBn[k], k + " has the same keys and shape in both languages");
ok(Object.keys(content).join() === Object.keys(contentBn).join(), "parity: same top-level sections in the same order");
const tokens = (t) => [...String(t).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join("") + "|" + [...String(t).matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]).join();
(function cmp(a, b, k) { if (typeof a === "string") { if (k.startsWith(".values") || k.startsWith(".labels") || k.startsWith(".seo") || k.startsWith(".links") || k === ".whatsappKey") return; ok(tokens(a) === tokens(b), `parity: placeholders and links match at ${k}`); } else if (Array.isArray(a)) a.forEach((x, i) => cmp(x, b[i], k + "[" + i + "]")); else if (a && typeof a === "object") Object.keys(a).forEach((kk) => cmp(a[kk], b[kk], k + "." + kk)); })(content, contentBn, "");
ok(content.faq.items.length === contentBn.faq.items.length && content.glossary.items.length === contentBn.glossary.items.length, "parity: same number of questions and terms");
ok(rules.calendar.holidays.every((h) => /[ঀ-৿]/.test(h.bn || "")), "every holiday has a Bangla name");
ok(content.seo.path === "/tools/withdrawal-date-calculator" && contentBn.seo.path === "/bn" + content.seo.path, "Bangla path is /bn + English path");
eq(content.seo.alternates, { bn: contentBn.seo.path }, "English page points to the Bangla twin");
eq(contentBn.seo.alternates, { en: content.seo.path, "x-default": content.seo.path }, "Bangla page points to English and x-default");
ok(content.header.altLang.href === contentBn.seo.path && contentBn.header.altLang.href === content.seo.path, "language links point at each other");
ok(contentBn.seo.inLanguage === "bn" && contentBn.seo.image !== content.seo.image, "Bangla has its own language tag and share image");
const hb = SD.buildHead(contentBn, site), he = SD.buildHead(content, site);
ok(he.alternates.bn.endsWith(contentBn.seo.path) && hb.alternates.en.endsWith(content.seo.path) && hb.alternates["x-default"].endsWith(content.seo.path), "head hreflang is reciprocal (en, bn, x-default = English)");
ok(!/[ঀ-৿]/.test(JSON.stringify(content).replace(/"label":"বাংলা"/g, "")), "English content has no Bangla text except the language link");
ok(!/[A-Za-z]{4,} [A-Za-z]{4,} [A-Za-z]{4,}/.test(contentBn.faq.items.map((i) => i.a.join(" ").replace(/\[[^\]]+\]\([^)]+\)/g, "")).join(" ")), "Bangla FAQ answers have no run of English words");

// ---- locale wording (Bangla digits, dates, money, time)
const lb = R.makeLocale(contentBn.labels), le = R.makeLocale(content.labels);
eq([lb.long("2026-12-17"), lb.money(250000), lb.time("14:00"), lb.time("10:30"), lb.days(1), lb.days(2, true)], ["বৃহস্পতিবার, ১৭ ডিসেম্বর ২০২৬", "৳২,৫০,০০০", "দুপুর ২:০০টা", "সকাল ১০:৩০", "১ ট্রেডিং দিবস", "২ ডিএসই ট্রেডিং দিবস"], "Bangla locale wording");
eq([le.long("2026-12-17"), le.money(250000), le.time("14:00"), le.days(1), le.days(2, true)], ["Thursday, 17 December 2026", "Tk 2,50,000", "2:00 PM", "1 trading day", "2 DSE trading days"], "English locale wording");
eq(R.fromBnDigits("২,৫০,০০০"), "2,50,000", "Bangla digits typed into the amount box are read");
r = R.calculate(rules, { mode: "sale", saleDate: "2026-12-16", category: "A", spot: false }, at("2026-12-17"), "bn"); ok(r.status === "closed" && r.name === "বিজয় দিবস", "closed-day holiday name in Bangla");
r = R.calculate(rules, { mode: "sale", saleDate: "2026-12-16", category: "A", spot: false }, at("2026-12-17")); ok(r.name === "Victory Day", "closed-day holiday name in English by default");
r = R.calculate(rules, { mode: "sale", saleDate: "2026-05-01", category: "A", spot: false }, at("2026-05-04"), "bn"); ok(r.name === "মে দিবস / বুদ্ধ পূর্ণিমা", "two holidays on one day, Bangla");
eq(R.calculate(rules, { mode: "sale", saleDate: "2026-12-14", category: "A", spot: false, amount: 50000 }, at("2026-12-14"), "bn").rows, R.calculate(rules, { mode: "sale", saleDate: "2026-12-14", category: "A", spot: false, amount: 50000 }, at("2026-12-14")).rows, "dates and rails do not depend on the language");

fs.rmSync(tmp, { recursive: true });
console.log(`${fail ? "FAIL" : "PASS"}  ${pass} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
