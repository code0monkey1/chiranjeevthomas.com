import Image from "next/image";
import { site } from "@/lib/content";
import { GitHubIcon, LinkedInIcon, MailIcon } from "./Icons";
import { CopyEmailButton } from "./CopyEmailButton";

/** Closing call to action: recruiters reach out by email (or Signal) directly, with no public résumé download. */
export function Contact() {
  return (
    <section id="contact" className="section contact" aria-labelledby="contact-title">
      <div className="wrap contact-inner">
        <div className="contact-copy">
          <div>
            <h2 id="contact-title">Hiring for an agentic applications role?</h2>
            <p>
              I’m a senior full-stack software engineer based in {site.location.split(",")[0]} who ships LLM features to production, and I’m {site.availability.toLowerCase()}. Email me directly, or <a href="#ask-miso">ask Miso</a> in the hero anything about my work first.
            </p>
          </div>
          <div className="cta-row">
            <a className="btn primary lg" href={`mailto:${site.email}`}><MailIcon />Email me</a>
            <CopyEmailButton email={site.email} />
            <a className="btn lg" href={site.socials.linkedin} target="_blank" rel="noopener noreferrer"><LinkedInIcon />LinkedIn</a>
            <a className="btn lg" href={site.socials.github} target="_blank" rel="noopener noreferrer"><GitHubIcon />GitHub</a>
          </div>
        </div>
        <div className="contact-signal">
          <Image
            src="/media/signal-qr.png"
            alt="QR code for Chiranjeev Thomas on Signal"
            width={648}
            height={648}
            unoptimized
          />
          <div className="contact-signal-copy">
            <h3>Message on Signal</h3>
            <p>Scan to open an encrypted conversation directly in Signal.</p>
            <a href={site.signal} target="_blank" rel="noopener noreferrer">Open in Signal ↗</a>
          </div>
        </div>
      </div>
    </section>
  );
}
