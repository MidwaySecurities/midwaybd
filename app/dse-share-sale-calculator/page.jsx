'use client'
import { useEffect, useMemo, useRef, useState } from "react";
import defaultContent from "./share-sale-content.json";
import defaultRules from "../shared/settlement-rules.json";
import defaultEligible from "../shared/scrip-netting-eligible.json";
import * as defaultData from "./data-source";
import site from "../seo/site.json";
import { buildGraph, graphToString, faqRaw } from "../seo/structured-data";
import { Icon } from "./icons";
import { waProps, waHref } from "./whatsapp";
import { WhatsAppFab } from "./WhatsAppFab";
import { linkPieces, fill } from "./text";
import { calculate, bdNow, makeLocale, makeCalendar, buildIndex, searchSecurities, spotStatus, regimesFor, staleDays } from "./saleRules";
import Link from "next/link";

/**
 * DSE Share Sale Calculator v1 ("When Can I Sell My Shares?"), /dse-share-sale-calculator and /bn/dse-share-sale-calculator.
 * MOBILE-FIRST: base classes = 360 px phone, `md:` = two columns.
 * Data: settlement rules from shared/settlement-rules.json (T+1 and scrip netting switch on there, by status and date, no code change);
 *   securities, categories, record dates and DSE holidays from the Corporate Calendar's daily file (data-source.js -> dseAgmData.js),
 *   so one daily run of agm_updater.py refreshes both pages. All words are in share-sale-content.json / share-sale-bn-content.json.
 * Logic: saleRules.js (pure, tested). Nothing here knows a date, a number of days or a holiday.
 * Linking: any page can link /dse-share-sale-calculator?code=GP to open the calculator with that share picked.
 * Design: white cards, hairline borders, no coloured bars. Navy for the main result, buttons and links. WhatsApp green #15803d only on WhatsApp.
 * Standards: Modern Web Guidance (claude/modern-web-guidance-standard.md): one main landmark, ARIA combobox for the share search,
 *   native radios in fieldsets, native <details>, labelled controls, rem text, 24 px+ targets, visible focus.
 */
const card = "rounded-lg border border-[#e5e7e5] bg-white";
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004990]";

function Rich({ text, links }) {
  return linkPieces(text, links).map((x, i) => x.href
    ? <a key={i} href={x.href} {...(x.external ? { target: "_blank", rel: "noopener" } : {})} className={"font-semibold text-[#004990] underline decoration-[#9db9d4] underline-offset-2 " + focus}>{x.text}</a>
    : <span key={i}>{x.text}</span>);
}

function Segment({ name, legend, options, value, onChange, cols, hint, hintId }) {
  return (
    <fieldset aria-describedby={hint ? hintId : undefined} className="min-w-0 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[0.8125rem] font-semibold">{legend}</legend>
      <div className={"grid gap-1.5 " + cols}>
        {options.map((o) => (
          <label key={o.id} className="block">
            <input type="radio" name={name} value={o.id} checked={o.id === value} onChange={() => onChange(o.id)} className="peer sr-only" />
            <span className="flex min-h-[2.75rem] cursor-pointer items-center justify-center rounded-lg border border-[#c9cdc9] bg-white px-3 py-2.5 text-center text-[0.875rem] font-semibold leading-tight text-[#004990] peer-checked:border-[#004990] peer-checked:bg-[#004990] peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#004990]">{o.label}</span>
          </label>
        ))}
      </div>
      {hint && <p id={hintId} className="mt-1 text-[0.75rem] leading-relaxed text-[#6b7280]">{hint}</p>}
    </fieldset>
  );
}

function CatChip({ cat, children }) {
  return <span className="inline-flex items-center rounded-md border border-[#c9cdc9] bg-[#f7f8f7] px-1.5 py-0.5 text-[0.75rem] font-semibold text-[#374151]">{children || cat}</span>;
}

/** Search-as-you-type share picker (ARIA 1.2 combobox with a listbox popup). */
function SharePicker({ ix, ui, catLabel, onPick, onManual }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const results = useMemo(() => searchSecurities(ix, q, 8), [ix, q]);
  const show = open && q.trim() !== "";
  const pick = (s) => { onPick(s); setQ(""); setOpen(false); };
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { if (show && results[active]) { e.preventDefault(); pick(results[active]); } }
    else if (e.key === "Escape") { setOpen(false); }
  };
  const examples = ui.examples.filter((c) => ix.byCode.has(c));
  return (
    <div>
      <label htmlFor="share-search" className="text-[0.8125rem] font-semibold">{ui.label}</label>
      <div className="relative mt-1">
        <input id="share-search" name="share" type="text" role="combobox" aria-autocomplete="list" aria-expanded={show && results.length > 0} aria-controls="share-listbox"
          aria-activedescendant={show && results[active] ? "share-opt-" + active : undefined} aria-describedby="share-hint"
          autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck="false" enterKeyHint="search" placeholder={ui.placeholder}
          value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKey}
          className={"block w-full rounded-lg border border-[#c9cdc9] bg-white px-3 py-3 text-[1rem] font-semibold text-[#111827] placeholder:font-normal placeholder:text-[#6b7280] " + focus} />
        {show && results.length > 0 && (
          <ul id="share-listbox" role="listbox" aria-label={ui.label} className="absolute inset-x-0 z-10 mt-1 max-h-80 overflow-auto rounded-lg border border-[#c9cdc9] bg-white py-1 shadow-lg">
            {results.map((s, i) => (
              <li key={s.code} id={"share-opt-" + i} role="option" aria-selected={i === active} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} onMouseEnter={() => setActive(i)}
                className={"flex min-h-[2.75rem] cursor-pointer items-center justify-between gap-3 px-3 py-2 " + (i === active ? "bg-[#e8f0f8]" : "")}>
                <span className="min-w-0"><span className="block text-[0.875rem] font-bold text-[#004990]">{s.code}</span><span className="block truncate text-[0.75rem] text-[#4b5563]">{s.name}</span></span>
                <CatChip>{catLabel(s.cat)}</CatChip>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="sr-only" aria-live="polite">{show ? (results.length ? fill(ui.results, { n: results.length }) : fill(ui.noResults, { q })) : ""}</p>
      {show && results.length === 0 && <p className="mt-1 text-[0.8125rem] text-[#8a6a0f]">{fill(ui.noResults, { q })}</p>}
      <p id="share-hint" className="mt-1 text-[0.75rem] leading-relaxed text-[#6b7280]">{ui.hint}</p>
      {ix.partial && <p className="mt-1 text-[0.75rem] leading-relaxed text-[#6b7280]">{ui.partial}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {examples.length > 0 && <span className="text-[0.75rem] text-[#6b7280]">{ui.examplesLabel}</span>}
        {examples.map((c) => (
          <button key={c} type="button" onClick={() => onPick(ix.byCode.get(c))} className={"min-h-[2rem] rounded-full border border-[#c9cdc9] bg-white px-3 text-[0.75rem] font-semibold text-[#004990] " + focus}>{c}</button>
        ))}
      </div>
      <button type="button" onClick={onManual} className={"mt-3 min-h-6 text-[0.8125rem] font-semibold text-[#004990] underline decoration-[#9db9d4] underline-offset-2 " + focus}>{ui.notListed}</button>
    </div>
  );
}

export default function ShareSaleCalculator({ content = defaultContent, rules = defaultRules, data = defaultData, eligible = defaultEligible, initialCode = null }) {
  const { seo, values, labels, links, header, inputs, picked: P, result, messages, rules: RT, changes, special, how, faq, glossary, related, legal, cta } = content;
  const lang = seo.inLanguage || "en", bn = lang === "bn", loc = makeLocale(labels);
  const waKey = content.whatsappKey || "dse-share-sale-calculator";
  const lh = bn ? "leading-[1.85]" : "leading-relaxed";
  const hName = (n) => (labels.holidayNames && labels.holidayNames[String(n).toLowerCase()]) || n;
  const ix = useMemo(() => buildIndex(data), [data]);
  const cal = useMemo(() => makeCalendar(data.HOLIDAYS || [], data.HOLIDAYS_META, rules.weekend, bn ? hName : undefined), [data, rules, bn]);
  const catLabel = (c) => fill(inputs.share.category, { cat: (labels.cats && labels.cats[c]) || c });
  const long = loc.long;
  const t = (s, extra) => fill(s, values, extra);
  const L = { ...links, whatsapp: waHref(waKey) };

  const [stock, setStock] = useState(null);
  const [manual, setManual] = useState(false);
  const [manualCat, setManualCat] = useState(rules.categories[0]);
  const [manualSpot, setManualSpot] = useState("no");
  const [mode, setMode] = useState("plan");
  const [buyDate, setBuyDate] = useState("");
  const [ovCat, setOvCat] = useState("auto");
  const [ovSpot, setOvSpot] = useState("auto");
  const [now, setNow] = useState(null); // set after load, so the server and the browser render the same first view
  const resultRef = useRef(null);

  const pickStock = (s, fromUrl) => {
    setStock(s); setManual(false); setOvCat("auto"); setOvSpot("auto");
    if (!fromUrl && typeof window !== "undefined" && window.history && s) { try { const u = new URL(window.location.href); u.searchParams.set("code", s.code); window.history.replaceState(null, "", u); } catch (e) { /* ignore */ } }
  };
  useEffect(() => {
    setNow(bdNow(rules));
    const tm = setInterval(() => setNow(bdNow(rules)), 60000);
    let code = initialCode;
    try { code = new URLSearchParams(window.location.search).get("code") || code; } catch (e) { /* ignore */ }
    if (code && ix.byCode.has(code.toUpperCase())) pickStock(ix.byCode.get(code.toUpperCase()), true);
    return () => clearInterval(tm);
  }, []);

  const records = stock ? ix.records.get(stock.code) || [] : [];
  const cat = manual ? manualCat : stock ? (ovCat !== "auto" ? ovCat : stock.cat) : null;
  const spot = manual ? manualSpot === "yes" : ovSpot === "auto" ? null : ovSpot === "yes";
  const haveShare = manual || !!stock;
  const needDate = mode === "bought" && !buyDate;
  const r = now && haveShare && !needDate ? calculate(rules, cal, { mode, tradeDate: buyDate, category: cat, code: stock && stock.code, records: manual ? [] : records, spot }, now, eligible) : null;

  const today = now ? now.date : rules.reviewedOn;
  const stale = now ? staleDays(cal, ix.fetched, now.date) >= 2 : false;
  const dateOr = (iso) => { try { return long(iso); } catch (e) { return iso; } };

  const warn = r && r.status !== "ok" ? (
    r.status === "closed" ? t(r.why === "holiday" ? messages.closedHoliday : r.why === "recordDay" ? messages.closedRecordDay : messages.closedWeekend, { date: long(r.tradeDate), weekday: labels.weekdays[new Date(r.tradeDate + "T00:00:00Z").getUTCDay()], name: r.name })
      : r.status === "invalid" ? t(messages[r.why], { from: long(cal.from) })
        : t({ calendar: messages.checkCalendar, unconfirmed: messages.checkUnconfirmed, category: messages.checkCategory, spotUnknown: messages.checkSpotUnknown, badRecord: messages.checkBadRecord }[r.why], { through: cal.through ? long(cal.through) : "", record: r.recordDate ? long(r.recordDate) : "" })
  ) : null;

  // Share card lines (category, spot status on the trade day, next spot window, record date still in words)
  const shareLines = [];
  if (stock && !manual) {
    const T = r && r.tradeDate ? r.tradeDate : today;
    let si = r && r.status === "ok" ? r.spotInfo : null;
    if (!si && now) { try { si = spotStatus(cal, records, T); } catch (e) { si = null; } }
    if (si && si.status === "spot") shareLines.push([fill(P.spot, { date: long(T) }), fill(P.spotDetail, { record: long(si.recordDate), d1: loc.short(si.window[0]), d2: loc.short(si.window[1]), days: loc.days(regimesFor(rules, T).live.spotDays) }), true]);
    if (si && si.status === "recordDay") shareLines.push([fill(P.recordDay, { date: long(si.recordDate) }), null, true]);
    if (si && si.status === "normal" && si.next) shareLines.push([fill(P.nextSpot, { record: long(si.next.recordDate), d1: loc.short(si.next.window[0]), d2: loc.short(si.next.window[1]) }), null, false]);
    (ix.textRecords.get(stock.code) || []).forEach((x) => shareLines.push([fill(P.noRecordDate, { text: x }), null, false]));
    if (!rules.categories.includes(stock.cat)) shareLines.push([fill(P.otherCategory, { cat: stock.cat }), null, false]);
  }

  const S = result.steps;
  const steps = r && r.status === "ok" ? [
    [r.mode === "bought" ? S.trade.titleBought : S.trade.title, long(r.tradeDate), S.trade.detail],
    [(r.spot ? S.settleSpot : S.settle).title, long(r.settleDate), fill((r.spot ? S.settleSpot : S.settle).detail, { days: loc.days(r.days), tPlus: loc.tPlus(r.days), cat: r.category })],
    [S.sell.title, long(r.sellFrom), r.recordDayShift ? fill(result.recordShift, { date: long(r.settleDate) }) : S.sell.detail],
  ] : [];
  const notes = [];
  if (r && r.status === "ok") {
    if (r.moved) notes.push(result.moved[r.moved]);
    if (r.skipped.length) notes.push(fill(result.skipped, { list: r.skipped.map((x) => `${x.name} (${x.from === x.to ? long(x.from) : long(x.from) + " " + labels.to + " " + long(x.to)})`).join("; ") }));
    if (r.alt) notes.push(r.alt.days == null || !r.alt.sellFrom ? fill(result.altUnknown, { start: long(r.alt.effectiveFrom) }) : fill(result.alt, { start: long(r.alt.effectiveFrom), date: long(r.alt.sellFrom) }));
    if (r.netting) notes.push(result.netting[r.netting]);
  }

  // Rules table and the "changes announced" box, from the rules file
  const live = regimesFor(rules, today).live;
  const ruleRows = RT.rows.map((row) => { const n = row.spot ? live.spotDays : live.days[row.cats[0]]; return [row.label, n == null ? "—" : fill(RT.cell, { tPlus: loc.tPlus(n), days: loc.days(n) })]; });
  const changeItems = [];
  for (const g of rules.regimes) {
    if (g.id === live.id) continue;
    if (g.status === "live" && !(g.showChangeNoticeUntil && today <= g.showChangeNoticeUntil)) continue;
    const txt = changes[g.id + "_" + g.status]; if (txt) changeItems.push(fill(txt, { date: g.effectiveFrom ? long(g.effectiveFrom) : "" }));
  }
  for (const [id, f] of Object.entries(rules.features || {})) {
    if (f.status === "off" || (f.status === "live" && !(f.showChangeNoticeUntil && today <= f.showChangeNoticeUntil))) continue;
    const txt = changes[id + "_" + f.status]; if (txt) changeItems.push(fill(txt, { date: f.effectiveFrom ? long(f.effectiveFrom) : "" }));
  }

  const graph = buildGraph(content, site);
  const catOptions = rules.categories.map((c) => ({ id: c, label: c }));

  return (
    <main lang={lang} style={bn ? { fontFamily: '"Noto Sans Bengali","Segoe UI",system-ui,sans-serif' } : undefined} className={"mx-auto max-w-7xl lg:container lg:px-8 bg-[#f7f8f7] pb-24 text-[#111827] md:pb-0 " + (bn ? "[&_.leading-relaxed]:leading-[1.85]" : "")}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graphToString(graph) }} />

      <header className="border-b border-[#e5e7e5] bg-white px-4 pb-6 pt-5 md:px-10 md:pb-10 md:pt-8">
        <div className="flex items-start justify-between gap-3">
          <nav aria-label={labels.ariaBreadcrumb} className={"text-[0.75rem] text-[#6b7280] " + lh}>
            {header.breadcrumb.map((b, i) => (
              <span key={b}>{i > 0 && " / "}{i === header.breadcrumb.length - 1 ? <span aria-current="page" className="text-[#111827]">{b}</span> : b}</span>
            ))}
          </nav>
          {header.altLang && <Link href={header.altLang.href} hrefLang={header.altLang.lang} lang={header.altLang.lang} className={"shrink-0 rounded-full border border-[#c9cdc9] px-3 py-1.5 text-[0.75rem] font-semibold text-[#004990] " + focus}>{header.altLang.label}</Link>}
        </div>
        <h1 className={"mt-4 text-[1.625rem] font-bold text-[#004990] md:text-5xl " + (bn ? "leading-[1.4] md:leading-[1.4]" : "leading-tight md:leading-tight")}>{header.headline}</h1>
        <p className={"mt-3 max-w-2xl text-[0.9375rem] text-[#4b5563] md:text-lg " + lh}>{header.subhead}</p>
        <p className={"mt-3 max-w-2xl text-[0.875rem] text-[#4b5563] md:text-[0.9375rem] " + lh}>{t(header.summary)}</p>
      </header>

      <section className="grid gap-4 px-4 py-6 md:grid-cols-2 md:gap-6 md:px-10 md:py-10">
        <div className={card + " h-fit p-4 md:p-6"}>
          <h2 id="calculator" className="text-[1.125rem] font-semibold">{inputs.title}</h2>
          <form aria-labelledby="calculator" onSubmit={(e) => e.preventDefault()} className="mt-4 grid gap-5">
            {!stock && !manual && <SharePicker ix={ix} ui={inputs.share} catLabel={catLabel} onPick={(s) => pickStock(s)} onManual={() => setManual(true)} />}

            {stock && !manual && (
              <div className="rounded-lg border border-[#c9cdc9] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[1.0625rem] font-bold text-[#004990]">{stock.code}</p>
                    <p className="text-[0.8125rem] text-[#4b5563]">{stock.name}</p>
                  </div>
                  <button type="button" onClick={() => setStock(null)} className={"shrink-0 min-h-6 text-[0.8125rem] font-semibold text-[#004990] underline decoration-[#9db9d4] underline-offset-2 " + focus}>{inputs.share.change}</button>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-[0.8125rem] text-[#4b5563]">
                  <CatChip>{catLabel(stock.cat)}</CatChip>
                  {rules.categories.includes(stock.cat) && live.days[stock.cat] != null && <span>{fill(P.settles, { tPlus: loc.tPlus(live.days[stock.cat]) })}</span>}
                </p>
                {shareLines.map(([a, b, strong], i) => (
                  <p key={i} className={"mt-2 text-[0.8125rem] leading-relaxed " + (strong ? "rounded-md bg-[#fffbea] p-2 text-[#374151]" : "text-[#4b5563]")}>{strong ? <b>{a}</b> : a}{b && <> {b}</>}</p>
                ))}
              </div>
            )}

            {manual && (
              <div className="grid gap-4 rounded-lg border border-[#c9cdc9] p-3">
                <p className="text-[0.875rem] font-semibold">{inputs.manual.title}</p>
                <Segment name="category" legend={inputs.manual.category} options={catOptions} value={manualCat} onChange={setManualCat} cols="grid-cols-4" hint={inputs.manual.categoryHint} hintId="cat-hint" />
                <Segment name="spot" legend={inputs.manual.spot} options={inputs.manual.spotOptions} value={manualSpot} onChange={setManualSpot} cols="grid-cols-2" hint={inputs.manual.spotHint} hintId="spot-hint" />
                <button type="button" onClick={() => setManual(false)} className={"justify-self-start min-h-6 text-[0.8125rem] font-semibold text-[#004990] underline decoration-[#9db9d4] underline-offset-2 " + focus}>{inputs.manual.back}</button>
              </div>
            )}

            <Segment name="mode" legend={inputs.mode.legend} options={inputs.mode.options} value={mode} onChange={setMode} cols="grid-cols-2" />
            {mode === "bought" && (
              <div>
                <label htmlFor="buy-date" className="text-[0.8125rem] font-semibold">{inputs.buyDate.label}</label>
                <input id="buy-date" name="buy-date" type="date" required value={buyDate} min={cal.from} max={now ? now.date : undefined} onChange={(e) => setBuyDate(e.target.value)} aria-describedby="buy-date-hint"
                  className={"mt-1 block w-full rounded-lg border border-[#c9cdc9] bg-white px-3 py-3 text-[1rem] font-semibold text-[#111827] " + focus} />
                <p id="buy-date-hint" className="mt-1 text-[0.75rem] leading-relaxed text-[#6b7280]">{inputs.buyDate.hint}</p>
              </div>
            )}

            {stock && !manual && (
              <details className="rounded-lg border border-[#e5e7e5] p-3">
                <summary className={"min-h-6 cursor-pointer py-1 text-[0.8125rem] font-semibold text-[#004990] " + focus}>{inputs.advanced.summary}</summary>
                <p className="mt-2 text-[0.75rem] leading-relaxed text-[#6b7280]">{inputs.advanced.note}</p>
                <div className="mt-3 grid gap-4">
                  <Segment name="ov-category" legend={inputs.advanced.category} options={[{ id: "auto", label: inputs.advanced.auto }, ...catOptions]} value={ovCat} onChange={setOvCat} cols="grid-cols-3 sm:grid-cols-5" />
                  <Segment name="ov-spot" legend={inputs.advanced.spot} options={[{ id: "auto", label: inputs.advanced.auto }, { id: "no", label: inputs.advanced.no }, { id: "yes", label: inputs.advanced.yes }]} value={ovSpot} onChange={setOvSpot} cols="grid-cols-3" />
                </div>
              </details>
            )}
          </form>
        </div>

        <div ref={resultRef} className={card + " h-fit p-4 md:p-6"}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[1.125rem] font-semibold">{result.title}</h2>
            <span className="rounded-md bg-[#fff3c4] px-2 py-1 text-[0.75rem] font-bold text-[#8a6a0f]">{result.estimate}</span>
          </div>

          {stale && <p role="status" className="mt-4 rounded-lg border border-[#fad870] bg-[#fffbea] p-3 text-[0.8125rem] leading-relaxed text-[#4b5563]">{fill(result.stale, { listUpdated: ix.listUpdated ? dateOr(ix.listUpdated) : "" })}</p>}

          <div aria-live="polite">
            {!r && <p className="mt-4 rounded-lg bg-[#f7f8f7] p-4 text-[0.875rem] leading-relaxed text-[#4b5563]">{!haveShare ? messages.empty : messages.emptyDate}</p>}

            {warn && (
              <div role="alert" className="mt-4 rounded-lg border border-[#fad870] bg-[#fffbea] p-3 text-[0.875rem] leading-relaxed text-[#4b5563]">
                <p>{warn}</p>
                {r.status === "check" && (
                  <a {...waProps(null, waKey, "page_cta")} className={"mt-2 inline-flex min-h-6 items-center gap-2 text-[0.875rem] font-semibold text-[#004990] " + focus}><Icon name="whatsapp" className="h-4 w-4" />{messages.askUs}</a>
                )}
              </div>
            )}

            {r && r.status === "ok" && (
              <>
                <div className="mt-4 rounded-lg bg-[#e8f0f8] p-4">
                  <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-[#004990]">{r.sellableNow && !r.isToday ? result.now : result.bigLabel}</p>
                  <p className="mt-2 text-[1.375rem] font-bold leading-tight text-[#004990] md:text-[1.625rem]">
                    {long(r.sellFrom)}{r.isToday && <span className="ml-2 rounded bg-white px-1.5 py-0.5 align-middle text-[0.75rem] font-bold text-[#004990]">{result.today}</span>}
                  </p>
                  <p className="mt-2 text-[0.8125rem] text-[#4b5563]">{stock && !manual ? <b className="text-[#111827]">{stock.code}</b> : null}{stock && !manual ? " · " : ""}{catLabel(r.category)} · {loc.tPlus(r.days)}</p>
                </div>

                <h3 className="mt-5 text-[0.9375rem] font-semibold">{result.stepsTitle}</h3>
                <ol className="mt-2 divide-y divide-[#e5e7e5]">
                  {steps.map(([title, date, detail], i) => (
                    <li key={i} className="flex gap-3 py-3">
                      <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#c9cdc9] text-[0.75rem] font-semibold text-[#4b5563]">{loc.num(i + 1)}</span>
                      <div>
                        <p className="text-[0.875rem] font-semibold">{title}: <span className="text-[#004990]">{date}</span></p>
                        <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-[#6b7280]">{detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                {notes.map((n, i) => <p key={i} className="mt-2 rounded-lg bg-[#f7f8f7] p-3 text-[0.8125rem] leading-relaxed text-[#4b5563]">{n}</p>)}
                <a href={links.withdrawCalc} className={"mt-4 inline-flex min-h-6 items-center text-[0.875rem] font-semibold text-[#004990] " + focus}>{result.withdraw} →</a>
              </>
            )}
          </div>

          <p className="mt-4 text-[0.75rem] leading-relaxed text-[#6b7280]">
            {fill(result.dataNote, { asOf: ix.asOf ? dateOr(ix.asOf) : "", listUpdated: ix.listUpdated ? dateOr(ix.listUpdated) : "" })}{" "}
            <a href={(data.SOURCE && data.SOURCE.url) || "https://www.dse.com.bd/corporate-actions"} target="_blank" rel="noopener" className={"font-semibold text-[#004990] " + focus}>{result.sourceLink} ↗</a>
          </p>
        </div>
      </section>

      <section className="px-4 pb-6 md:px-10 md:pb-10">
        <h2 id="how-it-works" className="text-xl font-semibold md:text-2xl">{how.title}</h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-3 md:gap-4">
          {how.items.map((h, i) => (
            <li key={h.title} className={card + " p-4"}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e8f0f8] text-[0.8125rem] font-semibold text-[#004990]">{loc.num(i + 1)}</span>
              <p className="mt-3 text-[0.9375rem] font-semibold">{h.title}</p>
              <p className="mt-1 text-[0.875rem] leading-relaxed text-[#4b5563]"><Rich text={t(h.body)} links={L} /></p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 px-4 pb-6 md:grid-cols-2 md:gap-6 md:px-10 md:pb-10">
        <div className={card + " p-4 md:p-6"}>
          <h2 id="rules" className="text-[1.125rem] font-semibold">{RT.title}</h2>
          <table className="mt-3 w-full text-left text-[0.875rem]">
            <thead><tr className="border-b border-[#e5e7e5] text-[0.75rem] text-[#6b7280]"><th scope="col" className="py-2 pr-3 font-semibold">{RT.colWhat}</th><th scope="col" className="py-2 font-semibold">{RT.colWhen}</th></tr></thead>
            <tbody>{ruleRows.map(([a, b]) => <tr key={a} className="border-b border-[#e5e7e5] last:border-0"><th scope="row" className="py-2.5 pr-3 font-semibold">{a}</th><td className="py-2.5 text-[#004990]">{b}</td></tr>)}</tbody>
          </table>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-[#4b5563]">{RT.note}</p>
        </div>
        <div className="grid h-fit gap-4">
          {changeItems.length > 0 && (
            <div className={card + " p-4 md:p-6"}>
              <h2 id="changes" className="text-[1.125rem] font-semibold">{changes.title}</h2>
              <ul className="mt-3 grid gap-2">{changeItems.map((c) => <li key={c} className="text-[0.8125rem] leading-relaxed text-[#4b5563]">{c}</li>)}</ul>
              <p className="mt-3 text-[0.75rem] text-[#6b7280]">{fill(changes.checked, { date: long(rules.reviewedOn) })}</p>
            </div>
          )}
          <div className={card + " p-4 md:p-6"}>
            <h2 id="ipo-bonus-rights" className="text-[1.125rem] font-semibold">{special.title}</h2>
            <p className="mt-2 text-[0.8125rem] leading-relaxed text-[#4b5563]"><Rich text={special.body} links={L} /></p>
          </div>
        </div>
      </section>

      <section className="px-4 pb-6 md:px-10 md:pb-10">
        <h2 id="faq" className="text-xl font-semibold md:text-2xl">{faq.title}</h2>
        <div className="mt-4 grid gap-3">
          {faq.items.map((q, i) => (
            <details key={q.q} id={"q" + (i + 1)} className={card + " group p-4"} open={i === 0}>
              <summary className={"flex min-h-6 cursor-pointer list-none py-1 items-start justify-between gap-3 text-[0.9375rem] font-semibold " + focus}>
                <span>{q.q}</span><span aria-hidden="true" className="text-[#004990] transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
              </summary>
              {faqRaw(q, values).map((p) => <p key={p} className="mt-2 text-[0.875rem] leading-relaxed text-[#4b5563]"><Rich text={p} links={L} /></p>)}
            </details>
          ))}
        </div>

        <h2 id="glossary" className="mt-8 text-xl font-semibold md:text-2xl">{glossary.title}</h2>
        <dl className="mt-4 grid gap-3 md:grid-cols-2 md:gap-4">
          {glossary.items.map((g) => (
            <div key={g.term} className={card + " p-4"}>
              <dt className="text-[0.875rem] font-semibold text-[#004990]">{g.term}</dt>
              <dd className="mt-1 text-[0.8125rem] leading-relaxed text-[#4b5563]">{g.def}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="px-4 pb-4 text-[0.75rem] leading-relaxed text-[#6b7280] md:px-10">{legal}</p>
      <nav aria-label={labels.ariaRelated}>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 px-4 pb-6 md:px-10">
          {related.map((l) => <li key={l.href}><a href={l.href} className={"inline-block py-1.5 text-[0.875rem] font-semibold text-[#004990] " + focus}>{l.label} →</a></li>)}
        </ul>
      </nav>

      <section className="bg-[#004990] px-4 py-6 text-white md:flex md:items-center md:justify-between md:gap-12 md:px-10 md:py-9">
        <div>
          <h2 className="text-xl font-semibold md:text-2xl">{cta.title}</h2>
          <p className="mt-2 max-w-xl text-[0.875rem] leading-relaxed text-[#dbe7f3] md:text-base">{cta.body}</p>
        </div>
        <div className="mt-4 flex flex-col gap-3 md:mt-0 md:shrink-0 md:flex-row">
          <a href={links.app} className="rounded-lg bg-[#fad870] px-5 py-3.5 text-center text-[0.9375rem] font-semibold text-[#004990] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:px-6 md:py-3">{cta.primary}</a>
          <a href={links.openBo} className="rounded-lg border border-white px-5 py-3.5 text-center text-[0.9375rem] font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:px-6 md:py-3">{cta.secondary}</a>
          <a {...waProps(null, waKey, "page_cta")} className="flex items-center justify-center gap-2 rounded-lg bg-[#15803d] px-5 py-3.5 text-[0.9375rem] font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:px-6 md:py-3">
            <Icon name="whatsapp" className="h-5 w-5" />{cta.whatsapp}
          </a>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-[#e5e7e5] bg-white p-3 md:hidden">
        <a href={links.app} className={"flex-1 rounded-lg bg-[#004990] py-3 text-center text-[0.875rem] font-semibold text-white " + focus}>{cta.primary}</a>
        <a {...waProps(null, waKey, "mobile_bar")} aria-label={labels.ariaWhatsapp} className={"flex w-12 items-center justify-center rounded-lg bg-[#15803d] text-white " + focus}><Icon name="whatsapp" className="h-6 w-6" /></a>
      </div>
      <WhatsAppFab pageKey={waKey} label={labels.chatWhatsapp} />
    </main>
  );
}
