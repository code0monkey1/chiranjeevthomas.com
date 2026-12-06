/**
 * Miso's runtime answer cache: a Pinecone index of answered first questions, looked up by id (same wording)
 * and by meaning (similar wording). Server only.
 *
 * - One record per cached answer: id `q/<sha256 of the normalised question>`, the question's embedding as the
 *   vector, and the answer in metadata. No record holds the visitor's question text: only its embedding and the
 *   closed-vocabulary entity slugs from lib/entities.ts.
 * - Questions are embedded with Pinecone's hosted llama-text-embed-v2 as "query" on both sides, so stored and
 *   new questions are compared like for like.
 * - Scoped to the deploy: each Netlify deploy gets its own namespace (lib/namespace.ts, baked in by
 *   next.config.ts), so a new deploy starts empty and a rollback brings back that deploy's own answers. Old
 *   namespaces are pruned after publish (plugins/prune-vectors).
 * - Every failure degrades to "no cache": a cache problem must never fail a chat request.
 */
import { EMBED_MODEL, STAMP_RECORD, pineconeClient } from "./vector-store";
import type { CachedAnswer } from "./answer-cache";

export const QCACHE_INDEX = process.env.PINECONE_QCACHE_INDEX || "miso-qcache";
/** llama-text-embed-v2's dimension. */
export const QCACHE_DIMENSION = 1024;
/**
 * Below this similarity a cached question is not even shown to the verifier. It only limits how often the
 * verifier runs; the verifier and the entity guard decide what is served. 0.75 is the lowest threshold that
 * served none of 1,349 "different" question pairs in calibration with the current verifier prompt (17 of 26
 * paraphrases served; without the verifier it would have served 4 wrong answers). See
 * scripts/calibrate-semantic-cache.ts and openspec/changes/archive/2026-12-07-semantic-answer-cache/evidence.
 */
export const SEMANTIC_MIN_SCORE = () => Number(process.env.MISO_SEMANTIC_MIN_SCORE || 0.75);
/** The whole lookup (exact read, embed, search, verify) must finish within this, or the question is answered live. */
export const SEMANTIC_TIMEOUT_MS = () => Number(process.env.MISO_SEMANTIC_TIMEOUT_MS || 3000);
/** `MISO_SEMANTIC_CACHE=off` turns off matching by meaning; same-wording hits keep working. */
export const semanticEnabled = () => process.env.MISO_SEMANTIC_CACHE !== "off";

/** Pinecone allows 40 KB of metadata per record; leave room for the small fields. */
const META_LIMIT = 38_000;

/** Pinecone metadata is flat: the agent result is stored as one JSON string, the entity slugs as one string. */
type Meta = {
  kind?: string; result?: string; model?: string; createdAt?: string; upgradeAfter?: string; entities?: string; source?: string;
};

export type Match = { id: string; score: number; entry: CachedAnswer };
export type PutResult = "ok" | "too-large" | "failed";

export interface AnswerCache {
  /** The question's embedding (pass the normalised question). */
  embed(text: string): Promise<number[]>;
  /** The entry stored under exactly this id, or null. */
  get(id: string): Promise<CachedAnswer | null>;
  /** The closest cached answers, best first. Never returns the namespace's stamp record. */
  similar(vector: number[], topK: number): Promise<Match[]>;
  /** Stores (or replaces) an entry with its question's embedding. */
  put(id: string, vector: number[], entry: CachedAnswer): Promise<PutResult>;
  /** Changes some fields of an existing entry, keeping its vector. */
  patch(id: string, fields: Partial<CachedAnswer>): Promise<boolean>;
}

export function toMeta(entry: CachedAnswer): Meta {
  return {
    kind: "answer",
    result: JSON.stringify(entry.result),
    model: entry.model,
    createdAt: entry.createdAt,
    ...(entry.upgradeAfter ? { upgradeAfter: entry.upgradeAfter } : {}),
    entities: (entry.entities ?? []).join(","),
    source: entry.source ?? "runtime",
  };
}

export function fromMeta(meta: Meta | undefined): CachedAnswer | null {
  if (!meta || meta.kind !== "answer" || !meta.result) return null;
  try {
    return {
      result: JSON.parse(meta.result),
      model: meta.model ?? "",
      createdAt: meta.createdAt ?? "",
      ...(meta.upgradeAfter ? { upgradeAfter: meta.upgradeAfter } : {}),
      entities: meta.entities ? meta.entities.split(",") : [],
      source: meta.source === "build" ? "build" : "runtime",
    };
  } catch {
    return null;
  }
}

const metaSize = (meta: Meta) => Buffer.byteLength(JSON.stringify(meta), "utf8");

/** Timeouts per call, so a slow Pinecone can only ever cost this much before the chat answers live. */
const TIMEOUTS = { embed: 1500, get: 1500, similar: 1500, put: 4000, patch: 4000 };
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new Error(`${what} timed out after ${ms}ms`)), ms); })]).finally(() => clearTimeout(t));
}

const warned = new Set<string>();
/** Logs the first failure of each kind per instance, so a down Pinecone doesn't flood the logs. */
const warnOnce = (what: string, err: unknown) => {
  if (warned.has(what)) return;
  warned.add(what);
  console.warn(`[answer-cache] ${what} failed, answering live: ${(err as Error).name}: ${(err as Error).message.slice(0, 160)}`);
};

/** Embeds questions for the cache: the hosted model, "query" input type on both sides. */
export async function embedQuestions(texts: string[]): Promise<number[][]> {
  const res = await pineconeClient().inference.embed({ model: EMBED_MODEL, inputs: texts, parameters: { inputType: "query", truncate: "END" } });
  return res.data.map((d) => ("values" in d ? (d.values as number[]) : []));
}

/** The Pinecone-backed cache for one namespace. */
export function pineconeCache(namespace: string): AnswerCache {
  const ns = pineconeClient().index<Meta>(QCACHE_INDEX).namespace(namespace);
  return {
    async embed(text) {
      const [v] = await withTimeout(embedQuestions([text]), TIMEOUTS.embed, "embed");
      if (!v?.length) throw new Error("embed returned no vector");
      return v;
    },
    async get(id) {
      const res = await withTimeout(ns.fetch({ ids: [id] }), TIMEOUTS.get, "read");
      return fromMeta(res.records?.[id]?.metadata as Meta | undefined);
    },
    async similar(vector, topK) {
      const res = await withTimeout(ns.query({ vector, topK, includeMetadata: true, filter: { kind: { $eq: "answer" } } }), TIMEOUTS.similar, "search");
      return (res.matches ?? []).flatMap((m) => {
        const entry = m.id === STAMP_RECORD ? null : fromMeta(m.metadata as Meta | undefined);
        return entry ? [{ id: m.id, score: m.score ?? 0, entry }] : [];
      });
    },
    async put(id, vector, entry) {
      const metadata = toMeta(entry);
      if (metaSize(metadata) > META_LIMIT) return "too-large";
      await withTimeout(ns.upsert({ records: [{ id, values: vector, metadata }] }), TIMEOUTS.put, "write");
      return "ok";
    },
    async patch(id, fields) {
      // Only the fields being changed: Pinecone merges them into the record and keeps the rest, vector included.
      const metadata: Meta = {};
      if (fields.result) metadata.result = JSON.stringify(fields.result);
      if (fields.model) metadata.model = fields.model;
      if (fields.createdAt) metadata.createdAt = fields.createdAt;
      if (fields.upgradeAfter) metadata.upgradeAfter = fields.upgradeAfter;
      if (metaSize(metadata) > META_LIMIT) return false;
      await withTimeout(ns.update({ id, metadata }), TIMEOUTS.patch, "update");
      return true;
    },
  };
}

/**
 * Wraps a cache so every call degrades instead of throwing: a failed read is a miss, a failed search finds
 * nothing, a failed write is skipped. Embedding failures still throw, so the caller knows it has no vector.
 */
export function safeCache(c: AnswerCache): AnswerCache {
  return {
    embed: (text) => withTimeout(c.embed(text), TIMEOUTS.embed + 100, "embed"),
    async get(id) { try { return await withTimeout(c.get(id), TIMEOUTS.get + 100, "read"); } catch (e) { warnOnce("read", e); return null; } },
    async similar(v, k) { try { return await withTimeout(c.similar(v, k), TIMEOUTS.similar + 100, "search"); } catch (e) { warnOnce("search", e); return []; } },
    async put(id, v, entry) { try { return await withTimeout(c.put(id, v, entry), TIMEOUTS.put + 100, "write"); } catch (e) { warnOnce("write", e); return "failed"; } },
    async patch(id, f) { try { return await withTimeout(c.patch(id, f), TIMEOUTS.patch + 100, "update"); } catch (e) { warnOnce("update", e); return false; } },
  };
}

let injected: AnswerCache | null | undefined;
/** Evals pass an in-memory cache; `null` turns the cache off; `undefined` goes back to the real one. */
export function setAnswerCache(c: AnswerCache | null | undefined) { injected = c; warned.clear(); }

/**
 * This deploy's cache, or null where there is none: no namespace baked into the build (local `next dev`,
 * the evals) or no Pinecone key.
 */
export function answerCache(): AnswerCache | null {
  if (injected !== undefined) return injected ? safeCache(injected) : null;
  const namespace = process.env.MISO_QCACHE_NAMESPACE;
  if (!namespace || !process.env.PINECONE_API_KEY) return null;
  try {
    return safeCache(pineconeCache(namespace));
  } catch (err) {
    warnOnce("opening the cache", err);
    return null;
  }
}
