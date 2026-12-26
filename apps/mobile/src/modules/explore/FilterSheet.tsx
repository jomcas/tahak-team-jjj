import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../settings/preferences';
import { textStyles } from '../../theme/typography';
import type { IslandGroup } from '../destination-pack';
import { fill } from './format';
import {
  availableRegions,
  DEFAULT_EXPLORE_FILTERS,
  filterMountainEntries,
  type AvailabilityFilter,
  type DaysFilter,
  type DifficultyFilter,
  type ExploreFilters,
  type MountainEntry,
} from './mountainQuery';
import strings from './strings';

const ISLAND_GROUPS: readonly IslandGroup[] = ['Luzon', 'Visayas', 'Mindanao'];

function ChipRow<T extends string | null>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.chipWrap}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: selected ? colors.primary : colors.page,
                borderColor: selected ? colors.primary : colors.line,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Text style={[textStyles.labelStrong, { color: selected ? colors.onPrimary : colors.ink }]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Compact 3-group filter sheet (Availability, Location, Trip) with live match count
 * on the primary apply button ("Show 42 mountains").
 */
export function FilterSheet({
  visible,
  entries,
  query,
  filters,
  onChange,
  onClose,
}: {
  visible: boolean;
  entries: readonly MountainEntry[];
  query: string;
  filters: ExploreFilters;
  onChange: (next: ExploreFilters) => void;
  onClose: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();

  const matchCount = useMemo(() => filterMountainEntries(entries, query, filters).length, [entries, query, filters]);
  const regions = useMemo(() => availableRegions(entries, filters.islandGroup), [entries, filters.islandGroup]);

  const availabilityOptions: { value: AvailabilityFilter; label: string }[] = [
    { value: 'all', label: s.filterAll },
    { value: 'offline_only', label: s.filterOnPhone },
    { value: 'trail_only', label: s.filterOfflineTrail },
    { value: 'facts_only', label: s.filterFactsOnly },
  ];

  const daysOptions: { value: DaysFilter; label: string }[] = [
    { value: 'any', label: s.filterAny },
    { value: 'day', label: s.filterDayHike },
    { value: 'overnight', label: s.filterOvernight },
    { value: 'multi', label: s.filterMultiDay },
  ];

  const difficultyOptions: { value: DifficultyFilter; label: string }[] = [
    { value: 'any', label: s.filterAny },
    { value: 'easy', label: s.filterEasy },
    { value: 'moderate', label: s.filterModerate },
    { value: 'hard', label: s.filterHard },
  ];

  const applyLabel = matchCount === 1 ? s.filterShowOne : fill(s.filterShowMany, { count: matchCount });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.scrim }]}>
        <Pressable style={styles.backdropDismiss} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[textStyles.heading, { color: colors.ink }]}>
              {s.filterSheetTitle}
            </Text>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => onChange(DEFAULT_EXPLORE_FILTERS)}
                hitSlop={8}
                style={styles.resetButton}
              >
                <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.filterReset}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.closeButton}>
                <MaterialCommunityIcons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.group}>
              <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.filterAvailability}</Text>
              <ChipRow
                options={availabilityOptions}
                value={filters.availability}
                onChange={(availability) =>
                  onChange({ ...filters, availability, first: availability === 'facts_only' ? false : filters.first })
                }
              />
            </View>

            <View style={styles.group}>
              <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.filterIslandGroup}</Text>
              <ChipRow<IslandGroup | null>
                options={[{ value: null, label: s.filterAny }, ...ISLAND_GROUPS.map((g) => ({ value: g, label: g }))]}
                value={filters.islandGroup}
                onChange={(islandGroup) => onChange({ ...filters, islandGroup, region: null })}
              />
            </View>

            {regions.length > 0 ? (
              <View style={styles.group}>
                <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.filterRegion}</Text>
                <ChipRow<string | null>
                  options={[{ value: null, label: s.filterAny }, ...regions.map((r) => ({ value: r, label: r }))]}
                  value={filters.region}
                  onChange={(region) => onChange({ ...filters, region })}
                />
              </View>
            ) : null}

            <View style={styles.group}>
              <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.filterTripLength}</Text>
              <ChipRow options={daysOptions} value={filters.days} onChange={(days) => onChange({ ...filters, days })} />
            </View>

            <View style={styles.group}>
              <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{s.filterDifficulty}</Text>
              <ChipRow
                options={difficultyOptions}
                value={filters.first ? 'easy' : filters.difficulty}
                onChange={(difficulty) => onChange({ ...filters, first: false, difficulty })}
              />
            </View>
            {filters.first || filters.difficulty !== 'any' ? (
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.unknownDifficulty}</Text>
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.line }]}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={({ pressed }) => [
                styles.applyButton,
                { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>{applyLabel}</Text>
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
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    maxHeight: '82%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resetButton: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 18,
    paddingBottom: 16,
    gap: 18,
  },
  group: {
    gap: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  footer: {
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  applyButton: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
