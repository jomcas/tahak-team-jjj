import type { FeatureModule } from '../types';
import { ProfileScreen } from './ProfileScreen';
export { manualRequest } from './manualRequest';
export default {
  id: 'profile',
  tab: 'profile',
  Screen: ProfileScreen,
  hikeModes: ['solo', 'group'],
  offlineNeeds: [],
} satisfies FeatureModule;
