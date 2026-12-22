import { experience, site, type Post, type Project } from "@/lib/content";

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

const employer = experience.find((j) => j.end === "present");
const person = { "@id": `${site.url}/#person` };

export const personLd = () => ({
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": `${site.url}/#person`,
  name: site.name,
  url: site.url,
  image: `${site.url}${site.photo.src}`,
  jobTitle: site.jobTitle,
  email: `mailto:${site.email}`,
  address: { "@type": "PostalAddress", addressLocality: "Bengaluru", addressCountry: "IN" },
  ...(employer ? { worksFor: { "@type": "Organization", name: employer.company } } : {}),
  knowsAbout: site.knowsAbout,
  sameAs: [site.socials.github, site.socials.linkedin, site.socials.medium].filter(Boolean),
});

export const websiteLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${site.url}/#website`,
  name: site.name,
  url: site.url,
  description: site.description,
  inLanguage: "en",
  publisher: person,
});

export const profilePageLd = () => ({
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  "@id": `${site.url}/#profile`,
  name: site.title,
  url: site.url,
  isPartOf: { "@id": `${site.url}/#website` },
  mainEntity: { ...person, "@type": "Person", name: site.name },
});

export const postLd = (p: Post) => ({
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  headline: p.title,
  description: p.description,
  datePublished: p.date.toISOString(),
  dateModified: (p.updated ?? p.date).toISOString(),
  url: `${site.url}/blog/${p.slug}`,
  mainEntityOfPage: `${site.url}/blog/${p.slug}`,
  author: { "@id": `${site.url}/#person`, "@type": "Person", name: site.name, url: site.url },
  image: `${site.url}/opengraph-image`,
  keywords: p.tags.join(", "),
});

export const projectLd = (p: Project) => ({
  "@context": "https://schema.org",
  // codeRepository is only valid on SoftwareSourceCode.
  "@type": p.links.github ? "SoftwareSourceCode" : "CreativeWork",
  name: p.title,
  headline: p.headline,
  description: p.description,
  url: `${site.url}/projects/${p.slug}`,
  creator: { "@id": `${site.url}/#person`, "@type": "Person", name: site.name },
  keywords: p.stack.join(", "),
  ...(p.links.github ? { codeRepository: p.links.github } : {}),
});

export const breadcrumbLd = (items: Array<{ name: string; path: string }>) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${site.url}${it.path}` })),
});
