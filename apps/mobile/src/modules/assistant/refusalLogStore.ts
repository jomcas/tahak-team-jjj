import AsyncStorage from '@react-native-async-storage/async-storage';

import { createRefusalLogStore } from './refusalLog';

/** Local-only on-device Assistant refusal log (never leaves the phone). */
export const refusalLogStore = createRefusalLogStore(AsyncStorage);
