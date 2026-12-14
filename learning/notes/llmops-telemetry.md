---
title: Chapter 7 · Production telemetry, tracing and drift detection
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How to see what an LLM application is really doing in production, with span trees across chains and agents, the OpenTelemetry GenAI conventions, the Microsoft OpenTelemetry Distro and Foundry tracing in Application Insights, redaction before export, TTFT and TPOT, token burn rate, sampled online evaluation, implicit feedback and embedding drift measured with centroid distance and PSI.
---

## In short

A traditional service tells you it's sick by failing: a 500, a timeout, a queue that won't drain. An LLM application tells you it's sick by **succeeding badly**. Every request returns 200. Every answer is fluent. And yet the answers are getting slower to start, a little less grounded, a little less useful, and nobody's dashboard moves, because the dashboards were built for services that fail loudly.

Production telemetry for LLM systems has to watch five things at once:

1. **Traces.** A span tree per turn: which retrieval, tool and model calls happened, in what order, how long each took and how many tokens each used. For agents, the tree is the trajectory.
2. **Latency that users feel.** **Time to first token (TTFT)** and **time per output token (TPOT)**, not just end-to-end duration. Streaming hides slow starts inside healthy-looking averages.
3. **Cost in motion.** **Token burn rate**: tokens per minute, per tenant, per feature, per prompt version. It's the speedometer; the monthly bill is the crash report.
4. **Quality in production.** **Online evaluation** on a sample of live traffic (Foundry continuous evaluation), plus **implicit feedback**: thumbs, copies, regenerations, rephrases and abandonment.
5. **Drift.** Questions, retrieved documents and answers all move over time. **Embedding centroid distance** and the **population stability index (PSI)** spot it before the thumbs-down rate does.

One rule sits above all five: **telemetry must never become a second, uncontrolled copy of your customers' data.** Prompts and completions aren't logged by default, sensitive values are redacted before they leave the process, and real content, when you truly need it, goes to a sampled, short-lived, access-controlled store.

Key facts to anchor on (as of December 2026):

- The **OpenTelemetry GenAI semantic conventions** have moved into a separate **`semantic-conventions-genai`** repository. The opentelemetry.io registry marks the `gen_ai.*` attributes "Deprecated (moved)": *moved*, not abandoned. Their status is still **Development**.
- The provider attribute is **`gen_ai.provider.name`** (it replaced `gen_ai.system`), and token counts are **`gen_ai.usage.input_tokens`** and **`gen_ai.usage.output_tokens`** (replacing `gen_ai.usage.prompt_tokens` and its partner).
- The metric names you'll see in older material, `gen_ai.client.token.usage` and `gen_ai.client.operation.duration`, have **not been re-confirmed in the new repository**: check the current docs before you build alerts on them.
- Microsoft now steers new .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro**. Java stays on the **Azure Monitor OpenTelemetry Distro**. Existing Azure Monitor Distro users need no action.
- **Foundry tracing** is OpenTelemetry stored in **Application Insights**, and supports LangChain, LangGraph, the OpenAI Agents SDK and Microsoft Agent Framework.
- Foundry's post-production monitoring includes **continuous evaluation** of sampled production traffic, scheduled evaluation, scheduled red teaming and Azure Monitor alerts.

> 🔗 **Deep dive:** this chapter assumes you know what a trace, a span and a correlation ID are, and how W3C Trace Context carries them between services. That's taught in [Correlation ID, trace ID, span ID, request ID: untangling the words](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words) and [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) in the Services track. Sampling basics are in [Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything). SLOs, burn-rate alerting and KQL in depth belong to the [Observability and SRE track](#sre-story). This chapter covers what is different about LLMs.

## The production AI crisis

### Month 5, Monday 08:40: the card number in the trace

08:40 on a grey Monday. The support floor is half empty, the coffee machine is still warming up, and one analyst is about to find a sixteen-digit number somewhere it should never be. Nothing is down. Nothing is red. That's what makes this chapter's crisis so dangerous.

It's the fifth month since FinPulse launched Pulse Assist and Pulse Agent. A support analyst is investigating a customer complaint about a disputed transaction. She opens Application Insights, finds the conversation by its ID, and expands the span for the model call so she can see what the assistant was asked.

The span has an attribute holding the full prompt. The prompt holds the customer's message. The customer's message says: "My card 4111 1111 1111 1111 was charged twice at the hotel, please fix it."

She sends a screenshot of the attribute name, not the value, to **Archana Wagle**, the security lead. By 09:30 Archana has confirmed it isn't one conversation: strings that pass the Luhn check, the checksum every real card number satisfies, appear in **2,317 spans** across **1,904 conversations** in the last 30 days. Some are prompts, some are completions repeating the number back, and a few are exception messages from a parser that logged a whole tool payload.

The trail leads back to month 3. **Kedar Athavale**, the engineer who shipped the first release, was debugging Pulse Agent's tool loops ([Chapter 5](#llmops-agent-eval)) and turned on the instrumentation's content-recording switch in the shared configuration. It worked, and the loop was fixed in two days. Nobody turned the switch off, because nothing told anyone it was on: no policy, no pipeline check, no scan of the telemetry itself.

**Prashant Dhamdhere**, head of compliance, asks who can read `appi-finpulse` (41 people, including two contractors), how long it's kept (90 days, plus a forgotten export to a storage account) and whether it has left the region (no, but the export's access keys sat in a pipeline variable).

```mermaid
pie title Where the 2,317 card-number hits were found
  "Prompt content attributes" : 1388
  "Completion content attributes" : 702
  "Tool argument attributes" : 151
  "Exception messages" : 61
  "Custom log statements" : 15
```

*Most of the leak came from one switch. The long tail came from places nobody thinks of as "logging content": tool arguments and exception text.*

### Month 5, the same week: the latency nobody saw

While security works the PII incident, **Sunil Phatak**, the customer success lead, forwards complaints with a common theme: "it just sits there", "blank bubble for ages". He asks **Mukesh Padhye**, the SRE and observability lead, what's wrong.

According to Mukesh's dashboard, nothing: Pulse Assist's request duration has a mean of **9.2 seconds** and a p95 of **14 seconds**, flat for six weeks, with errors under 0.3%.

But the dashboard measured end-to-end duration, up to the last streamed token. Users feel the wait before the first word, and nobody measured that. When Mukesh back-fills TTFT from timestamps the streaming handler already logged, the picture changes:

| | Month 3 | Month 5 |
|---|---|---|
| TTFT, p50 | 0.9 s | 3.4 s |
| TTFT, p95 | 1.6 s | 6.8 s |
| TPOT, p50 | 22 ms | 22 ms |
| Output tokens per answer, mean | 380 | 260 |
| End-to-end, mean | about 9.2 s | about 9.1 s |

The total stayed flat because two changes cancelled out. A month-4 prompt change asked for shorter answers, cutting output from about 380 tokens to 260. Meanwhile retrieval had been widened from 5 to 12 chunks, tripling the prompt the model must read before its first word, and at peak the deployment hit its tokens-per-minute limit, so requests were retried with back-off before generation even started.

### Month 5, week 3: the questions nobody had planned for

Two weeks before the PII discovery, FinPulse launched the **Pulse Travel Card**, with foreign-transaction fee waivers, travel insurance and airport lounge access. Marketing did its job. Within days, about a fifth of Pulse Assist's questions were about travel: "Am I covered if my flight's cancelled?", "Do I pay a fee in euros?", "How do I get into the lounge in Frankfurt?"

The travel card's policy documents were approved and sitting in SharePoint, but not in the search index: the ingestion job's source list hadn't been updated. Retrieval returned the closest documents it had, the standard card's fee schedule and a generic insurance FAQ, and the model answered from them. Some answers were vague; some were wrong, because the standard card charges a foreign-transaction fee and the travel card doesn't.

None of the offline gates caught it, because `pulse-golden-v3`, the 600-case golden set from [Chapter 2](#llmops-golden-datasets), was built before the travel card existed. It had zero travel questions. Every nightly evaluation passed.

The signals were there in production, if anyone had looked:

- The **centroid** of query embeddings, the "average question", had moved measurably away from its month-4 position.
- The distribution of **top-1 retrieval similarity scores** had shifted down: fewer confident matches, more weak ones. Its PSI against the month-4 baseline was **0.18**.
- The share of queries that didn't fit any of the known topic clusters jumped from 2% to 22%, a topic-mix **PSI of 0.53**.

### And the feedback nobody read

The thumbs-down rate for travel conversations climbed from the usual 4% to **11%** in ten days, and regenerate clicks on travel answers doubled. The feedback table was never joined, charted or alerted on. Sunil's team was forwarding complaints by hand that the product was already recording.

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
    Monday 14.00 Sunil escalates blank bubble complaints : TTFT p50 found at 3.4 s
    Friday blameless review : Five gaps, one root cause
```

*Each problem was visible in data FinPulse already had. None of it was visible on a screen anyone looked at.*

### Friday: the review

**Vasudha Pendse**, VP Engineering and head of the AI platform, chairs a blameless review. She opens it plainly: "Kedar did the right thing in month 3. He needed to see the prompts to fix the loop, and the platform let him do it by flipping a switch with no expiry, no owner and no alarm. That's a platform gap, and it's ours."

**You**, the principal LLMOps architect FinPulse hired in month 1, write the findings on the whiteboard:

1. **Content capture was a configuration flag, not a controlled change.** No default-off enforcement, no expiry, no scan of telemetry for PII.
2. **Latency was measured where it was easy, not where users feel it.** No TTFT, no TPOT, only end-to-end duration.
3. **Quality was measured offline only.** The golden set couldn't see a product that didn't exist when it was built, and nothing evaluated a sample of live traffic.
4. **Feedback was collected but not used.** No joins to traces, no rates, no alerts.
5. **Nothing watched the inputs.** No drift detection on queries, retrieval scores or topics.

One root cause sits underneath: **FinPulse instrumented Pulse Assist like a web API.** The traces showed HTTP calls, not a turn: no retrieval, guardrail verdicts, token sizes, tool trajectory, judge score or user reaction.

**Shantanu Gokarn**, the CEO, wants one sentence for the board. You give him: "We could see that Pulse was running, not whether it was any good, and we kept data we should never have kept. By the end of month 6 we'll see quality and latency per turn, with no customer content in telemetry."

## How it works under the hood

### Five signals, one picture

**In plain English:** an LLM application can be up, fast and wrong at the same time, so no single number tells you it's healthy. You watch five things together (what happened, how long users waited, what it cost, how good the answers were, and whether the questions are changing) and you link them all to the same conversation.

**The everyday analogy:** think of a commercial flight. The **flight data recorder** captures what every system did and when: that's your trace. The **cockpit instruments** show speed, altitude and fuel flow in real time: that's TTFT, TPOT and token burn. The **cabin crew's reports** tell you how the passengers are doing: that's implicit feedback. The **check-ride**, where an examiner flies with a sample of crews, is your online evaluation. And the **weather radar** shows the conditions changing ahead of you before you're in them: that's drift detection.

No single instrument says the flight is going well; a plane can be on time and flying into a storm. You need all of them on one screen, joined by the flight number. In LLM telemetry that's the **trace ID** per turn and the **conversation ID** per session.

Where the analogy breaks: a flight's instruments are fitted at the factory and certified. Yours are whatever your team remembered to add, which is how FinPulse flew for five months with no TTFT gauge and no weather radar at all.

#### Worked example: one travel conversation, five signals

A customer asks, in week 3 of month 5, "Do I pay a fee in euros on the travel card?". Here's what each signal could have said about that one turn, joined by its trace ID:

| Signal | What it recorded | What it means |
|---|---|---|
| Trace | Retrieval returned the standard card fee schedule; top-1 score 0.68 | The right document wasn't found |
| Latency | TTFT 3.9 s, TPOT 22 ms | A slow start, normal decode |
| Cost | 9,800 input tokens for one answer | Twelve chunks of mostly irrelevant context |
| Quality | Sampled for online evaluation (new cluster stratum); Relevance 2 | The answer didn't fit the question |
| Feedback and drift | Rephrase, then regenerate; the query lands in "unassigned" | The user noticed; so did the topic model |

Any one row is a hint. All five together, on one screen, tell a story an on-call engineer can act on in minutes: missing knowledge, not a model problem.

> **Boundary check:** five signals joined by an ID are a picture, not a diagnosis. They tell you *where* to look. A low score with a weak retrieval match still needs a human to confirm the cause, which is what the triage rubric later in this chapter is for.

**Edge cases and exceptions:**

- **Signals without a join key.** A thumbs-down sent without the turn's trace ID is a number with no story. Reject feedback events that lack it, rather than storing them half-useful.
- **Signals on different clocks.** Drift is daily, burn rate is per minute, online evaluation lands minutes after the answer. Dashboards must line them up by time window, or a fix will appear to precede the problem.

> **Mini-challenge:** on one morning, online Groundedness is flat, TTFT is flat, burn rate doubles for one tenant, and frustration rate is flat. What's the most likely story?

<details><summary>Answer</summary>

A change in *volume or behaviour* for that tenant, not in quality: a retry loop in their integration, a batch job, or scraping, the month-7 pattern in [Chapter 9](#llmops-finops). Check the tenant's request count and tokens per request. If requests doubled, it's traffic; if tokens per request doubled, look for context growth or a loop.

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

*Five signals, one join key. If a signal can't be joined to a trace ID or a conversation ID, it can't explain anything.*

### Distributed tracing across chains and agents

**In plain English:** a trace is the step-by-step record of one turn, laid out as a tree. For an LLM feature, each model call, search, tool call and guardrail check is a step, with its timing and token counts attached.

**The everyday analogy:** a hospital patient's chart for one visit. Triage, blood test, X-ray, consultant review, prescription: each entry has a time, who did it, and what it found, and they're all filed under one visit number. Where the analogy breaks: a chart is written by people who know the visit matters. Spans are written by code, and if one step forgets to pass the visit number along, its entries are filed nowhere.

You already know the basics: a **trace** is one unit of work, made of **spans**, each with a start, an end, a parent and some attributes, and the trace context travels between services in the `traceparent` header. That doesn't change for LLM applications. What changes is the *shape* of the tree and what you put on each span.

An LLM turn's trace is **deep and branching**, and an agent's is **variable**: the same question can produce three spans or thirty. For an agent, the span tree *is* the trajectory you learned to score in [Chapter 5](#llmops-agent-eval). If you can't reconstruct it from production traces, you can't evaluate production behaviour.

Here is one Pulse Agent turn: a customer asks to dispute a duplicate hotel charge.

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

*Read it top to bottom as the agent's story: plan, look, choose, check policy, act with approval, answer. The durations and token counts on each span are what turn "it's slow" into "the third model call reads 6,900 tokens".*

Four design rules make a span tree like this useful.

**1. One span per meaningful step, named for the operation.** `gen_ai.operation.name` takes values such as `chat`, `embeddings`, `execute_tool` and `invoke_agent`, and span names combine the operation with the model or tool, for example `chat gpt-5.6-terra` (check the new repository for the exact naming guidance). A reader should see what happened, not `HttpClient.SendAsync` five times.

**2. Parent the spans correctly.** Model and tool calls inside an agent run are children of its `invoke_agent` span. Instrumented frameworks (Microsoft Agent Framework, LangGraph, the OpenAI Agents SDK) carry the context onto background tasks for you; hand-written loops must pass it explicitly, or the tree falls apart into fragments.

**3. Put numbers on spans, not content.** Token counts, models, finish reasons, chunk and row counts, tool names, guardrail verdicts and prompt versions are safe and useful. Prompt, completion, tool-argument and chunk text are not, by default.

**4. Record the decision, not just the call.** You often can't see a model's reasoning, but you can record what it decided: which tool, which of how many candidate cards, whether the arguments passed schema validation, and whether a human approved. Those are the fields [Chapter 5](#llmops-agent-eval)'s trajectory metrics need.

The sequence view shows how the spans relate to the calls across process boundaries:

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

*The gateway sees every model call and every token count. The app sees the turn. You need both, joined by the same trace ID.*

> **Aha!** Agent traces are irregular by design. "p95 duration of /chat" averages a two-span turn with a thirty-span turn. Bucket agent latency by **model calls per turn** and **tool calls per turn** first, then look at duration within each bucket.

> **Boundary check:** a span tree shows what the code did and how long it took. It can't show *why* the model chose a tool, and it can't tell you the answer was right. Pair trajectories with the evaluators from [Chapter 5](#llmops-agent-eval); a beautiful tree of a wrong action is still a wrong action.

**Edge cases and exceptions:**

- **Broken parenting in background work.** A tool call started on a thread pool without the current context becomes a new root trace. The symptom is a flood of one-span traces named `execute_tool`. Fix it by passing the context explicitly or using an instrumented framework.
- **Retries inside the SDK.** An SDK that retries a 429 internally may show one span lasting four seconds. Either instrument the retries as child spans or record a retry count attribute, or you'll blame the model for time spent waiting.
- **Very long agent runs.** A thirty-step run can exceed a backend's span-count or payload limits per trace. Keep attributes small and numeric so the whole tree survives.

> **Mini-challenge:** Pulse Agent's p95 turn duration jumps from 8 s to 14 s after a release, but p95 duration *per model call* is unchanged. What do you look at next?

<details><summary>Answer</summary>

The number of model and tool calls per turn. If per-call latency is flat and turns are slower, turns have more steps: the agent is looping, re-checking or calling an extra tool. Bucket turns by call count and compare the distribution before and after the release, then read a few of the long trees.

</details>

#### Streaming changes when a span ends

A streamed call has three moments: request sent, **first token** and **last token**. End the span at the last token, and put TTFT on it as an attribute (FinPulse uses `pulse.ttft_ms`) and in a histogram metric for percentiles.

Streaming has a trap: on a client disconnect, some instrumentations end the span early with no error, so abandoned answers look fast and successful. Record the outcome (`completed`, `client_disconnected`, `content_filtered`, `error`) as an attribute; disconnects are also implicit feedback.

> **Mini-challenge:** after a release, p95 end-to-end latency for Pulse Assist *falls* by 30%, and nobody changed the model or prompt. What should you check before celebrating?

<details><summary>Answer</summary>

The `pulse.stream.outcome` mix. If more users are disconnecting mid-stream (for example because TTFT got worse and they gave up), their spans end early and drag the latency down. A falling end-to-end time with a rising `client_disconnected` share is a regression wearing a disguise.

</details>

#### Agents across process boundaries

Crossing a queue or a separately hosted tool is ordinary context propagation, covered in [Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus). The extra rule for multi-agent systems: **each agent invocation gets its own `invoke_agent` span** with `gen_ai.agent.name`, or a handoff from triage to disputes looks like one long, confused run.

### OpenTelemetry GenAI semantic conventions

**In plain English:** **semantic conventions** are a shared vocabulary: an agreement that "the model you asked for" is always called `gen_ai.request.model`, and "the tokens you sent" are always `gen_ai.usage.input_tokens`, no matter which SDK or framework produced the span. Without them, every library invents its own names, and your queries become a pile of `coalesce()` calls across five spellings of "prompt tokens".

**The everyday analogy:** airport codes. Every airline could call Frankfurt something different on its own systems, but they all agree on FRA, so a bag tag printed in Mumbai is read correctly in Chicago. The GenAI conventions are FRA for LLM telemetry.

Where the analogy breaks: airport codes almost never change. The GenAI conventions are still in Development and have already renamed core attributes, so you have to plan for the code changing under you.

#### Where they live now, and what that means

As of December 2026, the GenAI conventions live in their own repository, **`open-telemetry/semantic-conventions-genai`**. The opentelemetry.io registry shows every `gen_ai.*` attribute as **"Deprecated (moved)"**: the definitions have moved house, not been abandoned. Third-party write-ups date the move to semconv v1.42.0 in mid-2026; that isn't confirmed officially, so check the repository's history if the date matters.

Their status is **Development**. That has practical consequences:

- **Names can still change.** They already have: `gen_ai.system` became `gen_ai.provider.name`, and `gen_ai.usage.prompt_tokens` became `gen_ai.usage.input_tokens` (with `output_tokens` alongside).
- **Libraries lag or lead.** One SDK may emit old names, another new, a framework both.
- **Opt-in switches may exist.** Older guidance mentions `OTEL_SEMCONV_STABILITY_OPT_IN=gen_ai_latest_experimental`; whether it still applies after the move is unconfirmed, so check your instrumentation's docs.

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

Two of those deserve a second look.

**`gen_ai.response.model` versus `gen_ai.request.model`** is your early-warning system for silent model changes, the month-4 crisis in [Chapter 6](#llmops-cicd-gates). If you route through the Foundry model router, or if a deployment is auto-upgraded, the response model tells you what really answered. A KQL alert on "response model not in the approved list" costs nothing and would have caught month 4 in minutes.

**`gen_ai.response.finish_reasons`** catches truncation. When an answer stops because it hit `max_output_tokens`, the user sees a sentence that ends mid-thought, and the request is a 200. A rising `length` rate after a prompt change is a classic regression.

#### Metrics: use them, but don't hard-code their names yet

Older versions of the conventions define **`gen_ai.client.token.usage`** and **`gen_ai.client.operation.duration`** histograms, and many instrumentations emit them. They **haven't been re-confirmed in the new repository**, so FinPulse treats them as "verify before alerting":

- Build dashboards from **span attributes** first, metrics second.
- Keep alert queries in one place, so a rename is a one-line change.
- Emit your own metrics, in your own namespace, for TTFT, TPOT, guardrail verdicts and evaluation scores.

#### Your own attributes: a namespace you control

Never invent new `gen_ai.*` names. If the conventions later define the same concept differently, you'll have a collision you can't fix in old data. FinPulse uses a `pulse.*` namespace for everything that's theirs:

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

> **Watch out!** Don't put a raw customer ID, email address or account number on spans "for joining". Use the conversation ID and, if you need per-customer analysis, a salted hash that only a controlled service can reverse. Telemetry stores are read by far more people than your customer database, and they're usually retained by different rules.

> **Interview tip:** asked "what would you put on an LLM span?", answer in three groups: the **conventions** (operation, provider, models, tokens, finish reason, conversation, agent and tool), **your own namespace** (prompt version, TTFT, retrieval scores, guardrail verdicts) and the **deliberate absences** (no prompt or completion text). The third group shows you've run this in a regulated company.

#### Worked example: the rename that halved the token chart

In month 4, one Python service upgraded its instrumentation and started writing `gen_ai.usage.input_tokens`, while the .NET tool service still wrote `gen_ai.usage.prompt_tokens`. A workbook tile summing only the old name showed input tokens falling by 46% overnight (illustrative), and someone briefly celebrated the "efficiency gain". The normalising query later in this chapter, with `coalesce()` over both names, put the line back where it belonged.

> **Boundary check:** conventions give you consistent names, not consistent meaning. Two SDKs can both write `gen_ai.usage.output_tokens` and disagree on whether reasoning tokens are included. Check what each library counts before you compare numbers across services.

**Edge cases and exceptions:**

- **Duplicate spans from double instrumentation.** A framework's built-in instrumentation plus your own wrapper can produce two `chat` spans per call and double every token total. Pick one source per call and assert it in a test.
- **Provider values from gateways.** A call through APIM may be labelled with the gateway's provider value or the backend's, depending on the library. Decide which you want, and normalise in the query.

> **Mini-challenge:** a teammate wants to add `gen_ai.pulse.ttft_ms` "so it sits with the other GenAI attributes". What do you say?

<details><summary>Answer</summary>

No: never invent names under `gen_ai.*`. If the conventions later define a TTFT attribute with a different unit or meaning, you'll have a collision you can't clean up in old data. Use `pulse.ttft_ms`, in the namespace FinPulse owns.

</details>

### The Microsoft OpenTelemetry Distro vs the Azure Monitor Distro

**In plain English:** a **distro** is the OpenTelemetry SDK plus a sensible bundle: exporters, common instrumentations, resource detection, and defaults for sampling and batching.

Until 2026, the Azure answer was the **Azure Monitor OpenTelemetry Distro**: `Azure.Monitor.OpenTelemetry.AspNetCore` for .NET, `azure-monitor-opentelemetry` for Python, `@azure/monitor-opentelemetry` for Node.js, and the Java agent. It exports to Application Insights.

As of the September 2026 update to Microsoft Learn, Microsoft **steers new .NET, Node.js and Python apps to a new Microsoft OpenTelemetry Distro**:

| | Microsoft OpenTelemetry Distro | Azure Monitor OpenTelemetry Distro |
|---|---|---|
| Packages | `Microsoft.OpenTelemetry` (.NET), `@microsoft/opentelemetry` (Node.js 22 or later), `microsoft-opentelemetry` (Python 3.10 or later) | `Azure.Monitor.OpenTelemetry.AspNetCore`, `azure-monitor-opentelemetry`, `@azure/monitor-opentelemetry`, Java agent |
| Who it's for | New .NET, Node.js and Python apps | Existing apps, and **all Java apps** (agent 3.7.9) |
| Export targets | Azure Monitor, **any OTLP endpoint**, or Microsoft Agent 365 | Azure Monitor |
| Existing users | Not required | "No action needed" per Learn |
| Status | The Learn page shows no preview banner; GA status not confirmed, so check the current docs | Established |

For an LLM platform the practical difference is **export flexibility**: FinPulse wants traces in Application Insights and the option to route a copy through a redacting OpenTelemetry Collector.

**The everyday analogy:** buying a car with the factory options pack rather than fitting the parts yourself. Both get you a car; the pack is tested together and comes with a warranty. Where the analogy breaks: you can't fit a second options pack to the same car. Two distros, or a distro plus the classic SDK, in one process fight over the same hooks.

Related changes you'll trip over in the same migration:

- **Direct OTLP ingestion into Azure Monitor** through the OpenTelemetry Collector has been GA since June 2026. You can send OTLP from a Collector straight to Azure Monitor without the Azure-specific exporter.
- **Application Insights .NET SDK 3.x** (announced February 2026) is OpenTelemetry-based and keeps `TelemetryClient` for teams with lots of classic code. **Don't combine it with a distro** in the same app.
- **Python OpenCensus is retired.** Move to the Microsoft distro.
- **Classic (non-workspace) Application Insights resources** were retired in February 2024. `appi-finpulse` is workspace-based, which matters later: its data lives in a Log Analytics workspace, where table plans and data collection rule transformations apply.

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

*Whichever distro you pick, the redaction processor is not optional. It's the one box every path goes through.*

#### Worked example: FinPulse's four services

| Service | Language and state | Choice |
|---|---|---|
| Pulse Assist API | Python, built in month 1 on the Azure Monitor Distro | Keep it; no action needed |
| Drift and evaluation workers | Python, new in month 5 | Microsoft OpenTelemetry Distro |
| Tool service | .NET, classic SDK 2.x with lots of `TelemetryClient` calls | Application Insights SDK 3.x, no distro alongside |
| Card ledger adapter | Java | Azure Monitor Distro, Java agent |

Four services, three different set-ups, one store, and the same redaction rules in each.

> **Boundary check:** a distro's defaults are not your policy. The .NET Azure Monitor Distro, for example, defaults to rate-limited sampling of 5 traces per second, which on a busy assistant keeps only a small fraction of turns. Decide sampling deliberately (and keep the interesting traces with tail sampling) rather than inheriting it.

### Foundry tracing into Application Insights

**In plain English:** Foundry tracing is the same OpenTelemetry data seen through an AI lens. Connect `appi-finpulse` to the `finpulse-prod` project, and agent runs appear in the Foundry portal as threads with model and tool calls laid out as a tree, while the same spans stay queryable with KQL.

Foundry tracing supports **LangChain, LangGraph, the OpenAI Agents SDK and Microsoft Agent Framework**, alongside Foundry Agent Service's own agents. For hand-written code, you use the Azure AI or OpenAI instrumentation libraries, or emit GenAI spans yourself.

Two consequences shape FinPulse's design:

- **One store, two audiences.** Engineers debug a conversation in Foundry; SRE asks fleet-wide questions in KQL. Redaction and access control must satisfy both, and they apply to the store, not the view.
- **Evaluation results land next to traces.** Foundry's continuous evaluation writes its results where they can be correlated with the traces they scored, so "which spans got a groundedness score below 3?" is a query, not a project.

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

*Three producers of telemetry (the app, the agent service and the gateway), one store, two ways to read it. The Collector is in the path only for the app FinPulse controls fully.*

**The everyday analogy:** one CCTV recording, two monitors. Security watches the whole car park; a store manager rewinds one customer's visit. Where the analogy breaks: deleting a clip from one monitor deletes it from both, and so does redacting it. Controls belong on the recording, not the screen.

> **Boundary check:** spans that Foundry Agent Service sends straight to Application Insights skip FinPulse's Collector, so the second redaction pass never sees them. For that path, the in-process controls (content capture off) and the workspace transformation are the only layers. Count your layers per path, not per platform.

> **Watch out!** Agents-playground evaluations in Foundry are **on by default and billed**. That's fine for development projects. For `finpulse-prod`, decide deliberately what runs, on what sample, and who pays for it.

### Content capture vs PII: redact before export

**In plain English:** your instrumentation can copy every prompt and answer into your monitoring system. For a bank, that means copying customers' card numbers and personal details into a store many more people can read. So you don't, by default, and you clean anything that slips through before it leaves the process.

**The everyday analogy:** CCTV in a bank branch. The cameras record the queue, the doors and the counters, never the PIN pad. If you want to know why a customer waited 20 minutes, the queue footage is enough. Where the analogy breaks: a camera can't accidentally film the PIN pad because someone flipped a debug switch. Telemetry can, which is why the rules below are enforced by code, not by a sign on the wall.

Most GenAI instrumentations can record **message content** (prompts, completions, tool arguments and results). It's off by default and switched on by a setting whose name varies by library (variants include `AZURE_TRACING_GEN_AI_CONTENT_RECORDING_ENABLED` and `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT`; shape only, check your instrumentation's docs).

That switch is exactly what Kedar flipped in month 3. The month-5 design treats content capture as what it is: **copying customer data into a second system with different access, retention and residency rules.**

#### The four rules

1. **Off by default, everywhere, enforced.** The production configuration has content capture off, and a policy check fails the deployment if the flag is set. Not a convention: a check.
2. **Redact in process, before export.** Otherwise the raw data has already crossed a network and sat in a buffer.
3. **Defence in depth.** A second pass in the Collector, and a **data collection rule (DCR) transformation** on the workspace as the last line.
4. **A separate path for real content.** A sampled, consented, short-retention "content vault" with just-in-time access via PIM.

#### What to record instead of content

You can debug most problems without the text. FinPulse records **sizes and counts** (tokens, messages, chunks, argument bytes), **fingerprints** (a salted hash of the normalised prompt), **IDs of things it owns** (hashed chunk IDs, document and prompt versions, tool names), **verdicts** (guardrails, schema validation, evaluation scores) and the **topic cluster** a query fell into. For the rare investigation that needs words, a support engineer requests vault access for one conversation, with a reason and an expiry.

#### Redaction patterns that matter for a fintech

| Pattern | Detection | Action |
|---|---|---|
| Card numbers (PAN) | 13 to 19 digits with optional spaces or dashes **and** a passing Luhn check | Mask to the last four digits |
| Bank account and routing numbers | Format rules per country; routing number checksum in the US | Mask fully |
| Social Security numbers | Format plus known invalid ranges | Mask fully |
| Email addresses and phone numbers | Regular expressions | Replace with a type token |
| Names and addresses in free text | Azure AI Language PII detection, in an async path | Replace with a type token |
| Secrets and tokens | Known key formats, high-entropy strings | Drop the attribute |

Regular expressions are fast enough for the in-process processor. Model-based PII detection (Azure AI Language) catches more in free text but adds a network call, so FinPulse uses it on the content vault's ingestion path. The request-side guard is in [Guard 3: redact private data with Azure AI Language](#azure-production/h-guard-3-redact-private-data-with-azure-ai-language).

> **Aha!** The Luhn check makes a PAN detector usable. Financial telemetry is full of 16-digit transaction and reference numbers; only about one random 16-digit string in ten passes Luhn, while real card numbers always do.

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

*Two paths. Almost everything takes the top one and never carries content. The vault path is narrow, sampled and short-lived.*

#### Worked example: one attribute through every layer

Suppose a hand-written log line slips through review, putting a tool's error text on a span: `"Card 4111 1111 1111 1111 declined; ref 5500 0000 0000 0005 4"`.

| Layer | What it does | Result |
|---|---|---|
| In-process processor | PAN regex finds two digit runs; Luhn passes on the first, fails on the 17-digit reference | `"Card [PAN ****1111] declined; ref 5500 0000 0000 0005 4"` |
| Collector redaction | Coarse digit-run pattern on any value | Masks the reference too: safe, less readable |
| Workspace transformation | Coarse digit-run mask on properties | Nothing left to mask |
| Hourly canary query | Looks for any long digit run | Returns zero rows |

The in-process layer kept the reference readable for support. The coarse layers would have caught the card number even if the first layer had a bug. That's defence in depth doing its job. (The card number above is a standard test number, not a real one.)

> **Boundary check:** pattern-based redaction only catches what has a pattern. A customer who types their card number as words, splits it across two messages, or includes a name and address in free text will beat the regex. The vault, short retention and narrow access are what make the residual risk acceptable.

**Edge cases and exceptions:**

- **Exception messages.** Parsers often put the whole failing payload in the exception text, which is how 61 of the 2,317 hits got in. Scrub exception events, not just span attributes.
- **Hashes of small spaces.** A salted hash of a card's last four digits is guessable in 10,000 tries. Hash only values with enough possibilities, and keep the salt in Key Vault.
- **Masking too eagerly.** Masking every 16-digit number hides transaction references support needs. That's why the first layer uses Luhn and the coarse layers sit behind it.

> **Mini-challenge:** spot the leak. A team removes `gen_ai.input.messages` and `gen_ai.output.messages` by name, masks card numbers in every string attribute, and adds `pulse.retrieval.chunk_text` "for debugging retrieval". What's wrong?

<details><summary>Answer</summary>

Retrieved chunks can contain customer data (statements, uploaded documents, previous messages), and `pulse.retrieval.chunk_text` isn't on the content-key list, so only the PAN regex protects it. Names, addresses and account details sail through. Record hashed chunk IDs and scores instead, and keep any chunk text in the vault for sampled turns.

</details>

#### Retention and table plans

Application Insights data lives in Log Analytics tables, and each table has a **plan**: Analytics (the default, full KQL and alerts), Basic (30 days interactive retention, billed on ingestion plus queries) and **Auxiliary / Lake** (the portal's current label; the REST value is `Auxiliary`). Two facts matter for LLM telemetry:

- **Moving a table to Auxiliary / Lake stops its alerts.** Don't move the table your quality or PII alerts query.
- **You can switch a table's plan only once a week.** Decide deliberately.

FinPulse keeps spans and metrics in Analytics for 30 days, the content vault at 14 days, and aggregated daily quality and drift summaries for two years for audit (which [Chapter 10](#llmops-governance) needs).

> **Boundary check:** retention limits how long data exists in the workspace, not where else it went. The month-5 incident's forgotten export to a storage account kept spans long after the workspace would have dropped them. Every export, data collection rule and diagnostic setting is part of the retention story; list them, and give each an owner.

### Latency anatomy: TTFT, TPOT and token burn

**In plain English:** a streamed answer has two speeds: how long until the first word appears, and how fast the words arrive after that. Users mostly judge the first, so you measure both separately instead of one total.

**The everyday analogy:** picture a restaurant. **TTFT** is the wait between ordering and the first dish; **TPOT** is the pace of the courses after it. Diners judge a restaurant mostly on the first wait, and so do users of a chat interface. Where the analogy breaks: a kitchen can bring bread while you wait. A chat bubble can only show a spinner, so every second of TTFT is felt in full.

The definitions, for one streamed model call:

- **TTFT** (time to first token) = time the first output token arrives − time the request was sent.
- **TPOT** (time per output token) = (time the last token arrives − time the first token arrives) ÷ (output tokens − 1).
- **End-to-end** = TTFT + TPOT × (output tokens − 1).
- **Output throughput** per call = 1 ÷ TPOT, in tokens per second.

TPOT divides by output tokens minus one because the first token's time is already in TTFT. Some tools call it inter-token latency (ITL).

**What drives TTFT.** Everything before the model emits its first token:

- your own pre-processing: guardrails, retrieval, prompt assembly;
- the gateway;
- **queueing and retries** at the model endpoint;
- **prefill**, which is the model reading the whole prompt. Prefill time grows with input tokens. Prompt caching (covered in [Chapter 9](#llmops-finops)) cuts it for repeated prefixes.
- for reasoning models, **reasoning time** before the visible answer starts.

**What drives TPOT.** The model's decode speed on that deployment, contention on shared capacity, and the size of the model. You control it mostly by choice of model and deployment type.

Here is month 5's TTFT decomposed, before and after, for a median Pulse Assist turn:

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

*Two causes, both invisible to an end-to-end metric: queueing behind a TPM limit, and prefill on a prompt that had grown by about 7,000 tokens.*

The fix: retrieval back to 6 chunks with a reranker (see the RAG track's [hybrid search and reranking](#rag-hybrid-rerank) chapter), a cacheable stable prompt prefix, and peak traffic moved to a deployment with headroom. Median TTFT returned to 1.0 second.

> **Boundary check:** TTFT and TPOT describe streamed calls. For non-streamed calls (batch summaries, back-office agents) only end-to-end latency exists, and for a multi-call agent turn, the *turn's* time to first visible token is what users feel, not any single call's TTFT. Measure TTFT at the edge the user sees, as well as per model call.

**Edge cases and exceptions:**

- **Reasoning models that stream nothing for a while.** Reasoning happens before the first visible token, so TTFT rises with reasoning effort. Record the effort level, and consider streaming a status message so the bubble isn't blank.
- **Content filtering on the output stream.** Filters can hold back or cut a stream. An answer stopped by a filter has a misleadingly short end-to-end time; tag it with its outcome and exclude it from TPOT.
- **Very short answers.** With one or two output tokens, TPOT divides by almost nothing and becomes noise. The code below floors the token count; dashboards should also exclude answers under about 10 tokens from TPOT percentiles.

> **Mini-challenge:** after a reranker is added, TTFT p50 rises from 1.0 s to 1.3 s and TPOT is unchanged. Retrieval spans show the reranker takes 250 ms. Is anything else wrong?

<details><summary>Answer</summary>

Probably not. 1.0 + 0.25 is 1.25 s, so the reranker accounts for almost all of the rise; the remaining 50 ms is within normal variation. It's a deliberate trade: slower start, better context. Check that the reranker's gain shows up in online Relevance, or you've paid 250 ms for nothing.

</details>

#### Token burn rate

**Token burn rate** is tokens consumed per unit of time, usually per minute, sliced by the dimensions you can act on: tenant, feature, prompt version and model. Multiply by price and you have **cost burn rate**, dollars per minute.

It matters for telemetry, not just finance, because burn rate is often the *first* symptom of a behavioural bug: a retry loop, an agent stuck on one tool, doubled context, a scraping tenant. The month-7 $120K weekend in [Chapter 9](#llmops-finops) is a burn-rate alert that didn't exist; this chapter builds the measurement, Chapter 9 the budgets and limits.

The cleanest source is the **gateway**: APIM's `llm-emit-token-metric` policy emits token metrics for every call with up to **five custom dimensions** (FinPulse uses tenant subscription, feature, prompt version, tenant tier and deployment), complete even for paths nobody instrumented.

> **Boundary check:** gateway token metrics see every call through the gateway, and nothing that bypasses it. A team calling the model endpoint directly with its own identity is invisible to burn-rate alerts. Block direct access to the model endpoint from workloads (network rules plus role assignments), so the gateway really is the only path.

### Online evaluation: grading a sample of live traffic

Offline evaluation answers "is this version good on the questions we know?". It can't answer "is production good on what users ask this week?". The travel card proved the gap.

**In plain English:** **online evaluation** runs evaluators asynchronously on a **sample of real turns** after the answer is delivered. Foundry calls this **continuous evaluation**, and also offers **scheduled evaluation**, **scheduled red teaming** ([Chapter 8](#llmops-guardrails)) and **Azure Monitor alerts** on the results.

**The everyday analogy:** think of a restaurant inspector who eats a random selection of meals each day. She doesn't slow the kitchen, but she'll notice the new fish dish is undercooked even though the chef's tasting menu, your golden set, never included it.
Where the analogy breaks: the inspector's palate is trusted. Your inspector is a judge model, and it's only worth listening to once it's calibrated against people ([Chapter 4](#llmops-llm-judge)).

#### What to sample, and how

A flat random sample is fair but wasteful: most turns are fine, and the ones you most want to grade are rare. FinPulse uses **stratified sampling**:

| Stratum | Sample rate | Why |
|---|---|---|
| All turns, baseline | About 400 turns a day (well under 1% of traffic), drawn uniformly | An unbiased estimate of overall quality |
| Turns with thumbs-down, regenerate or rephrase | 50% | These are the likely failures; grade them to learn why |
| Turns flagged by a guardrail | 100% | Every safety event gets a second look |
| Turns in a new or unassigned topic cluster | 20% | Drift: you have no golden data here yet |
| Turns from a new prompt or model version, first 7 days | 10% | Post-release verification of [Chapter 6](#llmops-cicd-gates)'s canary |

Because the strata are sampled at different rates, you **weight** results by the inverse of the sampling rate when estimating population quality. Otherwise the oversampled thumbs-down turns drag the average down and you'll chase a regression that isn't there.

#### Worked example: why the weights matter

One illustrative day, two strata only, to keep the arithmetic visible:

| Stratum | Turns that day | Sample rate | Graded | Pass rate (score 4 or above) | Weight per graded turn |
|---|---|---|---|---|---|
| Baseline | 200,000 | 0.2% | 400 | 93% | 500 |
| Thumbs-down and regenerate | 2,000 | 50% | 1,000 | 60% | 2 |

- **Unweighted** pass rate over 1,400 graded turns: (372 + 600) / 1,400 = **69%**. That looks like a disaster.
- **Weighted** pass rate: (372 × 500 + 600 × 2) / (400 × 500 + 1,000 × 2) = 187,200 / 202,000 = **92.7%**.

The weighted number is the honest estimate for the whole day's traffic, and it's above the 90% gate. The unweighted one mostly describes the turns you chose *because* they looked bad. Same data, opposite conclusions.

> **Boundary check:** weights correct for *how* you sampled, not for what the judge can't see. If a stratum's turns lack retrieved context, Groundedness can't be scored for them at all, and the weighted mean quietly describes only the turns that had context. Report coverage (graded turns with all required inputs) beside every online score.

**Edge cases and exceptions:**

- **Turns in more than one stratum.** A thumbs-down turn in a new cluster qualifies twice. Assign each turn to one stratum by priority, or its weight is counted twice.
- **Evaluation lag.** Scores land minutes to hours after the answer. Alerts must evaluate complete windows, or every morning's partial window looks like a drop.
- **Consent and data handling.** Sending live turns to a judge is processing customer data. The judge deployment sits under the same controls as the answering model, and the vault holds only redacted context.

> **Mini-challenge:** someone proposes dropping the baseline stratum "because the targeted strata find more failures". What do you lose?

<details><summary>Answer</summary>

The only unbiased estimate of overall quality. Targeted strata are chosen because they look bad, so their scores can't tell you whether production as a whole is above the gate, or whether a release made typical answers worse. Keep a uniform baseline, even a small one, and use the targeted strata to learn *why* things fail.

</details>

#### Which evaluators

FinPulse runs the same evaluator family online that it uses offline, so the numbers are comparable:

- **Groundedness** and **Relevance** for Pulse Assist (the RAG triad from [Chapter 3](#llmops-rag-eval)); **Retrieval** where the retrieved context is captured as hashed IDs plus a scored, redacted snippet in the vault.
- **Intent Resolution** (preview) and **Task Adherence** (preview) for Pulse Agent, plus **Tool Call Accuracy**.
- Risk and safety evaluators such as **Indirect Attack (XPIA)**, **Sensitive Data Leakage** and **Prohibited Actions** on the guardrail-flagged stratum.

Judge evaluators run on a **different model family** from the answering model, with the calibrated rubrics from [Chapter 4](#llmops-llm-judge) (kappa 0.72 against compliance reviewers). An uncalibrated judge online is worse than none: confident numbers that drift for reasons of their own.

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

*The evaluator never runs on the request path. Its output is a metric with a trace ID, and its failures feed the golden set.*

The last arrow matters most: every low-scoring turn is a **candidate golden case**. **Lata Inamdar**, the evaluation lead, reviews a weekly queue of them, has annotators label the best, and promotes them into `pulse-golden-v4`. That's the feedback flywheel from the [FinPulse story](#llmops-story).

### Implicit feedback: what users do, not what they click

**In plain English:** few people click thumbs up or down, but almost everyone *does* something after an answer: copies it, asks again, gives up or asks for a human. Those actions are feedback too, and they exist for nearly every turn.

**The everyday analogy:** a shop that never hands out surveys but watches the till. Items returned, customers who walk out of the queue, people asking a member of staff the same question twice. Where the analogy breaks: a returned item is unambiguous. A copy might mean "useful" or "I'm pasting this into a complaint", so each signal only means something in aggregate and in context.

Explicit feedback is honest but sparse (about 3% of FinPulse turns get a thumb) and biased: angry users click more, and some click thumbs-down on a correct answer they dislike. **Implicit feedback** is what users *do* next, and it exists for nearly every turn:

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

None of these is proof alone, so FinPulse combines them into a **frustration rate** (defined in the next section) and uses it to *trigger* online evaluation, not as a quality score.

Every signal must carry the **conversation ID** and the **response ID** (or the trace ID of the turn), so it joins to the span tree. Without that join, you know users are unhappy but not with what.

> **Boundary check:** implicit signals measure *reaction*, not *correctness*. A customer told, correctly, that a fee can't be waived may rephrase, regenerate and escalate. That's label P1 in the triage rubric below: real frustration, no model defect. Use the signals to choose what to grade, never as the grade.

**Edge cases and exceptions:**

- **UI changes move the baseline.** Moving or restyling the regenerate button changes its click rate overnight. Annotate UI releases on feedback charts.
- **Bots and integrations.** A business tenant's integration never clicks anything, so its frustration rate is always zero. Exclude non-interactive channels from frustration rates.
- **Rephrase false positives.** "And for the Gold card?" is a follow-up, not a rephrase, yet it's highly similar. Require similarity above a threshold *and* no new entity before counting a rephrase.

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

*Five recorded signals in one minute, every one of them in the database, none of them on a dashboard.*

> **Mini-challenge:** a new prompt version raises the copy rate from 9% to 14% and also raises the rephrase rate from 5% to 8%. Is it better or worse?
>
> <details><summary>Answer</summary>
>
> You can't tell from the rates alone, and that's the point. One plausible story: the new prompt produces answers with copyable account steps (more copies) but misreads some intents (more rephrases). Break both rates down by topic cluster. If the rephrases concentrate in one cluster, it's a targeted regression you can fix while keeping the gain. Then confirm with online evaluation on the rephrased stratum: implicit signals tell you *where* to look, evaluators tell you *what* is wrong.
>
> </details>

### Drift: when the world moves under the model

**In plain English:** drift means the world your system sees has changed: new kinds of questions, or questions the knowledge base no longer matches. You can't see it in any single conversation, only by comparing this week's traffic with a stable baseline.

**The everyday analogy:** a corner shop after a new housing estate opens nearby. Nobody announces it, but the till slowly fills with nappies and baby food the shop barely stocks. A shopkeeper who compares this month's sales mix with last quarter's notices before the empty shelves cause complaints. Where the analogy breaks: the shopkeeper can see the new customers. FinPulse sees only vectors and scores, so it needs statistics to notice the new estate.

**Drift** is a change in the distribution of something your system depends on. LLM applications have several kinds:

- **Query drift.** Users ask about new things, in new ways or at new lengths.
- **Retrieval drift.** Questions stop matching the knowledge base.
- **Output drift.** Answers change length, refuse more, cite less or truncate more.
- **Concept drift.** The right answer changes while the question doesn't: month 1's stale fee policy from [Chapter 3](#llmops-rag-eval).
- **Model drift.** The model behind a deployment changes: pinned and gated in [Chapter 6](#llmops-cicd-gates), detected by `gen_ai.response.model`.

The first three are detected statistically, with two complementary measures.

#### Embedding centroid distance: has the average question moved?

Every query is already embedded for retrieval. Average a **baseline window**'s query embeddings (say, four weeks) component by component to get its **centroid**, the "typical question"; do the same for the **current window** (say, seven days), and measure the **cosine distance** between them:

- cosine similarity = (c_baseline · c_current) ÷ (‖c_baseline‖ × ‖c_current‖)
- cosine distance = 1 − cosine similarity

If the mix of questions is stable, the two centroids almost coincide; if a new topic takes a large share, it pulls the current centroid towards itself. Like a city's centre of population, the centroid shifts when a new suburb fills up, even though most people haven't moved. And like it, **a centroid can hide change**: if equal groups move east and west, the centre stays put. Centroid distance is a *first alarm*, never the only one.

#### PSI: has the shape of a distribution changed?

The **population stability index** comes from credit-risk scorecards. Bin a quantity, compare each bin's share in the baseline (expected, e) and the current window (actual, a), and sum:

PSI = Σ over bins of (a_i − e_i) × ln(a_i ÷ e_i)

Each term is positive whenever the shares differ, in either direction, so changes don't cancel out. The common industry rules of thumb are:

- **PSI under 0.1:** no meaningful change.
- **PSI from 0.1 to 0.25:** moderate change, investigate.
- **PSI over 0.25:** significant change, act.

Those bands are conventions, not laws of nature. Treat them as starting points and calibrate on your own data (the next section shows how).

For LLM telemetry, FinPulse computes PSI on two quantities:

- **Top-1 retrieval similarity score.** It's a scalar per query, cheap to record (`pulse.retrieval.top1_score`), and directly tells you whether the knowledge base still matches the questions.
- **Topic-cluster share.** Cluster the baseline's query embeddings into k topics (FinPulse uses 5) plus an "unassigned" bucket for far-away queries, assign current queries to the nearest cluster, and compute PSI over the shares. It catches opposite moves the centroid misses, and the unassigned share is the best new-topic alarm you'll find.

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

*Three numbers a day, computed from data the system already produces. None of them needs to store a single query's text.*

> **Watch out!** Don't compute drift on embeddings from a model you've just upgraded. A new embedding model puts every query in a different space, so the centroid "moves" even if users haven't changed at all. Re-baseline whenever the embedding model or its version changes, and record the embedding model on every drift metric.

> **Boundary check:** drift detection tells you the inputs changed, not that quality fell. A seasonal rise in travel questions in summer is drift, and if the travel documents are indexed, it's harmless. Treat a drift alarm as "raise the evaluation sample on this cluster", and let the evaluators decide whether anything is wrong.

**Edge cases and exceptions:**

- **Gradual drift.** A topic that grows by half a point a week never trips a weekly alarm against a rolling baseline that moves with it. Keep one fixed reference baseline (re-set deliberately, quarterly) alongside the rolling one.
- **Concept drift is invisible here.** When a fee changes but the questions don't, the query distribution is perfectly stable. That's month 1's failure, caught by document versions and qrels ([Chapter 3](#llmops-rag-eval)), not by PSI.
- **Language mix.** EU expansion will add queries in new languages, which shift both centroid and clusters. Track language as its own share, so a planned launch doesn't page anyone.

> **Mini-challenge:** the topic-mix PSI is 0.04, centroid distance is under its threshold, but retrieval-score PSI is 0.31. What changed?

<details><summary>Answer</summary>

The questions didn't change; the knowledge base's fit to them did. Likely causes: documents removed or failing ingestion, an index rebuilt with a different embedding model or chunking, or a retrieval configuration change. Check index document counts and recent ingestion runs before anything else.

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

*The earliest signals are statistical and vague; the most actionable are evaluator scores. You want at least one from the right half and one from the top half.*

## Boundaries, trade-offs and anti-patterns

### When to use it

- **GenAI span trees on every turn**, for every LLM feature, from day one. Without content they're cheap, and they're the only record of an agent's trajectory.
- **TTFT and TPOT as first-class SLIs** for streamed, user-facing experiences; end-to-end for batch and back-office calls.
- **Gateway token metrics** wherever apps or teams share model capacity: complete by construction.
- **Online evaluation on a stratified sample** once you have calibrated evaluators. Start at 1–2% baseline and grow the targeted strata.
- **Implicit feedback** for every chat surface, joined by conversation and response ID, used to *steer* online evaluation.
- **Drift detection** wherever traffic can change without a release: new products, seasons, campaigns, regulation, languages. In a fintech, that's everywhere.
- **The content vault** only where an investigation genuinely needs the words.

### When NOT to use it

- **Don't run an expensive synchronous judge on every live request.** It adds latency and roughly doubles the turn's token cost. Online evaluation is asynchronous and sampled; a blocking check on every response is a guardrail, and belongs in [Chapter 8](#llmops-guardrails).
- **Don't log prompts and completions by default**, not even "temporarily", not even "only in staging if staging has production data". A debug switch with no expiry is a policy decision made by accident.
- **Don't emit a span per token.** Some instrumentations can record streaming chunks as span events. At 300 tokens per answer and thousands of turns a minute, that's an expensive way to rebuild a number (TPOT) you can compute from three timestamps.
- **Don't alert on PSI from tiny windows.** On a Sunday night with 200 queries, PSI over 5 bins will wobble past 0.1 on noise alone. Set a minimum sample size per window and compare like with like (weekday to weekday).
- **Don't treat thumbs-down rate as a quality score.** It's biased, sparse and partly about policy, not answer quality. Use it to choose what to evaluate.
- **Don't build your own tracing UI.** Foundry's trace view and Application Insights' transaction search already render span trees. Spend the time on attributes and queries.
- **Don't run drift detection on a brand-new product with no stable baseline.** For the first few weeks, everything is drift. Use online evaluation and human review until traffic settles, then baseline.

> **Mini-challenge:** to debug a hard agent loop, Kedar asks to switch content capture on in production "for one hour". What's the safer way to get what he needs?

<details><summary>Answer</summary>

Don't flip the global switch. Use the content vault path: sampled, consented capture for the specific conversations or the one tenant involved, with 14-day retention and just-in-time access through PIM, and an expiry set when the request is approved. Most loops can also be diagnosed from the span tree alone: tool names, argument sizes, schema verdicts and call counts.

</details>

### Hard boundaries and limitations

- **The GenAI conventions are in Development.** Pin instrumentation versions, normalise old and new names in queries, and re-check the `semantic-conventions-genai` repository at every upgrade.
- **Metric names aren't confirmed in the new repository.** `gen_ai.client.token.usage` and `gen_ai.client.operation.duration` may be what your library emits today; don't make them the only source for a paging alert.
- **Sampling hides rare failures.** Trace sampling and evaluation sampling compound, so a 0.1% failure may never be graded. Keep 100% of errored, guardrail-flagged and negatively rated traces (tail-based sampling) and evaluate those strata at high rates.
- **Redaction is never perfect.** Regexes miss names in free text, numbers split across messages and numbers spelled out in words. Defence in depth, short retention and tight access make residual risk acceptable, not the regex.
- **Online evaluation needs context.** Groundedness needs the retrieved chunks; without them you're limited to reference-free evaluators. FinPulse keeps redacted chunks in the vault for sampled turns only.
- **Evaluator scores drift too.** Pin the judge's model version, recalibrate after any change, and annotate dashboards.
- **Centroid distance is blind to symmetric change** and very sensitive to the embedding model version. Pair it with topic-mix PSI, and re-baseline on any embedding change.
- **PSI depends on binning.** Fix bin edges from the baseline (quantiles work well), never recompute them on the current window, and floor empty bins (for example at 0.0001) so the logarithm stays finite.
- **Implicit signals are cultural and UI-dependent.** Moving the regenerate button changes the regenerate rate. Annotate UI releases on feedback dashboards.
- **Telemetry has its own residency and retention rules.** Region, table plans, exports and readers are all part of your data protection story; Prashant's "who can read this?" is the right first question.

> **Interview tip:** interviewers listen for whether you separate **the request path** (guardrails: fast, blocking) from **everything off it** (evaluation, drift and feedback analysis: slow, sampled, asynchronous). Mixing them gives you a system that's either unaffordable or unsafe.

## Metrics, datasets and thresholds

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

End-to-end *improved* slightly. TTFT got 3.8 times worse. Any dashboard that only showed end-to-end was guaranteed to miss it.

> **Boundary check:** the formula assumes one model call streamed straight to the user. Agent turns with several model calls, or a guardrail that buffers the output before releasing it, break the simple sum. Measure user-visible TTFT at the API edge as well as per call.

**Use percentiles per segment.** Report TTFT and TPOT at p50 and p95 by deployment, prompt version and feature; queueing and retries give TTFT a long tail that averages hide.

**Separate reasoning from waiting.** For reasoning models, TTFT includes reasoning time, so record the effort level as an attribute: a rise after raising `reasoning_effort` is a product decision, not an incident.

### Token burn rate, worked through

Pulse Assist at a weekday peak:

- 600 requests per minute.
- Mean input tokens per request: 2,900. Mean output tokens: 310.

Token burn rate:

- Input: 600 × 2,900 = 1,740,000 tokens per minute.
- Output: 600 × 310 = 186,000 tokens per minute.
- Total: **1,926,000 tokens per minute**.

Cost burn rate, using **illustrative** prices of $2.00 per million input tokens and $8.00 per million output tokens (not real list prices; check current pricing, and see [Tokens and cost engineering](#azure-tokens-cost) for how to read the price list):

- Input: 1.74 × $2.00 = $3.48 per minute.
- Output: 0.186 × $8.00 = $1.49 per minute.
- Total: about **$4.97 per minute**, or about **$298 per hour** at peak.

The alert FinPulse sets is relative, not absolute, because absolute thresholds go stale as traffic grows:

- **Page** when a tenant's or feature's burn rate is more than **3 times its same-hour baseline** (the median of the same hour on the previous four same weekdays) for 15 minutes.
- **Ticket** when the daily total is more than 1.5 times the trailing seven-day median.

That pair would have turned the month-7 $120K weekend into a Saturday-morning page. The budgets and hard limits are Chapter 9's job.

> **Boundary check:** a relative alert needs a baseline. A brand-new tenant, or a new feature with no history, has none, and `max_of(baselinePerMin, 1.0)` makes any traffic look like a huge ratio. Give new tenants a fixed absolute threshold for their first four weeks.

### How big must an online evaluation sample be?

Online evaluation reports a **pass rate**: the share of sampled turns scoring 4 or above on Groundedness (the gate from [Chapter 6](#llmops-cicd-gates) is at least 90%). How confident can you be in a daily number?

The standard error of a proportion p from n independent samples is √(p × (1 − p) ÷ n). The 95% margin is about 1.96 times that.

| Samples per day (n) | Pass rate (p) | Standard error | 95% margin |
|---|---|---|---|
| 100 | 0.90 | 0.030 | ± 5.9 points |
| 400 | 0.90 | 0.015 | ± 2.9 points |
| 1,600 | 0.90 | 0.0075 | ± 1.5 points |

With 400 baseline turns graded a day (the other strata add roughly another 1,000 targeted turns, which are weighted separately), a drop from 92% to 88% is at the edge of what one day can show. FinPulse alerts when the pass rate is below the gate for **two consecutive daily windows** of at least 400 samples, or on a seven-day rolling rate. That's about 0.2% of baseline traffic, so judge costs stay modest; quadrupling the sample halves the margin.

> **Mini-challenge:** Rohini asks whether FinPulse could grade 100 baseline turns a day instead of 400 to save judge spend. What happens to the alert?

<details><summary>Answer</summary>

The 95% margin on a 90% pass rate roughly doubles, from about ±3 to about ±6 points. A real drop from 92% to 88% would be indistinguishable from noise for several days. You could keep 100 a day only by alerting on a seven-day rolling rate, accepting slower detection. The table shows the trade; the choice is how fast you need to know.

</details>

### Frustration rate

FinPulse's composite implicit signal, per segment and day:

**Frustration rate** = (conversations with at least one of: thumbs-down, regenerate, rephrase within 60 seconds, abandonment after the answer, escalation within 24 hours) ÷ (all conversations in the segment).

Counting conversations, not events, stops one angry user who clicks regenerate five times from looking like five failures.

Worked example for the travel segment in month 5, week 3:

- Conversations: 8,400.
- Conversations with any frustration signal: 2,184.
- Frustration rate: 2,184 ÷ 8,400 = **26%**.
- Baseline across all segments over the previous month: **11%**.

A segment running at more than **twice the baseline** with at least 1,000 conversations raises the segment's online evaluation sample rate to 20% and opens a ticket for the segment owner. It's a trigger, not a verdict.

> **Boundary check:** the travel segment's 26% includes customers who were frustrated by correct answers they disliked, and customers who were simply slow to type their next question. The rate rises with real problems, but its absolute value means little; compare each segment with its own history.

### Centroid distance, worked through

Real embeddings have 1,536 or 3,072 dimensions, but the arithmetic is the same in three. Imagine a toy embedding where the three axes loosely mean "cards and disputes", "account access" and "travel".

Baseline window, four normalised query embeddings, all about cards and accounts. Their component-wise mean is the baseline centroid:

c_baseline ≈ (0.856, 0.475, 0.145)

Current window: two of the four queries are now about travel, pointing mostly along the third axis. The current centroid is:

c_current ≈ (0.572, 0.337, 0.518)

Cosine similarity:

- Dot product: 0.856 × 0.572 + 0.475 × 0.337 + 0.145 × 0.518 ≈ 0.490 + 0.160 + 0.075 = 0.725.
- ‖c_baseline‖ ≈ √(0.733 + 0.226 + 0.021) ≈ √0.980 ≈ 0.990.
- ‖c_current‖ ≈ √(0.327 + 0.114 + 0.268) ≈ √0.709 ≈ 0.842.
- Similarity ≈ 0.725 ÷ (0.990 × 0.842) ≈ 0.725 ÷ 0.834 ≈ **0.870**.
- Cosine distance ≈ 1 − 0.870 = **0.130**.

In real, high-dimensional embeddings the numbers are much smaller, because everything a bank's customers ask is semantically close and averaging thousands of queries smooths out noise. That's why FinPulse **calibrates** the threshold instead of picking one:

1. Compute the centroid distance between pairs of *stable* weeks in the past (for example, each week of months 2 to 4 against the four weeks before it). That's the natural noise. At FinPulse it ranged from 0.002 to 0.006.
2. Set the alert at **three times the largest stable-week value**: 0.018.
3. In month 5, week 3, the measured distance was **0.041**. More than six times the worst stable week.

> **Boundary check:** the toy example's 0.130 and the real 0.041 aren't comparable. Centroid distances depend on the embedding model, its dimensionality and how clustered your domain is. The only meaningful comparison is with your own stable-week noise, measured on the same embedding model.

### PSI, worked through

**Retrieval-score PSI.** Bin edges come from the baseline's top-1 similarity scores:

| Top-1 score bin | Baseline share e | Current share a | a − e | ln(a ÷ e) | Term |
|---|---|---|---|---|---|
| below 0.70 | 0.05 | 0.12 | 0.07 | 0.876 | 0.061 |
| 0.70 to 0.75 | 0.10 | 0.18 | 0.08 | 0.588 | 0.047 |
| 0.75 to 0.80 | 0.20 | 0.24 | 0.04 | 0.182 | 0.007 |
| 0.80 to 0.85 | 0.35 | 0.26 | −0.09 | −0.297 | 0.027 |
| 0.85 and above | 0.30 | 0.20 | −0.10 | −0.405 | 0.041 |
| **Total** | 1.00 | 1.00 | | | **0.183** |

Notice that the last two terms are positive even though the shares *fell*: a negative difference times a negative logarithm. That's why PSI can't cancel out. A PSI of **0.18** sits in the "moderate, investigate" band. Weak matches more than doubled, which is exactly what a missing set of documents looks like.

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

PSI **0.53**, almost all from the unassigned bucket growing elevenfold: the signature of a new topic. Re-clustering the current window turns the unassigned queries into a tight new cluster, "Travel card", and gives the team its first number for how much travel traffic there is.

> **Try this yourself:** take a week of your own retrieval top-1 scores and a week from a month ago. Compute PSI with five quantile bins from the older week. Then do it again with two random halves of the *same* week. The second number is your noise floor. If it's above 0.05, your windows are too small.

**Edge cases and exceptions:**

- **Empty bins.** A bin with zero current share makes ln(a ÷ e) infinite. The drift job floors shares at 0.0001; without it, one empty bin produces a meaningless huge PSI.
- **Bins with ties.** If many baseline scores are identical, quantile edges collapse and one bin swallows most of the data. Check the baseline's bin shares are roughly equal; if not, choose edges by hand.
- **New clusters after re-clustering.** Once "Travel card" becomes a named cluster, the baseline has no share for it. Re-baseline deliberately, and annotate the chart, rather than letting PSI explode on a label change.

### Thresholds and gates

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

These are the same thresholds as [Chapter 6](#llmops-cicd-gates)'s CI gate, deliberately: when production falls below the bar releases had to clear, the release bar has stopped describing reality.

> **Mini-challenge:** on Tuesday morning, retrieval-score PSI is 0.27, online Groundedness is 4.2, and frustration is at 1.2 times baseline. Which row acts, and what's the action?

<details><summary>Answer</summary>

Retrieval-score PSI is past 0.25, so it acts: raise the evaluation sample on the affected clusters, alert the knowledge team and check index coverage and ingestion. Quality and frustration are still green, so nobody pages the AI engineers. Drift warns first; if the index gap is real, Relevance and frustration will follow within days unless it's fixed.

</details>

### The triage rubric for low-scoring production turns

Lata's annotators label each low-scoring sampled turn with one primary cause, so the weekly review turns into engineering work, not a discussion:

| Label | Definition | Typical fix | Owner |
|---|---|---|---|
| R1 Missing knowledge | The right document isn't in the index | Ingestion source list, index refresh | Knowledge team |
| R2 Retrieval miss | The document exists but wasn't retrieved | Chunking, hybrid weights, reranker | RAG engineers |
| G1 Unfaithful | The context was right, the answer ignored or contradicted it | Prompt, model choice, citation enforcement | AI engineers |
| G2 Unhelpful but faithful | Grounded but didn't resolve the intent | Prompt, answer structure | AI engineers |
| A1 Wrong tool or argument | Agent trajectory error | Tool descriptions, schemas, agent eval cases | Agent team |
| P1 Policy disagreement | Correct per policy, user dislikes the policy | None in the model; product feedback | Sunil's team |
| J1 Judge error | The evaluator scored a good answer badly | Judge rubric, calibration set | Lata |

In month 5, week 3, 61% of low-scoring travel turns were R1. The fix was a one-line change to the ingestion job's source list. Without the label, it would have looked like a model problem.

> **Mini-challenge:** a low-scoring turn: the customer asked whether travel insurance covers a cancelled flight; the travel card's insurance document is in the index but ranked 14th; the answer, grounded in a generic FAQ, says "check your policy documents". Which label?

<details><summary>Answer</summary>

R2, retrieval miss: the document exists but didn't reach the prompt. (If it hadn't been indexed at all, it would be R1.) The owner is the RAG engineers, and the case should become a golden case with qrels so the fix is measured.

</details>

## Azure and code implementation

Everything below uses **managed identity**. `appi-finpulse` has local authentication disabled, so it accepts telemetry only from identities with the **Monitoring Metrics Publisher** role. Where a name is marked "shape only", check the current docs before copying.

### 1. Python: a tracer whose exporter redacts first

Pulse Assist's Python API was built in month 1 on the Azure Monitor stack, which needs no action; new Python services start on the Microsoft OpenTelemetry Distro (`microsoft-opentelemetry`), whose configuration call is analogous (check its docs).

Either way, FinPulse wants one guarantee that doesn't depend on defaults: **no span leaves the process without passing the redactor**. Wrapping the exporter gives that with public APIs.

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

Three details are deliberate. The process **refuses to start** if the content flag is on. Content keys are **removed by name** even when no pattern matches. And the Luhn check keeps reference numbers readable for support investigations.

> **Boundary check:** this wrapper protects the **trace** pipeline only. Log records (the `traces` table, where custom log statements land) and exception telemetry travel through the logging pipeline, which needs its own redacting processor or filter. Wrap every exporter the process uses, not just the span exporter, and keep the Collector and workspace layers as the backstop.

### 2. Python: a streamed model call with TTFT, TPOT and GenAI attributes

The model is called through the v1 API and the Responses API, via `apim-finpulse`, with an Entra token from the managed identity.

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

The span has no instructions, input or output. The response `status` stands in for a finish reason; map `incomplete` (for example, `max_output_tokens` reached) to `length`. Streaming errors can arrive as an `error` event inside an HTTP 200 stream, so handle that event too.

### 3. C#: the same on .NET, with an in-process redaction processor

FinPulse's tool service and Pulse Agent's back-office workers are .NET. On .NET, an OpenTelemetry **processor** runs on each `Activity` before the exporter sees it, so redaction can be a processor rather than an exporter wrapper.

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

The streamed call, with the OpenAI .NET SDK against the v1 endpoint and a bearer-token policy (shape only: the authentication-policy constructor and the experimental-API pragma vary by SDK version):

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

The feedback endpoint records each signal as an OpenTelemetry event (a log record with a custom event name) carrying the conversation ID and the **trace ID of the answered turn**, which the client received in a response header. No content, just the signal.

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

Rephrase and abandonment are detected server-side (the rephrase rule needs the embeddings of consecutive questions; abandonment comes from `pulse.stream.outcome`), so the client can't forge them and doesn't need to know the rules.

### 5. The OpenTelemetry Collector: second redaction pass and tail sampling

For the app paths that go through a Collector, FinPulse adds a second scrub and keeps every "interesting" trace in full. Processor names and fields are from the Collector's contrib distribution; shape only, check the versions you run.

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

Tail sampling keeps **all** errored, guardrail-flagged and slow-first-token traces, and a fifth of the rest. That's the answer to "sampling hides rare failures": sample the boring traces, never the interesting ones.

### 6. The last line: a workspace transformation

A **workspace transformation DCR** runs KQL on incoming data before it's stored. FinPulse's masks digit runs in dependency properties as a coarse backstop (KQL has no Luhn). Shape only: check the table names and transformation limits in the docs.

```kusto
source
| extend Properties = todynamic(replace_regex(tostring(Properties), @"(\d[ -]?){13,19}", "[DIGITS]"))
```

### 7. APIM: token metrics with dimensions you can act on

The `llm-emit-token-metric` policy on `apim-finpulse` sends prompt, completion and total token counts to Application Insights for every model call, with up to five custom dimensions. Each tenant has its own APIM subscription, so the subscription is the tenant key. Attribute and dimension names: shape only, check the policy reference.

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

Keep dimension values **low-cardinality**. A dimension per conversation or per user would explode the metric store; per tenant subscription, feature and prompt version is what you need for burn-rate alerts.

### 8. KQL for Application Insights

FinPulse's LLM workbook queries use the Application Insights table names (`dependencies`, `customEvents`, `customMetrics`); in the workspace they're `AppDependencies`, `AppEvents` and `AppMetrics`, with `Properties` for `customDimensions`. KQL depth and SLO alerting belong to the [Observability and SRE track](#sre-story); the basics are in [Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room).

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

**Old and new attribute names, normalised in one place** (useful while instrumentations straddle the rename):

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

**PII canary: any long digit run in GenAI span properties in the last hour** (a coarse detector that should always return zero; any row opens a security incident):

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

The job reads the day's top-1 retrieval scores and topic clusters from span attributes, and a sample of query embeddings from the content vault (embeddings are treated as sensitive: research has shown text can be partly reconstructed from them). It writes three numbers per day back to `appi-finpulse` as a custom event.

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

The minimum window sizes are what stop the Sunday-night false alarms. The embedding model goes on every result, so a re-baseline after an embedding upgrade is visible on the chart.

### 10. Python: continuous evaluation in Foundry

Continuous evaluation is configured per agent in `finpulse-prod`, through the portal or the Foundry SDK (`azure-ai-projects`) with `builtin.*` evaluator IDs. This SDK surface is still moving, so the block is **shape only — check the current docs**.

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

For Pulse Assist, which isn't a Foundry agent, FinPulse runs the same evaluators from its own sampled-evaluation worker with the `azure-ai-evaluation` package (latest confirmed version 1.18.3), and writes results as `pulse.eval.result` events with a `weight` of 1 over the stratum's sample rate, so both paths feed the same workbook query.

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

The first job runs on every pull request and fails if any production configuration turns content capture on. The second runs the drift job every night with workload identity federation (no secrets).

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

The grep is a blunt instrument, and that's fine: it's the cheap first check. The real enforcement is the process refusing to start (code samples 1 and 3) and an Azure Policy that audits app settings for the same names.

### Production checklist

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
- [ ] Online evaluation runs asynchronously on a stratified sample, with weights, a pinned and calibrated judge on a different model family, and the same thresholds as the CI gate.
- [ ] Implicit feedback events carry conversation and turn trace IDs; frustration rate is charted per topic cluster.
- [ ] Low-scoring production turns are labelled with a cause and the best are promoted into the golden set every week.
- [ ] Drift job computes centroid distance, retrieval-score PSI and topic-mix PSI daily, with minimum window sizes, fixed bin edges and re-baselining on embedding changes.
- [ ] Table plans are chosen deliberately; no alerting table sits on Auxiliary / Lake.

## War stories

> **War story:** *The trace that cost more than the model.* A team turned on an instrumentation option that recorded every streamed chunk as a span event, "so we can see the stream". Each answer produced around 300 events. Within a month, the telemetry ingestion bill for the assistant was larger than its model bill, and the extra events had never been queried once. TPOT, the only number they wanted from the stream, needed three timestamps. **Lesson:** measure the stream with numbers on the span, not by recording the stream.

> **War story:** *The drift alarm that rang every Monday.* A bank's drift job compared each day's topic mix with the previous day's. Every Monday morning, PSI crossed 0.25 and paged someone, because Sunday traffic is small and different (more lost-card and travel questions, fewer business questions). After six weeks the on-call rota muted the alert, and it stayed muted when a genuine shift arrived. **Lesson:** compare like with like (same weekday, or a multi-week baseline), set a minimum sample size, and calibrate the threshold on your own stable weeks before you page anyone.

> **War story:** *"They're just numbers."* A team excluded prompts from telemetry, correctly, and then logged each query's embedding vector to an analytics table so data scientists could cluster it. Research on embedding inversion (Morris et al., 2023) showed that a large share of the original text can be reconstructed from embeddings of the kind those systems used. The analytics table had broader access than the application database. **Lesson:** an embedding of personal data is personal data. Keep embeddings in the same controlled store as content, or keep only derived values (cluster IDs, distances, scores) in telemetry.

## Interview corner

**Q1. What's different about tracing an LLM agent compared with tracing a microservice?**

The shape and the meaning. An agent trace is deep and variable, because the model decides how many model and tool calls a turn needs, so the span tree *is* the trajectory. It must be complete and correctly parented, across async tool calls and handoffs, with an `invoke_agent` span and `gen_ai.agent.name` per agent. Spans carry the GenAI attributes (operation, provider, request and response model, input and output tokens, finish reason, tool name) plus my own namespace for prompt version, TTFT and guardrail verdicts, and deliberately no content. I break latency down by the number of model and tool calls per turn, because averaging a two-span turn with a thirty-span turn hides everything.

**Q2. Define TTFT and TPOT, and explain why end-to-end latency isn't enough for a streaming assistant.**

TTFT is request sent to first token; TPOT is first to last token divided by output tokens minus one; end-to-end is TTFT plus TPOT times (N − 1). Users judge streaming mostly by TTFT, and end-to-end mixes it with answer length: shorter answers can hide a TTFT that quadrupled. I alert on TTFT p95 per deployment and prompt version, decompose it into guardrails, retrieval, queueing and prefill, and treat a rise after raising reasoning effort as a product decision.

**Q3. How do you keep PII out of LLM telemetry without losing the ability to debug?**

Content capture off by default, enforced in code, CI and policy. Redaction in process before export (content attributes removed by name, card numbers masked with a Luhn check so reference numbers stay readable), a second pass in the Collector and a DCR transformation as the last line. Record sizes, hashes, IDs and verdicts instead of text, and put the rare real content in a sampled, consented, short-lived vault with just-in-time access. An hourly canary query should always return zero. Embeddings count as sensitive, because they can be partly inverted.

**Q4. How would you detect that users have started asking about something your assistant can't answer?**

Topic-mix PSI over baseline clusters plus an "unassigned" bucket (a new topic shows up as that bucket exploding), retrieval-score PSI over fixed quantile bins of top-1 similarity, and centroid cosine distance as a coarse first alarm calibrated at three times the stable-week noise. Then targeted online evaluation and frustration rate on the new cluster, with low scores labelled by cause. If the label is "missing knowledge", the fix is ingestion, not the model.

**Q5. Your online groundedness score dropped 0.3 points overnight. What do you check first?**

The measurement before the system: did the judge model change, did the sampling mix change without weights, is the sample big enough (at 400 a day the pass-rate margin is about three points)? Then the response model, prompt version, retrieval configuration, index freshness and drift metrics. Then the cause labels on the low-scoring turns, which split retrieval misses, missing knowledge, unfaithful answers and judge errors into piles with different owners.

## Check your understanding

1. End-to-end latency is flat, but users say the assistant "just sits there". What do you measure?

<details><summary>Answer</summary>

TTFT, at p50 and p95, decomposed into guardrails, retrieval, queueing and prefill. Shorter answers can hide a much slower start inside a flat total.

</details>

2. Why does FinPulse's redactor check Luhn before masking a 16-digit number?

<details><summary>Answer</summary>

Real card numbers always pass Luhn; only about one random 16-digit string in ten does. Checking Luhn masks cards while keeping most transaction references readable for support.

</details>

3. Your online evaluation oversamples thumbs-down turns at 50%. What happens if you report the plain average?

<details><summary>Answer</summary>

It's dragged down by the turns you chose because they looked bad. Weight each graded turn by one over its stratum's sample rate to estimate quality for all traffic.

</details>

4. Topic-mix PSI is 0.53, almost all from the "unassigned" bucket. What does that usually mean?

<details><summary>Answer</summary>

A new topic users are asking about that the baseline clusters don't cover, like the travel card. Raise sampling on it, check index coverage, and re-cluster to name it.

</details>

5. Which attribute catches a silent model upgrade, and how?

<details><summary>Answer</summary>

`gen_ai.response.model`. Alert when the model that actually answered isn't on the approved list, whatever the request said.

</details>

6. A teammate logs query embeddings to an analytics table, since "they're just numbers". Safe?

<details><summary>Answer</summary>

No. Embeddings can be partly inverted back to text, so an embedding of personal data is personal data. Keep embeddings in the controlled vault, and put only derived values (cluster IDs, distances, scores) in telemetry.

</details>

## Key takeaways

1. **LLM systems fail quietly.** Status codes and end-to-end latency stay green while quality, TTFT and relevance degrade. Instrument the turn, not just the HTTP call.
2. **The span tree is the trajectory.** Correctly parented GenAI spans with tokens, models, tools and verdicts make production agents evaluable.
3. **Use the GenAI conventions, but hold them loosely.** They've moved to the `semantic-conventions-genai` repository, they're still in Development, and the metric names need checking. Normalise names in queries; keep your own attributes in your own namespace.
4. **No content in telemetry by default.** Redact in process before export, again downstream, and keep any real content in a sampled, short-lived, access-controlled vault. Treat embeddings as sensitive too.
5. **Measure what users feel.** TTFT and TPOT at p95, decomposed; token burn rate per tenant against a same-hour baseline.
6. **Grade a sample of real traffic.** Asynchronous, stratified, weighted online evaluation with the same thresholds as the CI gate, feeding the golden set.
7. **Implicit feedback steers, evaluators judge, drift warns.** Frustration rate picks what to grade; online evaluators say what's wrong; centroid distance and PSI tell you the world moved before users tell you.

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
