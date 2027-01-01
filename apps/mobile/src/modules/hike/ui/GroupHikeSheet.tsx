import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import {
  formatLastSeenAge,
  groupSession,
  initials,
  memberLabel,
  SimulatedMemberControls,
  useGroupSession,
  type AlertPosition,
  type CrewOrderRow,
} from '../../alerts';
import alertStrings from '../../alerts/strings';
import { MAX_MEMBERS } from '../../alerts/groupMessage';
import type { GroupSessionError } from '../../alerts/groupSession';
import { fill, formatDistance } from '../format';
import strings from '../strings';
import { PanelButton } from './parts';

function sessionErrorText(sa: (typeof alertStrings)['en'], error: GroupSessionError): string {
  switch (error) {
    case 'unavailable':
      return sa.groupErrorUnavailable;
    case 'permission':
      return sa.groupErrorPermission;
    case 'full':
      return fill(sa.groupErrorFull, { count: String(MAX_MEMBERS) });
    case 'bad-code':
      return sa.groupErrorBadCode;
    case 'timeout':
      return sa.joinLateBody;
    case 'radio':
    default:
      return sa.groupErrorRadio;
  }
}

/**
 * Upgraded Group sheet inside full-screen Hike mode (Phase 4):
 * - Single walking-order roster ("Front of the group first"), including this phone, with exact
 *   state per hiker (On the Trail, Last seen 4 min ago, Off the Trail · 62 m, Fired the Flare)
 *   and relative position ("180 m ahead", "130 m behind", or "320 m north").
 * - Leader gets "Add someone" to reopen the QR lobby for late arrivals.
 * - Member gets an inline confirmation before leaving so one accidental tap can't leave.
 */
export function GroupHikeSheet({
  hikeId,
  rows,
  now,
  showSimMemberControls,
  onAddSimulatedMember,
  onAddSomeone,
  onShowMember,
  onLeftGroup,
}: {
  hikeId: number;
  rows: readonly CrewOrderRow[];
  now: number;
  showSimMemberControls: boolean;
  onAddSimulatedMember: () => void;
  onAddSomeone: () => void;
  onShowMember: (position: AlertPosition) => void;
  onLeftGroup: () => void;
}) {
  const s = useStrings(strings);
  const sa = useStrings(alertStrings);
  const { colors } = useTheme();
  const view = useGroupSession();
  const [confirmLeave, setConfirmLeave] = useState(false);

  const group = view.hikeId === hikeId ? view.group : null;
  const error = view.hikeId === hikeId ? view.error : null;
  const role = group?.role ?? null;
  const isLeader = role === 'leader' && group?.status === 'leading';
  const isMember =
    role === 'member' &&
    (group?.status === 'joining' || group?.status === 'joined' || group?.status === 'reconnecting');

  const formatRelative = (row: CrewOrderRow): string | null => {
    if (!row.relative) return null;
    const dist = formatDistance(row.relative.distanceM);
    if (row.relative.kind === 'ahead') return fill(sa.ahead, { distance: dist });
    if (row.relative.kind === 'behind') return fill(sa.behind, { distance: dist });
    const dirKey = `dir_${row.relative.compass}` as const;
    return fill(sa.awayDirection, { distance: dist, direction: sa[dirKey] });
  };

  const renderStatus = (row: CrewOrderRow) => {
    if (row.isSelf) return null;
    if (row.status === 'flare') {
      return (
        <View style={styles.statusRow}>
          <MaterialCommunityIcons name="alarm-light" size={15} color={colors.dangerIcon} />
          <Text style={[textStyles.labelStrong, { color: colors.dangerIcon }]}>{sa.statusFlareRow}</Text>
        </View>
      );
    }
    if (row.status === 'deviation') {
      const label =
        row.offTrailM !== null
          ? fill(sa.statusOffRow, { distance: formatDistance(row.offTrailM) })
          : sa.statusOffRowNoDistance;
      return (
        <View style={styles.statusRow}>
          <MaterialCommunityIcons name="map-marker-alert" size={15} color={colors.dangerIcon} />
          <Text style={[textStyles.labelStrong, { color: colors.dangerIcon }]}>{label}</Text>
        </View>
      );
    }
    if (row.outOfRange) {
      const age = formatLastSeenAge(row.lastSeenAt, now, sa);
      return (
        <View style={styles.statusRow}>
          <MaterialCommunityIcons name="clock-outline" size={15} color={colors.onButter} />
          <Text style={[textStyles.label, { color: colors.muted }]}>
            {fill(sa.lastSeen, { age })}
          </Text>
        </View>
      );
    }
    if (!row.position) {
      return <Text style={[textStyles.label, { color: colors.muted }]}>{sa.noPositionYet}</Text>;
    }
    return (
      <View style={styles.statusRow}>
        <MaterialCommunityIcons name="check" size={15} color={colors.primary} />
        <Text style={[textStyles.label, { color: colors.muted }]}>{sa.onTrail}</Text>
      </View>
    );
  };

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content}>
        {group?.status === 'reconnecting' ? (
          <View style={[styles.cautionBox, { backgroundColor: colors.butter }]}>
            <MaterialCommunityIcons name="link-variant-off" size={20} color={colors.onButter} />
            <View style={styles.grow}>
              <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>{sa.reconnecting}</Text>
              <Text style={[textStyles.label, { color: colors.onButter }]}>{sa.reconnectingNote}</Text>
            </View>
          </View>
        ) : null}

        {group?.status === 'dissolved' ? (
          <View style={[styles.cautionBox, { backgroundColor: colors.butter }]}>
            <MaterialCommunityIcons name="information-outline" size={20} color={colors.onButter} />
            <Text style={[textStyles.labelStrong, styles.grow, { color: colors.onButter }]}>
              {group.endReason === 'leader-lost' ? sa.groupLeaderLost : sa.groupEndedByLeader}
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.cautionBox, { backgroundColor: colors.butter }]}>
            <MaterialCommunityIcons name="alert-outline" size={20} color={colors.onButter} />
            <View style={styles.grow}>
              <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>
                {sessionErrorText(sa, error)}
              </Text>
            </View>
            {error !== 'unavailable' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void groupSession.retry()}
                style={({ pressed }) => [
                  styles.retryBtn,
                  { backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[textStyles.labelStrong, { color: colors.ink }]}>{sa.groupTryAgain}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {rows.length > 0 ? (
          <>
            <View style={styles.orderRow}>
              <MaterialCommunityIcons name="sort" size={16} color={colors.muted} />
              <Text style={[textStyles.label, { color: colors.muted }]}>{sa.rosterOrder}</Text>
            </View>

            <View style={[styles.roster, { borderColor: colors.line, backgroundColor: colors.surface }]}>
              {rows.map((row, index) => {
                const danger = row.status !== 'ok';
                const displayName = row.isSelf
                  ? fill(sa.memberYou, { name: row.name })
                  : memberLabel({ name: row.name, simulated: row.simulated }, sa);
                const relText = formatRelative(row);
                const position = row.position;

                return (
                  <View
                    key={row.id}
                    style={[
                      styles.memberRow,
                      index < rows.length - 1
                        ? { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth }
                        : null,
                    ]}
                  >
                    {row.isSelf ? (
                      <View style={[styles.selfHalo, { backgroundColor: colors.sky }]}>
                        <View style={[styles.selfDot, { backgroundColor: colors.gps, borderColor: colors.surface }]} />
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.avatar,
                          {
                            backgroundColor: danger
                              ? colors.danger
                              : row.outOfRange
                                ? colors.page
                                : colors.primary,
                            borderColor: danger
                              ? colors.danger
                              : row.outOfRange
                                ? colors.onButter
                                : colors.primary,
                            borderStyle: row.outOfRange && !danger ? 'dashed' : 'solid',
                          },
                        ]}
                      >
                        {danger ? (
                          <MaterialCommunityIcons
                            name={row.status === 'flare' ? 'alarm-light' : 'map-marker-alert'}
                            size={18}
                            color={colors.onDanger}
                          />
                        ) : (
                          <Text
                            style={[
                              textStyles.labelStrong,
                              { color: row.outOfRange ? colors.ink : colors.onPrimary },
                            ]}
                          >
                            {initials(row.name)}
                          </Text>
                        )}
                      </View>
                    )}

                    <View style={styles.grow}>
                      <View style={styles.nameLine}>
                        <Text numberOfLines={1} style={[textStyles.bodyStrong, styles.nameText, { color: colors.ink }]}>
                          {displayName}
                        </Text>
                        {row.isLeader ? (
                          <View style={[styles.leaderBadge, { backgroundColor: colors.tint }]}>
                            <Text style={[textStyles.label, { color: colors.onTint }]}>{sa.leaderBadge}</Text>
                          </View>
                        ) : null}
                      </View>
                      {renderStatus(row)}
                    </View>

                    {!row.isSelf && relText ? (
                      <Text style={[textStyles.labelStrong, styles.numbers, { color: colors.muted }]}>
                        {relText}
                      </Text>
                    ) : null}

                    {!row.isSelf && position ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={fill(s.groupShowMember, { name: displayName })}
                        onPress={() => onShowMember(position)}
                        style={({ pressed }) => [
                          styles.mapButton,
                          { backgroundColor: colors.page, borderColor: colors.line, opacity: pressed ? 0.75 : 1 },
                        ]}
                      >
                        <MaterialCommunityIcons name="crosshairs-gps" size={20} color={colors.ink} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {showSimMemberControls ? <SimulatedMemberControls card onAdd={onAddSimulatedMember} /> : null}

        <Text style={[textStyles.label, { color: colors.muted }]}>{s.groupEmptyNote}</Text>
      </ScrollView>

      {isLeader || isMember ? (
        <View style={[styles.footer, { borderTopColor: colors.line, backgroundColor: colors.surface }]}>
          {isLeader ? (
            <PanelButton label={sa.addSomeone} icon="qrcode" kind="tint" onPress={onAddSomeone} />
          ) : confirmLeave ? (
            <View style={styles.confirmBox}>
              <View style={[styles.cautionBox, { backgroundColor: colors.butter }]}>
                <MaterialCommunityIcons name="link-variant-off" size={20} color={colors.onButter} />
                <Text style={[textStyles.label, styles.grow, { color: colors.onButter }]}>
                  {sa.leaveBody}
                </Text>
              </View>
              <View style={styles.confirmRow}>
                <View style={styles.grow}>
                  <PanelButton label={sa.stay} onPress={() => setConfirmLeave(false)} />
                </View>
                <View style={styles.grow}>
                  <PanelButton
                    label={sa.groupLeave}
                    kind="tint"
                    onPress={() => {
                      setConfirmLeave(false);
                      void groupSession.end().then(onLeftGroup);
                    }}
                  />
                </View>
              </View>
            </View>
          ) : (
            <PanelButton
              label={sa.groupLeave}
              icon="account-arrow-right"
              kind="tint"
              accessibilityHint={sa.groupLeaveHint}
              onPress={() => setConfirmLeave(true)}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    padding: 14,
    gap: 12,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roster: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  selfHalo: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selfDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 3,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nameText: {
    flexShrink: 1,
  },
  leaderBadge: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 6,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  numbers: {
    fontVariant: ['tabular-nums'],
  },
  mapButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cautionBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
  },
  retryBtn: {
    paddingHorizontal: 10,
    minHeight: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  confirmBox: {
    gap: 10,
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 8,
  },
});
