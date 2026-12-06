/**
 * The semantic cache's entity guard. Embeddings put "What stack did InvoiceChaser use?" and "What stack did
 * DevReferral use?" close together, but one answer can never serve the other. So every cached answer records
 * which of the portfolio's named entities its question mentioned, and a similar question is only considered
 * when it mentions exactly the same ones.
 *
 * A closed vocabulary: a cache entry stores these slugs, never the visitor's text. Covers every company in
 * content/experience.yaml and every project with its own name (the evals check this). "Miso" is one entity on
 * purpose: telling the cat from the chat agent is the verifier's job, since both are called Miso.
 */
const ENTITIES: Record<string, string[]> = {
  miso: ["miso"],
  invoicechaser: ["invoicechaser", "invoice chaser"],
  grabbit: ["grabbit"],
  devreferral: ["devreferral", "dev referral", "referfee", "refer fee"],
  ddriven: ["ddriven", "d driven"],
  beacon: ["beacon"],
};

export const ENTITY_SLUGS = Object.keys(ENTITIES);

/** The entities a text mentions, as slugs in a fixed order. Case, punctuation, hyphens and possessives don't matter. */
export function entityTags(text: string): string[] {
  const words = ` ${text.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return ENTITY_SLUGS.filter((slug) => ENTITIES[slug].some((name) => words.includes(` ${name} `)));
}

/** True when both lists name exactly the same entities (both come from entityTags, so the order is fixed). */
export const sameEntities = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
