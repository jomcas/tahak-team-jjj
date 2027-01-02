import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import type { LocationPermission } from '../location/useHikerPosition';
import strings from '../strings';
import { PanelButton } from './parts';

/**
 * Floating map controls during full-screen Hike mode, sitting directly above the HikeDock.
 * - Right edge: one stacked pill with North-up compass, Recenter GPS and Glance lock (52x52
 *   targets for outdoor/gloved hands).
 * - During a Deviation, the "Open Guide: Lost on the trail" card sits beside the rail so it
 *   stops covering the Trail line above.
 * - Otherwise that spot holds the Memory suggestion at a checkpoint (`card`).
 * - One small attribution button, always.
 * - Location permission or no-fix message panel when GPS needs attention.
 */
export function HikeMapRail({
  permission,
  notice,
  inDeviation,
  onAllowLocation,
  onResetNorth,
  onRecenter,
  onGlance,
  onOpenLostGuide,
  card,
}: {
  permission: LocationPermission;
  notice: string | null;
  inDeviation: boolean;
  onAllowLocation: () => void;
  onResetNorth: () => void;
  onRecenter: () => void;
  onGlance: () => void;
  onOpenLostGuide: () => void;
  card?: ReactNode;
}) {
  const { colors } = useTheme();
  const s = useStrings(strings);
  const message =
    permission === 'ask' ? s.locationAsk : permission === 'blocked' ? s.locationBlocked : notice;

  return (
    <View style={styles.container} pointerEvents="box-none">
      {message ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.messagePanel, { backgroundColor: colors.surface, borderColor: colors.line }]}
        >
          <Text style={[textStyles.body, { color: colors.ink }]}>{message}</Text>
          {permission === 'ask' ? (
            <PanelButton label={s.allowLocation} onPress={onAllowLocation} />
          ) : null}
          {permission === 'blocked' ? (
            <PanelButton label={s.openSettings} onPress={() => void Linking.openSettings()} />
          ) : null}
        </View>
      ) : null}

      <View style={styles.controlsRow} pointerEvents="box-none">
        {inDeviation ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.openLostGuide}
            onPress={onOpenLostGuide}
            style={({ pressed }) => [
              styles.lostButton,
              { backgroundColor: colors.surface, borderColor: colors.line, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <MaterialCommunityIcons name="compass-off-outline" size={22} color={colors.dangerIcon} />
            <Text numberOfLines={2} style={[textStyles.labelStrong, styles.grow, { color: colors.ink }]}>
              {s.openLostGuide}
            </Text>
            <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
          </Pressable>
        ) : (
          (card ?? <View style={styles.grow} pointerEvents="none" />)
        )}

        <View style={styles.rightStack} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.attributionButton}
            onPress={() => Alert.alert(s.attributionButton, s.attribution, [{ text: s.okay }])}
            hitSlop={8}
            style={({ pressed }) => [
              styles.attributionBtn,
              { backgroundColor: colors.surface, borderColor: colors.line, opacity: pressed ? 0.7 : 0.9 },
            ]}
          >
            <MaterialCommunityIcons name="information-outline" size={18} color={colors.muted} />
          </Pressable>

          <View style={[styles.rail, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.northUp}
              onPress={onResetNorth}
              style={({ pressed }) => [styles.railButton, { borderBottomColor: colors.line, opacity: pressed ? 0.7 : 1 }]}
            >
              <MaterialCommunityIcons name="compass-outline" size={24} color={colors.ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.recenter}
              onPress={onRecenter}
              style={({ pressed }) => [styles.railButton, { borderBottomColor: colors.line, opacity: pressed ? 0.7 : 1 }]}
            >
              <MaterialCommunityIcons name="crosshairs-gps" size={24} color={colors.gps} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.glanceLock}
              onPress={onGlance}
              style={({ pressed }) => [styles.railButtonLast, { opacity: pressed ? 0.7 : 1 }]}
            >
              <MaterialCommunityIcons name="cellphone-lock" size={24} color={colors.ink} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 12,
    gap: 10,
  },
  messagePanel: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  rightStack: {
    alignItems: 'center',
    gap: 8,
  },
  grow: {
    flex: 1,
  },
  lostButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 52,
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  attributionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  rail: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  railButton: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  railButtonLast: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
