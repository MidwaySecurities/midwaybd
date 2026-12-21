import ShareSaleCalculator from "@/app/dse-share-sale-calculator/page";
import bnContent from "./share-sale-bn-content.json";

/** Bangla twin at /bn/dse-share-sale-calculator: the same component with the Bangla content (Bangla digits and dates, Noto Sans Bengali). */
export default function ShareSaleCalculatorBn(props) {
  return <ShareSaleCalculator content={bnContent} {...props} />;
}
