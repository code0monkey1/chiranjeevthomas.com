import { NextResponse, after } from "next/server";
import { MODEL, retrievalAnswer, runAgent, type AgentResult, type Step, type Turn } from "@/lib/agent";
import { cachedTrace, type CachedAnswer } from "@/lib/answer-cache";
import { cacheSkipReason, personalSkipReason, questionKey } from "@/lib/answer-store";
import { logKey, lookup, type Lookup } from "@/lib/cache-lookup";
import { limited, takePersonalCheck, takeUpgrade } from "@/lib/chat-limiter";
import { entityTags } from "@/lib/entities";
import { answerCache, type AnswerCache } from "@/lib/semantic-cache";
import { isPersonal } from "@/lib/verifier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The visitor's IP. On Netlify only the platform-set header is trusted: X-Forwarded-For can be
 * prefixed by the client, so falling back to it would let anyone reset their quota per request.
 */
function clientIp(req: Request) {
  const netlify = req.headers.get("x-nf-client-connection-ip");
  if (netlify) return netlify;
  if (process.env.NETLIFY) return "unknown"; // header missing on Netlify: share one bucket rather than trust the client
  return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
}

/** A fallback-model entry is first upgraded after the next Groq token window, then at most once per cooldown. */
const FIRST_UPGRADE_MS = 60_000;
const UPGRADE_COOLDOWN_MS = 10 * 60_000;
/** Keys whose upgrade is running on this instance. */
const upgrading = new Set<string>();
/** Run after the response has finished; outside a Next request (evals) run in the background. */
const afterResponse = (job: () => Promise<void>) => { try { after(job); } catch { void job(); } };

/**
 * Why an answer about the visitor must not be stored in the shared cache, or null when it may be. A question with
 * contact details is skipped outright; anything else is judged by a small model, which fails closed (no key, no
 * budget, a failed or unclear check: not stored). The reason is logged, so it holds no question text.
 */
async function personalReason(question: string, result: AgentResult, groqKey: string | undefined): Promise<{ reason: string; ms?: number } | null> {
  const hard = personalSkipReason(question);
  if (hard) return { reason: hard };
  if (!groqKey || !takePersonalCheck()) return { reason: "personal-unchecked" };
  const p = await isPersonal(question, result.answer, groqKey);
  return p.personal ? { reason: `personal/${p.outcome}`, ms: p.ms } : null;
}

/**
 * An exact hit written by the fallback model is served as is; once its cooldown has passed, one silent run on
 * the main model replaces it. The claim (a pushed-out `upgradeAfter`) is written first so other instances back
 * off, and nothing is overwritten unless the new answer is cacheable and from the main model. Only exact hits
 * are upgraded: a semantic hit's question is not the one the entry was written for.
 */
function maybeUpgrade(cache: AnswerCache, cacheKey: string, question: string, hit: CachedAnswer, groqKey: string | undefined) {
  if (hit.model === MODEL || !groqKey || upgrading.has(cacheKey)) return;
  const dueAt = hit.upgradeAfter ? Date.parse(hit.upgradeAfter) : Date.parse(hit.createdAt) + FIRST_UPGRADE_MS;
  if (!(Date.now() >= dueAt) || !takeUpgrade()) return;
  upgrading.add(cacheKey);
  afterResponse(async () => {
    try {
      await cache.patch(cacheKey, { upgradeAfter: new Date(Date.now() + UPGRADE_COOLDOWN_MS).toISOString() });
      const r = await runAgent(question, [], groqKey);
      // The new answer is a fresh run, so it is checked for visitor details like any other write.
      const reason = cacheSkipReason(r) ?? (r.model === MODEL ? null : "still-fallback") ?? (await personalReason(question, r, groqKey))?.reason ?? null;
      if (reason) console.info(`[answer-cache] upgrade skipped ${reason} key=${logKey(cacheKey)}`);
      else await cache.patch(cacheKey, { result: r, model: MODEL, createdAt: new Date().toISOString() });
    } catch (e) {
      console.warn(`[answer-cache] upgrade failed key=${logKey(cacheKey)}: ${(e as Error).message.slice(0, 120)}`);
    } finally { upgrading.delete(cacheKey); }
  });
}

/** Health check: tells the page whether live answers are available. Never reveals the key. */
export async function GET() {
  return NextResponse.json({ live: Boolean(process.env.GROQ_API_KEY), model: process.env.GROQ_API_KEY ? MODEL : null });
}

export async function POST(req: Request) {
  let body: { question?: unknown; history?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad request" }, { status: 400 }); }
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 400) : "";
  if (!question) return NextResponse.json({ error: "empty question" }, { status: 400 });
  const history: Turn[] = Array.isArray(body.history)
    ? body.history
        .filter((t): t is Turn => !!t && typeof t === "object" && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
        .slice(-8)
        .map((t) => ({ role: t.role, content: t.content.slice(0, 1200) }))
    : [];

  // First questions (no history) can be answered from this deploy's cache, by the same wording or, after a
  // verifier check, by a similar question. Follow-ups depend on the conversation, so they never read or write
  // it. The lookup comes before the rate limit: a hit costs no agent or search quota, so it doesn't count
  // against the visitor (a semantic check has its own budget, see lib/chat-limiter.ts).
  const ip = clientIp(req);
  const cache = history.length === 0 ? answerCache() : null;
  const cacheKey = cache ? questionKey(question) : "";
  let found: Lookup | null = null;
  if (cache) {
    found = await lookup(cache, question, cacheKey, { ip, groqKey: process.env.GROQ_API_KEY });
    if (found.kind === "exact") {
      maybeUpgrade(cache, cacheKey, question, found.entry, process.env.GROQ_API_KEY);
      return ndjson([{ type: "done", result: { ...found.entry.result, trace: cachedTrace(found.entry, "exact", { lookupMs: found.ms }) } }]);
    }
    if (found.kind === "semantic") {
      const trace = cachedTrace(found.entry, "semantic", { lookupMs: found.ms, score: found.score, verifier: found.verdict.model });
      return ndjson([{ type: "done", result: { ...found.entry.result, trace } }]);
    }
  }
  const cacheStep: Step | null = found?.kind === "miss" ? found.step : null;

  if (limited(ip)) return NextResponse.json({ error: "rate limited" }, { status: 429 });

  const key = process.env.GROQ_API_KEY;
  if (!key) return NextResponse.json(await retrievalAnswer(question));

  // The cache write runs after the response has finished (after() keeps the function alive for it), so it
  // never delays the answer: the client only completes when the stream closes.
  let finish!: (r: AgentResult | null) => void;
  const finished = new Promise<AgentResult | null>((res) => (finish = res));
  if (cache && found?.kind === "miss") {
    const miss = found;
    const write = async () => {
      const result = await finished;
      if (!result) return console.info(`[answer-cache] skip no-result key=${logKey(cacheKey)}`);
      const reason = cacheSkipReason(result);
      if (reason) return console.info(`[answer-cache] skip ${reason} key=${logKey(cacheKey)}`);
      const model = result.model ?? MODEL;
      // Never downgrade: a main-model entry (maybe written by another instance meanwhile) stays.
      if (model !== MODEL && (await cache.get(cacheKey))?.model === MODEL) return console.info(`[answer-cache] skip primary-exists key=${logKey(cacheKey)}`);
      const vector = await miss.vector;
      if (!vector) return console.info(`[answer-cache] skip no-embedding key=${logKey(cacheKey)}`);
      // Never store an answer about the visitor: the cache is shared, and a similar question from someone else could
      // be served it. Checked last, since it costs a model call; after the response, so the visitor never waits.
      const personal = await personalReason(question, result, key);
      if (personal) return console.info(`[answer-cache] skip ${personal.reason} key=${logKey(cacheKey)}${personal.ms != null ? ` ms=${personal.ms}` : ""}`);
      // Stored with the entities the question named (slugs only) for the entity guard; never the question itself.
      const put = await cache.put(cacheKey, vector, { result, model, createdAt: new Date().toISOString(), entities: entityTags(question), source: "runtime" });
      if (put !== "ok") console.info(`[answer-cache] skip ${put === "too-large" ? "too-large" : "write-failed"} key=${logKey(cacheKey)}`);
    };
    afterResponse(write);
  }

  // Stream NDJSON: trace steps as they happen, answer tokens as Groq writes them, then the final result.
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      let cacheable: AgentResult | null = null;
      try {
        if (cacheStep) send({ type: "step", step: cacheStep });
        const result = await runAgent(question, history, key, fetch, {
          step: (step) => send({ type: "step", step }),
          token: (text) => send({ type: "token", text }),
          reset: () => send({ type: "reset" }),
        });
        // The miss step is shown, but not stored: a later cache hit replays only the agent's own steps.
        send({ type: "done", result: cacheStep ? { ...result, trace: [cacheStep, ...result.trace] } : result });
        cacheable = result;
      } catch (e) {
        console.error("chat agent failed, falling back to retrieval:", (e as Error).message);
        const status = /groq (\d+)/.exec((e as Error).message)?.[1];
        try {
          send({ type: "reset" });
          send({ type: "done", result: await retrievalAnswer(question, { kind: "err", label: `LLM call failed${status ? ` (Groq ${status})` : ""}`, detail: "answering from search results only, with the question as typed" }) });
        } catch { /* the visitor left; nothing to send */ }
      } finally {
        try { controller.close(); } catch { /* already closed by a disconnect */ }
        finish(cacheable);
      }
    },
  });
  return new Response(stream, { headers: NDJSON_HEADERS });
}

const NDJSON_HEADERS = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" };
const ndjson = (events: object[]) => new Response(events.map((e) => JSON.stringify(e)).join("\n") + "\n", { headers: NDJSON_HEADERS });
