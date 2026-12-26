import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createManualHikeStore } from '../src/modules/profile/manualHikeStore.ts';

const input = {
  mountainId: 'apo',
  name: 'Mt. Apo',
  date: '2024-02-29',
  outcome: 'summit_reached' as const,
  note: '  With family  ',
};
test('earlier climbs survive relaunch, sort by date, and never contain a GPS track', async () => {
  let value: string | null = null;
  const storage = {
    async getItem(key: string) {
      assert.equal(key, 'tahak.hike.manual.v1');
      return value;
    },
    async setItem(_key: string, json: string) {
      value = json;
    },
  };
  const store = createManualHikeStore(storage);
  await Promise.all([
    store.add({ ...input, recording: { track: [1, 2] } } as typeof input),
    store.add({ ...input, date: '2025-01-01', outcome: 'ended_partway' }),
  ]);
  const restored = createManualHikeStore(storage);
  await restored.load();
  const [newer, older] = restored.getSnapshot();
  assert.equal(newer.outcome, 'ended_partway');
  assert.equal(older.source, 'manual');
  assert.equal(older.note, 'With family');
  assert.ok(!('recording' in older));
  await restored.remove(newer.id);
  assert.deepEqual(restored.getSnapshot(), [older]);
});
test('reject invalid dates, future dates, missing peaks, and handle disk failure', async () => {
  const store = createManualHikeStore({
    async getItem() {
      return '[null,{}]';
    },
    async setItem() {
      throw Error('full');
    },
  });
  for (const date of ['2023-02-29', '2020-13-01', '2099-10-12', 'yesterday'])
    await assert.rejects(store.add({ ...input, date }), /Invalid/);
  await assert.rejects(store.add({ ...input, mountainId: '' }), /Invalid/);
  await assert.rejects(store.add(input), /full/);
  assert.deepEqual(store.getSnapshot(), []);
});
