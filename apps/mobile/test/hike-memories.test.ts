import { reelClips } from '../src/modules/hike/memories/reel.ts';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  createHikeHistoryStore,
  HISTORY_KEY,
  type HistoryStorage,
} from '../src/modules/hike/memories/historyStore.ts';
import {
  addSavedHike,
  captionLength,
  cleanCaption,
  coverMemory,
  firstCaption,
  MAX_CAPTION_CHARS,
  nearestPlaceName,
  patchMemory,
  photoHoldMs,
  fractionForDistance,
  hikeKey,
  memoryId,
  memoryStops,
  nextStop,
  parseHistory,
  type Memory,
  type SavedHike,
} from '../src/modules/hike/memories/memory.ts';
import { startRecording, type TrackPoint } from '../src/modules/hike/trail/recording.ts';

function point(distanceM: number): TrackPoint {
  return { latitude: 14, longitude: 121, elevationM: null, movingS: distanceM, distanceM, steps: 0 };
}

function memory(id: string, distanceM: number, overrides: Partial<Memory> = {}): Memory {
  return {
    id,
    kind: 'photo',
    uri: `file:///m/${id}.jpg`,
    thumbnailUri: `file:///m/${id}.jpg`,
    latitude: 14,
    longitude: 121,
    capturedAtMs: 1000 + distanceM,
    distanceM,
    ...overrides,
  };
}

function saved(id: string, endedAtMs: number, memories: Memory[] = []): SavedHike {
  return {
    id,
    destinationId: 'batulao',
    destinationName: 'Mt. Batulao',
    trailId: 'old-trail',
    trailName: 'Old Trail',
    endedAtMs,
    recording: startRecording(endedAtMs - 1000),
    memories,
  };
}

// Track points 0, 100, 300, 600 m: four points, so each index step is a third of the replay.
const TRACK = [point(0), point(100), point(300), point(600)];

describe('fractionForDistance', () => {
  test('matches sampleTrackAtFraction (index-based) at track points', () => {
    assert.equal(fractionForDistance(TRACK, 0), 0);
    assert.equal(fractionForDistance(TRACK, 100), 1 / 3);
    assert.equal(fractionForDistance(TRACK, 300), 2 / 3);
    assert.equal(fractionForDistance(TRACK, 600), 1);
  });

  test('interpolates between track points', () => {
    assert.equal(fractionForDistance(TRACK, 200), 1 / 3 + 0.5 / 3);
  });

  test('clamps before the start and after the end, and handles short tracks', () => {
    assert.equal(fractionForDistance(TRACK, -5), 0);
    assert.equal(fractionForDistance(TRACK, 900), 1);
    assert.equal(fractionForDistance([point(0)], 50), 0);
    assert.equal(fractionForDistance([], 50), 0);
  });
});

describe('replay stops', () => {
  const stops = memoryStops(TRACK, [memory('c', 600), memory('a', 0), memory('b', 200)]);

  test('orders Memories by where the marker reaches them', () => {
    assert.deepEqual(
      stops.map((stop) => stop.memory.id),
      ['a', 'b', 'c'],
    );
  });

  test('a Memory at the very start shows on the first tick', () => {
    assert.equal(nextStop(stops, 0, 0.01, new Set())?.memory.id, 'a');
  });

  test('a stop passed in one tick is caught, and shown ones are skipped', () => {
    const shown = new Set(['a']);
    assert.equal(nextStop(stops, 0.3, 0.6, shown)?.memory.id, 'b');
    shown.add('b');
    assert.equal(nextStop(stops, 0.5, 0.9, shown), null);
    assert.equal(nextStop(stops, 0.9, 1, shown)?.memory.id, 'c');
  });

  test('several Memories at one spot each show once', () => {
    const same = memoryStops(TRACK, [memory('x', 300), memory('y', 300)]);
    const shown = new Set<string>();
    const first = nextStop(same, 0.6, 0.7, shown);
    assert.equal(first?.memory.id, 'x');
    shown.add('x');
    const second = nextStop(same, first!.fraction, first!.fraction + 0.01, shown);
    assert.equal(second?.memory.id, 'y');
  });
});

describe('ids', () => {
  test('hike keys come from the start time', () => {
    assert.equal(hikeKey(1700000000000), 'hike-1700000000000');
  });

  test('memory ids stay unique within a Hike', () => {
    const existing = [memory('m-5', 0)];
    assert.equal(memoryId(5, existing), 'm-5-1');
    assert.equal(memoryId(6, existing), 'm-6');
  });
});

describe('history', () => {
  test('adds newest first and replaces the same Hike', () => {
    const first = addSavedHike([], saved('h1', 100)).history;
    const second = addSavedHike(first, saved('h2', 200)).history;
    assert.deepEqual(second.map((hike) => hike.id), ['h2', 'h1']);
    const replaced = addSavedHike(second, { ...saved('h1', 100), trailName: 'Renamed' }).history;
    assert.equal(replaced.length, 2);
    assert.equal(replaced.find((hike) => hike.id === 'h1')?.trailName, 'Renamed');
  });

  test('drops the oldest beyond the limit and reports them (for media cleanup)', () => {
    let history: SavedHike[] = [];
    let dropped: SavedHike[] = [];
    for (let i = 1; i <= 4; i++) ({ history, dropped } = addSavedHike(history, saved(`h${i}`, i * 100), 3));
    assert.deepEqual(history.map((hike) => hike.id), ['h4', 'h3', 'h2']);
    assert.deepEqual(dropped.map((hike) => hike.id), ['h1']);
  });

  test('round-trips through JSON and skips malformed entries', () => {
    const good = saved('h1', 100, [memory('a', 0)]);
    const json = JSON.stringify([good, { id: 3 }, { ...saved('h2', 200), memories: [memory('b', 5), { nope: true }] }]);
    const parsed = parseHistory(json);
    assert.deepEqual(parsed.map((hike) => hike.id), ['h2', 'h1']);
    assert.deepEqual(parsed[0].memories.map((m) => m.id), ['b']);
    assert.deepEqual(parsed[1], good);
  });

  test('reads nothing from missing or broken storage', () => {
    assert.deepEqual(parseHistory(null), []);
    assert.deepEqual(parseHistory('not json'), []);
    assert.deepEqual(parseHistory('{"a":1}'), []);
  });

  test('the cover is the first photo, else the first video', () => {
    const video = memory('v', 0, { kind: 'video' });
    assert.equal(coverMemory([video, memory('p', 10)])?.id, 'p');
    assert.equal(coverMemory([video])?.id, 'v');
    assert.equal(coverMemory([]), null);
  });
});

describe('captions', () => {
  test('cleans to one trimmed line and drops empty captions', () => {
    assert.equal(cleanCaption('  Kaya pa!  '), 'Kaya pa!');
    assert.equal(cleanCaption('Sulit\n  ang   akyat'), 'Sulit ang akyat');
    assert.equal(cleanCaption('   '), undefined);
    assert.equal(cleanCaption(undefined), undefined);
  });

  test('counts and cuts by code point, so emoji are not split', () => {
    assert.equal(captionLength('⛰️ hi'), 5);
    const long = '😀'.repeat(MAX_CAPTION_CHARS + 5);
    const cut = cleanCaption(long)!;
    assert.equal(captionLength(cut), MAX_CAPTION_CHARS);
    assert.equal(cut, '😀'.repeat(MAX_CAPTION_CHARS));
  });

  test('a captioned photo holds longer in the replay, up to a cap', () => {
    assert.equal(photoHoldMs(undefined), 3000);
    assert.equal(photoHoldMs('Kaya pa!'), 3000 + 50 * 8);
    assert.equal(photoHoldMs('x'.repeat(80)), 6000);
  });

  test('names the nearest Waypoint within range, else nothing', () => {
    const places = [
      { name: 'Camp 1', latitude: 14.0, longitude: 121.0 },
      { name: 'Summit', latitude: 14.0009, longitude: 121.0 },
    ];
    assert.equal(nearestPlaceName(places, { latitude: 14.0001, longitude: 121.0 }), 'Camp 1');
    assert.equal(nearestPlaceName(places, { latitude: 14.0008, longitude: 121.0 }), 'Summit');
    assert.equal(nearestPlaceName(places, { latitude: 14.01, longitude: 121.0 }), undefined);
  });

  test('editing a caption changes only that Memory, and clearing removes it', () => {
    const list = [memory('a', 0), memory('b', 10, { caption: 'Old', captionAt: 'top' })];
    const edited = patchMemory(list, 'a', { caption: 'Kaya pa!', captionAt: 'top' });
    assert.equal(edited[0].caption, 'Kaya pa!');
    assert.equal(edited[0].captionAt, 'top');
    assert.equal(edited[1], list[1]);
    const cleared = patchMemory(edited, 'b', { caption: undefined });
    assert.equal('caption' in cleared[1], false);
    assert.equal('captionAt' in cleared[1], false);
  });

  test('the first caption in walking order heads the Past hikes card', () => {
    const list = [memory('far', 500, { caption: 'Summit!' }), memory('near', 100, { caption: 'Start' }), memory('none', 50)];
    assert.equal(firstCaption(list), 'Start');
    assert.equal(firstCaption([memory('x', 0)]), undefined);
  });

  test('saved captions and stamp details survive storage; bad ones are dropped', () => {
    const good = memory('a', 0, {
      caption: 'Kaya pa!',
      captionAt: 'top',
      placeName: 'Camp 1',
      elevationM: 1843,
      trailName: 'Eco-Trail',
    });
    const bad = { ...memory('b', 5), caption: 42, captionAt: 'middle', elevationM: 'high', placeName: '' };
    const parsed = parseHistory(JSON.stringify([saved('h1', 100, [good, bad as unknown as Memory])]));
    assert.deepEqual(parsed[0].memories[0], good);
    const cleaned = parsed[0].memories[1];
    assert.equal('caption' in cleaned, false);
    assert.equal('captionAt' in cleaned, false);
    assert.equal('elevationM' in cleaned, false);
    assert.equal('placeName' in cleaned, false);
  });
});

describe('safe Hike history persistence (50-Hike limit & write verification)', () => {
  function memoryStorage(options: { failWrite?: boolean; events?: string[] } = {}) {
    const map = new Map<string, string>();
    const storage: HistoryStorage = {
      async getItem(key) {
        return map.get(key) ?? null;
      },
      async setItem(key, value) {
        options.events?.push('persist');
        if (options.failWrite) throw new Error('Disk full');
        map.set(key, value);
      },
    };
    return { storage, map };
  }

  test('saving Hike 51 deletes nothing without an explicit yes and keeps all 51 Hikes', async () => {
    const { storage, map } = memoryStorage();
    const deleted: string[] = [];
    const existing = Array.from({ length: 50 }, (_, i) => saved(`h${i + 1}`, (i + 1) * 1000, [memory(`m${i + 1}`, 10)]));
    map.set(HISTORY_KEY, JSON.stringify(existing));

    const store = createHikeHistoryStore({
      storage,
      deleteMedia: (id) => {
        deleted.push(id);
      },
    });

    // Declined confirmation -> nothing deleted, all 51 Hikes kept.
    let promptedWith: string[] = [];
    const res = await store.saveHike(saved('h51', 51_000), {
      confirmDropOldest: async (toDrop) => {
        promptedWith = toDrop.map((h) => h.id);
        return false;
      },
    });
    assert.deepEqual(promptedWith, ['h1']);
    assert.deepEqual(deleted, []);
    assert.deepEqual(res.dropped, []);
    assert.equal(res.hikes.length, 51);
    assert.equal(parseHistory(map.get(HISTORY_KEY) ?? null).length, 51);
  });

  test('saving Hike 51 without a confirmation callback also deletes nothing', async () => {
    const { storage, map } = memoryStorage();
    const deleted: string[] = [];
    const existing = Array.from({ length: 50 }, (_, i) => saved(`h${i + 1}`, (i + 1) * 1000));
    map.set(HISTORY_KEY, JSON.stringify(existing));

    const store = createHikeHistoryStore({
      storage,
      deleteMedia: (id) => {
        deleted.push(id);
      },
    });

    const res = await store.saveHike(saved('h51', 51_000));
    assert.deepEqual(deleted, []);
    assert.equal(res.hikes.length, 51);
  });

  test('saving Hike 51 with yes waits for the storage write BEFORE deleting oldest media', async () => {
    const events: string[] = [];
    const { storage, map } = memoryStorage({ events });
    const existing = Array.from({ length: 50 }, (_, i) => saved(`h${i + 1}`, (i + 1) * 1000));
    map.set(HISTORY_KEY, JSON.stringify(existing));

    const store = createHikeHistoryStore({
      storage,
      deleteMedia: (id) => {
        events.push(`delete:${id}`);
      },
    });

    const res = await store.saveHike(saved('h51', 51_000), {
      confirmDropOldest: async () => true,
    });
    assert.deepEqual(events, ['persist', 'delete:h1']);
    assert.equal(res.hikes.length, 50);
    assert.deepEqual(res.dropped.map((h) => h.id), ['h1']);
  });

  test('a failed storage write surfaces the error and deletes zero media', async () => {
    const events: string[] = [];
    const { storage, map } = memoryStorage({ failWrite: true, events });
    const existing = Array.from({ length: 50 }, (_, i) => saved(`h${i + 1}`, (i + 1) * 1000));
    map.set(HISTORY_KEY, JSON.stringify(existing));

    const store = createHikeHistoryStore({
      storage,
      deleteMedia: (id) => {
        events.push(`delete:${id}`);
      },
    });

    await assert.rejects(
      store.saveHike(saved('h51', 51_000), { confirmDropOldest: async () => true }),
      /Disk full/,
    );
    assert.deepEqual(events, ['persist']);
    assert.equal(store.getSnapshot().hikes.length, 50);
  });
});

test('reels use walking order and original files, excluding coordinates and automatic stamps', () => {
  const late = memory('late', 90, { caption: 'Sunset', captionAt: 'top', placeName: 'Private camp' });
  const early = memory('early', 5, { kind: 'video', uri: 'file:///m/early.mp4' });
  const original = [late, early];
  assert.deepEqual(reelClips(original), [
    { uri: early.uri, photoMs: 0, caption: '', top: false },
    { uri: late.uri, photoMs: photoHoldMs('Sunset'), caption: 'Sunset', top: true },
  ]);
  assert.equal(original[0], late);
  assert.deepEqual(reelClips([]), []);
});

test('reels normalize blank captions, clamp long captions, break distance ties by time, and skip empty URIs', () => {
  const blank = memory('blank', 10, { caption: '   \n ', captionAt: 'top', capturedAtMs: 2000 });
  const earlierAtSameSpot = memory('first', 10, {
    caption: `  ${'a'.repeat(MAX_CAPTION_CHARS + 10)}  `,
    captionAt: 'top',
    capturedAtMs: 1500,
  });
  const missingUri = memory('missing', 5, { uri: '   ' });
  const clips = reelClips([blank, missingUri, earlierAtSameSpot]);
  assert.equal(clips.length, 2);
  assert.equal(clips[0].uri, earlierAtSameSpot.uri);
  assert.equal(clips[0].caption.length, MAX_CAPTION_CHARS);
  assert.equal(clips[0].photoMs, photoHoldMs(clips[0].caption));
  assert.equal(clips[0].top, true);
  assert.deepEqual(clips[1], {
    uri: blank.uri,
    photoMs: photoHoldMs(undefined),
    caption: '',
    top: false,
  });
});
