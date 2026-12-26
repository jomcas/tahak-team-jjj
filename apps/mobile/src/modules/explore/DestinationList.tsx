import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useStrings, useTheme } from '../../settings/preferences';
import { useLocalSnapshot } from '../../settings/useLocalSnapshot';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as type } from '../../theme/typography';
import { hikeFrameStore } from '../../shell/hikeFrame';
import {
  listCatalog,
  listDownloaded,
  listMountains,
  readCachedMountains,
  writeCachedMountains,
  subscribe,
} from '../destination-pack';
import { starsStore, trailKey } from '../stars';
import { loadExploreDirectory, type ExploreDirectory } from './catalogStatus';
import { FilterSheet } from './FilterSheet';
import { fill } from './format';
import {
  activeFilterCount,
  buildMountainEntries,
  DEFAULT_EXPLORE_FILTERS,
  filterMountainEntries,
  ledgerSections,
  mountainPlaceLabel,
  type MountainEntry,
  type ExploreFilters,
} from './mountainQuery';
import strings from './strings';
import { Ridge, StarPill } from './TrailArt';

type Row = { id: string; title: string; count: number } | { id: string; entry: MountainEntry };
export function useExploreDirectory() {
  const [directory, setDirectory] = useState<ExploreDirectory | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setDirectory(
        await loadExploreDirectory({
          listCatalog,
          listDownloaded,
          listMountains,
          readCachedMountains,
          writeCachedMountains,
        }),
      );
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    let live = true;
    const local = async () => {
      const [mountains, downloaded] = await Promise.all([readCachedMountains(), listDownloaded().catch(() => [])]);
      if (live)
        setDirectory((previous) => ({
          entries: buildMountainEntries(mountains, [], downloaded),
          status: previous?.status ?? 'offline',
        }));
    };
    void local().then(() => {
      if (live) void refresh();
    });
    let timer: ReturnType<typeof setTimeout>;
    const stop = subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(local, 250);
    });
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [refresh]);

  return { directory, refresh, refreshing };
}
export function DestinationList({
  onOpen,
  source,
  first,
}: {
  onOpen: (entry: MountainEntry) => void;
  source: ReturnType<typeof useExploreDirectory>;
  first: boolean;
}) {
  const { directory, refresh, refreshing } = source;
  const s = useStrings(strings);
  const { colors: c } = useTheme();
  const awards = useLocalSnapshot(starsStore);
  const { running } = useSyncExternalStore(hikeFrameStore.subscribe, hikeFrameStore.getSnapshot);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<ExploreFilters>({ ...DEFAULT_EXPLORE_FILTERS, first });
  const [sheet, setSheet] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const count = activeFilterCount(filters);
  const searching = !!query.trim() || count > 0;
  const matches = useMemo(
    () => filterMountainEntries(directory?.entries ?? [], query, filters),
    [directory, query, filters],
  );
  const saved = matches.filter((e) => e.downloaded);
  const { rows, factsCount } = useMemo(() => {
    const ledger = ledgerSections(matches, expanded || searching);
    const rows: Row[] = [];
    for (const { key, items } of ledger.sections) {
      const title =
        key === 'facts'
          ? s.filterFactsOnly
          : key === 'listed'
            ? s.nameOnly
            : key === 'Cordillera Administrative Region'
              ? s.car
              : key || s.sectionMore;
      rows.push({ id: 'section-' + key, title, count: items.length });
      for (const entry of items) rows.push({ id: entry.mountain.id, entry });
    }
    return { rows, factsCount: ledger.factsCount };
  }, [matches, expanded, searching, s.filterFactsOnly, s.nameOnly, s.sectionMore, s.car]);
  const ink = { color: c.ink },
    muted = { color: c.muted };
  const chip = (label: string, active: boolean, press: () => void, icon = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={press}
      style={[
        styles.chip,
        { backgroundColor: active ? c.primary : c.surface, borderColor: active ? c.primary : c.line },
      ]}
    >
      {icon ? <TahakIcon name="sliders" size={16} color={active ? c.onPrimary : c.ink} /> : null}
      <Text style={[type.labelStrong, { color: active ? c.onPrimary : c.ink }]}>{label}</Text>
    </Pressable>
  );
  const heading = (title: string, n: number) => (
    <View style={[styles.heading, { borderColor: c.line }]}>
      <Text accessibilityRole="header" style={[type.labelStrong, muted, { flex: 1, letterSpacing: 0.5 }]}>
        {title}
      </Text>
      <Text style={[type.label, muted]}>{n}</Text>
    </View>
  );
  const elevation = (n: number | null) =>
    n === null ? '' : fill(s.elevation, { elevation: n.toLocaleString('en-US') });
  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.line }]}>
        <TahakIcon name="search" size={19} color={c.muted} />
        <TextInput
          value={query}
          autoCorrect={false}
          returnKeyType="search"
          onChangeText={setQuery}
          placeholder={s.searchPlaceholder}
          placeholderTextColor={c.muted}
          style={[type.body, ink, { flex: 1 }]}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} accessibilityLabel={s.clearSearch} hitSlop={12}>
            <TahakIcon name="close" size={18} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={styles.chips}
      >
        {chip(count ? fill(s.filtersButtonCount, { count }) : s.filtersButton, !!count, () => setSheet(true), true)}
        {chip(s.filterOnPhone, filters.availability === 'offline_only', () =>
          setFilters({ ...filters, availability: filters.availability === 'offline_only' ? 'all' : 'offline_only' }),
        )}
        {chip(s.firstHikes, !!filters.first, () =>
          setFilters({
            ...filters,
            first: !filters.first,
            difficulty: 'any',
            availability: filters.availability === 'facts_only' ? 'all' : filters.availability,
          }),
        )}
        {chip(s.filterDayHike, filters.days === 'day', () =>
          setFilters({ ...filters, days: filters.days === 'day' ? 'any' : 'day' }),
        )}
        {chip(s.major, filters.difficulty === 'hard', () =>
          setFilters({ ...filters, first: false, difficulty: filters.difficulty === 'hard' ? 'any' : 'hard' }),
        )}
      </ScrollView>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        refreshing={refreshing && !!directory && directory.status !== 'offline'}
        onRefresh={refresh}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        ListHeaderComponent={
          <>
            {directory ? (
              <View style={[styles.inline, { paddingVertical: 4 }]}>
                <Text style={[type.label, muted, { flex: 1 }]}>
                  {fill(searching ? s.results : s.directoryHint, { n: matches.length.toLocaleString('en-US') })}
                </Text>
                {searching ? (
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      setFilters({ ...DEFAULT_EXPLORE_FILTERS, first: false });
                      setQuery('');
                    }}
                  >
                    <Text style={[type.labelStrong, ink]}>{s.filterReset}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {directory && directory.status !== 'online' && !refreshing ? (
              <Pressable style={styles.inline} onPress={refresh}>
                <Text style={[type.label, muted, { flex: 1 }]}>
                  {directory.status === 'offline' ? s.offlineDirectory : s.serverErrorTitle}
                </Text>
                <Text style={[type.labelStrong, ink]}>{s.retry}</Text>
              </Pressable>
            ) : null}
            {filters.first || filters.difficulty !== 'any' ? (
              <Text style={[type.label, muted]}>{s.unknownDifficulty}</Text>
            ) : null}
            {saved.length && !searching ? (
              <>
                {heading(s.sectionOnPhone, saved.length)}
                <ScrollView
                  horizontal
                  contentContainerStyle={{ gap: 10, paddingVertical: 10 }}
                  showsHorizontalScrollIndicator={false}
                >
                  {saved.map((entry) => {
                    const m = entry.mountain;
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => onOpen(entry)}
                        accessibilityRole="button"
                        style={[styles.pass, { backgroundColor: c.tint }]}
                      >
                        <View style={styles.inline}>
                          <Text numberOfLines={1} style={[type.heading, { color: c.onTint, flex: 1 }]}>
                            {m.name}
                          </Text>
                          <TahakIcon name="saved" size={17} color={c.onTint} />
                        </View>
                        <View style={styles.inline}>
                          <Text style={[type.labelStrong, { color: c.onTint }]}>{elevation(m.elevationM)}</Text>
                          {m.trails?.[0] ? <Ridge trail={m.trails[0]} pass /> : null}
                        </View>
                        <Text
                          style={[
                            type.labelStrong,
                            {
                              color: m.status === 'closed' ? c.onButter : c.onTint,
                              backgroundColor: m.status === 'closed' ? c.butter : undefined,
                            },
                          ]}
                        >
                          {m.status === 'closed' ? s.badgeReportedClosed : s.worksOffline}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}
          </>
        }
        ListEmptyComponent={
          <View style={{ gap: 10, paddingVertical: 32, alignItems: 'center' }}>
            <Text style={[type.heading, ink]}>{directory ? s.noMatchesTitle : s.loading}</Text>
            {directory
              ? chip(s.clearFilters, false, () => {
                  setFilters({ ...DEFAULT_EXPLORE_FILTERS, first: false });
                  setQuery('');
                })
              : null}
          </View>
        }
        ListFooterComponent={
          !searching && factsCount ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setExpanded(!expanded)}
              style={[styles.inline, { paddingVertical: 18 }]}
            >
              <Text style={[type.bodyStrong, ink]}>{fill(s.moreFacts, { count: factsCount })}</Text>
              <TahakIcon
                name="next"
                style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}
                size={18}
                color={c.muted}
              />
            </Pressable>
          ) : null
        }
        renderItem={({ item }) => {
          if ('title' in item) return heading(item.title, item.count);
          const e = item.entry,
            m = e.mountain;
          const trail = m.trails?.find((t) => awards[trailKey(m.destinationId ?? '', t.id)]) ?? m.trails?.[0];
          const warning = m.status !== 'not_confirmed';
          const label =
            m.status === 'closed'
              ? s.badgeReportedClosed
              : m.status === 'unclear'
                ? s.badgeAccessUnclear
                : e.downloaded
                  ? s.badgeOnPhone
                  : m.level === 'trail'
                    ? s.badgeOfflineTrail
                    : m.level === 'facts'
                      ? s.badgeFactsOnly
                      : s.nameOnly;
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpen(e)}
              style={({ pressed }) => [styles.row, { borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={styles.inline}>
                <Text numberOfLines={1} style={[type.bodyStrong, ink, { flex: 1 }]}>
                  {m.name}
                </Text>
                {trail ? <Ridge trail={trail} /> : null}
                <Text style={[type.bodyStrong, ink, styles.elevation]}>{elevation(m.elevationM)}</Text>
              </View>
              <View style={styles.inline}>
                <Text numberOfLines={1} style={[type.label, muted, { flex: 1 }]}>
                  {mountainPlaceLabel(m, e.destination)}
                </Text>
                <View
                  style={[styles.ready, { backgroundColor: warning ? c.butter : e.downloaded ? c.tint : undefined }]}
                >
                  {warning ? <TahakIcon name="alert" size={13} color={c.onButter} /> : null}
                  <Text style={[type.label, { color: warning ? c.onButter : e.downloaded ? c.onTint : c.muted }]}>
                    {label}
                  </Text>
                </View>
                {!running && m.level !== 'listed' ? (
                  <StarPill
                    trail={trail}
                    estimate={m.level === 'facts' ? e.difficultyOf9 : null}
                    awards={awards}
                    destinationId={m.destinationId}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
      {sheet ? (
        <FilterSheet
          visible
          entries={directory?.entries ?? []}
          query={query}
          filters={filters}
          onChange={setFilters}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  inline: { flexDirection: 'row', alignItems: 'center', gap: 7, justifyContent: 'space-between' },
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
  chips: { gap: 7, paddingHorizontal: 16, paddingVertical: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 13,
  },
  heading: { flexDirection: 'row', alignItems: 'center', paddingTop: 13, paddingBottom: 6, borderBottomWidth: 1 },
  pass: { width: 190, padding: 12, borderRadius: 14, gap: 3 },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 11, gap: 4 },
  elevation: { fontVariant: ['tabular-nums'], minWidth: 65, textAlign: 'right' },
  ready: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
});
