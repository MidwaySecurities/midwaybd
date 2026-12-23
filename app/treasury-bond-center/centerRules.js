/**
 * Treasury Bond Center rules (config-driven; no dates or months are typed in here).
 *
 * seoContent(content, yieldData): the SEO view of the page content. The modified date is the later of
 * seo.dateModified (written by gsec-daily-update when the data really changed) and the yield curve's own date,
 * so a hand edit of yield-curve.json also moves it. Use it for both the head and the JSON-LD:
 *   buildHead(seoContent(content, yieldData), site)  /  toNextMetadata(...)
 */
export function seoContent(content, yieldData) {
  const seo = content.seo || {};
  const meta = content.meta || {};
  const dates = [seo.dateModified, yieldData && yieldData.asOf].filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d || ""));
  const dateModified = dates.sort().pop() || seo.dateModified;
  return { ...content, seo: { ...seo, title: seo.title || meta.title, description: seo.description || meta.description, dateModified } };
}
