// Tells "no internet connection" apart from "Tahak's server isn't reachable" when loading
// the Explore catalog. Pure TypeScript with no React Native imports so Node tests can run it.

import type { Mountain } from '../destination-pack/mountainTypes.ts';
import type { Destination } from '../destination-pack/types.ts';
import { buildMountainEntries, type MountainEntry } from './mountainQuery.ts';
import { destinationRows, type DestinationRow } from './rows.ts';

export type CatalogStatus = 'online' | 'offline' | 'server_error';

export type CatalogListing = {
  rows: DestinationRow[];
  status: CatalogStatus;
};

const CONNECTIVITY_PROBE_URL = 'https://connectivitycheck.gstatic.com/generate_204';

/**
 * Errors that prove the problem is the server or its configuration rather than the phone
 * being offline (an HTTP response came back, the body was invalid JSON, or Supabase isn't
 * configured).
 */
export function isServerOnlyError(error: unknown): boolean {
  if (error instanceof SyntaxError) return true;
  if (!(error instanceof Error)) return false;
  return /^Supabase answered \d+\./.test(error.message) || error.message === 'Supabase is not configured.';
}

/**
 * Lightweight connectivity check used only after the catalog request fails with a transport
 * error. Sends no user data; any HTTP response means the phone has internet access and only
 * the catalog server is unreachable.
 */
export async function probeInternet(doFetch: typeof fetch = fetch, timeoutMs = 4000): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await doFetch(CONNECTIVITY_PROBE_URL, { method: 'GET', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export type LoadListingDeps = {
  listCatalog: () => Promise<Destination[]>;
  listDownloaded: () => Promise<Destination[]>;
  isOnline?: () => Promise<boolean>;
};

/**
 * Loads Destinations from Supabase alongside the ones already on the phone. Always returns
 * the on-phone Destinations even when the catalog fails (ADR 0002), and distinguishes no
 * internet connection ('offline') from an unreachable catalog server ('server_error').
 */
export async function loadCatalogListing(deps: LoadListingDeps): Promise<CatalogListing> {
  const [catalog, downloaded] = await Promise.allSettled([deps.listCatalog(), deps.listDownloaded()]);
  const onPhone = downloaded.status === 'fulfilled' ? downloaded.value : [];
  if (catalog.status === 'fulfilled') {
    return { rows: destinationRows(catalog.value, onPhone), status: 'online' };
  }

  const rows = destinationRows(null, onPhone);
  if (isServerOnlyError(catalog.reason)) {
    return { rows, status: 'server_error' };
  }

  const online = await (deps.isOnline ? deps.isOnline() : probeInternet());
  return { rows, status: online ? 'server_error' : 'offline' };
}

export type ExploreDirectory = {
  entries: MountainEntry[];
  status: CatalogStatus;
};

export type LoadExploreDirectoryDeps = {
  listCatalog: () => Promise<Destination[]>;
  listDownloaded: () => Promise<Destination[]>;
  listMountains: () => Promise<Mountain[]>;
  readCachedMountains: () => Promise<Mountain[] | null>;
  writeCachedMountains: (mountains: Mountain[]) => Promise<void>;
  isOnline?: () => Promise<boolean>;
};

/**
 * Loads the Explore directory: downloaded packs + online Destinations + paginated
 * `public.mountains` (cached locally for offline search). Preserves Task 1's distinction
 * between 'offline' and 'server_error', and never drops downloaded packs or cached search
 * data on a failed refresh.
 */
export async function loadExploreDirectory(deps: LoadExploreDirectoryDeps): Promise<ExploreDirectory> {
  const [catalog, downloaded, mountainsOnline, mountainsCached] = await Promise.allSettled([
    deps.listCatalog(),
    deps.listDownloaded(),
    deps.listMountains(),
    deps.readCachedMountains(),
  ]);

  const onPhone = downloaded.status === 'fulfilled' ? downloaded.value : [];
  const cached = mountainsCached.status === 'fulfilled' ? (mountainsCached.value ?? []) : [];

  let mountains: Mountain[] = cached;
  if (mountainsOnline.status === 'fulfilled' && mountainsOnline.value.length > 0) {
    const destinations = new Map((catalog.status === 'fulfilled' ? catalog.value : []).map((d) => [d.id, d]));
    mountains = mountainsOnline.value.map((m) =>
      m.destinationId && destinations.has(m.destinationId)
        ? { ...m, catalogDestination: destinations.get(m.destinationId) }
        : m,
    );
    // Best-effort cache write; a full disk must not block showing fresh results.
    deps.writeCachedMountains(mountains).catch(() => undefined);
  }

  if (catalog.status === 'fulfilled') {
    const entries = buildMountainEntries(mountains, catalog.value, onPhone);
    return { entries, status: 'online' };
  }

  const entries = buildMountainEntries(mountains, [], onPhone);
  if (isServerOnlyError(catalog.reason)) {
    return { entries, status: 'server_error' };
  }

  const online = await (deps.isOnline ? deps.isOnline() : probeInternet());
  return { entries, status: online ? 'server_error' : 'offline' };
}
