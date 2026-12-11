"use strict";
// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker

// Interface text in English, Turkish and German. t("key", {n: 5}) fills {n}.
// Data from the sources (company names, tickers) stays as published.

const STR = {
  en: {
    "tab.stocks": "Stocks", "tab.etfs": "ETFs", "tab.crypto": "Crypto", "tab.commodities": "Commodities",
    "noun.stocks": "Nasdaq stocks", "noun.etfs": "US-listed ETFs", "noun.crypto": "largest cryptocurrencies", "noun.commodities": "commodity prices and funds",
    "search": "Search stocks, ETFs, crypto, commodities", "loading": "Loading…",
    "notBuilt": "Data for this section is not yet available. It is updated once per trading day.",
    "closeOf": "close of {d}", "upDown": "{u} up, {d} down",
    "heroText": "Daily closing prices, charts and returns for {n} {noun}.", "heroEtf": " Holdings are shown for the largest ETFs.",
    "breadthTitle": "{p}% rose", "advancing": "{p}% advancing", "declining": "{p}% declining",
    "gainers": "Top gainers", "losers": "Top losers", "all": "All {x}", "filter": "Filter",
    "watchlist": "Watchlist", "csv.title": "Download the watchlist as a CSV file", "watchEmpty": "Use the <b>+ Watch</b> button on an instrument's page to add it to your watchlist. The list is stored only in this browser.",
    "col.name": "Name", "col.price": "Price", "col.day": "Day", "col.mcap": "Market cap", "col.dvol": "$ Volume", "col.30d": "30 days",
    "more": "Show more ({n} left)", "noHistory": "Price history is not yet available.", "chart": "Price chart",
    "r.1W": "1W", "r.1M": "1M", "r.3M": "3M", "r.YTD": "YTD", "r.1Y": "1Y", "r.2Y": "2Y",
    "past.7": "Past week", "past.31": "Past month", "past.92": "Past 3 months", "past.ytd": "Year to date", "past.366": "Past year", "past.731": "Past 2 years",
    "stats": "Statistics", "s.1w": "1 week", "s.1m": "1 month", "s.3m": "3 months", "s.ytd": "Year to date", "s.1y": "1 year",
    "s.hi52": "52-week high", "s.lo52": "52-week low", "s.fromHi": "From 52-week high",
    "s.mcap": "Market cap", "s.rank": "Rank", "s.supply": "Circulating supply", "s.maxSupply": "Max supply", "s.none": "None", "s.dividend": "Dividend", "s.yieldEst": "Dividend yield (est.)", "s.nextEx": "Next ex-dividend", "s.lastEx": "Last ex-dividend", "s.payDate": "Payment date", "s.split": "Upcoming split", "freq.0": "one-time", "freq.1": "annual", "freq.2": "semi-annual", "freq.4": "quarterly", "freq.12": "monthly", "freq.24": "twice monthly", "freq.52": "weekly",
    "s.ath": "All-time high", "s.vol24": "24h volume", "s.vol": "Volume", "s.avgVol": "Avg. volume (20d)", "s.dvol": "Dollar volume",
    "s.assets": "Net assets", "s.expense": "Expense ratio", "s.yield": "Dividend yield", "s.holdings": "Holdings",
    "topHold": "Top holdings", "top10": "Top 10 = {p} of the fund", "h.num": "#", "h.holding": "Holding", "h.weight": "Weight",
    "showAll": "Show all {n} listed holdings", "sectors": "Sectors", "holdNote": "Holdings data as reported via Alpha Vantage; last updated {d}.",
    "noHold": "Holdings data for this ETF is not yet available. The most actively traded ETFs are updated on a rotating daily schedule.",
    "src.Massive": "End-of-day prices provided by Massive.", "src.CoinGecko": "Powered by <a href=\"https://www.coingecko.com\" rel=\"noopener\">CoinGecko</a>",
    "src.FRED": "Data provided by <a href=\"https://fred.stlouisfed.org\" rel=\"noopener\">FRED</a>, Federal Reserve Bank of St. Louis.",
    "lastPoint": "Latest data point: {d}.", "noPrices": "Price data for this instrument is not yet available.",
    "notFound": "{x} not found", "tryOther": "Please use the search field above.",
    "watch": "+ Watch", "watching": "✓ Watching",
    "lastPrice": "Last price", "dayChange": "Day change", "change24": "24h change", "range52": "52-week range",
    "type.stock": "Stock", "type.etf": "ETF", "type.fund": "Commodity fund", "type.crypto": "Crypto", "type.spot": "Spot commodity",
    "updated": "Data updated {d}",
    "h.indices": "US index funds",
    "h.spot": "Spot prices",
    "h.crypto": "Crypto market",
    "h.funds": "Commodity funds",
    "chartRange": "Chart range",
    "type.index": "Index",
    "src.AlphaVantage": "Spot prices provided by Alpha Vantage.",
    "m.cap": "Total market cap",
    "m.vol": "24h volume",
    "m.btcDom": "Bitcoin dominance",
    "m.ethDom": "Ether dominance",
    "m.fng": "Fear & Greed",
    "m.fngYear": "Fear & Greed index, 1 year",
    "m.btcYear": "Bitcoin share of the top 100 coins, 1 year",
    "m.note": "Market totals provided by CoinGecko. Fear & Greed Index provided by <a href=\"https://alternative.me/crypto/fear-and-greed-index/\" rel=\"noopener\">alternative.me</a> (0: extreme fear, 100: extreme greed).",
    "fng.xfear": "Extreme fear",
    "fng.fear": "Fear",
    "fng.neutral": "Neutral",
    "fng.greed": "Greed",
    "fng.xgreed": "Extreme greed",
    "ta.title": "Technical analysis",
    "ta.basis": "From daily closes",
    "ta.summary": "Summary",
    "ta.counts": "{b} bullish · {n} neutral · {s} bearish",
    "ta.ind": "Indicator",
    "ta.value": "Value",
    "ta.signal": "Signal",
    "ta.note": "Indicators are calculated automatically from daily closing prices and describe historical price behaviour. They do not constitute investment advice.",
    "ta.above": "Price above the average",
    "ta.below": "Price below the average",
    "ta.cross": "SMA 50 / 200",
    "ta.golden": "50-day above 200-day (golden cross)",
    "ta.death": "50-day below 200-day (death cross)",
    "ta.oversold": "Oversold, below 30",
    "ta.overbought": "Overbought, above 70",
    "ta.neutralZone": "Between 30 and 70",
    "ta.macdUp": "MACD above its signal line",
    "ta.macdDown": "MACD below its signal line",
    "ta.bb": "Bollinger Bands 20/2",
    "ta.belowBand": "Below the lower band",
    "ta.aboveBand": "Above the upper band",
    "ta.inBand": "Inside the bands",
    "ta.roc": "Momentum, 1 month",
    "ta.rising": "Rising over 21 sessions",
    "ta.falling": "Falling over 21 sessions",
    "ta.vol": "Volatility (30d, annualised)",
    "ta.dd": "Max drawdown, 1 year",
    "ta.bullish": "Bullish",
    "ta.bearish": "Bearish",
    "ta.neutral": "Neutral",
    "ta.strongBull": "Strongly bullish",
    "ta.bull": "Bullish",
    "ta.strongBear": "Strongly bearish",
    "ta.bear": "Bearish",
    "news": "News this week",
    "newsWeek": "Past 7 days",
    "noNews": "No news was published about this instrument in the past seven days.",
    "newsNote": "Headlines and sentiment are provided by Massive. Articles open on the publisher's website.",
    "sent.positive": "Positive",
    "sent.negative": "Negative",
    "sent.neutral": "Neutral",
    "settings": "Settings", "theme": "Theme", "th.system": "System", "th.light": "Light", "th.dark": "Dark", "language": "Language",
    "foot.about": "Open Ticker provides end-of-day market data for US equities, exchange-traded funds, cryptocurrencies and commodities.",
    "foot.disclaimer": "All information is provided for informational purposes only and does not constitute investment advice. Data may be delayed or incomplete.",
    "foot.sourcesTitle": "Data sources",
    "foot.legalTitle": "Legal notice",
    "foot.trademarks": "Company names, logos and index names are trademarks of their respective owners; their use does not imply any affiliation or endorsement. Index data © S&P Dow Jones Indices LLC and Nasdaq, Inc., obtained via FRED.",
    "foot.built": "Developed by Mainstein",
    "fs.prices": "Equity and ETF prices, news",
    "fs.indices": "Energy prices, economic data",
    "fs.av": "ETF holdings, earnings dates",
    "fs.crypto": "Cryptocurrencies",
    "fs.fng": "Fear & Greed Index",
    "fs.logos": "Company logos",
  },
  tr: {},
  de: {},
};

// Overview tab, chart studio, press-and-hold preview.
Object.assign(STR.en, {
  "tab.overview": "Overview", "r.1D": "1D", "r.6M": "6M", "r.MAX": "Max",
  "ov.title": "Market overview", "ov.text": "A summary of US equities, ETFs, cryptocurrencies and commodities based on the latest closing prices.",
  "ov.period": "Period", "ov.sectors": "US sectors", "ov.sectorsNote": "Select Sector SPDR ETFs",
  "ov.map": "Most traded stocks", "ov.mapNote": "Box size by dollar volume", "ov.crypto": "Cryptocurrencies by market cap",
  "ov.comm": "Commodities", "ov.breadth": "Market breadth", "ov.adv": "{u} up · {d} down", "ov.movers": "Largest moves among liquid stocks", "ov.all": "View all",
  "ov.rowIx": "US indices", "ov.rowCm": "Commodities", "ov.rowCr": "Crypto",
  "ov.health": "Trend and momentum", "ov.healthNote": "Liquid US stocks", "ov.a50": "Above 50-day average", "ov.a200": "Above 200-day average",
  "ov.hi": "Near 52-week high", "ov.lo": "Near 52-week low", "ov.ob": "Overbought (RSI above 70)", "ov.os": "Oversold (RSI below 30)", "ov.ofN": "{n} of {t}",
  "ov.rel": "Index funds, relative performance", "ov.relNote": "Last 30 sessions, change from the first day",
  "ov.cross": "Performance across assets", "ov.crossNote": "Funds, spot prices and coins over the chosen period",
  "sec.XLK": "Technology", "sec.XLF": "Financials", "sec.XLV": "Health care", "sec.XLY": "Consumer discretionary", "sec.XLC": "Communication",
  "sec.XLI": "Industrials", "sec.XLP": "Consumer staples", "sec.XLE": "Energy", "sec.XLU": "Utilities", "sec.XLRE": "Real estate", "sec.XLB": "Materials",
  "lp.open": "Open page", "lp.close": "Close", "lp.hint": "Press and hold any instrument to preview it in place.",
  "cs.title": "Chart studio", "cs.open": "Chart studio", "cs.name": "Chart name", "cs.save": "Save", "cs.saveNew": "Save as new", "cs.png": "Export PNG",
  "cs.savedOk": "Saved", "cs.storeFail": "The chart could not be saved in this browser.",
  "cs.type": "Chart type", "cs.line": "Line", "cs.area": "Area", "cs.step": "Step", "cs.log": "Log scale",
  "cs.tools": "Drawing tools", "cs.cursor": "Pan", "cs.hline": "Horizontal line", "cs.trend": "Trend line", "cs.erase": "Erase", "cs.clear": "Clear drawings",
  "cs.indicators": "Indicators", "cs.indicator": "Indicator", "cs.period": "Period", "cs.add": "Add", "cs.bb": "Bollinger",
  "cs.panes": "Lower panes", "cs.compare": "Compare", "cs.compareWith": "Add a symbol to compare", "cs.remove": "Remove", "cs.none": "No indicators",
  "cs.saved": "Saved charts", "cs.noSaved": "No saved charts yet. Saved charts are stored only in this browser.",
  "cs.help": "Drag to pan, use the mouse wheel to zoom and double-click to reset. Trend lines need two clicks. While symbols are compared, prices are shown as percentage change and drawings are hidden.",
});

Object.assign(STR.en, {
  "list.stocks": "All stocks", "list.etfs": "All ETFs", "list.crypto": "All cryptocurrencies", "list.commodities": "All commodity funds",
  "lf.search": "Search by symbol or name", "lf.filters": "Filters", "lf.presets": "Quick filters", "lf.min": "Min", "lf.max": "Max",
  "lf.p.all": "All", "lf.p.gainers": "Gainers", "lf.p.losers": "Losers", "lf.p.big": "Moves over 5%", "lf.p.active": "Most active",
  "lf.p.trendUp": "30-day uptrend", "lf.p.trendDown": "30-day downtrend",
  "lf.day": "Day change", "lf.month": "30-day change", "lf.minVol": "Min. dollar volume", "lf.minCap": "Min. market cap",
  "lf.issuer": "Issuer", "lf.group": "Group", "lf.trend": "Price vs. 30-day average", "lf.above": "Above", "lf.below": "Below",
  "lf.any": "Any", "lf.watch": "Watchlist only", "lf.reset": "Reset filters", "lf.results": "{n} results", "lf.none": "No instruments match the selected filters.",
});

Object.assign(STR.en, {
  "tl.title": "Tools", "tl.screener": "Screener", "tl.compare": "Compare", "tl.alerts": "Price alerts", "tl.calendar": "Calendar",
  "tl.screenerSub": "Find instruments by technical criteria", "tl.compareSub": "Up to four instruments side by side",
  "tl.alertsSub": "Notifications when a price level is reached", "tl.calendarSub": "Upcoming earnings and ex-dividend dates",
  "tl.install": "Install the app", "tl.installSub": "Add Open Ticker to your device",
  "sc.sub": "Ready-made technical screens across stocks, ETFs and cryptocurrencies. Selected criteria are combined.",
  "sc.class": "Asset class", "sc.presets": "Screens", "sc.results": "Results",
  "sc.oversold": "RSI below 30", "sc.overbought": "RSI above 70", "sc.above200": "Above 200-day average", "sc.below200": "Below 200-day average",
  "sc.above50": "Above 50-day average", "sc.golden": "Golden cross", "sc.death": "Death cross", "sc.nearHigh": "Within 3% of 52-week high",
  "sc.nearLow": "Within 3% of 52-week low", "sc.highVol": "High volatility", "sc.lowVol": "Low volatility",
  "sc.hint": "Select one or more screens; only instruments meeting all of them are listed.",
  "sc.vs200": "vs. 200-day avg.", "sc.fromHigh": "From 52-week high", "sc.vol": "Volatility",
  "sc.pending": "Screening data will be available after the next daily update.",
  "sc.note": "Indicators are calculated from daily closing prices and describe historical price behaviour. They do not constitute investment advice.",
  "cp.sub": "Compare returns, risk and technical indicators of up to four instruments.", "cp.add": "Add a symbol",
  "cp.empty": "Add at least one instrument to begin.", "cp.perf": "Performance", "cp.metrics": "Key figures", "cp.vs50": "vs. 50-day avg.",
  "al.sub": "Receive a browser notification when an instrument reaches a price level.",
  "al.list": "Your alerts", "al.new": "New alert", "al.pick": "Please select an instrument.", "al.search": "Search for an instrument",
  "al.when": "Condition", "al.above": "Rises to or above", "al.below": "Falls to or below", "al.price": "Price level", "al.create": "Create alert", "al.set": "Set alert",
  "al.permAsk": "Allow notifications", "al.permOn": "Notifications allowed", "al.permDenied": "Notifications are blocked in your browser settings", "al.permNone": "This browser does not support notifications.",
  "al.note": "Alerts are stored only in this browser and are checked against the latest closing prices while Open Ticker is open, including as an installed app. Prices are updated once per trading day.",
  "al.empty": "You have not created any alerts yet.", "al.active": "Active", "al.triggered": "Triggered",
  "al.hitOn": "Triggered on {d} at {p}", "al.away": "{p} away", "al.msg": "{s} reached {v}. Latest price: {p}.", "al.already": "The current price already meets this condition. Please choose another level.",
  "ca.sub": "Upcoming earnings releases and ex-dividend dates for US stocks and ETFs over the next 60 days.",
  "ca.earnings": "Earnings", "ca.dividends": "Dividends", "ca.mine": "Watchlist only", "ca.none": "No events match the selected filters.",
  "ca.pending": "Calendar data will be available after the next daily update.",
  "ca.bmo": "Before open", "ca.amc": "After close", "ca.tbd": "Time not confirmed", "ca.est": "EPS estimate", "ca.pay": "Paid {d}",
  "ca.f1": "Annual", "ca.f2": "Semi-annual", "ca.f4": "Quarterly", "ca.f12": "Monthly",
  "ca.nextEarn": "Next earnings", "ca.nextDiv": "Next ex-dividend",
  "ca.note": "Earnings dates provided by Alpha Vantage, dividends by Massive. Dates may change; please confirm with the company.",
});

Object.assign(STR.en, { "iv.title": "Interval", "iv.15": "15m", "iv.60": "1h", "iv.240": "4h", "iv.D": "1D", "iv.W": "1W",
  "iv.period": "Past {n} days", "iv.day": "Past 24 hours", "iv.noOhlc": "Candles appear once open, high and low prices are available for this period.", "cs.candle": "Candles" });

// Words that come from the data: commodity groups and labels, ETF sectors.
const TERMS = { tr: {}, de: {} };  // filled by i18n.<lang>.js

const LOCALES = { en: "en-US", tr: "tr-TR", de: "de-DE" };
const LANG_NAMES = { en: "English", tr: "Türkçe", de: "Deutsch" };
const PREF_KEY = "openticker.prefs";

function loadPrefs() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { p = {}; }
  if (!STR[p.lang]) {
    const nav = (navigator.languages || [navigator.language || "en"]).map((l) => String(l).slice(0, 2).toLowerCase());
    p.lang = nav.find((l) => STR[l]) || "en";
  }
  if (!["system", "light", "dark"].includes(p.theme)) p.theme = "system";
  if (!["on", "off"].includes(p.haptics)) p.haptics = "on";
  if (!["std", "cb"].includes(p.palette)) p.palette = "std";
  return p;
}
function savePrefs(p) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch { /* private mode */ }
}

const PREFS = loadPrefs();
let LANG = PREFS.lang;
let LOC = LOCALES[LANG];

// Scripts that only some pages need load on first use: the Turkish and German texts,
// the legal text, the chart studio and the tools. Same version stamp as this file.
const ASSET_V = (document.currentScript?.src.match(/[?&]v=([^&]+)/) || [])[1] || "";
const NEEDED = {};
function need(name) {
  return (NEEDED[name] ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `assets/${name}.js?v=${ASSET_V}`;
    s.onload = resolve;
    s.onerror = () => { delete NEEDED[name]; reject(new Error("could not load " + name)); };
    document.head.append(s);
  }));
}
// Switches the language once its texts are loaded. English is built in, and a language
// file that cannot load leaves the page in English rather than blank.
function setLang(lang) {
  const ready = lang === "en" ? Promise.resolve() : need("i18n." + lang).catch(() => { lang = "en"; });
  return ready.then(() => { LANG = lang; LOC = LOCALES[lang]; });
}
const I18N_READY = setLang(LANG);

// A light vibration on phones and tablets that support it (Android browsers; iOS Safari
// has no vibration API). gap: least milliseconds between two pulses, for pointer moves.
// In the Android app the page talks to the app through window.OpenTickerApp (save, share, vibrate).
const APP = typeof window.OpenTickerApp === "object" && window.OpenTickerApp ? window.OpenTickerApp : null;
const HAPTIC = !!APP || ("vibrate" in navigator && matchMedia("(pointer: coarse)").matches);
let hapticAt = 0;
function haptic(ms = 8, gap = 0) {
  if (!HAPTIC || PREFS.haptics === "off") return;
  const now = performance.now();
  if (now - hapticAt < gap) return;
  hapticAt = now;
  try { APP ? APP.vibrate(ms) : navigator.vibrate(ms); } catch { /* blocked until the first tap */ }
}

// Saves an export (CSV or PNG). blob: a Blob or a data: URL. In the app the file goes to Downloads.
async function saveFile(name, blob) {
  name = String(name).replace(/[^A-Za-z0-9._-]+/g, "-");
  if (APP) {
    const url = typeof blob === "string" ? blob : await new Promise((ok, no) => {
      const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob);
    });
    try { APP.saveFile(name, url.slice(url.indexOf(",") + 1)); } catch { /* the app refused it */ }
    return;
  }
  const a = document.createElement("a");
  a.href = typeof blob === "string" ? blob : URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  if (typeof blob !== "string") setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// The data the first screen needs is requested now, while the other scripts download.
// getJSON in app.js takes these responses instead of asking again.
const EARLY = {};
{
  const h = location.hash, pm = location.pathname.match(/^\/([scm])\/([^/]+)\/?$/);
  const m = h.match(/^#\/([scm])\/([^?]+)$/) || (!h && pm);
  const urls = ["data/index.json"];
  if (m) {
    let id = m[2];
    try { id = decodeURIComponent(id); } catch { /* left as it is */ }
    if (!(m[1] === "m" && ["NASDAQ100", "SP500", "DJIA"].includes(id)))
      urls.push(`data/${{ s: "t", c: "x", m: "m" }[m[1]]}/${encodeURIComponent(m[1] === "s" ? id.toUpperCase() : id)}.json`);
  } else if (!/^#\/(chart|screener|compare|alerts|calendar|macro)/.test(h)) {
    const c = (h.match(/^#\/(stocks|etfs|crypto|commodities)/) || [])[1];
    if (!c) urls.push("data/logos.json", "data/crypto_market.json");
    urls.push(!c ? "data/overview.json" : c === "stocks" || c === "etfs" ? `data/list/${c}.head.json` : `data/list/${c}.json`);
  }
  for (const u of urls) EARLY[u] = fetch(u, { cache: "no-cache" }).catch(() => null);
}

function t(key, vars) {
  let s = STR[LANG][key] ?? STR.en[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}
const term = (s) => (TERMS[LANG] && TERMS[LANG][s]) || s;

function applyTheme() {
  const root = document.documentElement;
  if (PREFS.theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", PREFS.theme);
  if (PREFS.palette === "cb") root.dataset.palette = "cb"; else delete root.dataset.palette;
  const dark = PREFS.theme === "dark" || (PREFS.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#081221" : "#0f2a47");
}
applyTheme();

Object.assign(STR.en, {
  "tab.macro": "Macro", "r.5Y": "5Y", "ca.economy": "Economy",
  "mc.title": "US economy", "mc.src": "Source: FRED, Federal Reserve Bank of St. Louis", "mc.next": "Upcoming releases",
  "mc.note": "Figures are the latest published readings and may be revised. Inflation is the change over 12 months.",
  "mc.pts": "pts", "mc.asof": "Reading for {d}",
  "mc.g.rates": "Interest rates", "mc.g.inflation": "Inflation", "mc.g.growth": "Growth",
  "mc.curveT": "Treasury yield curve", "mc.curveD": "Yields from 3 months to 30 years", "mc.cNow": "Latest", "mc.cMonth": "1 month ago", "mc.cYear": "1 year ago",
  "mc.g.labor": "Labor market and growth",
  "mc.fedfunds": "Fed funds rate", "mc.fedfunds.d": "Effective overnight rate",
  "mc.y2": "2-year Treasury", "mc.y2.d": "Yield", "mc.y10": "10-year Treasury", "mc.y10.d": "Yield",
  "mc.curve": "Yield curve", "mc.curve.d": "10-year minus 2-year, percentage points",
  "mc.mortgage": "30-year mortgage", "mc.mortgage.d": "Average fixed rate",
  "mc.cpi": "Consumer prices (CPI)", "mc.cpi.d": "12-month change", "mc.corecpi": "Core CPI", "mc.corecpi.d": "Excluding food and energy",
  "mc.corepce": "Core PCE prices", "mc.corepce.d": "The Fed's preferred measure",
  "mc.unrate": "Unemployment rate", "mc.unrate.d": "Share of the labor force",
  "mc.payrolls": "Nonfarm payrolls", "mc.payrolls.d": "Jobs added in the month",
  "mc.claims": "Initial jobless claims", "mc.claims.d": "Weekly",
  "mc.gdp": "Real GDP growth", "mc.gdp.d": "Quarterly, annualized",
  "ev.fomc": "Fed rate decision", "ev.fomc.d": "FOMC statement, 2:00 PM New York time",
  "ev.cpi": "Consumer Price Index", "ev.cpi.d": "Inflation, 8:30 AM New York time",
  "ev.jobs": "Employment report", "ev.jobs.d": "Payrolls and unemployment, 8:30 AM",
  "ev.gdp": "Gross domestic product", "ev.gdp.d": "Economic growth, 8:30 AM",
  "ev.pce": "Personal income and outlays", "ev.pce.d": "Includes PCE inflation, 8:30 AM",
  "ev.ppi": "Producer Price Index", "ev.ppi.d": "Wholesale inflation, 8:30 AM",
  "ev.retail": "Retail sales", "ev.retail.d": "Consumer spending, 8:30 AM",
  "ev.claims": "Jobless claims", "ev.claims.d": "Weekly, 8:30 AM",
  "ev.jolts": "Job openings (JOLTS)", "ev.jolts.d": "Labor demand, 10:00 AM",
});

Object.assign(STR.en, {
  "keys.step1": "1. Choose a provider for each kind of data", "keys.step2": "2. Enter the keys of the providers you chose",
  "keys.auto": "Automatic (first key entered)", "keys.off": "Off (use the site's data)", "keys.unused": "Not used for any data type yet",
  "keys.none": "Choose a provider above to enter its key.", "keys.blocked": "The provider did not answer this browser request. It may not allow requests from web pages on your plan.",
  "kc.daily": "US stocks and ETFs: daily prices", "kc.daily.d": "Price history and the latest close",
  "kc.intraday": "US stocks and ETFs: intraday", "kc.intraday.d": "15-minute, 1-hour and 4-hour charts",
  "kc.news": "Company news", "kc.news.d": "Headlines on stock and ETF pages",
  "kc.crypto": "Crypto", "kc.crypto.d": "Daily prices and intraday charts of coins",
  "kc.etf": "ETF profiles", "kc.etf.d": "Holdings, sectors and expense ratio",
  "kc.metals": "Gold and silver", "kc.metals.d": "Spot prices on the commodities page",
  "keys.title": "API keys", "keys.test": "Test", "keys.get": "Get a key", "keys.save": "Save", "keys.forget": "Delete all keys",
  "keys.intro": "The site works without keys. With your own keys, your browser fetches fresher prices, intraday charts for every instrument, live news and ETF holdings directly from the provider you choose for each kind of data.",
  "keys.massive": "Fresh daily prices, intraday charts for any US stock or ETF, news",
  "keys.coingecko": "Fresh prices and intraday charts for any coin",
  "keys.alphavantage": "ETF holdings for any fund, gold and silver spot prices",
  "keys.ok": "Key works.", "keys.fail": "The provider refused this key or the request.", "keys.bad": "This does not look like an API key.",
  "keys.remember": "Remember on this device, encrypted with a passphrase", "keys.passNew": "Passphrase (at least 8 characters)",
  "keys.passShort": "Use at least 8 characters.", "keys.pass": "Passphrase", "keys.unlock": "Unlock",
  "keys.locked": "Keys saved on this device are locked. Enter your passphrase to use them.", "keys.wrongPass": "Wrong passphrase.",
  "keys.s1": "Keys stay in this browser. They are sent only to their own provider, never to Open Ticker.",
  "keys.s2": "Without the option above, keys are forgotten when the browser closes.",
  "keys.s3": "Saved keys are encrypted with AES-256; the passphrase is not stored.",
  "keys.s4": "Use read-only keys where the provider offers them and do not enter keys on a shared computer.",
  "keys.s5": "Each provider's own terms apply to the data it sends you.",
});

Object.assign(STR.en, { "foot.contact": "Contact" });

Object.assign(STR.en, { "haptics": "Vibration", "on": "On", "off": "Off" });
Object.assign(STR.en, { "tp.ix": "Index funds", "tp.sec": "Sectors", "tp.spot": "Spot", "tp.coin": "Crypto", "tp.up": "Top gainers", "tp.down": "Top losers" });
Object.assign(STR.en, { "peers": "Similar companies" });
Object.assign(STR.en, {"tl.watchlist": "Watchlist", "tl.watchlistSub": "Order, group and export your list", "wl.edit": "Edit", "wl.move": "Move {s}", "wl.moveHint": "Drag, or use the arrow keys", "wl.group": "Group", "wl.none": "No group", "wl.rename": "Group name", "wl.delGroup": "Remove group", "wl.dropHere": "Drag instruments here", "wl.newPh": "New group name", "wl.add": "Add group"});
Object.assign(STR.en, {"palette": "Up and down colors", "pal.std": "Green / red", "pal.cb": "Blue / orange", "kb.title": "Keyboard shortcuts", "kb.search": "Search", "kb.watch": "Add to or remove from the watchlist", "kb.studio": "Open in the chart studio", "kb.tabs": "Overview, stocks, ETFs, crypto, commodities, macro", "kb.watchlist": "Watchlist", "kb.help": "This list", "kb.close": "Close a window or menu"});
Object.assign(STR.en, {"tab.portfolio": "Portfolio", "tab.watchlist": "Lists", "palette": "Color blind mode", "kb.tabs": "Sections, in menu order", "kb.watchlist": "Lists", "pf.value": "Market value", "pf.gain": "Total gain", "pf.day": "Today", "pf.cost": "Amount invested", "pf.trend": "Gain and loss", "pf.all": "All", "pf.inRange": "in this period", "pf.add": "Add a purchase", "pf.choose": "Choose an instrument", "pf.search": "Search a stock, ETF, coin or commodity", "pf.qty": "Quantity", "pf.date": "Purchase date", "pf.price": "Purchase price ($)", "pf.save": "Add", "pf.note": "Your portfolio is stored only in this browser and is never sent anywhere. Values use the latest daily closes and are not investment advice.", "pf.positions": "Positions", "pf.inst": "Instrument", "pf.avg": "Average cost", "pf.last": "Last", "pf.weight": "Weight", "pf.empty": "Add your first purchase above to see your gains and losses.", "wl.share": "Share", "wl.shareAll": "Share all", "wl.copied": "Link copied. Anyone with the link can view and add this list.", "wl.copyHint": "Copy this link:", "wl.sharedTitle": "Shared list: {n}", "wl.import": "Add to my lists", "wl.imported": "The list was added.", "wl.sharedName": "Shared list"});
Object.assign(STR.en, {"tab.mine": "Personal"});
Object.assign(STR.en, {"keys.lock": "Lock now", "keys.s6": "Keys unlocked on this device lock again after 30 minutes without use.", "keys.s7": "Where the provider allows it, limit the key to this site's address, and renew it if you think it was exposed."});
