// Offline tests for the DSE Share Sale Calculator. Run: node test/share-sale-tests.mjs   (needs esbuild and react; uses /opt/npm-tools or node_modules)
// Uses the sample data (21 Dec 2026 run). A rule date check fails after settlement-rules.json reviewBy, so the rules never go stale silently.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module"; import { execFileSync } from "node:child_process";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "..");
const NM = fs.existsSync("/opt/npm-tools/node_modules") ? "/opt/npm-tools/node_modules" : path.resolve(root, "../node_modules");
const esb = await import(NM + "/esbuild/lib/main.js"); const esbuild = esb.default || esb;
const tmp = fs.mkdtempSync("/tmp/sst-");
const bundle = async (entry, name, extra = {}) => { const out = path.join(tmp, name + ".cjs"); await esbuild.build({ entryPoints: [entry], bundle: true, outfile: out, platform: "node", format: "cjs", logLevel: "error", jsx: "automatic", nodePaths: [NM], loader: { ".js": "jsx", ".jsx": "jsx", ".json": "json" }, ...extra }); return createRequire(import.meta.url)(out); };
const R = await bundle(path.join(root, "saleRules.js"), "rules");
const SLIM = await bundle(path.join(root, "sample-data/dseSaleData.js"), "slim");
const FULL = await bundle(path.join(root, "sample-data/dseAgmData.js"), "full");
const J = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const rules = J("../shared/settlement-rules.json"), en = J("share-sale-content.json"), bn = J("share-sale-bn-content.json");
const clone = (x) => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL  " + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const at = (date, hhmm = "11:00") => { const [h, m] = hhmm.split(":").map(Number); return { date, minutes: h * 60 + m }; };
const cal = R.makeCalendar(SLIM.HOLIDAYS, SLIM.HOLIDAYS_META, rules.weekend);
const ix = R.buildIndex(SLIM);
const recs = (c) => ix.records.get(c) || [];
const calc = (input, now, rl = rules, el = null) => R.calculate(rl, cal, { spot: null, records: [], ...input }, now, el);

// ---- rules file
ok(new Date().toISOString().slice(0, 10) <= rules.reviewBy, `settlement-rules.json reviewBy ${rules.reviewBy} has passed: re-check the DSE rules, then set reviewedOn and reviewBy`);
ok(rules.regimes.filter((r) => r.status === "live").length >= 1, "at least one live regime");
for (const r of rules.regimes) ok(["live", "announced", "planned", "off"].includes(r.status), "regime status valid: " + r.id);
eq(rules.categories, ["A", "B", "N", "Z"], "categories in scope");
const live0 = R.regimesFor(rules, "2026-12-21").live; eq([live0.days.A, live0.days.B, live0.days.N, live0.days.Z, live0.spotDays, live0.atbDays], [2, 2, 2, 3, 1, 4], "rules in force (Operations, 21 Dec 2026)");
ok(rules.tradingClose === J("../shared/trading-hours.json").continuousEnd, "trading close matches shared/trading-hours.json");

// ---- content values match the rules, both languages
for (const [c, nm] of [[en, "en"], [bn, "bn"]]) eq(c.values, R.valuesFromRules(rules, R.makeLocale(c.labels)), nm + " values match the rules file");

// ---- English and Bangla parity
const shape = (o, p = "") => (Array.isArray(o) ? o.flatMap((x, i) => shape(x, p + "[" + i + "]")) : o && typeof o === "object" ? Object.keys(o).sort().flatMap((k) => shape(o[k], p + "." + k)) : [p]);
const skip = (k) => /^\.(seo\.(keywords|about|sources|alternates|app)|labels\.holidayNames|labels\.bnDigits)/.test(k);
const se = new Set(shape(en).filter((k) => !skip(k))), sb = new Set(shape(bn).filter((k) => !skip(k)));
eq([...se].filter((k) => !sb.has(k)), [], "every English text has a Bangla twin");
eq([...sb].filter((k) => !se.has(k)), [], "no Bangla text without an English twin");
const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const leaves = (o, p = "") => (Array.isArray(o) ? o.flatMap((x, i) => leaves(x, p + "[" + i + "]")) : o && typeof o === "object" ? Object.keys(o).flatMap((k) => leaves(o[k], p + "." + k)) : [[p, o]]);
const bnMap = new Map(leaves(bn));
for (const [k, v] of leaves(en)) if (typeof v === "string" && bnMap.has(k)) ok(ph(v) === ph(bnMap.get(k)), "same placeholders: " + k);
for (const [k, v] of leaves(bn)) if (typeof v === "string" && !/seo\.(path|image)|links|href|whatsappKey|examples|altLang\.(href|lang)|labels\.ariaWhatsapp|^\.inputs\.share\.examples/.test(k)) ok(!/\d/.test(v.replace(/\{\w+\}/g, "").replace(/T\+\d|DS30|RTGS|BEFTN|\d{4}-\d{2}-\d{2}|wa\.me\/\d+|\(\w+\)/g, "")) || /seo\./.test(k), "Bangla text uses Bangla digits: " + k);
ok(bn.seo.inLanguage === "bn" && en.seo.inLanguage === "en", "languages set");
ok(en.seo.alternates.bn === bn.seo.path && bn.seo.alternates.en === en.seo.path, "hreflang pair");
ok(en.whatsappKey === "dse-share-sale-calculator" && bn.whatsappKey === "dse-share-sale-calculator-bn", "WhatsApp keys");
const WA = J("../site-shared/whatsapp-messages.json");
ok(WA.pages["dse-share-sale-calculator"] && WA.pages["dse-share-sale-calculator-bn"], "WhatsApp messages exist in site-shared");
ok(fs.readFileSync(path.join(root, "whatsapp.js"), "utf8").includes('"dse-share-sale-calculator-bn"'), "local whatsapp.js has the keys");

// ---- policy: no fee figures, no promises, no CSE, no noindex; titles and descriptions never mention T+1 or scrip netting
for (const [c, nm] of [[en, "en"], [bn, "bn"]]) {
  const all = JSON.stringify(c);
  ok(!/commission|কমিশন|brokerage fee|guarantee|নিশ্চিত মুনাফা|assured return|\bCSE\b|সিএসই|noindex/i.test(all), nm + ": no fee, promise, CSE or noindex wording");
  ok(!/T\+1|scrip|স্ক্রিপ/i.test(c.seo.title + c.seo.description), nm + ": title and description do not mention T+1 or scrip netting");
  ok(c.seo.title.length <= 60 && c.seo.description.length <= 160, nm + ": title and description length");
}

// ---- record-date parsing
eq(R.parseRecordDates("24-Sep-26"), { status: "dates", dates: ["2026-09-24"], revised: false }, "d-Mon-yy");
eq(R.parseRecordDates("15-Oct-26 (new)"), { status: "dates", dates: ["2026-10-15"], revised: true }, "(new) is a revised date");
eq(R.parseRecordDates("6-Sep-26 (Cancelled)").status, "cancelled", "(Cancelled) is ignored");
eq(R.parseRecordDates("November 17, 2026 for cash dividend; January 14, 2027 for 5% stock dividend").dates, ["2026-11-17", "2027-01-14"], "two long dates");
eq(R.parseRecordDates("To be announced later").status, "text", "words give no date");
eq(R.parseRecordDates("").status, "none", "empty");
eq(R.parseRecordDates("31-Feb-26").status, "text", "impossible date is not a date");

// ---- data index (slim file and calendar file)
ok(!ix.partial && ix.securities.length === 360, "slim file: 360 DSE equities");
const cats = ix.securities.reduce((a, s) => ((a[s.cat] = (a[s.cat] || 0) + 1), a), {}); eq(Object.keys(cats).sort().map((k) => [k, cats[k]]), [["A", 160], ["B", 66], ["Z", 134]], "categories from the 21 Dec DSE snapshot");
eq(ix.byCode.get("GP").name, "Grameenphone Ltd.", "names from DSE");
ok(!ix.securities.some((s) => /\\u0026/.test(s.name)), "names are decoded");
eq(recs("KAY&QUE").map((r) => r.iso), ["2026-11-17", "2027-01-14"], "Kay & Que: both record dates");
eq(recs("AAMRANET").map((r) => r.iso), ["2026-09-24", "2026-11-22"], "multi-row company: all rows kept");
ok(!ix.records.has("CITYBANK"), "City Bank EGM (Cancelled) gives no record date");
ok((ix.textRecords.get("RSRMSTEEL") || []).length === 1, "Ratanpur: record date in words");
const ixF = R.buildIndex(FULL); ok(ixF.partial && ixF.securities.length > 150, "calendar file alone: partial list from the meeting list");
eq([...ixF.records.keys()].sort(), [...ix.records.keys()].sort(), "both data shapes give the same record dates");
eq(ix.asOf, "2026-12-21", "category as of"); eq(ix.listUpdated, "2026-12-17", "record-date list updated");

// ---- search
eq(R.searchSecurities(ix, "GP")[0].code, "GP", "exact code first");
eq(R.searchSecurities(ix, "square").map((s) => s.code).slice(0, 2).sort(), ["SQUARETEXT", "SQURPHARMA"], "name search");
eq(R.searchSecurities(ix, "grameen")[0].code, "GP", "name word");
eq(R.searchSecurities(ix, "kay&").map((s) => s.code), ["KAY&QUE"], "code with &");
eq(R.searchSecurities(ix, "   "), [], "blank query");
ok(R.searchSecurities(ix, "a", 8).length === 8, "results capped");

// ---- calendar
ok(!cal.isWorking("2026-12-16") && !cal.isWorking("2026-12-25") && !cal.isWorking("2026-12-31"), "Victory Day, Christmas, 31 Dec closed");
ok(!cal.isWorking("2026-12-18") && !cal.isWorking("2026-12-19") && cal.isWorking("2026-12-20"), "Fri, Sat closed; Sun open");
eq([cal.from, cal.through], ["2026-01-01", "2026-12-31"], "calendar covers 2026");
eq(cal.tradingDays("2026-12-17", "2026-12-21"), 2, "trading days count");

// ---- core results
let r = calc({ mode: "bought", tradeDate: "2026-12-20", category: "A" }, at("2026-12-21"));
eq([r.status, r.days, r.settleDate, r.sellFrom, r.spot], ["ok", 2, "2026-12-22", "2026-12-22", false], "A bought Sun 20 Dec: sell Tue 22 Dec");
for (const c of ["B", "N"]) eq(calc({ mode: "bought", tradeDate: "2026-12-20", category: c }, at("2026-12-21")).sellFrom, "2026-12-22", c + " like A");
r = calc({ mode: "bought", tradeDate: "2026-12-20", category: "Z" }, at("2026-12-21")); eq([r.days, r.sellFrom], [3, "2026-12-23"], "Z is T+3");
r = calc({ mode: "bought", tradeDate: "2026-12-14", category: "A" }, at("2026-12-21"));
eq([r.sellFrom, r.sellableNow, r.skipped.map((x) => x.name)], ["2026-12-17", true, ["Victory Day"]], "Victory Day skipped; sellable now");
r = calc({ mode: "bought", tradeDate: "2026-12-24", category: "A" }, at("2026-12-24")); eq(r.sellFrom, "2026-12-28", "Thu 24 Dec: Christmas on Fri changes nothing; sell Mon 28 Dec");
eq(r.skipped, [], "a holiday on a Friday is not listed");
r = calc({ mode: "bought", tradeDate: "2026-12-20", category: "A" }, at("2026-12-22")); ok(r.isToday && r.sellableNow, "sellable today");

// spot from record dates (live data, 21 Dec 2026)
r = calc({ mode: "plan", category: "Z", records: recs("LRBDL"), code: "LRBDL" }, at("2026-12-21"));
eq([r.tradeDate, r.spot, r.spotInfo.recordDate, r.spotInfo.window, r.days, r.settleDate, r.sellFrom, r.recordDayShift], ["2026-12-21", true, "2026-12-22", ["2026-12-20", "2026-12-21"], 1, "2026-12-22", "2026-12-23", true], "LRBDL on spot today; settles on its record date, so sell from the next day");
r = calc({ mode: "plan", category: "Z", records: recs("BDSERVICE") }, at("2026-12-21")); eq([r.spot, r.sellFrom], [true, "2026-12-22"], "BDSERVICE on spot, sell 22 Dec");
r = calc({ mode: "plan", category: "Z", records: recs("AAMRATECH") }, at("2026-12-21"));
eq([r.tradeDate, r.moved, r.sellFrom], ["2026-12-22", "recordDay", "2026-12-27"], "AAMRATECH record date today: buy moves to tomorrow");
r = calc({ mode: "bought", tradeDate: "2026-12-21", category: "Z", records: recs("AAMRATECH") }, at("2026-12-21")); eq([r.status, r.why], ["closed", "recordDay"], "no trade on the record date");
r = calc({ mode: "plan", category: "Z", records: recs("SAIFPOWER") }, at("2026-12-21"));
eq([r.spot, r.spotInfo.next && r.spotInfo.next.window], [false, ["2026-12-23", "2026-12-24"]], "SAIFPOWER: next spot window shown");
r = calc({ mode: "bought", tradeDate: "2026-12-23", category: "Z", records: recs("SAIFPOWER") }, at("2026-12-23")); eq([r.spot, r.sellFrom], [true, "2026-12-24"], "spot day 1");
r = calc({ mode: "bought", tradeDate: "2026-12-24", category: "Z", records: recs("SAIFPOWER") }, at("2026-12-24")); eq([r.spot, r.sellFrom], [true, "2026-12-28"], "spot day 2 settles Mon (record date Sun 27 Dec), sell Mon 28");
// holiday inside a spot window: record date Thu 17 Dec -> window Mon 14, Tue 15 (16th Victory Day)
const syn = (iso) => [{ iso, raw: "x" }];
eq(R.spotStatus(cal, syn("2026-12-17"), "2026-12-15").window, ["2026-12-14", "2026-12-15"], "spot window skips Victory Day");
eq(R.spotStatus(cal, syn("2026-12-17"), "2026-12-13").status, "normal", "three days before is not spot");
eq(R.spotStatus(cal, syn("2026-12-25"), "2026-12-24").status, "badRecord", "record date on a holiday: likely error");
eq(R.spotStatus(cal, syn("2026-12-19"), "2026-12-10").status, "normal", "a far-off bad record date does not block");
eq(calc({ mode: "bought", tradeDate: "2026-12-23", category: "A", records: syn("2026-12-25") }, at("2026-12-23")).why, "badRecord", "bad record date: check with us");
eq(calc({ mode: "bought", tradeDate: "2026-12-30", category: "A", records: syn("2027-01-05") }, at("2026-12-30")).why, "spotUnknown", "record date past the calendar may cover the trade day");
eq(R.spotStatus(cal, syn("2027-01-05"), "2026-12-21").status, "normal", "but not for a trade with 2+ known trading days left");
eq(calc({ mode: "bought", tradeDate: "2026-12-23", category: "A", records: syn("2026-12-25"), spot: false }, at("2026-12-23")).status, "ok", "manual spot override skips the record-date check");
eq(calc({ mode: "plan", category: "A", spot: true }, at("2026-12-21")).days, 1, "manual spot yes");

// plan mode timing
eq(calc({ mode: "plan", category: "A" }, at("2026-12-21", "14:19")).tradeDate, "2026-12-21", "before 2:20 PM trades today");
r = calc({ mode: "plan", category: "A" }, at("2026-12-21", "14:20")); eq([r.tradeDate, r.moved], ["2026-12-22", "afterClose"], "after 2:20 PM trades next trading day");
r = calc({ mode: "plan", category: "A" }, at("2026-12-25")); eq([r.tradeDate, r.moved], ["2026-12-27", "closedToday"], "closed today: next trading day");

// closed, invalid, check
eq(calc({ mode: "bought", tradeDate: "2026-12-19", category: "A" }, at("2026-12-21")).why, "weekend", "Saturday");
r = calc({ mode: "bought", tradeDate: "2026-12-16", category: "A" }, at("2026-12-21")); eq([r.why, r.name], ["holiday", "Victory Day"], "holiday named");
eq(calc({ mode: "bought", tradeDate: "2026-12-22", category: "A" }, at("2026-12-21")).why, "future", "future");
eq(calc({ mode: "bought", tradeDate: "2026-13-01", category: "A" }, at("2026-12-21")).why, "date", "bad date");
eq(calc({ mode: "bought", tradeDate: "2025-12-30", category: "A" }, at("2026-12-21")).why, "early", "before the calendar");
eq(calc({ mode: "bought", tradeDate: "2026-12-29", category: "A" }, at("2026-12-29")).why, "calendar", "29 Dec runs into 2027: check with us");
eq(calc({ mode: "bought", tradeDate: "2026-12-28", category: "A" }, at("2026-12-29")).sellFrom, "2026-12-30", "28 Dec still inside the calendar");
eq(calc({ mode: "plan", category: "SME" }, at("2026-12-21")).why, "category", "SME: check with us");
eq(calc({ mode: "plan", category: "A" }, at("2027-01-03")).why, "calendar", "today past the calendar");

// ---- future-proofing: T+1 and scrip netting switch on by data only
const R2 = clone(rules); R2.regimes[1].effectiveFrom = "2026-12-21"; // pretend the announced date is inside the loaded calendar
r = calc({ mode: "bought", tradeDate: "2026-12-21", category: "A" }, at("2026-12-21"), R2);
eq([r.sellFrom, r.alt && r.alt.sellFrom], ["2026-12-23", "2026-12-22"], "announced T+1: today's rule plus the T+1 line");
eq(calc({ mode: "bought", tradeDate: "2026-12-20", category: "A" }, at("2026-12-21"), R2).alt, null, "no T+1 line before its date");
r = calc({ mode: "bought", tradeDate: "2026-12-21", category: "Z" }, at("2026-12-21"), R2); ok(r.alt && r.alt.days === null, "T+1 for Z not published: line says so");
R2.regimes[1].status = "live";
r = calc({ mode: "bought", tradeDate: "2026-12-21", category: "A" }, at("2026-12-21"), R2); eq([r.regime, r.sellFrom, r.alt], ["t1", "2026-12-22", null], "T+1 live: A sells next day");
eq(calc({ mode: "bought", tradeDate: "2026-12-20", category: "A" }, at("2026-12-21"), R2).sellFrom, "2026-12-22", "older trades keep T+2");
eq(calc({ mode: "bought", tradeDate: "2026-12-21", category: "Z" }, at("2026-12-21"), R2).why, "unconfirmed", "per-category rollout: Z not set = check with us");
R2.regimes[1].effectiveFrom = "2026-12-27"; eq(calc({ mode: "bought", tradeDate: "2026-12-21", category: "A" }, at("2026-12-21"), R2).regime, "t2", "delayed start date: old rule until then");
R2.regimes[1].status = "planned"; eq(calc({ mode: "bought", tradeDate: "2026-12-28", category: "A" }, at("2026-12-28"), R2).alt, null, "planned: no line in the result");
eq(calc({ mode: "plan", category: "A", code: "GP" }, at("2026-12-21")).netting, null, "scrip netting planned: nothing in the result");
const R3 = clone(rules); Object.assign(R3.features.scripNetting, { status: "live", effectiveFrom: "2026-12-21" });
eq(calc({ mode: "plan", category: "A", code: "GP" }, at("2026-12-21"), R3, { codes: [] }).netting, "noList", "live without a list");
eq(calc({ mode: "plan", category: "A", code: "GP" }, at("2026-12-21"), R3, { codes: ["GP"] }).netting, "eligible", "eligible share");
eq(calc({ mode: "plan", category: "A", code: "ROBI" }, at("2026-12-21"), R3, { codes: ["GP"] }).netting, "notEligible", "not on the list");
eq(calc({ mode: "bought", tradeDate: "2026-12-20", category: "A", code: "GP" }, at("2026-12-21"), R3, { codes: ["GP"] }).netting, null, "trades before the start date");
eq(J("../shared/scrip-netting-eligible.json").codes, [], "eligible list empty until DSE publishes it");

// ---- freshness
eq(R.staleDays(cal, "2026-12-21", "2026-12-21"), 0, "fresh today");
eq(R.staleDays(cal, "2026-12-17", "2026-12-21"), 2, "two trading days old warns");
ok(R.staleDays(cal, null, "2026-12-21") === Infinity, "no date counts as stale");

// ---- locale
const lb = R.makeLocale(bn.labels), le = R.makeLocale(en.labels);
eq(le.long("2026-12-22"), "Tuesday, 22 December 2026", "English date"); eq(lb.long("2026-12-22"), "মঙ্গলবার, ২২ ডিসেম্বর ২০২৬", "Bangla date");
eq(lb.tPlus(2), "T+২", "Bangla T+N"); eq(le.days(1), "1 DSE trading day", "singular");
for (const h of SLIM.HOLIDAYS) ok(bn.labels.holidayNames[h.name.toLowerCase()], "Bangla name for holiday: " + h.name);

// ---- page renders (server side) in both languages
const P = await bundle(path.join(here, "ssr-entry.jsx"), "page", { define: { "process.env.NODE_ENV": '"production"' }, write: true, stdin: undefined });
for (const [c, nm] of [[en, "en"], [bn, "bn"]]) {
  const html = P.render(c);
  ok(html.includes(c.header.headline) && (html.match(/<h1/g) || []).length === 1, nm + ": one H1");
  ok((html.match(/<main/g) || []).length === 1, nm + ": one main");
  ok(html.includes('role="combobox"') && html.includes('aria-controls="share-listbox"'), nm + ": share search is an ARIA combobox");
  ok(html.includes(c.messages.empty), nm + ": empty state before load");
  ok(c.faq.items.every((q) => html.includes(q.q.replace(/"/g, "&quot;").replace(/'/g, "&#x27;"))), nm + ": every FAQ question visible");
  ok(!/#25D366/i.test(html) && html.includes("#15803d"), nm + ": WhatsApp green #15803d");
  ok(!/\bpx-?\[|text-\[\d+px\]/.test(fs.readFileSync(path.join(root, "ShareSaleCalculator.jsx"), "utf8")), "rem text sizes only");
  ok(html.includes(c.changes.t1_announced.slice(0, 20)), nm + ": T+1 announced notice shown from the rules file");
}
const src = fs.readFileSync(path.join(root, "ShareSaleCalculator.jsx"), "utf8");
ok(!/border-l-4|border-l-\[|border-t-4/.test(src), "no coloured accent bars");
ok(/motion-reduce/.test(src), "reduced motion respected");

// ---- updater patch (python)
try {
  const out = execFileSync("python3", ["-c", `
import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(root, "updater-patch"))})
import agm_updater as U
rows=[{"code":"GP","cat":"A","type":"EQ","sector":"Telecom"},{"code":"GP","cat":"A","type":"EQ","sector":"Telecom"},{"code":"ICB1STNRB","cat":"A","type":"MF","sector":"MF"},{"code":"ZZZ","cat":"Z","type":"EQ","sector":None}]
s=U.securities_from(rows,{"GP":"Grameenphone Ltd."})
t=U.render_sale({"lastUpdated":"2026-12-17","fetched":"2026-12-21","pricesAsOf":"2026-12-21"}, s, [["Grameenphone Ltd.","AGM","","","","","12-Aug-26","","",""],["X","EGM","","","","","1-Jan-27","","",""]], [{"code":"GP"},None], [], {"year":2026})
open("/tmp/sst-sale.js","w").write(t)
print(json.dumps({"s":s,"prev":len(U.previous_securities("/tmp/sst-sale.js"))}))`], { encoding: "utf8" });
  const o = JSON.parse(out);
  eq(o.s.map((x) => [x.code, x.name]), [["GP", "Grameenphone Ltd."], ["ZZZ", "ZZZ"]], "updater: equities only, deduplicated, name falls back to code");
  eq(o.prev, 2, "updater: previous list can be read back");
  const T = await bundle("/tmp/sst-sale.js", "sale"); eq(T.RECORDS, [["GP", "12-Aug-26"]], "updater: RECORDS keeps only rows matched to a code");
  ok(R.buildIndex(T).securities.length === 2, "updater output loads in the calculator");
} catch (e) { ok(false, "updater patch test: " + e.message.split("\n")[0]); }

console.log(`\n${pass} passed, ${fail} failed`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
