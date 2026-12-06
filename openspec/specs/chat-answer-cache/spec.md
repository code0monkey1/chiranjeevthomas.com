# chat-answer-cache Specification

## Purpose
Lets Miso serve previously computed answers instantly and without spending model or search quota, while guaranteeing a cached answer is never staler than the content, prompt, code and model it was produced from.

## Requirements

### Requirement: Suggested questions answer instantly from build-time answers
Each deploy SHALL ship a precomputed answer for every suggested question shown in the chat. Asking a suggested question SHALL show its precomputed answer without a request to the chat API, whether or not the conversation has earlier turns.

#### Scenario: Bubble clicked on a fresh chat
- **WHEN** a visitor clicks a suggestion bubble and a precomputed answer exists for it
- **THEN** the answer and its sources appear without a network request to the chat API

#### Scenario: Bubble clicked mid-conversation
- **WHEN** a visitor has already asked other questions and then clicks a suggestion bubble that has a precomputed answer
- **THEN** the precomputed answer is shown, the same as on a fresh chat

#### Scenario: No precomputed answer for a suggestion
- **WHEN** a visitor clicks a suggestion bubble whose answer could not be precomputed in this build
- **THEN** the question is answered by the live agent exactly as it was before this change

### Requirement: Build-time answers are regenerated on every build
Each build SHALL compute its suggested answers against that build's own content and namespace, after the content has been synced to the search index. A precomputed answer SHALL NOT be carried over from an earlier build.

#### Scenario: Content edited and redeployed
- **WHEN** a project page is edited and the site is rebuilt and deployed
- **THEN** the suggested answers in the new deploy come from an agent run over the edited content

#### Scenario: Precompute fails during build
- **WHEN** the model is unavailable or no model key is configured during the build
- **THEN** the build succeeds, ships no precomputed answer for the affected suggestions, and logs a warning

### Requirement: Only trustworthy answers are cached
An answer SHALL be cached (at build time or at runtime) only if it came from the live agent, is grounded, cites at least one source, and does not say the portfolio lacks the information. Answers from the primary model and from the fallback model are both eligible, and each cached entry SHALL record which model wrote it. Retrieval-only answers and error fallbacks SHALL NOT be cached.

#### Scenario: Grounded live answer
- **WHEN** the primary model answers with at least one cited source and the answer is grounded
- **THEN** the answer is eligible for caching

#### Scenario: Rate-limited minute uses the fallback model
- **WHEN** a grounded, cited answer was produced after falling back to the secondary model
- **THEN** it is shown to the visitor and cached, recorded as written by the fallback model

#### Scenario: Not-covered or ungrounded answer
- **WHEN** the answer says the portfolio does not cover the question, or has no sources
- **THEN** it is not cached

### Requirement: Typed first-turn questions are served from a shared runtime cache
A typed question asked with no earlier conversation turns SHALL be answered from the runtime cache when a valid entry exists, for every visitor and every server instance. An entry is valid for a question when it was stored for the same question after normalisation (an exact hit), or when it was stored for a similar question and passes every check for a semantic hit. Questions asked with earlier turns SHALL NOT be read from or written to the runtime cache.

#### Scenario: Repeat of a cached question
- **WHEN** a visitor asks, as the first question of a chat, a question that an earlier visitor's first question already answered and that answer was cached
- **THEN** the cached answer is returned without calling the model or the search index

#### Scenario: Trivially different wording
- **WHEN** the question differs from a cached one only in letter case, surrounding or repeated whitespace, or trailing punctuation
- **THEN** it is treated as the same question, and served as an exact hit without a verifier call

#### Scenario: Same meaning, different wording
- **WHEN** the question is worded differently from a cached one but asks the same thing, and the cached answer passes the semantic checks
- **THEN** the cached answer is returned without an agent run or a search of the portfolio

#### Scenario: Follow-up question
- **WHEN** a question is asked with earlier turns in the conversation
- **THEN** the live agent answers it, and the answer is neither read from nor written to the runtime cache

### Requirement: Runtime cache entries are scoped to the deploy that wrote them
A runtime-cache entry SHALL be served only by the deploy that wrote it, or, for seeded suggestion answers, the deploy whose build seeded it. Every new deploy, previews included, SHALL start with a runtime cache holding only its own seeded suggestion answers. Publishing a different deploy, including a rollback, SHALL serve only that deploy's own entries. Each deploy's entries SHALL live in a namespace named after the deploy. After a deploy is published, the namespaces of the live deploy and the four most recently published deploys in the same environment SHALL be kept and older ones deleted. A deploy whose namespace was deleted SHALL answer live.

#### Scenario: Any new deploy
- **WHEN** a new deploy is published, even one that changes only styling
- **THEN** no answer cached by an earlier deploy is served by it

#### Scenario: Model changed through configuration
- **WHEN** the configured model is changed and the site is redeployed so the change takes effect
- **THEN** no answer cached under the previous model is served

#### Scenario: Deploy preview
- **WHEN** a deploy preview caches an answer over its own edited content
- **THEN** production and other previews never serve that answer

#### Scenario: Rollback to an earlier deploy
- **WHEN** an earlier deploy is published again
- **THEN** it serves only answers that it cached itself, or none if its namespace was pruned

### Requirement: Cache hits are shown honestly in the agent trace
A cached answer SHALL show a trace step that says the answer came from the cache, which cache (build-time or runtime), how it matched (same question, or a similar question) and how long the lookup took. A semantic hit SHALL also show the similarity and which model verified the answer. Any steps from the original run SHALL be labelled as coming from that earlier run. When the agent runs after a runtime-cache lookup, the trace SHALL say why no cached answer was used.

#### Scenario: Build-time answer shown
- **WHEN** a suggested question is answered from its precomputed answer
- **THEN** the trace begins with a cache-hit step naming the build-time cache, followed by the original run's steps labelled as the earlier run

#### Scenario: Runtime cache hit
- **WHEN** a typed question is answered from the runtime cache by the same question
- **THEN** the trace shows an exact cache-hit step with the lookup time

#### Scenario: Semantic runtime hit
- **WHEN** a typed question is answered from the runtime cache by a similar question
- **THEN** the trace shows a semantic cache-hit step with the similarity, the verifying model and the lookup time, says a similar question was answered, and hides the search queries the original run wrote for the earlier visitor's question

#### Scenario: Similar answer rejected
- **WHEN** a similar cached question was found but its answer was not served
- **THEN** the trace's cache-miss step says why, for example that the verifier found the answer doesn't fit, or that it names a different project

### Requirement: Cache hits do not count against chat rate limits
An answer served from either cache SHALL NOT count against the per-visitor or global daily chat limits.

#### Scenario: Visitor at the daily limit asks a cached question
- **WHEN** a visitor who has reached the daily limit asks a question with a valid cached answer
- **THEN** the cached answer is returned instead of a rate-limit error

### Requirement: Cache failures degrade to live answers
If the runtime cache is unavailable, or a cache read, search, embedding, verification or write fails, the chat SHALL answer through the live agent with no visible error. A cache failure SHALL NOT fail a request. The whole semantic lookup SHALL finish within a time limit, or the question is answered live.

#### Scenario: Cache store unreachable
- **WHEN** the runtime cache cannot be reached, for example in local development
- **THEN** the question is answered live, the same as before this change

#### Scenario: Semantic lookup too slow
- **WHEN** embedding, searching or verifying takes longer than the time limit
- **THEN** the agent answers live

#### Scenario: Question can't be embedded
- **WHEN** the question's embedding fails
- **THEN** the agent answers live, and that answer is not stored

### Requirement: Visitors' raw questions are not stored
The runtime cache SHALL key answers by a hash of the normalised question, and no key or stored field SHALL hold the visitor's question text. To find similar questions, an entry SHALL store an embedding derived from the normalised question and the slugs of the portfolio entities it named, from a fixed vocabulary. The embedding is derived data, not text; it is deleted with its deploy's namespace. The stored trace MAY keep the search queries the model wrote, so a replayed trace stays faithful to the original run.

#### Scenario: Inspecting stored entries
- **WHEN** an operator lists the runtime cache's records and reads one
- **THEN** the id contains only a hash of the normalised question, the metadata holds the answer, the model, timestamps, the source and entity slugs, and no field is the visitor's question

### Requirement: Answers from a degraded search are not cached
An answer SHALL NOT be cached, at build time or at runtime, unless meaning search ran without error and returned at least one match during that answer's run. This applies even when the answer is grounded and cited.

#### Scenario: Pinecone unavailable
- **WHEN** an answer is produced while Pinecone errors and search falls back to keywords
- **THEN** the answer is shown but not cached

#### Scenario: Deploy rolled back past vector retention
- **WHEN** a rolled-back deploy whose namespace was pruned answers a question from keyword search
- **THEN** the answer is shown but not written to that deploy's runtime cache

#### Scenario: Healthy search
- **WHEN** meaning search returned matches and the answer meets every other caching rule
- **THEN** the answer is cached as before

### Requirement: Fallback-model cache entries are upgraded to primary-model answers
A runtime-cache entry written by the fallback model SHALL be served on a hit and then replaced in the background by a primary-model answer when one can be produced. A primary-model entry SHALL NOT be replaced by a fallback-model answer. Background upgrades SHALL be throttled per question and SHALL NOT count against the visitor's own daily limit.

#### Scenario: Repeat question after a rate-limited first answer
- **WHEN** a visitor's first question matches a cached entry written by the fallback model
- **THEN** the cached answer is returned at once as a cache hit, without waiting on the model

#### Scenario: Upgrade succeeds
- **WHEN** a fallback-model entry is hit, its upgrade cooldown has passed, and the primary model then produces a cacheable answer
- **THEN** later hits for that question serve the primary-model answer

#### Scenario: Upgrade still rate-limited
- **WHEN** the background upgrade run also falls back or produces an answer that cannot be cached
- **THEN** the existing entry is kept and no further upgrade is attempted for that question until the cooldown passes again

#### Scenario: Concurrent misses race to write
- **WHEN** a primary-model entry already exists for a question and a fallback-model answer for the same question finishes later
- **THEN** the primary-model entry is kept

### Requirement: Skipped cache writes are diagnosable
When a first-turn live answer is not written to the runtime cache, the server SHALL log the reason, for example: the fallback model with a primary entry already stored, not grounded, no sources, not covered, degraded meaning search, no embedding, or too large to store. Every runtime-cache lookup SHALL log its outcome (exact hit, semantic hit, or why there was no hit) with the similarity when one was measured. No log line SHALL include the visitor's question text.

#### Scenario: Answer rejected by the cache rules
- **WHEN** a first-turn answer fails the caching rules
- **THEN** the function log has one line naming the failed rule and the question's hash key, and no question text

#### Scenario: Lookup outcome
- **WHEN** a first-turn question is looked up in the runtime cache
- **THEN** the function log has one line naming the outcome, the best similarity if any, and the question's hash key, and no question text

### Requirement: Semantic matches are served only after verification
A cached answer stored for a different question SHALL be served only when its question's similarity is at least the calibrated threshold, it names exactly the same portfolio entities (projects and companies) as the new question, and a verifier model, given the new question and the cached answer as data, confirms the answer fully answers the question and carries no details about the earlier visitor. Any verifier error, timeout or unreadable reply SHALL count as a rejection.

#### Scenario: Paraphrase verified
- **WHEN** a first question is a paraphrase of a cached one, names the same entities, and the verifier confirms the cached answer fits
- **THEN** the cached answer is returned with no agent run and no search

#### Scenario: Same words, different project
- **WHEN** a first question matches a cached one closely but names a different project or company
- **THEN** the verifier is not asked, and the agent answers live

#### Scenario: Verifier says the answer doesn't fit
- **WHEN** the verifier finds that a similar question's cached answer doesn't fully answer the new question
- **THEN** the agent answers live, and that answer is cached under its own question

#### Scenario: Cached answer written for someone else's context
- **WHEN** a similar question's cached answer addresses the earlier visitor or mentions details about them (their name, company, team, job opening or project) that the new question doesn't state
- **THEN** it is not served, and the agent answers live

#### Scenario: Verifier unavailable
- **WHEN** the verifier call fails, is rate-limited or times out
- **THEN** the agent answers live

#### Scenario: Too different
- **WHEN** the closest cached question is below the similarity threshold
- **THEN** the verifier is not asked, and the agent answers live

### Requirement: Semantic hits leave the cache unchanged
A semantic hit SHALL NOT be written to the cache under the new question, SHALL NOT trigger a background upgrade of the entry it served, and SHALL NOT count against the visitor's daily limit.

#### Scenario: Paraphrase served
- **WHEN** a paraphrase is answered from a similar question's cached answer
- **THEN** nothing is written to the cache and no upgrade run starts, even if the entry was written by the fallback model

#### Scenario: Visitor near the limit
- **WHEN** a visitor with questions left gets a semantic hit
- **THEN** the hit does not use up one of their questions

### Requirement: Semantic matching has its own budget
Verifier calls SHALL draw on their own daily budget, separate from visitors' questions and background upgrades. When the budget is spent, similar questions SHALL NOT be checked. A visitor who has reached their daily limit SHALL still get exact hits but SHALL NOT trigger a verifier call. Semantic matching SHALL be switchable off by configuration without turning off exact hits.

#### Scenario: Budget spent
- **WHEN** the verifier budget for the day is used up and a paraphrase of a cached question is asked
- **THEN** no verifier call is made, and the agent answers live

#### Scenario: Visitor at the daily limit
- **WHEN** a visitor at their daily limit asks a paraphrase of a cached question
- **THEN** no verifier call is made, and the visitor gets the usual rate-limit response

#### Scenario: Semantic matching switched off
- **WHEN** semantic matching is turned off by configuration
- **THEN** exact hits are still served, and paraphrases are answered live without a search of the cache

### Requirement: Suggestion answers are seeded into the runtime cache
Each build SHALL write the suggestion answers it precomputed into its deploy's runtime cache, with their questions' embeddings, so a typed question that means the same as a suggestion can be answered from it after verification. A seeded entry's trace SHALL say it was precomputed for the deploy.

#### Scenario: Suggestion typed in other words
- **WHEN** a visitor types, as a first question, a paraphrase of a suggestion whose answer was precomputed
- **THEN** after verification the precomputed answer is returned, and the trace says it was precomputed for this deploy

#### Scenario: Seeding fails during build
- **WHEN** the cache index can't be reached during the build
- **THEN** the build succeeds, logs a warning, and the deploy's runtime cache starts empty
