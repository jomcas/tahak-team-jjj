import AsyncStorage from '@react-native-async-storage/async-storage';

import { createRunningCheckpointStore } from './runningCheckpoint';

/** Persistent checkpoint of the running Hike on this phone (survives Android kills). */
export const runningCheckpointStore = createRunningCheckpointStore(AsyncStorage);
