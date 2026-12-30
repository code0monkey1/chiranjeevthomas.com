import Link from "next/link";
import { GrabbitEsMiniLab, InvoiceGateMiniLab } from "./ProjectMiniLabs";

export type CardProject = {
  slug: string;
  title: string;
  summary: string;
  status: string;
  types: string[];
  product: boolean;
  caseStudy: boolean;
  stack: string[];
  links: { demo?: string; github?: string; howNote?: string; demoNote?: string; githubNote?: string };
  media?: { video: string; poster: string; alt: string };
};

const HIGHLIGHTS: Record<string, string> = {
  invoicechaser: "LangGraph · 12 tools · 18-case CI evals",
  "grabbit-llm-search": "14,000+ users · 44,000+ orders",
  "miso-chat": "Hybrid RAG · <0.1s cache",
  "agent-observability": "18-case evals · 4 bugs caught",
  devreferral: "Founding Engineer · 6+ yrs",
};

/** Notes explain a missing link ("code is private"); "coming soon" says nothing useful, so it's dropped. */
const note = (label: string, text?: string) => (text && !/coming soon/i.test(text) ? `${label} ${text}` : null);

export function ProjectCard({ p, wide = false }: { p: CardProject; wide?: boolean }) {
  const how = p.caseStudy ? `/projects/${p.slug}` : undefined;
  const notes = [!p.links.demo && note("Demo:", p.links.demoNote), !p.links.github && note("Code:", p.links.githubNote)].filter(Boolean);
  const highlight = HIGHLIGHTS[p.slug];
  const isLive = p.status === "Live" || p.status === "At Grabbit";

  const copy = (
    <div className={wide ? "lead-copy" : "work-copy"}>
      <div className="work-meta">
        <span className={`work-tag${isLive ? " live" : ""}`}>{p.status}</span>
        {highlight && <span className={`work-tag${wide || p.slug === "grabbit-llm-search" ? " sand" : ""}`}>{highlight}</span>}
      </div>
      <h3>{how ? <Link href={how} prefetch={false} className="card-title-link">{p.title}</Link> : p.title}</h3>
      <p>{p.summary}</p>
      {!wide && p.slug === "grabbit-llm-search" && <GrabbitEsMiniLab />}
      <ul className="tech-list" aria-label="Tech stack">
        {p.stack.map((s) => <li key={s} className="tech">{s}</li>)}
      </ul>
      <div className="project-actions">
        {how && <Link href={how} prefetch={false} className="btn primary sm">Read case study →</Link>}
        {p.links.demo && (
          <a
            href={p.links.demo}
            className="btn sm"
            target={p.links.demo.includes("#ask-miso") ? undefined : "_blank"}
            rel={p.links.demo.includes("#ask-miso") ? undefined : "noopener noreferrer"}
          >
            Live demo {p.links.demo.includes("#ask-miso") ? "↓" : "↗"}
            {!p.links.demo.includes("#ask-miso") && <span className="sr-only"> (opens in new tab)</span>}
          </a>
        )}
        {p.links.github && (
          <a href={p.links.github} className="btn sm" target="_blank" rel="noopener noreferrer">
            GitHub ↗<span className="sr-only"> (opens in new tab)</span>
          </a>
        )}
        {notes.length > 0 && <span className="project-note-inline mono">{notes.join(" · ")}</span>}
      </div>
    </div>
  );

  return (
    <article className={`work-card lift${wide ? " lead" : ""}`} id={`${p.slug}-card`}>
      {copy}
      {wide && p.slug === "invoicechaser" && <InvoiceGateMiniLab />}
    </article>
  );
}
