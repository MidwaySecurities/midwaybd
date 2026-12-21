// Test helper: server-renders the page with a given content file.
import { renderToString } from "react-dom/server";
import Page from "../page.jsx";
export const render = (content) => renderToString(<Page content={content} />);
