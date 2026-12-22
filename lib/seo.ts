import type { Metadata } from "next";
import { alt, contentType, size } from "@/app/opengraph-image";
import { site } from "@/lib/content";

type OpenGraph = NonNullable<Metadata["openGraph"]>;

/** The site's one share image. Next only attaches it to the home segment, so inner pages must name it themselves. */
const IMAGE = { url: "/opengraph-image", alt, type: contentType, ...size };

/**
 * Metadata for an inner page. A page's `openGraph` replaces the layout's instead of merging with it, and a page
 * without one inherits the home page's title and URL, so every inner page builds the full set here.
 */
export function pageMetadata({ title, description, path, openGraph, noindex }: {
  title: string;
  description: string;
  path: string;
  /** Extra Open Graph fields, such as an article's dates. */
  openGraph?: OpenGraph;
  noindex?: boolean;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path, types: { "application/rss+xml": "/rss.xml" } },
    openGraph: { type: "website", ...openGraph, siteName: site.name, locale: "en_US", title, description, url: path, images: [IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [IMAGE] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
