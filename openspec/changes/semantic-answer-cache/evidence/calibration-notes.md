# Calibration: decision and reading (2026-12-06)

Generated reports:

- `calibration-v1-original-prompt.md`: the first run, 12 originals, with the original verifier prompt.
- `calibration.md`: the run with the hardened verifier prompt. **Pending.** It is written by `npm run calibrate:cache` once Groq is reachable again.

Labels are in `evals/semantic-pairs.json`, answers in `evals/calibration-answers.json`.

## Status (2026-12-06, evening)

- **The verifier prompt was hardened after run 1:**
  - the question and answer are passed as JSON data;
  - answers that address an earlier visitor or carry their details are rejected.
- **3 originals that carry asker details were added**, with their plain versions as "different" probes:
  - a hiring manager at Stripe;
  - a startup called Ledgerly;
  - a recruiter named Priya.
- **The leak is real.** The stored answer to "I'm hiring at Stripe for a senior AI engineer role. Is he a fit?" ends with "This background aligns well with a senior AI engineer role at Stripe."
- **Run 2 is void.** Its verifier calls hit Groq rate limits and timeouts, including all 7 asker-detail pairs.
- **Run 3 was stopped before it started.** Groq began refusing every request from this machine's network: 403 "Access denied. Please check your network settings." The egress was via Amsterdam, which looks like a VPN.
- **To resume,** the calibration now paces checks at 5 s, retries rate limits and timeouts, and stores verdicts (`evals/calibration-verdicts.json`) so a rerun only asks what's missing.
- **The 0.70 decision below holds for the original prompt only.** It must be confirmed for the hardened prompt before the PR.

## Decision: `MISO_SEMANTIC_MIN_SCORE` = 0.70

| Threshold | "Different" pairs served | …without the verifier | Paraphrases served (recall) | Verifier calls (of 984 pairs) |
|---|---|---|---|---|
| 0.65 | 2 | 14 | 20/25 (80%) | 36 |
| **0.70** | **0** | 2 | **18/25 (72%)** | 22 |
| 0.75 | 0 | 1 | 16/25 (64%) | 18 |

0.70 is the lowest threshold that meets the gate (no "different" pair served), using the labels as written before the run. Nothing was relabelled after seeing results.

## What each layer contributes

- **The entity guard** removes all cross-project pairs before any LLM call. Of 984 pairs, only 87 had similarity ≥ 0.45 and the same entities. The embedding already separates entity swaps well: "What stack did InvoiceChaser use?" vs "…Grabbit…" scored 0.28 in Phase 0.
- **The verifier** catches near misses the embedding scores highly:
  - "Where did he work before his current job?" vs "Where does he work now?" (0.779): rejected.
  - "How much does InvoiceChaser cost to run?" vs "What tech stack does InvoiceChaser use?" (0.732): rejected.
  - "How does he deploy his AI agents?" vs "How does he evaluate his AI agents?" (0.690): rejected.

  Without the verifier, 0.70 would serve 2 wrong answers, and 0.65 would serve 14.
- **The threshold** limits verifier calls. At 0.70, about 2% of question pairs reach the verifier.

## The verifier's 9 "yes" answers on "different" pairs (all below 0.66 similarity, none served at 0.70)

Reading the stored answers shows the verifier judged the answer's content, which is what it is asked to do. Most of these answers do contain what was asked:

- **"How many users does Grabbit have?"** (0.640) against the Grabbit answer: the answer says it "serves a catalogue of over 14 000 users".
- **"Where does he live?"** (0.530) against "Where does he work now?": the answer says "currently based in Bengaluru, India".
- **Seven InvoiceChaser pairs** cross "keep a human in the loop" and "resume a paused run":
  - The human-in-the-loop answer explains that a paused run "resumes only after a POST to /api/invoices/{id}/resume once a human has approved the draft".
  - The resume answer explains the approval pause.
  - The two answers overlap by design.

These were labelled "different" automatically: every probe counts as "different" against every other original. That rule is strict on purpose, and it is why the gate uses it.

## What it misses

- **Paraphrases below the threshold go to the agent.** That is correct, only slower. Examples:
  - "Which LLM features has he put into production?" scored 0.583 against "What has he shipped with LLMs in production?"
  - "What's his approach to agent evals?" scored 0.618 against "How does he evaluate his AI agents?"
- **The embedding doesn't expand acronyms or generalise nouns:**
  - "Has he built retrieval-augmented generation systems?" scored 0.143 against "What's his experience with RAG?".
  - "Does Chiranjeev have a pet?" scored 0.357 against "Does he have a cat?".

## Verifier latency

Median 138 ms, p90 313 ms over 87 calls, measured from the developer's machine. Netlify's function region is closer to Groq.
