# Proposal

## Why

Miso's runtime answer cache only matches the same wording. The key is `sha256(normalizeQuestion(q))` in a deploy-scoped Netlify Blobs store, so "how is caching done in miso" misses even though "How does Miso cache answers?" is already cached. Every paraphrase pays a full agent run: about 2 s and two LLM calls on a free tier with 8K tokens a minute.

`cache-miso-answers` made semantic matching an explicit non-goal. The published case study (`content/projects/miso-chat.md`) says why: "resume" the document and "resume" a paused agent run look alike to an embedding, and a confident wrong answer is the worst outcome for a portfolio. The same page names the next step: "a semantic cache with a verifier". This change ships that.

## What Changes

- **One store for the runtime cache: a Pinecone index (`miso-qcache`), replacing Netlify Blobs.**
  - Each cached answer is one record: the existing `q/<hash>` id, the question's embedding (llama-text-embed-v2, "query" on both sides) and the answer in metadata.
  - No record holds question text, only its embedding and closed-vocabulary entity slugs.
  - The `@netlify/blobs` dependency is removed.
- **Exact hits work as before.** A record fetched by id is served at once, and fallback-model entries are still upgraded in the background.
- **Semantic hits are new.** On an exact miss, the closest cached questions above a calibrated similarity threshold are considered. They must pass an entity guard: the same named projects or companies. A verifier then checks the best one: one short call to a small Groq model (`qwen/qwen3.8-27b`, own rate limits) that answers "does this cached answer fully answer this question?".
  - Only a "yes" is served. Every failure is a "no", and the agent answers live.
  - A semantic hit is never written, promoted or upgraded.
- **Abuse and quota.** Verifier calls have their own daily budget (`CHAT_VERIFY_DAILY_LIMIT`). A visitor at the daily limit gets exact hits only. The whole semantic stage has one time limit.
- **Deploy scoping moves from Blobs deploy stores to per-deploy namespaces** (`qcache-<env>-<DEPLOY_ID>`), baked into the bundle.
  - A prebuild step creates the index if needed, stamps the namespace, and seeds the suggestion answers, so typed paraphrases of a bubble hit too.
  - The existing `prune-vectors` onSuccess plugin also prunes answer-cache namespaces: it keeps the live one and the 4 most recently published.
- **Honest trace.**
  - A semantic hit says it answered a similar question, with the similarity, the verifying model and the lookup time.
  - Every miss says why the cache wasn't used (nothing similar, too different, another project, verifier said no, budget, and so on).
- **Diagnosable.** Each lookup outcome produces one log line with the question's hash and never its text.
- **Calibration.** The threshold and the verifier prompt are chosen on labelled question pairs (`evals/semantic-pairs.json`, `npm run calibrate:cache`). The rule: no "different" pair may be served.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-answer-cache`:
  - The runtime cache becomes a deploy-scoped Pinecone index with exact and verified semantic matching.
  - Requirements change for: typed first-turn questions, deploy scoping, the honest trace, privacy, failure handling and logs.
  - New requirements cover: verification, the verifier budget, and seeding suggestion answers.

## Impact

- **Code:**
  - New: `lib/semantic-cache.ts` (store), `lib/cache-lookup.ts` (lookup and trace), `lib/verifier.ts`, `lib/entities.ts`.
  - Changed: `app/api/chat/route.ts`, `lib/answer-store.ts` (rules only now), `lib/answer-cache.ts` (types and trace labels), `lib/chat-limiter.ts`, `lib/namespace.ts`, `lib/vector-store.ts`, `next.config.ts`.
  - Scripts: `scripts/prepare-qcache.ts`, `scripts/prune-vectors.ts`, `scripts/calibrate-semantic-cache.ts`.
  - Evals: `scripts/eval-chat.ts`.
- **Services:**
  - A second Pinecone index, `miso-qcache` (Starter allows 5).
  - One namespace per deploy, pruned to 5 per environment.
  - Embedding about 15 tokens per first question.
  - One small Groq call per semantic candidate, on its own model quota.
- **Env:** `GROQ_VERIFIER_MODEL`, `CHAT_VERIFY_DAILY_LIMIT`, `MISO_SEMANTIC_CACHE` (kill switch), `MISO_SEMANTIC_MIN_SCORE`, `MISO_SEMANTIC_TIMEOUT_MS`, `MISO_VERIFY_TIMEOUT_MS`, `PINECONE_QCACHE_INDEX`. All are optional, with defaults.
- **Out of scope:**
  - Follow-up questions are still never cached.
  - The build-time bubble answers stay in the page.
  - The case study is rewritten only after the production deploy, with measured numbers.
