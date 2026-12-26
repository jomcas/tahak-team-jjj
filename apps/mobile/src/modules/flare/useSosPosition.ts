import * as Location from 'expo-location';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { usePreferences } from '../../settings/preferences';
import { getPack, listDownloaded, type DestinationPack } from '../destination-pack';
import { hikeStore } from '../hike';
import {
  buildSosPositionView,
  resolveTrailContextFromPack,
  type SosPositionFix,
  type SosPositionView,
  type SosTrailContext,
} from './sosPosition';

const AGE_TICK_MS = 5000;

/**
 * Real hardware GPS position and Trail/Waypoint context for the SOS screen.
 * Works fully offline (ADR 0002) and NEVER reads simulated walk coordinates, so a simulated
 * position can never be shown, copied, or texted as real.
 */
export function useSosPosition(visible: boolean): {
  view: SosPositionView;
  activeDestinationId: string | null;
  activeDestinationName: string | null;
  simulatingHike: boolean;
} {
  const { language } = usePreferences();
  const { hike } = useSyncExternalStore(hikeStore.subscribe, hikeStore.getSnapshot);
  const simulatingHike = hike?.simulation != null;
  const realHike = hike && !simulatingHike ? hike : null;

  const [gpsFix, setGpsFix] = useState<SosPositionFix | null>(null);
  const [packs, setPacks] = useState<DestinationPack[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick every 5 s while SOS is visible so age updates and turns amber right after 2 minutes.
  useEffect(() => {
    if (!visible) return;
    const timer = setInterval(() => setNowMs(Date.now()), AGE_TICK_MS);
    return () => clearInterval(timer);
  }, [visible]);

  // Read real hardware GPS only (never simulated positions).
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    let watch: Location.LocationSubscription | null = null;

    const toFix = (loc: Location.LocationObject): SosPositionFix => ({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracyM: loc.coords.accuracy ?? null,
      timestamp: loc.timestamp,
      source: 'gps',
    });

    Location.getForegroundPermissionsAsync()
      .then(async (perm) => {
        if (!alive || !perm.granted) return;
        // Include any last known fix regardless of age so an old fix still shows (marked old & amber).
        const last = await Location.getLastKnownPositionAsync().catch(() => null);
        if (alive && last) {
          setGpsFix((prev) => (!prev || last.timestamp > prev.timestamp ? toFix(last) : prev));
          setNowMs(Date.now());
        }
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 2, timeInterval: 2000 },
          (loc) => {
            if (!alive) return;
            setGpsFix(toFix(loc));
            setNowMs(Date.now());
          },
        );
        if (alive) watch = sub;
        else sub.remove();
      })
      .catch(() => undefined);

    return () => {
      alive = false;
      watch?.remove();
    };
  }, [visible]);

  // Load downloaded packs offline so we can name the Trail and nearest Waypoint.
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    listDownloaded()
      .then((list) => Promise.all(list.map((d) => getPack(d.id))))
      .then((loaded) => {
        if (alive) setPacks(loaded.filter((p): p is DestinationPack => p !== null));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [visible]);

  const spot = gpsFix ? { latitude: gpsFix.latitude, longitude: gpsFix.longitude } : null;

  let trailContext: SosTrailContext | null = null;
  if (realHike) {
    const pack = packs.find((p) => p.destination.id === realHike.destinationId);
    if (pack) {
      const trailId = realHike.descentTrailId ?? realHike.trailId;
      trailContext = resolveTrailContextFromPack(pack, language, spot, trailId);
    }
  } else if (spot) {
    for (const pack of packs) {
      const found = resolveTrailContextFromPack(pack, language, spot, null);
      if (found) {
        trailContext = found;
        break;
      }
    }
  }

  const effectiveFix: SosPositionFix | null =
    gpsFix ?? (simulatingHike ? { latitude: 0, longitude: 0, accuracyM: null, timestamp: 0, source: 'simulated' } : null);
  const view = buildSosPositionView({ fix: effectiveFix, nowMs, trailContext });

  const activePack = realHike ? packs.find((p) => p.destination.id === realHike.destinationId) : null;
  const activeDestinationId = trailContext?.destinationId ?? activePack?.destination.id ?? null;
  const activeDestinationName = trailContext?.destinationName ?? activePack?.destination.name ?? null;

  return { view, activeDestinationId, activeDestinationName, simulatingHike };
}
