import { getProjects, skills } from "@/lib/content";
import { Hero } from "@/components/Hero";
import { ProjectGrid } from "@/components/ProjectGrid";
import type { CardProject } from "@/components/ProjectCard";
import { SkillsShowcase } from "@/components/SkillsShowcase";
import { Experience } from "@/components/Experience";
import { Contact } from "@/components/Contact";
import { JsonLd, profilePageLd } from "@/components/JsonLd";
import { ChatMiso } from "@/components/chat/ChatMiso";

export default function Home() {
  const projects: CardProject[] = getProjects().map((p) => ({
    slug: p.slug, title: p.title, summary: p.summary, status: p.status, types: p.types, product: p.product,
    caseStudy: p.caseStudy, stack: p.stack, links: p.links, media: p.media,
  }));
  return (
    <>
      <Hero />
      {/* The chat sits inline right under the hero, always open. #ask-miso is the anchor other links point to. */}
      <section id="ask-miso" className="section miso-inline">
        <div className="wrap"><ChatMiso /></div>
      </section>
      <section id="work" className="section alt" aria-labelledby="work-title">
        <div className="wrap"><ProjectGrid projects={projects} /></div>
      </section>
      {/* Skills follow Projects, so a visitor sees what was built and then the toolkit behind it. */}
      <section id="skills" className="section" aria-labelledby="skills-title">
        <div className="wrap"><SkillsShowcase groups={skills} /></div>
      </section>
      <section id="experience" className="section alt" aria-labelledby="exp-title">
        <div className="wrap"><Experience /></div>
      </section>
      <Contact />
      <JsonLd data={profilePageLd()} />
    </>
  );
}
