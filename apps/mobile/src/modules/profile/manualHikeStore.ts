import { localStore, type LocalStorage } from '../../settings/localStore.ts';

type Input = {
  mountainId: string;
  name: string;
  date: string;
  outcome: 'summit_reached' | 'ended_partway';
  note?: string;
};
export type ManualHike = Input & { id: string; source: 'manual' };
export function localDate(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join(
    '-',
  );
}
export function validDate(date: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > localDate()) return false;
  const ms = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}
function valid(h: Input) {
  return (
    typeof h?.name === 'string' &&
    !!h.name.trim() &&
    typeof h.mountainId === 'string' &&
    !!h.mountainId.trim() &&
    validDate(h.date) &&
    (h.outcome === 'summit_reached' || h.outcome === 'ended_partway') &&
    (h.note == null || typeof h.note === 'string')
  );
}
export function createManualHikeStore(storage: LocalStorage) {
  const { update, ...store } = localStore<ManualHike[]>(storage, 'tahak.hike.manual.v1', [], (raw) =>
    Array.isArray(raw) ? raw.filter((h) => valid(h) && h.source === 'manual' && typeof h.id === 'string') : [],
  );
  return {
    ...store,
    add(input: Input) {
      return update((previous) => {
        if (!valid(input)) throw Error('Invalid earlier climb');
        const base = 'manual-' + Date.now();
        let id = base,
          n = 0;
        while (previous.some((h) => h.id === id)) id = base + '-' + ++n;
        const { mountainId, name, date, outcome, note } = input;
        const hike: ManualHike = {
          id,
          mountainId,
          name,
          date,
          outcome,
          source: 'manual',
          note: note?.trim().slice(0, 500) ?? '',
        };
        return [hike, ...previous].sort((a, b) => b.date.localeCompare(a.date));
      });
    },
    remove(id: string) {
      return update((rows) => rows.filter((row) => row.id !== id));
    },
  };
}
