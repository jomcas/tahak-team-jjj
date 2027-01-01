import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';

import { EmptyState } from '../../shell/EmptyState';
import { OfflineStrip } from '../../shell/offline';
import { usePreferences, useStrings, useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles } from '../../theme/typography';
import { filterGuideSections, type GuideFilter } from './guideFilter';
import { GuideIcon } from './GuideIcon';
import { library } from './store';
import strings from './strings';
import type { Guide, GuideCategory } from './types';

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    values[name] === undefined ? match : String(values[name]),
  );
}

/** The Guide Library, with Explore-style search bar and filter chips. */
export function GuideList({ onOpen }: { onOpen: (id: string) => void }) {
  const s = useStrings(strings);
  const { language } = usePreferences();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<GuideFilter>('all');

  const filtered = useMemo(
    () => filterGuideSections(library.sections, language, query, filter),
    [language, query, filter],
  );
  const sections = useMemo(
    () => filtered.map((section) => ({ key: section.category, data: section.guides })),
    [filtered],
  );
  const matchCount = useMemo(
    () => filtered.reduce((total, section) => total + section.guides.length, 0),
    [filtered],
  );
  const searching = query.trim().length > 0 || filter !== 'all';

  const chips: readonly { id: GuideFilter; label: string }[] = [
    { id: 'all', label: s.filterAll },
    { id: 'emergency', label: s.emergencySection },
    { id: 'injury', label: s.injury },
    { id: 'hazard', label: s.hazard },
    { id: 'camp', label: s.camp },
  ];

  return (
    <View style={styles.fill}>
      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <TahakIcon name="search" size={19} color={colors.muted} />
        <TextInput
          value={query}
          autoCorrect={false}
          returnKeyType="search"
          onChangeText={setQuery}
          placeholder={s.searchPlaceholder}
          placeholderTextColor={colors.muted}
          style={[textStyles.body, { color: colors.ink, flex: 1 }]}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} accessibilityLabel={s.clearSearch} hitSlop={12}>
            <TahakIcon name="close" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chips}
      >
        {chips.map((item) => {
          const active = filter === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setFilter(active && item.id !== 'all' ? 'all' : item.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.line,
                },
              ]}
            >
              <Text style={[textStyles.labelStrong, { color: active ? colors.onPrimary : colors.ink }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <SectionList<Guide, { key: GuideCategory; data: Guide[] }>
        sections={sections}
        keyExtractor={(guide) => guide.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <>
            <OfflineStrip quiet />
            {searching ? (
              <View style={styles.resultsRow}>
                <Text style={[textStyles.label, styles.resultsText, { color: colors.muted }]}>
                  {matchCount === 1 ? s.resultsOne : fill(s.results, { n: matchCount })}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => {
                    setQuery('');
                    setFilter('all');
                  }}
                >
                  <Text style={[textStyles.labelStrong, { color: colors.ink }]}>{s.filterReset}</Text>
                </Pressable>
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          <EmptyState
            icon="book-open-variant"
            title={searching ? s.noMatches : s.emptyTitle}
            body={searching ? s.noMatchesBody : s.emptyBody}
          />
        }
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={[textStyles.heading, styles.sectionHeader, { color: colors.ink }]}>
            {s[section.key]}
          </Text>
        )}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpen(item.id)}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.line, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <GuideIcon id={item.id} kind={item.kind} />
            <View style={styles.cardText}>
              <Text style={[styles.title, { color: colors.ink }]}>{item.title[language]}</Text>
              <Text numberOfLines={2} style={[textStyles.body, { color: colors.muted }]}>
                {item.summary[language]}
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={24} color={colors.muted} />
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  search: {
    marginHorizontal: 16,
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 46,
    paddingHorizontal: 12,
    flexDirection: 'row',
    gap: 9,
    alignItems: 'center',
  },
  chipsScroll: {
    flexGrow: 0,
  },
  chips: {
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 13,
  },
  resultsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  resultsText: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 10,
  },
  sectionHeader: {
    marginTop: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardText: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...textStyles.heading,
    fontSize: 24,
    lineHeight: 28,
  },
});
