import { NativeModule, requireOptionalNativeModule } from 'expo';

export type WatchNode = {
  name: string;
  /** Linked to this phone directly, not through the internet. */
  near: boolean;
  /** Has the Tahak watch app. */
  app: boolean;
};

// Local Expo module (Android only) for the Wear OS app: see
// android/src/main/java/expo/modules/tahakwatch/TahakWatchModule.kt.
declare class TahakWatchModule extends NativeModule<{
  /** The watch sent a message other than a ping. */
  onCommand: (event: { path: string }) => void;
}> {
  /** Sends the state (JSON) to the watch, and keeps it to answer the watch's pings. */
  publish(json: string): void;
  /** The watches paired with this phone. Rejects without Google Play services for watches. */
  watches(): Promise<WatchNode[]>;
  /** Sends a message to the watch. False when no watch with Tahak is in reach. */
  send(path: string): Promise<boolean>;
}

// Null on a build without this module (an older APK, or iOS).
export default requireOptionalNativeModule<TahakWatchModule>('TahakWatch');
