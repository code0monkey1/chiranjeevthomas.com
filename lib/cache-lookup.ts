/**
 * How a typed first question is looked up in the answer cache (lib/semantic-cache.ts). Server only.
 *
 *   embed the question ─┐ (in parallel)
 *   read its exact key ─┴─ found → exact hit
 *   else, within one time limit for the whole lookup:
 *     closest cached questions above SEMANTIC_MIN_SCORE
 *     → the first that names the same portfolio entities (lib/entities.ts)
 *     → the verifier: does that cached answer fully answer this question? (lib/verifier.ts)
 *     yes → semantic hit; anything else → miss, and the agent answers live
 *
 * Every outcome is logged as one line with the question's hash, never its text, and every miss carries a
 * trace step that says why the agent is running.
 */
import type { Step } from "./agent";
import { normalizeQuestion, type CachedAnswer } from "./answer-cache";
import { overLimit, takeVerify } from "./chat-limiter";
import { entityTags, sameEntities } from "./entities";
import { SEMANTIC_MIN_SCORE, SEMANTIC_TIMEOUT_MS, semanticEnabled, type AnswerCache } from "./semantic-cache";
import { verifyCachedAnswer, type Verdict } from "./verifier";

/** Why a lookup found nothing to serve. */
export type MissReason =
  | "empty" | "below-threshold" | "entity-mismatch" | "verifier-no" | "verifier-failed"
  | "budget" | "at-limit" | "semantic-off" | "no-key" | "no-embedding" | "timeout";

export type Lookup =
  | { kind: "exact"; entry: CachedAnswer; ms: number }
  | { kind: "semantic"; entry: CachedAnswer; ms: number; score: number; verdict: Verdict }
  /** `vector` is the question's embedding (null if embedding failed), reused to store the live answer. */
  | { kind: "miss"; ms: number; reason: MissReason; score?: number; vector: Promise<number[] | null>; step: Step };

/** The question's hash prefix for logs. Never the question itself. */
export const logKey = (cacheKey: string) => cacheKey.slice(2, 14);
const CANDIDATES = 3;

type Stage = { hit: { entry: CachedAnswer; score: number }; verdict: Verdict } | { reason: MissReason; score?: number; verdict?: Verdict };

export async function lookup(
  cache: AnswerCache,
  question: string,
  cacheKey: string,
  opts: { ip: string; groqKey?: string; fetchImpl?: typeof fetch },
): Promise<Lookup> {
  const t0 = performance.now();
  const elapsed = () => Math.round(performance.now() - t0);
  // Started first, so it overlaps the exact read. Needed for the semantic search and to store a live answer.
  const vector = cache.embed(normalizeQuestion(question)).then((v) => v, () => null);

  const exact = await cache.get(cacheKey);
  if (exact) {
    console.info(`[answer-cache] exact-hit key=${logKey(cacheKey)} ms=${elapsed()}`);
    return { kind: "exact", entry: exact, ms: elapsed() };
  }

  const stage = async (): Promise<Stage> => {
    if (!semanticEnabled()) return { reason: "semantic-off" };
    if (!opts.groqKey) return { reason: "no-key" };
    if (overLimit(opts.ip)) return { reason: "at-limit" };
    const v = await vector;
    if (!v) return { reason: "no-embedding" };
    const matches = await cache.similar(v, CANDIDATES);
    if (!matches.length) return { reason: "empty" };
    const best = matches[0].score;
    const close = matches.filter((m) => m.score >= SEMANTIC_MIN_SCORE());
    if (!close.length) return { reason: "below-threshold", score: best };
    const asked = entityTags(question);
    const candidate = close.find((m) => sameEntities(asked, m.entry.entities ?? []));
    if (!candidate) return { reason: "entity-mismatch", score: close[0].score };
    if (!takeVerify()) return { reason: "budget", score: candidate.score };
    const verdict = await verifyCachedAnswer(question, candidate.entry.result.answer, opts.groqKey, opts.fetchImpl);
    if (!verdict.ok) return { reason: verdict.outcome === "no" ? "verifier-no" : "verifier-failed", score: candidate.score, verdict };
    return { hit: { entry: candidate.entry, score: candidate.score }, verdict };
  };

  // One time limit for the whole lookup, counted from its start: a slow exact read leaves less time for the rest.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<Stage>((res) => { timer = setTimeout(() => res({ reason: "timeout" }), Math.max(0, SEMANTIC_TIMEOUT_MS() - elapsed())); });
  const r = await Promise.race([stage().catch((): Stage => ({ reason: "timeout" })), timedOut]).finally(() => clearTimeout(timer));
  const ms = elapsed();

  if ("hit" in r) {
    console.info(`[answer-cache] semantic-hit score=${r.hit.score.toFixed(3)} key=${logKey(cacheKey)} verify=${r.verdict.ms}ms ms=${ms}`);
    return { kind: "semantic", entry: r.hit.entry, ms, score: r.hit.score, verdict: r.verdict };
  }
  const score = r.score != null ? ` score=${r.score.toFixed(3)}` : "";
  const verify = r.verdict ? ` verify=${r.verdict.outcome}/${r.verdict.ms}ms` : "";
  console.info(`[answer-cache] ${r.reason}${score} key=${logKey(cacheKey)}${verify} ms=${ms}`);
  return { kind: "miss", ms, reason: r.reason, score: r.score, vector, step: missStep(r, ms) };
}

const MIN = () => SEMANTIC_MIN_SCORE().toFixed(2);

/** The trace step shown when the agent runs after a cache lookup: what the cache found and why it wasn't used. */
function missStep(r: Exclude<Stage, { hit: unknown }>, ms: number): Step {
  const s = r.score?.toFixed(2);
  const why: Record<MissReason, string> = {
    "empty": "no stored answer for this question or a similar one in this deploy",
    "below-threshold": `the closest stored question is ${s} similar (needs ${MIN()}), too different to reuse`,
    "entity-mismatch": `a stored question is ${s} similar but names a different project or company`,
    "verifier-no": `a stored question is ${s} similar, but ${r.verdict?.model ?? "the verifier"} found its answer doesn't fit this question`,
    "verifier-failed": `a stored question is ${s} similar, but checking its answer failed (${r.verdict?.outcome})`,
    "budget": `a stored question is ${s} similar, but today's budget for checking similar answers is used up`,
    "at-limit": "no stored answer for this exact question; similar ones aren't checked once the daily limit is reached",
    "semantic-off": "no stored answer for this exact question; matching similar questions is turned off",
    "no-key": "no stored answer for this exact question; similar ones can't be checked without a model key",
    "no-embedding": "no stored answer for this exact question; the question couldn't be embedded to find similar ones",
    "timeout": "no stored answer for this exact question, and the search for similar ones took too long",
  };
  return { kind: "think", label: `Cache miss · ${ms}ms`, detail: `${why[r.reason]}, so the agent runs` };
}
