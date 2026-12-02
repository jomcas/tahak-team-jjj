// Strava-inspired live activity recording for a running Hike:
// distance walked, slope-adjusted step count, elevation gain/loss/max (with hysteresis),
// moving vs elapsed time (Pause/Resume), per-km splits, and a recorded breadcrumb track for
// time-lapse route replay. Pure (no React Native runtime imports), tested under plain Node.

import { pad2 } from '../format.ts';
import { distanceM, type LatLon } from './geometry.ts';
import type { PlacedWaypoint } from './progress.ts';

/** Minimum horizontal move (m) counted as movement, filtering GPS jitter while resting. */
const MIN_STEP_M = 3;
/** Maximum plausible single-fix jump (m); larger teleports are ignored. */
const MAX_JUMP_M = 150;
/** Hysteresis threshold (m) before elevation gain or loss accumulates (reduces GPS alt noise). */
const ELEV_HYSTERESIS_M = 3;
/** Max points kept in the time-lapse breadcrumb track. */
const MAX_TRACK_POINTS = 400;
/** Average hiking stride rates (steps per km) for flat vs steep climbs. */
const FLAT_STEPS_PER_KM = 1350;
const UPHILL_EXTRA_STEPS_PER_KM = 220;

export type TrackPoint = {
  latitude: number;
  longitude: number;
  elevationM: number | null;
  movingS: number;
  distanceM: number;
  steps: number;
};

export type KmSplit = {
  /** 1-indexed kilometre number (1, 2, 3...). */
  km: number;
  /** Moving seconds taken for this kilometre. */
  durationS: number;
  /** Pace in seconds per km (equals durationS for a full 1 km split). */
  paceSPerKm: number;
  /** Net elevation change across this kilometre, in metres. */
  elevationDeltaM: number;
};

export type HikeRecording = {
  startedAtMs: number;
  /** When the current pause began, or null while actively recording. */
  pausedAtMs: number | null;
  /** Total accumulated paused milliseconds from completed pauses. */
  pausedTotalMs: number;
  /** Total walked distance along recorded fixes, in metres. */
  distanceM: number;
  /** Estimated step count, adjusted for climb grade. */
  steps: number;
  /** Current elevation in metres, or null if unknown. */
  currentElevationM: number | null;
  /** Highest recorded elevation in metres, or null if unknown. */
  maxElevationM: number | null;
  /** Cumulative uphill metres (hysteresis-filtered). */
  elevationGainM: number;
  /** Cumulative downhill metres (hysteresis-filtered). */
  elevationLossM: number;
  /** Internal elevation anchor for the 3 m hysteresis filter. */
  elevAnchorM: number | null;
  /** Last accepted GPS fix. */
  lastFix: (LatLon & { timestamp: number }) | null;
  /** Running split bookmark (distance, movingS, and elevation at start of current km). */
  splitStartMovingS: number;
  splitStartElevM: number | null;
  /** Completed 1 km splits. */
  splits: KmSplit[];
  /** Timestamped breadcrumb track for time-lapse replay. */
  track: TrackPoint[];
  /** Last recorded position's timestamp (for simulated clocks that run faster than wall time). */
  lastSampleMs: number;
};

export function startRecording(startedAtMs: number): HikeRecording {
  return {
    startedAtMs,
    pausedAtMs: null,
    pausedTotalMs: 0,
    distanceM: 0,
    steps: 0,
    currentElevationM: null,
    maxElevationM: null,
    elevationGainM: 0,
    elevationLossM: 0,
    elevAnchorM: null,
    lastFix: null,
    splitStartMovingS: 0,
    splitStartElevM: null,
    splits: [],
    track: [],
    lastSampleMs: startedAtMs,
  };
}

/**
 * Linearly interpolates elevation along the Trail from Waypoints that carry elevationM.
 * Used as a smooth fallback when GPS altitude is unavailable (e.g. indoors or simulated walk).
 */
export function interpolateTrailElevation(
  placed: readonly PlacedWaypoint[],
  alongM: number,
): number | null {
  const withElev = placed.filter(
    (item): item is PlacedWaypoint & { waypoint: PlacedWaypoint['waypoint'] & { elevationM: number } } =>
      typeof item.waypoint.elevationM === 'number' && Number.isFinite(item.waypoint.elevationM),
  );
  if (withElev.length === 0) return null;
  if (withElev.length === 1 || alongM <= withElev[0].alongM) return withElev[0].waypoint.elevationM;
  const last = withElev[withElev.length - 1];
  if (alongM >= last.alongM) return last.waypoint.elevationM;

  for (let i = 0; i < withElev.length - 1; i++) {
    const a = withElev[i];
    const b = withElev[i + 1];
    if (alongM >= a.alongM && alongM <= b.alongM) {
      const span = b.alongM - a.alongM;
      if (span <= 0) return b.waypoint.elevationM;
      const t = (alongM - a.alongM) / span;
      return a.waypoint.elevationM + t * (b.waypoint.elevationM - a.waypoint.elevationM);
    }
  }
  return last.waypoint.elevationM;
}

export function pauseRecording(recording: HikeRecording, nowMs: number): HikeRecording {
  if (recording.pausedAtMs !== null) return recording;
  return { ...recording, pausedAtMs: nowMs };
}

export function resumeRecording(recording: HikeRecording, nowMs: number): HikeRecording {
  if (recording.pausedAtMs === null) return recording;
  const extraPause = Math.max(0, nowMs - recording.pausedAtMs);
  return {
    ...recording,
    pausedAtMs: null,
    pausedTotalMs: recording.pausedTotalMs + extraPause,
    // Reset lastFix so the jump while paused is never counted as walked distance.
    lastFix: null,
  };
}

/** Total elapsed seconds since Hike start (including pauses). */
export function getElapsedSeconds(recording: HikeRecording, nowMs: number): number {
  const clockMs = Math.max(nowMs, recording.lastSampleMs);
  return Math.max(0, Math.floor((clockMs - recording.startedAtMs) / 1000));
}

/** Active moving seconds (excluding paused intervals). */
export function getMovingSeconds(recording: HikeRecording, nowMs: number): number {
  const effectiveNow = recording.pausedAtMs ?? Math.max(nowMs, recording.lastSampleMs);
  const activeMs = effectiveNow - recording.startedAtMs - recording.pausedTotalMs;
  return Math.max(0, Math.floor(activeMs / 1000));
}

function appendTrackPoint(track: readonly TrackPoint[], point: TrackPoint): TrackPoint[] {
  const next = [...track, point];
  if (next.length <= MAX_TRACK_POINTS) return next;
  // Thin odd interior points while preserving the first and latest points.
  const thinned: TrackPoint[] = [next[0]];
  for (let i = 2; i < next.length - 1; i += 2) thinned.push(next[i]);
  thinned.push(next[next.length - 1]);
  return thinned;
}

/** Records one GPS (or simulated) fix into the HikeRecording. */
export function recordPosition(
  recording: HikeRecording,
  fix: LatLon & { timestamp: number; altitudeM?: number | null },
  context?: { placed?: readonly PlacedWaypoint[]; alongM?: number | null },
): HikeRecording {
  if (recording.pausedAtMs !== null) return recording;

  const rawElev =
    typeof fix.altitudeM === 'number' && Number.isFinite(fix.altitudeM)
      ? fix.altitudeM
      : context?.placed && typeof context.alongM === 'number'
        ? interpolateTrailElevation(context.placed, context.alongM)
        : null;

  const prev = recording.lastFix;
  let stepM = 0;
  if (prev) {
    if (fix.timestamp < prev.timestamp) return recording;
    const moved = distanceM(prev, fix);
    if (moved > MAX_JUMP_M) {
      // Ignore implausible GPS teleport; update anchor without adding distance.
      return { ...recording, lastFix: { latitude: fix.latitude, longitude: fix.longitude, timestamp: fix.timestamp } };
    }
    if (moved >= MIN_STEP_M) stepM = moved;
  }

  let elevAnchorM = recording.elevAnchorM;
  let elevationGainM = recording.elevationGainM;
  let elevationLossM = recording.elevationLossM;
  let currentElevationM = recording.currentElevationM;
  let maxElevationM = recording.maxElevationM;
  let stepElevDeltaM = 0;

  if (rawElev !== null) {
    currentElevationM = rawElev;
    maxElevationM = maxElevationM === null ? rawElev : Math.max(maxElevationM, rawElev);
    if (elevAnchorM === null) {
      elevAnchorM = rawElev;
    } else {
      const delta = rawElev - elevAnchorM;
      if (delta >= ELEV_HYSTERESIS_M) {
        elevationGainM += delta;
        stepElevDeltaM = delta;
        elevAnchorM = rawElev;
      } else if (delta <= -ELEV_HYSTERESIS_M) {
        elevationLossM += -delta;
        elevAnchorM = rawElev;
      }
    }
  }

  const nextDistanceM = recording.distanceM + stepM;
  // Estimate steps from walked distance, adjusting slightly upward on steep inclines.
  const grade = stepM > 0 ? Math.max(0, Math.min(0.4, stepElevDeltaM / stepM)) : 0;
  const stepsPerKm = FLAT_STEPS_PER_KM + grade * 2.5 * UPHILL_EXTRA_STEPS_PER_KM;
  const nextSteps = recording.steps + (stepM / 1000) * stepsPerKm;

  const lastSampleMs = Math.max(recording.lastSampleMs, fix.timestamp);
  const movingS = Math.max(0, Math.floor((lastSampleMs - recording.startedAtMs - recording.pausedTotalMs) / 1000));

  let splits = recording.splits;
  let splitStartMovingS = recording.splitStartMovingS;
  let splitStartElevM = recording.splitStartElevM ?? rawElev;
  const completedKms = Math.floor(nextDistanceM / 1000);
  if (completedKms > splits.length && stepM > 0) {
    const newSplits = [...splits];
    const kmToAdd = completedKms - splits.length;
    const totalDeltaS = Math.max(1, movingS - splitStartMovingS);
    const perKmS = totalDeltaS / kmToAdd;
    const totalElevDelta =
      rawElev !== null && splitStartElevM !== null ? Math.round((rawElev - splitStartElevM) / kmToAdd) : 0;
    for (let k = splits.length + 1; k <= completedKms; k++) {
      newSplits.push({
        km: k,
        durationS: Math.round(perKmS),
        paceSPerKm: Math.round(perKmS),
        elevationDeltaM: totalElevDelta,
      });
    }
    splits = newSplits;
    splitStartMovingS = movingS;
    splitStartElevM = rawElev;
  }

  const shouldAppendTrack = recording.track.length === 0 || stepM >= MIN_STEP_M;
  const track = shouldAppendTrack
    ? appendTrackPoint(recording.track, {
        latitude: fix.latitude,
        longitude: fix.longitude,
        elevationM: currentElevationM,
        movingS,
        distanceM: nextDistanceM,
        steps: Math.round(nextSteps),
      })
    : recording.track;

  return {
    ...recording,
    distanceM: nextDistanceM,
    steps: nextSteps,
    currentElevationM,
    maxElevationM,
    elevationGainM,
    elevationLossM,
    elevAnchorM,
    lastFix:
      !prev || stepM >= MIN_STEP_M
        ? { latitude: fix.latitude, longitude: fix.longitude, timestamp: fix.timestamp }
        : prev,
    splitStartMovingS,
    splitStartElevM,
    splits,
    track,
    lastSampleMs,
  };
}

/**
 * Samples the recorded breadcrumb track at fraction 0..1 for smooth time-lapse playback,
 * returning the interpolated marker point and the polyline coordinates up to that moment.
 */
export function sampleTrackAtFraction(
  track: readonly TrackPoint[],
  fraction: number,
): { point: TrackPoint; path: [number, number][] } | null {
  if (track.length === 0) return null;
  const clamped = Math.max(0, Math.min(1, fraction));
  if (track.length === 1 || clamped === 0) {
    const first = track[0];
    return { point: first, path: [[first.longitude, first.latitude]] };
  }
  if (clamped === 1) {
    const last = track[track.length - 1];
    return { point: last, path: track.map((p) => [p.longitude, p.latitude]) };
  }

  const scaled = clamped * (track.length - 1);
  const idx = Math.floor(scaled);
  const t = scaled - idx;
  const a = track[idx];
  const b = track[Math.min(track.length - 1, idx + 1)];

  const point: TrackPoint = {
    latitude: a.latitude + (b.latitude - a.latitude) * t,
    longitude: a.longitude + (b.longitude - a.longitude) * t,
    elevationM:
      a.elevationM !== null && b.elevationM !== null
        ? a.elevationM + (b.elevationM - a.elevationM) * t
        : (a.elevationM ?? b.elevationM),
    movingS: Math.round(a.movingS + (b.movingS - a.movingS) * t),
    distanceM: a.distanceM + (b.distanceM - a.distanceM) * t,
    steps: Math.round(a.steps + (b.steps - a.steps) * t),
  };

  const path: [number, number][] = [];
  for (let i = 0; i <= idx; i++) {
    path.push([track[i].longitude, track[i].latitude]);
  }
  path.push([point.longitude, point.latitude]);
  return { point, path };
}

/** Formats seconds as HH:MM:SS (Strava live stopwatch style). */
export function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(secs)}`;
}

/**
 * Compact stopwatch for the 4-stat strip: drops the leading zero hour so it fits on a 360 dp
 * screen ("52:57" under an hour, "1:52:57" after).
 */
export function formatCompactClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(secs)}` : `${pad2(minutes)}:${pad2(secs)}`;
}

/** Average pace in seconds per km, or null before 50 m of movement. */
export function averagePaceSPerKm(distanceMetres: number, movingSeconds: number): number | null {
  if (distanceMetres < 50 || movingSeconds <= 0) return null;
  return movingSeconds / (distanceMetres / 1000);
}

/** Formats pace as "14:30 /km", or "–:–" when unavailable. */
export function formatPace(secondsPerKm: number | null): string {
  if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return '–:––';
  const clamped = Math.min(secondsPerKm, 99 * 60 + 59);
  const mins = Math.floor(clamped / 60);
  const secs = Math.round(clamped % 60);
  if (secs === 60) return `${mins + 1}:00 /km`;
  return `${mins}:${pad2(secs)} /km`;
}

/** Formats an integer step count with thousands separators, e.g. "4,820". */
export function formatSteps(steps: number): string {
  const rounded = Math.max(0, Math.round(Number.isFinite(steps) ? steps : 0));
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Compact step count for the 4-stat strip: "9,999" up to 9,999, then "12.4k". */
export function formatCompactSteps(steps: number): string {
  const rounded = Math.max(0, Math.round(Number.isFinite(steps) ? steps : 0));
  if (rounded <= 9999) return formatSteps(rounded);
  return `${(rounded / 1000).toFixed(1)}k`;
}

/** Distance split into number and unit for the 4-stat strip ("850" + "m", or "12.4" + "km"). */
export function formatCompactDistance(metres: number): { value: string; unit: string } {
  if (!Number.isFinite(metres) || metres < 0) return { value: '–', unit: '' };
  if (metres < 995) return { value: String(Math.round(metres / 10) * 10), unit: 'm' };
  return { value: (metres / 1000).toFixed(1), unit: 'km' };
}

/** Elevation gain split into number and unit with no "+" sign ("147" + "m", "9,999" + "m"). */
export function formatCompactElevation(metres: number): { value: string; unit: string } {
  const rounded = Math.max(0, Math.round(Number.isFinite(metres) ? metres : 0));
  return { value: formatSteps(rounded), unit: 'm' };
}
