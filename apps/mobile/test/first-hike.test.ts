import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildBundledDirectory } from '../src/modules/destination-pack/bundledDirectory.ts';
import {
  buildMountainEntries,
  filterMountainEntries,
  DEFAULT_EXPLORE_FILTERS,
  ledgerSections,
} from '../src/modules/explore/mountainQuery.ts';
import { availableTrails, parsePlan, planTrail } from '../src/modules/first-launch/plan.ts';

const read = (path: string) => JSON.parse(readFileSync(join(import.meta.dirname, path), 'utf8'));
const mountains = buildBundledDirectory(
  read('../../../content/mountains/catalog.json'),
  read('../assets/trailPreviews.json'),
);
const entries = buildMountainEntries(mountains, [], []);
const search = (query: string) => filterMountainEntries(entries, query, DEFAULT_EXPLORE_FILTERS, true);
test('first launch can browse and search the complete bundled directory without a download', () => {
  const rows = ledgerSections(search(''), true).sections.flatMap((section) => section.items);
  assert.equal(new Set(rows.map((e) => e.mountain.id)).size, mountains.length);
  const listed = entries.find((e) => e.mountain.level === 'listed')!;
  assert.ok(search(listed.mountain.name).includes(listed));
  assert.equal(availableTrails(listed).length, 0);
  assert.ok(search('Talamitam Batangas').some((e) => e.mountain.name === 'Mount Talamitam'));
  assert.ok(search('Mount Batong Amat').length);
});
test('a saved plan resolves the chosen Trail and rejects unavailable routes', () => {
  const entry = search('Talamitam').find((e) => e.mountain.name === 'Mount Talamitam')!;
  const trail = availableTrails(entry)[1];
  const plan = { mountainId: entry.mountain.id, trailId: trail.id, group: true, date: '2026-12-29' };
  assert.equal(planTrail(entry, parsePlan(JSON.stringify(plan))), trail);
  assert.equal(planTrail(entry, { ...plan, trailId: 'gone' }), undefined);
  for (const status of ['closed', 'unclear'] as const) {
    assert.equal(planTrail({ ...entry, mountain: { ...entry.mountain, status } }, plan), undefined);
  }
  assert.equal(parsePlan('{'), null);
  assert.equal(parsePlan(JSON.stringify({ ...plan, group: 'false' })), null);
});
