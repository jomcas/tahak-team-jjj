import type { MountainEntry } from '../explore/mountainQuery.ts';

export type Plan = { mountainId: string; trailId: string; group: boolean; date: string | null };
export function availableTrails(entry?: MountainEntry) {
  const m = entry?.mountain;
  return m?.status === 'not_confirmed' && m.level === 'trail' && entry?.destination ? (m.trails ?? []) : [];
}
export function parsePlan(raw: string | null): Plan | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    return p &&
      typeof p.mountainId === 'string' &&
      typeof p.trailId === 'string' &&
      typeof p.group === 'boolean' &&
      (p.date === null || (typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date)))
      ? p
      : null;
  } catch {
    return null;
  }
}
export function planTrail(entry: MountainEntry | undefined, plan: Plan | null) {
  if (!plan || plan.mountainId !== entry?.mountain.id) return;
  return availableTrails(entry).find((t) => t.id === plan.trailId);
}
