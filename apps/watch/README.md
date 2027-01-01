# Tahak watch app

A Wear OS companion for the Android phone app. The phone does the GPS, Deviation and Group Hike work. The watch shows the Hike, shakes for alarms and can fire the phone's Flare. It uses the Bluetooth link between the two and never the internet.

It needs Wear OS 3 or newer. It does nothing useful without the phone.

## Try it without a watch

1. Start a Wear OS emulator.
2. Run `./gradlew :app:assembleDebug`, then `adb install -r app/build/outputs/apk/debug/app-debug.apk`.
3. Open Tahak on the watch, then run `scripts/pretend-phone.py hike`. `--list` shows every scene, `--lang fil` switches to Filipino and `-s` picks the emulator.

The pretend phone is in debug builds only. An emulator that is charging may not pop up alarms: run `adb shell dumpsys battery unplug` first, and `adb shell dumpsys battery reset` afterwards.

Run the tests with `./gradlew :app:testDebugUnitTest`.

## Use it with a real phone

The two apps find each other only if they have the same application id and the same signing certificate. Debug builds sign with `apps/mobile/android/app/debug.keystore`, and public builds with Tahak's private key (see [Releasing](../../docs/releasing.md)), so use a debug phone app with a debug watch app. For a debug build, run `npx expo prebuild` in `apps/mobile` on the same computer first. The phone app must be rebuilt too, as it has a new native module (`apps/mobile/modules/tahak-watch`).

The phone app shows the link in Profile, Preferences, Watch, and in the first-hike tour's "Get ready for no signal" step: which step is missing, or a **Test the watch** button that makes the watch shake and waits for its answer. During a Hike the same row is in the More sheet. The phone finds the watch by the capability `tahak_watch`, and the watch finds the phone by `tahak_phone`.

If a new icon in the phone app shows up blank, run `npx expo prebuild` again: the icon font is copied into `android/`.

## How it behaves

- **The phone is pinged, not assumed.** A resting hiker causes no updates, so silence does not mean the phone is gone. The watch says "Phone out of range" or "Tahak isn't answering" only after a ping fails.
- **"Flare on" means the phone said so.** Without an answer in 6 seconds the watch says the Flare did not fire, and offers to flash its own screen.
- **"Got it" silences only the watch.** The phone's alarm goes on.
- **Alarms over the watch face are pop-ups.** Wear OS has no full-screen alarms. With the screen asleep the watch shakes at once and shows the alarm when the wrist is raised. Pop-ups need a channel that vibrates (see `Alarms.kt`).
- **Phone notifications are not copied to the watch while live Hike data arrives**, or each alarm would come twice. The phone's quiet notices, such as reaching the summit, are not copied during that time either.

## Not tested yet

Everything so far ran on emulators with the pretend phone. These need a real watch and phone:

- pairing, Bluetooth range and reconnecting
- the Watch row finding a real watch, and the test's answer coming back
- firing the Flare with the phone's screen off
- how strong the shake feels, compass accuracy and battery use

The Filipino lines marked `NEW` in `Strings.kt` need a native speaker.

## Shared format

`apps/mobile/src/modules/watch/watchState.ts` writes the state and `PhoneState.kt` reads it. Both test suites use `app/src/test/resources/phone-state.json`, so change them together.
