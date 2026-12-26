import type { Mountain } from '../destination-pack';
let pending: Mountain | null = null;
const listeners = new Set<() => void>();
export const manualRequest = {
  getSnapshot: () => pending,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  set(mountain: Mountain | null) {
    pending = mountain;
    listeners.forEach((fn) => fn());
  },
};
