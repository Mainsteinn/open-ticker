"use strict";

// Open Ticker front end. Plain JavaScript, no build step.
// Data comes from data/index.json and data/t/<SYMBOL>.json, written daily by
// scripts/build_data.py in GitHub Actions.

const app = document.getElementById("app");
const q = document.getElementById("q");
const suggest = document.getElementById("suggest");
const WATCH_KEY = "openticker.watchlist";

let INDEX = null; // { generated, stocks: [{s, n, p, c, m, v}] }
let BY_SYM = new Map();

// ------------------------------------------------------------ formatting

const fmtPrice = (v) => v == null ? "–" : v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtPct = (v, signed = true) => v == null ? "–" : (signed && v > 0 ? "+" : "") + (v * 100).toFixed(2) + "%";
const fmtRatio = (v) => v == null ? "–" : v.toFixed(2);
function fmtBig(v) {
  if (v == null) return "–";
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  if (a >= 1e12) return s + (a / 1e12).toFixed(2) + "T";
  if (a >= 1e9) return s + (a / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return s + (a / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return s + (a / 1e3).toFixed(1) + "K";
  return s + a.toFixed(0);
}
const cls = (v) => v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = (d) => d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "–";

// ------------------------------------------------------------ data

async function loadIndex() {
  if (INDEX) return INDEX;
  const r = await fetch("data/index.json", { cache: "no-cache" });
  if (!r.ok) throw new Error("index missing");
  INDEX = await r.json();
  BY_SYM = new Map(INDEX.stocks.map((s) => [s.s, s]));
  const gen = new Date(INDEX.generated);
  document.getElementById("updated").textContent = "Data updated " + gen.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  return INDEX;
}

async function loadStock(sym) {
  const r = await fetch(`data/t/${encodeURIComponent(sym)}.json`, { cache: "no-cache" });
  if (!r.ok) return null;
  return r.json();
}

// ------------------------------------------------------------ watchlist

function getWatch() {
  try { return JSON.parse(localStorage.getItem(WATCH_KEY)) || []; } catch { return []; }
}
function setWatch(list) { localStorage.setItem(WATCH_KEY, JSON.stringify(list)); }
function toggleWatch(sym) {
  const list = getWatch();
  const i = list.indexOf(sym);
  if (i >= 0) list.splice(i, 1); else list.push(sym);
  setWatch(list);
  return i < 0;
}

// ------------------------------------------------------------ search

let sugItems = [], sugIndex = -1;

function search(term) {
  term = term.trim().toUpperCase();
  if (!term || !INDEX) return [];
  const exact = [], starts = [], nameHit = [];
  for (const s of INDEX.stocks) {
    const name = s.n.toUpperCase();
    if (s.s === term) exact.push(s);
    else if (s.s.startsWith(term)) starts.push(s);
    else if (name.startsWith(term) || name.includes(" " + term) || (term.length > 2 && name.includes(term))) nameHit.push(s);
  }
  const bySize = (a, b) => (b.p || 0) * (b.v || 0) - (a.p || 0) * (a.v || 0);
  return [...exact, ...starts.sort(bySize), ...nameHit.sort(bySize)].slice(0, 10);
}

function renderSuggest() {
  if (!sugItems.length) { suggest.hidden = true; return; }
  suggest.innerHTML = sugItems.map((s, i) =>
    `<li role="option" data-s="${esc(s.s)}" aria-selected="${i === sugIndex}"><b>${esc(s.s)}</b><span>${esc(s.n)}</span></li>`).join("");
  suggest.hidden = false;
}

function go(sym) {
  q.value = "";
  sugItems = []; renderSuggest();
  q.blur();
  location.hash = "#/s/" + sym;
}

q.addEventListener("input", async () => {
  await loadIndex().catch(() => null);
  sugItems = search(q.value); sugIndex = sugItems.length ? 0 : -1;
  renderSuggest();
});
q.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!sugItems.length) return;
    e.preventDefault();
    sugIndex = (sugIndex + (e.key === "ArrowDown" ? 1 : -1) + sugItems.length) % sugItems.length;
    renderSuggest();
  } else if (e.key === "Enter") {
    const pick = sugItems[sugIndex] || BY_SYM.get(q.value.trim().toUpperCase());
    if (pick) go(pick.s);
  } else if (e.key === "Escape") {
    sugItems = []; renderSuggest();
  }
});
suggest.addEventListener("mousedown", (e) => {
  const li = e.target.closest("li");
  if (li) { e.preventDefault(); go(li.dataset.s); }
});
q.addEventListener("blur", () => setTimeout(() => { suggest.hidden = true; }, 100));
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== q) { e.preventDefault(); q.focus(); }
});

// ------------------------------------------------------------ home

function stockTable(rows, emptyText) {
  if (!rows.length) return `<p class="empty">${emptyText}</p>`;
  return `<div class="scroll"><table>
    <thead><tr><th>Stock</th><th>Price</th><th>Change</th><th>$ Volume</th></tr></thead>
    <tbody>${rows.map((s) => `
      <tr class="link" data-s="${esc(s.s)}">
        <td><b>${esc(s.s)}</b><span class="sub">${esc(s.n)}</span></td>
        <td class="num">${fmtPrice(s.p)}</td>
        <td class="num ${cls(s.c)}">${fmtPct(s.c)}</td>
        <td class="num">${fmtBig(s.p != null && s.v != null ? s.p * s.v : null)}</td>
      </tr>`).join("")}</tbody></table></div>`;
}

function bindRows(root) {
  root.querySelectorAll("tr.link").forEach((tr) => tr.addEventListener("click", () => go(tr.dataset.s)));
}

async function renderHome() {
  document.title = "Open Ticker · Free Nasdaq stock data";
  app.innerHTML = `<p class="muted">Loading…</p>`;
  let idx;
  try { idx = await loadIndex(); } catch {
    app.innerHTML = `<div class="panel"><p>Market data has not been generated yet. It is built once a day; check back soon.</p></div>`;
    return;
  }
  const watch = getWatch().map((s) => BY_SYM.get(s)).filter(Boolean);
  // Movers: skip penny stocks and thinly traded names, whose swings are mostly noise.
  const dollarVol = (s) => (s.p || 0) * (s.v || 0);
  const liquid = idx.stocks.filter((s) => s.p != null && s.c != null && s.p >= 2 && dollarVol(s) >= 5e6);
  const gainers = liquid.filter((s) => s.c > 0).sort((a, b) => b.c - a.c).slice(0, 8);
  const losers = liquid.filter((s) => s.c < 0).sort((a, b) => a.c - b.c).slice(0, 8);
  const active = idx.stocks.filter((s) => s.p != null).sort((a, b) => dollarVol(b) - dollarVol(a)).slice(0, 10);

  app.innerHTML = `
    <section class="hero">
      <h1>Free Nasdaq stock data</h1>
      <p>Prices, charts, key ratios and five years of financial statements for ${idx.count.toLocaleString("en-US")} Nasdaq-listed stocks. No sign-up. Press <b>/</b> to search.</p>
    </section>
    <section class="panel">
      <h2>Your watchlist</h2>
      ${stockTable(watch, "Your watchlist is empty. Open a stock and press ☆ Watch to add it. The list stays in this browser.")}
    </section>
    <div class="grid2">
      <section class="panel"><h2>Top gainers</h2>${stockTable(gainers, "No data.")}</section>
      <section class="panel"><h2>Top losers</h2>${stockTable(losers, "No data.")}</section>
    </div>
    <section class="panel" style="margin-top:20px"><h2>Most traded</h2>${stockTable(active, "No data.")}</section>`;
  bindRows(app);
}

// ------------------------------------------------------------ chart

const RANGES = [["1M", 21], ["3M", 63], ["6M", 126], ["1Y", 252], ["2Y", 504], ["5Y", 1260]];

function drawChart(el, prices, days) {
  const pts = prices.slice(-days);
  if (pts.length < 2) { el.innerHTML = `<p class="empty">No price history available.</p>`; return; }
  const W = el.clientWidth || 800, H = el.clientHeight || 320;
  const pad = { l: 8, r: 56, t: 10, b: 24 };
  const vals = pts.map((p) => p[1]);
  let min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || max * 0.01 || 1;
  min -= span * 0.06; max += span * 0.06;
  const x = (i) => pad.l + (i / (pts.length - 1)) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  const upTrend = vals[vals.length - 1] >= vals[0];
  const color = getComputedStyle(document.documentElement).getPropertyValue(upTrend ? "--up" : "--down").trim();
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const area = `${line}L${x(pts.length - 1).toFixed(1)},${H - pad.b}L${x(0).toFixed(1)},${H - pad.b}Z`;

  // Four horizontal gridlines with price labels.
  let grid = "";
  for (let k = 0; k <= 3; k++) {
    const v = min + ((max - min) * k) / 3;
    const yy = y(v);
    grid += `<line class="gridline" x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}"/>`;
    grid += `<text class="axis" x="${W - pad.r + 6}" y="${yy + 4}">${fmtPrice(v)}</text>`;
  }
  // Date labels at the start, middle and end.
  let dates = "";
  [0, Math.floor((pts.length - 1) / 2), pts.length - 1].forEach((i, k) => {
    const anchor = ["start", "middle", "end"][k];
    dates += `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="${anchor}">${fmtDate(pts[i][0])}</text>`;
  });

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Price chart">
      <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>
      </linearGradient></defs>
      ${grid}
      <path d="${area}" fill="url(#fill)"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
      ${dates}
      <line id="cx" y1="${pad.t}" y2="${H - pad.b}" stroke="var(--muted)" stroke-dasharray="3 3" visibility="hidden"/>
      <circle id="cd" r="4" fill="${color}" visibility="hidden"/>
    </svg>
    <div class="tip" hidden></div>`;

  const svg = el.querySelector("svg"), tip = el.querySelector(".tip");
  const cx = svg.querySelector("#cx"), cd = svg.querySelector("#cd");
  const hide = () => { tip.hidden = true; cx.setAttribute("visibility", "hidden"); cd.setAttribute("visibility", "hidden"); };
  svg.addEventListener("pointermove", (e) => {
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (pts.length - 1))));
    const p = pts[i], xx = x(i), yy = y(p[1]);
    cx.setAttribute("x1", xx); cx.setAttribute("x2", xx); cx.setAttribute("visibility", "visible");
    cd.setAttribute("cx", xx); cd.setAttribute("cy", yy); cd.setAttribute("visibility", "visible");
    const ch = (p[1] - pts[0][1]) / pts[0][1];
    tip.innerHTML = `<b class="num">${fmtPrice(p[1])}</b> <span class="num ${cls(ch)}">${fmtPct(ch)}</span><br><span class="muted">${fmtDate(p[0])}</span>`;
    tip.hidden = false;
    const left = (xx / W) * rect.width;
    tip.style.left = Math.min(Math.max(left - tip.offsetWidth / 2, 0), rect.width - tip.offsetWidth) + "px";
    tip.style.top = "0px";
  });
  svg.addEventListener("pointerleave", hide);
}

// ------------------------------------------------------------ stock page

const FIN_ROWS = [
  ["Revenue", "revenue", fmtBig],
  ["Gross profit", "grossProfit", fmtBig],
  ["Operating income", "operatingIncome", fmtBig],
  ["Net income", "netIncome", fmtBig],
  ["EPS (diluted)", "epsDiluted", fmtPrice],
  ["Operating cash flow", "operatingCashFlow", fmtBig],
  ["Capital expenditure", "capex", fmtBig],
  ["Cash", "cash", fmtBig],
  ["Total assets", "totalAssets", fmtBig],
  ["Total liabilities", "totalLiabilities", fmtBig],
  ["Long-term debt", "longTermDebt", fmtBig],
  ["Shareholders' equity", "equity", fmtBig],
];

async function renderStock(sym) {
  sym = sym.toUpperCase();
  app.innerHTML = `<p class="muted">Loading ${esc(sym)}…</p>`;
  loadIndex().catch(() => null);
  const d = await loadStock(sym);
  if (!d) {
    app.innerHTML = `<div class="panel"><h2>${esc(sym)} not found</h2><p class="muted">This symbol is not in our Nasdaq list. Try the search box above.</p></div>`;
    return;
  }
  document.title = `${d.symbol} ${fmtPrice(d.last)} · ${d.name} · Open Ticker`;
  const watching = getWatch().includes(d.symbol);

  app.innerHTML = `
    <section class="quote-head">
      <div>
        <div class="sym">${esc(d.symbol)} · Nasdaq</div>
        <h1>${esc(d.name)}</h1>
      </div>
      <div style="text-align:right">
        <div><span class="price num">${fmtPrice(d.last)}</span><span class="chg num ${cls(d.change)}">${d.change == null ? "" : (d.change > 0 ? "+" : "") + fmtPrice(d.change)} (${fmtPct(d.changePct)})</span></div>
        <div class="asof">Close of ${fmtDate(d.asOf)} · USD</div>
      </div>
    </section>
    <section class="panel">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
        <div class="ranges" role="group" aria-label="Chart range">${RANGES.map(([k]) => `<button data-r="${k}" aria-pressed="${k === "1Y"}">${k}</button>`).join("")}</div>
        <button class="star" aria-pressed="${watching}">${watching ? "★ Watching" : "☆ Watch"}</button>
      </div>
      <div class="chart" id="chart"></div>
      ${d.prices.length && d.prices.length < 250 ? `<p class="note">Price history starts ${fmtDate(d.prices[0][0])} and grows each day until it covers two years.</p>` : ""}
    </section>
    <section class="panel" id="stats">${statsHtml(d, null)}</section>
    <section class="panel" id="fin"><h2>Financials (annual, USD)</h2><p class="empty">Loading financials from SEC EDGAR…</p></section>
    <p class="note">${d.prices.length ? "End-of-day prices from Massive." : "No price data for this symbol yet."}</p>`;

  const chartEl = document.getElementById("chart");
  let days = 252;
  const draw = () => drawChart(chartEl, d.prices, days);
  draw();
  app.querySelectorAll(".ranges button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll(".ranges button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    days = Object.fromEntries(RANGES)[b.dataset.r];
    draw();
  }));
  const star = app.querySelector(".star");
  star.addEventListener("click", () => {
    const on = toggleWatch(d.symbol);
    star.setAttribute("aria-pressed", on);
    star.textContent = on ? "★ Watching" : "☆ Watch";
  });
  let t;
  window.onresize = () => { clearTimeout(t); t = setTimeout(draw, 120); };

  // Financials come from SEC EDGAR through our Pages Function, cached for a day.
  let fin = null;
  try {
    const r = await fetch(`api/financials/${encodeURIComponent(d.symbol)}`);
    fin = r.ok ? await r.json() : { error: true };
  } catch { fin = { error: true }; }
  if (location.hash !== `#/s/${sym}` && location.hash.toUpperCase() !== `#/S/${sym}`) return; // user moved on
  document.getElementById("stats").innerHTML = statsHtml(d, fin);
  document.getElementById("fin").innerHTML = finHtml(fin);
}

function div(a, b) { return a == null || b == null || b === 0 ? null : a / b; }

function computeRatios(price, fin) {
  const ys = fin?.years || [];
  if (!ys.length) return {};
  const y = ys[ys.length - 1], prev = ys[ys.length - 2];
  const equity = y.equity > 0 ? y.equity : null;
  const mcap = price && fin.shares ? price * fin.shares : null;
  const fcf = y.operatingCashFlow != null ? y.operatingCashFlow - (y.capex || 0) : null;
  return {
    marketCap: mcap,
    pe: y.epsDiluted > 0 ? div(price, y.epsDiluted) : null,
    ps: div(mcap, y.revenue),
    pb: div(mcap, equity),
    pfcf: fcf > 0 ? div(mcap, fcf) : null,
    grossMargin: div(y.grossProfit, y.revenue),
    operatingMargin: div(y.operatingIncome, y.revenue),
    netMargin: div(y.netIncome, y.revenue),
    roe: div(y.netIncome, equity),
    debtToEquity: div(y.totalLiabilities, equity),
    dividendYield: div(y.dividendsPerShare, price),
    revenueGrowth: prev && y.revenue && prev.revenue ? (y.revenue - prev.revenue) / prev.revenue : null,
    fiscalYearEnd: y.end,
  };
}

function statsHtml(d, fin) {
  const r = computeRatios(d.last, fin);
  const wait = fin ? null : "…";
  const v = (x, f) => wait || f(x);
  const stats = [
    ["Market cap", v(r.marketCap, fmtBig)],
    ["P/E", v(r.pe, fmtRatio)],
    ["Price / sales", v(r.ps, fmtRatio)],
    ["Price / book", v(r.pb, fmtRatio)],
    ["Price / FCF", v(r.pfcf, fmtRatio)],
    ["Dividend yield", wait || (r.dividendYield ? fmtPct(r.dividendYield, false) : "–")],
    ["Gross margin", v(r.grossMargin, (x) => fmtPct(x, false))],
    ["Operating margin", v(r.operatingMargin, (x) => fmtPct(x, false))],
    ["Net margin", v(r.netMargin, (x) => fmtPct(x, false))],
    ["Return on equity", v(r.roe, (x) => fmtPct(x, false))],
    ["Liabilities / equity", v(r.debtToEquity, fmtRatio)],
    ["Revenue growth", v(r.revenueGrowth, fmtPct)],
    ["52-week high", fmtPrice(d.high52)],
    ["52-week low", fmtPrice(d.low52)],
    ["Volume", fmtBig(d.prices.length ? d.prices[d.prices.length - 1][2] : null)],
    ["Shares outstanding", v(fin?.shares, fmtBig)],
  ];
  const note = r.fiscalYearEnd
    ? `Ratios use the last close and the fiscal year ended ${fmtDate(r.fiscalYearEnd)} from the company's annual report.`
    : fin?.error ? "Ratios will appear once the company's financials load."
    : fin ? "Ratios need the company's annual report, which is not available here." : "";
  return `<h2>Key statistics</h2>
    <dl class="stats">${stats.map(([k, x]) => `<div class="stat"><dt>${k}</dt><dd class="num">${x}</dd></div>`).join("")}</dl>
    ${note ? `<p class="note">${note}</p>` : ""}`;
}

function finHtml(fin) {
  const ys = fin?.years || [];
  if (fin?.error) return `<h2>Financials (annual, USD)</h2><p class="empty">Financials could not be loaded right now. Try again later.</p>`;
  if (!ys.length) return `<h2>Financials (annual, USD)</h2><p class="empty">No US GAAP annual filings found for this company. Many foreign issuers file under IFRS, which is not covered yet.</p>`;
  return `<h2>Financials (annual, USD)</h2><div class="scroll"><table>
      <thead><tr><th>Fiscal year end</th>${ys.map((y) => `<th>${fmtDate(y.end)}</th>`).join("")}</tr></thead>
      <tbody>${FIN_ROWS.map(([label, key, f]) => `<tr><td>${label}</td>${ys.map((y) => `<td class="num">${f(y[key])}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>
    <p class="note">From SEC EDGAR XBRL filings${fin.cik ? ` · <a href="https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${fin.cik}&type=10-K" rel="noopener">see filings</a>` : ""}.</p>`;
}

// ------------------------------------------------------------ router

function route() {
  window.onresize = null;
  const m = location.hash.match(/^#\/s\/([A-Za-z0-9.\-]+)/);
  if (m) renderStock(m[1]); else renderHome();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
