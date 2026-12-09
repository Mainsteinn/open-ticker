"use strict";
// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker

// Chart studio: a full-page technical chart drawn on a canvas, with indicators,
// lower panes, comparisons, drawings and layouts saved in the browser.
// Route: #/chart/<s|c|m>/<id>. Uses helpers from app.js (loaded after this file).

const CHARTS_KEY = "openticker.charts";
const OV_COLORS = ["#d08a1f", "#7a5bd1", "#0e9aa7", "#c2367a", "#5b8c2a", "#8a5a2b"];
const CMP_COLORS = ["#e0662b", "#8e44ad", "#16a085", "#c0392b"];
const STUDIO_RANGES = [["1M", 31], ["3M", 92], ["6M", 183], ["YTD", "ytd"], ["1Y", 366], ["2Y", 731], ["MAX", "max"]];

function loadSaved() {
  try { return JSON.parse(localStorage.getItem(CHARTS_KEY)) || []; } catch { return []; }
}
function storeSaved(list) {
  try { localStorage.setItem(CHARTS_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

function defaultConfig() {
  return { type: "area", log: false, range: "1Y", overlays: [{ t: "sma", p: 50 }, { t: "sma", p: 200 }], panes: ["volume"], compare: [], drawings: [] };
}

async function renderStudio(kind, id, savedId) {
  window.onresize = null;
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  let d;
  try { d = await getJSON(`data/${docPath(kind, id)}.json`); } catch {
    app.innerHTML = `<section class="hero"><div><h1>${esc(t("notFound", { x: id }))}</h1><p class="muted">${t("tryOther")}</p></div></section>`;
    return;
  }
  setTab(d.type === "crypto" ? "crypto" : d.type === "spot" ? "commodities" : d.type === "etf" ? "etfs" : "stocks");
  document.title = `${d.symbol} · ${t("cs.title")} · Open Ticker`;
  const href = `#/chart/${kind}/${id}`;
  const saved = savedId ? loadSaved().find((x) => x.id === savedId) : null;
  const cfg = saved ? JSON.parse(JSON.stringify(saved.cfg)) : defaultConfig();
  let current = saved ? saved.id : null;
  const hasVol = d.prices.some((p) => p[2]);
  if (!hasVol) cfg.panes = cfg.panes.filter((p) => p !== "volume");
  const cur = d.type === "index" ? "" : "$";

  app.innerHTML = `
    <section class="studio">
      <div class="st-head">
        <div class="title-id"><div>
          <p class="eyebrow"><a href="${hrefFor(kind, id)}">← ${esc(d.symbol)}</a> · ${t("cs.title")}</p>
          <h1>${esc(d.type === "etf" ? titleCase(d.name).replace(/\bEtf\b/g, "ETF") : term(d.name))}</h1>
        </div></div>
        <div class="st-save">
          <input id="st-name" type="text" maxlength="60" placeholder="${t("cs.name")}" value="${esc(saved ? saved.name : "")}" aria-label="${t("cs.name")}">
          <button class="watch" id="st-save">${t("cs.save")}</button>
          <button class="more st-btn" id="st-new" ${current ? "" : "hidden"}>${t("cs.saveNew")}</button>
          <button class="more st-btn" id="st-png">${t("cs.png")}</button>
        </div>
      </div>
      <div class="st-bar">
        <div class="ranges" role="group" aria-label="${t("chartRange")}">${STUDIO_RANGES.map(([k]) => `<button data-r="${k}" aria-pressed="${k === cfg.range}">${t("r." + k)}</button>`).join("")}</div>
        <div class="seg st-type" role="group" aria-label="${t("cs.type")}">${["line", "area", "step", "candle"].map((k) => `<button data-t="${k}" aria-pressed="${cfg.type === k}">${t("cs." + k)}</button>`).join("")}</div>
        <label class="ov-t"><input type="checkbox" id="st-log" ${cfg.log ? "checked" : ""}> ${t("cs.log")}</label>
        <div class="seg st-tools" role="group" aria-label="${t("cs.tools")}">
          ${[["cursor", "cs.cursor"], ["hline", "cs.hline"], ["trend", "cs.trend"], ["erase", "cs.erase"]].map(([k, l]) => `<button data-tool="${k}" aria-pressed="${k === "cursor"}">${t(l)}</button>`).join("")}
        </div>
        <button class="more st-btn" id="st-clear">${t("cs.clear")}</button>
      </div>
      <div class="st-main">
        <div class="st-canvas" id="st-wrap"><canvas id="st-c" role="img" aria-label="${t("chart")}"></canvas><div class="st-tip" id="st-tip" hidden></div></div>
        <aside class="st-side">
          <section class="card">
            <h2>${t("cs.indicators")}</h2>
            <ul class="st-list" id="st-ovs"></ul>
            <div class="st-add">
              <select id="st-ovt" aria-label="${t("cs.indicator")}"><option value="sma">SMA</option><option value="ema">EMA</option><option value="bb">${t("cs.bb")}</option></select>
              <input id="st-ovp" type="number" min="2" max="400" value="20" aria-label="${t("cs.period")}">
              <button class="more st-btn" id="st-ova">${t("cs.add")}</button>
            </div>
            <h3>${t("cs.panes")}</h3>
            <div class="st-panes">
              ${hasVol ? `<label class="ov-t"><input type="checkbox" data-pane="volume" ${cfg.panes.includes("volume") ? "checked" : ""}> ${t("s.vol")}</label>` : ""}
              <label class="ov-t"><input type="checkbox" data-pane="rsi" ${cfg.panes.includes("rsi") ? "checked" : ""}> RSI 14</label>
              <label class="ov-t"><input type="checkbox" data-pane="macd" ${cfg.panes.includes("macd") ? "checked" : ""}> MACD</label>
            </div>
            <h3>${t("cs.compare")}</h3>
            <ul class="st-list" id="st-cmps"></ul>
            <div class="st-cmp"><input id="st-cq" type="search" placeholder="${t("cs.compareWith")}" autocomplete="off" aria-label="${t("cs.compareWith")}"><ul id="st-cs" class="st-sug" hidden></ul></div>
          </section>
          <section class="card">
            <h2>${t("cs.saved")}</h2>
            <ul class="st-list" id="st-saved"></ul>
          </section>
        </aside>
      </div>
      <p class="note">${t("cs.help")}</p>
    </section>`;

  // ---------------------------------------------------------------- data
  const dates = d.prices.map((p) => p[0]);
  const closes = d.prices.map((p) => p[1]);
  const vols = d.prices.map((p) => p[2] || 0);
  const cmpData = new Map(); // route -> {label, vals aligned with dates}

  async function loadCompare(c) {
    if (cmpData.has(c.route)) return;
    const [k, ...rest] = c.route.split(":");
    try {
      const o = await getJSON(`data/${docPath(k, rest.join(":"))}.json`);
      const byDate = new Map(o.prices.map((p) => [p[0], p[1]]));
      let last = null;
      const vals = dates.map((dt) => { if (byDate.has(dt)) last = byDate.get(dt); return last; });
      cmpData.set(c.route, { label: o.symbol, vals });
    } catch { cmpData.set(c.route, { label: c.label, vals: dates.map(() => null) }); }
  }

  const series = () => cfg.overlays.map((o, i) => {
    const color = OV_COLORS[i % OV_COLORS.length];
    if (o.t === "bb") {
      const mid = sma(closes, o.p), up = [], lo = [];
      for (let j = 0; j < closes.length; j++) {
        if (mid[j] == null) { up.push(null); lo.push(null); continue; }
        const w = closes.slice(j - o.p + 1, j + 1);
        const sd = Math.sqrt(w.reduce((s, v) => s + (v - mid[j]) ** 2, 0) / o.p);
        up.push(mid[j] + 2 * sd); lo.push(mid[j] - 2 * sd);
      }
      return { label: `BB ${o.p}`, color, lines: [mid, up, lo], band: true };
    }
    return { label: `${o.t.toUpperCase()} ${o.p}`, color, lines: [o.t === "ema" ? ema(closes, o.p) : sma(closes, o.p)] };
  });
  let OVS = series();
  const RSI = (() => {
    const out = new Array(closes.length).fill(null);
    const n = 14;
    if (closes.length <= n) return out;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) { const x = closes[i] - closes[i - 1]; if (x > 0) g += x; else l -= x; }
    g /= n; l /= n; out[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    for (let i = n + 1; i < closes.length; i++) {
      const x = closes[i] - closes[i - 1];
      g = (g * (n - 1) + Math.max(x, 0)) / n; l = (l * (n - 1) + Math.max(-x, 0)) / n;
      out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    }
    return out;
  })();
  const MACD = (() => {
    const e12 = ema(closes, 12), e26 = ema(closes, 26);
    const m = closes.map((_, i) => (e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null));
    const first = m.findIndex((v) => v != null);
    const sig = new Array(closes.length).fill(null);
    if (first >= 0) ema(m.slice(first), 9).forEach((v, i) => { sig[first + i] = v; });
    return { m, sig, h: m.map((v, i) => (v != null && sig[i] != null ? v - sig[i] : null)) };
  })();

  // ---------------------------------------------------------------- view window
  let i0 = 0, i1 = dates.length - 1;
  function setRange(r) {
    cfg.range = r;
    const v = Object.fromEntries(STUDIO_RANGES)[r];
    i1 = dates.length - 1;
    if (v === "max") i0 = 0;
    else {
      const last = new Date(dates[i1] + "T00:00:00Z");
      const cut = v === "ytd" ? `${last.getUTCFullYear()}-01-01` : new Date(last - v * 864e5).toISOString().slice(0, 10);
      i0 = Math.max(0, dates.findIndex((x) => x >= cut));
    }
    if (i1 - i0 < 5) i0 = Math.max(0, i1 - 5);
  }
  setRange(cfg.range);

  // ---------------------------------------------------------------- drawing
  const wrap = document.getElementById("st-wrap"), cv = document.getElementById("st-c"), tip = document.getElementById("st-tip");
  const ctx = cv.getContext("2d");
  let tool = "cursor", hover = null, pending = null, L = null;
  const AX = 64, TOPPAD = 30, PANE = 110, XAXIS = 22;

  function layout() {
    const w = wrap.clientWidth;
    const mainH = Math.max(240, Math.min(520, Math.round(window.innerHeight * 0.5)));
    const panes = cfg.panes.slice();
    const h = mainH + panes.length * PANE + XAXIS;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + "px"; cv.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = w - AX;
    const boxes = [{ k: "main", y: 0, h: mainH }];
    let y = mainH;
    for (const p of panes) { boxes.push({ k: p, y, h: PANE }); y += PANE; }
    return { w, h, W, boxes, mainH };
  }

  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const pctMode = () => cfg.compare.length > 0;
  function baseAt(vals) { for (let i = i0; i <= i1; i++) if (vals[i] != null) return vals[i]; return null; }
  function tf(vals) { // value transform for the main pane
    if (!pctMode()) return vals;
    const b = baseAt(vals);
    return vals.map((v) => (v == null || !b ? null : (v / b - 1) * 100));
  }

  function niceTicks(lo, hi, n = 5) {
    const span = hi - lo || 1, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || step0;
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(v);
    return out;
  }

  function draw() {
    L = layout();
    const { w, W, boxes } = L;
    const ink = css("--ink"), muted = css("--muted"), line = css("--line"), card = css("--card"), up = css("--up"), down = css("--down"), accent = css("--accent");
    ctx.clearRect(0, 0, w, L.h);
    ctx.fillStyle = card; ctx.fillRect(0, 0, w, L.h);
    ctx.font = "12px Inter, system-ui, sans-serif";
    const n = i1 - i0;
    const x = (i) => ((i - i0) / n) * (W - 8) + 4;
    L.x = x;

    // main pane
    const mb = boxes[0];
    const mainVals = tf(closes);
    const ovLines = OVS.map((o) => ({ ...o, lines: o.lines.map(tf) }));
    const cmpLines = cfg.compare.map((c, k) => ({ label: cmpData.get(c.route)?.label || c.label, color: CMP_COLORS[k % CMP_COLORS.length], vals: tf(cmpData.get(c.route)?.vals || []) }));
    let lo = Infinity, hi = -Infinity;
    const scan = (arr) => { for (let i = i0; i <= i1; i++) { const v = arr[i]; if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } };
    const candles = cfg.type === "candle" && !pctMode();
    if (candles) { scan(d.prices.map((p) => (p.length >= 6 ? p[4] : p[1]))); scan(d.prices.map((p) => (p.length >= 6 ? p[5] : p[1]))); }
    scan(mainVals); ovLines.forEach((o) => o.lines.forEach(scan)); cmpLines.forEach((c) => scan(c.vals));
    if (!pctMode()) cfg.drawings.filter((g) => g.t === "hline").forEach((g) => { if (g.p > lo * 0.8 && g.p < hi * 1.25) { lo = Math.min(lo, g.p); hi = Math.max(hi, g.p); } });
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    const padv = (hi - lo) * 0.06 || Math.abs(hi) * 0.02 || 1;
    lo -= padv; hi += padv;
    const useLog = cfg.log && !pctMode() && lo > 0;
    const f = (v) => (useLog ? Math.log(v) : v);
    const top = mb.y + TOPPAD, bot = mb.y + mb.h - 8;
    const y = (v) => bot - ((f(v) - f(lo)) / (f(hi) - f(lo))) * (bot - top);
    const yinv = (py) => { const r = (bot - py) / (bot - top); const fv = f(lo) + r * (f(hi) - f(lo)); return useLog ? Math.exp(fv) : fv; };
    L.main = { y, yinv, top, bot };

    // grid and price axis
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.fillStyle = muted; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    for (const v of niceTicks(lo, hi)) {
      const yy = Math.round(y(v)) + 0.5;
      if (yy < top - 4 || yy > bot + 4) continue;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
      ctx.fillText(pctMode() ? fmtPct(v / 100) : fmtPrice(v), W + 8, yy);
    }
    // date axis and vertical grid
    const dTicks = Math.max(2, Math.floor(W / 130));
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let k = 0; k <= dTicks; k++) {
      const i = Math.round(i0 + (k / dTicks) * n), xx = Math.round(x(i)) + 0.5;
      ctx.strokeStyle = line; ctx.beginPath(); ctx.moveTo(xx, top); ctx.lineTo(xx, L.h - XAXIS); ctx.stroke();
      ctx.fillStyle = muted;
      const dd = new Date(dates[i] + "T12:00:00Z");
      ctx.fillText(dd.toLocaleDateString(LOC, n > 300 ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" }), Math.min(Math.max(xx, 30), W - 30), L.h - XAXIS + 5);
    }

    const path = (vals, color, width = 1.6, step = false) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.beginPath();
      let started = false, px = 0, py = 0;
      for (let i = i0; i <= i1; i++) {
        const v = vals[i]; if (v == null || (useLog && v <= 0)) { started = false; continue; }
        const xx = x(i), yy = y(v);
        if (!started) { ctx.moveTo(xx, yy); started = true; }
        else if (step) { ctx.lineTo(xx, py); ctx.lineTo(xx, yy); }
        else ctx.lineTo(xx, yy);
        px = xx; py = yy;
      }
      ctx.stroke();
      return px;
    };

    ctx.save(); ctx.beginPath(); ctx.rect(0, top - 6, W, bot - top + 12); ctx.clip();
    // bollinger fill
    ovLines.filter((o) => o.band).forEach((o) => {
      ctx.fillStyle = o.color + "18"; ctx.beginPath();
      let s = false;
      for (let i = i0; i <= i1; i++) { const v = o.lines[1][i]; if (v == null) continue; if (!s) { ctx.moveTo(x(i), y(v)); s = true; } else ctx.lineTo(x(i), y(v)); }
      for (let i = i1; i >= i0; i--) { const v = o.lines[2][i]; if (v == null) continue; ctx.lineTo(x(i), y(v)); }
      ctx.closePath(); ctx.fill();
    });
    const trendUp = (mainVals[i1] ?? 0) >= (baseAt(mainVals) ?? 0);
    const mainColor = pctMode() ? accent : trendUp ? up : down;
    if (cfg.type === "area" || (cfg.type === "candle" && pctMode())) {
      const g = ctx.createLinearGradient(0, top, 0, bot);
      g.addColorStop(0, mainColor + "33"); g.addColorStop(1, mainColor + "00");
      ctx.fillStyle = g; ctx.beginPath();
      let s = false, lastX = 0;
      for (let i = i0; i <= i1; i++) { const v = mainVals[i]; if (v == null) continue; const xx = x(i); if (!s) { ctx.moveTo(xx, bot); ctx.lineTo(xx, y(v)); s = true; } else ctx.lineTo(xx, y(v)); lastX = xx; }
      ctx.lineTo(lastX, bot); ctx.closePath(); ctx.fill();
    }
    ovLines.forEach((o) => o.lines.forEach((ln, k) => path(ln, o.color, k ? 1 : 1.4)));
    cmpLines.forEach((c) => path(c.vals, c.color, 1.6));
    if (candles) {
      const bw = Math.max(1, Math.min(12, ((W - 8) / (n + 1)) * 0.68));
      for (let i = i0; i <= i1; i++) {
        const p = d.prices[i], xx = x(i);
        if (p.length < 6) { ctx.strokeStyle = muted; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(xx - bw / 2, y(p[1])); ctx.lineTo(xx + bw / 2, y(p[1])); ctx.stroke(); continue; }
        const [, c, , o, h, l] = p, col = c >= o ? up : down;
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(xx, y(h)); ctx.lineTo(xx, y(l)); ctx.stroke();
        const top = y(Math.max(o, c)); ctx.fillRect(xx - bw / 2, top, bw, Math.max(1, Math.abs(y(o) - y(c))));
      }
    } else path(mainVals, mainColor, 2, cfg.type === "step");

    // drawings (stored as date + price, so they survive zooming)
    const idxOf = (dt) => { const i = dates.indexOf(dt); return i >= 0 ? i : dates.findIndex((x2) => x2 >= dt); };
    if (!pctMode()) {
      for (const g of cfg.drawings) {
        ctx.strokeStyle = accent; ctx.lineWidth = 1.5; ctx.setLineDash(g.t === "hline" ? [6, 4] : []);
        ctx.beginPath();
        if (g.t === "hline") { const yy = y(g.p); ctx.moveTo(0, yy); ctx.lineTo(W, yy); }
        else { ctx.moveTo(x(idxOf(g.a[0])), y(g.a[1])); ctx.lineTo(x(idxOf(g.b[0])), y(g.b[1])); }
        ctx.stroke(); ctx.setLineDash([]);
      }
      if (pending && hover) {
        ctx.strokeStyle = accent; ctx.setLineDash([3, 3]); ctx.beginPath();
        ctx.moveTo(x(idxOf(pending[0])), y(pending[1])); ctx.lineTo(hover.px, hover.py); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    ctx.restore();
    if (!pctMode()) cfg.drawings.filter((g) => g.t === "hline").forEach((g) => {
      const yy = y(g.p); if (yy < top || yy > bot) return;
      ctx.fillStyle = accent; ctx.fillRect(W, yy - 9, AX, 18);
      ctx.fillStyle = css("--accent-ink"); ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(fmtPrice(g.p), W + 6, yy);
    });

    // legend
    const hi_ = hover ? hover.i : i1;
    const legend = [[d.symbol, mainColor, mainVals[hi_]], ...cmpLines.map((c) => [c.label, c.color, c.vals[hi_]]), ...ovLines.map((o) => [o.label, o.color, o.lines[0][hi_]])];
    ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.font = "600 12px Inter, system-ui, sans-serif";
    let lx = 6;
    for (const [lab, col, v] of legend) {
      const txt = `${lab} ${v == null ? "–" : pctMode() ? fmtPct(v / 100) : (lab === d.symbol ? cur : "") + fmtPrice(v)}`;
      ctx.fillStyle = col; ctx.fillRect(lx, 11, 10, 3);
      ctx.fillStyle = ink; ctx.fillText(txt, lx + 14, 13);
      lx += ctx.measureText(txt).width + 30;
      if (lx > W - 80) break;
    }
    ctx.font = "12px Inter, system-ui, sans-serif";

    // lower panes
    for (const b of boxes.slice(1)) {
      ctx.strokeStyle = line; ctx.beginPath(); ctx.moveTo(0, b.y + 0.5); ctx.lineTo(w, b.y + 0.5); ctx.stroke();
      const t0 = b.y + 18, b0 = b.y + b.h - 6;
      ctx.fillStyle = muted; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(b.k === "volume" ? t("s.vol") : b.k === "rsi" ? "RSI 14" : "MACD 12/26/9", 6, b.y + 10);
      let plo = 0, phi = 1, data = [];
      if (b.k === "volume") { data = vols; for (let i = i0; i <= i1; i++) phi = Math.max(phi, vols[i]); }
      else if (b.k === "rsi") { plo = 0; phi = 100; }
      else { plo = Infinity; phi = -Infinity; for (let i = i0; i <= i1; i++) for (const v of [MACD.m[i], MACD.sig[i], MACD.h[i]]) if (v != null) { plo = Math.min(plo, v); phi = Math.max(phi, v); } if (!isFinite(plo)) { plo = -1; phi = 1; } }
      const py = (v) => b0 - ((v - plo) / (phi - plo || 1)) * (b0 - t0);
      b.py = py; b.plo = plo; b.phi = phi;
      const bw = Math.max(1, (W - 8) / (n + 1) * 0.7);
      if (b.k === "volume") {
        for (let i = i0; i <= i1; i++) { if (!data[i]) continue; ctx.fillStyle = (closes[i] >= (closes[i - 1] ?? closes[i]) ? up : down) + "99"; const yy = py(data[i]); ctx.fillRect(x(i) - bw / 2, yy, bw, b0 - yy); }
        ctx.fillStyle = muted; ctx.textAlign = "left"; ctx.fillText(fmtBig(phi), W + 8, t0);
      } else if (b.k === "rsi") {
        ctx.fillStyle = accent + "14"; ctx.fillRect(0, py(70), W, py(30) - py(70));
        ctx.strokeStyle = line; [30, 70].forEach((v) => { ctx.beginPath(); ctx.moveTo(0, py(v)); ctx.lineTo(W, py(v)); ctx.stroke(); ctx.fillStyle = muted; ctx.fillText(String(v), W + 8, py(v)); });
        ctx.save(); ctx.beginPath(); ctx.rect(0, t0 - 4, W, b0 - t0 + 8); ctx.clip();
        ctx.strokeStyle = "#7a5bd1"; ctx.lineWidth = 1.5; ctx.beginPath(); let s = false;
        for (let i = i0; i <= i1; i++) { const v = RSI[i]; if (v == null) continue; if (!s) { ctx.moveTo(x(i), py(v)); s = true; } else ctx.lineTo(x(i), py(v)); }
        ctx.stroke(); ctx.restore();
      } else {
        const z = py(0);
        for (let i = i0; i <= i1; i++) { const v = MACD.h[i]; if (v == null) continue; ctx.fillStyle = (v >= 0 ? up : down) + "88"; ctx.fillRect(x(i) - bw / 2, Math.min(z, py(v)), bw, Math.abs(py(v) - z)); }
        for (const [arr, col] of [[MACD.m, accent], [MACD.sig, "#d08a1f"]]) {
          ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.beginPath(); let s = false;
          for (let i = i0; i <= i1; i++) { const v = arr[i]; if (v == null) continue; if (!s) { ctx.moveTo(x(i), py(v)); s = true; } else ctx.lineTo(x(i), py(v)); }
          ctx.stroke();
        }
        ctx.fillStyle = muted; ctx.fillText(fmtNum(phi, 2), W + 8, t0); ctx.fillText(fmtNum(plo, 2), W + 8, b0 - 4);
      }
    }

    // crosshair
    if (hover) {
      ctx.strokeStyle = muted; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x(hover.i) + 0.5, TOPPAD - 6); ctx.lineTo(x(hover.i) + 0.5, L.h - XAXIS); ctx.stroke();
      if (hover.py > top && hover.py < bot) { ctx.beginPath(); ctx.moveTo(0, hover.py + 0.5); ctx.lineTo(W, hover.py + 0.5); ctx.stroke(); }
      ctx.setLineDash([]);
      if (hover.py > top && hover.py < bot) {
        ctx.fillStyle = ink; ctx.fillRect(W, hover.py - 9, AX, 18);
        ctx.fillStyle = card; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        const v = yinv(hover.py);
        ctx.fillText(pctMode() ? fmtPct(v / 100) : fmtPrice(v), W + 6, hover.py);
      }
    }
  }

  function showTip() {
    if (!hover) { tip.hidden = true; return; }
    const i = hover.i;
    const rows = [[t("col.price"), cur + fmtPrice(closes[i])]];
    if (i > 0) rows.push([t("col.day"), fmtPct(closes[i] / closes[i - 1] - 1)]);
    if (vols[i]) rows.push([t("s.vol"), fmtBig(vols[i])]);
    if (cfg.panes.includes("rsi") && RSI[i] != null) rows.push(["RSI", fmtNum(RSI[i], 1)]);
    tip.innerHTML = `<b>${fmtDate(dates[i])}</b>${rows.map(([k, v]) => `<span><em>${k}</em>${v}</span>`).join("")}`;
    tip.hidden = false;
    const left = hover.px + 14 + tip.offsetWidth > L.W ? hover.px - tip.offsetWidth - 14 : hover.px + 14;
    tip.style.left = Math.max(4, left) + "px";
    tip.style.top = (TOPPAD + 4) + "px";
  }

  // ---------------------------------------------------------------- interaction
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const idxAt = (px) => Math.max(i0, Math.min(i1, Math.round(i0 + ((px - 4) / (L.W - 8)) * (i1 - i0))));
  let drag = null;
  cv.addEventListener("pointermove", (e) => {
    const [px, py] = pos(e);
    if (drag) {
      const di = Math.round(((drag.px - px) / (L.W - 8)) * (drag.i1 - drag.i0));
      let a = drag.i0 + di, b = drag.i1 + di;
      if (a < 0) { b -= a; a = 0; }
      if (b > dates.length - 1) { a -= b - (dates.length - 1); b = dates.length - 1; }
      i0 = Math.max(0, a); i1 = b;
    }
    if (px > L.W) { hover = null; } else {
      const i = idxAt(px);
      if (e.pointerType !== "mouse" && i !== hover?.i) haptic(4, 35);
      hover = { i, px: L.x(i), py };
    }
    draw(); showTip();
  });
  cv.addEventListener("pointerleave", () => { hover = null; drag = null; draw(); showTip(); });
  cv.addEventListener("pointerdown", (e) => {
    const [px, py] = pos(e);
    if (px > L.W) return;
    const inMain = py > L.main.top && py < L.main.bot;
    if (tool === "cursor") { drag = { px, i0, i1 }; cv.setPointerCapture(e.pointerId); return; }
    if (!inMain || pctMode()) return;
    const i = idxAt(px), price = L.main.yinv(py);
    if (tool === "hline") cfg.drawings.push({ t: "hline", p: +price.toPrecision(6) });
    else if (tool === "trend") {
      if (!pending) pending = [dates[i], +price.toPrecision(6)];
      else { cfg.drawings.push({ t: "trend", a: pending, b: [dates[i], +price.toPrecision(6)] }); pending = null; }
    } else if (tool === "erase") {
      let best = -1, bd = 12;
      cfg.drawings.forEach((g, k) => {
        let dist;
        if (g.t === "hline") dist = Math.abs(L.main.y(g.p) - py);
        else {
          const ia = dates.indexOf(g.a[0]), ib = dates.indexOf(g.b[0]);
          const ax = L.x(ia), ay = L.main.y(g.a[1]), bx = L.x(ib), by = L.main.y(g.b[1]);
          const len = Math.hypot(bx - ax, by - ay) || 1;
          const tt = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / len ** 2));
          dist = Math.hypot(px - (ax + tt * (bx - ax)), py - (ay + tt * (by - ay)));
        }
        if (dist < bd) { bd = dist; best = k; }
      });
      if (best >= 0) cfg.drawings.splice(best, 1);
    }
    draw();
  });
  cv.addEventListener("pointerup", () => { drag = null; });
  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    const [px] = pos(e);
    const span = i1 - i0, anchor = idxAt(Math.min(px, L.W));
    const next = Math.max(10, Math.min(dates.length - 1, Math.round(span * (e.deltaY > 0 ? 1.15 : 0.87))));
    const r = (anchor - i0) / (span || 1);
    i0 = Math.max(0, Math.round(anchor - r * next)); i1 = Math.min(dates.length - 1, i0 + next);
    if (i1 - i0 < next) i0 = Math.max(0, i1 - next);
    app.querySelectorAll(".st-bar .ranges button").forEach((o) => o.setAttribute("aria-pressed", "false"));
    draw();
  }, { passive: false });
  cv.addEventListener("dblclick", () => { setRange(cfg.range); draw(); });

  // ---------------------------------------------------------------- side panel
  function renderLists() {
    document.getElementById("st-ovs").innerHTML = cfg.overlays.map((o, k) => `<li><span class="sw" style="background:${OV_COLORS[k % OV_COLORS.length]}"></span>${o.t === "bb" ? t("cs.bb") : o.t.toUpperCase()} ${o.p}<button data-rm-ov="${k}" aria-label="${t("cs.remove")}">×</button></li>`).join("") || `<li class="muted">${t("cs.none")}</li>`;
    document.getElementById("st-cmps").innerHTML = cfg.compare.map((c, k) => `<li><span class="sw" style="background:${CMP_COLORS[k % CMP_COLORS.length]}"></span>${esc(c.label)}<button data-rm-cmp="${k}" aria-label="${t("cs.remove")}">×</button></li>`).join("");
    const saved = loadSaved();
    document.getElementById("st-saved").innerHTML = saved.length ? saved.map((x) => `<li${x.id === current ? ' class="on"' : ""}><a href="${esc(x.href)}?${esc(x.id)}">${esc(x.name)}</a><small class="muted">${esc(x.sym)} · ${esc(fmtDate(x.saved.slice(0, 10)))}</small><button data-rm-saved="${esc(x.id)}" aria-label="${t("cs.remove")}">×</button></li>`).join("") : `<li class="muted">${t("cs.noSaved")}</li>`;
  }
  renderLists();
  const side = app.querySelector(".st-side");
  side.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.rmOv != null) { cfg.overlays.splice(+b.dataset.rmOv, 1); OVS = series(); }
    else if (b.dataset.rmCmp != null) { cfg.compare.splice(+b.dataset.rmCmp, 1); }
    else if (b.dataset.rmSaved != null) { storeSaved(loadSaved().filter((x) => x.id !== b.dataset.rmSaved)); if (current === b.dataset.rmSaved) { current = null; document.getElementById("st-new").hidden = true; } }
    else if (b.id === "st-ova") {
      const p = Math.max(2, Math.min(400, parseInt(document.getElementById("st-ovp").value, 10) || 20));
      if (cfg.overlays.length < 6) cfg.overlays.push({ t: document.getElementById("st-ovt").value, p });
      OVS = series();
    } else return;
    renderLists(); draw();
  });
  side.addEventListener("change", (e) => {
    const p = e.target.dataset.pane; if (!p) return;
    cfg.panes = cfg.panes.filter((x) => x !== p);
    if (e.target.checked) cfg.panes.push(p);
    cfg.panes.sort((a, b) => ["volume", "rsi", "macd"].indexOf(a) - ["volume", "rsi", "macd"].indexOf(b));
    draw();
  });
  // compare search
  const cq = document.getElementById("st-cq"), cs = document.getElementById("st-cs");
  let cseq = 0, citems = [];
  cq.addEventListener("input", async () => {
    const my = ++cseq; const items = await search(cq.value);
    if (my !== cseq) return;
    citems = items.slice(0, 6);
    cs.innerHTML = citems.map(({ c, r }, k) => `<li data-k="${k}">${logo(c, r)}<b>${esc(r.s)}</b><span>${esc(c === "commodities" || c === "indices" ? term(r.n) : r.n)}</span></li>`).join("");
    cs.hidden = !citems.length;
  });
  cs.addEventListener("mousedown", async (e) => {
    const li = e.target.closest("li"); if (!li) return;
    e.preventDefault();
    const { c, r } = citems[+li.dataset.k];
    const route = c === "crypto" ? `c:${r.id}` : r.spot ? `m:${r.id}` : `s:${r.s}`;
    if (cfg.compare.length < 4 && !cfg.compare.some((x) => x.route === route) && r.s !== d.symbol) {
      cfg.compare.push({ route, label: r.s });
      await loadCompare(cfg.compare[cfg.compare.length - 1]);
    }
    cq.value = ""; cs.hidden = true; renderLists(); draw();
  });
  cq.addEventListener("blur", () => setTimeout(() => { cs.hidden = true; }, 120));

  // toolbar
  app.querySelectorAll(".st-bar .ranges button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll(".st-bar .ranges button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    setRange(b.dataset.r); draw();
  }));
  app.querySelectorAll(".st-type button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll(".st-type button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    cfg.type = b.dataset.t; draw();
  }));
  app.querySelectorAll(".st-tools button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll(".st-tools button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    tool = b.dataset.tool; pending = null; cv.dataset.tool = tool; draw();
  }));
  document.getElementById("st-log").addEventListener("change", (e) => { cfg.log = e.target.checked; draw(); });
  document.getElementById("st-clear").addEventListener("click", () => { cfg.drawings = []; pending = null; draw(); });

  // saving
  const nameEl = document.getElementById("st-name");
  function save(asNew) {
    const list = loadSaved();
    const name = nameEl.value.trim() || `${d.symbol} · ${fmtDate(new Date().toISOString().slice(0, 10))}`;
    nameEl.value = name;
    const entry = { id: asNew || !current ? "c" + Date.now().toString(36) : current, name, href, sym: d.symbol, saved: new Date().toISOString(), cfg: JSON.parse(JSON.stringify(cfg)) };
    const k = list.findIndex((x) => x.id === entry.id);
    if (k >= 0) list[k] = entry; else list.unshift(entry);
    if (!storeSaved(list.slice(0, 100))) { nameEl.setCustomValidity(t("cs.storeFail")); nameEl.reportValidity(); return; }
    current = entry.id;
    document.getElementById("st-new").hidden = false;
    const btn = document.getElementById("st-save");
    btn.textContent = t("cs.savedOk"); setTimeout(() => { btn.textContent = t("cs.save"); }, 1400);
    renderLists();
  }
  document.getElementById("st-save").addEventListener("click", () => save(false));
  document.getElementById("st-new").addEventListener("click", () => save(true));
  document.getElementById("st-png").addEventListener("click", () => {
    hover = null; draw();
    const a = document.createElement("a");
    a.href = cv.toDataURL("image/png");
    a.download = `${d.symbol}-${dates[i1]}.png`;
    document.body.appendChild(a); a.click(); a.remove();
  });

  for (const c of cfg.compare) await loadCompare(c);
  draw();
  let rt;
  window.onresize = () => { clearTimeout(rt); rt = setTimeout(draw, 120); };
  new MutationObserver((m, obs) => { if (!document.body.contains(cv)) obs.disconnect(); else draw(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}

const hrefFor = (kind, id) => `#/${kind}/${id}`;
