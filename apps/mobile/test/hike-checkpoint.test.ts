// Running-Hike checkpoint tests: reproduces process kill at 1 km with Memories and
// verifies recovery, 30 s periodic cadence, immediate Memory saves, and safe clearing.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  CHECKPOINT_INTERVAL_MS,
  CHECKPOINT_KEY,
  checkpointToSavedHike,
  createRunningCheckpointStore,
  parseRunningCheckpoint,
  shouldSaveCheckpoint,
  type CheckpointStorage,
  type RunningHikeCheckpoint,
} from '../src/modules/hike/runningCheckpoint.ts';
import type { Memory } from '../src/modules/hike/memories/memory.ts';
import { prepareTrail } from '../src/modules/hike/trail/geometry.ts';
import { startTracker, trackPosition } from '../src/modules/hike/trail/progress.ts';
import { recordPosition, startRecording } from '../src/modules/hike/trail/recording.ts';

function fakeStorage(): CheckpointStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
}

function sampleMemory(id: string, distanceM: number, capturedAtMs: number): Memory {
  return {
    id,
    kind: 'photo',
    uri: `file:///data/hike-memories/hike-1000/${id}.jpg`,
    thumbnailUri: `file:///data/hike-memories/hike-1000/${id}.jpg`,
    latitude: 14.045,
    longitude: 120.805,
    capturedAtMs,
    distanceM,
    caption: 'View from ridge',
    captionAt: 'bottom',
    trailName: 'New Trail',
  };
}

describe('running Hike checkpoint (recovery after Android kill)', () => {
  test('walk 1 km with Memories, simulate force-stop, reload in a new store: <= 30 s lost and every Memory preserved', async () => {
    const storage = fakeStorage();
    const storeBeforeKill = createRunningCheckpointStore(storage);

    const startedAt = 1_700_000_000_000;
    // Straight 2 km trail heading north from (14.04, 120.80)
    const trail = prepareTrail([
      [120.8, 14.04],
      [120.8, 14.058],
    ])!;
    let recording = startRecording(startedAt);
    let tracker = startTracker();
    const memories: Memory[] = [];
    let lastSavedAt: number | null = null;

    // Walk 1.05 km in 10 s steps (~15 m per 10 s = 1.5 m/s -> 70 steps = 700 s = 1050 m).
    for (let step = 0; step <= 70; step++) {
      const ts = startedAt + step * 10_000;
      const lat = 14.04 + (step * 15) / 111_320;
      const fix = { latitude: lat, longitude: 120.8, timestamp: ts, altitudeM: 600 + step * 2 };
      const tracked = trackPosition(tracker, trail, [], fix);
      if (tracked) tracker = tracked.tracker;
      recording = recordPosition(recording, fix);

      // Capture two Memories along the way and save immediately on each Memory.
      if (step === 25 || step === 68) {
        memories.push(sampleMemory(`m-${ts}`, recording.distanceM, ts));
        await storeBeforeKill.save({
          version: 1,
          destinationId: 'batulao',
          destinationName: 'Mt. Batulao',
          trailId: 'batulao-new-trail',
          trailName: 'New Trail',
          descentTrailId: 'batulao-old-trail',
          reachedTop: false,
          simulated: false,
          startedAt,
          savedAtMs: ts,
          recording,
          tracker,
          memories: [...memories],
        });
        lastSavedAt = ts;
      } else if (shouldSaveCheckpoint(lastSavedAt, ts)) {
        await storeBeforeKill.save({
          version: 1,
          destinationId: 'batulao',
          destinationName: 'Mt. Batulao',
          trailId: 'batulao-new-trail',
          trailName: 'New Trail',
          descentTrailId: 'batulao-old-trail',
          reachedTop: false,
          simulated: false,
          startedAt,
          savedAtMs: ts,
          recording,
          tracker,
          memories: [...memories],
        });
        lastSavedAt = ts;
      }
    }

    const killTimeMs = startedAt + 70 * 10_000;
    assert.ok(recording.distanceM >= 1000, `expected >= 1 km walked, got ${recording.distanceM}`);

    // Simulate Android force-stop: brand new store instance reading the same storage.
    const storeAfterRestart = createRunningCheckpointStore(storage);
    const restored = await storeAfterRestart.load();
    assert.ok(restored, 'checkpoint must survive process restart');
    assert.equal(restored.destinationId, 'batulao');
    assert.equal(restored.trailId, 'batulao-new-trail');
    assert.equal(restored.descentTrailId, 'batulao-old-trail');
    assert.ok(
      killTimeMs - restored.savedAtMs <= CHECKPOINT_INTERVAL_MS,
      `lost ${killTimeMs - restored.savedAtMs} ms, exceeds 30 s limit`,
    );
    assert.equal(restored.memories.length, 2);
    assert.deepEqual(
      restored.memories.map((m) => m.id),
      memories.map((m) => m.id),
    );
    assert.ok(restored.recording.distanceM >= 1000);
    assert.ok(restored.recording.track.length > 10);

    // Choosing "End and save" produces a SavedHike with every Memory and the recorded track.
    const saved = checkpointToSavedHike(restored, killTimeMs);
    assert.equal(saved.simulated, false);
    assert.equal(checkpointToSavedHike({ ...restored, simulated: true }).simulated, true);
    assert.equal(parseRunningCheckpoint(JSON.stringify({ ...restored, simulated: undefined }))?.simulated, undefined);
    assert.equal(saved.id, `hike-${startedAt}`);
    assert.equal(saved.memories.length, 2);
    assert.equal(saved.recording.distanceM, restored.recording.distanceM);
  });

  test('shouldSaveCheckpoint triggers on first save and every 30 seconds thereafter', () => {
    assert.equal(CHECKPOINT_INTERVAL_MS, 30_000);
    assert.equal(shouldSaveCheckpoint(null, 1000), true);
    assert.equal(shouldSaveCheckpoint(1000, 30_999), false);
    assert.equal(shouldSaveCheckpoint(1000, 31_000), true);
  });

  test('clear removes the checkpoint even when queued behind a save', async () => {
    const storage = fakeStorage();
    const store = createRunningCheckpointStore(storage);
    const checkpoint: RunningHikeCheckpoint = {
      version: 1,
      destinationId: 'batulao',
      destinationName: 'Mt. Batulao',
      trailId: 'batulao-new-trail',
      trailName: 'New Trail',
      descentTrailId: null,
      reachedTop: false,
      simulated: false,
      startedAt: 1000,
      savedAtMs: 5000,
      recording: startRecording(1000),
      tracker: startTracker(),
      memories: [],
    };
    const savePromise = store.save(checkpoint);
    const clearPromise = store.clear();
    await Promise.all([savePromise, clearPromise]);
    assert.equal(await store.load(), null);
    assert.equal(storage.data.has(CHECKPOINT_KEY), false);
  });

  test('parseRunningCheckpoint ignores missing or corrupt JSON safely', () => {
    assert.equal(parseRunningCheckpoint(null), null);
    assert.equal(parseRunningCheckpoint('not json'), null);
    assert.equal(parseRunningCheckpoint(JSON.stringify({ version: 2 })), null);
    assert.equal(parseRunningCheckpoint(JSON.stringify({ version: 1, destinationId: '' })), null);
  });
});
