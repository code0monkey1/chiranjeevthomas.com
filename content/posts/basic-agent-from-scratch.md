---
title: "An AI agent is a loop: building one from scratch in 148 lines"
description: A walk-through of basic-agent, a framework-free agent in plain Node.js — an LLM on Groq, five tools including Tavily web search, and the tool-calling loop that ties them together.
seoTitle: "Build an AI agent from scratch in Node.js"
seoDescription: "Build an AI agent from scratch in plain Node.js: an LLM on Groq, five tools including web search, and the tool-calling loop that ties them together."
date: 2026-12-20
tags: [ai-engineering, agents, llm]
draft: false
---

<figure class="loop-video">
  <video src="/media/basic-agent-loop-video.mp4" poster="/media/basic-agent-loop-video-poster.jpg" controls playsinline preload="metadata" aria-label="A 32-second animation of the agent loop: the model decides, your code runs the tool, the result goes back into the messages, and the frameworks add layers around that same loop."></video>
  <figcaption>The whole idea in 32 seconds, with sound.</figcaption>
</figure>

<figure class="diagram">
<picture>
<source media="(prefers-reduced-motion: reduce)" srcset="/media/basic-agent-loop-static.svg">
<img src="/media/basic-agent-loop.svg" alt="The basic-agent loop: your question joins the message history, Groq decides whether to call a tool, your code runs it (here a Tavily web search), the result is appended as a tool message, and a second Groq call writes the answer.">
</picture>
<figcaption>One turn of the loop. The model decides; your code acts. <a href="/media/basic-agent-loop.svg">Open full size</a></figcaption>
</figure>

Agent frameworks are easy to use and hard to see into. To find out what an agent is once the framework is taken away, I built one with none: a terminal chat agent in a single 148-line file, with an LLM on Groq, five tools and a loop. No LangChain, no orchestration library.

The code is on GitHub: [code0monkey1/basic-agent](https://github.com/code0monkey1/basic-agent).

## What's in the repo

Everything that matters is in `index.js`. The rest is setup: `package.json` (an ES module, so the file can use top-level `await`; `npm start` runs `node index.js`), a README, and a `.gitignore` that keeps the `.env` with the API keys out of git.

| Lines of `index.js` | What they do |
|---|---|
| 8–35 | The tools: five plain async functions |
| 37–90 | The tool schemas the model reads |
| 92–97 | The message history, starting with a system prompt |
| 99–107 | `complete()`, the one function that calls the model |
| 109–137 | `chat()`, the agent loop |
| 139–148 | The terminal REPL |

The dependencies are `groq-sdk` for the model, `dotenv` for the keys, and Node's built-in `readline/promises` and `fetch`. `package.json` also lists `@modelcontextprotocol/sdk`, which `index.js` doesn't import.

## The tools are plain functions

Nothing about a tool is special to the model. Each one is an ordinary function:

```js
async function name() {
  return "Chiranjeev";
}

async function time() {
  return new Date().toLocaleTimeString();
}

let account = 0;

async function getAccountBalance() {
  return account;
}

async function updateAccountBalance(amount) {
  account += amount;
  return account;
}
```

The account balance is a variable in the process, so it starts at 0 and resets whenever the agent restarts. The one tool that reaches outside is the web search, which posts the query to Tavily and asks for five results:

```js
async function webSearch(query) {
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query, max_results: 5 }),
  });
  const data = await response.json();
  return data.results?.map(r => `${r.title}: ${r.content}`).join("\n\n") || "No results found";
}
```

Each result is flattened to `title: content`, and the five are joined into one string. That string is all the model will see of the web.

## The schema is the model's only view of a tool

The model never sees the functions above. It sees a list of schemas — a name, a description, and the parameters as JSON Schema:

```js
{
  type: "function",
  function: {
    name: "updateAccountBalance",
    description: "Updates the user's account balance. Use whenever the user asks to deposit or withdraw money.",
    parameters: {
      type: "object",
      properties: {
        amount: { type: "number", description: "Positive for deposit, negative for withdrawal" },
      },
      required: ["amount"],
    },
  },
},
```

The description is the whole contract. "Use whenever the user asks to deposit or withdraw money" is how the model knows to pick this tool, and "Positive for deposit, negative for withdrawal" is how it knows to send `-200` for a withdrawal. `webSearch` gets the same treatment: one required `query` string, and a description that says to use it for real-world facts, news, or anything that needs up-to-date information. The tools without parameters (`name`, `time`, `getAccountBalance`) declare an empty `properties` object.

The history starts with a system prompt that names the five tools, and every later message is appended to the same `messages` array.

## One function for every model call

```js
async function complete(withTools = false) {
  return groq.chat.completions.create({
    messages,
    model: "llama-3.3-70b-versatile",
    temperature: 0,
    max_tokens: 512,
    ...(withTools && { tools, tool_choice: "auto" }),
  });
}
```

Both model calls in a turn go through here. The only difference between them is `withTools`: when it's true, the tool schemas are spread into the request with `tool_choice: "auto"`, which leaves it to the model whether to call one. Temperature 0 keeps the choice as repeatable as the model allows, and replies are capped at 512 tokens.

The repo asks for Llama 3.3 70B. This site's own chat moved off that model because Groq's free plan no longer serves it, so if the call fails on a free key, the `model` string is the one line to change.

## The loop

This is the agent:

```js
async function chat() {
  const response = await complete(true);

  const assistantMessage = response.choices[0].message;
  messages.push(assistantMessage);

  const toolCall = assistantMessage.tool_calls?.[0];

  if (toolCall) {
    const args = JSON.parse(toolCall.function.arguments || "{}");
    let result;

    if (toolCall.function.name === "name") result = await name();
    else if (toolCall.function.name === "time") result = await time();
    else if (toolCall.function.name === "getAccountBalance") result = await getAccountBalance();
    else if (toolCall.function.name === "updateAccountBalance") result = await updateAccountBalance(args.amount);
    else if (toolCall.function.name === "webSearch") result = await webSearch(args.query);

    messages.push({ role: "tool", tool_call_id: toolCall.id, content: result.toString() });

    const finalResponse = await complete();

    const finalMessage = finalResponse.choices[0].message;
    messages.push(finalMessage);
    console.log("Agent:", finalMessage.content);
  } else {
    console.log("Agent:", assistantMessage.content);
  }
}
```

Step by step:

1. **The model decides.** `complete(true)` sends the whole history with the tool schemas. The model answers in words, or returns a tool call: a tool name and its arguments as a JSON string.
2. **The reply is kept either way.** The assistant message goes into `messages` before anything else happens, so a tool call stays in the history for the tool's result to answer.
3. **Your code dispatches.** If there's a tool call, the arguments are parsed and an `if`/`else` chain matches the name to a function. This is the moment the agent acts, and it's plain JavaScript.
4. **The result goes back as a message.** It's appended with `role: "tool"` and the call's `tool_call_id`, which ties this result to the request that asked for it.
5. **The model answers.** `complete()` runs again, this time without tools, and the model writes its reply from the conversation, which now includes the tool's result.

With no tool call, the first reply is the answer and is printed as is.

## The REPL is the memory

```js
while (true) {
  const input = await rl.question("You: ");
  if (input.toLowerCase() === "exit") {
    console.log("Goodbye!");
    rl.close();
    break;
  }
  messages.push({ role: "user", content: input });
  await chat();
}
```

Each line you type becomes a `user` message, and `chat()` runs once per line. Since nothing is ever removed from `messages`, every call sends the full conversation so far, and that growing array is the agent's entire memory. Typing `exit` (in any case) ends the session, and the memory goes with it.

## Running it

You need Node.js (the README says v18 or later), a Groq API key and a Tavily API key.

```bash
git clone https://github.com/code0monkey1/basic-agent.git
cd basic-agent
npm install
```

Put both keys in a `.env` file in the project root:

```env
GROQ_API_KEY=your_groq_api_key_here
TAVILY_API_KEY=your_tavily_api_key_here
```

Then `npm start`. The README's example session shows each kind of turn:

```
You: What is my name?
Agent: Your name is Chiranjeev.

You: What time is it?
Agent: It's 3:42:10 PM.

You: Deposit 500 into my account
Agent: Done! Your account balance is now 500.

You: What's the latest news about AI agents?
Agent: Here's what I found... [live web search results]

You: exit
Goodbye!
```

## Limits, read straight from the code

The file is small on purpose, and its edges are easy to find:

- **One tool per turn.** Only `tool_calls[0]` runs. If the model asks for two tools at once, the second is never executed.
- **No chaining.** The follow-up call offers no tools, so the model has to answer after a single tool, even when a second one would help.
- **No error handling.** A tool name outside the five leaves `result` undefined, so `result.toString()` throws, and malformed arguments make `JSON.parse` throw. Either ends the session.
- **Search failures look like empty results.** `webSearch` doesn't check the HTTP status, so a failed request with no `results` comes back as "No results found".
- **Memory lasts one session.** The history and the account balance live in the process and are gone on exit, and the history is sent in full on every call.
- **No streaming.** Each reply prints once it's complete.

The README lists most of these as the next steps: multi-step tool chaining, parallel tool calls, persistent memory, streaming and error handling.

## Why it's worth 148 lines

With the framework gone, the parts are easy to name. Tool calling is structured output: the model returns a name and some JSON, and your code decides what that means. The description string is the only interface between the model and a tool. The history array is the memory. Everything else an agent framework adds sits on top of this loop.

That's the same loop under [InvoiceChaser](/projects/invoicechaser), where LangChain middleware changes [which tools the model can see](/blog/langchain-tool-gating) at each escalation level and pauses for approval before any draft goes out. Seeing the loop bare first makes those layers easier to reason about.

The full code is at [github.com/code0monkey1/basic-agent](https://github.com/code0monkey1/basic-agent).
