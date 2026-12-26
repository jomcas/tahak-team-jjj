import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill, formatDistance } from '../format';
import { deleteHike, useHikeHistory } from '../memories/history';
import { coverMemory, firstCaption, type SavedHike } from '../memories/memory';
import strings from '../strings';
import { formatClock, getMovingSeconds } from '../trail/recording';
import { PanelButton } from './parts';

function dateLabel(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '';
  }
}

/**
 * Past hikes: every finished Hike saved on the phone, newest first, each with its cover
 * Memory, stats and Memory count (Mobbin: Strava Recent Activities, AllTrails Completed).
 * Tapping one replays it on the map; each can be deleted with its photos and videos.
 */
export function PastHikesSheet({
  visible,
  onClose,
  onReplay,
}: {
  visible: boolean;
  onClose: () => void;
  onReplay: (hike: SavedHike) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { loaded, hikes } = useHikeHistory();

  const confirmDelete = (hike: SavedHike) => {
    Alert.alert(s.pastHikeDeleteTitle, s.pastHikeDeleteBody, [
      { text: s.pastHikeCancel, style: 'cancel' },
      { text: s.pastHikeDeleteConfirm, style: 'destructive', onPress: () => void deleteHike(hike.id) },
    ]);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.close}
        style={[styles.scrim, { backgroundColor: colors.scrim }]}
        onPress={onClose}
      />
      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: 16 + insets.bottom }]}>
        <Text accessibilityRole="header" style={[textStyles.title, { color: colors.ink }]}>
          {s.pastHikes}
        </Text>
        {loaded && hikes.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: colors.page }]}>
            <MaterialCommunityIcons name="image-filter-hdr" size={28} color={colors.muted} />
            <Text style={[textStyles.body, styles.emptyText, { color: colors.muted }]}>{s.pastHikesEmpty}</Text>
          </View>
        ) : (
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {hikes.map((hike) => (
              <PastHikeRow key={hike.id} hike={hike} onReplay={onReplay} onDelete={confirmDelete} />
            ))}
          </ScrollView>
        )}
        <PanelButton label={s.close} onPress={onClose} />
      </View>
    </Modal>
  );
}

export function PastHikeRow({
  badges,
  detailsLabel,
  hike,
  onReplay,
  onDelete,
}: {
  badges?: import('react').ReactNode;
  detailsLabel?: string;
  hike: SavedHike;
  onReplay: (hike: SavedHike) => void;
  onDelete?: (hike: SavedHike) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const cover = coverMemory(hike.memories);
  const caption = firstCaption(hike.memories);
  const count = hike.memories.length;
  const stats = fill(s.pastHikeStats, {
    distance: formatDistance(hike.recording.distanceM),
    time: formatClock(getMovingSeconds(hike.recording, hike.endedAtMs)),
  });

  return (
    <View style={[styles.row, { borderColor: colors.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={detailsLabel ?? fill(s.pastHikeReplay, { trail: hike.trailName })}
        onPress={() => onReplay(hike)}
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={[styles.cover, { backgroundColor: colors.tint }]}>
          {cover?.thumbnailUri ? (
            <Image source={{ uri: cover.thumbnailUri }} style={StyleSheet.absoluteFill} />
          ) : (
            <MaterialCommunityIcons name="hiking" size={26} color={colors.onTint} />
          )}
        </View>
        <View style={styles.grow}>
          <Text numberOfLines={1} style={[textStyles.bodyStrong, { color: colors.ink }]}>
            {hike.trailName}
          </Text>
          <Text numberOfLines={1} style={[textStyles.label, { color: colors.muted }]}>
            {fill(s.pastHikeWhere, { destination: hike.destinationName, date: dateLabel(hike.endedAtMs) })}
          </Text>
          {caption ? (
            <Text numberOfLines={1} style={[textStyles.label, styles.caption, { color: colors.ink }]}>
              {caption}
            </Text>
          ) : null}
          <View style={styles.meta}>
            <Text numberOfLines={1} style={[textStyles.label, styles.tabular, { color: colors.ink }]}>
              {stats}
            </Text>
            {count > 0 ? (
              <View style={[styles.chip, { backgroundColor: colors.peach }]}>
                <MaterialCommunityIcons name="camera-outline" size={13} color={colors.onPeach} />
                <Text style={[textStyles.label, styles.chipText, { color: colors.onPeach }]}>
                  {count === 1 ? s.memoriesCountOne : fill(s.memoriesCount, { n: count })}
                </Text>
              </View>
            ) : null}
          </View>
          {badges}
        </View>
        <MaterialCommunityIcons
          name={detailsLabel ? 'chevron-right' : 'play-circle-outline'}
          size={28}
          color={colors.primary}
        />
      </Pressable>
      {onDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.pastHikeDelete}
          onPress={() => onDelete(hike)}
          hitSlop={6}
          style={({ pressed }) => [styles.delete, { opacity: pressed ? 0.6 : 1 }]}
        >
          <MaterialCommunityIcons name="trash-can-outline" size={22} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 14,
  },
  empty: {
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    textAlign: 'center',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingLeft: 10,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  cover: {
    width: 64,
    height: 64,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
    gap: 2,
  },
  caption: {
    fontStyle: 'italic',
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  chipText: {
    fontSize: 12,
  },
  delete: {
    width: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
