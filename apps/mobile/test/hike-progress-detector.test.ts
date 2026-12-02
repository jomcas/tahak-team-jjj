import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createBackgroundStateProcessor } from '../src/modules/hike/location/backgroundState.ts';
import { descentProgressTrack, startProgressTrack, stepProgress } from '../src/modules/hike/progress/progressDetector.ts';
import { jumpOffNotice, summitNotice } from '../src/modules/hike/progress/progressNotices.ts';
import { pointAlongTrail, prepareTrail, type PreparedTrail } from '../src/modules/hike/trail/geometry.ts';
import hikeStrings from '../src/modules/hike/strings.ts';

// A straight 1.1 km Trail north from the jump-off.
const trail = prepareTrail([
  [121.0, 14.0],
  [121.0, 14.01],
]) as PreparedTrail;
const along = (m: number) => pointAlongTrail(trail, m).point;

describe('progress from positions (background task)', () => {
  test('reaching the top posts the summit once', () => {
    let track = startProgressTrack();
    let all: string[] = [];
    for (const m of [0, 400, 900, trail.lengthM - 10, trail.lengthM, trail.lengthM - 5]) {
      const step = stepProgress(track, trail, along(m));
      track = step.track;
      all = all.concat(step.events);
    }
    assert.deepEqual(all, ['summit']);
  });

  test('back near the jump-off after the climb posts once; at the start it does not', () => {
    let track = startProgressTrack();
    assert.deepEqual(stepProgress(track, trail, along(0)).events, []);
    let all: string[] = [];
    for (const m of [300, 700, trail.lengthM, 600, 20, 5, 30]) {
      const step = stepProgress(track, trail, along(m));
      track = step.track;
      all = all.concat(step.events);
    }
    assert.deepEqual(all, ['summit', 'jump-off']);
  });

  test('after switching to another way down, the top counts as reached', () => {
    const track = descentProgressTrack(startProgressTrack(), trail);
    assert.equal(track.summitPosted, true);
    assert.deepEqual(stepProgress(track, trail, along(trail.lengthM - 5)).events, []);
    assert.deepEqual(stepProgress(track, trail, along(10)).events, ['jump-off']);
  });

  test('the background state hands the moments to the task with the notice text', async () => {
    const map = new Map<string, string>();
    const storage = {
      async getItem(k: string) { return map.get(k) ?? null; },
      async setItem(k: string, v: string) { map.set(k, v); },
      async removeItem(k: string) { map.delete(k); },
    };
    const s = hikeStrings.en;
    const processor = createBackgroundStateProcessor(storage);
    await processor.open('h1', 0, trail.coordinates, undefined, undefined, {
      channel: { name: s.progressChannelName, description: s.progressChannelDescription },
      summit: summitNotice(s, { summitName: 'Top', elevationM: 800, movingTime: '{time}', hasWayDownChoice: false }),
      jumpOff: jumpOffNotice(s, { jumpOffName: 'Start' }),
    });
    const fixes = [0, 500, trail.lengthM, 500, 10].map((m, i) => ({ ...along(m), timestamp: 1000 + i * 600_000 }));
    const { state, transitions } = await processor.process('h1', fixes);
    assert.deepEqual(
      transitions.filter((t) => t.event === 'progress').map((t) => (t.event === 'progress' ? t.kind : '')),
      ['summit', 'jump-off'],
    );
    assert.equal(state?.progressText?.summit.body, '800 m · {time} moving. Take a photo Memory?');
  });
});
