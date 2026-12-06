# Phase 0: assumptions checked (2026-12-06)

All calls were made from the developer's machine. Latency to us-east-1 is much higher from there than from Netlify's us-east-2 functions, so the timings below are upper bounds. Production timings are recorded after deploy.

## Groq: verifier model and rate limits

- Models on the account: `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `openai/gpt-oss-safeguard-20b`, `qwen/qwen3.8-27b`, `allam-2-7b`, plus guard, speech and TTS models. The Llama "instant" models are no longer listed.
- Limits are per model. Every model reads 1,000 requests/day and 8,000 tokens/min from the `x-ratelimit-*` headers.
  - The first call to `gpt-oss-20b` reported `remaining-requests=999`, even though `gpt-oss-120b` had already been called.
  - `qwen/qwen3.8-27b` keeps its own counter.
  - So a verifier on qwen never draws on the agent's `gpt-oss-120b` budget or on the `gpt-oss-20b` fallback.
- Same prompt on each candidate, 5 cases (question plus a ~330-token cached answer):

| Model | Latency | Output tokens | Verdicts as labelled |
|---|---|---|---|
| `qwen/qwen3.8-27b`, `reasoning_effort: none` | 127–190 ms | 6 | 4/5 |
| `openai/gpt-oss-20b`, `reasoning_effort: low` | 263–1115 ms | 31–60 | 4/5 |
| `openai/gpt-oss-120b`, `reasoning_effort: low` | 323–656 ms | 25–52 | 4/5 |

- The one "miss" was the same for every model: "how does it cache?" against Miso's caching answer. In Miso's own chat, "it" plausibly means Miso, so the case is labelled ambiguous in calibration.
- **Decision: `GROQ_VERIFIER_MODEL` defaults to `qwen/qwen3.8-27b` with `reasoning_effort: "none"`.**
- JSON mode needs the word "JSON" in the prompt; the verifier prompt includes it.

## Netlify build variables

From [Netlify's build environment variables](https://docs.netlify.com/build/configure-builds/environment-variables/) (read-only variables):

- `DEPLOY_ID` is a "unique ID for the deploy".
- `CONTEXT` is one of `production`, `deploy-preview`, `branch-deploy` or `dev`.
- Both are available to build scripts and to build plugins through `process.env`.

So `prebuild` (`prepare:qcache`), `next.config.ts` (which bakes the namespace) and the `prune-vectors` onSuccess plugin all see them. The real values are checked again on the PR's deploy preview.

## Pinecone: the `miso-qcache` index

Created as dense, 1,024 dimensions, cosine, serverless aws us-east-1 (4.6 s), next to `portfolio-chat`, `grabbit-categories` and `rag-embedded-index`.

| Check | Result |
|---|---|
| `pc.inference.embed` (llama-text-embed-v2, `inputType: "query"`) | 1,024 dims; 659 ms for one question, 771 ms for six (from here) |
| Raw-vector `upsert` with a 30 KB metadata string | accepted |
| Metadata limit | 41,006 bytes rejected: "exceeds the limit of 40960 bytes per vector" |
| Read-after-write | `fetch` sees a new record after about 1.5 s, `query` after about 2.3 s |
| Warm latency from here | `fetch` 293 ms, `query` 536 ms, metadata `update` 414 ms |
| `update` with partial metadata | merges fields and keeps the stored answer and the vector |
| `query` / `fetch` on a namespace that doesn't exist | 0 results, no error |

Question-to-question similarity is lower than first assumed, so the threshold has to come from calibration, not a guess:

| Pair | Similarity |
|---|---|
| "how does miso cache answers" / "how is caching done in miso" (paraphrase) | 0.776 |
| … / "who is miso" | 0.561 |
| … / "what stack did miso use" | 0.552 |
| "what stack did invoicechaser use" / "what stack did grabbit use" (entity swap) | 0.284 |
| "how does miso cache answers" / "what stack did invoicechaser use" | 0.102 |
