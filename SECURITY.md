# Security

## Reporting a problem

Please report security problems privately, not in a public issue: open the repository's **Security** tab and choose **Report a vulnerability**. Describe what you found and how to reproduce it. You will get an answer as soon as possible.

## What the site does to stay safe

- A strict Content Security Policy: scripts only from the site itself, no inline scripts, connections only to the site and to the data providers visitors choose.
- No third-party scripts, trackers or cookies. Settings, lists, portfolio and keys stay in the visitor's browser.
- Visitors' own API keys are sent only to their provider, in a request header where the provider accepts it. Keys kept on a device are encrypted with AES-256-GCM using a PBKDF2-SHA-256 key (600,000 rounds), and lock after 30 minutes without use.
- GitHub Actions are pinned to commit hashes and kept up to date by Dependabot.
