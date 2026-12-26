import { describe, expect, it } from 'vitest';
import {
  deriveMountainLevel,
  destinationFormFromMountain,
  mountainForm,
  validateMountain,
  validateTrail,
} from '../src/lib/validate';
import type { MountainRow } from '../src/lib/types';

describe('mountains validation & promotion', () => {
  it('derives level from destination_id and published facts', () => {
    expect(deriveMountainLevel('batulao', [])).toBe('trail');
    expect(deriveMountainLevel(null, [{ title: 'Mt. Apo', url: 'https://example.com' }])).toBe('facts');
    expect(deriveMountainLevel(null, [])).toBe('listed');
  });

  it('validates a mountain form with alt names, access status, and sources', () => {
    const form = mountainForm();
    form.id = 'banahaw';
    form.name = 'Mount Banahaw';
    form.alt_names = 'Banahao, Bundok Banahaw';
    form.municipality = 'Tayabas';
    form.province = 'Quezon';
    form.region = 'Calabarzon';
    form.island_group = 'Luzon';
    form.latitude = '14.0675';
    form.longitude = '121.4923';
    form.elevation_m = '2169';
    form.status = 'closed';
    form.status_note = 'DENR closed.';
    form.status_as_of = '2026-04';
    form.sources = 'https://osm.org/node/1\nhttps://en.wikipedia.org/wiki/Banahaw';

    const result = validateMountain(form, [{ title: 'Mt. Banahaw', url: 'https://example.com' }], null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.level).toBe('facts');
    expect(result.value.alt_names).toEqual(['Banahao', 'Bundok Banahaw']);
    expect(result.value.sources).toHaveLength(2);
    expect(result.value.status).toBe('closed');
  });

  it('rejects malformed status_as_of and out-of-range coordinates', () => {
    const form = mountainForm();
    form.id = 'bad-peak';
    form.name = 'Bad Peak';
    form.latitude = '999';
    form.status_as_of = 'April 2026';

    const result = validateMountain(form, [], null);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.latitude).toBeTruthy();
    expect(result.errors.status_as_of).toBeTruthy();
  });

  it('pre-fills a Destination form when promoting a mountain', () => {
    const mountain: MountainRow = {
      id: 'aminduen',
      name: 'Mount Aminduen',
      alt_names: ['Alto Peak'],
      latitude: 11.104,
      longitude: 124.742,
      elevation_m: 1200,
      municipality: 'Jaro',
      province: 'Leyte',
      region: 'Eastern Visayas',
      island_group: 'Visayas',
      level: 'facts',
      destination_id: null,
      status: 'not_confirmed',
      status_note: null,
      status_source: null,
      status_as_of: null,
      published: [],
      sources: [],
    };
    const dest = destinationFormFromMountain(mountain);
    expect(dest.id).toBe('aminduen');
    expect(dest.name).toBe('Mount Aminduen');
    expect(dest.region).toBe('Jaro, Leyte');
    expect(dest.elevation_m).toBe('1200');
  });

  it('validates optional ascent_m and descent_minutes on Trails', () => {
    const line = {
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [120.8, 14.04] as [number, number],
          [120.81, 14.05] as [number, number],
        ],
      },
      distanceM: 3400,
    };
    const ok = validateTrail(
      { id: 'batulao-new', name: 'New Trail', name_fil: 'Bagong Trail', ascent_m: '450', descent_minutes: '135' },
      'batulao',
      line,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.ascent_m).toBe(450);
      expect(ok.value.descent_minutes).toBe(135);
    }

    const bad = validateTrail(
      { id: 'batulao-new', name: 'New Trail', name_fil: '', ascent_m: '-10', descent_minutes: '0' },
      'batulao',
      line,
    );
    expect(bad.ok).toBe(false);
  });
});
