import FaqPage, { seoContent as seoContentEn } from "./FaqPage";
import content from "./faq-bn-content.json";

/** FAQ, Bangla (/bn/frequently-asked-question). The same FaqPage.jsx as English, given Bangla content, so the two pages cannot drift apart
 *  (test/faq-tests.mjs checks that both files have the same questions, order, categories, links and placeholders).
 *  Head: buildHead(seoContent(content, { query }), site). It is indexable like the English page; only a ?q= results view is noindex. */
export const seoContent = (c, opts) => seoContentEn(c || content, opts);
export { content };
export default function FaqPageBn({ initialQuery = "" }) {
  return <FaqPage content={content} initialQuery={initialQuery} />;
}
