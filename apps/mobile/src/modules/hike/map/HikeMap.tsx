import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CameraRef,
  type CameraStop,
  type InitialViewState,
  type ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from 'react';
import type { NativeSyntheticEvent } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet } from 'react-native';

import { useStrings, useTheme } from '../../../settings/preferences';
import type { DestinationPack } from '../../destination-pack';
import type { HikerPosition } from '../location/useHikerPosition';
import strings from '../strings';
import { packToGeoJSON, positionToGeoJSON } from './geojson';
import {
  activeTrailFilter,
  buildMapStyle,
  gpsLayers,
  hiddenFilter,
  nextWaypointFilter,
  nextWaypointRingLayers,
  trailLayers,
  waypointLayer,
} from './mapStyle';
import type { Memory } from '../memories/memory';
import { MemberMarkers, type MapMember } from './MemberMarkers';
import { MemoryPins } from './MemoryPins';

export type HikeMapHandle = {
  /** Moves the map to the hiker's position. */
  centerOn(position: Pick<HikerPosition, 'latitude' | 'longitude'>): void;
  /** Turns the map back to north-up. */
  resetNorth(): void;
};

type Inset = { top: number; bottom: number };

/** Where the map last came to rest. */
type SettledView = Pick<ViewStateChangeEvent, 'center' | 'zoom' | 'bearing'> & Pick<CameraStop, 'padding'>;

type HikeMapProps = {
  pack: DestinationPack;
  position: HikerPosition | null;
  trailDashed?: boolean;
  /** During a Hike: show only this Trail and its Waypoints. */
  activeTrailId?: string | null;
  /** During a Hike: the Waypoint that gets the orange ring. */
  nextWaypointId?: string | null;
  /** Keep the hiker in view: the camera follows every new position. */
  follow?: boolean;
  /** Called when the hiker drags or zooms the map themselves (to pause following). */
  onUserMove?: () => void;
  /** Called with the map's bearing (degrees from north-up) whenever it settles. */
  onBearingChange?: (bearingDeg: number) => void;
  /** Space taken by panels over the map, so the camera centres in what is left. */
  inset?: Inset;
  /** Group Hike members (#24), drawn above the hiker's dot. */
  members?: readonly MapMember[];
  /** A member's dot was tapped. */
  onMemberPress?: (member: MapMember) => void;
  /** Recorded breadcrumb time-lapse frame animated over the offline map. */
  replay?: { path: readonly [number, number][]; point: { latitude: number; longitude: number } } | null;
  /** Memories pinned where they were taken. */
  memories?: readonly Memory[];
  /** The Memory being shown, drawn larger. */
  activeMemoryId?: string | null;
  /** A newly pinned Memory that plays a pin-drop animation. */
  droppedMemoryId?: string | null;
  /** A Memory pin was tapped. */
  onMemoryPress?: (memory: Memory) => void;
};

const NO_MEMBERS: readonly MapMember[] = [];
const NO_MEMORIES: readonly Memory[] = [];

// The PMTiles files are cut to zoom 15; MapLibre overzooms them up to MAX_ZOOM.
const MIN_ZOOM = 8;
const MAX_ZOOM = 18;
const RECENTER_ZOOM = 15;
const FOLLOW_ZOOM = 16;
const FIT_PADDING = { top: 48, right: 48, bottom: 140, left: 48 };
const NO_INSET: Inset = { top: 0, bottom: 0 };

/**
 * The Destination's offline map: the pack's PMTiles basemap, its Trails, Waypoint pins and the
 * hiker's GPS dot, in the day or night style. Everything comes from the phone (ADR 0002).
 */
export const HikeMap = forwardRef<HikeMapHandle, HikeMapProps>(function HikeMap(
  {
    pack,
    position,
    trailDashed = false,
    activeTrailId = null,
    nextWaypointId = null,
    follow = false,
    onUserMove,
    onBearingChange,
    inset = NO_INSET,
    members = NO_MEMBERS,
    onMemberPress,
    replay = null,
    memories = NO_MEMORIES,
    activeMemoryId = null,
    droppedMemoryId = null,
    onMemoryPress,
  },
  ref,
) {
  const { mode, colors } = useTheme();
  const s = useStrings(strings);
  const camera = useRef<CameraRef>(null);
  // Where the hiker last left the map, so a theme switch (which remounts the map) keeps it.
  const lastView = useRef<SettledView | null>(null);
  // The padding the camera is using. MapLibre reports the centre of the padded area, so a view
  // restored without its padding would shift the map. Fitting to bounds leaves no padding behind.
  const cameraPadding = useRef<CameraStop['padding']>(undefined);
  // Uses setStop because it is the one camera call that returns its promise, which rejects when
  // the map was removed first. That is harmless: the next map sets its own view.
  const moveCamera = useCallback((stop: CameraStop) => {
    cameraPadding.current = 'center' in stop ? stop.padding : undefined;
    camera.current?.setStop(stop).catch(() => {});
  }, []);

  const mapStyle = useMemo(
    () => buildMapStyle({ mode, mapFileUri: pack.mapFileUri }),
    [mode, pack.mapFileUri],
  );
  const geojson = useMemo(() => packToGeoJSON(pack), [pack]);
  const hiker = useMemo(() => positionToGeoJSON(position), [position]);
  const replayGeo = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features:
        replay && replay.path.length >= 2
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: { type: 'LineString' as const, coordinates: [...replay.path] },
              },
            ]
          : [],
    }),
    [replay],
  );
  const replayMarker = useMemo(
    () =>
      positionToGeoJSON(
        replay ? { latitude: replay.point.latitude, longitude: replay.point.longitude } : null,
      ),
    [replay],
  );
  const [trailOutline, trailLine] = trailLayers(colors);
  const [, trailLineDashed] = trailLayers(colors, { dashed: true });
  const [gpsHalo, gpsDot] = gpsLayers(colors);
  const [ringOutline, ring] = nextWaypointRingLayers(colors);
  const trailFilter = activeTrailFilter(activeTrailId);
  const padding = useMemo(
    () => ({ top: inset.top, bottom: inset.bottom, left: 0, right: 0 }),
    [inset.top, inset.bottom],
  );

  // Which theme's map has loaded. A theme switch remounts the map (see `key` below), and until the
  // new one has loaded a camera move can reach the old map's view, which is already gone.
  const [loadedMap, setLoadedMap] = useState<string | null>(null);
  const mapReady = loadedMap === mode;
  const mapRemounting = loadedMap !== null && !mapReady;

  // North-up was pressed and the hiker hasn't turned the map since. Follow moves keep asking for
  // it, because the next position would otherwise stop the turn halfway.
  const northUp = useRef(false);
  // How far the settled map is turned, for the compass shown before a Hike.
  const [turnedDeg, setTurnedDeg] = useState(0);

  // Follow mode: keep the hiker centred (in the part of the map the panels leave free), close up.
  // Every move asks for the zoom, not just the first: the next position can interrupt a zoom
  // halfway, and a theme switch mid-Hike mounts a new map from an older view. Zooming by hand
  // pauses following, so this never fights the hiker.
  const followStarted = useRef(false);
  useEffect(() => {
    if (!follow) {
      followStarted.current = false;
      return;
    }
    if (!position || mapRemounting) return;
    const first = !followStarted.current;
    followStarted.current = true;
    moveCamera({
      center: [position.longitude, position.latitude],
      padding,
      duration: first ? 600 : 400,
      zoom: FOLLOW_ZOOM,
      easing: 'ease',
      ...(northUp.current ? { bearing: 0 } : {}),
    });
  }, [follow, position, padding, mapRemounting, moveCamera]);

  const packView = useMemo<InitialViewState>(
    () =>
      geojson.bounds
        ? { bounds: geojson.bounds, padding: FIT_PADDING }
        : { center: [pack.destination.longitude, pack.destination.latitude], zoom: 13 },
    [geojson.bounds, pack.destination.latitude, pack.destination.longitude],
  );

  // Before a Hike (and when one ends), fit the whole Destination into the part of the map the
  // Trail card and top bars leave free. Uses the measured insets, and refits when the card's
  // height changes or another Destination is shown.
  // fitBounds before the map has loaded is dropped, so wait for it (and refit after a theme
  // switch remounts it).
  const isReplaying = replay !== null;
  const fitTop = Math.max(FIT_PADDING.top, inset.top + 24);
  const fitBottom = Math.max(FIT_PADDING.bottom, inset.bottom + 24);
  useEffect(() => {
    if (!mapReady || (activeTrailId !== null && !isReplaying) || !geojson.bounds || inset.bottom === 0) return;
    moveCamera({
      bounds: geojson.bounds,
      padding: { top: fitTop, right: FIT_PADDING.right, left: FIT_PADDING.left, bottom: fitBottom },
      duration: 600,
      easing: 'fly',
    });
  }, [mapReady, activeTrailId, isReplaying, geojson.bounds, inset.bottom, fitTop, fitBottom, moveCamera]);

  const resetNorth = useCallback(() => {
    northUp.current = true;
    // Say so now: a moving map may not settle, and the Deviation arrow depends on this.
    setTurnedDeg(0);
    onBearingChange?.(0);
    const last = lastView.current;
    const turn = { bearing: 0, duration: 400, easing: 'ease' as const };
    // While following, the last settled view can be well behind the hiker.
    if (follow && position) {
      moveCamera({ ...turn, center: [position.longitude, position.latitude], padding, zoom: FOLLOW_ZOOM });
    } else if (last) {
      moveCamera({ ...turn, center: last.center, padding: last.padding });
    } else {
      const { longitude, latitude } = position ?? pack.destination;
      moveCamera({ ...turn, center: [longitude, latitude], padding });
    }
  }, [follow, padding, position, pack.destination, moveCamera, onBearingChange]);

  useImperativeHandle(
    ref,
    () => ({
      centerOn: ({ longitude, latitude }) =>
        moveCamera({
          center: [longitude, latitude],
          zoom: RECENTER_ZOOM,
          padding,
          duration: 600,
          easing: 'ease',
        }),
      resetNorth,
    }),
    [padding, moveCamera, resetNorth],
  );

  return (
    <>
      <Map
        // A new map per theme. MapLibre Native keeps the previous style's sprite images when
        // the style changes in place, so the day pins and icons would stay on the night map.
        key={mode}
        onDidFinishLoadingMap={() => setLoadedMap(mode)}
        onRegionWillChange={(event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
          if (!event.nativeEvent.userInteraction) return;
            northUp.current = false;
            onUserMove?.();
        }}
        onRegionDidChange={(event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
          const { center, zoom, bearing } = event.nativeEvent;
          lastView.current = { center, zoom, bearing, padding: cameraPadding.current };
          setTurnedDeg(((bearing + 540) % 360) - 180);
          onBearingChange?.(bearing ?? 0);
        }}
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        accessibilityLabel={s.mapLabel}
        // Tahak shows its own always-visible attribution chip (MapControls), which works offline.
        attribution={false}
        logo={false}
        // MapLibre's own compass also moves and zooms a padded map, so Tahak draws its own.
        compass={false}
        scaleBar={false}
        touchPitch={false}
      >
        <MapCamera
          cameraRef={camera}
          lastView={lastView}
          packView={packView}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
        />
        <GeoJSONSource id="trails" data={geojson.trails}>
          <Layer {...trailOutline} filter={trailFilter} />
          {/* Both lines stay mounted; a Deviation shows the dashed one instead (#8). */}
          <Layer {...trailLine} filter={trailDashed ? hiddenFilter : trailFilter} />
          <Layer {...trailLineDashed} filter={trailDashed ? trailFilter : hiddenFilter} />
        </GeoJSONSource>
        <GeoJSONSource id="waypoints" data={geojson.waypoints}>
          <Layer {...ringOutline} filter={nextWaypointFilter(nextWaypointId)} />
          <Layer {...ring} filter={nextWaypointFilter(nextWaypointId)} />
          <Layer {...waypointLayer(colors)} filter={trailFilter} />
        </GeoJSONSource>
        <GeoJSONSource id="hiker" data={hiker}>
          <Layer {...gpsHalo} />
          <Layer {...gpsDot} />
        </GeoJSONSource>
        <GeoJSONSource id="replay-track" data={replayGeo}>
          <Layer
            id="replay-line"
            type="line"
            style={{
              lineColor: colors.gps,
              lineWidth: 5,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="replay-marker" data={replayMarker}>
          <Layer
            id="replay-halo"
            type="circle"
            style={{ circleRadius: 16, circleColor: colors.trail, circleOpacity: 0.28 }}
          />
          <Layer
            id="replay-dot"
            type="circle"
            style={{
              circleRadius: 8,
              circleColor: colors.trail,
              circleStrokeColor: colors.surface,
              circleStrokeWidth: 3,
            }}
          />
        </GeoJSONSource>
        <MemoryPins
          memories={memories}
          activeId={activeMemoryId}
          droppedId={droppedMemoryId}
          onPress={onMemoryPress}
        />
        <MemberMarkers members={members} onPress={(member) => onMemberPress?.(member)} />
      </Map>
      {/* During a Hike the map rail has the north-up button. */}
      {activeTrailId === null && Math.abs(turnedDeg) > 1 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.northUp}
          onPress={resetNorth}
          style={({ pressed }) => [
            styles.compass,
            {
              top: inset.top + 12,
              backgroundColor: colors.surface,
              borderColor: colors.line,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons name="compass-outline" size={24} color={colors.ink} />
        </Pressable>
      ) : null}
    </>
  );
});

/** The camera, starting where the previous map (before a theme switch) left off. */
function MapCamera({
  cameraRef,
  lastView,
  packView,
  minZoom,
  maxZoom,
}: {
  cameraRef: RefObject<CameraRef | null>;
  lastView: RefObject<SettledView | null>;
  packView: InitialViewState;
  minZoom: number;
  maxZoom: number;
}) {
  // Read once, when this map mounts.
  const [initialViewState] = useState(() => lastView.current ?? packView);
  return (
    <Camera ref={cameraRef} initialViewState={initialViewState} minZoom={minZoom} maxZoom={maxZoom} />
  );
}

const styles = StyleSheet.create({
  compass: {
    position: 'absolute',
    right: 12,
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
});
