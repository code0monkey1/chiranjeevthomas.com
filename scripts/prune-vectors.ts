/**
 * Deletes old Pinecone namespaces (search content and the answer cache) after a deploy has gone live. Run
 * by the prune-vectors build plugin in onSuccess (plugins/prune-vectors), which Netlify only reaches once the
 * new deploy is published, so the namespaces serving visitors are always this build's and can never be
 * pruned. Never fails the deploy.
 */
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

async function main() {
  const { vectorSearchEnabled, pruneNamespaces, prunableIndex } = await import("../lib/vector-store");
  const { namespacePrefix, qcachePrefix, resolveQcacheNamespace } = await import("../lib/namespace");
  const { buildNamespace } = await import("../lib/build-namespace");
  const { QCACHE_INDEX } = await import("../lib/semantic-cache");
  if (!vectorSearchEnabled()) return console.log("prune: PINECONE_API_KEY not set, nothing to prune");
  const prefix = namespacePrefix();
  if (!prefix) return console.log("prune: not a Netlify build (no CONTEXT), nothing to prune");
  await pruneNamespaces(prunableIndex(), buildNamespace(), prefix);
  // The answer cache: one namespace per deploy. Same retention: the live deploy's and the 4 most recently published.
  const live = resolveQcacheNamespace();
  const qprefix = qcachePrefix();
  if (live && qprefix) await pruneNamespaces(prunableIndex(QCACHE_INDEX), live, qprefix, new Date(), (msg) => console.log(`answer cache ${msg}`));
  else console.log("prune: no answer-cache namespace for this deploy (no DEPLOY_ID), answer cache not pruned");
}

main().catch((err) => console.warn("prune: failed, leaving namespaces as they are:", (err as Error).message));
