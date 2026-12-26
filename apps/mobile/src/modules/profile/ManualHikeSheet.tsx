import { useMemo, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useStrings, useTheme } from '../../settings/preferences';
import { Segmented } from '../../shell/SettingsSheet';
import { textStyles as t } from '../../theme/typography';
import type { Mountain } from '../destination-pack';
import { localDate, validDate, type ManualHike } from './manualHikeStore';
import { manualHikes } from './profileStore';
import { Action, Sheet, styles } from './parts';
import strings from './strings';

export function ManualHikeSheet({
  mountains,
  initial,
  onClose,
  active,
}: {
  active: boolean;
  mountains: Mountain[];
  initial: Mountain | null;
  onClose: () => void;
}) {
  const s = useStrings(strings);
  const { colors: c } = useTheme();
  const [selected, select] = useState(initial);
  const [date, setDate] = useState(localDate());
  const [outcome, setOutcome] = useState<ManualHike['outcome']>('summit_reached');
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [limit, setLimit] = useState(15);
  const matches = useMemo(() => {
    const normalize = (text: string) =>
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\b(?:mount|mt)\b\.?/g, 'mt');
    const words = normalize(query).trim().split(/\s+/);
    return mountains.filter((m) => {
      const haystack = normalize([m.name, ...m.altNames, m.municipality, m.province, m.region].join(' '));
      return words.every((w) => haystack.includes(w));
    });
  }, [mountains, query]);
  const save = async () => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      await manualHikes.add({ mountainId: selected.id, name: selected.name, date, outcome, note });
      onClose();
    } catch {
      setSaving(false);
      Alert.alert(s.failed);
    }
  };
  const input = [t.body, styles.input, { borderColor: c.line, color: c.ink }];
  return (
    <Sheet title={s.log} onClose={onClose}>
      {!selected ? (
        <>
          <TextInput
            autoFocus
            value={query}
            onChangeText={(v) => {
              setLimit(15);
              setQuery(v);
            }}
            placeholder={s.search}
            placeholderTextColor={c.muted}
            style={input}
          />
          {matches.slice(0, limit).map((m) => (
            <Pressable key={m.id} onPress={() => select(m)} style={[styles.line, { borderColor: c.line }]}>
              <Text style={[t.bodyStrong, { color: c.ink }]}>{m.name}</Text>
              <Text style={[t.label, { color: c.muted }]}>
                {[m.municipality, m.province, m.region].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
          ))}
          {matches.length > limit ? (
            <Action label={s.more} secondary press={() => setLimit(limit + 30)} />
          ) : matches.length === 0 ? (
            <Text style={[t.body, { color: c.muted }]}>{s.noMatch}</Text>
          ) : null}
        </>
      ) : (
        <>
          <View style={styles.row}>
            <Text style={[t.heading, styles.grow, { color: c.ink }]}>{selected.name}</Text>
            <Pressable onPress={() => select(null)} hitSlop={10}>
              <Text style={[t.bodyStrong, { color: c.primary }]}>{s.change}</Text>
            </Pressable>
          </View>
          <Text style={[t.labelStrong, { color: c.muted }]}>{s.date}</Text>
          <TextInput
            value={date}
            accessibilityLabel={s.date}
            onChangeText={setDate}
            style={input}
            maxLength={10}
            autoCorrect={false}
          />
          {!validDate(date) ? <Text style={[t.labelStrong, { color: c.muted }]}>{s.invalid}</Text> : null}
          <Text style={[t.labelStrong, { color: c.muted }]}>{s.outcome}</Text>
          <Segmented<ManualHike['outcome']>
            options={[
              { label: s.summit, value: 'summit_reached' },
              { label: s.partial, value: 'ended_partway' },
            ]}
            selected={outcome}
            onSelect={setOutcome}
          />
          <TextInput
            multiline
            value={note}
            maxLength={500}
            onChangeText={setNote}
            style={input}
            placeholder={s.note}
            placeholderTextColor={c.muted}
          />
          <Text style={[t.label, { color: c.muted }]}>{active ? s.noGps : s.noTrack}</Text>
          <Action label={s.save} press={() => void save()} disabled={saving || !validDate(date)} />
        </>
      )}
    </Sheet>
  );
}
