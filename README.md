<h1 align="center">Open Ticker</h1>

<p align="center">
  End-of-day market data, charts, technical indicators and news for US stocks, ETFs, cryptocurrencies and commodities.<br>
  No sign-up, no ads, no tracking.
</p>

<p align="center">
  <a href="https://open-ticker.pages.dev"><strong>open-ticker.pages.dev</strong></a>
</p>

<p align="center">
  <a href="https://github.com/Mainsteinn/open-ticker/actions/workflows/deploy.yml"><img alt="Daily data build" src="https://github.com/Mainsteinn/open-ticker/actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="Asset classes" src="https://img.shields.io/badge/stocks%20%C2%B7%20ETFs%20%C2%B7%20crypto%20%C2%B7%20commodities-4%20tabs-5b5bd6">
  <img alt="Python standard library only" src="https://img.shields.io/badge/python-stdlib%20only-3776ab">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-lightgrey"></a>
</p>

---

## Features

- **Five tabs:** Overview, Stocks (Nasdaq), ETFs (all US-listed), Crypto (top 100 coins by market cap) and Commodities (spot metals, oil and gas plus commodity funds such as GLD, SLV and USO).
- **Market overview tab:** index levels, a sector heatmap (Select Sector SPDR ETFs), a treemap of the most traded stocks, a crypto market map with Fear & Greed and Bitcoin dominance, commodity performance bars, market breadth and the largest moves, over one day, one week or one month.
- **Chart studio** for every instrument: line, area or step chart, log scale, zoom and pan, SMA, EMA and Bollinger overlays, volume, RSI and MACD panes, comparison with up to four other symbols, horizontal and trend lines, PNG export, and named layouts saved in your browser.
- **List filters:** quick filters, price, day and 30-day change, minimum volume or market cap, ETF issuer, trend and watchlist, with a 30-day change column.
- **Screener** with ready-made technical screens (RSI below 30 or above 70, above or below the 50- and 200-day averages, golden and death cross, near the 52-week high or low, volatility), computed during the daily build.
- **Compare** up to four instruments: normalised performance chart and key figures (returns, distance from the 52-week high, volatility, drawdown, RSI, moving averages, technical summary).
- **Price alerts** with browser notifications, checked against the latest closes while the site or installed app is open; stored only in the browser.
- **Earnings and dividend calendar** for the next 60 days (Alpha Vantage earnings calendar, Massive dividends), also shown on each stock's page.
- **Installable app (PWA)** with an offline-capable service worker and app shortcuts.
- **Press and hold** any instrument in a list to open a preview in place with a chart, returns, the 52-week range, the technical summary and the latest headlines.
- **Legal notice** shown on the first visit, to be read to the end and accepted; it and the data sources are available from the footer.
- **Market overview per tab:** Nasdaq 100, S&P 500 and Dow Jones levels on Stocks; total market cap, Bitcoin dominance and the Fear & Greed index on Crypto; spot gold, silver, oil and gas on Commodities.
- **Technical analysis** on every page (SMA 20/50/200, golden and death cross, RSI, MACD, Bollinger Bands, momentum, volatility, drawdown) computed in the browser from daily closes, with SMA overlays on the chart.
- **News of the week** for stocks and ETFs, with per-ticker sentiment.
- **ETF holdings** with weights, top-10 concentration, sector split, net assets, expense ratio and dividend yield.
- **Search** across all four classes by ticker or name, with keyboard navigation (press <kbd>/</kbd>).
- **Interactive price chart.** Move along the line to read the close and the change on any day; ranges from one week to two years.
- **Returns and volume** over 1 week, 1 month, 3 and 6 months, 1 year and year to date, plus the 52-week range.
- **Overview per tab** with top gainers and losers, and a sortable, filterable table with 30-day sparklines.
- **Watchlist** kept in your browser's local storage. Nothing is sent anywhere.
- **Logos** for stocks (and issuer logos for ETFs from listed issuers such as iShares, SPDR and Invesco) from the [us-stock-logos](https://www.npmjs.com/package/us-stock-logos) package, coin logos from CoinGecko and drawn icons for commodities. All are served from the site itself, so no third party sees visitors.
- **Layouts for every screen:** ultrawide and standard monitors, tablets, phones, foldables (including windows that span the hinge) and small cover screens.
- **English, Turkish and German** interface, with numbers and dates in the matching local format.
- **Settings menu** (top right) for language and light, dark or system theme, kept in your browser.

## How it works

Open Ticker is a static site. There is no server or database; a scheduled job
rebuilds the data every trading day and publishes the result.

```
Nasdaq Trader symbol lists ─┐
Massive grouped daily ──────┤
CoinGecko (crypto) ─────────┼─► scripts/build_data.py ─► site/data/*.json ─► Cloudflare Pages
FRED (spot oil and gas) ────┤          ▲
Alpha Vantage (ETF holdings)┘          └── previous days and holdings, read back from the live site
```

| Part | What it does |
| --- | --- |
| `scripts/build_data.py` | Downloads the symbol lists, one "grouped daily" file of closes per trading day, crypto and spot commodity series and a rotating batch of ETF holdings, then writes one JSON file per item and one list per tab. It reads back the days the live site already holds, so history grows by itself up to two years. Python standard library only. |
| `site/` | Plain HTML, CSS and JavaScript. No framework and no build step. Charts are hand-drawn SVG. |
| `.github/workflows/deploy.yml` | Runs Tuesday to Saturday at 02:30 UTC, after the previous session's closes are published, and on every push to `main`. Deploys `site/` to Cloudflare Pages. |

## Data

| Data | Source | Refresh |
| --- | --- | --- |
| Listed stocks and ETFs | [Nasdaq Trader symbol directory](https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs) | Daily |
| Stock and ETF prices and volume | [Massive](https://massive.com) (free plan) | Daily, after the close |
| Crypto prices, market cap, supply | [CoinGecko](https://www.coingecko.com) (free Demo API) | Daily |
| Spot WTI, Brent and Henry Hub gas; Nasdaq 100, S&P 500 and Dow Jones levels | [FRED](https://fred.stlouisfed.org), Federal Reserve Bank of St. Louis | Daily, as published |
| Spot gold and silver per troy ounce | [Alpha Vantage](https://www.alphavantage.co) (free plan) | Daily |
| News headlines and sentiment | [Massive](https://massive.com) (free plan) | Daily, past 7 days |
| Crypto Fear & Greed index | [alternative.me](https://alternative.me/crypto/fear-and-greed-index/) | Daily |
| Stock logos | [us-stock-logos](https://www.npmjs.com/package/us-stock-logos) (MIT tooling; trademarks belong to their owners) | Each run |
| ETF holdings, weights and profile | [Alpha Vantage](https://www.alphavantage.co) (free plan) | 22 ETFs per day, most traded first |

Prices are end of day and may be delayed. Nothing on the site is investment advice.

## Run locally

```sh
export MASSIVE_API_KEY=your_key
export COINGECKO_API_KEY=your_key FRED_API_KEY=your_key ALPHAVANTAGE_API_KEY=your_key   # optional
python3 scripts/build_data.py --limit 25    # quick build with 25 stocks
python3 -m http.server -d site 8000         # then open http://localhost:8000
```

## Deploy your own

1. Fork the repository.
2. Add these secrets under **Settings → Secrets and variables → Actions**:
   - `MASSIVE_API_KEY`: a free key from massive.com
   - `COINGECKO_API_KEY`: a free Demo key from coingecko.com (crypto tab)
   - `FRED_API_KEY`: a free key from fred.stlouisfed.org (spot oil and gas)
   - `ALPHAVANTAGE_API_KEY`: a free key from alphavantage.co (ETF holdings)
   - `CLOUDFLARE_API_TOKEN`: a token with the *Account → Cloudflare Pages → Edit* permission
   - `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare account ID
3. Run **Update data and deploy** from the Actions tab. Set `limit` to a small number for a fast first run.

The three optional keys only switch features on; without them the site still builds. The first full run takes about fifteen minutes. Each run adds up to 50 days of
history, so a new deployment reaches two years of history within about ten runs.

## Known limits

- Prices are split-adjusted as of the day they were fetched, so a later split shows as a jump in the chart.
- Financial statements and valuation ratios are not included yet.
- Index levels come from FRED; S&P Dow Jones Indices and Nasdaq own the index data and their terms apply to republishing it.
- The free Alpha Vantage plan allows 25 calls a day, so holdings for less traded ETFs fill in over a few weeks.
- The free Massive plan is meant for individual use; check its terms before promoting a deployment widely.

## License

[MIT](LICENSE) © 2026 Mainstein
