/**
 * The answer cache's rules: what may be cached, and the cache key. Shared by the runtime cache
 * (lib/semantic-cache.ts), the build-time precompute and the evals, so they can never disagree.
 */
import { createHash } from "node:crypto";
import { notCovered, type AgentResult } from "./agent";
import { normalizeQuestion } from "./answer-cache";

/**
 * Only trustworthy answers are cached: written by the live agent (main or fallback model), grounded, with
 * at least one source, not a "the portfolio doesn't cover that" reply, and found with a working meaning
 * search. That last rule keeps keyword-only answers (Pinecone down, or a rolled-back deploy whose
 * namespace was pruned) from being frozen in a cache for the deploy's lifetime.
 *
 * Returns why an answer may not be cached, or null when it may. The reason is logged on skipped writes,
 * so it never contains question-derived text.
 */
export function cacheSkipReason(r: AgentResult): string | null {
  if (r.mode !== "live") return "demo";
  // Checked before grounded: the agent marks a "not covered" answer ungrounded, and that is the more useful reason.
  if (notCovered(r.answer)) return "not-covered";
  if (!r.grounded) return "ungrounded";
  if (r.sources.length === 0) return "no-sources";
  if (!r.search.meaningOk || r.search.meaningHits <= 0) return "meaning-search-degraded";
  // Never freeze an answer that still shows raw citation markers (e.g. a format the parser didn't recognise).
  if (/\[[^\]\s]{2,}\]/.test(r.answer)) return "raw-citations";
  return null;
}
export const isCacheable = (r: AgentResult): boolean => cacheSkipReason(r) === null;

/**
 * The deterministic half of keeping visitors' details out of the shared cache: a question carrying an email
 * address, a phone number or a link is never cached. These are near-certain signs of a visitor writing about
 * themselves, and they almost never appear in a question about the portfolio. Only the question is checked: an
 * answer may rightly hold Chiranjeev's own email or links to his projects ("How can I contact him?").
 *
 * Deliberately narrow. Patterns like "I'm…" or "hiring" would also catch common neutral questions ("I'm curious
 * what stack…") and cost cache hits, so everything else is judged by meaning (isPersonal, lib/verifier.ts).
 * Returns the reason, or null. Logged on skipped writes, so it never contains question text.
 */
export function personalSkipReason(question: string): "contact-info" | null {
  if (/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.test(question)) return "contact-info";
  if (/https?:\/\/\S|\bwww\.\S/i.test(question)) return "contact-info";
  // A phone number: a run of digits, spaces and separators holding at least 10 digits (so years and dates pass).
  const phone = (question.match(/[+(]?\d[\d\s().-]{8,}\d/g) ?? []).some((m) => m.replace(/\D/g, "").length >= 10);
  return phone ? "contact-info" : null;
}

/** A hash of the normalised question. The visitor's text itself is never stored. */
export const questionKey = (question: string) => `q/${createHash("sha256").update(normalizeQuestion(question)).digest("hex")}`;
