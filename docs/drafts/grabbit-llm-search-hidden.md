# Grabbit page: hidden placeholders

Hidden from `/projects/grabbit-llm-search` until real details exist. To restore, paste the section back
above `## Outcome` in `content/projects/grabbit-llm-search.md`, put the sentence back at the end of the
Outcome paragraph, and restore the two `tech` lines noted in `components/widgets/Widgets.tsx` (SEARCH_STAGES).

## Section removed from the page (verbatim)

## The hard parts of running an LLM in a live product

| Risk | How I handled it |
|---|---|
| The model writes an invalid or unsafe query | [Describe your validation — e.g. structured output against an allow-list of fields and operators] |
| The model is slow or down | [e.g. timeout, then fall back to plain keyword search] |
| It needs to know the catalogue | [e.g. categories and field schema supplied in the prompt] |
| Cost per search | [e.g. model choice, caching common queries] |
| Knowing it actually helped | [e.g. search-to-cart or zero-result rate, before vs after] |

## Sentence removed from the end of the Outcome paragraph (verbatim)

[Add one measured number here — it is the single most persuasive line on this page.]
