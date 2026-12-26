// Pure, testable Past hikes persistence store (no React Native runtime imports).
// Waits for storage writes to succeed before deleting any media, surfaces write failures
// instead of hiding them, and asks before removing an old Hike beyond the limit.

import {
  addSavedHike,
  MAX_SAVED_HIKES,
  parseHistory,
  patchMemory,
  type MemoryPatch,
  type SavedHike,
} from './memory.ts';

export const HISTORY_KEY = 'tahak.hike.history.v1';

export type HistoryStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
};

export type HistoryState = {
  loaded: boolean;
  hikes: SavedHike[];
  /** A saved Hike to replay once the Hike tab shows its Destination. */
  pendingReplayId: string | null;
};

export type SaveHikeOptions = {
  /**
   * Called when saving would exceed maxHikes. Return true to remove the oldest Hike(s) and
   * their media; return false (or omit) to keep all Hikes and delete nothing.
   */
  confirmDropOldest?: (toDrop: SavedHike[]) => Promise<boolean>;
};

export type SaveHikeResult = {
  hikes: SavedHike[];
  dropped: SavedHike[];
};

export function createHikeHistoryStore(deps: {
  storage: HistoryStorage;
  deleteMedia: (hikeId: string) => void | Promise<void>;
  maxHikes?: number;
}) {
  const maxHikes = deps.maxHikes ?? MAX_SAVED_HIKES;
  let state: HistoryState = { loaded: false, hikes: [], pendingReplayId: null };
  let loading: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  function setState(next: Partial<HistoryState>) {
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

  async function persist(hikes: SavedHike[]): Promise<void> {
    await deps.storage.setItem(HISTORY_KEY, JSON.stringify(hikes));
  }

  function loadHistory(): Promise<void> {
    if (state.loaded) return Promise.resolve();
    loading ??= deps.storage
      .getItem(HISTORY_KEY)
      .catch(() => null)
      .then((json) => {
        const stored = parseHistory(json);
        const merged = state.hikes.reduce(
          (list, hike) => addSavedHike(list, hike, Number.POSITIVE_INFINITY).history,
          stored,
        );
        setState({ loaded: true, hikes: merged });
      });
    return loading;
  }

  /**
   * Saves a finished Hike. Always awaits the storage write before deleting any media.
   * When saving beyond maxHikes, asks via `confirmDropOldest`; without an explicit yes,
   * keeps all Hikes and deletes nothing.
   */
  async function saveHike(hike: SavedHike, options?: SaveHikeOptions): Promise<SaveHikeResult> {
    await loadHistory();
    const { history: trimmed, dropped: overflow } = addSavedHike(state.hikes, hike, maxHikes);

    let nextHistory = trimmed;
    let toDelete: SavedHike[] = [];
    if (overflow.length > 0) {
      const approved = options?.confirmDropOldest ? await options.confirmDropOldest(overflow) : false;
      if (approved) {
        toDelete = overflow;
      } else {
        nextHistory = addSavedHike(state.hikes, hike, Number.POSITIVE_INFINITY).history;
      }
    }

    await persist(nextHistory);
    setState({ hikes: nextHistory });
    for (const old of toDelete) {
      await deps.deleteMedia(old.id);
    }
    return { hikes: nextHistory, dropped: toDelete };
  }

  /** Deletes a saved Hike after its removal is persisted, then deletes its photos and videos. */
  async function deleteHike(id: string): Promise<void> {
    await loadHistory();
    const hikes = state.hikes.filter((hike) => hike.id !== id);
    await persist(hikes);
    setState({ hikes, pendingReplayId: state.pendingReplayId === id ? null : state.pendingReplayId });
    await deps.deleteMedia(id);
  }

  /** Changes one Memory of a saved Hike (its caption, edited from the summary). */
  async function updateSavedMemory(hikeId: string, memoryId: string, patch: MemoryPatch): Promise<void> {
    await loadHistory();
    const hikes = state.hikes.map((hike) =>
      hike.id === hikeId ? { ...hike, memories: patchMemory(hike.memories, memoryId, patch) } : hike,
    );
    await persist(hikes);
    setState({ hikes });
  }

  function requestReplay(id: string | null) {
    setState({ pendingReplayId: id });
  }

  function peekPendingReplay(destinationId: string): SavedHike | null {
    const id = state.pendingReplayId;
    const hike = id ? state.hikes.find((saved) => saved.id === id) : undefined;
    return hike && hike.destinationId === destinationId ? hike : null;
  }

  return {
    subscribe,
    getSnapshot,
    loadHistory,
    saveHike,
    deleteHike,
    updateSavedMemory,
    requestReplay,
    peekPendingReplay,
  };
}
