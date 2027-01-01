import { useEffect } from 'react';

import { LaunchSplash } from './modules/first-launch/LaunchSplash';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useGroupAlertNotifications } from './modules/alerts';
import { setWatchLanguage } from './modules/watch';
import { PreferencesProvider, usePreferences } from './settings/preferences';
import { AppShell } from './shell/AppShell';
import { OfflineAnnouncer } from './shell/offline/OfflineAnnouncer';

function AlertsListener() {
  useGroupAlertNotifications();
  return null;
}

/** The watch speaks the phone app's language, also before the first Hike. */
function WatchLanguage() {
  const { language } = usePreferences();
  useEffect(() => setWatchLanguage(language), [language]);
  return null;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PreferencesProvider>
        <AlertsListener />
        <WatchLanguage />
        <OfflineAnnouncer />
        <AppShell />
        <LaunchSplash />
      </PreferencesProvider>
    </SafeAreaProvider>
  );
}
