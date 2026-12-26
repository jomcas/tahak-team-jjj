// SOS position card tests: coordinates, accuracy, staleness (> 2 min amber),
// exact match between card and copied text, simulated-position guard, and confirmed numbers.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { DestinationPack } from '../src/modules/destination-pack/types.ts';
import {
  buildSmsUri,
  buildSosPositionView,
  confirmedLocalNumbers,
  formatSosCardText,
  resolveTrailContextFromPack,
  STALE_POSITION_MS,
} from '../src/modules/flare/sosPosition.ts';
import flareStrings from '../src/modules/flare/strings.ts';

const NOW = 1_700_000_000_000;

const batulaoPack: DestinationPack = {
  destination: {
    id: 'batulao',
    name: 'Mt. Batulao',
    region: 'Nasugbu, Batangas',
    summary: { en: '', fil: '' },
    latitude: 14.0399,
    longitude: 120.8024,
    elevationM: 811,
    packVersion: 2,
    mapPath: 'batulao-v2.pmtiles',
    mapBytes: 1500000,
    isPlaceholder: false,
  },
  trails: [
    {
      id: 'batulao-new-trail',
      destinationId: 'batulao',
      name: 'New Trail',
      nameFil: 'Bagong Trail',
      distanceM: 3392,
      geometry: { type: 'LineString', coordinates: [[120.8205, 14.0554], [120.8024, 14.0399]] },
    },
  ],
  waypoints: [
    {
      id: 'wp-peak8',
      trailId: 'batulao-new-trail',
      type: 'campsite',
      name: 'Peak 8 campsite',
      nameFil: 'Kampuhan sa Peak 8',
      latitude: 14.04567,
      longitude: 120.80291,
      elevationM: null,
      position: 2,
      distanceM: 2517,
    },
  ],
  passages: [],
  mapFileUri: 'file:///packs/batulao/map.pmtiles',
  downloadedAt: '2026-10-10T00:00:00Z',
};

describe('SOS position card', () => {
  test('fresh real GPS fix: copied text matches the card lines verbatim', () => {
    const spot = { latitude: 14.0479, longitude: 120.80291 };
    const trailContext = resolveTrailContextFromPack(batulaoPack, 'en', spot, 'batulao-new-trail');
    const view = buildSosPositionView({
      fix: { ...spot, accuracyM: 12.4, timestamp: NOW - 30_000, source: 'gps' },
      nowMs: NOW,
      trailContext,
    });
    assert.equal(view.status, 'fix');
    assert.equal(view.stale, false);
    assert.equal(view.coordsText, '14.04790° N, 120.80291° E');

    const card = formatSosCardText(view, flareStrings.en);
    assert.equal(card.metaLine, 'Within 12 m · just now');
    assert.equal(card.trailLine, 'Mt. Batulao, New Trail');
    assert.match(card.waypointLine ?? '', /^Nearest Waypoint: Peak 8 campsite \(\d+ m away\)$/);
    assert.equal(
      card.copyText,
      [view.coordsText, card.metaLine, card.trailLine, card.waypointLine].join('\n'),
    );

    const sms = buildSmsUri(card.copyText!, 'android');
    assert.ok(sms.startsWith('sms:?body='));
    assert.equal(decodeURIComponent(sms.slice('sms:?body='.length)), card.copyText);
  });

  test('old position (> 2 minutes) is marked stale (amber) and explicitly labelled old in copied text', () => {
    const viewAtBoundary = buildSosPositionView({
      fix: { latitude: 14.04567, longitude: 120.80291, accuracyM: 15, timestamp: NOW - STALE_POSITION_MS, source: 'gps' },
      nowMs: NOW,
      trailContext: null,
    });
    assert.equal(viewAtBoundary.status, 'fix');
    assert.equal(viewAtBoundary.stale, false);

    const oldView = buildSosPositionView({
      fix: { latitude: 14.04567, longitude: 120.80291, accuracyM: 15, timestamp: NOW - 14 * 60_000, source: 'gps' },
      nowMs: NOW,
      trailContext: null,
    });
    assert.equal(oldView.status, 'fix');
    assert.equal(oldView.stale, true);

    const enCard = formatSosCardText(oldView, flareStrings.en);
    assert.match(enCard.metaLine, /old position/i);
    assert.match(enCard.metaLine, /14 minutes ago/i);
    assert.match(enCard.copyText ?? '', /old position/i);

    const filCard = formatSosCardText(oldView, flareStrings.fil);
    assert.match(filCard.metaLine, /lumang posisyon/i);
    assert.match(filCard.copyText ?? '', /lumang posisyon/i);
  });

  test('a simulated position can never be shown or copied as a real one', () => {
    const trailContext = resolveTrailContextFromPack(
      batulaoPack,
      'en',
      { latitude: 14.04567, longitude: 120.80291 },
      'batulao-new-trail',
    );
    const view = buildSosPositionView({
      fix: {
        latitude: 14.04567,
        longitude: 120.80291,
        accuracyM: 5,
        timestamp: NOW,
        source: 'simulated',
      },
      nowMs: NOW,
      trailContext,
    });
    assert.equal(view.status, 'none');
    assert.equal(view.simulatedBlocked, true);
    assert.equal(view.trailContext, null);

    const card = formatSosCardText(view, flareStrings.en);
    assert.equal(card.copyText, null);
  });

  test('no GPS fix yet produces status none and no copyable text', () => {
    const view = buildSosPositionView({ fix: null, nowMs: NOW, trailContext: null });
    assert.equal(view.status, 'none');
    assert.equal(view.simulatedBlocked, false);
    assert.equal(formatSosCardText(view, flareStrings.en).copyText, null);
  });

  test('confirmed local emergency numbers: none for Batulao/Pulag, verified Itogon MDRRMO for Ulap only', () => {
    assert.deepEqual(confirmedLocalNumbers('batulao'), []);
    assert.deepEqual(confirmedLocalNumbers('pulag'), []);
    assert.deepEqual(confirmedLocalNumbers(null), []);
    const ulap = confirmedLocalNumbers('ulap');
    assert.equal(ulap.length, 3);
    assert.ok(ulap.every((c) => c.office === 'Itogon MDRRMO' && c.asOf === '2026-02-02'));
  });
});
