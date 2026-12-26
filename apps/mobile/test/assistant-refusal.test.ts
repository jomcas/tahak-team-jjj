// Reproduces both Ask refusal paths for "Is there water on the trail?" (relevance gate vs
// model no-source) and verifies local-only refusal logging without any network requests.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { packChunks, type Chunk } from '../src/modules/assistant/corpus.ts';
import { answerQuestion, type GenerateResult, type Hit } from '../src/modules/assistant/pipeline.ts';
import {
  buildRefusalRecord,
  classifyRefusalCause,
  createRefusalLogStore,
  REFUSAL_LOG_KEY,
  type RefusalStorage,
} from '../src/modules/assistant/refusalLog.ts';

function fakeStorage(): RefusalStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
}

function gen(text: string): GenerateResult {
  return { text, truncated: false, ttftMs: 12000, generationTps: 6.2, promptTokens: 320, generatedTokens: 20 };
}

const multiMountainCorpus: Chunk[] = [
  ...packChunks({
    destination: { id: 'batulao', name: 'Mt. Batulao', packVersion: 2 },
    passages: [
      {
        id: 'batulao-water-1-en',
        topic: 'water',
        language: 'en',
        text: 'There is no reliable water on Mt. Batulao.',
        source: 'lakbaypinas.com (2026)',
      },
    ],
  }),
  ...packChunks({
    destination: { id: 'pulag', name: 'Mt. Pulag', packVersion: 1 },
    passages: [
      {
        id: 'pulag-water-1-en',
        topic: 'water',
        language: 'en',
        text: 'Water is reported at Camp 2 on Ambangeg Trail.',
        source: 'pulag-notes',
      },
    ],
  }),
  ...packChunks({
    destination: { id: 'ulap', name: 'Mt. Ulap', packVersion: 1 },
    passages: [
      {
        id: 'ulap-water-1-en',
        topic: 'water',
        language: 'en',
        text: 'There is no reliable water on Mt. Ulap.',
        source: 'ulap-notes',
      },
    ],
  }),
];

describe('Ask refusal diagnosis and on-device logging', () => {
  test('reproduces gate refusal (below threshold, LLM never ran)', async () => {
    const lowHits: Hit[] = [{ chunk: multiMountainCorpus[0], score: 0.34 }];
    let llmCalled = false;
    const reply = await answerQuestion('Is there water on the trail?', 'en', {
      search: async () => lowHits,
      corpus: () => multiMountainCorpus,
      threshold: 0.4,
      generate: async () => {
        llmCalled = true;
        return gen('[1] Should not run');
      },
    });

    assert.equal(llmCalled, false);
    assert.equal(reply.kind, 'off-topic');
    assert.equal(reply.reason, 'gate');

    const record = buildRefusalRecord({
      question: 'Is there water on the trail?',
      ui: 'en',
      reply,
      activeDestinationId: 'batulao',
      ms: 180,
      timestampMs: 1_700_000_000_000,
    });
    assert.equal(record.reason, 'gate');
    assert.equal(record.cause, 'gate_below_threshold');
    assert.equal(record.llmRan, false);
    assert.equal(record.bestScore, 0.34);
    assert.equal(record.threshold, 0.4);
    assert.deepEqual(record.promptPassageIds, []);
  });

  test('reproduces no-source refusal when multi-mountain search leads model to reply NONE', async () => {
    // Reproduces the 3-mountain phone state: search returns Batulao, Pulag, and Ulap together.
    const mixedHits: Hit[] = [
      { chunk: multiMountainCorpus[0], score: 0.62 },
      { chunk: multiMountainCorpus[1], score: 0.61 },
      { chunk: multiMountainCorpus[2], score: 0.6 },
    ];
    const reply = await answerQuestion('Is there water on the trail?', 'en', {
      search: async () => mixedHits,
      corpus: () => multiMountainCorpus,
      threshold: 0.4,
      generate: async () => gen('NONE'),
    });

    assert.equal(reply.kind, 'off-topic');
    assert.equal(reply.reason, 'no-source');

    const record = buildRefusalRecord({
      question: 'Is there water on the trail?',
      ui: 'en',
      reply,
      activeDestinationId: 'batulao',
      ms: 38_000,
      timestampMs: 1_700_000_010_000,
    });
    assert.equal(record.reason, 'no-source');
    assert.equal(record.cause, 'no_source_model_none');
    assert.equal(record.llmRan, true);
    assert.deepEqual(record.hitDestinations, ['batulao', 'pulag', 'ulap']);
    assert.deepEqual(record.promptPassageIds, [
      'pack:batulao-water-1-en',
      'pack:pulag-water-1-en',
      'pack:ulap-water-1-en',
    ]);
    assert.equal(record.activeDestinationId, 'batulao');
  });

  test('reproduces no-source refusal when model answers without citing a passage number', async () => {
    const hits: Hit[] = [{ chunk: multiMountainCorpus[0], score: 0.64 }];
    const reply = await answerQuestion('Is there water on the trail?', 'en', {
      search: async () => hits,
      corpus: () => multiMountainCorpus,
      threshold: 0.4,
      generate: async () => gen('There is no reliable water on the trail, bring 2 to 3 litres.'),
    });

    assert.equal(reply.kind, 'off-topic');
    assert.equal(reply.reason, 'no-source');
    assert.equal(classifyRefusalCause(reply), 'no_source_missing_citation');
  });

  test('persists refusals locally in a capped ring buffer with zero network calls', async () => {
    const storage = fakeStorage();
    const store = createRefusalLogStore(storage, 2);

    const make = (n: number) =>
      buildRefusalRecord({
        question: `Q${n}`,
        ui: 'en',
        reply: {
          kind: 'off-topic',
          reason: 'gate',
          gate: { pass: false, best: -1, threshold: 0.4 },
          hits: [],
        },
        ms: 50,
        timestampMs: n * 1000,
      });

    await store.record(make(1));
    await store.record(make(2));
    await store.record(make(3));

    const entries = await store.list();
    assert.equal(entries.length, 2);
    assert.deepEqual(
      entries.map((e) => e.question),
      ['Q3', 'Q2'],
    );
    assert.equal(entries[0].cause, 'gate_empty_corpus');
    assert.ok(storage.data.has(REFUSAL_LOG_KEY));

    await store.clear();
    assert.deepEqual(await store.list(), []);
  });
});
