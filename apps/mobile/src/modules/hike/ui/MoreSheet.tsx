import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { usePreferences, useStrings, useTheme } from '../../../settings/preferences';
import { SettingsSheet } from '../../../shell/SettingsSheet';
import { fill } from '../format';
import { useMemorySuggestions } from '../memories/suggestionSetting';
import { useProgressNotifications } from '../progress/progressAlerts';
import { ThemedSwitch } from '../../../theme/ThemedSwitch';
import { textStyles } from '../../../theme/typography';
import { ForecastChip } from '../../forecast';
import { WatchRow } from '../../watch';
import strings from '../strings';
import type { DockToolItem } from './HikeDock';
import { SlideToConfirm } from './SlideToConfirm';

/**
 * In-trip utilities sheet inside full-screen Hike mode (inspired by Google Maps' trip drawer):
 * the tools that left the dock as tiles on top (Ask, Waypoints, Group when linked), then the
 * Forecast chip, Glance lock, Night map switch, Settings, Back to the app (minimize), and
 * Slide to end Hike anchored at the bottom so pocket taps can never end a Hike.
 */
export function MoreSheet({
  destinationId,
  shortcuts,
  onShortcut,
  descent,
  leaderUnlinkCount = 0,
  onGlance,
  onMinimize,
  onEnd,
}: {
  destinationId: string;
  shortcuts: readonly DockToolItem[];
  onShortcut: (id: string) => void;
  /** The way down, when another Trail shares the top: what's chosen, and how to change it. */
  descent?: { label: string; onPress: () => void } | null;
  /** When this phone leads an active Group Hike, how many other phones will unlink on End. */
  leaderUnlinkCount?: number;
  onGlance: () => void;
  onMinimize: () => void;
  onEnd: () => void;
}) {
  const s = useStrings(strings);
  const { colors, mode } = useTheme();
  const { setThemeMode } = usePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [progressOn, setProgressOn] = useProgressNotifications();
  const [suggestOn, setSuggestOn] = useMemorySuggestions();

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content}>
        {shortcuts.length > 0 ? (
          <View style={styles.tiles}>
            {shortcuts.map((tool) => (
              <Pressable
                key={tool.id}
                accessibilityRole="button"
                accessibilityLabel={tool.label}
                onPress={() => onShortcut(tool.id)}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    backgroundColor: tool.primary ? colors.primary : colors.page,
                    borderColor: tool.primary ? colors.primary : colors.line,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name={tool.icon}
                  size={24}
                  color={tool.primary ? colors.onPrimary : colors.ink}
                />
                <Text
                  numberOfLines={1}
                  style={[textStyles.labelStrong, { color: tool.primary ? colors.onPrimary : colors.ink }]}
                >
                  {tool.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {descent ? (
          <Pressable
            accessibilityRole="button"
            onPress={descent.onPress}
            style={({ pressed }) => [styles.row, { borderBottomColor: colors.line, opacity: pressed ? 0.75 : 1 }]}
          >
            <View style={[styles.iconBox, { backgroundColor: colors.page }]}>
              <MaterialCommunityIcons name="sign-direction" size={20} color={colors.ink} />
            </View>
            <View style={styles.grow}>
              <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.descentMoreTitle}</Text>
              <Text style={[textStyles.label, { color: colors.muted }]}>{descent.label}</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.muted} />
          </Pressable>
        ) : null}

        <View style={[styles.sectionRow, { borderBottomColor: colors.line }]}>
          <View style={styles.forecastBlock}>
            <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.moreForecastTitle}</Text>
            <ForecastChip destinationId={destinationId} />
          </View>
        </View>

        <WatchRow />

        <View style={[styles.row, { borderBottomColor: colors.line }]}>
          <View style={[styles.iconBox, { backgroundColor: colors.page }]}>
            <MaterialCommunityIcons name="cellphone-lock" size={20} color={colors.ink} />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.moreGlanceTitle}</Text>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.moreGlanceSub}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onGlance}
            style={({ pressed }) => [
              styles.smallPill,
              { backgroundColor: colors.tint, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={[textStyles.labelStrong, { color: colors.onTint }]}>{s.moreGlanceAction}</Text>
          </Pressable>
        </View>

        <View style={[styles.row, { borderBottomColor: colors.line }]}>
          <View style={[styles.iconBox, { backgroundColor: colors.page }]}>
            <MaterialCommunityIcons name="weather-night" size={20} color={colors.ink} />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.moreNightTitle}</Text>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.moreNightSub}</Text>
          </View>
          <ThemedSwitch
            label={s.moreNightTitle}
            value={mode === 'night'}
            onValueChange={(dark) => setThemeMode(dark ? 'night' : 'day')}
          />
        </View>

        <View style={[styles.row, { borderBottomColor: colors.line }]}>
          <View style={[styles.iconBox, { backgroundColor: colors.page }]}>
            <MaterialCommunityIcons name="bell-outline" size={20} color={colors.ink} />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.progressSwitchTitle}</Text>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.progressSwitchSub}</Text>
          </View>
          <ThemedSwitch
            label={s.progressSwitchTitle}
            value={progressOn}
            onValueChange={setProgressOn}
          />
        </View>

        <View style={[styles.row, { borderBottomColor: colors.line }]}>
          <View style={[styles.iconBox, { backgroundColor: colors.page }]}>
            <MaterialCommunityIcons name="camera-outline" size={20} color={colors.ink} />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.memorySwitchTitle}</Text>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.memorySwitchSub}</Text>
          </View>
          <ThemedSwitch label={s.memorySwitchTitle} value={suggestOn} onValueChange={setSuggestOn} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => setSettingsOpen(true)}
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: colors.line, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <View style={[styles.iconBox, { backgroundColor: colors.page }]}>
            <MaterialCommunityIcons name="cog-outline" size={20} color={colors.ink} />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.moreSettingsTitle}</Text>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.moreSettingsSub}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={colors.muted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onMinimize}
          style={({ pressed }) => [styles.rowLast, { opacity: pressed ? 0.75 : 1 }]}
        >
          <View style={[styles.iconBox, { backgroundColor: colors.page }]}>
            <MaterialCommunityIcons name="arrow-collapse-down" size={20} color={colors.ink} />
          </View>
          <View style={styles.grow}>
            <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{s.moreMinimizeTitle}</Text>
            <Text style={[textStyles.label, { color: colors.muted }]}>{s.moreMinimizeSub}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={colors.muted} />
        </Pressable>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.line, backgroundColor: colors.surface }]}>
        {leaderUnlinkCount > 0 ? (
          <View style={[styles.leaderWarning, { backgroundColor: colors.butter }]}>
            <MaterialCommunityIcons name="link-variant-off" size={18} color={colors.onButter} />
            <Text style={[textStyles.label, styles.grow, { color: colors.onButter }]}>
              {leaderUnlinkCount === 1
                ? s.endLeaderWarningOne
                : fill(s.endLeaderWarning, { count: String(leaderUnlinkCount) })}
            </Text>
          </View>
        ) : null}
        <SlideToConfirm label={s.slideToEnd} accessibilityLabel={s.endHike} onConfirm={onEnd} />
      </View>

      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 14,
  },
  sectionRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  forecastBlock: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
    gap: 1,
  },
  smallPill: {
    borderRadius: 10,
    paddingHorizontal: 14,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  leaderWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  tiles: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 12,
  },
  tile: {
    flex: 1,
    minHeight: 72,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
