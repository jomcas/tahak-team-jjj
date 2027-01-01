// Pure walking order, mixed-Trail fallback, out-of-range detection, and crew strip summaries.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildCrewOrder, summarizeCrew, type CrewMemberInput } from '../src/modules/alerts/crewOrder.ts';
import { applyAlert, applyPosition, isMemberOutOfRange, markOutOfRange, OUT_OF_RANGE_MS } from '../src/modules/alerts/memberState.ts';
import alertStrings from '../src/modules/alerts/strings.ts';
import { destinationPoint, prepareTrail } from '../src/modules/hike/trail/geometry.ts';

const T0 = 1_700_000_000_000;
const START = { latitude: 14.04, longitude: 120.8 };
// A straight 2 km Trail heading due north for clear, exact along-Trail distances.
const END = destinationPoint(START, 2000, 0);
const TRAIL = prepareTrail([
  [START.longitude, START.latitude],
  [END.longitude, END.latitude],
])!;

const atAlong = (m: number) => destinationPoint(START, m, 0);

describe('buildCrewOrder', () => {
  const selfPos = atAlong(1000);
  const anaPos = atAlong(1200);
  const carloPos = atAlong(850);
  const dinaPos = atAlong(600);

  const makeRoster = (): CrewMemberInput[] => [
    { id: 'ben', name: 'Ben', isSelf: true, isLeader: true, member: null, position: selfPos },
    {
      id: 'ana',
      name: 'Ana',
      isSelf: false,
      isLeader: false,
      member: applyPosition(undefined, { memberId: 'ana', memberName: 'Ana', position: anaPos, time: T0 }, T0),
      position: anaPos,
    },
    {
      id: 'carlo',
      name: 'Carlo',
      isSelf: false,
      isLeader: false,
      member: applyAlert(
        undefined,
        { id: 'carlo:1', type: 'deviation', memberId: 'carlo', memberName: 'Carlo', position: carloPos, time: T0, offTrailM: 62 },
        T0,
      ),
      position: carloPos,
    },
    {
      id: 'dina',
      name: 'Dina',
      isSelf: false,
      isLeader: false,
      member: markOutOfRange(
        applyPosition(undefined, { memberId: 'dina', memberName: 'Dina', position: dinaPos, time: T0 - 240_000 }, T0 - 240_000),
      ),
      position: dinaPos,
    },
  ];

  test('orders front-to-back going up, with ahead/behind relative distances', () => {
    const rows = buildCrewOrder({ roster: makeRoster(), selfPosition: selfPos, trail: TRAIL, leg: 'up', now: T0 });
    assert.deepEqual(rows.map((r) => r.name), ['Ana', 'Ben', 'Carlo', 'Dina']);
    assert.equal(rows[0].relative?.kind, 'ahead');
    assert.ok(rows[0].relative && Math.abs(rows[0].relative.distanceM - 200) < 5);
    assert.equal(rows[1].relative, null);
    assert.equal(rows[2].relative?.kind, 'behind');
    assert.ok(rows[2].relative && Math.abs(rows[2].relative.distanceM - 150) < 5);
    assert.equal(rows[2].status, 'deviation');
    assert.equal(rows[2].offTrailM, 62);
    assert.equal(rows[3].outOfRange, true);
  });

  test('swaps ahead/behind and order on the way down so front of descent leads', () => {
    const rows = buildCrewOrder({ roster: makeRoster(), selfPosition: selfPos, trail: TRAIL, leg: 'down', now: T0 });
    assert.deepEqual(rows.map((r) => r.name), ['Dina', 'Carlo', 'Ben', 'Ana']);
    assert.equal(rows[0].relative?.kind, 'ahead');
    assert.ok(rows[0].relative && Math.abs(rows[0].relative.distanceM - 400) < 5);
    assert.equal(rows[3].relative?.kind, 'behind');
    assert.ok(rows[3].relative && Math.abs(rows[3].relative.distanceM - 200) < 5);
  });

  test('falls back to straight-line distance and compass direction when someone is on another Trail', () => {
    const otherTrailPos = destinationPoint(selfPos, 500, 90); // 500 m due east, > 200 m off Trail
    const roster: CrewMemberInput[] = [
      { id: 'ben', name: 'Ben', isSelf: true, isLeader: true, member: null, position: selfPos },
      {
        id: 'eve',
        name: 'Eve',
        isSelf: false,
        isLeader: false,
        member: applyPosition(undefined, { memberId: 'eve', memberName: 'Eve', position: otherTrailPos, time: T0 }, T0),
        position: otherTrailPos,
      },
      { id: 'no-gps', name: 'Gio', isSelf: false, isLeader: false, member: null, position: null },
    ];
    const rows = buildCrewOrder({ roster, selfPosition: selfPos, trail: TRAIL, leg: 'up', now: T0 });
    assert.deepEqual(rows.map((r) => r.name), ['Ben', 'Eve', 'Gio']);
    assert.equal(rows[1].sameTrail, false);
    assert.equal(rows[1].relative?.kind, 'direction');
    assert.equal(rows[1].relative?.kind === 'direction' && rows[1].relative.compass, 'e');
    assert.ok(rows[1].relative && Math.abs(rows[1].relative.distanceM - 500) < 10);
    assert.equal(rows[2].position, null);
    assert.equal(rows[2].relative, null);
  });

  test('handles missing trail or missing selfPosition gracefully without throwing', () => {
    const eastPos = destinationPoint(selfPos, 300, 90);
    const roster: CrewMemberInput[] = [
      { id: 'ben', name: 'Ben', isSelf: true, isLeader: true, member: null, position: selfPos },
      {
        id: 'ana',
        name: 'Ana',
        isSelf: false,
        isLeader: false,
        member: applyPosition(undefined, { memberId: 'ana', memberName: 'Ana', position: eastPos, time: T0 }, T0),
        position: eastPos,
      },
    ];
    const noTrail = buildCrewOrder({ roster, selfPosition: selfPos, trail: null, leg: 'up', now: T0 });
    assert.equal(noTrail[0].id, 'ben');
    assert.equal(noTrail[1].relative?.kind, 'direction');
    assert.equal(noTrail[1].relative?.kind === 'direction' && noTrail[1].relative.compass, 'e');

    const noSelf = buildCrewOrder({ roster, selfPosition: null, trail: TRAIL, leg: 'up', now: T0 });
    assert.ok(noSelf.every((r) => r.relative === null));
  });
});

describe('summarizeCrew and out-of-range timing', () => {
  test('marks stale after 90 s and summarizes ok, one away, many away, and reconnecting', () => {
    const pos = atAlong(500);
    const fresh = applyPosition(undefined, { memberId: 'a', memberName: 'Ana', position: pos, time: T0 }, T0);
    assert.equal(isMemberOutOfRange(fresh, T0 + OUT_OF_RANGE_MS - 1), false);
    assert.equal(isMemberOutOfRange(fresh, T0 + OUT_OF_RANGE_MS), true);

    const rowsOk = buildCrewOrder({
      roster: [
        { id: 'me', name: 'Ben', isSelf: true, isLeader: true, member: null, position: pos },
        { id: 'a', name: 'Ana', isSelf: false, isLeader: false, member: fresh, position: pos },
      ],
      selfPosition: pos,
      trail: TRAIL,
      leg: 'up',
      now: T0 + 10_000,
    });
    assert.deepEqual(
      summarizeCrew({ groupStatus: 'leading', rows: rowsOk, now: T0 + 10_000, ageStrings: alertStrings.en }),
      { kind: 'ok', count: 2 },
    );

    const rowsOneAway = buildCrewOrder({
      roster: [
        { id: 'me', name: 'Ben', isSelf: true, isLeader: true, member: null, position: pos },
        { id: 'a', name: 'Ana', isSelf: false, isLeader: false, member: fresh, position: pos },
      ],
      selfPosition: pos,
      trail: TRAIL,
      leg: 'up',
      now: T0 + 240_000,
    });
    assert.deepEqual(
      summarizeCrew({ groupStatus: 'leading', rows: rowsOneAway, now: T0 + 240_000, ageStrings: alertStrings.en }),
      { kind: 'away-one', name: 'Ana', age: '4 min' },
    );

    const stale2 = applyPosition(undefined, { memberId: 'c', memberName: 'Carlo', position: pos, time: T0 }, T0);
    const rowsTwoAway = buildCrewOrder({
      roster: [
        { id: 'me', name: 'Ben', isSelf: true, isLeader: true, member: null, position: pos },
        { id: 'a', name: 'Ana', isSelf: false, isLeader: false, member: fresh, position: pos },
        { id: 'c', name: 'Carlo', isSelf: false, isLeader: false, member: stale2, position: pos },
      ],
      selfPosition: pos,
      trail: TRAIL,
      leg: 'up',
      now: T0 + 240_000,
    });
    assert.deepEqual(
      summarizeCrew({ groupStatus: 'leading', rows: rowsTwoAway, now: T0 + 240_000, ageStrings: alertStrings.en }),
      { kind: 'away-many', count: 2 },
    );

    assert.deepEqual(
      summarizeCrew({ groupStatus: 'reconnecting', rows: rowsTwoAway, now: T0 + 240_000, ageStrings: alertStrings.en }),
      { kind: 'reconnecting' },
    );
  });
});
