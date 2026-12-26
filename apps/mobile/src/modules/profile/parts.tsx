import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, useStrings } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as t } from '../../theme/typography';
import strings from './strings';

export const styles = StyleSheet.create({
  stack: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  grow: { flex: 1 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 10 },
  button: {
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 9 },
  input: { borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10 },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 12 },
  track: { height: 8, borderRadius: 5, overflow: 'hidden', flexDirection: 'row' },
});
export function Action({
  label,
  press,
  secondary = false,
  disabled = false,
}: {
  label: string;
  press: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: secondary ? c.tint : c.primary, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[t.bodyStrong, { color: secondary ? c.onTint : c.onPrimary, textAlign: 'center' }]}>{label}</Text>
    </Pressable>
  );
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.grow, { backgroundColor: c.scrim, justifyContent: 'flex-end' }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={s.close} onPress={onClose} />
        <View
          style={{
            backgroundColor: c.surface,
            maxHeight: '90%',
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 18,
            paddingBottom: insets.bottom + 16,
          }}
        >
          <View style={[styles.row, { marginBottom: 12 }]}>
            <Text accessibilityRole="header" style={[t.title, styles.grow, { color: c.ink }]}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={s.close} onPress={onClose} hitSlop={12}>
              <TahakIcon name="close" color={c.ink} size={22} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
