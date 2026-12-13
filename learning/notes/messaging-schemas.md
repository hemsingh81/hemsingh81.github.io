---
title: Chapter 10 · Schemas, testing and migration
track: Messaging
date: 2026-12-01
summary: A field renamed at 2 AM breaks 14 consumers, so QuickCart learns to treat every message as a contract, test the system it cannot see, and move NorthStar from RabbitMQ to Service Bus without losing a single order.
---

## In short

A message is a **contract with strangers**. You don't know who reads it, when they deploy, or whether they'll replay it two years from now. So you **only add optional fields, never rename or repurpose**, put the **version in a header**, read messages **tolerantly**, and let a **schema registry** reject bad changes at publish time instead of at 3 AM. Then you **test the parts nobody can see** (duplicates, ordering, poison messages, a dead consumer mid-message). When you finally move between brokers, **never migrate messages; migrate producers and consumers**: bridge, shadow, cut over by message type, keep the old system as your rollback.

> **Related tracks:** [Data Engineering: Ch 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance).

## The production crisis

**Year 4. Tuesday, 02:04. QuickCart is processing about 300,000 orders a day.**

The Checkout team has a tidy-up ticket that's been sitting in the backlog for months: *"`OrderPlaced.totalAmount` is a confusing name. Rename to `orderTotal`. Also store money as integer minor units (cents), like PayGate does."* It's a good idea. Tarun's team does it properly in their own code, writes tests, gets two approvals and ships with the nightly deploy.

Nobody asks who else reads `OrderPlaced`.

At 02:04 the pipeline posts a green tick into an empty team channel. Tarun is asleep. Fourteen services are not.

Here's what that event looked like before the deploy:

```json
{ "orderId": "QC-20417", "customerId": "C-88121", "totalAmount": 129.99, "currency": "EUR" }
```

And after:

```json
{ "orderId": "QC-20418", "customerId": "C-90311", "orderTotal": 12999, "currency": "EUR" }
```

Two changes in one deploy: a **rename** and a **change of meaning** (major units became minor units). Fourteen services consume `OrderPlaced`. Here's how each of them reacts over the next hour.

| Time | What happens |
|---|---|
| 02:04 | Deploy completes. New `OrderPlaced` events start flowing to the `orders` topic on Service Bus and, via the outbox relay, to the `orders.v1` Kafka topic. |
| 02:05 | **Payments** deserialises `totalAmount` as `decimal` (not nullable). The field is missing, so System.Text.Json leaves it at **0**. Payments tries to authorise €0.00. PayGate rejects zero-value authorisations. The handler throws, retries five times, and the messages start dead-lettering. |
| 02:06 | **Loyalty** happily awards 0 points per order. No error. |
| 02:06 | **Fraud scoring** treats every order as €0 and scores them all "low risk". No error. |
| 02:07 | **Analytics** writes €0 revenue rows. The live revenue dashboard drops off a cliff. Nobody is awake to look at it. |
| 02:09 | **Shipping** doesn't read the total at all. It's fine. |
| 02:11 | The **DLQ depth > 0** alert fires on the `payments` subscription. Chetan is paged. |
| 02:14 | **The NorthStar warehouse bridge** (still on RabbitMQ) forwards the events. Its consumer had a strict schema check and **rejects** them to its dead-letter exchange. |
| 02:30 | Chetan, Tarun and you are on a call. Tarun: "We only renamed a field." Chetan: "You also changed what the number *means*." |
| 02:41 | Rollback of the Checkout deploy. New events go back to the old shape. |
| 03:15 | Payments' DLQ (6,300 messages) is replayed after a hot fix that understands both shapes. |
| 09:20 | Finance discovers that Fraud approved 6,300 orders it never really scored, and Loyalty gave out zero points to 6,300 customers. Both need manual clean-up. |
| Week 2 | Meghna finds the worst part: **41,000 broken events are now permanently in the Kafka topic**, which has 30-day retention. Any consumer that **replays** that window will hit them again. |

The post-mortem is short and uncomfortable.

> **Naina:** "Which of the fourteen consumers told us something was wrong?"
> **Chetan:** "One. Payments. Because it threw. The other thirteen either ignored it or silently did the wrong thing."
> **You:** "The loud failure was the *good* outcome. The silent ones are the ones that cost us money."
> **Tarun:** "How was I supposed to know who reads it?"
> **You:** "You weren't. That's exactly the problem we need to fix. Today the contract lives in fourteen people's heads."

Sorted by how each one failed, the consumers in the timeline look like this:

```mermaid
flowchart LR
  ev["OrderPlaced after the deploy<br/>totalAmount gone, orderTotal in cents"]
  subgraph LOUD["Rejected, so recoverable"]
    pay["Payments<br/>threw, dead-lettered, paged Chetan"]
    ns["NorthStar warehouse bridge<br/>strict check, rejected to its DLX"]
  end
  subgraph SILENT["Accepted, and silently wrong"]
    loy["Loyalty<br/>0 points per order"]
    fr["Fraud scoring<br/>every order low risk"]
    an["Analytics<br/>€0 revenue rows"]
  end
  subgraph FINE["Unaffected"]
    sh["Shipping<br/>never reads the total"]
  end
  ev --> pay
  ev --> ns
  ev --> loy
  ev --> fr
  ev --> an
  ev --> sh
```

Two weeks later Naina adds a second item to your plate:

> **Naina:** "And before next Black Friday, I want NorthStar off RabbitMQ and onto Service Bus. One platform to run, one set of alerts. Without losing a single shipment."

So this chapter has two halves that turn out to be the same skill: **changing a running system without breaking the strangers who depend on it.**

> **Aha!** A rename is not one change. It's **two**: remove the old field and add a new one. And a change of *meaning* is worse than both, because no tool on earth can detect it.

## The core concept in plain English

### A message is a contract with strangers

When you call an API, you know who's on the other end, and you both find out instantly if something breaks. A message is different. You drop it into a broker and walk away. It might be read:

- by a service you've never heard of, added last month,
- **after** your next three deploys,
- by a consumer that's two versions behind you,
- or, on Kafka or Event Hubs, **replayed by someone two years from now**.

Think of it as posting a letter to a big office where it's photocopied and handed to whoever subscribed. You can't phone them to explain what you meant. **The letter has to explain itself.**

Where the analogy breaks: a letter is read once. A message on a log can be read again and again, by readers who joined after you wrote it, and each time it has to make sense on its own.

**In plain English:** an API has a caller you can see; a message has readers you can't. So the message must carry everything a stranger needs to interpret it correctly, and you must assume the strangers exist even when you can't name them.

> **Boundary check:** "contract with strangers" applies to messages that cross team or service boundaries. A message a service sends only to itself (a work queue behind one API, read by its own worker, deployed together) can change as freely as internal code, provided both sides really deploy as one and nothing replays it.

**Edge cases and exceptions:**

- **Readers you forgot are readers.** DLQ replays, support tools that display messages, the finance shovel in the war stories below: all of them parse the payload. Count them as consumers.
- **Messages outlive deploys.** A message scheduled for next week, or parked in a DLQ for a month, is read by code that didn't exist when it was written.

### Envelope and payload

Every good message has two parts, like a parcel:

- **The envelope (the shipping label):** facts *about* the message. Who sent it, what type it is, which version, when, which order it belongs to. The broker, routers, tracers and DLQ tools read this. It lives in **headers** (Service Bus application properties, Kafka headers, RabbitMQ basic properties and headers).
- **The payload (what's inside the box):** the business data. Only the consumer that understands the type opens it.

Why split them? Because a consumer should be able to decide **what to do with a message without opening it**: route it by type, reject it by version, trace it by correlation id. That matters most exactly when the payload is the thing that's broken.

The metadata QuickCart now puts on every message:

| Header | What it is | Example | Who uses it |
|---|---|---|---|
| **Message id** | Unique id of *this* message; stable across retries | `9f1c...e2` | Duplicate detection, idempotency, DLQ replay |
| **Correlation id** | Ties together everything caused by one business action | `QC-20417` | Tracing, support, reconciliation |
| **Causation id** | The id of the message that *caused* this one | `id of OrderPlaced` | Rebuilding the chain of events in a saga |
| **Type** | The kind of message | `quickcart.orders.OrderPlaced` | Routing, picking a handler |
| **Schema version** | Which version of the contract | `2` | Tolerant reading, upcasting, routing |
| **Event time** | When the thing happened in the business | `2026-11-28T00:00:03Z` | Ordering, freshness SLOs, analytics |
| **Source** | Which service published it | `checkout-api` | Ownership, debugging |
| **traceparent** | W3C trace context | `00-4bf9...-01` | Distributed tracing |
| **Content type** | How the payload is encoded | `application/json` or `avro/binary` | Deserialisation |
| **Partition / session key** | The ordering unit | `QC-20417` | Ordering (see [Chapter 2](#messaging-delivery)) |

> **Watch out!** Correlation id and message id are not the same thing. Retrying a send must keep the **same message id** (so duplicates can be detected) and the **same correlation id**. A *new* message caused by this one gets a **new** message id, the **same** correlation id, and a causation id pointing back.

**What a consumer could have decided at 02:05 without opening the box.** With today's envelope, the crisis message would carry `message-type = quickcart.orders.OrderPlaced`, correlation id `QC-20418` and a `schema-version`. Had Checkout bumped it to 2, a consumer that only knew v1 could have parked every v2 message as "unknown version" before touching the money. Had Checkout forgotten to bump it, the envelope would have lied, and only the payload checks would catch it. The envelope is only as honest as the producer that stamps it.

> **Boundary check:** headers are metadata, not a second payload. Keep them small and stable: brokers cap total header size, and every bridge or SDK may convert their types. Business data belongs in the body.

**Edge cases and exceptions:**

- **Header types change across hops.** Service Bus keeps an integer `schema-version` as an integer, but RabbitMQ headers arriving through the bridge become strings. A filter `schema-version = 2` doesn't match the string `'2'`. Normalise types in the bridge, and compare carefully in filters.
- **Two ids for one thing.** If `CorrelationId` and a `correlation-id` header both exist and disagree, every tool picks a different one. Use the broker's native field where there is one, and never duplicate it in a custom header.

### Compatibility: who can read whom

"Compatible" sounds like one idea. It's actually three, and each tells you **who must upgrade first**.

| Compatibility | Plain English | Who upgrades first | Example of an allowed change |
|---|---|---|---|
| **Backward** | **New consumers can read old messages.** | Consumers first, then producers | Consumer adds an optional field with a default |
| **Forward** | **Old consumers can read new messages.** | Producers first, then consumers | Producer adds a new optional field old readers ignore |
| **Full** | Both directions | Any order | Add or remove an **optional** field with a default |
| **None** | No guarantee | Everyone at once (a "big bang") | Anything. Avoid. |

There's a sneaky extra dimension on Kafka and Event Hubs: **time**. Messages are replayed. So "old messages" doesn't just mean "messages from before yesterday's deploy". It means **every message still inside the retention window**. If you keep 30 days, your consumers must read 30 days of history. If you keep 7 years (as QuickCart's analytics archive does), your schema has a 7-year memory.

**The everyday analogy:** a new edition of a cookbook. Backward compatible means the new cook can still follow the old edition's recipes. Forward compatible means the old cook can follow the new edition, skipping the bits about the air fryer they don't own. Tarun's change was a new edition that renamed "flour" and switched from cups to grams without saying so.

**Tarun's change, checked against each mode:**

| Mode | Removing `totalAmount`, adding `orderTotal` | The safe change: add optional `orderTotalMinor` |
|---|---|---|
| Backward | Fails if `orderTotal` is required (old messages lack it) | Passes |
| Forward | Fails: old consumers need `totalAmount` | Passes |
| Full | Fails | Passes |
| Any mode | The euros-to-cents change passes every check if the name stays the same | |

> **Aha!** On a replayable log, **retention length is a schema-compatibility requirement**. Almost nobody writes that down. QuickCart now does, in each topic's README: *"Retention 30 days → consumers must read every schema version published in the last 30 days."*

> **Boundary check:** compatibility modes compare **structure**: names, types, optionality, defaults. They know nothing about meaning or units. And a non-transitive mode checks only against the latest version, so v3 can pass against v2 while breaking readers of v1 that are still in the log.

**Edge cases and exceptions:**

- **Compacted topics keep the oldest shapes forever.** On a compacted Kafka topic, a key that was never updated keeps its v1 record indefinitely, whatever the retention setting. The compatibility window for a compacted topic is "since the topic was created".
- **Service Bus has old messages too.** It has no replay, but scheduled messages, deferred messages and the DLQ can hold weeks-old shapes. A DLQ replay after a schema change is a backward-compatibility test you didn't plan.

> **Mini-challenge:** Meghna's `inventory.changed` topic keeps 90 days of history. Checkout wants to make `warehouseId` required in v4. The registry is set to `BACKWARD`, and v4 passes against v3. Is it safe?
>
> <details><summary>Answer</summary>
>
> Not necessarily. `BACKWARD` checks v4 only against v3. If v1 or v2 records without `warehouseId` are still inside the 90 days, a v4 consumer replaying the topic fails on them. Use `BACKWARD_TRANSITIVE`, which checks against every registered version, or make the field optional with a default. "Passes the registry" is only as strong as the mode you chose.
>
> </details>

### Safe changes and breaking changes

This table is the one to pin above your desk. It's the same for every broker and every format.

| Change | Safe? | Why |
|---|---|---|
| Add an **optional** field with a default | ✅ Safe | Old consumers ignore it; new consumers default it on old messages |
| Add a **required** field | ❌ Breaking | Old messages have no value for it |
| Remove an **optional** field | ⚠️ Only when no consumer reads it | Verify, don't assume. Usage data or contract tests, not memory |
| Remove a **required** field | ❌ Breaking | Consumers that need it break |
| **Rename** a field | ❌ Breaking | It's a remove plus an add |
| Widen a type (int32 → int64) | ✅ Usually safe | Values still fit |
| Narrow a type (int64 → int32, decimal → int) | ❌ Breaking | Values overflow or lose precision |
| Add a new **enum value** | ⚠️ Forward-compatibility risk | Old consumers may crash on an unknown value unless they handle "unknown" |
| Change **units** (euros → cents, seconds → ms) | ❌❌ Silent and breaking | Same name, same type, different meaning |
| **Change the meaning** of a field | ❌❌ The worst one | Passes every schema check. Breaks everything quietly |

The rule that covers almost every case:

> **Add optional fields. Never remove, rename or repurpose.** When you truly need a breaking change, publish a new version **alongside** the old one, move consumers across, then retire the old one.

In QuickCart's crisis, the correct change would have been: **add** `orderTotalMinor` (integer cents) as a new optional field, **keep** `totalAmount` exactly as it was, publish both for a while, then retire `totalAmount` once usage shows nobody reads it.

**The safe version of Tarun's ticket, as a calendar** (durations illustrative):

| When | What changes | Who acts |
|---|---|---|
| Day 1 | Checkout publishes v2: `totalAmount` unchanged, plus `orderTotalMinor` | Checkout only. Nobody else has to do anything |
| Weeks 1–4 | Consumers that care switch to `orderTotalMinor`, one at a time | Each consuming team, at its own pace |
| Week 5 | Contract tests and usage data show nobody reads `totalAmount` | Checkout checks; nobody assumes |
| After retention | Checkout stops sending `totalAmount` in v3 | Checkout, after the replay window has passed |

Four steps instead of one, and not one of them can page anyone at 02:05.

> **Boundary check:** the table is about the shape of the data. A change can be structurally safe and still break behaviour: a new optional `discountAmount` that consumers ignore means Analytics now overstates revenue. Ask "who must **act** on this field?", not only "who would **crash**?".

**Edge cases and exceptions:**

- **Money as a JSON number.** `129.99` is exact in .NET's `decimal`, but a JavaScript consumer reads it as a binary floating-point number. Integer minor units, or an amount as a string, avoid the problem.
- **Defaults are part of the contract.** In Avro, a new field without a default isn't backward compatible. A default of `0` for money brings back the crisis; prefer a null union.

### The tolerant reader

The other half of the contract belongs to the consumer. Martin Fowler calls it the **tolerant reader**: be liberal in what you accept, and only depend on what you actually use.

Imagine getting a letter with a P.S. you didn't expect. A tolerant reader reads the P.S. or ignores it, but doesn't throw the whole letter away. An intolerant reader rejects the letter because "page 2 wasn't in the template".

A tolerant consumer:

1. **Ignores fields it doesn't know.** New fields don't break it.
2. **Reads only the fields it needs.** Shipping doesn't read the order total, so the total can change without affecting Shipping.
3. **Treats missing optional fields as "unknown", not as zero.** This is the one that bit QuickCart. A missing `decimal` that becomes `0` is a lie; a missing `decimal?` that stays `null` is the truth.
4. **Handles unknown enum values** with an explicit "Unknown" branch instead of crashing.
5. **Fails loudly on what it truly needs.** If Payments can't find an amount, it must reject the message to the DLQ, not authorise €0.

> **Watch out!** "Tolerant" doesn't mean "accept anything". Tolerance is for things you *don't* use. For the fields you *do* use, be strict and fail loudly. Payments throwing was the correct behaviour. Fraud happily scoring €0 orders was the disaster.

**The crisis, replayed with tolerant readers.** Loyalty and Fraud read `decimal? TotalAmount` and reject a message whose amount is missing, exactly like Payments. At 02:06 three DLQ alerts fire instead of one, and no customer gets zero points. Shipping, which never reads the amount, carries on untouched. Same bad deploy; every failure is loud and recoverable.

> **Boundary check:** tolerance hides change as well as surviving it. A consumer that ignores unknown fields won't notice a new `pricesIncludeTax` field that changes what the old `totalAmount` means. Tolerant reading needs a partner: someone reading the changelog and the AsyncAPI diff.

**Edge cases and exceptions:**

- **Unknown enum values.** A tolerant reader maps `"Paid (pending review)"` to `Unknown`, which is good, but then must decide what `Unknown` means for its work. For Shipping, "don't ship yet" is right; "treat as paid" is not.
- **Case-insensitive matching.** With `PropertyNameCaseInsensitive`, a payload carrying both `orderId` and `OrderID` (one added by mistake) quietly binds one of them. Test with real samples.

> **Mini-challenge:** Fraud scoring, being tolerant, now treats a missing amount as "unknown" and still scores the order, using the customer's history only. Pallavi says that's fine for Fraud. Is she right?
>
> <details><summary>Answer</summary>
>
> It depends on what Fraud's answer is used for. If "low risk" from Fraud lets Payments skip extra checks, scoring without an amount repeats the crisis quietly: high-value orders sail through. Fraud uses the amount, so by the tolerant reader's own rule it must fail loudly when the amount is missing. Tolerance is for fields you don't use.
>
> </details>

### Versioning strategies

When additive changes aren't enough, you have four tools. Choose deliberately.

| Strategy | How it works | Best for | Cost and risk |
|---|---|---|---|
| **In-place, version in a header** | One topic or queue. Only additive changes. `schema-version` header bumps on each change. Consumers handle N and N−1 | 90%+ of changes | Discipline only. The default |
| **New message type** | `OrderPlaced` stays; a new `OrderPlacedV2` (or better, a new name like `OrderSubmitted`) is introduced | A real breaking change in meaning | Producers publish both for a while; consumers migrate one by one |
| **Upcasting** | Consumers (or a shared library) convert old versions into the current shape on read: V1 → V2 → V3 | Long-lived logs, event sourcing, replay | The upcaster chain becomes a maintenance burden after about three versions |
| **Parallel topics** | `orders.v1` and `orders.v2` produced side by side during a migration | Breaking changes on Kafka/Event Hubs where consumers can't handle both shapes | Double storage and a dual-publish period. Use on purpose, never by default |

**The everyday analogy:** roadworks. Most changes are a fresh coat of paint (in place). A real change of route opens a new road next to the old one and puts up diversion signs (new type). A sat-nav that translates old directions on the fly is upcasting. Building a whole parallel motorway (parallel topics) is sometimes right, and always expensive.

> **Boundary check:** a new message type doesn't end the old one by itself. Someone must track who still consumes `OrderPlaced` and switch it off on a date. Without an owner, both types live forever and every producer change is made twice.

### Serialisation formats

| Format | Size | Schema enforcement | Evolution support | Human-readable | Verdict |
|---|---|---|---|---|---|
| **JSON** | Large | None by default | Whatever your discipline gives you | ✅ Yes, which matters at 3 AM | Fine to start, especially on Service Bus and RabbitMQ |
| **JSON + JSON Schema** | Large | Yes, with validation or a registry | Good, if rules are enforced | ✅ | The middle ground most .NET teams land on |
| **Avro** | Small | **Strong**, with a registry | **Excellent**: reader and writer schemas resolve differences | ❌ Binary | The Kafka/Event Hubs default for high volume |
| **Protobuf** | Small | **Strong** | Very good: numbered fields, never reuse a number | ❌ Binary | Best cross-language story; great with gRPC shops |

Rule of thumb for QuickCart:

- **Kafka and Event Hubs streams** (clickstream, inventory, the analytics archive): **Avro with a schema registry from day one**. Retrofitting a registry onto a live topic is painful.
- **Service Bus and RabbitMQ commands and events**: **JSON with an explicit version header**, plus a shared contracts package and contract tests. There's no built-in registry on these brokers.

**What it costs per message.** QuickCart's `OrderPlaced` is about 120 bytes as JSON; as Avro with a registry, the same fields take roughly a third of that plus a few bytes of schema id (illustrative). At 300,000 orders a day the difference is irrelevant. At the clickstream's volumes it's real money in storage and network.

> **Boundary check:** a binary format with a registry protects only producers that go through the serializer. A script that writes raw bytes to the topic, or a bridge that copies messages without the schema id, bypasses every check.

**Edge cases and exceptions:**

- **Avro can't be read without the writer's schema.** Lose the registry, or copy records to a cluster with a different registry, and the bytes are unreadable. Back up the registry like a database.
- **Protobuf field numbers are forever.** Reusing a deleted field's number makes old data decode into the new field. Mark removed numbers `reserved`.

### Schema registries: a bouncer at the door

A schema registry is a small service that stores every version of every schema and checks new ones against a **compatibility rule** before they're allowed in. With a registry, Tarun's deploy would have failed **at publish time** (in fact, at build time in CI) with a message like *"field `totalAmount` removed: not backward compatible"*, instead of at 02:05 in fourteen consumers.

How it works, in plain English:

1. The producer's serializer asks the registry: "Is this schema registered under this subject or group?"
2. If it's new, the registry compares it with the previous versions using the configured compatibility rule.
3. If it's compatible, it gets an id. The producer sends the **schema id** with the message (a few bytes) instead of the whole schema.
4. The consumer reads the id, fetches the writer's schema (and caches it), and resolves it against the schema it was compiled with.

The same four steps in time order:

```mermaid
sequenceDiagram
  participant PR as Producer serializer
  participant RG as Schema registry
  participant BK as Broker
  participant CO as Consumer
  PR->>RG: Is this schema registered?
  alt New schema
    RG->>RG: Compare with earlier versions under the compatibility rule
    alt Compatible
      RG-->>PR: Registered, here is its schema id
    else Not compatible
      RG-->>PR: Rejected, so the publish fails
    end
  else Already registered
    RG-->>PR: Its schema id
  end
  PR->>BK: Message carrying the schema id, not the schema
  BK->>CO: Message
  CO->>RG: Fetch the writer schema for this id, then cache it
  RG-->>CO: Writer schema
  Note over CO: Resolves it against the schema it was compiled with
```

On Azure you have two common choices:

- **Azure Event Hubs Schema Registry**: built into an Event Hubs namespace, with **schema groups** that each have a compatibility mode. Avro is the main supported format (check the docs for the current list of formats and modes). Works with Event Hubs and its Kafka endpoint, and you can use it from anywhere with Entra ID auth.
- **Confluent Schema Registry**: the standard in the Kafka world. Comes with Confluent Cloud on Azure, or you can self-host it next to Kafka on AKS. Rich compatibility modes (`BACKWARD`, `FORWARD`, `FULL`, and their `_TRANSITIVE` versions, which check against *all* previous versions rather than only the latest).

> **Boundary check:** the registry is a bouncer checking IDs, not intentions. It would have rejected the rename; it would have waved through a version that kept `totalAmount` but quietly switched it to cents. Contract tests with real values and human review of meaning changes are still needed.

**Edge cases and exceptions:**

- **The registry is down.** Producers that cached their schema id keep sending; a new schema can't register; a consumer that meets an id it hasn't cached can't decode. Cache aggressively, and treat the registry as a production dependency with its own alert.
- **Schema ids are local to one registry.** Moving to a new registry, or from Confluent to Event Hubs Schema Registry, means old records carry ids the new registry doesn't know. Plan the move like a broker migration.

> **Aha!** The best place for the registry check is **not** production. It's the **CI pipeline**. Turn off auto-registration in production producers, and let a CI step register (or test-register) the schema. A broken schema then fails a pull request, not a Black Friday.

> **Mini-challenge:** Checkout wants to switch `inventory.changed` from `FULL_TRANSITIVE` to `NONE` "just for this one release" to ship an urgent change. What do you say?
>
> <details><summary>Answer</summary>
>
> Ask what the change is and who reads the topic first. If it's genuinely breaking, `NONE` lets it in, and every consumer replaying the retention window then meets both shapes with no guarantee. The safer routes are a new optional field, a new type, or a parallel topic. If the mode is switched anyway, it needs an owner, a written reason and a date to switch it back, because "just this once" settings stay.
>
> </details>

### CloudEvents and AsyncAPI: shared vocabulary

Two open standards save you from inventing your own:

- **CloudEvents** (a CNCF standard) defines a **common envelope**: `id`, `source`, `type`, `specversion`, `time`, `datacontenttype`, `subject`, and `data` for the payload. It has bindings for HTTP, AMQP (Service Bus), Kafka and MQTT, so the same envelope maps cleanly onto each broker's headers. **Azure Event Grid speaks CloudEvents natively**, and **Dapr wraps every pub/sub message in a CloudEvent by default** (that's the "envelope surprise" from [Chapter 9](#messaging-dapr-keda)).
- **AsyncAPI** is "OpenAPI for messages". A YAML file describes channels (topics and queues), operations (send/receive) and message schemas. You can generate documentation, validate examples, and, most importantly, **see who publishes and who subscribes to what**. That's the question nobody could answer at 02:30.

> **Boundary check:** an AsyncAPI file is a map, not the territory. It's only true if every consumer adds itself, and a CI check that fails when a service subscribes without a matching `receive` operation is what keeps it true. CloudEvents standardises the envelope, not the payload: two `OrderPlaced` CloudEvents can still disagree about what `totalAmount` means.

### Testing a system you can't see

Message-driven systems fail in the gaps **between** services: duplicates, reordering, a consumer dying mid-message, a poison message, a slow dependency. Ordinary unit tests don't see those gaps. Here's the testing ladder QuickCart adopts:

**The everyday analogy:** a fire drill. Nobody tests a fire alarm by reading its manual. You set off the alarm, time the evacuation, and count who's missing. Chaos and operational tests are the drill; unit tests are the manual.

| Level | What it proves | Tools |
|---|---|---|
| **Handler unit tests** | Business logic for one message, with the broker faked | xUnit, NSubstitute |
| **Contract tests** | Producer and consumers agree on the shape | Pact message pacts, schema registry compatibility checks |
| **Integration tests with a real broker** | Serialisation, headers, ack/settle behaviour, DLQ routing | Testcontainers (Kafka, RabbitMQ), the Service Bus emulator or a real dev namespace |
| **Idempotency tests** | Delivering the same message twice has one effect | Integration test that publishes twice and asserts once |
| **Ordering tests** | Per-key order survives concurrency | Sequence numbers per key, asserted in the consumer |
| **Chaos tests** | Kill a consumer mid-message; kill a broker; slow a dependency to 30s | Testcontainers pause/stop, Azure Chaos Studio, toxiproxy |
| **Load and soak tests** | Peak × 2 for an hour; 24–72 hours at moderate load | Azure Load Testing |
| **End-to-end tests** | One business action flows through all services | A correlation id you can follow and poll for |
| **Operational tests** | The runbook works; the DLQ alert fires; replay works | Game days, failover drills |

> **Aha!** **If there's no test that delivers the same message twice, your system is not idempotent.** Nobody discovers a broken idempotency check by accident. They discover it on a refund report.

**Which test would have caught which part of the crisis:**

| Crisis symptom | The test that catches it, and when |
|---|---|
| Payments authorising €0 | Handler unit test "missing amount is dead-lettered" (section 7), at build time |
| Loyalty and Fraud silently wrong | Consumer-driven contract tests: Checkout's build fails on "expects `totalAmount`" |
| 14 unknown consumers | The AsyncAPI catalogue, at review time |
| Euros to cents, same name | Nothing automated. A contract test with **real values** (129.99 against 12999) gets closest |

> **Boundary check:** tests prove what you thought to test. They don't find the reader nobody mentioned. Pair them with production signals: the synthetic canary order, and DLQ alerts on every subscription.

**Edge cases and exceptions:**

- **"Eventually" assertions that are too generous.** A 20-second wait hides a consumer that takes 18 seconds. Assert on latency too, or the test passes while the system slows down.
- **Emulators lie by omission.** A feature the emulator doesn't support (sessions, transactions) passes silently or fails differently. Run those tests against a real namespace.

> **Mini-challenge:** Pallavi wants one test that would have caught the crisis before it shipped, and she can only afford one this sprint. Which do you choose?
>
> <details><summary>Answer</summary>
>
> Consumer-driven contract tests between Checkout and its consumers. They fail Checkout's build at pull-request time, they name the consumer that would break ("loyalty-service expects `totalAmount`"), and they scale to all fourteen as each team adds its pact. A unit test in Payments only protects Payments; a registry needs a format change first.
>
> </details>

### Migrating between brokers: never migrate messages

The second half of Naina's request. The instinct is to "copy the queue over". Don't. Message formats differ between brokers, ids don't survive, ordering breaks, and you can't roll back a copy.

The universal principle:

> **Never migrate messages. Migrate producers and consumers.** Run both brokers, move traffic gradually, drain the old one.

**The everyday analogy:** moving house without a removal van. You don't carry the post across; you set up mail forwarding (the bridge), live in both houses for a while, move one room at a time, and only hand back the old keys when nothing has arrived there for a month.

Four phases, every one reversible in **under 15 minutes**:

```mermaid
flowchart TB
  subgraph P0["Phase 0 · Prepare"]
    A1["Idempotent consumers<br/>message ids on every message<br/>baseline failure rate measured"]
  end
  subgraph P1["Phase 1 · Bridge and shadow"]
    B1["Old broker stays<br/>authoritative"] --> B2["Bridge copies<br/>never moves"]
    B2 --> B3["New broker"] --> B4["Shadow consumers<br/>compute and compare<br/>no writes"]
  end
  subgraph P2["Phase 2 · Cut over"]
    C1["Feature flag<br/>per message type"] -->|"5% then 50% then 100%"| C2["New broker live"]
    C1 -->|"the rest"| C3["Old broker"]
  end
  subgraph P3["Phase 3 · Retire"]
    D1["Old broker drained<br/>read-only 30 days<br/>then deleted"]
  end
  P0 ==> P1 ==> P2 ==> P3
```

**Bridge versus dual publish.** There are two ways to get messages into the new broker during Phase 1:

| | **Bridge** | **Dual publish** |
|---|---|---|
| How | A separate process reads from the old broker and writes to the new one | Producers write to both brokers |
| Producer changes | **None** | Every producer changes |
| Consistency | Old and new contain the same messages, with a small delay | Two writes that can half-fail: the dual-write trap from [Chapter 3](#messaging-outbox) all over again |
| Rollback | Turn the bridge off | Redeploy every producer |
| Duplicates | Yes (bridge retries); consumers must be idempotent | Yes, and harder to reason about |
| Verdict | **Use this** | Only with an outbox feeding both, and even then prefer the bridge |

**Shadow mode** means the new consumers do all the work (deserialise, validate, compute the result) but **write nothing** that matters. They record what they *would* have done, and a comparison job checks that against what the old system actually did. Discrepancies in shadow mode are the whole point: every one is a bug you didn't ship.

**Cut over by message type, least critical first.** Not by service, not all at once. And when you split a type by percentage, split **by key** (order id), not randomly per message, or two messages for the same order could travel through different brokers and arrive out of order.

> **Boundary check:** a bridge is one-way. Replies, acknowledgements and anything that flows back from consumers to producers need their own path, and request/reply over RabbitMQ (`ReplyTo`) has no direct Service Bus equivalent through a simple bridge. Map the backward flows before Phase 1.

**Edge cases and exceptions:**

- **Raising the percentage moves keys.** When a type goes from 5% to 50%, shipments in buckets 5 to 49 switch from RabbitMQ to Service Bus mid-life. Their next message can overtake one still in flight on RabbitMQ. Raise percentages at a quiet moment, or hold a key on its old path until its in-flight messages drain.
- **Cost doubles for a while.** Two brokers, a bridge and shadow consumers run in parallel for months. Budget it, and set Phase 3's date up front.

> **Watch out!** Don't enter Phase 3 (the point of no return) until the new system has survived **a full business cycle**: a month-end, a peak day, and at least one real incident.

## How Service Bus, Kafka and RabbitMQ handle it

### Schemas and versions per broker

| | **Azure Service Bus** | **Kafka / Event Hubs** | **RabbitMQ** |
|---|---|---|---|
| Where metadata lives | Broker properties (`MessageId`, `CorrelationId`, `Subject`, `ContentType`) + `ApplicationProperties` | Record headers + key | `BasicProperties` (`MessageId`, `CorrelationId`, `Type`, `ContentType`) + `Headers` |
| Schema registry | None built in. Use JSON + version header + contract tests (or put Avro + Event Hubs Schema Registry on top if you must) | **Yes**: Event Hubs Schema Registry or Confluent Schema Registry | None built in |
| Replay horizon | None: completed means deleted. Old shapes only live in the backlog and DLQ | **The full retention window**, possibly years with Capture or tiered storage | None for classic and quorum queues; **streams** can replay |
| What "old messages" means | The current backlog, the DLQ and scheduled messages | Everything within retention | The current backlog and the DLX queues |
| Routing on metadata | SQL and correlation filters on properties, so **version can be a filter** | No server-side routing; consumers filter | Headers exchange and routing keys |
| CloudEvents binding | AMQP binding (`cloudEvents_` property prefix; older versions used `cloudEvents:`) | Kafka binding (`ce_` header prefix) | AMQP binding |
| Local testing | Service Bus emulator (check its documented feature gaps) or a cheap dev namespace | Testcontainers Kafka; Event Hubs emulator (check status) | Testcontainers RabbitMQ, one Docker command |

What this means in practice:

- **Service Bus** forgives you in one way and punishes you in another. Because completed messages are gone, a schema mistake only affects the backlog, the DLQ and anything scheduled for later. But there's no registry to stop the mistake, so **contract tests are your registry**. A nice trick: since SQL filters can read application properties, you can route `schema-version = 3` to a new subscription during a transition.
- **Kafka and Event Hubs** remember everything. That's their superpower ([Chapter 5](#messaging-kafka)) and their schema curse. A bad message is in the log until retention deletes it, and every replay hits it again. The registry is close to mandatory. Use `BACKWARD_TRANSITIVE` (or `FULL_TRANSITIVE`) on long-retention topics so a new schema is checked against *every* version still in the log, not just the latest.
- **RabbitMQ** has the richest routing, which helps migrations (you can bind an extra queue to copy traffic without touching producers) but no registry, and **unroutable messages are silently dropped** unless you publish with `mandatory` or use an alternate exchange. A renamed routing key is as dangerous as a renamed field.

> **Mini-challenge:** Payments needs v3 of `OrderPlaced`, but four other consumers can't upgrade until next month. Everything is on Service Bus. How do you run both without a new topic?
>
> <details><summary>Answer</summary>
>
> Publish both versions for a while, each stamped with its `schema-version`, and give each consumer's subscription a SQL filter on that property: Payments' subscription takes `schema-version = 3`, the others take `schema-version = 2`. As each consumer upgrades, change its filter. Remember to delete `$Default` on every filtered subscription, or it receives both versions.
>
> </details>

### Migration traps per broker pair

| From → To | The trap |
|---|---|
| **RabbitMQ → Service Bus** (QuickCart's case) | Every exchange becomes a topic; every binding becomes a **subscription with a filter**. Remember to **delete `$Default`** on filtered subscriptions (incident A2 from [Chapter 4](#messaging-service-bus)). A message that matches **no** subscription is not stored anywhere, the same silent drop as an unroutable Rabbit message, so add an audit subscription. Dead-letter exchanges map to the built-in DLQ. TTL retry loops become `ScheduledEnqueueTime` or abandon-with-delivery-count. |
| **RabbitMQ → Kafka** | Kafka has no routing. Every binding becomes a separate topic or consumer-side filtering. Usually the **largest** piece of work. Map it before writing code. |
| **Kafka → Service Bus** | You lose replay. If anything depends on it, even one runbook step, keep Event Hubs alongside. |
| **Service Bus → RabbitMQ** | You lose sessions, scheduling, duplicate detection and the automatic DLQ. Each must be rebuilt (consistent-hash exchange, delayed-message plugin, your own dedupe store, dead-letter exchanges). |
| **Any → any** | The **ordering unit** differs. Write it down for both systems and confirm they match. |
| **Classic → quorum queues** (RabbitMQ) | Not a broker change but the same discipline: you can't convert in place. Declare new, drain old with a shovel. |
| **SQL table as a queue → anything** | The table has no message ids (generate deterministic ones from the row key); ordering was implicit (`ORDER BY id`); someone reads the table for reporting and nobody mentioned it. |

> **Real-world scenario:** NorthStar's routing used a topic exchange with keys like `shipment.eu.label.requested`. On Service Bus that becomes one `shipments` topic, with the Rabbit routing key copied into a `routing-key` application property, and subscriptions filtered with `[routing-key] LIKE 'shipment.eu.%'`. Same routing, different machinery.

> **Boundary check:** this table lists what the brokers do differently, not what your code quietly relies on. NorthStar's consumers turned out to depend on RabbitMQ's 30-second TTL retry timing (shadow bug 3 below) and on header byte arrays (bug 1). Only shadow mode finds that kind of coupling.

## The Azure and C# implementation

### Azure architecture at a glance

Here's where contracts are checked and how the NorthStar migration plugs in. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  P["Producer service<br/>Container Apps"] -->|"validate before publish"| SR["Event Hubs Schema Registry<br/>compatibility rules"]
  P --> EH["Event Hubs<br/>Kafka endpoint, versioned events"]
  P --> SB["Service Bus<br/>commands with a version header"]
  EH --> C1["Analytics consumer<br/>tolerant reader"]
  SB --> C2["Fulfilment consumer<br/>upcaster from v1 to v2"]
  CI["CI pipeline<br/>schema compatibility gate"] -.-> SR
  RMQ["NorthStar RabbitMQ<br/>on AKS"] --> BR["Bridge<br/>Container Apps"]
  BR --> SB
  LT["Azure Load Testing"] -.-> P
```

All code here is **shape only. Check names against the package versions you install.** Packages used: `Azure.Messaging.ServiceBus`, `Azure.Identity`, `Confluent.Kafka`, `Confluent.SchemaRegistry.Serdes.Avro`, `Azure.Data.SchemaRegistry`, `Microsoft.Azure.Data.SchemaRegistry.ApacheAvro`, `RabbitMQ.Client` (v7, async API), `Testcontainers.Kafka`, `Testcontainers.RabbitMq`, `xunit`.

### 1. A shared contracts package

**The algorithm in plain English:**

1. Put every message type, every header name and every version number in **one NuGet package** owned by the producing team.
2. Model the envelope once, so every publisher stamps the same metadata.
3. New fields are **nullable** (`decimal?`, `string?`) so a missing value stays "unknown" instead of becoming `0` or `""`.
4. Never delete a property from a published version; mark it `[Obsolete]` and stop reading it.

```csharp
namespace QuickCart.Contracts;

// Header names live in ONE place. A typo here is a typo everywhere, which is better
// than fourteen different typos (incident A9: a renamed property broke a SQL filter).
public static class MessageHeaders
{
    public const string SchemaVersion = "schema-version";
    public const string MessageType   = "message-type";
    public const string CausationId   = "causation-id";
    public const string EventTime     = "event-time";
    public const string Source        = "source";
    public const string TraceParent   = "traceparent";
}

// OrderPlaced, version 2.
// v1 had: OrderId, CustomerId, TotalAmount (major units), Currency.
// v2 ADDS OrderTotalMinor (cents). It does NOT rename or remove TotalAmount.
public sealed record OrderPlaced
{
    public const string Type = "quickcart.orders.OrderPlaced";
    public const int CurrentVersion = 2;

    public required string OrderId { get; init; }
    public required string CustomerId { get; init; }
    public required string Currency { get; init; }

    // Kept for every consumer that still reads it. Will be retired only when
    // usage data shows nobody does. Note: nullable, so "missing" stays visible.
    public decimal? TotalAmount { get; init; }

    // New in v2. Optional on purpose: v1 messages don't have it.
    public long? OrderTotalMinor { get; init; }

    public string? CustomerTier { get; init; }   // added in v2, optional
}
```

> **Watch out!** In .NET 7 and later, System.Text.Json **enforces** C#'s `required` keyword when deserialising. Adding `required` to a *new* property breaks every old message that doesn't have it. `required` belongs only on fields that have existed since version 1 and always will.

**Edge cases and exceptions:**

- **Version skew is normal.** Fulfilment may run contracts 2.3 while Checkout publishes 2.5. That's fine as long as every change in between was additive. A package release that removes a type or a property is a breaking change for everyone pinned to it.
- **The package can become a deploy lock.** If a new package version forces consumers to upgrade before they can build, you've coupled every team's release to the producer's. Consumers should be able to stay on an old version indefinitely.

### 2. Publishing with the version in a header

**The algorithm in plain English:**

1. Serialise the payload.
2. Set the broker's native id and correlation fields.
3. Put the **type and version in headers**, not only in the body, so consumers can route and reject without deserialising.
4. Copy the current trace context.

```csharp
using System.Diagnostics;
using System.Text.Json;
using Azure.Messaging.ServiceBus;
using QuickCart.Contracts;

public sealed class OrderEventPublisher(ServiceBusSender sender)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public async Task PublishAsync(OrderPlaced evt, string messageId, string? causationId, CancellationToken ct)
    {
        var message = new ServiceBusMessage(BinaryData.FromObjectAsJson(evt, Json))
        {
            MessageId     = messageId,              // stable across retries: duplicate detection relies on it
            CorrelationId = evt.OrderId,            // the business thread this belongs to
            Subject       = OrderPlaced.Type,       // handy for filters and the portal
            ContentType   = "application/json"
        };

        message.ApplicationProperties[MessageHeaders.MessageType]   = OrderPlaced.Type;
        message.ApplicationProperties[MessageHeaders.SchemaVersion] = OrderPlaced.CurrentVersion;
        message.ApplicationProperties[MessageHeaders.EventTime]     = DateTimeOffset.UtcNow;
        message.ApplicationProperties[MessageHeaders.Source]        = "checkout-api";
        if (causationId is not null)
            message.ApplicationProperties[MessageHeaders.CausationId] = causationId;
        if (Activity.Current is { } activity)
            message.ApplicationProperties[MessageHeaders.TraceParent] = activity.Id;

        await sender.SendMessageAsync(message, ct);
    }
}
```

The same metadata on Kafka goes into record headers, and on RabbitMQ into `BasicProperties`:

```csharp
// Kafka (Confluent.Kafka): the key is the ordering unit, headers carry the envelope.
var record = new Message<string, string>
{
    Key = evt.OrderId,
    Value = JsonSerializer.Serialize(evt, Json),
    Headers = new Confluent.Kafka.Headers
    {
        { "message-id",       Encoding.UTF8.GetBytes(messageId) },
        { MessageHeaders.MessageType,   Encoding.UTF8.GetBytes(OrderPlaced.Type) },
        { MessageHeaders.SchemaVersion, Encoding.UTF8.GetBytes(OrderPlaced.CurrentVersion.ToString()) }
    }
};

// RabbitMQ (RabbitMQ.Client v7): native fields plus headers.
var props = new BasicProperties
{
    MessageId = messageId,
    CorrelationId = evt.OrderId,
    Type = OrderPlaced.Type,
    ContentType = "application/json",
    Persistent = true,
    Headers = new Dictionary<string, object?> { [MessageHeaders.SchemaVersion] = OrderPlaced.CurrentVersion }
};
```

### 3. The tolerant reader with System.Text.Json

**The algorithm in plain English:**

1. Read the **type** and **version** headers first. Don't touch the body yet.
2. If the type is one you don't handle, complete and move on (or don't subscribe to it at all).
3. If the version is **newer** than you know, try to read it tolerantly (additive changes are fine). If it's **older**, upcast it.
4. Deserialise with options that **ignore unknown fields**.
5. Validate only the fields **you use**. If one is missing, dead-letter with a clear reason. Never invent a default for money.

Payments' version of those steps, as a flowchart:

```mermaid
flowchart TB
  in["OrderPlaced arrives"] --> hv{"schema-version<br/>header present?"}
  hv -->|"no"| dl1["Dead-letter<br/>MissingSchemaVersion"]
  hv -->|"yes"| de["Deserialise tolerantly<br/>unknown fields skipped"]
  de --> up["Upcast to the current shape"]
  up --> amt{"Usable amount?<br/>orderTotalMinor, else totalAmount"}
  amt -->|"no"| dl2["Dead-letter MissingAmount<br/>where the crisis message lands"]
  amt -->|"yes"| auth["Authorise the payment<br/>then complete the message"]
```

```csharp
public sealed class PaymentsOrderPlacedHandler(IPaymentService payments, ILogger<PaymentsOrderPlacedHandler> log)
{
    private static readonly JsonSerializerOptions Tolerant = new(JsonSerializerDefaults.Web)
    {
        // Unknown properties are skipped (this is also the default; stating it documents intent).
        UnmappedMemberHandling = System.Text.Json.Serialization.JsonUnmappedMemberHandling.Skip,
        PropertyNameCaseInsensitive = true
    };

    public async Task HandleAsync(ProcessMessageEventArgs args)
    {
        var msg = args.Message;

        // 1. Decide from the envelope, before deserialising anything.
        if (!msg.ApplicationProperties.TryGetValue(MessageHeaders.SchemaVersion, out var v) ||
            !int.TryParse(v?.ToString(), out var version))
        {
            await args.DeadLetterMessageAsync(msg, "MissingSchemaVersion", "No schema-version header");
            return;
        }

        // 2. Deserialise tolerantly, then upcast to the current shape.
        var raw = msg.Body.ToObjectFromJson<OrderPlaced>(Tolerant);
        var evt = OrderPlacedUpcaster.ToCurrent(raw, version);

        // 3. Be strict about what WE use. Money never defaults to zero.
        var amountMinor = evt.OrderTotalMinor
                          ?? (evt.TotalAmount is { } major ? (long)Math.Round(major * 100m) : null);

        if (amountMinor is null or <= 0)
        {
            log.LogError("OrderPlaced {OrderId} has no usable amount (v{Version})", evt.OrderId, version);
            await args.DeadLetterMessageAsync(msg, "MissingAmount", $"v{version} has no amount");
            return;
        }

        await payments.AuthoriseAsync(evt.OrderId, amountMinor.Value, evt.Currency, idempotencyKey: msg.MessageId);
        await args.CompleteMessageAsync(msg);
    }
}
```

> **Aha!** Look at what that handler does with the crisis message: `totalAmount` missing, `orderTotal` unknown, so `amountMinor` is `null`, so the message is **dead-lettered with a reason that names the problem**. Loud, specific, recoverable. Compare that with Fraud quietly scoring €0.

**Edge cases and exceptions:**

- **Minor units aren't always cents.** `major * 100m` is right for EUR and USD, but the yen has no minor unit and some currencies have three decimal places. When QuickCart sells in APAC, the multiplier must come from the currency (ISO 4217 exponent), not a constant.
- **Rounding mode.** `Math.Round` defaults to banker's rounding (half to even). A value like 0.125 in major units rounds differently from what finance expects. Pick `MidpointRounding.AwayFromZero`, or whatever finance specifies, and test it.

### 4. An upcaster chain

**The algorithm in plain English:**

1. Write one small function per version step: V1 → V2, V2 → V3.
2. Run them in order until the message reaches the current version.
3. Keep upcasters **pure** (no I/O) and **tested with real stored examples** of each old version.
4. When the chain passes three steps, plan a re-publish or a compaction to retire the oldest versions.

```csharp
public static class OrderPlacedUpcaster
{
    public static OrderPlaced ToCurrent(OrderPlaced message, int version) => version switch
    {
        1 => V1ToV2(message),
        2 => message,
        > 2 => message,      // newer than we know: additive changes only, read what we understand
        _ => throw new NotSupportedException($"OrderPlaced v{version}")
    };

    // v1 → v2: v1 only had TotalAmount in major units. Derive the minor-unit total.
    private static OrderPlaced V1ToV2(OrderPlaced v1) => v1 with
    {
        OrderTotalMinor = v1.TotalAmount is { } major ? (long)Math.Round(major * 100m) : null
    };
}
```

Test it with **saved real messages**, not hand-written ones. QuickCart keeps a `samples/` folder of one real (anonymised) message per version per type, and every upcaster test reads from it.

> **Boundary check:** upcasting works when the old version holds enough information to build the new one. If v3 needs a field v1 never had (a warehouse ID), the upcaster can only fill it with "unknown", and the consumer must handle that honestly rather than invent a value.

### 5. A schema-registry-validated producer

For the Kafka-compatible streams, QuickCart uses Avro with a registry. Two flavours, depending on where the topic lives.

**The algorithm in plain English:**

1. Generate C# types from the `.avsc` schema file (it's the source of truth, kept in the contracts repo).
2. In **CI**, check the schema against the registry's compatibility rule. Fail the build if it's incompatible.
3. In **production**, producers **don't auto-register**. They only use schemas CI already registered.
4. The serializer sends the schema id with each message; consumers resolve it.

**Confluent Schema Registry** (Confluent Cloud on Azure or self-hosted on AKS):

```csharp
using Confluent.Kafka;
using Confluent.SchemaRegistry;
using Confluent.SchemaRegistry.Serdes;

var registry = new CachedSchemaRegistryClient(new SchemaRegistryConfig
{
    Url = builder.Configuration["SchemaRegistry:Url"]
    // plus auth settings for your registry
});

var producer = new ProducerBuilder<string, InventoryChanged>(producerConfig)   // InventoryChanged generated by avrogen
    .SetValueSerializer(new AvroSerializer<InventoryChanged>(registry, new AvroSerializerConfig
    {
        AutoRegisterSchemas = false,   // production never registers; CI does
        UseLatestVersion = true
    }))
    .Build();

await producer.ProduceAsync("inventory.changed", new Message<string, InventoryChanged>
{
    Key = change.Sku,                  // ordering per SKU
    Value = change
});
```

**Azure Event Hubs Schema Registry** (with Event Hubs or its Kafka endpoint):

```csharp
using Azure.Data.SchemaRegistry;
using Azure.Identity;
using Azure.Messaging.EventHubs;
using Microsoft.Azure.Data.SchemaRegistry.ApacheAvro;

var client = new SchemaRegistryClient("quickcart-streams.servicebus.windows.net", new DefaultAzureCredential());
var serializer = new SchemaRegistryAvroSerializer(client, groupName: "quickcart-inventory",
    new SchemaRegistryAvroSerializerOptions { AutoRegisterSchemas = false });

// Produces an EventData whose content type carries the schema id.
EventData eventData = await serializer.SerializeAsync<EventData, InventoryChanged>(change);
await eventHubProducer.SendAsync(new[] { eventData });
```

The CI gate, the part that would have stopped the crisis:

```bash
# Confluent: ask the registry whether the new schema is compatible with the latest registered version.
curl -s -X POST -H "Content-Type: application/vnd.schemaregistry.v1+json" \
  --data "{\"schema\": $(jq -Rs . < schemas/inventory-changed.avsc)}" \
  "$SR_URL/compatibility/subjects/inventory.changed-value/versions/latest" | jq -e '.is_compatible == true'

# Azure Schema Registry: compatibility is enforced by the schema group's mode when you register.
# A CI step registers into the group; an incompatible schema is rejected and the build fails.
# (Check the current CLI/SDK command and the compatibility modes your group supports.)
```

### 6. CloudEvents on the wire, AsyncAPI on paper

If you adopt CloudEvents, the AMQP binding maps the envelope onto Service Bus application properties with a `cloudEvents_` prefix (older versions of the binding used `cloudEvents:`, so check which one your SDK writes and your consumers read), and the Kafka binding uses `ce_` headers. In C#, the `CloudNative.CloudEvents` packages build and parse the envelope:

```csharp
using CloudNative.CloudEvents;
using CloudNative.CloudEvents.SystemTextJson;

var cloudEvent = new CloudEvent
{
    Id = messageId,
    Source = new Uri("urn:quickcart:checkout-api"),
    Type = "quickcart.orders.OrderPlaced.v2",
    Time = DateTimeOffset.UtcNow,
    Subject = evt.OrderId,
    DataContentType = "application/json",
    Data = evt
};
var body = new JsonEventFormatter().EncodeStructuredModeMessage(cloudEvent, out var contentType);
```

And this is the AsyncAPI file that answers "who reads `OrderPlaced`?". It lives next to the contracts and is reviewed with every change:

```yaml
asyncapi: 3.0.0
info:
  title: QuickCart order events
  version: 2.0.0
channels:
  orders:
    address: orders            # Service Bus topic
    messages:
      OrderPlaced:
        $ref: '#/components/messages/OrderPlaced'
operations:
  publishOrderPlaced:
    action: send
    channel: { $ref: '#/channels/orders' }
    x-owner: checkout-team
  # Each consuming team adds its own receive operation. Fourteen of them, now visible.
  paymentsReceivesOrderPlaced:
    action: receive
    channel: { $ref: '#/channels/orders' }
    x-owner: payments-team
components:
  messages:
    OrderPlaced:
      headers:
        type: object
        properties:
          schema-version: { type: integer, enum: [1, 2] }
      payload:
        type: object
        required: [orderId, customerId, currency]
        properties:
          orderId: { type: string }
          totalAmount: { type: number, description: "Major units. Kept for compatibility." }
          orderTotalMinor: { type: integer, description: "Minor units (cents). Added in v2." }
```

### 7. Tests that see the gaps

**Handler unit test.** Fast, no broker. Prove the money rule:

```csharp
[Fact]
public async Task Missing_amount_is_dead_lettered_never_authorised_as_zero()
{
    var payments = Substitute.For<IPaymentService>();
    var handler = new PaymentsOrderPlacedHandler(payments, NullLogger<PaymentsOrderPlacedHandler>.Instance);
    var args = FakeProcessArgs.From("""{"orderId":"QC-1","customerId":"C-1","currency":"EUR","orderTotal":12999}""",
                                    schemaVersion: 2);

    await handler.HandleAsync(args);

    await payments.DidNotReceiveWithAnyArgs().AuthoriseAsync(default!, default, default!, default!);
    args.DeadLetterReason.Should().Be("MissingAmount");
}
```

**Idempotency test with a real Kafka.** Deliver twice, assert once:

```csharp
public sealed class InventoryConsumerTests : IAsyncLifetime
{
    private readonly KafkaContainer _kafka = new KafkaBuilder().Build();   // pin an image tag in real code

    public Task InitializeAsync() => _kafka.StartAsync();
    public Task DisposeAsync() => _kafka.DisposeAsync().AsTask();

    [Fact]
    public async Task Same_message_twice_reserves_stock_once()
    {
        var bootstrap = _kafka.GetBootstrapAddress();
        var store = new InMemoryStockStore(initial: ("SKU-42", 10));
        await using var consumer = InventoryConsumerHost.Start(bootstrap, store);

        var msg = TestMessages.ReserveStock(orderId: "QC-20417", sku: "SKU-42", qty: 2, messageId: "m-1");
        await Produce(bootstrap, "inventory.commands", msg);
        await Produce(bootstrap, "inventory.commands", msg);    // the duplicate a retry or a bridge would create

        await Eventually(() => store.Available("SKU-42") == 8, TimeSpan.FromSeconds(20));
        await Task.Delay(TimeSpan.FromSeconds(3));                // give a wrong second effect time to happen
        store.Available("SKU-42").Should().Be(8);
    }
}
```

**Ordering test.** Stamp a sequence number per key in the producer and assert the consumer sees it increase. This is the check that would have caught incident K10 (adding partitions broke ordering) in minutes instead of via customer complaints:

```csharp
// In the consumer, in every environment:
if (!_lastSeq.TryGetValue(key, out var last) || seq == last + 1) _lastSeq[key] = seq;
else _metrics.OutOfOrder.Add(1, new KeyValuePair<string, object?>("topic", topic));   // alert on > 0
```

**Integration test with RabbitMQ and the DLX.** Prove a poison message lands in the dead-letter queue instead of looping (incident R3):

```csharp
private readonly RabbitMqContainer _rabbit = new RabbitMqBuilder().Build();

[Fact]
public async Task Malformed_message_goes_to_dlx_not_back_to_the_queue()
{
    var factory = new ConnectionFactory { Uri = new Uri(_rabbit.GetConnectionString()) };
    await using var connection = await factory.CreateConnectionAsync();
    await using var channel = await connection.CreateChannelAsync();
    await Topology.DeclareAsync(channel);                     // the SAME topology code production uses

    await channel.BasicPublishAsync("shipments", "shipment.eu.label.requested", mandatory: true,
        new BasicProperties { MessageId = "bad-1" }, Encoding.UTF8.GetBytes("{not json"));

    await using var worker = LabelWorker.Start(connection);
    var parked = await WaitForMessage(channel, "shipments.parked", TimeSpan.FromSeconds(15));
    parked.BasicProperties.MessageId.Should().Be("bad-1");
}
```

**Service Bus.** Use the **Service Bus emulator** (a container; check its current status and documented limitations, since teams have hit gaps around features like sessions and transactions) or a cheap **dev namespace** for the features the emulator doesn't cover. QuickCart runs session and transaction tests against a real Standard namespace in a nightly pipeline.

**Consumer-driven contract test.** Each consumer publishes a "pact" describing the message it expects. The producer's build verifies it can still produce a message that satisfies every pact. In PactNet (shape only, check the current API):

```csharp
// Consumer side (Loyalty): "I need orderId, currency and some amount".
var pact = Pact.V4("loyalty-service", "checkout-api", new PactConfig()).WithMessageInteractions();
await pact.ExpectsToReceive("an OrderPlaced event")
          .WithJsonContent(new { orderId = Match.Type("QC-1"), currency = Match.Type("EUR"),
                                 totalAmount = Match.Decimal(129.99m) })
          .VerifyAsync<OrderPlaced>(async message => await loyaltyHandler.HandleAsync(message));

// Producer side (Checkout) verifies every consumer's pact in CI.
// Tarun's rename would have failed HERE, with "loyalty-service expects totalAmount".
```

**Chaos test.** Kill a consumer mid-message and prove the message is redelivered and deduplicated:

1. Start the consumer with a handler that sleeps 10 seconds after doing half its work.
2. Publish one message. Wait 2 seconds. **Stop the container** (`await _consumerContainer.StopAsync()`).
3. Start a fresh consumer.
4. Assert: the message was processed, the side effect happened **once**, and the delivery count is 2.

Then the slow-dependency test that finds more bugs than all the others: make PayGate's fake answer in **30 seconds**. Do Service Bus locks expire? Does the Kafka group rebalance? Does anything double-charge?

**Load test.** Azure Load Testing runs JMeter or Locust scripts against the HTTP entry points (checkout, inventory APIs) while you watch **end-to-end latency percentiles and lag stability**, not average throughput. QuickCart's standard: **peak × 2 for one hour**, then a **24-hour soak** at normal load to find connection leaks, memory creep and expiring certificates.

**End-to-end test with a correlation id.** Place a synthetic order with a known correlation id in staging, then poll each downstream system ("does Shipping have a label for `QC-SYN-…`?") with a timeout. The same synthetic order runs **every 5 minutes in production** as a canary, and it's the first thing to fail when a contract breaks.

### 8. The NorthStar migration: RabbitMQ to Service Bus

Now the second half of Naina's request, told the way it actually went.

#### Phase 0: prepare (weeks 1–2)

You start where every migration should: **measure the old system** and **make the new one safe to receive duplicates**.

- **Baseline.** NorthStar's current failure rate: 0.4% of label requests are retried at least once; 37 messages a week reach the dead-letter exchange; average queue latency 1.8 seconds. Without these numbers, nobody can say later whether the new system is better or worse.
- **Message ids everywhere.** A third of NorthStar's publishers didn't set `MessageId`. They do now. (The bridge can hash a fallback id, but a hash of the body would wrongly merge two genuinely identical messages, such as two identical label requests, so it's only a safety net.)
- **Idempotent consumers.** Every new Service Bus consumer has an inbox table (see [Chapter 3](#messaging-outbox)). The double-delivery test passes for each.
- **Topology as code.** The Service Bus topics, subscriptions and filters are in Bicep, with `$Default` removed on every filtered subscription and an `audit` subscription that keeps everything for 7 days.
- **Feature mapping.** A table of every RabbitMQ feature NorthStar used and its Service Bus equivalent:

| NorthStar uses (RabbitMQ) | Becomes (Service Bus) |
|---|---|
| Topic exchange `shipments` + routing keys | Topic `shipments` + `routing-key` property + SQL filter subscriptions |
| Fanout exchange `shipment-events` | Topic with unfiltered subscriptions (here `$Default` is exactly what you want) |
| Quorum queues | Premium namespace (durable, zone-redundant) |
| Dead-letter exchange + `shipments.parked` | Built-in DLQ per subscription, `MaxDeliveryCount = 5` |
| TTL retry queue (wait 30s, then back) | Abandon with backoff via `ScheduledEnqueueTime` on a resend, or let delivery count + lock expiry retry |
| Consistent-hash exchange for per-warehouse order | **Sessions**, `SessionId = warehouseId` |
| Publisher confirms | `SendMessageAsync` completes only when the broker has the message |
| `mandatory` + basic.return | No equivalent: add the audit subscription and an alert on "matched no subscription" via counts |

#### Phase 1: bridge and shadow (weeks 3–6)

The bridge **copies, never moves**. On RabbitMQ that's easy: you bind a **new queue** (`bridge.shipments`) to the same exchange with `#`. The old queues and consumers don't change at all. RabbitMQ delivers a copy to the bridge queue, and the bridge forwards it.

**The bridge algorithm in plain English:**

1. Consume from `bridge.shipments` with **manual acks** and a sensible prefetch.
2. For each message, build a Service Bus message with the **same body**, the **same `MessageId`** and `CorrelationId`, and every header copied (converting Rabbit's byte arrays to strings).
3. Copy the routing key into a `routing-key` property so subscriptions can filter.
4. Send to Service Bus. **Only after the send succeeds**, ack the Rabbit message.
5. If the send fails transiently, `nack` with requeue (the next attempt keeps the same `MessageId`, and **Service Bus duplicate detection** absorbs any double send). If the message itself is broken, `nack` without requeue so it goes to the bridge's own DLX.
6. Emit metrics: copied per routing key, failures, and lag of `bridge.shipments`.

Here's one message crossing the bridge, including the two failure paths:

```mermaid
sequenceDiagram
  participant EX as shipments exchange
  participant BQ as bridge.shipments queue
  participant BR as Bridge
  participant SB as Service Bus
  EX->>BQ: A copy of every message
  Note over EX: The old NorthStar queues still get their own copies
  BQ->>BR: Deliver, manual ack
  BR->>SB: Same body, MessageId and CorrelationId, plus routing-key
  alt Send succeeds
    SB-->>BR: Accepted
    BR->>BQ: Ack, only after the send
  else Transient Service Bus failure
    BR->>BQ: Nack with requeue
    BQ->>BR: Same message again
    BR->>SB: Resend with the same MessageId
    Note over SB: Duplicate detection absorbs the double send
  else The message itself is broken
    BR->>BQ: Nack without requeue, so it goes to bridge.dlx
  end
```

```csharp
using System.Text;
using Azure.Messaging.ServiceBus;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;

public sealed class RabbitToServiceBusBridge(IConnection rabbit, ServiceBusSender sender,
    BridgeMetrics metrics, ILogger<RabbitToServiceBusBridge> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await using var channel = await rabbit.CreateChannelAsync(cancellationToken: stoppingToken);
        await channel.BasicQosAsync(prefetchSize: 0, prefetchCount: 50, global: false, stoppingToken);

        // A NEW quorum queue bound to the existing exchange: a copy of all traffic.
        await channel.QueueDeclareAsync("bridge.shipments", durable: true, exclusive: false, autoDelete: false,
            arguments: new Dictionary<string, object?>
            {
                ["x-queue-type"] = "quorum",
                ["x-dead-letter-exchange"] = "bridge.dlx",
                ["x-max-length"] = 2_000_000,            // bound it (incident R1): a stuck bridge must not block NorthStar
                ["x-overflow"] = "reject-publish"
            }, cancellationToken: stoppingToken);
        await channel.QueueBindAsync("bridge.shipments", "shipments", "#", cancellationToken: stoppingToken);

        var consumer = new AsyncEventingBasicConsumer(channel);
        consumer.ReceivedAsync += async (_, ea) =>
        {
            try
            {
                var props = ea.BasicProperties;
                var message = new ServiceBusMessage(ea.Body.ToArray())
                {
                    // Same id on every attempt: Service Bus duplicate detection makes resends safe.
                    MessageId     = props.MessageId ?? FallbackId(ea),
                    CorrelationId = props.CorrelationId,
                    ContentType   = props.ContentType ?? "application/json",
                    Subject       = props.Type
                };

                if (props.Headers is not null)
                    foreach (var (key, value) in props.Headers)
                        message.ApplicationProperties[key] = value is byte[] bytes ? Encoding.UTF8.GetString(bytes) : value;

                message.ApplicationProperties["routing-key"]  = ea.RoutingKey;
                message.ApplicationProperties["bridged-from"] = "rabbitmq:northstar";

                await sender.SendMessageAsync(message, stoppingToken);
                await channel.BasicAckAsync(ea.DeliveryTag, multiple: false, stoppingToken);   // ack AFTER the send
                metrics.Copied(ea.RoutingKey);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                // Shutting down: no ack, no nack. The channel closes and RabbitMQ redelivers it later.
            }
            catch (ServiceBusException ex) when (ex.IsTransient)
            {
                log.LogWarning(ex, "Transient Service Bus failure; requeueing {Tag}", ea.DeliveryTag);
                await channel.BasicNackAsync(ea.DeliveryTag, multiple: false, requeue: true, stoppingToken);
                metrics.Retried();
            }
            catch (Exception ex)
            {
                log.LogError(ex, "Message could not be bridged; dead-lettering {Tag}", ea.DeliveryTag);
                await channel.BasicNackAsync(ea.DeliveryTag, multiple: false, requeue: false, stoppingToken);
                metrics.Failed();
            }
        };

        await channel.BasicConsumeAsync("bridge.shipments", autoAck: false, consumer, stoppingToken);
        await Task.Delay(Timeout.Infinite, stoppingToken);
    }

    // Safety net only. Hashing the body can merge two genuinely identical messages.
    private static string FallbackId(BasicDeliverEventArgs ea) =>
        "bridge-" + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            Encoding.UTF8.GetBytes(ea.RoutingKey).Concat(ea.Body.ToArray()).ToArray()));
}
```

**Edge cases and exceptions:**

- **A long Service Bus outage turns into a hot loop.** Transient failures `nack` with requeue, and RabbitMQ redelivers at once, so the bridge spins at full speed against a broker that's down. Add a short delay or a circuit breaker before requeueing.
- **Shutdown mid-message.** When the bridge stops, the cancelled send throws `OperationCanceledException`. The handler lets the channel close without an ack, so the message is redelivered later rather than dead-lettered to `bridge.dlx`.

> **Watch out!** Duplicate detection only remembers ids for the **detection window** you configure on the topic. Set it longer than your worst realistic bridge outage, or a bridge that's been down for longer than the window can create real duplicates when it catches up. Your idempotent consumers are the real safety net; duplicate detection is the first line.

**Shadow consumers.** The new Service Bus consumers for label requests run the full logic: they call the carrier's label API in **sandbox mode**, build the label, and write `(MessageId, ResultHash, CarrierRef)` into a `shadow_results` table. They don't print anything or update a shipment. A comparison job joins `shadow_results` to the legacy system's results every hour.

**Week 4's discrepancies:** 0.3% of messages differ. Three bugs, all found before going live:

1. A Rabbit header `priority` arrived as a byte array and the new consumer parsed it as `0`. (The bridge now converts byte arrays; the consumer now validates.)
2. NorthStar's old consumer silently trimmed postcodes. The new one didn't. Carrier sandbox rejected them.
3. A TTL retry loop in the old system meant label requests were retried after exactly 30 seconds; the new system retried immediately and hit the carrier's rate limit.

**Exit criterion:** **99.9% match over one full week, with every discrepancy explained.** "Mostly matching" isn't a criterion. An unexplained difference is a bug you're about to ship.

> **Boundary check:** shadow mode compares outputs, not side effects you suppressed. The new consumers call the carrier in sandbox mode, so rate limits, latency and real failures only show up in Phase 2. Treat the first 5% step as the real test of the dependency.

#### Phase 2: cut over (weeks 7–12)

The producers get a feature flag **per message type**, served from Azure App Configuration. The split is **by key** (shipment id) so all messages about one shipment take the same path:

```csharp
public sealed class ShipmentPublisherRouter(IOptionsMonitor<CutoverOptions> cutover,
    RabbitPublisher rabbit, ServiceBusPublisher serviceBus)
{
    public Task PublishAsync(ShipmentMessage message, CancellationToken ct)
    {
        var percent = cutover.CurrentValue.PercentFor(message.Type);   // e.g. "LabelRequested": 50
        var bucket  = StableBucket(message.ShipmentId);                 // 0..99, same for every message of a shipment
        return bucket < percent ? serviceBus.PublishAsync(message, ct) : rabbit.PublishAsync(message, ct);
    }

    private static int StableBucket(string key) =>
        (int)(BitConverter.ToUInt32(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(key)), 0) % 100);
}
```

Order of cut-over, least critical first:

| Order | Message type | Why here |
|---|---|---|
| 1 | Shipment notifications (email/SMS) | Lowest blast radius; a late email is recoverable |
| 2 | Warehouse analytics events | No customer impact at all |
| 3 | Label requests | Already eventually consistent; carrier API is idempotent by reference |
| 4 | Stock movements | Reconcilable against the warehouse count |
| 5 | **Customs and payment-on-delivery** | **Last. Money and legal.** |

Each type goes **5% for two days → 50% for three days → 100% for one week**. The next type starts its 5% step once the previous one reaches 100%, so the types overlap and all five are at 100% in about five weeks (5 days × 4 staggered starts + 12 days for the last type), inside the six-week phase. Between steps, someone checks the **verification report**:

- **Counts.** Messages per type per hour: Rabbit publishes (from the bridge/producer metrics) against Service Bus `IncomingMessages` per entity. They must match within the in-flight window.
- **Id checksums.** Each hour, both sides write the sorted list of message ids they handled; a job compares a hash of each list and, if they differ, the actual set difference.
- **Business reconciliation.** Labels printed versus shipments packed, per warehouse per day.
- **Latency and DLQ.** End-to-end p99 and DLQ depth must be no worse than the Phase 0 baseline.

> **Mini-challenge:** Label requests are at 50% on Service Bus when the carrier's sandbox and production APIs diverge and 3% of new labels fail. Chetan flips the flag back to 0%. What happens to label requests already sitting in the Service Bus subscription?
>
> <details><summary>Answer</summary>
>
> They're still processed by the Service Bus consumers, which keep running; flipping the flag only changes where **new** messages go. That's why the rollback takes 30 seconds and loses nothing, and why the Service Bus consumers must stay deployed during a rollback. The failing ones dead-letter, and are replayed once the carrier integration is fixed.
>
> </details>

```kusto
// Service Bus side of the count check: messages in per entity per hour.
AzureMetrics
| where ResourceProvider == "MICROSOFT.SERVICEBUS" and MetricName == "IncomingMessages"
| summarize Incoming = sum(Total) by bin(TimeGenerated, 1h), Resource
| order by TimeGenerated desc
```

#### Phase 3: retire (weeks 13–14)

1. Stop publishing to RabbitMQ (all flags at 100%).
2. Let the old consumers drain their queues **to zero**.
3. Keep the Rabbit cluster **read-only for 30 days** as the rollback path.
4. Decommission it.
5. **Delete the bridge, the flags, the shadow code and the comparison job.** Migration scaffolding left in place becomes permanent, and in two years nobody will remember whether it's load-bearing.

> **Boundary check:** "drained to zero" covers queues, not everything else in RabbitMQ: the parking queues, any stream, scheduled retries waiting in TTL queues, and readers like the finance shovel. Check each before you call the cluster empty.

#### Rollback at every step

| Phase | Rollback | Time |
|---|---|---|
| 1 | Turn off the bridge. Nothing else changes | about 1 minute |
| 2 | Flip the flag for that message type back to 0% | **about 30 seconds** |
| 3 | Re-enable Rabbit publishing; old consumers restart | about 15 minutes |
| After 3 | No rollback. That's why you wait a full business cycle | none |

> **Aha!** Notice what made the 30-second rollback possible: the old consumers were **still running** throughout Phase 2. A migration that switches off the old path on day one isn't a migration. It's a cut-over with extra steps.

### Production guardrails

- [ ] Every message type, header name and version lives in **one contracts package** (or schema repo) owned by the producer.
- [ ] **Type and version in headers**, not only in the body.
- [ ] Only **additive, optional** changes in place. Renames, removals, unit changes and meaning changes require a **new type or version** and a migration plan.
- [ ] New fields are **nullable**. Money and quantities **never default to zero**.
- [ ] No `required` keyword on fields added after version 1.
- [ ] Consumers are **tolerant readers**: ignore unknown fields, handle unknown enum values, fail loudly only on what they use.
- [ ] Kafka/Event Hubs topics use **Avro or Protobuf with a registry**, `*_TRANSITIVE` compatibility on long-retention topics, and **auto-registration off** in production.
- [ ] A **CI gate** checks schema compatibility and verifies every consumer's contract.
- [ ] An **AsyncAPI** (or equivalent) catalogue shows who produces and who consumes every message.
- [ ] Each topic documents its **retention as a compatibility window**.
- [ ] Tests exist for **duplicates, ordering, poison messages, consumer death mid-message and a 30-second dependency**.
- [ ] A **synthetic canary order** runs in production every few minutes.
- [ ] Migrations: idempotent consumers and message ids **before** the bridge; bridge **copies**; shadow until **99.9% match with every difference explained**; cut over **by type, by key**; rollback under 15 minutes; retire only after a **full business cycle**; delete the scaffolding.

## Hands-on lab

**Lab 1: break a consumer with a rename, then make it tolerant (30 minutes).**

1. Start RabbitMQ: `docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management`.
2. Write a tiny .NET consumer that deserialises `{"orderId":"QC-1","totalAmount":129.99}` into a record with `decimal TotalAmount`.
3. Publish `{"orderId":"QC-2","orderTotal":12999}` from the management UI.
4. **Observe:** no exception. `TotalAmount` is `0`. That's the silent failure.
5. Change the property to `decimal?`, add the "fail loudly on missing money" check and `requeue: false` with a dead-letter exchange.
6. **Observe:** the message now lands in the dead-letter queue with an `x-death` header. Loud and recoverable.

**Lab 2: the double-delivery test (20 minutes).** Use the `Testcontainers.Kafka` test from section 7. Remove the idempotency check from the consumer and watch the test fail. Put it back. That failing test is the whole reason the property exists.

**Lab 3: a mini bridge (45 minutes).** Bind a second queue to a Rabbit exchange and forward to a Service Bus dev namespace (or the emulator) with the same `MessageId`. Kill the bridge mid-stream, restart it, and check with the Service Bus Explorer in the portal that duplicate detection absorbed the resends.

> **Mini-challenge:** Design the change that Tarun *should* have shipped. Write the v2 contract, the upcaster, the consumer change for Payments, and the order in which the fourteen teams deploy. Then decide: does Analytics need a parallel topic, or is an additive change enough?

## Production war stories

> **Production war story: the enum that became free text.** A team changed `OrderStatus` from an enum (`Placed`, `Paid`, `Shipped`) to a free-text string so a new market could add `"Paid (pending review)"`. JSON Schema said it was still a string, so every check passed. Six consumers compared against `"Paid"` exactly. Orders in the new market were never shipped. **Lesson:** a change of meaning passes every schema check. Contract tests that exercise real values, and a rule that enums only gain values through a reviewed change, caught the next one.

> **Production war story: the reader nobody mentioned.** During NorthStar's Phase 3, the old RabbitMQ cluster was switched off a week early "because everything's on Service Bus now". A finance month-end job had been reading a `stats` queue with a shovel into a spreadsheet macro. Month-end reports came out blank. **Lesson:** find every reader before you retire anything. There's always one nobody mentioned. The 30-day read-only period exists for exactly this.

> **Production war story: the upcaster that was deleted too soon.** Meghna's team cleaned up an upcaster for `InventoryChanged` v1 because "nothing publishes v1 any more". Three weeks later, a new consumer group was created for a forecasting service and replayed the topic from the beginning of its 90-day retention. It crashed on the first v1 record. **Lesson:** "nothing publishes v1" isn't the test. "No v1 record exists inside retention" is. Retire upcasters by **date**, after retention has passed.

## Interview corner

**Q: What's the difference between backward and forward compatibility?**
Backward means new consumers can read old messages (upgrade consumers first). Forward means old consumers can read new messages (upgrade producers first). Full means both. On a replayable log, "old messages" means everything inside retention. More in the [production interview bank](#messaging-interview-production).

**Q: Is renaming a field a safe change?**
No. A rename is a removal plus an addition. Add the new field, keep the old one, migrate readers, then retire the old one once usage shows nobody reads it.

**Q: Why put the schema version in a header rather than the body?**
So a consumer can route or reject a message without deserialising it, which matters most when the reason it can't deserialise *is* the version.

**Q: How would you migrate from RabbitMQ to Service Bus?**
Never migrate messages; migrate producers and consumers. Prepare (idempotency, message ids, baseline), bridge and shadow until outputs match, cut over per message type by key with feature flags, retire after a full business cycle. Every step reversible in under 15 minutes. Full answer with follow-ups in the [principal interview bank](#messaging-interview-principal).

**Q: How do you test that a consumer is idempotent?**
Deliver the same message twice in an integration test against a real broker and assert the side effect happened once. If that test doesn't exist, the property doesn't hold. See the [foundational interview bank](#messaging-interview-foundational) for the basics.

## Check your understanding

1. Why is a rename two changes, and why was Tarun's deploy really three?

<details><summary>Answer</summary>

A rename removes the old field and adds a new one. Tarun's also changed the unit from major to minor, a change of meaning that no schema check can see.

</details>

2. Payments threw; Loyalty awarded 0 points. Which was the better failure, and why?

<details><summary>Answer</summary>

Payments. It failed loudly into a DLQ, so the messages were recoverable. Loyalty and Fraud were silently wrong, which cost money and manual clean-up.

</details>

3. A Kafka topic keeps 30 days. What does that mean for consumers' compatibility?

<details><summary>Answer</summary>

They must read every schema version published in the last 30 days, because a replay will hit all of them. Retention is a compatibility window.

</details>

4. Bridge or dual publish for moving NorthStar to Service Bus?

<details><summary>Answer</summary>

Bridge. It needs no producer changes, rollback is switching it off, and it avoids the dual-write trap of producers writing to two brokers.

</details>

5. Why split cut-over traffic by shipment ID rather than randomly?

<details><summary>Answer</summary>

So every message about one shipment takes the same path. A random split could send two messages for one shipment through different brokers, out of order.

</details>

6. When is it safe to delete the v1 upcaster on a 90-day topic?

<details><summary>Answer</summary>

When no v1 record exists inside retention: 90 days after the last v1 was published, not when publishers stop sending v1.

</details>

## Key takeaways

1. **A message is a contract with strangers**, some of whom will read it years later. Design it to explain itself: envelope in headers, payload in the body.
2. **Add optional fields. Never remove, rename or repurpose.** A rename is two changes; a change of meaning is undetectable.
3. **Be a tolerant reader**: ignore what you don't use, fail loudly on what you do, and never let money default to zero.
4. On Kafka and Event Hubs, **retention is a schema-compatibility window**. Use a **registry**, transitive compatibility and a **CI gate**.
5. **Test the gaps**: duplicates, ordering, poison messages, consumers dying mid-message, slow dependencies, and the runbook itself.
6. **Never migrate messages; migrate producers and consumers.** Bridge (copy, don't move), shadow, cut over by type and key, keep rollback under 15 minutes, delete the scaffolding.

## Sources

- Martin Fowler, "TolerantReader" (martinfowler.com/bliki/TolerantReader.html).
- Microsoft Learn, "Azure Schema Registry in Azure Event Hubs" and "Schema evolution and compatibility" (learn.microsoft.com/azure/event-hubs/schema-registry-overview).
- Microsoft Learn, "Azure Service Bus duplicate detection" and "Topic filters and actions" (learn.microsoft.com/azure/service-bus-messaging).
- Microsoft Learn, "Overview of the Azure Service Bus emulator" (check current limitations).
- Confluent documentation, "Schema Evolution and Compatibility" (docs.confluent.io/platform/current/schema-registry).
- Apache Avro specification, "Schema Resolution" (avro.apache.org/docs).
- Protocol Buffers documentation, "Updating a message type" (protobuf.dev).
- CloudEvents specification and its AMQP and Kafka protocol bindings (cloudevents.io).
- AsyncAPI specification 3.0 (asyncapi.com).
- Pact documentation, "Message pacts" (docs.pact.io).
- Testcontainers for .NET, Kafka, RabbitMQ and Service Bus modules (dotnet.testcontainers.org).
- Microsoft Learn, "What is Azure Load Testing?" and "Azure Chaos Studio".
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns* (Canonical Data Model, Envelope Wrapper, Messaging Bridge).
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 4 "Encoding and Evolution".
- Martin Fowler, "StranglerFigApplication" (martinfowler.com/bliki/StranglerFigApplication.html).
