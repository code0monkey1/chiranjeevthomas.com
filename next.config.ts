import type { NextConfig } from "next";
import { buildNamespace } from "./lib/build-namespace";
import { resolveQcacheNamespace } from "./lib/namespace";

/** Old Google Sites paths → new pages, so existing links and search results keep working. */
const OLD_PATHS = ["/home", "/design", "/product", "/pricing", "/marketing", "/who-am-i", "/engineering/:path*", "/startups/:path*"];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Inline the small global stylesheet into the HTML so first paint needs zero extra CSS round-trips.
  experimental: { inlineCss: true },
  // The chat API reads content/ at runtime to build its search index.
  outputFileTracingIncludes: { "/api/chat": ["./content/**/*"] },
  // Fixed at build time (see lib/namespace.ts): the Pinecone namespace the chat searches (one per version of the
  // content) and the answer cache's namespace (one per deploy; empty outside a Netlify build, which turns the cache off).
  env: { PINECONE_NAMESPACE: buildNamespace(), MISO_QCACHE_NAMESPACE: resolveQcacheNamespace() ?? "" },
  images: { formats: ["image/avif", "image/webp"] },
  async redirects() {
    return [
      ...OLD_PATHS.map((source) => ({ source, destination: "/", permanent: true })),
      // The Miso write-up became its project case study; keep old links and search results working.
      { source: "/blog/how-miso-answers", destination: "/projects/miso-chat", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default config;
