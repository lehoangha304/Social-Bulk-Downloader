# Security Policy

## Supported Versions

Only the latest release line (`v1.3.2` / `1.3.x`) receives security fixes and updates:

| Version | Supported          |
| ------- | ------------------ |
| 1.3.x   | :white_check_mark: |
| 1.2.x   | :x:                |
| 1.1.x   | :x:                |
| < 1.1   | :x:                |

## Security Architecture & Guarantees

Social Bulk Downloader is designed as a **100% local, auditable Chrome Manifest V3 extension**:

1. **Zero Remote Code & No `eval`**:
   - No `eval()`, `new Function()`, or remotely hosted scripts are ever executed.
   - Complies strictly with Manifest V3 Content Security Policy (CSP): all runtime logic, including React UI, parsers, and DASH MP4 muxing (`mp4box` + `mp4-muxer`), is bundled locally at build time.
2. **100% Local Execution & Direct Platform Communication**:
   - All network requests go directly from your browser session to Facebook, Instagram, and TikTok domains/CDNs declared in `public/manifest.json` (`host_permissions`).
   - There are no backend servers, telemetry endpoints, or third-party proxy APIs.
   - Declared permissions in `public/manifest.json` are strictly minimized to `sidePanel`, `downloads`, `storage`, `offscreen`, `tabs`, and `declarativeNetRequest`.
   - Public documentation and live transparency reference: [https://lehoangha304.github.io/Social-Bulk-Downloader/](https://lehoangha304.github.io/Social-Bulk-Downloader/).
3. **Strict `MAIN` / `ISOLATED` World Separation**:
   - `src/injected/interceptor.ts` runs in `world: "MAIN"` strictly to observe page `fetch`/`XHR` responses and SSR hydration JSON on `*.facebook.com`, `*.instagram.com`, and `*.tiktok.com`. It has **zero access to `chrome.*` extension APIs** and passes sanitized metadata to `src/content/content.ts` (`world: "ISOLATED"`) over a scoped `window.postMessage` channel (`WINDOW_BRIDGE_CHANNEL`).
4. **Minimal Scoped `declarativeNetRequest` Rule (`1001`)**:
   - Dynamic DNR rule `1001` in `src/background/service-worker.ts` only sets `Referer: https://www.tiktok.com/` and `Origin: https://www.tiktok.com` request headers on TikTok CDN/media domains (`tiktok.com`, `tiktokcdn.com`, `tiktokcdn-us.com`, `tiktokv.com`, `ibytedtos.com`, `byteoversea.com`, `muscdn.com`, excluding `www.tiktok.com`) for `xmlhttprequest`, `media`, `image`, and `other` resource types.
   - It does not read, log, or modify cookies, authorization headers, or requests for any unrelated websites.
5. **Same-Site Blob Fetch & Object URL Cleanup**:
   - TikTok media blob fetches execute locally in the MV3 Offscreen Document or via same-site `content.ts` relay using the user's active browser session, validate against HTML/error payloads, and always revoke temporary `blob:` URLs in `finally` blocks after `chrome.downloads.download` completes.

## Reporting a Vulnerability

If you discover a security issue (such as unintended host exposure, cross-origin data leakage, or unsafe DOM/URL handling), please **do not open a public GitHub issue** with exploit details.

Instead, report it privately via either:

- **GitHub Security Advisories**: [Report a vulnerability privately](https://github.com/lehoangha304/Social-Bulk-Downloader/security/advisories/new)
- **Email**: [lehoangha304@gmail.com](mailto:lehoangha304@gmail.com)

Please include the extension version, steps to reproduce, and impact assessment. You can expect an initial acknowledgment within **72 hours** and status updates as a fix is prepared and released.
