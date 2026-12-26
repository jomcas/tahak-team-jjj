// Destination Pack store (issue #4): the public interface. Other modules import from here
// only, never from the files beside it (ADR 0001).
//
//   listCatalog()           Destinations in Supabase. Online only; throws when offline.
//   listDownloaded()        Destinations whose pack is on the phone. Works offline.
//   getPack(id)             A downloaded pack, or null. Works offline (ADR 0002):
//                             destination  name, region, summary in en and fil, position
//                             trails       each with a GeoJSON LineString ([lon, lat] pairs)
//                             waypoints    jump_off | campsite | water | summit, in order
//                             passages     reference info in en and fil, for the Assistant
//                             mapFileUri   file:// URI of the local PMTiles map, for MapLibre
//   downloadPack(dest)      Downloads or updates a pack, with progress in getDownloadState.
//   getDownloadState(id)    idle | downloading (bytes done / total, fraction) | error.
//   subscribe(listener)     Told when a download moves on or a pack is added.
//
// Use with useSyncExternalStore(subscribe, () => getDownloadState(id)) in a screen.

import { bundledDirectory } from './bundledDirectory';
import type { FeatureModule } from '../types';
import { createCatalog } from './catalog';
import { createExpoPackFiles } from './expoFiles';
import { destinationToMountain, fetchAllMountains } from './mountains';
import { createMountainsCacheStore, withTrailPreviews } from './mountainsCacheStore';
import { createPackStore, progressPercent, type PackStore } from './store';

export type {
  Destination,
  DestinationPack,
  DownloadProgress,
  DownloadState,
  LineString,
  ReferencePassage,
  Trail,
  Waypoint,
  WaypointType,
} from './types';
export type {
  IslandGroup,
  Mountain,
  TrailPreview,
  MountainLevel,
  MountainStatus,
  PublishedHikeFact,
} from './mountainTypes';
export type { PackStore };
export type { WaterBadgeStrings, WaterCautionStrings, WaterWaypointBadges } from './display';
export { extractWaterLocationHint, localizedPlaceName, waterWaypointBadges, waterWaypointCaution } from './display';
export { destinationToMountain, progressPercent };

const packFiles = createExpoPackFiles('destination-packs');
const catalogConfig = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
};

const catalog = createCatalog(catalogConfig);
const store = createPackStore({
  files: packFiles,
  catalog,
});

const mountainsCache = createMountainsCacheStore(packFiles);

export const listCatalog: PackStore['listCatalog'] = store.listCatalog;
export const listDownloaded: PackStore['listDownloaded'] = store.listDownloaded;
export const getPack: PackStore['getPack'] = store.getPack;
export const removePack = store.removePack;
export const downloadPack: PackStore['downloadPack'] = store.downloadPack;
export const getDownloadState: PackStore['getDownloadState'] = store.getDownloadState;
export const subscribe: PackStore['subscribe'] = store.subscribe;
export const listMountains = async () => {
  const [mountains, trails, previous] = await Promise.all([
    fetchAllMountains(catalogConfig),
    catalog.listTrailPreviews().catch(() => []),
    readCachedMountains(),
  ]);
  return withTrailPreviews(mountains, trails, previous);
};
export async function readCachedMountains() {
  const cached = await mountainsCache.read().catch(() => null);
  const bundled = bundledDirectory();
  return cached?.length ? withTrailPreviews(cached, [], bundled) : bundled;
}
export const writeCachedMountains = (mountains: Parameters<typeof mountainsCache.write>[0]) =>
  mountainsCache.write(mountains);

// No screen of its own: Explore shows the packs, the Hike map and the Assistant read them.
export default {
  id: 'destination-pack',
  hikeModes: ['solo', 'group'],
  offlineNeeds: [],
} satisfies FeatureModule;
