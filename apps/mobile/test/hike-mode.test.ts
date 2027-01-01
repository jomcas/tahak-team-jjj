import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Guide } from '../src/modules/guides/types.ts';
import { splitAndFilterGuides } from '../src/modules/guides/guideFilter.ts';
import hikeStrings from '../src/modules/hike/strings.ts';
import type { HikeView, PlacedWaypoint } from '../src/modules/hike/trail/progress.ts';
import {
  buildElevationProfile,
  buildWaypointTimeline,
  formatCompactEta,
  formatElapsed,
  preHikeFieldPlan,
  trailSelectorLayout,
} from '../src/modules/hike/ui/hikeModeHelpers.ts';
import { findSummitWaypoint, hasReachedSummit } from '../src/modules/hike/trail/milestones.ts';
import {
  averagePaceSPerKm,
  formatClock,
  formatCompactClock,
  formatCompactDistance,
  formatCompactElevation,
  formatCompactSteps,
  formatPace,
  formatSteps,
  getElapsedSeconds,
  getMovingSeconds,
  interpolateTrailElevation,
  pauseRecording,
  recordPosition,
  resumeRecording,
  sampleTrackAtFraction,
  startRecording,
} from '../src/modules/hike/trail/recording.ts';
import {
  hikeFrameStore,
  isHikeImmersive,
  minimizeHike,
  resetHikeFrame,
  restoreHike,
  setHikeRunning,
} from '../src/shell/hikeFrame.ts';

function samplePlaced(overrides: Partial<PlacedWaypoint['waypoint']> & { id: string; alongM: number }): PlacedWaypoint {
  return {
    alongM: overrides.alongM,
    waypoint: {
      id: overrides.id,
      trailId: 't1',
      type: overrides.type ?? 'campsite',
      name: overrides.name ?? overrides.id,
      latitude: 16.3,
      longitude: 120.6,
      elevationM: overrides.elevationM ?? null,
      position: overrides.position ?? 1,
      distanceM: overrides.alongM,
    },
  };
}

describe('hikeFrameStore', () => {
  test('enters full-screen immersive mode on hike start, supports minimize/restore, resets on end', () => {
    resetHikeFrame();
    let notifications = 0;
    const unsubscribe = hikeFrameStore.subscribe(() => {
      notifications++;
    });

    assert.equal(isHikeImmersive(hikeFrameStore.getSnapshot()), false);

    setHikeRunning(true, 'Mt. Ulap Traverse');
    assert.equal(isHikeImmersive(hikeFrameStore.getSnapshot()), true);
    assert.equal(hikeFrameStore.getSnapshot().trailName, 'Mt. Ulap Traverse');

    minimizeHike();
    assert.equal(hikeFrameStore.getSnapshot().running, true);
    assert.equal(hikeFrameStore.getSnapshot().minimized, true);
    assert.equal(isHikeImmersive(hikeFrameStore.getSnapshot()), false);

    // Updating the trail name while minimized stays minimized.
    setHikeRunning(true, 'Mt. Ulap Traverse');
    assert.equal(hikeFrameStore.getSnapshot().minimized, true);

    restoreHike();
    assert.equal(isHikeImmersive(hikeFrameStore.getSnapshot()), true);

    setHikeRunning(false);
    assert.equal(hikeFrameStore.getSnapshot().running, false);
    assert.equal(hikeFrameStore.getSnapshot().minimized, false);
    assert.equal(isHikeImmersive(hikeFrameStore.getSnapshot()), false);
    assert.ok(notifications >= 4);

    unsubscribe();
    resetHikeFrame();
  });
});

describe('hikeModeHelpers', () => {
  test('formatElapsed formats hours and zero-padded minutes', () => {
    const start = 1_700_000_000_000;
    assert.equal(formatElapsed(start, start), '0:00');
    assert.equal(formatElapsed(start, start - 5000), '0:00');
    assert.equal(formatElapsed(start, start + 5 * 60 * 1000), '0:05');
    assert.equal(formatElapsed(start, start + 127 * 60 * 1000), '2:07');
  });

  test('formatCompactEta handles under a minute, minutes, and hours', () => {
    assert.equal(formatCompactEta(hikeStrings.en, 0), '<1 min');
    assert.equal(formatCompactEta(hikeStrings.en, 20 * 60), '20 min');
    assert.equal(formatCompactEta(hikeStrings.en, 65 * 60), '1 h 05 m');
    assert.equal(formatCompactEta(hikeStrings.fil, 65 * 60), '1 o 05 m');
  });

  test('buildWaypointTimeline marks passed, next, and upcoming along both up and down legs', () => {
    const placed = [
      samplePlaced({ id: 'jump', name: 'Jump-off', type: 'jump_off', alongM: 0, position: 1 }),
      samplePlaced({ id: 'camp', name: 'Campsite 2', type: 'campsite', alongM: 1200, position: 2 }),
      samplePlaced({ id: 'summit', name: 'Summit', type: 'summit', alongM: 2400, position: 3 }),
    ];

    const upView: HikeView = {
      location: {
        distanceAlongM: 400,
        offTrailM: 0,
        nearestPoint: { latitude: 16.3, longitude: 120.6 },
        bearingToNearestDeg: 0,
        beyond: null,
        segmentIndex: 0,
        fraction: 0.2,
      },
      leg: 'up',
      next: { ...placed[1], distanceM: 800, etaS: 1200 },
      progress: 400 / 2400,
      suggestEnd: false,
    };

    const upRows = buildWaypointTimeline(placed, upView, 1);
    assert.deepEqual(
      upRows.map((r) => [r.placed.waypoint.id, r.status, r.remainingM]),
      [
        ['jump', 'done', null],
        ['camp', 'next', 800],
        ['summit', 'upcoming', 2000],
      ],
    );

    const downView: HikeView = {
      ...upView,
      location: { ...upView.location, distanceAlongM: 1800 },
      leg: 'down',
      next: { ...placed[1], distanceM: 600, etaS: 600 },
    };

    const downRows = buildWaypointTimeline(placed, downView, 1);
    assert.deepEqual(
      downRows.map((r) => [r.placed.waypoint.id, r.status, r.remainingM]),
      [
        ['summit', 'done', null],
        ['camp', 'next', 600],
        ['jump', 'upcoming', 1800],
      ],
    );
  });

  test('buildElevationProfile normalizes Waypoint elevations and returns null with fewer than two points', () => {
    const missing = [samplePlaced({ id: 'a', alongM: 0, elevationM: 1400 }), samplePlaced({ id: 'b', alongM: 1000 })];
    assert.equal(buildElevationProfile(missing, 1000), null);

    const valid = [
      samplePlaced({ id: 'a', alongM: 0, elevationM: 1400 }),
      samplePlaced({ id: 'b', alongM: 1000, elevationM: 1600 }),
      samplePlaced({ id: 'c', alongM: 2000, elevationM: 1800 }),
    ];
    const profile = buildElevationProfile(valid, 2000);
    assert.ok(profile);
    assert.equal(profile.minM, 1400);
    assert.equal(profile.maxM, 1800);
    assert.deepEqual(
      profile.points.map((p) => [p.id, p.xFraction, p.yFraction]),
      [
        ['a', 0, 0],
        ['b', 0.5, 0.5],
        ['c', 1, 1],
      ],
    );
  });

  test('preHikeFieldPlan shows only fields relevant to Solo vs Group and airplane/name states', () => {
    assert.deepEqual(
      preHikeFieldPlan({ mode: 'solo', memberName: '', editingName: false, airplane: true, destinationLocked: false }),
      {
        showGroupEntry: false,
        showAirplaneNotice: false,
        showNameInput: false,
        showSavedNameRow: false,
        showGroupGives: false,
        showSoloStart: true,
      },
    );

    assert.deepEqual(
      preHikeFieldPlan({ mode: 'group', memberName: 'Ben', editingName: false, airplane: false, destinationLocked: false }),
      {
        showGroupEntry: true,
        showAirplaneNotice: false,
        showNameInput: false,
        showSavedNameRow: true,
        showGroupGives: true,
        showSoloStart: false,
      },
    );

    assert.deepEqual(
      preHikeFieldPlan({ mode: 'group', memberName: '  ', editingName: false, airplane: false, destinationLocked: false }),
      {
        showGroupEntry: true,
        showAirplaneNotice: false,
        showNameInput: true,
        showSavedNameRow: false,
        showGroupGives: false,
        showSoloStart: false,
      },
    );

    assert.deepEqual(
      preHikeFieldPlan({ mode: 'group', memberName: 'Ben', editingName: false, airplane: true, destinationLocked: false }),
      {
        showGroupEntry: true,
        showAirplaneNotice: true,
        showNameInput: false,
        showSavedNameRow: false,
        showGroupGives: false,
        showSoloStart: false,
      },
    );
  });

  test('trailSelectorLayout picks segmented cards for 2-3 Trails and list for 4+', () => {
    assert.equal(trailSelectorLayout(0), 'none');
    assert.equal(trailSelectorLayout(1), 'single');
    assert.equal(trailSelectorLayout(2), 'segmented');
    assert.equal(trailSelectorLayout(3), 'segmented');
    assert.equal(trailSelectorLayout(4), 'list');
  });
});

describe('splitAndFilterGuides', () => {
  const sampleGuides: Guide[] = [
    {
      id: 'leech-bites',
      kind: 'ordinary',
      category: 'injury',
      order: 1,
      title: { en: 'Leech bites', fil: 'Kagat ng limatik' },
      summary: { en: 'Remove gently with a fingernail.', fil: 'Tanggalin gamit ang kuko.' },
      callForHelp: { en: 'Rarely urgent.', fil: 'Bihirang emergency.' },
      steps: { en: ['Step 1'], fil: ['Hakbang 1'] },
      doNot: { en: [], fil: [] },
      watchFor: { en: [], fil: [] },
      keywords: { en: ['leech'], fil: ['limatik'] },
      sources: [],
      review: { redCrossChecked: true, checkedBy: null, notes: '' },
    },
    {
      id: 'snakebite',
      kind: 'emergency',
      category: 'injury',
      order: 1,
      title: { en: 'Snakebite', fil: 'Kagat ng ahas' },
      summary: { en: 'Keep still and get help.', fil: 'Huwag gumalaw at humingi ng tulong.' },
      callForHelp: { en: 'Call 911.', fil: 'Tumawag sa 911.' },
      steps: { en: ['Step 1'], fil: ['Hakbang 1'] },
      doNot: { en: [], fil: [] },
      watchFor: { en: [], fil: [] },
      keywords: { en: ['cobra', 'snake'], fil: ['ahas'] },
      sources: [],
      review: { redCrossChecked: true, checkedBy: null, notes: '' },
    },
  ];

  test('splits Emergency Guides first and filters by localized title or keyword', () => {
    const all = splitAndFilterGuides(sampleGuides, 'en', '');
    assert.deepEqual(all.emergency.map((g) => g.id), ['snakebite']);
    assert.deepEqual(all.ordinary.map((g) => g.id), ['leech-bites']);

    const byKeyword = splitAndFilterGuides(sampleGuides, 'en', 'limatik');
    assert.deepEqual(byKeyword.emergency, []);
    assert.deepEqual(byKeyword.ordinary.map((g) => g.id), ['leech-bites']);

    const inFilipino = splitAndFilterGuides(sampleGuides, 'fil', 'ahas');
    assert.deepEqual(inFilipino.emergency.map((g) => g.id), ['snakebite']);
    assert.deepEqual(inFilipino.ordinary, []);
  });
});

describe('HikeRecording (Strava metrics & time-lapse)', () => {
  test('accumulates distance, steps, elevation gain with hysteresis, splits, pause/resume, and replay track', () => {
    const t0 = 1_700_000_000_000;
    let rec = startRecording(t0);

    // Move north in ~55 m increments (0.0005 deg lat ≈ 55.6 m) for 20 steps (~1.11 km) climbing 5 m per step.
    for (let i = 0; i <= 20; i++) {
      rec = recordPosition(rec, {
        latitude: 16.3 + i * 0.0005,
        longitude: 120.6,
        altitudeM: 1400 + i * 5,
        timestamp: t0 + i * 30_000,
      });
    }

    assert.ok(rec.distanceM > 1050 && rec.distanceM < 1200);
    assert.ok(rec.steps > 1400);
    assert.equal(rec.elevationGainM, 100);
    assert.equal(rec.maxElevationM, 1500);
    assert.equal(rec.splits.length, 1);
    assert.equal(rec.splits[0].km, 1);
    assert.ok(rec.track.length >= 20);

    // Pause for 2 minutes: elapsed increases, moving time stays fixed, fixes during pause are ignored.
    const pauseAt = t0 + 20 * 30_000;
    rec = pauseRecording(rec, pauseAt);
    const distBeforePause = rec.distanceM;
    rec = recordPosition(rec, {
      latitude: 16.32,
      longitude: 120.6,
      altitudeM: 1550,
      timestamp: pauseAt + 60_000,
    });
    assert.equal(rec.distanceM, distBeforePause);
    assert.equal(getMovingSeconds(rec, pauseAt + 120_000), 600);
    assert.equal(getElapsedSeconds(rec, pauseAt + 120_000), 720);

    rec = resumeRecording(rec, pauseAt + 120_000);
    assert.equal(getMovingSeconds(rec, pauseAt + 150_000), 630);
    assert.equal(getElapsedSeconds(rec, pauseAt + 150_000), 750);

    // Time-lapse track sampling interpolates cleanly at 0, 0.5, and 1.
    const startFrame = sampleTrackAtFraction(rec.track, 0);
    const midFrame = sampleTrackAtFraction(rec.track, 0.5);
    const endFrame = sampleTrackAtFraction(rec.track, 1);
    assert.ok(startFrame && midFrame && endFrame);
    assert.equal(startFrame.path.length, 1);
    assert.ok(midFrame.point.distanceM > 400 && midFrame.point.distanceM < 700);
    assert.equal(endFrame.point.distanceM, rec.distanceM);
  });

  test('interpolates Waypoint elevation when GPS altitude is absent and formats clock/pace/steps', () => {
    const placed = [
      samplePlaced({ id: 'a', alongM: 0, elevationM: 1400 }),
      samplePlaced({ id: 'b', alongM: 1000, elevationM: 1800 }),
    ];
    assert.equal(interpolateTrailElevation(placed, 500), 1600);
    assert.equal(formatClock(3665), '01:01:05');
    assert.equal(formatSteps(4820.4), '4,820');
    assert.equal(formatPace(averagePaceSPerKm(1000, 900)), '15:00 /km');
    assert.equal(formatPace(averagePaceSPerKm(10, 10)), '–:––');
  });

  test('compact stats strip formatters handle under/over an hour and the worst-case long Hike', () => {
    // Under an hour drops the leading zero hour; over an hour shows h:mm:ss.
    assert.equal(formatCompactClock(52 * 60 + 57), '52:57');
    assert.equal(formatCompactClock(3600 + 52 * 60 + 57), '1:52:57');
    assert.equal(formatCompactSteps(3449), '3,449');
    assert.equal(formatCompactSteps(9999), '9,999');
    assert.equal(formatCompactSteps(12400), '12.4k');
    assert.deepEqual(formatCompactDistance(850), { value: '850', unit: 'm' });
    assert.deepEqual(formatCompactElevation(147), { value: '147', unit: 'm' });

    // Worst case: 9:59:59, 99.9k steps, 99.9 km, 9,999 m (no leading "+" sign).
    assert.equal(formatCompactClock(9 * 3600 + 59 * 60 + 59), '9:59:59');
    assert.equal(formatCompactSteps(99_900), '99.9k');
    assert.deepEqual(formatCompactDistance(99_900), { value: '99.9', unit: 'km' });
    assert.deepEqual(formatCompactElevation(9999), { value: '9,999', unit: 'm' });
  });
});

describe('Hike milestones (summit detection)', () => {
  const baseView = (alongM: number, leg: 'up' | 'down' = 'up'): HikeView => ({
    location: {
      distanceAlongM: alongM,
      offTrailM: 0,
      nearestPoint: { latitude: 16.3, longitude: 120.6 },
      bearingToNearestDeg: 0,
      beyond: null,
      segmentIndex: 0,
      fraction: 0.5,
    },
    leg,
    next: null,
    progress: alongM / 3000,
    suggestEnd: false,
  });

  test('detects summit by summit Waypoint distance along Trail or straight-line proximity', () => {
    const placed = [
      samplePlaced({ id: 'jump', type: 'jump_off', alongM: 0, position: 1 }),
      samplePlaced({ id: 'peak', name: 'Mt. Ulap summit', type: 'summit', alongM: 2200, position: 2, elevationM: 1846 }),
    ];
    assert.equal(findSummitWaypoint(placed)?.waypoint.id, 'peak');

    assert.equal(
      hasReachedSummit({ placed, trailLengthM: 3000, view: baseView(1000), position: { latitude: 16.1, longitude: 120.4 } }),
      false,
    );
    assert.equal(
      hasReachedSummit({ placed, trailLengthM: 3000, view: baseView(2190), position: { latitude: 16.1, longitude: 120.4 } }),
      true,
    );
    // Straight-line within SUMMIT_REACHED_M also triggers even if alongM is slightly short.
    assert.equal(
      hasReachedSummit({ placed, trailLengthM: 3000, view: baseView(2000), position: { latitude: 16.3, longitude: 120.6 } }),
      true,
    );
  });

  test('falls back to Trail turnaround top when no summit Waypoint is marked', () => {
    const placed = [samplePlaced({ id: 'jump', type: 'jump_off', alongM: 0, position: 1 })];
    assert.equal(findSummitWaypoint(placed), null);
    assert.equal(hasReachedSummit({ placed, trailLengthM: 3000, view: baseView(1500, 'up'), position: null }), false);
    assert.equal(hasReachedSummit({ placed, trailLengthM: 3000, view: baseView(2980, 'up'), position: null }), true);
    assert.equal(hasReachedSummit({ placed, trailLengthM: 3000, view: baseView(2000, 'down'), position: null }), true);
  });
});
