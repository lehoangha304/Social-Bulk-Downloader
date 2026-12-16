import { describe, expect, it } from 'vitest';
import {
  applySpeedPreset,
  cleanTikTokTitle,
  createDefaultSettings,
  detectFacebookPageContext,
  detectInstagramPageContext,
  detectPageContext,
  detectTikTokPageContext,
  formatDate,
  formatDownloadFilename,
  getMediaExtension,
  getMediaTypeFolder,
  isSupportedPageContext,
  mergeMediaItems,
  parseBatchUrlsInput,
  resolveDownloadPlan,
  sanitizePathSegment,
} from './utils';
import type { MediaItem } from './types';

describe('shared utils', () => {
  it('sanitizes Windows and macOS illegal path characters and reserved names', () => {
    expect(sanitizePathSegment('My:Page/Name?*<>|"')).toBe('My_Page_Name_');
    expect(sanitizePathSegment('..')).toBe('unknown');
    expect(sanitizePathSegment('CON')).toBe('_CON');
    expect(sanitizePathSegment('  hello world... ')).toBe('hello world');
  });

  it('formats filename templates with sanitized tokens and extension', () => {
    const item: MediaItem = {
      id: '1234567890',
      type: 'video',
      pageKey: 'nasa',
      url: 'https://video.fbcdn.net/v/test.mp4',
      discoveredAt: new Date(2026, 2, 15, 10, 0, 0).getTime(),
      source: 'network',
    };

    const filename = formatDownloadFilename('{page}/{type}/{date}_{id}', item, {
      pageKey: 'NASA:Official',
    });

    expect(filename).toBe('NASA_Official/videos/2026-03-15_1234567890.mp4');
  });

  it('prevents path traversal in custom templates', () => {
    const item: MediaItem = {
      id: '999',
      type: 'photo',
      pageKey: 'user1',
      url: 'https://scontent.fbcdn.net/photo.webp',
      discoveredAt: new Date(2026, 0, 5).getTime(),
      source: 'dom',
    };

    const filename = formatDownloadFilename('../../{page}/{type}/{id}', item);
    expect(filename).toBe('user1/photos/999.webp');
  });

  it('detects Facebook page context and tab types accurately', () => {
    const photosCtx = detectFacebookPageContext(
      'https://www.facebook.com/natgeo/photos_by',
      '(2) National Geographic | Facebook',
    );
    expect(photosCtx.isFacebook).toBe(true);
    expect(photosCtx.pageKey).toBe('natgeo');
    expect(photosCtx.pageName).toBe('National Geographic');
    expect(photosCtx.tabType).toBe('photos');

    const profileReels = detectFacebookPageContext(
      'https://www.facebook.com/profile.php?id=100064829102&sk=reels_tab',
      'Jane Doe | Facebook',
    );
    expect(profileReels.pageKey).toBe('profile_100064829102');
    expect(profileReels.tabType).toBe('reels');

    const groupVideos = detectFacebookPageContext(
      'https://www.facebook.com/groups/typescriptdevs/videos',
      'TypeScript Devs | Facebook',
    );
    expect(groupVideos.pageKey).toBe('group_typescriptdevs');
    expect(groupVideos.tabType).toBe('videos');
  });

  it('merges duplicate media items while upgrading HD and DASH metadata', () => {
    const base: MediaItem = {
      id: 'vid_1',
      type: 'video',
      pageKey: 'nasa',
      url: 'https://video.fbcdn.net/sd.mp4',
      sdUrl: 'https://video.fbcdn.net/sd.mp4',
      discoveredAt: 1000,
      source: 'dom',
    };

    const enriched: MediaItem = {
      id: 'vid_1',
      type: 'video',
      pageKey: 'nasa',
      url: 'https://video.fbcdn.net/sd.mp4',
      dashVideoUrl: 'https://video.fbcdn.net/dash_v.mp4',
      dashAudioUrl: 'https://video.fbcdn.net/dash_a.mp4',
      needsMux: true,
      width: 1920,
      height: 1080,
      discoveredAt: 2000,
      source: 'network',
    };

    const { items, addedCount } = mergeMediaItems([base], [enriched]);
    expect(addedCount).toBe(0);
    expect(items).toHaveLength(1);
    expect(items[0].needsMux).toBe(true);
    expect(items[0].dashVideoUrl).toBe('https://video.fbcdn.net/dash_v.mp4');
    expect(items[0].source).toBe('hybrid');
    expect(items[0].width).toBe(1920);
  });

  it('applies speed presets and formats dates', () => {
    const defaults = createDefaultSettings();
    expect(defaults.speedPreset).toBe('safe');
    expect(defaults.tiktokCodecPreference).toBe('h264_first');
    const balanced = applySpeedPreset(defaults, 'balanced');
    expect(balanced.concurrency).toBe(2);
    expect(balanced.scrollDelayMs).toBe(1600);
    expect(formatDate(new Date(2026, 11, 15).getTime())).toBe('2026-12-15');
  });

  it('detects Instagram page context and tab types accurately', () => {
    const reelsCtx = detectPageContext(
      'https://www.instagram.com/natgeo/reels/',
      'National Geographic (@natgeo) • Instagram photos and videos',
    );
    expect(reelsCtx.platform).toBe('instagram');
    expect(reelsCtx.isInstagram).toBe(true);
    expect(reelsCtx.isFacebook).toBe(false);
    expect(reelsCtx.isSupported).toBe(true);
    expect(reelsCtx.pageKey).toBe('ig_natgeo');
    expect(reelsCtx.pageName).toBe('National Geographic (@natgeo)');
    expect(reelsCtx.tabType).toBe('reels');

    const taggedCtx = detectInstagramPageContext(
      'https://www.instagram.com/cristiano/tagged/',
    );
    expect(taggedCtx.pageKey).toBe('ig_cristiano');
    expect(taggedCtx.pageName).toBe('@cristiano');
    expect(taggedCtx.tabType).toBe('tagged');

    const singleReel = detectPageContext('https://www.instagram.com/reel/C8abc123XYZ/');
    expect(singleReel.pageKey).toBe('ig_reel_C8abc123XYZ');
    expect(singleReel.tabType).toBe('reels');
  });

  it('detects Facebook albums and stories contexts accurately', () => {
    const fbPhotosAlbums = detectFacebookPageContext(
      'https://www.facebook.com/natgeo/photos_albums',
      'National Geographic | Facebook',
    );
    expect(fbPhotosAlbums.pageKey).toBe('natgeo');
    expect(fbPhotosAlbums.tabType).toBe('albums');

    const fbAlbums = detectFacebookPageContext(
      'https://www.facebook.com/groups/typescriptdevs/albums',
    );
    expect(fbAlbums.pageKey).toBe('group_typescriptdevs');
    expect(fbAlbums.tabType).toBe('albums');

    const fbMediaSet = detectFacebookPageContext(
      'https://www.facebook.com/media/set/?set=a.1015987654321&type=3',
    );
    expect(fbMediaSet.pageKey).toBe('a.1015987654321');
    expect(fbMediaSet.tabType).toBe('albums');

    const fbPageMediaSet = detectFacebookPageContext(
      'https://www.facebook.com/natgeo/media/set/?set=a.555666',
    );
    expect(fbPageMediaSet.pageKey).toBe('natgeo');
    expect(fbPageMediaSet.tabType).toBe('albums');

    const fbProfileAlbums = detectFacebookPageContext(
      'https://www.facebook.com/profile.php?id=100064829102&sk=photos_albums',
    );
    expect(fbProfileAlbums.pageKey).toBe('profile_100064829102');
    expect(fbProfileAlbums.tabType).toBe('albums');

    const fbStories = detectFacebookPageContext(
      'https://www.facebook.com/stories/100064829102/UzpfSVNDOjE/',
    );
    expect(fbStories.pageKey).toBe('stories_100064829102');
    expect(fbStories.tabType).toBe('stories');
  });

  it('detects Instagram stories and highlights contexts while preserving keys', () => {
    const userStory = detectInstagramPageContext(
      'https://www.instagram.com/stories/natgeo/3344556677/',
    );
    expect(userStory.platform).toBe('instagram');
    expect(userStory.pageKey).toBe('ig_natgeo');
    expect(userStory.pageName).toBe('@natgeo');
    expect(userStory.tabType).toBe('stories');

    const highlightStory = detectPageContext(
      'https://www.instagram.com/stories/highlights/17891234567890/',
    );
    expect(highlightStory.platform).toBe('instagram');
    expect(highlightStory.pageKey).toBe('ig_highlights_17891234567890');
    expect(highlightStory.tabType).toBe('stories');
  });

  it('preserves albumName and isStory when merging media items', () => {
    const first: MediaItem = {
      id: 'story_1',
      platform: 'instagram',
      type: 'photo',
      pageKey: 'ig_natgeo',
      url: 'https://cdninstagram.com/story_low.jpg',
      isStory: true,
      discoveredAt: 1000,
      source: 'dom',
    };

    const second: MediaItem = {
      id: 'story_1',
      platform: 'instagram',
      type: 'photo',
      pageKey: 'ig_natgeo',
      url: 'https://cdninstagram.com/story_hd.jpg',
      hdUrl: 'https://cdninstagram.com/story_hd.jpg',
      albumName: 'Trip 2026',
      discoveredAt: 2000,
      source: 'network',
    };

    const { items } = mergeMediaItems([first], [second]);
    expect(items).toHaveLength(1);
    expect(items[0].albumName).toBe('Trip 2026');
    expect(items[0].isStory).toBe(true);
    expect(items[0].source).toBe('hybrid');
  });

  it('extracts, validates, and deduplicates supported batch URLs from multi-line text', () => {
    const raw = `
      # Pages to archive
      https://www.facebook.com/natgeo/photos
      https://www.facebook.com/natgeo/photos/
      https://fb.com/watch
      Visit (https://www.instagram.com/nasa/reels/), and https://instagr.am/p/C8abc123/
      https://WWW.INSTAGRAM.COM/nasa/reels/
      https://google.com/search?q=facebook.com
      https://facebook.com.evil.com/fake
      ftp://facebook.com/bad-scheme
      not a url at all
    `;

    expect(parseBatchUrlsInput(raw)).toEqual([
      'https://www.facebook.com/natgeo/photos',
      'https://fb.com/watch',
      'https://www.instagram.com/nasa/reels/',
      'https://instagr.am/p/C8abc123/',
    ]);
    expect(parseBatchUrlsInput('   \n  ')).toEqual([]);
  });

  it('detects TikTok page context, tabs, shortlinks, and reserved roots accurately', () => {
    expect(cleanTikTokTitle('(4) Khaby Lame (@khaby.lame) | TikTok')).toBe(
      'Khaby Lame (@khaby.lame)',
    );

    const profileCtx = detectPageContext(
      'https://www.tiktok.com/@khaby.lame',
      'Khaby Lame (@khaby.lame) | TikTok',
    );
    expect(profileCtx.platform).toBe('tiktok');
    expect(profileCtx.isTikTok).toBe(true);
    expect(profileCtx.isFacebook).toBe(false);
    expect(profileCtx.isInstagram).toBe(false);
    expect(profileCtx.isSupported).toBe(true);
    expect(isSupportedPageContext(profileCtx)).toBe(true);
    expect(profileCtx.pageKey).toBe('tt_khaby.lame');
    expect(profileCtx.pageName).toBe('Khaby Lame (@khaby.lame)');
    expect(profileCtx.tabType).toBe('videos');

    const videoCtx = detectTikTokPageContext(
      'https://www.tiktok.com/@natgeo/video/7345678901234567890',
    );
    expect(videoCtx.pageKey).toBe('tt_natgeo');
    expect(videoCtx.pageName).toBe('@natgeo');
    expect(videoCtx.tabType).toBe('videos');

    const photoCtx = detectTikTokPageContext(
      'https://www.tiktok.com/@natgeo/photo/7345678901234567891',
    );
    expect(photoCtx.pageKey).toBe('tt_natgeo');
    expect(photoCtx.tabType).toBe('posts');

    expect(detectTikTokPageContext('https://www.tiktok.com/@natgeo/reposts').tabType).toBe(
      'reposts',
    );
    expect(detectTikTokPageContext('https://www.tiktok.com/@natgeo/favorites').tabType).toBe(
      'favorites',
    );
    expect(detectTikTokPageContext('https://www.tiktok.com/@natgeo/liked').tabType).toBe('liked');

    const reservedRoots = [
      'foryou',
      'following',
      'explore',
      'friends',
      'live',
      'search',
      'tag',
      'music',
    ];
    for (const root of reservedRoots) {
      const ctx = detectPageContext(`https://www.tiktok.com/${root}`, 'TikTok - Make Your Day');
      expect(ctx.platform).toBe('tiktok');
      expect(ctx.isTikTok).toBe(true);
      expect(ctx.pageKey).toBe(`tt_${root}`);
      expect(ctx.tabType).toBe('unknown');
    }

    const vmCtx = detectPageContext('https://vm.tiktok.com/ZM8abc123/');
    expect(vmCtx.platform).toBe('tiktok');
    expect(vmCtx.isTikTok).toBe(true);
    expect(vmCtx.pageKey).toBe('tt_ZM8abc123');

    const vtCtx = detectPageContext('https://vt.tiktok.com/ZS8xyz999/');
    expect(vtCtx.platform).toBe('tiktok');
    expect(vtCtx.isTikTok).toBe(true);
    expect(vtCtx.pageKey).toBe('tt_ZS8xyz999');
  });

  it('resolves audio folders, extensions, and download filenames', () => {
    expect(getMediaTypeFolder('audio')).toBe('audio');

    expect(
      getMediaExtension({
        type: 'audio',
        url: 'https://sf16-ies-music-va.tiktokcdn.com/obj/ies-music/734567890',
      }),
    ).toBe('mp3');

    expect(
      getMediaExtension({
        type: 'audio',
        url: 'https://sf16-ies-music-va.tiktokcdn.com/obj/ies-music/track.m4a?x=1',
      }),
    ).toBe('m4a');

    expect(
      getMediaExtension({
        type: 'audio',
        url: 'https://sf16-ies-music-va.tiktokcdn.com/obj/ies-music/track.aac',
      }),
    ).toBe('aac');

    const audioItem: MediaItem = {
      id: 'tt_audio_42',
      platform: 'tiktok',
      type: 'audio',
      pageKey: 'tt_natgeo',
      url: 'https://sf16-ies-music-va.tiktokcdn.com/obj/ies-music/734567890',
      discoveredAt: new Date(2026, 5, 10).getTime(),
      source: 'network',
    };
    expect(formatDownloadFilename('{page}/{type}/{date}_{id}', audioItem)).toBe(
      'tt_natgeo/audio/2026-06-10_tt_audio_42.mp3',
    );
  });

  it('resolves download plans for audio and TikTok codec preferences and merges TikTok fields', () => {
    const audioItem: MediaItem = {
      id: 'aud_1',
      platform: 'tiktok',
      type: 'audio',
      pageKey: 'tt_user',
      url: 'https://muscdn.com/audio_sd.mp3',
      hdUrl: 'https://muscdn.com/audio_hd.mp3',
      discoveredAt: 1000,
      source: 'network',
    };
    expect(resolveDownloadPlan(audioItem, 'auto_hd_mux')).toEqual({
      mode: 'direct',
      directUrl: 'https://muscdn.com/audio_hd.mp3',
    });

    const ttVideo: MediaItem = {
      id: 'tt_vid_1',
      platform: 'tiktok',
      type: 'video',
      pageKey: 'tt_user',
      url: 'https://v16.tiktokcdn.com/sd.mp4',
      hdUrl: 'https://v16.tiktokcdn.com/h264_hd.mp4',
      hevcUrl: 'https://v16.tiktokcdn.com/bytevc1_uhd.mp4',
      discoveredAt: 1000,
      source: 'network',
    };
    expect(resolveDownloadPlan(ttVideo, 'auto_hd_mux')).toEqual({
      mode: 'direct',
      directUrl: 'https://v16.tiktokcdn.com/h264_hd.mp4',
    });
    expect(resolveDownloadPlan(ttVideo, 'auto_hd_mux', 'h264_first')).toEqual({
      mode: 'direct',
      directUrl: 'https://v16.tiktokcdn.com/h264_hd.mp4',
    });
    expect(resolveDownloadPlan(ttVideo, 'auto_hd_mux', 'highest_bitrate')).toEqual({
      mode: 'direct',
      directUrl: 'https://v16.tiktokcdn.com/bytevc1_uhd.mp4',
    });

    const { items } = mergeMediaItems(
      [
        {
          id: 'tt_vid_1',
          platform: 'tiktok',
          type: 'video',
          pageKey: 'tt_user',
          url: 'https://v16.tiktokcdn.com/sd.mp4',
          discoveredAt: 1000,
          source: 'dom',
        },
      ],
      [
        {
          ...ttVideo,
          musicTitle: 'Original Sound',
          musicAuthor: 'Creator',
        },
      ],
    );
    expect(items[0].hevcUrl).toBe('https://v16.tiktokcdn.com/bytevc1_uhd.mp4');
    expect(items[0].musicTitle).toBe('Original Sound');
    expect(items[0].musicAuthor).toBe('Creator');
  });

  it('accepts TikTok domains in parseBatchUrlsInput', () => {
    const raw = `
      https://www.tiktok.com/@khaby.lame
      https://www.tiktok.com/@khaby.lame/
      https://vm.tiktok.com/ZM8abc123/
      https://vt.tiktok.com/ZS8xyz999/
      https://tiktok.com.evil.com/@bad
    `;
    expect(parseBatchUrlsInput(raw)).toEqual([
      'https://www.tiktok.com/@khaby.lame',
      'https://vm.tiktok.com/ZM8abc123/',
      'https://vt.tiktok.com/ZS8xyz999/',
    ]);
  });

  it('merges and deduplicates fallbackUrls while preserving order', () => {
    const first: MediaItem = {
      id: 'tt_fb_1',
      platform: 'tiktok',
      type: 'video',
      pageKey: 'tt_user',
      url: 'https://v16.tiktokcdn.com/primary.mp4',
      fallbackUrls: [
        'https://v19.tiktokcdn.com/mirror1.mp4',
        'https://v77.tiktokcdn.com/mirror2.mp4',
        '',
      ],
      discoveredAt: 1000,
      source: 'network',
    };

    const second: MediaItem = {
      id: 'tt_fb_1',
      platform: 'tiktok',
      type: 'video',
      pageKey: 'tt_user',
      url: 'https://v16.tiktokcdn.com/primary.mp4',
      hdUrl: 'https://v16.tiktokcdn.com/primary_hd.mp4',
      fallbackUrls: [
        'https://v77.tiktokcdn.com/mirror2.mp4',
        'https://v16.tiktokcdn.com/primary_hd.mp4',
        'https://api16.tiktokv.com/mirror3.mp4',
      ],
      discoveredAt: 2000,
      source: 'network',
    };

    const { items, addedCount } = mergeMediaItems([first], [second]);
    expect(addedCount).toBe(0);
    expect(items).toHaveLength(1);
    expect(items[0].fallbackUrls).toEqual([
      'https://v19.tiktokcdn.com/mirror1.mp4',
      'https://v77.tiktokcdn.com/mirror2.mp4',
      'https://api16.tiktokv.com/mirror3.mp4',
    ]);
  });
});
