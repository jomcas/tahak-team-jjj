import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { isOffline, onReconnect } from '../../shell/connectivity';
import {
  listCatalog,
  listDownloaded,
  listMountains,
  readCachedMountains,
  readCachedMountainsAgeMs,
  subscribe as subscribePacks,
  writeCachedMountains,
} from '../destination-pack';
import { loadExploreDirectory, type ExploreDirectory } from './catalogStatus';
import { refreshMountainPhotos } from './mountainPhotos';
import { buildMountainEntries } from './mountainQuery';

/** Freshness window for automatic background catalog refreshes (15 minutes). */
export const EXPLORE_TTL_MS = 15 * 60_000;

export type ExploreDirectoryState = {
  directory: ExploreDirectory | null;
  refreshing: boolean;
};

let state: ExploreDirectoryState = { directory: null, refreshing: false };
let lastOnlineSyncAt = 0;
let booted = false;
let inflightRefresh: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(next: ExploreDirectoryState) {
  state = next;
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

async function loadLocalDirectory(): Promise<void> {
  const [mountains, downloaded] = await Promise.all([
    readCachedMountains(),
    listDownloaded().catch(() => []),
  ]);
  const entries = buildMountainEntries(mountains, [], downloaded);
  emit({
    directory: {
      entries,
      status: state.directory?.status ?? (isOffline() ? 'offline' : 'online'),
    },
    refreshing: state.refreshing,
  });
}

export async function refreshExploreDirectory(options?: { force?: boolean }): Promise<void> {
  const force = options?.force ?? false;
  if (inflightRefresh) return inflightRefresh;
  if (!force && isOffline()) {
    if (!state.directory) await loadLocalDirectory();
    return;
  }
  if (!force && lastOnlineSyncAt > 0 && Date.now() - lastOnlineSyncAt < EXPLORE_TTL_MS) {
    return;
  }
  if (!force) {
    const cacheAge = await readCachedMountainsAgeMs();
    if (cacheAge !== null && cacheAge < EXPLORE_TTL_MS && state.directory) {
      lastOnlineSyncAt = Date.now() - cacheAge;
      return;
    }
  }

  emit({ directory: state.directory, refreshing: true });
  inflightRefresh = (async () => {
    try {
      const next = await loadExploreDirectory({
        listCatalog,
        listDownloaded,
        listMountains,
        readCachedMountains,
        writeCachedMountains,
      });
      if (next.status === 'online') {
        lastOnlineSyncAt = Date.now();
      }
      emit({ directory: next, refreshing: false });
    } catch {
      emit({ directory: state.directory, refreshing: false });
    } finally {
      inflightRefresh = null;
    }
  })();
  return inflightRefresh;
}

function ensureBooted() {
  if (booted) return;
  booted = true;

  void loadLocalDirectory().then(() => refreshExploreDirectory({ force: false }));

  let packTimer: ReturnType<typeof setTimeout> | undefined;
  subscribePacks(() => {
    if (packTimer) clearTimeout(packTimer);
    packTimer = setTimeout(() => {
      void loadLocalDirectory();
    }, 250);
  });

  onReconnect(() => {
    void refreshMountainPhotos({ force: true });
    void refreshExploreDirectory({ force: true });
  });
}

export function useExploreDirectory() {
  const snapshot = useSyncExternalStore(subscribe, () => state);

  useEffect(() => {
    ensureBooted();
  }, []);

  const refresh = useCallback(() => refreshExploreDirectory({ force: true }), []);

  return {
    directory: snapshot.directory,
    refresh,
    refreshing: snapshot.refreshing,
  };
}
