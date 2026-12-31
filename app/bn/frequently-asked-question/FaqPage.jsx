'use client';
import { useState, useEffect, useMemo, useRef } from "react";
import defaultContent from "./faq-content.json";
import site from "@/app/seo/site.json";
import { buildGraph, graphToString } from "@/app/seo/structured-data";
import { seoContent, resolveItems, buildSearch, searchFaq, fillTemplate, telHref, idFromHash, linkPieces, toBnDigits } from "./faqRules";
import { Icon } from "./icons";
import { waProps } from "./whatsapp";
import { WhatsAppFab } from "./WhatsAppFab";

/** For the page head: buildHead(seoContent(content, { query }), site) (or toNextMetadata). Same content feeds the JSON-LD below. */
export { seoContent };

/**
 * FAQ (v2): MOBILE-FIRST. Base classes = phone, `md:` = desktop.
 * Content: faq-content.json (faq.items[]: id, cat, q, a[] paragraphs, optional list, links, related, oldIds, alias keywords, reviewBy).
 * Every answer is in the page HTML (native <details>, collapsed), so crawlers, AI search and no-JavaScript readers get the full text.
 * SEO: head from seoContent(); JSON-LD @graph (Organization, WebSite, WebPage, FAQPage, BreadcrumbList) from the same content (/seo standard).
 * Search: English and Bangla, spelling tolerant, English-letter Bangla via keywords (faqRules.js + msearch.js, the blog engine).
 *   Without JavaScript the box submits ?q=... and the page renders the filtered list when the route passes `initialQuery`.
 * Standards: Modern Web Guidance (claude/modern-web-guidance-standard.md): one main landmark, rem text, no heading inside summary, search element, 24 px targets.
 * Languages: the same component renders English (faq-content.json) and Bangla (faq-bn-content.json, see FaqPageBn.jsx). Language comes from
 *   content.seo.inLanguage; Bangla uses a taller line height and the Noto Sans Bengali stack. header.altLang links the two twins.
 * Answer text may hold inline links [label](key) (key = a name in content.links); JSON-LD and search use the same words without the markup.
 * No visible date on this page by decision (seo.undated).
 * Props: content (default faq-content.json), initialQuery (the ?q= value, optional).
 * Policy: no commission, bond fees or margin loans; no returns promised.
 */
const card = "rounded-lg border border-[#e5e7e5] bg-white";

/** Text with inline links written [label](key): external addresses (app stores, oms.midwaybd.com) open in a new tab. */
function Rich({ text, links }) {
  return linkPieces(text, links).map((x, i) => x.href
    ? <a key={i} href={x.href} {...(x.external ? { target: "_blank", rel: "noopener" } : {})} className="font-semibold text-[#004990] underline decoration-[#9db9d4] underline-offset-2">{x.text}</a>
    : <span key={i}>{x.text}</span>);
}

function Answer({ it, links, labels, byId, onGo, lh, waKey }) {
  return (
    <div className="border-t border-[#eef0ee] px-4 pb-4 pt-3 md:px-5">
      {it.a.map((p) => (
        <p key={p} className={"mt-2 text-[0.875rem] text-[#4b5563] first:mt-0 md:text-[0.9375rem] " + lh}><Rich text={p} links={links} /></p>
      ))}
      {it.list && (
        <ul className="mt-2 grid gap-1.5">
          {it.list.map((l) => (
            <li key={l} className={"flex gap-2 text-[0.875rem] text-[#4b5563] md:text-[0.9375rem] " + lh}>
              <span className="mt-0.5 shrink-0 text-[#6b7280]"><Icon name="check" className="h-4 w-4" /></span><span><Rich text={l} links={links} /></span>
            </li>
          ))}
        </ul>
      )}
      {it.links && (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {it.links.map((l) => (
            <a key={l.label} {...(l.key === "whatsapp" ? waProps(links.whatsapp, waKey, "page_cta") : { href: links[l.key] })} className="inline-block py-1.5 text-[0.875rem] font-semibold text-[#004990]">{l.label} →</a>
          ))}
        </div>
      )}
      {it.related && it.related.length > 0 && (
        <p className={"mt-3 text-[0.8125rem] text-[#6b7280] " + lh}>
          {labels.relatedLabel}:{" "}
          {it.related.map((id, i) => byId[id] && (
            <span key={id}>{i > 0 && " · "}<a href={"#" + id} onClick={(e) => { e.preventDefault(); onGo(id); }} className="font-semibold text-[#004990]">{byId[id].q}</a></span>
          ))}
        </p>
      )}
    </div>
  );
}

function Item({ it, open, onToggle, flash, ...rest }) {
  return (
    <li id={it.id} style={{ scrollMarginTop: 16 }} className={"group overflow-hidden rounded-lg border bg-white transition-colors motion-reduce:transition-none " + (flash ? "border-[#004990] bg-[#f4f8fc]" : "border-[#e5e7e5]")}>
      <details open={open} onToggle={(e) => onToggle(it.id, e.currentTarget.open)}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 text-left md:px-5 [&::-webkit-details-marker]:hidden">
          <span className={"text-[0.9375rem] font-semibold md:text-[1rem] " + (rest.lh === "leading-relaxed" ? "leading-snug" : "leading-[1.6]")}>{it.q}</span>
          <span className={"shrink-0 text-[#004990] transition-transform motion-reduce:transition-none " + (open ? "rotate-180" : "")}><Icon name="chevron" className="h-5 w-5" /></span>
        </summary>
        <Answer it={it} {...rest} />
      </details>
    </li>
  );
}

export default function FaqPage({ content = defaultContent, initialQuery = "" }) {
  const { links, header, mostAsked, categories, search, noResults, contact, cta, disclaimer, values } = content;
  const items = useMemo(() => resolveItems(content), [content]);
  const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);
  const index = useMemo(() => buildSearch(items), [items]);
  const seo = content.seo || {};
  const path = seo.path || "/frequently-asked-question";
  const lang = seo.inLanguage || "en";
  const bn = lang === "bn";
  const waKey = content.whatsappKey || "faq";
  const lh = bn ? "leading-[1.85]" : "leading-relaxed"; // Bangla needs more line height for its matras and conjuncts
  const num = (n) => (bn ? toBnDigits(n) : n);

  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState(initialQuery || "");
  const [openId, setOpenId] = useState(null);
  const [flashId, setFlashId] = useState(null);
  const [goId, setGoId] = useState(null);
  const loggedRef = useRef("");

  const q = query.trim();
  const found = useMemo(() => (q ? searchFaq(index, q) : null), [index, q]);

  // Open an answer, make sure it is visible (reset search and category), scroll to it and flash it.
  const goTo = (id) => {
    setQuery(""); setCat("all"); setOpenId(id); setFlashId(id); setGoId(id);
    if (typeof window !== "undefined" && window.history?.replaceState) window.history.replaceState(null, "", "#" + id);
  };
  useEffect(() => {
    if (!goId) return;
    const t = setTimeout(() => {
      const el = document.getElementById(goId);
      if (el) { const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); }
    }, 80);
    const f = setTimeout(() => setFlashId(null), 2200);
    return () => { clearTimeout(t); clearTimeout(f); };
  }, [goId]);

  // Deep link: /frequently-asked-question#withdraw-after-sale opens and scrolls to that answer (old ids of merged questions still work)
  useEffect(() => {
    const open = () => { const id = idFromHash(content, window.location.hash); if (id) goTo(id); };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  // Words that found nothing (no personal data, no IP): sent once per phrase to the data layer; review weekly to add keywords.
  useEffect(() => {
    if (!found || found.ids.length || q.length < 3 || loggedRef.current === q.toLowerCase()) return;
    const t = setTimeout(() => {
      loggedRef.current = q.toLowerCase();
      if (typeof window !== "undefined") { window.dataLayer = window.dataLayer || []; window.dataLayer.push({ event: "faq_search_no_results", query: q.toLowerCase() }); }
    }, 900);
    return () => clearTimeout(t);
  }, [found, q]);

  const onToggle = (id, isOpen) => {
    if (isOpen) { setOpenId(id); if (typeof window !== "undefined" && window.history?.replaceState) window.history.replaceState(null, "", "#" + id); }
    else setOpenId((cur) => (cur === id ? null : cur));
  };

  const popular = mostAsked.ids.map((id) => byId[id]).filter(Boolean);
  const showPopular = cat === "all" && !q;
  const shownCats = categories.filter((c) => c.id !== "all" && (cat === "all" || cat === c.id) && items.some((i) => i.cat === c.id));
  const graph = buildGraph(seoContent(content, { query: q }), site);
  const rest = { links, labels: search, byId, onGo: goTo, lh, waKey };
  const catLabel = (id) => categories.find((c) => c.id === id)?.label;

  return (
    <main lang={lang} style={bn ? { fontFamily: '"Noto Sans Bengali", "Segoe UI", system-ui, sans-serif' } : undefined} className="mx-auto max-w-7xl lg:container lg:px-8 bg-[#f7f8f7] pb-24 text-[#111827] md:pb-0">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graphToString(graph) }} />

      {/* Header */}
      <header className="border-b border-[#e5e7e5] bg-white px-4 pb-6 pt-5 md:px-10 md:pb-10 md:pt-8">
        <div className="flex items-start justify-between gap-4">
          <nav aria-label={header.breadcrumbLabel || "Breadcrumb"} className="text-[0.75rem] text-[#6b7280]">
            {header.breadcrumb.map((b, i) => (
              <span key={b}>{i > 0 && " / "}{i === header.breadcrumb.length - 1 ? <span aria-current="page" className="text-[#111827]">{b}</span> : <a href={links.home || "/"} className="inline-block py-1.5 text-[#004990]">{b}</a>}</span>
            ))}
          </nav>
          {header.altLang && (
            <a href={header.altLang.href} hrefLang={header.altLang.lang} lang={header.altLang.lang} className="shrink-0 rounded-full border border-[#c9cdc9] px-3 py-1.5 text-[0.75rem] font-semibold text-[#004990]">{header.altLang.label}</a>
          )}
        </div>
        <p className="mt-4 text-[0.75rem] font-semibold uppercase tracking-wide text-[#6b7280] md:text-xs">{header.eyebrow}</p>
        <h1 className={"mt-2 max-w-3xl text-[1.625rem] font-semibold md:text-5xl " + (bn ? "leading-[1.4] md:leading-[1.4]" : "leading-tight md:leading-tight")}>{header.headline}</h1>
        <p className={"mt-3 max-w-2xl text-[0.9375rem] text-[#4b5563] md:text-lg " + lh}>{header.subhead}</p>

        <search className="mt-5 block max-w-xl"><form method="get" action={path} onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="faq-search" className="block text-[0.8125rem] font-semibold">{header.searchLabel}</label>
          <div className="mt-1 flex gap-2">
            <input id="faq-search" name="q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={header.searchPlaceholder}
              autoComplete="off" autoCapitalize="off" autoCorrect="off" enterKeyHint="search" spellCheck="false" lang={lang}
              className="min-w-0 flex-1 rounded-lg border border-[#c9cdc9] bg-white px-3 py-3 text-[1rem] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004990]" />
            <button type="submit" className="shrink-0 rounded-lg bg-[#004990] px-4 py-3 text-[0.875rem] font-semibold text-white">{header.searchButton}</button>
          </div>
        </form></search>
      </header>

      {/* Categories (links to the sections: they work without JavaScript) */}
      {!q && (
        <nav aria-label={header.categoriesLabel || "Categories"} className="px-4 pt-5 md:px-10 md:pt-8">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            {categories.map((c) => (
              <a key={c.id} href={c.id === "all" ? "#faq-list" : "#cat-" + c.id} aria-current={cat === c.id ? "true" : undefined}
                onClick={(e) => { e.preventDefault(); setCat(c.id); }}
                className={"shrink-0 rounded-full border px-3.5 py-2 text-[0.8125rem] font-semibold " + (cat === c.id ? "border-[#004990] bg-[#004990] text-white" : "border-[#c9cdc9] bg-white text-[#004990]")}>
                {c.label}
              </a>
            ))}
          </div>
        </nav>
      )}

      {/* Most asked */}
      {showPopular && (
        <section className="px-4 pt-6 md:px-10 md:pt-8">
          <h2 id="most-asked" className="text-xl font-semibold md:text-2xl">{mostAsked.title}</h2>
          <ul className="mt-3 grid gap-2 md:grid-cols-2 md:gap-3">
            {popular.map((it) => (
              <li key={it.id}>
                <a href={"#" + it.id} onClick={(e) => { e.preventDefault(); goTo(it.id); }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#cfe2f3] bg-[#e8f0f8] px-4 py-3 text-left text-[0.875rem] font-semibold text-[#004990]">
                  {it.q}<Icon name="arrow" className="h-4 w-4 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Questions */}
      <section id="faq-list" className="px-4 py-6 md:px-10 md:py-8">
        {q ? (
          <div>
            <p role="status" aria-live="polite" className="text-[0.875rem] font-semibold">
              {found.ids.length === 1 ? search.resultsOne : found.ids.length ? fillTemplate(search.resultsMany, { n: num(found.ids.length) }) : ""}
              {found.ids.length > 0 && <button type="button" onClick={() => setQuery("")} className="ml-3 py-1.5 text-[0.8125rem] font-semibold text-[#004990] underline">{search.clear}</button>}
            </p>
            {found.ids.length > 0 && !found.exact && found.closestId && (
              <p className="mt-1 text-[0.8125rem] text-[#4b5563]">{fillTemplate(search.closest, { q })} <a href={"#" + found.closestId} onClick={(e) => { e.preventDefault(); goTo(found.closestId); }} className="font-semibold text-[#004990]">{byId[found.closestId].q}</a></p>
            )}
            {found.ids.length === 0 ? (
              <div className={card + " mt-3 p-6 text-center"}>
                <p className="text-[1.0625rem] font-semibold">{noResults.title}</p>
                <p className="mt-1 text-[0.875rem] text-[#4b5563]">{noResults.body}</p>
                <a {...waProps(links.whatsapp, waKey, "page_cta")} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#15803d] px-5 py-3 text-[0.875rem] font-semibold text-white"><Icon name="whatsapp" className="h-5 w-5" />{contact.whatsapp}</a>
              </div>
            ) : (
              <ul className="mt-3 grid gap-2.5">
                {found.ids.map((id) => (
                  <Item key={id} it={byId[id]} open={openId === id} onToggle={onToggle} flash={flashId === id} {...rest} />
                ))}
              </ul>
            )}
          </div>
        ) : (
          shownCats.map((c) => (
            <div key={c.id} id={"cat-" + c.id} className="mb-7 scroll-mt-4 last:mb-0">
              <h2 className="text-xl font-semibold md:text-2xl">{c.label}</h2>
              <ul className="mt-3 grid gap-2.5">
                {items.filter((i) => i.cat === c.id).map((it) => (
                  <Item key={it.id} it={it} open={openId === it.id} onToggle={onToggle} flash={flashId === it.id} {...rest} />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      {/* Contact */}
      <section className="px-4 pb-6 md:px-10 md:pb-10">
        <div className={card + " p-5 md:flex md:items-center md:justify-between md:gap-10 md:p-7"}>
          <div>
            <h2 className="text-xl font-semibold md:text-2xl">{contact.title}</h2>
            <p className="mt-1 text-[0.875rem] text-[#4b5563]">{contact.body}</p>
            <dl className="mt-4 grid gap-3 text-[0.875rem] md:grid-cols-3 md:gap-8">
              <div><dt className="text-[0.75rem] font-semibold uppercase tracking-wide text-[#6b7280]">{contact.hotlineLabel}</dt><dd className="mt-0.5 font-semibold"><a href={telHref(values.hotline)} className="inline-block py-1 text-[#004990]">{values.hotline}</a></dd></div>
              <div><dt className="text-[0.75rem] font-semibold uppercase tracking-wide text-[#6b7280]">{contact.emailLabel}</dt><dd className="mt-0.5 font-semibold"><a href={"mailto:" + values.email} className="inline-block py-1 text-[#004990]">{values.email}</a></dd></div>
              <div><dt className="text-[0.75rem] font-semibold uppercase tracking-wide text-[#6b7280]">{contact.hoursLabel}</dt><dd className="mt-0.5 font-semibold">{values.hours}</dd></div>
            </dl>
          </div>
          <a {...waProps(links.whatsapp, waKey, "page_cta")} className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-[#15803d] px-6 py-3.5 text-[0.9375rem] font-semibold text-white md:mt-0 md:shrink-0">
            <Icon name="whatsapp" className="h-5 w-5" />{contact.whatsapp}
          </a>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-[#004990] px-4 py-6 text-white md:flex md:items-center md:justify-between md:gap-12 md:px-10 md:py-9">
        <div>
          <h2 className="text-xl font-semibold md:text-2xl">{cta.title}</h2>
          <p className="mt-2 max-w-xl text-[0.875rem] leading-relaxed text-[#dbe7f3] md:text-base">{cta.body}</p>
        </div>
        <div className="mt-4 md:mt-0 md:shrink-0">
          <a href={links.openBo} className="block rounded-lg bg-[#fad870] px-6 py-3.5 text-center text-[0.9375rem] font-semibold text-[#004990] md:py-3">{cta.primary}</a>
        </div>
      </section>

      <p className="px-4 py-4 text-[0.75rem] leading-relaxed text-[#6b7280] md:px-10 md:py-6 md:text-xs">{disclaimer}</p>

      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-[#e5e7e5] bg-white p-3 md:hidden">
        <a href={links.openBo} className="flex-1 rounded-lg bg-[#004990] py-3 text-center text-[0.875rem] font-semibold text-white">{cta.primary}</a>
        <a {...waProps(links.whatsapp, waKey, "mobile_bar")} aria-label={contact.whatsapp} className="flex w-12 items-center justify-center rounded-lg bg-[#15803d] text-white"><Icon name="whatsapp" className="h-6 w-6" /></a>
      </div>
      <WhatsAppFab pageKey={waKey} label={contact.whatsapp} />
    </main>
  );
}
