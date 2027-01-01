// Pure walking order and crew summary for the Group Hike sheet and CrewStrip.
// No React Native imports so plain Node tests cover it directly.

import { compassPoint, type CompassPoint } from '../hike/deviation/direction.ts';
import { bearingDeg, distanceM, locateOnTrail, type PreparedTrail } from '../hike/trail/geometry.ts';
import type { GroupStatus } from './groupHike.ts';
import {
  formatLastSeenAge,
  isMemberOutOfRange,
  memberStatus,
  OUT_OF_RANGE_MS,
  type Member,
  type MemberStatus,
} from './memberState.ts';
import type { AlertPosition } from './types.ts';

/** Further than this from the active Trail is treated as another Trail (falls back to straight-line + direction). */
export const SAME_TRAIL_MAX_OFF_M = 200;

export type CrewMemberInput = {
  id: string;
  name: string;
  simulated?: boolean;
  isSelf: boolean;
  isLeader: boolean;
  member: Member | null;
  position: AlertPosition | null;
};

export type CrewRelative =
  | { kind: 'ahead'; distanceM: number }
  | { kind: 'behind'; distanceM: number }
  | { kind: 'direction'; distanceM: number; compass: CompassPoint }
  | null;

export type CrewOrderRow = {
  id: string;
  name: string;
  simulated: boolean;
  isSelf: boolean;
  isLeader: boolean;
  position: AlertPosition | null;
  status: MemberStatus;
  offTrailM: number | null;
  outOfRange: boolean;
  lastSeenAt: number | null;
  alongM: number | null;
  sameTrail: boolean;
  relative: CrewRelative;
};

/**
 * Orders everyone in the group (including this phone) front-to-back along the active Trail.
 * When `leg === 'down'`, "ahead" and "behind" swap with the direction of travel so the person
 * closest to the jump-off is at the front of the list. Falls back to straight-line distance
 * and compass direction when someone is on a different Trail.
 */
export function buildCrewOrder(input: {
  roster: readonly CrewMemberInput[];
  selfPosition: AlertPosition | null;
  trail: PreparedTrail | null;
  leg: 'up' | 'down';
  now: number;
  staleMs?: number;
}): CrewOrderRow[] {
  const { roster, selfPosition, trail, leg, now, staleMs = OUT_OF_RANGE_MS } = input;
  const selfLoc = selfPosition && trail ? locateOnTrail(selfPosition, trail) : null;
  const selfOnTrail = selfLoc !== null && selfLoc.offTrailM <= SAME_TRAIL_MAX_OFF_M;

  const rows: CrewOrderRow[] = roster.map((entry) => {
    const m = entry.member;
    const position = entry.isSelf ? selfPosition : (m?.position ?? entry.position);
    const status: MemberStatus = entry.isSelf ? 'ok' : m ? memberStatus(m) : 'ok';
    const outOfRange = entry.isSelf ? false : m ? isMemberOutOfRange(m, now, staleMs) : false;
    const loc = position && trail ? locateOnTrail(position, trail) : null;
    const sameTrail = loc !== null && loc.offTrailM <= SAME_TRAIL_MAX_OFF_M;
    const alongM = sameTrail && loc ? loc.distanceAlongM : null;

    let relative: CrewRelative = null;
    if (!entry.isSelf && position && selfPosition) {
      if (sameTrail && selfOnTrail && alongM !== null && selfLoc) {
        const delta = leg === 'up' ? alongM - selfLoc.distanceAlongM : selfLoc.distanceAlongM - alongM;
        if (delta >= 0) {
          relative = { kind: 'ahead', distanceM: delta };
        } else {
          relative = { kind: 'behind', distanceM: -delta };
        }
      } else {
        const dist = distanceM(selfPosition, position);
        const compass = compassPoint(bearingDeg(selfPosition, position));
        relative = { kind: 'direction', distanceM: dist, compass };
      }
    }

    return {
      id: entry.id,
      name: entry.name,
      simulated: entry.simulated === true || m?.simulated === true,
      isSelf: entry.isSelf,
      isLeader: entry.isLeader,
      position,
      status,
      offTrailM: entry.isSelf ? null : (m?.offTrailM ?? null),
      outOfRange,
      lastSeenAt: entry.isSelf ? now : (m?.lastSeenAt ?? null),
      alongM,
      sameTrail,
      relative,
    };
  });

  rows.sort((a, b) => {
    if (a.sameTrail !== b.sameTrail) return a.sameTrail ? -1 : 1;
    if (a.sameTrail && b.sameTrail && a.alongM !== null && b.alongM !== null && a.alongM !== b.alongM) {
      return leg === 'up' ? b.alongM - a.alongM : a.alongM - b.alongM;
    }
    if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1;
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  });

  return rows;
}

export type CrewSummary =
  | { kind: 'ok'; count: number }
  | { kind: 'away-one'; name: string; age: string }
  | { kind: 'away-many'; count: number }
  | { kind: 'reconnecting' };

/** Summarizes the non-alerting Group Hike state for the map's CrewStrip and Glance screen. */
export function summarizeCrew(input: {
  groupStatus: GroupStatus | null;
  rows: readonly CrewOrderRow[];
  now: number;
  ageStrings: { ageUnderMinute: string; ageMinutes: string; ageHours: string };
}): CrewSummary {
  if (input.groupStatus === 'reconnecting') {
    return { kind: 'reconnecting' };
  }
  const away = input.rows.filter((row) => !row.isSelf && row.outOfRange);
  if (away.length === 1) {
    const one = away[0];
    return {
      kind: 'away-one',
      name: one.name,
      age: formatLastSeenAge(one.lastSeenAt, input.now, input.ageStrings),
    };
  }
  if (away.length > 1) {
    return { kind: 'away-many', count: away.length };
  }
  return { kind: 'ok', count: input.rows.length };
}
