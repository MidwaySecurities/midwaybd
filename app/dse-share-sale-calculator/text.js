// Inline links in page text are written [label](key): `key` is a name in content.links, or a full web address.
// External addresses open in a new tab. Anywhere else (JSON-LD, validators) the markup is stripped to plain words (see seo/structured-data stripLinks).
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
/** Fills {name} placeholders from `vals` (later objects win); unknown names stay visible so a test can catch them. */
export const fill = (text, ...vals) => String(text).replace(/\{(\w+)\}/g, (m, k) => { for (let i = vals.length - 1; i >= 0; i--) if (vals[i] && vals[i][k] !== undefined) return vals[i][k]; return m; });
