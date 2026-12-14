#!/bin/sh
# Copies the website's pages, scripts, styles and icons into the app (app/src/main/assets/site).
# Market data and logos are not copied: the app loads them from the site, like a browser.
# Run before building; the Android workflow does it for every build.
set -eu
cd "$(dirname "$0")"
OUT=app/src/main/assets/site
V="${1:-$(git rev-parse --short=10 HEAD 2>/dev/null || echo dev)}"
rm -rf "$OUT" && mkdir -p "$OUT"
cp -R ../site/assets ../site/icons ../site/index.html ../site/sw.js ../site/manifest.webmanifest "$OUT/"
cp ../site/_headers "$OUT/headers.txt"
sed -i.bak "s/__V__/$V/g" "$OUT/index.html" "$OUT/sw.js" && rm -f "$OUT"/*.bak
# Smaller scripts and styles, as on the website (skipped when Node.js is not installed).
if command -v npx >/dev/null 2>&1; then
  (cd "$OUT/assets" && npx --yes esbuild@0.25.12 ./*.js ./*.css --minify --target=es2020 --outdir=. --allow-overwrite --log-level=warning)
fi
echo "Site copied to $OUT ($V)"
