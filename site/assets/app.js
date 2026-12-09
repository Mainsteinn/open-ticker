"use strict";

// Open Ticker front end. Plain JavaScript, no build step.
// Data is static JSON written by scripts/build_data.py in GitHub Actions:
//   data/index.json            counts, data date, ETFs with holdings
//   data/list/<class>.json     rows for stocks, etfs, crypto, commodities
//   data/t/<SYMBOL>.json       a US stock or ETF     (route #/s/SYMBOL)
//   data/x/<coin-id>.json      a coin                (route #/c/coin-id)
//   data/m/<FRED-series>.json  a spot commodity      (route #/m/SERIES)

const app = document.getElementById("app");
const q = document.getElementById("q");
const suggest = document.getElementById("suggest");
const WATCH_KEY = "openticker.watchlist";

const CLASSES = {
  stocks: { get label() { return t("tab.stocks"); }, get noun() { return t("noun.stocks"); }, route: "s" },
  etfs: { get label() { return t("tab.etfs"); }, get noun() { return t("noun.etfs"); }, route: "s" },
  crypto: { get label() { return t("tab.crypto"); }, get noun() { return t("noun.crypto"); }, route: "c" },
  commodities: { get label() { return t("tab.commodities"); }, get noun() { return t("noun.commodities"); }, route: "s" },
};

// ------------------------------------------------------------ formatting

function fmtPrice(v) {
  if (v == null) return "–";
  const a = Math.abs(v);
  const digits = a >= 1 ? 2 : a >= 0.01 ? 4 : 8;
  return v.toLocaleString(LOC, { minimumFractionDigits: Math.min(digits, 2), maximumFractionDigits: digits });
}
const fmtNum = (v, d) => v.toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtInt = (v) => Number(v).toLocaleString(LOC);
function fmtPct(v, signed = true) {
  if (v == null) return "–";
  const n = (signed && v > 0 ? "+" : v < 0 ? "-" : "") + fmtNum(Math.abs(v * 100), 2);
  return LANG === "tr" ? (n[0] === "+" || n[0] === "-" ? n[0] + "%" + n.slice(1) : "%" + n) : LANG === "de" ? n + " %" : n + "%";
}
function fmtBig(v) {
  if (v == null) return "–";
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  const U = { en: ["T", "B", "M", "K"], tr: [" Tn", " Mr", " Mn", " B"], de: [" Bio.", " Mrd.", " Mio.", " Tsd."] }[LANG];
  if (a >= 1e12) return s + fmtNum(a / 1e12, 2) + U[0];
  if (a >= 1e9) return s + fmtNum(a / 1e9, 2) + U[1];
  if (a >= 1e6) return s + fmtNum(a / 1e6, 2) + U[2];
  if (a >= 1e3) return s + fmtNum(a / 1e3, 1) + U[3];
  return s + fmtNum(a, 0);
}
const cls = (v) => v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = (d) => d ? new Date(d + "T12:00:00Z").toLocaleDateString(LOC, { year: "numeric", month: "short", day: "numeric" }) : "–";
const titleCase = (s) => /[a-z]/.test(String(s || "")) ? String(s) : String(s || "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

// ------------------------------------------------------------ data

let INDEX = null;
const LISTS = {};

async function getJSON(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(url);
  return r.json();
}

async function loadIndex() {
  if (!INDEX) {
    INDEX = await getJSON("data/index.json");
    const gen = new Date(INDEX.generated);
    document.getElementById("updated").textContent = t("updated", { d: gen.toLocaleString(LOC, { dateStyle: "medium", timeStyle: "short" }) });
  }
  return INDEX;
}

async function loadList(name) {
  if (!LISTS[name]) LISTS[name] = getJSON(`data/list/${name}.json`).then((d) => d.rows).catch(() => []);
  return LISTS[name];
}

// Each row gets the hash route of its page.
// ------------------------------------------------------------ logos

const SVG = (d, fill = "none") => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="${fill}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON = {
  oil: SVG("M12 3.5c3 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.5-6 5.5-10z"),
  gas: SVG("M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.3 1.2-3.8 2.5-5 .3 1.7 1 2.6 2 3 0-3-.5-5.5.5-8z"),
  fuel: SVG("M5 20V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5V20M4 20h11M7 8h5M14 11h1.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5L17.5 6"),
  grain: SVG("M12 21V9M12 13c-2.5 0-4-1.5-4-4 2.5 0 4 1.5 4 4zm0 0c2.5 0 4-1.5 4-4-2.5 0-4 1.5-4 4zm0-4c-2 0-3.2-1.3-3.2-3.3 2 0 3.2 1.3 3.2 3.3zm0 0c2 0 3.2-1.3 3.2-3.3-2 0-3.2 1.3-3.2 3.3zM12 17c-2.5 0-4-1.5-4-4M12 17c2.5 0 4-1.5 4-4"),
  bean: SVG("M8.5 4.5c3-1.5 7 .5 8 4s-1 6-1.5 8c-.8 3-4.7 4.3-7.3 2.3S4 13 5 9.5c.5-2 1.5-4 3.5-5z"),
  cube: SVG("M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm0 9l8-4.5M12 12L4 7.5M12 12v9"),
  layers: SVG("M12 4l9 4.5-9 4.5-9-4.5L12 4zm-9 9l9 4.5 9-4.5"),
};
function commodityMark(text) {
  const t = text.toLowerCase();
  const el = [["gold", "Au", "gold"], ["silver", "Ag", "silver"], ["platinum", "Pt", "plat"], ["palladium", "Pd", "plat"], ["copper", "Cu", "copper"], ["base metal", "Al", "steel"]]
    .find(([k]) => t.includes(k));
  if (el) return `<span class="logo el ${el[2]}" aria-hidden="true">${el[1]}</span>`;
  const [icon, tone] = /natural gas/.test(t) ? ["gas", "energy"] : /gasoline/.test(t) ? ["fuel", "energy"] : /oil|brent|wti/.test(t) ? ["oil", "energy"]
    : /corn|wheat|agri/.test(t) ? ["grain", "agri"] : /soy/.test(t) ? ["bean", "agri"] : /sugar/.test(t) ? ["cube", "agri"] : ["layers", "broad"];
  return `<span class="logo ic ${tone}" aria-hidden="true">${ICON[icon]}</span>`;
}
function logo(c, r) {
  if (c === "commodities" || r.spot) return commodityMark(`${r.u || ""} ${r.n || ""}`);
  const mono = esc((r.s || "?").replace(/[^A-Z0-9]/gi, "").slice(0, 1) || "?");
  if (!r.l) return `<span class="logo mono" data-t="${mono}" aria-hidden="true"></span>`;
  const src = c === "crypto" ? `logos/c/${r.l}` : `logos/s/${r.l}.webp`;
  return `<span class="logo img" data-t="${mono}" aria-hidden="true"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.className='logo mono';this.remove()"></span>`;
}

const hrefOf = (cls, r) => cls === "crypto" ? `#/c/${r.id}` : r.spot ? `#/m/${r.id}` : `#/s/${r.s}`;
const keyOf = (cls, r) => cls === "crypto" ? `c:${r.id}` : r.spot ? `m:${r.id}` : `s:${r.s}`;

// ------------------------------------------------------------ watchlist

function getWatch() {
  let list;
  try { list = JSON.parse(localStorage.getItem(WATCH_KEY)) || []; } catch { list = []; }
  return list.map((k) => (k.includes(":") ? k : `s:${k}`)); // older lists held bare tickers
}
function toggleWatch(key) {
  const list = getWatch();
  const i = list.indexOf(key);
  if (i >= 0) list.splice(i, 1); else list.push(key);
  localStorage.setItem(WATCH_KEY, JSON.stringify(list));
  return i < 0;
}

async function watchRows() {
  const keys = getWatch();
  if (!keys.length) return [];
  const all = await Promise.all(Object.keys(CLASSES).map(async (c) => (await loadList(c)).map((r) => [keyOf(c, r), c, r])));
  const map = new Map(all.flat().map(([k, c, r]) => [k, [c, r]]));
  return keys.map((k) => map.get(k)).filter(Boolean);
}

// ------------------------------------------------------------ search

let sugItems = [], sugIndex = -1;

async function search(term) {
  term = term.trim().toUpperCase();
  if (!term) return [];
  const results = [];
  for (const c of Object.keys(CLASSES)) {
    for (const r of await loadList(c)) {
      const name = (r.n || "").toUpperCase();
      let score = -1;
      if (r.s === term) score = 3;
      else if (r.s.startsWith(term)) score = 2;
      else if (name.startsWith(term) || name.includes(" " + term) || (term.length > 2 && name.includes(term))) score = 1;
      if (score >= 0) results.push({ score, size: (r.m || 0) + (r.p || 0) * (r.v || 0), c, r });
    }
  }
  results.sort((a, b) => b.score - a.score || b.size - a.size);
  return results.slice(0, 10);
}

function renderSuggest() {
  if (!sugItems.length) { suggest.hidden = true; return; }
  suggest.innerHTML = sugItems.map(({ c, r }, i) =>
    `<li role="option" data-h="${esc(hrefOf(c, r))}" aria-selected="${i === sugIndex}">${logo(c, r)}<b>${esc(r.s)}</b><span>${esc(c === "commodities" ? term(r.n) : r.n)}</span><em>${CLASSES[c].label}</em></li>`).join("");
  suggest.hidden = false;
}

function go(hash) {
  q.value = "";
  sugItems = []; renderSuggest();
  q.blur();
  location.hash = hash;
}

let searchSeq = 0;
q.addEventListener("input", async () => {
  const seq = ++searchSeq;
  const items = await search(q.value);
  if (seq !== searchSeq) return;
  sugItems = items; sugIndex = items.length ? 0 : -1;
  renderSuggest();
});
q.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!sugItems.length) return;
    e.preventDefault();
    sugIndex = (sugIndex + (e.key === "ArrowDown" ? 1 : -1) + sugItems.length) % sugItems.length;
    renderSuggest();
  } else if (e.key === "Enter") {
    const pick = sugItems[sugIndex];
    if (pick) go(hrefOf(pick.c, pick.r));
  } else if (e.key === "Escape") {
    sugItems = []; renderSuggest();
  }
});
suggest.addEventListener("mousedown", (e) => {
  const li = e.target.closest("li");
  if (li) { e.preventDefault(); go(li.dataset.h); }
});
q.addEventListener("blur", () => setTimeout(() => { suggest.hidden = true; }, 100));
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== q) { e.preventDefault(); q.focus(); }
});

// ------------------------------------------------------------ shared pieces

function sparkline(k, w = 96, h = 32) {
  if (!k || k.length < 2) return `<svg class="spark" viewBox="0 0 ${w} ${h}"></svg>`;
  const min = Math.min(...k), max = Math.max(...k), span = max - min || 1;
  const pts = k.map((v, i) => `${((i / (k.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`).join(" ");
  return `<svg class="spark ${k[k.length - 1] >= k[0] ? "up" : "down"}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}"/></svg>`;
}

const chg = (v) => `<span class="chg ${cls(v)}">${v == null ? "–" : (v > 0 ? "▲ " : v < 0 ? "▼ " : "") + fmtPct(Math.abs(v), false)}</span>`;

function tiles(c, rows) {
  return `<div class="tiles">${rows.map((r) => `
    <a class="tile" href="${hrefOf(c, r)}">
      <span class="tile-top"><span class="id">${logo(c, r)}<b>${esc(r.s)}</b></span>${chg(r.c)}</span>
      <small>${esc(term(r.spot ? r.n : r.u || r.n))}</small>
      ${sparkline(r.k, 160, 44)}
      <span class="num tile-price">$${fmtPrice(r.p)}</span>
    </a>`).join("")}</div>`;
}

function rowsHtml(items, emptyText) {
  if (!items.length) return `<p class="empty">${emptyText}</p>`;
  return `<ul class="rows">${items.map(([c, r]) => `
    <li><a href="${hrefOf(c, r)}">
      ${logo(c, r)}<span class="who"><b>${esc(r.s)}</b><small>${esc(term(r.spot ? r.n : r.u || r.n))}</small></span>
      ${sparkline(r.k, 64, 24)}
      <span class="px"><b class="num">$${fmtPrice(r.p)}</b>${chg(r.c)}</span>
    </a></li>`).join("")}</ul>`;
}

// ------------------------------------------------------------ overview pages

const PAGE = 50;

async function renderOverview(c) {
  const meta = CLASSES[c];
  setTab(c);
  document.title = `${meta.label} · Open Ticker`;
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  const [idx, rows] = await Promise.all([loadIndex().catch(() => null), loadList(c)]);
  if (!rows.length) {
    app.innerHTML = `<section class="hero"><h1>${meta.label}</h1><p class="muted">${t("notBuilt")}</p></section>`;
    return;
  }
  const priced = rows.filter((r) => r.p != null && r.c != null);
  const ups = priced.filter((r) => r.c > 0).length, downs = priced.filter((r) => r.c < 0).length;
  const dv = (r) => r.m || (r.p || 0) * (r.v || 0);
  const liquid = c === "stocks" || c === "etfs" ? priced.filter((r) => r.p >= 2 && (r.p * (r.v || 0)) >= 5e6) : priced;
  const gainers = liquid.filter((r) => r.c > 0).sort((a, b) => b.c - a.c).slice(0, 4);
  const losers = liquid.filter((r) => r.c < 0).sort((a, b) => a.c - b.c).slice(0, 4);
  const watch = (await watchRows()).filter(([wc]) => wc === c);
  const asOf = idx?.asOf ? fmtDate(idx.asOf) : "";
  const share = priced.length ? Math.round((ups / priced.length) * 100) : 0;

  const groups = c === "commodities" ? [...new Set(rows.map((r) => r.g))] : null;
  app.innerHTML = `
    <section class="hero">
      <div>
        <p class="eyebrow">${meta.label}${asOf && c !== "crypto" ? ` · ${t("closeOf", { d: asOf })}` : ""}</p>
        <h1>${t("upDown", { u: fmtInt(ups), d: fmtInt(downs) })}</h1>
        <p class="muted">${t("heroText", { n: fmtInt(rows.length), noun: meta.noun })}${c === "etfs" ? t("heroEtf") : ""}</p>
      </div>
      <div class="breadth" title="${t("breadthTitle", { p: share })}">
        <div class="bar"><span style="width:${share}%"></span></div>
        <small><span class="up">${t("advancing", { p: share })}</span><span class="down">${t("declining", { p: 100 - share })}</span></small>
      </div>
    </section>
    <div class="cols">
      <div>
        ${groups ? groups.map((g) => `<section class="block"><h2>${esc(term(g))}</h2>${tiles(c, rows.filter((r) => r.g === g))}</section>`).join("") : `
        <section class="block"><h2>${t("gainers")}</h2>${tiles(c, gainers)}</section>
        <section class="block"><h2>${t("losers")}</h2>${tiles(c, losers)}</section>
        <section class="block">
          <div class="block-head"><h2>${t("all", { x: meta.label })}</h2><input id="filter" type="search" placeholder="${t("filter")}" aria-label="${t("filter")}"></div>
          <div id="table"></div>
        </section>`}
      </div>
      <aside class="side">
        <section class="card"><h2>${t("watchlist")}</h2>${rowsHtml(watch, t("watchEmpty"))}</section>
      </aside>
    </div>`;

  if (groups) return;
  // Full list: sortable by column, filterable, shown a page at a time.
  let sortKey = c === "crypto" ? "m" : "dv", dir = -1, shown = PAGE, filter = "";
  const cols = [["s", t("col.name")], ["p", t("col.price")], ["c", t("col.day")], [c === "crypto" ? "m" : "dv", c === "crypto" ? t("col.mcap") : t("col.dvol")]];
  const table = document.getElementById("table");
  const draw = () => {
    const f = filter.toUpperCase();
    let list = f ? rows.filter((r) => r.s.includes(f) || (r.n || "").toUpperCase().includes(f)) : rows.slice();
    const val = (r) => sortKey === "dv" ? dv(r) : r[sortKey];
    list.sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir;
    });
    table.innerHTML = `<div class="scroll"><table>
      <thead><tr>${cols.map(([k, l]) => `<th data-k="${k}" class="${k === sortKey ? "sorted" : ""}">${l}${k === sortKey ? (dir > 0 ? " ↑" : " ↓") : ""}</th>`).join("")}<th aria-label="${t("col.30d")}"></th></tr></thead>
      <tbody>${list.slice(0, shown).map((r) => `<tr data-h="${hrefOf(c, r)}">
        <td><span class="id">${logo(c, r)}<span><b>${esc(r.s)}</b><span class="sub">${esc(c === "commodities" ? term(r.n) : r.n)}</span></span></span></td>
        <td class="num">$${fmtPrice(r.p)}</td>
        <td class="num">${chg(r.c)}</td>
        <td class="num">${fmtBig(c === "crypto" ? r.m : dv(r))}</td>
        <td class="spark-cell">${sparkline(r.k, 72, 24)}</td></tr>`).join("")}</tbody></table></div>
      ${list.length > shown ? `<button class="more">${t("more", { n: fmtInt(list.length - shown) })}</button>` : ""}`;
    table.querySelectorAll("th[data-k]").forEach((th) => th.addEventListener("click", () => {
      if (sortKey === th.dataset.k) dir = -dir; else { sortKey = th.dataset.k; dir = th.dataset.k === "s" ? 1 : -1; }
      draw();
    }));
    table.querySelectorAll("tr[data-h]").forEach((tr) => tr.addEventListener("click", () => { location.hash = tr.dataset.h; }));
    table.querySelector(".more")?.addEventListener("click", () => { shown += PAGE * 2; draw(); });
  };
  draw();
  document.getElementById("filter").addEventListener("input", (e) => { filter = e.target.value.trim(); shown = PAGE; draw(); });
}

// ------------------------------------------------------------ chart

const RANGES = [["1W", 7], ["1M", 31], ["3M", 92], ["YTD", "ytd"], ["1Y", 366], ["2Y", 731]];

function sliceRange(prices, r) {
  if (!prices.length) return prices;
  const last = new Date(prices[prices.length - 1][0] + "T00:00:00Z");
  const cut = r === "ytd" ? `${last.getUTCFullYear()}-01-01` : new Date(last - r * 864e5).toISOString().slice(0, 10);
  const i = prices.findIndex((p) => p[0] >= cut);
  return prices.slice(Math.max(0, i - 1)); // start from the last close before the range
}

// Draws a clean line chart with a soft fill. onScrub(point | null, first) follows the pointer.
function drawChart(el, pts, onScrub) {
  if (pts.length < 2) { el.innerHTML = `<p class="empty">${t("noHistory")}</p>`; return; }
  const W = el.clientWidth || 800, H = el.clientHeight || 320, pad = 14;
  const vals = pts.map((p) => p[1]);
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || max * 0.01 || 1;
  const x = (i) => (i / (pts.length - 1)) * W;
  const y = (v) => pad + (1 - (v - min) / span) * (H - pad * 2);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const base = y(vals[0]);

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${t("chart")}">
      <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--trend)" stop-opacity=".18"/><stop offset="1" stop-color="var(--trend)" stop-opacity="0"/>
      </linearGradient></defs>
      <path class="area" d="${line}L${W},${H}L0,${H}Z" fill="url(#fade)"/>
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

// ------------------------------------------------------------ detail page

function periodReturn(prices, days) {
  const s = sliceRange(prices, days);
  if (s.length < 2) return null;
  const first = new Date(s[0][0]), last = new Date(s[s.length - 1][0]);
  if (days !== "ytd" && (last - first) / 864e5 < days * 0.8) return null; // history too short
  return (s[s.length - 1][1] - s[0][1]) / s[0][1];
}

function statsHtml(d) {
  const p = d.prices;
  const vols = p.slice(-20).map((x) => x[2]).filter(Boolean);
  const avgVol = vols.length ? vols.reduce((s, v) => s + v, 0) / vols.length : null;
  const last = p.length ? p[p.length - 1] : null;
  const ret = (x) => `<span class="${cls(x)}">${fmtPct(x)}</span>`;
  const stats = [
    [t("s.1w"), ret(periodReturn(p, 7))],
    [t("s.1m"), ret(periodReturn(p, 31))],
    [t("s.3m"), ret(periodReturn(p, 92))],
    [t("s.ytd"), ret(periodReturn(p, "ytd"))],
    [t("s.1y"), ret(periodReturn(p, 366))],
    [t("s.hi52"), "$" + fmtPrice(d.high52)],
    [t("s.lo52"), "$" + fmtPrice(d.low52)],
    [t("s.fromHi"), d.high52 && d.last ? ret((d.last - d.high52) / d.high52) : "–"],
  ];
  if (d.type === "crypto") {
    stats.push([t("s.mcap"), "$" + fmtBig(d.marketCap)], [t("s.rank"), d.rank ? `#${d.rank}` : "–"],
      [t("s.supply"), fmtBig(d.supply)], [t("s.maxSupply"), d.maxSupply ? fmtBig(d.maxSupply) : t("s.none")],
      [t("s.ath"), `$${fmtPrice(d.ath)}`], [t("s.vol24"), last ? "$" + fmtBig(last[2]) : "–"]);
  } else if (d.type !== "spot") {
    stats.push([t("s.vol"), fmtBig(last ? last[2] : null)], [t("s.avgVol"), fmtBig(avgVol)],
      [t("s.dvol"), last ? "$" + fmtBig(last[1] * last[2]) : "–"]);
  }
  const pr = d.profile;
  if (pr) {
    stats.push([t("s.assets"), pr.netAssets ? "$" + fmtBig(pr.netAssets) : "–"],
      [t("s.expense"), pr.expenseRatio != null ? fmtPct(pr.expenseRatio, false) : "–"],
      [t("s.yield"), pr.dividendYield != null ? fmtPct(pr.dividendYield, false) : "–"],
      [t("s.holdings"), pr.holdingsCount ? fmtInt(pr.holdingsCount) : "–"]);
  }
  return `<h2>${t("stats")}</h2>
    <dl class="stats">${stats.map(([k, x]) => `<div class="stat"><dt>${k}</dt><dd class="num">${x}</dd></div>`).join("")}</dl>`;
}

function holdLogo(h, lmap) {
  const r = h[0] && lmap.get(h[0]);
  return r ? logo("stocks", r) : `<span class="logo mono" data-t="${esc((h[0] || h[1] || "?").replace(/[^A-Z0-9]/gi, "").slice(0, 1))}" aria-hidden="true"></span>`;
}

function holdRow(h, i, maxW, lmap) {
  const sym = h[0] && h[0] !== "n/a" ? h[0] : "";
  return `<tr${sym && lmap.has(sym) ? ` data-h="#/s/${esc(sym)}"` : ""}>
    <td class="muted num">${i + 1}</td>
    <td><span class="id">${holdLogo(h, lmap)}<span><b>${esc(sym)}</b><span class="sub">${esc(titleCase(h[1]))}</span></span></span></td>
    <td class="w"><span class="wbar"><span style="width:${((h[2] || 0) / maxW) * 100}%"></span></span><span class="num">${fmtPct(h[2], false)}</span></td>
  </tr>`;
}

function holdingsHtml(pr, lmap) {
  if (!pr || !pr.holdings?.length) return "";
  const top = pr.holdings.slice(0, 25);
  const maxW = Math.max(...top.map((h) => h[2] || 0)) || 1;
  const sectors = (pr.sectors || []).filter((s) => s[1]).sort((a, b) => b[1] - a[1]);
  const topShare = pr.holdings.slice(0, 10).reduce((s, h) => s + (h[2] || 0), 0);
  return `
    <section class="block">
      <div class="block-head"><h2>${t("topHold")}</h2><small class="muted">${t("top10", { p: fmtPct(topShare, false) })}</small></div>
      <table class="hold"><thead><tr><th>${t("h.num")}</th><th>${t("h.holding")}</th><th>${t("h.weight")}</th></tr></thead><tbody>
        ${top.map((h, i) => holdRow(h, i, maxW, lmap)).join("")}
      </tbody></table>
      ${pr.holdings.length > 25 ? `<button class="more" id="allhold">${t("showAll", { n: fmtInt(pr.holdings.length) })}</button>` : ""}
    </section>
    ${sectors.length ? `<section class="block"><h2>${t("sectors")}</h2><div class="sectors">${sectors.map((s) => `
      <div class="sector"><span>${esc(term(String(s[0]).toUpperCase()) !== String(s[0]).toUpperCase() ? term(String(s[0]).toUpperCase()) : titleCase(s[0]))}</span><span class="wbar"><span style="width:${(s[1] / sectors[0][1]) * 100}%"></span></span><b class="num">${fmtPct(s[1], false)}</b></div>`).join("")}
    </div></section>` : ""}
    <p class="note">${t("holdNote", { d: fmtDate(pr.fetched) })}</p>`;
}

const source = (k) => (k ? t("src." + k) : "");

async function renderDetail(kind, id) {
  const path = { s: `t/${encodeURIComponent(id.toUpperCase())}`, c: `x/${encodeURIComponent(id)}`, m: `m/${encodeURIComponent(id)}` }[kind];
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  loadIndex().catch(() => null);
  let d;
  try { d = await getJSON(`data/${path}.json`); } catch {
    setTab(null);
    app.innerHTML = `<section class="hero"><div><h1>${esc(t("notFound", { x: id }))}</h1><p class="muted">${t("tryOther")}</p></div></section>`;
    return;
  }
  const commodityFund = d.type === "etf" && (await loadList("commodities")).some((r) => r.s === d.symbol && !r.spot);
  setTab(d.type === "crypto" ? "crypto" : d.type === "spot" || commodityFund ? "commodities" : d.type === "etf" ? "etfs" : "stocks");
  const cls_ = kind === "c" ? "crypto" : kind === "m" || commodityFund ? "commodities" : d.type === "etf" ? "etfs" : "stocks";
  const listRow = (await loadList(cls_)).find((r) => (kind === "s" ? r.s === d.symbol : r.id === id));
  const mark = logo(cls_, listRow || { s: d.symbol, n: d.name, spot: kind === "m" ? 1 : 0 });
  const lmap = new Map(d.profile ? (await loadList("stocks")).map((r) => [r.s, r]) : []);
  const key = kind === "s" ? `s:${d.symbol}` : `${kind}:${id}`;
  const watching = getWatch().includes(key);
  const unit = d.unit ? ` <small class="muted">${esc(term(d.unit))}</small>` : "";
  document.title = `${d.symbol} $${fmtPrice(d.last)} · ${d.name} · Open Ticker`;
  let range = 366;
  const typeLabel = d.type === "etf" && commodityFund ? t("type.fund") : d.type ? t("type." + d.type) : "";

  app.innerHTML = `
    <div class="cols">
      <div>
        <section class="card quote-card">
          <div class="quote-top">
            <div class="title-id">${mark}<div>
              <p class="eyebrow">${esc(d.symbol)} · ${esc(typeLabel)}${d.exchange && d.type !== "crypto" && d.type !== "spot" ? ` · ${esc(d.exchange)}` : ""}</p>
              <h1>${esc(d.type === "etf" ? titleCase(d.name).replace(/\bEtf\b/g, "ETF") : d.type === "spot" ? term(d.name) : d.name)}</h1>
            </div></div>
            <button class="watch" aria-pressed="${watching}">${watching ? t("watching") : t("watch")}</button>
          </div>
          <div class="big num" id="big">$${fmtPrice(d.last)}${unit}</div>
          <div class="delta num" id="delta"></div>
          <div class="chart" id="chart"></div>
          <div class="ranges" role="group" aria-label="Chart range">
            ${RANGES.map(([k, v]) => `<button data-r="${k}" aria-pressed="${v === range}">${t("r." + k)}</button>`).join("")}
          </div>
        </section>
        <section class="block" id="stats">${statsHtml(d)}</section>
        ${holdingsHtml(d.profile, lmap)}
        ${d.type === "etf" && !d.profile ? `<p class="note">${t("noHold")}</p>` : ""}
        <p class="note">${d.prices.length ? `${source(d.priceSource)} ${t("lastPoint", { d: fmtDate(d.asOf) })}` : t("noPrices")}</p>
      </div>
      <aside class="side">
        <section class="card summary">
          <div class="row"><span class="muted">${t("lastPrice")}</span><b class="num">$${fmtPrice(d.last)}</b></div>
          <div class="row"><span class="muted">${d.type === "crypto" ? t("change24") : t("dayChange")}</span>${chg(d.changePct)}</div>
          <div class="row"><span class="muted">${t("range52")}</span><b class="num">$${fmtPrice(d.low52)} – $${fmtPrice(d.high52)}</b></div>
          ${d.high52 && d.low52 && d.last ? `<div class="range52"><span style="left:${Math.min(100, Math.max(0, ((d.last - d.low52) / (d.high52 - d.low52 || 1)) * 100))}%"></span></div>` : ""}
        </section>
      </aside>
    </div>`;

  const chartEl = document.getElementById("chart"), big = document.getElementById("big"), delta = document.getElementById("delta");
  const label = () => t("past." + range);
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
      if (p) { big.innerHTML = `$${fmtPrice(p[1])}${unit}`; showDelta(p, first, fmtDate(p[0])); }
      else { big.innerHTML = `$${fmtPrice(d.last)}${unit}`; showDelta(pts[pts.length - 1], first, label()); }
    });
  };
  draw();
  app.querySelectorAll(".ranges button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll(".ranges button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    range = Object.fromEntries(RANGES)[b.dataset.r];
    draw();
  }));
  const btn = app.querySelector(".watch");
  btn.addEventListener("click", () => {
    const on = toggleWatch(key);
    btn.setAttribute("aria-pressed", on);
    btn.textContent = on ? t("watching") : t("watch");
  });
  app.querySelectorAll(".hold tr[data-h]").forEach((tr) => tr.addEventListener("click", () => { location.hash = tr.dataset.h; }));
  document.getElementById("allhold")?.addEventListener("click", (e) => {
    const all = d.profile.holdings, maxW = Math.max(...all.map((h) => h[2] || 0)) || 1;
    app.querySelector(".hold tbody").innerHTML = all.map((h, i) => holdRow(h, i, maxW, lmap)).join("");
    e.target.remove();
    app.querySelectorAll(".hold tr[data-h]").forEach((tr) => tr.addEventListener("click", () => { location.hash = tr.dataset.h; }));
  });
  let rt;
  window.onresize = () => { clearTimeout(rt); rt = setTimeout(draw, 120); };
}

// ------------------------------------------------------------ router

function setTab(c) {
  document.querySelectorAll(".tabs a").forEach((a) => a.setAttribute("aria-current", a.dataset.c === c ? "page" : "false"));
}

function route() {
  window.onresize = null;
  delete document.body.dataset.trend;
  const h = location.hash;
  const m = h.match(/^#\/([scm])\/(.+)$/);
  if (m) renderDetail(m[1], decodeURIComponent(m[2]));
  else {
    const c = (h.match(/^#\/(stocks|etfs|crypto|commodities)/) || [])[1] || "stocks";
    renderOverview(c);
  }
  window.scrollTo(0, 0);
}
// ------------------------------------------------------------ settings

function applyStatic() {
  document.documentElement.lang = LANG;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); el.setAttribute("aria-label", t(el.dataset.i18nPh)); });
  document.querySelectorAll("[data-i18n-label]").forEach((el) => { el.setAttribute("aria-label", t(el.dataset.i18nLabel)); el.title = t(el.dataset.i18nLabel); });
  document.querySelectorAll(".seg").forEach((seg) => seg.querySelectorAll("button").forEach((b) =>
    b.setAttribute("aria-pressed", String(PREFS[seg.dataset.pref] === b.dataset.v))));
  if (INDEX) {
    const gen = new Date(INDEX.generated);
    document.getElementById("updated").textContent = t("updated", { d: gen.toLocaleString(LOC, { dateStyle: "medium", timeStyle: "short" }) });
  }
}

const gear = document.getElementById("gear"), panel = document.getElementById("panel");
const openPanel = (open) => { panel.hidden = !open; gear.setAttribute("aria-expanded", String(open)); };
gear.addEventListener("click", (e) => { e.stopPropagation(); openPanel(panel.hidden); });
document.addEventListener("click", (e) => { if (!panel.hidden && !panel.contains(e.target)) openPanel(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) { openPanel(false); gear.focus(); } });
panel.addEventListener("click", (e) => {
  const b = e.target.closest(".seg button");
  if (!b) return;
  const key = b.parentElement.dataset.pref, v = b.dataset.v;
  if (PREFS[key] === v) return;
  PREFS[key] = v;
  savePrefs(PREFS);
  if (key === "theme") applyTheme();
  if (key === "lang") { LANG = v; LOC = LOCALES[v]; }
  applyStatic();
  if (key === "lang") { const y = window.scrollY; route(); window.scrollTo(0, y); }
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

applyStatic();
window.addEventListener("hashchange", route);
route();
