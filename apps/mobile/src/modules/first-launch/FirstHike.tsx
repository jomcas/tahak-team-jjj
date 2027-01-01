import { useState, useEffect, useRef, useSyncExternalStore, type ComponentProps } from 'react';
import {
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, usePreferences, useStrings } from '../../settings/preferences';
import { textStyles as type } from '../../theme/typography';
import { DestinationList, useExploreDirectory } from '../explore/DestinationList';
import { DownloadPanel } from '../explore/DestinationScreen';
import { fill, formatBytes, formatDate, formatKm } from '../explore/format';
import { mountainPlaceLabel } from '../explore/mountainQuery';
import exploreStrings from '../explore/strings';
import { Ridge } from '../explore/TrailArt';
import {
  downloadPack,
  getDownloadState,
  getPack,
  localizedPlaceName,
  subscribe,
  type DestinationPack,
} from '../destination-pack';
import { formatBytes as formatModelBytes, ModelDownloadCard, useModelState } from '../assistant-model';
import offlineStrings from '../../i18n/offline.strings';
import { useConnectivity } from '../../shell/connectivity';
import { NeedsInternetCard } from '../../shell/offline';
import { useAttempt } from '../../shell/offline/useAttempt';
import { requestMap } from '../hike/hikeStore';
import { canLinkWatch, WatchRow } from '../watch';
import { TahakIcon } from '../../theme/TahakIcon';
import { Action, column, Copy, dayLabel, Enter, Heading, Steps, useMotion } from './TourUI';
import { Practice } from './Practice';
import { availableTrails, planTrail, type Plan } from './plan';
import { writePlan } from './planStore';
import strings from './strings';

type Stage = 'welcome' | 'choose' | 'plan' | 'offline' | 'practice' | 'saved';
const stages: Stage[] = ['welcome', 'choose', 'plan', 'offline', 'practice', 'saved'];
type Props = { initial?: Plan | null; onClose: (tab: 'explore' | 'hike') => void };

/** Get ready without internet: one card for the map and the Assistant instead of two. */
function SetupNeedsInternet(props: ComponentProps<typeof DownloadPanel>) {
  const { destination, onDownloaded } = props;
  const off = useStrings(offlineStrings);
  const { offline } = useConnectivity();
  const [attempt, setAttempt] = useAttempt(offline);
  const model = useModelState();
  const state = useSyncExternalStore(subscribe, () => getDownloadState(destination.id));
  const downloading = state.status === 'downloading';
  const trying = attempt !== null && downloading && state.progress.bytesDone <= attempt;
  if (downloading && !trying) return <DownloadPanel {...props} />;
  return (
    <NeedsInternetCard
      title={fill(off.bothNeed, {
        map: formatBytes(destination.mapBytes),
        assistant: formatModelBytes(model.bytesTotal),
      })}
      detail={off.setupLater}
      trying={trying}
      tried={attempt !== null && state.status === 'error'}
      onTry={() => {
        setAttempt(0);
        downloadPack(destination).then(onDownloaded, () => undefined /* shown from the state */);
      }}
    />
  );
}

export function FirstHike({ initial, onClose }: Props) {
  const { colors: c } = useTheme(),
    s = useStrings(strings),
    ex = useStrings(exploreStrings),
    off = useStrings(offlineStrings);
  const { offline } = useConnectivity();
  const assistantReady = useModelState().status === 'ready';
  const { language, setLanguage } = usePreferences();
  const motion = useMotion();
  const source = useExploreDirectory();
  const entries = source.directory?.entries ?? [];
  const [stage, setStage] = useState<Stage>(initial ? 'saved' : 'welcome');
  const [id, select] = useState(initial?.mountainId);
  const [trailId, pick] = useState(initial?.trailId);
  const [date, setDate] = useState(initial?.date ?? null);
  const [group, setGroup] = useState(initial?.group ?? false);
  const [saved, setSaved] = useState(initial ?? null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pack, setPack] = useState<DestinationPack | null>(null);
  const entry = entries.find((e) => e.mountain.id === id);
  const trails = availableTrails(entry);
  const trail = stage === 'saved' ? planTrail(entry, saved) : trails.find((t) => t.id === trailId);
  const destination = entry?.destination;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height && width >= 560;
  const short = height < 480;
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const closing = useRef(false);
  const dismiss = (tab: 'explore' | 'hike' = 'explore') => {
    if (!closing.current) {
      closing.current = true;
      onClose(tab);
    }
  };
  const practiceBack = useRef<(() => boolean) | null>(null);
  const back = () => {
    if (stage === 'practice') {
      if (!practiceBack.current?.()) setStage(saved && trail ? 'saved' : 'choose');
      return;
    }
    if (stage === 'saved' || stage === 'welcome') dismiss();
    else setStage(stages[stages.indexOf(stage) - 1]);
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  });
  const destId = destination?.id;
  useEffect(() => {
    let live = true;
    if (destId)
      void getPack(destId)
        .then((p) => {
          if (live) setPack(p);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [destId, entry?.downloaded]);
  const active = pack?.destination.id === destId ? pack : null;
  const bothWait = stage === 'offline' && offline && !active && !assistantReady;
  async function save(next: Stage) {
    if (!entry || !trail || busy) return;
    setBusy(true);
    setError(false);
    const plan = { mountainId: entry.mountain.id, trailId: trail.id, group, date };
    try {
      await writePlan(plan);
      setSaved(plan);
      setStage(next);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const [dates] = useState(() =>
    Array.from({ length: 90 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      return formatDate(d.toISOString());
    }),
  );
  const ready = !!trail && !!active?.trails.some((t) => t.id === trail.id);
  const status = entry && (
    <Copy>
      {entry.mountain.status === 'closed'
        ? ex.statusClosedTitle
        : entry.mountain.status === 'unclear'
          ? ex.statusUnclearTitle
          : ex.statusNotConfirmed}
    </Copy>
  );
  const place = entry && mountainPlaceLabel(entry.mountain, entry.destination);
  const choice = entry && (
    <>
      <View style={{ gap: 2 }}>
        <Copy title>{entry.mountain.name}</Copy>
        <Copy>{place}</Copy>
      </View>
      {stage === 'plan' && trail && <Ridge trail={trail} wide />}
      {status}
    </>
  );
  const summary = entry && trail && (
    <View
      style={{
        backgroundColor: c.surface,
        borderColor: c.line,
        borderWidth: 1,
        borderRadius: 16,
        padding: 14,
        gap: 8,
      }}
    >
      <View>
        <Text style={[type.heading, { color: c.ink }]}>{entry.mountain.name}</Text>
        <Text style={[type.label, { color: c.muted }]}>{place}</Text>
      </View>
      <Ridge trail={trail} wide />
      <Text style={[type.bodyStrong, { color: c.ink }]}>
        {[localizedPlaceName(trail, language), group ? s.group : s.solo, date && dayLabel(date, language)]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </View>
  );
  // Each button sits beside its neighbor when there is room and stacks when there is not.
  const cell = { flexGrow: 1, flexShrink: 1, flexBasis: 200 } as const;
  const actions =
    stage === 'plan' && trail ? (
      <View style={cell}>
        <Action label={s.continue} icon="next" onPress={() => setStage('offline')} />
      </View>
    ) : stage === 'offline' && trail ? (
      <>
        <View style={cell}>
          <Action
            label={offline && !(active && assistantReady) ? off.setupSave : s.save}
            disabled={busy} onPress={() => void save('practice')} />
        </View>
        <View style={cell}>
          <Action label={s.later} quiet disabled={busy} onPress={() => void save('saved')} />
        </View>
      </>
    ) : stage === 'saved' ? (
      <View style={cell}>
        <Action label={s.finishApp} quiet onPress={() => dismiss()} />
      </View>
    ) : null;
  const large = width >= 360 && height >= 700;
  const art = (
    <>
      <Image
        source={require('../../../assets/tour-welcome.png')}
        resizeMode="cover"
        style={{ position: 'absolute', width: '100%', height: '100%' }}
      />
      <View
        style={{
          marginTop: insets.top + 12,
          paddingLeft: 22 + insets.left,
          paddingRight: landscape ? 22 : 22 + insets.right,
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Image
          source={require('../../../assets/tahak-wordmark-day.png')}
          resizeMode="contain"
          style={{ width: 108, height: 32 }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setLanguage(language === 'en' ? 'fil' : 'en')}
          style={{
            borderRadius: 24,
            minHeight: 48,
            paddingHorizontal: 16,
            justifyContent: 'center',
            backgroundColor: c.surface,
          }}
        >
          <Text style={[type.bodyStrong, { color: c.ink }]}>
            {language === 'en' ? strings.en.languageFilipino : strings.fil.languageEnglish}
          </Text>
        </Pressable>
      </View>
    </>
  );
  const pitch = (
    <View style={[column, { gap: 14 }]}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={[type.title, { color: c.primary }, large ? { fontSize: 44, lineHeight: 46 } : { fontSize: 36, lineHeight: 38 }]}
      >
        {s.welcome}
      </Text>
      <Copy>{s.intro}</Copy>
      <Action label={s.plan} icon="next" onPress={() => setStage('choose')} />
      <Action quiet label={s.skip} onPress={() => dismiss()} />
    </View>
  );
  const welcome = landscape ? (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ flex: 1, overflow: 'hidden' }}>{art}</View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingTop: insets.top + 16,
          paddingBottom: 16,
          paddingLeft: 24,
          paddingRight: 24 + insets.right,
        }}
      >
        {pitch}
      </ScrollView>
    </View>
  ) : (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <StatusBar style="dark" />
      {/* A share of the window, so both buttons stay above the fold on short phones. */}
      <View style={{ minHeight: Math.min(290, Math.max(170, height * 0.3)), flexGrow: 1 }}>{art}</View>
      <View
        style={{
          marginTop: -22,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          padding: 23,
          paddingBottom: 12,
          backgroundColor: c.page,
        }}
      >
        {pitch}
      </View>
    </ScrollView>
  );
  const chooseIntro = (
    <View style={[column, { paddingHorizontal: 16, gap: 4 }]}>
      <Copy title>{s.choose}</Copy>
      <Copy>
        {fill(s.search, {
          all: entries.length.toLocaleString('en-US'),
          count: entries.filter((e) => availableTrails(e).length).length,
        })}
      </Copy>
    </View>
  );
  const practiceOnly = (
    <Action
      quiet
      label={s.practiceOnly}
      onPress={() => {
        select(undefined);
        pick(undefined);
        setStage('practice');
      }}
    />
  );
  const unavailable = (
    <>
      <Copy>{entry?.mountain.level === 'trail' ? s.unavailable : s.noTrail}</Copy>
      <Action label={s.choose} onPress={() => setStage('choose')} />
    </>
  );
  const content =
    stage === 'welcome' ? (
      welcome
    ) : stage === 'choose' ? (
      <View style={{ flex: 1, gap: 7 }}>
        {/* The keyboard or a short window would leave the results no room. */}
        {!short && !typing && chooseIntro}
        <DestinationList
          fullDirectory
          header={
            short && !typing ? (
              <View style={{ gap: 8, marginHorizontal: -16 }}>
                {chooseIntro}
                <View style={{ paddingHorizontal: 16 }}>{practiceOnly}</View>
              </View>
            ) : null
          }
          first={false}
          source={source}
          onOpen={(e) => {
            Keyboard.dismiss();
            setPack(null);
            select(e.mountain.id);
            pick(availableTrails(e)[0]?.id);
            setError(false);
            setStage('plan');
          }}
        />
        {!short && !typing && <View style={[column, { paddingHorizontal: 16 }]}>{practiceOnly}</View>}
      </View>
    ) : stage === 'practice' ? (
      <View style={[column, { flex: 1 }]}>
        <Practice
          backRef={practiceBack}
          trailLabel={trail ? localizedPlaceName(trail, language) : undefined}
          onDone={() => {
            if (trail && saved) setStage('saved');
            else dismiss();
          }}
        />
      </View>
    ) : (
      <>
        <ScrollView contentContainerStyle={[column, { paddingHorizontal: 16, paddingVertical: 10, gap: 14 }]}>
          {stage === 'saved' && <Copy title>{s.saved}</Copy>}
          {stage === 'offline' && <Copy title>{s.offline}</Copy>}
          {!source.directory ? (
            <Copy>{ex.loading}</Copy>
          ) : (
            <>
              {(stage === 'plan' || !trail || !destination) && choice}
              {stage === 'plan' && trails.length > 0 ? (
                <>
                  <Heading>{ex.chooseTrail}</Heading>
                  {trails.map((t) => (
                    <Action
                      key={t.id}
                      quiet
                      selected={trailId === t.id}
                      label={localizedPlaceName(t, language)}
                      detail={[
                        fill(ex.oneWay, { km: formatKm(t.distanceM) }),
                        t.ascentM == null ? '' : fill(ex.climb, { m: t.ascentM.toLocaleString('en-US') }),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      onPress={() => pick(t.id)}
                    />
                  ))}
                  <Heading>{s.when}</Heading>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginHorizontal: -16 }}
                    contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
                  >
                    {[null, ...dates].map((d) => (
                      <Action
                        quiet
                        key={d ?? 'open'}
                        selected={d === date}
                        label={d ? dayLabel(d, language) : s.open}
                        onPress={() => setDate(d)}
                      />
                    ))}
                  </ScrollView>
                  <Heading>{s.mode}</Heading>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {[false, true].map((v) => (
                      <View key={String(v)} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}>
                        <Action
                          quiet
                          label={v ? s.group : s.solo}
                          selected={v === group}
                          onPress={() => setGroup(v)}
                        />
                      </View>
                    ))}
                  </View>
                </>
              ) : !trail || !destination ? (
                <>
                  {entry?.mountain.published.map((f) => (
                    <Copy key={f.url}>{[f.title, f.jumpOffText].filter(Boolean).join(' · ')}</Copy>
                  ))}
                  {unavailable}
                </>
              ) : (
                <>
                  {stage === 'offline' ? <Copy>{s.offlineBody}</Copy> : <Copy>{ready ? s.ready : s.needsMap}</Copy>}
                  {summary}
                  {status}
                  {bothWait ? (
                    <SetupNeedsInternet
                      key={destination.id}
                      destination={destination}
                      pack={active}
                      onDownloaded={setPack}
                      colors={c}
                      s={ex}
                    />
                  ) : (
                    <DownloadPanel
                      key={destination.id}
                      destination={destination}
                      pack={active}
                      onDownloaded={setPack}
                      colors={c}
                      s={ex}
                    />
                  )}
                  {bothWait ? null : stage === 'offline' ? (
                    <>
                      <Heading>{s.assistant}</Heading>
                      <ModelDownloadCard about />
                    </>
                  ) : (
                    <>
                      {ready && (
                        <Action
                          icon="map"
                          label={s.map}
                          onPress={() => {
                            requestMap({
                              destinationId: destination.id,
                              trailId: trail.id,
                              mode: group ? 'group' : 'solo',
                              start: false,
                            });
                            dismiss('hike');
                          }}
                        />
                      )}
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}>
                          <Action label={s.edit} quiet onPress={() => setStage('plan')} />
                        </View>
                        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}>
                          <Action label={s.replay} quiet onPress={() => setStage('practice')} />
                        </View>
                      </View>
                    </>
                  )}
                  {/* Needs no internet, so it also shows while the downloads above have to wait. */}
                  {stage === 'offline' && canLinkWatch ? (
                    <>
                      <Heading>{s.watch}</Heading>
                      <Copy>{s.watchBody}</Copy>
                      <WatchRow card />
                    </>
                  ) : null}
                </>
              )}
            </>
          )}
          {stage === 'saved' && (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                void writePlan(null).then(
                  () => dismiss(),
                  () => setError(true),
                )
              }
              style={{ alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}
            >
              <Text style={[type.bodyStrong, { color: c.muted, textDecorationLine: 'underline' }]}>{s.remove}</Text>
            </Pressable>
          )}
        </ScrollView>
        {(actions || error) && (
          <View style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }}>
            <View style={[column, { paddingHorizontal: 16, gap: 8 }]}>
              {error && (
                <View
                  accessibilityLiveRegion="polite"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    padding: 10,
                    borderRadius: 12,
                    backgroundColor: c.butter,
                  }}
                >
                  <TahakIcon name="alert" size={18} color={c.onButter} />
                  <Text style={[type.bodyStrong, { flex: 1, color: c.onButter }]}>{s.error}</Text>
                </View>
              )}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{actions}</View>
            </View>
          </View>
        )}
      </>
    );
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.page,
        paddingTop: stage === 'welcome' ? 0 : insets.top + 6,
        paddingBottom: Math.max(10, insets.bottom),
        paddingLeft: stage === 'welcome' ? 0 : insets.left,
        paddingRight: stage === 'welcome' ? 0 : insets.right,
      }}
    >
      {stage !== 'welcome' && (
        <View style={[column, { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 }]}>
          <Pressable accessibilityRole="button" onPress={back} style={{ paddingVertical: 14, minWidth: 44 }}>
            <Text maxFontSizeMultiplier={1.5} style={[type.bodyStrong, { color: c.ink }]}>{s.back}</Text>
          </Pressable>
          <Steps at={stages.indexOf(stage)} count={stages.length} />
          {/* The planned summary has its own Done button below. */}
          {stage !== 'saved' && (
            <Pressable
              accessibilityRole="button"
              onPress={() => dismiss()}
              style={{ paddingVertical: 14, minWidth: 44, alignItems: 'flex-end' }}
            >
              <Text maxFontSizeMultiplier={1.5} style={[type.bodyStrong, { color: c.primary }]}>
                {s.exit}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      <Enter key={stage} enabled={motion}>
        {content}
      </Enter>
    </View>
  );
}
