import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill, formatDistance } from '../format';
import type { RunningHikeCheckpoint } from '../runningCheckpoint';
import strings from '../strings';
import { formatClock, getMovingSeconds } from '../trail/recording';

type Props = {
  checkpoint: RunningHikeCheckpoint;
  canContinue: boolean;
  onContinue: () => void;
  onEndAndSave: () => void;
};

/**
 * Shown on reopening Tahak when Android closed the app during a running Hike. Works fully
 * offline (ADR 0002): the hiker can pick up where they left off or end and save what was recorded.
 */
export function RecoverHikeCard({ checkpoint, canContinue, onContinue, onEndAndSave }: Props) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const distance = formatDistance(checkpoint.recording.distanceM);
  const moving = formatClock(getMovingSeconds(checkpoint.recording, checkpoint.savedAtMs));
  const memoryCount = checkpoint.memories.length;
  const memoryLine =
    memoryCount === 0
      ? null
      : memoryCount === 1
        ? s.memoriesCountOne
        : fill(s.memoriesCount, { n: memoryCount });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => undefined}>
      <View style={[styles.backdrop, { backgroundColor: colors.scrim }]}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <View style={styles.header}>
            <View style={[styles.tile, { backgroundColor: colors.butter }]}>
              <MaterialCommunityIcons name="map-marker-path" size={24} color={colors.onButter} />
            </View>
            <View style={styles.grow}>
              <Text accessibilityRole="header" style={[textStyles.heading, { color: colors.ink }]}>
                {s.recoverTitle}
              </Text>
              <Text style={[textStyles.label, { color: colors.muted }]}>
                {fill(s.recoverWhere, {
                  destination: checkpoint.destinationName,
                  trail: checkpoint.trailName,
                })}
              </Text>
            </View>
          </View>

          <Text style={[textStyles.body, { color: colors.ink }]}>{s.recoverBody}</Text>

          <View style={[styles.facts, { backgroundColor: colors.page, borderColor: colors.line }]}>
            <Text style={[textStyles.bodyStrong, styles.numbers, { color: colors.ink }]}>
              {fill(s.recoverStats, { distance, time: moving })}
            </Text>
            {memoryLine ? (
              <Text style={[textStyles.label, { color: colors.muted }]}>{memoryLine}</Text>
            ) : null}
          </View>

          <View style={styles.actions}>
            {canContinue ? (
              <Pressable
                accessibilityRole="button"
                onPress={onContinue}
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>{s.recoverContinue}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={onEndAndSave}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: colors.tint, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Text style={[textStyles.bodyStrong, { color: colors.onTint }]}>{s.recoverEndSave}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
    gap: 2,
  },
  facts: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 4,
  },
  numbers: {
    fontVariant: ['tabular-nums'],
  },
  actions: {
    gap: 10,
    marginTop: 4,
  },
  button: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});
