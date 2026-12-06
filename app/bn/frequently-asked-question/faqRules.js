import MSearch from "./msearch";
import { faqRaw, stripLinks } from "@/app/seo/structured-data";

/** FAQ page rules (v2). Everything the page shows or searches comes from faq-content.json through these functions,
 *  so adding a question, changing a fee or a date is a data edit, never a code change. */

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2026-12-04" -> "4 December 2026" (no locale or time-zone surprises). */
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
}

/** Items with {placeholders} filled from content.values. The page, the JSON-LD and the search index all use this one list.
 *  Answer text keeps its inline link markup [label](key) here; `plain()` gives the same words without it. */
export function resolveItems(content) {
  const v = content.values || {};
  return ((content.faq && content.faq.items) || []).map((it) => {
    const parts = faqRaw(it, v);
    const na = it.a.length;
    return { ...it, a: parts.slice(0, na), list: it.list ? parts.slice(na) : undefined };
  });
}
export const plain = (it) => [...it.a, ...(it.list || [])].map(stripLinks).join(" ");

/** Splits text with [label](key) markup into pieces: { text } or { text, href }. `key` is a name in `links` or a full address; an unknown key stays plain text. */
export function linkPieces(text, links) {
  const out = []; let last = 0; const re = /\[([^\]]+)\]\(([^)]+)\)/g; let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    const href = (links && links[m[2]]) || (/^https?:\/\//.test(m[2]) ? m[2] : null);
    out.push(href ? { text: m[1], href, external: /^https?:\/\//.test(href) } : { text: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
/** "12" -> "১২" (Bangla page counts). */
export const toBnDigits = (n) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
export const telHref = (phone) => "tel:" + String(phone).replace(/[^\d+]/g, "");

/** For the page head: buildHead(seoContent(content), site). The JSON-LD (FAQPage etc.) is built from the same content by the page.
 *  A search-results view (?q=...) is kept out of the index; its canonical stays the clean page address. */
export function seoContent(content, opts) {
  const seo = content.seo || {};
  const searching = !!(opts && opts.query && String(opts.query).trim());
  return { ...content, seo: { ...seo, noindex: seo.noindex || searching } };
}

/** Time-sensitive answers: items whose `reviewBy` date has passed (use in CI or a weekly check). */
export function staleItems(content, todayIso) {
  return ((content.faq && content.faq.items) || []).filter((i) => i.reviewBy && i.reviewBy < todayIso).map((i) => ({ id: i.id, reviewBy: i.reviewBy }));
}

/** Question id from a #hash, including old ids of merged questions (old links keep working). */
export function idFromHash(content, hash) {
  const h = String(hash || "").replace(/^#/, "");
  const it = ((content.faq && content.faq.items) || []).find((i) => i.id === h || (i.oldIds || []).includes(h));
  return it ? it.id : null;
}

/* ---------- search: English and Bangla, spelling tolerant (same engine as the blog search) ---------- */
/** Two indexes: (1) question + keywords, (2) answer text. The answer text is only used when nothing matches the first,
 *  so a question always outranks a passing mention. Keywords (`alias`) hold common misspellings, Bangla and English-letter Bangla. */
export function buildSearch(items) {
  const primary = MSearch.build(items.map((i) => ({ id: i.id, en: i.q, bn: "", alias: i.alias || [] })));
  const body = MSearch.build(items.map((i) => ({ id: i.id, en: plain(i), bn: "", alias: [] })));
  return { primary, body };
}
/** Returns { ids: [..ranked..], exact: bool, closestId } */
export function searchFaq(index, q, limit = 12) {
  const r = MSearch.query(index.primary, q, limit);
  if (r.results.length) return { ids: r.results.map((x) => x.item.id), exact: r.exact, closestId: r.suggest ? r.suggest.id : null };
  const b = MSearch.query(index.body, q, limit);
  return { ids: b.results.map((x) => x.item.id), exact: b.exact && b.results.length > 0, closestId: b.suggest ? b.suggest.id : null };
}
export const fillTemplate = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));

/** Entries for the blog and site search index (type FAQ). Absolute addresses, because the blog runs on blog.midwaybd.com.
 *  With `bnContent` (the Bangla twin), each entry also carries the Bangla question in `bn`, the Bangla keywords in `alias`, and `hrefBn`
 *  (the address on the Bangla page, for a search that shows Bangla results). */
export function searchItems(content, origin, bnContent) {
  const o = (origin || "https://www.midwaybd.com").replace(/\/$/, "");
  const base = o + (content.seo ? content.seo.path : "/frequently-asked-question");
  const cats = Object.fromEntries((content.categories || []).map((c) => [c.id, c.label]));
  const bnItems = bnContent ? Object.fromEntries(resolveItems(bnContent).map((i) => [i.id, i])) : {};
  const bnBase = bnContent ? o + bnContent.seo.path : "";
  return resolveItems(content).map((i) => {
    const text = plain(i);
    const b = bnItems[i.id];
    const alias = b ? [...new Set([...(i.alias || []), ...(b.alias || [])])] : i.alias || [];
    const e = { en: i.q, bn: b ? b.q : "", alias, type: "FAQ", href: base + "#" + i.id, desc: text.length > 140 ? text.slice(0, 137).replace(/\s+\S*$/, "") + "..." : text, meta: cats[i.cat] || "FAQ" };
    if (b) e.hrefBn = bnBase + "#" + i.id;
    return e;
  });
}
