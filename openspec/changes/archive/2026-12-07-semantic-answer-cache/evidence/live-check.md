# Live checks

## Deploy preview #8 (deploy 6b15dcd988bf92c93069ce34, 2026-12-06 22:10 UTC)

- **Build:** created namespace `qcache-preview-6b15dcd988bf92c93069ce34` (named after `DEPLOY_ID`).
  - 5 records: the stamp plus 4 seeded suggestion answers.
  - The stamp carries `publishedAt`, so the prune plugin ran in onSuccess.
- **Requests:** made with curl to `/api/chat`. "Lookup" is the cache-hit or cache-miss step's time, measured in the function (iad, functions in us-east-1). "Total" is client round trip from India.

| Question | Result | Lookup | Total |
|---|---|---|---|
| "How does InvoiceChaser keep a human in the loop?" (a suggestion, seeded) | `Cache hit · exact` (first call on the instance) | 271 ms | 1.46 s |
| "How does InvoiceChaser make sure a person approves each email?" | `Cache hit · semantic · 0.78 · verified` (seeded answer) | 732 ms (verifier 272 ms) | 2.11 s |
| "How does DevReferral keep a human in the loop?" | miss: 0.48 < 0.75; the agent ran | 523 ms | 2.18 s |
| "how does invoicechaser keep a human in the loop" | `Cache hit · exact` | 73 ms | 1.06 s |
| "Tell me about his RAG experience" | `Cache hit · semantic · 0.78 · verified` (seeded "What's his experience with RAG?") | 366 ms (verifier 247 ms) | 1.23 s |
| "What tech stack does InvoiceChaser use?" | miss: 0.66; the agent answered live and the answer was stored | 418 ms | 2.07 s |
| "Which technologies is InvoiceChaser built with?" (15 s later) | `Cache hit · semantic · 0.93 · verified`; replayed query shown as `search_portfolio("…", project: invoicechaser)` | 631 ms | 1.15 s |
| "How much does InvoiceChaser cost to run?" | miss: 0.74 < 0.75; the agent ran | 134 ms | 2.27 s |

**Function logs** (Netlify observability): one line per lookup, for example `[answer-cache] semantic-hit score=0.777 key=86b0ba695781 verify=247ms ms=366` and `[answer-cache] below-threshold score=0.655 key=a48e5ac55ee2 ms=418`. Hash keys only, no question text.

**Cold start:** the first cache call on a fresh instance took 271 ms, well inside the 1.5 s read timeout. The timeouts seen from the developer's machine (India to us-east-1) don't happen from Netlify.

## Production (deploy 6b15df52d867759351a00727, merge commit 0482396 of PR #8, published 2026-12-06 22:20 UTC)

- **Build:** created namespace `qcache-production-6b15df52d867759351a00727`, holding the stamp and 4 seeded suggestions. `publishedAt` was stamped by onSuccess.
- **Requests:** curl to `https://www.chiranjeevthomas.com/api/chat`.

| Question | Result | Lookup | Total |
|---|---|---|---|
| "How does he evaluate his AI agents?" | miss: 0.27; the agent answered and the answer was stored | 482 ms | 2.87 s |
| "How does he test his AI agents?" (15 s later) | `Cache hit · semantic · 0.82 · verified`; replayed query shown as `search_portfolio("…", project: agent-observability)` | 560 ms | 1.08 s |
| "How does he deploy his AI agents?" | miss: 0.68 < 0.75; the agent ran | 129 ms | 2.07 s |
| "How does he evaluate his AI agents" | `Cache hit · exact` | 52 ms | 0.93 s |
| "How does DevReferral keep a human in the loop?" | miss: 0.48; the agent ran | 232 ms | 2.01 s |
