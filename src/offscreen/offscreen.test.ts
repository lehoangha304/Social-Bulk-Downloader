import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeMessage } from '@shared/types';
import {
  handleFetchMediaRequest,
  handleOffscreenMessage,
  handleRelayChunk,
  handleRelayComplete,
  hasActiveObjectUrl,
  hasRelayBuffer,
  isHtmlPayloadBytes,
  MAX_FETCH_BYTES,
  normalizeMimeType,
} from './offscreen';

function makeStreamResponse(
  chunks: Uint8Array[],
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: init.status ?? 200,
    headers: init.headers,
  });
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

describe('Offscreen authenticated media fetcher & relay', () => {
  const sentMessages: RuntimeMessage[] = [];
  let urlCounter = 0;
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    sentMessages.length = 0;
    urlCounter = 0;

    vi.stubGlobal('chrome', {
      runtime: {
        sendMessage: vi.fn(async (msg: RuntimeMessage) => {
          sentMessages.push(msg);
          return undefined;
        }),
      },
    });

    if (typeof URL.createObjectURL !== 'function') {
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        writable: true,
        value: () => 'blob:mock',
      });
    }
    if (typeof URL.revokeObjectURL !== 'function') {
      Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        writable: true,
        value: () => {},
      });
    }

    createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:offscreen-${++urlCounter}`);
    revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('detects HTML payloads in first bytes regardless of whitespace, BOM, or casing', () => {
    const enc = new TextEncoder();
    expect(isHtmlPayloadBytes(enc.encode('<!DOCTYPE html><html></html>'))).toBe(true);
    expect(isHtmlPayloadBytes(enc.encode('  \n<HTML><head></head></html>'))).toBe(true);
    expect(isHtmlPayloadBytes(enc.encode('\uFEFF<head><title>Login</title></head>'))).toBe(true);
    expect(isHtmlPayloadBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]))).toBe(false);
  });

  it('normalizes MIME types and sniffs magic bytes when header is generic', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const mp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);

    expect(normalizeMimeType('video/mp4; codecs="avc1.42E01E"', mp4, 'video')).toBe('video/mp4');
    expect(normalizeMimeType('image/jpg', jpeg, 'photo')).toBe('image/jpeg');
    expect(normalizeMimeType('application/octet-stream', jpeg, 'photo')).toBe('image/jpeg');
    expect(normalizeMimeType(null, mp4, 'reel')).toBe('video/mp4');
    expect(normalizeMimeType(null, mp4, 'audio')).toBe('audio/mp4');
  });

  it('fetches authenticated media with credentials include + unsafe-url referrerPolicy and emits progress', async () => {
    const chunk1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const chunk2 = new Uint8Array([0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const totalBytes = chunk1.byteLength + chunk2.byteLength;

    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.credentials).toBe('include');
      expect(init?.referrerPolicy).toBe('unsafe-url');
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return makeStreamResponse([chunk1, chunk2], {
        status: 200,
        headers: {
          'content-type': 'image/jpeg; charset=binary',
          'content-length': String(totalBytes),
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleFetchMediaRequest({
      type: 'OFFSCREEN_FETCH_MEDIA',
      requestId: 'req-1',
      url: 'https://scontent.xx.fbcdn.net/photo.jpg',
      mediaId: 'media-1',
      expectedType: 'photo',
    });

    expect(result).toEqual({
      type: 'OFFSCREEN_FETCH_RESULT',
      requestId: 'req-1',
      success: true,
      objectUrl: 'blob:offscreen-1',
      blobSize: totalBytes,
      mimeType: 'image/jpeg',
    });
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(hasActiveObjectUrl('blob:offscreen-1')).toBe(true);

    const progressEvents = sentMessages.filter(
      (m): m is Extract<RuntimeMessage, { type: 'OFFSCREEN_FETCH_PROGRESS' }> =>
        m.type === 'OFFSCREEN_FETCH_PROGRESS',
    );
    expect(progressEvents.length).toBeGreaterThanOrEqual(2);
    expect(progressEvents[0]).toMatchObject({
      requestId: 'req-1',
      mediaId: 'media-1',
      progress: 0,
      bytesLoaded: 0,
      bytesTotal: totalBytes,
    });
    expect(progressEvents[progressEvents.length - 1]).toMatchObject({
      requestId: 'req-1',
      mediaId: 'media-1',
      progress: 100,
      bytesLoaded: totalBytes,
      bytesTotal: totalBytes,
    });

    // Verify OFFSCREEN_REVOKE_URL cleans up tracking
    const revokeResponse = vi.fn();
    handleOffscreenMessage(
      { type: 'OFFSCREEN_REVOKE_URL', objectUrl: 'blob:offscreen-1' },
      {} as chrome.runtime.MessageSender,
      revokeResponse,
    );
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:offscreen-1');
    expect(hasActiveObjectUrl('blob:offscreen-1')).toBe(false);
    expect(revokeResponse).toHaveBeenCalledWith({ ok: true });
  });

  it('tries fallbackUrls sequentially when mirrors return HTTP errors, HTML/JSON headers, or HTML body bytes', async () => {
    const enc = new TextEncoder();
    const validMp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);

    const fetchMock = vi
      .fn()
      // 1. HTTP 403
      .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
      // 2. text/html content-type even with 200 OK
      .mockResolvedValueOnce(
        makeStreamResponse([enc.encode('ok')], {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      )
      // 3. application/json content-type
      .mockResolvedValueOnce(
        makeStreamResponse([enc.encode('{"error":"expired"}')], {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      // 4. video/mp4 header but HTML body bytes split across tiny chunks
      .mockResolvedValueOnce(
        makeStreamResponse([enc.encode('<!doc'), enc.encode('type html><html>login</html>')], {
          status: 200,
          headers: { 'content-type': 'video/mp4' },
        }),
      )
      // 5. Succeeds on final mirror
      .mockResolvedValueOnce(
        makeStreamResponse([validMp4], {
          status: 200,
          headers: { 'content-type': 'video/mp4', 'content-length': String(validMp4.byteLength) },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const result = await handleFetchMediaRequest({
      type: 'OFFSCREEN_FETCH_MEDIA',
      requestId: 'req-fallback',
      url: 'https://cdn1.example.com/v.mp4',
      fallbackUrls: [
        'https://cdn2.example.com/v.mp4',
        'https://cdn3.example.com/v.mp4',
        'https://cdn4.example.com/v.mp4',
        'https://cdn5.example.com/v.mp4',
      ],
      mediaId: 'vid-1',
      expectedType: 'video',
    });

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(result).toEqual({
      type: 'OFFSCREEN_FETCH_RESULT',
      requestId: 'req-fallback',
      success: true,
      objectUrl: 'blob:offscreen-1',
      blobSize: validMp4.byteLength,
      mimeType: 'video/mp4',
    });
  });

  it('returns failure with last statusCode and error when all candidates fail', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }))
      .mockResolvedValueOnce(
        new Response('<html>Challenge</html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleFetchMediaRequest({
      type: 'OFFSCREEN_FETCH_MEDIA',
      requestId: 'req-fail',
      url: 'https://cdn1.example.com/v.mp4',
      fallbackUrls: ['https://cdn2.example.com/v.mp4'],
      mediaId: 'vid-fail',
      expectedType: 'video',
    });

    expect(result).toEqual({
      type: 'OFFSCREEN_FETCH_RESULT',
      requestId: 'req-fail',
      success: false,
      statusCode: 403,
      error: 'HTML_RESPONSE',
    });
  });

  it('rejects responses whose content-length exceeds MAX_FETCH_BYTES', async () => {
    const fetchMock = vi.fn(async () =>
      makeStreamResponse([new Uint8Array([1, 2, 3])], {
        status: 200,
        headers: {
          'content-type': 'video/mp4',
          'content-length': String(MAX_FETCH_BYTES + 1),
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await handleFetchMediaRequest({
      type: 'OFFSCREEN_FETCH_MEDIA',
      requestId: 'req-large',
      url: 'https://cdn.example.com/huge.mp4',
      mediaId: 'vid-huge',
      expectedType: 'video',
    });

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(413);
  });

  it('buffers OFFSCREEN_RELAY_CHUNK and assembles Blob on OFFSCREEN_RELAY_COMPLETE synchronously', () => {
    const part1 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
    const part2 = new Uint8Array([0x6d, 0x70, 0x34, 0x32]);
    const reqId = 'relay-1';

    const chunkReply1 = vi.fn();
    const ret1 = handleOffscreenMessage(
      { type: 'OFFSCREEN_RELAY_CHUNK', requestId: reqId, chunkBase64: encodeBase64(part1) },
      {} as chrome.runtime.MessageSender,
      chunkReply1,
    );
    expect(ret1).toBeUndefined();
    expect(chunkReply1).toHaveBeenCalledWith({ ok: true });
    expect(hasRelayBuffer(reqId)).toBe(true);

    const chunkReply2 = vi.fn();
    handleOffscreenMessage(
      { type: 'OFFSCREEN_RELAY_CHUNK', requestId: reqId, chunkBase64: encodeBase64(part2) },
      {} as chrome.runtime.MessageSender,
      chunkReply2,
    );
    expect(chunkReply2).toHaveBeenCalledWith({ ok: true });

    const completeReply = vi.fn();
    const retComplete = handleOffscreenMessage(
      {
        type: 'OFFSCREEN_RELAY_COMPLETE',
        requestId: reqId,
        mimeType: 'video/mp4; codecs="avc1"',
        totalBytes: part1.byteLength + part2.byteLength,
      },
      {} as chrome.runtime.MessageSender,
      completeReply,
    );
    expect(retComplete).toBeUndefined();
    expect(hasRelayBuffer(reqId)).toBe(false);
    expect(completeReply).toHaveBeenCalledWith({
      ok: true,
      objectUrl: 'blob:offscreen-1',
      blobSize: part1.byteLength + part2.byteLength,
      mimeType: 'video/mp4',
      data: {
        objectUrl: 'blob:offscreen-1',
        blobSize: part1.byteLength + part2.byteLength,
        mimeType: 'video/mp4',
      },
    });
    expect(hasActiveObjectUrl('blob:offscreen-1')).toBe(true);
  });

  it('rejects HTML bytes in OFFSCREEN_RELAY_COMPLETE and cleans up relayBuffers', () => {
    const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html>blocked</html>');
    const reqId = 'relay-html';

    expect(
      handleRelayChunk({
        type: 'OFFSCREEN_RELAY_CHUNK',
        requestId: reqId,
        chunkBase64: encodeBase64(htmlBytes),
      }),
    ).toEqual({ ok: true });
    expect(hasRelayBuffer(reqId)).toBe(true);

    const complete = handleRelayComplete({
      type: 'OFFSCREEN_RELAY_COMPLETE',
      requestId: reqId,
      mimeType: 'video/mp4',
      totalBytes: htmlBytes.byteLength,
    });
    expect(complete).toEqual({ ok: false, error: 'HTML_RESPONSE' });
    expect(hasRelayBuffer(reqId)).toBe(false);
  });
});
