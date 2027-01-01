import { requireOptionalNativeModule } from 'expo';
import type * as ExpoNetwork from 'expo-network';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import {
  createConnectivityStore,
  isOfflineState,
  type Connectivity,
  type ConnectivityStore,
} from './connectivityCore';

export { isOfflineState, type Connectivity } from './connectivityCore';

// Imports nothing from the modules or the shell, so any module can use it.

let shared: ConnectivityStore | null = null;

/**
 * The one connectivity store. An app build from before expo-network was added has no native
 * module; it stays at `checking`, which shows nothing and pauses nothing.
 */
function store(): ConnectivityStore {
  if (shared) return shared;
  const Network: typeof ExpoNetwork | null = requireOptionalNativeModule('ExpoNetwork')
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- throws without its native module
      (require('expo-network') as typeof ExpoNetwork)
    : null;
  const created = createConnectivityStore({
    readNetwork: async () => (Network ? Network.getNetworkStateAsync() : {}),
    readAirplane: async () => (Network ? Network.isAirplaneModeEnabledAsync() : false),
    setTimer: (callback, ms) => setTimeout(callback, ms),
    clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
  });
  shared = created;
  if (Network) {
    Network.addNetworkStateListener((network) => void created.networkChanged(network));
    // Android sends no event for airplane mode itself, so look again on every return to the app
    // (for example from the settings that "Open settings" opens).
    AppState.addEventListener('change', (next) => {
      if (next === 'active') void created.recheck();
    });
    void created.recheck();
  }
  return created;
}

const subscribe = (listener: () => void) => store().subscribe(listener);
const getSnapshot = () => store().getSnapshot();

export type ConnectivityInfo = {
  state: Connectivity;
  /** No internet, with or without airplane mode. False while unknown. */
  offline: boolean;
  /** Airplane mode is on and there is no internet. */
  airplane: boolean;
};

/** What the phone's connection is now. Advisory only (ADR 0002): never disable an action on it. */
export function useConnectivity(): ConnectivityInfo {
  const state = useSyncExternalStore(subscribe, getSnapshot);
  return { state, offline: isOfflineState(state), airplane: state === 'airplane' };
}

/** Outside React: whether Tahak knows there is no internet. */
export const isOffline = (): boolean => isOfflineState(getSnapshot());

export const subscribeConnectivity = subscribe;

/** Runs each time internet comes back. Returns the unsubscribe. */
export const onReconnect = (listener: () => void): (() => void) => store().onReconnect(listener);

export const recheckConnectivity = (): Promise<Connectivity> => store().recheck();
