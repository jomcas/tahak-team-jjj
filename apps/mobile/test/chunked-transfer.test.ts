// The parallel range download for model files: ranges run at once but land on disk in order,
// so the .part file is always a prefix; pause keeps what is on disk; a range is retried.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createChunkedTransfer } from '../src/modules/assistant-model/chunkedTransfer.ts';

const byteAt = (i: number) => i % 251;
const range = (start: number, end: number) => Uint8Array.from({ length: end - start + 1 }, (_, k) => byteAt(start + k));

/** Each range waits until the test releases it, so the test controls the arrival order. */
function fakeNetwork() {
  const requests: { start: number; end: number; resolve: () => void; reject: (e: Error) => void; signal: AbortSignal }[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const fetchRange = (_url: string, start: number, end: number, signal: AbortSignal) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    return new Promise<Uint8Array>((resolve, reject) => {
      const done = () => (inFlight -= 1);
      requests.push({
        start,
        end,
        signal,
        resolve: () => (done(), resolve(range(start, end))),
        reject: (e) => (done(), reject(e)),
      });
      signal.addEventListener('abort', () => (done(), reject(new Error('aborted'))));
    });
  };
  return { requests, fetchRange, maxInFlight: () => maxInFlight };
}

function fakeFile(initial: number[] = []) {
  const bytes = [...initial];
  let closed = 0;
  return {
    bytes,
    append: (chunk: Uint8Array) => bytes.push(...chunk),
    close: () => (closed += 1),
    closed: () => closed,
  };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('chunked transfer', () => {
  test('fetches ranges in parallel and appends them in order', async () => {
    const net = fakeNetwork();
    const file = fakeFile();
    const progress: number[] = [];
    const transfer = createChunkedTransfer({
      url: 'u',
      fromByte: 0,
      totalBytes: 100,
      chunkBytes: 30,
      concurrency: 3,
      fetchRange: net.fetchRange,
      append: file.append,
      close: file.close,
      onProgress: (n) => progress.push(n),
    });
    await tick();
    assert.deepEqual(net.requests.map((r) => [r.start, r.end]), [[0, 29], [30, 59], [60, 89]]);
    // Later ranges arrive first: nothing is written until the first one lands.
    net.requests[2].resolve();
    net.requests[1].resolve();
    await tick();
    assert.equal(file.bytes.length, 0);
    net.requests[0].resolve();
    await tick();
    assert.deepEqual(net.requests.at(-1)!.start, 90);
    net.requests.at(-1)!.resolve();
    assert.equal(await transfer.result, 'done');
    assert.deepEqual(file.bytes, [...range(0, 99)]);
    assert.deepEqual(progress, [30, 60, 90, 100]);
    assert.equal(net.maxInFlight(), 3);
    assert.equal(file.closed(), 1);
  });

  test('resumes from fromByte', async () => {
    const net = fakeNetwork();
    const file = fakeFile([...range(0, 39)]);
    const transfer = createChunkedTransfer({
      url: 'u',
      fromByte: 40,
      totalBytes: 50,
      chunkBytes: 30,
      fetchRange: net.fetchRange,
      append: file.append,
      onProgress: () => {},
    });
    await tick();
    assert.deepEqual(net.requests.map((r) => [r.start, r.end]), [[40, 49]]);
    net.requests[0].resolve();
    assert.equal(await transfer.result, 'done');
    assert.deepEqual(file.bytes, [...range(0, 49)]);
  });

  test('pause keeps the in-order prefix and aborts the rest', async () => {
    const net = fakeNetwork();
    const file = fakeFile();
    const transfer = createChunkedTransfer({
      url: 'u',
      fromByte: 0,
      totalBytes: 100,
      chunkBytes: 10,
      concurrency: 4,
      fetchRange: net.fetchRange,
      append: file.append,
      close: file.close,
      onProgress: () => {},
    });
    await tick();
    net.requests[0].resolve();
    net.requests[2].resolve(); // arrived, but behind the missing second range
    await tick();
    transfer.pause();
    assert.equal(await transfer.result, 'paused');
    assert.deepEqual(file.bytes, [...range(0, 9)]);
    assert.ok(net.requests.every((r) => r.signal.aborted));
    assert.equal(file.closed(), 1);
  });

  test('retries a failed range, then fails the transfer', async () => {
    const net = fakeNetwork();
    const file = fakeFile();
    const transfer = createChunkedTransfer({
      url: 'u',
      fromByte: 0,
      totalBytes: 10,
      chunkBytes: 10,
      retries: 1,
      fetchRange: net.fetchRange,
      append: file.append,
      onProgress: () => {},
    });
    await tick();
    net.requests[0].reject(new Error('reset'));
    await tick();
    assert.equal(net.requests.length, 2);
    net.requests[1].reject(new Error('reset again'));
    await assert.rejects(transfer.result, /reset again/);
    assert.deepEqual(file.bytes, []);
  });

  test('rejects a range of the wrong length', async () => {
    const transfer = createChunkedTransfer({
      url: 'u',
      fromByte: 0,
      totalBytes: 10,
      retries: 0,
      fetchRange: async () => new Uint8Array(3),
      append: () => assert.fail('wrote a short range'),
      onProgress: () => {},
    });
    await assert.rejects(transfer.result, /returned 3 bytes, expected 10/);
  });
});
