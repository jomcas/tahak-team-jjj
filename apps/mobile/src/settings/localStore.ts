// Serialize local read-modify-write operations, including a cold start while a save is pending.
export type LocalStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
};
export function localStore<T>(storage: LocalStorage, key: string, empty: T, decode: (value: unknown) => T) {
  let snapshot = empty;
  let loaded = false;
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();
  function publish(next: T) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }
  function update(change?: (previous: T) => T) {
    const operation = queue.then(async () => {
      if (!loaded) {
        const raw = await storage.getItem(key);
        const next = raw === null ? empty : decode(JSON.parse(raw));
        loaded = true;
        publish(next);
      }
      if (change) {
        const next = change(snapshot);
        if (next !== snapshot) {
          await storage.setItem(key, JSON.stringify(next));
          publish(next);
        }
      }
    });
    queue = operation.catch(() => undefined);
    return operation;
  }
  return {
    load: () => update(),
    update,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
