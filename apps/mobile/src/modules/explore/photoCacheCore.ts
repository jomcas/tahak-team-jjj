// Pure LRU disk-cache manager for remote mountain photos. Zero React Native runtime imports
// so Node unit tests can exercise eviction, deduplication, pruning, and concurrency directly.

export type PhotoCacheEntry = {
  file: string;
  bytes: number;
  lastAccess: number;
};

export type PhotoCacheIndex = {
  version: number;
  entries: Record<string, PhotoCacheEntry>;
};

export type PhotoCacheFs = {
  ensureDir(): Promise<void>;
  listFiles(): Promise<string[]>;
  readIndex(): Promise<string | null>;
  writeIndex(content: string): Promise<void>;
  /** Downloads url to filename inside the cache folder. Returns written bytes. */
  download(url: string, filename: string): Promise<number>;
  removeFile(filename: string): Promise<void>;
  fileUri(filename: string): string;
};

export type PhotoDiskCacheOptions = {
  fs: PhotoCacheFs;
  isOffline?: () => boolean;
  now?: () => number;
  /** Maximum total bytes stored on disk (default 25 MiB). */
  maxBytes?: number;
  /** Maximum cached image files (default 200). */
  maxFiles?: number;
  /** Maximum parallel background downloads (default 3). */
  maxConcurrent?: number;
  /** Debounce window for batching listener notifications after downloads finish. */
  notifyDelayMs?: number;
  /** Debounce window for flushing index metadata to disk. */
  flushDelayMs?: number;
  setTimer?: (fn: () => void, ms: number) => () => void;
};

export type PhotoDiskCache = {
  hydrate(): Promise<void>;
  getLocalUri(url: string): string | null;
  prefetch(urls: readonly string[], options?: { priority?: 'high' | 'low' }): void;
  prune(validUrls: ReadonlySet<string>): Promise<void>;
  subscribe(listener: () => void): () => void;
  getSnapshot(): ReadonlyMap<string, string>;
  stats(): { count: number; bytes: number };
  /** Waits for any currently queued/running downloads to settle (helpful in tests). */
  flushPending(): Promise<void>;
};

const INDEX_VERSION = 1;
const INDEX_FILE = 'index.json';
const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
const DEFAULT_MAX_FILES = 200;
const DEFAULT_MAX_CONCURRENT = 3;

/** Deterministic FNV-1a 32-bit hash for stable, filesystem-safe cache keys. */
export function hashUrl(url: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36).padStart(7, '0');
}

export function photoCacheFilename(url: string): string {
  const clean = url.split('?')[0] ?? url;
  const extMatch = clean.match(/\.(webp|jpg|jpeg|png)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase().replace('jpeg', 'jpg') : 'webp';
  const segs = clean.split('/').filter(Boolean);
  const hint = (segs[segs.length - 2] ?? 'img').replace(/[^a-z0-9-]/gi, '').slice(0, 24) || 'img';
  return `${hint}-${hashUrl(url)}.${ext}`;
}

export function parseCacheIndex(raw: string | null): PhotoCacheIndex {
  if (!raw) return { version: INDEX_VERSION, entries: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<PhotoCacheIndex>;
    if (parsed.version !== INDEX_VERSION || !parsed.entries || typeof parsed.entries !== 'object') {
      return { version: INDEX_VERSION, entries: {} };
    }
    const entries: Record<string, PhotoCacheEntry> = {};
    for (const [url, entry] of Object.entries(parsed.entries)) {
      if (
        entry &&
        typeof entry.file === 'string' &&
        typeof entry.bytes === 'number' &&
        Number.isFinite(entry.bytes) &&
        typeof entry.lastAccess === 'number' &&
        Number.isFinite(entry.lastAccess)
      ) {
        entries[url] = { file: entry.file, bytes: Math.max(0, entry.bytes), lastAccess: entry.lastAccess };
      }
    }
    return { version: INDEX_VERSION, entries };
  } catch {
    return { version: INDEX_VERSION, entries: {} };
  }
}

export function createPhotoDiskCache(options: PhotoDiskCacheOptions): PhotoDiskCache {
  const { fs } = options;
  const now = options.now ?? (() => Date.now());
  const isOffline = options.isOffline ?? (() => false);
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxConcurrent = Math.max(1, options.maxConcurrent ?? DEFAULT_MAX_CONCURRENT);
  const notifyDelayMs = options.notifyDelayMs ?? 200;
  const flushDelayMs = options.flushDelayMs ?? 600;
  const setTimer =
    options.setTimer ??
    ((fn, ms) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    });

  let index: PhotoCacheIndex = { version: INDEX_VERSION, entries: {} };
  let uriMap = new Map<string, string>();
  let hydrated = false;
  let hydratePromise: Promise<void> | null = null;

  const listeners = new Set<() => void>();
  const highQueue: string[] = [];
  const lowQueue: string[] = [];
  const queued = new Set<string>();
  const active = new Map<string, Promise<void>>();
  const failedAt = new Map<string, number>();
  const RETRY_COOLDOWN_MS = 60_000;

  let cancelNotify: (() => void) | null = null;
  let cancelFlush: (() => void) | null = null;
  let indexDirty = false;
  let idleResolvers: (() => void)[] = [];

  function isIdle() {
    return active.size === 0 && (isOffline() || (highQueue.length === 0 && lowQueue.length === 0));
  }

  function resolveIdleIfDone() {
    if (isIdle()) {
      const list = idleResolvers;
      idleResolvers = [];
      for (const resolve of list) resolve();
    }
  }

  function rebuildSnapshot() {
    const next = new Map<string, string>();
    for (const [url, entry] of Object.entries(index.entries)) {
      next.set(url, fs.fileUri(entry.file));
    }
    uriMap = next;
  }

  function emitNow() {
    cancelNotify = null;
    for (const fn of listeners) fn();
  }

  function scheduleNotify() {
    if (notifyDelayMs <= 0) {
      emitNow();
      return;
    }
    if (cancelNotify) return;
    cancelNotify = setTimer(emitNow, notifyDelayMs);
  }

  async function flushIndexNow() {
    cancelFlush = null;
    if (!indexDirty) return;
    indexDirty = false;
    await fs.writeIndex(JSON.stringify(index)).catch(() => undefined);
  }

  function scheduleFlush() {
    indexDirty = true;
    if (flushDelayMs <= 0) {
      void flushIndexNow();
      return;
    }
    if (cancelFlush) return;
    cancelFlush = setTimer(() => void flushIndexNow(), flushDelayMs);
  }

  async function evictIfNeeded() {
    const list = Object.entries(index.entries);
    let totalBytes = list.reduce((sum, [, e]) => sum + e.bytes, 0);
    if (totalBytes <= maxBytes && list.length <= maxFiles) return;

    // Evict least-recently-used entries first.
    list.sort((a, b) => a[1].lastAccess - b[1].lastAccess);
    let count = list.length;
    let changed = false;
    for (const [url, entry] of list) {
      if (totalBytes <= maxBytes && count <= maxFiles) break;
      delete index.entries[url];
      totalBytes -= entry.bytes;
      count -= 1;
      changed = true;
      await fs.removeFile(entry.file).catch(() => undefined);
    }
    if (changed) {
      rebuildSnapshot();
      scheduleFlush();
      scheduleNotify();
    }
  }

  function nextUrl(): string | undefined {
    return highQueue.shift() ?? lowQueue.shift();
  }

  function pump() {
    if (!hydrated || isOffline()) {
      resolveIdleIfDone();
      return;
    }
    while (active.size < maxConcurrent) {
      const url = nextUrl();
      if (!url) break;
      queued.delete(url);
      if (index.entries[url] || active.has(url)) continue;

      const lastFail = failedAt.get(url);
      if (lastFail !== undefined && now() - lastFail < RETRY_COOLDOWN_MS) continue;

      const filename = photoCacheFilename(url);
      const task = (async () => {
        try {
          await fs.ensureDir();
          const bytes = await fs.download(url, filename);
          if (bytes <= 0) {
            await fs.removeFile(filename).catch(() => undefined);
            failedAt.set(url, now());
            return;
          }
          failedAt.delete(url);
          index.entries[url] = { file: filename, bytes, lastAccess: now() };
          rebuildSnapshot();
          scheduleFlush();
          scheduleNotify();
          await evictIfNeeded();
        } catch {
          failedAt.set(url, now());
          await fs.removeFile(filename).catch(() => undefined);
        }
      })().finally(() => {
        active.delete(url);
        pump();
        resolveIdleIfDone();
      });

      active.set(url, task);
    }
    resolveIdleIfDone();
  }

  return {
    async hydrate() {
      if (hydrated) return;
      if (hydratePromise) return hydratePromise;
      hydratePromise = (async () => {
        try {
          await fs.ensureDir();
          const [rawIndex, diskFiles] = await Promise.all([
            fs.readIndex().catch(() => null),
            fs.listFiles().catch(() => []),
          ]);
          const parsed = parseCacheIndex(rawIndex);
          const onDisk = new Set(diskFiles);
          const referenced = new Set<string>();
          let dirty = false;

          for (const [url, entry] of Object.entries(parsed.entries)) {
            if (!onDisk.has(entry.file)) {
              delete parsed.entries[url];
              dirty = true;
            } else {
              referenced.add(entry.file);
            }
          }

          // Clean up any orphaned files left behind by interrupted downloads.
          for (const file of diskFiles) {
            if (file === INDEX_FILE || referenced.has(file)) continue;
            await fs.removeFile(file).catch(() => undefined);
          }

          index = parsed;
          rebuildSnapshot();
          hydrated = true;
          if (dirty) scheduleFlush();
          if (uriMap.size > 0) emitNow();
          await evictIfNeeded();
          pump();
        } catch {
          hydrated = true;
        }
      })();
      return hydratePromise;
    },

    getLocalUri(url) {
      const uri = uriMap.get(url);
      if (!uri) return null;
      const entry = index.entries[url];
      if (entry) {
        const ts = now();
        // Throttle LRU timestamp updates to avoid needless disk writes on rapid scroll.
        if (ts - entry.lastAccess > 60_000) {
          entry.lastAccess = ts;
          scheduleFlush();
        }
      }
      return uri;
    },

    prefetch(urls, opts) {
      const priority = opts?.priority ?? 'low';
      const target = priority === 'high' ? highQueue : lowQueue;
      for (const url of urls) {
        if (!url || !url.startsWith('http')) continue;
        if (index.entries[url] || active.has(url) || queued.has(url)) continue;
        queued.add(url);
        target.push(url);
      }
      pump();
    },

    async prune(validUrls) {
      if (!hydrated) await this.hydrate();
      let changed = false;
      for (const [url, entry] of Object.entries(index.entries)) {
        if (validUrls.has(url)) continue;
        delete index.entries[url];
        changed = true;
        await fs.removeFile(entry.file).catch(() => undefined);
      }
      if (changed) {
        rebuildSnapshot();
        scheduleFlush();
        scheduleNotify();
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    getSnapshot: () => uriMap,

    stats() {
      const values = Object.values(index.entries);
      return {
        count: values.length,
        bytes: values.reduce((sum, e) => sum + e.bytes, 0),
      };
    },

    async flushPending() {
      if (!isIdle()) {
        await new Promise<void>((resolve) => idleResolvers.push(resolve));
      }
      if (cancelFlush) {
        cancelFlush();
        await flushIndexNow();
      }
      if (cancelNotify) {
        cancelNotify();
        emitNow();
      }
    },
  };
}
