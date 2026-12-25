---
title: Chapter 9 · Dapr, KEDA and cloud-native consumers
track: Messaging
date: 2026-12-01
summary: How QuickCart stopped scaling forty consumers by spreadsheet, using Dapr as a sidecar abstraction over Service Bus, Kafka and RabbitMQ (and what that abstraction costs), and KEDA to scale consumers from zero to a thousand replicas on Azure Container Apps and AKS without melting the database.
---

4 workers. Then 8, 16, 32, because work is waiting. Every new worker is a good idea. Then something small at the very end can't take any more. After this page, you can add and remove consumers automatically, find that small thing first, and decide where Dapr helps.

## Learning objectives

After reading this page, you'll be able to:

- Explain what Dapr adds and what it takes away
- Set KEDA to scale on queue depth or lag
- Find the real limit when you add more consumers
- Fix scale-in so work is not cut off

## In short

**Dapr** is a sidecar (a helper program that runs next to your service). It gives every service one publish/subscribe API (a way to send and receive events). A YAML file says which real broker to use.

- Dapr gives you dead-letter topics, retries, circuit breakers, an outbox and tracing on every broker.
- It takes away the special features that make each broker different.

**KEDA** scales consumers (adds or removes copies) by **queue depth and lag** (how much work is waiting), not CPU. It can go down to zero and back up to hundreds of replicas.

Together they turn "forty services, three brokers, one spreadsheet" into a platform. But the real limits are still the broker's partitions and sessions, and your **database's connection limit**. No autoscaler can raise those.

> **Related tracks:** [Kubernetes and AKS: Ch 9 · Autoscaling pods, nodes and events](#k8s-autoscaling). Also [Kubernetes and AKS: Ch 11 · When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca).

## Words you need

| Word | Simple meaning |
|---|---|
| Sidecar | A helper program that runs next to your app |
| Broker | The server that stores and delivers messages |
| Consumer | The code that reads and handles messages |
| Replica | One running copy of a service |
| Pod | The unit Kubernetes runs. It holds one app copy and its helpers |
| Autoscaler | A tool that adds or removes replicas by itself |
| Queue depth / lag | How many messages are still waiting |
| Component | A Dapr YAML file that picks and configures the broker |
| CloudEvents envelope | A standard wrapper around your message data |
| Partition / session | A lane that keeps related messages in order |
| Cold start | The delay when a new copy starts from nothing |
| Connection pool | A set of database connections kept open and shared |
| Scaler | The KEDA part that reads one broker's numbers |
| Idempotency key | An ID that shows a repeat is the same message |

## The production crisis

It starts with a spreadsheet in version 7.

### Year 4: forty consumers, three brokers, one spreadsheet

By year 4, QuickCart runs **forty consumer services**. Checkout and payments use Azure Service Bus. Inventory, clickstream (page-click events) and recommendations use Kafka. Their move to Event Hubs is planned for after Black Friday. The NorthStar warehouses still use RabbitMQ.

Each team wrote its consumers in its own way. Three teams copied Amit's Service Bus handler from year 2, with its bugs. Two wrote their own Kafka retry loops, and one of them never ends. Every service has its own logging, its own retry settings and its own idea of a dead letter.

And scaling is done with a spreadsheet.

Suresh, the SRE lead, keeps it pinned in the war-room (incident) chat: **"Black Friday replica plan v7.xlsx"**. It has forty rows. For each service, it gives a replica count for "normal", "evening peak" and "Black Friday".

On the night, engineers raise the numbers by hand with `kubectl scale` and the Azure portal, row by row.

On Black Friday of year 3, this happened:

- **15:58**: traffic starts rising two hours earlier than last year. A TV advert caused it, and nobody told engineering about the advert.
- **16:20**: Service Bus `payment-commands` has 180,000 messages waiting. Kafka `clickstream` consumer lag is 40 minutes.
- **16:24**: Suresh's team scales services by hand, row by row. When they reach row 31, rows 1 to 10 need scaling again. Someone reads the numbers aloud, someone types, and someone keeps asking, "Which row are we on?" It does not look like a cloud platform at all.
- **17:05**: the backlog is finally cleared. Order confirmation emails arrived **47 minutes late**. Support got 6,000 "did my order go through?" tickets.
- **The next Tuesday**: Anjali, the payments lead, sees the bill. Eleven services were never scaled back down. They ran at Black Friday size for four days with no work.

At the review meeting, Suresh says: "We run a cloud platform the way people ran mainframes (big old computers) in 1985. And every team builds retries, dead letters and outboxes again, badly, three times over."

### The platform team's answer

Suresh suggests two things.

**One:** consumers should scale themselves, based on how much work is really waiting. That is **KEDA**.

**Two:** teams should not each build the messaging basics by hand. A platform should give them one way to publish and one way to subscribe. Dead letters, retries, circuit breakers and tracing should come free. That is **Dapr**.

Meera approves a trial. Three months later, half the services use it. Then three things go wrong, one soon after another.

### The CloudEvents surprise

The Notifications team moves its publisher to Dapr. It is a two-line change, and it works well. Their own Dapr-based subscriber is fine.

But Nisha's analytics pipeline also reads that topic. It is a **native** Kafka consumer (it uses the Kafka library directly, not Dapr). At 02:14, its DLQ-depth alert fires. Then it fires again. In ten minutes, 30,000 records are in the DLQ, all with reason `JsonException: missing required property 'orderId'`.

Nisha takes one record and looks at it. The payload (data) is not the `OrderConfirmed` event she expects. It is wrapped inside something else:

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

Dapr had wrapped every message in a **CloudEvents envelope**. Nobody told the analytics team, because nobody on the Notifications team knew.

There was a second, quieter bug. One team used the envelope's `id` as its **idempotency key**. Dapr makes a new `id` every time a message is published.

The outbox relay (the job that sends saved messages) published a batch again after a restart. Every duplicate looked new. Geeta got the "your order has shipped" email for QC-20417 **three times**.

### The 1,000-pod database meltdown

The second problem was worse. KEDA worked exactly as designed. At 18:00 on a busy Friday, the payments worker's queue grew. KEDA scaled the worker from 4 replicas to **340** in about four minutes.

Each replica had a database connection pool with a maximum of 100. Each replica ran 16 message handlers at once, and each handler held a connection. Within minutes, the payments database reached its session limit. It refused new connections. **Every** service that shared this database started to fail, including checkout.

KEDA had scaled the consumers. Nothing had scaled the database.

Meera says slowly, "So the autoscaler scaled us into an outage."

"It did exactly what we told it," Suresh says. "We told it the wrong thing."

## The core concept in plain English

A **sidecar** is a helper program that runs next to your service. You learn Dapr first, then KEDA and its limits.

> [!WARNING]
> More replicas can use up your database connections. Size the maximum and limit the pools.

### Dapr: the universal travel adapter

**In plain English:** Dapr is a helper program that runs next to your service and talks to the broker for it. Your code learns one way to publish and subscribe. A settings file decides which broker is on the other side.

**The everyday example:** when you travel abroad, you do not rewire your laptop for each country. You carry a **travel adapter**. Your laptop has one plug, and the adapter handles the wall socket.

But an adapter changes only the plug shape, not the voltage. Dapr changes the API, not how the broker behaves.

Delivery is still at-least-once, order is still what the broker gives, and a Service Bus lock still expires.

Dapr (the Distributed Application Runtime) is that travel adapter for distributed systems (systems made of many services). It runs as a **sidecar**, a small process called `daprd`. It sits beside your app, in the same Kubernetes pod or the same Container App.

Your app talks to the sidecar on `localhost` (the same machine), over HTTP or gRPC. The sidecar talks to the real systems.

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

It never names Kafka, RabbitMQ or Service Bus. A YAML file called a **component** decides which one `pubsub` means. Change the YAML and restart the pod. You are now on a different broker, with no rebuild of the code.

"Great, then we can forget the broker," Amit says.

"Only its library," Suresh says. "At 3 AM, somebody still reads the broker's own numbers."

Dapr has several **building blocks** (ready-made features). These ones are about messaging:

| Building block | What it does | Why a messaging team cares |
|---|---|---|
| **Pub/sub** | Publish and subscribe over any supported broker | The main subject of this chapter |
| **Bindings** | Start your code from, or send to, outside systems: queues, blobs, cron (timers), HTTP | A one-to-one alternative to pub/sub |
| **State store** | Key/value storage with transactions | Holds Dapr's **transactional outbox** |
| **Workflow** | Long-running steps written in code, that survive restarts | A saga engine (see [Chapter 8](#messaging-failures)) |
| **Actors** | Small objects that handle one request at a time | Order per item without partition keys |
| **Secrets, configuration, locks** | Helper services | Come with the sidecar |

Most teams use **pub/sub only**, and that is a sensible place to start.

> **Boundary check:** the sidecar is a second process in every pod. It has its own startup, memory, logs and upgrades.

**Edge cases and exceptions:**

- **Two processes, two lifecycles.** The app can start before `daprd` is listening. `daprd` can also exit before the app has finished its messages. Both happened to QuickCart (see the war stories). The fixes are a health wait at startup and a block-shutdown time at exit.
- **Every message goes through the sidecar.** If a tight CPU limit starves `daprd`, every publish and delivery slows down. Your app's own numbers still look fine. Give the sidecar resource requests and watch its delay separately.
- **Jobs and functions.** A short batch job may finish before its sidecar is even ready. Or the sidecar may keep running after the job ends. Short jobs usually work better with the native SDK (the broker's own library).

### The pub/sub building block: publish, subscribe and three answers

**Publishing** is one call: component name, topic name, data. Broker features that still work are passed as metadata (extra settings). The main one is `partitionKey`. It becomes the Kafka message key or the Service Bus `SessionId`, so order per order still works. For example, with the order ID as the key, "paid" for QC-20417 stays in front of "shipped".

**Subscribing** works the other way round from usual. You do not poll (ask again and again) and you do not open a receiver. **The sidecar calls your HTTP endpoint** with each message. Your consumer is a web handler. There are three ways to tell Dapr which endpoint handles which topic:

| Style | How it works | Best for |
|---|---|---|
| **Programmatic** | Your app offers `/dapr/subscribe`. In .NET, use `.WithTopic("pubsub", "orders")` on an endpoint | Small services, quick starts |
| **Declarative** | A `Subscription` YAML file, with routing rules and a dead-letter topic | Production: change routing without deploying again |
| **Streaming** | Your app opens a long connection to the sidecar and **pulls** messages | High-volume consumers that want to control the flow. Newer; check its status for your Dapr version |

Now comes the part everyone must understand. **Dapr decides what to do next from your HTTP response**. There is no "ack" (confirm) call:

| Your handler returns | Dapr does |
|---|---|
| `200 OK` with `{"status": "SUCCESS"}` | Confirms it. The message is done |
| `200 OK` with `{"status": "RETRY"}` | Delivers again, following the resiliency policy (the retry rules) |
| `200 OK` with `{"status": "DROP"}` | Throws it away and logs a warning |
| `404 Not Found` | Logs an error and **drops** it |
| Any other non-2xx status, or an uncaught error | Treats it as **RETRY** |

"And when my handler breaks, it gives no answer at all," Amit says. "It just throws an error."

"Dapr hears an answer," you say. "It hears 'try again'. Every time, for the same broken message."

Here is that talk between the sidecar and your handler:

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

> **Watch out!** That last row is a trap. An uncaught `NullReferenceException` becomes a 500. Dapr reads 500 as RETRY. The result is a retry loop that looks exactly like a broker problem. **Never let an error leave a Dapr handler.** Catch everything, classify it ([Chapter 8](#messaging-failures)), and return a clear status.

**One message, three endings.** Geeta's `OrderConfirmed` for QC-20417 reaches the shipping worker on three different days:

| Day | What the handler hits | It returns | What happens next |
|---|---|---|---|
| Monday | Nothing unusual | `SUCCESS` | Confirmed. One shipment is created |
| Tuesday | The warehouse API times out | `RETRY` | The retry policy waits and delivers again. The second try works |
| Wednesday | The data has no address (a producer bug) | `DROP`, after saving it aside | No retry loop. The saved copy waits for a person |

Your code decides the difference between Tuesday and Wednesday. Dapr only obeys.

> **Boundary check:** `RETRY` does not move the message aside. On Kafka, a message being retried blocks the partition behind it. A long retry policy on one bad record stops every order in that lane. Keep the retry policy for incoming messages short, and let the dead-letter topic take the rest.

**Edge cases and exceptions:**

- **A renamed route.** You move the handler from `/orders/confirmed` to `/orders/v2/confirmed` but forget to update the subscription. Dapr gets a 404 for every message, logs an error and drops them. Treat subscription routes like a public API, and set alerts on dropped counts.
- **The handler is slower than the sidecar will wait.** The Service Bus component renews locks for you. It also gives each delivery a time limit (`handlerTimeoutInSec`; check the default for your version). A slower handler counts as failed. The message is delivered again while the first try may still be running. That makes duplicates, as in [Chapter 2](#messaging-delivery).
- **Programmatic and declarative subscriptions for the same topic.** Two definitions for one topic and app are confusing at best. Pick one style per app.

> **Watch out!** When you return `DROP`, some Dapr versions and components send the message to your dead-letter topic, and others just delete it. **Test it on your version.** If you must keep a permanently failed message, do one of two things. Let retries run out into the dead-letter topic. Or publish it to your own parking topic before you return `DROP`.

### What Dapr gives you for free

These reasons for using Dapr go beyond easy broker changes. People often miss them:

- **A dead-letter topic on every broker**, with one line of YAML. On Service Bus and RabbitMQ it uses their built-in features. **On Kafka, it gives you something Kafka does not have**: the DLQ that Chapter 8 estimated at weeks of engineering.
- **Resiliency by configuration**: retries with exponential backoff (longer waits each time), timeouts and circuit breakers. The circuit breaker is very valuable, because hand-written consumers rarely have one.
- **The transactional outbox**: save data through Dapr in a transaction, and the message is published together with it. That is the [Chapter 3](#messaging-outbox) pattern without writing a relay.
- **Tracing across languages**: the trace ID travels in the envelope. A Go publisher and a .NET subscriber show in one trace.
- **mTLS** (encrypted, two-way checked connections) between sidecars, secret references in components, and **scopes**, so only named apps can see a component.
- **Bulk publish and subscribe** for high-volume paths (check their status for your version).

**The everyday example:** a serviced apartment. You could rent an empty flat and buy your own kettle, bedding and Wi-Fi router. The serviced one has them on day one, all the same model, all looked after by someone else.

You cannot choose your own kettle. For forty teams who kept buying broken ones, that is a fair deal.

Anjali reads the word "free" twice. "And who pays for it?"

"We do, with reviews, tests and upgrades," Suresh says. "We didn't write it. But it's still ours."

> **Boundary check:** a retry policy with wrong numbers fails as quietly as a hand-written retry loop with wrong numbers.

### The intersection problem: what you give up

Here is the hard truth. One API must work on Service Bus, Kafka, RabbitMQ, Redis Streams, NATS, Pulsar and more. It can only offer **what they all share**. For example, every one of them can deliver a message. Not every one can go back to last Friday. So the reason you chose your broker is often exactly what Dapr hides.

> **Aha!** **Dapr fits if it keeps the reasons you chose your broker. It fits badly if it hides them.** The two strongest reasons for one broker are Kafka replay and Service Bus sessions. Both exist only on one broker, so you lose both.

| You chose | Because of | Under Dapr |
|---|---|---|
| Kafka | Speed at large volume and cheap fan-out (many readers) | ✅ Kept |
| Kafka | **Replay**: reset offsets, process again from Tuesday | ❌ **Lost**: Dapr controls the offsets |
| Kafka | Exactly-once transactions inside Kafka | ❌ Lost: no transactional producer API |
| Kafka | Order by partition key | ✅ Kept, with `partitionKey` metadata |
| Service Bus | Managed, no broker to run | ✅ Kept, but now you run a sidecar |
| Service Bus | **Sessions and session state** | ⚠️ Newer Service Bus components can require sessions (a `requireSessions` metadata setting). Session state and fine control of session locks are not available. Check the component docs for your Dapr version |
| Service Bus | **Scheduled messages**, Defer (set aside), dead-letter with your own reason | ❌ Not properly supported: you get success/retry/drop |
| Service Bus | SQL subscription filters on the broker | ↔️ Replaced by sidecar routing rules: you pay for the delivery, then throw it away |
| RabbitMQ | Simple work queues, low delay | ✅ Fine |
| RabbitMQ | **Exchange types, routing keys, priority queues** | ❌ Lost: Dapr manages its own layout |
| Any | "We really do not know which broker yet" | ✅ **The strongest reason for Dapr** |

An earlier lesson in this course said: *"Don't build a lowest-common-denominator facade over your brokers."* (This means a layer that offers only what all brokers share.)
Dapr **is** such a layer. Is the rule wrong? No. Three things change the answer:

1. **You did not build it.** The warning is about the cost of building and looking after your own layer for ever. A tool kept up by a community is different.
2. **It gives more than easy broker changes.** DLQs on Kafka, retry settings, an outbox and tracing across languages are things you would build anyway.
3. **The warning still applies where it hurts.** You still lose the features that define each broker. Dapr just makes this trade clear.

**The everyday example:** a universal TV remote. It has the buttons every TV shares: power, volume, channel. It does not have your TV's special button. When you need that button, you pick up the original remote.

**A real request, with Dapr.** It is a Tuesday in year 4. A bug in the recommendations service has written bad scores since Friday. Nisha asks: "Can we process the clickstream again from Friday 09:00?"

- With the native Kafka consumer, you reset the offset for one consumer group. It takes a few minutes ([Chapter 5](#messaging-kafka/h-replay-moving-the-bookmark)).
- With the Dapr consumer, the sidecar controls the offsets. It has no "go back to Friday" call.

So you either reset offsets outside Dapr, or write a separate native replay job. Both mean working around Dapr.

> **Boundary check:** what Dapr supports differs per feature and per version. Components get new metadata options over time. A feature that was missing two releases ago may exist now, often as broker-specific metadata. Check the component reference for your version before you decide a feature is missing, and before you depend on one.

> **Mini-challenge:** the finance team wants invoices to go out at 06:00 local time in each country, using Service Bus scheduled messages. They also want to move the invoicing service to Dapr "like everyone else". What would you advise?
>
> <details><summary>Answer</summary>
>
> Keep invoicing on the native Service Bus SDK. Scheduled sending is a key broker feature that Dapr's pub/sub API does not properly support. The team would either lose it or go around Dapr to get it. That is the warning sign in the "when not to use" list below. Dapr can still serve the team's other, simpler topics.
>
> </details>

### The CloudEvents envelope

By default, Dapr wraps your data in a **CloudEvents** envelope. This is a standard for describing events from the CNCF (a cloud open-source group). Nisha's outage taught QuickCart four results:

1. **A consumer without Dapr on the same topic breaks.** It expects your data and receives an envelope. This is the biggest problem when some services use Dapr and some do not.
2. **The envelope `id` is useless as an idempotency key.** It is new on every publish. Keep your **own fixed ID inside the data** (the same input always gives the same ID).
3. **Messages get bigger** by a few hundred bytes. This does not matter for 10 KB orders. It matters for a 200-byte click event at 100,000 a second.
4. **The trace ID travels in the envelope**, which is really useful.

Here is Nisha's outage as one topic with two kinds of reader:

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

**The everyday example:** a sorting office puts every letter inside its own envelope, with a tracking label on front. People who use the office's letter-opener get the original letter out. Others do not open the outer envelope. They read the label and decide the letter makes no sense.

You can turn the envelope off for a message with `rawPayload: "true"`. The price is that you lose the tracing it carried. **Decide before the first message is sent.** Changing the envelope on a live topic is a breaking schema change ([Chapter 10](#messaging-schemas)).

> **Boundary check:** raw data (no envelope) fixes the reading problem, not the ID problem. A raw message still needs your own fixed ID in the data or a header. It also loses the trace ID, so add `traceparent` back yourself if you need the trace.

**Edge cases and exceptions:**

- **Raw on one side only.** The publisher sends raw, but a Dapr subscriber expects an envelope. You must tell the subscriber that the data is raw too (subscription metadata; check the names for your version). Agree the setting per topic, on both sides.
- **Two publishers, one topic.** A Dapr publisher and a native publisher on one topic make two different shapes. Every consumer must then handle both. This is how a "short-term" mixed state lasts for ever.
- **Routing on envelope fields.** Declarative routing rules check envelope fields such as `event.type`. If you switch a topic to raw, those rules may stop matching. Test routing after any envelope change.

> **Mini-challenge:** after Nisha's outage, one engineer suggests changing the analytics consumer to "just read `data` if the record has a `specversion` field". Good fix or bad fix?
>
> <details><summary>Answer</summary>
>
> As an emergency patch it is fine, and it stops the DLQ filling. As a permanent fix it is weak. It puts a guess about Dapr's envelope into a native consumer, and the next publisher change breaks it again. The lasting fix is an agreed envelope choice per topic, written in the schema contract. Either the publisher sends raw, or every consumer agrees to read CloudEvents.
>
> </details>

### KEDA: a thermostat that reads the queue

**In plain English:** KEDA counts the work waiting in the queue and sets the number of workers to match. With no work, that can be zero workers.

The normal Kubernetes autoscaler, the HPA (Horizontal Pod Autoscaler), scales on CPU and memory. For a message consumer, that is the wrong signal.

Think of a payments worker waiting for a slow PayGate API. Each handler is waiting on the network and uses almost **no CPU**. Meanwhile, the queue grows to a million messages. A CPU-based autoscaler sees 5% CPU and decides everything is calm. But you need ten times more workers right now.

> **Aha!** **Scale consumers on the work waiting, never on CPU.** Use queue length, consumer lag, or events not yet processed. A thermostat should read the room temperature, not the boiler's.

**KEDA** (Kubernetes Event-Driven Autoscaling) does exactly this. It has **scalers** that read a number directly from the source. Examples are Service Bus queue length, Kafka consumer lag and RabbitMQ queue depth. Others are Event Hubs unprocessed events, a timer, and many more. Azure Container Apps uses KEDA inside for its scale rules. AKS offers KEDA as a managed add-on.

KEDA and the HPA share the work:

1. At every **polling interval** (for example 10 to 30 seconds), KEDA asks the scaler for the number, such as "messages waiting in `payment-commands`".
2. **Activation (0 ↔ 1):** the deployment is at zero. When the number passes the **activation threshold**, KEDA creates the first replica. If the number stays below it for the whole **cooldown period**, KEDA goes back to zero.
3. **Scaling (1 ↔ N):** above one replica, KEDA gives the number to the HPA with a **target per replica**, for example "20 messages per replica". 2,000 waiting messages means 100 replicas, limited by **maxReplicas**.
4. The HPA's **behaviour policies** control how fast it scales up and down. For consumers, fast up and slow down is usually right.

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

> **Aha!** KEDA does not use Dapr. It reads the broker **directly**, so it needs its own login for Service Bus, Kafka or RabbitMQ. So at the autoscaler, you still see the real broker. That is fine. Just plan for it.

**A quiet Sunday, then an email campaign** (illustrative timings, with the section 9 settings: poll every 10 seconds, 20 messages per replica):

| Time | Messages waiting | What KEDA and the HPA do | Replicas |
|---|---|---|---|
| 06:00:00 | 0 | Nothing to do | 0 |
| 06:00:04 | 1,200 | Marketing sends a campaign. Nobody notices yet | 0 |
| 06:00:10 | 1,200 | A poll sees the backlog above activation: first replica | 1 |
| 06:00:25 | 1,150 | The HPA target says 58. The scale-up policy allows doubling | 2, then 4, 8, 16... |
| 06:01:30 | 300 | Replicas catch up. The wanted count falls | 32 |
| 06:07:00 | 0 | Slow scale-down begins | 32, going down |

The first message waited about ten seconds for KEDA to notice, plus the cold start. Every later message met a group of replicas that was already growing.

> **Boundary check:** KEDA sees **how much** work is waiting, not **how hard** it is. A thousand 50 ms messages and a thousand 30-second messages give the same replica count. If your messages differ that much, use different queues, or scale on a rate instead of a depth.

**Edge cases and exceptions:**

- **What the count includes.** The Service Bus scaler counts active messages. Scheduled, deferred and dead-lettered ones do not start scaling. A filling DLQ will never wake a consumer. That is correct, but it means DLQ depth needs its own alert.
- **Two clocks.** KEDA's polling interval and the HPA's own sync period both add delay. Polling every second does not make scaling instant, and it multiplies the calls to the broker.
- **At zero, the HPA is not involved.** KEDA alone decides to go from 0 to 1. A replica that starts, finds nothing and waits until the cooldown ends is normal, not a bug.

### The real ceilings: partitions, sessions, brokers and databases

The database meltdown taught QuickCart this: **autoscaling consumers moves the slow point. It does not remove it.** For example, 340 workers waited for the same database that 4 workers had used. Every group of consumers has hard limits:

| Ceiling | Why it exists | What happens if you scale past it |
|---|---|---|
| **Kafka and Event Hubs partition count** | In one consumer group, only one consumer can read a partition | Extra replicas do nothing, and every scale change starts a rebalance (partitions are shared out again) |
| **Service Bus sessions** | Only one receiver owns a session at a time | 40 replicas for 8 active order sessions leaves 32 doing nothing |
| **Broker capacity** | Service Bus messaging units, Event Hubs throughput or processing units, RabbitMQ node size | Throttling (slowing you down): server-busy errors, rising delay |
| **Broker connections** | Namespaces and nodes limit open connections (check your tier's quota) | New replicas cannot connect |
| **The database** | Azure SQL, PostgreSQL and Cosmos DB limit sessions, connections or throughput | The meltdown: everything sharing that database fails |
| **The downstream API** | PayGate has its own rate limit | 429 errors, then retries, then a flood of retries |

So how many consumers do you really need? **Little's Law** gives a quick answer:

```
concurrent work in progress = arrival rate × time per item
```

QuickCart's Black Friday payments peak is **3,000 payment commands a second**. Each takes **0.2 seconds**, mostly waiting.

```
3,000 × 0.2 = 600 handlers busy at any moment
600 handlers ÷ 16 handlers per replica = 38 replicas
add ~50% headroom for bursts → maxReplicas = 60
```

Now check the database. 60 replicas × a pool limited to **20** connections = **1,200** connections at most. Compare that with the database's documented session limit for its tier. Do it **before** Black Friday, not during it.

Here is the whole sizing chain, from arrival rate to the number the database must handle:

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

The first trial setup had `maxReplicaCount: 1000` "just to be safe" and a default pool size of 100. That allows up to 100,000 connections to a database that accepts only a small part of that.

> **Watch out!** `maxReplicas` is not a safety net. It is a **promise to the services you call**: the most load you will ever send them. For example, 60 replicas with 20 connections each promise the database at most 1,200. Work it out from Little's Law and the tightest downstream limit, not from a round number.

On Black Friday night, the whole system does reach about **a thousand replicas**. Clickstream uses 120 (one per partition), payments use 60, and notifications, recommendations, image processing and others use dozens each. Every number is calculated, not guessed.

**The everyday example:** a road widens from two lanes to ten, then narrows into one toll booth. A wider road does not get more cars past the booth. It only moves the queue to the booth and makes it longer. The database was QuickCart's toll booth.

> **Boundary check:** Little's Law is true when things are steady. Under overload, "time per item" is not fixed. When the database is full, each handler waits longer for a connection. So more handlers are busy, KEDA adds replicas, and the database gets even fuller. Size with the time per item you see **at peak load**, not on a quiet afternoon.

**Edge cases and exceptions:**

- **Retries raise the arrival rate.** At 3,000 commands a second, with 10% failing and retrying twice, the handlers really see about 3,600 a second. Use the number of tries in Little's Law, not the number of orders.
- **Shared databases need a shared budget.** If payments, checkout and refunds use one database, their pools add up. Services must agree how to split the session limit. It must not go to whoever scales first. For example, payments gets a large fixed part, and refunds a small one.
- **Averages hide the slow cases.** Use a high percentile for time per item. With a 0.2-second average and a 2-second p99, some handlers hold connections ten times longer than your quick sum assumes.

> **Mini-challenge:** the notifications worker peaks at 2,500 emails a second, 0.15 seconds each, 32 handlers per replica, `maxReplicas: 20` (the sizing sheet in section 10). Then the email provider announces a new limit of 2,000 sends a second (illustrative). Suresh says, "We only need 375 handlers, so 20 replicas is fine." Is the provider safe?
>
> <details><summary>Answer</summary>
>
> No. The peak itself, 2,500 a second, is already above the new limit. Also, twenty replicas with 32 handlers give 640 sends at once. At 0.15 seconds each, that is about 4,270 sends a second at full speed. Replicas limit how many run at once, not the rate. You have two choices:
>
> - Reduce handlers or replicas so that 2,000 ÷ (1 ÷ 0.15) is the limit (about 300 handlers at once, so about 9 replicas of 32).
> - Or add a rate limiter in your own code before the provider.
>
> In both cases, let the queue hold the rest.
>
> </details>

### When the scaler can't see the backlog

**In plain English:** an autoscaler decides how many copies of your app to run by reading the queue or stream. If it can't reach that source, it can't see the work waiting, so the count stays flat while the backlog grows.

**The everyday example:** a manager calls in more staff after looking at the queue through a window. Put up a wall, and the queue grows unseen.

The part that reads the source may not run where your code runs. A private endpoint lets your app in through your virtual network. It doesn't automatically let an outside scale controller in.

Check in this order:

1. Are messages processed at all? If yes, but by only a few instances, the app can reach the source and scaling is the suspect.
2. Did the problem start when public access was turned off?
3. Who reads the backlog on your hosting plan, and from which network?
4. Turn on the setting that lets scaling read private sources. On the Azure Functions Premium plan this is called **runtime scale monitoring**. Other plans differ, so check the current docs.
5. Give the identity that reads the metrics the rights it needs.

With KEDA, the scaler runs inside your cluster or environment. It still needs a network path, name lookup (DNS) and permission.

This shows where the two paths differ.

```mermaid
flowchart LR
  A["Your app"] -->|"private network"| H["Event Hubs"]
  S["Scale controller"] -.->|"blocked"| H
  S -->|"sets instance count"| A
```

**How you prove the fix:** publish a burst in a test system and watch the instance count rise.

**The mistake people make:** they raise the maximum instance count. The limit was never reached, so nothing changes.

### When adding consumers makes the delay worse

**In plain English:** in a consumer group, partitions are shared among the consumers. When one joins or leaves, they are shared out again. This is a **rebalance**, and reading can pause while it happens.

**The everyday example:** each time a new cashier arrives, all cashiers stop to redivide the queues. If someone arrives every minute, little gets served.

An eager scaler can cause this. Lag rises, it adds a pod, the pause raises lag, and it adds another. Then lag falls, it removes pods, and you pause again.

Look for a saw-tooth in lag, lined up with changes in the number of pods. Then calm it down:

1. Use cooperative rebalancing, so only the moved partitions stop.
2. Use static membership (a fixed name for each consumer), so a quick restart doesn't reshuffle the group.
3. Scale in slowly: wait longer before you remove pods.
4. Scale out in a few larger steps, not many tiny ones.
5. Keep a sensible minimum number of pods.
6. Never run more consumers than partitions. The extra ones do nothing.

For example, with numbers for illustration, a pause of 20 seconds every minute takes away a third of your working time. The same pause once an hour hardly matters.

**When scaling is still right:** if lag keeps climbing with a steady pod count, you do need more capacity.

**The mistake people make:** they lower the lag threshold to react sooner. That gives more scale events and more pauses.

### Cold starts, pre-warming and graceful scale-in

Scale-to-zero saves money, but the first message pays a price. It waits for KEDA's polling interval, then a pod to be scheduled, the image to download, .NET to start, the Dapr sidecar to start, and the broker connection. That is seconds to tens of seconds. **Measure yours.**

- For consumers where **speed is critical** (payment captures), keep `minReplicas` at 1 or 2. Scale-to-zero is for batch jobs and quiet nights at 3 AM.
- For **known peaks** (Black Friday, the TV advert), **pre-warm** (start copies early) with a cron scaler: "from 17:00 to 02:00, at least 40 replicas". KEDA uses the **highest** value of all triggers, so the queue rule can still scale above that minimum.

**The everyday example:** a restaurant that opens at 18:00 does not start cutting onions when the first guest sits down. It prepares at 17:00, because everyone knows when dinner is. Pre-warming is that preparation. Scale-to-zero is closing the kitchen on a quiet Monday.

**A cold start, timed** (illustrative, for a .NET worker with a Dapr sidecar):

- KEDA polls and notices: about 0 to 10 seconds.
- The pod is scheduled: 1 to 2 seconds, or 30 seconds or more if a new node (server) is needed.
- The image downloads: from 0 if already cached, up to tens of seconds.
- .NET and `daprd` start and the broker connection opens: 2 to 5 seconds.

A payment capture waiting behind all of this waits much longer than any buyer will.

- **Scale-in (removing copies) must be graceful.** When KEDA removes a replica, it gets SIGTERM (a "please stop" signal). It must stop receiving, **finish and settle the messages it holds**, commit offsets or close the session properly, and exit before the grace period ends. If not, every scale-in causes expired locks, repeat deliveries and Kafka rebalances.

> **Boundary check:** pre-warming only works for peaks you know about. A TV advert that nobody told engineering about is not on any timer. The queue rule and a sensible `minReplicas` must still handle the surprise.

**Edge cases and exceptions:**

- **Time zones and clock changes.** A cron rule in `Europe/Berlin` moves by an hour against UTC twice a year. Check that the time window still covers the peak in the week the clocks change.
- **Node capacity.** KEDA can ask for 40 replicas, but the cluster needs room for them. On AKS, the node autoscaler adds minutes. Pre-warm nodes too, or keep spare space.
- **Scale-in during a deploy.** A rollout and a scale-in can send SIGTERM at the same time. Graceful shutdown must handle both in the same way.

## How Service Bus, Kafka and RabbitMQ handle it

Under Dapr, each broker loses something different. Under KEDA, each one stops at a different ceiling.

### Under Dapr: one component each, different losses

| | Azure Service Bus | Kafka and Event Hubs | RabbitMQ |
|---|---|---|---|
| **Component type** | `pubsub.azure.servicebus.topics` or `.queues` | `pubsub.kafka` (Event Hubs through its Kafka endpoint, or `pubsub.azure.eventhubs`) | `pubsub.rabbitmq` |
| **Login on Azure** | Managed identity or workload identity: no connection string | SASL (a login method) for Kafka. Managed identity for the Event Hubs component | Connection string from a secret store |
| **Order** | `partitionKey` maps to SessionId (check session support for your version) | `partitionKey` maps to the message key | Not guaranteed across consumers |
| **DLQ** | Uses the built-in DLQ | **Dapr adds one**: a new ability | Uses a DLX |
| **What you lose** | Sessions, scheduling, Defer, your own dead-letter reasons, filters on the broker | Offset control, replay, transactions, fine rebalance settings | Exchange types, your own bindings, priority |
| **Verdict** | Fine for simple topics. Native SDK for sagas and scheduling | Great for "Kafka without the setup work". Native client for replay | Fine for work queues. Native client for routing |

### Under KEDA: one scaler each, different ceilings

| | Azure Service Bus | Kafka | Event Hubs | RabbitMQ |
|---|---|---|---|---|
| **Scaler** | `azure-servicebus` | `kafka` | `azure-eventhub` | `rabbitmq` |
| **Metric** | Active messages in a queue or subscription | Consumer-group lag | Unprocessed events, from checkpoints (saved read positions) | Queue length, or publish/deliver rate |
| **Target setting** | `messageCount` per replica | `lagThreshold` per replica | `unprocessedEventThreshold` | `mode` and `value` |
| **Hard limit** | Active **sessions**, if sessions are on | **Partitions**: `allowIdleConsumers: false` limits replicas to the partition count | **Partitions** | None from the broker. The services you call set the limit |
| **Gotcha** | Counts messages, not sessions: 40 pods for 8 sessions wastes 32 | Every scale change is a rebalance: use cooperative-sticky and slow scale-down | Lag is measured from **checkpoints**. Save them often, or KEDA scales too much | Message-rate mode needs the management API |
| **Login on Azure** | Workload or managed identity | SASL secret | Workload or managed identity (check metadata names) | Connection string secret |

> **Mini-challenge:** the Event Hubs clickstream consumer saves a checkpoint only once every 10 minutes "to save storage calls". Every evening KEDA scales it to the maximum, although the consumer keeps up. Why?
>
> <details><summary>Answer</summary>
>
> The Event Hubs scaler counts unprocessed events from the **checkpoints**. With a checkpoint every 10 minutes, up to 10 minutes of events look unprocessed, even after they are handled. So the scaler sees a huge "backlog" and adds replicas. Save a checkpoint every few seconds or every few thousand events. Then the lag KEDA sees matches the real lag.
>
> </details>

### Dapr vs the alternatives

Dapr is not the only way to stop forty teams writing retries again and again. For a team that mostly uses .NET, like QuickCart, it is not automatically the first choice.

| | **Dapr** | **MassTransit** | **NServiceBus** | **Wolverine** | **Raw SDKs + shared library** |
|---|---|---|---|---|---|
| **Form** | Sidecar process | .NET library | .NET library and tools | .NET library | Your own NuGet package |
| **Languages** | Any | .NET | .NET | .NET | Whatever you write |
| **Licence** | Open source (CNCF) | **v8 open source; v9 commercial: check current terms** | Commercial | Open source | Yours |
| **Retries, DLQ, outbox** | Built in, as configuration | Built in | Built in | Built in | You build them |
| **Sagas** | Workflow building block | Excellent state machines | Excellent | Good | You build them |
| **Broker's own features** | Only what all share | More: broker settings reachable | More | More | Everything |
| **Running cost** | A sidecar per pod plus a control plane (the managing services) | None | None | None | None |
| **Best when** | Many languages, a real need for several brokers or clouds | A .NET team that wants ready patterns without a sidecar | A .NET team that wants paid support | A .NET team that wants a light open-source option | One broker, a strong platform team |

"We write .NET," Amit says. "Why don't we take a .NET library, without a second process in every pod?"

"**Most** of us write .NET," you say. "The recommendations team writes Python, and the warehouse scanner gateway is in Go."

The several languages, plus "free Kafka DLQs", made them choose Dapr for **event-style** topics. They kept the native SDK for the payment sagas and for Nisha's replayable analytics.

> **Why containers with KEDA, and not Azure Functions?** Functions brings its trigger code and also goes to zero. For three small events, that's less work. QuickCart has forty consumers, written in .NET, Python and Go. A container takes each language and system package in the same way, and KEDA gives all of them the same scaling. **I'd change when** a consumer is small, rare and written in a language that Functions supports well. [Duel in detail](#why-container-apps/h-container-apps-or-functions)

> **Boundary check:** the table compares how you write consumers, not how you run brokers. None of these options sets the partition count or `maxReplicas`, or protects the database. Whatever you choose, KEDA's limits and Little's Law still apply.

### When to use Dapr, and when not to

**Use Dapr when:**

- You have **many languages**: one messaging API across .NET, Python and Go has real value.
- You **really need several brokers or clouds**, not just "maybe one day".
- **You truly do not know the broker yet**: start with RabbitMQ in a container, and change one YAML line later.
- You use Kafka and want **DLQs, retries and an outbox** that you would otherwise build.
- You want **other building blocks** too: state, secrets, workflow. Then the sidecar cost is shared across them.
- You use **Azure Container Apps**, where Dapr is built in and you do not run the control plane.

**Don't use Dapr when:**

- You need the **special broker features**: replay, sessions, scheduling, routing, priority.
- You use **one language and one broker** and do not plan to change. You pay for a sidecar and never use its portability.
- **Speed is critical**: the step through the sidecar is small, but it happens on every message.
- The **team is small**: one more system to upgrade and one more place to look during incidents.
- **Services without Dapr share your topics** and you have not settled the CloudEvents question.

> **Aha!** **The sign that Dapr costs more than it saves: you use Dapr, but go around it to reach broker features.** For example, someone adds a Kafka client next to `DaprClient` to reset offsets. Or someone uses the Service Bus SDK to get sessions. Then remove Dapr **from that service**. That is not failure. It is useful information.

> **Mini-challenge:** the NorthStar warehouse team asks a question. They use only .NET and RabbitMQ, with priority queues for urgent pick lists. They plan to leave RabbitMQ next year. Should they adopt Dapr now, "so the migration is just a YAML change"? What do you tell them?
>
> <details><summary>Answer</summary>
>
> Not for the priority-queue flows. Dapr removes priority, so they would lose it today to save work later. The migration argument is real but smaller than it looks. The new broker's own features (sessions, partitions) will need design work anyway. A sensible split: Dapr for the plain work queues that will move without changes. The native client for the priority flows until the migration design decides what to do with them.
>
> </details>

## The Azure and C# implementation

You configure components, publish and subscribe in .NET, and set up scaling on Azure.

> [!IMPORTANT]
> Don't let an error escape a Dapr handler. Return SUCCESS, RETRY or DROP on purpose.

> All code is **the general shape only: check names against the version you install** (`Dapr.Client`, `Dapr.AspNetCore`, KEDA scaler metadata, Container Apps API versions).

### 1. One component per broker

**The steps in plain English:**

1. Give the component the same name everywhere (`pubsub`). Your code uses the name, never the broker.
2. Use **identity, not secrets**: managed or workload identity for Service Bus and Event Hubs. Where you must use a password, point to a secret store.
3. Put the **safe settings** from earlier chapters into the component: max delivery count, lock time, prefetch, no requeue without thought.
4. **Scope** (limit) each component to the apps that need it.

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

> **Try this yourself:** keep all four files in one folder and compare them. The application code that uses `pubsub` does not change at all. That difference **is** the whole selling point of Dapr. It is also the list of things you still need to know about each broker.

### 2. Publishing with `DaprClient`

**The steps in plain English:**

1. Inject `DaprClient`. It talks to the sidecar, not to a broker.
2. Put **your own fixed message ID** inside the data. Never depend on the envelope's `id`.
3. Set `partitionKey` when order matters, so one order's events stay in order.
4. Do not assume the sidecar is ready at startup. Wait for it, and retry the first publishes.
5. Use **bulk publish** for high-volume paths. Use `rawPayload` **only** when consumers without Dapr share the topic.
6. For "save to the database and publish", use the **outbox** (section 5). Never just write to both one after the other (a dual write).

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

**The steps in plain English:**

1. Turn on CloudEvents unwrapping (removing the envelope) and the subscription handler when the app starts.
2. Connect each topic to an endpoint, or declare it in YAML.
3. In the handler, check the **business idempotency key** first.
4. Do the work. Return **SUCCESS**.
5. On failure, classify it. Transient → **RETRY** (the resiliency policy decides when). Permanent → **DROP**, after you save the message aside if you need to keep it.
6. **Catch everything.** An uncaught error means RETRY, even if you did not intend it.
7. Subscribe to the dead-letter topic too. Always return SUCCESS from that handler, so nothing loops.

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

For production, QuickCart prefers the **declarative** form. You can change routing without deploying again, and you can see the dead-letter topic in one place:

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

Those `match` rules give you routing by message content on **every** broker, including Kafka, which has none built in. The rules run in the sidecar, so you pay for each delivery before it is thrown away.

**Edge cases and exceptions:**

- **Check, work, mark is not one step.** Two copies of one message arrive together. Both pass `AlreadyProcessedAsync` and both create a shipment. Make `CreateShipmentAsync` safe to repeat (a unique constraint on the order ID). Or save the idempotency record first, in the same transaction as the work, as in [Chapter 2](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox).
- **The parking publish can fail.** If publishing to `orders-parked` fails inside the `catch`, the error escapes and becomes a RETRY. This is the safe direction, because nothing is lost. But it can loop, so set an alert.
- **`default: /orders/unknown` needs a handler.** A route with no endpoint returns 404, and the message is dropped. Give unknown events a real handler that saves them aside.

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

> **Watch out!** Declarative retries are **silent on purpose**. A service can retry all the time and still look healthy. For example, the shipping worker needs three tries for every order, and its screen stays green. QuickCart sets alerts on the sidecar's resiliency activation metrics (`dapr_resiliency_activations_total` and similar ones; check names for your version). It also watches the pub/sub incoming and outgoing counts.

### 5. The Dapr outbox

**The steps in plain English:**

1. Set up a **transactional** state store with the outbox settings: which pub/sub component and topic to publish to.
2. In your code, write state (data) with `ExecuteStateTransactionAsync`.
3. Dapr saves the state and the outgoing message **together**. If the publish cannot happen, the state change is not kept.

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

> **Watch out!** The Dapr outbox ties your data storage to Dapr's **state API**. If you use EF Core with a detailed domain model (business classes), you will usually keep your own outbox table and relay, as in [Chapter 3](#messaging-outbox). The Dapr outbox is great for simple key/value data.

> **Boundary check:** the outbox guarantees that the message is published if the state was saved. It does not make the receiver idempotent. After a crash, the relay can still publish a message twice. So consumers need the same idempotency key as always. Put it in the state value, not the envelope.

### 6. Dapr on Azure Container Apps

On Container Apps, Dapr is **built in**. You do not install or upgrade a control plane. You declare components on the **environment**, limit them to certain apps, and switch Dapr on for each app.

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

Give the identity the **Azure Service Bus Data Sender** and **Data Receiver** roles on the namespace (or on specific queues and topics). Then the component logs in with no secret anywhere.

The parts in one picture:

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

On AKS, install Dapr as a cluster **extension**. Then Azure manages installing and upgrading the control plane:

```bash
az k8s-extension create \
  --cluster-type managedClusters \
  --cluster-name qc-aks \
  --resource-group qc-rg \
  --name dapr \
  --extension-type Microsoft.Dapr
```

Then add annotations (settings) to each deployment. The ones below stopped QuickCart's startup and shutdown incidents:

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

> **Aha!** Count the sidecar's cost honestly. Tens of megabytes of memory and a little CPU per pod sounds like nothing. Multiply by 1,000 replicas on Black Friday. At that size, the sidecars alone need **tens of gigabytes of memory**. Sometimes it is worth it. It is always worth counting.

### 8. KEDA on Azure Container Apps

**The steps in plain English:**

1. Pick the number to scale on: queue or subscription length for Service Bus.
2. Choose a **target per replica** from your handler's speed. If one replica easily handles 20 messages in one scaling cycle, use 20.
3. Set `minReplicas` from your speed needs (0 for batch, 1 or 2 for payments). Set `maxReplicas` from **Little's Law and your tightest downstream limit**.
4. Add a **cron rule** (timer) to pre-warm before known peaks.
5. Let the scaler log in with a **managed identity** where supported. If not, use a secret.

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

> **Watch out!** Container Apps limits replicas per app. Check the current limit before you plan a 1,000-replica night on one app. QuickCart's thousand replicas were spread over forty apps, which is the right design anyway.

**Edge cases and exceptions:**

- **The cron rule runs every day.** `0 17 * * *` means every evening, not only "Black Friday". Without an end date, it becomes the seven-week bill in the war stories below, and nobody notices.
- **Several rules, one answer.** The app gets the **highest** replica count that any rule asks for. So a cron minimum of 40 wins over a quiet queue, but never limits a busy one. `maxReplicas` is still the only upper limit.

### 9. KEDA on AKS, with workload identity

**The steps in plain English:**

1. Turn on the **KEDA add-on**, the OIDC issuer and **workload identity** on the cluster.
2. Create a managed identity for KEDA with **read** access to the broker numbers. For Service Bus, this is a data receiver or owner role, as narrow as the scaler allows. Connect (federate) it with KEDA's operator service account.
3. Create a **TriggerAuthentication** that uses `azure-workload`.
4. Create a **ScaledObject** for each consumer. Set the HPA **behaviour** for fast scale-up and slow scale-down.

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

Triggers for the other brokers have the same shape. Check every metadata name in the KEDA scaler docs for your version:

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

> **Aha!** For Kafka, the slow scale-down policy really matters. Every removed replica starts a **consumer-group rebalance**. Remove ten replicas in ten seconds and you get ten rebalances in a row, and each one pauses the group. Use cooperative-sticky assignment ([Chapter 5](#messaging-kafka)) and shrink slowly.

> **Mini-challenge:** look at the `ScaledObject` above. Which setting does nothing at all, and why?
>
> <details><summary>Answer</summary>
>
> `cooldownPeriod: 300`. It only controls the step from 1 replica back to **zero**. This worker has `minReplicaCount: 2`, so it never goes to zero. Scale-down between 60 and 2 replicas is controlled by the HPA `scaleDown` behaviour. The setting does no harm, but a reader may think it slows scale-down, and it does not.
>
> </details>

### 10. Size it with arithmetic, guard it in code

The scaler's `maxReplicaCount` is one protection. Put a database protection **in the app** too. Then a wrong scaler setting cannot break the database:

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

"I thought KEDA killed the spreadsheet," Meera says.

"Only the typing," Suresh says. "Nobody reads row 31 aloud any more. But somebody still has to calculate the maximum."

So QuickCart's sizing sheet now has **formulas**, not replica counts typed by hand:

| Consumer | Peak rate | Time per item | Busy handlers | Per replica | maxReplicas | Tightest limit |
|---|---|---|---|---|---|---|
| payments-worker | 3,000/s | 0.2 s | 600 | 16 | 60 | Payments DB sessions |
| clickstream-sink | 90,000/s | batched | n/a | 1 partition | 120 | **Partition count** |
| notifications-worker | 2,500/s | 0.15 s | 375 | 32 | 20 | Email provider rate limit |
| pick-list-worker | 400/s | 0.5 s | 200 | 10 | 25 | Warehouse API |

### 11. Graceful scale-in in .NET

**The steps in plain English:**

1. On SIGTERM, **stop receiving** new messages.
2. **Finish and settle** every message you hold. On Service Bus: complete, abandon or dead-letter. On Kafka: commit and **Close** (Close leaves the group properly, so the rebalance is fast). On RabbitMQ: ack and cancel.
3. Make sure the .NET host waits long enough (`HostOptions.ShutdownTimeout`). The platform must wait even longer (`terminationGracePeriodSeconds`, and Dapr's block-shutdown duration if you use the sidecar).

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

The timeouts must fit inside each other, from inner to outer: **slowest handler < `ShutdownTimeout` < Dapr block-shutdown duration < `terminationGracePeriodSeconds`**. If the order is wrong, the outer one kills the inner one in the middle of a message.

> **Boundary check:** graceful shutdown finishes the messages you already hold. It cannot help a handler that is slower than the whole grace period. That message will be delivered again after the pod dies. So the handler still has to be idempotent.

Here is one replica being removed, step by step:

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

Nisha looks for one line first: the envelope decision, "agreed with every consumer".

"Does that include people who don't use Dapr?"

"They come first," you say. "For everybody else, the two-line change worked."

- [ ] Consumers scale on **queue length or lag**, never on CPU.
- [ ] Every `maxReplicas` is **calculated** with Little's Law and checked against the **tightest downstream limit**: database sessions, partitions, sessions, provider rate limits.
- [ ] **Connection pools are limited in the app**, so a scaler mistake cannot use up the database.
- [ ] Kafka and Event Hubs consumers never go above the **partition count**. Service Bus session consumers are sized by **active sessions**.
- [ ] Scale-up is fast and **scale-down is slow**. Kafka groups use cooperative-sticky assignment.
- [ ] Consumers where speed is critical keep **minReplicas ≥ 1**. Known peaks are **pre-warmed** with cron rules, which are removed afterwards.
- [ ] Shutdown timeouts **fit inside each other**, and every held message is settled on scale-in.
- [ ] Dapr handlers **never throw**. They classify and return SUCCESS, RETRY or DROP clearly.
- [ ] Idempotency uses **your own ID inside the data**, never the CloudEvents `id`.
- [ ] Every topic has a written **envelope decision**: CloudEvents or raw, agreed with every consumer.
- [ ] Every subscription has a **dead-letter topic** with a subscriber, an owner and an alert.
- [ ] There are **alerts** on resiliency activations, sidecar restarts and component load failures.
- [ ] Services that need replay, sessions, scheduling or routing use the **native SDK**, not Dapr.
- [ ] Brokers and the KEDA scaler log in with **managed or workload identity**, not connection strings.

## Hands-on lab

**Part 1: one app, two brokers, no code changes.** About 45 minutes.

1. Install the Dapr CLI and run `dapr init`. It starts a local placement service (used by actors) and a few helper containers in Docker.
2. Start RabbitMQ:
   ```bash
   docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
   ```
3. Create `components/pubsub.yaml` with the RabbitMQ component from section 1. For the lab, set `connectionString` to `amqp://guest:guest@localhost:5672`.
4. Write a small publisher and the subscriber from section 3, then run each one:
   ```bash
   dapr run --app-id order-api --resources-path ./components -- dotnet run --project Publisher
   dapr run --app-id shipping-worker --app-port 8080 --resources-path ./components -- dotnet run --project Subscriber
   ```
5. Publish a few events. In the RabbitMQ management UI, find the queue Dapr created, click **Get messages**, and look at the body. **There is the CloudEvents envelope.** Find your data inside `data`, and see that the `id` is not yours.
6. Now change `components/pubsub.yaml` to the Service Bus component (with a dev namespace, or the Service Bus emulator if it currently supports your case). Restart both apps. **No code changed.** Watch the same flow work.
7. Last, make the subscriber throw an error that nothing catches. Watch the sidecar log retry after retry. Then fix it to return a clear `DROP`, and check what your Dapr version does with dropped messages.

**Part 2: watch KEDA scale from zero.** About 30 minutes, on a dev Container Apps environment.

1. Deploy a simple Service Bus consumer as a Container App with `minReplicas: 0`, `maxReplicas: 10` and an `azure-servicebus` scale rule with `messageCount: 5`.
2. Check the replica count: `az containerapp replica list --name lab-worker --resource-group lab-rg`. It is zero.
3. Send 200 messages to the queue. Run the replica command again every 15 seconds. Watch it go from 0 to 1 (activation) and then up toward 10.
4. Let the queue empty and wait for the cooldown to end. Watch it go back to zero.

> **Mini-challenge:** set `maxReplicas` to 10. Give your consumer a database connection pool of 50 against a small dev database. Send 5,000 messages. Do you reach the database's connection limit before KEDA reaches `maxReplicas`? Now size it with Little's Law and limit the pool. This is the 1,000-pod meltdown, safely, at small size.
>
> <details><summary>Answer</summary>
>
> On most small dev tiers, yes. Ten replicas with pools of 50 can ask for 500 connections, far more than a small database accepts (check your tier's limit). You will see "connection refused" errors before the scale-out finishes. Limit the pool to 10, for example, with handlers at or below the pool size. Then the worst case is 100 connections, and the backlog just empties more slowly.
>
> </details>

## Production war stories

Four small surprises. In none of them did a broker fail.

### The sidecar that wasn't ready

After moving to Dapr, some order-api pods failed their **first** publish after every deploy. The app started faster than `daprd`, so the first `PublishEventAsync` reached a sidecar that was not listening yet. The failure happened in fire-and-forget code (nobody waited for the result).

So a few `OrderConfirmed` events were lost without any sign on each rollout. **The fix:** wait for the sidecar to be healthy at startup (section 2), send publishes through the outbox, and retry the first publishes.

### The component that loaded nothing

A typing mistake in a secret name stopped the `pubsub` component from loading in one environment. The sidecar started, the app started and health checks passed. But **pub/sub simply did nothing**.

The app showed no errors, only a warning in the sidecar log that nobody read. It ran like that for six hours in staging. **The lesson:** a component load failure must raise an alert, not just a log line.

QuickCart now checks `kubectl get components` and the sidecar metadata endpoint in its deployment smoke test (a quick basic test).

### The cron rule nobody removed

Suresh's pre-warm rule for Black Friday kept payments at 40 replicas from 17:00 to 02:00. Someone should have removed it on Monday. Nobody did.

It ran **every night for seven weeks** and cost more than the old spreadsheet method ever did. **The lesson:** short-term scale rules need an end date and an owner, like feature flags. Now a pipeline creates them and removes them automatically.

### The upgrade that touched everything

A normal Dapr upgrade on AKS restarted the control plane. Then, as teams deployed again over two days, every pod got a new sidecar. Two services hit a changed component default.

**The lesson:** a Dapr upgrade changes the **whole platform**, not just a version number. Test it in a staging cluster with every component you use, and release it in stages (rings).

## Interview corner

Use this section to practise. Read each question, try your own answer, then compare.

**Why shouldn't you autoscale message consumers on CPU?**
Because consumers waiting on slow I/O use little CPU while the backlog grows. Scale on queue length or lag. See the [foundational interview bank](#messaging-interview-foundational).

**You have 40 consumer replicas and a Kafka topic with 12 partitions. What happens?**
At most 12 consume and 28 do nothing, and every scale change causes a rebalance. Limit replicas to the partition count (`allowIdleConsumers: false`). Or add partitions, knowing that this changes which partition each key goes to. More in the [production interview bank](#messaging-interview-production).

**When would you put Dapr in front of your broker, and when would that be a mistake?**
Use it for systems in many languages, or when the broker is not decided yet. Use it when Kafka teams want DLQs and an outbox without building them. Do not use it when you need replay, sessions, scheduling or routing. Do not use it for a team with one language and one broker. The warning sign: going around Dapr to reach broker features.

**What's the CloudEvents trap?**
By default, Dapr wraps data in an envelope. This breaks native consumers on the same topic. The envelope `id` also changes on every publish, so it cannot be an idempotency key.

**KEDA scaled your consumers and the database fell over. What went wrong, and how do you design it properly?**
`maxReplicas` was a guess, and connection pools had no limit. Size with Little's Law against the tightest downstream limit, limit pools in the app, and scale up fast and down slowly. The [principal interview bank](#messaging-interview-principal) has a full scaling design question.

## Check your understanding

1. A Dapr handler throws an error that nothing catches. What does the sidecar do?

<details><summary>Answer</summary>

It sees a 500 and treats it as RETRY, so the message is delivered again under the resiliency policy. Catch everything and return a clear status.

</details>

2. Why can't the CloudEvents `id` be your idempotency key?

<details><summary>Answer</summary>

Dapr makes a new one on every publish, so a duplicate that is published again looks new. Use your own fixed ID inside the data.

</details>

3. Your payments worker waits on PayGate at 5% CPU while the queue grows. What would a CPU-based autoscaler do, and what does KEDA do?

<details><summary>Answer</summary>

The CPU autoscaler sees that everything is calm and does nothing. KEDA reads the queue length and adds replicas.

</details>

4. A topic has 12 partitions and `allowIdleConsumers: false`. KEDA computes 30 replicas from lag. How many run?

<details><summary>Answer</summary>

Twelve. Extra replicas would do nothing and cause rebalances, so the scaler stops at the partition count.

</details>

5. You need Kafka replay and Service Bus sessions in one service. Dapr or native SDKs?

<details><summary>Answer</summary>

Native SDKs. Both are special broker features that Dapr's shared API hides.

</details>

6. Put these in order, shortest first: `terminationGracePeriodSeconds`, slowest handler, `ShutdownTimeout`, Dapr block-shutdown duration.

<details><summary>Answer</summary>

Slowest handler, `ShutdownTimeout`, Dapr block-shutdown duration, `terminationGracePeriodSeconds`.

</details>

## Key takeaways

- **Dapr is a travel adapter**: one pub/sub API, with the broker chosen in YAML. It gives you DLQs on every broker, retry settings, circuit breakers, an outbox and tracing across languages.
- **It only offers what all brokers share.** You lose replay and offset control on Kafka, sessions and scheduling on Service Bus, and routing and priority on RabbitMQ. Use it only when the reasons you chose your broker are still there.
- **Decide the CloudEvents question before the first message**, and never use the envelope `id` for idempotency.
- **Never let an error escape a Dapr handler**: return SUCCESS, RETRY or DROP on purpose.
- **KEDA scales on the work waiting**, from zero to many, on Container Apps and AKS.
- **Autoscaling moves the slow point.** Partitions, sessions, broker capacity and, above all, **database connections** are the real limits. Size with Little's Law and limit pools in code.
- **Scale up fast, scale down slowly, pre-warm known peaks, and shut down gracefully.**

## Next steps

- [Chapter 10 · Schemas, testing and migration](#messaging-schemas)
- [Chapter 11 · Operations and 3 AM war stories](#messaging-operations)
- [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures)

## Sources

- Dapr docs: [Pub/sub overview](https://docs.dapr.io/developing-applications/building-blocks/pubsub/pubsub-overview/), [Supported pub/sub components](https://docs.dapr.io/reference/components-reference/supported-pubsub/), [Dead letter topics](https://docs.dapr.io/developing-applications/building-blocks/pubsub/pubsub-deadletter/), [Raw messages](https://docs.dapr.io/developing-applications/building-blocks/pubsub/pubsub-raw/), [Resiliency overview](https://docs.dapr.io/operations/resiliency/resiliency-overview/), [Transactional outbox](https://docs.dapr.io/developing-applications/building-blocks/state-management/howto-outbox/), [Declarative, programmatic and streaming subscriptions](https://docs.dapr.io/developing-applications/building-blocks/pubsub/subscription-methods/)
- Microsoft Learn: [Dapr in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/dapr-overview), [Dapr extension for AKS](https://learn.microsoft.com/azure/aks/dapr), [Scaling in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/scale-app), [KEDA add-on for AKS](https://learn.microsoft.com/azure/aks/keda-about), [Workload identity on AKS](https://learn.microsoft.com/azure/aks/workload-identity-overview)
- KEDA docs: [Concepts: scaling deployments](https://keda.sh/docs/latest/concepts/scaling-deployments/), scalers for [Azure Service Bus](https://keda.sh/docs/latest/scalers/azure-service-bus/), [Apache Kafka](https://keda.sh/docs/latest/scalers/apache-kafka/), [Azure Event Hubs](https://keda.sh/docs/latest/scalers/azure-event-hub/), [RabbitMQ](https://keda.sh/docs/latest/scalers/rabbitmq-queue/), [Cron](https://keda.sh/docs/latest/scalers/cron/); [Azure Workload Identity authentication](https://keda.sh/docs/latest/authentication-providers/azure-ad-workload-identity/)
- CloudEvents: [CloudEvents specification](https://cloudevents.io/)
- Kubernetes docs: [Horizontal Pod Autoscaler: configurable scaling behaviour](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- MassTransit, NServiceBus and Wolverine project sites: check current licence terms before choosing
- John D. C. Little, "A Proof for the Queuing Formula: L = λW" (1961)
- Martin Kleppmann, *Designing Data-Intensive Applications*: partitioning and stream processing
- [Azure Functions networking options](https://learn.microsoft.com/en-us/azure/azure-functions/functions-networking-options)
