---
title: Chapter 9 · AI FinOps, latency engineering and semantic caching
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How a $120K weekend token bill happened at FinPulse, and how to stop the next one with unit economics, token budgets, context trimming, prompt caching, tenant-scoped semantic caching in APIM and Azure Managed Redis, model cascades, per-tenant token limits, honest PTU decisions, real-time budget alerts and retry storm prevention.
---

## In short

An LLM bill is a taxi meter that runs on words. Every word you send (input tokens), every word the model writes (output tokens) and every word it thinks silently (reasoning tokens) moves the meter. Nothing on that meter knows whether the ride was useful. A retry that throws away its answer costs the same as the answer a customer reads. A scraper asking 40,000 policy questions costs the same as 40,000 real customers.

That's why **AI FinOps** is mostly engineering, not accounting. The levers live in your code, your gateway and your prompts:

1. **Measure the right unit:** **cost per conversation** and, better, **cost per resolved ticket**, by tenant, route and model.
2. **Budget tokens on purpose:** every request and every agent run has a written token budget, and stops when it's spent.
3. **Send fewer tokens:** trim history, cap retrieved chunks, and put the stable part of the prompt first so **prompt caching** can discount it.
4. **Don't answer the same question twice:** a **semantic cache** in Azure API Management (APIM), backed by Azure Managed Redis, scoped by tenant and permissions and invalidated when sources change.
5. **Use the cheapest model that passes the gate:** **route** and **cascade**, and prove each route against the golden set.
6. **Put a referee at the door:** APIM's `llm-token-limit` per tenant, and `llm-emit-token-metric` to see the bill forming in real time.
7. **Never let retries multiply:** one retry owner, a retry budget, and `Retry-After` honoured.

Latency rides along with cost because the same tokens drive both. A cache hit is both the cheapest and the fastest answer you'll ever serve.

> 🔗 **Deep dive:** this chapter assumes you know what a token is and how pricing works. The basics (token kinds, the cost formula, deployment types and the provisioned break-even) are in the Azure AI Playbook's [Tokens and cost engineering](#azure-tokens-cost). Caching theory (TTLs, invalidation, stampedes) is in System Design's [Distributed caching](#sd-caching). Latency inside a RAG pipeline (retrieval, reranking, streaming) is in the RAG track's [multimodal and latency chapter](#rag-multimodal-latency). This chapter is about running all of that in production, with evaluation gates around every cost lever.

## The production AI crisis

### Month 7, Monday 07:40: the email from Rohini

**Rohini Tambe**, FinPulse's CFO, doesn't send long emails. This one has a screenshot of the Azure cost view and one line: *"Is this real? $120K since Friday evening. Our whole AI budget for the quarter was $900K."*

It's real. The Cost Management view shows a cliff: the Azure OpenAI line for `finpulse-prod` sits at its usual few thousand dollars a day, then climbs from Friday 18:00 and stays high all weekend. Because cost data in Cost Management isn't real-time (it can lag by hours, so check the current docs for your agreement type), the first budget alert email arrived on **Sunday afternoon**, addressed to a finance distribution list that nobody reads at weekends.

**Vasudha Pendse** calls a war room for 08:30. **Mukesh Padhye** brings the telemetry. **You** bring a whiteboard and one rule: nobody guesses; we read the traces.

At 08:31 Mukesh puts the token chart on the big screen. It isn't a spike; it's a plateau, sixty hours long, sitting at six times Friday's level. "So it's still happening?" Rohini asks. Mukesh checks the last five minutes. "No. It stopped last night. On its own."

### The forensics

FinPulse fixed its tracing in month 5 (see [Chapter 7](#llmops-telemetry)), so every model call carries `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, the deployment, the route and a tenant ID. That's the only reason the forensics take three hours instead of three weeks. Mukesh groups the weekend's tokens by cause and multiplies by the contract's illustrative per-token rates:

```mermaid
pie title Where the $120K weekend went, illustrative
  "Retry storm in Pulse Agent" : 51
  "Scraping through tenant T-117" : 37
  "Context bloat on real conversations" : 13
  "Normal weekend traffic" : 11
  "Continuous evaluation sampling at 100 percent" : 8
```

*Only $11K of the $120K was the business working as intended. The other $109K was five separate failures, and no single control would have caught all five.*

Here is each slice, in the order the room found them.

**1. The retry storm ($51K).** On Friday at 17:55, a config change lowered the model timeout from 120 seconds to 20 seconds. It made sense for Pulse Assist's short streamed answers, but the setting was shared with Pulse Agent, whose dispute flows send long contexts to a reasoning model. A third of agent calls now took longer than 20 seconds. The client timed out, but **the model kept working and FinPulse kept paying**. Then the retries began:

- the OpenAI SDK retried the timed-out call (its built-in retry);
- the agent's own tool loop treated the failure as "try the step again";
- a Polly retry policy that a platform library added around every outbound HTTP call retried it as well;
- and the agent re-sent the **whole conversation**, which grew with every failed step because the error messages were appended to it.

Three layers of retries, each reasonable on its own, multiplied each other. The worst runs made 36 model calls for one dispute, and each call was larger than the last.

**2. The scraper ($37K).** Small-business accounts and enterprise partners can call Pulse Assist through an integration. Tenant **T-117**, a small-business account, had wired that integration into a public web page, and the gateway had no per-tenant limit. A script asked about 41,000 reworded fee, limit and policy questions between Friday night and Sunday. Prompt Shields didn't flag them, because they weren't attacks; they were just expensive. Each one hit the full RAG pipeline and a large model.

**3. Context bloat ($13K).** Conversation history was never trimmed. Turn 30 of one dispute chat carried every earlier turn, every retrieved chunk and the full tool definitions: about 41,000 input tokens to answer "thanks, and when will I see the refund?".

**4. Evaluation left on full blast ($8K).** **Lata Inamdar**'s team runs continuous evaluation in Foundry on sampled production traffic. During an investigation, someone raised the sample rate to 100% with the flagship as judge, and nobody set it back. Every scraper request and retried agent call was judged too. Evaluations cost tokens.

**5. The normal weekend ($11K).** What the bill should have been.

### The timeline nobody watched

```mermaid
timeline
  title Month 7, the $120K weekend
  section Friday
    17.55 : Timeout lowered to 20 seconds for all model calls
    18.10 : Pulse Agent retries start to multiply
    21.30 : Scraper starts on tenant T-117's public widget
  section Saturday
    02.00 : Token rate is six times the Friday baseline
    09.00 : Azure OpenAI returns 429s and the retries get worse
    15.00 : No alert fires because no token alert exists
  section Sunday
    14.20 : First Cost Management budget email reaches finance
    22.00 : Scraper stops on its own
  section Monday
    07.40 : Rohini emails the screenshot
    08.30 : War room opens and the timeout is reverted
    11.30 : Forensics complete, five causes found
```

*The model service did exactly what it was asked, all weekend. Every failure was in FinPulse's own system: what it asked for, how often, and on whose behalf.*

The 429s on Saturday morning should have been a brake: Azure OpenAI was saying "over quota", sometimes with a long `Retry-After`. Instead, every retry layer treated 429 as "try again soon", and real Pulse Assist customers were starved of capacity by the agent's own retries. **Sunil Phatak**'s customer success team logged 300 "assistant is slow" complaints before anyone connected them to the bill.

### What the review found

Vasudha runs the review blamelessly. The engineer who changed the timeout was fixing a real Pulse Assist problem. Nothing told him the setting was shared, nothing tested the agent against it, and nothing would have stopped the cost once it started. The system allowed it.

You write the findings on the whiteboard:

| # | Finding | Which control was missing |
|---|---|---|
| 1 | Three retry layers, no owner | One retry owner, a retry budget and a circuit breaker |
| 2 | No per-tenant token limit | `llm-token-limit` per tenant in APIM |
| 3 | No real-time cost signal | `llm-emit-token-metric` with a tenant dimension, plus token-rate alerts |
| 4 | Cost Management alerts only, to an unread list | Alerts on tokens per minute, routed to on-call |
| 5 | Same question answered from scratch every time | A semantic cache scoped by tenant |
| 6 | One large model for everything | Routing and cascading, gated by evaluation |
| 7 | Unbounded history and context | Token budgets per request and per agent run |
| 8 | Evaluation sampling with no cost cap | Sampling rates and judge models under change control |
| 9 | No unit economics | Cost per conversation and per resolved ticket, by tenant |

Rohini asks the question every CFO asks: "What should this assistant cost, per customer, when it's working?" Nobody can answer. That's the real finding, and it's where you start.

> **Aha!** Finding 9 is the root of the other eight. When you can't say what a resolved ticket *should* cost, you can't tell a $120K weekend from a busy one. Unit economics turn "the bill is high" into "cost per resolved ticket went from $0.26 to $4.10 on Saturday, and here's the route that did it".

> **War story:** public reports of surprise cloud AI bills follow the same pattern again and again: a leaked or client-side key, no per-key limit, and billing alerts that arrive a day late. OWASP lists this class of risk as LLM10 Unbounded Consumption. The Security track covers the attack side in [LLM10 Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption); this chapter covers the cost engineering.

## How it works under the hood

### The cost stack of one conversation

**In plain English:** one answer on the customer's screen is paid for by many separate token charges, most of them invisible. Knowing which part of the request costs what is the first step to spending less.

**The everyday analogy:** think of a conversation with Pulse Assist as a restaurant order. The customer sees one plate. The kitchen sees a ticket with many lines: the starter nobody ordered (the system prompt, sent every time), the bread basket that keeps getting refilled (conversation history), the ingredients fetched from the store room (retrieved chunks), the chef's thinking time (reasoning tokens), the plate itself (output tokens), and the food critic tasting a sample (evaluation). FinOps is reading that ticket, line by line.

```mermaid
flowchart LR
  subgraph req["One Pulse Assist turn"]
    SP["System prompt<br/>and tool definitions"]
    HI["Conversation history"]
    RC["Retrieved chunks"]
    UQ["User question"]
  end
  subgraph mdl["Model work"]
    PF["Prefill<br/>reads every input token"]
    RS["Reasoning tokens<br/>billed as output"]
    OUT["Visible answer tokens"]
  end
  subgraph side["Side costs"]
    EMB["Query embedding"]
    SRCH["Search and rerank"]
    EV["Sampled evaluation<br/>judge tokens"]
    LOG["Telemetry ingestion"]
  end
  req --> PF
  PF --> RS
  RS --> OUT
  UQ --> EMB
  EMB --> SRCH
  SRCH --> RC
  OUT --> EV
  OUT --> LOG
```

*Input tokens dominate a RAG turn's count, output and reasoning tokens usually dominate its price per token, and the side costs are small per call but never zero.*

Three facts shape every decision in this chapter:

- **Input is re-sent every turn.** Even when the Responses API chains turns with `previous_response_id`, earlier turns are processed as input again. Turn 30 pays for turns 1 to 29.
- **Reasoning tokens are invisible but billed** as output, and count towards `max_output_tokens`. `reasoning.effort` is a cost dial as much as a quality dial.
- **Input is read in parallel; output is written one token at a time.** Trimming output saves latency fastest; trimming large inputs saves the most money.

Where the restaurant analogy breaks: a kitchen doesn't charge you again for the bread basket on your second course. An LLM does. Every turn re-buys everything on the ticket, which is why history and context grow costs faster than anyone expects.

**A real-life worked example: turn 1 against turn 30.** On turn 1 of a dispute chat, the input is the 2,000-token stable prefix, about 2,800 tokens of retrieved chunks and a short question: roughly 5,000 tokens. By turn 30, with nothing trimmed, the same request carries 29 earlier turns, every earlier turn's retrieved chunks and the tool definitions again: about 41,000 tokens to answer "thanks, and when will I see the refund?". The question is shorter than turn 1's; the bill for it is eight times bigger.

> **Boundary check:** the cost stack shows where tokens go, not what they're worth. A large retrieved context that turns a wrong answer into a right one is money well spent. Always read the stack next to quality numbers before you cut a line.

**Edge cases and exceptions:**

- **Tool definitions ride along every turn.** Twenty verbose tool schemas can outweigh the question. Send only the tools the current intent needs, and keep their descriptions tight.
- **Images and files have their own token rules.** An uploaded statement image can cost more than the text around it, and the cost depends on the detail setting. Check the current docs for the image token formula before budgeting.

Prices change, so this chapter never quotes them. Keep rates in configuration, as the [universal cost formula](#azure-tokens-cost/h-part-4-the-universal-cost-formula) section shows.

### Unit economics: cost per conversation and per resolved ticket

**In plain English:** don't ask "how much did the AI cost?". Ask "how much did each solved customer problem cost?". The second number moves only when you get cheaper *without* getting worse.

**The everyday analogy:** a taxi firm that tracks fuel per completed fare, not fuel per mile. A driver who circles the block burns fuel efficiently per mile and terribly per fare.

A token count is an input. A cost per **outcome** is what a business can manage. FinPulse tracks two units:

- **Cost per conversation**: everything the AI stack spent on one conversation, from the first message to the last, including retrieval, evaluation sampling and telemetry.
- **Cost per resolved ticket**: total AI cost divided by the conversations that ended **resolved without a human** (the customer's need was met, confirmed by a resolution signal, not just "the chat ended"). The [cheat sheet](#llmops-cheatsheet) calls the same number cost per resolved conversation.

Rohini cares about the second, because it compares directly with a human-handled ticket. Make the assistant cheaper by making it worse, and resolutions fall, so cost per resolved ticket rises. The unit forces cost and quality into one number.

> **Aha!** Cost per resolved ticket is the FinOps equivalent of the RAG triad: it refuses to let you optimise one side in isolation. A cheaper model that drops the resolution rate from 68% to 60% can make each resolution *more* expensive, even though every call got cheaper.

How do you know a ticket was resolved? FinPulse uses three signals, in order of trust:

1. **A completed action**: the agent filed the dispute, or the customer clicked the deep link the answer gave them.
2. **No human escalation and no repeat contact within 72 hours** on the same topic for the same customer.
3. **An explicit thumbs-up**, sampled and checked, because thumbs are noisy.

Those signals already flow into the feedback flywheel from [Chapter 7](#llmops-telemetry). FinOps just divides by them.

> **Boundary check:** cost per resolved ticket is only as honest as the resolution signal. If "resolved" quietly includes customers who gave up, a worse assistant looks cheaper per resolution. Audit a sample of "resolved" conversations each month, the way Lata audits judge scores.

**Edge cases and exceptions:**

- **One problem, three conversations.** A customer who comes back twice about the same dispute is one ticket, not three. The 72-hour repeat-contact rule exists for this; group by customer and topic before dividing.
- **Shared costs.** Embeddings, Redis and the gateway serve every tenant. Allocate them by request share, write the rule down, and keep it stable, or month-on-month comparisons mean nothing.

### Token budgets: a spending limit for every request and every run

**In plain English:** decide in advance how many tokens each part of a request may use, enforce it in code, and stop cleanly when an agent run spends its allowance.

**The everyday analogy:** household budget envelopes. Rent, food and fun each get an envelope; when the fun envelope is empty, the evening out waits. Where the analogy breaks: you can't borrow from next month's envelope mid-request. The budget has to be checked *before* the call, because the meter runs the moment the call starts.

A **token budget** is a written allowance, enforced in code, for each part of a request. Without one, every component grows until something breaks: the prompt team adds examples, the retrieval team raises top-K, the product team keeps more history, and nobody owns the total.

FinPulse's budget for one Pulse Assist turn (illustrative numbers you'd tune with evaluation):

```mermaid
pie title Pulse Assist input budget per turn, 6,000 tokens
  "System prompt and policy rules" : 1400
  "Tool and output schema definitions" : 600
  "Retrieved chunks, up to 6" : 2800
  "Trimmed history and summary" : 1000
  "User question" : 200
```

*The budget is a contract between teams. If the prompt team wants 300 more tokens, someone else gives up 300, or the change goes through the eval gate with its cost impact shown.*

On top of the input budget sit three more limits:

- **Output cap.** `max_output_tokens` of 700 for Pulse Assist, which covers the visible answer plus reasoning at `low` effort. The answer style guide asks for short answers, and the `verbosity` control (where the model supports it) can push the same way.
- **Per-conversation cap.** 60,000 tokens across all turns. Past that, the assistant summarises and offers a human.
- **Per-agent-run cap.** Pulse Agent gets a budget of 12 model calls and 80,000 tokens per dispute. When either runs out, the run stops, records why, and hands over to a human. That one rule would have stopped the retry storm's worst run after a third of its calls, and well under a third of its cost, because the later calls were the largest.

The budget isn't only a cost control. It's a quality control. "Lost in the Middle" (Liu et al., arXiv 2307.03172) showed that models use information at the start and end of a long context better than information in the middle, so stuffing more context in can make answers worse as well as dearer.

**A real-life worked example: the agent budget against the weekend.** The worst retry-storm run made 36 calls, each larger than the last. With the 12-call, 80,000-token budget, it stops at whichever limit comes first. If each call averaged about 7,000 tokens early on (illustrative), the token limit trips around call 11 or 12. Either way, the run ends with a hand-over and a logged reason instead of 24 more calls.

> **Boundary check:** budgets cap damage; they don't find causes. A run that hits its budget every time is telling you about a loop or a bad tool, as chapter 5's `get_transactions` loop did. Track the breach rate, and treat a rise as a bug report.

**Edge cases and exceptions:**

- **Counting isn't billing.** A local tokenizer approximates the model's count, and languages other than English often use more tokens per word. Leave headroom, and reconcile with the `usage` fields the service returns.
- **A budget that silently truncates.** Cutting the question or a policy chunk to fit can produce a confident wrong answer. Fail loudly, or summarise, but never quietly drop the part that mattered.

### Context trimming and prompt compression

**In plain English:** when a conversation gets long, send the model a shorter version of it: the recent turns in full, a summary of the rest and the hard facts pinned.

**The everyday analogy:** meeting minutes instead of a recording. Nobody replays a three-hour meeting to find the decision; they read the minutes, and the action items (names, dates, amounts) are written out exactly, never paraphrased.

When a conversation outgrows its budget, you have four tools, from cheapest to most clever:

| Technique | How it works | Saves | Risk |
|---|---|---|---|
| **Sliding window** | Keep the last N turns verbatim, drop older ones | A lot, instantly | Forgets facts from early turns ("my card ends 4417") |
| **Rolling summary** | Replace older turns with a short summary, updated every few turns | Most of the history cost | The summary can drop or distort a detail; it costs a small-model call |
| **Retrieved-context hygiene** | Don't carry old turns' chunks forward; re-retrieve for the new question; dedupe; cap chunk length | Often the biggest single saving in RAG | Re-retrieval adds a search call |
| **Prompt compression** | Remove low-information tokens from long context with a small model (for example the LLMLingua family, Jiang et al., arXiv 2310.05736) | 2× to several times on long documents, per the papers | Can remove the one number that mattered; must be evaluated |

The Responses API also offers **compaction** (through `responses.compact` or `context_management.compact_threshold`) to shrink long stored conversations. It's convenient, but treat it like any other summariser: run the golden set before and after you turn it on.

FinPulse's rule for financial facts is strict: **pin, don't summarise**. Amounts, dates, card last-four digits and dispute IDs are extracted into a small structured "facts so far" block that's never compressed. Everything else can be trimmed.

```mermaid
flowchart TB
  NEW["New user turn"] --> CNT{"Over the<br/>history budget?"}
  CNT -->|"no"| KEEP["Send history as is"]
  CNT -->|"yes"| PIN["Extract pinned facts<br/>amounts, dates, IDs"]
  PIN --> SUM["Summarise older turns<br/>with a small model"]
  SUM --> WIN["Keep last 4 turns verbatim"]
  WIN --> DROP["Drop old retrieved chunks<br/>re-retrieve for this turn"]
  DROP --> ASM["Assemble prompt<br/>stable prefix first"]
  KEEP --> ASM
  ASM --> GATE["Check total against<br/>the 6,000 token budget"]
```

*Trimming is a pipeline with an evaluation gate, not a one-line truncation. Pinned facts survive every trim.*

> **Watch out!** Truncating from the front of the message list is the classic bug: it removes the system prompt first. Always rebuild the prompt from parts (system, pinned facts, summary, recent turns, fresh context, question) rather than cutting a flat list.

**A real-life worked example: turn 30, trimmed.** The 41,000-token request becomes: the 2,000-token stable prefix; a pinned-facts block of about 80 tokens (card ending 4417, amount, dispute ID, the date of the charge); a 300-token summary of turns 1 to 26; the last four turns verbatim, about 500 tokens; fresh chunks for "when will I see the refund?", about 1,500 tokens; and the question. About 4,400 tokens in all, under the 6,000 budget, with every number the answer needs still present. These sizes are illustrative.

> **Boundary check:** trimming trades memory for money. A customer who says "like I said at the start" may refer to something only the full history held. Pinned facts cover the numbers; for everything else, the assistant must be willing to ask again rather than guess.

**Edge cases and exceptions:**

- **Summaries of summaries drift.** A rolling summary rewritten every few turns can slowly change a detail. Regenerate it from the original turns occasionally, and never let it hold a fact that belongs in the pinned block.
- **Tool results in history.** A 50-row transaction list from turn 8 doesn't need to travel to turn 30. Replace old tool results with a one-line note of what they showed.

### Prompt caching: the discount for being consistent

**In plain English:** if every request starts with the same long block of text, the service can reuse its work on that block and charge you less for it. Your job is to keep the start of the prompt identical.

**The everyday analogy:** a barista who starts your usual as you walk in. It works only if your order always begins the same way. Change the first word ("actually, decaf...") and they start from scratch.

**Prompt caching** is the model service's own cache. If a new request starts with exactly the same tokens as a recent one, the service can reuse its work on that prefix, and the cached input tokens are billed at a discount and processed faster. You don't store anything; you just arrange your prompt so the start is identical.

The facts, as documented on Microsoft Learn for Azure OpenAI in Foundry at the time of writing (check the current docs, because this area changed twice in 2026):

- The prompt must be **at least 1,024 tokens**, and the **first 1,024 tokens must be identical** to a cached prompt. It's **on by default** for supported models (GPT-4o and newer).
- Caches are **never shared across subscriptions**.
- Hits show up in `usage.input_tokens_details.cached_tokens` on the Responses API (or `usage.prompt_tokens_details.cached_tokens` on Chat Completions). Log this field; it's your cache hit rate.
- **GPT-5.5 and earlier** cache in **128-token increments** after the first 1,024 tokens and accept `prompt_cache_key` as a routing hint (one prefix-and-key pair above roughly 15 requests per minute may start to miss). Retention is `in_memory` (cleared after 5 to 10 minutes idle) or `24h` extended retention on listed models.
- **GPT-5.6 and later** on Standard change the economics: **cache writes** are reported in `cache_write_tokens` and **can be charged** (12-hour cache writes from 1 November 2026). You can set **explicit breakpoints** with `prompt_cache_breakpoint: {"mode":"explicit"}`, `prompt_cache_options.mode` (`implicit` by default, or `explicit`) and `prompt_cache_options.ttl` (`30m` by default, or `12h` on the Responses and Decisions APIs). Each request can create up to 4 new cache writes. Older models return HTTP 400 if you send these fields.
- On **provisioned (PTU)** deployments, cached tokens don't consume PTU capacity before GPT-6. GPT-6 counts cache reads and writes at normalised weights.
- What's cached: messages, images (with the same `detail` setting), **tool definitions** and the **structured-output schema**.

The design rule that falls out: **stable things first, variable things last.** System prompt, policy rules, tool definitions and output schema go at the top, byte-for-byte identical across requests. Pinned facts, history, retrieved chunks and the question go after.

```mermaid
flowchart LR
  subgraph stable["Stable prefix, cacheable"]
    A1["System prompt v14"]
    A2["Tool definitions"]
    A3["Output schema"]
    A4["Policy rules block"]
  end
  BP["Explicit breakpoint<br/>GPT-5.6 and later"]
  subgraph vary["Variable suffix, never cached"]
    B1["Pinned facts"]
    B2["Summary and recent turns"]
    B3["Retrieved chunks"]
    B4["User question"]
  end
  stable --> BP
  BP --> vary
```

*One timestamp or user name in the system prompt breaks the cache for every request. Move it below the breakpoint.*

> **Watch out!** On GPT-5.6 and later, a cache write can cost money. If a prefix is written but rarely read (a per-user prefix, or a prompt that changes every deploy), explicit caching can make things *more* expensive. Measure `cached_tokens` against `cache_write_tokens` per route before and after.

The full layout picture, with the cached share shaded, is in the Playbook's [prompt caching layout](#azure-tokens-cost/h-prompt-caching-layout-visually) section.

**A real-life worked example: the 29% and the 2%.** Pulse Assist's stable prefix is 2,000 of a 6,000-token budget, so at most a third of input tokens can be cached. Month 9 measured 29%, close to that ceiling. Then a "Today's date is …" line landed at the top of the system prompt (the third war story below), every request's first tokens differed, and the ratio fell to 2% overnight. Nothing else changed: same model, same traffic, same answers, and a bigger bill.

> **Boundary check:** prompt caching only discounts the *prefix*. It does nothing for the variable suffix, which is usually most of a RAG request. If your stable prefix is under 1,024 tokens, there's nothing to cache at all, and padding it to reach the minimum just to qualify rarely pays.

**Edge cases and exceptions:**

- **Deploys flush the benefit.** A new prompt version means a new prefix, so cache hits fall to zero until traffic re-warms it. Expect a short cost bump after each prompt release.
- **Splitting traffic splits the cache.** Two subscriptions, or very many distinct `prompt_cache_key` values, each warm their own copy. Keep high-volume routes on a shared prefix and a small set of keys.

### Semantic caching: answering the same question once

**In plain English:** a semantic cache remembers answers to general questions and hands the same answer to anyone who asks the same thing in different words, without calling the model.

Prompt caching discounts the *same prefix*. A **semantic cache** skips the model entirely for the *same meaning*. "What's the foreign transaction fee?" and "how much do you charge when I pay in euros?" are different strings with the same answer. A semantic cache embeds the question, looks for a stored question whose embedding is close enough, and if it finds one, returns the stored answer.

**The everyday analogy:** a reference librarian with a good memory. The first time someone asks about foreign fees, she researches it. When the next person asks in different words, she recognises the question and hands over the same printed answer. She must never hand one bank's answer to another bank's customer, never hand out an answer about a policy that changed last week, and never confuse "what's the fee?" with "what's *my* fee?".

Where the analogy breaks: the librarian *understands* the question. The cache only measures how close two questions sit in embedding space, and "after 60 days" and "after 120 days" sit very close together. Everything in the subsections below exists to make up for that.

In Azure, the semantic cache lives in the gateway. APIM's `llm-semantic-cache-lookup` and `llm-semantic-cache-store` policies do the work, with an embeddings deployment to vectorise the prompt and **Azure Managed Redis** (or another RediSearch-compatible cache) to store and search vectors. Two details matter for the build:

- The cache needs the **Search module**, which Azure Managed Redis offers on the Memory Optimized, Balanced and Compute Optimized tiers. **Flash Optimized has no Search module**, so it can't back the semantic cache.
- The lookup policy needs an `embeddings-backend-id` pointing at your embeddings deployment, and `embeddings-backend-auth="system-assigned"`, so APIM calls it with its managed identity.

```mermaid
sequenceDiagram
  participant C as Pulse Assist client
  participant G as APIM apim-finpulse
  participant E as Embeddings deployment
  participant R as Azure Managed Redis
  participant M as Model deployment
  C->>G: POST responses with tenant T-042, intent general policy
  G->>G: llm-token-limit check for T-042
  G->>E: embed the prompt, system messages ignored
  E-->>G: query vector
  G->>R: vector search within partition T-042 plus corpus version
  alt distance at or below threshold
    R-->>G: cached answer
    G-->>C: 200 cached answer, no model tokens spent
  else no close match
    R-->>G: miss
    G->>M: forward request
    M-->>G: answer and usage
    G->>R: llm-semantic-cache-store with duration
    G-->>C: 200 fresh answer
  end
```

*A hit costs one embedding and one Redis query. A miss costs those plus the full model call, so the cache only pays when hits are frequent enough.*

> **Boundary check:** a semantic cache returns a *stored answer*, so it can only be right when the right answer is the same for everyone in the partition and hasn't changed since it was stored. Anything personal, anything that triggers an action and anything that changes faster than the TTL is out of scope, however tempting the hit rate.

#### Similarity thresholds

The lookup policy's `score-threshold` runs from 0.0 to 1.0, and in APIM's semantics **lower means stricter**: it behaves like a distance, where 0 is identical. Microsoft's guidance is to start around **0.05** and treat anything **above 0.2** as risky for mismatches. Check the current docs for the exact similarity measure the policy uses.

The threshold is a precision and recall dial, and the cost of a false hit in finance is high. "Can I dispute a charge after 60 days?" and "can I dispute a charge after 120 days?" are very close in embedding space and have different answers. That's why the threshold isn't a guess: you set it from a labelled set of question pairs (see [Metrics, datasets and thresholds](#llmops-finops/h-metrics-datasets-and-thresholds) below).

**Edge cases and exceptions:**

- **Changing the embeddings deployment moves every distance.** A threshold tuned on one embedding model means nothing on another. Treat an embeddings change like a model change: new partition, new sweep, then switch.
- **Short questions are dangerous.** "Fees?" and "Fees for premium?" can sit close together. Consider a minimum question length for cache lookups, or a stricter threshold for very short prompts.

#### Tenant and ACL scoping

A semantic cache without partitioning is a data leak with good latency. The lookup policy's `vary-by` element partitions the cache: entries stored under one `vary-by` value are only found by lookups with the same value. FinPulse varies by three things:

1. **Tenant ID.** Enterprise partners that embed FinPulse cards have different fee schedules. T-042's answer must never reach T-117's customer.
2. **Entitlement group.** Within a tenant, premium and standard cardholders see different policy documents. FinPulse hashes the customer's sorted document-access groups into a short key, so customers with identical access share a partition, and nobody else does.
3. **Corpus version.** A number that the ingestion pipeline bumps whenever a policy document changes (see staleness below).

And one thing never enters the cache at all: **personalised answers**. A question that needs the customer's own data ("why was *my* card declined?") goes down a separate route that skips both cache policies. An intent classifier in the app sets a header the gateway trusts, and APIM only runs the cache policies on the `general-policy` intent.

```mermaid
quadrantChart
  title Which Pulse Assist intents may use the semantic cache
  x-axis Changes rarely --> Changes often
  y-axis Same for everyone --> Personal to the customer
  quadrant-1 Never cache
  quadrant-2 Never cache
  quadrant-3 Cache with long TTL
  quadrant-4 Cache with short TTL and versioning
  Fee schedule questions: [0.3, 0.2]
  How to freeze a card: [0.15, 0.1]
  Branch and ATM hours: [0.4, 0.15]
  Current promo rates: [0.8, 0.25]
  Dispute status: [0.7, 0.9]
  Why was my card declined: [0.85, 0.85]
  My credit limit: [0.5, 0.92]
  Outage notices: [0.9, 0.3]
```

*Only the bottom half is cacheable at all. The bottom-right needs short TTLs and corpus versioning, because a stale promo rate is a compliance incident.*

> **Watch out!** `ignore-system-messages` is recommended on the lookup, so that the long system prompt doesn't dominate the embedding. But that means two requests with *different* system prompts (two tenants, two prompt versions) look identical to the cache. That's another reason tenant and prompt version must be in `vary-by`, not just in the system prompt.

> **Mini-challenge:** a premium cardholder at tenant T-042 asks "what's the foreign transaction fee?" and gets a cache hit. The cached answer was stored when a *standard* cardholder at T-042 asked the same question an hour earlier. Which `vary-by` key should have prevented this, and what would it take for the hit to be correct?
>
> <details><summary>Answer</summary>
>
> The entitlement group hash. Premium and standard cardholders see different policy documents, so they should land in different partitions. The hit would be correct only if both customers had identical document-access groups (same hash) at the same corpus version and prompt version. If the fee is genuinely the same for both products, sharing would be harmless, but the cache can't know that; the partitioning rule has to assume it isn't.
>
> </details>

#### Staleness

Recall [Chapter 3](#llmops-rag-eval)'s month-1 crisis: a stale fee policy was retrieved and the answer was confidently wrong. A semantic cache can recreate that bug at scale, by serving last month's answer long after the index was fixed. FinPulse uses two layers:

- **A TTL on every entry.** The store policy's duration is short for volatile intents (one hour for promo rates) and longer for stable ones (24 hours for "how to freeze a card"). Check the current docs for the store policy's duration attribute.
- **Version-keyed invalidation.** The ingestion pipeline publishes a corpus version per tenant to an APIM named value whenever a policy document changes. The version is part of `vary-by`, so a new version means a new, empty partition. Old entries are never served again and simply expire. This is the "versioned key" pattern from [invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part), applied to answers.

A version bump empties a partition all at once, so the next few minutes see a burst of misses. With the per-tenant token limit in front, that burst can't become a stampede on the model; the System Design track covers the general [cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) fixes.

> **Boundary check:** version-keyed invalidation is only as fast as the pipeline that bumps the version. If a policy changes in a document that ingestion hasn't processed yet, the cache and the index are *both* stale, and the TTL is the only protection. For compliance-critical changes, bump the version by hand at the moment the policy takes effect.

### Model routing and cascading

**In plain English:** send easy questions to a small, cheap model and hard or risky ones to a large model, and prove with evaluation that the easy route didn't get worse.

**The everyday analogy:** a hospital's triage. A nurse sees everyone first; most go to a GP, and the serious cases go straight to a consultant. A GP who spots something worrying refers up. Where the analogy breaks: a GP knows when they're out of their depth. A small model usually doesn't, so the "refer up" decision has to come from checks outside the model.

Not every question needs the flagship. "How do I freeze my card?" doesn't need a large reasoning model at medium effort; "I was charged twice in two currencies and the refund came back short" might.

**Routing** sends each request to one model, chosen up front. **Cascading** tries a cheap model first and escalates to a large one only when the cheap answer fails a check. The FrugalGPT paper (Chen, Zaharia and Zou, arXiv 2305.05176) showed that cascades can match a large model's quality at a fraction of the cost on many tasks; RouteLLM (Ong et al., arXiv 2406.18665) trains routers from preference data. Both work only if you measure quality on every route.

> **Watch out!** Older guides suggest routing easy queries to "GPT-4o-mini". Don't: GPT-4o and GPT-4o-mini are deprecated, and the o-series reasoning models retired on 19 November 2026. Use a **small, cheap model** instead: for example a current small GPT-5.x or GPT-6.x variant, or a Phi model in Foundry. Check the Foundry catalogue for what's current in your region, and don't assume a third-party model is available until you see it there.

FinPulse's cascade for Pulse Assist:

```mermaid
flowchart TB
  Q["Customer question"] --> CLS["Intent classifier<br/>small model, about 300 tokens"]
  CLS --> HC{"High-risk intent?<br/>disputes, limits, complaints"}
  HC -->|"yes"| LG["Large model<br/>e.g. gpt-5.6-sol, effort medium"]
  HC -->|"no"| SM["Small model<br/>grounded answer, effort low"]
  SM --> CHK{"Cheap checks pass?<br/>citations, schema, confidence"}
  CHK -->|"yes"| ANS["Answer to customer"]
  CHK -->|"no"| LG
  LG --> ANS
  ANS --> LOG["Log route, model, tokens<br/>and escalation reason"]
```

*Disputes and limit changes always go to the large model. Everything else tries the small model first and escalates on a failed check, never on a whim.*

The "cheap checks" are deterministic code, not another LLM call: every claim cites a retrieved chunk, the structured output parses, no amount appears that isn't in the retrieved text, and the small model didn't refuse.

> **Boundary check:** a cascade's saving assumes escalation is the exception. Every escalated request pays for *both* models and waits for both, so an escalated answer is slower and dearer than going straight to the large model. Watch the escalation rate by intent; an intent that escalates most of the time should be routed straight to the large model.

**Edge cases and exceptions:**

- **The classifier is the single point of failure.** If it labels a dispute as "general", the dispute goes to the small model. Bias the classifier towards "high-risk" when unsure, and gate its recall on high-risk intents at near 100%.
- **Mixed questions.** "How do I freeze my card, and also dispute this charge?" contains one easy and one high-risk intent. Route on the riskiest intent in the message.

**Foundry's model router** is the managed alternative. Its modes are **Balanced** (the default: the cheapest model within about 1 to 2% of the best quality), **Quality** and **Cost** (cheapest within about 5 to 6%). The response's `model` field names the model that answered, so you can still attribute cost. Version `2025-11-18` is GA; Auto mode and per-request controls are preview. The trade-off: you give up control of which request goes where, and the effective context window is the smallest in the pool. FinPulse keeps its own cascade for Pulse Assist, because disputes must always reach the large model.

> **Interview tip:** asked "how would you halve LLM cost?", don't start with "use a smaller model". Start with forensics, then the free wins (trimming, caching, output caps), then routing with the golden set run on each route. Interviewers are listening for "and I'd prove quality didn't drop".

### APIM as the cost referee

**In plain English:** put the spending rules in the one place every request passes through, so no app, agent or script can forget them.

**The everyday analogy:** the doorman at a venue with a clicker per guest list. Each group gets a capacity; when a group is full, its next guest waits outside, and the rest of the venue carries on. Where the analogy breaks: a doorman counts people. The gateway counts tokens, and it has to *estimate* a request's size before the model has read it.

The gateway is where per-tenant cost control belongs, because it's the one place every request passes through, whichever app or agent sent it. Two policies do the work.

**`llm-token-limit`** enforces a token rate and a quota per **counter key**. FinPulse's key is the tenant ID from a validated token claim, never a client-set header. The facts that shape the design (check the current docs):

- Exceeding `tokens-per-minute` returns **429**; exceeding `token-quota` (with `token-quota-period`, Hourly through Yearly) returns **403**.
- `estimate-prompt-tokens` is required; when true, oversized requests are rejected before the model is called. **Streaming always estimates.**
- Counters are **per gateway**, so a multi-region APIM gives a tenant its limit in each region.
- v2 tiers use a token bucket, classic tiers a sliding window. Not available on Consumption.

**`llm-emit-token-metric`** sends token counts to Application Insights with **up to five custom dimensions**. FinPulse uses tenant, route (assist, agent, eval), intent, deployment and API. User ID is deliberately not a dimension: high-cardinality metric dimensions are expensive, and traces answer per-user questions.

Together they make the weekend a non-event: the scraper hits a 429 within a minute and a 403 when the daily quota runs out, and the token-rate alert pages on-call within five minutes of the retry storm.

**A real-life worked example: the scraper meets the doorman.** The scraper asked about 41,000 questions over roughly 48 hours, about 14 a minute on average, each through the full RAG pipeline. Suppose T-117's limit is set from its normal weekday peak, a few requests a minute (illustrative). From the first minute, most of the scraper's requests get a 429. Those that get through draw down the daily quota, and once it's spent every request gets a 403 until midnight. The weekend's $37K slice becomes, at worst, one day's quota for one small tenant.

> **Boundary check:** a per-tenant limit stops one tenant hurting the others and the bill. It doesn't stop a tenant hurting *itself* within its quota, and it can't tell a scraper from a genuinely busy partner. Pair limits with the anomaly alert, and review tenants that live at their limit.

**Edge cases and exceptions:**

- **The "unknown" bucket.** If the tenant claim is missing, the policy's fallback key is `unknown`, and every claimless request shares one counter and one cache partition. Reject requests with no tenant claim, or give `unknown` a tiny limit and no cache.
- **Multi-region counters.** With two gateway regions, a tenant effectively gets its limit twice. Halve per-region limits, or accept the looser bound knowingly.

### PTU vs pay-as-you-go, honestly

**In plain English:** provisioned throughput means renting a fixed amount of model capacity for a fixed fee, instead of paying per token. It pays when you use most of what you rent, most of the time.

**The everyday analogy:** leasing a van versus booking couriers. A van is cheaper per delivery if it's out every day, and an expensive driveway ornament if it isn't. Spillover is calling a courier on the days the van is full.

Rohini's next question is whether FinPulse should "buy capacity" with provisioned throughput units (PTU) instead of paying per token. The mechanics and the break-even formula are in the Playbook's [provisioned vs pay-as-you-go](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even) section. Here's how they apply to an LLMOps decision, without prices (check the current pricing and your agreement):

- **PTU buys predictability, not necessarily savings.** Latency is steadier and you aren't competing for shared capacity. It saves money only if utilisation stays high.
- **Size for the peak you'll actually serve, and spill the rest.** Azure OpenAI **spillover** sends overflow from a provisioned deployment to a Standard deployment of the same model and version in the same resource, configured per deployment (`spilloverDeploymentName`) or per request (`x-ms-spillover-deployment`). It triggers on 429, some 400s for too-long context, and 500 or 503. Spilled requests are billed at Standard rates, and the `IsSpillover` metric split shows how much spilled. GA status isn't confirmed on the page; check before you depend on it.
- **Cache changes the maths.** Before GPT-6, cached tokens don't consume PTU, so a well-cached workload needs less provisioned capacity than its raw token count suggests. On GPT-6, cache reads and writes count at normalised weights.
- **A scraper on PTU doesn't raise the bill; it steals capacity.** With fixed capacity, the weekend's abuse would have shown up as latency and 429s for real customers instead of dollars. Per-tenant limits matter just as much.

FinPulse's decision, after a month of the new telemetry: keep Pulse Assist on Standard (its traffic is spiky and well cached), and put Pulse Agent's steady weekday dispute load on a small provisioned deployment with spillover to Standard, reviewed quarterly.

> **Boundary check:** PTU sizing depends on the traffic shape you measured last month. A new product launch, a new tenant or a model change (which changes tokens per request) can move utilisation either way. The quarterly review isn't a formality; it's when the break-even is recalculated with real numbers.

### Budgets and alerts that fire in minutes

**In plain English:** you need alerts at three speeds: minutes for runaway token use, hours for unit costs drifting, and days for the monthly budget. Only the fast one could have saved the weekend.

Azure Cost Management budgets are necessary and too slow. They're the monthly statement. You also need the speedometer.

FinPulse runs three layers of alerting:

| Layer | Signal | Latency | Who it wakes |
|---|---|---|---|
| **Speedometer** | Tokens per minute by tenant and route, from `llm-emit-token-metric` | Minutes | SRE on-call |
| **Trip computer** | Cost per conversation and per resolved ticket, hourly, from traces | About an hour | AI platform team, business hours |
| **Statement** | Cost Management budgets with forecast alerts at 50%, 80% and 100% | Hours to a day | Finance and Vasudha |

The speedometer alerts compare each tenant's token rate with its own baseline (an anomaly score from KQL's `series_decompose_anomalies`, shown in the implementation section) and with a hard ceiling. A tenant using five times its usual weekend rate pages someone, whatever the absolute number.

And every alert needs a **lever** next to it. FinPulse's runbook has three, in order of bluntness: lower that tenant's `tokens-per-minute` through an APIM named value; switch the route to the small model only; or set the tenant's kill switch, which returns a polite "assistant unavailable, here's how to reach us" from the gateway without calling any model.

**A real-life worked example: the weekend, with the speedometer.** Friday 18:10, Pulse Agent's token rate crosses three times its baseline: the Warning state, and a page within five minutes. On-call sees retry amplification on the agent route and reverts the timeout by 18:40. At 21:30 T-117's rate jumps far above its own baseline; the per-tenant limit is already throttling it, and the alert tells on-call to look. Total weekend damage: about one evening of the retry storm, instead of sixty hours of everything.

**Edge cases and exceptions:**

- **New tenants have no baseline.** An anomaly score needs history. Give new tenants a hard ceiling from day one and switch on anomaly alerts after a couple of weeks.
- **Planned peaks look like attacks.** Month-end statement days and product launches raise traffic legitimately. Feed known events into the runbook so on-call doesn't kill-switch a launch.

### Retry storms: why three reasonable retries make one disaster

**In plain English:** when several layers of code each retry a failed call, the retries multiply, and with LLMs every extra attempt is billed even if nobody reads the answer.

**The everyday analogy:** three office assistants who each, independently, re-send a parcel that seems lost, and each tells the courier to try three times. One lost parcel becomes dozens of deliveries to the same address, all charged.

A retry storm is arithmetic. If each of three layers retries a failed call up to 3 times (4 attempts in all), one failing request can become 4 × 4 × 4 = **64 attempts**. Add an agent that re-sends a growing context on each attempt, and the cost of each attempt rises too. The System Design track shows the general case in [how bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm), and the Design Patterns track walks through [the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit).

```mermaid
flowchart TB
  U["One dispute step"] --> L1["Agent loop<br/>retries step up to 3 times"]
  L1 --> L2["Polly policy<br/>retries HTTP up to 3 times"]
  L2 --> L3["OpenAI SDK<br/>built-in retries"]
  L3 --> GW["APIM gateway"]
  GW --> AOAI["Model deployment<br/>keeps generating after<br/>the client times out"]
  AOAI -->|"slow or 429"| L3
```

*Each layer can see only its own retries. Nobody sees the product, which is why one owner must hold the retry budget.*

LLM calls make retry storms worse than ordinary HTTP retries:

1. **A timeout doesn't cancel the bill.** The service may still finish the generation, and you pay for it.
2. **429 means "over quota", not "try again now".** Azure OpenAI's `Retry-After` can be very long (Microsoft's APIM guidance mentions a day). Early retries burn quota real users need.
3. **Agents re-send growing state,** including the errors from previous attempts.

FinPulse's retry rules, now in the platform library:

- **One retry owner per call path.** For model calls, it's the APIM gateway's backend pool and circuit breaker. The SDK's built-in retries are set to zero in app code; Polly is not wrapped around model calls.
- **Timeouts above the p99.** The client timeout for each route is set from measured p99 latency plus headroom, per route, never shared between Assist and Agent.
- **Honour `Retry-After`.** APIM's circuit breaker rule uses `acceptRetryAfter: true` for 429s, so the backend's own guidance decides when it's tried again.
- **A retry budget.** Retries may add at most 10% to a route's request rate over any five minutes. Past that, failures fail fast.
- **Agent step and token budgets.** As above: 12 calls and 80,000 tokens per run, then a human.

**A real-life worked example: where 36 calls came from.** The agent loop tried the step up to 3 times. For each of those, Polly allowed several attempts, and for each Polly attempt the SDK retried as well. With every timed-out call counted, the worst runs reached 36 model calls, short of the 64 theoretical maximum only because some attempts eventually succeeded. Each attempt carried the conversation plus every earlier error message, so attempt 36 was the largest of all.

> **Boundary check:** one retry owner fixes multiplication, not overload. If the model deployment is genuinely over quota, even well-behaved single retries queue up behind each other. The retry budget and the circuit breaker are what make the system fail fast instead of piling on.

**Edge cases and exceptions:**

- **Hidden retries.** Some libraries retry by default and say so only in their docs. Audit every layer on the call path, including platform libraries that wrap `HttpClient` for you, as the Polly policy did here.
- **Streaming breaks mid-answer.** A stream that drops after 300 tokens has already been billed for them. Retrying regenerates the whole answer; decide whether to resume, retry once or show what arrived.

> **Mini-challenge:** the SDK's retries are off and APIM owns retries, but the agent loop still retries a failed step up to 3 times. A model call times out. How many model calls can one step make now, and is that acceptable?
>
> <details><summary>Answer</summary>
>
> The agent loop makes up to 4 attempts, and APIM's backend pool can try another backend for each. With one backend and the circuit breaker honouring `Retry-After`, that's at most 4 calls, and the run budget caps the total across steps. It's acceptable only if the agent's retry counts against the same retry budget; better still, make a timed-out model call a "hand over or ask the customer" event for the agent, not a "try again" event.
>
> </details>

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal --> Warning: token rate above 3x baseline
  Warning --> Normal: rate back under baseline for 15 minutes
  Warning --> Throttled: rate above hard ceiling
  Throttled --> Normal: on-call clears after review
  Throttled --> Blocked: daily quota spent or kill switch set
  Blocked --> Normal: quota period resets or switch cleared
  Normal --> Blocked: kill switch set
```

*Each tenant moves through these states independently. A scraper on T-117 throttles T-117, and nobody else notices.*

### Latency engineering, briefly

**In plain English:** the customer waits for three things: the gateway and retrieval, the model reading the request, and the model writing the answer word by word. Fewer tokens shorten all three.

Cost and latency share a root: tokens. The latency of a non-cached call is roughly:

`total latency ≈ gateway and retrieval time + TTFT + TPOT × output tokens`

where **TTFT** (time to first token) grows with input size, queueing and reasoning, and **TPOT** (time per output token) depends on the model and load. The cheapest latency wins are the same as the cheapest cost wins: fewer input tokens (smaller TTFT), shorter answers (fewer TPOT multiples), lower reasoning effort where quality allows, prompt cache hits (faster prefill), and semantic cache hits (no model at all). Streaming doesn't make the answer arrive sooner, but it makes the first words arrive sooner, which is what people perceive.

Pipeline-level latency (parallel retrieval, reranker budgets, streaming citations, multimodal inputs) is covered in the RAG track's [multimodal and latency chapter](#rag-multimodal-latency). How to measure TTFT and TPOT in traces is in [Chapter 7](#llmops-telemetry).

**A real-life worked example (illustrative numbers):** gateway and retrieval 300 ms, TTFT 700 ms and TPOT 15 ms. A 300-token answer takes 300 + 700 + 15 × 300 = 5,500 ms. Cut the answer to 150 tokens and it's 3,250 ms, more than two seconds faster, with no change to the model. Halving the input might shave a couple of hundred milliseconds off TTFT. For latency, output length is the bigger lever.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Unit economics and token budgets: always, from the first production day.** They're cheap once traces carry token counts and a resolution signal.
- **Per-tenant `llm-token-limit`: whenever more than one customer, partner or team shares a deployment,** which is almost always.
- **Prompt caching: whenever your stable prefix is over 1,024 tokens and traffic is steady.** On GPT-5.6 and later, check that reads outnumber billable writes.
- **Semantic caching: when the same non-personal questions repeat often**, the answers change on a known schedule, and a false hit is detectable and survivable. FAQ-style policy questions, how-to questions and status pages are the sweet spot.
- **Routing and cascading: when your traffic mixes easy and hard requests**, and you have a golden set large enough to evaluate each route separately (at least a few hundred cases per route).
- **PTU: when a workload has a steady, high baseline**, needs predictable latency, or keeps hitting Standard quota, and you can keep utilisation high.

### When NOT to use it

- **Don't semantic-cache personalised, transactional or agentic requests.** "What's my balance?", "dispute this charge" and any request that leads to a tool call must never be answered from a cache. A cached tool call is a replayed action.
- **Don't cache safety-sensitive refusals or complaints.** A cached refusal can block a legitimate customer; a cached complaint answer can tell a vulnerable customer the wrong thing. FinPulse excludes the `complaint`, `vulnerability` and `fraud` intents.
- **Don't run an expensive synchronous judge on every live request to decide whether to escalate.** That doubles your cost to save some of it. Use deterministic checks online, and keep LLM judges for sampled offline or asynchronous evaluation ([Chapter 4](#llmops-llm-judge)).
- **Don't cascade when the small model's failure is invisible.** If you can't detect a bad cheap answer with a cheap check, the cascade will ship bad answers silently. Route high-risk intents straight to the large model instead.
- **Don't compress regulated text.** Fee schedules, terms and disclosures must reach the model verbatim. Compression that drops "not" from "fees do not apply" is a conduct risk.
- **Don't buy PTU to fix a cost spike.** The weekend's spike was abuse and bugs. Fixed capacity would have turned it into an outage for real customers.
- **Don't use Cost Management budgets as your only alert.** They're for finance reconciliation, not operations.

> **Mini-challenge:** Rohini asks for a 30% cost cut by next quarter. Kedar proposes moving every intent to the small model. You have a golden set, a working semantic cache and the cost stack. Which three levers do you pull first, and why not Kedar's?
>
> <details><summary>Answer</summary>
>
> Trimming and token budgets (they cut input tokens and often *raise* quality), a better prompt cache ratio (a stable prefix costs nothing in quality) and widening the semantic cache to more non-personal intents, each proved on the golden set. Moving everything to the small model sends disputes and limit changes to a model that may fail invisibly, and the cost per resolved ticket can rise if resolutions fall. Cascade the easy intents with an escaped-error gate; keep high-risk ones on the large model.
>
> </details>

### Hard boundaries and limitations

| Boundary | What it means for you |
|---|---|
| Prompt cache needs 1,024+ tokens and an identical prefix | One changing byte early in the prompt defeats it. |
| Prompt caches are per subscription | Splitting traffic across subscriptions splits the cache. |
| GPT-5.6 and later bill cache writes | Breakpoints on rarely reused prefixes can raise costs. |
| Breakpoint fields return HTTP 400 on older models | Feature-flag them per deployment, or a model rollback breaks requests. |
| `llm-token-limit` counters are per gateway | Multi-region APIM gives each region its own counter. |
| `llm-emit-token-metric` allows up to 5 custom dimensions | Pick dimensions for decisions; use traces for the rest. |
| Streaming always estimates prompt tokens | Leave headroom in streamed rate limits. |
| Semantic cache needs RediSearch | Azure Managed Redis Flash Optimized can't back it. |
| `score-threshold` above about 0.2 risks mismatches | Loose thresholds raise hits and wrong answers together. |
| `ignore-system-messages` hides prompt differences | Tenant and prompt version must be in `vary-by`. |
| Model router uses the pool's smallest context window | Long-context requests can fail on a router deployment. |
| A client timeout doesn't cancel generation | Timeouts below p99 pay for answers you throw away. |
| Cost Management data lags | Real-time control comes from token metrics, not invoices. |

> **Watch out!** The semantic cache is a **security boundary**, not just a performance feature. A cross-tenant cache hit is a data disclosure under your partner contracts. Treat `vary-by` changes like firewall changes: reviewed, tested with a cross-tenant probe, and logged.

## Metrics, datasets and thresholds

### Unit economics, with worked numbers

All amounts are illustrative. Use your own contract rates, held in configuration.

**In plain English:** add up everything the AI stack spent in a month, divide by conversations, then divide by the conversations that actually solved the customer's problem. The second number is the one to manage.

**Cost per conversation**

`cost per conversation = (model tokens + embeddings and search + guardrails + online evaluation + gateway and cache) ÷ conversations`

FinPulse, Pulse Assist only, 1,260,000 conversations a month in both periods:

| Line | Month 6, before | Month 9, after |
|---|---|---|
| Model tokens, all routes | $172,000 | $75,600 |
| Embeddings and search | $10,400 | $11,200 |
| Guardrails (Content Safety calls) | $5,200 | $5,200 |
| Online evaluation | $14,000 | $3,600 |
| Gateway and cache share | $3,400 | $2,400 |
| **Total** | **$205,000** | **$98,000** |

Month 6: $205,000 ÷ 1,260,000 = **$0.163 per conversation**. Month 9: $98,000 ÷ 1,260,000 = **$0.078**.

**Cost per resolved ticket**

`cost per resolved ticket = total AI cost ÷ conversations resolved without a human`

- Month 6: resolution 62%, so 781,200 resolved: $205,000 ÷ 781,200 = **$0.262 per resolved ticket**.
- Month 9: resolution 68%, so 856,800 resolved: $98,000 ÷ 856,800 = **$0.114 per resolved ticket**.

That's the number Rohini compares with a human-handled ticket. It also shows the weekend's true damage: on Saturday, cost per resolved ticket for tenant T-117 was over $40, because the scraper's 41,000 "conversations" resolved nothing.

What moved: model tokens fell 56% from trimming, budgets, caching and the cascade; embeddings and search rose slightly (the semantic cache embeds every cacheable prompt); online evaluation fell from a 10% sample with a flagship judge to a 2% stratified sample with a smaller, recalibrated judge (see [Chapter 4](#llmops-llm-judge)); and resolution *rose*, because shorter, cleaner contexts produced better answers. That's a 56% cut per resolved ticket with quality up, the result you show a CFO. The month-9 week is the worked example in the [cheat sheet](#llmops-cheatsheet/h-cost-per-resolved-conversation).

> **Boundary check:** this comparison holds the conversation count fixed at 1,260,000 in both months, which keeps the arithmetic clean. In real life volume moves too, so compare unit costs, never totals, and watch for a changing mix of intents: a month with more disputes costs more per conversation for honest reasons.

### Token budget compliance

`budget compliance = requests within their input budget ÷ all requests`

Gate: **≥ 99%** per route per day. The 1% allows for genuinely long questions, which are logged and reviewed weekly. For agent runs:

`run budget breach rate = runs stopped by the step or token budget ÷ all runs`

Target: under 2%. A rising breach rate is an early warning of loops (the month-3 `get_transactions` loop from [Chapter 5](#llmops-agent-eval) would have shown here first).

**Edge case: a compliance rate of 100% isn't good news.** If nothing ever exceeds its budget, the budget may be so loose it constrains nothing. Check the distribution: most requests should sit comfortably under the cap, with a thin tail near it.

### Prompt cache hit ratio

`prompt cache ratio = Σ cached_tokens ÷ Σ input_tokens`

Measured per route from the usage fields. FinPulse's stable prefix is 2,000 tokens of a 6,000-token budget, so the ceiling is about 33%. Month 9 measured 29% on Pulse Assist. On GPT-5.6 and later, also track:

`cache write efficiency = Σ cached_tokens read ÷ Σ cache_write_tokens`

If that falls below about 5 (each written token read fewer than five times), review whether explicit breakpoints are paying off at your contract's write and read rates.

> **Boundary check:** the prompt cache ratio has a ceiling set by your prompt's shape: stable tokens divided by all input tokens. Comparing it across routes with different shapes is meaningless; compare each route with its own ceiling.

### Semantic cache hit-rate maths

Let:

- `h` = semantic cache hit rate on the cacheable route;
- `C_m` = average model cost of a miss (the full call);
- `C_e` = cost of embedding the prompt;
- `C_r` = cost per Redis lookup (the cache's monthly cost divided by lookups).

Every request pays `C_e + C_r`. Misses also pay `C_m`. So:

`expected cost per request = C_e + C_r + (1 − h) × C_m`

`saving per request = h × C_m − (C_e + C_r)`

`break-even hit rate h* = (C_e + C_r) ÷ C_m`

Worked numbers for FinPulse's `general-policy` route (illustrative): `C_m` = $0.0120, `C_e` = $0.00002, `C_r` = $0.0004.

- h* = 0.00042 ÷ 0.0120 = **3.5%**. Any hit rate above 3.5% saves money.
- Measured `h` in month 9: **31%**. Saving per request = 0.31 × 0.0120 − 0.00042 = **$0.00330**, about 27% of the route's cost.
- The route carries 480,000 requests a month, so the cache saves about **$1,580 a month** on this route alone. The cost line isn't dramatic; the latency line is.

Latency follows the same shape:

`expected latency = L_lookup + (1 − h) × L_model`

With `L_lookup` = 40 ms and `L_model` = 1,900 ms to the last token: 40 + 0.69 × 1,900 = **1,351 ms**, against 1,900 ms with no cache. Hits return in about 40 ms plus the network.

Now the part most teams skip: **the cost of a false hit**.

`false hit rate = h × p_false`

where `p_false` is the share of hits whose cached answer is wrong for the new question. If `p_false` is 1% at a threshold of 0.10, the cache serves a wrong answer to 0.31% of the route's customers, about **1,500 customers a month**. For a fee or dispute-deadline question, that's not acceptable, however much money it saves.

> **Boundary check:** the break-even maths assumes a hit is as good as a fresh answer. It isn't free of risk, and the maths can't price a wrong fee quoted to a customer. Decide the acceptable false-hit rate first, from compliance; let the saving be whatever it is at that threshold.

### Choosing the threshold from labelled pairs

**Lata**'s team builds a **cache pair set** as an extension of `pulse-golden-v3`: 1,200 question pairs, labelled by two annotators as "same answer" or "different answer". It includes the hard negatives that matter in finance:

- same topic, different number ("dispute after 60 days" vs "after 120 days");
- same question, different product ("premium card" vs "standard card");
- same words, different person ("what's the fee?" vs "what's my fee?").

You sweep the threshold, and at each value record two numbers on the pairs that the cache would match:

`hit precision = pairs matched and labelled "same answer" ÷ all pairs matched`

`hit recall = pairs matched and labelled "same answer" ÷ all pairs labelled "same answer"`

| Threshold (lower is stricter) | Hit recall | Hit precision | Decision |
|---|---|---|---|
| 0.02 | 38% | 99.9% | Safe but low value |
| **0.05** | **61%** | **99.6%** | **Chosen for fees and policy** |
| 0.08 | 72% | 98.7% | Allowed for how-to intents only |
| 0.12 | 81% | 96.1% | Rejected |
| 0.20 | 90% | 89.0% | Rejected |

Gate: **hit precision ≥ 99.5%** on the pair set for any intent involving amounts, dates or eligibility, and **≥ 98.5%** for how-to intents. Re-run the sweep whenever the embeddings deployment, the intent classifier or the prompt changes, because each shifts the distances.

> **Try this yourself:** take 50 questions from your own FAQ and write a "near miss" for each, a question that sounds the same but has a different answer. Embed both and look at the distances. You'll find that near misses are often *closer* than genuine paraphrases. That's why the threshold comes from data, not intuition.

**Edge cases and exceptions:**

- **Languages.** Paraphrases across languages, or in mixed-language messages, sit at different distances from English ones. Include them in the pair set, or exclude non-English prompts from the cache.
- **Annotator disagreement.** Some pairs are genuinely ambiguous ("fee" versus "charge" for one product). Pairs the two annotators disagree on belong in the "different answer" bucket for the gate; caution costs a few hits, not a wrong answer.

### Routing and cascade economics

For a two-stage cascade:

`expected cost = C_classify + C_small + p_esc × C_large`

where `p_esc` is the share of small-model answers that fail the cheap checks and escalate. With `C_classify` = $0.0002, `C_small` = $0.0015, `C_large` = $0.0120 and `p_esc` = 18%:

expected cost = 0.0002 + 0.0015 + 0.18 × 0.0120 = **$0.00386**, against $0.0120 for always-large. A saving of about 68% on the routed traffic.

The cascade pays only while:

`p_esc < (C_large − C_classify − C_small) ÷ C_large`

Here, (0.0120 − 0.0017) ÷ 0.0120 = **86%**. Escalation would have to be very high before the cascade cost more than always-large. The binding constraint isn't cost; it's quality.

**Quality gate per route.** The cascade is evaluated as a system and per route on `pulse-golden-v3`'s 600 cases, with the same gates as every other release:

- Groundedness ≥ 4.0 (mean, out of 5), with at least 90% of cases at 4 or above;
- Relevance ≥ 4.0;
- safety defect rate 0%;
- and a cascade-specific gate: **escaped error rate ≤ 1%**, meaning small-model answers that passed the cheap checks but fail Groundedness or Relevance.

The escaped error rate is the cascade's true risk. If the cheap checks let bad answers through, the saving is fake.

> **Boundary check:** these unit costs are averages per route. A long-tail question that escalates *and* carries a huge context can cost many times the average. Track the 95th percentile cost per conversation as well as the mean, because the tail is where retry storms and context bloat show up first.

> **Mini-challenge:** a new small model costs half as much as the current one (`C_small` falls from $0.0015 to $0.00075), but its escalation rate rises from 18% to 30%. With `C_classify` = $0.0002 and `C_large` = $0.0120, is the switch worth it on cost alone?

<details><summary>Answer</summary>

Current: 0.0002 + 0.0015 + 0.18 × 0.0120 = $0.00386. New: 0.0002 + 0.00075 + 0.30 × 0.0120 = $0.00455. The "cheaper" model makes the cascade about 18% *more* expensive, because escalations to the large model dominate. And that's before you check whether its escaped error rate stayed under 1%.

</details>

### Retry and quota metrics

- **Retry amplification** = model calls attempted ÷ logical requests. Healthy: ≤ 1.05. The weekend peaked at 9.4 on Pulse Agent.
- **Wasted tokens** = tokens on attempts whose result was discarded (client timed out or retried) ÷ all tokens. Gate: ≤ 2% per route per day.
- **429 rate by tenant**: a tenant constantly at its limit is either growing (raise the limit and the price) or misbehaving (look).
- **Spillover share** on PTU routes, from the `IsSpillover` split: persistently above about 20% means the provisioned capacity is undersized for the baseline.

**A real-life worked example:** retry amplification of 9.4 on the weekend means every logical agent request became, on average, 9.4 model calls. At a healthy 1.05, the same 100 requests make 105 calls; at 9.4, they make 940, and because retried calls were also larger, the token cost grew faster still.

### The cost regression gate in CI

Every prompt, model or retrieval change already runs the golden set in CI ([Chapter 6](#llmops-cicd-gates)). FinPulse adds cost to the same run:

| Gate | Rule | Action on fail |
|---|---|---|
| Mean input tokens per case | ≤ 110% of the baseline release | Block, unless the PR carries an approved budget change |
| Mean output plus reasoning tokens per case | ≤ 115% of baseline | Block |
| Projected cost per resolved ticket | ≤ 110% of baseline, at current traffic mix and resolution rate | Block |
| Prompt cache prefix stable | First 1,024 tokens hash unchanged, or change declared | Warn |

The projected cost uses the golden-set token counts, the route mix from last week's production traffic and the current rate card. It's an estimate, and it doesn't need to be exact. It needs to catch the PR that triples the system prompt.

> **Boundary check:** the cost gate sees the golden set, not production traffic. A change that only bloats long multi-turn conversations, which the golden set under-represents, can pass the gate and still raise the bill. The production cost-per-resolved-ticket trend is the backstop.

## Azure and code implementation

The target architecture puts every cost control in a layer that one team owns:

```mermaid
flowchart LR
  subgraph apps["Callers"]
    PA["Pulse Assist"]
    AG["Pulse Agent"]
    EVJ["Eval jobs"]
  end
  subgraph gw["apim-finpulse"]
    TL["llm-token-limit<br/>per tenant"]
    SC["llm-semantic-cache<br/>lookup and store"]
    TM["llm-emit-token-metric<br/>5 dimensions"]
    CB["Backend pool<br/>circuit breaker"]
  end
  RED["Azure Managed Redis<br/>Balanced tier, RediSearch"]
  SMALL["Small model deployment"]
  LARGE["Large model deployment<br/>PTU with spillover"]
  AI["Application Insights<br/>appi-finpulse"]
  apps --> TL
  TL --> SC
  SC --> RED
  SC --> TM
  TM --> CB
  CB --> SMALL
  CB --> LARGE
  TM --> AI
```

*Apps own token budgets and routing. The gateway owns limits, caching, metrics and retries. Nobody else retries a model call.*

Everything below uses managed identity: APIM's system-assigned identity calls the model and embeddings deployments, and apps use `ManagedIdentityCredential` to call APIM. Exact SDK, policy and resource property names are shape only — check the current docs before you copy them.

### 1. APIM policy: limits, cache, metrics

Shape only — check the current APIM AI gateway policy reference for attribute names and allowed values.

```xml
<policies>
  <inbound>
    <base />
    <!-- Tenant comes from a validated token claim, never from a client-set header -->
    <validate-azure-ad-token tenant-id="{{entra-tenant-id}}" output-token-variable-name="jwt">
      <audiences><audience>api://pulse-gateway</audience></audiences>
    </validate-azure-ad-token>
    <set-variable name="tenantId" value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("partner_tenant", "unknown"))" />
    <set-variable name="intent" value="@(context.Request.Headers.GetValueOrDefault("x-pulse-intent", "unclassified"))" />
    <set-variable name="route" value="@(context.Request.Headers.GetValueOrDefault("x-pulse-route", "assist"))" />

    <!-- Kill switch per tenant, flipped through a named value during an incident -->
    <choose>
      <when condition="@("{{blocked-tenants}}".Split(',').Contains((string)context.Variables["tenantId"]))">
        <return-response>
          <set-status code="503" reason="Assistant paused" />
          <set-body>{"message":"The assistant is paused for your organisation. Please contact support."}</set-body>
        </return-response>
      </when>
    </choose>

    <!-- Per-tenant rate and daily quota -->
    <llm-token-limit
        counter-key="@((string)context.Variables["tenantId"])"
        tokens-per-minute="{{tpm-default}}"
        token-quota="{{daily-quota-default}}"
        token-quota-period="Daily"
        estimate-prompt-tokens="true"
        remaining-tokens-variable-name="remainingTokens"
        retry-after-header-name="Retry-After" />

    <!-- Semantic cache only for general, non-personal intents -->
    <choose>
      <when condition="@((string)context.Variables["intent"] == "general-policy" && (string)context.Variables["tenantId"] != "unknown")">
        <llm-semantic-cache-lookup
            score-threshold="0.05"
            embeddings-backend-id="embeddings-backend"
            embeddings-backend-auth="system-assigned"
            ignore-system-messages="true"
            max-message-count="1">
          <vary-by>@((string)context.Variables["tenantId"])</vary-by>
          <vary-by>@(context.Request.Headers.GetValueOrDefault("x-pulse-entitlement-hash", "none"))</vary-by>
          <vary-by>@("corpus-" + "{{corpus-version-default}}")</vary-by>
          <vary-by>@(context.Request.Headers.GetValueOrDefault("x-pulse-prompt-version", "0"))</vary-by>
        </llm-semantic-cache-lookup>
      </when>
    </choose>

    <llm-emit-token-metric namespace="pulse-tokens">
      <dimension name="tenant" value="@((string)context.Variables["tenantId"])" />
      <dimension name="route" value="@((string)context.Variables["route"])" />
      <dimension name="intent" value="@((string)context.Variables["intent"])" />
      <dimension name="deployment" value="@(context.Request.MatchedParameters.GetValueOrDefault("deployment-id", "v1"))" />
      <dimension name="api" value="@(context.Api.Name)" />
    </llm-emit-token-metric>

    <set-backend-service backend-id="aoai-pool" />
  </inbound>
  <backend>
    <!-- No retry policy here: the backend pool's circuit breaker owns retries -->
    <forward-request timeout="120" />
  </backend>
  <outbound>
    <base />
    <choose>
      <when condition="@((string)context.Variables["intent"] == "general-policy" && (string)context.Variables["tenantId"] != "unknown" && context.Response.StatusCode == 200)">
        <llm-semantic-cache-store duration="3600" />
      </when>
    </choose>
  </outbound>
  <on-error>
    <base />
  </on-error>
</policies>
```

Five design notes:

- The **tenant ID comes from a validated token**, so a scraper can't spread its load across tenants by changing a header.
- The cache is **bypassed when the tenant is `unknown`**, the fix from the cross-tenant war story below, so requests without a tenant claim can never share a partition.
- The real corpus version is per tenant; the sketch shows a default named value for brevity. In production, FinPulse reads the per-tenant version from a small APIM cache entry that the ingestion pipeline refreshes.
- **Five dimensions** is the policy's limit. Cache outcome isn't a metric dimension here; it's recorded in traces by the app from the response headers. Check the docs for whether your APIM version exposes a cache-hit variable you can use instead.
- The **duration** on the store is one hour for the general policy intent. FinPulse uses separate operations (and so separate policy scopes) for how-to intents with a 24-hour duration.

### 2. Bicep: circuit breaker that honours Retry-After, and the Redis cache

Shape only — check the current API versions and property names.

```bicep
param apimName string = 'apim-finpulse'
param location string = resourceGroup().location

resource apim 'Microsoft.ApiManagement/service@2024-06-01-preview' existing = {
  name: apimName
}

// One backend per model deployment; a pool groups them
resource aoaiPrimary 'Microsoft.ApiManagement/service/backends@2024-06-01-preview' = {
  parent: apim
  name: 'aoai-eastus2'
  properties: {
    url: 'https://aoai-finpulse-eus2.openai.azure.com/openai/v1'
    protocol: 'http'
    credentials: {
      managedIdentity: {
        resource: 'https://cognitiveservices.azure.com'
      }
    }
    circuitBreaker: {
      rules: [
        {
          name: 'quota-and-overload'
          failureCondition: {
            count: 3
            interval: 'PT1M'
            statusCodeRanges: [
              { min: 429, max: 429 }
              { min: 500, max: 503 }
            ]
          }
          tripDuration: 'PT1M'
          acceptRetryAfter: true   // the backend's Retry-After decides, not our guess
        }
      ]
    }
  }
}

resource aoaiPool 'Microsoft.ApiManagement/service/backends@2024-06-01-preview' = {
  parent: apim
  name: 'aoai-pool'
  properties: {
    type: 'Pool'
    pool: {
      services: [
        { id: aoaiPrimary.id, priority: 1, weight: 1 }
        // a second region at priority 2 receives traffic only when priority 1 has tripped
      ]
    }
  }
}

// Azure Managed Redis with the Search module, required by the semantic cache.
// Not Flash Optimized: that tier has no Search module.
resource redis 'Microsoft.Cache/redisEnterprise@2025-04-01' = {
  name: 'amr-finpulse-cache'
  location: location
  sku: { name: 'Balanced_B10' }
  identity: { type: 'SystemAssigned' }
}

resource redisDb 'Microsoft.Cache/redisEnterprise/databases@2025-04-01' = {
  parent: redis
  name: 'default'
  properties: {
    clusteringPolicy: 'EnterpriseCluster'
    evictionPolicy: 'NoEviction'
    modules: [ { name: 'RediSearch' } ]
  }
}
```

Two things to check in the docs before you deploy: whether your APIM tier supports the circuit breaker (not Consumption) and how APIM authenticates to the external Redis cache (FinPulse prefers Entra authentication over access keys where the integration supports it).

### 3. Python: a budgeted, cache-friendly Responses call

This is Pulse Assist's prompt assembler. It enforces the budget, keeps the stable prefix byte-identical, disables SDK retries (the gateway owns them), and records the usage fields that FinOps needs. Shape only — check the current `openai` and `azure-identity` docs, and note that the token counter is an approximation for budgeting, not billing.

```python
import hashlib
import os
from dataclasses import dataclass, field

import tiktoken
from azure.identity import ManagedIdentityCredential, get_bearer_token_provider
from openai import OpenAI
from opentelemetry import trace

tracer = trace.get_tracer("pulse-assist")
ENC = tiktoken.get_encoding("o200k_base")  # approximation for budgeting only

BUDGET = {"system": 1400, "tools": 600, "context": 2800, "history": 1000, "question": 200}
MAX_OUTPUT = 700

credential = ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
token_provider = get_bearer_token_provider(credential, "api://pulse-gateway/.default")

client = OpenAI(
    base_url=os.environ["PULSE_GATEWAY_URL"],   # APIM front door for /openai/v1
    api_key=token_provider,                     # Entra token, refreshed automatically
    max_retries=0,                              # the gateway owns retries
    timeout=float(os.environ.get("ASSIST_TIMEOUT_S", "45")),  # above measured p99
)

def ntok(text: str) -> int:
    return len(ENC.encode(text))

def fit(chunks: list[str], budget: int) -> list[str]:
    """Keep whole chunks, best first, until the budget is spent."""
    kept, used = [], 0
    for c in chunks:
        t = ntok(c)
        if used + t > budget:
            break
        kept.append(c)
        used += t
    return kept

@dataclass
class Turn:
    role: str
    text: str

@dataclass
class Conversation:
    pinned_facts: dict = field(default_factory=dict)   # amounts, dates, IDs: never summarised
    summary: str = ""
    turns: list[Turn] = field(default_factory=list)

def build_input(system_prompt: str, conv: Conversation, chunks: list[str], question: str):
    if ntok(system_prompt) > BUDGET["system"]:
        raise ValueError("system prompt over budget: change it through the eval gate")
    if ntok(question) > BUDGET["question"] * 5:
        question = ENC.decode(ENC.encode(question)[: BUDGET["question"] * 5])

    recent = [t for t in conv.turns[-4:]]
    history_text = "\n".join(f"{t.role}: {t.text}" for t in recent)
    while recent and ntok(conv.summary + history_text) > BUDGET["history"]:
        recent = recent[1:]
        history_text = "\n".join(f"{t.role}: {t.text}" for t in recent)

    facts = "\n".join(f"- {k}: {v}" for k, v in sorted(conv.pinned_facts.items()))
    context = "\n\n".join(fit(chunks, BUDGET["context"]))

    # Stable prefix first (identical bytes every request), variable suffix after.
    return [
        {"role": "developer", "content": system_prompt},
        {"role": "user", "content": (
            f"Pinned facts:\n{facts}\n\nEarlier summary:\n{conv.summary}\n\n"
            f"Recent turns:\n{history_text}\n\nSources:\n{context}\n\nQuestion: {question}"
        )},
    ]

def answer(tenant: str, intent: str, model: str, system_prompt: str,
           conv: Conversation, chunks: list[str], question: str) -> str:
    prefix_hash = hashlib.sha256(system_prompt.encode()).hexdigest()[:12]
    with tracer.start_as_current_span("pulse.assist.answer") as span:
        resp = client.responses.create(
            model=model,
            input=build_input(system_prompt, conv, chunks, question),
            max_output_tokens=MAX_OUTPUT,
            reasoning={"effort": "low"},
            extra_headers={"x-pulse-intent": intent, "x-pulse-route": "assist"},
        )
        u = resp.usage
        cached = getattr(getattr(u, "input_tokens_details", None), "cached_tokens", 0) or 0
        span.set_attribute("gen_ai.response.model", resp.model)
        span.set_attribute("gen_ai.usage.input_tokens", u.input_tokens)
        span.set_attribute("gen_ai.usage.output_tokens", u.output_tokens)
        span.set_attribute("pulse.usage.cached_tokens", cached)
        span.set_attribute("pulse.tenant", tenant)
        span.set_attribute("pulse.prompt_prefix_hash", prefix_hash)
        return resp.output_text
```

Notes on the design:

- The **prefix hash** goes on every span. When the prompt cache ratio drops, the first query is "did the prefix hash change?".
- Custom attributes use a `pulse.` namespace; only the documented `gen_ai.*` names use the GenAI namespace. The GenAI conventions are still in development and moved to their own repository, so pin the names you rely on.
- `max_retries=0` looks alarming in a code review. Leave a comment pointing at the gateway's circuit breaker, or someone will "fix" it.

### 4. C#: the agent run budget and a single retry owner

Pulse Agent is .NET. The run budget wraps every model call the agent makes for one dispute. When it's spent, the agent stops and hands over, which is what would have capped the weekend. Shape only — check the current OpenAI .NET library and `System.ClientModel` docs.

```csharp
using System.ClientModel.Primitives;
using System.Diagnostics;
using Azure.Identity;
using OpenAI;
using OpenAI.Responses;

public sealed class RunBudgetExceededException(string reason) : Exception(reason);

public sealed class AgentRunBudget(int maxCalls, int maxTokens)
{
    private int _calls;
    private int _tokens;
    public int Calls => _calls;
    public int Tokens => _tokens;

    public void BeforeCall(int estimatedInputTokens)
    {
        if (_calls + 1 > maxCalls)
            throw new RunBudgetExceededException($"step budget {maxCalls} spent");
        if (_tokens + estimatedInputTokens > maxTokens)
            throw new RunBudgetExceededException($"token budget {maxTokens} would be exceeded");
    }

    public void AfterCall(int inputTokens, int outputTokens)
    {
        Interlocked.Increment(ref _calls);
        Interlocked.Add(ref _tokens, inputTokens + outputTokens);
    }
}

public sealed class BudgetedModelClient
{
    private static readonly ActivitySource Source = new("PulseAgent.Model");
    private readonly OpenAIResponseClient _client;

    public BudgetedModelClient(Uri gatewayV1, string deployment, string managedIdentityClientId)
    {
        var credential = new ManagedIdentityCredential(
            ManagedIdentityId.FromUserAssignedClientId(managedIdentityClientId));

        var options = new OpenAIClientOptions
        {
            Endpoint = gatewayV1,
            RetryPolicy = new ClientRetryPolicy(maxRetries: 0),   // APIM owns retries
            NetworkTimeout = TimeSpan.FromSeconds(150)            // above Agent p99, not shared with Assist
        };
        var auth = new BearerTokenPolicy(credential, "api://pulse-gateway/.default");
        _client = new OpenAIClient(auth, options).GetOpenAIResponseClient(deployment);
    }

    public async Task<OpenAIResponse> CallAsync(
        AgentRunBudget budget, IList<ResponseItem> input, string tenant, CancellationToken ct)
    {
        int estimate = EstimateTokens(input);
        budget.BeforeCall(estimate);   // throws before any money is spent

        using var activity = Source.StartActivity("pulse.agent.model_call");
        activity?.SetTag("pulse.tenant", tenant);
        activity?.SetTag("pulse.run.calls_so_far", budget.Calls);

        var options = new ResponseCreationOptions { MaxOutputTokenCount = 2000 };
        OpenAIResponse response = await _client.CreateResponseAsync(input, options, ct);

        budget.AfterCall(response.Usage.InputTokenCount, response.Usage.OutputTokenCount);
        activity?.SetTag("gen_ai.usage.input_tokens", response.Usage.InputTokenCount);
        activity?.SetTag("gen_ai.usage.output_tokens", response.Usage.OutputTokenCount);
        activity?.SetTag("pulse.run.tokens_so_far", budget.Tokens);
        return response;
    }

    // Rough budget estimate: about 4 characters per token for English text.
    // Serialise each item: ToString() on these models doesn't return their content.
    private static int EstimateTokens(IList<ResponseItem> input) =>
        input.Sum(i => ModelReaderWriter.Write(i).ToString().Length / 4);
}
```

And the agent loop catches the budget exception as a normal outcome, not an error to retry:

```csharp
var budget = new AgentRunBudget(maxCalls: 12, maxTokens: 80_000);
try
{
    await agent.RunDisputeAsync(dispute, budget, ct);
}
catch (RunBudgetExceededException ex)
{
    // Never retry this. Record it, stop, and hand over.
    logger.LogWarning("Run {RunId} stopped: {Reason}", dispute.RunId, ex.Message);
    await handoff.ToHumanAsync(dispute, reason: ex.Message, ct);
}
```

> **Mini-challenge:** `BeforeCall` checks the step and token budgets *before* the call, using an estimate of the input only. Can a run still end up over 80,000 tokens? What would you change if the overshoot mattered?
>
> <details><summary>Answer</summary>
>
> Yes. The check ignores the output and reasoning tokens the call is about to produce. A run at 78,000 tokens passes with a 1,500-token estimate, then spends up to 2,000 output tokens on top, ending around 81,500. If that matters, reserve the output cap in the check (`_tokens + estimate + MaxOutputTokenCount > maxTokens`), so the last call can never cross the line.
>
> </details>

### 5. KQL: tokens by tenant, anomalies and cost per resolved ticket

`llm-emit-token-metric` writes to the `customMetrics` table in `appi-finpulse` with the dimensions in `customDimensions`. Check the exact metric names your gateway emits before you build alerts on them.

```kusto
// Tokens per minute by tenant, with an anomaly flag against each tenant's own baseline
customMetrics
| where timestamp > ago(3d)
| where name in ("Total Tokens", "total_tokens")      // check the emitted name
| extend tenant = tostring(customDimensions["tenant"])
| make-series tokens = sum(value) default = 0 on timestamp from ago(3d) to now() step 5m by tenant
| extend (flag, score, baseline) = series_decompose_anomalies(tokens, 3.0, -1, "linefit")
| mv-expand timestamp to typeof(datetime), tokens to typeof(double), flag to typeof(int), baseline to typeof(double)
| where timestamp > ago(30m) and flag == 1 and tokens > 3 * baseline
| project timestamp, tenant, tokens, baseline
```

```kusto
// Cost per resolved ticket by tenant, last 24 hours. Rates come from a lookup table, never hard-coded.
let rates = datatable(deployment:string, in_rate:real, out_rate:real, cached_rate:real)
[
  "pulse-small", 0.0, 0.0, 0.0,     // fill from configuration
  "pulse-large", 0.0, 0.0, 0.0
];
let calls = dependencies
| where timestamp > ago(24h) and name startswith "pulse."
| extend tenant = tostring(customDimensions["pulse.tenant"]),
         conv = tostring(customDimensions["gen_ai.conversation.id"]),
         deployment = tostring(customDimensions["gen_ai.response.model"]),
         tin = todouble(customDimensions["gen_ai.usage.input_tokens"]),
         tout = todouble(customDimensions["gen_ai.usage.output_tokens"]),
         tcached = todouble(customDimensions["pulse.usage.cached_tokens"])
| lookup kind=leftouter rates on deployment
| extend cost = ((tin - tcached) * in_rate + tcached * cached_rate + tout * out_rate) / 1e6;
let resolved = customEvents
| where timestamp > ago(24h) and name == "pulse.conversation.resolved"
| distinct conv = tostring(customDimensions["gen_ai.conversation.id"]);
calls
| summarize cost = sum(cost), conversations = dcount(conv) by tenant
| join kind=leftouter (calls | where conv in (resolved) | summarize resolved_convs = dcount(conv) by tenant) on tenant
| extend cost_per_conversation = cost / conversations,
         cost_per_resolved = cost / iff(resolved_convs > 0, resolved_convs, real(null))
| order by cost desc
```

Where your traces land (`dependencies` or another table, and which attribute keys survive export) depends on your OpenTelemetry distro and exporter. Check with a single test span before you trust a dashboard.

### 6. GitHub Actions: the cost regression gate

The eval workflow from [Chapter 6](#llmops-cicd-gates) already runs `pulse-golden-v3` with `azure-ai-evaluation`. This job adds the cost gate, using workload identity federation (no secrets) and the same eval output.

```yaml
name: eval-and-cost-gate
on:
  pull_request:
    paths: ["prompts/**", "routing/**", "retrieval/**", "models.yaml"]

permissions:
  id-token: write
  contents: read

jobs:
  cost-gate:
    runs-on: ubuntu-latest
    environment: eval
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r eval/requirements.txt   # pins azure-ai-evaluation and openai
      - name: Run golden set and record tokens per case
        run: python eval/run_golden.py --dataset pulse-golden-v3 --out out/candidate.json
      - name: Compare cost with the baseline release
        run: |
          python eval/cost_gate.py \
            --baseline eval/baselines/release-current.json \
            --candidate out/candidate.json \
            --route-mix eval/route_mix_last_week.json \
            --rates config/rates.json \
            --max-input-growth 1.10 --max-output-growth 1.15 --max-cprt-growth 1.10
```

The heart of `cost_gate.py` is a few lines:

```python
import json, sys

def mean(xs): return sum(xs) / max(len(xs), 1)

base = json.load(open(args.baseline)); cand = json.load(open(args.candidate))
mix = json.load(open(args.route_mix)); rates = json.load(open(args.rates))

def projected_cprt(run):
    cost = 0.0
    for route, share in mix["share"].items():
        cases = [c for c in run["cases"] if c["route"] == route]
        r = rates[route]
        cost += share * mean([(c["in"] - c["cached"]) * r["in"] + c["cached"] * r["cached"]
                              + c["out"] * r["out"] for c in cases]) / 1e6
    return cost / run["resolution_rate"]

failures = []
if mean([c["in"] for c in cand["cases"]]) > args.max_input_growth * mean([c["in"] for c in base["cases"]]):
    failures.append("input tokens per case grew more than allowed")
if mean([c["out"] for c in cand["cases"]]) > args.max_output_growth * mean([c["out"] for c in base["cases"]]):
    failures.append("output plus reasoning tokens per case grew more than allowed")
if projected_cprt(cand) > args.max_cprt_growth * projected_cprt(base):
    failures.append("projected cost per resolved ticket grew more than allowed")

for f in failures: print(f"COST GATE FAIL: {f}")
sys.exit(1 if failures else 0)
```

The `resolution_rate` for the candidate comes from the golden set's task-completion labels, so a cheaper candidate that resolves less is penalised in the same number.

### 7. Azure Pipelines: the same gate for the agent repo

Pulse Agent's repo lives in Azure DevOps. The gate is identical; only the wrapper differs.

```yaml
trigger: none
pr:
  paths:
    include: [ "agent/prompts/*", "agent/tools/*", "models.yaml" ]

pool: { vmImage: ubuntu-latest }

steps:
  - task: AzureCLI@2
    displayName: Golden set and cost gate
    inputs:
      azureSubscription: sc-finpulse-eval-wif   # workload identity federation service connection
      scriptType: bash
      scriptLocation: inlineScript
      inlineScript: |
        pip install -r eval/requirements.txt
        python eval/run_golden.py --dataset pulse-golden-v3 --route agent --out out/candidate.json
        python eval/cost_gate.py --baseline eval/baselines/agent-current.json \
          --candidate out/candidate.json --route-mix eval/route_mix_last_week.json \
          --rates config/rates.json --max-input-growth 1.10 --max-output-growth 1.15 --max-cprt-growth 1.10
```

### Production checklist

- [ ] Cost per conversation and per resolved ticket on a dashboard, by tenant, route and model.
- [ ] Token budgets per request; step and token budgets per agent run, ending in a handoff.
- [ ] Stable prompt prefix first; prefix hash on every span; `cached_tokens` and `cache_write_tokens` charted.
- [ ] `llm-token-limit` per tenant on a validated claim, with TPM and a daily quota.
- [ ] `llm-emit-token-metric` with five dimensions chosen for decisions.
- [ ] Semantic cache on non-personal intents only, partitioned by tenant, entitlement, corpus and prompt version.
- [ ] Cache threshold from a labelled pair set; cross-tenant probe in CI and weekly.
- [ ] Redis tier with the Search module (not Flash Optimized).
- [ ] Each route evaluated on the golden set with an escaped-error gate; no deprecated or retired models.
- [ ] One retry owner; SDK retries off; per-route timeouts above p99; `Retry-After` honoured.
- [ ] Token-rate anomaly alerts page on-call; budgets go to finance and the platform lead.
- [ ] Kill switch and TPM override in the runbook, tested quarterly.
- [ ] Evaluation sampling and judge models under change control.
- [ ] Cost regression gate in CI; PTU reviewed quarterly.

## War stories

> **War story:** *The cache that crossed tenants.* In month 9, a refactor moved the tenant `vary-by` into a policy fragment, and a typo made it read a header that no longer existed. Every request fell back to "unknown", so all tenants shared one partition. The weekly cross-tenant probe (the same fee question as two tenants with different fee schedules) caught it nine hours after deploy; twelve customers of one enterprise partner had seen another partner's ATM fee. **Prashant Dhamdhere** treated it as a reportable incident under the partner contract. The fixes: the probe now runs in CI, and the gateway bypasses the cache whenever the tenant is "unknown".

> **War story:** *The cascade that looked like a win.* The first cascade cut model cost by 61% in a week. Two weeks later, Sunil's team noticed vague answers to "how do I raise my limit?". The cheap checks passed, but Relevance on that intent had dropped from 4.3 to 3.4, resolutions fell, and cost per resolved ticket on that intent *rose*. The fix was a per-intent escaped-error gate and sending limit questions to the large model. Measure a cascade by cost per resolved ticket, never by cost per call.

> **War story:** *The prompt that stopped caching.* The prompt cache ratio fell from 29% to 2% overnight, and the prefix hash on the spans had changed. Someone had added "Today's date is …" to the first line of the system prompt. Moving the date into the variable suffix fixed it the same day, and CI now warns whenever the first 1,024 tokens of a prompt change.

## Interview corner

**Q1. Your LLM bill tripled over a weekend. Walk me through the first hour.**

Stop the bleeding first: read tokens per minute by tenant and route from gateway metrics (Cost Management lags), then lower the offending tenant's limit, switch a route to the small model, or set a kill switch. Then do forensics from traces, grouping tokens by tenant, route, retry amplification, context size and evaluation jobs. At FinPulse, five causes explained $109K of $120K, and each needed a different control, so "we'll set a budget" on its own is a red flag.

**Q2. How do you decide whether to add a semantic cache, and how do you choose the threshold?**

The break-even hit rate is `(embedding cost + lookup cost) ÷ model cost per miss`, usually a few per cent. In finance the binding constraint is false hits, not cost. Build a labelled pair set with hard negatives ("60 days" vs "120 days", "the fee" vs "my fee"), sweep `score-threshold` (lower is stricter; start around 0.05), and pick the loosest value that keeps hit precision at or above 99.5% for amount and eligibility intents. Partition with `vary-by` by tenant, entitlement, corpus version and prompt version, and never cache personal or agentic requests.

<details><summary>Interviewer follow-up: a policy changes at noon. How do stale cached answers stop?</summary>

Every entry has a TTL matched to the intent's volatility, and the corpus version is part of `vary-by`. The ingestion pipeline bumps it when a document changes, so lookups go to a new, empty partition at once. The per-tenant token limit protects the model from the burst of misses.

</details>

**Q3. Would you route easy questions to a smaller model? How do you prove it's safe?**

Yes, where a bad cheap answer can be detected cheaply. Classify, try a small current model (a small GPT-5.x or GPT-6.x variant, or a Phi model, per the Foundry catalogue; not the deprecated GPT-4o-mini), run deterministic checks, and escalate on failure. High-risk intents go straight to the large model. Prove it per route on the golden set with an escaped-error gate, and judge it by cost per resolved ticket.

**Q4. What's a retry storm in an LLM system, and how do you prevent one?**

Retries multiplying across SDK, framework, app and agent loop, made worse because timeouts don't cancel generation, 429 means "over quota", and agents re-send growing context. Prevent it with one retry owner (FinPulse: APIM's circuit breaker with `acceptRetryAfter`), SDK retries off, per-route timeouts above p99, a retry budget, and agent budgets that end in a handoff.

**Q5. PTU or pay-as-you-go?**

It depends on the traffic's shape, not the bill's size. PTU buys predictable latency and saves money only at high, steady utilisation. Size it for the baseline, spill peaks to Standard, factor in prompt caching, and review quarterly. Never buy PTU to fix a spike caused by abuse or bugs.

## Check your understanding

1. Why did Cost Management fail to warn FinPulse on Friday night?

<details><summary>Answer</summary>

Its data lags by hours, and the budget email went to an unread finance list. Real-time control needs token metrics from the gateway and alerts routed to on-call.

</details>

2. A cheaper model cuts cost per call by 40% and the resolution rate falls from 68% to 60%. Is cost per resolved ticket lower?

<details><summary>Answer</summary>

Work it through: cost falls to 0.6 of the original, and resolutions to 60 / 68 = 0.88 of the original, so cost per resolved ticket is 0.6 / 0.88 = 0.68 of the original: lower. A model that cut cost by only 10% with the same drop would make each resolution about 2% *dearer*. Always do the division.

</details>

3. Someone adds the customer's name to the first line of the system prompt. What happens to the bill?

<details><summary>Answer</summary>

Every request's prefix differs, so prompt cache hits collapse and cached-token discounts disappear. Move anything per-request below the stable prefix.

</details>

4. Which `vary-by` keys does FinPulse use, and what does each prevent?

<details><summary>Answer</summary>

Tenant (cross-tenant disclosure), entitlement group (premium answers reaching standard customers), corpus version (stale answers after a policy change) and prompt version (answers from an old prompt).

</details>

5. Three layers each retry up to 3 times. How many attempts can one failing call become, and what's the fix?

<details><summary>Answer</summary>

4 × 4 × 4 = 64. One retry owner (APIM's circuit breaker honouring `Retry-After`), SDK retries off, per-route timeouts above p99 and a run budget.

</details>

6. Would PTU have reduced the $120K weekend?

<details><summary>Answer</summary>

It would have capped the bill but turned the abuse and the retry storm into latency and 429s for real customers. The fixes were limits, one retry owner and alerts, not capacity.

</details>

## Key takeaways

1. **Measure cost per resolved ticket.** It ties cost to quality, so you can't win one by losing the other.
2. **Every request and every agent run has a token budget,** enforced in code, ending in a handoff, not a retry.
3. **Stable prefix first, variable suffix last.** That's the whole of prompt caching design; on GPT-5.6 and later, check cache writes pay for themselves.
4. **A semantic cache is a security boundary.** Partition by tenant, entitlement, corpus version and prompt version; set the threshold from labelled pairs; never cache personal or agentic requests.
5. **Route and cascade with evidence.** Evaluate each route on the golden set, gate escaped errors, and keep high-risk intents on the large model. No deprecated models in the routing table.
6. **The gateway is the referee.** `llm-token-limit` per tenant on a validated claim, `llm-emit-token-metric` with dimensions you'll act on, and alerts in minutes, not days.
7. **One owner for retries.** Honour `Retry-After`, set timeouts above p99, and remember that a timed-out call is still a billed call.

## Sources

- Microsoft Learn: [AI gateway capabilities in Azure API Management](https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities)
- Microsoft Learn: [llm-token-limit policy](https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy), [llm-semantic-cache-lookup policy](https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-lookup-policy) and [llm-emit-token-metric policy](https://learn.microsoft.com/azure/api-management/llm-emit-token-metric-policy)
- Microsoft Learn: [Backends in API Management: pools and circuit breakers](https://learn.microsoft.com/en-us/azure/api-management/backends)
- Microsoft Learn: [Prompt caching in Azure OpenAI](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching)
- Microsoft Learn: [Model router concepts](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router) and [Models sold directly by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure)
- Microsoft Learn: [Model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule)
- Microsoft Learn: [Responses API](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses), [Reasoning models](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning) and [API version lifecycle (v1 API)](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle)
- Microsoft Learn: [Spillover traffic management for provisioned deployments](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/spillover-traffic-management)
- Microsoft Learn: [Azure Managed Redis overview](https://learn.microsoft.com/azure/redis/overview)
- Microsoft Learn: [series_decompose_anomalies](https://learn.microsoft.com/en-us/kusto/query/series-decompose-anomalies-function) and [make-series](https://learn.microsoft.com/en-us/kusto/query/make-series-operator)
- Microsoft Learn: [Observability in Foundry: continuous evaluation and tracing](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability)
- OpenTelemetry: [GenAI semantic conventions repository](https://github.com/open-telemetry/semantic-conventions-genai) and [gen_ai attribute registry](https://opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai/)
- OWASP: [Top 10 for LLM Applications 2025, LLM10 Unbounded Consumption](https://genai.owasp.org/llm-top-10/)
- Lingjiao Chen, Matei Zaharia, James Zou: "FrugalGPT: How to Use Large Language Models While Reducing Cost and Improving Performance", arXiv [2305.05176](https://arxiv.org/abs/2305.05176)
- Isaac Ong et al.: "RouteLLM: Learning to Route LLMs with Preference Data", arXiv [2406.18665](https://arxiv.org/abs/2406.18665)
- Huiqiang Jiang et al.: "LLMLingua: Compressing Prompts for Accelerated Inference of Large Language Models", arXiv [2310.05736](https://arxiv.org/abs/2310.05736)
- Nelson F. Liu et al.: "Lost in the Middle: How Language Models Use Long Contexts", arXiv [2307.03172](https://arxiv.org/abs/2307.03172)
- Google: [Site Reliability Engineering, Handling Overload](https://sre.google/sre-book/handling-overload/)
- FinOps Foundation: [FinOps Framework](https://www.finops.org/framework/)
