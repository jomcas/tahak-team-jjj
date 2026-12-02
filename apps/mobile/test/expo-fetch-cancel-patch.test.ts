import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  patchExpoFetchCancel,
  type ExpoFetchNativeModule,
  type NativeRequestCtor,
} from '../src/shell/expoFetchCancelPatch.ts';

const RELEASED_ERROR =
  "Error: Call to function 'NativeRequest.cancel' has been rejected.\n" +
  '→ Caused by: The 1st argument cannot be cast to type class expo.modules.fetch.NativeRequest (received class java.lang.Integer)\n' +
  '→ Caused by: Cannot use shared object that was already released';

describe('patchExpoFetchCancel', () => {
  test('handles missing module or class safely', () => {
    assert.equal(patchExpoFetchCancel(null), false);
    assert.equal(patchExpoFetchCancel(undefined), false);
    assert.equal(patchExpoFetchCancel({}), false);
  });

  test('patches writable prototype.cancel in place and swallows already-released rejections', async () => {
    let calls = 0;
    let mode: 'ok' | 'released' | 'other' | 'sync-released' = 'released';

    class FakeNativeRequest {
      cancel() {
        calls += 1;
        if (mode === 'released') return Promise.reject(new Error(RELEASED_ERROR));
        if (mode === 'other') return Promise.reject(new Error('network reset'));
        if (mode === 'sync-released') throw new Error(RELEASED_ERROR);
        return Promise.resolve('canceled');
      }
    }

    const mod: ExpoFetchNativeModule = { NativeRequest: FakeNativeRequest as unknown as NativeRequestCtor };
    assert.equal(patchExpoFetchCancel(mod), true);
    // Idempotent when invoked again (e.g. Fast Refresh).
    assert.equal(patchExpoFetchCancel(mod), true);

    const req = new mod.NativeRequest!();

    mode = 'released';
    assert.equal(await req.cancel(), undefined);

    mode = 'sync-released';
    assert.equal(req.cancel(), undefined);

    mode = 'ok';
    assert.equal(await req.cancel(), 'canceled');

    mode = 'other';
    await assert.rejects(async () => {
      await req.cancel();
    }, /network reset/);

    assert.equal(calls, 4);
  });

  test('falls back to subclassing when prototype.cancel is non-writable and non-configurable', async () => {
    const receivedArgs: unknown[][] = [];
    let shouldFailReleased = true;

    class LockedNativeRequest {
      constructor(...args: unknown[]) {
        receivedArgs.push(args);
      }

      start() {
        return 'started';
      }

      cancel(): unknown {
        return undefined;
      }
    }

    Object.defineProperty(LockedNativeRequest.prototype, 'cancel', {
      value() {
        if (shouldFailReleased) return Promise.reject(new Error(RELEASED_ERROR));
        return Promise.reject(new Error('unexpected failure'));
      },
      writable: false,
      configurable: false,
      enumerable: false,
    });

    const mod: ExpoFetchNativeModule = { NativeRequest: LockedNativeRequest as unknown as NativeRequestCtor };
    assert.equal(patchExpoFetchCancel(mod), true);
    assert.notEqual(mod.NativeRequest, LockedNativeRequest);
    // Idempotent: second call does not wrap a second time.
    const wrapped = mod.NativeRequest;
    assert.equal(patchExpoFetchCancel(mod), true);
    assert.equal(mod.NativeRequest, wrapped);

    const req = new mod.NativeRequest!('resp-1') as unknown as {
      start: () => string;
      cancel: () => Promise<unknown>;
    };
    assert.deepEqual(receivedArgs, [['resp-1']]);
    assert.equal(req.start(), 'started');

    shouldFailReleased = true;
    assert.equal(await req.cancel(), undefined);

    shouldFailReleased = false;
    await assert.rejects(() => req.cancel(), /unexpected failure/);
  });
});
