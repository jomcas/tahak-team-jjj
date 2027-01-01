// What the phone sends the Wear OS app, and what it accepts back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  buildWatchHike,
  MAX_WATCH_MEMBERS,
  parseWatchCommand,
  TEST_ANSWER_PATH,
  TEST_PATH,
  urgentKey,
  type WatchHikeInput,
  watchStatus,
} from '../src/modules/watch/watchState.ts';

const here = { latitude: 14.0457, longitude: 120.8029 };
const north = { latitude: 14.0478, longitude: 120.8029 };

const member = (id: string, extra: Partial<WatchHikeInput['crew'][number]> = {}): WatchHikeInput['crew'][number] => ({
  id,
  name: id,
  initials: id.slice(0, 2).toUpperCase(),
  isSelf: false,
  status: 'ok',
  position: north,
  outOfRange: false,
  relative: { kind: 'ahead', distanceM: 143 },
  ...extra,
});

const input = (extra: Partial<WatchHikeInput> = {}): WatchHikeInput => ({
  startedAt: 1000,
  simulated: false,
  view: {
    next: { waypoint: { name: 'Peak 8 campsite' }, distanceM: 618, etaS: 1490 },
    leg: 'up',
    progress: 0.561,
  },
  deviation: null,
  position: here,
  crew: [],
  ...extra,
});

const state = (hike: ReturnType<typeof buildWatchHike> | null, active = false) =>
  ({ v: 1, lang: 'en', hike, flare: { active, torch: active } }) as const;

test('a Solo Hike sends the next Waypoint, rounded as on screen', () => {
  const hike = buildWatchHike(input());
  assert.deepEqual(hike.next, { name: 'Peak 8 campsite', distanceM: 620, etaS: 1500 });
  assert.equal(hike.percent, 56);
  assert.equal(hike.group, null);
  assert.deepEqual(hike.alerts, []);
});

test('no position yet is said plainly, never shown as a distance', () => {
  const hike = buildWatchHike(input({ view: null, position: null }));
  assert.equal(hike.waiting, true);
  assert.equal(hike.next, null);
});

test('a Deviation keeps its key while the distance and direction change', () => {
  const off = (offTrailM: number, bearingToNearestDeg: number | null) =>
    buildWatchHike(input({ deviation: { startedMs: 5, toTrail: { offTrailM, bearingToNearestDeg } } }));
  assert.deepEqual(off(61, 358.9).deviation, { key: '5', offM: 60, bearing: 0 });
  assert.deepEqual(off(84, null).deviation, { key: '5', offM: 80, bearing: null });
  assert.equal(urgentKey(state(off(61, 10))), urgentKey(state(off(84, 20))));
  assert.notEqual(urgentKey(state(off(61, 10))), urgentKey(state(buildWatchHike(input()))));
});

test('the group lists the others only, and an alert outlives a lost radio link', () => {
  const hike = buildWatchHike(
    input({
      crew: [
        member('me', { isSelf: true, relative: null }),
        member('Dina', { status: 'deviation', outOfRange: true }),
        member('Ana', { status: 'flare' }),
      ],
    }),
  );
  assert.equal(hike.group?.count, 3);
  assert.deepEqual(hike.group?.members.map((m) => m.name), ['Dina', 'Ana']);
  assert.deepEqual(hike.alerts.map((a) => a.key), ['Ana:flare', 'Dina:deviation']);
  assert.deepEqual(hike.alerts[0].where, { distanceM: 230, compass: 'n' });
});

test('an alert from beyond the short list is still sent', () => {
  const crew = Array.from({ length: 12 }, (_, i) => member(`m${i}`));
  crew.push(member('Last', { status: 'flare', position: null }));
  const hike = buildWatchHike(input({ crew }));
  assert.equal(hike.group?.members.length, MAX_WATCH_MEMBERS);
  assert.deepEqual(hike.alerts, [{ key: 'Last:flare', type: 'flare', name: 'Last', where: null }]);
});

test('the Flare and the end of a Hike are urgent; walking on is not', () => {
  const a = buildWatchHike(input());
  const b = { ...a, percent: 57 };
  assert.equal(urgentKey(state(a)), urgentKey(state(b)));
  assert.notEqual(urgentKey(state(a)), urgentKey(state(a, true)));
  assert.notEqual(urgentKey(state(a)), urgentKey(state(null)));
});

test('the watch app reads exactly this shape (its tests use the same file)', () => {
  const fixture = new URL('../../watch/app/src/test/resources/phone-state.json', import.meta.url);
  const hike = buildWatchHike(
    input({
      deviation: { startedMs: 5, toTrail: { offTrailM: 61, bearingToNearestDeg: 44 } },
      crew: [
        member('me', { isSelf: true, relative: null }),
        member('Ana', { status: 'flare' }),
        member('Dina', { outOfRange: true, relative: { kind: 'direction', distanceM: 1240, compass: 'sw' } }),
      ],
    }),
  );
  const sent = { v: 1, lang: 'fil', hike, flare: { active: false, torch: false }, at: 1234 };
  assert.deepEqual(JSON.parse(readFileSync(fixture, 'utf8')), sent);
});

test('only the two known commands do anything', () => {
  assert.equal(parseWatchCommand('/tahak/flare/fire'), 'flare-fire');
  assert.equal(parseWatchCommand('/tahak/flare/stop'), 'flare-stop');
  assert.equal(parseWatchCommand('/tahak/flare'), null);
});

test('the link shows the watch that got furthest', () => {
  const bare = { name: 'Old watch', near: true, app: false };
  const away = { name: 'Galaxy Watch6', near: false, app: true };
  assert.deepEqual(watchStatus([]), { step: 'none', name: null });
  assert.deepEqual(watchStatus([bare]), { step: 'no-app', name: 'Old watch' });
  assert.deepEqual(watchStatus([bare, away]), { step: 'away', name: 'Galaxy Watch6' });
  assert.deepEqual(watchStatus([bare, { ...away, near: true }]), { step: 'linked', name: 'Galaxy Watch6' });
  assert.deepEqual(watchStatus([{ ...away, name: ' ' }]), { step: 'away', name: null });
});

test('the test paths are the ones the watch app uses, and never a Flare', () => {
  const kotlin = readFileSync(
    new URL('../../watch/app/src/main/java/com/tahak/watch/PhoneLink.kt', import.meta.url),
    'utf8',
  );
  for (const path of [TEST_PATH, TEST_ANSWER_PATH]) {
    assert.ok(kotlin.includes(`"${path}"`), path);
    assert.equal(parseWatchCommand(path), null);
  }
});
