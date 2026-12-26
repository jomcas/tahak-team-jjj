import { getPack, readCachedMountains } from '../../destination-pack';
import { starsStore } from '../../stars';
import { daylight } from '../trail/ending';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { createHikeHistoryStore, type HistoryState, type SaveHikeOptions } from './historyStore';
import { deleteHikeMedia } from './mediaStore';
import type { MemoryPatch, SavedHike } from './memory';

// Finished Hikes kept on the phone (their recording and Memories), newest first. Stored
// locally only; the media files live in mediaStore's folders.

const store = createHikeHistoryStore({
  storage: AsyncStorage,
  deleteMedia: (id) => deleteHikeMedia(id),
});

export type { SaveHikeOptions };

export async function loadHistory() {
  await store.loadHistory();
  // Replay oldest first so a later climb cannot claim an earlier award after a crash.
  for (const hike of [...store.getSnapshot().hikes].reverse()) {
    if (hike.effort) await starsStore.award(hike, hike.effort).catch(() => undefined);
  }
}
export async function saveHike(hike: SavedHike, options?: SaveHikeOptions) {
  const saved = { ...hike };
  const last = hike.recording.track.at(-1);
  if (last && hike.ending === 'summit_and_back') {
    saved.beforeDark = daylight(hike.recording.lastSampleMs, last.latitude, last.longitude);
  }
  if (saved.simulated === false && saved.ending && saved.ending !== 'ended_partway') {
    const [directory, pack] = await Promise.all([
      readCachedMountains(),
      getPack(saved.destinationId).catch(() => null),
    ]);
    const mountain = directory.find((m) => m.destinationId === saved.destinationId);
    const preview = mountain?.trails?.find((t) => t.id === saved.trailId);
    const trail = pack?.trails.find((t) => t.id === saved.trailId) ?? preview;
    if (trail)
      saved.effort = {
        distanceM: trail.distanceM,
        ascentM: trail.ascentM ?? preview?.ascentM,
        closed: mountain?.status === 'closed',
      };
  }
  const result = await store.saveHike(saved, options);
  if (saved.effort) await starsStore.award(saved, saved.effort).catch(() => undefined);
  return result;
}
export const deleteHike = (id: string) => store.deleteHike(id);
export const updateSavedMemory = (hikeId: string, memoryId: string, patch: MemoryPatch) =>
  store.updateSavedMemory(hikeId, memoryId, patch);
export const requestReplay = (id: string | null) => store.requestReplay(id);
export const peekPendingReplay = (destinationId: string) => store.peekPendingReplay(destinationId);

/** The saved Hikes, newest first; loads them the first time it is used. */
export function useHikeHistory(): HistoryState {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useEffect(() => {
    void loadHistory();
  }, []);
  return snapshot;
}
