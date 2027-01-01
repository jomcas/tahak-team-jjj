import { NativeModule, requireOptionalNativeModule } from 'expo';

// Local Expo module (Android only) for the Wear OS app: see
// android/src/main/java/expo/modules/tahakwatch/TahakWatchModule.kt.
declare class TahakWatchModule extends NativeModule<{
  /** The watch sent a message other than a ping. */
  onCommand: (event: { path: string }) => void;
}> {
  /** Sends the state (JSON) to the watch, and keeps it to answer the watch's pings. */
  publish(json: string): void;
}

// Null on a build without this module (an older APK, or iOS).
export default requireOptionalNativeModule<TahakWatchModule>('TahakWatch');
