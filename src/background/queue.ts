import type {
  DownloadTask,
  ExtensionSettings,
  MediaItem,
  PageContext,
  RuntimeMessage,
} from '@shared/types';
import { formatDownloadFilename, resolveDownloadPlan } from '@shared/utils';

export const MAX_DOWNLOAD_RETRIES = 2;

const SCALED_PHOTO_URL_RE = /(?:\/[sp]\d+x\d+\/|dst-(?:jpg|webp)_[ps]|\/c\d+\.\d+\.\d+\.\d+\/|[?&]stp=[^&]*_[ps]\d+x\d+)/i;

/**
 * Returns true if a photo URL looks like a cropped or scaled Facebook grid thumbnail
 * rather than an original full-resolution CDN image.
 */
export function isScaledOrThumbnailPhotoUrl(url: string): boolean {
  if (!url) return false;
  return SCALED_PHOTO_URL_RE.test(url);
}

/**
 * Returns true when downloading this photo should attempt on-demand full-res HTML resolution.
 */
export function shouldResolveFullResPhoto(item: MediaItem): boolean {
  if (item.type !== 'photo') {
    return false;
  }
  if (item.platform === 'instagram') {
    return false;
  }
  if (item.permalink && /^https?:\/\/(?:[^/]+\.)?(?:instagram\.com|instagr\.am)\//i.test(item.permalink)) {
    return false;
  }
  const candidate = item.hdUrl || item.url;
  if (isScaledOrThumbnailPhotoUrl(candidate)) {
    return true;
  }
  if (!item.hdUrl && (/^\d+$/.test(item.id) || Boolean(item.permalink))) {
    return true;
  }
  return false;
}

export function unescapeFacebookUrl(rawUrl: string): string {
  return rawUrl
    .replace(/\\u0026/gi, '&')
    .replace(/\\u002f/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&')
    .trim();
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 8) return false;
  return /^https?:\/\//i.test(value);
}

interface PhotoCandidate {
  uri: string;
  priority: number;
  area: number;
}

function collectPhotoCandidatesFromJson(
  node: unknown,
  fbid: string | undefined,
  candidates: PhotoCandidate[],
  visited: Set<object>,
  depth = 0,
  insideMatchingFbid = false,
): void {
  if (!node || typeof node !== 'object' || depth > 25) {
    return;
  }
  if (visited.has(node)) {
    return;
  }
  visited.add(node);

  if (Array.isArray(node)) {
    for (const entry of node) {
      collectPhotoCandidatesFromJson(entry, fbid, candidates, visited, depth + 1, insideMatchingFbid);
    }
    return;
  }

  const obj = node as Record<string, unknown>;
  const nodeId = typeof obj.id === 'string' ? obj.id : typeof obj.fbid === 'string' ? obj.fbid : undefined;
  const matchesFbid = insideMatchingFbid || (Boolean(fbid) && nodeId === fbid);

  const imageKeys: Array<{ key: string; basePriority: number }> = [
    { key: 'viewer_image', basePriority: 300 },
    { key: 'photo_image', basePriority: 200 },
    { key: 'image', basePriority: 100 },
  ];

  for (const { key, basePriority } of imageKeys) {
    const imgObj = obj[key];
    if (imgObj && typeof imgObj === 'object' && !Array.isArray(imgObj)) {
      const rec = imgObj as Record<string, unknown>;
      if (isValidHttpUrl(rec.uri)) {
        const uri = unescapeFacebookUrl(rec.uri);
        const w = typeof rec.width === 'number' ? rec.width : 0;
        const h = typeof rec.height === 'number' ? rec.height : 0;
        const fbidBonus = matchesFbid ? 1000 : 0;
        const fullResBonus = isScaledOrThumbnailPhotoUrl(uri) ? 0 : 50;
        candidates.push({
          uri,
          priority: basePriority + fbidBonus + fullResBonus,
          area: w * h,
        });
      }
    }
  }

  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object') {
      collectPhotoCandidatesFromJson(value, fbid, candidates, visited, depth + 1, matchesFbid);
    }
  }
}

/**
 * Extracts the highest-resolution photo URI (`viewer_image.uri` / `photo_image.uri` / `image.uri`)
 * from Facebook `/photo/?fbid=...` HTML hydration JSON scripts.
 */
export function extractFullResPhotoUrlFromHtml(html: string, fbid?: string): string | null {
  if (!html) return null;

  const candidates: PhotoCandidate[] = [];
  const scriptRe = /<script\b[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRe.exec(html)) !== null) {
    let payload = match[1]?.trim() ?? '';
    if (!payload) continue;
    if (payload.startsWith('for (;;);')) {
      payload = payload.slice('for (;;);'.length).trim();
    }
    try {
      const parsed: unknown = JSON.parse(payload);
      collectPhotoCandidatesFromJson(parsed, fbid, candidates, new Set<object>());
    } catch {
      // Ignore malformed JSON blocks and continue scanning
    }
  }

  if (candidates.length === 0) {
    const regexPatterns: Array<{ re: RegExp; priority: number }> = [
      { re: /"viewer_image"\s*:\s*\{[^{}]*?"uri"\s*:\s*"([^"]+)"/g, priority: 300 },
      { re: /"photo_image"\s*:\s*\{[^{}]*?"uri"\s*:\s*"([^"]+)"/g, priority: 200 },
      { re: /"image"\s*:\s*\{[^{}]*?"uri"\s*:\s*"([^"]+)"/g, priority: 100 },
    ];

    for (const { re, priority } of regexPatterns) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(html)) !== null) {
        const uri = unescapeFacebookUrl(m[1]);
        if (isValidHttpUrl(uri)) {
          candidates.push({
            uri,
            priority: priority + (isScaledOrThumbnailPhotoUrl(uri) ? 0 : 50),
            area: 0,
          });
        }
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.area - a.area;
  });

  return candidates[0].uri;
}

/**
 * Fetches Facebook's photo permalink page with credentials to resolve the full-resolution image URL,
 * falling back gracefully to `item.hdUrl || item.url` on any error or missing match.
 */
export async function resolveFullResPhotoUrl(
  item: MediaItem,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 12_000,
): Promise<string> {
  const fallbackUrl = item.hdUrl || item.url;
  if (!shouldResolveFullResPhoto(item)) {
    return fallbackUrl;
  }

  const targetPageUrl = /^\d+$/.test(item.id)
    ? `https://www.facebook.com/photo/?fbid=${encodeURIComponent(item.id)}`
    : item.permalink && /^https?:\/\/(?:[^/]+\.)?facebook\.com\//i.test(item.permalink)
      ? item.permalink
      : null;

  if (!targetPageUrl) {
    return fallbackUrl;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(targetPageUrl, {
      credentials: 'include',
      signal: controller.signal,
    });
    if (!response.ok) {
      return fallbackUrl;
    }
    const html = await response.text();
    const resolved = extractFullResPhotoUrlFromHtml(html, item.id);
    return resolved || fallbackUrl;
  } catch {
    return fallbackUrl;
  } finally {
    clearTimeout(timer);
  }
}

export interface ChromeDownloadOptions {
  url: string;
  filename: string;
  conflictAction: 'uniquify' | 'overwrite' | 'prompt';
}

export interface MuxRequestParams {
  requestId: string;
  videoUrl: string;
  audioUrl: string;
  mediaId: string;
  onProgress: (progress: number) => void;
}

export type MuxResponse = Extract<RuntimeMessage, { type: 'OFFSCREEN_MUX_RESULT' }>;

export interface QueueAdapter {
  getSettings: () => ExtensionSettings;
  getPageContext: (pageKey: string) => Partial<PageContext> | undefined;
  resolvePhotoUrl: (item: MediaItem) => Promise<string>;
  startDownload: (
    options: ChromeDownloadOptions,
    onDownloadProgress?: (bytesLoaded: number, bytesTotal?: number) => void,
    onChromeDownloadId?: (downloadId: number) => void,
  ) => Promise<void>;
  cancelChromeDownload: (downloadId: number) => Promise<void>;
  muxDashStreams: (params: MuxRequestParams) => Promise<MuxResponse>;
  revokeObjectUrl: (objectUrl: string) => Promise<void>;
  onQueueUpdated: (tasks: DownloadTask[], queuePaused: boolean) => void;
  onTaskCompleted: (task: DownloadTask) => Promise<void>;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function isUserCancelledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /USER_CANCELED|CANCELLED|CANCELED/i.test(msg);
}

export class DownloadQueueManager {
  private tasks: DownloadTask[] = [];
  private queuePaused = false;
  private activeCount = 0;
  private lastDispatchAt = 0;
  private pumpScheduled = false;
  private pumping = false;
  private taskCounter = 0;
  private readonly adapter: QueueAdapter;

  constructor(adapter: QueueAdapter) {
    this.adapter = adapter;
  }

  getTasks(): DownloadTask[] {
    return this.tasks.map((t) => ({ ...t }));
  }

  isPaused(): boolean {
    return this.queuePaused;
  }

  enqueue(items: MediaItem[], pageContext?: Partial<PageContext> | null): DownloadTask[] {
    if (!items || items.length === 0) {
      return [];
    }

    const settings = this.adapter.getSettings();
    const added: DownloadTask[] = [];
    const now = Date.now();

    for (const item of items) {
      const existingActive = this.tasks.find(
        (t) =>
          t.pageKey === item.pageKey &&
          t.mediaId === item.id &&
          (t.status === 'queued' || t.status === 'downloading' || t.status === 'muxing'),
      );
      if (existingActive) {
        continue;
      }

      const ctx = pageContext ?? this.adapter.getPageContext(item.pageKey);
      const filename = formatDownloadFilename(settings.filenameTemplate, item, ctx);
      this.taskCounter += 1;

      const task: DownloadTask = {
        id: `dl_${now}_${this.taskCounter}`,
        mediaId: item.id,
        pageKey: item.pageKey,
        mediaType: item.type,
        item,
        filename,
        status: 'queued',
        progress: 0,
        retryCount: 0,
        addedAt: now,
      };
      this.tasks.push(task);
      added.push({ ...task });
    }

    if (added.length > 0) {
      this.emitQueueUpdated();
      this.schedulePump();
    }

    return added;
  }

  pause(): void {
    if (this.queuePaused) return;
    this.queuePaused = true;
    this.emitQueueUpdated();
  }

  resume(): void {
    if (!this.queuePaused) return;
    this.queuePaused = false;
    this.emitQueueUpdated();
    this.schedulePump();
  }

  async cancel(taskId: string): Promise<boolean> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) return false;

    if (
      task.status === 'completed' ||
      task.status === 'failed' ||
      task.status === 'cancelled' ||
      task.status === 'skipped'
    ) {
      return false;
    }

    const downloadId = task.chromeDownloadId;
    task.status = 'cancelled';
    task.error = undefined;
    this.emitQueueUpdated();

    if (typeof downloadId === 'number') {
      try {
        await this.adapter.cancelChromeDownload(downloadId);
      } catch {
        // Ignore if download already finished
      }
    }

    this.schedulePump();
    return true;
  }

  clearCompleted(): void {
    const before = this.tasks.length;
    this.tasks = this.tasks.filter(
      (t) => t.status !== 'completed' && t.status !== 'cancelled' && t.status !== 'skipped',
    );
    if (this.tasks.length !== before) {
      this.emitQueueUpdated();
    }
  }

  retryFailed(): number {
    let retried = 0;
    const settings = this.adapter.getSettings();
    for (const task of this.tasks) {
      if (task.status === 'failed') {
        const ctx = this.adapter.getPageContext(task.pageKey);
        task.filename = formatDownloadFilename(settings.filenameTemplate, task.item, ctx);
        task.status = 'queued';
        task.progress = 0;
        task.error = undefined;
        task.retryCount = 0;
        task.chromeDownloadId = undefined;
        retried += 1;
      }
    }
    if (retried > 0) {
      this.emitQueueUpdated();
      this.schedulePump();
    }
    return retried;
  }

  private emitQueueUpdated(): void {
    this.adapter.onQueueUpdated(this.getTasks(), this.queuePaused);
  }

  private schedulePump(): void {
    if (this.pumpScheduled) return;
    this.pumpScheduled = true;
    queueMicrotask(() => {
      this.pumpScheduled = false;
      void this.pump();
    });
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;

    try {
      while (!this.queuePaused) {
        const settings = this.adapter.getSettings();
        const maxConcurrency = Math.max(1, Math.min(3, Math.floor(settings.concurrency || 1)));
        if (this.activeCount >= maxConcurrency) {
          break;
        }

        const nextTask = this.tasks.find((t) => t.status === 'queued');
        if (!nextTask) {
          break;
        }

        const delayMs = Math.max(0, settings.downloadDelayMs || 0);
        if (delayMs > 0 && this.lastDispatchAt > 0) {
          const elapsed = Date.now() - this.lastDispatchAt;
          if (elapsed < delayMs) {
            const sleepFn = this.adapter.sleep ?? defaultSleep;
            await sleepFn(delayMs - elapsed);
          }
        }

        if (this.queuePaused || nextTask.status !== 'queued') {
          continue;
        }

        const currentMaxConcurrency = Math.max(
          1,
          Math.min(3, Math.floor(this.adapter.getSettings().concurrency || 1)),
        );
        if (this.activeCount >= currentMaxConcurrency) {
          break;
        }

        this.lastDispatchAt = Date.now();
        this.activeCount += 1;
        nextTask.status = 'downloading';
        nextTask.startedAt = Date.now();
        nextTask.progress = 0;
        this.emitQueueUpdated();

        void this.runTask(nextTask).finally(() => {
          this.activeCount = Math.max(0, this.activeCount - 1);
          this.schedulePump();
        });
      }
    } finally {
      this.pumping = false;
    }
  }

  private async runTask(task: DownloadTask): Promise<void> {
    try {
      const settings = this.adapter.getSettings();
      const plan = resolveDownloadPlan(task.item, settings.videoQualityMode);

      if (plan.mode === 'mux' && plan.dashVideoUrl && plan.dashAudioUrl) {
        await this.executeMuxOrFallback(task, plan.dashVideoUrl, plan.dashAudioUrl, plan.directUrl);
      } else {
        let downloadUrl = plan.directUrl;
        if (!downloadUrl) {
          throw new Error('No downloadable URL found for media item.');
        }

        if (task.item.type === 'photo') {
          downloadUrl = await this.adapter.resolvePhotoUrl(task.item);
        }

        if (this.isTaskCancelled(task)) {
          return;
        }

        await this.downloadWithRetries(task, downloadUrl, MAX_DOWNLOAD_RETRIES);
      }

      if (this.isTaskCancelled(task)) {
        return;
      }

      task.status = 'completed';
      task.progress = 100;
      task.completedAt = Date.now();
      task.error = undefined;
      this.emitQueueUpdated();
      await this.adapter.onTaskCompleted({ ...task });
    } catch (err) {
      if (this.isTaskCancelled(task) || isUserCancelledError(err)) {
        task.status = 'cancelled';
        task.error = undefined;
        this.emitQueueUpdated();
        return;
      }

      task.status = 'failed';
      task.error = err instanceof Error ? err.message : String(err);
      this.emitQueueUpdated();
    }
  }

  private isTaskCancelled(task: DownloadTask): boolean {
    return task.status === 'cancelled';
  }

  private async executeMuxOrFallback(
    task: DownloadTask,
    dashVideoUrl: string,
    dashAudioUrl: string,
    fallbackDirectUrl?: string,
  ): Promise<void> {
    task.status = 'muxing';
    task.progress = 1;
    this.emitQueueUpdated();

    const requestId = `mux_${task.id}_${Date.now()}`;
    let muxResult: MuxResponse | null = null;
    let muxError: Error | null = null;

    try {
      muxResult = await this.adapter.muxDashStreams({
        requestId,
        videoUrl: dashVideoUrl,
        audioUrl: dashAudioUrl,
        mediaId: task.mediaId,
        onProgress: (pct) => {
          if (this.isTaskCancelled(task)) return;
          task.status = 'muxing';
          task.progress = Math.max(task.progress, Math.min(99, Math.round(pct)));
          this.emitQueueUpdated();
        },
      });

      if (!muxResult.success || !muxResult.objectUrl) {
        muxError = new Error(muxResult.error || 'Offscreen DASH muxing failed.');
      }
    } catch (err) {
      muxError = err instanceof Error ? err : new Error(String(err));
    }

    if (this.isTaskCancelled(task)) {
      if (muxResult?.objectUrl) {
        await this.adapter.revokeObjectUrl(muxResult.objectUrl).catch(() => {});
      }
      return;
    }

    if (muxResult?.success && muxResult.objectUrl) {
      const objectUrl = muxResult.objectUrl;
      try {
        task.status = 'downloading';
        task.progress = 99;
        this.emitQueueUpdated();
        await this.downloadWithRetries(task, objectUrl, 0);
      } finally {
        await this.adapter.revokeObjectUrl(objectUrl).catch(() => {});
      }
      return;
    }

    // Fallback to progressive directUrl if available
    if (fallbackDirectUrl) {
      task.status = 'downloading';
      task.progress = 0;
      task.error = undefined;
      this.emitQueueUpdated();
      await this.downloadWithRetries(task, fallbackDirectUrl, MAX_DOWNLOAD_RETRIES);
      return;
    }

    throw muxError ?? new Error('Offscreen DASH muxing failed and no fallback stream is available.');
  }

  private async downloadWithRetries(
    task: DownloadTask,
    url: string,
    maxRetries: number,
  ): Promise<void> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (this.isTaskCancelled(task)) {
        return;
      }

      if (attempt > 0) {
        task.retryCount = attempt;
        task.progress = 0;
        task.chromeDownloadId = undefined;
        this.emitQueueUpdated();

        const sleepFn = this.adapter.sleep ?? defaultSleep;
        const backoffMs = Math.max(500, this.adapter.getSettings().downloadDelayMs || 500);
        await sleepFn(backoffMs);

        if (this.isTaskCancelled(task)) {
          return;
        }
      }

      try {
        await this.adapter.startDownload(
          {
            url,
            filename: task.filename,
            conflictAction: 'uniquify',
          },
          (bytesLoaded, bytesTotal) => {
            if (this.isTaskCancelled(task)) return;
            task.bytesLoaded = bytesLoaded;
            if (bytesTotal && bytesTotal > 0) {
              task.bytesTotal = bytesTotal;
              task.progress = Math.min(99, Math.round((bytesLoaded / bytesTotal) * 100));
            }
            this.emitQueueUpdated();
          },
          (downloadId) => {
            task.chromeDownloadId = downloadId;
            this.emitQueueUpdated();
          },
        );
        return;
      } catch (err) {
        lastError = err;
        if (this.isTaskCancelled(task) || isUserCancelledError(err)) {
          throw err;
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}
