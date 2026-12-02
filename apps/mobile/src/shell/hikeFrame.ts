// Tracks whether a Hike is currently occupying the full screen (Hike mode).
// Pure (no React or RN imports) so feature modules and plain Node tests can read it
// without creating circular dependencies with the shell or module registry.

export type HikeFrameState = {
  /** True while a Hike is running. */
  running: boolean;
  /** True when the hiker chose "Back to the app" to peek at other tabs mid-Hike. */
  minimized: boolean;
  /** Active Trail name, shown in the return bar when minimized. */
  trailName: string;
};

let state: HikeFrameState = { running: false, minimized: false, trailName: '' };
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export const hikeFrameStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: (): HikeFrameState => state,
};

/** True while full-screen Hike mode is hiding the tab bar and page header. */
export function isHikeImmersive(snapshot: HikeFrameState = state): boolean {
  return snapshot.running && !snapshot.minimized;
}

/** Called by the Hike screen when a Hike starts, changes Trail, or ends. */
export function setHikeRunning(running: boolean, trailName = '') {
  if (!running) {
    if (!state.running && !state.minimized && state.trailName === '') return;
    state = { running: false, minimized: false, trailName: '' };
    emit();
    return;
  }
  const entering = !state.running;
  const nextMinimized = entering ? false : state.minimized;
  if (state.running === running && state.minimized === nextMinimized && state.trailName === trailName) return;
  state = { running: true, minimized: nextMinimized, trailName };
  emit();
}

/** Shows the tabs again so the hiker can check another tab while the Hike keeps running. */
export function minimizeHike() {
  if (!state.running || state.minimized) return;
  state = { ...state, minimized: true };
  emit();
}

/** Returns to full-screen Hike mode. */
export function restoreHike() {
  if (!state.running || !state.minimized) return;
  state = { ...state, minimized: false };
  emit();
}

/** For tests: reset the frame to its idle state. */
export function resetHikeFrame() {
  state = { running: false, minimized: false, trailName: '' };
  emit();
}
