---
title: Chapter 7 · Production telemetry, tracing and drift detection
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How to see what an LLM application is really doing in production, with span trees across chains and agents, the OpenTelemetry GenAI conventions, the Microsoft OpenTelemetry Distro and Foundry tracing in Application Insights, redaction before export, TTFT and TPOT, token burn rate, sampled online evaluation, implicit feedback and embedding drift measured with centroid distance and PSI.
---

Every light on the big screen is green. Under the screen, the phone rings: a customer is angry. Who is right, the screen or the phone?

After this page, you can build a screen that agrees with your customers. You'll know what to record for each answer, what to measure, and when to wake somebody. And you can do it without keeping the customers' private words.

## Learning objectives

After reading this page, you'll be able to:

- Trace a whole turn, including search, tool and model calls
- Measure time to first token and time per output token
- Keep customer data out of your telemetry
- Score a sample of live traffic
- Find drift with centroid distance and PSI

## In short

Green often means only "it's running". Five signals tell you if it's also any good, and one rule protects your customers while you look.

A traditional service shows it is sick by failing. You see a 500 error, a timeout, or a queue that does not empty. An LLM application is different. It can be sick while every request **succeeds**.

- Every request returns 200.
- Every answer reads smoothly.
- But answers start later, use the source documents less well and help less.
- No dashboard changes, because the dashboards were built for services that fail clearly.

Production telemetry (data a live system sends about itself) for LLM systems must watch five things at once:

1. **Traces.** A span tree (the record of each step, shown as a tree) for every turn. It shows which search, tool and model calls happened, in what order, how long each took and how many tokens each used. For agents, the tree is the trajectory (the path the agent took).
2. **Delay that users feel.** Measure **time to first token (TTFT)** and **time per output token (TPOT)**, not only total duration. With streaming (words appear one by one), slow starts can hide inside healthy averages.
3. **Cost while it happens.** **Token burn rate** is tokens per minute, per tenant (customer group), per feature and per prompt version. It shows spending now. The monthly bill shows it too late.
4. **Quality in production.** Use **online evaluation** (scoring answers) on a sample of live traffic, with Foundry continuous evaluation. Add **implicit feedback** (signals from what users do): thumbs, copies, regenerations, rephrases and leaving early.
5. **Drift (slow change over time).** Questions, retrieved documents and answers all change. **Embedding centroid distance** and the **population stability index (PSI)** find this before the thumbs-down rate does.

One rule is more important than all five: **telemetry must never become a second, uncontrolled copy of your customers' data.**

- Prompts and completions (model answers) are not logged by default.
- Sensitive values are removed before they leave the process.
- If you truly need real content, it goes to a small, short-lived store with limited access.

Key facts to remember (as of December 2026):

- The **OpenTelemetry GenAI semantic conventions** (agreed names for AI data) have moved into a separate **`semantic-conventions-genai`** repository. The opentelemetry.io registry marks the `gen_ai.*` attributes "Deprecated (moved)". This means *moved*, not dropped. Their status is still **Development**.
- The provider attribute is **`gen_ai.provider.name`** (it replaced `gen_ai.system`). Token counts are **`gen_ai.usage.input_tokens`** and **`gen_ai.usage.output_tokens`** (they replace `gen_ai.usage.prompt_tokens` and its partner).
- Older material uses the metric names `gen_ai.client.token.usage` and `gen_ai.client.operation.duration`. They have **not been re-confirmed in the new repository**: check the current docs before you build alerts on them.
- Microsoft now points new .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (a ready-made bundle). Java stays on the **Azure Monitor OpenTelemetry Distro**. Existing Azure Monitor Distro users need no action.
- **Foundry tracing** is OpenTelemetry data stored in **Application Insights**. It supports LangChain, LangGraph, the OpenAI Agents SDK and Microsoft Agent Framework.
- After release, Foundry monitoring includes **continuous evaluation** of sampled live traffic, scheduled evaluation, scheduled red teaming (planned attack testing) and Azure Monitor alerts.

> 🔗 **Deep dive:** this chapter assumes you know what a trace, a span and a correlation ID are. It also assumes you know how W3C Trace Context carries them between services. That is taught in [Correlation ID, trace ID, span ID, request ID: untangling the words](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words) and [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) in the Services track. Sampling basics are in [Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything). SLOs (service targets), burn-rate alerting and KQL (the Azure query language) in depth belong to the [Observability and SRE track](#sre-story). This chapter covers what is different about LLMs.

## Words you need

| Word | Simple meaning |
|---|---|
| Telemetry | Data a live system sends about itself |
| Trace | The full record of one request, step by step |
| Span | One step in a trace, with a start and end time |
| Attribute | A named value stored on a span |
| TTFT | Time to first token: how long until the first word appears |
| TPOT | Time per output token: how fast the words arrive after that |
| Token | A small piece of text. Models read, write and charge by tokens |
| Burn rate | How fast you use tokens, usually per minute |
| PII | Personal data, such as a name or card number |
| Redaction | Removing or hiding sensitive text |
| Online evaluation | Scoring a sample of live answers |
| Drift | Questions, documents or answers slowly change |
| Embedding | A list of numbers that stands for the meaning of a text |
| PSI | Population stability index: one number for how much a spread of values changed |
| Distro | A ready-made bundle of the OpenTelemetry tools |

## The production AI crisis

A card number appears in a trace, and users see slow replies that nobody noticed.

### Month 5, Monday 08:40: the card number in the trace

It is 08:40 on a grey Monday. The support floor is half empty. One analyst is about to find a sixteen-digit number in a place where it must never be. Nothing is down. Nothing shows red. That is why this crisis is so dangerous.

It is the fifth month since FinPulse launched Pulse Assist and Pulse Agent. A support analyst is checking a customer complaint about a disputed transaction. She opens Application Insights, finds the conversation by its ID, and opens the span for the model call. She wants to see what the assistant was asked.

The span has an attribute with the full prompt. The prompt contains the customer's message. The message says: "My card 4111 1111 1111 1111 was charged twice at the hotel, please fix it."

She sends **Shweta**, the security lead, a screenshot of the attribute name, not the value. By 09:30 Shweta has confirmed that it is not only one conversation.

- She searches for numbers that pass the Luhn check (a maths test that every real card number passes).
- They appear in **2,317 spans** across **1,904 conversations** in the last 30 days.
- Some are prompts. Some are answers that repeat the number.
- A few are error messages from a parser that logged a whole tool message.

The cause goes back to month 3. **Nikhil**, the engineer who shipped the first release, was fixing Pulse Agent's tool loops ([Chapter 5](#llmops-agent-eval)). He turned on the switch that records content, in the shared settings.

It worked, and the loop was fixed in two days. Nobody turned the switch off. Nothing told anyone it was on: no policy, no pipeline check, no scan of the telemetry.

**Prakash**, head of compliance, asks three questions:

- Who can read `appi-finpulse`? 41 people, including two contractors.
- How long is data kept? 90 days, plus a forgotten export to a storage account.
- Has it left the region? No, but the export's access keys sat in a pipeline variable.

```mermaid
pie title Where the 2,317 card-number hits were found
  "Prompt content attributes" : 1388
  "Completion content attributes" : 702
  "Tool argument attributes" : 151
  "Exception messages" : 61
  "Custom log statements" : 15
```

*Most of the leak came from one switch. The rest came from places that nobody thinks of as "logging content": tool arguments and error text.*

### Month 5, the same week: the latency nobody saw

While security works on the personal data incident, **Pankaj**, the customer success lead, forwards complaints. They say the same thing: "it just sits there", "blank bubble for ages". He asks **Suresh**, the SRE and observability lead, what is wrong.

Suresh's dashboard says nothing is wrong. Pulse Assist's request duration has a mean of **9.2 seconds** and a p95 (95 of 100 are faster) of **14 seconds**. It has been flat for six weeks, with errors under 0.3%.

But the dashboard measured total duration, up to the last streamed token. Users feel the wait before the first word, and nobody measured that. Suresh works out TTFT from times that the streaming code had already logged. Now the picture changes:

| | Month 3 | Month 5 |
|---|---|---|
| TTFT, p50 | 0.9 s | 3.4 s |
| TTFT, p95 | 1.6 s | 6.8 s |
| TPOT, p50 | 22 ms | 22 ms |
| Output tokens per answer, mean | 380 | 260 |
| End-to-end, mean | about 9.2 s | about 9.1 s |

The total stayed flat because two changes cancelled each other:

- A month-4 prompt change asked for shorter answers. Output fell from about 380 tokens to 260.
- Retrieval (document search) was widened from 5 to 12 chunks (pieces of documents). The prompt the model must read before its first word became three times bigger.
- At busy times, the deployment hit its tokens-per-minute limit. Requests waited and retried before the answer even started.

### Month 5, week 3: the questions nobody had planned for

Two weeks before the card number was found, FinPulse launched the **Pulse Travel Card**. It has no foreign transaction fees, plus travel insurance and airport lounge access. Marketing worked well.

Within days, about a fifth of Pulse Assist's questions were about travel. "Am I covered if my flight's cancelled?" "Do I pay a fee in euros?" "How do I get into the lounge in Frankfurt?"

The travel card's policy documents were approved and stored in SharePoint. But they were not in the search index, because nobody had updated the source list of the loading job. Retrieval returned the closest documents it had: the standard card's fee list and a general insurance FAQ.

The model answered from them. Some answers were unclear. Some were wrong, because the standard card charges a foreign transaction fee and the travel card does not.

None of the offline checks (tests before release) caught it. `pulse-golden-v3` is the 600-case golden set (trusted test questions) from [Chapter 2](#llmops-golden-datasets). It was built before the travel card existed. It had zero travel questions. Every nightly evaluation passed.

The signs were there in production, if anyone had looked:

- The **centroid** of question embeddings (the "average question") had moved clearly from its month-4 position.
- The spread of **top-1 retrieval similarity scores** (how close the best document is) had moved down: fewer strong matches, more weak ones. Its PSI against the month-4 baseline (normal starting level) was **0.18**.
- The share of questions that did not fit any known topic group jumped from 2% to 22%. That is a topic-mix **PSI of 0.53**.

### And the feedback nobody read

The thumbs-down rate for travel conversations rose from the usual 4% to **11%** in ten days. Clicks to regenerate travel answers doubled. Nobody joined, charted or alerted on the feedback table. Pankaj's team was forwarding by hand the complaints that the product was already recording.

```mermaid
timeline
  title Month 5 at FinPulse, what happened and what was visible
  section Weeks 1 to 2
    Travel card launches : Travel questions reach about 20 percent of traffic
    Index not updated : Retrieval falls back to standard card documents
  section Week 3
    Thumbs-down on travel answers rises to 11 percent : Feedback table unread
    Topic-mix PSI reaches 0.53 : No drift job exists
  section Week 4
    Monday 08.40 card number found in a trace : 2317 spans with card numbers
    Monday 14.00 Pankaj escalates blank bubble complaints : TTFT p50 found at 3.4 s
    Friday blameless review : Five gaps, one root cause
```

*FinPulse already had the data for every problem. None of it was on a screen that anyone looked at.*

### Friday: the review

**Anita**, VP Engineering and head of the AI platform, leads a blameless review (find causes, blame nobody). She starts clearly: "Nikhil did the right thing in month 3. He needed to see the prompts to fix the loop. The platform let him do it with one switch that had no end date, no owner and no alarm. That is a platform gap, and it is ours."

**You** are the principal LLMOps architect that FinPulse hired in month 1. You write the findings on the whiteboard:

1. **Content recording was a simple setting, not a controlled change.** It was not forced to be off. It had no end date. Nothing scanned the telemetry for personal data.
2. **Delay was measured where it was easy, not where users feel it.** No TTFT, no TPOT, only total duration.
3. **Quality was measured only offline.** The golden set could not test a product that did not exist when it was built. Nothing checked a sample of live traffic.
4. **Feedback was collected but not used.** It was not joined to traces. There were no rates and no alerts.
5. **Nothing watched the inputs.** No drift detection on questions, search scores or topics.

There is one root cause under all of these: **FinPulse monitored Pulse Assist like a web API.** The traces showed HTTP calls, not a turn. They had no search step, safety check results, token sizes, agent path, judge score or user reaction.

**Rajesh**, the CEO, wants one sentence for the board. You give him: "We could see that Pulse was running, not whether it was any good, and we kept data we should never have kept. By the end of month 6 we will see quality and delay for every turn, with no customer content in telemetry."

## How it works under the hood

"Tell me what to put on the screen," says Suresh. Here are the candidates, one by one: traces, delay, online evaluation, user feedback and drift.

> [!WARNING]
> Do not log prompts or answers by default. Otherwise your telemetry becomes a second copy of customer data.

### Five signals, one picture

**In plain English:** an LLM application can be running, fast and wrong at the same time. So no single number tells you it is healthy. You watch five things together and link them all to the same conversation:

- what happened;
- how long users waited;
- what it cost;
- how good the answers were;
- whether the questions are changing.

**The everyday analogy:** think of a passenger flight.

| On the flight | In your system |
|---|---|
| The **flight data recorder** saves what every system did and when | Your trace |
| The **cockpit instruments** show speed, height and fuel use now | TTFT, TPOT and token burn |
| The **cabin crew's reports** say how passengers are doing | Implicit feedback |
| The **check-ride**: an examiner flies with a sample of crews | Online evaluation |
| The **weather radar** shows changes ahead before you reach them | Drift detection |

No single instrument says the flight is going well. A plane can be on time and flying into a storm. You need all of them on one screen, joined by the flight number. In LLM telemetry, that number is the **trace ID** for each turn and the **conversation ID** for each session.

Where the analogy breaks: a plane's instruments are fitted and approved at the factory. Yours are only what your team remembered to add. That is how FinPulse ran for five months with no TTFT measure and no drift detection at all.

#### Worked example: one travel conversation, five signals

In week 3 of month 5, a customer asks, "Do I pay a fee in euros on the travel card?". Here is what each signal could say about that one turn, joined by its trace ID:

| Signal | What it recorded | What it means |
|---|---|---|
| Trace | Retrieval returned the standard card fee schedule; top-1 score 0.68 | The right document wasn't found |
| Latency | TTFT 3.9 s, TPOT 22 ms | A slow start, normal decode |
| Cost | 9,800 input tokens for one answer | Twelve chunks of mostly irrelevant context |
| Quality | Sampled for online evaluation (new cluster stratum); Relevance 2 | The answer didn't fit the question |
| Feedback and drift | Rephrase, then regenerate; the query lands in "unassigned" | The user noticed; so did the topic model |

One row alone is only a hint. All five together on one screen tell a clear story. An on-call engineer can act on it in minutes: the knowledge is missing. It is not a model problem.

> **Boundary check:** five signals joined by an ID show a picture, not a diagnosis. They tell you *where* to look. A low score with a weak search match still needs a person to confirm the cause. The triage rubric (rules for sorting problems) later in this chapter is for that.

**Edge cases and exceptions:**

- **Signals without a join key.** A thumbs-down sent without the turn's trace ID is a number with no context. Reject feedback events that have no trace ID. Do not store them half-useful.
- **Signals on different clocks.** Drift is measured daily. Burn rate is per minute. Online evaluation arrives minutes after the answer. Dashboards must line them up by time window, or a fix can seem to happen before the problem.

> **Mini-challenge:** one morning, online Groundedness (answers supported by the documents) is flat, TTFT is flat, and frustration rate is flat. But burn rate doubles for one tenant. What is the most likely story?

<details><summary>Answer</summary>

The *amount or behaviour* of use changed for that tenant, not the quality. It could be a retry loop in their code, a batch job, or scraping (automated copying of data). This is the month-7 pattern in [Chapter 9](#llmops-finops).

Check the tenant's request count and tokens per request. If requests doubled, it is traffic. If tokens per request doubled, look for a growing context or a loop.

</details>

```mermaid
mindmap
  root((Pulse telemetry))
    Traces
      Span tree per turn
      Agent trajectory
      GenAI attributes
      Redacted before export
    Latency
      TTFT
      TPOT
      Queue and retry time
      End to end
    Cost
      Tokens per minute
      Per tenant and feature
      Per prompt version
    Quality
      Online evaluation sample
      Thumbs and regenerate
      Rephrase and abandon
      Escalation to a human
    Drift
      Query centroid distance
      Retrieval score PSI
      Topic mix PSI
      Output length and refusals
```

*Five signals, one join key. If you cannot join a signal to a trace ID or a conversation ID, it cannot explain anything.*

### Distributed tracing across chains and agents

**In plain English:** a trace is the step-by-step record of one turn, drawn as a tree. For an LLM feature, each model call, search, tool call and safety check is one step. Each step has its time and token counts attached.

**The everyday analogy:** a hospital patient's notes for one visit. Check-in, blood test, X-ray, doctor review and prescription each have a time, a person and a result. All are filed under one visit number. Where the analogy breaks: people write patient notes and they know the visit matters. Code writes spans. If one step forgets to pass on the visit number, its records are filed nowhere.

You already know the basics. A **trace** is one unit of work. It is made of **spans**, each with a start, an end, a parent and some attributes.

The trace context travels between services in the `traceparent` header. That does not change for LLM applications. What changes is the *shape* of the tree and what you put on each span.

An LLM turn's trace is **deep and has many branches**. An agent's trace also **changes in size**: the same question can give three spans or thirty. For an agent, the span tree *is* the trajectory you learned to score in [Chapter 5](#llmops-agent-eval).

If you cannot rebuild it from production traces, you cannot evaluate how production behaves.

Here is one Pulse Agent turn. A customer asks to dispute a hotel charge that was taken twice.

```mermaid
flowchart TB
  T["POST /chat<br/>server span, 7.9 s"] --> G1["guardrail input<br/>Prompt Shields, 140 ms"]
  T --> A["invoke_agent pulse-agent<br/>6.9 s"]
  A --> C1["chat gpt-5.6-terra<br/>plan, 1.4 s, 3,100 in, 90 out"]
  A --> X1["execute_tool get_transactions<br/>320 ms, 14 rows"]
  A --> C2["chat gpt-5.6-terra<br/>choose card, 1.1 s, 4,200 in, 60 out"]
  A --> X2["execute_tool get_card_details<br/>90 ms"]
  A --> R["retrieval dispute-policy<br/>410 ms, 5 chunks"]
  R --> E["embeddings<br/>60 ms"]
  A --> C3["chat gpt-5.6-terra<br/>propose dispute, 1.6 s, 6,900 in, 140 out"]
  A --> X3["execute_tool create_dispute<br/>approval required, 1.2 s"]
  A --> C4["chat gpt-5.6-terra<br/>final answer, 1.0 s, 7,300 in, 180 out"]
  T --> G2["guardrail output<br/>content filter, 90 ms"]
  T --> EV["online eval sampled<br/>async, not on the path"]
```

*Read it from top to bottom as the agent's story: plan, look, choose, check policy, act with approval, answer. The times and token counts on each span turn "it is slow" into "the third model call reads 6,900 tokens".*

Four design rules make a span tree like this useful.

**1. One span for each meaningful step, named for the operation.** `gen_ai.operation.name` takes values such as `chat`, `embeddings`, `execute_tool` and `invoke_agent`. Span names join the operation with the model or tool, for example `chat gpt-5.6-terra` (check the new repository for the exact naming rules). A reader should see what happened, not `HttpClient.SendAsync` five times.

**2. Give spans the correct parents.** Model and tool calls inside an agent run are children of its `invoke_agent` span. Frameworks with built-in tracing (Microsoft Agent Framework, LangGraph, the OpenAI Agents SDK) pass the context to background tasks for you. Loops you write yourself must pass it in code, or the tree breaks into pieces.

**3. Put numbers on spans, not content.** These are safe and useful: token counts, models, finish reasons, chunk and row counts, tool names, safety check results and prompt versions. Prompt, answer, tool argument and chunk text are not safe by default.

**4. Record the decision, not only the call.** You often cannot see how a model reasons. But you can record what it decided: which tool, which card out of how many, whether the arguments matched the schema (expected format), and whether a person approved. The trajectory metrics in [Chapter 5](#llmops-agent-eval) need those fields.

The sequence diagram shows how the spans match the calls between separate programs:

```mermaid
sequenceDiagram
  participant U as Customer app
  participant API as Pulse API on Container Apps
  participant GW as apim-finpulse
  participant M as Azure OpenAI gpt-5.6-terra
  participant TL as Tool service
  participant AI as appi-finpulse
  U->>API: POST /chat with traceparent
  API->>API: start server span and invoke_agent span
  API->>GW: model call 1, traceparent propagated
  GW->>M: forward, emit token metric with tenant dimension
  M-->>GW: streamed tokens
  GW-->>API: first token at 1.1 s, last at 1.4 s
  API->>TL: execute_tool get_transactions, child span
  TL-->>API: 14 rows, no content on span
  API->>GW: model calls 2 to 4, each a child chat span
  GW-->>API: streamed answer
  API-->>U: streamed answer, TTFT recorded on the span
  API->>AI: export spans after redaction processor
  Note over API,AI: batch export, so telemetry never blocks the answer
```

*The gateway (the front door for model calls) sees every model call and token count. The app sees the whole turn. You need both, joined by the same trace ID.*

> **Aha!** Agent traces are not all the same shape, and that is by design. "p95 duration of /chat" mixes a two-span turn with a thirty-span turn. First group agent turns by **model calls per turn** and **tool calls per turn**. Then look at duration inside each group.

> **Boundary check:** a span tree shows what the code did and how long it took. It cannot show *why* the model chose a tool. It cannot tell you the answer was right. Use trajectories together with the evaluators from [Chapter 5](#llmops-agent-eval). A clean tree of a wrong action is still a wrong action.

**Edge cases and exceptions:**

- **Wrong parents in background work.** A tool call started on another thread without the current context becomes a new root trace. You then see many one-span traces named `execute_tool`. Fix it by passing the context in code, or use a framework with built-in tracing.
- **Retries inside the SDK.** An SDK that retries a 429 (too many requests) by itself may show one span that lasts four seconds. Record retries as child spans, or store a retry count attribute. If not, you will blame the model for waiting time.
- **Very long agent runs.** A run of thirty steps can pass the tracing tool's limit on span count or data size per trace. Keep attributes small and numeric so the whole tree is kept.

> **Mini-challenge:** after a release, Pulse Agent's p95 turn duration jumps from 8 s to 14 s. But p95 duration *per model call* is the same. What do you check next?

<details><summary>Answer</summary>

Check the number of model and tool calls per turn. If each call takes the same time but turns are slower, turns have more steps. The agent is looping, checking again or calling an extra tool.

Group turns by call count. Compare the groups before and after the release. Then read a few of the long trees.

</details>

#### Streaming changes when a span ends

A streamed call has three moments: request sent, **first token** and **last token**. End the span at the last token. Put TTFT on the span as an attribute (FinPulse uses `pulse.ttft_ms`). Also record it in a histogram metric (a count of values in ranges) for percentiles.

Streaming has a trap. When the user disconnects, some tracing libraries end the span early with no error. Then abandoned answers look fast and successful. Record the outcome (`completed`, `client_disconnected`, `content_filtered`, `error`) as an attribute. A disconnect is also implicit feedback.

> **Mini-challenge:** after a release, p95 total delay for Pulse Assist *falls* by 30%. Nobody changed the model or prompt. What should you check before you celebrate?

<details><summary>Answer</summary>

Check the mix of `pulse.stream.outcome` values. Maybe more users disconnect in the middle of the answer, for example because TTFT got worse and they gave up. Their spans end early and pull the delay down. If total time falls while `client_disconnected` rises, things got worse, not better.

</details>

#### Agents across process boundaries

Passing through a queue or a separate tool service is normal context passing. See [Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus). Systems with many agents have one extra rule: **each agent call gets its own `invoke_agent` span** with `gen_ai.agent.name`.

If not, a handoff from the triage (sorting) agent to the disputes agent looks like one long, confusing run.

### OpenTelemetry GenAI semantic conventions

**In plain English:** **semantic conventions** are a shared word list. Everyone agrees that "the model you asked for" is always called `gen_ai.request.model`. "The tokens you sent" are always `gen_ai.usage.input_tokens`, whatever SDK or framework made the span. Without this, every library invents its own names. Then your queries need many `coalesce()` calls (use the first value that is not empty) for five spellings of "prompt tokens".

**The everyday analogy:** airport codes. Each airline could call Frankfurt something different in its own systems. But all agree on FRA, so a bag tag printed in Mumbai is read correctly in Chicago. The GenAI conventions do the same job for LLM telemetry.

Where the analogy breaks: airport codes almost never change. The GenAI conventions are still in Development and have already renamed core attributes. So you must plan for names to change.

#### Where they live now, and what that means

As of December 2026, the GenAI conventions are in their own repository, **`open-telemetry/semantic-conventions-genai`**. The opentelemetry.io registry shows every `gen_ai.*` attribute as **"Deprecated (moved)"**. The definitions have moved to a new place.

They were not dropped. Outside articles say the move happened in semconv v1.42.0 in mid-2026. That is not officially confirmed, so check the repository's history if the date matters.

Their status is **Development**. In practice this means:

- **Names can still change.** They already have: `gen_ai.system` became `gen_ai.provider.name`, and `gen_ai.usage.prompt_tokens` became `gen_ai.usage.input_tokens` (together with `output_tokens`).
- **Libraries change at different times.** One SDK may write old names, another new names, and a framework both.
- **You may need to switch new names on.** Older guidance mentions `OTEL_SEMCONV_STABILITY_OPT_IN=gen_ai_latest_experimental`. It is not confirmed whether this still applies after the move, so check your library's docs.

#### The attributes FinPulse relies on

| Attribute | Meaning | Pulse example | Notes |
|---|---|---|---|
| `gen_ai.operation.name` | What kind of operation | `chat`, `embeddings`, `execute_tool`, `invoke_agent` | Drives span naming and dashboard grouping |
| `gen_ai.provider.name` | Which provider served it | `azure.ai.openai` (check the current value list) | Replaced `gen_ai.system` |
| `gen_ai.request.model` | The model or deployment you asked for | `gpt-5.6-terra` | What your config says |
| `gen_ai.response.model` | The model that actually answered | `gpt-5.6-terra-2026-07-09` | Differs from the request with routers and auto-upgrades; alert on unexpected values |
| `gen_ai.usage.input_tokens` | Tokens sent | 6,900 | Replaced `gen_ai.usage.prompt_tokens` |
| `gen_ai.usage.output_tokens` | Tokens generated | 140 | Reasoning tokens may be counted separately by the provider; check the response usage fields |
| `gen_ai.request.temperature` | Sampling temperature | 0.2 | Only where the model accepts it |
| `gen_ai.response.finish_reasons` | Why generation stopped | `["stop"]`, `["length"]`, `["content_filter"]` | `length` is a silent truncation; alert on its rate |
| `gen_ai.conversation.id` | The session | `conv-7f3a…` | Your join key for feedback |
| `gen_ai.agent.name` | Which agent | `pulse-agent`, `pulse-disputes` | Essential for multi-agent trees |
| `gen_ai.tool.name` | Which tool | `get_transactions` | On `execute_tool` spans |

Two of these need a closer look.

**`gen_ai.response.model` compared with `gen_ai.request.model`** warns you early when the model changes without notice. This was the month-4 crisis in [Chapter 6](#llmops-cicd-gates). If you use the Foundry model router, or a deployment is upgraded automatically, the response model tells you what really answered.

A KQL alert on "response model not in the approved list" costs nothing. It would have caught month 4 in minutes.

**`gen_ai.response.finish_reasons`** catches cut-off answers. When an answer stops because it reached `max_output_tokens`, the user sees a half sentence, but the request is a 200. A rising `length` rate after a prompt change is a common sign that something got worse.

#### Metrics: use them, but don't hard-code their names yet

Older versions of the conventions define **`gen_ai.client.token.usage`** and **`gen_ai.client.operation.duration`** histograms, and many libraries send them. They **haven't been re-confirmed in the new repository**, so FinPulse treats them as "check before alerting":

- Build dashboards from **span attributes** first and metrics second.
- Keep alert queries in one place, so a rename is a one-line change.
- Send your own metrics, with your own name prefix, for TTFT, TPOT, safety check results and evaluation scores.

#### Your own attributes: a namespace you control

Never invent new `gen_ai.*` names. The conventions may later define the same idea in a different way. Then your old data clashes and you cannot fix it. FinPulse uses a `pulse.*` namespace (name prefix) for everything that belongs to them:

| Attribute | Example | Why it's there |
|---|---|---|
| `pulse.config.version` | `pulse-assist@3.4.1` | Joins production behaviour to the versioned configuration bundle (prompt, model pin, settings) in the registry from [Chapter 6](#llmops-cicd-gates) |
| `pulse.tenant.tier` | `retail`, `business` | Cost and quality by segment, without a customer identifier |
| `pulse.ttft_ms` | 1,120 | Latency users feel |
| `pulse.retrieval.top1_score` | 0.81 | Input to drift detection |
| `pulse.retrieval.chunk_ids` | hashed IDs | Lets you reproduce retrieval without storing text |
| `pulse.guardrail.input` and `pulse.guardrail.output` | `pass`, `blocked:jailbreak` | Safety signal per turn |
| `pulse.stream.outcome` | `completed`, `client_disconnected` | Implicit feedback and honest latency |
| `pulse.content.captured` | `false` | Proves, per span, that content wasn't recorded |

> **Watch out!** Do not put a raw customer ID, email address or account number on spans "for joining". Use the conversation ID. If you need analysis per customer, use a salted hash (a scrambled ID) that only a controlled service can reverse. Many more people can read telemetry than your customer database. Telemetry usually has different rules for how long it is kept.

> **Interview tip:** if asked "what would you put on an LLM span?", answer in three groups:
>
> - the **conventions**: operation, provider, models, tokens, finish reason, conversation, agent and tool;
> - **your own namespace**: prompt version, TTFT, search scores, safety check results;
> - what you **leave out on purpose**: no prompt or answer text.
>
> The third group shows you have done this in a company with strict rules.

#### Worked example: the rename that halved the token chart

In month 4, one Python service upgraded its tracing library and started writing `gen_ai.usage.input_tokens`. The .NET tool service still wrote `gen_ai.usage.prompt_tokens`. A workbook tile (a chart on a dashboard) added up only the old name.

It showed input tokens falling by 46% overnight (illustrative), and someone briefly celebrated the saving. The query later in this chapter uses `coalesce()` on both names and puts the line back where it belongs.

> **Boundary check:** conventions give you the same names, not the same meaning. Two SDKs can both write `gen_ai.usage.output_tokens` but disagree on whether reasoning tokens (tokens the model uses to think) are included. Check what each library counts before you compare numbers between services.

**Edge cases and exceptions:**

- **Double spans from double tracing.** A framework's built-in tracing plus your own wrapper can make two `chat` spans per call. That doubles every token total. Choose one source for each call and check it in a test.
- **Provider names from gateways.** A call through APIM may be labelled with the gateway's provider value or the backend's, depending on the library. Decide which you want, and make them the same in the query.

> **Mini-challenge:** a teammate wants to add `gen_ai.pulse.ttft_ms` "so it sits with the other GenAI attributes". What do you say?

<details><summary>Answer</summary>

No. Never invent names under `gen_ai.*`. The conventions may later define a TTFT attribute with a different unit or meaning. Then your old data clashes and you cannot clean it. Use `pulse.ttft_ms`, in the namespace FinPulse owns.

</details>

### Catch telemetry schema changes before reports show zero

A **telemetry schema** is the set of field names and types that your services write. Your queries depend on it, but nothing forces the writer and the reader to agree. When a library upgrade renames a field, the query doesn't fail. It adds up nothing and shows a clean zero.

That is dangerous for numbers that drive money, such as Pulse's cost per team. The provider still charges, but your report says one team used nothing.

Protect the queries in four ways:

- **Pin and review versions.** Treat a tracing library upgrade like an API change. Read its release notes and settings, because defaults can change which names it writes.
- **Test the contract.** In CI, make one model call, capture the span and assert that each field you query is present. Check your own tags too, such as the team code.
- **Read both names during a move.** Put that rule in one shared function, not in every chart.
- **Alert on absence.** Count spans that have no token field, instead of only adding up the values.

This query shows the share of model spans with no input token count. Shape only: check your table and field names.

```kusto
AppDependencies
| where Properties has "gen_ai."
| summarize missing = countif(isnull(Properties["gen_ai.usage.input_tokens"])), total = count() by AppRoleName
| extend missingShare = todouble(missing) / total
```

Also compare your total with the provider's own usage figures each day. If the two drift apart, something in your telemetry changed or got lost.

### The Microsoft OpenTelemetry Distro vs the Azure Monitor Distro

**In plain English:** a **distro** is the OpenTelemetry SDK plus a useful bundle. The bundle has exporters (they send the data out), common tracing add-ons, automatic details about the server, and default settings for sampling and batching.

Until 2026, the Azure answer was the **Azure Monitor OpenTelemetry Distro**: `Azure.Monitor.OpenTelemetry.AspNetCore` for .NET, `azure-monitor-opentelemetry` for Python, `@azure/monitor-opentelemetry` for Node.js, and the Java agent. It exports to Application Insights.

In the September 2026 update to Microsoft Learn, Microsoft **points new .NET, Node.js and Python apps to a new Microsoft OpenTelemetry Distro**:

| | Microsoft OpenTelemetry Distro | Azure Monitor OpenTelemetry Distro |
|---|---|---|
| Packages | `Microsoft.OpenTelemetry` (.NET), `@microsoft/opentelemetry` (Node.js 22 or later), `microsoft-opentelemetry` (Python 3.10 or later) | `Azure.Monitor.OpenTelemetry.AspNetCore`, `azure-monitor-opentelemetry`, `@azure/monitor-opentelemetry`, Java agent |
| Who it's for | New .NET, Node.js and Python apps | Existing apps, and **all Java apps** (agent 3.7.9) |
| Export targets | Azure Monitor, **any OTLP endpoint**, or Microsoft Agent 365 | Azure Monitor |
| Existing users | Not required | "No action needed" per Learn |
| Status | The Learn page shows no preview banner; GA status not confirmed, so check the current docs | Established |

For an LLM platform, the practical difference is **where you can send data**. FinPulse wants traces in Application Insights. It also wants the option to send a copy through an OpenTelemetry Collector (a separate relay service) that removes sensitive data.

**The everyday analogy:** buying a car with the factory options pack instead of fitting the parts yourself. Both give you a car. The pack is tested together and has a warranty. Where the analogy breaks: you cannot fit a second options pack to the same car. Two distros, or a distro plus the classic SDK, in one program fight over the same connection points.

You will also meet these related changes during the same move:

- **Direct OTLP ingestion into Azure Monitor** through the OpenTelemetry Collector has been GA (generally available) since June 2026. OTLP is the standard format for sending telemetry. You can send it from a Collector straight to Azure Monitor without the Azure exporter.
- **Application Insights .NET SDK 3.x** (announced February 2026) is built on OpenTelemetry. It keeps `TelemetryClient` for teams with lots of old code. **Don't combine it with a distro** in the same app.
- **Python OpenCensus is retired.** Move to the Microsoft distro.
- **Classic (non-workspace) Application Insights resources** were retired in February 2024. `appi-finpulse` is workspace-based. This matters later: its data is in a Log Analytics workspace, where table plans and data collection rule changes apply.

```mermaid
flowchart TB
  Q1{"New service or<br/>existing one?"} -->|"existing, already on<br/>Azure Monitor Distro"| Keep["Keep Azure Monitor Distro<br/>no action needed"]
  Q1 -->|"new"| Q2{"Language?"}
  Q2 -->|"Java"| Java["Azure Monitor Distro<br/>Java agent"]
  Q2 -->|".NET, Node.js, Python"| MS["Microsoft OpenTelemetry Distro"]
  Q1 -->|"existing, classic .NET<br/>SDK 2.x with TelemetryClient"| Sdk3["Application Insights SDK 3.x<br/>never mixed with a distro"]
  MS --> Exp{"Need a redacting<br/>Collector in the path?"}
  Exp -->|"yes"| Col["OTLP to Collector<br/>then Azure Monitor"]
  Exp -->|"no"| Direct["Export to Application Insights"]
  Keep --> Proc["In-process redaction<br/>span processor"]
  Col --> Proc
  Direct --> Proc
  Java --> Proc
  Sdk3 --> Proc
```

*Whichever distro you pick, you must have the redaction processor. Every path goes through that one box.*

#### Worked example: FinPulse's four services

| Service | Language and state | Choice |
|---|---|---|
| Pulse Assist API | Python, built in month 1 on the Azure Monitor Distro | Keep it; no action needed |
| Drift and evaluation workers | Python, new in month 5 | Microsoft OpenTelemetry Distro |
| Tool service | .NET, classic SDK 2.x with lots of `TelemetryClient` calls | Application Insights SDK 3.x, no distro alongside |
| Card ledger adapter | Java | Azure Monitor Distro, Java agent |

Four services, three different set-ups, one data store, and the same redaction rules in each.

> **Boundary check:** a distro's default settings are not your policy. For example, the .NET Azure Monitor Distro by default limits sampling to 5 traces per second. On a busy assistant this keeps only a small part of the turns. Choose your sampling on purpose, and keep the interesting traces with tail sampling (choose after the request ends). Do not just accept the default.

### Foundry tracing into Application Insights

**In plain English:** Foundry tracing is the same OpenTelemetry data, shown in a way built for AI. Connect `appi-finpulse` to the `finpulse-prod` project. Then agent runs appear in the Foundry portal as threads, with model and tool calls drawn as a tree. You can still query the same spans with KQL.

Foundry tracing supports **LangChain, LangGraph, the OpenAI Agents SDK and Microsoft Agent Framework**, and also Foundry Agent Service's own agents. For code you write yourself, you use the Azure AI or OpenAI tracing libraries, or create GenAI spans yourself.

This has two effects on FinPulse's design:

- **One store, two groups of users.** Engineers debug one conversation in Foundry. SRE asks questions about all traffic in KQL. Redaction and access control must work for both. They apply to the store, not to the screen.
- **Evaluation results are next to traces.** Foundry's continuous evaluation writes results where you can link them to the traces it scored. So "which spans got a groundedness score below 3?" is one query, not a project.

```mermaid
flowchart LR
  subgraph app["Workloads"]
    ACA["Azure Container Apps<br/>Pulse Assist API"]
    FAS["Foundry Agent Service<br/>Pulse Agent"]
  end
  GW["API Management<br/>apim-finpulse"]
  AOAI["Azure OpenAI<br/>gpt-5.6-terra"]
  COL["OpenTelemetry Collector<br/>redact and route"]
  APPI["Application Insights<br/>appi-finpulse"]
  LAW["Log Analytics<br/>workspace"]
  FP["Foundry project<br/>finpulse-prod"]
  MON["Azure Monitor<br/>alerts and workbooks"]
  ACA --> GW
  FAS --> GW
  GW --> AOAI
  ACA -->|"OTLP"| COL
  FAS -->|"traces"| APPI
  GW -->|"token metrics"| APPI
  COL --> APPI
  APPI --> LAW
  FP -->|"reads traces,<br/>writes eval results"| APPI
  LAW --> MON
```

*Three sources of telemetry (the app, the agent service and the gateway), one store, two ways to read it. The Collector is used only for the app that FinPulse fully controls.*

> **Why Application Insights, and not Prometheus with Grafana?** Suresh must open one conversation and see each model call and tool call as a tree. Prometheus collects numbers, but it has no traces and no log texts. It would show that answers are slow, not which step was slow. **I'd change when** FinPulse works in several clouds and wants one view. OpenTelemetry in the code makes that move easier. [Duel in detail](#why-monitor/h-application-insights-or-prometheus-with-grafana)

**The everyday analogy:** one security camera recording, two screens. Security watches the whole car park. A store manager replays one customer's visit. Where the analogy breaks: if you delete a clip on one screen, it is deleted for both, and the same is true for redaction. Controls belong on the recording, not the screen.

> **Boundary check:** spans that Foundry Agent Service sends straight to Application Insights skip FinPulse's Collector. So the second redaction step never sees them. On that path, the only layers are content recording turned off in the app, and the workspace rule that changes data on arrival. Count your layers for each path, not for the whole platform.

> **Watch out!** Agents-playground evaluations in Foundry are **on by default and billed**. That is fine for development projects. For `finpulse-prod`, decide on purpose what runs, on what sample, and who pays.

### Content capture vs PII: redact before export

**In plain English:** your tracing code can copy every prompt and answer into your monitoring system. For a bank, this means copying customers' card numbers and personal details into a store that many more people can read. So by default you do not do it. You also clean anything that gets through before it leaves the process.

**The everyday analogy:** cameras in a bank branch. They record the queue, the doors and the counters, never the PIN pad. To learn why a customer waited 20 minutes, the queue video is enough. Where the analogy breaks: a camera cannot start filming the PIN pad because someone turned on a debug switch. Telemetry can. That is why the rules below are enforced by code, not by a sign on the wall.

Most GenAI tracing libraries can record **message content** (prompts, answers, tool arguments and results). It is off by default. A setting turns it on, and its name differs between libraries. Examples are `AZURE_TRACING_GEN_AI_CONTENT_RECORDING_ENABLED` and `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT` (shape only, check your library's docs).

Nikhil turned on exactly this switch in month 3. The month-5 design treats content recording as what it really is: **copying customer data into a second system with different rules for access, storage time and location.**

#### The four rules

1. **Off by default, everywhere, and enforced.** Production has content recording off. A policy check fails the deployment if the setting is on. This is a real check, not just an agreement.
2. **Redact inside the program, before sending.** If not, the raw data has already crossed a network and been held in memory.
3. **Several layers of protection.** Add a second step in the Collector. As the last layer, add a **data collection rule (DCR) transformation** on the workspace. This is a rule that changes data on arrival.
4. **A separate path for real content.** Use a "content vault" (a locked store) for a small sample. It needs consent and a short storage time. People get access only when needed, through PIM (temporary approved access).

#### What to record instead of content

You can fix most problems without the text. FinPulse records:

- **sizes and counts**: tokens, messages, chunks, argument bytes;
- **fingerprints**: a salted hash of the cleaned-up prompt;
- **IDs of things it owns**: hashed chunk IDs, document and prompt versions, tool names;
- **results**: safety checks, schema checks, evaluation scores;
- the **topic cluster** (group of similar questions) a question fell into.

Sometimes an investigation needs the words. Then a support engineer asks for vault access to one conversation, with a reason and an end date.

#### Redaction patterns that matter for a fintech

| Pattern | Detection | Action |
|---|---|---|
| Card numbers (PAN) | 13 to 19 digits with optional spaces or dashes **and** a passing Luhn check | Mask to the last four digits |
| Bank account and routing numbers | Format rules per country; routing number checksum in the US | Mask fully |
| Social Security numbers | Format plus known invalid ranges | Mask fully |
| Email addresses and phone numbers | Regular expressions | Replace with a type token |
| Names and addresses in free text | Azure AI Language PII detection, in an async path | Replace with a type token |
| Secrets and tokens | Known key formats, high-entropy strings | Drop the attribute |

Regular expressions (text patterns) are fast enough for the check inside the program. Model-based personal data detection (Azure AI Language) finds more in free text but adds a network call. So FinPulse uses it on the path that loads data into the content vault.

The check on the way in is in [Guard 3: redact private data with Azure AI Language](#azure-production/h-guard-3-redact-private-data-with-azure-ai-language).

> **Aha!** The Luhn check makes a card number (PAN) detector usable. Financial telemetry is full of 16-digit transaction and reference numbers. Only about one random 16-digit number in ten passes Luhn, but real card numbers always pass.

```mermaid
stateDiagram-v2
  [*] --> Created: span attribute set in code
  Created --> Masked: in-process processor matches a pattern
  Created --> Clean: no sensitive pattern
  Masked --> Exported: batch exporter
  Clean --> Exported: batch exporter
  Exported --> Rescanned: Collector redaction pass
  Rescanned --> Ingested: DCR transformation, last line
  Ingested --> Retained: workspace retention by table plan
  Retained --> Purged: retention ends
  Created --> Vaulted: sampled content capture with consent
  Vaulted --> Purged: 14 days, access by PIM only
  Purged --> [*]
```

*There are two paths. Almost everything takes the top one and never carries content. The vault path is narrow, sampled and short-lived.*

#### Worked example: one attribute through every layer

Suppose a log line written by hand is missed in code review. It puts a tool's error text on a span: `"Card 4111 1111 1111 1111 declined; ref 5500 0000 0000 0005 4"`.

| Layer | What it does | Result |
|---|---|---|
| In-process processor | PAN regex finds two digit runs; Luhn passes on the first, fails on the 17-digit reference | `"Card [PAN ****1111] declined; ref 5500 0000 0000 0005 4"` |
| Collector redaction | Coarse digit-run pattern on any value | Masks the reference too: safe, less readable |
| Workspace transformation | Coarse digit-run mask on properties | Nothing left to mask |
| Hourly canary query | Looks for any long digit run | Returns zero rows |

The first layer kept the reference number readable for support. The rough later layers would have caught the card number even if the first layer had a bug. That is several layers of protection working. (The card number above is a standard test number, not a real one.)

> **Boundary check:** pattern-based redaction only catches things with a pattern. A customer may type the card number as words, split it over two messages, or write a name and address in free text. The patterns will miss these. The vault, short storage and limited access make this remaining risk acceptable.

**Edge cases and exceptions:**

- **Error messages.** Parsers often put the whole failing message into the error text. That is how 61 of the 2,317 hits got in. Clean error events too, not only span attributes.
- **Hashes of small sets of values.** A salted hash of a card's last four digits can be guessed in 10,000 tries. Hash only values with many possible values, and keep the salt (secret extra text) in Key Vault.
- **Masking too much.** If you mask every 16-digit number, you hide transaction references that support needs. That is why the first layer uses Luhn and the rough layers come after it.

> **Mini-challenge:** find the leak. A team removes `gen_ai.input.messages` and `gen_ai.output.messages` by name and masks card numbers in every text attribute. Then they add `pulse.retrieval.chunk_text` "for debugging retrieval". What is wrong?

<details><summary>Answer</summary>

Retrieved chunks can contain customer data (statements, uploaded documents, earlier messages). `pulse.retrieval.chunk_text` is not on the list of content keys, so only the card number pattern protects it. Names, addresses and account details get through. Record hashed chunk IDs and scores instead. Keep any chunk text in the vault for sampled turns.

</details>

#### Retention and table plans

Application Insights data is stored in Log Analytics tables. Each table has a **plan**. Analytics is the default, with full KQL and alerts. Basic has 30 days of interactive storage, and you pay for data loaded plus queries. The third is **Auxiliary / Lake** (the portal's current label; the REST value is `Auxiliary`). Two facts matter for LLM telemetry:

- **If you move a table to Auxiliary / Lake, its alerts stop.** Do not move a table that your quality or personal data alerts query.
- **You can change a table's plan only once a week.** Decide with care.

FinPulse keeps spans and metrics in Analytics for 30 days, and the content vault for 14 days. It keeps daily quality and drift summaries (aggregated) for two years for audit. [Chapter 10](#llmops-governance) needs these.

> **Boundary check:** the retention period (how long data is kept) limits data in the workspace only, not copies elsewhere. In the month-5 incident, a forgotten export to a storage account kept spans long after the workspace would have deleted them. Every export, data collection rule and diagnostic setting is part of retention. List them all, and give each one an owner.

### Latency anatomy: TTFT, TPOT and token burn

**In plain English:** a streamed answer has two speeds. One is how long until the first word appears. The other is how fast the words arrive after that. Users judge mostly by the first. So you measure both, not one total.

**The everyday analogy:** a restaurant. **TTFT** is the wait from ordering to the first dish. **TPOT** is the speed of the dishes after it. People judge a restaurant mostly by the first wait, and so do chat users. Where the analogy breaks: a kitchen can bring bread while you wait. A chat bubble can only show a loading sign, so users feel every second of TTFT.

"But the total is the same," says Suresh. "About 9 seconds then, about 9 seconds now." Pankaj says nothing. He opens the chat, types a question and lets everybody look at the empty bubble. One second. Two. Three. "That," says Pankaj, "is what they write to me about."

The definitions, for one streamed model call:

- **TTFT** (time to first token) = time the first output token arrives − time the request was sent.
- **TPOT** (time per output token) = (time the last token arrives − time the first token arrives) ÷ (output tokens − 1).
- **End-to-end** = TTFT + TPOT × (output tokens − 1).
- **Output throughput** per call = 1 ÷ TPOT, in tokens per second.

TPOT divides by output tokens minus one because the first token's time is already in TTFT. Some tools call it inter-token latency (ITL).

**What makes TTFT slow or fast.** Everything before the model sends its first token:

- your own work first: safety checks, document search, building the prompt;
- the gateway;
- **waiting in a queue and retries** at the model endpoint;
- **prefill**, which is the model reading the whole prompt. Prefill takes longer with more input tokens. Prompt caching (reusing the same start of a prompt, covered in [Chapter 9](#llmops-finops)) makes it shorter.
- for reasoning models, **reasoning time** (thinking) before the visible answer starts.

**What makes TPOT slow or fast.** How fast the model writes on that deployment, competition for shared capacity, and the model's size. You control it mainly by choosing the model and deployment type.

Here is month 5's TTFT split into parts, before and after, for a typical (median) Pulse Assist turn:

```mermaid
gantt
  title Median TTFT, month 3 vs month 5
  dateFormat x
  axisFormat %S.%L
  section Month 3, 0.9 s
  Gateway :a1, 0, 40ms
  Prompt Shields :a2, after a1, 150ms
  Embed and search, 5 chunks :a3, after a2, 300ms
  Queue at the deployment :a4, after a3, 50ms
  Prefill and first token :a5, after a4, 360ms
  section Month 5, 3.4 s
  Gateway :b1, 0, 40ms
  Prompt Shields :b2, after b1, 150ms
  Embed and search, 12 chunks :b3, after b2, 550ms
  Queue and 429 retries :b4, after b3, 1600ms
  Prefill and first token :b5, after b4, 1060ms
```

*There were two causes, and a total-time metric could not see either. Requests queued behind a TPM (tokens per minute) limit, and prefill took longer because the prompt had grown by about 7,000 tokens.*

The fix had three parts:

- retrieval back to 6 chunks, with a reranker (a second step that sorts results better) (see the RAG track's [hybrid search and reranking](#rag-hybrid-rerank) chapter);
- a fixed start of the prompt that can be cached;
- busy-time traffic moved to a deployment with spare capacity.

Median TTFT returned to 1.0 second.

> **Boundary check:** TTFT and TPOT describe streamed calls. Non-streamed calls (batch summaries, background agents) have only total delay. For an agent turn with many calls, users feel the time to the first visible word of the *turn*, not of any single call. Measure TTFT where the user sees it, and also for each model call.

**Edge cases and exceptions:**

- **Reasoning models that send nothing for a while.** Reasoning happens before the first visible token, so TTFT grows with more reasoning effort. Record the effort level. Think about showing a status message so the bubble is not empty.
- **Content filtering on the output.** Filters can delay or cut a stream. An answer stopped by a filter seems to have a very short total time. Tag it with its outcome and leave it out of TPOT.
- **Very short answers.** With one or two output tokens, TPOT divides by almost nothing and is meaningless. The code below sets a minimum token count. Dashboards should also leave answers under about 10 tokens out of TPOT percentiles.

> **Mini-challenge:** after adding a reranker, TTFT p50 (the middle value) rises from 1.0 s to 1.3 s. TPOT is the same. The search spans show the reranker takes 250 ms. Is anything else wrong?

<details><summary>Answer</summary>

Probably not. 1.0 + 0.25 is 1.25 s, so the reranker explains almost all of the rise. The other 50 ms is normal variation. It is a choice: slower start, better context. Check that online Relevance improves because of the reranker. If it does not, you paid 250 ms for nothing.

</details>

#### Token burn rate

**Token burn rate** is how many tokens are used in a set time, usually per minute. Split it by things you can act on: tenant, feature, prompt version and model. Multiply by price and you have **cost burn rate**, in dollars per minute.

Burn rate is often the *first* sign of a behaviour bug. Examples are a retry loop, an agent stuck on one tool, context that doubled, or a tenant copying data automatically.

The month-7 $120K weekend in [Chapter 9](#llmops-finops) happened because no burn-rate alert existed. This chapter builds the measurement. Chapter 9 builds the budgets and limits.

The best source is the **gateway**. APIM's `llm-emit-token-metric` policy sends token metrics for every call with up to **five custom dimensions** (labels you can group by). FinPulse uses tenant subscription, feature, prompt version, tenant tier and deployment. The data is complete even for code paths that nobody added tracing to.

> **Boundary check:** gateway token metrics see every call through the gateway, and nothing that goes around it. A team that calls the model endpoint directly with its own identity is invisible to burn-rate alerts. Block direct access to the model endpoint from your services (network rules plus role assignments). Then the gateway really is the only path.

### Online evaluation: grading a sample of live traffic

Offline evaluation (tests before release) answers "is this version good on the questions we know?". It cannot answer "is production good on what users ask this week?". The travel card proved this gap.

**In plain English:** **online evaluation** runs evaluators (scoring tools) on a **sample of real turns**, after the answer is delivered, so the user does not wait. Foundry calls this **continuous evaluation**. It also offers **scheduled evaluation**, **scheduled red teaming** ([Chapter 8](#llmops-guardrails)) and **Azure Monitor alerts** on the results.

**The everyday analogy:** a food inspector who eats a random set of meals each day. She does not slow the kitchen. But she will notice that the new fish dish is not cooked through, even though the chef's test menu (your golden set) never had it.
Where the analogy breaks: you trust the inspector's taste. Your inspector is a judge model (a model that scores answers). Listen to it only after you have checked it against people ([Chapter 4](#llmops-llm-judge)).

#### What to sample, and how

A simple random sample is fair but wasteful. Most turns are fine, and the turns you most want to score are rare. FinPulse uses **stratified sampling** (split turns into groups, called strata, and sample each at its own rate):

| Stratum | Sample rate | Why |
|---|---|---|
| All turns, baseline | About 400 turns a day (well under 1% of traffic), drawn uniformly | An unbiased estimate of overall quality |
| Turns with thumbs-down, regenerate or rephrase | 50% | These are the likely failures; grade them to learn why |
| Turns flagged by a guardrail | 100% | Every safety event gets a second look |
| Turns in a new or unassigned topic cluster | 20% | Drift: you have no golden data here yet |
| Turns from a new prompt or model version, first 7 days | 10% | Post-release verification of [Chapter 6](#llmops-cicd-gates)'s canary |

The groups are sampled at different rates. So to estimate overall quality, you **weight** each result by 1 divided by its sampling rate. If not, the many thumbs-down turns pull the average down and you chase a problem that does not exist.

#### Worked example: why the weights matter

One illustrative day with only two groups, to keep the maths easy to see:

| Stratum | Turns that day | Sample rate | Graded | Pass rate (score 4 or above) | Weight per graded turn |
|---|---|---|---|---|---|
| Baseline | 200,000 | 0.2% | 400 | 93% | 500 |
| Thumbs-down and regenerate | 2,000 | 50% | 1,000 | 60% | 2 |

- **Unweighted** pass rate over 1,400 scored turns: (372 + 600) / 1,400 = **69%**. That looks like a disaster.
- **Weighted** pass rate, step by step:
  - Passes: 372 × 500 + 600 × 2 = 187,200.
  - Turns: 400 × 500 + 1,000 × 2 = 202,000.
  - Result: 187,200 / 202,000 = **92.7%**.

The weighted number is the honest estimate for the whole day's traffic, and it is above the 90% gate (minimum level). The unweighted number mostly describes the turns you chose *because* they looked bad. Same data, opposite conclusions.

> **Boundary check:** weights correct for *how* you sampled. They cannot correct for what the judge cannot see. If a group's turns have no retrieved context, Groundedness cannot be scored for them at all. Then the weighted mean silently describes only the turns with context. Show coverage (scored turns that had all needed inputs) next to every online score.

**Edge cases and exceptions:**

- **Turns in more than one group.** A thumbs-down turn in a new cluster belongs to two groups. Put each turn in one group by priority, or its weight is counted twice.
- **Evaluation delay.** Scores arrive minutes to hours after the answer. Alerts must use complete time windows. If not, every morning's half-full window looks like a drop.
- **Consent and data handling.** Sending live turns to a judge means processing customer data. The judge deployment follows the same controls as the answering model, and the vault keeps only redacted context.

> **Mini-challenge:** someone suggests removing the random baseline group "because the targeted groups find more failures". What do you lose?

<details><summary>Answer</summary>

You lose the only fair estimate of overall quality. Targeted groups are chosen because they look bad. Their scores cannot tell you if production as a whole is above the gate, or if a release made normal answers worse.

Keep a random baseline, even a small one. Use the targeted groups to learn *why* things fail.

</details>

#### Which evaluators

FinPulse uses the same family of evaluators online as offline, so the numbers can be compared:

- **Groundedness** and **Relevance** for Pulse Assist (the RAG triad, three checks on search and answer, from [Chapter 3](#llmops-rag-eval)). **Retrieval** where the retrieved context is recorded as hashed IDs plus a scored, redacted short extract in the vault.
- **Intent Resolution** (preview) and **Task Adherence** (preview) for Pulse Agent, plus **Tool Call Accuracy**.
- Risk and safety evaluators such as **Indirect Attack (XPIA)**, **Sensitive Data Leakage** and **Prohibited Actions** on the group flagged by safety checks.

Judge evaluators use a **different model family** from the answering model. They use the calibrated (checked against people) rubrics from [Chapter 4](#llmops-llm-judge) (kappa, an agreement score, of 0.72 against compliance reviewers). An unchecked judge online is worse than none: it gives confident numbers that change for its own reasons.

```mermaid
flowchart LR
  P["Production turn<br/>answer already sent"] --> S{"Sampler<br/>which stratum?"}
  S -->|"not sampled"| Done["Trace only"]
  S -->|"sampled"| Q["Eval queue<br/>Service Bus"]
  Q --> Ctx["Fetch redacted context<br/>from content vault"]
  Ctx --> Ev["Evaluators<br/>Groundedness, Relevance,<br/>Intent Resolution"]
  Ev --> W["Weight by<br/>1 over sample rate"]
  W --> AI["Scores to appi-finpulse<br/>joined by trace ID"]
  AI --> Al{"Below gate for<br/>2 windows?"}
  Al -->|"yes"| Pg["Alert eval owner,<br/>add cases to golden set"]
  Al -->|"no"| Dash["Quality workbook"]
```

*The evaluator never runs while the user waits. It outputs a metric with a trace ID, and its failures are added to the golden set.*

The last arrow matters most. Every low-scoring turn is a **possible new golden case**. **Swati**, the evaluation lead, reviews a weekly list of them, has annotators (people who label data) label the best, and adds them to `pulse-golden-v4`. That is the feedback loop from the [FinPulse story](#llmops-story).

### Implicit feedback: what users do, not what they click

**In plain English:** few people click thumbs up or down. But almost everyone *does* something after an answer: copies it, asks again, gives up or asks for a person. Those actions are also feedback, and they exist for nearly every turn.

**The everyday analogy:** a shop that never asks for surveys but watches the till. It sees returned items, customers who leave the queue, and people who ask staff the same question twice. Where the analogy breaks: a returned item has one clear meaning. A copy could mean "useful" or "I am pasting this into a complaint". So each signal only means something in large numbers and in context.

Explicit feedback (a click) is honest but rare: about 3% of FinPulse turns get a thumb. It is also biased. Angry users click more, and some click thumbs-down on a correct answer they do not like. **Implicit feedback** is what users *do* next, and it exists for nearly every turn:

| Signal | How to detect it | What it usually means | Strength |
|---|---|---|---|
| **Thumbs down** | Button click | Dissatisfied, for any reason | Strong but sparse and biased |
| **Thumbs up** | Button click | Satisfied | Weak (people rarely bother) |
| **Copy** | Copy button or clipboard event on the answer | The answer was useful enough to keep | Moderate positive |
| **Regenerate** | Regenerate button | The answer was wrong or unhelpful | Strong negative |
| **Rephrase** | A new question within 60 seconds with high embedding similarity to the previous one | The answer missed the intent | Strong negative |
| **Abandonment** | Client disconnects mid-stream, or the session ends within 10 seconds of the answer with no follow-up | Too slow, or obviously wrong | Moderate negative, noisy |
| **Escalation** | "Talk to a person" or a support ticket within 24 hours on the same topic | The assistant couldn't resolve it | Strong negative, and expensive |
| **Follow-up correction** | The next message contains "that's wrong", "no," or similar, classified cheaply | Explicit disagreement in words | Strong negative |

None of these is proof alone. So FinPulse combines them into a **frustration rate** (defined in the next section). It uses the rate to *start* online evaluation, not as a quality score.

Every signal must carry the **conversation ID** and the **response ID** (or the turn's trace ID), so it joins to the span tree. Without that join, you know users are unhappy but not with what.

> **Boundary check:** implicit signals measure *reaction*, not *correctness*. A customer is told, correctly, that a fee cannot be removed. They may rephrase, regenerate and ask for a person. That is label P1 in the triage rubric below: real frustration, no model fault. Use the signals to choose what to score, never as the score.

**Edge cases and exceptions:**

- **Screen changes move the baseline.** Moving or redesigning the regenerate button changes its click rate overnight. Mark screen releases on feedback charts.
- **Bots and integrations.** A business tenant's integration never clicks anything, so its frustration rate is always zero. Leave channels without real users out of frustration rates.
- **False rephrases.** "And for the Gold card?" is a follow-up, not a rephrase, but it is very similar. Count a rephrase only if similarity is above a limit *and* there is no new subject.

```mermaid
journey
  title A travel card customer in month 5
  section Asks
    Opens Pulse Assist: 4: Customer
    Asks about euro fees on the travel card: 4: Customer
  section Waits
    Blank bubble for 4 seconds: 2: Customer
    Answer quotes the standard card fee: 1: Customer
  section Reacts
    Rephrases the same question: 2: Customer
    Clicks regenerate: 1: Customer
    Clicks thumbs down: 1: Customer
    Asks for a human agent: 1: Customer
```

*Five signals were recorded in one minute. All of them were in the database. None was on a dashboard.*

> **Mini-challenge:** a new prompt version raises the copy rate from 9% to 14%. It also raises the rephrase rate from 5% to 8%. Is it better or worse?
>
> <details><summary>Answer</summary>
>
> You cannot tell from the rates alone, and that is the point. One possible story: the new prompt gives account steps that are easy to copy (more copies) but misunderstands some questions (more rephrases). Split both rates by topic cluster. If the rephrases are mostly in one cluster, the problem is in one area. You can fix it and keep the gain. Then check with online evaluation on the rephrased turns. Implicit signals tell you *where* to look. Evaluators tell you *what* is wrong.
>
> </details>

### Drift: when the world moves under the model

**In plain English:** drift means the world your system sees has changed. There are new kinds of questions, or questions the knowledge base no longer matches. You cannot see it in any single conversation. You see it only when you compare this week's traffic with a stable baseline.

**The everyday analogy:** a small shop after many new homes are built nearby. Nobody announces it. Slowly, people ask for baby food and nappies that the shop hardly sells. A shopkeeper who compares this month's sales with last quarter's sees it before empty shelves cause complaints. Where the analogy breaks: the shopkeeper can see the new customers. FinPulse sees only vectors (number lists) and scores, so it needs statistics to notice.

**Drift** is a change in the spread of values of something your system depends on. LLM applications have several kinds:

- **Query drift.** Users ask about new things, in new ways or with new lengths.
- **Retrieval drift.** Questions stop matching the knowledge base.
- **Output drift.** Answers change length, refuse more, cite (point to sources) less or get cut off more.
- **Concept drift.** The right answer changes but the question does not. An example is month 1's old fee policy from [Chapter 3](#llmops-rag-eval).
- **Model drift.** The model behind a deployment changes. It is fixed and checked in [Chapter 6](#llmops-cicd-gates) and detected by `gen_ai.response.model`.

The first three are found with statistics, using two measures that support each other.

#### Embedding centroid distance: has the average question moved?

Every question is already turned into an embedding for search.

1. Take a **baseline window** (for example, four weeks). Average its question embeddings, position by position. The result is its **centroid**, the "typical question".
2. Do the same for the **current window** (for example, seven days).
3. Measure the **cosine distance** (how different the directions are) between the two:

- cosine similarity = (c_baseline · c_current) ÷ (‖c_baseline‖ × ‖c_current‖)
- cosine distance = 1 − cosine similarity

If the mix of questions is stable, the two centroids are almost the same. If a new topic takes a large share, it pulls the current centroid towards itself. Think of the centre of a city's population.

It moves when a new area fills up, even if most people stay where they are. And like that centre, **a centroid can hide change**. If equal groups move east and west, the centre does not move.

So centroid distance is a *first alarm*, never the only one.

#### PSI: has the shape of a distribution changed?

The **population stability index** comes from credit-risk scoring. Split a value into bins (ranges). Compare each bin's share in the baseline (expected, e) and in the current window (actual, a). Then add up:

PSI = Σ over bins of (a_i − e_i) × ln(a_i ÷ e_i)

Each term is positive whenever the shares differ, in either direction, so changes cannot cancel each other. Common industry rules are:

- **PSI under 0.1:** no meaningful change.
- **PSI from 0.1 to 0.25:** moderate change, investigate.
- **PSI over 0.25:** significant change, act.

These limits are common habits, not fixed laws. Start with them, then set your own from your data (the next section shows how).

For LLM telemetry, FinPulse calculates PSI on two values:

- **Top-1 retrieval similarity score.** It is one number per question and cheap to record (`pulse.retrieval.top1_score`). It tells you directly whether the knowledge base still matches the questions.
- **Topic-cluster share.** Group the baseline's question embeddings into k topics (FinPulse uses 5), plus an "unassigned" group for questions far from all of them. Put each current question in the nearest group. Calculate PSI over the shares. It catches opposite changes that the centroid misses. The unassigned share is the best alarm for new topics.

```mermaid
flowchart TB
  Q["Query embeddings<br/>already computed for retrieval"] --> Win["Baseline window 4 weeks<br/>current window 7 days"]
  S["top1 retrieval score<br/>span attribute"] --> Win
  Win --> Cen["Centroid cosine distance"]
  Win --> Clu["Assign to baseline<br/>topic clusters"]
  Win --> Bin["Bin top1 scores<br/>5 buckets"]
  Clu --> PSI1["Topic-mix PSI<br/>plus unassigned share"]
  Bin --> PSI2["Retrieval-score PSI"]
  Cen --> Dec{"Any signal past<br/>its threshold?"}
  PSI1 --> Dec
  PSI2 --> Dec
  Dec -->|"yes"| Act["Raise sampling on the cluster,<br/>alert owner, check index coverage"]
  Dec -->|"no"| Log["Daily drift metrics<br/>to appi-finpulse"]
```

*There are three numbers a day, calculated from data the system already makes. None of them needs to store the text of any question.*

> **Watch out!** Do not calculate drift on embeddings from a model you have just upgraded. A new embedding model puts every question in a different space. So the centroid "moves" even if users did not change. Make a new baseline whenever the embedding model or its version changes. Record the embedding model on every drift metric.

> **Boundary check:** drift detection tells you the inputs changed, not that quality fell. More travel questions in summer is drift. If the travel documents are in the index, it does no harm. Treat a drift alarm as "score more samples from this cluster", and let the evaluators decide if anything is wrong.

**Edge cases and exceptions:**

- **Slow drift.** A topic that grows by half a point a week never sets off a weekly alarm if the baseline moves with it. Keep one fixed baseline (reset on purpose, every quarter) next to the moving one.
- **Concept drift is invisible here.** When a fee changes but the questions do not, the spread of questions stays the same. That was month 1's failure. Document versions and qrels (lists of the correct documents per question) catch it ([Chapter 3](#llmops-rag-eval)), not PSI.
- **Language mix.** Growth in the EU will add questions in new languages. They move both the centroid and the clusters. Track language as its own share, so a planned launch does not wake anyone up.

> **Mini-challenge:** the topic-mix PSI is 0.04 and centroid distance is below its limit, but retrieval-score PSI is 0.31. What changed?

<details><summary>Answer</summary>

The questions did not change. The way the knowledge base fits them did. Likely causes: documents removed or not loaded, an index rebuilt with a different embedding model or chunking, or a change in search settings. Check the index document counts and recent loading jobs first.

</details>

```mermaid
quadrantChart
  title Drift and quality signals, lead time vs actionability
  x-axis Late warning --> Early warning
  y-axis Hard to act on --> Easy to act on
  quadrant-1 Watch closely
  quadrant-2 Fix-it signals
  quadrant-3 Lagging summaries
  quadrant-4 Early but vague
  Topic-mix PSI: [0.82, 0.72]
  Unassigned cluster share: [0.88, 0.8]
  Retrieval-score PSI: [0.7, 0.66]
  Centroid distance: [0.78, 0.3]
  Frustration rate: [0.55, 0.45]
  Online groundedness: [0.42, 0.85]
  Thumbs-down rate: [0.35, 0.4]
  Support tickets: [0.1, 0.25]
```

*The earliest signals come from statistics and are unclear. The easiest to act on are evaluator scores. You want at least one from the right half and one from the top half.*

## Boundaries, trade-offs and anti-patterns

Each signal is good at one thing and blind to another. If you know the blind side first, you'll trust it for the right things.

### When to use it

"I can't build seven things this month," says Suresh. "Which one is first?"

"The tree of steps, then the time to the first word," you say. "Without the tree, the others have nothing to hang on."

- **GenAI span trees on every turn**, for every LLM feature, from day one. Without content they are cheap, and they are the only record of an agent's path.
- **TTFT and TPOT as main SLIs** (measures of service quality) for streamed screens that users see. Use total time for batch and background calls.
- **Gateway token metrics** wherever apps or teams share model capacity. They are complete by design.
- **Online evaluation on a stratified sample** once your evaluators are calibrated. Start with a 1–2% baseline and grow the targeted groups.
- **Implicit feedback** for every chat screen, joined by conversation and response ID, used to *guide* online evaluation.
- **Drift detection** wherever traffic can change without a release: new products, seasons, campaigns, new laws, languages. In a fintech, that means everywhere.
- **The content vault** only when an investigation really needs the words.

### When NOT to use it

"Can we record the full questions, just for one day?" asks Suresh.

"Who turns it off tomorrow?" asks Shweta. Nobody answers. That short silence is the reason for the second point below.

- **Don't run an expensive judge on every live request while the user waits.** It adds delay and about doubles the turn's token cost. Online evaluation is done later and on samples. A check that blocks every response is a guardrail (safety barrier), and belongs in [Chapter 8](#llmops-guardrails).
- **Don't log prompts and answers by default.** Not even "for a short time", and not "only in staging if staging has production data". A debug switch with no end date is a policy decision made by accident.
- **Don't create a span for every token.** Some tracing libraries can record each streamed piece as a span event. At 300 tokens per answer and thousands of turns a minute, this is an expensive way to get a number (TPOT) that three times can give you.
- **Don't alert on PSI from very small windows.** On a Sunday night with 200 questions, PSI over 5 bins can pass 0.1 from random noise. Set a minimum sample size per window, and compare like with like (weekday with weekday).
- **Don't treat the thumbs-down rate as a quality score.** It is biased, rare and partly about policy, not answer quality. Use it to choose what to evaluate.
- **Don't build your own tracing screen.** Foundry's trace view and Application Insights' transaction search already show span trees. Spend the time on attributes and queries.
- **Don't run drift detection on a brand-new product with no stable baseline.** In the first weeks, everything is drift. Use online evaluation and human review until traffic settles, then set the baseline.

> **Mini-challenge:** to debug a difficult agent loop, Nikhil asks to turn on content recording in production "for one hour". What is the safer way to get what he needs?

<details><summary>Answer</summary>

Do not turn on the global switch. Use the content vault path. Record only the specific conversations or the one tenant, with consent.

Keep it 14 days, give access only when needed through PIM, and set an end date when the request is approved. Most loops can also be found from the span tree alone: tool names, argument sizes, schema results and call counts.

</details>

### Hard boundaries and limitations

- **The GenAI conventions are in Development.** Fix your tracing library versions, handle old and new names in queries, and check the `semantic-conventions-genai` repository again at every upgrade.
- **Metric names are not confirmed in the new repository.** Your library may send `gen_ai.client.token.usage` and `gen_ai.client.operation.duration` today. Do not make them the only source for an alert that wakes someone.
- **Sampling hides rare failures.** Trace sampling and evaluation sampling multiply, so a 0.1% failure may never be scored. For example, 0.1% of 200,000 turns is 200 bad answers a day, and a 0.2% sample finds none of them on most days. Keep 100% of traces with errors, safety flags and bad ratings (tail-based sampling), and evaluate those groups at high rates.
- **Redaction is never perfect.** Patterns miss names in free text, numbers split over messages and numbers written in words. Several layers, short storage and strict access make the remaining risk acceptable, not the patterns alone.
- **Online evaluation needs context.** Groundedness needs the retrieved chunks. Without them you can only use evaluators that need no reference. FinPulse keeps redacted chunks in the vault for sampled turns only.
- **Evaluator scores change over time too.** Fix the judge's model version, calibrate again after any change, and add notes to dashboards.
- **Centroid distance cannot see balanced changes** and depends a lot on the embedding model version. Use it with topic-mix PSI, and make a new baseline after any embedding change.
- **PSI depends on the bins.** Fix the bin edges from the baseline (quantiles, equal-sized groups, work well). Never calculate them again from the current window. Give empty bins a small minimum value (for example 0.0001) so the logarithm does not become infinite.
- **Implicit signals depend on culture and screen design.** Moving the regenerate button changes the regenerate rate. Mark screen releases on feedback dashboards.
- **Telemetry has its own rules for location and storage time.** Region, table plans, exports and readers are all part of data protection. Prakash's "who can read this?" is the right first question.

> **Interview tip:** interviewers want to hear that you separate two things. **The request path** has guardrails: they are fast and can block. **Everything else** is evaluation, drift and feedback analysis: slow, sampled and done later. If you mix them, the system is either too expensive or unsafe.

## Metrics, datasets and thresholds

Six small calculations follow. A pencil is enough for most of them, and each one ends in a number that can ring a phone.

### TTFT and TPOT, worked through

A streamed Pulse Assist call:

- Request sent at t = 0.00 s.
- First token arrives at t = 1.20 s.
- Last token arrives at t = 6.00 s.
- Output tokens: 241.

Then:

- **TTFT** = 1.20 − 0.00 = **1.20 s**.
- **TPOT** = (6.00 − 1.20) ÷ (241 − 1) = 4.80 ÷ 240 = **0.020 s = 20 ms per token**.
- **Throughput** = 1 ÷ 0.020 = **50 tokens per second**.
- **End-to-end** check: 1.20 + 0.020 × 240 = 1.20 + 4.80 = **6.00 s**. It matches.

Now the month-5 trap, with the median values from the crisis:

| | TTFT | TPOT | Output tokens | End-to-end = TTFT + TPOT × (N − 1) |
|---|---|---|---|---|
| Month 3 | 0.9 s | 22 ms | 380 | 0.9 + 0.022 × 379 = **9.24 s** |
| Month 5 | 3.4 s | 22 ms | 260 | 3.4 + 0.022 × 259 = **9.10 s** |

Total time became slightly *better*. TTFT became 3.8 times worse. A dashboard that showed only total time could never see this. "My chart even looked a little better," says Suresh.

> **Boundary check:** the formula assumes one model call streamed directly to the user. It does not hold for agent turns with several model calls, or for a safety check that holds back the output before releasing it. Measure the TTFT users see at the edge of the API, and also per call.

**Use percentiles for each group.** Report TTFT and TPOT at p50 and p95 by deployment, prompt version and feature. Queues and retries give TTFT a few very long values that averages hide.

**Separate thinking time from waiting time.** For reasoning models, TTFT includes reasoning time. So record the effort level as an attribute. A rise after you raise `reasoning_effort` is a product decision, not an incident.

### Token burn rate, worked through

Pulse Assist at a weekday peak:

- 600 requests per minute.
- Mean input tokens per request: 2,900. Mean output tokens: 310.

Token burn rate:

- Input: 600 × 2,900 = 1,740,000 tokens per minute.
- Output: 600 × 310 = 186,000 tokens per minute.
- Total: **1,926,000 tokens per minute**.

"Is that a lot?" asks Seema. So you turn them into money per hour.

The cost burn rate here uses **illustrative** prices. These are $2.00 per million input tokens and $8.00 per million output tokens. They are not real list prices; check current pricing. To learn how to read the price list, see [Tokens and cost engineering](#azure-tokens-cost).

- Input: 1.74 × $2.00 = $3.48 per minute.
- Output: 0.186 × $8.00 = $1.49 per minute.
- Total: about **$4.97 per minute**, or about **$298 per hour** at peak.

FinPulse's alert compares with past values, not a fixed number, because fixed numbers become out of date as traffic grows:

- **Page** when a tenant's or feature's burn rate is more than **3 times its same-hour baseline** for 15 minutes. The baseline is the median of the same hour on the previous four same weekdays. For example, a feature normally uses 100,000 tokens a minute on Saturdays at ten. If it uses more than 300,000 for 15 minutes, a phone rings.
- **Ticket** when the daily total is more than 1.5 times the trailing seven-day median.

These two rules would have turned the month-7 $120K weekend into an alert on Saturday morning. Budgets and hard limits are Chapter 9's job.

> **Boundary check:** an alert that compares needs a baseline. A new tenant or feature has no history, so it has no baseline, and `max_of(baselinePerMin, 1.0)` makes any traffic look like a huge ratio. Give new tenants a fixed limit for their first four weeks.

### How big must an online evaluation sample be?

Online evaluation reports a **pass rate**: the share of sampled turns that score 4 or above on Groundedness (the gate from [Chapter 6](#llmops-cicd-gates) is at least 90%). How much can you trust a daily number?

"400 answers out of 200,000?" says Pankaj. "That's nothing!"

"You taste a big pot of soup with one spoon too," says Swati. "You only have to stir it first." Stirring means: take the answers at random.

The standard error (the usual size of random error) of a proportion p from n separate samples is √(p × (1 − p) ÷ n). The 95% margin is about 1.96 times that.

| Samples per day (n) | Pass rate (p) | Standard error | 95% margin |
|---|---|---|---|
| 100 | 0.90 | 0.030 | ± 5.9 points |
| 400 | 0.90 | 0.015 | ± 2.9 points |
| 1,600 | 0.90 | 0.0075 | ± 1.5 points |

FinPulse scores 400 baseline turns a day. With that number, a drop from 92% to 88% is only just visible in one day. (The other groups add about 1,000 targeted turns, which are weighted separately.) FinPulse alerts when the pass rate is below the gate for **two daily windows in a row**, each with at least 400 samples. It also alerts on a seven-day average.

This is about 0.2% of normal traffic, so judge costs stay low. Four times more samples halve the margin.

> **Mini-challenge:** Seema asks if FinPulse could score 100 baseline turns a day instead of 400 to save money on the judge. What happens to the alert?

<details><summary>Answer</summary>

The 95% margin on a 90% pass rate about doubles, from about ±3 to about ±6 points. For several days you could not tell a real drop from 92% to 88% from random noise. You could keep 100 a day only if you alert on a seven-day average and accept slower detection.

In the table above, each step down lets you see a problem earlier. The price is a bigger judge bill.

</details>

### Frustration rate

FinPulse combines the implicit signals into one, for each group and day:

**Frustration rate** = bad conversations ÷ all conversations in the segment.
A conversation is bad if it has at least one of: thumbs-down, regenerate, rephrase within 60 seconds, abandonment after the answer, or escalation within 24 hours.

It counts conversations, not events. So one angry user who clicks regenerate five times does not look like five failures. For example, a customer asks "Do I pay a fee in euros?", and 30 seconds later "Travel card fee in Paris?". Nobody clicked on anything, and it still counts as one bad conversation.

Worked example for the travel segment in month 5, week 3:

- Conversations: 8,400.
- Conversations with any frustration signal: 2,184.
- Frustration rate: 2,184 ÷ 8,400 = **26%**.
- Baseline across all segments over the previous month: **11%**.

A group may be more than **twice the baseline** and have at least 1,000 conversations. Then FinPulse raises its online evaluation sample rate to 20%. It also opens a ticket for the group's owner. It is a signal to check, not a verdict.

> **Boundary check:** the travel group's 26% includes customers who did not like correct answers, and customers who were only slow to type the next question. The rate rises with real problems, but its exact value means little. Compare each group with its own history.

### Centroid distance, worked through

Real embeddings have 1,536 or 3,072 numbers, but the maths is the same with three. Imagine a toy embedding where the three numbers roughly mean "cards and disputes", "account access" and "travel".

The baseline window has four normalised (same length) question embeddings, all about cards and accounts. Their average, position by position, is the baseline centroid:

c_baseline ≈ (0.856, 0.475, 0.145)

In the current window, two of the four questions are now about travel and point mostly along the third number. The current centroid is:

c_current ≈ (0.572, 0.337, 0.518)

Cosine similarity:

- Dot product: 0.856 × 0.572 + 0.475 × 0.337 + 0.145 × 0.518 ≈ 0.490 + 0.160 + 0.075 = 0.725.
- ‖c_baseline‖ ≈ √(0.733 + 0.226 + 0.021) ≈ √0.980 ≈ 0.990.
- ‖c_current‖ ≈ √(0.327 + 0.114 + 0.268) ≈ √0.709 ≈ 0.842.
- Similarity ≈ 0.725 ÷ (0.990 × 0.842) ≈ 0.725 ÷ 0.834 ≈ **0.870**.
- Cosine distance ≈ 1 − 0.870 = **0.130**.

In real embeddings with many numbers, the values are much smaller. Everything a bank's customers ask is similar in meaning, and averaging thousands of questions removes noise. So FinPulse **calibrates** (sets from its own data) the limit instead of guessing one:

1. Calculate the centroid distance between *stable* weeks in the past (for example, each week of months 2 to 4 against the four weeks before it). This is the normal noise. At FinPulse it was from 0.002 to 0.006.
2. Set the alert at **three times the largest stable-week value**: 0.018.
3. In month 5, week 3, the measured distance was **0.041**. That is more than six times the worst stable week.

> **Boundary check:** you cannot compare the toy example's 0.130 with the real 0.041. Centroid distances depend on the embedding model, its number of dimensions and how closely your topics sit together. Compare only with your own stable-week noise, measured on the same embedding model.

### PSI, worked through

**Retrieval-score PSI.** The bin edges come from the baseline's top-1 similarity scores:

| Top-1 score bin | Baseline share e | Current share a | a − e | ln(a ÷ e) | Term |
|---|---|---|---|---|---|
| below 0.70 | 0.05 | 0.12 | 0.07 | 0.876 | 0.061 |
| 0.70 to 0.75 | 0.10 | 0.18 | 0.08 | 0.588 | 0.047 |
| 0.75 to 0.80 | 0.20 | 0.24 | 0.04 | 0.182 | 0.007 |
| 0.80 to 0.85 | 0.35 | 0.26 | −0.09 | −0.297 | 0.027 |
| 0.85 and above | 0.30 | 0.20 | −0.10 | −0.405 | 0.041 |
| **Total** | 1.00 | 1.00 | | | **0.183** |

The last two terms are positive even though the shares *fell*, because a negative difference times a negative logarithm is positive. That is why PSI cannot cancel out. A PSI of **0.18** is in the "moderate, investigate" range. Weak matches more than doubled, which is exactly how a missing set of documents looks.

**Topic-mix PSI.** Five baseline topic clusters plus "unassigned":

| Cluster | Baseline share | Current share | Term |
|---|---|---|---|
| Card disputes and charges | 0.34 | 0.27 | 0.016 |
| Fees and statements | 0.28 | 0.22 | 0.015 |
| Account access and security | 0.18 | 0.14 | 0.010 |
| Limits and credit | 0.12 | 0.10 | 0.004 |
| Payments and transfers | 0.06 | 0.05 | 0.002 |
| Unassigned | 0.02 | 0.22 | 0.480 |
| **Total** | 1.00 | 1.00 | **0.526** |

PSI is **0.53**, almost all because the unassigned group grew eleven times. This is the sign of a new topic. Clustering the current window again turns the unassigned questions into a new, close group, "Travel card". It gives the team its first number for how much travel traffic there is.

> **Try this yourself:** take a week of your own top-1 retrieval scores and a week from a month ago. Calculate PSI with five quantile bins from the older week. Then do it again with two random halves of the *same* week. The second number is your noise level. If it is above 0.05, your windows are too small.

**Edge cases and exceptions:**

- **Empty bins.** A bin with a current share of zero makes ln(a ÷ e) infinite. The drift job sets a minimum share of 0.0001. Without it, one empty bin gives a huge, meaningless PSI.
- **Bins with equal values.** If many baseline scores are the same, the quantile edges collapse and one bin takes most of the data. Check that the baseline's bin shares are about equal. If not, choose the edges by hand.
- **New clusters after clustering again.** Once "Travel card" is a named cluster, the baseline has no share for it. Make a new baseline on purpose and add a note to the chart. Do not let PSI jump because of a label change.

### Thresholds and gates

"If everything can wake me, I'll sleep through all of it," says Suresh. So read the fourth column first. It says which numbers may ring at night. The third column can wait for the morning coffee.

| Signal | Green | Investigate | Act or page | Source |
|---|---|---|---|---|
| TTFT p95, Pulse Assist | ≤ 1.5 s | 1.5–2.5 s for 30 min | > 2.5 s for 15 min | App spans, `pulse.ttft_ms` |
| TPOT p95 | ≤ 40 ms | 40–60 ms | > 60 ms for 30 min | App spans |
| Finish reason `length` rate | < 0.5% | 0.5–2% | > 2% | `gen_ai.response.finish_reasons` |
| Unexpected `gen_ai.response.model` | none | — | any, page immediately | Spans |
| Online Groundedness, mean | ≥ 4.0 | 3.8–4.0 | < 3.8, or below 4.0 for 2 daily windows | Continuous evaluation |
| Online Groundedness pass rate (score 4 or above) | ≥ 90% | 85–90% | < 85%, or below 90% for 2 daily windows | Continuous evaluation |
| Online Relevance, mean | ≥ 4.0 | 3.8–4.0 | < 3.8 | Continuous evaluation |
| Safety defect rate on sampled turns | 0% | — | any confirmed defect | Risk and safety evaluators plus human review |
| Frustration rate per segment | ≤ 1.5 × baseline | 1.5–2 × | > 2 × with 1,000 or more conversations | Feedback events |
| Retrieval-score PSI | < 0.10 | 0.10–0.25 | > 0.25 | Drift job |
| Topic-mix PSI | < 0.10 | 0.10–0.25 | > 0.25, or unassigned share > 10% | Drift job |
| Centroid distance | < 3 × noise floor | — | ≥ 3 × noise floor | Drift job |
| Token burn rate per tenant | < 2 × same-hour baseline | 2–3 × | > 3 × for 15 min | APIM token metrics |
| Card numbers found in telemetry | 0 | — | any, security incident | PII canary query |
| Content capture flag in production | off | — | on, deployment blocked | Policy check in CI |

These are the same limits as [Chapter 6](#llmops-cicd-gates)'s CI gate, on purpose. If production falls below the level that releases had to pass, the release level no longer describes reality.

> **Mini-challenge:** on Tuesday morning, retrieval-score PSI is 0.27, online Groundedness is 4.2, and frustration is 1.2 times the baseline. Which row acts, and what is the action?

<details><summary>Answer</summary>

Retrieval-score PSI is above 0.25, so it acts. Score more samples from the affected clusters, alert the knowledge team, and check what the index covers and whether loading worked. Quality and frustration are still green, so nobody wakes the AI engineers.

Drift warns first. If documents really are missing, Relevance and frustration will get worse within days unless it is fixed.

</details>

### The triage rubric for low-scoring production turns

Swati's annotators give each low-scoring sampled turn one main cause. Then the weekly review becomes engineering work, not just talk:

| Label | Definition | Typical fix | Owner |
|---|---|---|---|
| R1 Missing knowledge | The right document isn't in the index | Ingestion source list, index refresh | Knowledge team |
| R2 Retrieval miss | The document exists but wasn't retrieved | Chunking, hybrid weights, reranker | RAG engineers |
| G1 Unfaithful | The context was right, the answer ignored or contradicted it | Prompt, model choice, citation enforcement | AI engineers |
| G2 Unhelpful but faithful | Grounded but didn't resolve the intent | Prompt, answer structure | AI engineers |
| A1 Wrong tool or argument | Agent trajectory error | Tool descriptions, schemas, agent eval cases | Agent team |
| P1 Policy disagreement | Correct per policy, user dislikes the policy | None in the model; product feedback | Pankaj's team |
| J1 Judge error | The evaluator scored a good answer badly | Judge rubric, calibration set | Swati |

In month 5, week 3, 61% of low-scoring travel turns were R1. The fix was a one-line change to the source list of the loading job. Without the label, it would have looked like a model problem.

> **Mini-challenge:** find the label for this low-scoring turn. The customer asked if travel insurance covers a cancelled flight. The travel card's insurance document is in the index but ranked 14th. The answer, based on a general FAQ, says "check your policy documents".

<details><summary>Answer</summary>

R2, retrieval miss: the document exists but did not reach the prompt. (If it was not in the index at all, it would be R1.) The RAG engineers own it. The case should become a golden case with qrels, so the fix can be measured.

</details>

## Azure and code implementation

Now you build redaction, GenAI spans, feedback capture, KQL queries and a nightly drift job.

Everything below uses **managed identity** (an Azure identity for a service, with no password). `appi-finpulse` has local login turned off. So it accepts telemetry only from identities with the **Monitoring Metrics Publisher** role. Where a name is marked "shape only", check the current docs before you copy it.

### 1. Python: a tracer whose exporter redacts first

Pulse Assist's Python API was built in month 1 on the Azure Monitor tools, which need no action. New Python services start on the Microsoft OpenTelemetry Distro (`microsoft-opentelemetry`). Its setup call is similar (check its docs).

With either one, FinPulse wants one promise that does not depend on default settings: **no span leaves the process without passing the redactor**. Wrapping the exporter (putting your own code around it) does this with public APIs.

```python
# telemetry.py
# pip install azure-monitor-opentelemetry-exporter opentelemetry-sdk azure-identity
import os
import re
from typing import Sequence

from azure.identity import ManagedIdentityCredential
from azure.monitor.opentelemetry.exporter import AzureMonitorTraceExporter
from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import Event, ReadableSpan, TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor, SpanExporter, SpanExportResult

PAN = re.compile(r"(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)")
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
CONTENT_KEYS = ("gen_ai.prompt", "gen_ai.completion", "gen_ai.input.messages",
                "gen_ai.output.messages", "gen_ai.system_instructions",
                "gen_ai.tool.call.arguments", "gen_ai.tool.call.result")  # shape only: check current names

def luhn_ok(digits: str) -> bool:
    total, parity = 0, len(digits) % 2
    for i, ch in enumerate(digits):
        d = int(ch)
        if i % 2 == parity:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0

def redact_text(value: str) -> str:
    def mask(m: re.Match) -> str:
        digits = re.sub(r"\D", "", m.group(0))
        return f"[PAN ****{digits[-4:]}]" if luhn_ok(digits) else m.group(0)
    return EMAIL.sub("[EMAIL]", PAN.sub(mask, value))

def redact_attrs(attrs) -> dict:
    clean = {}
    for key, value in (attrs or {}).items():
        if any(key.startswith(k) for k in CONTENT_KEYS):
            clean[key] = "[REMOVED: content capture is off]"
        elif isinstance(value, str):
            clean[key] = redact_text(value)
        else:
            clean[key] = value
    return clean

class RedactingExporter(SpanExporter):
    """Wraps the real exporter so redaction happens in process, before any network hop."""

    def __init__(self, inner: SpanExporter):
        self._inner = inner

    def export(self, spans: Sequence[ReadableSpan]) -> SpanExportResult:
        cleaned = []
        for s in spans:
            events = [Event(e.name, redact_attrs(e.attributes), e.timestamp) for e in s.events]
            # ReadableSpan constructor arguments: shape only, check your opentelemetry-sdk version.
            cleaned.append(ReadableSpan(
                name=s.name, context=s.context, parent=s.parent, resource=s.resource,
                attributes=redact_attrs(s.attributes), events=events, links=s.links,
                kind=s.kind, status=s.status, start_time=s.start_time, end_time=s.end_time,
                instrumentation_scope=s.instrumentation_scope))
        return self._inner.export(cleaned)

    def shutdown(self) -> None:
        self._inner.shutdown()

def configure_tracing(service_name: str) -> trace.Tracer:
    if os.getenv("FINPULSE_CAPTURE_CONTENT", "false").lower() != "false":
        raise RuntimeError("Content capture must be off in this process. Use the content vault path.")
    credential = ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
    inner = AzureMonitorTraceExporter(
        connection_string=os.environ["APPLICATIONINSIGHTS_CONNECTION_STRING"],
        credential=credential,  # Entra auth; local auth is disabled on appi-finpulse
    )
    provider = TracerProvider(resource=Resource.create({"service.name": service_name}))
    provider.add_span_processor(BatchSpanProcessor(RedactingExporter(inner)))
    trace.set_tracer_provider(provider)
    return trace.get_tracer("pulse.genai")
```

Three details are on purpose:

- The process **refuses to start** if the content setting is on.
- Content keys are **removed by name**, even when no pattern matches.
- The Luhn check keeps reference numbers readable for support.

> **Boundary check:** this wrapper protects the **trace** path only. Log records (the `traces` table, where custom log lines go) and error telemetry go through the logging path, which needs its own redacting processor or filter. Wrap every exporter the process uses, not only the span exporter. Keep the Collector and workspace layers as a final safety net.

### 2. Python: a streamed model call with TTFT, TPOT and GenAI attributes

The model is called through the v1 API and the Responses API, through `apim-finpulse`, with an Entra token (a sign-in token) from the managed identity.

```python
# assist_call.py
import time
from azure.identity import ManagedIdentityCredential, get_bearer_token_provider
from openai import OpenAI
from opentelemetry import metrics, trace
from opentelemetry.trace import SpanKind, Status, StatusCode

tracer = trace.get_tracer("pulse.genai")
meter = metrics.get_meter("pulse.genai")
ttft_hist = meter.create_histogram("pulse.llm.ttft", unit="ms")
tpot_hist = meter.create_histogram("pulse.llm.tpot", unit="ms")

credential = ManagedIdentityCredential(client_id="<pulse-assist-identity-client-id>")
token_provider = get_bearer_token_provider(credential, "https://cognitiveservices.azure.com/.default")
client = OpenAI(
    base_url="https://apim-finpulse.azure-api.net/openai/v1/",  # APIM fronts the v1 endpoint
    api_key=token_provider,  # callable token provider; shape only, check your openai SDK version
)

MODEL = "gpt-5.6-terra"

def answer(conversation_id: str, prompt_version: str, instructions: str, user_input: str):
    with tracer.start_as_current_span(f"chat {MODEL}", kind=SpanKind.CLIENT) as span:
        span.set_attribute("gen_ai.operation.name", "chat")
        span.set_attribute("gen_ai.provider.name", "azure.ai.openai")  # check the current value list
        span.set_attribute("gen_ai.request.model", MODEL)
        span.set_attribute("gen_ai.conversation.id", conversation_id)
        span.set_attribute("pulse.config.version", prompt_version)
        span.set_attribute("pulse.content.captured", False)

        sent = time.perf_counter()
        first = None
        outcome = "completed"
        try:
            stream = client.responses.create(
                model=MODEL, instructions=instructions, input=user_input,
                stream=True, max_output_tokens=600)
            for event in stream:
                if event.type == "response.output_text.delta":
                    if first is None:
                        first = time.perf_counter()
                    yield event.delta
                elif event.type == "response.completed":
                    r = event.response
                    span.set_attribute("gen_ai.response.model", r.model)
                    span.set_attribute("gen_ai.usage.input_tokens", r.usage.input_tokens)
                    span.set_attribute("gen_ai.usage.output_tokens", r.usage.output_tokens)
                    span.set_attribute("gen_ai.response.finish_reasons", [r.status])
                    last = time.perf_counter()
                    n_out = max(r.usage.output_tokens, 2)
                    if first is not None:
                        ttft_ms = (first - sent) * 1000
                        tpot_ms = (last - first) * 1000 / (n_out - 1)
                        span.set_attribute("pulse.ttft_ms", round(ttft_ms))
                        span.set_attribute("pulse.tpot_ms", round(tpot_ms, 2))
                        dims = {"model": MODEL, "prompt_version": prompt_version}
                        ttft_hist.record(ttft_ms, dims)
                        tpot_hist.record(tpot_ms, dims)
        except GeneratorExit:
            outcome = "client_disconnected"  # the user left mid-stream: implicit feedback
            raise
        except Exception as exc:
            outcome = "error"
            span.record_exception(exc)  # redacted by the exporter wrapper before export
            span.set_status(Status(StatusCode.ERROR))
            raise
        finally:
            span.set_attribute("pulse.stream.outcome", outcome)
```

The span has no instructions, input or output. The response `status` is used as the finish reason. Map `incomplete` (for example, `max_output_tokens` reached) to `length`. Errors during streaming can arrive as an `error` event inside an HTTP 200 stream, so handle that event too.

### 3. C#: the same on .NET, with an in-process redaction processor

FinPulse's tool service and Pulse Agent's background workers use .NET. On .NET, an OpenTelemetry **processor** runs on each `Activity` (the .NET name for a span) before the exporter sees it. So redaction can be a processor, not a wrapper around the exporter.

```csharp
// Program.cs  (Azure.Monitor.OpenTelemetry.AspNetCore today; new services start on
// the Microsoft.OpenTelemetry distro, whose registration call is analogous: shape only)
using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Text.RegularExpressions;
using Azure.Identity;
using Azure.Monitor.OpenTelemetry.AspNetCore;
using OpenTelemetry;
using OpenTelemetry.Trace;

var builder = WebApplication.CreateBuilder(args);

if (!string.Equals(builder.Configuration["FinPulse:CaptureContent"] ?? "false", "false",
        StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException("Content capture must be off. Use the content vault path.");

var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!));

builder.Services.AddOpenTelemetry()
    .UseAzureMonitor(o => o.Credential = credential)  // connection string from configuration
    .WithTracing(t => t
        .AddSource(GenAiTelemetry.SourceName)
        .AddProcessor(new RedactionProcessor()))
    .WithMetrics(m => m.AddMeter(GenAiTelemetry.SourceName));

var app = builder.Build();
app.Run();

public static class GenAiTelemetry
{
    public const string SourceName = "FinPulse.GenAI";
    public static readonly ActivitySource Source = new(SourceName);
    public static readonly Meter Meter = new(SourceName);
    public static readonly Histogram<double> Ttft = Meter.CreateHistogram<double>("pulse.llm.ttft", "ms");
    public static readonly Histogram<double> Tpot = Meter.CreateHistogram<double>("pulse.llm.tpot", "ms");
}

public sealed partial class RedactionProcessor : BaseProcessor<Activity>
{
    private static readonly string[] ContentKeys =
        ["gen_ai.prompt", "gen_ai.completion", "gen_ai.input.messages", "gen_ai.output.messages",
         "gen_ai.system_instructions", "gen_ai.tool.call.arguments", "gen_ai.tool.call.result"];

    [GeneratedRegex(@"(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)")]
    private static partial Regex Pan();

    public override void OnEnd(Activity activity)
    {
        foreach (var tag in activity.TagObjects.ToList())
        {
            if (ContentKeys.Any(k => tag.Key.StartsWith(k, StringComparison.Ordinal)))
                activity.SetTag(tag.Key, "[REMOVED: content capture is off]");
            else if (tag.Value is string s && Pan().IsMatch(s))
                activity.SetTag(tag.Key, Pan().Replace(s, m => Luhn.Mask(m.Value)));
        }
        // Exception events carry messages too: scrub their attributes the same way (omitted for brevity).
    }
}

public static class Luhn
{
    public static string Mask(string candidate)
    {
        var digits = new string(candidate.Where(char.IsDigit).ToArray());
        int sum = 0; bool dbl = false;
        for (int i = digits.Length - 1; i >= 0; i--)
        {
            int d = digits[i] - '0';
            if (dbl) { d *= 2; if (d > 9) d -= 9; }
            sum += d; dbl = !dbl;
        }
        return sum % 10 == 0 ? $"[PAN ****{digits[^4..]}]" : candidate;
    }
}
```

This is the streamed call. It uses the OpenAI .NET SDK against the v1 endpoint, with a bearer-token policy. It shows the shape only. The constructor for the authentication policy and the pragma for experimental APIs differ between SDK versions:

```csharp
using System.ClientModel.Primitives;
using System.Diagnostics;
using Azure.Core;
using OpenAI;
using OpenAI.Chat;

public sealed class DisputeSummariser(TokenCredential credential)
{
    private readonly ChatClient _chat = new(
        model: "gpt-5.6-terra",
        authenticationPolicy: new BearerTokenPolicy(credential, "https://cognitiveservices.azure.com/.default"),
        options: new OpenAIClientOptions { Endpoint = new Uri("https://apim-finpulse.azure-api.net/openai/v1/") });

    public async IAsyncEnumerable<string> StreamAsync(string conversationId, string promptVersion,
        IList<ChatMessage> messages, [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken ct = default)
    {
        using var span = GenAiTelemetry.Source.StartActivity("chat gpt-5.6-terra", ActivityKind.Client);
        span?.SetTag("gen_ai.operation.name", "chat");
        span?.SetTag("gen_ai.provider.name", "azure.ai.openai");
        span?.SetTag("gen_ai.request.model", "gpt-5.6-terra");
        span?.SetTag("gen_ai.conversation.id", conversationId);
        span?.SetTag("pulse.config.version", promptVersion);

        var sw = Stopwatch.StartNew();
        TimeSpan? first = null;
        ChatTokenUsage? usage = null;

        await foreach (var update in _chat.CompleteChatStreamingAsync(messages, cancellationToken: ct))
        {
            foreach (var part in update.ContentUpdate)
            {
                first ??= sw.Elapsed;
                yield return part.Text;
            }
            if (update.Usage is not null) usage = update.Usage;
            if (update.FinishReason is not null)
                span?.SetTag("gen_ai.response.finish_reasons", new[] { update.FinishReason.ToString() });
        }

        var last = sw.Elapsed;
        if (usage is not null)
        {
            span?.SetTag("gen_ai.usage.input_tokens", usage.InputTokenCount);
            span?.SetTag("gen_ai.usage.output_tokens", usage.OutputTokenCount);
        }
        if (first is { } f && usage is { OutputTokenCount: > 1 } u)
        {
            double ttft = f.TotalMilliseconds;
            double tpot = (last - f).TotalMilliseconds / (u.OutputTokenCount - 1);
            span?.SetTag("pulse.ttft_ms", Math.Round(ttft));
            span?.SetTag("pulse.tpot_ms", Math.Round(tpot, 2));
            var dims = new TagList { { "model", "gpt-5.6-terra" }, { "prompt_version", promptVersion } };
            GenAiTelemetry.Ttft.Record(ttft, dims);
            GenAiTelemetry.Tpot.Record(tpot, dims);
        }
    }
}
```

### 4. C#: recording implicit feedback, joined to the turn

The feedback endpoint records each signal as an OpenTelemetry event (a log record with a custom event name). It carries the conversation ID and the **trace ID of the answered turn**, which the client got in a response header. It has no content, only the signal.

```csharp
app.MapPost("/feedback", (FeedbackDto f, ILogger<Program> log) =>
{
    // Allowed signals only; anything else is rejected rather than logged.
    string[] allowed = ["thumbs_up", "thumbs_down", "copy", "regenerate", "rephrase", "abandon", "escalate"];
    if (!allowed.Contains(f.Signal)) return Results.BadRequest();

    // "microsoft.custom_event.name" maps a log record to a customEvents row in Application Insights
    // with the Azure Monitor distros: shape only, check the current docs.
    log.LogInformation(
        "{microsoft.custom_event.name} {gen_ai.conversation.id} {pulse.turn.trace_id} {pulse.feedback.signal} {pulse.topic.cluster}",
        "pulse.feedback", f.ConversationId, f.TurnTraceId, f.Signal, f.TopicCluster);
    return Results.Accepted();
});

public sealed record FeedbackDto(string ConversationId, string TurnTraceId, string Signal, string? TopicCluster);
```

The server detects rephrase and abandonment. The rephrase rule needs the embeddings of questions in a row, and abandonment comes from `pulse.stream.outcome`. So the client cannot fake them and does not need to know the rules.

### 5. The OpenTelemetry Collector: second redaction pass and tail sampling

For app paths that go through a Collector, FinPulse adds a second cleaning step and keeps every "interesting" trace in full. Processor names and fields come from the Collector's contrib (community) distribution. Shape only: check the versions you run.

```yaml
receivers:
  otlp:
    protocols: { grpc: {}, http: {} }

processors:
  redaction:
    allow_all_keys: true
    blocked_values:
      - "(?:\\d[ -]?){13,19}"            # coarse: digits only; the app already applied Luhn
      - "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"
    summary: info
  attributes/drop-content:
    actions:
      - { key: gen_ai.input.messages, action: delete }
      - { key: gen_ai.output.messages, action: delete }
      - { key: gen_ai.system_instructions, action: delete }
  tail_sampling:
    decision_wait: 10s
    policies:
      - { name: errors, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: guardrail-hits, type: string_attribute,
          string_attribute: { key: pulse.guardrail.input, values: ["blocked.*"], enabled_regex_matching: true } }
      - { name: slow-first-token, type: numeric_attribute,
          numeric_attribute: { key: pulse.ttft_ms, min_value: 2500 } }
      - { name: baseline, type: probabilistic, probabilistic: { sampling_percentage: 20 } }
  batch: {}

exporters:
  otlphttp/azuremonitor:
    endpoint: "<Azure Monitor OTLP ingestion endpoint>"   # direct OTLP ingestion is GA; check the endpoint and auth setup
    auth: { authenticator: azureauth }

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [attributes/drop-content, redaction, tail_sampling, batch]
      exporters: [otlphttp/azuremonitor]
```

Tail sampling keeps **all** traces with errors, safety flags or a slow first token, and a fifth of the rest. That answers "sampling hides rare failures": sample the boring traces, never the interesting ones.

### 6. The last line: a workspace transformation

A **workspace transformation DCR** runs KQL on incoming data before it is stored. FinPulse's rule masks runs of digits in dependency properties, as a rough last safety net (KQL has no Luhn check). Shape only: check the table names and limits in the docs.

```kusto
source
| extend Properties = todynamic(replace_regex(tostring(Properties), @"(\d[ -]?){13,19}", "[DIGITS]"))
```

### 7. APIM: token metrics with dimensions you can act on

The `llm-emit-token-metric` policy on `apim-finpulse` sends prompt, completion and total token counts to Application Insights for every model call, with up to five custom dimensions. Each tenant has its own APIM subscription, so the subscription identifies the tenant. Attribute and dimension names are shape only: check the policy reference.

```xml
<policies>
  <inbound>
    <base />
    <authentication-managed-identity resource="https://cognitiveservices.azure.com" />
    <llm-emit-token-metric namespace="finpulse-genai">
      <dimension name="Subscription ID" />
      <dimension name="Feature" value="@(context.Request.Headers.GetValueOrDefault(&quot;x-finpulse-feature&quot;, &quot;unknown&quot;))" />
      <dimension name="Prompt Version" value="@(context.Request.Headers.GetValueOrDefault(&quot;x-finpulse-prompt-version&quot;, &quot;unknown&quot;))" />
      <dimension name="Tenant Tier" value="@(context.Request.Headers.GetValueOrDefault(&quot;x-finpulse-tenant-tier&quot;, &quot;unknown&quot;))" />
      <dimension name="Deployment" value="@(context.Request.MatchedParameters.GetValueOrDefault(&quot;deployment-id&quot;, &quot;v1&quot;))" />
    </llm-emit-token-metric>
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
</policies>
```

Keep dimension values **low in number** (low-cardinality). A dimension for each conversation or user would create far too many metric values. For burn-rate alerts you only need tenant subscription, feature and prompt version.

### 8. KQL for Application Insights

FinPulse's LLM workbook queries use the Application Insights table names (`dependencies`, `customEvents`, `customMetrics`). In the workspace they are `AppDependencies`, `AppEvents` and `AppMetrics`, with `Properties` in place of `customDimensions`. Deep KQL and SLO alerting belong to the [Observability and SRE track](#sre-story). The basics are in [Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room).

**TTFT and TPOT by model and prompt version, in 15-minute bins:**

```kusto
dependencies
| where timestamp > ago(24h)
| where tostring(customDimensions["gen_ai.operation.name"]) == "chat"
| extend model = tostring(customDimensions["gen_ai.request.model"]),
         promptVersion = tostring(customDimensions["pulse.config.version"]),
         ttft = todouble(customDimensions["pulse.ttft_ms"]),
         tpot = todouble(customDimensions["pulse.tpot_ms"])
| where isnotnull(ttft)
| summarize ttft_p50 = percentile(ttft, 50), ttft_p95 = percentile(ttft, 95),
            tpot_p95 = percentile(tpot, 95), calls = count()
          by bin(timestamp, 15m), model, promptVersion
| order by timestamp asc
```

**Model that answered isn't on the approved list (page immediately):**

```kusto
let approved = dynamic(["gpt-5.6-terra-2026-07-09", "gpt-6.2-sol-2026-11-17"]);
dependencies
| where timestamp > ago(15m)
| extend responseModel = tostring(customDimensions["gen_ai.response.model"])
| where isnotempty(responseModel) and responseModel !in (approved)
| summarize calls = count(), firstSeen = min(timestamp) by responseModel, cloud_RoleName
```

**Old and new attribute names, made the same in one place** (useful while libraries use both):

```kusto
let genai_spans = dependencies
| extend provider = coalesce(tostring(customDimensions["gen_ai.provider.name"]),
                             tostring(customDimensions["gen_ai.system"])),
         inTokens = coalesce(toint(customDimensions["gen_ai.usage.input_tokens"]),
                             toint(customDimensions["gen_ai.usage.prompt_tokens"])),
         outTokens = coalesce(toint(customDimensions["gen_ai.usage.output_tokens"]),
                              toint(customDimensions["gen_ai.usage.completion_tokens"]));
genai_spans
| where timestamp > ago(1h) and isnotempty(provider)
| summarize input = sum(inTokens), output = sum(outTokens) by provider
```

**Token burn rate per tenant against its same-hour baseline** (metric names as emitted by `llm-emit-token-metric`; check the names your gateway writes):

```kusto
let window = 15m;
let current = customMetrics
| where timestamp > ago(window) and name == "Total Tokens"
| extend tenant = tostring(customDimensions["Subscription ID"])
| summarize perMin = sum(valueSum) / (window / 1m) by tenant;
let baseline = customMetrics
| where timestamp between (ago(28d) .. ago(1d)) and name == "Total Tokens"
| where hourofday(timestamp) == hourofday(now()) and dayofweek(timestamp) == dayofweek(now())
| extend tenant = tostring(customDimensions["Subscription ID"])
| summarize perMin = sum(valueSum) / 60.0 by tenant, day = startofday(timestamp)
| summarize baselinePerMin = percentile(perMin, 50) by tenant;
current
| join kind=leftouter baseline on tenant
| extend ratio = perMin / max_of(baselinePerMin, 1.0)
| where ratio > 3
| project tenant, perMin, baselinePerMin, ratio
```

**Frustration rate by topic cluster, per day:**

```kusto
let turns = dependencies
| where timestamp > ago(14d) and tostring(customDimensions["gen_ai.operation.name"]) == "chat"
| summarize by conv = tostring(customDimensions["gen_ai.conversation.id"]),
               cluster = tostring(customDimensions["pulse.topic.cluster"]),
               day = startofday(timestamp);
let frustrated = customEvents
| where timestamp > ago(14d) and name == "pulse.feedback"
| where tostring(customDimensions["pulse.feedback.signal"])
        in ("thumbs_down", "regenerate", "rephrase", "abandon", "escalate")
| summarize by conv = tostring(customDimensions["gen_ai.conversation.id"])
| extend isFrustrated = 1;
turns
| join kind=leftouter frustrated on conv
| summarize conversations = dcount(conv), frustrated = dcountif(conv, isFrustrated == 1) by cluster, day
| extend frustrationRate = round(100.0 * frustrated / conversations, 1)
| order by day desc, frustrationRate desc
```

**PII canary (an early warning test): any long run of digits in GenAI span properties in the last hour.** This is a rough detector that should always return zero. Any row opens a security incident:

```kusto
union dependencies, traces, exceptions
| where timestamp > ago(1h)
| extend props = tostring(customDimensions), msg = tostring(column_ifexists("message", ""))
| where props matches regex @"(\d[ -]?){13,19}" or msg matches regex @"(\d[ -]?){13,19}"
| summarize hits = count(), sample_op = any(operation_Id) by itemType, cloud_RoleName
```

**Online evaluation pass rate against the gate:**

```kusto
customEvents
| where timestamp > ago(7d) and name == "pulse.eval.result"
| extend evaluator = tostring(customDimensions["pulse.eval.name"]),
         score = todouble(customDimensions["pulse.eval.score"]),
         weight = todouble(customDimensions["pulse.eval.weight"])   // 1 over the stratum sample rate
| summarize weightedMean = sum(score * weight) / sum(weight),
            passRate = sum(iff(score >= 4, weight, 0.0)) / sum(weight),
            samples = count()
          by evaluator, day = startofday(timestamp)
| extend gateOk = weightedMean >= 4.0 and passRate >= 0.90 and samples >= 400
```

### 9. Python: the nightly drift job

The job reads the day's top-1 retrieval scores and topic clusters from span attributes. It also reads a sample of question embeddings from the content vault. Embeddings are treated as sensitive, because research has shown that text can be partly rebuilt from them.

The job writes three numbers per day back to `appi-finpulse` as a custom event.

```python
# drift_job.py
import logging
import numpy as np
from azure.identity import ManagedIdentityCredential
from azure.monitor.opentelemetry import configure_azure_monitor

credential = ManagedIdentityCredential(client_id="<drift-job-identity-client-id>")
configure_azure_monitor(credential=credential, logger_name="pulse.drift")
log = logging.getLogger("pulse.drift")

EPS = 1e-4

def centroid_distance(baseline: np.ndarray, current: np.ndarray) -> float:
    """Cosine distance between the mean vectors of two windows of embeddings (rows)."""
    cb, cc = baseline.mean(axis=0), current.mean(axis=0)
    cos = float(cb @ cc / (np.linalg.norm(cb) * np.linalg.norm(cc)))
    return 1.0 - cos

def psi(expected_share: np.ndarray, actual_share: np.ndarray) -> float:
    e = np.clip(expected_share, EPS, None)
    a = np.clip(actual_share, EPS, None)
    return float(np.sum((a - e) * np.log(a / e)))

def score_psi(baseline_scores: np.ndarray, current_scores: np.ndarray, bins: int = 5) -> float:
    # Bin edges come from the baseline only, as quantiles, and never move.
    edges = np.quantile(baseline_scores, np.linspace(0, 1, bins + 1))
    edges[0], edges[-1] = -np.inf, np.inf
    e = np.histogram(baseline_scores, edges)[0] / len(baseline_scores)
    a = np.histogram(current_scores, edges)[0] / len(current_scores)
    return psi(e, a)

def topic_psi(baseline_counts: dict, current_counts: dict) -> float:
    keys = sorted(set(baseline_counts) | set(current_counts))
    e = np.array([baseline_counts.get(k, 0) for k in keys], float)
    a = np.array([current_counts.get(k, 0) for k in keys], float)
    return psi(e / e.sum(), a / a.sum())

def run(baseline_emb, current_emb, baseline_scores, current_scores,
        baseline_topics, current_topics, embedding_model: str, noise_floor: float):
    if len(current_scores) < 2000 or len(current_emb) < 500:
        log.warning("Drift window too small; skipping to avoid false alarms.")
        return
    cd = centroid_distance(baseline_emb, current_emb)
    sp = score_psi(baseline_scores, current_scores)
    tp = topic_psi(baseline_topics, current_topics)
    unassigned = current_topics.get("unassigned", 0) / sum(current_topics.values())
    log.info("drift", extra={
        "microsoft.custom_event.name": "pulse.drift",   # shape only, check the distro docs
        "pulse.drift.centroid_distance": round(cd, 4),
        "pulse.drift.centroid_alert": cd >= 3 * noise_floor,
        "pulse.drift.retrieval_score_psi": round(sp, 3),
        "pulse.drift.topic_psi": round(tp, 3),
        "pulse.drift.unassigned_share": round(unassigned, 3),
        "pulse.embedding.model": embedding_model,
    })
```

The minimum window sizes stop the Sunday-night false alarms. The embedding model is stored on every result, so you can see on the chart when a new baseline was made after an embedding upgrade.

### 10. Python: continuous evaluation in Foundry

Continuous evaluation is set up for each agent in `finpulse-prod`, through the portal or the Foundry SDK (`azure-ai-projects`) with `builtin.*` evaluator IDs. This part of the SDK is still changing, so the block is **shape only — check the current docs**.

```python
# continuous_eval.py  (shape only: names follow the Foundry SDK pattern, check current docs)
from azure.ai.projects import AIProjectClient
from azure.identity import ManagedIdentityCredential

project = AIProjectClient(
    endpoint="https://<foundry-resource>.services.ai.azure.com/api/projects/finpulse-prod",
    credential=ManagedIdentityCredential(client_id="<eval-identity-client-id>"),
)

# 1. Define an evaluation that uses built-in evaluators by ID.
evaluation = project.evals.create(
    name="pulse-agent-online",
    testing_criteria=[
        {"type": "azure_ai_evaluator", "name": "intent", "evaluator_name": "builtin.intent_resolution"},
        {"type": "azure_ai_evaluator", "name": "adherence", "evaluator_name": "builtin.task_adherence"},
        {"type": "azure_ai_evaluator", "name": "tools", "evaluator_name": "builtin.tool_call_accuracy"},
    ],
)

# 2. Attach it to the agent's completed responses, with a cap on how often it runs.
project.evaluation_rules.create_or_update(
    id="pulse-agent-continuous",
    evaluation_rule={
        "display_name": "Pulse Agent continuous evaluation",
        "event_type": "response_completed",
        "filter": {"agent_name": "pulse-agent"},
        "action": {"type": "continuous_evaluation", "eval_id": evaluation.id, "max_hourly_runs": 200},
    },
)
```

Pulse Assist is not a Foundry agent. So FinPulse runs the same evaluators from its own worker for sampled turns, with the `azure-ai-evaluation` package (latest confirmed version 1.18.3). It writes results as `pulse.eval.result` events with a `weight` of 1 over the group's sample rate. So both paths feed the same workbook query.

```python
# eval_worker.py  (azure-ai-evaluation; evaluator constructor arguments: shape only)
from azure.ai.evaluation import GroundednessEvaluator, RelevanceEvaluator
from azure.identity import ManagedIdentityCredential

judge = {
    "azure_endpoint": "https://<judge-resource>.openai.azure.com",
    "azure_deployment": "gpt-6.2-sol",   # a different model family from the answering model
}
cred = ManagedIdentityCredential(client_id="<eval-identity-client-id>")
groundedness = GroundednessEvaluator(model_config=judge, credential=cred)
relevance = RelevanceEvaluator(model_config=judge, credential=cred)

def evaluate_turn(turn) -> list[dict]:
    # turn.query, turn.response and turn.context come from the content vault, already redacted.
    g = groundedness(query=turn.query, response=turn.response, context=turn.context)
    r = relevance(query=turn.query, response=turn.response)
    return [
        {"name": "groundedness", "score": g["groundedness"], "weight": 1 / turn.sample_rate},
        {"name": "relevance", "score": r["relevance"], "weight": 1 / turn.sample_rate},
    ]
```

### 11. GitHub Actions: block content capture, run the drift job nightly

The first job runs on every pull request. It fails if any production setting turns content recording on. The second job runs the drift job every night with workload identity federation (sign-in with no stored secrets).

```yaml
name: telemetry-guards
on:
  pull_request:
    paths: ["infra/**", "src/**", "deploy/**"]
  schedule:
    - cron: "15 2 * * *"

permissions:
  id-token: write
  contents: read

jobs:
  no-content-capture:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Fail if content capture is enabled for production
        run: |
          set -euo pipefail
          if grep -RInE '(CONTENT_RECORDING_ENABLED|CAPTURE_MESSAGE_CONTENT|FINPULSE_CAPTURE_CONTENT|CaptureContent)["= :]+(true|1)' deploy/prod infra/prod src; then
            echo "::error::Content capture must be off in production. Use the content vault path."
            exit 1
          fi

  drift-nightly:
    if: github.event_name == 'schedule'
    runs-on: ubuntu-latest
    environment: production-readonly
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.DRIFT_JOB_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r jobs/drift/requirements.txt
      - run: python -m jobs.drift.run --baseline-days 28 --current-days 7 --min-scores 2000
```

The grep (text search) is a simple tool, and that is fine: it is the cheap first check. The real enforcement is the process that refuses to start (code samples 1 and 3) and an Azure Policy that checks app settings for the same names.

### Production checklist

Shweta has one wish before you start at the top. "Look for the line about content capture. A machine must check it."

- [ ] Every LLM feature emits a GenAI span tree per turn: `invoke_agent`, `chat`, `embeddings`, retrieval and `execute_tool` spans, correctly parented.
- [ ] Spans carry `gen_ai.operation.name`, `gen_ai.provider.name`, request and response model, `gen_ai.usage.input_tokens` and `output_tokens`, finish reasons, conversation, agent and tool names; queries normalise old and new names.
- [ ] Custom attributes live under a namespace you own (`pulse.*`), never under `gen_ai.*`.
- [ ] Metric names from the conventions are verified against the `semantic-conventions-genai` repository before any paging alert depends on them.
- [ ] New .NET, Node.js and Python services start on the Microsoft OpenTelemetry Distro; Java on the Azure Monitor Distro; no classic SDK mixed with a distro.
- [ ] Application Insights is workspace-based, local auth disabled, ingestion by managed identity only, connected to the Foundry project for tracing.
- [ ] Content capture is off in production, enforced by a process start-up check, a CI check and an Azure Policy audit.
- [ ] Redaction runs in process before export, again in the Collector, and finally in a DCR transformation; content keys are removed by name.
- [ ] A PII canary query runs hourly and opens a security incident on any hit.
- [ ] Content needed for investigations goes to a separate vault: sampled, consented, 14-day retention, PIM access.
- [ ] Query embeddings are treated as sensitive and stored only in the vault.
- [ ] TTFT and TPOT are recorded per call, as span attributes and histograms, and alerted at p95 per deployment and prompt version.
- [ ] `llm-emit-token-metric` runs on every model API in APIM with tenant, feature and prompt version dimensions; burn-rate alerts compare to same-hour baselines.
- [ ] Tail sampling keeps all errored, guardrail-flagged and slow traces.
- [ ] Online evaluation runs asynchronously on a stratified sample, with weights. It uses a pinned and calibrated judge on a different model family. It uses the same thresholds as the CI gate.
- [ ] Implicit feedback events carry conversation and turn trace IDs; frustration rate is charted per topic cluster.
- [ ] Low-scoring production turns are labelled with a cause and the best are promoted into the golden set every week.
- [ ] Drift job computes centroid distance, retrieval-score PSI and topic-mix PSI daily, with minimum window sizes, fixed bin edges and re-baselining on embedding changes.
- [ ] Table plans are chosen deliberately; no alerting table sits on Auxiliary / Lake.

## War stories

Three teams measured a lot, and carefully.

> **War story:** *The trace that cost more than the model.* A team turned on a tracing option "so we can see the stream". It recorded every streamed piece as a span event. Each answer made about 300 events. Within a month, storing the assistant's telemetry cost more than the model bill. Nobody had queried the extra events even once. TPOT, the only number they wanted from the stream, needs three times. **Lesson:** measure the stream with numbers on the span, not by recording the stream.

> **War story:** *The drift alarm that rang every Monday.* A bank's drift job compared each day's topic mix with the day before. Every Monday morning, PSI passed 0.25 and woke someone. Sunday traffic is small and different: more lost-card and travel questions, fewer business questions. After six weeks the on-call team silenced the alert. It stayed silent when a real change arrived. **Lesson:** compare like with like (same weekday, or a baseline of several weeks). Set a minimum sample size. Set the limit from your own stable weeks before you wake anyone.

> **War story:** *"They're just numbers."* A team correctly kept prompts out of telemetry. Then they saved each question's embedding vector to an analytics table so data scientists could group them. Research on embedding inversion (rebuilding text from embeddings) by Morris et al. in 2023 showed that a large part of the original text can be rebuilt from embeddings of that kind. More people could read the analytics table than the application database. **Lesson:** an embedding of personal data is personal data. Keep embeddings in the same controlled store as content, or keep only derived values (cluster IDs, distances, scores) in telemetry.

## Interview corner

A typical opening sounds harmless:

"Your dashboard is green and your customers complain. Who's wrong?"

"Neither," says a strong candidate. "The dashboard answers a question that the customers didn't ask."

**Q1. What's different about tracing an LLM agent compared with tracing a microservice?**

The shape and the meaning are different.

- An agent trace is deep and changes in size, because the model decides how many model and tool calls a turn needs. So the span tree *is* the trajectory.
- It must be complete and have correct parents, across async tool calls and handoffs. Each agent gets an `invoke_agent` span and `gen_ai.agent.name`.
- Spans carry the GenAI attributes: operation, provider, request and response model, input and output tokens, finish reason and tool name. They also carry my own namespace for prompt version, TTFT and safety check results.
- On purpose, they carry no content.
- I group delay by the number of model and tool calls per turn. Averaging a two-span turn with a thirty-span turn hides everything.

**Q2. Define TTFT and TPOT, and explain why end-to-end latency isn't enough for a streaming assistant.**

TTFT is the time from sending the request to the first token. TPOT is the time from first to last token, divided by output tokens minus one. Total time is TTFT plus TPOT times (N − 1).

Users judge streaming mostly by TTFT. Total time mixes it with answer length, so shorter answers can hide a TTFT that became four times longer. I alert on TTFT p95 for each deployment and prompt version.

I split it into safety checks, search, queueing and prefill. If it rises after raising reasoning effort, I treat that as a product decision.

**Q3. How do you keep PII out of LLM telemetry without losing the ability to debug?**

- Content recording is off by default, enforced in code, CI and policy.
- Redaction happens inside the program before sending. Content attributes are removed by name. Card numbers are masked with a Luhn check, so reference numbers stay readable.
- A second step runs in the Collector, and a DCR transformation is the last layer.
- Record sizes, hashes, IDs and results instead of text.
- Put the rare real content in a sampled, consented, short-lived vault with access only when needed.
- An hourly canary query should always return zero.
- Embeddings are sensitive too, because they can be partly turned back into text.

**Q4. How would you detect that users have started asking about something your assistant can't answer?**

I use three signals:

- topic-mix PSI over the baseline clusters plus an "unassigned" group (a new topic makes this group grow very fast);
- retrieval-score PSI over fixed quantile bins of top-1 similarity;
- centroid cosine distance as a rough first alarm, set at three times the stable-week noise.

Then I run targeted online evaluation and watch the frustration rate on the new cluster, and label low scores by cause. If the label is "missing knowledge", the fix is loading the documents, not changing the model.

**Q5. Your online groundedness score dropped 0.3 points overnight. What do you check first?**

First I check the measurement, before the system. Did the judge model change? Did the sampling mix change without weights?

Is the sample big enough (at 400 a day the pass-rate margin is about three points)? Then I check the response model, prompt version, search settings, index freshness and drift metrics. Then I check the cause labels on the low-scoring turns.

They separate search misses, missing knowledge, unfaithful answers and judge errors, each with a different owner.

## Check your understanding

1. Total delay is flat, but users say the assistant "just sits there". What do you measure?

<details><summary>Answer</summary>

TTFT, at p50 and p95, split into safety checks, search, queueing and prefill. Shorter answers can hide a much slower start inside a flat total.

</details>

2. Why does FinPulse's redactor check Luhn before masking a 16-digit number?

<details><summary>Answer</summary>

Real card numbers always pass Luhn. Only about one random 16-digit number in ten does. So the Luhn check masks cards but keeps most transaction references readable for support.

</details>

3. Your online evaluation takes too many thumbs-down turns on purpose (50%). What happens if you report a simple average?

<details><summary>Answer</summary>

The turns you chose because they looked bad pull the average down. Weight each scored turn by one divided by its group's sample rate to estimate quality for all traffic.

</details>

4. Topic-mix PSI is 0.53, almost all from the "unassigned" bucket. What does that usually mean?

<details><summary>Answer</summary>

Usually users are asking about a new topic that the baseline groups do not cover, like the travel card. Score more samples of it, check what the index covers, and cluster again to name it.

</details>

5. Which attribute catches a silent model upgrade, and how?

<details><summary>Answer</summary>

`gen_ai.response.model`. Alert when the model that actually answered is not on the approved list, whatever the request said.

</details>

6. A teammate saves question embeddings to an analytics table, because "they're just numbers". Is this safe?

<details><summary>Answer</summary>

No. Embeddings can be partly turned back into text, so an embedding of personal data is personal data. Keep embeddings in the controlled vault. Put only derived values (cluster IDs, distances, scores) in telemetry.

</details>

## Key takeaways

1. **LLM systems fail quietly.** Status codes and total delay stay green while quality, TTFT and relevance get worse. Trace the whole turn, not only the HTTP call.
2. **The span tree is the trajectory.** GenAI spans with correct parents, tokens, models, tools and results let you evaluate agents in production.
3. **Use the GenAI conventions, but expect change.** They have moved to the `semantic-conventions-genai` repository, they are still in Development, and the metric names need checking. Make names the same in queries. Keep your own attributes in your own namespace.
4. **No content in telemetry by default.** Redact inside the program before sending, and again later. Keep any real content in a sampled, short-lived vault with limited access. Treat embeddings as sensitive too.
5. **Measure what users feel.** TTFT and TPOT at p95, split into parts. Token burn rate per tenant against the same hour in the past.
6. **Score a sample of real traffic.** Do it later, in groups, with weights and the same limits as the CI gate, and feed the golden set.
7. **Implicit feedback guides, evaluators judge, drift warns.** Frustration rate chooses what to score. Online evaluators say what is wrong. Centroid distance and PSI tell you the world changed before users do.

## Next steps

- [Chapter 8 · Runtime guardrails, red teaming and adversarial defence](#llmops-guardrails)
- [Chapter 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops)
- [Chapter 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates)

## Sources

- OpenTelemetry: [GenAI semantic conventions repository](https://github.com/open-telemetry/semantic-conventions-genai) and the [gen_ai attribute registry](https://opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai/) (shows the "Deprecated (moved)" status)
- OpenTelemetry: [Specification status summary](https://opentelemetry.io/docs/specs/status/)
- Microsoft Learn: [Enable OpenTelemetry in Application Insights](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable) (Microsoft OpenTelemetry Distro and Azure Monitor Distro)
- Microsoft Learn: [Migrate from classic Application Insights SDKs to OpenTelemetry](https://learn.microsoft.com/azure/azure-monitor/app/migrate-to-opentelemetry) and the [Application Insights SDK 3.x for .NET announcement](https://techcommunity.microsoft.com/blog/azureobservabilityblog/announcing-application-insights-sdk-3-x-for-net/4493988)
- Microsoft Learn: [OpenTelemetry protocol ingestion in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/opentelemetry-protocol-ingestion)
- Microsoft Learn: [Observability in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability) (tracing, continuous evaluation, scheduled evaluation and red teaming)
- Microsoft Learn: [Built-in evaluators in Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators) and [azure-ai-evaluation on PyPI](https://pypi.org/project/azure-ai-evaluation/)
- Microsoft Learn: [Log Analytics table plans](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-table-plans) and [Data collection transformations](https://learn.microsoft.com/en-us/azure/azure-monitor/essentials/data-collection-transformations)
- Microsoft Learn: [AI gateway capabilities in API Management](https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities) (including `llm-emit-token-metric`)
- Microsoft Learn: [Azure OpenAI v1 API lifecycle](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle) and [Responses API](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses)
- Microsoft Learn: [make-series](https://learn.microsoft.com/en-us/kusto/query/make-series-operator) and [series_decompose_anomalies](https://learn.microsoft.com/en-us/kusto/query/series-decompose-anomalies-function)
- OpenTelemetry Collector contrib: [redaction processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/redactionprocessor) and [tail sampling processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/tailsamplingprocessor)
- Kwon et al., "Efficient Memory Management for Large Language Model Serving with PagedAttention" (vLLM), arXiv 2309.06180, for the prefill and decode phases behind TTFT and TPOT
- Morris et al., "Text Embeddings Reveal (Almost) As Much As Text", arXiv 2310.06816, on embedding inversion
- Yurdakul, B., "Statistical Properties of Population Stability Index", doctoral dissertation, Western Michigan University, 2018, on PSI and its thresholds
- PCI Security Standards Council: [PCI DSS](https://www.pcisecuritystandards.org/document_library/) on masking primary account numbers
- NIST: [AI 600-1, Generative AI Profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence), on monitoring and information integrity
