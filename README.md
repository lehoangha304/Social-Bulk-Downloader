# Social Bulk Downloader (v1.3.0)

Chrome Extension (Manifest V3) for bulk downloading Facebook, Instagram & TikTok media with a Side Panel UI, network interception, Multi-URL batch automation, and in-browser Offscreen HD MP4 muxing.

> **Tiếng Việt:** Tiện ích Chrome (Manifest V3) hỗ trợ quét và tải hàng loạt ảnh, album, story, carousel, video, reels và âm thanh nền từ Facebook, Instagram & TikTok trực tiếp trên trình duyệt với giao diện Side Panel, chế độ tải hàng loạt nhiều URL, ghép video/audio DASH HD sang MP4 bằng Offscreen Document, tự động tạm dừng khi gặp giới hạn/checkpoint/CAPTCHA và đồng bộ tăng dần.

---

## Features / Tính năng chính

- **Facebook, Instagram & TikTok Support / Hỗ trợ đa nền tảng**:
  - **Facebook**: Photos, Albums, Stories, Videos, and Reels across profiles, pages, groups, and feeds.
  - **Instagram**: Photos, Multi-item Carousels (including 1-click **Download All Slides**), Stories, Videos, and Reels across profiles, posts, and feeds.
  - **TikTok**:
    - **Videos** with configurable **H.264-first** or **Highest-Bitrate / HEVC** codec preference in Settings (`tiktokCodecPreference`).
    - **Photo Mode** carousel slides with 1-click **All Slides** (`All (N)`) batch download.
    - **Companion `.mp3` Background Audio** via an inline **Audio / Âm thanh** quick-download pill and the Side Panel `Audio` media filter.
    - **Profile Tabs & Views**: **Videos**, **Reposts**, **Favorites**, and **Liked** tabs on `/@username` profiles, For You / Following feeds, and video/photo detail pages.
- **Side Panel & Multi-URL Batch / Giao diện Side Panel & Tải nhiều URL**:
  - Live page/profile context detection, media type (`Photo`, `Video`, `Reel`, `Audio`), date-range, resolution (`minWidth` / `minHeight`), and duration (`minDurationSec`) filters, preview selection, queue monitoring, and bilingual UI (`en` / `vi`).
  - **Multi-URL Batch Tab**: Queue multiple Facebook, Instagram, or TikTok profile, album, or post URLs and process them sequentially in background tabs with shared filters.
  - Inline 1-click download pills inside media viewers/lightboxes, carousels / Photo Mode (**All Slides**), companion **Audio** (`.mp3`), and reels/videos.
- **Resilience, DNR Headers & Queue Persistence / Bảo vệ tài khoản, Header CDN & Lưu hàng đợi**:
  - **Auto-Pause Guard**: Automatically pauses active scans, downloads, and batch jobs when HTTP `429`, Checkpoint, Challenge, Login Wall, or **TikTok CAPTCHA** (verification modal / `verify` responses) is detected, displaying a dismissible alert in the Side Panel.
  - **TikTok CDN `declarativeNetRequest` Rule**: Automatically injects `Referer: https://www.tiktok.com/` and `Origin: https://www.tiktok.com` headers via Chrome `declarativeNetRequest` (rule `1001`) so TikTok CDN video/photo/audio downloads succeed cleanly without `403` blocks.
  - **Auto-Refresh Expired CDN Links**: Automatically re-hydrates expired CDN media URLs on `403` / `410` errors before retrying.
  - **Persistent Queue Snapshot**: Persists pending/failed queue tasks and pause state in `chrome.storage.local` so interrupted downloads resume across service worker restarts.
- **Offscreen DASH MP4 Muxer / Ghép MP4 HD trực tiếp**:
  - Pure-JS DASH video + audio stream muxing (`mp4box` + `mp4-muxer`) inside a Chrome MV3 Offscreen Document when HD streams are split into separate tracks.
- **Safe Speed Presets / Tốc độ tải an toàn**:
  - Built-in **Safe** (`concurrency: 1`, `scrollDelayMs: 2500`, `downloadDelayMs: 1200`), **Balanced** (`concurrency: 2`, `scrollDelayMs: 1600`, `downloadDelayMs: 600`), and **Custom** presets with jittered human-like auto-scrolling to reduce rate-limit/checkpoint risk.
- **Incremental Sync / Đồng bộ tăng dần**:
  - Tracks downloaded `mediaId` records per page in IndexedDB so subsequent runs can skip already-downloaded items (`Skip downloaded`).

---

## Setup & Build / Cài đặt & Build

### Prerequisites / Yêu cầu
- Node.js 22+ and npm

### Commands / Các lệnh phát triển

```bash
# Install dependencies / Cài đặt thư viện
npm install

# TypeScript check / Kiểm tra kiểu dữ liệu
npm run typecheck

# Run unit tests (Vitest) / Chạy unit test
npm test

# Production build into dist/ / Build extension vào thư mục dist/
npm run build
```

---

## Load Unpacked in Chrome / Cài đặt lên Chrome

1. Run `npm run build` to generate the `dist/` directory.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (top-right toggle) / Bật **Chế độ dành cho nhà phát triển**.
4. Click **Load unpacked** (**Tải tiện ích đã giải nén**) and select the `dist/` folder inside this project.
5. Pin **Social Bulk Downloader** and open a Facebook, Instagram, or TikTok page, then click the extension icon to open the Side Panel.

---

## Project Structure / Cấu trúc dự án

```text
├── .github/workflows/ci.yml   # GitHub Actions CI & tag release packaging
├── public/
│   ├── icons/                 # Extension PNG icons (16, 32, 48, 128)
│   └── manifest.json          # Chrome Manifest V3 configuration
├── src/
│   ├── background/            # Service worker, download queue, and tests
│   ├── content/               # Isolated content script, auto-scroll, inline buttons
│   ├── injected/              # MAIN-world fetch/XHR/SSR interceptor & FB/IG/TikTok parsers
│   ├── offscreen/             # Offscreen document & MP4Box/mp4-muxer DASH muxer
│   ├── shared/                # Shared types, i18n, IndexedDB history, utilities
│   └── sidepanel/             # React + Tailwind CSS v4 Side Panel UI
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

---

## Disclaimer / Tuyên bố miễn trừ trách nhiệm

- **Personal & Authorized Archival Use Only / Chỉ dùng cho mục đích lưu trữ cá nhân hoặc được ủy quyền**: Respect platform Terms of Service, creator copyrights, and privacy laws. Only download media you own or have explicit permission to archive.
- **Local-Only Processing / Xử lý hoàn toàn cục bộ**: All network interception, media parsing, DASH MP4 muxing, download history (IndexedDB), and settings (`chrome.storage`) run strictly locally inside your browser. No data or credentials are sent to any external server.
