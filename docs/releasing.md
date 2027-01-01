# Releasing the phone and watch apps

Public builds are signed with Tahak's private key, `tahak-release.jks` (alias `tahak`). Releases up to the first 1.2.1 download used Expo's debug key, which anyone can get, so those installs can't update to a private-key build: uninstall once.

**Never commit, upload or share the key or its password.** If either is lost, installed apps can't be updated again. Keep both backed up away from the computer that builds.

1. Raise `version` and `versionCode` in `apps/mobile/app.config.js`.
2. Set the key for this shell only. `read -rs` keeps the password off the screen and out of the history.

   ```sh
   export TAHAK_KEYSTORE=~/.android-keystores/tahak-release.jks
   read -rs TAHAK_KEYSTORE_PASSWORD && export TAHAK_KEYSTORE_PASSWORD
   ```

3. Phone: in `apps/mobile`, run `npx expo prebuild --platform android`, then in `android/` run `./gradlew assembleRelease`.
4. Watch: in `apps/watch`, run `./gradlew assembleRelease`. Both apps need the same key, or they can't find each other.
5. Check the certificate of both APKs with `apksigner verify --print-certs`. It must not be `fac61745…`, the public debug key.
6. Install the phone APK over the previous release, to prove that the update keeps its data.

Without `TAHAK_KEYSTORE`, release builds still work but use the debug key and print a warning. Don't publish those.
