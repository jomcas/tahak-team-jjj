import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import offlineStrings from '../../i18n/offline.strings';
import shell from '../../i18n/shell.strings';
import { ThemedSwitch } from '../../theme/ThemedSwitch';
import { usePreferences, useStrings, useTheme } from '../../settings/preferences';
import { useConnectivity } from '../../shell/connectivity';
import { Segmented } from '../../shell/SettingsSheet';
import { textStyles as t } from '../../theme/typography';
import { listDownloaded, removePack, subscribe, type Destination } from '../destination-pack';
import { hikeStore, memoryBytes, runningCheckpointStore, useMemorySuggestions } from '../hike';
import { WatchRow } from '../watch';
import { styles } from './parts';
import strings from './strings';

export function Preferences({ active }: { active?: string }) {
  const s = useStrings(strings),
    ui = useStrings(shell),
    off = useStrings(offlineStrings);
  const { offline } = useConnectivity();
  const { colors: c } = useTheme();
  const prefs = usePreferences();
  const [suggestOn, setSuggestOn] = useMemorySuggestions();
  const focused = useIsFocused();
  const [packs, setPacks] = useState<Destination[]>([]);
  const [bytes, setBytes] = useState(0);
  const [interrupted, setInterrupted] = useState<string>();
  useEffect(() => {
    if (!focused) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      const [next, checkpoint] = await Promise.all([listDownloaded(), runningCheckpointStore.load()]);
      if (live) {
        setPacks(next);
        setBytes(memoryBytes());
        setInterrupted(checkpoint?.destinationId);
      }
    };
    const load = () => void refresh().catch(() => Alert.alert(s.failed));
    load();
    const stop = subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(load, 300);
    });
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [focused, active, s.failed]);
  const remove = async (id: string) => {
    const saved = await runningCheckpointStore.load();
    if (saved?.destinationId === id || hikeStore.getSnapshot().hike?.destinationId === id) {
      Alert.alert(s.active);
      return;
    }
    await removePack(id);
  };
  const confirm = (p: Destination) =>
    Alert.alert(s.removePack, [p.name, s.removeHint, offline ? off.removeWarning : null].filter(Boolean).join('\n'), [
      { text: s.cancel, style: 'cancel' },
      { text: s.remove, style: 'destructive', onPress: () => void remove(p.id).catch(() => Alert.alert(s.failed)) },
    ]);
  const maps = packs.reduce((sum, p) => sum + p.mapBytes, 0);
  const mb = (n: number) => [(n / 1e6).toFixed(1), s.mb].join(' ');
  const card = [styles.card, { backgroundColor: c.surface, borderColor: c.line }];
  const label = [t.labelStrong, { color: c.muted }];
  return (
    <View style={styles.stack}>
      <View style={card}>
        <Text style={label}>{ui.themeHeading}</Text>
        <Segmented
          selected={prefs.themeMode}
          onSelect={prefs.setThemeMode}
          options={[
            { value: 'day', label: ui.themeDay },
            { value: 'night', label: ui.themeNight },
          ]}
        />
        <Text style={label}>{ui.languageHeading}</Text>
        <Segmented
          selected={prefs.language}
          onSelect={prefs.setLanguage}
          options={[
            { value: 'en', label: ui.languageEnglish },
            { value: 'fil', label: ui.languageFilipino },
          ]}
        />
      </View>
      <WatchRow card />
      <View style={card}>
        <View style={styles.row}>
          <Text style={[t.bodyStrong, styles.grow, { color: c.ink }]}>{s.memorySuggestions}</Text>
          <ThemedSwitch label={s.memorySuggestions} value={suggestOn} onValueChange={setSuggestOn} />
        </View>
        <Text style={[t.label, { color: c.muted }]}>{s.memorySuggestionsHint}</Text>
      </View>
      <View style={card}>
        <View style={styles.row}>
          <Text style={[t.heading, styles.grow, { color: c.ink }]}>{s.storage}</Text>
          <Text style={label}>{mb(bytes + maps)}</Text>
        </View>
        <View style={[styles.track, { backgroundColor: c.line }]}>
          <View style={{ flex: maps, backgroundColor: c.primary }} />
          <View style={{ flex: bytes, backgroundColor: c.gps }} />
        </View>
        <View style={styles.row}>
          {[
            [s.maps, mb(maps), c.primary],
            [s.memories, mb(bytes), c.gps],
          ].map(([name, size, color]) => (
            <View key={name} style={[styles.row, styles.grow]}>
              <View style={{ height: 8, width: 8, borderRadius: 4, backgroundColor: color }} />
              <Text style={label}>{[name, size].join(' ')}</Text>
            </View>
          ))}
        </View>
        {packs.length === 0 ? <Text style={[t.body, { color: c.muted }]}>{s.noPacks}</Text> : null}
        {packs.map((p) => {
          const used = active === p.id || interrupted === p.id;
          return (
            <View key={p.id} style={[styles.row, styles.line, { borderColor: c.line }]}>
              <View style={styles.grow}>
                <Text style={[t.bodyStrong, { color: c.ink }]}>{p.name}</Text>
                <Text style={label}>{mb(p.mapBytes)}</Text>
              </View>
              <Pressable disabled={used} accessibilityRole="button" hitSlop={10} onPress={() => confirm(p)}>
                <Text style={[t.labelStrong, { color: used ? c.muted : c.primary }]}>{used ? s.active : s.remove}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={card}>
        <Text style={label}>{s.demos}</Text>
        <View style={styles.row}>
          <Text style={[t.bodyStrong, styles.grow, { color: c.ink }]}>{ui.simulationHeading}</Text>
          <ThemedSwitch
            label={ui.simulationHeading}
            value={prefs.simulationMode}
            onValueChange={prefs.setSimulationMode}
          />
        </View>
        <Text style={[t.label, { color: c.muted }]}>{ui.simulationHint}</Text>
        {prefs.simulationMode && !active ? (
          <Text
            style={[t.labelStrong, { color: c.onButter, backgroundColor: c.butter, padding: 10, borderRadius: 10 }]}
          >
            {s.notice}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
