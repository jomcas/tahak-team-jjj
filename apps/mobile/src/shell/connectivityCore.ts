// Pure connectivity rules (no React Native imports), tested under plain Node.
//
// Advisory only (ADR 0002): this decides what Tahak says and when it pauses background
// retries. It never blocks something the hiker asks for, and "unknown" reads as "say nothing".

/** `checking`: not known (yet, or this build can't tell). Nothing is shown for it. */
export type Connectivity = 'checking' | 'online' | 'offline' | 'airplane';

/** What the phone reports. Null or undefined means it couldn't say. */
export type NetworkReading = { isConnected?: boolean | null; isInternetReachable?: boolean | null };

/** A dropped signal has to last this long before Tahak mentions it. Coming back is instant. */
export const OFFLINE_DEBOUNCE_MS = 2_000;

export const isOfflineState = (state: Connectivity): boolean => state === 'offline' || state === 'airplane';

/**
 * Working internet always wins: a phone in airplane mode with Wi-Fi on is online. A network
 * without internet (a trailhead hotspot with no signal) is offline.
 */
export function classify(network: NetworkReading | null, airplane: boolean | null): Connectivity {
  const online = network?.isInternetReachable ?? network?.isConnected ?? null;
  if (online === null) return 'checking';
  if (online) return 'online';
  return airplane ? 'airplane' : 'offline';
}

export type ConnectivityDeps = {
  readNetwork: () => Promise<NetworkReading>;
  readAirplane: () => Promise<boolean>;
  setTimer: (callback: () => void, ms: number) => unknown;
  clearTimer: (timer: unknown) => void;
};

export type ConnectivityStore = {
  getSnapshot: () => Connectivity;
  subscribe: (listener: () => void) => () => void;
  /** Runs each time internet comes back after Tahak said it was gone. */
  onReconnect: (listener: () => void) => () => void;
  /** The phone reported a network change. */
  networkChanged: (network: NetworkReading) => Promise<void>;
  /** Asks the phone again: at start, on return to the app and on "Try anyway". */
  recheck: () => Promise<Connectivity>;
};

export function createConnectivityStore(deps: ConnectivityDeps): ConnectivityStore {
  let state: Connectivity = 'checking';
  /** The offline state waiting out the debounce. */
  let pending: Connectivity | null = null;
  let timer: unknown = null;
  /** Readings are async; only the newest one counts. */
  let latest = 0;
  const listeners = new Set<() => void>();
  const reconnectListeners = new Set<() => void>();

  const cancelPending = () => {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
    pending = null;
  };

  const set = (next: Connectivity) => {
    if (next === state) return;
    const cameBack = isOfflineState(state) && next === 'online';
    state = next;
    listeners.forEach((listener) => listener());
    if (cameBack) reconnectListeners.forEach((listener) => listener());
  };

  const apply = (next: Connectivity) => {
    // Can't tell: keep what is known, but don't let an older guess land later.
    if (next === 'checking') return cancelPending();
    // Back online, or offline <-> airplane while already offline: say it at once.
    if (next === 'online' || isOfflineState(state)) {
      cancelPending();
      return set(next);
    }
    pending = next;
    // Repeated reports don't restart the wait.
    timer ??= deps.setTimer(() => {
      const settled = pending;
      timer = null;
      pending = null;
      if (settled) set(settled);
    }, OFFLINE_DEBOUNCE_MS);
  };

  const evaluate = async (read: () => Promise<NetworkReading>) => {
    const turn = ++latest;
    const [network, airplane] = await Promise.all([
      read().catch(() => null),
      deps.readAirplane().catch(() => null),
    ]);
    if (turn === latest) apply(classify(network, airplane));
  };

  return {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    onReconnect: (listener) => {
      reconnectListeners.add(listener);
      return () => void reconnectListeners.delete(listener);
    },
    networkChanged: (network) => evaluate(async () => network),
    recheck: async () => {
      await evaluate(deps.readNetwork);
      return state;
    },
  };
}
