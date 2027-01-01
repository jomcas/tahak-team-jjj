import { LaunchSplash } from './modules/first-launch/LaunchSplash';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useGroupAlertNotifications } from './modules/alerts';
import { PreferencesProvider } from './settings/preferences';
import { AppShell } from './shell/AppShell';
import { OfflineAnnouncer } from './shell/offline/OfflineAnnouncer';

function AlertsListener() {
  useGroupAlertNotifications();
  return null;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PreferencesProvider>
        <AlertsListener />
        <OfflineAnnouncer />
        <AppShell />
        <LaunchSplash />
      </PreferencesProvider>
    </SafeAreaProvider>
  );
}
