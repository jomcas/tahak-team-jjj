// "You're at Peak 8 campsite. Add a Memory here?": the places on a Trail where Tahak suggests a
// photo or video, and when it does. The summit isn't one of them: its own card has a camera
// button (ui/MilestoneEffects.tsx). Used by the Hike screen and, with the screen off, by the
// background location task. Pure (no React Native imports), tested under plain Node.

import { distanceM, locateOnTrail, pointAlongTrail, type LatLon, type PreparedTrail } from '../trail/geometry.ts';
import { findSummitWaypoint } from '../trail/milestones.ts';
import { WAYPOINT_REACHED_M, type PlacedWaypoint } from '../trail/progress.ts';

export type CheckpointKind = 'campsite' | 'water' | 'halfway';

export type MemoryCheckpoint = {
  id: string;
  kind: CheckpointKind;
  /** The Waypoint's name; null for halfway, which isn't a Waypoint. */
  name: string | null;
  alongM: number;
  latitude: number;
  longitude: number;
};

export const MEMORY_SUGGESTION = {
  /** Trails at least this long with no campsite or water source get a halfway suggestion. */
  halfwayMinTrailM: 3000,
  /** No suggestion this close to the jump-off or the summit, which have their own cards. */
  endsClearM: 100,
  /**
   * Within this straight-line distance the hiker is at the checkpoint. The distance along the
   * Trail can trail the hiker by up to 20 m (locateOnTrail's tolerance), so on its own it
   * misses someone who stops right at the campsite.
   */
  atPlaceM: 30,
  /** The suggestion goes away after this long, or this far along the Trail. */
  showMs: 120_000,
  leaveM: 100,
  /** A Memory this close to the checkpoint already covers it. */
  coveredM: 100,
  /** Further from the Trail line than this, the hiker isn't at the checkpoint. */
  maxOffTrailM: 40,
  /** Between two positions further apart than this, passing a checkpoint doesn't count. */
  maxStepM: 100,
} as const;

/** Where Tahak suggests a Memory on this Trail, from the jump-off up. */
export function memoryCheckpoints(line: PreparedTrail, placed: readonly PlacedWaypoint[]): MemoryCheckpoint[] {
  const topM = findSummitWaypoint(placed)?.alongM ?? line.lengthM;
  const { endsClearM, halfwayMinTrailM } = MEMORY_SUGGESTION;
  const clearOfEnds = (alongM: number) => alongM > endsClearM && Math.abs(alongM - topM) > endsClearM;

  const places = placed.filter(({ waypoint }) => waypoint.type === 'campsite' || waypoint.type === 'water');
  if (places.length > 0) {
    return places
      .filter((place) => clearOfEnds(place.alongM))
      .map(({ waypoint, alongM }) => ({
        id: waypoint.id,
        kind: waypoint.type as 'campsite' | 'water',
        name: waypoint.name,
        alongM,
        latitude: waypoint.latitude,
        longitude: waypoint.longitude,
      }));
  }
  const alongM = topM / 2;
  if (line.lengthM < halfwayMinTrailM || !clearOfEnds(alongM)) return [];
  const { point } = pointAlongTrail(line, alongM);
  return [{ id: 'halfway', kind: 'halfway', name: null, alongM, latitude: point.latitude, longitude: point.longitude }];
}

export type MemoryTrack = {
  lastAlongM: number | null;
  /** Checkpoints already suggested: each asks once per Hike. */
  asked: string[];
  active: { id: string; alongM: number; atMs: number } | null;
};

/**
 * At the start of a Hike. One restored after Android closed the app passes how far up it had
 * got, so the checkpoints it already passed don't ask again.
 */
export function startMemoryTrack(checkpoints: readonly MemoryCheckpoint[] = [], restoredMaxAlongM = 0): MemoryTrack {
  return {
    lastAlongM: null,
    asked: checkpoints.filter((c) => c.alongM <= restoredMaxAlongM).map((c) => c.id),
    active: null,
  };
}

/** After switching to another Trail down: from its top, still remembering what was asked. */
export function descentMemoryTrack(track: MemoryTrack, line: PreparedTrail): MemoryTrack {
  return { lastAlongM: line.lengthM, asked: track.asked, active: null };
}

/**
 * One position: the track after it. `active` is the checkpoint to suggest a Memory at, until
 * the hiker has moved on. While `blocked` (off the Trail, or someone needs help) nothing is
 * suggested, and the checkpoint can still ask if the hiker is there when that ends.
 */
export function stepMemoryTrack(
  track: MemoryTrack,
  line: PreparedTrail,
  checkpoints: readonly MemoryCheckpoint[],
  position: LatLon & { timestamp: number },
  blocked: boolean,
): MemoryTrack {
  const location = locateOnTrail(position, line, { nearAlongM: track.lastAlongM ?? undefined });
  if (!location) return track;
  const along = location.distanceAlongM;
  const last = track.lastAlongM;
  const { atPlaceM, coveredM, leaveM, maxOffTrailM, maxStepM, showMs } = MEMORY_SUGGESTION;

  const isAt = (c: MemoryCheckpoint) =>
    distanceM(position, c) <= atPlaceM || distanceM(position, pointAlongTrail(line, c.alongM).point) <= atPlaceM;

  let active = track.active;
  if (active) {
    const { id, alongM, atMs } = active;
    const left = Math.abs(along - alongM) > leaveM && !checkpoints.some((c) => c.id === id && isAt(c));
    if (left || position.timestamp - atMs > showMs) active = null;
  }

  if (!blocked && location.offTrailM <= maxOffTrailM) {
    const from = last !== null && Math.abs(along - last) <= maxStepM ? last : along;
    const low = Math.min(from, along) - WAYPOINT_REACHED_M;
    const high = Math.max(from, along) + WAYPOINT_REACHED_M;
    const reached = checkpoints.find(
      (c) =>
        ((c.alongM >= low && c.alongM <= high) || isAt(c)) &&
        !track.asked.includes(c.id) &&
        // "Halfway up" is only true on the way up.
        (c.kind !== 'halfway' || last === null || along >= last),
    );
    if (reached) {
      return {
        lastAlongM: along,
        // A campsite and its water source side by side ask once, not twice in a row.
        asked: [
          ...track.asked,
          ...checkpoints
            .filter((c) => !track.asked.includes(c.id) && Math.abs(c.alongM - reached.alongM) <= coveredM)
            .map((c) => c.id),
        ],
        active: { id: reached.id, alongM: reached.alongM, atMs: position.timestamp },
      };
    }
  }
  return { lastAlongM: along, asked: track.asked, active };
}

/** Whether a Memory from this Hike was already taken at the checkpoint. */
export function checkpointCovered(checkpoint: LatLon, memories: readonly LatLon[]): boolean {
  return memories.some((memory) => distanceM(memory, checkpoint) <= MEMORY_SUGGESTION.coveredM);
}
