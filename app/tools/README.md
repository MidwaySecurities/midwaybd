# Tools Hub v8 (route: /tools)

Files: ToolsHubPage.jsx, tools-content.json, toolsRules.js, icons.jsx, track.js, whatsapp.js, WhatsAppFab.jsx (React + Tailwind, mobile-first). Keep the `../seo/` folder next to this one.

## Design
Flat and clean: white cards, neutral hairline border, dark headings. No colored bars or colored edges on top, sides or bottom. Color only on buttons, links and the small icon tiles.

## How to edit
- Every tool is an entry in `groups[].tools` (name, body, href, cta, icon, optional `term` and `keyword` for search copy).
- **Switch a tool off or on:** set `"live": false` and it moves to the Coming Soon block (not a link, not in the structured data, its "Not Sure Where to Start?" shortcut is hidden). Remove the flag or set `true` to launch. Nothing else needs editing.
- A group whose tools are all off disappears. If nothing is Coming Soon, that block becomes "Missing a Tool?" with the WhatsApp idea card only.
- New group: add it to `groups` with `id`, `title`, `intro`, `seoTopic` (list of short search terms) and optional `accent` (`stocks`, `bonds`; anything else gets a neutral icon tile).
- Coming Soon tiles for tools with no entry yet: `soon.items` (name, body, icon).

## Corporate Events Calendar
Card is live at `/tools/corporate-calendar` in "Dividends, Bonus and Rights Shares". The page itself is shared separately. Until that page is deployed the link returns 404: set `"live": false` on the card to show it as Coming Soon in the meantime. Update the route in `href` if it changes (tracking slug follows the last path segment, `corporate-calendar`).

## Search description and structured data
Built from what is live by `seoContent(content)` in `toolsRules.js`: description from `seo.descriptionTemplate` + each live group's `seoTopic` + each live tool's `term` (kept to 160 characters, trailing topics drop first); ItemList from live tools; keywords from `seo.keywords` + live tools' `keyword`. For the page head use `buildHead(seoContent(content), site)`; the page already uses it for the JSON-LD graph. Update `seo.dateModified` when the page changes. Validate: `node seo/validate.mjs built.html tools-content.json`. Confirm OG image `/og/tools.png`.

## Routes to confirm
/tools, /tools/corporate-calendar, /dse-share-sale-calculator, /withdrawal-date-calculator, /dividend-calculator, /dividend-income-goal-calculator, /bonus-share-adjustment-calculator, /rights-issue-calculator, /profit-and-loss-calculator, /position-size-calculator, /which-order-type, /valuation-ratios-calculator, /bond-interest-calculator, /bond-vs-bank-deposit-calculator, /treasury-bond-center, /treasury-bond-center/auction-calendar.

## Click tracking
Every tool card and every "Not Sure Where to Start?" item fires `tool_click` (`track.js`) to dataLayer and gtag: `tool` (slug), `group`, `placement` (`start_here` or `group_card`), `page_path`, `language`. No personal data. Build a GTM trigger on the event name; pair it with BO Account opening conversions. Needs the same analytics consent as `whatsapp_click`.

## Blog
This is the only Tools page. The blog has none: its Tools links point here, and `/blog/tools` should 301 to `/tools`. Related links include "Read The Midway Blog".

## Notes
- The hub shows no live prices.
- The footer already carries the Tools link.

## v5 (6 Dec 2026): Withdrawal Date Calculator
- New group **Settlement and Withdrawals** (`id: settlement`) with the Withdrawal Date Calculator card (`/withdrawal-date-calculator`, live). The English page only: the Bangla twin (`/bn/withdrawal-date-calculator`) is reached from the tool page itself (hreflang and language link).
- New first shortcut under Not Sure Where to Start?: "I sold shares and want to withdraw the money". It hides itself if the tool is switched off.
- New FAQ: "When can I withdraw the money from a share sale?" (no number of days in the text, so it stays true when DSE moves to T+1).
- The page now sets the shortcut grid from the count (`colsFor` in `toolsRules.js`): 4 shortcuts sit four across on desktop, 3 stay three, never 3 + 1.
- **Search description:** still the v4 text. It is capped at 160 characters and the group has no `seoTopic`, because adding "withdrawal dates" would push "bond interest" out. The tool still appears in the structured data ItemList and keywords. Add `seoTopic` to the group if you would rather trade a topic for it.
- Switch the card off with `"live": false` in `tools-content.json` until the calculator is deployed: the group and the shortcut disappear and the tool moves to Coming Soon.
- Route to confirm: /withdrawal-date-calculator. Hub is now 14 tools in 4 groups.

## v6 (6 Dec 2026): Modern Web Guidance standard
Checked against Google Chrome's Modern Web Guidance (copy in the Project: `modern-web-guidance-main.zip`; standard in `claude/modern-web-guidance-standard.md`). Changes:
- **Contrast:** WhatsApp buttons are `#15803d` (white text 5:1; was `#1fa855`, 3.1:1). The WhatsApp standard colour must change on every page; until then other pages still use `#1fa855`.
- **Landmarks:** the page is a single `<main>`; the shell must not add a second one and must supply the skip link ("Skip to main content" to `main`, with `tabindex="-1"` on the target if needed). Sections are no longer labelled regions (only `nav`s are labelled); heading ids stay for links.
- **Target size:** Related Pages links have 24 px or more height.
- **Text size:** all text sizes are in `rem` (`text-[0.875rem]`), and the head carries `<meta name="text-scale" content="scale">` (added to `headToHtml` and `toNextMetadata` in `seo/structured-data.js`, so every page gets it once its text is in `rem`). Pages that still use px simply ignore it.


## v7 (7 Dec 2026)
The Withdrawal Date Calculator card and shortcut now link to the live route `/withdrawal-date-calculator`. Preview `tools-hub-v7`.

## v8 (21 Dec 2026): DSE Share Sale Calculator live
- Card **DSE Share Sale Calculator** (`/dse-share-sale-calculator`) is `live: true` in Settlement and Withdrawals, listed before the Withdrawal Date Calculator. Its shortcut "I bought shares and want to know when I can sell" comes first under Not Sure Where to Start?. **Deploy this hub together with the calculator page** (or set `"live": false` on the card until the page is up, so the hub never links to a 404).
- Five shortcuts now sit five across on large screens and three across on tablets (`colsFor`: 5 = `md:grid-cols-3 lg:grid-cols-5`).
- FAQ "When can I withdraw the money from a share sale?" ends with a line pointing to the DSE Share Sale Calculator. The FAQ names tools in plain text, so edit that line if the card is ever switched off.
- The search description is unchanged: the card has no `term`, so "bond interest" stays in the 160 characters (same choice as v5). Its keyword "when can I sell my shares DSE" is in the keywords, and the tool is in the ItemList (15 tools).
- `seo.dateModified` 2026-12-21. Preview `tools-hub-v8`. Hub is 15 tools in 4 groups.
