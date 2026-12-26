import { isGps, type Completion } from './eligibility.ts';
import type { Awards } from './starsStore.ts';

const ranks = ['foothills', 'forest', 'grassland', 'ridge', 'clouds'] as const;
const thresholds = [0, 1, 6, 15, 36];
export function landscape(total: number) {
  const index = thresholds.reduce((previous, n, i) => (total >= n ? i : previous), 0);
  return { rank: ranks[index], next: thresholds[index + 1] ?? null, nextRank: ranks[index + 1] ?? null };
}
type Peak = {
  id: string;
  destinationId: string | null;
  region: string | null;
  level: string;
  islandGroup: string | null;
  elevationM: number | null;
};
type Earlier = { mountainId: string; outcome: string };
export function progress(
  awards: Awards,
  history: readonly Completion[],
  mountains: readonly Peak[],
  earlier: readonly Earlier[],
) {
  const gps = history.filter(isGps);
  const earned = Object.values(awards);
  const total = earned.reduce((sum, a) => sum + a.value, 0);
  const peaks = new Set(earned.map((a) => a.destinationId));
  const manual = new Set(earlier.filter((h) => h.outcome === 'summit_reached').map((h) => h.mountainId));
  const areas = new Map<string, { name: string; gps: number; manual: number; count: number }>();
  const islands = new Set<string>();
  let high = false,
    cordillera = 0;
  for (const m of mountains) {
    const climbed = !!m.destinationId && peaks.has(m.destinationId);
    if (climbed) {
      if (m.islandGroup) islands.add(m.islandGroup);
      if ((m.elevationM ?? 0) > 2000) high = true;
      if (m.region?.startsWith('Cordillera')) cordillera++;
    }
    if (!m.region || (m.level !== 'trail' && !manual.has(m.id))) continue;
    const area = areas.get(m.region) ?? { name: m.region, gps: 0, manual: 0, count: 0 };
    if (m.level === 'trail') area.count++;
    if (climbed) area.gps++;
    else if (manual.has(m.id)) area.manual++;
    areas.set(m.region, area);
  }
  return {
    total,
    ...landscape(total),
    peaks: peaks.size,
    hikes: gps.length,
    distanceM: gps.reduce((sum, h) => sum + h.recording.distanceM, 0),
    gainM: gps.reduce((sum, h) => sum + h.recording.elevationGainM, 0),
    regions: [...areas.values()].sort((a, b) => b.gps - a.gps || b.manual - a.manual || a.name.localeCompare(b.name)),
    milestones: {
      firstSummit: peaks.size > 0,
      goodCall: gps.some((h) => h.ending === 'ended_partway' && h.returnedToStart),
      beforeDark: gps.some((h) => h.ending === 'summit_and_back' && h.beforeDark),
      high,
      cordillera: cordillera >= 3,
      islands: islands.size >= 3,
    },
  };
}
