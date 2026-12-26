export type StarValue = 1 | 2 | 3 | 4 | 5;

export function trailStars(distanceM: number, ascentM?: number | null): StarValue {
  const equivalentM = Math.max(0, distanceM) + 4 * Math.max(0, ascentM ?? 0);
  return Math.min(5, Math.max(1, Math.ceil(equivalentM / 4000))) as StarValue;
}
