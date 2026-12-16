import { describe, expect, it } from 'vitest';
import {
  applySpeedPreset,
  createDefaultSettings,
  detectFacebookPageContext,
  detectInstagramPageContext,
  detectPageContext,
  formatDate,
  formatDownloadFilename,
  mergeMediaItems,
  parseBatchUrlsInput,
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
});
