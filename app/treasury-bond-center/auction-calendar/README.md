# Auction Calendar (v5): React/Tailwind + JSON

Files: `AuctionCalendarPage.jsx`, `auction-calendar-content.json`, `auctionRules.js`, `icons.jsx`, `whatsapp.js`, `WhatsAppFab.jsx`. Needs the `../seo` package (site.json, structured-data.js) beside it.
Mobile-first: phone = cards, desktop (`md:`) = tables. Real brand colours; green = Government Bonds accent.

## What Is New In v5 (30 Nov 2026, rev 2): Live-Page Fixes, SEO and Structured Data
Fixes for the errors found on the live page (midwaybd.com, 30 Nov). The live page still runs an older build.
- **Apply-by rule:** already right in v4 (Thursday 1:00 PM). The live "Sunday 11:00 AM" line disappears once this build is deployed.
- **Treasury Bill table:** "Auction Date" is now the date of the last result (for example 22 Nov 2026, issue 23 Nov), never a list of upcoming calendar dates. `gsec-daily-update` writes it (see its README); it also refuses to publish a result dated in the future.
- **SEO:** content JSON has a `seo` block (unique title, description, canonical path, OG image `/og/auction-calendar.png`, breadcrumb, sources). Head: `buildHead(seoContent(content), site)` or `toNextMetadata(...)`. The title is "Treasury Bond Auction Calendar | Midway Securities Ltd." (53 characters).
- **Structured data:** JSON-LD `@graph` (Organization, WebSite, WebPage, FAQPage, BreadcrumbList) built from the same JSON, so it matches the visible text. `seo.dateModified` is set by the updater only when the data really changed.
- **New FAQ** ("Auction Calendar Questions", 6 items) built from statements already approved on the Bond Center and this page. It feeds the FAQPage markup, so the visible text and the markup cannot differ. Edit `faq.items` in the JSON; both follow.
- **AIT wording (owner, 30 Nov):** "10% AIT for Individuals". The page no longer says a flat 10% for everyone. Companies and institutions are not named; compliance should still confirm the rate for them.
- **Structure:** one H1 (page title), header is a `<header>`, FAQ sections have ids. Clean design: no coloured bars or edge borders on cards (the Special Auction block and the auction cards are now plain white cards).
- **Not in this package (site shell, for the developer):** the live page has three H1 tags (an empty one and the logo text come from the site header, before this page's own H1), the QuickTrade Pro logo image has no `alt`, and the shared footer's "Terms of Use" link was `#` (fixed in `footer-jsx` v5). Use one H1 per page and give the logo images `alt` text.
- **Taka sign (rev 3, 30 Nov):** every ৳ is drawn 20% larger than the text around it (`Taka` component and `tk()` helper at the top of the page file; use `tk()` for any JSON string that holds ৳).
- **Figure alignment (rev 2, 30 Nov):** all figures use tabular digits so decimals and thousands line up; the Reissue chips sit in a fixed slot after the issue date; the Last Results and Bill tables are narrower so each figure stays near its label; phone cards for results and bills now show the tenor on the left and the cut-off yield on the right of the top row, with the dates and coupon in a two-column grid beneath.
- **datePublished** is set to 7 Oct 2026 (first build). Change it to the go-live date if different.

## Update
Daily/monthly: `gsec-daily-update/gsec_update.py --publish auction-calendar-content.json` rewrites the data sections (see its RUNBOOK.md). Hand edits still work.

## What Is New In v4 (15 Nov 2026): Month Selector
- The calendar now shows every month listed in `calendar.months` (currently November and December 2026) as tabs. Clicking a tab swaps the table (desktop) or cards (phone). Opening `...#2026-12` deep-links to December.
- Bangladesh Bank publishes its calendar a quarter or more ahead (FY2026-27 is out through December 2026). The tabs grow automatically as you add a month to the JSON. Show at most three months.
- Each auction shows Completed / Today / Next Auction (computed in Dhaka time after the page loads) and an "Apply by Thursday, 1:00 PM" line; once the cut-off has passed it reads "Applications closed".
- Special auctions (Bangladesh Bank adds some outside its calendar) are automatic. `gsec-daily-update` reads Bangladesh Bank's Auction Notices and writes `calendar.specials` (ref, noticeDate, tenor, amount, yearsLeft, coupon, reissue, noticeUrl). The page shows each as a gold-edged Special Auction block above the month tabs (notice date, tenor, amount, link to the notice, WhatsApp link). It leaves when the results appear, or 10 days after the notice (the page also hides it by itself after 10 days). Nothing is switched on by hand. The notice has no auction date, so none is shown.
- Tab clicks push `{event:"calendar_month_select", month}` to `dataLayer`.
- 3-Year Floating Rate bonds stay out of the page entirely (unconfirmed whether Midway facilitates them). No footnote.
- The notes under the calendar and the source line were removed (15 Nov, owner's decision). The page-level disclaimer about Bangladesh Bank data stays.

## Monthly Update (JSON, manual or by the tool)
`calendar.asOf` (today, YYYY-MM-DD), `calendar.months[]` (`key` "2026-12", `label` "December 2026", `auctions[]` with `date`, `amounts` by tenor in ৳ Crore), `calendar.specials[]` (written by the tool), `lastResults.month/rows`, `bills.month/rows` (bill rows: `tenor`, `auctionDate`, `issueDate`, `cutoff`, plus `auctionIso`/`issueIso` written by the tool), `seo.dateModified`.
Totals are computed on the page from the amounts. Drop a month once it is fully past (keep the current month and the next one or two).
Set `reissue: false` on a result row if it is a new issue.

## Policy carried in
- No bond fee on this page (0.4% auction fee and bond trading fees are told on WhatsApp). Copy says "Charges are shared when you contact us on WhatsApp."
- "Reissue", never "reopened". Bonds only; Treasury Bills shown as Information Only (not purchasable through brokerage houses). Government Sukuk primary auctions also not available through brokerages.
- Interest every 6 months and principal at maturity paid by Bangladesh Bank into the client's bank account; AIT deducted by Bangladesh Bank (10% for individuals; wording owner-approved 30 Nov 2026). No yield promises, no tax advice.
- Links: Treasury Bond Center, Government Bonds (#reissued-bonds anchor), Bond Interest Calculator. Portal URL is real: `https://portal.midwaybd.com/`.

## Changes from v1 to v3
(older notes, kept for history)
Real colours; calendar leads the page; mobile cards instead of a squeezed table; "Re-issue" reworded to Reissue with a plain explainer; apply steps, After You Buy and calculator link added; bills labelled Information Only with the brokerage restriction; cut-off yield definition aligned to the knowledge base; disclaimer adds "returns not guaranteed".

## Verified against Bangladesh Bank (7 Oct 2026)
- Oct bond dates and amounts (13, 19, 27 Oct) match the official calendar. 19 Oct is a Monday and is on the official list.
- Last results rebuilt from the official results table: cut-off yields 8.87 / 8.64 / 8.54 / 9.34 / 9.35 (the social graphic's 9.39 to 10.40 did not match and was dropped). Issue date for the 2-Year row corrected to 27 May 2009. Years Left column added. Auction dates (1, 8, 15, 22 Sep) are inferred from Bangladesh Bank issue dates (the next day).
- Bill cut-offs updated to the 4 Oct auction: 91d 8.13%, 182d 8.37%, 364d 8.59%, 14d 10.05%.

## Check Before Publishing
1. Apply-by rule: Thursday 1:00 PM (for next week’s auction) confirmed by Midway, 7 Oct 2026. Sunday rule removed.
2. ~~Portal URL~~ Done.
3. ~~Compliance read~~ Replaced by the disclaimer line: all data are taken from Bangladesh Bank's website. Page is final.


## v6 (23 Dec 2026)
When no bond auction is ahead on the published calendar, the page shows `calendar.labels.awaiting` under the month selector ("Bangladesh Bank has not published its next Treasury Bond auction dates. This page updates as soon as it does."). It shows only when the updater (v6) has read the calendar and found nothing ahead (`calendar.awaitingNext: true`) and no listed date is still to come. The updater keeps the last month with auctions when nothing newer is published. Preview `auction-calendar-page-v6` shows that state (23 Dec 2026).

Also in v6: WhatsApp green is `#15803d` (site standard), and the JSON holds Bangladesh Bank data as of 23 Dec 2026. Run the updater after deploying.
