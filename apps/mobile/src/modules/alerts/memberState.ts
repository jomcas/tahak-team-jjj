// What this phone knows about each other member of a Group Hike, from the Alerts and
// positions it receives. Pure, tested under plain Node.
//
// ADR 0004: a member's dot is olive, and red only while they are in a Deviation or a Flare.
// Red is never the only signal: in those states the dot also carries an icon, and the banner
// says it in words.

import type { Alert, AlertPosition, MemberPosition } from './types.ts';

export const OUT_OF_RANGE_MS = 90_000;

export type Member = {
  id: string;
  name: string;
  simulated: boolean;
  position: AlertPosition | null;
  inDeviation: boolean;
  inFlare: boolean;
  /** The current Deviation's distance from the Trail when it started, in metres. */
  offTrailM: number | null;
  /** The newest Alert from this member (sender timestamp). */
  lastAlertTime: number | null;
  /** When this phone last heard from this member, stamped with this phone's own clock. */
  lastSeenAt: number | null;
  /** True when the radio link dropped; cleared on the next position or Alert. */
  outOfRange: boolean;
};

export type MemberStatus = 'ok' | 'deviation' | 'flare';

export function newMember(id: string, name: string, simulated: boolean): Member {
  return {
    id,
    name,
    simulated,
    position: null,
    inDeviation: false,
    inFlare: false,
    offTrailM: null,
    lastAlertTime: null,
    lastSeenAt: null,
    outOfRange: false,
  };
}

/** The member after one more Alert from them. Stamps lastSeenAt with this phone's clock. */
export function applyAlert(member: Member | undefined, alert: Alert, now: number = Date.now()): Member {
  const base = member ?? newMember(alert.memberId, alert.memberName, alert.simulated === true);
  const next: Member = {
    ...base,
    name: alert.memberName,
    position: alert.position,
    lastAlertTime: alert.time,
    lastSeenAt: now,
    outOfRange: false,
  };
  switch (alert.type) {
    case 'deviation':
      return { ...next, inDeviation: true, offTrailM: alert.offTrailM ?? null };
    case 'deviation-cleared':
      return { ...next, inDeviation: false, offTrailM: null };
    case 'flare':
      return { ...next, inFlare: true };
    case 'flare-stopped':
      return { ...next, inFlare: false };
  }
}

/** The member after a position update (their Alert state does not change). */
export function applyPosition(member: Member | undefined, update: MemberPosition, now: number = Date.now()): Member {
  const base = member ?? newMember(update.memberId, update.memberName, update.simulated === true);
  return {
    ...base,
    name: update.memberName,
    position: update.position,
    lastSeenAt: now,
    outOfRange: false,
  };
}

/**
 * Marks a member out of range without losing their last position or active Alert.
 * An Alert never clears because a radio link dropped.
 */
export function markOutOfRange(member: Member): Member {
  return member.outOfRange ? member : { ...member, outOfRange: true };
}

/** True when the radio link dropped or this phone hasn't heard from the member for 90 s. */
export function isMemberOutOfRange(
  member: Pick<Member, 'outOfRange' | 'lastSeenAt'>,
  now: number = Date.now(),
  staleMs: number = OUT_OF_RANGE_MS,
): boolean {
  if (member.outOfRange) return true;
  return member.lastSeenAt !== null && now - member.lastSeenAt >= staleMs;
}

/** Short human age since lastSeenAt, e.g. "<1 min", "4 min", "2 h". */
export function formatLastSeenAge(
  lastSeenAt: number | null,
  now: number,
  s: { ageUnderMinute: string; ageMinutes: string; ageHours: string },
): string {
  if (lastSeenAt === null) return s.ageUnderMinute;
  const elapsedS = Math.max(0, Math.floor((now - lastSeenAt) / 1000));
  const mins = Math.floor(elapsedS / 60);
  if (mins < 1) return s.ageUnderMinute;
  if (mins < 60) return s.ageMinutes.replace('{n}', String(mins));
  return s.ageHours.replace('{n}', String(Math.floor(mins / 60)));
}

/**
 * Picks the single highest-priority active Alert to show on the map:
 * Flares first, then the newest Deviation (by lastAlertTime / lastSeenAt), plus how many
 * other members also need attention.
 */
export function priorityAlert(members: readonly Member[]): { primary: Member; moreCount: number } | null {
  const alerting = members.filter((m) => memberStatus(m) !== 'ok');
  if (alerting.length === 0) return null;
  const sorted = [...alerting].sort((a, b) => {
    const aRank = memberStatus(a) === 'flare' ? 2 : 1;
    const bRank = memberStatus(b) === 'flare' ? 2 : 1;
    if (aRank !== bRank) return bRank - aRank;
    const aTime = a.lastAlertTime ?? a.lastSeenAt ?? 0;
    const bTime = b.lastAlertTime ?? b.lastSeenAt ?? 0;
    return bTime - aTime || a.name.localeCompare(b.name);
  });
  return { primary: sorted[0], moreCount: sorted.length - 1 };
}

/** A Flare outranks a Deviation: it is the member asking for help. */
export function memberStatus(member: Pick<Member, 'inDeviation' | 'inFlare'>): MemberStatus {
  if (member.inFlare) return 'flare';
  if (member.inDeviation) return 'deviation';
  return 'ok';
}

export type MemberDot = {
  /** Theme colour names: olive is the palette's primary, red its danger. */
  fill: 'olive' | 'danger';
  /** MaterialCommunityIcons name shown on the dot, or null. Never red without one. */
  icon: 'map-marker-alert' | 'alarm-light' | null;
  /** A Flare pulses a ring around the dot so its position stands out. */
  pulse: boolean;
};

/** ADR 0004: olive, and red (with an icon) only in a Deviation or a Flare. */
export function memberDot(status: MemberStatus): MemberDot {
  switch (status) {
    case 'flare':
      return { fill: 'danger', icon: 'alarm-light', pulse: true };
    case 'deviation':
      return { fill: 'danger', icon: 'map-marker-alert', pulse: false };
    case 'ok':
      return { fill: 'olive', icon: null, pulse: false };
  }
}

/** Two letters for the dot: the first two letters of a one-word name, else two initials. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
