// Going down a different Trail than the one climbed (a traverse, e.g. up Batulao's New Trail
// and down its Old Trail). Every Trail runs jump-off to top, so the way down is another
// Trail walked backwards from its top. Pure, tested under plain Node.

import { distanceM, type PreparedTrail } from './geometry.ts';
import type { HikeTracker } from './progress.ts';

/** Two Trails whose top ends are this close share the summit, so either is a way down. */
export const SHARED_TOP_M = 250;

function topOf(line: PreparedTrail) {
  const [longitude, latitude] = line.coordinates[line.coordinates.length - 1];
  return { latitude, longitude };
}

/**
 * The other Trails that reach the same top as the climbed one, in the given order: the ways
 * down a hiker can choose at the summit.
 */
export function descentChoices<T extends { id: string; line: PreparedTrail }>(
  trails: readonly T[],
  climbedId: string,
): T[] {
  const climbed = trails.find((trail) => trail.id === climbedId);
  if (!climbed) return [];
  const top = topOf(climbed.line);
  return trails.filter((trail) => trail.id !== climbedId && distanceM(topOf(trail.line), top) <= SHARED_TOP_M);
}

/**
 * A tracker for walking a Trail down from its top: already on the 'down' leg, with the whole
 * Trail counted as climbed, so the next Waypoint is the one below and the end suggestion works.
 */
export function startDescentTracker(trail: PreparedTrail): HikeTracker {
  return { leg: 'down', maxAlongM: trail.lengthM, lastAlongM: trail.lengthM, samples: [], endDismissed: false };
}

/**
 * The Trail the hiker is being guided on: the climbed one until the top is reached, then the
 * chosen way down (if they chose another Trail).
 */
export function activeTrailId(climbedId: string, descentId: string | null, reachedTop: boolean): string {
  return reachedTop && descentId && descentId !== climbedId ? descentId : climbedId;
}
