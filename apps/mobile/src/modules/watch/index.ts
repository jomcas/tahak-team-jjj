import type { FeatureModule } from '../types';

// The Wear OS app's phone side. No tab: the Hike screen feeds it (useWatchSync) and the watch
// can fire and stop the Flare. The watch app itself is apps/watch.

export { useWatchSync } from './useWatchSync';
export { startWatchLink } from './watchLink';

export default {
  id: 'watch',
  hikeModes: ['solo', 'group'],
  offlineNeeds: [],
} satisfies FeatureModule;
