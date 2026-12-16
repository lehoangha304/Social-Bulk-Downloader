import { describe, expect, it } from 'vitest';
import {
  extractInstagramMediaFromPayload,
  parseInstagramHydrationScripts,
} from './ig-parser';

describe('instagram parser', () => {
  it('extracts Reels from xdt_api__v1__clips__user__connection_v2 with highest video_versions', () => {
    const payload = {
      data: {
        xdt_api__v1__clips__user__connection_v2: {
          edges: [
            {
              node: {
                media: {
                  pk: '3456789012345678901',
                  id: '3456789012345678901_12345',
                  code: 'C9ReelCode1',
                  media_type: 2,
                  product_type: 'clips',
                  taken_at: 1719000000,
                  video_duration: 24.5,
                  caption: { text: 'Morning coffee reel' },
                  user: { username: 'creator_one', full_name: 'Creator One' },
                  image_versions2: {
                    candidates: [
                      { url: 'https://scontent.cdninstagram.com/thumb_1080.jpg', width: 1080, height: 1920 },
                      { url: 'https://scontent.cdninstagram.com/thumb_480.jpg', width: 480, height: 853 },
                    ],
                  },
                  video_versions: [
                    { url: 'https://scontent.cdninstagram.com/reel_sd.mp4', width: 480, height: 853, type: 102 },
                    { url: 'https://scontent.cdninstagram.com/reel_hd.mp4', width: 1080, height: 1920, type: 101 },
                  ],
                },
              },
            },
          ],
        },
      },
    };

    const items = extractInstagramMediaFromPayload(payload, {
      pageUrl: 'https://www.instagram.com/creator_one/reels/',
      discoveredAt: 1000,
    });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: '3456789012345678901',
      platform: 'instagram',
      type: 'reel',
      pageKey: 'ig_creator_one',
      url: 'https://scontent.cdninstagram.com/reel_hd.mp4',
      hdUrl: 'https://scontent.cdninstagram.com/reel_hd.mp4',
      sdUrl: 'https://scontent.cdninstagram.com/reel_sd.mp4',
      thumbnailUrl: 'https://scontent.cdninstagram.com/thumb_480.jpg',
      shortcode: 'C9ReelCode1',
      permalink: 'https://www.instagram.com/reel/C9ReelCode1/',
      authorName: 'creator_one',
      caption: 'Morning coffee reel',
      durationSec: 24.5,
      createdAt: 1719000000000,
      needsMux: false,
    });
  });

  it('extracts mixed photo + video slides from carousel_media posts without duplicating parent', () => {
    const payload = {
      data: {
        xdt_api__v1__feed__user_timeline_graphql_connection: {
          edges: [
            {
              node: {
                pk: '9988776655',
                code: 'C8Carousel1',
                media_type: 8,
                taken_at: 1718500000,
                caption: { text: 'Trip gallery' },
                user: { username: 'traveler' },
                image_versions2: {
                  candidates: [
                    { url: 'https://scontent.cdninstagram.com/cover_only.jpg', width: 1080, height: 1080 },
                  ],
                },
                carousel_media: [
                  {
                    pk: '9988776655_1',
                    media_type: 1,
                    image_versions2: {
                      candidates: [
                        { url: 'https://scontent.cdninstagram.com/slide1_640.jpg', width: 640, height: 640 },
                        { url: 'https://scontent.cdninstagram.com/slide1_1440.jpg', width: 1440, height: 1440 },
                      ],
                    },
                  },
                  {
                    pk: '9988776655_2',
                    media_type: 2,
                    image_versions2: {
                      candidates: [
                        { url: 'https://scontent.cdninstagram.com/slide2_poster.jpg', width: 640, height: 800 },
                      ],
                    },
                    video_versions: [
                      { url: 'https://scontent.cdninstagram.com/slide2_vid.mp4', width: 1080, height: 1350 },
                    ],
                  },
                ],
              },
            },
          ],
        },
      },
    };

    const items = extractInstagramMediaFromPayload(payload, {
      pageUrl: 'https://www.instagram.com/traveler/',
    });

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: '9988776655_1',
      type: 'photo',
      slideIndex: 1,
      shortcode: 'C8Carousel1',
      url: 'https://scontent.cdninstagram.com/slide1_1440.jpg',
      hdUrl: 'https://scontent.cdninstagram.com/slide1_1440.jpg',
      caption: 'Trip gallery',
      authorName: 'traveler',
    });
    expect(items[1]).toMatchObject({
      id: '9988776655_2',
      type: 'video',
      slideIndex: 2,
      shortcode: 'C8Carousel1',
      url: 'https://scontent.cdninstagram.com/slide2_vid.mp4',
      thumbnailUrl: 'https://scontent.cdninstagram.com/slide2_poster.jpg',
    });
    expect(items.some((i) => i.url.includes('cover_only.jpg'))).toBe(false);
  });

  it('parses Instagram video_dash_manifest and marks needsMux when DASH beats progressive', () => {
    const dashXml = `
      <MPD>
        <Period>
          <AdaptationSet mimeType="video/mp4">
            <Representation codecs="avc1.64002a" width="1080" height="1920" bandwidth="3200000">
              <BaseURL>https://video.cdninstagram.com/dash_1080.mp4?a=1&amp;b=2</BaseURL>
            </Representation>
          </AdaptationSet>
          <AdaptationSet mimeType="audio/mp4">
            <Representation codecs="mp4a.40.2" bandwidth="128000">
              <BaseURL>https://video.cdninstagram.com/dash_audio.mp4?a=1&amp;b=2</BaseURL>
            </Representation>
          </AdaptationSet>
        </Period>
      </MPD>
    `;

    const payload = {
      items: [
        {
          pk: '555444333',
          code: 'C9DashReel',
          media_type: 2,
          product_type: 'clips',
          video_versions: [
            { url: 'https://video.cdninstagram.com/prog_720.mp4', width: 720, height: 1280 },
          ],
          video_dash_manifest: dashXml,
        },
      ],
    };

    const items = extractInstagramMediaFromPayload(payload, {
      pageUrl: 'https://www.instagram.com/demo/reels/',
    });

    expect(items).toHaveLength(1);
    expect(items[0].needsMux).toBe(true);
    expect(items[0].dashVideoUrl).toBe('https://video.cdninstagram.com/dash_1080.mp4?a=1&b=2');
    expect(items[0].dashAudioUrl).toBe('https://video.cdninstagram.com/dash_audio.mp4?a=1&b=2');
    expect(items[0].hdUrl).toBe('https://video.cdninstagram.com/prog_720.mp4');
  });

  it('extracts media from Instagram SSR hydration script tags', () => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html><html><head><title>NASA (@nasa) • Instagram</title></head><body>
        <script type="application/json">{"require":[["ScheduledServerJS","handle",null,[{"__bbox":{"result":{"data":{"media":{"pk":"1122334455","code":"C7Nasa1","media_type":1,"image_versions2":{"candidates":[{"url":"https:\\/\\/scontent.cdninstagram.com\\/nasa.jpg?a=1\\u0026b=2","width":1080,"height":1080}]}}}}}}]]]}</script>
      </body></html>`,
      'text/html',
    );

    const items = parseInstagramHydrationScripts(
      doc,
      'https://www.instagram.com/p/C7Nasa1/',
      2000,
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: '1122334455',
      platform: 'instagram',
      type: 'photo',
      url: 'https://scontent.cdninstagram.com/nasa.jpg?a=1&b=2',
      shortcode: 'C7Nasa1',
    });
  });
});
