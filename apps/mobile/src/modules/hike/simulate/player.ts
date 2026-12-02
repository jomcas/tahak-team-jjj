// Plays a scripted walk (walkScript.ts) in accelerated time, as a stand-in for the GPS.
// Positions carry simulated timestamps, so anything timed from them (the ETA's pace, #8's
// 30-second Deviation rule) behaves as on a real walk.

import { locateOnTrail, type PreparedTrail } from '../trail/geometry.ts';
import { DEFAULT_SPEED } from './simLink.ts';
import {
  buildSimulatedWalk,
  descentSamples,
  insertExcursion,
  sampleAt,
  walkDurationS,
  type ExcursionKind,
  type WalkPhase,
  type WalkSample,
} from './walkScript.ts';

export type SimulationSnapshot = {
  trailId: string;
  position: { latitude: number; longitude: number; accuracyM: number; timestamp: number };
  /** Simulated seconds since the start of the script, and the script's length. */
  tS: number;
  durationS: number;
  /** Simulated seconds per real second. */
  speed: number;
  phase: WalkPhase;
  /** The excursion in progress, if any, and how far off the Trail it is meant to be. */
  excursion: ExcursionKind | null;
  intendedOffM: number;
  finished: boolean;
  /** Paused by the hiker: the position and the simulated clock stand still. */
  paused: boolean;
};

export type SimulatedWalk = {
  getSnapshot(): SimulationSnapshot;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
  setSpeed(speed: number): void;
  /**
   * Freezes the walk: no new positions, and simulated time stops, so position timestamps (and
   * with them the Deviation's 30 s and the pace) skip the paused time.
   */
  pause(): void;
  /** Continues a paused walk from where it stood. */
  resume(): void;
  /** Sends the walk 60 m off the Trail for 45 s, starting now (#8's on-demand Deviation). */
  goOffTrail(): void;
  /**
   * Goes down another Trail that shares the top (trail/descent.ts). Before the walk starts
   * down, the climb and the rest at the top stay as scripted and the way down is replaced;
   * once on the way down, it continues from the nearest point of the new Trail.
   */
  setDescent(trail: PreparedTrail, trailId: string): void;
};

const TICK_MS = 250;
/** Cap per-tick real elapsed time so UI stalls (e.g. camera) never leap across bends (>150 m). */
const MAX_TICK_ELAPSED_S = 0.5;
// The simulated GPS reports a typical open-sky accuracy.
const ACCURACY_M = 5;

export function createSimulatedWalk({
  trail: climbedTrail,
  trailId: climbedTrailId,
  speed = DEFAULT_SPEED,
  startFraction = 0,
  excursions = true,
  now = Date.now,
}: {
  trail: PreparedTrail;
  trailId: string;
  speed?: number;
  startFraction?: number;
  /** false: no scripted excursions, only goOffTrail() (the simulated group member, #24). */
  excursions?: boolean;
  now?: () => number;
}): SimulatedWalk {
  let trail = climbedTrail;
  let trailId = climbedTrailId;
  let samples: WalkSample[] = buildSimulatedWalk(trail, { excursions });
  let tS = Math.max(0, Math.min(1, startFraction)) * walkDurationS(samples);
  let currentSpeed = speed;
  const clockStart = now();
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastTick = 0;
  let paused = false;
  const listeners = new Set<() => void>();

  const snapshotAt = (): SimulationSnapshot => {
    const sample = sampleAt(samples, tS);
    const durationS = walkDurationS(samples);
    return {
      trailId,
      position: {
        latitude: sample.latitude,
        longitude: sample.longitude,
        accuracyM: ACCURACY_M,
        timestamp: Math.round(clockStart + tS * 1000),
      },
      tS,
      durationS,
      speed: currentSpeed,
      phase: sample.phase,
      excursion: sample.intendedOffM > 0 ? sample.excursion : null,
      intendedOffM: sample.intendedOffM,
      finished: tS >= durationS,
      paused,
    };
  };
  let snapshot = snapshotAt();

  const emit = () => {
    snapshot = snapshotAt();
    listeners.forEach((listener) => listener());
  };

  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  const tick = () => {
    const at = now();
    const elapsedS = Math.min(MAX_TICK_ELAPSED_S, Math.max(0, (at - lastTick) / 1000));
    lastTick = at;
    tS = Math.min(walkDurationS(samples), tS + elapsedS * currentSpeed);
    emit();
    if (snapshot.finished) stop();
  };

  const start = () => {
    if (timer || paused) return;
    lastTick = now();
    timer = setInterval(tick, TICK_MS);
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start,
    stop,
    pause() {
      if (paused) return;
      paused = true;
      stop();
      emit();
    },
    resume() {
      if (!paused) return;
      paused = false;
      emit();
      start();
    },
    setSpeed(next) {
      currentSpeed = next;
      emit();
    },
    setDescent(next, nextId) {
      const firstDown = samples.findIndex((sample) => sample.phase === 'down' || sample.phase === 'done');
      if (firstDown > 0 && tS < samples[firstDown].tS) {
        const top = samples[firstDown - 1];
        samples = [...samples.slice(0, firstDown), ...descentSamples(next, next.lengthM, top.tS)];
      } else {
        const here = sampleAt(samples, tS);
        const along = locateOnTrail(here, next)?.distanceAlongM ?? next.lengthM;
        const kept = samples.filter((sample) => sample.tS <= tS);
        samples = [...kept, { ...here, tS }, ...descentSamples(next, along, tS)];
      }
      trail = next;
      trailId = nextId;
      emit();
      start();
    },
    goOffTrail() {
      samples = insertExcursion(trail, samples, tS, 'long').samples;
      emit();
      // A walk that had already finished starts moving again for the excursion (unless paused).
      start();
    },
  };
}
