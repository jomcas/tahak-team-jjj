// A model file downloaded as several byte ranges at once (#13 follow-up: one HTTP stream was
// too slow on some phones and networks). Pure: the network and the file are injected, so it
// runs in plain Node tests.
//
// The ranges are fetched in parallel but appended to the .part file strictly in order, so the
// file on disk is always a complete prefix of the real file. That keeps the downloader's rule
// that "the .part file's length is where to resume" true, after a pause, a failure or a crash.
// A range that arrives early waits in memory for the ones before it, so memory use is at most
// concurrency x chunkBytes.
import type { Transfer } from './downloader.ts';

export type ChunkedTransferOptions = {
  url: string;
  /** Bytes already in the .part file: the transfer appends from here. */
  fromByte: number;
  /** The file's full size (from the manifest). */
  totalBytes: number;
  /**
   * Fetches bytes start..end inclusive (an HTTP Range request). Must resolve to exactly that
   * many bytes, or reject. Aborted through signal when the transfer pauses or fails.
   */
  fetchRange(url: string, start: number, end: number, signal: AbortSignal): Promise<Uint8Array>;
  /** Appends bytes at the end of the .part file. */
  append(bytes: Uint8Array): void;
  /** Called once when the transfer ends, however it ends (closes the file). */
  close?(): void;
  /** The file's total bytes written so far, offset included. */
  onProgress(bytesWritten: number): void;
  /** Size of one range. */
  chunkBytes?: number;
  /** Ranges in flight at once. */
  concurrency?: number;
  /** Extra attempts for one range before the whole transfer fails. */
  retries?: number;
};

export const DEFAULT_CHUNK_BYTES = 8 * 1024 * 1024;
export const DEFAULT_CONCURRENCY = 6;
export const DEFAULT_RETRIES = 2;

type Pending = { start: number; end: number; bytes: Promise<Uint8Array> };

export function createChunkedTransfer(options: ChunkedTransferOptions): Transfer {
  const { url, totalBytes, fetchRange, append, onProgress } = options;
  const chunkBytes = Math.max(1, options.chunkBytes ?? DEFAULT_CHUNK_BYTES);
  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY);
  const retries = Math.max(0, options.retries ?? DEFAULT_RETRIES);
  const controller = new AbortController();
  let paused = false;

  async function fetchWithRetry(start: number, end: number): Promise<Uint8Array> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const bytes = await fetchRange(url, start, end, controller.signal);
        const expected = end - start + 1;
        if (bytes.length !== expected) {
          throw new Error(`range ${start}-${end} returned ${bytes.length} bytes, expected ${expected}`);
        }
        return bytes;
      } catch (error) {
        if (controller.signal.aborted || attempt >= retries) throw error;
      }
    }
  }

  async function runTransfer(): Promise<'done' | 'paused'> {
    let written = options.fromByte;
    let nextStart = written;
    const window: Pending[] = [];

    const fill = () => {
      while (window.length < concurrency && nextStart < totalBytes) {
        const start = nextStart;
        const end = Math.min(start + chunkBytes, totalBytes) - 1;
        const bytes = fetchWithRetry(start, end);
        // Ranges behind a failed or paused one are dropped; keep them from being unhandled.
        bytes.catch(() => {});
        window.push({ start, end, bytes });
        nextStart = end + 1;
      }
    };

    fill();
    while (window.length > 0) {
      const head = window[0];
      let bytes: Uint8Array;
      try {
        bytes = await head.bytes;
      } catch (error) {
        if (paused) return 'paused';
        throw error;
      }
      // A pause keeps every byte already on disk; ranges still in memory are fetched again.
      if (paused) return 'paused';
      append(bytes);
      written += bytes.length;
      window.shift();
      onProgress(written);
      fill();
    }
    return paused ? 'paused' : 'done';
  }

  const result = runTransfer().finally(() => {
    // Stop the ranges still in flight (after a failure or a pause), then release the file.
    controller.abort();
    options.close?.();
  });

  return {
    result,
    pause() {
      if (paused) return;
      paused = true;
      controller.abort();
    },
  };
}
