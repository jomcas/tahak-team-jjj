// Hike progress notifications: the quiet tier under the safety alarms. Posted on the phone (no
// network, ADR 0002), on their own channel, only shown while Tahak is in the background or the
// screen is off (the notification handler in deviation/alerts.ts keeps them off the screen
// while Tahak is open, where the summit and end cards already say it). Once per Hike each.
// Pure (no imports), tested under plain Node.

export const PROGRESS_CHANNEL_ID = 'hike-progress';

export type ProgressKind = 'summit' | 'jump-off';

/** What tapping the notification opens. */
export type ProgressAction = 'way-down' | 'end-hike' | 'open';

/** One notification per kind, replaced rather than stacked. */
// The prefix matches PROGRESS_NOTIFICATION_PREFIX in deviation/notificationIds.ts (the handler's rule).
export const progressNotificationId = (kind: ProgressKind) => `tahak-progress-${kind}`;
export const PROGRESS_NOTIFICATION_IDS = (['summit', 'jump-off'] as const).map(progressNotificationId);

export type ProgressStrings = {
  progressSummitTitle: string;
  progressSummitBody: string;
  progressSummitWayDown: string;
  progressJumpOffTitle: string;
  progressJumpOffBody: string;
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
 * (one notification, not two), and tapping it opens that question.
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
    action: hasWayDownChoice ? 'way-down' : 'open',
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
  return action === 'way-down' || action === 'end-hike' || action === 'open' ? action : null;
}
