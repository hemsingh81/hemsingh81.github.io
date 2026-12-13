---
title: Chapter 9 · Dapr, KEDA and cloud-native consumers
track: Messaging
date: 2026-12-01
summary: How QuickCart stopped scaling forty consumers by spreadsheet, using Dapr as a sidecar abstraction over Service Bus, Kafka and RabbitMQ (and what that abstraction costs), and KEDA to scale consumers from zero to a thousand replicas on Azure Container Apps and AKS without melting the database.
---

## In short

**Dapr** is a sidecar that gives every service one publish/subscribe API, with the real broker chosen in a YAML file. It hands you dead-letter topics, retries, circuit breakers, an outbox and tracing on every broker, and it takes away the features that make each broker special. **KEDA** scales consumers on **queue depth and lag**, not CPU, all the way down to zero and back up to hundreds of replicas. Together they turn "forty services, three brokers, one spreadsheet" into a platform. But the real ceilings are still the broker's partitions and sessions and your **database's connection limit**, and no autoscaler can lift those.

> **Related tracks:** [Kubernetes and AKS: Ch 9 · Autoscaling pods, nodes and events](#k8s-autoscaling); [Kubernetes and AKS: Ch 11 · When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca).

## The production crisis

### Year 4: forty consumers, three brokers, one spreadsheet

By year 4, QuickCart runs **forty consumer services**. Checkout and payments live on Azure Service Bus. Inventory, clickstream and recommendations run on Kafka, with the move to Event Hubs scheduled for after Black Friday. The NorthStar warehouses still run on RabbitMQ.

Each team wrote its consumers its own way. Three teams copied Tarun's Service Bus handler from year 2, bugs included. Two wrote their own Kafka retry loops, one of them infinite. Every service has its own logging, its own retry settings and its own idea of what a dead letter is.

And scaling is a spreadsheet.

Chetan Mehta, the SRE lead, keeps it pinned in the war-room channel: **"Black Friday replica plan v7.xlsx"**. Forty rows. For each service, a replica count for "normal", "evening peak" and "Black Friday". On the night, engineers raise the numbers by hand with `kubectl scale` and the Azure portal, working down the list.

On the Black Friday of year 3 it went like this:

- **17:58**: traffic starts climbing two hours earlier than last year, because of a TV advert nobody told engineering about.
- **18:20**: Service Bus `payment-commands` has 180,000 messages waiting. Consumer lag on Kafka `clickstream` is at 40 minutes.
- **18:24**: Chetan's team is scaling services by hand, row by row. By the time they reach row 31, rows 1 to 10 need scaling again. Somebody reads the numbers aloud, somebody types, and somebody else keeps asking, "Which row are we on?" It looks less like a cloud platform and more like a pub quiz with a pager.
- **19:05**: the backlog finally drains. Order confirmation emails arrived **47 minutes late**. Support got 6,000 "did my order go through?" tickets.
- **The following Tuesday**: Pallavi, the payments lead, notices the bill. Eleven services were never scaled back down. They ran at Black Friday size for four days, processing nothing.

"We're scaling a cloud platform," Chetan says at the retro, "the way people ran mainframes in 1985. And every team is reinventing retries, dead letters and outboxes, badly, three times over."

### The platform team's answer

Chetan proposes two things.

**One:** consumers should scale themselves, based on how much work is actually waiting. That's **KEDA**.

**Two:** teams shouldn't each hand-build the messaging plumbing. A platform should give them one way to publish, one way to subscribe, and dead letters, retries, circuit breakers and tracing for free. That's **Dapr**.

Naina approves a pilot. Three months later, half the fleet runs on it. And then, in quick succession, three things go wrong.

### The CloudEvents surprise

The Notifications team migrates its publisher to Dapr. It's a two-line change, and it works beautifully: their own Dapr-based subscriber is fine.

But Meghna Joshi's analytics pipeline, a **native** Kafka consumer, also reads that topic. At 02:14, its DLQ-depth alert fires. Then again. Within ten minutes, 30,000 records are in the DLQ, all with reason `JsonException: missing required property 'orderId'`.

Meghna pulls a record and stares at it. The payload isn't the `OrderConfirmed` event she expects. It's wrapped in something else:

```json
{
  "id": "5929aaac-a5e2-4ca1-859c-edfe73f11565",
  "source": "notifications-api",
  "type": "com.dapr.event.sent",
  "specversion": "1.0",
  "datacontenttype": "application/json",
  "data": { "orderId": "QC-20417", "channel": "email", "sentAtUtc": "..." },
  "topic": "notifications",
  "pubsubname": "pubsub",
  "traceparent": "00-58e0f3b6..."
}
```

Dapr had wrapped every message in a **CloudEvents envelope**. Nobody had told the analytics team, because nobody on the Notifications team knew.

And there was a second, quieter bug. One team had used the envelope's `id` as their **idempotency key**. Dapr generates a fresh `id` every time a message is published, so when the outbox relay republished a batch after a restart, every duplicate looked brand new. Ishita received her "your order has shipped" email for QC-20417 **three times**.

### The 1,000-pod database meltdown

The second problem was worse. KEDA worked exactly as designed. At 18:00 on a busy Friday, the payments worker's queue grew, and KEDA scaled the worker from 4 replicas to **340** in about four minutes.

Each replica had a database connection pool with a maximum of 100. Each replica opened 16 concurrent message handlers, and each handler held a connection. Within minutes, the payments database hit its session limit. New connections were refused. **Every** service sharing that database, including checkout, started failing.

KEDA had scaled the consumers. Nothing had scaled the database.

"So the autoscaler," Naina says slowly, "autoscaled us into an outage."

"It did exactly what we told it," Chetan says. "We told it the wrong thing."

## The core concept in plain English

### Dapr: the universal travel adapter

**In plain English:** Dapr is a helper process that runs next to your service and does the talking to the broker for it. Your code learns one way to publish and subscribe; a configuration file decides which broker is on the other end.

**The everyday analogy:** when you travel abroad, you don't rewire your laptop for every country's sockets. You carry a **travel adapter**. Your laptop has one plug; the adapter deals with whatever the wall offers. Where the analogy breaks: an adapter changes the plug shape, not the voltage. Dapr changes the API, not the broker's physics. Delivery is still at-least-once, ordering is still whatever the broker gives, and a Service Bus lock still expires.

Dapr (the Distributed Application Runtime) is a travel adapter for distributed systems. It runs as a **sidecar**: a small process called `daprd` that sits beside your app, in the same Kubernetes pod or the same Container App. Your app talks to the sidecar on `localhost`, over HTTP or gRPC. The sidecar talks to the real infrastructure.

```mermaid
flowchart TB
  subgraph POD["One pod or Container App replica"]
    APP["Your .NET service<br/>calls localhost:3500"]
    SIDE["daprd sidecar<br/>speaks the broker's protocol"]
  end
  YAML["Component YAML<br/>names the broker: Service Bus, Kafka or RabbitMQ"]
  SB["Azure Service Bus"]
  K["Kafka or Event Hubs"]
  R["RabbitMQ"]
  APP --> SIDE
  YAML -.->|"configures"| SIDE
  SIDE --> SB
  SIDE --> K
  SIDE --> R
```

Your code says:

```csharp
await dapr.PublishEventAsync("pubsub", "orders", order);
```

It never names Kafka, RabbitMQ or Service Bus. A YAML file called a **component** decides which one `pubsub` means. Change the YAML, restart the pod, and you're on a different broker without recompiling.

Dapr has several **building blocks**. The ones that touch messaging:

| Building block | What it does | Why a messaging team cares |
|---|---|---|
| **Pub/sub** | Publish and subscribe over any supported broker | The main subject of this chapter |
| **Bindings** | Trigger on, or send to, external systems: queues, blobs, cron, HTTP | Point-to-point alternative to pub/sub |
| **State store** | Key/value storage with transactions | Hosts Dapr's **transactional outbox** |
| **Workflow** | Durable, code-first orchestration | A saga engine (see [Chapter 8](#messaging-failures)) |
| **Actors** | Virtual actors with one-at-a-time processing | Per-entity ordering without partition keys |
| **Secrets, configuration, locks** | Supporting services | Arrive with the sidecar |

Most teams adopt **pub/sub only**, and that's the sensible place to start.

> **Boundary check:** the sidecar is a second process in every pod, with its own startup, memory, logs and upgrade cycle. Dapr removes broker code from your service; it doesn't remove the need to understand the broker. Every incident still ends with someone reading the broker's metrics.

**Edge cases and exceptions:**

- **Two processes, two lifecycles.** The app can start before `daprd` is listening, and `daprd` can exit before the app has settled its messages. Both happened to QuickCart (see the war stories); the fixes are a health wait at startup and a block-shutdown duration at exit.
- **The sidecar is on the hot path.** If `daprd` is starved of CPU by a tight limit, every publish and every delivery slows down, and your app's own metrics look fine. Give the sidecar requests and watch its latency separately.
- **Jobs and functions.** A short-lived batch job finishes before its sidecar is even ready, or leaves the sidecar running after the job exits. Short jobs usually suit the native SDK better.

### The pub/sub building block: publish, subscribe and three answers

**Publishing** is one call: component name, topic name, payload. Broker-specific behaviour that survives the abstraction travels as metadata. The important one is `partitionKey`, which becomes the Kafka message key or the Service Bus `SessionId`, so per-order ordering still works.

**Subscribing** flips the usual model. You don't poll and you don't open a receiver. **The sidecar calls your HTTP endpoint** with each message. Your consumer is a web handler. There are three ways to tell Dapr which endpoint handles which topic:

| Style | How it works | Best for |
|---|---|---|
| **Programmatic** | Your app exposes `/dapr/subscribe`; in .NET, `.WithTopic("pubsub", "orders")` on an endpoint | Small services, quick starts |
| **Declarative** | A `Subscription` YAML resource, with routing rules and a dead-letter topic | Production: routing changes without a redeploy |
| **Streaming** | Your app opens a long-lived stream to the sidecar and **pulls** messages | High-throughput consumers that want flow control. Newer; check its status for your Dapr version |

Then comes the part everyone must understand. **Dapr decides what happens next from your HTTP response**, not from an "ack" call:

| Your handler returns | Dapr does |
|---|---|
| `200 OK` with `{"status": "SUCCESS"}` | Acknowledges; the message is done |
| `200 OK` with `{"status": "RETRY"}` | Redelivers according to the resiliency policy |
| `200 OK` with `{"status": "DROP"}` | Discards it with a warning log |
| `404 Not Found` | Logged as an error and **dropped** |
| Any other non-2xx status, or an unhandled exception | Treated as **RETRY** |

Here's that conversation between the sidecar and your handler:

```mermaid
sequenceDiagram
  participant BR as Broker
  participant SC as daprd sidecar
  participant APP as Your handler
  BR->>SC: Message on topic orders
  SC->>APP: HTTP POST with the message
  alt SUCCESS
    APP-->>SC: 200 OK, status SUCCESS
    SC->>BR: Acknowledge, the message is done
  else RETRY, most non-2xx, or an escaped exception
    APP-->>SC: status RETRY, or a 500
    SC->>APP: Redeliver per the resiliency policy
  else DROP
    APP-->>SC: 200 OK, status DROP
    Note over SC: Discarded with a warning log
  end
```

> **Watch out!** That last row is a trap. An unhandled `NullReferenceException` becomes a 500, which Dapr reads as RETRY, which becomes a retry loop that looks exactly like a broker problem. **Never let an exception escape a Dapr handler.** Catch everything, classify it ([Chapter 8](#messaging-failures)), and return an explicit status.

**One message, three endings.** Ishita's `OrderConfirmed` for QC-20417 reaches the shipping worker on three different days:

| Day | What the handler hits | It returns | What happens next |
|---|---|---|---|
| Monday | Nothing unusual | `SUCCESS` | Acked. Shipment created once |
| Tuesday | The warehouse API times out | `RETRY` | The resiliency policy waits and redelivers; the second try succeeds |
| Wednesday | The payload has no address (a producer bug) | `DROP`, after parking it | No retry loop. The parked copy waits for a human |

The difference between Tuesday and Wednesday is a classification decision your code makes. Dapr only obeys it.

> **Boundary check:** `RETRY` doesn't move the message aside. On Kafka, a message being retried holds up the partition behind it, so a long retry policy on one bad record stalls every order in that lane. Keep inbound retry policies short, and let the dead-letter topic take the rest.

**Edge cases and exceptions:**

- **A renamed route.** Move the handler from `/orders/confirmed` to `/orders/v2/confirmed` without updating the subscription, and Dapr gets a 404 for every message, logs an error and drops them. Treat subscription routes like a public API, and alert on dropped counts.
- **The handler is slower than the sidecar will wait.** The Service Bus component renews locks for you, but it also gives each delivery a handler timeout (`handlerTimeoutInSec`; check the default for your version). A handler slower than that counts as failed, so the message is redelivered while the first attempt may still be running: duplicates, exactly as in [Chapter 2](#messaging-delivery).
- **Programmatic and declarative subscriptions for the same topic.** Two definitions for one topic and app are confusing at best. Pick one style per app.

> **Watch out!** Whether a `DROP` is forwarded to your dead-letter topic or simply discarded has varied across Dapr versions and components. **Test it on your version.** If you must keep a permanently failed message, either let retries exhaust into the dead-letter topic, or publish it to your own parking topic before returning `DROP`.

### What Dapr gives you for free

These are the reasons to adopt Dapr beyond portability, and they're underrated:

- **A dead-letter topic on every broker**, one line of YAML. On Service Bus and RabbitMQ it maps to native mechanisms. **On Kafka, it gives you something Kafka doesn't have**, the DLQ that Chapter 8 priced at weeks of engineering.
- **Declarative resiliency**: retries with exponential backoff, timeouts and circuit breakers as configuration. The circuit breaker is the gem: hand-written consumers rarely have one.
- **The transactional outbox**: write state through Dapr in a transaction, and the message publishes atomically with it. That's the [Chapter 3](#messaging-outbox) pattern without writing a relay.
- **Tracing across languages**: the trace context rides in the envelope, so a Go publisher and a .NET subscriber appear in one trace.
- **mTLS between sidecars**, secret references in components, and **scopes** so a component is visible only to named apps.
- **Bulk publish and subscribe** for throughput-heavy paths (check their status for your version).

**The everyday analogy:** a serviced apartment. You could rent an empty flat and buy your own kettle, bedding and Wi-Fi router. The serviced one has them on day one, all the same model, all maintained by somebody else. You lose the freedom to pick your own kettle; for forty teams who kept buying broken ones, that's a fair trade.

> **Boundary check:** "free" means you didn't write it, not that it costs nothing. Every one of these features is configuration that someone must review, test and upgrade, and a resiliency policy with the wrong numbers fails as quietly as a hand-written retry loop with the wrong numbers.

### The intersection problem: what you give up

Here's the uncomfortable truth. An API that must work on Service Bus, Kafka, RabbitMQ, Redis Streams, NATS, Pulsar and more can only offer **what they all have in common**. Whatever made you choose your broker is exactly what the abstraction is most likely to hide.

> **Aha!** **Dapr fits when you chose your broker for reasons Dapr preserves. It's a bad fit when you chose it for reasons Dapr hides.** And notice: the two strongest single-broker reasons, Kafka replay and Service Bus sessions, are both broker-specific by definition, so both are casualties.

| You chose | Because of | Under Dapr |
|---|---|---|
| Kafka | Throughput and cheap fan-out | ✅ Kept |
| Kafka | **Replay**: reset offsets, reprocess from Tuesday | ❌ **Gone**: Dapr owns the offsets |
| Kafka | Exactly-once transactions within Kafka | ❌ Gone: no transactional producer API |
| Kafka | Partition key ordering | ✅ Kept, via `partitionKey` metadata |
| Service Bus | Managed, zero broker ops | ✅ Kept, though you now operate a sidecar |
| Service Bus | **Sessions and session state** | ⚠️ Newer Service Bus components can require sessions (a `requireSessions` metadata setting), but session state and fine control of session locks are not exposed: check the component docs for your Dapr version |
| Service Bus | **Scheduled messages**, Defer, dead-letter with a custom reason | ❌ Not first-class: you get success/retry/drop |
| Service Bus | SQL subscription filters on the broker | ↔️ Replaced by sidecar routing rules: you pay for the delivery, then discard |
| RabbitMQ | Simple work queues, low latency | ✅ Fine |
| RabbitMQ | **Exchange types, routing keys, priority queues** | ❌ Flattened: Dapr manages its own topology |
| Any | "We genuinely don't know which broker yet" | ✅ **The strongest case for Dapr** |

There's a rule from earlier in this course: *"Don't build a lowest-common-denominator facade over your brokers."* Dapr **is** one. Is the rule wrong? No. Three things change the calculation:

1. **You didn't build it.** The warning is about the cost of building and maintaining your own abstraction forever. A community-maintained runtime is a different proposition.
2. **It gives back more than portability.** DLQs on Kafka, declarative resiliency, an outbox and cross-language tracing are things you'd otherwise build anyway.
3. **The warning still holds where it hurts.** You still lose the broker-defining features. Dapr just makes the trade explicit.

**The everyday analogy:** a universal TV remote. It has the buttons every television shares: power, volume, channel. It doesn't have your particular set's picture-in-picture button, and the moment you need that button, you reach for the original remote.

**A real request, under Dapr.** Year 4, a Tuesday. A bug in the recommendations service has written bad scores since Friday. Meghna asks the obvious question: "Can we reprocess clickstream from Friday 09:00?" On the native Kafka consumer, that's an offset reset for one consumer group, a few minutes' work ([Chapter 5](#messaging-kafka/h-replay-moving-the-bookmark)). On the Dapr-based consumer, the sidecar owns the offsets and offers no "rewind to Friday" call. The options are an out-of-band reset done behind Dapr's back, or a separate native replay job. Either way, the abstraction is no longer abstracting.

> **Boundary check:** the intersection is per feature and per version. Components gain metadata options over time, so a feature that was missing two releases ago may exist now, often as broker-specific metadata. Check the component reference for your version before you write a feature off, and before you rely on one.

> **Mini-challenge:** the finance team wants invoices to go out at 06:00 local time in each country, using Service Bus scheduled messages, and they want to move the invoicing service onto Dapr "like everyone else". What would you advise?
>
> <details><summary>Answer</summary>
>
> Keep invoicing on the native Service Bus SDK. Scheduled enqueue is a broker-defining feature that isn't first-class through Dapr's pub/sub API, so the team would either lose it or reach past Dapr to get it, which is the tell from the "when not to use" list below. Dapr can still serve the team's other, simpler topics.
>
> </details>

### The CloudEvents envelope

By default Dapr wraps your payload in a **CloudEvents** envelope, a CNCF standard for describing events. Meghna's analytics outage taught QuickCart four consequences:

1. **A non-Dapr consumer on the same topic breaks.** It expects your payload and receives an envelope. This is the number one problem in mixed estates.
2. **The envelope `id` is useless as an idempotency key.** It's generated fresh on every publish. Keep your **own deterministic ID inside the payload**.
3. **Messages grow** by a few hundred bytes. Irrelevant for 10 KB orders; significant for a 200-byte clickstream event at 100,000 a second.
4. **The trace context rides in the envelope**, which is genuinely useful.

Here's Meghna's outage as one topic with two kinds of reader:

```mermaid
flowchart LR
  pub["Notifications API<br/>publishes through Dapr"] --> env["CloudEvents envelope<br/>payload inside data"]
  env --> topic["notifications topic"]
  topic --> dsub["Dapr subscriber<br/>sidecar unwraps it"]
  topic --> native["Native Kafka consumer<br/>expects the bare payload"]
  dsub --> handled["Handled"]
  native --> dlq["JsonException<br/>30,000 records in the DLQ"]
  env -.->|"fresh id on every publish"| idem["Useless as an<br/>idempotency key"]
```

**The everyday analogy:** a sorting office that puts every letter inside its own branded envelope, with a tracking label on the front. Recipients who use the sorting office's letter-opener get the original letter out cleanly. Recipients who don't open the outer envelope, read the tracking label and conclude the letter is nonsense.

You can opt out per message with `rawPayload: "true"`, at the price of the tracing the envelope carried. **Decide before the first message ships**: changing the envelope on a live topic is a breaking schema change ([Chapter 10](#messaging-schemas)).

> **Boundary check:** raw payloads fix the reader, not the identity problem. A raw message still needs your own deterministic ID in the payload or a header, and it loses the trace context the envelope carried, so put `traceparent` back yourself if you care about the trace.

**Edge cases and exceptions:**

- **Raw on one side only.** If the publisher sends raw but a Dapr subscriber expects an envelope, the subscriber must be told the payload is raw too (subscription metadata; check the names for your version). Agree the setting per topic, on both sides.
- **Two publishers, one topic.** A Dapr publisher and a native publisher on the same topic produce two different shapes. Every consumer must then handle both, which is how a "temporary" mixed state becomes permanent.
- **Envelope fields used for routing.** Declarative routing rules match on envelope fields such as `event.type`. Switch a topic to raw and those rules may stop matching. Test routing after any envelope change.

> **Mini-challenge:** after Meghna's outage, one engineer proposes fixing the analytics consumer to "just read `data` if the record has a `specversion` field". Good fix or bad fix?
>
> <details><summary>Answer</summary>
>
> As an emergency patch it's fine, and it stops the DLQ filling. As the permanent fix it's weak: it bakes a guess about Dapr's envelope into a native consumer, and the next publisher change breaks it again. The lasting fix is an agreed envelope decision per topic, recorded in the schema contract, with the publisher either sending raw or every consumer committing to CloudEvents.
>
> </details>

### KEDA: a thermostat that reads the queue

**In plain English:** KEDA counts the work waiting in the queue and sets the number of workers to match, including zero workers when there's nothing to do.

Kubernetes' standard autoscaler (the HPA) scales on CPU and memory. For a message consumer, that's the wrong signal.

Picture a payments worker waiting on a slow PayGate API. Each handler is blocked on network I/O, using almost **no CPU**. Meanwhile, the queue grows to a million messages. A CPU-based autoscaler looks at the 5% CPU and concludes everything is calm, at exactly the moment you need ten times more workers.

> **Aha!** **Scale consumers on the work waiting, never on CPU.** Queue length, consumer lag, events not yet processed. A thermostat should read the room's temperature, not the boiler's.

**KEDA** (Kubernetes Event-Driven Autoscaling) does exactly that. It has **scalers** that read a metric straight from the source: Service Bus queue length, Kafka consumer lag, RabbitMQ queue depth, Event Hubs unprocessed events, a cron schedule, and dozens more. Azure Container Apps uses KEDA under the hood for its scale rules, and AKS offers KEDA as a managed add-on.

How it works, step by step:

1. Every **polling interval** (for example 10 to 30 seconds), KEDA asks the scaler for the metric, such as "messages waiting in `payment-commands`".
2. **Activation (0 ↔ 1):** if the deployment is at zero and the metric crosses the **activation threshold**, KEDA creates the first replica. If the metric stays below it through the **cooldown period**, KEDA scales back to zero.
3. **Scaling (1 ↔ N):** above one replica, KEDA feeds the metric to the HPA with a **target per replica**, for example "20 messages per replica". 2,000 waiting messages means 100 replicas, capped at **maxReplicas**.
4. The HPA's **behaviour policies** control how fast it scales up and down: fast up, slow down is usually right for consumers.

```mermaid
flowchart TB
  BROKER["Broker metric<br/>queue length or consumer lag"]
  KEDA["KEDA scaler<br/>polls every N seconds"]
  ACT{"At zero replicas?"}
  ZERO["Activation<br/>create the first replica"]
  HPA["HPA<br/>replicas = metric / target per replica"]
  CAP["Capped at maxReplicas"]
  PODS["Consumer replicas"]
  BROKER --> KEDA
  KEDA --> ACT
  ACT -->|"yes and above activation threshold"| ZERO
  ACT -->|"no"| HPA
  ZERO --> PODS
  HPA --> CAP
  CAP --> PODS
  PODS -.->|"drain the queue"| BROKER
```

> **Aha!** KEDA doesn't speak Dapr. It reads the broker **directly**, so it needs its own credentials for Service Bus, Kafka or RabbitMQ. The abstraction leaks at the autoscaler. That's fine; just plan for it.

**A quiet Sunday, then an email campaign** (illustrative timings, with the section 9 settings: poll every 10 seconds, 20 messages per replica):

| Time | Messages waiting | What KEDA and the HPA do | Replicas |
|---|---|---|---|
| 06:00:00 | 0 | Nothing to do | 0 |
| 06:00:04 | 1,200 | Marketing sends a campaign; nobody notices yet | 0 |
| 06:00:10 | 1,200 | Poll sees the backlog above activation: first replica | 1 |
| 06:00:25 | 1,150 | HPA target says 58; the scale-up policy allows doubling | 2, then 4, 8, 16... |
| 06:01:30 | 300 | Replicas catch up; desired count falls | 32 |
| 06:07:00 | 0 | Slow scale-down begins | 32, shrinking |

The first message waited about ten seconds for KEDA to notice, plus the cold start. Every later message rode a fleet that was already growing.

> **Boundary check:** KEDA sees **how much** work is waiting, not **how hard** it is. A thousand 50 ms messages and a thousand 30-second messages produce the same replica count. If your messages vary that much, split them into different queues or scale on a rate instead of a depth.

**Edge cases and exceptions:**

- **What the count includes.** The Service Bus scaler counts active messages; scheduled, deferred and dead-lettered ones don't trigger scaling. A DLQ filling up will never wake a consumer, which is right, but it means DLQ depth needs its own alert.
- **Two clocks.** KEDA's polling interval and the HPA's own sync period both add delay. Polling every second doesn't make scaling instant, and it multiplies the metric calls against the broker.
- **At zero, the HPA isn't involved.** Activation (0 to 1) is KEDA's decision alone. A replica that starts, finds nothing and stays idle until the cooldown ends is normal behaviour, not a bug.

### The real ceilings: partitions, sessions, brokers and databases

The database meltdown taught QuickCart that **autoscaling consumers moves the bottleneck; it doesn't remove it**. Every consumer fleet has hard ceilings:

| Ceiling | Why it exists | What happens if you scale past it |
|---|---|---|
| **Kafka and Event Hubs partition count** | Within a consumer group, one partition is read by at most one consumer | Extra replicas sit idle, and every scale event triggers a rebalance |
| **Service Bus sessions** | One session is owned by one receiver at a time | 40 replicas against 8 active order sessions leaves 32 idle |
| **Broker throughput** | Service Bus messaging units, Event Hubs throughput or processing units, RabbitMQ node capacity | Throttling: server-busy errors, rising latency |
| **Broker connections** | Namespaces and nodes cap concurrent connections (check your tier's quota) | New replicas fail to connect |
| **The database** | Azure SQL, PostgreSQL and Cosmos DB have session, connection or throughput limits | The meltdown: everything sharing that database fails |
| **The downstream API** | PayGate has its own rate limit | 429s, then retries, then a retry storm |

So how many consumers do you actually need? **Little's Law** answers it on a napkin:

```
concurrent work in progress = arrival rate × time per item
```

QuickCart's Black Friday payments peak: **3,000 payment commands a second**, each taking **0.2 seconds** of mostly-waiting time.

```
3,000 × 0.2 = 600 handlers busy at any moment
600 handlers ÷ 16 handlers per replica = 38 replicas
add ~50% headroom for bursts → maxReplicas = 60
```

Now check the database: 60 replicas × a pool capped at **20** connections = **1,200** connections at worst. Compare that with the database's documented session limit for its tier, **before** Black Friday, not during it.

The whole sizing chain, from arrival rate to the number the database has to survive:

```mermaid
flowchart LR
  rate["3,000 payment commands<br/>a second"] --> busy["600 handlers busy<br/>at 0.2 s each"]
  busy --> reps["38 replicas<br/>at 16 handlers each"]
  reps --> mr["maxReplicas 60<br/>with about 50% headroom"]
  mr --> conns["1,200 connections at worst<br/>with pools capped at 20"]
  conns --> chk{"Below the database<br/>session limit?"}
  chk -->|"yes"| ship["Ship the setting"]
  chk -->|"no"| fix["Lower maxReplicas<br/>or the pool size"]
```

The first pilot configuration had `maxReplicaCount: 1000` "just to be safe" and a default pool size of 100. That's a theoretical 100,000 connections against a database that accepts a small fraction of that.

> **Watch out!** `maxReplicas` is not a safety net. It's a **promise to your dependencies** about the most load you'll ever send them. Derive it from Little's Law and the tightest downstream limit, not from a round number.

Across the whole fleet, QuickCart does reach about **a thousand replicas** on Black Friday night: 120 for clickstream (one per partition), 60 for payments, dozens each for notifications, recommendations, image processing and the rest. Every number is calculated, not guessed.

**The everyday analogy:** a motorway that widens from two lanes to ten, then funnels into a single toll booth. Widening the motorway doesn't move more cars past the booth; it moves the queue from the motorway to the booth, and makes it longer. The database was QuickCart's toll booth.

> **Boundary check:** Little's Law holds for a steady state. Under overload, "time per item" isn't fixed: when the database saturates, each handler waits longer for a connection, so busy handlers rise, so KEDA adds replicas, so the database saturates further. Size with the time per item you see **under peak load**, not on a quiet afternoon.

**Edge cases and exceptions:**

- **Retries inflate the arrival rate.** At 3,000 commands a second with 10% failing and retrying twice, the handlers really see about 3,600 a second. Feed Little's Law the attempts, not the orders.
- **Shared databases need a shared budget.** If payments, checkout and refunds use one database, their pools add up. The session limit is divided between services by agreement, not by whoever scales first.
- **Averages hide the tail.** Use a high percentile for time per item. A 0.2-second average with a 2-second p99 means some handlers hold connections ten times longer than the napkin assumes.

> **Mini-challenge:** the notifications worker peaks at 2,500 emails a second, 0.15 seconds each, 32 handlers per replica, `maxReplicas: 20` (the sizing sheet in section 10). Then the email provider announces a new limit of 2,000 sends a second (illustrative). Chetan says, "We only need 375 handlers, so 20 replicas is fine." Is the provider safe?
>
> <details><summary>Answer</summary>
>
> No. The peak itself, 2,500 a second, is already above the new limit. And twenty replicas with 32 handlers is 640 concurrent sends; at 0.15 seconds each that's about 4,270 sends a second at full stretch. Replicas cap concurrency, not rate. Either cut handlers or replicas so 2,000 ÷ (1 ÷ 0.15) gives the cap (about 300 concurrent handlers, so about 9 replicas of 32), or add a client-side rate limiter in front of the provider, and let the queue absorb the rest.
>
> </details>

### Cold starts, pre-warming and graceful scale-in

Scale-to-zero saves money, but the first message pays a price: KEDA's polling interval, plus scheduling a pod, pulling the image, starting .NET, starting the Dapr sidecar, and connecting to the broker. That's seconds to tens of seconds. **Measure yours.**

- For **latency-critical** consumers (payment captures), keep `minReplicas` at 1 or 2. Scale-to-zero is for the batch jobs and the 3 AM quiet.
- For **known peaks** (Black Friday, the TV advert), **pre-warm** with a cron scaler: "from 17:00 to 02:00, at least 40 replicas". KEDA uses the **highest** value across all triggers, so the queue-based rule still scales above the floor.
**The everyday analogy:** a restaurant that opens at 18:00 doesn't start chopping onions when the first diner sits down. The prep happens at 17:00, because everyone knows when dinner is. Pre-warming is prep; scale-to-zero is closing the kitchen on a quiet Monday.

**A cold start, timed** (illustrative, for a .NET worker with a Dapr sidecar): KEDA polls and notices, about 0 to 10 seconds; the pod is scheduled, 1 to 2 seconds, or 30 seconds or more if a new node is needed; the image is pulled, from 0 if cached up to tens of seconds; .NET and `daprd` start and the broker connection opens, 2 to 5 seconds. A payment capture waiting behind all of that is waiting far longer than any buyer will.

- **Scale-in must be graceful.** When KEDA removes a replica, the replica receives SIGTERM. It must stop receiving, **finish and settle in-flight messages**, commit offsets or close the session cleanly, and exit before the grace period ends. Otherwise every scale-in causes lock expiries, redeliveries and Kafka rebalances.

> **Boundary check:** pre-warming only works for peaks you know about. The TV advert nobody told engineering about isn't on any cron schedule, so the queue-based rule and a sensible `minReplicas` still have to carry the surprise.

**Edge cases and exceptions:**

- **Time zones and clock changes.** A cron rule in `Europe/Berlin` shifts by an hour against UTC twice a year. Check that the window still covers the peak in the week the clocks change.
- **Node capacity.** KEDA can ask for 40 replicas; the cluster must have room for them. On AKS, the node autoscaler adds minutes. Pre-warm nodes too, or keep headroom.
- **Scale-in during a deploy.** A rollout and a scale-in can both send SIGTERM at once. Graceful shutdown must handle both the same way.

## How Service Bus, Kafka and RabbitMQ handle it

### Under Dapr: one component each, different losses

| | Azure Service Bus | Kafka and Event Hubs | RabbitMQ |
|---|---|---|---|
| **Component type** | `pubsub.azure.servicebus.topics` or `.queues` | `pubsub.kafka` (Event Hubs via its Kafka endpoint, or `pubsub.azure.eventhubs`) | `pubsub.rabbitmq` |
| **Auth on Azure** | Managed identity or workload identity: no connection string | SASL for Kafka; managed identity for the Event Hubs component | Connection string from a secret store |
| **Ordering** | `partitionKey` maps to SessionId (check session support for your version) | `partitionKey` maps to the message key | Not guaranteed across consumers |
| **DLQ** | Maps to the native DLQ | **Dapr adds one**: a new capability | Maps to a DLX |
| **What you lose** | Sessions, scheduling, Defer, custom dead-letter reasons, broker-side filters | Offset control, replay, transactions, fine rebalance tuning | Exchange types, custom bindings, priority |
| **Verdict** | Fine for simple topics; native SDK for sagas and scheduling | Great for "Kafka without the plumbing"; native client for replay | Fine for work queues; native client for routing |

### Under KEDA: one scaler each, different ceilings

| | Azure Service Bus | Kafka | Event Hubs | RabbitMQ |
|---|---|---|---|---|
| **Scaler** | `azure-servicebus` | `kafka` | `azure-eventhub` | `rabbitmq` |
| **Metric** | Active messages in a queue or subscription | Consumer-group lag | Unprocessed events, from checkpoints | Queue length, or publish/deliver rate |
| **Target setting** | `messageCount` per replica | `lagThreshold` per replica | `unprocessedEventThreshold` | `mode` and `value` |
| **Hard ceiling** | Active **sessions**, if sessions are on | **Partitions**: `allowIdleConsumers: false` caps replicas at the partition count | **Partitions** | None from the broker; your dependencies are the limit |
| **Gotcha** | Counts messages, not sessions: 40 pods for 8 sessions wastes 32 | Every scale event is a rebalance: use cooperative-sticky and slow scale-down | Lag is measured from **checkpoints**, so checkpoint regularly or KEDA over-scales | Message-rate mode needs the management API |
| **Auth on Azure** | Workload or managed identity | SASL secret | Workload or managed identity (check metadata names) | Connection string secret |

> **Mini-challenge:** the Event Hubs clickstream consumer checkpoints once every 10 minutes "to save storage calls". Every evening KEDA scales it to the maximum even though the consumer is keeping up. Why?
>
> <details><summary>Answer</summary>
>
> The Event Hubs scaler measures unprocessed events from the **checkpoints**. With a 10-minute checkpoint, up to 10 minutes of events look unprocessed even after they've been handled, so the scaler sees a huge "backlog" and scales out. Checkpoint every few seconds or every few thousand events, and the lag KEDA sees matches the real lag.
>
> </details>

### Dapr vs the alternatives

Dapr isn't the only way to stop forty teams reinventing retries. For a .NET-heavy shop like QuickCart, it isn't automatically the first choice.

| | **Dapr** | **MassTransit** | **NServiceBus** | **Wolverine** | **Raw SDKs + shared library** |
|---|---|---|---|---|---|
| **Form** | Sidecar process | .NET library | .NET library and tooling | .NET library | Your NuGet package |
| **Languages** | Any | .NET | .NET | .NET | Whatever you write |
| **Licence** | Open source (CNCF) | **v8 open source; v9 commercial: check current terms** | Commercial | Open source | Yours |
| **Retries, DLQ, outbox** | Built in, as config | Built in | Built in | Built in | You build them |
| **Sagas** | Workflow building block | Excellent state machines | Excellent | Good | You build them |
| **Native broker features** | Common subset | Deeper: native config reachable | Deeper | Deeper | Everything |
| **Ops cost** | A sidecar per pod plus a control plane | None | None | None | None |
| **Best when** | Polyglot estate, real multi-broker or multi-cloud need | .NET shop wanting patterns without a sidecar | .NET shop wanting vendor support | .NET shop wanting a lean OSS option | One broker, strong platform team |

QuickCart's honest assessment: **most** services are .NET, but the recommendations team writes Python and the warehouse scanners' gateway is Go. The polyglot edge, plus "Kafka DLQs for free", tipped it to Dapr for **event-style** topics, with the native SDK kept for the payments sagas and Meghna's replayable analytics.

> **Boundary check:** the table compares how you write consumers, not how you run brokers. None of these options sizes partitions, sets `maxReplicas` or protects the database. Whichever you pick, KEDA's ceilings and Little's Law still apply.

### When to use Dapr, and when not to

**Use Dapr when:**

- The estate is **polyglot**: one messaging API across .NET, Python and Go is real value.
- **Multi-broker or multi-cloud is a real requirement**, not a hypothetical.
- **You genuinely don't know the broker yet**: start on RabbitMQ in a container, change one YAML line later.
- You're on Kafka and want **DLQs, retries and an outbox** you'd otherwise build.
- You want **other building blocks** too: state, secrets, workflow. The sidecar cost amortises.
- You're on **Azure Container Apps**, where Dapr is built in and you don't run the control plane.

**Don't use Dapr when:**

- You need the **broker-defining features**: replay, sessions, scheduling, routing, priority.
- You're **single-language and single-broker** with no plan to switch. You're paying a sidecar for portability you'll never use.
- **Latency is critical**: the localhost hop is small, but it's on every message.
- The **team is small**: another runtime, another upgrade cycle, another place to look during incidents.
- **Non-Dapr consumers share your topics** and you haven't settled the CloudEvents question.

> **Aha!** **The tell that Dapr is costing more than it saves: you're using Dapr, but reaching past it for native broker features.** The moment someone adds a Kafka client next to `DaprClient` to reset offsets, or the Service Bus SDK to use sessions, drop Dapr **for that service**. That's not failure. It's information.

> **Mini-challenge:** the NorthStar warehouse team (all .NET, RabbitMQ only, with priority queues for urgent pick lists and a migration off RabbitMQ planned for next year) asks whether to adopt Dapr now "so the migration is just a YAML change". What do you tell them?
>
> <details><summary>Answer</summary>
>
> Not for the priority-queue flows: priority is flattened under Dapr, so they'd lose it today to save effort later. The migration argument is real but smaller than it looks, because the target broker's own features (sessions, partitions) will need design work anyway. A reasonable split: Dapr for the plain work queues that will move unchanged, native client for the priority flows until the migration design decides their future.
>
> </details>

## The Azure and C# implementation

> All code is **shape only: check names against the version you install** (`Dapr.Client`, `Dapr.AspNetCore`, KEDA scaler metadata, Container Apps API versions).

### 1. One component per broker

**The algorithm in plain English:**

1. Name the component the same thing everywhere (`pubsub`). Your code refers to the name, never the broker.
2. Use **identity, not secrets**: managed or workload identity for Service Bus and Event Hubs; a secret store reference where a password is unavoidable.
3. Bake the **safe settings** from earlier chapters into the component: max delivery count, lock duration, prefetch, no blind requeue.
4. **Scope** each component to the apps that need it.

**Azure Service Bus topics, with workload identity:**

```yaml
apiVersion: dapr.io/v1alpha1
kind: Component
metadata:
  name: pubsub
spec:
  type: pubsub.azure.servicebus.topics
  version: v1
  metadata:
    - name: namespaceName
      value: "qc-sb-eu.servicebus.windows.net"
    - name: azureClientId                 # workload / managed identity: no connection string
      value: "<client-id-of-the-identity>"
    - name: maxDeliveryCount
      value: "5"
    - name: lockDurationInSec
      value: "60"
    - name: maxConcurrentHandlers
      value: "16"
scopes:
  - notifications-api
  - notifications-worker
```

**Kafka** (self-hosted, or Event Hubs through its Kafka endpoint):

```yaml
apiVersion: dapr.io/v1alpha1
kind: Component
metadata:
  name: pubsub
spec:
  type: pubsub.kafka
  version: v1
  metadata:
    - name: brokers
      value: "qc-kafka-bootstrap:9093"
    - name: consumerGroup
      value: "recommendations"
    - name: authType
      value: "password"
    - name: saslMechanism
      value: "SCRAM-SHA-512"
    - name: saslUsername
      secretKeyRef: { name: kafka-auth, key: username }
    - name: saslPassword
      secretKeyRef: { name: kafka-auth, key: password }
```

**RabbitMQ** (the NorthStar estate):

```yaml
apiVersion: dapr.io/v1alpha1
kind: Component
metadata:
  name: pubsub
spec:
  type: pubsub.rabbitmq
  version: v1
  metadata:
    - name: connectionString
      secretKeyRef: { name: rabbit-auth, key: connectionString }
    - name: durable
      value: "true"
    - name: deliveryMode
      value: "2"              # persistent
    - name: prefetchCount
      value: "20"             # never unlimited: see Chapter 6
    - name: requeueInFailure
      value: "false"          # never requeue blindly: see Chapter 8
```

**Event Hubs**, with the native component (it needs a storage account for checkpoints):

```yaml
apiVersion: dapr.io/v1alpha1
kind: Component
metadata:
  name: clickstream
spec:
  type: pubsub.azure.eventhubs
  version: v1
  metadata:
    - name: eventHubNamespace
      value: "qc-eh-eu"
    - name: azureClientId
      value: "<client-id-of-the-identity>"
    - name: consumerID
      value: "recommendations"                 # the consumer group
    - name: storageAccountName
      value: "qccheckpoints"
    - name: storageContainerName
      value: "dapr-checkpoints"
```

> **Try this yourself:** keep all four files in one folder and diff them. The application code that uses `pubsub` doesn't change at all. That diff **is** the whole pitch of Dapr, and also the whole list of things you need to understand about each broker anyway.

### 2. Publishing with `DaprClient`

**The algorithm in plain English:**

1. Inject `DaprClient`. It talks to the sidecar, not to a broker.
2. Put **your own deterministic message ID** inside the payload. Never rely on the envelope's `id`.
3. Set `partitionKey` when order matters, so one order's events stay in sequence.
4. Don't assume the sidecar is ready at startup: wait for it, and retry the first publishes.
5. Use **bulk publish** for high-volume paths, and `rawPayload` **only** when non-Dapr consumers share the topic.
6. For "save to the database and publish", use the **outbox** (section 5), never a bare dual write.

```csharp
public sealed record OrderConfirmed(
    string MessageId,        // step 2: OURS, e.g. "OrderConfirmed:QC-20417"
    string OrderId,
    string CustomerId,
    DateTimeOffset ConfirmedAtUtc);

public sealed class OrderEventPublisher(DaprClient dapr, ILogger<OrderEventPublisher> log)
{
    private const string PubSub = "pubsub";      // the only "broker" name in this file
    private const string Topic = "orders";

    public async Task PublishAsync(OrderConfirmed evt, CancellationToken ct)
    {
        var metadata = new Dictionary<string, string>
        {
            ["partitionKey"] = evt.OrderId,       // step 3: Kafka key or Service Bus session
            ["ttlInSeconds"] = "86400",
        };

        await dapr.PublishEventAsync(PubSub, Topic, evt, metadata, ct);
    }

    // Step 4: call once at startup, before the first publish.
    public static async Task WaitForSidecarAsync(DaprClient dapr, ILogger log, CancellationToken ct)
    {
        for (var attempt = 1; attempt <= 30; attempt++)
        {
            if (await dapr.CheckHealthAsync(ct)) return;
            log.LogInformation("Waiting for the Dapr sidecar (attempt {Attempt})", attempt);
            await Task.Delay(TimeSpan.FromSeconds(1), ct);
        }
        throw new InvalidOperationException("Dapr sidecar did not become healthy");
    }

    // Step 5: one round trip for many events (check bulk publish status for your version).
    public Task PublishBatchAsync(IReadOnlyList<OrderConfirmed> batch, CancellationToken ct) =>
        dapr.BulkPublishEventAsync(PubSub, Topic, batch, cancellationToken: ct);

    // Step 5: only for topics that native, non-Dapr consumers also read.
    public Task PublishRawAsync(OrderConfirmed evt, CancellationToken ct) =>
        dapr.PublishEventAsync(PubSub, Topic, evt,
            new Dictionary<string, string> { ["rawPayload"] = "true", ["partitionKey"] = evt.OrderId }, ct);
}
```

### 3. Subscribing: always answer, never throw

**The algorithm in plain English:**

1. Turn on CloudEvents unwrapping and the subscription handler in the app's startup.
2. Map each topic to an endpoint, or declare it in YAML.
3. In the handler: check the **business idempotency key** first.
4. Do the work. Return **SUCCESS**.
5. On failure, classify: transient → **RETRY** (the resiliency policy decides when); permanent → **DROP**, after parking the message if you need to keep it.
6. **Catch everything.** An escaping exception is an implicit RETRY.
7. Subscribe to the dead-letter topic too, and always return SUCCESS from that handler so nothing loops.

```csharp
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddDaprClient();
builder.Services.AddSingleton<IIdempotencyStore, SqlIdempotencyStore>();

var app = builder.Build();
app.UseCloudEvents();        // step 1: unwrap the envelope for your handlers
app.MapSubscribeHandler();   // step 1: serves /dapr/subscribe

// Step 2, programmatic.
app.MapPost("/orders/confirmed", async (
        OrderConfirmed evt, IIdempotencyStore idempotency, IShippingService shipping,
        DaprClient dapr, ILogger<Program> log, CancellationToken ct) =>
    {
        try
        {
            if (await idempotency.AlreadyProcessedAsync(evt.MessageId, ct))   // step 3
                return Results.Ok(new { status = "SUCCESS" });

            await shipping.CreateShipmentAsync(evt.OrderId, ct);               // step 4
            await idempotency.MarkProcessedAsync(evt.MessageId, ct);
            return Results.Ok(new { status = "SUCCESS" });
        }
        catch (Exception ex)                                                    // step 6
        {
            switch (FailureClassifier.Classify(ex))                            // step 5
            {
                case FailureKind.Permanent:
                    // Keep the evidence ourselves, regardless of how DROP behaves on this version.
                    await dapr.PublishEventAsync("pubsub", "orders-parked",
                        new ParkedMessage(evt.MessageId, "orders", ex.GetType().Name, ex.Message), ct);
                    log.LogWarning(ex, "Permanent failure for {MessageId}; parked and dropped", evt.MessageId);
                    return Results.Ok(new { status = "DROP" });

                default:
                    log.LogWarning(ex, "Transient failure for {MessageId}; retrying", evt.MessageId);
                    return Results.Ok(new { status = "RETRY" });
            }
        }
    })
   .WithTopic("pubsub", "orders");

// Step 7.
app.MapPost("/orders/dead-letter", (JsonElement payload, ILogger<Program> log) =>
    {
        log.LogError("Dead-lettered order event: {Payload}", payload.GetRawText());
        return Results.Ok(new { status = "SUCCESS" });   // never RETRY from the DLQ handler
    })
   .WithTopic("pubsub", "orders-dlq");

app.Run();
```

For production, QuickCart prefers the **declarative** form, because routing changes without a redeploy and the dead-letter topic is visible in one place:

```yaml
apiVersion: dapr.io/v2alpha1
kind: Subscription
metadata:
  name: order-events
spec:
  pubsubname: pubsub
  topic: orders
  deadLetterTopic: orders-dlq            # a DLQ on every broker, Kafka included
  routes:
    rules:
      - match: 'event.type == "OrderConfirmed"'
        path: /orders/confirmed
      - match: 'event.type == "OrderCancelled"'
        path: /orders/cancelled
    default: /orders/unknown
scopes:
  - shipping-worker
```

Those `match` rules give you content-based routing on **every** broker, including Kafka, which has none natively. They run in the sidecar, so you pay for each delivery before it's discarded.

**Edge cases and exceptions:**

- **Check, work, mark is not atomic.** Two deliveries of one message arriving together both pass `AlreadyProcessedAsync` and both create a shipment. Make `CreateShipmentAsync` naturally idempotent (a unique constraint on the order ID), or insert the idempotency record first inside the same transaction as the work, as in [Chapter 2](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox).
- **The parking publish can fail.** If publishing to `orders-parked` throws inside the `catch`, the exception escapes and becomes an implicit RETRY. That is the safe direction (nothing is lost), but it can loop; alert on it.
- **`default: /orders/unknown` needs a handler.** A route with no endpoint returns 404, and the message is dropped. Give unknown events a real handler that parks them.

### 4. Resiliency as configuration, and the metric that makes it visible

```yaml
apiVersion: dapr.io/v1alpha1
kind: Resiliency
metadata:
  name: messaging-resiliency
spec:
  policies:
    retries:
      backoff:
        policy: exponential
        maxInterval: 30s
        maxRetries: 5
    circuitBreakers:
      failFast:
        maxRequests: 1                       # probes allowed when half-open
        interval: 30s
        timeout: 60s                         # how long the breaker stays open
        trip: consecutiveFailures > 10
  targets:
    components:
      pubsub:
        inbound:                             # delivering messages to your app
          retry: backoff
          circuitBreaker: failFast
        outbound:                            # publishing to the broker
          retry: backoff
```

> **Watch out!** Declarative retries are **silent by design**. A service can retry constantly and look perfectly healthy. QuickCart alerts on the sidecar's resiliency activation metrics (`dapr_resiliency_activations_total` and its relatives; check names for your version), alongside the pub/sub ingress and egress counts.

### 5. The Dapr outbox

**The algorithm in plain English:**

1. Configure a **transactional** state store with the outbox settings: which pub/sub component and topic to publish to.
2. In your code, write state through `ExecuteStateTransactionAsync`.
3. Dapr commits the state and the outgoing message **together**. If the publish can't happen, the state change doesn't stick.

```yaml
apiVersion: dapr.io/v1alpha1
kind: Component
metadata:
  name: orders-store
spec:
  type: state.postgresql            # must be a store that supports transactions: check the list
  version: v1
  metadata:
    - name: connectionString
      secretKeyRef: { name: orders-db, key: connectionString }
    - name: outboxPublishPubsub
      value: "pubsub"
    - name: outboxPublishTopic
      value: "orders"
```

```csharp
var order = new OrderState("QC-20417", "Confirmed", DateTimeOffset.UtcNow);

await dapr.ExecuteStateTransactionAsync("orders-store",
[
    new StateTransactionRequest(
        key: $"order|{order.OrderId}",
        value: JsonSerializer.SerializeToUtf8Bytes(order),
        operationType: StateOperationType.Upsert),
], cancellationToken: ct);
// The "orders" topic receives the change only if the write committed.
```

> **Watch out!** The Dapr outbox couples your persistence to Dapr's **state API**. If your data access is EF Core with a rich domain model, you'll usually keep your own outbox table and relay, exactly as in [Chapter 3](#messaging-outbox). The Dapr outbox shines for simple key/value state.

> **Boundary check:** the outbox guarantees the message is published if the state committed. It doesn't make the subscriber idempotent, and the relay can still publish a message twice after a crash, so consumers need the same idempotency key as always: put it in the state value, not the envelope.

### 6. Dapr on Azure Container Apps

On Container Apps, Dapr is **built in**. You don't install or upgrade a control plane. You declare components on the **environment**, scope them to apps, and switch Dapr on per app.

```bicep
// Shape only: check API versions against current Microsoft.App docs.
resource pubsub 'Microsoft.App/managedEnvironments/daprComponents@2024-03-01' = {
  parent: containerAppsEnv
  name: 'pubsub'
  properties: {
    componentType: 'pubsub.azure.servicebus.topics'
    version: 'v1'
    metadata: [
      { name: 'namespaceName', value: '${serviceBus.name}.servicebus.windows.net' }
      { name: 'azureClientId', value: notificationsIdentity.properties.clientId }
      { name: 'maxDeliveryCount', value: '5' }
    ]
    scopes: [ 'notifications-api', 'notifications-worker' ]
  }
}

resource notificationsWorker 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'notifications-worker'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${notificationsIdentity.id}': {} }
  }
  properties: {
    environmentId: containerAppsEnv.id
    configuration: {
      dapr: {
        enabled: true
        appId: 'notifications-worker'
        appPort: 8080
        appProtocol: 'http'
      }
    }
    template: {
      containers: [ {
        name: 'worker'
        image: '${acr.properties.loginServer}/notifications-worker:${imageTag}'
        resources: { cpu: json('0.5'), memory: '1Gi' }
      } ]
      // scale rules: see section 8
    }
  }
}
```

Give the identity the **Azure Service Bus Data Sender** and **Data Receiver** roles on the namespace (or on specific entities), and the component authenticates with no secret anywhere.

The pieces at a glance:

```mermaid
flowchart LR
  subgraph ENV["Container Apps environment"]
    api["notifications-api<br/>Container Apps, Dapr on"]
    worker["notifications-worker<br/>Container Apps, Dapr on"]
    comp["Dapr component pubsub<br/>declared once, scoped to both apps"]
  end
  mi["Managed identity<br/>Data Sender and Data Receiver roles"]
  sb["Service Bus namespace"]
  comp -.->|"tells each sidecar the broker"| api
  comp -.->|"tells each sidecar the broker"| worker
  api -->|"publish through the sidecar"| sb
  sb -->|"delivered through the sidecar"| worker
  mi -.->|"role assignment, no secret"| sb
```

### 7. Dapr on AKS

On AKS, install Dapr as a cluster **extension**, so Azure manages the control plane's lifecycle:

```bash
az k8s-extension create \
  --cluster-type managedClusters \
  --cluster-name qc-aks \
  --resource-group qc-rg \
  --name dapr \
  --extension-type Microsoft.Dapr
```

Then annotate each deployment. The annotations below are the ones that prevented QuickCart's startup and shutdown incidents:

```yaml
template:
  metadata:
    annotations:
      dapr.io/enabled: "true"
      dapr.io/app-id: "shipping-worker"
      dapr.io/app-port: "8080"
      dapr.io/sidecar-cpu-request: "50m"
      dapr.io/sidecar-memory-request: "64Mi"
      dapr.io/sidecar-memory-limit: "256Mi"
      dapr.io/block-shutdown-duration: "60s"     # let in-flight messages finish before daprd exits
  spec:
    terminationGracePeriodSeconds: 90            # longer than the slowest handler
```

> **Aha!** Budget the sidecar honestly. Tens of megabytes of memory and a slice of CPU per pod sounds like nothing until you multiply it by 1,000 replicas on Black Friday. At that scale, the abstraction alone costs **tens of gigabytes of memory**. Sometimes worth it. Always worth counting.

### 8. KEDA on Azure Container Apps

**The algorithm in plain English:**

1. Pick the metric: queue or subscription length for Service Bus.
2. Choose a **target per replica** from your handler's throughput: if one replica comfortably processes 20 messages within a scaling cycle, target 20.
3. Set `minReplicas` from latency needs (0 for batch, 1 or 2 for payments) and `maxReplicas` from **Little's Law and your tightest downstream limit**.
4. Add a **cron rule** to pre-warm before known peaks.
5. Authenticate the scaler with a **managed identity** where supported; otherwise a secret.

```bicep
template: {
  containers: [ /* ... */ ]
  scale: {
    minReplicas: 2            // payments: never cold
    maxReplicas: 60           // Little's Law + database session budget, not a round number
    rules: [
      {
        name: 'payment-commands-depth'
        custom: {
          type: 'azure-servicebus'
          metadata: {
            namespace: serviceBus.name
            queueName: 'payment-commands'
            messageCount: '20'          // target per replica
          }
          identity: paymentsIdentity.id // managed identity for the scaler: check API version support
        }
      }
      {
        name: 'black-friday-prewarm'
        custom: {
          type: 'cron'
          metadata: {
            timezone: 'Europe/Berlin'
            start: '0 17 * * *'         // set for the event window, then remove
            end: '0 2 * * *'
            desiredReplicas: '40'
          }
        }
      }
    ]
  }
}
```

> **Watch out!** Container Apps caps replicas per app; check the current limit before you plan a 1,000-replica night on a single app. QuickCart's thousand replicas were spread across forty apps, which is the right shape anyway.

**Edge cases and exceptions:**

- **The cron rule runs every day.** `0 17 * * *` means every evening, not "Black Friday". Without an expiry it quietly becomes the seven-week bill in the war stories below.
- **Several rules, one answer.** The app gets the **highest** replica count any rule asks for, so a cron floor of 40 overrides a quiet queue but never caps a busy one. `maxReplicas` remains the only ceiling.

### 9. KEDA on AKS, with workload identity

**The algorithm in plain English:**

1. Enable the **KEDA add-on**, the OIDC issuer and **workload identity** on the cluster.
2. Create a managed identity for KEDA with **read** access to the broker metrics (for Service Bus, a data receiver or owner role scoped as tightly as the scaler allows), and federate it with KEDA's operator service account.
3. Create a **TriggerAuthentication** that uses `azure-workload`.
4. Create a **ScaledObject** per consumer, with HPA **behaviour** tuned for fast scale-up and slow scale-down.

```bash
az aks update --resource-group qc-rg --name qc-aks \
  --enable-keda --enable-oidc-issuer --enable-workload-identity
```

```yaml
apiVersion: keda.sh/v1alpha1
kind: TriggerAuthentication
metadata:
  name: azure-workload-auth
  namespace: payments
spec:
  podIdentity:
    provider: azure-workload
    identityId: "<client-id-of-the-keda-identity>"
---
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: payments-worker
  namespace: payments
spec:
  scaleTargetRef:
    name: payments-worker
  pollingInterval: 10            # seconds between metric checks
  cooldownPeriod: 300            # how long at zero activity before scaling to zero
  minReplicaCount: 2
  maxReplicaCount: 60
  advanced:
    horizontalPodAutoscalerConfig:
      behavior:
        scaleUp:
          stabilizationWindowSeconds: 0
          policies:
            - type: Percent
              value: 100           # at most double every 15 seconds
              periodSeconds: 15
        scaleDown:
          stabilizationWindowSeconds: 300
          policies:
            - type: Percent
              value: 10            # shrink gently: every removal is settlement work
              periodSeconds: 60
  triggers:
    - type: azure-servicebus
      metadata:
        namespace: qc-sb-eu
        queueName: payment-commands
        messageCount: "20"
        activationMessageCount: "1"
      authenticationRef:
        name: azure-workload-auth
```

Triggers for the other brokers follow the same shape. Check every metadata name against the KEDA scaler docs for your version:

```yaml
# Kafka: lag-based, capped at the partition count
- type: kafka
  metadata:
    bootstrapServers: qc-kafka-bootstrap:9093
    consumerGroup: recommendations
    topic: clickstream.v1
    lagThreshold: "500"
    activationLagThreshold: "10"
    allowIdleConsumers: "false"      # never more replicas than partitions
  authenticationRef:
    name: kafka-sasl-auth

# Event Hubs: unprocessed events, measured from checkpoints
- type: azure-eventhub
  metadata:
    eventHubNamespace: qc-eh-eu
    eventHubName: clickstream
    consumerGroup: recommendations
    unprocessedEventThreshold: "500"
    checkpointStrategy: blobMetadata
    storageAccountName: qccheckpoints
    blobContainer: checkpoints
  authenticationRef:
    name: azure-workload-auth

# RabbitMQ: queue length
- type: rabbitmq
  metadata:
    protocol: amqp
    queueName: pick-lists
    mode: QueueLength
    value: "50"
  authenticationRef:
    name: rabbit-conn-auth
```

> **Aha!** For Kafka, the slow scale-down policy isn't cosmetic. Every replica removed triggers a **consumer-group rebalance**. Remove ten replicas in ten seconds and you get ten back-to-back rebalances, each pausing the group. Use cooperative-sticky assignment ([Chapter 5](#messaging-kafka)) and shrink gently.

> **Mini-challenge:** look at the `ScaledObject` above. Which setting does nothing at all, and why?
>
> <details><summary>Answer</summary>
>
> `cooldownPeriod: 300`. It only controls the scale from 1 replica back to **zero**, and `minReplicaCount: 2` means this worker never goes to zero. Scale-down between 60 and 2 replicas is governed by the HPA `scaleDown` behaviour instead. It's harmless, but a reader may think it slows scale-down, which it doesn't.
>
> </details>

### 10. Size it with arithmetic, guard it in code

The scaler's `maxReplicaCount` is one guard. Put the database guard **in the app**, so a misconfigured scaler can't take the database down:

```csharp
// Connection string, set per environment:
// "...;Max Pool Size=20;Connect Timeout=15;"
// 60 replicas × 20 = 1,200 connections: checked against the database tier's limit.

builder.Services.Configure<ServiceBusProcessorOptions>(o =>
{
    o.MaxConcurrentCalls = 16;          // ≤ Max Pool Size, so handlers never queue for a connection
    o.PrefetchCount = 0;                // prefetched messages hold locks while they wait
    o.MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5);
});
```

QuickCart's sizing sheet (the spreadsheet survived, but now it holds **formulas**, not hand-typed replica counts):

| Consumer | Peak rate | Time per item | Busy handlers | Per replica | maxReplicas | Tightest limit |
|---|---|---|---|---|---|---|
| payments-worker | 3,000/s | 0.2 s | 600 | 16 | 60 | Payments DB sessions |
| clickstream-sink | 90,000/s | batched | n/a | 1 partition | 120 | **Partition count** |
| notifications-worker | 2,500/s | 0.15 s | 375 | 32 | 20 | Email provider rate limit |
| pick-list-worker | 400/s | 0.5 s | 200 | 10 | 25 | Warehouse API |

### 11. Graceful scale-in in .NET

**The algorithm in plain English:**

1. On SIGTERM, **stop receiving** new messages.
2. **Finish and settle** everything in flight: complete, abandon or dead-letter on Service Bus; commit and **Close** on Kafka (Close leaves the group cleanly so the rebalance is fast); ack and cancel on RabbitMQ.
3. Make sure the .NET host waits long enough (`HostOptions.ShutdownTimeout`), and the platform waits longer still (`terminationGracePeriodSeconds`, and Dapr's block-shutdown duration if you use the sidecar).

```csharp
builder.Services.Configure<HostOptions>(o =>
{
    o.ShutdownTimeout = TimeSpan.FromSeconds(45);   // set explicitly; must be below Dapr's 60s block-shutdown
});

public sealed class PaymentsWorker(ServiceBusProcessor processor) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await processor.StartProcessingAsync(stoppingToken);
        try { await Task.Delay(Timeout.Infinite, stoppingToken); }
        catch (OperationCanceledException) { /* SIGTERM */ }
        finally
        {
            // Stops receiving, waits for in-flight handlers to settle their messages.
            await processor.StopProcessingAsync(CancellationToken.None);
        }
    }
}
```

The timeouts must nest, from the inside out: **slowest handler < `ShutdownTimeout` < Dapr block-shutdown duration < `terminationGracePeriodSeconds`**. Get the order wrong and the outer one kills the inner one mid-message.

> **Boundary check:** graceful shutdown settles the messages already in flight. It can't help a handler that is slower than the whole grace period; that message will be redelivered after the pod dies, so the handler still has to be idempotent.

Here's one replica being removed, in time order:

```mermaid
sequenceDiagram
  participant KD as KEDA and the HPA
  participant PL as Platform
  participant APP as Worker app
  participant SC as daprd sidecar
  participant BR as Broker
  KD->>PL: Scale in by one replica
  PL->>APP: SIGTERM
  PL->>SC: SIGTERM
  APP->>BR: Stop receiving new messages
  APP->>BR: Complete, commit or ack every in-flight message
  Note over APP: All within ShutdownTimeout
  Note over SC: Kept alive by the block-shutdown duration
  APP-->>PL: Exit cleanly
  Note over PL: Before terminationGracePeriodSeconds runs out
```

### Production guardrails

- [ ] Consumers scale on **queue length or lag**, never on CPU.
- [ ] Every `maxReplicas` is **calculated** with Little's Law and checked against the **tightest downstream limit**: database sessions, partitions, sessions, provider rate limits.
- [ ] **Connection pools are capped in the app**, so a scaler mistake can't exhaust the database.
- [ ] Kafka and Event Hubs consumers never exceed the **partition count**; Service Bus session consumers are sized by **active sessions**.
- [ ] Scale-up is fast; **scale-down is slow**; Kafka groups use cooperative-sticky assignment.
- [ ] Latency-critical consumers keep **minReplicas ≥ 1**; known peaks are **pre-warmed** with cron rules, which are removed afterwards.
- [ ] Shutdown timeouts **nest correctly** and every in-flight message is settled on scale-in.
- [ ] Dapr handlers **never throw**; they classify and return SUCCESS, RETRY or DROP explicitly.
- [ ] Idempotency uses **your own ID inside the payload**, never the CloudEvents `id`.
- [ ] Every topic has a documented **envelope decision**: CloudEvents or raw, agreed with every consumer.
- [ ] Every subscription has a **dead-letter topic** with a subscriber, an owner and an alert.
- [ ] Resiliency activations, sidecar restarts and component load failures are **alerted on**.
- [ ] Services that need replay, sessions, scheduling or routing use the **native SDK**, not Dapr.
- [ ] Brokers and the KEDA scaler authenticate with **managed or workload identity**, not connection strings.

## Hands-on lab

**Part 1: one app, two brokers, zero code changes.** About 45 minutes.

1. Install the Dapr CLI and run `dapr init`. It starts a local placement service and a few helper containers in Docker.
2. Start RabbitMQ:
   ```bash
   docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
   ```
3. Create `components/pubsub.yaml` using the RabbitMQ component from section 1, with `connectionString` set to `amqp://guest:guest@localhost:5672` for the lab.
4. Write a tiny publisher and the subscriber from section 3, then run each:
   ```bash
   dapr run --app-id order-api --resources-path ./components -- dotnet run --project Publisher
   dapr run --app-id shipping-worker --app-port 8080 --resources-path ./components -- dotnet run --project Subscriber
   ```
5. Publish a few events. In the RabbitMQ management UI, find the queue Dapr created, click **Get messages**, and look at the body. **There's the CloudEvents envelope.** Find your payload inside `data`, and note that the `id` is not yours.
6. Now swap `components/pubsub.yaml` for the Service Bus component (against a dev namespace, or the Service Bus emulator if its current status supports your scenario). Restart both apps. **No code changed.** Watch the same flow work.
7. Finally, make the subscriber throw an unhandled exception. Watch the sidecar log retry after retry. Then fix it to return an explicit `DROP` and confirm what your Dapr version does with dropped messages.

**Part 2: watch KEDA scale from zero.** About 30 minutes, on a dev Container Apps environment.

1. Deploy a simple Service Bus consumer as a Container App with `minReplicas: 0`, `maxReplicas: 10` and an `azure-servicebus` scale rule with `messageCount: 5`.
2. Check the replica count: `az containerapp replica list --name lab-worker --resource-group lab-rg`. It's zero.
3. Send 200 messages to the queue. Re-run the replica command every 15 seconds. Watch it go from 0 to 1 (activation) and then up toward 10.
4. Let the queue drain and wait out the cooldown. Watch it return to zero.

> **Mini-challenge:** set `maxReplicas` to 10 and give your consumer a database connection pool of 50 against a small dev database. Send 5,000 messages. Do you hit the database's connection limit before KEDA hits `maxReplicas`? Now apply the Little's Law sizing and cap the pool. That's the 1,000-pod meltdown, safely, at lab scale.
>
> <details><summary>Answer</summary>
>
> On most small dev tiers, yes: ten replicas with pools of 50 can ask for 500 connections, well above what a small database accepts (check your tier's limit). You'll see connection-refused errors before the scale-out finishes. With the pool capped at, say, 10 and handlers at or below the pool size, the worst case is 100 connections and the backlog simply drains more slowly.
>
> </details>

## Production war stories

### The sidecar that wasn't ready

After moving to Dapr, a handful of order-api pods failed their **first** publish after every deploy. The app started faster than `daprd`, and the first `PublishEventAsync` hit a sidecar that wasn't listening yet. Because the failure was in a fire-and-forget code path, a few `OrderConfirmed` events were silently lost on each rollout. **The fix:** wait for sidecar health at startup (section 2), route publishes through the outbox, and retry the first publishes.

### The component that loaded nothing

A typo in a secret name meant the `pubsub` component failed to load in one environment. The sidecar started, the app started, health checks passed, and **pub/sub simply did nothing**. No exceptions in the app, just a warning in the sidecar log nobody was reading. It ran like that for six hours in staging. **The lesson:** a component load failure must be an alert, not a log line. QuickCart now checks `kubectl get components` and the sidecar metadata endpoint in its deployment smoke test.

### The cron rule nobody removed

Chetan's pre-warm rule for Black Friday held payments at 40 replicas from 17:00 to 02:00. It was meant to be removed on the Monday. It wasn't, and it ran **every night for seven weeks**, quietly costing more than the original spreadsheet ever did. **The lesson:** temporary scale rules get an expiry date and an owner, like feature flags. Now they're created by a pipeline that removes them automatically.

### The upgrade that touched everything

A routine Dapr upgrade on AKS restarted the control plane and then, as teams redeployed, rolled new sidecars into every pod over two days. Two services hit a changed component default. **The lesson:** a Dapr upgrade is a **platform-wide change**, not a version bump. Test it in a staging cluster with every component in use, and roll it out in rings.

## Interview corner

**Why shouldn't you autoscale message consumers on CPU?**
Because consumers waiting on slow I/O use little CPU while the backlog grows. Scale on queue length or lag. See the [foundational interview bank](#messaging-interview-foundational).

**You have 40 consumer replicas and a Kafka topic with 12 partitions. What happens?**
At most 12 consume; 28 sit idle, and every scale event causes a rebalance. Cap replicas at the partition count (`allowIdleConsumers: false`), or increase partitions knowing it changes key-to-partition mapping. More in the [production interview bank](#messaging-interview-production).

**When would you put Dapr in front of your broker, and when would that be a mistake?**
Yes for polyglot estates, a genuinely undecided broker, or Kafka teams who want DLQs and an outbox without building them. No when you need replay, sessions, scheduling or routing, or for a single-language, single-broker team. The tell: reaching past Dapr for native features.

**What's the CloudEvents trap?**
Dapr wraps payloads in an envelope by default, which breaks native consumers on the same topic, and the envelope `id` changes on every publish, so it can't be an idempotency key.

**KEDA scaled your consumers and the database fell over. What went wrong, and how do you design it properly?**
`maxReplicas` was a guess, and connection pools weren't capped. Size with Little's Law against the tightest downstream limit, cap pools in the app, scale up fast and down slowly. The [principal interview bank](#messaging-interview-principal) has a full scaling design question.

## Check your understanding

1. A Dapr handler throws an unhandled exception. What does the sidecar do?

<details><summary>Answer</summary>

It sees a 500 and treats it as RETRY, so the message is redelivered under the resiliency policy. Catch everything and return an explicit status.

</details>

2. Why can't the CloudEvents `id` be your idempotency key?

<details><summary>Answer</summary>

Dapr generates a fresh one on every publish, so a republished duplicate looks brand new. Use your own deterministic ID inside the payload.

</details>

3. Your payments worker waits on PayGate at 5% CPU while the queue grows. What would a CPU-based autoscaler do, and what does KEDA do?

<details><summary>Answer</summary>

The CPU autoscaler sees calm and does nothing. KEDA reads the queue length and adds replicas.

</details>

4. A topic has 12 partitions and `allowIdleConsumers: false`. KEDA computes 30 replicas from lag. How many run?

<details><summary>Answer</summary>

Twelve. Extra replicas would sit idle and cause rebalances, so the scaler caps at the partition count.

</details>

5. You need Kafka replay and Service Bus sessions in one service. Dapr or native SDKs?

<details><summary>Answer</summary>

Native SDKs. Both are broker-defining features that Dapr's common API hides.

</details>

6. Put these in order, shortest first: `terminationGracePeriodSeconds`, slowest handler, `ShutdownTimeout`, Dapr block-shutdown duration.

<details><summary>Answer</summary>

Slowest handler, `ShutdownTimeout`, Dapr block-shutdown duration, `terminationGracePeriodSeconds`.

</details>

## Key takeaways

- **Dapr is a travel adapter**: one pub/sub API, the broker chosen in YAML. It gives you DLQs on every broker, declarative retries and circuit breakers, an outbox and cross-language tracing.
- **It's an intersection.** You lose replay and offset control on Kafka, sessions and scheduling on Service Bus, and routing and priority on RabbitMQ. Use it only when the reasons you chose your broker survive it.
- **Decide the CloudEvents question before the first message**, and never use the envelope `id` for idempotency.
- **Never let an exception escape a Dapr handler**: return SUCCESS, RETRY or DROP on purpose.
- **KEDA scales on the work waiting**, from zero to many, on Container Apps and AKS.
- **Autoscaling moves the bottleneck.** Partitions, sessions, broker throughput and, above all, **database connections** are the real ceilings. Size with Little's Law and cap pools in code.
- **Scale up fast, scale down slowly, pre-warm known peaks, and shut down gracefully.**

## Sources

- Dapr docs: [Pub/sub overview](https://docs.dapr.io/developing-applications/building-blocks/pubsub/pubsub-overview/), [Supported pub/sub components](https://docs.dapr.io/reference/components-reference/supported-pubsub/), [Dead letter topics](https://docs.dapr.io/developing-applications/building-blocks/pubsub/pubsub-deadletter/), [Raw messages](https://docs.dapr.io/developing-applications/building-blocks/pubsub/pubsub-raw/), [Resiliency overview](https://docs.dapr.io/operations/resiliency/resiliency-overview/), [Transactional outbox](https://docs.dapr.io/developing-applications/building-blocks/state-management/howto-outbox/), [Declarative, programmatic and streaming subscriptions](https://docs.dapr.io/developing-applications/building-blocks/pubsub/subscription-methods/)
- Microsoft Learn: [Dapr in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/dapr-overview), [Dapr extension for AKS](https://learn.microsoft.com/azure/aks/dapr), [Scaling in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/scale-app), [KEDA add-on for AKS](https://learn.microsoft.com/azure/aks/keda-about), [Workload identity on AKS](https://learn.microsoft.com/azure/aks/workload-identity-overview)
- KEDA docs: [Concepts: scaling deployments](https://keda.sh/docs/latest/concepts/scaling-deployments/), scalers for [Azure Service Bus](https://keda.sh/docs/latest/scalers/azure-service-bus/), [Apache Kafka](https://keda.sh/docs/latest/scalers/apache-kafka/), [Azure Event Hubs](https://keda.sh/docs/latest/scalers/azure-event-hub/), [RabbitMQ](https://keda.sh/docs/latest/scalers/rabbitmq-queue/), [Cron](https://keda.sh/docs/latest/scalers/cron/); [Azure Workload Identity authentication](https://keda.sh/docs/latest/authentication-providers/azure-ad-workload-identity/)
- CloudEvents: [CloudEvents specification](https://cloudevents.io/)
- Kubernetes docs: [Horizontal Pod Autoscaler: configurable scaling behaviour](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- MassTransit, NServiceBus and Wolverine project sites: check current licence terms before choosing
- John D. C. Little, "A Proof for the Queuing Formula: L = λW" (1961)
- Martin Kleppmann, *Designing Data-Intensive Applications*: partitioning and stream processing
