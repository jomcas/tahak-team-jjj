// Honest Hike ending classification from the recorded track:
// summit reached and back at the jump-off, summit reached, or ended partway.
// Pure TypeScript (no React Native runtime imports) so plain Node tests verify every case.

import { distanceM, locateOnTrail, type PreparedTrail } from './geometry.ts';
import { findSummitWaypoint, SUMMIT_REACHED_M } from './milestones.ts';
import { END_SUGGESTION, TURNAROUND_M, WAYPOINT_REACHED_M, type PlacedWaypoint } from './progress.ts';
import type { HikeRecording } from './recording.ts';

export type HikeEnding = 'summit_and_back' | 'summit_reached' | 'ended_partway';

const MAX_OFF_TRAIL_FOR_SUMMIT_M = 80;

export function isHikeEnding(value: unknown): value is HikeEnding {
  return value === 'summit_and_back' || value === 'summit_reached' || value === 'ended_partway';
}

/**
 * Decides what happened on a Hike from its recorded track and Trail:
 * - 'summit_and_back': reached the summit (or end of the climbed Trail) and later returned
 *   within END_SUGGESTION.nearJumpOffM of the jump-off.
 * - 'summit_reached': reached the summit (or end of the climbed Trail), ended before
 *   returning to the jump-off.
 * - 'ended_partway': ended before reaching the summit (including turning back early).
 */
export function classifyHikeEnding(input: Parameters<typeof describeEnding>[0]): HikeEnding {
  return describeEnding(input).ending;
}

export function describeEnding({
  recording,
  climbedTrail,
  climbedPlaced,
  descentTrail,
  reachedTop = false,
}: {
  recording: Pick<HikeRecording, 'track'>;
  climbedTrail: PreparedTrail;
  climbedPlaced: readonly PlacedWaypoint[];
  descentTrail?: PreparedTrail | null;
  reachedTop?: boolean;
}): { ending: HikeEnding; outboundM: number; returnedToStart: boolean } {
  const track = recording.track;
  const summit = findSummitWaypoint(climbedPlaced);

  let summitIndex = -1;
  for (let i = 0; i < track.length; i++) {
    const point = track[i];
    if (summit) {
      if (distanceM(point, summit.waypoint) <= SUMMIT_REACHED_M) {
        summitIndex = i;
        break;
      }
      const loc = locateOnTrail(point, climbedTrail);
      if (
        loc &&
        loc.offTrailM <= MAX_OFF_TRAIL_FOR_SUMMIT_M &&
        loc.distanceAlongM >= summit.alongM - WAYPOINT_REACHED_M
      ) {
        summitIndex = i;
        break;
      }
    } else {
      const loc = locateOnTrail(point, climbedTrail);
      if (
        loc &&
        loc.offTrailM <= MAX_OFF_TRAIL_FOR_SUMMIT_M &&
        climbedTrail.lengthM > 0 &&
        loc.distanceAlongM >= climbedTrail.lengthM - TURNAROUND_M
      ) {
        summitIndex = i;
        break;
      }
    }
  }

  const jumpOffs: { latitude: number; longitude: number }[] = [];
  const climbedStart = climbedTrail.coordinates[0];
  if (climbedStart) jumpOffs.push({ latitude: climbedStart[1], longitude: climbedStart[0] });
  const descentStart = descentTrail?.coordinates[0];
  if (descentStart) jumpOffs.push({ latitude: descentStart[1], longitude: descentStart[0] });

  const atStart = (point: (typeof track)[number]) =>
    jumpOffs.some((j) => distanceM(point, j) <= END_SUGGESTION.nearJumpOffM);
  const outboundM = track[summitIndex]?.distanceM ?? 0;
  if (summitIndex < 0 && !reachedTop) {
    return {
      ending: 'ended_partway',
      outboundM,
      returnedToStart: track.length > 2 && atStart(track[track.length - 1]) && track.some((p) => !atStart(p)),
    };
  }
  const startCheckingAt = summitIndex >= 0 ? summitIndex + 1 : 0;
  for (let i = startCheckingAt; i < track.length; i++) {
    const point = track[i];
    if (atStart(point)) {
      return { ending: 'summit_and_back', outboundM, returnedToStart: true };
    }
  }

  return { ending: 'summit_reached', outboundM, returnedToStart: false };
}

// Approximate solar altitude for the retrospective badge only. Never a turn-back recommendation.
export function daylight(ms: number, lat: number, lon: number) {
  const d = new Date(ms);
  const day = (ms - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000;
  const rad = Math.PI / 180;
  const b = (2 * Math.PI * (day - 80)) / 365;
  const decl = 23.44 * rad * Math.sin(b);
  const correction = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const hourAngle = rad * (lon + 15 * (d.getUTCHours() + (d.getUTCMinutes() + correction) / 60 - 12));
  return Math.sin(lat * rad) * Math.sin(decl) + Math.cos(lat * rad) * Math.cos(decl) * Math.cos(hourAngle) > 0;
}
