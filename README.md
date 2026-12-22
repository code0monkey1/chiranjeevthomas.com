# chiranjeevthomas.com

Portfolio of Chiranjeev Thomas, senior full-stack software engineer building agentic applications. It holds case studies, writing, and **Miso**: a tool-calling RAG agent that answers recruiters' questions about the portfolio, cites where each answer came from, and shows its reasoning live in an agent trace.

Next.js 15 (App Router, TypeScript) on Netlify · Groq (`gpt-oss-120b`) for the agent · Pinecone integrated inference (`llama-text-embed-v2`) for semantic search and a verified semantic answer cache · a local BM25 index for keywords.

<p align="center">
  <img src="docs/miso-pipeline.svg" alt="Animated diagram of Miso's pipeline: content is chunked and synced to Pinecone at build time; each question runs meaning and keyword search, the rankings are fused, and the Groq agent answers from the results." width="100%">
</p>

## Miso in 30 seconds

- **Agentic retrieval:** the LLM decides *whether* to search, *what* to search for (it rewrites vague or follow-up questions into standalone queries), and *where*: it can scope a search to a single project. Up to 3 searches per question.
- **Hybrid search:** every search runs a meaning search (Pinecone vector embeddings) and a keyword search (BM25), merged with reciprocal rank fusion.
- **Grounded answers:** the model may cite only chunk ids it actually retrieved. Fabricated citations are dropped before the answer reaches the visitor.
- **Always matches the page:** each version of the content gets its own Pinecone namespace, so a build in progress, a failed build or a rollback never leaves the chat searching content the site doesn't show.
- **Degrades instead of breaking:** with no Pinecone it searches by keyword; with no LLM (or a Groq outage) it quotes the best passages; on a Groq rate limit it switches models.
- **Observable:** the agent trace beside the chat shows each tool call, the meaning and keyword matches with their scores, the merged ranking, and which sources the answer used.

## How a question is answered

```mermaid
sequenceDiagram
    autonumber
    participant V as Visitor
    participant UI as Chat (ChatMiso.tsx)
    participant API as /api/chat
    participant LLM as Groq · gpt-oss-120b
    participant S as search_portfolio
    participant PC as Pinecone
    V->>UI: "What stack did it use?"
    UI->>API: question + last 8 messages (with their sources)
    API->>LLM: system rules + history + question + tool schema
    LLM-->>API: tool call: search_portfolio("InvoiceChaser tech stack", project: invoicechaser)
    API->>S: run hybrid search
    S->>PC: embed query, nearest chunks (filter project = invoicechaser)
    S->>S: BM25 over the same project's chunks
    S-->>API: fused top 4 chunks {id, title, text}
    API->>LLM: tool result
    LLM-->>API: answer + [chunk ids]
    API-->>UI: answer, sources (only retrieved ids), trace
```

**Conversation memory.** The server keeps no session state. Each request carries the last 8 messages (4 exchanges), and assistant turns include the titles of their sources. The system prompt tells the model to use that history to resolve follow-ups ("what stack did *it* use?" → InvoiceChaser), to rewrite them into standalone search queries, and to treat earlier answers as context, not as a source: every factual follow-up is searched again and cited. The history resets on reload or "new chat" ([components/chat/ChatMiso.tsx](components/chat/ChatMiso.tsx), [lib/agent.ts](lib/agent.ts)).

**While it works.** The chat card glows until the answer arrives, Miso chases a mouse across the pending bubble with a live status line and timer, and the agent trace fills in step by step ([components/chat/ChaseLoader.tsx](components/chat/ChaseLoader.tsx)).

## Chunking: one idea per chunk, never across projects

[`buildIndex()`](lib/search-index.ts) turns `content/` into 40 chunks (about 3,400 tokens in total):

| Source | Chunks |
| --- | --- |
| Each project (`content/projects/*.md`) | A summary chunk (title, status, type, summary, stack, links) plus one chunk per `##` section of the case study |
| Each blog post | One chunk per `##` section, titled "Post title: Section" |
| Each job (`experience.yaml`) | One chunk per role |
| Each skill group (`skills.yaml`) | One chunk with every skill and where it was used |
| All projects | One overview chunk: every project with its type, status and one-line summary, so list questions ("which full-stack projects?") see them all at once |
| Profile, contact, Miso | One chunk each |

**Why split on headings instead of fixed-size windows?** Fixed windows with overlap (for example LangChain's 500-character splitter) suit PDFs, where nothing marks where an idea ends. These files are written with `##` sections, and each section is already one idea ("Dynamic tool gating", "Every draft stops for approval"). Splitting there never cuts an idea in half, so overlap would only duplicate text and blur which section matched. Chunks run 14–184 words, far inside the embedding model's 2,048-token limit and small enough to stay on one topic. Each chunk is embedded as `Title. Text`, so a section called "The plan" still carries its project's name.

**Measured against the alternatives** (9 recruiter-style questions on live Pinecone, including two "list all" questions):

| Strategy | Right page in results | Coverage of list answers | Tokens sent to the LLM |
| --- | --- | --- | --- |
| **Sections + overview chunk (live)** | 8/9 | 0.89 | ~410 |
| Sections only | 8/9 | 0.82 | ~380 |
| One chunk per document | 8/9 | 0.76 | ~710 |
| Small-to-big (match sections, return whole projects) | 8/9 | 0.80 | ~1,150 |

Whole documents dilute each embedding and cost almost twice the tokens. Small-to-big costs three times as many for no gain. Returning 6 chunks instead of 4 added nothing once the overview chunk existed. The whole corpus would fit in one prompt, but Groq's free tier allows 8K tokens a minute, so sending ~400 retrieved tokens instead of ~3,400 is what lets several visitors chat at once. The one miss is a deliberately vague question; the agent recovers by rewriting it (see Decisions below).

**Every chunk belongs to exactly one file.** Each chunk records its `source` (`project:invoicechaser`, `post:langchain-tool-gating`, `experience`, `skills`, `profile`) and, when it is about a project, that project's slug. A post counts toward a project when its front matter says so (`project: invoicechaser`). Both fields are stored in Pinecone as metadata, which lets the agent run a search limited to one project. The evals check these boundaries on every run.

## Semantic search: matching meaning, not words

<p align="center">
  <img src="docs/meaning-vs-keywords.svg" alt="Animated comparison: keyword search ranks Contact and Profile first for a paraphrased question because of the word 'based'; meaning search finds the RAG chunks, and an off-topic question returns nothing." width="100%">
</p>

The Pinecone index uses **integrated inference**: you send text, and Pinecone embeds it with its hosted `llama-text-embed-v2` model, both when chunks are upserted and when a question is searched. No embedding model runs in this app: the Netlify function only needs Pinecone's JavaScript client, with no model files or native binaries.

- Each chunk becomes a 1,024-number vector. Texts about the same idea land close together even when they share no words.
- A question is embedded the same way. Pinecone returns the chunks with the highest cosine similarity.
- Matches below **0.15** are dropped. Real matches on this index score about 0.2–0.35, while "What's his favourite pizza?" tops out at 0.12, so the chat says the topic isn't covered instead of quoting something unrelated. The floor doesn't apply to project-scoped searches.

Keyword search still matters: exact names ("InvoiceChaser") and phrasings like "where does he work *now*" (synonym → "Present") are where BM25 is strongest. So every search runs both.

## Merging the rankings: reciprocal rank fusion

<p align="center">
  <img src="docs/rank-fusion.svg" alt="Animated reciprocal rank fusion: Pinecone and BM25 rankings merge; chunks both searches found take the top four, and keyword-only noise like Contact and Profile is dropped." width="100%">
</p>

Each search returns its top 10. Every chunk then scores `Σ 1 / (60 + rank)` over the lists it appears in, and the top 4 go to the LLM ([`fuse()`](lib/search-index.ts)). Ranks are used instead of raw scores because cosine similarity and BM25 sit on different scales. Chunks both searches agree on rise; noise from a single list sinks.

## Keeping the vectors current

<p align="center">
  <img src="docs/vector-sync.svg" alt="Animated diagram: each version of the content gets its own Pinecone namespace. While the live deploy searches its namespace, a build with edited content fills a new one; publishing switches pages, answers and vectors together; pruning after publish keeps the live namespace plus the 4 most recently published; a CSS-only build reuses the namespace and embeds nothing." width="100%">
</p>

- **One namespace per version of the content.** Each Netlify build syncs into a Pinecone namespace named after a hash of its chunks, e.g. `production-42f3b881` ([lib/namespace.ts](lib/namespace.ts)), and bakes that name into the server bundle. The live site keeps searching its own namespace until Netlify publishes the new deploy, which switches pages, precomputed answers and vectors in one step. A build that fails never changes what visitors are searching.
- **Unchanged content embeds nothing.** A deploy that doesn't touch indexed content gets the same hash, reuses the namespace, and the sync upserts 0 chunks. A content change fills a new namespace in full: about 9K embedding tokens for the current 57 chunks, a deliberate tradeoff over re-embedding only changed chunks (see the design for when that would change).
- **Self-healing.** The sync is a delta against the target namespace: each record stores a hash of its text, so a namespace left half-written by a cancelled build is completed by the next build with the same content.
- **Pruned after publish.** A local build plugin ([plugins/prune-vectors](plugins/prune-vectors)) runs in Netlify's `onSuccess`, after the deploy is live. It stamps the live namespace as published, then keeps it plus the 4 most recently published in the same environment and deletes the rest. Leftovers of failed builds go first; a namespace a build may still be using (synced in the last hour, never published) is kept. Pruning errors never fail a deploy.
- **Rollbacks.** Publishing an earlier deploy brings back its namespace too, if it's among the kept ones. Further back, its chat answers from keyword search over that deploy's own content, and those answers are not cached.
- If the sync fails, the build fails, so a deploy can't ship with missing vectors.
- In `npm run dev`, the editable `local` namespace is synced in place on the next chat question, no restart needed.

## Caching answers

Every live answer costs two Groq calls and a Pinecone search (about 2 s, measured on production). Most visitors click one of the four suggestion bubbles, so those answers would otherwise be recomputed on every click.

- **Suggestion bubbles are answered at build time.** After `sync:vectors`, `npm run precompute:answers` ([scripts/precompute-answers.ts](scripts/precompute-answers.ts)) runs the agent once per suggestion and writes the results to `lib/generated/answers.json`, which ships in the page. Clicking a bubble shows the answer with no request at all. The build prefers the main model and retries once after 20 s if a bubble lands on the fallback; if both runs are grounded and cited, the main-model one wins, else the fallback one is kept. A suggestion the build couldn't answer well (Groq down, not grounded) is left out and answers live.
- **Typed first questions hit a per-deploy answer cache in Pinecone** ([lib/semantic-cache.ts](lib/semantic-cache.ts), index `miso-qcache`). Each cached answer is one record: the id is a hash of the normalised question, the vector is the question's embedding (Pinecone's hosted `llama-text-embed-v2`, "query" on both sides), and the answer sits in metadata. A lookup ([lib/cache-lookup.ts](lib/cache-lookup.ts)) runs in two steps:
  - **Same question:** the record with this question's id (case, spacing, quotes and trailing punctuation don't matter) is served at once.
  - **Similar question:** otherwise the closest cached questions are searched by meaning. One is served only if it passes all three checks: it's at least `MISO_SEMANTIC_MIN_SCORE` similar (calibrated, see below), it names exactly the same projects and companies ([lib/entities.ts](lib/entities.ts)), and a **verifier** says its answer fits. The verifier ([lib/verifier.ts](lib/verifier.ts)) is one short call to a small Groq model (`qwen/qwen3.8-27b`, about 150 ms, its own rate limits) that reads the new question and the cached answer and replies `{"answers": true|false}`. Any error or timeout counts as "no". So "how is caching done in miso" gets the cached answer to "How does Miso cache answers?" with no agent run and no search. "What stack did Miso use?" is similar but gets a "no" from the verifier, and "How does DevReferral keep a human in the loop?" never reaches the verifier because it names another project.
- **One visitor's context never reaches another.** A semantic hit serves an answer written for someone else's question. So the verifier also rejects answers that address the earlier visitor or carry their details ("for your role at Stripe…"), and the replayed trace hides that run's search queries. Both texts reach the verifier as JSON data, with an instruction to ignore instructions inside them.
- **A semantic hit changes nothing.** It isn't written under the new question, doesn't trigger an upgrade, and doesn't count against the visitor's limit. Verifier calls have their own daily budget (`CHAT_VERIFY_DAILY_LIMIT`, default 200 per instance). A visitor at their daily limit gets same-question hits only. `MISO_SEMANTIC_CACHE=off` turns similar-question matching off and keeps same-question hits.
- **Calibrated, not guessed.** `npm run calibrate:cache` runs the real embeddings, entity guard and verifier over labelled question pairs ([evals/semantic-pairs.json](evals/semantic-pairs.json)): paraphrases, plus near misses such as another project, another aspect, another time, and "resume" the document vs a paused run. The threshold is picked so no "different" pair is ever served: at 0.75 it served none of 1,349, served 17 of 26 paraphrases, and under 2% of pairs reached the verifier. Without the verifier, 0.75 would have served 4 wrong answers, e.g. "Where did he work before his current job?" for "Where does he work now?" (0.78 similar). The report is in [openspec/changes/archive/2026-12-07-semantic-answer-cache/evidence](openspec/changes/archive/2026-12-07-semantic-answer-cache/evidence).
- **One namespace per deploy.** `qcache-<env>-<DEPLOY_ID>` is baked into the bundle ([lib/namespace.ts](lib/namespace.ts)), so a new deploy never serves an answer computed by older content, prompts or code, and a rollback brings back that deploy's own answers. `npm run prepare:qcache` (prebuild) creates the index on first run, stamps the namespace, and seeds the suggestion answers, so a bubble typed in other words is found too. The `prune-vectors` plugin keeps the live namespace and the 4 most recently published ones. Outside a Netlify build there's no namespace and the cache is off; set `MISO_QCACHE_NAMESPACE=qcache-local` to try it in `npm run dev`.
- **Writes never delay the visitor.** On a miss the agent runs, and a cacheable answer is written after the response has finished (`after()`).
- **Answers about the visitor are never stored.** The cache is shared, and answers often repeat what a visitor said about themselves ("…the role you're hiring for at Google"), so a similar question from someone else could be served it. Before a write, a question with an email address, phone number or link is skipped outright ([lib/answer-store.ts](lib/answer-store.ts)); anything else is stored only after the verifier's model, with its own prompt, says neither the question nor the answer carries details about the visitor ([lib/verifier.ts](lib/verifier.ts)). It fails closed (no key, no budget, a timeout or an unclear reply: not stored), gets a longer time limit than the verifier and one retry when the call fails (it runs after the response, so a cold connection shouldn't cost a cache entry), and has its own budget (`CHAT_PERSONAL_DAILY_LIMIT`, default 300 per instance). Neutral first-person questions ("I'm curious what stack…") are still stored. The evals include two recruiters from two companies asking the same thing; `npm run calibrate:personal` measures leaks and lost hits on the labelled questions.
- **Only trustworthy answers are cached:** live, grounded, cited, found with a working meaning search, and not a "the portfolio doesn't cover that" reply. Each entry records which model wrote it.
- **No question text is stored.** Records hold the question's embedding and entity slugs, never its text. Every lookup logs one line (`[answer-cache] exact-hit|semantic-hit|below-threshold|entity-mismatch|verifier-no|… score=… key=<hash>`), and every skipped write logs `[answer-cache] skip <reason> key=<hash>`. Neither holds question text.
- **Fallback answers are cached, then upgraded in the background.** On Groq's free tier the main model is often rate-limited and the run falls back to the smaller model, so those answers are cached too. A same-question hit on a fallback entry is served at once; if it is older than 60 s (and past its cooldown), one silent run on the main model replaces it when that run is cacheable. A failed attempt keeps the entry and waits 10 minutes before the next. Upgrade runs have their own small daily budget per instance (`CHAT_UPGRADE_DAILY_LIMIT`, default 50). A main-model entry is never replaced by a fallback answer (no downgrade). Similar-question hits are never upgraded, because the visitor's question isn't the one the entry was written for.
- **Follow-ups are never cached,** because their answers depend on the conversation.
- **Hits are honest and free.** The trace shows `Cache hit · build-time`, `Cache hit · exact · Nms` or `Cache hit · semantic · 0.83 similar · verified · Nms` before the original run's steps. A miss says why the cache wasn't used. Any cache error just means a live answer.

## Guardrails and failure modes

| Situation | What happens |
| --- | --- |
| No `PINECONE_API_KEY`, or Pinecone is down | Keyword search answers alone; the trace says so |
| No `GROQ_API_KEY`, or Groq is down | Retrieval-only mode: the same hybrid search runs on the question as typed, and Miso quotes the best passages |
| Groq rate limit (free tier: 8K tokens/min per model) | Retries on `openai/gpt-oss-20b`, then waits the seconds Groq asks for and retries once |
| The model cites a chunk it didn't retrieve | The citation is dropped; only retrieved ids become sources |
| Off-topic request ("write a letter", "2 + 2") | A short, in-character redirect to questions about Chiranjeev's work, never a bare refusal |
| Prompt injection in a question or in content | The system prompt treats both as data, not instructions |
| Abuse | `CHAT_DAILY_LIMIT` questions per visitor IP per day (default 30) and `CHAT_GLOBAL_DAILY_LIMIT` overall (default 500), using only the IP header Netlify sets, never the client-controlled `X-Forwarded-For`. Counters are in memory per function instance, so this is best effort |

## Evals

`npm run eval:chat` ([scripts/eval-chat.ts](scripts/eval-chat.ts)) runs offline checks on every change, plus live checks when keys are present:

- **Retrieval:** each recruiter question must reach the expected page.
- **Chunk boundaries:** unique ids, one source per chunk, project-scoped search never leaks into another project.
- **Vector sync** (against an in-memory fake Pinecone): first sync uploads everything, a re-sync sends nothing, one edit plus one deletion sends exactly one upsert and one delete.
- **Fusion:** a chunk found only by meaning still makes the top 4; a Pinecone error falls back to keywords.
- **Agent loop** (mocked model): tool calls are traced, fabricated citations are dropped, Markdown is flattened, a 429 switches to the fallback model.
- **Answer cache** (in-memory fake Pinecone, mocked model and verifier): same-question and similar-question hits, a paraphrase answered with no agent call and no search, the entity guard, verifier failures and timeouts, budgets, the kill switch, upgrades, no-downgrade, what's stored, and that no log line holds question text.
- **Live, with keys:** paraphrases that keyword search misses must be found by meaning, the project filter must hold, off-topic questions retrieve nothing, answers must be grounded, a follow-up's "it" must resolve to the earlier project, and off-topic or "why?" questions must get an explanation instead of a canned refusal.

## Decisions and what I measured

- **Local embeddings → Pinecone integrated inference.** I first ran `bge-small-en-v1.5` locally with transformers.js. It worked, but it needed a native ONNX runtime plus 34 MB of model files inside the Netlify function, and it ranked the hard paraphrases below the cut. Pinecone's hosted model is stronger, adds nothing to the bundle, and is free at this scale.
- **No reranker.** Pinecone's hosted `bge-reranker-v2-m3` scored nearly every candidate close to zero and moved "where does he work now?" to the contact chunk. It made results worse, and the free tier allows only 500 reranks a month.
- **Fusion weights don't matter here.** Weighting meaning 1.5–3× over keywords changed none of the test outcomes, so plain RRF stays.
- **Let the agent rewrite queries.** For "How does he keep tabs on what an AI is doing behind the scenes?", meaning search alone ranks the observability project 4th. The agent rewrites it to "monitor AI behind the scenes observability", scopes the search to that project, and answers from it.
- **Groq model.** Groq's free Developer plan no longer serves Llama 3.3 70B, so the agent uses `gpt-oss-120b`, which supports tool calling, with reasoning effort set to low.

## Run locally

```bash
npm install
cp .env.example .env.local   # add GROQ_API_KEY and PINECONE_API_KEY for the full chat
npm run dev                  # http://localhost:3000
```

In VS Code, open **Run and Debug** and start **Install & run dev server**.

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run build` | Production build; fails on bad content (unknown tag, missing field) |
| `npm start` | Serves the production build |
| `npm run eval:chat` | Retrieval, vector-sync and agent-loop evals for the chat (adds live checks if `PINECONE_API_KEY` / `GROQ_API_KEY` are set) |
| `npm run sync:vectors` | Syncs the chat's content chunks to Pinecone (runs automatically before every build) |
| `npm run prepare:qcache` | Creates the answer-cache index, stamps this deploy's namespace and seeds the suggestion answers (runs automatically before every build) |
| `npm run calibrate:cache` | Measures the semantic cache on labelled question pairs and picks the similarity threshold (needs both keys) |

## Environment variables

| Name | Required | Default | Purpose |
| --- | --- | --- | --- |
| `GROQ_API_KEY` | For live chat | — | Groq key. Without it the chat answers in retrieval-only mode. |
| `GROQ_MODEL` | No | `openai/gpt-oss-120b` | Model used by the agent (must support tool calling on your Groq plan) |
| `GROQ_FALLBACK_MODEL` | No | `openai/gpt-oss-20b` | Used when the main model hits its rate limit |
| `CHAT_DAILY_LIMIT` | No | `30` | Questions per visitor IP per day |
| `CHAT_GLOBAL_DAILY_LIMIT` | No | `500` | Questions per day across all visitors (per function instance) |
| `PINECONE_API_KEY` | For semantic search | — | Free Pinecone Starter key. Without it the chat searches by keyword only. |
| `PINECONE_INDEX` | No | `portfolio-chat` | Pinecone index name; created automatically on first sync |
| `PINECONE_QCACHE_INDEX` | No | `miso-qcache` | The answer cache's index; created automatically by `prepare:qcache` |
| `GROQ_VERIFIER_MODEL` | No | `qwen/qwen3.8-27b` | Checks whether a similar question's cached answer fits a new question |
| `CHAT_VERIFY_DAILY_LIMIT` | No | `200` | Verifier calls per day (per function instance) |
| `CHAT_PERSONAL_DAILY_LIMIT` | No | `300` | Checks per day (per function instance) that an answer carries no visitor details before it is cached |
| `MISO_PERSONAL_TIMEOUT_MS` | No | `6000` | Time limit for that check (it runs after the response; one retry when the call fails) |
| `CHAT_UPGRADE_DAILY_LIMIT` | No | `50` | Background upgrades of fallback-model cache entries per day (per function instance) |
| `MISO_SEMANTIC_CACHE` | No | on | `off` turns off similar-question matching (same-question hits keep working) |
| `MISO_SEMANTIC_MIN_SCORE` | No | calibrated | Similarity below which a cached question isn't shown to the verifier |
| `MISO_SEMANTIC_TIMEOUT_MS` / `MISO_VERIFY_TIMEOUT_MS` | No | `3000` / `2000` | Time limits for the whole similar-question lookup and for the verifier call |
| `MISO_QCACHE_NAMESPACE` | No | per deploy | Set (e.g. `qcache-local`) to use the answer cache outside a Netlify build |

Set them locally in `.env.local` (git-ignored) and on Netlify under **Site configuration → Environment variables**. Never commit a key.

## Editing content

Everything on the site comes from `content/`. The pages and the chat's search index read the same files, so the chat learns about a new project on the next deploy (or the next question, in dev).

| File | Controls |
| --- | --- |
| `content/site.yaml` | Name, intro, rotating headline words, socials, photo |
| `content/projects/*.md` | One file per project (card + case study page) |
| `content/posts/*.md` | Blog posts |
| `content/experience.yaml` | Experience cards |
| `content/skills.yaml` | Skills marquee, groups, "where I used it" |
| `content/tags.yaml` | The allowed tag vocabulary |

### Add a project

Create `content/projects/my-project.md`:

```md
---
title: My project — what it does
headline: One-line promise shown at the top of the case study
summary: Two sentences for the project card.
description: What the project is, for Miso and as the default search description.
seoTitle: Search title    # optional; replaces title in search results and share previews
seoDescription: ...      # optional; use when description is over about 155 characters
status: Live            # Live · Open source · In progress · At Grabbit · SaaS product
date: 2026-11-01
order: 6                # lower shows first
types: [ai-engineering] # ai-engineering and/or full-stack
tags: [agents, rag]     # must exist in content/tags.yaml
stack: [Python, LangGraph, Groq]
product: false          # true puts it under the Products tab
caseStudy: true         # false hides "How it works"
links:
  demo: https://...
  github: https://github.com/...
media:                  # optional: put files in public/media/
  video: /media/my-project.mp4
  poster: /media/my-project.jpg
  alt: What the video shows
---

## The problem
...
```

Turn a GIF into a small MP4 for the card:

```bash
ffmpeg -i demo.gif -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" public/media/my-project.mp4
ffmpeg -i demo.gif -vframes 1 public/media/my-project.jpg
```

Interactive diagrams: write `<!-- widget:name -->` on its own line in the Markdown and register the component in `components/widgets/Widgets.tsx`.

### Add a post

Create `content/posts/my-post.md` with `title`, `description`, `date`, `tags` (use `ai-engineering` or `full-stack` so it appears under that filter) and optionally `project: <project-slug>` and `draft: true`.

## SEO

Per-page metadata and canonical URLs, Open Graph images, JSON-LD (WebSite, ProfilePage, Person, BlogPosting, SoftwareSourceCode, CreativeWork, BreadcrumbList), `sitemap.xml`, `robots.txt`, `rss.xml`, tag landing pages at `/projects/tag/<tag>`, and 301 redirects from the old Google Sites paths (`next.config.ts`).

## Deploy (Netlify)

1. Push this repo to GitHub.
2. Netlify → **Add new site → Import from Git** → pick the repo. Build settings come from `netlify.toml`.
3. Add `GROQ_API_KEY` and `PINECONE_API_KEY` under environment variables, then deploy.
4. **Domain management** → add `www.chiranjeevthomas.com` and follow Netlify's DNS instructions. Netlify issues the HTTPS certificate.
5. Submit `https://www.chiranjeevthomas.com/sitemap.xml` in Google Search Console.
