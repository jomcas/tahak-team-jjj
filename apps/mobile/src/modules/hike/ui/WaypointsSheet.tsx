import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { usePreferences, useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { localizedPlaceName, waterWaypointBadges, type Waypoint } from '../../destination-pack';
import { etaText, fill, formatDistance } from '../format';
import strings from '../strings';
import type { HikeView, PlacedWaypoint } from '../trail/progress';
import { buildElevationProfile, buildWaypointTimeline } from './hikeModeHelpers';
import { WAYPOINT_ICONS } from './parts';

/**
 * Waypoints & elevation sheet inside full-screen Hike mode (inspired by AllTrails):
 * - Tap-to-inspect elevation bars when Waypoints have elevationM
 * - Passed / next / upcoming timeline with distance, ETA, and "Show on map"
 */
export function WaypointsSheet({
  placed,
  trailLengthM,
  view,
  onShowWaypoint,
}: {
  placed: readonly PlacedWaypoint[];
  trailLengthM: number;
  view: HikeView | null;
  onShowWaypoint: (waypoint: Waypoint) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const { language } = usePreferences();
  const rows = useMemo(() => buildWaypointTimeline(placed, view), [placed, view]);
  const elevation = useMemo(() => buildElevationProfile(placed, trailLengthM), [placed, trailLengthM]);
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);

  const selectedPoint = useMemo(() => {
    if (!elevation) return null;
    return (
      elevation.points.find((p) => p.id === selectedPointId) ??
      elevation.points.find((p) => p.id === view?.next?.waypoint.id) ??
      elevation.points[0]
    );
  }, [elevation, selectedPointId, view?.next?.waypoint.id]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {elevation && selectedPoint ? (
        <View style={[styles.profileCard, { backgroundColor: colors.page, borderColor: colors.line }]}>
          <View style={styles.profileHeader}>
            <Text numberOfLines={1} style={[textStyles.labelStrong, styles.grow, { color: colors.ink }]}>
              {selectedPoint.name}
            </Text>
            <View style={[styles.callout, { backgroundColor: colors.ink }]}>
              <Text style={[textStyles.labelStrong, styles.tabular, { color: colors.page }]}>
                {fill(s.elevationReadout, {
                  distance: formatDistance(selectedPoint.alongM),
                  elevation: Math.round(selectedPoint.elevationM),
                })}
              </Text>
            </View>
          </View>

          <View style={styles.barsRow}>
            {elevation.points.map((point) => {
              const active = point.id === selectedPoint.id;
              const barHeight = 18 + Math.round(point.yFraction * 58);
              return (
                <Pressable
                  key={point.id}
                  accessibilityRole="button"
                  accessibilityLabel={point.name}
                  onPress={() => setSelectedPointId(point.id)}
                  style={styles.barColumn}
                >
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: barHeight,
                          backgroundColor: active ? colors.trail : colors.peach,
                          borderColor: active ? colors.trailOutline : colors.trail,
                        },
                      ]}
                    />
                  </View>
                  <View
                    style={[
                      styles.barDot,
                      {
                        backgroundColor: active ? colors.trail : colors.muted,
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
          <Text style={[textStyles.label, { color: colors.muted }]}>{s.elevationTapHint}</Text>
        </View>
      ) : null}

      {rows.length === 0 ? (
        <Text style={[textStyles.body, { color: colors.muted }]}>{s.noWaypointsOnTrail}</Text>
      ) : (
        <View style={styles.timeline}>
          {rows.map((row, index) => {
            const { waypoint } = row.placed;
            const name = localizedPlaceName(waypoint, language);
            const badges = waterWaypointBadges(waypoint, language, s);
            const isLast = index === rows.length - 1;
            const isDone = row.status === 'done';
            const isNext = row.status === 'next';
            const metaText = isDone
              ? s.waypointPassed
              : fill(s.distanceEta, {
                  distance: formatDistance(row.remainingM ?? 0),
                  eta: etaText(s, row.etaS ?? 0),
                });

            return (
              <View key={waypoint.id} style={styles.row}>
                <View style={styles.rail}>
                  <View
                    style={[
                      styles.circle,
                      isDone
                        ? { backgroundColor: colors.primary, borderColor: colors.primary }
                        : isNext
                          ? { backgroundColor: colors.tint, borderColor: colors.trail }
                          : { backgroundColor: colors.surface, borderColor: colors.line },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={isDone ? 'check' : WAYPOINT_ICONS[waypoint.type]}
                      size={14}
                      color={isDone ? colors.onPrimary : isNext ? colors.onTint : colors.muted}
                    />
                  </View>
                  {isLast ? null : (
                    <View
                      style={[
                        styles.connector,
                        { backgroundColor: isDone ? colors.trail : colors.line },
                      ]}
                    />
                  )}
                </View>

                <View style={styles.info}>
                  <View style={styles.infoText}>
                    <Text numberOfLines={2} style={[textStyles.bodyStrong, { color: colors.ink }]}>
                      {name}
                    </Text>
                    <View style={styles.metaRow}>
                      <View
                        style={
                          isNext
                            ? [styles.nextPill, { backgroundColor: colors.peach }]
                            : undefined
                        }
                      >
                        <Text
                          style={[
                            textStyles.labelStrong,
                            styles.tabular,
                            { color: isNext ? colors.onPeach : colors.muted },
                          ]}
                        >
                          {metaText}
                        </Text>
                      </View>
                    </View>
                    {badges ? (
                      <View style={styles.badgeRow}>
                        <View style={[styles.waterPill, { backgroundColor: colors.butter }]}>
                          <MaterialCommunityIcons name="alert-outline" size={12} color={colors.onButter} />
                          <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>{badges.treatLabel}</Text>
                        </View>
                        {badges.seasonalLabel ? (
                          <View style={[styles.waterPill, { backgroundColor: colors.butter }]}>
                            <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>
                              {badges.seasonalLabel}
                            </Text>
                          </View>
                        ) : null}
                        {badges.locationHint ? (
                          <View
                            style={[styles.waterPillNeutral, { backgroundColor: colors.page, borderColor: colors.line }]}
                          >
                            <Text style={[textStyles.label, { color: colors.muted }]}>{badges.locationHint}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={fill(s.waypointShowOnMap, { name })}
                    onPress={() => onShowWaypoint(waypoint)}
                    style={({ pressed }) => [
                      styles.mapButton,
                      { backgroundColor: colors.page, borderColor: colors.line, opacity: pressed ? 0.75 : 1 },
                    ]}
                  >
                    <MaterialCommunityIcons name="map-search-outline" size={20} color={colors.ink} />
                  </Pressable>
                </View>
              </View>
            );
          })}
          {rows.some((r) => r.placed.waypoint.type === 'water') ? (
            <View style={[styles.waterTrailNote, { backgroundColor: colors.page, borderColor: colors.line }]}>
              <Text style={[textStyles.label, { color: colors.muted }]}>
                <Text style={[textStyles.labelStrong, { color: colors.ink }]}>{s.waterTrailNoteTitle} </Text>
                {rows.some((r) => r.placed.waypoint.type === 'water' && Boolean(r.placed.waypoint.note && /seasonal/i.test(r.placed.waypoint.note)))
                  ? s.waterTrailNoteSeasonal
                  : s.waterTrailNoteDefault}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 14,
    gap: 14,
  },
  profileCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  grow: {
    flex: 1,
  },
  callout: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    height: 92,
    paddingTop: 6,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    height: '100%',
  },
  barTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '72%',
    maxWidth: 28,
    borderRadius: 6,
    borderWidth: 1,
  },
  barDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  timeline: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  rail: {
    width: 28,
    alignItems: 'center',
  },
  circle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connector: {
    flex: 1,
    width: 3,
    minHeight: 20,
    marginVertical: 2,
    borderRadius: 1.5,
  },
  info: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingBottom: 14,
  },
  infoText: {
    flex: 1,
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  nextPill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  tabular: {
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
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  waterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  waterPillNeutral: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  waterTrailNote: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: 4,
  },
});
