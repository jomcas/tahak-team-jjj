import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import offlineStrings from '../../i18n/offline.strings';
import { formatBytes, percent, useModelState } from '../../modules/assistant-model';
import { listDownloaded, subscribe, type Destination } from '../../modules/destination-pack';
import { useForecastAge } from '../../modules/forecast';
import { library } from '../../modules/guides/store';
import { useStrings, useTheme } from '../../settings/preferences';
import { TahakIcon } from '../../theme/TahakIcon';
import { textStyles } from '../../theme/typography';
import { useConnectivity } from '../connectivity';
import { fill } from './fill';
import { openConnectionSettings } from './openConnectionSettings';
import { OfflineButton, stateIcon, type OfflineIcon } from './parts';

function Row({ icon, title, detail, tag }: { icon: OfflineIcon; title: string; detail?: string | null; tag?: string }) {
  const { colors } = useTheme();
  return (
    <View accessible style={[styles.row, { borderTopColor: colors.line }]}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.onTint} />
      <View style={styles.grow}>
        <Text style={[textStyles.bodyStrong, { color: colors.ink }]}>{title}</Text>
        {detail ? <Text style={[textStyles.label, { color: colors.muted }]}>{detail}</Text> : null}
      </View>
      {tag ? (
        <Text style={[textStyles.labelStrong, styles.tag, { backgroundColor: colors.butter, color: colors.onButter }]}>
          {tag}
        </Text>
      ) : null}
    </View>
  );
}

function MapRow({ destination }: { destination: Destination }) {
  const s = useStrings(offlineStrings);
  const age = useForecastAge(destination.id);
  return (
    <Row
      icon="map-check-outline"
      title={destination.name}
      detail={age ? fill(s.forecastAge, { age }) : null}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View>
      <Text accessibilityRole="header" style={[textStyles.labelStrong, styles.section, { color: colors.muted }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Maps saved on this phone, or null while reading them. */
function useSavedMaps(): Destination[] | null {
  const [maps, setMaps] = useState<Destination[] | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      void listDownloaded().then(
        (next) => live && setMaps(next),
        () => live && setMaps([]),
      );
    load();
    const stop = subscribe(load);
    return () => {
      live = false;
      stop();
    };
  }, []);
  return maps;
}

/**
 * Opened from an OfflineStrip: what is ready on this phone, what waits for internet, and what
 * airplane mode may have turned off. The strip unmounts when the phone is online again, which
 * also closes this.
 */
export function WhatWorksSheet({ onClose }: { onClose: () => void }) {
  const s = useStrings(offlineStrings);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { airplane } = useConnectivity();
  const maps = useSavedMaps();
  const model = useModelState();
  const done = percent(model.bytesDone, model.bytesTotal);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.fill, { backgroundColor: colors.scrim }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.close}
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: insets.bottom + 16 },
          ]}
        >
          <View style={styles.header}>
            <View style={[styles.tile, { backgroundColor: colors.tint }]}>
              <MaterialCommunityIcons name={stateIcon(airplane)} size={24} color={colors.onTint} />
            </View>
            <View style={styles.grow}>
              <Text accessibilityRole="header" style={[textStyles.heading, { color: colors.ink }]}>
                {s.sheetTitle}
              </Text>
              <Text style={[textStyles.label, { color: colors.muted }]}>{airplane ? s.airplaneOn : s.noInternet}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={s.close} onPress={onClose} style={styles.close}>
              <TahakIcon name="close" size={22} color={colors.ink} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            <Section title={s.ready}>
              {maps?.map((map) => <MapRow key={map.id} destination={map} />)}
              {maps?.length === 0 ? <Row icon="map-outline" title={s.savedMaps} detail={s.noSavedMaps} /> : null}
              {model.status === 'ready' ? (
                <Row icon="message-text-outline" title={s.assistant} detail={s.assistantReady} />
              ) : null}
              <Row icon="crosshairs-gps" title={s.gps} detail={s.gpsDetail} />
              <Row
                icon="book-open-variant"
                title={s.guides}
                detail={fill(s.guidesDetail, { n: library.guides.length })}
              />
              <Row icon="alarm-light-outline" title={s.flare} detail={s.flareDetail} />
              <Row icon="camera-outline" title={s.memories} detail={s.memoriesDetail} />
            </Section>
            <Section title={s.waiting}>
              <Row icon="map-plus" title={s.newMaps} />
              <Row icon="weather-partly-cloudy" title={s.forecastUpdates} detail={s.forecastUpdatesDetail} />
              {model.status === 'ready' ? null : (
                <Row
                  icon="download-outline"
                  title={s.assistantDownload}
                  detail={
                    model.bytesDone === 0
                      ? fill(s.assistantNotStarted, { size: formatBytes(model.bytesTotal) })
                      : fill(model.status === 'paused' ? s.assistantPaused : s.assistantSaved, { percent: done })
                  }
                />
              )}
            </Section>
            {airplane ? (
              <Section title={s.changed}>
                <Row icon="phone-outline" title={s.calls} detail={s.callsDetail} tag={s.off} />
                <Row icon="bluetooth" title={s.group} detail={s.groupDetail} tag={s.check} />
                <View style={styles.settings}>
                  <OfflineButton label={s.openSettings} onPress={() => void openConnectionSettings()} kind="primary" />
                </View>
              </Section>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '90%',
    alignSelf: 'center',
    borderTopWidth: 1,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 16,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  tile: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 8 },
  section: { marginTop: 18, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  settings: { marginTop: 8 },
});
