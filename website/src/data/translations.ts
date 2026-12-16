export type Lang = 'en' | 'vi';

export const GITHUB_URL = 'https://github.com/lehoangha304/Social-Bulk-Downloader';
export const RELEASES_LATEST_URL = `${GITHUB_URL}/releases/latest`;
export const RELEASES_URL = `${GITHUB_URL}/releases`;
export const ISSUES_URL = `${GITHUB_URL}/issues`;
export const PRIVACY_URL = `${GITHUB_URL}/blob/main/PRIVACY.md`;
export const SECURITY_URL = `${GITHUB_URL}/blob/main/SECURITY.md`;
export const LICENSE_URL = `${GITHUB_URL}/blob/main/LICENSE`;
export const CHANGELOG_URL = `${GITHUB_URL}/blob/main/CHANGELOG.md`;

export const VERSION = 'v1.3.2';

export interface SiteCopy {
  nav: {
    features: string;
    install: string;
    guide: string;
    security: string;
    faq: string;
    downloadCta: string;
    langToggleLabel: string;
  };
  hero: {
    eyebrow: string;
    titleLine1: string;
    titleHighlight: string;
    titleLine2: string;
    subtitle: string;
    trustPills: string[];
    primaryCta: string;
    secondaryCta: string;
    githubCta: string;
    simBadge: string;
    simHint: string;
  };
  simulator: {
    headerSubtitle: string;
    tabs: {
      scan: string;
      batch: string;
      queue: string;
      settings: string;
    };
    platforms: {
      fb: { label: string; context: string; pageType: string };
      ig: { label: string; context: string; pageType: string };
      tt: { label: string; context: string; pageType: string };
    };
    filters: {
      all: string;
      photo: string;
      video: string;
      reel: string;
      audio: string;
    };
    scanBtn: string;
    downloadAllBtn: string;
    cards: {
      fbPhoto: string;
      fbReel: string;
      fbAlbum: string;
      igCarousel: string;
      igReel: string;
      igStory: string;
      ttVideo: string;
      ttSlides: string;
      ttAudio: string;
    };
    status: {
      ready: string;
      queued: string;
      muxing: string;
      downloading: string;
      done: string;
    };
    batchSection: {
      title: string;
      autoDownload: string;
      completed: string;
      scanning: string;
      pending: string;
      startBatch: string;
    };
    queueSection: {
      title: string;
      clearDone: string;
      empty: string;
      pauseQueue: string;
      resumeQueue: string;
    };
    settingsSection: {
      speedLabel: string;
      safe: string;
      balanced: string;
      custom: string;
      codecLabel: string;
      h264: string;
      hevc: string;
      templateLabel: string;
      skipDownloaded: string;
    };
  };
  features: {
    eyebrow: string;
    title: string;
    subtitle: string;
    platforms: {
      fb: {
        name: string;
        tagline: string;
        items: string[];
        badge: string;
      };
      ig: {
        name: string;
        tagline: string;
        items: string[];
        badge: string;
      };
      tt: {
        name: string;
        tagline: string;
        items: string[];
        badge: string;
      };
    };
    techEyebrow: string;
    techCards: Array<{
      id: string;
      title: string;
      badge: string;
      desc: string;
    }>;
  };
  install: {
    eyebrow: string;
    title: string;
    subtitle: string;
    tabZip: string;
    tabSource: string;
    recommendedBadge: string;
    copyBtn: string;
    copiedBtn: string;
    zipSteps: Array<{
      step: string;
      title: string;
      desc: string;
      actionLabel?: string;
      copyValue?: string;
    }>;
    sourceNote: string;
    sourceSteps: Array<{
      step: string;
      title: string;
      desc: string;
      copyValue?: string;
    }>;
    callout: {
      badge: string;
      title: string;
      desc: string;
      settingLabel: string;
      osNoteTitle: string;
      osNoteDesc: string;
    };
  };
  guide: {
    eyebrow: string;
    title: string;
    subtitle: string;
    tabs: Array<{
      id: 'scan' | 'quick' | 'batch' | 'settings';
      label: string;
      title: string;
      desc: string;
      bullets: string[];
    }>;
    scanDemo: {
      dateRange: string;
      minRes: string;
      minDur: string;
      sortBy: string;
      onlyNew: string;
      matchedItems: string;
    };
    quickDemo: {
      fbPost: string;
      igCarousel: string;
      ttPost: string;
      btnDownload: string;
      btnAllSlides: string;
      btnAudioMp3: string;
    };
    batchDemo: {
      queueLabel: string;
      tip: string;
      entries: Array<{ url: string; status: string; count: string }>;
    };
    settingsDemo: {
      templateTitle: string;
      templateHint: string;
      previewLabel: string;
      resetBtn: string;
      presetsTitle: string;
      presets: Array<{
        name: string;
        concurrency: string;
        scroll: string;
        download: string;
        note: string;
      }>;
      codecTitle: string;
      codecOptions: Array<{ name: string; desc: string }>;
    };
  };
  trust: {
    eyebrow: string;
    title: string;
    subtitle: string;
    guarantees: Array<{
      title: string;
      desc: string;
      pill: string;
    }>;
    permTableTitle: string;
    permTableSubtitle: string;
    permHeaders: {
      permission: string;
      purpose: string;
      scope: string;
    };
    permissions: Array<{
      name: string;
      purpose: string;
      scope: string;
    }>;
    hostTableTitle: string;
    hostGroups: Array<{
      platform: string;
      domains: string[];
      purpose: string;
    }>;
    docsTitle: string;
    docs: Array<{
      title: string;
      file: string;
      desc: string;
      hrefKey: 'privacy' | 'security' | 'license' | 'changelog';
    }>;
  };
  faq: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: Array<{
      q: string;
      a: string;
    }>;
  };
  footer: {
    tagline: string;
    disclaimerTitle: string;
    disclaimerBody: string;
    linksTitle: string;
    docsTitle: string;
    links: {
      repo: string;
      releases: string;
      issues: string;
      changelog: string;
      privacy: string;
      security: string;
      license: string;
    };
    copyright: string;
  };
}

export const TRANSLATIONS: Record<Lang, SiteCopy> = {
  en: {
    nav: {
      features: 'Features',
      install: 'Install',
      guide: 'Guide',
      security: 'Security',
      faq: 'FAQ',
      downloadCta: 'Download v1.3.2',
      langToggleLabel: 'Language',
    },
    hero: {
      eyebrow: 'Open-Source Chrome MV3 Extension • v1.3.2',
      titleLine1: 'Archive',
      titleHighlight: 'Facebook, Instagram & TikTok',
      titleLine2: 'at Full Original Quality.',
      subtitle:
        'Bulk download photos, albums, carousels, stories, HD DASH reels, Photo Mode slides, and MP3 background audio — running 100% locally in your browser with zero remote servers, zero telemetry, and full MIT source transparency.',
      trustPills: ['100% Local', 'MV3 Compliant', 'Zero Tracking', 'MIT License'],
      primaryCta: 'Download Extension (.zip)',
      secondaryCta: 'Installation Guide',
      githubCta: 'View on GitHub',
      simBadge: 'Interactive Side Panel Preview',
      simHint: 'Click tabs, platforms & media cards below',
    },
    simulator: {
      headerSubtitle: 'Local MV3 Side Panel',
      tabs: {
        scan: 'Scan',
        batch: 'Batch',
        queue: 'Queue',
        settings: 'Settings',
      },
      platforms: {
        fb: { label: 'FB', context: 'nasa.archive', pageType: 'Facebook Page' },
        ig: { label: 'IG', context: '@visual.studio', pageType: 'Instagram Profile' },
        tt: { label: 'TT', context: '@motion.lab', pageType: 'TikTok Profile' },
      },
      filters: {
        all: 'All',
        photo: 'Photos',
        video: 'Videos',
        reel: 'Reels',
        audio: 'Audio',
      },
      scanBtn: 'Auto-Scan Page',
      downloadAllBtn: 'Queue All Visible',
      cards: {
        fbPhoto: '4K Spacewalk Photo',
        fbReel: 'Launch Highlight Reel (DASH HD)',
        fbAlbum: 'Apollo Archive Album (24)',
        igCarousel: 'Design System Carousel (6 Slides)',
        igReel: 'Studio Timelapse Reel',
        igStory: 'Behind the Scenes Story',
        ttVideo: 'No-Watermark H.264 Video',
        ttSlides: 'Photo Mode Deck (8 Slides)',
        ttAudio: 'Original Sound Track (.mp3)',
      },
      status: {
        ready: 'Click to Download',
        queued: 'Queued',
        muxing: 'Muxing HD MP4…',
        downloading: 'Downloading…',
        done: 'Done',
      },
      batchSection: {
        title: 'Multi-URL Sequential Queue',
        autoDownload: 'Auto-download matched items',
        completed: 'Completed',
        scanning: 'Scanning',
        pending: 'Pending',
        startBatch: 'Batch Running (2/3)',
      },
      queueSection: {
        title: 'Active & Completed Tasks',
        clearDone: 'Clear Done',
        empty: 'Click any media card in the Scan tab to test live queue & muxing simulation.',
        pauseQueue: 'Pause',
        resumeQueue: 'Resume',
      },
      settingsSection: {
        speedLabel: 'Speed Preset',
        safe: 'Safe',
        balanced: 'Balanced',
        custom: 'Custom',
        codecLabel: 'TikTok Codec',
        h264: 'H.264 First',
        hevc: 'Highest Bitrate (HEVC)',
        templateLabel: 'Filename Template',
        skipDownloaded: 'Skip already downloaded (IndexedDB)',
      },
    },
    features: {
      eyebrow: 'Platform & Engine Architecture',
      title: 'Built for Every Feed, Format & Resolution',
      subtitle:
        'Each platform parser hooks directly into your browser session in MAIN world to capture original CDN URLs — never scraping low-res thumbnails.',
      platforms: {
        fb: {
          name: 'Facebook',
          tagline: 'Profiles, Fanpages, Groups, Albums & Stories',
          badge: 'DASH HD Muxer',
          items: [
            'Full-resolution Photos & Photo Albums (media/set)',
            'Videos & Reels with separate DASH video + audio HD muxing',
            'Stories & inline quick-download buttons on lightboxes',
            'Auto-scroll discovery across Posts, Photos, Videos & Reels tabs',
          ],
        },
        ig: {
          name: 'Instagram',
          tagline: 'Posts, Multi-Slide Carousels, Reels & Stories',
          badge: 'All Slides 1-Click',
          items: [
            'Single high-resolution Posts & Reels MP4 streams',
            'Multi-item Carousels with 1-click Download All Slides',
            'Stories & Story Highlights capture while viewing',
            'Inline lightbox & feed pills for instant single-post saves',
          ],
        },
        tt: {
          name: 'TikTok',
          tagline: 'Videos, Photo Mode, MP3 Audio & Profile Tabs',
          badge: 'No-Watermark + MP3',
          items: [
            'Videos with H.264 First or Highest Bitrate (HEVC) preference',
            'Photo Mode carousels with 1-click All Slides batch export',
            'Companion .mp3 background music via inline Audio pill or filter',
            'Supports Videos, Reposts, Favorites & Liked profile tabs',
          ],
        },
      },
      techEyebrow: 'Core Local Capabilities',
      techCards: [
        {
          id: 'muxer',
          title: 'Pure-JS Offscreen MP4 Muxer',
          badge: 'No External FFmpeg',
          desc: 'Combines Facebook & Instagram DASH video and audio tracks directly inside Chrome’s MV3 Offscreen Document using mp4box and mp4-muxer — zero cloud transcoding.',
        },
        {
          id: 'dnr',
          title: 'DNR Referer Anti-403 & Relay',
          badge: 'Rule 1001 + Mirror',
          desc: 'Scoped declarativeNetRequest rule 1001 attaches TikTok Referer/Origin headers exclusively to TikTok CDN requests, backed by same-site tab relay and mirror fallbackUrls.',
        },
        {
          id: 'guard',
          title: 'Guard Auto-Pause Protection',
          badge: '429 / Checkpoint / CAPTCHA',
          desc: 'Automatically halts active scans, queue downloads, and batch runs the instant HTTP 429 rate limits, login walls, checkpoints, or TikTok CAPTCHAs appear.',
        },
        {
          id: 'queue',
          title: 'Persistent Queue & CDN Refresh',
          badge: 'Auto-Resume + Re-Hydrate',
          desc: 'Saves pending and failed tasks in chrome.storage.local across service worker restarts and automatically re-hydrates expired 403/410 CDN URLs.',
        },
        {
          id: 'sync',
          title: 'Incremental Sync History',
          badge: 'IndexedDB Tracking',
          desc: 'Tracks downloaded mediaId records per page locally in IndexedDB so enabling Skip Downloaded effortlessly captures only new posts on repeat visits.',
        },
      ],
    },
    install: {
      eyebrow: '2-Minute Setup',
      title: 'Install Social Bulk Downloader',
      subtitle:
        'Load the unpacked Manifest V3 bundle in Chrome, Edge, Brave, or Arc. Choose the pre-built release ZIP or build directly from source.',
      tabZip: 'Option 1: Pre-built .zip',
      tabSource: 'Option 2: Build from Source',
      recommendedBadge: 'Recommended for Users',
      copyBtn: 'Copy',
      copiedBtn: 'Copied!',
      zipSteps: [
        {
          step: '01',
          title: 'Download the latest release ZIP',
          desc: 'Open GitHub Releases and download Social-Bulk-Downloader-v*.zip (currently v1.3.2).',
          actionLabel: 'Open GitHub Releases',
        },
        {
          step: '02',
          title: 'Unzip to a permanent folder',
          desc: 'Extract the archive into a folder you will keep (e.g. Documents/Extensions/Social-Bulk-Downloader). Do not delete this folder after loading.',
        },
        {
          step: '03',
          title: 'Open Chrome Extensions & enable Developer mode',
          desc: 'Paste chrome://extensions/ into your browser address bar, then switch on Developer mode in the top-right corner.',
          copyValue: 'chrome://extensions/',
        },
        {
          step: '04',
          title: 'Click "Load unpacked" & select the folder',
          desc: 'Select the extracted folder containing manifest.json, then pin Social Bulk Downloader to your Chrome toolbar.',
        },
      ],
      sourceNote: 'Requires Node.js 22+ and npm. Produces the exact reproducible bundle in dist/.',
      sourceSteps: [
        {
          step: '01',
          title: 'Clone, install dependencies & build',
          desc: 'Run the commands below in your terminal to compile TypeScript and bundle the MV3 extension into dist/.',
          copyValue:
            'git clone https://github.com/lehoangha304/Social-Bulk-Downloader.git\ncd Social-Bulk-Downloader\nnpm ci\nnpm run build',
        },
        {
          step: '02',
          title: 'Open chrome://extensions/ & enable Developer mode',
          desc: 'Navigate to chrome://extensions/ in Chrome and toggle Developer mode ON.',
          copyValue: 'chrome://extensions/',
        },
        {
          step: '03',
          title: 'Load the compiled dist/ folder',
          desc: 'Click Load unpacked and select the generated dist/ directory inside the cloned repository.',
        },
      ],
      callout: {
        badge: 'Critical Pre-Flight Tip',
        title: 'Disable "Ask where to save each file before downloading"',
        desc: 'Before running a bulk download, open Chrome Download Settings and turn OFF this toggle. Otherwise Chrome will open a Save As popup for every single photo, slide, or video in your batch.',
        settingLabel: 'chrome://settings/downloads',
        osNoteTitle: 'macOS & Windows Folder Tip',
        osNoteDesc:
          'Files save cleanly inside your default Downloads folder using subfolders from your filename template (e.g. Downloads/facebook/nasa/reel/...). On macOS, ensure Chrome has permission to write to Downloads if prompted.',
      },
    },
    guide: {
      eyebrow: 'Complete Usage Manual',
      title: 'Master Every Download Workflow',
      subtitle:
        'From quick 1-click inline buttons to unattended multi-URL batch queues and custom subfolder templates.',
      tabs: [
        {
          id: 'scan',
          label: 'Auto-Scan & Filters',
          title: 'Single-Page Auto-Scan & Precision Filters',
          desc: 'Open the Side Panel on any Facebook, Instagram, or TikTok profile, album, or feed. Set filters before or after scanning to isolate the exact media you want.',
          bullets: [
            'Filter by Media Type: Photos, Videos, Reels, or TikTok Audio (.mp3)',
            'Date Range (From / To), Minimum Resolution (≥720p, ≥1080p), and Minimum Duration (seconds)',
            'Enable "Only new posts" (Skip downloaded) powered by local IndexedDB history',
            'Sort by Newest, Oldest, or Resolution before queuing selected items',
          ],
        },
        {
          id: 'quick',
          label: '1-Click Quick Save',
          title: 'Floating 1-Click Buttons Right Inside Posts',
          desc: 'No need to open the Side Panel for single posts. Lightweight isolated inline buttons appear natively inside media lightboxes, reels, and carousels.',
          bullets: [
            'Facebook & Instagram Posts / Reels: 1-click Download pill in the viewer overlay',
            'Instagram Carousels & TikTok Photo Mode: "All Slides (N)" pill downloads every slide at once',
            'TikTok Audio: Dedicated "Audio .mp3" pill extracts companion background music cleanly',
            'Live status feedback directly on the button: Queued → Muxing → Done',
          ],
        },
        {
          id: 'batch',
          label: 'Multi-URL Batch',
          title: 'Multi-URL Sequential Batch Queue',
          desc: 'Paste multiple Facebook Pages, Albums, Instagram Profiles, or TikTok URLs (one per line) into the Batch tab and let the extension scan them sequentially in background tabs.',
          bullets: [
            'Supports mixed Facebook, Instagram, and TikTok URLs in a single job',
            'Applies your shared media type, resolution, date, and Skip Downloaded filters automatically',
            'Auto-Download mode immediately enqueues discovered items as each URL finishes',
            'Protected by Guard Auto-Pause if any platform triggers a rate limit or CAPTCHA',
          ],
        },
        {
          id: 'settings',
          label: 'Templates & Speed',
          title: 'Smart Naming Templates, Speed & Codec Control',
          desc: 'Customize how saved folders and filenames are organized, pick human-like pacing presets, and choose your preferred TikTok video codec.',
          bullets: [
            'Interactive filename template tokens: {platform}, {page}, {type}, {date}, {id}, {author}, {ext}',
            'Safe, Balanced, or Custom concurrency & jittered scroll/download delays',
            'TikTok Codec Preference: H.264 First (universal playback) or Highest Bitrate (HEVC)',
          ],
        },
      ],
      scanDemo: {
        dateRange: 'Date Range: 2026-01-01 → 2026-12-16',
        minRes: 'Min Resolution: ≥ 1080p HD',
        minDur: 'Min Duration: ≥ 15s',
        sortBy: 'Sort: Newest First',
        onlyNew: 'Only new posts (Skip downloaded)',
        matchedItems: '42 matched • 14 already saved skipped',
      },
      quickDemo: {
        fbPost: 'Facebook Reel / Lightbox',
        igCarousel: 'Instagram Carousel (6 Slides)',
        ttPost: 'TikTok Photo Mode + Sound',
        btnDownload: 'Download HD',
        btnAllSlides: 'All Slides (6)',
        btnAudioMp3: 'Audio .mp3',
      },
      batchDemo: {
        queueLabel: 'Batch Input (3 URLs queued)',
        tip: 'Background tabs open one at a time and close cleanly once items are captured.',
        entries: [
          { url: 'https://www.facebook.com/nasa/photos', status: 'Completed', count: '64 items' },
          { url: 'https://www.instagram.com/natgeo/', status: 'Scanning…', count: '28 items' },
          { url: 'https://www.tiktok.com/@google', status: 'Pending', count: 'Waiting' },
        ],
      },
      settingsDemo: {
        templateTitle: 'Interactive Filename Template Preview',
        templateHint: 'Click tokens to append or edit the template:',
        previewLabel: 'Resolved Chrome Downloads Path:',
        resetBtn: 'Reset Default',
        presetsTitle: 'Speed Presets',
        presets: [
          {
            name: 'Safe (Default)',
            concurrency: '1 task',
            scroll: '2500ms scroll',
            download: '1200ms delay',
            note: 'Best for large accounts & avoiding 429 rate limits',
          },
          {
            name: 'Balanced',
            concurrency: '2 tasks',
            scroll: '1600ms scroll',
            download: '600ms delay',
            note: 'Faster throughput with jittered human-like pacing',
          },
          {
            name: 'Custom',
            concurrency: '1–4 tasks',
            scroll: 'Custom ms',
            download: 'Custom ms',
            note: 'Fine-tune concurrency and delay intervals manually',
          },
        ],
        codecTitle: 'TikTok Video Codec Choice',
        codecOptions: [
          {
            name: 'H.264 First (Recommended)',
            desc: 'Maximum compatibility across macOS QuickTime, Windows, Premiere & phones.',
          },
          {
            name: 'Highest Bitrate (HEVC)',
            desc: 'Prioritizes ByteVC1/H.265 streams when available for peak bitrate efficiency.',
          },
        ],
      },
    },
    trust: {
      eyebrow: 'Verifiable Trust & Privacy',
      title: 'Zero Servers. Minimal Permissions. 100% Auditable.',
      subtitle:
        'Every permission in manifest.json v1.3.2 is strictly scoped to local media extraction, DASH muxing, and saving files to your Downloads folder.',
      guarantees: [
        {
          pill: 'Architecture',
          title: 'Zero Remote Servers',
          desc: 'All network calls travel directly between your browser session and Facebook, Instagram, or TikTok CDNs. No relay servers, no external APIs.',
        },
        {
          pill: 'Privacy',
          title: 'Zero Analytics & Telemetry',
          desc: 'No crash reporters, tracking pixels, cookies harvesting, or usage beacons. Settings and queue snapshots stay in chrome.storage.local and IndexedDB.',
        },
        {
          pill: 'Security',
          title: 'Open Source MIT & CSP Strict',
          desc: 'Zero eval(), zero remote code, and strict MAIN / ISOLATED world separation so page interceptors have zero access to chrome.* APIs.',
        },
      ],
      permTableTitle: 'Manifest V3 Permissions Audit (v1.3.2)',
      permTableSubtitle:
        'Unnecessary permissions (scripting, activeTab) were removed in v1.3.2 — only these 6 minimal permissions remain:',
      permHeaders: {
        permission: 'Permission',
        purpose: 'Why It Is Requested',
        scope: 'Strict Scope',
      },
      permissions: [
        {
          name: 'sidePanel',
          purpose: 'Renders the main React extension UI inside Chrome’s native Side Panel and opens it when clicking the toolbar icon.',
          scope: 'UI surface only',
        },
        {
          name: 'downloads',
          purpose: 'Saves photos, videos, MP3 audio, and locally muxed MP4s into your Chrome Downloads folder and tracks progress.',
          scope: 'Save & track downloads',
        },
        {
          name: 'storage',
          purpose: 'Persists your language, speed preset, filters, codec choice, and resumable queue snapshot in chrome.storage.local.',
          scope: 'Local device sandbox',
        },
        {
          name: 'offscreen',
          purpose: 'Creates the hidden MV3 Offscreen Document needed for pure-JS mp4box/mp4-muxer DASH muxing and blob URL assembly.',
          scope: 'Local mux & blob worker',
        },
        {
          name: 'tabs',
          purpose: 'Reads active tab URL for Side Panel context sync, manages background tabs in Multi-URL Batch, and relays same-site TikTok blobs.',
          scope: 'Context & batch tabs',
        },
        {
          name: 'declarativeNetRequest',
          purpose: 'Applies minimal rule 1001 attaching Referer/Origin headers exclusively to TikTok CDN requests so streams do not return HTTP 403.',
          scope: 'TikTok CDNs only',
        },
      ],
      hostTableTitle: 'Declared Host Permissions (FB / IG / TikTok Only)',
      hostGroups: [
        {
          platform: 'Facebook',
          domains: ['*.facebook.com', '*.fbcdn.net', '*.fbsbx.com'],
          purpose: 'Content/interceptor injection on facebook.com and downloading photos, videos & DASH segments from Meta CDNs.',
        },
        {
          platform: 'Instagram',
          domains: ['*.instagram.com', '*.cdninstagram.com'],
          purpose: 'Content/interceptor injection on instagram.com and downloading posts, carousels, stories & reels from Instagram CDN.',
        },
        {
          platform: 'TikTok',
          domains: [
            '*.tiktok.com',
            '*.tiktokcdn.com',
            '*.tiktokcdn-us.com',
            '*.tiktokv.com',
            '*.ibytedtos.com',
            '*.byteoversea.com',
            '*.muscdn.com',
          ],
          purpose: 'Content/interceptor injection on tiktok.com and fetching videos, Photo Mode slides & MP3 audio from global TikTok CDNs.',
        },
      ],
      docsTitle: 'Audit Documentation on GitHub',
      docs: [
        {
          title: 'Privacy Policy',
          file: 'PRIVACY.md',
          desc: 'Zero data collection guarantee & local storage inventory.',
          hrefKey: 'privacy',
        },
        {
          title: 'Security Policy',
          file: 'SECURITY.md',
          desc: 'CSP rules, MAIN/ISOLATED separation & vulnerability reporting.',
          hrefKey: 'security',
        },
        {
          title: 'MIT License',
          file: 'LICENSE',
          desc: 'Permissive open-source license for personal & community auditing.',
          hrefKey: 'license',
        },
        {
          title: 'Changelog',
          file: 'CHANGELOG.md',
          desc: 'Full version history including v1.3.2 release improvements.',
          hrefKey: 'changelog',
        },
      ],
    },
    faq: {
      eyebrow: 'Frequently Asked Questions',
      title: 'Everything You Might Wonder',
      subtitle: 'Quick answers about Chrome settings, local muxing performance, and safe bulk archiving.',
      items: [
        {
          q: 'Why should I disable "Ask where to save each file before downloading"?',
          a: 'Chrome shows a system "Save As" dialog for every file when that setting is enabled. During a batch download of 50+ photos or carousel slides, Chrome would interrupt you 50 times. Disabling it at chrome://settings/downloads lets Social Bulk Downloader route files straight into organized subfolders inside your default Downloads folder.',
        },
        {
          q: 'Does local DASH MP4 muxing slow down my PC or require FFmpeg?',
          a: 'No external FFmpeg binary is needed, and muxing does not re-encode video frames. The extension uses lightweight pure-JavaScript libraries (mp4box and mp4-muxer) inside a hidden Chrome Offscreen Document to remux existing HD video and audio tracks into a single .mp4 container — typically finishing in under a second with minimal CPU usage.',
        },
        {
          q: 'How does TikTok no-watermark download work locally without an API server?',
          a: 'When you browse TikTok, the MAIN-world interceptor observes the official hydration and feed JSON responses already delivered to your browser session, extracting direct CDN playback URLs (H.264 / HEVC), Photo Mode slides, and companion MP3 audio URLs. Rule 1001 and the local Offscreen/Tab relay then fetch those streams using your own browser session so no third-party watermark-removal server is ever involved.',
        },
        {
          q: 'How do I avoid account rate limits or checkpoints during bulk scans?',
          a: 'Keep the default Safe speed preset (1 concurrent download, 2500ms jittered scroll delay, 1200ms download delay), use "Only new posts" (Skip downloaded) so you do not re-fetch old media, and avoid running multiple simultaneous tabs on the same account. If a platform returns HTTP 429, a Checkpoint, or a TikTok CAPTCHA, the built-in Guard Auto-Pause immediately stops scanning and downloading until you resolve it.',
        },
        {
          q: 'How do I update Social Bulk Downloader to a new release?',
          a: 'Download the latest release ZIP from GitHub Releases, extract its contents into the exact same folder you previously loaded (replacing the old files), then open chrome://extensions/ and click the circular Reload icon on the Social Bulk Downloader card. Your settings, queue, and IndexedDB download history remain intact.',
        },
      ],
    },
    footer: {
      tagline:
        'Open-source Manifest V3 Chrome extension for archiving Facebook, Instagram & TikTok media 100% locally.',
      disclaimerTitle: 'Responsible Use & Independence',
      disclaimerBody:
        'Intended strictly for personal & authorized archival use. Respect platform Terms of Service and creator copyrights. Social Bulk Downloader is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Meta Platforms (Facebook, Instagram) or ByteDance (TikTok).',
      linksTitle: 'Project',
      docsTitle: 'Governance & Docs',
      links: {
        repo: 'GitHub Repository',
        releases: 'Releases (v1.3.2)',
        issues: 'Report an Issue',
        changelog: 'Changelog',
        privacy: 'Privacy Policy',
        security: 'Security Policy',
        license: 'MIT License',
      },
      copyright: '© 2026 Social Bulk Downloader Contributors • Released under the MIT License.',
    },
  },
  vi: {
    nav: {
      features: 'Tính năng',
      install: 'Cài đặt',
      guide: 'Hướng dẫn',
      security: 'Bảo mật',
      faq: 'Hỏi đáp',
      downloadCta: 'Tải v1.3.2',
      langToggleLabel: 'Ngôn ngữ',
    },
    hero: {
      eyebrow: 'Tiện ích Chrome MV3 Mã nguồn mở • v1.3.2',
      titleLine1: 'Lưu trữ',
      titleHighlight: 'Facebook, Instagram & TikTok',
      titleLine2: 'Chất lượng Gốc Tối đa.',
      subtitle:
        'Quét và tải hàng loạt ảnh, album, carousel, story, video/reels DASH HD, TikTok Photo Mode và nhạc nền MP3 — xử lý 100% cục bộ trên trình duyệt, không máy chủ trung gian, không theo dõi và công khai toàn bộ mã nguồn MIT.',
      trustPills: ['100% Cục bộ', 'Chuẩn MV3', 'Không Tracking', 'Giấy phép MIT'],
      primaryCta: 'Tải Tiện ích (.zip)',
      secondaryCta: 'Hướng dẫn Cài đặt',
      githubCta: 'Xem trên GitHub',
      simBadge: 'Mô phỏng Side Panel Tương tác',
      simHint: 'Nhấp chọn tab, nền tảng & thẻ media bên dưới',
    },
    simulator: {
      headerSubtitle: 'Side Panel Cục bộ MV3',
      tabs: {
        scan: 'Quét',
        batch: 'Hàng loạt',
        queue: 'Hàng đợi',
        settings: 'Cài đặt',
      },
      platforms: {
        fb: { label: 'FB', context: 'nasa.archive', pageType: 'Trang Facebook' },
        ig: { label: 'IG', context: '@visual.studio', pageType: 'Hồ sơ Instagram' },
        tt: { label: 'TT', context: '@motion.lab', pageType: 'Kênh TikTok' },
      },
      filters: {
        all: 'Tất cả',
        photo: 'Ảnh',
        video: 'Video',
        reel: 'Reels',
        audio: 'Âm thanh',
      },
      scanBtn: 'Tự động Quét Trang',
      downloadAllBtn: 'Thêm Tất cả vào Hàng đợi',
      cards: {
        fbPhoto: 'Ảnh Spacewalk 4K Gốc',
        fbReel: 'Reels Phóng Tên lửa (DASH HD)',
        fbAlbum: 'Album Lưu trữ Apollo (24)',
        igCarousel: 'Carousel Thiết kế (6 Slides)',
        igReel: 'Reels Studio Timelapse',
        igStory: 'Story Hậu trường',
        ttVideo: 'Video H.264 Không Logo',
        ttSlides: 'Photo Mode (8 Slides)',
        ttAudio: 'Nhạc nền Gốc (.mp3)',
      },
      status: {
        ready: 'Nhấp để Tải',
        queued: 'Đang chờ',
        muxing: 'Đang ghép HD MP4…',
        downloading: 'Đang tải…',
        done: 'Hoàn tất',
      },
      batchSection: {
        title: 'Hàng đợi Đa URL Tuần tự',
        autoDownload: 'Tự động tải mục khớp bộ lọc',
        completed: 'Hoàn tất',
        scanning: 'Đang quét',
        pending: 'Đang chờ',
        startBatch: 'Đang chạy Batch (2/3)',
      },
      queueSection: {
        title: 'Tác vụ Đang chạy & Hoàn tất',
        clearDone: 'Xóa đã xong',
        empty: 'Nhấp vào bất kỳ thẻ media nào ở tab Quét để thử nghiệm hàng đợi & ghép MP4 trực tiếp.',
        pauseQueue: 'Tạm dừng',
        resumeQueue: 'Tiếp tục',
      },
      settingsSection: {
        speedLabel: 'Chế độ Tốc độ',
        safe: 'An toàn',
        balanced: 'Cân bằng',
        custom: 'Tùy chỉnh',
        codecLabel: 'Codec TikTok',
        h264: 'Ưu tiên H.264',
        hevc: 'Bitrate Cao nhất (HEVC)',
        templateLabel: 'Mẫu tên file lưu về',
        skipDownloaded: 'Bỏ qua file đã tải (IndexedDB)',
      },
    },
    features: {
      eyebrow: 'Kiến trúc Nền tảng & Xử lý Cục bộ',
      title: 'Tối ưu cho Mọi Nguồn cấp, Định dạng & Độ phân giải',
      subtitle:
        'Bộ phân tích chạy trực tiếp trong phiên trình duyệt (MAIN world) để lấy link CDN gốc — tuyệt đối không cào ảnh thumbnail mờ.',
      platforms: {
        fb: {
          name: 'Facebook',
          tagline: 'Trang cá nhân, Fanpage, Nhóm, Album & Stories',
          badge: 'Ghép DASH HD',
          items: [
            'Ảnh độ phân giải gốc & toàn bộ Album ảnh (media/set)',
            'Video & Reels tự động ghép luồng DASH video + audio sang .mp4 HD',
            'Stories & nút tải nhanh tích hợp ngay trên trình xem ảnh/video',
            'Tự động cuộn quét các tab Bài viết, Ảnh, Video & Reels',
          ],
        },
        ig: {
          name: 'Instagram',
          tagline: 'Bài đăng, Carousel nhiều slide, Reels & Stories',
          badge: '1-Click Tất cả Slides',
          items: [
            'Ảnh gốc chất lượng cao & video Reels MP4 mượt mà',
            'Bài Carousel nhiều ảnh/video với nút Tải Tất cả Slides chỉ 1 lần nhấp',
            'Hỗ trợ bắt Stories & Story Highlights ngay khi đang xem',
            'Nút tải nhanh gọn nhẹ ngay trên feed và cửa sổ xem bài viết',
          ],
        },
        tt: {
          name: 'TikTok',
          tagline: 'Video, Photo Mode, Nhạc MP3 & Các tab Hồ sơ',
          badge: 'Không Logo + MP3',
          items: [
            'Tải Video với tùy chọn Ưu tiên H.264 hoặc Bitrate Cao nhất (HEVC)',
            'Photo Mode carousel với nút tải hàng loạt Tất cả Slides',
            'Tải nhạc nền .mp3 đi kèm qua nút Âm thanh hoặc bộ lọc Audio',
            'Hỗ trợ đầy đủ các tab Video, Bài đăng lại, Yêu thích & Đã thích',
          ],
        },
      },
      techEyebrow: 'Công nghệ Lõi Trên Trình duyệt',
      techCards: [
        {
          id: 'muxer',
          title: 'Bộ ghép MP4 Pure-JS Offscreen',
          badge: 'Không cần FFmpeg ngoài',
          desc: 'Ghép luồng video và âm thanh DASH tách rời của Facebook & Instagram ngay trong Offscreen Document bằng mp4box và mp4-muxer — không gửi qua server.',
        },
        {
          id: 'dnr',
          title: 'DNR Referer Chống 403 & Relay',
          badge: 'Rule 1001 + Mirror',
          desc: 'Quy tắc declarativeNetRequest 1001 chỉ gắn header Referer/Origin cho CDN TikTok, kết hợp relay qua tab TikTok cùng phiên và danh sách mirror dự phòng.',
        },
        {
          id: 'guard',
          title: 'Guard Tự Động Tạm Dừng',
          badge: '429 / Checkpoint / CAPTCHA',
          desc: 'Tự động dừng quét, tạm hoãn hàng đợi và batch ngay lập tức khi phát hiện giới hạn tốc độ 429, yêu cầu đăng nhập, Checkpoint hoặc TikTok CAPTCHA.',
        },
        {
          id: 'queue',
          title: 'Hàng đợi Bền vững & Tự làm mới Link',
          badge: 'Tự khôi phục + Re-Hydrate',
          desc: 'Lưu trạng thái tác vụ trong chrome.storage.local khi Service Worker nghỉ, đồng thời tự động lấy lại link CDN mới khi gặp lỗi hết hạn 403/410.',
        },
        {
          id: 'sync',
          title: 'Đồng bộ Gia tăng (Incremental Sync)',
          badge: 'Lưu vết IndexedDB',
          desc: 'Ghi nhớ mediaId đã tải theo từng trang trong IndexedDB cục bộ, giúp chế độ "Bỏ qua đã tải" chỉ lấy bài mới ở các lần quét sau.',
        },
      ],
    },
    install: {
      eyebrow: 'Thiết lập trong 2 Phút',
      title: 'Cài đặt Social Bulk Downloader',
      subtitle:
        'Cài đặt tiện ích Manifest V3 trực tiếp trên Chrome, Edge, Brave hoặc Arc. Chọn tải gói ZIP dựng sẵn hoặc tự build từ mã nguồn.',
      tabZip: 'Cách 1: Tải file .zip dựng sẵn',
      tabSource: 'Cách 2: Build từ Mã nguồn',
      recommendedBadge: 'Khuyên dùng cho Người dùng',
      copyBtn: 'Sao chép',
      copiedBtn: 'Đã chép!',
      zipSteps: [
        {
          step: '01',
          title: 'Tải bản phát hành ZIP mới nhất',
          desc: 'Truy cập GitHub Releases và tải tệp Social-Bulk-Downloader-v*.zip (hiện tại là v1.3.2).',
          actionLabel: 'Mở GitHub Releases',
        },
        {
          step: '02',
          title: 'Giải nén vào thư mục cố định',
          desc: 'Giải nén vào thư mục lưu trữ lâu dài (ví dụ Documents/Extensions/Social-Bulk-Downloader). Không xóa thư mục này sau khi cài.',
        },
        {
          step: '03',
          title: 'Mở Chrome Extensions & bật Chế độ nhà phát triển',
          desc: 'Dán chrome://extensions/ vào thanh địa chỉ trình duyệt, sau đó gạt bật Developer mode (Chế độ dành cho nhà phát triển) ở góc trên bên phải.',
          copyValue: 'chrome://extensions/',
        },
        {
          step: '04',
          title: 'Nhấn "Load unpacked" & chọn thư mục đã giải nén',
          desc: 'Chọn thư mục chứa tệp manifest.json, rồi ghim biểu tượng Social Bulk Downloader lên thanh công cụ Chrome.',
        },
      ],
      sourceNote: 'Yêu cầu Node.js 22+ và npm. Tạo bản build chuẩn xác trong thư mục dist/.',
      sourceSteps: [
        {
          step: '01',
          title: 'Clone mã nguồn, cài gói & build',
          desc: 'Chạy các lệnh sau trong Terminal để kiểm tra TypeScript và đóng gói tiện ích vào thư mục dist/.',
          copyValue:
            'git clone https://github.com/lehoangha304/Social-Bulk-Downloader.git\ncd Social-Bulk-Downloader\nnpm ci\nnpm run build',
        },
        {
          step: '02',
          title: 'Mở chrome://extensions/ & bật Developer mode',
          desc: 'Truy cập chrome://extensions/ trên Chrome và bật Chế độ dành cho nhà phát triển.',
          copyValue: 'chrome://extensions/',
        },
        {
          step: '03',
          title: 'Nạp thư mục dist/ vừa build',
          desc: 'Nhấn Load unpacked (Tải tiện ích đã giải nén) và chọn thư mục dist/ vừa được tạo.',
        },
      ],
      callout: {
        badge: 'Lưu ý Quan trọng Trước Khi Tải Hàng Loạt',
        title: 'Tắt "Hỏi vị trí lưu từng tệp trước khi tải xuống"',
        desc: 'Trước khi tải số lượng lớn, hãy mở Cài đặt Tải xuống của Chrome và TẮT tùy chọn này. Nếu không, Chrome sẽ bật hộp thoại Save As cho từng ảnh hoặc video trong danh sách.',
        settingLabel: 'chrome://settings/downloads',
        osNoteTitle: 'Lưu ý thư mục trên macOS & Windows',
        osNoteDesc:
          'File được lưu gọn gàng vào thư mục Downloads mặc định theo mẫu thư mục con bạn đặt (ví dụ Downloads/facebook/nasa/reel/...). Trên macOS, hãy cấp quyền truy cập Downloads cho Chrome nếu hệ thống hỏi.',
      },
    },
    guide: {
      eyebrow: 'Hướng dẫn Sử dụng Toàn diện',
      title: 'Làm chủ Mọi Quy trình Lưu trữ',
      subtitle:
        'Từ nút tải nhanh 1-click ngay trong bài viết đến hàng đợi đa URL tự động và cấu hình thư mục thông minh.',
      tabs: [
        {
          id: 'scan',
          label: 'Quét & Lọc',
          title: 'Tự động Quét Trang & Bộ lọc Chính xác',
          desc: 'Mở Side Panel trên bất kỳ trang cá nhân, fanpage, album hoặc feed nào của Facebook, Instagram, TikTok. Áp dụng bộ lọc trước hoặc sau khi quét.',
          bullets: [
            'Lọc theo loại media: Ảnh, Video, Reels hoặc Âm thanh TikTok (.mp3)',
            'Lọc theo Khoảng ngày, Độ phân giải tối thiểu (≥720p, ≥1080p) và Thời lượng tối thiểu (giây)',
            'Bật "Chỉ lấy bài mới" (Bỏ qua đã tải) dựa trên lịch sử IndexedDB cục bộ',
            'Sắp xếp theo Mới nhất, Cũ nhất hoặc Độ phân giải trước khi đưa vào hàng đợi',
          ],
        },
        {
          id: 'quick',
          label: 'Tải Nhanh 1-Click',
          title: 'Nút Tải Nhanh Gọn Nhẹ Ngay Trong Bài Viết',
          desc: 'Không cần mở Side Panel khi chỉ muốn lưu một bài lẻ. Các nút nổi tách biệt xuất hiện tinh tế ngay trong trình xem ảnh, reels và carousel.',
          bullets: [
            'Bài viết / Reels Facebook & Instagram: Nút Tải HD 1-click ngay góc trình xem',
            'Carousel Instagram & TikTok Photo Mode: Nút "All Slides (N)" tải trọn bộ ảnh cùng lúc',
            'Âm thanh TikTok: Nút "Audio .mp3" tách và lưu trực tiếp nhạc nền đi kèm',
            'Phản hồi trạng thái ngay trên nút: Đang chờ → Đang ghép → Hoàn tất',
          ],
        },
        {
          id: 'batch',
          label: 'Hàng loạt Đa URL',
          title: 'Hàng đợi Quét Đa Liên kết Tuần tự',
          desc: 'Dán danh sách nhiều đường link Fanpage, Album Facebook, Hồ sơ Instagram hoặc kênh TikTok (mỗi dòng 1 URL) để tiện ích tự động quét lần lượt trong tab nền.',
          bullets: [
            'Hỗ trợ trộn lẫn URL Facebook, Instagram và TikTok trong cùng một đợt chạy',
            'Áp dụng chung bộ lọc loại media, độ phân giải, ngày tháng và Bỏ qua đã tải',
            'Chế độ Tự động tải tự đưa mục mới tìm được vào hàng đợi sau mỗi URL',
            'Được bảo vệ bởi Guard Auto-Pause nếu nền tảng yêu cầu xác minh hoặc giới hạn 429',
          ],
        },
        {
          id: 'settings',
          label: 'Mẫu Tên & Tốc độ',
          title: 'Tùy biến Mẫu Tên File, Tốc độ & Codec',
          desc: 'Chủ động sắp xếp cấu trúc thư mục tải về, điều chỉnh tốc độ cuộn tự nhiên an toàn cho tài khoản và chọn codec video TikTok phù hợp.',
          bullets: [
            'Biến mẫu tên file trực quan: {platform}, {page}, {type}, {date}, {id}, {author}, {ext}',
            'Chế độ An toàn, Cân bằng hoặc Tùy chỉnh luồng song song và độ trễ có nhiễu tự nhiên',
            'Chọn Codec TikTok: Ưu tiên H.264 (tương thích mọi thiết bị) hoặc Bitrate Cao nhất (HEVC)',
          ],
        },
      ],
      scanDemo: {
        dateRange: 'Khoảng ngày: 2026-01-01 → 2026-12-16',
        minRes: 'Độ phân giải tối thiểu: ≥ 1080p HD',
        minDur: 'Thời lượng tối thiểu: ≥ 15 giây',
        sortBy: 'Sắp xếp: Mới nhất trước',
        onlyNew: 'Chỉ lấy bài mới (Bỏ qua đã tải)',
        matchedItems: 'Khớp 42 mục • Đã bỏ qua 14 mục lưu trước đó',
      },
      quickDemo: {
        fbPost: 'Facebook Reel / Trình xem',
        igCarousel: 'Instagram Carousel (6 Slides)',
        ttPost: 'TikTok Photo Mode + Nhạc nền',
        btnDownload: 'Tải HD',
        btnAllSlides: 'Tất cả Slides (6)',
        btnAudioMp3: 'Audio .mp3',
      },
      batchDemo: {
        queueLabel: 'Danh sách Batch (3 URL)',
        tip: 'Các tab nền được mở lần lượt từng trang một và tự đóng gọn sau khi thu thập xong.',
        entries: [
          { url: 'https://www.facebook.com/nasa/photos', status: 'Hoàn tất', count: '64 mục' },
          { url: 'https://www.instagram.com/natgeo/', status: 'Đang quét…', count: '28 mục' },
          { url: 'https://www.tiktok.com/@google', status: 'Đang chờ', count: 'Chờ lượt' },
        ],
      },
      settingsDemo: {
        templateTitle: 'Thử nghiệm Mẫu Tên File Trực tiếp',
        templateHint: 'Nhấp chọn biến để chèn hoặc tự sửa mẫu bên dưới:',
        previewLabel: 'Đường dẫn lưu trong thư mục Downloads:',
        resetBtn: 'Khôi phục mặc định',
        presetsTitle: 'Cấu hình Tốc độ',
        presets: [
          {
            name: 'An toàn (Mặc định)',
            concurrency: '1 luồng',
            scroll: '2500ms cuộn',
            download: '1200ms nghỉ',
            note: 'Tối ưu cho tài khoản lớn & hạn chế tối đa lỗi 429',
          },
          {
            name: 'Cân bằng',
            concurrency: '2 luồng',
            scroll: '1600ms cuộn',
            download: '600ms nghỉ',
            note: 'Tăng tốc độ tải nhưng vẫn giữ nhịp cuộn tự nhiên',
          },
          {
            name: 'Tùy chỉnh',
            concurrency: '1–4 luồng',
            scroll: 'Tùy chỉnh ms',
            download: 'Tùy chỉnh ms',
            note: 'Tự kiểm soát số luồng song song và độ trễ chi tiết',
          },
        ],
        codecTitle: 'Tùy chọn Codec Video TikTok',
        codecOptions: [
          {
            name: 'Ưu tiên H.264 (Khuyên dùng)',
            desc: 'Tương thích mượt mà nhất với macOS QuickTime, Windows, Premiere & điện thoại.',
          },
          {
            name: 'Bitrate Cao nhất (HEVC)',
            desc: 'Ưu tiên luồng ByteVC1/H.265 khi có sẵn để đạt hiệu quả nén & độ nét cao nhất.',
          },
        ],
      },
    },
    trust: {
      eyebrow: 'Minh bạch & Quyền riêng tư',
      title: 'Không Máy chủ. Quyền Tối thiểu. Kiểm chứng 100%.',
      subtitle:
        'Mọi quyền trong manifest.json v1.3.2 được giới hạn nghiêm ngặt cho việc trích xuất media cục bộ, ghép DASH MP4 và lưu về máy của bạn.',
      guarantees: [
        {
          pill: 'Kiến trúc',
          title: 'Không Máy chủ Từ xa',
          desc: 'Mọi yêu cầu mạng chỉ đi trực tiếp giữa trình duyệt của bạn và CDN chính thức của Facebook, Instagram, TikTok. Không server trung gian.',
        },
        {
          pill: 'Riêng tư',
          title: 'Không Analytics & Theo dõi',
          desc: 'Không SDK thống kê, không thu thập cookie hay dữ liệu cá nhân. Cài đặt và hàng đợi chỉ lưu cục bộ trong chrome.storage.local và IndexedDB.',
        },
        {
          pill: 'Bảo mật',
          title: 'Mã nguồn mở MIT & Chuẩn CSP',
          desc: 'Không dùng eval(), không tải mã từ xa và tách biệt chặt chẽ MAIN / ISOLATED world để script trang không thể chạm tới chrome.* API.',
        },
      ],
      permTableTitle: 'Kiểm toán Quyền Manifest V3 (v1.3.2)',
      permTableSubtitle:
        'Các quyền không cần thiết (scripting, activeTab) đã được loại bỏ từ v1.3.2 — chỉ giữ lại đúng 6 quyền tối thiểu:',
      permHeaders: {
        permission: 'Quyền (Permission)',
        purpose: 'Mục đích sử dụng',
        scope: 'Phạm vi',
      },
      permissions: [
        {
          name: 'sidePanel',
          purpose: 'Hiển thị giao diện React chính của tiện ích bên trong Side Panel gốc của Chrome và mở khi nhấp biểu tượng.',
          scope: 'Chỉ giao diện',
        },
        {
          name: 'downloads',
          purpose: 'Lưu ảnh, video, âm thanh MP3 và tệp MP4 ghép cục bộ vào thư mục Downloads của Chrome và theo dõi tiến trình.',
          scope: 'Lưu & theo dõi file',
        },
        {
          name: 'storage',
          purpose: 'Lưu tùy chọn ngôn ngữ, tốc độ, bộ lọc, codec và hàng đợi tải có thể phục hồi trong chrome.storage.local.',
          scope: 'Bộ nhớ cục bộ',
        },
        {
          name: 'offscreen',
          purpose: 'Tạo Offscreen Document ẩn chuẩn MV3 để ghép DASH mp4box/mp4-muxer và tạo blob URL cục bộ.',
          scope: 'Worker ghép cục bộ',
        },
        {
          name: 'tabs',
          purpose: 'Đọc URL tab đang mở để đồng bộ ngữ cảnh Side Panel, quản lý tab nền khi chạy Batch Đa URL và relay tải TikTok cùng phiên.',
          scope: 'Ngữ cảnh & Batch',
        },
        {
          name: 'declarativeNetRequest',
          purpose: 'Đăng ký quy tắc tối giản 1001 gắn header Referer/Origin riêng cho các domain CDN TikTok để tránh lỗi chặn 403.',
          scope: 'Chỉ CDN TikTok',
        },
      ],
      hostTableTitle: 'Phạm vi Tên miền Khai báo (Chỉ FB / IG / TikTok)',
      hostGroups: [
        {
          platform: 'Facebook',
          domains: ['*.facebook.com', '*.fbcdn.net', '*.fbsbx.com'],
          purpose: 'Chạy bộ bắt media trên facebook.com và tải ảnh, video, đoạn DASH từ hệ thống CDN của Meta.',
        },
        {
          platform: 'Instagram',
          domains: ['*.instagram.com', '*.cdninstagram.com'],
          purpose: 'Chạy bộ bắt media trên instagram.com và tải bài đăng, carousel, stories, reels từ CDN Instagram.',
        },
        {
          platform: 'TikTok',
          domains: [
            '*.tiktok.com',
            '*.tiktokcdn.com',
            '*.tiktokcdn-us.com',
            '*.tiktokv.com',
            '*.ibytedtos.com',
            '*.byteoversea.com',
            '*.muscdn.com',
          ],
          purpose: 'Chạy bộ bắt media trên tiktok.com và tải video, slide Photo Mode cùng nhạc MP3 từ các CDN toàn cầu của TikTok.',
        },
      ],
      docsTitle: 'Tài liệu Kiểm toán trên GitHub',
      docs: [
        {
          title: 'Chính sách Riêng tư',
          file: 'PRIVACY.md',
          desc: 'Cam kết không thu thập dữ liệu & chi tiết lưu trữ cục bộ.',
          hrefKey: 'privacy',
        },
        {
          title: 'Chính sách Bảo mật',
          file: 'SECURITY.md',
          desc: 'Quy chuẩn CSP, tách biệt MAIN/ISOLATED & báo cáo lỗ hổng.',
          hrefKey: 'security',
        },
        {
          title: 'Giấy phép MIT',
          file: 'LICENSE',
          desc: 'Giấy phép mã nguồn mở tự do kiểm tra & sử dụng minh bạch.',
          hrefKey: 'license',
        },
        {
          title: 'Nhật ký Thay đổi',
          file: 'CHANGELOG.md',
          desc: 'Lịch sử phiên bản đầy đủ bao gồm các nâng cấp ở bản v1.3.2.',
          hrefKey: 'changelog',
        },
      ],
    },
    faq: {
      eyebrow: 'Câu hỏi Thường gặp',
      title: 'Giải đáp Thắc mắc Nhanh',
      subtitle: 'Những điều cần biết về cài đặt Chrome, hiệu năng ghép MP4 cục bộ và bảo vệ tài khoản.',
      items: [
        {
          q: 'Tại sao cần tắt "Hỏi vị trí lưu từng tệp trước khi tải xuống" trong Chrome?',
          a: 'Khi tùy chọn này bật, Chrome sẽ mở hộp thoại Save As cho từng tệp riêng lẻ. Nếu bạn tải hàng loạt 50+ ảnh hoặc slide carousel, trình duyệt sẽ làm gián đoạn bạn 50 lần. Tắt mục này tại chrome://settings/downloads giúp tiện ích lưu thẳng file vào đúng thư mục con trong Downloads một cách mượt mà.',
        },
        {
          q: 'Ghép video DASH MP4 cục bộ có làm chậm máy hay cần cài FFmpeg không?',
          a: 'Hoàn toàn không cần cài FFmpeg ngoài và không thực hiện encode lại khung hình. Tiện ích sử dụng thư viện JavaScript thuần (mp4box và mp4-muxer) trong Offscreen Document ẩn của Chrome để đóng gói lại luồng video và âm thanh HD có sẵn thành tệp .mp4 — thường hoàn tất dưới 1 giây với mức CPU rất nhẹ.',
        },
        {
          q: 'Tải TikTok không logo hoạt động cục bộ ra sao mà không cần máy chủ?',
          a: 'Khi bạn duyệt TikTok, interceptor ở MAIN world quan sát dữ liệu JSON chính thức mà trình duyệt đã nhận trong phiên của bạn để trích xuất link phát CDN trực tiếp (H.264 / HEVC), slide Photo Mode và link nhạc MP3. Quy tắc DNR 1001 cùng Offscreen/Tab relay sẽ tải trực tiếp bằng phiên trình duyệt của bạn, không qua bất kỳ bên thứ ba nào.',
        },
        {
          q: 'Làm sao hạn chế bị giới hạn tốc độ hoặc Checkpoint tài khoản khi quét lớn?',
          a: 'Hãy giữ chế độ Tốc độ An toàn mặc định (1 luồng song song, trễ cuộn 2500ms có nhiễu tự nhiên, trễ tải 1200ms), bật "Chỉ lấy bài mới" để tránh tải lại nội dung cũ và không chạy quét nhiều tab cùng lúc trên một tài khoản. Nếu gặp HTTP 429, Checkpoint hoặc TikTok CAPTCHA, Guard Auto-Pause sẽ tự động dừng toàn bộ tác vụ ngay lập tức.',
        },
        {
          q: 'Cách cập nhật Social Bulk Downloader lên phiên bản mới?',
          a: 'Tải tệp ZIP mới nhất từ GitHub Releases, giải nén ghi đè vào đúng thư mục bạn đã cài ban đầu, sau đó mở chrome://extensions/ và nhấn nút Tải lại (biểu tượng mũi tên tròn) trên thẻ Social Bulk Downloader. Mọi cài đặt, hàng đợi và lịch sử IndexedDB của bạn đều được giữ nguyên.',
        },
      ],
    },
    footer: {
      tagline:
        'Tiện ích Chrome Manifest V3 mã nguồn mở giúp lưu trữ media từ Facebook, Instagram & TikTok 100% cục bộ.',
      disclaimerTitle: 'Sử dụng Có trách nhiệm & Độc lập',
      disclaimerBody:
        'Chỉ sử dụng cho mục đích lưu trữ cá nhân hoặc nội dung được ủy quyền. Vui lòng tôn trọng Điều khoản Dịch vụ của nền tảng và bản quyền tác giả. Dự án mã nguồn mở độc lập, không liên kết hay được bảo trợ bởi Meta Platforms (Facebook, Instagram) hoặc ByteDance (TikTok).',
      linksTitle: 'Dự án',
      docsTitle: 'Tài liệu & Pháp lý',
      links: {
        repo: 'Mã nguồn GitHub',
        releases: 'Phát hành (v1.3.2)',
        issues: 'Báo lỗi / Đóng góp',
        changelog: 'Changelog',
        privacy: 'Chính sách Riêng tư',
        security: 'Chính sách Bảo mật',
        license: 'Giấy phép MIT',
      },
      copyright: '© 2026 Social Bulk Downloader Contributors • Phát hành theo giấy phép MIT.',
    },
  },
};
