import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  createMountainsCacheStore,
  withTrailPreviews,
  type CacheFileApi,
} from '../src/modules/destination-pack/mountainsCacheStore.ts';
import type { Mountain } from '../src/modules/destination-pack/mountainTypes.ts';
import { createPackStore, type PackFiles } from '../src/modules/destination-pack/store.ts';
import type { Destination } from '../src/modules/destination-pack/types.ts';
import { buildMountainEntries, DEFAULT_EXPLORE_FILTERS, filterMountainEntries } from '../src/modules/explore/mountainQuery.ts';
import {
  createPhotoDiskCache,
  photoCacheFilename,
  type PhotoCacheFs,
} from '../src/modules/explore/photoCacheCore.ts';

function fakePhotoFs(options?: {
  sizes?: Record<string, number>;
  onDownloadStart?: (url: string) => void;
  delayMs?: number;
}) {
  const files = new Map<string, string>();
  const downloads: string[] = [];
  let inFlight = 0;
  let maxObservedConcurrent = 0;
  let indexWrites = 0;

  const fs: PhotoCacheFs = {
    async ensureDir() {},
    async listFiles() {
      return [...files.keys()];
    },
    async readIndex() {
      return files.get('index.json') ?? null;
    },
    async writeIndex(content) {
      indexWrites++;
      files.set('index.json', content);
    },
    async download(url, filename) {
      downloads.push(url);
      options?.onDownloadStart?.(url);
      inFlight++;
      maxObservedConcurrent = Math.max(maxObservedConcurrent, inFlight);
      try {
        if (options?.delayMs) {
          await new Promise((r) => setTimeout(r, options.delayMs));
        }
        const bytes = options?.sizes?.[url] ?? 1000;
        files.set(filename, `bytes:${bytes}`);
        return bytes;
      } finally {
        inFlight--;
      }
    },
    async removeFile(filename) {
      files.delete(filename);
    },
    fileUri: (filename) => `file:///cache/mountain-photos/${filename}`,
  };

  return {
    fs,
    files,
    downloads,
    getMaxConcurrent: () => maxObservedConcurrent,
    getIndexWrites: () => indexWrites,
  };
}

describe('photoCacheCore', () => {
  test('generates deterministic filesystem-safe cache filenames', () => {
    const a = photoCacheFilename('https://example.supabase.co/storage/v1/object/public/mountain-photos/batulao/cover.webp');
    const b = photoCacheFilename('https://example.supabase.co/storage/v1/object/public/mountain-photos/batulao/cover.webp');
    const c = photoCacheFilename('https://example.supabase.co/storage/v1/object/public/mountain-photos/batulao/gallery-2.webp');
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.match(a, /^batulao-[a-z0-9]{7}\.webp$/);
  });

  test('deduplicates, caps concurrency, prioritizes high queue, and resolves local URIs', async () => {
    const started: string[] = [];
    const fake = fakePhotoFs({
      delayMs: 10,
      onDownloadStart: (url) => started.push(url),
    });
    const cache = createPhotoDiskCache({
      fs: fake.fs,
      maxConcurrent: 2,
      notifyDelayMs: 0,
      flushDelayMs: 0,
    });
    await cache.hydrate();

    const urls = [
      'https://cdn.test/photos/a/cover.webp',
      'https://cdn.test/photos/b/cover.webp',
      'https://cdn.test/photos/c/cover.webp',
      'https://cdn.test/photos/a/cover.webp', // duplicate
    ];
    cache.prefetch(urls, { priority: 'low' });
    cache.prefetch(['https://cdn.test/photos/urgent/cover.webp'], { priority: 'high' });

    await cache.flushPending();

    assert.equal(fake.downloads.length, 4);
    assert.ok(fake.getMaxConcurrent() <= 2, `expected <= 2 concurrent, saw ${fake.getMaxConcurrent()}`);
    // High-priority item runs before remaining queued low-priority items.
    assert.ok(
      started.indexOf('https://cdn.test/photos/urgent/cover.webp') <
        started.indexOf('https://cdn.test/photos/c/cover.webp'),
    );
    assert.match(cache.getLocalUri('https://cdn.test/photos/a/cover.webp') ?? '', /^file:\/\/\/cache\/mountain-photos\/a-/);
    assert.equal(cache.stats().count, 4);
  });

  test('skips background downloads while offline', async () => {
    let offline = true;
    const fake = fakePhotoFs();
    const cache = createPhotoDiskCache({
      fs: fake.fs,
      isOffline: () => offline,
      notifyDelayMs: 0,
      flushDelayMs: 0,
    });
    await cache.hydrate();

    cache.prefetch(['https://cdn.test/photos/batulao/cover.webp']);
    await cache.flushPending();
    assert.equal(fake.downloads.length, 0);
    assert.equal(cache.getLocalUri('https://cdn.test/photos/batulao/cover.webp'), null);

    // Once back online, new prefetch proceeds cleanly.
    offline = false;
    cache.prefetch(['https://cdn.test/photos/batulao/cover.webp']);
    await cache.flushPending();
    assert.equal(fake.downloads.length, 1);
    assert.ok(cache.getLocalUri('https://cdn.test/photos/batulao/cover.webp'));
  });

  test('evicts least-recently-used photos when over byte budget', async () => {
    let clock = 1_000;
    const u1 = 'https://cdn.test/photos/m1/cover.webp';
    const u2 = 'https://cdn.test/photos/m2/cover.webp';
    const u3 = 'https://cdn.test/photos/m3/cover.webp';
    const fake = fakePhotoFs({ sizes: { [u1]: 600, [u2]: 600, [u3]: 600 } });
    const cache = createPhotoDiskCache({
      fs: fake.fs,
      now: () => clock,
      maxBytes: 1200,
      maxConcurrent: 1,
      notifyDelayMs: 0,
      flushDelayMs: 0,
    });
    await cache.hydrate();

    cache.prefetch([u1]);
    await cache.flushPending();
    clock += 120_000;

    cache.prefetch([u2]);
    await cache.flushPending();
    clock += 120_000;

    // Touch u1 so u2 becomes the least-recently-used entry.
    assert.ok(cache.getLocalUri(u1));
    clock += 120_000;

    cache.prefetch([u3]);
    await cache.flushPending();

    assert.ok(cache.getLocalUri(u1), 'recently accessed u1 should stay cached');
    assert.equal(cache.getLocalUri(u2), null, 'least-recently-used u2 should be evicted');
    assert.ok(cache.getLocalUri(u3), 'newly downloaded u3 should be cached');
    assert.equal(cache.stats().bytes, 1200);
  });

  test('hydrate cleans orphaned files and prune removes deleted catalog photos', async () => {
    const fake = fakePhotoFs();
    const u1 = 'https://cdn.test/photos/keep/cover.webp';
    const u2 = 'https://cdn.test/photos/drop/cover.webp';
    const cache = createPhotoDiskCache({
      fs: fake.fs,
      notifyDelayMs: 0,
      flushDelayMs: 0,
    });
    await cache.hydrate();
    cache.prefetch([u1, u2]);
    await cache.flushPending();

    // Add an orphan file on disk and re-hydrate a fresh cache instance.
    fake.files.set('orphan-deadbeef.webp', 'junk');
    const reopened = createPhotoDiskCache({
      fs: fake.fs,
      notifyDelayMs: 0,
      flushDelayMs: 0,
    });
    await reopened.hydrate();
    assert.equal(fake.files.has('orphan-deadbeef.webp'), false);
    assert.ok(reopened.getLocalUri(u1));
    assert.ok(reopened.getLocalUri(u2));

    await reopened.prune(new Set([u1]));
    await reopened.flushPending();
    assert.ok(reopened.getLocalUri(u1));
    assert.equal(reopened.getLocalUri(u2), null);
    assert.equal(reopened.stats().count, 1);
  });
});

describe('PackStore in-memory caching', () => {
  test('memoizes getPack and listDownloaded reads and invalidates on download/remove', async () => {
    const files = new Map<string, string>();
    const dirs = new Set<string>();
    let readCount = 0;
    let listDirCount = 0;

    const api: PackFiles = {
      async readText(path) {
        readCount++;
        return files.get(path) ?? null;
      },
      async writeText(path, text) {
        files.set(path, text);
      },
      async listDirectories() {
        listDirCount++;
        return [...dirs];
      },
      async makeDirectory(path) {
        dirs.add(path);
      },
      async remove(path) {
        dirs.delete(path);
        for (const k of [...files.keys()]) {
          if (k === path || k.startsWith(`${path}/`)) files.delete(k);
        }
      },
      async move(from, to) {
        dirs.delete(from);
        dirs.add(to);
        for (const [k, v] of [...files.entries()]) {
          if (k.startsWith(`${from}/`)) {
            files.delete(k);
            files.set(`${to}/${k.slice(from.length + 1)}`, v);
          }
        }
      },
      async download(_url, path, onProgress) {
        files.set(path, 'pmtiles');
        onProgress(100, 100);
      },
      uri: (path) => `file:///packs/${path}`,
    };

    const dest: Destination = {
      id: 'batulao',
      name: 'Mt. Batulao',
      region: 'Batangas',
      summary: { en: '', fil: '' },
      latitude: 14.04,
      longitude: 120.8,
      elevationM: 811,
      packVersion: 1,
      mapPath: 'batulao.pmtiles',
      mapBytes: 100,
      isPlaceholder: false,
    };

    const store = createPackStore({
      files: api,
      catalog: {
        listDestinations: async () => [dest],
        fetchContent: async () => ({
          content: { destination: dest, trails: [], waypoints: [], passages: [] },
          bytes: 50,
        }),
        mapUrl: (p) => `https://maps.test/${p}`,
      },
    });

    await store.downloadPack(dest);
    const readsAfterDownload = readCount;

    // Repeated getPack calls come from memory (zero disk reads).
    assert.equal((await store.getPack('batulao'))?.destination.id, 'batulao');
    assert.equal((await store.getPack('batulao'))?.destination.id, 'batulao');
    assert.equal(readCount, readsAfterDownload);

    // listDownloaded reads directory once then stays memoized.
    const dirsBeforeList = listDirCount;
    assert.equal((await store.listDownloaded()).length, 1);
    assert.equal((await store.listDownloaded()).length, 1);
    assert.equal(listDirCount, dirsBeforeList + 1);

    // removePack invalidates both caches cleanly.
    await store.removePack('batulao');
    assert.equal(await store.getPack('batulao'), null);
    assert.deepEqual(await store.listDownloaded(), []);
  });
});

describe('MountainsCacheStore caching & O(N+M) preview join', () => {
  test('memoizes reads and skips unchanged flash rewrites', async () => {
    const files = new Map<string, string>();
    let reads = 0;
    let writes = 0;

    const api: CacheFileApi = {
      async readText(path) {
        reads++;
        return files.get(path) ?? null;
      },
      async writeText(path, content) {
        writes++;
        files.set(path, content);
      },
      async move(from, to) {
        const val = files.get(from);
        if (val !== undefined) {
          files.set(to, val);
          files.delete(from);
        }
      },
      async remove(path) {
        files.delete(path);
      },
    };

    const sample: Mountain[] = [
      {
        id: 'batulao',
        name: 'Mount Batulao',
        altNames: [],
        latitude: 14.04,
        longitude: 120.8,
        elevationM: 811,
        municipality: 'Calaca',
        province: 'Batangas',
        region: 'Calabarzon',
        islandGroup: 'Luzon',
        level: 'trail',
        destinationId: 'batulao',
        status: 'not_confirmed',
        statusNote: null,
        statusSource: null,
        statusAsOf: null,
        published: [],
        sources: [],
      },
    ];

    const store = createMountainsCacheStore(api, () => new Date('2026-12-28T01:00:00.000Z'));
    await store.write(sample);
    assert.equal(writes, 1);

    // Identical write skips flash I/O.
    await store.write(sample);
    assert.equal(writes, 1);

    // Read back with savedAt metadata intact.
    const meta = await store.readWithMeta();
    assert.equal(reads, 1);
    assert.equal(meta?.savedAt, '2026-12-28T01:00:00.000Z');
    assert.equal(meta?.mountains.length, 1);

    // O(N+M) withTrailPreviews maps trails by destinationId cleanly.
    const enriched = withTrailPreviews(
      sample,
      [{ id: 'new-trail', destinationId: 'batulao', name: 'New Trail', distanceM: 3400, ascentM: 380 }],
      [],
    );
    assert.equal(enriched[0].trails?.length, 1);
    assert.equal(enriched[0].trails?.[0].id, 'new-trail');
  });

  test('pre-normalized name ranks prefix matches ahead of substring matches', () => {
    const mk = (id: string, name: string): Mountain => ({
      id,
      name,
      altNames: [],
      latitude: 14,
      longitude: 121,
      elevationM: 1000,
      municipality: null,
      province: null,
      region: 'Luzon',
      islandGroup: 'Luzon',
      level: 'listed',
      destinationId: null,
      status: 'not_confirmed',
      statusNote: null,
      statusSource: null,
      statusAsOf: null,
      published: [],
      sources: [],
    });

    const entries = buildMountainEntries([mk('a', 'Little Apo'), mk('b', 'Mount Apo')], [], []);
    assert.equal(entries[1].normalizedName, 'mt apo');
    const results = filterMountainEntries(entries, 'Mt. Apo', DEFAULT_EXPLORE_FILTERS, true);
    assert.equal(results[0].mountain.id, 'b');
  });
});
