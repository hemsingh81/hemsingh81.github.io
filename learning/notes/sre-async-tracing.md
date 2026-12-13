---
title: Chapter 3 · Tracing across async boundaries
track: Observability and SRE
date: 2026-12-02
summary: How trace context survives HTTP, gRPC, Azure Service Bus, Kafka and Event Hubs, outbox relays, batch consumers, scheduled jobs, database calls and the browser, when to use span links instead of parent-child, what silently breaks propagation, and how to test for it in CI and in production, told through PulsePay's missing payout.
---

## In short

A distributed trace is a relay race. Each service carries a **baton** (the trace context: a trace ID, the current span ID and a sampling flag) and hands it to the next runner. Over a synchronous HTTP call the hand-off is easy: both runners are on the track at the same moment, and the baton travels in a header. Across a **queue**, a **batch**, an **outbox table** or a **scheduled job**, the second runner may not start for seconds, hours or days, and nobody is there to pass anything. Unless you **write the baton down** with the work and **pick it up again** when the work resumes, the trace ends at the boundary and a new, unrelated one begins on the other side.

That's what happened to PulsePay in month 1. A merchant's payout left the API, crossed an outbox, a Service Bus queue and a Python worker, and vanished. Every service had tracing. No trace crossed more than one hop.

The rules, in one breath:

- **HTTP and gRPC:** W3C `traceparent` and `tracestate` headers. Instrumentation does it; don't break it.
- **Service Bus and Event Hubs:** the Azure SDKs write **`Diagnostic-Id`** (a `traceparent`-format value) into application properties, and newer SDKs add **`traceparent`** too. Consumers must read it back.
- **Kafka:** **record headers**, as bytes. Most clients won't do it for you.
- **Parent or link:** parent for one cause; **links** for batches, fan-ins, replays and jobs.
- **Outboxes and jobs:** store `traceparent` in the row; restore it when the row is processed.
- **Browser:** the JavaScript SDK sends `traceparent` only to origins you list, and only if **CORS** allows the header.
- **Testing:** in-memory exporters in unit tests, one end-to-end trace test, and a production count of orphaned consumer spans.

> 🔗 **Deep dive:** the basics (what a trace and span are, the W3C `traceparent` format, correlation IDs and the usual propagation suspects) are taught in [Observability and correlation IDs](#services-observability), especially [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) and [Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus). This chapter assumes them and goes deeper into the async cases. The SDK, Collector and sampling set-up that every snippet here relies on is [Chapter 2](#sre-otel).

## The 3:00 AM outage

### Month 1, Thursday 03:10: the ledger that doesn't balance

PulsePay runs a reconciliation job every night. It compares three numbers for every merchant: what PulsePay's ledger says it owes, what the payouts table says was sent, and what the bank's settlement file says arrived. At 03:10 on Thursday of month 1 it pages **Anjali Wagh**, who is on call:

`RECON MISMATCH merchant=m_7Q2K... ledger_owed=18420.00 GBP payouts_sent=0.00 bank_settled=0.00`

Her phone lights up the bedroom ceiling. She reads the line twice, sits up, and says to the dark room: "Money doesn't just evaporate." Then she opens her laptop, because the merchant will be awake in four hours and will want to know where it went.

Anjali has learned, over a year of 400 alerts a night, that most pages are noise. This one isn't. A merchant (a florist chain in Lyon that sells across the UK and EU) asked for a payout of **£18,420** on Monday afternoon. The ledger debited the merchant's balance. The payout never reached the bank. The money is neither with the merchant nor anywhere PulsePay can point to.

She does what the runbook says: open Application Insights (`appi-pulsepay`), search for the merchant, and follow the trace. She finds the Monday request quickly:

```text
POST /v1/payouts
  merchant-api, 201 Created, 1,412 ms
  `- gRPC payments.Payouts/CreatePayout
       payments-svc, OK, 1,350 ms
       `- SQL INSERT dbo.Payouts; INSERT dbo.Outbox
            sqldb-payments, 1,290 ms
```

And there it stops. Three spans, a happy `201`, and silence. No `send payouts`, no worker span, no bank call. The trace looks complete. It isn't; it's **cut**.

### 09:00: following a payout that has no trail

By 09:00 there's a bridge call. You join it with **Sayali Jog**, the new SRE lead; **Mandar Bhagwat**, who owns `payments-svc`; **Ninad Sapre**, who runs the OpenTelemetry Collector; and Anjali, who hasn't slept. **Ashwini Kher** is on the line too, because the merchant's finance director has already emailed twice and wants to know whether to expect the money.

The team splits up and hunts for the payout's footprints:

- **Mandar** checks the database. The `Payouts` row says `Queued`; its `Outbox` row says `Published` at 16:02:07. The relay, a background loop inside `payments-svc`, did send something.
- **Ninad** finds 31 `send payouts` spans around 16:02, all children of one `OutboxRelay.Poll` root that the relay starts every two seconds. None mentions the payout.
- **Anjali** finds thousands of `payout-worker` spans that minute, every one a root called `process_batch`, with nothing to tell them apart.
- **Sayali** checks the `payouts` queue metrics. Incoming and completed counts match; nothing dead-lettered.

That's the cruellest part. The API returned `201`, the outbox says `Published`, Service Bus says `Completed`, the worker's error rate is 0%. Only the ledger noticed the money had gone, three days later.

### Wednesday, found by grep: the log line that said nothing

It takes until 14:30 to find it, and it's found by brute force. Mandar exports the Service Bus message ID from the relay's debug log (luckily, the relay logged message IDs) and Anjali greps 40 GB of `payout-worker` logs in Log Analytics for anything within a second of the receive. Among 9,000 lines she finds one warning:

```text
2026-.. 16:02:09,114 WARNING payout_worker.batch
  validation failed: invalid IBAN checksum
```

No payout ID. No merchant. No trace ID. A florist in Lyon had updated their bank details on Monday morning with an IBAN the worker's validator didn't understand (a new national format, valid at the bank, rejected by an out-of-date library). The worker's batch loop caught the exception, logged a warning, moved on to the next message, and at the end of the loop **completed all 50 messages**, including the one it had failed. Service Bus deleted it. The payout was gone.

The fix for the money takes ten minutes: re-queue the payout. The fix for the system takes the rest of the month.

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

*Three days from loss to detection, five and a half hours from detection to cause. Tracing existed the whole time. It just didn't cross a single async boundary.*

### What the review found

Sayali runs the review, and she opens it the way you agreed she would: "The worker did exactly what its code told it to do, and the code was written the way our template showed. Nobody here lost a payout. Our system did." Mandar, who wrote the original batch loop two years ago, visibly relaxes.

The review traces the path the payout took and marks every place the baton was dropped:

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

*Four breaks on one path. Fixing any one of them alone would not have made the payout findable in minutes.*

The four breaks:

1. **Browser to API.** The API's CORS policy didn't allow `traceparent`, so the first release's preflights failed and the frontend team switched header injection off. Every trace started at the API.
2. **The outbox.** `payments-svc` writes the payout and an outbox row in one SQL transaction (correctly). But the row didn't store the trace context, so the relay started a fresh trace every two seconds and sent everything under it.
3. **The batch consumer.** `payout-worker` called `receive_messages(max_message_count=50)` in its own loop, wrapped the whole batch in one span, and never read `Diagnostic-Id`. Even the right context would have been dropped.
4. **The log line.** The warning had no payout ID and no trace ID, because the worker's logger wasn't connected to OpenTelemetry.

Then you widen the search. Over the last week of the month, Ninad and Sayali walk every service-to-service edge in PulsePay's 40 services and test whether a trace crosses it. They find **41 broken edges**:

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

*Most breaks weren't bugs in a tracing library. They were places where PulsePay's own code moved work through time without carrying the context along.*

The design goal for the rest of month 1 becomes one sentence, which Sayali writes on the whiteboard and nobody rubs off: **"Given a payout ID, show me every span and log line that touched it, from the merchant's click to the bank call, in one query."**

> **Aha!** "We have tracing" and "our traces are connected" are different claims. Most organisations that say the first have never measured the second. A trace that stops cleanly at a queue looks *complete* in every UI, because the UI can't show you the spans that were never linked to it.

## How it works under the hood

### The baton and the logbook: a model you can reason with

Two analogies carry this whole chapter.

- **The baton** is the trace context in flight: `traceparent` with a trace ID, the caller's span ID and a sampled flag, plus optional `tracestate` and `baggage`. Synchronous calls hand the baton over directly.
- **The logbook** is what you write down when the work leaves the runner's hand: a message property, a Kafka header, a column in an outbox row, a field on a job record. Whoever picks up the work later reads the logbook and either **continues the same race** (parent-child) or **starts a new race that cites the old one** (a span link).

Every propagation bug is one of three things: the baton wasn't written into the logbook (**inject** missing), the logbook wasn't read (**extract** missing), or the logbook was read but the new work didn't use it (**context not made current**, so child spans still attach to whatever was current before).

**In plain English:** a trace only joins up if every piece of work knows which earlier piece of work caused it. Across a live call, that knowledge travels by itself. Across anything that waits, someone has to write it down, and someone else has to read it back.

Where the analogy breaks: a real baton can only be in one hand. Trace context can be copied freely, so one payout request can write its context into an outbox row, a log line and a Kafka header at once, and each copy can start its own branch of the same trace.

**A worked example: the payout's three hand-offs.**

| Hand-off | Baton or logbook? | Inject | Extract | Make current |
|---|---|---|---|---|
| `merchant-api` to `payments-svc` (gRPC) | Baton | HttpClient instrumentation | ASP.NET Core instrumentation | Automatic |
| `payments-svc` request to outbox row | Logbook | Repository writes `TraceParent` | Relay parses the column | Relay starts the publish span with it as parent |
| Outbox relay to `payout-worker` | Logbook | Azure SDK writes `Diagnostic-Id` | Worker reads the properties | `start_as_current_span` |

In month 1, row 2 failed at **inject** (no column) and row 3 failed at **extract** (nobody read the property). Every one of the 41 broken edges found later lands in one of those three columns.

> **Boundary check:** the model tells you where context *can* be lost, not whether the trace is kept. A perfectly propagated context can still be sampled away, and a logbook entry is only as good as the code that reads it. Propagation is necessary for a connected trace, not sufficient.

**Edge cases and exceptions:**

- **Two logbooks disagree.** A Service Bus message can carry both `Diagnostic-Id` and `traceparent` with different span IDs, if the relay injected under one span and the SDK wrote under its child. Both are valid parents in the same trace. Pick one rule (PulsePay prefers `traceparent`) and test it.
- **A logbook entry written under an unsampled request** carries the sampled flag `00`, so a parent-based sampler drops the publish and worker spans too. That's consistent, not broken: search by business key before declaring a propagation bug.

### The span data model: parents, links and events

A trace isn't a list; it's a graph. It's worth being precise about the pieces, because the async cases depend on the difference between a parent and a link.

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

*A span has at most one parent but any number of links. Links can point into other traces; parents can't.*

The rules that matter:

- **A span has zero or one parent.** Zero makes it a **root** of a new trace; one puts it in the parent's trace.
- **A span has zero or many links**, each a reference to another span's context, possibly in another trace. A link says "*caused by* or *related to* that work" without claiming to be part of it.
- **Span kind** says which side of a boundary the span is on: `SERVER` and `CLIENT` for synchronous request and response, `PRODUCER` and `CONSUMER` for messaging, `INTERNAL` for work inside one process. Back ends use kind to draw service maps and calculate queue time, so getting it right matters.
- **Add links when the span starts**, so samplers can see them (newer APIs also allow later links; check your SDK).

**In plain English:** a span is one timed piece of work. It belongs to at most one bigger piece of work (its parent), and it can point at any number of other pieces of work it relates to (its links).

**The everyday analogy:** a family tree and a bibliography. Every entry in the tree has one line up to the generation above; that's what makes it a tree. A research paper sits in one journal issue but cites dozens of other papers, from any year and any field. Parents build the tree; links are the citations. Where the analogy breaks: people have two parents, a span has at most one, and that limit is exactly why batches need links.

**A worked example: one batch of 50, as data.** The rewritten worker receives 50 messages at once:

| Span | Trace ID | Parent | Links | Kind |
|---|---|---|---|---|
| `receive payouts` | new, `7d1e...` | none, a root | 50, one per message | `CLIENT` |
| `process payouts` for one payout | `4bf9...`, the payout's | the relay's publish span | 1, to the receive span | `CONSUMER` |
| `SQL UPDATE Payouts` | `4bf9...` | the process span | 0 | `CLIENT` |
| `bank payout API` | `4bf9...` | the process span | 0 | `CLIENT` |

The outcome: 50 payouts, 50 traces that each run from click to bank, plus one batch trace that cites all 50. Ask "where's my payout?" and you land in the payout's trace. Ask "why was this batch slow?" and you land in the receive trace and follow its links.

> **Boundary check:** links are metadata, not structure. Most trace viewers draw the waterfall from parent IDs and show links in a side panel, if at all, so a link-heavy design depends on queries (KQL 1 and 2 below) rather than on the picture. A link also can't rescue a sampling decision: if the linked trace was dropped, the link points at nothing.

**Edge cases and exceptions:**

- **Wrong span kind, wrong map.** A consumer emitted as `INTERNAL` doesn't appear as a messaging edge on the Application Map, and queue-time maths that pairs `PRODUCER` with `CONSUMER` skips it. Set the kind explicitly on every hand-written span.
- **Links added late.** A sampler only sees links that exist when the span starts. A link added afterwards is exported, but played no part in the keep-or-drop decision.

### Propagation over HTTP

On a synchronous HTTP call, the client instrumentation **injects** the current context into request headers and the server instrumentation **extracts** it and makes it the parent of the server span. You rarely write this code. It's worth seeing anyway, because when it breaks you need to know which side failed.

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

*Inject and extract are symmetric. The propagator is configured globally, and both sides must agree on the format.*

Three details from production:

- **Agree on the propagator.** OpenTelemetry SDKs default to **W3C Trace Context plus W3C Baggage**. Old Application Insights SDKs used `Request-Id` and `Request-Context`; some service meshes and older systems use B3 (`X-B3-TraceId`). A composite propagator can read and write several formats during a migration. Mismatched propagators are the classic "every hop starts a new trace" bug.
- **Proxies must pass the headers through.** Front Door, Application Gateway and API Management forward unknown headers by default, but a rewrite rule or a strict allow-list can drop them.
- **Clients must be instrumented.** `HttpClient` is covered; a third-party SDK with its own transport might not be.

**In plain English:** when one service calls another over HTTP, the caller adds a short header saying "this call is part of trace X, and I'm span Y". The receiver reads it and carries on the same trace.

**The everyday analogy:** a hospital wristband. Every department that sees the patient scans the band and adds its notes to the same record, so nobody asks the patient to tell their story again. Where the analogy breaks: the wristband never changes, but `traceparent` is rewritten at every hop, because its middle field becomes the caller's current span each time.

**A worked example: one header, two hops.** The trace ID stays the same; the parent field changes:

| Hop | Header sent | Parent of the receiving span |
|---|---|---|
| Browser to `merchant-api` | `00-91ac...-2b7e...-01` | The browser's fetch span `2b7e` |
| `merchant-api` to `payments-svc` | `00-91ac...-e41f...-01` | `merchant-api`'s client span `e41f` |

The final `01` is the sampled flag. Had any hop sent `00`, a parent-based sampler downstream would have dropped its spans: a trace with holes, by design rather than by bug.

> **Boundary check:** propagation is all or nothing per hop. One uninstrumented client, or one proxy with a header allow-list, cuts the trace there, and everything downstream starts fresh roots that look perfectly healthy. Nothing in HTTP itself guarantees the header arrives.

**Edge cases and exceptions:**

- **`traceparent` from the public internet.** An API that trusts any incoming header lets strangers choose your trace IDs and sampling flags. Decide at the edge: continue the trace for your own front ends, and start a new root (with a link to the incoming context, if you want it) for everyone else.
- **Malformed headers.** The W3C spec says a receiver that can't parse `traceparent` ignores it and starts a new trace. Check that no custom middleware returns `400` for it instead.

### Propagation over gRPC

gRPC runs over HTTP/2, and gRPC **metadata** is carried as HTTP/2 headers. So the same `traceparent` and `tracestate` keys travel as metadata. Two quirks:

- **Metadata keys must be lowercase.** `traceparent` is already lowercase, which is why W3C chose it. A custom propagator that writes `TraceParent` works over HTTP/1.1 (headers are case-insensitive) and fails over gRPC.
- **Streaming calls have one context per call, not per message.** If each streamed message triggers separate downstream work, treat the stream like a queue: context in each message, and links.

In .NET the gRPC client is built on `HttpClient`, so HTTP instrumentation propagates and the gRPC instrumentation adds `rpc.*` attributes. In Python, `opentelemetry-instrumentation-grpc` provides the interceptors.

**In plain English:** gRPC is HTTP/2 underneath, so trace context rides in the same headers, with two gRPC-specific traps: lowercase keys and long-lived streams.

**The everyday analogy:** a streaming call is a season ticket. It's stamped once at the turnstile on the first match, however many matches you then watch. If each match needs its own record, you have to stamp each one yourself.

**A worked example: unary versus streaming.** `CreatePayout` is unary: one request, one response, one server span, a child of `merchant-api`'s client span. Now picture a server-streaming `WatchPayoutStatus` call that pushes 20 updates over 10 minutes. It produces one 10-minute server span, and any work that each update triggers attaches to that one long span, unless each update carries its own context.

> **Boundary check:** gRPC propagation covers the call, not the individual messages inside a long stream, and it doesn't survive a gateway that terminates gRPC and starts a new call without copying the metadata. Long streams also make span duration useless as a latency measure; use per-message metrics.

**Edge cases and exceptions:**

- **Deadlines are separate.** gRPC deadlines travel in their own `grpc-timeout` header, not in trace context. A connected trace doesn't prove the deadline propagated too.
- **gRPC-Web from a browser** passes through a proxy that translates it to gRPC. That proxy must forward `traceparent`, and CORS must allow it, exactly as in the browser section below.

### Baggage: useful, and a way to leak data

**Baggage** is a second header, `baggage`, carrying key-value pairs that travel with the context to every downstream service: `pulsepay.merchant.tier=enterprise,pulsepay.channel=payment-link`. It's handy for routing decisions and for tagging spans downstream with a value only the edge knows.

It's also dangerous:

- Baggage goes to **every** downstream call, including third parties. Put a merchant ID in it and you've sent personal data to your card network.
- It's **not added to spans automatically**; copy allow-listed keys deliberately, with a span processor.
- It **costs bytes on every hop**, within W3C size limits.

PulsePay's rule: baggage keys are on an allow-list (`pulsepay.merchant.tier`, `pulsepay.channel`, `pulsepay.synthetic`, `pulsepay.experiment`), and the edge strips any incoming `baggage` header from the public internet before adding its own.

**In plain English:** baggage is a small set of labels that travels with the trace to every downstream service, so a service deep in the chain can know something only the first service knew.

**The everyday analogy:** a note taped to a parcel that every sorting office, van driver and neighbour can read. Perfect for "fragile, this way up". A terrible place to write the recipient's bank details.

**A worked example: tier-based scoring in `fraud-svc`.** The edge sets `pulsepay.merchant.tier=enterprise`. Three hops later, `fraud-svc` reads it to choose a scoring model without calling the merchant service, which saves a lookup per payment. A span processor copies the key onto `fraud-svc`'s spans, so KQL can split fraud latency by tier. The same header would also reach the card acquirer through `payments-svc`'s outbound `HttpClient`, which is why outbound calls to third parties must strip `baggage`.

> **Boundary check:** baggage isn't authenticated. Any hop can add, change or remove keys, so never base an authorisation or pricing decision on it; treat it as a hint. It's also limited in size by the W3C spec and by proxies' header limits, so a growing set of keys eventually gets cut off somewhere you can't see.

**Edge cases and exceptions:**

- **Synthetic traffic.** `pulsepay.synthetic=true` lets every service exclude test payouts from its SLIs. If one service drops baggage, its synthetic requests count as real. Test that key end to end.
- **Baggage across a queue** travels only if the producer injects it. The relay code later does, with `Baggage.Current`, but a message created by a background job with no incoming request carries none.

### Messaging: five operations, not two

A queue isn't a slow HTTP call. With HTTP, one request causes one server span. With messaging, the lifecycle has **five** distinct operations, and the OpenTelemetry messaging semantic conventions name them:

| Operation | Who | What happens | Span kind |
|---|---|---|---|
| **create** | Producer | A message object is created and the context is injected into it | `PRODUCER` (or none, if done inside send) |
| **send** | Producer | One or more messages are sent to the broker | `PRODUCER` (or `CLIENT` for batches) |
| **receive** | Consumer | Messages are pulled from the broker | `CLIENT` |
| **process** | Consumer | The application handles one message (or a batch) | `CONSUMER` |
| **settle** | Consumer | Complete, abandon, dead-letter or defer the message | `CLIENT` |

The messaging conventions have been evolving; at the time of writing they're not marked stable, so attribute names such as `messaging.operation.type`, `messaging.destination.name` and `messaging.batch.message_count` are shape only — check the current docs and pin a semantic conventions version in your instrumentation.

The key design point: **the context that matters lives in the message, not in the connection**. A single receive call can return 50 messages from 50 different traces. Whatever span the receive call runs under, it can't be the parent of all of them. That's the whole reason links exist.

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

*The trace has to survive every arrow. In month 1 it died between Received and Processing, and the payout went straight from Processing to Completed on a failure path.*

**In plain English:** a message has a life of its own. It's created, sent, waits, is picked up, worked on and finally settled. Each step can be a span, and the steps happen in different processes, at different times.

**The everyday analogy:** a recorded-delivery letter. You write it, hand it over the counter, it waits in a sorting office, the postman collects it, the recipient opens it, and someone signs for it. Lose the reference number at any step and the letter can't be traced. Where the analogy breaks: a letter is delivered once, but a queued message can be delivered, abandoned and delivered again, so one "sent" can have several "received".

**A worked example: the florist's payout, operation by operation.**

| Operation | Month 1 | After the fix |
|---|---|---|
| create | SDK span, under the relay's poll trace | SDK span, under the payout's trace |
| send | `send payouts`, a child of `OutboxRelay.Poll` | `publish payouts`, a child of `CreatePayout` |
| receive | One `process_batch` root for 50 messages | `receive payouts` root with 50 links |
| process | None | `process payouts`, a child of the publish span |
| settle | None; completed along with the batch | A dead-letter span with the reason `invalid-iban` |

> **Boundary check:** the five operations describe one message's life, not how many spans you must emit. All five for every message on a high-volume stream multiplies span count. Most teams always keep `send` and `process`, and take `create`, `receive` and `settle` only where the SDK emits them anyway.

**Edge cases and exceptions:**

- **Redelivery.** An abandoned message comes back with its delivery count plus one. Each attempt gets its own process span, all children of the same producer span, so you can count attempts per message in the trace.
- **Lock lost mid-process.** If the lock expires before settlement, the settle call fails, and another consumer may already have the message. Two overlapping process spans in one trace are the evidence of a lock-duration problem, not a tracing bug.
- **Scheduled and deferred messages** wait hours inside the broker on purpose. Parent-child stretches the trace across that wait; for long delays, use a link, as the decision below explains.

### Azure Service Bus: Diagnostic-Id and traceparent in application properties

Azure Service Bus messages have **application properties**: a dictionary of user-defined key-value pairs that travel with the message, separate from the body. That's the logbook. When tracing is enabled, the Azure SDKs write the context there:

- **`Diagnostic-Id`**: the original Azure SDK convention. Its value is a W3C `traceparent` string (`00-<trace-id>-<span-id>-<flags>`), despite the name. The .NET, Java, Python and JavaScript Service Bus SDKs all use it.
- **`traceparent`** and **`tracestate`**: newer SDK versions also write the W3C keys, so non-Azure consumers and generic OpenTelemetry propagators can read them. Which versions do this varies by language; shape only — check the current SDK changelog.

On the producer side the SDK creates a span per message (so each message carries its *own* context) and a send span for the batch, linked to the message spans. On the consumer side, the SDK's processor (`ServiceBusProcessor` in .NET, the equivalents in other languages) starts a process span per message and connects it to the context it found in the message. Depending on the SDK version, that connection is a **parent** (the process span joins the producer's trace) or a **link** (the process span starts a new trace that cites it). Write your queries so they work either way; the KQL later in this chapter does.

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

*Context per message, span per message, settlement per message. The month-1 worker had none of the three.*

The month-1 worker had the receive span and nothing else, and completed all 50 messages regardless of outcome. The fix isn't only tracing; it's **settling each message on its own path**: complete on success, abandon on a transient error, dead-letter on a permanent one such as an invalid IBAN. The mechanics of settlement and dead-lettering belong to the messaging track: [Settlement: every message needs an ending](#messaging-service-bus/h-settlement-every-message-needs-an-ending) and [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office). What this chapter adds is that the dead-letter action should be a span (a `settle` operation) with the reason as an attribute, in the same trace as the payout, so "where did my payout go?" is answered by the trace itself.

> **Watch out!** Service Bus **auto-forwarding** and **dead-lettering** move a message without your code running, so nothing creates a span for that move. The application properties travel with the message, though, so a consumer of the dead-letter queue can still extract `Diagnostic-Id` and link back to the original trace. Make your DLQ tooling do that.

**In plain English:** a Service Bus message has a small dictionary of labels next to its body. The Azure SDK writes the trace context there when it sends, and reads it back when it receives.

**The everyday analogy:** the routing slip stapled to an internal-mail envelope. The contents stay sealed; the slip says where it came from, and anyone handling the envelope can read it. Where the analogy breaks: the slip is only filled in if the sender's SDK has tracing switched on, and an envelope with a blank slip looks identical in the mail room.

**A worked example: peek one message.** A message on `payouts` after the fix (values shortened, illustrative):

| Application property | Value |
|---|---|
| `Diagnostic-Id` | `00-4bf9...-8e20...-01` |
| `traceparent` | `00-4bf9...-c3d1...-01` |
| `pp-business-key` | `payout:po_8KQ2X9` |
| `pp-schema` | `payout.requested.v3` |

Both context keys carry trace `4bf9...`. The span parts differ because the SDK's message span is a child of the relay's publish span; either is a valid parent.

> **Boundary check:** Service Bus carries the context; it doesn't create spans for what happens inside the broker. Waiting, auto-forwarding, session locks and expiry to the DLQ are visible only as gaps between spans and in broker metrics.

**Edge cases and exceptions:**

- **Duplicate detection.** A resend with the same `MessageId` inside the detection window is accepted and silently dropped by the broker. You'll see a second send span and no consumer span: a correct orphan producer, not a lost message.
- **Expiry.** A message whose time to live runs out moves to the DLQ (if dead-lettering on expiry is on) with no consumer span at all. The DLQ tool's link back is the only trace evidence.

> **Mini-challenge:** after the fix, Anjali finds a payout trace with `publish payouts`, six minutes of nothing, then two `process payouts` spans that overlap by 40 seconds. The first ends in a lock-lost error. What happened, and could the merchant be paid twice?
>
> <details><summary>Answer</summary>
>
> The six minutes are queue time. The first consumer then took longer than the lock duration (a hung bank call, most likely), so the lock expired, the message became visible again, and a second consumer picked it up while the first was still working. Its settle call failed with lock lost. Yes, a double payment is possible if both calls reached the bank. The worker must send the payout ID to the bank as an idempotency key and check the payout's status in SQL before calling. Then renew the lock, or give the bank call a timeout well inside the lock duration.
>
> </details>

### Kafka and Event Hubs: headers are bytes

Kafka records carry **headers**: an ordered list of key and byte-array pairs. That's the logbook for Kafka. The convention is the same as HTTP (`traceparent`, `tracestate`, `baggage` as keys), with three differences that bite:

- **Values are bytes.** You encode the `traceparent` string as UTF-8 on inject and decode it on extract. A propagator setter that writes a string into a bytes-only API fails, sometimes silently.
- **Headers can repeat.** A record that passes through two producers can carry two `traceparent` headers. Getters take the **last**; setters remove existing keys first.
- **Most Kafka clients don't instrument themselves.** Confluent's .NET client has no built-in OpenTelemetry support; Python and Java have community or agent instrumentations. Check yours, and expect to write inject and extract yourself.

**Event Hubs** has two faces:

- Through the **Event Hubs SDKs** (`EventHubProducerClient`, `EventProcessorClient`), tracing works like Service Bus: `Diagnostic-Id` in the event's properties, written and read by the SDK when Azure SDK tracing is on.
- Through the **Kafka endpoint**, Kafka headers map to event properties and back, but `Diagnostic-Id` won't be there unless someone wrote it, and byte versus string encoding across the protocols confuses people; shape only — check the current docs.

Kafka consumers poll in batches, so the Service Bus answer applies: a span per record, under a receive span for the poll. The details of consumer groups, commits and lag live in [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets); lag monitoring is in [Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps).

**In plain English:** a Kafka record has a list of headers next to its value. Trace context goes there, as raw bytes, and usually only if your own code puts it there.

**The everyday analogy:** a shipping manifest that each port reads differently: one reads paper, the next only scans barcodes. Unless the sender prints both, or everyone agrees on one, the cargo arrives as "contents unknown". Where the analogy breaks: Kafka never loses a header in transit. The "unknown" always happens at the first or last step, in your code.

**A worked example: one `risk-events` record.** `payments-svc` authorises a payment in trace `a07c...`. The producer injects `traceparent` as the 55 UTF-8 bytes of `00-a07c...-91d2...-01`, and the record lands on the merchant's partition. Forty seconds later, the Python feedback job polls 500 records, decodes the header and starts `process risk-events` as a child. The authorisation's trace now ends with a 40-second gap and then the feedback work: proof, per payment, that the fraud model learned from the outcome.

> **Boundary check:** Kafka gives you headers and nothing more: no SDK-managed context, no settlement, no broker spans. Its at-least-once delivery also shows through: after a rebalance, one record can be processed twice, producing two process spans for one send.

**Edge cases and exceptions:**

- **Compacted topics** keep the latest record per key, with its headers. A consumer rebuilding state from the start links to whichever producer wrote last, possibly months ago. Replays from the beginning get links, never parents.
- **Header keys are case-sensitive.** `Traceparent` and `traceparent` are different headers. Normalise on read, as the getter in section 5 does.

### Parent-child or span link?

This is the decision that confuses most teams, so here's the rule PulsePay adopted, and the reasoning behind it.

**Parent-child** says: "this span is part of that piece of work, and the work isn't finished until I am." **A link** says: "this span was triggered by, or is related to, that piece of work, but it's its own piece of work."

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

*One cause and a short gap: parent. Many causes, or a gap that would make the original trace lie: link.*

How PulsePay applies it:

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

Two cautions:

- **Back ends show links unevenly.** Application Insights' transaction view follows the operation ID (the trace ID); links are exported as a custom property you follow with KQL. Shape only — check your exporter version.
- **Sampling treats a linked root as a new trace** with its own decision, so a payout trace can be kept while the batch trace that processed it is dropped. Keep both by sampling on a business attribute; the sampling choices are [Chapter 2](#sre-otel)'s territory.

**In plain English:** when new work starts from an old context, you choose. Join the old trace (parent), or start a new trace that points back at it (link). One cause, same user action: join. Many causes, or much later: point back.

**The everyday analogy:** a hospital visit record versus a referral letter. A blood test taken during today's visit goes into today's record. A course of physiotherapy that starts three weeks later gets its own episode, with a referral letter citing today's visit. Lumping six weeks of physio into today's record would make today's visit look six weeks long.

**A worked example: two ways to replay one payout.** Suppose an invalid-IBAN payout is dead-lettered at 16:02 on a Monday and replayed at 14:40 on Thursday, once the merchant has corrected their details.

| | Replay as a child of the original | Replay as a new root with a link |
|---|---|---|
| The original trace's duration | About 70 hours | A few seconds, unchanged |
| Latency views built on trace duration | A p99.9 measured in days | Unaffected |
| Tail sampling | Thursday's spans miss Monday's decision window | Own decision; kept by the payout attribute rule |
| Finding it | One trace | KQL 1 by business key returns two operation IDs |

> **Boundary check:** the rule is a default, not a law. If your back end can't follow links at all, a parent may be the only way anyone finds the connection, and you accept distorted durations on that path. Write it down as an exception in the propagation contract, so it's a decision rather than a drift.

**Edge cases and exceptions:**

- **Short delay, many causes.** A debounce that merges five events from the last second into one recalculation still uses links: five causes, however small the gap.
- **Long delay, one cause.** A payout held 20 minutes in a scheduled message for the bank's cut-off is arguably the same user action. PulsePay keeps it as a parent, and relies on the attribute rule in tail sampling rather than the decision window.

> **Mini-challenge:** `notification-worker` receives a Service Bus message saying "payout completed", and sends one email and one SMS. The SMS provider calls PulsePay back by webhook 40 seconds later with a delivery receipt. Where do you use a parent, and where a link?
>
> <details><summary>Answer</summary>
>
> The process span for the message: parent from the message's `Diagnostic-Id`, because it has one cause and is part of the payout's story. The email and SMS client spans: children of the process span (synchronous calls). The webhook: a new server span in a new trace, because the provider won't send your `traceparent` back. If you put the outbound SMS span's trace ID in the provider's client reference field and it comes back in the webhook, add a link from the webhook span to it. That's a link, not a parent: the provider's callback is a separate interaction, and it might arrive minutes or hours later.
>
> </details>

### Background workers, outboxes and scheduled jobs

Queues at least have a standard place for the logbook. Your own tables and jobs don't, so you add one.

**The transactional outbox.** `payments-svc` writes the payout and an outbox row in one SQL transaction, and a relay later publishes the outbox row to Service Bus. That's the right reliability pattern (the services track covers why in [Observability and correlation IDs](#services-observability) and the outbox itself in its resilience chapter). The tracing addition is small: **two columns** on the outbox table, `TraceParent varchar(55)` and `TraceState varchar(512)`, filled from the current activity when the row is written. The relay restores the context per row before publishing.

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

*The relay's own heartbeat is a separate, cheap trace. Each published row rejoins the trace of the request that created it.*

**Table-polling workers** (a worker that picks up `Status = 'Pending'` rows) follow the same pattern: store the context with the work item when it's created, restore it when it's processed.

**Scheduled jobs** (the nightly reconciliation, a Container Apps job on a cron schedule, an AKS `CronJob`, a Function timer trigger) have no upstream request at all. Each run is a **new root trace**. Give it what it needs to be findable:

- A stable span name (`job reconcile-payouts`) and attributes for the run ID and the time window.
- A link to the trigger, if it has a context (a pipeline run, a scheduled message).
- A span per item, linked to the item's stored context. When reconciliation finds a mismatch, the 03:10 page should carry a link to the payout's original trace.

**Fire-and-forget** (`Task.Run`, a Python thread) is the cousin nobody plans. In .NET the activity flows into `Task.Run` and then outlives its parent; in Python, `contextvars` flow into `asyncio` tasks but not into threads you create. The honest fix: don't fire and forget inside a request. Use a queue, where the logbook travels with the work.

**In plain English:** when your own code parks work in a table or schedules it for later, no SDK carries the context for you. Add a column (or an argument) for it, and read it back when the work resumes.

**The everyday analogy:** a nursing handover. The night nurse doesn't just leave; she writes the chart: what was done, what's pending, the case number. The day nurse reads it before touching anything. An outbox row without a `TraceParent` column is a patient left in a bed with no chart.

**A worked example: three rows, three outcomes.** The relay polls and finds three rows (illustrative):

| Row | `TraceParent` | The publish span becomes |
|---|---|---|
| A payout written two seconds ago | `00-4bf9...-c3d1...-01` | A child of `CreatePayout`, in the payout's trace |
| A refund written before the migration | null | A child of the poll span (the fallback in the code section) |
| A payout written under an unsampled request | `00-77e0...-a91b...-00` | Not recorded by a parent-based sampler, but still published |

The third row is the subtle one. The message goes out with its context, so the worker drops its spans too, consistently. The business key in the logs is then the only trail, which is why it's mandatory.

> **Boundary check:** a stored context is a pointer to a trace that may no longer exist in the back end. Retention and sampling both decide whether there's anything to land on, so for work that resumes after weeks, store the business key too; the trace link alone will dangle.

**Edge cases and exceptions:**

- **Bulk inserts.** A job that inserts 10,000 work items in one go writes its own context into every row, so every item claims the same parent. Link instead, or store per-item contexts if each item has its own cause.
- **Rows re-queued by a person.** An operator who re-queues a row from an admin screen should store the admin request's context and keep the old one as a link, so the trace shows who pushed it.

### Database spans

Database calls are synchronous, so the driver instrumentation creates a `CLIENT` span as a child of the current span: `OpenTelemetry.Instrumentation.SqlClient` in .NET (or the EF Core one; pick one, or you'll double-count), and equivalents for `pyodbc`, `psycopg`, SQLAlchemy, `mssql` and `pg`.

Things that go wrong with database spans:

- **Attribute names changed.** The database semantic conventions were stabilised with renamed attributes (`db.system.name`, `db.namespace`, `db.query.text`, `db.operation.name`), while many instrumentations still emit the older `db.system` and `db.statement`. Pin the conventions version and write queries that accept both during the migration; check the current docs for your instrumentation's opt-in setting.
- **Query text and personal data.** Record SQL text only if it's **parameterised**; concatenated SQL puts IBANs into traces. Never capture parameter values.
- **The span shows time, not why.** A 1,200 ms span doesn't say lock wait, log flush or bad plan. You need the database's own evidence.
- **Joining a trace to the database's view.** To find the trace's query in Query Store or in `sys.dm_exec_requests`, put the trace context into the session. Three ways, each with a catch:
  - `SET CONTEXT_INFO` with the trace and span IDs (24 of its 128 bytes) at the start of each unit of work. It's visible to *other* sessions in `sys.dm_exec_requests` and `sys.dm_exec_sessions`, and Extended Events can capture it, so a DBA looking at a blocking chain can see which trace each blocked request belongs to.
  - `sp_set_session_context` with a `traceparent` key. Richer, but readable only from inside the same session, so it helps auditing triggers and procedures, not someone else's blocking query.
  - A comment in the SQL text in the style of **sqlcommenter** (an OpenTelemetry project that appends `/*traceparent='00-...'*/` to queries). It shows up wherever the text does, but a different comment per trace can make each statement look distinct to plan caching and Query Store; check the docs before using it on high-volume SQL Server or Azure SQL queries.
  - Whichever you choose, set it **per unit of work**: pooled connections are reused, so a value set once per connection will tag the wrong trace.

**In plain English:** every SQL call becomes a span with its timing and (sanitised) query text. You can also stamp the trace ID onto the database session, so the database's own tools can point back at the trace.

**The everyday analogy:** a ticket on the kitchen rail. The chef can see that a dish is slow, but only knows which table is waiting if the ticket carries the table number. Where the analogy breaks: pooled connections are reused like a ticket that never leaves the rail, so a stale table number is worse than none. Set it per unit of work.

**A worked example: the 1.2-second lock.** The demo trace shows `SELECT balance WITH UPDLOCK` taking 1,210 ms, which says "slow" and nothing more. With `CONTEXT_INFO` set, the blocking query in the code section, run during a repeat test, shows the payout's session waiting on `LCK_M_U`, and its `blocking_session_id` resolves to a trace from the dashboard's balance refresh. Two traces, one lock, and the cause found in minutes instead of by reading code.

> **Boundary check:** a SQL span measures what the client saw, including the network and any wait for a pooled connection. A slow span with a fast query in Query Store points at the pool or the network, not the database. And work the database does on its own (triggers, change tracking, index maintenance) carries no trace context at all.

**Edge cases and exceptions:**

- **Batched commands.** EF Core can send several statements in one round trip, so one span covers them all and can't say which insert was slow.
- **Stored procedures** appear as one `EXEC` span. Session context and Query Store are the only way inside.

> 🔗 **Deep dive:** once the trace has led you to a slow SQL span, the forensics are in the Databases track: [Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock) for lock waits like the one in the flamegraph below, and [Parameter sniffing, step by step](#db-execution-plans/h-parameter-sniffing-step-by-step) for plans that are fast for one merchant and slow for another.

### Browser to backend: the JavaScript SDK and CORS

The merchant's click is where the payout really starts, so it's where the trace should start. In the browser you have two options:

- **OpenTelemetry for the web** (`@opentelemetry/sdk-trace-web` with the `fetch` and XHR instrumentations), exporting OTLP to a Collector endpoint for browser traffic.
- **The Application Insights JavaScript SDK** (`@microsoft/applicationinsights-web`), sending page views, dependencies and exceptions straight to Application Insights. In W3C `distributedTracingMode` it injects `traceparent`; check the defaults in your version.

Either way, the browser **won't add `traceparent` to a cross-origin request unless you list the origin** (`propagateTraceHeaderCorsUrls` in OpenTelemetry web; `enableCorsCorrelation` and `correlationHeaderDomains` in the Application Insights SDK), so trace IDs don't leak to third-party origins.

Then CORS gets a vote. `traceparent` isn't a CORS-safelisted header, so the call triggers a **preflight**, and the API must list `traceparent` and `tracestate` in `Access-Control-Allow-Headers`. If it doesn't, the browser blocks the request outright, which is how PulsePay's frontend team ended up switching injection off.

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

*Two configurations must agree: the SDK's list of origins that receive the header, and the API's list of headers it accepts. Get either wrong and you lose the trace, or the request.*

A few browser-specific notes:

- **Cache the preflight** with `Access-Control-Max-Age`, or every API call pays a round trip. Browsers cap the value; check current limits.
- **Server-rendered pages** can carry the server's context to the browser in a `<meta name="traceparent">` tag (in OpenTelemetry web, the document-load instrumentation reads it), so the page load and the server render share a trace.
- **Expose the trace ID to support.** When an API call fails, show the trace ID (or a short reference that maps to it) in the error message. A merchant reading "reference 91ac3f" to Ashwini's support team saves an hour of searching. The `traceresponse` header (a W3C draft) or a plain custom response header can carry it back.
- **Sample browsers deliberately.** A parent-based sampler in the API follows the browser's decision, so the browser's rate becomes your trace rate for that path.

**In plain English:** to start the trace at the user's click, the browser must send `traceparent` to your API. Browsers treat it as a non-standard header, so the API has to say "yes, I accept that header" in a preflight first.

**The everyday analogy:** a visa check before boarding. The traveller carries an extra document, and the airline checks whether the destination accepts it. If it isn't on the list, the traveller doesn't fly at all; they don't arrive without the document, they don't arrive. Where the analogy breaks: a successful check is cached for `Max-Age` seconds, so regular travellers aren't checked on every trip.

**A worked example: break 1, before and after.**

| | Before | After |
|---|---|---|
| The API's `Access-Control-Allow-Headers` | `authorization, content-type` | Adds `traceparent, tracestate` |
| What the browser does | Blocks the POST; a CORS error in the console | Sends the POST with the header |
| Server-side telemetry | Nothing: the POST never arrived | A `SERVER` span whose parent is the browser's fetch span |

The frontend team's workaround, switching injection off, made the POST work again and made every trace start at the API.

> **Boundary check:** browser telemetry is what one user's device saw, through ad blockers, flaky Wi-Fi and closed tabs. Spans from tabs that close mid-request never arrive, so browser data leans towards success. Use it to connect traces and to see client-side latency, not as an SLI on its own.

**Edge cases and exceptions:**

- **Ad blockers** block requests to well-known telemetry endpoints. Serve the browser OTLP endpoint from your own domain, and expect some loss anyway.
- **Same-origin calls** need no preflight. Serving the API on the dashboard's own host (a path on one Front Door endpoint) removes the CORS step entirely.
- **Credentials and wildcards.** With credentials allowed, CORS won't accept `*` for origins or headers. List them explicitly, as the API Management policy in the code section does.

> **Mini-challenge:** API Management handles CORS for `merchant-api`. A developer adds `traceparent` to the ASP.NET Core CORS policy, deploys, and the browser still blocks the POST. Why?
>
> <details><summary>Answer</summary>
>
> API Management answers the preflight itself, from its own `cors` policy, so the backend's policy is never consulted. Add `traceparent` and `tracestate` to the `allowed-headers` list in the API Management policy too, as section 7 of the implementation shows.
>
> </details>

### One trace, from click to SQL

By week 4 of month 1, every break on the payout path is fixed. Sayali asks for a demo: one payout, one trace, and a flamegraph that the CTO, **Sharad Gharpure**, can read without a glossary. Here's what it showed (times are from the trace, rounded):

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

*The click took 1.4 seconds, and 1.2 of it was one SQL statement waiting for a lock. Nobody had guessed that before the trace connected.*

Two things jumped out the moment the trace was whole:

1. **The 1.2-second lock wait.** `CreatePayout` reads the merchant's balance with `UPDLOCK` so two payouts can't overdraw it. That's correct. But the dashboard's "refresh balance" call took the same lock inside a long transaction, so every payout waited behind it. The fix was in the dashboard query, not the payout path. Until the trace crossed from the browser into SQL, nobody could see that the merchant's own screen was slowing the merchant's own payout.
2. **Queue time is visible.** The gap between the publish span and the process span is 740 ms of queue wait, which nobody had measured before. With producer and consumer spans in the same trace, queue time is simply `process.start - publish.end`, and you can chart it per queue. That's the number you'll want in the payouts SLO in [Chapter 4](#sre-slos).

The same flamegraph as a critical path, from the gantt's own numbers:

| Segment | Time | Share of 3,400 ms |
|---|---|---|
| API path to commit (1,210 ms of it the lock wait) | 1,360 ms | 40% |
| Waiting for the relay's next two-second poll | 540 ms | 16% |
| Publish | 60 ms | 2% |
| Queue wait | 740 ms | 22% |
| Worker (600 ms of it the bank call) | 700 ms | 21% |

The relay's poll interval is now a visible design constant: it adds up to two seconds to every payout.

> **Boundary check:** one trace is one sample. The lock wait was real for this payout; whether it's typical needs the same span's percentiles across thousands of traces, or a histogram metric. Never tune from a single flamegraph, and treat the gap between browser and server spans as approximate, because the browser's clock is the user's.

> **Interview tip:** when asked "how do you trace through a message queue?", don't stop at "put the trace ID in a header". Say: per-message context in application properties or headers, per-message process spans, **parent for one cause, links for batches**, settlement as part of the trace, and a production check that counts orphaned consumer spans. That's the difference between having read the docs and having run it.

### What breaks propagation

Every break PulsePay found fell into one of a handful of families. The services track lists the usual suspects in [What breaks propagation (the usual suspects)](#services-observability/h-what-breaks-propagation-the-usual-suspects); this is the async-heavy version.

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

*Six families. Each has a test that catches it before production does.*

Mapped onto the 41 edges from the review: the 13 custom receive loops and 3 scheduled jobs were **extract missing**; the 8 outbox relays were **inject missing**; the 6 Kafka edges were inject missing or **format mismatch**; the 5 fire-and-forget calls were **context not current**; the 4 browser edges were **stripped in transit** by CORS or never configured; the 2 webhooks were extract missing by nature.

> **Boundary check:** the family tells you where to look, not what to do. A webhook can never be made to send your context back, so it needs a link through a correlation field, while a receive loop just needs an extract. And fixing an outer break often exposes an inner one: once the outbox carried context, the worker's batch span became the visible break. Re-run the end-to-end test after each fix.

### Testing propagation like a contract

Propagation fails silently. Nothing throws, no request fails, and every individual service's telemetry looks healthy. So you test it the way you test an API contract, at three levels:

1. **Unit tests with an in-memory exporter.** Producer and consumer in one test process; assert the consumer's span has the producer's trace ID, and that its children attach to it.
2. **An end-to-end trace test.** In pre-production, a synthetic payout runs the real path from the browser to a fake bank; the test queries the trace store for the returned trace ID and fails if any expected service is missing.
3. **A production propagation SLI.** The **orphan rate**: consumer and job spans with neither a parent nor a link, per service, per day. A library upgrade, a new queue or a proxy rule shows up as a step change.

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

*Three nets with different holes. Unit tests catch code; the end-to-end test catches configuration; the orphan rate catches everything else.*

> **Try this yourself:** pick one queue in a system you know. Send one message with a known trace ID from a test harness, then search your trace back end for that trace ID. Count the services that appear. If the answer is "only the producer", you've found your first broken edge, and you've built the skeleton of your end-to-end test.

**The everyday analogy:** smoke alarms. You press the test button (the unit test), run a fire drill (the end-to-end test), and keep a panel that flags any alarm that has gone quiet (the orphan rate).

> **Boundary check:** tests prove propagation only on the paths they exercise. The synthetic payout covers the happy path, so a dead-letter, a replay or a rare message type can still break unseen. The orphan rate covers every path, but only for the consumers listed in the query. Use an always-on sampler in unit tests, or they fail at random.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Every synchronous call between your services**, always.
- **Every message that carries business work.** If a customer could ask "what happened to my X?", the message needs context.
- **Every outbox and work table** whose rows someone will ask about later. Two columns, a few bytes per row.
- **Every scheduled job**, as a root span with a stable name and links to its causes.
- **The browser**, for money-moving flows: checkout, payment links and the dashboard's payout actions.
- **Database spans** on every service, with sanitised query text. That's where the time usually goes.

### When NOT to use it

- **Don't put high-cardinality business IDs in metric labels just because they're on the span.** `payout.id` belongs on spans and logs; it must never become a metric dimension. That mistake, with `MerchantId`, is what exploded PulsePay's series count in week 1 ([Chapter 1](#sre-pillars)).
- **Don't trace at 100% to make async traces "complete".** The answer is consistent sampling decisions, not keeping everything. Every Kafka record on a 50,000-per-second stream is a bill, not observability.
- **Don't stretch one trace across days.** A dead-letter replay three days later, a monthly settlement run, a refund issued a week after the payment: new trace, with a link. A three-day trace breaks duration views, latency percentiles and sampling buffers.
- **Don't link everything to everything.** A settlement batch built from 4,000 payouts doesn't need 4,000 links. Cap links (PulsePay uses 128), record the full count as an attribute, and store the full list of IDs in the business data where it belongs.
- **Don't use baggage as a data bus.** It goes everywhere, including third parties. Short, non-sensitive, allow-listed keys only.
- **Don't build a vanity "service map" and call it done.** A beautiful map with every service connected can still hide a consumer that starts a new trace per message: the map draws the edge from the broker's dependency span, not from a connected trace. Measure the orphan rate instead.

### Hard boundaries and costs

- **Message size.** Context adds roughly 100 to 200 bytes per message: trivial against Service Bus Standard's 256 KB, but cap `tracestate` and `baggage`.
- **Span volume.** Per-message spans multiply span count by the message rate. Budget for it, and sample parent-based.
- **Link limits.** SDKs cap links per span (a default of 128 in several SDKs; check yours). Excess links are dropped silently.
- **Back-end support for links.** Not every trace viewer renders links well, and Application Insights stores them as a property you follow with KQL. Plan your investigation queries around that.
- **Sampling consistency.** Tail sampling needs a whole trace on one Collector instance (route by trace ID) and can't see across a link. To keep linked traces together, decide on a business attribute both carry.
- **Clock skew.** Queue time across hosts can come out slightly negative. Treat small negatives as zero.
- **Personal data.** Payout and merchant identifiers in spans are personal data in the EU; retention in `law-pulsepay-prod` is a compliance decision, not just Aparna's cost one.
- **Library drift.** SDK switches, package names and semantic conventions change between versions. Pin them, and let the end-to-end test catch regressions.

> **Watch out!** The most dangerous propagation bug is the one that **half works**. A consumer that extracts context but doesn't make it current produces a process span with the right parent, and then every database and HTTP child span attaches to the *previous* current span (often the receive span, or nothing). The trace looks connected at the top and empty underneath. Unit-test the children, not just the process span.

> **Mini-challenge:** a team lead proposes keeping 100% of traces for a week "to prove our traces are connected". What do you propose instead?
>
> <details><summary>Answer</summary>
>
> Connectedness doesn't need full sampling. The orphan rate (KQL 2) works on sampled data, because `ItemCount` says how many spans each stored row represents, and a broken edge is just as broken at 1% as at 100%. The end-to-end test proves specific paths. A week at 100% would multiply ingestion cost and still not tell you which edge is broken.
>
> </details>

## Templates, formulas and queries

### Template 1: the propagation contract

Every boundary gets one row, owned by the team that owns the producer. PulsePay's version lives next to the service catalogue, and the end-to-end test reads it.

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

For any message PulsePay sends, whatever the broker:

| Property | Required | Example | Notes |
|---|---|---|---|
| `Diagnostic-Id` | Yes (Service Bus, Event Hubs SDK) | `00-91ac3f...-5e02...-01` | Written by the Azure SDK; don't overwrite it |
| `traceparent` | Yes (all brokers) | Same format | Written by the SDK or by your propagator |
| `tracestate` | If present | `pp=t:payout` | Cap at 256 bytes |
| `pp-business-key` | Yes | `payout:po_8KQ2...` | The ID support will search for; also set as a span attribute |
| `pp-schema` | Yes | `payout.requested.v3` | Lets the consumer pick a handler and a span name |
| `pp-origin` | Yes | `payments-svc` | The producing service, for DLQ triage |

The business key is the escape hatch. When a trace is broken (it will be, somewhere), the business key on spans, logs and messages lets one query stitch the story together anyway.

### Formula: queue time and end-to-end latency

For a message `m` with a producer span `P` and a consumer process span `C`:

- **Queue time** = `C.start − P.end`. For the demo payout: 2,700 ms − 1,960 ms = **740 ms**.
- **End-to-end latency** = `C.end − root.start`, where `root` is the trace's first span (the browser click). Demo payout: 3,400 ms − 0 ms = **3.4 s**.
- **Payout completion time** (what the payouts SLO measures) = `bank call success time − payout created time`, read from business events, not from spans, because spans can be sampled away and the SLO can't be. Sampling makes traces a **diagnostic** tool, not an **accounting** one. This point comes back in [Chapter 4](#sre-slos).

Worked example: across one week, the `payouts` queue processed 92,000 messages. With per-message spans and parent links, the p50 queue time was 0.6 s and the p99 was 38 s. The p99 was all Monday mornings, when merchants request payouts in a burst after the weekend and `payout-worker` scales out from 2 to 12 replicas. That single number led to a KEDA scaler change that pre-scales at 07:45 on Mondays.

> **Boundary check:** queue time from spans exists only where both the producer and consumer spans were kept, so the percentiles come from the sampled subset. That's fine for diagnosis and wrong for an SLO. Scheduled messages wait on purpose, so subtract their scheduled time, and for redelivered messages measure to the **first** process span.

> **Mini-challenge:** a publish span ends at 09:00:00.050. The first process span starts at 09:00:02.000 and abandons the message after a bank `503`. The second starts at 09:00:32.000 and completes at 09:00:33.000. What's the queue time, and how long from publish to success?
>
> <details><summary>Answer</summary>
>
> Queue time to the first attempt: 2,000 − 50 = **1,950 ms**. Publish to success: 33,000 − 50 = **32,950 ms**. The 30-second difference is the retry, and that's why the payouts SLO measures completion from business events rather than from queue time alone.
>
> </details>

### KQL 1: follow a payout by business key, even across broken edges

Workspace-based Application Insights tables in `law-pulsepay-prod`. Column names are those of the `App*` tables; property names such as `pulsepay.business_key` depend on how you set attributes.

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

If the result shows **more than one** `OperationId`, the payout's story spans several traces: either by design (a link) or because something is broken. Either way you now have all of it.

### KQL 2: the orphan rate per consumer service

A consumer span with no parent and no link is an orphan. In Application Insights, a root request has an empty `ParentId` (or a `ParentId` equal to its `OperationId` in some older SDKs), and links appear in a custom property; the property name `_MS.links` used here is shape only — check what your exporter writes.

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

Note `sum(ItemCount)` rather than `count()`: with sampling on, each stored row can represent several spans. PulsePay's targets: under 1% for queue consumers (the remainder are scheduled-job roots and replays) and a ticket on any day-over-day jump of 5 percentage points.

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

The `DependencyType` value for Service Bus dependencies and the attribute holding the queue name differ by SDK and exporter version; run `AppDependencies | where AppRoleName == "payments-svc" | summarize count() by DependencyType, Name` first and adjust. The `max_of(0.0, ...)` clamps small negatives from clock skew. Deeper KQL technique (joins at scale, `make-series`, anomaly detection) is [Chapter 7](#sre-kql)'s job.

### KQL 4: log lines with no trace context

The month-1 warning had no trace ID. This finds the services still doing that:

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

When the Collector does tail sampling, every span of a trace must reach the same sampling instance. PulsePay runs a two-tier Collector on AKS: a load-balancing tier that routes by trace ID, and a sampling tier. Shape only — check the current component names and options in the Collector contrib distribution; the full pipeline design is in [Chapter 2](#sre-otel).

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

The `decision_wait` is the catch for async flows: a consumer span that arrives 38 seconds after its producer misses the 10-second decision window, and gets decided on its own. For long queues, keep money-moving flows by attribute (which works on each span independently) rather than relying on the trace being complete within the window.

### Runbook: "the trace stops at the queue"

1. **Confirm it's a break, not a delay.** Search the consumer's spans for the business key (KQL 1). If they exist in a different trace, the break is propagation. If they don't exist at all, the message may still be queued or in the DLQ: check the queue's active and dead-letter counts.
2. **Check the message.** Peek a message (Service Bus Explorer in the portal, or a peek in code) and look at its application properties. No `Diagnostic-Id` or `traceparent`: the **producer** isn't injecting (Azure SDK tracing off, a custom sender, or the outbox missing its context columns).
3. **Context present, consumer orphaned.** The **consumer** isn't extracting: a custom receive loop, a batch handler, or an SDK version without tracing enabled. Check whether it uses the SDK's processor and whether the Azure SDK activity sources are registered.
4. **Consumer span connected, children missing.** The context is extracted but not made **current**. Look for a span started without `start_as_current_span` (Python) or without being the ambient `Activity` (.NET).
5. **Everything connected in test, broken in production.** Look at what differs: a proxy, a sampler setting, a library version, a feature flag that routes through a different sender.
6. **Fix, then add the edge to the end-to-end test** and the propagation contract table, and watch the orphan rate drop.

## Azure and code implementation

PulsePay's services export OpenTelemetry to the Collector on AKS (OTLP), and the Collector exports to `appi-pulsepay`, which stores data in `law-pulsepay-prod`. The snippets below show the propagation-specific parts; the SDK, exporter and Collector set-up are [Chapter 2](#sre-otel)'s.

A note on distributions. Microsoft now steers **new** .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (`Microsoft.OpenTelemetry`, `@microsoft/opentelemetry`, `microsoft-opentelemetry`); its GA status is unconfirmed, so check the current docs. Teams on the **Azure Monitor OpenTelemetry Distro** need do nothing, and Java stays on it. Propagation is identical under both, so the snippets use the Azure Monitor Distro or plain OpenTelemetry with OTLP, whose APIs are settled.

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

The write side, inside the same transaction as the payout:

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

The relay. Its poll loop is its own cheap root trace; each row's publish span rejoins the request's trace, and the context is written into the message both by the Azure SDK (`Diagnostic-Id`) and explicitly (`traceparent`, `tracestate`) so any consumer can read it.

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

> **Watch out!** `ActivitySource.StartActivity(name, kind, parentContext)` falls back to `Activity.Current` as the parent when `parentContext` is `default`. If a row has no stored context (rows written before the migration), the publish span becomes a child of the poll span, which is the right fallback. Without `Activity.Current = null` before the poll, the poll itself would be a child of whatever ran last on that thread.

### 3. .NET: consumers, with the SDK processor and with a hand-written batch loop

With `ServiceBusProcessor`, the SDK starts the process span from the message's context for you. Your job is to enrich it and to settle on every path. `notification-worker` is a .NET service:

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

Thirteen of PulsePay's broken edges were hand-written batch loops. Where a batch loop is genuinely needed (to process in bulk for throughput), this is the shape: a receive span with links to every message, a process span per message whose parent is the message's own context, and settlement per message.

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

> **Mini-challenge:** spot the bug. A teammate's version of the `notification-worker` handler wraps the email send in `try`, catches `Exception`, logs a warning, and calls `CompleteMessageAsync` after the `try` block, on every path.
>
> <details><summary>Answer</summary>
>
> It's the month-1 bug in C#: every failure is logged and then completed, so the message is deleted. The trace shows a process span with no error and a successful settle. Complete only on success, dead-letter permanent failures with a reason, abandon (or rethrow) transient ones so the delivery count rises, and record the exception on the span. The one improvement over month 1: the warning does carry trace IDs, because the processor's span is current.
>
> </details>

### 4. Python: the rewritten `payout-worker`

The worker that lost the payout, rewritten. Three changes: context per message, settlement per message, and logs attached to spans.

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

The Python Service Bus SDK, with Azure SDK tracing on, also creates its own spans for the receive call. You may see both the SDK's receive span and yours; keep yours (it carries the links you control) or drop it if the SDK's version already links every message. Check the current SDK behaviour before deciding.

### 5. Kafka and Event Hubs: inject in .NET, extract in Python

`payments-svc` (.NET) publishes a payment-outcome event for every authorisation to the `risk-events` hub through the Event Hubs Kafka endpoint, using Confluent's .NET client, which doesn't propagate on its own:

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

The Python consumer (a model-feedback job inside `fraud-svc`) extracts per record, taking the **last** header with the key:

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

If you consume the same hub with the Event Hubs SDK instead (`EventProcessorClient` in .NET, `EventHubConsumerClient` in Python), the SDK reads `Diagnostic-Id` from the event's properties when Azure SDK tracing is enabled, but a Kafka producer writes only what you inject. Inject `traceparent` everywhere, and have SDK-side consumers fall back to it. The Entra authentication for Kafka clients is in [Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id).

### 6. Scheduled jobs: a root with links, and a flush before exit

The nightly `reconcile-payouts` job runs as an Azure Container Apps job on a schedule. Each run is a root span; each mismatch links to the payout's original trace, read from the payout row (which now stores the `TraceParent` of the request that created it, like the outbox).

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

The same rule applies to any pod that is about to stop: flush on shutdown, within the termination grace period. The race between `SIGTERM`, in-flight work and the grace period is explained in [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors).

The job itself, created with the Azure CLI (shape only — check the current `az containerapp job` options):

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

Option A, OpenTelemetry for the web. Shape follows the 2.x JavaScript SDK; constructor options changed between major versions, so check the current docs.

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

Option B, the Application Insights JavaScript SDK, sending straight to `appi-pulsepay`:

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

The API side must accept the header. In ASP.NET Core:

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

If API Management sits in front and handles CORS, its policy must list the same headers, or it answers the preflight itself and the backend's policy never gets a say:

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

So a DBA looking at a blocking chain in `sqldb-payments` can tell which trace each request belongs to:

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

And the matching query for whoever is investigating a lock wait like the 1.2-second one in the flamegraph:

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

Paste the `trace_id` into Application Insights' transaction search and you're looking at the request that's waiting, and its parent all the way back to the merchant's click.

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

**Python unit test** for the worker: the process span must continue the producer's trace, its children must attach to it, and a bad IBAN must be dead-lettered, not completed.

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

**JavaScript end-to-end test** in pre-production: Playwright presses the button, reads the reference header, and asks Log Analytics whether every expected service appears in that trace.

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

The test uses the identity of the pipeline (workload identity federation), not a key. It polls because ingestion into Log Analytics takes a few minutes. If `payout-worker` never appears, the propagation contract is broken and the build stops.

### 10. A production alert on the orphan rate

Run KQL 2 as a scheduled query alert so a regression shows up the day it ships. Shape only — check the current `az monitor scheduled-query` arguments.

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

Severity 3, routed to tickets, not pages. A broken trace edge is urgent the next working day, not at 3 AM. Alert routing is [Chapter 5](#sre-burn-rate)'s subject.

### Production checklist

- [ ] One propagator everywhere: W3C Trace Context plus Baggage; legacy formats only during a migration with an end date.
- [ ] Azure SDK tracing on in every service that uses Service Bus or Event Hubs.
- [ ] Every message carries `Diagnostic-Id` or `traceparent`, a business key, a schema and an origin.
- [ ] Consumers: a current process span per message from its context; settlement per message.
- [ ] Batch receives: a root span with capped links, never one span for 50 messages' work.
- [ ] Kafka: inject UTF-8 bytes, remove existing keys first; consumers take the last header.
- [ ] Outbox and work tables have `TraceParent` and `TraceState` columns, written in the same transaction as the work.
- [ ] Scheduled jobs start a root span with a stable name, link to their trigger and to the items they process, and flush before exit.
- [ ] Browser SDK lists exactly the API origins that receive `traceparent`; CORS (and API Management, if it handles CORS) allows `traceparent` and `tracestate`.
- [ ] API responses expose a trace reference to the client and to support.
- [ ] Database spans on every service, with parameterised and sanitised query text; trace IDs in `CONTEXT_INFO` for services that suffer lock waits.
- [ ] Logs are emitted through the OpenTelemetry logging bridge so every line carries trace and span IDs; KQL 4 shows under 5% of lines without them.
- [ ] Unit tests with in-memory exporters for every producer and consumer; one end-to-end trace test per critical flow in pre-production.
- [ ] Orphan rate per consumer service on a dashboard, with a ticket alert on step changes.
- [ ] Baggage keys on an allow-list; incoming `baggage` from the internet stripped at the edge.

## War stories

> **War story:** *The retry that joined a three-day-old trace.* After the month-1 fixes, PulsePay's DLQ replay tool restored each message's original context as the **parent** of the replayed process span. It looked elegant, until the latency dashboard, built on trace durations, showed a p99.9 of 71 hours: replays had stretched traces across days. The tail sampler, waiting 30 seconds per trace, had also dropped the replays. **Lesson:** a continuation that happens long after the original, or because a human pressed "replay", is a new trace with a **link**. Parents are for work that is part of the same, still-running story.

> **War story:** *The header that came back twice.* The `risk-events` records passed through a small enrichment service that consumed a record, added fields and produced it again, copying the incoming headers to the outgoing record and then letting its own propagator inject. Every enriched record carried **two** `traceparent` headers: the original and the enricher's. The downstream Python consumer used a getter that returned the **first** value, so every downstream span attached to the original producer and skipped the enricher entirely. The trace looked connected and was quietly wrong: a 900 ms enrichment delay was attributed to Kafka. **Lesson:** setters remove before they add; getters take the last value; and a unit test asserts that the consumer's parent is the *nearest* producer, not just *a* producer.

> **War story:** *The preflight nobody saw.* An e-commerce team (not PulsePay) turned on browser tracing on a Friday afternoon. Their API's CORS policy didn't allow `traceparent`, so every preflight failed and the checkout button did nothing. Server-side dashboards stayed green: the blocked requests never reached the server. Customers told them 40 minutes later. **Lesson:** browser telemetry changes every API call's headers. Ship CORS first, propagation behind a flag, and watch client-side errors too. If server-side success is your only SLI, this failure is invisible, which is where [Chapter 4](#sre-slos) picks up.

## Interview corner

**Q1. How does trace context cross an Azure Service Bus queue, and how does it get lost?**

The producer's Azure SDK writes the context into each message's application properties: `Diagnostic-Id`, holding a W3C `traceparent` value, and in newer SDKs `traceparent` and `tracestate` too. The consumer's SDK processor reads it and starts a process span connected to it, as a parent or a link depending on the version. It's lost when Azure SDK tracing isn't enabled; when an outbox relay sends under its own context; when a hand-written receive loop never reads the property; or when the new span isn't made current, so children attach elsewhere. I also make settlement and dead-lettering spans in that trace, so "where did my message go?" is answered by the trace itself.

**Q2. When do you use a span link instead of a parent-child relationship?**

Parent-child means "part of the same piece of work"; a link means "caused by, or related to". Parent when there's exactly one cause and the story is still running, like a message processed seconds after an API call. Links when there are many causes (a batch of 50 messages from 50 traces, a fan-in), because a span has only one parent, and when joining would distort the trace (a dead-letter replay days later, a nightly job). The trade-off: some back ends render links poorly, and a linked root gets its own sampling decision, so I sample money-moving flows on a business attribute.

**Q3. You've instrumented everything, but traces from your Kafka consumers are all single-span roots. How do you debug it?**

Look at a record's headers. No `traceparent`: the producer isn't injecting, so add a propagator inject with a setter that writes UTF-8 bytes and removes existing keys. Header present: the consumer isn't extracting, or its getter fails on bytes. Right parent but orphaned children: the context isn't current. Then check for B3 on one side and W3C on the other. Fix it, add an in-memory exporter unit test asserting matching trace IDs, and watch the orphan rate so the next regression shows up in a day.

**Q4. How do you get the browser into the same trace as the backend, and what can go wrong?**

Use the OpenTelemetry web SDK's fetch instrumentation, or the Application Insights JavaScript SDK in W3C mode, and list exactly which API origins receive `traceparent`. Because it isn't a CORS-safelisted header, the API (and API Management, if it answers preflights) must allow `traceparent` and `tracestate`; otherwise the browser blocks the call and server-side telemetry never sees it. Ship the CORS change first and the browser change behind a flag, cache preflights, and return the trace ID in a response header for support.

## Check your understanding

1. What are the three ways context gets lost at an async hand-off?

<details><summary>Answer</summary>

Inject missing (the context was never written into the message, row or header), extract missing (nobody read it back), and context not made current (it was read, but child spans attach to something else).

</details>

2. A batch receive returns 40 messages from 40 traces. What span shape do you want?

<details><summary>Answer</summary>

A root receive span with up to 40 links, a process span per message whose parent is that message's own context, and settlement per message, inside its process span.

</details>

3. What happens if a consumer extracts the context but never makes it current?

<details><summary>Answer</summary>

The process span has the right parent, but its SQL and HTTP child spans attach to whatever was current before, or start new roots. The trace looks connected at the top and empty underneath.

</details>

4. A refund is issued from a support ticket six days after the payment. Parent or link?

<details><summary>Answer</summary>

A new root with a link to the payment's context. A six-day parent would distort durations and miss every sampling window.

</details>

5. Why can browser tracing make an API call fail outright?

<details><summary>Answer</summary>

`traceparent` isn't a CORS-safelisted header, so the browser sends a preflight. If the API (or API Management, when it answers preflights) doesn't allow the header, the browser blocks the real request, and server-side telemetry never sees it.

</details>

6. The orphan rate for one consumer jumps from 0.5% to 30% the morning after a release. What's your first check?

<details><summary>Answer</summary>

Peek a message and look for `Diagnostic-Id` or `traceparent`. Missing: the producer stopped injecting. Present: the consumer stopped extracting, or stopped making the context current. Then compare library versions and senders between the release and the one before.

</details>

## Key takeaways

1. **Async boundaries need a logbook.** Write the context down with the work (message properties, Kafka headers, outbox columns, job arguments) and read it back when the work resumes. Instrumentation does HTTP and gRPC for you; it rarely does your tables and loops.
2. **Context per message, span per message, settlement per message.** One span and one "complete all" for a batch of 50 is how a payout disappears with every dashboard green.
3. **Parent for one cause, links for many or for late.** Batches, fan-ins, replays and scheduled jobs are new roots with links.
4. **The business key is the escape hatch.** Put it on spans, logs and messages, so you can stitch a story together even where a trace is broken.
5. **The browser and the database are part of the trace.** CORS must allow `traceparent`; the SQL session can carry the trace ID into blocking forensics.
6. **Traces diagnose; they don't count.** Sampling makes them unreliable for accounting. Measure completion from business events, which is the starting point of [Chapter 4](#sre-slos).
7. **Test propagation like a contract,** and watch the orphan rate in production.

## Sources

- OpenTelemetry: [Context propagation](https://opentelemetry.io/docs/concepts/context-propagation/), [Traces: span links](https://opentelemetry.io/docs/concepts/signals/traces/#span-links) and the [specification status page](https://opentelemetry.io/docs/specs/status/)
- OpenTelemetry: [Semantic conventions for messaging spans](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/) and [for database client spans](https://opentelemetry.io/docs/specs/semconv/database/database-spans/)
- W3C: [Trace Context](https://www.w3.org/TR/trace-context/) and [Baggage](https://www.w3.org/TR/baggage/)
- Microsoft Learn: [Distributed tracing and correlation through Service Bus messaging](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-end-to-end-tracing)
- Microsoft Learn: [Enable Azure Monitor OpenTelemetry for .NET, Node.js, Python and Java applications](https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable) and [Migrate to OpenTelemetry](https://learn.microsoft.com/azure/azure-monitor/app/migrate-to-opentelemetry)
- Microsoft Learn: [Application Insights JavaScript SDK configuration](https://learn.microsoft.com/azure/azure-monitor/app/javascript-sdk-configuration) and [Dependency tracking and correlation in the JavaScript SDK](https://learn.microsoft.com/azure/azure-monitor/app/javascript-sdk)
- Microsoft Learn: [Application Insights telemetry data model](https://learn.microsoft.com/azure/azure-monitor/app/data-model-complete) and the [AppRequests](https://learn.microsoft.com/azure/azure-monitor/reference/tables/apprequests) and [AppDependencies](https://learn.microsoft.com/azure/azure-monitor/reference/tables/appdependencies) table references
- Microsoft Learn: [Azure SDK for .NET: distributed tracing](https://learn.microsoft.com/dotnet/azure/sdk/tracing) and [Azure Core tracing with OpenTelemetry for Python](https://learn.microsoft.com/python/api/overview/azure/core-tracing-opentelemetry-readme)
- Microsoft Learn: [Jobs in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/jobs) and [API Management CORS policy](https://learn.microsoft.com/azure/api-management/cors-policy)
- Microsoft Learn: [CONTEXT_INFO](https://learn.microsoft.com/sql/t-sql/functions/context-info-transact-sql) and [sys.dm_exec_requests](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-exec-requests-transact-sql)
- Kusto documentation: [Kusto Query Language overview](https://learn.microsoft.com/kusto/query/)
- OpenTelemetry Collector contrib: [tail sampling processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/tailsamplingprocessor) and [load-balancing exporter](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/exporter/loadbalancingexporter)
- OpenTelemetry: [sqlcommenter](https://github.com/open-telemetry/opentelemetry-sqlcommenter) for trace context in SQL comments, and the [JavaScript browser getting-started guide](https://opentelemetry.io/docs/languages/js/getting-started/browser/)
- MDN Web Docs: [Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/docs/Web/HTTP/CORS)
- Google: *Site Reliability Engineering* and *The Site Reliability Workbook* (sre.google), for the monitoring and distributed-systems chapters in general terms
