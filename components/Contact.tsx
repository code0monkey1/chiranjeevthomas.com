import Image from "next/image";
import { resumeHref, site } from "@/lib/content";
import { LinkedInIcon, MailIcon } from "./Icons";

/** Closing call to action: the page ends with how to reach Chiranjeev, not with the oldest job. */
export function Contact() {
  return (
    <section id="contact" className="section contact" aria-labelledby="contact-title">
      <div className="wrap contact-inner">
        <div className="contact-copy">
          <div>
            <h2 id="contact-title">Hiring for an agentic applications role?</h2>
            <p>
              I’m a senior full-stack software engineer who ships LLM features to production, and I’m {site.availability.toLowerCase()}.
              Email me, or <a href="#ask-miso">ask Miso</a> anything about my work first.
            </p>
          </div>
          <div className="cta-row">
            <a className="btn primary lg" href={`mailto:${site.email}`}><MailIcon />Email me</a>
            {resumeHref && <a className="btn lg" href={resumeHref} download>Download résumé</a>}
            <a className="btn lg" href={site.socials.linkedin}><LinkedInIcon />LinkedIn</a>
          </div>
        </div>
        <div className="contact-signal">
          <h3>Message me on Signal</h3>
          <Image
            src="/media/signal-qr.png"
            alt="QR code for Chiranjeev Thomas on Signal"
            width={648}
            height={648}
            unoptimized
          />
          <a href={site.signal}>Open in Signal</a>
        </div>
      </div>
    </section>
  );
}
