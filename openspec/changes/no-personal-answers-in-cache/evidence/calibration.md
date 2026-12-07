# Personal-details check: calibration

Model: `qwen/qwen3.8-27b`. Run 2026-12-07, 93 questions from `evals/semantic-pairs.json` (originals with their stored answers, probes as questions alone).

| | Questions | Not stored | Stored |
|---|---|---|---|
| About the asker (must not be stored) | 4 | 4 | **0** (leaks) |
| About Chiranjeev (should be stored) | 89 | **0** (lost hits) | 89 |

- Caught by the deterministic tier (contact details): 0. By the model: 4.
- Checks that failed and counted as personal (fail closed): 0.
- Median model check: 168 ms.

No question about the asker would be stored.

Every neutral question would be stored.
