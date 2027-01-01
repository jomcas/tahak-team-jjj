import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../settings/preferences';
import { textStyles } from '../../theme/typography';
import { useConnectivity } from '../connectivity';
import { OfflineButton, stateIcon, type OfflineAction, type OfflineIcon } from './parts';

/**
 * A page with nothing to show until something is downloaded: why, and where to go instead. The
 * first action is the main one. Pass an icon to use the same layout while online.
 */
export function OfflineEmptyState({
  icon,
  title,
  body,
  actions,
}: {
  icon?: OfflineIcon;
  title: string;
  body: string;
  actions: readonly OfflineAction[];
}) {
  const { colors } = useTheme();
  const { airplane } = useConnectivity();
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={[styles.tile, { backgroundColor: colors.tint }]}>
        <MaterialCommunityIcons name={icon ?? stateIcon(airplane)} size={32} color={colors.onTint} />
      </View>
      <Text accessibilityRole="header" style={[textStyles.heading, styles.text, { color: colors.ink }]}>
        {title}
      </Text>
      <Text style={[textStyles.body, styles.text, { color: colors.muted }]}>{body}</Text>
      <View style={styles.actions}>
        {actions.map((action, i) => (
          <OfflineButton key={action.label} {...action} kind={i === 0 ? 'primary' : 'tint'} />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
    gap: 8,
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  text: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: 8, marginTop: 12 },
});
