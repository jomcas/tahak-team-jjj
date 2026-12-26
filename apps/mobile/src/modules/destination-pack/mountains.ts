// Paginated reader for Supabase public.mountains (2,882 rows; PostgREST caps at 1,000 per
// request) plus a converter from Destination for downloaded packs and pre-publish fallback.
// Pure TypeScript with no React Native runtime imports so plain Node tests can run it.

import type { CatalogConfig } from './catalog.ts';
import type { IslandGroup, Mountain, MountainLevel, MountainStatus, PublishedHikeFact } from './mountainTypes.ts';
import type { Destination } from './types.ts';

type RawPublished = {
  title?: unknown;
  url?: unknown;
  date?: unknown;
  hours_to_summit?: unknown;
  days?: unknown;
  difficulty_of_9?: unknown;
  jump_off_text?: unknown;
};

export type MountainRow = {
  id: string;
  name: string;
  alt_names?: unknown;
  latitude?: number | null;
  longitude?: number | null;
  elevation_m?: number | null;
  municipality?: string | null;
  province?: string | null;
  region?: string | null;
  island_group?: string | null;
  level: MountainLevel;
  destination_id?: string | null;
  status?: MountainStatus | null;
  status_note?: string | null;
  status_source?: string | null;
  status_as_of?: string | null;
  published?: unknown;
  sources?: unknown;
};

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function asIslandGroup(value: string | null | undefined): IslandGroup | null {
  if (value === 'Luzon' || value === 'Visayas' || value === 'Mindanao') return value;
  return null;
}

function asStatus(value: MountainStatus | null | undefined): MountainStatus {
  if (value === 'closed' || value === 'unclear') return value;
  return 'not_confirmed';
}

function toPublishedFact(raw: RawPublished): PublishedHikeFact | null {
  if (typeof raw.title !== 'string' || typeof raw.url !== 'string') return null;
  const diff = typeof raw.difficulty_of_9 === 'number' && Number.isFinite(raw.difficulty_of_9) ? raw.difficulty_of_9 : null;
  return {
    title: raw.title,
    url: raw.url,
    date: typeof raw.date === 'string' && raw.date.trim() ? raw.date.trim() : null,
    hoursToSummit:
      typeof raw.hours_to_summit === 'string' && raw.hours_to_summit.trim() ? raw.hours_to_summit.trim() : null,
    days: typeof raw.days === 'string' && raw.days.trim() ? raw.days.trim() : null,
    difficultyOf9: diff,
    jumpOffText: typeof raw.jump_off_text === 'string' && raw.jump_off_text.trim() ? raw.jump_off_text.trim() : null,
  };
}

export function toMountain(row: MountainRow): Mountain {
  const rawPublished = Array.isArray(row.published) ? (row.published as RawPublished[]) : [];
  const published = rawPublished.map(toPublishedFact).filter((f): f is PublishedHikeFact => f !== null);
  return {
    id: row.id,
    name: row.name,
    altNames: asStringArray(row.alt_names),
    latitude: typeof row.latitude === 'number' ? row.latitude : null,
    longitude: typeof row.longitude === 'number' ? row.longitude : null,
    elevationM: typeof row.elevation_m === 'number' ? row.elevation_m : null,
    municipality: row.municipality?.trim() || null,
    province: row.province?.trim() || null,
    region: row.region?.trim() || null,
    islandGroup: asIslandGroup(row.island_group),
    level: row.level,
    destinationId: row.destination_id?.trim() || null,
    status: asStatus(row.status),
    statusNote: row.status_note?.trim() || null,
    statusSource: row.status_source?.trim() || null,
    statusAsOf: row.status_as_of?.trim() || null,
    published,
    sources: asStringArray(row.sources),
  };
}

/** Synthesizes a Mountain record from a Destination (used for downloaded packs and pre-publish fallback). */
export function destinationToMountain(destination: Destination): Mountain {
  const parts = destination.region
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const province = parts.length >= 2 ? parts[parts.length - 1] : destination.region;
  const municipality = parts.length >= 2 ? parts.slice(0, -1).join(', ') : null;
  return {
    id: destination.id,
    name: destination.name,
    altNames: [],
    latitude: destination.latitude,
    longitude: destination.longitude,
    elevationM: destination.elevationM,
    municipality,
    province,
    region: destination.region,
    islandGroup: null,
    level: 'trail',
    destinationId: destination.id,
    status: 'not_confirmed',
    statusNote: null,
    statusSource: null,
    statusAsOf: null,
    published: [],
    sources: [],
  };
}

const MAX_PAGES = 20;

/**
 * Fetches every row from Supabase `public.mountains` in pages of `pageSize` (default 1,000,
 * matching PostgREST's default row cap). Returns an empty array if the table does not exist
 * yet (HTTP 404), so pre-publish environments can cleanly fall back to `destinations`.
 */
export async function fetchAllMountains(config: CatalogConfig, pageSize = 1000): Promise<Mountain[]> {
  const doFetch = config.fetch ?? fetch;
  const timeoutMs = config.timeoutMs ?? 15000;
  const base = config.url.replace(/\/+$/, '');
  if (!base || !config.anonKey) throw new Error('Supabase is not configured.');

  const all: Mountain[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const offset = page * pageSize;
    const end = offset + pageSize - 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await doFetch(
        `${base}/rest/v1/mountains?select=*&order=name.asc&limit=${pageSize}&offset=${offset}`,
        {
          headers: {
            apikey: config.anonKey,
            ...(config.anonKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${config.anonKey}` }),
            Accept: 'application/json',
            Range: `${offset}-${end}`,
          },
          signal: controller.signal,
        },
      );
      if (response.status === 404) {
        // Table not yet migrated on this server; caller falls back to destinations.
        return [];
      }
      const body = await response.text();
      if (!response.ok) throw new Error(`Supabase answered ${response.status}.`);
      const rows = JSON.parse(body) as MountainRow[];
      for (const row of rows) {
        all.push(toMountain(row));
      }
      if (rows.length < pageSize) break;
    } finally {
      clearTimeout(timer);
    }
  }
  return all;
}
