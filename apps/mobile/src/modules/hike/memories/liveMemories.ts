import { useCallback, useSyncExternalStore } from 'react';

import { patchMemory, type Memory, type MemoryPatch } from './memory';

// The running Hike's Memories, kept outside React (like hikeStore) so they survive tab
// switches and the camera closing. Moved into the saved Hike when the Hike ends.

const byHike = new Map<string, Memory[]>();
const listeners = new Set<() => void>();
const NONE: Memory[] = [];

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLiveMemories(key: string | null): Memory[] {
  return (key && byHike.get(key)) || NONE;
}

export function addLiveMemory(key: string, memory: Memory) {
  byHike.set(key, [...getLiveMemories(key), memory]);
  emit();
}

/** Restores a running Hike's Memories from a saved checkpoint after an app restart. */
export function setLiveMemories(key: string, memories: readonly Memory[]) {
  byHike.set(key, [...memories]);
  emit();
}

/** Changes one of the running Hike's Memories (its caption, edited from the pin card). */
export function updateLiveMemory(key: string, id: string, patch: MemoryPatch) {
  const memories = byHike.get(key);
  if (!memories) return;
  byHike.set(key, patchMemory(memories, id, patch));
  emit();
}

/** Hands back the Hike's Memories and forgets them here (they now belong to the saved Hike). */
export function takeLiveMemories(key: string): Memory[] {
  const memories = getLiveMemories(key);
  byHike.delete(key);
  emit();
  return memories;
}

/** The running Hike's Memories, re-rendering as new ones are taken. */
export function useLiveMemories(key: string | null): Memory[] {
  const snapshot = useCallback(() => getLiveMemories(key), [key]);
  return useSyncExternalStore(subscribe, snapshot);
}
