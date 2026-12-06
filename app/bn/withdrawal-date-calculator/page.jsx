import WithdrawalDateCalculator from "./WithdrawalDateCalculator";
import content from "./withdrawal-date-bn-content.json";

/** Withdrawal Date Calculator, Bangla (/bn/tools/withdrawal-date-calculator). The same WithdrawalDateCalculator.jsx as English, given Bangla
 *  content, so the two pages cannot drift apart (test/withdraw-tests.mjs checks both files have the same sections, FAQ order, placeholders and links).
 *  Head: buildHead(content, site). Indexable like the English page. Needs the Noto Sans Bengali font on the page and <html lang="bn"> on this route. */
export { content };
export default function WithdrawalDateCalculatorBn() {
  return <WithdrawalDateCalculator content={content} />;
}
