import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings } from '../../../settings/preferences';
import { palettes } from '../../../theme/tokens';
import { textStyles } from '../../../theme/typography';
import { etaText, fill, formatDistance } from '../format';
import strings from '../strings';
import type { HikeView } from '../trail/progress';
import { formatElapsed } from './hikeModeHelpers';
import { SlideToConfirm } from './SlideToConfirm';

// Glance always uses the pure-black night palette so OLED pixels stay off to save battery
// (inspired by Withings Health Mate / Nike Run Club dark active tracking).
const DARK = palettes.night;

/**
 * Battery-saving pocket-locked overlay during a Hike: pure black screen with only the next
 * Waypoint in giant figures, elapsed time, progress bar, and Slide to open the map.
 * Sits below the shell's floating SOS pill so SOS remains visible and tappable at all times.
 */
export function GlanceOverlay({
  startedAt,
  view,
  groupStatusLine,
  onUnlock,
}: {
  startedAt: number;
  view: HikeView | null;
  /** Quiet one-line Group Hike status on the black Glance screen; null on Solo Hike. */
  groupStatusLine?: string | null;
  onUnlock: () => void;
}) {
  const s = useStrings(strings);
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const next = view?.next ?? null;
  const percent = view ? Math.round(view.progress * 100) : 0;
  const percentText = `${percent}%`;
  const elapsed = formatElapsed(startedAt, now);

  return (
    <View
      style={[
        styles.overlay,
        {
          backgroundColor: DARK.page,
          paddingTop: insets.top + 88,
          paddingBottom: Math.max(insets.bottom, 20),
        },
      ]}
    >
      <View style={styles.center}>
        <Text numberOfLines={2} style={[textStyles.bodyStrong, styles.centerText, { color: DARK.muted }]}>
          {next ? fill(s.glanceNext, { name: next.waypoint.name }) : s.glanceWaiting}
        </Text>

        <Text style={[styles.huge, { color: DARK.trail }]}>
          {next ? formatDistance(next.distanceM) : percentText}
        </Text>

        <Text style={[styles.eta, { color: DARK.ink }]}>
          {next ? etaText(s, next.etaS) : view?.leg === 'down' ? s.atJumpOff : s.atTop}
        </Text>

        <View style={styles.metricsRow}>
          <View style={styles.metric}>
            <Text style={[styles.metricValue, { color: DARK.ink }]}>{elapsed}</Text>
            <Text style={[textStyles.label, { color: DARK.muted }]}>{s.statElapsed}</Text>
          </View>
          <View style={styles.metric}>
            <Text style={[styles.metricValue, { color: DARK.ink }]}>{percentText}</Text>
            <Text style={[textStyles.label, { color: DARK.muted }]}>{s.glanceProgress}</Text>
          </View>
        </View>

        <View style={[styles.track, { backgroundColor: DARK.peach, borderColor: DARK.trailOutline }]}>
          <View style={[styles.bar, { backgroundColor: DARK.trail, width: `${percent}%` }]} />
        </View>

        {groupStatusLine ? (
          <View style={styles.groupRow}>
            <MaterialCommunityIcons name="account-group" size={16} color={DARK.primary} />
            <Text numberOfLines={1} style={[textStyles.labelStrong, { color: DARK.ink }]}>
              {groupStatusLine}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.bottom}>
        <View style={styles.noteRow}>
          <MaterialCommunityIcons name="information-outline" size={18} color={DARK.muted} />
          <Text style={[textStyles.label, styles.grow, { color: DARK.muted }]}>{s.glanceNote}</Text>
        </View>
        <SlideToConfirm label={s.glanceUnlock} accessibilityLabel={s.glanceUnlockLabel} onConfirm={onUnlock} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    paddingHorizontal: 22,
    justifyContent: 'space-between',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  centerText: {
    textAlign: 'center',
  },
  huge: {
    ...textStyles.number,
    fontSize: 80,
    lineHeight: 84,
  },
  eta: {
    ...textStyles.title,
    fontSize: 28,
    lineHeight: 32,
    textAlign: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 32,
    marginTop: 8,
  },
  metric: {
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    ...textStyles.number,
    fontSize: 24,
    lineHeight: 28,
  },
  track: {
    width: '100%',
    height: 10,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginTop: 8,
  },
  bar: {
    height: '100%',
    borderRadius: 5,
  },
  bottom: {
    gap: 14,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  grow: {
    flex: 1,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
});
