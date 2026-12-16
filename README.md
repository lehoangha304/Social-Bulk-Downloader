# Social Bulk Downloader

[![CI & Release](https://github.com/lehoangha304/Social-Bulk-Downloader/actions/workflows/ci.yml/badge.svg)](https://github.com/lehoangha304/Social-Bulk-Downloader/actions/workflows/ci.yml)
[![Website & Demo](https://img.shields.io/badge/Website%20%26%20Demo-GitHub%20Pages-0A66C2?logo=githubpages&logoColor=white)](https://lehoangha304.github.io/Social-Bulk-Downloader/)
![Version](https://img.shields.io/badge/version-1.3.2-blue)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

> **Live Website, Interactive Demo & Documentation:** [https://lehoangha304.github.io/Social-Bulk-Downloader/](https://lehoangha304.github.io/Social-Bulk-Downloader/)

Open-source Chrome Extension (Manifest V3) for bulk downloading **Facebook**, **Instagram**, and **TikTok** photos, carousels, albums, stories, videos, reels, and MP3 background audio — running **100% locally** inside your browser with zero tracking, zero external servers, and full source-level transparency.

> **Tiếng Việt:** Tiện ích Chrome mã nguồn mở (Manifest V3) hỗ trợ quét và tải hàng loạt ảnh, album, story, carousel, video, reels và nhạc nền MP3 từ **Facebook**, **Instagram** và **TikTok**. Toàn bộ quá trình chặn dữ liệu, ghép video/audio DASH HD sang MP4 và lưu lịch sử đều chạy **100% cục bộ trên trình duyệt**, không gửi dữ liệu hay cookie ra bất kỳ máy chủ bên ngoài nào.

---

## Features / Tính năng chính

### Platform Coverage / Hỗ trợ đa nền tảng
- **Facebook**:
  - Photos, Photo Albums (`media/set`), Stories, Videos, and Reels across profiles, pages, groups, and feeds.
  - Local DASH HD video + audio stream muxing directly into `.mp4`.
- **Instagram**:
  - Single Photos, Multi-item Carousels (including 1-click **Download All Slides**), Stories, Videos, and Reels across profiles, posts, and feeds.
- **TikTok**:
  - **Videos** with configurable **H.264-first** or **Highest-Bitrate / HEVC** codec preference (`tiktokCodecPreference`) in Settings.
  - **Photo Mode** carousels with 1-click **All Slides** (`All (N)`) batch download.
  - **Companion `.mp3` Audio** via inline **Audio / Âm thanh** quick-download pill and the Side Panel `Audio` filter.
  - **Profile & Feed Views**: **Videos**, **Reposts**, **Favorites**, and **Liked** tabs on `/@username` profiles, For You / Following feeds, and video/photo detail pages.
  - **Authenticated Blob Fetch & Same-Site Relay (`v1.3.1`)**: Fetches TikTok CDN streams locally via the MV3 Offscreen Document or active TikTok tab relay with automatic CDN mirror fallback (`fallbackUrls`) to avoid `403` / HTML responses.

### Workflow, Filtering & Resilience / Quét, Lọc & Bảo vệ tài khoản
- **Chrome Side Panel UI (English / Tiếng Việt)**: Live context detection, media type (`Photo`, `Video`, `Reel`, `Audio`), date-range, minimum resolution (`minWidth` / `minHeight`), and minimum duration (`minDurationSec`) filters, preview selection, and queue monitor.
- **Multi-URL Batch Automation**: Queue multiple Facebook, Instagram, or TikTok profile, album, or post URLs and process them sequentially in background tabs with shared filters.
- **Inline 1-Click Pills**: Download directly inside media viewers/lightboxes, carousels / Photo Mode (**All Slides**), companion **Audio** (`.mp3`), and reels/videos.
- **Auto-Pause Guard**: Automatically pauses scans, downloads, and batch jobs when HTTP `429`, Checkpoint, Challenge, Login Wall, or **TikTok CAPTCHA** verification is detected.
- **Auto-Refresh Expired CDN Links**: Re-hydrates expired `403` / `410` CDN URLs and retries mirror URLs automatically.
- **Persistent Queue & Incremental Sync**: Persists pending/failed queue tasks in `chrome.storage.local` across service worker restarts, and tracks downloaded `mediaId` records per page in `IndexedDB` (`Skip downloaded`).
- **Safe Speed Presets**: Built-in **Safe** (`concurrency: 1`, `scrollDelayMs: 2500`, `downloadDelayMs: 1200`), **Balanced** (`concurrency: 2`, `scrollDelayMs: 1600`, `downloadDelayMs: 600`), and **Custom** presets with jittered human-like scrolling.

---

## Transparency & Permissions Breakdown

Every permission declared in [`public/manifest.json`](public/manifest.json) is listed below so anyone can audit why it is requested:

### Extension Permissions (`permissions`)

| Permission | Why It Is Requested |
| :--- | :--- |
| `sidePanel` | Renders the main extension UI inside Chrome's native Side Panel (`sidepanel/index.html`) and opens it when clicking the toolbar icon. |
| `downloads` | Saves downloaded photos, videos, audio files, and locally muxed MP4s to your Chrome Downloads folder (`chrome.downloads.download`, `onChanged`, `cancel`, `showDefaultFolder`). |
| `storage` | Persists user settings (language, speed preset, filters, codec preference, theme) and the resumable download queue snapshot locally in `chrome.storage.local`. |
| `offscreen` | Creates the hidden MV3 Offscreen Document (`offscreen/offscreen.html`) required for local `mp4box`/`mp4-muxer` DASH MP4 muxing and authenticated `blob:` URL creation (unavailable directly in MV3 service workers). |
| `tabs` | Reads tab URL/state for Side Panel context sync, creates/manages background tabs during **Multi-URL Batch** scans, and relays same-site TikTok blob fetches to an open TikTok tab when needed. |
| `declarativeNetRequest` | Registers minimal dynamic rule `1001` to attach `Referer: https://www.tiktok.com/` and `Origin: https://www.tiktok.com` headers exclusively to TikTok CDN media/API requests so CDN downloads are not rejected with HTTP `403`. |

### Host Permissions (`host_permissions`)

| Domain Group | Purpose |
| :--- | :--- |
| `*://*.facebook.com/*`, `*://*.fbcdn.net/*`, `*://*.fbsbx.com/*` | Injects the Facebook media interceptor/content UI on `facebook.com` and downloads images/video/DASH audio segments from Facebook's media CDNs. |
| `*://*.instagram.com/*`, `*://*.cdninstagram.com/*` | Injects the Instagram media interceptor/content UI on `instagram.com` and downloads photos, carousels, stories, and reels from Instagram's CDN. |
| `*://*.tiktok.com/*`, `*://*.tiktokcdn.com/*`, `*://*.tiktokcdn-us.com/*`, `*://*.tiktokv.com/*`, `*://*.ibytedtos.com/*`, `*://*.byteoversea.com/*`, `*://*.muscdn.com/*` | Injects the TikTok interceptor/content UI on `tiktok.com` and fetches TikTok video, Photo Mode slide, and `.mp3` audio streams from TikTok's global media CDNs. |

---

## Privacy & Local Architecture / Bảo mật & Kiến trúc Cục bộ

Social Bulk Downloader collects **zero personal data** and has **zero external servers**. See [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md) for the full policy and security model.

- **Local DASH MP4 Muxing**: When Facebook or Instagram serves HD video and audio as separate DASH tracks, the MV3 Offscreen Document (`src/offscreen/offscreen.ts` + `muxer.ts`) fetches both tracks directly from the CDN and combines them in-memory using `mp4box` and `mp4-muxer`. No cloud transcoding server is used.
- **Local TikTok Stream Download**: TikTok streams are downloaded directly via the Offscreen Document (`OFFSCREEN_FETCH_MEDIA`) or relayed through an open `tiktok.com` tab (`CMD_FETCH_MEDIA_RELAY`) using your own browser session, with fallback CDN mirrors (`fallbackUrls`) and automatic `blob:` URL cleanup after download.
- **Strict World Isolation**: `src/injected/interceptor.ts` runs in `world: "MAIN"` strictly to observe GraphQL/REST/SSR payloads on supported sites and has **zero access to `chrome.*` APIs**. `src/content/content.ts` runs in `world: "ISOLATED"` and communicates via typed `window.postMessage` events.
- **No `eval` / No Remote Code**: 100% compliant with Manifest V3 CSP.

> **Tiếng Việt:** Mọi tác vụ giải mã URL media, ghép luồng video + audio DASH HD (`mp4box`/`mp4-muxer`) và tải stream TikTok (kể cả relay qua tab TikTok cùng phiên trình duyệt) đều diễn ra hoàn toàn trong trình duyệt của bạn. Không có máy chủ trung gian hay thu thập dữ liệu.

---

## Quick Installation / Cài đặt nhanh

### Option 1: Download Release ZIP (Recommended for Users / Khuyên dùng)
1. Go to the [GitHub Releases](https://github.com/lehoangha304/Social-Bulk-Downloader/releases) page (or visit the [Live Documentation Site](https://lehoangha304.github.io/Social-Bulk-Downloader/#install)) and download `Social-Bulk-Downloader-v1.3.2.zip`.
2. Extract the `.zip` archive to a permanent folder on your computer (do not delete this folder after loading).
3. Follow the **Load Unpacked in Chrome** steps below.

### Option 2: Build from Source (For Developers / Tự build từ mã nguồn)
Requires **Node.js 22+** and **npm**:

```bash
git clone https://github.com/lehoangha304/Social-Bulk-Downloader.git
cd Social-Bulk-Downloader
npm ci
npm run build
```

This outputs the production extension bundle into `dist/`.

### Load Unpacked in Chrome / Cài vào Chrome
1. Open Chrome and go to `chrome://extensions/`.
2. Enable **Developer mode** (top-right toggle) / Bật **Chế độ dành cho nhà phát triển**.
3. Click **Load unpacked** (**Tải tiện ích đã giải nén**) and select the extracted release folder (Option 1) or the `dist/` folder (Option 2).
4. Pin **Social Bulk Downloader** from the Chrome Extensions menu and click its icon on any Facebook, Instagram, or TikTok page to open the Side Panel.

> [!TIP]
> **Prevent Chrome "Save As" popups during bulk downloads:**
> Open `chrome://settings/downloads` (there is also a shortcut inside the Side Panel) and turn **OFF** *"Ask where to save each file before downloading"* (*"Hỏi vị trí lưu từng tệp trước khi tải xuống"*). Otherwise Chrome will prompt you for every single photo/video in a batch.

---

## Verification & Testing / Kiểm thử & Xác minh

All TypeScript checks, unit/regression tests (Vitest), and Vite production builds are automated in [GitHub Actions CI](.github/workflows/ci.yml) and can be verified locally:

```bash
# TypeScript static type check
npm run typecheck

# Run full Vitest suite (parsers, queue, auto-scroll, offscreen, utils)
npm test

# Typecheck + production Vite build into dist/
npm run build
```

---

## Project Structure / Cấu trúc dự án

```text
├── .github/
│   ├── ISSUE_TEMPLATE/        # Bug report & feature request templates
│   ├── workflows/
│   │   ├── ci.yml             # GitHub Actions CI & tag release ZIP workflow
│   │   └── pages.yml          # GitHub Pages website build & deployment workflow
│   └── pull_request_template.md
├── public/
│   ├── icons/                 # Extension PNG icons (16, 32, 48, 128)
│   └── manifest.json          # Chrome Manifest V3 configuration
├── src/
│   ├── background/            # Service worker, download queue, DNR & batch runner
│   ├── content/               # Isolated content script, auto-scroll, inline pills, relay
│   ├── injected/              # MAIN-world interceptor & FB/IG/TikTok parsers + tests
│   ├── offscreen/             # Offscreen document, MP4Box/mp4-muxer DASH muxer & blob fetch
│   ├── shared/                # Shared types, bilingual i18n, IndexedDB history, utilities
│   └── sidepanel/             # React 19 + Tailwind CSS v4 Side Panel UI
├── website/                   # GitHub Pages product & interactive documentation site
├── CHANGELOG.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── LICENSE                    # MIT License
├── PRIVACY.md
├── SECURITY.md
└── vite.website.config.ts     # Vite config for GitHub Pages static site (`dist-website/`)
```

---

## Responsible Use & Disclaimer / Tuyên bố miễn trừ trách nhiệm

- **Personal & Authorized Archival Use Only / Chỉ dùng cho mục đích cá nhân hoặc được ủy quyền**: Respect platform Terms of Service, creator copyrights, and applicable privacy laws. Only download media you own or have explicit permission to archive.
- **No Affiliation**: This open-source project is independent and is not affiliated with, endorsed by, or sponsored by Meta Platforms (Facebook, Instagram) or ByteDance (TikTok).
- **MIT License**: Released under the [MIT License](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) if you would like to contribute.
