// Pure display helpers for localized Trail/Waypoint names, water Waypoint cautions,
// and dated reference facts. No React Native runtime imports so Node tests can run them.

import type { Language } from '../../i18n/types.ts';
import type { Waypoint } from './types.ts';

/** Picks the Filipino name when the UI is in Filipino and the pack carries one. */
export function localizedPlaceName(
  item: { name: string; nameFil?: string | null },
  language: Language,
): string {
  return language === 'fil' && item.nameFil ? item.nameFil : item.name;
}

export type WaterCautionStrings = {
  /** Fallback caution when a water Waypoint has no note or a generic note. */
  waterCautionDefault: string;
  /** Filipino caution for a water Waypoint whose English note reports it as seasonal and needing treatment. */
  waterCautionSeasonal: string;
};

export type WaterBadgeStrings = {
  /** Short pill label: always shown on water Waypoints (e.g. "Treat water" / "Salain muna"). */
  waterBadgeTreat: string;
  /** Short pill label when reported seasonal (e.g. "Seasonal" / "Pana-panahon"). */
  waterBadgeSeasonal: string;
};

export type WaterWaypointBadges = {
  treatLabel: string;
  seasonalLabel: string | null;
  /** Short hiker-friendly location hint with OSM tag jargon stripped (e.g. "Off the path"). */
  locationHint: string | null;
};

const FIL_LOCATION_HINTS: Record<string, string> = {
  'off the path': 'Wala sa mismong daan',
  'beside camp 1': 'Katabi ng Camp 1',
};

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Extracts a short, hiker-friendly location hint from a raw Waypoint note by stripping
 * OpenStreetMap tag prefixes (e.g. "OSM natural=spring, off the path. Reported seasonal…"
 * -> "Off the path"). Returns null if nothing useful remains.
 */
export function extractWaterLocationHint(note: string | null | undefined, language: Language): string | null {
  if (!note) return null;
  const firstSentence = note.split(/[.!?]/)[0]?.trim() ?? '';
  if (!firstSentence) return null;
  // Ignore sentences that are already the seasonal / treatment warning itself.
  if (/\b(seasonal|treat|filter|not reliably safe|boil|purif)/i.test(firstSentence)) {
    return null;
  }
  const stripped = firstSentence.replace(/^OSM\s+natural=\w+[\s,:-]*/i, '').trim();
  if (!stripped || stripped.length > 44) return null;

  if (language === 'fil') {
    const mapped = FIL_LOCATION_HINTS[stripped.toLowerCase()];
    return mapped ?? null;
  }
  return capitalizeFirst(stripped);
}

/**
 * Returns compact, scannable badge metadata for a water Waypoint, or null for non-water
 * Waypoints. Strips raw OSM mapper tags so hikers see crisp pills ("Treat water",
 * "Seasonal", and an optional short location hint) instead of a repeated 3-line warning block.
 */
export function waterWaypointBadges(
  waypoint: Pick<Waypoint, 'type' | 'note'>,
  language: Language,
  strings: WaterBadgeStrings,
): WaterWaypointBadges | null {
  if (waypoint.type !== 'water') return null;
  const note = waypoint.note?.trim() || null;
  const seasonal = Boolean(note && /seasonal/i.test(note));
  return {
    treatLabel: strings.waterBadgeTreat,
    seasonalLabel: seasonal ? strings.waterBadgeSeasonal : null,
    locationHint: extractWaterLocationHint(note, language),
  };
}

/**
 * Returns the full-sentence caution text for a water Waypoint in the active UI language,
 * or null for non-water Waypoints. Kept for accessibility labels and tests.
 */
export function waterWaypointCaution(
  waypoint: Pick<Waypoint, 'type' | 'note'>,
  language: Language,
  strings: WaterCautionStrings,
): string | null {
  if (waypoint.type !== 'water') return null;
  const note = waypoint.note?.trim() || null;
  if (language === 'fil') {
    if (note && /seasonal/i.test(note)) return strings.waterCautionSeasonal;
    return strings.waterCautionDefault;
  }
  if (!note) return strings.waterCautionDefault;
  // Strip raw OSM mapper prefix from English prose as well.
  const cleaned = note.replace(/^OSM\s+natural=\w+[\s,:-]*/i, '').trim();
  return capitalizeFirst(cleaned) || strings.waterCautionDefault;
}
