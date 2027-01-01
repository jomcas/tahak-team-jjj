import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import tahakWatch from '../../../modules/tahak-watch';
import { watchStatus, type WatchStatus } from './watchState';

/** Play services reports no change when a watch without Tahak comes or goes, so this asks. */
const ASK_MS = 4000;

/** The link to the watch, kept fresh while on screen. Null until first known. */
export function useWatchStatus(): WatchStatus | null {
  const [status, setStatus] = useState<WatchStatus | null>(null);
  useEffect(() => {
    if (!tahakWatch) return;
    const native = tahakWatch;
    let live = true;
    let asking = false;
    const ask = async () => {
      if (asking || AppState.currentState !== 'active') return;
      asking = true;
      // A phone whose Play services cannot do watches has none linked.
      const next = watchStatus(await native.watches().catch(() => []));
      asking = false;
      if (live) setStatus((old) => (old?.step === next.step && old.name === next.name ? old : next));
    };
    void ask();
    const timer = setInterval(() => void ask(), ASK_MS);
    const app = AppState.addEventListener('change', () => void ask());
    return () => {
      live = false;
      clearInterval(timer);
      app.remove();
    };
  }, []);
  return status;
}
