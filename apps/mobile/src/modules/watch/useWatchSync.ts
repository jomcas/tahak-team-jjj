import { useEffect } from 'react';

import { publishWatchHike } from './watchLink';
import { buildWatchHike, type WatchHikeInput } from './watchState';

/** Sends the running Hike to the watch whenever it changes, and "no Hike" when it ends. */
export function useWatchSync(input: WatchHikeInput | null, language: 'en' | 'fil'): void {
  useEffect(() => {
    publishWatchHike(input && buildWatchHike(input), language);
  }, [input, language]);
  useEffect(() => () => publishWatchHike(null), []);
}
