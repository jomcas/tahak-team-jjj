import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { isOffline } from '../../shell/connectivity';
import { listDownloaded } from '../destination-pack';
import { photoDiskCache, schedulePhotoPrefetch } from './photoDiskCache';
import { SPOTLIGHT_PHOTOS } from './reliefRegistry';

export type MountainPhotoRow = {
  id: string;
  mountain_id: string;
  storage_path: string;
  caption: string | null;
  credit: string;
  license: string;
  source_url: string | null;
  position: number;
  is_cover: boolean;
};

export type MountainPhoto = {
  id: string;
  mountainId: string;
  uri: string;
  caption: string | null;
  credit: string;
  license: string;
  sourceUrl: string | null;
  isCover: boolean;
  position: number;
};

export type ResolvedPhoto = {
  id: string;
  source: ImageSourcePropType;
  caption: string | null;
  credit: string;
  license: string;
  sourceUrl: string | null;
  /** True when served from bundled assets or local disk cache (zero network needed). */
  cachedLocally?: boolean;
};

type PhotoStoreEnvelope = {
  version: 2;
  savedAt: number;
  fingerprint: string;
  byMountain: Record<string, MountainPhoto[]>;
};

const CACHE_KEY = 'tahak.mountainPhotos.v1';
const BUCKET = 'mountain-photos';
/** Fresh metadata window for stale-while-revalidate (15 minutes). */
export const PHOTOS_TTL_MS = 15 * 60_000;

export function buildPhotoUrl(supabaseUrl: string, storagePath: string): string {
  const base = supabaseUrl.replace(/\/+$/, '');
  const clean = storagePath.replace(/^\/+/, '');
  return `${base}/storage/v1/object/public/${BUCKET}/${clean}`;
}

export function groupMountainPhotos(
  rows: readonly MountainPhotoRow[],
  supabaseUrl: string,
): Record<string, MountainPhoto[]> {
  const map: Record<string, MountainPhoto[]> = {};
  if (!supabaseUrl) return map;
  for (const row of rows) {
    if (!row.mountain_id || !row.storage_path || !row.credit || !row.license) continue;
    const item: MountainPhoto = {
      id: row.id,
      mountainId: row.mountain_id,
      uri: buildPhotoUrl(supabaseUrl, row.storage_path),
      caption: row.caption ?? null,
      credit: row.credit,
      license: row.license,
      sourceUrl: row.source_url ?? null,
      isCover: Boolean(row.is_cover),
      position: Number.isFinite(row.position) ? row.position : 0,
    };
    (map[row.mountain_id] ??= []).push(item);
  }
  for (const list of Object.values(map)) {
    list.sort((a, b) => Number(b.isCover) - Number(a.isCover) || a.position - b.position);
  }
  return map;
}

export function computePhotosFingerprint(byMountain: Record<string, MountainPhoto[]>): string {
  const keys = Object.keys(byMountain).sort();
  let acc = `${keys.length}:`;
  for (const k of keys) {
    const list = byMountain[k] ?? [];
    for (const p of list) {
      acc += `${k}|${p.id}|${p.uri}|${p.position}|${p.isCover ? 1 : 0}|${p.caption ?? ''}|${p.credit};`;
    }
  }
  return acc;
}

export function resolveCoverPhoto(
  mountainId: string,
  destinationId: string | null | undefined,
  byMountain: Record<string, MountainPhoto[]>,
  localUris?: ReadonlyMap<string, string>,
): ResolvedPhoto | undefined {
  const remote = byMountain[mountainId]?.[0];
  if (remote) {
    const localUri = localUris?.get(remote.uri);
    return {
      id: remote.id,
      source: { uri: localUri ?? remote.uri },
      caption: remote.caption,
      credit: remote.credit,
      license: remote.license,
      sourceUrl: remote.sourceUrl,
      cachedLocally: Boolean(localUri),
    };
  }
  const bundled = destinationId ? SPOTLIGHT_PHOTOS[destinationId] : undefined;
  if (bundled) {
    return {
      id: `bundled-${destinationId}`,
      source: bundled.source,
      caption: null,
      credit: bundled.credit,
      license: bundled.license,
      sourceUrl: null,
      cachedLocally: true,
    };
  }
  return undefined;
}

export function resolveGalleryPhotos(
  mountainId: string,
  destinationId: string | null | undefined,
  byMountain: Record<string, MountainPhoto[]>,
  localUris?: ReadonlyMap<string, string>,
): ResolvedPhoto[] {
  const remote = byMountain[mountainId];
  if (remote && remote.length > 0) {
    return remote.map((p) => {
      const localUri = localUris?.get(p.uri);
      return {
        id: p.id,
        source: { uri: localUri ?? p.uri },
        caption: p.caption,
        credit: p.credit,
        license: p.license,
        sourceUrl: p.sourceUrl,
        cachedLocally: Boolean(localUri),
      };
    });
  }
  const bundled = destinationId ? SPOTLIGHT_PHOTOS[destinationId] : undefined;
  if (bundled) {
    return [
      {
        id: `bundled-${destinationId}`,
        source: bundled.source,
        caption: null,
        credit: bundled.credit,
        license: bundled.license,
        sourceUrl: null,
        cachedLocally: true,
      },
    ];
  }
  return [];
}

export type MountainPhotosState = {
  byMountain: Record<string, MountainPhoto[]>;
  localUris: ReadonlyMap<string, string>;
};

let byMountainSnapshot: Record<string, MountainPhoto[]> = {};
let combinedSnapshot: MountainPhotosState = {
  byMountain: byMountainSnapshot,
  localUris: photoDiskCache.getSnapshot(),
};
let lastFetchedAt = 0;
let lastFingerprint = '';
let hydrated = false;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(nextByMountain = byMountainSnapshot) {
  byMountainSnapshot = nextByMountain;
  combinedSnapshot = {
    byMountain: byMountainSnapshot,
    localUris: photoDiskCache.getSnapshot(),
  };
  for (const fn of listeners) fn();
}

// Re-emit whenever background disk downloads finish so cards seamlessly point to local file:// URIs.
photoDiskCache.subscribe(() => {
  if (Object.keys(byMountainSnapshot).length > 0) {
    emit(byMountainSnapshot);
  }
});

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Prefetches cover photos in priority order: downloaded mountains first, then the rest of the catalog. */
async function warmCoverPhotoCache(byMountain: Record<string, MountainPhoto[]>) {
  if (isOffline()) return;
  const downloadedIds = new Set(
    (await listDownloaded().catch(() => [])).map((d) => d.id),
  );
  const high: string[] = [];
  const low: string[] = [];
  for (const [mountainId, list] of Object.entries(byMountain)) {
    const cover = list[0];
    if (!cover) continue;
    if (downloadedIds.has(mountainId)) high.push(cover.uri);
    else low.push(cover.uri);
  }
  if (high.length > 0) schedulePhotoPrefetch(high, 'high');
  if (low.length > 0) schedulePhotoPrefetch(low, 'low');
}

/** Warms all gallery photos for a mountain the user just opened so its gallery & lightbox work offline. */
export function prefetchMountainGallery(mountainId: string): void {
  const list = byMountainSnapshot[mountainId];
  if (!list || list.length === 0) return;
  schedulePhotoPrefetch(
    list.map((p) => p.uri),
    'high',
  );
}

async function hydrateFromCache() {
  if (hydrated) return;
  hydrated = true;
  await photoDiskCache.hydrate().catch(() => undefined);
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      (parsed as Partial<PhotoStoreEnvelope>).version === 2 &&
      (parsed as Partial<PhotoStoreEnvelope>).byMountain &&
      typeof (parsed as Partial<PhotoStoreEnvelope>).byMountain === 'object' &&
      !Array.isArray((parsed as Partial<PhotoStoreEnvelope>).byMountain)
    ) {
      const env = parsed as PhotoStoreEnvelope;
      lastFetchedAt = typeof env.savedAt === 'number' ? env.savedAt : 0;
      lastFingerprint = typeof env.fingerprint === 'string' ? env.fingerprint : '';
      if (Object.keys(byMountainSnapshot).length === 0) {
        emit(env.byMountain);
      }
      void warmCoverPhotoCache(env.byMountain);
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      Object.keys(byMountainSnapshot).length === 0
    ) {
      // Migrate legacy v1 cache seamlessly.
      const legacy = parsed as Record<string, MountainPhoto[]>;
      lastFingerprint = computePhotosFingerprint(legacy);
      emit(legacy);
      void warmCoverPhotoCache(legacy);
    }
  } catch {
    // Ignore corrupt or missing local cache.
  }
}

export async function refreshMountainPhotos(options?: { force?: boolean }): Promise<void> {
  const force = options?.force ?? false;
  if (inflight) return inflight;
  if (!force && isOffline()) return;
  if (!force && lastFetchedAt > 0 && Date.now() - lastFetchedAt < PHOTOS_TTL_MS) {
    // Metadata is fresh; still ensure background cover downloads run if we just came online.
    void warmCoverPhotoCache(byMountainSnapshot);
    return;
  }

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!supabaseUrl || !anonKey) return;

  inflight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const base = supabaseUrl.replace(/\/+$/, '');
      const all: MountainPhotoRow[] = [];
      for (let page = 0; page < 10; page++) {
        const from = page * 1000;
        const to = from + 999;
        const res = await fetch(
          `${base}/rest/v1/mountain_photos?select=id,mountain_id,storage_path,caption,credit,license,source_url,position,is_cover&order=is_cover.desc,position.asc,created_at.asc`,
          {
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${anonKey}`,
              Range: `${from}-${to}`,
            },
            signal: controller.signal,
          },
        );
        if (!res.ok) return;
        const rows = (await res.json()) as MountainPhotoRow[];
        all.push(...rows);
        if (rows.length < 1000) break;
      }
      const grouped = groupMountainPhotos(all, base);
      const fingerprint = computePhotosFingerprint(grouped);
      lastFetchedAt = Date.now();

      const validUrls = new Set<string>();
      for (const list of Object.values(grouped)) {
        for (const p of list) validUrls.add(p.uri);
      }

      if (fingerprint !== lastFingerprint) {
        lastFingerprint = fingerprint;
        emit(grouped);
        const envelope: PhotoStoreEnvelope = {
          version: 2,
          savedAt: lastFetchedAt,
          fingerprint,
          byMountain: grouped,
        };
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(envelope)).catch(() => undefined);
        void photoDiskCache.prune(validUrls);
      }
      void warmCoverPhotoCache(grouped);
    } catch {
      // Offline or unreachable: keep cached photos and bundled relief art.
    } finally {
      clearTimeout(timer);
      inflight = null;
    }
  })();

  return inflight;
}

let booted = false;

export function useMountainPhotos(): MountainPhotosState {
  const data = useSyncExternalStore(subscribe, () => combinedSnapshot);
  useEffect(() => {
    if (booted) return;
    booted = true;
    void hydrateFromCache().then(() => refreshMountainPhotos());
  }, []);
  return data;
}
