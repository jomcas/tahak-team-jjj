// Pure milestone detection for Hike mode special effects:
// starting a Hike, reaching the summit, and completing the Trail.
// No React Native runtime imports so plain Node tests can verify every trigger rule.

import { distanceM, type LatLon } from './geometry.ts';
import { TURNAROUND_M, WAYPOINT_REACHED_M, type HikeView, type PlacedWaypoint } from './progress.ts';

export type MilestoneKind = 'start' | 'summit' | 'complete';

/** Straight-line radius (m) around a summit Waypoint that counts as reaching the summit. */
export const SUMMIT_REACHED_M = 35;

/**
 * Returns the summit Waypoint on this Trail if one is marked, else null.
 * Picks the furthest summit Waypoint along the Trail when more than one exists.
 */
export function findSummitWaypoint(placed: readonly PlacedWaypoint[]): PlacedWaypoint | null {
  let summit: PlacedWaypoint | null = null;
  for (const item of placed) {
    if (item.waypoint.type === 'summit') summit = item;
  }
  return summit;
}

/**
 * True when the hiker has reached the summit:
 * - If a summit Waypoint exists: within SUMMIT_REACHED_M straight-line, or reached/passed
 *   its along-Trail position (within WAYPOINT_REACHED_M).
 * - Otherwise (no summit Waypoint authored): reached the turnaround top of the Trail
 *   (`view.leg === 'down'` or within TURNAROUND_M of the end of the Trail).
 */
export function hasReachedSummit({
  placed,
  trailLengthM,
  view,
  position,
}: {
  placed: readonly PlacedWaypoint[];
  trailLengthM: number;
  view: HikeView | null;
  position: LatLon | null;
}): boolean {
  if (!view) return false;
  const summit = findSummitWaypoint(placed);
  if (summit) {
    if (position && distanceM(position, summit.waypoint) <= SUMMIT_REACHED_M) return true;
    if (view.location.distanceAlongM >= summit.alongM - WAYPOINT_REACHED_M) return true;
    return view.leg === 'down';
  }
  if (view.leg === 'down') return true;
  return trailLengthM > 0 && view.location.distanceAlongM >= trailLengthM - TURNAROUND_M;
}
