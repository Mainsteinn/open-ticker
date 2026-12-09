"use strict";

// Overview tab, press-and-hold previews, dialogs (legal notice, data sources).
// Uses helpers from app.js at run time; this file is loaded before it.

// ------------------------------------------------------------ overview tab

const SECTOR_ETFS = ["XLK", "XLF", "XLV", "XLY", "XLC", "XLI", "XLP", "XLE", "XLU", "XLRE", "XLB"];
let OV_PERIOD = "1D";

// Change over the chosen period, from the row's last 30 closes.
function periodChange(r, cls_) {
  if (OV_PERIOD === "1D") return r.c;
  const k = r.k || [];
  if (k.length < 2) return null;
  const back = OV_PERIOD === "1W" ? (cls_ === "crypto" ? 7 : 5) : cls_ === "crypto" ? k.length - 1 : 21;
  const from = k[Math.max(0, k.length - 1 - back)];
  return from ? k[k.length - 1] / from - 1 : null;
}

function heatStyle(v, scale) {
  if (v == null) return "background:var(--soft)";
  const p = Math.round(12 + Math.min(1, Math.abs(v) / scale) * 68);
  return `background:color-mix(in srgb, var(${v >= 0 ? "--up" : "--down"}) ${p}%, var(--card))`;
}
const heatScale = () => ({ "1D": 0.03, "1W": 0.06, "1M": 0.12 }[OV_PERIOD]);

// Squarified treemap: items [{w, ...}] sorted by weight, in a W x H box.
function treemap(items, W, H) {
  const total = items.reduce((s, i) => s + i.w, 0) || 1, k = (W * H) / total;
  const out = [];
  let x = 0, y = 0, w = W, h = H, row = [];
  const rest = items.map((i) => ({ ...i, a: i.w * k }));
  const worst = (r, side) => {
    const s = r.reduce((a, o) => a + o.a, 0), mx = Math.max(...r.map((o) => o.a)), mn = Math.min(...r.map((o) => o.a));
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  const place = (r) => {
    const s = r.reduce((a, o) => a + o.a, 0);
    if (w >= h) { const rw = s / h; let yy = y; for (const o of r) { const rh = o.a / rw; out.push({ x, y: yy, w: rw, h: rh, it: o }); yy += rh; } x += rw; w -= rw; }
    else { const rh = s / w; let xx = x; for (const o of r) { const cw = o.a / rh; out.push({ x: xx, y, w: cw, h: rh, it: o }); xx += cw; } y += rh; h -= rh; }
  };
  while (rest.length) {
    const side = Math.min(w, h);
    if (!row.length || worst([...row, rest[0]], side) <= worst(row, side)) row.push(rest.shift());
    else { place(row); row = []; }
  }
  if (row.length) place(row);
  return out;
}

function treemapHtml(c, rows, weight, aspect) {
  const W = 1000, H = Math.round(W * aspect);
  const items = rows.map((r) => ({ w: weight(r), r })).filter((i) => i.w > 0).sort((a, b) => b.w - a.w);
  const sc = heatScale() * (c === "crypto" ? 1.6 : 1);
  return `<div class="treemap" style="aspect-ratio:${W}/${H}">${treemap(items, W, H).map(({ x, y, w, h, it }) => {
    const r = it.r, v = periodChange(r, c), big = w * h > 9000, tiny = w < 46 || h < 30;
    return `<a class="tm-cell${big ? " big" : ""}${tiny ? " tiny" : ""}" href="${hrefOf(c, r)}" data-lp style="left:${(x / W) * 100}%;top:${(y / H) * 100}%;width:${(w / W) * 100}%;height:${(h / H) * 100}%;${heatStyle(v, sc)}" title="${esc(r.s)} ${v == null ? "" : fmtPct(v)}">
      ${tiny ? "" : `<b>${esc(r.s)}</b><span class="num">${v == null ? "–" : fmtPct(v)}</span>`}</a>`;
  }).join("")}</div>`;
}

function barsHtml(c, rows) {
  const vals = rows.map((r) => periodChange(r, c)).filter((v) => v != null);
  const mx = Math.max(0.001, ...vals.map(Math.abs));
  return `<ul class="pbars">${rows.map((r) => ({ r, v: periodChange(r, c) })).sort((a, b) => (b.v ?? -9) - (a.v ?? -9)).map(({ r, v }) => `
    <li><a href="${hrefOf(c, r)}" data-lp>
      <span class="id">${logo(c, r)}<span class="who"><b>${esc(r.spot ? term(r.n) : r.s)}</b><small>${esc(r.spot ? r.s : term(r.u || r.n))}</small></span></span>
      <span class="pbar ${cls(v)}"><span style="${v == null ? "" : `${v >= 0 ? "left:50%" : `right:50%`};width:${(Math.abs(v) / mx) * 50}%`}"></span></span>
      <span class="num ${cls(v)}">${v == null ? "–" : fmtPct(v)}</span>
    </a></li>`).join("")}</ul>`;
}

function breadthRow(label, rows, c) {
  let u = 0, d = 0, n = 1;
  if (!rows) return "";
  if (typeof rows[0] === "number") { [u, d] = rows; n = u + d || 1; }
  else {
    const vals = rows.map((r) => periodChange(r, c)).filter((v) => v != null);
    u = vals.filter((v) => v > 0).length; d = vals.filter((v) => v < 0).length; n = vals.length || 1;
  }
  const share = Math.round((u / n) * 100);
  return `<div class="br-row"><div class="br-top"><b>${label}</b><small class="muted">${t("ov.adv", { u: fmtInt(u), d: fmtInt(d) })}</small></div>
    <div class="breadth"><div class="bar"><span style="width:${share}%"></span></div>
    <small><span class="up">${t("advancing", { p: share })}</span><span class="down">${t("declining", { p: 100 - share })}</span></small></div></div>`;
}

async function renderMarket() {
  setTab("overview");
  document.title = `${t("tab.overview")} · Open Ticker`;
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  // The daily build writes a small summary for this page; the full lists are the fallback.
  const [idx, ov, mk] = await Promise.all([loadIndex().catch(() => null), getJSON("data/overview.json").catch(() => null),
    getJSON("data/crypto_market.json").catch(() => null)]);
  let stocks = [], etfs = [], crypto = [], comm, ix;
  if (ov) { comm = ov.commodities || []; ix = ov.indices || []; }
  else [stocks, etfs, crypto, comm, ix] = await Promise.all(["stocks", "etfs", "crypto", "commodities", "indices"].map(loadList));
  const draw = () => {
    const sectors = ov ? ov.sectors : SECTOR_ETFS.map((s) => etfs.find((r) => r.s === s)).filter(Boolean);
    const liquid = stocks.filter((r) => r.p != null && r.p >= 2);
    const dv = (r) => (r.p || 0) * (r.v || 0);
    const big = (ov ? ov.big : liquid.slice().sort((a, b) => dv(b) - dv(a))).slice(0, DEVICE === "phone" ? 24 : 40);
    const coins = (ov ? ov.coins : crypto.filter((r) => r.m)).slice(0, DEVICE === "phone" ? 16 : 24);
    let top, bottom, movers;
    if (ov) {
      const m = ov.movers[OV_PERIOD] || { up: [], down: [] };
      top = m.up.map((r) => [r, periodChange(r, "stocks")]); bottom = m.down.map((r) => [r, periodChange(r, "stocks")]);
      movers = [...top, ...bottom];
    } else {
      movers = liquid.filter((r) => r.p * (r.v || 0) >= 5e6).map((r) => [r, periodChange(r, "stocks")]).filter(([, v]) => v != null);
      top = movers.slice().sort((a, b) => b[1] - a[1]).slice(0, 5); bottom = movers.slice().sort((a, b) => a[1] - b[1]).slice(0, 5);
    }
    const moverList = (list) => `<ul class="rows">${list.map(([r, v]) => `<li><a href="${hrefOf("stocks", r)}" data-lp>${logo("stocks", r)}
      <span class="who"><b>${esc(r.s)}</b><small>${esc(r.n)}</small></span><span class="px"><b class="num">$${fmtPrice(r.p)}</b>${chg(v)}</span></a></li>`).join("")}</ul>`;
    const dom = mk?.dominance || {}, fng = (mk?.fng || []).at(-1);
    const phone = DEVICE === "phone";
    const spot = comm.filter((r) => r.spot), funds = comm.filter((r) => !r.spot);

    app.innerHTML = `
      <section class="hero hero-q">${heroHead(t("ov.title"), idx?.asOf ? t("closeOf", { d: fmtDate(idx.asOf) }) : "")}
        ${ix.length ? qcards("indices", ix) : ""}</section>
      <div class="ov-bar">
        <div class="ranges" role="group" aria-label="${t("ov.period")}">${["1D", "1W", "1M"].map((k) => `<button data-p="${k}" aria-pressed="${k === OV_PERIOD}">${t("r." + k)}</button>`).join("")}</div>
        <small class="muted">${t("lp.hint")}</small>
      </div>
      <div class="ov-grid">
        ${sectors.length ? `<section class="card ov-sectors"><div class="block-head"><h2>${t("ov.sectors")}</h2><small class="muted">${t("ov.sectorsNote")}</small></div>
          <div class="hm-grid">${sectors.map((r) => { const v = periodChange(r, "etfs"); return `<a class="hm-cell" href="${hrefOf("etfs", r)}" data-lp style="${heatStyle(v, heatScale())}">
            <span>${esc(t("sec." + r.s))}</span><b class="num">${v == null ? "–" : fmtPct(v)}</b><small>${esc(r.s)}</small></a>`; }).join("")}</div></section>` : ""}
        <section class="card ov-breadth"><h2>${t("ov.breadth")}</h2>
          ${["stocks", "etfs", "crypto"].map((c) => breadthRow(t("tab." + c), ov ? ov.breadth[c]?.[OV_PERIOD] : (c === "stocks" ? stocks : c === "etfs" ? etfs : crypto), c)).join("")}
        </section>
        ${big.length ? `<section class="card ov-map"><div class="block-head"><h2>${t("ov.map")}</h2><small class="muted">${t("ov.mapNote")}</small></div>
          ${treemapHtml("stocks", big, dv, phone ? 1.1 : 0.5)}</section>` : ""}
        ${coins.length ? `<section class="card ov-crypto"><div class="block-head"><h2>${t("ov.crypto")}</h2><a class="muted" href="#/crypto">${t("ov.all")}</a></div>
          <div class="m-stats ov-mstats">
            <div class="m-stat"><span>${t("m.cap")}</span><b class="num">${mk ? "$" + fmtBig(mk.totalCap) : "–"}</b>${mk ? chg(mk.capChange) : ""}</div>
            <div class="m-stat"><span>${t("m.btcDom")}</span><b class="num">${dom.btc != null ? fmtPct(dom.btc, false) : "–"}</b></div>
            <div class="m-stat"><span>${t("m.fng")}</span><b class="num">${fng ? fng[1] : "–"} <small>${fng ? esc(t(FNG_KEYS[fng[2]] || "fng.neutral")) : ""}</small></b></div>
          </div>
          ${treemapHtml("crypto", coins, (r) => r.m, phone ? 0.9 : 0.55)}
          ${mk ? `<div class="m-charts">
            ${mk.fng?.length ? `<figure class="mini-fig"><figcaption>${t("m.fngYear")}</figcaption><div class="mini" data-mini="fng"></div></figure>` : ""}
            ${mk.btcShare?.length ? `<figure class="mini-fig"><figcaption>${t("m.btcYear")}</figcaption><div class="mini" data-mini="btc"></div></figure>` : ""}
          </div>` : ""}</section>` : ""}
        ${comm.length ? `<section class="card ov-comm"><div class="block-head"><h2>${t("ov.comm")}</h2><a class="muted" href="#/commodities">${t("ov.all")}</a></div>
          ${spot.length ? `<h3>${t("h.spot")}</h3>${barsHtml("commodities", spot)}` : ""}
          ${funds.length ? `<h3>${t("h.funds")}</h3>${barsHtml("commodities", funds.slice().sort((a, b) => dv(b) - dv(a)).slice(0, 8))}` : ""}
        </section>` : ""}
        ${movers.length ? `<section class="card ov-movers"><h2>${t("ov.movers")}</h2>
          <div class="ov-two"><div><h3>${t("gainers")}</h3>${moverList(top)}</div><div><h3>${t("losers")}</h3>${moverList(bottom)}</div></div></section>` : ""}
      </div>`;
    app.querySelectorAll("[data-mini]").forEach(drawMini);
    app.querySelectorAll(".ov-bar button").forEach((b) => b.addEventListener("click", () => { OV_PERIOD = b.dataset.p; const y = window.scrollY; draw(); window.scrollTo(0, y); }));
  };
  draw();
}

// ------------------------------------------------------------ press and hold preview

const LP_SEL = ".tile, tr[data-h], .qcard, [data-lp], .rows li > a";
let lpTimer = null, lpStart = null, lpFired = false, lpOpen = null;

function lpHref(el) { return el.getAttribute("href") || el.dataset.h || ""; }

function closePreview() {
  if (!lpOpen) return;
  lpOpen.panel.remove();
  lpOpen.el.classList.remove("lp-on");
  lpOpen = null;
}

function insertPanel(el, panel) {
  if (el.matches("tr")) {
    const tr = document.createElement("tr");
    tr.className = "lp-tr";
    const td = document.createElement("td");
    td.colSpan = el.children.length;
    td.appendChild(panel); tr.appendChild(td);
    el.after(tr);
    return tr;
  }
  const item = el.closest("li") || el;
  const box = item.parentElement;
  if (item.tagName === "LI") {
    const li = document.createElement("li"); li.className = "lp-li"; li.appendChild(panel); item.after(li); return li;
  }
  if (box.classList.contains("treemap")) { box.after(panel); return panel; }
  if (getComputedStyle(box).display.includes("grid")) {
    // after the last box of the pressed box's visual row
    const top = item.offsetTop;
    let last = item;
    for (const sib of box.children) if (sib.offsetTop === top && !sib.classList.contains("lp-panel")) last = sib;
    panel.classList.add("lp-span");
    last.after(panel);
    const r = item.getBoundingClientRect(), b = box.getBoundingClientRect();
    panel.style.setProperty("--ax", `${r.left - b.left + r.width / 2}px`);
    return panel;
  }
  item.after(panel);
  return panel;
}

async function openPreview(el) {
  const href = lpHref(el);
  if (lpOpen && lpOpen.el === el) { closePreview(); return; }
  closePreview();
  const m = href.match(/^#\/([scm])\/(.+)$/);
  if (!m) return;
  const [, kind, id] = m;
  const panel = document.createElement("div");
  panel.className = "lp-panel";
  panel.setAttribute("role", "region");
  panel.innerHTML = `<p class="muted">${t("loading")}</p>`;
  const holder = insertPanel(el, panel);
  el.classList.add("lp-on");
  lpOpen = { el, panel: holder === panel ? panel : holder };
  const mine = lpOpen;
  let d;
  try { d = await getJSON(`data/${docPath(kind, decodeURIComponent(id))}.json`); } catch { panel.innerHTML = `<p class="empty">${t("noPrices")}</p>`; return; }
  if (lpOpen !== mine) return;
  const cur = d.type === "index" ? "" : "$";
  const ta = technicals(d);
  let verdict = null;
  if (ta) { const r = ta.score / (ta.rows.length || 1); verdict = r >= 0.5 ? "strongBull" : r > 0.15 ? "bull" : r <= -0.5 ? "strongBear" : r < -0.15 ? "bear" : "neutral"; }
  const lastVol = d.prices.length ? d.prices[d.prices.length - 1][2] : null;
  const rets = [["s.1w", 7], ["s.1m", 31], ["s.3m", 92], ["s.1y", 366]].map(([k, n]) => [k, periodReturn(d.prices, n)]);
  const pos = d.high52 && d.low52 && d.last ? Math.min(100, Math.max(0, ((d.last - d.low52) / (d.high52 - d.low52 || 1)) * 100)) : null;
  const studio = `#/chart/${kind}/${id}`;
  panel.innerHTML = `
    <div class="lp-head">
      <div><b>${esc(d.symbol)}</b> <span class="muted">${esc(d.type === "spot" || d.type === "index" ? term(d.name) : d.name)}</span></div>
      <div class="lp-px"><b class="num">${cur}${fmtPrice(d.last)}</b>${chg(d.changePct)}</div>
      <div class="lp-btns"><a class="watch" href="${esc(href)}">${t("lp.open")}</a><a class="more st-btn" href="${esc(studio)}">${t("cs.title")}</a>
        <button class="lp-x" type="button" aria-label="${t("lp.close")}">×</button></div>
    </div>
    <div class="lp-body">
      <div class="chart lp-chart" style="--trend:var(${(rets[2][1] ?? 0) >= 0 ? "--up" : "--down"})"></div>
      <div class="lp-facts">
        <div class="lp-rets">${rets.map(([k, v]) => `<div><span class="muted">${t(k)}</span>${chg(v)}</div>`).join("")}</div>
        ${pos != null ? `<div class="lp-52"><span class="muted">${t("range52")}</span><b class="num">${cur}${fmtPrice(d.low52)} – ${cur}${fmtPrice(d.high52)}</b><div class="range52"><span style="left:${pos}%"></span></div></div>` : ""}
        <dl class="lp-dl">
          ${lastVol ? `<div><dt>${t("s.vol")}</dt><dd class="num">${fmtBig(lastVol)}</dd></div>` : ""}
          ${d.marketCap ? `<div><dt>${t("s.mcap")}</dt><dd class="num">$${fmtBig(d.marketCap)}</dd></div>` : ""}
          ${verdict ? `<div><dt>${t("ta.title")}</dt><dd><b class="verdict ${verdict}">${t("ta." + verdict)}</b></dd></div>` : ""}
        </dl>
      </div>
      ${d.type === "stock" || d.type === "etf" ? `<div class="lp-news"><h3>${t("news")}</h3><p class="muted">${t("loading")}</p></div>` : ""}
    </div>`;
  panel.querySelector(".lp-x").addEventListener("click", closePreview);
  const ch = panel.querySelector(".lp-chart");
  drawChart(ch, sliceRange(d.prices, 92), () => {});
  const nb = panel.querySelector(".lp-news");
  if (nb) {
    let items = [];
    try { items = (await getJSON(`data/news/${encodeURIComponent(d.symbol.replace("/", "-"))}.json`)).items || []; } catch { items = []; }
    items = items.filter((n) => /^https?:\/\//.test(n.u || "")).slice(0, 3);
    nb.innerHTML = `<h3>${t("news")}</h3>` + (items.length ? `<ul class="news">${items.map((n) => `<li><a href="${esc(n.u)}" target="_blank" rel="noopener noreferrer">${esc(n.t)}</a>
      <small class="muted">${esc(n.p)}${n.d ? ` · ${esc(ago(n.d))}` : ""}</small></li>`).join("")}</ul>` : `<p class="empty">${t("noNews")}</p>`);
  }
}

document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  const el = e.target.closest(LP_SEL);
  if (!el || !document.getElementById("app").contains(el) || el.closest(".lp-panel")) return;
  lpFired = false;
  lpStart = [e.clientX, e.clientY];
  clearTimeout(lpTimer);
  lpTimer = setTimeout(() => { lpFired = true; lpTimer = null; navigator.vibrate?.(10); openPreview(el); }, 450);
});
const lpCancel = () => { clearTimeout(lpTimer); lpTimer = null; };
document.addEventListener("pointermove", (e) => { if (lpTimer && lpStart && Math.hypot(e.clientX - lpStart[0], e.clientY - lpStart[1]) > 10) lpCancel(); });
document.addEventListener("pointerup", lpCancel);
document.addEventListener("pointercancel", lpCancel);
document.addEventListener("scroll", lpCancel, { passive: true });
document.addEventListener("click", (e) => {
  if (lpFired) { lpFired = false; e.preventDefault(); e.stopPropagation(); }
}, true);
document.addEventListener("contextmenu", (e) => { if (e.target.closest(LP_SEL) && (lpTimer || lpFired)) e.preventDefault(); });
window.addEventListener("hashchange", () => { lpOpen = null; });

// ------------------------------------------------------------ dialogs

const LEGAL_KEY = "openticker.legal";
const modal = document.getElementById("modal");
let modalGate = false, modalReturn = null;

function closeModal() {
  if (modalGate) return;
  modal.hidden = true;
  document.body.classList.remove("modal-open");
  modalReturn?.focus?.();
}

function openModal(title, body, foot, gate = false) {
  modalGate = gate;
  modalReturn = document.activeElement;
  modal.classList.toggle("gate", gate);
  modal.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <header class="modal-head"><h2 id="modal-title">${title}</h2>
      ${gate ? `<div class="seg" role="group" aria-label="${t("language")}">${Object.entries(LANG_NAMES).map(([k, v]) => `<button type="button" data-lang="${k}" aria-pressed="${k === LANG}">${v}</button>`).join("")}</div>`
        : `<button class="modal-x" type="button" aria-label="${t("lp.close")}">×</button>`}</header>
    <div class="modal-body" tabindex="0">${body}</div>
    <footer class="modal-foot">${foot}</footer></div>`;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  modal.querySelector(".modal-x")?.addEventListener("click", closeModal);
  modal.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => {
    PREFS.lang = b.dataset.lang; savePrefs(PREFS); LANG = PREFS.lang; LOC = LOCALES[LANG];
    applyStatic(); route(); showLegal(true);
  }));
  return modal.querySelector(".modal-body");
}

function showLegal(gate = false) {
  const L = LEGAL[LANG] || LEGAL.en;
  const body = openModal(esc(L.title), `
    <p class="lg-intro">${esc(L.intro)}</p><p class="muted lg-upd">${esc(L.updated)}</p>
    ${L.sections.map(([h, p]) => `<h3>${esc(h)}</h3><p>${esc(p)}</p>`).join("")}
    <p class="lg-end" id="lg-end">— ${esc(LEGAL_VERSION)} —</p>`,
  `${gate ? `<small class="lg-hint">${esc(L.mustScroll)}</small>` : ""}
    <button class="more st-btn" id="lg-scroll" type="button">${esc(L.scroll)} ↓</button>
    ${gate ? `<button class="watch" id="lg-ok" type="button" disabled>${esc(L.accept)}</button>` : `<button class="watch" id="lg-ok" type="button">${esc(L.close)}</button>`}`, gate);
  const ok = document.getElementById("lg-ok"), sc = document.getElementById("lg-scroll"), hint = modal.querySelector(".lg-hint");
  const check = () => {
    const end = body.scrollTop + body.clientHeight >= body.scrollHeight - 12;
    sc.disabled = end;
    if (end && gate) { ok.disabled = false; if (hint) hint.hidden = true; }
  };
  body.addEventListener("scroll", check, { passive: true });
  sc.addEventListener("click", () => body.scrollTo({ top: body.scrollHeight, behavior: "smooth" }));
  ok.addEventListener("click", () => {
    if (gate) { try { localStorage.setItem(LEGAL_KEY, LEGAL_VERSION); } catch { /* private mode */ } modalGate = false; }
    closeModal();
  });
  requestAnimationFrame(check);
  (gate ? sc : ok).focus();
}

function showSources() {
  openModal(esc(t("foot.sourcesTitle")), `
    <dl class="foot-src">${FOOT_SOURCES.map(([k, name, url]) => `<div><dt>${t(k)}</dt><dd><a href="${url}" rel="noopener" target="_blank">${name}</a></dd></div>`).join("")}</dl>
    <p class="muted">${t("foot.trademarks")}</p><p class="muted">${t("foot.disclaimer")}</p>`,
  `<button class="watch" id="src-ok" type="button">${t("lp.close")}</button>`);
  const ok = document.getElementById("src-ok");
  ok.addEventListener("click", closeModal);
  ok.focus();
}

modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });
document.getElementById("btn-legal").addEventListener("click", () => showLegal(false));
document.getElementById("btn-sources").addEventListener("click", showSources);

function legalAccepted() {
  try { return localStorage.getItem(LEGAL_KEY) === LEGAL_VERSION; } catch { return false; }
}
