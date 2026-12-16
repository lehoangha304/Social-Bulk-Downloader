import type {
  DownloadedRecord,
  MediaType,
  PageHistorySummary,
} from './types';

const DEFAULT_DB_NAME = 'fb_bulk_downloader_history';
const DB_VERSION = 1;
const STORE_NAME = 'downloads';
const INDEX_PAGE_KEY = 'by_pageKey';
const INDEX_DOWNLOADED_AT = 'by_downloadedAt';

export function buildRecordId(pageKey: string, mediaId: string): string {
  return `${pageKey}::${mediaId}`;
}

export class HistoryDatabase {
  private readonly dbName: string;
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  constructor(dbName: string = DEFAULT_DB_NAME) {
    this.dbName = dbName;
  }

  private async open(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') {
      return null;
    }
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = indexedDB.open(this.dbName, DB_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            store.createIndex(INDEX_PAGE_KEY, 'pageKey', { unique: false });
            store.createIndex(INDEX_DOWNLOADED_AT, 'downloadedAt', {
              unique: false,
            });
          }
        };

        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          db.onclose = () => {
            this.dbPromise = null;
          };
          resolve(db);
        };

        request.onerror = () => {
          this.dbPromise = null;
          resolve(null);
        };
      } catch {
        this.dbPromise = null;
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  async recordDownload(entry: {
    pageKey: string;
    pageName?: string;
    mediaId: string;
    mediaType: MediaType;
    filename: string;
    permalink?: string;
    downloadedAt?: number;
  }): Promise<void> {
    await this.recordDownloadsBatch([entry]);
  }

  async recordDownloadsBatch(
    entries: Array<{
      pageKey: string;
      pageName?: string;
      mediaId: string;
      mediaType: MediaType;
      filename: string;
      permalink?: string;
      downloadedAt?: number;
    }>,
  ): Promise<void> {
    if (entries.length === 0) return;
    const db = await this.open();
    if (!db) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const now = Date.now();

      for (const entry of entries) {
        const record: DownloadedRecord = {
          id: buildRecordId(entry.pageKey, entry.mediaId),
          pageKey: entry.pageKey,
          pageName: entry.pageName,
          mediaId: entry.mediaId,
          mediaType: entry.mediaType,
          filename: entry.filename,
          permalink: entry.permalink,
          downloadedAt: entry.downloadedAt ?? now,
        };
        store.put(record);
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
    });
  }

  async getDownloadedIds(pageKey: string): Promise<string[]> {
    const db = await this.open();
    if (!db) return [];

    return new Promise<string[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const index = tx.objectStore(STORE_NAME).index(INDEX_PAGE_KEY);
      const req = index.getAll(IDBKeyRange.only(pageKey));

      req.onsuccess = () => {
        const records = (req.result as DownloadedRecord[] | undefined) ?? [];
        resolve(records.map((r) => r.mediaId));
      };
      req.onerror = () => resolve([]);
    });
  }

  async isMediaDownloaded(pageKey: string, mediaId: string): Promise<boolean> {
    const db = await this.open();
    if (!db) return false;

    return new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx
        .objectStore(STORE_NAME)
        .get(buildRecordId(pageKey, mediaId));

      req.onsuccess = () => resolve(Boolean(req.result));
      req.onerror = () => resolve(false);
    });
  }

  async getRecordsByPage(pageKey: string): Promise<DownloadedRecord[]> {
    const db = await this.open();
    if (!db) return [];

    return new Promise<DownloadedRecord[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const index = tx.objectStore(STORE_NAME).index(INDEX_PAGE_KEY);
      const req = index.getAll(IDBKeyRange.only(pageKey));

      req.onsuccess = () => {
        const records = (req.result as DownloadedRecord[] | undefined) ?? [];
        records.sort((a, b) => b.downloadedAt - a.downloadedAt);
        resolve(records);
      };
      req.onerror = () => resolve([]);
    });
  }

  async getPageHistorySummaries(): Promise<PageHistorySummary[]> {
    const db = await this.open();
    if (!db) return [];

    return new Promise<PageHistorySummary[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();

      req.onsuccess = () => {
        const records = (req.result as DownloadedRecord[] | undefined) ?? [];
        const byPage = new Map<string, PageHistorySummary>();

        for (const rec of records) {
          let summary = byPage.get(rec.pageKey);
          if (!summary) {
            summary = {
              pageKey: rec.pageKey,
              pageName: rec.pageName || rec.pageKey,
              totalCount: 0,
              photoCount: 0,
              videoCount: 0,
              reelCount: 0,
              audioCount: 0,
              lastDownloadedAt: rec.downloadedAt,
            };
            byPage.set(rec.pageKey, summary);
          }

          summary.totalCount += 1;
          if (rec.mediaType === 'photo') summary.photoCount += 1;
          else if (rec.mediaType === 'video') summary.videoCount += 1;
          else if (rec.mediaType === 'reel') summary.reelCount += 1;
          else if (rec.mediaType === 'audio') {
            summary.audioCount = (summary.audioCount ?? 0) + 1;
          }

          if (rec.downloadedAt >= summary.lastDownloadedAt) {
            summary.lastDownloadedAt = rec.downloadedAt;
            if (rec.pageName) {
              summary.pageName = rec.pageName;
            }
          }
        }

        const list = Array.from(byPage.values());
        list.sort((a, b) => b.lastDownloadedAt - a.lastDownloadedAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    });
  }

  async clearPageHistory(pageKey: string): Promise<number> {
    const db = await this.open();
    if (!db) return 0;

    return new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const index = tx.objectStore(STORE_NAME).index(INDEX_PAGE_KEY);
      const req = index.openCursor(IDBKeyRange.only(pageKey));
      let deleted = 0;

      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          cursor.delete();
          deleted += 1;
          cursor.continue();
        }
      };

      tx.oncomplete = () => resolve(deleted);
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear page history'));
    });
  }

  async clearAllHistory(): Promise<void> {
    const db = await this.open();
    if (!db) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear history'));
    });
  }
}

export const historyDb = new HistoryDatabase();
