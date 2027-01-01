import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  classify,
  createConnectivityStore,
  OFFLINE_DEBOUNCE_MS,
  type NetworkReading,
} from '../src/shell/connectivityCore.ts';

const ONLINE: NetworkReading = { isConnected: true, isInternetReachable: true };
const NONE: NetworkReading = { isConnected: false, isInternetReachable: false };

function setup(initial: { network?: NetworkReading; airplane?: boolean } = {}) {
  const phone = { network: initial.network ?? ONLINE, airplane: initial.airplane ?? false };
  let now = 0;
  let timers: { callback: () => void; at: number }[] = [];
  const store = createConnectivityStore({
    readNetwork: async () => phone.network,
    readAirplane: async () => phone.airplane,
    setTimer: (callback, ms) => {
      const timer = { callback, at: now + ms };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      timers = timers.filter((other) => other !== timer);
    },
  });
  const seen: string[] = [];
  let reconnects = 0;
  store.subscribe(() => seen.push(store.getSnapshot()));
  store.onReconnect(() => (reconnects += 1));
  return {
    phone,
    store,
    seen,
    get reconnects() {
      return reconnects;
    },
    get timers() {
      return timers.length;
    },
    advance(ms: number) {
      now += ms;
      const due = timers.filter((timer) => timer.at <= now);
      timers = timers.filter((timer) => timer.at > now);
      due.forEach((timer) => timer.callback());
    },
  };
}

describe('classify', () => {
  test('working internet wins over airplane mode (airplane mode with Wi-Fi on)', () => {
    assert.equal(classify(ONLINE, true), 'online');
  });
  test('a network without internet is offline', () => {
    assert.equal(classify({ isConnected: true, isInternetReachable: false }, false), 'offline');
  });
  test('no network is offline, or airplane when airplane mode is on', () => {
    assert.equal(classify(NONE, false), 'offline');
    assert.equal(classify(NONE, null), 'offline');
    assert.equal(classify(NONE, true), 'airplane');
  });
  test('falls back to the link when reachability is unknown', () => {
    assert.equal(classify({ isConnected: true }, false), 'online');
    assert.equal(classify({ isConnected: false, isInternetReachable: null }, false), 'offline');
  });
  test('an unknown network stays unknown, even in airplane mode', () => {
    assert.equal(classify(null, true), 'checking');
    assert.equal(classify({}, true), 'checking');
  });
});

describe('connectivity store', () => {
  test('starts as checking, and an online start is instant without a reconnect', async () => {
    const t = setup();
    assert.equal(t.store.getSnapshot(), 'checking');
    assert.equal(await t.store.recheck(), 'online');
    assert.equal(t.reconnects, 0);
  });

  test('going offline waits the whole debounce', async () => {
    const t = setup();
    await t.store.recheck();
    await t.store.networkChanged(NONE);
    t.advance(OFFLINE_DEBOUNCE_MS - 1);
    assert.equal(t.store.getSnapshot(), 'online');
    t.advance(1);
    assert.equal(t.store.getSnapshot(), 'offline');
  });

  test('a cold start offline is debounced too', async () => {
    const t = setup({ network: NONE });
    assert.equal(await t.store.recheck(), 'checking');
    t.advance(OFFLINE_DEBOUNCE_MS);
    assert.equal(t.store.getSnapshot(), 'offline');
  });

  test('a short drop is never mentioned', async () => {
    const t = setup();
    await t.store.recheck();
    await t.store.networkChanged(NONE);
    t.advance(1_500);
    await t.store.networkChanged(ONLINE);
    t.advance(10_000);
    assert.deepEqual(t.seen, ['online']);
    assert.equal(t.timers, 0);
    assert.equal(t.reconnects, 0);
  });

  test('repeated offline reports do not restart the wait', async () => {
    const t = setup();
    await t.store.recheck();
    await t.store.networkChanged(NONE);
    t.advance(1_500);
    await t.store.networkChanged(NONE);
    assert.equal(t.timers, 1);
    t.advance(500);
    assert.equal(t.store.getSnapshot(), 'offline');
  });

  test('the last report decides which offline state the debounce ends in', async () => {
    const t = setup();
    await t.store.recheck();
    await t.store.networkChanged(NONE);
    t.phone.airplane = true;
    await t.store.networkChanged(NONE);
    t.advance(OFFLINE_DEBOUNCE_MS);
    assert.deepEqual(t.seen, ['online', 'airplane']);
  });

  test('reconnecting is instant and fires onReconnect once', async () => {
    const t = setup({ network: NONE });
    await t.store.recheck();
    t.advance(OFFLINE_DEBOUNCE_MS);
    await t.store.networkChanged(ONLINE);
    assert.equal(t.store.getSnapshot(), 'online');
    await t.store.networkChanged(ONLINE);
    assert.equal(t.reconnects, 1);
  });

  test('a re-check on return to the app picks up airplane mode at once', async () => {
    const t = setup({ network: NONE });
    await t.store.recheck();
    t.advance(OFFLINE_DEBOUNCE_MS);
    t.phone.airplane = true;
    assert.equal(await t.store.recheck(), 'airplane');
    t.phone.airplane = false;
    assert.equal(await t.store.recheck(), 'offline');
    assert.equal(t.reconnects, 0);
  });

  test('a failed read keeps the known state', async () => {
    const t = setup({ network: NONE });
    await t.store.recheck();
    t.advance(OFFLINE_DEBOUNCE_MS);
    await t.store.networkChanged({});
    assert.equal(t.store.getSnapshot(), 'offline');
  });

  test('a slow older reading cannot overwrite a newer one', async () => {
    let release: (network: NetworkReading) => void = () => undefined;
    const store = createConnectivityStore({
      readNetwork: () => new Promise((resolve) => (release = resolve)),
      readAirplane: async () => false,
      setTimer: (callback) => callback(),
      clearTimer: () => undefined,
    });
    const slow = store.recheck();
    await store.networkChanged(ONLINE);
    release(NONE);
    await slow;
    assert.equal(store.getSnapshot(), 'online');
  });

  test('unsubscribed listeners stay quiet', async () => {
    const t = setup();
    let calls = 0;
    t.store.subscribe(() => (calls += 1))();
    await t.store.recheck();
    assert.equal(calls, 0);
  });
});
