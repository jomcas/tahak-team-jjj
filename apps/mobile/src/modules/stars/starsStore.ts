import { localStore, type LocalStorage } from '../../settings/localStore.ts';
import { eligibleStars, type Completion, type TrailEffort } from './eligibility.ts';
import type { StarValue } from './formula.ts';

export type Award = { hikeId: string; value: StarValue; destinationId: string; earnedAtMs: number };
export type Awards = Readonly<Record<string, Award>>;
export const trailKey = (destinationId: string, trailId: string) => `${destinationId}:${trailId}`;
export function createStarsStore(storage: LocalStorage) {
  const { update, ...store } = localStore<Awards>(storage, 'tahak.stars.v1', {}, (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid awards');
    return Object.fromEntries(
      Object.entries(raw).filter(
        ([key, a]) =>
          a &&
          typeof a.hikeId === 'string' &&
          typeof a.destinationId === 'string' &&
          key.startsWith(a.destinationId + ':') &&
          [1, 2, 3, 4, 5].includes(a.value),
      ),
    );
  });
  return {
    ...store,
    async award(hike: Completion, trail: TrailEffort) {
      const value = eligibleStars(hike, trail);
      if (!value) return 0;
      const key = trailKey(hike.destinationId, hike.trailId);
      let added = false;
      await update((awards) => {
        if (awards[key]) return awards;
        added = true;
        return {
          ...awards,
          [key]: { hikeId: hike.id, destinationId: hike.destinationId, value, earnedAtMs: hike.endedAtMs },
        };
      });
      return added ? value : 0;
    },
  };
}
