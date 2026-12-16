import type {
  ExtensionSettings,
  FacebookTabType,
  MediaItem,
  PageContext,
  ScanFilter,
  ScanState,
  ScanStatus,
} from '@shared/types';
import { createDefaultSettings } from '@shared/utils';

const CHRONOLOGICAL_TABS = new Set<FacebookTabType>([
  'photos',
  'videos',
  'reels',
  'page',
  'profile',
  'group',
]);

/**
 * Parses a `YYYY-MM-DD` date input into a local-time epoch ms boundary.
 */
export function parseDateFilterBound(
  dateStr: string | undefined,
  endOfDay: boolean,
): number | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = endOfDay
    ? new Date(year, month, day, 23, 59, 59, 999)
    : new Date(year, month, day, 0, 0, 0, 0);
  const ts = date.getTime();
  return Number.isNaN(ts) ? null : ts;
}

/**
 * Filters captured MediaItems by media type, downloaded status, minimum dimensions,
 * minimum duration (for videos/reels), date range (`dateFrom`/`dateTo`), and optional `maxItems` limit.
 */
export function filterMediaItems(
  items: MediaItem[],
  filter: ScanFilter,
  downloadedIds?: ReadonlySet<string>,
): MediaItem[] {
  const allowedTypes =
    filter.mediaTypes.length > 0 ? new Set(filter.mediaTypes) : null;
  const fromMs = parseDateFilterBound(filter.dateFrom, false);
  const toMs = parseDateFilterBound(filter.dateTo, true);
  const minWidth = filter.minWidth && filter.minWidth > 0 ? filter.minWidth : 0;
  const minHeight =
    filter.minHeight && filter.minHeight > 0 ? filter.minHeight : 0;
  const minDurationSec =
    filter.minDurationSec && filter.minDurationSec > 0
      ? filter.minDurationSec
      : 0;

  const result: MediaItem[] = [];

  for (const item of items) {
    if (allowedTypes && !allowedTypes.has(item.type)) {
      continue;
    }

    if (
      filter.skipDownloaded &&
      (item.alreadyDownloaded || downloadedIds?.has(item.id))
    ) {
      continue;
    }

    if (minWidth > 0 && item.width !== undefined && item.width < minWidth) {
      continue;
    }

    if (minHeight > 0 && item.height !== undefined && item.height < minHeight) {
      continue;
    }

    if (
      minDurationSec > 0 &&
      (item.type === 'video' || item.type === 'reel') &&
      item.durationSec !== undefined &&
      item.durationSec < minDurationSec
    ) {
      continue;
    }

    const itemTs = item.createdAt ?? item.discoveredAt;
    if (fromMs !== null && itemTs < fromMs) {
      continue;
    }
    if (toMs !== null && itemTs > toMs) {
      continue;
    }

    result.push(item);

    if (filter.maxItems && filter.maxItems > 0 && result.length >= filter.maxItems) {
      break;
    }
  }

  return result;
}

export interface AutoScrollDependencies {
  onStatusChange: (status: ScanStatus) => void;
  onAfterScroll?: () => void;
  scrollBy?: (deltaY: number) => void;
  getScrollHeight?: () => number;
  getViewportHeight?: () => number;
  random?: () => number;
  now?: () => number;
  maxStagnantScrolls?: number;
  microPauseEvery?: number;
  microPauseDurationMs?: number;
  earlyStopConsecutiveCycles?: number;
}

function defaultScrollBy(deltaY: number): void {
  if (typeof window !== 'undefined' && typeof window.scrollBy === 'function') {
    window.scrollBy({ top: deltaY, behavior: 'smooth' });
  }
}

function defaultGetScrollHeight(): number {
  if (typeof document === 'undefined') return 0;
  return Math.max(
    document.documentElement?.scrollHeight ?? 0,
    document.body?.scrollHeight ?? 0,
  );
}

function defaultGetViewportHeight(): number {
  if (typeof window === 'undefined') return 800;
  return window.innerHeight || document.documentElement?.clientHeight || 800;
}

/**
 * Manages human-like automated scrolling on Facebook feeds/tabs with
 * jittered intervals, periodic micro-pauses, stagnation detection, maxItems cutoff,
 * and early-stop hints for dateFrom / skipDownloaded chronological feeds.
 */
export class AutoScrollController {
  private readonly onStatusChange: (status: ScanStatus) => void;
  private readonly onAfterScroll?: () => void;
  private readonly scrollByFn: (deltaY: number) => void;
  private readonly getScrollHeightFn: () => number;
  private readonly getViewportHeightFn: () => number;
  private readonly randomFn: () => number;
  private readonly nowFn: () => number;
  private readonly maxStagnantScrolls: number;
  private readonly microPauseEvery: number;
  private readonly microPauseDurationMs: number;
  private readonly earlyStopConsecutiveCycles: number;

  private status: ScanStatus;
  private filter: ScanFilter | null = null;
  private settings: ExtensionSettings = createDefaultSettings();
  private pageContext: PageContext | null = null;
  private downloadedIds = new Set<string>();
  private allItems: MediaItem[] = [];

  private timerId: ReturnType<typeof setTimeout> | null = null;
  private lastScrollHeight = 0;
  private lastDiscoveredCount = 0;

  private cycleHadBatch = false;
  private cycleHadRelevantItem = false;
  private consecutiveEarlyStopCycles = 0;

  constructor(deps: AutoScrollDependencies) {
    this.onStatusChange = deps.onStatusChange;
    this.onAfterScroll = deps.onAfterScroll;
    this.scrollByFn = deps.scrollBy ?? defaultScrollBy;
    this.getScrollHeightFn = deps.getScrollHeight ?? defaultGetScrollHeight;
    this.getViewportHeightFn =
      deps.getViewportHeight ?? defaultGetViewportHeight;
    this.randomFn = deps.random ?? Math.random;
    this.nowFn = deps.now ?? Date.now;
    this.maxStagnantScrolls = deps.maxStagnantScrolls ?? 6;
    this.microPauseEvery = deps.microPauseEvery ?? 15;
    this.microPauseDurationMs = deps.microPauseDurationMs ?? 4500;
    this.earlyStopConsecutiveCycles = deps.earlyStopConsecutiveCycles ?? 2;

    this.status = {
      state: 'idle',
      discoveredCount: 0,
      newCount: 0,
      scrollCount: 0,
      stagnantScrolls: 0,
      updatedAt: this.nowFn(),
    };
  }

  getStatus(): ScanStatus {
    return { ...this.status };
  }

  start(
    filter: ScanFilter,
    settings: ExtensionSettings,
    pageContext: PageContext,
    currentItems: MediaItem[] = [],
    downloadedIds: ReadonlySet<string> = new Set(),
  ): void {
    this.clearTimer();

    this.filter = { ...filter, mediaTypes: [...filter.mediaTypes] };
    this.settings = { ...settings };
    this.pageContext = pageContext;
    this.downloadedIds = new Set(downloadedIds);
    this.allItems = currentItems;

    const now = this.nowFn();
    this.lastScrollHeight = this.getScrollHeightFn();
    this.lastDiscoveredCount = currentItems.length;
    this.cycleHadBatch = false;
    this.cycleHadRelevantItem = false;
    this.consecutiveEarlyStopCycles = 0;

    this.status = {
      state: 'scanning',
      tabId: pageContext.tabId,
      pageKey: pageContext.pageKey,
      discoveredCount: currentItems.length,
      newCount: this.countNewItems(currentItems),
      scrollCount: 0,
      stagnantScrolls: 0,
      startedAt: now,
      updatedAt: now,
    };

    if (this.hasReachedMaxItems()) {
      this.finish('completed');
      return;
    }

    this.emitStatus();
    this.scheduleNextScroll();
  }

  pause(): void {
    if (this.status.state !== 'scanning') return;
    this.clearTimer();
    this.transitionTo('paused');
  }

  resume(): void {
    if (this.status.state !== 'paused') return;
    this.transitionTo('scanning');
    this.scheduleNextScroll();
  }

  stop(): void {
    if (
      this.status.state !== 'scanning' &&
      this.status.state !== 'paused'
    ) {
      return;
    }
    this.finish('stopped');
  }

  fail(errorMessage: string): void {
    this.clearTimer();
    this.status = {
      ...this.status,
      state: 'error',
      error: errorMessage,
      updatedAt: this.nowFn(),
    };
    this.emitStatus();
  }

  resetForNavigation(pageContext: PageContext): void {
    if (
      this.status.state === 'scanning' ||
      this.status.state === 'paused'
    ) {
      this.clearTimer();
    }
    this.pageContext = pageContext;
    this.allItems = [];
    this.downloadedIds.clear();
    this.lastScrollHeight = this.getScrollHeightFn();
    this.lastDiscoveredCount = 0;
    this.cycleHadBatch = false;
    this.cycleHadRelevantItem = false;
    this.consecutiveEarlyStopCycles = 0;

    this.status = {
      state: 'idle',
      tabId: pageContext.tabId,
      pageKey: pageContext.pageKey,
      discoveredCount: 0,
      newCount: 0,
      scrollCount: 0,
      stagnantScrolls: 0,
      updatedAt: this.nowFn(),
    };
    this.emitStatus();
  }

  setDownloadedIds(pageKey: string, ids: ReadonlySet<string>): void {
    if (this.pageContext && this.pageContext.pageKey !== pageKey) {
      return;
    }
    this.downloadedIds = new Set(ids);
    const nextNewCount = this.countNewItems(this.allItems);
    if (nextNewCount !== this.status.newCount) {
      this.status = {
        ...this.status,
        newCount: nextNewCount,
        updatedAt: this.nowFn(),
      };
      if (
        this.status.state === 'scanning' ||
        this.status.state === 'paused'
      ) {
        this.emitStatus();
      }
    }
  }

  /**
   * Notifies the controller of updated store items and newly captured/updated items.
   * Updates counts, resets stagnation when new items arrive, enforces `maxItems`,
   * and tracks chronological early-stop hints (`dateFrom` / `skipDownloaded`).
   */
  onItemsUpdated(
    allItems: MediaItem[],
    incomingBatch: MediaItem[],
    pageContext?: PageContext,
  ): void {
    this.allItems = allItems;
    if (pageContext) {
      this.pageContext = pageContext;
    }

    const prevCount = this.status.discoveredCount;
    const discoveredCount = allItems.length;
    const newCount = this.countNewItems(allItems);

    if (discoveredCount > prevCount) {
      this.status.stagnantScrolls = 0;
      this.lastDiscoveredCount = discoveredCount;
    }

    this.status.discoveredCount = discoveredCount;
    this.status.newCount = newCount;
    this.status.updatedAt = this.nowFn();

    if (this.status.state === 'scanning' && incomingBatch.length > 0) {
      this.evaluateIncomingBatchForEarlyStop(incomingBatch);
    }

    if (this.status.state === 'scanning' && this.hasReachedMaxItems()) {
      this.finish('completed');
      return;
    }

    if (
      this.status.state === 'scanning' &&
      (discoveredCount !== prevCount || incomingBatch.length > 0)
    ) {
      this.emitStatus();
    }
  }

  destroy(): void {
    this.clearTimer();
  }

  private evaluateIncomingBatchForEarlyStop(batch: MediaItem[]): void {
    if (!this.filter) return;

    const fromMs = parseDateFilterBound(this.filter.dateFrom, false);
    const isChronological =
      !this.pageContext || CHRONOLOGICAL_TABS.has(this.pageContext.tabType);
    const checkDateEarlyStop = fromMs !== null;
    const checkSkipEarlyStop = this.filter.skipDownloaded && isChronological;

    if (!checkDateEarlyStop && !checkSkipEarlyStop) {
      return;
    }

    this.cycleHadBatch = true;

    for (const item of batch) {
      const olderThanDateFrom =
        checkDateEarlyStop &&
        item.createdAt !== undefined &&
        item.createdAt < fromMs;

      const alreadySaved =
        checkSkipEarlyStop &&
        (Boolean(item.alreadyDownloaded) || this.downloadedIds.has(item.id));

      if (!olderThanDateFrom && !alreadySaved) {
        this.cycleHadRelevantItem = true;
        break;
      }
    }
  }

  private hasReachedMaxItems(): boolean {
    if (!this.filter?.maxItems || this.filter.maxItems <= 0) {
      return false;
    }
    const matching = filterMediaItems(
      this.allItems,
      this.filter,
      this.downloadedIds,
    );
    return matching.length >= this.filter.maxItems;
  }

  private countNewItems(items: MediaItem[]): number {
    let count = 0;
    for (const item of items) {
      if (!item.alreadyDownloaded && !this.downloadedIds.has(item.id)) {
        count += 1;
      }
    }
    return count;
  }

  private computeNextDelayMs(): number {
    const base = Math.max(300, this.settings.scrollDelayMs || 2500);
    // ±25% random jitter for human-like cadence
    const jitterFactor = 0.75 + this.randomFn() * 0.5;
    let delay = Math.round(base * jitterFactor);

    if (
      this.status.scrollCount > 0 &&
      this.microPauseEvery > 0 &&
      this.status.scrollCount % this.microPauseEvery === 0
    ) {
      delay += this.microPauseDurationMs;
    }

    return delay;
  }

  private scheduleNextScroll(): void {
    this.clearTimer();
    if (this.status.state !== 'scanning') return;
    const delay = this.computeNextDelayMs();
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.performScrollStep();
    }, delay);
  }

  private performScrollStep(): void {
    if (this.status.state !== 'scanning') return;

    if (
      this.settings.maxAutoScrolls > 0 &&
      this.status.scrollCount >= this.settings.maxAutoScrolls
    ) {
      this.finish('completed');
      return;
    }

    const viewportHeight = Math.max(200, this.getViewportHeightFn());
    // Scroll 75%-95% of viewport height
    const scrollFraction = 0.75 + this.randomFn() * 0.2;
    const deltaY = Math.round(viewportHeight * scrollFraction);

    try {
      this.scrollByFn(deltaY);
    } catch (err) {
      this.fail(err instanceof Error ? err.message : 'Scroll failed');
      return;
    }

    this.status.scrollCount += 1;
    this.status.updatedAt = this.nowFn();

    if (this.onAfterScroll) {
      try {
        this.onAfterScroll();
      } catch {
        // Non-fatal DOM scan failure should not break auto-scroll
      }
    }

    // Re-check maxItems in case onAfterScroll added matching items
    if (this.hasReachedMaxItems()) {
      this.finish('completed');
      return;
    }

    const currentHeight = this.getScrollHeightFn();
    const currentCount = this.status.discoveredCount;

    if (
      currentHeight > this.lastScrollHeight ||
      currentCount > this.lastDiscoveredCount
    ) {
      this.status.stagnantScrolls = 0;
      this.lastScrollHeight = Math.max(this.lastScrollHeight, currentHeight);
      this.lastDiscoveredCount = Math.max(
        this.lastDiscoveredCount,
        currentCount,
      );
    } else {
      this.status.stagnantScrolls += 1;
    }

    if (this.cycleHadBatch) {
      if (this.cycleHadRelevantItem) {
        this.consecutiveEarlyStopCycles = 0;
      } else {
        this.consecutiveEarlyStopCycles += 1;
      }
      this.cycleHadBatch = false;
      this.cycleHadRelevantItem = false;

      if (this.consecutiveEarlyStopCycles >= this.earlyStopConsecutiveCycles) {
        this.finish('completed');
        return;
      }
    }

    if (this.status.stagnantScrolls >= this.maxStagnantScrolls) {
      this.finish('completed');
      return;
    }

    if (
      this.settings.maxAutoScrolls > 0 &&
      this.status.scrollCount >= this.settings.maxAutoScrolls
    ) {
      this.finish('completed');
      return;
    }

    this.emitStatus();
    this.scheduleNextScroll();
  }

  private transitionTo(state: ScanState): void {
    this.status = {
      ...this.status,
      state,
      updatedAt: this.nowFn(),
    };
    this.emitStatus();
  }

  private finish(state: 'completed' | 'stopped'): void {
    this.clearTimer();
    this.transitionTo(state);
  }

  private emitStatus(): void {
    this.onStatusChange(this.getStatus());
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}
