/**
 * Prepares this deploy's answer-cache namespace in Pinecone (prebuild, after precompute:answers):
 *
 * 1. Creates the miso-qcache index on first run (dense, 1024 dimensions, cosine; raw vectors, no stored text).
 * 2. Writes the namespace's stamp record with `syncedAt`, so pruning can tell a namespace a build is still
 *    using from an orphan, and later stamp it as published (plugins/prune-vectors).
 * 3. Seeds the suggestion answers this build precomputed (lib/generated/answers.json), so a visitor who types
 *    a suggestion in other words gets its answer by meaning, after the verifier's check.
 *
 * Outside a Netlify build there is no namespace unless MISO_QCACHE_NAMESPACE is set (e.g. "qcache-local" to
 * try the cache in `next dev`). Never fails the build: a cache that isn't ready just means live answers.
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

const ANSWERS = path.join(process.cwd(), "lib", "generated", "answers.json");
const STAMP_TEXT = "miso answer cache namespace stamp";

async function main() {
  const { resolveQcacheNamespace } = await import("../lib/namespace");
  const { vectorSearchEnabled, pineconeClient, STAMP_RECORD } = await import("../lib/vector-store");
  const { QCACHE_INDEX, QCACHE_DIMENSION, embedQuestions, pineconeCache } = await import("../lib/semantic-cache");
  const { questionKey } = await import("../lib/answer-store");
  const { entityTags } = await import("../lib/entities");
  const { MODEL } = await import("../lib/agent");

  if (!vectorSearchEnabled()) return console.log("prepare:qcache: PINECONE_API_KEY not set, the answer cache is off");
  const namespace = resolveQcacheNamespace();
  if (!namespace) return console.log("prepare:qcache: not a Netlify build (no CONTEXT/DEPLOY_ID), the answer cache is off");

  const pc = pineconeClient();
  const { indexes = [] } = await pc.listIndexes();
  if (!indexes.some((i) => i.name === QCACHE_INDEX)) {
    await pc.createIndex({ name: QCACHE_INDEX, dimension: QCACHE_DIMENSION, metric: "cosine", spec: { serverless: { cloud: "aws", region: "us-east-1" } }, waitUntilReady: true, suppressConflicts: true });
    console.log(`prepare:qcache: created index ${QCACHE_INDEX}`);
  }

  // The stamp record needs a vector like any record; its kind keeps it out of every lookup.
  const [stampVector] = await embedQuestions([STAMP_TEXT]);
  await pc.index(QCACHE_INDEX).namespace(namespace).upsert({
    records: [{ id: STAMP_RECORD, values: stampVector, metadata: { kind: "stamp", syncedAt: new Date().toISOString() } }],
  });

  let suggestions: Record<string, { result: never; model: string; createdAt: string }> = {};
  try { suggestions = JSON.parse(fs.readFileSync(ANSWERS, "utf8")).suggestions ?? {}; } catch { /* nothing precomputed */ }
  // Keys are the normalised suggestion texts: public bubble copy, never a visitor's question.
  const questions = Object.keys(suggestions);
  let seeded = 0;
  if (questions.length) {
    const vectors = await embedQuestions(questions);
    const cache = pineconeCache(namespace);
    for (const [i, q] of questions.entries()) {
      const s = suggestions[q];
      const put = await cache.put(questionKey(q), vectors[i], { result: s.result, model: s.model ?? MODEL, createdAt: s.createdAt, entities: entityTags(q), source: "build" });
      if (put === "ok") seeded++;
      else console.warn(`prepare:qcache: suggestion ${i + 1} not seeded (${put})`);
    }
  }
  console.log(`prepare:qcache: ${namespace} ready, ${seeded}/${questions.length} suggestion answers seeded`);
}

main().catch((err) => console.warn("prepare:qcache: failed, the answer cache starts empty for this deploy:", (err as Error).message));
