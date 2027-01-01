import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Marker } from '@maplibre/maplibre-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';

/** A Group Hike member's dot, as the Hike screen hands it to the map (from the alerts module). */
export type MapMember = {
  id: string;
  /** Two letters on the dot, e.g. "AN". */
  initials: string;
  /** The caption above the dot, e.g. "Ana" or "Dina · 4 min" when out of range. */
  label: string;
  /** What a screen reader says for the dot. */
  accessibilityLabel: string;
  latitude: number;
  longitude: number;
  /** True when the radio link dropped or >90 s old; faded with dashed outline and clock badge. */
  outOfRange?: boolean;
  /** ADR 0004: olive, or red with an icon only during a Deviation or a Flare. */
  dot: { fill: 'olive' | 'danger'; icon: 'map-marker-alert' | 'alarm-light' | null; pulse: boolean };
};

/**
 * Group Hike members on the map (#24, docs/plan.md):
 * - Linked: olive dots with initials and name caption above.
 * - Out of range: faded dashed outline, clock badge, and "Name · 4 min" caption so an old
 *   position never looks live.
 * - Deviation / Flare: red dot with icon (and pulsing red ring during a Flare), preserved
 *   even if the radio link drops.
 */
export function MemberMarkers({
  members,
  onPress,
}: {
  members: readonly MapMember[];
  onPress: (member: MapMember) => void;
}) {
  return (
    <>
      {members.map((member) => (
        <Marker key={member.id} id={`member-${member.id}`} lngLat={[member.longitude, member.latitude]} anchor="bottom">
          <MemberDotView member={member} onPress={onPress} />
        </Marker>
      ))}
    </>
  );
}

const DOT = 36;
const RING = 64;

function MemberDotView({ member, onPress }: { member: MapMember; onPress: (member: MapMember) => void }) {
  const { colors } = useTheme();
  const danger = member.dot.fill === 'danger';
  const away = member.outOfRange === true;
  const fill = danger ? colors.danger : away ? colors.surface : colors.primary;
  const ink = danger ? colors.onDanger : away ? colors.ink : colors.onPrimary;
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!member.dot.pulse) return;
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1200, useNativeDriver: true }),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [member.dot.pulse, pulse]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={member.accessibilityLabel}
      onPress={() => onPress(member)}
      style={[styles.wrap, away && !danger ? styles.awayOpacity : null]}
      hitSlop={8}
    >
      <View
        style={[
          styles.caption,
          {
            backgroundColor: away && !danger ? colors.butter : colors.surface,
            borderColor: danger ? colors.danger : away ? colors.onButter : colors.line,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            textStyles.label,
            styles.captionText,
            { color: away && !danger ? colors.onButter : colors.ink },
          ]}
        >
          {member.label}
        </Text>
      </View>

      <View style={styles.ringBox}>
        {member.dot.pulse ? (
          <Animated.View
            style={[
              styles.ring,
              {
                borderColor: colors.danger,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.4] }) }],
              },
            ]}
          />
        ) : null}
        <View
          style={[
            styles.dot,
            {
              backgroundColor: fill,
              borderColor: away && !danger ? colors.onButter : colors.surface,
              borderStyle: away ? 'dashed' : 'solid',
            },
          ]}
        >
          <Text style={[styles.initials, { color: ink }]}>{member.initials}</Text>
        </View>
        {member.dot.icon ? (
          <View style={[styles.icon, { backgroundColor: colors.surface, borderColor: colors.danger }]}>
            <MaterialCommunityIcons name={member.dot.icon} size={14} color={colors.danger} />
          </View>
        ) : away ? (
          <View style={[styles.icon, { backgroundColor: colors.butter, borderColor: colors.onButter }]}>
            <MaterialCommunityIcons name="clock-outline" size={14} color={colors.onButter} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    // Anchored at bottom so the dot's centre sits on the member's position with caption above.
    marginBottom: -RING / 2,
  },
  awayOpacity: {
    opacity: 0.85,
  },
  ringBox: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 4,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: 13,
    fontWeight: '700',
  },
  icon: {
    position: 'absolute',
    top: 8,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    marginBottom: -8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  captionText: {
    fontSize: 12,
  },
});
