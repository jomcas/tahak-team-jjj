// Pure search, filter, and sorting engine for Explore's Philippine mountains directory.
// Zero React Native runtime imports so Node tests can run directly against it.

import { destinationToMountain } from '../destination-pack/mountains.ts';
import type { IslandGroup, Mountain, MountainLevel, PublishedHikeFact } from '../destination-pack/mountainTypes.ts';
import type { Destination } from '../destination-pack/types.ts';

export type AvailabilityFilter = 'all' | 'offline_only' | 'trail_only' | 'facts_only';
export type DaysFilter = 'any' | 'day' | 'overnight' | 'multi';
export type DifficultyFilter = 'any' | 'easy' | 'moderate' | 'hard';

export type ExploreFilters = {
  first?: boolean;
  availability: AvailabilityFilter;
  islandGroup: IslandGroup | null;
  region: string | null;
  days: DaysFilter;
  difficulty: DifficultyFilter;
};

export const DEFAULT_EXPLORE_FILTERS: ExploreFilters = {
  availability: 'all',
  islandGroup: null,
  region: null,
  days: 'any',
  difficulty: 'any',
};

export type MountainEntry = {
  mountain: Mountain;
  /** Downloadable Destination metadata when available (catalog or on-phone pack). */
  destination: Destination | null;
  /** True when the Destination Pack is already stored on the phone. */
  downloaded: boolean;
  /** Normalized trip-length bucket derived from published facts, when known. */
  tripDays: 'day' | 'overnight' | 'multi' | null;
  /** Primary Pinoy Mountaineer difficulty out of 9, when known. */
  difficultyOf9: number | null;
  /** Pre-normalized search haystack (lowercase, diacritic-stripped). */
  searchText: string;
  /** Pre-normalized mountain name for O(1) prefix ranking during search sorting. */
  normalizedName: string;
};

const LEVEL_RANK: Record<MountainLevel, number> = {
  trail: 0,
  facts: 1,
  listed: 2,
};

export function normalizeQuery(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(?:mount|mt)\b\.?/g, 'mt')
    .trim()
    .replace(/\s+/g, ' ');
}

export function parseDaysBucket<T extends Pick<PublishedHikeFact, 'days'>>(
  published: readonly T[],
): 'day' | 'overnight' | 'multi' | null {
  for (const fact of published) {
    if (!fact.days) continue;
    const raw = fact.days.trim().toLowerCase();
    const nums = raw.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    if (nums.length > 0) {
      const max = Math.max(...nums);
      const min = Math.min(...nums);
      if (max <= 1) return 'day';
      if (max <= 2 && min <= 2) return 'overnight';
      return 'multi';
    }
    if (/day/i.test(raw)) return 'day';
    if (/overnight/i.test(raw)) return 'overnight';
  }
  return null;
}

export function primaryDifficulty(published: readonly PublishedHikeFact[]): number | null {
  for (const fact of published) {
    if (typeof fact.difficultyOf9 === 'number' && Number.isFinite(fact.difficultyOf9)) {
      return fact.difficultyOf9;
    }
  }
  return null;
}

function buildSearchText(mountain: Mountain, destination: Destination | null): string {
  return normalizeQuery(
    [
      mountain.name,
      ...(mountain.trails ?? []).flatMap((t) => [t.name, t.nameFil ?? '']),
      ...mountain.altNames,
      mountain.municipality ?? '',
      mountain.province ?? '',
      mountain.region ?? '',
      mountain.islandGroup ?? '',
      destination?.region ?? '',
    ].join(' '),
  );
}

/**
 * Merges the mountains directory with downloadable `destinations` and locally `downloaded`
 * packs. Falls back gracefully to `destinations` + `downloaded` when `mountains` is empty
 * (e.g. before `public.mountains` is published).
 */
export function buildMountainEntries(
  mountains: readonly Mountain[],
  destinations: readonly Destination[],
  downloaded: readonly Destination[],
): MountainEntry[] {
  const downloadedById = new Map(downloaded.map((d) => [d.id, d]));
  const destinationById = new Map<string, Destination>();
  for (const d of downloaded) destinationById.set(d.id, d);
  for (const d of destinations) destinationById.set(d.id, d);

  const entries: MountainEntry[] = [];
  const seenDestinationIds = new Set<string>();

  for (const mountain of mountains) {
    const destId = mountain.destinationId;
    const destination = destId ? (destinationById.get(destId) ?? mountain.catalogDestination ?? null) : null;
    const isDownloaded = Boolean(destId && downloadedById.has(destId));
    if (destId) seenDestinationIds.add(destId);
    entries.push({
      mountain,
      destination,
      downloaded: isDownloaded,
      tripDays: parseDaysBucket(mountain.published),
      difficultyOf9: primaryDifficulty(mountain.published),
      searchText: buildSearchText(mountain, destination),
      normalizedName: normalizeQuery(mountain.name),
    });
  }

  // Ensure every downloaded or catalog Destination is always reachable even if
  // public.mountains is empty (pre-publish) or misses a newly saved pack.
  for (const dest of destinationById.values()) {
    if (seenDestinationIds.has(dest.id)) continue;
    const mountain = destinationToMountain(dest);
    entries.push({
      mountain,
      destination: dest,
      downloaded: downloadedById.has(dest.id),
      tripDays: null,
      difficultyOf9: null,
      searchText: buildSearchText(mountain, dest),
      normalizedName: normalizeQuery(mountain.name),
    });
  }

  return entries;
}

function matchesDifficulty(diff: number | null, filter: DifficultyFilter): boolean {
  if (filter === 'any') return true;
  if (diff === null) return false;
  if (filter === 'easy') return diff <= 3;
  if (filter === 'moderate') return diff >= 4 && diff <= 5;
  return diff >= 6;
}

function matchesFilters(entry: MountainEntry, filters: ExploreFilters): boolean {
  if (filters.availability === 'offline_only' && !entry.downloaded) return false;
  if (filters.availability === 'trail_only' && entry.mountain.level !== 'trail') return false;
  if (filters.availability === 'facts_only' && entry.mountain.level !== 'facts') return false;
  if (filters.islandGroup && entry.mountain.islandGroup !== filters.islandGroup) return false;
  if (filters.region && entry.mountain.region !== filters.region) return false;
  const { mountain } = entry;
  if (filters.first && (mountain.level !== 'trail' || mountain.status === 'closed')) return false;
  if (filters.days === 'any' && filters.difficulty === 'any' && !filters.first) return true;
  const matches = (days: string | null, diff: number | null) =>
    (filters.days === 'any' || parseDaysBucket([{ days }]) === filters.days) &&
    matchesDifficulty(diff, filters.difficulty) &&
    (!filters.first || matchesDifficulty(diff, 'easy'));
  // A published itinerary is one observation. Never combine one route's days with another's grade.
  const trails = mountain.trails ?? [];
  if (trails.some((t) => t.tripLength || t.difficultyOf9 != null)) {
    return trails.some((t) => matches(t.tripLength ?? null, t.difficultyOf9 ?? null));
  }
  return mountain.published.some((f) => matches(f.days, f.difficultyOf9));
}

/**
 * Filters and sorts Explore entries.
 * - Default browse (empty query): hides `listed` (name-only) peaks so hikers browse the
 *   actionable Trail + Facts mountains unless includeListed is set, with downloaded packs first.
 * - Active search (non-empty query): searches all 2,882 mountains including `listed` peaks
 *   and `altNames`, ranking name prefix matches ahead of substring matches.
 */
export function filterMountainEntries(
  entries: readonly MountainEntry[],
  query: string,
  filters: ExploreFilters,
  includeListed = false,
): MountainEntry[] {
  const q = normalizeQuery(query);
  const terms = q ? q.split(' ') : [];

  const matched = entries.filter((entry) => {
    if (!includeListed && !q && entry.mountain.level === 'listed') return false;
    if (!matchesFilters(entry, filters)) return false;
    if (terms.length > 0 && !terms.every((t) => entry.searchText.includes(t))) return false;
    return true;
  });

  return matched.sort((a, b) => {
    // Downloaded packs always come first so offline hikers find them immediately.
    if (a.downloaded !== b.downloaded) return a.downloaded ? -1 : 1;

    // When searching, prioritize direct name prefix matches using pre-normalized names.
    if (q) {
      const aPrefix = a.normalizedName.startsWith(q) ? 0 : 1;
      const bPrefix = b.normalizedName.startsWith(q) ? 0 : 1;
      if (aPrefix !== bPrefix) return aPrefix - bPrefix;
    }

    const levelDiff = LEVEL_RANK[a.mountain.level] - LEVEL_RANK[b.mountain.level];
    if (levelDiff !== 0) return levelDiff;

    return a.mountain.name.localeCompare(b.mountain.name);
  });
}

export function splitExploreSections(entries: readonly MountainEntry[]): {
  saved: MountainEntry[];
  rest: MountainEntry[];
} {
  const saved: MountainEntry[] = [];
  const rest: MountainEntry[] = [];
  for (const entry of entries) {
    if (entry.downloaded) saved.push(entry);
    else rest.push(entry);
  }
  return { saved, rest };
}

export function availableRegions(entries: readonly MountainEntry[], islandGroup: IslandGroup | null): string[] {
  const regions = new Set<string>();
  for (const entry of entries) {
    if (islandGroup && entry.mountain.islandGroup !== islandGroup) continue;
    if (entry.mountain.region) regions.add(entry.mountain.region);
  }
  return Array.from(regions).sort((a, b) => a.localeCompare(b));
}

export function activeFilterCount(filters: ExploreFilters): number {
  let count = filters.first ? 1 : 0;
  if (filters.availability !== 'all') count++;
  if (filters.islandGroup !== null) count++;
  if (filters.region !== null) count++;
  if (filters.days !== 'any') count++;
  if (filters.difficulty !== 'any') count++;
  return count;
}

/**
 * Human-readable place subtitle for a Mountain (e.g. "Nasugbu, Batangas" or "Jaro, Leyte").
 * A Destination Pack's place wins: it is where the hike is, and matches the pack's description.
 * The directory's town is only where the map point falls, which can be across a town border.
 */
export function mountainPlaceLabel(mountain: Mountain, destination: Destination | null): string {
  if (destination?.region) return destination.region;
  if (mountain.municipality && mountain.province) {
    return `${mountain.municipality}, ${mountain.province}`;
  }
  if (mountain.province) return mountain.province;
  return mountain.region ?? '';
}

export function ledgerSections(entries: readonly MountainEntry[], showFacts: boolean) {
  const groups = new Map<string, MountainEntry[]>();
  const facts: MountainEntry[] = [],
    listed: MountainEntry[] = [];
  for (const entry of entries) {
    const m = entry.mountain;
    if (m.level === 'listed') listed.push(entry);
    else if (m.level === 'facts') facts.push(entry);
    else {
      const key = m.region ?? '';
      const group = groups.get(key) ?? [];
      group.push(entry);
      groups.set(key, group);
    }
  }
  const sections = [...groups].map(([key, items]) => ({ key, items })).sort((a, b) => a.key.localeCompare(b.key));
  if (showFacts && facts.length) sections.push({ key: 'facts', items: facts });
  if (listed.length) sections.push({ key: 'listed', items: listed });
  return { sections, factsCount: facts.length };
}

export function galleryColumns(width: number, fontScale = 1): 1 | 2 | 3 | 4 {
  if (width < 360 || fontScale >= 1.3) return 1;
  if (width < 600) return 2;
  if (width < 840) return 3;
  return 4;
}

export function pickSpotlightEntry(
  entries: readonly MountainEntry[],
  preferredDestinationIds: readonly string[],
): MountainEntry | null {
  const candidates = entries.filter((e) => {
    const m = e.mountain;
    if (m.level !== 'trail' || m.status === 'closed' || !m.destinationId) return false;
    const trails = m.trails ?? [];
    if (trails.some((t) => t.difficultyOf9 != null)) {
      return trails.some((t) => t.difficultyOf9 != null && t.difficultyOf9 <= 3);
    }
    return e.difficultyOf9 != null && e.difficultyOf9 <= 3;
  });
  for (const destId of preferredDestinationIds) {
    const hit = candidates.find((e) => e.mountain.destinationId === destId);
    if (hit) return hit;
  }
  return candidates[0] ?? null;
}

export function gallerySections(
  entries: readonly MountainEntry[],
  excludeIds: ReadonlySet<string>,
) {
  const groups = new Map<string, MountainEntry[]>();
  const facts: MountainEntry[] = [];
  const listed: MountainEntry[] = [];
  for (const entry of entries) {
    const m = entry.mountain;
    if (m.level === 'listed') {
      listed.push(entry);
    } else if (m.level === 'facts') {
      facts.push(entry);
    } else if (!excludeIds.has(m.id)) {
      const key = m.region ?? '';
      const group = groups.get(key) ?? [];
      group.push(entry);
      groups.set(key, group);
    }
  }
  const regions = [...groups]
    .map(([key, items]) => ({ key, items }))
    .sort((a, b) => b.items.length - a.items.length || a.key.localeCompare(b.key));
  return { regions, facts, listed };
}

// docs/research/turn-back-pace.md specifies a same-Trail fallback for older packs.
export function descentEstimate(trail: { distanceM: number; descentMinutes?: number | null }) {
  if (trail.descentMinutes && trail.descentMinutes > 0) return trail.descentMinutes;
  return trail.distanceM > 0 ? Math.ceil((trail.distanceM * 60) / 1400) : null;
}
