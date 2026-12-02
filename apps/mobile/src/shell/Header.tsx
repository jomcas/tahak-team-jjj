import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import shellStrings from '../i18n/shell.strings';
import { useStrings, useTheme } from '../settings/preferences';
import { textStyles } from '../theme/typography';
import { hikeFrameStore, isHikeImmersive } from './hikeFrame';
import { SettingsSheet } from './SettingsSheet';
import { SosControl } from './SosControl';
import type { TabId } from '../modules';
import { tabDefinition } from './tabs';

/**
 * Screen title on the left; settings and the SOS control at the top right on every screen.
 * Floating (the Hike tab's map): no title or background, the two controls on their own opaque
 * pills over the map, so the map reaches the top of the screen. In full-screen Hike mode,
 * Settings moves into the More sheet so only SOS stays at the top right.
 */
export function Header({ tab, floating = false }: { tab: TabId; floating?: boolean }) {
  const { colors } = useTheme();
  const s = useStrings(shellStrings);
  const insets = useSafeAreaInsets();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const frame = useSyncExternalStore(hikeFrameStore.subscribe, hikeFrameStore.getSnapshot);
  const immersive = floating && isHikeImmersive(frame);
  const title = s[tabDefinition(tab).labelKey];

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.header,
        floating ? styles.floating : null,
        { paddingTop: insets.top + 8, backgroundColor: floating ? 'transparent' : colors.page },
      ]}
    >
      {floating ? (
        // Still read out as the screen's heading.
        <View accessible accessibilityRole="header" accessibilityLabel={title} style={styles.title} pointerEvents="none" />
      ) : (
        <Text accessibilityRole="header" numberOfLines={1} style={[textStyles.title, styles.title, { color: colors.ink }]}>
          {title}
        </Text>
      )}
      {immersive ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.settingsButton}
          hitSlop={8}
          onPress={() => setSettingsOpen(true)}
          style={[
            styles.iconButton,
            floating ? [styles.pill, { backgroundColor: colors.surface, borderColor: colors.line }] : null,
          ]}
        >
          <MaterialCommunityIcons name="cog-outline" size={24} color={colors.muted} />
        </Pressable>
      )}
      <SosControl />
      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  floating: {
    paddingBottom: 8,
  },
  title: {
    flex: 1,
  },
  pill: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
