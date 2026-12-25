---
title: Chapter 10 · Schemas, testing and migration
track: Messaging
date: 2026-12-01
summary: A field renamed at 2 AM breaks 14 consumers, so QuickCart learns to treat every message as a contract, test the system it cannot see, and move NorthStar from RabbitMQ to Service Bus without losing a single order.
---

A small clean-up ticket has waited for months: give one field a better name. Tonight it's finally done, with tests and two approvals. At 02:04, a green tick appears in the team chat, and nobody is awake to see it. After this page, you can change a message that other teams read, and test it. And you can plan a move to another broker that you can roll back.

## Learning objectives

After reading this page, you'll be able to:

- Compare safe changes and breaking changes
- Use a schema registry and version headers
- Test duplicates, ordering and poison messages
- Plan a broker migration that you can roll back

## In short

A message is a **contract (an agreement) with strangers**. You do not know who reads it, when they deploy, or if they will read it again in two years. So:

- **Only add optional fields. Never rename or reuse a field.**
- Put the **version in a header** (extra data attached to the message).
- Read messages **tolerantly** (ignore what you do not need).
- Let a **schema registry** (a store of message formats) reject bad changes at publish time, not at 3 AM.

Then **test the parts nobody can see**: duplicates, ordering, poison messages, a consumer that dies in the middle of a message.

When you move between brokers, **never move messages. Move producers and consumers.** Bridge, shadow, switch over by message type, and keep the old system so you can go back.

> **Related tracks:** [Data Engineering: Ch 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance).

## Words you need

| Word | Simple meaning |
|---|---|
| Schema | The agreed shape of a message: field names and types |
| Contract | A promise about what a message contains and means |
| Producer / consumer | The service that sends / the service that reads |
| Envelope / payload | Facts about the message / the business data inside |
| Backward compatible | New readers can read old messages |
| Forward compatible | Old readers can read new messages |
| Schema registry | A service that stores schemas and rejects bad changes |
| Tolerant reader | A consumer that ignores fields it does not need |
| Upcasting | Turning an old message version into the current one |
| Retention | How long the broker keeps messages |
| Replay | Reading old messages again |
| Bridge | A process that copies messages from one broker to another |
| Shadow mode | The new system runs but changes nothing important |
| Cutover | Switching real work to the new system |

## The production crisis

**Year 4. Tuesday, 02:04. QuickCart is handling about 300,000 orders a day.**

The Checkout team has a clean-up ticket that has waited for months: *"`OrderPlaced.totalAmount` is a confusing name. Rename to `orderTotal`. Also store money as integer minor units (cents), like PayGate does."* It is a good idea.

Amit's team does it properly in their own code. They write tests, get two approvals and release with the nightly deploy.

Nobody asks who else reads `OrderPlaced`.

At 02:04 the pipeline posts a green tick in a team chat that nobody is watching. Amit is asleep. Fourteen services are not.

Before the deploy, the event looked like this:

```json
{ "orderId": "QC-20417", "customerId": "C-88121", "totalAmount": 129.99, "currency": "EUR" }
```

And after:

```json
{ "orderId": "QC-20418", "customerId": "C-90311", "orderTotal": 12999, "currency": "EUR" }
```

One deploy made two changes: a **rename** and a **change of meaning** (euros became cents). Fourteen services read `OrderPlaced`. This is how each one reacts over the next hour.

| Time | What happens |
|---|---|
| 02:04 | The deploy finishes. New `OrderPlaced` events start to flow to the `orders` topic on Service Bus and, through the outbox relay, to the `orders.v1` Kafka topic. |
| 02:05 | **Payments** reads `totalAmount` as `decimal` (cannot be empty). The field is missing, so System.Text.Json leaves it at **0**. Payments tries to authorise €0.00. PayGate rejects zero-value authorisations. The handler fails, retries five times, and the messages start to dead-letter. |
| 02:06 | **Loyalty** gives 0 points per order. No error. |
| 02:06 | **Fraud scoring** treats every order as €0 and scores them all "low risk". No error. |
| 02:07 | **Analytics** writes €0 revenue rows. The live revenue dashboard drops sharply. Nobody is awake to see it. |
| 02:09 | **Shipping** does not read the total. It is fine. |
| 02:11 | The **DLQ depth > 0** alert fires on the `payments` subscription. Suresh is paged. |
| 02:14 | **The NorthStar warehouse bridge** (still on RabbitMQ) forwards the events. Its consumer had a strict schema check and **rejects** them to its dead-letter exchange. |
| 02:30 | Suresh, Amit and you are on a call. Amit: "We only renamed a field." Suresh: "You also changed what the number *means*." |
| 02:41 | The Checkout deploy is rolled back. New events use the old shape again. |
| 03:15 | Payments' DLQ (6,300 messages) is replayed after a quick fix that understands both shapes. |
| 09:20 | Finance finds that Fraud approved 6,300 orders it never really scored. Loyalty gave zero points to 6,300 customers. Both need manual clean-up. |
| Week 2 | Nisha finds the worst part: **6,300 broken events now stay in the Kafka topic**, which keeps data for 30 days. Any consumer that **replays** that period will hit them again. |

The post-mortem (review after an incident) is short and uncomfortable.

> **Meera:** "Which of the fourteen consumers told us something was wrong?"
> **Suresh:** "Two. Payments and the NorthStar bridge. Both said no, loudly. The other twelve ignored it or did the wrong thing without any sign."
> **You:** "The loud failures were the *good* result. The quiet ones cost us money."
> **Amit:** "How was I supposed to know who reads it?"
> **You:** "You weren't. That is exactly the problem we must fix. Today the contract exists only in fourteen people's heads."

Here are the consumers from the timeline, grouped by how they failed:

```mermaid
flowchart LR
  ev["OrderPlaced after the deploy<br/>totalAmount gone, orderTotal in cents"]
  subgraph LOUD["Rejected, so recoverable"]
    pay["Payments<br/>threw, dead-lettered, paged Suresh"]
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

Two weeks later, Meera gives you a second task:

> **Meera:** "Also, before next Black Friday, I want NorthStar off RabbitMQ and onto Service Bus. One platform to run, one set of alerts. And we must not lose a single shipment."

So this chapter has two halves. They need the same skill: **changing a running system without breaking the strangers who depend on it.**

> **Aha!** A rename is not one change. It is **two**: remove the old field and add a new one. A change of *meaning* is worse than both, because no tool can find it.

## The core concept in plain English

A **schema** describes the shape of a message. You learn what you can change, how to check it, and how to test it.

> [!IMPORTANT]
> Add optional fields only. Never rename or reuse a field.

### A message is a contract with strangers

When you call an API, you know who answers, and you both know at once if something breaks. A message is different. You put it into a broker and leave. It may be read:

- by a service you have never heard of, added last month,
- **after** your next three deploys,
- by a consumer that is two versions behind you,
- or, on Kafka or Event Hubs, **read again by someone two years from now**.

Think of posting a letter to a big office. They copy it and give it to whoever asked for copies. You cannot phone each reader to explain what you meant. **The letter must explain itself.**

But a letter is usually read once. A message on a log can be read again and again, by readers who came after you wrote it. Each time it must make sense by itself.

**In plain English:** an API has a caller you can see. A message has readers you cannot see. So the message must carry everything a stranger needs to understand it. Assume the strangers exist, even when you cannot name them.

> **Boundary check:** "contract with strangers" is about messages that cross team or service borders. A service may send messages only to itself (a work queue behind one API, read by its own worker, deployed together). For example, only the photo service fills and reads its queue "make this picture smaller". You can change these as freely as internal code. This is only true if both sides really deploy as one and nothing replays the messages.

**Edge cases and exceptions:**

- **Readers you forgot are still readers.** DLQ replays, support tools that show messages, the finance shovel in the war stories below: all of them read the data. Count them as consumers.
- **Messages live longer than deploys.** A message may be planned for next week, or left in a DLQ for a month. Code that did not exist when it was written then reads it.

### Envelope and payload

Every good message has two parts, like a parcel:

- **The envelope (the label):** facts *about* the message. Who sent it, its type, version, time and which order it belongs to. The broker, routers, tracing tools and DLQ tools read this. It lives in **headers** (Service Bus application properties, Kafka headers, RabbitMQ basic properties and headers).
- **The payload (inside the box):** the business data. Only the consumer that knows the type opens it.

Why split them? A consumer should be able to decide **what to do with a message without opening it**. It can send it by type, reject it by version, or trace it by correlation ID. For example, one look at the type tells Shipping that a loyalty message isn't for them. This matters most when the payload itself is broken.

QuickCart now puts this information on every message:

| Header | What it is | Example | Who uses it |
|---|---|---|---|
| **Message id** | A unique ID for *this* message. It stays the same on retries | `9f1c...e2` | Duplicate detection, idempotency, DLQ replay |
| **Correlation id** | Links everything caused by one business action | `QC-20417` | Tracing, support, reconciliation (checking records match) |
| **Causation id** | The ID of the message that *caused* this one | `id of OrderPlaced` | Rebuilding the chain of events in a saga |
| **Type** | The kind of message | `quickcart.orders.OrderPlaced` | Routing, choosing a handler |
| **Schema version** | Which version of the contract | `2` | Tolerant reading, upcasting, routing |
| **Event time** | When the thing happened in the business | `2026-11-28T00:00:03Z` | Ordering, freshness targets (SLOs), analytics |
| **Source** | Which service published it | `checkout-api` | Ownership, debugging |
| **traceparent** | W3C trace context (a standard trace ID) | `00-4bf9...-01` | Tracing across services |
| **Content type** | How the data is encoded | `application/json` or `avro/binary` | Reading the data back into objects |
| **Partition / session key** | The unit that keeps order | `QC-20417` | Ordering (see [Chapter 2](#messaging-delivery)) |

> **Watch out!** Correlation ID and message ID are different. A retried send must keep the **same message ID** (so duplicates can be found) and the **same correlation ID**. A *new* message caused by this one gets a **new** message ID, the **same** correlation ID, and a causation ID that points back.

**What a consumer could have decided at 02:05 without opening the box.** With today's envelope, the bad message would carry `message-type = quickcart.orders.OrderPlaced`, correlation ID `QC-20418` and a `schema-version`. Say Checkout had raised the version to 2. A consumer that only knew v1 could have set aside every v2 message as "unknown version". This would happen before touching money.

If Checkout had forgotten to raise it, the envelope would be wrong, and only checks on the data would catch it. The envelope is only as honest as the producer that writes it.

> **Boundary check:** headers describe the message. They are not a second place for data. Keep them small and stable. Brokers limit total header size, and every bridge or SDK may change their types. Business data goes in the body.

**Edge cases and exceptions:**

- **Header types change between systems.** Service Bus keeps an integer `schema-version` as an integer. But RabbitMQ headers that come through the bridge become strings (text). A filter `schema-version = 2` does not match the text `'2'`. Convert types to one standard in the bridge, and compare carefully in filters.
- **Two IDs for one thing.** If `CorrelationId` and a `correlation-id` header both exist and differ, each tool picks a different one. Use the broker's own field where it has one. Never copy it into your own header.

### Compatibility: who can read whom

"Compatible" sounds like one idea. It is really three, and each tells you **who must upgrade first**.

| Compatibility | Plain English | Who upgrades first | Example of an allowed change |
|---|---|---|---|
| **Backward** | **New consumers can read old messages.** | Consumers first, then producers | The consumer adds an optional field with a default |
| **Forward** | **Old consumers can read new messages.** | Producers first, then consumers | The producer adds a new optional field that old readers ignore |
| **Full** | Both directions | Any order | Add or remove an **optional** field with a default |
| **None** | No promise | Everyone at once (a "big bang") | Anything. Avoid. |

Kafka and Event Hubs add a hidden problem: **time**. Messages are replayed. So "old messages" does not only mean "messages from before yesterday's deploy".

It means **every message still inside the retention window**. If you keep 30 days, your consumers must read 30 days of history. If you keep 7 years (as QuickCart's analytics archive does), your schema must remember 7 years.

**The everyday example:** a new edition of a cookbook.

- Backward compatible: the new cook can still follow the old edition's recipes.
- Forward compatible: the old cook can follow the new edition, and skip the parts about an air fryer they do not have.

Amit's change was a new edition that renamed "flour" and changed from cups to grams without saying so.

"So which of the two did I break?" asks Amit.

"Both," you say. "Old readers looked for a name that was gone. And a new reader can't find the new name in old messages."

**Amit's change, checked in each mode:**

| Mode | Removing `totalAmount`, adding `orderTotal` | The safe change: add optional `orderTotalMinor` |
|---|---|---|
| Backward | Fails if `orderTotal` is required (old messages do not have it) | Passes |
| Forward | Fails: old consumers need `totalAmount` | Passes |
| Full | Fails | Passes |
| Any mode | The euros-to-cents change passes every check if the name stays the same | |

> **Aha!** On a log that can be replayed, **retention time is a compatibility rule**. Almost nobody writes this down. QuickCart now does, in each topic's README: *"Retention 30 days → consumers must read every schema version published in the last 30 days."*

> **Boundary check:** compatibility modes compare **structure**: names, types, optional or required, defaults. They know nothing about meaning or units. A non-transitive mode checks only against the latest version. So v3 can pass against v2 and still break readers of v1 that is still in the log.

**Edge cases and exceptions:**

- **Compacted topics keep the oldest shapes forever.** A compacted Kafka topic keeps the latest record for each key. A key that was never updated keeps its v1 record, whatever the retention setting. So the compatibility window is "since the topic was created".
- **Service Bus has old messages too.** It has no replay, but scheduled messages, deferred (set aside) messages and the DLQ can hold shapes that are weeks old. A DLQ replay after a schema change tests backward compatibility when you did not plan to.

> **Mini-challenge:** Nisha's `inventory.changed` topic keeps 90 days of history. Checkout wants to make `warehouseId` required in v4. The registry is set to `BACKWARD`, and v4 passes against v3. Is it safe?
>
> <details><summary>Answer</summary>
>
> Not necessarily. `BACKWARD` checks v4 only against v3. If v1 or v2 records without `warehouseId` are still inside the 90 days, a v4 consumer that replays the topic fails on them. Use `BACKWARD_TRANSITIVE`, which checks against every saved version. Or make the field optional with a default. "Passes the registry" is only as strong as the mode you chose.
>
> </details>

### Safe changes and breaking changes

Keep this table above your desk. It is the same for every broker and every format.

| Change | Safe? | Why |
|---|---|---|
| Add an **optional** field with a default | ✅ Safe | Old consumers ignore it. New consumers use the default on old messages |
| Add a **required** field | ❌ Breaking | Old messages have no value for it |
| Remove an **optional** field | ⚠️ Only when no consumer reads it | Check, do not guess. Use usage data or contract tests, not memory |
| Remove a **required** field | ❌ Breaking | Consumers that need it break |
| **Rename** a field | ❌ Breaking | It is a remove plus an add |
| Make a type bigger (int32 → int64) | ✅ Usually safe | Values still fit |
| Make a type smaller (int64 → int32, decimal → int) | ❌ Breaking | Values do not fit or lose precision |
| Add a new **enum value** (a new choice in a fixed list) | ⚠️ Risk for old readers | Old consumers may crash on an unknown value unless they handle "unknown" |
| Change **units** (euros → cents, seconds → ms) | ❌❌ Silent and breaking | Same name, same type, different meaning |
| **Change the meaning** of a field | ❌❌ The worst one | Passes every schema check. Breaks everything quietly |

One rule covers almost every case:

> **Add optional fields. Never remove, rename or reuse.** When you really need a breaking change, publish a new version **next to** the old one. Move consumers across, then remove the old one.

In QuickCart's crisis, the right change was:

- **Add** `orderTotalMinor` (integer cents) as a new optional field.
- **Keep** `totalAmount` exactly as it was.
- Publish both for a while.
- Remove `totalAmount` once usage data shows that nobody reads it.

**The safe version of Amit's ticket, as a calendar** (times are illustrative):

| When | What changes | Who acts |
|---|---|---|
| Day 1 | Checkout publishes v2: `totalAmount` unchanged, plus `orderTotalMinor` | Checkout only. Nobody else has to do anything |
| Weeks 1–4 | Consumers that care switch to `orderTotalMinor`, one at a time | Each team, at its own speed |
| Week 5 | Contract tests and usage data show that nobody reads `totalAmount` | Checkout checks. Nobody guesses |
| After retention | Checkout stops sending `totalAmount` in v3 | Checkout, after the replay window has passed |

Four steps instead of one, and none of them can page anyone at 02:05.

> **Boundary check:** the table is about the shape of the data. A change can be safe for the shape and still break behaviour. Say you add an optional `discountAmount` and consumers ignore it. Analytics now reports too much revenue. Ask "who must **act** on this field?", not only "who would **crash**?".

**Edge cases and exceptions:**

- **Money as a JSON number.** .NET's `decimal` holds `129.99` exactly, but a JavaScript consumer reads it as a binary floating-point number (not exact). Use integer minor units, or send the amount as text, to avoid this.
- **Defaults are part of the contract.** In Avro (a compact binary format), a new field without a default is not backward compatible. A default of `0` for money brings the crisis back. Use a null union (the value may be null).

### The tolerant reader

The other half of the contract belongs to the consumer. Martin Fowler calls it the **tolerant reader**: accept a lot, and depend only on what you really use.

Think of a letter with an extra note at the end that you did not expect. A tolerant reader reads it or ignores it, but keeps the letter. An intolerant reader rejects the whole letter because "page 2 was not in the template".

A tolerant consumer:

1. **Ignores fields it does not know.** New fields do not break it.
2. **Reads only the fields it needs.** Shipping does not read the order total, so the total can change without affecting Shipping.
3. **Treats missing optional fields as "unknown", not as zero.** This hurt QuickCart. A missing `decimal` that becomes `0` is a lie. A missing `decimal?` that stays `null` is the truth.
4. **Handles unknown enum values** with a clear "Unknown" branch instead of crashing.
5. **Fails loudly on what it really needs.** If Payments cannot find an amount, it must send the message to the DLQ. It must not authorise €0.

> **Watch out!** "Tolerant" does not mean "accept anything". Be tolerant about things you *do not* use. For fields you *do* use, be strict and fail loudly. Payments was right to throw an error. Fraud scoring €0 orders without complaint was the disaster.

**The crisis again, with tolerant readers.** Loyalty and Fraud read `decimal? TotalAmount` and reject a message with no amount, like Payments. At 02:06 three DLQ alerts fire instead of one, and no customer gets zero points.

Shipping never reads the amount and carries on. The bad deploy is the same, but every failure is loud and can be recovered.

> **Boundary check:** tolerance hides change as well as surviving it. A consumer that ignores unknown fields will not notice a new `pricesIncludeTax` field that changes what the old `totalAmount` means. So a tolerant reader needs a partner: a person who reads the change log and the AsyncAPI (a file that describes your messages) differences.

**Edge cases and exceptions:**

- **Unknown enum values.** A tolerant reader maps `"Paid (pending review)"` to `Unknown`, which is good. But then it must decide what `Unknown` means for its work. For Shipping, "don't ship yet" is right. "Treat as paid" is not.
- **Ignoring upper and lower case.** With `PropertyNameCaseInsensitive`, data with both `orderId` and `OrderID` (one added by mistake) silently uses one of them. Test with real samples.

> **Mini-challenge:** Fraud scoring is now tolerant. It treats a missing amount as "unknown" and still scores the order using only the customer's history. Anjali says that is fine for Fraud. Is she right?
>
> <details><summary>Answer</summary>
>
> It depends on how Fraud's answer is used. If "low risk" lets Payments skip extra checks, scoring without an amount repeats the crisis quietly: expensive orders pass. Fraud uses the amount. So by the tolerant reader's own rule, it must fail loudly when the amount is missing. Tolerance is only for fields you do not use.
>
> </details>

### Versioning strategies

"Next time I call it `OrderPlacedV2`, and we're done," says Amit.

"And who switches V1 off?" asks Suresh. "And when?"

"Start in the first row," you say. "Most changes never need more."

| Strategy | How it works | Best for | Cost and risk |
|---|---|---|---|
| **In-place, version in a header** | One topic or queue. Only additive changes (only adding). The `schema-version` header goes up on each change. Consumers handle N and N−1 (this version and the one before) | 90%+ of changes | Only needs discipline. The default |
| **New message type** | `OrderPlaced` stays. You add `OrderPlacedV2` (or better, a new name like `OrderSubmitted`) | A real breaking change in meaning | Producers publish both for a while. Consumers move one by one |
| **Upcasting** | Consumers (or a shared library) turn old versions into the current shape when reading: V1 → V2 → V3 | Long-lived logs, event sourcing (saving every change as an event), replay | The chain of converters gets hard to look after after about three versions |
| **Parallel topics** | `orders.v1` and `orders.v2` produced side by side during a move | Breaking changes on Kafka/Event Hubs where consumers cannot handle both shapes | Double storage and a period of publishing twice. Use on purpose, never by default |

**The everyday example:** road work.

- Most changes are new paint on the same road (in place).
- A real change of route opens a new road next to the old one, with signs (new type).
- A map app that translates old directions as you drive is upcasting.
- Building a whole second motorway (parallel topics) is sometimes right, and always expensive.

> **Boundary check:** a new message type does not remove the old one by itself. Someone must track who still reads `OrderPlaced` and switch it off on a date. Without an owner, both types live forever and every producer change is made twice. For example, if only Loyalty still reads the old type, Checkout must still fill both.

### Serialisation formats

| Format | Size | Schema enforcement | Evolution support | Human-readable | Verdict |
|---|---|---|---|---|---|
| **JSON** | Large | None by default | Depends on your team's discipline | ✅ Yes, which matters at 3 AM | Fine to start, especially on Service Bus and RabbitMQ |
| **JSON + JSON Schema** | Large | Yes, with validation or a registry | Good, if rules are enforced | ✅ | The middle way most .NET teams choose |
| **Avro** | Small | **Strong**, with a registry | **Excellent**: writer and reader schemas handle the differences | ❌ Binary | The Kafka/Event Hubs default for high volume |
| **Protobuf** (Google's binary format) | Small | **Strong** | Very good: fields have numbers, never reuse a number | ❌ Binary | Best across many languages. Great for teams using gRPC |

"Avro," says Nisha. "It's small, and the registry says no before I have to."

"At 3 AM, I want to read a message with my own eyes," says Suresh. "JSON."

They're both right, on different brokers. So QuickCart has a simple rule:

- **Kafka and Event Hubs streams** (clickstream, inventory, the analytics archive): **Avro with a schema registry from day one**. Adding a registry to a live topic later is painful.
- **Service Bus and RabbitMQ commands and events**: **JSON with a clear version header**, plus a shared contracts package and contract tests. These brokers have no built-in registry.

**What it costs per message.** QuickCart's `OrderPlaced` is about 120 bytes as JSON. As Avro with a registry, the same fields take about a third of that, plus a few bytes of schema ID (illustrative).

At 300,000 orders a day the difference does not matter. At clickstream volumes, it is real money in storage and network.

> **Boundary check:** a binary format with a registry protects only producers that use the serializer (the code that turns objects into bytes). A script that writes raw bytes to the topic, or a bridge that copies messages without the schema ID, skips every check.

**Edge cases and exceptions:**

- **You cannot read Avro without the writer's schema.** You may lose the registry, or copy records to a cluster with a different registry. Then the bytes cannot be read. Back up the registry like a database.
- **Protobuf field numbers are forever.** If you reuse a deleted field's number, old data is read into the new field. Mark removed numbers `reserved`.

### Schema registries: a bouncer at the door

A schema registry is like a guard at a club door. It is a small service that stores every version of every schema. It checks new ones against a **compatibility rule** before letting them in.

With a registry, Amit's deploy would have failed **at publish time** (really, at build time in CI, the automated build and test system). The message would say something like *"field `totalAmount` removed: not backward compatible"*. It would not fail at 02:05 in fourteen consumers.

How it works:

1. The producer's serializer asks the registry: "Is this schema saved under this subject or group?"
2. If it is new, the registry compares it with earlier versions using the chosen compatibility rule.
3. If it is compatible, it gets an ID. The producer sends the **schema ID** with the message (a few bytes) instead of the whole schema.
4. The consumer reads the ID, gets the writer's schema (and keeps a copy), and matches it to its own schema.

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

- **Azure Event Hubs Schema Registry**: built into an Event Hubs namespace, with **schema groups** that each have a compatibility mode. Avro is the main supported format (check the docs for the current list of formats and modes). It works with Event Hubs and its Kafka endpoint. You can use it from anywhere with Entra ID login.
- **Confluent Schema Registry**: the standard in the Kafka world. It comes with Confluent Cloud on Azure, or you can run it yourself next to Kafka on AKS. It has many modes: `BACKWARD`, `FORWARD`, `FULL`, and their `_TRANSITIVE` versions, which check against *all* earlier versions, not only the latest.

> **Boundary check:** the registry checks the shape, not your intention. It would have rejected the rename. It would have accepted a version that kept `totalAmount` but silently changed it to cents. You still need contract tests with real values, and a person to review changes in meaning.

**Edge cases and exceptions:**

- **The registry is down.** Producers that saved their schema ID keep sending. A new schema cannot register. A consumer that sees an ID it has not saved cannot read it. Cache (keep copies) strongly, and treat the registry as a production service with its own alert.
- **Schema IDs belong to one registry.** You may move to a new registry, or from Confluent to Event Hubs Schema Registry. Then old records carry IDs that the new one does not know. For example, ID 17 is `OrderPlaced` in the old registry, and nothing at all in the new one. Plan it like a broker migration.

> **Aha!** The best place for the registry check is **not** production. It is the **CI pipeline**. Turn off automatic registration in production producers. Let a CI step register (or test) the schema. Then a broken schema fails a pull request, not a Black Friday.

> **Mini-challenge:** Checkout wants to change `inventory.changed` from `FULL_TRANSITIVE` to `NONE` "just for this one release" to ship an urgent change. What do you say?
>
> <details><summary>Answer</summary>
>
> First ask what the change is and who reads the topic. If it really is breaking, `NONE` lets it in. Then every consumer that replays the retention window meets both shapes with no promise. Safer choices are a new optional field, a new type, or a parallel topic. If someone changes the mode anyway, it needs an owner, a written reason and a date to change it back. "Just this once" settings tend to stay.
>
> </details>

### CloudEvents and AsyncAPI: shared vocabulary

Two open standards mean you do not have to invent your own:

- **CloudEvents** (a CNCF standard) defines a **shared envelope**: `id`, `source`, `type`, `specversion`, `time`, `datacontenttype`, `subject`, and `data` for the payload. It has rules for HTTP, AMQP (Service Bus), Kafka and MQTT, so the same envelope fits each broker's headers. **Azure Event Grid uses CloudEvents natively**, and **Dapr wraps every pub/sub message in a CloudEvent by default** (that is the "envelope surprise" from [Chapter 9](#messaging-dapr-keda)).
- **AsyncAPI** is "OpenAPI for messages" (OpenAPI describes web APIs). A YAML file describes channels (topics and queues), operations (send/receive) and message schemas. You can make documentation and check examples from it. Most important, you can **see who publishes and who subscribes to what**. For example, before the next change, Amit opens the file and sees fourteen names. At 02:30, nobody could answer that question.

> **Boundary check:** an AsyncAPI file is a map, not the real land. It is only true if every consumer adds itself. A CI check that fails when a service subscribes without a matching `receive` entry keeps it true. CloudEvents standardises the envelope, not the data. Two `OrderPlaced` CloudEvents can still disagree about what `totalAmount` means.

### Testing a system you can't see

Message-based systems fail in the gaps **between** services: duplicates, wrong order, a consumer that dies in the middle of a message, a poison message, a slow dependency. Normal unit tests do not see those gaps. QuickCart uses this ladder of tests:

**The everyday example:** a fire drill. Nobody tests a fire alarm by reading its manual. You start the alarm, time how long people take to leave, and count who is missing. Chaos and operational tests are the drill. Unit tests are the manual.

| Level | What it proves | Tools |
|---|---|---|
| **Handler unit tests** | Business logic for one message, with a fake broker | xUnit, NSubstitute |
| **Contract tests** | Producer and consumers agree on the shape | Pact message pacts, schema registry compatibility checks |
| **Integration tests with a real broker** | Turning data to bytes and back, headers, settle behaviour, DLQ routing | Testcontainers (real services in Docker for tests; Kafka, RabbitMQ), the Service Bus emulator or a real dev namespace |
| **Idempotency tests** | Delivering the same message twice has one effect | A test that publishes twice and checks for one result |
| **Ordering tests** | Order per key stays correct with parallel work | Sequence numbers per key, checked in the consumer |
| **Chaos tests** (break things on purpose) | Kill a consumer in the middle of a message. Kill a broker. Slow a dependency to 30s | Testcontainers pause/stop, Azure Chaos Studio, toxiproxy |
| **Load and soak tests** (heavy load; long runs) | Peak × 2 for an hour. 24–72 hours at medium load | Azure Load Testing |
| **End-to-end tests** | One business action goes through all services | A correlation ID you can follow and check |
| **Operational tests** | The runbook works, the DLQ alert fires, replay works | Game days (practice incidents), failover drills |

> **Aha!** **If no test delivers the same message twice, your system is not idempotent.** Nobody finds a broken idempotency check by chance. They find it in a refund report.

**Which test would have caught which part of the crisis:**

| Crisis symptom | The test that catches it, and when |
|---|---|
| Payments authorising €0 | A handler unit test "missing amount is dead-lettered" (section 7), at build time |
| Loyalty and Fraud silently wrong | Consumer-driven contract tests (each reader writes what it expects): Checkout's build fails on "expects `totalAmount`" |
| 14 unknown consumers | The AsyncAPI catalogue (list), at review time |
| Euros to cents, same name | Nothing automatic. A contract test with **real values** (129.99 against 12999) gets closest |

> **Boundary check:** tests prove only what you thought to test. They do not find the reader nobody mentioned. Use them together with production signals: a fake test order that runs all the time (canary), and DLQ alerts on every subscription.

**Edge cases and exceptions:**

- **"Eventually" checks that wait too long.** A 20-second wait hides a consumer that takes 18 seconds. Check the time taken too, or the test passes while the system slows down.
- **Emulators leave things out.** A feature that the emulator does not support (sessions, transactions) may pass quietly or fail differently. Run those tests against a real namespace.

> **Mini-challenge:** Anjali wants one test that would have caught the crisis before release, and she can afford only one this sprint. Which do you choose?
>
> <details><summary>Answer</summary>
>
> Consumer-driven contract tests between Checkout and its consumers. They fail Checkout's build when the pull request is made. They name the consumer that would break ("loyalty-service expects `totalAmount`"). They grow to all fourteen as each team adds its pact (written expectation). A unit test in Payments only protects Payments. A registry needs a format change first.
>
> </details>

### Migrating between brokers: never migrate messages

Now the second half of Meera's request. The first idea is to "copy the queue over". Don't. Brokers use different message formats, IDs do not survive, order breaks, and you cannot undo a copy.

The rule for every case:

> **Never migrate messages. Migrate producers and consumers.** Run both brokers, move traffic step by step, and let the old one empty.

**The everyday example:** moving house without a van. You do not carry the post across. You set up mail forwarding (the bridge), live in both houses for a while, and move one room at a time. You give back the old keys only when nothing has arrived there for a month.

There are four phases. You can undo each one in **under 15 minutes**:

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

**Bridge versus dual publish.** In Phase 1 there are two ways to get messages into the new broker:

| | **Bridge** | **Dual publish** |
|---|---|---|
| How | A separate process reads from the old broker and writes to the new one | Producers write to both brokers |
| Producer changes | **None** | Every producer changes |
| Consistency | Old and new have the same messages, with a small delay | Two writes, and one can fail: the dual-write problem from [Chapter 3](#messaging-outbox) again |
| Rollback | Turn the bridge off | Deploy every producer again |
| Duplicates | Yes (bridge retries). Consumers must be idempotent | Yes, and harder to understand |
| Verdict | **Use this** | Only with an outbox feeding both, and even then the bridge is better |

**Shadow mode** means the new consumers do all the work (read, check, calculate) but **write nothing** that matters. They record what they *would* have done. For example, the new label worker writes "I would print a label for Berlin", and prints nothing. A comparison job checks this against what the old system really did. The differences are the whole point: each one is a bug you did not release.

**Switch over by message type, least important first.** Not by service, and not all at once. When you split one type by percentage, split **by key** (order ID), not randomly per message. If not, two messages for one order could go through different brokers and arrive in the wrong order.

> **Boundary check:** a bridge goes one way only. Replies, confirmations and anything that flows back from consumers to producers need their own path. Request/reply over RabbitMQ (`ReplyTo`) has no direct match on Service Bus through a simple bridge. List the backward flows before Phase 1.

**Edge cases and exceptions:**

- **Raising the percentage moves keys.** Say a type goes from 5% to 50%. Shipments in buckets 5 to 49 then move from RabbitMQ to Service Bus in the middle of their life. Their next message can pass one that is still waiting on RabbitMQ. Raise percentages at a quiet time. Or keep a key on its old path until its waiting messages are done.
- **Cost doubles for a while.** Two brokers, a bridge and shadow consumers run together for months. Plan the budget, and set the date for Phase 3 at the start.

> **Watch out!** Phase 3 has no way back. Do not start it until the new system has passed **a full business cycle**: a month-end, a peak day and at least one real incident.

## How Service Bus, Kafka and RabbitMQ handle it

Each product handles schemas and versions its own way. Moving between them has its own traps.

### Schemas and versions per broker

| | **Azure Service Bus** | **Kafka / Event Hubs** | **RabbitMQ** |
|---|---|---|---|
| Where the message facts live | Broker properties (`MessageId`, `CorrelationId`, `Subject`, `ContentType`) + `ApplicationProperties` | Record headers + key | `BasicProperties` (`MessageId`, `CorrelationId`, `Type`, `ContentType`) + `Headers` |
| Schema registry | None built in. Use JSON + version header + contract tests (or add Avro + Event Hubs Schema Registry if you must) | **Yes**: Event Hubs Schema Registry or Confluent Schema Registry | None built in |
| How far back you can replay | Not at all: completed means deleted. Old shapes live only in the backlog and DLQ | **The whole retention window**, possibly years with Capture or tiered storage (older data kept in cheap storage) | Not for classic and quorum queues. **Streams** can replay |
| What "old messages" means | The current backlog, the DLQ and scheduled messages | Everything within retention | The current backlog and the DLX queues |
| Routing on message facts | SQL and correlation filters on properties, so **version can be a filter** | No routing in the broker. Consumers filter | Headers exchange and routing keys |
| CloudEvents format | AMQP binding (`cloudEvents_` property prefix; older versions used `cloudEvents:`) | Kafka binding (`ce_` header prefix) | AMQP binding |
| Local testing | Service Bus emulator (check its listed missing features) or a cheap dev namespace | Testcontainers Kafka. Event Hubs emulator (check status) | Testcontainers RabbitMQ, one Docker command |

What this means in practice:

- **Service Bus** helps you in one way and hurts you in another. Completed messages are gone, so a schema mistake only affects the backlog, the DLQ and messages scheduled for later. But there is no registry to stop the mistake, so **contract tests are your registry**. A useful trick: SQL filters can read application properties, so you can send `schema-version = 3` to a new subscription during a change.
- **Kafka and Event Hubs** remember everything. That is their great strength ([Chapter 5](#messaging-kafka)) and their schema problem. A bad message stays in the log until retention deletes it, and every replay hits it again. A registry is almost required. Use `BACKWARD_TRANSITIVE` (or `FULL_TRANSITIVE`) on topics with long retention. Then a new schema is checked against *every* version still in the log, not only the latest.
- **RabbitMQ** has the richest routing, which helps migrations (you can add an extra queue to copy traffic without changing producers). But it has no registry. Also, **messages with no matching queue are silently dropped** unless you publish with `mandatory` or use an alternate exchange. A renamed routing key is as dangerous as a renamed field.

> **Mini-challenge:** Payments needs v3 of `OrderPlaced`, but four other consumers cannot upgrade until next month. Everything is on Service Bus. How do you run both without a new topic?
>
> <details><summary>Answer</summary>
>
> Publish both versions for a while, each marked with its `schema-version`. Give each consumer's subscription a SQL filter on that property. Payments' subscription takes `schema-version = 3`. The others take `schema-version = 2`. When each consumer upgrades, change its filter. Remember to delete `$Default` on every filtered subscription, or it gets both versions.
>
> </details>

### Migration traps per broker pair

"I know every exchange in our cluster," says Arjun, NorthStar's platform engineer. "Isn't it a one-to-one move?"

"What you know isn't the danger," you say. "It's what nobody wrote down." Find your pair in the left column:

| From → To | The trap |
|---|---|
| **RabbitMQ → Service Bus** (QuickCart's case) | Each exchange becomes a topic. Each binding becomes a **subscription with a filter**. Remember to **delete `$Default`** on filtered subscriptions (incident A2 from [Chapter 4](#messaging-service-bus)). A message that matches **no** subscription is not stored anywhere, the same silent drop as an unrouted Rabbit message. So add an audit subscription. Dead-letter exchanges become the built-in DLQ. TTL retry loops become `ScheduledEnqueueTime` or abandon with delivery count. |
| **RabbitMQ → Kafka** | Kafka has no routing. Each binding becomes a separate topic or filtering in the consumer. Usually the **biggest** piece of work. Map it before writing code. |
| **Kafka → Service Bus** | You lose replay. If anything depends on it, even one runbook step, keep Event Hubs as well. |
| **Service Bus → RabbitMQ** | You lose sessions, scheduling, duplicate detection and the automatic DLQ. You must rebuild each one (consistent-hash exchange, delayed-message plugin, your own store of seen IDs, dead-letter exchanges). |
| **Any → any** | The **unit that keeps order** is different. Write it down for both systems and check they match. |
| **Classic → quorum queues** (RabbitMQ) | Not a change of broker, but the same care: you cannot convert a queue in place. Create a new one and empty the old one with a shovel (a RabbitMQ tool that moves messages). |
| **SQL table as a queue → anything** | The table has no message IDs (make fixed ones from the row key). Order was hidden (`ORDER BY id`). Someone reads the table for reports and nobody mentioned it. |

> **Why move to Service Bus, and not keep RabbitMQ?** NorthStar's cluster depends on one person who really knows it. In Service Bus, Azure looks after the servers, and the dead-letter queue, sessions and scheduled messages are built in. RabbitMQ has the richer routing, and the table shows what a move costs. **I'd change when** the messages must stay on site without internet, or the system must run on another cloud too. [Duel in detail](#why-messaging/h-service-bus-or-rabbitmq)

> **Real-world scenario:** NorthStar used a topic exchange with routing keys like `shipment.eu.label.requested`. On Service Bus this becomes one `shipments` topic. The Rabbit routing key is copied into a `routing-key` application property. Subscriptions filter with `[routing-key] LIKE 'shipment.eu.%'`. The routing is the same, done in a different way.

> **Boundary check:** this table lists what the brokers do differently, not what your code silently depends on. NorthStar's consumers turned out to depend on RabbitMQ's 30-second TTL retry timing (shadow bug 3 below) and on header byte arrays (bug 1). Only shadow mode finds this kind of hidden link.

## The Azure and C# implementation

You build shared contracts, tolerant readers, registry checks and tests. Then you migrate from RabbitMQ to Service Bus.

> [!TIP]
> Don't move messages between brokers. Move producers and consumers, and keep a way back.

### Azure architecture at a glance

The contract is checked before a message leaves: by the CI pipeline and by the registry. NorthStar joins through the bridge. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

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

All code here is **the general shape only. Check names against the package versions you install.** Packages used: `Azure.Messaging.ServiceBus`, `Azure.Identity`, `Confluent.Kafka`, `Confluent.SchemaRegistry.Serdes.Avro`, `Azure.Data.SchemaRegistry`, `Microsoft.Azure.Data.SchemaRegistry.ApacheAvro`, `RabbitMQ.Client` (v7, async API), `Testcontainers.Kafka`, `Testcontainers.RabbitMq`, `xunit`.

### 1. A shared contracts package

**The steps in plain English:**

1. Put every message type, header name and version number in **one NuGet package** (a .NET code library) owned by the sending team.
2. Define the envelope once, so every publisher writes the same information.
3. New fields are **nullable** (`decimal?`, `string?`), so a missing value stays "unknown" and does not become `0` or `""`.
4. Never delete a property from a published version. Mark it `[Obsolete]` and stop reading it.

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

> **Watch out!** In .NET 7 and later, System.Text.Json **enforces** C#'s `required` keyword when reading data. If you add `required` to a *new* property, every old message without it breaks. Use `required` only on fields that have existed since version 1 and always will.

**Edge cases and exceptions:**

- **Different versions are normal.** Fulfilment may run contracts 2.3 while Checkout publishes 2.5. That is fine if every change in between only added things. A package release that removes a type or a property breaks everyone still on it.
- **The package can lock deploys.** If a new package version forces consumers to upgrade before they can build, you have tied every team's release to the producer. Consumers should be able to stay on an old version as long as they like.

### 2. Publishing with the version in a header

**The steps in plain English:**

1. Turn the data into JSON bytes (serialise).
2. Set the broker's own ID and correlation fields.
3. Put the **type and version in headers**, not only in the body. Then consumers can route and reject without reading the body.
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

On Kafka, the same information goes into record headers. On RabbitMQ, it goes into `BasicProperties`:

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

**The steps in plain English:**

1. Read the **type** and **version** headers first. Do not touch the body yet.
2. If you do not handle the type, complete the message and move on (or do not subscribe to it at all).
3. If the version is **newer** than you know, try to read it tolerantly (added fields are fine). If it is **older**, upcast it.
4. Read the data with options that **ignore unknown fields**.
5. Check only the fields **you use**. If one is missing, dead-letter with a clear reason. Never invent a default for money.

Payments follows those steps like this:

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

> **Aha!** See what this handler does with the crisis message. `totalAmount` is missing and `orderTotal` is unknown, so `amountMinor` is `null`. So the message is **dead-lettered with a reason that names the problem**. It is loud, clear and recoverable. Compare that with Fraud scoring €0 without any sign.

**Edge cases and exceptions:**

- **Minor units are not always cents.** `major * 100m` is right for EUR and USD. But the yen has no minor unit, and some currencies have three decimal places. When QuickCart sells in APAC (Asia-Pacific), the multiplier must come from the currency (ISO 4217 exponent), not a fixed number.
- **Rounding mode.** By default, `Math.Round` uses banker's rounding (a half goes to the nearest even number). So a value like 0.125 in major units may round differently from what finance expects. Choose `MidpointRounding.AwayFromZero`, or whatever finance says, and test it.

### 4. An upcaster chain

**The steps in plain English:**

1. Write one small function for each version step: V1 → V2, V2 → V3.
2. Run them in order until the message reaches the current version.
3. Keep upcasters **pure** (no reading or writing outside) and **tested with real stored examples** of each old version.
4. When the chain passes three steps, plan to publish again or compact (keep only the latest per key), so you can drop the oldest versions.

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

Test it with **saved real messages**, not ones typed by hand. QuickCart keeps a `samples/` folder with one real message (personal data removed) per version per type. Every upcaster test reads from it.

> **Boundary check:** upcasting works only when the old version has enough information to build the new one. If v3 needs a field that v1 never had (a warehouse ID), the upcaster can only put "unknown". The consumer must handle that honestly and not invent a value.

### 5. A schema-registry-validated producer

For the Kafka-compatible streams, QuickCart uses Avro with a registry. There are two kinds, depending on where the topic is.

**The steps in plain English:**

1. Generate C# types from the `.avsc` schema file. This file is the main source of truth, kept in the contracts repo (code store).
2. In **CI**, check the schema against the registry's compatibility rule. Fail the build if it does not fit.
3. In **production**, producers **do not register schemas automatically**. They only use schemas that CI already registered.
4. The serializer sends the schema ID with each message. Consumers look it up.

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

The CI check, the part that would have stopped the crisis:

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

If you use CloudEvents, the AMQP binding (the rule for mapping) puts the envelope into Service Bus application properties with a `cloudEvents_` prefix. Older versions used `cloudEvents:`, so check which one your SDK writes and your consumers read. The Kafka binding uses `ce_` headers. In C#, the `CloudNative.CloudEvents` packages build and read the envelope:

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

This is the AsyncAPI file that answers "who reads `OrderPlaced`?". It sits next to the contracts and is reviewed with every change:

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

**Handler unit test.** Fast, with no broker. Prove the money rule:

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

**Idempotency test with a real Kafka.** Deliver twice, check once:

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

**Ordering test.** The producer adds a sequence number per key, and the consumer checks that it goes up. This check would have caught incident K10 (adding partitions broke order) in minutes, not through customer complaints:

```csharp
// In the consumer, in every environment:
if (!_lastSeq.TryGetValue(key, out var last) || seq == last + 1) _lastSeq[key] = seq;
else _metrics.OutOfOrder.Add(1, new KeyValuePair<string, object?>("topic", topic));   // alert on > 0
```

**Integration test with RabbitMQ and the DLX.** Prove that a poison message goes to the dead-letter queue and does not loop (incident R3):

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

**Service Bus.** Use the **Service Bus emulator** (a container; check its current status and listed limits, because teams have found gaps around features like sessions and transactions). Or use a cheap **dev namespace** for features the emulator does not cover. QuickCart runs session and transaction tests against a real Standard namespace in a nightly pipeline.

**Consumer-driven contract test.** Each consumer publishes a "pact" that describes the message it expects. The producer's build checks that it can still make a message that fits every pact. In PactNet (general shape only, check the current API):

```csharp
// Consumer side (Loyalty): "I need orderId, currency and some amount".
var pact = Pact.V4("loyalty-service", "checkout-api", new PactConfig()).WithMessageInteractions();
await pact.ExpectsToReceive("an OrderPlaced event")
          .WithJsonContent(new { orderId = Match.Type("QC-1"), currency = Match.Type("EUR"),
                                 totalAmount = Match.Decimal(129.99m) })
          .VerifyAsync<OrderPlaced>(async message => await loyaltyHandler.HandleAsync(message));

// Producer side (Checkout) verifies every consumer's pact in CI.
// Amit's rename would have failed HERE, with "loyalty-service expects totalAmount".
```

**Chaos test.** Kill a consumer in the middle of a message. Prove that the message is delivered again and the duplicate is handled:

1. Start the consumer with a handler that does half its work and then sleeps 10 seconds.
2. Publish one message. Wait 2 seconds. **Stop the container** (`await _consumerContainer.StopAsync()`).
3. Start a new consumer.
4. Check: the message was processed, the effect happened **once**, and the delivery count is 2.

Then do the slow-dependency test, which finds more bugs than all the others. Make PayGate's fake answer after **30 seconds**. Do Service Bus locks expire? Does the Kafka group rebalance? Is anyone charged twice?

**Load test.** Azure Load Testing runs JMeter or Locust scripts against the web entry points (checkout, inventory APIs). Watch **end-to-end delay percentiles and lag stability**, not average speed. QuickCart's standard is **peak × 2 for one hour**, then a **24-hour soak** (long run) at normal load.

The soak finds connection leaks, slowly growing memory and expiring certificates.

**End-to-end test with a correlation ID.** Place a fake order with a known correlation ID in staging (the test environment). Then ask each later system, with a time limit, "Does Shipping have a label for `QC-SYN-…`?".

The same fake order runs **every 5 minutes in production** as a canary (early warning). It is the first thing to fail when a contract breaks.

### 8. The NorthStar migration: RabbitMQ to Service Bus

Now the second half of Meera's request, told the way it really happened.

#### Phase 0: prepare (weeks 1–2)

Every migration should start here: **measure the old system** and **make the new one safe for duplicates**.

- **Baseline** (the normal numbers before change). NorthStar's current failure rate: 0.4% of label requests are retried at least once. 37 messages a week reach the dead-letter exchange. Average queue delay is 1.8 seconds. Without these numbers, nobody can say later if the new system is better or worse.
- **Message IDs everywhere.** A third of NorthStar's publishers did not set `MessageId`. Now they do. (The bridge can make a backup ID from a hash (fingerprint) of the body. But two really identical messages, such as two equal label requests, would be wrongly merged. So it is only a safety net.)
- **Idempotent consumers.** Every new Service Bus consumer has an inbox table (a list of processed messages; see [Chapter 3](#messaging-outbox)). The double-delivery test passes for each.
- **Layout as code.** The Service Bus topics, subscriptions and filters are in Bicep (Azure's setup language). `$Default` is removed on every filtered subscription, and an `audit` subscription keeps everything for 7 days.
- **Feature mapping.** A table of every RabbitMQ feature NorthStar used and its Service Bus match:

| NorthStar uses (RabbitMQ) | Becomes (Service Bus) |
|---|---|
| Topic exchange `shipments` + routing keys | Topic `shipments` + `routing-key` property + SQL filter subscriptions |
| Fanout exchange `shipment-events` | Topic with unfiltered subscriptions (here `$Default` is exactly what you want) |
| Quorum queues | Premium namespace (durable, zone-redundant) |
| Dead-letter exchange + `shipments.parked` | Built-in DLQ per subscription, `MaxDeliveryCount = 5` |
| TTL retry queue (wait 30s, then back) | Abandon with backoff, using `ScheduledEnqueueTime` on a resend, or let delivery count and lock expiry retry |
| Consistent-hash exchange for order per warehouse | **Sessions**, `SessionId = warehouseId` |
| Publisher confirms | `SendMessageAsync` finishes only when the broker has the message |
| `mandatory` + basic.return | No match: add the audit subscription and an alert on "matched no subscription" using counts |

#### Phase 1: bridge and shadow (weeks 3–6)

The bridge **copies and never moves**. On RabbitMQ this is easy. You connect a **new queue** (`bridge.shipments`) to the same exchange with `#` (all routing keys). The old queues and consumers do not change. RabbitMQ delivers a copy to the bridge queue, and the bridge forwards it.

**The bridge steps in plain English:**

1. Read from `bridge.shipments` with **manual acks** and a sensible prefetch.
2. For each message, build a Service Bus message with the **same body**, the **same `MessageId`** and `CorrelationId`, and every header copied (turn Rabbit's byte arrays into text).
3. Copy the routing key into a `routing-key` property, so subscriptions can filter.
4. Send to Service Bus. **Only after the send works**, ack the Rabbit message.
5. If the send fails for a short-term reason, `nack` with requeue. The next try has the same `MessageId`, and **Service Bus duplicate detection** removes any double send. If the message itself is broken, `nack` without requeue, so it goes to the bridge's own DLX.
6. Send metrics: copied per routing key, failures, and lag of `bridge.shipments`.

Here is one message crossing the bridge, with both failure paths:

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

- **A long Service Bus outage becomes a fast loop.** Short-term failures `nack` with requeue, and RabbitMQ delivers again at once. So the bridge runs at full speed against a broker that is down. Add a short delay or a circuit breaker before requeueing.
- **Shutdown in the middle of a message.** When the bridge stops, the cancelled send throws `OperationCanceledException`. The handler lets the channel close without an ack. So the message is delivered again later, and is not dead-lettered to `bridge.dlx`.

> **Watch out!** Duplicate detection only remembers IDs for the **detection window** you set on the topic. Set it longer than your worst realistic bridge outage. If the bridge is down longer than the window, it can create real duplicates when it catches up. Your idempotent consumers are the real safety net. Duplicate detection is the first defence.

**Shadow consumers.** The new Service Bus consumers for label requests run all the logic. They call the carrier's (delivery company's) label API in **sandbox mode** (a test mode), build the label, and write `(MessageId, ResultHash, CarrierRef)` into a `shadow_results` table.

They print nothing and do not update any shipment. Every hour, a comparison job matches `shadow_results` with the old system's results.

**Week 4's differences:** 0.3% of messages differ. Three bugs, all found before going live:

1. A Rabbit header `priority` arrived as a byte array, and the new consumer read it as `0`. (The bridge now converts byte arrays. The consumer now checks the value.)
2. NorthStar's old consumer removed extra spaces from postcodes without saying so. The new one did not. The carrier sandbox rejected them.
3. A TTL retry loop in the old system retried label requests after exactly 30 seconds. The new system retried at once and hit the carrier's rate limit.

**Exit rule:** **99.9% match over one full week, with every difference explained.** "Mostly matching" is not a rule. A difference you cannot explain is a bug you are about to release.

> **Boundary check:** shadow mode compares results, not the effects you turned off. The new consumers call the carrier in sandbox mode, so rate limits, delay and real failures only show up in Phase 2. Treat the first 5% step as the real test of the dependency.

#### Phase 2: cut over (weeks 7–12)

The producers get a feature flag (on/off setting) **per message type**, served from Azure App Configuration. The split is **by key** (shipment ID), so all messages about one shipment take the same path:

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

Order of switching, least important first:

| Order | Message type | Why here |
|---|---|---|
| 1 | Shipment notifications (email/SMS) | Smallest damage if it fails. A late email can be fixed |
| 2 | Warehouse analytics events | No effect on customers at all |
| 3 | Label requests | Already correct after a short delay. The carrier API is idempotent by reference |
| 4 | Stock movements | Can be checked against the warehouse count |
| 5 | **Customs and payment-on-delivery** | **Last. Money and law.** |

Each type goes **5% for two days → 50% for three days → 100% for one week**. The next type starts its 5% step when the one before reaches 100%. So the types overlap. All five are at 100% in about five weeks, inside the six-week phase (5 days × 4 staggered starts + 12 days for the last type).

Between steps, someone reads the **verification report** (checks that both sides match):

- **Counts.** Messages per type per hour: Rabbit publishes (from bridge/producer metrics) against Service Bus `IncomingMessages` per queue or topic. They must match, except for messages still on the way.
- **ID checksums.** Each hour, both sides write the sorted list of message IDs they handled. A job compares a hash of each list. If they differ, it finds the exact IDs that differ.
- **Business checks.** Labels printed against shipments packed, per warehouse per day.
- **Delay and DLQ.** End-to-end p99 and DLQ depth must be no worse than the Phase 0 baseline.

> **Mini-challenge:** label requests are 50% on Service Bus. The carrier's sandbox and production APIs then behave differently, and 3% of new labels fail. Suresh sets the flag back to 0%. What happens to label requests already waiting in the Service Bus subscription?
>
> <details><summary>Answer</summary>
>
> The Service Bus consumers still process them, because they keep running. The flag only changes where **new** messages go. That is why going back takes 30 seconds and loses nothing. It is also why the Service Bus consumers must stay deployed during a rollback. The failing ones are dead-lettered, and replayed when the carrier connection is fixed.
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
2. Let the old consumers empty their queues **to zero**.
3. Keep the Rabbit cluster **read-only for 30 days** as the way back.
4. Shut it down.
5. **Delete the bridge, the flags, the shadow code and the comparison job.** Temporary migration code that stays becomes permanent. In two years, nobody will remember if something depends on it.

> **Boundary check:** "emptied to zero" covers queues, not everything else in RabbitMQ. It does not cover the parking queues, any stream, or retries waiting in TTL queues. It does not cover readers like the finance shovel. Check each one before you call the cluster empty.

#### Rollback at every step

| Phase | Rollback | Time |
|---|---|---|
| 1 | Turn off the bridge. Nothing else changes | about 1 minute |
| 2 | Set the flag for that message type back to 0% | **about 30 seconds** |
| 3 | Turn Rabbit publishing on again. Old consumers restart | about 15 minutes |
| After 3 | No way back. That is why you wait a full business cycle | none |

> **Aha!** See what made the 30-second rollback possible. The old consumers were **still running** all through Phase 2. If you switch off the old path on day one, it is not a migration. It is a sudden switch with extra steps.

### Production guardrails

"Which of these lets me sleep?" asks Suresh.

"The fake test order," you say. "When a contract breaks, it's the first thing to fail. Not Geeta's order."

- [ ] Every message type, header name and version is in **one contracts package** (or schema repo) owned by the producer.
- [ ] **Type and version in headers**, not only in the body.
- [ ] Only **added, optional** changes in place. Renames, removals, unit changes and meaning changes need a **new type or version** and a migration plan.
- [ ] New fields are **nullable**. Money and quantities **never default to zero**.
- [ ] No `required` keyword on fields added after version 1.
- [ ] Consumers are **tolerant readers**: they ignore unknown fields, handle unknown enum values, and fail loudly only on what they use.
- [ ] Kafka/Event Hubs topics use **Avro or Protobuf with a registry**, `*_TRANSITIVE` compatibility on long-retention topics, and **auto-registration off** in production.
- [ ] A **CI gate** (automatic check) checks schema compatibility and every consumer's contract.
- [ ] An **AsyncAPI** (or similar) list shows who produces and who consumes every message.
- [ ] Each topic documents its **retention as a compatibility window**.
- [ ] Tests exist for **duplicates, order, poison messages, a consumer dying mid-message and a 30-second dependency**.
- [ ] A **fake test order** (canary) runs in production every few minutes.
- [ ] Migrations:
  - idempotent consumers and message IDs **before** the bridge;
  - the bridge **copies**;
  - shadow until **99.9% match with every difference explained**;
  - cut over **by type, by key**;
  - rollback under 15 minutes;
  - retire only after a **full business cycle**;
  - delete the temporary code.

## Hands-on lab

In the first lab, nothing turns red, and that's the problem. Look at the amount.

**Lab 1: break a consumer with a rename, then make it tolerant (30 minutes).**

1. Start RabbitMQ: `docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management`.
2. Write a small .NET consumer that reads `{"orderId":"QC-1","totalAmount":129.99}` into a record with `decimal TotalAmount`.
3. Publish `{"orderId":"QC-2","orderTotal":12999}` from the management UI.
4. **See:** no error. `TotalAmount` is `0`. That is the silent failure.
5. Change the property to `decimal?`. Add the "fail loudly on missing money" check, and `requeue: false` with a dead-letter exchange.
6. **See:** the message now lands in the dead-letter queue with an `x-death` header. It is loud and recoverable.

**Lab 2: the double-delivery test (20 minutes).** Use the `Testcontainers.Kafka` test from section 7. Remove the idempotency check from the consumer and watch the test fail. Put it back. That failing test is the whole reason the check exists.

**Lab 3: a small bridge (45 minutes).** Connect a second queue to a Rabbit exchange. Forward to a Service Bus dev namespace (or the emulator) with the same `MessageId`. Kill the bridge in the middle and restart it. Check with the Service Bus Explorer in the portal that duplicate detection removed the resends.

> **Mini-challenge:** design the change that Amit *should* have shipped. Write the v2 contract, the upcaster, the consumer change for Payments, and the order in which the fourteen teams deploy. Then decide: does Analytics need a parallel topic, or is adding a field enough?

## Production war stories

Three times, somebody has a good reason to feel safe. Three times, there is a reader that nobody thought of.

> **Production war story: the enum that became free text.** A team changed `OrderStatus` from an enum (`Placed`, `Paid`, `Shipped`) to a free-text string. The aim was to let a new market add `"Paid (pending review)"`. JSON Schema said it was still a string, so every check passed. Six consumers compared it with `"Paid"` exactly. Orders in the new market were never shipped. **Lesson:** a change of meaning can pass a schema check. Contract tests with real values caught the next one. So did a rule that enums only get new values through a reviewed change.

> **Production war story: the reader nobody mentioned.** During NorthStar's Phase 3, the old RabbitMQ cluster was switched off a week early "because everything is on Service Bus now". A finance month-end job had been reading a `stats` queue with a shovel into a spreadsheet macro. The month-end reports came out blank. **Lesson:** find every reader before you retire anything. There is always one nobody mentioned. The 30-day read-only period exists for this.

> **Production war story: the upcaster that was deleted too soon.** Nisha's team removed an upcaster for `InventoryChanged` v1 because "nothing publishes v1 any more". Three weeks later, a new forecasting service created a consumer group and read the topic from the start of its 90-day retention. It crashed on the first v1 record. **Lesson:** "nothing publishes v1" is the wrong test. "No v1 record exists inside retention" is the right one. Remove upcasters by **date**, after the retention time has passed.

## Interview corner

Suresh asks the second question with a friendly face: "It's only a new name. That's safe, isn't it?"

Don't nod. Say your answers aloud, with one example from your own work, and then compare.

**Q: What is the difference between backward and forward compatibility?**
Backward means new consumers can read old messages (upgrade consumers first). Forward means old consumers can read new messages (upgrade producers first). Full means both. On a log that can be replayed, "old messages" means everything inside retention. More in the [production interview bank](#messaging-interview-production).

**Q: Is renaming a field a safe change?**
No. A rename is a remove plus an add. Add the new field, keep the old one, move readers across, then remove the old one when usage shows nobody reads it.

**Q: Why put the schema version in a header rather than the body?**
So a consumer can route or reject a message without reading the body. This matters most when the version is the reason it cannot read the body.

**Q: How would you migrate from RabbitMQ to Service Bus?**
Never move messages. Move producers and consumers.

1. Prepare: idempotency, message IDs, baseline.
2. Bridge and shadow until results match.
3. Cut over per message type, by key, with feature flags.
4. Retire after a full business cycle.

Every step can be undone in under 15 minutes. The full answer with follow-ups is in the [principal interview bank](#messaging-interview-principal).

**Q: How do you test that a consumer is idempotent?**
In an integration test against a real broker, deliver the same message twice. Check that the effect happened once. If that test does not exist, you cannot say the consumer is idempotent. See the [foundational interview bank](#messaging-interview-foundational) for the basics.

## Check your understanding

1. Why is a rename two changes, and why was Amit's deploy really three?

<details><summary>Answer</summary>

A rename removes the old field and adds a new one. Amit also changed the unit from major to minor units. That is a change of meaning, which no schema check can see.

</details>

2. Payments threw an error. Loyalty gave 0 points. Which failure was better, and why?

<details><summary>Answer</summary>

Payments. It failed loudly into a DLQ, so the messages could be recovered. Loyalty and Fraud were silently wrong, which cost money and manual clean-up.

</details>

3. A Kafka topic keeps 30 days. What does that mean for consumers' compatibility?

<details><summary>Answer</summary>

They must read every schema version published in the last 30 days, because a replay will meet all of them. Retention is a compatibility window.

</details>

4. Bridge or dual publish for moving NorthStar to Service Bus?

<details><summary>Answer</summary>

The bridge. Producers do not change, you go back by switching it off, and it avoids the dual-write problem of producers writing to two brokers.

</details>

5. Why split cut-over traffic by shipment ID rather than randomly?

<details><summary>Answer</summary>

So every message about one shipment takes the same path. A random split could send two messages for one shipment through different brokers, in the wrong order.

</details>

6. When is it safe to delete the v1 upcaster on a 90-day topic?

<details><summary>Answer</summary>

When no v1 record is left inside retention. That is 90 days after the last v1 was published, not when publishers stop sending v1.

</details>

## Key takeaways

1. **A message is a contract with strangers**, and some will read it years later. Make it explain itself: envelope in headers, data in the body.
2. **Add optional fields. Never remove, rename or reuse.** A rename is two changes, and nobody can detect a change of meaning.
3. **Be a tolerant reader**: ignore what you do not use, fail loudly on what you do, and never let money default to zero.
4. On Kafka and Event Hubs, **retention is a compatibility window**. Use a **registry**, transitive compatibility and a **CI gate**.
5. **Test the gaps**: duplicates, order, poison messages, consumers dying mid-message, slow dependencies, and the runbook itself.
6. **Never migrate messages. Migrate producers and consumers.** Bridge (copy, do not move), shadow, cut over by type and key, keep rollback under 15 minutes, delete the temporary code.

## Next steps

- [Chapter 11 · Operations and 3 AM war stories](#messaging-operations)
- [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures)
- [Chapter 7 · Choosing a broker](#messaging-choosing)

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
