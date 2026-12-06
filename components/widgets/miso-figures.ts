/**
 * Every number the Miso write-up's widgets show, in one place, copied from the change's measurement log
 * (openspec/changes/miso-chat-blog-post/measurements.md; semantic cache: openspec/changes/archive/2026-12-07-semantic-answer-cache/evidence). The post quotes the same values, so the
 * prose and the diagrams can't disagree. Update both together and bump `asOf`.
 */
export const FIGURES = {
  asOf: "December 2026",
  /** Before caching: production, 20 runs (4 suggestions × 5), medians. */
  before: { firstWords: "1.6–1.8 s", total: "about 2.0 s", groqCalls: 2, searches: 1 },
  /** Groq's published limits for gpt-oss-120b on this plan. */
  groq: { requestsPerDay: "1,000", tokensPerMinute: "8K", answersPerDay: "about 500" },
  /** After caching (filled from production measurements). */
  after: {
    bubble: "under 0.1 s",
    cacheHitLookup: "52–73 ms",
    /** Semantic cache (December 2026): a reworded question, found by meaning and verified. */
    semanticHitLookup: "about 0.4–0.7 s",
    cacheMissLookup: "about 0.1–0.5 s",
    liveAnswer: "about 2 s",
  },
  vectors: { chunks: 57, fullEmbedTokens: "about 9K", namespacesKept: 5, starterNamespaceCap: 100 },
} as const;
