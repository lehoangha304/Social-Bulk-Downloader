import type { LanguageCode } from './types';

export interface TranslationDictionary {
  // App & Navigation
  appTitle: string;
  appSubtitle: string;
  navMedia: string;
  navQueue: string;
  navHistory: string;
  navSettings: string;

  // Page context & empty states
  notOnFacebookTitle: string;
  notOnFacebookDesc: string;
  openFacebookHint: string;
  currentPageLabel: string;
  tabTypePhotos: string;
  tabTypeAlbums: string;
  tabTypeVideos: string;
  tabTypeReels: string;
  tabTypeStories: string;
  tabTypePosts: string;
  tabTypeTagged: string;
  tabTypeReposts: string;
  tabTypeFavorites: string;
  tabTypeLiked: string;
  tabTypeProfile: string;
  tabTypePage: string;
  tabTypeGroup: string;
  tabTypeUnknown: string;

  // Scan controls & filters
  startScan: string;
  pauseScan: string;
  resumeScan: string;
  stopScan: string;
  clearItems: string;
  scanStatusIdle: string;
  scanStatusScanning: string;
  scanStatusPaused: string;
  scanStatusCompleted: string;
  scanStatusStopped: string;
  scanStatusError: string;
  discoveredCount: string;
  newItemsCount: string;
  scrollsCount: string;
  filterAll: string;
  filterPhotos: string;
  filterVideos: string;
  filterReels: string;
  filterAudio: string;
  hideDownloaded: string;
  searchPlaceholder: string;
  minDurationLabel: string;

  // Selection & batch actions
  selectAll: string;
  deselectAll: string;
  selectedCount: string;
  downloadSelected: string;
  downloadAllNew: string;
  noMediaYetTitle: string;
  noMediaYetDesc: string;
  alreadyDownloadedBadge: string;
  hdMuxBadge: string;
  sdBadge: string;

  // Inline content-script buttons
  inlineDownload: string;
  inlineDownloading: string;
  inlineMuxing: string;
  inlineDownloaded: string;
  inlineQueued: string;
  inlineFailed: string;
  inlineOpenPanel: string;
  inlineDownloadAllSlides: string;
  inlineDownloadAudio: string;

  // Download Queue
  queueEmptyTitle: string;
  queueEmptyDesc: string;
  pauseQueue: string;
  resumeQueue: string;
  retryFailed: string;
  clearCompleted: string;
  statusQueued: string;
  statusDownloading: string;
  statusMuxing: string;
  statusCompleted: string;
  statusFailed: string;
  statusCancelled: string;
  statusSkipped: string;
  cancelTask: string;
  queueSummary: string;

  // History
  historyTitle: string;
  historyEmptyTitle: string;
  historyEmptyDesc: string;
  clearPageHistory: string;
  clearAllHistory: string;
  confirmClearAllHistory: string;
  lastDownloaded: string;
  itemsCountLabel: string;

  // Settings
  settingsTitle: string;
  languageLabel: string;
  languageVi: string;
  languageEn: string;
  speedPresetLabel: string;
  speedSafe: string;
  speedSafeDesc: string;
  speedBalanced: string;
  speedBalancedDesc: string;
  speedCustom: string;
  speedCustomDesc: string;
  concurrencyLabel: string;
  scrollDelayLabel: string;
  downloadDelayLabel: string;
  maxAutoScrollsLabel: string;
  maxAutoScrollsHint: string;
  videoQualityLabel: string;
  videoQualityAutoMux: string;
  videoQualityAutoMuxDesc: string;
  videoQualityProgressive: string;
  videoQualityProgressiveDesc: string;
  tiktokCodecLabel: string;
  tiktokCodecH264: string;
  tiktokCodecH264Desc: string;
  tiktokCodecHighest: string;
  tiktokCodecHighestDesc: string;
  filenameTemplateLabel: string;
  filenameTemplateHint: string;
  skipDownloadedSettingLabel: string;
  skipDownloadedSettingDesc: string;
  resetDefaults: string;
  settingsSaved: string;

  // Errors & notifications
  errorNoActiveTab: string;
  errorScanFailed: string;
  errorDownloadFailed: string;
  errorMuxFailed: string;

  // Guard alert banner
  guardBannerTitle: string;
  guardReasonRateLimit: string;
  guardReasonCheckpoint: string;
  guardReasonLoginWall: string;
  guardCaptcha: string;
  guardCooldownHint: string;
  guardDismiss: string;

  // Multi-URL Batch scanning
  batchTitle: string;
  batchDesc: string;
  batchInputPlaceholder: string;
  batchAutoDownloadLabel: string;
  batchValidUrlsCount: string;
  batchStart: string;
  batchPause: string;
  batchResume: string;
  batchStop: string;
  batchClear: string;
  batchStatusIdle: string;
  batchStatusRunning: string;
  batchStatusPaused: string;
  batchStatusCompleted: string;
  batchStatusStopped: string;
  batchUrlPending: string;
  batchUrlScanning: string;
  batchUrlCompleted: string;
  batchUrlFailed: string;
  batchUrlCancelled: string;
  batchEmptyUrlsError: string;
}

const en: TranslationDictionary = {
  appTitle: 'Social Bulk Downloader',
  appSubtitle: 'FB, IG & TikTok Media Saver',
  navMedia: 'Media',
  navQueue: 'Queue',
  navHistory: 'History',
  navSettings: 'Settings',

  notOnFacebookTitle: 'Open Facebook, Instagram, or TikTok',
  notOnFacebookDesc:
    'Navigate to any Facebook, Instagram, or TikTok profile, page, posts, photos, videos, or reels tab to scan and bulk download media.',
  openFacebookHint: 'Waiting for an active facebook.com, instagram.com, or tiktok.com tab...',
  currentPageLabel: 'Current page',
  tabTypePhotos: 'Photos',
  tabTypeAlbums: 'Albums',
  tabTypeVideos: 'Videos',
  tabTypeReels: 'Reels',
  tabTypeStories: 'Stories',
  tabTypePosts: 'Posts',
  tabTypeTagged: 'Tagged',
  tabTypeReposts: 'Reposts',
  tabTypeFavorites: 'Favorites',
  tabTypeLiked: 'Liked',
  tabTypeProfile: 'Profile',
  tabTypePage: 'Page',
  tabTypeGroup: 'Group',
  tabTypeUnknown: 'Feed',

  startScan: 'Auto-Scan & Scroll',
  pauseScan: 'Pause',
  resumeScan: 'Resume',
  stopScan: 'Stop',
  clearItems: 'Clear',
  scanStatusIdle: 'Ready',
  scanStatusScanning: 'Scanning...',
  scanStatusPaused: 'Paused',
  scanStatusCompleted: 'Scan complete',
  scanStatusStopped: 'Stopped',
  scanStatusError: 'Scan error',
  discoveredCount: '{count} found',
  newItemsCount: '{count} new',
  scrollsCount: '{count} scrolls',
  filterAll: 'All',
  filterPhotos: 'Photos',
  filterVideos: 'Videos',
  filterReels: 'Reels',
  filterAudio: 'Audio',
  hideDownloaded: 'Hide downloaded',
  searchPlaceholder: 'Filter by ID or caption...',
  minDurationLabel: 'Min video duration (sec)',

  selectAll: 'Select all',
  deselectAll: 'Deselect',
  selectedCount: '{count} selected',
  downloadSelected: 'Download ({count})',
  downloadAllNew: 'Download All New ({count})',
  noMediaYetTitle: 'No media captured yet',
  noMediaYetDesc:
    'Scroll manually or click "Auto-Scan & Scroll" to capture high-resolution photos, videos, and reels.',
  alreadyDownloadedBadge: 'Saved',
  hdMuxBadge: 'HD Mux',
  sdBadge: 'SD',

  inlineDownload: 'Download',
  inlineDownloading: 'Saving...',
  inlineMuxing: 'Muxing HD...',
  inlineDownloaded: 'Saved',
  inlineQueued: 'Queued',
  inlineFailed: 'Retry',
  inlineOpenPanel: 'Bulk Panel',
  inlineDownloadAllSlides: 'All ({count})',
  inlineDownloadAudio: 'Audio',

  queueEmptyTitle: 'Download queue is empty',
  queueEmptyDesc:
    'Select photos, videos, or audio in the Media tab or use inline buttons on Facebook / Instagram / TikTok.',
  pauseQueue: 'Pause Queue',
  resumeQueue: 'Resume Queue',
  retryFailed: 'Retry Failed',
  clearCompleted: 'Clear Done',
  statusQueued: 'Queued',
  statusDownloading: 'Downloading',
  statusMuxing: 'Muxing HD',
  statusCompleted: 'Completed',
  statusFailed: 'Failed',
  statusCancelled: 'Cancelled',
  statusSkipped: 'Skipped',
  cancelTask: 'Cancel',
  queueSummary: '{active} active · {queued} queued · {completed} done',

  historyTitle: 'Download History',
  historyEmptyTitle: 'No download history',
  historyEmptyDesc:
    'Downloaded media IDs are tracked per page so you never re-download duplicates.',
  clearPageHistory: 'Clear Page',
  clearAllHistory: 'Clear All',
  confirmClearAllHistory: 'Clear download history for all pages?',
  lastDownloaded: 'Last saved',
  itemsCountLabel: '{count} items',

  settingsTitle: 'Preferences',
  languageLabel: 'Language',
  languageVi: 'Tiếng Việt',
  languageEn: 'English',
  speedPresetLabel: 'Speed & Rate-Limit Preset',
  speedSafe: 'Safe',
  speedSafeDesc: '1 concurrent · 2.5s scroll · 1.2s delay (lowest risk)',
  speedBalanced: 'Balanced',
  speedBalancedDesc: '2 concurrent · 1.6s scroll · 600ms delay',
  speedCustom: 'Custom',
  speedCustomDesc: 'Configure concurrency and delays manually',
  concurrencyLabel: 'Concurrent downloads',
  scrollDelayLabel: 'Auto-scroll delay (ms)',
  downloadDelayLabel: 'Delay between downloads (ms)',
  maxAutoScrollsLabel: 'Max auto-scrolls (0 = unlimited)',
  maxAutoScrollsHint: 'Stops automatically when no new media appears.',
  videoQualityLabel: 'Video Quality Mode',
  videoQualityAutoMux: 'Auto HD Mux (MP4)',
  videoQualityAutoMuxDesc:
    'Merges separate HD DASH video + audio streams into a single MP4 when needed.',
  videoQualityProgressive: 'Progressive Only',
  videoQualityProgressiveDesc:
    'Downloads direct progressive MP4 streams only (faster, may be SD on some reels/videos).',
  tiktokCodecLabel: 'TikTok Video Codec',
  tiktokCodecH264: 'H.264 First (Compatible)',
  tiktokCodecH264Desc:
    'Prefers widely compatible H.264 (AVC) MP4 streams for playback on all devices.',
  tiktokCodecHighest: 'Highest Bitrate (HEVC / ByteVC1)',
  tiktokCodecHighestDesc:
    'Prefers higher-bitrate HEVC streams when available (best quality, may require modern players).',
  filenameTemplateLabel: 'Filename Template',
  filenameTemplateHint: 'Tokens: {page}, {type}, {date}, {id}, {author}',
  skipDownloadedSettingLabel: 'Skip previously downloaded items',
  skipDownloadedSettingDesc: 'Avoid re-downloading media already recorded in page history.',
  resetDefaults: 'Reset Defaults',
  settingsSaved: 'Saved',

  errorNoActiveTab: 'No active Facebook, Instagram, or TikTok tab found.',
  errorScanFailed: 'Could not communicate with the page tab. Try reloading the page.',
  errorDownloadFailed: 'Download failed',
  errorMuxFailed: 'HD video muxing failed',

  guardBannerTitle: 'Protection Guard Triggered',
  guardReasonRateLimit:
    'Rate limit detected (HTTP 429). Scanning and downloads were paused to protect your account.',
  guardReasonCheckpoint:
    'Security checkpoint detected. Please verify your account in the browser before resuming.',
  guardReasonLoginWall:
    'Session expired or login required. Please sign in again and retry.',
  guardCaptcha:
    'CAPTCHA verification detected. Please solve the challenge in the browser before resuming.',
  guardCooldownHint: 'Wait a few minutes before resuming or switch to the Safe speed preset.',
  guardDismiss: 'Dismiss',

  batchTitle: 'Batch URLs',
  batchDesc:
    'Paste multiple Facebook, Instagram, or TikTok URLs (one per line) to scan and download sequentially.',
  batchInputPlaceholder:
    'https://www.facebook.com/page/photos\nhttps://www.instagram.com/username/\nhttps://www.tiktok.com/@username',
  batchAutoDownloadLabel: 'Auto-enqueue discovered media for download',
  batchValidUrlsCount: '{count} valid URLs',
  batchStart: 'Start Batch',
  batchPause: 'Pause Batch',
  batchResume: 'Resume Batch',
  batchStop: 'Stop Batch',
  batchClear: 'Clear Batch',
  batchStatusIdle: 'Idle',
  batchStatusRunning: 'Running ({current}/{total})',
  batchStatusPaused: 'Paused',
  batchStatusCompleted: 'Batch completed',
  batchStatusStopped: 'Batch stopped',
  batchUrlPending: 'Pending',
  batchUrlScanning: 'Scanning',
  batchUrlCompleted: 'Done ({count})',
  batchUrlFailed: 'Failed',
  batchUrlCancelled: 'Cancelled',
  batchEmptyUrlsError: 'Enter at least one valid Facebook, Instagram, or TikTok URL.',
};

const vi: TranslationDictionary = {
  appTitle: 'Social Bulk Downloader',
  appSubtitle: 'Tải hàng loạt Ảnh, Video, Reels & Nhạc FB / IG / TikTok',
  navMedia: 'Media',
  navQueue: 'Hàng đợi',
  navHistory: 'Lịch sử',
  navSettings: 'Cài đặt',

  notOnFacebookTitle: 'Hãy mở Facebook, Instagram hoặc TikTok',
  notOnFacebookDesc:
    'Truy cập trang cá nhân, Fanpage, Nhóm, tab Ảnh, Video, Reels trên Facebook, Instagram hoặc TikTok để quét và tải hàng loạt.',
  openFacebookHint: 'Đang chờ tab facebook.com, instagram.com hoặc tiktok.com hoạt động...',
  currentPageLabel: 'Trang hiện tại',
  tabTypePhotos: 'Ảnh',
  tabTypeAlbums: 'Album',
  tabTypeVideos: 'Video',
  tabTypeReels: 'Reels',
  tabTypeStories: 'Stories',
  tabTypePosts: 'Bài viết',
  tabTypeTagged: 'Gắn thẻ',
  tabTypeReposts: 'Đăng lại',
  tabTypeFavorites: 'Yêu thích',
  tabTypeLiked: 'Đã thích',
  tabTypeProfile: 'Trang cá nhân',
  tabTypePage: 'Fanpage',
  tabTypeGroup: 'Nhóm',
  tabTypeUnknown: 'Bảng tin',

  startScan: 'Tự động quét & cuộn',
  pauseScan: 'Tạm dừng',
  resumeScan: 'Tiếp tục',
  stopScan: 'Dừng',
  clearItems: 'Xóa danh sách',
  scanStatusIdle: 'Sẵn sàng',
  scanStatusScanning: 'Đang quét...',
  scanStatusPaused: 'Đã tạm dừng',
  scanStatusCompleted: 'Quét xong',
  scanStatusStopped: 'Đã dừng',
  scanStatusError: 'Lỗi quét',
  discoveredCount: 'Tìm thấy {count}',
  newItemsCount: '{count} mới',
  scrollsCount: '{count} lần cuộn',
  filterAll: 'Tất cả',
  filterPhotos: 'Ảnh',
  filterVideos: 'Video',
  filterReels: 'Reels',
  filterAudio: 'Âm thanh',
  hideDownloaded: 'Ẩn đã tải',
  searchPlaceholder: 'Lọc theo ID hoặc mô tả...',
  minDurationLabel: 'Thời lượng video tối thiểu (giây)',

  selectAll: 'Chọn tất cả',
  deselectAll: 'Bỏ chọn',
  selectedCount: 'Đã chọn {count}',
  downloadSelected: 'Tải đã chọn ({count})',
  downloadAllNew: 'Tải tất cả mục mới ({count})',
  noMediaYetTitle: 'Chưa thu thập được media nào',
  noMediaYetDesc:
    'Cuộn trang thủ công hoặc bấm "Tự động quét & cuộn" để lấy ảnh gốc, video và reels độ phân giải cao.',
  alreadyDownloadedBadge: 'Đã tải',
  hdMuxBadge: 'HD Mux',
  sdBadge: 'SD',

  inlineDownload: 'Tải về',
  inlineDownloading: 'Đang tải...',
  inlineMuxing: 'Đang ghép HD...',
  inlineDownloaded: 'Đã tải',
  inlineQueued: 'Đang chờ',
  inlineFailed: 'Thử lại',
  inlineOpenPanel: 'Mở bảng tải',
  inlineDownloadAllSlides: 'Cả bài ({count})',
  inlineDownloadAudio: 'Âm thanh',

  queueEmptyTitle: 'Hàng đợi tải trống',
  queueEmptyDesc:
    'Chọn ảnh, video hoặc âm thanh ở tab Media, hoặc bấm nút tải trực tiếp trên Facebook / Instagram / TikTok.',
  pauseQueue: 'Tạm dừng tải',
  resumeQueue: 'Tiếp tục tải',
  retryFailed: 'Thử lại lỗi',
  clearCompleted: 'Dọn mục xong',
  statusQueued: 'Đang chờ',
  statusDownloading: 'Đang tải',
  statusMuxing: 'Đang ghép HD',
  statusCompleted: 'Hoàn tất',
  statusFailed: 'Thất bại',
  statusCancelled: 'Đã hủy',
  statusSkipped: 'Bỏ qua',
  cancelTask: 'Hủy',
  queueSummary: '{active} đang chạy · {queued} chờ · {completed} xong',

  historyTitle: 'Lịch sử tải về',
  historyEmptyTitle: 'Chưa có lịch sử tải',
  historyEmptyDesc:
    'ID các file đã tải được lưu theo từng trang để tránh tải trùng lặp về sau.',
  clearPageHistory: 'Xóa trang này',
  clearAllHistory: 'Xóa tất cả',
  confirmClearAllHistory: 'Xóa toàn bộ lịch sử tải của tất cả các trang?',
  lastDownloaded: 'Tải gần nhất',
  itemsCountLabel: '{count} mục',

  settingsTitle: 'Cài đặt',
  languageLabel: 'Ngôn ngữ',
  languageVi: 'Tiếng Việt',
  languageEn: 'English',
  speedPresetLabel: 'Chế độ tốc độ & chống giới hạn',
  speedSafe: 'An toàn',
  speedSafeDesc: '1 luồng · cuộn 2.5s · nghỉ 1.2s (an toàn nhất)',
  speedBalanced: 'Cân bằng',
  speedBalancedDesc: '2 luồng · cuộn 1.6s · nghỉ 600ms',
  speedCustom: 'Tùy chỉnh',
  speedCustomDesc: 'Tự cấu hình số luồng và độ trễ',
  concurrencyLabel: 'Số luồng tải đồng thời',
  scrollDelayLabel: 'Độ trễ cuộn tự động (ms)',
  downloadDelayLabel: 'Độ trễ giữa các lượt tải (ms)',
  maxAutoScrollsLabel: 'Số lần cuộn tối đa (0 = không giới hạn)',
  maxAutoScrollsHint: 'Tự động dừng khi không còn media mới.',
  videoQualityLabel: 'Chất lượng Video',
  videoQualityAutoMux: 'Tự động ghép HD (MP4)',
  videoQualityAutoMuxDesc:
    'Tự động ghép luồng video HD DASH + audio thành một file MP4 hoàn chỉnh khi cần.',
  videoQualityProgressive: 'Chỉ tải luồng gộp sẵn',
  videoQualityProgressiveDesc:
    'Chỉ tải file MP4 progressive có sẵn (nhanh hơn, một số video có thể là SD).',
  tiktokCodecLabel: 'Codec Video TikTok',
  tiktokCodecH264: 'Ưu tiên H.264 (Tương thích cao)',
  tiktokCodecH264Desc:
    'Ưu tiên MP4 H.264 (AVC) để phát ổn định trên mọi thiết bị và trình phát.',
  tiktokCodecHighest: 'Bitrate cao nhất (HEVC / ByteVC1)',
  tiktokCodecHighestDesc:
    'Ưu tiên luồng HEVC bitrate cao hơn nếu có (nét nhất, cần trình phát hỗ trợ HEVC).',
  filenameTemplateLabel: 'Mẫu tên file lưu về',
  filenameTemplateHint: 'Biến hỗ trợ: {page}, {type}, {date}, {id}, {author}',
  skipDownloadedSettingLabel: 'Bỏ qua mục đã tải trước đó',
  skipDownloadedSettingDesc: 'Không tải lại những ID đã có trong lịch sử của trang.',
  resetDefaults: 'Khôi phục mặc định',
  settingsSaved: 'Đã lưu',

  errorNoActiveTab: 'Không tìm thấy tab Facebook, Instagram hoặc TikTok đang mở.',
  errorScanFailed: 'Không thể kết nối với tab trang web. Hãy thử tải lại trang.',
  errorDownloadFailed: 'Tải xuống thất bại',
  errorMuxFailed: 'Ghép video HD thất bại',

  guardBannerTitle: 'Đã kích hoạt bảo vệ tài khoản',
  guardReasonRateLimit:
    'Phát hiện giới hạn tốc độ (HTTP 429). Đã tạm dừng quét và tải để bảo vệ tài khoản.',
  guardReasonCheckpoint:
    'Phát hiện yêu cầu xác minh (Checkpoint). Vui lòng xác minh trên trình duyệt trước khi tiếp tục.',
  guardReasonLoginWall:
    'Phiên đăng nhập đã hết hạn hoặc bị chặn. Vui lòng đăng nhập lại rồi thử lại.',
  guardCaptcha:
    'Phát hiện yêu cầu xác minh CAPTCHA. Vui lòng giải CAPTCHA trên trình duyệt trước khi tiếp tục.',
  guardCooldownHint: 'Hãy đợi vài phút trước khi tiếp tục hoặc chuyển sang chế độ An toàn.',
  guardDismiss: 'Đã hiểu',

  batchTitle: 'Quét nhiều URL',
  batchDesc:
    'Dán nhiều link Facebook, Instagram hoặc TikTok (mỗi dòng một URL) để quét và tải tuần tự.',
  batchInputPlaceholder:
    'https://www.facebook.com/page/photos\nhttps://www.instagram.com/username/\nhttps://www.tiktok.com/@username',
  batchAutoDownloadLabel: 'Tự động đưa media tìm được vào hàng đợi tải',
  batchValidUrlsCount: '{count} URL hợp lệ',
  batchStart: 'Bắt đầu quét lô',
  batchPause: 'Tạm dừng lô',
  batchResume: 'Tiếp tục lô',
  batchStop: 'Dừng lô',
  batchClear: 'Xóa danh sách',
  batchStatusIdle: 'Chờ',
  batchStatusRunning: 'Đang chạy ({current}/{total})',
  batchStatusPaused: 'Đã tạm dừng',
  batchStatusCompleted: 'Hoàn tất quét lô',
  batchStatusStopped: 'Đã dừng quét lô',
  batchUrlPending: 'Đang chờ',
  batchUrlScanning: 'Đang quét',
  batchUrlCompleted: 'Xong ({count})',
  batchUrlFailed: 'Lỗi',
  batchUrlCancelled: 'Đã hủy',
  batchEmptyUrlsError: 'Vui lòng nhập ít nhất một URL Facebook, Instagram hoặc TikTok hợp lệ.',
};

export type TranslationKey = keyof TranslationDictionary;

export const TRANSLATIONS: Record<LanguageCode, TranslationDictionary> = {
  vi,
  en,
};

export function getTranslations(language: LanguageCode): TranslationDictionary {
  return TRANSLATIONS[language] ?? TRANSLATIONS.en;
}

export function t(
  language: LanguageCode,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const dict = getTranslations(language);
  let text = dict[key] ?? TRANSLATIONS.en[key] ?? String(key);
  if (params) {
    for (const [paramKey, paramValue] of Object.entries(params)) {
      text = text.replaceAll(`{${paramKey}}`, String(paramValue));
    }
  }
  return text;
}
