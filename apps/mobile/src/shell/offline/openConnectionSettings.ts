import { Linking, Platform } from 'react-native';

/** Opens Android's airplane mode settings, or the app's own settings where there is no such page. */
export async function openConnectionSettings(): Promise<void> {
  try {
    if (Platform.OS !== 'android') throw new Error('no airplane mode settings page');
    await Linking.sendIntent('android.settings.AIRPLANE_MODE_SETTINGS');
  } catch {
    await Linking.openSettings().catch(() => undefined);
  }
}
