// Tests for the Explore mountains directory: paginated Supabase fetch, atomic offline cache,
// search across 2,882 peaks (including alt_names and listed-only search unlock), filters,
// and offline vs server-error directory loading.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildBundledDirectory } from '../src/modules/destination-pack/bundledDirectory.ts';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { fetchAllMountains, type MountainRow } from '../src/modules/destination-pack/mountains.ts';
import {
  createMountainsCacheStore,
  withTrailPreviews,
  type CacheFileApi,
} from '../src/modules/destination-pack/mountainsCacheStore.ts';
import type { Mountain } from '../src/modules/destination-pack/mountainTypes.ts';
import type { Destination } from '../src/modules/destination-pack/types.ts';
import { loadExploreDirectory } from '../src/modules/explore/catalogStatus.ts';
import {
  activeFilterCount,
  ledgerSections,
  galleryColumns,
  gallerySections,
  pickSpotlightEntry,
  descentEstimate,
  availableRegions,
  buildMountainEntries,
  DEFAULT_EXPLORE_FILTERS,
  filterMountainEntries,
  mountainPlaceLabel,
  parseDaysBucket,
  splitExploreSections,
} from '../src/modules/explore/mountainQuery.ts';

function sampleDest(id: string, name: string, region: string): Destination {
  return {
    id,
    name,
    region,
    summary: { en: 'Summary', fil: 'Buod' },
    latitude: 14.04,
    longitude: 120.8,
    elevationM: 811,
    packVersion: 1,
    mapPath: `${id}.pmtiles`,
    mapBytes: 1_000_000,
    isPlaceholder: false,
  };
}

function sampleMountain(overrides: Partial<Mountain> & { id: string; name: string }): Mountain {
  return {
    altNames: [],
    latitude: 14.0,
    longitude: 120.8,
    elevationM: 1000,
    municipality: null,
    province: 'Batangas',
    region: 'Calabarzon',
    islandGroup: 'Luzon',
    level: 'trail',
    destinationId: null,
    status: 'not_confirmed',
    statusNote: null,
    statusSource: null,
    statusAsOf: null,
    published: [],
    sources: [],
    ...overrides,
  };
}

describe('fetchAllMountains pagination', () => {
  test('fetches multiple pages until a partial page ends pagination', async () => {
    const calls: string[] = [];
    const totalRows: MountainRow[] = Array.from({ length: 5 }, (_, i) => ({
      id: `peak-${i}`,
      name: `Mount Peak ${i}`,
      level: 'listed',
      sources: [],
    }));
    const fakeFetch = (async (input: string) => {
      calls.push(input);
      const url = new URL(input);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Number(url.searchParams.get('limit') ?? 2);
      const slice = totalRows.slice(offset, offset + limit);
      return { ok: true, status: 200, text: async () => JSON.stringify(slice) };
    }) as unknown as typeof fetch;

    const result = await fetchAllMountains(
      { url: 'https://x.supabase.co', anonKey: 'sb_publishable_x', fetch: fakeFetch },
      2,
    );
    assert.equal(result.length, 5);
    assert.equal(calls.length, 3);
    assert.ok(calls[0].includes('offset=0'));
    assert.ok(calls[1].includes('offset=2'));
    assert.ok(calls[2].includes('offset=4'));
  });

  test('returns empty array on 404 so pre-publish servers fall back to destinations', async () => {
    const fakeFetch = (async () => ({ ok: false, status: 404, text: async () => '' })) as unknown as typeof fetch;
    const result = await fetchAllMountains({
      url: 'https://x.supabase.co',
      anonKey: 'sb_publishable_x',
      fetch: fakeFetch,
    });
    assert.deepEqual(result, []);
  });
});

describe('mountainsCacheStore', () => {
  test('writes atomically via temp file and reads back intact', async () => {
    const files = new Map<string, string>();
    const api: CacheFileApi = {
      async readText(path) {
        return files.get(path) ?? null;
      },
      async writeText(path, content) {
        files.set(path, content);
      },
      async move(from, to) {
        const data = files.get(from);
        if (data === undefined) throw new Error('missing');
        files.set(to, data);
        files.delete(from);
      },
      async remove(path) {
        files.delete(path);
      },
    };
    const store = createMountainsCacheStore(api);
    assert.equal(await store.read(), null);

    const list = [sampleMountain({ id: 'batulao', name: 'Mt. Batulao', destinationId: 'batulao' })];
    await store.write(list);
    assert.equal(files.has('.mountains-cache.tmp.json'), false);
    const readBack = await store.read();
    assert.equal(readBack?.length, 1);
    assert.equal(readBack?.[0].name, 'Mt. Batulao');

    // Corrupt JSON returns null instead of crashing.
    files.set('mountains-cache.json', '{not-json');
    assert.equal(await store.read(), null);
  });
});

describe('mountainQuery search & filters', () => {
  const batulaoDest = sampleDest('batulao', 'Mt. Batulao', 'Nasugbu, Batangas');
  const ulapDest = sampleDest('ulap', 'Mt. Ulap', 'Itogon, Benguet');

  const catalog: Mountain[] = [
    sampleMountain({
      id: 'batulao',
      name: 'Mt. Batulao',
      municipality: 'Nasugbu',
      province: 'Batangas',
      region: 'Calabarzon',
      islandGroup: 'Luzon',
      level: 'trail',
      destinationId: 'batulao',
      published: [
        {
          title: 'Mt. Batulao',
          url: 'https://example.com',
          date: '2012-01-01',
          hoursToSummit: '2-3',
          days: '1',
          difficultyOf9: 4,
          jumpOffText: 'Evercrest',
        },
      ],
    }),
    sampleMountain({
      id: 'ulap',
      name: 'Mt. Ulap',
      municipality: 'Itogon',
      province: 'Benguet',
      region: 'CAR',
      islandGroup: 'Luzon',
      level: 'trail',
      destinationId: 'ulap',
      published: [
        {
          title: 'Mt. Ulap',
          url: 'https://example.com',
          date: '2015-01-01',
          hoursToSummit: '2-3',
          days: '1',
          difficultyOf9: 3,
          jumpOffText: 'Ampucao',
        },
      ],
    }),
    sampleMountain({
      id: 'aminduen',
      name: 'Mount Aminduen',
      altNames: ['Alto Peak'],
      municipality: 'Jaro',
      province: 'Leyte',
      region: 'Eastern Visayas',
      islandGroup: 'Visayas',
      level: 'facts',
      published: [
        {
          title: 'Alto Peak',
          url: 'https://example.com',
          date: '2008-02-25',
          hoursToSummit: '11-14',
          days: '3-4',
          difficultyOf9: 6,
          jumpOffText: 'Lake Danao',
        },
      ],
    }),
    sampleMountain({
      id: 'banahaw',
      name: 'Mount Banahaw',
      municipality: 'Tayabas',
      province: 'Quezon',
      region: 'Calabarzon',
      islandGroup: 'Luzon',
      level: 'facts',
      status: 'closed',
      statusNote: 'DENR closed.',
      statusAsOf: '2026-04',
      published: [
        {
          title: 'Mt. Banahaw',
          url: 'https://example.com',
          date: '2007-08-18',
          hoursToSummit: '6-7',
          days: '2-3',
          difficultyOf9: 5,
          jumpOffText: 'Kinabuhayan',
        },
      ],
    }),
    sampleMountain({
      id: 'balungao',
      name: 'Mount Balungao',
      municipality: 'Balungao',
      province: 'Pangasinan',
      region: 'Ilocos Region',
      islandGroup: 'Luzon',
      level: 'listed',
    }),
  ];

  const entries = buildMountainEntries(catalog, [batulaoDest, ulapDest], [batulaoDest]);

  test('default browse hides listed-only peaks and pins downloaded packs first', () => {
    const visible = filterMountainEntries(entries, '', DEFAULT_EXPLORE_FILTERS);
    assert.deepEqual(
      visible.map((e) => e.mountain.id),
      ['batulao', 'ulap', 'aminduen', 'banahaw'],
    );
    const sections = splitExploreSections(visible);
    assert.deepEqual(
      sections.saved.map((e) => e.mountain.id),
      ['batulao'],
    );
    assert.equal(sections.rest.length, 3);
  });

  test('search unlocks listed-only peaks and matches alt_names, province, and region', () => {
    const byListed = filterMountainEntries(entries, 'Balungao', DEFAULT_EXPLORE_FILTERS);
    assert.deepEqual(
      byListed.map((e) => e.mountain.id),
      ['balungao'],
    );

    const byAlt = filterMountainEntries(entries, 'Alto Peak', DEFAULT_EXPLORE_FILTERS);
    assert.deepEqual(
      byAlt.map((e) => e.mountain.id),
      ['aminduen'],
    );

    const byProvince = filterMountainEntries(entries, 'Leyte', DEFAULT_EXPLORE_FILTERS);
    assert.deepEqual(
      byProvince.map((e) => e.mountain.id),
      ['aminduen'],
    );
  });

  test('filters by availability, island group, region, days, and difficulty', () => {
    assert.deepEqual(
      filterMountainEntries(entries, '', { ...DEFAULT_EXPLORE_FILTERS, availability: 'offline_only' }).map(
        (e) => e.mountain.id,
      ),
      ['batulao'],
    );
    assert.deepEqual(
      filterMountainEntries(entries, '', { ...DEFAULT_EXPLORE_FILTERS, availability: 'trail_only' }).map(
        (e) => e.mountain.id,
      ),
      ['batulao', 'ulap'],
    );
    assert.deepEqual(
      filterMountainEntries(entries, '', { ...DEFAULT_EXPLORE_FILTERS, islandGroup: 'Visayas' }).map(
        (e) => e.mountain.id,
      ),
      ['aminduen'],
    );
    assert.deepEqual(
      filterMountainEntries(entries, '', { ...DEFAULT_EXPLORE_FILTERS, days: 'day' }).map((e) => e.mountain.id),
      ['batulao', 'ulap'],
    );
    assert.deepEqual(
      filterMountainEntries(entries, '', { ...DEFAULT_EXPLORE_FILTERS, difficulty: 'hard' }).map((e) => e.mountain.id),
      ['aminduen'],
    );
    assert.equal(activeFilterCount({ ...DEFAULT_EXPLORE_FILTERS, islandGroup: 'Luzon', days: 'day' }), 2);
    assert.deepEqual(availableRegions(entries, 'Luzon'), ['Calabarzon', 'CAR', 'Ilocos Region']);
  });

  test('parseDaysBucket classifies day, overnight, and multi-day trips', () => {
    assert.equal(
      parseDaysBucket([
        { title: 'a', url: 'u', date: null, hoursToSummit: null, days: '1', difficultyOf9: null, jumpOffText: null },
      ]),
      'day',
    );
    assert.equal(
      parseDaysBucket([
        { title: 'a', url: 'u', date: null, hoursToSummit: null, days: '1-2', difficultyOf9: null, jumpOffText: null },
      ]),
      'overnight',
    );
    assert.equal(
      parseDaysBucket([
        { title: 'a', url: 'u', date: null, hoursToSummit: null, days: '3-4', difficultyOf9: null, jumpOffText: null },
      ]),
      'multi',
    );
  });

  test('pre-publish fallback synthesizes entries from destinations when mountains is empty', () => {
    const fallback = buildMountainEntries([], [batulaoDest, ulapDest], [batulaoDest]);
    assert.equal(fallback.length, 2);
    assert.equal(fallback.find((e) => e.mountain.id === 'batulao')?.downloaded, true);
    assert.equal(fallback.find((e) => e.mountain.id === 'ulap')?.mountain.level, 'trail');
  });
});

describe('loadExploreDirectory', () => {
  const batulao = sampleDest('batulao', 'Mt. Batulao', 'Nasugbu, Batangas');
  const mtn = sampleMountain({ id: 'batulao', name: 'Mt. Batulao', destinationId: 'batulao' });

  test('caches fetched mountains when online', async () => {
    let written: Mountain[] = [];
    const result = await loadExploreDirectory({
      listCatalog: async () => [batulao],
      listDownloaded: async () => [batulao],
      listMountains: async () => [mtn],
      readCachedMountains: async () => null,
      writeCachedMountains: async (m) => {
        written = m;
      },
    });
    assert.equal(result.status, 'online');
    assert.equal(result.entries.length, 1);
    assert.equal(written.length, 1);
  });

  test('keeps cached mountains and downloaded packs when offline', async () => {
    const cachedOnly = sampleMountain({ id: 'banahaw', name: 'Mount Banahaw', level: 'facts' });
    const result = await loadExploreDirectory({
      listCatalog: async () => {
        throw new TypeError('Network request failed');
      },
      listDownloaded: async () => [batulao],
      listMountains: async () => {
        throw new TypeError('Network request failed');
      },
      readCachedMountains: async () => [mtn, cachedOnly],
      writeCachedMountains: async () => undefined,
      isOnline: async () => false,
    });
    assert.equal(result.status, 'offline');
    assert.equal(result.entries.length, 2);
  });

  test('reports server_error distinct from offline while keeping cache', async () => {
    const result = await loadExploreDirectory({
      listCatalog: async () => {
        throw new Error('Supabase answered 503.');
      },
      listDownloaded: async () => [batulao],
      listMountains: async () => {
        throw new Error('Supabase answered 503.');
      },
      readCachedMountains: async () => [mtn],
      writeCachedMountains: async () => undefined,
      isOnline: async () => true,
    });
    assert.equal(result.status, 'server_error');
    assert.equal(result.entries.length, 1);
  });
});

test('ledger groups trail regions, folds facts by default and exposes name-only peaks on search', () => {
  const entries = buildMountainEntries(
    [
      sampleMountain({ id: 'a', name: 'Mount Ápo', trails: [{ id: 't', name: 'Kapatagan Trail', distanceM: 7000 }] }),
      sampleMountain({ id: 'b', name: 'Mt. B', level: 'facts' }),
      sampleMountain({ id: 'c', name: 'Mount C', level: 'listed' }),
    ],
    [],
    [],
  );
  assert.equal(filterMountainEntries(entries, 'Mt. Apo', DEFAULT_EXPLORE_FILTERS)[0]?.mountain.id, 'a');
  assert.equal(filterMountainEntries(entries, 'Kapatagan', DEFAULT_EXPLORE_FILTERS)[0]?.mountain.id, 'a');
  const ledger = ledgerSections(filterMountainEntries(entries, '', DEFAULT_EXPLORE_FILTERS), false);
  assert.equal(ledger.factsCount, 1);
  assert.deepEqual(
    ledger.sections.map((s) => s.key),
    ['Calabarzon'],
  );
  assert.deepEqual(
    ledgerSections(entries, true).sections.map((s) => s.key),
    ['Calabarzon', 'facts', 'listed'],
  );
});
test('first hikes exclude closures and unknown difficulty, and days and difficulty must match a single trail', () => {
  const trails = [
    { id: 'a', name: 'short', distanceM: 2000, difficultyOf9: 7, tripLength: '1' },
    { id: 'b', name: 'long', distanceM: 3000, difficultyOf9: 3, tripLength: '2' },
  ];
  const entries = buildMountainEntries(
    [
      sampleMountain({ id: 'a', name: 'A', trails }),
      sampleMountain({ id: 'b', name: 'B', status: 'closed', trails }),
      sampleMountain({ id: 'c', name: 'C' }),
      sampleMountain({ id: 'd', name: 'D', level: 'facts', trails }),
    ],
    [],
    [],
  );
  const first = { ...DEFAULT_EXPLORE_FILTERS, first: true };
  assert.deepEqual(
    filterMountainEntries(entries, '', first).map((e) => e.mountain.id),
    ['a'],
  );
  assert.equal(filterMountainEntries(entries, '', { ...first, days: 'day' }).length, 0);
  assert.equal(filterMountainEntries(entries, '', { ...first, days: 'overnight' }).length, 1);
  assert.equal(filterMountainEntries(entries, '', { ...first, difficulty: 'hard' }).length, 0);
});

test('airplane-mode first launch has 2,882 names, 367 lightweight trails, 16 regions and seed ascent', () => {
  const rows = JSON.parse(readFileSync(join(import.meta.dirname, '../../../content/mountains/catalog.json'), 'utf8'));
  const packs = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/trailPreviews.json'), 'utf8'));
  const all = buildBundledDirectory(rows, packs);
  const entries = buildMountainEntries(all, [], []);
  assert.equal(entries.length, 2882);
  const browse = filterMountainEntries(entries, '', DEFAULT_EXPLORE_FILTERS);
  assert.equal(browse.length, 317);
  const ledger = ledgerSections(browse, false);
  assert.equal(ledger.sections.length, 16);
  assert.equal(ledger.factsCount, 79);
  const trails = all.flatMap((m) => m.trails ?? []);
  assert.equal(trails.length, 367);
  assert.deepEqual(
    trails
      .filter((t) =>
        ['batulao-new-trail', 'batulao-old-trail', 'ulap-eco-trail', 'pulag-ambangeg-trail'].includes(t.id),
      )
      .map((t) => t.ascentM)
      .sort(),
    [380, 430, 553, 620],
  );
  assert.equal(trails.filter((t) => t.descentMinutes).length, 363);
  assert.ok(trails.every((t) => !('geometry' in t)));
  assert.ok(browse.filter((e) => e.mountain.level === 'trail').every((e) => e.destination?.mapBytes));
  assert.equal(
    filterMountainEntries(entries, 'Eco-Trail mula Ampucao', DEFAULT_EXPLORE_FILTERS)[0].destination?.id,
    'ulap',
  );
  assert.equal(filterMountainEntries(entries, 'mt. pulag', DEFAULT_EXPLORE_FILTERS)[0].destination?.id, 'pulag');
});
test('new status replaces cached access while missing remote ascent falls back by trail id', () => {
  const cached = sampleMountain({
    id: 'a',
    name: 'A',
    destinationId: 'pack',
    trails: [{ id: 'old', name: 'Old', distanceM: 3100, ascentM: 380 }],
  });
  const remote = { ...cached, status: 'closed' as const, trails: undefined };
  const [updated] = withTrailPreviews(
    [remote],
    [{ id: 'old', destinationId: 'pack', distanceM: 3200, name: 'New name', ascentM: null }],
    [cached],
  );
  assert.equal(updated.status, 'closed');
  assert.equal(updated.trails?.[0].ascentM, 380);
  assert.equal(updated.trails?.[0].name, 'New name');
  assert.equal(updated.trails?.[0].distanceM, 3200);
});

test('trail comparison uses mapped minutes or the documented 1.4 km/h descent fallback', () => {
  assert.equal(descentEstimate({ distanceM: 3392, descentMinutes: null }), 146);
  assert.equal(descentEstimate({ distanceM: 3392, descentMinutes: 107 }), 107);
  assert.equal(descentEstimate({ distanceM: 0 }), null);
});

test('Explore gallery computes responsive columns, picks photo spotlight, deduplicates saved peaks, and orders regions by Trail count', () => {
  assert.equal(galleryColumns(320, 1), 1);
  assert.equal(galleryColumns(390, 1.3), 1);
  assert.equal(galleryColumns(390, 1), 2);
  assert.equal(galleryColumns(640, 1), 3);
  assert.equal(galleryColumns(900, 1), 4);

  const rows = JSON.parse(readFileSync(join(import.meta.dirname, '../../../content/mountains/catalog.json'), 'utf8'));
  const packs = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/trailPreviews.json'), 'utf8'));
  const all = buildBundledDirectory(rows, packs);
  const entries = buildMountainEntries(all, [], []);
  const browse = filterMountainEntries(entries, '', DEFAULT_EXPLORE_FILTERS);

  const spotlight = pickSpotlightEntry(browse, ['ulap']);
  assert.equal(spotlight?.mountain.destinationId, 'ulap');

  const excluded = new Set([spotlight!.mountain.id]);
  const { regions, facts } = gallerySections(browse, excluded);
  assert.equal(facts.length, 79);
  assert.ok(regions.length >= 15);
  // Regions are sorted by descending Trail count.
  for (let i = 1; i < regions.length; i++) {
    assert.ok(regions[i - 1].items.length >= regions[i].items.length);
  }
  assert.ok(!regions.some((r) => r.items.some((e) => e.mountain.id === spotlight!.mountain.id)));
});

test('all 238 mapped mountains have bundled Day/Night relief art and simplified OSM routes', () => {
  const packs = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/trailPreviews.json'), 'utf8'));
  const routes = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/reliefRoutes.json'), 'utf8'));
  const dids = Object.keys(packs);
  assert.equal(dids.length, 238);
  for (const did of dids) {
    assert.ok(routes[did], `missing route entry for ${did}`);
    assert.ok(routes[did].t.length >= 1, `missing simplified trail for ${did}`);
    assert.ok(existsSync(join(import.meta.dirname, `../assets/relief/day/${did}.webp`)), `missing day relief ${did}`);
    assert.ok(existsSync(join(import.meta.dirname, `../assets/relief/night/${did}.webp`)), `missing night relief ${did}`);
  }
  assert.ok(existsSync(join(import.meta.dirname, '../assets/photos/ulap.webp')));
});

describe('mountainPlaceLabel', () => {
  const batulao = sampleMountain({ id: 'batulao', name: 'Mount Batulao', municipality: 'Calaca' });

  test("uses the Destination Pack's place, not the town the map point falls in", () => {
    assert.equal(
      mountainPlaceLabel(batulao, sampleDest('batulao', 'Mt. Batulao', 'Nasugbu, Batangas')),
      'Nasugbu, Batangas',
    );
  });

  test('uses the directory for a mountain with no Destination Pack', () => {
    assert.equal(mountainPlaceLabel(batulao, null), 'Calaca, Batangas');
    assert.equal(mountainPlaceLabel({ ...batulao, municipality: null }, null), 'Batangas');
    assert.equal(mountainPlaceLabel({ ...batulao, municipality: null, province: null }, null), 'Calabarzon');
  });
});
