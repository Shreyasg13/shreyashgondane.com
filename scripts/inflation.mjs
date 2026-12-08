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

const W = 760, H = 300, L = 44, R = 12, T = 12, B = 28;
function chart(pts, series, { step = 2, ref, label, fmt = (v) => v + "" }) {
  const ys = pts.flatMap((r) => series.map((q) => r[q.k])).filter((v) => v != null);
  const lo = Math.floor(Math.min(...ys, ref ?? Infinity) / step) * step, hi = Math.ceil(Math.max(...ys, ref ?? -Infinity) / step) * step;
  const x = (i) => L + (i / (pts.length - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = (k) => pts.map((r, i) => r[k] == null ? "" : `${i && pts[i - 1][k] != null ? "L" : "M"}${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join("");
  const grid = []; for (let v = lo; v <= hi; v += step) grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#DEDBD3"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`);
  const yrs = [...new Set(pts.map((r) => r.d.slice(0, 4)))], every = Math.ceil(yrs.length / 7), seen = new Set(), xl = [];
  pts.forEach((r, i) => { const yr = r.d.slice(0, 4); if (!seen.has(yr) && yrs.indexOf(yr) % every === 0) { seen.add(yr); xl.push(`<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${yr}</text>`); } });
  const refs = (Array.isArray(ref) ? ref : ref == null ? [] : [ref]).map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#6A7080" stroke-dasharray="4 4"/>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" style="width:100%;height:auto;font:12px monospace;fill:#6A7080">${grid.join("")}${xl.join("")}${refs}${series.map((q) => `<path d="${path(q.k)}" fill="none" stroke="${q.c}" stroke-width="${q.w ?? 1.8}"/>`).join("")}</svg>`;
}
const last = rows.at(-1);
const svg = chart(rows, [{ k: "pce", c: "#6A7080" }, { k: "core", c: "#1B1D22" }, { k: "cpi", c: "#B8431F", w: 2.2 }], { ref: 2, fmt: (v) => v + "%", label: `US inflation, year over year, 2000 to ${last.d}: CPI, core CPI and PCE price index` });

// Market parameters: S&P 500 (daily, FRED keeps ~10y). RSI(14, Wilder) and index / CPI ratio.
const sp = [...(await get("SP500"))].filter(([, v]) => v > 0);
let ag = 0, al = 0; const rsi = [];
sp.forEach(([d, v], i) => {
  if (i === 0) return; const ch = v - sp[i - 1][1], g = Math.max(ch, 0), l = Math.max(-ch, 0);
  if (i <= 14) { ag += g / 14; al += l / 14; if (i < 14) return; } else { ag = (ag * 13 + g) / 14; al = (al * 13 + l) / 14; }
  rsi.push({ d, r: al === 0 ? 100 : +(100 - 100 / (1 + ag / al)).toFixed(1) });
});
const rsiPts = rsi.filter((p) => p.d >= `${+last.d.slice(0, 4) - 3}-01-01`).map((p) => ({ d: p.d, rsi: p.r }));
const rsiSvg = chart(rsiPts, [{ k: "rsi", c: "#B8431F", w: 1.4 }], { step: 10, ref: [30, 70], label: "S&P 500 RSI(14), last three years" });
const cpiLevel = raw.cpi, byMonth = new Map();
for (const [d, v] of sp) { const m = d.slice(0, 7); (byMonth.get(m) ?? byMonth.set(m, []).get(m)).push(v); }
const ratio = [...byMonth].filter(([m]) => cpiLevel.has(m + "-01")).map(([m, a]) => ({ d: m, v: a.reduce((x, y) => x + y) / a.length / cpiLevel.get(m + "-01") }));
const base = ratio[0].v, ratioPts = ratio.map((r) => ({ d: r.d, ratio: +(r.v / base * 100).toFixed(1) }));
const ratioSvg = chart(ratioPts, [{ k: "ratio", c: "#1B1D22" }], { step: 50, label: `S&P 500 divided by CPI, indexed to 100 at ${ratio[0].d}` });
if (process.argv.includes("--json")) { console.log(JSON.stringify({ inflation: rows, rsi: rsiPts, ratio: ratioPts })); process.exit(0); }
const lastRsi = rsiPts.at(-1), lastRatio = ratioPts.at(-1), spLast = sp.at(-1);
const f = (v) => v == null ? "n/a" : v.toFixed(1) + "%";
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>US inflation rate charts | Shreyash Gondane</title>
<meta name="description" content="US inflation, year over year: CPI, core CPI and PCE price index since 2000, from public FRED data.">
<link rel="canonical" href="https://shreyashgondane.com/lab/inflation/">
<style>body{margin:0;background:#F7F7F4;color:#2C3038;font:17px/1.7 system-ui,sans-serif}article{max-width:76ch;margin:0 auto;padding:48px 16px 80px}h2,h3{font-family:Georgia,serif;color:#1B1D22}h1{font:600 clamp(30px,5vw,42px)/1.1 Georgia,serif;color:#1B1D22;margin:8px 0 12px}a{color:#B8431F}.m{color:#5B6270;font-size:15px}.k{display:flex;gap:18px;flex-wrap:wrap;font-size:14px;margin:8px 0}.k i{display:inline-block;width:18px;height:3px;vertical-align:middle;margin-right:6px}table{border-collapse:collapse;font-size:15px;margin:18px 0}th,td{padding:8px 18px 8px 0;border-bottom:1px solid #DEDBD3;text-align:left;font-variant-numeric:tabular-nums}</style></head>
<body><article><p><a href="/lab/">← Lab</a></p><h1>US inflation, year over year</h1>
<p class="m">Latest month: ${last.d}. Source: FRED series CPIAUCSL, CPILFESL, PCEPI (public data). Educational charts, not investment advice.</p>
<div class="k"><span><i style="background:#B8431F"></i>CPI</span><span><i style="background:#1B1D22"></i>Core CPI</span><span><i style="background:#6A7080"></i>PCE price index</span><span>dashed line: 2%</span></div>
<h2>Inflation</h2>
${svg}
<table><tr><th>Measure</th><th>${last.d}</th></tr><tr><td>CPI</td><td>${f(last.cpi)}</td></tr><tr><td>Core CPI</td><td>${f(last.core)}</td></tr><tr><td>PCE price index</td><td>${f(last.pce)}</td></tr></table>
<h2>Market parameters</h2>
<p class="m">S&amp;P 500 (FRED series SP500, last ${spLast[0]}: ${spLast[1].toLocaleString("en-US")}). RSI(14) uses Wilder smoothing; readings above 70 or below 30 are the usual overbought and oversold marks (dashed). The ratio divides the monthly average index by CPI, so it shows the index in real terms, indexed to 100 at ${ratio[0].d}. Latest RSI ${lastRsi.rsi} (${lastRsi.d}); latest ratio ${lastRatio.ratio}.</p>
<h3>S&amp;P 500 RSI(14)</h3>
${rsiSvg}
<h3>S&amp;P 500 / CPI ratio</h3>
${ratioSvg}
<p class="m">Year over year = this month's index divided by the same month a year earlier. Core CPI excludes food and energy. Rebuild: <code>node scripts/inflation.mjs</code>.</p></article></body></html>`;
writeFileSync(new URL("../lab/inflation/index.html", import.meta.url), html);
console.log("wrote lab/inflation/index.html", last);
