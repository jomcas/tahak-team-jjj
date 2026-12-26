// SOS position card formatting, staleness check (> 2 minutes -> amber), simulated-position
// guard, and confirmed local emergency numbers. Pure TypeScript (no React Native imports)
// so plain Node tests verify every rule.

import type { Language } from '../../i18n/types.ts';
import { localizedPlaceName } from '../destination-pack/display.ts';
import type { DestinationPack, Waypoint } from '../destination-pack/types.ts';
import { distanceM } from '../hike/trail/geometry.ts';

/** A GPS fix older than 2 minutes turns amber and is clearly marked as old / last known. */
export const STALE_POSITION_MS = 2 * 60 * 1000;

/** Max distance (m) from a Trail/Waypoint to associate a real GPS fix with a downloaded pack. */
export const MAX_TRAIL_CONTEXT_M = 2000;

export type SosPositionFix = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  timestamp: number;
  /** Real hardware GPS only; 'simulated' is strictly blocked from display/copy/text. */
  source: 'gps' | 'simulated';
};

export type SosTrailContext = {
  destinationId: string;
  destinationName: string;
  trailName: string;
  nearestWaypointName: string | null;
  nearestWaypointDistanceM: number | null;
};

export type SosPositionView =
  | {
      status: 'none';
      /** True when a simulated fix was blocked so it can never be copied as real. */
      simulatedBlocked: boolean;
      trailContext: SosTrailContext | null;
    }
  | {
      status: 'fix';
      latitude: number;
      longitude: number;
      latText: string;
      lonText: string;
      /** Exact coordinates line shown on the card and copied to clipboard/SMS. */
      coordsText: string;
      accuracyM: number | null;
      ageMs: number;
      /** True when ageMs > STALE_POSITION_MS (2 minutes). */
      stale: boolean;
      trailContext: SosTrailContext | null;
    };

export type LocalEmergencyContact = {
  office: string;
  number: string;
  /** When the official LGU listing was last confirmed. */
  asOf: string;
};

/**
 * Confirmed official local rescue numbers from the repo's verified Destination passages only.
 * Never add unconfirmed blog or web numbers here. Batulao and Pulag have none confirmed.
 */
const CONFIRMED_LOCAL_NUMBERS: Readonly<Record<string, readonly LocalEmergencyContact[]>> = {
  ulap: [
    { office: 'Itogon MDRRMO', number: '0962-967-2977', asOf: '2026-02-02' },
    { office: 'Itogon MDRRMO', number: '0929-862-9895', asOf: '2026-02-02' },
    { office: 'Itogon MDRRMO', number: '0956-856-3661', asOf: '2026-02-02' },
  ],
};

export function confirmedLocalNumbers(destinationId: string | null): readonly LocalEmergencyContact[] {
  if (!destinationId) return [];
  return CONFIRMED_LOCAL_NUMBERS[destinationId] ?? [];
}

export function isStalePosition(ageMs: number): boolean {
  return ageMs > STALE_POSITION_MS;
}

export function formatCoordinates(latitude: number, longitude: number): {
  latText: string;
  lonText: string;
  coordsText: string;
} {
  const latText = `${Math.abs(latitude).toFixed(5)}° ${latitude >= 0 ? 'N' : 'S'}`;
  const lonText = `${Math.abs(longitude).toFixed(5)}° ${longitude >= 0 ? 'E' : 'W'}`;
  return { latText, lonText, coordsText: `${latText}, ${lonText}` };
}

/**
 * Builds the SOS position view. A simulated fix is ALWAYS rejected and treated as no real
 * position so it can never be copied or texted as a real coordinate.
 */
export function buildSosPositionView({
  fix,
  nowMs,
  trailContext,
}: {
  fix: SosPositionFix | null;
  nowMs: number;
  trailContext: SosTrailContext | null;
}): SosPositionView {
  if (
    !fix ||
    fix.source === 'simulated' ||
    !Number.isFinite(fix.latitude) ||
    !Number.isFinite(fix.longitude) ||
    !Number.isFinite(fix.timestamp)
  ) {
    return {
      status: 'none',
      simulatedBlocked: fix?.source === 'simulated',
      trailContext: fix?.source === 'simulated' ? null : trailContext,
    };
  }

  const ageMs = Math.max(0, nowMs - fix.timestamp);
  const { latText, lonText, coordsText } = formatCoordinates(fix.latitude, fix.longitude);
  const accuracyM =
    typeof fix.accuracyM === 'number' && Number.isFinite(fix.accuracyM) && fix.accuracyM >= 0
      ? Math.round(fix.accuracyM)
      : null;

  return {
    status: 'fix',
    latitude: fix.latitude,
    longitude: fix.longitude,
    latText,
    lonText,
    coordsText,
    accuracyM,
    ageMs,
    stale: isStalePosition(ageMs),
    trailContext,
  };
}

export type SosFormatStrings = {
  ageJustNow: string;
  ageOneMinute: string;
  ageMinutes: string;
  ageHours: string;
  accuracyMeters: string;
  positionFreshMeta: string;
  positionOldBadge: string;
  positionOldWithAccuracy: string;
  nearestWaypointAt: string;
  nearestWaypointAway: string;
};

function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

export function formatPositionAge(ageMs: number, s: SosFormatStrings): string {
  const safeMs = Math.max(0, ageMs);
  if (safeMs < 45_000) return s.ageJustNow;
  if (safeMs < 90_000) return s.ageOneMinute;
  const totalMinutes = Math.round(safeMs / 60_000);
  if (totalMinutes < 60) return fillTemplate(s.ageMinutes, { minutes: totalMinutes });
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return fillTemplate(s.ageHours, { hours, minutes });
}

export function formatWaypointDistance(metres: number): string {
  if (metres < 1000) return `${Math.round(metres / 10) * 10} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

export type SosCardText = {
  /** Freshness + accuracy line shown on the card. */
  metaLine: string;
  /** Trail line shown on the card, or null. */
  trailLine: string | null;
  /** Nearest Waypoint line shown on the card, or null. */
  waypointLine: string | null;
  /** Exact plain text copied by Copy and pre-filled by Text it; null when no real fix. */
  copyText: string | null;
};

/**
 * Formats the card lines and the exact text copied/texted for rescuers so they always match.
 * Returns copyText: null when there is no real GPS position (or when simulated).
 */
export function formatSosCardText(view: SosPositionView, s: SosFormatStrings): SosCardText {
  const trailLine = view.trailContext
    ? `${view.trailContext.destinationName}, ${view.trailContext.trailName}`
    : null;
  const waypointLine =
    view.trailContext?.nearestWaypointName != null
      ? view.trailContext.nearestWaypointDistanceM != null && view.trailContext.nearestWaypointDistanceM >= 25
        ? fillTemplate(s.nearestWaypointAway, {
            name: view.trailContext.nearestWaypointName,
            distance: formatWaypointDistance(view.trailContext.nearestWaypointDistanceM),
          })
        : fillTemplate(s.nearestWaypointAt, { name: view.trailContext.nearestWaypointName })
      : null;

  if (view.status !== 'fix') {
    return { metaLine: '', trailLine, waypointLine, copyText: null };
  }

  const age = formatPositionAge(view.ageMs, s);
  const acc = view.accuracyM !== null ? fillTemplate(s.accuracyMeters, { m: view.accuracyM }) : null;
  const metaLine = view.stale
    ? acc
      ? fillTemplate(s.positionOldWithAccuracy, { age, accuracy: acc })
      : fillTemplate(s.positionOldBadge, { age })
    : acc
      ? fillTemplate(s.positionFreshMeta, { accuracy: acc, age })
      : age;

  const lines = [view.coordsText, metaLine];
  if (trailLine) lines.push(trailLine);
  if (waypointLine) lines.push(waypointLine);

  return {
    metaLine,
    trailLine,
    waypointLine,
    copyText: lines.join('\n'),
  };
}

/** Builds the platform-appropriate sms: URI with the emergency position text pre-filled. */
export function buildSmsUri(text: string, platform: string): string {
  const sep = platform === 'ios' ? '&' : '?';
  return `sms:${sep}body=${encodeURIComponent(text)}`;
}

/** Finds the nearest Waypoint in a list to a real GPS position. */
export function nearestWaypointTo(
  spot: { latitude: number; longitude: number },
  waypoints: readonly Waypoint[],
  language: Language,
): { name: string; distanceM: number } | null {
  let best: { name: string; distanceM: number } | null = null;
  for (const wp of waypoints) {
    const d = distanceM(spot, wp);
    if (!best || d < best.distanceM) {
      best = { name: localizedPlaceName(wp, language), distanceM: d };
    }
  }
  return best;
}

/**
 * Resolves Trail + nearest Waypoint context for a real GPS fix from a DestinationPack.
 * Only associates the pack if a Trail's Waypoints are within maxDistanceM of the real GPS fix
 * (or when `forceActiveTrailId` is set for an active real Hike).
 */
export function resolveTrailContextFromPack(
  pack: DestinationPack,
  language: Language,
  spot: { latitude: number; longitude: number } | null,
  activeTrailId: string | null,
  maxDistanceM = MAX_TRAIL_CONTEXT_M,
): SosTrailContext | null {
  if (activeTrailId) {
    const trail = pack.trails.find((t) => t.id === activeTrailId);
    if (!trail) return null;
    const trailWaypoints = pack.waypoints.filter((w) => w.trailId === trail.id);
    const nearest = spot ? nearestWaypointTo(spot, trailWaypoints, language) : null;
    return {
      destinationId: pack.destination.id,
      destinationName: pack.destination.name,
      trailName: localizedPlaceName(trail, language),
      nearestWaypointName: nearest?.name ?? null,
      nearestWaypointDistanceM: nearest?.distanceM ?? null,
    };
  }

  if (!spot) return null;
  let best: { trailName: string; nearest: { name: string; distanceM: number } } | null = null;
  for (const trail of pack.trails) {
    const trailWaypoints = pack.waypoints.filter((w) => w.trailId === trail.id);
    const nearest = nearestWaypointTo(spot, trailWaypoints, language);
    if (nearest && nearest.distanceM <= maxDistanceM && (!best || nearest.distanceM < best.nearest.distanceM)) {
      best = { trailName: localizedPlaceName(trail, language), nearest };
    }
  }
  if (!best) return null;
  return {
    destinationId: pack.destination.id,
    destinationName: pack.destination.name,
    trailName: best.trailName,
    nearestWaypointName: best.nearest.name,
    nearestWaypointDistanceM: best.nearest.distanceM,
  };
}
