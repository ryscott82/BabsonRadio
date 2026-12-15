# Android app links (assetlinks.json)

`public/.well-known/assetlinks.json` lets Android open `https://babsonradio.com/booth/door` (studio door QR) and `/live` in the Babson Radio app instead of the browser.

**TODO (Ryan): it holds placeholders, not real fingerprints.** Replace each `TODO:` value with a SHA-256 certificate fingerprint in the form `AA:BB:...:FF`:
1. Play app signing key: Play Console > the app > Release > Setup > App signing > "App signing key certificate" SHA-256 (exists after the first upload).
2. Upload key (only for apps installed outside Play): `keytool -list -v -keystore upload.jks -alias <alias>`.
3. Debug key (local tests): `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android` .
Delete any line you don't need, deploy, then check: https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://babsonradio.com&relation=delegate_permission/common.handle_all_urls
Until real values are in, links just open the browser (nothing breaks). The manifest in `android/app/src/main/AndroidManifest.xml` already asks for verification.
