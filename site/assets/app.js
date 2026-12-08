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

// A tiny line of the last month of closes, coloured by direction.
function sparkline(k) {
  if (!k || k.length < 2) return `<svg class="spark" viewBox="0 0 80 28"></svg>`;
  const min = Math.min(...k), max = Math.max(...k), span = max - min || 1;
  const pts = k.map((v, i) => `${(i / (k.length - 1)) * 80},${26 - ((v - min) / span) * 24}`).join(" ");
  return `<svg class="spark ${k[k.length - 1] >= k[0] ? "up" : "down"}" viewBox="0 0 80 28" preserveAspectRatio="none"><polyline points="${pts}"/></svg>`;
}

function stockList(rows, emptyText) {
  if (!rows.length) return `<p class="empty">${emptyText}</p>`;
  return `<ul class="list">${rows.map((s) => `
    <li><a href="#/s/${esc(s.s)}">
      <span class="who"><b>${esc(s.s)}</b><small>${esc(s.n)}</small></span>
      ${sparkline(s.k)}
      <span class="px"><b class="num">$${fmtPrice(s.p)}</b><span class="pill num ${cls(s.c)}">${fmtPct(s.c)}</span></span>
    </a></li>`).join("")}</ul>`;
}

async function renderHome() {
  document.title = "Open Ticker · Free Nasdaq stock data";
  app.innerHTML = `<p class="muted">Loading…</p>`;
  let idx;
  try { idx = await loadIndex(); } catch {
    app.innerHTML = `<p class="empty">Market data has not been generated yet. It is built once a day; check back soon.</p>`;
    return;
  }
  const watch = getWatch().map((s) => BY_SYM.get(s)).filter(Boolean);
  // Movers: skip penny stocks and thinly traded names, whose swings are mostly noise.
  const dollarVol = (s) => (s.p || 0) * (s.v || 0);
  const liquid = idx.stocks.filter((s) => s.p != null && s.c != null && s.p >= 2 && dollarVol(s) >= 5e6);
  const gainers = liquid.filter((s) => s.c > 0).sort((a, b) => b.c - a.c).slice(0, 6);
  const losers = liquid.filter((s) => s.c < 0).sort((a, b) => a.c - b.c).slice(0, 6);
  const active = idx.stocks.filter((s) => s.p != null).sort((a, b) => dollarVol(b) - dollarVol(a)).slice(0, 8);
  const ups = idx.stocks.filter((s) => s.c > 0).length, downs = idx.stocks.filter((s) => s.c < 0).length;
  const asOf = idx.asOf ? fmtDate(idx.asOf) : "";

  app.innerHTML = `
    <section class="hero">
      <p class="eyebrow">Nasdaq · close of ${asOf}</p>
      <h1>${ups.toLocaleString("en-US")} stocks up, ${downs.toLocaleString("en-US")} down.</h1>
      <p class="muted">Free end-of-day prices, charts and returns for ${idx.count.toLocaleString("en-US")} Nasdaq stocks. No sign-up. Press <kbd>/</kbd> to search.</p>
    </section>
    <div class="cols">
      <div>
        <section class="block"><h2>Top gainers</h2>${stockList(gainers, "No data.")}</section>
        <section class="block"><h2>Top losers</h2>${stockList(losers, "No data.")}</section>
        <section class="block"><h2>Most traded</h2>${stockList(active, "No data.")}</section>
      </div>
      <aside class="side">
        <section class="card"><h2>Watchlist</h2>${stockList(watch, "Open a stock and tap <b>+ Watch</b> to keep it here. Your list stays in this browser.")}</section>
      </aside>
    </div>`;
}

// ------------------------------------------------------------ chart

const RANGES = [["1W", 5], ["1M", 21], ["3M", 63], ["YTD", "ytd"], ["1Y", 252], ["2Y", 504]];

function sliceRange(prices, r) {
  if (r === "ytd") {
    const year = prices.length ? prices[prices.length - 1][0].slice(0, 4) : "";
    const i = prices.findIndex((p) => p[0] >= `${year}-01-01`);
    return prices.slice(Math.max(0, i - 1)); // start from the last close of the previous year
  }
  return prices.slice(-(r + 1));
}

// Draws a clean line chart. onScrub(point | null) is called as the pointer moves.
function drawChart(el, pts, onScrub) {
  if (pts.length < 2) { el.innerHTML = `<p class="empty">No price history available yet.</p>`; return; }
  const W = el.clientWidth || 800, H = el.clientHeight || 340, pad = 12;
  const vals = pts.map((p) => p[1]);
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || max * 0.01 || 1;
  const x = (i) => (i / (pts.length - 1)) * W;
  const y = (v) => pad + (1 - (v - min) / span) * (H - pad * 2);
  const up = vals[vals.length - 1] >= vals[0];
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const base = y(vals[0]);

  el.className = `chart ${up ? "up" : "down"}`;
  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Price chart">
      <line class="base" x1="0" x2="${W}" y1="${base}" y2="${base}"/>
      <path class="line" d="${line}"/>
      <line class="cursor" y1="0" y2="${H}" visibility="hidden"/>
      <circle class="dot" r="5" visibility="hidden"/>
    </svg>
    <div class="when" hidden></div>`;

  const svg = el.querySelector("svg"), cur = svg.querySelector(".cursor"), dot = svg.querySelector(".dot");
  const when = el.querySelector(".when");
  const move = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((clientX - rect.left) / rect.width) * (pts.length - 1))));
    const xx = x(i);
    cur.setAttribute("x1", xx); cur.setAttribute("x2", xx); cur.setAttribute("visibility", "visible");
    dot.setAttribute("cx", xx); dot.setAttribute("cy", y(pts[i][1])); dot.setAttribute("visibility", "visible");
    when.textContent = fmtDate(pts[i][0]);
    when.hidden = false;
    when.style.left = Math.min(Math.max((xx / W) * rect.width - when.offsetWidth / 2, 0), rect.width - when.offsetWidth) + "px";
    onScrub(pts[i], pts[0]);
  };
  const leave = () => {
    cur.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); when.hidden = true;
    onScrub(null, pts[0]);
  };
  svg.addEventListener("pointermove", (e) => move(e.clientX));
  svg.addEventListener("pointerdown", (e) => move(e.clientX));
  svg.addEventListener("pointerleave", leave);
  svg.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") leave(); });
}

// ------------------------------------------------------------ stock page

// TradingView's free embeddable widget shows today's delayed price and chart.
// It loads TradingView's own script; the data and its licensing are theirs.
function mountIntraday(el, symbol) {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  el.innerHTML = `<div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div></div>`;
  const script = document.createElement("script");
  script.src = "https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js";
  script.async = true;
  script.textContent = JSON.stringify({
    symbol: `NASDAQ:${symbol}`,
    width: "100%",
    height: 220,
    locale: "en",
    dateRange: "1D",
    colorTheme: dark ? "dark" : "light",
    isTransparent: true,
    autosize: false,
    largeChartUrl: "",
  });
  el.firstElementChild.appendChild(script);
}

async function renderStock(sym) {
  sym = sym.toUpperCase();
  app.innerHTML = `<p class="muted">Loading ${esc(sym)}…</p>`;
  loadIndex().catch(() => null);
  const d = await loadStock(sym);
  if (!d) {
    app.innerHTML = `<section class="hero"><h1>${esc(sym)} not found</h1><p class="muted">This symbol is not in our Nasdaq list. Try the search box above.</p></section>`;
    return;
  }
  document.title = `${d.symbol} $${fmtPrice(d.last)} · ${d.name} · Open Ticker`;
  const watching = getWatch().includes(d.symbol);
  let range = 252;

  app.innerHTML = `
    <div class="cols">
      <div>
        <section class="quote">
          <p class="eyebrow">${esc(d.symbol)} · Nasdaq</p>
          <h1>${esc(d.name)}</h1>
          <div class="big num" id="big">$${fmtPrice(d.last)}</div>
          <div class="delta num" id="delta"></div>
        </section>
        <div class="chart" id="chart"></div>
        <div class="ranges" role="group" aria-label="Chart range">
          ${RANGES.map(([k, v]) => `<button data-r="${k}" aria-pressed="${v === range}">${k}</button>`).join("")}
        </div>
        <section class="block" id="stats">${statsHtml(d)}</section>
        <p class="note">${d.prices.length ? `End-of-day prices from Massive. Close of ${fmtDate(d.asOf)}.` : "No price data for this symbol yet."}</p>
      </div>
      <aside class="side">
        <section class="card">
          <div class="row"><span class="muted">Last close</span><b class="num">$${fmtPrice(d.last)}</b></div>
          <div class="row"><span class="muted">Day change</span><b class="num ${cls(d.change)}">${fmtPct(d.changePct)}</b></div>
          <button class="watch" aria-pressed="${watching}">${watching ? "✓ Watching" : "+ Watch"}</button>
        </section>
        <section class="card intraday">
          <h2>Today</h2>
          <p class="note">Intraday price, delayed. Provided by TradingView.</p>
          <div id="tv"></div>
        </section>
      </aside>
    </div>`;

  const chartEl = document.getElementById("chart"), big = document.getElementById("big"), delta = document.getElementById("delta");
  const label = () => ({ 5: "Past week", 21: "Past month", 63: "Past 3 months", ytd: "Year to date", 252: "Past year", 504: "Past 2 years" })[range];
  const showDelta = (p, first, text) => {
    const ch = p[1] - first[1], pct = first[1] ? ch / first[1] : null;
    delta.className = `delta num ${cls(ch)}`;
    delta.innerHTML = `${ch >= 0 ? "+" : "−"}$${fmtPrice(Math.abs(ch))} (${fmtPct(pct)}) <span class="muted">${text}</span>`;
  };
  const draw = () => {
    const pts = sliceRange(d.prices, range);
    document.body.dataset.trend = pts.length > 1 && pts[pts.length - 1][1] < pts[0][1] ? "down" : "up";
    if (pts.length > 1) showDelta(pts[pts.length - 1], pts[0], label());
    drawChart(chartEl, pts, (p, first) => {
      if (p) { big.textContent = `$${fmtPrice(p[1])}`; showDelta(p, first, fmtDate(p[0])); }
      else { big.textContent = `$${fmtPrice(d.last)}`; showDelta(pts[pts.length - 1], first, label()); }
    });
  };
  draw();
  app.querySelectorAll(".ranges button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll(".ranges button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    range = Object.fromEntries(RANGES)[b.dataset.r];
    draw();
  }));
  mountIntraday(document.getElementById("tv"), d.symbol);
  const btn = app.querySelector(".watch");
  btn.addEventListener("click", () => {
    const on = toggleWatch(d.symbol);
    btn.setAttribute("aria-pressed", on);
    btn.textContent = on ? "✓ Watching" : "+ Watch";
  });
  let t;
  window.onresize = () => { clearTimeout(t); t = setTimeout(draw, 120); };
}

// Return over the last n trading days, or null when history is too short.
function periodReturn(prices, n) {
  if (prices.length <= n) return null;
  const a = prices[prices.length - 1 - n][1], b = prices[prices.length - 1][1];
  return a ? (b - a) / a : null;
}

function ytdReturn(prices) {
  if (!prices.length) return null;
  const year = prices[prices.length - 1][0].slice(0, 4);
  const prevYear = prices.filter((p) => p[0] < `${year}-01-01`);
  if (!prevYear.length) return null;
  const a = prevYear[prevYear.length - 1][1];
  return (prices[prices.length - 1][1] - a) / a;
}

function statsHtml(d) {
  const p = d.prices;
  const vols = p.slice(-20).map((x) => x[2]);
  const avgVol = vols.length ? vols.reduce((s, v) => s + v, 0) / vols.length : null;
  const last = p.length ? p[p.length - 1] : null;
  const ret = (x) => `<span class="${cls(x)}">${fmtPct(x)}</span>`;
  const stats = [
    ["1 week", ret(periodReturn(p, 5))],
    ["1 month", ret(periodReturn(p, 21))],
    ["3 months", ret(periodReturn(p, 63))],
    ["6 months", ret(periodReturn(p, 126))],
    ["1 year", ret(periodReturn(p, 252))],
    ["Year to date", ret(ytdReturn(p))],
    ["52-week high", fmtPrice(d.high52)],
    ["52-week low", fmtPrice(d.low52)],
    ["From 52-week high", d.high52 && d.last ? ret((d.last - d.high52) / d.high52) : "–"],
    ["Volume", fmtBig(last ? last[2] : null)],
    ["Avg. volume (20 days)", fmtBig(avgVol)],
    ["Dollar volume", fmtBig(last ? last[1] * last[2] : null)],
  ];
  return `<h2>Key statistics</h2>
    <dl class="stats">${stats.map(([k, x]) => `<div class="stat"><dt>${k}</dt><dd class="num">${x}</dd></div>`).join("")}</dl>
    ${p.length && p.length < 252 ? `<p class="note">The 52-week figures cover the history held so far, from ${fmtDate(p[0][0])}.</p>` : ""}`;
}

// ------------------------------------------------------------ router

function route() {
  window.onresize = null;
  delete document.body.dataset.trend;
  const m = location.hash.match(/^#\/s\/([A-Za-z0-9.\-]+)/);
  if (m) renderStock(m[1]); else renderHome();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
