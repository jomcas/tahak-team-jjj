import { useState, useSyncExternalStore } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme, useStrings } from '../../settings/preferences';
import offlineStrings from '../../i18n/offline.strings';
import { useConnectivity } from '../../shell/connectivity';
import { focusTab, findFirstHike } from '../../shell/navigation';
import { fill, NeedsInternetCard } from '../../shell/offline';
import { useAttempt } from '../../shell/offline/useAttempt';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as t } from '../../theme/typography';
import { formatBytes } from '../explore/format';
import {
  downloadPack,
  getDownloadState,
  getPack,
  subscribe,
  type Destination,
  type Mountain,
} from '../destination-pack';
import { PastHikeRow, MemoryCard, deleteHike, requestMap, type SavedHike } from '../hike';
import { isGps, type Awards } from '../stars';
import { localDate, type ManualHike } from './manualHikeStore';
import { manualHikes } from './profileStore';
import { Action, Sheet, styles } from './parts';
import strings from './strings';

type Entry = SavedHike | ManualHike;

/** The Hike is saved but its map was removed, and there is no internet to get it back. */
function ReplayNeedsInternet({ destination, onReady }: { destination?: Destination; onReady: () => void }) {
  const off = useStrings(offlineStrings);
  const { offline } = useConnectivity();
  const [attempt, setAttempt] = useAttempt(offline);
  const state = useSyncExternalStore(subscribe, () => (destination ? getDownloadState(destination.id) : null));
  return (
    <NeedsInternetCard
      title={
        destination ? fill(off.replayNeeds, { size: formatBytes(destination.mapBytes) }) : off.replayNeedsNoSize
      }
      detail={off.replayKept}
      trying={state?.status === 'downloading'}
      tried={attempt !== null && state?.status === 'error'}
      onTry={
        destination
          ? () => {
              setAttempt(0);
              downloadPack(destination).then(onReady, () => undefined /* shown from the state */);
            }
          : undefined
      }
    />
  );
}

export function Journal({
  hikes,
  earlier,
  mountains,
  awards,
  active,
  onAdd,
}: {
  hikes: SavedHike[];
  earlier: ManualHike[];
  mountains: readonly Mountain[];
  awards: Awards;
  active: boolean;
  onAdd: () => void;
}) {
  const s = useStrings(strings);
  const { colors: c } = useTheme();
  const { offline } = useConnectivity();
  const [selected, select] = useState<Entry | null>(null);
  /** The Hike whose replay needs a map that is no longer on the phone. */
  const [missing, setMissing] = useState<string | null>(null);
  const [memory, showMemory] = useState<SavedHike['memories'][number] | null>(null);
  const date = (h: Entry) => ('date' in h ? h.date : localDate(new Date(h.endedAtMs)));
  const rows = [...hikes, ...earlier].sort((a, b) => date(b).localeCompare(date(a)));
  const title = selected ? ('source' in selected ? selected.name : selected.destinationName) : s.details;
  const failed = () => Alert.alert(s.failed);
  const remove = async (h: Entry) => {
    if ('recording' in h) await deleteHike(h.id);
    else await manualHikes.remove(h.id);
    select(null);
  };
  const confirm = (h: Entry) =>
    Alert.alert(s.deleteTitle, 'recording' in h ? (active ? s.deleteActive : s.deleteBody) : s.deleteManual, [
      { text: s.cancel, style: 'cancel' },
      { text: s.delete, style: 'destructive', onPress: () => void remove(h).catch(failed) },
    ]);
  const replay = async (h: SavedHike) => {
    const pack = await getPack(h.destinationId);
    if (!pack) {
      if (offline) setMissing(h.id);
      else Alert.alert(s.missingPack);
      return;
    }
    select(null);
    requestMap({ destinationId: h.destinationId, trailId: h.trailId, start: false, replayId: h.id });
    focusTab('hike');
  };
  const badge = (h: Entry) => {
    const gps = 'recording' in h && isGps(h);
    const source = 'source' in h ? s.manual : gps ? s.gps : h.simulated ? s.simulation : s.legacy;
    const amount = Object.values(awards).find((a) => a.hikeId === h.id)?.value ?? 0;
    const ending = 'source' in h ? h.outcome : h.ending;
    return (
      <View style={[styles.row, { flexWrap: 'wrap', gap: 5, marginTop: 4 }]}>
        <Text
          style={[
            t.labelStrong,
            styles.pill,
            { backgroundColor: gps ? c.sky : c.page, color: gps ? c.onSky : c.muted },
          ]}
        >
          {source}
        </Text>
        {ending ? (
          <Text style={[t.label, { color: c.muted }]}>
            {ending === 'ended_partway' ? s.partial : ending === 'summit_and_back' ? s.complete : s.summit}
          </Text>
        ) : null}
        {!active ? (
          <View style={[styles.row, { gap: 3 }]}>
            <TahakIcon name="star" size={14} color={amount ? c.trail : c.muted} />
            <Text style={[t.labelStrong, { color: c.ink }]}>{amount}</Text>
          </View>
        ) : null}
      </View>
    );
  };
  return (
    <View style={styles.stack}>
      {rows.length === 0 ? (
        <View
          style={[
            styles.card,
            { backgroundColor: c.surface, borderColor: c.line, alignItems: 'center', paddingVertical: 24 },
          ]}
        >
          <TahakIcon name="mountain" size={40} color={c.onTint} />
          <Text style={[t.heading, { color: c.ink, textAlign: 'center' }]}>{s.empty}</Text>
          <Action label={s.find} press={findFirstHike} />
        </View>
      ) : (
        <View style={styles.row}>
          <Text style={[t.heading, styles.grow, { color: c.ink }]}>{s.past}</Text>
          <Text style={[t.labelStrong, { color: c.muted }]}>{rows.length}</Text>
        </View>
      )}
      <Action label={s.add} secondary press={onAdd} />
      {rows.map((h) =>
        'recording' in h ? (
          <PastHikeRow
            key={h.id}
            hike={h}
            detailsLabel={[s.details, h.destinationName, h.trailName, date(h)].join(' · ')}
            onReplay={select}
            badges={badge(h)}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            key={h.id}
            onPress={() => select(h)}
            style={[styles.row, styles.card, { borderColor: c.line }]}
          >
            <TahakIcon name="mountain" size={32} color={c.muted} />
            <View style={styles.grow}>
              <Text style={[t.bodyStrong, { color: c.ink }]}>{h.name}</Text>
              <Text style={[t.label, { color: c.muted }]}>{h.date}</Text>
              {badge(h)}
            </View>
            <TahakIcon name="next" color={c.muted} size={18} />
          </Pressable>
        ),
      )}
      {selected ? (
        <Sheet title={title} onClose={() => select(null)}>
          <Text style={[t.bodyStrong, { color: c.ink }]}>
            {['recording' in selected ? selected.trailName : null, date(selected)].filter(Boolean).join(' · ')}
          </Text>
          {badge(selected)}
          {'recording' in selected ? (
            <>
              <Text style={[t.body, { color: c.ink }]}>
                {[
                  (selected.recording.distanceM / 1000).toFixed(1),
                  s.km,
                  '·',
                  Math.round(selected.recording.elevationGainM),
                  s.elevation,
                ].join(' ')}
              </Text>
              {selected.memories.length ? (
                <>
                  <Text style={[t.heading, { color: c.ink }]}>{s.memories}</Text>
                  <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                    {selected.memories.map((m) => (
                      <Pressable key={m.id} accessibilityLabel={m.caption ?? s.memories} onPress={() => showMemory(m)}>
                        {m.thumbnailUri ? (
                          <Image source={{ uri: m.thumbnailUri }} style={{ width: 98, height: 98, borderRadius: 12 }} />
                        ) : (
                          <TahakIcon name="camera" size={40} color={c.muted} />
                        )}
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              ) : null}
              {active ? null : offline && missing === selected.id ? (
                <ReplayNeedsInternet
                  destination={
                    mountains.find((m) => m.destinationId === selected.destinationId)?.catalogDestination
                  }
                  onReady={() => void replay(selected).catch(failed)}
                />
              ) : (
                <Action label={s.replay} press={() => void replay(selected).catch(failed)} />
              )}
            </>
          ) : (
            <Text style={[t.body, { color: c.ink }]}>{selected.note || s.manual}</Text>
          )}
          <Action secondary label={s.delete} press={() => confirm(selected)} />
          {memory ? (
            <Modal transparent onRequestClose={() => showMemory(null)}>
              <View style={[styles.grow, { backgroundColor: c.scrim }]}>
                <MemoryCard memory={memory} topClearance={50} onClose={() => showMemory(null)} />
              </View>
            </Modal>
          ) : null}
        </Sheet>
      ) : null}
    </View>
  );
}
