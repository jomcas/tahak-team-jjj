// Keeps the Wear OS app up to date and carries out what it asks. Kept outside React, like the
// Flare it controls. Works over the watch's Bluetooth link, never the internet (ADR 0002).
//
// The watch decides whether the phone is reachable by pinging it. The native module answers
// with the last state, so a resting hiker (who causes no updates) does not look disconnected.

import tahakWatch from '../../../modules/tahak-watch';
import { fireFlare, flareStore, openFlareScreen, stopFlare } from '../flare';
import {
  MIN_SEND_MS,
  parseWatchCommand,
  TEST_ANSWER_PATH,
  TEST_PATH,
  urgentKey,
  WATCH_STATE_VERSION,
  type WatchHike,
  type WatchState,
} from './watchState';

/** How long the watch has to answer a test. */
const TEST_MS = 6000;

let hike: WatchHike | null = null;
let lang: WatchState['lang'] = 'en';
let lastBody = '';
let lastUrgent = '';
let lastSentAt = 0;
let trailing: ReturnType<typeof setTimeout> | null = null;

function send() {
  if (!tahakWatch) return;
  const body = { v: WATCH_STATE_VERSION, lang, hike, flare: flareStore.getSnapshot() } as const;
  const text = JSON.stringify(body);
  if (text === lastBody) return;
  const urgent = urgentKey(body);
  const now = Date.now();
  const wait = lastSentAt + MIN_SEND_MS - now;
  if (urgent === lastUrgent && wait > 0 && wait <= MIN_SEND_MS) {
    trailing ??= setTimeout(() => {
      trailing = null;
      send();
    }, wait);
    return;
  }
  if (trailing) clearTimeout(trailing);
  trailing = null;
  lastBody = text;
  lastUrgent = urgent;
  lastSentAt = now;
  const state: WatchState = { ...body, at: now };
  try {
    tahakWatch.publish(JSON.stringify(state));
  } catch {
    // No Play services or no watch: the phone's own alarms do not depend on it.
  }
}

/** The app's language, which the watch follows. Set at launch, before any Hike. */
export function setWatchLanguage(language: WatchState['lang']): void {
  lang = language;
  send();
}

/** Makes the watch shake. True only once the watch itself has answered. */
export function testWatch(): Promise<boolean> {
  const native = tahakWatch;
  if (!native) return Promise.resolve(false);
  return new Promise((resolve) => {
    const finish = (answered: boolean) => {
      clearTimeout(timer);
      answers.remove();
      resolve(answered);
    };
    const answers = native.addListener('onCommand', ({ path }) => {
      if (path === TEST_ANSWER_PATH) finish(true);
    });
    const timer = setTimeout(() => finish(false), TEST_MS);
    native.send(TEST_PATH).then(
      (sent) => {
        if (!sent) finish(false);
      },
      () => finish(false),
    );
  });
}

/** The running Hike for the watch, or null when none is running. */
export function publishWatchHike(next: WatchHike | null, language: WatchState['lang'] = lang): void {
  hike = next;
  lang = language;
  send();
}

// Kept on globalThis so a Fast Refresh replaces the listeners instead of adding more.
type LinkGlobals = { tahakWatchStop?: () => void };
const linkGlobals = globalThis as LinkGlobals;

/** Listens for the watch and for the Flare. Call once when the app starts. */
export function startWatchLink(): void {
  if (!tahakWatch) return;
  linkGlobals.tahakWatchStop?.();
  const commands = tahakWatch.addListener('onCommand', ({ path }) => {
    if (path === TEST_ANSWER_PATH) return; // testWatch waits for it.
    const command = parseWatchCommand(path);
    console.log(`[watch] ${command ?? `ignored ${path}`}`);
    if (command === 'flare-fire') {
      // The hold happened on the watch (ADR 0004). Show the Flare screen too, so whoever picks
      // up the phone sees Stop Flare, and the screen strobes.
      fireFlare();
      openFlareScreen();
    } else if (command === 'flare-stop') {
      stopFlare();
    }
  });
  const unsubscribe = flareStore.subscribe(send);
  linkGlobals.tahakWatchStop = () => {
    commands.remove();
    unsubscribe();
  };
  send();
}
