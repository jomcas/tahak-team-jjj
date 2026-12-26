// Honest Hike ending tests: summit_and_back, summit_reached, ended_partway, and
// backward compatibility for old saved Hikes without an ending field.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Waypoint } from '../src/modules/destination-pack/types.ts';
import { parseHistory, type SavedHike } from '../src/modules/hike/memories/memory.ts';
import { classifyHikeEnding, describeEnding, daylight } from '../src/modules/hike/trail/ending.ts';
import { prepareTrail } from '../src/modules/hike/trail/geometry.ts';
import { placeWaypoints } from '../src/modules/hike/trail/progress.ts';
import { startRecording, type TrackPoint } from '../src/modules/hike/trail/recording.ts';

// 3.4 km straight north trail (~Batulao New Trail length), from lat 14.040 to 14.0705.
const JUMP_LAT = 14.04;
const SUMMIT_LAT = 14.04 + 3400 / 111_320;
const LON = 120.8;

const climbedTrail = prepareTrail([
  [LON, JUMP_LAT],
  [LON, SUMMIT_LAT],
])!;

const waypoints: Waypoint[] = [
  {
    id: 'wp-jump',
    trailId: 'batulao-new-trail',
    type: 'jump_off',
    name: 'Batulao jump-off',
    latitude: JUMP_LAT,
    longitude: LON,
    elevationM: 588,
    position: 1,
    distanceM: 0,
  },
  {
    id: 'wp-summit',
    trailId: 'batulao-new-trail',
    type: 'summit',
    name: 'Mt. Batulao summit',
    latitude: SUMMIT_LAT,
    longitude: LON,
    elevationM: 811,
    position: 2,
    distanceM: 3400,
  },
];

const climbedPlaced = placeWaypoints(climbedTrail, waypoints, 3400);

function ptAtMeters(alongM: number, lonOffsetDeg = 0): TrackPoint {
  return {
    latitude: JUMP_LAT + alongM / 111_320,
    longitude: LON + lonOffsetDeg,
    elevationM: 600,
    movingS: Math.round(alongM),
    distanceM: alongM,
    steps: Math.round(alongM * 1.35),
  };
}

describe('classifyHikeEnding', () => {
  test('ended_partway: 1.1 km on a 3.4 km Trail does not count as complete', () => {
    const ending = classifyHikeEnding({
      recording: { track: [ptAtMeters(0), ptAtMeters(500), ptAtMeters(1100)] },
      climbedTrail,
      climbedPlaced,
    });
    assert.equal(ending, 'ended_partway');
  });

  test('ended_partway: turning back at 1.5 km and returning to the jump-off is still partway', () => {
    const ending = classifyHikeEnding({
      recording: {
        track: [ptAtMeters(0), ptAtMeters(800), ptAtMeters(1500), ptAtMeters(700), ptAtMeters(10)],
      },
      climbedTrail,
      climbedPlaced,
    });
    assert.equal(ending, 'ended_partway');
  });

  test('ended_partway: empty or minimal track without summit', () => {
    assert.equal(classifyHikeEnding({ recording: { track: [] }, climbedTrail, climbedPlaced }), 'ended_partway');
    assert.equal(
      classifyHikeEnding({ recording: { track: [ptAtMeters(0)] }, climbedTrail, climbedPlaced }),
      'ended_partway',
    );
  });

  test('summit_reached: reached the summit and ended at the top or partway down', () => {
    const atSummit = classifyHikeEnding({
      recording: { track: [ptAtMeters(0), ptAtMeters(1700), ptAtMeters(3395)] },
      climbedTrail,
      climbedPlaced,
    });
    assert.equal(atSummit, 'summit_reached');

    const partwayDown = classifyHikeEnding({
      recording: { track: [ptAtMeters(0), ptAtMeters(1700), ptAtMeters(3400), ptAtMeters(1200)] },
      climbedTrail,
      climbedPlaced,
    });
    assert.equal(partwayDown, 'summit_reached');
  });

  test('summit_and_back: reached the summit and returned within 50 m of the jump-off', () => {
    const ending = classifyHikeEnding({
      recording: {
        track: [ptAtMeters(0), ptAtMeters(1700), ptAtMeters(3390), ptAtMeters(1500), ptAtMeters(20)],
      },
      climbedTrail,
      climbedPlaced,
    });
    assert.equal(ending, 'summit_and_back');
  });

  test('summit_and_back: traverse descending a second Trail back to its jump-off', () => {
    const descentTrail = prepareTrail([
      [LON + 0.005, JUMP_LAT],
      [LON, SUMMIT_LAT],
    ])!;
    const ending = classifyHikeEnding({
      recording: {
        track: [ptAtMeters(0), ptAtMeters(3400), ptAtMeters(1500, 0.0025), ptAtMeters(15, 0.005)],
      },
      climbedTrail,
      climbedPlaced,
      descentTrail,
    });
    assert.equal(ending, 'summit_and_back');
  });
});

describe('old saved Hikes compatibility', () => {
  test('old saved Hikes without an ending field still parse and open cleanly', () => {
    const legacy = {
      id: 'hike-1700000000000',
      destinationId: 'batulao',
      destinationName: 'Mt. Batulao',
      trailId: 'batulao-new-trail',
      trailName: 'New Trail',
      endedAtMs: 1700005000000,
      recording: startRecording(1700000000000),
      memories: [],
    };
    const parsed = parseHistory(JSON.stringify([legacy]));
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].id, legacy.id);
    assert.equal(parsed[0].ending, undefined);
  });

  test('new saved Hikes preserve valid ending values and drop invalid ones', () => {
    const withEnding: SavedHike = {
      id: 'hike-1',
      destinationId: 'batulao',
      destinationName: 'Mt. Batulao',
      trailId: 'batulao-new-trail',
      trailName: 'New Trail',
      endedAtMs: 2000,
      ending: 'ended_partway',
      recording: startRecording(1000),
      memories: [],
    };
    const withBadEnding = { ...withEnding, id: 'hike-2', endedAtMs: 3000, ending: 'bogus' };
    const parsed = parseHistory(JSON.stringify([withEnding, withBadEnding]));
    assert.equal(parsed.find((h) => h.id === 'hike-1')?.ending, 'ended_partway');
    assert.equal(parsed.find((h) => h.id === 'hike-2')?.ending, undefined);
  });
});

test('first summit distance stays fixed during descent and a real return is recognized', () => {
  const result = describeEnding({
    recording: { track: [ptAtMeters(0), ptAtMeters(3400), { ...ptAtMeters(1800), distanceM: 5000 }] },
    climbedTrail,
    climbedPlaced,
  });
  assert.equal(result.outboundM, 3400);
  assert.equal(result.returnedToStart, false);
  const back = describeEnding({
    recording: { track: [ptAtMeters(0), ptAtMeters(700), ptAtMeters(5)] },
    climbedTrail,
    climbedPlaced,
  });
  assert.equal(back.returnedToStart, true);
  assert.equal(daylight(Date.parse('2026-12-25T14:00:00+08:00'), 14, 121), true);
  assert.equal(daylight(Date.parse('2026-12-25T21:00:00+08:00'), 14, 121), false);
});
