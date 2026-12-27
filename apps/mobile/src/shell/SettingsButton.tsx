import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import shellStrings from '../i18n/shell.strings';
import { useStrings, useTheme } from '../settings/preferences';
import { SettingsSheet } from './SettingsSheet';

/** Settings button + sheet, reusable across the tab header and standalone screens. */
export function SettingsButton({ floating = false }: { floating?: boolean }) {
  const { colors } = useTheme();
  const s = useStrings(shellStrings);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.settingsButton}
        hitSlop={8}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.iconButton,
          floating ? [styles.pill, { backgroundColor: colors.surface, borderColor: colors.line }] : null,
          { opacity: pressed ? 0.65 : 1 },
        ]}
      >
        <MaterialCommunityIcons name="cog-outline" size={24} color={colors.muted} />
      </Pressable>
      <SettingsSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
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
});
