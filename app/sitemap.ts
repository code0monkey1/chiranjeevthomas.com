import type { MetadataRoute } from "next";
import { getPosts, getProjects, indexableTags, site } from "@/lib/content";

export default function sitemap(): MetadataRoute.Sitemap {
  const u = (p: string) => `${site.url}${p}`;
  const posts = getPosts();
  const projects = getProjects();
  const newest = (dates: Date[]) => new Date(Math.max(...dates.map(Number)));
  const postDates = posts.map((p) => p.updated ?? p.date);
  // Real content dates, not the build time: a lastmod that changes on every deploy teaches crawlers to ignore it.
  const latest = newest([...postDates, ...projects.map((p) => p.date)]);
  return [
    { url: u("/"), lastModified: latest, changeFrequency: "weekly", priority: 1 },
    { url: u("/blog"), lastModified: postDates.length ? newest(postDates) : latest, changeFrequency: "weekly", priority: 0.8 },
    ...projects.filter((p) => p.caseStudy).map((p) => ({ url: u(`/projects/${p.slug}`), lastModified: p.date, changeFrequency: "monthly" as const, priority: 0.9 })),
    ...posts.map((p) => ({ url: u(`/blog/${p.slug}`), lastModified: p.updated ?? p.date, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...indexableTags().map((t) => ({ url: u(`/projects/tag/${t}`), changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
