import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import alertStrings from '../../alerts/strings';
import { fill } from '../format';

export type CrewStripAvatar = {
  id: string;
  initials: string;
  outOfRange: boolean;
};

export type CrewStripState =
  | { kind: 'ok'; count: number }
  | { kind: 'away-one'; name: string; age: string }
  | { kind: 'away-many'; count: number }
  | { kind: 'reconnecting' };

/**
 * The one calm element a Group Hike adds to the active map, sitting directly under
 * NextWaypointBanner (and never shown in Solo Hike). Replaced by GroupAlertBanners when
 * anyone is in a Deviation or Flare.
 *
 * ADR 0004: olive/neutral when everyone is linked, amber/butter when out of range or
 * reconnecting, never red.
 */
export function CrewStrip({
  avatars,
  state,
  onPress,
}: {
  avatars: readonly CrewStripAvatar[];
  state: CrewStripState;
  onPress: () => void;
}) {
  const sa = useStrings(alertStrings);
  const { colors } = useTheme();
  const caution = state.kind !== 'ok';

  const label =
    state.kind === 'ok'
      ? fill(sa.crewAll, { count: String(state.count) })
      : state.kind === 'away-one'
        ? fill(sa.crewAway, { name: state.name, age: state.age })
        : state.kind === 'away-many'
          ? fill(sa.crewAwayMany, { count: String(state.count) })
          : sa.reconnecting;

  const shownAvatars = avatars.slice(0, 4);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={sa.crewHint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.strip,
        {
          backgroundColor: caution ? colors.butter : colors.surface,
          borderColor: caution ? colors.onButter : colors.line,
          opacity: pressed ? 0.88 : 1,
        },
      ]}
    >
      <View style={styles.avatars}>
        {shownAvatars.map((avatar, index) => (
          <View
            key={avatar.id}
            style={[
              styles.avatar,
              index > 0 ? styles.overlap : null,
              {
                backgroundColor: avatar.outOfRange ? colors.surface : colors.primary,
                borderColor: avatar.outOfRange
                  ? caution
                    ? colors.onButter
                    : colors.muted
                  : caution
                    ? colors.butter
                    : colors.surface,
                borderStyle: avatar.outOfRange ? 'dashed' : 'solid',
                opacity: avatar.outOfRange ? 0.78 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.initials,
                { color: avatar.outOfRange ? colors.ink : colors.onPrimary },
              ]}
            >
              {avatar.initials}
            </Text>
          </View>
        ))}
      </View>
      <Text
        numberOfLines={1}
        style={[textStyles.labelStrong, styles.grow, { color: caution ? colors.onButter : colors.ink }]}
      >
        {label}
      </Text>
      <MaterialCommunityIcons
        name="chevron-right"
        size={20}
        color={caution ? colors.onButter : colors.muted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  avatars: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlap: {
    marginLeft: -7,
  },
  initials: {
    fontSize: 11,
    fontWeight: '700',
  },
  grow: {
    flex: 1,
  },
});
