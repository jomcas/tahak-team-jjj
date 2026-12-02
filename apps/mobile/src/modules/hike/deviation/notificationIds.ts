// The ids of Tahak's safety notifications, and which ones show while Tahak is open. Kept free
// of imports so the rule can be tested without the native notification module.

/** This hiker's own Deviation: one notification, replaced rather than stacked. */
export const DEVIATION_NOTIFICATION_ID = 'tahak-deviation';
/** A group member's Deviation or Flare: one notification per member. */
export const GROUP_NOTIFICATION_PREFIX = 'tahak-group-';

export const groupNotificationId = (memberId: string) => `${GROUP_NOTIFICATION_PREFIX}${memberId}`;

/**
 * Whether a notification still pops up (heads-up, sound) while Tahak is open. Only the safety
 * alarms do: the phone is often in a pocket with Tahak on screen, and a paired watch only
 * buzzes for a posted notification. Anything else is left to the screen.
 */
export function showsWhileOpen(identifier: string): boolean {
  return identifier === DEVIATION_NOTIFICATION_ID || identifier.startsWith(GROUP_NOTIFICATION_PREFIX);
}

/** Hike progress (summit, back at the jump-off): see progress/progressNotices.ts. */
export const PROGRESS_NOTIFICATION_PREFIX = 'tahak-progress-';

/**
 * Whether a notification shows at all. The notification handler sees Tahak's own notifications
 * whenever its process is alive, the background location task included, not only while it is
 * on screen. Safety alarms always show; Hike progress shows only while Tahak is not on screen
 * (on screen, its cards already say it); anything else is left to the screen.
 */
export function shouldShow(identifier: string, appOnScreen: boolean): boolean {
  if (showsWhileOpen(identifier)) return true;
  return identifier.startsWith(PROGRESS_NOTIFICATION_PREFIX) && !appOnScreen;
}
