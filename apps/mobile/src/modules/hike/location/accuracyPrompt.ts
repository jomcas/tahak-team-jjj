// Android's "Location Accuracy" dialog, asked at most once per app run. Pure, tested under
// plain Node.
//
// expo-location shows that dialog from every watchPositionAsync while the phone's network
// location is off, and the Hike screen starts a new watch each time it mounts, so without this
// the hiker is asked on every visit. When they say no, expo-location also rejects the watch,
// which would leave the Hike screen with no position at all. GPS alone is enough on the trail
// (ADR 0002), so after the one ask the watch runs without the dialog.

export type WatchOptions = { mayShowUserSettingsDialog: boolean };

export type AccuracyPrompt = {
  /**
   * Starts a watch with `start`, letting it show the dialog only the first time. If the hiker
   * says no (the watch is rejected), starts it again without the dialog.
   */
  watch<W>(start: (options: WatchOptions) => Promise<W>): Promise<W>;
};

export function createAccuracyPrompt(): AccuracyPrompt {
  let asked = false;
  return {
    async watch(start) {
      if (asked) return start({ mayShowUserSettingsDialog: false });
      asked = true;
      try {
        return await start({ mayShowUserSettingsDialog: true });
      } catch {
        return start({ mayShowUserSettingsDialog: false });
      }
    },
  };
}

/** The app's one prompt: shared by every Hike screen mount for the life of the app. */
export const accuracyPrompt = createAccuracyPrompt();
