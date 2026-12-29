# Kagenime Android

Lihat [KAGENIME.md](KAGENIME.md) untuk instalasi dan layanan komunitas, lalu [MOBILE_RELEASE.md](MOBILE_RELEASE.md) untuk toolchain, signing dan pengujian

Android memakai Tauri v2. Berkas di `android/app/src/main` tetap menyimpan implementasi unduhan dan notifikasi. Skrip persiapan mengadaptasinya ke proyek Gradle hasil generasi di `src-tauri/gen/android`. Ubah templat yang dilacak Git agar perubahan bertahan saat proyek dibuat ulang

### Local provider support

| Provider | Search | Details | Episodes / Chapters | Streams / Pages |
| --- | --- | --- | --- | --- |
| MangaKatana | Local | Local | Local | Local |
| AniList Manga | Local | Local | N/A | N/A |
| AniList Anime | Local | Local | Local | N/A |
| HiAnime | Local | Local | Local | Local |
| NovelBin | Local | Local | Local | Local |

MangaKatana, NovelBin, HiAnime, and AniList run through Android's native HTTP stack and local media proxy in the packaged application. They do not require Express, Puppeteer, or the Kagenime desktop backend to search, browse, read, or stream media on mobile.

## Local source migration

Each provider should be moved in a vertical slice:

1. Extract its request and parsing code from `backend/src/scraper/` into a
   platform-neutral adapter implementing `LocalSourceAdapter`.
2. Replace Node-only APIs with `fetch`, a Capacitor native HTTP plugin, or a
   small custom Android plugin when headers/cookies require native networking.
3. Replace Express endpoint calls in the matching frontend service with the
   adapter on Android while retaining the existing API call on Electron/web.
4. Store metadata and content caches locally; never embed provider secrets.
5. Validate search, details, content, failure fallback, and cache invalidation
   on a physical Android device.

Recommended order:

1. Manga search/details/pages
2. Novel search/details/chapters
3. Anime metadata/search
4. Direct-stream anime providers
5. Native media proxy, downloads, and background work

Puppeteer and `@sparticuz/chromium` are not included in Android. Any source that
depends on browser automation must be rewritten around native HTTP/WebView
interception or excluded from the mobile source list.
