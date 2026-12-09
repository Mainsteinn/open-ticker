"use strict";
// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker

// Tools: screener, side-by-side comparison, price alerts, earnings
// and dividend calendar, the tools menu and the installable app (PWA).
// Everything personal is stored only in this browser's local storage.

const ALERT_KEY = "openticker.alerts";
const CMP_LINE = ["#1c5aa6", "#e0662b", "#16a085", "#8e44ad"];

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const parseQuery = (q) => Object.fromEntries((q || "").split("&").filter(Boolean).map((kv) => { const [k, v = ""] = kv.split("="); return [decodeURIComponent(k), decodeURIComponent(v)]; }));

// Every list row by its key (s:AAPL, c:bitcoin, m:XAU).
async function rowMap() {
  const all = await Promise.all([...Object.keys(CLASSES), "indices"].map(async (c) => (await loadList(c)).map((r) => [keyOf(c, r), [c, r]])));
  return new Map(all.flat());
}
const keyRoute = (key) => { const [k, ...rest] = key.split(":"); return [k, rest.join(":")]; };
const keyHref = (key) => { const [k, id] = keyRoute(key); return `#/${k}/${encodeURIComponent(id)}`; };
const pickKey = (c, r) => keyOf(c, r);

// A small symbol picker built on the site search.
function picker(el, onPick, placeholder) {
  el.innerHTML = `<div class="pk"><input type="search" autocomplete="off" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"><ul class="st-sug" hidden></ul></div>`;
  const inp = el.querySelector("input"), ul = el.querySelector("ul");
  let items = [], seq = 0;
  inp.addEventListener("input", async () => {
    const my = ++seq, res = await search(inp.value);
    if (my !== seq) return;
    items = res.slice(0, 7);
    ul.innerHTML = items.map(({ c, r }, i) => `<li data-i="${i}">${logo(c, r)}<b>${esc(r.s)}</b><span>${esc(c === "commodities" || c === "indices" ? term(r.n) : r.n)}</span></li>`).join("");
    ul.hidden = !items.length;
  });
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && items[0]) { e.preventDefault(); ul.hidden = true; onPick(items[0].c, items[0].r); inp.value = ""; } });
  ul.addEventListener("mousedown", (e) => {
    const li = e.target.closest("li"); if (!li) return;
    e.preventDefault();
    const { c, r } = items[+li.dataset.i];
    ul.hidden = true; inp.value = "";
    onPick(c, r);
  });
  inp.addEventListener("blur", () => setTimeout(() => { ul.hidden = true; }, 120));
  return inp;
}

function toolHead(title, sub) {
  return `<section class="hero tool-hero">${heroHead(title, "")}</section>`;
}

// ------------------------------------------------------------ screener

const SCREENS = {
  oversold: (x) => x.r != null && x.r < 30,
  overbought: (x) => x.r != null && x.r > 70,
  above200: (x) => x.a200 != null && x.a200 > 0,
  below200: (x) => x.a200 != null && x.a200 < 0,
  above50: (x) => x.a50 != null && x.a50 > 0,
  golden: (x) => x.gx === 1,
  death: (x) => x.gx === -1,
  nearHigh: (x) => x.h != null && x.h >= -0.03,
  nearLow: (x) => x.l != null && x.l <= 0.03,
  highVol: (x) => x.vo != null && x.vo >= 0.6,
  lowVol: (x) => x.vo != null && x.vo <= 0.2,
};
const SCREEN_STATE = { c: "stocks", on: ["oversold"], size: 2, sort: "r", dir: 1 };

async function renderScreener() {
  setTab(null);
  document.title = `${t("tl.screener")} · Open Ticker`;
  app.innerHTML = `${toolHead(t("tl.screener"), t("sc.sub"))}
    <div class="sc-bar">
      <div class="ranges" role="group" aria-label="${t("sc.class")}">${["stocks", "etfs", "crypto"].map((c) => `<button data-c="${c}" aria-pressed="${SCREEN_STATE.c === c}">${t("tab." + c)}</button>`).join("")}</div>
      <label class="lf-f sc-size"><span>${t("lf.minVol")}</span><select id="sc-size">${SIZE_STEPS.map((v, i) => `<option value="${i}" ${SCREEN_STATE.size === i ? "selected" : ""}>${i ? "≥ $" + fmtBig(v) : t("lf.any")}</option>`).join("")}</select></label>
    </div>
    <div class="lf-presets sc-presets" role="group" aria-label="${t("sc.presets")}">${Object.keys(SCREENS).map((k) => `<button type="button" data-s="${k}" aria-pressed="${SCREEN_STATE.on.includes(k)}">${t("sc." + k)}</button>`).join("")}</div>
    <p class="muted sc-hint">${t("sc.hint")}</p>
    <section class="block"><div class="block-head"><h2>${t("sc.results")} <span class="count num" id="sc-count"></span></h2></div><div id="sc-table"></div></section>
    <p class="note">${t("sc.note")}</p>`;
  let shown = PAGE;
  const draw = async () => {
    const c = SCREEN_STATE.c, rows = await loadList(c);
    const size = (r) => (c === "crypto" ? r.m : (r.p || 0) * (r.v || 0)) || 0;
    const box = document.getElementById("sc-table");
    if (!rows.some((r) => r.x)) { box.innerHTML = `<p class="empty">${t("sc.pending")}</p>`; document.getElementById("sc-count").textContent = ""; return; }
    let list = rows.filter((r) => r.x && size(r) >= SIZE_STEPS[SCREEN_STATE.size] && SCREEN_STATE.on.every((k) => SCREENS[k](r.x)));
    const val = (r) => (SCREEN_STATE.sort === "s" ? r.s : SCREEN_STATE.sort === "p" ? r.p : SCREEN_STATE.sort === "c" ? r.c : r.x[SCREEN_STATE.sort]);
    list.sort((a, b) => { const x = val(a), y = val(b); if (x == null) return 1; if (y == null) return -1; return (typeof x === "string" ? x.localeCompare(y) : x - y) * SCREEN_STATE.dir; });
    document.getElementById("sc-count").textContent = fmtInt(list.length);
    const cols = [["s", t("col.name")], ["p", t("col.price")], ["c", t("col.day")], ["r", "RSI 14"], ["a200", t("sc.vs200")], ["h", t("sc.fromHigh")], ["vo", t("sc.vol")]];
    box.innerHTML = list.length ? `<div class="scroll"><table><thead><tr>${cols.map(([k, l]) => `<th data-k="${k}" class="${k === SCREEN_STATE.sort ? "sorted" : ""}">${l}${k === SCREEN_STATE.sort ? (SCREEN_STATE.dir > 0 ? " ↑" : " ↓") : ""}</th>`).join("")}</tr></thead>
      <tbody>${list.slice(0, shown).map((r) => `<tr data-h="${hrefOf(c, r)}">
        <td><span class="id">${logo(c, r)}<span><b>${esc(r.s)}</b><span class="sub">${esc(r.n)}</span></span></span></td>
        <td class="num">$${fmtPrice(r.p)}</td><td class="num">${chg(r.c)}</td>
        <td class="num"><span class="rsi ${r.x.r < 30 ? "lo" : r.x.r > 70 ? "hi" : ""}">${r.x.r == null ? "–" : fmtNum(r.x.r, 1)}</span></td>
        <td class="num ${cls(r.x.a200)}">${r.x.a200 == null ? "–" : fmtPct(r.x.a200)}</td>
        <td class="num">${r.x.h == null ? "–" : fmtPct(r.x.h)}</td>
        <td class="num">${r.x.vo == null ? "–" : fmtPct(r.x.vo, false)}</td></tr>`).join("")}</tbody></table></div>
      ${list.length > shown ? `<button class="more">${t("more", { n: fmtInt(list.length - shown) })}</button>` : ""}` : `<p class="empty">${t("lf.none")}</p>`;
    box.querySelectorAll("th[data-k]").forEach((th) => th.addEventListener("click", () => {
      if (SCREEN_STATE.sort === th.dataset.k) SCREEN_STATE.dir = -SCREEN_STATE.dir; else { SCREEN_STATE.sort = th.dataset.k; SCREEN_STATE.dir = th.dataset.k === "s" ? 1 : -1; }
      draw();
    }));
    box.querySelectorAll("tr[data-h]").forEach((tr) => tr.addEventListener("click", () => { location.hash = tr.dataset.h; }));
    box.querySelector(".more")?.addEventListener("click", () => { shown += PAGE * 2; draw(); });
  };
  app.querySelectorAll(".sc-bar [data-c]").forEach((b) => b.addEventListener("click", () => {
    SCREEN_STATE.c = b.dataset.c; app.querySelectorAll(".sc-bar [data-c]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    if (b.dataset.c === "crypto" && SCREEN_STATE.size < 3) SCREEN_STATE.size = 0;
    document.getElementById("sc-size").value = SCREEN_STATE.size; shown = PAGE; draw();
  }));
  document.getElementById("sc-size").addEventListener("change", (e) => { SCREEN_STATE.size = +e.target.value; shown = PAGE; draw(); });
  app.querySelectorAll(".sc-presets button").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.s, on = SCREEN_STATE.on.includes(k);
    SCREEN_STATE.on = on ? SCREEN_STATE.on.filter((x) => x !== k) : [...SCREEN_STATE.on, k];
    b.setAttribute("aria-pressed", String(!on)); shown = PAGE; draw();
  }));
  draw();
}

// ------------------------------------------------------------ side-by-side comparison

async function renderCompare(query) {
  setTab(null);
  document.title = `${t("tl.compare")} · Open Ticker`;
  let keys = (query || "").split(",").map(decodeURIComponent).filter((k) => /^[scm]:.+/.test(k)).slice(0, 4);
  let range = 366;
  const docs = new Map();
  app.innerHTML = `${toolHead(t("tl.compare"), t("cp.sub"))}
    <div class="cp-bar"><div class="cp-chips" id="cp-chips"></div><div class="cp-add" id="cp-add"></div></div>
    <section class="card cp-chart-card">
      <div class="block-head"><h2>${t("cp.perf")}</h2>
        <div class="ranges" role="group" aria-label="${t("chartRange")}">${[["1M", 31], ["3M", 92], ["YTD", "ytd"], ["1Y", 366], ["2Y", 731]].map(([k, v]) => `<button data-r="${k}" data-v="${v}" aria-pressed="${v === range}">${t("r." + k)}</button>`).join("")}</div></div>
      <div class="cp-chart" id="cp-chart"></div><div class="cp-legend" id="cp-legend"></div>
    </section>
    <section class="block"><h2>${t("cp.metrics")}</h2><div id="cp-table"></div></section>
    <p class="note">${t("ta.note")}</p>`;
  const sync = () => history.replaceState(null, "", `#/compare?${keys.map(encodeURIComponent).join(",")}`);
  const load = async (k) => {
    if (docs.has(k)) return;
    const [kind, id] = keyRoute(k);
    try { docs.set(k, await getJSON(`data/${docPath(kind, id)}.json`)); } catch { docs.set(k, null); }
  };
  const add = picker(document.getElementById("cp-add"), async (c, r) => {
    const k = pickKey(c, r);
    if (keys.includes(k) || keys.length >= 4) return;
    keys.push(k); sync(); await load(k); draw();
  }, t("cp.add"));
  const metric = (d) => {
    const c = d.prices.map((p) => p[1]).filter((v) => v > 0), last = c[c.length - 1];
    const ta = technicals(d);
    let verdict = null;
    if (ta) { const r = ta.score / (ta.rows.length || 1); verdict = r >= 0.5 ? "strongBull" : r > 0.15 ? "bull" : r <= -0.5 ? "strongBear" : r < -0.15 ? "bear" : "neutral"; }
    const rets = c.slice(-31).map((v, i, a) => (i ? Math.log(v / a[i - 1]) : null)).slice(1);
    const mean = rets.reduce((s, v) => s + v, 0) / (rets.length || 1);
    const vol = rets.length > 2 ? Math.sqrt(rets.reduce((s, v) => s + (v - mean) ** 2, 0) / (rets.length - 1)) * Math.sqrt(d.type === "crypto" ? 365 : 252) : null;
    const yr = c.slice(-252); let peak = yr[0], dd = 0; for (const v of yr) { peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
    const at = (arr) => arr[arr.length - 1];
    const avgVol = d.prices.slice(-20).reduce((s, p) => s + (p[2] || 0), 0) / Math.min(20, d.prices.length || 1);
    return {
      price: last, day: d.changePct, w: periodReturn(d.prices, 7), m: periodReturn(d.prices, 31), q: periodReturn(d.prices, 92),
      ytd: periodReturn(d.prices, "ytd"), y: periodReturn(d.prices, 366), hi: d.high52 ? last / d.high52 - 1 : null,
      vol, dd, rsi: rsi(c, 14), a50: c.length >= 50 ? last / at(sma(c, 50)) - 1 : null, a200: c.length >= 200 ? last / at(sma(c, 200)) - 1 : null,
      verdict, cap: d.marketCap || null, avgVol: avgVol || null, cur: d.type === "index" ? "" : "$",
    };
  };
  const draw = () => {
    document.getElementById("cp-chips").innerHTML = keys.map((k, i) => { const d = docs.get(k); return `<span class="cp-chip" style="--c:${CMP_LINE[i]}"><i></i><a href="${keyHref(k)}">${esc(d ? d.symbol : keyRoute(k)[1])}</a><button data-rm="${i}" aria-label="${t("cs.remove")}">×</button></span>`; }).join("") || `<span class="muted">${t("cp.empty")}</span>`;
    add.disabled = keys.length >= 4;
    const valid = keys.map((k, i) => [k, docs.get(k), CMP_LINE[i]]).filter(([, d]) => d && d.prices.length > 1);
    // normalised performance chart
    const el = document.getElementById("cp-chart"), W = el.clientWidth || 800, H = el.clientHeight || 300, pad = 12;
    const series = valid.map(([k, d, col]) => {
      const pts = sliceRange(d.prices, range);
      const base = pts[0] ? pts[0][1] : null;
      return { k, d, col, pts: pts.map((p) => [new Date(p[0] + "T00:00:00Z").getTime(), base ? p[1] / base - 1 : 0]) };
    }).filter((s) => s.pts.length > 1);
    if (series.length) {
      const t0 = Math.min(...series.map((s) => s.pts[0][0])), t1 = Math.max(...series.map((s) => s.pts[s.pts.length - 1][0]));
      const all = series.flatMap((s) => s.pts.map((p) => p[1]));
      const lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = hi - lo || 0.01;
      const x = (tt) => ((tt - t0) / (t1 - t0 || 1)) * (W - 56), y = (v) => pad + (1 - (v - lo) / span) * (H - pad * 2);
      const ticks = niceTicksPct(lo, hi);
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("cp.perf")}">
        ${ticks.map((v) => `<line class="cp-grid${v === 0 ? " zero" : ""}" x1="0" x2="${W - 56}" y1="${y(v)}" y2="${y(v)}"/><text class="cp-ax" x="${W - 50}" y="${y(v) + 4}">${fmtPct(v)}</text>`).join("")}
        ${series.map((s) => `<path d="${s.pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("")}" fill="none" stroke="${s.col}" stroke-width="2" stroke-linejoin="round"/>`).join("")}
      </svg>`;
      document.getElementById("cp-legend").innerHTML = series.map((s) => { const v = s.pts[s.pts.length - 1][1]; return `<span><i style="background:${s.col}"></i><b>${esc(s.d.symbol)}</b> <span class="${cls(v)}">${fmtPct(v)}</span></span>`; }).join("");
    } else { el.innerHTML = `<p class="empty">${t("cp.empty")}</p>`; document.getElementById("cp-legend").innerHTML = ""; }
    // metrics table
    const ms = valid.map(([k, d, col]) => [k, d, col, metric(d)]);
    const best = (key, dir = 1) => { const vs = ms.map((m) => m[3][key]).filter((v) => v != null); return vs.length > 1 ? (dir > 0 ? Math.max(...vs) : Math.min(...vs)) : null; };
    const ROWS = [
      ["price", t("lastPrice"), (m) => m.cur + fmtPrice(m.price)],
      ["day", t("dayChange"), (m) => chg(m.day), 1], ["w", t("s.1w"), (m) => chg(m.w), 1], ["m", t("s.1m"), (m) => chg(m.m), 1],
      ["q", t("s.3m"), (m) => chg(m.q), 1], ["ytd", t("s.ytd"), (m) => chg(m.ytd), 1], ["y", t("s.1y"), (m) => chg(m.y), 1],
      ["hi", t("s.fromHi"), (m) => (m.hi == null ? "–" : fmtPct(m.hi)), 1],
      ["vol", t("ta.vol"), (m) => (m.vol == null ? "–" : fmtPct(m.vol, false)), -1],
      ["dd", t("ta.dd"), (m) => fmtPct(m.dd), 1],
      ["rsi", "RSI 14", (m) => (m.rsi == null ? "–" : fmtNum(m.rsi, 1))],
      ["a50", t("cp.vs50"), (m) => (m.a50 == null ? "–" : `<span class="${cls(m.a50)}">${fmtPct(m.a50)}</span>`)],
      ["a200", t("sc.vs200"), (m) => (m.a200 == null ? "–" : `<span class="${cls(m.a200)}">${fmtPct(m.a200)}</span>`)],
      ["verdict", t("ta.summary"), (m) => (m.verdict ? `<b class="verdict ${m.verdict}">${t("ta." + m.verdict)}</b>` : "–")],
      ["cap", t("s.mcap"), (m) => (m.cap ? "$" + fmtBig(m.cap) : "–")],
      ["avgVol", t("s.avgVol"), (m) => (m.avgVol ? fmtBig(m.avgVol) : "–")],
    ].filter(([k]) => ms.some((m) => m[3][k] != null));
    document.getElementById("cp-table").innerHTML = ms.length ? `<div class="scroll"><table class="cp-t"><thead><tr><th></th>${ms.map(([k, d, col]) => `<th><span class="cp-th" style="--c:${col}"><i></i>${esc(d.symbol)}</span></th>`).join("")}</tr></thead>
      <tbody>${ROWS.map(([key, label, f, dir]) => { const b = dir ? best(key, dir) : null; return `<tr><td>${label}</td>${ms.map((m) => `<td class="num${b != null && m[3][key] === b ? " best" : ""}">${f(m[3])}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>` : "";
    document.querySelectorAll("#cp-chips [data-rm]").forEach((b) => b.addEventListener("click", () => { keys.splice(+b.dataset.rm, 1); sync(); draw(); }));
  };
  app.querySelectorAll(".cp-chart-card .ranges button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll(".cp-chart-card .ranges button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    range = b.dataset.v === "ytd" ? "ytd" : +b.dataset.v; draw();
  }));
  await Promise.all(keys.map(load));
  draw();
  let rt; window.onresize = () => { clearTimeout(rt); rt = setTimeout(draw, 150); };
}

function niceTicksPct(lo, hi) {
  const span = hi - lo || 0.01, raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= 5) || raw;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < 1e-9 ? 0 : v);
  return out;
}

function alertBox(msg) {
  const el = document.createElement("div");
  el.className = "toast"; el.setAttribute("role", "status"); el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("out"), 5000);
  setTimeout(() => el.remove(), 5600);
}

// ------------------------------------------------------------ price alerts

async function renderAlerts(query) {
  setTab(null);
  document.title = `${t("tl.alerts")} · Open Ticker`;
  const q = parseQuery(query);
  const map = await rowMap();
  const perm = () => ("Notification" in window ? Notification.permission : "unsupported");
  app.innerHTML = `${toolHead(t("tl.alerts"), t("al.sub"))}
    <div class="cols">
      <div><section class="block"><h2>${t("al.list")}</h2><div id="al-list"></div></section></div>
      <aside class="side"><section class="card pf-form">
        <h2>${t("al.new")}</h2>
        <div id="al-pick"></div>
        <div class="pf-sel" id="al-sel"><span class="muted">${t("al.pick")}</span></div>
        <label class="lf-f"><span>${t("al.when")}</span><select id="al-op"><option value="above">${t("al.above")}</option><option value="below">${t("al.below")}</option></select></label>
        <label class="lf-f"><span>${t("al.price")}</span><input type="number" step="any" min="0" id="al-v" inputmode="decimal"></label>
        <button type="button" class="watch" id="al-save" disabled>${t("al.create")}</button>
        <div class="al-perm" id="al-perm"></div>
        <p class="muted pf-note">${t("al.note")}</p>
      </section></aside>
    </div>`;
  let sel = null;
  const selEl = document.getElementById("al-sel"), save = document.getElementById("al-save");
  const choose = (key, price) => {
    const hit = map.get(key); if (!hit) return;
    const [c, r] = hit; sel = key;
    selEl.innerHTML = `${logo(c, r)}<b>${esc(r.s)}</b><span class="muted">${t("lastPrice")}: ${r.g === "Index" ? "" : "$"}${fmtPrice(r.p)}</span>`;
    document.getElementById("al-v").value = price || (r.p != null ? +(r.p * 1.05).toPrecision(6) : "");
    save.disabled = false;
  };
  picker(document.getElementById("al-pick"), (c, r) => choose(pickKey(c, r)), t("al.search"));
  if (q.add) choose(q.add, q.p);
  const permBox = () => {
    const p = perm(), box = document.getElementById("al-perm");
    box.innerHTML = p === "granted" ? `<span class="pill pos">${t("al.permOn")}</span>` : p === "denied" ? `<span class="pill neg">${t("al.permDenied")}</span>`
      : p === "unsupported" ? `<span class="muted">${t("al.permNone")}</span>` : `<button type="button" class="more st-btn" id="al-ask">${t("al.permAsk")}</button>`;
    document.getElementById("al-ask")?.addEventListener("click", async () => { await Notification.requestPermission(); permBox(); });
  };
  permBox();
  save.addEventListener("click", async () => {
    const v = parseFloat(document.getElementById("al-v").value);
    if (!sel || !(v > 0)) return;
    const op = document.getElementById("al-op").value, now = map.get(sel)?.[1].p;
    if (now != null && ((op === "above" && now >= v) || (op === "below" && now <= v))) { alertBox(t("al.already")); return; }
    const list = store.get(ALERT_KEY);
    list.push({ id: uid(), key: sel, op, v, at: new Date().toISOString(), hit: null });
    store.set(ALERT_KEY, list);
    if (perm() === "default") { await Notification.requestPermission(); permBox(); }
    draw(); checkAlerts();
  });
  const draw = () => {
    const list = store.get(ALERT_KEY);
    document.getElementById("al-list").innerHTML = list.length ? `<ul class="al-ul">${list.map((a) => {
      const hit = map.get(a.key), r = hit ? hit[1] : { s: keyRoute(a.key)[1] }, c = hit ? hit[0] : "stocks";
      const cur = r.g === "Index" ? "" : "$", dist = r.p ? a.v / r.p - 1 : null;
      return `<li class="${a.hit ? "hit" : ""}"><a class="id" href="${keyHref(a.key)}">${logo(c, r)}<b>${esc(r.s)}</b></a>
        <span>${t(a.op === "above" ? "al.above" : "al.below")} <b class="num">${cur}${fmtPrice(a.v)}</b></span>
        <span class="muted">${a.hit ? t("al.hitOn", { d: fmtDate(a.hit.slice(0, 10)), p: cur + fmtPrice(a.hp) }) : r.p != null ? `${t("lastPrice")}: ${cur}${fmtPrice(r.p)} · ${t("al.away", { p: fmtPct(Math.abs(dist), false) })}` : ""}</span>
        <span class="pill ${a.hit ? "pos" : "neu"}">${t(a.hit ? "al.triggered" : "al.active")}</span>
        <button type="button" class="lp-x" data-rm="${a.id}" aria-label="${t("cs.remove")}">×</button></li>`; }).join("")}</ul>` : `<p class="empty">${t("al.empty")}</p>`;
    app.querySelectorAll("#al-list [data-rm]").forEach((b) => b.addEventListener("click", () => { store.set(ALERT_KEY, store.get(ALERT_KEY).filter((a) => a.id !== b.dataset.rm)); draw(); }));
  };
  draw();
  window.addEventListener("openticker:alerts", draw, { once: true });
}

// Checks alerts against the latest prices while the site is open.
let alertGen = null;
async function checkAlerts() {
  const list = store.get(ALERT_KEY);
  if (!list.some((a) => !a.hit)) return;
  try {
    const idx = await getJSON("data/index.json");
    if (alertGen && idx.generated !== alertGen) { for (const k of Object.keys(LISTS)) delete LISTS[k]; INDEX = idx; }
    alertGen = idx.generated;
  } catch { return; }
  const map = await rowMap();
  let fired = 0;
  for (const a of list) {
    if (a.hit) continue;
    const hit = map.get(a.key); if (!hit || hit[1].p == null) continue;
    const p = hit[1].p;
    if ((a.op === "above" && p >= a.v) || (a.op === "below" && p <= a.v)) {
      a.hit = new Date().toISOString(); a.hp = p; fired++;
      const cur = hit[1].g === "Index" ? "" : "$";
      const msg = t("al.msg", { s: hit[1].s, op: t(a.op === "above" ? "al.above" : "al.below").toLowerCase(), v: cur + fmtPrice(a.v), p: cur + fmtPrice(p) });
      if ("Notification" in window && Notification.permission === "granted") {
        try {
          const reg = await navigator.serviceWorker?.getRegistration?.();
          if (reg) reg.showNotification("Open Ticker", { body: msg, icon: "icons/icon-192.png", tag: a.id, data: { url: keyHref(a.key) } });
          else new Notification("Open Ticker", { body: msg, icon: "icons/icon-192.png", tag: a.id });
        } catch { alertBox(msg); }
      } else alertBox(msg);
    }
  }
  if (fired) { store.set(ALERT_KEY, list); window.dispatchEvent(new Event("openticker:alerts")); }
}
setInterval(checkAlerts, 15 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkAlerts(); });

// ------------------------------------------------------------ calendar

let CAL = null;
const loadCalendar = async () => (CAL = CAL || await getJSON("data/calendar.json").catch(() => null));
const CAL_STATE = { tab: "earnings", mine: false, q: "" };

async function renderCalendar(query) {
  setTab(null);
  document.title = `${t("tl.calendar")} · Open Ticker`;
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  if (query === "economy") CAL_STATE.tab = "economy";
  const [cal, map, macro] = await Promise.all([loadCalendar(), rowMap(), loadMacro()]);
  app.innerHTML = `${toolHead(t("tl.calendar"), t("ca.sub"))}
    <div class="sc-bar">
      <div class="ranges" role="group">${["earnings", "dividends", "economy"].map((k) => `<button data-t="${k}" aria-pressed="${CAL_STATE.tab === k}">${t("ca." + k)}</button>`).join("")}</div>
      <div class="lf-tools"><input type="search" id="ca-q" aria-label="${t("lf.search")}" placeholder="${t("lf.search")}" value="${esc(CAL_STATE.q)}"><label class="lf-f lf-chk"><input type="checkbox" id="ca-mine" ${CAL_STATE.mine ? "checked" : ""}> ${t("ca.mine")}</label></div>
    </div>
    <div id="ca-list"></div><p class="note">${t("ca.note")}</p>`;
  const draw = () => {
    const box = document.getElementById("ca-list");
    app.querySelector(".sc-bar").dataset.tab = CAL_STATE.tab;
    app.querySelector(".note").textContent = t(CAL_STATE.tab === "economy" ? "mc.src" : "ca.note");
    if (CAL_STATE.tab === "economy") {
      const today = new Date().toISOString().slice(0, 10), ev = (macro?.events || []).filter((e) => e[0] >= today);
      const days = new Map(); for (const e of ev) { if (!days.has(e[0])) days.set(e[0], []); days.get(e[0]).push(e[1]); }
      box.innerHTML = ev.length ? [...days].map(([d, ks]) => `<section class="ca-day"><h3>${new Date(d + "T12:00:00Z").toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" })}</h3>
        <ul class="mc-events">${ks.map((k) => `<li><span>${t("ev." + k)}</span><small class="muted">${t("ev." + k + ".d")}</small></li>`).join("")}</ul></section>`).join("")
        : `<p class="empty">${t("ca.none")}</p>`;
      return;
    }
    if (!cal) { box.innerHTML = `<p class="empty">${t("ca.pending")}</p>`; return; }
    const mine = new Set(getWatch());
    const qq = CAL_STATE.q.trim().toUpperCase();
    const rows = (CAL_STATE.tab === "earnings" ? cal.earnings : cal.dividends) || [];
    const list = rows.filter((r) => (!CAL_STATE.mine || mine.has(`s:${r[1]}`)) && (!qq || r[1].includes(qq) || (map.get(`s:${r[1]}`)?.[1].n || "").toUpperCase().includes(qq)));
    if (!list.length) { box.innerHTML = `<p class="empty">${t("ca.none")}</p>`; return; }
    const byDay = new Map(); for (const r of list) { if (!byDay.has(r[0])) byDay.set(r[0], []); byDay.get(r[0]).push(r); }
    const size = (r) => { const h = map.get(`s:${r[1]}`); return h ? (h[1].p || 0) * (h[1].v || 0) : 0; };
    let budget = 600;
    box.innerHTML = [...byDay].map(([d, rs]) => {
      if (budget <= 0) return "";
      rs.sort((a, b) => size(b) - size(a));
      const show = rs.slice(0, Math.max(0, budget)); budget -= show.length;
      return `<section class="ca-day"><h3>${new Date(d + "T12:00:00Z").toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" })} <span class="count">${fmtInt(rs.length)}</span></h3>
        <ul class="rows ca-rows">${show.map((r) => {
          const h = map.get(`s:${r[1]}`), c = h ? h[0] : "stocks", row = h ? h[1] : { s: r[1], n: "" };
          const right = CAL_STATE.tab === "earnings"
            ? `<span class="ca-meta">${r[2] ? `<span class="pill neu">${t(r[2] === "pre-market" ? "ca.bmo" : r[2] === "post-market" ? "ca.amc" : "ca.tbd")}</span>` : ""}${r[3] != null ? `<small class="muted">${t("ca.est")}: $${fmtNum(r[3], 2)}</small>` : ""}</span>`
            : `<span class="ca-meta"><b class="num">$${fmtNum(r[3], r[3] < 0.1 ? 4 : 2)}</b><small class="muted">${r[2] ? t("ca.pay", { d: fmtDate(r[2]) }) : ""}${r[4] ? ` · ${t("ca.f" + r[4]) !== "ca.f" + r[4] ? t("ca.f" + r[4]) : ""}` : ""}</small></span>`;
          return `<li><a href="#/s/${encodeURIComponent(r[1])}" data-lp>${logo(c, row)}<span class="who"><b>${esc(r[1])}</b><small>${esc(row.n || "")}</small></span>${right}</a></li>`;
        }).join("")}</ul></section>`;
    }).join("");
  };
  app.querySelectorAll(".sc-bar [data-t]").forEach((b) => b.addEventListener("click", () => {
    CAL_STATE.tab = b.dataset.t; app.querySelectorAll(".sc-bar [data-t]").forEach((o) => o.setAttribute("aria-pressed", String(o === b))); draw();
  }));
  document.getElementById("ca-q").addEventListener("input", (e) => { CAL_STATE.q = e.target.value; draw(); });
  document.getElementById("ca-mine").addEventListener("change", (e) => { CAL_STATE.mine = e.target.checked; draw(); });
  draw();
}

// ------------------------------------------------------------ macro economy

let MACRO = null;
const loadMacro = async () => (MACRO = MACRO || await getJSON("data/macro.json").catch(() => null));
const MACRO_GROUPS = [["rates", ["fedfunds", "y2", "y10", "curve", "mortgage"]], ["inflation", ["cpi", "corecpi", "corepce"]],
  ["labor", ["unrate", "payrolls", "claims", "gdp"]]];
// Treasury yields by maturity, for the yield curve: [series key, label, years]
const CURVE = [["y3m", "3M", 0.25], ["y1", "1Y", 1], ["y2", "2Y", 2], ["y5", "5Y", 5], ["y10", "10Y", 10], ["y30", "30Y", 30]];

// The Treasury yield curve now, a month ago and a year ago.
function curveChart(by) {
  const at = (k, back) => {
    const h = by.get(k)?.h;
    if (!h?.length) return null;
    if (!back) return h.at(-1)[1];
    const when = new Date(Date.parse(h.at(-1)[0]) - back * 864e5).toISOString().slice(0, 10);
    const p = h.filter((x) => x[0] <= when).at(-1);
    return p ? p[1] : null;
  };
  const pts = CURVE.filter(([k]) => by.has(k));
  if (pts.length < 4) return "";
  const lines = [[0, "mc.cNow", "var(--s1)"], [30, "mc.cMonth", "var(--s2)"], [365, "mc.cYear", "var(--muted)"]]
    .map(([back, label, col]) => ({ label, col, v: pts.map(([k]) => at(k, back)) })).filter((l) => l.v.filter((v) => v != null).length >= 3);
  const all = lines.flatMap((l) => l.v).filter((v) => v != null);
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.15 || 0.2; lo -= pad; hi += pad;
  const W = 640, H = 230, L = 40, R = 12, T = 12, B = 26;
  // Maturities on a square-root scale, so the short end is not squeezed together.
  const sx = (yrs) => L + (Math.sqrt(yrs) - Math.sqrt(0.25)) / (Math.sqrt(30) - Math.sqrt(0.25)) * (W - L - R);
  const sy = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) / 3) * i);
  return `<svg class="rl" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("mc.curveT")}">
    ${ticks.map((v) => `<line class="rl-grid" x1="${L}" x2="${W - R}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/><text class="rl-tick" x="${L - 6}" y="${(sy(v) + 3.5).toFixed(1)}">${fmtNum(v, 2)}%</text>`).join("")}
    ${pts.map(([, lab, yrs]) => `<text class="rl-tick mid" x="${sx(yrs).toFixed(1)}" y="${H - 6}">${lab}</text>`).join("")}
    ${lines.map((l) => `<path class="rl-line" style="stroke:${l.col}" d="${l.v.map((v, i) => v == null ? "" : `${i && l.v[i - 1] != null ? "L" : "M"}${sx(pts[i][2]).toFixed(1)},${sy(v).toFixed(1)}`).join("")}"/>
      ${l.v.map((v, i) => v == null ? "" : `<circle cx="${sx(pts[i][2]).toFixed(1)}" cy="${sy(v).toFixed(1)}" r="3" style="fill:${l.col}"/>`).join("")}`).join("")}
  </svg>
  <ul class="rl-legend">${lines.map((l) => `<li><i style="background:${l.col}"></i>${t(l.label)}</li>`).join("")}</ul>`;
}
const MACRO_STATE = { range: "5Y" };
const fmtMacro = (v, u) => v == null ? "–" : u === "k" ? `${fmtNum(v, Math.abs(v) >= 100 ? 0 : 1)}K` : u === "pp" ? `${v > 0 ? "+" : ""}${fmtNum(v, 2)}` : `${fmtNum(v, 2)}%`;

function macroChart(h, u) {
  if (h.length < 2) return "";
  const W = 300, H = 72, vals = h.map((p) => p[1]);
  const lo = Math.min(...vals, u === "pp" || u === "k" ? 0 : Infinity), hi = Math.max(...vals), span = hi - lo || 1;
  const x = (i) => (i / (h.length - 1)) * W, y = (v) => 4 + (1 - (v - lo) / span) * (H - 8);
  const path = h.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const zero = lo < 0 && hi > 0 ? `<line class="zero" x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>` : "";
  return `<svg class="mc-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${zero}<path d="${path}"/></svg>
    <div class="mc-axis"><span>${fmtDate(h[0][0])}</span><span>${fmtDate(h.at(-1)[0])}</span></div>`;
}

async function renderMacro() {
  setTab("macro");
  document.title = `${t("tab.macro")} · Open Ticker`;
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  const m = await loadMacro();
  const draw = () => {
    if (!m || !m.series?.length) { app.innerHTML = `${toolHead(t("mc.title"))}<p class="empty">${t("ca.pending")}</p>`; return; }
    const by = new Map(m.series.map((s) => [s.k, s]));
    const years = { "1Y": 1, "5Y": 5 }[MACRO_STATE.range];
    const cutoff = new Date(Date.now() - years * 365.25 * 864e5).toISOString().slice(0, 10);
    const card = (k) => {
      const s = by.get(k);
      if (!s) return "";
      const h = s.h.filter((p) => p[0] >= cutoff), last = s.h.at(-1), prev = s.h.at(-2);
      const d = prev ? last[1] - prev[1] : null;
      const dTxt = d == null ? "" : `<span class="chg ${s.k === "unrate" || s.k === "claims" || s.f === "yoy" ? cls(-d) : cls(d)}">${d > 0 ? "▲" : d < 0 ? "▼" : ""} ${s.u === "k" ? fmtMacro(Math.abs(d), "k") : fmtNum(Math.abs(d), 2) + (s.u === "pct" ? " " + t("mc.pts") : "")}</span>`;
      return `<article class="card mc-card"><header><h3>${t("mc." + k)}</h3><small class="muted">${t("mc." + k + ".d")}</small></header>
        <div class="mc-val"><b class="num">${fmtMacro(last[1], s.u)}</b>${dTxt}</div>
        <small class="muted">${t("mc.asof", { d: fmtDate(last[0]) })}</small>${macroChart(h, s.u)}</article>`;
    };
    const today = new Date().toISOString().slice(0, 10);
    const next = (m.events || []).filter((e) => e[0] >= today).slice(0, 8);
    app.innerHTML = `${toolHead(t("mc.title"))}
      <div class="ov-bar"><div class="ranges" role="group">${["1Y", "5Y"].map((r) => `<button data-mr="${r}" aria-pressed="${r === MACRO_STATE.range}">${t("r." + r)}</button>`).join("")}</div>
        <small class="muted">${t("mc.src")}</small></div>
      ${next.length ? `<section class="card mc-next"><div class="block-head"><h2>${t("mc.next")}</h2><a class="more" href="#/calendar?economy">${t("ov.all")}</a></div>
        <ul class="mc-events">${next.map((e) => `<li><time>${fmtDate(e[0])}</time><span>${t("ev." + e[1])}</span></li>`).join("")}</ul></section>` : ""}
      ${(() => { const c = curveChart(by); return c ? `<section class="card mc-curve"><div class="block-head"><h2>${t("mc.curveT")}</h2><small class="muted">${t("mc.curveD")}</small></div>${c}</section>` : ""; })()}
      ${MACRO_GROUPS.map(([g, ks]) => `<h2 class="mc-group">${t("mc.g." + g)}</h2><div class="mc-grid">${ks.map(card).join("")}</div>`).join("")}
      <p class="note">${t("mc.note")}</p>`;
    app.querySelectorAll("[data-mr]").forEach((b) => b.addEventListener("click", () => { MACRO_STATE.range = b.dataset.mr; draw(); }));
  };
  draw();
}

// Upcoming events and tool shortcuts on an instrument's page.
async function detailExtras(d, kind, id) {
  const side = app.querySelector(".summary");
  if (!side) return;
  const key = kind === "s" ? `s:${d.symbol}` : `${kind}:${id}`;
  const acts = document.createElement("div");
  acts.className = "d-acts";
  acts.innerHTML = `<a class="more st-btn" href="#/compare?${encodeURIComponent(key)}">${t("tl.compare")}</a>
    <a class="more st-btn" href="#/alerts?add=${encodeURIComponent(key)}">${t("al.set")}</a>`;
  side.after(acts);
  if (kind !== "s") return;
  const cal = await loadCalendar();
  if (!cal || !document.body.contains(side)) return;
  const e = (cal.earnings || []).find((r) => r[1] === d.symbol), v = (cal.dividends || []).find((r) => r[1] === d.symbol);
  if (e) side.insertAdjacentHTML("beforeend", `<div class="row"><span class="muted">${t("ca.nextEarn")}</span><b>${fmtDate(e[0])}</b></div>`);
  if (v) side.insertAdjacentHTML("beforeend", `<div class="row"><span class="muted">${t("ca.nextDiv")}</span><b>${fmtDate(v[0])} · $${fmtNum(v[3], v[3] < 0.1 ? 4 : 2)}</b></div>`);
}

function renderTool(name, query) {
  window.onresize = null;
  ({ screener: renderScreener, compare: renderCompare, alerts: renderAlerts, calendar: renderCalendar, macro: renderMacro, watchlist: renderWatchlist, portfolio: renderPortfolio })[name](query);
}

// ------------------------------------------------------------ watchlist manager

// Order by dragging the handle (mouse, finger or pen) or with the arrow keys on it;
// groups are made, renamed and removed here. Everything stays in this browser.
// A shared list travels in the link's #fragment, which browsers do not send to the server:
// #/watchlist?share=<base64url of {"n": name, "k": [keys]}>
const SHARE_KEY = /^[scm]:[A-Za-z0-9._\-]{1,40}$/;
const b64url = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
function readShare(query) {
  try {
    const raw = parseQuery(query).share;
    if (!raw || raw.length > 12000) return null;
    const j = JSON.parse(unb64url(raw));
    const keys = [...new Set((Array.isArray(j.k) ? j.k : []).filter((k) => typeof k === "string" && SHARE_KEY.test(k)))].slice(0, 200);
    const name = String(j.n || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
    return keys.length ? { name, keys } : null;
  } catch { return null; }
}
async function shareList(name, keys) {
  const url = `${location.origin}/#/watchlist?share=${b64url(JSON.stringify({ n: name, k: keys }))}`;
  const title = `${name || t("watchlist")} · Open Ticker`;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title, url }); return; } catch { /* closed */ } }
  try { await navigator.clipboard.writeText(url); alertBox(t("wl.copied")); } catch {
    openModal(t("wl.share"), `<p>${t("wl.copyHint")}</p><input class="wl-url" readonly value="${esc(url)}" aria-label="${t("wl.share")}">`, "");
    const inp = document.querySelector(".wl-url"); inp.focus(); inp.select();
  }
}

async function renderWatchlist(query) {
  setTab("watchlist");
  document.title = `${t("tab.watchlist")} · Open Ticker`;
  const shared = readShare(query);
  const all = new Map((await watchRows()).map(([c, r]) => [keyOf(c, r), [c, r]]));
  let incoming = [];
  if (shared) {
    const rows = new Map((await Promise.all([...Object.keys(CLASSES), "indices"].map(async (c) => (await loadList(c)).map((r) => [keyOf(c, r), [c, r]])))).flat());
    incoming = shared.keys.filter((k) => rows.has(k)).map((k) => [k, ...rows.get(k)]);
  }
  const draw = () => {
    const list = getWatch().filter((k) => all.has(k)), g = getGroups();
    const row = (k) => { const [c, r] = all.get(k); return `<li class="wl-item" data-k="${esc(k)}">
      <button type="button" class="wl-h" aria-label="${t("wl.move", { s: r.s })}" title="${t("wl.moveHint")}">⋮⋮</button>
      <a href="${hrefOf(c, r)}" class="wl-who">${logo(c, r)}<span class="who"><b>${esc(r.s)}</b><small>${esc(term(r.spot ? r.n : r.u || r.n))}</small></span></a>
      <span class="px"><b class="num">$${fmtPrice(r.p)}</b>${chg(r.c)}</span>
      <select class="wl-sel" aria-label="${t("wl.group")}"><option value="">${t("wl.none")}</option>${g.names.map((n) => `<option ${g.of[k] === n ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
      <button type="button" class="wl-x" aria-label="${t("cs.remove")}">×</button></li>`; };
    const section = (name) => {
      const keys = list.filter((k) => (g.of[k] || "") === name);
      return `<section class="card wl-sec" data-g="${esc(name)}"><div class="card-head">
        ${name ? `<input class="wl-name" value="${esc(name)}" maxlength="40" aria-label="${t("wl.rename")}">` : `<h2>${t("wl.none")}</h2>`}
        <span class="card-acts">${keys.length ? `<button type="button" class="csv-btn wl-share">${t("wl.share")}</button>` : ""}${name ? `<button type="button" class="csv-btn wl-del">${t("wl.delGroup")}</button>` : ""}</span></div>
        <ul class="wl-list">${keys.map(row).join("") || `<li class="wl-empty muted">${t("wl.dropHere")}</li>`}</ul></section>`;
    };
    const inc = incoming.length ? `<section class="card wl-in"><div class="card-head"><h2>${t("wl.sharedTitle", { n: esc(shared.name || t("watchlist")) })}</h2>
        <span class="card-acts"><button type="button" class="more st-btn primary" id="wl-import">${t("wl.import")}</button><a class="csv-btn" href="#/watchlist">${t("lp.close")}</a></span></div>
        ${rowsHtml(incoming.map(([, c, r]) => [c, r]), "")}</section>` : "";
    app.innerHTML = `${toolHead(t("tab.watchlist"))}${inc}
      <div class="wl-bar"><input id="wl-new" maxlength="40" placeholder="${t("wl.newPh")}" aria-label="${t("wl.newPh")}"><button type="button" class="more st-btn primary" id="wl-add">${t("wl.add")}</button>
        ${list.length ? `<button type="button" class="more st-btn" id="wl-share-all">${t("wl.shareAll")}</button>` : ""}<button type="button" class="more st-btn" id="wl-csv">CSV</button></div>
      ${list.length ? ["", ...g.names].map(section).join("") : `<p class="empty">${t("watchEmpty")}</p>`}`;
    wire();
  };
  // Saves the order and groups from the page as it now stands.
  const save = () => {
    const g = getGroups(), order = [], of = {};
    app.querySelectorAll(".wl-sec").forEach((sec) => sec.querySelectorAll(".wl-item").forEach((li) => {
      order.push(li.dataset.k); if (sec.dataset.g) of[li.dataset.k] = sec.dataset.g;
    }));
    setWatch([...order, ...getWatch().filter((k) => !order.includes(k))]);
    setGroups({ names: g.names, of });
  };
  const wire = () => {
    app.querySelector("#wl-csv")?.addEventListener("click", exportWatchCsv);
    app.querySelector("#wl-share-all")?.addEventListener("click", () => shareList(t("watchlist"), getWatch()));
    app.querySelectorAll(".wl-share").forEach((b) => b.addEventListener("click", () => {
      const sec = b.closest(".wl-sec"); shareList(sec.dataset.g, [...sec.querySelectorAll(".wl-item")].map((li) => li.dataset.k));
    }));
    app.querySelector("#wl-import")?.addEventListener("click", () => {
      const g = getGroups(), list = getWatch();
      let name = shared.name || t("wl.sharedName");
      for (let i = 2; g.names.includes(name); i++) name = `${shared.name || t("wl.sharedName")} (${i})`;
      for (const [k, c, r] of incoming) { if (!list.includes(k)) list.push(k); g.of[k] = name; all.set(k, [c, r]); }
      setWatch(list); setGroups({ names: [...g.names, name], of: g.of });
      incoming = []; history.replaceState(null, "", "#/watchlist"); alertBox(t("wl.imported")); draw();
    });
    const add = () => {
      const inp = app.querySelector("#wl-new"), name = inp.value.trim().slice(0, 40), g = getGroups();
      if (!name || g.names.includes(name)) { inp.focus(); return; }
      setGroups({ ...g, names: [...g.names, name] }); draw();
    };
    app.querySelector("#wl-add")?.addEventListener("click", add);
    app.querySelector("#wl-new")?.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
    app.querySelectorAll(".wl-name").forEach((inp) => inp.addEventListener("change", () => {
      const g = getGroups(), old = inp.closest(".wl-sec").dataset.g, name = inp.value.trim().slice(0, 40);
      if (!name || g.names.includes(name)) { inp.value = old; return; }
      const of = Object.fromEntries(Object.entries(g.of).map(([k, v]) => [k, v === old ? name : v]));
      setGroups({ names: g.names.map((n) => (n === old ? name : n)), of }); draw();
    }));
    app.querySelectorAll(".wl-del").forEach((b) => b.addEventListener("click", () => {
      const g = getGroups(), name = b.closest(".wl-sec").dataset.g;
      setGroups({ names: g.names.filter((n) => n !== name), of: Object.fromEntries(Object.entries(g.of).filter(([, v]) => v !== name)) }); draw();
    }));
    app.querySelectorAll(".wl-sel").forEach((sel) => sel.addEventListener("change", () => {
      const g = getGroups(), k = sel.closest(".wl-item").dataset.k;
      if (sel.value) g.of[k] = sel.value; else delete g.of[k];
      setGroups(g); draw();
    }));
    app.querySelectorAll(".wl-x").forEach((b) => b.addEventListener("click", () => {
      const k = b.closest(".wl-item").dataset.k;
      setWatch(getWatch().filter((x) => x !== k)); all.delete(k); draw();
    }));
    app.querySelectorAll(".wl-h").forEach((h) => {
      h.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        const li = h.closest(".wl-item"), sib = e.key === "ArrowUp" ? li.previousElementSibling : li.nextElementSibling;
        if (!sib || !sib.classList.contains("wl-item")) return;
        if (e.key === "ArrowUp") sib.before(li); else sib.after(li);
        save(); h.focus(); haptic(6);
      });
      h.addEventListener("pointerdown", (e) => startDrag(e, h.closest(".wl-item")));
    });
  };
  // Dragging: the row follows the pointer and the others make room; dropping in another
  // group's card moves the instrument into that group.
  const startDrag = (e, li) => {
    e.preventDefault();
    const ghost = li.cloneNode(true), r0 = li.getBoundingClientRect();
    ghost.classList.add("wl-ghost"); ghost.style.width = r0.width + "px";
    document.body.append(ghost);
    li.classList.add("wl-placeholder");
    const dy = e.clientY - r0.top;
    const place = (y) => { ghost.style.transform = `translate(${r0.left}px, ${y - dy}px)`; };
    place(e.clientY);
    let lastTarget = null;
    const move = (ev) => {
      place(ev.clientY);
      const under = document.elementFromPoint(r0.left + r0.width / 2, ev.clientY);
      const sec = under?.closest(".wl-sec"); if (!sec) return;
      const list = sec.querySelector(".wl-list");
      const other = under.closest(".wl-item");
      if (other && other !== li) {
        const box = other.getBoundingClientRect();
        if (ev.clientY < box.top + box.height / 2) other.before(li); else other.after(li);
      } else if (!other && !list.contains(li)) { list.querySelector(".wl-empty")?.remove(); list.append(li); }
      const tgt = li.previousElementSibling || li.nextElementSibling;
      if (tgt !== lastTarget) { lastTarget = tgt; haptic(5, 40); }
      if (ev.clientY < 60) window.scrollBy(0, -12); else if (ev.clientY > innerHeight - 60) window.scrollBy(0, 12);
    };
    const end = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end);
      ghost.remove(); li.classList.remove("wl-placeholder"); save(); draw();
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
  };
  draw();
}

// ------------------------------------------------------------ portfolio

// Positions live only in this browser: [{ id, key, qty, price, date }], one entry per purchase.
// Gains are worked out from the same daily closes the site shows, so they are as of the last close.
const PF_KEY = "openticker.portfolio";
const PF_STATE = { range: "1M" };
const pfLots = () => store.get(PF_KEY).filter((l) => l && /^[scm]:/.test(l.key) && l.qty > 0 && l.price > 0 && /^\d{4}-\d{2}-\d{2}$/.test(l.date));
const closeOn = (prices, day) => { let v = null; for (const p of prices) { if (p[0] > day) break; v = p[1]; } return v; };

async function pfDocs(keys) {
  const docs = new Map();
  await Promise.all([...new Set(keys)].map(async (k) => {
    const [kind, id] = keyRoute(k);
    try { docs.set(k, await getJSON(`data/${docPath(kind, id)}.json`)); } catch { docs.set(k, null); }
  }));
  return docs;
}

// Unrealized gain or loss on each day since the first purchase: [[date, gain, value]].
function pfDaily(lots, docs) {
  const days = [...new Set(lots.flatMap((l) => (docs.get(l.key)?.prices || []).map((p) => p[0])))]
    .filter((d) => d >= lots.reduce((m, l) => (l.date < m ? l.date : m), "9999")).sort();
  const last = new Map(), idx = new Map();
  return days.map((day) => {
    let gain = 0, value = 0, cost = 0;
    for (const l of lots) {
      if (l.date > day) continue;
      cost += l.qty * l.price;
      const pr = docs.get(l.key)?.prices || [];
      let i = idx.get(l.key) ?? 0;
      while (i < pr.length && pr[i][0] <= day) { last.set(l.key, pr[i][1]); i++; }
      idx.set(l.key, i);
      const px = last.get(l.key) ?? l.price;
      gain += l.qty * (px - l.price); value += l.qty * px;
    }
    return [day, gain, value, cost];
  });
}

// The latest session from 15-minute bars where the build has them; others stay at their last close.
async function pfIntraday(lots, docs) {
  const idx = await getJSON("data/i/index.json").catch(() => ({}));
  const series = new Map();
  await Promise.all([...new Set(lots.map((l) => l.key))].map(async (k) => {
    const [kind, id] = keyRoute(k);
    const has = kind === "c" ? (idx.crypto || []).includes(id) : kind === "s" && (idx.us || []).includes(id);
    if (!has) return;
    const j = await getJSON(`data/i/${encodeURIComponent(id)}.json`).catch(() => null);
    let bars = (kind === "c" ? j?.m15 : j?.bars) || [];
    if (kind === "s" && bars.length) { const lastDay = new Date(bars.at(-1)[0]).toDateString(); bars = bars.filter((b) => new Date(b[0]).toDateString() === lastDay); }
    if (bars.length) series.set(k, bars.map((b) => [b[0], b[4]]));
  }));
  if (!series.size) return null;
  const times = [...new Set([...series.values()].flatMap((s) => s.map((p) => p[0])))].sort((a, b) => a - b);
  const pos = new Map(), cur = new Map();
  return times.map((ms) => {
    let gain = 0, value = 0, cost = 0;
    for (const l of lots) {
      cost += l.qty * l.price;
      const s = series.get(l.key);
      if (s) { let i = pos.get(l.key) ?? 0; while (i < s.length && s[i][0] <= ms) { cur.set(l.key, s[i][1]); i++; } pos.set(l.key, i); }
      const d = docs.get(l.key), px = cur.get(l.key) ?? (s ? s[0][1] : d?.last ?? l.price);
      gain += l.qty * (px - l.price); value += l.qty * px;
    }
    return [ms, gain, value, cost];
  });
}

async function renderPortfolio() {
  setTab("portfolio");
  document.title = `${t("tab.portfolio")} · Open Ticker`;
  app.innerHTML = `${toolHead(t("tab.portfolio"))}<p class="muted">${t("loading")}</p>`;
  const lots = pfLots(), docs = await pfDocs(lots.map((l) => l.key));
  const nameOf = (k) => { const d = docs.get(k); return d ? [d.symbol || keyRoute(k)[1], d.name || ""] : [keyRoute(k)[1], ""]; };
  const daily = lots.length ? pfDaily(lots, docs) : [];
  const intra = lots.length && PF_STATE.range === "1D" ? await pfIntraday(lots, docs) : null;

  // Totals and one line per instrument.
  const by = new Map();
  for (const l of lots) {
    const d = docs.get(l.key), px = d?.last ?? l.price, g = by.get(l.key) || { key: l.key, qty: 0, cost: 0, value: 0, day: 0, lots: [] };
    g.qty += l.qty; g.cost += l.qty * l.price; g.value += l.qty * px; g.lots.push(l);
    if (d?.change != null && l.date < (d.asOf || "")) g.day += l.qty * d.change;
    by.set(l.key, g);
  }
  const pos = [...by.values()].sort((a, b) => b.value - a.value);
  const tot = pos.reduce((s, g) => ({ cost: s.cost + g.cost, value: s.value + g.value, day: s.day + g.day }), { cost: 0, value: 0, day: 0 });
  const gain = tot.value - tot.cost;
  const money = (v, signed = false) => (v == null ? "–" : `${signed && v > 0 ? "+" : v < 0 ? "−" : ""}$${fmtNum(Math.abs(v), 2)}`);
  const ranges = [["1D", 1], ["1W", 7], ["1M", 31], ["1Y", 366], ["ALL", 0]];

  app.innerHTML = `${toolHead(t("tab.portfolio"))}
    <section class="card pf-sum">
      <div class="pf-kpis">
        <div><span>${t("pf.value")}</span><b class="num">${money(tot.value)}</b></div>
        <div><span>${t("pf.gain")}</span><b class="num ${cls(gain)}">${money(gain, true)}</b>${chg(tot.cost ? gain / tot.cost : null)}</div>
        <div><span>${t("pf.day")}</span><b class="num ${cls(tot.day)}">${money(tot.day, true)}</b>${chg(tot.value - tot.day ? tot.day / (tot.value - tot.day) : null)}</div>
        <div><span>${t("pf.cost")}</span><b class="num">${money(tot.cost)}</b></div>
      </div>
      <div class="block-head pf-head"><h2>${t("pf.trend")}</h2>
        <div class="ranges" role="group" aria-label="${t("pf.trend")}">${ranges.map(([k]) => `<button data-r="${k}" aria-pressed="${PF_STATE.range === k}">${t(k === "ALL" ? "pf.all" : "r." + k)}</button>`).join("")}</div></div>
      <p class="pf-delta" id="pf-delta"></p>
      <div class="chart pf-chart" id="pf-chart"></div>
    </section>
    <section class="card pf-add"><div class="card-head"><h2>${t("pf.add")}</h2></div>
      <div class="pf-form">
        <div id="pf-pick" class="pf-pick"></div>
        <div class="pf-chosen muted" id="pf-chosen">${t("pf.choose")}</div>
        <label>${t("pf.qty")}<input id="pf-qty" type="number" min="0" step="any" inputmode="decimal"></label>
        <label>${t("pf.date")}<input id="pf-date" type="date" max="${new Date().toISOString().slice(0, 10)}"></label>
        <label>${t("pf.price")}<input id="pf-price" type="number" min="0" step="any" inputmode="decimal"></label>
        <button type="button" class="more st-btn primary" id="pf-save" disabled>${t("pf.save")}</button>
      </div>
      <p class="note">${t("pf.note")}</p>
    </section>
    <section class="card pf-pos"><div class="card-head"><h2>${t("pf.positions")}</h2>${pos.length ? `<span class="card-acts"><button type="button" class="csv-btn" id="pf-csv">CSV</button></span>` : ""}</div>
      ${pos.length ? `<div class="tbl-wrap"><table class="tbl pf-tbl"><thead><tr><th>${t("pf.inst")}</th><th class="r">${t("pf.qty")}</th><th class="r">${t("pf.avg")}</th><th class="r">${t("pf.last")}</th><th class="r">${t("pf.value")}</th><th class="r">${t("pf.gain")}</th><th class="r">${t("pf.weight")}</th></tr></thead>
        <tbody>${pos.map((g) => { const [sym, name] = nameOf(g.key), [kind, id] = keyRoute(g.key), d = docs.get(g.key), gg = g.value - g.cost;
          return `<tr class="pf-row" data-k="${esc(g.key)}"><td><a href="${keyHref(g.key)}" class="pf-who"><b>${esc(sym)}</b><small>${esc(name)}</small></a></td>
            <td class="r num">${fmtNum(g.qty, g.qty % 1 ? 4 : 0)}</td><td class="r num">$${fmtPrice(g.cost / g.qty)}</td><td class="r num">$${fmtPrice(d?.last)}</td>
            <td class="r num">${money(g.value)}</td><td class="r num"><span class="${cls(gg)}">${money(gg, true)}</span><br>${chg(g.cost ? gg / g.cost : null)}</td>
            <td class="r num">${tot.value ? fmtPct(g.value / tot.value, false) : "–"}</td></tr>
            <tr class="pf-lots"><td colspan="7">${g.lots.map((l) => `<span class="pf-lot">${fmtDate(l.date)} · ${fmtNum(l.qty, l.qty % 1 ? 4 : 0)} × $${fmtPrice(l.price)}
              <button type="button" class="wl-x" data-del="${esc(l.id)}" aria-label="${t("cs.remove")}">×</button></span>`).join("")}</td></tr>`; }).join("")}</tbody></table></div>`
        : `<p class="empty">${t("pf.empty")}</p>`}
    </section>`;

  // Chart for the chosen range.
  const R = ranges.find(([k]) => k === PF_STATE.range);
  let pts;
  // The day starts from the previous close, so the first move of the session counts too.
  if (R[0] === "1D") pts = intra && daily.length > 1 ? [[intra[0][0] - 9e5, ...daily.at(-2).slice(1)], ...intra] : daily.slice(-2);
  else if (!R[1]) pts = daily;
  else { const from = new Date(Date.now() - R[1] * 864e5).toISOString().slice(0, 10); pts = daily.filter((p) => p[0] >= from); if (pts.length < 2) pts = daily.slice(-2); }
  const chartEl = document.getElementById("pf-chart"), deltaEl = document.getElementById("pf-delta");
  const showDelta = (p) => {
    if (!pts || pts.length < 2) { deltaEl.textContent = ""; return; }
    const a = pts[0], b = p || pts.at(-1), d = b[1] - a[1];
    // The change in gain, as a share of the money invested at the end of the period.
    deltaEl.innerHTML = `<b class="num ${cls(d)}">${money(d, true)}</b> ${b[3] ? chg(d / b[3]) : ""} <span class="muted">${p ? esc(fmtWhen(p[0])) : t("pf.inRange")}</span>`;
  };
  if (pts && pts.length >= 2) {
    document.body.dataset.trend = pts.at(-1)[1] >= pts[0][1] ? "up" : "down";
    chartEl.style.setProperty("--trend", `var(${pts.at(-1)[1] >= pts[0][1] ? "--up" : "--down"})`);
    drawChart(chartEl, pts, (p) => showDelta(p));
    showDelta(null);
  } else chartEl.innerHTML = `<p class="empty">${t(lots.length ? "noHistory" : "pf.empty")}</p>`;
  app.querySelectorAll(".pf-head [data-r]").forEach((b) => b.addEventListener("click", () => { PF_STATE.range = b.dataset.r; haptic(6); renderPortfolio(); }));

  // Adding a purchase.
  let chosen = null;
  const qty = document.getElementById("pf-qty"), date = document.getElementById("pf-date"), price = document.getElementById("pf-price"), save = document.getElementById("pf-save");
  let priceTouched = false;
  price.addEventListener("input", () => { priceTouched = true; check(); });
  const check = () => { save.disabled = !(chosen && +qty.value > 0 && +price.value > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date.value)); };
  const fill = async () => {
    if (!chosen || priceTouched || !date.value) return check();
    const d = chosen.doc || (chosen.doc = (await pfDocs([chosen.key])).get(chosen.key));
    const v = d ? closeOn(d.prices || [], date.value) : null;
    if (v != null) price.value = +v.toFixed(v < 1 ? 6 : 2);
    check();
  };
  qty.addEventListener("input", check); date.addEventListener("change", fill);
  picker(document.getElementById("pf-pick"), (c, r) => {
    chosen = { key: keyOf(c, r) };
    document.getElementById("pf-chosen").innerHTML = `${logo(c, r)} <b>${esc(r.s)}</b> <span class="muted">${esc(term(r.n || ""))}</span>`;
    if (!date.value) date.value = new Date().toISOString().slice(0, 10);
    priceTouched = false; fill(); qty.focus();
  }, t("pf.search"));
  save.addEventListener("click", () => {
    const list = store.get(PF_KEY);
    list.push({ id: uid(), key: chosen.key, qty: +qty.value, price: +price.value, date: date.value });
    store.set(PF_KEY, list); haptic(12); renderPortfolio();
  });
  app.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
    store.set(PF_KEY, store.get(PF_KEY).filter((l) => l.id !== b.dataset.del)); renderPortfolio();
  }));
  document.getElementById("pf-csv")?.addEventListener("click", () => {
    const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s) && isNaN(+s)) s = "'" + s; return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [["Symbol", "Name", "Date", "Quantity", "Buy price", "Last", "Value", "Gain"].join(",")];
    for (const l of lots) { const d = docs.get(l.key), [sym, name] = nameOf(l.key), px = d?.last ?? null;
      lines.push([sym, name, l.date, l.qty, l.price, px, px != null ? +(l.qty * px).toFixed(2) : "", px != null ? +(l.qty * (px - l.price)).toFixed(2) : ""].map(cell).join(",")); }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" }));
    a.download = `open-ticker-portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}
