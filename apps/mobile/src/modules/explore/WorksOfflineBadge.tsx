import { StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles } from '../../theme/typography';
import strings from './strings';

/**
 * This Destination is saved and works offline. A bookmark, because the cloud-slash icon means
 * "no internet" everywhere else (src/shell/offline).
 */
export function WorksOfflineBadge() {
  const { colors } = useTheme();
  const s = useStrings(strings);
  return (
    <View style={[styles.badge, { backgroundColor: colors.tint }]}>
      <TahakIcon name="saved" size={15} color={colors.onTint} />
      <Text style={[textStyles.labelStrong, { color: colors.onTint }]}>{s.worksOffline}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
});
