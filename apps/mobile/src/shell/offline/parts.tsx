import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../../settings/preferences';
import { textStyles } from '../../theme/typography';

export type OfflineIcon = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** One icon per state, the same on every page. */
export const stateIcon = (airplane: boolean): OfflineIcon => (airplane ? 'airplane' : 'cloud-off-outline');

export type OfflineAction = { label: string; onPress: () => void };

/** Olive when it is the main thing to do, tint otherwise, amber's own colors on an amber card. */
export function OfflineButton({
  label,
  onPress,
  kind = 'tint',
  grow = false,
}: OfflineAction & { kind?: 'primary' | 'tint' | 'amber'; grow?: boolean }) {
  const { colors } = useTheme();
  const [background, text] =
    kind === 'primary'
      ? [colors.primary, colors.onPrimary]
      : kind === 'amber'
        ? [colors.onButter, colors.butter]
        : [colors.tint, colors.onTint];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        grow ? styles.grow : null,
        { backgroundColor: background, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[textStyles.bodyStrong, styles.text, { color: text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Side by side when there is room, stacked on narrow phones and with large text.
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 130 },
  text: { textAlign: 'center' },
});
