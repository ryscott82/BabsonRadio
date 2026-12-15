# Babson Radio for Android

Native Kotlin + Jetpack Compose. Package `com.babsonradio.app` (same as iOS). Talks to the same server as the website and iOS app (`https://babsonradio.com/api`).
Plan: `/mnt/project-files/android/android-app-plan.md`. Screen spec: `shared-screen-spec.md`. Build notes and every assumption: `/mnt/project-files/android/inferences.md` ("Android build").

## First build (Android Studio)
1. Install Android Studio (current stable) and open the `android/` folder. Let it sync; it downloads Gradle 8.14 from `gradle/wrapper/gradle-wrapper.properties`.
   (The wrapper script and jar are not in the repo yet. If you prefer the command line: `cd android && gradle wrapper` once, with any Gradle installed.)
2. `app/google-services.json` must exist (Firebase config for `com.babsonradio.app`). It is already placed here.
3. Run `app` on an emulator or phone. Debug builds use the App Check debug provider: copy the token from Logcat (search "DebugAppCheckProvider") into Firebase console, App Check, Manage debug tokens.
4. Tests: `./gradlew :app:testDebugUnitTest` (contact hash vectors).
5. Release: create `android/keystore.properties` (storeFile, storePassword, keyAlias, keyPassword), then `./gradlew :app:bundleRelease`.

## Layout
- `data/` network (`Net`), models, remote config (`AppConfig`), auth (`AuthRepo`)
- `audio/` Media3 `PlaybackService` (lock screen, Bluetooth, Android Auto), `ListenGuard` (server check-in), `PlayerConnection`
- `ui/` theme and hardware parts (`Brand.kt`, `Hardware.kt`), `AppRoot` (gates and tabs), one folder per tab
- `contacts/` hashing and sync for friend suggestions (hash vectors in `design/contact-hash-vectors.json`)
- `push/` FCM
