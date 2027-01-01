// What the phone tells the Wear OS app (apps/watch) during a Hike. Pure, tested under plain Node.
//
// The phone does all the work (GPS, Deviation, Group Hike); the watch only shows this one JSON
// object and sends back "fire the Flare" or "stop the Flare". apps/watch/.../WatchState.kt reads
// the same fields: change both together, and raise WATCH_STATE_VERSION if an old watch app could
// misread the new shape.

import { compassPoint, type CompassPoint } from '../hike/deviation/direction.ts';
import { bearingDeg, distanceM } from '../hike/trail/geometry.ts';

export const WATCH_STATE_VERSION = 1;
/** The watch's list is short; whoever is left out still raises an alert. */
export const MAX_WATCH_MEMBERS = 8;
/** Changes that are not alarms are sent at most this often. */
export const MIN_SEND_MS = 1000;

type LatLon = { latitude: number; longitude: number };

export type WatchRelative =
  | { kind: 'ahead' | 'behind'; distanceM: number }
  | { kind: 'direction'; distanceM: number; compass: CompassPoint };

export type WatchMember = {
  name: string;
  initials: string;
  relative: WatchRelative | null;
  away: boolean;
  status: 'ok' | 'deviation' | 'flare';
};

/** A group member in a Deviation or a Flare. `key` changes when it is a different incident. */
export type WatchAlert = {
  key: string;
  type: 'deviation' | 'flare';
  name: string;
  where: { distanceM: number; compass: CompassPoint } | null;
};

export type WatchHike = {
  id: string;
  simulated: boolean;
  /** No position yet, so there is nothing to show but that. */
  waiting: boolean;
  next: { name: string; distanceM: number; etaS: number } | null;
  leg: 'up' | 'down';
  /** 0 to 100. */
  percent: number;
  deviation: { key: string; offM: number; bearing: number | null } | null;
  group: { count: number; members: WatchMember[] } | null;
  alerts: WatchAlert[];
};

export type WatchState = {
  v: typeof WATCH_STATE_VERSION;
  /** When the phone sent it, on the phone's clock: the watch keeps the newest. */
  at: number;
  lang: 'en' | 'fil';
  hike: WatchHike | null;
  flare: { active: boolean; torch: boolean };
};

export type WatchHikeInput = {
  startedAt: number;
  simulated: boolean;
  view: {
    next: { waypoint: { name: string }; distanceM: number; etaS: number } | null;
    leg: 'up' | 'down';
    progress: number;
  } | null;
  deviation: { startedMs: number; toTrail: { offTrailM: number; bearingToNearestDeg: number | null } } | null;
  position: LatLon | null;
  crew: readonly {
    id: string;
    name: string;
    initials: string;
    isSelf: boolean;
    status: 'ok' | 'deviation' | 'flare';
    position: LatLon | null;
    outOfRange: boolean;
    relative: WatchRelative | null;
  }[];
};

const round10 = (metres: number) => (metres < 995 ? Math.round(metres / 10) * 10 : Math.round(metres / 100) * 100);

function roundRelative(relative: WatchRelative | null): WatchRelative | null {
  return relative && { ...relative, distanceM: round10(relative.distanceM) };
}

/** The Hike as the watch shows it, rounded as on screen so tiny moves send nothing. */
export function buildWatchHike(input: WatchHikeInput): WatchHike {
  const { view, deviation, position, crew } = input;
  const others = crew.filter((row) => !row.isSelf);
  const alerting = others.filter((row) => row.status !== 'ok');
  return {
    id: String(input.startedAt),
    simulated: input.simulated,
    waiting: view === null,
    next: view?.next
      ? {
          name: view.next.waypoint.name,
          distanceM: round10(view.next.distanceM),
          etaS: Math.ceil(Math.max(0, view.next.etaS) / 60) * 60,
        }
      : null,
    leg: view?.leg ?? 'up',
    percent: Math.round(Math.min(1, Math.max(0, view?.progress ?? 0)) * 100),
    deviation: deviation && {
      key: String(deviation.startedMs),
      offM: round10(deviation.toTrail.offTrailM),
      bearing:
        deviation.toTrail.bearingToNearestDeg === null
          ? null
          : (Math.round(deviation.toTrail.bearingToNearestDeg / 5) * 5 + 360) % 360,
    },
    group:
      others.length === 0
        ? null
        : {
            count: crew.length,
            members: others.slice(0, MAX_WATCH_MEMBERS).map((row) => ({
              name: row.name,
              initials: row.initials,
              relative: roundRelative(row.relative),
              away: row.outOfRange,
              status: row.status,
            })),
          },
    // Flares first: the watch shows one alert at a time.
    alerts: [...alerting]
      .sort((a, b) => Number(b.status === 'flare') - Number(a.status === 'flare'))
      .map((row) => ({
        key: `${row.id}:${row.status}`,
        type: row.status === 'flare' ? ('flare' as const) : ('deviation' as const),
        name: row.name,
        where:
          position && row.position
            ? {
                distanceM: round10(distanceM(position, row.position)),
                compass: compassPoint(bearingDeg(position, row.position)),
              }
            : null,
      })),
  };
}

/** What must reach the wrist at once: alarms starting or ending, the Flare, the Hike itself. */
export function urgentKey(state: Omit<WatchState, 'at'>): string {
  const { hike, flare } = state;
  return JSON.stringify([hike?.id, hike?.deviation?.key, hike?.alerts.map((alert) => alert.key), flare.active]);
}

export type WatchCommand = 'flare-fire' | 'flare-stop';

/** A message from the watch, or null for anything this version does not know. */
export function parseWatchCommand(path: string): WatchCommand | null {
  if (path === '/tahak/flare/fire') return 'flare-fire';
  if (path === '/tahak/flare/stop') return 'flare-stop';
  return null;
}

/** "Shake, so I know you are there", and the watch's answer. Same paths in PhoneLink.kt. */
export const TEST_PATH = '/tahak/test';
export const TEST_ANSWER_PATH = '/tahak/test/ok';

/** How far the link has got. Each step needs the ones before it. */
export type WatchStep = 'none' | 'no-app' | 'away' | 'linked';
export type WatchStatus = { step: WatchStep; name: string | null };

/** Sums up the watches the phone knows; with more than one, the one that got furthest. */
export function watchStatus(nodes: readonly { name: string; near: boolean; app: boolean }[]): WatchStatus {
  const of = (step: WatchStep, match: (node: (typeof nodes)[number]) => boolean): WatchStatus | null => {
    const node = nodes.find(match);
    return node ? { step, name: node.name.trim() || null } : null;
  };
  return (
    of('linked', (node) => node.app && node.near) ??
    of('away', (node) => node.app) ??
    of('no-app', () => true) ?? { step: 'none', name: null }
  );
}
