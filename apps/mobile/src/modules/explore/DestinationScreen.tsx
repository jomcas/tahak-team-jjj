import { useIsFocused } from '@react-navigation/native';
import { hikeFrameStore, restoreHike } from '../../shell/hikeFrame';
import { focusTab } from '../../shell/navigation';
import { useLocalSnapshot } from '../../settings/useLocalSnapshot';
import { starsStore } from '../stars';
import { requestMap, runningCheckpointStore } from '../hike';
import { manualRequest } from '../profile';
import { Ridge, Topography, StarPill } from './TrailArt';
import { useCallback, useEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TahakIcon } from '../../theme/TahakIcon';
import type { Language } from '../../i18n/types';
import { usePreferences, useStrings, useTheme } from '../../settings/preferences';
import type { Palette } from '../../theme/tokens';
import { textStyles } from '../../theme/typography';
import {
  downloadPack,
  getDownloadState,
  getPack,
  localizedPlaceName,
  progressPercent,
  subscribe,
  waterWaypointBadges,
  type TrailPreview,
  type Destination,
  type DestinationPack,
  type PublishedHikeFact,
  type Waypoint,
  type WaypointType,
} from '../destination-pack';
import { ForecastCard } from '../forecast';
import { fill, formatBytes, formatDate, formatKm } from './format';
import { descentEstimate, parseDaysBucket, mountainPlaceLabel, type MountainEntry } from './mountainQuery';
import { waypointGroups } from './rows';
import strings from './strings';
import { WorksOfflineIcon } from './WorksOfflineIcon';

type Strings = Record<keyof (typeof strings)['en'], string>;
type IconName = ComponentProps<typeof TahakIcon>['name'];

// Icons carry the Waypoint type (plan.md): boot, tent, water drop, flag.
const WAYPOINT_ICONS: Record<WaypointType, IconName> = {
  jump_off: 'boot',
  campsite: 'tent',
  water: 'water',
  summit: 'flag',
};

function Section({ title, colors, children }: { title: string; colors: Palette; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[textStyles.heading, { color: colors.ink }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function DownloadPanel({
  destination,
  pack,
  onDownloaded,
  s,
  colors,
}: {
  destination: Destination;
  pack: DestinationPack | null;
  onDownloaded: (pack: DestinationPack) => void;
  s: Strings;
  colors: Palette;
}) {
  const state = useSyncExternalStore(subscribe, () => getDownloadState(destination.id));
  const needsDownload = !pack || destination.packVersion > pack.destination.packVersion;
  const size = formatBytes(destination.mapBytes);

  const start = () => {
    downloadPack(destination).then(onDownloaded, () => undefined /* shown from the state */);
  };

  if (state.status === 'downloading') {
    const percent = progressPercent(state.progress);
    return (
      <View style={styles.panel} accessibilityLiveRegion="polite">
        <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{fill(s.downloading, { percent })}</Text>
        <View
          style={[styles.track, { backgroundColor: colors.tint }]}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
        >
          <View style={[styles.bar, { backgroundColor: colors.trail, width: `${percent}%` }]} />
        </View>
        <Text style={[textStyles.label, styles.numbers, { color: colors.muted }]}>
          {fill(s.downloadingBytes, {
            done: formatBytes(state.progress.bytesDone),
            total: formatBytes(state.progress.bytesTotal),
          })}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      {state.status === 'error' ? (
        <Text style={[textStyles.body, { color: colors.ink }]}>{fill(s.downloadFailed, { error: state.error })}</Text>
      ) : pack ? (
        <Text style={[textStyles.body, { color: colors.muted }]}>
          {fill(s.downloaded, { date: formatDate(pack.downloadedAt), size: formatBytes(pack.destination.mapBytes) })}
        </Text>
      ) : (
        <Text style={[textStyles.body, { color: colors.muted }]}>{s.notDownloaded}</Text>
      )}
      {needsDownload ? (
        <Pressable
          accessibilityRole="button"
          onPress={start}
          style={({ pressed }) => [styles.button, { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 }]}
        >
          <TahakIcon name="download" size={20} color={colors.onPrimary} />
          <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>
            {state.status === 'error' ? s.retry : fill(pack ? s.update : s.download, { size })}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function WaypointRow({
  waypoint,
  language,
  s,
  colors,
}: {
  waypoint: Waypoint;
  language: Language;
  s: Strings;
  colors: Palette;
}) {
  const water = waypoint.type === 'water';
  const km = formatKm(waypoint.distanceM);
  const name = localizedPlaceName(waypoint, language);
  const badges = waterWaypointBadges(waypoint, language, s);
  return (
    <View style={[styles.waypointCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <View style={styles.waypointTop}>
        <View style={[styles.tile, { backgroundColor: water ? colors.sky : colors.tint }]}>
          <TahakIcon name={WAYPOINT_ICONS[waypoint.type]} size={20} color={water ? colors.onSky : colors.onTint} />
        </View>
        <View style={styles.grow}>
          <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{name}</Text>
          <Text style={[textStyles.label, styles.numbers, { color: colors.muted }]}>
            {[
              s[waypoint.type],
              waypoint.distanceM > 0 ? fill(s.waypointDistance, { km }) : null,
              waypoint.elevationM === null ? null : fill(s.elevation, { elevation: waypoint.elevationM }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {badges ? (
            <View style={styles.badgeRow}>
              <View style={[styles.waterPill, { backgroundColor: colors.butter }]}>
                <TahakIcon name="alert" size={13} color={colors.onButter} />
                <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>{badges.treatLabel}</Text>
              </View>
              {badges.seasonalLabel ? (
                <View style={[styles.waterPill, { backgroundColor: colors.butter }]}>
                  <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>{badges.seasonalLabel}</Text>
                </View>
              ) : null}
              {badges.locationHint ? (
                <View style={[styles.waterPillNeutral, { backgroundColor: colors.page, borderColor: colors.line }]}>
                  <Text style={[textStyles.label, { color: colors.muted }]}>{badges.locationHint}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function PackContents({
  trailId,
  pack,
  s,
  colors,
}: {
  trailId?: string;
  pack: DestinationPack;
  s: Strings;
  colors: Palette;
}) {
  const { language } = usePreferences();
  const inLanguage = pack.passages.filter((passage) => passage.language === language);
  const passages = inLanguage.length > 0 ? inLanguage : pack.passages;
  const trailsById = new Map(pack.trails.map((trail) => [trail.id, trail]));

  return (
    <>
      <Section title={s.waypoints} colors={colors}>
        {waypointGroups(pack)
          .filter((group) => group.trailId === trailId)
          .map((group) => {
            const trail = trailsById.get(group.trailId);
            const groupTitle = trail ? localizedPlaceName(trail, language) : group.trailName;
            const waterPoints = group.waypoints.filter((w) => w.type === 'water');
            const hasSeasonalWater = waterPoints.some((w) => Boolean(w.note && /seasonal/i.test(w.note)));
            return (
              <View key={group.trailId} style={styles.group}>
                {groupTitle ? (
                  <Text accessibilityRole="header" style={[textStyles.labelStrong, { color: colors.muted }]}>
                    {groupTitle}
                  </Text>
                ) : null}
                {group.waypoints.map((waypoint) => (
                  <WaypointRow key={waypoint.id} waypoint={waypoint} language={language} s={s} colors={colors} />
                ))}
                {waterPoints.length > 0 ? (
                  <View style={[styles.waterTrailNote, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                    <Text style={[textStyles.label, { color: colors.muted }]}>
                      <Text style={[textStyles.labelStrong, { color: colors.ink }]}>{s.waterTrailNoteTitle} </Text>
                      {hasSeasonalWater ? s.waterTrailNoteSeasonal : s.waterTrailNoteDefault}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
      </Section>

      <Section title={s.reference} colors={colors}>
        {passages.map((passage) => (
          <View
            key={passage.id}
            style={[styles.passage, { backgroundColor: colors.surface, borderColor: colors.line }]}
          >
            <Text style={[textStyles.body, { color: colors.ink }]}>{passage.text}</Text>
            <Text style={[textStyles.label, { color: colors.muted }]}>
              {passage.asOf
                ? fill(s.sourceAsOf, { date: passage.asOf, source: passage.source })
                : fill(s.source, { source: passage.source })}
            </Text>
          </View>
        ))}
      </Section>
    </>
  );
}

function FactRow({
  label,
  value,
  colors,
  tabular,
}: {
  label: string;
  value: string;
  colors: Palette;
  tabular?: boolean;
}) {
  return (
    <View style={styles.factRow}>
      <Text style={[textStyles.labelStrong, { color: colors.muted }]}>{label}</Text>
      <Text style={[textStyles.label, styles.grow, tabular ? styles.numbers : undefined, { color: colors.ink }]}>
        {value}
      </Text>
    </View>
  );
}

function PublishedFactsSection({
  facts,
  s,
  colors,
}: {
  facts: readonly PublishedHikeFact[];
  s: Strings;
  colors: Palette;
}) {
  if (facts.length === 0) return null;
  return (
    <Section title={s.publishedFactsTitle} colors={colors}>
      {facts.map((fact, idx) => (
        <View
          key={`${fact.url}-${idx}`}
          style={[styles.passage, { backgroundColor: colors.surface, borderColor: colors.line }]}
        >
          <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{fact.title}</Text>
          <View style={styles.factGrid}>
            {fact.jumpOffText ? <FactRow label={s.factJumpOff} value={fact.jumpOffText} colors={colors} /> : null}
            {fact.hoursToSummit ? <FactRow label={s.factHours} value={fact.hoursToSummit} colors={colors} /> : null}
            {fact.days ? <FactRow label={s.factDays} value={fact.days} colors={colors} /> : null}
            {fact.difficultyOf9 !== null ? (
              <FactRow
                label={s.factDifficulty}
                value={fill(s.badgeDifficulty, { n: fact.difficultyOf9 })}
                colors={colors}
                tabular
              />
            ) : null}
          </View>
          <Text style={[textStyles.label, { color: colors.muted }]}>
            {[fact.date ? fill(s.factReportedDate, { date: fact.date }) : null, fill(s.source, { source: fact.url })]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      ))}
    </Section>
  );
}

/** One Mountain / Destination: access status, download (if trail), published facts, and offline pack contents. */
export function DestinationScreen({ entry, onBack }: { entry: MountainEntry; onBack: () => void }) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const { language, simulationMode } = usePreferences();
  const focused = useIsFocused();
  const { running } = useSyncExternalStore(hikeFrameStore.subscribe, hikeFrameStore.getSnapshot);
  const awards = useLocalSnapshot(starsStore);
  const [picked, setPicked] = useState<string>();
  const { mountain, destination } = entry;
  const packId = destination?.id ?? mountain.destinationId;
  const [pack, setPack] = useState<DestinationPack | null | undefined>(packId ? undefined : null);

  const reload = useCallback(() => {
    if (!packId) return;
    getPack(packId).then(setPack, () => setPack(null));
  }, [packId]);

  useEffect(() => {
    if (focused) reload();
  }, [reload, focused, entry.downloaded]);

  const activePack = packId ? pack : null;
  // Prefer the downloaded copy when present: it is what works offline.
  const shownDest = activePack?.destination ?? destination;
  const title = shownDest?.name ?? mountain.name;
  const place = mountainPlaceLabel(mountain, shownDest);
  const elevationM = shownDest?.elevationM ?? mountain.elevationM;

  const previews = mountain.trails ?? [];
  const trails: TrailPreview[] = activePack
    ? activePack.trails.map((t) => {
        const cached = previews.find((p) => p.id === t.id);
        return {
          ...cached,
          ...t,
          ascentM: t.ascentM ?? cached?.ascentM,
          descentMinutes: t.descentMinutes ?? cached?.descentMinutes,
        };
      })
    : previews;
  const selected = trails.find((t) => t.id === picked) ?? trails[0];
  const sourceDate =
    mountain.statusAsOf ??
    mountain.published
      .flatMap((f) => (f.date ? [f.date] : []))
      .sort()
      .at(-1);
  // Translate only exact source reports. A new notice must never inherit an older translation.
  const reportKey = (Object.keys(strings.en) as (keyof typeof strings.en)[]).find(
    (key) => strings.en[key] === mountain.statusNote,
  );
  const caution = mountain.status !== 'not_confirmed';
  const accessColor = caution ? colors.onButter : colors.muted;
  const openMap = async (start: boolean) => {
    if (!packId || !selected) return;
    const interrupted = start ? await runningCheckpointStore.load() : null;
    requestMap({ destinationId: packId, trailId: selected.id, start: start && !interrupted });
    focusTab('hike');
  };
  return (
    <View style={styles.grow}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={onBack} hitSlop={8} style={styles.back}>
          <TahakIcon name="back" size={24} color={colors.muted} />
          <Text style={[textStyles.bodyStrong, { color: colors.muted }]}>{s.back}</Text>
        </Pressable>

        <View style={{ borderRadius: 16, overflow: 'hidden' }}>
          <Topography />
          <View
            style={{
              position: 'absolute',
              bottom: 10,
              left: 10,
              right: 10,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            {elevationM != null ? (
              <Text
                style={[
                  textStyles.heading,
                  styles.numbers,
                  { backgroundColor: colors.surface, color: colors.ink, paddingHorizontal: 10, borderRadius: 8 },
                ]}
              >
                {fill(s.elevation, { elevation: elevationM.toLocaleString('en-US') })}
              </Text>
            ) : null}
            <Text
              style={[
                textStyles.label,
                { backgroundColor: colors.surface, color: colors.muted, paddingHorizontal: 7, borderRadius: 6 },
              ]}
            >
              {s.illustration}
            </Text>
          </View>
        </View>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header" style={[textStyles.title, styles.grow, { color: colors.ink }]}>
              {title}
            </Text>
            {activePack ? <WorksOfflineIcon /> : null}
          </View>
          <Text style={[textStyles.body, { color: colors.muted }]}>
            {[...new Set([place, mountain.region].filter(Boolean))].join(' · ')}
          </Text>
          {mountain.altNames.length > 0 ? (
            <Text style={[textStyles.label, { color: colors.muted }]}>
              {fill(s.alsoKnownAs, { names: mountain.altNames.join(', ') })}
            </Text>
          ) : null}
          {shownDest?.isPlaceholder ? (
            <View style={[styles.chip, { backgroundColor: colors.butter }]}>
              <TahakIcon name="alert" size={16} color={colors.onButter} />
              <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>{s.placeholder}</Text>
            </View>
          ) : null}

          <View
            style={[
              styles.statusBanner,
              {
                backgroundColor: caution ? colors.butter : colors.page,
                borderColor: caution ? colors.butter : colors.line,
                borderWidth: 1,
              },
            ]}
          >
            {caution ? <TahakIcon name="alert" size={18} color={accessColor} /> : null}
            <View style={[styles.grow, { gap: 4 }]}>
              <Text style={[textStyles.bodyStrong, { color: accessColor }]}>
                {mountain.status === 'closed'
                  ? s.statusClosedTitle
                  : mountain.status === 'unclear'
                    ? s.statusUnclearTitle
                    : s.statusNotConfirmed}
              </Text>
              {caution ? (
                <Text style={[textStyles.label, { color: accessColor }]}>
                  {[reportKey ? s[reportKey] : mountain.statusNote, s.accessCheck, mountain.statusSource]
                    .filter(Boolean)
                    .join(' ')}
                </Text>
              ) : null}
              <Text style={[textStyles.label, { color: accessColor }]}>
                {[
                  fill(s.research, { date: mountain.researchedAt ?? s.unknownDate }),
                  fill(s.sourceDate, { date: sourceDate ?? s.unknownDate }),
                ].join(' · ')}
              </Text>
            </View>
          </View>
        </View>
        {selected ? (
          <Section title={s.chooseTrail} colors={colors}>
            {trails.map((t) => {
              const checked = t.id === selected.id;
              const days = parseDaysBucket([{ days: t.tripLength ?? null }]);
              const minutes = descentEstimate(t);
              const meta = [
                fill(s.oneWay, { km: formatKm(t.distanceM) }),
                t.ascentM ? fill(s.climb, { m: t.ascentM.toLocaleString('en-US') }) : null,
                minutes ? fill(s.descent, { n: minutes }) : null,
                days === 'day'
                  ? s.filterDayHike
                  : days === 'overnight'
                    ? s.filterOvernight
                    : days === 'multi'
                      ? s.filterMultiDay
                      : null,
                t.difficultyOf9 ? fill(s.badgeDifficulty, { n: t.difficultyOf9 }) : null,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked }}
                  onPress={() => setPicked(t.id)}
                  style={[
                    styles.row,
                    {
                      borderWidth: 1,
                      borderColor: checked ? colors.primary : colors.line,
                      backgroundColor: checked ? colors.tint : colors.surface,
                    },
                  ]}
                >
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      borderWidth: checked ? 5 : 1,
                      borderColor: checked ? colors.primary : colors.muted,
                      backgroundColor: colors.surface,
                    }}
                  />
                  <View style={styles.grow}>
                    <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>
                      {localizedPlaceName(t, language)}
                    </Text>
                    <Text style={[textStyles.label, styles.numbers, { color: colors.muted }]}>{meta}</Text>
                  </View>
                  {!running ? <StarPill trail={t} destinationId={packId} awards={awards} /> : null}
                </Pressable>
              );
            })}
            <View style={[styles.passage, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <Text style={[textStyles.labelStrong, { color: colors.ink }]}>
                {localizedPlaceName(selected, language)}
              </Text>
              <Ridge wide trail={selected} />
              <Text style={[textStyles.label, { color: colors.muted }]}>
                {[s.profileChart, fill(s.oneWay, { km: formatKm(selected.distanceM) })].join(' · ')}
              </Text>
            </View>
          </Section>
        ) : null}
        {shownDest?.summary[language] ? (
          <Text style={[textStyles.body, { color: colors.ink }]}>{shownDest.summary[language]}</Text>
        ) : null}
        {activePack && destination && mountain.status !== 'closed' ? (
          <DownloadPanel destination={destination} pack={activePack} onDownloaded={setPack} s={s} colors={colors} />
        ) : null}
        {!shownDest ? (
          <View style={[styles.passage, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[textStyles.body, { color: colors.muted }]}>
              {mountain.level === 'listed' ? s.listedOnlyNote : s.noOfflineTrailNote}
            </Text>
            {mountain.latitude !== null && mountain.longitude !== null ? (
              <Text style={[textStyles.label, styles.numbers, { color: colors.muted }]}>
                {fill(s.coordinatesLabel, {
                  lat: mountain.latitude.toFixed(5),
                  lon: mountain.longitude.toFixed(5),
                })}
              </Text>
            ) : null}
          </View>
        ) : null}

        {activePack && shownDest ? <ForecastCard destinationId={shownDest.id} /> : null}

        <PublishedFactsSection facts={mountain.published} s={s} colors={colors} />

        {activePack ? <PackContents trailId={selected?.id} pack={activePack} s={s} colors={colors} /> : null}

        {!activePack && mountain.sources.length > 0 ? (
          <Section title={s.sourcesTitle} colors={colors}>
            <View style={[styles.passage, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {mountain.sources.map((src) => (
                <Text key={src} style={[textStyles.label, { color: colors.muted }]}>
                  {src}
                </Text>
              ))}
            </View>
          </Section>
        ) : null}
        <Text style={[textStyles.label, { color: colors.muted }]}>{s.credit}</Text>
      </ScrollView>
      <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
        {mountain.status === 'closed' ? (
          <View style={[styles.button, { backgroundColor: colors.butter }]}>
            <TahakIcon name="alert" size={18} color={colors.onButter} />
            <Text style={[textStyles.bodyStrong, styles.grow, { color: colors.onButter }]}>{s.closedCta}</Text>
          </View>
        ) : mountain.level !== 'trail' ? (
          <Pressable
            accessibilityRole="button"
            style={[styles.button, { backgroundColor: colors.tint }]}
            onPress={() => {
              manualRequest.set(mountain);
              focusTab('profile');
            }}
          >
            <Text style={[textStyles.bodyStrong, { color: colors.onTint }]}>{s.manualCta}</Text>
          </Pressable>
        ) : running ? (
          <Pressable
            style={[styles.button, { backgroundColor: colors.primary }]}
            onPress={() => {
              restoreHike();
              focusTab('hike');
            }}
          >
            <Text style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>{s.active}</Text>
          </Pressable>
        ) : activePack && selected ? (
          <View style={styles.titleRow}>
            <Pressable
              accessibilityRole="button"
              style={[styles.button, styles.grow, { backgroundColor: colors.primary }]}
              onPress={() => void openMap(true)}
            >
              <Text numberOfLines={2} style={[textStyles.bodyStrong, { color: colors.onPrimary }]}>
                {fill(simulationMode ? s.startDemo : s.startTrail, { trail: localizedPlaceName(selected, language) })}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[styles.button, { backgroundColor: colors.tint }]}
              onPress={() => void openMap(false)}
            >
              <TahakIcon name="map" size={18} color={colors.onTint} />
              <Text style={[textStyles.bodyStrong, { color: colors.onTint }]}>{s.map}</Text>
            </Pressable>
          </View>
        ) : destination && activePack === null ? (
          <DownloadPanel destination={destination} pack={null} onDownloaded={setPack} s={s} colors={colors} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 12,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: 44,
    marginLeft: -6,
  },
  header: {
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  panel: {
    gap: 10,
  },
  track: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 5,
  },
  numbers: {
    fontVariant: ['tabular-nums'],
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  section: {
    gap: 8,
  },
  group: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  waypointCard: {
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  waypointTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  waterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  waterPillNeutral: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  waterTrailNote: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
  },
  passage: {
    gap: 6,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    marginTop: 4,
  },
  statusIcon: {
    marginTop: 2,
  },
  factGrid: {
    gap: 5,
  },
  factRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
});
