import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import strings from '../strings';
import type { HikeView } from '../trail/progress';
import {
  formatCompactClock,
  formatCompactDistance,
  formatCompactElevation,
  getMovingSeconds,
  type HikeRecording,
} from '../trail/recording';
import { EndSuggestion } from './EndSuggestion';
import type { IconName } from './parts';

export type DockToolItem = {
  id: string;
  label: string;
  icon: IconName;
  primary?: boolean;
};

/**
 * Full-screen Hike mode's bottom dock, kept to two rows (Mobbin: Strava and AllTrails
 * recording screens):
 * - A three-number stats strip (moving time, distance or off-trail distance, elev gain) in
 *   large 26 pt figures readable in full sun. Tapping opens Live Stats (where Steps, splits
 *   and Pause live).
 * - Three buttons: Ask on the left, the camera for a Memory in the middle, and More on the
 *   right. No orange badge on More (orange is reserved for the Trail).
 */
export function HikeDock({
  recording,
  view,
  deviation,
  left,
  right,
  onCapture,
  prompt,
  onExpandStats,
  onSelectTool,
  onEnd,
  onDismissEnd,
}: {
  recording: HikeRecording;
  view: HikeView | null;
  deviation: { startedMs: number; offTrailM: number } | null;
  left: DockToolItem | null;
  right: DockToolItem;
  onCapture: () => void;
  /** A question for the hiker (the way down), shown in place of the stats. */
  prompt?: ReactNode;
  onExpandStats: () => void;
  onSelectTool: (id: string) => void;
  onEnd: () => void;
  onDismissEnd: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const paused = recording.pausedAtMs !== null;
  const dist = formatCompactDistance(deviation ? deviation.offTrailM : recording.distanceM);
  const elev = formatCompactElevation(recording.elevationGainM);
  const stats = [
    { label: s.statTime, value: formatCompactClock(getMovingSeconds(recording, now)), unit: '', flex: 1.25 },
    {
      label: deviation ? s.statOffTrail : s.statDistance,
      value: dist.value,
      unit: dist.unit,
      flex: 1,
    },
    { label: s.statElevGain, value: elev.value, unit: elev.unit, flex: 1 },
  ];

  return (
    <View
      style={[
        styles.dock,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          paddingBottom: Math.max(insets.bottom, 10) + 6,
        },
      ]}
    >
      {view?.suggestEnd ? (
        <EndSuggestion onEnd={onEnd} onDismiss={onDismissEnd} />
      ) : prompt ? (
        prompt
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.expandLiveStats}
          onPress={onExpandStats}
          style={({ pressed }) => [styles.stats, { opacity: pressed ? 0.7 : 1 }]}
        >
          {stats.map((stat) => (
            <View key={stat.label} style={[styles.stat, { flex: stat.flex }]}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={1.2}
                style={[styles.statValue, { color: colors.ink }]}
              >
                {stat.value}
                {stat.unit ? <Text style={[textStyles.label, { color: colors.muted }]}>{stat.unit}</Text> : null}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={1.2}
                style={[textStyles.label, styles.statLabel, { color: colors.muted }]}
              >
                {stat.label}
              </Text>
            </View>
          ))}
          <MaterialCommunityIcons name="chevron-up" size={20} color={colors.muted} />
          {paused ? (
            <View style={[styles.pausedPill, { backgroundColor: colors.butter }]}>
              <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>{s.liveStatsPaused}</Text>
            </View>
          ) : null}
        </Pressable>
      )}

      <View style={styles.toolsRow}>
        <View style={styles.side}>
          {left ? <ToolButton tool={left} onPress={() => onSelectTool(left.id)} /> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.memoryCapture}
          onPress={onCapture}
          style={({ pressed }) => [
            styles.camera,
            { backgroundColor: colors.primary, borderColor: colors.tint, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <MaterialCommunityIcons name="camera-outline" size={30} color={colors.onPrimary} />
        </Pressable>
        <View style={styles.side}>
          <ToolButton tool={right} onPress={() => onSelectTool(right.id)} />
        </View>
      </View>
    </View>
  );
}

function ToolButton({ tool, onPress }: { tool: DockToolItem; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tool.label}
      onPress={onPress}
      style={({ pressed }) => [styles.toolButton, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.toolIconBox, { backgroundColor: colors.page, borderColor: colors.line }]}>
        <MaterialCommunityIcons name={tool.icon} size={22} color={colors.ink} />
      </View>
      <Text numberOfLines={1} style={[textStyles.labelStrong, { color: colors.ink }]}>
        {tool.label}
      </Text>
    </Pressable>
  );
}

const CAMERA = 64;

const styles = StyleSheet.create({
  dock: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    paddingHorizontal: 16,
    gap: 8,
    elevation: 6,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    gap: 8,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    ...textStyles.number,
    fontSize: 26,
    lineHeight: 30,
  },
  statLabel: {
    fontSize: 12,
    lineHeight: 15,
  },
  pausedPill: {
    position: 'absolute',
    top: -4,
    right: 22,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  toolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  side: {
    flex: 1,
    alignItems: 'center',
  },
  toolButton: {
    alignItems: 'center',
    gap: 3,
    minWidth: 72,
    minHeight: 56,
  },
  toolIconBox: {
    width: 56,
    height: 38,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: {
    width: CAMERA,
    height: CAMERA,
    borderRadius: CAMERA / 2,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
});
