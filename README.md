# Open Ticker

Free, sign-up-free stock data for Nasdaq-listed companies: search, price charts,
returns and volume, and a watchlist that stays in your browser.

Prices are end of day. Nothing on the site is investment advice.

## How it works

- `scripts/build_data.py` downloads the Nasdaq symbol list and end-of-day
  prices from Massive (one "grouped daily" call per trading day). It writes
  static JSON under `site/data/` and reads back the price days the live site
  already has, so history grows by itself up to two years. It uses only the
  Python standard library.
- `.github/workflows/deploy.yml` runs Tuesday to Saturday at 02:30 UTC, after
  Massive publishes the previous session's closes, and deploys `site/` to
  Cloudflare Pages.

## Run locally

```sh
MASSIVE_API_KEY=... python3 scripts/build_data.py --limit 25   # quick test
python3 -m http.server -d site 8000        # open http://localhost:8000
```

## Deploy setup

Add three repository secrets under Settings → Secrets and variables → Actions:

- `MASSIVE_API_KEY`: a free API key from massive.com
- `CLOUDFLARE_API_TOKEN`: a token with the *Account → Cloudflare Pages → Edit* permission
- `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare account ID

Then run the workflow from the Actions tab. Set `limit` to a small number for a
fast test run.

## Known limits

- Prices are split-adjusted as of the day they were fetched; a later split
  shows as a jump in the chart.
- The free Massive plan is meant for individual use; check its terms before
  promoting the site widely.
- No financial statements or valuation ratios yet. SEC EDGAR refuses requests
  from GitHub's and Cloudflare's servers, so they need another source.
- Data sources are free and unofficial; a day's update can fail if one of them
  blocks requests.

## License

MIT. See [LICENSE](LICENSE).
