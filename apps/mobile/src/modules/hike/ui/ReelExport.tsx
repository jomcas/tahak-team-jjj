import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import native from '../../../../modules/tahak-reel';
import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import { fill } from '../format';
import strings from '../strings';
import { reelClips } from '../memories/reel';
import type { Memory } from '../memories/memory';

function Watch({ uri, close }: { uri: string; close: () => void }) {
  const s = useStrings(strings);
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(uri, (p) => p.play());
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={close}
    >
      <View
        style={[
          styles.modalRoot,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 16),
            paddingLeft: Math.max(insets.left, 12),
            paddingRight: Math.max(insets.right, 12),
          },
        ]}
      >
        <VideoView player={player} style={styles.video} contentFit="contain" nativeControls />
        <Pressable
          accessibilityRole="button"
          onPress={close}
          style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.75 : 1 }]}
        >
          <MaterialCommunityIcons name="close" size={20} color="#FFFFFF" />
          <Text style={[textStyles.bodyStrong, styles.closeText]}>{s.reelClose}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

export function ReelExport({ memories, pause }: { memories: readonly Memory[]; pause: () => void }) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const { width, fontScale } = useWindowDimensions();
  const clips = useMemo(() => reelClips(memories), [memories]);
  const signature = useMemo(() => JSON.stringify(clips), [clips]);
  const [result, setResult] = useState<{ signature: string; uri: string }>();
  const [busy, setBusy] = useState(false);
  const [watch, setWatch] = useState(false);
  const [error, setError] = useState(false);
  const uri = result?.signature === signature ? result.uri : undefined;
  useEffect(() => {
    if (!native || !clips.length) return;
    let live = true;
    void native
      .findSaved(clips)
      .then((saved) => {
        if (live && saved) setResult({ signature, uri: saved });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [clips, signature]);
  if (!native || !clips.length) return null;
  async function run() {
    if (!native || busy) return;
    pause();
    setBusy(true);
    setError(false);
    try {
      if (uri) await native.share(uri);
      else setResult({ signature, uri: await native.save(clips) });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const legacy = Platform.OS === 'android' && Number(Platform.Version) < 29;
  const label = uri ? s.reelShare : busy ? s.reelSaving : s.reelSave;
  const countLabel = clips.length === 1 ? s.memoriesCountOne : fill(s.memoriesCount, { n: clips.length });
  const sideBySide = Boolean(uri) && width >= 440 && fontScale <= 1.2;
  return (
    <View style={[styles.card, { backgroundColor: c.tint, borderColor: c.line }]}>
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <MaterialCommunityIcons
            name={uri ? 'check-circle-outline' : 'movie-open-outline'}
            size={20}
            color={c.onTint}
          />
          <Text style={[textStyles.heading, styles.title, { color: c.onTint }]}>
            {uri ? s.reelSaved : s.reelTitle}
          </Text>
        </View>
        <View style={[styles.countPill, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Text style={[textStyles.labelStrong, { color: c.muted }]}>{countLabel}</Text>
        </View>
      </View>
      <Text style={[textStyles.body, { color: c.onTint }]}>
        {uri ? (legacy ? s.reelPrivate : s.reelLocation) : s.reelBody}
      </Text>
      {error && (
        <View accessibilityRole="alert" style={[styles.errorBox, { backgroundColor: c.danger }]}>
          <MaterialCommunityIcons name="alert-circle-outline" size={20} color={c.onDanger} />
          <Text style={[textStyles.labelStrong, styles.errorText, { color: c.onDanger }]}>
            {uri ? s.reelShareError : s.reelError}
          </Text>
        </View>
      )}
      <View style={[styles.actions, sideBySide ? styles.actionsRow : null]}>
        {uri && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              pause();
              setWatch(true);
            }}
            style={({ pressed }) => [
              styles.button,
              sideBySide ? styles.buttonHalf : null,
              {
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.line,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons name="play-circle-outline" size={20} color={c.ink} />
            <Text style={[textStyles.bodyStrong, styles.buttonLabel, { color: c.ink }]}>{s.reelWatch}</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy, disabled: busy }}
          disabled={busy}
          onPress={() => void run()}
          style={({ pressed }) => [
            styles.button,
            sideBySide ? styles.buttonHalf : null,
            {
              backgroundColor: c.primary,
              opacity: busy || pressed ? 0.8 : 1,
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={c.onPrimary} />
          ) : (
            <MaterialCommunityIcons name={uri ? 'share-variant' : 'download'} size={20} color={c.onPrimary} />
          )}
          <Text style={[textStyles.bodyStrong, styles.buttonLabel, { color: c.onPrimary }]}>{label}</Text>
        </Pressable>
      </View>
      {uri && watch && <Watch uri={uri} close={() => setWatch(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: '#000000',
    gap: 12,
  },
  video: {
    flex: 1,
  },
  closeBtn: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    minWidth: 160,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  closeText: {
    color: '#FFFFFF',
    textAlign: 'center',
  },
  card: {
    gap: 10,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  title: {
    flexShrink: 1,
  },
  countPill: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    minWidth: 0,
  },
  actions: {
    gap: 10,
  },
  actionsRow: {
    flexDirection: 'row',
  },
  button: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
  },
  buttonHalf: {
    flex: 1,
    minWidth: 0,
  },
  buttonLabel: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
