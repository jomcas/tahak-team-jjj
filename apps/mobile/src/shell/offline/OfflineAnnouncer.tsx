import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

import offlineStrings from '../../i18n/offline.strings';
import { useStrings } from '../../settings/preferences';
import { useConnectivity } from '../connectivity';
import { hikeFrameStore } from '../hikeFrame';

/** Reads the state out once when it changes, instead of once per page. Quiet during a Hike. */
export function OfflineAnnouncer() {
  const s = useStrings(offlineStrings);
  const { state } = useConnectivity();
  const message = state === 'airplane' ? s.airplaneOn : state === 'offline' ? s.noInternet : null;
  useEffect(() => {
    if (message && !hikeFrameStore.getSnapshot().running) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  return null;
}
