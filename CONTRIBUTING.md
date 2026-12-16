# Contributing to Social Bulk Downloader

Thank you for your interest in improving **Social Bulk Downloader**! Contributions for bug fixes, platform parser updates, tests, and documentation are welcome.

## Development Setup

### Prerequisites
- **Node.js 22+** and **npm**
- Google Chrome (or a Chromium-based browser supporting Manifest V3 Side Panel & Offscreen Documents)

### Local Setup

```bash
git clone https://github.com/lehoangha304/Social-Bulk-Downloader.git
cd Social-Bulk-Downloader
npm ci
```

### Development Commands

```bash
# Watch build into dist/ during development
npm run dev

# Type-check with TypeScript
npm run typecheck

# Run the Vitest unit & regression test suite
npm test

# Production build (typecheck + Vite bundle into dist/)
npm run build
```

### Testing in Chrome
1. Run `npm run build`.
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the generated `dist/` directory.
4. Click the reload icon on the extension card after rebuilding changes.

## Project Structure

- `public/manifest.json` — Manifest V3 permissions, content scripts, and extension entry points.
- `src/injected/` — `MAIN`-world fetch/XHR/SSR interceptor and Facebook (`parser.ts`), Instagram (`ig-parser.ts`), and TikTok (`tt-parser.ts`) parsers + fixtures/tests.
- `src/content/` — `ISOLATED`-world content script, auto-scroller, inline download buttons, and same-site relay fetch handler.
- `src/background/` — MV3 service worker, download queue, guard handling, DNR rules, and Multi-URL batch runner.
- `src/offscreen/` — Offscreen Document for local DASH MP4 muxing (`mp4box` + `mp4-muxer`) and authenticated blob fetching.
- `src/shared/` — Shared TypeScript contracts, IndexedDB history helper, i18n strings (`en`/`vi`), and utilities.
- `src/sidepanel/` — React 19 + Tailwind CSS v4 Side Panel UI.

## Pull Request Checklist

Before opening a Pull Request against `main`:

- [ ] **No unexpected permissions or external endpoints**: Keep execution 100% local with zero telemetry or remote code.
- [ ] **Tests added/updated**: Add unit or fixture regression tests for parser, queue, auto-scroll, or utility changes.
- [ ] **All checks pass locally**:
  - `npm run typecheck` passes with 0 errors.
  - `npm test` passes completely.
  - `npm run build` completes cleanly.
- [ ] **No build artifacts committed**: Ensure `dist/` and `node_modules/` remain untracked.
- [ ] **Clear PR description**: Explain the problem, root cause, and manual browser verification steps.

## Code of Conduct

Please review and follow our [Code of Conduct](CODE_OF_CONDUCT.md) in all interactions.
