<h1 align="center">Open Ticker</h1>

<p align="center">
  Free end-of-day prices, charts and returns for every Nasdaq-listed stock.<br>
  No sign-up, no ads, no tracking.
</p>

<p align="center">
  <a href="https://open-ticker.pages.dev"><strong>open-ticker.pages.dev</strong></a>
</p>

<p align="center">
  <a href="https://github.com/Mainsteinn/open-ticker/actions/workflows/deploy.yml"><img alt="Daily data build" src="https://github.com/Mainsteinn/open-ticker/actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="Stocks covered" src="https://img.shields.io/badge/Nasdaq%20stocks-3%2C500%2B-00b35f">
  <img alt="Python standard library only" src="https://img.shields.io/badge/python-stdlib%20only-3776ab">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-lightgrey"></a>
</p>

---

## Features

- **Search** every Nasdaq-listed stock by ticker or company name, with keyboard navigation (press <kbd>/</kbd>).
- **Interactive price chart.** Move along the line to read the close and the change on any day; ranges from one week to two years.
- **Returns and volume** over 1 week, 1 month, 3 and 6 months, 1 year and year to date, plus the 52-week range.
- **Market overview** with the day's top gainers, top losers and most traded stocks, each with a 30-day sparkline.
- **Watchlist** kept in your browser's local storage. Nothing is sent anywhere.
- **Light and dark themes** that follow your system setting.

## How it works

Open Ticker is a static site. There is no server or database; a scheduled job
rebuilds the data every trading day and publishes the result.

```
Nasdaq Trader symbol list ─┐
                           ├─► scripts/build_data.py ─► site/data/*.json ─► Cloudflare Pages
Massive grouped daily ─────┘          ▲
                                      └── previous price days, read back from the live site
```

| Part | What it does |
| --- | --- |
| `scripts/build_data.py` | Downloads the Nasdaq symbol list and one "grouped daily" file of closes per trading day, then writes one JSON file per stock and an index. It reads back the days the live site already holds, so history grows by itself up to two years. Python standard library only. |
| `site/` | Plain HTML, CSS and JavaScript. No framework and no build step. Charts are hand-drawn SVG. |
| `.github/workflows/deploy.yml` | Runs Tuesday to Saturday at 02:30 UTC, after the previous session's closes are published, and on every push to `main`. Deploys `site/` to Cloudflare Pages. |

## Data

| Data | Source | Refresh |
| --- | --- | --- |
| Listed symbols | [Nasdaq Trader symbol directory](https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs) | Daily |
| End-of-day prices and volume | [Massive](https://massive.com) (free plan) | Daily, after the close |

Prices are end of day and may be delayed. Nothing on the site is investment advice.

## Run locally

```sh
export MASSIVE_API_KEY=your_key
python3 scripts/build_data.py --limit 25    # quick build with 25 stocks
python3 -m http.server -d site 8000         # then open http://localhost:8000
```

## Deploy your own

1. Fork the repository.
2. Add three secrets under **Settings → Secrets and variables → Actions**:
   - `MASSIVE_API_KEY`: a free key from massive.com
   - `CLOUDFLARE_API_TOKEN`: a token with the *Account → Cloudflare Pages → Edit* permission
   - `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare account ID
3. Run **Update data and deploy** from the Actions tab. Set `limit` to a small number for a fast first run.

The first full run takes about ten minutes. Each run adds up to 50 days of
history, so a new deployment reaches two years of history within about ten runs.

## Known limits

- Prices are split-adjusted as of the day they were fetched, so a later split shows as a jump in the chart.
- Financial statements and valuation ratios are not included yet.
- The free Massive plan is meant for individual use; check its terms before promoting a deployment widely.

## License

[MIT](LICENSE) © 2026 Mainstein
