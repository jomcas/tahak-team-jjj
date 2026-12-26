import type { Mountain, TrailPreview } from './mountainTypes';
import { toMountain, type MountainRow } from './mountains.ts';
import { withTrailPreviews } from './mountainsCacheStore.ts';

let snapshot: Mountain[] | undefined;
/** First launch in airplane mode. See content/mountains/README.md for provenance and dates. */
export function bundledDirectory() {
  if (snapshot) return snapshot;
  const rows: MountainRow[] = require('../../../../../content/mountains/catalog.json');
  const packs: Record<
    string,
    { mapBytes: number; mapPath: string; trails: TrailPreview[] }
  > = require('../../../assets/trailPreviews.json');
  snapshot = buildBundledDirectory(rows, packs);
  return snapshot;
}
export function buildBundledDirectory(
  rows: MountainRow[],
  packs: Record<string, { mapBytes: number; mapPath: string; trails: TrailPreview[] }>,
): Mountain[] {
  const base = rows.map((row) => {
    const mountain: Mountain = { ...toMountain(row), researchedAt: '2026-12-25' };
    const id = mountain.destinationId;
    if (id && packs[id] && mountain.latitude !== null && mountain.longitude !== null) {
      const { mapBytes, mapPath, trails } = packs[id];
      mountain.trails = trails;
      mountain.catalogDestination = {
        id,
        name: mountain.name,
        region: mountain.region ?? '',
        latitude: mountain.latitude,
        longitude: mountain.longitude,
        elevationM: mountain.elevationM,
        summary: { en: '', fil: '' },
        mapPath,
        mapBytes,
        packVersion: 0,
        isPlaceholder: false,
      };
    }
    return mountain;
  });
  return withTrailPreviews(base, [], []);
}
