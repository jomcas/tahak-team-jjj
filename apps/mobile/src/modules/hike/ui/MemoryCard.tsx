import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill, formatDistance } from '../format';
import {
  cleanCaption,
  MAX_CAPTION_CHARS,
  photoHoldMs,
  type CaptionPosition,
  type Memory,
  type MemoryPatch,
} from '../memories/memory';
import strings from '../strings';
import {
  CAPTION_BOTTOM_FRACTION,
  CAPTION_PLACEHOLDER,
  CAPTION_SLIDE_MS,
  CAPTION_TOP_FRACTION,
  CaptionBar,
  MemoryStamp,
  OVERLAY_INK,
  OVERLAY_SCRIM,
} from './MemoryOverlay';

/** "9:41 AM", in the phone's own clock style. */
export function timeOfDay(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * One Memory over the map, with its caption as a Snapchat-style bar and the automatic trail
 * stamp over the media. In a replay it grows out of its pin, holds a photo (longer when it has
 * a caption to read) or plays a video to its end, then calls onDone so the replay walks on
 * (Mobbin: AllTrails recap, Polarsteps). Opened from a pin or the strip, it stays until closed,
 * and its caption can be added or changed there.
 */
export function MemoryCard({
  memory,
  replay = false,
  topClearance,
  bottomClearance = 0,
  onDone,
  onClose,
  onEditCaption,
}: {
  memory: Memory;
  /** True while a replay is waiting on this Memory. */
  replay?: boolean;
  topClearance: number;
  /** Height of a bottom sheet below the card, so the card fits cleanly above it. */
  bottomClearance?: number;
  onDone?: () => void;
  onClose: () => void;
  /** Saves a new caption and/or position (undefined caption removes it). Without it, editing is disabled. */
  onEditCaption?: (patch: MemoryPatch) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const maxMediaHeight =
    bottomClearance > 0 ? Math.max(150, windowHeight - topClearance - bottomClearance - 88) : undefined;
  const [enter] = useState(() => new Animated.Value(0));
  const [hold] = useState(() => new Animated.Value(0));
  const holdProgressRef = useRef(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [editingAt, setEditingAt] = useState<CaptionPosition>(memory.captionAt ?? 'bottom');
  const [peeking, setPeeking] = useState(false);
  const [mediaHeight, setMediaHeight] = useState(0);
  const [barHeight, setBarHeight] = useState(46);
  const [barY] = useState(() => new Animated.Value(0));
  const barPositioned = useRef(false);
  const holdMs = photoHoldMs(memory.caption);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  const effectiveAt: CaptionPosition = editing !== null ? editingAt : (memory.captionAt ?? 'bottom');

  useEffect(() => {
    if (mediaHeight <= 0) return;
    const targetY =
      effectiveAt === 'top'
        ? mediaHeight * CAPTION_TOP_FRACTION
        : Math.min(mediaHeight * CAPTION_BOTTOM_FRACTION, Math.max(0, mediaHeight - barHeight));
    if (!barPositioned.current) {
      barPositioned.current = true;
      barY.setValue(targetY);
      return;
    }
    Animated.timing(barY, {
      toValue: targetY,
      duration: CAPTION_SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [barY, mediaHeight, barHeight, effectiveAt]);

  useEffect(() => {
    enter.setValue(0);
    Animated.spring(enter, { toValue: 1, useNativeDriver: true, friction: 7, tension: 70 }).start();
  }, [enter, memory.id]);

  // Reset photo hold progress when a new Memory starts in replay.
  useEffect(() => {
    holdProgressRef.current = 0;
    hold.setValue(0);
  }, [hold, memory.id, replay]);

  // A photo in a replay holds for a moment, with a bar showing how long is left.
  // Pressing and holding pauses the timer; releasing resumes from where it paused.
  useEffect(() => {
    if (!replay || memory.kind !== 'photo') return;
    if (peeking) {
      hold.stopAnimation((value) => {
        holdProgressRef.current = value;
      });
      return;
    }
    const remaining = Math.max(0, Math.round((1 - holdProgressRef.current) * holdMs));
    if (remaining === 0) {
      doneRef.current?.();
      return;
    }
    const animation = Animated.timing(hold, {
      toValue: 1,
      duration: remaining,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      if (finished) doneRef.current?.();
    });
    return () => {
      hold.stopAnimation((value) => {
        holdProgressRef.current = value;
      });
    };
  }, [hold, holdMs, memory.id, memory.kind, replay, peeking]);

  const startPeek = () => {
    if (editing === null) setPeeking(true);
  };
  const stopPeek = () => setPeeking(false);
  const saveEdit = () => {
    if (editing === null) return;
    onEditCaption?.({ caption: cleanCaption(editing), captionAt: editingAt });
    setEditing(null);
  };

  const where = fill(s.memoryWhere, { distance: formatDistance(memory.distanceM), time: timeOfDay(memory.capturedAtMs) });

  return (
    <Animated.View
      style={[
        styles.card,
        {
          top: topClearance + 8,
          backgroundColor: colors.surface,
          borderColor: colors.line,
          opacity: enter,
          transform: [
            { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
            { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
          ],
        },
      ]}
    >
      <View
        accessible={memory.kind === 'photo'}
        accessibilityLabel={memory.caption}
        onLayout={(event) => setMediaHeight(event.nativeEvent.layout.height)}
        style={[
          styles.media,
          { backgroundColor: colors.primary },
          maxMediaHeight !== undefined ? { maxHeight: maxMediaHeight } : null,
        ]}
      >
        {memory.kind === 'photo' ? (
          <Pressable
            delayLongPress={180}
            onLongPress={startPeek}
            onPressOut={stopPeek}
            style={StyleSheet.absoluteFill}
          >
            <Image source={{ uri: memory.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          </Pressable>
        ) : (
          <MemoryVideo
            uri={memory.uri}
            interactive={!replay && editing === null}
            onPeekStart={startPeek}
            onPeekEnd={stopPeek}
            onEnd={() => doneRef.current?.()}
          />
        )}
        {editing !== null && editing.trim().length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.captionFlip}
            onPress={() => setEditingAt((current) => (current === 'bottom' ? 'top' : 'bottom'))}
            hitSlop={6}
            style={({ pressed }) => [styles.flipBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <MaterialCommunityIcons name="swap-vertical" size={22} color={OVERLAY_INK} />
          </Pressable>
        ) : null}
        {editing !== null || memory.caption ? (
          <Animated.View
            pointerEvents={editing === null ? 'none' : 'box-none'}
            onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}
            style={[
              styles.captionBar,
              mediaHeight > 0
                ? { top: 0, transform: [{ translateY: barY }] }
                : { top: effectiveAt === 'top' ? '18%' : '72%' },
              peeking ? styles.hidden : null,
            ]}
          >
            {editing !== null ? (
              <CaptionBar>
                <TextInput
                  autoFocus
                  accessibilityLabel={s.captionLabel}
                  value={editing}
                  onChangeText={(text) => setEditing(Array.from(text.replace(/\n/g, ' ')).slice(0, MAX_CAPTION_CHARS).join(''))}
                  placeholder={s.captionPlaceholder}
                  placeholderTextColor={CAPTION_PLACEHOLDER}
                  returnKeyType="done"
                  submitBehavior="blurAndSubmit"
                  onSubmitEditing={saveEdit}
                  style={[textStyles.heading, styles.captionInput]}
                />
              </CaptionBar>
            ) : (
              <CaptionBar caption={memory.caption} />
            )}
          </Animated.View>
        ) : null}
        <MemoryStamp
          title={memory.placeName ?? memory.trailName}
          distanceM={memory.distanceM}
          elevationM={memory.elevationM}
          time={timeOfDay(memory.capturedAtMs)}
          style={[
            styles.stamp,
            effectiveAt === 'bottom'
              ? { top: 10, right: editing !== null ? 60 : 12 }
              : { bottom: 10, right: 12 },
            peeking ? styles.hidden : null,
          ]}
        />
      </View>
      {replay && memory.kind === 'photo' ? (
        <View style={[styles.holdTrack, { backgroundColor: colors.line }]}>
          <Animated.View
            style={[
              styles.holdBar,
              {
                backgroundColor: colors.trail,
                width: hold.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
              },
            ]}
          />
        </View>
      ) : null}
      <View style={styles.caption}>
        <MaterialCommunityIcons
          name={memory.kind === 'photo' ? 'image-outline' : 'video-outline'}
          size={20}
          color={colors.muted}
        />
        <Text numberOfLines={1} style={[textStyles.label, styles.grow, { color: colors.ink }]}>
          {where}
        </Text>
        {editing !== null ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => setEditing(null)}
              style={({ pressed }) => [styles.skip, { backgroundColor: colors.page, opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={[textStyles.labelStrong, { color: colors.ink }]}>{s.captionCancel}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={saveEdit}
              style={({ pressed }) => [styles.skip, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={[textStyles.labelStrong, { color: colors.onPrimary }]}>{s.captionDone}</Text>
            </Pressable>
          </>
        ) : null}
        {!replay && editing === null && onEditCaption ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.captionEdit}
            onPress={() => {
              setEditingAt(memory.captionAt ?? 'bottom');
              setEditing(memory.caption ?? '');
            }}
            hitSlop={8}
            style={({ pressed }) => [styles.close, { backgroundColor: colors.page, opacity: pressed ? 0.7 : 1 }]}
          >
            <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.ink} />
          </Pressable>
        ) : null}
        {replay ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => doneRef.current?.()}
            style={({ pressed }) => [styles.skip, { backgroundColor: colors.tint, opacity: pressed ? 0.8 : 1 }]}
          >
            <Text style={[textStyles.labelStrong, { color: colors.onTint }]}>{s.memorySkip}</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.memoryClose}
          onPress={onClose}
          hitSlop={8}
          style={({ pressed }) => [styles.close, { backgroundColor: colors.page, opacity: pressed ? 0.7 : 1 }]}
        >
          <MaterialCommunityIcons name="close" size={20} color={colors.ink} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

/**
 * A Memory's video without the player's own controls (they covered the caption and stamp).
 * It plays once; outside a replay, a tap pauses it or plays it again from the start.
 */
function MemoryVideo({
  uri,
  interactive,
  onPeekStart,
  onPeekEnd,
  onEnd,
}: {
  uri: string;
  interactive: boolean;
  onPeekStart: () => void;
  onPeekEnd: () => void;
  onEnd: () => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const [ended, setEnded] = useState(false);
  const player = useVideoPlayer(uri, (created) => {
    created.loop = false;
    created.play();
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  useEventListener(player, 'playToEnd', () => {
    setEnded(true);
    onEnd();
  });
  const toggle = () => {
    if (player.playing) {
      player.pause();
      return;
    }
    if (ended) {
      setEnded(false);
      player.replay();
      return;
    }
    player.play();
  };
  return (
    <Pressable
      accessibilityRole={interactive ? 'button' : 'none'}
      accessibilityLabel={interactive ? s.memoryPlayVideo : undefined}
      delayLongPress={180}
      onPress={interactive ? toggle : undefined}
      onLongPress={onPeekStart}
      onPressOut={onPeekEnd}
      style={StyleSheet.absoluteFill}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          fullscreenOptions={{ enable: false }}
          allowsPictureInPicture={false}
        />
      </View>
      {interactive && !isPlaying ? (
        <View style={styles.playOverlay} pointerEvents="none">
          <View style={[styles.playButton, { backgroundColor: colors.primary }]}>
            <MaterialCommunityIcons name={ended ? 'replay' : 'play'} size={30} color={colors.onPrimary} />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  media: {
    width: '100%',
    aspectRatio: 4 / 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  flipBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: OVERLAY_SCRIM,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  hidden: {
    opacity: 0,
  },
  captionInput: {
    color: OVERLAY_INK,
    textAlign: 'center',
    paddingVertical: 2,
  },
  stamp: {
    position: 'absolute',
    left: 12,
  },
  holdTrack: {
    height: 3,
  },
  holdBar: {
    height: '100%',
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  grow: {
    flex: 1,
  },
  skip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
