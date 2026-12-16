# Changelog

All notable changes to **Social Bulk Downloader** are documented in this file.

## [1.3.2] - 2026-12-16

### Changed & Added
- **Minimal Manifest Permissions**: Removed unused `scripting` and `activeTab` permissions from `public/manifest.json`; declared permissions are now strictly `sidePanel`, `downloads`, `storage`, `offscreen`, `tabs`, and `declarativeNetRequest`.
- **Manifest `homepage_url`**: Added `"homepage_url": "https://lehoangha304.github.io/Social-Bulk-Downloader/"` to `public/manifest.json`.
- **GitHub Pages Documentation & Interactive Demo Site**: Launched the bilingual (`en`/`vi`) product and documentation website at [https://lehoangha304.github.io/Social-Bulk-Downloader/](https://lehoangha304.github.io/Social-Bulk-Downloader/), automated via `.github/workflows/pages.yml` (`typecheck:website` + `build:website`).
- **Updated Documentation**: Synced `README.md`, `PRIVACY.md`, and `SECURITY.md` to `v1.3.2` with the cleaned permissions breakdown and live website links.

## [1.3.1] - 2026-12-16

### Fixed & Improved
- **TikTok Authenticated Blob Fetch & Same-Site Relay**: Fixed TikTok CDN downloads failing or returning HTML/403 responses by fetching media blobs via the Offscreen Document (`OFFSCREEN_FETCH_MEDIA`) with a same-site active TikTok tab relay fallback (`CMD_FETCH_MEDIA_RELAY` + `OFFSCREEN_RELAY_CHUNK` / `OFFSCREEN_RELAY_COMPLETE`), including HTML payload detection and guaranteed `blob:` URL revocation.
- **Fallback Mirror URLs (`fallbackUrls`)**: Added `MediaItem.fallbackUrls` preservation across `tt-parser.ts` and `mergeMediaItems` so `queue.ts` tries CDN mirror URLs before triggering expired-CDN refresh retries, while filtering out TikTok web page URLs (`isTikTokWebPageUrl`).
- **TikTok Scroll & Test Coverage**: Added `offscreen.test.ts` and expanded unit/regression coverage across `queue.test.ts`, `auto-scroll.test.ts`, `tt-parser.test.ts`, and `utils.test.ts` (`9/9` test files, `102/102` tests).
- **Public Repository Documentation**: Added `LICENSE` (MIT), `PRIVACY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, issue/PR templates, and an audited `README.md` with full manifest permissions transparency.

## [1.3.0] - 2026-12-16

### Added
- **TikTok Video Support**: Download TikTok videos from profiles (**Videos**, **Reposts**, **Favorites**, **Liked** tabs), For You / Following feeds, and video detail pages with configurable **H.264-first** or **Highest-Bitrate / HEVC** codec preference (`tiktokCodecPreference`).
- **TikTok Photo Mode & MP3 Audio**: Support for TikTok Photo Mode carousel slides with 1-click **All Slides** batch download, plus companion `.mp3` background audio downloads via inline **Audio** pill and Side Panel `Audio` filter.
- **TikTok CDN `declarativeNetRequest` Rule (`1001`)**: Automatic `Referer` and `Origin` header injection for TikTok CDN domains to prevent `403` download blocks.
- **TikTok CAPTCHA Auto-Pause**: Extended Auto-Pause Guard detection for TikTok verification modals and `/verify` responses.

## [1.2.0] - 2026-12-16

### Added
- **Multi-URL Batch Automation**: Queue multiple Facebook and Instagram URLs in the Batch tab and scan/download them sequentially in background tabs with shared filters.
- **Instagram Carousel All-Slides**: 1-click **Download All Slides** action for multi-item Instagram carousels.
- **Facebook Albums & Stories**: Full parser and inline support for Facebook photo albums (`media/set`) and Facebook/Instagram Stories.
- **Auto-Pause Guard**: Automatically pauses scans, downloads, and batch runs when HTTP `429`, Checkpoint, Challenge, or Login Wall events occur.
- **Expired CDN Refresh & Persistent Queue**: Automatically refreshes expired `403` / `410` CDN URLs and persists queue/guard state in `chrome.storage.local`.
- **Advanced Media Filters**: Filter scanned items by media type (`Photo`, `Video`, `Reel`, `Audio`), date range, minimum resolution (`minWidth` / `minHeight`), and minimum video duration (`minDurationSec`).

## [1.1.0] - 2026-12-16

### Added
- Initial release of **Social Bulk Downloader** (Chrome Manifest V3).
- Facebook & Instagram media interception (`MAIN` world `fetch`/`XHR`/SSR) and `ISOLATED` world content script with human-like auto-scrolling and inline download buttons.
- Chrome Side Panel UI (React + Tailwind CSS) with bilingual (`en` / `vi`) support, speed presets (**Safe**, **Balanced**, **Custom**), and IndexedDB incremental sync (`Skip downloaded`).
- Local Offscreen Document DASH HD MP4 muxer built with `mp4box` and `mp4-muxer`.
