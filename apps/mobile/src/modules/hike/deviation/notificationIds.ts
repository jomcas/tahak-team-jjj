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
