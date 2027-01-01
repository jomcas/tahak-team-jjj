import { Pressable, StyleSheet, Text, View } from 'react-native';

import offlineStrings from '../../i18n/offline.strings';
import { useStrings, useTheme } from '../../settings/preferences';
import { useConnectivity } from '../../shell/connectivity';
// Not shell/offline's index: its strip reads this module, which would be an import cycle.
import { NeedsInternetCard } from '../../shell/offline/NeedsInternetCard';
import { useAttempt } from '../../shell/offline/useAttempt';
import { TahakIcon, type TahakIconName } from '../../theme/TahakIcon';
import { textStyles } from '../../theme/typography';
import type { ModelState, ModelStatus } from './downloader';
import { fill, formatBytes, percent } from './format';
import { getModelSource, pauseDownload, startDownload, useModelState } from './store';
import strings from './strings';

type Strings = Record<keyof (typeof strings)['en'], string>;

const ICONS: Record<ModelStatus, TahakIconName> = {
  missing: 'ask',
  downloading: 'download',
  paused: 'download',
  error: 'alert',
  ready: 'saved',
};

function statusLine(s: Strings, state: ModelState): string {
  switch (state.status) {
    case 'missing':
      return fill(s.sizeNote, { size: formatBytes(state.bytesTotal) });
    case 'downloading':
      return s.statusDownloading;
    case 'paused':
      return s.statusPaused;
    case 'error':
      return s.statusError;
    case 'ready':
      return s.statusReady;
  }
}

function noteFor(s: Strings, state: ModelState): string | null {
  switch (state.status) {
    case 'missing':
      return fill(s.spaceNote, { size: formatBytes(state.bytesTotal) });
    case 'downloading':
      return s.keepsRunning;
    case 'paused':
      return s.pausedNote;
    case 'error':
      return s.errorNote;
    case 'ready':
      return null;
  }
}

function buttonFor(s: Strings, state: ModelState): { label: string; onPress: () => void; quiet?: boolean } | null {
  switch (state.status) {
    case 'missing':
      return { label: fill(s.download, { size: formatBytes(state.bytesTotal) }), onPress: startDownload };
    case 'downloading':
      return { label: s.pause, onPress: pauseDownload, quiet: true };
    case 'paused':
      return { label: s.resume, onPress: startDownload };
    case 'error':
      return { label: s.retryNow, onPress: startDownload };
    case 'ready':
      return null;
  }
}

/**
 * The model download: size, Wi-Fi advice, progress once there is any, and one button
 * (download, pause, resume or retry). Without internet, a download that hasn't started or was cut
 * off says so instead, and continues by itself later. Used by the first-hike tour and by <ModelGate>.
 */
export function ModelDownloadCard({ about = false }: { about?: boolean }) {
  const { colors } = useTheme();
  const s = useStrings(strings);
  const off = useStrings(offlineStrings);
  const { offline } = useConnectivity();
  const [attempt, setAttempt] = useAttempt(offline);
  const state = useModelState();
  const button = buttonFor(s, state);
  const note = noteFor(s, state);
  const done = percent(state.bytesDone, state.bytesTotal);
  const failed = state.status === 'error';
  const muted = { color: colors.muted };

  const trying = attempt !== null && state.status === 'downloading' && state.bytesDone <= attempt;
  const waits = state.status === 'missing' || (state.status === 'error' && state.retryable) || trying;
  if (offline && waits) {
    const started = state.bytesDone > 0;
    return (
      <NeedsInternetCard
        title={started ? fill(off.assistantWaiting, { percent: done }) : off.assistantNeeds}
        detail={
          started ? off.assistantContinues : fill(off.assistantAfter, { size: formatBytes(state.bytesTotal) })
        }
        percent={started ? done : undefined}
        trying={trying}
        tried={attempt !== null && state.status === 'error'}
        onTry={() => {
          setAttempt(state.bytesDone);
          startDownload();
        }}
      />
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {getModelSource() === 'test' ? (
        <Text style={[textStyles.labelStrong, { color: colors.onButter, backgroundColor: colors.butter }, styles.badge]}>
          {s.testSource}
        </Text>
      ) : null}
      <View style={styles.header}>
        <View style={[styles.tile, { backgroundColor: failed ? colors.butter : colors.tint }]}>
          <TahakIcon name={ICONS[state.status]} size={22} color={failed ? colors.onButter : colors.onTint} />
        </View>
        <View style={styles.grow}>
          <Text style={[textStyles.heading, { color: colors.ink }]}>{s.cardTitle}</Text>
          {/* Read out when the state changes, not on every progress update. */}
          <Text accessibilityLiveRegion="polite" style={[textStyles.body, muted]}>
            {statusLine(s, state)}
          </Text>
        </View>
      </View>
      {about ? <Text style={[textStyles.body, muted]}>{s.cardAbout}</Text> : null}
      {state.status === 'missing' || state.status === 'ready' ? null : (
        <View style={styles.progress}>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={s.progressLabel}
            accessibilityValue={{ min: 0, max: 100, now: done }}
            style={[styles.track, { backgroundColor: colors.tint }]}
          >
            <View style={[styles.fill, { width: `${done}%`, backgroundColor: colors.trail }]} />
          </View>
          <Text style={[textStyles.labelStrong, styles.tabular, { color: colors.ink }]}>
            {fill(s.progress, {
              done: formatBytes(state.bytesDone),
              total: formatBytes(state.bytesTotal),
              percent: done,
            })}
          </Text>
        </View>
      )}
      {note ? <Text style={[textStyles.label, muted]}>{note}</Text> : null}
      {failed ? <Text style={[textStyles.label, muted]}>{fill(s.errorDetail, { message: state.message })}</Text> : null}
      {button ? (
        <Pressable
          accessibilityRole="button"
          onPress={button.onPress}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: button.quiet ? colors.tint : colors.primary, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text
            style={[textStyles.bodyStrong, styles.buttonText, { color: button.quiet ? colors.onTint : colors.onPrimary }]}
          >
            {button.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: {
    flex: 1,
  },
  progress: {
    gap: 6,
  },
  track: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 5,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  button: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    textAlign: 'center',
  },
});
