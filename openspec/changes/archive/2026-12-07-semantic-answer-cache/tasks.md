# Tasks

## 0. Assumptions (scripts only)

- [x] 0.1 Groq: list models and read `x-ratelimit-*` per model; confirm limits are per model; pick `GROQ_VERIFIER_MODEL`. Verify: `evidence/phase0.md` (qwen/qwen3.8-27b, ~150 ms, own limits).
- [x] 0.2 Netlify: confirm `DEPLOY_ID` and `CONTEXT` are read-only build variables visible to scripts and plugins. Verify: `evidence/phase0.md`; real values re-checked on the PR's deploy preview (4.2).
- [x] 0.3 Pinecone: create `miso-qcache`; round-trip raw `upsert`/`fetch`/`query`/`update`; metadata limit; missing namespace; read-after-write delay. Verify: `evidence/phase0.md`.

## 1. Calibrate

- [x] 1.1 `evals/semantic-pairs.json`: 12 originals, about 70 labelled probes weighted to near misses (entity swap, other aspect, other time or role, broader or narrower, cat vs agent, "resume").
- [x] 1.2 `scripts/calibrate-semantic-cache.ts` (`npm run calibrate:cache`): live answers stored in `evals/calibration-answers.json`; real embeddings, guard and verifier; every probe against every original; threshold sweep. Verify: the script runs end to end.
- [x] 1.3 (0.75 after hardening) Choose `MISO_SEMANTIC_MIN_SCORE` with 0 "different" pairs served, and record it in `design.md` and `lib/semantic-cache.ts`. Verify: `evidence/calibration.md`.

## 2. Implement (evals first)

- [x] 2.1 Evals in `scripts/eval-chat.ts` for: stored fields, entity guard and vocabulary drift, verifier (yes, no, bad reply, 429, timeout, network error), namespaces, budgets, pruning, failure handling, and the route. Route checks: miss, exact, semantic with no agent call or search, at-limit, verifier no, verifier failing or hanging, entity swap, below threshold, budget, kill switch, follow-up, no embedding, seeded suggestion, fallback upgrade on exact hits only, no-downgrade race, logs without question text. Verify: they failed before 2.2–2.4 and pass after.
- [x] 2.2 `lib/entities.ts`, `lib/verifier.ts`, `lib/semantic-cache.ts`, `lib/cache-lookup.ts`; `takeVerify`/`overLimit` in `lib/chat-limiter.ts`; `CachedAnswer.entities/source` and exact/semantic trace labels in `lib/answer-cache.ts`. Verify: `npx tsc --noEmit`; offline evals green.
- [x] 2.3 `app/api/chat/route.ts` on the new lookup; writes with the reused embedding; upgrades as metadata updates; Blobs removed (`lib/answer-store.ts` keeps only the rules; `@netlify/blobs` dropped). Verify: offline evals green; no `@netlify/blobs` in `package-lock.json`.
- [x] 2.4 Build plumbing: `resolveQcacheNamespace`/`qcachePrefix` in `lib/namespace.ts`, baked in `next.config.ts`; `scripts/prepare-qcache.ts` in `prebuild`; `scripts/prune-vectors.ts` prunes `qcache-<env>-`. Verify: evals for names and pruning; `next build` compiles; client bundles contain no cache server code.
- [x] 2.5 Live acceptance eval: against a scratch namespace and real Groq, a paraphrase of a cached question is a semantic hit with no agent call; the record holds no question text. Verify: `npm run eval:chat` with both keys.
- [x] 2.6 README cache section, env table and scripts table; `.env.example`.

## 3. Gate (all must pass before the PR)

- [x] 3.1 `npm run eval:chat` with `GROQ_API_KEY` and `PINECONE_API_KEY` loaded: all 190 checks pass, every live section ran, and the live cache check served a paraphrase at 0.77 with no agent call (2026-12-07).
- [x] 3.2 `npm run calibrate:cache` with the hardened prompt: at 0.75, 0 of 1,349 "different" pairs were served, with 0 unresolved verifier calls and recall 17/26 (`evidence/calibration.md`, `calibration-notes.md`).
- [x] 3.3 `npx tsc --noEmit` and `npm run build` succeed (the build ran the full prebuild chain; `prepare:qcache` correctly reported "off" outside Netlify).
- [x] 3.4 `prepare:qcache` against a scratch namespace (stamp and seeding), then delete it.

## 4. Ship

- [x] 4.1 Open the PR (#8).
- [x] 4.2 (see `evidence/live-check.md`) On the deploy preview: the build log shows the namespace and seeded suggestions; a typed question misses then is stored; a paraphrase is `Cache hit · semantic`; another project misses with the entity reason; the same question is `Cache hit · exact`; the function logs have outcome lines without question text.
- [x] 4.3 (PR #8 squash-merged as 0482396; production deploy 6b15df52… published) Merge to main; confirm the Netlify production deploy of the merge commit is published.
- [x] 4.4 (see `evidence/live-check.md`) Repeat 4.2 on production; record the latencies (exact hit, semantic hit, miss overhead) in `evidence/live-check.md`.

## 5. Case study (after production is verified)

- [x] 5.1 Rewrite the cache sections of `content/projects/miso-chat.md`: the Blobs store becomes the verified semantic cache, the "Five ways" table row and the "1,000x" list change, and the article explains the verifier, the entity guard and the calibration, with measured numbers. Update the `cache-paths` widget and the "Cache check" step in `components/widgets/MisoWidgets.tsx`, and the evals' `POST_FIGURES`.
- [x] 5.2 (PR #9; on its deploy preview, Miso answered "How does Miso know a reworded question is the same as a cached one?" from the new section and cited it) Evals green, second PR, merge, production deploy; Miso answers "How does Miso cache answers?" from the new text.
- [x] 5.3 Sync the delta into `openspec/specs/chat-answer-cache/spec.md` and archive the change.
