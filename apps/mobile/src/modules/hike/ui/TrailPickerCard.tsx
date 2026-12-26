import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import type { Trail } from '../../destination-pack';
import { fill, formatKm } from '../format';
import type { DestinationChoice } from '../latestPack';
import strings from '../strings';
import { preHikeTrailNotice } from '../trail/trailNotice';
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
        <MaterialCommunityIcons name="terrain" size={22} color={colors.primary} />
        <Text style={[textStyles.bodyStrong, styles.grow, { color: colors.ink }]}>{current?.name}</Text>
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

export type HikeMode = 'solo' | 'group';

/**
 * Solo | Group (issues #24 and #23). Solo Hike is the default. Group shows the hiker's name in
 * the group, and the card's Start becomes "Start Group Hike" (leader, shows a QR code) and
 * "Scan to join". Olive only, never red.
 */
function HikeModeChoice({ mode, onChange }: { mode: HikeMode; onChange: (mode: HikeMode) => void }) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const option = (value: HikeMode, label: string, icon: 'account' | 'account-group') => {
    const selected = mode === value;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        onPress={() => onChange(value)}
        style={({ pressed }) => [
          styles.segment,
          selected
            ? { backgroundColor: colors.tint, borderColor: colors.primary, borderWidth: 1.5 }
            : { borderColor: 'transparent', borderWidth: 1.5 },
          { opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <MaterialCommunityIcons name={icon} size={16} color={selected ? colors.onTint : colors.muted} />
        <Text style={[textStyles.labelStrong, { color: selected ? colors.onTint : colors.muted }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={s.hikeModeLabel}
      style={[styles.segmented, { backgroundColor: colors.page, borderColor: colors.line }]}
    >
      {option('solo', s.soloHike, 'account')}
      {option('group', s.groupHike, 'account-group')}
    </View>
  );
}

/** Group mode: the name the others see on this phone's dot. */
function GroupNameField({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  return (
    <View style={styles.nameField}>
      <View style={styles.simRow}>
        <MaterialCommunityIcons name="qrcode" size={22} color={colors.primary} />
        <Text style={[textStyles.label, styles.grow, { color: colors.muted }]}>{s.groupModeHint}</Text>
      </View>
      <Text style={[textStyles.labelStrong, { color: colors.ink }]}>{s.memberNameLabel}</Text>
      <TextInput
        accessibilityLabel={s.memberNameLabel}
        accessibilityHint={name.trim() ? undefined : s.memberNameNeeded}
        value={name}
        onChangeText={onChange}
        placeholder={s.memberNamePlaceholder}
        placeholderTextColor={colors.muted}
        maxLength={MEMBER_NAME_MAX}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        style={[textStyles.body, styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.page }]}
      />
      {name.trim() ? null : <Text style={[textStyles.label, { color: colors.muted }]}>{s.memberNameNeeded}</Text>}
    </View>
  );
}

/** The longest name a Group Hike carries (alerts/groupMessage.ts MAX_NAME_LENGTH). */
const MEMBER_NAME_MAX = 40;

/**
 * Before a Hike, on the sheet at the bottom of the map. Peek: the Destination choice, the
 * chosen Trail (name and distance) and a large olive Start Hike button, so the Trail stays in
 * view (Mobbin ref: komoot's start screen). Dragged up: Solo | Group, the group name and, when
 * there are several, every Trail to choose from. A Hike needs a Trail. In Group mode the start
 * is "Start Group Hike" or "Scan to join", and needs a name. In Simulation mode (Settings) the
 * start says it is a simulated walk; otherwise nothing about simulation shows here.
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
  onStart: () => void;
  mode: HikeMode;
  onModeChange: (mode: HikeMode) => void;
  memberName: string;
  onMemberNameChange: (name: string) => void;
  onStartGroup: () => void;
  onJoinGroup: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const selected = trails.find((trail) => trail.id === selectedId) ?? null;
  const trailNotice = preHikeTrailNotice(destinationId, selectedId);

  const trailRow = (trail: Trail, radio: boolean) => {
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
        <Text style={[textStyles.bodyStrong, styles.grow, { color: colors.ink }]}>{trail.name}</Text>
        <Text style={[textStyles.bodyStrong, styles.numbers, { color: colors.ink }]}>
          {fill(s.trailDistance, { km: formatKm(trail.distanceM) })}
        </Text>
      </Pressable>
    );
  };

  const peek = (expanded: boolean) => (
    <>
      <View style={styles.topRow}>
        <View style={styles.grow}>
          <DestinationChooser
            destinationId={destinationId}
            destinations={destinations}
            onChoose={onChooseDestination}
            locked={destinationLocked}
          />
        </View>
        <HikeModeChoice mode={mode} onChange={onModeChange} />
      </View>
      {trails.length === 0 ? (
        <Text style={[textStyles.body, { color: colors.ink }]}>{s.noTrails}</Text>
      ) : !expanded && selected ? (
        trailRow(selected, false)
      ) : null}
    </>
  );

  const more = (
    <>
      {trails.length > 0 ? (
        <View accessibilityRole="radiogroup" style={styles.list}>
          {trails.map((trail) => trailRow(trail, trails.length > 1))}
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
      {mode === 'group' ? <GroupNameField name={memberName} onChange={onMemberNameChange} /> : null}
    </>
  );

  const footer =
    mode === 'group' ? (
      <View style={styles.groupButtons}>
        <PanelButton
          label={s.startGroupHike}
          icon="qrcode"
          large
          onPress={onStartGroup}
          accessibilityHint={s.startGroupHikeHint}
          disabled={selectedId === null || trails.length === 0 || !memberName.trim()}
        />
        <PanelButton
          label={s.joinGroupHike}
          icon="qrcode-scan"
          kind="tint"
          onPress={onJoinGroup}
          accessibilityHint={s.joinGroupHikeHint}
          disabled={selectedId === null || trails.length === 0 || !memberName.trim()}
        />
      </View>
    ) : (
      <PanelButton
        label={simulation ? s.startSimulatedWalk : s.startHike}
        icon={simulation ? 'walk' : 'hiking'}
        large
        onPress={onStart}
        disabled={selectedId === null || trails.length === 0}
      />
    );

  // Open expanded by default so every Trail is visible right away, with Start pinned at the bottom.
  return <MapSheet peek={peek} more={more} footer={footer} initiallyExpanded />;
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  list: {
    gap: 8,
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
  segmented: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: 9,
  },
  nameField: {
    gap: 6,
  },
  input: {
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  groupButtons: {
    gap: 8,
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 14,
  },
  simRow: {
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
