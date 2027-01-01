import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useStrings, useTheme } from '../../settings/preferences';
import { useLocalSnapshot } from '../../settings/useLocalSnapshot';
import { OfflineStrip } from '../../shell/offline';
import { Segmented } from '../../shell/SettingsSheet';
import { TahakIcon, type TahakIconName } from '../../theme/TahakIcon';
import { textStyles as t } from '../../theme/typography';
import { readCachedMountains, type Mountain } from '../destination-pack';
import { hikeStore, useHikeHistory } from '../hike';
import { starsStore, progress } from '../stars';
import { manualRequest } from './manualRequest';
import { manualHikes, profileStore } from './profileStore';
import { ManualHikeSheet } from './ManualHikeSheet';
import { Journal } from './Journal';
import { Preferences } from './Preferences';
import { Action, Sheet, styles } from './parts';
import strings from './strings';

type Tab = 'hikes' | 'stars' | 'preferences';
type Stats = ReturnType<typeof progress>;
const milestones = [
  ['firstSummit', 'flag', 'summitHint'],
  ['goodCall', 'shield', 'safe'],
  ['beforeDark', 'sun', 'dayHint'],
  ['high', 'mountain', 'highHint'],
  ['cordillera', 'route', 'carHint'],
  ['islands', 'explore', 'islandHint'],
] as const satisfies readonly [keyof Stats['milestones'], TahakIconName, keyof typeof strings.en][];

function Stars({ stats }: { stats: Stats }) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const label = [t.label, { color: c.muted }];
  const visited = stats.regions.filter((r) => r.gps || r.manual).length;
  return (
    <View style={styles.stack}>
      <View style={styles.row}>
        <Text style={[t.heading, styles.grow, { color: c.ink }]}>{s.regions}</Text>
        <Text style={label}>{[visited, stats.regions.length].join(' / ')}</Text>
      </View>
      <Text style={label}>{s.regionKey}</Text>
      {stats.regions.map((r) => {
        const count = Math.max(r.count, r.gps + r.manual, 1);
        return (
          <View key={r.name} style={{ gap: 5 }}>
            <View style={styles.row}>
              <Text style={[t.labelStrong, styles.grow, { color: c.ink }]}>{r.name}</Text>
              <Text style={label}>
                {[r.gps, s.gpsCount, r.manual ? '· ' + r.manual + ' ' + s.manualCount : null].filter(Boolean).join(' ')}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: c.tint }]}>
              <View style={{ backgroundColor: c.trail, width: `${(100 * r.gps) / count}%` }} />
              {r.manual ? (
                <View
                  style={{
                    borderWidth: 1,
                    borderRadius: 4,
                    borderColor: c.onTint,
                    width: `${(100 * r.manual) / count}%`,
                  }}
                />
              ) : null}
            </View>
          </View>
        );
      })}
      <Text style={[t.heading, { color: c.ink }]}>{s.milestones}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {milestones.map(([key, icon, hint]) => {
          const earned = stats.milestones[key];
          return (
            <View
              key={key}
              style={[
                styles.card,
                {
                  flexGrow: 1,
                  flexBasis: '46%',
                  backgroundColor: earned ? c.tint : c.surface,
                  borderColor: c.line,
                  gap: 5,
                },
              ]}
            >
              <View style={styles.row}>
                <TahakIcon name={icon} color={earned ? c.onTint : c.muted} size={23} />
                {earned ? <Text style={[t.labelStrong, { color: c.onTint }]}>{s.earned}</Text> : null}
              </View>
              <Text style={[t.bodyStrong, { color: c.ink }]}>{s[key]}</Text>
              <Text style={label}>{s[hint]}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function ProfileScreen() {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const focused = useIsFocused();
  const { hike } = useSyncExternalStore(hikeStore.subscribe, hikeStore.getSnapshot);
  const requested = useSyncExternalStore(manualRequest.subscribe, manualRequest.getSnapshot);
  const { hikes, loaded } = useHikeHistory();
  const nickname = useLocalSnapshot(profileStore);
  const earlier = useLocalSnapshot(manualHikes);
  const awards = useLocalSnapshot(starsStore);
  const [mountains, setMountains] = useState<Mountain[]>([]);
  const [tab, setTab] = useState<Tab>('hikes');
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [explain, setExplain] = useState(false);
  useEffect(() => {
    let live = true;
    if (focused)
      void readCachedMountains().then((rows) => {
        if (live) setMountains(rows);
      });
    return () => {
      live = false;
    };
  }, [focused]);
  const stats = useMemo(() => progress(awards, hikes, mountains, earlier), [awards, hikes, mountains, earlier]);
  const active = !!hike;
  const current = requested || (active && tab === 'stars') ? 'hikes' : tab;
  const name = nickname || s.hiker;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join('')
    .toUpperCase();
  const ink = { color: c.ink },
    muted = { color: c.muted };
  const saveName = async () => {
    try {
      await profileStore.update(() => edit?.trim() ?? '');
      setEdit(null);
    } catch {
      Alert.alert(s.failed);
    }
  };
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      <OfflineStrip quiet />
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.edit}
            onPress={() => setEdit(nickname)}
            style={[styles.row, styles.grow]}
          >
            <View
              style={{
                width: 52,
                height: 52,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 26,
                backgroundColor: c.tint,
              }}
            >
              {nickname ? (
                <Text style={[t.heading, { color: c.onTint }]}>{initials}</Text>
              ) : (
                <TahakIcon name="profile" color={c.onTint} size={29} />
              )}
            </View>
            <View style={styles.grow}>
              <View style={styles.row}>
                <Text numberOfLines={1} style={[t.heading, ink, { flexShrink: 1 }]}>
                  {name}
                </Text>
                <TahakIcon name="next" size={14} color={c.muted} />
              </View>
              {!active ? (
                <Text style={[t.labelStrong, styles.pill, { backgroundColor: c.tint, color: c.onTint }]}>
                  {s[stats.rank]}
                </Text>
              ) : null}
            </View>
          </Pressable>
          {!active ? (
            <View style={{ alignItems: 'flex-end' }}>
              <View style={styles.row}>
                <TahakIcon name="star" size={25} color={c.trail} />
                <Text style={[t.number, ink]}>{stats.total}</Text>
              </View>
              <Text style={[t.labelStrong, muted]}>{s.starsName}</Text>
            </View>
          ) : null}
        </View>
        {!active ? (
          <>
            <View style={[styles.track, { backgroundColor: c.tint }]}>
              <View
                style={{ backgroundColor: c.trail, width: `${stats.next ? (100 * stats.total) / stats.next : 100}%` }}
              />
            </View>
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              <Pressable
                hitSlop={8}
                accessibilityRole="button"
                onPress={() => setExplain(true)}
                style={[styles.row, { flexGrow: 1 }]}
              >
                <Text style={[t.labelStrong, { color: c.primary }]}>{s.how}</Text>
                <TahakIcon name="next" size={13} color={c.primary} />
              </Pressable>
              {stats.next ? (
                <Text style={[t.label, muted]}>{[s[stats.nextRank], stats.total + '/' + stats.next].join(' · ')}</Text>
              ) : null}
            </View>
          </>
        ) : null}
        <Text style={[t.label, muted]}>{s.local}</Text>
      </View>
      {stats.hikes || stats.peaks ? (
        <View style={styles.row}>
          {[
            [s.peaks, stats.peaks],
            [s.distance, (stats.distanceM / 1000).toFixed(1)],
            [s.gain, Math.round(stats.gainM).toLocaleString('en-US')],
          ].map(([label, value]) => (
            <View key={label} style={[styles.grow, { alignItems: 'center' }]}>
              <Text adjustsFontSizeToFit numberOfLines={1} style={[t.number, ink]}>
                {value}
              </Text>
              <Text style={[t.label, muted]}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Segmented<Tab>
        options={(active ? (['hikes', 'preferences'] as const) : (['hikes', 'stars', 'preferences'] as const)).map(
          (value) => ({ value, label: s[value] }),
        )}
        selected={current}
        onSelect={setTab}
      />
      {current === 'preferences' ? (
        <Preferences active={hike?.destinationId} />
      ) : current === 'stars' ? (
        <Stars stats={stats} />
      ) : loaded ? (
        <Journal
          hikes={hikes}
          earlier={earlier}
          mountains={mountains}
          active={active}
          awards={awards}
          onAdd={() => setAdding(true)}
        />
      ) : null}
      {focused && (adding || requested) ? (
        <ManualHikeSheet
          active={active}
          mountains={mountains}
          initial={requested}
          onClose={() => {
            manualRequest.set(null);
            setAdding(false);
            setTab('hikes');
          }}
        />
      ) : null}
      {explain && !active ? (
        <Sheet title={s.how} onClose={() => setExplain(false)}>
          <Text style={[t.body, ink]}>{s.explainer}</Text>
        </Sheet>
      ) : null}
      {edit !== null ? (
        <Sheet title={s.edit} onClose={() => setEdit(null)}>
          <TextInput
            value={edit}
            autoFocus
            maxLength={30}
            placeholder={s.nickname}
            placeholderTextColor={c.muted}
            onChangeText={setEdit}
            style={[styles.input, t.body, ink, { borderColor: c.line }]}
          />
          <Action label={s.save} press={() => void saveName()} />
        </Sheet>
      ) : null}
    </ScrollView>
  );
}
