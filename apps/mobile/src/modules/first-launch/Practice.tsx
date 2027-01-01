import { useEffect, useState, useImperativeHandle, type Ref } from 'react';
import {
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { usePreferences, useStrings, useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as type } from '../../theme/typography';
import { GuideList } from '../guides/GuideList';
import { GuideScreen } from '../guides/GuideScreen';
import { library } from '../guides/store';
import { HOLD_TO_FIRE_MS } from '../flare/gesture';
import { fill } from '../hike/format';
import { captionLength, MAX_CAPTION_CHARS } from '../hike/memories/memory';
import hikeStrings from '../hike/strings';
import strings from './strings';
import { Action, Copy, Enter, Steps, useMotion } from './TourUI';
import { Topography } from '../explore/TrailArt';

const lostId = 'lost-on-the-trail';
const photo = require('../assistant/assets/bench-photo.jpg');
const ridge = require('../../../assets/tour-ridge.png');
const wordmark = require('../../../assets/tahak-wordmark-day.png');
// Keep the day tint behind the dark-olive wordmark so the end card stays readable in Night mode too.
const END_CARD_BG = '#DCE4C8';
const CONTENT_MAX_WIDTH = 560;
const TOPO_RATIO = 340 / 124;

type Scene = 'ask' | 'guides' | 'sos' | 'camera' | 'review' | 'pinned' | 'reel' | 'export';
type Clip = { video: boolean; image: number; caption: string };
const examples: Clip[] = [
  { video: false, image: photo, caption: '' },
  { video: true, image: ridge, caption: '' },
];

function clamp(min: number, value: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function Sample({
  clip,
  playing = true,
  fillFrame = false,
  height = 240,
  recording = false,
  recordingLabel,
}: {
  clip: Clip;
  playing?: boolean;
  fillFrame?: boolean;
  height?: number;
  recording?: boolean;
  recordingLabel?: string;
}) {
  const { colors: c } = useTheme();
  const [progress] = useState(() => new Animated.Value(0));
  const enabled = useMotion();
  useEffect(() => {
    if (!clip.video || !playing || !enabled) return;
    const a = Animated.timing(progress, { toValue: 1, duration: 3000, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [enabled, playing, progress, clip.video]);
  return (
    <View
      style={[
        styles.sampleFrame,
        fillFrame ? styles.sampleFill : { height, borderColor: c.line, borderWidth: 1 },
      ]}
    >
      <Animated.Image
        source={clip.image}
        style={{
          height: '100%',
          width: '100%',
          resizeMode: fillFrame ? 'contain' : 'cover',
          transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.23] }) }],
        }}
      />
      {recording && (
        <View style={[styles.recBadge, { backgroundColor: c.danger }]}>
          <View style={[styles.recDot, { backgroundColor: c.onDanger }]} />
          {recordingLabel ? (
            <Text style={[type.labelStrong, { color: c.onDanger }]}>{recordingLabel}</Text>
          ) : null}
        </View>
      )}
      {!!clip.caption && (
        <Text
          numberOfLines={3}
          style={[
            type.bodyStrong,
            styles.sampleCaption,
            fillFrame ? styles.sampleCaptionPortrait : null,
          ]}
        >
          {clip.caption}
        </Text>
      )}
    </View>
  );
}

function PracticeMap({ alert, maxWidth }: { alert: boolean; maxWidth: number }) {
  const { colors: c } = useTheme();
  const motion = useMotion();
  const [offset] = useState(() => new Animated.Value(0));
  const [width, resize] = useState(Math.min(340, maxWidth));
  useEffect(() => {
    const animation = Animated.timing(offset, {
      toValue: alert ? 1 : 0,
      duration: motion ? 600 : 0,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [alert, motion, offset]);
  // Match the bend at (181,82) in the Topography illustration.
  return (
    <View
      onLayout={(e) => {
        const next = Math.round(e.nativeEvent.layout.width);
        if (next > 0 && next !== width) resize(next);
      }}
      style={[
        styles.mapFrame,
        {
          maxWidth,
          borderColor: alert ? c.danger : c.line,
          borderWidth: alert ? 2 : 1,
        },
      ]}
    >
      <Topography height={(width * 124) / 340} />
      <Animated.View
        style={{
          position: 'absolute',
          left: (width * 181) / 340 - 10,
          top: (width * 82) / 340 - 10,
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: c.gps,
          borderColor: alert ? c.danger : c.surface,
          borderWidth: 3,
          transform: [
            { translateX: offset.interpolate({ inputRange: [0, 1], outputRange: [0, -width * 0.19] }) },
          ],
        }}
      />
    </View>
  );
}

function FlareDemo() {
  const s = useStrings(strings),
    { colors: c } = useTheme();
  const [on, setOn] = useState(false),
    [held, setHeld] = useState(false);
  const [p] = useState(() => new Animated.Value(0));
  function release() {
    setHeld(false);
    p.stopAnimation();
    p.setValue(0);
  }
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Copy title>{s.sos}</Copy>
      <Copy>{s.sosBody}</Copy>
      <View style={[styles.infoRow, { backgroundColor: c.page, borderColor: c.line }]}>
        <TahakIcon name="shield" size={18} color={c.muted} />
        <Text style={[type.label, styles.grow, { color: c.muted }]}>{s.silent}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: held, selected: on }}
        delayLongPress={HOLD_TO_FIRE_MS}
        onPressIn={() => {
          if (!on) {
            setHeld(true);
            Animated.timing(p, { toValue: 1, duration: HOLD_TO_FIRE_MS, useNativeDriver: false }).start();
          }
        }}
        onPressOut={release}
        onLongPress={on ? undefined : () => setOn(true)}
        onPress={on ? () => setOn(false) : undefined}
        style={({ pressed }) => [
          styles.flareBtn,
          {
            backgroundColor: c.danger,
            borderColor: on ? c.onDanger : c.danger,
            opacity: pressed && on ? 0.85 : 1,
          },
        ]}
      >
        {held && (
          <Animated.View
            style={{
              position: 'absolute',
              left: 0,
              bottom: 0,
              height: 6,
              backgroundColor: c.onDanger,
              width: p.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            }}
          />
        )}
        <TahakIcon name="sos" size={22} color={c.onDanger} />
        <Text style={[type.bodyStrong, styles.flareLabel, { color: c.onDanger }]}>
          {on ? s.stop : s.hold}
        </Text>
      </Pressable>
    </View>
  );
}

export function Practice({
  onDone,
  backRef,
  trailLabel,
}: {
  onDone: () => void;
  backRef: Ref<() => boolean>;
  trailLabel?: string;
}) {
  const { colors: c } = useTheme(),
    s = useStrings(strings),
    h = useStrings(hikeStrings),
    { language } = usePreferences();
  const { width, height, fontScale } = useWindowDimensions();
  const isCompact = width < 360;
  const isLandscape = width > height;
  const padX = isCompact ? 14 : 18;
  const innerWidth = Math.min(width - padX * 2, CONTENT_MAX_WIDTH);
  const maxMapHeight = isLandscape
    ? clamp(96, Math.round(height * 0.28), 132)
    : clamp(108, Math.round(height * 0.2), 168);
  const mapMaxWidth = Math.min(innerWidth - 24, Math.round(maxMapHeight * TOPO_RATIO));
  const cameraHeight = isLandscape
    ? clamp(150, Math.round(height * 0.42), 220)
    : clamp(176, Math.round(height * 0.29), 264);
  const photoAskHeight = isLandscape
    ? clamp(110, Math.round(height * 0.3), 156)
    : clamp(128, Math.round(height * 0.2), 176);
  const sideBySideReel = isLandscape && innerWidth >= 460;
  const reelHeight = sideBySideReel
    ? clamp(180, Math.round(height * 0.54), 270)
    : clamp(200, Math.round(height * 0.36), 328);
  const reelWidth = Math.min(
    sideBySideReel ? Math.round(innerWidth * 0.42) : innerWidth,
    Math.round((reelHeight * 9) / 16),
  );
  const twoColTools = !isCompact && fontScale < 1.25;
  const stackSegmented = isCompact && fontScale >= 1.3;

  const [scene, go] = useState<Scene>('ask');
  const [question, ask] = useState<'camp' | 'photo' | 'lost'>();
  const [alert, warn] = useState(false);
  const [guideId, open] = useState('');
  const guide = library.getGuide(guideId);
  const [cameraFrom, setCameraFrom] = useState<Scene>('ask');
  const [video, setVideo] = useState(false),
    [recording, record] = useState(false);
  const [caption, write] = useState(''),
    [clips, save] = useState<Clip[]>([]);
  const [index, seek] = useState(0),
    [playing, play] = useState(false);
  const motion = useMotion();
  const frames = [...(clips.length ? clips : examples), { video: false, image: wordmark, caption: '' }];
  useEffect(() => {
    if (!recording) return;
    const timer = setTimeout(() => {
      record(false);
      go('review');
    }, 3000);
    return () => clearTimeout(timer);
  }, [recording]);
  useEffect(() => {
    if (!playing || scene !== 'reel') return;
    const timer = setTimeout(
      () => {
        if (index + 1 < frames.length) seek(index + 1);
        else play(false);
      },
      index === frames.length - 1 ? 2000 : 3000,
    );
    return () => clearTimeout(timer);
  }, [index, playing, scene, frames.length]);
  function reel() {
    seek(0);
    play(motion);
    go('reel');
  }
  function showGuide(id = '') {
    open(id);
    go('guides');
  }
  useImperativeHandle(backRef, () => () => {
    if (scene === 'ask') {
      if (question) ask(undefined);
      else if (alert) warn(false);
      else return false;
    } else if (scene === 'guides' && guide) open('');
    else {
      record(false);
      play(false);
      write('');
      const previous: Record<Exclude<Scene, 'ask'>, Scene> = {
        guides: 'ask',
        sos: 'ask',
        camera: cameraFrom,
        review: 'camera',
        pinned: 'camera',
        reel: clips.length ? 'pinned' : 'camera',
        export: 'reel',
      };
      go(previous[scene]);
    }
    return true;
  });
  const sourceLabel = question === 'camp' ? s.source : (library.getGuide(lostId)?.title[language] ?? s.lost);
  const sourceId = question === 'camp' ? 'pitching-a-tent' : lostId;
  const clip = { video, image: video ? ridge : photo, caption };
  const eyebrow = [s.practice, trailLabel].filter(Boolean).join(' · ');
  const capture = (
    <Action
      label={s.capture}
      icon="camera"
      onPress={() => {
        setCameraFrom(scene);
        go('camera');
      }}
    />
  );
  const footer = scene === 'guides' ? <Action label={s.sos} icon="sos" onPress={() => go('sos')} /> : null;
  const reelThumbnails = (
    <View style={styles.thumbStrip}>
      {frames.map((f, i) => {
        const isEndCard = f.image === wordmark;
        const selected = index === i;
        return (
          <Pressable
            key={i}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={String(i + 1)}
            onPress={() => {
              play(false);
              seek(i);
            }}
            style={({ pressed }) => [
              styles.reelThumb,
              isEndCard ? styles.reelThumbEndCard : null,
              {
                borderColor: selected ? c.trail : c.line,
                borderWidth: selected ? 3 : 1,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Image
              source={f.image}
              resizeMode={isEndCard ? 'contain' : 'cover'}
              style={styles.reelThumbImg}
            />
          </Pressable>
        );
      })}
    </View>
  );
  const reelControls = (
    <View style={[styles.reelControls, sideBySideReel ? styles.grow : null]}>
      <View style={styles.stepsRow}>
        <Steps at={index} count={frames.length} />
      </View>
      {reelThumbnails}
      <Action
        quiet
        label={playing ? h.reelPause : h.reelPlay}
        onPress={() => {
          if (!playing && index === frames.length - 1) seek(0);
          play(!playing);
        }}
      />
      <Copy>{s.private}</Copy>
      <Action
        icon="download"
        label={s.share}
        onPress={() => {
          play(false);
          go('export');
        }}
      />
    </View>
  );

  return (
    <Enter enabled={motion} key={scene}>
      {scene === 'guides' ? (
        <View style={styles.flex}>
          {guide ? <GuideScreen guide={guide} onBack={() => open('')} /> : <GuideList onOpen={open} />}
          <View
            style={[
              styles.guidesFooter,
              { borderTopColor: c.line, backgroundColor: c.page, paddingHorizontal: padX },
            ]}
          >
            <View style={styles.centered}>{footer}</View>
          </View>
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.scrollContent, { paddingHorizontal: padX }]}
        >
          <View style={styles.centered}>
            <View style={[styles.eyebrowPill, { backgroundColor: c.tint }]}>
              <TahakIcon name="route" size={14} color={c.onTint} />
              <Text style={[type.labelStrong, styles.eyebrowText, { color: c.onTint }]}>{eyebrow}</Text>
            </View>

            {scene === 'ask' && (
              <>
                {!question && (
                  <View style={[styles.mapCard, { backgroundColor: c.surface, borderColor: c.line }]}>
                    <PracticeMap alert={alert} maxWidth={mapMaxWidth} />
                    {alert && (
                      <View
                        accessibilityRole="alert"
                        style={[styles.alertCallout, { backgroundColor: c.danger }]}
                      >
                        <TahakIcon name="alert" size={20} color={c.onDanger} />
                        <Text style={[type.labelStrong, styles.grow, { color: c.onDanger }]}>
                          {s.warning}
                        </Text>
                      </View>
                    )}
                    <Action
                      quiet
                      icon={alert ? 'back' : 'alert'}
                      label={alert ? s.resume : s.alert}
                      onPress={() => warn(!alert)}
                    />
                  </View>
                )}

                <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
                  <Copy title>{s.ask}</Copy>
                  {!question ? (
                    <>
                      <Copy>{s.askBody}</Copy>
                      <Action label={s.camp} icon="ask" onPress={() => ask('camp')} />
                      <Action label={s.lost} quiet icon="guides" onPress={() => ask('lost')} />
                      <Action label={s.photoAsk} quiet icon="camera" onPress={() => ask('photo')} />
                    </>
                  ) : (
                    <>
                      <View style={[styles.promptPill, { backgroundColor: c.tint }]}>
                        <Text style={[type.bodyStrong, { color: c.onTint }]}>
                          {question === 'lost' ? s.lost : question === 'camp' ? s.camp : s.photoAsk}
                        </Text>
                      </View>
                      {question === 'photo' && (
                        <Image
                          style={[styles.photoAskImg, { height: photoAskHeight }]}
                          resizeMode="cover"
                          source={photo}
                        />
                      )}
                      <View
                        style={[
                          styles.answerBox,
                          {
                            backgroundColor: question === 'lost' ? c.blush : c.page,
                            borderColor: question === 'lost' ? c.dangerIcon : c.line,
                          },
                        ]}
                      >
                        {question === 'lost' ? (
                          <View style={styles.answerHead}>
                            <TahakIcon name="alert" size={18} color={c.dangerIcon} />
                            <Text style={[type.bodyStrong, styles.grow, { color: c.ink }]}>
                              {s.emergency}
                            </Text>
                          </View>
                        ) : (
                          <>
                            <Text style={[type.labelStrong, { color: c.muted }]}>{s.answer}</Text>
                            <Text style={[type.body, { color: c.ink }]}>
                              {question === 'photo'
                                ? s.photoAnswer
                                : library.getGuide('pitching-a-tent')?.summary[language]}
                            </Text>
                          </>
                        )}
                      </View>
                      {question !== 'photo' && (
                        <Action icon="guides" label={sourceLabel} onPress={() => showGuide(sourceId)} />
                      )}
                      <Action label={s.back} quiet onPress={() => ask(undefined)} />
                    </>
                  )}
                </View>

                <View style={twoColTools ? styles.toolsRow : styles.toolsStack}>
                  <View style={twoColTools ? styles.grow : undefined}>
                    <Action label={s.guides} quiet icon="guides" onPress={() => showGuide()} />
                  </View>
                  <View style={twoColTools ? styles.grow : undefined}>
                    <Action label={s.sos} quiet icon="sos" onPress={() => go('sos')} />
                  </View>
                </View>
                {!question && capture}
              </>
            )}

            {scene === 'sos' && (
              <>
                <FlareDemo />
                {capture}
                <Action quiet label={s.guides} icon="guides" onPress={() => showGuide()} />
              </>
            )}

            {(scene === 'camera' || scene === 'review') && (
              <>
                <View style={styles.sceneHeader}>
                  <Copy title>{h.memoryCameraTitle}</Copy>
                  <Copy>{s.demo}</Copy>
                </View>
                <Sample
                  key={String(recording)}
                  clip={clip}
                  height={cameraHeight}
                  playing={recording || scene === 'review'}
                  recording={recording}
                  recordingLabel={h.memoryVideoMode}
                />
                {scene === 'camera' ? (
                  <>
                    <Copy>{s.captureBody}</Copy>
                    <View
                      accessibilityRole="radiogroup"
                      style={[
                        styles.segmented,
                        stackSegmented ? styles.segmentedStack : null,
                        { backgroundColor: c.surface, borderColor: c.line },
                      ]}
                    >
                      {[false, true].map((v) => {
                        const selected = v === video;
                        return (
                          <Pressable
                            key={String(v)}
                            accessibilityRole="radio"
                            accessibilityState={{ selected, disabled: recording }}
                            disabled={recording}
                            onPress={() => setVideo(v)}
                            style={({ pressed }) => [
                              styles.segmentBtn,
                              {
                                backgroundColor: selected ? c.primary : 'transparent',
                                opacity: recording ? 0.55 : pressed ? 0.8 : 1,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                type.bodyStrong,
                                styles.segmentLabel,
                                { color: selected ? c.onPrimary : c.ink },
                              ]}
                            >
                              {v ? h.memoryVideoMode : h.memoryPhotoMode}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Action
                      icon="camera"
                      label={recording ? h.memoryStopVideo : video ? s.record : h.memoryTakePhoto}
                      onPress={() => {
                        if (video && !recording) record(true);
                        else {
                          record(false);
                          go('review');
                        }
                      }}
                    />
                    {!recording && <Action quiet label={s.reel} onPress={reel} />}
                  </>
                ) : (
                  <>
                    <View style={styles.captionField}>
                      <TextInput
                        accessibilityLabel={h.captionLabel}
                        style={[
                          type.body,
                          styles.captionInput,
                          { color: c.ink, backgroundColor: c.surface, borderColor: c.line },
                        ]}
                        value={caption}
                        maxLength={MAX_CAPTION_CHARS}
                        placeholder={h.captionPlaceholder}
                        placeholderTextColor={c.muted}
                        onChangeText={write}
                      />
                      <Text style={[type.label, styles.captionCount, { color: c.muted }]}>
                        {fill(h.captionCount, { n: captionLength(caption), max: MAX_CAPTION_CHARS })}
                      </Text>
                    </View>
                    <Action quiet label={h.captionPhrase2} onPress={() => write(h.captionPhrase2)} />
                    <Action
                      label={s.pin}
                      icon="pin"
                      onPress={() => {
                        save([...clips, clip]);
                        write('');
                        setVideo(!video);
                        go('pinned');
                      }}
                    />
                    <Action
                      quiet
                      label={h.captionRetake}
                      onPress={() => {
                        write('');
                        go('camera');
                      }}
                    />
                  </>
                )}
              </>
            )}

            {scene === 'pinned' && (
              <>
                <Copy title>{s.pinned}</Copy>
                <View style={[styles.mapCard, { backgroundColor: c.surface, borderColor: c.line }]}>
                  <PracticeMap alert={false} maxWidth={mapMaxWidth} />
                </View>
                <Copy>{s.private}</Copy>
                <Action label={s.reel} onPress={reel} />
                <Action label={s.again} icon="camera" quiet onPress={() => go('camera')} />
              </>
            )}

            {scene === 'reel' && (
              <>
                <Copy title>{s.preview}</Copy>
                <View style={sideBySideReel ? styles.reelLandscape : styles.reelPortrait}>
                  <View
                    style={[
                      styles.reelFrame,
                      {
                        width: reelWidth,
                        height: reelHeight,
                        borderColor: c.line,
                        backgroundColor: index === frames.length - 1 ? END_CARD_BG : '#000000',
                      },
                    ]}
                  >
                    {index === frames.length - 1 ? (
                      <View style={styles.reelEndCard}>
                        <Image source={wordmark} resizeMode="contain" style={styles.reelEndWordmark} />
                      </View>
                    ) : (
                      <Sample key={index} clip={frames[index]} playing={playing} fillFrame />
                    )}
                  </View>
                  {reelControls}
                </View>
              </>
            )}

            {scene === 'export' && (
              <>
                <Copy title>{s.local}</Copy>
                <View
                  style={[
                    styles.exportCard,
                    {
                      borderColor: c.line,
                      paddingVertical: isLandscape ? 20 : 30,
                    },
                  ]}
                >
                  <Image
                    source={wordmark}
                    resizeMode="contain"
                    style={[styles.exportWordmark, { height: isLandscape ? 42 : 54 }]}
                  />
                </View>
                <Copy>{s.noSend}</Copy>
                <Action label={s.preview} onPress={reel} />
              </>
            )}

            {['pinned', 'reel', 'export'].includes(scene) && (
              <Action label={trailLabel ? s.finish : s.finishApp} quiet onPress={onDone} />
            )}
          </View>
        </ScrollView>
      )}
    </Enter>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  grow: {
    flex: 1,
    minWidth: 0,
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 24,
  },
  centered: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    gap: 14,
  },
  eyebrowPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    maxWidth: '100%',
  },
  eyebrowText: {
    flexShrink: 1,
  },
  mapCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  mapFrame: {
    width: '100%',
    alignSelf: 'center',
    borderRadius: 14,
    overflow: 'hidden',
  },
  alertCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  promptPill: {
    alignSelf: 'flex-start',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  photoAskImg: {
    width: '100%',
    borderRadius: 14,
  },
  answerBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  answerHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  toolsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  toolsStack: {
    gap: 10,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  flareBtn: {
    minHeight: 58,
    borderRadius: 16,
    borderWidth: 2,
    paddingHorizontal: 18,
    paddingVertical: 16,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  flareLabel: {
    flexShrink: 1,
    textAlign: 'center',
  },
  guidesFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
  },
  sceneHeader: {
    gap: 4,
  },
  sampleFrame: {
    overflow: 'hidden',
    borderRadius: 20,
    width: '100%',
    backgroundColor: '#000000',
  },
  sampleFill: {
    flex: 1,
    borderRadius: 0,
  },
  recBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  recDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sampleCaption: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 20,
    textAlign: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
    color: '#FFFFFF',
  },
  sampleCaptionPortrait: {
    bottom: 14,
  },
  segmented: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
  },
  segmentedStack: {
    flexDirection: 'column',
  },
  segmentBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    textAlign: 'center',
  },
  captionField: {
    gap: 6,
  },
  captionInput: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  captionCount: {
    alignSelf: 'flex-end',
    fontVariant: ['tabular-nums'],
  },
  reelPortrait: {
    gap: 14,
  },
  reelLandscape: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  reelFrame: {
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reelEndCard: {
    width: '100%',
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reelEndWordmark: {
    width: '78%',
    height: 48,
  },
  reelControls: {
    gap: 12,
  },
  stepsRow: {
    flexDirection: 'row',
  },
  thumbStrip: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  reelThumb: {
    width: 48,
    height: 58,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  reelThumbEndCard: {
    backgroundColor: END_CARD_BG,
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reelThumbImg: {
    width: '100%',
    height: '100%',
  },
  exportCard: {
    width: '100%',
    backgroundColor: END_CARD_BG,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportWordmark: {
    width: '68%',
    maxWidth: 210,
  },
});
