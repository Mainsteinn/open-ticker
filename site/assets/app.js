"use strict";
// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker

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
  const early = EARLY[url];
  delete EARLY[url];  // a response body can be read once
  const r = (early && await early) || await fetch(url, { cache: "no-cache" });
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

const FULL_LISTS = new Set();
// List rows carry their sparkline as "kq": distances from the current price in hundredths of a percent.
function unpackRows(rows) {
  for (const r of rows || []) if (r.kq) { r.k = r.kq.map((b) => (b == null ? null : r.p * (1 + b / 1e4))); delete r.kq; }
  return rows;
}

async function loadList(name) {
  if (!LISTS[name]) LISTS[name] = getJSON(`data/list/${name}.json`).then((d) => unpackRows(d.rows)).catch(() => []);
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
// The Overview tab's logos arrive together in data/logos.json (see market.js).
let LOGO_PACK = {};

function logo(c, r) {
  if (r.g === "Index") return `<span class="logo el idx" aria-hidden="true">${esc({ NDX: "100", SPX: "500", DJI: "DJ" }[r.s] || r.s)}</span>`;
  if (c === "commodities" || r.spot) return commodityMark(`${r.u || ""} ${r.n || ""}`);
  const mono = esc((r.s || "?").replace(/[^A-Z0-9]/gi, "").slice(0, 1) || "?");
  if (!r.l) return `<span class="logo mono" data-t="${mono}" aria-hidden="true"></span>`;
  const path = c === "crypto" ? `logos/c/${r.l}` : `logos/s/${r.l}.webp`, src = LOGO_PACK[path] || path;
  return `<span class="logo img" data-t="${mono}" aria-hidden="true"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`;
}

// A logo that fails to load falls back to the letter badge (no inline handlers, for the CSP).
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img.tagName === "IMG" && img.parentNode?.classList?.contains("logo")) { img.parentNode.className = "logo mono"; img.remove(); }
}, true);

const hrefOf = (cls, r) => cls === "crypto" ? `#/c/${r.id}` : r.spot ? `#/m/${r.id}` : `#/s/${r.s}`;
const keyOf = (cls, r) => cls === "crypto" ? `c:${r.id}` : r.spot ? `m:${r.id}` : `s:${r.s}`;

// ------------------------------------------------------------ watchlist

function getWatch() {
  let list;
  try { list = JSON.parse(localStorage.getItem(WATCH_KEY)) || []; } catch { list = []; }
  const old = { "m:NASDAQ100": "s:QQQ", "m:SP500": "s:SPY", "m:DJIA": "s:DIA" }; // index levels became index funds
  // Older lists held bare tickers.
  return [...new Set(list.map((k) => (k.includes(":") ? old[k] || k : `s:${k}`)))];
}
function toggleWatch(key) {
  const list = getWatch();
  const i = list.indexOf(key);
  if (i >= 0) list.splice(i, 1); else list.push(key);
  localStorage.setItem(WATCH_KEY, JSON.stringify(list));
  return i < 0;
}

// Watchlist groups: { names: ["Tech", ...], of: { "s:AAPL": "Tech" } }. Order lives in the list itself.
const WATCH_GROUPS = "openticker.watchgroups";
function getGroups() {
  let g;
  try { g = JSON.parse(localStorage.getItem(WATCH_GROUPS)) || {}; } catch { g = {}; }
  const names = Array.isArray(g.names) ? g.names.filter((n) => typeof n === "string").slice(0, 30) : [];
  const of = {};
  for (const [k, v] of Object.entries(g.of || {})) if (names.includes(v)) of[k] = v;
  return { names, of };
}
function setGroups(g) { try { localStorage.setItem(WATCH_GROUPS, JSON.stringify(g)); } catch { /* private mode */ } }
function setWatch(list) { try { localStorage.setItem(WATCH_KEY, JSON.stringify(list)); } catch { /* private mode */ } }

// Side-card list: grouped when the visitor made groups, in the saved order.
function watchHtml(items, emptyText) {
  const g = getGroups();
  if (!items.length || !g.names.length) return rowsHtml(items, emptyText);
  const by = (name) => items.filter(([c, r]) => (g.of[keyOf(c, r)] || "") === name);
  return ["", ...g.names].map((n) => { const rows = by(n); return rows.length ? `${n ? `<h3 class="wl-g">${esc(n)}</h3>` : ""}${rowsHtml(rows, "")}` : ""; }).join("");
}

async function watchRows() {
  const keys = getWatch();
  if (!keys.length) return [];
  const all = await Promise.all([...Object.keys(CLASSES), "indices"].map(async (c) => (await loadList(c)).map((r) => [keyOf(c, r), c, r])));
  const map = new Map(all.flat().map(([k, c, r]) => [k, [c, r]]));
  return keys.map((k) => map.get(k)).filter(Boolean);
}

// The whole watchlist as a CSV file, made in the browser. Text cells that a spreadsheet
// could read as a formula get a leading apostrophe.
async function exportWatchCsv() {
  const idx = await getJSON("data/index.json").catch(() => null);
  const cell = (v) => {
    if (v == null) return "";
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["Symbol", "Name", "Type", "Price", "Change %", "Currency", "As of", "Link"];
  const lines = (await watchRows()).map(([c, r]) => {
    const href = location.origin + "/" + (c === "crypto" ? `c/${r.id}` : r.spot ? `m/${r.id}` : `s/${r.s}`);
    return [r.s, r.n, c === "indices" ? "etfs" : c, r.p != null ? +r.p.toFixed(6) : null,
      r.c != null ? +(r.c * 100).toFixed(4) : null, "USD", c === "crypto" ? "" : idx?.asOf || "", href].map(cell).join(",");
  });
  const blob = new Blob(["\ufeff" + [head.join(","), ...lines].join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `open-ticker-watchlist-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ------------------------------------------------------------ search

let sugItems = [], sugIndex = -1;

async function search(term) {
  term = term.trim().toUpperCase();
  if (!term) return [];
  const results = [], seen = new Set();
  for (const c of [...Object.keys(CLASSES), "indices"]) {
    for (const r of await loadList(c)) {
      if (seen.has(keyOf(c, r))) continue;
      seen.add(keyOf(c, r));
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
    `<li role="option" data-h="${esc(hrefOf(c, r))}" aria-selected="${i === sugIndex}">${logo(c, r)}<b>${esc(r.s)}</b><span>${esc(c === "commodities" || c === "indices" ? term(r.n) : r.n)}</span><em>${CLASSES[c] ? CLASSES[c].label : t("type.index")}</em></li>`).join("");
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

// Similar companies: the stock's Select Sector SPDR fund and its largest other holdings.
let PEERS = null;
async function showPeers(sym) {
  PEERS = PEERS || getJSON("data/peers.json").catch(() => ({}));
  const entry = (await PEERS)[sym], box = document.getElementById("peers");
  if (!entry || !box) return;
  const [etf, list] = entry, rows = new Map((await loadList("stocks")).map((r) => [r.s, r]));
  const items = list.map((s) => rows.get(s)).filter(Boolean).slice(0, 6).map((r) => ["stocks", r]);
  if (!items.length || !document.body.contains(box)) return;
  box.innerHTML = `<div class="block-head"><h2>${t("peers")}</h2><a class="muted" href="#/s/${encodeURIComponent(etf)}">${esc(t("sec." + etf))}</a></div>${rowsHtml(items, "")}`;
  box.hidden = false;
}

// ------------------------------------------------------------ overview pages

const PAGE = 50;

async function renderOverview(c) {
  const meta = CLASSES[c];
  setTab(c);
  document.title = `${meta.label} · Open Ticker`;
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  // Large lists open with their most traded rows; the page redraws once the full list is in.
  const full = loadList(c);
  let rows = null;
  if ((c === "stocks" || c === "etfs") && !FULL_LISTS.has(c)) {
    rows = await getJSON(`data/list/${c}.head.json`).then((d) => unpackRows(d.rows)).catch(() => null);
    if (rows) full.then(() => {
      FULL_LISTS.add(c);
      if (location.hash.split("?")[0] === `#/${c}`) { const y = window.scrollY; renderOverview(c); window.scrollTo(0, y); }
    });
  }
  const idx = await loadIndex().catch(() => null);
  if (!rows) { rows = await full; FULL_LISTS.add(c); }
  if (c === "commodities" && hasSource("metals")) rows = [...await liveMetals(), ...rows];
  if (!rows.length) {
    app.innerHTML = `<section class="hero"><h1>${meta.label}</h1><p class="muted">${t("notBuilt")}</p></section>`;
    return;
  }
  const priced = rows.filter((r) => r.p != null && r.c != null);
  const ups = priced.filter((r) => r.c > 0).length, downs = priced.filter((r) => r.c < 0).length;
  const dv = (r) => r.m || (r.p || 0) * (r.v || 0);
  const liquid = c === "stocks" || c === "etfs" ? priced.filter((r) => r.p >= 2 && (r.p * (r.v || 0)) >= 5e6) : priced;
  const per = { ultrawide: 6, desktop: 4, tablet: 4, fold: 4, phone: 4 }[DEVICE] || 4;
  const gainers = liquid.filter((r) => r.c > 0).sort((a, b) => b.c - a.c).slice(0, per);
  const losers = liquid.filter((r) => r.c < 0).sort((a, b) => a.c - b.c).slice(0, per);
  const watch = (await watchRows()).filter(([wc]) => wc === c || (c === "stocks" && wc === "indices"));
  const asOf = idx?.asOf ? fmtDate(idx.asOf) : "";
  const share = priced.length ? Math.round((ups / priced.length) * 100) : 0;

  const funds = c === "commodities" ? rows.filter((r) => !r.spot) : rows;
  const groups = c === "commodities" ? [...new Set(funds.map((r) => r.g))] : null;
  const eyebrow = asOf && c !== "crypto" ? t("closeOf", { d: asOf }) : "";
  let hero;
  if (c === "stocks") {
    const ix = await loadList("indices");
    hero = `<section class="hero hero-q">${heroHead(t("h.indices"), eyebrow)}
      ${ix.length ? qcards("indices", ix) : `<p class="muted">${t("notBuilt")}</p>`}</section>`;
  } else if (c === "commodities") {
    const spot = rows.filter((r) => r.spot);
    hero = `<section class="hero hero-q">${heroHead(t("h.spot"), eyebrow)}
      ${spot.length ? qcards(c, spot) : `<p class="muted">${t("notBuilt")}</p>`}</section>`;
  } else if (c === "crypto") {
    const mk = await getJSON("data/crypto_market.json").catch(() => null);
    hero = cryptoHero(mk, eyebrow, rows.length) + CG_ATTR;
  } else if (c === "etfs") {
    hero = "";
  } else {
    hero = `
    <section class="hero">
      <div>
        <p class="eyebrow">${eyebrow}</p>
        <h1>${t("upDown", { u: fmtInt(ups), d: fmtInt(downs) })}</h1>
        <p class="muted">${t("heroText", { n: fmtInt(rows.length), noun: meta.noun })}${c === "etfs" ? t("heroEtf") : ""}</p>
      </div>
      <div class="breadth" title="${t("breadthTitle", { p: share })}">
        <div class="bar"><span style="width:${share}%"></span></div>
        <small><span class="up">${t("advancing", { p: share })}</span><span class="down">${t("declining", { p: 100 - share })}</span></small>
      </div>
    </section>`;
  }
  app.innerHTML = `${hero}
    <div class="cols">
      <div>
        ${groups ? groups.map((g) => `<section class="block"><h2>${esc(term(g))}</h2>${tiles(c, funds.filter((r) => r.g === g))}</section>`).join("") : `
        <section class="block"><h2>${t("gainers")}</h2>${tiles(c, gainers)}</section>
        <section class="block"><h2>${t("losers")}</h2>${tiles(c, losers)}</section>`}
        <section class="block">
          <div class="block-head lf-head"><h2>${t("list." + c)} <span class="count num" id="count"></span></h2>
            <div class="lf-tools"><input id="filter" type="search" placeholder="${t("lf.search")}" aria-label="${t("lf.search")}">
            <button type="button" class="lf-btn" id="lf-toggle" aria-expanded="false" aria-controls="lf">${t("lf.filters")} <span class="lf-badge" hidden></span></button></div></div>
          <div class="lf" id="lf" hidden></div>
          <div id="table"></div>
        </section>
      </div>
      <aside class="side">
        <section class="card"><div class="card-head"><h2>${t("watchlist")}</h2><span class="card-acts">${getWatch().length ? `<a class="csv-btn" href="#/watchlist">${t("wl.edit")}</a><button type="button" class="csv-btn" id="watch-csv" title="${t("csv.title")}">CSV</button>` : ""}</span></div>${watchHtml(watch, t("watchEmpty"))}</section>
      </aside>
    </div>`;

  app.querySelectorAll("[data-mini]").forEach(drawMini);
  app.querySelector("#watch-csv")?.addEventListener("click", exportWatchCsv);
  listView(c, groups ? funds : rows, dv);
}

// ------------------------------------------------------------ filterable list

const ISSUERS = { BLK: "iShares", STT: "SPDR", IVZ: "Invesco", SCHW: "Schwab", JPM: "JPMorgan", BEN: "Franklin", WT: "WisdomTree",
  GS: "Goldman Sachs", MS: "Morgan Stanley", PFG: "Principal", MFC: "John Hancock", AMP: "Columbia", VRTS: "Virtus", VCTR: "VictoryShares",
  FHI: "Federated Hermes", TROW: "T. Rowe Price", SII: "Sprott", CNS: "Cohen & Steers" };
const LFILT = {};
const LSORT = {};
const ch30 = (r) => (r.k && r.k.length > 1 && r.k[0] ? r.k[r.k.length - 1] / r.k[0] - 1 : null);
const trend30 = (r) => { const k = r.k || []; if (k.length < 10) return null; const m = k.reduce((s, v) => s + v, 0) / k.length; return k[k.length - 1] >= m ? 1 : -1; };
const SIZE_STEPS = [0, 1e6, 1e7, 1e8, 1e9, 1e10];

function lfDefaults() { return { q: "", pmin: "", pmax: "", dmin: "", dmax: "", mmin: "", mmax: "", size: 0, issuer: "", trend: "", watch: false, preset: "all" }; }

function listView(c, rows, dv) {
  const F = LFILT[c] = LFILT[c] || lfDefaults();
  const S = LSORT[c] = LSORT[c] || { key: c === "crypto" ? "m" : "dv", dir: -1 };
  let shown = PAGE;
  const sizeKey = c === "crypto" ? "m" : "dv";
  const sizeOf = (r) => (c === "crypto" ? r.m : dv(r));
  const issuers = c === "etfs" ? [...new Set(rows.map((r) => r.l).filter((l) => ISSUERS[l]))].sort((x, y) => ISSUERS[x].localeCompare(ISSUERS[y])) : [];
  const groups = c === "commodities" ? [...new Set(rows.map((r) => r.g).filter(Boolean))] : [];
  const cols = [["s", t("col.name")], ["p", t("col.price")], ["c", t("col.day")], ["k30", t("col.30d")], [sizeKey, c === "crypto" ? t("col.mcap") : t("col.dvol")]];
  const table = document.getElementById("table"), box = document.getElementById("lf"), toggle = document.getElementById("lf-toggle");
  const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
  const PRESETS = ["all", "gainers", "losers", "big", "active", "trendUp", "trendDown"];
  const presetOk = (r) => {
    switch (F.preset) {
      case "gainers": return r.c > 0;
      case "losers": return r.c < 0;
      case "big": return r.c != null && Math.abs(r.c) >= 0.05;
      case "active": return (sizeOf(r) || 0) >= (c === "crypto" ? 1e9 : 1e8);
      case "trendUp": return trend30(r) === 1 && (ch30(r) ?? 0) > 0;
      case "trendDown": return trend30(r) === -1 && (ch30(r) ?? 0) < 0;
      default: return true;
    }
  };
  const activeCount = () => ["pmin", "pmax", "dmin", "dmax", "mmin", "mmax", "issuer", "trend"].filter((k) => F[k] !== "").length + (F.size ? 1 : 0) + (F.watch ? 1 : 0) + (F.preset !== "all" ? 1 : 0);
  const match = (r) => {
    const q = F.q.trim().toUpperCase();
    if (q && !(r.s.includes(q) || (r.n || "").toUpperCase().includes(q))) return false;
    const rng = (v, lo, hi, k = 1) => { lo = num(lo); hi = num(hi); if (lo == null && hi == null) return true; if (v == null) return false; return (lo == null || v >= lo / k) && (hi == null || v <= hi / k); };
    if (!rng(r.p, F.pmin, F.pmax)) return false;
    if (!rng(r.c, F.dmin, F.dmax, 100)) return false;
    if (!rng(ch30(r), F.mmin, F.mmax, 100)) return false;
    if (F.size && (sizeOf(r) || 0) < SIZE_STEPS[F.size]) return false;
    if (F.issuer && (c === "etfs" ? r.l !== F.issuer : r.g !== F.issuer)) return false;
    if (F.trend && trend30(r) !== (F.trend === "up" ? 1 : -1)) return false;
    if (F.watch && !getWatch().includes(keyOf(c, r))) return false;
    return presetOk(r);
  };
  const field = (label, a, b, unit) => `<label class="lf-f"><span>${label}</span><span class="lf-rng">
      <input type="number" inputmode="decimal" step="any" data-f="${a}" value="${esc(F[a])}" placeholder="${t("lf.min")}" aria-label="${label} ${t("lf.min")}">
      <em>–</em><input type="number" inputmode="decimal" step="any" data-f="${b}" value="${esc(F[b])}" placeholder="${t("lf.max")}" aria-label="${label} ${t("lf.max")}">${unit ? `<i>${unit}</i>` : ""}</span></label>`;
  const renderBox = () => {
    box.innerHTML = `
      <div class="lf-presets" role="group" aria-label="${t("lf.presets")}">${PRESETS.map((k) => `<button type="button" data-preset="${k}" aria-pressed="${F.preset === k}">${t("lf.p." + k)}</button>`).join("")}</div>
      <div class="lf-grid">
        ${field(t("col.price"), "pmin", "pmax", "$")}
        ${field(t("lf.day"), "dmin", "dmax", "%")}
        ${field(t("lf.month"), "mmin", "mmax", "%")}
        <label class="lf-f"><span>${c === "crypto" ? t("lf.minCap") : t("lf.minVol")}</span><select data-f="size">${SIZE_STEPS.map((v, i) => `<option value="${i}" ${+F.size === i ? "selected" : ""}>${i ? "≥ $" + fmtBig(v) : t("lf.any")}</option>`).join("")}</select></label>
        ${issuers.length ? `<label class="lf-f"><span>${t("lf.issuer")}</span><select data-f="issuer"><option value="">${t("lf.any")}</option>${issuers.map((l) => `<option value="${l}" ${F.issuer === l ? "selected" : ""}>${esc(ISSUERS[l])}</option>`).join("")}</select></label>` : ""}
        ${groups.length ? `<label class="lf-f"><span>${t("lf.group")}</span><select data-f="issuer"><option value="">${t("lf.any")}</option>${groups.map((g) => `<option value="${esc(g)}" ${F.issuer === g ? "selected" : ""}>${esc(term(g))}</option>`).join("")}</select></label>` : ""}
        <label class="lf-f"><span>${t("lf.trend")}</span><select data-f="trend"><option value="">${t("lf.any")}</option><option value="up" ${F.trend === "up" ? "selected" : ""}>${t("lf.above")}</option><option value="down" ${F.trend === "down" ? "selected" : ""}>${t("lf.below")}</option></select></label>
        <label class="lf-f lf-chk"><input type="checkbox" data-f="watch" ${F.watch ? "checked" : ""}> ${t("lf.watch")}</label>
      </div>
      <div class="lf-foot"><span class="muted" id="lf-res"></span><button type="button" class="more st-btn" id="lf-reset">${t("lf.reset")}</button></div>`;
  };
  const draw = () => {
    let list = rows.filter(match);
    const val = (r) => (S.key === "dv" ? dv(r) : S.key === "k30" ? ch30(r) : r[S.key]);
    list.sort((x, y) => {
      const a1 = val(x), b1 = val(y);
      if (a1 == null) return 1;
      if (b1 == null) return -1;
      return (typeof a1 === "string" ? a1.localeCompare(b1) : a1 - b1) * S.dir;
    });
    const n = activeCount(), badge = toggle.querySelector(".lf-badge");
    badge.hidden = !n; badge.textContent = n;
    document.getElementById("count").textContent = list.length === rows.length ? fmtInt(rows.length) : `${fmtInt(list.length)} / ${fmtInt(rows.length)}`;
    const res = document.getElementById("lf-res");
    if (res) res.textContent = t("lf.results", { n: fmtInt(list.length) });
    table.innerHTML = list.length ? `<div class="scroll"><table>
      <thead><tr>${cols.map(([k, l]) => `<th data-k="${k}" class="${k === S.key ? "sorted" : ""}${k === "k30" ? " c30" : ""}">${l}${k === S.key ? (S.dir > 0 ? " ↑" : " ↓") : ""}</th>`).join("")}<th class="spark-cell" aria-label="${t("col.30d")}"></th></tr></thead>
      <tbody>${list.slice(0, shown).map((r) => `<tr data-h="${hrefOf(c, r)}">
        <td><span class="id">${logo(c, r)}<span><b>${esc(r.s)}</b><span class="sub">${esc(c === "commodities" ? term(r.n) : r.n)}</span></span></span></td>
        <td class="num">$${fmtPrice(r.p)}</td>
        <td class="num">${chg(r.c)}</td>
        <td class="num c30">${chg(ch30(r))}</td>
        <td class="num">${fmtBig(sizeOf(r))}</td>
        <td class="spark-cell">${sparkline(r.k, 72, 24)}</td></tr>`).join("")}</tbody></table></div>
      ${list.length > shown ? `<button class="more">${t("more", { n: fmtInt(list.length - shown) })}</button>` : ""}`
      : `<p class="empty">${t("lf.none")}</p>`;
    table.querySelectorAll("th[data-k]").forEach((th) => th.addEventListener("click", () => {
      if (S.key === th.dataset.k) S.dir = -S.dir; else { S.key = th.dataset.k; S.dir = th.dataset.k === "s" ? 1 : -1; }
      draw();
    }));
    table.querySelectorAll("tr[data-h]").forEach((tr) => tr.addEventListener("click", () => { location.hash = tr.dataset.h; }));
    table.querySelector(".more")?.addEventListener("click", () => { shown += PAGE * 2; draw(); });
  };
  const open = (on) => { box.hidden = !on; toggle.setAttribute("aria-expanded", String(on)); if (on && !box.innerHTML) { renderBox(); draw(); } };
  toggle.addEventListener("click", () => open(box.hidden));
  box.addEventListener("input", (e) => {
    const k = e.target.dataset.f; if (!k) return;
    F[k] = e.target.type === "checkbox" ? e.target.checked : k === "size" ? +e.target.value : e.target.value;
    shown = PAGE; draw();
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.preset) { F.preset = b.dataset.preset; box.querySelectorAll("[data-preset]").forEach((o) => o.setAttribute("aria-pressed", String(o === b))); }
    else if (b.id === "lf-reset") { Object.assign(F, lfDefaults()); document.getElementById("filter").value = ""; renderBox(); }
    else return;
    shown = PAGE; draw();
  });
  const fi = document.getElementById("filter");
  fi.value = F.q;
  fi.addEventListener("input", () => { F.q = fi.value; shown = PAGE; draw(); });
  if (activeCount()) open(true);
  draw();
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
const fmtWhen = (v) => (typeof v === "number"
  ? new Date(v).toLocaleString(LOC, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
  : fmtDate(v));

// Candles: bars are [label, open, high, low, close].
// Candles [time, open, high, low, close, volume?] with a price scale on the right, the last
// close marked, and volume along the bottom. When there are more candles than fit (under
// 4 px each), neighbours are merged into one candle so each stays readable.
function drawCandles(el, raw, onScrub) {
  const ok = raw.filter((b) => [b[1], b[2], b[3], b[4]].every((v) => v != null && isFinite(v) && v > 0));
  if (ok.length < 2) { el.innerHTML = `<p class="empty">${t("noHistory")}</p>`; return; }
  const W = el.clientWidth || 800, H = el.clientHeight || 320, axis = 58, plotW = W - axis;
  const per = Math.max(1, Math.ceil((ok.length * 4) / plotW));
  const bars = [];
  for (let i = ok.length % per ? -(per - (ok.length % per)) : 0; i < ok.length; i += per) {
    const g = ok.slice(Math.max(0, i), i + per);
    bars.push([g[0][0], g[0][1], Math.max(...g.map((x) => x[2])), Math.min(...g.map((x) => x[3])), g[g.length - 1][4],
      g.some((x) => x[5] != null) ? g.reduce((sum, x) => sum + (x[5] || 0), 0) : null]);
  }
  const hasVol = bars.some((b) => b[5] > 0), volH = hasVol ? Math.round(H * 0.16) : 0, top = 10, bottom = H - volH - 18;
  let lo = Math.min(...bars.map((b) => b[3])), hi = Math.max(...bars.map((b) => b[2]));
  const padP = (hi - lo) * 0.06 || hi * 0.01 || 1; lo -= padP; hi += padP;
  const step = plotW / bars.length, bw = Math.max(1, Math.min(14, step * 0.7));
  const x = (i) => step * i + step / 2, y = (v) => top + (1 - (v - lo) / (hi - lo)) * (bottom - top);
  const vmax = Math.max(1, ...bars.map((b) => b[5] || 0));
  // Round price levels for the scale.
  const raw10 = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw10)), unit = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw10) || raw10;
  const ticks = [];
  for (let v = Math.ceil(lo / unit) * unit; v <= hi; v += unit) ticks.push(v);
  const last = bars[bars.length - 1], lastUp = last[4] >= last[1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${t("chart")}">
    ${ticks.map((v) => `<line class="c-grid" x1="0" x2="${plotW}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>${Math.abs(y(v) - y(last[4])) < 16 ? "" : `<text class="c-tick" x="${W - 4}" y="${(y(v) + 4).toFixed(1)}">${fmtPrice(v)}</text>`}`).join("")}
    ${hasVol ? bars.map((b, i) => b[5] ? `<rect class="c-vol ${b[4] >= b[1] ? "up" : "down"}" x="${(x(i) - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${(H - (b[5] / vmax) * volH).toFixed(1)}" height="${((b[5] / vmax) * volH).toFixed(1)}"/>` : "").join("") : ""}
    ${bars.map((b, i) => { const up = b[4] >= b[1], tp = y(Math.max(b[1], b[4])), h = Math.max(1, Math.abs(y(b[1]) - y(b[4])));
      return `<g class="cdl ${up ? "up" : "down"}"><line x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${y(b[2]).toFixed(1)}" y2="${y(b[3]).toFixed(1)}"/><rect x="${(x(i) - bw / 2).toFixed(1)}" y="${tp.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}"/></g>`; }).join("")}
    <line class="c-last ${lastUp ? "up" : "down"}" x1="0" x2="${plotW}" y1="${y(last[4]).toFixed(1)}" y2="${y(last[4]).toFixed(1)}"/>
    <rect class="c-tag ${lastUp ? "up" : "down"}" x="${plotW + 2}" y="${(y(last[4]) - 9).toFixed(1)}" width="${axis - 4}" height="18" rx="4"/>
    <text class="c-tagt" x="${W - 4}" y="${(y(last[4]) + 4).toFixed(1)}">${fmtPrice(last[4])}</text>
    <line class="cursor" y1="0" y2="${H}" visibility="hidden"/></svg><div class="when" hidden></div>`;
  const svg = el.querySelector("svg"), cur = svg.querySelector(".cursor"), when = el.querySelector(".when");
  const pts = bars.map((b) => [b[0], b[4]]);
  let lastI = -1;
  const move = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(bars.length - 1, Math.floor(((clientX - rect.left) / rect.width) * W / step)));
    if (i !== lastI) { lastI = i; haptic(4, 35); }
    cur.setAttribute("x1", x(i)); cur.setAttribute("x2", x(i)); cur.setAttribute("visibility", "visible");
    const b = bars[i];
    when.innerHTML = `${esc(fmtWhen(b[0]))} · <span class="muted">O</span> ${fmtPrice(b[1])} <span class="muted">H</span> ${fmtPrice(b[2])} <span class="muted">L</span> ${fmtPrice(b[3])} <span class="muted">C</span> ${fmtPrice(b[4])}`;
    when.hidden = false;
    when.style.left = Math.min(Math.max((x(i) / W) * rect.width - when.offsetWidth / 2, 0), rect.width - when.offsetWidth) + "px";
    onScrub(pts[i], pts[0]);
  };
  const leave = () => { cur.setAttribute("visibility", "hidden"); when.hidden = true; onScrub(null, pts[0]); };
  svg.addEventListener("pointermove", (e) => move(e.clientX));
  svg.addEventListener("pointerdown", (e) => move(e.clientX));
  svg.addEventListener("pointerleave", leave);
  svg.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") leave(); });
}

// Daily rows [date, close, volume, open, high, low] -> candles, weekly when asked.
function dailyBars(rows, weekly) {
  const bars = rows.map((p) => (p.length >= 6 && p[3] != null && p[4] != null && p[5] != null ? [p[0], p[3], p[4], p[5], p[1], p[2]] : null));
  // Older days may lack open/high/low; show candles for the stretch that has them.
  const ok = bars.filter(Boolean);
  if (ok.length < (weekly ? 20 : 10)) return null;
  if (!weekly) return ok;
  const out = [];
  for (const b of ok) {
    const dt = new Date(b[0] + "T12:00:00Z"), monday = new Date(dt - ((dt.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
    const last = out[out.length - 1];
    if (last && last.wk === monday) { last[2] = Math.max(last[2], b[2]); last[3] = Math.min(last[3], b[3]); last[4] = b[4]; last[5] = (last[5] || 0) + (b[5] || 0); }
    else { const nb = [monday, b[1], b[2], b[3], b[4], b[5]]; nb.wk = monday; out.push(nb); }
  }
  return out;
}
function weeklyLine(rows) {
  const out = [];
  for (const p of rows) {
    const dt = new Date(p[0] + "T12:00:00Z"), monday = new Date(dt - ((dt.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
    if (out.length && out[out.length - 1].wk === monday) out[out.length - 1][1] = p[1];
    else { const n = [monday, p[1]]; n.wk = monday; out.push(n); }
  }
  return out;
}
// Intraday bars [ms, o, h, l, c] merged into larger ones; US bars are grouped per session.
function mergeBars(bars, minutes, session) {
  const out = [];
  let key = null;
  for (const b of bars) {
    let k;
    if (session) {
      const day = new Date(b[0]).toISOString().slice(0, 10);
      const first = out.dayStart && out.dayStart[0] === day ? out.dayStart[1] : (out.dayStart = [day, b[0]])[1];
      k = day + ":" + Math.floor((b[0] - first) / (minutes * 60000));
    } else k = b[0] - (b[0] % (minutes * 60000));
    if (k === key) { const l = out[out.length - 1]; l[2] = Math.max(l[2], b[2]); l[3] = Math.min(l[3], b[3]); l[4] = b[4]; if (b[5] != null) l[5] = (l[5] || 0) + b[5]; }
    else { out.push([b[0], b[1], b[2], b[3], b[4], b[5] ?? null]); key = k; }
  }
  return out;
}
let INTRA = null;
const loadIntraIndex = async () => (INTRA = INTRA || await getJSON("data/i/index.json").catch(() => ({})));
const CHART_KEY = "openticker.chart";
const chartPref = () => { try { return JSON.parse(localStorage.getItem(CHART_KEY)) || {}; } catch { return {}; } };

function drawChart(el, pts, onScrub, overlays = []) {
  if (pts.length < 2) { el.innerHTML = `<p class="empty">${t("noHistory")}</p>`; return; }
  const W = el.clientWidth || 800, H = el.clientHeight || 320, pad = 14;
  const vals = pts.map((p) => p[1]);
  const every = vals.concat(...overlays.map((o) => o.vals.filter((v) => v != null)));
  const min = Math.min(...every), max = Math.max(...every), span = max - min || max * 0.01 || 1;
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
      ${overlays.map((o) => `<path class="ov ${o.cls}" d="${o.vals.map((v, i) => v == null ? "" : `${o.vals[i - 1] == null ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}"/>`).join("")}
      <path class="line" d="${line}"/>
      <line class="cursor" y1="0" y2="${H}" visibility="hidden"/>
      <circle class="dot" r="5" visibility="hidden"/>
    </svg>
    <div class="when" hidden></div>`;

  const svg = el.querySelector("svg"), cur = svg.querySelector(".cursor"), dot = svg.querySelector(".dot");
  const when = el.querySelector(".when");
  let lastI = -1;
  const move = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((clientX - rect.left) / rect.width) * (pts.length - 1))));
    if (i !== lastI) { lastI = i; haptic(4, 35); }
    const xx = x(i);
    cur.setAttribute("x1", xx); cur.setAttribute("x2", xx); cur.setAttribute("visibility", "visible");
    dot.setAttribute("cx", xx); dot.setAttribute("cy", y(pts[i][1])); dot.setAttribute("visibility", "visible");
    when.textContent = fmtWhen(pts[i][0]);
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

function statsHtml(d, cur = "$") {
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
    [t("s.hi52"), cur + fmtPrice(d.high52)],
    [t("s.lo52"), cur + fmtPrice(d.low52)],
    [t("s.fromHi"), d.high52 && d.last ? ret((d.last - d.high52) / d.high52) : "–"],
  ];
  if (d.type === "crypto") {
    stats.push([t("s.mcap"), "$" + fmtBig(d.marketCap)], [t("s.rank"), d.rank ? `#${d.rank}` : "–"],
      [t("s.supply"), fmtBig(d.supply)], [t("s.maxSupply"), d.maxSupply ? fmtBig(d.maxSupply) : t("s.none")],
      [t("s.ath"), `$${fmtPrice(d.ath)}`], [t("s.vol24"), last ? "$" + fmtBig(last[2]) : "–"]);
  } else if (d.type !== "spot" && d.type !== "index") {
    stats.push([t("s.vol"), fmtBig(last ? last[2] : null)], [t("s.avgVol"), fmtBig(avgVol)],
      [t("s.dvol"), last ? "$" + fmtBig(last[1] * last[2]) : "–"]);
  }
  const dv = d.dividend || {}, dl = dv.next || dv.last;
  if (dl) {
    const freq = [0, 1, 2, 4, 12, 24, 52].includes(dl.freq) ? t("freq." + dl.freq) : "";
    const cc = dl.cur && dl.cur !== "USD" ? dl.cur + " " : "$";
    stats.push([t("s.dividend"), `${cc}${fmtNum(dl.amount, dl.amount < 0.1 ? 4 : 2)}${freq ? ` <span class="muted">${freq}</span>` : ""}`]);
    if (!(d.profile && d.profile.dividendYield != null) && dl.freq > 0 && d.last && (!dl.cur || dl.cur === "USD"))
      stats.push([t("s.yieldEst"), fmtPct(dl.amount * dl.freq / d.last, false)]);
    stats.push([t(dv.next ? "s.nextEx" : "s.lastEx"), fmtDate(dl.ex)], [t("s.payDate"), fmtDate(dl.pay)]);
  } else if (d.type === "stock" || d.type === "etf") {
    stats.push([t("s.dividend"), t("s.none")]);
  }
  if (d.nextSplit) {
    const sp = d.nextSplit, ratio = sp.to >= sp.from ? `${fmtNum(sp.to / sp.from, sp.to % sp.from ? 2 : 0)}:1` : `1:${fmtNum(sp.from / sp.to, sp.from % sp.to ? 2 : 0)}`;
    stats.push([t("s.split"), `${ratio} · ${fmtDate(sp.date)}`]);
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
  return `<div class="hold-wrap">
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
    <p class="note">${t("holdNote", { d: fmtDate(pr.fetched) })}</p></div>`;
}

const source = (k) => (k ? t("src." + k) : "");

async function renderDetail(kind, id) {
  // Index pages from before the index funds replaced index levels (old links, watchlists).
  const legacy = { NASDAQ100: "QQQ", SP500: "SPY", DJIA: "DIA" }[kind === "m" ? id : ""];
  if (legacy) { location.replace(`#/s/${legacy}`); return; }
  const path = { s: `t/${encodeURIComponent(id.toUpperCase())}`, c: `x/${encodeURIComponent(id)}`, m: `m/${encodeURIComponent(id)}` }[kind];
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  loadIndex().catch(() => null);
  let d;
  try { d = await getJSON(`data/${path}.json`); } catch {
    d = await liveMetalDoc(id).catch(() => null);
  }
  if (!d) {
    setTab(null);
    app.innerHTML = `<section class="hero"><div><h1>${esc(t("notFound", { x: id }))}</h1><p class="muted">${t("tryOther")}</p></div></section>`;
    return;
  }
  // Visitors' own keys: fresher daily bars and ETF holdings, fetched in the browser.
  const within = (job, ms) => Promise.race([job.catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);
  let live = await within(liveDaily(kind, d.symbol, id), 6000);
  // Some providers send only recent months: the build's older history goes in front.
  if (live && d.prices?.length) live = [...d.prices.filter((r) => r[0] < live[0][0]), ...live];
  if (live) {
    const last = live.at(-1)[1], prev = live.at(-2)?.[1], year = live.slice(-252).map((p) => p[1]);
    Object.assign(d, { prices: live, asOf: live.at(-1)[0], last, change: prev ? last - prev : null, changePct: prev ? last / prev - 1 : null,
      high52: Math.max(...year), low52: Math.min(...year), liveKey: true });
  }
  if (d.type === "etf" && !d.profile) d.profile = await within(liveProfile(d.symbol), 6000) || undefined;
  const commodityFund = d.type === "etf" && (await loadList("commodities")).some((r) => r.s === d.symbol && !r.spot);
  setTab(d.type === "crypto" ? "crypto" : d.type === "spot" || commodityFund ? "commodities" : d.type === "etf" ? "etfs" : "stocks");
  const cls_ = d.type === "index" ? "indices" : kind === "c" ? "crypto" : kind === "m" || commodityFund ? "commodities" : d.type === "etf" ? "etfs" : "stocks";
  const cur = d.type === "index" ? "" : "$";
  const listRow = (await loadList(cls_)).find((r) => (kind === "s" ? r.s === d.symbol : r.id === id));
  const mark = logo(cls_, listRow || { s: d.symbol, n: d.name, g: d.group, spot: kind === "m" ? 1 : 0 });
  const lmap = new Map(d.profile ? (await loadList("stocks")).map((r) => [r.s, r]) : []);
  const key = kind === "s" ? `s:${d.symbol}` : `${kind}:${id}`;
  const watching = getWatch().includes(key);
  const unit = d.unit && d.type !== "index" ? ` <small class="muted">${esc(term(d.unit))}</small>` : "";
  document.title = `${d.symbol} ${cur}${fmtPrice(d.last)} · ${d.name} · Open Ticker`;
  let range = 366;
  const intraIdx = await loadIntraIndex();
  const hasIntra = kind === "c" ? (intraIdx.crypto || []).includes(id) || hasSource("crypto") : kind === "s" && ((intraIdx.us || []).includes(d.symbol) || hasSource("intraday"));
  const typeLabel = d.type === "etf" && commodityFund ? t("type.fund") : d.type ? t("type." + d.type) : "";

  app.innerHTML = `
    <div class="cols">
      <div>
        <section class="card quote-card">
          <div class="quote-top">
            <div class="title-id">${mark}<div>
              <p class="eyebrow">${esc(d.symbol)} · ${esc(typeLabel)}${d.exchange && !["crypto", "spot", "index"].includes(d.type) ? ` · ${esc(d.exchange)}` : ""}</p>
              <h1>${esc(d.type === "etf" ? titleCase(d.name).replace(/\bEtf\b/g, "ETF") : d.type === "spot" || d.type === "index" ? term(d.name) : d.name)}</h1>
            </div></div>
            <button class="watch" aria-pressed="${watching}">${watching ? t("watching") : t("watch")}</button>
          </div>
          <div class="big num" id="big">${cur}${fmtPrice(d.last)}${unit}</div>
          <div class="delta num" id="delta"></div>
          <div class="chart" id="chart"></div>
          <div class="chart-foot">
            <div class="seg ivs" role="group" aria-label="${t("iv.title")}">
              ${["15", "60", "240"].filter(() => hasIntra).map((k) => `<button type="button" data-iv="${k}">${t("iv." + k)}</button>`).join("")}
              <button type="button" data-iv="D">${t("iv.D")}</button><button type="button" data-iv="W">${t("iv.W")}</button>
            </div>
            <div class="seg ctype" role="group" aria-label="${t("cs.type")}">
              <button type="button" data-ct="line">${t("cs.line")}</button><button type="button" data-ct="candle">${t("cs.candle")}</button>
            </div>
            <div class="ranges" role="group" aria-label="${t("chartRange")}">
              ${RANGES.map(([k, v]) => `<button data-r="${k}" aria-pressed="${v === range}">${t("r." + k)}</button>`).join("")}
            </div>
            <div class="ovs">
              <label class="ov-t ma50"><input type="checkbox" data-ov="50"> SMA 50</label>
              <label class="ov-t ma200"><input type="checkbox" data-ov="200"> SMA 200</label>
            </div>
            <a class="more st-btn st-open" href="#/chart/${kind}/${encodeURIComponent(id)}">${t("cs.open")}</a>
          </div>
        </section>
        <div class="d-more">
        <section class="block" id="stats">${statsHtml(d, cur)}</section>
        ${taHtml(d)}
        ${holdingsHtml(d.profile, lmap)}
        ${d.type === "stock" || d.type === "etf" ? `<section class="block" id="news"><h2>${t("news")}</h2><p class="muted">${t("loading")}</p></section>` : ""}
        </div>
        ${d.type === "etf" && !d.profile ? `<p class="note">${t("noHold")}</p>` : ""}
        <p class="note">${d.prices.length ? `${source(d.priceSource)} ${t("lastPoint", { d: fmtDate(d.asOf) })}` : t("noPrices")}</p>
      </div>
      <aside class="side">
        <section class="card summary">
          <div class="row"><span class="muted">${t("lastPrice")}</span><b class="num">${cur}${fmtPrice(d.last)}</b></div>
          <div class="row"><span class="muted">${d.type === "crypto" ? t("change24") : t("dayChange")}</span>${chg(d.changePct)}</div>
          <div class="row"><span class="muted">${t("range52")}</span><b class="num">${cur}${fmtPrice(d.low52)} – ${cur}${fmtPrice(d.high52)}</b></div>
          ${d.high52 && d.low52 && d.last ? `<div class="range52"><span style="left:${Math.min(100, Math.max(0, ((d.last - d.low52) / (d.high52 - d.low52 || 1)) * 100))}%"></span></div>` : ""}
        </section>
        ${d.type === "stock" ? `<section class="card peers" id="peers" hidden></section>` : ""}
      </aside>
    </div>`;
  if (d.type === "stock") showPeers(d.symbol);

  const chartEl = document.getElementById("chart"), big = document.getElementById("big"), delta = document.getElementById("delta");
  const label = () => t("past." + range);
  const showDelta = (p, first, text) => {
    const ch = p[1] - first[1], pct = first[1] ? ch / first[1] : null;
    delta.className = `delta num ${cls(ch)}`;
    delta.innerHTML = `${ch >= 0 ? "+" : "−"}${cur}${fmtPrice(Math.abs(ch))} (${fmtPct(pct)}) <span class="muted">${text}</span>`;
  };
  const closes = d.prices.map((p) => p[1]);
  const MA = { 50: sma(closes, 50), 200: sma(closes, 200) };
  const shownOv = new Set();
  const pref = chartPref();
  let iv = pref.iv && (pref.iv === "D" || pref.iv === "W" || hasIntra) ? pref.iv : "D";
  let ctype = pref.type === "candle" ? "candle" : "line";
  let intra = null;
  const loadIntra = async () => {
    if (intra || !hasIntra) return intra;
    intra = await liveIntraday(kind, d.symbol, id).catch(() => null);
    if (!intra) try { intra = await getJSON(`data/i/${encodeURIComponent(kind === "c" ? id : d.symbol)}.json`); } catch { intra = {}; }
    return intra;
  };
  const intraBars = () => {
    if (!intra) return [];
    if (intra.bars) { const b = intra.bars.map((x) => x.slice(0, 6)); return iv === "15" ? b : mergeBars(b, +iv, true); }
    if (iv === "15") return intra.m15 || [];
    return iv === "60" ? intra.h1 || [] : mergeBars(intra.h1 || [], 240, false);
  };
  const ivLabel = () => (iv === "D" || iv === "W" ? label() : (iv === "15" && kind === "c" ? t("iv.day") : t("iv.period", { n: 14 })));
  const sync = () => {
    app.querySelectorAll(".ivs button").forEach((o) => o.setAttribute("aria-pressed", String(o.dataset.iv === iv)));
    app.querySelectorAll(".ctype button").forEach((o) => o.setAttribute("aria-pressed", String(o.dataset.ct === ctype)));
    app.querySelector(".chart-foot .ranges").hidden = !(iv === "D" || iv === "W");
    app.querySelector(".ovs").hidden = !(iv === "D" && ctype === "line");
  };
  const draw = async () => {
    sync();
    let pts, bars = null, overlays = [];
    if (iv === "D" || iv === "W") {
      const rows = sliceRange(d.prices, range);
      if (iv === "D") {
        pts = rows;
        const off = d.prices.length - rows.length;
        overlays = [...shownOv].map((n) => ({ cls: "ma" + n, vals: MA[n].slice(off) }));
      } else pts = weeklyLine(rows);
      if (ctype === "candle") bars = dailyBars(rows, iv === "W");
    } else {
      await loadIntra();
      bars = intraBars();
      pts = bars.map((b) => [b[0], b[4]]);
      if (ctype === "line") bars = null;
    }
    chartEl.classList.toggle("no-ohlc", ctype === "candle" && !bars);
    document.body.dataset.trend = pts.length > 1 && pts[pts.length - 1][1] < pts[0][1] ? "down" : "up";
    if (pts.length > 1) showDelta(pts[pts.length - 1], pts[0], ivLabel());
    const scrub = (p, first) => {
      if (p) { big.innerHTML = `${cur}${fmtPrice(p[1])}${unit}`; showDelta(p, first, fmtWhen(p[0])); }
      else { big.innerHTML = `${cur}${fmtPrice(d.last)}${unit}`; showDelta(pts[pts.length - 1], first, ivLabel()); }
    };
    if (bars) drawCandles(chartEl, bars, scrub);
    else drawChart(chartEl, pts, scrub, overlays);
    if (ctype === "candle" && !bars) chartEl.insertAdjacentHTML("beforeend", `<p class="chart-msg">${t("iv.noOhlc")}</p>`);
  };
  const savePref = () => { try { localStorage.setItem(CHART_KEY, JSON.stringify({ iv, type: ctype })); } catch { /* private mode */ } };
  app.querySelectorAll(".ivs button").forEach((b) => b.addEventListener("click", () => {
    iv = b.dataset.iv;
    if (iv === "W" && typeof range === "number" && range < 366) { range = 731; app.querySelectorAll(".chart-foot .ranges button").forEach((o) => o.setAttribute("aria-pressed", String(o.dataset.r === "2Y"))); }
    savePref(); draw();
  }));
  app.querySelectorAll(".ctype button").forEach((b) => b.addEventListener("click", () => { ctype = b.dataset.ct; savePref(); draw(); }));
  draw();
  app.querySelectorAll(".chart-foot .ranges button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll(".chart-foot .ranges button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    range = Object.fromEntries(RANGES)[b.dataset.r];
    draw();
  }));
  app.querySelectorAll(".ovs input").forEach((cb) => cb.addEventListener("change", () => {
    if (cb.checked) shownOv.add(cb.dataset.ov); else shownOv.delete(cb.dataset.ov);
    draw();
  }));
  if (d.type === "stock" || d.type === "etf") loadNews(d.symbol);
  need("tools").then(() => detailExtras(d, kind, id));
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

// ------------------------------------------------------------ hero cards

const heroHead = (title, date) => `<div class="hero-head"><h1>${title}</h1>${date ? `<span class="asof">${esc(date)}</span>` : ""}</div>`;
const SHORT_NAME = { NDX: "Nasdaq 100", SPX: "S&P 500", DJI: "Dow Jones", SPY: "S&P 500", QQQ: "Nasdaq 100", DIA: "Dow Jones", IWM: "Russell 2000" };
// CoinGecko asks for this line wherever its data is shown.
const CG_ATTR = `<p class="attr">Powered by <a href="https://www.coingecko.com" rel="noopener" target="_blank">CoinGecko</a></p>`;

const SHORT_UNIT = { "USD per troy ounce": "/oz", "USD per barrel": "/bbl", "USD per million BTU": "/MMBtu", "USD per gallon": "/gal" };

function qcards(c, rows) {
  return `<div class="qcards">${rows.map((r) => {
    const cur = r.g === "Index" ? "" : "$";
    const u = SHORT_UNIT[r.u] ? ` <small>${SHORT_UNIT[r.u]}</small>` : "";
    return `<a class="qcard" href="${hrefOf(c, r)}">
      <span class="id">${logo(c, r)}<span class="who"><b>${esc(SHORT_NAME[r.s] || term(r.n))}</b><small>${esc(r.ix ? `${r.s} · ETF` : r.s)}</small></span></span>
      <span class="q-val num">${cur}${fmtPrice(r.p)}${u}</span>
      ${chg(r.c)}
      ${sparkline(r.k, 160, 36)}
    </a>`;
  }).join("")}</div>`;
}

// ------------------------------------------------------------ crypto market panel

const FNG_KEYS = { "Extreme Fear": "fng.xfear", Fear: "fng.fear", Neutral: "fng.neutral", Greed: "fng.greed", "Extreme Greed": "fng.xgreed" };

function cryptoHero(mk, eyebrow, n) {
  const head = heroHead(t("h.crypto"), eyebrow);
  if (!mk) return `<section class="hero hero-q">${head}<p class="muted">${t("notBuilt")}</p></section>`;
  const dom = mk.dominance || {};
  const fng = (mk.fng || []).at(-1);
  const fngVal = fng ? fng[1] : null;
  const stat = (k, v, extra = "") => `<div class="m-stat"><span>${k}</span><b class="num">${v}</b>${extra}</div>`;
  return `<section class="hero hero-q">${head}
    <div class="mkt">
      <div class="m-stats">
        ${stat(t("m.cap"), "$" + fmtBig(mk.totalCap), chg(mk.capChange))}
        ${stat(t("m.vol"), "$" + fmtBig(mk.totalVol))}
        ${stat(t("m.btcDom"), dom.btc != null ? fmtPct(dom.btc, false) : "–")}
        ${stat(t("m.ethDom"), dom.eth != null ? fmtPct(dom.eth, false) : "–")}
        <div class="m-stat fng"><span>${t("m.fng")}</span>
          <b class="num">${fngVal ?? "–"} <small>${fng ? esc(t(FNG_KEYS[fng[2]] || "fng.neutral")) : ""}</small></b>
          ${fngVal != null ? `<span class="fng-bar"><span style="left:${fngVal}%"></span></span>` : ""}
        </div>
      </div>
      <div class="m-charts">
        ${mk.fng?.length ? `<figure class="mini-fig"><figcaption>${t("m.fngYear")}</figcaption><div class="mini" data-mini="fng"></div></figure>` : ""}
        ${mk.btcShare?.length ? `<figure class="mini-fig"><figcaption>${t("m.btcYear")}</figcaption><div class="mini" data-mini="btc"></div></figure>` : ""}
      </div>
    </div></section>`;
}

let MARKET = null;
async function drawMini(el) {
  MARKET = MARKET || await getJSON("data/crypto_market.json").catch(() => null);
  if (!MARKET) return;
  const kind = el.dataset.mini;
  const pts = kind === "fng" ? MARKET.fng.map((p) => [p[0], p[1]]) : MARKET.btcShare.map((p) => [p[0], p[1] * 100]);
  if (pts.length < 2) return;
  const W = el.clientWidth || 300, H = el.clientHeight || 120, pad = 6;
  const vals = pts.map((p) => p[1]);
  const lo = kind === "fng" ? 0 : Math.min(...vals) - 1, hi = kind === "fng" ? 100 : Math.max(...vals) + 1;
  const x = (i) => (i / (pts.length - 1)) * W, y = (v) => pad + (1 - (v - lo) / (hi - lo)) * (H - pad * 2);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const bands = kind === "fng" ? [[0, 25, "xfear"], [25, 45, "fear"], [45, 55, "neutral"], [55, 75, "greed"], [75, 100, "xgreed"]]
    .map(([a, b, k]) => `<rect class="band ${k}" x="0" width="${W}" y="${y(b)}" height="${y(a) - y(b)}"/>`).join("") : "";
  const last = pts[pts.length - 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(kind)}">${bands}
    <path class="mline ${kind}" d="${line}"/><circle class="mdot" cx="${x(pts.length - 1)}" cy="${y(last[1])}" r="3.5"/></svg>
    <span class="mini-last num">${kind === "fng" ? Math.round(last[1]) : fmtPct(last[1] / 100, false)}</span>
    <span class="mini-axis"><span>${fmtDate(pts[0][0])}</span><span>${fmtDate(last[0])}</span></span>`;
}

// ------------------------------------------------------------ technical analysis

function sma(a, n) {
  const out = new Array(a.length).fill(null);
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i];
    if (i >= n) sum -= a[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}
function ema(a, n) {
  const out = new Array(a.length).fill(null);
  if (a.length < n) return out;
  const k = 2 / (n + 1);
  let e = a.slice(0, n).reduce((s, v) => s + v, 0) / n;
  out[n - 1] = e;
  for (let i = n; i < a.length; i++) { e = a[i] * k + e * (1 - k); out[i] = e; }
  return out;
}
function rsi(a, n = 14) {
  if (a.length <= n) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = a[i] - a[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= n; l /= n;
  for (let i = n + 1; i < a.length; i++) {
    const d = a[i] - a[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
  }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}

function technicals(d) {
  const c = d.prices.map((p) => p[1]).filter((v) => v != null && v > 0);
  if (c.length < 30) return null;
  const last = c[c.length - 1];
  const at = (arr) => arr[arr.length - 1];
  const rows = [];
  const sig = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  for (const n of [20, 50, 200]) {
    if (c.length < n) continue;
    const m = at(sma(c, n));
    rows.push([`SMA ${n}`, fmtPrice(m), sig(last - m), t(last >= m ? "ta.above" : "ta.below")]);
  }
  if (c.length >= 200) {
    const m50 = at(sma(c, 50)), m200 = at(sma(c, 200));
    rows.push([t("ta.cross"), `${fmtPrice(m50)} / ${fmtPrice(m200)}`, sig(m50 - m200), t(m50 >= m200 ? "ta.golden" : "ta.death")]);
  }
  const r = rsi(c, 14);
  if (r != null) rows.push(["RSI 14", fmtNum(r, 1), r < 30 ? 1 : r > 70 ? -1 : 0, t(r < 30 ? "ta.oversold" : r > 70 ? "ta.overbought" : "ta.neutralZone")]);
  if (c.length >= 35) {
    const e12 = ema(c, 12), e26 = ema(c, 26);
    const macd = c.map((_, i) => (e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null));
    const valid = macd.filter((v) => v != null);
    const signal = at(ema(valid, 9));
    const m = at(valid);
    rows.push(["MACD 12/26/9", `${fmtNum(m, 2)} / ${fmtNum(signal, 2)}`, sig(m - signal), t(m >= signal ? "ta.macdUp" : "ta.macdDown")]);
  }
  if (c.length >= 20) {
    const w = c.slice(-20), mean = w.reduce((s, v) => s + v, 0) / 20;
    const sd = Math.sqrt(w.reduce((s, v) => s + (v - mean) ** 2, 0) / 20);
    const pb = sd ? (last - (mean - 2 * sd)) / (4 * sd) : 0.5;
    rows.push([t("ta.bb"), fmtNum(pb * 100, 0) + "%B", pb < 0 ? 1 : pb > 1 ? -1 : 0, t(pb < 0 ? "ta.belowBand" : pb > 1 ? "ta.aboveBand" : "ta.inBand")]);
  }
  if (c.length >= 22) {
    const roc = last / c[c.length - 22] - 1;
    rows.push([t("ta.roc"), fmtPct(roc), sig(roc), t(roc >= 0 ? "ta.rising" : "ta.falling")]);
  }
  // Information only: volatility and drawdown.
  const info = [];
  if (c.length >= 31) {
    const rets = c.slice(-31).map((v, i, a) => (i ? Math.log(v / a[i - 1]) : null)).slice(1);
    const mean = rets.reduce((s, v) => s + v, 0) / rets.length;
    const sd = Math.sqrt(rets.reduce((s, v) => s + (v - mean) ** 2, 0) / (rets.length - 1));
    info.push([t("ta.vol"), fmtPct(sd * Math.sqrt(d.type === "crypto" ? 365 : 252), false)]);
  }
  const yr = c.slice(-252);
  let peak = yr[0], dd = 0;
  for (const v of yr) { peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
  info.push([t("ta.dd"), fmtPct(dd)]);
  const score = rows.reduce((s, r) => s + r[2], 0);
  return { rows, info, score, bull: rows.filter((r) => r[2] > 0).length, bear: rows.filter((r) => r[2] < 0).length };
}

function taHtml(d) {
  const ta = technicals(d);
  if (!ta) return "";
  const n = ta.rows.length || 1, ratio = ta.score / n;
  const verdict = ratio >= 0.5 ? "strongBull" : ratio > 0.15 ? "bull" : ratio <= -0.5 ? "strongBear" : ratio < -0.15 ? "bear" : "neutral";
  const pos = Math.round(((ratio + 1) / 2) * 100);
  const pill = (v) => `<span class="pill ${v > 0 ? "pos" : v < 0 ? "neg" : "neu"}">${t(v > 0 ? "ta.bullish" : v < 0 ? "ta.bearish" : "ta.neutral")}</span>`;
  return `<section class="block ta-block">
    <div class="block-head"><h2>${t("ta.title")}</h2><small class="muted">${t("ta.basis")}</small></div>
    <div class="ta">
      <div class="ta-sum">
        <span class="muted">${t("ta.summary")}</span>
        <b class="verdict ${verdict}">${t("ta." + verdict)}</b>
        <span class="gauge"><span style="left:${pos}%"></span></span>
        <small class="muted">${t("ta.counts", { b: ta.bull, n: ta.rows.length - ta.bull - ta.bear, s: ta.bear })}</small>
        <dl class="ta-info">${ta.info.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join("")}</dl>
      </div>
      <table class="ta-t"><thead><tr><th>${t("ta.ind")}</th><th>${t("ta.value")}</th><th>${t("ta.signal")}</th></tr></thead>
        <tbody>${ta.rows.map(([k, v, s, why]) => `<tr><td><b>${esc(k)}</b><span class="sub">${esc(why)}</span></td><td class="num">${v}</td><td>${pill(s)}</td></tr>`).join("")}</tbody>
      </table>
    </div>
    <p class="note">${t("ta.note")}</p>
  </section>`;
}

// ------------------------------------------------------------ news

function ago(iso) {
  const h = Math.max(0, (Date.now() - new Date(iso)) / 36e5);
  const rtf = new Intl.RelativeTimeFormat(LOC, { numeric: "auto" });
  return h < 1 ? rtf.format(-Math.max(1, Math.round(h * 60)), "minute") : h < 24 ? rtf.format(-Math.round(h), "hour") : rtf.format(-Math.round(h / 24), "day");
}

async function loadNews(sym) {
  const box = document.getElementById("news");
  if (!box) return;
  let items = await liveNews(sym).catch(() => null);
  if (!items) try { items = (await getJSON(`data/news/${encodeURIComponent(sym.replace("/", "-"))}.json`)).items || []; } catch { items = []; }
  if (!document.body.contains(box)) return;
  items = items.filter((n) => /^https?:\/\//.test(n.u || ""));
  box.innerHTML = `<div class="block-head"><h2>${t("news")}</h2><small class="muted">${t("newsWeek")}</small></div>` + (items.length ? `
    <ul class="news">${items.map((n) => `<li>
      <a href="${esc(/^https?:\/\//i.test(n.u || "") ? n.u : "#")}" target="_blank" rel="noopener noreferrer">${esc(n.t)}</a>
      <small class="muted">${esc(n.p)}${n.d ? ` · ${esc(ago(n.d))}` : ""}${n.s ? ` · <span class="sent ${n.s === "positive" ? "pos" : n.s === "negative" ? "neg" : "neu"}">${t("sent." + (["positive", "negative"].includes(n.s) ? n.s : "neutral"))}</span>` : ""}</small>
    </li>`).join("")}</ul><p class="note">${t("newsNote")}</p>` : `<p class="empty">${t("noNews")}</p>`);
}

// ------------------------------------------------------------ router

function setTab(c) {
  document.querySelectorAll(".tabs a").forEach((a) => a.setAttribute("aria-current", a.dataset.c === c ? "page" : "false"));
  // On narrow screens the bar scrolls sideways: keep the current tab in view.
  const on = document.querySelector('.tabs a[aria-current="page"]'), bar = on?.closest(".wrap");
  if (on && bar && bar.scrollWidth > bar.clientWidth) {
    const l = on.offsetLeft - bar.offsetLeft, r = l + on.offsetWidth;
    if (l < bar.scrollLeft || r > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = Math.max(0, l - 16);
  }
}

function route() {
  window.onresize = null;
  delete document.body.dataset.trend;
  const h = location.hash;
  const st = h.match(/^#\/chart\/([scm])\/([^?]+)(?:\?(.+))?$/);
  const m = h.match(/^#\/([scm])\/(.+)$/);
  const tl = h.match(/^#\/(screener|compare|alerts|calendar|macro|watchlist|portfolio)(?:\?(.*))?$/);
  if (tl) need("tools").then(() => renderTool(tl[1], tl[2]));
  else if (st) need("chart").then(() => renderStudio(st[1], decodeURIComponent(st[2]), st[3]));
  else if (m) renderDetail(m[1], decodeURIComponent(m[2]));
  else {
    const c = (h.match(/^#\/(overview|stocks|etfs|crypto|commodities)/) || [])[1] || "overview";
    if (c === "overview") renderMarket(); else renderOverview(c);
  }
  window.scrollTo(0, 0);
}
// ------------------------------------------------------------ screen formats

// ultrawide (>= 1800 px), desktop, tablet (641-1024 px), fold (an unfolded,
// nearly square foldable or a window spanning a hinge) and phone (<= 640 px).
function deviceClass() {
  const w = window.innerWidth, h = window.innerHeight || 1, r = w / h;
  const spans = matchMedia("(horizontal-viewport-segments: 2)").matches || matchMedia("(vertical-viewport-segments: 2)").matches;
  if (spans) return "fold";
  if (w >= 1800) return "ultrawide";
  if (w > 1024) return "desktop";
  if (w >= 560 && r > 0.78 && r < 1.28) return "fold";
  if (w > 640) return "tablet";
  return "phone";
}
let DEVICE = deviceClass();
document.documentElement.dataset.device = DEVICE;
let deviceTimer;
window.addEventListener("resize", () => {
  clearTimeout(deviceTimer);
  deviceTimer = setTimeout(() => {
    const next = deviceClass();
    if (next === DEVICE) return;
    DEVICE = next;
    document.documentElement.dataset.device = next;
    if (!/^#\/(chart\/)?[scm]\//.test(location.hash)) { const y = window.scrollY; route(); window.scrollTo(0, y); }
  }, 200);
});

// ------------------------------------------------------------ settings

const FOOT_SOURCES = [
  ["fs.prices", "Massive", "https://massive.com"],
  ["fs.indices", "FRED (St. Louis Fed)", "https://fred.stlouisfed.org"],
  ["fs.av", "Alpha Vantage", "https://www.alphavantage.co"],
  ["fs.crypto", "CoinGecko", "https://www.coingecko.com"],
  ["fs.fng", "alternative.me", "https://alternative.me/crypto/fear-and-greed-index/"],
  ["fs.logos", "us-stock-logos", "https://www.npmjs.com/package/us-stock-logos"],
];

function applyStatic() {
  document.documentElement.lang = LANG;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  document.querySelectorAll("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); el.setAttribute("aria-label", t(el.dataset.i18nPh)); });
  document.querySelectorAll("[data-i18n-label]").forEach((el) => { el.setAttribute("aria-label", t(el.dataset.i18nLabel)); el.title = t(el.dataset.i18nLabel); });
  document.getElementById("opt-haptics").hidden = !HAPTIC;
  document.querySelectorAll(".seg[data-pref]").forEach((seg) => seg.querySelectorAll("button").forEach((b) =>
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
  if (key === "theme" || key === "palette") applyTheme();
  if (key === "haptics" && v === "on") haptic(12);
  if (key === "lang") setLang(v).then(() => { applyStatic(); const y = window.scrollY; route(); window.scrollTo(0, y); });
  else applyStatic();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

// Instrument pages also open from plain paths (/s/AAPL), which search engines index.
{
  const pm = location.pathname.match(/^\/([scm])\/([^/]+)\/?$/);
  if (pm && !location.hash) history.replaceState(null, "", `/#/${pm[1]}/${pm[2]}`);
}
// The visitor's language file first, then the page.
I18N_READY.then(() => {
  applyStatic();
  window.addEventListener("hashchange", route);
  route();
  initTape();
  if (!legalAccepted()) showLegal(true);
  // Price alerts are checked while the site is open; tools.js holds them.
  let alerts = [];
  try { alerts = JSON.parse(localStorage.getItem("openticker.alerts")) || []; } catch { /* none */ }
  if (alerts.some((x) => !x.hit)) need("tools").then(() => checkAlerts());
});

// ------------------------------------------------------------ tools menu (tools.js loads when a tool opens)

const TOOL_ROUTES = ["screener", "compare", "alerts", "calendar"];
const TOOL_ICONS = {
  watchlist: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z",
  screener: "M3 5h18M6 12h12M10 19h4",
  compare: "M4 19V9m6 10V5m6 14v-7m4 7H2",
  alerts: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4",
  calendar: "M3 5h18v16H3zM3 10h18M8 3v4m8-4v4",
  install: "M12 3v12m-5-5 5 5 5-5M4 21h16",
};
let installEvt = null;
function toolsMenu() {
  const panel = document.getElementById("tools-panel");
  panel.innerHTML = `<h3>${t("tl.title")}</h3><nav class="tl-list">${TOOL_ROUTES.map((k) => `<a href="#/${k}">${SVG(TOOL_ICONS[k])}<span><b>${t("tl." + k)}</b><small>${t("tl." + k + "Sub")}</small></span></a>`).join("")}
    ${installEvt ? `<button type="button" id="tl-install">${SVG(TOOL_ICONS.install)}<span><b>${t("tl.install")}</b><small>${t("tl.installSub")}</small></span></button>` : ""}</nav>`;
  panel.querySelector("#tl-install")?.addEventListener("click", async () => { const e = installEvt; installEvt = null; openTools(false); await e.prompt(); });
}
const toolsBtn = document.getElementById("tools-btn"), toolsPanel = document.getElementById("tools-panel");
function openTools(on) { if (on) toolsMenu(); toolsPanel.hidden = !on; toolsBtn.setAttribute("aria-expanded", String(on)); }
toolsBtn.addEventListener("click", (e) => { e.stopPropagation(); openTools(toolsPanel.hidden); });
document.addEventListener("click", (e) => { if (!toolsPanel.hidden && (!toolsPanel.contains(e.target) || e.target.closest("a"))) openTools(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !toolsPanel.hidden) { openTools(false); toolsBtn.focus(); } });

// ------------------------------------------------------------ installable app

window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
window.addEventListener("appinstalled", () => { installEvt = null; });
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

// ------------------------------------------------------------ keyboard shortcuts

const KB = [["/", "kb.search"], ["W", "kb.watch"], ["C", "kb.studio"], ["1–8", "kb.tabs"], ["L", "kb.watchlist"], ["?", "kb.help"], ["Esc", "kb.close"]];
function showShortcuts() {
  openModal(t("kb.title"), `<dl class="kb">${KB.map(([k, d]) => `<div><dt><kbd>${esc(k)}</kbd></dt><dd>${t(d)}</dd></div>`).join("")}</dl>`,
    `<button type="button" class="watch" id="kb-ok">${t("lp.close")}</button>`);
  document.getElementById("kb-ok").addEventListener("click", closeModal);
}
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  const el = e.target;
  if (el.closest?.("input, textarea, select, [contenteditable]") || !modal.hidden) return;
  const tabs = ["overview", "stocks", "etfs", "crypto", "commodities", "macro", "portfolio", "watchlist"];
  if (e.key === "/") { e.preventDefault(); document.getElementById("q")?.focus(); }
  else if (e.key === "?") { e.preventDefault(); showShortcuts(); }
  else if (/^[1-8]$/.test(e.key)) location.hash = "#/" + tabs[+e.key - 1];
  else if (e.key === "w" || e.key === "W") app.querySelector("button.watch")?.click();
  else if (e.key === "c" || e.key === "C") { const a = app.querySelector(".st-open"); if (a) location.hash = a.getAttribute("href"); }
  else if (e.key === "l" || e.key === "L") location.hash = "#/watchlist";
});
