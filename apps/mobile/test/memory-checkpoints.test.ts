import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createBackgroundStateProcessor } from '../src/modules/hike/location/backgroundState.ts';
import {
  checkpointCovered,
  descentMemoryTrack,
  memoryCheckpoints,
  startMemoryTrack,
  stepMemoryTrack,
  type MemoryCheckpoint,
} from '../src/modules/hike/memories/checkpoints.ts';
import { checkpointTitle, memoryNotice } from '../src/modules/hike/progress/progressNotices.ts';
import hikeStrings from '../src/modules/hike/strings.ts';
import { pointAlongTrail, prepareTrail, type PreparedTrail } from '../src/modules/hike/trail/geometry.ts';
import type { PlacedWaypoint } from '../src/modules/hike/trail/progress.ts';

const straight = (toLat: number) => prepareTrail([[121, 14], [121, toLat]]) as PreparedTrail;
const trail = straight(14.04); // about 4.4 km
const short = straight(14.01); // about 1.1 km
const at = (m: number, line = trail) => pointAlongTrail(line, m).point;

function place(type: PlacedWaypoint['waypoint']['type'], alongM: number, line = trail): PlacedWaypoint {
  const id = `${type}-${Math.round(alongM)}`;
  return {
    alongM,
    waypoint: { id, trailId: 't', type, name: id, position: 0, distanceM: alongM, ...at(alongM, line) } as PlacedWaypoint['waypoint'],
  };
}
const ends = (line = trail) => [place('jump_off', 0, line), place('summit', line.lengthM, line)];

/** Walks the positions, returning which checkpoint was being suggested at each. */
function walk(stops: MemoryCheckpoint[], metres: number[], options: { blockedAt?: number[]; stepS?: number } = {}) {
  let track = startMemoryTrack();
  return metres.map((m, i) => {
    const position = { ...at(m), timestamp: i * (options.stepS ?? 10) * 1000 };
    track = stepMemoryTrack(track, trail, stops, position, options.blockedAt?.includes(i) ?? false);
    return track.active?.id ?? null;
  });
}

describe('where a Memory is suggested', () => {
  test('campsites and water sources, not the jump-off or the summit', () => {
    const stops = memoryCheckpoints(trail, [...ends(), place('water', 1000), place('campsite', 2000)]);
    assert.deepEqual(stops.map((stop) => stop.kind), ['water', 'campsite']);
  });

  test('halfway only on Trails of 3 km or more with neither', () => {
    const [half, ...rest] = memoryCheckpoints(trail, ends());
    assert.equal(half.kind, 'halfway');
    assert.ok(Math.abs(half.alongM - trail.lengthM / 2) < 1);
    assert.equal(rest.length, 0);
    assert.deepEqual(memoryCheckpoints(short, ends(short)), []);
  });

  test('not right beside the jump-off or the summit', () => {
    const stops = memoryCheckpoints(trail, [...ends(), place('water', 40), place('campsite', trail.lengthM - 50)]);
    assert.deepEqual(stops, []);
  });
});

describe('when it is suggested', () => {
  const stops = memoryCheckpoints(trail, [...ends(), place('campsite', 1000)]);
  const id = stops[0].id;

  test('on arrival, until 100 m on, and not again on the way down', () => {
    assert.deepEqual(walk(stops, [900, 990, 1050, 1099, 1110, 1050, 1000, 950]), [null, id, id, id, null, null, null, null]);
  });

  test('also when the positions step over the checkpoint, but not after a GPS gap', () => {
    assert.deepEqual(walk(stops, [960, 1040]), [null, id]);
    assert.deepEqual(walk(stops, [500, 1500]), [null, null]);
  });

  test('when the hiker stops right at it, on a finely drawn Trail', () => {
    const fine = prepareTrail(Array.from({ length: 441 }, (_, i) => [121, 14 + i * 0.00009])) as PreparedTrail;
    const [camp] = memoryCheckpoints(fine, [...ends(fine), place('campsite', 1000, fine)]);
    for (const stepM of [3, 8, 20]) {
      for (const stopM of [985, 995, 1000, 1005]) {
        let track = startMemoryTrack();
        const metres = [];
        for (let m = 700; m < stopM; m += stepM) metres.push(m);
        metres.push(stopM, stopM);
        metres.forEach((m, i) => {
          track = stepMemoryTrack(track, fine, [camp], { ...at(m, fine), timestamp: i * 1000 }, false);
        });
        assert.equal(track.active?.id, camp.id, `steps of ${stepM} m, stopped at ${stopM} m`);
      }
    }
  });

  test('it goes away after 2 minutes at the same spot', () => {
    assert.deepEqual(walk(stops, [1000, 1000, 1000, 1000], { stepS: 50 }), [id, id, id, null]);
  });

  test('not while someone needs help; it can ask once that is over', () => {
    assert.deepEqual(walk(stops, [1000, 1005, 1008], { blockedAt: [0, 1] }), [null, null, id]);
  });

  test('not from off the Trail', () => {
    const beside = { ...at(1000), timestamp: 0 };
    beside.longitude += 0.0006; // about 65 m east
    assert.equal(stepMemoryTrack(startMemoryTrack(), trail, stops, beside, false).active, null);
  });

  test('a campsite and its water source side by side ask once', () => {
    const pair = memoryCheckpoints(trail, [...ends(), place('campsite', 1000), place('water', 1060)]);
    assert.deepEqual(new Set(walk(pair, [1000, 1060, 1120])), new Set([pair[0].id, null]));
  });

  test('halfway is asked only on the way up', () => {
    const half = memoryCheckpoints(trail, ends());
    const m = half[0].alongM;
    assert.deepEqual(walk(half, [m + 50, m]), [null, null]);
    assert.deepEqual(walk(half, [m - 50, m]), [null, 'halfway']);
  });

  test('a restored Hike skips what it already passed; another way down keeps what was asked', () => {
    const restored = startMemoryTrack(stops, 1500);
    assert.deepEqual(restored.asked, [id]);
    const down = descentMemoryTrack(restored, trail);
    assert.deepEqual(down, { lastAlongM: trail.lengthM, asked: [id], active: null });
  });

  test('a Memory already taken there covers it', () => {
    assert.equal(checkpointCovered(stops[0], [at(1050)]), true);
    assert.equal(checkpointCovered(stops[0], [at(1300)]), false);
  });
});

describe('what it says', () => {
  test('names the place, or the kind when the map has no name for it', () => {
    const s = hikeStrings.en;
    assert.equal(checkpointTitle(s, { kind: 'campsite', name: 'Peak 8' }), 'You’re at Peak 8');
    assert.equal(checkpointTitle(s, { kind: 'water', name: 'Water source' }), 'You’re at a water source');
    assert.equal(checkpointTitle(s, { kind: 'campsite', name: 'Campsite' }), 'You’re at a campsite');
    assert.equal(checkpointTitle(s, { kind: 'halfway', name: null }), 'You’re halfway up');
    assert.equal(memoryNotice(s, { kind: 'halfway', name: null }).action, 'camera');
  });
});

describe('with the screen off (background task)', () => {
  const s = hikeStrings.en;
  const stops = memoryCheckpoints(trail, [...ends(), place('campsite', 1000)]).map((stop) => ({ ...stop, notice: memoryNotice(s, stop) }));
  async function hike() {
    const map = new Map<string, string>();
    const processor = createBackgroundStateProcessor({
      async getItem(k: string) { return map.get(k) ?? null; },
      async setItem(k: string, v: string) { map.set(k, v); },
      async removeItem(k: string) { map.delete(k); },
    });
    await processor.open('h', 0, trail.coordinates, undefined, undefined, undefined, { channel: { name: 'n', description: 'd' }, stops });
    return processor;
  }
  const fix = (m: number, timestamp: number) => ({ ...at(m), timestamp });

  test('reports the checkpoint once, then that it is over', async () => {
    const processor = await hike();
    const first = await processor.process('h', [fix(950, 1000), fix(1000, 2000)]);
    assert.deepEqual(first.transitions.map((t) => t.event), ['memory']);
    const second = await processor.process('h', [fix(1050, 3000), fix(1150, 4000), fix(1000, 5000)]);
    assert.deepEqual(second.transitions.map((t) => t.event), ['memory-over']);
  });

  test('stays quiet while someone needs help', async () => {
    const processor = await hike();
    assert.deepEqual((await processor.process('h', [fix(1000, 1000)], true)).transitions, []);
  });
});
