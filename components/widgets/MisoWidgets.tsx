"use client";
/**
 * Interactive diagrams for the write-up on how Miso answers questions. Each one server-renders its first
 * step (readable without JavaScript), mirrors its state in an aria-live region, keeps controls ≥ 44px,
 * and only moves on its own after the reader presses Play (which also pauses). Animations use CSS
 * keyframes, so the site-wide reduced-motion rule turns them off.
 */
import { useEffect, useState } from "react";
import { FIGURES as F } from "./miso-figures";

/** Step state with an opt-in, pausable auto-advance. */
function useStepper(count: number, ms = 2600) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setI((n) => (n + 1) % count), ms);
    return () => clearInterval(t);
  }, [playing, count, ms]);
  return { i, set: (n: number) => { setPlaying(false); setI(n); }, playing, toggle: () => setPlaying((p) => !p) };
}

function PlayButton({ playing, toggle }: { playing: boolean; toggle: () => void }) {
  return (
    <button type="button" className="chip-btn" aria-pressed={playing} onClick={toggle}>
      {playing ? "Pause" : "Play"}
    </button>
  );
}

/* ---------- one question, click to cited answer ---------- */
const FLOW = [
  { t: "Question arrives", what: "The browser sends the question and the last 8 messages to /api/chat. Suggestion bubbles never get here: their answers shipped with the page.", where: "components/chat/ChatMiso.tsx → app/api/chat/route.ts" },
  { t: "Cache check", what: "A first question (no history) is looked up in this deploy's answer cache: by a hash of its normalised text, then by meaning. A similar question's answer is served only if it names the same projects and a small verifier model confirms it fits. A hit returns straight away and skips the rate limit.", where: "lib/cache-lookup.ts · lookup; lib/verifier.ts" },
  { t: "LLM decides", what: "gpt-oss-120b on Groq reads the question and decides whether to search, and rewrites vague follow-ups into a standalone query.", where: "lib/agent.ts · runAgent, round 1" },
  { t: "search_portfolio", what: "The tool call names a query and, optionally, one project to stay inside. Up to 3 searches per question.", where: "lib/agent.ts · searchTool()" },
  { t: "Meaning + keywords", what: "Pinecone embeds the query and returns the nearest chunks; BM25 ranks the same chunks by shared words. Both run on every search.", where: "lib/vector-store.ts · denseSearch, lib/search-index.ts · keywordSearch" },
  { t: "Rank fusion", what: "Reciprocal rank fusion merges the two rankings by position, not score, and the top 4 chunks go back to the LLM with their ids.", where: "lib/search-index.ts · fuse()" },
  { t: "Answer with ids", what: "The LLM writes the answer from those chunks only and ends it with the ids it used, streamed token by token.", where: "lib/agent.ts · runAgent, round 2" },
  { t: "Citations checked", what: "Ids the search never returned are dropped, so a source link can't be invented. After the response, a good, grounded first answer is saved to the cache, unless it carries details about the visitor.", where: "lib/agent.ts · finalize(), app/api/chat/route.ts · after()" },
];
function QuestionFlow() {
  const s = useStepper(FLOW.length);
  const d = FLOW[s.i];
  return (
    <div className="widget mw">
      <div className="mw-top">
        <span className="kicker">One live question, step by step ({F.before.groqCalls} LLM calls, {F.before.total} end to end)</span>
        <PlayButton playing={s.playing} toggle={s.toggle} />
      </div>
      <ol className="mw-steps" aria-label="Steps">
        {FLOW.map((f, n) => (
          <li key={f.t}>
            <button type="button" className="node" aria-pressed={n === s.i} aria-current={n === s.i ? "step" : undefined} onClick={() => s.set(n)}>
              <span className="mw-n">{n + 1}</span> {f.t}
            </button>
          </li>
        ))}
      </ol>
      <div className="detail mw-pop" key={s.i} role="region" aria-live="polite" aria-label="Step detail">
        <h3>{s.i + 1}. {d.t}</h3>
        <div><p>{d.what}</p><p className="tech-line">{d.where}</p></div>
      </div>
    </div>
  );
}

/* ---------- which layers each kind of question touches ---------- */
const LAYERS = ["Page bundle", "/api/chat", "Answer cache", "Verifier", "Rate limit", "Groq LLM", "Pinecone"] as const;
type Layer = (typeof LAYERS)[number];
const PATHS: Array<{ id: string; label: string; hits: Layer[]; time: string; llm: number; pinecone: string; quota: string; note: string }> = [
  { id: "bubble", label: "Suggestion bubble", hits: ["Page bundle"], time: F.after.bubble, llm: 0, pinecone: "0", quota: "not used", note: "Answered when this version of the site was built and shipped in the page. No request at all." },
  { id: "repeat", label: "Repeated first question", hits: ["/api/chat", "Answer cache"], time: `${F.after.cacheHitLookup} lookup`, llm: 0, pinecone: "1 fetch, 1 embed", quota: "not used", note: "Someone already asked it since the last deploy: the stored answer comes back with its original trace, labelled as cached." },
  { id: "reworded", label: "Reworded first question", hits: ["/api/chat", "Answer cache", "Verifier"], time: `${F.after.semanticHitLookup} lookup`, llm: 1, pinecone: "1 embed, 1 search", quota: "not used", note: "Someone asked the same thing in other words: found by meaning, then a small model checks the stored answer fits this question before it is served. The original run's search queries are hidden." },
  { id: "new", label: "New first question", hits: ["/api/chat", "Answer cache", "Rate limit", "Groq LLM", "Pinecone"], time: F.after.liveAnswer, llm: F.before.groqCalls, pinecone: "1–3 searches", quota: "1 question", note: "Nothing close enough is cached, so the agent runs. If the answer is live, grounded, cited, found by a working meaning search and carries no details about the visitor, it is saved for the next visitor, after the response." },
  { id: "follow", label: "Follow-up", hits: ["/api/chat", "Rate limit", "Groq LLM", "Pinecone"], time: F.after.liveAnswer, llm: F.before.groqCalls, pinecone: "1–3 searches", quota: "1 question", note: "Its answer depends on the conversation, so it is never read from or written to the cache." },
];
function CachePaths() {
  const [id, setId] = useState(PATHS[0].id);
  const p = PATHS.find((x) => x.id === id)!;
  return (
    <div className="widget mw">
      <div className="chips" role="group" aria-label="Kind of question">
        {PATHS.map((x) => <button key={x.id} type="button" className="chip-btn" aria-pressed={x.id === id} onClick={() => setId(x.id)}>{x.label}</button>)}
      </div>
      <ol className="mw-layers" key={id} aria-label="Layers the request touches">
        {LAYERS.map((l) => {
          const n = p.hits.indexOf(l);
          return (
            <li key={l} className={n >= 0 ? "on" : "off"} style={n >= 0 ? { animationDelay: `${n * 0.18}s` } : undefined}>
              {l}<small>{n >= 0 ? "touched" : "skipped"}</small>
            </li>
          );
        })}
      </ol>
      <dl className="mw-readout" aria-live="polite" aria-label={`${p.label}: what it costs`}>
        <div><dt>Time</dt><dd>{p.time}</dd></div>
        <div><dt>LLM calls</dt><dd>{p.llm}</dd></div>
        <div><dt>Pinecone</dt><dd>{p.pinecone}</dd></div>
        <div><dt>Visitor&apos;s daily quota</dt><dd>{p.quota}</dd></div>
      </dl>
      <p className="mw-note">{p.note}</p>
    </div>
  );
}

/* ---------- three deploys and a rollback, before and after ---------- */
type Cell = { v: string; bad?: boolean };
type Row = { step: string; pages: string; answers: Cell; vectors: Cell };
const BEFORE: Row[] = [
  { step: "D1 live", pages: "content v1", answers: { v: "none, every answer live" }, vectors: { v: "production = v1" } },
  { step: "D2 published", pages: "content v2", answers: { v: "none, every answer live" }, vectors: { v: "production = v2" } },
  { step: "D3 building", pages: "content v2", answers: { v: "none, every answer live" }, vectors: { v: "production = v3 (synced before the build finished)", bad: true } },
  { step: "D3 published", pages: "content v3", answers: { v: "none, every answer live" }, vectors: { v: "production = v3" } },
  { step: "Roll back to D2", pages: "content v2", answers: { v: "none, every answer live" }, vectors: { v: "production = v3 (rollback doesn't rebuild)", bad: true } },
];
const AFTER: Row[] = [
  { step: "D1 live", pages: "content v1", answers: { v: "D1's bundle + D1's store" }, vectors: { v: "production-v1" } },
  { step: "D2 published", pages: "content v2", answers: { v: "D2's bundle + D2's store (empty at first)" }, vectors: { v: "production-v2" } },
  { step: "D3 building", pages: "content v2", answers: { v: "D2's bundle + D2's store" }, vectors: { v: "production-v2 (D3 fills production-v3 alongside)" } },
  { step: "D3 published", pages: "content v3", answers: { v: "D3's bundle + D3's store" }, vectors: { v: "production-v3" } },
  { step: "Roll back to D2", pages: "content v2", answers: { v: "D2's bundle + D2's store, as it was" }, vectors: { v: "production-v2 (kept: one of the 5 most recent)" } },
];
function DeployTimeline() {
  const [after, setAfter] = useState(true);
  const s = useStepper(AFTER.length, 3000);
  const r = (after ? AFTER : BEFORE)[s.i];
  const bad = r.answers.bad || r.vectors.bad;
  return (
    <div className="widget mw">
      <div className="mw-top">
        <div className="chips" role="group" aria-label="Which version of the system">
          <button type="button" className="chip-btn" aria-pressed={!after} onClick={() => setAfter(false)}>Before: one shared namespace</button>
          <button type="button" className="chip-btn" aria-pressed={after} onClick={() => setAfter(true)}>After: per deploy</button>
        </div>
        <PlayButton playing={s.playing} toggle={s.toggle} />
      </div>
      <ol className="mw-steps" aria-label="Timeline">
        {AFTER.map((x, n) => (
          <li key={x.step}>
            <button type="button" className="node" aria-pressed={n === s.i} onClick={() => s.set(n)}>{x.step}</button>
          </li>
        ))}
      </ol>
      <table className={`mw-table mw-pop${bad ? " mw-bad" : ""}`} key={`${after}-${s.i}`} aria-live="polite">
        <caption className="sr-only">What visitors get at “{r.step}”, {after ? "after" : "before"} the change</caption>
        <tbody>
          <tr><th scope="row">Pages visitors see</th><td>{r.pages}</td></tr>
          <tr><th scope="row">Cached answers</th><td className={r.answers.bad ? "bad" : undefined}>{r.answers.v}</td></tr>
          <tr><th scope="row">Vectors the chat searches</th><td className={r.vectors.bad ? "bad" : undefined}>{r.vectors.v}</td></tr>
        </tbody>
      </table>
      <p className="mw-note" aria-live="polite">{bad ? "Mismatch: the chat searches content these pages don't show." : "Everything the visitor gets comes from the same version."}</p>
    </div>
  );
}

/* ---------- the gates a first question passes, and the check before anything is stored ---------- */
type GateState = "pass" | "fail" | "skip" | "miss";
const GATES = ["First question", "Exact match", "Similar ≥ 0.75", "Same names", "Budget left", "Verifier: fits", "Served from cache"] as const;
const WRITES = ["Agent answers", "Trustworthy answer", "No contact details", "Not about the visitor", "Stored for later visitors"] as const;
type Scenario = { id: string; label: string; q: string; gates: GateState[]; writes: GateState[]; trace: string; note: string };
const P = "pass", X = "fail", S = "skip", M = "miss";
const SCENARIOS: Scenario[] = [
  { id: "exact", label: "Same question", q: "What stack did InvoiceChaser use?", gates: [P, P, S, S, S, S, P], writes: [S, S, S, S, S], trace: `Cache hit · exact · ${F.after.cacheHitLookup}`, note: "Asked before, word for word (after case, spacing and punctuation are ignored): the stored answer comes back by its hash. No model call, no search." },
  { id: "semantic", label: "Reworded", q: "Which tech stack was InvoiceChaser built with?", gates: [P, M, P, P, P, P, P], writes: [S, S, S, S, S], trace: "Cache hit · semantic · 0.79 similar · verified", note: "Found by meaning, names the same project, and a small model confirms the stored answer fully answers this question. Nothing is written for a reworded hit." },
  { id: "entity", label: "Other project", q: "What stack did DevReferral use?", gates: [P, M, P, X, S, S, X], writes: [P, P, P, P, P], trace: "Cache miss · a stored question is similar but names a different project", note: "Embeddings put the two questions close together; the entity guard rejects the swap without a model call. The agent answers, and its answer is stored for its own question." },
  { id: "recruiter1", label: "Recruiter 1", q: "Hi, I'm Priya, a recruiter at Google. We're hiring a senior AI engineer. Is he a fit?", gates: [P, M, X, S, S, S, X], writes: [P, P, P, X, X], trace: "Cache miss · then: skip personal/yes", note: "Priya gets her own live answer, which says “…the role you're hiring for at Google”. Before it is stored, a small model is asked whether the question or the answer carries details about the visitor. It does, so it is never stored." },
  { id: "recruiter2", label: "Recruiter 2", q: "I'm Alex, recruiting at Meta for a senior AI role. Is he a good fit?", gates: [P, M, X, S, S, S, X], writes: [P, P, P, X, X], trace: "Cache miss · Priya's answer was never stored", note: "Basically the same question, from another company. The entity guard can't help (Google and Meta aren't portfolio names), but there is nothing to find: Priya's answer never entered the shared cache. Alex's own answer isn't stored either." },
  { id: "verifier", label: "Verifier says no", q: "I'm Sam from Netflix. Would he fit our AI team?", gates: [P, M, P, P, P, X, X], writes: [P, P, P, X, X], trace: "Cache miss · its answer doesn't fit this question", note: "Second line of defence: had a visitor's answer been stored before this check existed, the verifier still refuses an answer that addresses an earlier visitor or carries their details." },
  { id: "follow", label: "Follow-up", q: "And how long did that take?", gates: [X, S, S, S, S, S, X], writes: [P, S, S, S, X], trace: "No cache: follow-ups depend on the conversation", note: "A question with earlier turns is never read from or written to the cache." },
];
const STATE_TEXT: Record<GateState, string> = { pass: "passes", fail: "stops here", skip: "not reached", miss: "no match, go on" };
/** The last box of each row says what happened, not whether a gate passed. */
const LAST_TEXT: Record<string, Partial<Record<GateState, string>>> = {
  "Cache gates": { pass: "served", fail: "agent answers live" },
  "Before an answer is stored": { pass: "stored", fail: "not stored" },
};
function CacheGates() {
  const [id, setId] = useState("recruiter2");
  const sc = SCENARIOS.find((x) => x.id === id)!;
  const row = (labels: readonly string[], states: GateState[], aria: string) => (
    <ol className="mw-layers mw-gates" key={`${id}-${aria}`} aria-label={aria}>
      {labels.map((l, n) => (
        <li key={l} className={states[n] === "pass" ? "on" : states[n] === "fail" ? "stop" : "off"} style={states[n] === "pass" || states[n] === "fail" ? { animationDelay: `${n * 0.12}s` } : undefined}>
          {l}<small>{(n === labels.length - 1 && LAST_TEXT[aria]?.[states[n]]) || STATE_TEXT[states[n]]}</small>
        </li>
      ))}
    </ol>
  );
  return (
    <div className="widget mw">
      <span className="kicker">Each box lights up as the question reaches it. Red is where it stops.</span>
      <div className="chips" role="group" aria-label="Question">
        {SCENARIOS.map((x) => <button key={x.id} type="button" className="chip-btn" aria-pressed={x.id === id} onClick={() => setId(x.id)}>{x.label}</button>)}
      </div>
      <p className="mw-q">“{sc.q}”</p>
      <span className="lane-label">Reading the cache</span>
      {row(GATES, sc.gates, "Cache gates")}
      <span className="lane-label">Writing to the cache (after the response)</span>
      {row(WRITES, sc.writes, "Before an answer is stored")}
      <p className="mw-trace mw-pop" key={`t-${id}`} aria-live="polite">{sc.trace}</p>
      <p className="mw-note">{sc.note}</p>
    </div>
  );
}

export function MisoWidget({ name }: { name: string }) {
  switch (name) {
    case "miso-question-flow": return <QuestionFlow />;
    case "cache-paths": return <CachePaths />;
    case "deploy-timeline": return <DeployTimeline />;
    case "cache-gates": return <CacheGates />;
    default: return null;
  }
}
