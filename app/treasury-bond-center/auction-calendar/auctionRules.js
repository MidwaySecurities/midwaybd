/**
 * Auction Calendar rules (config-driven; no dates or months are typed in here).
 *
 * seoContent(content): the SEO view of the page content. The title and description come from `seo` (falling back to `meta`),
 * and the modified date comes from `seo.dateModified`, which gsec-daily-update sets only when the visible data really changed.
 * Use it for both the head and the JSON-LD:  buildHead(seoContent(content), site)  /  toNextMetadata(...)
 */
export function seoContent(content) {
  const seo = content.seo || {};
  const meta = content.meta || {};
  return { ...content, seo: { ...seo, title: seo.title || meta.title, description: seo.description || meta.description } };
}
