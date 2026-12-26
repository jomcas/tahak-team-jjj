// Pre-Hike notices for Destinations whose mapped Trail ends before the usual exit
// (e.g. Mt. Ulap stops at the summit while most hikers traverse down to Sta. Fe).
// Pure TypeScript (no React Native runtime imports) so plain Node tests verify it.

export type PreHikeNoticeKind = 'ulap_summit_only';

/**
 * Returns the pre-Hike notice to show before starting a Hike on this Destination/Trail,
 * or null when no notice applies.
 */
export function preHikeTrailNotice(destinationId: string, trailId: string | null): PreHikeNoticeKind | null {
  if (destinationId === 'ulap' || trailId === 'ulap-eco-trail') {
    return 'ulap_summit_only';
  }
  return null;
}

/**
 * Runs the pre-Hike notice gate before starting a Hike:
 * - If no notice applies, returns true immediately without asking.
 * - If a notice applies, asks once and returns whether the hiker chose to proceed.
 */
export async function confirmPreHikeNotice(
  destinationId: string,
  trailId: string | null,
  ask: (kind: PreHikeNoticeKind) => Promise<boolean>,
): Promise<boolean> {
  const kind = preHikeTrailNotice(destinationId, trailId);
  if (!kind) return true;
  return ask(kind);
}
