# CarPlay (scaffold, off by default)

Written Dec 15, 2026. Background audio, lock screen controls and Bluetooth already work (`UIBackgroundModes: audio`, `MPNowPlayingInfoCenter`).
CarPlay itself needs an entitlement from Apple, so the code is in `BabsonRadio/CarPlaySceneDelegate.swift` behind the compile flag `CARPLAY_ENABLED`
and does nothing in a normal build.

## What Ryan has to do (Apple side, cannot be done from code)
1. Request the CarPlay audio entitlement: https://developer.apple.com/contact/carplay/ (App category: Audio). Apple reviews it, usually days to weeks.
2. When approved, in the Apple Developer portal edit the App ID com.babsonradio.app and enable "CarPlay Audio App"; regenerate the provisioning profile.
3. In Xcode: Signing & Capabilities, add "CarPlay Audio App" (adds `com.apple.developer.carplay-audio` to BabsonRadio.entitlements).
4. Build Settings > Swift Compiler - Custom Flags > Active Compilation Conditions: add `CARPLAY_ENABLED`.
5. Info.plist: add UIApplicationSceneManifest with a CPTemplateApplicationSceneSessionRoleApplication scene whose delegate is
   `$(PRODUCT_MODULE_NAME).CarPlaySceneDelegate`, and keep the phone scene (the SwiftUI app) as the default window scene.
6. Test with Xcode's CarPlay simulator (I/O > External Displays > CarPlay).

Do not add the entitlement before step 1 to 3 are done: the build fails to sign.

## Remote switch
`features.carPlay` is not in the site's settings table yet. A missing key counts as on, so once the entitlement ships CarPlay works; add
an `app.feature.carPlay` row in `lib/appConfigRows.ts` if Ryan wants a kill switch.
