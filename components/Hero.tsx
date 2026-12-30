import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/content";
import { GitHubIcon, LinkedInIcon, MailIcon } from "./Icons";
import { ChatMiso } from "./chat/ChatMiso";

export function Hero() {
  const city = site.location.split(",")[0];
  const initialLive = Boolean(process.env.GROQ_API_KEY);
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap hero-grid">
        <div className="hero-left">
          <div className="hero-top">
            <figure className="hero-avatar">
              <Image
                src="/media/me-and-miso-avatar.webp"
                alt={site.photo.alt}
                width={440}
                height={394}
                priority
                unoptimized
                fetchPriority="high"
              />
            </figure>
            <p className="hero-status-pill">
              <span className="live-dot" aria-hidden="true" />
              <span>{site.availability} · {city}</span>
            </p>
          </div>

          <h1 id="hero-title" className="hero-name">{site.name}</h1>
          <p className="hero-role">Senior full-stack software engineer, agentic applications</p>
          <p className="hero-intro">{site.intro}</p>

          <div className="proof-block">
            <p className="proof-heading">Production proof</p>
            <ul className="proof-ledger">
              <li>
                <Link href="/projects/grabbit-llm-search" prefetch={false}>
                  <strong>Grabbit →</strong>
                  <span>Live LLM search · 14,000+ users · 44k+ orders</span>
                </Link>
              </li>
              <li>
                <Link href="/projects/invoicechaser" prefetch={false}>
                  <strong>InvoiceChaser →</strong>
                  <span>LangGraph · 12 tools · 18-case CI evals</span>
                </Link>
              </li>
              <li>
                <Link href="/projects/devreferral" prefetch={false}>
                  <strong>DevReferral →</strong>
                  <span>Founding Engineer · 6 yrs · 0 → 1</span>
                </Link>
              </li>
            </ul>
          </div>

          <div className="hero-actions">
            <a className="btn primary lg" href={`mailto:${site.email}`}><MailIcon />Email me →</a>
            <a className="hero-link" href={site.socials.github} target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub"><GitHubIcon /></a>
            <a className="hero-link" href={site.socials.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" title="LinkedIn"><LinkedInIcon /></a>
          </div>
        </div>

        <div className="hero-chat">
          <ChatMiso initialLive={initialLive} />
        </div>
      </div>
    </section>
  );
}
