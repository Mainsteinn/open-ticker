# Security

## Reporting a problem

Please report security problems privately, not in a public issue: open the repository's **Security** tab and choose **Report a vulnerability**. Describe what you found and how to reproduce it. You will get an answer as soon as possible.

## What the site does to stay safe

- A strict Content Security Policy: scripts only from the site itself, no inline scripts, connections only to the site and to the data providers visitors choose.
- No third-party scripts, trackers or cookies. Settings, lists, portfolio and keys stay in the visitor's browser.
- Visitors' own API keys are sent only to their provider, in a request header where the provider accepts it. Keys kept on a device are encrypted with AES-256-GCM using a PBKDF2-SHA-256 key (600,000 rounds), and lock after 30 minutes without use.
- GitHub Actions are pinned to commit hashes and kept up to date by Dependabot.

## What the Android app does to stay safe

- Two permissions only: internet and vibration. No access to files, contacts, location, camera or microphone.
- The app opens the site full screen in the phone's browser engine (Trusted Web Activity). The browser does so only after it has checked that `/.well-known/assetlinks.json` names this app's signing key, and the page keeps the browser's own protections.
- When no suitable browser is installed, the app's own web view is used. Only https://open-ticker.pages.dev loads inside it. Plain HTTP is refused, only the system's certificate authorities are trusted, and Safe Browsing is on. Every other link opens in the browser.
- The web view cannot open local files or content, cannot open pop-up windows, and allows no third-party cookies. Debugging is off in release builds.
- The page can call three functions of the app and nothing else: save a CSV or PNG to Downloads (name and size checked), share a link to the site, and a short vibration. They refuse to work for any other page.
- The app's data is excluded from cloud backups and device transfers.
- Release APKs are built and signed by GitHub Actions from this repository and shrunk with R8. The signing certificate's SHA-256 is listed in the README and in `/.well-known/assetlinks.json`.
