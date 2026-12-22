---
title: Your agent shouldn’t know about tools it can’t use yet
description: State-based tool gating in LangChain — how InvoiceChaser keeps a debt-collection agent polite until escalation is earned, by changing what the model can see, and refusing any call its level doesn’t allow.
seoTitle: "Dynamic tool gating in LangChain agents"
seoDescription: "How InvoiceChaser uses LangChain middleware to hide tools from the model until a dispute escalates, and refuses calls its current level doesn’t allow."
date: 2026-10-20
updated: 2026-12-20
tags: [ai-engineering, agents, langgraph]
project: invoicechaser
draft: false
---

InvoiceChaser helps freelancers recover unpaid invoices. A first reminder should be warm; a court-filing guide should only appear after polite and formal requests have failed. The obvious approach is to give the model every tool and write “don’t send a final notice unless the dispute is at Level 3” in the system prompt.

That’s a rule the model can break. If a tool is in the list, a confident enough model will eventually call it.

## Gate the tools in middleware

Instead, a middleware runs before every model call, reads the current escalation level from the agent’s state, and passes the model only the tools that level allows. At Level 1 the model isn’t even offered the final-notice tool.

```python
PAYMENT_TOOLS = [mark_invoice_pending, mark_invoice_paid, record_partial_payment]

# Tools available at each escalation level (progressive unlocking)
LEVEL_0_TOOLS = [
    update_invoice_details,
    check_invoice_status,
    draft_invoice_delivery_email,
]

LEVEL_1_TOOLS = [
    check_invoice_status,
    draft_invoice_delivery_email,
    draft_polite_reminder,
    escalate_dispute,
    update_invoice_details,
] + PAYMENT_TOOLS

LEVEL_2_TOOLS = LEVEL_1_TOOLS + [
    draft_formal_demand_letter,
]

LEVEL_3_TOOLS = LEVEL_2_TOOLS + [
    lookup_small_claims_procedures,
    generate_court_filing_guide,
    draft_final_notice,
]


def tools_for_level(escalation_level: int | None) -> list:
    """The tools unlocked at an escalation level. One rule for what is offered and what may run."""
    level = escalation_level or 0
    if level <= 0:
        return LEVEL_0_TOOLS
    if level == 1:
        return LEVEL_1_TOOLS
    if level == 2:
        return LEVEL_2_TOOLS
    return LEVEL_3_TOOLS


@wrap_model_call
def dynamic_tool_middleware(
    request: ModelRequest,
    handler: Callable[[ModelRequest], ModelResponse]
) -> ModelResponse:
    """Dynamically provide tools based on the current escalation level in state."""
    tools = tools_for_level(request.state.get("escalation_level", 0))
    return handler(request.override(tools=tools))
```

*Simplified from [`src/middleware/dynamic_tools.py`](https://github.com/code0monkey1/invoice-dispute-agent/blob/main/src/middleware/dynamic_tools.py) in the InvoiceChaser repo: imports left out, and the real middleware also narrows the list for runs started by a client’s reply and for turns that must prepare one specific draft.*

A second middleware, `@dynamic_prompt`, swaps the tone the same way, so the words and the abilities always move together.

## Hiding a tool turned out to be advice

Offering a short list steers the model, but it doesn’t bind it. The graph registers all 12 tools, so a call to an above-level tool — a hallucination, or a client’s reply that talks the model into it — would still run, and an above-level draft would reach the approval card. The [golden-set eval](/projects/agent-observability) caught exactly that.

So a second check runs after every model call. `enforce_tool_gate` compares each requested tool with the same `tools_for_level()` rule. If any call isn’t allowed, none of them run: each gets an error `ToolMessage` saying why, and the model is sent back to try again. It’s listed after the human-in-the-loop middleware, so it runs first (after-model hooks run last to first), and a refused call never reaches the approval card or the tool node.

```python
@after_model(can_jump_to=["model"])
def enforce_tool_gate(state, runtime) -> dict | None:
    calls = state["messages"][-1].tool_calls
    level = state.get("escalation_level", 0) or 0
    allowed = {t.name for t in tools_for_level(level)}
    if not calls or all(c["name"] in allowed for c in calls):
        return None  # nothing refused: on to approval and the tools

    replies = [
        ToolMessage(
            content=f"Tool {c['name']} is not available at escalation level {level}."
            if c["name"] not in allowed
            else "Not run: the same turn asked for a tool that isn't available. Retry without it.",
            name=c["name"], tool_call_id=c["id"], status="error",
        )
        for c in calls
    ]
    return {"messages": replies, "jump_to": "model"}
```

*Simplified from the same file: the real gate also refuses tools that change the invoice on runs started by a client’s reply, and records every refusal in the run’s trace.*

## Escalation is state, not a vibe

The level only changes through the `escalate_dispute` tool, which returns a `Command(update=…)` to the agent’s typed state. The next model call sees the new level and gets the new tools. And because every draft tool pauses for human approval, nothing reaches a client on the model’s say-so.

## Takeaways

- Enforce permissions in code; use the prompt for tone and judgement.
- Hiding a tool steers the model; only a check on every call enforces it.
- Keep the tool list small at every step — fewer choices, fewer wrong calls.
- Put anything irreversible behind a human approval step.
