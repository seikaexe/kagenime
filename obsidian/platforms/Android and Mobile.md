---
type: platform-map
status: maintained
last_verified: 2026-12-30
source_paths:
  - ANDROID.md
  - capacitor.config.ts
  - android
  - src/platform
  - src/platform/sources
---

# Android and Mobile

## Kagenime Android 1.0.0

The shared Java sources live under android/app/src/main/java/com/kagenime/app. The main frame and Android host agree on KagenimeAndroid, and the native library is libkagenime_lib.so from crates/kagenime-core and src-tauri. Keep the pre-existing media scheme, backup keys, old database path lookup and download folder fallback to preserve local libraries

The Android templates contain ReaderTranslation.kt for OCR, language identification and Indonesian translation. EpisodeAds.kt checks UMP consent, loads only on request and returns a completion flag. The debug package has its own OAuth registration and Google sample ad IDs. Release serving stays disabled until both ad IDs are present at sync time

Keep the WorkDatabase and WorkDatabase_Impl reflection entry points from src-tauri/mobile/room-rules.pro when optimizing the release build. An install can succeed while WorkManager initialization fails before MainActivity starts

CI checks the four ABIs, prints the public Debug certificate fingerprint, verifies 16 KiB alignment and starts the installed variants and bundle splits on API 35. Release signing materials stay outside CI

Both Android variants ship via Tauri. `scripts/prepare-tauri-android.mjs` prepares Android resources and copies native templates. Keep the Java source path, WebView channel and native adapters in sync

The main-frame WebView channel forwards account calls to `KagenimeAccount.kt`. Credentials and encrypted sessions stay in Android. DeviceGoogle uses Google Play services to select an account and get its verified profile. The account grant stays in memory. Only builds with VITE_KAGENIME_API set at compile time use the Credential Manager and community service path. Never take an origin from user input. Local media and the native Rust transport remain independent of this server

### Live Development & Instant HMR (No Rebuilding Debug APK)
- Run `npm run dev:tauri:android` to launch the app on a connected device/emulator in development mode.
- Any UI or React code change in `src/` triggers instant Vite Hot Module Replacement (HMR) directly inside the running Android WebView over WebSocket without rebuilding or reinstalling the APK.
- `scripts/setup-android-reverse.cjs` runs automatically on startup to configure `adb reverse` port forwarding for ports `5173` (Vite dev server), `5174` (HMR WebSocket), and `3001` (Backend API), eliminating Windows Firewall hurdles.
- For USB or offline ADB development without relying on local Wi-Fi, run `npm run dev:tauri:android:reverse` (`tauri android dev --host localhost`).
- Use `npm run build:tauri:android:debug` only when compiling a standalone debug APK with bundled offline assets.

Tauri Android uses dark system bars and the mobile shell without the desktop title bar. Its external font loads without blocking the first render. Tauri mobile resolves its database and anime download directories through the app data directory rather than a desktop home directory. Its Rust HTTP client uses Rustls so Android cross-compilation does not depend on a separate OpenSSL installation.

## Runtime Model

The v5.1 preview packages the shared React frontend with Tauri. Run `npm run android:audit` for a separate ARM64 package. See [[decisions/Tauri mobile upgrade]]. Supported content operations run through local TypeScript adapters and native HTTP, so end users do not need the Yorumi backend running.

## Local Support

- AniList Anime: search/details/episodes.
- HiAnime: search/details/episodes/streams.
- AllManga: native latest/recent anime feeds.
- AniList Manga: search/details.
- MangaKatana: search/details/chapters/pages.
- NovelBin: search/details/chapters/content.

The generic registry currently contains MangaKatana and NovelBin; anime-specific adapters are called by their feature services.

## Native Bridge

- Android reports validated default network changes to the shared `src/platform/connectivity.ts` monitor. `useOnlineStatus` subscribes to that monitor. Reconnects publish immediately and loss waits 800 ms for network handoffs. Web connectivity probes cannot overwrite newer events.
- Native HTTP metadata requests use bounded deadlines. Confirmed loss releases waiting callers and ignores late native responses. The independent native download worker retains its own transfer controls.

- `nativeHttp.ts` uses Rust HTTP on Tauri and Capacitor HTTP in legacy builds.
- `localMediaProxy.ts` bridges to `LocalMediaProxyPlugin` for protected and offline media.
- `nativeDownloadStorage.ts` bridges to `NativeDownloadStoragePlugin`, which streams Anime and Manga files into app-owned storage and writes Light Novel chapter files without routing large payloads through WebView IndexedDB.
- Native Anime HLS downloads resolve the chosen rendition, decrypt AES-128 segments when required, and transmux the completed transport stream into one MP4. Offline playback reads that MP4 through `LocalMediaProxyPlugin` with byte-range support.
- HLS segments download through a bounded parallel prefetch window, are appended to the final temporary file in playlist order, and are removed from staging immediately after assembly. A rendition-based free-space preflight avoids beginning episodes that cannot fit locally.
- `ImmersiveModePlugin` controls fullscreen system UI behavior.
- `MainActivity` registers custom plugins.

## Build and Wireless Test

1. Enable Developer options, Wireless debugging, and pair ADB: `adb pair PHONE_IP:PAIR_PORT`.
2. Connect: `adb connect PHONE_IP:DEBUG_PORT`.
3. Build: `npm run android:build:debug`.
4. Install: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.
5. Inspect logs with `adb logcat` or Chrome `chrome://inspect` for the WebView.

For live Vite testing, run `npm run dev:mobile` and set `CAPACITOR_SERVER_URL` to the development machine's LAN URL before syncing.

## Guardrails

- Hash routing and Android back behavior must remain intact.
- Test local adapters independently from the backend.
- Java 21 is required by the Android build.
- Android is the current mobile release target; iOS is not part of v4.2.0.

- Android system Back uses React Router history on both Tauri and Capacitor; direct entries fall back to the relevant section, and anime playback closes first. Detail-page back buttons also return to the preceding route when available.


## Android updates

- Android build 511 (v5.0.9 rebuild) stages the signed APK in a PackageInstaller session for the current package. Progress reaches 100% after writing and syncing the stream. The package-scoped callback opens Android confirmation from the foreground activity, or reports a failure or timeout. The modal unlocks on handoff so cancelling is recoverable. A short-lived confirmation marker lets MY_PACKAGE_REPLACED attempt a one-time reopen for in-app updates. Android can block background launches, so a low-priority notification offers a tap to open when permitted. Otherwise a completion toast directs the user to reopen the app. Resuming the app dismisses the notification only. The replacement broadcast consumes the marker and checks that Yorumi installed itself.
- Earlier clients cannot receive installer changes until updated. Open the signed APK from Downloads for an in-place update. Do not uninstall or clear storage. Same-version rebuilds require manual installation because version checks compare the public version name.

The Android Welcome gate wraps all routes, including deep links. Its launch animation is mounted outside the keyed account tree and runs once per launch. The sync script uses the production AdMob public IDs by default and permits paired overrides. The debug resource overlay always uses the demo pair. The main frame can request an image through the Android content picker, launch the Kagenime Telegram URL or open a Gmail draft. After two upward swipes users can choose a Google account. Logout is last in Settings. It clears the session and returns to the introduction. Local preferences stay encrypted for the next login to that account. Only the community flow has a 24-hour offline cache. See [[decisions/2026-12-29 - Kagenime Android sessions]]
