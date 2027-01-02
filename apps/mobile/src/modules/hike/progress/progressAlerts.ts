import * as Notifications from 'expo-notifications';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { loadSetting, saveSetting } from '../../../settings/storage';
import { memorySuggestions } from '../memories/suggestionSetting';
import {
  MEMORY_CHANNEL_ID,
  PROGRESS_CHANNEL_ID,
  PROGRESS_NOTIFICATION_IDS,
  progressNotificationId,
  type ProgressNotice,
} from './progressNotices';

// Posts the Hike progress notifications (progressNotices.ts). The channel is quieter than the
// Deviation channel: default importance (a sound and a status-bar icon, no heads-up), and never
// red (ADR 0004): the accent is the brand olive. Safety alarms are unaffected by the switch below.

/** The brand olive (docs/plan.md, Primary), as the notification's accent. */
const OLIVE = '#353F2A';
const SETTING_KEY = 'hike.progressNotifications';

// The hiker's switch for this tier, on unless turned off. Kept outside React, read once.
let enabled = true;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function load(): Promise<void> {
  loading ??= loadSetting(SETTING_KEY, ['on', 'off'] as const).then((value) => {
    if (value === 'off' && enabled) {
      enabled = false;
      emit();
    }
  });
  return loading;
}

export function setProgressNotifications(on: boolean) {
  enabled = on;
  saveSetting(SETTING_KEY, on ? 'on' : 'off');
  emit();
  if (!on) void dismissProgressNotifications();
}

/** Whether Hike progress notifications are on, and the switch. */
export function useProgressNotifications(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, () => enabled);
  useEffect(() => {
    void load();
  }, []);
  return [on, setProgressNotifications];
}

type ChannelText = { name: string; description: string };

const channelReady = new Map<string, Promise<unknown>>();
function ensureChannel(id: string, text: ChannelText, importance: Notifications.AndroidImportance) {
  if (Platform.OS !== 'android') return Promise.resolve();
  let ready = channelReady.get(id);
  if (!ready) {
    ready = Notifications.setNotificationChannelAsync(id, {
      name: text.name,
      description: text.description,
      importance,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      showBadge: false,
    }).catch(() => channelReady.delete(id));
    channelReady.set(id, ready);
  }
  return ready;
}

async function post(notice: ProgressNotice, channelId: string, text: ChannelText, importance: Notifications.AndroidImportance) {
  try {
    await ensureChannel(channelId, text, importance);
    await Notifications.scheduleNotificationAsync({
      identifier: notice.id,
      content: {
        title: notice.title,
        body: notice.body,
        color: OLIVE,
        data: { progressAction: notice.action },
      },
      trigger: Platform.OS === 'android' ? { channelId } : null,
    });
  } catch {
    // Without notifications the in-app cards still say it.
  }
}

/** Posts one Hike progress notification, unless the hiker turned them off. */
export async function postProgress(notice: ProgressNotice, channel: ChannelText): Promise<void> {
  await load();
  if (enabled) await post(notice, PROGRESS_CHANNEL_ID, channel, Notifications.AndroidImportance.DEFAULT);
}

/**
 * Posts a Memory suggestion without a sound, unless the hiker turned off suggestions or all
 * Hike progress notifications.
 */
export async function postMemorySuggestion(notice: ProgressNotice, channel: ChannelText): Promise<void> {
  await Promise.all([load(), memorySuggestions.load()]);
  if (enabled && memorySuggestions.enabled()) {
    await post(notice, MEMORY_CHANNEL_ID, channel, Notifications.AndroidImportance.LOW);
  }
}

/** The hiker moved on, answered, or is looking at the card: the suggestion is over. */
export function dismissMemorySuggestion(): Promise<unknown> {
  return Notifications.dismissNotificationAsync(progressNotificationId('memory')).catch(() => undefined);
}

/** The Hike ended (or the switch went off): its progress notifications are no longer news. */
export function dismissProgressNotifications(): Promise<unknown> {
  return Promise.all(
    PROGRESS_NOTIFICATION_IDS.map((id) => Notifications.dismissNotificationAsync(id).catch(() => undefined)),
  );
}
