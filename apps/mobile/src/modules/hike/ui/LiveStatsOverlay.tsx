import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill, formatDistance } from '../format';
import strings from '../strings';
import {
  averagePaceSPerKm,
  formatClock,
  formatPace,
  formatSteps,
  getElapsedSeconds,
  getMovingSeconds,
  type HikeRecording,
} from '../trail/recording';

/**
 * Strava-inspired full-screen live metrics view inside Hike mode:
 * giant ticking HH:MM:SS stopwatch, Distance, Steps, Elevation Gain (with current/max),
 * Avg Pace, Km Splits bars, Pause/Resume, and Time-lapse preview.
 * Leaves the top-right floating SOS pill unobstructed (ADR 0004).
 */
export function LiveStatsOverlay({
  trailName,
  recording,
  topClearance,
  onTogglePause,
  onOpenTimelapse,
  onCollapse,
}: {
  trailName: string;
  recording: HikeRecording;
  topClearance: number;
  onTogglePause: () => void;
  onOpenTimelapse: () => void;
  onCollapse: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const movingS = getMovingSeconds(recording, now);
  const elapsedS = getElapsedSeconds(recording, now);
  const paused = recording.pausedAtMs !== null;
  const paceS = averagePaceSPerKm(recording.distanceM, movingS);
  const maxSplitS = recording.splits.reduce((m, split) => Math.max(m, split.paceSPerKm), 1);

  const elevGainText = fill(s.splitElevGain, { m: Math.round(recording.elevationGainM) });
  const currentElevText =
    recording.currentElevationM !== null
      ? fill(s.statCurrentElev, { elevation: Math.round(recording.currentElevationM) })
      : null;
  const maxElevText =
    recording.maxElevationM !== null ? `${Math.round(recording.maxElevationM)} m` : '–';
  const maxElevLine = `${s.statMaxElev}: ${maxElevText}`;
  const totalTimeText = formatClock(elapsedS);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.page,
          paddingTop: topClearance + 4,
          paddingBottom: Math.max(insets.bottom, 14),
        },
      ]}
    >
      <View style={[styles.topBar, { borderBottomColor: colors.line }]}>
        <View style={styles.grow}>
          <Text numberOfLines={1} style={[textStyles.heading, { color: colors.ink }]}>
            {s.liveStatsTitle}
          </Text>
          <Text numberOfLines={1} style={[textStyles.label, { color: colors.muted }]}>
            {trailName}
          </Text>
        </View>
        {paused ? (
          <View style={[styles.pausedBadge, { backgroundColor: colors.butter }]}>
            <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>{s.liveStatsPaused}</Text>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.collapseLiveStats}
          onPress={onCollapse}
          style={({ pressed }) => [
            styles.collapseBtn,
            { backgroundColor: colors.surface, borderColor: colors.line, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <MaterialCommunityIcons name="arrow-collapse" size={22} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={[styles.clockCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.statMovingTime}</Text>
          <Text style={[styles.giantClock, { color: colors.ink }]}>{formatClock(movingS)}</Text>
          <View style={styles.subTimeRow}>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.statTotalTime}</Text>
            <Text style={[textStyles.labelStrong, styles.tabular, { color: colors.ink }]}>{totalTimeText}</Text>
          </View>
        </View>

        <View style={styles.grid}>
          <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.statDistance}</Text>
            <Text style={[styles.metricValue, { color: colors.ink }]}>
              {formatDistance(recording.distanceM)}
            </Text>
          </View>

          <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.statSteps}</Text>
            <Text style={[styles.metricValue, { color: colors.trail }]}>
              {formatSteps(recording.steps)}
            </Text>
          </View>

          <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.statElevGain}</Text>
            <Text style={[styles.metricValue, { color: colors.ink }]}>{elevGainText}</Text>
            {currentElevText ? (
              <Text numberOfLines={1} style={[textStyles.label, styles.tabular, { color: colors.muted }]}>
                {currentElevText}
              </Text>
            ) : null}
          </View>

          <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.statAvgPace}</Text>
            <Text style={[styles.metricValue, { color: colors.ink }]}>{formatPace(paceS)}</Text>
            <Text numberOfLines={1} style={[textStyles.label, styles.tabular, { color: colors.muted }]}>
              {maxElevLine}
            </Text>
          </View>
        </View>

        <Text style={[textStyles.label, { color: colors.muted }]}>{s.liveStatsStepsNote}</Text>

        <View style={[styles.splitsCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Text style={[textStyles.heading, { color: colors.ink }]}>{s.splitsHeading}</Text>
          {recording.splits.length === 0 ? (
            <Text style={[textStyles.body, { color: colors.muted }]}>{s.splitsEmpty}</Text>
          ) : (
            <View style={styles.splitsList}>
              {recording.splits.map((split) => {
                const widthPct = Math.max(22, Math.round((split.paceSPerKm / maxSplitS) * 100));
                const elevText =
                  split.elevationDeltaM >= 0
                    ? fill(s.splitElevGain, { m: split.elevationDeltaM })
                    : fill(s.splitElevLoss, { m: Math.abs(split.elevationDeltaM) });
                return (
                  <View key={split.km} style={styles.splitRow}>
                    <Text style={[textStyles.labelStrong, styles.splitKm, { color: colors.ink }]}>
                      {fill(s.splitKm, { km: split.km })}
                    </Text>
                    <View style={[styles.splitBarTrack, { backgroundColor: colors.page }]}>
                      <View
                        style={[
                          styles.splitBarFill,
                          { width: `${widthPct}%`, backgroundColor: colors.trail },
                        ]}
                      />
                    </View>
                    <Text style={[textStyles.labelStrong, styles.splitPace, { color: colors.ink }]}>
                      {formatPace(split.paceSPerKm)}
                    </Text>
                    <Text style={[textStyles.label, styles.splitElev, { color: colors.muted }]}>
                      {elevText}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.line, backgroundColor: colors.surface }]}>
        <Pressable
          accessibilityRole="button"
          onPress={onOpenTimelapse}
          style={({ pressed }) => [
            styles.secondaryBtn,
            { backgroundColor: colors.tint, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <MaterialCommunityIcons name="play-circle-outline" size={22} color={colors.onTint} />
          <Text style={[textStyles.bodyStrong, { color: colors.onTint }]}>{s.timelapseOpen}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onTogglePause}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: paused ? colors.primary : colors.butter,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name={paused ? 'play' : 'pause'}
            size={24}
            color={paused ? colors.onPrimary : colors.onButter}
          />
          <Text
            style={[
              textStyles.bodyStrong,
              { color: paused ? colors.onPrimary : colors.onButter },
            ]}
          >
            {paused ? s.liveStatsResume : s.liveStatsPause}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  grow: {
    flex: 1,
  },
  pausedBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  collapseBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  clockCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 4,
  },
  giantClock: {
    ...textStyles.number,
    fontSize: 60,
    lineHeight: 66,
  },
  subTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    width: '48.2%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  metricValue: {
    ...textStyles.number,
    fontSize: 30,
    lineHeight: 34,
  },
  splitsCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  splitsList: {
    gap: 8,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  splitKm: {
    width: 58,
    fontVariant: ['tabular-nums'],
  },
  splitBarTrack: {
    flex: 1,
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
  },
  splitBarFill: {
    height: '100%',
    borderRadius: 6,
  },
  splitPace: {
    width: 68,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  splitElev: {
    width: 54,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  primaryBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
});
