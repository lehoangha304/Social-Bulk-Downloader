# Privacy Policy

**Effective Date:** December 16, 2026  
**Extension:** Social Bulk Downloader `v1.3.2` (Manifest V3)  
**Website:** [https://lehoangha304.github.io/Social-Bulk-Downloader/](https://lehoangha304.github.io/Social-Bulk-Downloader/)

## Overview

Social Bulk Downloader is a client-side Chrome extension built with a **zero-data-collection** architecture. Your media, browsing activity, and credentials never leave your browser.

## Data We Do NOT Collect

- **No Personal Information**: We do not collect names, email addresses, account IDs, cookies, session tokens, or IP addresses.
- **No Analytics or Telemetry**: There are zero analytics SDKs, crash reporters, tracking pixels, or usage beacons.
- **No External Servers**: Social Bulk Downloader does not operate any backend server, relay proxy, or cloud storage. All requests travel directly between your browser and Facebook, Instagram, or TikTok.

## Local-Only Data Storage

All extension state is stored strictly on your device inside Chrome's local sandbox and can be cleared anytime by removing the extension or clearing extension storage:

- **`chrome.storage.local`**:
  - User preferences (language `en`/`vi`, speed presets, concurrency, delays, filters, TikTok codec preference, theme, UI dismiss flags).
  - Persistent download queue snapshot (`pending` / `failed` tasks and pause/guard state) so interrupted downloads can resume across service worker restarts.
- **`IndexedDB` (`fb_bulk_downloader_history`)**:
  - Downloaded `mediaId` records per page/profile so the **Skip downloaded** incremental sync feature can avoid re-downloading media you already saved.

## Network & Permissions

- Permissions (`sidePanel`, `downloads`, `storage`, `offscreen`, `tabs`, `declarativeNetRequest`) and `host_permissions` are restricted exclusively to `facebook.com`, `instagram.com`, `tiktok.com`, and their official media CDNs.
- DASH HD video/audio muxing (`mp4box` + `mp4-muxer`) and TikTok media blob assembly run 100% locally inside your browser's Offscreen Document or active tab context.

## Contact

For privacy questions or audits, open an issue on [GitHub](https://github.com/lehoangha304/Social-Bulk-Downloader/issues) or email [lehoangha304@gmail.com](mailto:lehoangha304@gmail.com).
