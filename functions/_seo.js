// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker
// Server-rendered entry pages for instruments (/s/AAPL, /c/bitcoin, /m/SP500), so search
// engines and link previews see a title, a description and the key figures. The browser
// app takes over from there.

const SECURITY = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://api.massive.com https://api.polygon.io https://api.coingecko.com https://www.alphavantage.co https://api.twelvedata.com https://financialmodelingprep.com https://eodhd.com https://finnhub.io https://pro-api.coingecko.com; font-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
};
const KIND = {
  s: { dir: "t", label: { stock: "stock", etf: "ETF" } },
  c: { dir: "x", label: { crypto: "cryptocurrency" } },
  m: { dir: "m", label: { index: "index", spot: "commodity" } },
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v, d = 2) => (v == null ? "–" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const money = (v, unit) => {
  if (v == null) return "–";
  const d = Math.abs(v) >= 1 ? 2 : 6;
  return unit === "points" ? num(v, 2) : "$" + num(v, d);
};

export async function seoPage({ request, env, params }, kind) {
  const id = String(params.id || "").slice(0, 80);
  const safe = kind === "c" ? /^[a-z0-9-]+$/ : /^[A-Za-z0-9.\-^]+$/;
  const url = new URL(request.url);
  const home = await env.ASSETS.fetch(new URL("/", url));
  if (!safe.test(id)) return Response.redirect(new URL("/", url), 302);
  const res = await env.ASSETS.fetch(new URL(`/data/${KIND[kind].dir}/${encodeURIComponent(id)}.json`, url));
  let d = null;
  if (res.ok && (res.headers.get("content-type") || "").includes("json")) d = await res.json().catch(() => null);
  if (!d) return Response.redirect(new URL(`/#/${kind}/${id}`, url), 302);

  const sym = d.symbol || id, name = d.name || sym;
  const label = KIND[kind].label[d.type] || "instrument";
  const pct = d.changePct == null ? null : d.changePct * 100;
  const canon = `${url.origin}/${kind}/${encodeURIComponent(id)}`;
  const title = `${name} (${sym}) price and chart · Open Ticker`;
  const desc = `${name} (${sym}) ${label}: last price ${money(d.last, d.unit)}` +
    (pct == null ? "" : `, ${pct >= 0 ? "+" : ""}${num(pct)}% on the day`) +
    (d.asOf ? ` as of ${d.asOf}` : "") +
    `. Charts, 52-week range ${money(d.low52, d.unit)} to ${money(d.high52, d.unit)}, technical indicators and news.`;
  const body = `<article class="seo-static"><h1>${esc(name)} (${esc(sym)})</h1>` +
    `<p>${esc(desc)}</p></article>`;
  const ld = JSON.stringify({ "@context": "https://schema.org", "@type": "WebPage", name: title, description: desc, url: canon })
    .replace(/</g, "\\u003c");

  const set = (attr) => ({ element(e) { e.setAttribute("content", attr); } });
  const out = new HTMLRewriter()
    .on("title", { element(e) { e.setInnerContent(title); } })
    .on('meta[name="description"]', set(desc))
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"]', set(desc))
    .on('meta[property="og:url"]', set(canon))
    .on('meta[name="twitter:title"]', set(title))
    .on('meta[name="twitter:description"]', set(desc))
    .on("head", { element(e) {
      e.append(`<link rel="canonical" href="${esc(canon)}"><script type="application/ld+json">${ld}</script>`, { html: true });
    } })
    .on("main#app", { element(e) { e.setInnerContent(body, { html: true }); } })
    .transform(home);
  const h = new Headers(out.headers);
  for (const [k, v] of Object.entries(SECURITY)) h.set(k, v);
  h.set("Content-Type", "text/html; charset=utf-8");
  h.set("Cache-Control", "public, max-age=600");
  return new Response(out.body, { status: 200, headers: h });
}
