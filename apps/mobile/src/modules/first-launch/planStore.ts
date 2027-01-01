import AsyncStorage from '@react-native-async-storage/async-storage';
import { parsePlan, type Plan } from './plan';
const key = 'tahak.nextHike';
export const readPlan = () => AsyncStorage.getItem(key).then(parsePlan);
export const writePlan = (p: Plan | null) =>
  p ? AsyncStorage.setItem(key, JSON.stringify(p)) : AsyncStorage.removeItem(key);
