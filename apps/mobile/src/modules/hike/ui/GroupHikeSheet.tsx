import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { GroupHikeCard, SimulatedMemberControls, type AlertPosition } from '../../alerts';
import { fill } from '../format';
import type { MapMember } from '../map/MemberMarkers';
import strings from '../strings';

/**
 * Group sheet inside full-screen Hike mode (shown in the dock only when a Group Hike is active
 * or simulated members exist). Combines GroupHikeCard (status + QR modal) with per-member
 * "Show on map" buttons.
 */
export function GroupHikeSheet({
  hikeId,
  members,
  showSimMemberControls,
  onAddSimulatedMember,
  onShowMember,
}: {
  hikeId: number;
  members: readonly MapMember[];
  showSimMemberControls: boolean;
  onAddSimulatedMember: () => void;
  onShowMember: (position: AlertPosition) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <GroupHikeCard hikeId={hikeId} />

      {members.length > 0 ? (
        <View style={[styles.memberList, { borderColor: colors.line }]}>
          {members.map((member, index) => {
            const alerting = member.dot.fill === 'danger';
            return (
              <View
                key={member.id}
                style={[
                  styles.memberRow,
                  index < members.length - 1 ? { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth } : null,
                ]}
              >
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: alerting ? colors.danger : colors.primary },
                  ]}
                >
                  {alerting ? (
                    <MaterialCommunityIcons
                      name={member.dot.icon ?? 'alert-outline'}
                      size={18}
                      color={colors.onDanger}
                    />
                  ) : (
                    <Text style={[textStyles.labelStrong, { color: colors.onPrimary }]}>{member.initials}</Text>
                  )}
                </View>
                <View style={styles.grow}>
                  <Text numberOfLines={1} style={[textStyles.bodyStrong, { color: colors.ink }]}>
                    {member.label}
                  </Text>
                  <Text style={[textStyles.label, { color: alerting ? colors.dangerIcon : colors.muted }]}>
                    {alerting ? s.groupMemberAlert : s.groupMemberOk}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={fill(s.groupShowMember, { name: member.label })}
                  onPress={() => onShowMember({ latitude: member.latitude, longitude: member.longitude })}
                  style={({ pressed }) => [
                    styles.mapButton,
                    { backgroundColor: colors.page, borderColor: colors.line, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <MaterialCommunityIcons name="map-search-outline" size={20} color={colors.ink} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {showSimMemberControls ? <SimulatedMemberControls card onAdd={onAddSimulatedMember} /> : null}

      <Text style={[textStyles.label, { color: colors.muted }]}>{s.groupEmptyNote}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 14,
    gap: 12,
  },
  memberList: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
  },
  mapButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
