---
title: Chapter 9 · AI FinOps, latency engineering and semantic caching
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How a $120K weekend token bill happened at FinPulse, and how to stop the next one with unit economics, token budgets, context trimming, prompt caching, tenant-scoped semantic caching in APIM and Azure Managed Redis, model cascades, per-tenant token limits, honest PTU decisions, real-time budget alerts and retry storm prevention.
---

It was a quiet weekend. No alarm rang, and nobody was called. On Monday at 07:40, an email arrives with one picture and one question: "Is this real?" After this chapter, you can say what one solved problem costs. And you hear within minutes, not days, when a machine spends too much.

## Learning objectives

After reading this page, you'll be able to:

- Measure cost per conversation and per resolved ticket
- Set a token budget for every request and agent run
- Use prompt caching and semantic caching safely
- Route requests to the cheapest model that passes the gate
- Stop retries from multiplying

## In short

What makes the bill grow, and seven ways to control it.

An LLM bill is like a taxi meter that runs on words. Three things move the meter:

- every word you send (input tokens);
- every word the model writes (output tokens);
- every word it thinks silently (reasoning tokens).

The meter does not know if the trip was useful. A retry that throws away its answer costs the same as an answer the customer reads. A scraper (a program that collects data automatically) asking 40,000 policy questions costs the same as 40,000 real customers.

So **AI FinOps** (managing AI cost) is mostly engineering, not accounting. You can change cost in your code, your gateway and your prompts:

1. **Measure the right unit:** **cost per conversation** and, better, **cost per resolved ticket** (solved customer problem), by tenant (customer group), route and model.
2. **Set token limits on purpose:** every request and every agent run has a written token budget, and stops when it is used up.
3. **Send fewer tokens:** shorten history and limit retrieved chunks (pieces of documents). Put the part of the prompt that never changes first, so **prompt caching** can give a discount.
4. **Don't answer the same question twice:** use a **semantic cache** in Azure API Management (APIM), stored in Azure Managed Redis. (It reuses an answer for a question with the same meaning.) Keep it separate by tenant and permissions, and clear it when source documents change.
5. **Use the cheapest model that passes the gate.** **Route** (choose a model per request) and **cascade** (try a small model first). Test each route with the golden set (trusted test questions).
6. **Put a guard at the door:** APIM's `llm-token-limit` for each tenant, and `llm-emit-token-metric` to watch the bill grow in real time.
7. **Never let retries multiply:** one owner for retries, a limit on retries, and respect for the `Retry-After` header (how long the service asks you to wait).

Delay is linked to cost, because the same tokens cause both. An answer from the cache is both the cheapest and the fastest answer you can give.

> 🔗 **Deep dive:** this chapter assumes you know what a token is and how pricing works. The basics (token types, the cost formula, deployment types and the provisioned break-even) are in the Azure AI Playbook's [Tokens and cost engineering](#azure-tokens-cost). Caching theory (how long entries live, removing old entries, many requests missing at once) is in System Design's [Distributed caching](#sd-caching). Delay inside a RAG pipeline (retrieval, reranking, streaming) is in the RAG track's [multimodal and latency chapter](#rag-multimodal-latency). This chapter is about running all of that in production, with quality checks around every cost change.

## Words you need

| Word | Simple meaning |
|---|---|
| Token | A small piece of text. Models read, write and charge by tokens |
| Reasoning tokens | Tokens the model uses to think. You pay for them but do not see them |
| FinOps | Managing and reducing cloud or AI cost |
| Unit economics | The cost of one useful result, such as one solved problem |
| Token budget | The most tokens a request or run may use |
| Prompt caching | A discount when the start of the prompt is the same as before |
| Semantic cache | Reuse an old answer for a question with the same meaning |
| TTL | Time to live: how long a cache entry is kept |
| Routing | Choosing which model handles a request |
| Cascading | Try a cheap model first, then a bigger one if needed |
| Retry storm | Many layers trying again, so calls multiply |
| Circuit breaker | Code that stops calls for a while after many failures |
| 429 | The error that means "too many requests" |
| TPM | Tokens per minute |
| PTU | Provisioned throughput unit: model capacity you reserve and pay for |

## The production AI crisis

First comes the bill. Then comes the harder question: why did nobody hear it?

### Month 7, Monday 07:40: the email from Seema

**Seema**, FinPulse's CFO (finance head), does not send long emails. This one has a screenshot of the Azure cost view and one line: *"Is this real? $120K since Friday evening. Our whole AI budget for the quarter was $900K."*

It is real. The Cost Management view shows a sharp jump. The Azure OpenAI line for `finpulse-prod` is usually a few thousand dollars a day.

From Friday 18:00 it rises and stays high all weekend. Cost data in Cost Management is not real-time. It can be hours late (check the current docs for your contract type).

So the first budget alert email arrived on **Sunday afternoon**, sent to a finance email list that nobody reads at weekends.

**Anita** calls an emergency meeting for 08:30. **Suresh** brings the telemetry (system data). **You** bring a whiteboard and one rule: nobody guesses; we read the traces.

At 08:31 Suresh puts the token chart on the big screen. It is not a short peak. It is a long flat high level, more than fifty hours long, at six times Friday's level. "So it's still happening?" Seema asks. Suresh checks the last five minutes. "No. It stopped last night. On its own."

### The forensics

FinPulse fixed its tracing in month 5 (see [Chapter 7](#llmops-telemetry)). So every model call records `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, the deployment, the route and a tenant ID. That is the only reason the investigation takes three hours instead of three weeks. Suresh groups the weekend's tokens by cause and multiplies by the contract's prices per token (illustrative):

```mermaid
pie title Where the $120K weekend went, illustrative
  "Retry storm in Pulse Agent" : 51
  "Scraping through tenant T-117" : 37
  "Context bloat on real conversations" : 13
  "Normal weekend traffic" : 11
  "Continuous evaluation sampling at 100 percent" : 8
```

*Only $11K of the $120K was normal business. The other $109K came from four separate failures, and no single control would have caught all four.*

Here is each part, in the order the team found them.

**1. The retry storm ($51K).** On Friday at 17:55, a settings change cut the model timeout (how long to wait) from 120 seconds to 20 seconds. This made sense for Pulse Assist's short streamed answers.

But Pulse Agent shared the setting, and its dispute flows send long inputs to a reasoning model. A third of agent calls now took longer than 20 seconds. The client gave up, but **the model kept working and FinPulse kept paying**. Then the retries started:

- the OpenAI SDK retried the call that timed out (its built-in retry);
- the agent's own tool loop treated the failure as "try the step again";
- a Polly retry rule, which a shared platform library added to every outgoing HTTP call, retried it too;
- and the agent sent the **whole conversation** again. It grew with every failed step, because error messages were added to it.

There were three layers of retries. Each was sensible alone, but together they multiplied. The worst runs made 36 model calls for one dispute, and each call was bigger than the one before.

**2. The scraper ($37K).** Small business accounts and large partners can call Pulse Assist through an integration. Tenant **T-117**, a small business account, had connected it to a public web page, and the gateway had no limit per tenant.

A script asked about 41,000 reworded questions about fees, limits and rules between Friday night and Sunday. Prompt Shields did not flag them, because they were not attacks. They were only expensive.

Each one ran the full RAG pipeline (search plus answer) and a large model.

**3. Context that grew too big ($13K).** Old conversation turns were never removed. Turn 30 of one dispute chat carried every earlier turn, every retrieved chunk and all the tool descriptions. That is about 41,000 input tokens to answer "thanks, and when will I see the refund?".

**4. Evaluation left at full ($8K).** **Swati**'s team runs continuous evaluation in Foundry on a sample of live traffic. During an investigation, someone raised the sample rate to 100%, with the most expensive model as judge, and nobody changed it back. Every scraper request and retried agent call was judged too. Evaluations cost tokens.

**5. The normal weekend ($11K).** This is what the bill should have been.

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
    07.40 : Seema emails the screenshot
    08.30 : War room opens and the timeout is reverted
    11.30 : Forensics complete, four failures found
```

*All weekend, the model service did exactly what it was asked. Every failure was in FinPulse's own system: what it asked for, how often, and for whom.*

The 429 errors on Saturday morning should have slowed things down. Azure OpenAI was saying "over your limit", sometimes with a long `Retry-After`. Instead, every retry layer read 429 as "try again soon".

The agent's own retries took the capacity that real Pulse Assist customers needed. **Pankaj**'s customer success team logged 300 "assistant is slow" complaints before anyone connected them to the bill.

### What the review found

Anita runs the review without blaming anyone. The engineer who changed the timeout was fixing a real Pulse Assist problem. Nothing told him the setting was shared. Nothing tested the agent with it. Nothing would have stopped the cost once it started. The system allowed it.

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

Seema asks the question every CFO asks: "What should this assistant cost, per customer, when it's working?" Nobody can answer. That is the real finding, and it is where you start.

> **Aha!** Finding 9 is the cause of the other eight. If you do not know what a solved ticket *should* cost, you cannot tell a $120K weekend from a busy one. Unit economics change "the bill is high" into "cost per resolved ticket went from $0.26 to $4.10 on Saturday, and this route caused it".

> **War story:** public reports of surprise cloud AI bills have the same pattern again and again. There is a leaked key or a key visible in the client app, no limit per key, and billing alerts that arrive a day late. OWASP lists this risk as LLM10 Unbounded Consumption (use with no limit). The Security track covers the attack side in [LLM10 Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption). This chapter covers the cost engineering.

## How it works under the hood

We follow the money through one conversation. Then we add one control after the other.

> [!CAUTION]
> A semantic cache can show one customer's answer to another. Keep it separate by tenant and permissions.

### The cost stack of one conversation

**In plain English:** one answer on the customer's screen is paid for by many separate token charges, and most are invisible. To spend less, first learn which part of the request costs what.

**The everyday analogy:** think of a talk with Pulse Assist as a restaurant order. The customer sees one plate. The kitchen sees a list with many lines:

| Restaurant line | Real cost |
|---|---|
| A starter nobody ordered, served every time | The system prompt (fixed instructions) |
| A bread basket that keeps being refilled | Conversation history |
| Ingredients fetched from the store room | Retrieved chunks |
| The chef's thinking time | Reasoning tokens |
| The plate itself | Output tokens |
| A food critic tasting a sample | Evaluation |

FinOps means reading that list line by line.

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

*In a RAG turn, input tokens are most of the count. Output and reasoning tokens usually cost most per token. The other costs are small per call but never zero.*

Three facts guide every decision in this chapter:

- **Input is sent again every turn.** Even when the Responses API links turns with `previous_response_id`, earlier turns are processed as input again. Turn 30 pays for turns 1 to 29.
- **Reasoning tokens are invisible but billed** as output, and they count towards `max_output_tokens`. `reasoning.effort` changes cost as much as quality.
- **Input is read all at once; output is written one token at a time.** Cutting output saves time fastest. Cutting large inputs saves the most money.

Where the restaurant analogy breaks: a restaurant does not charge you again for the bread with your second course. An LLM does. Every turn buys everything on the list again. That is why history and context raise costs faster than anyone expects.

**A real-life worked example: turn 1 against turn 30.** On turn 1 of a dispute chat, the input is about 5,000 tokens. This is the 2,000-token fixed start, about 2,800 tokens of retrieved chunks and a short question. By turn 30, with nothing removed, the same request carries 29 earlier turns. It also carries the retrieved chunks of every earlier turn and the tool descriptions again. That is about 41,000 tokens to answer "thanks, and when will I see the refund?". The question is shorter than in turn 1, but its bill is eight times bigger.

> **Boundary check:** this cost list shows where tokens go, not what they are worth. A large retrieved context that turns a wrong answer into a right one is money well spent. Always read the costs next to quality numbers before you cut anything.

**Edge cases and exceptions:**

- **Tool descriptions travel with every turn.** Twenty long tool schemas (format descriptions) can be bigger than the question. Send only the tools needed for the current request, and keep their descriptions short.
- **Images and files have their own token rules.** A photo of a statement can cost more than the text around it. The cost depends on the detail setting. Check the current docs for the image token formula before you set a budget.

Prices change, so this chapter never states them. Keep prices in settings, as the [universal cost formula](#azure-tokens-cost/h-part-4-the-universal-cost-formula) section shows.

### Unit economics: cost per conversation and per resolved ticket

**In plain English:** do not ask "how much did the AI cost?". Ask "how much did each solved customer problem cost?". The second number falls only when you get cheaper *without* getting worse.

**The everyday analogy:** a taxi firm that measures fuel per finished trip, not fuel per kilometre. A driver who drives round the block can use little fuel per kilometre and a lot per trip.

A token count is what you put in. A cost per **result** is what a business can manage. FinPulse tracks two units:

- **Cost per conversation**: everything the AI system spent on one conversation, from first to last message, including search, evaluation sampling and telemetry.
- **Cost per resolved ticket**: total AI cost divided by the conversations that ended **solved without a person**. The customer's need must be met, shown by a signal, not just "the chat ended". The [cheat sheet](#llmops-cheatsheet) calls the same number cost per resolved conversation.

Seema cares about the second one, because she can compare it directly with a ticket handled by a person. If you make the assistant cheaper by making it worse, fewer problems are solved, so cost per resolved ticket rises. This one number includes both cost and quality.

> **Aha!** Cost per resolved ticket works for cost like the RAG triad (three checks together) works for quality: you cannot improve one side and ignore the other. A cheaper model that lowers the solve rate from 68% to 60% can make each solved problem *more* expensive, even though every call got cheaper.

How do you know a ticket was solved? FinPulse uses three signals, most trusted first:

1. **A completed action**: the agent filed the dispute, or the customer clicked the direct link in the answer.
2. **No handover to a person and no repeat contact within 72 hours** from the same customer on the same topic.
3. **A thumbs-up**, sampled and checked, because thumbs are unreliable.

These signals already feed the feedback loop from [Chapter 7](#llmops-telemetry). FinOps only divides by them.

> **Boundary check:** cost per resolved ticket is only as honest as the "resolved" signal. If "resolved" silently includes customers who gave up, a worse assistant looks cheaper. For example, somebody closes the chat in anger and never writes again. In the numbers, that's a happy customer. Check a sample of "resolved" conversations every month, as Swati checks judge scores.

**Edge cases and exceptions:**

- **One problem, three conversations.** A customer who comes back twice about the same dispute is one ticket, not three. The 72-hour rule is for this. Group by customer and topic before you divide.
- **Shared costs.** Embeddings (number lists for meaning), Redis and the gateway serve every tenant. Share their cost by each tenant's share of requests. Write the rule down and keep it the same, or you cannot compare one month with another.

### Token budgets: a spending limit for every request and every run

**In plain English:** decide in advance how many tokens each part of a request may use, and enforce it in code. Stop cleanly when an agent run has used its amount.

**The everyday analogy:** a home budget with envelopes. Rent, food and fun each have an envelope. When the fun envelope is empty, the evening out waits. Where the analogy breaks: you cannot borrow from next month's envelope in the middle of a request. You must check the budget *before* the call, because the meter starts as soon as the call starts.

A **token budget** is a written limit, enforced in code, for each part of a request. Without one, every part grows until something breaks. The prompt team adds examples. The search team raises top-K (the number of results). The product team keeps more history. Nobody owns the total.

This is FinPulse's budget for one Pulse Assist turn (illustrative numbers that you would tune with evaluation):

```mermaid
pie title Pulse Assist input budget per turn, 6,000 tokens
  "System prompt and policy rules" : 1400
  "Tool and output schema definitions" : 600
  "Retrieved chunks, up to 6" : 2800
  "Trimmed history and summary" : 1000
  "User question" : 200
```

*The budget is an agreement between teams. If the prompt team wants 300 more tokens, another part gives up 300, or the change goes through the quality gate with its cost shown.*

There are three more limits besides the input budget:

- **Output limit.** `max_output_tokens` of 700 for Pulse Assist. It covers the visible answer plus reasoning at `low` effort. The writing guide asks for short answers, and the `verbosity` (answer length) setting, where the model supports it, can help too.
- **Limit per conversation.** 60,000 tokens over all turns. After that, the assistant summarises and offers a person.
- **Limit per agent run.** Pulse Agent gets 12 model calls and 80,000 tokens per dispute. When either is used up, the run stops, records why, and hands over to a person. This one rule would have stopped the worst run in the retry storm after a third of its calls. It would have cost well under a third, because the later calls were the biggest.

The budget controls quality as well as cost. Look at "Lost in the Middle" (Liu et al., arXiv 2307.03172). It showed that models use information at the start and end of a long input better than information in the middle. So adding more context can make answers worse as well as more expensive.

**A real-life worked example: the agent budget against the weekend.** The worst retry-storm run made 36 calls, each bigger than the last. With the budget of 12 calls and 80,000 tokens, it stops at whichever limit comes first. If each early call used about 7,000 tokens (illustrative), the token limit stops it around call 11 or 12. Either way, the run ends with a handover and a recorded reason instead of 24 more calls.

> **Boundary check:** budgets limit damage; they do not find causes. A run that always reaches its budget shows a loop or a bad tool, like the `get_transactions` loop in chapter 5. Track how often the limit is reached, and treat a rise as a bug report.

**Edge cases and exceptions:**

- **Counting is not billing.** A local tokenizer (a token counter) only estimates the model's count, and languages other than English often use more tokens per word. Leave spare room, and compare with the `usage` fields the service returns.
- **A budget that cuts silently.** Cutting the question or a policy chunk to fit can give a confident wrong answer. Fail clearly, or summarise, but never silently remove the important part.

### Context trimming and prompt compression

**In plain English:** when a conversation gets long, send the model a shorter version. This has the recent turns in full, a summary of the rest, and the key facts kept exactly.

**The everyday analogy:** meeting notes instead of a recording. Nobody replays a three-hour meeting to find the decision. They read the notes, where actions (names, dates, amounts) are written exactly, never reworded.

When a conversation is bigger than its budget, you have four tools, from cheapest to cleverest:

| Technique | How it works | Saves | Risk |
|---|---|---|---|
| **Sliding window** | Keep the last N turns verbatim, drop older ones | A lot, instantly | Forgets facts from early turns ("my card ends 4417") |
| **Rolling summary** | Replace older turns with a short summary, updated every few turns | Most of the history cost | The summary can drop or distort a detail; it costs a small-model call |
| **Retrieved-context hygiene** | Don't carry old turns' chunks forward; re-retrieve for the new question; dedupe; cap chunk length | Often the biggest single saving in RAG | Re-retrieval adds a search call |
| **Prompt compression** | Remove low-information tokens from long context with a small model (for example the LLMLingua family, Jiang et al., arXiv 2310.05736) | 2× to several times on long documents, per the papers | Can remove the one number that mattered; must be evaluated |

The Responses API also offers **compaction** (through `responses.compact` or `context_management.compact_threshold`) to make long stored conversations smaller. It is handy. But treat it like any other summariser: run the golden set before and after you turn it on.

FinPulse has a strict rule for money facts: **pin, don't summarise**. Amounts, dates, the last four card digits and dispute IDs are copied into a small "facts so far" block that is never shortened. Everything else can be cut.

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

*Shortening is a series of steps with a quality check, not a one-line cut. Pinned facts stay through every cut.*

> **Watch out!** A classic bug is cutting from the front of the message list: it removes the system prompt first. Always build the prompt again from parts (system, pinned facts, summary, recent turns, new context, question). Do not cut a flat list.

**A real-life worked example: turn 30, shortened.** The 41,000-token request becomes:

- the 2,000-token fixed start;
- a pinned facts block of about 80 tokens (card ending 4417, amount, dispute ID, date of the charge);
- a 300-token summary of turns 1 to 26;
- the last four turns word for word, about 500 tokens;
- new chunks for "when will I see the refund?", about 1,500 tokens;
- and the question.

In total about 4,400 tokens, under the 6,000 budget, with every number the answer needs. These sizes are illustrative.

> **Boundary check:** shortening saves money but loses memory. A customer who says "like I said at the start" may mean something only the full history had. Pinned facts cover the numbers. For everything else, the assistant must be ready to ask again, not guess.

**Edge cases and exceptions:**

- **Summaries of summaries change.** A summary that is rewritten every few turns can slowly change a detail. Sometimes build it again from the original turns, and never let it hold a fact that belongs in the pinned block.
- **Tool results in history.** A list of 50 transactions from turn 8 does not need to travel to turn 30. Replace old tool results with a one-line note of what they showed.

### Prompt caching: the discount for being consistent

**In plain English:** if every request starts with the same long block of text, the service can reuse its work on that block and charge you less. Your job is to keep the start of the prompt exactly the same.

**The everyday analogy:** a coffee maker who starts your usual drink as you walk in. It works only if your order always starts the same way. Change the first word ("actually, decaf...") and they start again from nothing.

**Prompt caching** is the model service's own cache. If a new request starts with exactly the same tokens as a recent one, the service reuses its work on that start (the prefix). The cached input tokens are billed at a discount and processed faster.

You store nothing. You only arrange the prompt so that the start is the same.

These are the facts from Microsoft Learn for Azure OpenAI in Foundry at the time of writing (check the current docs, because this area changed twice in 2026):

- The prompt must be **at least 1,024 tokens**, and the **first 1,024 tokens must be identical** to a cached prompt. It is **on by default** for supported models (GPT-4o and newer).
- Caches are **never shared across subscriptions**.
- Cache hits appear in `usage.input_tokens_details.cached_tokens` on the Responses API (or `usage.prompt_tokens_details.cached_tokens` on Chat Completions). Record this field; it is your cache hit rate.
- **GPT-5.5 and earlier** cache in **128-token steps** after the first 1,024 tokens. They accept `prompt_cache_key` as a routing hint (one prefix-and-key pair above about 15 requests per minute may start to miss). Storage is `in_memory` (cleared after 5 to 10 minutes without use) or `24h` extended storage on listed models.
- **GPT-5.6 and later** on Standard change the costs. **cache writes** are reported in `cache_write_tokens` and **can be charged** (12-hour cache writes from 1 November 2026). You can set **explicit breakpoints** (mark where the cached part ends) with `prompt_cache_breakpoint: {"mode":"explicit"}`. Other settings are `prompt_cache_options.mode` (`implicit` by default, or `explicit`) and `prompt_cache_options.ttl`. The `ttl` value is `30m` by default, or `12h` on the Responses and Decisions APIs. Each request can create up to 4 new cache writes. Older models return HTTP 400 if you send these fields.
- On **provisioned (PTU)** deployments, cached tokens do not use PTU capacity before GPT-6. GPT-6 counts cache reads and writes with adjusted weights.
- What is cached: messages, images (with the same `detail` setting), **tool definitions** and the **structured-output schema** (the required answer format).

The design rule is: **things that stay the same go first; things that change go last.** The system prompt, policy rules, tool descriptions and output schema go at the top. They are exactly the same, byte for byte, in every request. Pinned facts, history, retrieved chunks and the question go after.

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

*One time stamp or user name in the system prompt breaks the cache for every request. Move it below the breakpoint.*

> **Watch out!** On GPT-5.6 and later, writing to the cache can cost money. A prefix may be written but rarely read, for example a prefix per user, or a prompt that changes with every deployment. Then explicit caching can make things *more* expensive. Measure `cached_tokens` against `cache_write_tokens` for each route before and after.

A full picture of the layout, with the cached part shaded, is in the Playbook's [prompt caching layout](#azure-tokens-cost/h-prompt-caching-layout-visually) section.

**A real-life worked example: the 29% and the 2%.** Pulse Assist's fixed start is 2,000 of a 6,000-token budget. So at most a third of input tokens can be cached. Month 9 measured 29%, close to that maximum. Then a "Today's date and time is …" line was added at the top of the system prompt (the third war story below). Now the first tokens of every request were different. The cached share fell to 2% overnight. Nothing else changed: same model, same traffic, same answers, and a bigger bill.

> **Boundary check:** prompt caching gives a discount only on the *start* of the prompt. It does nothing for the changing part after it, which is usually most of a RAG request. If your fixed start is under 1,024 tokens, nothing can be cached. Adding filler text only to reach the minimum is rarely worth it.

**Edge cases and exceptions:**

- **Deployments remove the benefit for a while.** A new prompt version means a new start, so cache hits fall to zero until traffic fills the cache again. Expect costs to rise a little after each prompt release.
- **Splitting traffic splits the cache.** Two subscriptions, or very many different `prompt_cache_key` values, each build their own copy. Keep busy routes on a shared start and a few keys.

### Semantic caching: answering the same question once

**In plain English:** a semantic cache remembers answers to general questions. It gives the same answer to anyone who asks the same thing in different words, without calling the model.

Prompt caching gives a discount for the *same start text*. A **semantic cache** skips the model completely for the *same meaning*. "What's the foreign transaction fee?" and "how much do you charge when I pay in euros?" are different text with the same answer.

A semantic cache turns the question into an embedding. It looks for a stored question whose embedding is close enough. If it finds one, it returns the stored answer.

**The everyday analogy:** a librarian with a good memory. The first time someone asks about foreign fees, she researches it. When the next person asks in different words, she knows the question and gives the same printed answer. She must never:

- give one bank's answer to another bank's customer;
- give an answer about a rule that changed last week;
- confuse "what's the fee?" with "what's *my* fee?".

Where the analogy breaks: the librarian *understands* the question. The cache only measures how close two questions are as embeddings, and "after 60 days" and "after 120 days" are very close. Everything in the parts below is there to deal with that.

In Azure, the semantic cache is in the gateway. APIM's `llm-semantic-cache-lookup` and `llm-semantic-cache-store` policies do the work. They use an embeddings deployment to turn the prompt into numbers, and **Azure Managed Redis** (or another cache that works with RediSearch) to store and search them. Two details matter when you build it:

- The cache needs the **Search module**, which Azure Managed Redis has on the Memory Optimized, Balanced and Compute Optimized tiers. **Flash Optimized has no Search module**, so it cannot hold the semantic cache.
- The lookup policy needs an `embeddings-backend-id` that points to your embeddings deployment, and `embeddings-backend-auth="system-assigned"`, so APIM calls it with its managed identity.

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

*A hit (found in cache) costs one embedding and one Redis query. A miss (not found) costs those plus the full model call. So the cache is worth it only when hits are frequent enough.*

> **Boundary check:** a semantic cache returns a *stored answer*. So it can be right only when the right answer is the same for everyone in the partition (group) and has not changed since it was stored. Anything personal, anything that starts an action and anything that changes faster than the TTL is out, however good the hit rate looks.

#### Similarity thresholds

The lookup policy's `score-threshold` goes from 0.0 to 1.0. In APIM, **lower means stricter**: it works like a distance, where 0 means identical. Microsoft advises starting around **0.05** and treating anything **above 0.2** as likely to give wrong matches. Check the current docs for the exact similarity measure the policy uses.

The limit balances precision (hits that are correct) against recall (matches found), and a wrong hit is expensive in finance. "Can I dispute a charge after 60 days?" and "can I dispute a charge after 120 days?" are very close as embeddings and have different answers.

So do not guess the limit. Set it from a set of question pairs labelled by people (see [Metrics, datasets and thresholds](#llmops-finops/h-metrics-datasets-and-thresholds) below).

**Edge cases and exceptions:**

- **Changing the embeddings deployment changes every distance.** A limit set for one embedding model means nothing for another. Treat an embeddings change like a model change: new partition, new tests, then switch.
- **Short questions are risky.** "Fees?" and "Fees for premium?" can be close. Think about a minimum question length for cache lookups, or a stricter limit for very short prompts.

#### Tenant and ACL scoping

A semantic cache with no separation is a data leak that happens fast. The lookup policy's `vary-by` element splits the cache into partitions. An entry stored under one `vary-by` value is found only by lookups with the same value. FinPulse splits by three things:

1. **Tenant ID.** Large partners that show FinPulse cards have different fees. T-042's answer must never reach T-117's customer.
2. **Entitlement group (what the user may see).** In one tenant, premium and standard cardholders see different policy documents. FinPulse makes a short key (a hash) from the customer's sorted document access groups. Customers with the same access share a partition, and nobody else does.
3. **Corpus version.** The corpus is the set of documents. The loading pipeline raises this number whenever a policy document changes (see old answers below).

One thing never goes into the cache: **personal answers**. A question that needs the customer's own data ("why was *my* card declined?") takes a separate route that skips both cache policies. A small classifier in the app finds the intent (what the user wants) and sets a header that the gateway trusts.

APIM runs the cache policies only for the `general-policy` intent.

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

*Only the bottom half can be cached at all. The bottom right needs short TTLs and corpus versions, because an old special-offer rate is a compliance incident.*

> **Watch out!** `ignore-system-messages` is recommended on the lookup, so that the long system prompt does not control the embedding. But then two requests with *different* system prompts (two tenants, two prompt versions) look the same to the cache. So tenant and prompt version must be in `vary-by`, not only in the system prompt.

> **Mini-challenge:** a premium cardholder at tenant T-042 asks "what's the foreign transaction fee?" and gets a cache hit. The answer was stored an hour earlier when a *standard* cardholder at T-042 asked the same question. Which `vary-by` key should have stopped this, and when would the hit be correct?
>
> <details><summary>Answer</summary>
>
> The entitlement group hash. Premium and standard cardholders see different policy documents, so they should be in different partitions. The hit is correct only if both customers had the same document access groups (same hash), the same corpus version and the same prompt version. If the fee really is the same for both products, sharing would do no harm. But the cache cannot know that, so the rule must assume it is not the same.
>
> </details>

#### Staleness

Remember [Chapter 3](#llmops-rag-eval)'s month-1 crisis: an old fee rule was retrieved and the answer was confidently wrong. A semantic cache can create the same bug at large scale, by giving last month's answer long after the index was fixed. FinPulse uses two protections:

- **A TTL on every entry.** The store time is short for intents that change often (one hour for special-offer rates). It is longer for stable ones (24 hours for "how to freeze a card"). Check the current docs for the store policy's duration attribute.
- **Removal by version number.** Whenever a policy document changes, the loading pipeline publishes a new corpus version per tenant to an APIM named value. The version is part of `vary-by`, so a new version means a new, empty partition. Old entries are never used again and just expire. This is the "versioned key" pattern from [invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part), used for answers.

A new version empties a partition all at once, so the next few minutes have many misses. The token limit per tenant stops this from flooding the model. The System Design track covers general fixes for a [cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) (many requests missing at once).

> **Boundary check:** removal by version is only as fast as the pipeline that raises the version. A rule may change in a document that has not been loaded yet. Then the cache and the index are *both* out of date, and only the TTL protects you. For changes that matter for compliance, raise the version by hand at the moment the rule starts.

### Model routing and cascading

**In plain English:** send easy questions to a small, cheap model and hard or risky ones to a large model. Then prove with tests that answers on the easy route did not get worse.

**The everyday analogy:** a hospital's first check. A nurse sees everyone first. Most go to a family doctor, and serious cases go straight to a specialist. A family doctor who sees something worrying sends the patient up. Where the analogy breaks: a doctor knows when a case is too hard for them. A small model usually does not, so checks outside the model must decide when to send it up.

Not every question needs the biggest model. "How do I freeze my card?" does not need a large reasoning model at medium effort. "I was charged twice in two currencies and the refund came back short" might.

**Routing** sends each request to one model, chosen at the start. **Cascading** tries a cheap model first and moves to a large one only when the cheap answer fails a check (this is called escalation).

The FrugalGPT paper (Chen, Zaharia and Zou, arXiv 2305.05176) showed that cascades can match a large model's quality at much lower cost on many tasks. RouteLLM (Ong et al., arXiv 2406.18665) trains routers from data about which answers people prefer.

Both work only if you measure quality on every route.

> **Watch out!** Older guides say to send easy questions to "GPT-4o-mini". Do not: GPT-4o and GPT-4o-mini are deprecated (being retired), and the o-series reasoning models retired on 19 November 2026. Use a **small, cheap model** instead, for example a current small GPT-5.x or GPT-6.x version, or a Phi model in Foundry. Check the Foundry catalogue for what is current in your region. Do not assume another company's model is available until you see it there.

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

*Disputes and limit changes always go to the large model. Everything else tries the small model first and moves up when a check fails, never for no clear reason.*

The "cheap checks" are deterministic code (same result every time), not another model call:

- every claim points to a retrieved chunk;
- the structured output can be read;
- no amount appears that is not in the retrieved text;
- the small model did not refuse.

> **Boundary check:** a cascade saves money only if moving up is rare. Every moved request pays for *both* models and waits for both. So it is slower and more expensive than going straight to the large model. Watch how often each intent moves up. An intent that moves up most of the time should go straight to the large model.

**Edge cases and exceptions:**

- **The classifier is one point where everything can fail.** If it labels a dispute as "general", the dispute goes to the small model. When unsure, make the classifier choose "high-risk". Require almost 100% recall (finding all cases) on high-risk intents.
- **Mixed questions.** "How do I freeze my card, and also dispute this charge?" has one easy and one high-risk intent. Route by the riskiest intent in the message.

**Foundry's model router** is the managed option (Microsoft chooses the model). Its modes are **Balanced** (the default: the cheapest model within about 1 to 2% of the best quality), **Quality** and **Cost** (cheapest within about 5 to 6%).

The response's `model` field names the model that answered, so you can still see the cost of each. Version `2025-11-18` is GA. Auto mode and settings per request are preview.

The downside: you no longer control which request goes where, and the usable context window (input size) is the smallest in the group. FinPulse keeps its own cascade for Pulse Assist, because disputes must always reach the large model.

> **Interview tip:** if asked "how would you halve LLM cost?", do not start with "use a smaller model". Start by finding where the cost goes. Then take the easy wins (shortening, caching, output limits). Then routing, with the golden set run on each route. Interviewers want to hear "and I'd prove quality didn't drop".

### APIM as the cost referee

**In plain English:** put the spending rules in the one place every request passes through, so no app, agent or script can forget them.

**The everyday analogy:** a doorman with a counter for each group of guests. Each group has a maximum. When a group is full, its next guest waits outside, and everything else carries on. Where the analogy breaks: a doorman counts people. The gateway counts tokens, and must *estimate* a request's size before the model reads it.

"Every app could count its own tokens," says Nikhil.

"And the script that isn't our app?" asks Suresh. "It doesn't count. It only asks."

So the counting belongs in the gateway. Every request passes through it, whoever sent it. Two policies do the work.

**`llm-token-limit`** limits the token rate and total (quota) for each **counter key**. FinPulse's key is the tenant ID from a checked sign-in token, never a header the client sets. These facts shape the design (check the current docs):

- Going over `tokens-per-minute` returns **429**. Going over `token-quota` (with `token-quota-period`, Hourly through Yearly) returns **403**.
- `estimate-prompt-tokens` is required. When true, requests that are too big are refused before the model is called. **Streaming always estimates.**
- Counters are **per gateway**. So with APIM in several regions, a tenant gets its limit in each region.
- v2 tiers use a token bucket and classic tiers a sliding window (two ways of counting over time). Not available on Consumption.

**`llm-emit-token-metric`** sends token counts to Application Insights with **up to five custom dimensions** (labels you can group by). FinPulse uses tenant, route (assist, agent, eval), intent, deployment and API. User ID is left out on purpose: labels with very many values make metrics expensive, and traces can answer questions about one user.

With both, the bad weekend would not have happened. The scraper gets a 429 within a minute and a 403 when the daily quota is used up. The token rate alert wakes on-call within five minutes of the retry storm.

> **Why API Management, and not our own gateway with YARP?** Both token policies are ready, and no app has to count anything. With YARP, Nikhil would write the counting in C#, keep a shared counter for all copies, and patch it. YARP is strong when one app needs special logic. **I'd change when** FinPulse needs a rule that policies can't express, or the extra hop is too slow under a load test. [Duel in detail](#why-apim/h-api-management-or-our-own-gateway-with-yarp)

**A real-life worked example: the scraper meets the doorman.** The scraper asked about 41,000 questions in about 48 hours. That is about 14 a minute on average, each through the full RAG pipeline. Suppose T-117's limit is set from its normal weekday peak, a few requests a minute (illustrative). From the first minute, most of the scraper's requests get a 429. The ones that get through use up the daily quota. After that, every request gets a 403 until midnight. The weekend's $37K part becomes, at worst, one day's quota for one small tenant.

> **Boundary check:** a limit per tenant stops one tenant from hurting the others and the bill. It does not stop a tenant from hurting *itself* within its quota. It cannot tell a scraper from a really busy partner. Use limits together with the unusual-traffic alert, and check tenants that are always at their limit.

**Edge cases and exceptions:**

- **The "unknown" group.** If the tenant claim is missing, the policy uses the key `unknown`. Then every request without a claim shares one counter and one cache partition. Reject requests with no tenant claim, or give `unknown` a tiny limit and no cache.
- **Counters in several regions.** With two gateway regions, a tenant really gets its limit twice. Halve the limit in each region, or accept the weaker limit knowingly.

### PTU vs pay-as-you-go, honestly

**In plain English:** provisioned throughput means renting a fixed amount of model capacity for a fixed fee, instead of paying per token. It is worth it when you use most of what you rent, most of the time.

**The everyday analogy:** renting a van or booking couriers (delivery services). A van is cheaper per delivery if it goes out every day, and a waste of money if it does not. Spillover is calling a courier on the days the van is full.

Seema's next question is whether FinPulse should "buy capacity" with provisioned throughput units (PTU) instead of paying per token. How it works, and the break-even formula, are in the Playbook's [provisioned vs pay-as-you-go](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even) section. Here is how they apply to an LLMOps decision, without prices (check the current pricing and your contract):

- **PTU gives predictable service, not always savings.** Delay is more stable and you do not compete for shared capacity. It saves money only if you use a high share of it.
- **Size for the peak you will really serve, and send the rest elsewhere.** Azure OpenAI **spillover** sends extra requests from a provisioned deployment to a Standard deployment. It must be the same model and version in the same resource. You set it per deployment (`spilloverDeploymentName`) or per request (`x-ms-spillover-deployment`). It starts on 429, some 400s for input that is too long, and 500 or 503. Spilled requests are billed at Standard prices, and the `IsSpillover` metric shows how much spilled. The page does not confirm GA status, so check before you depend on it.
- **Caching changes the maths.** Before GPT-6, cached tokens do not use PTU. So a workload with good caching needs less provisioned capacity than its raw token count suggests. On GPT-6, cache reads and writes count with adjusted weights.
- **A scraper on PTU does not raise the bill; it takes capacity.** With fixed capacity, the weekend's abuse would not have cost extra dollars. It would have appeared as slowness and 429s for real customers. Limits per tenant matter just as much.

After a month with the new telemetry, FinPulse decides: keep Pulse Assist on Standard (its traffic goes up and down a lot and is well cached). Put Pulse Agent's steady weekday dispute work on a small provisioned deployment with spillover to Standard, checked every quarter.

> **Boundary check:** the PTU size depends on the traffic pattern you measured last month. A new product, a new tenant or a model change (which changes tokens per request) can move usage up or down. The quarterly review is important: that is when you calculate the break-even again with real numbers.

### Load testing before the launch

A normal load test counts requests per second. For a language model, that hides the real load. One request with a long history can cost as much capacity as twenty short ones, so you test with **token shapes**.

**The everyday analogy:** a lift is limited by weight, not by how many times you press the button. Ten children and ten pianos are not the same load.

Run it like this:

1. **Copy the real traffic shape.** From your logs, take prompt tokens, answer tokens and cached tokens for each route. Use the spread, not just the average.
2. **Send requests at a set arrival rate.** Don't wait for one answer before the next request. Real users don't queue politely.
3. **Use your own client**, with streaming, `max_tokens` and retry rules as in production.
4. **Run long enough to settle**, at least 10 minutes per step. Then raise the rate and repeat.
5. **Record** TTFT (time to first token), TPOT (time per output token), total time, 429 errors and utilisation.

Microsoft's `azure-openai-benchmark` tool helps you test a provisioned deployment. Three details can make a test lie. On provisioned capacity, `max_tokens` is used to estimate each request's cost on arrival. A very high value therefore cuts how many requests fit. One repeated prompt is mostly cached, so it looks far cheaper than real traffic. And the client's automatic retries can hide 429s inside slow answers.

This table shows an illustrative result for Pulse Assist, with a target of TTFT under 1.5 seconds at p95 (95 of 100 requests).

| Arrival rate | TTFT p95 | 429 share | Verdict |
|---|---|---|---|
| 10 per second | 0.8 s | 0% | Pass |
| 20 per second | 1.3 s | 0.2% | Pass, little room left |
| 30 per second | 3.9 s | 9% | Fail |

So the safe limit is about 20 per second. If the expected peak is 25, you need more capacity, shorter prompts or a smaller model for easy turns.

**When to use it:** before a launch, a model change, a PTU purchase or a large new tenant. **When not to:** a small internal tool far below its limits. Test runs cost real tokens, so set a budget first. Use a separate deployment or a quiet hour, and use made-up customer data.

**The mistake people make** is testing with "Hello" prompts, seeing great numbers, and sizing capacity from them.

### Budgets and alerts that fire in minutes

**In plain English:** you need alerts at three speeds: minutes for runaway token use, hours for unit costs slowly rising, and days for the monthly budget. Only the fast one could have saved the weekend.

Azure Cost Management budgets are needed, but too slow. For example, that weekend the first email came on Sunday at 14:20, about 44 hours after the timeout changed.

FinPulse has three levels of alerts:

| Layer | Signal | Latency | Who it wakes |
|---|---|---|---|
| **Speedometer** | Tokens per minute by tenant and route, from `llm-emit-token-metric` | Minutes | SRE on-call |
| **Trip computer** | Cost per conversation and per resolved ticket, hourly, from traces | About an hour | AI platform team, business hours |
| **Statement** | Cost Management budgets with forecast alerts at 50%, 80% and 100% | Hours to a day | Finance and Anita |

The fast alerts compare each tenant's token rate with its own normal level and with a fixed maximum. The normal level comes from an unusualness score from KQL's `series_decompose_anomalies`, shown in the implementation section. A tenant using five times its normal weekend rate wakes someone, whatever the total number is.

Every alert needs an **action** next to it. FinPulse's runbook (written steps for on-call) has three, from gentle to rough:

- lower that tenant's `tokens-per-minute` through an APIM named value;
- switch the route to the small model only;
- or turn on the tenant's kill switch. The gateway then returns a polite "assistant unavailable, here's how to reach us" without calling any model.

**A real-life worked example: the weekend with fast alerts.** On Friday at 18:10, Pulse Agent's token rate passes three times normal. This is the Warning state, and on-call is paged within five minutes. On-call sees the retries multiplying on the agent route and undoes the timeout change by 18:40. At 21:30, T-117's rate jumps far above its normal level. The tenant limit is already slowing it, and the alert tells on-call to look. The total weekend damage is about one evening of the retry storm, instead of sixty hours of everything.

**Edge cases and exceptions:**

- **New tenants have no normal level.** An unusualness score needs history. Give new tenants a fixed maximum from day one and turn on the unusual-traffic alerts after a couple of weeks.
- **Planned peaks look like attacks.** Month-end statement days and product launches raise traffic for good reasons. Add known events to the runbook, so on-call does not switch off a launch.

### Retry storms: why three reasonable retries make one disaster

**In plain English:** when several layers of code each retry a failed call, the retries multiply. With LLMs, every extra try is billed even if nobody reads the answer.

**The everyday analogy:** three office assistants who each, without telling the others, send a parcel again because it seems lost. Each also asks the courier to try three times. One lost parcel becomes dozens of deliveries to the same address, all charged.

A retry storm is simple maths. Each of three layers retries a failed call up to 3 times (4 attempts in all). Then one failing request can become 4 × 4 × 4 = **64 attempts**.

If the agent also sends a growing context with each attempt, each attempt costs more too. The System Design track shows the general case in [how bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm). The Design Patterns track goes through [the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit).

```mermaid
flowchart TB
  U["One dispute step"] --> L1["Agent loop<br/>retries step up to 3 times"]
  L1 --> L2["Polly policy<br/>retries HTTP up to 3 times"]
  L2 --> L3["OpenAI SDK<br/>built-in retries"]
  L3 --> GW["APIM gateway"]
  GW --> AOAI["Model deployment<br/>keeps generating after<br/>the client times out"]
  AOAI -->|"slow or 429"| L3
```

*Each layer sees only its own retries. Nobody sees the total, so one owner must control the retry budget.*

LLM calls make retry storms worse than normal HTTP retries:

1. **A timeout does not cancel the bill.** The service may still finish writing the answer, and you pay for it.
2. **429 means "over your limit", not "try again now".** Azure OpenAI's `Retry-After` can be very long (Microsoft's APIM guidance mentions a day). Early retries use up limits that real users need.
3. **Agents send growing data again,** including the errors from earlier attempts.

These are FinPulse's retry rules, now in the shared platform library:

- **One retry owner for each call path.** For model calls, it is the APIM gateway's backend pool and circuit breaker. The SDK's built-in retries are set to zero in app code. Polly is not put around model calls.
- **Timeouts above the p99** (99 of 100 calls finish faster). Each route's client timeout is set from its measured p99 time plus spare room, never shared between Assist and Agent.
- **Obey `Retry-After`.** APIM's circuit breaker rule uses `acceptRetryAfter: true` for 429s, so the backend itself decides when to try again.
- **A retry budget.** Retries may add at most 10% to a route's request rate over any five minutes. After that, failures fail at once.
- **Agent step and token budgets.** As above: 12 calls and 80,000 tokens per run, then a person.

**A real-life worked example: where 36 calls came from.** The agent loop tried the step up to 3 times. For each of those, Polly allowed several attempts, and for each Polly attempt the SDK retried too. Counting every call that timed out, the worst runs reached 36 model calls. They stayed below the maximum of 64 only because some attempts finally succeeded. Each attempt carried the conversation plus every earlier error message, so attempt 36 was the biggest.

> **Boundary check:** one retry owner stops multiplication, not overload. If the model deployment is really over its limit, even careful single retries wait behind each other. The retry budget and the circuit breaker make the system fail fast instead of adding more load.

**Edge cases and exceptions:**

- **Hidden retries.** Some libraries retry by default and say so only in their docs. Check every layer on the call path, including platform libraries that wrap `HttpClient` for you, as the Polly rule did here.
- **Streams that break in the middle.** A stream that stops after 300 tokens has already been billed for them. A retry writes the whole answer again. Decide whether to continue, retry once or show what arrived.

> **Mini-challenge:** the SDK's retries are off and APIM owns retries. But the agent loop still retries a failed step up to 3 times. A model call times out. How many model calls can one step now make, and is that acceptable?
>
> <details><summary>Answer</summary>
>
> The agent loop makes up to 4 attempts, and APIM's backend pool can try another backend for each. With one backend and the circuit breaker obeying `Retry-After`, that is at most 4 calls, and the run budget limits the total over all steps. It is acceptable only if the agent's retry counts against the same retry budget. Better: when a model call times out, the agent should "hand over or ask the customer", not "try again".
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

*Each tenant moves through these states on its own. A scraper on T-117 slows down T-117, and nobody else notices.*

### Latency engineering, briefly

**In plain English:** the customer waits for three things: the gateway and search, the model reading the request, and the model writing the answer word by word. Fewer tokens make all three shorter.

"Three hundred people wrote that the assistant is slow," says Pankaj. "Do we need a faster model?"

"First we need shorter answers," you say. The delay of a call that is not cached is about:

`total latency ≈ gateway and retrieval time + TTFT + TPOT × output tokens`

Here **TTFT** (time to first token) grows with input size, queueing and reasoning. **TPOT** (time per output token) depends on the model and load. The cheapest ways to save time are the same as to save money:

- fewer input tokens (shorter TTFT);
- shorter answers (TPOT is multiplied fewer times);
- lower reasoning effort where quality allows;
- prompt cache hits (the model reads the start faster);
- semantic cache hits (no model at all).

Streaming does not make the full answer arrive sooner. It makes the first words arrive sooner, and that is what people notice.

Delay across the whole pipeline (parallel search, reranker limits, streaming citations, image and file inputs) is covered in the RAG track's [multimodal and latency chapter](#rag-multimodal-latency). How to measure TTFT and TPOT in traces is in [Chapter 7](#llmops-telemetry).

**A real-life worked example (illustrative numbers):** gateway and search 300 ms, TTFT 700 ms and TPOT 15 ms. A 300-token answer takes 300 + 700 + 15 × 300 = 5,500 ms. Cut the answer to 150 tokens and it takes 3,250 ms, more than two seconds faster, with the same model. Halving the input might save a couple of hundred milliseconds of TTFT. For delay, output length matters more.

## Boundaries, trade-offs and anti-patterns

After a bill like this, everybody wants to save everywhere, today. Some of that saving costs more than it brings.

### When to use it

"Which one do we switch on first?" asks Seema.

"Counting," you say. "It's the only one with the word 'always' and no condition."

"And the others?"

"They each need a reason. It stands after the word 'when'."

- **Unit economics and token budgets: always, from the first day in production.** They are cheap once traces record token counts and a "resolved" signal.
- **`llm-token-limit` per tenant: whenever more than one customer, partner or team shares a deployment,** which is almost always.
- **Prompt caching: whenever your fixed start is over 1,024 tokens and traffic is steady.** On GPT-5.6 and later, check that reads are more than the billed writes.
- **Semantic caching: when the same non-personal questions come often**, the answers change on a known schedule, and a wrong hit can be noticed and survived. FAQ-style rule questions, how-to questions and status pages fit best.
- **Routing and cascading: when your traffic mixes easy and hard requests.** Your golden set must also be large enough to test each route separately (at least a few hundred cases per route).
- **PTU: when a workload has a steady, high base level**, needs stable delay or keeps reaching the Standard limit, and you can keep it well used.

### When NOT to use it

- **Don't semantic-cache personal, money or agent requests.** Never answer these from a cache: "What's my balance?", "dispute this charge" and any request that leads to a tool call. A cached tool call repeats an action.
- **Don't cache safety refusals or complaints.** A cached refusal can block a real customer. A cached complaint answer can tell a vulnerable customer the wrong thing. FinPulse leaves out the `complaint`, `vulnerability` and `fraud` intents.
- **Don't run an expensive judge on every live request, before the answer, to decide whether to move up.** It doubles your cost to save part of it. Use deterministic checks live, and keep LLM judges for sampled evaluation done later ([Chapter 4](#llmops-llm-judge)).
- **Don't cascade when you cannot see the small model fail.** If a cheap check cannot find a bad cheap answer, the cascade will silently send bad answers. Send high-risk intents straight to the large model instead.
- **Don't compress regulated text.** Fee lists, terms and legal notices must reach the model word for word. Compression that removes "not" from "fees do not apply" breaks your duty to treat customers fairly.
- **Don't buy PTU to fix a cost spike.** The weekend's spike was abuse and bugs. Fixed capacity would have turned it into an outage for real customers.
- **Don't rely on Cost Management budgets as your only alert.** They are for finance checks, not daily operations.

> **Mini-challenge:** Seema asks for a 30% cost cut by next quarter. Nikhil suggests moving every intent to the small model. You have a golden set, a working semantic cache and the cost list. Which three things do you do first, and why not Nikhil's idea?
>
> <details><summary>Answer</summary>
>
> First, shorten context and set token budgets (they cut input tokens and often *improve* quality). Second, improve the prompt cache share (a fixed start costs no quality). Third, use the semantic cache for more non-personal intents. Prove each on the golden set. Moving everything to the small model sends disputes and limit changes to a model that may fail without anyone seeing. The cost per resolved ticket can rise if fewer problems are solved. Cascade the easy intents with a limit on escaped errors (bad answers that pass the checks), and keep high-risk ones on the large model.
>
> </details>

### Hard boundaries and limitations

"Which of these surprised us?" asks Anita.

"The second one from the end," says Suresh. "We stopped waiting, but the model didn't stop writing. We paid for answers that nobody read."

Read the table with that question. Each line is a surprise that somebody can have on a weekend:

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

> **Watch out!** The semantic cache is a **security boundary**, not only a speed feature. A cache hit across tenants shows one partner's data to another, against your contracts. Treat `vary-by` changes like firewall changes: reviewed, tested with a probe across tenants, and logged.

## Metrics, datasets and thresholds

Now we calculate. Do the first division yourself. Seema will do it too.

### Unit economics, with worked numbers

All amounts are illustrative. Use your own contract rates, held in configuration.

**In plain English:** add up everything the AI system spent in a month. Divide by the number of conversations. Then divide by the number of conversations that really solved the customer's problem. The second number is the one to manage.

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

Seema compares this number with a ticket handled by a person. It also shows the true damage of the weekend. On Saturday, cost per resolved ticket for tenant T-117 was over $40, because the scraper's 41,000 "conversations" solved nothing.

What changed:

- Model tokens fell 56% from shorter context, budgets, caching and the cascade.
- Embeddings and search rose a little (the semantic cache creates an embedding for every prompt it may cache).
- Online evaluation cost fell: from a 10% sample with the most expensive judge to a 2% stratified (grouped) sample with a smaller, re-checked judge (see [Chapter 4](#llmops-llm-judge)).
- The solve rate *rose*, because shorter, cleaner context gave better answers.

That is a 56% cut per resolved ticket with better quality, the result you show a CFO. The month-9 week is the worked example in the [cheat sheet](#llmops-cheatsheet/h-cost-per-resolved-conversation).

> **Boundary check:** this comparison keeps the number of conversations at 1,260,000 in both months, which keeps the maths simple. In real life the volume changes too. So compare unit costs, never totals, and watch the mix of intents. A month with more disputes really does cost more per conversation.

### Token budget compliance

`budget compliance = requests within their input budget ÷ all requests`

Gate: **≥ 99%** per route per day. The other 1% allows really long questions, which are recorded and reviewed weekly. For example, a customer pastes a whole email thread with a shop. For agent runs:

`run budget breach rate = runs stopped by the step or token budget ÷ all runs`

Target: under 2%. A rising number is an early sign of loops (the month-3 `get_transactions` loop from [Chapter 5](#llmops-agent-eval) would have shown here first).

**Edge case: 100% compliance is not good news.** If nothing ever goes over budget, the budget may be so large that it limits nothing. Check the spread: most requests should be well under the limit, with a few close to it.

### Prompt cache hit ratio

`prompt cache ratio = Σ cached_tokens ÷ Σ input_tokens`

It is measured per route from the usage fields. FinPulse's fixed start is 2,000 tokens of a 6,000-token budget, so the maximum is about 33%. Month 9 measured 29% on Pulse Assist. On GPT-5.6 and later, also track:

`cache write efficiency = Σ cached_tokens read ÷ Σ cache_write_tokens`

If that falls below about 5 (each written token read fewer than five times), check whether explicit breakpoints still pay off at your contract's write and read prices.

> **Boundary check:** the maximum cache share depends on your prompt's shape: fixed tokens divided by all input tokens. Comparing routes with different shapes is meaningless. Compare each route with its own maximum.

### Semantic cache hit-rate maths

Let:

- `h` = semantic cache hit rate on the cacheable route;
- `C_m` = average model cost of a miss (the full call);
- `C_e` = cost of embedding the prompt;
- `C_r` = cost per Redis lookup (the cache's monthly cost divided by lookups).

Every request pays `C_e + C_r`. A miss also pays `C_m`. So:

`expected cost per request = C_e + C_r + (1 − h) × C_m`

`saving per request = h × C_m − (C_e + C_r)`

`break-even hit rate h* = (C_e + C_r) ÷ C_m`

Worked numbers for FinPulse's `general-policy` route (illustrative): `C_m` = $0.0120, `C_e` = $0.00002, `C_r` = $0.0004.

- h* = 0.00042 ÷ 0.0120 = **3.5%**. Any hit rate above 3.5% saves money.
- Measured `h` in month 9: **31%**. Saving per request = 0.31 × 0.0120 − 0.00042 = **$0.00330**, about 27% of the route's cost.
- The route has 480,000 requests a month, so the cache saves about **$1,580 a month** on this route alone. The money saved is small; the time saved is large.

Delay follows the same shape:

`expected latency = L_lookup + (1 − h) × L_model`

With `L_lookup` = 40 ms and `L_model` = 1,900 ms to the last token: 40 + 0.69 × 1,900 = **1,351 ms**, against 1,900 ms with no cache. Hits return in about 40 ms plus the network.

Now the part most teams skip: **the cost of a false hit** (a wrong answer from the cache).

`false hit rate = h × p_false`

Here `p_false` is the share of hits where the cached answer is wrong for the new question. If `p_false` is 1% at a limit of 0.10, the cache gives a wrong answer to 0.31% of the route's customers, about **1,500 customers a month**.

"So we save $1,580 a month," says Seema, "and 1,500 people hear a wrong fee?"

"At that limit, yes," says Swati. "So we don't take that limit."

> **Boundary check:** the break-even maths assumes a cache hit is as good as a new answer. It carries risk, and the maths cannot price a wrong fee told to a customer. First decide the acceptable false-hit rate, with compliance. Then accept whatever saving that limit gives.

### Choosing the threshold from labelled pairs

**Swati**'s team builds a **cache pair set** as an addition to `pulse-golden-v3`. It has 1,200 question pairs, labelled by two annotators as "same answer" or "different answer". It includes hard negatives (pairs that look the same but are not) that matter in finance:

- same topic, different number ("dispute after 60 days" vs "after 120 days");
- same question, different product ("premium card" vs "standard card");
- same words, different person ("what's the fee?" vs "what's my fee?").

You try different limits one by one. At each value, record two numbers on the pairs the cache would match:

`hit precision = pairs matched and labelled "same answer" ÷ all pairs matched`

`hit recall = pairs matched and labelled "same answer" ÷ all pairs labelled "same answer"`

| Threshold (lower is stricter) | Hit recall | Hit precision | Decision |
|---|---|---|---|
| 0.02 | 38% | 99.9% | Safe but low value |
| **0.05** | **61%** | **99.6%** | **Chosen for fees and policy** |
| 0.08 | 72% | 98.7% | Allowed for how-to intents only |
| 0.12 | 81% | 96.1% | Rejected |
| 0.20 | 90% | 89.0% | Rejected |

Gate: **hit precision ≥ 99.5%** on the pair set for any intent with amounts, dates or eligibility, and **≥ 98.5%** for how-to intents. Run the test again whenever the embeddings deployment, the intent classifier or the prompt changes, because each one changes the distances.

> **Try this yourself:** take 50 questions from your own FAQ. For each, write a "near miss": a question that sounds the same but has a different answer. Embed both and look at the distances. Near misses are often *closer* than true rewordings. That is why the limit comes from data, not from a guess.

**Edge cases and exceptions:**

- **Languages.** Rewordings in other languages, or in messages that mix languages, have different distances from English ones. Include them in the pair set, or keep non-English prompts out of the cache.
- **Annotators disagree.** Some pairs are truly unclear ("fee" or "charge" for one product). Put pairs where the two annotators disagree into "different answer" for the gate. Being careful costs a few hits, not a wrong answer.

### Routing and cascade economics

For a cascade with two steps:

`expected cost = C_classify + C_small + p_esc × C_large`

Here `p_esc` is the share of small-model answers that fail the cheap checks and move up. With `C_classify` = $0.0002, `C_small` = $0.0015, `C_large` = $0.0120 and `p_esc` = 18%:

expected cost = 0.0002 + 0.0015 + 0.18 × 0.0120 = **$0.00386**, compared with $0.0120 for always using the large model. That saves about 68% on the routed traffic.

The cascade saves money only while:

`p_esc < (C_large − C_classify − C_small) ÷ C_large`

Here, (0.0120 − 0.0017) ÷ 0.0120 = **86%**. Very many requests would have to move up before the cascade cost more than always using the large model. The real limit is not cost; it is quality.

**Quality gate per route.** The cascade is tested as a whole and per route on the 600 cases of `pulse-golden-v3`, with the same gates as every other release:

- Groundedness ≥ 4.0 (mean, out of 5), with at least 90% of cases at 4 or above;
- Relevance ≥ 4.0;
- safety defect rate 0%;
- and a gate only for cascades: **escaped error rate ≤ 1%**. These are small-model answers that passed the cheap checks but fail Groundedness or Relevance.

"86% is far away," says Nikhil. "So we can't lose."

"Not money," says Swati. "But a bad answer that looks good never moves up. Nobody sees it, except the customer." That's the escaped error rate, and it's the cascade's real risk.

> **Boundary check:** these unit costs are averages per route. A rare question that moves up *and* has a huge context can cost many times the average. Track the 95th percentile cost per conversation as well as the mean, because retry storms and growing context appear there first.

> **Mini-challenge:** a new small model costs half as much as the current one (`C_small` falls from $0.0015 to $0.00075). But the share that moves up rises from 18% to 30%. With `C_classify` = $0.0002 and `C_large` = $0.0120, is the change worth it on cost alone?

<details><summary>Answer</summary>

Current: 0.0002 + 0.0015 + 0.18 × 0.0120 = $0.00386. New: 0.0002 + 0.00075 + 0.30 × 0.0120 = $0.00455. The "cheaper" model makes the cascade about 18% *more* expensive, because the moves to the large model are most of the cost.

And you have not yet checked whether its escaped error rate stayed under 1%.

</details>

### Retry and quota metrics

- **Retry amplification** = model calls tried ÷ real requests. Healthy: ≤ 1.05. The weekend peaked at 9.4 on Pulse Agent.
- **Wasted tokens** = tokens on attempts whose result was thrown away (client timed out or retried) ÷ all tokens. Gate: ≤ 2% per route per day.
- **429 rate by tenant**: a tenant always at its limit is either growing (raise the limit and the price) or misusing the service (check). For example, a small business that asks 14 questions a minute, all night long, probably isn't growing.
- **Spillover share** on PTU routes, from the `IsSpillover` split: always above about 20% means the reserved capacity is too small for the normal load.

**A real-life worked example:** retry amplification of 9.4 means each real agent request became, on average, 9.4 model calls. At a healthy 1.05, 100 requests make 105 calls. At 9.4, they make 940. Because retried calls were also bigger, the token cost grew even faster.

### The cost regression gate in CI

Every prompt, model or search change already runs the golden set in CI ([Chapter 6](#llmops-cicd-gates)). FinPulse adds cost to the same run:

| Gate | Rule | Action on fail |
|---|---|---|
| Mean input tokens per case | ≤ 110% of the baseline release | Block, unless the PR carries an approved budget change |
| Mean output plus reasoning tokens per case | ≤ 115% of baseline | Block |
| Projected cost per resolved ticket | ≤ 110% of baseline, at current traffic mix and resolution rate | Block |
| Prompt cache prefix stable | First 1,024 tokens hash unchanged, or change declared | Warn |

The expected cost uses the golden set's token counts, last week's mix of routes in production and the current price list. It is an estimate and does not need to be exact. It needs to catch the pull request that makes the system prompt three times bigger. For example, somebody pastes the whole fee list into it. The answers get a little better, and from now on every "thank you" carries the fee list too.

> **Boundary check:** the cost gate sees the golden set, not real traffic. A change that only makes long multi-turn conversations bigger, which the golden set has few of, can pass the gate and still raise the bill. The production trend of cost per resolved ticket is the safety net.

## Azure and code implementation

Who limits, who caches, who retries? If two places answer "me", you have the next retry storm.

> [!TIP]
> Give retries one owner. Three reasonable retry layers together can cause a retry storm.

The target design puts every cost control in a layer owned by one team:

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

*Apps own token budgets and routing. The gateway owns limits, caching, metrics and retries. Nothing else retries a model call.*

Everything below uses managed identity (an Azure identity for a service, with no password). APIM's system-assigned identity calls the model and embeddings deployments. Apps use `ManagedIdentityCredential` to call APIM. Exact SDK, policy and resource property names are shape only — check the current docs before you copy them.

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

- The **tenant ID comes from a checked token**, so a scraper cannot spread its load over tenants by changing a header.
- The cache is **skipped when the tenant is `unknown`**. This is the fix from the cross-tenant war story below, so requests without a tenant claim can never share a partition.
- The real corpus version is per tenant. The example shows a default named value to keep it short. In production, FinPulse reads each tenant's version from a small APIM cache entry that the loading pipeline updates.
- The policy allows at most **five dimensions**. Cache hit or miss is not a metric dimension here. The app records it in traces from the response headers. Check the docs for whether your APIM version has a cache-hit variable you can use instead.
- The store **duration** is one hour for the general rules intent. FinPulse uses separate operations (and so separate policy sections) for how-to intents with a 24-hour duration.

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

Check two things in the docs before you deploy. First, whether your APIM tier supports the circuit breaker (Consumption does not). Second, how APIM signs in to the external Redis cache. FinPulse prefers Entra sign-in over access keys where the integration supports it.

### 3. Python: a budgeted, cache-friendly Responses call

This is Pulse Assist's prompt builder. It:

- enforces the budget;
- keeps the fixed start exactly the same, byte for byte;
- turns off SDK retries (the gateway owns retries);
- records the usage fields that FinOps needs.

Shape only — check the current `openai` and `azure-identity` docs. The token counter is an estimate for budgeting, not for billing.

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

- The **prefix hash** (a short fingerprint of the fixed start) goes on every span. When the prompt cache share falls, the first question is "did the prefix hash change?".
- Custom attributes use a `pulse.` namespace (name prefix). Only the documented `gen_ai.*` names use the GenAI namespace. The GenAI conventions (agreed names) are still in development and moved to their own repository, so fix the names you depend on.
- `max_retries=0` looks worrying in a code review. Leave a comment that points to the gateway's circuit breaker, or someone will "fix" it.

### 4. C#: the agent run budget and a single retry owner

Pulse Agent uses .NET. The run budget surrounds every model call the agent makes for one dispute. When it is used up, the agent stops and hands over. This would have limited the weekend's damage. Shape only — check the current OpenAI .NET library and `System.ClientModel` docs.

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

The agent loop catches the budget error as a normal result, not as an error to retry:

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

> **Mini-challenge:** `BeforeCall` checks the step and token budgets *before* the call, using an estimate of the input only. Can a run still go over 80,000 tokens? What would you change if that mattered?
>
> <details><summary>Answer</summary>
>
> Yes. The check ignores the output and reasoning tokens the call is about to create. A run at 78,000 tokens passes with a 1,500-token estimate. It then uses up to 2,000 output tokens more, ending around 81,500. If that matters, include the output limit in the check (`_tokens + estimate + MaxOutputTokenCount > maxTokens`), so the last call can never cross the line.
>
> </details>

### 5. KQL: tokens by tenant, anomalies and cost per resolved ticket

`llm-emit-token-metric` writes to the `customMetrics` table in `appi-finpulse`, with the dimensions in `customDimensions`. Check the exact metric names your gateway sends before you build alerts on them.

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

Where your traces end up (`dependencies` or another table, and which attribute names are kept) depends on your OpenTelemetry distro and exporter. Check with one test span before you trust a dashboard.

### 6. GitHub Actions: the cost regression gate

The evaluation workflow from [Chapter 6](#llmops-cicd-gates) already runs `pulse-golden-v3` with `azure-ai-evaluation`. This job adds the cost gate. It uses workload identity federation (sign-in with no stored secrets) and the same evaluation output.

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

The main part of `cost_gate.py` is a few lines:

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

The candidate's `resolution_rate` comes from the golden set's labels for whether the task was completed. So a cheaper version that solves fewer problems is penalised in the same number.

### 7. Azure Pipelines: the same gate for the agent repo

Pulse Agent's code is in Azure DevOps. The gate is the same; only the outer file differs.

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

Can you do only three things this week? Take the limit per tenant, the one owner for retries, and the alert that wakes somebody. They answer the two biggest parts of that bill.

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

Three changes that looked harmless: a tidy-up, a cheaper model and a friendly first line.

> **War story:** *The cache that crossed tenants.* In month 9, a code cleanup moved the tenant `vary-by` into a shared policy piece. A typing mistake made it read a header that no longer existed. Every request became "unknown", so all tenants shared one partition. The weekly cross-tenant test (the same fee question as two tenants with different fees) caught it nine hours after the release. Twelve customers of one large partner had seen another partner's ATM fee. **Prakash** treated it as an incident that must be reported under the partner contract. The fixes: the test now runs in CI, and the gateway skips the cache whenever the tenant is "unknown".

> **War story:** *The cascade that looked like a win.* The first cascade cut model cost by 61% in a week. Two weeks later, Pankaj's team noticed unclear answers to "how do I raise my limit?". The cheap checks passed. But Relevance on that intent had fallen from 4.3 to 3.4, fewer problems were solved, and cost per resolved ticket on that intent *rose*. The fix was an escaped-error gate per intent and sending limit questions to the large model. Measure a cascade by cost per resolved ticket, never by cost per call.

> **War story:** *The prompt that stopped caching.* The prompt cache share fell from 29% to 2% overnight, and the prefix hash on the spans had changed. Someone had added "Today's date and time is …" to the first line of the system prompt. So the first line was new for every request. Moving it into the changing part fixed it the same day. CI now warns whenever the first 1,024 tokens of a prompt change.

## Interview corner

Here you practise explaining this chapter's ideas, as you would in an interview.

**Q1. Your LLM bill tripled over a weekend. Walk me through the first hour.**

First, stop the damage. Read tokens per minute by tenant and route from gateway metrics (Cost Management is hours late). Then lower that tenant's limit, switch a route to the small model, or set a kill switch.

Then investigate with traces. Group tokens by tenant, route, retry amplification, context size and evaluation jobs. At FinPulse, four causes explained $109K of $120K, and each needed a different control. So "we'll set a budget" alone is a warning sign in an answer.

**Q2. How do you decide whether to add a semantic cache, and how do you choose the threshold?**

The break-even hit rate is `(embedding cost + lookup cost) ÷ model cost per miss`, usually a few per cent. In finance, the real limit is wrong hits, not cost. Build a labelled pair set with hard negatives ("60 days" vs "120 days", "the fee" vs "my fee").

Test different values of `score-threshold` (lower is stricter; start around 0.05). Choose the loosest value that keeps hit precision at 99.5% or more for intents about amounts and eligibility. Split with `vary-by` by tenant, entitlement, corpus version and prompt version. Never cache personal or agent requests.

<details><summary>Interviewer follow-up: a policy changes at noon. How do stale cached answers stop?</summary>

Every entry has a TTL that matches how often the intent's facts change, and the corpus version is part of `vary-by`. The loading pipeline raises it when a document changes, so lookups go to a new, empty partition at once. The token limit per tenant protects the model from the many misses that follow.

</details>

**Q3. Would you route easy questions to a smaller model? How do you prove it's safe?**

Yes, where a bad cheap answer can be found cheaply. Classify the question and try a small current model. This can be a small GPT-5.x or GPT-6.x version, or a Phi model, from the Foundry catalogue (not the deprecated GPT-4o-mini). Run fixed checks, and move up on failure.

High-risk intents go straight to the large model. Prove it per route on the golden set with an escaped-error gate, and judge it by cost per resolved ticket.

**Q4. What's a retry storm in an LLM system, and how do you prevent one?**

Retries multiply across the SDK, framework, app and agent loop. It is worse with LLMs because a timeout does not stop the model writing, 429 means "over your limit", and agents send a growing context again. Prevent it with:

- one retry owner (FinPulse: APIM's circuit breaker with `acceptRetryAfter`);
- SDK retries off;
- timeouts per route above p99;
- a retry budget;
- agent budgets that end with a handover.

**Q5. PTU or pay-as-you-go?**

It depends on the pattern of the traffic, not the size of the bill. PTU gives stable delay and saves money only with high, steady use. Size it for the normal level, send peaks to Standard, include prompt caching in the maths, and review every quarter.

Never buy PTU to fix a spike caused by abuse or bugs.

## Check your understanding

1. Why did Cost Management fail to warn FinPulse on Friday night?

<details><summary>Answer</summary>

Its data is hours late, and the budget email went to a finance list that nobody read. Real-time control needs token metrics from the gateway and alerts sent to on-call.

</details>

2. A cheaper model cuts cost per call by 40% and the resolution rate falls from 68% to 60%. Is cost per resolved ticket lower?

<details><summary>Answer</summary>

Work it out. Cost falls to 0.6 of before, and solved problems to 60 / 68 = 0.88 of before. So cost per resolved ticket is 0.6 / 0.88 = 0.68 of before: lower.

A model that cut cost by only 10% with the same drop would make each solved problem about 2% *more expensive*. Always do the division.

</details>

3. Someone adds the customer's name to the first line of the system prompt. What happens to the bill?

<details><summary>Answer</summary>

Every request now starts differently, so prompt cache hits collapse and the cached-token discount disappears. Put anything that changes per request after the fixed start.

</details>

4. Which `vary-by` keys does FinPulse use, and what does each prevent?

<details><summary>Answer</summary>

Tenant (stops one tenant seeing another's data) and entitlement group (stops premium answers reaching standard customers). Corpus version (stops old answers after a rule change) and prompt version (stops answers from an old prompt).

</details>

5. Three layers each retry up to 3 times. How many attempts can one failing call become, and what's the fix?

<details><summary>Answer</summary>

4 × 4 × 4 = 64. The fix: one retry owner (APIM's circuit breaker obeying `Retry-After`), SDK retries off, timeouts per route above p99 and a run budget.

</details>

6. Would PTU have reduced the $120K weekend?

<details><summary>Answer</summary>

It would have limited the bill, but turned the abuse and retry storm into slowness and 429s for real customers. The fixes were limits, one retry owner and alerts, not capacity.

</details>

## Key takeaways

1. **Measure cost per resolved ticket.** It links cost to quality, so you cannot improve one by losing the other.
2. **Every request and every agent run has a token budget,** enforced in code, that ends with a handover, not a retry.
3. **Fixed start first, changing part last.** That is the whole design of prompt caching. On GPT-5.6 and later, check that cache writes pay for themselves.
4. **A semantic cache is a security boundary.** Split by tenant, entitlement, corpus version and prompt version. Set the limit from labelled pairs. Never cache personal or agent requests.
5. **Route and cascade with proof.** Test each route on the golden set, limit escaped errors, and keep high-risk intents on the large model. No deprecated models in the routing table.
6. **The gateway is the guard.** `llm-token-limit` per tenant on a checked claim, `llm-emit-token-metric` with dimensions you will act on, and alerts in minutes, not days.
7. **One owner for retries.** Obey `Retry-After`, set timeouts above p99, and remember that a call that timed out is still billed.

## Next steps

- [Chapter 10 · Enterprise AI governance, compliance and auditability](#llmops-governance)
- [Chapter 7 · Production telemetry, tracing and drift detection](#llmops-telemetry)
- [Chapter 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates)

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
- Microsoft Learn: [Operate provisioned throughput deployments in production](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/provisioned-get-started) and the [azure-openai-benchmark](https://github.com/Azure/azure-openai-benchmark) tool
