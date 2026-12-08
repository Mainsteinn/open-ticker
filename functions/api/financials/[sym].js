// Cloudflare Pages Function: GET /api/financials/<SYMBOL>
//
// Returns five years of annual financials for one company, read from the SEC
// EDGAR companyfacts API (public domain data) when someone opens its page, and
// kept in Cloudflare's edge cache for a day so SEC sees few requests.

const SEC_UA = "OpenTicker 105061842+Mainsteinn@users.noreply.github.com";
const DAY = 86400;

const CONCEPTS = {
  revenue: ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax",
    "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueNet"],
  grossProfit: ["GrossProfit"],
  operatingIncome: ["OperatingIncomeLoss"],
  netIncome: ["NetIncomeLoss", "ProfitLoss"],
  epsDiluted: ["EarningsPerShareDiluted", "EarningsPerShareBasic"],
  totalAssets: ["Assets"],
  totalLiabilities: ["Liabilities"],
  equity: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
  cash: ["CashAndCashEquivalentsAtCarryingValue"],
  longTermDebt: ["LongTermDebtNoncurrent", "LongTermDebt"],
  operatingCashFlow: ["NetCashProvidedByUsedInOperatingActivities"],
  capex: ["PaymentsToAcquirePropertyPlantAndEquipment"],
  dividendsPerShare: ["CommonStockDividendsPerShareDeclared", "CommonStockDividendsPerShareCashPaid"],
};
const FLOW = new Set(["revenue", "grossProfit", "operatingIncome", "netIncome", "epsDiluted",
  "operatingCashFlow", "capex", "dividendsPerShare"]);
const ANNUAL = new Set(["10-K", "10-K/A", "20-F", "20-F/A", "40-F", "40-F/A"]);
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

function annualSeries(facts, tags, isFlow) {
  const gaap = facts.facts?.["us-gaap"] || {};
  for (const tag of tags) {
    const node = gaap[tag];
    if (!node) continue;
    const best = {};
    for (const [unit, items] of Object.entries(node.units || {})) {
      if (unit !== "USD" && unit !== "USD/shares") continue;
      for (const it of items) {
        if (!ANNUAL.has(it.form)) continue;
        if (isFlow) {
          if (!it.start) continue;
          const d = daysBetween(it.start, it.end);
          if (d < 350 || d > 380) continue;
        }
        const prev = best[it.end];
        if (!prev || (it.filed || "") >= prev.filed) best[it.end] = { val: it.val, filed: it.filed || "" };
      }
    }
    if (Object.keys(best).length) return Object.fromEntries(Object.entries(best).map(([k, v]) => [k, v.val]));
  }
  return {};
}

function sharesOutstanding(facts) {
  const items = facts.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares || [];
  if (!items.length) return null;
  const latest = items.reduce((m, i) => (i.end > m ? i.end : m), "");
  const sameEnd = items.filter((i) => i.end === latest);
  const filed = sameEnd.reduce((m, i) => ((i.filed || "") > m ? i.filed : m), "");
  // Several share classes are reported as one row each, so add them.
  return sameEnd.filter((i) => (i.filed || "") === filed).reduce((s, i) => s + i.val, 0) || null;
}

function summarize(facts, cik) {
  const series = Object.fromEntries(Object.entries(CONCEPTS).map(([k, tags]) => [k, annualSeries(facts, tags, FLOW.has(k))]));
  const anchor = Object.keys(series.revenue).length ? series.revenue : series.netIncome;
  const ends = [];
  for (const end of Object.keys(anchor).sort()) {
    // 52/53-week years can end a few days apart: keep one period end per year.
    if (ends.length && daysBetween(ends[ends.length - 1], end) < 300) ends[ends.length - 1] = end;
    else ends.push(end);
  }
  const years = ends.slice(-5).map((end) => {
    const row = { end };
    for (const k of Object.keys(CONCEPTS)) row[k] = series[k][end] ?? null;
    return row;
  });
  return { cik, years, shares: sharesOutstanding(facts) };
}

async function cachedJson(url, ttl, ctx) {
  const cache = caches.default;
  const key = new Request(url);
  const hit = await cache.match(key);
  if (hit) return hit.json();
  const r = await fetch(url, { headers: { "User-Agent": SEC_UA, "Accept-Encoding": "gzip, deflate" } });
  if (!r.ok) throw new Error(`SEC answered HTTP ${r.status}`);
  const body = await r.text();
  ctx.waitUntil(cache.put(key, new Response(body, { headers: { "Cache-Control": `public, max-age=${ttl}` } })));
  return JSON.parse(body);
}

const json = (obj, status = 200, maxAge = DAY) => new Response(JSON.stringify(obj), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}` },
});

export async function onRequestGet(ctx) {
  const sym = String(ctx.params.sym || "").toUpperCase();
  if (!/^[A-Z0-9.\-]{1,10}$/.test(sym)) return json({ error: "bad symbol" }, 400, 60);

  // The answer for this symbol may already be cached at the edge.
  const cache = caches.default;
  const selfKey = new Request(new URL(`/api/financials/${sym}`, ctx.request.url));
  const hit = await cache.match(selfKey);
  if (hit) return hit;

  try {
    const tickers = await cachedJson("https://www.sec.gov/files/company_tickers.json", DAY, ctx);
    const want = sym.replace(".", "-");
    const row = Object.values(tickers).find((t) => t.ticker.toUpperCase() === want);
    if (!row) return json({ symbol: sym, years: [], shares: null, note: "no SEC filer for this symbol" });
    const cik = row.cik_str;
    const r = await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, "0")}.json`,
      { headers: { "User-Agent": SEC_UA, "Accept-Encoding": "gzip, deflate" } });
    if (r.status === 404) return json({ symbol: sym, cik, years: [], shares: null });
    if (!r.ok) throw new Error(`SEC answered HTTP ${r.status}`);
    const out = json({ symbol: sym, ...summarize(await r.json(), cik) });
    ctx.waitUntil(cache.put(selfKey, out.clone()));
    return out;
  } catch (e) {
    // ?debug=1 answers 200 so tools that hide error bodies can read the reason.
    const debug = new URL(ctx.request.url).searchParams.has("debug");
    return json({ error: String(e.message || e) }, debug ? 200 : 502, 60);
  }
}
