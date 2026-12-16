import { describe, expect, it } from 'vitest';
import {
  extractMediaFromPayload,
  parseDashManifestXml,
  parseGraphQLResponseText,
  parseHydrationScripts,
  stripXssiPrefix,
  unescapeFacebookUrl,
} from './parser';

describe('unescapeFacebookUrl & stripXssiPrefix', () => {
  it('strips Facebook for (;;); XSSI prefix with leading whitespace', () => {
    const raw = '  \nfor (;;); {"data":{"ok":true}}';
    expect(stripXssiPrefix(raw)).toBe('{"data":{"ok":true}}');
  });

  it('unescapes \\u0026, escaped slashes, and &amp; entities in Facebook URLs', () => {
    const escaped =
      'https:\\/\\/scontent.fsgn5-1.fna.fbcdn.net\\/v\\/t39.30808-6\\/img.jpg?_nc_cat=1\\u0026ccb=1-7&amp;oh=00_Af123&amp;oe=65ABCDEF';
    expect(unescapeFacebookUrl(escaped)).toBe(
      'https://scontent.fsgn5-1.fna.fbcdn.net/v/t39.30808-6/img.jpg?_nc_cat=1&ccb=1-7&oh=00_Af123&oe=65ABCDEF',
    );
  });
});

describe('parseGraphQLResponseText', () => {
  it('parses single JSON response with for (;;); prefix', () => {
    const body = 'for (;;);{"data":{"node":{"__typename":"Photo","id":"123"}}}';
    const parsed = parseGraphQLResponseText(body);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual({
      data: { node: { __typename: 'Photo', id: '123' } },
    });
  });

  it('parses multi-line NDJSON streamed GraphQL responses cleanly', () => {
    const ndjson = [
      'for (;;);{"label":"first","data":{"id":"1"}}',
      '',
      '{"label":"second","data":{"id":"2"}}',
      'not-json-noise',
      '{"label":"third","extensions":{"is_final":true}}',
    ].join('\n');

    const parsed = parseGraphQLResponseText(ndjson);
    expect(parsed).toHaveLength(3);
    expect((parsed[0] as { label: string }).label).toBe('first');
    expect((parsed[1] as { label: string }).label).toBe('second');
    expect((parsed[2] as { label: string }).label).toBe('third');
  });
});

describe('parseDashManifestXml', () => {
  it('prefers highest-resolution/bandwidth H.264 (avc1) video + AAC (mp4a) audio and unescapes &amp;', () => {
    const mpd = `<?xml version="1.0" encoding="UTF-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011">
  <Period>
    <AdaptationSet id="0" contentType="video" mimeType="video/mp4">
      <Representation id="v-vp9" codecs="vp09.00.40.08" width="1920" height="1080" bandwidth="3500000">
        <BaseURL>https://video.fbcdn.net/vp9_1080.mp4?oh=1&amp;oe=2</BaseURL>
      </Representation>
      <Representation id="v-h264-sd" codecs="avc1.4d401e" width="640" height="360" bandwidth="600000">
        <BaseURL>https://video.fbcdn.net/h264_360.mp4?oh=1&amp;oe=2</BaseURL>
      </Representation>
      <Representation id="v-h264-hd-low" codecs="avc1.64001f" width="1280" height="720" bandwidth="1200000">
        <BaseURL>https://video.fbcdn.net/h264_720_low.mp4?oh=1&amp;oe=2</BaseURL>
      </Representation>
      <Representation id="v-h264-1080" codecs="avc1.640028" width="1920" height="1080" bandwidth="2800000">
        <BaseURL>https://video.fbcdn.net/h264_1080.mp4?a=1&amp;b=2&amp;oh=abc</BaseURL>
      </Representation>
    </AdaptationSet>
    <AdaptationSet id="1" contentType="audio" mimeType="audio/mp4">
      <Representation id="a-opus" mimeType="audio/webm" codecs="opus" bandwidth="160000">
        <BaseURL>https://video.fbcdn.net/opus.webm?x=1&amp;y=2</BaseURL>
      </Representation>
      <Representation id="a-aac-low" codecs="mp4a.40.5" bandwidth="64000">
        <BaseURL>https://video.fbcdn.net/aac_64.mp4?x=1&amp;y=2</BaseURL>
      </Representation>
      <Representation id="a-aac-high" codecs="mp4a.40.2" bandwidth="128000">
        <BaseURL>https://video.fbcdn.net/aac_128.mp4?tag=aac&amp;oe=999</BaseURL>
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

    const result = parseDashManifestXml(mpd);
    expect(result.videoUrl).toBe('https://video.fbcdn.net/h264_1080.mp4?a=1&b=2&oh=abc');
    expect(result.videoCodecs).toBe('avc1.640028');
    expect(result.videoWidth).toBe(1920);
    expect(result.videoHeight).toBe(1080);
    expect(result.videoBandwidth).toBe(2800000);

    expect(result.audioUrl).toBe('https://video.fbcdn.net/aac_128.mp4?tag=aac&oe=999');
    expect(result.audioCodecs).toBe('mp4a.40.2');
    expect(result.audioBandwidth).toBe(128000);
    expect(result.videoRepresentations).toHaveLength(4);
    expect(result.audioRepresentations).toHaveLength(3);
  });

  it('prefers avc1 720p over higher-res VP9 when no 1080p avc1 exists', () => {
    const mpd = `
<MPD>
  <Period>
    <AdaptationSet mimeType="video/mp4">
      <Representation codecs="vp09.00.31.08" width="1920" height="1080" bandwidth="3000000">
        <BaseURL>https://video.fbcdn.net/vp9.mp4</BaseURL>
      </Representation>
      <Representation codecs="avc1.64001f" width="1280" height="720" bandwidth="1500000">
        <BaseURL>https://video.fbcdn.net/avc1_720.mp4</BaseURL>
      </Representation>
    </AdaptationSet>
  </Period>
</MPD>`;

    const result = parseDashManifestXml(mpd);
    expect(result.videoUrl).toBe('https://video.fbcdn.net/avc1_720.mp4');
    expect(result.videoWidth).toBe(1280);
    expect(result.videoHeight).toBe(720);
  });
});

describe('extractMediaFromPayload', () => {
  it('extracts Photo full-res URL over grid thumbnails and converts Unix seconds to ms', () => {
    const payload = {
      data: {
        node: {
          __typename: 'Story',
          creation_time: 1700000000,
          actors: [{ name: 'Studio Page' }],
          message: { text: 'Behind the scenes shoot' },
          attachments: [
            {
              styles: {
                attachment: {
                  media: {
                    __typename: 'Photo',
                    id: '9876543210',
                    image: {
                      uri: 'https://scontent.fbcdn.net/v/t39/s320x320/thumb.jpg?_nc_cat=1\\u0026oh=thumb',
                      width: 320,
                      height: 320,
                    },
                    images: [
                      {
                        uri: 'https://scontent.fbcdn.net/v/t39/p206x206/small.jpg',
                        width: 206,
                        height: 206,
                      },
                      {
                        uri: 'https://scontent.fbcdn.net/v/t39/c0.0.500.500a/cropped.jpg',
                        width: 500,
                        height: 500,
                      },
                    ],
                    photo_image: {
                      uri: 'https://scontent.fbcdn.net/v/t39/full_photo.jpg?_nc_cat=1&amp;oh=photo',
                      width: 1440,
                      height: 1080,
                    },
                    viewer_image: {
                      uri: 'https://scontent.fbcdn.net/v/t39/viewer_full.jpg?_nc_cat=1\\u0026oh=viewer',
                      width: 2048,
                      height: 1536,
                    },
                  },
                },
              },
            },
          ],
        },
      },
    };

    const items = extractMediaFromPayload(payload, {
      pageUrl: 'https://www.facebook.com/StudioPage/photos',
      discoveredAt: 1700005000000,
    });

    expect(items).toHaveLength(1);
    const photo = items[0];
    expect(photo.id).toBe('9876543210');
    expect(photo.type).toBe('photo');
    expect(photo.pageKey).toBe('StudioPage');
    expect(photo.url).toBe('https://scontent.fbcdn.net/v/t39/viewer_full.jpg?_nc_cat=1&oh=viewer');
    expect(photo.hdUrl).toBe('https://scontent.fbcdn.net/v/t39/viewer_full.jpg?_nc_cat=1&oh=viewer');
    expect(photo.thumbnailUrl).toBe('https://scontent.fbcdn.net/v/t39/s320x320/thumb.jpg?_nc_cat=1&oh=thumb');
    expect(photo.width).toBe(2048);
    expect(photo.height).toBe(1536);
    expect(photo.createdAt).toBe(1700000000000);
    expect(photo.permalink).toBe('https://www.facebook.com/photo/?fbid=9876543210');
    expect(photo.caption).toBe('Behind the scenes shoot');
    expect(photo.authorName).toBe('Studio Page');
    expect(photo.source).toBe('network');
  });

  it('extracts Video progressive HD/SD URLs and legacy/delivery fields without duplicating', () => {
    const payload = {
      data: {
        video: {
          __typename: 'Video',
          id: '555666777',
          publish_time: 1710000000,
          playable_duration_in_ms: 42500,
          permalink_url: 'https://www.facebook.com/MyCreator/videos/555666777/',
          owner: { name: 'My Creator' },
          videoDeliveryLegacyFields: {
            browser_native_hd_url: 'https://video.fbcdn.net/hd.mp4?oh=hd\\u0026oe=1',
            browser_native_sd_url: 'https://video.fbcdn.net/sd.mp4?oh=sd\\u0026oe=1',
          },
          preferred_thumbnail: {
            image: { uri: 'https://scontent.fbcdn.net/poster.jpg' },
          },
        },
      },
    };

    const items = extractMediaFromPayload(payload, {
      pageUrl: 'https://www.facebook.com/MyCreator/videos',
      discoveredAt: 1710001000000,
    });

    expect(items).toHaveLength(1);
    const vid = items[0];
    expect(vid.id).toBe('555666777');
    expect(vid.type).toBe('video');
    expect(vid.hdUrl).toBe('https://video.fbcdn.net/hd.mp4?oh=hd&oe=1');
    expect(vid.sdUrl).toBe('https://video.fbcdn.net/sd.mp4?oh=sd&oe=1');
    expect(vid.url).toBe('https://video.fbcdn.net/hd.mp4?oh=hd&oe=1');
    expect(vid.thumbnailUrl).toBe('https://scontent.fbcdn.net/poster.jpg');
    expect(vid.durationSec).toBe(42.5);
    expect(vid.createdAt).toBe(1710000000000);
    expect(vid.authorName).toBe('My Creator');
  });

  it('sets needsMux=true when DASH has video+audio and progressive HD is absent or lower-res', () => {
    const dashXml = `<MPD><Period>
      <AdaptationSet contentType="video" mimeType="video/mp4">
        <Representation codecs="avc1.640028" width="1920" height="1080" bandwidth="2500000">
          <BaseURL>https://video.fbcdn.net/dash_1080.mp4?a=1&amp;b=2</BaseURL>
        </Representation>
      </AdaptationSet>
      <AdaptationSet contentType="audio" mimeType="audio/mp4">
        <Representation codecs="mp4a.40.2" bandwidth="128000">
          <BaseURL>https://video.fbcdn.net/dash_audio.mp4?a=1&amp;b=2</BaseURL>
        </Representation>
      </AdaptationSet>
    </Period></MPD>`;

    const payload = {
      __typename: 'Video',
      id: '888999000',
      videoDeliveryResponseFragment: {
        videoDeliveryResponseResult: {
          progressive_urls: [
            {
              progressive_url: 'https://video.fbcdn.net/sd_only.mp4',
              metadata: { quality: 'SD', width: 640, height: 360 },
            },
          ],
          dash_manifests: [{ manifest_xml: dashXml }],
        },
      },
    };

    const items = extractMediaFromPayload(payload, {
      pageUrl: 'https://www.facebook.com/watch/?v=888999000',
    });

    expect(items).toHaveLength(1);
    expect(items[0].sdUrl).toBe('https://video.fbcdn.net/sd_only.mp4');
    expect(items[0].hdUrl).toBeUndefined();
    expect(items[0].dashVideoUrl).toBe('https://video.fbcdn.net/dash_1080.mp4?a=1&b=2');
    expect(items[0].dashAudioUrl).toBe('https://video.fbcdn.net/dash_audio.mp4?a=1&b=2');
    expect(items[0].needsMux).toBe(true);
    expect(items[0].width).toBe(1920);
    expect(items[0].height).toBe(1080);
  });

  it('detects Reels from is_reel, video_view_type, /reel/ permalink, short_form_video_context, and /reels page', () => {
    const payload = {
      items: [
        {
          __typename: 'Video',
          id: '101',
          is_reel: true,
          playable_url_quality_hd: 'https://video.fbcdn.net/r101.mp4',
        },
        {
          __typename: 'Video',
          id: '102',
          video_view_type: 'REEL',
          playable_url: 'https://video.fbcdn.net/r102.mp4',
        },
        {
          __typename: 'Video',
          id: '103',
          wwwURL: 'https://www.facebook.com/reel/103/',
          hd_src: 'https://video.fbcdn.net/r103.mp4',
        },
        {
          __typename: 'Video',
          id: '104',
          creation_story: {
            short_form_video_context: { playback_video: { id: '104' } },
          },
          hd_src_no_ratelimit: 'https://video.fbcdn.net/r104.mp4',
        },
      ],
    };

    const items = extractMediaFromPayload(payload, {
      pageUrl: 'https://www.facebook.com/SomePage/videos',
    });

    expect(items.map((i) => `${i.id}:${i.type}`)).toEqual([
      '101:reel',
      '102:reel',
      '103:reel',
      '104:reel',
    ]);

    // Also Video node on /reels page without explicit reel flags
    const reelsPageItems = extractMediaFromPayload(
      {
        __typename: 'Video',
        id: '105',
        browser_native_sd_url: 'https://video.fbcdn.net/r105.mp4',
      },
      { pageUrl: 'https://www.facebook.com/SomePage/reels/' },
    );
    expect(reelsPageItems).toHaveLength(1);
    expect(reelsPageItems[0].type).toBe('reel');
  });

  it('handles cyclic object graphs safely without infinite recursion', () => {
    const cyclic: Record<string, unknown> = {
      __typename: 'Photo',
      id: '4242',
      photo_image: { uri: 'https://scontent.fbcdn.net/4242.jpg', width: 800, height: 600 },
    };
    cyclic.self = cyclic;

    const items = extractMediaFromPayload(cyclic, {
      pageUrl: 'https://www.facebook.com/SomePage/photos',
    });
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('4242');
  });
});

describe('parseHydrationScripts', () => {
  it('scans <script type="application/json"> and data-sjs tags with for (;;); and ScheduledServerJS payloads', () => {
    document.title = 'Demo Creator | Facebook';
    document.body.innerHTML = `
      <script type="application/json" data-sjs>
        for (;;);{"require":[["ScheduledServerJS","handle",null,[{"__bbox":{"require":[["RelayPrefetchedStreamCache","next",[],["adp_ProfilePhotosQuery",{"__bbox":{"result":{"data":{"node":{"__typename":"Photo","id":"777111","creation_time":1705000000,"viewer_image":{"uri":"https://scontent.fbcdn.net/hydration_photo.jpg","width":1200,"height":900}}}}}}]]]}}]]]}
      </script>
      <script type="application/json">
        {"data":{"video":{"__typename":"Video","id":"777222","is_reel":true,"browser_native_hd_url":"https://video.fbcdn.net/hydration_reel.mp4"}}}
      </script>
    `;

    const items = parseHydrationScripts(
      document,
      'https://www.facebook.com/DemoCreator/photos',
      1705000100000,
    );

    expect(items).toHaveLength(2);
    const photo = items.find((i) => i.id === '777111');
    const reel = items.find((i) => i.id === '777222');

    expect(photo).toBeDefined();
    expect(photo?.type).toBe('photo');
    expect(photo?.url).toBe('https://scontent.fbcdn.net/hydration_photo.jpg');
    expect(photo?.pageKey).toBe('DemoCreator');
    expect(photo?.pageName).toBe('Demo Creator');

    expect(reel).toBeDefined();
    expect(reel?.type).toBe('reel');
    expect(reel?.hdUrl).toBe('https://video.fbcdn.net/hydration_reel.mp4');
  });
});

describe('Facebook Albums & Stories extraction', () => {
  it('extracts albumName from Album, MediaSet, and album.name containers', () => {
    const payload = {
      data: {
        albumContainer: {
          __typename: 'Album',
          title: { text: 'Autumn Landscapes' },
          media: {
            edges: [
              {
                node: {
                  __typename: 'Photo',
                  id: '910001',
                  photo_image: {
                    uri: 'https://scontent.xx.fbcdn.net/album_a1.jpg',
                    width: 1600,
                    height: 1200,
                  },
                },
              },
            ],
          },
        },
        mediaSetWrapper: {
          media_set: {
            __typename: 'MediaSet',
            title: { text: 'Studio Portraits' },
            media: {
              nodes: [
                {
                  __typename: 'Photo',
                  id: '910002',
                  photo_image: {
                    uri: 'https://scontent.xx.fbcdn.net/album_b1.jpg',
                    width: 1200,
                    height: 1600,
                  },
                },
              ],
            },
          },
        },
        directPhoto: {
          __typename: 'Photo',
          id: '910003',
          album: { name: 'Direct Album Name' },
          photo_image: {
            uri: 'https://scontent.xx.fbcdn.net/album_c1.jpg',
            width: 1080,
            height: 1080,
          },
        },
      },
    };

    const items = extractMediaFromPayload(payload, {
      pageUrl: 'https://www.facebook.com/DemoPage/photos_albums',
    });

    expect(items).toHaveLength(3);
    expect(items.find((i) => i.id === '910001')?.albumName).toBe('Autumn Landscapes');
    expect(items.find((i) => i.id === '910002')?.albumName).toBe('Studio Portraits');
    expect(items.find((i) => i.id === '910003')?.albumName).toBe('Direct Album Name');
    expect(items.every((i) => i.isStory === undefined)).toBe(true);
  });

  it('extracts Facebook Stories from UnifiedStoryBucket, StoryBucket, story_card, and /stories/ routes', () => {
    const payload = {
      data: {
        viewer: {
          story_bucket: {
            __typename: 'StoryBucket',
            bucket_type: 'FRIEND_STORY',
            story_cards: [
              {
                __typename: 'StoryCard',
                story_card: { id: 'card_1' },
                attachments: [
                  {
                    media: {
                      __typename: 'Photo',
                      id: '810001',
                      photo_image: {
                        uri: 'https://scontent.xx.fbcdn.net/story_photo.jpg',
                        width: 1080,
                        height: 1920,
                      },
                    },
                  },
                ],
              },
              {
                __typename: 'StoryCard',
                attachments: [
                  {
                    media: {
                      __typename: 'Video',
                      id: '810002',
                      is_reel: true,
                      browser_native_hd_url: 'https://video.xx.fbcdn.net/story_reel.mp4',
                    },
                  },
                ],
              },
            ],
          },
        },
      },
    };

    const items = extractMediaFromPayload(payload, {
      pageUrl: 'https://www.facebook.com/DemoPage/posts',
    });

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: '810001',
      type: 'photo',
      isStory: true,
    });
    expect(items[1]).toMatchObject({
      id: '810002',
      type: 'reel',
      isStory: true,
    });

    const routeStoryItems = extractMediaFromPayload(
      {
        __typename: 'Video',
        id: '810003',
        playable_url_quality_hd: 'https://video.xx.fbcdn.net/route_story.mp4',
      },
      { pageUrl: 'https://www.facebook.com/stories/123456789/' },
    );
    expect(routeStoryItems).toHaveLength(1);
    expect(routeStoryItems[0].isStory).toBe(true);
    expect(routeStoryItems[0].type).toBe('video');
  });
});
