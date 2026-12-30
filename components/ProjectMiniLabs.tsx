"use client";
import { useState } from "react";

const LEVELS = {
  1: {
    label: "Level 1 · 2 of 6 gated tools active",
    tools: [
      ["send_friendly_reminder", true],
      ["record_partial_payment", true],
      ["calculate_late_fee", false],
      ["draft_formal_demand", false],
      ["tavily_small_claims", false],
      ["draft_final_notice", false],
    ] as const,
  },
  2: {
    label: "Level 2 · 4 of 6 gated tools active",
    tools: [
      ["send_friendly_reminder", true],
      ["record_partial_payment", true],
      ["calculate_late_fee", true],
      ["draft_formal_demand", true],
      ["tavily_small_claims", false],
      ["draft_final_notice", false],
    ] as const,
  },
  3: {
    label: "Level 3 · all 6 gated tools active",
    tools: [
      ["send_friendly_reminder", true],
      ["record_partial_payment", true],
      ["calculate_late_fee", true],
      ["draft_formal_demand", true],
      ["tavily_small_claims", true],
      ["draft_final_notice", true],
    ] as const,
  },
} as const;

type Level = keyof typeof LEVELS;

export function InvoiceGateMiniLab() {
  const [level, setLevel] = useState<Level>(1);
  const current = LEVELS[level];

  return (
    <div className="mini-lab" aria-label="Interactive middleware tool gate">
      <div className="mini-lab-head">
        <strong>Try middleware tool gating</strong>
        <span>{current.label}</span>
      </div>
      <div className="seg" role="group" aria-label="Escalation level">
        {([
          [1, "L1 · Polite"],
          [2, "L2 · Formal"],
          [3, "L3 · Legal prep"],
        ] as const).map(([l, text]) => (
          <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}>
            {text}
          </button>
        ))}
      </div>
      <div className="tool-list">
        {current.tools.map(([name, on]) => (
          <div key={name} className={`tool-pill ${on ? "on" : "off"}`}>
            <span className="tool-pill-name">{name}</span>
            <span>{on ? "ON" : "OFF"}</span>
          </div>
        ))}
        <div className="tool-pill always">
          <span>human_approval_interrupt (checkpointer)</span>
          <span>ALWAYS</span>
        </div>
      </div>
    </div>
  );
}

const ES_SAMPLES = [
  {
    tab: "“spicy chips under ₹100”",
    label: "price + flavour filter",
    lines: `{
  "bool": {
    "must": [{ "multi_match": { "query": "spicy chips", "fields": ["title^2", "tags"] }}],
    "filter": [{ "range": { "price_inr": { "lte": 100 }}}, { "term": { "in_stock": true }}]
  }
}`,
  },
  {
    tab: "“sugar-free cold coffee”",
    label: "dietary + stock filter",
    lines: `{
  "bool": {
    "must": [{ "match": { "title": "cold coffee" }}],
    "filter": [{ "term": { "dietary_tags": "sugar_free" }}, { "term": { "in_stock": true }}]
  }
}`,
  },
  {
    tab: "“party snacks for 6”",
    label: "group-size category expansion",
    lines: `{
  "bool": {
    "should": [{ "terms": { "category": ["chips", "dips", "beverages"] }}],
    "filter": [{ "term": { "pack_size": "family_share" }}, { "term": { "in_stock": true }}]
  }
}`,
  },
] as const;

export function GrabbitEsMiniLab() {
  const [idx, setIdx] = useState(0);
  const sample = ES_SAMPLES[idx];

  return (
    <div className="mini-lab" aria-label="Interactive natural language to Elasticsearch preview">
      <div className="mini-lab-head">
        <strong>Try NL → validated Elasticsearch</strong>
        <span>{sample.label}</span>
      </div>
      <div className="es-tabs" role="group" aria-label="Sample shopper queries">
        {ES_SAMPLES.map((s, i) => (
          <button key={s.tab} type="button" className="es-tab" aria-pressed={idx === i} onClick={() => setIdx(i)}>
            {s.tab}
          </button>
        ))}
      </div>
      <pre className="mini-code"><code>{sample.lines}</code></pre>
    </div>
  );
}
