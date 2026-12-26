// Persists a running Hike (recording, progress tracker, descent choice, and Memories) to
// local storage so an Android kill or force-stop loses at most 30 seconds and never loses
// Memories. Pure TypeScript (no React Native runtime imports) so plain Node tests run it.

import { hikeKey, type Memory, type SavedHike } from './memories/memory.ts';
import type { HikeTracker } from './trail/progress.ts';
import type { HikeRecording } from './trail/recording.ts';

export const CHECKPOINT_KEY = 'tahak.hike.running.v1';
export const CHECKPOINT_INTERVAL_MS = 30_000;

export type CheckpointStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
  removeItem(key: string): Promise<unknown>;
};

export type RunningHikeCheckpoint = {
  version: 1;
  destinationId: string;
  destinationName: string;
  trailId: string;
  trailName: string;
  descentTrailId: string | null;
  reachedTop: boolean;
  simulated?: boolean;
  startedAt: number;
  savedAtMs: number;
  recording: HikeRecording;
  tracker: HikeTracker;
  memories: Memory[];
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isMemory(value: unknown): value is Memory {
  if (!value || typeof value !== 'object') return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === 'string' &&
    (m.kind === 'photo' || m.kind === 'video') &&
    typeof m.uri === 'string' &&
    typeof m.thumbnailUri === 'string' &&
    isFiniteNumber(m.latitude) &&
    isFiniteNumber(m.longitude) &&
    isFiniteNumber(m.capturedAtMs) &&
    isFiniteNumber(m.distanceM)
  );
}

function isTracker(value: unknown): value is HikeTracker {
  if (!value || typeof value !== 'object') return false;
  const t = value as Record<string, unknown>;
  return (
    (t.leg === 'up' || t.leg === 'down') &&
    isFiniteNumber(t.maxAlongM) &&
    (t.lastAlongM === null || isFiniteNumber(t.lastAlongM)) &&
    Array.isArray(t.samples) &&
    typeof t.endDismissed === 'boolean'
  );
}

function isRecording(value: unknown): value is HikeRecording {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    isFiniteNumber(r.startedAtMs) &&
    (r.pausedAtMs === null || isFiniteNumber(r.pausedAtMs)) &&
    isFiniteNumber(r.pausedTotalMs) &&
    isFiniteNumber(r.distanceM) &&
    isFiniteNumber(r.steps) &&
    isFiniteNumber(r.elevationGainM) &&
    isFiniteNumber(r.elevationLossM) &&
    Array.isArray(r.splits) &&
    Array.isArray(r.track) &&
    isFiniteNumber(r.lastSampleMs)
  );
}

/** Parses a stored running-Hike checkpoint, returning null if missing or malformed. */
export function parseRunningCheckpoint(json: string | null): RunningHikeCheckpoint | null {
  if (!json) return null;
  try {
    const raw: unknown = JSON.parse(json);
    if (!raw || typeof raw !== 'object') return null;
    const c = raw as Record<string, unknown>;
    if (
      c.version !== 1 ||
      typeof c.destinationId !== 'string' ||
      !c.destinationId ||
      typeof c.destinationName !== 'string' ||
      typeof c.trailId !== 'string' ||
      !c.trailId ||
      typeof c.trailName !== 'string' ||
      (c.descentTrailId !== null && typeof c.descentTrailId !== 'string') ||
      typeof c.reachedTop !== 'boolean' ||
      !isFiniteNumber(c.startedAt) ||
      !isFiniteNumber(c.savedAtMs) ||
      !isRecording(c.recording) ||
      !isTracker(c.tracker) ||
      !Array.isArray(c.memories)
    ) {
      return null;
    }
    return {
      version: 1,
      destinationId: c.destinationId,
      destinationName: c.destinationName,
      trailId: c.trailId,
      trailName: c.trailName,
      descentTrailId: c.descentTrailId,
      reachedTop: c.reachedTop,
      simulated: typeof c.simulated === 'boolean' ? c.simulated : undefined,
      startedAt: c.startedAt,
      savedAtMs: c.savedAtMs,
      recording: c.recording,
      tracker: c.tracker,
      memories: c.memories.filter(isMemory),
    };
  } catch {
    return null;
  }
}

/** Whether enough time has passed for the next periodic checkpoint save. */
export function shouldSaveCheckpoint(
  lastSavedAtMs: number | null,
  nowMs: number,
  intervalMs = CHECKPOINT_INTERVAL_MS,
): boolean {
  return lastSavedAtMs === null || nowMs - lastSavedAtMs >= intervalMs;
}

/** Converts an interrupted checkpoint into a SavedHike when the hiker chooses "End and save". */
export function checkpointToSavedHike(checkpoint: RunningHikeCheckpoint, endedAtMs = checkpoint.savedAtMs): SavedHike {
  return {
    id: hikeKey(checkpoint.startedAt),
    simulated: checkpoint.simulated,
    destinationId: checkpoint.destinationId,
    destinationName: checkpoint.destinationName,
    trailId: checkpoint.trailId,
    trailName: checkpoint.trailName,
    endedAtMs: Math.max(endedAtMs, checkpoint.recording.lastSampleMs),
    recording: checkpoint.recording,
    memories: checkpoint.memories,
  };
}

export type RunningCheckpointStore = {
  load(): Promise<RunningHikeCheckpoint | null>;
  save(checkpoint: RunningHikeCheckpoint): Promise<void>;
  clear(): Promise<void>;
};

/**
 * Serialized checkpoint store so concurrent periodic/Memory saves and clear() on End Hike
 * always apply in order.
 */
export function createRunningCheckpointStore(storage: CheckpointStorage): RunningCheckpointStore {
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  }

  return {
    load() {
      return serial(async () => parseRunningCheckpoint(await storage.getItem(CHECKPOINT_KEY).catch(() => null)));
    },
    save(checkpoint) {
      return serial(async () => {
        await storage.setItem(CHECKPOINT_KEY, JSON.stringify(checkpoint));
      });
    },
    clear() {
      return serial(async () => {
        await storage.removeItem(CHECKPOINT_KEY);
      });
    },
  };
}
