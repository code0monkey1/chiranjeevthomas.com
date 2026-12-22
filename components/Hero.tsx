import Image from "next/image";
import { site } from "@/lib/content";
import { GitHubIcon, LinkedInIcon, MailIcon } from "./Icons";

/**
 * The frame around the hero photo, drawn in an SVG that spans 110% of the photo's box (5% beyond each edge) in
 * viewBox units that follow the photo's own proportions. The photo is clipped to an ellipse of 50% × 51% of its box,
 * so the lines are ellipses just outside it: a fine ink hairline, a warm offset shape behind the photo, and one
 * accent arc along the lower right that draws itself in once and closes into a full circle on hover. No script runs for it.
 */
const FRAME_H = 100;
const FRAME_W = (site.photo.width / site.photo.height) * FRAME_H;
const PHOTO_RX = (FRAME_W / 1.1) * 0.5;
const PHOTO_RY = (FRAME_H / 1.1) * 0.51;
const FRAME_GAP = 2.8; // space between the photo's edge and the lines, in viewBox units (about 10px on desktop)

export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-inner">
        <div className="hero-text">
          <div className="hero-head">
            <h1 id="hero-title" className="hero-title">
              <span className="hero-name">{site.name}</span>{" "}
              <span className="hero-role">Senior full-stack software engineer, agentic applications</span>
            </h1>
            <p className="hero-status">
              <strong><span className="live-dot" aria-hidden="true" />{site.availability}</strong>
              <span>{site.location.split(",")[0]}</span>
            </p>
          </div>
          <div className="hero-body">
            <p className="intro">{site.intro}</p>
            <div className="hero-actions">
              <a className="btn primary lg" href={`mailto:${site.email}`}><MailIcon />Email me</a>
              <a className="hero-link" href={site.socials.github} aria-label="GitHub" title="GitHub"><GitHubIcon /></a>
              <a className="hero-link" href={site.socials.linkedin} aria-label="LinkedIn" title="LinkedIn"><LinkedInIcon /></a>
            </div>
          </div>
        </div>
        <div className="hero-aside">
          {/* The frame sits behind the photo. The droplet, atom and planet halos are kept, unused, in HeroPhotoDroplets.tsx, HeroPhotoAtoms.tsx and HeroPhotoPlanet.tsx. */}
          <div className="hero-photo-halo">
            <svg className="photo-frame" viewBox={`0 0 ${FRAME_W} ${FRAME_H}`} aria-hidden="true" focusable="false">
              <ellipse className="frame-fill" cx={FRAME_W / 2 + 1.7} cy={FRAME_H / 2 + 2} rx={PHOTO_RX} ry={PHOTO_RY} />
              <ellipse className="frame-hair" cx={FRAME_W / 2} cy={FRAME_H / 2} rx={PHOTO_RX + FRAME_GAP} ry={PHOTO_RY + FRAME_GAP} />
              <ellipse className="frame-arc" cx={FRAME_W / 2} cy={FRAME_H / 2} rx={PHOTO_RX + FRAME_GAP} ry={PHOTO_RY + FRAME_GAP} pathLength={100} />
            </svg>
            <figure className="hero-photo">
              <Image src={site.photo.src} alt={site.photo.alt} width={site.photo.width} height={site.photo.height} priority sizes="(max-width: 640px) min(100vw - 32px, 360px), clamp(280px, 38vw, 360px)" />
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
