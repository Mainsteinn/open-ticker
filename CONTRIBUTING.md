# Contributing

Thank you for helping improve Open Ticker.

- **Bugs and ideas:** open an issue with the templates provided. Screenshots and the page address help a lot.
- **Code:** fork the repository, make your change on a branch and open a pull request. Keep changes small and focused.
- **No framework:** the site is plain HTML, CSS and JavaScript in `site/`, and the data builder is `scripts/build_data.py` (Python standard library only). Scripts and styles are minified only when the site is published. See [Run your own copy](README.md#run-your-own-copy) to try a change locally.
- **Android app:** `android/` is a small Java app with no libraries beyond the Android SDK; the site's pages are built into it. Build it with `./sync-site.sh && ./gradlew assembleDebug` in `android/` (JDK 17 and the Android SDK needed), or let the **Android** workflow build it on your pull request's branch. Keep the bridge in `AppBridge.java` narrow: every new function must check its arguments and the page it is called from.
- **Languages:** texts live in `site/assets/i18n.js` (English), `i18n.tr.js` and `i18n.de.js`. Please add new texts in all three, in a formal tone.
- **Data:** do not commit generated data or API keys. Each provider's terms apply to its data.

By contributing you agree that your contribution is released under the [MIT License](LICENSE).
