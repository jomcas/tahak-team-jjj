// Reads and writes Destination Pack content as the logged-in team member. Uses the anon
// (publishable) key plus the member's session; RLS decides what they may write
// (supabase/migrations/20261010061115_admin_portal_team_writes.sql). Never the service role.

import { createClient, type PostgrestError } from '@supabase/supabase-js';
import { buildPublishPayload, mapPathFor, packSnapshot, type PackSnapshot } from './publish';
import type {
  DestinationRow,
  MountainPhotoRow,
  MountainRow,
  PackContent,
  PassageRow,
  TrailRow,
  WaypointRow,
} from './types';
import type { DestinationValues, MountainValues, PassageValues, TrailValues } from './validate';
import { planWaypointSave } from './waypoints';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configError =
  !url || !anonKey ? 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in apps/admin/.env.local.' : null;

export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true },
});

const MAPS_BUCKET = 'maps';
const PHOTOS_BUCKET = 'mountain-photos';
const now = () => new Date().toISOString();

export function photoPublicUrl(storagePath: string): string {
  const base = (url ?? '').replace(/\/+$/, '');
  const clean = storagePath.replace(/^\/+/, '');
  return `${base}/storage/v1/object/public/${PHOTOS_BUCKET}/${clean}`;
}

/** A write the database refused, with a message a team member can act on. */
export class WriteError extends Error {}

function fail(error: PostgrestError | { message: string; code?: string }): never {
  if ('code' in error && error.code === '42501') {
    throw new WriteError('Not allowed: only team accounts can change Destination Pack content.');
  }
  if ('code' in error && error.code === '23505') {
    throw new WriteError(`That id is already used. ${error.message}`);
  }
  throw new WriteError(error.message);
}

/** RLS hides rows it refuses to update or delete instead of raising, so check something changed. */
function expectRows<T>(data: T[] | null, what: string): T[] {
  if (!data || data.length === 0) {
    throw new WriteError(`Nothing was saved (${what}). Your account may not be a team account.`);
  }
  return data;
}

// Team membership --------------------------------------------------------------------------

export type Membership = 'member' | 'not-member' | 'migration-missing';

export async function checkMembership(): Promise<Membership> {
  const { data, error } = await supabase.rpc('is_team_member');
  if (error) {
    // PGRST202: the function does not exist, so the portal's migration is not applied yet.
    if (error.code === 'PGRST202') return 'migration-missing';
    throw new Error(error.message);
  }
  return data === true ? 'member' : 'not-member';
}

// Reading ----------------------------------------------------------------------------------

export async function listDestinations(): Promise<DestinationRow[]> {
  const { data, error } = await supabase.from('destinations').select('*').order('name');
  if (error) fail(error);
  return data as DestinationRow[];
}

const MOUNTAIN_PAGE_SIZE = 1000;
const MOUNTAIN_MAX_PAGES = 20;

/**
 * Lists every mountain in public.mountains (paginated past PostgREST's 1,000-row cap).
 * Returns null if the mountains migration has not been applied yet on the database.
 */
export async function listMountains(): Promise<MountainRow[] | null> {
  const all: MountainRow[] = [];
  for (let page = 0; page < MOUNTAIN_MAX_PAGES; page++) {
    const from = page * MOUNTAIN_PAGE_SIZE;
    const to = from + MOUNTAIN_PAGE_SIZE - 1;
    const { data, error } = await supabase.from('mountains').select('*').order('name').range(from, to);
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') return null;
      fail(error);
    }
    const rows = (data ?? []) as MountainRow[];
    all.push(...rows);
    if (rows.length < MOUNTAIN_PAGE_SIZE) break;
  }
  return all;
}

export async function saveMountain(values: MountainValues, isNew: boolean): Promise<MountainRow> {
  const row = { ...values, updated_at: now() };
  const { data, error } = isNew
    ? await supabase.from('mountains').insert(row).select()
    : await supabase.from('mountains').update(row).eq('id', values.id).select();
  if (error) fail(error);
  return expectRows(data, 'Mountain')[0] as MountainRow;
}

/** Links a mountain to its newly created Destination Pack and marks its level as 'trail'. */
export async function linkMountainToDestination(mountainId: string, destinationId: string): Promise<void> {
  const { data, error } = await supabase
    .from('mountains')
    .update({ destination_id: destinationId, level: 'trail', updated_at: now() })
    .eq('id', mountainId)
    .select('id');
  if (error) fail(error);
  expectRows(data, 'Mountain');
}

/** Everything in a Destination Pack, read the same way the phone reads it. */
export async function loadPack(destinationId: string): Promise<PackContent> {
  const [destination, trails, passages] = await Promise.all([
    supabase.from('destinations').select('*').eq('id', destinationId).single(),
    supabase.from('trails').select('*').eq('destination_id', destinationId).order('name'),
    supabase
      .from('reference_passages')
      .select('*')
      .eq('destination_id', destinationId)
      .order('topic')
      .order('language'),
  ]);
  if (destination.error) fail(destination.error);
  if (trails.error) fail(trails.error);
  if (passages.error) fail(passages.error);
  const trailIds = (trails.data as TrailRow[]).map((trail) => trail.id);
  const waypoints = trailIds.length
    ? await supabase.from('waypoints').select('*').in('trail_id', trailIds).order('trail_id').order('position')
    : { data: [], error: null };
  if (waypoints.error) fail(waypoints.error);
  return {
    destination: destination.data as DestinationRow,
    trails: trails.data as TrailRow[],
    waypoints: waypoints.data as WaypointRow[],
    passages: passages.data as PassageRow[],
  };
}

export type LastPublish = { packVersion: number; publishedAt: string; publishedBy: string; content: PackSnapshot };

/** The last publish recorded by the Admin Portal, or null if there is none. */
export async function lastPublish(destinationId: string): Promise<LastPublish | null> {
  const { data, error } = await supabase
    .from('pack_publishes')
    .select('*')
    .eq('destination_id', destinationId)
    .order('pack_version', { ascending: false })
    .limit(1);
  if (error) fail(error);
  const row = data?.[0] as
    | { pack_version: number; published_at: string; published_by: string; content: PackSnapshot }
    | undefined;
  return row
    ? { packVersion: row.pack_version, publishedAt: row.published_at, publishedBy: row.published_by, content: row.content }
    : null;
}

// Destinations ------------------------------------------------------------------------------

async function uploadMap(path: string, file: File): Promise<void> {
  const { error } = await supabase.storage.from(MAPS_BUCKET).upload(path, file, {
    contentType: 'application/vnd.pmtiles',
    cacheControl: '300',
    // A publish that failed after its upload left the file behind; replace it.
    upsert: true,
  });
  if (error) throw new WriteError(`Could not upload the map file: ${error.message}`);
}

/** A new Destination needs its map file from the start: map_path and map_bytes are required. */
export async function createDestination(values: DestinationValues, map: File): Promise<DestinationRow> {
  if (map.size <= 0) throw new WriteError('The map file is empty.');
  const mapPath = mapPathFor(values.id, 1);
  await uploadMap(mapPath, map);
  const { data, error } = await supabase
    .from('destinations')
    .insert({ ...values, pack_version: 1, map_path: mapPath, map_bytes: map.size, is_placeholder: false, updated_at: now() })
    .select();
  if (error) fail(error);
  return expectRows(data, 'Destination')[0] as DestinationRow;
}

export async function updateDestination(values: DestinationValues): Promise<void> {
  const { id, ...rest } = values;
  const { data, error } = await supabase.from('destinations').update({ ...rest, updated_at: now() }).eq('id', id).select('id');
  if (error) fail(error);
  expectRows(data, 'Destination');
}

// Trails ------------------------------------------------------------------------------------

export async function saveTrail(values: TrailValues, isNew: boolean): Promise<void> {
  const row = { ...values, updated_at: now() };
  const { data, error } = isNew
    ? await supabase.from('trails').insert(row).select('id')
    : await supabase.from('trails').update(row).eq('id', values.id).select('id');
  if (error) fail(error);
  expectRows(data, 'Trail');
}

/** Deletes a Trail and, through the foreign key, its Waypoints. */
export async function deleteTrail(id: string): Promise<void> {
  const { data, error } = await supabase.from('trails').delete().eq('id', id).select('id');
  if (error) fail(error);
  expectRows(data, 'Trail');
}

// Waypoints ---------------------------------------------------------------------------------

/** Saves a Trail's whole Waypoint list in order: deletes removed ones, then two-step positions. */
export async function saveWaypoints(
  trailId: string,
  savedIds: readonly string[],
  list: readonly Omit<WaypointRow, 'updated_at' | 'position' | 'trail_id'>[],
): Promise<void> {
  const plan = planWaypointSave(trailId, savedIds, list);
  if (plan.deleteIds.length > 0) {
    const { error } = await supabase.from('waypoints').delete().in('id', plan.deleteIds);
    if (error) fail(error);
  }
  if (plan.staged.length === 0) return;
  const stamp = now();
  for (const rows of [plan.staged, plan.final]) {
    const { data, error } = await supabase
      .from('waypoints')
      .upsert(rows.map((row) => ({ ...row, updated_at: stamp })), { onConflict: 'id' })
      .select('id');
    if (error) fail(error);
    expectRows(data, 'Waypoints');
  }
}

// Reference passages ------------------------------------------------------------------------

export async function savePassage(values: PassageValues, isNew: boolean): Promise<void> {
  const row = { ...values, updated_at: now() };
  const { data, error } = isNew
    ? await supabase.from('reference_passages').insert(row).select('id')
    : await supabase.from('reference_passages').update(row).eq('id', values.id).select('id');
  if (error) fail(error);
  expectRows(data, 'reference passage');
}

export async function deletePassage(id: string): Promise<void> {
  const { data, error } = await supabase.from('reference_passages').delete().eq('id', id).select('id');
  if (error) fail(error);
  expectRows(data, 'reference passage');
}

// Publishing --------------------------------------------------------------------------------

/**
 * Publishes the Destination Pack: optionally uploads a new map file, bumps pack_version so
 * phones download the pack again, then records what was published.
 */
export async function publishPack(content: PackContent, map: File | null): Promise<DestinationRow> {
  const { destination } = content;
  const upload = map ? { path: mapPathFor(destination.id, destination.pack_version + 1), bytes: map.size } : null;
  const payload = buildPublishPayload(destination, upload, new Date());
  if (map && upload) await uploadMap(upload.path, map);

  const { data, error } = await supabase
    .from('destinations')
    .update(payload.update)
    .eq('id', destination.id)
    .eq('pack_version', payload.expectedVersion)
    .select();
  if (error) fail(error);
  if (!data || data.length === 0) {
    throw new WriteError('Not published: someone else published this Destination first, or your account cannot write. Reload and try again.');
  }
  const published = data[0] as DestinationRow;

  const record = await supabase.from('pack_publishes').insert({
    destination_id: destination.id,
    pack_version: published.pack_version,
    content: packSnapshot({ ...content, destination: published }),
  });
  if (record.error) {
    throw new WriteError(
      `Published version ${published.pack_version}, but could not record it for "what changed": ${record.error.message}`,
    );
  }
  return published;
}

// Mountain Photo Gallery --------------------------------------------------------------------

export async function listMountainPhotos(mountainId: string): Promise<MountainPhotoRow[] | null> {
  const { data, error } = await supabase
    .from('mountain_photos')
    .select('*')
    .eq('mountain_id', mountainId)
    .order('is_cover', { ascending: false })
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') return null;
    fail(error);
  }
  return (data ?? []) as MountainPhotoRow[];
}

export async function listMountainPhotoCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (let page = 0; page < 20; page++) {
    const from = page * 1000;
    const to = from + 999;
    const { data, error } = await supabase
      .from('mountain_photos')
      .select('mountain_id')
      .range(from, to);
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') return counts;
      fail(error);
    }
    const rows = (data ?? []) as { mountain_id: string }[];
    for (const row of rows) counts[row.mountain_id] = (counts[row.mountain_id] ?? 0) + 1;
    if (rows.length < 1000) break;
  }
  return counts;
}

export async function findMountainForDestination(
  destinationId: string,
): Promise<{ id: string; name: string } | null> {
  const { data, error } = await supabase
    .from('mountains')
    .select('id, name')
    .eq('destination_id', destinationId)
    .limit(1);
  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') return null;
    fail(error);
  }
  const row = (data?.[0] as { id: string; name: string } | undefined) ?? null;
  return row;
}

export type MountainPhotoUploadInput = {
  caption: string;
  credit: string;
  license: string;
  sourceUrl: string;
  isCover: boolean;
  position: number;
  width: number | null;
  height: number | null;
};

const PHOTO_EXT_BY_MIME: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

export async function uploadMountainPhoto(
  mountainId: string,
  file: File,
  input: MountainPhotoUploadInput,
): Promise<MountainPhotoRow> {
  if (file.size <= 0) throw new WriteError('The image file is empty.');
  const ext = PHOTO_EXT_BY_MIME[file.type];
  if (!ext) throw new WriteError('Use a WebP, JPEG, or PNG image.');
  if (!input.credit.trim()) throw new WriteError('Photographer credit is required.');
  if (!input.license.trim()) throw new WriteError('License is required.');

  const key =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const storagePath = `${mountainId}/${key}.${ext}`;

  const { error: uploadError } = await supabase.storage.from(PHOTOS_BUCKET).upload(storagePath, file, {
    contentType: file.type,
    cacheControl: '86400',
    upsert: false,
  });
  if (uploadError) throw new WriteError(`Could not upload photo: ${uploadError.message}`);

  if (input.isCover) {
    const { error: unsetError } = await supabase
      .from('mountain_photos')
      .update({ is_cover: false, updated_at: now() })
      .eq('mountain_id', mountainId)
      .eq('is_cover', true);
    if (unsetError) fail(unsetError);
  }

  const stamp = now();
  const { data, error } = await supabase
    .from('mountain_photos')
    .insert({
      mountain_id: mountainId,
      storage_path: storagePath,
      caption: input.caption.trim() || null,
      credit: input.credit.trim(),
      license: input.license.trim(),
      source_url: input.sourceUrl.trim() || null,
      position: Math.max(0, input.position),
      is_cover: input.isCover,
      width: input.width,
      height: input.height,
      bytes: file.size,
      created_at: stamp,
      updated_at: stamp,
    })
    .select();
  if (error) {
    await supabase.storage.from(PHOTOS_BUCKET).remove([storagePath]).catch(() => undefined);
    fail(error);
  }
  return expectRows(data, 'Mountain photo')[0] as MountainPhotoRow;
}

export async function updateMountainPhoto(
  id: string,
  patch: { caption?: string | null; credit?: string; license?: string; source_url?: string | null; position?: number },
): Promise<MountainPhotoRow> {
  const { data, error } = await supabase
    .from('mountain_photos')
    .update({ ...patch, updated_at: now() })
    .eq('id', id)
    .select();
  if (error) fail(error);
  return expectRows(data, 'Mountain photo')[0] as MountainPhotoRow;
}

export async function setCoverMountainPhoto(mountainId: string, photoId: string): Promise<void> {
  const stamp = now();
  const clear = await supabase
    .from('mountain_photos')
    .update({ is_cover: false, updated_at: stamp })
    .eq('mountain_id', mountainId)
    .eq('is_cover', true)
    .neq('id', photoId);
  if (clear.error) fail(clear.error);
  const { data, error } = await supabase
    .from('mountain_photos')
    .update({ is_cover: true, updated_at: stamp })
    .eq('id', photoId)
    .select('id');
  if (error) fail(error);
  expectRows(data, 'Cover photo');
}

export async function reorderMountainPhotos(orderedIds: readonly string[]): Promise<void> {
  const stamp = now();
  for (let i = 0; i < orderedIds.length; i++) {
    const { data, error } = await supabase
      .from('mountain_photos')
      .update({ position: i, updated_at: stamp })
      .eq('id', orderedIds[i])
      .select('id');
    if (error) fail(error);
    expectRows(data, 'Photo order');
  }
}

export async function deleteMountainPhoto(photo: MountainPhotoRow): Promise<void> {
  const { data, error } = await supabase.from('mountain_photos').delete().eq('id', photo.id).select('id');
  if (error) fail(error);
  expectRows(data, 'Mountain photo');
  await supabase.storage.from(PHOTOS_BUCKET).remove([photo.storage_path]).catch(() => undefined);
}
