// Hike progress notifications: the quiet tier under the safety alarms. Posted on the phone (no
// network, ADR 0002), on their own channel, only shown while Tahak is in the background or the
// screen is off (the notification handler in deviation/alerts.ts keeps them off the screen
// while Tahak is open, where the summit and end cards already say it). Once per Hike each.
// The Memory suggestion at a checkpoint (memories/checkpoints.ts) is quieter still: its own
// silent channel, once per checkpoint.
// Pure (type-only imports), tested under plain Node.

import type { MemoryCheckpoint } from '../memories/checkpoints.ts';

export const PROGRESS_CHANNEL_ID = 'hike-progress';

/** Silent: a sound at every campsite would be too much. */
export const MEMORY_CHANNEL_ID = 'hike-memory-suggestions';

export type ProgressKind = 'summit' | 'jump-off' | 'memory';

/** What tapping the notification opens. */
export type ProgressAction = 'way-down' | 'end-hike' | 'camera';

/** One notification per kind, replaced rather than stacked. */
// The prefix matches PROGRESS_NOTIFICATION_PREFIX in deviation/notificationIds.ts (the handler's rule).
export const progressNotificationId = (kind: ProgressKind) => `tahak-progress-${kind}`;
export const PROGRESS_NOTIFICATION_IDS = (['summit', 'jump-off', 'memory'] as const).map(progressNotificationId);

export type ProgressStrings = {
  progressSummitTitle: string;
  progressSummitBody: string;
  progressSummitWayDown: string;
  progressJumpOffTitle: string;
  progressJumpOffBody: string;
};

export type CheckpointStrings = {
  memoryAtPlace: string;
  memoryAtCampsite: string;
  memoryAtWater: string;
  memoryAtHalfway: string;
  memorySuggestNotice: string;
};

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export type ProgressNotice = {
  id: string;
  title: string;
  body: string;
  action: ProgressAction;
};

/**
 * The summit notification. When another Trail shares the top, it also asks for the way down
 * (one notification, not two), and tapping it opens that question. Otherwise it opens the camera.
 */
export function summitNotice(
  s: ProgressStrings,
  {
    summitName,
    elevationM,
    movingTime,
    hasWayDownChoice,
  }: { summitName: string; elevationM: number | null; movingTime: string; hasWayDownChoice: boolean },
): ProgressNotice {
  const facts = [typeof elevationM === 'number' ? `${Math.round(elevationM)} m` : null, movingTime]
    .filter(Boolean)
    .join(' · ');
  const body = fill(s.progressSummitBody, { facts });
  return {
    id: progressNotificationId('summit'),
    title: fill(s.progressSummitTitle, { summit: summitName }),
    body: hasWayDownChoice ? `${body} ${s.progressSummitWayDown}` : body,
    action: hasWayDownChoice ? 'way-down' : 'camera',
  };
}

/** Back near the jump-off: a reminder to end the Hike (it keeps recording, and uses battery). */
export function jumpOffNotice(s: ProgressStrings, { jumpOffName }: { jumpOffName: string }): ProgressNotice {
  return {
    id: progressNotificationId('jump-off'),
    title: fill(s.progressJumpOffTitle, { place: jumpOffName }),
    body: s.progressJumpOffBody,
    action: 'end-hike',
  };
}

/** Names the map data uses when a place has no name of its own. */
const UNNAMED = /^(camp ?site|water ?source)$/i;

/** "You're at Peak 8 campsite", on the card over the map and in the notification. */
export function checkpointTitle(s: CheckpointStrings, { kind, name }: Pick<MemoryCheckpoint, 'kind' | 'name'>): string {
  if (kind === 'halfway') return s.memoryAtHalfway;
  const place = name?.trim();
  if (place && !UNNAMED.test(place)) return fill(s.memoryAtPlace, { place });
  return kind === 'campsite' ? s.memoryAtCampsite : s.memoryAtWater;
}

/** At a checkpoint with the screen off: tapping it opens the camera. */
export function memoryNotice(s: CheckpointStrings, checkpoint: Pick<MemoryCheckpoint, 'kind' | 'name'>): ProgressNotice {
  return {
    id: progressNotificationId('memory'),
    title: checkpointTitle(s, checkpoint),
    body: s.memorySuggestNotice,
    action: 'camera',
  };
}

/**
 * Remembers which notifications a Hike has had, so each shows once per Hike even when the
 * event is detected again (a GPS wobble around the summit or the jump-off).
 */
export function createProgressLedger() {
  const sent = new Set<string>();
  return {
    /** True the first time for this Hike and kind; false after. */
    claim(hikeId: number | string, kind: ProgressKind): boolean {
      const key = `${hikeId}:${kind}`;
      if (sent.has(key)) return false;
      sent.add(key);
      return true;
    },
  };
}

/** Reads a tapped notification's action, ignoring anything that isn't Tahak's own. */
export function actionOf(data: unknown): ProgressAction | null {
  if (!data || typeof data !== 'object') return null;
  const action = (data as { progressAction?: unknown }).progressAction;
  return action === 'way-down' || action === 'end-hike' || action === 'camera' ? action : null;
}
