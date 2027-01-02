import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import type { MemoryCheckpoint } from '../memories/checkpoints';
import { checkpointTitle } from '../progress/progressNotices';
import strings from '../strings';
import { WAYPOINT_ICONS, type IconName } from './parts';

/**
 * "You're at Peak 8 campsite. Add a Memory here?": a card over the map, beside the map buttons
 * and above the dock, so it stays clear of the hiker's dot. It closes by itself once the hiker
 * moves on (memories/checkpoints.ts). Names the place and gives one clear action, like
 * Google Maps' "Add photos & videos" (Mobbin); never red (ADR 0004).
 */
export function MemorySuggestionCard({
  checkpoint,
  onCapture,
  onDismiss,
}: {
  checkpoint: MemoryCheckpoint;
  onCapture: () => void;
  onDismiss: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const icon: IconName = checkpoint.kind === 'halfway' ? 'map-marker-path' : WAYPOINT_ICONS[checkpoint.kind];

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <View style={styles.row} accessibilityLiveRegion="polite">
        <View style={[styles.icon, { backgroundColor: colors.peach }]}>
          <MaterialCommunityIcons name={icon} size={22} color={colors.onPeach} />
        </View>
        <View style={styles.grow}>
          <Text numberOfLines={2} style={[textStyles.bodyStrong, { color: colors.ink }]}>
            {checkpointTitle(s, checkpoint)}
          </Text>
          <Text style={[textStyles.label, { color: colors.muted }]}>{s.memorySuggestBody}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={onDismiss}
          style={({ pressed }) => [styles.button, { backgroundColor: colors.tint, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text numberOfLines={1} style={[textStyles.labelStrong, { color: colors.onTint }]}>
            {s.notNow}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.memorySuggestOpenLabel}
          onPress={onCapture}
          style={({ pressed }) => [styles.button, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text numberOfLines={1} style={[textStyles.labelStrong, { color: colors.onPrimary }]}>
            {s.memorySuggestOpen}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 12,
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  grow: {
    flex: 1,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
