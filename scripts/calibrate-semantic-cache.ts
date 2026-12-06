/**
 * Calibrates the semantic answer cache on labelled question pairs (evals/semantic-pairs.json). Run with
 * `npm run calibrate:cache`; needs GROQ_API_KEY and PINECONE_API_KEY.
 *
 * 1. Gets an answer for every original question from the live agent, stored in evals/calibration-answers.json
 *    so later runs reuse them (pass --refresh to regenerate). Verifier verdicts are stored too
 *    (evals/calibration-verdicts.json, keyed by model, prompt, question and answer).
 * 2. Embeds every question the way the cache does, and scores every probe against every original (a probe
 *    against another original's answer counts as "different").
 * 3. Runs the real entity guard and the real verifier on every pair that could reach it.
 * 4. Sweeps the similarity threshold. The gate: no "different" pair may be served at the chosen threshold.
 *
 *   --out <file>   also write the report as Markdown
 *   --refresh      regenerate the stored answers
 */
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

const PAIRS = path.join(process.cwd(), "evals", "semantic-pairs.json");
const ANSWERS = path.join(process.cwd(), "evals", "calibration-answers.json");
/** Pairs below this similarity are never verified: lower than any threshold worth considering. */
const FLOOR = 0.45;
const THRESHOLDS = [0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9];
/** Groq's free tier: 8K tokens a minute per model. An agent answer uses a few thousand; a check about 450. */
const AGENT_GAP_MS = 25_000;
const VERIFY_GAP_MS = 5_000;
/** Verdicts already obtained, keyed by model, prompt, question and answer, so a rerun only asks what changed. */
const VERDICTS = path.join(process.cwd(), "evals", "calibration-verdicts.json");

type Label = "match" | "different" | "ambiguous";
type Probe = { q: string; label: Label; why?: string; also?: Record<string, { label: Label; why?: string }> };
type Pairs = { originals: Array<{ q: string; probes: Probe[] }> };
type Stored = Record<string, { answer: string; model: string | null; cacheSkip: string | null; createdAt: string }>;
type Row = { original: string; probe: string; label: Label; why?: string; own: boolean; score: number; guard: boolean; verdict?: string; verifyMs?: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cos = (a: number[], b: number[]) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2; } return d / Math.sqrt(x * y); };

async function main() {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey || !process.env.PINECONE_API_KEY) throw new Error("needs GROQ_API_KEY and PINECONE_API_KEY");
  const args = process.argv.slice(2);
  const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
  const { runAgent, MODEL } = await import("../lib/agent");
  const { cacheSkipReason } = await import("../lib/answer-store");
  const { normalizeQuestion } = await import("../lib/answer-cache");
  const { embedQuestions } = await import("../lib/semantic-cache");
  const { entityTags, sameEntities } = await import("../lib/entities");
  const { verifyCachedAnswer, VERIFIER_MODEL, VERIFIER_PROMPT } = await import("../lib/verifier");

  const pairs: Pairs = JSON.parse(fs.readFileSync(PAIRS, "utf8"));
  let stored: Stored = {};
  if (!args.includes("--refresh")) try { stored = JSON.parse(fs.readFileSync(ANSWERS, "utf8")); } catch { /* first run */ }

  // 1. Answers for the originals, from the live agent, saved as they arrive.
  let ran = 0;
  for (const { q } of pairs.originals) {
    if (stored[q]) continue;
    if (ran++) await sleep(AGENT_GAP_MS);
    const r = await runAgent(q, [], groqKey);
    stored[q] = { answer: r.answer, model: r.model, cacheSkip: cacheSkipReason(r), createdAt: new Date().toISOString() };
    fs.writeFileSync(ANSWERS, JSON.stringify(stored, null, 2) + "\n");
    console.log(`answer ${q} → ${stored[q].cacheSkip ?? "cacheable"} (${r.model})`);
  }
  const originals = pairs.originals.filter(({ q }) => {
    if (!stored[q].cacheSkip) return true;
    console.warn(`skipping original "${q}": its answer could not be cached (${stored[q].cacheSkip})`);
    return false;
  });

  // 2. Embeddings, like the cache: normalised questions, "query" on both sides.
  const texts = [...new Set([...originals.map((o) => o.q), ...originals.flatMap((o) => o.probes.map((p) => p.q))])];
  const vectors = new Map<string, number[]>();
  for (let i = 0; i < texts.length; i += 90) {
    const batch = texts.slice(i, i + 90);
    (await embedQuestions(batch.map(normalizeQuestion))).forEach((v, j) => vectors.set(batch[j], v));
  }

  // 3. Every probe (and every original) against every original.
  const rows: Row[] = [];
  for (const o of originals) {
    const probes = [
      ...originals.flatMap((x) => x.probes.map((p) => ({ ...p, own: x.q === o.q }))),
      ...originals.filter((x) => x.q !== o.q).map((x): Probe & { own: boolean } => ({ q: x.q, label: "different", why: "another original", own: false })),
    ];
    for (const p of probes) {
      // Against its own original a probe has its label; against another original it is "different", unless the
      // probe names that original in `also` (a near-paraphrase of another original, labelled by meaning).
      const also = p.own ? undefined : p.also?.[o.q];
      const label: Label = p.own ? p.label : also?.label ?? "different";
      const why = p.own ? p.why : also?.why ?? (p.why === "another original" ? p.why : "another original's answer");
      rows.push({ original: o.q, probe: p.q, label, why, own: p.own || !!also, score: cos(vectors.get(p.q)!, vectors.get(o.q)!), guard: sameEntities(entityTags(p.q), entityTags(o.q)) });
    }
  }
  const toVerify = rows.filter((r) => r.score >= FLOOR && r.guard);
  console.log(`\n${rows.length} pairs; ${toVerify.length} reach the verifier (similarity ≥ ${FLOOR} and same entities)`);
  let verdicts: Record<string, { verdict: string; ms: number }> = {};
  try { verdicts = JSON.parse(fs.readFileSync(VERDICTS, "utf8")); } catch { /* first run */ }
  const verdictKey = (r: Row) => createHash("sha256").update([VERIFIER_MODEL, VERIFIER_PROMPT, r.probe, stored[r.original].answer].join("\n\u0000")).digest("hex").slice(0, 24);
  let asked = 0;
  for (const [i, r] of toVerify.entries()) {
    const known = verdicts[verdictKey(r)];
    if (known) { r.verdict = known.verdict; r.verifyMs = known.ms; continue; }
    if (asked++) await sleep(VERIFY_GAP_MS);
    let v = await verifyCachedAnswer(r.probe, stored[r.original].answer, groqKey);
    // Rate limits and timeouts say nothing about the pair: wait and ask again (production treats them as "no").
    for (let tries = 0; !["yes", "no"].includes(v.outcome) && tries < 4; tries++) { await sleep(20_000); v = await verifyCachedAnswer(r.probe, stored[r.original].answer, groqKey); }
    r.verdict = v.outcome;
    r.verifyMs = v.ms;
    if (v.outcome === "yes" || v.outcome === "no") { verdicts[verdictKey(r)] = { verdict: v.outcome, ms: v.ms }; fs.writeFileSync(VERDICTS, JSON.stringify(verdicts, null, 1) + "\n"); }
    if ((i + 1) % 10 === 0) console.log(`  verified ${i + 1}/${toVerify.length} (${asked} asked, the rest known)`);
  }
  const unresolved = toVerify.filter((r) => r.verdict !== "yes" && r.verdict !== "no");

  // 4. The sweep.
  const served = (r: Row, t: number) => r.score >= t && r.guard && r.verdict === "yes";
  const matches = rows.filter((r) => r.label === "match");
  const lines: string[] = [];
  const say = (s = "") => { lines.push(s); console.log(s); };
  say(`# Semantic cache calibration (${new Date().toISOString().slice(0, 10)})`);
  say();
  say(`Embeddings: Pinecone llama-text-embed-v2 (query/query). Verifier: ${VERIFIER_MODEL}. Answers: live agent (${MODEL} or fallback), stored in evals/calibration-answers.json.`);
  say(`${originals.length} cached originals, ${matches.length} match pairs, ${rows.filter((r) => r.label === "different").length} different pairs (${rows.filter((r) => r.label === "different" && r.own).length} hand-labelled near misses, the rest cross pairs), ${rows.filter((r) => r.label === "ambiguous").length} ambiguous.`);
  say();
  say("| Threshold | Served wrongly (different) | Served wrongly without the verifier | Recall (match pairs served) | Ambiguous served | Verifier calls |");
  say("|---|---|---|---|---|---|");
  for (const t of THRESHOLDS) {
    const fp = rows.filter((r) => r.label === "different" && served(r, t)).length;
    const fpNoVerifier = rows.filter((r) => r.label === "different" && r.score >= t && r.guard).length;
    const tp = matches.filter((r) => served(r, t)).length;
    const amb = rows.filter((r) => r.label === "ambiguous" && served(r, t)).length;
    const calls = rows.filter((r) => r.score >= t && r.guard).length;
    say(`| ${t.toFixed(2)} | ${fp} | ${fpNoVerifier} | ${tp}/${matches.length} (${Math.round((100 * tp) / matches.length)}%) | ${amb} | ${calls} |`);
  }
  say(`\nUnresolved verifier calls (rate limit, timeout or error after retries): ${unresolved.length}${unresolved.length ? ` — the sweep counts them as not served, as production does; rerun to resolve them: ${unresolved.map((r) => `${r.score.toFixed(2)} "${r.probe}"`).join("; ")}` : ""}.`);
  const verified = toVerify.filter((r) => r.verifyMs != null).map((r) => r.verifyMs!).sort((a, b) => a - b);
  if (verified.length) say(`\nVerifier latency from this machine: median ${verified[Math.floor(verified.length / 2)]} ms, p90 ${verified[Math.floor(verified.length * 0.9)]} ms (${verified.length} calls).`);
  say("\n## Hand-labelled pairs");
  say("\n| Original | Probe | Label | Similarity | Same entities | Verifier |");
  say("|---|---|---|---|---|---|");
  for (const r of rows.filter((x) => x.own)) say(`| ${r.original} | ${r.probe} | ${r.label}${r.why ? ` (${r.why})` : ""} | ${r.score.toFixed(3)} | ${r.guard ? "yes" : "no"} | ${r.verdict ?? "not asked"} |`);
  const wrong = rows.filter((r) => r.label === "different" && r.verdict === "yes");
  say(`\n## "Different" pairs the verifier said yes to (${wrong.length})`);
  for (const r of wrong) say(`- ${r.score.toFixed(3)} · "${r.probe}" ← answer to "${r.original}" (${r.why})`);
  const missed = matches.filter((r) => r.verdict !== "yes" || !r.guard);
  say(`\n## Match pairs not served at any threshold (${missed.length})`);
  for (const r of missed) say(`- ${r.score.toFixed(3)} · "${r.probe}" ← "${r.original}": ${!r.guard ? "entity guard" : `verifier ${r.verdict ?? "not asked"}`}`);
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, lines.join("\n") + "\n"); console.log(`\nreport → ${out}`); }
}

main().catch((err) => { console.error("calibrate:cache failed:", (err as Error).message); process.exit(1); });
