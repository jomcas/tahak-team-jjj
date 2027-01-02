import { buildBenchTimeline } from './simulate/benchSample';
import type { SimulatedWalk } from './simulate/player';
import { useIsFocused } from '@react-navigation/native';
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Platform,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import offlineStrings from '../../i18n/offline.strings';
import shellStrings from '../../i18n/shell.strings';
import { usePreferences, useStrings, useTheme } from '../../settings/preferences';
import { useConnectivity } from '../../shell/connectivity';
import { FLOATING_HEADER_HEIGHT } from '../../shell/headerMetrics';
import { minimizeHike, restoreHike, setHikeRunning } from '../../shell/hikeFrame';
import { useHikeTools } from '../../shell/HikeToolsContext';
import { focusTab } from '../../shell/navigation';
import { OfflineEmptyState } from '../../shell/offline';
import { textStyles } from '../../theme/typography';
import {
  addSimulatedMember,
  buildCrewOrder,
  formatLastSeenAge,
  GroupAlertBanners,
  groupHikeAvailable,
  GroupLobby,
  groupSession,
  initials,
  isMemberOutOfRange,
  JoinScanner,
  memberDot,
  memberLabel,
  memberStatus,
  removeSimulatedMember,
  requestNearbyPermissions,
  SimulatedMemberControls,
  summarizeCrew,
  useGroupPositionSharing,
  useGroupSession,
  useMemberName,
  useMembers,
  useSelfAlerts,
  type AlertPosition,
  type CrewMemberInput,
} from '../alerts';
import { decodeJoinCode } from '../alerts/groupMessage';
import alertStrings from '../alerts/strings';
import { getPack, type DestinationPack, type Trail, type Waypoint } from '../destination-pack';
import { useFlareActive } from '../flare';
import { openGuide, setGuideOpenHandler } from '../guides';
import {
  isDeviation,
} from './deviation/detector';
import { useDeviationAlerts } from './deviation/useDeviationAlerts';
import { processDeviationSample, startDeviationProcessing, type DeviationProcessing } from './deviation/processing';
import {
  requestMap,
  chooseDescent,
  clearPendingSimulation,
  endHike,
  hikeStore,
  resumeHike,
  startHike,
  type RestoredHikeState,
  type RunningHike,
} from './hikeStore';
import {
  CHECKPOINT_INTERVAL_MS,
  checkpointToSavedHike,
  type RunningHikeCheckpoint,
} from './runningCheckpoint';
import { runningCheckpointStore } from './runningCheckpointStore';
import { backgroundSnapshot, backgroundState, hikeLocationLifecycle } from './location/backgroundTask';
import { useHikerPosition, type HikerPosition } from './location/useHikerPosition';
import { HikeMap, type HikeMapHandle } from './map/HikeMap';
import { peekPendingReplay, requestReplay, saveHike, updateSavedMemory, useHikeHistory } from './memories/history';
import {
  addLiveMemory,
  getLiveMemories,
  takeLiveMemories,
  updateLiveMemory,
  useLiveMemories,
} from './memories/liveMemories';
import { memoryCheckpoints } from './memories/checkpoints';
import { useMemorySuggestion } from './memories/useMemorySuggestion';
import { deleteMemoryMedia, storeMemoryMedia } from './memories/mediaStore';
import {
  hikeKey,
  MAX_SAVED_HIKES,
  memoryId,
  nearestPlaceName,
  patchMemory,
  type Memory,
  type MemoryPatch,
  type SavedHike,
} from './memories/memory';
import { MapControls } from './map/MapControls';
import type { MapMember } from './map/MemberMarkers';
import { fill } from './format';
import strings from './strings';
import { activeTrailId, descentChoices, startDescentTracker } from './trail/descent';
import { prepareTrail, type PreparedTrail, type TrailLocation } from './trail/geometry';
import {
  dismissEndSuggestion,
  placeWaypoints,
  startTracker,
  trackPosition,
  type HikeTracker,
  type HikeView,
  type PlacedWaypoint,
} from './trail/progress';
import { describeEnding, type HikeEnding } from './trail/ending';
import { findSummitWaypoint, hasReachedSummit } from './trail/milestones';
import { confirmPreHikeNotice } from './trail/trailNotice';
import {
  formatClock,
  getMovingSeconds,
  pauseRecording,
  recordPosition,
  resumeRecording,
  startRecording,
  type HikeRecording,
  type TrackPoint,
} from './trail/recording';
import * as Notifications from 'expo-notifications';
import { dismissProgressNotifications, postProgress } from './progress/progressAlerts';
import { actionOf, createProgressLedger, jumpOffNotice, memoryNotice as memoryNoticeAt, summitNotice } from './progress/progressNotices';
import { CrewStrip } from './ui/CrewStrip';
import { DescentChoice } from './ui/DescentChoice';
import { DeviationBanner } from './ui/DeviationBanner';
import { GlanceOverlay } from './ui/GlanceOverlay';
import { GroupHikeSheet } from './ui/GroupHikeSheet';
import { HikeDock, type DockToolItem } from './ui/HikeDock';
import { HikeMapRail } from './ui/HikeMapRail';
import { HikeSummarySheet } from './ui/HikeSummarySheet';
import { LiveStatsOverlay } from './ui/LiveStatsOverlay';
import { MemoryCamera, type CapturedMedia } from './ui/MemoryCamera';
import { MemoryCard } from './ui/MemoryCard';
import { MemorySuggestionCard } from './ui/MemorySuggestionCard';
import type { CaptureContext } from './ui/MemoryReview';
import { MilestoneEffects, type MilestonePayload } from './ui/MilestoneEffects';
import { MoreSheet } from './ui/MoreSheet';
import { NextWaypointBanner } from './ui/NextWaypointBanner';
import { RecoverHikeCard } from './ui/RecoverHikeCard';
import { SimulationBar } from './ui/SimulationBar';
import { ToolSheet } from './ui/ToolSheet';
import { publishLiveHike } from './tools/liveHike';
import { useWatchSync } from '../watch';
import { TrailPickerCard, type HikeMode } from './ui/TrailPickerCard';
import { WaypointsSheet } from './ui/WaypointsSheet';
import type { IconName } from './ui/parts';
import type { DestinationChoice } from './latestPack';
import { useLatestPack } from './useLatestPack';

const NOTICE_MS = 5000;
/** Which Hike progress notifications each Hike has had (once per Hike each). */
const progressLedger = createProgressLedger();
/** The shell header's top padding: SOS sits this far below the status bar. */
const HEADER_ROW_TOP = 8;
/** Room kept free at the right of the header row for the SOS control (its pill and margin). */
const SOS_SLOT = 104;
const NO_MEMORIES: Memory[] = [];

/** A Trail with its line prepared for lookups and its Waypoints placed along it. */
type TrailEntry = { trail: Trail; line: PreparedTrail; placed: PlacedWaypoint[] };

/** The Trail's Memory checkpoints with their notifications, for the background task. */
function memoryStops(entry: TrailEntry, s: (typeof strings)['en']) {
  return memoryCheckpoints(entry.line, entry.placed).map((stop) => ({ ...stop, notice: memoryNoticeAt(s, stop) }));
}

function trailEntries(pack: DestinationPack): Map<string, TrailEntry> {
  const entries = new Map<string, TrailEntry>();
  for (const trail of pack.trails) {
    const line = prepareTrail(trail.geometry?.coordinates ?? []);
    if (!line) continue;
    const waypoints = pack.waypoints.filter((waypoint) => waypoint.trailId === trail.id);
    entries.set(trail.id, { trail, line, placed: placeWaypoints(line, waypoints, trail.distanceM) });
  }
  return entries;
}

/** Keeps the screen on while mounted (during a Hike). */
function KeepScreenOn() {
  useKeepAwake('tahak-hike');
  return null;
}

/** A Deviation in progress, as the Hike screen shows it. */
type DeviationView = {
  startedMs: number;
  startedOffM: number;
  /** Where the hiker is now relative to the nearest point of the whole Trail. */
  toTrail: TrailLocation;
};

/**
 * The running Hike's progress, Deviation, and Strava-style activity recording (steps,
 * elevation gain/max, moving time, splits, and breadcrumb track): one set per Hike.
 */
function useHikeTracking(
  hikeId: number | null,
  startedAt: number | null,
  entry: TrailEntry | null,
  position: HikerPosition | null,
  taskProcessing: DeviationProcessing | null,
  taskOwned: boolean,
  restored: RestoredHikeState | undefined,
) {
  type Tracked = {
    hikeId: number;
    position: HikerPosition | null;
    tracker: HikeTracker;
    view: HikeView | null;
    processing: DeviationProcessing | null;
    recording: HikeRecording;
    /** The Trail being followed; another one means the hiker switched to their way down. */
    trailId: string;
  };
  const [state, setState] = useState<Tracked | null>(null);

  // Updated while rendering when a new position or Hike arrives (React's pattern for state
  // derived from changing props), so the panel never shows a stale position for a frame.
  if (hikeId !== null && startedAt !== null && entry) {
    const same = state !== null && state.hikeId === hikeId;
    if (!same) {
      const tracker = restored?.tracker ?? startTracker();
      const baseRecording = restored?.recording ?? startRecording(startedAt);
      if (position) {
        const result = trackPosition(tracker, entry.line, entry.placed, position);
        const processing = taskOwned
          ? taskProcessing
          : processDeviationSample(startDeviationProcessing(), entry.line, position).state;
        const recording = recordPosition(baseRecording, position, {
          placed: entry.placed,
          alongM: result?.view.location.distanceAlongM ?? null,
        });
        setState({
          hikeId,
          position,
          tracker: result?.tracker ?? tracker,
          view: result?.view ?? null,
          processing,
          recording,
          trailId: entry.trail.id,
        });
      } else {
        setState({
          hikeId,
          position: null,
          tracker,
          view: null,
          processing: null,
          recording: baseRecording,
          trailId: entry.trail.id,
        });
      }
    } else if (state.trailId !== entry.trail.id) {
      // The way down is another Trail: follow it from its top, keeping the recording.
      const tracker = startDescentTracker(entry.line);
      const result = position ? trackPosition(tracker, entry.line, entry.placed, position) : null;
      const processing =
        taskOwned || !position
          ? taskProcessing
          : processDeviationSample(startDeviationProcessing(), entry.line, position).state;
      setState({
        ...state,
        position,
        tracker: result?.tracker ?? tracker,
        view: result?.view ?? null,
        processing,
        trailId: entry.trail.id,
      });
    } else if (position && state.position !== position) {
      const result = trackPosition(state.tracker, entry.line, entry.placed, position);
      // The Deviation is measured to the nearest point of the whole Trail. The progress view's
      // location prefers the leg the hiker was on, which near a switchback can be further away.
      const processing = taskOwned
        ? taskProcessing
        : processDeviationSample(
            state.processing ?? startDeviationProcessing(),
            entry.line,
            position,
          ).state;
      const recording = recordPosition(state.recording, position, {
        placed: entry.placed,
        alongM: result?.view.location.distanceAlongM ?? null,
      });
      setState({
        hikeId,
        position,
        tracker: result?.tracker ?? state.tracker,
        view: result?.view ?? state.view,
        processing: processing ?? state.processing,
        recording,
        trailId: state.trailId,
      });
    }
  }

  const dismiss = useCallback(() => {
    setState((previous) =>
      previous && previous.view
        ? {
            ...previous,
            tracker: dismissEndSuggestion(previous.tracker),
            view: { ...previous.view, suggestEnd: false },
          }
        : previous,
    );
  }, []);

  const togglePause = useCallback((nowMs: number) => {
    setState((previous) => {
      if (!previous) return previous;
      const recording =
        previous.recording.pausedAtMs !== null
          ? resumeRecording(previous.recording, nowMs)
          : pauseRecording(previous.recording, nowMs);
      return { ...previous, recording };
    });
  }, []);

  const current = state && state.hikeId === hikeId ? state : null;

  // The Assistant's distance tool reads the same view as the panel (tools/liveHike.ts).
  useEffect(() => {
    publishLiveHike(
      current && current.view && entry
        ? { hikeId: current.hikeId, view: current.view, tracker: current.tracker, placed: entry.placed }
        : null,
    );
  }, [current, entry]);
  useEffect(() => () => publishLiveHike(null), []);
  const processing = taskOwned ? taskProcessing : current?.processing;
  const detector = processing?.detector;
  const deviation: DeviationView | null =
    processing?.toTrail && detector && isDeviation(detector)
      ? { startedMs: detector.startedMs, startedOffM: detector.startedOffM, toTrail: processing.toTrail }
      : null;
  // The simulation bar shows the same distance the Deviation is measured on.
  const offTrailM = processing?.toTrail?.offTrailM ?? null;
  return {
    view: current?.view ?? null,
    tracker: current?.tracker ?? restored?.tracker ?? startTracker(),
    recording: current?.recording ?? restored?.recording ?? (startedAt !== null ? startRecording(startedAt) : null),
    deviation,
    offTrailM,
    dismiss,
    togglePause,
  };
}

/** The map of one Destination with the hiker's position, and the Hike on top of it. */
function DestinationMap({
  pack,
  choices,
  onChooseDestination,
}: {
  pack: DestinationPack;
  choices: DestinationChoice[];
  onChooseDestination: (destinationId: string) => void;
}) {
  const s = useStrings(strings);
  const focused = useIsFocused();
  const { hike: anyHike, pendingMap, pendingSimulation } = useSyncExternalStore(hikeStore.subscribe, hikeStore.getSnapshot);
  const entries = useMemo(() => trailEntries(pack), [pack]);
  const hike: RunningHike | null =
    anyHike && anyHike.destinationId === pack.destination.id && entries.has(anyHike.trailId) ? anyHike : null;
  // The Trail climbed, and the one being followed now: the chosen way down once at the top.
  const climbedEntry = hike ? (entries.get(hike.trailId) ?? null) : null;
  const [toppedHikeId, setToppedHikeId] = useState<number | null>(null);
  const reachedTop = hike !== null && (toppedHikeId === hike.id || hike.restored?.reachedTop === true);
  const routeTrailId = hike ? activeTrailId(hike.trailId, hike.descentTrailId, reachedTop) : null;
  const entry = routeTrailId ? (entries.get(routeTrailId) ?? climbedEntry) : null;
  // Other Trails that share the climbed Trail's top: the ways down to choose from.
  const descentOptions = useMemo(() => {
    if (!hike) return [];
    const all = [...entries.values()].map((item) => ({ id: item.trail.id, line: item.line, name: item.trail.name }));
    return descentChoices(all, hike.trailId).map((item) => ({ id: item.id, name: item.name, lengthM: item.line.lengthM }));
  }, [entries, hike]);

  const [serviceHikeId, setServiceHikeId] = useState<number | null>(null);
  const taskOwned = hike !== null && serviceHikeId === hike.id;
  // The GPS runs while the Hike tab is in use or a Hike is running, never otherwise.
  const { permission, position: foregroundPosition, source, requestPermission, retry } = useHikerPosition({
    gps: !taskOwned && (focused || hike !== null),
  });
  const taskState = useSyncExternalStore(backgroundSnapshot.subscribe, backgroundSnapshot.getSnapshot);
  const matchingTask = taskOwned && taskState?.hikeId === String(hike.startedAt) ? taskState : null;
  const taskPosition = matchingTask?.latestPosition;
  const position = useMemo(
    () =>
      taskOwned
        ? taskPosition
          ? {
              ...taskPosition,
              accuracyM: taskPosition.accuracyM ?? null,
              altitudeM: taskPosition.altitudeM ?? null,
            }
          : null
        : foregroundPosition,
    [taskOwned, taskPosition, foregroundPosition],
  );
  const { view, tracker, recording, deviation, offTrailM, dismiss, togglePause } = useHikeTracking(
    hike?.id ?? null,
    hike?.startedAt ?? null,
    entry,
    position,
    matchingTask?.deviation ?? null,
    taskOwned,
    hike?.restored,
  );
  useDeviationAlerts(hike?.id ?? null, deviation, taskOwned);
  // Group Hike Alerts (#24): this phone's own Alerts out, other members' Alerts in.
  useSelfAlerts(hike?.id ?? null, deviation, position, taskOwned);
  // Group Hike (#23): this phone's dot on the other members' maps.
  useGroupPositionSharing(hike ? position : null);
  const sa = useStrings(alertStrings);
  const memberRecords = useMembers();
  const groupSessionView = useGroupSession();
  const [mode, setMode] = useState<HikeMode>('solo');
  const [memberName, setMemberName] = useMemberName();
  const [scanning, setScanning] = useState(false);
  const [lobbyRole, setLobbyRole] = useState<'leader' | 'member' | null>(null);
  const [crewNow, setCrewNow] = useState(() => Date.now());
  const hikeId = hike?.id ?? null;

  const hasGroupPresence =
    hike !== null &&
    (groupSessionView.hikeId === hike.id || Object.keys(memberRecords).length > 0);
  useEffect(() => {
    if (!hasGroupPresence) return;
    const timer = setInterval(() => setCrewNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [hasGroupPresence]);

  const members = useMemo<MapMember[]>(
    () =>
      Object.values(memberRecords).flatMap((member) => {
        if (!member.position) return [];
        const status = memberStatus(member);
        const away = isMemberOutOfRange(member, crewNow);
        const baseName = memberLabel(member, sa);
        const age = away ? formatLastSeenAge(member.lastSeenAt, crewNow, sa) : null;
        const label = away && status === 'ok' && age ? `${baseName} · ${age}` : baseName;
        const accessibilityLabel =
          status !== 'ok'
            ? fill(sa.memberDotAlert, { name: baseName })
            : away && age
              ? fill(sa.memberDotAway, { name: baseName, age })
              : fill(sa.memberDot, { name: baseName });
        return [
          {
            id: member.id,
            initials: initials(member.name),
            label,
            accessibilityLabel,
            latitude: member.position.latitude,
            longitude: member.position.longitude,
            outOfRange: away,
            dot: memberDot(status),
          },
        ];
      }),
    [memberRecords, sa, crewNow],
  );
  // The simulated member belongs to one Hike.
  useEffect(() => {
    if (hikeId === null) return;
    return removeSimulatedMember;
  }, [hikeId]);

  const map = useRef<HikeMapHandle>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pickedTrailId, setSelectedTrailId] = useState<string | null>(null);
  // Simulation mode (Settings) is the only place simulated walks and their controls appear.
  const { simulationMode: simulate, setSimulationMode, language } = usePreferences();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const ss = useStrings(shellStrings);
  const moduleTools = useHikeTools();
  // Full-screen Hike mode UI state, scoped to the active Hike so it resets cleanly between Hikes.
  const [hikeUi, setHikeUi] = useState<{
    hikeId: number | null;
    openTool: string | null;
    expanded: boolean;
    glance: boolean;
    statsOpen: boolean;
    timelapsePreview: boolean;
  }>({ hikeId: null, openTool: null, expanded: false, glance: false, statsOpen: false, timelapsePreview: false });
  const activeUi =
    hikeUi.hikeId === hikeId
      ? hikeUi
      : { hikeId, openTool: null, expanded: false, glance: false, statsOpen: false, timelapsePreview: false };
  const openTool = activeUi.openTool;
  const sheetExpanded = activeUi.expanded;
  const glance = activeUi.glance;
  const statsOpen = activeUi.statsOpen;
  const timelapsePreview = activeUi.timelapsePreview;

  // Post-Hike summary (with time-lapse replay) kept after Slide to end Hike until dismissed.
  const [summary, setSummary] = useState<{
    /** The saved Hike's id (its media folder), for caption edits. */
    id: string;
    trailId: string;
    trailName: string;
    ending?: HikeEnding;
    recording: HikeRecording;
    endedAtMs: number;
    memories: Memory[];
  } | null>(() => {
    // A Past hike chosen on another Destination opens here once this map is shown.
    const pending = anyHike ? null : peekPendingReplay(pack.destination.id);
    return pending
      ? {
          id: pending.id,
          trailId: pending.trailId,
          trailName: pending.trailName,
          ending: pending.ending,
          recording: pending.recording,
          endedAtMs: pending.endedAtMs,
          memories: pending.memories,
        }
      : null;
  });
  const { pendingReplayId, hikes: savedHikes } = useHikeHistory();
  const pendingReplay =
    !anyHike && pendingReplayId
      ? (savedHikes.find((saved) => saved.id === pendingReplayId && saved.destinationId === pack.destination.id) ?? null)
      : null;
  if (pendingReplay && summary?.id !== pendingReplay.id) {
    setSummary({
      id: pendingReplay.id,
      trailId: pendingReplay.trailId,
      trailName: pendingReplay.trailName,
      ending: pendingReplay.ending,
      recording: pendingReplay.recording,
      endedAtMs: pendingReplay.endedAtMs,
      memories: pendingReplay.memories,
    });
  }
  useEffect(() => {
    if (pendingReplay) requestReplay(null);
  }, [pendingReplay]);
  // Memories (#memories): the running Hike's photos and videos, the camera, the one opened
  // from its pin, and the one a replay or the strip is showing (its pin grows).
  const liveKey = hike ? hikeKey(hike.startedAt) : null;
  const liveMemories = useLiveMemories(liveKey);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [openedMemory, setOpenedMemory] = useState<Memory | null>(null);
  const [activeMemoryId, setActiveMemoryId] = useState<string | null>(null);
  const [droppedMemoryId, setDroppedMemoryId] = useState<string | null>(null);
  const [memoryNotice, setMemoryNotice] = useState<string | null>(null);
  const [descentAsk, setDescentAsk] = useState<{ hikeId: number | null; open: boolean; asked: boolean }>({
    hikeId: null,
    open: false,
    asked: false,
  });
  const [replayFrame, setReplayFrame] = useState<{
    path: [number, number][];
    point: TrackPoint;
  } | null>(null);
  // Special effects milestones: start (good luck), summit reached, and trail completed.
  const [milestoneState, setMilestoneState] = useState<{
    hikeId: number | null;
    summitShown: boolean;
    active: MilestonePayload | null;
  }>({ hikeId: null, summitShown: false, active: null });
  const activeMilestone = milestoneState.active;
  const dismissMilestone = useCallback(
    () => setMilestoneState((prev) => (prev.active ? { ...prev, active: null } : prev)),
    [],
  );

  const setOpenTool = useCallback(
    (next: string | null) =>
      setHikeUi((prev) => ({
        hikeId,
        openTool: next,
        expanded: prev.hikeId === hikeId && prev.openTool === next ? prev.expanded : false,
        glance: false,
        statsOpen: false,
        timelapsePreview: false,
      })),
    [hikeId],
  );
  const setSheetExpanded = useCallback(
    (expanded: boolean) =>
      setHikeUi((prev) => ({
        hikeId,
        openTool: prev.hikeId === hikeId ? prev.openTool : null,
        expanded,
        glance: false,
        statsOpen: false,
        timelapsePreview: false,
      })),
    [hikeId],
  );
  const setGlance = useCallback(
    (next: boolean) =>
      setHikeUi({
        hikeId,
        openTool: null,
        expanded: false,
        glance: next,
        statsOpen: false,
        timelapsePreview: false,
      }),
    [hikeId],
  );
  const setStatsOpen = useCallback(
    (next: boolean) =>
      setHikeUi({
        hikeId,
        openTool: null,
        expanded: false,
        glance: false,
        statsOpen: next,
        timelapsePreview: false,
      }),
    [hikeId],
  );
  const setTimelapsePreview = useCallback(
    (next: boolean) =>
      setHikeUi({
        hikeId,
        openTool: null,
        expanded: false,
        glance: false,
        statsOpen: false,
        timelapsePreview: next,
      }),
    [hikeId],
  );
  // The Hike whose map the hiker moved by hand; following resumes on re-center. Every Hike
  // starts in follow mode.
  const [unfollowedHikeId, setUnfollowedHikeId] = useState<number | null>(null);
  const [measured, setInset] = useState({ top: 0, bottom: 0 });
  // How far the hiker has turned the map from north-up, for the back-to-trail arrow.
  const [mapBearingDeg, setMapBearingDeg] = useState(0);

  // Sync the shell's full-screen Hike frame with the running Hike.
  const trailTitle = entry?.trail.name ?? '';
  useEffect(() => {
    setHikeRunning(hike !== null, trailTitle);
  }, [hike, trailTitle]);
  useEffect(() => () => setHikeRunning(false), []);

  // While Hike mode is on screen, openGuide() opens the Guides sheet in place (ADR 0003).
  useEffect(() => {
    if (!hike || !focused) {
      setGuideOpenHandler(null);
      return;
    }
    setGuideOpenHandler(() => {
      setHikeUi({
        hikeId: hike.id,
        openTool: 'guides',
        expanded: false,
        glance: false,
        statsOpen: false,
        timelapsePreview: false,
      });
    });
    return () => setGuideOpenHandler(null);
  }, [hike, focused]);

  // Hardware Back closes an open overlay or sheet first, then stays inside Hike mode.
  useEffect(() => {
    if (!hike || !focused) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeMilestone) {
        dismissMilestone();
        return true;
      }
      if (glance) return true;
      if (timelapsePreview) {
        setTimelapsePreview(false);
        return true;
      }
      if (statsOpen) {
        setStatsOpen(false);
        return true;
      }
      if (openTool !== null) {
        setOpenTool(null);
        return true;
      }
      return true;
    });
    return () => subscription.remove();
  }, [
    hike,
    focused,
    activeMilestone,
    dismissMilestone,
    glance,
    statsOpen,
    timelapsePreview,
    openTool,
    setOpenTool,
    setStatsOpen,
    setTimelapsePreview,
  ]);

  // The default pick is the first Trail, in the order the pack lists them; a picked Trail that
  // disappeared in a pack update falls back to it too.
  const pickable = useMemo(() => pack.trails.filter((trail) => entries.has(trail.id)), [pack.trails, entries]);
  const selectedTrailId = pickable.some((trail) => trail.id === pickedTrailId)
    ? pickedTrailId
    : (pickable[0]?.id ?? null);
  const follow = hike !== null && unfollowedHikeId !== hike.id;
  const membersAlerting = Object.values(memberRecords).some((member) => memberStatus(member) !== 'ok');
  const membersFlaring = Object.values(memberRecords).some((member) => memberStatus(member) === 'flare');

  // Own Deviation or any Flare closes the camera (a full-screen Modal), so the emergency is never hidden.
  // A teammate's Deviation alone waits until the camera closes.
  if (cameraOpen && (deviation !== null || membersFlaring)) setCameraOpen(false);
  // Any Deviation or Group Alert immediately wakes Glance, closes Live Stats (Phase 0 safety fix),
  // and clears celebratory overlays so Alerts are never hidden.
  if ((glance || statsOpen) && (deviation !== null || membersAlerting)) {
    setHikeUi({ hikeId, openTool: null, expanded: false, glance: false, statsOpen: false, timelapsePreview: false });
  }
  if (hike && activeMilestone && (deviation !== null || membersAlerting)) {
    setMilestoneState((prev) => ({ ...prev, active: null }));
  }

  // At a campsite, water source or halfway: "Add a Memory here?" over the map. Never while
  // someone needs help.
  const flareActive = useFlareActive();
  const { checkpoint: memoryCheckpoint, dismiss: dismissMemoryCheckpoint } = useMemorySuggestion({
    hike,
    entry,
    position,
    blocked: deviation !== null || membersAlerting || flareActive,
    taskOwned,
    taskTrack: matchingTask?.memory ?? null,
    memories: liveMemories,
  });

  // Trigger "Good luck" when a new Hike starts, and "Summit reached" once the hiker tops out.
  // A Hike restored from a checkpoint skips the start card so resuming doesn't replay it.
  if (hike && entry) {
    if (milestoneState.hikeId !== hike.id) {
      setMilestoneState({
        hikeId: hike.id,
        summitShown: hike.restored?.reachedTop === true,
        active: hike.restored ? null : { kind: 'start', trailName: entry.trail.name },
      });
    } else if (
      !milestoneState.summitShown &&
      deviation === null &&
      !membersAlerting &&
      hasReachedSummit({ placed: entry.placed, trailLengthM: entry.line.lengthM, view, position })
    ) {
      const summit = findSummitWaypoint(entry.placed);
      setMilestoneState({
        hikeId: hike.id,
        summitShown: true,
        active: {
          kind: 'summit',
          trailName: entry.trail.name,
          summitName: summit?.waypoint.name ?? null,
          elevationM: summit?.waypoint.elevationM ?? recording?.currentElevationM ?? recording?.maxElevationM ?? null,
          elevationGainM: recording?.elevationGainM,
          steps: recording?.steps,
        },
      });
    }
  }

  // The top of the climbed Trail: from here the chosen way down takes over.
  if (
    hike &&
    climbedEntry &&
    !reachedTop &&
    (view?.leg === 'down' ||
      hasReachedSummit({ placed: climbedEntry.placed, trailLengthM: climbedEntry.line.lengthM, view, position }))
  ) {
    setToppedHikeId(hike.id);
  }

  // "How are you heading down?" is asked on the summit card itself, while the hiker is at the
  // top. More's "Way down" row asks it again in the dock at any time.
  // Not while the summit card is up: it asks the same question.
  const descentOpen =
    hike !== null &&
    descentAsk.hikeId === hike.id &&
    descentAsk.open &&
    deviation === null &&
    activeMilestone?.kind !== 'summit';
  const descentTrail = hike?.descentTrailId ? (entries.get(hike.descentTrailId) ?? null) : null;

  const answerDescent = useCallback(
    (trailId: string | null) => {
      chooseDescent(trailId);
      setDescentAsk((prev) => ({ ...prev, open: false }));
      const chosen = trailId ? entries.get(trailId) : null;
      setMemoryNotice(chosen ? fill(s.descentChosen, { trail: chosen.trail.name }) : s.descentChosenSame);
    },
    [entries, s.descentChosen, s.descentChosenSame],
  );
  const openDescent = useCallback(() => {
    setOpenTool(null);
    if (hike) setDescentAsk({ hikeId: hike.id, open: true, asked: true });
  }, [hike, setOpenTool]);

  // The summit card stays underneath while it still asks for the way down.
  const captureAtSummit = useCallback(() => {
    if (descentOptions.length === 0) dismissMilestone();
    setCameraOpen(true);
  }, [descentOptions.length, dismissMilestone]);

  const summitCardShowing = activeMilestone?.kind === 'summit';
  // Tapping a Hike progress notification: back to the Hike, at the way-down question or at
  // More (where Slide to end Hike is), or with the camera open for a Memory.
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const action = actionOf(response.notification.request.content.data);
      if (!action || !hikeStore.getSnapshot().hike) return;
      restoreHike();
      focusTab('hike');
      // The summit card asks for the way down itself; the dock asks only once it is closed.
      if (action === 'way-down' && !summitCardShowing) openDescent();
      else if (action === 'end-hike') setOpenTool('more');
      else if (action === 'camera') {
        setOpenTool(null);
        dismissMemoryCheckpoint();
        if (summitCardShowing) captureAtSummit();
        else setCameraOpen(true);
      }
    });
    return () => subscription.remove();
  }, [openDescent, setOpenTool, summitCardShowing, dismissMemoryCheckpoint, captureAtSummit]);

  // The simulated walk goes down the chosen Trail too.
  const simulation = hike?.simulation ?? null;
  const simDescentId = hike?.descentTrailId ?? null;
  const appliedSimDescent = useRef<{ walk: SimulatedWalk | null; trailId: string | null }>({ walk: null, trailId: null });
  useEffect(() => {
    if (!simulation || !hike) return;
    const applied = appliedSimDescent.current;
    if (applied.walk === simulation && applied.trailId === simDescentId) return;
    const first = applied.walk !== simulation;
    appliedSimDescent.current = { walk: simulation, trailId: simDescentId };
    if (first && simDescentId === null) return;
    const target = entries.get(simDescentId ?? hike.trailId);
    if (target) simulation.setDescent(target.line, target.trail.id);
  }, [simulation, simDescentId, entries, hike]);

  // Background tracking (Android) checks for a Deviation against the Trail being followed.
  const hikeStartedAt = hike?.startedAt ?? null;
  useEffect(() => {
    if (Platform.OS !== 'android' || hikeStartedAt === null || !entry || !reachedTop) return;
    void backgroundState.retarget(String(hikeStartedAt), entry.line.coordinates, memoryStops(entry, s)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a language change must not restart the Deviation check
  }, [hikeStartedAt, entry, reachedTop]);

  // Hike progress notifications (progress/): at the summit, with the way-down question when
  // another Trail shares the top, and back near the jump-off. Shown only while Tahak is in the
  // background; the cards say it on screen.
  const progressChannel = useMemo(
    () => ({ name: s.progressChannelName, description: s.progressChannelDescription }),
    [s.progressChannelName, s.progressChannelDescription],
  );
  const summitHikeId = hike && reachedTop ? hike.id : null;
  // Read when the top is reached; later changes don't matter (the ledger allows one post).
  const summitFacts =
    summitHikeId !== null && climbedEntry && recording
      ? {
          name: findSummitWaypoint(climbedEntry.placed)?.waypoint.name ?? climbedEntry.trail.name,
          elevationM:
            findSummitWaypoint(climbedEntry.placed)?.waypoint.elevationM ?? recording.maxElevationM ?? null,
          movingTime: formatClock(getMovingSeconds(recording, recording.lastSampleMs)),
          wayDown: descentOptions.length > 0,
        }
      : null;
  useEffect(() => {
    const facts = summitFacts;
    if (summitHikeId === null || !facts || !progressLedger.claim(summitHikeId, 'summit')) return;
    void postProgress(
      summitNotice(s, {
        summitName: facts.name,
        elevationM: facts.elevationM,
        movingTime: facts.movingTime,
        hasWayDownChoice: facts.wayDown,
      }),
      progressChannel,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- posted once, at the top
  }, [summitHikeId, s, progressChannel]);

  const nearJumpOffHikeId = hike && view?.suggestEnd ? hike.id : null;
  const jumpOffName =
    entry?.placed.find((placed) => placed.waypoint.type === 'jump_off')?.waypoint.name ?? entry?.trail.name ?? '';
  useEffect(() => {
    if (nearJumpOffHikeId === null || !progressLedger.claim(nearJumpOffHikeId, 'jump-off')) return;
    void postProgress(jumpOffNotice(s, { jumpOffName }), progressChannel);
  }, [nearJumpOffHikeId, jumpOffName, s, progressChannel]);

  const activeGroup = hike !== null && groupSessionView.hikeId === hike.id ? groupSessionView.group : null;
  const groupActive =
    hike !== null &&
    ((activeGroup !== null && activeGroup.status !== 'none') ||
      Object.keys(memberRecords).length > 0 ||
      (simulate && !hike.simulation));

  // Unified walking-order roster (this phone + linked group members + any simulated member).
  const crewRows = useMemo(() => {
    if (!groupActive) return [];
    const inputs: CrewMemberInput[] = [];
    const seenIds = new Set<string>();
    if (activeGroup && Object.keys(activeGroup.members).length > 0) {
      for (const info of Object.values(activeGroup.members)) {
        seenIds.add(info.id);
        const isSelf = info.id === activeGroup.self.id;
        const live = isSelf ? null : (memberRecords[info.id] ?? null);
        inputs.push({
          id: info.id,
          name: info.name,
          isSelf,
          isLeader: info.id === activeGroup.leaderId,
          member: live,
          position: isSelf ? position : (live?.position ?? null),
        });
      }
    } else if (Object.keys(memberRecords).length > 0) {
      // Simulation mode demo member without a Nearby group: still show walking order with this phone.
      const selfName = memberName.trim() || s.soloHike;
      inputs.push({
        id: 'self-sim',
        name: selfName,
        isSelf: true,
        isLeader: true,
        member: null,
        position,
      });
    }
    for (const member of Object.values(memberRecords)) {
      if (seenIds.has(member.id)) continue;
      inputs.push({
        id: member.id,
        name: member.name,
        simulated: member.simulated,
        isSelf: false,
        isLeader: false,
        member,
        position: member.position,
      });
    }
    return buildCrewOrder({
      roster: inputs,
      selfPosition: position,
      trail: entry?.line ?? null,
      leg: view?.leg ?? 'up',
      now: crewNow,
    });
  }, [groupActive, activeGroup, memberRecords, memberName, s.soloHike, position, entry?.line, view?.leg, crewNow]);

  // The Wear OS app shows the same Hike on the wrist (apps/watch).
  const watchStartedAt = hike?.startedAt ?? null;
  const watchSimulated = hike !== null && (hike.restored ? hike.restored.simulated === true : hike.simulation !== null);
  const watchInput = useMemo(
    () =>
      watchStartedAt === null
        ? null
        : {
            startedAt: watchStartedAt,
            simulated: watchSimulated,
            view,
            deviation,
            position,
            crew: crewRows.map((row) => ({ ...row, initials: initials(row.name) })),
          },
    [watchStartedAt, watchSimulated, view, deviation, position, crewRows],
  );
  useWatchSync(watchInput, language);

  const crewSummary = useMemo(
    () =>
      summarizeCrew({
        groupStatus: activeGroup?.status ?? null,
        rows: crewRows,
        now: crewNow,
        ageStrings: sa,
      }),
    [activeGroup?.status, crewRows, crewNow, sa],
  );

  const crewStripAvatars = useMemo(
    () =>
      crewRows
        .filter((row) => !row.isSelf)
        .map((row) => ({ id: row.id, initials: initials(row.name), outOfRange: row.outOfRange })),
    [crewRows],
  );

  const leaderUnlinkCount =
    activeGroup && activeGroup.role === 'leader' && activeGroup.status === 'leading'
      ? Math.max(0, Object.keys(activeGroup.members).length - 1)
      : 0;

  const glanceGroupLine = useMemo(() => {
    if (!groupActive || crewRows.length === 0) return null;
    if (crewSummary.kind === 'reconnecting') return s.glanceGroupReconnecting;
    const awayCount = crewRows.filter((row) => !row.isSelf && row.outOfRange).length;
    if (awayCount > 0) return fill(s.glanceGroupAway, { count: String(awayCount) });
    return fill(s.glanceGroupAll, { count: String(crewRows.length) });
  }, [groupActive, crewRows, crewSummary.kind, s.glanceGroupReconnecting, s.glanceGroupAway, s.glanceGroupAll]);

  // The dock keeps three buttons: Ask, the camera, More. Every other tool is a tile at the
  // top of More (Group lives directly on the map in CrewStrip now, and no orange badge sits on More).
  const { dockLeft, dockRight, moreShortcuts } = useMemo(() => {
    const modules: DockToolItem[] = moduleTools.map((tool) => ({
      id: tool.id,
      label: tool.label[language],
      icon: tool.icon,
      primary: tool.primary,
    }));
    const left = modules.find((tool) => tool.id === 'ask') ?? modules[0] ?? null;
    const shortcuts: DockToolItem[] = modules.filter((tool) => tool !== left);
    shortcuts.push({ id: 'waypoints', label: s.toolWaypoints, icon: 'flag-variant-outline' });
    // Keep Group reachable in More only during a real GPS Hike in Simulation Mode with no
    // crew yet, so the demo "Add simulated member" control stays accessible.
    if (simulate && hike && !hike.simulation && crewRows.length === 0) {
      shortcuts.push({ id: 'group', label: s.toolGroup, icon: 'account-group-outline' });
    }
    const right: DockToolItem = {
      id: 'more',
      label: s.toolMore,
      icon: 'dots-horizontal',
    };
    return { dockLeft: left, dockRight: right, moreShortcuts: shortcuts };
  }, [moduleTools, language, s.toolWaypoints, s.toolGroup, s.toolMore, simulate, hike, crewRows.length]);
  // The map runs under the floating header; overlays start below it.
  // During time-lapse preview, hide the non-alert top chrome so the map and MemoryCard have room,
  // while keeping Deviation and Group Alerts always visible (ADR 0004).
  const headerBottom = insets.top + FLOATING_HEADER_HEIGHT;
  const showTop = (hike !== null && !timelapsePreview) || deviation !== null || membersAlerting;
  // During a Hike the top banner shares the header row with SOS (stopping short of it),
  // and the Simulation chip sits directly below the banner.
  const topStart = hike && !timelapsePreview ? insets.top + HEADER_ROW_TOP : headerBottom;
  const topInset = topStart + (showTop ? measured.top : 0);
  const inset = useMemo(() => ({ top: topInset, bottom: measured.bottom }), [topInset, measured.bottom]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!memoryNotice) return;
    const timer = setTimeout(() => setMemoryNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [memoryNotice]);
  useEffect(() => {
    if (!droppedMemoryId) return;
    const timer = setTimeout(() => setDroppedMemoryId(null), 1200);
    return () => clearTimeout(timer);
  }, [droppedMemoryId]);

  const start = useCallback(
    // Resolves once the background-location explanation (#62) is answered, or at once when
    // there is none, so a Group Hike's QR sheet (#23) never opens on top of it.
    (trailId: string | null, options: { simulated: boolean; speed?: number; startFraction?: number; backgroundDelay?: number }): Promise<void> => {
      const chosen = trailId ? entries.get(trailId) : undefined;
      if (!chosen) return Promise.resolve();
      startHike({
        destinationId: pack.destination.id,
        trailId: chosen.trail.id,
        trail: chosen.line,
        ...options,
      });
      const id = hikeStore.getSnapshot().hike?.id;
      if ((!options.simulated || options.backgroundDelay !== undefined) && Platform.OS === 'android' && id != null) {
        return new Promise<void>((answered) => Alert.alert(s.backgroundTitle, s.backgroundRationale, [
          { text: s.notNow, style: 'cancel', onPress: () => {
            if (hikeStore.getSnapshot().hike?.id !== id) return answered();
            Alert.alert(s.backgroundFallback, undefined, [{ text: s.okay, onPress: () => answered() }], { onDismiss: answered });
          } },
          { text: s.allowLocation, onPress: () => {
            answered();
            if (hikeStore.getSnapshot().hike?.id !== id) return;
            const active = hikeStore.getSnapshot().hike;
            if (!active || active.id !== id) return;
            // The Hike progress notifications the background task may post (screen off).
            const summit = findSummitWaypoint(chosen.placed);
            const hasWayDown =
              descentChoices([...entries.values()].map((item) => ({ id: item.trail.id, line: item.line })), chosen.trail.id).length > 0;
            const progressText = {
              channel: { name: s.progressChannelName, description: s.progressChannelDescription },
              summit: summitNotice(s, {
                summitName: summit?.waypoint.name ?? chosen.trail.name,
                elevationM: summit?.waypoint.elevationM ?? null,
                movingTime: '{time}',
                hasWayDownChoice: hasWayDown,
              }),
              jumpOff: jumpOffNotice(s, {
                jumpOffName: chosen.placed.find((placed) => placed.waypoint.type === 'jump_off')?.waypoint.name ?? chosen.trail.name,
              }),
            };
            void backgroundState.open(String(active.startedAt), active.startedAt, chosen.line.coordinates, { title: s.deviationNotificationTitle, body: s.deviationNotificationBody }, options.backgroundDelay !== undefined ? buildBenchTimeline(chosen.line, active.startedAt, options.backgroundDelay) : undefined, progressText, { channel: { name: s.memoryChannelName, description: s.memoryChannelDescription }, stops: memoryStops(chosen, s) })
              .then(() => hikeStore.getSnapshot().hike?.id === id
                ? hikeLocationLifecycle.start({ title: s.backgroundNotificationTitle, body: s.backgroundNotificationBody })
                : 'permission-denied' as const)
              .then((result) => {
                if (result === 'started' && hikeStore.getSnapshot().hike?.id === id) setServiceHikeId(id);
                if (result === 'permission-denied' && hikeStore.getSnapshot().hike?.id === id) Alert.alert(s.backgroundFallback);
              }).catch(() => {
                if (hikeStore.getSnapshot().hike?.id === id) Alert.alert(s.backgroundFallback);
              });
          } },
        ], { onDismiss: answered }));
      }
      return Promise.resolve();
    },
    [entries, pack.destination.id, s],
  );

  // tahak://hike/simulate: start the simulated walk on the requested (or first) Trail.
  useEffect(() => {
    if (!pendingSimulation) return;
    // A simulated walk only ever runs in Simulation mode, so its controls and frame show.
    setSimulationMode(true);
    const trailId = pendingSimulation.trailId ?? pickable[0]?.id ?? null;
    if (trailId && entries.has(trailId)) {
      start(trailId, {
        simulated: true,
        speed: pendingSimulation.speed,
        startFraction: pendingSimulation.startFraction,
        backgroundDelay: __DEV__ && Platform.OS === 'android' ? pendingSimulation.backgroundDelay : undefined,
      });
    } else {
      clearPendingSimulation();
    }
  }, [pendingSimulation, entries, pickable, start, setSimulationMode]);

  // Group Hike (#23). The nearby-devices permission is asked before the Hike starts, and the
  // group starts after the background-location explanation (#62) is answered, so no dialog
  // or QR sheet stacks on another.
  const groupReady = useCallback(async () => {
    if (!groupHikeAvailable()) {
      Alert.alert(sa.groupTitle, sa.groupErrorUnavailable);
      return false;
    }
    if (!(await requestNearbyPermissions().catch(() => false))) {
      Alert.alert(sa.groupTitle, sa.groupErrorPermission);
      return false;
    }
    return true;
  }, [sa.groupErrorPermission, sa.groupErrorUnavailable, sa.groupTitle]);

  // Pre-Hike coverage notice (e.g. Mt. Ulap's mapped Trail ends at the summit).
  const confirmTrailNotice = useCallback(
    (trailId: string | null) =>
      confirmPreHikeNotice(
        pack.destination.id,
        trailId,
        () =>
          new Promise<boolean>((resolve) => {
            Alert.alert(
              s.ulapNoticeTitle,
              s.ulapNoticeBody,
              [
                { text: s.pastHikeCancel, style: 'cancel', onPress: () => resolve(false) },
                { text: s.ulapNoticeStart, onPress: () => resolve(true) },
              ],
              { cancelable: true, onDismiss: () => resolve(false) },
            );

          }),
      ),
    [pack.destination.id, s.ulapNoticeTitle, s.ulapNoticeBody, s.pastHikeCancel, s.ulapNoticeStart],
  );

  const [appliedMap, setAppliedMap] = useState<typeof pendingMap>(null);
  if (
    focused &&
    !anyHike &&
    pendingMap &&
    pendingMap !== appliedMap &&
    pendingMap.destinationId === pack.destination.id
  ) {
    setAppliedMap(pendingMap);
    setSummary(null);
    setSelectedTrailId(pendingMap.trailId);
    if (pendingMap.mode) setMode(pendingMap.mode);
  }

  // Consume once, only after the requested map is in front. Keep all ordinary start notices.
  useEffect(() => {
    if (
      !focused ||
      anyHike ||
      !pendingMap ||
      pendingMap.destinationId !== pack.destination.id ||
      hikeStore.getSnapshot().pendingMap !== pendingMap
    )
      return;
    onChooseDestination(pendingMap.destinationId);
    requestMap(null);
    if (pendingMap.replayId) {
      requestReplay(pendingMap.replayId);
      return;
    }

    if (pendingMap.start && entries.has(pendingMap.trailId)) {
      void confirmTrailNotice(pendingMap.trailId).then((proceed) => {
        if (proceed && !hikeStore.getSnapshot().hike) void start(pendingMap.trailId, { simulated: simulate });
      });
    }
  }, [
    focused,
    anyHike,
    pendingMap,
    pack.destination.id,
    entries,
    confirmTrailNotice,
    start,
    simulate,
    onChooseDestination,
  ]);

  // Phase 2: Gather in a lobby first, then start the Hike clock together.
  // Pre-Hike trail notices (e.g. Mt. Ulap) are confirmed once on Start Hike in startFromLobby.
  const startGroup = useCallback(async () => {
    if (!selectedTrailId) return;
    if (!(await groupReady())) return;
    setLobbyRole('leader');
    void groupSession.openLead(memberName, {
      destinationId: pack.destination.id,
      trailId: selectedTrailId,
    });
  }, [groupReady, selectedTrailId, memberName, pack.destination.id]);

  const joinScanned = useCallback(
    async (qr: string) => {
      setScanning(false);
      if (!(await groupReady())) return;
      const decoded = decodeJoinCode(qr);
      if (decoded?.destinationId && decoded.trailId) {
        if (decoded.destinationId === pack.destination.id && entries.has(decoded.trailId)) {
          setSelectedTrailId(decoded.trailId);
        } else if (choices.some((choice) => choice.id === decoded.destinationId)) {
          onChooseDestination(decoded.destinationId);
        }
      }
      setLobbyRole('member');
      void groupSession.openJoin(memberName, qr);
    },
    [groupReady, memberName, pack.destination.id, entries, choices, onChooseDestination],
  );

  // If a joiner scanned a QR for another downloaded Destination, DestinationMap remounts for
  // that Destination while groupSession stays open with hikeId === null. Re-adopt the lobby
  // and select the leader's Trail automatically.
  const preHikeLobbyOpen =
    !hike &&
    groupSessionView.hikeId === null &&
    (groupSessionView.group !== null || groupSessionView.busy || groupSessionView.error !== null);
  const effectiveLobbyRole: 'leader' | 'member' | null =
    lobbyRole ?? (preHikeLobbyOpen ? (groupSessionView.group?.role ?? 'member') : null);
  const qrRoute = groupSessionView.route;
  const [appliedQrRoute, setAppliedQrRoute] = useState<typeof qrRoute>(null);
  if (
    preHikeLobbyOpen &&
    qrRoute &&
    qrRoute !== appliedQrRoute &&
    qrRoute.destinationId === pack.destination.id &&
    entries.has(qrRoute.trailId)
  ) {
    setAppliedQrRoute(qrRoute);
    setSelectedTrailId(qrRoute.trailId);
  }

  const lobbyTrailId =
    qrRoute && qrRoute.destinationId === pack.destination.id && entries.has(qrRoute.trailId)
      ? qrRoute.trailId
      : selectedTrailId;
  const lobbyTrailName = (lobbyTrailId ? entries.get(lobbyTrailId)?.trail.name : null) ?? '';
  const lobbyMissingDest =
    effectiveLobbyRole === 'member' &&
    qrRoute &&
    !choices.some((choice) => choice.id === qrRoute.destinationId)
      ? qrRoute.destinationId
          .replace(/^mt-/i, 'Mt. ')
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
      : null;
  const lobbyTrailMatches: boolean | null =
    effectiveLobbyRole === 'member' && qrRoute
      ? qrRoute.destinationId === pack.destination.id && qrRoute.trailId === lobbyTrailId
      : null;

  const startFromLobby = useCallback(async () => {
    const targetTrailId = lobbyTrailId;
    if (!targetTrailId) return;
    if (!(await confirmTrailNotice(targetTrailId))) return;
    setLobbyRole(null);
    setSummary(null);
    const asked = start(targetTrailId, { simulated: simulate });
    const id = hikeStore.getSnapshot().hike?.id;
    if (id != null) groupSession.bindHike(id);
    await asked;
  }, [lobbyTrailId, confirmTrailNotice, start, simulate]);

  const startSoloFromLobby = useCallback(async () => {
    setLobbyRole(null);
    await groupSession.end();
    if (!selectedTrailId) return;
    if (!(await confirmTrailNotice(selectedTrailId))) return;
    setSummary(null);
    void start(selectedTrailId, { simulated: simulate });
  }, [selectedTrailId, confirmTrailNotice, start, simulate]);

  const closeLobby = useCallback(() => {
    setLobbyRole(null);
    // Backing out before a Hike starts closes the temporary lobby link.
    if (!hikeStore.getSnapshot().hike) {
      void groupSession.end();
    }
  }, []);

  const recenter = useCallback(async () => {
    setUnfollowedHikeId(null);
    if (position) {
      map.current?.centerOn(position);
      return;
    }
    // Without permission the panel already explains how to allow location.
    if (permission !== 'granted') return;
    const { servicesEnabled } = await retry();
    setNotice(servicesEnabled ? s.noFix : s.servicesOff);
  }, [permission, position, retry, s.noFix, s.servicesOff]);

  const showMember = useCallback(
    (at: AlertPosition) => {
      setOpenTool(null);
      setUnfollowedHikeId(hike?.id ?? null);
      map.current?.centerOn(at);
    },
    [hike?.id, setOpenTool],
  );

  const showWaypoint = useCallback(
    (waypoint: Waypoint) => {
      setOpenTool(null);
      setUnfollowedHikeId(hike?.id ?? null);
      map.current?.centerOn({ latitude: waypoint.latitude, longitude: waypoint.longitude });
    },
    [hike?.id, setOpenTool],
  );

  const resetNorth = useCallback(() => {
    map.current?.resetNorth();
  }, []);

  const selectTool = useCallback((id: string) => setOpenTool(id), [setOpenTool]);
  const closeTool = useCallback(() => setOpenTool(null), [setOpenTool]);
  const openGlance = useCallback(() => setGlance(true), [setGlance]);

  const minimizeToApp = useCallback(() => {
    setOpenTool(null);
    minimizeHike();
    focusTab('explore');
  }, [setOpenTool]);

  const openLostGuide = useCallback(() => {
    openGuide('lost-on-the-trail');
  }, []);

  const handleTogglePause = useCallback(() => {
    const nowMs = Date.now();
    const currentlyPaused = recording?.pausedAtMs !== null;
    togglePause(nowMs);
    if (hike?.simulation) {
      if (currentlyPaused) hike.simulation.resume();
      else hike.simulation.pause();
    }
  }, [hike, recording?.pausedAtMs, togglePause]);

  // Persist the running Hike at least every 30 s, at each Memory, on key state changes,
  // and whenever the app leaves the foreground so an Android kill loses at most 30 s.
  const checkpointDraft = useMemo<RunningHikeCheckpoint | null>(() => {
    if (!hike || !entry || !recording) return null;
    const routeName =
      climbedEntry && climbedEntry.trail.id !== entry.trail.id
        ? fill(s.routeUpDown, { up: climbedEntry.trail.name, down: entry.trail.name })
        : entry.trail.name;
    return {
      version: 1,
      destinationId: pack.destination.id,
      destinationName: pack.destination.name,
      trailId: hike.trailId,
      trailName: routeName,
      descentTrailId: hike.descentTrailId,
      reachedTop,
      simulated: hike.restored ? hike.restored.simulated : hike.simulation !== null,
      startedAt: hike.startedAt,
      savedAtMs: recording.lastSampleMs,
      recording,
      tracker,
      memories: liveMemories,
    };
  }, [
    hike,
    entry,
    climbedEntry,
    recording,
    tracker,
    liveMemories,
    pack.destination.id,
    pack.destination.name,
    reachedTop,
    s.routeUpDown,
  ]);
  const checkpointRef = useRef<RunningHikeCheckpoint | null>(null);
  useEffect(() => {
    checkpointRef.current = checkpointDraft;
  }, [checkpointDraft]);

  const saveCheckpointNow = useCallback(() => {
    const draft = checkpointRef.current;
    if (!draft) return;
    void runningCheckpointStore.save({ ...draft, savedAtMs: Date.now() }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (hikeId === null) return;
    const timer = setInterval(saveCheckpointNow, CHECKPOINT_INTERVAL_MS);
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') saveCheckpointNow();
    });
    return () => {
      clearInterval(timer);
      appStateSub.remove();
    };
  }, [hikeId, saveCheckpointNow]);

  // Save on start and immediately when a Memory is added or edited, or descent/top/pause changes.
  // Periodic saves run every 30 s above so every GPS fix does not thrash AsyncStorage.
  const pausedAtMs = recording?.pausedAtMs ?? null;
  const descentTrailId = hike?.descentTrailId ?? null;
  useEffect(() => {
    if (hikeId === null) return;
    saveCheckpointNow();
  }, [hikeId, liveMemories, descentTrailId, reachedTop, pausedAtMs, saveCheckpointNow]);

  const confirmDropOldest = useCallback(
    (toDrop: SavedHike[]) =>
      new Promise<boolean>((resolve) => {
        Alert.alert(
          s.historyLimitTitle,
          fill(s.historyLimitBody, {
            count: MAX_SAVED_HIKES,
            oldest: toDrop[0]?.trailName ?? '',
          }),
          [
            { text: s.historyKeepAll, style: 'cancel', onPress: () => resolve(false) },
            { text: s.historyRemoveOldest, style: 'destructive', onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) },
        );
      }),
    [s.historyLimitTitle, s.historyLimitBody, s.historyKeepAll, s.historyRemoveOldest],
  );

  const finishHike = useCallback(() => {
    if (hike && entry && recording) {
      const endedAtMs = Date.now();
      // A traverse is named by both Trails: "New Trail → Old Trail".
      const routeName =
        climbedEntry && climbedEntry.trail.id !== entry.trail.id
          ? fill(s.routeUpDown, { up: climbedEntry.trail.name, down: entry.trail.name })
          : entry.trail.name;
      const details = describeEnding({
        recording,
        climbedTrail: (climbedEntry ?? entry).line,
        climbedPlaced: (climbedEntry ?? entry).placed,
        descentTrail: entry.line,
        reachedTop,
      });
      const { ending } = details;
      const key = hikeKey(hike.startedAt);
      const memories = takeLiveMemories(key);
      setSummary({ id: key, trailId: hike.trailId, trailName: routeName, ending, recording, endedAtMs, memories });
      // Kept in Past hikes when there is something to look back on.
      if (recording.track.length >= 2 || memories.length > 0) {
        const saved: SavedHike = {
          id: key,
          destinationId: pack.destination.id,
          destinationName: pack.destination.name,
          simulated: hike.restored ? hike.restored.simulated : hike.simulation !== null,
          trailId: hike.trailId,
          trailName: routeName,
          endedAtMs,
          ...details,
          recording,
          memories,
        };
        void saveHike(saved, { confirmDropOldest }).catch(() => {
          Alert.alert(s.pastHikes, s.historySaveFailed);
        });
      }
      setMilestoneState({
        hikeId: null,
        summitShown: false,
        active:
          ending === 'ended_partway'
            ? null
            : {
                kind: 'complete',
                ending,
                trailName: routeName,
                distanceM: recording.distanceM,
                steps: recording.steps,
                elevationGainM: recording.elevationGainM,
                movingS: getMovingSeconds(recording, endedAtMs),
              },
      });
    }
    setCameraOpen(false);
    setOpenedMemory(null);
    void dismissProgressNotifications();
    endHike();
  }, [
    hike,
    entry,
    climbedEntry,
    recording,
    reachedTop,
    pack.destination.id,
    pack.destination.name,
    s.routeUpDown,
    s.pastHikes,
    s.historySaveFailed,
    confirmDropOldest,
  ]);

  // Where the hiker is now, for the camera's stamp and caption ideas (read at the shutter).
  const captureContext = useMemo<CaptureContext | null>(() => {
    if (!entry || !recording) return null;
    const last = recording.track[recording.track.length - 1];
    const spot = position ?? (last ? { latitude: last.latitude, longitude: last.longitude } : null);
    const places = entry.placed.map((placed) => ({
      name: placed.waypoint.name,
      latitude: placed.waypoint.latitude,
      longitude: placed.waypoint.longitude,
    }));
    return {
      trailName: entry.trail.name,
      placeName: spot ? nearestPlaceName(places, spot) : undefined,
      distanceM: recording.distanceM,
      elevationM: recording.currentElevationM ?? undefined,
      spot: spot ? { latitude: spot.latitude, longitude: spot.longitude } : null,
    };
  }, [entry, recording, position]);

  // A photo or video from the camera becomes a Memory at the spot where the shutter was pressed.
  const captureMemory = useCallback(
    async (media: CapturedMedia) => {
      setCameraOpen(false);
      const at = media.at ?? captureContext;
      if (!hike || !at) {
        deleteMemoryMedia([media.uri]);
        return;
      }
      if (!at.spot) {
        deleteMemoryMedia([media.uri]);
        setMemoryNotice(s.memoryNoPosition);
        return;
      }
      const key = hikeKey(hike.startedAt);
      const capturedAtMs = Date.now();
      const id = memoryId(capturedAtMs, getLiveMemories(key));
      setMemoryNotice(s.memorySaving);
      try {
        const stored = await storeMemoryMedia(key, id, media.kind, media.uri);
        addLiveMemory(key, {
          id,
          kind: media.kind,
          uri: stored.uri,
          thumbnailUri: stored.thumbnailUri,
          latitude: at.spot.latitude,
          longitude: at.spot.longitude,
          capturedAtMs,
          distanceM: at.distanceM,
          durationS: media.durationS,
          ...(media.caption
            ? { caption: media.caption, ...(media.captionAt ? { captionAt: media.captionAt } : {}) }
            : {}),
          trailName: at.trailName,
          ...(at.placeName ? { placeName: at.placeName } : {}),
          ...(typeof at.elevationM === 'number' ? { elevationM: at.elevationM } : {}),
        });
        setMemoryNotice(null);
        setDroppedMemoryId(id);
      } catch {
        deleteMemoryMedia([media.uri]);
        setMemoryNotice(s.memorySaveFailed);
      }
    },
    [hike, captureContext, s.memoryNoPosition, s.memorySaving, s.memorySaveFailed],
  );

  const editLiveCaption = useCallback(
    (id: string, patch: MemoryPatch) => {
      if (liveKey) updateLiveMemory(liveKey, id, patch);
    },
    [liveKey],
  );

  const editSummaryCaption = useCallback(
    (id: string, patch: MemoryPatch) => {
      setSummary((current) =>
        current ? { ...current, memories: patchMemory(current.memories, id, patch) } : current,
      );
      if (summary) void updateSavedMemory(summary.id, id, patch);
    },
    [summary],
  );

  const addMember = useCallback(() => {
    if (!hike || !entry) return;
    const sim = hike.simulation?.getSnapshot();
    addSimulatedMember({
      trail: entry.line,
      trailId: entry.trail.id,
      speed: sim?.speed ?? 15,
      startFraction: sim && sim.durationS > 0 ? sim.tS / sim.durationS : 0,
    });
  }, [hike, entry]);

  const onBottomLayout = useCallback((event: LayoutChangeEvent) => {
    const bottom = Math.round(event.nativeEvent.layout.height) + 12;
    setInset((current) => (current.bottom === bottom ? current : { ...current, bottom }));
  }, []);
  const onTopLayout = useCallback((event: LayoutChangeEvent) => {
    const top = Math.round(event.nativeEvent.layout.height) + 12;
    setInset((current) => (current.top === top ? current : { ...current, top }));
  }, []);

  const activeModuleTool = openTool ? moduleTools.find((tool) => tool.id === openTool) ?? null : null;
  const activeSheetMeta: { icon: IconName; title: string; subtitle: string } | null =
    hike && entry && openTool
      ? activeModuleTool
        ? {
            icon: activeModuleTool.icon,
            title: activeModuleTool.label[language],
            subtitle: fill(s.hikeOn, { trail: entry.trail.name }),
          }
        : openTool === 'waypoints'
          ? {
              icon: 'flag-variant-outline',
              title: s.toolWaypoints,
              subtitle: fill(s.waypointsSubtitle, {
                trail: entry.trail.name,
                percent: view ? Math.round(view.progress * 100) : 0,
              }),
            }
          : openTool === 'group'
            ? {
                icon: 'account-group',
                title: sa.groupTitle,
                subtitle: (() => {
                  if (activeGroup && crewRows.length > 0) {
                    if (activeGroup.role === 'leader') {
                      return fill(sa.youLead, { count: String(crewRows.length) });
                    }
                    const leader = activeGroup.leaderId ? activeGroup.members[activeGroup.leaderId] : null;
                    if (leader) {
                      return fill(sa.leads, { name: leader.name, count: String(crewRows.length) });
                    }
                  }
                  return s.groupSubtitle;
                })(),
              }
            : {
                icon: 'dots-horizontal',
                title: s.toolMore,
                subtitle: fill(s.hikeOn, { trail: entry.trail.name }),
              }
      : null;

  return (
    <View style={styles.fill}>
      <HikeMap
        ref={map}
        pack={pack}
        position={position}
        activeTrailId={routeTrailId ?? summary?.trailId ?? null}
        nextWaypointId={view?.next?.waypoint.id ?? null}
        // A Deviation dashes the Trail line until the hiker is back (ADR 0004: never red alone).
        trailDashed={deviation !== null}
        follow={follow && !timelapsePreview}
        members={members}
        onMemberPress={showMember}
        onUserMove={() => setUnfollowedHikeId(hike?.id ?? null)}
        onBearingChange={setMapBearingDeg}
        inset={inset}
        replay={replayFrame}
        memories={hike ? liveMemories : (summary?.memories ?? NO_MEMORIES)}
        activeMemoryId={openedMemory?.id ?? activeMemoryId}
        droppedMemoryId={droppedMemoryId}
        onMemoryPress={hike ? setOpenedMemory : undefined}
      />
      {hike ? <KeepScreenOn /> : null}
      {simulate ? (
        // Simulation mode frames the whole map, so it can't be taken for a real Hike.
        <View pointerEvents="none" style={[styles.simFrame, { borderColor: colors.gps }]}>
          {/* During a simulated walk the merged Simulation · N× chip sits under the progress banner. */}
          {hike?.simulation ? null : (
            <View
              style={[
                styles.simTag,
                { top: insets.top + 18, left: Math.max(16, insets.left + 8), backgroundColor: colors.gps },
              ]}
            >
              <Text style={[textStyles.labelStrong, { color: colors.onPrimary }]}>{ss.simulationTag}</Text>
            </View>
          )}
        </View>
      ) : null}
      {showTop && !glance && !statsOpen ? (
        <View
          style={[
            styles.top,
            {
              top: topStart,
              left: Math.max(12, insets.left + 8),
              right: Math.max(12, insets.right + 8),
            },
          ]}
          onLayout={onTopLayout}
          pointerEvents="box-none"
        >
          {hike && (deviation || !timelapsePreview) ? (
            // One slot: a Deviation takes the next Waypoint's place, so alerts never stack.
            // Shares the header row and stops short of SOS, which stays uncovered (ADR 0004).
            <View style={timelapsePreview ? undefined : styles.besideSos}>
            {deviation ? (
              <DeviationBanner
                offTrailM={deviation.toTrail.offTrailM}
                bearingDeg={deviation.toTrail.bearingToNearestDeg}
                mapBearingDeg={mapBearingDeg}
              />
            ) : (
              <NextWaypointBanner
                view={view}
                placed={entry?.placed}
                trailLengthM={entry?.line.lengthM}
                onPress={() => setOpenTool('waypoints')}
              />
            )}
            </View>
          ) : null}
          {hike && !timelapsePreview && membersAlerting ? (
            <GroupAlertBanners
              selfPosition={position}
              compact={deviation !== null}
              onShowOnMap={showMember}
              onOpenGuides={() => setOpenTool('guides')}
              onOpenGroup={() => setOpenTool('group')}
            />
          ) : hike && !timelapsePreview && groupActive && !deviation && crewRows.length > 0 ? (
            <CrewStrip
              avatars={crewStripAvatars}
              state={crewSummary}
              onPress={() => setOpenTool('group')}
            />
          ) : null}
          {hike?.simulation && !timelapsePreview ? (
            <SimulationBar walk={hike.simulation} offTrailM={offTrailM}>
              <SimulatedMemberControls onAdd={addMember} />
            </SimulationBar>
          ) : null}
          {(!hike || timelapsePreview) && membersAlerting ? (
            <GroupAlertBanners
              selfPosition={position}
              compact={deviation !== null}
              onShowOnMap={showMember}
              onOpenGuides={() => setOpenTool('guides')}
              onOpenGroup={() => setOpenTool('group')}
            />
          ) : null}
        </View>
      ) : null}

      {hike && entry && recording ? (
        glance ? (
          <GlanceOverlay
            startedAt={hike.startedAt}
            view={view}
            groupStatusLine={glanceGroupLine}
            onUnlock={() => setGlance(false)}
          />
        ) : statsOpen ? (
          <LiveStatsOverlay
            trailName={entry.trail.name}
            recording={recording}
            topClearance={headerBottom}
            onTogglePause={handleTogglePause}
            onOpenTimelapse={() => setTimelapsePreview(true)}
            onCollapse={() => setStatsOpen(false)}
          />
        ) : timelapsePreview ? (
          <HikeSummarySheet
            trailName={entry.trail.name}
            recording={recording}
            endedAtMs={recording.lastSampleMs}
            preview
            memories={liveMemories}
            topClearance={topInset}
            onEditCaption={editLiveCaption}
            onActiveMemory={setActiveMemoryId}
            onFrame={setReplayFrame}
            onClose={() => setTimelapsePreview(false)}
            onLayout={onBottomLayout}
          />
        ) : activeSheetMeta ? (
          <ToolSheet
            icon={activeSheetMeta.icon}
            title={activeSheetMeta.title}
            subtitle={activeSheetMeta.subtitle}
            expanded={sheetExpanded}
            topClearance={headerBottom}
            onExpandedChange={setSheetExpanded}
            onClose={closeTool}
            onLayout={onBottomLayout}
          >
            {activeModuleTool ? (
              <activeModuleTool.Sheet
                destinationId={pack.destination.id}
                nextWaypointName={view?.next?.waypoint.name ?? null}
                inDeviation={deviation !== null}
                onExpand={() => setSheetExpanded(true)}
                onClose={closeTool}
              />
            ) : openTool === 'waypoints' ? (
              <WaypointsSheet
                placed={entry.placed}
                trailLengthM={entry.line.lengthM}
                view={view}
                onShowWaypoint={showWaypoint}
              />
            ) : openTool === 'group' ? (
              <GroupHikeSheet
                hikeId={hike.id}
                rows={crewRows}
                now={crewNow}
                showSimMemberControls={simulate && !hike.simulation}
                onAddSimulatedMember={addMember}
                onAddSomeone={() => {
                  setOpenTool(null);
                  setLobbyRole('leader');
                }}
                onShowMember={showMember}
                onLeftGroup={() => setOpenTool(null)}
              />
            ) : (
              <MoreSheet
                destinationId={pack.destination.id}
                shortcuts={moreShortcuts}
                onShortcut={selectTool}
                descent={
                  descentOptions.length > 0
                    ? { label: descentTrail ? descentTrail.trail.name : s.descentMoreSame, onPress: openDescent }
                    : null
                }
                leaderUnlinkCount={leaderUnlinkCount}
                onGlance={openGlance}
                onMinimize={minimizeToApp}
                onEnd={finishHike}
              />
            )}
          </ToolSheet>
        ) : (
          <View style={styles.hikeBottom} pointerEvents="box-none" onLayout={onBottomLayout}>
            {memoryNotice ? (
              <View
                accessibilityLiveRegion="polite"
                style={[styles.toast, { backgroundColor: colors.primary }]}
              >
                <Text style={[textStyles.labelStrong, styles.toastText, { color: colors.onPrimary }]}>
                  {memoryNotice}
                </Text>
              </View>
            ) : null}
            <HikeMapRail
              permission={source === 'simulated' ? 'granted' : permission}
              notice={position ? null : notice}
              inDeviation={deviation !== null}
              onAllowLocation={requestPermission}
              onResetNorth={resetNorth}
              onRecenter={recenter}
              onGlance={openGlance}
              onOpenLostGuide={openLostGuide}
              // One question at a time: the way down and ending the Hike come first.
              card={
                memoryCheckpoint && !activeMilestone && !descentOpen && !view?.suggestEnd ? (
                  <MemorySuggestionCard
                    checkpoint={memoryCheckpoint}
                    onCapture={() => {
                      dismissMemoryCheckpoint();
                      setCameraOpen(true);
                    }}
                    onDismiss={dismissMemoryCheckpoint}
                  />
                ) : undefined
              }
            />
            <HikeDock
              recording={recording}
              view={view}
              deviation={
                deviation ? { startedMs: deviation.startedMs, offTrailM: deviation.toTrail.offTrailM } : null
              }
              left={dockLeft}
              right={dockRight}
              prompt={
                descentOpen && climbedEntry ? (
                  <DescentChoice
                    climbed={{ id: climbedEntry.trail.id, name: climbedEntry.trail.name, lengthM: climbedEntry.line.lengthM }}
                    options={descentOptions}
                    chosenId={hike?.descentTrailId ?? null}
                    onChoose={answerDescent}
                    onLater={() => setDescentAsk((prev) => ({ ...prev, open: false }))}
                  />
                ) : null
              }
              onCapture={() => setCameraOpen(true)}
              onExpandStats={() => setStatsOpen(true)}
              onSelectTool={selectTool}
              onEnd={finishHike}
              onDismissEnd={dismiss}
            />
          </View>
        )
      ) : summary ? (
        <HikeSummarySheet
          key={`${summary.trailName}-${summary.endedAtMs}`}
          trailName={summary.trailName}
          recording={summary.recording}
          endedAtMs={summary.endedAtMs}
          hikeId={summary.id}
          ending={summary.ending}
          memories={summary.memories}
          topClearance={topInset}
          hold={activeMilestone !== null}
          onEditCaption={editSummaryCaption}
          onActiveMemory={setActiveMemoryId}
          onFrame={setReplayFrame}
          onClose={() => setSummary(null)}
          onLayout={onBottomLayout}
        />
      ) : (
        <MapControls
          // A simulated walk needs no location permission.
          permission={source === 'simulated' ? 'granted' : permission}
          onAllowLocation={requestPermission}
          onRecenter={recenter}
          // The note goes away as soon as a position arrives.
          notice={position ? null : notice}
          onLayout={onBottomLayout}
        >
          <TrailPickerCard
            destinationId={pack.destination.id}
            destinations={choices}
            onChooseDestination={onChooseDestination}
            // A Hike locks its Destination; the card only shows before one, but a Hike on
            // another Destination (started by a deep link) also locks the choice.
            destinationLocked={anyHike !== null}
            trails={pickable}
            selectedId={selectedTrailId}
            onSelect={setSelectedTrailId}
            simulation={simulate}
            findingPosition={permission === 'granted' && !position}
            groupAvailable={groupHikeAvailable()}
            onStart={() => {
              void confirmTrailNotice(selectedTrailId).then((proceed) => {
                if (!proceed) return;
                setSummary(null);
                void start(selectedTrailId, { simulated: simulate });
              });
            }}
            mode={mode}
            onModeChange={setMode}
            memberName={memberName}
            onMemberNameChange={setMemberName}
            onStartGroup={() => {
              setSummary(null);
              void startGroup();
            }}
            onJoinGroup={() => {
              setSummary(null);
              setScanning(true);
            }}
          />
        </MapControls>
      )}
      {activeMilestone ? (
        <MilestoneEffects
          key={`${activeMilestone.kind}-${activeMilestone.trailName}`}
          milestone={activeMilestone}
          topClearance={headerBottom}
          onDismiss={() => {
            // The summit card answered the way down (or the hiker kept going): no second ask.
            if (activeMilestone.kind === 'summit') setDescentAsk((prev) => ({ ...prev, open: false }));
            dismissMilestone();
          }}
          onCapture={activeMilestone.kind === 'summit' && hike ? captureAtSummit : undefined}
          question={
            activeMilestone.kind === 'summit' && hike && climbedEntry && descentOptions.length > 0 ? (
              <DescentChoice
                variant="card"
                climbed={{ id: climbedEntry.trail.id, name: climbedEntry.trail.name, lengthM: climbedEntry.line.lengthM }}
                options={descentOptions}
                chosenId={hike.descentTrailId}
                onChoose={answerDescent}
              />
            ) : undefined
          }
        />
      ) : null}
      {hike && openedMemory && !glance && !statsOpen && !timelapsePreview ? (
        <MemoryCard
          key={openedMemory.id}
          // The live copy, so an edited caption shows straight away.
          memory={liveMemories.find((memory) => memory.id === openedMemory.id) ?? openedMemory}
          topClearance={topInset}
          onEditCaption={(patch) => editLiveCaption(openedMemory.id, patch)}
          onClose={() => setOpenedMemory(null)}
        />
      ) : null}
      {cameraOpen && hike ? (
        <MemoryCamera
          visible
          context={captureContext ?? { trailName: '', distanceM: 0, spot: null }}
          onClose={() => setCameraOpen(false)}
          onCaptured={(media) => void captureMemory(media)}
        />
      ) : null}
      <JoinScanner visible={scanning} onClose={() => setScanning(false)} onScanned={(qr) => void joinScanned(qr)} />
      {effectiveLobbyRole ? (
        <GroupLobby
          visible
          role={effectiveLobbyRole}
          destinationName={pack.destination.name}
          trailName={lobbyTrailName}
          hikeRunning={hike !== null}
          trailMatches={lobbyTrailMatches}
          missingDestinationName={lobbyMissingDest}
          onStartHike={() => void startFromLobby()}
          onStartSoloInstead={() => void startSoloFromLobby()}
          onClose={closeLobby}
        />
      ) : null}
    </View>
  );
}

/**
 * The Hike tab: the chosen (or most recently downloaded) Destination's map, full screen, with the Trail
 * picker before a Hike and the Hike panel during one (issues #6 and #7), or a pointer to
 * Explore when no pack is on the phone.
 */
export function HikeScreen() {
  const s = useStrings(strings);
  const off = useStrings(offlineStrings);
  const { offline } = useConnectivity();
  const { colors } = useTheme();
  const latest = useLatestPack();
  const { hike: anyHike } = useSyncExternalStore(hikeStore.subscribe, hikeStore.getSnapshot);
  const [recovered, setRecovered] = useState<RunningHikeCheckpoint | null>(null);

  useEffect(() => {
    if (anyHike !== null) return;
    let alive = true;
    void runningCheckpointStore.load().then((checkpoint) => {
      if (alive && hikeStore.getSnapshot().hike === null) {
        setRecovered(checkpoint);
      }
    });
    return () => {
      alive = false;
    };
  }, [anyHike]);

  const canContinueRecovered =
    recovered !== null &&
    latest.status === 'ready' &&
    latest.choices.some((choice) => choice.id === recovered.destinationId);

  const continueRecovered = useCallback(async () => {
    if (!recovered) return;
    const pack = await getPack(recovered.destinationId).catch(() => null);
    const trail = pack?.trails.find((t) => t.id === recovered.trailId);
    const line = trail ? prepareTrail(trail.geometry?.coordinates ?? []) : null;
    if (!pack || !line) return;
    const fraction =
      recovered.simulated && line.lengthM > 0
        ? Math.max(0, Math.min(0.95, (recovered.tracker.lastAlongM ?? 0) / line.lengthM))
        : undefined;
    if (latest.status === 'ready') latest.choose(recovered.destinationId);
    resumeHike({ checkpoint: recovered, trail: line, startFraction: fraction });
    setRecovered(null);
  }, [recovered, latest]);

  const endAndSaveRecovered = useCallback(async () => {
    if (!recovered) return;
    let details: ReturnType<typeof describeEnding> | undefined;
    const pack = await getPack(recovered.destinationId).catch(() => null);
    if (pack) {
      const entries = trailEntries(pack);
      const climbed = entries.get(recovered.trailId);
      const descent = recovered.descentTrailId ? entries.get(recovered.descentTrailId) : climbed;
      if (climbed) {
        details = describeEnding({
          recording: recovered.recording,
          climbedTrail: climbed.line,
          climbedPlaced: climbed.placed,
          descentTrail: descent?.line ?? climbed.line,
          reachedTop: recovered.reachedTop,
        });
      }
    }
    const saved = { ...checkpointToSavedHike(recovered, Date.now()), ...details };
    try {
      await saveHike(saved, {
        confirmDropOldest: (toDrop) =>
          new Promise<boolean>((resolve) => {
            Alert.alert(
              s.historyLimitTitle,
              fill(s.historyLimitBody, {
                count: MAX_SAVED_HIKES,
                oldest: toDrop[0]?.trailName ?? '',
              }),
              [
                { text: s.historyKeepAll, style: 'cancel', onPress: () => resolve(false) },
                { text: s.historyRemoveOldest, style: 'destructive', onPress: () => resolve(true) },
              ],
              { cancelable: true, onDismiss: () => resolve(false) },
            );
          }),
      });
    } catch {
      Alert.alert(s.pastHikes, s.historySaveFailed);
      return;
    }
    await runningCheckpointStore.clear();
    setRecovered(null);
    if (latest.status === 'ready' && latest.choices.some((choice) => choice.id === saved.destinationId)) {
      requestReplay(saved.id);
      latest.choose(saved.destinationId);
    }
  }, [recovered, latest, s]);

  if (latest.status === 'loading') {
    return (
      <View style={[styles.fill, styles.center]}>
        <ActivityIndicator color={colors.primary} />
        <Text style={[textStyles.body, { color: colors.muted }]}>{s.loading}</Text>
      </View>
    );
  }
  if (latest.status === 'none') {
    return (
      <View style={styles.fill}>
        {offline ? (
          <OfflineEmptyState
            title={off.noMapTitle}
            body={off.noMapBody}
            actions={[
              { label: off.openGuides, onPress: () => focusTab('guides') },
              { label: off.browseMountains, onPress: () => focusTab('explore') },
            ]}
          />
        ) : (
          <OfflineEmptyState
            icon="map-outline"
            title={s.emptyTitle}
            body={s.emptyBody}
            actions={[{ label: off.findMountain, onPress: () => focusTab('explore') }]}
          />
        )}
        {recovered && anyHike === null ? (
          <RecoverHikeCard
            checkpoint={recovered}
            canContinue={false}
            onContinue={() => void continueRecovered()}
            onEndAndSave={() => void endAndSaveRecovered()}
          />
        ) : null}
      </View>
    );
  }
  // Keyed by Destination, so switching remounts the map and refits it to the new Destination.
  return (
    <View style={styles.fill}>
      <DestinationMap
        key={latest.pack.destination.id}
        pack={latest.pack}
        choices={latest.choices}
        onChooseDestination={latest.choose}
      />
      {recovered && anyHike === null ? (
        <RecoverHikeCard
          checkpoint={recovered}
          canContinue={canContinueRecovered}
          onContinue={() => void continueRecovered()}
          onEndAndSave={() => void endAndSaveRecovered()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  besideSos: {
    marginRight: SOS_SLOT - 12,
  },
  top: {
    position: 'absolute',
    left: 12,
    right: 12,
    gap: 8,
  },
  hikeBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 10,
  },
  toast: {
    alignSelf: 'center',
    marginHorizontal: 16,
    maxWidth: 460,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  toastText: {
    textAlign: 'center',
  },
  simFrame: {
    ...StyleSheet.absoluteFill,
    borderWidth: 4,
  },
  simTag: {
    position: 'absolute',
    left: 16,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
