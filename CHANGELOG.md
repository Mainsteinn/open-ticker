# Changelog

## v1.1.1 (2026-12-14)

**Android app**
- The app now opens the site full screen in the phone's browser engine (Trusted Web Activity). It connects the same way the browser does, which fixes "No connection" on networks where the browser can open the site but the app could not.
- When no suitable browser is installed, the app's own web view is still used. Its offline screen now also has **Open in browser** and shows the error code.

## v1.1.0 (2026-12-14)

**Android app**
- Open Ticker is now an Android app (Android 8 and later). The APK is attached to each release, built and signed by GitHub Actions.
- Exports are saved straight to Downloads, share links open the Android share sheet, taps give light haptic feedback, links to the site open in the app, and there is an offline screen with Try again.
- Hardened: two permissions (internet, vibration), HTTPS only, no file access, data kept out of backups, a narrow and checked bridge between the page and the app. Details in SECURITY.md.

**Site**
- Scripts and styles are minified when the site is published, so pages load less.
- Accessibility: the logo link has a name, and links in the footer are underlined.

## v1.0.0 (2026-12-09)

The first release of Open Ticker.

**Markets**
- Overview with three rows of index funds, commodities and coins, a US sector heatmap, market breadth with trend and momentum (stocks above their 50- and 200-day averages, near 52-week highs and lows, overbought and oversold), a treemap of the most traded stocks, the largest moves, relative performance of the index funds, performance across asset classes, the crypto market and commodities.
- About 3,500 Nasdaq stocks, 5,800 ETFs, the 100 largest coins, energy spot prices and commodity funds, each with charts, technical analysis, news, dividends and splits.
- US economy page with rates, inflation, the labor market, growth, the Treasury yield curve and upcoming releases.
- A moving market tape at the top of every page.

**Charts and tools**
- Line and candlestick charts from 15 minutes to 1 week, and a chart studio with indicators, drawings, comparisons and PNG export.
- Screener, side-by-side comparison, price alerts, and an earnings, dividend and economic calendar.

**Personal**
- Portfolio: purchases with price and date, gains and losses for one day, one week, one month, one year and all time.
- Lists: groups, ordering, CSV export and share links.
- Everything personal stays in the browser.

**Everywhere**
- English, Turkish and German; light and dark themes; color blind mode; installable on phones; keyboard shortcuts.
- Optional API keys of the visitor's own, per kind of data, from Massive, Twelve Data, Financial Modeling Prep, EODHD, Alpha Vantage, Finnhub and CoinGecko. Keys are sent in a header where the provider allows it, can be kept encrypted on the device (AES-256-GCM, PBKDF2 with 600,000 rounds), and lock after 30 minutes without use.
