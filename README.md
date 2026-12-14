<p align="center">
  <img src="site/icons/logo.svg" width="72" alt="Open Ticker logo">
</p>

<h1 align="center">Open Ticker</h1>

<p align="center">
  Prices, charts and technical analysis for US stocks, ETFs, cryptocurrencies and commodities.<br>
  A static website and an Android app: no server to run, no database, no account.
</p>

<p align="center">
  <a href="https://open-ticker.pages.dev"><strong>Open the site</strong></a> ·
  <a href="#android-app"><strong>Get the Android app</strong></a> ·
  <a href="#use-your-own-api-keys">Use your own keys</a> ·
  <a href="#run-your-own-copy">Run your own copy</a> ·
  <a href="#make-it-yours">Make it yours</a>
</p>

<p align="center">
  <a href="https://github.com/Mainsteinn/open-ticker/actions/workflows/deploy.yml"><img alt="Daily build" src="https://github.com/Mainsteinn/open-ticker/actions/workflows/deploy.yml/badge.svg"></a>
  <a href="https://github.com/Mainsteinn/open-ticker/actions/workflows/android.yml"><img alt="Android build" src="https://github.com/Mainsteinn/open-ticker/actions/workflows/android.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-lightgrey"></a>
  <a href="https://github.com/Mainsteinn/open-ticker/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/Mainsteinn/open-ticker?color=0f2a47"></a>
  <img alt="Languages: English, Turkish, German" src="https://img.shields.io/badge/languages-EN%20%C2%B7%20TR%20%C2%B7%20DE-0f2a47">
  <img alt="Android 8 and later" src="https://img.shields.io/badge/Android-8%2B-0f2a47">
</p>

<p align="center">
  <img src="docs/images/overview.webp" width="820" alt="Market overview with sector heatmap and index funds">
</p>

## What it does

| | |
| --- | --- |
| **Markets** | Overview with index, commodity and crypto rows, sector heatmap, market maps, movers, breadth, trend and momentum, relative and cross-asset performance · about 3,500 Nasdaq stocks, 5,800 ETFs, 100 coins, energy and commodity funds · US economy page with the Treasury yield curve |
| **Charts** | Line and candlestick charts from 15 minutes to 1 week · chart studio with indicators, drawings, comparisons and PNG export |
| **Tools** | Screener · side-by-side comparison · price alerts · earnings, dividend and economic calendar |
| **Personal** | Portfolio with purchase prices and dates, gains and losses from one day to all time · lists with groups, ordering, CSV export and share links · all kept in the browser |
| **Everywhere** | Color blind mode · English, Turkish and German · light and dark themes · Android app, or install the site on any phone · no tracking, settings stay on the device |

<p align="center">
  <img src="docs/images/detail.webp" width="560" alt="Instrument page with a candlestick chart">
  <img src="docs/images/phone.webp" width="200" alt="US economy page on a phone in dark mode">
</p>

<sub>Screenshots use sample data.</sub>

## Android app

Download `open-ticker-<version>.apk` from the [latest release](https://github.com/Mainsteinn/open-ticker/releases/latest) on your phone and open it. Android asks once to allow installs from your browser or file manager. Android 8 or later is needed.

The app opens the site full screen in your phone's browser engine (a Trusted Web Activity), so it connects the same way your browser does:

- Exports (list and portfolio CSV, chart PNG) are saved to **Downloads**.
- Share links open the Android share sheet, and taps give light haptic feedback.
- Links to open-ticker.pages.dev open in the app; every other link opens in your browser.
- On a phone without a suitable browser, the app uses its own hardened web view, with a **Try again** and **Open in browser** screen when the site cannot be reached.

The app holds no API keys. It reads the same prebuilt data as the site, and keys you add yourself under **Use your own API keys** stay on your phone.

<details>
<summary><strong>Security and signature check</strong></summary>

 The app asks only for internet and vibration, and keeps its data out of backups. The browser shows the site full screen only after checking that the site's [`/.well-known/assetlinks.json`](site/.well-known/assetlinks.json) names this app's signing key; the page then runs with the browser's own protections. The fallback web view loads nothing but the site over HTTPS (no plain HTTP, system certificates only, Safe Browsing on), cannot read your files, and the page can reach it only through three checked functions: save a CSV or PNG, share a link to the site, vibrate. Release APKs are built by [GitHub Actions](.github/workflows/android.yml) from this repository, shrunk with R8 and signed with the project key; each release lists the APK's SHA-256. The signing certificate's SHA-256 is

```
88:2A:5E:B4:74:F8:39:4B:F3:9A:A1:15:DC:CA:EC:86:46:9C:48:44:82:EF:FC:24:3F:D5:5B:1C:01:27:94:41
```

which you can compare with `apksigner verify --print-certs open-ticker-<version>.apk`. The same fingerprint is published in [`/.well-known/assetlinks.json`](site/.well-known/assetlinks.json), so Android links the site to this app only.

</details>

## Use your own API keys

The site works without keys. Visitors who add their own keys get more, fetched by their own browser from the provider they choose for each kind of data.

<p align="center"><img src="docs/images/keys.webp" width="620" alt="API keys dialog"></p>

1. Open the site and press the **key** button at the top right.
2. Choose a provider for each kind of data, or leave it on *Automatic*.
3. Paste the key of each provider you chose, press **Test**, then **Save**.

| Kind of data | Providers to choose from |
| --- | --- |
| US stocks and ETFs, daily prices | Massive (Polygon), Twelve Data, Financial Modeling Prep, EODHD, Alpha Vantage |
| US stocks and ETFs, intraday charts | Massive, Twelve Data, Financial Modeling Prep, Alpha Vantage |
| Company news | Massive, Finnhub, Financial Modeling Prep, Alpha Vantage |
| Crypto | CoinGecko Demo, CoinGecko Pro, Twelve Data |
| ETF holdings, sectors, expense ratio | Alpha Vantage, Financial Modeling Prep |
| Gold and silver spot prices | Alpha Vantage, Twelve Data |

Which endpoints a key can use, and whether a provider answers requests made from a web page, depends on the provider's plan. **Test** shows whether a key works from your browser.

<details>
<summary><strong>How keys are protected</strong></summary>

- Keys never leave the browser except in requests to their own provider, and the site's Content Security Policy only allows connections to those providers.
- Where the provider accepts it (Massive, Twelve Data, Finnhub, CoinGecko), the key is sent in a request header, not in the address.
- Keys are forgotten when the browser closes, unless you choose to keep them on the device. Kept keys are encrypted with AES-256-GCM, using a key derived from your passphrase with PBKDF2-SHA-256 and 600,000 rounds. The passphrase is never stored.
- Unlocked keys lock again after 30 minutes without use, and each wrong passphrase makes the next attempt wait longer.
- Where your provider offers it, restrict the key to this site's address, and renew the key if you think it was exposed.

</details>

## Run your own copy

Your copy runs on free tiers of GitHub and Cloudflare and builds its data with your own keys.

```mermaid
flowchart LR
  A[Use this template] --> B[Add your keys as secrets] --> C[Run the workflow] --> D[Your site on Cloudflare Pages]
```

1. Press **Use this template → Create a new repository** at the top of this page ([direct link](https://github.com/Mainsteinn/open-ticker/generate)). Your copy holds only the code: no data, no keys and no connection to the original site. It builds its own data from scratch with your keys.
2. In your repository, open **Settings → Secrets and variables → Actions** and add these secrets:

   | Secret | Needed for | Required |
   | --- | --- | --- |
   | `CLOUDFLARE_API_TOKEN` | Publishing (a token with *Cloudflare Pages: Edit*) | Yes |
   | `CLOUDFLARE_ACCOUNT_ID` | Publishing | Yes |
   | `MASSIVE_API_KEY` | Stock and ETF prices, news, dividends, splits | Yes |
   | `COINGECKO_API_KEY` | Cryptocurrencies | Optional |
   | `FRED_API_KEY` | Energy prices and the US economy page with the Treasury yield curve | Optional |
   | `ALPHAVANTAGE_API_KEY` | ETF holdings and earnings dates | Optional |

   Optionally add two repository **variables** on the same page: `PAGES_PROJECT`, the Cloudflare Pages project name (default `open-ticker`), and `SITE_URL`, your site's address once you know it.
3. Open the **Actions** tab and enable workflows if GitHub asks. Then open **Update data and deploy → Run workflow**. Enter `50` as the limit for a quick test run, then run it again with `0` for everything. A full run takes about 30 minutes.
4. Your site is live at `https://<project>.pages.dev`. It then updates itself every weekday morning.

To try it on your computer first:

```bash
MASSIVE_API_KEY=... python3 scripts/build_data.py --limit 50 --site ""
cd site && python3 -m http.server 8000   # open http://localhost:8000
```

## Make it yours

Everything is plain HTML, CSS, JavaScript and Python with no framework. Edit a file, refresh the page; scripts and styles are only minified when the site is published.

| To change | Edit |
| --- | --- |
| Colors, fonts, spacing | `site/assets/style.css` (the variables at the top) |
| Texts or add a language | `site/assets/i18n.js` |
| How many coins, intraday tickers, days of history | constants at the top of `scripts/build_data.py` |
| Which commodity funds and sector ETFs are shown | `COMMODITY_FUNDS` and `SECTOR_ETFS` in `scripts/build_data.py` |
| Update schedule | `cron` in `.github/workflows/deploy.yml` |
| Name, logo and share image | `site/index.html`, `site/icons/`, `site/og.jpg` |
| The Android app (address, name, package, icon) | `HOST` in `android/app/src/main/java/.../MainActivity.java`, `android/app/build.gradle.kts`, `android/app/src/main/res/` |

## How it works

```mermaid
flowchart LR
  P[Data providers] --> S[scripts/build_data.py<br>daily on GitHub Actions] --> J[site/data/*.json] --> C[Cloudflare Pages]
  C --> B[Browser]
  K[Visitor's own keys] -. optional .-> B
```

- `scripts/build_data.py` collects the data with the Python standard library and reads earlier history back from the live site, so each run only adds what is new.
- A push that does not change `scripts/build_data.py` reuses the data built last time, so code changes are live within minutes. The scheduled run and **Run workflow** always build fresh data.
- `site/` is the website. `functions/` renders instrument pages such as `/s/AAPL` for search engines and link previews.
- `android/` is the app: a small Java WebView shell with no libraries beyond the Android SDK. Publishing a release on GitHub builds the signed APK and attaches it. To sign your copy's APKs, create a key with `keytool` and add it as the secrets `KEYSTORE_B64` (the keystore in Base64), `KEYSTORE_PASSWORD`, `KEY_ALIAS` and `KEY_PASSWORD`; then put its fingerprint in `site/.well-known/assetlinks.json`.
- Security: a strict Content-Security-Policy, no third-party scripts, pinned GitHub Actions and Dependabot updates.

## Data and terms

| Data | Source |
| --- | --- |
| Stock and ETF prices, news, dividends, splits | [Massive](https://massive.com) |
| Cryptocurrencies | Powered by [CoinGecko](https://www.coingecko.com) |
| Oil and gas prices, economic indicators and release dates | [FRED](https://fred.stlouisfed.org), Federal Reserve Bank of St. Louis |
| ETF holdings, earnings dates | [Alpha Vantage](https://www.alphavantage.co) |
| Fear & Greed Index | [alternative.me](https://alternative.me/crypto/fear-and-greed-index/) |
| Symbol lists | [Nasdaq Trader](https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs) |
| Company logos | [us-stock-logos](https://www.npmjs.com/package/us-stock-logos) |

Each provider's data is subject to its own terms. If you run a copy, use your own keys and check that your plan allows how you use the data. Nothing on the site is investment advice.

## Contributing and security

Bug reports and ideas are welcome as [issues](https://github.com/Mainsteinn/open-ticker/issues/new/choose); see [CONTRIBUTING](CONTRIBUTING.md) for code. Please report security problems privately, as described in [SECURITY](SECURITY.md). Changes by version are in the [CHANGELOG](CHANGELOG.md).

## License

The code is released under the [MIT License](LICENSE), © 2026 Mainstein. Keep the copyright notice in copies. The name *Open Ticker* and its logo are not covered by the license: please give your copy its own name. See [NOTICE](NOTICE).
