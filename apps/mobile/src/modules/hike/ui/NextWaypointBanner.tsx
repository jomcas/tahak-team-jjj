import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { etaText, fill, formatDistance } from '../format';
import strings from '../strings';
import type { HikeView } from '../trail/progress';
import { WAYPOINT_ICONS } from './parts';

/**
 * The top of the map during a Hike: the next Waypoint (type icon and name) with the distance
 * along the Trail and the ETA, in one olive banner like a turn card in a navigation app
 * (Mobbin refs: Grab Driver, Apple Maps). Two lines only, with the Trail progress as a thin
 * straight orange line inside its bottom edge (it replaces the dock's progress row). Tapping it opens
 * the Waypoints list. A Deviation replaces it in the same place.
 */
export function NextWaypointBanner({ view, onPress }: { view: HikeView | null; onPress?: () => void }) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const next = view?.next ?? null;
  const water = next?.waypoint.type === 'water';
  const percent = view ? Math.round(view.progress * 100) : 0;
  const progressText = view ? fill(view.leg === 'up' ? s.progressUp : s.progressDown, { percent }) : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLiveRegion="polite"
      accessibilityHint={s.toolWaypoints}
      accessibilityValue={view ? { min: 0, max: 100, now: percent, text: progressText } : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.banner, { backgroundColor: colors.primary, opacity: pressed ? 0.92 : 1 }]}
    >
      <View style={styles.row}>
      {!view ? (
        <Text style={[textStyles.bodyStrong, styles.grow, { color: colors.onPrimary }]}>{s.waitingForPosition}</Text>
      ) : next ? (
        <>
          <View style={[styles.tile, { backgroundColor: water ? colors.sky : colors.tint, borderColor: colors.trail }]}>
            <MaterialCommunityIcons
              name={WAYPOINT_ICONS[next.waypoint.type]}
              size={24}
              color={water ? colors.onSky : colors.onTint}
            />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.heading, { color: colors.onPrimary }]} numberOfLines={1}>
              {next.waypoint.name}
            </Text>
            <Text style={[styles.distance, { color: colors.peach }]} numberOfLines={1}>
              {fill(s.distanceEta, { distance: formatDistance(next.distanceM), eta: etaText(s, next.etaS) })}
            </Text>
          </View>
        </>
      ) : (
        <>
          <MaterialCommunityIcons name={view.leg === 'up' ? 'flag-variant' : 'home-map-marker'} size={26} color={colors.onPrimary} />
          <Text style={[textStyles.bodyStrong, styles.grow, { color: colors.onPrimary }]}>
            {view.leg === 'up' ? s.atTop : s.atJumpOff}
          </Text>
        </>
      )}
      </View>
      {view ? (
        <View style={[styles.track, { backgroundColor: colors.tint }]}>
          <View style={[styles.bar, { backgroundColor: colors.trail, width: `${percent}%` }]} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 58,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 12,
  },
  track: {
    height: 4,
    borderRadius: 2,
    marginHorizontal: 14,
    marginBottom: 8,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 2,
  },
  tile: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
  },
  distance: {
    ...textStyles.number,
    fontSize: 18,
    lineHeight: 22,
  },
});
