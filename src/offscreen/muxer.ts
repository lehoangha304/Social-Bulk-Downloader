import * as MP4Box from 'mp4box';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

/** Maximum combined video + audio byte size allowed for in-memory offscreen muxing (400 MiB). */
export const MAX_MUX_BYTES = 400 * 1024 * 1024;

export type MuxProgressStage = 'fetching' | 'demuxing' | 'muxing';

export interface DemuxedSample {
  data: Uint8Array<ArrayBuffer>;
  isSync: boolean;
  dts: number;
  cts: number;
  duration: number;
  timescale: number;
}

export interface DemuxedTrackData {
  kind: 'video' | 'audio';
  codec: string;
  timescale: number;
  width?: number;
  height?: number;
  sampleRate?: number;
  numberOfChannels?: number;
  decoderDescription?: Uint8Array<ArrayBuffer>;
  samples: DemuxedSample[];
}

export class MuxCodecUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MuxCodecUnsupportedError';
  }
}

export function mapVideoCodecForMuxer(codec: string): 'avc' | 'hevc' {
  const normalized = codec.trim().toLowerCase();
  if (/^(avc1|avc3|avc)/.test(normalized)) {
    return 'avc';
  }
  if (/^(hvc1|hev1|hvc|hev)/.test(normalized)) {
    return 'hevc';
  }
  throw new MuxCodecUnsupportedError(
    `Unsupported video codec "${codec}" for pure-JS MP4 muxing (expected H.264 avc1/avc3 or HEVC hvc1/hev1).`,
  );
}

export function mapAudioCodecForMuxer(codec: string): 'aac' | 'opus' {
  const normalized = codec.trim().toLowerCase();
  if (/^(mp4a|aac)/.test(normalized)) {
    return 'aac';
  }
  if (/^opus/.test(normalized)) {
    return 'opus';
  }
  throw new MuxCodecUnsupportedError(
    `Unsupported audio codec "${codec}" for pure-JS MP4 muxing (expected AAC mp4a or Opus).`,
  );
}

/**
 * Converts a timestamp or duration in track timescale units into integer microseconds.
 */
export function ticksToMicroseconds(ticks: number, timescale: number): number {
  if (!Number.isFinite(ticks) || !Number.isFinite(timescale) || timescale <= 0) {
    return 0;
  }
  return Math.round((ticks / timescale) * 1_000_000);
}

export interface NormalizedSampleTiming {
  timestampUs: number;
  durationUs: number;
  compositionTimeOffsetUs: number;
  dtsUs: number;
}

/**
 * Normalizes raw ISO-BMFF sample timings (`dts`, `cts`, `duration`, `timescale`) into
 * microsecond arguments compatible with `mp4-muxer`'s monotonic DTS and non-negative PTS rules.
 */
export function normalizeTrackTimings(samples: DemuxedSample[]): NormalizedSampleTiming[] {
  if (samples.length === 0) {
    return [];
  }

  let minCts = Infinity;
  for (const s of samples) {
    if (s.cts < minCts) {
      minCts = s.cts;
    }
  }
  const baseTicks = Math.min(samples[0].dts, minCts);

  let prevDtsUs = 0;
  const result: NormalizedSampleTiming[] = new Array(samples.length);

  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    const timescale = sample.timescale > 0 ? sample.timescale : 90_000;

    let dtsUs = ticksToMicroseconds(sample.dts - baseTicks, timescale);
    if (i === 0 && dtsUs < 0) {
      dtsUs = 0;
    }
    if (dtsUs < prevDtsUs) {
      dtsUs = prevDtsUs;
    }
    prevDtsUs = dtsUs;

    const ctsUs = Math.max(0, ticksToMicroseconds(sample.cts - baseTicks, timescale));
    const compositionTimeOffsetUs = ctsUs - dtsUs;
    const durationUs = Math.max(1, ticksToMicroseconds(sample.duration, timescale));

    result[i] = {
      timestampUs: ctsUs,
      durationUs,
      compositionTimeOffsetUs,
      dtsUs,
    };
  }

  return result;
}

function serializeBoxPayloadWithoutHeader(box: { write: (stream: MP4Box.DataStream) => void }): Uint8Array<ArrayBuffer> | undefined {
  try {
    const stream = new MP4Box.DataStream(undefined, 0, MP4Box.Endianness.BIG_ENDIAN);
    box.write(stream);
    const written = stream.getPosition();
    if (written > 8) {
      return new Uint8Array(stream.buffer.slice(8, written));
    }
  } catch {
    // Ignore serialization failure and let fallback/error handling deal with missing description
  }
  return undefined;
}

function extractDecoderDescriptionFromEntry(
  entry: unknown,
  kind: 'video' | 'audio',
): Uint8Array<ArrayBuffer> | undefined {
  if (!entry || typeof entry !== 'object') {
    return undefined;
  }
  const e = entry as Record<string, unknown>;

  if (kind === 'video') {
    const avcC = e.avcC as { write?: (stream: MP4Box.DataStream) => void } | undefined;
    if (avcC && typeof avcC.write === 'function') {
      const bytes = serializeBoxPayloadWithoutHeader(avcC as { write: (stream: MP4Box.DataStream) => void });
      if (bytes) return bytes;
    }

    const hvcC = e.hvcC as { write?: (stream: MP4Box.DataStream) => void } | undefined;
    if (hvcC && typeof hvcC.write === 'function') {
      const bytes = serializeBoxPayloadWithoutHeader(hvcC as { write: (stream: MP4Box.DataStream) => void });
      if (bytes) return bytes;
    }

    return undefined;
  }

  // Audio: extract MPEG-4 AudioSpecificConfig (tag 0x05) inside esds -> ES_Descriptor -> DecoderConfigDescriptor
  const esds = (e.esds ?? (e.wave as Record<string, unknown> | undefined)?.esds) as
    | { esd?: { findDescriptor?: (tag: number) => { findDescriptor?: (tag: number) => { data?: Uint8Array }; data?: Uint8Array } } }
    | undefined;

  const esd = esds?.esd;
  if (esd && typeof esd.findDescriptor === 'function') {
    const dcd = esd.findDescriptor(4);
    const dsi = dcd && typeof dcd.findDescriptor === 'function' ? dcd.findDescriptor(5) : undefined;
    if (dsi?.data && dsi.data.byteLength > 0) {
      return new Uint8Array(dsi.data.slice());
    }
  }

  return undefined;
}

/**
 * Demuxes a single-track ISO-BMFF (standard or fragmented DASH MP4) buffer using `mp4box`.
 */
export function demuxSingleTrack(
  buffer: ArrayBuffer,
  expectedKind: 'video' | 'audio',
): DemuxedTrackData {
  if (!buffer || buffer.byteLength === 0) {
    throw new Error(`Empty ${expectedKind} buffer cannot be demuxed.`);
  }

  const mp4boxfile = MP4Box.createFile(true);
  let parseError: string | null = null;
  let selectedTrack: MP4Box.Track | null = null;
  let decoderDescription: Uint8Array<ArrayBuffer> | undefined;
  const extractedSamples: DemuxedSample[] = [];

  mp4boxfile.onError = (_module, message) => {
    parseError = message;
  };

  mp4boxfile.onReady = (info) => {
    const track = info.tracks.find((t) =>
      expectedKind === 'video' ? Boolean(t.video) : Boolean(t.audio),
    );
    if (!track) {
      return;
    }
    selectedTrack = track;

    const trak = mp4boxfile.getTrackById(track.id);
    const firstEntry = trak?.mdia?.minf?.stbl?.stsd?.entries?.[0];
    decoderDescription = extractDecoderDescriptionFromEntry(firstEntry, expectedKind);

    mp4boxfile.setExtractionOptions(track.id, expectedKind, { nbSamples: 1000 });
    mp4boxfile.start();
  };

  mp4boxfile.onSamples = (trackId, _user, samples) => {
    if (!samples || samples.length === 0) return;

    if (!decoderDescription && samples[0]?.description) {
      decoderDescription = extractDecoderDescriptionFromEntry(samples[0].description, expectedKind);
    }

    const fallbackTimescale = selectedTrack?.timescale || 90_000;
    for (const sample of samples) {
      extractedSamples.push({
        data: sample.data ?? new Uint8Array(0),
        isSync: Boolean(sample.is_sync),
        dts: sample.dts,
        cts: sample.cts,
        duration: sample.duration,
        timescale: sample.timescale || fallbackTimescale,
      });
    }

    const lastSample = samples[samples.length - 1];
    if (lastSample && typeof lastSample.number === 'number') {
      mp4boxfile.releaseUsedSamples(trackId, lastSample.number + 1);
    }
  };

  let mp4Buf = buffer as MP4Box.MP4BoxBuffer;
  try {
    mp4Buf.fileStart = 0;
  } catch {
    mp4Buf = buffer.slice(0) as MP4Box.MP4BoxBuffer;
    mp4Buf.fileStart = 0;
  }
  mp4boxfile.appendBuffer(mp4Buf);
  mp4boxfile.flush();

  if (parseError && !selectedTrack) {
    throw new Error(`Failed to parse ${expectedKind} MP4 stream: ${parseError}`);
  }
  if (!selectedTrack) {
    throw new Error(`No ${expectedKind} track found in DASH MP4 segment.`);
  }

  const resolvedTrack: MP4Box.Track = selectedTrack;

  if (extractedSamples.length === 0) {
    throw new Error(`The ${expectedKind} track contains 0 demuxable samples.`);
  }

  if (expectedKind === 'video') {
    const width = Math.round(resolvedTrack.video?.width || resolvedTrack.track_width || 0);
    const height = Math.round(resolvedTrack.video?.height || resolvedTrack.track_height || 0);
    if (width <= 0 || height <= 0) {
      throw new Error(`Invalid video dimensions (${width}x${height}) in DASH track.`);
    }
    return {
      kind: 'video',
      codec: resolvedTrack.codec,
      timescale: resolvedTrack.timescale || 90_000,
      width,
      height,
      decoderDescription,
      samples: extractedSamples,
    };
  }

  const sampleRate = Math.round(resolvedTrack.audio?.sample_rate || resolvedTrack.timescale || 44_100);
  const numberOfChannels = Math.round(resolvedTrack.audio?.channel_count || 2);
  return {
    kind: 'audio',
    codec: resolvedTrack.codec,
    timescale: resolvedTrack.timescale || sampleRate,
    sampleRate,
    numberOfChannels,
    decoderDescription,
    samples: extractedSamples,
  };
}

export interface MuxDashResult {
  buffer: ArrayBuffer;
  videoCodec: string;
  audioCodec: string;
  videoSampleCount: number;
  audioSampleCount: number;
}

/**
 * Demuxes separate Facebook DASH video and audio MP4 buffers with `mp4box` and
 * remuxes them into a single standard fast-start MP4 `ArrayBuffer` using `mp4-muxer`.
 */
export function muxDashVideoAndAudio(
  videoBuffer: ArrayBuffer,
  audioBuffer: ArrayBuffer,
  onStageProgress?: (stage: Exclude<MuxProgressStage, 'fetching'>, progress: number) => void,
): ArrayBuffer {
  onStageProgress?.('demuxing', 68);
  const videoTrack = demuxSingleTrack(videoBuffer, 'video');
  onStageProgress?.('demuxing', 76);
  const audioTrack = demuxSingleTrack(audioBuffer, 'audio');
  onStageProgress?.('demuxing', 82);

  const muxVideoCodec = mapVideoCodecForMuxer(videoTrack.codec);
  const muxAudioCodec = mapAudioCodecForMuxer(audioTrack.codec);

  if ((muxVideoCodec === 'avc' || muxVideoCodec === 'hevc') && !videoTrack.decoderDescription) {
    throw new Error(
      `Missing decoder configuration (${muxVideoCodec === 'avc' ? 'avcC' : 'hvcC'}) for video codec "${videoTrack.codec}".`,
    );
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: muxVideoCodec,
      width: videoTrack.width!,
      height: videoTrack.height!,
    },
    audio: {
      codec: muxAudioCodec,
      numberOfChannels: audioTrack.numberOfChannels!,
      sampleRate: audioTrack.sampleRate!,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  onStageProgress?.('muxing', 85);

  const videoTimings = normalizeTrackTimings(videoTrack.samples);
  const audioTimings = normalizeTrackTimings(audioTrack.samples);

  for (let i = 0; i < videoTrack.samples.length; i += 1) {
    const sample = videoTrack.samples[i];
    const timing = videoTimings[i];
    const meta: EncodedVideoChunkMetadata | undefined =
      i === 0 && videoTrack.decoderDescription
        ? {
            decoderConfig: {
              codec: videoTrack.codec,
              description: videoTrack.decoderDescription,
              codedWidth: videoTrack.width,
              codedHeight: videoTrack.height,
            },
          }
        : undefined;

    muxer.addVideoChunkRaw(
      sample.data,
      sample.isSync ? 'key' : 'delta',
      timing.timestampUs,
      timing.durationUs,
      meta,
      timing.compositionTimeOffsetUs,
    );
  }

  onStageProgress?.('muxing', 92);

  for (let i = 0; i < audioTrack.samples.length; i += 1) {
    const sample = audioTrack.samples[i];
    const timing = audioTimings[i];
    const meta: EncodedAudioChunkMetadata | undefined =
      i === 0 && audioTrack.decoderDescription
        ? {
            decoderConfig: {
              codec: audioTrack.codec,
              sampleRate: audioTrack.sampleRate!,
              numberOfChannels: audioTrack.numberOfChannels!,
              description: audioTrack.decoderDescription,
            },
          }
        : undefined;

    muxer.addAudioChunkRaw(
      sample.data,
      sample.isSync ? 'key' : 'delta',
      timing.timestampUs,
      timing.durationUs,
      meta,
    );
  }

  muxer.finalize();
  onStageProgress?.('muxing', 99);

  return target.buffer;
}
