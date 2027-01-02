// Detects the Hike progress moments from positions alone, for the background location task
// (which keeps running with the screen off, when the Hike screen's own detection is paused):
// reaching the top of the Trail, and getting back near the jump-off after it. Pure, tested
// under plain Node.

import { distanceM, locateOnTrail, type LatLon, type PreparedTrail } from '../trail/geometry.ts';
import { END_SUGGESTION, TURNAROUND_M } from '../trail/progress.ts';
import type { ProgressKind } from './progressNotices.ts';

export type ProgressTrack = {
  /** The furthest along the Trail so far, in metres. */
  maxAlongM: number;
  summitPosted: boolean;
  jumpOffPosted: boolean;
};

export function startProgressTrack(): ProgressTrack {
  return { maxAlongM: 0, summitPosted: false, jumpOffPosted: false };
}

/**
 * The track after switching to another Trail down from the top: the top is behind the hiker,
 * and the summit was already theirs (no late summit notification from the new Trail's top).
 */
export function descentProgressTrack(track: ProgressTrack, trail: PreparedTrail): ProgressTrack {
  return { ...track, maxAlongM: trail.lengthM, summitPosted: true };
}

/** One position: the track after it, and the moments it reached (each once per Hike). */
export function stepProgress(
  track: ProgressTrack,
  trail: PreparedTrail,
  position: LatLon,
): { track: ProgressTrack; events: Exclude<ProgressKind, 'memory'>[] } {
  const location = locateOnTrail(position, trail, { nearAlongM: track.maxAlongM });
  if (!location) return { track, events: [] };
  const maxAlongM = Math.max(track.maxAlongM, location.distanceAlongM);
  const events: Exclude<ProgressKind, 'memory'>[] = [];
  let { summitPosted, jumpOffPosted } = track;

  if (!summitPosted && maxAlongM >= trail.lengthM - TURNAROUND_M) {
    summitPosted = true;
    events.push('summit');
  }
  const [lon, lat] = trail.coordinates[0];
  const nearJumpOff = distanceM(position, { latitude: lat, longitude: lon }) <= END_SUGGESTION.nearJumpOffM;
  if (!jumpOffPosted && nearJumpOff && maxAlongM >= END_SUGGESTION.minFraction * trail.lengthM) {
    jumpOffPosted = true;
    events.push('jump-off');
  }
  return { track: { maxAlongM, summitPosted, jumpOffPosted }, events };
}
