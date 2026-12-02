import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { deleteHikeMedia } from './mediaStore';
import { addSavedHike, parseHistory, patchMemory, type MemoryPatch, type SavedHike } from './memory';

// Finished Hikes kept on the phone (their recording and Memories), newest first. Stored
// locally only; the media files live in mediaStore's folders.

const HISTORY_KEY = 'tahak.hike.history.v1';

type State = {
  loaded: boolean;
  hikes: SavedHike[];
  /** A saved Hike to replay once the Hike tab shows its Destination. */
  pendingReplayId: string | null;
};

let state: State = { loaded: false, hikes: [], pendingReplayId: null };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function setState(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => state;

function persist(hikes: SavedHike[]) {
  AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(hikes)).catch(() => {
    // A failed write only means this Hike is not in the history after a restart.
  });
}

/** Reads the history from the phone once. */
export function loadHistory(): Promise<void> {
  if (state.loaded) return Promise.resolve();
  loading ??= AsyncStorage.getItem(HISTORY_KEY)
    .catch(() => null)
    .then((json) => {
      // A Hike saved before the read finished is kept on top of what was stored.
      const stored = parseHistory(json);
      const merged = state.hikes.reduce((list, hike) => addSavedHike(list, hike).history, stored);
      setState({ loaded: true, hikes: merged });
    });
  return loading;
}

/** Saves a finished Hike, dropping (and deleting the media of) the oldest beyond the limit. */
export async function saveHike(hike: SavedHike) {
  await loadHistory();
  const { history, dropped } = addSavedHike(state.hikes, hike);
  setState({ hikes: history });
  persist(history);
  dropped.forEach((old) => deleteHikeMedia(old.id));
}

/** Deletes a saved Hike and its photos and videos. */
export async function deleteHike(id: string) {
  await loadHistory();
  const hikes = state.hikes.filter((hike) => hike.id !== id);
  setState({ hikes, pendingReplayId: state.pendingReplayId === id ? null : state.pendingReplayId });
  persist(hikes);
  deleteHikeMedia(id);
}

/** Changes one Memory of a saved Hike (its caption, edited from the summary). */
export async function updateSavedMemory(hikeId: string, memoryId: string, patch: MemoryPatch) {
  await loadHistory();
  const hikes = state.hikes.map((hike) =>
    hike.id === hikeId ? { ...hike, memories: patchMemory(hike.memories, memoryId, patch) } : hike,
  );
  setState({ hikes });
  persist(hikes);
}

export function requestReplay(id: string | null) {
  setState({ pendingReplayId: id });
}

/** The saved Hike waiting to be replayed on this Destination's map, if any (read, not cleared). */
export function peekPendingReplay(destinationId: string): SavedHike | null {
  const id = state.pendingReplayId;
  const hike = id ? state.hikes.find((saved) => saved.id === id) : undefined;
  return hike && hike.destinationId === destinationId ? hike : null;
}

/** The saved Hikes, newest first; loads them the first time it is used. */
export function useHikeHistory(): State {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  useEffect(() => {
    void loadHistory();
  }, []);
  return snapshot;
}
