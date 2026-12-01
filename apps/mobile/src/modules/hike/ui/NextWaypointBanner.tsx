import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { etaText, fill, formatDistance } from '../format';
import strings from '../strings';
import type { HikeView } from '../trail/progress';
import { WAYPOINT_ICONS } from './parts';

/**
 * The top of the map during a Hike: the next Waypoint (type icon and name) with the distance
 * along the Trail and the ETA, in one olive banner like a turn card in a navigation app
 * (Mobbin refs: Grab Driver, Apple Maps). A Deviation replaces it in the same place.
 */
export function NextWaypointBanner({ view }: { view: HikeView | null }) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const next = view?.next ?? null;
  const water = next?.waypoint.type === 'water';

  return (
    <View accessibilityLiveRegion="polite" style={[styles.banner, { backgroundColor: colors.primary }]}>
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
            <Text style={[textStyles.label, { color: colors.onPrimary }]} numberOfLines={1}>
              {fill(s.nextWaypoint, { type: s[next.waypoint.type] })}
            </Text>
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
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 64,
    borderRadius: 16,
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 12,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  tile: {
    width: 46,
    height: 46,
    borderRadius: 23,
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
