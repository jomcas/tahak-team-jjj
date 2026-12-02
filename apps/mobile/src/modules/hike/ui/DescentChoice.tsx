import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill, formatDistance } from '../format';
import strings from '../strings';

export type DescentOption = { id: string; name: string; lengthM: number };

/**
 * "How are you heading down?": the way they came up, or each other Trail that shares the top
 * (a traverse), with its length. Asked on the summit card when the hiker reaches the top
 * (`variant="card"`, where the card's own button closes it), and from More's "Way down" row
 * in the dock at any time (with Decide later). The current choice is marked.
 */
export function DescentChoice({
  climbed,
  options,
  chosenId,
  onChoose,
  onLater,
  variant = 'dock',
}: {
  climbed: DescentOption;
  options: readonly DescentOption[];
  /** The Trail chosen so far, or null for the same way down. */
  chosenId: string | null;
  onChoose: (trailId: string | null) => void;
  onLater?: () => void;
  variant?: 'dock' | 'card';
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const rows: { id: string | null; label: string; icon: 'undo-variant' | 'call-split' }[] = [
    { id: null, label: fill(s.descentOption, { trail: s.descentSame, distance: formatDistance(climbed.lengthM) }), icon: 'undo-variant' },
    ...options.map((option) => ({
      id: option.id,
      label: fill(s.descentOption, { trail: option.name, distance: formatDistance(option.lengthM) }),
      icon: 'call-split' as const,
    })),
  ];

  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      <View style={styles.head}>
        <MaterialCommunityIcons name="sign-direction" size={22} color={colors.ink} />
        <Text accessibilityRole="header" style={[textStyles.bodyStrong, styles.grow, { color: colors.ink }]}>
          {s.descentTitle}
        </Text>
      </View>
      {variant === 'dock' ? <Text style={[textStyles.label, { color: colors.muted }]}>{s.descentHint}</Text> : null}
      {rows.map((row) => {
        const selected = row.id === chosenId;
        return (
          <Pressable
            key={row.id ?? 'same'}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChoose(row.id)}
            style={({ pressed }) => [
              styles.option,
              {
                backgroundColor: selected ? colors.primary : colors.page,
                borderColor: selected ? colors.primary : colors.line,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons name={row.icon} size={20} color={selected ? colors.onPrimary : colors.ink} />
            <Text numberOfLines={1} style={[textStyles.bodyStrong, styles.grow, { color: selected ? colors.onPrimary : colors.ink }]}>
              {row.label}
            </Text>
            {selected ? <MaterialCommunityIcons name="check" size={20} color={colors.onPrimary} /> : null}
          </Pressable>
        );
      })}
      {onLater ? (
        <Pressable
          accessibilityRole="button"
          onPress={onLater}
          style={({ pressed }) => [styles.later, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.descentLater}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 8,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  grow: {
    flex: 1,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  later: {
    alignSelf: 'center',
    minHeight: 40,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
});
