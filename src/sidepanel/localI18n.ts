import type { LanguageCode } from '@shared/types';

export interface LocalSidepanelStrings {
  tabScan: string;
  tabBatch: string;
  tabQueue: string;
  tabSettings: string;
  openFacebookBtn: string;
  openInstagramBtn: string;
  openTikTokBtn: string;
  quickJumpLabel: string;
  quickJumpPhotos: string;
  quickJumpVideos: string;
  quickJumpReels: string;
  quickJumpPosts: string;
  quickJumpTagged: string;
  tiktokProfileLink: string;
  tiktokQuickHint: string;
  scanFiltersTitle: string;
  mediaTypesLabel: string;
  typePhoto: string;
  typeVideo: string;
  typeReel: string;
  typeAudio: string;
  dateRangeLabel: string;
  dateFromLabel: string;
  dateToLabel: string;
  clearDates: string;
  maxItemsLabel: string;
  maxItemsUnlimited: string;
  onlyNewScanLabel: string;
  selectNewOnly: string;
  noMediaMatchesFilter: string;
  resetViewFilters: string;
  muxBadge: string;
  hdBadge: string;
  queueTotalProgress: string;
  queueStatQueued: string;
  queueStatDownloading: string;
  queueStatMuxing: string;
  queueStatCompleted: string;
  queueStatFailed: string;
  openDownloadsFolder: string;
  muxingAudioVideoLabel: string;
  tasksCount: string;
  autoHdMuxLabel: string;
  progressiveOnlyLabel: string;
  filenamePreviewLabel: string;
  clickTokenToInsert: string;
  askWhereToSaveTitle: string;
  askWhereToSaveDesc: string;
  openChromeDownloadSettings: string;
  confirmClearPageHistory: string;
  confirmClearBtn: string;
  cancelBtn: string;
  photosCountLabel: string;
  videosCountLabel: string;
  reelsCountLabel: string;
  audioCountLabel: string;
  themeLight: string;
  themeDark: string;
  enqueuedSuccessToast: string;
  viewQueueBtn: string;
  viewOriginalTooltip: string;
  minResolutionLabel: string;
  filterAny: string;
  minRes720: string;
  minRes1080: string;
  minDurationPresetLabel: string;
  minDur5s: string;
  minDur15s: string;
  minDur30s: string;
  sortLabel: string;
  sortNewest: string;
  sortDiscovered: string;
  sortHighestRes: string;
  sortLongestDuration: string;
  batchTipTitle: string;
  batchTipConfirmDownload: string;
  batchFilterSummary: string;
  batchMaxPerUrl: string;
  batchSkipDownloadedShort: string;
  batchEmptyListHint: string;
  batchResultsHeading: string;
  batchDiscoveredItems: string;
  batchEnqueuedItems: string;
}

const en: LocalSidepanelStrings = {
  tabScan: 'Scan',
  tabBatch: 'Batch',
  tabQueue: 'Queue',
  tabSettings: 'Settings',
  openFacebookBtn: 'Open Facebook',
  openInstagramBtn: 'Open Instagram',
  openTikTokBtn: 'Open TikTok',
  quickJumpLabel: 'Jump to:',
  quickJumpPhotos: 'Photos',
  quickJumpVideos: 'Videos',
  quickJumpReels: 'Reels',
  quickJumpPosts: 'Posts',
  quickJumpTagged: 'Tagged',
  tiktokProfileLink: 'TikTok Profile',
  tiktokQuickHint: 'Scroll feed or open a post to capture HD MP4 & audio.',
  scanFiltersTitle: 'Scan Filters',
  mediaTypesLabel: 'Media types',
  typePhoto: 'Photo',
  typeVideo: 'Video',
  typeReel: 'Reel',
  typeAudio: 'Audio',
  dateRangeLabel: 'Date range',
  dateFromLabel: 'From',
  dateToLabel: 'To',
  clearDates: 'Reset',
  maxItemsLabel: 'Max items',
  maxItemsUnlimited: 'Unlimited',
  onlyNewScanLabel: 'Only scan new posts',
  selectNewOnly: 'New only',
  noMediaMatchesFilter: 'No items match the current view filters.',
  resetViewFilters: 'Reset filters',
  muxBadge: 'MUX',
  hdBadge: 'HD',
  queueTotalProgress: 'Overall progress',
  queueStatQueued: 'Queued',
  queueStatDownloading: 'Active',
  queueStatMuxing: 'Muxing',
  queueStatCompleted: 'Done',
  queueStatFailed: 'Failed',
  openDownloadsFolder: 'Open Downloads',
  muxingAudioVideoLabel: 'Muxing Audio+Video',
  tasksCount: '{count} tasks',
  autoHdMuxLabel: 'Auto HD + DASH Muxing (with Audio)',
  progressiveOnlyLabel: 'Progressive Only (Fast)',
  filenamePreviewLabel: 'Live preview',
  clickTokenToInsert: 'Click a token to insert:',
  askWhereToSaveTitle: 'Unattended Batch Downloads',
  askWhereToSaveDesc:
    'Turn off "Ask where to save each file before downloading" in Chrome Settings so batch downloads save automatically without prompts.',
  openChromeDownloadSettings: 'Chrome Download Settings',
  confirmClearPageHistory: 'Clear?',
  confirmClearBtn: 'Confirm',
  cancelBtn: 'Cancel',
  photosCountLabel: '{count} photos',
  videosCountLabel: '{count} videos',
  reelsCountLabel: '{count} reels',
  audioCountLabel: '{count} audio',
  themeLight: 'Light mode',
  themeDark: 'Dark mode',
  enqueuedSuccessToast: 'Added {count} items to download queue',
  viewQueueBtn: 'View Queue',
  viewOriginalTooltip: 'Open original post',
  minResolutionLabel: 'Min resolution',
  filterAny: 'All',
  minRes720: '≥ 720px',
  minRes1080: '≥ 1080px',
  minDurationPresetLabel: 'Min duration',
  minDur5s: '≥ 5s',
  minDur15s: '≥ 15s',
  minDur30s: '≥ 30s',
  sortLabel: 'Sort',
  sortNewest: 'Newest',
  sortDiscovered: 'Discovered',
  sortHighestRes: 'Highest Resolution',
  sortLongestDuration: 'Longest Duration',
  batchTipTitle: 'Preparing to download {count} files',
  batchTipConfirmDownload: "Download Now & Don't Remind Again",
  batchFilterSummary: 'Active batch filters',
  batchMaxPerUrl: 'Max {count}/URL',
  batchSkipDownloadedShort: 'Skip saved',
  batchEmptyListHint: 'Paste Facebook, Instagram, or TikTok URLs above and click Start Batch to scan sequentially.',
  batchResultsHeading: 'URL Queue ({count})',
  batchDiscoveredItems: '{count} found',
  batchEnqueuedItems: '{count} queued',
};

const vi: LocalSidepanelStrings = {
  tabScan: 'Quét trang',
  tabBatch: 'Quét lô',
  tabQueue: 'Hàng đợi',
  tabSettings: 'Cài đặt',
  openFacebookBtn: 'Mở Facebook',
  openInstagramBtn: 'Mở Instagram',
  openTikTokBtn: 'Mở TikTok',
  quickJumpLabel: 'Chuyển nhanh:',
  quickJumpPhotos: 'Ảnh',
  quickJumpVideos: 'Video',
  quickJumpReels: 'Reels',
  quickJumpPosts: 'Bài viết',
  quickJumpTagged: 'Gắn thẻ',
  tiktokProfileLink: 'Trang TikTok',
  tiktokQuickHint: 'Cuộn trang hoặc mở video/ảnh để bắt HD MP4 & âm thanh.',
  scanFiltersTitle: 'Bộ lọc quét',
  mediaTypesLabel: 'Loại media',
  typePhoto: 'Ảnh',
  typeVideo: 'Video',
  typeReel: 'Reel',
  typeAudio: 'Âm thanh',
  dateRangeLabel: 'Khoảng ngày',
  dateFromLabel: 'Từ',
  dateToLabel: 'Đến',
  clearDates: 'Xóa',
  maxItemsLabel: 'Giới hạn số lượng',
  maxItemsUnlimited: 'Không giới hạn',
  onlyNewScanLabel: 'Chỉ quét bài mới',
  selectNewOnly: 'Chỉ chọn mới',
  noMediaMatchesFilter: 'Không có mục nào khớp bộ lọc hiện tại.',
  resetViewFilters: 'Đặt lại bộ lọc',
  muxBadge: 'MUX',
  hdBadge: 'HD',
  queueTotalProgress: 'Tiến độ tổng',
  queueStatQueued: 'Chờ',
  queueStatDownloading: 'Đang tải',
  queueStatMuxing: 'Ghép HD',
  queueStatCompleted: 'Xong',
  queueStatFailed: 'Lỗi',
  openDownloadsFolder: 'Mở thư mục tải',
  muxingAudioVideoLabel: 'Đang ghép Audio+Video',
  tasksCount: '{count} tác vụ',
  autoHdMuxLabel: 'Auto HD + Ghép DASH (Có âm thanh)',
  progressiveOnlyLabel: 'Chỉ tải Progressive (Nhanh)',
  filenamePreviewLabel: 'Xem trước tên file',
  clickTokenToInsert: 'Bấm để chèn biến:',
  askWhereToSaveTitle: 'Tải hàng loạt tự động',
  askWhereToSaveDesc:
    'Hãy tắt mục "Hỏi vị trí lưu mỗi tệp trước khi tải xuống" trong Cài đặt Chrome để tải hàng loạt không bị hộp thoại hỏi liên tục.',
  openChromeDownloadSettings: 'Mở cài đặt tải xuống Chrome',
  confirmClearPageHistory: 'Xóa?',
  confirmClearBtn: 'Xác nhận',
  cancelBtn: 'Hủy',
  photosCountLabel: '{count} ảnh',
  videosCountLabel: '{count} video',
  reelsCountLabel: '{count} reels',
  audioCountLabel: '{count} âm thanh',
  themeLight: 'Giao diện sáng',
  themeDark: 'Giao diện tối',
  enqueuedSuccessToast: 'Đã thêm {count} mục vào hàng đợi',
  viewQueueBtn: 'Xem hàng đợi',
  viewOriginalTooltip: 'Mở bài viết gốc',
  minResolutionLabel: 'Độ phân giải tối thiểu',
  filterAny: 'Tất cả',
  minRes720: '≥ 720px',
  minRes1080: '≥ 1080px',
  minDurationPresetLabel: 'Thời lượng tối thiểu',
  minDur5s: '≥ 5s',
  minDur15s: '≥ 15s',
  minDur30s: '≥ 30s',
  sortLabel: 'Sắp xếp',
  sortNewest: 'Mới nhất',
  sortDiscovered: 'Thứ tự quét',
  sortHighestRes: 'Độ phân giải cao',
  sortLongestDuration: 'Thời lượng dài nhất',
  batchTipTitle: 'Chuẩn bị tải {count} tệp',
  batchTipConfirmDownload: 'Tải ngay & Không nhắc lại',
  batchFilterSummary: 'Bộ lọc quét lô',
  batchMaxPerUrl: 'Tối đa {count}/URL',
  batchSkipDownloadedShort: 'Bỏ qua đã tải',
  batchEmptyListHint: 'Dán các URL Facebook, Instagram hoặc TikTok ở trên rồi bấm Bắt đầu quét lô để quét tuần tự.',
  batchResultsHeading: 'Danh sách URL ({count})',
  batchDiscoveredItems: '{count} tìm thấy',
  batchEnqueuedItems: '{count} vào hàng đợi',
};

const LOCAL_TRANSLATIONS: Record<LanguageCode, LocalSidepanelStrings> = { vi, en };

export function uiText(
  language: LanguageCode,
  key: keyof LocalSidepanelStrings,
  params?: Record<string, string | number>,
): string {
  const dict = LOCAL_TRANSLATIONS[language] ?? LOCAL_TRANSLATIONS.en;
  let text = dict[key] ?? LOCAL_TRANSLATIONS.en[key] ?? String(key);
  if (params) {
    for (const [paramKey, paramValue] of Object.entries(params)) {
      text = text.replaceAll(`{${paramKey}}`, String(paramValue));
    }
  }
  return text;
}
