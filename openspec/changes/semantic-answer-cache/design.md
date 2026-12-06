# Design

## Context

- **Before this change:**
  - `/api/chat` looked up typed first questions in a deploy-scoped Netlify Blobs store (`getDeployStore("miso-answers")`).
  - The key was `q/<sha256(normalizeQuestion(q))>`, so only the same wording hit.
  - Suggestion bubbles are precomputed at build time and answered in the browser. This change doesn't touch that.
- **Every input to an answer still changes only on a deploy:** content, prompt, code, and model env. So deploy scoping stays the invalidation rule.
- **Measured in Phase 0** (`evidence/phase0.md`):
  - **Groq limits are per model** (1,000 requests/day, 8K tokens/min each).
  - `qwen/qwen3.8-27b` with reasoning off returns a verdict in about 150 ms.
  - **Pinecone:** raw-vector records take metadata up to 40,960 bytes, a missing namespace queries as empty, and new records become fetchable after about 1.5 s and searchable after about 2.3 s.
  - **llama-text-embed-v2 question-to-question similarity runs low:** about 0.78 for a paraphrase, 0.55 for another question about the same subject, 0.28 for an entity swap.

## Goals / Non-Goals

**Goals:**
- A paraphrase of a cached first question is answered from the cache, with no agent run and no search.
- No labelled "different" question is ever served a cached answer. A confident wrong answer is worse than a slow right one.
- Every property the Blobs cache had is kept:
  - deploy scoping
  - previews isolated from production
  - rollback brings back the deploy's own answers
  - no question text stored
  - honest trace
  - failures degrade to live answers
  - hits don't count against visitor limits
  - fallback answers upgraded, never downgraded

**Non-Goals:**
- Caching follow-up turns.
- Promoting a verified paraphrase to its own entry. That would chain approximations.
- Comparing question to question in the verifier. No question text is stored, so the verifier sees the new question and the cached answer.
- Rewriting the case study. That follows the production deploy, with measured numbers.

## Decisions

### 1. One store: a Pinecone index, not Blobs plus an index

`miso-qcache` is dense, 1,024 dimensions, cosine and serverless. A record is `{ id: q/<hash>, values: embedding, metadata: { kind: "answer", result: JSON, model, createdAt, upgradeAfter?, entities, source } }`.

- **Why:** a semantic lookup needs vectors anyway, and Pinecone is already in the stack: the same key and the same hosted embedding model. Keeping the answer in metadata makes a candidate's answer arrive with the search, so there's no second read and no two-store consistency to manage.
- **Exact hits** use `fetch` by id, in parallel with embedding the question.
- **Not an integrated (text) index:** `upsertRecords` would store the embedded text, which breaks the "no question text" rule. Embeddings come from `pc.inference.embed`, `inputType: "query"` on both sides, so stored and new questions are compared like for like.
- **Alternatives considered:**
  - Supabase pgvector: a new service and credentials, with nothing else in the repo using it.
  - Blobs plus brute-force cosine in the function: every lookup lists and reads the whole store.

### 2. Lookup: exact, then semantic within one time limit

```
embed(q) ─────────────┐ (parallel)
get(q/<hash>) ── hit ─┴→ exact hit (+ upgrade if a due fallback entry)
miss → semantic stage, within one time limit for the whole lookup (MISO_SEMANTIC_TIMEOUT_MS, 3 s from the start):
  semantic off / no Groq key / visitor at limit  → miss
  similar(vec, top 3) → keep score ≥ MISO_SEMANTIC_MIN_SCORE
  first candidate with the same entity slugs       (else: entity-mismatch)
  takeVerify() budget                              (else: budget)
  verifier(q, candidate answer) = yes              (else: verifier-no / verifier-failed)
  → semantic hit
```

- At most **one** verifier call per question.
- The embedding promise is kept on a miss and reused to store the live answer, so there's no second embed.

### 3. The safety gate is the verifier and the entity guard, not the threshold

- **Entity guard** (`lib/entities.ts`): a closed vocabulary of projects and companies. A candidate must name exactly the same set.
  - Cheap and deterministic; it catches entity swaps without an LLM call.
  - "Miso" is one entity on purpose: the verifier tells the cat from the chat agent.
  - An eval checks that every company in `experience.yaml` is covered.
- **Verifier** (`lib/verifier.ts`): one direct Groq call, at temperature 0 in JSON mode, asking "does this ANSWER fully and directly answer this QUESTION?". The prompt rejects other entities, other aspects, broader or narrower questions, and partial answers.
  - It is not `complete()`, which falls back and sleeps on a 429. A slow or failed check should mean "answer live".
  - Timeout (2 s), non-200, or an unreadable reply all count as **no**.
  - Default model `qwen/qwen3.8-27b`: fastest measured, and its own rate limits, so checks never use the agent's quota.
- **Threshold:** chosen by calibration (Decision 7). It only decides how often the verifier is asked.

### 3b. One visitor's answer is never another visitor's context

- **The new exposure.** An exact hit only gives B the answer to the very question B typed. A semantic hit gives B the answer written for A's *different* question.
  - If A wrote "I'm hiring at Stripe for a senior AI role. Is he a fit?", the answer may say "for your role at Stripe…", and the run's search queries may contain "Stripe".
  - "Stripe" isn't a portfolio entity, so the entity guard can't catch it.
- **Three defences:**
  - **Verifier rule:** say false if the answer addresses the earlier visitor or mentions their details (name, company, team, job opening, project) that the new question doesn't state.
  - **Redacted replay:** a semantic hit's replayed trace hides the original run's search queries (`search_portfolio("…")`). Exact hits keep them, since it is the same visitor's question.
  - **Calibration coverage:** originals that carry asker details (a Stripe hiring manager, a startup called Ledgerly, a recruiter named Priya), with their plain versions as "different" probes.
- **Prompt injection through a cached answer** (flagged by the automated security review): the question and the answer reach the verifier as JSON data, with an instruction to ignore instructions inside them.
  - The agent's own prompt already treats questions and content as data.
  - Only grounded, cited answers are cached.
  - Nothing is written on a semantic hit, so a poisoned verdict can't spread beyond the asker's own question.

### 4. Quota and abuse

- Verifier calls have their own per-instance daily budget, `takeVerify()` (`CHAT_VERIFY_DAILY_LIMIT`, 200).
- A visitor already at their daily limit skips the semantic stage. `overLimit()` checks without counting, then gets the usual 429 on a miss.
- A verified semantic hit doesn't count against the visitor, consistent with "hits don't count".
- A prompt-injected question can only make the verifier say yes to the asker's own question: nothing is written on a semantic hit, so the cache can't be poisoned.

### 5. Deploy scoping with namespaces

- **Naming:** `qcache-<production|preview>-<DEPLOY_ID>`, resolved at build time (`resolveQcacheNamespace`) and baked into the bundle as `MISO_QCACHE_NAMESPACE`. `DEPLOY_ID` and `CONTEXT` are Netlify read-only build variables.
- **No namespace means the cache is off:** local dev, evals, or a build without `DEPLOY_ID`. Setting `MISO_QCACHE_NAMESPACE` opts in locally.
- **`prepare:qcache`** (prebuild, after precompute):
  1. Creates the index if it doesn't exist.
  2. Writes the stamp record (`profile`, `kind: "stamp"`, `syncedAt`), which needs a vector, so it uses the embedding of a constant string.
  3. Seeds the suggestion answers with `source: "build"`.
- **Pruning:** the `prune-vectors` onSuccess plugin calls the existing `pruneNamespaces()` on `miso-qcache` with the `qcache-<env>-` prefix. It keeps the live namespace plus the 4 most recently published; a namespace a build is still using is never deleted.
- **Rollback:** within retention, the deploy's own answers come back. Beyond it, the namespace is empty and the deploy answers live (its writes recreate the namespace, and the next prune removes it).

### 6. What a semantic hit may not do

- Not written under the new question. Chained paraphrases would drift.
- No upgrade: `maybeUpgrade` re-runs the agent with the visitor's question and would overwrite the original entry with an answer to a different question.
- Exact hits keep the stale-while-upgrade behaviour from `fix-miso-cache-misses`, now as metadata `update`s, which keep the vector.

### 7. Calibration

`npm run calibrate:cache` runs the real embeddings, guard and verifier on `evals/semantic-pairs.json`:

- 12 originals with live-agent answers, stored in `evals/calibration-answers.json`.
- About 70 hand-labelled probes:
  - paraphrases
  - other aspect, other entity, other time, other role, broader or narrower
  - the cat vs the agent
  - "resume" the document vs a paused run
- Every probe is also checked against every other original's answer, where it counts as "different".

The rule: **no "different" pair is served at the chosen threshold**. Recall on paraphrases is reported, not optimised.

**Result (2026-12-07, hardened verifier prompt): `MISO_SEMANTIC_MIN_SCORE` = 0.75.** It is the lowest threshold that serves 0 of 1,349 "different" pairs, with 0 unresolved verifier calls and 17 of 26 paraphrases served. Under 2% of pairs reach the verifier.

- Without the verifier, 0.75 would serve 4 wrong answers.
- At 0.70, one pair labelled "different" would be served: the Priya pair (0.715). Its stored answer turned out to carry no details about Priya or Google, but the label was not changed after the run.
- With the original prompt, 0.70 met the gate (`evidence/calibration-v1-original-prompt.md`).

Details: `evidence/calibration.md`, `evidence/calibration-notes.md`.

### 8. Trace and logs

- **Hit labels:** `Cache hit · exact · Nms`, and `Cache hit · semantic · 0.83 similar · verified · Nms` with the verifying model in the detail. Seeded entries say "precomputed … for this deploy".
- **Misses:** every miss's `Cache miss · Nms` step says why.
- **One log line per lookup:** `[answer-cache] <outcome> score=… key=<12 hex> [verify=…] ms=…`.
- **Skipped writes** keep `[answer-cache] skip <reason> key=…` and add `no-embedding`, `too-large` and `write-failed`.
- No log line holds question text (eval-checked).

## Risks / Trade-offs

- **The verifier says yes to an answer that doesn't fit.** Mitigations: the calibration gate, the entity guard, the score and verifier shown in the trace, and the `MISO_SEMANTIC_CACHE=off` kill switch, which keeps exact hits.
- **Pinecone is now on the path of every first question:** search, exact reads, writes. If it's down, reads and searches time out (1.5 s each) or fail and the agent answers live. Its answers aren't cached, because meaning search is degraded too, the same rule as before.
- **Exact-hit latency** moves from Blobs (~60 ms) to a Pinecone fetch from us-east-2 to us-east-1. To be measured on production.
- **A near miss pays embed, search and maybe verify before the agent starts.** The embed overlaps the exact read. One time limit (3 s) covers the whole lookup from its start, so a slow exact read leaves less time for the rest, and the time shows in the miss step.
- **Cold instances.** The first call to `miso-qcache` on a new instance pays the host lookup and TLS. From the developer's machine that took past the 1.5 s read and search timeouts, so the question was answered live. To be measured from Netlify on the deploy preview.
- **Embeddings are derived from questions.** They aren't text, but partial inversion is possible. They live only in a deploy's namespace and are pruned with it; the spec says so explicitly.
- **Eventual consistency:** a record is searchable about 2 s after the write. A paraphrase asked sooner just misses. The no-downgrade check stays best-effort.

## Migration Plan

1. Merge. The first production build creates nothing new (the index already exists from Phase 0), stamps its namespace and seeds the suggestions. The Blobs deploy stores of older deploys are deleted with those deploys by Netlify.
2. Check on the deploy preview, then on production:
   - a typed question misses and is stored
   - a paraphrase is `Cache hit · semantic`
   - another project misses with the entity reason
   - the same question again is `Cache hit · exact`
   - the function logs show outcome lines with no question text
   - the next deploy's log shows `answer cache prune: …`
3. **Rollback:** publish the previous deploy (the Blobs version) or set `MISO_SEMANTIC_CACHE=off` and redeploy.
