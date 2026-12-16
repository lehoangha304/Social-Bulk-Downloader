import type { MediaType, RuntimeMessage } from '@shared/types';
import { MAX_MUX_BYTES, muxDashVideoAndAudio, type MuxProgressStage } from './muxer';

export const MAX_FETCH_BYTES = 512 * 1024 * 1024;
const FETCH_INACTIVITY_TIMEOUT_MS = 45_000;

const activeObjectUrls = new Set<string>();
const relayBuffers = new Map<string, Uint8Array[]>();

function safeSendRuntimeMessage(msg: RuntimeMessage): void {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      void chrome.runtime.sendMessage(msg).catch(() => {});
    }
  } catch {
    // Ignore when no listeners are active
  }
}

function emitProgress(
  requestId: string,
  mediaId: string,
  stage: MuxProgressStage,
  progress: number,
): void {
  safeSendRuntimeMessage({
    type: 'OFFSCREEN_MUX_PROGRESS',
    requestId,
    mediaId,
    stage,
    progress: Math.max(0, Math.min(100, Math.round(progress))),
  });
}

function emitFetchProgress(
  requestId: string,
  mediaId: string,
  progress: number,
  bytesLoaded: number,
  bytesTotal?: number,
): void {
  safeSendRuntimeMessage({
    type: 'OFFSCREEN_FETCH_PROGRESS',
    requestId,
    mediaId,
    progress: Math.max(0, Math.min(100, Math.round(progress))),
    bytesLoaded,
    bytesTotal,
  });
}

function mergeChunks(chunks: Uint8Array[], totalBytes: number): Uint8Array<ArrayBuffer> {
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function isBlockedContentType(
  contentType: string | null | undefined,
): { blocked: boolean; statusCode: number } {
  const lower = (contentType ?? '').toLowerCase();
  if (lower.includes('application/json')) {
    return { blocked: true, statusCode: 422 };
  }
  if (lower.includes('text/html') || lower.includes('application/xhtml')) {
    return { blocked: true, statusCode: 403 };
  }
  return { blocked: false, statusCode: 200 };
}

export function isHtmlPayloadBytes(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.byteLength, 64);
  if (sampleLen === 0) return false;
  let ascii = '';
  for (let i = 0; i < sampleLen; i += 1) {
    ascii += String.fromCharCode(bytes[i]);
  }
  const normalized = ascii
    .replace(/^\xEF\xBB\xBF/, '')
    .replace(/^\uFEFF/, '')
    .trimStart()
    .toLowerCase();
  return (
    normalized.startsWith('<!doctype') ||
    normalized.startsWith('<html') ||
    normalized.startsWith('<head')
  );
}

function detectMimeFromBytes(bytes: Uint8Array, expectedType?: MediaType): string | null {
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (
    bytes.byteLength >= 8 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return expectedType === 'audio' ? 'audio/mp4' : 'video/mp4';
  }
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return 'video/webm';
  }
  if (
    bytes.byteLength >= 3 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
      (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0))
  ) {
    return 'audio/mpeg';
  }
  return null;
}

export function normalizeMimeType(
  rawContentType: string | null | undefined,
  bytes: Uint8Array,
  expectedType?: MediaType,
): string {
  const base = rawContentType?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (base === 'image/jpg') return 'image/jpeg';
  if (base === 'application/mp4') {
    return expectedType === 'audio' ? 'audio/mp4' : 'video/mp4';
  }
  if (base.startsWith('image/') || base.startsWith('video/') || base.startsWith('audio/')) {
    return base;
  }

  const detected = detectMimeFromBytes(bytes, expectedType);
  if (detected) return detected;

  if (expectedType === 'photo') return 'image/jpeg';
  if (expectedType === 'audio') return 'audio/mp4';
  if (expectedType === 'video' || expectedType === 'reel') return 'video/mp4';
  return 'application/octet-stream';
}

function createTrackedObjectUrl(
  bytes: Uint8Array<ArrayBuffer>,
  mimeType: string,
): { objectUrl: string; blobSize: number } {
  const blob = new Blob([bytes], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  activeObjectUrls.add(objectUrl);
  return { objectUrl, blobSize: bytes.byteLength };
}

type FetchCandidateResult =
  | { ok: true; objectUrl: string; blobSize: number; mimeType: string }
  | { ok: false; statusCode?: number; error: string };

async function fetchCandidateMedia(
  url: string,
  requestId: string,
  mediaId: string,
  expectedType: MediaType,
): Promise<FetchCandidateResult> {
  const controller = new AbortController();
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const resetInactivityTimer = () => {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, FETCH_INACTIVITY_TIMEOUT_MS);
  };

  resetInactivityTimer();

  try {
    const response = await fetch(url, {
      credentials: 'include',
      referrerPolicy: 'unsafe-url',
      signal: controller.signal,
    });

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return {
        ok: false,
        statusCode: response.status,
        error: `HTTP ${response.status}`,
      };
    }

    const rawContentType = response.headers.get('content-type');
    const blockedHeader = isBlockedContentType(rawContentType);
    if (blockedHeader.blocked) {
      await response.body?.cancel().catch(() => {});
      return {
        ok: false,
        statusCode: blockedHeader.statusCode,
        error: 'HTML_RESPONSE',
      };
    }

    const contentLengthHeader = response.headers.get('content-length');
    const parsedLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : NaN;
    const bytesTotal =
      Number.isFinite(parsedLength) && parsedLength > 0 ? parsedLength : undefined;

    if (bytesTotal !== undefined && bytesTotal > MAX_FETCH_BYTES) {
      await response.body?.cancel().catch(() => {});
      return {
        ok: false,
        statusCode: 413,
        error: `Media size exceeds ${Math.round(MAX_FETCH_BYTES / (1024 * 1024))}MB limit.`,
      };
    }

    emitFetchProgress(requestId, mediaId, 0, 0, bytesTotal);

    let merged: Uint8Array<ArrayBuffer>;

    if (!response.body) {
      resetInactivityTimer();
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes.byteLength > MAX_FETCH_BYTES) {
        return {
          ok: false,
          statusCode: 413,
          error: `Media size exceeds ${Math.round(MAX_FETCH_BYTES / (1024 * 1024))}MB limit.`,
        };
      }
      if (bytes.byteLength === 0) {
        return { ok: false, statusCode: response.status, error: 'EMPTY_RESPONSE' };
      }
      if (isHtmlPayloadBytes(bytes)) {
        return { ok: false, statusCode: 403, error: 'HTML_RESPONSE' };
      }
      merged = bytes;
      emitFetchProgress(
        requestId,
        mediaId,
        100,
        merged.byteLength,
        bytesTotal ?? merged.byteLength,
      );
    } else {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let bytesLoaded = 0;
      let lastEmitAt = 0;
      let lastEmitPct = 0;
      let lastEmitBytes = 0;

      while (true) {
        resetInactivityTimer();
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        if (bytesLoaded + value.byteLength > MAX_FETCH_BYTES) {
          await reader.cancel().catch(() => {});
          return {
            ok: false,
            statusCode: 413,
            error: `Media size exceeds ${Math.round(MAX_FETCH_BYTES / (1024 * 1024))}MB limit.`,
          };
        }

        if (chunks.length === 0 && value.byteLength >= 16 && isHtmlPayloadBytes(value)) {
          await reader.cancel().catch(() => {});
          return {
            ok: false,
            statusCode: 403,
            error: 'HTML_RESPONSE',
          };
        }

        chunks.push(value);
        bytesLoaded += value.byteLength;

        const progress = bytesTotal
          ? Math.min(99, Math.round((bytesLoaded / bytesTotal) * 100))
          : Math.min(95, Math.round((bytesLoaded / (5 * 1024 * 1024)) * 50));
        const now = Date.now();
        if (
          now - lastEmitAt >= 250 ||
          (bytesTotal
            ? progress - lastEmitPct >= 5
            : bytesLoaded - lastEmitBytes >= 256 * 1024)
        ) {
          lastEmitAt = now;
          lastEmitPct = progress;
          lastEmitBytes = bytesLoaded;
          emitFetchProgress(requestId, mediaId, progress, bytesLoaded, bytesTotal);
        }
      }

      if (bytesLoaded === 0) {
        return { ok: false, statusCode: response.status, error: 'EMPTY_RESPONSE' };
      }

      merged = mergeChunks(chunks, bytesLoaded);
      if (isHtmlPayloadBytes(merged)) {
        return {
          ok: false,
          statusCode: 403,
          error: 'HTML_RESPONSE',
        };
      }

      emitFetchProgress(
        requestId,
        mediaId,
        100,
        merged.byteLength,
        bytesTotal ?? merged.byteLength,
      );
    }

    const mimeType = normalizeMimeType(rawContentType, merged, expectedType);
    const { objectUrl, blobSize } = createTrackedObjectUrl(merged, mimeType);
    return { ok: true, objectUrl, blobSize, mimeType };
  } catch (err) {
    if (timedOut) {
      return { ok: false, statusCode: 408, error: 'Request timed out.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export async function handleFetchMediaRequest(
  message: Extract<RuntimeMessage, { type: 'OFFSCREEN_FETCH_MEDIA' }>,
): Promise<Extract<RuntimeMessage, { type: 'OFFSCREEN_FETCH_RESULT' }>> {
  const rawCandidates = [message.url, ...(message.fallbackUrls ?? [])];
  const candidates: string[] = [];
  const seen = new Set<string>();
  for (const candidate of rawCandidates) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    candidates.push(trimmed);
  }

  if (candidates.length === 0) {
    return {
      type: 'OFFSCREEN_FETCH_RESULT',
      requestId: message.requestId,
      success: false,
      error: 'No valid media URLs provided.',
    };
  }

  let lastStatusCode: number | undefined;
  let lastError = 'All media URLs failed.';

  for (const candidate of candidates) {
    const attempt = await fetchCandidateMedia(
      candidate,
      message.requestId,
      message.mediaId,
      message.expectedType,
    );

    if (attempt.ok) {
      return {
        type: 'OFFSCREEN_FETCH_RESULT',
        requestId: message.requestId,
        success: true,
        objectUrl: attempt.objectUrl,
        blobSize: attempt.blobSize,
        mimeType: attempt.mimeType,
      };
    }

    if (attempt.statusCode !== undefined) {
      lastStatusCode = attempt.statusCode;
    }
    lastError = attempt.error;
  }

  return {
    type: 'OFFSCREEN_FETCH_RESULT',
    requestId: message.requestId,
    success: false,
    statusCode: lastStatusCode,
    error: lastError,
  };
}

export function handleRelayChunk(
  message: Extract<RuntimeMessage, { type: 'OFFSCREEN_RELAY_CHUNK' }>,
): { ok: boolean; error?: string } {
  const { requestId, chunkBase64 } = message;
  if (!requestId || typeof chunkBase64 !== 'string') {
    return { ok: false, error: 'Invalid relay chunk payload.' };
  }

  try {
    const binary = atob(chunkBase64);
    const chunk = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      chunk[i] = binary.charCodeAt(i);
    }

    const existing = relayBuffers.get(requestId) ?? [];
    let currentBytes = 0;
    for (const prev of existing) {
      currentBytes += prev.byteLength;
    }

    if (currentBytes + chunk.byteLength > MAX_FETCH_BYTES) {
      relayBuffers.delete(requestId);
      return {
        ok: false,
        error: `Relayed media size exceeds ${Math.round(MAX_FETCH_BYTES / (1024 * 1024))}MB limit.`,
      };
    }

    existing.push(chunk);
    relayBuffers.set(requestId, existing);
    return { ok: true };
  } catch (err) {
    relayBuffers.delete(requestId);
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function handleRelayComplete(
  message: Extract<RuntimeMessage, { type: 'OFFSCREEN_RELAY_COMPLETE' }>,
): {
  ok: boolean;
  objectUrl?: string;
  blobSize?: number;
  mimeType?: string;
  data?: { objectUrl: string; blobSize: number; mimeType: string };
  error?: string;
} {
  const { requestId, mimeType: rawMimeType } = message;
  const chunks = relayBuffers.get(requestId);
  relayBuffers.delete(requestId);

  if (!chunks || chunks.length === 0) {
    return { ok: false, error: 'No relay chunks found for request.' };
  }

  const blocked = isBlockedContentType(rawMimeType);
  if (blocked.blocked) {
    return { ok: false, error: 'HTML_RESPONSE' };
  }

  let totalBytes = 0;
  for (const chunk of chunks) {
    totalBytes += chunk.byteLength;
  }

  if (totalBytes === 0) {
    return { ok: false, error: 'EMPTY_RESPONSE' };
  }

  if (totalBytes > MAX_FETCH_BYTES) {
    return {
      ok: false,
      error: `Relayed media size exceeds ${Math.round(MAX_FETCH_BYTES / (1024 * 1024))}MB limit.`,
    };
  }

  const merged = mergeChunks(chunks, totalBytes);
  if (isHtmlPayloadBytes(merged)) {
    return { ok: false, error: 'HTML_RESPONSE' };
  }

  const mimeType = normalizeMimeType(rawMimeType, merged);
  const { objectUrl, blobSize } = createTrackedObjectUrl(merged, mimeType);
  return {
    ok: true,
    objectUrl,
    blobSize,
    mimeType,
    data: {
      objectUrl,
      blobSize,
      mimeType,
    },
  };
}

interface StreamFetchState {
  videoLoaded: number;
  videoTotal: number;
  audioLoaded: number;
  audioTotal: number;
}

async function fetchStreamBuffer(
  url: string,
  kind: 'video' | 'audio',
  state: StreamFetchState,
  signal: AbortSignal,
  onProgress: () => void,
): Promise<ArrayBuffer> {
  const response = await fetch(url, {
    credentials: 'omit',
    signal,
  });

  if (!response.ok) {
    throw new Error(`DASH ${kind} fetch failed with HTTP ${response.status}`);
  }

  const contentLengthHeader = response.headers.get('content-length');
  const contentLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;
  if (Number.isFinite(contentLength) && contentLength > 0) {
    if (kind === 'video') state.videoTotal = contentLength;
    else state.audioTotal = contentLength;

    if (state.videoTotal + state.audioTotal > MAX_MUX_BYTES) {
      throw new Error(
        `Combined DASH stream size exceeds ${Math.round(MAX_MUX_BYTES / (1024 * 1024))}MB limit.`,
      );
    }
  }

  if (!response.body) {
    const buffer = await response.arrayBuffer();
    if (kind === 'video') {
      state.videoLoaded = buffer.byteLength;
      state.videoTotal = Math.max(state.videoTotal, buffer.byteLength);
    } else {
      state.audioLoaded = buffer.byteLength;
      state.audioTotal = Math.max(state.audioTotal, buffer.byteLength);
    }
    if (state.videoLoaded + state.audioLoaded > MAX_MUX_BYTES) {
      throw new Error(
        `Combined DASH stream size exceeds ${Math.round(MAX_MUX_BYTES / (1024 * 1024))}MB limit.`,
      );
    }
    onProgress();
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    chunks.push(value);
    loaded += value.byteLength;
    if (kind === 'video') {
      state.videoLoaded = loaded;
    } else {
      state.audioLoaded = loaded;
    }

    if (state.videoLoaded + state.audioLoaded > MAX_MUX_BYTES) {
      await reader.cancel().catch(() => {});
      throw new Error(
        `Combined DASH stream size exceeds ${Math.round(MAX_MUX_BYTES / (1024 * 1024))}MB limit.`,
      );
    }

    onProgress();
  }

  return mergeChunks(chunks, loaded).buffer;
}

async function handleMuxRequest(
  message: Extract<RuntimeMessage, { type: 'OFFSCREEN_MUX_VIDEO' }>,
): Promise<Extract<RuntimeMessage, { type: 'OFFSCREEN_MUX_RESULT' }>> {
  const { requestId, videoUrl, audioUrl, mediaId } = message;
  const controller = new AbortController();

  const fetchState: StreamFetchState = {
    videoLoaded: 0,
    videoTotal: 0,
    audioLoaded: 0,
    audioTotal: 0,
  };

  let lastProgressEmitAt = 0;
  let lastProgressPct = -1;

  const reportFetchProgress = (force = false) => {
    const knownTotal = fetchState.videoTotal + fetchState.audioTotal;
    const loadedTotal = fetchState.videoLoaded + fetchState.audioLoaded;
    const pct =
      knownTotal > 0
        ? Math.min(64, Math.round((loadedTotal / knownTotal) * 64))
        : Math.min(60, Math.round((loadedTotal / (10 * 1024 * 1024)) * 30));

    const now = Date.now();
    if (force || (pct !== lastProgressPct && (pct - lastProgressPct >= 4 || now - lastProgressEmitAt >= 250))) {
      lastProgressPct = pct;
      lastProgressEmitAt = now;
      emitProgress(requestId, mediaId, 'fetching', pct);
    }
  };

  try {
    emitProgress(requestId, mediaId, 'fetching', 2);

    const [videoBuffer, audioBuffer] = await Promise.all([
      fetchStreamBuffer(videoUrl, 'video', fetchState, controller.signal, () => reportFetchProgress()),
      fetchStreamBuffer(audioUrl, 'audio', fetchState, controller.signal, () => reportFetchProgress()),
    ]).catch((err) => {
      controller.abort();
      throw err;
    });

    if (videoBuffer.byteLength + audioBuffer.byteLength > MAX_MUX_BYTES) {
      throw new Error(
        `Combined DASH stream size exceeds ${Math.round(MAX_MUX_BYTES / (1024 * 1024))}MB limit.`,
      );
    }

    emitProgress(requestId, mediaId, 'fetching', 65);

    let lastStagePct = 65;
    const mergedMp4 = muxDashVideoAndAudio(videoBuffer, audioBuffer, (stage, pct) => {
      if (pct !== lastStagePct) {
        lastStagePct = pct;
        emitProgress(requestId, mediaId, stage, pct);
      }
    });

    const blob = new Blob([mergedMp4], { type: 'video/mp4' });
    const objectUrl = URL.createObjectURL(blob);
    activeObjectUrls.add(objectUrl);

    emitProgress(requestId, mediaId, 'muxing', 100);

    return {
      type: 'OFFSCREEN_MUX_RESULT',
      requestId,
      success: true,
      objectUrl,
      blobSize: mergedMp4.byteLength,
      mimeType: 'video/mp4',
    };
  } catch (err) {
    const messageText = err instanceof Error ? err.message : String(err);
    return {
      type: 'OFFSCREEN_MUX_RESULT',
      requestId,
      success: false,
      error: messageText,
    };
  }
}

export function hasActiveObjectUrl(objectUrl: string): boolean {
  return activeObjectUrls.has(objectUrl);
}

export function hasRelayBuffer(requestId: string): boolean {
  return relayBuffers.has(requestId);
}

export function handleOffscreenMessage(
  message: RuntimeMessage,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
): boolean | void {
  if (!message || typeof message !== 'object') return;

  if (message.type === 'OFFSCREEN_FETCH_MEDIA') {
    void handleFetchMediaRequest(message).then((result) => {
      try {
        sendResponse(result);
      } catch {
        // Ignore if message channel closed
      }
    });
    return true;
  }

  if (message.type === 'OFFSCREEN_RELAY_CHUNK') {
    sendResponse(handleRelayChunk(message));
    return;
  }

  if (message.type === 'OFFSCREEN_RELAY_COMPLETE') {
    sendResponse(handleRelayComplete(message));
    return;
  }

  if (message.type === 'OFFSCREEN_MUX_VIDEO') {
    void handleMuxRequest(message).then((result) => {
      try {
        sendResponse(result);
      } catch {
        // Ignore if message channel closed
      }
    });
    return true;
  }

  if (message.type === 'OFFSCREEN_REVOKE_URL') {
    if (message.objectUrl) {
      try {
        URL.revokeObjectURL(message.objectUrl);
      } catch {
        // Ignore invalid URL
      }
      activeObjectUrls.delete(message.objectUrl);
    }
    sendResponse({ ok: true });
    return;
  }
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage?.addListener) {
  chrome.runtime.onMessage.addListener(handleOffscreenMessage);
}
