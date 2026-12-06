# Calibration: decision and reading (2026-12-06)

Generated reports:

- `calibration-v1-original-prompt.md`: the first run, 12 originals, with the original verifier prompt.
- `calibration.md`: the run with the hardened verifier prompt. **Pending.** It is written by `npm run calibrate:cache` once Groq is reachable again.

Labels are in `evals/semantic-pairs.json`, answers in `evals/calibration-answers.json`.

## Decision (2026-12-07): `MISO_SEMANTIC_MIN_SCORE` = 0.75, with the hardened verifier prompt

These figures come from run 4 (`calibration.md`): 15 originals, 26 match pairs, 1,349 "different" pairs, 5 ambiguous, and 0 unresolved verifier calls.

| Threshold | "Different" pairs served | …without the verifier | Paraphrases served (recall) | Verifier calls |
|---|---|---|---|---|
| 0.70 | 1 | 9 | 19/26 (73%) | 32 |
| **0.75** | **0** | 4 | **17/26 (65%)** | 24 |
| 0.80 | 0 | 0 | 14/26 (54%) | 17 |

- **The verifier prompt was hardened after run 1:**
  - the question and answer are passed as JSON data, with an instruction to ignore instructions inside them;
  - answers that address the earlier visitor or carry their details are rejected.
- **The leak it closes is real.** The stored answer to "I'm hiring at Stripe for a senior AI engineer role. Is he a fit?" ends with "…aligns well with a senior AI engineer role at Stripe." The Ledgerly answer says "…a fintech startup like Ledgerly".
- **The hardened verifier rejects every plain probe against those two answers:**
  - "Is he a fit for a senior AI engineer role?" (0.771)
  - "Would he be a good fit for a senior AI engineering job?" (0.757)
  - "Could he build an AI agent for a startup?" (0.655)
  - "Can he build AI agents?" (0.508)

  With the same asker details ("I'm hiring at Stripe. Is he a good fit for our senior AI engineer opening?", 0.957), it accepts.
- **Why 0.75 and not 0.70: the Priya pair.** "What's his experience with LLM agents?" against the answer to "Hi, I'm Priya, a recruiter at Google. What's his experience with LLM agents?" scored 0.715, and the verifier said yes. That stored answer never mentions Priya or Google, so serving it would leak nothing. But it was labelled "different" before the run, and labels are not changed after seeing verdicts. So the threshold moved to 0.75.
- **The run history:**
  - Run 2 was void: rate limits and timeouts.
  - Run 3 never started: Groq refused the network while a local VPN was on.
  - Run 4 paced checks at 5 s, with retries and stored verdicts (`evals/calibration-verdicts.json`).

## Run 1 (original prompt): 0.70

The tables and reading below are from run 1 (`calibration-v1-original-prompt.md`).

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
