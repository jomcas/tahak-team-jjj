import { useEffect, useSyncExternalStore } from 'react';

export function useLocalSnapshot<T>(store: {
  load(): Promise<void>;
  getSnapshot(): T;
  subscribe(listener: () => void): () => void;
}) {
  const value = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useEffect(() => {
    void store.load().catch(() => undefined);
  }, [store]);
  return value;
}
