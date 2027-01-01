import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../settings/preferences';
import { textStyles } from '../../theme/typography';
import { compassPoint } from '../hike/deviation/direction';
import { fill, formatDistance } from '../hike/format';
import { bearingDeg, distanceM } from '../hike/trail/geometry';
import { useMembers } from './alertsStore';
import { formatLastSeenAge, memberDot, memberStatus, priorityAlert, type Member } from './memberState';
import strings from './strings';
import type { AlertPosition } from './types';
import { memberLabel } from './useGroupAlerts';

/**
 * Single highest-priority Group Alert card on the active map (ADR 0004):
 * - Flares outrank Deviations; newest Deviation wins ties; additional alerts show as "+N more".
 * - Member Deviation: light card with thick red border, name + off-Trail distance + direction &
 *   distance from you + "Show on map" and "Guides".
 * - Member Flare: solid red card with direction, distance, age + "Show on map" and "Emergency Guides".
 * - Compact mode (when this hiker is ALSO in a Deviation): single row so your own Deviation keeps top priority.
 */
export function GroupAlertBanners({
  selfPosition,
  compact = false,
  onShowOnMap,
  onOpenGuides,
  onOpenGroup,
}: {
  selfPosition?: AlertPosition | null;
  compact?: boolean;
  onShowOnMap: (position: AlertPosition) => void;
  onOpenGuides?: () => void;
  onOpenGroup?: () => void;
}) {
  const members = useMembers();
  const picked = priorityAlert(Object.values(members));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!picked) return;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [picked]);

  if (!picked) return null;

  return (
    <PriorityAlertCard
      member={picked.primary}
      moreCount={picked.moreCount}
      selfPosition={selfPosition ?? null}
      compact={compact}
      now={now}
      onShowOnMap={onShowOnMap}
      onOpenGuides={onOpenGuides}
      onOpenGroup={onOpenGroup}
    />
  );
}

function PriorityAlertCard({
  member,
  moreCount,
  selfPosition,
  compact,
  now,
  onShowOnMap,
  onOpenGuides,
  onOpenGroup,
}: {
  member: Member;
  moreCount: number;
  selfPosition: AlertPosition | null;
  compact: boolean;
  now: number;
  onShowOnMap: (position: AlertPosition) => void;
  onOpenGuides?: () => void;
  onOpenGroup?: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const status = memberStatus(member);
  const flare = status === 'flare';
  const dot = memberDot(status);
  const name = memberLabel(member, s);
  const position = member.position;

  const title = flare ? fill(s.memberFlare, { name }) : fill(s.alertOffTitle, { name });
  const age = formatLastSeenAge(member.lastSeenAt, now, s);

  let subtitle = '';
  if (selfPosition && position) {
    const dist = formatDistance(distanceM(selfPosition, position));
    const dirKey = `dir_${compassPoint(bearingDeg(selfPosition, position))}` as const;
    const direction = s[dirKey];
    if (flare) {
      subtitle = fill(s.alertFlareWhere, { distance: dist, direction, age });
    } else if (member.offTrailM !== null) {
      subtitle = fill(s.alertWhere, { off: formatDistance(member.offTrailM), distance: dist, direction });
    } else {
      subtitle = fill(s.alertWhereNoOff, { distance: dist, direction });
    }
  } else if (flare) {
    subtitle = fill(s.alertFlareAge, { age });
  } else if (member.offTrailM !== null) {
    subtitle = fill(s.statusOffRow, { distance: formatDistance(member.offTrailM) });
  } else {
    subtitle = s.statusOffRowNoDistance;
  }

  const hint = flare ? s.memberFlareHint : s.memberOffTrailHint;
  const surfaceBg = flare ? colors.danger : colors.surface;
  const titleColor = flare ? colors.onDanger : colors.ink;
  const subColor = flare ? colors.onDanger : colors.muted;

  if (compact) {
    return (
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        accessibilityHint={hint}
        style={[
          styles.compactCard,
          { backgroundColor: surfaceBg, borderColor: colors.danger },
        ]}
      >
        <View
          style={[
            styles.badge,
            { backgroundColor: flare ? 'rgba(255,255,255,0.2)' : colors.danger },
          ]}
        >
          <MaterialCommunityIcons name={dot.icon ?? 'alert'} size={20} color={colors.onDanger} />
        </View>
        <View style={styles.grow}>
          <Text numberOfLines={1} style={[textStyles.bodyStrong, { color: titleColor }]}>
            {title}
          </Text>
          <Text numberOfLines={1} style={[textStyles.label, styles.numbers, { color: subColor }]}>
            {subtitle}
          </Text>
        </View>
        {position ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.showOnMap}
            onPress={() => onShowOnMap(position)}
            style={({ pressed }) => [
              styles.compactLocate,
              {
                backgroundColor: flare ? colors.onDanger : colors.danger,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="crosshairs-gps"
              size={20}
              color={flare ? colors.danger : colors.onDanger}
            />
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityHint={hint}
      style={[
        styles.card,
        { backgroundColor: surfaceBg, borderColor: colors.danger },
      ]}
    >
      <View style={styles.header}>
        <View
          style={[
            styles.badge,
            { backgroundColor: flare ? 'rgba(255,255,255,0.2)' : colors.danger },
          ]}
        >
          <MaterialCommunityIcons name={dot.icon ?? 'alert'} size={22} color={colors.onDanger} />
        </View>
        <View style={styles.grow}>
          <Text numberOfLines={1} style={[textStyles.bodyStrong, { color: titleColor }]}>
            {title}
          </Text>
          <Text numberOfLines={2} style={[textStyles.label, styles.numbers, { color: subColor }]}>
            {subtitle}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {position ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onShowOnMap(position)}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: flare ? colors.onDanger : colors.danger,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="crosshairs-gps"
              size={18}
              color={flare ? colors.danger : colors.onDanger}
            />
            <Text
              numberOfLines={1}
              style={[textStyles.labelStrong, { color: flare ? colors.danger : colors.onDanger }]}
            >
              {s.showOnMap}
            </Text>
          </Pressable>
        ) : null}

        {onOpenGuides ? (
          <Pressable
            accessibilityRole="button"
            onPress={onOpenGuides}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.outlineBtn,
              {
                borderColor: flare ? colors.onDanger : colors.dangerIcon,
                backgroundColor: flare ? 'transparent' : colors.surface,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="book-open-page-variant-outline"
              size={18}
              color={flare ? colors.onDanger : colors.dangerIcon}
            />
            <Text
              numberOfLines={1}
              style={[textStyles.labelStrong, { color: flare ? colors.onDanger : colors.dangerIcon }]}
            >
              {flare ? s.emGuides : s.guides}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {moreCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onOpenGroup}
          style={({ pressed }) => [
            styles.moreRow,
            {
              borderTopColor: flare ? 'rgba(255,255,255,0.28)' : colors.line,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Text style={[textStyles.labelStrong, { color: titleColor }]}>
            {fill(s.alertMore, { count: String(moreCount) })}
          </Text>
          <MaterialCommunityIcons name="chevron-right" size={18} color={titleColor} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 2.5,
    padding: 10,
    gap: 8,
    elevation: 5,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  compactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 2.5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    elevation: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
    gap: 1,
  },
  numbers: {
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  outlineBtn: {
    borderWidth: 1.5,
  },
  compactLocate: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
