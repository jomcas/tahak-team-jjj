import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useStrings } from '../../../settings/preferences';
import type { RunningHike } from '../hikeStore';
import type { HikerPosition } from '../location/useHikerPosition';
import { dismissMemorySuggestion, postMemorySuggestion } from '../progress/progressAlerts';
import { memoryNotice } from '../progress/progressNotices';
import strings from '../strings';
import type { PreparedTrail } from '../trail/geometry';
import type { PlacedWaypoint } from '../trail/progress';
import {
  checkpointCovered,
  descentMemoryTrack,
  MEMORY_SUGGESTION,
  memoryCheckpoints,
  startMemoryTrack,
  stepMemoryTrack,
  type MemoryCheckpoint,
  type MemoryTrack,
} from './checkpoints';
import type { Memory } from './memory';
import { useMemorySuggestions } from './suggestionSetting';

/**
 * The checkpoint to suggest a Memory at right now, if any, and how to close the suggestion.
 * While the background location task owns the Hike's positions it also decides this
 * (`taskTrack`), so a checkpoint reached with the screen off isn't asked about twice.
 */
export function useMemorySuggestion({
  hike,
  entry,
  position,
  blocked,
  taskOwned,
  taskTrack,
  memories,
}: {
  hike: RunningHike | null;
  entry: { trail: { id: string }; line: PreparedTrail; placed: PlacedWaypoint[] } | null;
  position: HikerPosition | null;
  /** A Deviation, the Flare or a group member's Alert: safety has the screen. */
  blocked: boolean;
  taskOwned: boolean;
  taskTrack: MemoryTrack | null;
  memories: readonly Memory[];
}): { checkpoint: MemoryCheckpoint | null; dismiss: () => void } {
  const s = useStrings(strings);
  const [enabled] = useMemorySuggestions();
  const checkpoints = useMemo(() => (entry ? memoryCheckpoints(entry.line, entry.placed) : []), [entry]);
  const [own, setOwn] = useState<{
    hikeId: number;
    trailId: string;
    position: HikerPosition;
    track: MemoryTrack;
  } | null>(null);
  const [closed, setClosed] = useState<{ hikeId: number; ids: string[] } | null>(null);
  const hikeId = hike?.id ?? null;

  // Updated while rendering when a new position arrives, like the Hike's own progress.
  if (hike && entry && position && !taskOwned && (own?.hikeId !== hike.id || own.position !== position)) {
    const before =
      own?.hikeId !== hike.id
        ? startMemoryTrack(checkpoints, hike.restored?.tracker.maxAlongM)
        : own.trailId !== entry.trail.id
          ? descentMemoryTrack(own.track, entry.line)
          : own.track;
    setOwn({
      hikeId: hike.id,
      trailId: entry.trail.id,
      position,
      track: stepMemoryTrack(before, entry.line, checkpoints, position, blocked),
    });
  }

  const track = taskOwned ? taskTrack : own?.hikeId === hikeId ? own.track : null;
  const activeId = track?.active?.id ?? null;
  const activeAtMs = track?.active?.atMs ?? null;
  const active = activeId !== null ? (checkpoints.find((item) => item.id === activeId) ?? null) : null;
  const isClosed = closed !== null && closed.hikeId === hikeId && activeId !== null && closed.ids.includes(activeId);
  const checkpoint =
    hike && active && enabled && !blocked && !isClosed && !checkpointCovered(active, memories) ? active : null;

  const close = useCallback(
    (id: string) => {
      if (hikeId === null) return;
      setClosed((prev) => ({ hikeId, ids: prev?.hikeId === hikeId ? [...prev.ids, id] : [id] }));
    },
    [hikeId],
  );

  // Standing still brings no new positions, so the time limit needs its own clock.
  useEffect(() => {
    if (activeId === null || activeAtMs === null) return;
    // A simulated walk's timestamps run ahead of the clock; the task's are real.
    const shownMs = taskOwned ? Math.max(0, Date.now() - activeAtMs) : 0;
    const timer = setTimeout(() => close(activeId), Math.max(0, MEMORY_SUGGESTION.showMs - shownMs));
    return () => clearTimeout(timer);
  }, [activeId, activeAtMs, taskOwned, close]);

  // In the background without the location task, the notification is posted from here. Either
  // way it goes once the suggestion is over.
  useEffect(() => {
    if (!checkpoint) return;
    if (!taskOwned && AppState.currentState !== 'active') {
      void postMemorySuggestion(memoryNotice(s, checkpoint), {
        name: s.memoryChannelName,
        description: s.memoryChannelDescription,
      });
    }
    // Back in Tahak, the card says it.
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void dismissMemorySuggestion();
    });
    return () => {
      subscription.remove();
      void dismissMemorySuggestion();
    };
  }, [checkpoint, taskOwned, s]);

  const dismiss = useCallback(() => {
    if (activeId !== null) close(activeId);
  }, [activeId, close]);

  return { checkpoint, dismiss };
}
