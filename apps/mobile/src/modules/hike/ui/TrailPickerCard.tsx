import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import offlineStrings from '../../../i18n/offline.strings';
import { useStrings, useTheme } from '../../../settings/preferences';
import { useConnectivity } from '../../../shell/connectivity';
import { textStyles } from '../../../theme/typography';
import type { Trail } from '../../destination-pack';
import { fill, formatKm } from '../format';
import type { DestinationChoice } from '../latestPack';
import strings from '../strings';
import { preHikeTrailNotice } from '../trail/trailNotice';
import { GroupEntry } from './GroupEntry';
import { HikeModeCards } from './HikeModeCards';
import { trailSelectorLayout, type PreHikeMode } from './hikeModeHelpers';
import { MapSheet } from './MapSheet';
import { PanelButton } from './parts';

/** A small sheet from the bottom of the screen, over a scrim that closes it. */
function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.close}
        style={[styles.grow, { backgroundColor: colors.scrim }]}
        onPress={onClose}
      />
      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: 16 + insets.bottom }]}>
        <Text accessibilityRole="header" style={[textStyles.title, { color: colors.ink }]}>
          {title}
        </Text>
        {children}
        <PanelButton label={s.close} onPress={onClose} />
      </View>
    </Modal>
  );
}

/**
 * Which downloaded Destination the Hike tab shows ("Mt. Batulao ▾"), with a sheet listing
 * every downloaded one (issue #52). Locked during a Hike.
 */
function DestinationChooser({
  destinationId,
  destinations,
  onChoose,
  locked,
}: {
  destinationId: string;
  destinations: readonly DestinationChoice[];
  onChoose: (destinationId: string) => void;
  locked: boolean;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = destinations.find((choice) => choice.id === destinationId);
  const canSwitch = !locked && destinations.length > 1;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={fill(s.destinationCurrent, { name: current?.name ?? '' })}
        accessibilityHint={locked ? s.destinationLockedHint : s.destinationHint}
        accessibilityState={{ disabled: !canSwitch }}
        disabled={!canSwitch}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.chooser,
          { borderColor: colors.line, backgroundColor: colors.surface, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <MaterialCommunityIcons name="terrain" size={24} color={colors.primary} />
        <Text style={[textStyles.heading, styles.grow, { color: colors.ink }]} numberOfLines={1}>
          {current?.name}
        </Text>
        {canSwitch ? <MaterialCommunityIcons name="chevron-down" size={24} color={colors.ink} /> : null}
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={s.chooseDestination}>
        <View accessibilityRole="radiogroup" style={styles.list}>
          {destinations.map((choice) => {
            const selected = choice.id === destinationId;
            return (
              <Pressable
                key={choice.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  setOpen(false);
                  if (!selected) onChoose(choice.id);
                }}
                style={({ pressed }) => [
                  styles.trail,
                  {
                    backgroundColor: selected ? colors.tint : colors.surface,
                    borderColor: selected ? colors.primary : colors.line,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                  size={22}
                  color={selected ? colors.onTint : colors.muted}
                />
                <Text style={[textStyles.bodyStrong, styles.grow, { color: colors.ink }]}>{choice.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}

export type HikeMode = PreHikeMode;

/**
 * Before a Hike, on the sheet at the bottom of the map.
 * Top-to-bottom order matches the decision order:
 *   1. Destination
 *   2. Trail (side-by-side cards for 2-3 Trails, list for 4+)
 *   3. Who's hiking? (Solo Hike | Group Hike equal cards)
 *   4. Only the action/fields that mode needs (Start Hike for Solo, GroupEntry for Group).
 * Keeps Solo compact so the whole Trail stays framed above it.
 */
export function TrailPickerCard({
  destinationId,
  destinations,
  onChooseDestination,
  destinationLocked,
  trails,
  selectedId,
  onSelect,
  simulation,
  findingPosition,
  groupAvailable = true,
  onStart,
  mode,
  onModeChange,
  memberName,
  onMemberNameChange,
  onStartGroup,
  onJoinGroup,
}: {
  destinationId: string;
  destinations: readonly DestinationChoice[];
  onChooseDestination: (destinationId: string) => void;
  destinationLocked: boolean;
  trails: readonly Trail[];
  selectedId: string | null;
  onSelect: (trailId: string) => void;
  /** Simulation mode is on: Start begins a simulated walk. */
  simulation: boolean;
  /** Location is allowed but no position has arrived yet. */
  findingPosition: boolean;
  /** Whether Nearby Connections is available on this phone/build. */
  groupAvailable?: boolean;
  onStart: () => void;
  mode: HikeMode;
  onModeChange: (mode: HikeMode) => void;
  memberName: string;
  onMemberNameChange: (name: string) => void;
  onStartGroup: () => void;
  onJoinGroup: () => void;
}) {
  const s = useStrings(strings);
  const off = useStrings(offlineStrings);
  const { colors } = useTheme();
  const { offline, airplane } = useConnectivity();
  const trailNotice = preHikeTrailNotice(destinationId, selectedId);
  const layout = trailSelectorLayout(trails.length);
  const noTrailReady = selectedId === null || trails.length === 0;

  const renderTrailRow = (trail: Trail, radio: boolean) => {
    const isSelected = trail.id === selectedId;
    return (
      <Pressable
        key={trail.id}
        accessibilityRole={radio ? 'radio' : undefined}
        accessibilityState={radio ? { checked: isSelected } : undefined}
        disabled={!radio}
        onPress={() => onSelect(trail.id)}
        style={({ pressed }) => [
          styles.trail,
          {
            backgroundColor: isSelected ? colors.tint : colors.surface,
            borderColor: isSelected ? colors.primary : colors.line,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        {radio ? (
          <MaterialCommunityIcons
            name={isSelected ? 'radiobox-marked' : 'radiobox-blank'}
            size={22}
            color={isSelected ? colors.onTint : colors.muted}
          />
        ) : null}
        <View style={[styles.tile, { backgroundColor: colors.peach }]}>
          <MaterialCommunityIcons name="map-marker-path" size={18} color={colors.onPeach} />
        </View>
        <Text numberOfLines={1} style={[textStyles.bodyStrong, styles.grow, { color: colors.ink }]}>
          {trail.name}
        </Text>
        <Text style={[textStyles.bodyStrong, styles.numbers, { color: colors.ink }]}>
          {fill(s.trailDistance, { km: formatKm(trail.distanceM) })}
        </Text>
      </Pressable>
    );
  };

  const renderTrails = () => {
    if (layout === 'none') {
      return <Text style={[textStyles.body, { color: colors.ink }]}>{s.noTrails}</Text>;
    }
    if (layout === 'single') {
      return renderTrailRow(trails[0], false);
    }
    if (layout === 'segmented') {
      return (
        <View accessibilityRole="radiogroup" accessibilityLabel={s.pickTrail} style={styles.trailSeg}>
          {trails.map((trail) => {
            const isSelected = trail.id === selectedId;
            return (
              <Pressable
                key={trail.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                onPress={() => onSelect(trail.id)}
                style={({ pressed }) => [
                  styles.trailChip,
                  {
                    backgroundColor: isSelected ? colors.tint : colors.page,
                    borderColor: isSelected ? colors.primary : colors.line,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[textStyles.bodyStrong, { color: isSelected ? colors.onTint : colors.ink }]}
                >
                  {trail.name}
                </Text>
                <Text
                  style={[
                    textStyles.label,
                    styles.numbers,
                    { color: isSelected ? colors.onTint : colors.muted },
                  ]}
                >
                  {fill(s.trailDistance, { km: formatKm(trail.distanceM) })}
                </Text>
              </Pressable>
            );
          })}
        </View>
      );
    }
    return (
      <View accessibilityRole="radiogroup" accessibilityLabel={s.pickTrail} style={styles.list}>
        {trails.map((trail) => renderTrailRow(trail, true))}
      </View>
    );
  };

  const peek = (
    <View style={styles.peek}>
      <DestinationChooser
        destinationId={destinationId}
        destinations={destinations}
        onChoose={onChooseDestination}
        locked={destinationLocked}
      />
      {renderTrails()}
      <HikeModeCards
        mode={mode}
        groupAvailable={groupAvailable}
        onChange={onModeChange}
      />
    </View>
  );

  const hasMoreContent =
    trailNotice === 'ulap_summit_only' ||
    (offline && findingPosition && !simulation && !destinationLocked) ||
    mode === 'group';

  const more = hasMoreContent ? (
    <>
      {offline && findingPosition && !simulation && !destinationLocked ? (
        <View style={styles.gpsRow}>
          <MaterialCommunityIcons name="crosshairs-gps" size={18} color={colors.muted} />
          <Text style={[textStyles.label, styles.grow, { color: colors.muted }]}>{off.coldGps}</Text>
        </View>
      ) : null}
      {trailNotice === 'ulap_summit_only' ? (
        <View style={[styles.noticeCard, { backgroundColor: colors.butter }]}>
          <MaterialCommunityIcons name="alert-outline" size={20} color={colors.onButter} style={styles.noticeIcon} />
          <View style={styles.grow}>
            <Text style={[textStyles.labelStrong, { color: colors.onButter }]}>{s.ulapNoticeTitle}</Text>
            <Text style={[textStyles.label, { color: colors.onButter }]}>{s.ulapNoticeBody}</Text>
          </View>
        </View>
      ) : null}
      {mode === 'group' ? (
        <GroupEntry
          memberName={memberName}
          onMemberNameChange={onMemberNameChange}
          airplane={airplane}
          destinationLocked={destinationLocked}
          disabled={noTrailReady}
          onLeadGroup={onStartGroup}
          onJoinGroup={onJoinGroup}
        />
      ) : null}
    </>
  ) : undefined;

  const footer =
    mode === 'solo' ? (
      <PanelButton
        label={simulation ? s.startSimulatedWalk : s.startHike}
        icon={simulation ? 'walk' : 'hiking'}
        large
        onPress={onStart}
        disabled={noTrailReady}
      />
    ) : undefined;

  return <MapSheet peek={peek} more={more} footer={footer} initiallyExpanded />;
}

const styles = StyleSheet.create({
  peek: {
    gap: 10,
  },
  list: {
    gap: 8,
  },
  trailSeg: {
    flexDirection: 'row',
    gap: 8,
  },
  trailChip: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    gap: 2,
  },
  trail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  tile: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
  },
  numbers: {
    fontVariant: ['tabular-nums'],
  },
  chooser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 14,
  },
  gpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 12,
  },
  noticeIcon: {
    marginTop: 1,
  },
});
