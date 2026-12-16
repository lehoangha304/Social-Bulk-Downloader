export type Platform = 'facebook' | 'instagram' | 'tiktok';

export type MediaType = 'photo' | 'video' | 'reel' | 'audio';

export type FacebookTabType =
  | 'photos'
  | 'albums'
  | 'videos'
  | 'reels'
  | 'stories'
  | 'posts'
  | 'tagged'
  | 'reposts'
  | 'favorites'
  | 'liked'
  | 'profile'
  | 'page'
  | 'group'
  | 'unknown';

export type MediaSource = 'network' | 'dom' | 'hybrid';

export interface MediaItem {
  /** Canonical media ID (fbid, video_id, reel_id, IG pk/code_slide, or deterministic hash). */
  id: string;
  platform?: Platform;
  type: MediaType;
  pageKey: string;
  pageName?: string;
  /** Primary playable or viewable URL (full-res image or progressive MP4). */
  url: string;
  /** Mirror CDN fallback URLs (e.g. TikTok UrlList[1..n]). */
  fallbackUrls?: string[];
  thumbnailUrl?: string;
  /** Highest quality progressive video or original photo URL. */
  hdUrl?: string;
  /** Standard-definition progressive fallback URL for videos. */
  sdUrl?: string;
  /** Higher-bitrate HEVC video stream URL (e.g. TikTok ByteVC1/H.265). */
  hevcUrl?: string;
  /** DASH video-only stream URL used for offscreen MP4 muxing. */
  dashVideoUrl?: string;
  /** DASH audio-only stream URL used for offscreen MP4 muxing. */
  dashAudioUrl?: string;
  /** True when the best HD stream requires muxing separate DASH video & audio tracks. */
  needsMux?: boolean;
  width?: number;
  height?: number;
  durationSec?: number;
  /** Original post/media creation timestamp in epoch ms, if available. */
  createdAt?: number;
  /** Epoch ms when the extension discovered this item. */
  discoveredAt: number;
  permalink?: string;
  shortcode?: string;
  slideIndex?: number;
  albumName?: string;
  isStory?: boolean;
  caption?: string;
  authorName?: string;
  musicTitle?: string;
  musicAuthor?: string;
  source: MediaSource;
  alreadyDownloaded?: boolean;
}

export interface PageContext {
  tabId?: number;
  platform?: Platform;
  url: string;
  pageKey: string;
  pageName: string;
  tabType: FacebookTabType;
  isFacebook: boolean;
  isInstagram?: boolean;
  isTikTok?: boolean;
  isSupported?: boolean;
  updatedAt: number;
}

export interface ScanFilter {
  mediaTypes: MediaType[];
  skipDownloaded: boolean;
  minWidth?: number;
  minHeight?: number;
  minDurationSec?: number;
  dateFrom?: string;
  dateTo?: string;
  maxItems?: number;
}

export type ScanState =
  | 'idle'
  | 'scanning'
  | 'paused'
  | 'completed'
  | 'stopped'
  | 'error';

export interface ScanStatus {
  state: ScanState;
  tabId?: number;
  pageKey?: string;
  discoveredCount: number;
  newCount: number;
  scrollCount: number;
  stagnantScrolls: number;
  startedAt?: number;
  updatedAt: number;
  error?: string;
}

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'muxing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'skipped';

export interface DownloadTask {
  id: string;
  mediaId: string;
  pageKey: string;
  mediaType: MediaType;
  item: MediaItem;
  filename: string;
  status: DownloadStatus;
  /** Percentage from 0 to 100. */
  progress: number;
  bytesLoaded?: number;
  bytesTotal?: number;
  chromeDownloadId?: number;
  error?: string;
  retryCount: number;
  addedAt: number;
  startedAt?: number;
  completedAt?: number;
}

export type SpeedPreset = 'safe' | 'balanced' | 'custom';

export type VideoQualityMode = 'auto_hd_mux' | 'progressive_only';

export type TikTokCodecPreference = 'h264_first' | 'highest_bitrate';

export type LanguageCode = 'vi' | 'en';

export interface ExtensionSettings {
  language: LanguageCode;
  filenameTemplate: string;
  speedPreset: SpeedPreset;
  concurrency: number;
  scrollDelayMs: number;
  downloadDelayMs: number;
  videoQualityMode: VideoQualityMode;
  tiktokCodecPreference?: TikTokCodecPreference;
  skipDownloaded: boolean;
  maxAutoScrolls: number;
  includeSubfolderByType: boolean;
}

export interface DownloadedRecord {
  /** Composite primary key: `${pageKey}::${mediaId}`. */
  id: string;
  pageKey: string;
  pageName?: string;
  mediaId: string;
  mediaType: MediaType;
  filename: string;
  permalink?: string;
  downloadedAt: number;
}

export interface PageHistorySummary {
  pageKey: string;
  pageName: string;
  totalCount: number;
  photoCount: number;
  videoCount: number;
  reelCount: number;
  audioCount?: number;
  lastDownloadedAt: number;
}

export type GuardReason = 'rate_limit_429' | 'checkpoint' | 'login_wall' | 'captcha';

export interface GuardAlert {
  id: string;
  reason: GuardReason;
  platform: Platform;
  url: string;
  statusCode?: number;
  tabId?: number;
  triggeredAt: number;
  autoPaused?: boolean;
}

export type BatchUrlStatus =
  | 'pending'
  | 'scanning'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface BatchUrlEntry {
  id: string;
  url: string;
  platform?: Platform;
  pageKey?: string;
  pageName?: string;
  status: BatchUrlStatus;
  tabId?: number;
  discoveredCount: number;
  enqueuedCount?: number;
  error?: string;
  startedAt?: number;
  completedAt?: number;
}

export type BatchJobStatus =
  | 'idle'
  | 'running'
  | 'paused'
  | 'completed'
  | 'stopped';

export interface BatchJobState {
  status: BatchJobStatus;
  entries: BatchUrlEntry[];
  currentIndex: number;
  autoDownload: boolean;
  filter?: ScanFilter;
  startedAt?: number;
  updatedAt: number;
  completedAt?: number;
}

export const WINDOW_BRIDGE_CHANNEL = 'FB_BULK_DOWNLOADER_BRIDGE' as const;

export type WindowBridgeMessage =
  | {
      channel: typeof WINDOW_BRIDGE_CHANNEL;
      type: 'INTERCEPTOR_READY';
      version: string;
    }
  | {
      channel: typeof WINDOW_BRIDGE_CHANNEL;
      type: 'MEDIA_CAPTURED';
      items: MediaItem[];
      pageUrl: string;
    }
  | {
      channel: typeof WINDOW_BRIDGE_CHANNEL;
      type: 'CONTEXT_UPDATED';
      url: string;
      title?: string;
    }
  | {
      channel: typeof WINDOW_BRIDGE_CHANNEL;
      type: 'REQUEST_REFRESH_CAPTURE';
    }
  | {
      channel: typeof WINDOW_BRIDGE_CHANNEL;
      type: 'GUARD_TRIGGERED';
      reason: GuardReason;
      platform: Platform;
      statusCode?: number;
      url: string;
    };

export interface ExtensionStateSnapshot {
  pageContext: PageContext | null;
  items: MediaItem[];
  scanStatus: ScanStatus;
  queue: DownloadTask[];
  queuePaused: boolean;
  settings: ExtensionSettings;
  downloadedIds: string[];
  guardAlert: GuardAlert | null;
  batchJob: BatchJobState;
}

export type RuntimeMessage =
  // SidePanel / Content -> Background
  | { type: 'GET_STATE'; tabId?: number }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<ExtensionSettings> }
  | { type: 'START_SCAN'; tabId: number; filter: ScanFilter }
  | { type: 'PAUSE_SCAN'; tabId: number }
  | { type: 'RESUME_SCAN'; tabId: number }
  | { type: 'STOP_SCAN'; tabId: number }
  | { type: 'CLEAR_DISCOVERED'; tabId?: number; pageKey?: string }
  | { type: 'ENQUEUE_DOWNLOADS'; items: MediaItem[]; pageContext?: PageContext }
  | { type: 'DOWNLOAD_SINGLE'; item: MediaItem; pageContext?: PageContext }
  | { type: 'PAUSE_QUEUE' }
  | { type: 'RESUME_QUEUE' }
  | { type: 'CANCEL_DOWNLOAD'; taskId: string }
  | { type: 'CLEAR_COMPLETED_DOWNLOADS' }
  | { type: 'RETRY_FAILED_DOWNLOADS' }
  | { type: 'GET_HISTORY_SUMMARIES' }
  | { type: 'GET_DOWNLOADED_IDS'; pageKey: string }
  | { type: 'CLEAR_HISTORY'; pageKey?: string }
  | { type: 'OPEN_SIDEPANEL' }
  | { type: 'DISMISS_GUARD_ALERT' }
  | { type: 'START_BATCH_URLS'; urls: string[]; filter: ScanFilter; autoDownload?: boolean }
  | { type: 'PAUSE_BATCH_URLS' }
  | { type: 'RESUME_BATCH_URLS' }
  | { type: 'STOP_BATCH_URLS' }
  | { type: 'CLEAR_BATCH_URLS' }
  // Content -> Background
  | { type: 'MEDIA_DISCOVERED'; items: MediaItem[]; pageContext: PageContext }
  | { type: 'PAGE_CONTEXT_CHANGED'; pageContext: PageContext }
  | { type: 'SCAN_STATUS_UPDATE'; status: ScanStatus }
  | {
      type: 'GUARD_TRIGGERED';
      reason: GuardReason;
      platform: Platform;
      statusCode?: number;
      url: string;
      tabId?: number;
    }
  // Background -> Content
  | { type: 'CMD_START_SCAN'; filter: ScanFilter; settings: ExtensionSettings }
  | { type: 'CMD_PAUSE_SCAN' }
  | { type: 'CMD_RESUME_SCAN' }
  | { type: 'CMD_STOP_SCAN' }
  | { type: 'CMD_GET_PAGE_CONTEXT' }
  | { type: 'CMD_SYNC_DOWNLOADED_IDS'; pageKey: string; downloadedIds: string[] }
  | {
      type: 'CMD_FETCH_MEDIA_RELAY';
      requestId: string;
      url: string;
      fallbackUrls?: string[];
      mediaId: string;
      expectedType: MediaType;
    }
  // Background <-> Offscreen
  | {
      type: 'OFFSCREEN_FETCH_MEDIA';
      requestId: string;
      url: string;
      fallbackUrls?: string[];
      mediaId: string;
      expectedType: MediaType;
    }
  | {
      type: 'OFFSCREEN_FETCH_PROGRESS';
      requestId: string;
      mediaId: string;
      progress: number;
      bytesLoaded: number;
      bytesTotal?: number;
    }
  | {
      type: 'OFFSCREEN_FETCH_RESULT';
      requestId: string;
      success: boolean;
      objectUrl?: string;
      blobSize?: number;
      mimeType?: string;
      statusCode?: number;
      error?: string;
    }
  | { type: 'OFFSCREEN_RELAY_CHUNK'; requestId: string; chunkBase64: string }
  | { type: 'OFFSCREEN_RELAY_COMPLETE'; requestId: string; mimeType: string; totalBytes: number }
  | {
      type: 'OFFSCREEN_MUX_VIDEO';
      requestId: string;
      videoUrl: string;
      audioUrl: string;
      mediaId: string;
    }
  | {
      type: 'OFFSCREEN_MUX_PROGRESS';
      requestId: string;
      mediaId: string;
      progress: number;
      stage: 'fetching' | 'demuxing' | 'muxing';
    }
  | {
      type: 'OFFSCREEN_MUX_RESULT';
      requestId: string;
      success: boolean;
      objectUrl?: string;
      blobSize?: number;
      mimeType?: string;
      error?: string;
    }
  | { type: 'OFFSCREEN_REVOKE_URL'; objectUrl: string }
  // Background -> SidePanel broadcasts
  | { type: 'STATE_SYNC'; state: ExtensionStateSnapshot }
  | { type: 'ITEMS_UPDATED'; pageKey: string; items: MediaItem[] }
  | { type: 'SCAN_STATUS_EVENT'; status: ScanStatus }
  | { type: 'QUEUE_UPDATED'; tasks: DownloadTask[]; queuePaused: boolean }
  | { type: 'HISTORY_UPDATED'; summaries: PageHistorySummary[] }
  | { type: 'GUARD_ALERT_UPDATED'; guardAlert: GuardAlert | null }
  | { type: 'BATCH_JOB_UPDATED'; batchJob: BatchJobState };

export interface RuntimeResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}
