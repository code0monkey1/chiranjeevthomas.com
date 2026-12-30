"use client";
import { useState } from "react";
import Link from "next/link";
import type { SkillGroup } from "@/lib/content";

/** Each AI group shows its first few skills; "Show all" reveals the full 45-skill matrix including full-stack. */
const PREVIEW = 4;

export function SkillsShowcase({ groups }: { groups: SkillGroup[] }) {
  const firstSkill = groups[0]?.items[0]?.name ?? null;
  const [sel, setSel] = useState<string | null>(firstSkill);
  const [all, setAll] = useState(false);

  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const shownGroups = groups.filter((g) => all || g.kind === "ai");
  const allItems = groups.flatMap((g) => g.items.map((i) => ({ ...i, kind: g.kind })));
  const selected = allItems.find((i) => i.name === sel) ?? allItems[0];
  let idx = 0;

  return (
    <>
      <div className="section-head">
        <div>
          <h2 id="skills-title">Capabilities backed by shipped work</h2>
          <p>Select any capability to see the exact production project where I’ve used it.</p>
        </div>
      </div>

      <p className="skills-core">
        <strong>Core stack</strong> React · Python · TypeScript · Node.js · FastAPI · LangGraph
      </p>

      {selected && (
        <div className="skill-detail on" role="status" aria-live="polite">
          <div className="inner">
            <div className="skill-detail-copy">
              <strong className="skill-detail-name">{selected.name}</strong>
              <span className="skill-detail-text">{selected.used}</span>
            </div>
            {selected.link && <Link href={selected.link} prefetch={false} className="btn sm">See the project →</Link>}
          </div>
        </div>
      )}

      <div className="skill-grid">
        {shownGroups.map((g) => (
          <div key={g.title} className="skill-card lift">
            <h3>{g.title}</h3>
            <ul className="chips skill-chips">
              {(all ? g.items : g.items.slice(0, PREVIEW)).map((it) => (
                <li key={it.name}>
                  <button
                    type="button"
                    className={`skill-chip ${g.kind === "ai" ? "ai" : "fs"}`}
                    style={{ animationDelay: `${(idx++ * 0.02).toFixed(3)}s` }}
                    aria-pressed={selected?.name === it.name}
                    onClick={() => setSel(it.name)}
                  >
                    <span className={`dot ${g.kind === "ai" ? "ai" : "fs"}`} aria-hidden="true" />
                    {it.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="skills-more">
        <button
          type="button"
          className="chip-btn"
          aria-expanded={all}
          onClick={() => setAll((a) => !a)}
        >
          {all ? "Show core AI capabilities" : `Show all ${total} capabilities, including full-stack`}
        </button>
      </div>
    </>
  );
}
