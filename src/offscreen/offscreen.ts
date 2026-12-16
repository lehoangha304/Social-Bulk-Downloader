import type { RuntimeMessage } from '@shared/types';
import { MAX_MUX_BYTES, muxDashVideoAndAudio, type MuxProgressStage } from './muxer';

const activeObjectUrls = new Set<string>();

function emitProgress(
  requestId: string,
  mediaId: string,
  stage: MuxProgressStage,
  progress: number,
): void {
  const msg: RuntimeMessage = {
    type: 'OFFSCREEN_MUX_PROGRESS',
    requestId,
    mediaId,
    stage,
    progress: Math.max(0, Math.min(100, Math.round(progress))),
  };
  try {
    void chrome.runtime.sendMessage(msg).catch(() => {});
  } catch {
    // Ignore when no listeners are active
  }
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

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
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

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, _sender, sendResponse): boolean | void => {
    if (!message || typeof message !== 'object') return;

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
  },
);
