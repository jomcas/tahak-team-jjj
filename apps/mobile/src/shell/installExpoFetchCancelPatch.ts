import { requireOptionalNativeModule } from 'expo-modules-core';

import { patchExpoFetchCancel, type ExpoFetchNativeModule } from './expoFetchCancelPatch';

try {
  patchExpoFetchCancel(requireOptionalNativeModule<ExpoFetchNativeModule>('ExpoFetchModule'));
} catch {
  // Outside a native Expo runtime (e.g. web or tests) — nothing to patch.
}
