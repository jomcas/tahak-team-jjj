// Cross-checks both sets of Mt. Batulao water passages (content/destinations/mt-batulao
// and content/batulao/passages.json) against content/batulao/waypoints.geojson.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

const repoRoot = join(import.meta.dirname, '..', '..', '..');

describe('Mt. Batulao water passages agree with waypoints.geojson', () => {
  const waypoints = JSON.parse(
    readFileSync(join(repoRoot, 'content', 'batulao', 'waypoints.geojson'), 'utf8'),
  ) as {
    features: { properties: { trail: string; type: string; name: string; note?: string } }[];
  };

  const oldWater = waypoints.features.filter(
    (f) => f.properties.trail === 'batulao-old-trail' && f.properties.type === 'water',
  );
  const newWater = waypoints.features.filter(
    (f) => f.properties.trail === 'batulao-new-trail' && f.properties.type === 'water',
  );

  test('waypoints.geojson has two seasonal springs on Old Trail and none on New Trail', () => {
    assert.equal(oldWater.length, 2);
    assert.equal(newWater.length, 0);
    for (const spring of oldWater) {
      assert.match(spring.properties.note ?? '', /seasonal/i);
      assert.match(spring.properties.note ?? '', /treat|filter/i);
    }
  });

  test('content/destinations/mt-batulao/passages/08-water.md matches waypoints in both languages', () => {
    const md = readFileSync(
      join(repoRoot, 'content', 'destinations', 'mt-batulao', 'passages', '08-water.md'),
      'utf8',
    );
    const [, enSection, filSection] = md.split(/## (?:English|Filipino)\s*/);
    assert.ok(enSection && filSection);

    // Must NOT contradict waypoints.geojson
    assert.doesNotMatch(enSection, /shows no water Waypoint/i);
    assert.doesNotMatch(enSection, /no natural water source on either/i);
    assert.doesNotMatch(filSection, /walang water Waypoint sa OpenStreetMap/i);
    assert.doesNotMatch(filSection, /walang natural na mapagkukunan ng tubig sa alinmang/i);

    // Must mention the two springs near Camp 1 on Old Trail, seasonal/treat caution, and New Trail has none
    assert.match(enSection, /two springs.*Old Trail.*Camp 1/i);
    assert.match(enSection, /seasonal/i);
    assert.match(enSection, /filter and treat/i);
    assert.match(enSection, /New Trail has no water Waypoint/i);
    assert.match(enSection, /no reliable/i);

    assert.match(filSection, /dalawang bukal.*Old Trail.*Camp 1/i);
    assert.match(filSection, /pana-panahon/i);
    assert.match(filSection, /salain at linisin/i);
    assert.match(filSection, /Walang water Waypoint sa New Trail/i);
    assert.match(filSection, /Walang maaasahang/i);
  });

  test('content/destinations/mt-batulao/passages/12-heat-and-sun.md does not deny the Old Trail springs', () => {
    const md = readFileSync(
      join(repoRoot, 'content', 'destinations', 'mt-batulao', 'passages', '12-heat-and-sun.md'),
      'utf8',
    );
    assert.doesNotMatch(md, /no natural water on either Trail/i);
    assert.doesNotMatch(md, /Walang natural na tubig sa alinmang Trail/i);
    assert.match(md, /no reliable drinking water/i);
    assert.match(md, /Walang maaasahang inuming tubig/i);
  });

  test('content/batulao/passages.json water passages also agree with waypoints in both languages', () => {
    const passages = JSON.parse(
      readFileSync(join(repoRoot, 'content', 'batulao', 'passages.json'), 'utf8'),
    ) as { id: string; topic: string; lang: string; text: string }[];
    const water2En = passages.find((p) => p.id === 'water-2-en');
    const water2Fil = passages.find((p) => p.id === 'water-2-fil');
    assert.ok(water2En && water2Fil);
    assert.match(water2En.text, /two springs beside Camp 1 on the Old Trail/i);
    assert.match(water2En.text, /seasonal/i);
    assert.match(water2En.text, /filter and disinfect/i);
    assert.match(water2En.text, /No natural water source is reported on the New Trail/i);

    assert.match(water2Fil.text, /dalawang bukal.*Camp 1 sa Old Trail/i);
    assert.match(water2Fil.text, /pana-panahon/i);
    assert.match(water2Fil.text, /salain at linisin/i);
    assert.match(water2Fil.text, /Walang naiulat na natural na mapagkukunan ng tubig sa New Trail/i);
  });
});
