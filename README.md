# Social Bulk Downloader (v1.1.0)

Chrome Extension (Manifest V3) for bulk downloading Facebook & Instagram media with a Side Panel UI, network interception, and in-browser Offscreen HD MP4 muxing.

> **Tiếng Việt:** Tiện ích Chrome (Manifest V3) hỗ trợ quét và tải hàng loạt ảnh, carousel, video và reels từ Facebook & Instagram trực tiếp trên trình duyệt với giao diện Side Panel, ghép video/audio DASH HD sang MP4 bằng Offscreen Document, chế độ tốc độ an toàn và đồng bộ tăng dần (chỉ tải phần mới).

---

## Features / Tính năng chính

- **Facebook & Instagram Support / Hỗ trợ đa nền tảng**:
  - **Facebook**: Photos, Videos, and Reels across profiles, pages, groups, and feeds.
  - **Instagram**: Photos, Multi-item Carousels (sidecars), Videos, and Reels across profiles, posts, and feeds.
- **Side Panel UI / Giao diện Side Panel**:
  - Live page/profile context detection, media type & date-range filters, preview selection, queue monitoring, and bilingual UI (`en` / `vi`).
  - Inline 1-click download buttons inside media viewers/lightboxes and reels.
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
5. Pin **Social Bulk Downloader** and open a Facebook or Instagram page, then click the extension icon to open the Side Panel.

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
│   ├── injected/              # MAIN-world fetch/XHR/SSR interceptor & FB/IG parsers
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
