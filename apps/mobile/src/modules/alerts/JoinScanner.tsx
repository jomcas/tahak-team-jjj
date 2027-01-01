import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings, useTheme } from '../../settings/preferences';
import { palettes } from '../../theme/tokens';
import { textStyles } from '../../theme/typography';
import { PanelButton } from '../hike/ui/parts';
import { decodeJoinCode } from './groupMessage';
import strings from './strings';

const DARK = palettes.night;

/**
 * Full-screen QR scanner for joining a Group Hike (#23):
 * - Full-bleed camera with aiming frame and a Flashlight button for 4-5 am dark jump-offs.
 * - Top-left close button stays well clear of the top-right SOS slot.
 * - Any non-Tahak QR code shows an amber (never red) note and keeps scanning.
 */
export function JoinScanner({
  visible,
  onClose,
  onScanned,
}: {
  visible: boolean;
  onClose: () => void;
  onScanned: (qr: string) => void;
}) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [wrongCode, setWrongCode] = useState(false);
  const [torch, setTorch] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  const done = useRef(false);
  const lastWrong = useRef<string | null>(null);

  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setWrongCode(false);
    } else {
      setTorch(false);
    }
  }

  const close = useCallback(() => {
    setWrongCode(false);
    setTorch(false);
    lastWrong.current = null;
    onClose();
  }, [onClose]);

  const scanned = useCallback(
    ({ data }: BarcodeScanningResult) => {
      if (done.current) return;
      if (!decodeJoinCode(data)) {
        if (lastWrong.current !== data) console.log('[nearby] scanned a QR code that is not a Group Hike');
        lastWrong.current = data;
        setWrongCode(true);
        return;
      }
      done.current = true;
      setWrongCode(false);
      setTorch(false);
      onScanned(data);
    },
    [onScanned],
  );

  // Each opening takes one code.
  useEffect(() => {
    if (visible) done.current = false;
  }, [visible]);

  const allowCamera =
    permission && !permission.canAskAgain
      ? () => void Linking.openSettings()
      : () => void requestPermission();

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent={!permission?.granted} animationType="fade" onRequestClose={close}>
      {permission?.granted ? (
        <View style={styles.fullScreen}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={scanned}
          />

          {/* Top-left close button, clear of the top-right SOS slot. */}
          <View style={[styles.topBar, { top: insets.top + 12, left: Math.max(16, insets.left + 12) }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.close}
              onPress={close}
              style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.75 : 1 }]}
            >
              <MaterialCommunityIcons name="close" size={24} color={DARK.ink} />
            </Pressable>
          </View>

          {/* Center aiming frame */}
          <View pointerEvents="none" style={styles.frameWrap}>
            <View style={styles.frame}>
              <View style={[styles.corner, styles.tl, { borderColor: DARK.ink }]} />
              <View style={[styles.corner, styles.tr, { borderColor: DARK.ink }]} />
              <View style={[styles.corner, styles.bl, { borderColor: DARK.ink }]} />
              <View style={[styles.corner, styles.br, { borderColor: DARK.ink }]} />
            </View>
          </View>

          {/* Bottom instructions, amber wrong-code warning, and Flashlight button */}
          <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <Text accessibilityRole="header" style={[textStyles.heading, styles.center, { color: DARK.ink }]}>
              {s.scanTitle}
            </Text>

            {wrongCode ? (
              <View
                accessibilityLiveRegion="polite"
                style={[styles.warnBox, { backgroundColor: colors.butter }]}
              >
                <MaterialCommunityIcons name="alert-outline" size={20} color={colors.onButter} />
                <Text style={[textStyles.labelStrong, styles.grow, { color: colors.onButter }]}>
                  {s.scanNotGroupCode}
                </Text>
              </View>
            ) : (
              <Text accessibilityLiveRegion="polite" style={[textStyles.body, styles.center, { color: DARK.muted }]}>
                {s.scanHint}
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: torch }}
              accessibilityLabel={torch ? s.torchOff : s.torch}
              onPress={() => setTorch((current) => !current)}
              style={({ pressed }) => [
                styles.torchBtn,
                {
                  backgroundColor: torch ? DARK.primary : 'rgba(20, 20, 20, 0.82)',
                  borderColor: torch ? DARK.primary : DARK.line,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <MaterialCommunityIcons
                name={torch ? 'flashlight-off' : 'flashlight'}
                size={22}
                color={torch ? DARK.onPrimary : DARK.ink}
              />
              <Text style={[textStyles.bodyStrong, { color: torch ? DARK.onPrimary : DARK.ink }]}>
                {torch ? s.torchOff : s.torch}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.permRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.cancel}
            style={[styles.grow, { backgroundColor: colors.scrim }]}
            onPress={close}
          />
          <View
            style={[
              styles.permSheet,
              { backgroundColor: colors.surface, paddingBottom: 16 + insets.bottom },
            ]}
          >
            <Text accessibilityRole="header" style={[textStyles.title, { color: colors.ink }]}>
              {s.scanTitle}
            </Text>
            <Text style={[textStyles.body, { color: colors.ink }]}>{s.cameraNeeded}</Text>
            <PanelButton label={s.allowCamera} icon="camera" onPress={allowCamera} />
            <PanelButton label={s.cancel} kind="tint" onPress={close} />
          </View>
        </View>
      )}
    </Modal>
  );
}

const FRAME = 240;
const CORNER = 32;

const styles = StyleSheet.create({
  fullScreen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  topBar: {
    position: 'absolute',
    zIndex: 10,
  },
  closeBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: FRAME,
    height: FRAME,
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderWidth: 4,
  },
  tl: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: 12,
  },
  tr: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: 12,
  },
  bl: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: 12,
  },
  br: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: 12,
  },
  bottomBar: {
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 12,
  },
  center: {
    textAlign: 'center',
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  torchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  permRoot: {
    flex: 1,
  },
  grow: {
    flex: 1,
  },
  permSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 14,
  },
});
