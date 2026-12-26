import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trailStars } from '../src/modules/stars/formula.ts';
import { eligibleStars, type Completion } from '../src/modules/stars/eligibility.ts';
import { createStarsStore } from '../src/modules/stars/starsStore.ts';
import { landscape, progress } from '../src/modules/stars/progress.ts';

test('effort uses one-way distance plus four times ascent, with inclusive 4 km steps', () => {
  for (const [distance, ascent, expected] of [
    [-1, -1, 1],
    [4000, null, 1],
    [4001, undefined, 2],
    [3392, 380, 2],
    [7425, 553, 3],
    [12000, 1, 4],
    [16001, 0, 5],
    [45000, 5000, 5],
  ] as const)
    assert.equal(trailStars(distance, ascent), expected);
});

const hike: Completion = {
  id: 'one',
  destinationId: 'pulag',
  trailId: 'ambangeg',
  simulated: false,
  ending: 'summit_reached',
  outboundM: 6000,
  recording: { track: [{}, {}], distanceM: 6000, elevationGainM: 500 },
  endedAtMs: 1,
};
const trail = { distanceM: 7500, ascentM: 553, closed: false };
test('a GPS summit needs 80% outbound coverage, while summit and back qualifies directly', () => {
  assert.equal(eligibleStars(hike, trail), 3);
  assert.equal(eligibleStars({ ...hike, outboundM: 5999 }, trail), 0);
  assert.equal(eligibleStars({ ...hike, outboundM: undefined }, trail), 0);
  assert.equal(eligibleStars({ ...hike, outboundM: undefined, ending: 'summit_and_back' }, trail), 3);
});
test('simulated, manual, unknown, partial, closed and sparse recordings cannot earn', () => {
  for (const change of [
    { simulated: true },
    { simulated: undefined },
    { ending: 'ended_partway' as const },
    { ending: undefined },
    { recording: { ...hike.recording, track: [{}] } },
  ])
    assert.equal(eligibleStars({ ...hike, ...change }, trail), 0);
  assert.equal(eligibleStars({ source: 'manual' }, trail), 0);
  assert.equal(eligibleStars(hike, { ...trail, closed: true }), 0);
});

test('concurrent saves award once per destination and trail, independent of history and media', async () => {
  let data: string | null = null;
  const storage = {
    async getItem(key: string) {
      assert.equal(key, 'tahak.stars.v1');
      return data;
    },
    async setItem(_key: string, value: string) {
      data = value;
    },
  };
  const store = createStarsStore(storage);
  assert.deepEqual(await Promise.all([store.award(hike, trail), store.award({ ...hike, id: 'two' }, trail)]), [3, 0]);
  assert.equal(await store.award({ ...hike, id: 'three', trailId: 'akiki' }, trail), 3);
  assert.equal(await store.award({ ...hike, id: 'four', destinationId: 'other' }, trail), 3);
  assert.equal(await store.award({ ...hike, id: 'five', trailId: 'fake', simulated: true }, trail), 0);
  const restored = createStarsStore(storage);
  await restored.load();
  assert.equal(Object.keys(restored.getSnapshot()).length, 3);
  assert.equal(restored.getSnapshot()['pulag:ambangeg'].hikeId, 'one');
  assert.equal(await restored.award(hike, trail), 0);
});
test('a failed award write is retryable and never appears as earned', async () => {
  let fail = true;
  const store = createStarsStore({
    async getItem() {
      return null;
    },
    async setItem() {
      if (fail) throw Error('disk');
    },
  });
  await assert.rejects(store.award(hike, trail));
  assert.deepEqual(store.getSnapshot(), {});
  fail = false;
  assert.equal(await store.award(hike, trail), 3);
});

test('landscape ranks and next thresholds are inclusive', () => {
  assert.deepEqual(
    [0, 1, 5, 6, 14, 15, 35, 36, 90].map((n) => landscape(n).rank),
    ['foothills', 'forest', 'forest', 'grassland', 'grassland', 'ridge', 'ridge', 'clouds', 'clouds'],
  );
  assert.deepEqual(
    [0, 1, 6, 15, 36].map((n) => landscape(n).next),
    [1, 6, 15, 36, null],
  );
});
test('repeats and partial walks add GPS totals, unique peaks and manual summits stay separate', () => {
  const mountains = ['pulag', 'a', 'b', 'c', 'd', 'e'].map((id, i) => ({
    id,
    destinationId: id,
    region: i < 3 ? 'Cordillera Administrative Region' : 'Other',
    islandGroup: i < 3 ? 'Luzon' : i === 3 ? 'Visayas' : 'Mindanao',
    elevationM: i ? 1000 : 2922,
    level: 'trail',
  }));
  const awards = Object.fromEntries(
    mountains
      .slice(0, 5)
      .map(({ id }) => [id + ':t', { destinationId: id, hikeId: id, value: 3 as const, earnedAtMs: 1 }]),
  );
  const p = progress(
    awards,
    [
      hike,
      hike,
      { ...hike, ending: 'ended_partway', returnedToStart: true },
      { ...hike, ending: 'summit_and_back', beforeDark: true },
      { ...hike, simulated: true },
      { ...hike, simulated: undefined },
    ],
    mountains,
    [
      { mountainId: 'e', outcome: 'summit_reached' },
      { mountainId: 'd', outcome: 'summit_reached' },
    ],
  );
  assert.equal(p.distanceM, 24000);
  assert.equal(p.gainM, 2000);
  assert.equal(p.total, 15);
  assert.equal(p.peaks, 5);
  assert.equal(p.hikes, 4);
  assert.deepEqual(
    p.regions.map((r) => [r.gps, r.manual, r.count]),
    [
      [3, 0, 3],
      [2, 1, 3],
    ],
  );
  assert.deepEqual(p.milestones, {
    firstSummit: true,
    goodCall: true,
    beforeDark: true,
    high: true,
    cordillera: true,
    islands: true,
  });
});
test('a partial recording alone proves neither a safe return nor a summit', () => {
  const p = progress(
    {},
    [
      { ...hike, ending: 'ended_partway' },
      { ...hike, ending: 'summit_and_back', beforeDark: true, simulated: true },
    ],
    [],
    [],
  );
  assert.equal(p.peaks, 0);
  assert.ok(Object.values(p.milestones).every((v) => !v));
});

test('multiple trails on one mountain count as one peak and cannot earn Cordillera 3', () => {
  const awards = Object.fromEntries(
    ['a', 'b', 'c'].map((t) => ['pulag:' + t, { destinationId: 'pulag', value: 2 as const, hikeId: t, earnedAtMs: 1 }]),
  );
  const directory = [
    {
      id: 'pulag',
      destinationId: 'pulag',
      level: 'trail',
      elevationM: 2000,
      islandGroup: 'Luzon',
      region: 'Cordillera Administrative Region',
    },
  ];
  const stats = progress(awards, [], directory, [{ mountainId: 'pulag', outcome: 'summit_reached' }]);
  assert.equal(stats.total, 6);
  assert.equal(stats.peaks, 1);
  assert.equal(stats.regions[0].gps, 1);
  assert.equal(stats.regions[0].manual, 0);
  assert.equal(stats.milestones.high, false);
  assert.equal(stats.milestones.cordillera, false);
  assert.equal(stats.milestones.islands, false);
  assert.equal(stats.milestones.firstSummit, true);
});

test('unverified recordings and manual climbs cannot trigger safety milestones', () => {
  const stats = progress(
    {},
    [
      { ...hike, simulated: undefined, ending: 'ended_partway', returnedToStart: true },
      { ...hike, simulated: true, ending: 'summit_and_back', beforeDark: true },
    ],
    [],
    [{ mountainId: 'pulag', outcome: 'summit_reached' }],
  );
  assert.equal(stats.distanceM, 0);
  assert.equal(stats.gainM, 0);
  assert.equal(stats.total, 0);
  assert.ok(!Object.values(stats.milestones).some(Boolean));
});
