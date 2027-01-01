import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { etaText, fill, formatDistance } from '../format';
import strings from '../strings';
import type { HikeView, PlacedWaypoint } from '../trail/progress';
import { WAYPOINT_ICONS } from './parts';

/**
 * The top of the map during a Hike: distance to the next Waypoint leads in large condensed
 * figures (Mobbin: Grab Driver turn banner), with the Waypoint name above and ETA beside it.
 * The orange progress bar carries Waypoint marks so "how far" and "how much is left" read as
 * one picture. Tapping opens the Waypoints list. A Deviation replaces it in the same place.
 */
export function NextWaypointBanner({
  view,
  placed,
  trailLengthM,
  onPress,
}: {
  view: HikeView | null;
  placed?: readonly PlacedWaypoint[];
  trailLengthM?: number;
  onPress?: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const next = view?.next ?? null;
  const water = next?.waypoint.type === 'water';
  const percent = view ? Math.round(view.progress * 100) : 0;
  const progressText = view ? fill(view.leg === 'up' ? s.progressUp : s.progressDown, { percent }) : '';

  const marks: { id: string; pct: number; isNext: boolean }[] = [];
  if (view && placed && trailLengthM && trailLengthM > 0) {
    for (const item of placed) {
      const frac = view.leg === 'up' ? item.alongM / trailLengthM : (trailLengthM - item.alongM) / trailLengthM;
      const pct = Math.max(0, Math.min(100, frac * 100));
      if (pct <= 2 || pct >= 99) continue;
      marks.push({ id: item.waypoint.id, pct, isNext: next?.waypoint.id === item.waypoint.id });
    }
  }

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
                size={22}
                color={water ? colors.onSky : colors.onTint}
              />
            </View>
            <View style={styles.grow}>
              <Text style={[textStyles.labelStrong, { color: colors.onPrimary, opacity: 0.9 }]} numberOfLines={1}>
                {next.waypoint.name}
              </Text>
              <View style={styles.distRow}>
                <Text style={[styles.distance, { color: colors.onPrimary }]} numberOfLines={1}>
                  {formatDistance(next.distanceM)}
                </Text>
                <Text style={[textStyles.labelStrong, styles.eta, { color: colors.peach }]} numberOfLines={1}>
                  {etaText(s, next.etaS)}
                </Text>
              </View>
            </View>
          </>
        ) : (
          <>
            <MaterialCommunityIcons
              name={view.leg === 'up' ? 'flag-variant' : 'home-map-marker'}
              size={26}
              color={colors.onPrimary}
            />
            <Text style={[textStyles.bodyStrong, styles.grow, { color: colors.onPrimary }]}>
              {view.leg === 'up' ? s.atTop : s.atJumpOff}
            </Text>
          </>
        )}
      </View>
      {view ? (
        <View style={styles.trackWrap}>
          <View style={[styles.track, { backgroundColor: colors.tint }]}>
            <View style={[styles.bar, { backgroundColor: colors.trail, width: `${percent}%` }]} />
          </View>
          {marks.map((mark) => (
            <View
              key={mark.id}
              pointerEvents="none"
              style={[
                styles.mark,
                {
                  left: `${mark.pct}%`,
                  backgroundColor: mark.isNext ? colors.onPrimary : colors.peach,
                  borderColor: colors.primary,
                },
              ]}
            />
          ))}
          <View
            pointerEvents="none"
            style={[
              styles.endMark,
              { backgroundColor: colors.onPrimary, borderColor: colors.primary },
            ]}
          />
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
    minHeight: 62,
    paddingVertical: 7,
    paddingLeft: 8,
    paddingRight: 12,
  },
  trackWrap: {
    position: 'relative',
    marginHorizontal: 14,
    marginBottom: 9,
    height: 8,
    justifyContent: 'center',
  },
  track: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 3,
  },
  mark: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    marginLeft: -4,
  },
  endMark: {
    position: 'absolute',
    right: -1,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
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
  distRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  distance: {
    ...textStyles.number,
    fontSize: 26,
    lineHeight: 28,
  },
  eta: {
    flexShrink: 1,
  },
});
