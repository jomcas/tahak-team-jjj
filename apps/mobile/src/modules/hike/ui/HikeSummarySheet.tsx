import { ReelExport } from './ReelExport';
import {TahakIcon} from '../../../theme/TahakIcon';
import {useLocalSnapshot} from '../../../settings/useLocalSnapshot';
import {starsStore} from '../../stars';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill, formatDistance } from '../format';
import { memoryStops, nextStop, type Memory, type MemoryPatch, type MemoryStop } from '../memories/memory';
import strings from '../strings';
import type { HikeEnding } from '../trail/ending';
import { MemoryCard } from './MemoryCard';
import {
  averagePaceSPerKm,
  formatClock,
  formatPace,
  formatSteps,
  getElapsedSeconds,
  getMovingSeconds,
  sampleTrackAtFraction,
  type HikeRecording,
  type TrackPoint,
} from '../trail/recording';

const SPEEDS = [1, 4, 10] as const;
const BASE_REPLAY_DURATION_S = 14;
const TICK_MS = 50;
const NO_MEMORIES: readonly Memory[] = [];

/**
 * Strava-inspired Hike Summary & Route Time-Lapse Replay sheet over the live offline map.
 * Used as a mid-hike time-lapse preview, as the post-Hike summary after Slide to end Hike, and
 * to replay a saved Hike. Drives the map's animated breadcrumb path and marker via `onFrame`.
 * The replay pauses at each Memory and shows it (MemoryCard) before walking on.
 */
export function HikeSummarySheet({
  hikeId,
  trailName,
  recording,
  endedAtMs,
  ending,
  preview = false,
  memories = NO_MEMORIES,
  topClearance,
  hold = false,
  onEditCaption,
  onFrame,
  onActiveMemory,
  onClose,
  onLayout,
}: {
  hikeId?: string;
  trailName: string;
  recording: HikeRecording;
  endedAtMs: number;
  /** How the Hike ended; absent on preview or Hikes saved before this field existed. */
  ending?: HikeEnding;
  /** True when previewing mid-hike; false after ending the Hike. */
  preview?: boolean;
  /** The Hike's photos and videos, shown along the replay. */
  memories?: readonly Memory[];
  /** Where the map is free below the header, for the Memory card. */
  topClearance: number;
  /** Keeps the replay from moving while something covers it (the Trail complete card). */
  hold?: boolean;
  /** Saves a Memory's new caption or position (from a Memory opened in the strip). */
  onEditCaption?: (id: string, patch: MemoryPatch) => void;
  onFrame: (frame: { path: [number, number][]; point: TrackPoint } | null) => void;
  /** The Memory on screen (to enlarge its pin), or null. */
  onActiveMemory?: (id: string | null) => void;
  onClose: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();

  const isLandscape = windowWidth > windowHeight;
  const maxCardWidth = 640;
  const centeredInset = windowWidth > maxCardWidth + 40 ? Math.round((windowWidth - maxCardWidth) / 2) : 0;
  const sideInset = Math.max(centeredInset, isLandscape ? Math.max(insets.left, insets.right) : 0);
  const targetRatio = isLandscape ? 0.58 : windowHeight < 700 ? 0.52 : 0.48;
  const maxAllowedHeight = Math.max(200, windowHeight - topClearance - 96);
  const sheetMaxHeight = Math.min(maxAllowedHeight, Math.round(windowHeight * targetRatio));
  const innerWidth = windowWidth - sideInset * 2 - 28;
  const twoColStats = innerWidth < 360 || fontScale >= 1.25;
  const statBoxStyle = twoColStats ? styles.statBoxTwo : styles.statBoxThree;

  const awards = useLocalSnapshot(starsStore);
  const earned = !preview && hikeId ? Object.values(awards).find((a) => a.hikeId === hikeId) : undefined;
  const canReplay = recording.track.length >= 2;
  const [playing, setPlaying] = useState(canReplay);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [fraction, setFraction] = useState(canReplay ? 0 : 1);
  const fractionRef = useRef(fraction);
  const speed = SPEEDS[speedIdx];

  const stops = useMemo(() => memoryStops(recording.track, memories), [recording.track, memories]);
  // The Memory a replay stopped at, or one opened from the strip (the replay waits for both).
  const [stopped, setStopped] = useState<MemoryStop | null>(null);
  const [opened, setOpened] = useState<Memory | null>(null);
  const [sheetHeight, setSheetHeight] = useState(0);
  const shown = useRef(new Set<string>());

  useEffect(() => {
    if (!canReplay || !playing || hold || stopped || opened) return;
    const step = (TICK_MS / 1000 / BASE_REPLAY_DURATION_S) * speed;
    const timer = setInterval(() => {
      const prev = fractionRef.current;
      let next = Math.min(1, prev + step);
      const stop = nextStop(stops, prev, next, shown.current);
      if (stop) {
        next = stop.fraction;
        shown.current.add(stop.memory.id);
        setStopped(stop);
      } else if (next >= 1) {
        setPlaying(false);
      }
      fractionRef.current = next;
      setFraction(next);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [canReplay, playing, hold, speed, stops, stopped, opened]);

  // The current copy from `memories`, so an edited caption shows straight away.
  const activeId = opened?.id ?? stopped?.memory.id ?? null;
  const activeMemory = activeId
    ? (memories.find((memory) => memory.id === activeId) ?? opened ?? stopped?.memory ?? null)
    : null;
  const activeMemoryId = activeMemory?.id ?? null;
  useEffect(() => {
    onActiveMemory?.(activeMemoryId);
  }, [activeMemoryId, onActiveMemory]);
  useEffect(() => () => onActiveMemory?.(null), [onActiveMemory]);

  const sampled = useMemo(
    () => (canReplay ? sampleTrackAtFraction(recording.track, fraction) : null),
    [canReplay, recording.track, fraction],
  );

  useEffect(() => {
    onFrame(sampled);
  }, [sampled, onFrame]);

  useEffect(() => () => onFrame(null), [onFrame]);

  const movingS = getMovingSeconds(recording, endedAtMs);
  const elapsedS = getElapsedSeconds(recording, endedAtMs);
  const paceS = averagePaceSPerKm(recording.distanceM, movingS);

  const liveClock = sampled ? formatClock(sampled.point.movingS) : formatClock(movingS);
  const liveDist = sampled ? formatDistance(sampled.point.distanceM) : formatDistance(recording.distanceM);
  const liveSteps = sampled ? formatSteps(sampled.point.steps) : formatSteps(recording.steps);
  const liveElev =
    sampled?.point.elevationM !== null && sampled?.point.elevationM !== undefined
      ? `${Math.round(sampled.point.elevationM)} m`
      : recording.maxElevationM !== null
        ? `${Math.round(recording.maxElevationM)} m`
        : '–';

  const togglePlay = () => {
    if (!canReplay) return;
    if (!playing && fraction >= 1) {
      fractionRef.current = 0;
      shown.current.clear();
      setFraction(0);
    }
    setStopped(null);
    setOpened(null);
    setPlaying((p) => !p);
  };

  const openMemory = (memory: Memory) => {
    setStopped(null);
    setOpened(memory);
  };

  const cycleSpeed = () => setSpeedIdx((idx) => (idx + 1) % SPEEDS.length);
  const progressPct = Math.round(fraction * 100);
  const elevGainText = fill(s.splitElevGain, { m: Math.round(recording.elevationGainM) });
  const maxElevText =
    recording.maxElevationM !== null ? `${Math.round(recording.maxElevationM)} m` : '–';

  const headerIcon = preview
    ? 'play-speed'
    : ending === 'summit_and_back'
      ? 'flag-checkered'
      : ending === 'summit_reached'
        ? 'flag-variant-outline'
        : 'hiking';
  const endingLabel =
    !preview && ending
      ? ending === 'summit_and_back'
        ? s.endingSummaryComplete
        : ending === 'summit_reached'
          ? s.endingSummarySummit
          : s.endingSummaryPartway
      : null;

  return (
    <>
      <View
        onLayout={(event) => {
          setSheetHeight(Math.round(event.nativeEvent.layout.height));
          onLayout?.(event);
        }}
        style={[
          styles.sheet,
          {
            left: sideInset,
            right: sideInset,
            maxHeight: sheetMaxHeight,
            backgroundColor: colors.surface,
            borderTopColor: colors.line,
            borderLeftWidth: sideInset > 0 ? StyleSheet.hairlineWidth : 0,
            borderRightWidth: sideInset > 0 ? StyleSheet.hairlineWidth : 0,
            borderLeftColor: colors.line,
            borderRightColor: colors.line,
            paddingBottom: Math.max(insets.bottom, 14),
          },
        ]}
      >
        <View style={[styles.header, { borderBottomColor: colors.line }]}>
          <View style={[styles.iconTile, { backgroundColor: colors.tint }]}>
            <MaterialCommunityIcons name={headerIcon} size={22} color={colors.onTint} />
          </View>
          <View style={styles.grow}>
            <Text accessibilityRole="header" numberOfLines={1} style={[textStyles.heading, { color: colors.ink }]}>
              {preview ? s.timelapseTitle : s.summaryTitle}
            </Text>
            <Text numberOfLines={1} style={[textStyles.label, { color: colors.muted }]}>
              {trailName}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [styles.doneBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={[textStyles.labelStrong, { color: colors.onPrimary }]}>{s.summaryDone}</Text>
          </Pressable>
        </View>

        <ScrollView nestedScrollEnabled contentContainerStyle={styles.content}>
          {endingLabel ? (
            <View style={[styles.endingRow, { backgroundColor: colors.page, borderColor: colors.line }]}>
              <MaterialCommunityIcons name={headerIcon} size={18} color={colors.muted} />
              <Text style={[textStyles.body, styles.grow, { color: colors.ink }]}>{endingLabel}</Text>
            </View>
          ) : null}
          {earned ? (
            <View style={[styles.endingRow, { backgroundColor: colors.tint, borderColor: colors.line }]}>
              <TahakIcon name="star" color={colors.trail} size={18} />
              <Text style={[textStyles.labelStrong, styles.grow, { color: colors.onTint }]}>
                {fill(s.earnedStars, { n: earned.value })}
              </Text>
            </View>
          ) : null}
          <View style={[styles.playerCard, { backgroundColor: colors.page, borderColor: colors.line }]}>
            <View style={styles.playerTop}>
              <Text style={[textStyles.labelStrong, styles.grow, { color: colors.muted }]}>{s.timelapseTitle}</Text>
              {canReplay ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={cycleSpeed}
                  style={({ pressed }) => [
                    styles.speedPill,
                    { backgroundColor: colors.tint, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Text style={[textStyles.labelStrong, styles.tabular, { color: colors.onTint }]}>
                    {fill(s.timelapseSpeed, { speed })}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {canReplay ? (
              <>
                <View style={styles.playerRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={playing ? s.timelapsePause : s.timelapsePlay}
                    onPress={togglePlay}
                    style={({ pressed }) => [
                      styles.playBtn,
                      { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <MaterialCommunityIcons name={playing ? 'pause' : 'play'} size={24} color={colors.onPrimary} />
                  </Pressable>
                  <View style={styles.scrubberBox}>
                    <View style={[styles.track, { backgroundColor: colors.peach, borderColor: colors.trailOutline }]}>
                      <View style={[styles.bar, { backgroundColor: colors.trail, width: `${progressPct}%` }]} />
                    </View>
                    <View style={styles.replayStats}>
                      <Text style={[textStyles.labelStrong, styles.tabular, { color: colors.ink }]}>{liveClock}</Text>
                      <Text style={[textStyles.labelStrong, styles.tabular, { color: colors.trail }]}>{liveDist}</Text>
                      <Text style={[textStyles.labelStrong, styles.tabular, { color: colors.ink }]}>{liveSteps}</Text>
                      <Text style={[textStyles.label, styles.tabular, { color: colors.muted }]}>{liveElev}</Text>
                    </View>
                  </View>
                </View>
              </>
            ) : (
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.timelapseEmpty}</Text>
            )}
          </View>

          <MemoryStrip memories={memories} activeId={activeMemoryId} onOpen={openMemory} />
          {!preview && <ReelExport memories={memories} pause={() => setPlaying(false)} />}

          <View style={styles.summaryGrid}>
            <View style={[styles.statBox, statBoxStyle, { backgroundColor: colors.page }]}>
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.statDistance}</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.statVal, { color: colors.ink }]}
              >
                {formatDistance(recording.distanceM)}
              </Text>
            </View>
            <View style={[styles.statBox, statBoxStyle, { backgroundColor: colors.page }]}>
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.statSteps}</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.statVal, { color: colors.trail }]}
              >
                {formatSteps(recording.steps)}
              </Text>
            </View>
            <View style={[styles.statBox, statBoxStyle, { backgroundColor: colors.page }]}>
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.statElevGain}</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.statVal, { color: colors.ink }]}
              >
                {elevGainText}
              </Text>
            </View>
            <View style={[styles.statBox, statBoxStyle, { backgroundColor: colors.page }]}>
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.statMovingTime}</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.statVal, { color: colors.ink }]}
              >
                {formatClock(movingS)}
              </Text>
            </View>
            <View style={[styles.statBox, statBoxStyle, { backgroundColor: colors.page }]}>
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.statMaxElev}</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.statVal, { color: colors.ink }]}
              >
                {maxElevText}
              </Text>
            </View>
            <View style={[styles.statBox, statBoxStyle, { backgroundColor: colors.page }]}>
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.statAvgPace}</Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.statVal, { color: colors.ink }]}
              >
                {formatPace(paceS)}
              </Text>
            </View>
          </View>

          {!preview ? (
            <View style={styles.totalRow}>
              <Text style={[textStyles.label, { color: colors.muted }]}>{s.statTotalTime}</Text>
              <Text style={[textStyles.labelStrong, styles.tabular, { color: colors.ink }]}>
                {formatClock(elapsedS)}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </View>
      {/* After the sheet, so the card (and its Skip and Close) draws on top of it. */}
      {activeMemory ? (
        <MemoryCard
          key={activeMemory.id}
          memory={activeMemory}
          replay={!opened && stopped !== null}
          topClearance={topClearance}
          bottomClearance={sheetHeight}
          onDone={() => setStopped(null)}
          onEditCaption={opened && onEditCaption ? (patch) => onEditCaption(opened.id, patch) : undefined}
          onClose={() => {
            // Closing a Memory the replay stopped at also pauses the replay.
            if (!opened) setPlaying(false);
            setStopped(null);
            setOpened(null);
          }}
        />
      ) : null}
    </>
  );
}

const isPhoto = (memory: Memory) => memory.kind === 'photo';

/** The Hike's Memories as a row of thumbnails (Mobbin: komoot, Withings), in walking order. */
function MemoryStrip({
  memories,
  activeId,
  onOpen,
}: {
  memories: readonly Memory[];
  activeId: string | null;
  onOpen: (memory: Memory) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const ordered = useMemo(() => [...memories].sort((a, b) => a.distanceM - b.distanceM), [memories]);
  const count = memories.length === 1 ? s.memoriesCountOne : fill(s.memoriesCount, { n: memories.length });
  return (
    <View style={styles.strip}>
      <View style={styles.stripHead}>
        <Text accessibilityRole="header" style={[textStyles.labelStrong, { color: colors.ink }]}>
          {s.memoriesHeading}
        </Text>
        {memories.length > 0 ? (
          <Text style={[textStyles.label, { color: colors.muted }]}>{count}</Text>
        ) : null}
      </View>
      {memories.length === 0 ? (
        <Text style={[textStyles.label, { color: colors.muted }]}>{s.memoriesEmpty}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripRow}>
          {ordered.map((memory) => (
            <Pressable
              key={memory.id}
              accessibilityRole="button"
              accessibilityState={{ selected: memory.id === activeId }}
              accessibilityLabel={fill(isPhoto(memory) ? s.memoryPhotoPin : s.memoryVideoPin, {
                distance: formatDistance(memory.distanceM),
              })}
              onPress={() => onOpen(memory)}
              style={({ pressed }) => [
                styles.thumb,
                {
                  backgroundColor: colors.primary,
                  borderColor: memory.id === activeId ? colors.trail : colors.line,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              {memory.thumbnailUri ? (
                <Image source={{ uri: memory.thumbnailUri }} style={StyleSheet.absoluteFill} />
              ) : null}
              {memory.kind === 'video' ? (
                <View style={[styles.thumbBadge, { backgroundColor: colors.primary }]}>
                  <MaterialCommunityIcons name="play" size={12} color={colors.onPrimary} />
                </View>
              ) : null}
              {memory.caption ? (
                <View
                  accessible
                  accessibilityLabel={s.memoryHasCaption}
                  style={[styles.captionDot, { backgroundColor: colors.surface }]}
                >
                  <MaterialCommunityIcons name="format-text" size={12} color={colors.ink} />
                </View>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    elevation: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  grow: {
    flex: 1,
    minWidth: 0,
  },
  doneBtn: {
    borderRadius: 12,
    paddingHorizontal: 16,
    minHeight: 44,
    minWidth: 64,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 14,
    paddingBottom: 18,
    gap: 12,
  },
  endingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  playerCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  playerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  speedPill: {
    borderRadius: 999,
    minHeight: 36,
    minWidth: 48,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrubberBox: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  track: {
    height: 10,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 5,
  },
  replayStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 10,
    rowGap: 2,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statBox: {
    minWidth: 0,
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  statBoxThree: {
    flexBasis: '30%',
    flexGrow: 1,
  },
  statBoxTwo: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  statVal: {
    ...textStyles.number,
    fontSize: 22,
    lineHeight: 25,
  },
  strip: {
    gap: 8,
  },
  stripHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 6,
  },
  stripRow: {
    gap: 8,
  },
  thumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionDot: {
    position: 'absolute',
    left: 4,
    top: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
});
