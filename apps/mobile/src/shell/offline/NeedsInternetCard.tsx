import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import offlineStrings from '../../i18n/offline.strings';
import { useStrings, useTheme } from '../../settings/preferences';
import { textStyles } from '../../theme/typography';
import { recheckConnectivity, useConnectivity } from '../connectivity';
import { openConnectionSettings } from './openConnectionSettings';
import { OfflineButton, stateIcon, type OfflineAction } from './parts';

type Props = {
  /** What waits for internet. */
  title: string;
  /** What still works, or what happens next. */
  detail?: string;
  action?: OfflineAction;
  /** The hiker may know better than the phone (ADR 0002), so a download can always be tried. */
  onTry?: () => void;
  trying?: boolean;
  /** A try just failed. */
  tried?: boolean;
  /** 0 to 100, for a download that stopped partway. */
  percent?: number;
  /** In a bottom bar: no border, and the detail makes room on small phones. */
  docked?: boolean;
};

/**
 * One thing on this page needs internet: what, what still works, and what to do. The page decides
 * when to show it (it doesn't check for itself, so "Trying…" can stay up); it replaces the page's
 * OfflineStrip.
 */
export function NeedsInternetCard({ title, detail, action, onTry, trying, tried, percent, docked = false }: Props) {
  const s = useStrings(offlineStrings);
  const { colors } = useTheme();
  const { airplane } = useConnectivity();
  const { width } = useWindowDimensions();
  const small = docked && width < 360;
  const attempt = () => {
    void recheckConnectivity();
    onTry?.();
  };

  return (
    <View
      style={[
        styles.card,
        docked ? styles.docked : { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 },
      ]}
    >
      <View style={styles.top}>
        <View style={[small ? styles.smallTile : styles.tile, { backgroundColor: colors.tint }]}>
          <MaterialCommunityIcons name={stateIcon(airplane)} size={small ? 18 : 24} color={colors.onTint} />
        </View>
        <View style={styles.grow}>
          <Text style={[textStyles.labelStrong, { color: colors.muted }]}>
            {airplane ? s.airplane : s.noInternet}
          </Text>
          <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{title}</Text>
          {detail && !small ? <Text style={[textStyles.body, { color: colors.muted }]}>{detail}</Text> : null}
        </View>
      </View>
      {percent === undefined ? null : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={s.progressLabel}
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={[styles.track, { backgroundColor: colors.tint }]}
        >
          <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.trail }]} />
        </View>
      )}
      {tried && !trying ? (
        <Text accessibilityLiveRegion="polite" style={[textStyles.label, { color: colors.ink }]}>
          {airplane ? s.stillAirplane : s.stillNoInternet}
        </Text>
      ) : null}
      {action || airplane ? (
        <View style={styles.buttons}>
          {action ? <OfflineButton {...action} kind="primary" grow /> : null}
          {airplane ? (
            <OfflineButton
              label={s.openSettings}
              onPress={() => void openConnectionSettings()}
              kind={action ? 'tint' : 'primary'}
              grow
            />
          ) : null}
        </View>
      ) : null}
      {onTry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: trying }}
          disabled={trying}
          onPress={attempt}
          style={({ pressed }) => [styles.quiet, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[textStyles.bodyStrong, { color: colors.muted }]}>{trying ? s.trying : s.tryAnyway}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Amber: airplane mode may stop something that never needed internet (calls, or the Bluetooth
 * link of a Group Hike). Caution, never red (ADR 0004). Shows nothing outside airplane mode.
 */
export function AirplaneCard({ title, detail }: { title: string; detail: string }) {
  const s = useStrings(offlineStrings);
  const { colors } = useTheme();
  const { airplane } = useConnectivity();
  if (!airplane) return null;
  return (
    <View style={[styles.card, { backgroundColor: colors.butter }]}>
      <View style={styles.top}>
        <MaterialCommunityIcons name="airplane" size={24} color={colors.onButter} />
        <View style={styles.grow}>
          <Text style={[textStyles.bodyStrong, { color: colors.onButter }]}>{title}</Text>
          <Text style={[textStyles.body, { color: colors.onButter }]}>{detail}</Text>
        </View>
      </View>
      <OfflineButton label={s.openSettings} onPress={() => void openConnectionSettings()} kind="amber" />
    </View>
  );
}

/** One line beside a 911 button in airplane mode. The button itself always stays usable. */
export function AirplaneCallNote() {
  const s = useStrings(offlineStrings);
  const { colors } = useTheme();
  const { airplane } = useConnectivity();
  if (!airplane) return null;
  return (
    <View style={styles.note}>
      <MaterialCommunityIcons name="airplane" size={18} color={colors.muted} />
      <Text style={[textStyles.label, styles.grow, { color: colors.muted }]}>{s.callNote}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 14, gap: 12 },
  docked: { padding: 0, gap: 8 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  tile: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  smallTile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: 2 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quiet: { alignSelf: 'center', minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
