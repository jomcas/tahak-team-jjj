// Group Hike over Nearby (#23, Phase 1): the versioned message format, the QR join code, the
// member list, and the NearbyTransport joining, relaying and dissolving the group, all over an
// in-memory stand-in for Google Nearby Connections. No phone or radio here: this proves the
// logic, not two real phones.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  admitMember,
  applyRoster,
  dissolve,
  memberList,
  removeGroupMember,
  startJoining,
  startLeading,
} from '../src/modules/alerts/groupHike.ts';
import {
  decodeGroupMessage,
  decodeJoinCode,
  encodeGroupMessage,
  encodeJoinCode,
  isJoinSecret,
  MAX_MEMBERS,
  MAX_MESSAGE_BYTES,
  newJoinSecret,
  utf8Length,
  type GroupMessage,
} from '../src/modules/alerts/groupMessage.ts';
import { NearbyTransport } from '../src/modules/alerts/nearbyTransport.ts';
import { FakeAir } from './fixtures/fakeNearby.ts';
import { createLoopbackPair } from '../src/modules/alerts/transport.ts';
import type { Alert, MemberPosition } from '../src/modules/alerts/types.ts';

const T0 = 1_700_000_000_000;
const HERE = { latitude: 14.0483, longitude: 120.8021 };
// Every stand-in Nearby event is a setTimeout(0); timers of equal delay fire in order, so
// draining this many turns lets any chain of events finish, however busy the machine is.
const settle = async () => {
  for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function alertOf(memberId: string, memberName: string, extra: Partial<Alert> = {}): Alert {
  return { id: `${memberId}:1`, type: 'deviation', memberId, memberName, position: HERE, time: T0, offTrailM: 55, ...extra };
}

// --- the message format ---

describe('Group Hike messages', () => {
  const messages: GroupMessage[] = [
    { v: 1, kind: 'full', hikeId: 'gh-abcd1234' },
    { v: 1, kind: 'hello', hikeId: 'gh-abcd1234', secret: 'K7PM3Q', member: { id: 'm-ana', name: 'Ana' } },
    {
      v: 1,
      kind: 'roster',
      hikeId: 'gh-abcd1234',
      leaderId: 'm-ben',
      members: [
        { id: 'm-ben', name: 'Ben' },
        { id: 'm-ana', name: 'Ana' },
      ],
    },
    {
      v: 1,
      kind: 'position',
      hikeId: 'gh-abcd1234',
      update: { memberId: 'm-ana', memberName: 'Ana', position: HERE, time: T0 },
    },
    { v: 1, kind: 'alert', hikeId: 'gh-abcd1234', alert: alertOf('m-ana', 'Ana') },
    { v: 1, kind: 'leave', hikeId: 'gh-abcd1234', memberId: 'm-ana' },
    { v: 1, kind: 'disconnected', hikeId: 'gh-abcd1234', memberId: 'm-ana' },
    { v: 1, kind: 'end', hikeId: 'gh-abcd1234' },
  ];

  for (const message of messages) {
    test(`a ${message.kind} message survives encoding`, () => {
      const text = encodeGroupMessage(message);
      assert.ok(text);
      assert.deepEqual(decodeGroupMessage(text), message);
    });
  }

  test('every Alert type round-trips, and a Flare carries no distance', () => {
    for (const type of ['deviation', 'deviation-cleared', 'flare', 'flare-stopped'] as const) {
      const alert = alertOf('m-ana', 'Ana', { type, offTrailM: undefined });
      const decoded = decodeGroupMessage(encodeGroupMessage({ v: 1, kind: 'alert', hikeId: 'gh-1234', alert })!);
      assert.equal(decoded?.kind, 'alert');
      assert.equal(decoded?.kind === 'alert' && decoded.alert.type, type);
      assert.equal(decoded?.kind === 'alert' && 'offTrailM' in decoded.alert, false);
    }
  });

  test('a real member is never labelled simulated, even if a payload says so', () => {
    const text = JSON.stringify({ v: 1, kind: 'alert', hikeId: 'gh-1234', alert: { ...alertOf('m-ana', 'Ana'), simulated: true } });
    const decoded = decodeGroupMessage(text);
    assert.equal(decoded?.kind === 'alert' && decoded.alert.simulated, undefined);
  });

  test('drops what it cannot trust, without throwing', () => {
    const base = { v: 1, kind: 'position', hikeId: 'gh-1234' };
    const update = { memberId: 'm-ana', memberName: 'Ana', position: HERE, time: T0 };
    const bad: unknown[] = [
      'not json',
      '[]',
      'null',
      { ...base, v: 2, update }, // a newer version
      { ...base, v: '1', update },
      { ...base, kind: 'party', update },
      { ...base, hikeId: '', update },
      { ...base, update: { ...update, position: { latitude: 91, longitude: 120 } } },
      { ...base, update: { ...update, position: { latitude: 14, longitude: -181 } } },
      { ...base, update: { ...update, position: { latitude: 'x', longitude: 120 } } },
      { ...base, update: { ...update, time: null } },
      { ...base, update: { ...update, memberName: '   ' } },
      { ...base, update: { ...update, memberName: 'A'.repeat(41) } },
      { ...base, update: { ...update, memberId: 'x'.repeat(65) } },
      { v: 1, kind: 'alert', hikeId: 'gh-1234', alert: { ...alertOf('m', 'M'), type: 'party' } },
      { v: 1, kind: 'alert', hikeId: 'gh-1234', alert: { ...alertOf('m', 'M'), offTrailM: -3 } },
      { v: 1, kind: 'hello', hikeId: 'gh-1234', secret: 'OOOOOO', member: { id: 'm', name: 'M' } },
      { v: 1, kind: 'roster', hikeId: 'gh-1234', leaderId: 'm-x', members: [{ id: 'm-a', name: 'A' }] },
      {
        v: 1,
        kind: 'roster',
        hikeId: 'gh-1234',
        leaderId: 'm-0',
        members: Array.from({ length: MAX_MEMBERS + 1 }, (_, i) => ({ id: `m-${i}`, name: `M${i}` })),
      },
      { v: 1, kind: 'leave', hikeId: 'gh-1234' },
    ];
    for (const entry of bad) {
      const text = typeof entry === 'string' ? entry : JSON.stringify(entry);
      assert.equal(decodeGroupMessage(text), null, text.slice(0, 120));
    }
  });

  test('is bounded: nothing over 4 KB is sent or read', () => {
    const huge = { v: 1, kind: 'leave', hikeId: 'gh-1234', memberId: 'm', pad: 'x'.repeat(MAX_MESSAGE_BYTES) } as const;
    assert.equal(decodeGroupMessage(JSON.stringify(huge)), null);
    const tooBig = { v: 1, kind: 'leave', hikeId: 'gh-1234', memberId: 'm', pad: 'x'.repeat(MAX_MESSAGE_BYTES) };
    assert.equal(encodeGroupMessage(tooBig as unknown as GroupMessage), null);
  });

  test('measures UTF-8 bytes as Nearby sends them', () => {
    for (const text of ['Ana', 'Niño', 'Bundok ⛰', '🥾 trail', '']) {
      assert.equal(utf8Length(text), Buffer.byteLength(text, 'utf8'), text);
    }
  });
});

// --- the QR code ---

describe('Group Hike QR code', () => {
  const code = { hikeId: 'gh-4fk2p9xa', secret: 'K7PM3Q', leaderEndpointName: 'tahak-k7pm3q' };

  test('holds the Hike id, the join secret and the leader endpoint name (v1 and v2 with Destination + Trail)', () => {
    const text = encodeJoinCode(code);
    assert.equal(text, 'TAHAK-GROUP|1|gh-4fk2p9xa|K7PM3Q|tahak-k7pm3q');
    assert.deepEqual(decodeJoinCode(text), code);
    assert.deepEqual(decodeJoinCode(`  ${text}\n`), code, 'a scanner may add whitespace');

    const v2 = { ...code, destinationId: 'mt-batulao', trailId: 'batulao-new-trail' };
    const textV2 = encodeJoinCode(v2);
    assert.equal(textV2, 'TAHAK-GROUP|2|gh-4fk2p9xa|K7PM3Q|tahak-k7pm3q|mt-batulao|batulao-new-trail');
    assert.deepEqual(decodeJoinCode(textV2), v2);
  });

  test('rejects anything that is not a Tahak Group Hike code this version reads', () => {
    for (const text of [
      '',
      'https://example.com',
      'TAHAK-GROUP|3|gh-4fk2p9xa|K7PM3Q|tahak-k7pm3q',
      'TAHAK-GROUP|2|gh-4fk2p9xa|K7PM3Q|tahak-k7pm3q',
      'TAHAK-GROUP|2|gh-4fk2p9xa|K7PM3Q|tahak-k7pm3q|mt-batulao|bad trail',
      'OTHER|1|gh-4fk2p9xa|K7PM3Q|tahak-k7pm3q',
      'TAHAK-GROUP|1|gh-4fk2p9xa|K7PM3|tahak-k7pm3q',
      'TAHAK-GROUP|1|gh-4fk2p9xa|K7PM0Q|tahak-k7pm3q',
      'TAHAK-GROUP|1|gh-4fk2p9xa|K7PM3Q|Ana Santos',
      'TAHAK-GROUP|1|gh 4fk2|K7PM3Q|tahak-k7pm3q',
      'TAHAK-GROUP|1|gh-4fk2p9xa|K7PM3Q|tahak-k7pm3q|extra',
      `TAHAK-GROUP|1|${'g'.repeat(300)}|K7PM3Q|tahak-k7pm3q`,
    ]) {
      assert.equal(decodeJoinCode(text), null, text.slice(0, 80));
    }
  });

  test('will not encode a code that would not scan back', () => {
    assert.throws(() => encodeJoinCode({ ...code, secret: 'abc' }));
    assert.throws(() => encodeJoinCode({ ...code, hikeId: 'a|b' }));
    assert.throws(() => encodeJoinCode({ ...code, leaderEndpointName: 'Ana' }));
    assert.throws(() => encodeJoinCode({ ...code, destinationId: 'mt-batulao' }));
    assert.throws(() => encodeJoinCode({ ...code, trailId: 'batulao-old' }));
    assert.throws(() => encodeJoinCode({ ...code, destinationId: 'mt|batulao', trailId: 'old' }));
    assert.throws(() => encodeJoinCode({ ...code, destinationId: 'mt-batulao', trailId: 'x'.repeat(65) }));
  });

  test('join secrets are six easy-to-read characters', () => {
    const random = seeded(7);
    for (let i = 0; i < 200; i++) {
      const secret = newJoinSecret(random);
      assert.ok(isJoinSecret(secret), secret);
      assert.doesNotMatch(secret, /[01OIL]/);
    }
    assert.equal(newJoinSecret(() => 0.999999), '999999');
  });
});

// --- the member list ---

describe('Group Hike member list', () => {
  const ben = { id: 'm-ben', name: 'Ben' };
  const ana = { id: 'm-ana', name: 'Ana' };
  const cara = { id: 'm-cara', name: 'Cara' };

  test('the leader is first, then this phone, then everyone by name', () => {
    let leader = startLeading(ben, 'gh-1234');
    leader = admitMember(leader, cara);
    leader = admitMember(leader, ana);
    assert.deepEqual(
      memberList(leader).map((m) => [m.name, m.isLeader, m.isSelf]),
      [
        ['Ben', true, true],
        ['Ana', false, false],
        ['Cara', false, false],
      ],
    );
    const joiner = applyRoster(startJoining(cara, 'gh-1234'), ben.id, [ben, ana]);
    assert.equal(joiner.status, 'joined');
    assert.deepEqual(
      memberList(joiner).map((m) => m.name),
      ['Ben', 'Cara', 'Ana'],
      'the roster always includes this phone',
    );
  });

  test('admits up to the limit, and never this phone or the leader twice', () => {
    let leader = startLeading(ben, 'gh-1234');
    for (let i = 0; i < MAX_MEMBERS + 5; i++) leader = admitMember(leader, { id: `m-${i}`, name: `M${i}` });
    assert.equal(Object.keys(leader.members).length, MAX_MEMBERS);
    assert.equal(admitMember(leader, ben), leader);
    assert.equal(removeGroupMember(leader, ben.id), leader, 'the leader is never removed as a member');
    const smaller = removeGroupMember(leader, 'm-0');
    assert.equal(smaller.members['m-0'], undefined);
  });

  test('ending the Hike dissolves the group and clears every member', () => {
    const leader = admitMember(startLeading(ben, 'gh-1234'), ana);
    const ended = dissolve(leader, 'hike-ended');
    assert.equal(ended.status, 'dissolved');
    assert.equal(ended.endReason, 'hike-ended');
    assert.deepEqual(ended.members, {});
    assert.deepEqual(memberList(ended), []);
    assert.equal(admitMember(ended, ana), ended, 'a dissolved group takes no one back');
    assert.equal(dissolve(ended, 'left'), ended);
  });
});

// --- the transport, over an in-memory Nearby ---

function phone(
  air: FakeAir,
  id: string,
  name: string,
  seed: number,
  helloTimeoutMs = 60_000,
  reconnectDelaysMs: readonly number[] = [250],
) {
  const link = air.add(`ep-${id}`);
  const transport = new NearbyTransport({
    link,
    self: { id, name },
    random: seeded(seed),
    log: () => {},
    helloTimeoutMs,
    reconnectDelaysMs,
  });
  const alerts: Alert[] = [];
  const positions: MemberPosition[] = [];
  const left: string[] = [];
  const disconnected: string[] = [];
  let reconnected = 0;
  transport.onReceive((a) => alerts.push(a));
  transport.onPosition((p) => positions.push(p));
  transport.onMemberLeft((m) => left.push(m));
  transport.onMemberDisconnected((m) => disconnected.push(m));
  transport.onReconnected(() => reconnected++);
  return {
    link,
    transport,
    alerts,
    positions,
    left,
    disconnected,
    get reconnected() {
      return reconnected;
    },
  };
}

async function threePhoneGroup() {
  const air = new FakeAir();
  const ben = phone(air, 'm-ben', 'Ben', 1);
  const ana = phone(air, 'm-ana', 'Ana', 2);
  const cara = phone(air, 'm-cara', 'Cara', 3);
  const qr = await ben.transport.lead('gh-4fk2p9xa');
  assert.equal(await ana.transport.join(qr), true);
  await settle();
  assert.equal(await cara.transport.join(qr), true);
  await settle();
  return { air, ben, ana, cara, qr };
}

const names = (t: NearbyTransport) => memberList(t.getGroup()).map((m) => m.name);

describe('NearbyTransport (in-memory Nearby, not real phones)', () => {
  test('the leader advertises the endpoint name in its QR code', async () => {
    const air = new FakeAir();
    const ben = phone(air, 'm-ben', 'Ben', 1);
    const qr = await ben.transport.lead('gh-4fk2p9xa');
    const code = decodeJoinCode(qr);
    assert.ok(code);
    assert.equal(code.hikeId, 'gh-4fk2p9xa');
    assert.equal(ben.link.advertisingAs, code.leaderEndpointName);
    assert.equal(ben.transport.getGroup().status, 'leading');
    await ben.transport.endHike();
  });

  test('two joiners scan the QR code and everyone sees the same members', async () => {
    const { ben, ana, cara } = await threePhoneGroup();
    assert.equal(ana.transport.getGroup().status, 'joined');
    assert.equal(cara.transport.getGroup().status, 'joined');
    assert.deepEqual(names(ben.transport), ['Ben', 'Ana', 'Cara']);
    assert.deepEqual(names(ana.transport), ['Ben', 'Ana', 'Cara']);
    assert.deepEqual(names(cara.transport), ['Ben', 'Cara', 'Ana']);
    assert.equal(ana.link.discovering, false, 'a joined member stops looking');
    await ben.transport.endHike();
    await settle();
  });

  test('positions and Alerts reach every other member, never the sender', async () => {
    const { ben, ana, cara } = await threePhoneGroup();
    ana.transport.sendPosition({ memberId: 'this-phone', memberName: 'This phone', position: HERE, time: T0 });
    ana.transport.send(alertOf('this-phone', 'This phone'));
    await settle();
    await settle();
    for (const other of [ben, cara]) {
      assert.deepEqual(other.positions, [{ memberId: 'm-ana', memberName: 'Ana', position: HERE, time: T0 }]);
      assert.equal(other.alerts.length, 1);
      assert.equal(other.alerts[0].memberId, 'm-ana', 'the transport speaks as this member');
      assert.equal(other.alerts[0].memberName, 'Ana');
      assert.equal(other.alerts[0].type, 'deviation');
      assert.equal(other.alerts[0].offTrailM, 55);
    }
    assert.equal(ana.alerts.length, 0);
    assert.equal(ana.positions.length, 0);

    ben.transport.send(alertOf('this-phone', 'This phone', { type: 'flare', offTrailM: undefined }));
    await settle();
    assert.equal(ana.alerts.at(-1)?.memberId, 'm-ben');
    assert.equal(cara.alerts.at(-1)?.type, 'flare');
    assert.equal(ben.alerts.length, 1, 'the leader does not hear itself');
    await ben.transport.endHike();
    await settle();
  });

  test('the leader drops a member speaking for someone else', async () => {
    const { ben, ana, cara } = await threePhoneGroup();
    const spoof = encodeGroupMessage({ v: 1, kind: 'alert', hikeId: 'gh-4fk2p9xa', alert: alertOf('m-cara', 'Cara') })!;
    await ana.link.sendBytes([ben.link.id], spoof);
    await settle();
    await settle();
    assert.deepEqual(ben.alerts, []);
    assert.deepEqual(cara.alerts, []);
    await ben.transport.endHike();
    await settle();
  });

  test('ignores messages from another Group Hike', async () => {
    const { ben, ana } = await threePhoneGroup();
    const other = encodeGroupMessage({ v: 1, kind: 'alert', hikeId: 'gh-otherhike', alert: alertOf('m-ana', 'Ana') })!;
    await ana.link.sendBytes([ben.link.id], other);
    await settle();
    assert.deepEqual(ben.alerts, []);
    await ben.transport.endHike();
    await settle();
  });

  test('a joiner with the wrong secret is disconnected and never listed', async () => {
    const air = new FakeAir();
    const ben = phone(air, 'm-ben', 'Ben', 1);
    const eve = phone(air, 'm-eve', 'Eve', 9);
    const qr = await ben.transport.lead('gh-4fk2p9xa');
    const forged = qr.replace(/\|[A-Z2-9]{6}\|/, '|ZZZZZZ|');
    assert.notEqual(forged, qr);
    await eve.transport.join(forged);
    await settle();
    await settle();
    assert.deepEqual(names(ben.transport), ['Ben']);
    assert.equal(ben.link.connected.size, 0);
    assert.equal(eve.transport.getGroup().status, 'dissolved');
    assert.equal(eve.transport.getGroup().endReason, 'leader-lost');
    await ben.transport.endHike();
  });

  test('a connection that never says hello is dropped', async () => {
    const air = new FakeAir();
    const ben = phone(air, 'm-ben', 'Ben', 1, 500);
    const stranger = air.add('ep-stranger');
    await ben.transport.lead('gh-4fk2p9xa');
    await stranger.requestConnection('tahak-zzzzzz', ben.link.id);
    await settle();
    await stranger.acceptConnection(ben.link.id);
    await settle();
    assert.equal(ben.link.connected.has('ep-stranger'), true);
    await new Promise((resolve) => setTimeout(resolve, 700));
    assert.equal(ben.link.connected.has('ep-stranger'), false);
    assert.deepEqual(names(ben.transport), ['Ben']);
    await ben.transport.endHike();
  });

  test('a member ending their Hike leaves; the others see them go', async () => {
    const { ben, ana, cara } = await threePhoneGroup();
    await ana.transport.endHike();
    await settle();
    await settle();
    assert.equal(ana.transport.getGroup().status, 'dissolved');
    assert.equal(ana.transport.getGroup().endReason, 'hike-ended');
    assert.deepEqual(ana.left.sort(), ['m-ben', 'm-cara'], 'everyone leaves this phone’s map');
    assert.deepEqual(names(ben.transport), ['Ben', 'Cara']);
    assert.deepEqual(names(cara.transport), ['Ben', 'Cara']);
    assert.deepEqual(ben.left, ['m-ana']);
    assert.deepEqual(cara.left, ['m-ana']);
    await ben.transport.endHike();
    await settle();
  });

  test('the leader ending the Hike dissolves the group for everyone', async () => {
    const { ben, ana, cara } = await threePhoneGroup();
    await ben.transport.endHike();
    await settle();
    await settle();
    for (const p of [ben, ana, cara]) {
      const group = p.transport.getGroup();
      assert.equal(group.status, 'dissolved');
      assert.deepEqual(group.members, {});
      assert.equal(p.link.connected.size, 0);
      assert.equal(p.link.listenerCount(), 0, 'no Nearby listeners left behind');
    }
    assert.equal(ben.transport.getGroup().endReason, 'hike-ended');
    assert.equal(ana.transport.getGroup().endReason, 'leader-ended');
    assert.equal(ben.link.advertisingAs, null);

    // Nothing flows after the group dissolves, and the link is not reused for the next Hike.
    ana.transport.send(alertOf('x', 'x'));
    await settle();
    assert.deepEqual(ben.alerts, []);
    await assert.rejects(ana.transport.lead());
  });

  test('losing the leader keeps members out of range and reconnects automatically when back in range', async () => {
    const { ben, ana, cara } = await threePhoneGroup();
    ana.link.outOfRange(ben.link.id);
    await settle();
    assert.equal(ana.transport.getGroup().status, 'reconnecting');
    assert.deepEqual(names(ben.transport), ['Ben', 'Ana', 'Cara'], 'leader keeps disconnected hiker in roster');
    assert.deepEqual(ben.disconnected, ['m-ana']);
    assert.deepEqual(cara.disconnected, ['m-ana']);
    assert.deepEqual(ben.left, []);

    // Wait past the 250 ms reconnect backoff: Ana discovers Ben again and rejoins automatically.
    await new Promise((resolve) => setTimeout(resolve, 320));
    await settle();
    assert.equal(ana.transport.getGroup().status, 'joined');
    assert.equal(ana.reconnected, 1);
    await ben.transport.endHike();
    await settle();
  });

  test('a phone that cannot advertise stays on a Solo Hike and can try again', async () => {
    const air = new FakeAir();
    const ben = phone(air, 'm-ben', 'Ben', 1);
    ben.link.failAdvertising = true;
    await assert.rejects(ben.transport.lead('gh-4fk2p9xa'), /permission/);
    assert.equal(ben.transport.getGroup().status, 'none');
    assert.equal(ben.link.listenerCount(), 0);
    ben.link.failAdvertising = false;
    await ben.transport.lead('gh-4fk2p9xa');
    assert.equal(ben.transport.getGroup().status, 'leading');
    await ben.transport.endHike();
  });

  test('a QR code from something else does not start a join', async () => {
    const air = new FakeAir();
    const ana = phone(air, 'm-ana', 'Ana', 2);
    assert.equal(await ana.transport.join('https://example.com'), false);
    assert.equal(ana.transport.getGroup().status, 'none');
    assert.equal(ana.link.discovering, false);
  });

  test('the loopback still works beside it, for the simulated member', async () => {
    const [phoneEnd, otherEnd] = createLoopbackPair();
    const got: Alert[] = [];
    phoneEnd.onReceive((a) => got.push(a));
    otherEnd.send(alertOf('ana-sim', 'Ana', { simulated: true }));
    await settle();
    assert.equal(got.length, 1);
    assert.equal(got[0].simulated, true);
  });
});

test('unknown message kinds are ignored', () => {
  assert.equal(decodeGroupMessage(JSON.stringify({ v: 1, kind: 'future', hikeId: 'gh-abcd1234' })), null);
});

test('an existing member reconnects into its slot when full', async () => {
  const air = new FakeAir();
  const leader = phone(air, 'leader-reconnect', 'Leader', 1);
  const qr = await leader.transport.lead('gh-4fk2p9xa');
  const members = Array.from({ length: 19 }, (_, i) => phone(air, `reconnect-${i}`, 'Member', i + 2));
  for (const member of members) await member.transport.join(qr);
  await settle();
  const replacement = new NearbyTransport({ link: air.add('replacement'), self: { id: 'reconnect-0', name: 'Member' }, random: seeded(900), log: () => {} });
  await replacement.join(qr);
  await settle();
  assert.equal(replacement.getGroup().status, 'joined');
  assert.equal(Object.keys(leader.transport.getGroup().members).length, MAX_MEMBERS);
  await leader.transport.endHike();
});
