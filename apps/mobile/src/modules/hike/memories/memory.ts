// Memories: photos and short videos a hiker takes during a Hike, pinned to the spot on the
// Trail where they were taken, and the saved Hikes (with their recording and Memories) that
// can be replayed later. Pure (no React Native runtime imports), tested under plain Node.

import { isHikeEnding, type HikeEnding } from '../trail/ending.ts';
import { distanceM as metresBetween, type LatLon } from '../trail/geometry.ts';
import type { HikeRecording, TrackPoint } from '../trail/recording.ts';

/** Longest video a Memory can hold, in seconds. */
export const MAX_VIDEO_S = 15;
/** How long a photo Memory stays on screen during a replay, in milliseconds. */
export const PHOTO_HOLD_MS = 3000;
/** Most saved Hikes kept; the oldest drop off (their media with them). */
export const MAX_SAVED_HIKES = 50;
/** Longest caption, in characters as people count them (code points, so an emoji is one). */
export const MAX_CAPTION_CHARS = 80;
/** A captioned photo holds a little longer in a replay, up to this long. */
export const MAX_PHOTO_HOLD_MS = 6000;
/** How close a Waypoint must be for a Memory to be named after it. */
export const PLACE_RADIUS_M = 150;

export type MemoryKind = 'photo' | 'video';
export type CaptionPosition = 'top' | 'bottom';

export type Memory = {
  id: string;
  kind: MemoryKind;
  /** The photo or video file in the app's own storage. */
  uri: string;
  /** A still for the map pin and strips: the photo itself, or a frame of the video. */
  thumbnailUri: string;
  latitude: number;
  longitude: number;
  capturedAtMs: number;
  /** Walked distance when the Memory was taken, which places it along the replay. */
  distanceM: number;
  /** Video length in seconds, when known. */
  durationS?: number;
  /** The hiker's own words, shown as a bar over the photo or video. */
  caption?: string;
  /** Where the caption bar sits over the media; missing means 'bottom'. */
  captionAt?: CaptionPosition;
  /** The Trail it was taken on, for the stamp over the media. */
  trailName?: string;
  /** The nearest Waypoint within PLACE_RADIUS_M, if any. */
  placeName?: string;
  /** Elevation when it was taken, in metres. */
  elevationM?: number;
};

/** The parts of a Memory that can be changed after it was taken. */
export type MemoryPatch = Pick<Memory, 'caption' | 'captionAt'>;

/** A finished Hike kept on the phone, to look back on and replay. */
export type SavedHike = {
  /** Also the folder name of its media. */
  id: string;
  destinationId: string;
  destinationName: string;
  trailId: string;
  trailName: string;
  endedAtMs: number;
  /** How the Hike ended; absent on Hikes saved before this field existed. */
  ending?: HikeEnding;
  /** Absent on legacy recordings, which cannot be verified. */
  simulated?: boolean;
  /** Preserve the eligibility inputs if interrupted between the history and lifetime award writes. */
  effort?: import('../../stars').TrailEffort;
  outboundM?: number;
  returnedToStart?: boolean;
  beforeDark?: boolean;
  recording: HikeRecording;
  memories: Memory[];
};

/** A replay stop: where along the replay (0..1) a Memory shows. */
export type MemoryStop = { memory: Memory; fraction: number };

/** A stable key for one Hike's media folder and saved entry. */
export function hikeKey(startedAtMs: number): string {
  return `hike-${startedAtMs}`;
}

/** A Memory id unique within a Hike. */
export function memoryId(capturedAtMs: number, existing: readonly Memory[]): string {
  const base = `m-${capturedAtMs}`;
  let id = base;
  let n = 1;
  while (existing.some((memory) => memory.id === id)) id = `${base}-${n++}`;
  return id;
}

/**
 * The replay fraction (as sampleTrackAtFraction counts it: by track point index) at which the
 * marker has walked `distanceM`. Track points are in walking order, so their distance only grows.
 */
export function fractionForDistance(track: readonly TrackPoint[], distanceM: number): number {
  if (track.length < 2) return 0;
  const last = track.length - 1;
  if (distanceM <= track[0].distanceM) return 0;
  if (distanceM >= track[last].distanceM) return 1;
  for (let i = 0; i < last; i++) {
    const a = track[i].distanceM;
    const b = track[i + 1].distanceM;
    if (distanceM >= a && distanceM <= b) {
      const t = b > a ? (distanceM - a) / (b - a) : 0;
      return (i + t) / last;
    }
  }
  return 1;
}

/** Each Memory's place in the replay, in the order the marker reaches them. */
export function memoryStops(track: readonly TrackPoint[], memories: readonly Memory[]): MemoryStop[] {
  return memories
    .map((memory) => ({ memory, fraction: fractionForDistance(track, memory.distanceM) }))
    .sort((a, b) => a.fraction - b.fraction || a.memory.capturedAtMs - b.memory.capturedAtMs);
}

/**
 * The first stop not shown yet that the replay marker reaches when it moves from `from` to
 * `to` (both ends included, so a Memory at the very start or end, or several at one spot, all
 * show once).
 */
export function nextStop(
  stops: readonly MemoryStop[],
  from: number,
  to: number,
  shown: ReadonlySet<string>,
): MemoryStop | null {
  for (const stop of stops) {
    if (shown.has(stop.memory.id)) continue;
    if (stop.fraction >= from && stop.fraction <= to) return stop;
  }
  return null;
}

/**
 * Cleans what the hiker typed: one line, trimmed, spaces collapsed, cut to MAX_CAPTION_CHARS
 * code points. Nothing left means no caption.
 */
export function cleanCaption(text: string | null | undefined): string | undefined {
  const oneLine = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!oneLine) return undefined;
  const chars = Array.from(oneLine);
  return chars.length > MAX_CAPTION_CHARS ? chars.slice(0, MAX_CAPTION_CHARS).join('').trimEnd() : oneLine;
}

/** Caption length as people count it (an emoji is one). */
export function captionLength(text: string): number {
  return Array.from(text).length;
}

/** How long a photo stays up in a replay: longer when there is a caption to read. */
export function photoHoldMs(caption: string | undefined): number {
  if (!caption) return PHOTO_HOLD_MS;
  return Math.min(MAX_PHOTO_HOLD_MS, PHOTO_HOLD_MS + 50 * captionLength(caption));
}

/** The name of the nearest place within `radiusM` of a spot, for the Memory's stamp. */
export function nearestPlaceName(
  places: readonly (LatLon & { name: string })[],
  spot: LatLon,
  radiusM = PLACE_RADIUS_M,
): string | undefined {
  let best: { name: string; d: number } | null = null;
  for (const place of places) {
    const d = metresBetween(place, spot);
    if (d <= radiusM && (!best || d < best.d)) best = { name: place.name, d };
  }
  return best?.name;
}

/** Applies a change to one Memory in a list, leaving the rest as they are. */
export function patchMemory(memories: readonly Memory[], id: string, patch: MemoryPatch): Memory[] {
  return memories.map((memory) => {
    if (memory.id !== id) return memory;
    const next: Memory = { ...memory, ...patch };
    if (!next.caption) {
      delete next.caption;
      delete next.captionAt;
    } else if (next.captionAt !== 'top' && next.captionAt !== 'bottom') {
      delete next.captionAt;
    }
    return next;
  });
}

/** Adds a Hike to the history, newest first, replacing one with the same id. */
export function addSavedHike(
  history: readonly SavedHike[],
  hike: SavedHike,
  max = MAX_SAVED_HIKES,
): { history: SavedHike[]; dropped: SavedHike[] } {
  const rest = history.filter((saved) => saved.id !== hike.id);
  const next = [hike, ...rest].sort((a, b) => b.endedAtMs - a.endedAtMs);
  return { history: next.slice(0, max), dropped: next.slice(max) };
}

function isMemory(value: unknown): value is Memory {
  if (!value || typeof value !== 'object') return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === 'string' &&
    (m.kind === 'photo' || m.kind === 'video') &&
    typeof m.uri === 'string' &&
    typeof m.thumbnailUri === 'string' &&
    typeof m.latitude === 'number' &&
    typeof m.longitude === 'number' &&
    typeof m.capturedAtMs === 'number' &&
    typeof m.distanceM === 'number'
  );
}

function isSavedHike(value: unknown): value is SavedHike {
  if (!value || typeof value !== 'object') return false;
  const h = value as Record<string, unknown>;
  const recording = h.recording as Record<string, unknown> | null | undefined;
  return (
    typeof h.id === 'string' &&
    typeof h.destinationId === 'string' &&
    typeof h.destinationName === 'string' &&
    typeof h.trailId === 'string' &&
    typeof h.trailName === 'string' &&
    typeof h.endedAtMs === 'number' &&
    !!recording &&
    typeof recording === 'object' &&
    typeof recording.startedAtMs === 'number' &&
    Array.isArray(recording.track) &&
    Array.isArray(h.memories)
  );
}

/** Reads the stored history, dropping anything malformed rather than failing. */
export function parseHistory(json: string | null): SavedHike[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isSavedHike)
      .map((hike) => {
        const cleanHike: SavedHike = {
          ...hike,
          memories: hike.memories.filter(isMemory).map((memory) => {
            // Optional fields from older or hand-edited data are dropped if they are not usable.
            const clean: Memory = { ...memory };
            const caption = typeof memory.caption === 'string' ? cleanCaption(memory.caption) : undefined;
            if (caption) clean.caption = caption;
            else delete clean.caption;
            if (!caption || (memory.captionAt !== 'top' && memory.captionAt !== 'bottom')) delete clean.captionAt;
            if (typeof memory.elevationM !== 'number' || !Number.isFinite(memory.elevationM)) delete clean.elevationM;
            if (typeof memory.placeName !== 'string' || !memory.placeName) delete clean.placeName;
            if (typeof memory.trailName !== 'string' || !memory.trailName) delete clean.trailName;
            return clean;
          }),
        };
        if (!isHikeEnding(cleanHike.ending)) delete cleanHike.ending;
        return cleanHike;
      })
      .sort((a, b) => b.endedAtMs - a.endedAtMs);
  } catch {
    return [];
  }
}

/** The first caption of a saved Hike in walking order, for its Past hikes card. */
export function firstCaption(memories: readonly Memory[]): string | undefined {
  return [...memories].sort((a, b) => a.distanceM - b.distanceM).find((memory) => memory.caption)?.caption;
}

/** The Memory to use as a saved Hike's cover: its first photo, else its first video. */
export function coverMemory(memories: readonly Memory[]): Memory | null {
  return memories.find((memory) => memory.kind === 'photo') ?? memories[0] ?? null;
}
