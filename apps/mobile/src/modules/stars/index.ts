import AsyncStorage from '@react-native-async-storage/async-storage';
import { createStarsStore } from './starsStore';
export { trailKey, type Awards } from './starsStore';
export { trailStars } from './formula';
export { progress, landscape } from './progress';
export { isGps, eligibleStars, type TrailEffort } from './eligibility';
export const starsStore = createStarsStore(AsyncStorage);
