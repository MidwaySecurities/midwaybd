# DSE Share Sale Calculator v1 ("When Can I Sell My Shares?"), 21 Dec 2026
Routes: `/dse-share-sale-calculator` (English) and `/bn/dse-share-sale-calculator` (Bangla). Previews: `dse-share-sale-calculator-v1(.html / -mobile.html)` and `dse-share-sale-calculator-bn-v1(.html / -mobile.html)`.

## What it answers
"I bought (or am buying today) this share. From which day can I sell it?" The visitor searches for the share by code or company name. The page shows its DSE category, whether it is on the spot market on the trade day (worked out from the company's record date), and the first day it can be sold, step by step, with any holiday that was skipped. Fallback: "I can't find my share" (choose category and spot yourself). Overrides for category and spot are under a closed "Change the category or spot setting" panel.

Any page can link a share straight in: `/dse-share-sale-calculator?code=GP` (Corporate Calendar rows, company reports, blog posts).

## Rules (owner and Midway Operations, 21 Dec 2026)
1. Bought shares can be sold from settlement: A, B, N = 2 DSE trading days after the buy, Z = 3, spot market = 1 (ATB = 4, kept in the rules file; ATB and SME are not in scope and show "ask us").
2. Spot market = the two trading days before a record date. Any record date counts (dividend or not).
3. A share does not trade on its own record date: a buy that day is refused; "Buying today" moves to the next trading day; a settlement that lands on the record date moves the sell day to the next trading day.
4. A record date on a Friday, Saturday or holiday is treated as an error on DSE's list ("please check with us"), when it could affect the trade.
5. "Buying today" after the continuous close (2:20 PM, `tradingClose`) trades the next trading day.
6. Outside the loaded DSE holiday list, the page says "check with us". Record date text: "(new)" = revised date, used; "(Cancelled)" ignored; words ("To be announced") = no record date yet, shown on the share card; a company with several rows uses all of them.

## Files
- `ShareSaleCalculator.jsx` (page, mobile first) and `ShareSaleCalculatorBn.jsx` (Bangla wrapper, same component).
- `share-sale-content.json`, `share-sale-bn-content.json`: all words, SEO block, FAQ (7), glossary. Same structure and placeholders (a test checks).
- `saleRules.js`: pure logic (calendar, record-date parsing, spot window, search, result). No clock, no network.
- `data-source.js`: one line that points at the daily data file. **Point it at the website's `dseSaleData.js`.**
- `../shared/settlement-rules.json`: the rules and the change switches. `../shared/scrip-netting-eligible.json`: the scrip netting list (empty).
- `sample-data/dseSaleData.js` (21 Dec 2026 run: 360 DSE equities from the live DSE feed, record dates from DSE's 17 Dec list, 2026 holidays) and `sample-data/dseAgmData.js` (the calendar file you sent).
- `updater-patch/`: `agm_updater.py` v1.7 (full file), `agm_updater-v1.7.patch` (diff against v1.6), plus the unchanged `derive.py` and `browser_js.py` so it runs as is.
- `icons.jsx`, `WhatsAppFab.jsx`, `whatsapp.js` (keys `dse-share-sale-calculator` and `-bn`, also added to `site-shared/`), `text.js`.
- `test/share-sale-tests.mjs`: 633 checks. Run `node test/share-sale-tests.mjs` (needs esbuild, react and python3).

## Daily data: one run, both pages (for the team member who updates the Corporate Calendar)
Nothing changes in his routine. Replace `agm_updater.py` with v1.7 and run it as now. The same run writes two files:
- `dseAgmData.js` (the calendar, unchanged), and
- `dseSaleData.js` beside it (or at `output_sale_js` in `config.json`): every DSE equity (code, name, category, sector) from DSE's live snapshot, each company's record dates, and the DSE holidays. About 40 KB (9 KB compressed), versus 184 KB for the calendar file, so the calculator page stays light.
Safety: if the snapshot returns fewer than `min_securities` (300) equities, the previous list is kept. If the calendar's own validation fails, neither file is touched. If the sale file cannot be written, the calendar run still succeeds and logs the error.
Freshness on the page: "Category from the DSE as of <date>. Record dates from the DSE's AGM/EGM list updated <date>." If the data is 2 or more trading days old: "Based on the DSE list updated <date> ... please confirm with us before trading."
Not live per visit: a visitor's browser cannot read DSE data (DSE blocks other sites), so the page reads the daily file. Category changes are rare, so daily is enough.

## Switching on DSE changes (data only, no code)
Edit `shared/settlement-rules.json`, set `reviewedOn` and `reviewBy`, run the tests, deploy.
- **T+1 confirmed:** in the `t1` regime set `status` to `"live"` and `effectiveFrom` to the start date; fill `days` for each category, `spotDays` and `atbDays` (leave a category `null` if DSE phases it in: that category shows "check with us"). Optional: `showChangeNoticeUntil` keeps a "From <date> ..." notice in the Changes box. Trades before the date keep T+2 automatically.
- **T+1 delayed:** change `effectiveFrom`. **Postponed with no date:** `status` `"planned"`.
- While `announced`, results for trades on or after the date show today's rule plus a labelled "If T+1 settlement starts on <date> as the DSE announced: <date>" line. Today this cannot appear yet: 4 Jan 2027 is past the loaded holiday list, so those trades show "check with us" until DSE publishes 2027 holidays.
- **Scrip netting live:** in `features.scripNetting` set `status` `"live"` and `effectiveFrom`, and put DSE's list in `shared/scrip-netting-eligible.json` (`codes`, `asOf`, `source`). Results then say whether the share is eligible for same-day resale. Live with an empty list: "ask us before selling on the day you buy".
- Changes box text per state lives in the content files (`changes.t1_announced`, `t1_live`, `scripNetting_planned`, ...). Titles, descriptions and FAQ never mention T+1 or scrip netting (a test checks).
- A test fails after `reviewBy` (15 Jan 2027), so the rules are re-checked at least monthly.
- Assumption to confirm: the `t1` regime's per-category days (A, B, N = 1) are as announced; Z and spot under T+1 are not published (left empty).

## 2027 holidays (before 29 December 2026)
The calculator uses the holiday list the updater scrapes from DSE (2026, through 31 Dec). From about 29 Dec, any trade settling in 2027 shows "check with us" until DSE publishes 2027 trading holidays and the next run picks them up. Note: DSE's holiday page lists one year at a time; in early January, trades from late December 2026 may also show "check with us" (rare; acceptable).

## SEO and structured data
Titles 52 (English) and 55 (Bangla) characters; descriptions 136 and 144. JSON-LD `@graph`: Organization, WebSite, WebPage, WebApplication, FAQPage (7), BreadcrumbList; built from the content files. hreflang en, bn, x-default (English). Indexable. `seo.undated` (no visible date line; the data date is shown in the result). Validator: PASS, 0 errors, 0 warnings, both languages. Share images `/og/dse-share-sale-calculator.png` and `-bn.png` are still to make (next share-image batch). Developer: render the head with `buildHead(content, site)` (or `toNextMetadata`); Bangla route needs `<html lang="bn">` and Noto Sans Bengali.

## Standards
Modern Web Guidance: one `<main>`, share search is an ARIA 1.2 combobox (arrow keys, Enter, Escape, live count), native radios in fieldsets, native `<details>` FAQ and overrides, labelled controls, rem text, 24 px+ targets, visible focus, reduced motion, WhatsApp `#15803d`. Tested in a browser at 1280 and 360 px in both languages (no console errors). No coloured bars. No fee figures, no promises of returns, no CSE wording.

## Also updated (not live)
- Tools Hub (`tools-hub-jsx/tools-content.json`): card in Settlement and Withdrawals, plus a "Not Sure Where to Start?" shortcut, with `"live": false` (shows as Coming Soon). Remove the flag at launch.
- Sitemap (`midway-sitemap/site-pages.json`): entry with `live: false`, `bnLive: false`. Set both true at launch, then rebuild sitemaps and `llms.txt`.
- `site-shared/whatsapp-messages.json` and `whatsapp.js`: the two new keys.

## Open items
1. Operations: IPO, bonus and rights shares: when each becomes sellable (the page says "ask us" for now).
2. T+1 per-category days and spot under T+1, when DSE confirms.
3. Four rows on DSE's 17 Dec list have venue text instead of a company name, so the updater cannot match them to a code (no spot flag for those companies). Developer: improve the PDF row parsing or add them to `names_override.json`.
4. Kay & Que's name was missing on DSE's companies page in the 21 Dec snapshot (the updater reads names from each company page, so the live run should have it; otherwise it falls back to the code).
5. Corporate Calendar: link each company row to `/dse-share-sale-calculator?code=<CODE>`.
6. Bangla text needs a native-speaker read.
7. Developer: switch the Withdrawal Date Calculator to `shared/settlement-rules.json` (same rules; one place to switch T+1).
