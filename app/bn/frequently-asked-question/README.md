# FAQ page (English v3 and Bangla v1, 4 Dec 2026)
Routes: **/frequently-asked-question** (English, the live route; the old `/faq` is only a redirect, if the site has one) and **/bn/frequently-asked-question** (Bangla, new). Both are indexable.
Files: `FaqPage.jsx` (both languages), `FaqPageBn.jsx` (Bangla route), `faq-bn-content.json` (Bangla text), `faqRules.js`, `msearch.js` (the blog's search engine), `faq-content.json`, `icons.jsx`, `whatsapp.js`, `WhatsAppFab.jsx`, `faq-search-items.json` (built), `tools/build-search-items.mjs`, `test/faq-tests.mjs`.
Previews: `faq-page-v3(.html, -mobile.html)` (English), `faq-bn-v1(.html, -mobile.html)` (Bangla). Package zip also carries `seo/` and `public/og/faq.png`, `public/og/faq-bn.png`.

## What v2 fixed (the live page was a v1 build)
- **SEO head:** title "Frequently Asked Questions | Midway Securities", description, canonical, Open Graph, Twitter, robots, `og:image` `/og/faq.png`. Built by `buildHead(seoContent(content, { query }), site)`. A `?q=` search view is `noindex` and keeps the clean canonical.
- **Structured data:** one JSON-LD `@graph` (Organization, WebSite, WebPage, FAQPage, BreadcrumbList) from the same content as the page. FAQ answer text is generated from the visible answers (paragraphs plus list), so page and markup cannot differ. The Rich Results Test showed "No items detected" on the live page.
- **Answers are in the page HTML.** Native `<details>`, collapsed: crawlers, AI search and no-JavaScript readers get every answer. One H1. "Most Asked" and the category chips are real `#links`. Breadcrumb Home / FAQ with a link.
- **Search (English, Bangla, spelling tolerant):** the blog engine (`msearch.js`). Every question has keywords (`alias`): common misspellings, Bangla, English-letter Bangla. The question text and keywords are searched first; the answer text only when nothing matches. Shows "Closest: ..." when there is no exact match, and a WhatsApp prompt on zero results. Without JavaScript the box submits `?q=` (pass `initialQuery` from the route). Words that found nothing go to the data layer as `faq_search_no_results` (words only, no personal data): review weekly and add keywords.
- **Clean design:** blue top bar and blue eyebrow removed.
- **One source for fees, dates and contact:** `values` in `faq-content.json` (`boFee`, `scripNettingDate`, `t1Date`, `hotline`, `email`, `whatsappDisplay`, `hours`). Write `{boFee}` in any answer.

## Bangla page (v1)
- **Same component, Bangla content.** `FaqPageBn.jsx` gives `FaqPage.jsx` the content in `faq-bn-content.json`, so layout, search, structured data and links cannot drift. Language comes from `seo.inLanguage`; Bangla gets a taller line height and the Noto Sans Bengali stack (the site must load that font).
- **Indexable (owner rule: never noindex unless told).** Title, description, canonical `/bn/frequently-asked-question`, `inLanguage: bn`, `og:locale bn_BD`, `og:image /og/faq-bn.png`. **hreflang** on both pages: `en`, `bn`, `x-default` (= English), written from `seo.alternates`; the sitemap generators emit the same pairs. Visible language link (`header.altLang`): English page shows "বাংলা", Bangla page shows "English". No date on the page, as on the English page. Only a `?q=` results view is `noindex` (both languages).
- **Writing:** Bangla numerals (০-৯) and ৳ (the English page uses Tk); technical names kept in Latin where users see them in the app (QuickTrade Pro, Android, iOS, RTGS, BEFTN, NPSB, TradingView, order status names); ডিএসই, বিএসইসি, সিডিবিএল, বিও অ্যাকাউন্ট, মিডওয়ে পোর্টাল in Bangla. Phone, email and WhatsApp numbers keep Western digits so tap-to-call works. Dates and hours are Bangla text in `values`.
- **Links:** inline links and buttons keep the same keys. Link targets still go to the English pages (pricing, stocks, IPO and so on) until their Bangla twins exist; then change the target in `links` of `faq-bn-content.json` (data edit). The Home breadcrumb link is `links.home` (`/`; set to `/bn/` when the Bangla home exists).
- **Search on the Bangla page:** Bangla, English-letter Bangla and English, with spelling slips; each question has the English keywords plus Bangla ones (`alias`). Typing any full question finds it first. "টাকা তোলা" also lists the BO Account cost question below the right answer (the shared engine's spelling tolerance, same as the English page).
- **WhatsApp:** key `faq-bn` with a Bangla prefix and message (`whatsapp.js` now accepts `prefix` per message; also added to `site-shared/whatsapp-messages.json`). The "Message Us on WhatsApp" link buttons now use the tracked page message on both pages.
- **Staying in step with English:** `test/faq-tests.mjs` fails if the two files differ in question ids or order, categories, related, `oldIds`, `reviewBy`, paragraph and list counts, link keys, inline-link keys, values keys or labels. Change an English answer, then update the Bangla one (the test lists what no longer matches in structure, not meaning: re-read the Bangla text for every English wording change).
- **Search index:** `tools/build-search-items.mjs` now writes each FAQ entry with both questions (`en`, `bn`), merged keywords, `href` (English page) and `hrefBn` (Bangla page, for a Bangla search view).
- **Open:** a native-speaker read of all Bangla text (the page is live-ready and indexable; review is a content check, not a gate); Bangla twins of the pages it links to.

## What v3 changes (owner edits, 4 Dec 2026)
- **No date on the page.** The visible "Last Updated" line and `dateModified` in the structured data are removed. `seo.undated: true` keeps the validator quiet and the sitemap generator omits `lastmod` for this page. Internal `reviewBy` dates stay (never shown).
- **38 questions** (closing an account is not covered; the question and its search entry are removed; `#close-account` is ignored).
- **Inline links** in answers, written `[label](key)`: `key` is a name in `links` (or a full address). The first mention of QuickTrade Pro (to `/mobile-app`), Android (Google Play), iOS (App Store) and oms.midwaybd.com in each answer is a link; addresses outside the site open in a new tab. JSON-LD, search and the validator use the same words without the markup (`stripLinks`, `faqRaw`, `linkPieces`).
- **Documents:** Bank Account Number; no digital signature. **Charges:** no deposit or withdrawal fees. **Deposit:** dedicated Virtual Account mentioned; "Start from the Midway Portal" removed. **Deposit charges:** starts "No. Midway never charges for any deposit. However, ...".
- **Withdrawal:** fully automated (app, Portal or website); RTGS (instant) from Tk 1 lakh, BEFTN below; all transfers on the Bangladesh Bank network and its timing rules. **IPO refund:** according to DSE rules.
- **Scrip Netting and T+1:** definitions and dates only, no share lists or "unconfirmed" wording.
- **QuickTrade Pro free and approved:** adds Stop Loss and Take Profit, Advanced Orders, Pre-Market Orders, charts and depth, one login for multiple BO Accounts. **SME and ATB:** both tradable in the app; SME Platform for Qualified Investors with a portfolio of at least **Tk 10 lakh** (BSEC cut it from Tk 30 lakh; reported by BSS, 24 Nov 2026, for eligible individual investors).
- The "T-Bills and Sukuk are not open to brokerage clients" sentence now lives only in its own answer.

## Edit rules
- Add a question: append to `faq.items` (`id`, `cat`, `q`, `a[]`, optional `list`, `links[{label,key}]`, `related[ids]`, `oldIds[]`, `reviewBy`, and **`alias`: at least one Bangla and one English-letter Bangla keyword**; `node test/faq-tests.mjs` enforces it). Then run `node tools/build-search-items.mjs --into <blog data>/search-items.json` so the blog search finds it.
- Inline link: `[QuickTrade Pro](app)`. The test fails if a key does not exist or if the first mention of QuickTrade Pro, Android, iOS or oms.midwaybd.com in an answer is not a link.
- `reviewBy` marks a time-sensitive answer; `staleItems(content, today)` lists the ones past their date. A date or figure changed in English must be changed in `faq-bn-content.json` too (values: `boFee`, `scripNettingDate`, `t1Date`, `hours` in Bangla).

## Time-sensitive answers (review dates)
| Answer | Why | Review by |
|---|---|---|
| What is Scrip Netting; When can I sell shares I just bought | DSE go-live Thursday, 17 December 2026: change "starts" to "started" | 18 Dec 2026 |
| When can I withdraw after selling; (dividend record date) | T+1 due Monday, 4 January 2027: update the 2-day and 3-day text and the "starts" wording; re-read the record-date answer | 5 Jan 2027 |
| What are the DSE trading hours | Confirmed 24 Oct 2026 (10:00 am to 2:00 pm, closing session to 2:10 pm); DSE changes hours by notice (Ramadan 2027 starts about 8 Feb) | 1 Feb 2027 |

## Open items
1. **Withdrawal date tool:** when the tool exists under /tools, add one sentence and a link to the withdrawal answer ("Use our ... tool to find the exact date your money will arrive").
2. **Confirm wording:** the Virtual Account covers every deposit method; "Advanced Orders" is the app's own name for Good Till Date plus modify or cancel; RTGS "instant" applies within Bangladesh Bank's RTGS hours (the timing-rules line covers it).
3. **SME Tk 10 lakh** is not yet on the SME and ATB page (still Tk 30 lakh in 5 places) or on the Home page ("at least Tk 30 lakh" in the SME tile). The BSEC revision is reported for individual investors; check whether the institutional figure differs.
4. **IPO page** still carries its own refund timing ("usually 5 working days"); align it to "according to DSE rules".
5. **Held until facts are confirmed:** licence and registration wording, dividend and bonus-share receipt, complaints, statements.
6. **Bangla page:** built (see above). Native-speaker review of the Bangla text is still to do.
7. **Developer:** the live page still uses an older build (generic title, no canonical, no structured data). Deploy this package, then re-run the Rich Results Test. Extra H1s in the site header remain a site-shell item.

## v4 / Bangla v2 (6 Dec 2026): Modern Web Guidance standard
Standard: `claude/modern-web-guidance-standard.md`. Tested on the rendered pages (answers open) at 1280 and 360 px in both languages; search, deep links and category links re-tested.
- **Landmarks:** one `<main>`; the Most Asked section is no longer a labelled region. The site shell must not add a second `<main>` and must supply the skip link.
- **Headings:** question text is no longer an `<h3>` inside `<summary>` (browsers can drop the heading there); the categories stay `<h2>`. The questions are still in the FAQPage markup.
- **Search:** wrapped in `<search>` (was `role="search"`), `enterKeyHint="search"`, `autoCorrect` off, custom 2 px focus outline.
- **Contrast:** WhatsApp buttons `#15803d` (white text 5:1; was 3.1:1). **Text:** all sizes in `rem` (smallest 12 px); `text-scale` meta from `seo/structured-data.js`.
- **Targets:** breadcrumb Home, language link, answer buttons ("Open BO Account →"), Clear search, hotline and email links are at least 24 px; links inside sentences are exempt.
- **Motion:** the chevron and flash transitions switch off under reduced motion.
- Tests: 6 new source checks (1,020 pass).

## v5 / Bangla v3 (6 Dec 2026): links to the Withdrawal Date Calculator
- The two withdrawal answers ("How do I withdraw money?" and "When can I withdraw money after selling shares?") each carry one sentence with an inline link to the calculator: English page to `/tools/withdrawal-date-calculator`, Bangla page to `/bn/tools/withdrawal-date-calculator` (link key `withdrawalCalc` in `links` of each content file). The FAQ markup and search use the plain words.
- Until the calculator is deployed the link returns 404: remove the sentence or deploy together.

