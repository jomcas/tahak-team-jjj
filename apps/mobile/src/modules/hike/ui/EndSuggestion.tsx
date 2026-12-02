import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import { textStyles } from '../../../theme/typography';
import strings from '../strings';
import { PanelButton } from './parts';
import { SlideToConfirm } from './SlideToConfirm';

/**
 * Back near the jump-off: suggests finishing the Hike, with the same slide as ending one, so it
 * never ends by accident. Non-blocking: the map keeps working, and "Keep hiking" hides it.
 */
export function EndSuggestion({ onEnd, onDismiss }: { onEnd: () => void; onDismiss: () => void }) {
  const s = useStrings(strings);
  const { colors } = useTheme();
  return (
    <View style={styles.box}>
      <View style={styles.row} accessibilityLiveRegion="polite">
        <MaterialCommunityIcons name="home-map-marker" size={24} color={colors.onTint} />
        <Text style={[textStyles.bodyStrong, styles.grow, { color: colors.ink }]}>{s.endSuggestion}</Text>
      </View>
      <SlideToConfirm label={s.slideToFinish} accessibilityLabel={s.endHike} onConfirm={onEnd} />
      <PanelButton label={s.keepHiking} kind="tint" onPress={onDismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  grow: {
    flex: 1,
  },
});
