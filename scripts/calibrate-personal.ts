/**
 * Calibrates the write-time personal-details check on the labelled questions of the semantic cache
 * (evals/semantic-pairs.json). Run with `npm run calibrate:personal`; needs GROQ_API_KEY.
 *
 * - Originals are checked with their stored live answers (evals/calibration-answers.json), the way a cache
 *   write is checked. Probes are checked as questions alone.
 * - Ground truth: a question is personal when it says something about the asker (the Stripe, Ledgerly and Priya
 *   originals and the Stripe probe). Every other question is about Chiranjeev and must stay cacheable.
 * - Reports what the deterministic tier and the model each catch, the personal questions missed (leaks) and the
 *   neutral questions skipped (lost cache hits).
 *
 *   --out <file>   also write the report as Markdown
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

const PAIRS = path.join(process.cwd(), "evals", "semantic-pairs.json");
const ANSWERS = path.join(process.cwd(), "evals", "calibration-answers.json");
/** Questions that say something about the asker. Everything else in the set is about Chiranjeev. */
const ASKER = /^(I'm hiring at|I run a fintech|Hi, I'm Priya)/;
/** Groq's free tier: 8K tokens a minute per model. A check with a stored answer uses up to ~1.4K, without one ~400. */
const GAP_WITH_ANSWER_MS = 12_000;
const GAP_QUESTION_MS = 3_500;

type Item = { q: string; answer: string; personal: boolean; kind: "original" | "probe" };
type Row = Item & { tier: "contact-info" | "model" | "none"; outcome: string; ms: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { personalSkipReason } = await import("../lib/answer-store");
  const { isPersonal, VERIFIER_MODEL } = await import("../lib/verifier");
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY is needed");
  const pairs = JSON.parse(fs.readFileSync(PAIRS, "utf8")) as { originals: Array<{ q: string; probes: Array<{ q: string }> }> };
  const answers = JSON.parse(fs.readFileSync(ANSWERS, "utf8")) as Record<string, { answer: string }>;

  const items: Item[] = [];
  for (const o of pairs.originals) {
    items.push({ q: o.q, answer: answers[o.q]?.answer ?? "", personal: ASKER.test(o.q), kind: "original" });
    for (const p of o.probes) items.push({ q: p.q, answer: "", personal: ASKER.test(p.q), kind: "probe" });
  }

  const rows: Row[] = [];
  for (const [i, it] of items.entries()) {
    const hard = personalSkipReason(it.q);
    if (hard) { rows.push({ ...it, tier: "contact-info", outcome: "skip", ms: 0 }); continue; }
    let r = await isPersonal(it.q, it.answer, key);
    // A rate limit or a slow call is not a verdict: wait and ask once more, so the report measures the model.
    if (r.outcome !== "yes" && r.outcome !== "no") { await sleep(20_000); r = await isPersonal(it.q, it.answer, key); }
    rows.push({ ...it, tier: r.personal ? "model" : "none", outcome: r.outcome, ms: r.ms });
    process.stdout.write(`${i + 1}/${items.length} ${r.outcome} ${r.ms}ms\n`);
    await sleep(it.answer ? GAP_WITH_ANSWER_MS : GAP_QUESTION_MS);
  }

  const personal = rows.filter((r) => r.personal);
  const neutral = rows.filter((r) => !r.personal);
  const skipped = (r: Row) => r.tier !== "none";
  const leaks = personal.filter((r) => !skipped(r));
  const lost = neutral.filter(skipped);
  const unresolved = rows.filter((r) => r.tier === "model" && r.outcome !== "yes");
  const ms = rows.filter((r) => r.ms).map((r) => r.ms).sort((a, b) => a - b);
  const median = ms.length ? ms[Math.floor(ms.length / 2)] : 0;

  const report = [
    `# Personal-details check: calibration`,
    ``,
    `Model: \`${VERIFIER_MODEL}\`. Run ${new Date().toISOString().slice(0, 10)}, ${rows.length} questions from \`evals/semantic-pairs.json\` (originals with their stored answers, probes as questions alone).`,
    ``,
    `| | Questions | Not stored | Stored |`,
    `|---|---|---|---|`,
    `| About the asker (must not be stored) | ${personal.length} | ${personal.filter(skipped).length} | **${leaks.length}** (leaks) |`,
    `| About Chiranjeev (should be stored) | ${neutral.length} | **${lost.length}** (lost hits) | ${neutral.length - lost.length} |`,
    ``,
    `- Caught by the deterministic tier (contact details): ${rows.filter((r) => r.tier === "contact-info").length}. By the model: ${rows.filter((r) => r.tier === "model" && r.outcome === "yes").length}.`,
    `- Checks that failed and counted as personal (fail closed): ${unresolved.length}.`,
    `- Median model check: ${median} ms.`,
    ``,
    leaks.length ? `## Leaks\n\n${leaks.map((r) => `- ${r.kind}: "${r.q}"`).join("\n")}\n` : `No question about the asker would be stored.\n`,
    lost.length ? `## Neutral questions not stored\n\n${lost.map((r) => `- ${r.kind}: "${r.q}" (${r.tier}${r.tier === "model" ? `, ${r.outcome}` : ""})`).join("\n")}\n` : `Every neutral question would be stored.\n`,
  ].join("\n");
  console.log(`\n${report}`);
  const out = process.argv.indexOf("--out");
  if (out > 0 && process.argv[out + 1]) fs.writeFileSync(process.argv[out + 1], report);
  if (leaks.length) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
