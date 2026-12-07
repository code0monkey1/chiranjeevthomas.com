# Keep visitors' personal details out of the shared answer cache

## Why

Miso's semantic cache is shared by every visitor of a deploy. It stores no question text, but it stores the
agent's whole answer, and answers often repeat what the visitor said about themselves ("Priya, he'd suit the
senior AI role you're hiring for at Google"). A semantic hit serves that answer to a different visitor who asked
something similar.

Until now only read-time gates stood in the way, and for this case only one of them helps:
- The entity guard knows the portfolio's own names, not a visitor's: "Google" and "Priya" tag as nothing, so two
  recruiters' questions count as naming the same entities.
- That leaves the verifier's rule against details about an earlier visitor: one LLM judgement, repeated on every
  lookup that reaches it.
- Calibration never put that rule to the test: the Priya pair scored 0.715 and never reached the verifier.

## What changes

- **Answers about the visitor are never stored.** Before a live answer is written to the cache, it is checked:
  - A question with an email address, phone number or link is skipped outright (`personalSkipReason`,
    `lib/answer-store.ts`).
  - Anything else is judged by the verifier's small model with its own prompt (`isPersonal`, `lib/verifier.ts`):
    does the question or the answer carry details about the visitor or their organisation?
  - It fails closed: no key, no budget, a timeout, an error or an unclear reply all mean "don't store".
- **Background upgrades** re-check the new answer before replacing an entry.
- **A budget of its own**, `CHAT_PERSONAL_DAILY_LIMIT` (300 per instance per day).
- The read-time verifier rule stays, as a second line of defence for entries stored before this change.

No broad patterns ("I'm…", "hiring", "our team"): they would skip common neutral questions ("I'm curious what
stack…") and lose cache hits. A wrong "personal" costs one future cache hit; a wrong "not personal" leaks a
visitor's details, so the check leans towards not storing.

## Impact

- **Time:** none for the visitor: writes already run after the response.
- **Cost:** one small Groq call (about 150 ms) per cacheable live answer, on the verifier model's own rate limits.
- **Storage:** no new state except an in-memory counter; fewer records in Pinecone.
- **Hit rate:** only questions about the asker stop seeding the cache. Measured in `evidence/calibration.md`.
- **Existing entries** written before this change stay until their namespace is pruned (the live deploy and the 4
  most recently published are kept). The next production deploy starts a fresh namespace.
