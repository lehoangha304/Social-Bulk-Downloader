import { describe, expect, it } from 'vitest';
import {
  extractTikTokMediaFromPayload,
  isTikTokHostname,
  parseTikTokHydrationScripts,
} from './tt-parser';

describe('tiktok parser', () => {
  it('identifies TikTok hostnames accurately', () => {
    expect(isTikTokHostname('www.tiktok.com')).toBe(true);
    expect(isTikTokHostname('tiktok.com')).toBe(true);
    expect(isTikTokHostname('vm.tiktok.com')).toBe(true);
    expect(isTikTokHostname('vt.tiktok.com')).toBe(true);
    expect(isTikTokHostname('m.tiktok.com')).toBe(true);
    expect(isTikTokHostname('instagram.com')).toBe(false);
    expect(isTikTokHostname('not-tiktok.com')).toBe(false);
  });

  it('prefers highest-resolution/bitrate H.264 for url/hdUrl, sets sdUrl and hevcUrl, and extracts companion mp3 audio', () => {
    const payload = {
      itemList: [
        {
          id: '739000111222',
          desc: 'City night timelapse',
          createTime: 1740000000,
          author: {
            uniqueId: 'night_walker',
            nickname: 'Night Walker',
          },
          video: {
            duration: 15,
            width: 1080,
            height: 1920,
            cover: 'https://p16-sign.tiktokcdn-us.com/cover_night.jpeg',
            bitrateInfo: [
              {
                GearName: 'lower_540_0',
                Bitrate: 550000,
                CodecType: 'h264',
                PlayAddr: {
                  UrlList: ['https://v16-webapp-prime.tiktok.com/night_540_h264.mp4'],
                  Width: 540,
                  Height: 960,
                },
              },
              {
                GearName: 'normal_1080_0',
                Bitrate: 1900000,
                CodecType: 'h264',
                PlayAddr: {
                  UrlList: ['https://v16-webapp-prime.tiktok.com/night_1080_h264.mp4'],
                  Width: 1080,
                  Height: 1920,
                },
              },
              {
                GearName: 'bytevc1_1080_0',
                Bitrate: 2500000,
                CodecType: 'bytevc1',
                PlayAddr: {
                  UrlList: ['https://v16-webapp-prime.tiktok.com/night_1080_hevc.mp4'],
                  Width: 1080,
                  Height: 1920,
                },
              },
            ],
          },
          music: {
            id: '8811223344',
            title: 'Midnight Synth',
            authorName: 'SynthLab',
            duration: 20,
            playUrl: 'https://sf16-ies-music.tiktokcdn.com/midnight_synth.mp3',
            coverLarge: 'https://p16-sign.tiktokcdn-us.com/music_large.jpeg',
          },
        },
      ],
    };

    const items = extractTikTokMediaFromPayload(payload, {
      pageUrl: 'https://www.tiktok.com/@night_walker',
      discoveredAt: 5000,
    });

    expect(items).toHaveLength(2);

    const video = items.find((i) => i.type === 'video');
    expect(video).toMatchObject({
      id: '739000111222',
      platform: 'tiktok',
      type: 'video',
      pageKey: 'tt_night_walker',
      url: 'https://v16-webapp-prime.tiktok.com/night_1080_h264.mp4',
      hdUrl: 'https://v16-webapp-prime.tiktok.com/night_1080_h264.mp4',
      sdUrl: 'https://v16-webapp-prime.tiktok.com/night_540_h264.mp4',
      hevcUrl: 'https://v16-webapp-prime.tiktok.com/night_1080_hevc.mp4',
      thumbnailUrl: 'https://p16-sign.tiktokcdn-us.com/cover_night.jpeg',
      width: 1080,
      height: 1920,
      durationSec: 15,
      createdAt: 1740000000000,
      caption: 'City night timelapse',
      authorName: 'night_walker',
      shortcode: '739000111222',
      permalink: 'https://www.tiktok.com/@night_walker/video/739000111222',
      musicTitle: 'Midnight Synth',
      musicAuthor: 'SynthLab',
    });

    const audio = items.find((i) => i.type === 'audio');
    expect(audio).toMatchObject({
      id: 'tt_audio_8811223344',
      platform: 'tiktok',
      type: 'audio',
      url: 'https://sf16-ies-music.tiktokcdn.com/midnight_synth.mp3',
      hdUrl: 'https://sf16-ies-music.tiktokcdn.com/midnight_synth.mp3',
      thumbnailUrl: 'https://p16-sign.tiktokcdn-us.com/music_large.jpeg',
      shortcode: '739000111222',
      musicTitle: 'Midnight Synth',
      musicAuthor: 'SynthLab',
      authorName: 'night_walker',
      durationSec: 20,
      createdAt: 1740000000000,
      permalink: 'https://www.tiktok.com/@night_walker/video/739000111222',
    });
  });

  it('falls back to video.playAddr when bitrateInfo lacks H.264, and falls back to HEVC when no H.264 exists at all', () => {
    const payload = {
      aweme_list: [
        {
          aweme_id: '739000222333',
          desc: 'Fallback playAddr',
          create_time: 1740001000,
          author: { nickname: 'Nick Only' },
          video: {
            duration: 10,
            playAddr: 'https://v16-webapp.tiktok.com/fallback_h264.mp4',
            bitrateInfo: [
              {
                GearName: 'bytevc1_720_0',
                Bitrate: 1200000,
                CodecType: 'bytevc1',
                PlayAddr: {
                  UrlList: ['https://v16-webapp.tiktok.com/fallback_hevc.mp4'],
                  Width: 720,
                  Height: 1280,
                },
              },
            ],
          },
        },
        {
          id: '739000333444',
          desc: 'HEVC only stream',
          createTime: 1740002000,
          video: {
            duration: 12,
            bitrateInfo: [
              {
                GearName: 'hevc_1080',
                Bitrate: 2200000,
                CodecType: 'hevc',
                PlayAddr: {
                  UrlList: ['https://v16-webapp.tiktok.com/only_hevc_1080.mp4'],
                  Width: 1080,
                  Height: 1920,
                },
              },
            ],
          },
          music: {
            title: 'No ID Track',
            authorName: 'Anon',
            playUrl: 'https://sf16-ies-music.tiktokcdn.com/no_id_track.mp3',
          },
        },
      ],
    };

    const items = extractTikTokMediaFromPayload(payload, {
      pageUrl: 'https://www.tiktok.com/foryou',
    });

    const playAddrFallback = items.find((i) => i.id === '739000222333');
    expect(playAddrFallback).toMatchObject({
      type: 'video',
      url: 'https://v16-webapp.tiktok.com/fallback_h264.mp4',
      hdUrl: 'https://v16-webapp.tiktok.com/fallback_h264.mp4',
      hevcUrl: 'https://v16-webapp.tiktok.com/fallback_hevc.mp4',
      authorName: 'Nick Only',
      permalink: 'https://www.tiktok.com/video/739000222333',
    });

    const hevcOnly = items.find((i) => i.id === '739000333444');
    expect(hevcOnly).toMatchObject({
      type: 'video',
      url: 'https://v16-webapp.tiktok.com/only_hevc_1080.mp4',
      hdUrl: 'https://v16-webapp.tiktok.com/only_hevc_1080.mp4',
      hevcUrl: 'https://v16-webapp.tiktok.com/only_hevc_1080.mp4',
      width: 1080,
      height: 1920,
    });

    const audioFallbackId = items.find((i) => i.id === '739000333444_audio');
    expect(audioFallbackId).toMatchObject({
      type: 'audio',
      url: 'https://sf16-ies-music.tiktokcdn.com/no_id_track.mp3',
      shortcode: '739000333444',
    });
  });

  it('extracts multi-slide imagePost Photo Mode posts and companion audio without creating a video item', () => {
    const payload = {
      itemInfo: {
        itemStruct: {
          id: '740111222333',
          desc: 'Gallery mode',
          createTime: 1740100000,
          author: { uniqueId: 'photo_artist' },
          imagePost: {
            images: [
              {
                imageURL: {
                  urlList: [
                    'https://p16-sign.tiktokcdn.com/slide1.jpeg',
                    'https://p19-sign.tiktokcdn.com/slide1_mirror.jpeg',
                  ],
                },
                imageWidth: 1080,
                imageHeight: 1440,
              },
              {
                imageURL: {
                  urlList: ['https://p16-sign.tiktokcdn.com/slide2.webp'],
                },
                imageWidth: 1080,
                imageHeight: 1440,
              },
            ],
          },
          music: {
            id: '77665544',
            title: 'Gallery Beat',
            authorName: 'BeatMaker',
            duration: 18,
            playUrl: 'https://sf16-ies-music.tiktokcdn.com/gallery_beat.mp3',
          },
        },
      },
    };

    const items = extractTikTokMediaFromPayload(payload, {
      pageUrl: 'https://www.tiktok.com/@photo_artist/photo/740111222333',
      discoveredAt: 9000,
    });

    expect(items).toHaveLength(3);
    expect(items.some((i) => i.type === 'video')).toBe(false);

    expect(items[0]).toMatchObject({
      id: '740111222333_s1',
      platform: 'tiktok',
      type: 'photo',
      shortcode: '740111222333',
      slideIndex: 1,
      url: 'https://p16-sign.tiktokcdn.com/slide1.jpeg',
      width: 1080,
      height: 1440,
      permalink: 'https://www.tiktok.com/@photo_artist/photo/740111222333',
      caption: 'Gallery mode',
      authorName: 'photo_artist',
      musicTitle: 'Gallery Beat',
      musicAuthor: 'BeatMaker',
    });

    expect(items[1]).toMatchObject({
      id: '740111222333_s2',
      platform: 'tiktok',
      type: 'photo',
      slideIndex: 2,
      url: 'https://p16-sign.tiktokcdn.com/slide2.webp',
    });

    expect(items[2]).toMatchObject({
      id: 'tt_audio_77665544',
      type: 'audio',
      url: 'https://sf16-ies-music.tiktokcdn.com/gallery_beat.mp3',
      permalink: 'https://www.tiktok.com/@photo_artist/photo/740111222333',
    });
  });

  it('parses __UNIVERSAL_DATA_FOR_REHYDRATION__ and SIGI_STATE hydration scripts', () => {
    const universalJson = {
      __DEFAULT_SCOPE__: {
        'webapp.video-detail': {
          itemInfo: {
            itemStruct: {
              id: '750111222333',
              desc: 'Hydrated video',
              createTime: 1740200000,
              author: { uniqueId: 'hydrated_user' },
              video: {
                duration: 21,
                PlayApi: 'https://v16-webapp.tiktok.com/hydrated_playapi.mp4?a=1&b=2',
                cover: 'https://p16-sign.tiktokcdn.com/hydrated_cover.jpeg',
              },
              music: {
                id: '55443322',
                title: 'Hydrated Sound',
                authorName: 'Hydrated DJ',
                playUrl: 'https://sf16-ies-music.tiktokcdn.com/hydrated_sound.mp3',
              },
            },
          },
        },
      },
    };

    const sigiJson = {
      UserModule: {
        users: {
          sigi_creator: { uniqueId: 'sigi_creator', nickname: 'Sigi Creator' },
        },
      },
      ItemModule: {
        '750999888777': {
          id: '750999888777',
          desc: 'SIGI video',
          createTime: '1740210000',
          author: 'sigi_creator',
          video: {
            duration: 9,
            downloadAddr: 'https://v16-webapp.tiktok.com/sigi_download.mp4',
          },
        },
      },
    };

    const doc = new DOMParser().parseFromString(
      `<!doctype html><html><head><title>hydrated_user (@hydrated_user) | TikTok</title></head><body>
        <script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(universalJson)}</script>
        <script id="SIGI_STATE" type="application/json">${JSON.stringify(sigiJson)}</script>
      </body></html>`,
      'text/html',
    );

    const items = parseTikTokHydrationScripts(
      doc,
      'https://www.tiktok.com/@hydrated_user/video/750111222333',
      3000,
    );

    expect(items).toHaveLength(3);
    expect(items.find((i) => i.id === '750111222333')).toMatchObject({
      type: 'video',
      url: 'https://v16-webapp.tiktok.com/hydrated_playapi.mp4?a=1&b=2',
      authorName: 'hydrated_user',
      durationSec: 21,
    });
    expect(items.find((i) => i.id === 'tt_audio_55443322')).toMatchObject({
      type: 'audio',
      url: 'https://sf16-ies-music.tiktokcdn.com/hydrated_sound.mp3',
    });
    expect(items.find((i) => i.id === '750999888777')).toMatchObject({
      type: 'video',
      url: 'https://v16-webapp.tiktok.com/sigi_download.mp4',
      authorName: 'sigi_creator',
      createdAt: 1740210000000,
    });
  });
});
