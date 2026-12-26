// Offline cache for the Philippine mountains catalog (ADR 0002). Written atomically via
// a temp file so a mid-write crash never corrupts offline search.

import type { Mountain } from './mountainTypes.ts';

export type CacheFileApi = {
  readText(path: string): Promise<string | null>;
  writeText(path: string, content: string): Promise<void>;
  move(from: string, to: string): Promise<void>;
  remove(path: string): Promise<void>;
};

const CACHE_FILE = 'mountains-cache.json';
const CACHE_TMP = '.mountains-cache.tmp.json';
const CACHE_VERSION = 1;

type CachePayload = {
  version: number;
  savedAt: string;
  mountains: Mountain[];
};

export type MountainsCacheStore = {
  read(): Promise<Mountain[] | null>;
  write(mountains: Mountain[]): Promise<void>;
};

export function createMountainsCacheStore(
  files: CacheFileApi,
  now: () => Date = () => new Date(),
): MountainsCacheStore {
  return {
    async read() {
      const text = await files.readText(CACHE_FILE);
      if (!text) return null;
      try {
        const parsed = JSON.parse(text) as Partial<CachePayload>;
        if (parsed.version !== CACHE_VERSION || !Array.isArray(parsed.mountains)) return null;
        return parsed.mountains;
      } catch {
        return null;
      }
    },

    async write(mountains) {
      const payload: CachePayload = {
        version: CACHE_VERSION,
        savedAt: now().toISOString(),
        mountains,
      };
      await files.writeText(CACHE_TMP, JSON.stringify(payload));
      await files.remove(CACHE_FILE);
      await files.move(CACHE_TMP, CACHE_FILE);
    },
  };
}

// Store only the comparison fields. No geometry, passages, or Waypoints in the directory.
export function withTrailPreviews(
  mountains: Mountain[],
  trails: readonly (import('./mountainTypes').TrailPreview & { destinationId: string })[],
  previous: readonly Mountain[],
) {
  const old = new Map(previous.map((m) => [m.id, m]));
  return mountains.map((m) => {
    if (!m.destinationId || m.level !== 'trail') return m;
    const cached = old.get(m.id);
    const before = cached?.destinationId === m.destinationId ? cached : undefined;
    const fallback = m.trails ?? before?.trails ?? [];
    const rows = trails.filter((t) => t.destinationId === m.destinationId);
    const fact = m.published.length === 1 ? m.published[0] : null;
    const previews = (rows.length ? rows : fallback).map((t) => {
      const prior = fallback.find((f) => f.id === t.id);
      return {
        id: t.id,
        name: t.name,
        nameFil: t.nameFil,
        distanceM: t.distanceM,
        ascentM: t.ascentM ?? prior?.ascentM,
        descentMinutes: t.descentMinutes ?? prior?.descentMinutes,
        tripLength: t.tripLength ?? fact?.days ?? null,
        difficultyOf9: t.difficultyOf9 ?? fact?.difficultyOf9 ?? null,
      };
    });
    return {
      ...m,
      researchedAt: m.researchedAt ?? before?.researchedAt,
      catalogDestination: m.catalogDestination ?? before?.catalogDestination,
      trails: previews,
    };
  });
}
