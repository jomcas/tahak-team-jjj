import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createBackgroundStateProcessor } from '../src/modules/hike/location/backgroundState.ts';
import { createSimulatedWalk } from '../src/modules/hike/simulate/player.ts';
import { activeTrailId, descentChoices, startDescentTracker } from '../src/modules/hike/trail/descent.ts';
import { distanceM, prepareTrail, type LngLat, type PreparedTrail } from '../src/modules/hike/trail/geometry.ts';
import { trackPosition } from '../src/modules/hike/trail/progress.ts';

// A jump-off at the origin and a top about 1 km north-east, reached two ways: a straight
// line (New Trail) and a dogleg through the east (Old Trail). A third Trail tops out
// elsewhere, about 2 km away.
const JUMP_OFF: LngLat = [121.0, 14.0];
const TOP: LngLat = [121.0065, 14.0065];
function line(coordinates: LngLat[]): PreparedTrail {
  const prepared = prepareTrail(coordinates);
  assert.ok(prepared);
  return prepared;
}
const newTrail = line([JUMP_OFF, [121.003, 14.003], TOP]);
const oldTrail = line([JUMP_OFF, [121.008, 14.0], [121.009, 14.004], TOP]);
const otherPeak = line([JUMP_OFF, [121.0, 14.02]]);
const trails = [
  { id: 'new', line: newTrail },
  { id: 'old', line: oldTrail },
  { id: 'other', line: otherPeak },
];
const at = ([longitude, latitude]: LngLat) => ({ latitude, longitude });

describe('ways down', () => {
  test('offers the other Trails that share the top, not those that end elsewhere', () => {
    assert.deepEqual(descentChoices(trails, 'new').map((t) => t.id), ['old']);
    assert.deepEqual(descentChoices(trails, 'old').map((t) => t.id), ['new']);
    assert.deepEqual(descentChoices(trails, 'other'), []);
    assert.deepEqual(descentChoices(trails, 'missing'), []);
  });

  test('the chosen way down takes over only once the top is reached', () => {
    assert.equal(activeTrailId('new', 'old', false), 'new');
    assert.equal(activeTrailId('new', 'old', true), 'old');
    assert.equal(activeTrailId('new', null, true), 'new');
    assert.equal(activeTrailId('new', 'new', true), 'new');
  });

  test('a descent tracker starts on the way down, guiding to the Waypoint below', () => {
    const tracker = startDescentTracker(oldTrail);
    assert.equal(tracker.leg, 'down');
    const midway = at([121.009, 14.004]);
    const result = trackPosition(tracker, oldTrail, [
      { waypoint: { id: 'w', trailId: 'old', type: 'water', name: 'Spring', latitude: 14.0, longitude: 121.008, position: 1, distanceM: 0 } as never, alongM: 870 },
    ], { ...midway, timestamp: 1 });
    assert.ok(result);
    assert.equal(result.view.leg, 'down');
    assert.equal(result.view.next?.waypoint.name, 'Spring');
    assert.ok(result.view.progress > 0 && result.view.progress < 1);
  });
});

describe('simulated way down', () => {
  test('chosen before the top, the walk climbs the first Trail and descends the other', () => {
    const walk = createSimulatedWalk({ trail: newTrail, trailId: 'new', excursions: false, now: () => 0 });
    walk.setDescent(oldTrail, 'old');
    const end = createSimulatedWalk({ trail: newTrail, trailId: 'new', excursions: false, startFraction: 1, now: () => 0 });
    // A fresh walk at its end is back at the jump-off; so is the switched one, but via the Old Trail.
    walk.stop();
    end.stop();
    const snap = walk.getSnapshot();
    assert.equal(snap.trailId, 'old');
    assert.ok(snap.durationS > end.getSnapshot().durationS, 'the Old Trail is longer, so the walk takes longer');
  });

  test('chosen on the way down, it continues from the nearest point of the new Trail', () => {
    const walk = createSimulatedWalk({ trail: newTrail, trailId: 'new', excursions: false, startFraction: 0.75, now: () => 0 });
    walk.stop();
    const before = walk.getSnapshot();
    assert.equal(before.phase, 'down');
    walk.setDescent(oldTrail, 'old');
    walk.stop();
    const after = walk.getSnapshot();
    assert.ok(distanceM(before.position, after.position) < 1, 'no jump at the moment of switching');
    assert.equal(after.trailId, 'old');
  });
});

describe('background tracking follows the way down', () => {
  test('retarget swaps the stored Trail and restarts the Deviation check', async () => {
    const map = new Map<string, string>();
    const storage = {
      async getItem(k: string) { return map.get(k) ?? null; },
      async setItem(k: string, v: string) { map.set(k, v); },
      async removeItem(k: string) { map.delete(k); },
    };
    const processor = createBackgroundStateProcessor(storage);
    await processor.open('h1', 100, newTrail.coordinates);
    assert.equal(await processor.retarget('other-hike', oldTrail.coordinates), false);
    assert.equal(await processor.retarget('h1', oldTrail.coordinates), true);
    const state = await processor.current();
    assert.deepEqual(state?.coordinates, oldTrail.coordinates);
    // A point on the Old Trail's dogleg, far from the New Trail, is not a Deviation any more.
    const { transitions } = await processor.process('h1', [
      { ...at([121.008, 14.0]), timestamp: 200_000 },
      { ...at([121.008, 14.0]), timestamp: 260_000 },
    ]);
    assert.deepEqual(
      transitions.filter((t) => t.event !== 'progress'),
      [],
    );
  });
});
