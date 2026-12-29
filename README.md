<div align="center">
  <img src="./public/kagenime.webp" alt="Kagenime" width="100" />
</div>

# Kagenime 1.0.0

Aplikasi Android untuk menonton anime, membaca manga dan novel, serta mengelola koleksi offline

- [Instalasi, Google OAuth, chat dan pengaturan](KAGENIME.md)
- [Build dan signing Android](MOBILE_RELEASE.md)
- [Join Telegram](https://t.me/kagenime)
- [Proyek GitHub](https://github.com/seikaexe/kagenime)

Dikembangkan dari Yorumi oleh davenarchives. Lisensi dan atribusi asli dipertahankan. Bagian referensi di bawah memuat contoh tampilan dari proyek asal

> [!CAUTION]
> ## ⚠️ Educational Purpose Only — Disclaimer
>
> **Please read carefully before using or contributing:**
>
> 1. **No Content Ownership**: Kagenime does **NOT** host, store, or distribute any copyrighted media files (videos, images, or text). All content is fetched in real time from publicly available third-party sources.
> 2. **Educational Use**: This repository is strictly for **educational and research purposes** demonstrating cross-platform desktop/mobile app architecture, streaming players, and reader interfaces.
> 3. **Legal Liability**: The developers and contributors assume **no liability** for any misuse of this software. Users are solely responsible for complying with local laws and third-party Terms of Service.
> 4. **No Commercial Use**: This project is free, open-source, and not for sale.

<br />

![Yorumi Desktop Spotlight](./website/public/previews/desktop/anime-spotlight.jpg)

## ✨ Features

- **🎬 HD Anime Streaming**: Watch seasonal simulcasts and classics with HLS playback, sub/dub switching, quality selection, auto-tracking, intro/outro controls, and 2× speed long-press gestures.
- **🔥 Explore Trailer Feed**: TikTok-style vertical anime trailer discovery with personalized recommendations, full-screen tap play/pause, double-tap to like, and long-press for 2× speed.
- **📚 Manga & Manhwa Reader**: Browse trending & Top 100 manga/manhwa with full chapter search, vertical strip or paged reading modes, zoom controls, and fast preloading.
- **📖 Light & Web Novel Reader**: Read Japanese light novels alongside Korean and Chinese web novels with customizable typography, font sizing, spacing, and dark themes.
- **📥 Offline Downloads**: Download anime episodes, manga chapters, and light novel chapters directly to your computer or Android phone to enjoy without Wi-Fi.
- **Google and Global Chat** — Sign in on Android to use chat and optional private library sync on your Kagenime server
- **📊 Personal Library & Stats**: Track your activity heatmap, daily streaks, accurate watch hours, top genres, and custom lists — plus public profiles and Global Chat.
- **💻 True Cross-Platform**:
  - **Desktop**: Native **Tauri v2** app for Windows (`.exe`), macOS (`.dmg`), and Linux (`.AppImage`).
  - **Mobile**: Native **Tauri** Android app (`.apk`) with immersive landscape playback and native HTTP/download support.
  - **Terminal**: Standalone **[Yorumi CLI](./yorumi-cli)** (`yorumi-cli`) for watching anime directly from your terminal with zero backend setup.

## 📸 Screenshots

### Desktop (Windows / macOS / Linux)
<table>
  <tr>
    <td width="50%">
      <img src="./website/public/previews/desktop/anime-browse.jpg" alt="Browse Anime" width="100%" />
      <p align="center"><b>Browse Anime</b></p>
    </td>
    <td width="50%">
      <img src="./website/public/previews/desktop/anime-episodes.jpg" alt="Episodes & Downloads" width="100%" />
      <p align="center"><b>Episodes & Offline Downloads</b></p>
    </td>
  </tr>
  <tr>
    <td>
      <img src="./website/public/previews/desktop/anime-player.jpg" alt="HD Video Player" width="100%" />
      <p align="center"><b>HD Video Player</b></p>
    </td>
    <td>
      <img src="./website/public/previews/desktop/manga-spotlight.jpg" alt="Manga Discovery" width="100%" />
      <p align="center"><b>Manga Discovery</b></p>
    </td>
  </tr>
  <tr>
    <td>
      <img src="./website/public/previews/desktop/manga-reader.jpg" alt="Manga Reader" width="100%" />
      <p align="center"><b>Manga Reader</b></p>
    </td>
    <td>
      <img src="./website/public/previews/desktop/ln-spotlight.jpg" alt="Light Novels" width="100%" />
      <p align="center"><b>Light & Web Novels</b></p>
    </td>
  </tr>
  <tr>
    <td>
      <img src="./website/public/previews/desktop/ln-reader.jpg" alt="Light Novel Reader" width="100%" />
      <p align="center"><b>Light Novel Reader</b></p>
    </td>
    <td>
      <img src="./website/public/previews/desktop/library.jpg" alt="Library & Activity Stats" width="100%" />
      <p align="center"><b>Library, Activity Heatmap & Watch Stats</b></p>
    </td>
  </tr>
</table>

### Mobile (Android)
<table>
  <tr>
    <td width="25%">
      <img src="./website/public/shots/anime-home.jpg" alt="Mobile Anime Home" width="100%" />
      <p align="center"><b>Anime Home</b></p>
    </td>
    <td width="25%">
      <img src="./website/public/shots/explore.jpg" alt="Mobile Explore Feed" width="100%" />
      <p align="center"><b>Explore Feed</b></p>
    </td>
    <td width="25%">
      <img src="./website/public/shots/manga-reader.jpg" alt="Mobile Manga Reader" width="100%" />
      <p align="center"><b>Manga Reader</b></p>
    </td>
    <td width="25%">
      <img src="./website/public/shots/library.jpg" alt="Mobile Library" width="100%" />
      <p align="center"><b>Library & Stats</b></p>
    </td>
  </tr>
</table>

## 🏗️ Architecture

```mermaid
graph TD
    subgraph Clients [Client Targets]
        Desktop[Tauri v2 Desktop<br/>Windows / macOS / Linux]
        Android[Tauri Android APK]
        Web[Web App]
    end

    subgraph Frontend [Shared React 19 + TypeScript UI]
        UI[Pages, Features & Hooks]
        Sync[CloudSyncService]
        Local[(LocalStorage & Offline Media)]
    end

    subgraph Backend [Backend API & Scrapers]
        API[Express + TypeScript API]
        Scraper[Anime / Manga / LN Scrapers]
        Cache[Upstash Redis Cache]
        DB[(Neon Postgres)]
    end

    subgraph External [Metadata & Auth]
        AniList[AniList GraphQL]
        TMDB[TMDB Artwork & Logos]
        Community[Google Identity and Kagenime SQLite]
    end

    Desktop --> UI
    Android --> UI
    Web --> UI

    UI --> Local
    UI --> Sync
    UI -- REST --> API
    Sync -- Bearer Token --> API

    API --> Scraper
    API --> Cache
    API --> DB
    API --> AniList
    API --> TMDB
    Android --> Community
```

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Vite (Rolldown), Tailwind CSS, Framer Motion, React Router v7, HLS.js, Embla Carousel, Lucide React
- **Desktop**: Tauri v2 (Rust), native window chrome & Discord Rich Presence
- **Mobile**: Tauri 2 (Android), native HTTP/proxy bridge, immersive orientation & status/nav bar controls
- **Backend**: Node.js, Express 5, TypeScript, Neon Postgres (`@neondatabase/serverless`), Upstash Redis, Cheerio, Puppeteer Core, Fuzzball
- **Metadata & Media**: AniList GraphQL API, TMDB API (backdrops, episode stills, official logos), Google Identity

## 🚀 Getting Started

### Prerequisites
- **Node.js 18+** and **npm**
- **Rust toolchain** (only required for building the Tauri desktop app)
- **Android Studio / JDK 21** (only required for building the Android APK)

### 1. Clone & Install

```bash
git clone https://github.com/seikaexe/kagenime.git
cd kagenime
npm install
npm install --prefix backend
```

### 2. Run Locally

```bash
# Web mode (Backend on :3001 + Vite frontend on :5173)
npm run dev

# Native Desktop app (Tauri v2)
npm run dev:tauri

# Landing Website & Docs
npm install --prefix website
npm run dev --prefix website
```

### 3. Build for Production

```bash
# Bundle backend + build frontend
npm run build

# Build native Desktop installer (.exe / .dmg / .AppImage)
npm run build:tauri

# Build Android APK (Debug / Release)
npm run android:build:debug
npm run android:build:release

# Build Landing Website
npm run build --prefix website
```

### 4. Standalone Terminal CLI (`yorumi-cli`)

Want to watch anime straight from your terminal without running any backend? Check out [yorumi-cli](./yorumi-cli) or the [CLI docs](https://yorumi-cli.vercel.app/docs.html).

## 📁 Project Structure

```text
kagenime/
├── src/                  # Shared React 19 + TypeScript frontend
│   ├── components/       # Layout, modals, and shared UI
│   ├── features/         # Anime, Manga, LN, Explore, Player, Library
│   ├── hooks/            # State, sync, history, and download hooks
│   ├── pages/            # Route-level views
│   ├── platform/         # Tauri & Capacitor native bridges
│   └── services/         # API clients, cloud sync, TMDB, AniList
├── backend/              # Express API, scrapers, and Neon sync routes
├── src-tauri/            # Tauri v2 desktop wrapper (Rust)
├── android/              # Shared native Android sources
├── website/              # Landing page & documentation site
├── yorumi-cli/           # Standalone anime streaming CLI
└── package.json          # Workspace scripts & dependencies
```

## 🤝 Contributing

Contributions are welcome!

1. Fork the repository
2. Create your feature branch (`git checkout -b feat/amazing-feature`)
3. Commit your changes (`git commit -m "feat: add amazing feature"`)
4. Push to the branch (`git push origin feat/amazing-feature`)
5. Open a Pull Request

## 📄 License

Distributed under the MIT License. See [LICENSE](./LICENSE) for more information.

---

<div align="center">
  Made with ❤️ by <a href="https://github.com/davenarchives"><b>davenarchives</b></a> · <a href="https://ko-fi.com/yorumii">Support on Ko-fi</a>
</div>
