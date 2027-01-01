import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useStrings, useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles as t } from '../../theme/typography';
import { Action } from '../profile/parts';
import strings from './strings';
import { testWatch } from './watchLink';
import type { WatchStatus, WatchStep } from './watchState';

/** In the order they have to happen. */
const STEPS = ['none', 'no-app', 'away', 'linked'] as const satisfies readonly WatchStep[];

export function statusText(s: typeof strings.en, status: WatchStatus | null): string {
  if (!status) return s.checking;
  const text = { none: s.stepNone, 'no-app': s.stepNoApp, away: s.stepAway, linked: s.stepLinked }[status.step];
  return text.replace('{name}', status.name ?? s.someWatch);
}

/** What the watch is for, then the steps still to do, or the test once it is linked. */
export function WatchDetails({ status }: { status: WatchStatus | null }) {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const linked = status?.step === 'linked';
  const at = status ? STEPS.indexOf(status.step) : 0;
  const todo = [
    [s.pairTitle, s.pairBody],
    [s.installTitle, s.installBody],
    [s.nearTitle, s.nearBody],
  ];
  return (
    <View style={styles.stack}>
      <View
        accessibilityLiveRegion="polite"
        style={[
          styles.status,
          { backgroundColor: linked ? c.tint : status?.step === 'away' ? c.butter : c.page },
        ]}
      >
        <TahakIcon
          name="watch"
          size={26}
          color={linked ? c.onTint : status?.step === 'away' ? c.onButter : c.ink}
        />
        <Text
          style={[
            t.bodyStrong,
            styles.grow,
            { color: linked ? c.onTint : status?.step === 'away' ? c.onButter : c.ink },
          ]}
        >
          {statusText(s, status)}
        </Text>
      </View>
      <Text style={[t.body, { color: c.ink }]}>{s.intro}</Text>
      {linked ? (
        <WatchTest />
      ) : (
        <>
          {todo.map(([title, body], index) => {
            const done = index < at;
            const note = done ? s.done : body;
            return (
              <View key={title} style={styles.step} accessible accessibilityLabel={[title, note].join('. ')}>
                <View
                  style={[
                    styles.mark,
                    done
                      ? { backgroundColor: c.primary, borderColor: c.primary }
                      : { borderColor: index === at ? c.primary : c.line },
                  ]}
                >
                  {done ? (
                    <TahakIcon name="check" size={16} color={c.onPrimary} />
                  ) : (
                    <Text style={[t.labelStrong, { color: index === at ? c.ink : c.muted }]}>{index + 1}</Text>
                  )}
                </View>
                <View style={styles.grow}>
                  <Text style={[t.bodyStrong, { color: index === at ? c.ink : c.muted }]}>{title}</Text>
                  <Text style={[t.label, { color: c.muted }]}>{note}</Text>
                </View>
              </View>
            );
          })}
          <Text style={[t.label, { color: c.muted }]}>{[s.waiting, s.works].join(' ')}</Text>
        </>
      )}
    </View>
  );
}

function WatchTest() {
  const { colors: c } = useTheme();
  const s = useStrings(strings);
  const [result, setResult] = useState<'idle' | 'waiting' | 'ok' | 'failed'>('idle');
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const run = async () => {
    setResult('waiting');
    const answered = await testWatch();
    if (live.current) setResult(answered ? 'ok' : 'failed');
  };
  const waiting = result === 'waiting';
  const answer = { idle: null, waiting: null, ok: s.testOk, failed: s.testFailed }[result];
  return (
    <>
      <Text style={[t.label, { color: c.muted }]}>{s.keepOpen}</Text>
      {answer ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            t.labelStrong,
            styles.result,
            result === 'ok'
              ? { backgroundColor: c.tint, color: c.onTint }
              : { backgroundColor: c.butter, color: c.onButter },
          ]}
        >
          {answer}
        </Text>
      ) : null}
      <Action
        label={waiting ? s.testing : s.test}
        disabled={waiting}
        press={() => void run()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  grow: { flex: 1, gap: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14 },
  step: { flexDirection: 'row', gap: 12 },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  result: { padding: 10, borderRadius: 10, overflow: 'hidden' },
});
