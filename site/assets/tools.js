"use strict";

// Tools: screener, side-by-side comparison, price alerts, earnings
// and dividend calendar, the tools menu and the installable app (PWA).
// Everything personal is stored only in this browser's local storage.

const ALERT_KEY = "openticker.alerts";
const TOOL_ROUTES = ["screener", "compare", "alerts", "calendar"];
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

async function renderCalendar() {
  setTab(null);
  document.title = `${t("tl.calendar")} · Open Ticker`;
  app.innerHTML = `<p class="muted">${t("loading")}</p>`;
  const [cal, map] = await Promise.all([loadCalendar(), rowMap()]);
  app.innerHTML = `${toolHead(t("tl.calendar"), t("ca.sub"))}
    <div class="sc-bar">
      <div class="ranges" role="group">${["earnings", "dividends"].map((k) => `<button data-t="${k}" aria-pressed="${CAL_STATE.tab === k}">${t("ca." + k)}</button>`).join("")}</div>
      <div class="lf-tools"><input type="search" id="ca-q" placeholder="${t("lf.search")}" value="${esc(CAL_STATE.q)}"><label class="lf-f lf-chk"><input type="checkbox" id="ca-mine" ${CAL_STATE.mine ? "checked" : ""}> ${t("ca.mine")}</label></div>
    </div>
    <div id="ca-list"></div><p class="note">${t("ca.note")}</p>`;
  const draw = () => {
    const box = document.getElementById("ca-list");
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
  ({ screener: renderScreener, compare: renderCompare, alerts: renderAlerts, calendar: renderCalendar })[name](query);
}

// ------------------------------------------------------------ tools menu

const TOOL_ICONS = {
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
