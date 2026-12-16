import { describe, expect, it } from 'vitest';
import * as MP4Box from 'mp4box';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  type DemuxedSample,
  demuxSingleTrack,
  mapAudioCodecForMuxer,
  mapVideoCodecForMuxer,
  MuxCodecUnsupportedError,
  muxDashVideoAndAudio,
  normalizeTrackTimings,
  ticksToMicroseconds,
} from './muxer';

// Minimal valid AVCDecoderConfigurationRecord (Baseline profile 3.0, 1 SPS + 1 PPS)
const SYNTHETIC_AVC_DESCRIPTION = new Uint8Array([
  0x01, // configurationVersion
  0x42, // AVCProfileIndication (Baseline)
  0xc0, // profile_compatibility
  0x1e, // AVCLevelIndication (3.0)
  0xff, // lengthSizeMinusOne = 3 (4-byte NALU length)
  0xe1, // numOfSequenceParameterSets = 1
  0x00, 0x04, // SPS length
  0x67, 0x42, 0xc0, 0x1e, // SPS NALU
  0x01, // numOfPictureParameterSets = 1
  0x00, 0x04, // PPS length
  0x68, 0xce, 0x3c, 0x80, // PPS NALU
]);

function buildSyntheticVideoMp4(): ArrayBuffer {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: 640,
      height: 360,
    },
    fastStart: 'in-memory',
  });

  // 4-byte length-prefixed NALU frames with B-frame CTS offset on frame 0
  const idrSample = new Uint8Array([0x00, 0x00, 0x00, 0x04, 0x65, 0x88, 0x84, 0x21]);
  const deltaSample = new Uint8Array([0x00, 0x00, 0x00, 0x04, 0x41, 0x9a, 0x22, 0x11]);

  muxer.addVideoChunkRaw(
    idrSample,
    'key',
    0,
    33_333,
    {
      decoderConfig: {
        codec: 'avc1.42c01e',
        description: SYNTHETIC_AVC_DESCRIPTION,
      },
    },
    0,
  );
  muxer.addVideoChunkRaw(deltaSample, 'delta', 66_667, 33_333, undefined, 33_334);
  muxer.addVideoChunkRaw(deltaSample, 'delta', 66_667, 33_333, undefined, 0);

  muxer.finalize();
  return target.buffer;
}

function buildSyntheticAudioMp4(): ArrayBuffer {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    audio: {
      codec: 'aac',
      numberOfChannels: 2,
      sampleRate: 44_100,
    },
    fastStart: 'in-memory',
  });

  const aacFrame = new Uint8Array([0x21, 0x10, 0x04, 0x60, 0x8c, 0x1c]);
  const frameDurationUs = Math.round((1024 / 44_100) * 1_000_000);

  for (let i = 0; i < 4; i += 1) {
    muxer.addAudioChunkRaw(aacFrame, 'key', i * frameDurationUs, frameDurationUs);
  }

  muxer.finalize();
  return target.buffer;
}

function inspectMp4WithMp4Box(buffer: ArrayBuffer): Promise<MP4Box.Movie> {
  return new Promise((resolve, reject) => {
    const file = MP4Box.createFile(true);
    file.onError = (_mod, msg) => reject(new Error(msg));
    file.onReady = (info) => resolve(info);
    const mp4Buf = buffer.slice(0) as MP4Box.MP4BoxBuffer;
    mp4Buf.fileStart = 0;
    file.appendBuffer(mp4Buf);
    file.flush();
  });
}

describe('Offscreen pure-JS MP4 muxer', () => {
  it('maps supported video and audio codecs and rejects unsupported ones cleanly', () => {
    expect(mapVideoCodecForMuxer('avc1.64001f')).toBe('avc');
    expect(mapVideoCodecForMuxer('avc3.4d401f')).toBe('avc');
    expect(mapVideoCodecForMuxer('hvc1.1.6.L93.B0')).toBe('hevc');
    expect(mapVideoCodecForMuxer('hev1.1.6.L93.B0')).toBe('hevc');
    expect(() => mapVideoCodecForMuxer('vp09.00.10.08')).toThrow(MuxCodecUnsupportedError);

    expect(mapAudioCodecForMuxer('mp4a.40.2')).toBe('aac');
    expect(mapAudioCodecForMuxer('mp4a.40.5')).toBe('aac');
    expect(mapAudioCodecForMuxer('opus')).toBe('opus');
    expect(() => mapAudioCodecForMuxer('ec-3')).toThrow(MuxCodecUnsupportedError);
  });

  it('converts timescale ticks and normalizes B-frame CTS/DTS timings to microseconds', () => {
    expect(ticksToMicroseconds(90_000, 90_000)).toBe(1_000_000);
    expect(ticksToMicroseconds(1024, 44_100)).toBe(23_220);

    const samples: DemuxedSample[] = [
      {
        data: new Uint8Array([1]),
        isSync: true,
        dts: 1000,
        cts: 1000,
        duration: 3000,
        timescale: 90_000,
      },
      {
        data: new Uint8Array([2]),
        isSync: false,
        dts: 4000,
        cts: 10_000, // B-frame presentation ahead of decode timestamp
        duration: 3000,
        timescale: 90_000,
      },
      {
        data: new Uint8Array([3]),
        isSync: false,
        dts: 7000,
        cts: 7000,
        duration: 3000,
        timescale: 90_000,
      },
    ];

    const timings = normalizeTrackTimings(samples);
    expect(timings).toHaveLength(3);
    expect(timings[0].dtsUs).toBe(0);
    expect(timings[0].timestampUs).toBe(0);
    expect(timings[0].compositionTimeOffsetUs).toBe(0);

    // Sample 1: dts = 3000 ticks (33333 us), cts = 9000 ticks (100000 us)
    expect(timings[1].dtsUs).toBe(33_333);
    expect(timings[1].timestampUs).toBe(100_000);
    expect(timings[1].compositionTimeOffsetUs).toBe(66_667);

    // Sample 2: dts = 6000 ticks (66667 us), cts = 6000 ticks (66667 us)
    expect(timings[2].dtsUs).toBe(66_667);
    expect(timings[2].timestampUs).toBe(66_667);
    expect(timings[2].compositionTimeOffsetUs).toBe(0);
  });

  it('demuxes separate video and audio MP4 tracks and remuxes them into a valid fast-start MP4', async () => {
    const videoMp4 = buildSyntheticVideoMp4();
    const audioMp4 = buildSyntheticAudioMp4();

    const demuxedVideo = demuxSingleTrack(videoMp4, 'video');
    expect(demuxedVideo.width).toBe(640);
    expect(demuxedVideo.height).toBe(360);
    expect(demuxedVideo.samples).toHaveLength(3);
    expect(demuxedVideo.decoderDescription).toEqual(SYNTHETIC_AVC_DESCRIPTION);

    const demuxedAudio = demuxSingleTrack(audioMp4, 'audio');
    expect(demuxedAudio.sampleRate).toBe(44_100);
    expect(demuxedAudio.numberOfChannels).toBe(2);
    expect(demuxedAudio.samples).toHaveLength(4);
    expect(demuxedAudio.decoderDescription).toBeDefined();

    const stages: string[] = [];
    const mergedMp4 = muxDashVideoAndAudio(videoMp4, audioMp4, (stage) => {
      stages.push(stage);
    });

    expect(mergedMp4.byteLength).toBeGreaterThan(200);
    expect(stages).toContain('demuxing');
    expect(stages).toContain('muxing');

    const info = await inspectMp4WithMp4Box(mergedMp4);
    expect(info.isProgressive).toBe(true); // fastStart: 'in-memory' places moov before mdat
    expect(info.tracks).toHaveLength(2);

    const outVideo = info.tracks.find((t) => Boolean(t.video));
    const outAudio = info.tracks.find((t) => Boolean(t.audio));
    expect(outVideo).toBeDefined();
    expect(outAudio).toBeDefined();
    expect(outVideo?.video?.width).toBe(640);
    expect(outVideo?.video?.height).toBe(360);
    expect(outVideo?.nb_samples).toBe(3);
    expect(outAudio?.audio?.sample_rate).toBe(44_100);
    expect(outAudio?.audio?.channel_count).toBe(2);
    expect(outAudio?.nb_samples).toBe(4);
  });
});
