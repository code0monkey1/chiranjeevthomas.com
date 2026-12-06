/**
 * Answer-cache helpers shared by the chat UI and the server: how questions are keyed, and how a cached
 * answer's trace is shown. Nothing here touches storage or Pinecone, so the browser can import it; the
 * cache itself is server-only (lib/semantic-cache.ts).
 */
import type { AgentResult, Step } from "./agent";

/**
 * What both caches store: the agent's result, which model wrote it, and when. `upgradeAfter` (ISO time) is
 * set on fallback-model entries: no background upgrade to the main model is attempted before it.
 * `entities` are the portfolio entities the question named (lib/entities.ts slugs, never question text), and
 * `source` says whether the answer was precomputed at build time or written by a visitor's question.
 */
export type CachedAnswer = {
  result: AgentResult; model: string; createdAt: string; upgradeAfter?: string;
  entities?: string[]; source?: "build" | "runtime";
};

/**
 * The exact-match key's normalisation: two questions have the same key when they differ only in letter case,
 * spacing, curly vs straight quotes or trailing punctuation. Questions that only mean the same thing are
 * matched separately, by meaning, and served only after a verifier confirms the answer fits
 * (lib/semantic-cache.ts, lib/verifier.ts).
 */
export function normalizeQuestion(q: string): string {
  return q
    .normalize("NFKC")
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[?!.\s]+$/, "");
}

/** How a cached answer was found, for its trace. */
export type HitInfo = { lookupMs?: number; score?: number; verifier?: string };

/**
 * The trace shown for a cached answer. It never passes the old run off as new work: a cache-hit step
 * comes first (which cache, how it matched, how long the lookup took), then the original run's steps,
 * demoted to indented sub-steps and labelled as that run.
 *
 * - "build": a suggestion bubble answered in the browser from this build's precomputed answers.
 * - "exact": the same question (after normalisation) was answered before.
 * - "semantic": a similar question was answered before, and the verifier confirmed that answer fits.
 */
export function cachedTrace(cached: CachedAnswer, how: "build" | "exact" | "semantic", info: HitInfo = {}): Step[] {
  const when = cached.createdAt.slice(0, 10);
  const by = `${cached.source === "build" ? `precomputed ${when} for this deploy` : `answered ${when}`} by ${cached.model}`;
  const ms = info.lookupMs != null ? ` · ${info.lookupMs}ms` : "";
  const hit: Step =
    how === "build"
      ? { kind: "done", label: "Cache hit · build-time", detail: `answered ${when} by ${cached.model}, no LLM or search calls now` }
      : how === "exact"
        ? { kind: "done", label: `Cache hit · exact${ms}`, detail: `this question was ${by}, no LLM or search calls now` }
        : {
            kind: "done",
            label: `Cache hit · semantic · ${(info.score ?? 0).toFixed(2)} similar · verified${ms}`,
            detail: `a similar question was ${by}; ${info.verifier ?? "the verifier"} checked that this answer fits your question. No search or agent run now`,
          };
  // A semantic hit replays another visitor's run: the search queries the model wrote for their question could
  // carry their details, so they are hidden. Everything else in the step stays.
  // The label embeds the query as written (quotes included), so it is rebuilt from its structure, never edited:
  // only a trailing `, project: <slug>` (added by the agent after the query) survives.
  const hideQuery = (label: string) => {
    if (how !== "semantic" || !label.startsWith("search_portfolio(")) return label;
    const project = /, project: ([a-z0-9-]+)\)$/.exec(label)?.[1];
    return `search_portfolio("…"${project ? `, project: ${project}` : ""})`;
  };
  return [
    hit,
    { kind: "think", label: "Original run", detail: how === "semantic" ? "the steps below are from that run; its search queries are hidden, as they were written for another visitor's question" : "the steps below are from that run" },
    ...cached.result.trace.map((s): Step => ({ ...s, label: hideQuery(s.label), kind: "step" })),
  ];
}
