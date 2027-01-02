import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { shouldShow, showsWhileOpen } from '../src/modules/hike/deviation/notificationIds.ts';
import {
  actionOf,
  createProgressLedger,
  jumpOffNotice,
  PROGRESS_NOTIFICATION_IDS,
  summitNotice,
} from '../src/modules/hike/progress/progressNotices.ts';
import hikeStrings from '../src/modules/hike/strings.ts';

const s = hikeStrings.en;

describe('Hike progress notifications', () => {
  test('the summit notice names the summit with its elevation and moving time', () => {
    const notice = summitNotice(s, { summitName: 'Mt. Batulao summit', elevationM: 811.4, movingTime: '01:22:05', hasWayDownChoice: false });
    assert.equal(notice.title, 'You reached Mt. Batulao summit!');
    assert.equal(notice.body, '811 m · 01:22:05 moving. Take a photo Memory?');
    assert.equal(notice.action, 'camera');
  });

  test('with another Trail down from the top, it asks for the way down and opens that question', () => {
    const notice = summitNotice(s, { summitName: 'Mt. Batulao summit', elevationM: null, movingTime: '01:22:05', hasWayDownChoice: true });
    assert.match(notice.body, /^01:22:05 moving\. .*Going down another way\? Tap to choose\.$/);
    assert.equal(notice.action, 'way-down');
  });

  test('the jump-off notice asks to end the Hike', () => {
    const notice = jumpOffNotice(s, { jumpOffName: 'Batulao jump-off' });
    assert.equal(notice.title, 'Back at Batulao jump-off');
    assert.equal(notice.action, 'end-hike');
  });

  test('Filipino text fills in the same way', () => {
    const notice = summitNotice(hikeStrings.fil, { summitName: 'Mt. Ulap', elevationM: 1846, movingTime: '02:00:00', hasWayDownChoice: false });
    assert.equal(notice.title, 'Narating mo ang Mt. Ulap!');
    assert.ok(notice.body.startsWith('1846 m · 02:00:00'));
  });

  test('each notification shows once per Hike', () => {
    const ledger = createProgressLedger();
    assert.equal(ledger.claim(1, 'summit'), true);
    assert.equal(ledger.claim(1, 'summit'), false);
    assert.equal(ledger.claim(1, 'jump-off'), true);
    assert.equal(ledger.claim(2, 'summit'), true);
  });

  test('they stay off the screen while Tahak is open; only safety alarms pop up there', () => {
    for (const id of PROGRESS_NOTIFICATION_IDS) {
      assert.equal(showsWhileOpen(id), false);
      assert.equal(shouldShow(id, true), false);
      assert.equal(shouldShow(id, false), true);
    }
    assert.equal(shouldShow('tahak-deviation', true), true);
    assert.equal(shouldShow('tahak-forecast', false), false);
  });

  test('a tap is read only from Tahak’s own data', () => {
    assert.equal(actionOf({ progressAction: 'way-down' }), 'way-down');
    assert.equal(actionOf({ progressAction: 'end-hike' }), 'end-hike');
    assert.equal(actionOf({ progressAction: 'delete-everything' }), null);
    assert.equal(actionOf(null), null);
    assert.equal(actionOf('way-down'), null);
  });
});
