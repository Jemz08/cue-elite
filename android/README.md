# CUE: ELITE — Android Gradle Project (SDK 34 · AI IDE Ready)

Lightweight pure-Java Android Gradle wrapper engineered specifically for:
- **On-device Android compilation in AI IDE (`A.S-Koala-arm64-v8a-9.0.9.apk`)** using `compileSdk 34`, `buildToolsVersion "34.0.4"`, AGP `8.4.2`, Gradle `8.7`, and tuned `-Xmx1536m` heap.
- **Automated Cloud APK + Live OTA Resource Updates** via `.github/workflows/build-apk.yml`.

## Architecture
- `app/src/main/java/com/cueelite/billiards/MainActivity.java` — Fullscreen sensor-landscape hardware-accelerated WebGL2 `WebView` serving `https://appassets.androidplatform.net/www/index.html` and exposing the `CueEliteNative` JS bridge.
- `app/src/main/java/com/cueelite/billiards/LiveResourceUpdater.java` — Offline-first `WebViewAssetLoader.PathHandler` (serves `filesDir/live_www/` when updated, falls back to bundled `assets/www/`), HTTPS redirect-safe manifest checker (`releases/download/latest/ota-manifest.json`), SHA-256 checksum verifier, Zip-Slip protected extractor, and atomic directory swap.
- `app/src/main/assets/www/` — Pre-synced production bundle from `npm run android:sync`.

## Building on Android with AI IDE
1. Open the `android/` folder (or `/storage/emulated/0/Documents/cue-elite-android/`) inside **AI IDE (Koala 9.0.9)**.
2. Wait for Gradle 8.7 sync (`compileSdk 34`, `buildTools 34.0.4`).
3. Tap **Build / Run** to compile and install the APK directly on your device.

## Updating Bundled Assets Locally
```bash
npm run android:sync   # Builds dist/ and mirrors into android/app/src/main/assets/www/
npm run android:ota    # Also packs ota/cue-elite-web-bundle.zip + ota/ota-manifest.json
```
