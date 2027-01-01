import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStrings, useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as type } from '../../theme/typography';
import type { Awards } from '../stars';
import { trailKey } from '../stars';
import { fill, formatKm } from './format';
import type { ResolvedPhoto } from './mountainPhotos';
import { mountainPlaceLabel, type MountainEntry } from './mountainQuery';
import { hasReliefArt, ReliefFrame } from './ReliefArt';
import strings from './strings';
import { Ridge, StarPill } from './TrailArt';

export const GALLERY_MAX_WIDTH = 1040;

function pickTrail(entry: MountainEntry, awards: Awards) {
  const trails = entry.mountain.trails ?? [];
  return (
    trails.find((t) => awards[trailKey(entry.mountain.destinationId ?? '', t.id)]) ?? trails[0]
  );
}

function cardBadge(entry: MountainEntry, s: Record<keyof (typeof strings)['en'], string>) {
  const { status } = entry.mountain;
  if (status === 'closed') return { label: s.badgeReportedClosed, kind: 'closed' as const };
  if (status === 'unclear') return { label: s.badgeAccessUnclear, kind: 'unclear' as const };
  if (entry.downloaded) return { label: s.worksOffline, kind: 'offline' as const };
  return undefined;
}

export const GalleryCard = memo(function GalleryCard({
  entry,
  awards,
  running,
  compact,
  photo,
  onSelect,
}: {
  entry: MountainEntry;
  awards: Awards;
  running: boolean;
  compact: boolean;
  photo?: ResolvedPhoto;
  onSelect: (entry: MountainEntry) => void;
}) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const m = entry.mountain;
  const trail = pickTrail(entry, awards);
  const destId = m.destinationId;
  const elevation =
    m.elevationM === null ? '' : fill(s.elevation, { elevation: m.elevationM.toLocaleString('en-US') });
  const badge = useMemo(() => cardBadge(entry, s), [entry, s]);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onSelect(entry)}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.78 : 1 }]}
    >
      {hasReliefArt(destId) ? (
        <ReliefFrame
          destinationId={destId}
          selectedTrailId={trail?.id}
          aspectRatio={compact ? 16 / 10 : 4 / 3}
          borderRadius={16}
          strokeWidth={compact ? 5 : 6}
          badge={badge}
          photo={photo}
          compactInset={!compact}
        />
      ) : (
        <View style={[styles.fallbackArt, { backgroundColor: c.tint }]}>
          {trail ? <Ridge trail={trail} pass /> : null}
        </View>
      )}
      <View style={styles.caption}>
        <Text
          numberOfLines={2}
          style={[compact ? styles.cardTitleCompact : styles.cardTitle, { color: c.ink }]}
        >
          {m.name}
        </Text>
        <Text numberOfLines={1} style={[type.label, { color: c.muted }]}>
          {mountainPlaceLabel(m, entry.destination)}
        </Text>
        <View style={styles.metaRow}>
          {elevation ? (
            <Text style={[type.labelStrong, styles.tabular, { color: c.ink }]}>{elevation}</Text>
          ) : null}
          {trail ? (
            <Text style={[type.labelStrong, styles.tabular, { color: c.ink }]}>
              {fill(s.trailDistance, { km: formatKm(trail.distanceM) })}
            </Text>
          ) : null}
          {!running ? (
            <StarPill trail={trail} awards={awards} destinationId={m.destinationId} />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});

export const SpotlightCard = memo(function SpotlightCard({
  entry,
  awards,
  running,
  wide,
  photo,
  onSelect,
}: {
  entry: MountainEntry;
  awards: Awards;
  running: boolean;
  wide: boolean;
  photo?: ResolvedPhoto;
  onSelect: (entry: MountainEntry) => void;
}) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const [showCredit, setShowCredit] = useState(false);
  const m = entry.mountain;
  const trail = pickTrail(entry, awards);
  const destId = m.destinationId;
  const diff = trail?.difficultyOf9 ?? entry.difficultyOf9;
  const eyebrow =
    diff != null
      ? `${s.spotlightBadge} · ${fill(s.spotlightDifficulty, { n: diff })}`
      : s.spotlightBadge;
  const elevation =
    m.elevationM === null ? '' : fill(s.elevation, { elevation: m.elevationM.toLocaleString('en-US') });
  const badge = useMemo(() => cardBadge(entry, s), [entry, s]);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onSelect(entry)}
      style={({ pressed }) => [
        styles.spot,
        wide ? styles.spotWide : null,
        { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={wide ? styles.spotMediaWide : undefined}>
        {hasReliefArt(destId) ? (
          <ReliefFrame
            destinationId={destId}
            selectedTrailId={trail?.id}
            aspectRatio={wide ? undefined : 16 / 10}
            height={wide ? 280 : undefined}
            borderRadius={0}
            strokeWidth={5}
            badge={badge}
            photo={photo}
            wideInset={wide}
          />
        ) : null}
        {photo ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fill(s.photoCredit, { credit: photo.credit, license: photo.license })}
            hitSlop={10}
            onPress={(e) => {
              e.stopPropagation();
              setShowCredit((v) => !v);
            }}
            style={styles.creditBadge}
          >
            <Text style={styles.creditBadgeText}>
              {showCredit ? fill(s.photoCredit, { credit: photo.credit, license: photo.license }) : '©'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View style={[styles.spotText, wide ? styles.spotTextWide : null]}>
        <Text style={[type.label, { color: c.muted }]}>{eyebrow}</Text>
        <Text
          numberOfLines={2}
          style={[wide ? styles.spotTitleWide : styles.spotTitle, { color: c.ink }]}
        >
          {m.name}
        </Text>
        <Text numberOfLines={1} style={[type.body, { color: c.muted }]}>
          {mountainPlaceLabel(m, entry.destination)}
        </Text>
        <View style={[styles.metaRow, { marginTop: 8 }]}>
          {elevation ? (
            <Text style={[type.labelStrong, styles.tabular, { color: c.ink }]}>{elevation}</Text>
          ) : null}
          {trail ? (
            <Text style={[type.labelStrong, styles.tabular, { color: c.ink }]}>
              {fill(s.oneWay, { km: formatKm(trail.distanceM) })}
            </Text>
          ) : null}
          {trail?.ascentM ? (
            <Text style={[type.labelStrong, styles.tabular, { color: c.ink }]}>
              {fill(s.climb, { m: trail.ascentM.toLocaleString('en-US') })}
            </Text>
          ) : null}
          {!running ? (
            <StarPill trail={trail} awards={awards} destinationId={m.destinationId} />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});

export const FactCard = memo(function FactCard({
  entry,
  awards,
  running,
  onSelect,
}: {
  entry: MountainEntry;
  awards: Awards;
  running: boolean;
  onSelect: (entry: MountainEntry) => void;
}) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const m = entry.mountain;
  const warning = m.status !== 'not_confirmed';
  const elevation =
    m.elevationM === null ? '' : fill(s.elevation, { elevation: m.elevationM.toLocaleString('en-US') });

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onSelect(entry)}
      style={({ pressed }) => [
        styles.factCard,
        { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.78 : 1 },
      ]}
    >
      <View style={styles.factTop}>
        <Text numberOfLines={2} style={[styles.cardTitle, { color: c.ink, flex: 1 }]}>
          {m.name}
        </Text>
        {elevation ? (
          <Text style={[type.bodyStrong, styles.tabular, { color: c.ink }]}>{elevation}</Text>
        ) : null}
      </View>
      <View style={styles.factSubRow}>
        <Text numberOfLines={1} style={[type.label, { color: c.muted, flex: 1 }]}>
          {mountainPlaceLabel(m, entry.destination)}
        </Text>
        {!running && !warning ? (
          <StarPill
            estimate={entry.difficultyOf9}
            awards={awards}
            destinationId={m.destinationId}
          />
        ) : null}
      </View>
      {warning ? (
        <View style={[styles.warnPill, { backgroundColor: c.butter }]}>
          <TahakIcon name="alert" size={14} color={c.onButter} />
          <Text style={[type.labelStrong, { color: c.onButter, flexShrink: 1 }]}>
            {m.status === 'closed' ? s.badgeReportedClosed : s.badgeAccessUnclear}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
});

export const NameOnlyRow = memo(function NameOnlyRow({
  entry,
  onSelect,
}: {
  entry: MountainEntry;
  onSelect: (entry: MountainEntry) => void;
}) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const m = entry.mountain;
  const warning = m.status !== 'not_confirmed';
  const elevation =
    m.elevationM === null ? '' : fill(s.elevation, { elevation: m.elevationM.toLocaleString('en-US') });

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onSelect(entry)}
      style={({ pressed }) => [styles.nameRow, { borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={[type.bodyStrong, { color: c.ink }]}>
          {m.name}
        </Text>
        <Text numberOfLines={1} style={[type.label, { color: c.muted }]}>
          {mountainPlaceLabel(m, entry.destination)}
        </Text>
      </View>
      {warning ? (
        <View style={[styles.warnPill, { backgroundColor: c.butter, marginTop: 0 }]}>
          <TahakIcon name="alert" size={14} color={c.onButter} />
          <Text style={[type.labelStrong, { color: c.onButter }]}>
            {m.status === 'closed' ? s.badgeReportedClosed : s.badgeAccessUnclear}
          </Text>
        </View>
      ) : elevation ? (
        <Text style={[type.bodyStrong, styles.tabular, { color: c.ink }]}>{elevation}</Text>
      ) : null}
    </Pressable>
  );
});

export const GallerySectionHeading = memo(function GallerySectionHeading({
  title,
  count,
  subtitle,
}: {
  title: string;
  count?: number;
  subtitle?: string;
}) {
  const { colors: c } = useTheme();
  return (
    <View style={styles.sectionWrap}>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={[type.heading, { color: c.ink, flex: 1 }]}>
          {title}
        </Text>
        {count !== undefined ? (
          <Text style={[type.label, styles.tabular, { color: c.muted }]}>
            {count.toLocaleString('en-US')}
          </Text>
        ) : null}
      </View>
      {subtitle ? <Text style={[type.label, { color: c.muted }]}>{subtitle}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0 },
  fallbackArt: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: { paddingTop: 8, paddingHorizontal: 2, gap: 2 },
  cardTitle: {
    fontFamily: 'BarlowCondensed_600SemiBold',
    fontSize: 20,
    lineHeight: 23,
  },
  cardTitleCompact: {
    fontFamily: 'BarlowCondensed_600SemiBold',
    fontSize: 23,
    lineHeight: 26,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  tabular: { fontVariant: ['tabular-nums'] },
  spot: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  spotWide: { flexDirection: 'row', alignItems: 'stretch' },
  spotMediaWide: { flex: 1.55 },
  spotText: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 2 },
  spotTextWide: { flex: 1, justifyContent: 'center', padding: 22 },
  spotTitle: {
    fontFamily: 'BarlowCondensed_600SemiBold',
    fontSize: 28,
    lineHeight: 31,
  },
  spotTitleWide: {
    fontFamily: 'BarlowCondensed_600SemiBold',
    fontSize: 36,
    lineHeight: 40,
  },
  creditBadge: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    minWidth: 26,
    height: 26,
    paddingHorizontal: 7,
    borderRadius: 13,
    backgroundColor: 'rgba(18, 22, 16, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '62%',
  },
  creditBadgeText: {
    color: '#F5F6F2',
    fontSize: 12,
    fontWeight: '600',
  },
  factCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  factTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  factSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  warnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionWrap: { marginTop: 22, marginBottom: 10, gap: 2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
});
