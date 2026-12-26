// Pre-Hike Trail notice tests: shows once when starting an Ulap Hike and never for Batulao.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  confirmPreHikeNotice,
  preHikeTrailNotice,
  type PreHikeNoticeKind,
} from '../src/modules/hike/trail/trailNotice.ts';

describe('preHikeTrailNotice', () => {
  test('returns ulap_summit_only for Mt. Ulap and never for Batulao or Pulag', () => {
    assert.equal(preHikeTrailNotice('ulap', 'ulap-eco-trail'), 'ulap_summit_only');
    assert.equal(preHikeTrailNotice('ulap', null), 'ulap_summit_only');
    assert.equal(preHikeTrailNotice('batulao', 'batulao-new-trail'), null);
    assert.equal(preHikeTrailNotice('batulao', 'batulao-old-trail'), null);
    assert.equal(preHikeTrailNotice('pulag', 'pulag-ambangeg'), null);
  });

  test('confirmPreHikeNotice asks once for Mt. Ulap and respects cancel vs proceed', async () => {
    const shown: PreHikeNoticeKind[] = [];
    const proceed = await confirmPreHikeNotice('ulap', 'ulap-eco-trail', async (kind) => {
      shown.push(kind);
      return true;
    });
    assert.equal(proceed, true);
    assert.deepEqual(shown, ['ulap_summit_only']);

    const cancelled = await confirmPreHikeNotice('ulap', 'ulap-eco-trail', async () => false);
    assert.equal(cancelled, false);
  });

  test('confirmPreHikeNotice never asks for Batulao', async () => {
    let asked = 0;
    const proceed = await confirmPreHikeNotice('batulao', 'batulao-new-trail', async () => {
      asked += 1;
      return false;
    });
    assert.equal(proceed, true);
    assert.equal(asked, 0);
  });
});
