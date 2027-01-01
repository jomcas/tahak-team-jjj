import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import strings from '../strings';
import type { PreHikeMode } from './hikeModeHelpers';

/**
 * Two equal side-by-side mode cards ("Who's hiking?"): Solo Hike and Group Hike.
 * Exposed as a radio group for TalkBack/VoiceOver. Uses olive tint only, never red (ADR 0004).
 */
export function HikeModeCards({
  mode,
  groupAvailable,
  onChange,
}: {
  mode: PreHikeMode;
  groupAvailable: boolean;
  onChange: (mode: PreHikeMode) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();

  const renderCard = (
    value: PreHikeMode,
    icon: 'account' | 'account-group',
    title: string,
    subtitle: string,
    disabled = false,
  ) => {
    const selected = mode === value;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: selected, disabled }}
        disabled={disabled}
        onPress={() => onChange(value)}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: selected ? colors.tint : colors.surface,
            borderColor: selected ? colors.primary : colors.line,
            opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <MaterialCommunityIcons
          name={icon}
          size={24}
          color={selected ? colors.onTint : colors.muted}
        />
        <View style={styles.textWrap}>
          <Text
            numberOfLines={1}
            style={[textStyles.bodyStrong, { color: selected ? colors.onTint : colors.ink }]}
          >
            {title}
          </Text>
          <Text
            numberOfLines={2}
            style={[textStyles.label, { color: selected ? colors.onTint : colors.muted }]}
          >
            {subtitle}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={s.hikeModeTitle}
      style={styles.row}
    >
      {renderCard('solo', 'account', s.soloHike, s.soloHikeSub)}
      {renderCard(
        'group',
        'account-group',
        s.groupHike,
        groupAvailable ? s.groupHikeSub : s.groupUnavailableSub,
        !groupAvailable,
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  textWrap: {
    flex: 1,
    gap: 1,
  },
});
