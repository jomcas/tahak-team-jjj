import { benchSampleAt, type BenchTimeline } from '../simulate/benchSample.ts';
import { processDeviationSample, startDeviationProcessing, type DeviationProcessing } from '../deviation/processing.ts';
import { prepareTrail, type LngLat } from '../trail/geometry.ts';
import { descentProgressTrack, startProgressTrack, stepProgress, type ProgressTrack } from '../progress/progressDetector.ts';
import {
  descentMemoryTrack,
  startMemoryTrack,
  stepMemoryTrack,
  type MemoryCheckpoint,
  type MemoryTrack,
} from '../memories/checkpoints.ts';
import type { ProgressKind, ProgressNotice } from '../progress/progressNotices.ts';

/** The Hike progress notifications the task may post, written when the Hike starts. */
export type BackgroundProgressText = {
  channel: { name: string; description: string };
  /** Its body may hold `{time}`, filled with the time since the start when posted. */
  summit: ProgressNotice;
  jumpOff: ProgressNotice;
};

/** The Trail's Memory checkpoints, each with its notification, written when the Hike starts. */
export type BackgroundMemoryPlan = {
  channel: { name: string; description: string };
  stops: (MemoryCheckpoint & { notice: ProgressNotice })[];
};

export type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<unknown>; removeItem(key: string): Promise<unknown> };
export type Position = { latitude: number; longitude: number; timestamp: number; accuracyM?: number; altitudeM?: number };
export type BackgroundState = { hikeId: string; startedAt: number; coordinates: readonly LngLat[]; latestPosition: Position | null; deviation: DeviationProcessing; alertText?: { title: string; body: string }; bench?: BenchTimeline; progress?: ProgressTrack; progressText?: BackgroundProgressText; memoryPlan?: BackgroundMemoryPlan; memory?: MemoryTrack };
const KEY = 'hike.backgroundState';

/** Serializes all operations for this processor, including recovery after a storage failure. */
export function createBackgroundStateProcessor(storage: Storage) {
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  }
  async function read(): Promise<BackgroundState | null> {
    const value = await storage.getItem(KEY);
    return value === null ? null : JSON.parse(value) as BackgroundState;
  }
  return {
    open(hikeId: string, startedAt: number, coordinates: readonly LngLat[], alertText?: { title: string; body: string }, bench?: BenchTimeline, progressText?: BackgroundProgressText, memoryPlan?: BackgroundMemoryPlan) {
      return serial(async () => {
        const trail = prepareTrail(coordinates);
        if (!trail || !hikeId || !Number.isFinite(startedAt)) throw new Error('Invalid hike');
        const state: BackgroundState = { hikeId, startedAt, coordinates: trail.coordinates, latestPosition: null, deviation: startDeviationProcessing(), alertText, bench, progress: startProgressTrack(), progressText, memoryPlan, memory: startMemoryTrack() };
        await storage.setItem(KEY, JSON.stringify(state));
        return state;
      });
    },
    current() { return serial(read); },
    /** Switches the stored Trail (the hiker chose another way down) and restarts the Deviation check on it. */
    retarget(hikeId: string, coordinates: readonly LngLat[], memoryStops: BackgroundMemoryPlan['stops'] = []) {
      return serial(async () => {
        const state = await read();
        const trail = prepareTrail(coordinates);
        if (!state || state.hikeId !== hikeId || !trail) return false;
        const progress = descentProgressTrack(state.progress ?? startProgressTrack(), trail);
        await storage.setItem(KEY, JSON.stringify({ ...state, coordinates: trail.coordinates, deviation: startDeviationProcessing(), progress, ...(state.memoryPlan ? { memoryPlan: { ...state.memoryPlan, stops: memoryStops }, memory: descentMemoryTrack(state.memory ?? startMemoryTrack(), trail) } : {}) }));
        return true;
      });
    },
    /** `needsHelp`: an SOS or a group member's Alert is on, so no Memory is suggested. */
    process(hikeId: string, samples: readonly Position[], needsHelp = false) {
      return serial(async () => {
        const state = await read();
        const transitions: ({ event: 'started'; position: Position; startedOffM: number } | { event: 'cleared'; position: Position } | { event: 'progress'; position: Position; kind: Exclude<ProgressKind, 'memory'> } | { event: 'memory'; position: Position; checkpointId: string } | { event: 'memory-over'; position: Position })[] = [];
        if (!state || state.hikeId !== hikeId) return { state, transitions };
        const trail = prepareTrail(state.coordinates);
        if (!trail) throw new Error('Invalid stored trail');
        for (const nativeSample of samples) {
          const sample = state.bench ? benchSampleAt(state.bench, nativeSample.timestamp) : nativeSample;
          if (!sample) continue;
          if (!Number.isFinite(sample.timestamp) || !Number.isFinite(sample.latitude) || !Number.isFinite(sample.longitude) || sample.timestamp < state.startedAt || (state.latestPosition && sample.timestamp <= state.latestPosition.timestamp)) continue;
          if (state.progress) {
            const step = stepProgress(state.progress, trail, sample);
            state.progress = step.track;
            for (const kind of step.events) transitions.push({ event: 'progress', position: sample, kind });
          }
          const result = processDeviationSample(state.deviation, trail, sample);
          if (result.state === state.deviation) continue;
          state.deviation = result.state;
          state.latestPosition = sample;
          if (result.event === 'started' && result.state.detector.status === 'deviation') transitions.push({ event: 'started', position: sample, startedOffM: result.state.detector.startedOffM });
          else if (result.event === 'cleared') transitions.push({ event: 'cleared', position: sample });
          if (state.memoryPlan) {
            const before = state.memory ?? startMemoryTrack();
            const blocked = needsHelp || result.state.detector.status === 'deviation';
            state.memory = stepMemoryTrack(before, trail, state.memoryPlan.stops, sample, blocked);
            const now = state.memory.active;
            if (now && now.id !== before.active?.id) transitions.push({ event: 'memory', position: sample, checkpointId: now.id });
            else if (!now && before.active) transitions.push({ event: 'memory-over', position: sample });
          }
        }
        await storage.setItem(KEY, JSON.stringify(state));
        return { state, transitions };
      });
    },
    close(hikeId: string) {
      return serial(async () => {
        const state = await read();
        if (!state || state.hikeId !== hikeId) return false;
        await storage.removeItem(KEY);
        return true;
      });
    },
  };
}
