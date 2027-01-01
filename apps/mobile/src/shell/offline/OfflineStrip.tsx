import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import offlineStrings from '../../i18n/offline.strings';
import { useStrings, useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles } from '../../theme/typography';
import { useConnectivity } from '../connectivity';
import { stateIcon } from './parts';
import { WhatWorksSheet } from './WhatWorksSheet';

/**
 * One row that says the phone has no internet and what still works. Shows nothing while online
 * or unknown, so a page can always render it. Quiet is for pages where everything works; normal
 * is for Explore, where some things wait. A tap opens "What works now". Never put it on a
 * running Hike, an active Flare or the camera, or beside a NeedsInternetCard.
 */
export function OfflineStrip({ quiet = false, style }: { quiet?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useStrings(offlineStrings);
  const { colors } = useTheme();
  const { offline, airplane } = useConnectivity();
  const [open, setOpen] = useState(false);
  if (!offline) return null;

  const color = quiet ? colors.muted : colors.onTint;
  return (
    <View style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={s.stripHint}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.row,
          quiet ? styles.quiet : [styles.normal, { backgroundColor: colors.tint }],
          { opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <MaterialCommunityIcons name={stateIcon(airplane)} size={quiet ? 18 : 20} color={color} />
        {quiet ? (
          <Text style={[textStyles.label, styles.grow, { color }]}>{airplane ? s.quietAirplane : s.quietOffline}</Text>
        ) : (
          <View style={styles.grow}>
            <Text style={[textStyles.bodyStrong, { color }]}>{airplane ? s.airplaneOn : s.noInternet}</Text>
            <Text style={[textStyles.label, { color }]}>{s.stripDetail}</Text>
          </View>
        )}
        <TahakIcon name="next" size={quiet ? 14 : 18} color={color} />
      </Pressable>
      {open ? <WhatWorksSheet onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  quiet: { gap: 8 },
  normal: { gap: 11, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12 },
  grow: { flex: 1 },
});
