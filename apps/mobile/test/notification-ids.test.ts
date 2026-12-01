// Which of Tahak's notifications still pop up while Tahak is open: only the safety alarms.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEVIATION_NOTIFICATION_ID,
  groupNotificationId,
  showsWhileOpen,
} from '../src/modules/hike/deviation/notificationIds.ts';

test('the Deviation alarm shows while Tahak is open', () => {
  assert.equal(showsWhileOpen(DEVIATION_NOTIFICATION_ID), true);
});

test("a group member's alarm shows while Tahak is open", () => {
  assert.equal(showsWhileOpen(groupNotificationId('m-42')), true);
});

test('other notifications are left to the screen', () => {
  assert.equal(showsWhileOpen('tahak-forecast'), false);
  assert.equal(showsWhileOpen(''), false);
  assert.equal(showsWhileOpen('expo-random-id'), false);
});
