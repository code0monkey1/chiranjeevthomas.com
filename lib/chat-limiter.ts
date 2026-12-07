/**
 * The chat route's daily limits. Best effort: counters live in this function instance's memory and reset
 * on cold starts. Kept out of the route file because a Next route may only export its handlers.
 */
const DAILY_LIMIT = () => Number(process.env.CHAT_DAILY_LIMIT || 30);
/** Ceiling across all visitors (per function instance), so one abuser can't burn the free Groq/Pinecone quota. */
const GLOBAL_DAILY_LIMIT = () => Number(process.env.CHAT_GLOBAL_DAILY_LIMIT || 500);
/** Background upgrade runs per instance per day, separate from visitor questions. */
const UPGRADE_DAILY_LIMIT = () => Number(process.env.CHAT_UPGRADE_DAILY_LIMIT || 50);
/** Semantic-cache verifier calls per instance per day, separate from visitor questions and upgrades. */
const VERIFY_DAILY_LIMIT = () => Number(process.env.CHAT_VERIFY_DAILY_LIMIT || 200);
/** Write-time personal-details checks per instance per day (lib/verifier.ts isPersonal), separate from the rest. */
const PERSONAL_DAILY_LIMIT = () => Number(process.env.CHAT_PERSONAL_DAILY_LIMIT || 300);
const MAX_TRACKED_IPS = 5000;

let today = "";
let total = 0;
let upgrades = 0;
let verifies = 0;
let personalChecks = 0;
const hits = new Map<string, number>();

function rollDay() {
  const day = new Date().toISOString().slice(0, 10);
  if (day !== today) { today = day; total = 0; upgrades = 0; verifies = 0; personalChecks = 0; hits.clear(); } // drop yesterday's counters
}

/** Counts one visitor question; true when the visitor or the instance is over its limit. */
export function limited(ip: string): boolean {
  rollDay();
  if (total >= GLOBAL_DAILY_LIMIT()) return true;
  if (!hits.has(ip) && hits.size >= MAX_TRACKED_IPS) hits.delete(hits.keys().next().value!); // bounded memory
  const n = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, n);
  if (n > DAILY_LIMIT()) return true;
  total += 1;
  return false;
}

/**
 * Whether this visitor (or the instance) is already over the daily limit, without counting a question.
 * A visitor at their limit still gets same-wording cache hits, but not semantic ones: those cost a verifier call.
 */
export function overLimit(ip: string): boolean {
  rollDay();
  return total >= GLOBAL_DAILY_LIMIT() || (hits.get(ip) ?? 0) >= DAILY_LIMIT();
}

/**
 * Semantic-cache checks get their own daily budget, so near-miss questions can't spend the visitors' quota
 * (or, by repetition, Groq's). False once the budget is spent.
 */
export function takeVerify(): boolean {
  rollDay();
  if (verifies >= VERIFY_DAILY_LIMIT()) return false;
  verifies += 1;
  return true;
}

/**
 * Checks that an answer carries no visitor details before it is stored. Their own budget, so they never spend
 * visitor quota. Bounded anyway by agent runs (one check per cacheable answer). False once spent: the answer is
 * then not stored, rather than stored unchecked.
 */
export function takePersonalCheck(): boolean {
  rollDay();
  if (personalChecks >= PERSONAL_DAILY_LIMIT()) return false;
  personalChecks += 1;
  return true;
}

/**
 * Background upgrades get their own small daily budget, so free cache hits can never use up the visitors'
 * shared quota. No visitor pays for them. False once the budget is spent, or the visitor ceiling is already reached.
 */
export function takeUpgrade(): boolean {
  rollDay();
  if (total >= GLOBAL_DAILY_LIMIT() || upgrades >= UPGRADE_DAILY_LIMIT()) return false;
  upgrades += 1;
  return true;
}

/** Evals only: forget all counters. */
export function resetLimiter() { today = ""; total = 0; upgrades = 0; verifies = 0; personalChecks = 0; hits.clear(); }
