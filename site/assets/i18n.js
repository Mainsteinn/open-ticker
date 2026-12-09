"use strict";

// Interface text in English, Turkish and German. t("key", {n: 5}) fills {n}.
// Data from the sources (company names, tickers) stays as published.

const STR = {
  en: {
    "tab.stocks": "Stocks", "tab.etfs": "ETFs", "tab.crypto": "Crypto", "tab.commodities": "Commodities",
    "noun.stocks": "Nasdaq stocks", "noun.etfs": "US-listed ETFs", "noun.crypto": "largest coins", "noun.commodities": "commodity prices and funds",
    "search": "Search stocks, ETFs, crypto, commodities", "loading": "Loading…",
    "notBuilt": "This data has not been built yet. It is refreshed once a day; check back soon.",
    "closeOf": "close of {d}", "upDown": "{u} up, {d} down",
    "heroText": "Free daily prices, charts and returns for {n} {noun}.", "heroEtf": " Top ETFs include their holdings.",
    "breadthTitle": "{p}% rose", "advancing": "{p}% advancing", "declining": "{p}% declining",
    "gainers": "Top gainers", "losers": "Top losers", "all": "All {x}", "filter": "Filter",
    "watchlist": "Watchlist", "watchEmpty": "Open any item and tap <b>+ Watch</b> to keep it here. Your list stays in this browser.",
    "col.name": "Name", "col.price": "Price", "col.day": "Day", "col.mcap": "Market cap", "col.dvol": "$ Volume", "col.30d": "30 days",
    "more": "Show more ({n} left)", "noHistory": "No price history available yet.", "chart": "Price chart",
    "r.1W": "1W", "r.1M": "1M", "r.3M": "3M", "r.YTD": "YTD", "r.1Y": "1Y", "r.2Y": "2Y",
    "past.7": "Past week", "past.31": "Past month", "past.92": "Past 3 months", "past.ytd": "Year to date", "past.366": "Past year", "past.731": "Past 2 years",
    "stats": "Statistics", "s.1w": "1 week", "s.1m": "1 month", "s.3m": "3 months", "s.ytd": "Year to date", "s.1y": "1 year",
    "s.hi52": "52-week high", "s.lo52": "52-week low", "s.fromHi": "From 52-week high",
    "s.mcap": "Market cap", "s.rank": "Rank", "s.supply": "Circulating supply", "s.maxSupply": "Max supply", "s.none": "None",
    "s.ath": "All-time high", "s.vol24": "24h volume", "s.vol": "Volume", "s.avgVol": "Avg. volume (20d)", "s.dvol": "Dollar volume",
    "s.assets": "Net assets", "s.expense": "Expense ratio", "s.yield": "Dividend yield", "s.holdings": "Holdings",
    "topHold": "Top holdings", "top10": "Top 10 = {p} of the fund", "h.num": "#", "h.holding": "Holding", "h.weight": "Weight",
    "showAll": "Show all {n} listed holdings", "sectors": "Sectors", "holdNote": "Holdings as reported to Alpha Vantage, updated {d}.",
    "noHold": "Holdings for this ETF are not available yet. The most traded ETFs are refreshed in turn every day.",
    "src.Massive": "End-of-day prices from Massive.", "src.CoinGecko": 'Crypto prices from <a href="https://www.coingecko.com" rel="noopener">CoinGecko</a>.',
    "src.FRED": 'Spot prices from <a href="https://fred.stlouisfed.org" rel="noopener">FRED</a>, Federal Reserve Bank of St. Louis.',
    "lastPoint": "Last data point {d}.", "noPrices": "No price data for this item yet.",
    "notFound": "{x} not found", "tryOther": "Try the search box above.",
    "watch": "+ Watch", "watching": "✓ Watching",
    "lastPrice": "Last price", "dayChange": "Day change", "change24": "24h change", "range52": "52-week range",
    "type.stock": "Stock", "type.etf": "ETF", "type.fund": "Commodity fund", "type.crypto": "Crypto", "type.spot": "Spot commodity",
    "updated": "Data updated {d}",
    "foot.sources": 'Stock and ETF prices from Massive · Crypto from <a href="https://www.coingecko.com" rel="noopener">CoinGecko</a> · Spot commodities from <a href="https://fred.stlouisfed.org" rel="noopener">FRED</a> · ETF holdings from Alpha Vantage · Logos from <a href="https://www.npmjs.com/package/us-stock-logos" rel="noopener">us-stock-logos</a>; trademarks belong to their owners',
    "foot.note": "Daily data, may be delayed. Not investment advice.",
    "settings": "Settings", "theme": "Theme", "th.system": "System", "th.light": "Light", "th.dark": "Dark", "language": "Language",
  },
  tr: {
    "tab.stocks": "Hisseler", "tab.etfs": "ETF'ler", "tab.crypto": "Kripto", "tab.commodities": "Emtialar",
    "noun.stocks": "Nasdaq hissesi", "noun.etfs": "ABD'de işlem gören ETF", "noun.crypto": "büyük kripto para", "noun.commodities": "emtia fiyatı ve fonu",
    "search": "Hisse, ETF, kripto, emtia ara", "loading": "Yükleniyor…",
    "notBuilt": "Bu veri henüz oluşturulmadı. Günde bir kez yenilenir; biraz sonra tekrar bakın.",
    "closeOf": "{d} kapanışı", "upDown": "{u} yükselen, {d} düşen",
    "heroText": "{n} {noun} için ücretsiz günlük fiyat, grafik ve getiriler.", "heroEtf": " Büyük ETF'lerin portföyleri de var.",
    "breadthTitle": "%{p} yükseldi", "advancing": "%{p} yükselen", "declining": "%{p} düşen",
    "gainers": "En çok yükselenler", "losers": "En çok düşenler", "all": "Tüm {x}", "filter": "Filtrele",
    "watchlist": "İzleme listesi", "watchEmpty": "Herhangi bir sayfada <b>+ İzle</b>'ye dokunun, burada görünsün. Liste yalnızca bu tarayıcıda tutulur.",
    "col.name": "Ad", "col.price": "Fiyat", "col.day": "Gün", "col.mcap": "Piyasa değeri", "col.dvol": "$ Hacim", "col.30d": "30 gün",
    "more": "Daha fazla göster ({n} kaldı)", "noHistory": "Henüz fiyat geçmişi yok.", "chart": "Fiyat grafiği",
    "r.1W": "1H", "r.1M": "1A", "r.3M": "3A", "r.YTD": "YB", "r.1Y": "1Y", "r.2Y": "2Y",
    "past.7": "Son 1 hafta", "past.31": "Son 1 ay", "past.92": "Son 3 ay", "past.ytd": "Yılbaşından beri", "past.366": "Son 1 yıl", "past.731": "Son 2 yıl",
    "stats": "İstatistikler", "s.1w": "1 hafta", "s.1m": "1 ay", "s.3m": "3 ay", "s.ytd": "Yılbaşından beri", "s.1y": "1 yıl",
    "s.hi52": "52 haftalık en yüksek", "s.lo52": "52 haftalık en düşük", "s.fromHi": "52 haftalık zirveden",
    "s.mcap": "Piyasa değeri", "s.rank": "Sıra", "s.supply": "Dolaşımdaki arz", "s.maxSupply": "Azami arz", "s.none": "Yok",
    "s.ath": "Tüm zamanların zirvesi", "s.vol24": "24 saatlik hacim", "s.vol": "Hacim", "s.avgVol": "Ort. hacim (20g)", "s.dvol": "Dolar hacmi",
    "s.assets": "Net varlık", "s.expense": "Gider oranı", "s.yield": "Temettü verimi", "s.holdings": "Varlık sayısı",
    "topHold": "En büyük varlıklar", "top10": "İlk 10 = fonun {p} kadarı", "h.num": "#", "h.holding": "Varlık", "h.weight": "Ağırlık",
    "showAll": "Listelenen {n} varlığın tümünü göster", "sectors": "Sektörler", "holdNote": "Varlıklar Alpha Vantage verisidir, {d} tarihinde güncellendi.",
    "noHold": "Bu ETF'in portföyü henüz yok. En çok işlem gören ETF'ler her gün sırayla güncellenir.",
    "src.Massive": "Gün sonu fiyatları Massive'den.", "src.CoinGecko": 'Kripto fiyatları <a href="https://www.coingecko.com" rel="noopener">CoinGecko</a>\'dan.',
    "src.FRED": 'Spot fiyatlar <a href="https://fred.stlouisfed.org" rel="noopener">FRED</a>\'den (St. Louis Fed).',
    "lastPoint": "Son veri {d}.", "noPrices": "Bu kalem için henüz fiyat verisi yok.",
    "notFound": "{x} bulunamadı", "tryOther": "Yukarıdaki arama kutusunu deneyin.",
    "watch": "+ İzle", "watching": "✓ İzleniyor",
    "lastPrice": "Son fiyat", "dayChange": "Günlük değişim", "change24": "24 saatlik değişim", "range52": "52 haftalık aralık",
    "type.stock": "Hisse", "type.etf": "ETF", "type.fund": "Emtia fonu", "type.crypto": "Kripto", "type.spot": "Spot emtia",
    "updated": "Veri güncellendi: {d}",
    "foot.sources": 'Hisse ve ETF fiyatları Massive · Kripto <a href="https://www.coingecko.com" rel="noopener">CoinGecko</a> · Spot emtia <a href="https://fred.stlouisfed.org" rel="noopener">FRED</a> · ETF portföyleri Alpha Vantage · Logolar <a href="https://www.npmjs.com/package/us-stock-logos" rel="noopener">us-stock-logos</a>; markalar sahiplerine aittir',
    "foot.note": "Günlük veri, gecikmeli olabilir. Yatırım tavsiyesi değildir.",
    "settings": "Ayarlar", "theme": "Tema", "th.system": "Sistem", "th.light": "Açık", "th.dark": "Koyu", "language": "Dil",
  },
  de: {
    "tab.stocks": "Aktien", "tab.etfs": "ETFs", "tab.crypto": "Krypto", "tab.commodities": "Rohstoffe",
    "noun.stocks": "Nasdaq-Aktien", "noun.etfs": "in den USA gelistete ETFs", "noun.crypto": "größte Coins", "noun.commodities": "Rohstoffpreise und -fonds",
    "search": "Aktien, ETFs, Krypto, Rohstoffe suchen", "loading": "Wird geladen…",
    "notBuilt": "Diese Daten wurden noch nicht erstellt. Sie werden einmal täglich aktualisiert; schauen Sie bald wieder vorbei.",
    "closeOf": "Schluss vom {d}", "upDown": "{u} im Plus, {d} im Minus",
    "heroText": "Kostenlose Tageskurse, Charts und Renditen für {n} {noun}.", "heroEtf": " Große ETFs mit ihren Positionen.",
    "breadthTitle": "{p} % gestiegen", "advancing": "{p} % gestiegen", "declining": "{p} % gefallen",
    "gainers": "Größte Gewinner", "losers": "Größte Verlierer", "all": "Alle {x}", "filter": "Filtern",
    "watchlist": "Beobachtungsliste", "watchEmpty": "Öffnen Sie einen Wert und tippen Sie auf <b>+ Beobachten</b>. Die Liste bleibt in diesem Browser.",
    "col.name": "Name", "col.price": "Kurs", "col.day": "Tag", "col.mcap": "Marktkap.", "col.dvol": "$-Umsatz", "col.30d": "30 Tage",
    "more": "Mehr anzeigen (noch {n})", "noHistory": "Noch kein Kursverlauf verfügbar.", "chart": "Kurschart",
    "r.1W": "1W", "r.1M": "1M", "r.3M": "3M", "r.YTD": "YTD", "r.1Y": "1J", "r.2Y": "2J",
    "past.7": "Letzte Woche", "past.31": "Letzter Monat", "past.92": "Letzte 3 Monate", "past.ytd": "Seit Jahresbeginn", "past.366": "Letztes Jahr", "past.731": "Letzte 2 Jahre",
    "stats": "Kennzahlen", "s.1w": "1 Woche", "s.1m": "1 Monat", "s.3m": "3 Monate", "s.ytd": "Seit Jahresbeginn", "s.1y": "1 Jahr",
    "s.hi52": "52-Wochen-Hoch", "s.lo52": "52-Wochen-Tief", "s.fromHi": "Abstand zum 52W-Hoch",
    "s.mcap": "Marktkapitalisierung", "s.rank": "Rang", "s.supply": "Umlaufmenge", "s.maxSupply": "Maximale Menge", "s.none": "Keine",
    "s.ath": "Allzeithoch", "s.vol24": "24h-Volumen", "s.vol": "Volumen", "s.avgVol": "Ø Volumen (20T)", "s.dvol": "Dollar-Umsatz",
    "s.assets": "Fondsvolumen", "s.expense": "Kostenquote", "s.yield": "Dividendenrendite", "s.holdings": "Positionen",
    "topHold": "Größte Positionen", "top10": "Top 10 = {p} des Fonds", "h.num": "#", "h.holding": "Position", "h.weight": "Gewicht",
    "showAll": "Alle {n} gelisteten Positionen zeigen", "sectors": "Sektoren", "holdNote": "Positionen laut Alpha Vantage, aktualisiert am {d}.",
    "noHold": "Für diesen ETF liegen noch keine Positionen vor. Die meistgehandelten ETFs werden täglich der Reihe nach aktualisiert.",
    "src.Massive": "Schlusskurse von Massive.", "src.CoinGecko": 'Kryptokurse von <a href="https://www.coingecko.com" rel="noopener">CoinGecko</a>.',
    "src.FRED": 'Spotpreise von <a href="https://fred.stlouisfed.org" rel="noopener">FRED</a>, Federal Reserve Bank of St. Louis.',
    "lastPoint": "Letzter Datenpunkt {d}.", "noPrices": "Für diesen Wert gibt es noch keine Kursdaten.",
    "notFound": "{x} nicht gefunden", "tryOther": "Versuchen Sie die Suche oben.",
    "watch": "+ Beobachten", "watching": "✓ Beobachtet",
    "lastPrice": "Letzter Kurs", "dayChange": "Tagesänderung", "change24": "24h-Änderung", "range52": "52-Wochen-Spanne",
    "type.stock": "Aktie", "type.etf": "ETF", "type.fund": "Rohstofffonds", "type.crypto": "Krypto", "type.spot": "Spot-Rohstoff",
    "updated": "Daten aktualisiert: {d}",
    "foot.sources": 'Aktien- und ETF-Kurse von Massive · Krypto von <a href="https://www.coingecko.com" rel="noopener">CoinGecko</a> · Spot-Rohstoffe von <a href="https://fred.stlouisfed.org" rel="noopener">FRED</a> · ETF-Positionen von Alpha Vantage · Logos von <a href="https://www.npmjs.com/package/us-stock-logos" rel="noopener">us-stock-logos</a>; Marken gehören ihren Inhabern',
    "foot.note": "Tagesdaten, ggf. verzögert. Keine Anlageberatung.",
    "settings": "Einstellungen", "theme": "Design", "th.system": "System", "th.light": "Hell", "th.dark": "Dunkel", "language": "Sprache",
  },
};

// Words that come from the data: commodity groups and labels, ETF sectors.
const TERMS = {
  tr: {
    "Energy": "Enerji", "Precious metals": "Değerli metaller", "Industrial metals": "Endüstriyel metaller", "Agriculture": "Tarım", "Broad": "Geniş sepet",
    "Gold": "Altın", "Silver": "Gümüş", "Platinum": "Platin", "Palladium": "Paladyum", "Copper": "Bakır", "Base metals": "Baz metaller",
    "Crude oil (WTI)": "Ham petrol (WTI)", "Crude oil (Brent)": "Ham petrol (Brent)", "Natural gas": "Doğalgaz", "Gasoline": "Benzin",
    "Corn": "Mısır", "Wheat": "Buğday", "Soybeans": "Soya", "Sugar": "Şeker", "Broad commodities": "Geniş emtia sepeti",
    "WTI crude oil": "WTI ham petrol", "Brent crude oil": "Brent ham petrol", "Henry Hub natural gas": "Henry Hub doğalgaz",
    "USD per barrel": "varil başına USD", "USD per million BTU": "milyon BTU başına USD",
    "INFORMATION TECHNOLOGY": "Bilgi teknolojileri", "FINANCIALS": "Finans", "HEALTH CARE": "Sağlık", "CONSUMER DISCRETIONARY": "İsteğe bağlı tüketim",
    "COMMUNICATION SERVICES": "İletişim hizmetleri", "INDUSTRIALS": "Sanayi", "CONSUMER STAPLES": "Temel tüketim", "ENERGY": "Enerji",
    "UTILITIES": "Kamu hizmetleri", "REAL ESTATE": "Gayrimenkul", "MATERIALS": "Hammadde",
  },
  de: {
    "Energy": "Energie", "Precious metals": "Edelmetalle", "Industrial metals": "Industriemetalle", "Agriculture": "Agrar", "Broad": "Breit gestreut",
    "Gold": "Gold", "Silver": "Silber", "Platinum": "Platin", "Palladium": "Palladium", "Copper": "Kupfer", "Base metals": "Basismetalle",
    "Crude oil (WTI)": "Rohöl (WTI)", "Crude oil (Brent)": "Rohöl (Brent)", "Natural gas": "Erdgas", "Gasoline": "Benzin",
    "Corn": "Mais", "Wheat": "Weizen", "Soybeans": "Sojabohnen", "Sugar": "Zucker", "Broad commodities": "Breiter Rohstoffkorb",
    "WTI crude oil": "Rohöl WTI", "Brent crude oil": "Rohöl Brent", "Henry Hub natural gas": "Erdgas Henry Hub",
    "USD per barrel": "USD je Barrel", "USD per million BTU": "USD je Mio. BTU",
    "INFORMATION TECHNOLOGY": "Informationstechnologie", "FINANCIALS": "Finanzen", "HEALTH CARE": "Gesundheit", "CONSUMER DISCRETIONARY": "Nicht-Basiskonsumgüter",
    "COMMUNICATION SERVICES": "Kommunikationsdienste", "INDUSTRIALS": "Industrie", "CONSUMER STAPLES": "Basiskonsumgüter", "ENERGY": "Energie",
    "UTILITIES": "Versorger", "REAL ESTATE": "Immobilien", "MATERIALS": "Grundstoffe",
  },
};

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
  return p;
}
function savePrefs(p) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch { /* private mode */ }
}

const PREFS = loadPrefs();
let LANG = PREFS.lang;
let LOC = LOCALES[LANG];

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
  const dark = PREFS.theme === "dark" || (PREFS.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#081221" : "#0f2a47");
}
applyTheme();
