import {
  useCallback,
  useDeferredValue,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStrings, useTheme } from '../../settings/preferences';
import { useLocalSnapshot } from '../../settings/useLocalSnapshot';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as type } from '../../theme/typography';
import { useConnectivity } from '../../shell/connectivity';
import { hikeFrameStore } from '../../shell/hikeFrame';
import { OfflineStrip } from '../../shell/offline';
import { column } from '../first-launch/TourUI';
import { starsStore, trailKey } from '../stars';
import { useExploreDirectory } from './exploreStore';
import { FilterSheet } from './FilterSheet';
import { fill } from './format';
import {
  FactCard,
  GALLERY_MAX_WIDTH,
  GalleryCard,
  GallerySectionHeading,
  NameOnlyRow,
  SpotlightCard,
} from './GalleryCards';
import { refreshMountainPhotos, resolveCoverPhoto, useMountainPhotos } from './mountainPhotos';
import {
  activeFilterCount,
  DEFAULT_EXPLORE_FILTERS,
  filterMountainEntries,
  galleryColumns,
  gallerySections,
  ledgerSections,
  mountainPlaceLabel,
  pickSpotlightEntry,
  type MountainEntry,
  type ExploreFilters,
} from './mountainQuery';
import { SPOTLIGHT_PHOTOS } from './reliefRegistry';
import strings from './strings';
import { Ridge, StarPill } from './TrailArt';

export { useExploreDirectory } from './exploreStore';

type LedgerRow = { id: string; title: string; count: number } | { id: string; entry: MountainEntry };

type GalleryRow =
  | { kind: 'heading'; id: string; title: string; count: number; subtitle?: string }
  | { kind: 'cardRow'; id: string; items: MountainEntry[] }
  | { kind: 'factRow'; id: string; items: MountainEntry[] }
  | { kind: 'nameRow'; id: string; entry: MountainEntry }
  | { kind: 'toggle'; id: string; sectionKey: string; label: string; expanded: boolean };

const SPOTLIGHT_PHOTO_IDS = Object.keys(SPOTLIGHT_PHOTOS);

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function DestinationList({
  onOpen,
  source,
  first,
  savedOnly = false,
  fullDirectory = false,
  gallery = false,
  header,
  browseBanner,
}: {
  onOpen: (entry: MountainEntry) => void;
  source: ReturnType<typeof useExploreDirectory>;
  first: boolean;
  /** Starts with only the maps on this phone. */
  savedOnly?: boolean;
  fullDirectory?: boolean;
  /** Photo spotlight + Trail Relief gallery layout used on the main Explore tab. */
  gallery?: boolean;
  /** Scrolls with the list, for windows too short to pin it above. */
  header?: ReactNode;
  /** Shown at the top of the gallery body when not actively searching or filtering. */
  browseBanner?: ReactNode;
}) {
  const { directory, refresh, refreshing } = source;
  const { offline } = useConnectivity();
  const photos = useMountainPhotos();
  const refreshAll = useCallback(() => {
    void refreshMountainPhotos({ force: true });
    return refresh();
  }, [refresh]);
  const s = useStrings(strings);
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors: c } = useTheme();
  const awards = useLocalSnapshot(starsStore);
  const { running } = useSyncExternalStore(hikeFrameStore.subscribe, hikeFrameStore.getSnapshot);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [filters, setFilters] = useState<ExploreFilters>({
    ...DEFAULT_EXPLORE_FILTERS,
    first,
    ...(savedOnly ? { availability: 'offline_only' } : null),
  });
  const [sheet, setSheet] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [expandedRegions, setExpandedRegions] = useState<Record<string, boolean>>({});

  const count = activeFilterCount(filters);
  const searching = !!deferredQuery.trim() || count > 0;
  const usableWidth = Math.max(280, width - insets.left - insets.right);
  const cols = galleryColumns(usableWidth, fontScale);
  const factCols = cols >= 3 ? 2 : 1;
  const wide = usableWidth >= 720;
  const sidePad = usableWidth >= 600 ? 24 : 16;
  const containerStyle = gallery
    ? { width: '100%' as const, maxWidth: GALLERY_MAX_WIDTH, alignSelf: 'center' as const }
    : column;

  const matches = useMemo(
    () => filterMountainEntries(directory?.entries ?? [], deferredQuery, filters, fullDirectory),
    [directory, deferredQuery, filters, fullDirectory],
  );
  const saved = useMemo(() => matches.filter((e) => e.downloaded), [matches]);

  const spotlight = useMemo(
    () => (gallery && !searching ? pickSpotlightEntry(matches, SPOTLIGHT_PHOTO_IDS) : null),
    [gallery, searching, matches],
  );

  const regionTitle = useCallback(
    (key: string) =>
      key === 'facts'
        ? s.filterFactsOnly
        : key === 'listed'
          ? s.nameOnly
          : key === 'Cordillera Administrative Region'
            ? s.car
            : key || s.sectionMore,
    [s.car, s.filterFactsOnly, s.nameOnly, s.sectionMore],
  );

  const toggleRegion = useCallback((key: string) => {
    setExpandedRegions((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const galleryRows = useMemo<GalleryRow[]>(() => {
    if (!gallery) return [];
    const out: GalleryRow[] = [];

    if (searching) {
      const mapped = matches.filter((e) => e.mountain.level === 'trail');
      const facts = matches.filter((e) => e.mountain.level === 'facts');
      const listed = matches.filter((e) => e.mountain.level === 'listed');

      for (const [idx, group] of chunk(mapped, cols).entries()) {
        out.push({ kind: 'cardRow', id: `search-mapped-${idx}`, items: group });
      }
      if (facts.length) {
        out.push({ kind: 'heading', id: 'search-facts-h', title: s.filterFactsOnly, count: facts.length });
        for (const [idx, group] of chunk(facts, factCols).entries()) {
          out.push({ kind: 'factRow', id: `search-facts-${idx}`, items: group });
        }
      }
      if (listed.length) {
        out.push({ kind: 'heading', id: 'search-listed-h', title: s.nameOnly, count: listed.length });
        for (const entry of listed) {
          out.push({ kind: 'nameRow', id: `search-listed-${entry.mountain.id}`, entry });
        }
      }
      return out;
    }

    const exclude = new Set<string>();
    for (const entry of saved) exclude.add(entry.mountain.id);
    if (spotlight) exclude.add(spotlight.mountain.id);

    const { regions, facts } = gallerySections(matches, exclude);
    const regionPreviewLimit = Math.max(4, cols * 2);

    for (const region of regions) {
      const isOpen = !!expandedRegions[region.key];
      const shown = isOpen ? region.items : region.items.slice(0, regionPreviewLimit);
      out.push({
        kind: 'heading',
        id: `reg-h-${region.key}`,
        title: regionTitle(region.key),
        count: region.items.length,
      });
      for (const [idx, group] of chunk(shown, cols).entries()) {
        out.push({ kind: 'cardRow', id: `reg-${region.key}-${idx}`, items: group });
      }
      if (region.items.length > regionPreviewLimit) {
        out.push({
          kind: 'toggle',
          id: `reg-toggle-${region.key}`,
          sectionKey: region.key,
          label: isOpen ? s.showLess : fill(s.seeAll, { count: region.items.length }),
          expanded: isOpen,
        });
      }
    }

    if (facts.length) {
      const isOpen = !!expandedRegions.facts;
      const factPreviewLimit = factCols * 3;
      const shown = isOpen ? facts : facts.slice(0, factPreviewLimit);
      out.push({
        kind: 'heading',
        id: 'more-facts-h',
        title: s.sectionMore,
        count: facts.length,
        subtitle: s.moreFactsSub,
      });
      for (const [idx, group] of chunk(shown, factCols).entries()) {
        out.push({ kind: 'factRow', id: `more-facts-${idx}`, items: group });
      }
      if (facts.length > factPreviewLimit) {
        out.push({
          kind: 'toggle',
          id: 'more-facts-toggle',
          sectionKey: 'facts',
          label: isOpen ? s.showLess : fill(s.seeAll, { count: facts.length }),
          expanded: isOpen,
        });
      }
    }

    return out;
  }, [
    gallery,
    searching,
    matches,
    saved,
    spotlight,
    cols,
    factCols,
    expandedRegions,
    regionTitle,
    s.filterFactsOnly,
    s.moreFactsSub,
    s.nameOnly,
    s.sectionMore,
    s.seeAll,
    s.showLess,
  ]);

  const { rows: ledgerRows, factsCount } = useMemo(() => {
    if (gallery) return { rows: [] as LedgerRow[], factsCount: 0 };
    const ledger = ledgerSections(matches, fullDirectory || expanded || searching);
    const rows: LedgerRow[] = [];
    for (const { key, items } of ledger.sections) {
      rows.push({ id: 'section-' + key, title: regionTitle(key), count: items.length });
      for (const entry of items) rows.push({ id: entry.mountain.id, entry });
    }
    return { rows, factsCount: ledger.factsCount };
  }, [gallery, matches, fullDirectory, expanded, searching, regionTitle]);

  const ink = { color: c.ink };
  const muted = { color: c.muted };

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

  const ledgerHeading = (title: string, n: number) => (
    <View style={[styles.heading, { borderColor: c.line }]}>
      <Text accessibilityRole="header" style={[type.labelStrong, muted, { flex: 1, letterSpacing: 0.5 }]}>
        {title}
      </Text>
      <Text style={[type.label, muted]}>{n}</Text>
    </View>
  );

  const elevation = (n: number | null) =>
    n === null ? '' : fill(s.elevation, { elevation: n.toLocaleString('en-US') });

  const shelfCardWidth = Math.min(240, Math.round(usableWidth * (usableWidth < 360 ? 0.74 : 0.62)));

  const resetFilters = () => {
    setFilters({ ...DEFAULT_EXPLORE_FILTERS, first: false });
    setQuery('');
  };

  const searchAndChips = (
    <>
      <View
        style={[
          containerStyle,
          { paddingLeft: sidePad + insets.left, paddingRight: sidePad + insets.right },
        ]}
      >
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
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel={s.clearSearch}
              hitSlop={15}
            >
              <TahakIcon name="close" size={18} color={c.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[containerStyle, styles.chipsScroll]}
        contentContainerStyle={[
          styles.chips,
          { paddingLeft: sidePad + insets.left, paddingRight: sidePad + insets.right },
        ]}
      >
        {chip(
          count ? fill(s.filtersButtonCount, { count }) : s.filtersButton,
          !!count,
          () => setSheet(true),
          true,
        )}
        {chip(s.filterOnPhone, filters.availability === 'offline_only', () =>
          setFilters({
            ...filters,
            availability: filters.availability === 'offline_only' ? 'all' : 'offline_only',
          }),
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
          setFilters({
            ...filters,
            first: false,
            difficulty: filters.difficulty === 'hard' ? 'any' : 'hard',
          }),
        )}
      </ScrollView>
    </>
  );

  const gap = wide ? 16 : 12;

  const renderGalleryItem = useCallback(
    ({ item }: { item: GalleryRow }) => {
      if (item.kind === 'heading') {
        return (
          <GallerySectionHeading
            title={item.title}
            count={item.count}
            subtitle={item.subtitle}
          />
        );
      }
      if (item.kind === 'cardRow') {
        const blanks = cols - item.items.length;
        return (
          <View style={[styles.gridRow, { gap, marginBottom: wide ? 22 : 18 }]}>
            {item.items.map((entry) => (
              <GalleryCard
                key={entry.mountain.id}
                entry={entry}
                awards={awards}
                running={running}
                compact={cols === 1}
                photo={resolveCoverPhoto(
                  entry.mountain.id,
                  entry.mountain.destinationId,
                  photos.byMountain,
                  photos.localUris,
                )}
                onSelect={onOpen}
              />
            ))}
            {blanks > 0
              ? Array.from({ length: blanks }, (_, i) => (
                  <View key={`blank-${i}`} style={{ flex: 1 }} />
                ))
              : null}
          </View>
        );
      }
      if (item.kind === 'factRow') {
        const blanks = factCols - item.items.length;
        return (
          <View style={[styles.gridRow, { gap: 10, marginBottom: 10 }]}>
            {item.items.map((entry) => (
              <FactCard
                key={entry.mountain.id}
                entry={entry}
                awards={awards}
                running={running}
                onSelect={onOpen}
              />
            ))}
            {blanks > 0
              ? Array.from({ length: blanks }, (_, i) => (
                  <View key={`fblank-${i}`} style={{ flex: 1 }} />
                ))
              : null}
          </View>
        );
      }
      if (item.kind === 'nameRow') {
        return <NameOnlyRow entry={item.entry} onSelect={onOpen} />;
      }
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: item.expanded }}
          onPress={() => toggleRegion(item.sectionKey)}
          style={({ pressed }) => [
            styles.seeAllBtn,
            { backgroundColor: c.tint, opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <Text style={[type.bodyStrong, { color: c.onTint }]}>{item.label}</Text>
          <TahakIcon
            name="next"
            size={18}
            color={c.onTint}
            style={item.expanded ? { transform: [{ rotate: '-90deg' }] } : undefined}
          />
        </Pressable>
      );
    },
    [awards, c.onTint, c.tint, cols, factCols, gap, onOpen, photos, running, toggleRegion, wide],
  );

  if (gallery) {
    return (
      <View style={{ flex: 1 }}>
        {searchAndChips}
        <FlatList
          data={galleryRows}
          keyExtractor={(row) => row.id}
          refreshing={refreshing && !!directory && directory.status !== 'offline'}
          onRefresh={refreshAll}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          updateCellsBatchingPeriod={40}
          windowSize={7}
          removeClippedSubviews
          contentContainerStyle={[
            containerStyle,
            {
              paddingLeft: sidePad + insets.left,
              paddingRight: sidePad + insets.right,
              paddingTop: 6,
              paddingBottom: 28,
            },
          ]}
          ListHeaderComponent={
            <>
              <OfflineStrip style={{ marginBottom: 10 }} />
              {header}
              {!searching ? browseBanner : null}
              {directory && searching ? (
                <View style={[styles.inline, { paddingVertical: 6 }]}>
                  <Text style={[type.label, muted, { flex: 1 }]}>
                    {fill(s.results, { n: matches.length.toLocaleString('en-US') })}
                  </Text>
                  <Pressable accessibilityRole="button" hitSlop={14} onPress={resetFilters}>
                    <Text style={[type.labelStrong, ink]}>{s.filterReset}</Text>
                  </Pressable>
                </View>
              ) : null}
              {directory && directory.status !== 'online' && !refreshing && !offline ? (
                <Pressable
                  accessibilityRole="button"
                  style={[styles.inline, { minHeight: 44 }]}
                  onPress={refresh}
                >
                  <Text style={[type.label, muted, { flex: 1 }]}>
                    {directory.status === 'offline' ? s.offlineDirectory : s.serverErrorTitle}
                  </Text>
                  <Text style={[type.labelStrong, ink]}>{s.retry}</Text>
                </Pressable>
              ) : null}
              {filters.first || filters.difficulty !== 'any' ? (
                <Text style={[type.label, muted, { marginBottom: 8 }]}>{s.unknownDifficulty}</Text>
              ) : null}
              {!searching && spotlight ? (
                <SpotlightCard
                  entry={spotlight}
                  awards={awards}
                  running={running}
                  wide={wide}
                  photo={resolveCoverPhoto(
                    spotlight.mountain.id,
                    spotlight.mountain.destinationId,
                    photos.byMountain,
                    photos.localUris,
                  )}
                  onSelect={onOpen}
                />
              ) : null}
              {!searching && saved.length > 0 ? (
                <>
                  <GallerySectionHeading title={s.sectionOnPhone} count={saved.length} />
                  <ScrollView
                    horizontal
                    style={{ marginHorizontal: -sidePad }}
                    contentContainerStyle={{
                      gap: 12,
                      paddingHorizontal: sidePad,
                      paddingBottom: 4,
                    }}
                    showsHorizontalScrollIndicator={false}
                  >
                    {saved.map((entry) => (
                      <View key={entry.mountain.id} style={{ width: shelfCardWidth }}>
                        <GalleryCard
                          entry={entry}
                          awards={awards}
                          running={running}
                          compact={false}
                          photo={resolveCoverPhoto(
                            entry.mountain.id,
                            entry.mountain.destinationId,
                            photos.byMountain,
                            photos.localUris,
                          )}
                          onSelect={onOpen}
                        />
                      </View>
                    ))}
                  </ScrollView>
                </>
              ) : null}
            </>
          }
          ListEmptyComponent={
            !spotlight && saved.length === 0 ? (
              <View style={{ gap: 10, paddingVertical: 36, alignItems: 'center' }}>
                <Text style={[type.heading, ink]}>{directory ? s.noMatchesTitle : s.loading}</Text>
                {directory ? (
                  <>
                    <Text style={[type.body, muted, { textAlign: 'center' }]}>{s.noMatchesBody}</Text>
                    {chip(s.clearFilters, false, resetFilters)}
                  </>
                ) : null}
              </View>
            ) : null
          }
          ListFooterComponent={
            directory ? (
              <Text style={[type.label, muted, styles.attribution]}>{s.galleryAttribution}</Text>
            ) : null
          }
          renderItem={renderGalleryItem}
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

  return (
    <View style={{ flex: 1 }}>
      {searchAndChips}
      <FlatList
        data={ledgerRows}
        keyExtractor={(row) => row.id}
        refreshing={refreshing && !!directory && directory.status !== 'offline'}
        onRefresh={refresh}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[column, { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 24 }]}
        ListHeaderComponent={
          <>
            {header}
            <OfflineStrip quiet={fullDirectory} />
            {directory && (!fullDirectory || searching) ? (
              <View style={[styles.inline, { paddingVertical: 4 }]}>
                <Text style={[type.label, muted, { flex: 1 }]}>
                  {fill(searching ? s.results : s.directoryHint, {
                    n: matches.length.toLocaleString('en-US'),
                  })}
                </Text>
                {searching ? (
                  <Pressable accessibilityRole="button" hitSlop={14} onPress={resetFilters}>
                    <Text style={[type.labelStrong, ink]}>{s.filterReset}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {directory && directory.status !== 'online' && !refreshing && !offline ? (
              <Pressable
                accessibilityRole="button"
                style={[styles.inline, { minHeight: 48 }]}
                onPress={refresh}
              >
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
                {ledgerHeading(s.sectionOnPhone, saved.length)}
                <ScrollView
                  horizontal
                  style={{ marginHorizontal: -16 }}
                  contentContainerStyle={{ gap: 10, paddingVertical: 10, paddingHorizontal: 16 }}
                  showsHorizontalScrollIndicator={false}
                >
                  {saved.map((entry) => {
                    const m = entry.mountain;
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => onOpen(entry)}
                        accessibilityRole="button"
                        style={[
                          styles.pass,
                          {
                            backgroundColor: c.tint,
                            width: 190 * Math.min(Math.max(fontScale, 1), 1.4),
                          },
                        ]}
                      >
                        <View style={styles.inline}>
                          <Text numberOfLines={1} style={[type.heading, { color: c.onTint, flex: 1 }]}>
                            {m.name}
                          </Text>
                          <TahakIcon name="saved" size={17} color={c.onTint} />
                        </View>
                        <View style={styles.inline}>
                          <Text style={[type.labelStrong, { color: c.onTint }]}>
                            {elevation(m.elevationM)}
                          </Text>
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
            {directory ? chip(s.clearFilters, false, resetFilters) : null}
          </View>
        }
        ListFooterComponent={
          !fullDirectory && !searching && factsCount ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setExpanded(!expanded)}
              style={[styles.inline, { paddingVertical: 18 }]}
            >
              <Text style={[type.bodyStrong, ink, { flexShrink: 1 }]}>
                {fill(s.moreFacts, { count: factsCount })}
              </Text>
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
          if ('title' in item) return ledgerHeading(item.title, item.count);
          const e = item.entry;
          const m = e.mountain;
          const trail =
            m.trails?.find((t) => awards[trailKey(m.destinationId ?? '', t.id)]) ?? m.trails?.[0];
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
                <Text numberOfLines={2} style={[type.bodyStrong, ink, { flex: 1 }]}>
                  {m.name}
                </Text>
                {trail ? <Ridge trail={trail} /> : null}
                <Text style={[type.bodyStrong, ink, styles.elevation]}>{elevation(m.elevationM)}</Text>
              </View>
              <View style={[styles.inline, { flexWrap: 'wrap', rowGap: 4 }]}>
                <Text numberOfLines={1} style={[type.label, muted, styles.place]}>
                  {mountainPlaceLabel(m, e.destination)}
                </Text>
                <View
                  style={[
                    styles.ready,
                    { backgroundColor: warning ? c.butter : e.downloaded ? c.tint : undefined },
                  ]}
                >
                  {warning ? <TahakIcon name="alert" size={13} color={c.onButter} /> : null}
                  <Text
                    style={[
                      type.label,
                      { color: warning ? c.onButter : e.downloaded ? c.onTint : c.muted },
                    ]}
                  >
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
  place: { flexGrow: 1, flexShrink: 1, flexBasis: 90 },
  search: {
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    gap: 9,
    alignItems: 'center',
  },
  chipsScroll: { flexGrow: 0, marginTop: 6, marginBottom: 4 },
  chips: { gap: 10, paddingVertical: 6, alignItems: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 13,
  },
  gridRow: { flexDirection: 'row', alignItems: 'flex-start' },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 4,
  },
  attribution: { marginTop: 22, lineHeight: 19 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 13,
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  pass: { padding: 12, borderRadius: 14, gap: 3 },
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
