---
title: Chapter 3 · Tracing across async boundaries
track: Observability and SRE
date: 2026-12-02
summary: How trace context survives HTTP, gRPC, Azure Service Bus, Kafka and Event Hubs, outbox relays, batch consumers, scheduled jobs, database calls and the browser, when to use span links instead of parent-child, what silently breaks propagation, and how to test for it in CI and in production, told through PulsePay's missing payout.
---

The outbox says the payout is published. The queue says it's completed. The worker says it had no errors. And the money isn't there, and nobody can say where it stopped. After this chapter, you can follow one piece of work through queues, tables and night jobs, and test that its trail never ends too early.

## Learning objectives

After reading this page, you'll be able to:

- Explain how trace context crosses HTTP, gRPC, queues, tables and the browser
- Choose between a parent-child link and a span link
- Find what breaks propagation without any error
- Test propagation in your build pipeline and in production

## In short

A distributed trace (the record of one request across many services) is like a relay race.

- Each service carries a **baton** (the trace context: a trace ID, the current span ID and a sampling flag).
- It hands the baton to the next runner.
- Over a synchronous HTTP call (the caller waits for the answer), this is easy. Both runners are there at the same time. The baton travels in a header.
- Across a **queue**, a **batch**, an **outbox table** or a **scheduled job**, the second runner may start much later. It can be seconds, hours or days. Nobody is there to hand over the baton.

So you must **write the baton down** with the work. Then you must **pick it up again** when the work starts again. If you do not, the trace ends there, and a new, unrelated trace begins on the other side.

This happened to PulsePay in month 1. A merchant's payout left the API. It went through an outbox, a Service Bus queue and a Python worker, and then it disappeared. Every service had tracing. But no trace went further than one hop.

The rules, in short:

- **HTTP and gRPC:** use the W3C `traceparent` and `tracestate` headers. Instrumentation (tracing code added by a library) does it. Do not break it.
- **Service Bus and Event Hubs:** the Azure SDKs write **`Diagnostic-Id`** (same format as `traceparent`) into application properties. Newer SDKs add **`traceparent`** too. Consumers must read it back.
- **Kafka:** use **record headers**, as bytes. Most clients will not do it for you.
- **Parent or link:** use a parent when there is one cause. Use **links** for batches, fan-ins (many inputs, one output), replays and jobs.
- **Outboxes and jobs:** store `traceparent` in the row. Restore it when you process the row.
- **Browser:** the JavaScript SDK sends `traceparent` only to origins (web addresses) you list. **CORS** (the browser rule for calls to another site) must also allow the header.
- **Testing:** use in-memory exporters in unit tests and one end-to-end trace test. In production, count consumer spans that have no parent or link (orphaned spans).

> 🔗 **Deep dive:** the basics are taught in [Observability and correlation IDs](#services-observability). That means what a trace and span are, the W3C `traceparent` format, correlation IDs and the usual causes of broken propagation. See especially [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) and [Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus). This chapter expects you to know them, and goes deeper into the async cases. Every code snippet here needs the SDK, Collector and sampling set-up from [Chapter 2](#sre-otel).

## Words you need

| Word | Simple meaning |
|---|---|
| Trace | The full story of one request across services |
| Span | One timed step inside a trace |
| Trace context | The IDs that join a new step to the trace |
| Propagation | Passing the trace context to the next service |
| Inject / extract | Write the context into a message / read it back |
| Parent | The one span that caused this span |
| Span link | A pointer to a related span, maybe in another trace |
| Root span | A span with no parent. It starts a new trace. |
| Queue | A waiting line for messages between services |
| Outbox | A database table of messages that still need to be sent |
| Relay | A background loop that sends the outbox rows |
| Batch | Many messages handled together |
| Sampling | Keeping only some traces, to save money |
| Dead-letter | Move a failed message to a separate side queue |

## The 3:00 AM outage

PulsePay's books don't match, and one payout has left no trail. Watch how much time each gap in the trace costs.

### Month 1, Thursday 03:10: the ledger that doesn't balance

PulsePay runs a reconciliation (matching the books) job every night. It compares three numbers for every merchant:

- what PulsePay's ledger (account book) says it owes;
- what the payouts table says was sent;
- what the bank's settlement file says arrived.

At 03:10 on Thursday of month 1, the job pages (alerts) **Anjali**, who is on call:

`RECON MISMATCH merchant=m_7Q2K... ledger_owed=18420.00 GBP payouts_sent=0.00 bank_settled=0.00`

Her phone lights up the bedroom ceiling. She reads the line twice, sits up, and says to the dark room: "Money doesn't just evaporate." Then she opens her laptop. The merchant will be awake in four hours and will want to know where the money went.

In one year of 400 alerts a night, Anjali has learned that most pages are false or not important. This one is real.

- A merchant asked for a payout of **£18,420** on Monday afternoon. It is a chain of flower shops in Lyon that sells across the UK and EU.
- The ledger took the money from the merchant's balance.
- The payout never reached the bank.
- The merchant does not have the money, and PulsePay cannot say where it is.

She does what the runbook (written steps for an alert) says. She opens Application Insights (`appi-pulsepay`), searches for the merchant, and follows the trace. She finds the Monday request quickly:

```text
POST /v1/payouts
  merchant-api, 201 Created, 1,412 ms
  `- gRPC payments.Payouts/CreatePayout
       payments-svc, OK, 1,350 ms
       `- SQL INSERT dbo.Payouts; INSERT dbo.Outbox
            sqldb-payments, 1,290 ms
```

And there it stops. There are three spans, a successful `201`, and nothing more. There is no `send payouts`, no worker span and no bank call. The trace looks complete. It is not. It is **cut**.

### 09:00: following a payout that has no trail

By 09:00 there is a group call. You join it with:

- **Kiran**, the new SRE lead;
- **Amit**, who owns `payments-svc`;
- **Manoj**, who runs the OpenTelemetry Collector;
- Anjali, who has not slept.

**Kavya** is on the call too. The merchant's finance director has already emailed twice and wants to know if the money will arrive.

The team divides the work and looks for signs of the payout:

- **Amit** checks the database. The `Payouts` row says `Queued`. Its `Outbox` row says `Published` at 16:02:07. The relay, a background loop inside `payments-svc`, did send something.
- **Manoj** finds 31 `send payouts` spans around 16:02. All are children of one `OutboxRelay.Poll` root that the relay starts every two seconds. None names the payout.
- **Anjali** finds thousands of `payout-worker` spans in that minute. Every one is a root called `process_batch`. Nothing shows which is which.
- **Kiran** checks the `payouts` queue metrics. The incoming and completed counts match. Nothing went to the dead-letter queue.

This is the worst part. Every system says it is fine:

- the API returned `201`;
- the outbox says `Published`;
- Service Bus says `Completed`;
- the worker's error rate is 0%.

Only the ledger saw that the money was missing, three days later.

"What do I write to the merchant?" asks Kavya. "Your money is missing, but we have four green lights?"

Nobody has a better sentence. So the search goes on.

### Thursday, found by grep: the log line that said nothing

They only find it at 14:30, by searching through everything. Amit gets the Service Bus message ID from the relay's debug log (luckily, the relay logged message IDs). Anjali searches 40 GB of `payout-worker` logs in Log Analytics for anything within one second of the receive. Among 9,000 lines she finds one warning:

```text
2026-.. 16:02:09,114 WARNING payout_worker.batch
  validation failed: invalid IBAN checksum
```

No payout ID. No merchant. No trace ID. This is what happened:

- A florist in Lyon changed their bank details on Monday morning.
- The new IBAN (international bank account number) used a new national format. The bank accepted it.
- The worker's check used an old library, so it rejected the IBAN.
- The worker's batch loop caught the error, logged a warning and moved to the next message.
- At the end of the loop, it **completed all 50 messages**, including the failed one.

Service Bus deleted the message. The payout was gone.

Fixing the money takes ten minutes: put the payout in the queue again. Fixing the system takes the rest of the month.

```mermaid
timeline
  title Month 1, the missing £18,420 payout
  section Monday
    16.02.05 : merchant-api accepts the payout and returns 201
    16.02.07 : The outbox relay sends it to the payouts queue in a new trace
    16.02.09 : payout-worker fails validation, logs a warning, completes the batch
  section Thursday
    03.10 : The reconciliation job pages Anjali with a ledger mismatch
    09.00 : Bridge call, the trace stops at the SQL insert
    11.40 : Worker spans found, none mention the payout
    14.30 : A grep finds the warning with no IDs in it
    14.40 : Payout re-queued, merchant paid the same day
  section Month 1 review
    Week 4 : 41 broken trace edges found across 40 services
```

*It took three days to see the loss, and five and a half hours to find the cause. Tracing existed the whole time. It just did not cross even one async boundary (a point where work waits and runs later).*

### What the review found

Kiran runs the review. She starts it the way you agreed she would. "The worker did exactly what its code told it to do. The code was written the way our template showed. Nobody here lost a payout. Our system did."
Amit wrote the first batch loop two years ago. You can see him relax.

The review follows the path of the payout. It marks every place where the baton was dropped:

```mermaid
flowchart LR
  Browser["Merchant dashboard<br/>browser"] -->|"break 1: CORS strips traceparent"| MAPI["merchant-api"]
  MAPI -->|"gRPC, propagated"| PAY["payments-svc"]
  PAY -->|"SQL span, propagated"| SQL1["Azure SQL Database<br/>Payouts and Outbox"]
  SQL1 -->|"break 2: outbox row has no context"| RELAY["Outbox relay<br/>new root every 2 s"]
  RELAY -->|"Diagnostic-Id of the poll trace"| SB["Service Bus<br/>queue payouts"]
  SB -->|"break 3: batch receive ignores properties"| WORK["payout-worker<br/>Python, one span per batch"]
  WORK -->|"break 4: no ids in logs"| LOGS["Log Analytics<br/>warning with no context"]
  WORK --> BANK["Bank payout API"]
```

*There were four breaks on one path. Fixing only one would not have been enough to find the payout in minutes.*

The four breaks:

1. **Browser to API.** The API's CORS rules did not allow `traceparent`. So the first release's preflights (the browser's check before a call) failed. The frontend team then turned off the header. Every trace started at the API.
2. **The outbox.** `payments-svc` writes the payout and an outbox row in one SQL transaction (this is correct). But the row did not store the trace context. So the relay started a new trace every two seconds and sent everything under it.
3. **The batch consumer.** `payout-worker` called `receive_messages(max_message_count=50)` in its own loop. It put one span around the whole batch. It never read `Diagnostic-Id`. So even the correct context would have been lost.
4. **The log line.** The warning had no payout ID and no trace ID, because the worker's logger was not connected to OpenTelemetry.

Then you make the search bigger. In the last week of the month, Manoj and Kiran check every connection between services in PulsePay's 40 services. For each one, they test if a trace crosses it. They find **41 broken edges** (connections):

```mermaid
pie title The 41 broken trace edges found in month 1, by cause
  "Service Bus consumers with custom receive loops" : 13
  "Outbox relays and table-polling workers" : 8
  "Kafka and Event Hubs headers not written or read" : 6
  "Fire-and-forget Task.Run and thread pools" : 5
  "Browser calls blocked by CORS or not configured" : 4
  "Scheduled jobs with no link to their trigger" : 3
  "Third-party webhooks and callbacks" : 2
```

*Most breaks were not bugs in a tracing library. They were places where PulsePay's own code moved work to a later time and did not carry the context with it.*

The goal for the rest of month 1 becomes one sentence. Kiran writes it on the whiteboard, and nobody rubs it off. It says: **"Given a payout ID, show me every span and log line that touched it, from the merchant's click to the bank call, in one query."**

> **Aha!** "We have tracing" and "our traces are connected" are not the same. Most organisations that say the first have never measured the second. A trace that stops cleanly at a queue looks *complete* in every screen. The screen cannot show you spans that were never linked to it.

## How it works under the hood

HTTP calls, queues, background jobs, databases and the browser each carry the context in their own way. One simple model fits all of them, so start there.

> [!IMPORTANT]
> Libraries usually carry the context over HTTP and gRPC for you. They rarely do it for your own tables and batch loops.

### The baton and the logbook: a model you can reason with

This whole chapter uses two comparisons.

- **The baton** is the trace context while it moves. It is `traceparent` with a trace ID, the caller's span ID and a sampled flag. It can also have `tracestate` and `baggage`. Synchronous calls hand over the baton directly.
- **The logbook** is what you write down when the work leaves the runner's hand. Examples: a message property, a Kafka header, a column in an outbox row, a field on a job record. The next worker reads the logbook. Then it either **continues the same race** (parent-child) or **starts a new race that mentions the old one** (a span link).

Every propagation bug is one of three things:

- the baton was not written into the logbook (**inject** missing);
- the logbook was not read (**extract** missing);
- the logbook was read, but the new work did not use it (**context not made current**). Then child spans still attach to the old current span.

**In plain English:** a trace only joins up if every piece of work knows which earlier work caused it. In a live call, this information travels by itself. When work has to wait, someone must write it down, and someone else must read it back.

A real baton can only be in one hand, but trace context can be copied as often as you like. For example, one payout request can write its context into an outbox row, a log line and a Kafka header at once. Each copy can start its own branch of the same trace.

**A worked example: the payout's three hand-offs.**

| Hand-off | Baton or logbook? | Inject | Extract | Make current |
|---|---|---|---|---|
| `merchant-api` to `payments-svc` (gRPC) | Baton | HttpClient instrumentation | ASP.NET Core instrumentation | Automatic |
| `payments-svc` request to outbox row | Logbook | Repository writes `TraceParent` | Relay parses the column | Relay starts the publish span with it as parent |
| Outbox relay to `payout-worker` | Logbook | Azure SDK writes `Diagnostic-Id` | Worker reads the properties | `start_as_current_span` |

In month 1, row 2 failed at **inject** (there was no column). Row 3 failed at **extract** (nobody read the property). Each of the 41 broken edges found later fits one of those three columns.

> **Boundary check:** this model shows where context *can* be lost. It does not show if the trace is kept. Sampling can still throw away a perfectly propagated trace. A logbook entry is only useful if some code reads it. You need propagation for a connected trace, but it is not enough alone.

**Edge cases and exceptions:**

- **Two logbooks disagree.** A Service Bus message can carry both `Diagnostic-Id` and `traceparent` with different span IDs. This happens if the relay injected under one span and the SDK wrote under its child. Both are valid parents in the same trace. Choose one rule (PulsePay prefers `traceparent`) and test it.
- **A logbook entry written under an unsampled request** has the sampled flag `00`. So a parent-based sampler (one that copies the caller's choice) drops the publish and worker spans too. This is correct behaviour. Search by business key (such as the payout ID) before you report a propagation bug.

### The span data model: parents, links and events

A trace is not a list. It is a graph (points joined by lines). We need to be exact about its parts, because the async cases depend on the difference between a parent and a link.

```mermaid
erDiagram
  TRACE ||--|{ SPAN : contains
  SPAN ||--o{ SPAN : "is parent of"
  SPAN ||--o{ SPAN_LINK : has
  SPAN_LINK }o--|| SPAN_CONTEXT : "points to"
  SPAN ||--o{ SPAN_EVENT : records
  RESOURCE ||--o{ SPAN : emits
  TRACE {
    string trace_id PK
  }
  SPAN {
    string span_id PK
    string trace_id FK
    string parent_span_id
    string name
    string kind
    string status
  }
  SPAN_LINK {
    string linked_trace_id
    string linked_span_id
    string attributes
  }
  SPAN_EVENT {
    string name
    string timestamp
    string attributes
  }
  RESOURCE {
    string service_name
    string service_version
    string deployment_environment
  }
```

*A span has at most one parent but any number of links. Links can point into other traces. Parents cannot.*

The important rules:

- **A span has zero or one parent.** With zero, it is a **root** of a new trace. With one, it is in the parent's trace.
- **A span has zero or many links.** Each link points to another span's context, maybe in another trace. A link says "this is *caused by* or *related to* that work". It does not say it is part of that work.
- **Span kind** says which side of a boundary the span is on. `SERVER` and `CLIENT` are for request and response. `PRODUCER` and `CONSUMER` are for messaging. `INTERNAL` is for work inside one process. Back ends use the kind to draw service maps and calculate queue time, so set it correctly.
- **Add links when the span starts**, so samplers can see them. Newer APIs also allow links to be added later (check your SDK).

**In plain English:** a span is one timed piece of work. It belongs to at most one bigger piece of work (its parent). It can point to any number of other related pieces of work (its links).

**The everyday analogy:** a family tree and the list of sources in a research paper.

- In the tree, each person has one line up to the generation above. That is what makes it a tree.
- A research paper is in one journal, but it names dozens of other papers, from any year and any field.
- Parents build the tree. Links are the list of sources.

But people have two parents, and a span has at most one. That limit is exactly why batches need links.

**A worked example: one batch of 50, as data.** The new worker receives 50 messages at once:

| Span | Trace ID | Parent | Links | Kind |
|---|---|---|---|---|
| `receive payouts` | new, `7d1e...` | none, a root | 50, one per message | `CLIENT` |
| `process payouts` for one payout | `4bf9...`, the payout's | the relay's publish span | 1, to the receive span | `CONSUMER` |
| `SQL UPDATE Payouts` | `4bf9...` | the process span | 0 | `CLIENT` |
| `bank payout API` | `4bf9...` | the process span | 0 | `CLIENT` |

The result is 50 payouts and 50 traces, each running from click to bank. There is also one batch trace that links to all 50.

- Ask "where is my payout?" and you go to the payout's trace.
- Ask "why was this batch slow?" and you go to the receive trace and follow its links.

> **Boundary check:** links are extra information, not structure. Most trace viewers draw the waterfall (the timeline of spans) from parent IDs. They show links in a side panel, or not at all. So a design with many links depends on queries (KQL 1 and 2 below), not on the picture. A link also cannot change a sampling decision. If the linked trace was dropped, the link points at nothing.

**Edge cases and exceptions:**

- **Wrong span kind, wrong map.** A consumer marked `INTERNAL` does not show as a messaging edge on the Application Map. Queue-time calculations that pair `PRODUCER` with `CONSUMER` also skip it. Set the kind yourself on every span you write by hand.
- **Links added late.** A sampler only sees links that exist when the span starts. A link added later is exported, but it had no effect on keeping or dropping.

### Propagation over HTTP

On a synchronous HTTP call, the client instrumentation **injects** the current context into the request headers. The server instrumentation **extracts** it and makes it the parent of the server span. You rarely write this code. You should still see how it works, because when it breaks you need to know which side failed.

```mermaid
sequenceDiagram
  participant M as merchant-api, client span 7a1c
  participant P as propagator
  participant N as network and proxies
  participant S as payments-svc, server span
  M->>P: inject current context into the carrier
  P-->>M: traceparent 00-4bf92f...-7a1c...-01, tracestate, baggage
  M->>N: POST with the headers
  N->>S: headers arrive, unless a proxy drops unknown ones
  S->>S: extract traceparent, parent is 7a1c, same trace id
  S->>S: start SERVER span 9e4d as child, make it current
  S-->>M: response, optional traceresponse header
```

*Inject and extract are mirror actions. You set the propagator (the code that reads and writes the headers) once for the whole app. Both sides must agree on the format.*

Three details from production:

- **Agree on the propagator.** OpenTelemetry SDKs use **W3C Trace Context plus W3C Baggage** by default. Old Application Insights SDKs used `Request-Id` and `Request-Context`. Some service meshes (a network layer between services) and older systems use B3 (`X-B3-TraceId`). A composite propagator can read and write several formats while you move from one to another. If the two sides use different propagators, every hop starts a new trace. This is a very common bug.
- **Proxies must pass the headers through.** Front Door, Application Gateway and API Management pass on unknown headers by default. A rewrite rule or a strict allow-list can remove them.
- **Clients must be instrumented.** `HttpClient` is covered. A third-party SDK with its own transport (network code) might not be.

**In plain English:** when one service calls another over HTTP, the caller adds a short header. It says "this call is part of trace X, and I am span Y". The receiver reads it and continues the same trace.

**The everyday analogy:** a hospital wristband. Every department that sees the patient scans the band and adds notes to the same record. So nobody asks the patient to tell their story again. But the wristband never changes, and `traceparent` changes at every hop. Its middle part becomes the caller's current span each time.

**A worked example: one header, two hops.** The trace ID stays the same. The parent part changes:

| Hop | Header sent | Parent of the receiving span |
|---|---|---|
| Browser to `merchant-api` | `00-91ac...-2b7e...-01` | The browser's fetch span `2b7e` |
| `merchant-api` to `payments-svc` | `00-91ac...-e41f...-01` | `merchant-api`'s client span `e41f` |

The last `01` is the sampled flag. If any hop had sent `00`, a parent-based sampler in the next services would have dropped their spans. The trace would then have gaps, on purpose and not because of a bug.

> **Boundary check:** each hop either propagates fully or not at all. One client without instrumentation, or one proxy with a header allow-list, cuts the trace there. Everything after it starts new roots that look perfectly healthy. Nothing in HTTP promises that the header arrives.

**Edge cases and exceptions:**

- **`traceparent` from the public internet.** If your API trusts any incoming header, strangers can choose your trace IDs and sampling flags. Decide at the edge (where outside traffic comes in). Continue the trace for your own front ends. Start a new root for everyone else. If you want, add a link to the incoming context.
- **Malformed headers.** The W3C spec says: if a receiver cannot read `traceparent`, it ignores it and starts a new trace. Check that no custom middleware returns `400` for it instead.

### Propagation over gRPC

gRPC (a fast way for services to call each other) runs over HTTP/2. gRPC **metadata** is sent as HTTP/2 headers. So the same `traceparent` and `tracestate` keys travel as metadata. There are two special points:

- **Metadata keys must be lowercase.** `traceparent` is already lowercase, which is why W3C chose it. A custom propagator that writes `TraceParent` works over HTTP/1.1 (there, upper or lower case does not matter). It fails over gRPC.
- **Streaming calls have one context per call, not per message.** If each streamed message starts separate work, treat the stream like a queue. That means: put context in each message, and use links.

In .NET, the gRPC client is built on `HttpClient`. So HTTP instrumentation does the propagation, and the gRPC instrumentation adds `rpc.*` attributes. In Python, `opentelemetry-instrumentation-grpc` provides the interceptors (code that runs around each call).

**In plain English:** gRPC uses HTTP/2 underneath, so trace context travels in the same headers. There are two gRPC traps: lowercase keys and long streams.

**The everyday analogy:** a streaming call is like a season ticket. It is stamped once at the gate at the first match, even if you then watch many matches. If each match needs its own record, you must stamp each one yourself.

**A worked example: unary versus streaming.** `CreatePayout` is unary: one request and one response. It has one server span, a child of `merchant-api`'s client span.

Now think of a `WatchPayoutStatus` call where the server streams 20 updates over 10 minutes. It makes one server span that lasts 10 minutes. Any work started by each update attaches to that one long span, unless each update carries its own context.

> **Boundary check:** gRPC propagation covers the call, not each message inside a long stream. It is also lost if a gateway ends the gRPC call and starts a new one without copying the metadata. Long streams also make span duration useless for measuring speed. Use per-message metrics.

**Edge cases and exceptions:**

- **Deadlines (time limits) are separate.** gRPC deadlines travel in their own `grpc-timeout` header, not in the trace context. A connected trace does not prove that the deadline was passed on too.
- **gRPC-Web from a browser** goes through a proxy that changes it to gRPC. That proxy must pass on `traceparent`, and CORS must allow it, the same as in the browser section below.

### Baggage: useful, and a way to leak data

**Baggage** is a second header, `baggage`. It carries key-value pairs that travel with the context to every later service: `pulsepay.merchant.tier=enterprise,pulsepay.channel=payment-link`. It helps with routing choices. It also lets later services tag spans with a value that only the edge knows.

It is also dangerous:

- Baggage goes to **every** later call, including calls to other companies. If you put a merchant ID in it, you send personal data to your card network.
- It is **not added to spans automatically**. Copy only allowed keys, on purpose, with a span processor (code that runs on each span).
- It **adds bytes on every hop**, within W3C size limits.

PulsePay's rule: only keys on an allow-list can be used (`pulsepay.merchant.tier`, `pulsepay.channel`, `pulsepay.synthetic`, `pulsepay.experiment`). The edge removes any `baggage` header that comes from the public internet, and then adds its own.

**In plain English:** baggage is a small set of labels that travels with the trace to every later service. So a service deep in the chain can know something that only the first service knew.

**The everyday analogy:** a note stuck to a parcel. Every sorting office, van driver and neighbour can read it. It is fine for "fragile, this way up". It is a very bad place to write someone's bank details.

**A worked example: tier-based scoring in `fraud-svc`.**

- The edge sets `pulsepay.merchant.tier=enterprise`.
- Three hops later, `fraud-svc` reads it and chooses a scoring model. It does not need to call the merchant service, so it saves one lookup per payment.
- A span processor copies the key onto `fraud-svc`'s spans. So KQL can show fraud latency (delay) for each tier.

The same header would also reach the card acquirer (the company that processes card payments) through `payments-svc`'s outgoing `HttpClient`. That is why calls to other companies must remove `baggage`.

> **Boundary check:** nobody checks that baggage is genuine. Any hop can add, change or remove keys. So never use it to decide permissions or prices. Treat it as a hint. The W3C spec and proxy header limits also limit its size. So if you keep adding keys, some will be cut off somewhere you cannot see.

**Edge cases and exceptions:**

- **Synthetic (test) traffic.** `pulsepay.synthetic=true` lets every service leave test payouts out of its SLIs (service quality measures). If one service drops baggage, its test requests count as real. Test that key from end to end.
- **Baggage across a queue** travels only if the producer injects it. The relay code below does this, with `Baggage.Current`. A message made by a background job with no incoming request carries none.

### Messaging: five operations, not two

A queue is not just a slow HTTP call. With HTTP, one request makes one server span. With messaging, a message has **five** separate operations. The OpenTelemetry messaging semantic conventions (agreed names) list them:

| Operation | Who | What happens | Span kind |
|---|---|---|---|
| **create** | Producer | A message object is created and the context is injected into it | `PRODUCER` (or none, if done inside send) |
| **send** | Producer | One or more messages are sent to the broker | `PRODUCER` (or `CLIENT` for batches) |
| **receive** | Consumer | Messages are pulled from the broker | `CLIENT` |
| **process** | Consumer | The application handles one message (or a batch) | `CONSUMER` |
| **settle** | Consumer | Complete, abandon, dead-letter or defer the message | `CLIENT` |

The messaging conventions have been changing. At the time of writing they are not marked stable. So attribute names such as `messaging.operation.type`, `messaging.destination.name` and `messaging.batch.message_count` are shape only. Check the current docs, and fix one semantic conventions version in your instrumentation.

The most important design point: **the context that matters is in the message, not in the connection**. One receive call can return 50 messages from 50 different traces. The span of the receive call cannot be the parent of all of them. That is the whole reason links exist.

```mermaid
stateDiagram-v2
  [*] --> Created: producer creates message, context injected
  Created --> Sent: send span, broker accepts
  Sent --> Waiting: message sits in the queue
  Waiting --> Received: consumer receives, lock taken
  Received --> Processing: context extracted, process span started
  Processing --> Completed: success, complete settles it
  Processing --> Abandoned: transient failure, abandon
  Abandoned --> Waiting: redelivered, delivery count plus one
  Processing --> DeadLettered: permanent failure or max deliveries
  Received --> Waiting: lock expired before settle
  Completed --> [*]
  DeadLettered --> [*]
```

*The trace must survive every arrow. In month 1 it was lost between Received and Processing. The payout then went straight from Processing to Completed on a failure path.*

**In plain English:** a message has its own life. It is created, sent, waits, is picked up, worked on and finally settled. Each step can be a span. The steps happen in different processes, at different times.

**The everyday analogy:** a registered letter. You write it and give it in at the counter. It waits in a sorting office. The postman collects it, the person opens it, and someone signs for it. If any step loses the reference number, you cannot follow the letter. But a letter is delivered once, and a queued message can come back. For example, a worker abandons it twice and completes it the third time. Then one "sent" has three "received".

**A worked example: the florist's payout, one operation at a time.**

| Operation | Month 1 | After the fix |
|---|---|---|
| create | SDK span, under the relay's poll trace | SDK span, under the payout's trace |
| send | `send payouts`, a child of `OutboxRelay.Poll` | `publish payouts`, a child of `CreatePayout` |
| receive | One `process_batch` root for 50 messages | `receive payouts` root with 50 links |
| process | None | `process payouts`, a child of the publish span |
| settle | None; completed along with the batch | A dead-letter span with the reason `invalid-iban` |

> **Boundary check:** the five operations describe one message's life. You do not have to make a span for each. All five for every message on a busy stream makes far more spans. Most teams always keep `send` and `process`. They keep `create`, `receive` and `settle` only where the SDK makes them anyway.

**Edge cases and exceptions:**

- **Redelivery.** An abandoned message comes back with its delivery count plus one. Each attempt gets its own process span, all children of the same producer span. So you can count the attempts for each message in the trace.
- **Lock lost during processing.** If the lock ends before you settle, the settle call fails. Another consumer may already have the message. Two process spans that overlap in one trace show a lock-duration problem, not a tracing bug.
- **Scheduled and deferred messages** wait hours in the broker (the message server) on purpose. With parent-child, the trace stretches across that wait. For long delays, use a link, as the decision below explains.

### Azure Service Bus: Diagnostic-Id and traceparent in application properties

Azure Service Bus messages have **application properties**. These are your own key-value pairs that travel with the message, apart from the body. This is the logbook. When tracing is on, the Azure SDKs write the context there:

- **`Diagnostic-Id`**: the first Azure SDK way. Its value is a W3C `traceparent` string (`00-<trace-id>-<span-id>-<flags>`), even though the name is different. The .NET, Java, Python and JavaScript Service Bus SDKs all use it.
- **`traceparent`** and **`tracestate`**: newer SDK versions also write the W3C keys. So consumers outside Azure and general OpenTelemetry propagators can read them. Which versions do this depends on the language. Shape only — check the current SDK changelog.

**On the producer side**, the SDK creates one span per message, so each message carries its *own* context. It also creates one send span for the batch, linked to the message spans.

**On the consumer side**, the SDK's processor (`ServiceBusProcessor` in .NET, or the same thing in other languages) starts one process span per message. It connects that span to the context it found in the message.

The connection depends on the SDK version. It can be:

- a **parent** (the process span joins the producer's trace); or
- a **link** (the process span starts a new trace that points to it).

Write your queries so they work in both cases. The KQL later in this chapter does this.

```mermaid
sequenceDiagram
  participant R as Outbox relay in payments-svc
  participant SDK as Service Bus SDK, sender
  participant Q as Service Bus queue payouts
  participant W as payout-worker
  participant X as Extracted context
  R->>R: restore context from the outbox row, start publish span
  R->>SDK: send message, payout id in properties
  SDK->>SDK: create message span, write Diagnostic-Id and traceparent
  SDK->>Q: AMQP transfer with application properties
  Q-->>SDK: accepted
  Note over Q: message waits, seconds to hours
  W->>Q: receive up to 50 messages, receive span
  Q-->>W: 50 messages, each with its own Diagnostic-Id
  loop for each message
    W->>X: extract Diagnostic-Id or traceparent
    W->>W: start process span, parent or link to X
    W->>W: validate, call the bank, update SQL
    W->>Q: complete, abandon or dead-letter this message only
  end
```

*Each message needs its own context, its own span and its own settlement. The month-1 worker had none of the three.*

The month-1 worker had the receive span and nothing else. It completed all 50 messages, whatever happened. So the fix is not only tracing. It is also **settling each message separately**:

- complete it on success;
- abandon it on a temporary error;
- dead-letter it on a permanent error, such as a bad IBAN.

The messaging track explains how to settle and dead-letter: [Settlement: every message needs an ending](#messaging-service-bus/h-settlement-every-message-needs-an-ending) and [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office). This chapter adds one thing. The dead-letter action should be a span (a `settle` operation) with the reason as an attribute, in the same trace as the payout.

Then the trace itself answers "where did my payout go?"

> **Watch out!** Service Bus **auto-forwarding** and **dead-lettering** can move a message without your code running. So nothing makes a span for that move. But the application properties stay with the message. A consumer of the dead-letter queue (DLQ) can still read `Diagnostic-Id` and link back to the first trace. Make your DLQ tools do that.

**In plain English:** a Service Bus message has a small set of labels next to its body. The Azure SDK writes the trace context there when it sends, and reads it when it receives.

**The everyday analogy:** the routing slip fixed to an office-mail envelope. The inside stays closed. The slip says where it came from, and anyone who holds the envelope can read it. But the slip is filled in only if the sender's SDK has tracing on. An envelope with an empty slip looks the same as any other.

**A worked example: look at one message.** Here is a message on `payouts` after the fix (values shortened, illustrative):

| Application property | Value |
|---|---|
| `Diagnostic-Id` | `00-4bf9...-8e20...-01` |
| `traceparent` | `00-4bf9...-c3d1...-01` |
| `pp-business-key` | `payout:po_8KQ2X9` |
| `pp-schema` | `payout.requested.v3` |

Both context keys carry trace `4bf9...`. The span parts are different because the SDK's message span is a child of the relay's publish span. Either one is a valid parent.

> **Boundary check:** Service Bus carries the context. It does not create spans for what happens inside the broker. You see waiting, auto-forwarding, session locks and expiry to the DLQ only as gaps between spans and in broker metrics.

**Edge cases and exceptions:**

- **Duplicate detection.** If you send the same `MessageId` again inside the detection window, the broker accepts it and silently drops it. You see a second send span and no consumer span. This is a correct producer span with no consumer, not a lost message.
- **Expiry.** When a message's time to live ends, it moves to the DLQ (if dead-lettering on expiry is on), with no consumer span at all. The link back from the DLQ tool is the only trace evidence.

> **Mini-challenge:** after the fix, Anjali finds a payout trace with `publish payouts`. Then there are six minutes of nothing, and then two `process payouts` spans that overlap by 40 seconds. The first ends in a lock-lost error. What happened, and could the merchant be paid twice?
>
> <details><summary>Answer</summary>
>
> The six minutes are queue time. Then the first consumer took longer than the lock duration (most likely a bank call that hung). So the lock ended and the message became visible again. A second consumer picked it up while the first was still working. The first consumer's settle call failed with lock lost.
>
> Yes, the merchant could be paid twice, if both calls reached the bank. So the worker must:
>
> - send the payout ID to the bank as an idempotency key (so the bank acts only once);
> - check the payout's status in SQL before it calls the bank;
> - renew the lock, or give the bank call a timeout much shorter than the lock duration.
>
> </details>

### Kafka and Event Hubs: headers are bytes

Kafka records carry **headers**: an ordered list of pairs, each with a key and a byte array. This is the logbook for Kafka. The key names are the same as in HTTP (`traceparent`, `tracestate`, `baggage`). But there are three differences that cause trouble:

- **Values are bytes.** You turn the `traceparent` string into UTF-8 bytes when you inject it, and back again when you extract it. If your setter writes a string into an API that only takes bytes, it fails, sometimes with no error.
- **Headers can repeat.** A record that goes through two producers can have two `traceparent` headers. Getters take the **last** one. Setters remove the old key first.
- **Most Kafka clients do not add tracing themselves.** Confluent's .NET client has no built-in OpenTelemetry support. Python and Java have community or agent instrumentations. Check yours. Expect to write inject and extract yourself.

**Event Hubs** can be used in two ways:

- Through the **Event Hubs SDKs** (`EventHubProducerClient`, `EventProcessorClient`), tracing works like Service Bus. The SDK writes and reads `Diagnostic-Id` in the event's properties when Azure SDK tracing is on.
- Through the **Kafka endpoint**, Kafka headers become event properties and the other way round. But `Diagnostic-Id` is not there unless someone wrote it. The byte and string formats across the two protocols also confuse people. Shape only — check the current docs.

Kafka consumers read in batches, so the Service Bus answer also works here: one span per record, under one receive span for the poll (one read). For consumer groups, commits and lag, see [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets). For watching lag, see [Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps).

**In plain English:** a Kafka record has a list of headers next to its value. Trace context goes there as raw bytes, and usually only if your own code puts it there.

**The everyday analogy:** a shipping list that each port reads differently. One port reads paper, the next only scans barcodes. The sender must print both, or everyone must agree on one. If not, the cargo arrives as "contents unknown". But Kafka never loses a header on the way. The "unknown" always happens at the first or last step, in your code.

**A worked example: one `risk-events` record.**

- `payments-svc` approves a payment in trace `a07c...`.
- The producer injects `traceparent` as the 55 UTF-8 bytes of `00-a07c...-91d2...-01`.
- The record goes to the merchant's partition (one part of the topic).
- Forty seconds later, the Python feedback job reads 500 records, decodes the header and starts `process risk-events` as a child.

The payment's trace now ends with a 40-second gap and then the feedback work. This proves, for each payment, that the fraud model learned from the result.

> **Boundary check:** Kafka gives you headers and nothing more. No SDK manages the context, there is no settlement, and there are no broker spans. Its at-least-once delivery (a message can arrive more than once) also shows. After a rebalance (partitions moving between consumers), one record can be processed twice. That gives two process spans for one send.

**Edge cases and exceptions:**

- **Compacted topics** keep only the newest record for each key, with its headers. A consumer that rebuilds its state from the start links to whichever producer wrote last, maybe months ago. Replays from the beginning get links, never parents.
- **Header keys are case-sensitive.** `Traceparent` and `traceparent` are different headers. Make the case the same when you read, as the getter in section 5 does.

### Parent-child or span link?

Most teams are confused by this choice. Here is the rule PulsePay chose, and why.

- **Parent-child** says: "this span is part of that work, and that work is not finished until I am."
- **A link** says: "this span was started by that work, or is related to it, but it is its own work."

```mermaid
flowchart TB
  Start{"New work starts from<br/>a stored or received context"} --> Q1{"How many causes<br/>does it have?"}
  Q1 -->|"exactly one"| Q2{"Is the delay short and is it<br/>part of the same user action?"}
  Q1 -->|"many, a batch or fan-in"| LinkMany["New root span or receive span<br/>plus one link per cause"]
  Q2 -->|"yes"| Parent["Parent-child<br/>same trace id"]
  Q2 -->|"no, hours later or a replay"| Q3{"Would joining the trace<br/>distort its duration or sampling?"}
  Q3 -->|"yes"| LinkOne["New trace<br/>with one link to the cause"]
  Q3 -->|"no"| Parent
  Parent --> Query["Queries follow parent ids"]
  LinkOne --> Query2["Queries follow links"]
  LinkMany --> Query2
```

*One cause and a short gap: use a parent. Many causes, or a gap that would make the first trace look wrong: use a link.*

How PulsePay uses this rule:

| Boundary | Choice | Why |
|---|---|---|
| HTTP and gRPC calls | Parent | One cause, synchronous |
| Outbox row to publish span | Parent | One cause; the publish is a continuation of the payout request, usually within seconds |
| Service Bus message to its process span | Parent, plus a link to the receive span | One cause per message; the payout trace should run from click to bank |
| Batch receive span (50 messages) | Root, with 50 links | Fifty causes; it can't have fifty parents |
| Kafka poll of 500 records | Root, with links (or none, if a per-record span carries the parent) | Same reason; links per record can be costly, so the per-record span carries the meaning |
| Nightly reconciliation job | Root, with a link to the scheduler trigger | The job's own work is the unit; its trace shouldn't be part of last night's scheduler |
| Payout retried from the dead-letter queue days later | New root with a link to the original message context | Joining a three-day-old trace would make its duration three days and confuse every latency view |
| Fan-in: settlement file built from 4,000 payouts | Root, with links up to a cap, then a count attribute | You can't usefully attach 4,000 links; record the count and the IDs elsewhere |

Two warnings:

- **Back ends do not all show links well.** Application Insights' transaction view follows the operation ID (the trace ID). Links are exported as a custom property that you follow with KQL. Shape only — check your exporter version.
- **Sampling treats a linked root as a new trace** with its own decision. So a payout trace can be kept while the batch trace that processed it is dropped. To keep both, sample on a business attribute. [Chapter 2](#sre-otel) covers the sampling choices.

**In plain English:** when new work starts from an old context, you choose. You can join the old trace (parent), or start a new trace that points back to it (link). If there is one cause and it is the same user action, join. If there are many causes, or it happens much later, point back.

**The everyday analogy:** a hospital visit record and a referral letter.

- A blood test taken during today's visit goes into today's record.
- A course of physiotherapy that starts three weeks later gets its own record, with a letter that mentions today's visit.
- If you put six weeks of physio into today's record, today's visit would look six weeks long.

**A worked example: two ways to replay one payout.** A payout with a bad IBAN goes to the dead-letter queue at 16:02 on a Monday. The merchant corrects their details, and it is replayed (sent again) at 14:40 on Thursday.

| | Replay as a child of the original | Replay as a new root with a link |
|---|---|---|
| The original trace's duration | About 70 hours | A few seconds, unchanged |
| Latency views built on trace duration | A p99.9 measured in days | Unaffected |
| Tail sampling | Thursday's spans miss Monday's decision window | Own decision; kept by the payout attribute rule |
| Finding it | One trace | KQL 1 by business key returns two operation IDs |

> **Boundary check:** this rule is a default, not a law. If your back end cannot follow links at all, a parent may be the only way anyone finds the connection. Then you accept wrong durations on that path. Write it down as an exception in the propagation contract (the agreed rules). Then it is a decision, not a slow accident.

**Edge cases and exceptions:**

- **Short delay, many causes.** A debounce (waiting a moment to group events) joins five events from the last second into one new calculation. It still uses links: there are five causes, however small the gap.
- **Long delay, one cause.** A payout waits 20 minutes in a scheduled message for the bank's cut-off time. It is arguably the same user action. PulsePay keeps it as a parent. It relies on the attribute rule in tail sampling (deciding after the trace ends), not on the decision window (how long the sampler waits).

> **Mini-challenge:** `notification-worker` receives a Service Bus message saying "payout completed". It sends one email and one SMS. Forty seconds later, the SMS provider calls PulsePay back by webhook (a call from their server to yours) with a delivery receipt. Where do you use a parent, and where a link?
>
> <details><summary>Answer</summary>
>
> - **The process span for the message:** its parent comes from the message's `Diagnostic-Id`. It has one cause and is part of the payout's story.
> - **The email and SMS client spans:** children of the process span, because they are synchronous calls.
> - **The webhook:** a new server span in a new trace, because the provider will not send your `traceparent` back.
>
> You can put the trace ID of the outgoing SMS span in the provider's client reference field. If it comes back in the webhook, add a link from the webhook span to it. That is a link, not a parent. The provider's callback is a separate action, and it may arrive minutes or hours later.
>
> </details>

### Background workers, outboxes and scheduled jobs

Queues at least have a standard place for the logbook. Your own tables and jobs do not, so you add one.

**The transactional outbox.** `payments-svc` writes the payout and an outbox row in one SQL transaction. Later, a relay publishes the outbox row to Service Bus. This is the right pattern for reliability. The services track explains why in [Observability and correlation IDs](#services-observability), and covers the outbox itself in its resilience chapter.

The tracing addition is small: **two columns** on the outbox table, `TraceParent varchar(55)` and `TraceState varchar(512)`. Fill them from the current activity when you write the row. The relay restores the context for each row before it publishes.

"Two columns?" asks Amit. "That's the whole fix?"

"That's the writing half," you say. "The relay must also read them. A logbook that nobody opens is only paper."

```mermaid
sequenceDiagram
  participant API as payments-svc request
  participant DB as Azure SQL Database
  participant Relay as Outbox relay loop
  participant SB as Service Bus queue payouts
  API->>DB: BEGIN, INSERT Payouts, INSERT Outbox with TraceParent and TraceState, COMMIT
  Note over API,DB: TraceParent is the current span, 00-4bf9...-c3d1...-01
  loop every 2 seconds
    Relay->>Relay: poll span, a root, sampled low
    Relay->>DB: SELECT TOP 50 unpublished rows
    DB-->>Relay: rows with their stored contexts
    Relay->>Relay: per row, parse TraceParent, start publish span as its child, link to poll span
    Relay->>SB: send, SDK writes Diagnostic-Id from the publish span
    Relay->>DB: mark row published
  end
```

*The relay's own regular loop is a separate, cheap trace. Each published row joins the trace of the request that created it again.*

**Table-polling workers** (a worker that picks up `Status = 'Pending'` rows) work the same way. Store the context with the work item when you create it. Restore it when you process it.

**Scheduled jobs** have no request before them at all. Examples are the nightly reconciliation, a Container Apps job on a cron schedule, an AKS `CronJob` and a Function timer trigger. Each run is a **new root trace**. Give it what it needs so you can find it:

- A fixed span name (`job reconcile-payouts`), and attributes for the run ID and the time window.
- A link to the trigger, if the trigger has a context (a pipeline run, a scheduled message).
- One span per item, linked to the item's stored context. When reconciliation finds a mismatch, the 03:10 page should carry a link to the payout's first trace. For example, Anjali would have opened the florist's Monday request from her bed, with one tap.

**Fire-and-forget** (`Task.Run`, a Python thread) means starting work and not waiting for it. Teams rarely plan for it.

- In .NET, the activity passes into `Task.Run`, and then lives longer than its parent.
- In Python, `contextvars` pass into `asyncio` tasks, but not into threads you create.

The honest fix: do not fire and forget inside a request. Use a queue, where the logbook travels with the work.

**In plain English:** when your own code puts work in a table or schedules it for later, no SDK carries the context for you. Add a column (or an argument) for it, and read it back when the work starts again.

**The everyday analogy:** a handover between nurses. The night nurse does not just leave. She writes the chart: what was done, what is still to do, the case number. The day nurse reads it before touching anything. An outbox row without a `TraceParent` column is like a patient in a bed with no chart.

**A worked example: three rows, three results.** The relay reads the table and finds three rows (illustrative):

| Row | `TraceParent` | The publish span becomes |
|---|---|---|
| A payout written two seconds ago | `00-4bf9...-c3d1...-01` | A child of `CreatePayout`, in the payout's trace |
| A refund written before the migration | null | A child of the poll span (the fallback in the code section) |
| A payout written under an unsampled request | `00-77e0...-a91b...-00` | Not recorded by a parent-based sampler, but still published |

The third row is the tricky one. The message is sent with its context, so the worker drops its spans too, which is consistent. The business key in the logs is then the only clue. That is why the business key is required.

> **Boundary check:** a stored context points to a trace that may no longer exist in the back end. Retention (how long data is kept) and sampling both decide if there is anything to find. So for work that starts again after weeks, store the business key too. The trace link alone will point at nothing.

**Edge cases and exceptions:**

- **Bulk inserts.** A job inserts 10,000 work items at once and writes its own context into every row. Now every item claims the same parent. Use a link instead, or store a context per item if each item has its own cause.
- **Rows put back by a person.** An operator puts a row back in the queue from an admin screen. Store the admin request's context, and keep the old one as a link. Then the trace shows who sent it again.

### The gap between client and server spans

A client span times a call from the caller's side. A server span times the work from the receiver's side. The client span is normally longer, and a large difference tells you something.

Say PulsePay's checkout shows 900 ms for a call, and the server span shows 60 ms. The missing time is mostly waiting that no span names. It can be in three places:

- **Before sending:** the request waits for a free connection in the caller's pool.
- **On the way:** name lookup, a new secure connection, a proxy, or a large body.
- **Before handling:** the request has reached the server, but waits for a free worker or thread.

A gap that grows only under load points to a queue at one end. Look at connection wait time in the caller, and request queue length in the server. A gap only on first calls points to connection setup.

Compare span lengths, not start times. Two machines' clocks can differ, so the server span may even seem to start before the client span.

Add a metric or span for the wait you find. After the fix, the gap should shrink at the same traffic.

### Database spans

Database calls are synchronous. So the driver instrumentation creates a `CLIENT` span as a child of the current span. In .NET this is `OpenTelemetry.Instrumentation.SqlClient` (or the EF Core one; choose one, or you count twice). There are similar packages for `pyodbc`, `psycopg`, SQLAlchemy, `mssql` and `pg`.

Things that go wrong with database spans:

- **Attribute names changed.** The database semantic conventions became stable with new names (`db.system.name`, `db.namespace`, `db.query.text`, `db.operation.name`). Many instrumentations still send the older `db.system` and `db.statement`. Fix the conventions version, and write queries that accept both while you move over. Check the current docs for the opt-in setting of your instrumentation.
- **Query text and personal data.** Record SQL text only if it is **parameterised** (values passed separately). SQL built by joining strings puts IBANs into traces. Never record parameter values.
- **The span shows time, not the reason.** A 1,200 ms span does not say if it was a lock wait, a log flush or a bad plan. You need the database's own evidence.
- **Joining a trace to the database's view.** You may want to find the trace's query in Query Store or in `sys.dm_exec_requests`. To do that, put the trace context into the database session. There are three ways, and each has a catch:
  - `SET CONTEXT_INFO` with the trace and span IDs (24 of its 128 bytes) at the start of each unit of work. *Other* sessions can see it in `sys.dm_exec_requests` and `sys.dm_exec_sessions`, and Extended Events can capture it. So a DBA (database administrator) who looks at a blocking chain can see which trace each blocked request belongs to.
  - `sp_set_session_context` with a `traceparent` key. It holds more, but only the same session can read it. So it helps auditing triggers and procedures, not someone else's blocking query.
  - A comment in the SQL text, in the style of **sqlcommenter** (an OpenTelemetry project that adds `/*traceparent='00-...'*/` to queries). It shows wherever the text shows. But a different comment for each trace can make each statement look new to plan caching and Query Store. Check the docs before you use it on busy SQL Server or Azure SQL queries.
  - Whichever you choose, set it **for each unit of work**. Pooled connections (connections kept open and reused) are used again, so a value set once per connection will tag the wrong trace.

Anjali looks at a 1,200 ms span. "So the query is slow?"

"Somebody waited 1,200 ms," says Amit. "The span doesn't say for what. For example, it could be a lock that another screen holds. Ask the database."

**In plain English:** every SQL call becomes a span with its time and (cleaned) query text. You can also put the trace ID on the database session. Then the database's own tools can point back to the trace.

**The everyday analogy:** order tickets in a restaurant kitchen. The chef can see that a dish is slow. But the chef only knows which table is waiting if the ticket has the table number. But pooled connections are reused, like a ticket that stays on the rail. An old table number is worse than none, so set it for each unit of work.

**A worked example: the 1.2-second lock.**

- The demo trace shows `SELECT balance WITH UPDLOCK` taking 1,210 ms. This says "slow" and nothing more.
- With `CONTEXT_INFO` set, you run the blocking query from the code section during a repeat test.
- It shows the payout's session waiting on `LCK_M_U`.
- Its `blocking_session_id` leads to a trace from the dashboard's balance refresh.

Two traces and one lock. The cause is found in minutes, without reading code.

> **Boundary check:** a SQL span measures what the client saw. This includes the network and any wait for a pooled connection. If a span is slow but the query is fast in Query Store, look at the pool or the network, not the database. Also, work the database does on its own (triggers, change tracking, index maintenance) has no trace context at all.

**Edge cases and exceptions:**

- **Batched commands.** EF Core can send several statements in one trip. Then one span covers them all, and it cannot say which insert was slow.
- **Stored procedures** show as one `EXEC` span. Session context and Query Store are the only ways to see inside.

> 🔗 **Deep dive:** once the trace takes you to a slow SQL span, the Databases track shows how to investigate. See [Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock) for lock waits like the one in the flamegraph (timeline picture) below. See [Parameter sniffing, step by step](#db-execution-plans/h-parameter-sniffing-step-by-step) for plans that are fast for one merchant and slow for another.

### Browser to backend: the JavaScript SDK and CORS

The merchant's click is where the payout really starts, so the trace should start there too. In the browser you have two choices:

- **OpenTelemetry for the web** (`@opentelemetry/sdk-trace-web` with the `fetch` and XHR instrumentations). It sends OTLP (the OpenTelemetry data format) to a Collector endpoint for browser traffic.
- **The Application Insights JavaScript SDK** (`@microsoft/applicationinsights-web`). It sends page views, dependencies and exceptions straight to Application Insights. In W3C `distributedTracingMode` it adds `traceparent`. Check the defaults in your version.

With both, the browser **does not add `traceparent` to a request to another origin unless you list that origin**. This stops trace IDs from leaking to other companies. The setting is `propagateTraceHeaderCorsUrls` in OpenTelemetry web. In the Application Insights SDK it is `enableCorsCorrelation` and `correlationHeaderDomains`.

Then CORS also has a say. `traceparent` is not on the CORS safe list of headers. So the call causes a **preflight**, and the API must list `traceparent` and `tracestate` in `Access-Control-Allow-Headers`. If it does not, the browser blocks the request completely. This is why PulsePay's frontend team turned the header off.

```mermaid
sequenceDiagram
  participant U as Merchant dashboard in the browser
  participant FD as Azure Front Door
  participant API as merchant-api
  U->>U: user presses Request payout, interaction span, fetch span 2b7e
  U->>FD: OPTIONS preflight, Access-Control-Request-Headers authorization, content-type, traceparent
  FD->>API: OPTIONS forwarded
  API-->>FD: 204, Allow-Origin dashboard origin, Allow-Headers includes traceparent and tracestate
  FD-->>U: preflight OK, cached for Max-Age seconds
  U->>FD: POST /v1/payouts with traceparent 00-91ac...-2b7e...-01
  FD->>API: POST with headers intact
  API->>API: extract, SERVER span is a child of the browser fetch span
  API-->>U: 201, Access-Control-Expose-Headers lets the page read traceresponse
```

*Two settings must agree: the SDK's list of origins that get the header, and the API's list of headers it accepts. If either is wrong, you lose the trace, or the whole request.*

Some points about browsers:

- **Cache the preflight** with `Access-Control-Max-Age`, or every API call costs an extra trip. Browsers limit the value. Check the current limits.
- **Server-rendered pages** can give the server's context to the browser in a `<meta name="traceparent">` tag. In OpenTelemetry web, the document-load instrumentation reads it. Then the page load and the server render share one trace.
- **Show the trace ID to support.** When an API call fails, show the trace ID (or a short code that maps to it) in the error message. A merchant who reads "reference 91ac3f" to Kavya's support team saves an hour of searching. The `traceresponse` header (a W3C draft) or your own response header can send it back.
- **Choose the browser sample rate with care.** A parent-based sampler in the API follows the browser's choice. So the browser's rate becomes your trace rate for that path.

**In plain English:** to start the trace at the user's click, the browser must send `traceparent` to your API. Browsers treat it as a non-standard header. So the API must first say "yes, I accept that header" in a preflight.

**The everyday analogy:** a visa check before a flight. The traveller carries an extra document, and the airline checks if the destination accepts it. If it is not on the list, the traveller does not fly at all. They do not arrive without the document; they do not arrive. But a successful check is cached for `Max-Age` seconds, so frequent travellers are not checked every time.

**A worked example: break 1, before and after.**

| | Before | After |
|---|---|---|
| The API's `Access-Control-Allow-Headers` | `authorization, content-type` | Adds `traceparent, tracestate` |
| What the browser does | Blocks the POST; a CORS error in the console | Sends the POST with the header |
| Server-side telemetry | Nothing: the POST never arrived | A `SERVER` span whose parent is the browser's fetch span |

The frontend team turned off the header as a quick fix. The POST worked again, but every trace then started at the API.

> **Boundary check:** browser data shows only what one user's device saw, through ad blockers, weak Wi-Fi and closed tabs. Spans from tabs that close during a request never arrive. So browser data makes things look more successful than they are. Use it to connect traces and to see delay on the user's side, not as an SLI (service quality measure) by itself.

**Edge cases and exceptions:**

- **Ad blockers** block requests to well-known telemetry addresses. Serve the browser OTLP endpoint from your own domain, and still expect some loss.
- **Same-origin calls** need no preflight. If you serve the API on the dashboard's own host (a path on one Front Door endpoint), the CORS step disappears.
- **Credentials and wildcards.** When credentials are allowed, CORS does not accept `*` for origins or headers. List them one by one, as the API Management policy in the code section does.

> **Mini-challenge:** API Management handles CORS for `merchant-api`. A developer adds `traceparent` to the ASP.NET Core CORS policy and deploys. The browser still blocks the POST. Why?
>
> <details><summary>Answer</summary>
>
> API Management answers the preflight itself, using its own `cors` policy. So the backend's policy is never read. Add `traceparent` and `tracestate` to the `allowed-headers` list in the API Management policy too, as section 7 of the implementation shows.
>
> </details>

### One trace, from click to SQL

By week 4 of month 1, every break on the payout path is fixed. Kiran asks for a demo: one payout, one trace, and a flamegraph (a picture of the spans over time) that the CTO, **Vikram**, can read without help. Here is what it showed (times come from the trace, rounded):

```mermaid
gantt
  title One payout trace, from the click to the bank call
  dateFormat x
  axisFormat %S.%L
  section Browser
  User presses Request payout, fetch POST v1 payouts :b1, 0, 1420ms
  section merchant-api
  SERVER POST v1 payouts :m1, 40, 1360ms
  Validate merchant and limits :m2, 45, 20ms
  CLIENT gRPC CreatePayout :m3, 65, 1320ms
  section payments-svc
  SERVER CreatePayout :p1, 75, 1300ms
  SQL BEGIN and SELECT balance WITH UPDLOCK :p2, 80, 1210ms
  SQL INSERT Payouts and Outbox, COMMIT :p3, 1290, 70ms
  section Outbox relay
  publish payout, child of CreatePayout :r1, 1900, 60ms
  section Service Bus
  Queue wait for payouts :q1, 1960, 740ms
  section payout-worker
  CONSUMER process payouts :w1, 2700, 700ms
  Validate IBAN :w2, 2705, 15ms
  SQL UPDATE Payouts SET Status Sent :w3, 2725, 40ms
  CLIENT bank payout API :w4, 2770, 600ms
  settle complete :w5, 3375, 20ms
```

*The click took 1.4 seconds, and 1.2 of them were one SQL statement waiting for a lock. Nobody had guessed this before the trace was connected.*

Two things were clear as soon as the trace was complete:

1. **The 1.2-second lock wait.** `CreatePayout` reads the merchant's balance with `UPDLOCK`, so two payouts cannot take more money than there is. This is correct. But the dashboard's "refresh balance" call took the same lock inside a long transaction. So every payout waited behind it. The fix was in the dashboard query, not in the payout path. Before the trace went from the browser into SQL, nobody could see that the merchant's own screen was slowing the merchant's own payout.
2. **You can see queue time.** The gap between the publish span and the process span is 740 ms of waiting in the queue. Nobody had measured this before. With producer and consumer spans in the same trace, queue time is just `process.start - publish.end`, and you can chart it for each queue. You will want this number in the payouts SLO (service level objective, the target) in [Chapter 4](#sre-slos).

The same flamegraph as a critical path (the chain of steps that decides the total time), using the numbers from the gantt chart:

| Segment | Time | Share of 3,400 ms |
|---|---|---|
| API path to commit (1,210 ms of it the lock wait) | 1,360 ms | 40% |
| Waiting for the relay's next two-second poll | 540 ms | 16% |
| Publish | 60 ms | 2% |
| Queue wait | 740 ms | 22% |
| Worker (600 ms of it the bank call) | 700 ms | 21% |

The relay's poll interval (time between checks) is now a design number you can see. It adds up to two seconds to every payout.

> **Boundary check:** one trace is one sample. The lock wait was real for this payout. To know if it is normal, you need the same span's percentiles across thousands of traces, or a histogram metric. Never tune from one flamegraph. Also, treat the gap between browser and server spans as approximate, because the browser uses the user's clock.

> **Interview tip:** you may be asked "how do you trace through a message queue?". Do not stop at "put the trace ID in a header". Say all of this:
>
> - context for each message, in application properties or headers;
> - a process span for each message;
> - **a parent for one cause, links for batches**;
> - settlement as part of the trace;
> - a production check that counts orphaned consumer spans.
>
> This shows that you have run it, not only read about it.

### What breaks propagation

Every break PulsePay found belongs to one of a few groups. The services track lists the common causes in [What breaks propagation (the usual suspects)](#services-observability/h-what-breaks-propagation-the-usual-suspects). The groups below are the ones you meet in async work.

```mermaid
mindmap
  root((What breaks propagation))
    Inject missing
      Custom HTTP or socket client
      Kafka producer with no propagator
      Outbox row without a context column
      Azure SDK tracing switched off
    Extract missing
      Custom receive loop
      Batch handler with one span
      Webhook from a third party
      Scheduled job with no trigger link
    Context not current
      Span started but not activated
      Thread created without copying context
      Callback library loses async context
    Format mismatch
      Old Request-Id propagator
      B3 on one side W3C on the other
      Bytes vs string in Kafka headers
      Uppercase gRPC metadata keys
    Stripped in transit
      Proxy header allow-list
      CORS blocks traceparent
      Message copied by a tool that drops properties
    Sampled away
      Linked root sampled out
      Different samplers per service
```

*Six groups. Each has a test that catches it before production does.*

Here are the 41 edges from the review, by group:

- **Extract missing:** the 13 custom receive loops and 3 scheduled jobs.
- **Inject missing:** the 8 outbox relays.
- **Inject missing or format mismatch:** the 6 Kafka edges.
- **Context not current:** the 5 fire-and-forget calls.
- **Removed on the way, or never set up:** the 4 browser edges (CORS or configuration).
- **Extract missing, because of how they work:** the 2 webhooks.

"Thirteen receive loops," says Manoj. "That's the biggest group. We start there."

"We start with the payout path," says Kiran. "It has only four breaks, but one of them hides the next. Thirteen repaired loops don't help the florist if the outbox still drops the baton."

> **Boundary check:** the group tells you where to look, not what to do. You can never make a webhook send your context back, so it needs a link through a matching ID field. A receive loop just needs an extract. Also, fixing an outer break often shows an inner one. Once the outbox carried context, the worker's batch span became the visible break. Run the end-to-end test again after each fix.

### Testing propagation like a contract

Propagation fails silently. There is no error, no request fails, and each service's telemetry (the data it sends about itself) looks healthy. So you test it like an API contract, at three levels:

1. **Unit tests with an in-memory exporter.** Run producer and consumer in one test process. Check that the consumer's span has the producer's trace ID, and that its child spans attach to it.
2. **An end-to-end trace test.** In pre-production, a synthetic (test) payout runs the real path from the browser to a fake bank. The test queries the trace store for the returned trace ID. It fails if any expected service is missing.
3. **A production propagation SLI.** This is the **orphan rate**: consumer and job spans with no parent and no link, per service, per day. A library upgrade, a new queue or a proxy rule shows as a sudden jump. For example, a worker that goes from 0.5% to 30% in one night has lost its baton.

```mermaid
flowchart LR
  subgraph PR["Pull request"]
    U1["Unit test<br/>in-memory exporter"]
    U2["Propagator config test<br/>W3C plus baggage"]
  end
  subgraph PreProd["Pre-production"]
    E2E["Synthetic payout<br/>browser to fake bank"]
    Assert["Assert one trace id<br/>covers every service"]
  end
  subgraph Prod["Production"]
    Orph["Orphan rate per service<br/>KQL, daily"]
    Alert["Alert on step change"]
  end
  U1 --> E2E
  U2 --> E2E
  E2E --> Assert
  Assert --> Orph
  Orph --> Alert
```

*Three nets with different holes. Unit tests catch code mistakes. The end-to-end test catches configuration mistakes. The orphan rate catches everything else.*

"My unit tests are green," says Amit. "Do I really need the slow test too?"

"Does your unit test open a browser?" asks Manoj.

"No."

"Then it can't see break 1. That one was a CORS setting, not code."

> **Try this yourself:** choose one queue in a system you know. From a test tool, send one message with a known trace ID. Then search your trace back end for that trace ID and count the services that appear. If only the producer appears, you have found your first broken edge. You have also built the start of your end-to-end test.

**The everyday analogy:** smoke alarms. You press the test button (the unit test). You run a fire drill (the end-to-end test). And you have a panel that warns you when an alarm has gone quiet (the orphan rate).

> **Boundary check:** tests only prove propagation on the paths they run. The synthetic payout covers the normal path. So a dead-letter, a replay or a rare message type can still break without anyone seeing. The orphan rate covers every path, but only for the consumers listed in the query. Use an always-on sampler in unit tests, or they fail at random.

### Work that nobody waits for leaves no trace

**Fire-and-forget** means you start a task and move on without waiting. The request finishes and looks successful. If the task fails later, no one is told.

**An everyday example:** you drop a note on a desk and leave. You don't know if it was read or fell behind the desk.

Two things go wrong:

1. **Errors disappear.** In .NET, a failure is stored in the task. If nothing awaits it, the request shows no error and often no useful log.
2. **Work is lost on shutdown.** A deploy or scale in stops the process. Unfinished tasks in memory are gone.

Choose by how much the work matters:

| The work | Do this |
|---|---|
| Must happen, such as a legal record | Await it, or save it with the business change in an outbox and send it later |
| Can be late, but not lost | Put it on a durable queue |
| Nice to have | A background service with error logging, a failure counter and a clean stop |

An **outbox** is a table where you save the message in the same database transaction as the change. A relay sends it afterwards, and retries until it succeeds.

For illustration, PulsePay writes an audit record with `_ = SaveAuditAsync(payment);`. A short database problem loses 40 records, while every payment reports success. Nobody sees it until an auditor counts both.

So also compare counts: payments against audit records, each day. A gap is your alarm.

**The mistake people make:** wrapping the call in `Task.Run` to "make it safe". It still isn't awaited, and it's still only in memory.

## Boundaries, trade-offs and anti-patterns

A context column costs a few bytes. A trace of everything costs real money. So decide first where a trail is worth it.

### When to use it

- **Every synchronous call between your services**, always.
- **Every message that carries business work.** If a customer could ask "what happened to my X?", the message needs context. For example, the florist's finance director asked it twice before 09:00.
- **Every outbox and work table** where someone may later ask about a row. It is two columns and a few bytes per row.
- **Every scheduled job**, as a root span with a fixed name and links to its causes.
- **The browser**, for actions that move money: checkout, payment links and the dashboard's payout actions.
- **Database spans** on every service, with cleaned query text. Most of the time is usually spent there.

### When NOT to use it

- **Do not put IDs with very many values (high cardinality) in metric labels just because they are on the span.** `payout.id` belongs on spans and logs. It must never become a metric dimension. The same mistake, with `MerchantId`, made PulsePay's number of metric series explode in week 1 ([Chapter 1](#sre-pillars)).
- **Do not trace at 100% to make async traces "complete".** The answer is consistent sampling decisions, not keeping everything. Every Kafka record on a stream of 50,000 per second costs money, and that is not observability (seeing inside your system).
- **Do not stretch one trace over days.** Examples: a dead-letter replay three days later, a monthly settlement run, a refund one week after the payment. Use a new trace with a link. A three-day trace breaks duration views, latency percentiles and sampling buffers.
- **Do not link everything to everything.** A settlement batch made from 4,000 payouts does not need 4,000 links. Limit the links (PulsePay uses 128). Record the full count as an attribute, and keep the full list of IDs in the business data.
- **Do not use baggage to move data around.** It goes everywhere, including to other companies. Use only short, non-sensitive keys from the allow-list.
- **Do not build a nice-looking "service map" and say the job is done.** A map can show every service connected and still hide a problem. A consumer may start a new trace for each message. The map draws the line from the broker's dependency span, not from a connected trace. Measure the orphan rate instead.

Seema has the bill open. "Be honest," she says. "If we had paid for 100% of the traces, would we have found the payout sooner?"

"No," says Kiran. "The trace was cut. We'd have kept every single piece of a cut trace."

### Hard boundaries and costs

- **Message size.** Context adds about 100 to 200 bytes per message. This is very small compared with Service Bus Standard's 256 KB, but limit `tracestate` and `baggage`.
- **Span volume.** One span per message multiplies your span count by the message rate. Plan the budget for it, and use parent-based sampling.
- **Link limits.** SDKs limit the links per span (128 by default in several SDKs; check yours). Extra links are dropped silently.
- **Back-end support for links.** Not every trace viewer shows links well. Application Insights stores them as a property that you follow with KQL. Plan your investigation queries for that.
- **Sampling consistency.** Tail sampling needs the whole trace on one Collector instance (route by trace ID). It cannot see across a link. To keep linked traces together, decide using a business attribute that both carry.
- **Clock skew (machine clocks that differ).** Queue time between two machines can be slightly negative. Treat small negative values as zero.
- **Personal data.** Payout and merchant IDs in spans are personal data in the EU. How long `law-pulsepay-prod` keeps them is a legal compliance decision, not only Seema's cost decision.
- **Library changes.** SDK switches, package names and semantic conventions change between versions. Fix the versions, and let the end-to-end test catch problems.

> **Watch out!** The most dangerous propagation bug is one that **works halfway**. A consumer extracts context but does not make it current. The process span then has the right parent. But every database and HTTP child span attaches to the *old* current span (often the receive span, or nothing). The trace looks connected at the top and empty below. Unit-test the child spans, not only the process span.

> **Mini-challenge:** a team lead wants to keep 100% of traces for a week "to prove our traces are connected". What do you suggest instead?
>
> <details><summary>Answer</summary>
>
> You do not need full sampling to check connections.
>
> - The orphan rate (KQL 2) works on sampled data, because `ItemCount` says how many spans each stored row stands for. A broken edge is just as broken at 1% as at 100%.
> - The end-to-end test proves specific paths.
>
> A week at 100% would multiply the cost of taking in data (ingestion), and still not tell you which edge is broken.
>
> </details>

## Templates, formulas and queries

Take these with you: a propagation contract, a message format, queries and a runbook. A **runbook** is a written list of steps to follow when something goes wrong.

> [!CAUTION]
> Broken propagation is silent. No request fails and no error appears, so you have to test for it and watch for it.

### Template 1: the propagation contract

Every boundary gets one row. The team that owns the producer owns the row. PulsePay's version is stored next to the service catalogue, and the end-to-end test reads it.

| Boundary | Carrier | Keys written | Writer | Reader | Relationship | Test |
|---|---|---|---|---|---|---|
| Browser to `merchant-api` | HTTP headers | `traceparent`, `tracestate` | OTel web, fetch instrumentation | ASP.NET Core instrumentation | Parent | E2E synthetic payout |
| `merchant-api` to `payments-svc` | gRPC metadata | `traceparent`, `tracestate`, `baggage` | HttpClient instrumentation | ASP.NET Core gRPC | Parent | Unit, in-memory |
| `payments-svc` request to outbox | SQL columns | `TraceParent`, `TraceState` | Repository code | Outbox relay | Parent | Unit, in-memory |
| Outbox relay to `payouts` queue | Service Bus application properties | `Diagnostic-Id`, `traceparent` | Azure SDK sender | `payout-worker` | Parent, plus link to receive span | Unit and E2E |
| `payout-worker` to DLQ tooling | Service Bus application properties | Preserved from original | Broker | DLQ replay tool | New root, link | Unit |
| `payments-svc` to `risk-events` (Event Hubs, Kafka endpoint) | Kafka headers | `traceparent`, `tracestate` | Manual inject | Python consumer | Parent per record | Unit, in-memory |
| Scheduler to `reconcile-payouts` | Job argument | `trigger_traceparent` | Container Apps job definition | Job entry point | New root, link | E2E nightly |

### Template 2: the message envelope convention

Use this for any message PulsePay sends, with any broker:

| Property | Required | Example | Notes |
|---|---|---|---|
| `Diagnostic-Id` | Yes (Service Bus, Event Hubs SDK) | `00-91ac3f...-5e02...-01` | Written by the Azure SDK; don't overwrite it |
| `traceparent` | Yes (all brokers) | Same format | Written by the SDK or by your propagator |
| `tracestate` | If present | `pp=t:payout` | Cap at 256 bytes |
| `pp-business-key` | Yes | `payout:po_8KQ2...` | The ID support will search for; also set as a span attribute |
| `pp-schema` | Yes | `payout.requested.v3` | Lets the consumer pick a handler and a span name |
| `pp-origin` | Yes | `payments-svc` | The producing service, for DLQ triage |

The business key is your backup plan. A trace will break somewhere. Then the business key on spans, logs and messages lets one query put the story together anyway. For example, a search for `payout:po_8KQ2...` finds the spans on both sides of the break.

### Formula: queue time and end-to-end latency

Take a message `m` with a producer span `P` and a consumer process span `C`:

- **Queue time** = `C.start − P.end`. For the demo payout:
  - 2,700 ms − 1,960 ms = **740 ms**.
  - This is how long the message waited.
- **End-to-end latency** = `C.end − root.start`. Here `root` is the first span of the trace (the browser click). For the demo payout:
  - 3,400 ms − 0 ms = **3.4 s**.
  - This is the total time from click to the end of the work.
- **Payout completion time** (what the payouts SLO measures) = `bank call success time − payout created time`.
  - Read it from business events, not from spans. Spans can be removed by sampling, and the SLO cannot.
  - Sampling makes traces a tool for **finding problems**, not for **counting**. [Chapter 4](#sre-slos) comes back to this.

Worked example: in one week, the `payouts` queue processed 92,000 messages. With one span per message and parent links:

- the p50 queue time (half are faster) was 0.6 s;
- the p99 (99 out of 100 are faster) was 38 s.

The p99 came only from Monday mornings. Many merchants ask for payouts after the weekend, and `payout-worker` grows from 2 to 12 replicas (copies). Because of this one number, the KEDA scaler (the tool that adds replicas) was changed to scale up early, at 07:45 on Mondays.

> **Boundary check:** you only have queue time from spans when both the producer and consumer spans were kept. So the percentiles come from the sampled part. That is fine for finding problems and wrong for an SLO. Scheduled messages wait on purpose, so subtract their scheduled time. For redelivered messages, measure to the **first** process span.

> **Mini-challenge:** a publish span ends at 09:00:00.050. The first process span starts at 09:00:02.000 and abandons the message after a bank `503`. The second starts at 09:00:32.000 and completes at 09:00:33.000. What is the queue time, and how long is it from publish to success?
>
> <details><summary>Answer</summary>
>
> Queue time to the first attempt:
>
> - 2,000 − 50 = **1,950 ms**.
>
> Publish to success:
>
> - 33,000 − 50 = **32,950 ms**.
>
> The 30-second difference is the retry. That is why the payouts SLO measures completion from business events, not from queue time alone.
>
> </details>

### KQL 1: follow a payout by business key, even across broken edges

These are workspace-based Application Insights tables in `law-pulsepay-prod`. The column names are from the `App*` tables. Property names such as `pulsepay.business_key` depend on how you set attributes.

```kusto
// Every span and log line that touched one payout, across traces
let key = "payout:po_8KQ2X9";
let window = 7d;
let ops = union
    (AppRequests     | where TimeGenerated > ago(window) | where tostring(Properties["pulsepay.business_key"]) == key),
    (AppDependencies | where TimeGenerated > ago(window) | where tostring(Properties["pulsepay.business_key"]) == key),
    (AppTraces       | where TimeGenerated > ago(window) | where tostring(Properties["pulsepay.business_key"]) == key)
  | distinct OperationId;
union AppRequests, AppDependencies, AppTraces, AppExceptions
| where TimeGenerated > ago(window)
| where OperationId in (ops)
| project TimeGenerated, OperationId, AppRoleName, ItemType = Type,
          Name = coalesce(Name, Message, ProblemId), DurationMs, Success, ResultCode, Id, ParentId
| order by TimeGenerated asc
```

The result may show **more than one** `OperationId`. That means the payout's story is in several traces. This is either by design (a link) or because something is broken. In both cases, you now have all of it.

### KQL 2: the orphan rate per consumer service

A consumer span with no parent and no link is an orphan. In Application Insights, a root request has an empty `ParentId`. In some older SDKs, its `ParentId` equals its `OperationId`. Links are in a custom property. The property name `_MS.links` used here is shape only — check what your exporter writes.

```kusto
// Share of consumer-side spans that start a trace with no link: daily, per service
let consumers = dynamic(["payout-worker", "notification-worker", "fraud-svc"]);
AppRequests
| where TimeGenerated > ago(14d)
| where AppRoleName in (consumers)
| extend IsRoot = isempty(ParentId) or ParentId == OperationId
| extend HasLink = isnotempty(tostring(Properties["_MS.links"]))
| summarize Spans = sum(ItemCount),
            Orphans = sumif(ItemCount, IsRoot and not(HasLink))
          by AppRoleName, Day = bin(TimeGenerated, 1d)
| extend OrphanRatePct = round(100.0 * Orphans / Spans, 2)
| order by AppRoleName asc, Day asc
```

Note that the query uses `sum(ItemCount)`, not `count()`. With sampling on, each stored row can stand for several spans.

PulsePay's targets:

- under 1% for queue consumers (the rest are scheduled-job roots and replays);
- a ticket for any day-over-day jump of 5 percentage points.

### KQL 3: queue time per queue, from connected traces

```kusto
// Producer span end to consumer span start, for messages on the payouts queue
let producers = AppDependencies
  | where TimeGenerated > ago(1d)
  | where DependencyType == "Queue Message | Azure Service Bus" or Name startswith "send"
  | where tostring(Properties["messaging.destination.name"]) == "payouts"
  | project OperationId, ProducerSpanId = Id, ProducerEnd = TimeGenerated + totimespan(DurationMs * 1ms);
let consumers = AppRequests
  | where TimeGenerated > ago(1d)
  | where AppRoleName == "payout-worker"
  | project OperationId, ParentId, ConsumerStart = TimeGenerated;
producers
| join kind=inner consumers on OperationId
| extend QueueMs = max_of(0.0, (ConsumerStart - ProducerEnd) / 1ms)
| summarize p50 = percentile(QueueMs, 50), p95 = percentile(QueueMs, 95), p99 = percentile(QueueMs, 99), n = count()
          by bin(ConsumerStart, 1h)
| render timechart
```

The `DependencyType` value for Service Bus and the attribute that holds the queue name differ between SDK and exporter versions. First run `AppDependencies | where AppRoleName == "payments-svc" | summarize count() by DependencyType, Name`, and change the query to match.

The `max_of(0.0, ...)` turns small negative values from clock skew into zero. [Chapter 7](#sre-kql) covers deeper KQL methods (joins at scale, `make-series`, anomaly detection).

### KQL 4: log lines with no trace context

The month-1 warning had no trace ID. This query finds services that still do that:

```kusto
AppTraces
| where TimeGenerated > ago(1d)
| summarize Lines = sum(ItemCount),
            NoTrace = sumif(ItemCount, isempty(OperationId))
          by AppRoleName
| extend NoTracePct = round(100.0 * NoTrace / Lines, 1)
| where NoTracePct > 5
| order by NoTracePct desc
```

### Collector: keep a trace together for tail sampling

When the Collector does tail sampling, every span of a trace must reach the same sampling instance. PulsePay runs a two-level Collector on AKS:

- a load-balancing level that routes by trace ID;
- a sampling level.

Shape only — check the current component names and options in the Collector contrib distribution. The full pipeline design is in [Chapter 2](#sre-otel).

```yaml
# Tier 1: route spans by trace id so each trace lands on one sampler
exporters:
  loadbalancing:
    routing_key: traceID
    protocol:
      otlp:
        tls:
          insecure: true
    resolver:
      k8s:
        service: otel-sampler.observability
        ports: [4317]

# Tier 2 (separate deployment): tail sampling that always keeps money-moving traces
processors:
  tail_sampling:
    decision_wait: 10s
    num_traces: 30000
    policies:
      - name: errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: payouts-always
        type: string_attribute
        string_attribute: { key: pulsepay.flow, values: [payout, refund] }
      - name: slow
        type: latency
        latency: { threshold_ms: 800 }
      - name: baseline
        type: probabilistic
        probabilistic: { sampling_percentage: 1 }
```

The `decision_wait` is the problem for async flows. A consumer span that arrives 38 seconds after its producer misses the 10-second decision window, so it is decided alone. For long queues, keep money-moving flows by attribute (this works on each span alone). Do not depend on the whole trace arriving inside the window.

### Runbook: "the trace stops at the queue"

1. **Check that it is a break, not a delay.** Search the consumer's spans for the business key (KQL 1). If they are in a different trace, propagation is broken. If they do not exist at all, the message may still be in the queue or in the DLQ. Check the queue's active and dead-letter counts.
2. **Check the message.** Peek (look without removing) a message with Service Bus Explorer in the portal, or in code, and look at its application properties. No `Diagnostic-Id` or `traceparent` means the **producer** is not injecting. Possible causes: Azure SDK tracing is off, a custom sender, or the outbox has no context columns.
3. **Context is there, but the consumer is an orphan.** The **consumer** is not extracting. Possible causes: a custom receive loop, a batch handler, or an SDK version without tracing on. Check that it uses the SDK's processor and that the Azure SDK activity sources are registered.
4. **The consumer span is connected, but children are missing.** The context is extracted but not made **current**. Look for a span started without `start_as_current_span` (Python), or one that is not the current `Activity` (.NET).
5. **Everything connects in test but breaks in production.** Look at what is different. It could be a proxy, a sampler setting, a library version, or a feature flag that uses a different sender.
6. **Fix it.** Then add the edge to the end-to-end test and the propagation contract table, and watch the orphan rate drop.

## Azure and code implementation

In every block, look for one of two things: the line that writes the context down, or the line that reads it back. The code is for .NET, Python and the browser.

PulsePay's services send OpenTelemetry data to the Collector on AKS (using OTLP). The Collector sends it to `appi-pulsepay`, which stores it in `law-pulsepay-prod`. You see only the propagation parts here. [Chapter 2](#sre-otel) covers the SDK, exporter and Collector set-up.

A note on distributions (ready-made packages of the SDK).

- Microsoft now points **new** .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (`Microsoft.OpenTelemetry`, `@microsoft/opentelemetry`, `microsoft-opentelemetry`). Its GA (generally available) status is unconfirmed, so check the current docs.
- Teams on the **Azure Monitor OpenTelemetry Distro** do not need to do anything, and Java stays on it.

Propagation is the same in both. So the code uses the Azure Monitor Distro, or plain OpenTelemetry with OTLP, whose APIs are stable.

### 1. .NET: one tracer set-up that crosses every boundary

```csharp
// payments-svc Program.cs
using System.Diagnostics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

// Older Azure SDK versions need this switch before their ActivitySources emit spans.
// Shape only — check whether your Azure.Messaging.ServiceBus version still needs it.
AppContext.SetSwitch("Azure.Experimental.EnableActivitySource", true);

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService(
        serviceName: "payments-svc",
        serviceNamespace: "pulsepay",
        serviceVersion: typeof(Program).Assembly.GetName().Version?.ToString()))
    .WithTracing(t => t
        .AddSource(Telemetry.SourceName)          // "PulsePay.Payments": our own spans
        .AddSource("Azure.*")                     // Azure SDK spans: Service Bus, Event Hubs, Storage
        .AddAspNetCoreInstrumentation()           // server spans for HTTP and gRPC
        .AddHttpClientInstrumentation()           // client spans, injects traceparent
        .AddGrpcClientInstrumentation()           // rpc.* attributes on gRPC client spans
        .AddSqlClientInstrumentation(o => o.RecordException = true) // option names vary by version
        .AddOtlpExporter());                      // to the Collector

// Alternative: builder.Services.AddOpenTelemetry().UseAzureMonitor();
// The Azure Monitor Distro already adds ASP.NET Core, HttpClient and SqlClient instrumentation
// and Azure SDK sources. Don't add them twice.

var app = builder.Build();
app.Run();

public static class Telemetry
{
    public const string SourceName = "PulsePay.Payments";
    public static readonly ActivitySource Source = new(SourceName);
}
```

### 2. .NET: the outbox writes the baton down, the relay picks it up

The write side, in the same transaction as the payout:

```csharp
public async Task<Guid> CreatePayoutAsync(CreatePayout cmd, CancellationToken ct)
{
    var payoutId = Guid.NewGuid();
    var businessKey = $"payout:{payoutId:N}";
    Activity.Current?.SetTag("pulsepay.business_key", businessKey);
    Activity.Current?.SetTag("pulsepay.flow", "payout");

    await using var tx = await _db.Database.BeginTransactionAsync(ct);
    _db.Payouts.Add(new Payout(payoutId, cmd.MerchantId, cmd.Amount, cmd.Currency, PayoutStatus.Queued));
    _db.Outbox.Add(new OutboxMessage
    {
        Id = Guid.NewGuid(),
        Type = "payout.requested.v3",
        BusinessKey = businessKey,
        Payload = JsonSerializer.Serialize(new PayoutRequested(payoutId, cmd.MerchantId, cmd.Amount, cmd.Currency)),
        // The baton, written down. Activity.Id is W3C format by default on modern .NET.
        TraceParent = Activity.Current?.Id,
        TraceState = Activity.Current?.TraceStateString
    });
    await _db.SaveChangesAsync(ct);
    await tx.CommitAsync(ct);
    return payoutId;
}
```

Next, the relay. Its poll loop is its own cheap root trace. Each row's publish span joins the request's trace again. The context is written into the message by the Azure SDK (`Diagnostic-Id`) and also by our code (`traceparent`, `tracestate`), so any consumer can read it.

```csharp
using System.Diagnostics;
using Azure.Messaging.ServiceBus;
using OpenTelemetry;
using OpenTelemetry.Context.Propagation;

public sealed class OutboxRelay(IServiceScopeFactory scopes, ServiceBusSender sender, ILogger<OutboxRelay> log)
    : BackgroundService
{
    private static readonly TextMapPropagator Propagator = Propagators.DefaultTextMapPropagator;

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(2));
        while (await timer.WaitForNextTickAsync(stop))
        {
            try { await PublishPendingAsync(stop); }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Outbox relay cycle failed");
            }
        }
    }

    public async Task PublishPendingAsync(CancellationToken ct)
    {
        Activity.Current = null; // the poll is a root, not a child of whatever ran before
        using var poll = Telemetry.Source.StartActivity("outbox poll", ActivityKind.Internal);

        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<PaymentsDb>();
        var rows = await db.Outbox.Where(o => o.PublishedAt == null)
                                  .OrderBy(o => o.CreatedAt).Take(50).ToListAsync(ct);
        poll?.SetTag("pulsepay.outbox.batch_size", rows.Count);

        foreach (var row in rows)
        {
            // Parent: the request that created the row. Link: this poll cycle.
            ActivityContext.TryParse(row.TraceParent, row.TraceState, out var parent);
            var links = poll is null ? null : new[] { new ActivityLink(poll.Context) };

            using var publish = Telemetry.Source.StartActivity(
                "publish payouts", ActivityKind.Producer, parent, links: links);
            publish?.SetTag("messaging.system", "servicebus");
            publish?.SetTag("messaging.destination.name", "payouts");
            publish?.SetTag("pulsepay.business_key", row.BusinessKey);
            publish?.SetTag("pulsepay.flow", "payout");

            var message = new ServiceBusMessage(BinaryData.FromString(row.Payload))
            {
                MessageId = row.Id.ToString(),      // duplicate detection and idempotency
                Subject = row.Type,
                ContentType = "application/json"
            };
            message.ApplicationProperties["pp-business-key"] = row.BusinessKey;
            message.ApplicationProperties["pp-schema"] = row.Type;
            message.ApplicationProperties["pp-origin"] = "payments-svc";

            if (publish is not null)
            {
                Propagator.Inject(new PropagationContext(publish.Context, Baggage.Current),
                    message.ApplicationProperties,
                    static (props, key, value) => props[key] = value);
            }

            await sender.SendMessageAsync(message, ct); // the SDK adds Diagnostic-Id from the current activity
            row.PublishedAt = DateTimeOffset.UtcNow;
        }
        await db.SaveChangesAsync(ct);
    }
}
```

> **Watch out!** `ActivitySource.StartActivity(name, kind, parentContext)` uses `Activity.Current` as the parent when `parentContext` is `default`. If a row has no stored context (rows written before the change), the publish span becomes a child of the poll span. That is the right fallback. But without `Activity.Current = null` before the poll, the poll itself would be a child of whatever ran last on that thread.

### 3. .NET: consumers, with the SDK processor and with a hand-written batch loop

With `ServiceBusProcessor`, the SDK starts the process span from the message's context for you. Your job is to add details to it and to settle on every path. `notification-worker` is a .NET service:

```csharp
var processor = client.CreateProcessor("payout-completed", new ServiceBusProcessorOptions
{
    AutoCompleteMessages = false,   // settle explicitly, on every path
    MaxConcurrentCalls = 8
});

processor.ProcessMessageAsync += async args =>
{
    // Activity.Current is the SDK's process span, connected to the message's Diagnostic-Id.
    var key = args.Message.ApplicationProperties.TryGetValue("pp-business-key", out var k) ? k as string : null;
    Activity.Current?.SetTag("pulsepay.business_key", key);

    try
    {
        await _notifier.SendPayoutEmailAsync(args.Message.Body.ToObjectFromJson<PayoutCompleted>(), args.CancellationToken);
        await args.CompleteMessageAsync(args.Message, args.CancellationToken);
    }
    catch (PermanentNotificationException ex)
    {
        Activity.Current?.AddException(ex);
        await args.DeadLetterMessageAsync(args.Message, "permanent-failure", ex.Message, args.CancellationToken);
    }
};
processor.ProcessErrorAsync += args => { _log.LogError(args.Exception, "Processor error on {Entity}", args.EntityPath); return Task.CompletedTask; };
await processor.StartProcessingAsync();
```

Thirteen of PulsePay's broken edges were hand-written batch loops. Sometimes you really need a batch loop, to process many messages at once for speed. Then use this shape:

- a receive span with links to every message;
- one process span per message, whose parent is the message's own context;
- settlement for each message.

```csharp
public async Task RunBatchLoopAsync(ServiceBusReceiver receiver, CancellationToken ct)
{
    while (!ct.IsCancellationRequested)
    {
        var batch = await receiver.ReceiveMessagesAsync(maxMessages: 50, maxWaitTime: TimeSpan.FromSeconds(5), ct);
        if (batch.Count == 0) continue;

        var contexts = batch.Select(ExtractContext).ToList();
        Activity.Current = null;
        using var receive = Source.StartActivity("receive payouts", ActivityKind.Client, default(ActivityContext),
            tags: new Dictionary<string, object?> { ["messaging.batch.message_count"] = batch.Count },
            links: contexts.Where(c => c != default).Select(c => new ActivityLink(c)));

        for (var i = 0; i < batch.Count; i++)
        {
            var message = batch[i];
            using var process = Source.StartActivity("process payouts", ActivityKind.Consumer, contexts[i],
                links: receive is null ? null : new[] { new ActivityLink(receive.Context) });
            process?.SetTag("messaging.message.id", message.MessageId);
            process?.SetTag("pulsepay.business_key", message.ApplicationProperties.GetValueOrDefault("pp-business-key"));
            try
            {
                await _handler.HandleAsync(message, ct);            // child spans attach to `process`
                await receiver.CompleteMessageAsync(message, ct);
            }
            catch (PermanentPayoutException ex)
            {
                process?.SetStatus(ActivityStatusCode.Error, ex.Reason);
                process?.AddException(ex);
                await receiver.DeadLetterMessageAsync(message, ex.Reason, ex.Message, ct);
            }
            catch (Exception ex)
            {
                process?.SetStatus(ActivityStatusCode.Error, "transient");
                process?.AddException(ex);
                await receiver.AbandonMessageAsync(message, cancellationToken: ct);
            }
        }
    }
}

// Prefer the W3C key, fall back to the Azure SDK key.
static ActivityContext ExtractContext(ServiceBusReceivedMessage m)
{
    var props = m.ApplicationProperties;
    var traceParent = (props.TryGetValue("traceparent", out var a) ? a : props.GetValueOrDefault("Diagnostic-Id")) as string;
    var traceState = props.GetValueOrDefault("tracestate") as string;
    return ActivityContext.TryParse(traceParent, traceState, out var ctx) ? ctx : default;
}
```

> **Mini-challenge:** find the bug. A teammate's version of the `notification-worker` handler puts the email send in `try`. It catches `Exception` and logs a warning. Then it calls `CompleteMessageAsync` after the `try` block, on every path.
>
> <details><summary>Answer</summary>
>
> It is the month-1 bug in C#. Every failure is logged and then completed, so the message is deleted. The trace shows a process span with no error and a successful settle.
>
> The fix:
>
> - complete only on success;
> - dead-letter permanent failures with a reason;
> - abandon (or rethrow) temporary failures, so the delivery count goes up;
> - record the exception on the span.
>
> One thing is better than in month 1: the warning does have trace IDs, because the processor's span is current.
>
> </details>

### 4. Python: the rewritten `payout-worker`

This is the worker that lost the payout, written again. It has three changes: context for each message, settlement for each message, and logs attached to spans.

```python
# payout_worker/main.py
import json
import logging
import os

from azure.identity import ManagedIdentityCredential
from azure.monitor.opentelemetry import configure_azure_monitor
from azure.servicebus import ServiceBusClient, ServiceBusReceivedMessage, ServiceBusReceiver
from opentelemetry import context as otel_context
from opentelemetry import trace
from opentelemetry.propagate import extract
from opentelemetry.trace import Link, Span, SpanKind, Status, StatusCode

# The Azure Monitor Distro wires traces and logs, and enables Azure SDK tracing.
# For OTLP to the Collector instead, configure the SDK and exporters yourself (Chapter 2).
configure_azure_monitor(logger_name="payout_worker")

tracer = trace.get_tracer("pulsepay.payout_worker")
log = logging.getLogger("payout_worker")

NAMESPACE = os.environ["SERVICEBUS_FQDN"]
CLIENT_ID = os.environ["AZURE_CLIENT_ID"]


def carrier_of(msg: ServiceBusReceivedMessage) -> dict[str, str]:
    """Application properties as a lower-cased str dict. Keys and values may arrive as bytes."""
    out: dict[str, str] = {}
    for k, v in (msg.application_properties or {}).items():
        key = k.decode() if isinstance(k, bytes) else str(k)
        val = v.decode() if isinstance(v, bytes) else str(v)
        out[key.lower()] = val
    if "traceparent" not in out and "diagnostic-id" in out:
        out["traceparent"] = out["diagnostic-id"]
    return out


def process_one(receiver: ServiceBusReceiver, msg: ServiceBusReceivedMessage,
                carrier: dict[str, str], receive_span: Span) -> None:
    key = carrier.get("pp-business-key", "unknown")
    with tracer.start_as_current_span(
        "process payouts",
        context=extract(carrier),                 # parent: the publish span in payments-svc
        kind=SpanKind.CONSUMER,
        links=[Link(receive_span.get_span_context())],
        attributes={
            "messaging.system": "servicebus",
            "messaging.destination.name": "payouts",
            "messaging.message.id": str(msg.message_id),
            "pulsepay.business_key": key,
            "pulsepay.flow": "payout",
        },
    ) as span:
        try:
            payout = json.loads(b"".join(msg.body))
            validate_iban(payout["iban"])        # raises InvalidIban
            send_to_bank(payout)                 # HTTP client span is a child, via instrumentation
            mark_sent(payout["payoutId"])        # SQL client span is a child
            receiver.complete_message(msg)
        except InvalidIban as exc:
            span.record_exception(exc)
            span.set_status(Status(StatusCode.ERROR, "invalid IBAN"))
            # This log record carries trace and span IDs because it's emitted inside the span.
            log.error("payout rejected: invalid IBAN", extra={"pulsepay.business_key": key})
            receiver.dead_letter_message(msg, reason="invalid-iban", error_description=str(exc))
        except TransientBankError as exc:
            span.record_exception(exc)
            span.set_status(Status(StatusCode.ERROR, "bank unavailable"))
            receiver.abandon_message(msg)


def run() -> None:
    credential = ManagedIdentityCredential(client_id=CLIENT_ID)
    with ServiceBusClient(fully_qualified_namespace=NAMESPACE, credential=credential) as client:
        with client.get_queue_receiver(queue_name="payouts", prefetch_count=0) as receiver:
            while True:
                batch = receiver.receive_messages(max_message_count=50, max_wait_time=5)
                if not batch:
                    continue
                carriers = [carrier_of(m) for m in batch]
                links = [Link(trace.get_current_span(extract(c)).get_span_context()) for c in carriers]
                links = [lnk for lnk in links if lnk.context.is_valid]
                with tracer.start_as_current_span(
                    "receive payouts",
                    context=otel_context.Context(),   # an empty context makes this a root
                    kind=SpanKind.CLIENT,
                    links=links,
                    attributes={"messaging.batch.message_count": len(batch)},
                ) as receive_span:
                    for msg, carrier in zip(batch, carriers):
                        process_one(receiver, msg, carrier, receive_span)


if __name__ == "__main__":
    run()
```

With Azure SDK tracing on, the Python Service Bus SDK also makes its own spans for the receive call. You may see both the SDK's receive span and yours. Keep yours (it has the links you control).

Or drop it, if the SDK's version already links every message. Check how the current SDK behaves before you decide.

### 5. Kafka and Event Hubs: inject in .NET, extract in Python

`payments-svc` (.NET) publishes a payment result event for every authorisation (payment approval) to the `risk-events` hub. It uses the Event Hubs Kafka endpoint and Confluent's .NET client, which does not propagate by itself:

```csharp
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Confluent.Kafka;
using OpenTelemetry;
using OpenTelemetry.Context.Propagation;

public sealed class RiskEventPublisher(IProducer<string, string> producer)
{
    private static readonly TextMapPropagator Propagator = Propagators.DefaultTextMapPropagator;

    public async Task PublishAsync(RiskEvent e, CancellationToken ct)
    {
        using var activity = Telemetry.Source.StartActivity("send risk-events", ActivityKind.Producer);
        activity?.SetTag("messaging.system", "kafka");
        activity?.SetTag("messaging.destination.name", "risk-events");

        var message = new Message<string, string>
        {
            Key = e.MerchantId,                       // partition by merchant: ordered per merchant
            Value = JsonSerializer.Serialize(e),
            Headers = new Headers()
        };

        if (activity is not null)
        {
            Propagator.Inject(new PropagationContext(activity.Context, Baggage.Current), message.Headers,
                static (headers, key, value) =>
                {
                    headers.Remove(key);                           // never two traceparent headers
                    headers.Add(key, Encoding.UTF8.GetBytes(value)); // headers are bytes
                });
        }

        var result = await producer.ProduceAsync("risk-events", message, ct);
        activity?.SetTag("messaging.kafka.offset", result.Offset.Value);
    }
}
```

The Python consumer (a job inside `fraud-svc` that feeds results back to the model) extracts the context for each record. It takes the **last** header with that key:

```python
from confluent_kafka import Consumer
from opentelemetry import trace
from opentelemetry.propagate import extract
from opentelemetry.propagators.textmap import Getter
from opentelemetry.trace import SpanKind

tracer = trace.get_tracer("pulsepay.fraud.feedback")


class KafkaHeaderGetter(Getter):
    def get(self, carrier, key):
        values = [v for k, v in (carrier or []) if k.lower() == key]
        return [values[-1].decode("utf-8")] if values else None

    def keys(self, carrier):
        return [k for k, _ in (carrier or [])]


GETTER = KafkaHeaderGetter()


def consume(consumer: Consumer) -> None:
    consumer.subscribe(["risk-events"])
    while True:
        record = consumer.poll(1.0)
        if record is None or record.error():
            continue
        parent = extract(record.headers(), getter=GETTER)
        with tracer.start_as_current_span(
            "process risk-events",
            context=parent,
            kind=SpanKind.CONSUMER,
            attributes={
                "messaging.system": "kafka",
                "messaging.destination.name": record.topic(),
                "messaging.destination.partition.id": str(record.partition()),
                "messaging.kafka.offset": record.offset(),
            },
        ):
            handle(record.value())
            consumer.commit(message=record, asynchronous=False)
```

You can also read the same hub with the Event Hubs SDK (`EventProcessorClient` in .NET, `EventHubConsumerClient` in Python). That SDK reads `Diagnostic-Id` from the event's properties when Azure SDK tracing is on. But a Kafka producer writes only what you inject.

So inject `traceparent` everywhere, and let SDK consumers use it as a backup. For Entra sign-in for Kafka clients, see [Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id).

### 6. Scheduled jobs: a root with links, and a flush before exit

The nightly `reconcile-payouts` job runs on a schedule as an Azure Container Apps job. Each run is a root span. Each mismatch links to the first trace of that payout. The job reads it from the payout row, which now stores the `TraceParent` of the request that created it, like the outbox does.

```csharp
// reconcile-payouts Program.cs (a console app run as a Container Apps job)
using var tracerProvider = Sdk.CreateTracerProviderBuilder()
    .ConfigureResource(r => r.AddService("reconcile-payouts", serviceNamespace: "pulsepay"))
    .AddSource(Telemetry.SourceName)
    .AddSqlClientInstrumentation()
    .AddOtlpExporter()
    .Build();

var runId = Environment.GetEnvironmentVariable("CONTAINER_APP_JOB_EXECUTION_NAME") ?? Guid.NewGuid().ToString();
var trigger = Environment.GetEnvironmentVariable("TRIGGER_TRACEPARENT");   // set if a pipeline triggered it
var triggerLinks = ActivityContext.TryParse(trigger, null, out var t) ? new[] { new ActivityLink(t) } : null;

using (var run = Telemetry.Source.StartActivity("job reconcile-payouts", ActivityKind.Internal,
                                                default(ActivityContext), links: triggerLinks))
{
    run?.SetTag("pulsepay.job.run_id", runId);
    run?.SetTag("pulsepay.job.window", "previous-24h");

    foreach (var m in await Reconciler.FindMismatchesAsync())
    {
        var links = ActivityContext.TryParse(m.PayoutTraceParent, null, out var p) ? new[] { new ActivityLink(p) } : null;
        using var item = Telemetry.Source.StartActivity("reconcile payout", ActivityKind.Internal,
                                                        run?.Context ?? default, links: links);
        item?.SetTag("pulsepay.business_key", m.BusinessKey);
        item?.SetTag("pulsepay.recon.ledger_owed", m.LedgerOwed);
        item?.SetTag("pulsepay.recon.sent", m.Sent);
        await Alerts.RaiseMismatchAsync(m, traceId: item?.TraceId.ToString());  // the page carries a trace link
    }
}

// Short-lived processes exit before the batch exporter's timer fires. Flush, or lose the run.
tracerProvider.ForceFlush(timeoutMilliseconds: 10_000);
```

The same rule applies to any pod that is about to stop. Flush (send the waiting data) on shutdown, within the termination grace period. This is the time Kubernetes gives before it kills the pod.
`SIGTERM`, work in progress and the grace period can race. See [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors).

You create the job with the Azure CLI (shape only — check the current `az containerapp job` options):

```bash
az containerapp job create \
  --name reconcile-payouts \
  --resource-group rg-pulsepay-prod \
  --environment cae-pulsepay-prod \
  --trigger-type Schedule \
  --cron-expression "0 3 * * *" \
  --replica-timeout 1800 \
  --image acrpulsepay.azurecr.io/reconcile-payouts:2.4.0 \
  --mi-user-assigned id-reconcile-prod \
  --env-vars OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-gateway.observability:4317
```

### 7. Browser: OpenTelemetry web, the Application Insights SDK and CORS

Option A is OpenTelemetry for the web. The code follows the 2.x JavaScript SDK. Constructor options changed between major versions, so check the current docs.

```javascript
// merchant-dashboard/src/telemetry.js
import { WebTracerProvider, BatchSpanProcessor } from "@opentelemetry/sdk-trace-web";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { ZoneContextManager } from "@opentelemetry/context-zone";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import { FetchInstrumentation } from "@opentelemetry/instrumentation-fetch";
import { DocumentLoadInstrumentation } from "@opentelemetry/instrumentation-document-load";
import { resourceFromAttributes } from "@opentelemetry/resources";

const provider = new WebTracerProvider({
  resource: resourceFromAttributes({
    "service.name": "merchant-dashboard",
    "service.namespace": "pulsepay",
  }),
  spanProcessors: [
    new BatchSpanProcessor(
      new OTLPTraceExporter({ url: "https://otel.pulsepay.example/v1/traces" })
    ),
  ],
});
provider.register({ contextManager: new ZoneContextManager() });

registerInstrumentations({
  instrumentations: [
    new DocumentLoadInstrumentation(),
    new FetchInstrumentation({
      // Only our API gets traceparent. Never third-party origins.
      propagateTraceHeaderCorsUrls: [/^https:\/\/api\.pulsepay\.example\//],
      clearTimingResources: true,
    }),
  ],
});
```

Option B is the Application Insights JavaScript SDK, which sends straight to `appi-pulsepay`:

```javascript
import { ApplicationInsights, DistributedTracingModes } from "@microsoft/applicationinsights-web";

const appInsights = new ApplicationInsights({
  config: {
    connectionString: window.__PP_CONFIG__.appInsightsConnectionString,
    distributedTracingMode: DistributedTracingModes.W3C, // traceparent, not Request-Id
    enableCorsCorrelation: true,                          // add headers on cross-origin calls...
    correlationHeaderDomains: ["api.pulsepay.example"],  // ...but only to these hosts
    disableFetchTracking: false,
  },
});
appInsights.loadAppInsights();
appInsights.trackPageView();
```

The API must accept the header. In ASP.NET Core:

```csharp
builder.Services.AddCors(o => o.AddPolicy("dashboard", p => p
    .WithOrigins("https://dashboard.pulsepay.example")
    .WithMethods("GET", "POST")
    .WithHeaders("authorization", "content-type", "traceparent", "tracestate")
    .WithExposedHeaders("x-pp-reference")
    .SetPreflightMaxAge(TimeSpan.FromMinutes(10))));

// Give support a reference they can search for: the trace ID.
app.Use(async (ctx, next) =>
{
    ctx.Response.OnStarting(() =>
    {
        if (Activity.Current is { } a) ctx.Response.Headers["x-pp-reference"] = a.TraceId.ToString();
        return Task.CompletedTask;
    });
    await next();
});
app.UseCors("dashboard");
```

API Management may sit in front and handle CORS. Then its policy must list the same headers. If not, it answers the preflight itself, and the backend's policy is never used:

```xml
<cors allow-credentials="true">
  <allowed-origins>
    <origin>https://dashboard.pulsepay.example</origin>
  </allowed-origins>
  <allowed-methods preflight-result-max-age="600">
    <method>GET</method>
    <method>POST</method>
  </allowed-methods>
  <allowed-headers>
    <header>authorization</header>
    <header>content-type</header>
    <header>traceparent</header>
    <header>tracestate</header>
  </allowed-headers>
  <expose-headers>
    <header>x-pp-reference</header>
  </expose-headers>
</cors>
```

### 8. Database: tag the session with the trace

With this, a DBA who looks at a blocking chain in `sqldb-payments` can tell which trace each request belongs to:

```csharp
// Call at the start of each unit of work on a pooled connection.
static async Task TagSessionAsync(SqlConnection conn, CancellationToken ct)
{
    if (Activity.Current is not { } a) return;
    var buffer = new byte[24];
    a.TraceId.CopyTo(buffer.AsSpan(0, 16));
    a.SpanId.CopyTo(buffer.AsSpan(16, 8));
    await using var cmd = conn.CreateCommand();
    cmd.CommandText = "SET CONTEXT_INFO @ctx;";
    cmd.Parameters.Add(new SqlParameter("@ctx", SqlDbType.VarBinary, 128) { Value = buffer });
    await cmd.ExecuteNonQueryAsync(ct);
}
```

Here is the matching query for a person who is looking into a lock wait, like the 1.2-second one in the flamegraph:

```sql
-- Blocked requests with the trace each belongs to (first 16 bytes of CONTEXT_INFO = trace id)
SELECT  r.session_id,
        r.blocking_session_id,
        r.wait_type,
        r.wait_time               AS wait_ms,
        LOWER(CONVERT(varchar(32), SUBSTRING(r.context_info, 1, 16), 2)) AS trace_id,
        SUBSTRING(t.text, (r.statement_start_offset / 2) + 1, 200)      AS statement_head
FROM    sys.dm_exec_requests AS r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
WHERE   r.blocking_session_id <> 0
ORDER BY r.wait_time DESC;
```

Paste the `trace_id` into Application Insights' transaction search. You see the request that is waiting, and all its parents back to the merchant's click.

### 9. Tests: propagation as a contract

**.NET unit test** for the outbox path, using the in-memory exporter (`OpenTelemetry.Exporter.InMemory`):

```csharp
[Fact]
public async Task Outbox_publish_continues_the_request_trace()
{
    var exported = new List<Activity>();
    using var provider = Sdk.CreateTracerProviderBuilder()
        .AddSource(Telemetry.SourceName)
        .AddInMemoryExporter(exported)
        .Build();

    var sender = new RecordingServiceBusSender();      // test double that keeps sent messages
    var (repo, relay) = TestHost.CreatePaymentsWithOutbox(sender);

    ActivityTraceId requestTrace;
    using (var request = Telemetry.Source.StartActivity("CreatePayout", ActivityKind.Server))
    {
        requestTrace = request!.TraceId;
        await repo.CreatePayoutAsync(TestData.Payout(), CancellationToken.None);
    }

    await relay.PublishPendingAsync(CancellationToken.None);
    provider.ForceFlush();

    var publish = exported.Single(a => a.DisplayName == "publish payouts");
    Assert.Equal(requestTrace, publish.TraceId);                       // rejoined the request's trace
    Assert.Contains(publish.Links, l => exported.Any(p => p.DisplayName == "outbox poll" && p.SpanId == l.Context.SpanId));

    var sent = sender.Sent.Single();
    Assert.Contains(requestTrace.ToString(), (string)sent.ApplicationProperties["traceparent"]);
}
```

**Python unit test** for the worker. It checks three things:

- the process span continues the producer's trace;
- its child spans attach to it;
- a bad IBAN is dead-lettered, not completed.

```python
# tests/test_propagation.py
from opentelemetry import trace
from opentelemetry.propagate import inject
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from payout_worker import main as worker
from tests.fakes import FakeMessage, FakeReceiver

exporter = InMemorySpanExporter()
provider = TracerProvider()
provider.add_span_processor(SimpleSpanProcessor(exporter))
trace.set_tracer_provider(provider)   # once per test session
tracer = trace.get_tracer("test")


def test_invalid_iban_is_dead_lettered_in_the_producers_trace(monkeypatch):
    exporter.clear()
    monkeypatch.setattr(worker, "send_to_bank", lambda p: None)
    with tracer.start_as_current_span("publish payouts") as producer:
        headers: dict[str, str] = {}
        inject(headers)

    msg = FakeMessage(
        body=b'{"payoutId": "po_test", "iban": "FR76 INVALID"}',
        application_properties={
            b"Diagnostic-Id": headers["traceparent"].encode(),   # bytes, as the SDK may deliver them
            b"pp-business-key": b"payout:po_test",
        },
    )
    receiver = FakeReceiver()
    with tracer.start_as_current_span("receive payouts") as receive_span:
        worker.process_one(receiver, msg, worker.carrier_of(msg), receive_span)

    spans = {s.name: s for s in exporter.get_finished_spans()}
    process = spans["process payouts"]
    assert process.context.trace_id == producer.get_span_context().trace_id
    assert process.attributes["pulsepay.business_key"] == "payout:po_test"
    assert receiver.dead_lettered == [msg]
    assert receiver.completed == []
```

**JavaScript end-to-end test** in pre-production. Playwright (a browser testing tool) presses the button and reads the reference header. Then it asks Log Analytics if every expected service appears in that trace.

```javascript
// e2e/payout-trace.spec.js
import { test, expect } from "@playwright/test";
import { DefaultAzureCredential } from "@azure/identity";
import { LogsQueryClient } from "@azure/monitor-query";

const EXPECTED = ["merchant-dashboard", "merchant-api", "payments-svc", "payout-worker"];

test("one payout, one trace, every service", async ({ page }) => {
  await page.goto("https://dashboard.preprod.pulsepay.example/payouts");
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/v1/payouts") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Request payout" }).click(),
  ]);
  expect(response.status()).toBe(201);
  const traceId = response.headers()["x-pp-reference"];
  expect(traceId).toMatch(/^[0-9a-f]{32}$/);

  const logs = new LogsQueryClient(new DefaultAzureCredential());
  const kql = `
    union AppRequests, AppDependencies
    | where OperationId == "${traceId}"
    | summarize by AppRoleName`;

  await expect.poll(async () => {
    const result = await logs.queryWorkspace(process.env.LAW_PREPROD_ID, kql, { duration: "PT1H" });
    return (result.tables?.[0]?.rows ?? []).map((r) => r[0]).sort();
  }, { timeout: 180_000, intervals: [15_000] }).toEqual(expect.arrayContaining(EXPECTED));
});
```

The test uses the pipeline's identity (workload identity federation, so no password is stored), not a key. It asks again and again, because data takes a few minutes to reach Log Analytics. If `payout-worker` never appears, the propagation contract is broken and the build stops.

### 10. A production alert on the orphan rate

Run KQL 2 as a scheduled query alert, so a new problem shows on the day it is released. Shape only — check the current `az monitor scheduled-query` arguments.

```bash
az monitor scheduled-query create \
  --name "orphan-rate-consumers" \
  --resource-group rg-pulsepay-observability \
  --scopes "/subscriptions/<sub-id>/resourceGroups/rg-pulsepay-observability/providers/Microsoft.OperationalInsights/workspaces/law-pulsepay-prod" \
  --condition "count 'OrphanQuery' > 0" \
  --condition-query OrphanQuery="AppRequests | where TimeGenerated > ago(1h) | where AppRoleName in ('payout-worker','notification-worker') | extend IsRoot = isempty(ParentId) or ParentId == OperationId | summarize Spans = sum(ItemCount), Orphans = sumif(ItemCount, IsRoot and isempty(tostring(Properties['_MS.links']))) by AppRoleName | where Spans > 100 and 100.0 * Orphans / Spans > 5" \
  --evaluation-frequency 1h \
  --window-size 1h \
  --severity 3 \
  --description "More than 5% of consumer spans start a trace with no parent or link. Propagation regression?" \
  --action-groups "/subscriptions/<sub-id>/resourceGroups/rg-pulsepay-observability/providers/microsoft.insights/actionGroups/ag-sre-tickets"
```

This is severity 3. It creates a ticket, not a page (an alert that calls a person). A broken trace edge is urgent on the next working day, not at 3 AM. [Chapter 5](#sre-burn-rate) covers where alerts go.

### Production checklist

- [ ] One propagator everywhere: W3C Trace Context plus Baggage. Old formats only during a migration with an end date.
- [ ] Azure SDK tracing on in every service that uses Service Bus or Event Hubs.
- [ ] Every message carries `Diagnostic-Id` or `traceparent`, a business key, a schema (message type) and an origin.
- [ ] Consumers: a current process span for each message, from its context. Settlement for each message.
- [ ] Batch receives: a root span with a limited number of links. Never one span for the work of 50 messages.
- [ ] Kafka: inject UTF-8 bytes and remove old keys first. Consumers take the last header.
- [ ] Outbox and work tables have `TraceParent` and `TraceState` columns, written in the same transaction as the work.
- [ ] Scheduled jobs start a root span with a fixed name. They link to their trigger and to the items they process, and flush before they exit.
- [ ] The browser SDK lists exactly the API origins that get `traceparent`. CORS (and API Management, if it handles CORS) allows `traceparent` and `tracestate`.
- [ ] API responses show a trace reference to the client and to support.
- [ ] Database spans on every service, with parameterised and cleaned query text. Trace IDs in `CONTEXT_INFO` for services that have lock waits.
- [ ] Logs go through the OpenTelemetry logging bridge, so every line has trace and span IDs. KQL 4 shows under 5% of lines without them.
- [ ] Unit tests with in-memory exporters for every producer and consumer. One end-to-end trace test for each important flow in pre-production.
- [ ] Orphan rate for each consumer service on a dashboard, with a ticket alert on sudden changes.
- [ ] Baggage keys on an allow-list. Incoming `baggage` from the internet is removed at the edge.

## War stories

The first of these looked neat on the day it was built. Stop before each lesson and say your own first.

> **War story:** *The retry that joined a three-day-old trace.* This was after the month-1 fixes. PulsePay's DLQ replay tool used each message's first context as the **parent** of the replayed process span. It looked neat.
> Then the latency dashboard, built on trace duration, showed a p99.9 of 71 hours, because replays stretched traces over days. The tail sampler waited 30 seconds for each trace, so it also dropped the replays.
> **Lesson:** some work happens long after the first work, or because a person pressed "replay". That is a new trace with a **link**. Use parents for work that is part of the same story, still running.

> **War story:** *The header that came back twice.* The `risk-events` records passed through a small service that adds extra data. It read a record, added fields and sent it again. It copied the incoming headers to the outgoing record, and then its own propagator injected too. So every record had **two** `traceparent` headers: the first one and the new service's. The Python consumer's getter returned the **first** value. So every later span attached to the first producer and skipped the new service completely. The trace looked connected but was wrong, and nobody noticed. A 900 ms delay in the new service was blamed on Kafka. **Lesson:** setters remove before they add. Getters take the last value. A unit test must check that the consumer's parent is the *nearest* producer, not just *a* producer.

> **War story:** *The preflight nobody saw.* An online shop team (not PulsePay) turned on browser tracing on a Friday afternoon. Their API's CORS policy did not allow `traceparent`. So every preflight failed, and the checkout button did nothing. Server dashboards stayed green, because the blocked requests never reached the server. Customers told them 40 minutes later. **Lesson:** browser telemetry changes the headers of every API call. Release CORS first, put propagation behind a feature flag (an on/off switch), and watch browser errors too. If server success is your only SLI, you cannot see this failure. [Chapter 4](#sre-slos) continues from here.

## Interview corner

Practise saying these ideas aloud. Try to answer each question yourself before you read the model answer.

**Q1. How does trace context cross an Azure Service Bus queue, and how does it get lost?**

The producer's Azure SDK writes the context into each message's application properties. It writes `Diagnostic-Id`, with a W3C `traceparent` value. Newer SDKs also write `traceparent` and `tracestate`. The consumer's SDK processor reads it and starts a process span connected to it, as a parent or a link, depending on the version.

The context gets lost when:

- Azure SDK tracing is not on;
- an outbox relay sends under its own context;
- a hand-written receive loop never reads the property;
- the new span is not made current, so child spans attach somewhere else.

I also create settlement and dead-letter spans in that trace. Then the trace itself answers "where did my message go?"

**Q2. When do you use a span link instead of a parent-child relationship?**

Parent-child means "part of the same piece of work". A link means "caused by, or related to".

- Use a **parent** when there is exactly one cause and the story is still going. An example is a message processed seconds after an API call.
- Use **links** when there are many causes (a batch of 50 messages from 50 traces, a fan-in), because a span has only one parent.
- Also use links when joining would make the trace wrong (a dead-letter replay days later, a nightly job).

The trade-off: some back ends show links badly, and a linked root gets its own sampling decision. So I sample money-moving flows on a business attribute.

**Q3. You've instrumented everything, but traces from your Kafka consumers are all single-span roots. How do you debug it?**

Look at the headers of one record.

- No `traceparent`: the producer is not injecting. Add a propagator inject with a setter that writes UTF-8 bytes and removes old keys.
- Header is there: the consumer is not extracting, or its getter fails on bytes.
- Parent is right but child spans are orphans: the context is not current.

Then check if one side uses B3 and the other W3C. Fix it. Add a unit test with an in-memory exporter that checks that the trace IDs match. Watch the orphan rate, so the next problem shows within a day.

**Q4. How do you get the browser into the same trace as the backend, and what can go wrong?**

Use the fetch instrumentation of the OpenTelemetry web SDK, or the Application Insights JavaScript SDK in W3C mode. List exactly which API origins get `traceparent`.

The header is not on the CORS safe list. So the API (and API Management, if it answers preflights) must allow `traceparent` and `tracestate`. If not, the browser blocks the call, and server telemetry never sees it.

Release the CORS change first and the browser change behind a flag. Cache preflights, and return the trace ID in a response header for support.

## Check your understanding

1. What are the three ways context gets lost when work is handed over later (async)?

<details><summary>Answer</summary>

Inject missing (the context was never written into the message, row or header). Extract missing (nobody read it back). Context not made current (it was read, but child spans attach to something else).

</details>

2. A batch receive returns 40 messages from 40 traces. What shape of spans do you want?

<details><summary>Answer</summary>

A root receive span with up to 40 links. One process span per message, whose parent is that message's own context. Settlement for each message, inside its process span.

</details>

3. What happens if a consumer extracts the context but never makes it current?

<details><summary>Answer</summary>

The process span has the right parent. But its SQL and HTTP child spans attach to whatever was current before, or start new roots. The trace looks connected at the top and empty below.

</details>

4. A support ticket leads to a refund six days after the payment. Parent or link?

<details><summary>Answer</summary>

A new root with a link to the payment's context. A six-day parent would make durations wrong and miss every sampling window.

</details>

5. Why can browser tracing make an API call fail completely?

<details><summary>Answer</summary>

`traceparent` is not on the CORS safe list, so the browser sends a preflight. The API (or API Management, when it answers preflights) may not allow the header. Then the browser blocks the real request, and server telemetry never sees it.

</details>

6. The orphan rate of one consumer jumps from 0.5% to 30% the morning after a release. What do you check first?

<details><summary>Answer</summary>

Peek a message and look for `Diagnostic-Id` or `traceparent`. If it is missing, the producer stopped injecting. If it is there, the consumer stopped extracting, or stopped making the context current. Then compare library versions and senders between this release and the one before.

</details>

## Key takeaways

1. **Async boundaries need a logbook.** Write the context down with the work (message properties, Kafka headers, outbox columns, job arguments). Read it back when the work starts again. Instrumentation does HTTP and gRPC for you. It rarely does your tables and loops.
2. **Context per message, span per message, settlement per message.** Do not use one span and one "complete all" for a batch of 50. That is how a payout disappears while every dashboard is green.
3. **Parent for one cause, links for many causes or a late start.** Batches, fan-ins, replays and scheduled jobs are new roots with links.
4. **The business key is your backup plan.** Put it on spans, logs and messages. Then you can put the story together even where a trace is broken.
5. **The browser and the database are part of the trace.** CORS must allow `traceparent`. The SQL session can carry the trace ID into blocking investigations.
6. **Traces find problems; they do not count.** Sampling makes them unreliable for counting. Measure completion from business events. That is where [Chapter 4](#sre-slos) starts.
7. **Test propagation like a contract,** and watch the orphan rate in production.

## Next steps

- [Chapter 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos)
- [Chapter 7 · KQL for production forensics](#sre-kql)

## Sources

- OpenTelemetry: [Context propagation](https://opentelemetry.io/docs/concepts/context-propagation/), [Traces: span links](https://opentelemetry.io/docs/concepts/signals/traces/#span-links) and the [specification status page](https://opentelemetry.io/docs/specs/status/)
- OpenTelemetry: [Semantic conventions for messaging spans](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/) and [for database client spans](https://opentelemetry.io/docs/specs/semconv/database/database-spans/)
- W3C: [Trace Context](https://www.w3.org/TR/trace-context/) and [Baggage](https://www.w3.org/TR/baggage/)
- Microsoft Learn: [Distributed tracing and correlation through Service Bus messaging](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-end-to-end-tracing)
- Microsoft Learn: [Enable Azure Monitor OpenTelemetry for .NET, Node.js, Python and Java applications](https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable) and [Migrate to OpenTelemetry](https://learn.microsoft.com/azure/azure-monitor/app/migrate-to-opentelemetry)
- Microsoft Learn: [Application Insights JavaScript SDK configuration](https://learn.microsoft.com/azure/azure-monitor/app/javascript-sdk-configuration) and [Dependency tracking and correlation in the JavaScript SDK](https://learn.microsoft.com/azure/azure-monitor/app/javascript-sdk)
- Microsoft Learn: [Application Insights telemetry data model](https://learn.microsoft.com/azure/azure-monitor/app/data-model-complete) and the [AppRequests](https://learn.microsoft.com/azure/azure-monitor/reference/tables/apprequests) and [AppDependencies](https://learn.microsoft.com/azure/azure-monitor/reference/tables/appdependencies) table references
- Microsoft Learn: [Azure SDK for .NET: distributed tracing](https://learn.microsoft.com/dotnet/api/overview/azure/core-readme?view=azure-dotnet#distributed-tracing-with-opentelemetry) and [Azure Core tracing with OpenTelemetry for Python](https://learn.microsoft.com/python/api/overview/azure/core-tracing-opentelemetry-readme)
- Microsoft Learn: [Jobs in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/jobs) and [API Management CORS policy](https://learn.microsoft.com/azure/api-management/cors-policy)
- Microsoft Learn: [CONTEXT_INFO](https://learn.microsoft.com/sql/t-sql/functions/context-info-transact-sql) and [sys.dm_exec_requests](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-exec-requests-transact-sql)
- Kusto documentation: [Kusto Query Language overview](https://learn.microsoft.com/kusto/query/)
- OpenTelemetry Collector contrib: [tail sampling processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/tailsamplingprocessor) and [load-balancing exporter](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/exporter/loadbalancingexporter)
- OpenTelemetry: [sqlcommenter](https://github.com/open-telemetry/opentelemetry-sqlcommenter) for trace context in SQL comments, and the [JavaScript browser getting-started guide](https://opentelemetry.io/docs/languages/js/getting-started/browser/)
- MDN Web Docs: [Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/docs/Web/HTTP/CORS)
- Google: *Site Reliability Engineering* and *The Site Reliability Workbook* (sre.google), for the monitoring and distributed-systems chapters in general terms
