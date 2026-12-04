import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAccuracyPrompt, type WatchOptions } from '../src/modules/hike/location/accuracyPrompt.ts';

test('asks with the dialog only on the first watch', async () => {
  const prompt = createAccuracyPrompt();
  const calls: boolean[] = [];
  const start = async (options: WatchOptions) => {
    calls.push(options.mayShowUserSettingsDialog);
    return 'watch';
  };
  assert.equal(await prompt.watch(start), 'watch');
  await prompt.watch(start);
  await prompt.watch(start);
  assert.deepEqual(calls, [true, false, false]);
});

test('a declined dialog still starts the watch, without asking again', async () => {
  const prompt = createAccuracyPrompt();
  const calls: boolean[] = [];
  const start = async (options: WatchOptions) => {
    calls.push(options.mayShowUserSettingsDialog);
    if (options.mayShowUserSettingsDialog) throw new Error('Location settings are not satisfied');
    return 'watch';
  };
  assert.equal(await prompt.watch(start), 'watch');
  assert.equal(await prompt.watch(start), 'watch');
  assert.deepEqual(calls, [true, false, false]);
});

test('a watch that fails without the dialog still fails', async () => {
  const prompt = createAccuracyPrompt();
  await prompt.watch(async () => 'watch');
  await assert.rejects(prompt.watch(async () => { throw new Error('no permission'); }), /no permission/);
});
