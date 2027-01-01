import type { FeatureModule } from '../types';

// Group Hike Alerts (issue #24) and local Group Hike over Nearby (issue #23).
// No tab: the Hike screen shows what it supplies (ADR 0001).

export { markMemberOutOfRange, sendAlert, setTransport, useAlerts, useMembers, SELF_ID } from './alertsStore';
export { buildCrewOrder, summarizeCrew, type CrewMemberInput, type CrewOrderRow, type CrewRelative, type CrewSummary } from './crewOrder';
export { GroupAlertBanners } from './GroupAlertBanner';
export { GroupLobby } from './GroupLobby';
export {
  groupHikeAvailable,
  groupSession,
  requestNearbyPermissions,
  useGroupPositionSharing,
  useGroupSession,
  useMemberName,
} from './groupHikeService';
export { cleanMemberName, type GroupRoute, type GroupSessionError, type GroupSessionView } from './groupSession';
export { JoinScanner } from './JoinScanner';
export {
  formatLastSeenAge,
  initials,
  isMemberOutOfRange,
  memberDot,
  memberStatus,
  OUT_OF_RANGE_MS,
  priorityAlert,
  type Member,
  type MemberDot,
  type MemberStatus,
} from './memberState';
export { SimulatedMemberControls } from './SimulatedMemberControls';
export {
  addSimulatedMember,
  removeSimulatedMember,
  SIMULATED_MEMBER,
  toggleSimulatedOutOfRange,
  triggerSimulatedIncident,
  useSimulatedMember,
} from './simulatedMember';
export { LoopbackTransport, createLoopbackPair, type AlertTransport } from './transport';
export type { Alert, AlertPosition, AlertType, MemberPosition } from './types';
export { memberLabel, useGroupAlertNotifications, useSelfAlerts } from './useGroupAlerts';

export default {
  id: 'alerts',
  hikeModes: ['group'],
  offlineNeeds: [],
} satisfies FeatureModule;
