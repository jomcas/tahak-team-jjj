// On-device refusal log for the Assistant: records whether a refusal came from the
// relevance gate ('gate') or from the model citing no passage ('no-source'), along with
// the retrieved hits and Destinations. Strictly local to the phone; never sent over a network.
// Pure TypeScript (no React Native runtime imports) so plain Node tests run it.

import type { Language } from '../../i18n/types.ts';
import { isNoAnswer } from './citations.ts';
import type { Chunk } from './corpus.ts';
import type { Hit, OffTopicReply } from './pipeline.ts';

export const REFUSAL_LOG_KEY = 'tahak.assistant.refusals.v1';
export const MAX_REFUSAL_ENTRIES = 50;

export type RefusalCause =
  | 'gate_below_threshold'
  | 'gate_empty_corpus'
  | 'no_source_model_none'
  | 'no_source_missing_citation'
  | 'no_source_empty_text';

export type RefusalHitSummary = {
  id: string;
  destinationId: string | null;
  score: number;
};

export type RefusalRecord = {
  timestampMs: number;
  ui: Language;
  /** High-level pipeline reason: 'gate' (model did not run) or 'no-source' (model ran, cited nothing). */
  reason: 'gate' | 'no-source';
  /** Finer diagnosis distinguishing empty corpus, low score, model NONE, or missing citations. */
  cause: RefusalCause;
  /** Active Hike Destination when Ask was opened from a Hike, else null. */
  activeDestinationId: string | null;
  /** Distinct Destination IDs present among the retrieved top hits. */
  hitDestinations: string[];
  bestScore: number;
  threshold: number;
  llmRan: boolean;
  ms: number;
  topHits: RefusalHitSummary[];
  promptPassageIds: string[];
  rawLength: number;
  /** Stored locally on this phone only; never included in any network request. */
  question: string;
};

export type RefusalStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
  removeItem(key: string): Promise<unknown>;
};

export function classifyRefusalCause(reply: Pick<OffTopicReply, 'reason' | 'hits' | 'raw'>): RefusalCause {
  if (reply.reason === 'gate') {
    return reply.hits.length === 0 ? 'gate_empty_corpus' : 'gate_below_threshold';
  }
  const raw = reply.raw ?? '';
  if (!raw.trim()) return 'no_source_empty_text';
  if (isNoAnswer(raw)) return 'no_source_model_none';
  return 'no_source_missing_citation';
}

function destinationOf(chunk: Chunk): string | null {
  return chunk.target.type === 'passage' ? chunk.target.destinationId : null;
}

function summarizeHits(hits: readonly Hit[]): RefusalHitSummary[] {
  return hits.slice(0, 5).map((hit) => ({
    id: hit.chunk.id,
    destinationId: destinationOf(hit.chunk),
    score: Math.round(hit.score * 1000) / 1000,
  }));
}

export function buildRefusalRecord(input: {
  question: string;
  ui: Language;
  reply: OffTopicReply;
  activeDestinationId?: string | null;
  ms: number;
  timestampMs?: number;
}): RefusalRecord {
  const { reply } = input;
  const topHits = summarizeHits(reply.hits);
  const hitDestinations: string[] = [];
  for (const hit of reply.hits) {
    const dest = destinationOf(hit.chunk);
    if (dest && !hitDestinations.includes(dest)) hitDestinations.push(dest);
  }
  return {
    timestampMs: input.timestampMs ?? Date.now(),
    ui: input.ui,
    reason: reply.reason,
    cause: classifyRefusalCause(reply),
    activeDestinationId: input.activeDestinationId ?? null,
    hitDestinations,
    bestScore: Math.round(reply.gate.best * 1000) / 1000,
    threshold: reply.gate.threshold,
    llmRan: !!reply.generation,
    ms: input.ms,
    topHits,
    promptPassageIds: (reply.passages ?? []).map((p) => p.id),
    rawLength: (reply.raw ?? '').length,
    question: input.question,
  };
}

export function parseRefusalLog(json: string | null): RefusalRecord[] {
  if (!json) return [];
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (entry): entry is RefusalRecord =>
        !!entry &&
        typeof entry === 'object' &&
        typeof (entry as RefusalRecord).timestampMs === 'number' &&
        ((entry as RefusalRecord).reason === 'gate' || (entry as RefusalRecord).reason === 'no-source') &&
        typeof (entry as RefusalRecord).cause === 'string',
    );
  } catch {
    return [];
  }
}

export type RefusalLogStore = {
  record(entry: RefusalRecord): Promise<void>;
  list(): Promise<RefusalRecord[]>;
  clear(): Promise<void>;
};

/** Serialized on-device ring buffer keeping the most recent MAX_REFUSAL_ENTRIES refusals. */
export function createRefusalLogStore(storage: RefusalStorage, maxEntries = MAX_REFUSAL_ENTRIES): RefusalLogStore {
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(op: () => Promise<T>): Promise<T> {
    const next = queue.then(op);
    queue = next.catch(() => undefined);
    return next;
  }

  return {
    record(entry) {
      return serial(async () => {
        const existing = parseRefusalLog(await storage.getItem(REFUSAL_LOG_KEY).catch(() => null));
        const next = [entry, ...existing].slice(0, maxEntries);
        await storage.setItem(REFUSAL_LOG_KEY, JSON.stringify(next));
      });
    },
    list() {
      return serial(async () => parseRefusalLog(await storage.getItem(REFUSAL_LOG_KEY).catch(() => null)));
    },
    clear() {
      return serial(async () => {
        await storage.removeItem(REFUSAL_LOG_KEY);
      });
    },
  };
}
