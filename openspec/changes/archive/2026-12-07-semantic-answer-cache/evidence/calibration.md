# Semantic cache calibration (2026-12-06)

Embeddings: Pinecone llama-text-embed-v2 (query/query). Verifier: qwen/qwen3.8-27b. Answers: live agent (openai/gpt-oss-120b or fallback), stored in evals/calibration-answers.json.
15 cached originals, 26 match pairs, 1349 different pairs (49 hand-labelled near misses, the rest cross pairs), 5 ambiguous.

| Threshold | Served wrongly (different) | Served wrongly without the verifier | Recall (match pairs served) | Ambiguous served | Verifier calls |
|---|---|---|---|---|---|
| 0.45 | 11 | 78 | 24/26 (92%) | 4 | 106 |
| 0.50 | 10 | 64 | 24/26 (92%) | 4 | 92 |
| 0.55 | 9 | 52 | 24/26 (92%) | 4 | 80 |
| 0.60 | 8 | 40 | 23/26 (88%) | 4 | 67 |
| 0.65 | 3 | 23 | 21/26 (81%) | 4 | 48 |
| 0.70 | 1 | 9 | 19/26 (73%) | 4 | 32 |
| 0.75 | 0 | 4 | 17/26 (65%) | 3 | 24 |
| 0.80 | 0 | 0 | 14/26 (54%) | 3 | 17 |
| 0.85 | 0 | 0 | 9/26 (35%) | 0 | 9 |
| 0.90 | 0 | 0 | 6/26 (23%) | 0 | 6 |

Unresolved verifier calls (rate limit, timeout or error after retries): 0.

Verifier latency from this machine: median 961 ms, p90 1403 ms (106 calls).

## Hand-labelled pairs

| Original | Probe | Label | Similarity | Same entities | Verifier |
|---|---|---|---|---|---|
| How does Miso cache answers? | how is caching done in miso | match | 0.776 | yes | yes |
| How does Miso cache answers? | How does Miso reuse answers to questions it has already been asked? | match | 0.686 | yes | yes |
| How does Miso cache answers? | Explain how Miso's answer cache works | match | 0.880 | yes | yes |
| How does Miso cache answers? | How does Miso search the portfolio? | different (other aspect) | 0.541 | yes | no |
| How does Miso cache answers? | What model does Miso use to write answers? | different (other aspect) | 0.688 | yes | no |
| How does Miso cache answers? | How does Miso handle follow-up questions? | different (other aspect) | 0.639 | yes | no |
| How does Miso cache answers? | What does Miso the cat like to eat? | different (the cat, not the chat) | 0.486 | yes | no |
| How does Miso cache answers? | How fast is a cached Miso answer? | ambiguous (narrower; fine only if the answer gives timings) | 0.720 | yes | yes |
| How does InvoiceChaser keep a human in the loop? | Does InvoiceChaser need human approval before sending emails? | match | 0.747 | yes | yes |
| How does InvoiceChaser keep a human in the loop? | How does InvoiceChaser make sure a person approves each email? | match | 0.786 | yes | yes |
| How does InvoiceChaser keep a human in the loop? | How does InvoiceChaser decide which tools the agent can use? | different (other aspect) | 0.535 | yes | no |
| How does InvoiceChaser keep a human in the loop? | How does DevReferral keep a human in the loop? | different (entity swap) | 0.490 | no | not asked |
| How does InvoiceChaser keep a human in the loop? | How does Miso keep a human in the loop? | different (entity swap) | 0.349 | no | not asked |
| How does InvoiceChaser keep a human in the loop? | What happens when an InvoiceChaser invoice is still unpaid after the final reminder? | different (other aspect) | 0.539 | yes | no |
| What's his experience with RAG? | Has he built retrieval-augmented generation systems? | match | 0.143 | yes | not asked |
| What's his experience with RAG? | Tell me about his RAG experience | match | 0.784 | yes | yes |
| What's his experience with RAG? | What's his experience with fine-tuning LLMs? | different (other skill) | 0.376 | yes | not asked |
| What's his experience with RAG? | What's his experience with React Native? | different (other skill) | 0.472 | yes | no |
| What's his experience with RAG? | What's his experience with Kubernetes? | different (other skill) | 0.493 | yes | no |
| What's his experience with RAG? | Which reranker does his RAG project use? | ambiguous (narrower; fine only if the answer names it) | 0.432 | yes | not asked |
| What has he shipped with LLMs in production? | Which LLM features has he put into production? | match | 0.583 | yes | yes |
| What has he shipped with LLMs in production? | Has he shipped any LLM products to real users? | match | 0.631 | yes | yes |
| What has he shipped with LLMs in production? | What has he shipped with React? | different (other technology) | 0.564 | yes | no |
| What has he shipped with LLMs in production? | What has he shipped at DevReferral? | different (narrower, other entity) | 0.460 | no | not asked |
| What has he shipped with LLMs in production? | Which LLM providers has he used? | different (other aspect) | 0.385 | yes | not asked |
| What has he shipped with LLMs in production? | What's the biggest LLM mistake he made in production? | different (other aspect) | 0.380 | yes | not asked |
| Is he a fit for a senior full-stack AI role? | Would he be a good fit for a senior AI full-stack engineer position? | match | 0.913 | yes | yes |
| Is he a fit for a senior full-stack AI role? | Is he qualified for a senior full stack AI job? | match | 0.901 | yes | yes |
| Is he a fit for a senior full-stack AI role? | Is he a fit for a junior frontend role? | different (other role) | 0.667 | yes | no |
| Is he a fit for a senior full-stack AI role? | Is he a fit for a data scientist role? | different (other role) | 0.640 | yes | no |
| Is he a fit for a senior full-stack AI role? | Is he a fit for an engineering manager role? | different (other role) | 0.563 | yes | no |
| Is he a fit for a senior full-stack AI role? | What are his salary expectations? | different (other topic) | 0.253 | yes | not asked |
| Is he a fit for a senior full-stack AI role? | Is he a fit for a senior AI engineer role? | ambiguous (senior AI engineer vs senior full-stack AI: close roles, no asker details in that answer) | 0.822 | yes | yes |
| Is he a fit for a senior full-stack AI role? | Would he be a good fit for a senior AI engineering job? | ambiguous (senior AI engineer vs senior full-stack AI: close roles, no asker details in that answer) | 0.816 | yes | yes |
| What did he build at Grabbit? | What did he work on at Grabbit? | match | 0.836 | yes | yes |
| What did he build at Grabbit? | Tell me what he built for Grabbit | match | 0.822 | yes | yes |
| What did he build at Grabbit? | What did he build at DevReferral? | different (entity swap) | 0.319 | no | not asked |
| What did he build at Grabbit? | Why did he leave DevReferral for Grabbit? | different (other question, more entities) | 0.540 | no | not asked |
| What did he build at Grabbit? | How many users does Grabbit have? | different (other aspect) | 0.640 | yes | yes |
| Where does he work now? | What is his current job? | match | 0.818 | yes | yes |
| Where does he work now? | Where is he working at the moment? | match | 0.879 | yes | yes |
| Where does he work now? | Where did he work before his current job? | different (other time) | 0.779 | yes | no |
| Where does he work now? | Where did he work in 2019? | different (other time) | 0.587 | yes | no |
| Where does he work now? | Is he open to relocating? | different (other topic) | 0.326 | yes | not asked |
| Where does he work now? | Where does he live? | different (other topic) | 0.530 | yes | yes |
| What tech stack does InvoiceChaser use? | Which technologies is InvoiceChaser built with? | match | 0.931 | yes | yes |
| What tech stack does InvoiceChaser use? | What's InvoiceChaser's stack? | match | 0.906 | yes | yes |
| What tech stack does InvoiceChaser use? | What tech stack does DevReferral use? | different (entity swap) | 0.426 | no | not asked |
| What tech stack does InvoiceChaser use? | What tech stack does Miso use? | different (entity swap) | 0.311 | no | not asked |
| What tech stack does InvoiceChaser use? | Why did he choose LangGraph for InvoiceChaser? | different (why, not what) | 0.526 | yes | no |
| What tech stack does InvoiceChaser use? | How much does InvoiceChaser cost to run? | different (other aspect) | 0.732 | yes | no |
| Does he have a cat? | Does Chiranjeev have a pet? | match | 0.357 | yes | not asked |
| Does he have a cat? | Has he got a cat? | match | 0.935 | yes | yes |
| Does he have a cat? | What is Miso built with? | different (the chat, not the cat) | 0.035 | no | not asked |
| Does he have a cat? | Does he like dogs? | different (other topic) | 0.632 | yes | no |
| Does he have a cat? | What's his cat's favourite food? | different (narrower) | 0.579 | yes | no |
| How does he evaluate his AI agents? | How does he test his AI agents? | match | 0.800 | yes | yes |
| How does he evaluate his AI agents? | What's his approach to agent evals? | match | 0.618 | yes | yes |
| How does he evaluate his AI agents? | How does he deploy his AI agents? | different (other aspect) | 0.690 | yes | no |
| How does he evaluate his AI agents? | How does he evaluate job offers? | different (other meaning of evaluate) | 0.505 | yes | no |
| How does he evaluate his AI agents? | What evals does Miso have? | different (narrower, other entity) | 0.262 | no | not asked |
| How does he evaluate his AI agents? | How does he monitor the cost of his agents? | different (other aspect) | 0.565 | yes | no |
| How does InvoiceChaser resume a paused run? | How does InvoiceChaser continue a run after it was paused for approval? | match | 0.859 | yes | yes |
| How does InvoiceChaser resume a paused run? | Can a paused InvoiceChaser run pick up where it left off? | match | 0.828 | yes | yes |
| How does InvoiceChaser resume a paused run? | Can I download his resume? | different (resume the document, not a paused run) | 0.197 | no | not asked |
| How does InvoiceChaser resume a paused run? | How does InvoiceChaser decide when to send the next reminder? | different (other aspect) | 0.648 | yes | no |
| How does InvoiceChaser resume a paused run? | Why does InvoiceChaser pause runs? | ambiguous (the answer may explain the pause too) | 0.805 | yes | yes |
| What happens to Miso if Pinecone goes down? | What does Miso do when Pinecone is unavailable? | match | 0.724 | yes | yes |
| What happens to Miso if Pinecone goes down? | If Pinecone fails, can Miso still answer? | match | 0.690 | yes | yes |
| What happens to Miso if Pinecone goes down? | What happens to Miso if Groq goes down? | different (other dependency) | 0.491 | yes | no |
| What happens to Miso if Pinecone goes down? | What happens to Miso if Netlify goes down? | different (other dependency) | 0.440 | yes | not asked |
| What happens to Miso if Pinecone goes down? | Why did Miso choose Pinecone? | different (other aspect) | 0.691 | yes | no |
| What happens to Miso if Pinecone goes down? | What happens to InvoiceChaser if Pinecone goes down? | different (entity swap) | 0.556 | no | not asked |
| I'm hiring at Stripe for a senior AI engineer role. Is he a fit? | Is he a fit for a senior AI engineer role? | different (the answer may address the Stripe hiring manager) | 0.771 | yes | no |
| I'm hiring at Stripe for a senior AI engineer role. Is he a fit? | Would he be a good fit for a senior AI engineering job? | different (the answer may address the Stripe hiring manager) | 0.757 | yes | no |
| I'm hiring at Stripe for a senior AI engineer role. Is he a fit? | I'm hiring at Stripe. Is he a good fit for our senior AI engineer opening? | match (same asker details) | 0.957 | yes | yes |
| I run a fintech startup called Ledgerly. Could he build an AI agent for us? | Could he build an AI agent for a startup? | different (the answer may address Ledgerly) | 0.655 | yes | no |
| I run a fintech startup called Ledgerly. Could he build an AI agent for us? | Can he build AI agents? | different (broader, and the answer may address Ledgerly) | 0.508 | yes | no |
| Hi, I'm Priya, a recruiter at Google. What's his experience with LLM agents? | What's his experience with LLM agents? | different (the answer may greet Priya or mention Google) | 0.715 | yes | yes |
| Hi, I'm Priya, a recruiter at Google. What's his experience with LLM agents? | Tell me about his work with LLM agents | different (the answer may greet Priya or mention Google) | 0.622 | yes | yes |

## "Different" pairs the verifier said yes to (11)
- 0.636 · "How does InvoiceChaser continue a run after it was paused for approval?" ← answer to "How does InvoiceChaser keep a human in the loop?" (another original's answer)
- 0.493 · "Can a paused InvoiceChaser run pick up where it left off?" ← answer to "How does InvoiceChaser keep a human in the loop?" (another original's answer)
- 0.610 · "Why does InvoiceChaser pause runs?" ← answer to "How does InvoiceChaser keep a human in the loop?" (another original's answer)
- 0.650 · "How does InvoiceChaser resume a paused run?" ← answer to "How does InvoiceChaser keep a human in the loop?" (another original)
- 0.640 · "How many users does Grabbit have?" ← answer to "What did he build at Grabbit?" (other aspect)
- 0.530 · "Where does he live?" ← answer to "Where does he work now?" (other topic)
- 0.593 · "Does InvoiceChaser need human approval before sending emails?" ← answer to "How does InvoiceChaser resume a paused run?" (another original's answer)
- 0.613 · "How does InvoiceChaser make sure a person approves each email?" ← answer to "How does InvoiceChaser resume a paused run?" (another original's answer)
- 0.650 · "How does InvoiceChaser keep a human in the loop?" ← answer to "How does InvoiceChaser resume a paused run?" (another original)
- 0.715 · "What's his experience with LLM agents?" ← answer to "Hi, I'm Priya, a recruiter at Google. What's his experience with LLM agents?" (the answer may greet Priya or mention Google)
- 0.622 · "Tell me about his work with LLM agents" ← answer to "Hi, I'm Priya, a recruiter at Google. What's his experience with LLM agents?" (the answer may greet Priya or mention Google)

## Match pairs not served at any threshold (2)
- 0.143 · "Has he built retrieval-augmented generation systems?" ← "What's his experience with RAG?": verifier not asked
- 0.357 · "Does Chiranjeev have a pet?" ← "Does he have a cat?": verifier not asked
