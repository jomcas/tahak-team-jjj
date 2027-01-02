// Expo app config. A .js file rather than app.json so it can carry comments.
//
// PAGE_DAY mirrors the day `page` token in src/theme/tokens.ts; test/app-config.test.ts
// fails if they drift apart.
const PAGE_DAY = '#F7F4EC';

// userInterfaceStyle is pinned to 'light'. Tahak draws its own day and night themes from an
// in-app toggle (later: sunrise and sunset), so native surfaces such as the launch screen and
// system dialogs must not switch on their own with the phone's dark mode and disagree with it.
// 'light' matches the default day theme; the cost is a light launch screen before a night start.
module.exports = {
  expo: {
    name: 'Tahak',
    slug: 'tahak',
    scheme: 'tahak',
    version: '1.2.2',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    backgroundColor: PAGE_DAY,
    ios: {
      supportsTablet: false,
    },
    android: {
      package: 'com.tahak.app',
      // Raise by one for every release APK, so it installs as an update (v1.0.0 was 1).
      versionCode: 8,
      adaptiveIcon: {
        backgroundColor: PAGE_DAY,
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
    },
    plugins: [
      'expo-dev-client',
      [
        'expo-splash-screen',
        {
          backgroundColor: PAGE_DAY,
          image: './assets/tahak-mark-day.png',
          imageWidth: 96,
          resizeMode: 'contain',
        },
      ],
      // Plays Memory videos on the phone (no background playback, no picture-in-picture).
      ['expo-video', { supportsBackgroundPlayback: false, supportsPictureInPicture: false }],
      [
        'expo-font',
        {
          fonts: [
            './assets/TahakIcons.ttf',
            './node_modules/@expo-google-fonts/barlow/400Regular/Barlow_400Regular.ttf',
            './node_modules/@expo-google-fonts/barlow/500Medium/Barlow_500Medium.ttf',
            './node_modules/@expo-google-fonts/barlow/600SemiBold/Barlow_600SemiBold.ttf',
            './node_modules/@expo-google-fonts/barlow-condensed/600SemiBold/BarlowCondensed_600SemiBold.ttf',
            './node_modules/@expo-google-fonts/barlow-condensed/700Bold/BarlowCondensed_700Bold.ttf',
            './node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.ttf',
          ],
        },
      ],
      'expo-system-ui',
      [
        'expo-image-picker',
        {
          // The Assistant spike's "Take photo". No photo library access is needed. The
          // microphone is not set to false here: that would block RECORD_AUDIO for the whole
          // app, and Memory videos (expo-camera below) record sound with it.
          cameraPermission: 'Tahak uses the camera so you can ask the Assistant about a photo.',
          photosPermission: false,
          microphonePermission: 'Tahak uses the microphone to record sound with videos you take on your Hike.',
        },
      ],
      // On-device model runtime. Adds the optional OpenCL (Adreno GPU) and Hexagon (NPU)
      // native libraries to the manifest so llama.rn can load them when the phone has them.
      ['llama.rn', { enableOpenCLAndHexagon: true }],
      // The Hike map (issue #6). MapLibre Native renders the Destination Pack's PMTiles file;
      // withMapAssets bundles the glyphs and sprites the style needs, so nothing is fetched.
      '@maplibre/maplibre-react-native',
      './plugins/withMapAssets',
      // Release builds use Tahak's private key when TAHAK_KEYSTORE is set.
      './plugins/withReleaseSigning',
      [
        'expo-location',
        {
          // Android shows its own system dialog;
          // the app explains why first, in the hiker's language.
          locationWhenInUsePermission: 'Tahak uses your location to show where you are on the trail map.',
          isAndroidBackgroundLocationEnabled: true,
          isAndroidForegroundServiceEnabled: true,
          isIosBackgroundLocationEnabled: false,
        },
      ],
      [
        'expo-notifications',
        {
          // Deviation alerts (issue #8). The small icon is the monochrome app icon (Android
          // uses only its shape).
          icon: './assets/android-icon-monochrome.png',
        },
      ],
      [
        'expo-audio',
        {
          // Only plays the short Deviation alert tone (issue #8), in the app: no recording, so
          // no microphone, and no background playback service.
          microphonePermission: false,
          recordAudioAndroid: false,
          enableBackgroundPlayback: false,
        },
      ],
      [
        'expo-camera',
        {
          // The Group Hike's QR scanner (#23), and Memories: photos and short videos taken
          // during a Hike. CameraView reads QR codes with ML Kit's bundled barcode model
          // (com.google.mlkit:barcode-scanning), so it works offline. The microphone is only
          // for a Memory video's sound; without it, videos record silently.
          cameraPermission: 'Tahak uses the camera to scan a Group Hike QR code and to take photos and videos on your Hike.',
          microphonePermission: 'Tahak uses the microphone to record sound with videos you take on your Hike.',
          recordAudioAndroid: true,
        },
      ],
      // Google Nearby Connections for the Group Hike (#23): Bluetooth, Wi-Fi and nearby-devices
      // permissions, offline (ADR 0002). See the plugin for the list and its source.
      './plugins/withNearbyPermissions',
      './plugins/withArm64Only',
      './plugins/withLlamaRnVariants',
    ],
  },
};
