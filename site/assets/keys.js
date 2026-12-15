"use strict";
// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker

// Visitors' own API keys. The site works without them from the daily build; with
// them, the browser fetches fresher and wider data straight from each provider.
//
// Safety:
// - Keys never leave the browser except in requests to their own provider, and the
//   Content-Security-Policy only allows connections to those hosts.
// - By default keys live in sessionStorage and are gone when the browser closes.
// - "Remember on this device" stores them encrypted (AES-GCM, key derived from a
//   passphrase with PBKDF2-SHA-256, 600,000 rounds); the passphrase is never stored.
//   Unlocked keys lock again after 30 minutes without use, and wrong passphrases slow down.
// - Requests go out without cookies or referrer, and where the provider accepts it the
//   key travels in a request header rather than in the address.

const KEY_SESSION = "openticker.keys.session";
const KEY_VAULT = "openticker.keys.vault";
const KEY_PICK = "openticker.keys.pick";
// Providers whose APIs can be called from a web page. param: the query parameter that
// carries the key. test: a cheap request that shows whether a key works.
const KEY_PROVIDERS = {
  massive: { name: "Massive (Polygon)", url: "https://massive.com/dashboard/signup", host: "https://api.massive.com", param: "apiKey", test: "/v2/aggs/ticker/SPY/prev" },
  twelvedata: { name: "Twelve Data", url: "https://twelvedata.com/pricing", host: "https://api.twelvedata.com", param: "apikey", test: "/quote?symbol=SPY" },
  fmp: { name: "Financial Modeling Prep", url: "https://site.financialmodelingprep.com/developer/docs/pricing", host: "https://financialmodelingprep.com", param: "apikey", test: "/stable/quote?symbol=SPY" },
  alphavantage: { name: "Alpha Vantage", url: "https://www.alphavantage.co/support/#api-key", host: "https://www.alphavantage.co", param: "apikey", test: "/query?function=GLOBAL_QUOTE&symbol=SPY" },
  eodhd: { name: "EODHD", url: "https://eodhd.com/pricing", host: "https://eodhd.com", param: "api_token", test: "/api/eod/SPY.US?fmt=json&order=d&limit=1" },
  finnhub: { name: "Finnhub", url: "https://finnhub.io/register", host: "https://finnhub.io", param: "token", test: "/api/v1/quote?symbol=SPY" },
  coingecko: { name: "CoinGecko Demo", url: "https://www.coingecko.com/en/api/pricing", host: "https://api.coingecko.com", param: "x_cg_demo_api_key", test: "/api/v3/ping" },
  coingeckopro: { name: "CoinGecko Pro", url: "https://www.coingecko.com/en/api/pricing", host: "https://pro-api.coingecko.com", param: "x_cg_pro_api_key", test: "/api/v3/ping" },
};
// Each kind of data, with the providers that can serve it, in the order they are offered.
const KEY_CATEGORIES = {
  daily: ["massive", "twelvedata", "fmp", "eodhd", "alphavantage"],
  intraday: ["massive", "twelvedata", "fmp", "alphavantage"],
  news: ["massive", "finnhub", "fmp", "alphavantage"],
  crypto: ["coingecko", "coingeckopro", "twelvedata"],
  etf: ["alphavantage", "fmp"],
  metals: ["alphavantage", "twelvedata"],
};
const KEY_FORMAT = /^[A-Za-z0-9_\-.]{8,100}$/;
// Providers that accept the key in a header. A header keeps it out of the address, and so
// out of logs and diagnostics that record addresses. If a provider refuses the header from
// a web page, the key goes in the address as its documentation describes.
const KEY_HEADERS = {
  massive: (k) => ({ Authorization: `Bearer ${k}` }),
  twelvedata: (k) => ({ Authorization: `apikey ${k}` }),
  finnhub: (k) => ({ "X-Finnhub-Token": k }),
  coingecko: (k) => ({ "x-cg-demo-api-key": k }),
  coingeckopro: (k) => ({ "x-cg-pro-api-key": k }),
};
const HEADER_REFUSED = new Set();
const VAULT_ROUNDS = 600000;
const IDLE_LOCK_MS = 30 * 60 * 1000;

let PICK = {};
try { PICK = JSON.parse(localStorage.getItem(KEY_PICK)) || {}; } catch { PICK = {}; }

let KEYS = {};
try { KEYS = JSON.parse(sessionStorage.getItem(KEY_SESSION)) || {}; } catch { KEYS = {}; }

const hasKey = (p) => !!KEYS[p];
// The provider that serves a kind of data: the visitor's choice, or else the first one with a key.
function keySource(cat) {
  const list = KEY_CATEGORIES[cat] || [];
  if (PICK[cat] === "off") return null;
  if (list.includes(PICK[cat]) && hasKey(PICK[cat])) return PICK[cat];
  return list.find(hasKey) || null;
}
const hasSource = (cat) => !!keySource(cat);
const vaultExists = () => { try { return !!localStorage.getItem(KEY_VAULT); } catch { return false; } };

function setPick(next) {
  PICK = next;
  try { localStorage.setItem(KEY_PICK, JSON.stringify(PICK)); } catch {}
}

function setKeys(next, remember) {
  KEYS = Object.fromEntries(Object.entries(next).filter(([p, v]) => KEY_PROVIDERS[p] && KEY_FORMAT.test(v || "")));
  try { sessionStorage.setItem(KEY_SESSION, JSON.stringify(KEYS)); } catch {}
  if (!remember) try { localStorage.removeItem(KEY_VAULT); } catch {}
  KEY_CACHE.clear();
  updateKeyButton();
}

function forgetKeys() {
  KEYS = {};
  PICK = {};
  try { sessionStorage.removeItem(KEY_SESSION); localStorage.removeItem(KEY_VAULT); localStorage.removeItem(KEY_PICK); } catch {}
  KEY_CACHE.clear();
  updateKeyButton();
}

// ------------------------------------------------------------ encrypted vault

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function vaultKey(pass, salt, iterations = VAULT_ROUNDS) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function saveVault(pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await vaultKey(pass, salt), new TextEncoder().encode(JSON.stringify(KEYS)));
  localStorage.setItem(KEY_VAULT, JSON.stringify({ v: 2, it: VAULT_ROUNDS, salt: b64(salt), iv: b64(iv), data: b64(data) }));
}

// Each wrong passphrase makes the next attempt wait longer (1 s, 2 s, ... up to 30 s).
let VAULT_FAILS = 0, VAULT_WAIT_UNTIL = 0;
async function openVault(pass) {
  const wait = VAULT_WAIT_UNTIL - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const box = JSON.parse(localStorage.getItem(KEY_VAULT));
  const rounds = box.it || 310000;  // vaults saved before December 2026 used 310,000 rounds
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, await vaultKey(pass, unb64(box.salt), rounds), unb64(box.data)); }
  catch (e) { VAULT_FAILS++; VAULT_WAIT_UNTIL = Date.now() + Math.min(30, VAULT_FAILS) * 1000; throw e; }
  VAULT_FAILS = 0;
  setKeys(JSON.parse(new TextDecoder().decode(plain)), true);
  if (rounds < VAULT_ROUNDS) await saveVault(pass);  // re-encrypt older vaults with today's settings
  armIdleLock();
}

// Keys unlocked from the vault are put away after 30 minutes without use; the vault stays.
let IDLE_AT = Date.now(), IDLE_TIMER = null;
function lockKeys() {
  KEYS = {};
  try { sessionStorage.removeItem(KEY_SESSION); } catch {}
  KEY_CACHE.clear();
  updateKeyButton();
}
function armIdleLock() {
  if (IDLE_TIMER || !vaultExists()) return;
  const touch = () => { IDLE_AT = Date.now(); };
  for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"]) addEventListener(ev, touch, { passive: true });
  IDLE_TIMER = setInterval(() => {
    if (Object.keys(KEYS).length && vaultExists() && Date.now() - IDLE_AT > IDLE_LOCK_MS) lockKeys();
  }, 60000);
}

// ------------------------------------------------------------ requests

const KEY_CACHE = new Map();

async function keyFetch(provider, path) {
  const key = KEYS[provider];
  if (!key) throw new Error("no key");
  IDLE_AT = Date.now();
  const P = KEY_PROVIDERS[provider];
  const cacheKey = `${provider}:${key.slice(-6)}:${path}`;
  if (KEY_CACHE.has(cacheKey)) return KEY_CACHE.get(cacheKey);
  const base = { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" };
  const inUrl = `${P.host}${path}${path.includes("?") ? "&" : "?"}${P.param}=${encodeURIComponent(key)}`;
  // Massive still answers on its former Polygon host if the new one is unreachable.
  const alt = (u) => provider === "massive" ? u.replace(P.host, "https://api.polygon.io") : null;
  const send = (u, opts) => fetch(u, opts).catch((e) => alt(u) ? fetch(alt(u), opts) : Promise.reject(e));
  const get = async () => {
    if (KEY_HEADERS[provider] && !HEADER_REFUSED.has(provider)) {
      try { return await send(`${P.host}${path}`, { ...base, headers: KEY_HEADERS[provider](key) }); }
      catch (e) { if (!(e instanceof TypeError)) throw e; HEADER_REFUSED.add(provider); }
    }
    return send(inUrl, base);
  };
  const job = get().then(async (r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    if (j && !Array.isArray(j) && (j.Information || j.Note || j["Error Message"] || j.error || j.status === "ERROR" || j.status === "error" || j.status === "NOT_AUTHORIZED")) throw new Error("refused");
    return j;
  });
  KEY_CACHE.set(cacheKey, job);
  job.catch(() => KEY_CACHE.delete(cacheKey));
  return job;
}

const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const NY_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const inSession = (ms) => { const [h, m] = NY_TIME.format(ms).split(":").map(Number); const x = h * 60 + m; return x >= 570 && x < 960; };

function bucketBars(points, minutes) {
  const out = [], size = minutes * 60000;
  for (const [ms, v] of points) {
    const start = Math.floor(ms / size) * size, last = out[out.length - 1];
    if (last && last[0] === start) { last[2] = Math.max(last[2], v); last[3] = Math.min(last[3], v); last[4] = v; }
    else out.push([start, v, v, v, v]);
  }
  return out;
}

// Times like "2026-12-08 15:45:00" in New York time, as epoch milliseconds.
const NY_PARTS = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
function nyMs(s) {
  const [d, tm = "00:00:00"] = String(s).split(" ");
  const guess = Date.parse(`${d}T${tm.length === 5 ? tm + ":00" : tm}Z`);
  const o = Object.fromEntries(NY_PARTS.formatToParts(guess).map((x) => [x.type, x.value]));
  return guess + (guess - Date.UTC(+o.year, o.month - 1, +o.day, +o.hour, +o.minute, +o.second));
}
const knum = (v) => (v == null || v === "" || v === "n/a" || v === "None" || isNaN(+v) ? null : +v);
const kAsc = (rows) => rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
const kEnough = (rows, n = 20) => (rows.length >= n ? rows : null);
const tdSeries = async (symbol, interval, size, extra = "") => {
  const j = await keyFetch("twelvedata", `/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=${size}&order=ASC&timezone=UTC${extra}`);
  return j.values || [];
};
const fmpList = (j) => (Array.isArray(j) ? j : j?.historical || []);
// Alpha Vantage time series objects: {"2026-12-08": {"1. open": ...}} -> [[key, o, h, l, c, v]]
const avSeries = (j) => {
  const k = Object.keys(j || {}).find((x) => x.startsWith("Time Series"));
  return k ? Object.entries(j[k]).map(([d, v]) => [d, knum(v["1. open"]), knum(v["2. high"]), knum(v["3. low"]), knum(v["4. close"]), knum(v["5. volume"]) || 0]) : [];
};

// Daily rows in the build's format: [date, close, volume, open, high, low]
async function liveDaily(kind, sym, id) {
  const from = isoDay(Date.now() - 2 * 365 * 864e5), to = isoDay(Date.now()), s = encodeURIComponent(sym);
  if (kind === "s") {
    switch (keySource("daily")) {
      case "massive": {
        const j = await keyFetch("massive", `/v2/aggs/ticker/${s}/range/1/day/${from}/${to}?adjusted=true&sort=asc&limit=5000`);
        return kEnough((j.results || []).map((b) => [isoDay(b.t), b.c, Math.round(b.v || 0), b.o, b.h, b.l]));
      }
      case "twelvedata":
        return kEnough((await tdSeries(sym, "1day", 520)).map((v) => [v.datetime.slice(0, 10), knum(v.close), Math.round(knum(v.volume) || 0), knum(v.open), knum(v.high), knum(v.low)]));
      case "fmp":
        return kEnough(kAsc(fmpList(await keyFetch("fmp", `/stable/historical-price-eod/full?symbol=${s}&from=${from}`))
          .map((v) => [v.date, knum(v.close), Math.round(knum(v.volume) || 0), knum(v.open), knum(v.high), knum(v.low)])));
      case "eodhd":
        return kEnough(kAsc((await keyFetch("eodhd", `/api/eod/${s}.US?fmt=json&from=${from}`))
          .map((v) => { const f = v.adjusted_close && v.close ? v.adjusted_close / v.close : 1; return [v.date, knum(v.adjusted_close ?? v.close), Math.round((knum(v.volume) || 0) / f), v.open * f, v.high * f, v.low * f]; })));
      case "alphavantage":
        return kEnough(kAsc(avSeries(await keyFetch("alphavantage", `/query?function=TIME_SERIES_DAILY&symbol=${s}&outputsize=compact`))
          .map(([d, o, h, l, c, v]) => [d, c, v, o, h, l])));
    }
  }
  if (kind === "c") {
    const cg = keySource("crypto");
    if (cg === "coingecko" || cg === "coingeckopro") {
      const j = await keyFetch(cg, `/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=365&interval=daily`);
      const vol = new Map((j.total_volumes || []).map(([ms, v]) => [isoDay(ms), v]));
      const rows = new Map((j.prices || []).map(([ms, p]) => [isoDay(ms), [isoDay(ms), p, Math.round(vol.get(isoDay(ms)) || 0)]]));
      return kEnough([...rows.values()]);
    }
    if (cg === "twelvedata")
      return kEnough((await tdSeries(`${sym}/USD`, "1day", 365)).map((v) => [v.datetime.slice(0, 10), knum(v.close), Math.round(knum(v.volume) || 0), knum(v.open), knum(v.high), knum(v.low)]));
  }
  return null;
}

// Intraday bars in the build's formats: {iv, bars:[[ms,o,h,l,c,v]]} for US tickers, {m15, h1} for coins
async function liveIntraday(kind, sym, id) {
  const s = encodeURIComponent(sym);
  if (kind === "s") {
    let bars = null;
    switch (keySource("intraday")) {
      case "massive": {
        const from = isoDay(Date.now() - 14 * 864e5), to = isoDay(Date.now());
        const j = await keyFetch("massive", `/v2/aggs/ticker/${s}/range/15/minute/${from}/${to}?adjusted=true&sort=asc&limit=50000`);
        bars = (j.results || []).map((b) => [b.t, b.o, b.h, b.l, b.c, Math.round(b.v || 0)]);
        break;
      }
      case "twelvedata":
        bars = (await tdSeries(sym, "15min", 400)).map((v) => [Date.parse(v.datetime.replace(" ", "T") + "Z"), knum(v.open), knum(v.high), knum(v.low), knum(v.close), Math.round(knum(v.volume) || 0)]);
        break;
      case "fmp": {
        const from = isoDay(Date.now() - 14 * 864e5);
        bars = fmpList(await keyFetch("fmp", `/stable/historical-chart/15min?symbol=${s}&from=${from}`))
          .map((v) => [nyMs(v.date), knum(v.open), knum(v.high), knum(v.low), knum(v.close), Math.round(knum(v.volume) || 0)]);
        break;
      }
      case "alphavantage":
        bars = avSeries(await keyFetch("alphavantage", `/query?function=TIME_SERIES_INTRADAY&symbol=${s}&interval=15min&outputsize=full`))
          .map(([d, o, h, l, c, v]) => [nyMs(d), o, h, l, c, v]);
        break;
    }
    bars = bars && kAsc(bars.filter((b) => b[4] != null && inSession(b[0])));
    return bars && bars.length ? { iv: 15, bars } : null;
  }
  if (kind === "c") {
    const cg = keySource("crypto");
    if (cg === "coingecko" || cg === "coingeckopro") {
      const [d1, d14] = await Promise.all([
        keyFetch(cg, `/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=1`),
        keyFetch(cg, `/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=14`)]);
      return { m15: bucketBars(d1.prices || [], 15), h1: bucketBars(d14.prices || [], 60) };
    }
    if (cg === "twelvedata") {
      const bar = (v) => [Date.parse(v.datetime.replace(" ", "T") + "Z"), knum(v.open), knum(v.high), knum(v.low), knum(v.close)];
      const [m15, h1] = await Promise.all([tdSeries(`${sym}/USD`, "15min", 96), tdSeries(`${sym}/USD`, "1h", 336)]);
      return { m15: m15.map(bar), h1: h1.map(bar) };
    }
  }
  return null;
}

// News items in the build's format: {t: title, u: link, p: publisher, d: ISO time, s: sentiment}
async function liveNews(sym) {
  const s = encodeURIComponent(sym), web = (u) => /^https?:\/\//.test(u || "");
  const item = (t, u, p, d, sent) => ({ t: String(t).slice(0, 300), u, p: String(p || "").slice(0, 80), d, s: sent });
  switch (keySource("news")) {
    case "massive": {
      const j = await keyFetch("massive", `/v2/reference/news?ticker=${s}&order=desc&sort=published_utc&limit=20`);
      return (j.results || []).filter((a) => a.title && web(a.article_url))
        .map((a) => item(a.title, a.article_url, a.publisher?.name, a.published_utc, (a.insights || []).find((i) => i.ticker === sym)?.sentiment));
    }
    case "finnhub": {
      const j = await keyFetch("finnhub", `/api/v1/company-news?symbol=${s}&from=${isoDay(Date.now() - 7 * 864e5)}&to=${isoDay(Date.now())}`);
      return (Array.isArray(j) ? j : []).filter((a) => a.headline && web(a.url)).slice(0, 20)
        .map((a) => item(a.headline, a.url, a.source, a.datetime ? new Date(a.datetime * 1000).toISOString() : null));
    }
    case "fmp": {
      const j = await keyFetch("fmp", `/stable/news/stock?symbols=${s}&limit=20`);
      return (Array.isArray(j) ? j : []).filter((a) => a.title && web(a.url))
        .map((a) => item(a.title, a.url, a.publisher || a.site, a.publishedDate ? new Date(nyMs(a.publishedDate)).toISOString() : null));
    }
    case "alphavantage": {
      const j = await keyFetch("alphavantage", `/query?function=NEWS_SENTIMENT&tickers=${s}&sort=LATEST&limit=20`);
      const when = (x) => x && x.length >= 13 ? `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6, 8)}T${x.slice(9, 11)}:${x.slice(11, 13)}:00Z` : null;
      const mood = (l) => /bullish/i.test(l || "") ? "positive" : /bearish/i.test(l || "") ? "negative" : "neutral";
      return (j.feed || []).filter((a) => a.title && web(a.url)).slice(0, 20)
        .map((a) => item(a.title, a.url, a.source, when(a.time_published), mood((a.ticker_sentiment || []).find((x) => x.ticker === sym)?.ticker_sentiment_label)));
    }
  }
  return null;
}

// An ETF profile in the build's format (fractions, not percentages).
async function liveProfile(sym) {
  const s = encodeURIComponent(sym);
  switch (keySource("etf")) {
    case "alphavantage": {
      const j = await keyFetch("alphavantage", `/query?function=ETF_PROFILE&symbol=${s}`);
      if (!j.holdings) return null;
      return { netAssets: knum(j.net_assets), expenseRatio: knum(j.net_expense_ratio), turnover: knum(j.portfolio_turnover),
        dividendYield: knum(j.dividend_yield), inception: j.inception_date, leveraged: j.leveraged,
        sectors: (j.sectors || []).slice(0, 15).map((x) => [x.sector, knum(x.weight)]),
        holdings: (j.holdings || []).slice(0, 100).map((x) => [x.symbol, x.description, knum(x.weight)]), holdingsCount: (j.holdings || []).length };
    }
    case "fmp": {
      const [info, hold, sect] = await Promise.all([`/stable/etf/info?symbol=${s}`, `/stable/etf/holdings?symbol=${s}`, `/stable/etf/sector-weightings?symbol=${s}`]
        .map((u) => keyFetch("fmp", u).catch(() => [])));
      const i = (Array.isArray(info) ? info[0] : info) || {}, h = Array.isArray(hold) ? hold : [];
      if (!i.symbol && !h.length) return null;
      const pct = (v) => (knum(v) == null ? null : knum(v) / 100);
      return { netAssets: knum(i.assetsUnderManagement), expenseRatio: pct(i.expenseRatio), turnover: null, dividendYield: null,
        inception: i.inceptionDate, sectors: (Array.isArray(sect) ? sect : []).slice(0, 15).map((x) => [x.sector, pct(String(x.weightPercentage).replace("%", ""))]),
        holdings: h.slice(0, 100).map((x) => [x.asset, x.name, pct(x.weightPercentage)]), holdingsCount: knum(i.holdingsCount) || h.length };
    }
  }
  return null;
}

// Gold and silver per troy ounce: a page document like data/m/<id>.json.
const METALS = { XAU: ["GOLD", "Gold"], XAG: ["SILVER", "Silver"] };
async function liveMetalDoc(id) {
  if (!METALS[id]) return null;
  const cutoff = isoDay(Date.now() - 2 * 365 * 864e5);
  let prices = null;
  const src = keySource("metals");
  if (src === "alphavantage") {
    const j = await keyFetch("alphavantage", `/query?function=GOLD_SILVER_HISTORY&symbol=${METALS[id][0]}&interval=daily`);
    prices = (j.data || []).map((p) => [p.date, +p.price, 0]);
  } else if (src === "twelvedata") {
    prices = (await tdSeries(`${id}/USD`, "1day", 520)).map((v) => [v.datetime.slice(0, 10), knum(v.close), 0]);
  }
  if (!prices) return null;
  prices = kAsc(prices.filter((p) => p[1] > 0 && p[0] >= cutoff));
  if (prices.length < 2) return null;
  const last = prices.at(-1)[1], prev = prices.at(-2)[1], year = prices.slice(-252).map((p) => p[1]);
  return { type: "spot", symbol: id, name: METALS[id][1], id, group: "Precious metals", unit: "USD per troy ounce",
    priceSource: KEY_PROVIDERS[src].name, asOf: prices.at(-1)[0], last, change: last - prev, changePct: last / prev - 1,
    high52: Math.max(...year), low52: Math.min(...year), prices };
}
// The same, as list rows for the commodities page.
async function liveMetals() {
  const out = [];
  for (const id of Object.keys(METALS)) {
    try {
      const d = await liveMetalDoc(id);
      if (d) out.push({ s: id, id, n: d.name, g: d.group, u: d.unit, spot: 1, p: d.last, c: d.changePct, v: null, k: d.prices.slice(-30).map((p) => p[1]) });
    } catch { /* quota or key problem: leave the metal out */ }
  }
  return out;
}

// ------------------------------------------------------------ settings dialog

const keyBtn = document.getElementById("keys-btn");

function updateKeyButton() {
  if (!keyBtn) return;
  const n = Object.keys(KEYS).length;
  keyBtn.classList.toggle("on", n > 0);
  keyBtn.dataset.n = n || "";
  // In the Android app the data-sources notice shows only once the user has added keys of
  // their own; the website always shows it.
  const src = document.getElementById("btn-sources");
  if (src) src.hidden = !!APP && n === 0 && !vaultExists();
}

function showKeys() {
  const locked = vaultExists() && !Object.keys(KEYS).length;
  const cats = Object.keys(KEY_CATEGORIES);
  const pickRow = (c) => `<label class="key-cat"><span><b>${t("kc." + c)}</b><small class="muted">${t("kc." + c + ".d")}</small></span>
    <select data-cat="${c}" aria-label="${t("kc." + c)}">
      <option value="">${t("keys.auto")}</option>
      ${KEY_CATEGORIES[c].map((p) => `<option value="${p}" ${PICK[c] === p ? "selected" : ""}>${esc(KEY_PROVIDERS[p].name)}</option>`).join("")}
      <option value="off" ${PICK[c] === "off" ? "selected" : ""}>${t("keys.off")}</option>
    </select></label>`;
  const field = (p) => `<label class="key-f" data-field="${p}"><span><b>${esc(KEY_PROVIDERS[p].name)}</b><small class="muted" data-uses="${p}"></small></span>
    <span class="key-row"><input type="password" data-p="${p}" value="${esc(KEYS[p] || "")}" autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="100" aria-label="${esc(KEY_PROVIDERS[p].name)}">
    <button type="button" class="st-btn" data-test="${p}">${t("keys.test")}</button></span>
    <a href="${KEY_PROVIDERS[p].url}" target="_blank" rel="noopener noreferrer">${t("keys.get")}</a> <small class="key-res" data-res="${p}"></small></label>`;
  const body = openModal(t("keys.title"), `
    <p>${t("keys.intro")}</p>
    ${locked ? `<div class="key-unlock"><p>${t("keys.locked")}</p><span class="key-row"><input type="password" id="key-pass-open" autocomplete="off" aria-label="${t("keys.pass")}" placeholder="${t("keys.pass")}">
      <button type="button" class="st-btn" id="key-open">${t("keys.unlock")}</button></span><small class="key-res" id="key-open-res"></small></div>` : ""}
    <h3 class="key-h">${t("keys.step1")}</h3>
    <div class="key-cats">${cats.map(pickRow).join("")}</div>
    <h3 class="key-h">${t("keys.step2")}</h3>
    <p class="muted key-none" hidden>${t("keys.none")}</p>
    ${Object.keys(KEY_PROVIDERS).map(field).join("")}
    <label class="lf-chk key-remember"><input type="checkbox" id="key-remember" ${vaultExists() ? "checked" : ""}> ${t("keys.remember")}</label>
    <input type="password" id="key-pass" autocomplete="new-password" placeholder="${t("keys.passNew")}" aria-label="${t("keys.passNew")}" ${vaultExists() ? "" : "hidden"}>
    <ul class="key-safe">${["keys.s1", "keys.s2", "keys.s3", "keys.s6", "keys.s4", "keys.s7", "keys.s5"].map((k) => `<li>${t(k)}</li>`).join("")}</ul>`,
    `<button type="button" class="st-btn" id="key-forget">${t("keys.forget")}</button>${vaultExists() && !locked ? `<button type="button" class="st-btn" id="key-lock">${t("keys.lock")}</button>` : ""}<button type="button" class="st-btn primary" id="key-save">${t("keys.save")}</button>`);
  const box = body.parentElement;
  const remember = box.querySelector("#key-remember"), pass = box.querySelector("#key-pass");
  remember.addEventListener("change", () => { pass.hidden = !remember.checked; });
  const picks = () => Object.fromEntries([...box.querySelectorAll("select[data-cat]")].map((s) => [s.dataset.cat, s.value]).filter(([, v]) => v));
  const typed = (p) => box.querySelector(`input[data-p="${p}"]`).value.trim();
  // A provider's field shows when a data type is set to it, or when it already holds a key.
  // With "automatic", the first provider of the type that has a key serves it.
  const refresh = () => {
    const pk = picks(), uses = {};
    for (const c of cats) {
      if (pk[c] === "off") continue;
      const p = pk[c] || KEY_CATEGORIES[c].find((x) => typed(x));
      if (p) (uses[p] ||= []).push(t("kc." + c));
    }
    let shown = 0;
    for (const p of Object.keys(KEY_PROVIDERS)) {
      const on = !!uses[p] || !!typed(p) || Object.values(pk).includes(p);
      box.querySelector(`[data-field="${p}"]`).hidden = !on;
      box.querySelector(`[data-uses="${p}"]`).textContent = uses[p] ? uses[p].join(", ") : t("keys.unused");
      shown += on;
    }
    box.querySelector(".key-none").hidden = shown > 0;
  };
  box.querySelectorAll("select[data-cat]").forEach((s) => s.addEventListener("change", refresh));
  box.querySelectorAll("input[data-p]").forEach((i) => i.addEventListener("change", refresh));
  refresh();
  const read = () => Object.fromEntries(Object.keys(KEY_PROVIDERS).map((p) => [p, typed(p)]).filter(([, v]) => v));
  box.querySelectorAll("[data-test]").forEach((b) => b.addEventListener("click", async () => {
    const p = b.dataset.test, v = typed(p), res = box.querySelector(`[data-res="${p}"]`);
    if (!KEY_FORMAT.test(v)) { res.textContent = t("keys.bad"); res.className = "key-res down"; return; }
    const keep = KEYS; KEYS = { ...KEYS, [p]: v }; KEY_CACHE.clear();
    res.textContent = t("loading"); res.className = "key-res muted";
    try {
      await keyFetch(p, KEY_PROVIDERS[p].test);
      res.textContent = t("keys.ok"); res.className = "key-res up";
    } catch (e) {
      // A request the browser could not complete at all is most often one the provider does not allow from web pages.
      res.textContent = t(e instanceof TypeError ? "keys.blocked" : "keys.fail"); res.className = "key-res down";
    }
    KEYS = keep; KEY_CACHE.clear();
  }));
  box.querySelector("#key-open")?.addEventListener("click", async () => {
    const res = box.querySelector("#key-open-res");
    try { await openVault(box.querySelector("#key-pass-open").value); closeModal(); route(); }
    catch { res.textContent = t("keys.wrongPass"); res.className = "key-res down"; }
  });
  box.querySelector("#key-forget").addEventListener("click", () => { forgetKeys(); closeModal(); route(); });
  box.querySelector("#key-lock")?.addEventListener("click", () => { lockKeys(); closeModal(); route(); });
  box.querySelector("#key-save").addEventListener("click", async () => {
    const next = read();
    const bad = Object.entries(next).find(([, v]) => !KEY_FORMAT.test(v));
    if (bad) { const r = box.querySelector(`[data-res="${bad[0]}"]`); r.textContent = t("keys.bad"); r.className = "key-res down"; return; }
    if (remember.checked && pass.value.length < 8) { pass.focus(); pass.setCustomValidity(t("keys.passShort")); pass.reportValidity(); return; }
    setPick(picks());
    setKeys(next, remember.checked);
    if (remember.checked && Object.keys(KEYS).length) { await saveVault(pass.value); armIdleLock(); }
    closeModal(); route();
  });
}

keyBtn?.addEventListener("click", showKeys);
updateKeyButton();
if (Object.keys(KEYS).length) armIdleLock();
