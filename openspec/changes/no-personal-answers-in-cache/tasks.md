# Tasks

- [x] Evals first: two recruiters from two companies, contact details, an answer that addresses the asker, fail-closed paths, the budget, neutral first-person questions, the upgrade re-check, no question text in logs
- [x] `personalSkipReason` (contact details in the question) in `lib/answer-store.ts`
- [x] `isPersonal` and a shared JSON-verdict helper in `lib/verifier.ts`
- [x] `takePersonalCheck` budget (`CHAT_PERSONAL_DAILY_LIMIT`) in `lib/chat-limiter.ts`
- [x] Checked before every cache write and every upgrade in `app/api/chat/route.ts`
- [x] Live checks against the real model in `npm run eval:chat`
- [x] `npm run calibrate:personal` on the labelled questions (`evidence/calibration.md`)
- [x] A cold connection's first check took 2,008 ms locally (then ~150 ms), past the verifier's 2 s limit: the check now has its own 6 s limit and one retry on a failed call. (The preview's unstored neutral question that prompted the look was skipped by the existing not-covered rule, not by this check.)
- [x] Deploy preview: a recruiter's question is answered but not stored; a second recruiter misses; a neutral question is stored and a rewording hits; logs hold no question text
- [x] Production (deploy 6b168f88, 2026-12-07): recruiter 1 and recruiter 2 answered live and skipped as `personal/yes` (141 and 167 ms), neither stored, neither saw the other's details; a neutral question stored, then an exact hit (182 ms) and a semantic hit (0.96, verified, 448 ms); no log line holds question text
- [x] Case study updated (content/projects/miso-chat.md, cache-gates widget)
