import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type CameraType,
} from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill } from '../format';
import { deleteMemoryMedia } from '../memories/mediaStore';
import { MAX_VIDEO_S, type CaptionPosition, type MemoryKind } from '../memories/memory';
import strings from '../strings';
import { MemoryReview, type CaptureContext } from './MemoryReview';
import { PanelButton } from './parts';

export type CapturedMedia = {
  kind: MemoryKind;
  uri: string;
  durationS?: number;
  caption?: string;
  captionAt?: CaptionPosition;
  /** Where and when the shutter was pressed. */
  at?: CaptureContext;
};

// The camera is always dark, whatever the app theme, like the camera apps it follows
// (Mobbin: Apple Notes, Telegram). Its one accent is the Trail orange: never red, which
// means danger only (ADR 0004).
const CAMERA_BG = '#000000';
const CAMERA_INK = '#FFFFFF';
const CAMERA_CHIP = 'rgba(255, 255, 255, 0.16)';

/**
 * Full-screen camera for a Memory during a Hike: Photo or Video (up to MAX_VIDEO_S seconds),
 * back camera first. Tracking keeps running underneath. After the shutter comes the review
 * step (MemoryReview: optional caption, Retake or Save); Save hands the file back and closes.
 * Mounted only while open, so each opening starts fresh in Photo mode on the back camera.
 */
export function MemoryCamera({
  visible,
  context,
  onClose,
  onCaptured,
}: {
  visible: boolean;
  /** Where the hiker is now, for the review step's stamp and caption ideas. */
  context: CaptureContext;
  onClose: () => void;
  onCaptured: (media: CapturedMedia) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [cameraPermission, requestCamera] = useCameraPermissions();
  const [micPermission, requestMic] = useMicrophonePermissions();
  const [mode, setMode] = useState<MemoryKind>('photo');
  const [facing, setFacing] = useState<CameraType>('back');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recordingSince, setRecordingSince] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // The photo or video just taken, waiting for its caption and Save (or Retake).
  const [review, setReview] = useState<CapturedMedia | null>(null);
  const [reviewContext, setReviewContext] = useState<CaptureContext | null>(null);
  const contextRef = useRef(context);
  useEffect(() => {
    contextRef.current = context;
  }, [context]);

  const toReview = useCallback((media: CapturedMedia) => {
    // The stamp keeps the place and numbers of the moment the shutter was pressed.
    setReviewContext(contextRef.current);
    setReview(media);
    setBusy(false);
    setReady(false);
  }, []);

  useEffect(() => {
    if (recordingSince === null) return;
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [recordingSince]);

  const recording = recordingSince !== null;
  const micGranted = micPermission?.granted ?? false;

  const takePhoto = useCallback(async () => {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.8, exif: false });
      if (picture?.uri) toReview({ kind: 'photo', uri: picture.uri });
      else setBusy(false);
    } catch {
      setBusy(false);
    }
  }, [busy, ready, toReview]);

  const startVideo = useCallback(async () => {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    const startedAt = Date.now();
    setRecordingSince(startedAt);
    setNow(startedAt);
    try {
      const video = await camera.current.recordAsync({ maxDuration: MAX_VIDEO_S });
      const durationS = Math.min(MAX_VIDEO_S, Math.max(1, Math.round((Date.now() - startedAt) / 1000)));
      setRecordingSince(null);
      if (video?.uri) toReview({ kind: 'video', uri: video.uri, durationS });
      else setBusy(false);
    } catch {
      setRecordingSince(null);
      setBusy(false);
    }
  }, [busy, ready, toReview]);

  const retake = useCallback(() => {
    if (review) deleteMemoryMedia([review.uri]);
    setReview(null);
  }, [review]);

  const stopVideo = useCallback(() => {
    camera.current?.stopRecording();
  }, []);

  const close = useCallback(() => {
    if (recording) camera.current?.stopRecording();
    if (review) deleteMemoryMedia([review.uri]);
    onClose();
  }, [onClose, recording, review]);

  const switchMode = (next: MemoryKind) => {
    if (recording || busy || next === mode) return;
    // The camera rebinds for the other output; wait for it to be ready again.
    setReady(false);
    setMode(next);
  };

  const flip = () => {
    if (recording || busy) return;
    setReady(false);
    setFacing((current) => (current === 'back' ? 'front' : 'back'));
  };

  const elapsedS = recording ? Math.min(MAX_VIDEO_S, (now - recordingSince) / 1000) : 0;
  const leftS = Math.max(0, Math.ceil(MAX_VIDEO_S - elapsedS));
  const shutterLabel = mode === 'photo' ? s.memoryTakePhoto : recording ? s.memoryStopVideo : s.memoryStartVideo;
  const onShutter = mode === 'photo' ? takePhoto : recording ? stopVideo : startVideo;
  const allowCamera =
    cameraPermission && !cameraPermission.canAskAgain ? () => void Linking.openSettings() : () => void requestCamera();
  const allowMic =
    micPermission && !micPermission.canAskAgain ? () => void Linking.openSettings() : () => void requestMic();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={review ? retake : close}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {review && reviewContext ? (
        <MemoryReview
          kind={review.kind}
          uri={review.uri}
          context={reviewContext}
          onRetake={retake}
          onClose={close}
          onSave={(caption, captionAt) => onCaptured({ ...review, caption, captionAt, at: reviewContext })}
        />
      ) : (
      <View style={[styles.screen, { backgroundColor: CAMERA_BG }]}>
        {cameraPermission?.granted ? (
          visible ? (
            <CameraView
              ref={camera}
              style={StyleSheet.absoluteFill}
              facing={facing}
              mode={mode === 'photo' ? 'picture' : 'video'}
              videoQuality="720p"
              mute={!micGranted}
              onCameraReady={() => setReady(true)}
            />
          ) : null
        ) : (
          <View style={[styles.permission, { backgroundColor: colors.surface }]}>
            <Text style={[textStyles.body, { color: colors.ink }]}>{s.memoryCameraNeeded}</Text>
            <PanelButton label={s.memoryAllowCamera} icon="camera" onPress={allowCamera} />
          </View>
        )}

        <View style={[styles.topBar, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
          <RoundButton icon="close" label={s.memoryCloseCamera} onPress={close} />
          {recording ? (
            <View style={[styles.timerPill, { backgroundColor: colors.trail }]} accessibilityLiveRegion="polite">
              <View style={styles.recDot} />
              <Text style={[textStyles.labelStrong, styles.tabular, { color: CAMERA_INK }]}>
                {fill(s.memorySecondsLeft, { s: leftS })}
              </Text>
            </View>
          ) : (
            <Text style={[textStyles.labelStrong, { color: CAMERA_INK }]}>{s.memoryCameraTitle}</Text>
          )}
          <RoundButton
            icon="camera-flip-outline"
            label={s.memoryFlipCamera}
            onPress={flip}
            disabled={recording || busy || !cameraPermission?.granted}
          />
        </View>

        {cameraPermission?.granted ? (
          <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
            {mode === 'video' && !recording ? (
              micGranted ? (
                <Text style={[textStyles.label, styles.note]}>{fill(s.memoryVideoLimit, { s: MAX_VIDEO_S })}</Text>
              ) : (
                <Pressable accessibilityRole="button" onPress={allowMic} style={styles.noteButton}>
                  <MaterialCommunityIcons name="microphone-off" size={16} color={CAMERA_INK} />
                  <Text style={[textStyles.label, styles.note]}>{s.memoryNoSound}</Text>
                  <Text style={[textStyles.labelStrong, styles.noteLink]}>{s.memoryAllowMic}</Text>
                </Pressable>
              )
            ) : null}

            {recording ? (
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressBar,
                    { backgroundColor: colors.trail, width: `${(elapsedS / MAX_VIDEO_S) * 100}%` },
                  ]}
                />
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={shutterLabel}
              accessibilityState={{ disabled: !ready || (busy && !recording) }}
              disabled={!ready || (busy && !recording)}
              onPress={() => void onShutter()}
              style={({ pressed }) => [styles.shutterRing, { opacity: !ready ? 0.5 : pressed ? 0.8 : 1 }]}
            >
              <View
                style={[
                  mode === 'photo' ? styles.shutterPhoto : recording ? styles.shutterStop : styles.shutterVideo,
                  { backgroundColor: mode === 'photo' ? CAMERA_INK : colors.trail },
                ]}
              />
            </Pressable>

            <View style={[styles.modes, { backgroundColor: CAMERA_CHIP }]} accessibilityRole="tablist">
              {(['photo', 'video'] as const).map((option) => {
                const selected = option === mode;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="tab"
                    accessibilityState={{ selected, disabled: recording }}
                    onPress={() => switchMode(option)}
                    style={[styles.modeOption, selected ? { backgroundColor: CAMERA_INK } : null]}
                  >
                    <Text style={[textStyles.labelStrong, { color: selected ? CAMERA_BG : CAMERA_INK }]}>
                      {option === 'photo' ? s.memoryPhotoMode : s.memoryVideoMode}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
      )}
    </Modal>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: 'close' | 'camera-flip-outline';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: CAMERA_CHIP, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <MaterialCommunityIcons name={icon} size={24} color={CAMERA_INK} />
    </Pressable>
  );
}

const SHUTTER = 78;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  permission: {
    marginTop: 140,
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  round: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  recDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: CAMERA_INK,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: 16,
    paddingTop: 16,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  note: {
    color: CAMERA_INK,
    textAlign: 'center',
    flexShrink: 1,
  },
  noteButton: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
  },
  noteLink: {
    color: CAMERA_INK,
    textDecorationLine: 'underline',
  },
  progressTrack: {
    alignSelf: 'stretch',
    height: 4,
    borderRadius: 2,
    backgroundColor: CAMERA_CHIP,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
  },
  shutterRing: {
    width: SHUTTER,
    height: SHUTTER,
    borderRadius: SHUTTER / 2,
    borderWidth: 4,
    borderColor: CAMERA_INK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterPhoto: {
    width: SHUTTER - 16,
    height: SHUTTER - 16,
    borderRadius: (SHUTTER - 16) / 2,
  },
  shutterVideo: {
    width: SHUTTER - 22,
    height: SHUTTER - 22,
    borderRadius: (SHUTTER - 22) / 2,
  },
  shutterStop: {
    width: 30,
    height: 30,
    borderRadius: 6,
  },
  modes: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 4,
  },
  modeOption: {
    minHeight: 40,
    paddingHorizontal: 20,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
