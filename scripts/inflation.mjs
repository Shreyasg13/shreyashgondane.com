// Builds lab/inflation/index.html (static SVG) and, with --json, prints the YoY series.
// Data: FRED CSV (public, no key): CPIAUCSL, CPILFESL, PCEPI. Run: node scripts/inflation.mjs [--json]
import { writeFileSync } from "node:fs";
const IDS = { cpi: "CPIAUCSL", core: "CPILFESL", pce: "PCEPI" };
const get = async (id) => {
  const t = await (await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`)).text();
  return new Map(t.trim().split("\n").slice(1).map((l) => l.split(",")).filter((r) => r[1] && r[1] !== ".").map((r) => [r[0], +r[1]]));
};
const raw = {};
for (const k in IDS) raw[k] = await get(IDS[k]);
const yoy = (m) => {
  const o = new Map();
  for (const [d, v] of m) { const [y, rest] = [+d.slice(0, 4), d.slice(4)]; const p = m.get(`${y - 1}${rest}`); if (p) o.set(d, +((v / p - 1) * 100).toFixed(2)); }
  return o;
};
const s = Object.fromEntries(Object.keys(IDS).map((k) => [k, yoy(raw[k])]));
const dates = [...s.cpi.keys()].filter((d) => d >= "2000-01-01");
const rows = dates.map((d) => ({ d: d.slice(0, 7), cpi: s.cpi.get(d), core: s.core.get(d) ?? null, pce: s.pce.get(d) ?? null }));
if (process.argv.includes("--json")) { console.log(JSON.stringify(rows)); process.exit(0); }

const W = 760, H = 320, L = 44, R = 12, T = 12, B = 28;
const ys = rows.flatMap((r) => [r.cpi, r.core, r.pce]).filter((v) => v != null);
const lo = Math.floor(Math.min(...ys)), hi = Math.ceil(Math.max(...ys));
const x = (i) => L + (i / (rows.length - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
const path = (k) => rows.map((r, i) => r[k] == null ? "" : `${i && rows[i - 1][k] != null ? "L" : "M"}${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join("");
const grid = []; for (let v = lo; v <= hi; v += 2) grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#DEDBD3"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`);
const xl = []; rows.forEach((r, i) => { if (r.d.endsWith("-01") && +r.d.slice(0, 4) % 5 === 0) xl.push(`<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${r.d.slice(0, 4)}</text>`); });
const last = rows.at(-1);
const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="US inflation, year over year, 2000 to ${last.d}: CPI, core CPI and PCE price index" style="width:100%;height:auto;font:12px 'IBM Plex Mono',monospace;fill:#6A7080">${grid.join("")}${xl.join("")}<line x1="${L}" x2="${W - R}" y1="${y(2)}" y2="${y(2)}" stroke="#6A7080" stroke-dasharray="4 4"/><path d="${path("pce")}" fill="none" stroke="#6A7080" stroke-width="1.6"/><path d="${path("core")}" fill="none" stroke="#1B1D22" stroke-width="1.6"/><path d="${path("cpi")}" fill="none" stroke="#B8431F" stroke-width="2.2"/></svg>`;
const f = (v) => v == null ? "n/a" : v.toFixed(1) + "%";
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>US inflation rate charts | Shreyash Gondane</title>
<meta name="description" content="US inflation, year over year: CPI, core CPI and PCE price index since 2000, from public FRED data.">
<link rel="canonical" href="https://shreyashgondane.com/lab/inflation/">
<style>body{margin:0;background:#F7F7F4;color:#2C3038;font:17px/1.7 system-ui,sans-serif}article{max-width:76ch;margin:0 auto;padding:48px 16px 80px}h1{font:600 clamp(30px,5vw,42px)/1.1 Georgia,serif;color:#1B1D22;margin:8px 0 12px}a{color:#B8431F}.m{color:#5B6270;font-size:15px}.k{display:flex;gap:18px;flex-wrap:wrap;font-size:14px;margin:8px 0}.k i{display:inline-block;width:18px;height:3px;vertical-align:middle;margin-right:6px}table{border-collapse:collapse;font-size:15px;margin:18px 0}th,td{padding:8px 18px 8px 0;border-bottom:1px solid #DEDBD3;text-align:left;font-variant-numeric:tabular-nums}</style></head>
<body><article><p><a href="/lab/">← Lab</a></p><h1>US inflation, year over year</h1>
<p class="m">Latest month: ${last.d}. Source: FRED series CPIAUCSL, CPILFESL, PCEPI (public data). Educational charts, not investment advice.</p>
<div class="k"><span><i style="background:#B8431F"></i>CPI</span><span><i style="background:#1B1D22"></i>Core CPI</span><span><i style="background:#6A7080"></i>PCE price index</span><span>dashed line: 2%</span></div>
${svg}
<table><tr><th>Measure</th><th>${last.d}</th></tr><tr><td>CPI</td><td>${f(last.cpi)}</td></tr><tr><td>Core CPI</td><td>${f(last.core)}</td></tr><tr><td>PCE price index</td><td>${f(last.pce)}</td></tr></table>
<p class="m">Year over year = this month's index divided by the same month a year earlier. Core CPI excludes food and energy. Rebuild: <code>node scripts/inflation.mjs</code>.</p></article></body></html>`;
writeFileSync(new URL("../lab/inflation/index.html", import.meta.url), html);
console.log("wrote lab/inflation/index.html", last);
