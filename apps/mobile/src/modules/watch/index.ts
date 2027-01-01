import type { FeatureModule } from '../types';

// The Wear OS app's phone side. No tab: the Hike screen feeds it (useWatchSync), the watch can
// fire and stop the Flare, and WatchRow shows the link in Preferences, the first-hike tour
// and during a Hike. The watch app itself is apps/watch.

export { useWatchSync } from './useWatchSync';
export { setWatchLanguage, startWatchLink } from './watchLink';
export { canLinkWatch, WatchRow } from './WatchRow';

export default {
  id: 'watch',
  hikeModes: ['solo', 'group'],
  offlineNeeds: [],
} satisfies FeatureModule;
