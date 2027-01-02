import { useEffect, useSyncExternalStore } from 'react';

import { loadSetting, saveSetting } from '../../../settings/storage';

// The hiker's switch for Memory suggestions at checkpoints (checkpoints.ts), on unless turned
// off. Kept outside React so the background location task reads the same answer.

const KEY = 'hike.memorySuggestions';
let enabled = true;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(on: boolean) {
  enabled = on;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function load(): Promise<void> {
  loading ??= loadSetting(KEY, ['on', 'off'] as const).then((value) => {
    if (value === 'off') set(false);
  });
  return loading;
}

const isEnabled = () => enabled;

export const memorySuggestions = { load, enabled: isEnabled };

export function setMemorySuggestions(on: boolean) {
  set(on);
  saveSetting(KEY, on ? 'on' : 'off');
}

/** Whether Memory suggestions are on, and the switch. */
export function useMemorySuggestions(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, isEnabled);
  useEffect(() => {
    void load();
  }, []);
  return [on, setMemorySuggestions];
}
