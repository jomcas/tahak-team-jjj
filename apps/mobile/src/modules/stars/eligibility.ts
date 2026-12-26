import { trailStars } from './formula.ts';

export type Completion = {
  id: string;
  destinationId: string;
  trailId: string;
  simulated?: boolean;
  ending?: 'summit_and_back' | 'summit_reached' | 'ended_partway';
  /** Accepted distance up to the first summit fix, excluding the return leg. */
  outboundM?: number;
  returnedToStart?: boolean;
  beforeDark?: boolean;
  recording: { track: readonly unknown[]; distanceM: number; elevationGainM: number };
  endedAtMs: number;
};
export type TrailEffort = { distanceM: number; ascentM?: number | null; closed: boolean };
export function isGps(hike: Completion) {
  return hike.simulated === false && hike.recording.track.length >= 2;
}
export function eligibleStars(hike: Completion | { source: 'manual' }, trail: TrailEffort) {
  if ('source' in hike || !isGps(hike) || trail.closed || !(trail.distanceM > 0)) return 0;
  const covered = Math.min(hike.outboundM ?? 0, hike.recording.distanceM) >= trail.distanceM * 0.8;
  if (hike.ending !== 'summit_and_back' && !(hike.ending === 'summit_reached' && covered)) return 0;
  return trailStars(trail.distanceM, trail.ascentM);
}
