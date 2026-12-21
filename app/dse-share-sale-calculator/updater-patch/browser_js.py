"""JavaScript snippets run inside a dse.com.bd page (Playwright page.evaluate). Same-origin fetch only."""

COMPANY_JS = r"""
async (code) => {
  const h = await fetch('/company/' + encodeURIComponent(code)).then(r => r.text());
  const BS = String.fromCharCode(92), Q = String.fromCharCode(34);
  const t = h.split(BS + Q).join(Q);
  const grab = (key, open, close) => {
    const i = t.indexOf(Q + key + Q + ':' + open); if (i < 0) return null;
    let d = 0, j = i + key.length + 3;
    for (; j < t.length; j++) { const c = t[j]; if (c === open) d++; else if (c === close) { d--; if (d === 0) break; } }
    try { return JSON.parse(t.slice(i + key.length + 3, j + 1)); } catch (e) { return null; }
  };
  const ci = t.indexOf(Q + 'company' + Q + ':{'); if (ci < 0) return null;
  const u = t.slice(ci);
  const num = k => { const m = u.match(new RegExp(Q + k + Q + ':(-?[0-9.]+)')); return m ? +m[1] : null; };
  const str = k => { const m = u.match(new RegExp(Q + k + Q + ':' + Q + '([^' + Q + ']*)' + Q)); if (!m) return null; try { return JSON.parse(Q + m[1] + Q); } catch (e) { return m[1]; } };
  const my = grab('multiYearFinancials', '[', ']'), sp = grab('sharePattern', '[', ']');
  if (!my || num('price') == null) return null;
  const spon = sp && sp.length ? sp[sp.length - 1].pattern.sponsor : 0;
  return {
    name: str('name'), code,
    fin: [num('faceValue'), num('price'), num('prevClose'), num('nav'), num('eps'), str('category'), spon, str('agmDate'), str('yearEnd'),
          my.filter(x => x.epsBasic != null && x.nav != null).slice(-3).map(x => [x.year, x.epsBasic, x.nav])]
  };
}
"""

ARCHIVE_JS = r"""
async ([code, from, to]) => {
  const out = []; let page = 1, total = 0;
  do {
    const j = await fetch('/api/live/data-archive/day-end?from=' + from + '&to=' + to + '&inst=' + encodeURIComponent(code) + '&page=' + page).then(r => r.json());
    total = j.total; j.rows.forEach(x => out.push([x.date, x.closep]));
    if (!j.rows.length) break; page++;
  } while (out.length < total && page < 6);
  return out.sort((a, b) => a[0].localeCompare(b[0]));
}
"""

SNAPSHOT_JS = r"""
async () => {
  const j = await fetch('/api/live/snapshot').then(r => r.json());
  const c = j.prices.cols, ix = n => c.indexOf(n);
  return { tradeTime: j.market.totals.tradeTime, rows: j.prices.rows.map(r => ({ code: r[ix('code')], cat: r[ix('category')], type: r[ix('assetType')], sector: r[ix('sector')] })) };
}
"""

IPO_JS = r"""
async () => {
  const h = await fetch('/ipo').then(r => r.text());
  const BS = String.fromCharCode(92), Q = String.fromCharCode(34);
  const t = h.split(BS + Q).join(Q);
  const grab = (key, open, close) => {
    const i = t.indexOf(Q + key + Q + ':' + open); if (i < 0) return null;
    let d = 0, j = i + key.length + 3;
    for (; j < t.length; j++) { const c = t[j]; if (c === open) d++; else if (c === close) { d--; if (d === 0) break; } }
    try { return JSON.parse(t.slice(i + key.length + 3, j + 1)); } catch (e) { return null; }
  };
  const keys = [...new Set([...t.matchAll(/"([a-zA-Z]{3,30})":/g)].map(m => m[1]))];
  return { methods: grab('methods', '{', '}'), circulars: grab('circulars', '[', ']'), keys };
}
"""

HOLIDAYS_JS = r"""
async () => {
  const h = await fetch('/holidays').then(r => r.text());
  const BS = String.fromCharCode(92), Q = String.fromCharCode(34);
  const t = h.split(BS + Q).join(Q);
  const i = t.indexOf(Q + 'holidays' + Q + ':{'); if (i < 0) return null;
  let d = 0, j = i + 11;
  for (; j < t.length; j++) { const c = t[j]; if (c === '{') d++; else if (c === '}') { d--; if (d === 0) break; } }
  try { const v = JSON.parse(t.slice(i + 11, j + 1)); return { intro: v.intro, rows: v.rows }; } catch (e) { return null; }
}
"""

RIGHTS_JS = r"""
async () => {
  const html = await fetch('/companies/right-offers').then(r => r.text());
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = [];
  doc.querySelectorAll('li').forEach(li => {
    const links = [...li.querySelectorAll('a[href*="pageDocuments"]')];
    if (!links.length) return;
    const name = (li.querySelector('div div') || li).textContent.replace(/Approved:.*$/, '').trim();
    const ap = (li.textContent.match(/Approved:\s*([^A-Z]*?)\s*(Abridged|Full|$)/) || [])[1] || '';
    const g = (re) => { const a = links.find(x => re.test(x.textContent)); return a ? new URL(a.getAttribute('href'), location.origin).href : null; };
    out.push({ name, approved: ap.replace(/[—-]/g, '').trim() || null, abridged: g(/abridged/i), full: g(/full/i) });
  });
  return out;
}
"""

# sme.dsebd.org company page -> same `fin` shape as COMPANY_JS (category "SME"). Run from a tab on https://sme.dsebd.org
SME_JS = r"""
async (code) => {
  const h = await fetch('/sme_displayCompany.php?name=' + encodeURIComponent(code)).then(r => r.text());
  const d = new DOMParser().parseFromString(h, 'text/html');
  d.querySelectorAll('script,style').forEach(x => x.remove());
  const t = d.body.textContent.replace(/\s+/g, ' ');
  const n = re => { const m = t.match(re); return m ? parseFloat(m[1].replace(/,/g, '')) : null; };
  const nm = t.match(/Company Name:\s*(.*?)\s*Trading Code:/);
  const ltp = n(/Last Trading Price\s*([0-9,.]+)/), ycp = n(/Yesterday's Closing Price\s*([0-9,.]+)/);
  const face = n(/Face\/par Value\s*([0-9.]+)/);
  if (!nm || face == null || (ltp == null && ycp == null)) return null;
  let spon = 0, hist = [];
  d.querySelectorAll('table').forEach(tb => {
    const tx = tb.textContent.replace(/\s+/g, ' ');
    if (/Share Holding Percentage/.test(tx) && tx.length < 1500) {
      const all = [...tx.matchAll(/Sponsor\/Director:\s*([0-9.]+)/g)]; if (all.length) spon = parseFloat(all[all.length - 1][1]);
    }
    if (/NAV Per Share/.test(tx) && tx.length < 3000) {
      [...tb.rows].forEach(r => {
        const c = [...r.cells].map(x => x.textContent.trim());
        if (/^\d{4}$/.test(c[0])) {
          const v = c.slice(1).map(x => (x === '-' || x === '' ? null : parseFloat(x.replace(/,/g, ''))));
          const eps = v.slice(0, 3).find(x => x != null) ?? v[3], nav = v[6] ?? v[7] ?? v[8];
          if (eps != null && nav != null) hist.push([+c[0], eps, nav]);
        }
      });
    }
  });
  const ye = t.match(/Year End\s*(\d{1,2}-[A-Za-z]{3})/);
  const agm = t.match(/Last AGM held on:\s*([0-9-]+)/);
  const price = ltp && ltp > 0 ? ltp : ycp;
  return { name: nm[1], code, fin: [face, price, ycp, null, null, 'SME', spon, agm ? agm[1] : null, ye ? ye[1] : null, hist.slice(-3)] };
}
"""

SME_LIST_JS = r"""
async () => {
  const h = await fetch('/sme_company_listing.php').then(r => r.text());
  const d = new DOMParser().parseFromString(h, 'text/html');
  return [...new Set([...d.querySelectorAll('a[href*="sme_displayCompany"]')].map(a => (a.getAttribute('href').match(/name=([^&]+)/) || [])[1]).filter(Boolean))];
}
"""
