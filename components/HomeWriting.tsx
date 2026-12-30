import Link from "next/link";
import { formatDate, getPosts, getProjects } from "@/lib/content";

/** Pull the first concise fenced code block (4–12 lines) from a post, or trim the first block to 11 lines. */
function extractCodeExcerpt(body: string): string | null {
  const blocks = Array.from(body.matchAll(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g))
    .map((m) => m[1].trimEnd())
    .filter(Boolean);
  if (!blocks.length) return null;
  const concise = blocks.find((b) => {
    const lines = b.split("\n").length;
    return lines >= 4 && lines <= 12;
  });
  const chosen = concise ?? blocks[0];
  const lines = chosen.split("\n");
  return lines.length > 12 ? [...lines.slice(0, 11), "  // …"].join("\n") : chosen;
}

export function HomeWriting() {
  const posts = getPosts();
  const lead = posts[0];
  if (!lead) return null;

  const snippet = extractCodeExcerpt(lead.body);
  const linkedProject = lead.project ? getProjects().find((p) => p.slug === lead.project) : undefined;
  const more = posts.slice(1, 3);

  return (
    <>
      <div className="section-head">
        <div>
          <h2 id="writing-title">Engineering Writing</h2>
          <p>Notes on building AI agents from scratch, state-based tool gating, and retrieval architecture.</p>
        </div>
        <Link href="/blog" prefetch={false} className="chip-btn">All writing ({posts.length}) →</Link>
      </div>

      <article className="writing-card lift">
        <div className="writing-copy">
          <p className="mono job-date">
            {formatDate(lead.date)} · {lead.readingMinutes} min read
          </p>
          <h3>
            <Link href={`/blog/${lead.slug}`} prefetch={false} className="card-title-link">
              {lead.title}
            </Link>
          </h3>
          <p>{lead.description}</p>
          <div className="project-actions">
            <Link href={`/blog/${lead.slug}`} prefetch={false} className="btn primary sm">Read full post →</Link>
            {linkedProject && (
              <Link href={`/projects/${linkedProject.slug}`} prefetch={false} className="btn sm">
                See {linkedProject.title.split(" — ")[0]} case study →
              </Link>
            )}
          </div>
        </div>
        {snippet && <pre className="mini-code writing-code"><code>{snippet}</code></pre>}
      </article>

      {more.length > 0 && (
        <ul className="writing-more">
          {more.map((post) => (
            <li key={post.slug}>
              <Link href={`/blog/${post.slug}`} prefetch={false}>
                <strong>{post.title} →</strong>
                <span className="mono">{formatDate(post.date)} · {post.readingMinutes} min</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
