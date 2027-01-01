import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import tahakWatch from '../../../modules/tahak-watch';
import { useStrings, useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as t } from '../../theme/typography';
import { Sheet } from '../profile/parts';
import strings from './strings';
import { useWatchStatus } from './useWatchStatus';
import { statusText, WatchDetails } from './WatchDetails';

/** False on a build without the native module, which cannot link a watch at all. */
export const canLinkWatch = tahakWatch !== null;

/**
 * The link to the watch in one line; a tap shows the steps, or the test once linked. As a `card`
 * (Preferences, the first-hike tour) it is always there. During a Hike it shows only when there is a watch.
 */
export function WatchRow({ card = false }: { card?: boolean }) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const status = useWatchStatus();
  const [open, setOpen] = useState(false);
  if (!canLinkWatch) return null;
  if (!card && !open && (!status || status.step === 'none')) return null;
  const linked = status?.step === 'linked';
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.row,
          card
            ? [styles.card, { backgroundColor: c.surface, borderColor: c.line }]
            : [styles.line, { borderBottomColor: c.line }],
          { opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <View style={[styles.icon, { backgroundColor: linked ? c.tint : c.page }]}>
          <TahakIcon name="watch" size={21} color={linked ? c.onTint : c.ink} />
        </View>
        <View style={styles.grow}>
          <Text style={[t.bodyStrong, { color: c.ink }]}>{s.title}</Text>
          <Text style={[t.label, { color: c.muted }]}>{statusText(s, status)}</Text>
        </View>
        <TahakIcon name="next" size={14} color={c.muted} />
      </Pressable>
      {open ? (
        <Sheet title={s.title} onClose={() => setOpen(false)}>
          <WatchDetails status={status} />
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1 },
  line: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: 1 },
});
