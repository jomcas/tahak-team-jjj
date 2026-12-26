import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill, formatDistance } from '../format';
import {
  captionLength,
  cleanCaption,
  MAX_CAPTION_CHARS,
  type CaptionPosition,
  type MemoryKind,
} from '../memories/memory';
import type { LatLon } from '../trail/geometry';
import strings from '../strings';
import { timeOfDay } from './MemoryCard';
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

/** Where and when a Memory is being taken, for its stamp and caption ideas. */
export type CaptureContext = {
  trailName: string;
  placeName?: string;
  distanceM: number;
  elevationM?: number;
  /** Where the hiker stood, for the pin. */
  spot: LatLon | null;
};

/** The caption counter shows from here on (Mobbin: VSCO's description counter). */
const COUNTER_FROM = 60;

/**
 * The step after the shutter: the photo (or the video, looping without sound) full screen,
 * with a Snapchat-style caption bar (flipping between the lower and upper third), tap-to-add
 * caption ideas (the place, elevation, distance, time and a few short phrases), the automatic
 * trail stamp in the opposite corner, and Retake / Save. A caption is optional: Save works
 * with nothing typed (Mobbin: How We Feel's "Caption this moment").
 */
export function MemoryReview({
  kind,
  uri,
  context,
  onRetake,
  onClose,
  onSave,
}: {
  kind: MemoryKind;
  uri: string;
  context: CaptureContext;
  onRetake: () => void;
  onClose: () => void;
  onSave: (caption: string | undefined, captionAt: CaptionPosition) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [caption, setCaption] = useState('');
  const [captionAt, setCaptionAt] = useState<CaptionPosition>('bottom');
  const [takenAt] = useState(() => Date.now());
  const [screenHeight, setScreenHeight] = useState(0);
  const [bottomHeight, setBottomHeight] = useState(140);
  const [barHeight, setBarHeight] = useState(46);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [barY] = useState(() => new Animated.Value(0));
  const positioned = useRef(false);
  const time = timeOfDay(takenAt);
  const length = captionLength(caption);
  const hasCaption = caption.trim().length > 0;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, (event) => setKeyboardHeight(event.endCoordinates.height));
    const onHide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  const targetY = useMemo(() => {
    if (screenHeight <= 0) return 0;
    const minTop = insets.top + 64;
    if (keyboardHeight > 0) {
      return Math.max(minTop, screenHeight - keyboardHeight - bottomHeight - barHeight);
    }
    if (captionAt === 'top') {
      return Math.max(minTop, screenHeight * CAPTION_TOP_FRACTION);
    }
    return Math.min(
      screenHeight * CAPTION_BOTTOM_FRACTION,
      Math.max(minTop, screenHeight - bottomHeight - barHeight - 8),
    );
  }, [screenHeight, insets.top, keyboardHeight, bottomHeight, barHeight, captionAt]);

  useEffect(() => {
    if (screenHeight <= 0) return;
    if (!positioned.current) {
      positioned.current = true;
      barY.setValue(targetY);
      return;
    }
    Animated.timing(barY, {
      toValue: targetY,
      duration: CAPTION_SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [barY, screenHeight, targetY]);

  const ideas = useMemo(() => {
    const list: string[] = [];
    if (context.placeName) list.push(fill(s.captionChipPlace, { place: context.placeName }));
    if (typeof context.elevationM === 'number') {
      list.push(fill(s.captionChipElevation, { m: Math.round(context.elevationM) }));
    }
    list.push(fill(s.captionChipDistance, { distance: formatDistance(context.distanceM) }));
    if (time) list.push(fill(s.captionChipTime, { time }));
    list.push(s.captionPhrase1, s.captionPhrase2, s.captionPhrase3);
    return list;
  }, [context.distanceM, context.elevationM, context.placeName, s, time]);

  const type = (text: string) => {
    // Typed text is kept to MAX_CAPTION_CHARS as people count them (an emoji is one).
    const chars = Array.from(text.replace(/\n/g, ' '));
    setCaption(chars.length > MAX_CAPTION_CHARS ? chars.slice(0, MAX_CAPTION_CHARS).join('') : chars.join(''));
  };
  const addIdea = (idea: string) => type(caption.trim() ? `${caption.trim()} ${idea}` : idea);

  return (
    <View style={styles.screen} onLayout={(event) => setScreenHeight(event.nativeEvent.layout.height)}>
      {kind === 'photo' ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <LoopingVideo uri={uri} />
      )}

      {/* Top-right controls: flip caption (when non-empty) next to close. */}
      <View style={[styles.topRight, { top: insets.top + 12 }]} pointerEvents="box-none">
        {hasCaption ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.captionFlip}
            onPress={() => setCaptionAt((current) => (current === 'bottom' ? 'top' : 'bottom'))}
            hitSlop={6}
            style={({ pressed }) => [styles.roundBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <MaterialCommunityIcons name="swap-vertical" size={22} color={OVERLAY_INK} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.memoryCloseCamera}
          onPress={onClose}
          hitSlop={6}
          style={({ pressed }) => [styles.roundBtn, { opacity: pressed ? 0.7 : 1 }]}
        >
          <MaterialCommunityIcons name="close" size={22} color={OVERLAY_INK} />
        </Pressable>
      </View>

      {/* Trail stamp sits in the corner opposite the caption bar so they never overlap. */}
      <MemoryStamp
        title={context.placeName ?? context.trailName}
        distanceM={context.distanceM}
        elevationM={context.elevationM}
        time={time}
        style={[
          styles.stamp,
          captionAt === 'bottom' || keyboardHeight > 0
            ? { top: insets.top + 14, right: 112 }
            : { bottom: bottomHeight + keyboardHeight + 12, right: 16 },
        ]}
      />

      <Animated.View
        onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}
        style={[
          styles.captionOverlay,
          screenHeight > 0
            ? { top: 0, transform: [{ translateY: barY }] }
            : { top: captionAt === 'top' ? '18%' : '72%' },
        ]}
      >
        <CaptionBar>
          <TextInput
            accessibilityLabel={s.captionLabel}
            value={caption}
            onChangeText={type}
            placeholder={s.captionPlaceholder}
            placeholderTextColor={CAPTION_PLACEHOLDER}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
            style={[textStyles.heading, styles.input]}
          />
          {length >= COUNTER_FROM ? (
            <Text
              style={[
                textStyles.label,
                styles.counter,
                length >= MAX_CAPTION_CHARS ? { color: colors.butter } : null,
              ]}
            >
              {fill(s.captionCount, { n: length, max: MAX_CAPTION_CHARS })}
            </Text>
          ) : null}
        </CaptionBar>
      </Animated.View>

      <View
        onLayout={(event) => setBottomHeight(event.nativeEvent.layout.height)}
        style={[
          styles.bottom,
          { bottom: keyboardHeight, paddingBottom: keyboardHeight > 0 ? 12 : insets.bottom + 14 },
        ]}
      >
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={s.captionIdeas}
          contentContainerStyle={styles.ideas}
        >
          {ideas.map((idea) => (
            <Pressable
              key={idea}
              accessibilityRole="button"
              onPress={() => addIdea(idea)}
              style={({ pressed }) => [styles.idea, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={[textStyles.labelStrong, styles.ideaText]}>{idea}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={onRetake}
            style={({ pressed }) => [styles.retake, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[textStyles.bodyStrong, styles.ideaText]}>{s.captionRetake}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onSave(cleanCaption(caption), captionAt)}
            style={({ pressed }) => [
              styles.save,
              { backgroundColor: colors.trail, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[textStyles.bodyStrong, styles.ideaText]}>{s.captionSave}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function LoopingVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (created) => {
    created.loop = true;
    created.muted = true;
    created.play();
  });
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      fullscreenOptions={{ enable: false }}
      allowsPictureInPicture={false}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  topRight: {
    position: 'absolute',
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 2,
  },
  roundBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: OVERLAY_SCRIM,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stamp: {
    position: 'absolute',
    left: 16,
  },
  captionOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1,
  },
  input: {
    color: OVERLAY_INK,
    textAlign: 'center',
    paddingVertical: 2,
  },
  counter: {
    color: OVERLAY_INK,
    textAlign: 'center',
    fontSize: 12,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingTop: 12,
    gap: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  ideas: {
    gap: 8,
    paddingHorizontal: 16,
  },
  idea: {
    borderRadius: 999,
    paddingHorizontal: 14,
    minHeight: 40,
    justifyContent: 'center',
    backgroundColor: OVERLAY_SCRIM,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  ideaText: {
    color: OVERLAY_INK,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
  },
  retake: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  save: {
    flex: 2,
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
