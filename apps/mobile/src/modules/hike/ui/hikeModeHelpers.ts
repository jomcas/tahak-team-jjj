// Pure display and layout calculations for full-screen Hike mode.
// No React Native runtime imports so plain Node tests can cover them directly.

import { fill, pad2, splitDuration } from '../format.ts';
import { etaSeconds, WAYPOINT_REACHED_M, type HikeView, type PlacedWaypoint } from '../trail/progress.ts';

/** Elapsed time since a Hike started, as "0:05" or "2:07" (hours:minutes). */
export function formatElapsed(startedAtMs: number, nowMs: number): string {
  const diffS = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
  const totalMinutes = Math.floor(diffS / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${pad2(minutes)}`;
}

/** Compact ETA for the 3-column stats strip: "<1 min", "20 min", or "1 h 05 m". */
export function formatCompactEta(
  s: { compactEtaUnderMinute: string; compactEtaMinutes: string; compactEtaHours: string },
  seconds: number,
): string {
  const { hours, minutes } = splitDuration(seconds);
  if (hours === 0) return minutes === 0 ? s.compactEtaUnderMinute : fill(s.compactEtaMinutes, { minutes });
  return fill(s.compactEtaHours, { hours, minutes: pad2(minutes) });
}

export type WaypointRowStatus = 'done' | 'next' | 'upcoming';

export type WaypointTimelineRow = {
  placed: PlacedWaypoint;
  status: WaypointRowStatus;
  /** Remaining distance along the Trail for 'next' and 'upcoming', or null when 'done'. */
  remainingM: number | null;
  /** Remaining ETA in seconds for 'next' and 'upcoming', or null when 'done'. */
  etaS: number | null;
};

/**
 * Orders Waypoints in the direction of the current leg and tags each as passed, next, or
 * upcoming with its remaining distance and ETA along the Trail.
 */
export function buildWaypointTimeline(
  placed: readonly PlacedWaypoint[],
  view: HikeView | null,
  paceMps: number | null = null,
): WaypointTimelineRow[] {
  const leg = view?.leg ?? 'up';
  const ordered = leg === 'up' ? [...placed] : [...placed].reverse();
  if (!view) {
    return ordered.map((item, index) => ({
      placed: item,
      status: index === 0 ? 'next' : 'upcoming',
      remainingM: item.alongM,
      etaS: etaSeconds(item.alongM, paceMps),
    }));
  }

  const along = view.location.distanceAlongM;
  const nextId = view.next?.waypoint.id ?? null;

  return ordered.map((item) => {
    const passed =
      leg === 'up' ? item.alongM <= along + WAYPOINT_REACHED_M : item.alongM >= along - WAYPOINT_REACHED_M;
    if (passed) {
      return { placed: item, status: 'done', remainingM: null, etaS: null };
    }
    const remainingM = Math.max(0, leg === 'up' ? item.alongM - along : along - item.alongM);
    const status: WaypointRowStatus = item.waypoint.id === nextId ? 'next' : 'upcoming';
    return { placed: item, status, remainingM, etaS: etaSeconds(remainingM, paceMps) };
  });
}

export type ElevationPoint = {
  id: string;
  name: string;
  alongM: number;
  elevationM: number;
  /** 0..1 position along the Trail. */
  xFraction: number;
  /** 0..1 normalized elevation height between the lowest and highest Waypoint. */
  yFraction: number;
};

/**
 * Normalized elevation points from Waypoints that carry elevationM. Returns null when fewer
 * than two Waypoints have elevation data so the UI hides the chart cleanly.
 */
export function buildElevationProfile(
  placed: readonly PlacedWaypoint[],
  trailLengthM: number,
): { points: ElevationPoint[]; minM: number; maxM: number } | null {
  const withElev = placed.filter(
    (item): item is PlacedWaypoint & { waypoint: PlacedWaypoint['waypoint'] & { elevationM: number } } =>
      typeof item.waypoint.elevationM === 'number' && Number.isFinite(item.waypoint.elevationM),
  );
  if (withElev.length < 2) return null;

  let minM = Infinity;
  let maxM = -Infinity;
  for (const item of withElev) {
    if (item.waypoint.elevationM < minM) minM = item.waypoint.elevationM;
    if (item.waypoint.elevationM > maxM) maxM = item.waypoint.elevationM;
  }
  const spanM = Math.max(1, maxM - minM);
  const lengthM = Math.max(1, trailLengthM);

  const points: ElevationPoint[] = withElev.map((item) => ({
    id: item.waypoint.id,
    name: item.waypoint.name,
    alongM: item.alongM,
    elevationM: item.waypoint.elevationM,
    xFraction: Math.max(0, Math.min(1, item.alongM / lengthM)),
    yFraction: maxM === minM ? 0.5 : (item.waypoint.elevationM - minM) / spanM,
  }));

  return { points, minM, maxM };
}
