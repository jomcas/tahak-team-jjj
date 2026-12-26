import type { TabParamList } from '../../shell/tabs';
import { useIsFocused, useRoute, type RouteProp } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View, Keyboard } from 'react-native';
import { useTheme } from '../../settings/preferences';
import { DestinationList, useExploreDirectory } from './DestinationList';
import { DestinationScreen } from './DestinationScreen';
import type { MountainEntry } from './mountainQuery';

export function ExploreScreen() {
  const { params } = useRoute<RouteProp<TabParamList, 'explore'>>();
  const source = useExploreDirectory();
  const [picked, setOpen] = useState<MountainEntry | null>(null);
  const [preset, setPreset] = useState(params?.firstHikes);
  if (params?.firstHikes && params.firstHikes !== preset) {
    setPreset(params.firstHikes);
    setOpen(null);
  }
  const open = picked ? (source.directory?.entries.find((e) => e.mountain.id === picked.mountain.id) ?? picked) : null;
  const focused = useIsFocused();
  const { colors } = useTheme();
  useEffect(() => {
    if (!focused || !open) return;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(null);
      return true;
    });
    return () => handler.remove();
  }, [open, focused]);
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{ flex: 1 }}
        accessibilityElementsHidden={!!open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
      >
        <DestinationList
          key={preset ?? 0}
          source={source}
          first={!!preset}
          onOpen={(entry) => {
            Keyboard.dismiss();
            setOpen(entry);
          }}
        />
      </View>
      {open ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.page }]}>
          <DestinationScreen entry={open} onBack={() => setOpen(null)} />
        </View>
      ) : null}
    </View>
  );
}
