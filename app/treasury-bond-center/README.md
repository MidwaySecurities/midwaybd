# Treasury Bond Center (v5): React/Tailwind + JSON

Files: `TreasuryBondCenterPage.jsx`, `treasury-bond-center-content.json`, `centerRules.js`, `YieldCurve.jsx`, `yield-curve.json`, `icons.jsx`, `whatsapp.js`, `WhatsAppFab.jsx`. Needs the `../seo` package beside it.
Mobile-first (base = phone, `md:` = desktop). Brand colors as arbitrary values, no Tailwind config needed.

## What Is New In v5 (30 Nov 2026, later)
- **Reissued Bonds: Reading an Auction Result is now click to expand.** A collapsed bar (title, "Show / Hide", chevron) like the IPO Pipeline and the corporate calendar. Native `<details>`: works without JavaScript and the text stays in the page. A link to `#reissued-bonds` opens it. Labels: `reissue.showLabel` / `reissue.hideLabel`.
- **20-Year yield now shows on the chart.** The chart axis was fixed at 8% to 10% (11.5% for one tenor), but the 20-Year yield is 10.53%, so its point and label were drawn above the chart and cut off on mobile and desktop. The axis range and ticks now come from the data (whole-percent ticks, headroom for the top label), and labels at the chart edges are kept inside it. Nothing about the range is typed in any more.
- **Good to Know note shortened (owner):** removed "For now, the one Sukuk listed on the stock market can be traded through Midway. Minimum ৳1 lakh. Ask us on WhatsApp about charges." The note now ends after the Treasury Bills and Government Sukuk sentence. (The FAQ answer "Can I buy Treasury Bills or Sukuk through Midway?" still carries its own "one Sukuk listed" sentence: not changed.)

## What Was New In v4 (30 Nov 2026)
- **"September 2026 auctions" heading:** the live page shows a month typed into the results line, above November results. This build has no month in that line (`results.subtitle` is generic), so it cannot go stale. Results rows are written by the updater with their own dates.
- **SEO:** `seoContent(content, yieldData)` (in `centerRules.js`) feeds both the head (`buildHead` / `toNextMetadata`) and the JSON-LD. `seo.dateModified` is the later of the value the updater writes (only when the data changed) and the yield curve's own date. Title "Treasury Bond Auctions and Yields in Bangladesh | Midway", description unchanged. `lib/seo.js` and `page-metadata.csv` in `midway-seo-dev-handoff` now carry the same text (they had a shorter version).
- **AIT wording (owner, 30 Nov):** FAQ now says AIT is 10% for individual investors (not tax advice).
- **Clean design:** no coloured bars or edge borders on cards or callouts.
- **Data refreshed to 30 Nov 2026** (results to the 24 Nov auctions, next auction 8 Dec, yield curve of 29 Nov).
- **Site shell items for the developer** (not in this package): extra H1 tags from the header, logo `alt` text, footer Terms link (fixed in `footer-jsx` v5).

## Sections
Header (+ "New to bonds?" link) · yield curve with tenor toggle · Next Auction box (apply-by date) · Recent Auction Results · Auction Frequency · Calculator card · Reissued Bonds explainer with worked example (sample figures, labelled) · glossary · How to Apply · CTA · disclaimer · mobile sticky bar.

## Data
`python ../gsec-daily-update/gsec_update.py --publish-center .` refreshes `yield-curve.json`, `results.rows`, `nextAuction` and `seo.dateModified` (only when the data changed) from Bangladesh Bank. Everything else is hand-edited copy.

## Rules applied
- Apply in the Midway Portal by Thursday 1:00 PM for next week's auction (Sunday rule removed, 7 Oct 2026).
- Portal link `https://portal.midwaybd.com/`. No bond fee shown (WhatsApp only). Reissue wording, AIT (10% for individuals), BB deposits interest and principal.
- T-Bills and Government Sukuk auctions are not open to brokerage clients. (The "one listed Sukuk" sentence is off the Good to Know note since 30 Nov; it remains in the FAQ.)

## Open items
1. ~~Compliance read~~ Replaced by the disclaimer line: all data are taken from Bangladesh Bank's website.
2. Final routes: `/government-bonds`, `/treasury-bond-center/auction-calendar`, `/bond-interest-calculator`.
3. Worked example uses sample figures; keep the "Illustrative" badge.
4. Preview files `treasury-bond-center-v5(.html/-mobile.html)` are rendered from this JSX.


## v6 (23 Dec 2026)
Next Auction box: when the updater (v6) finds no bond auction clients can still apply for, it sets `nextAuction.awaiting: true` and clears tenor, date, amount and apply-by; the box shows `awaitingTitle` ("Next Auction Dates Not Published Yet") and `awaitingText`, then the apply note and the Portal button. Deploy the JSX and the JSON together: the new keys on an older JSX give a blank box. The updater leaves the box alone when `awaitingTitle` is missing or when the calendar could not be read. Preview `treasury-bond-center-v6` shows that state (23 Dec 2026).

Also in v6: WhatsApp green is `#15803d` (site standard), and the JSON holds Bangladesh Bank data as of 23 Dec 2026. Run the updater after deploying.
