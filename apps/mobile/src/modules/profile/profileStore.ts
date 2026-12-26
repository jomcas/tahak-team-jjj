import AsyncStorage from '@react-native-async-storage/async-storage';
import { localStore } from '../../settings/localStore';
import { createManualHikeStore } from './manualHikeStore';

export const manualHikes = createManualHikeStore(AsyncStorage);
export const profileStore = localStore(AsyncStorage, 'tahak.profile.v1', '', (value) =>
  typeof value === 'string' ? value : '',
);
