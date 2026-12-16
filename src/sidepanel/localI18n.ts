import type { LanguageCode } from '@shared/types';

export interface LocalSidepanelStrings {
  tabScan: string;
  tabQueue: string;
  tabSettings: string;
  openFacebookBtn: string;
  openInstagramBtn: string;
  quickJumpLabel: string;
  quickJumpPhotos: string;
  quickJumpVideos: string;
  quickJumpReels: string;
  quickJumpPosts: string;
  quickJumpTagged: string;
  scanFiltersTitle: string;
  mediaTypesLabel: string;
  typePhoto: string;
  typeVideo: string;
  typeReel: string;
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
  themeLight: string;
  themeDark: string;
  enqueuedSuccessToast: string;
  viewQueueBtn: string;
  viewOriginalTooltip: string;
}

const en: LocalSidepanelStrings = {
  tabScan: 'Scan',
  tabQueue: 'Queue',
  tabSettings: 'Settings',
  openFacebookBtn: 'Open Facebook',
  openInstagramBtn: 'Open Instagram',
  quickJumpLabel: 'Jump to:',
  quickJumpPhotos: 'Photos',
  quickJumpVideos: 'Videos',
  quickJumpReels: 'Reels',
  quickJumpPosts: 'Posts',
  quickJumpTagged: 'Tagged',
  scanFiltersTitle: 'Scan Filters',
  mediaTypesLabel: 'Media types',
  typePhoto: 'Photo',
  typeVideo: 'Video',
  typeReel: 'Reel',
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
  themeLight: 'Light mode',
  themeDark: 'Dark mode',
  enqueuedSuccessToast: 'Added {count} items to download queue',
  viewQueueBtn: 'View Queue',
  viewOriginalTooltip: 'Open original post',
};

const vi: LocalSidepanelStrings = {
  tabScan: 'Quét trang',
  tabQueue: 'Hàng đợi',
  tabSettings: 'Cài đặt',
  openFacebookBtn: 'Mở Facebook',
  openInstagramBtn: 'Mở Instagram',
  quickJumpLabel: 'Chuyển nhanh:',
  quickJumpPhotos: 'Ảnh',
  quickJumpVideos: 'Video',
  quickJumpReels: 'Reels',
  quickJumpPosts: 'Bài viết',
  quickJumpTagged: 'Gắn thẻ',
  scanFiltersTitle: 'Bộ lọc quét',
  mediaTypesLabel: 'Loại media',
  typePhoto: 'Ảnh',
  typeVideo: 'Video',
  typeReel: 'Reel',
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
  themeLight: 'Giao diện sáng',
  themeDark: 'Giao diện tối',
  enqueuedSuccessToast: 'Đã thêm {count} mục vào hàng đợi',
  viewQueueBtn: 'Xem hàng đợi',
  viewOriginalTooltip: 'Mở bài viết gốc',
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
