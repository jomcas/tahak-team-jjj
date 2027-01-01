import { useStrings } from '../../settings/preferences';
import { useEntry, useNow } from './ForecastCard';
import { ageText } from './format';
import { destinationKey, type ForecastStore } from './store';
import strings from './strings';

/** How old a Destination's saved Forecast is ("2 hours ago"), or null when there is none. */
export function createForecastAge(store: ForecastStore) {
  return function useForecastAge(destinationId: string): string | null {
    const s = useStrings(strings);
    const { forecast } = useEntry(store, destinationKey(destinationId));
    const now = useNow();
    return forecast ? ageText(s, forecast.fetchedAt, now) : null;
  };
}
