<h1 align="center">Open Ticker</h1>

<p align="center">
  End-of-day prices, charts and technical analysis for US stocks, ETFs, cryptocurrencies and commodities.
</p>

<p align="center">
  <a href="https://open-ticker.pages.dev"><strong>open-ticker.pages.dev</strong></a>
</p>

<p align="center">
  <a href="https://github.com/Mainsteinn/open-ticker/actions/workflows/deploy.yml"><img alt="Daily build" src="https://github.com/Mainsteinn/open-ticker/actions/workflows/deploy.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-lightgrey"></a>
</p>

## Overview

Open Ticker is a static website covering about 3,500 Nasdaq stocks, 5,800 US-listed ETFs, the 100 largest cryptocurrencies and the main commodities. It requires no account and stores personal settings only in the browser. The interface is available in English, Turkish and German.

## Features

| Area | Included |
| --- | --- |
| Markets | Market overview with sector heatmap and market maps, index levels, crypto market data, spot commodities |
| Instruments | Line and candlestick charts (15m, 1h, 4h, 1D, 1W), returns, 52-week range, technical indicators, weekly news, ETF holdings |
| Charting | Chart studio with candlesticks, indicators, lower panes, comparisons, drawings, PNG export and saved layouts |
| Tools | List filters, technical screener, side-by-side comparison, price alerts, earnings and dividend calendar |
| Interface | Watchlist, press-and-hold previews, light and dark themes, installable app, layouts for all screen sizes |

## Architecture

There is no server or database. A scheduled GitHub Actions job collects the data every trading day, writes JSON files and deploys the site to Cloudflare Pages.

```
Data providers ─► scripts/build_data.py ─► site/data/*.json ─► Cloudflare Pages
```

- `scripts/build_data.py` builds all data with the Python standard library. Price history is read back from the live site and extended on each run.
- `site/` contains plain HTML, CSS and JavaScript, with no framework or build step.
- `.github/workflows/deploy.yml` runs Tuesday to Saturday at 02:30 UTC and on every push to `main`.

## Data sources

| Data | Source |
| --- | --- |
| Stock and ETF prices, news, dividends | [Massive](https://massive.com) |
| Cryptocurrencies | [CoinGecko](https://www.coingecko.com) |
| Index levels, oil and gas | [FRED](https://fred.stlouisfed.org), Federal Reserve Bank of St. Louis |
| Gold, silver, ETF holdings, earnings dates | [Alpha Vantage](https://www.alphavantage.co) |
| Fear & Greed Index | [alternative.me](https://alternative.me/crypto/fear-and-greed-index/) |
| Symbol lists | [Nasdaq Trader](https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs) |
| Company logos | [us-stock-logos](https://www.npmjs.com/package/us-stock-logos) |

All prices are end of day and may be delayed. Nothing on the site constitutes investment advice. Company names, logos and index names are trademarks of their respective owners.

## Running locally

```sh
export MASSIVE_API_KEY=...            # required for prices
export COINGECKO_API_KEY=... FRED_API_KEY=... ALPHAVANTAGE_API_KEY=...   # optional
python3 scripts/build_data.py --limit 25
python3 -m http.server -d site 8000
```

## Deployment

Fork the repository and add the following Actions secrets: `MASSIVE_API_KEY`, `COINGECKO_API_KEY`, `FRED_API_KEY`, `ALPHAVANTAGE_API_KEY`, `CLOUDFLARE_API_TOKEN` (Cloudflare Pages edit permission) and `CLOUDFLARE_ACCOUNT_ID`. Then run **Update data and deploy** from the Actions tab. The optional keys only enable features; a full run takes about 30 minutes.

## License

[MIT](LICENSE) © 2026 Mainstein
