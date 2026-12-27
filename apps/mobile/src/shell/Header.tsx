import { useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import shellStrings from '../i18n/shell.strings';
import { useStrings, useTheme } from '../settings/preferences';
import { textStyles } from '../theme/typography';
import type { TabId } from '../modules';
import { hikeFrameStore, isHikeImmersive } from './hikeFrame';
import { SettingsButton } from './SettingsButton';
import { SosControl } from './SosControl';
import { TahakMark } from './TahakMark';
import { tabDefinition } from './tabs';

/**
 * Tahak mark and screen title on the left; Settings and SOS at top right on every screen.
 * Floating (the Hike tab's map): no title or background, the controls on their own opaque
 * pills over the map, so the map reaches the top of the screen. In full-screen Hike mode,
 * Settings moves into the More sheet so only SOS stays at the top right.
 */
export function Header({ tab, floating = false }: { tab: TabId; floating?: boolean }) {
  const { colors } = useTheme();
  const s = useStrings(shellStrings);
  const insets = useSafeAreaInsets();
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
        <View style={styles.titleRow}>
          <TahakMark size={20} />
          <Text accessibilityRole="header" numberOfLines={1} style={[textStyles.title, styles.title, { color: colors.ink }]}>
            {title}
          </Text>
        </View>
      )}
      {immersive || tab === 'profile' ? null : <SettingsButton floating={floating} />}
      <SosControl />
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
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
  },
});
