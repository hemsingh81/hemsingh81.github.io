---
title: Chapter 4 · Azure Service Bus, the enterprise workhorse
track: Messaging
date: 2026-12-01
summary: A deep dive into Azure Service Bus told through QuickCart's move to Premium, covering queues, topics, filters, PeekLock and lock renewal, settlement, sessions, scheduling, TTL, duplicate detection, transactions, geo options, security, monitoring and cost, with C# and Bicep for each.
---

Geeta is a loyal QuickCart customer. Today her email to support has one single word: "Really?" The team reads it, and nobody types anything for a full minute. After this page, you know what a worker really holds when it takes a message. And you can set up Azure Service Bus so that work isn't lost or done twice.

## Learning objectives

After reading this page, you'll be able to:

- Explain how PeekLock and message settlement work
- Fix lock expiry problems caused by slow work and prefetch
- Choose sessions, filters and duplicate detection where they fit
- Plan security, monitoring and geo-recovery for a namespace

## In short

Azure Service Bus is a **job board with leases** (time-limited claims), not a log (a permanent record). A message is a piece of work. The broker (the message server) gives it to one worker and **locks** it for a short time. It deletes the message only when that worker says "done".

Almost every Service Bus outage has the same cause. Somebody forgot that the lock is a lease that ends.

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration); [Observability and SRE: Ch 3 · Tracing across async boundaries](#sre-async-tracing).

You meet every feature that you'll use in production:

- queues, topics, filters, PeekLock, lock renewal and prefetch;
- the four ways to settle (finish) a message;
- sessions, scheduling, TTL (time to live), duplicate detection, auto-forwarding and transactions;
- large messages, throttling, geo-recovery, security, monitoring and cost.

You will see how Kafka and RabbitMQ handle the same problems. You also get the C# and Bicep to do it properly.

## Words you need

| Word | Simple meaning |
|---|---|
| Broker | The server that receives, stores and hands out messages |
| Queue | A line of messages. Each message goes to one worker |
| Topic | One message goes in. Each subscription gets its own copy |
| Lock | "This message is mine for a short time" |
| PeekLock | Take a message, keep it locked, and report the result later |
| Settle | Tell the broker what happened to a message |
| Dead-letter queue (DLQ) | A side queue for messages that cannot succeed |
| Prefetch | Download messages before your code asks for them |
| Session | Messages with the same ID, handled in order by one worker |
| TTL (time to live) | How long a message may wait before it expires |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once |
| Backlog | Messages that are still waiting |
| Throttling | The broker slows you down because you ask for too much |
| Pod | One running copy of your app in Kubernetes |

---

## The production crisis

Three surprises in one week, and not one error message.

### "Why did Geeta get four invoices?"

It is year two. QuickCart has grown too big for its first queues. The checkout events from [Chapter 1](#messaging-why) now go through a **Service Bus Premium** namespace (a container for queues and topics) called `qc-orders-sb-eu`. It has:

- four messaging units (blocks of capacity);
- a topic called `order-events`;
- a few subscriptions.

Since the double-charge disaster in [Chapter 2](#messaging-delivery), QuickCart uses idempotency keys (IDs that make repeats safe). Since the ghost shipments in [Chapter 3](#messaging-outbox), an outbox relay (a process that sends saved events) publishes every event. Everyone feels grown-up.

Then the end-of-quarter sale starts.

**09:00.** The sale opens. On the wall screen, the orders graph goes up steeply. Someone in marketing starts a countdown on the team chat.

Orders jump to about six times the normal level. The **invoice worker** listens to `PaymentCaptured`, creates a PDF invoice and emails it. It handles about 40 invoices a second and keeps up.

**09:12.** The PDF creator gets fonts and logos from a template service. That service becomes slow. A PDF that took 3 seconds now takes 25.

**09:14.** Amit, Checkout lead, writes in the incident channel:

> **Amit:** "Customer support is getting calls. People are receiving the same invoice two, three, four times."

**09:16.** Geeta, a loyal QuickCart customer, has four identical emails for order **QC-20417**. Each has a PDF. She sends all four to support with one word: *"Really?"*

Support copies her reply into the incident channel. Nobody types anything for a full minute.

**09:21.** Anjali, payments lead, joins and asks the most important question:

> **Anjali:** "Is the *payment capture* running more than once too?"

Yes, it is. The capture handler receives each message three or four times. But since Chapter 2, every capture sends an **idempotency key** to PayGate (the payment company). So PayGate just returns the first result for every repeat. **Nobody is charged twice.** The invoices had no such protection.

**09:40.** You open the worker settings and find the cause in four lines:

```csharp
PrefetchCount = 200,              // "tuned for throughput" six months ago
MaxConcurrentCalls = 8,
MaxAutoLockRenewalDuration = TimeSpan.Zero,   // renewal switched off
// queue lock duration: 60 seconds (the default)
```

Each worker holds 200 messages in its local buffer (a waiting area in memory). They are **already locked**, and the 60-second clock is running. Each PDF takes 25 seconds, and 8 run at a time.

So the last message in the buffer waits more than **ten minutes** before anyone handles it. Its lock ended nine minutes ago. The broker has already given it to another worker, and then to one more.

### The same week, two more surprises

**Wednesday.** The fraud team adds a `high-value-orders` subscription with a careful filter: `[high-value] = true`. Within an hour, far too many messages arrive. The subscription receives **every order**, about 50 times the expected number. The filter is correct in the portal. The problem is not in the filter. It is in something *next to* it.

**Friday.** Before Black Friday you run a load test. KEDA (a tool that adds pods when work grows) scales the payment worker to **60 pods**. The speed of processing does not change. The backlog grows, and most pods do nothing. The queue has sessions turned on, and the test script uses only **8 test orders**.

Meera, CTO, sums up the week:

> **Meera:** "We picked Service Bus *because* it was the simple, managed option. Why does the simple option fail badly three times in one week?"
>
> **You:** "Because we used it like a database table. It is a system of leases. When we design for leases, it really is simple, in the best way."

This chapter is that new design.

> **Production war story:** These three crises are the three most common Service Bus incidents in real systems. Teams meet each one in their first year on the product: a storm of expired locks, the `$Default` rule, and the session limit on parallel work. None of them shows an error. All three look like "the system is working, just strangely".

---

## The core concept in plain English

A **lock** here is a time-limited claim on a message. Here you learn the building blocks and the features built on them.

> [!WARNING]
> The lock ends after a time. If your work takes longer and you don't renew it, another worker can get the message.

### A message is a job, not a fact

Kafka (Chapter 5) keeps a **log**: a permanent diary that many readers can read again. Service Bus keeps a **to-do board**. Every card on the board is a job.

A worker takes a card, and the board marks it as taken. The card disappears when the worker says the job is finished. If the worker never comes back, the card returns to the board for someone else.

But a real card stays where it is when the worker forgets it. On Service Bus, the card goes back by itself, and silently. That is why the next three sections are about clocks.

Everything in this chapter comes from one idea:

| The idea | What follows |
|---|---|
| A message is a job | When it is completed, it is **deleted**. You cannot replay it (read it again). |
| One worker owns a job at a time | The broker needs a **lock**, so two workers do not do the same job. |
| The broker cannot tell a slow worker from a dead one | The lock must **expire** (end), so a crashed worker cannot hide a job for ever. |
| Jobs can fail | Every job needs an ending: done, retry, give up or later. These are the four **settlement** calls. |
| Some jobs fail every time | They go to a **dead-letter queue** for a person to check. They do not repeat for ever. |

> **Aha!** "Can we process last week's orders again?" Service Bus cannot do this, because completed messages no longer exist. If you may need replay one day, you need a log next to it. That is why QuickCart adds Event Hubs in [Chapter 5](#messaging-kafka).

> **Boundary check:** "A job, not a fact" does not stop you from sending facts. A topic can carry `OrderPlaced` with no problem. But each subscription turns it into a job for one team, and deletes it when done. What you cannot get is a shared history that you can read again.

> **Mini-challenge:** A bug in the invoice template put the wrong VAT (tax) number on every invoice for three days. Finance asks you to "just reprocess last week's `PaymentCaptured` messages from Service Bus". What do you tell them? Where does the replay really come from?
>
> <details><summary>Answer</summary>
>
> Service Bus cannot help. Every completed `PaymentCaptured` was deleted from the `invoices` subscription as soon as it was processed. The replay comes from the system of record (the official data store). Ask the payments or orders database for the captures in that time. Then publish new `RegenerateInvoice` commands with deterministic IDs (the same input always gives the same ID), such as `QC-20417:RegenerateInvoice:v2`. If replays like this become normal, that is a reason to keep the events in a log too.
>
> </details>

### The building blocks

| Block | Plain English | Analogy |
|---|---|---|
| **Namespace** | The container: one address, one bill, one capacity setting | The post office building |
| **Queue** | One to one: each message goes to exactly one worker | One counter with a line of people |
| **Topic** | Publish/subscribe: one message goes in, each subscription gets one copy | A printing press |
| **Subscription** | A named, saved copy of a topic's messages, with a filter. It works like a queue. | Your own version of the newspaper |
| **Rule / filter** | A test that the broker runs on message properties. It decides which subscription gets a copy | The sorting machine |
| **Session** | A group of messages with the same `SessionId`. One worker at a time gets them, in order | A personal banker who handles only your account |
| **Dead-letter queue (DLQ)** | A built-in side queue on every queue and subscription, for messages that will never succeed | The "return to sender" shelf |
| **Messaging unit (MU)** | A block of capacity in Premium that only you use | Renting more counters at the post office |

For example, one `PaymentCaptured` for Geeta's order goes into a topic once. Each subscription gets its own copy, and each copy can end in its own dead-letter queue:

```mermaid
flowchart TB
  NS["Namespace<br/>one hostname, one bill, one capacity setting"]
  Q["Queue<br/>each message to one worker"]
  T["Topic<br/>one copy per subscription"]
  S["Subscription<br/>a durable copy that behaves like a queue"]
  R["Rules, each with a filter<br/>on message properties"]
  QD["Dead-letter queue<br/>built into every queue"]
  SD["Dead-letter queue<br/>built into every subscription"]
  SE["Sessions, if switched on<br/>messages grouped by SessionId"]
  NS -->|"contains"| Q
  NS -->|"contains"| T
  T -->|"one or more"| S
  S -->|"decide which copies arrive"| R
  Q --> QD
  S --> SD
  Q -.-> SE
  S -.-> SE
```

> **Boundary check:** Every block has a quota (a limit): entity size, subscriptions per topic, rules per subscription, message size and open connections. The limits are different in each tier and they change over time. So check the current quotas page before your design depends on one.

**Special cases:**

- **The DLQ has an address.** It is a side queue, at `payment-commands/$deadletterqueue` (or `SubQueue.DeadLetter` in the .NET SDK). You do not create or delete it yourself. It has no TTL of its own. Dead letters stay there until someone reads them.
- **The other DLQ.** When auto-forwarding fails, the message goes to the **transfer** dead-letter queue (`SubQueue.TransferDeadLetter`). Most dashboards do not show it.

### PeekLock: a library loan with a due date

**In plain English:** When a worker takes a message, Service Bus hides it from other workers for a fixed time and waits for the result. If the worker reports in time, the message is settled. If not, the broker thinks the worker died and gives the message to another worker.

There are two ways to receive a message. They answer the question from [Chapter 2](#messaging-delivery): "Do we acknowledge (confirm) before or after the work?"

- **ReceiveAndDelete** is **at-most-once** (zero or one time). The broker deletes the message as soon as it sends it. If your process dies a millisecond later, the message is gone: no retry, no record, no DLQ.
- **PeekLock** is **at-least-once** (one or more times), and it is the default. The broker gives you a copy and keeps its own copy, marked *locked*. Other workers cannot see it. When you finish, you tell the broker what happened.

PeekLock is like a **library loan**. You borrow the book (the message). It is yours until the due date (the **lock duration**: 60 seconds by default, 5 minutes at most). You have three choices:

1. **Return it in time** (settle the message).
2. **Renew the loan** before the due date (lock renewal).
3. **Do nothing.** The library thinks you lost it and lends it to another person. The lock expires and the broker delivers the message again.

Choice 3 is how Geeta got four invoices. The library did not know that the first borrower was still reading. It saw a late book and lent it again.

But a library can't lend the same book to two people at once. Service Bus can, and does. When the lock expires, worker A still has its copy and continues to work. Nobody takes it back. Now two people have the "only" copy.

```mermaid
sequenceDiagram
  participant SB as Service Bus
  participant A as Invoice worker A
  participant B as Invoice worker B
  participant E as Email service
  SB->>A: deliver invoice for QC-20417, lock 60 s
  Note over A: message waits in the prefetch buffer
  Note over SB: 60 s pass with no renewal, lock expires
  SB->>B: redeliver, DeliveryCount 2
  B->>E: send invoice email
  A->>E: send invoice email
  A->>SB: complete
  SB-->>A: MessageLockLost
  Note over A,B: two emails, no error until the very end
```

> **Aha!** Worker A learns that it lost the lock only when it tries to **complete**. That is *after* it has already sent the email. The error comes after the damage. That is why duplicates from expired locks look like "no errors, only strange customer complaints".

> **Boundary check:** PeekLock gives you **at-least-once**, never exactly-once. The lock is a lease. Renewal is a network call that can fail, and the broker's clock decides. Everything a handler does must be safe to do twice. The longest lock is 5 minutes, whatever you configure.

**Special cases:**

- **Lock lost during a short network problem.** Renewal is a request to the broker. A network problem of 90 seconds can make renewals fail, even if your handler is fine. If complete returns `MessageLockLost`, think "someone else may have done this too". It is not an error to retry.
- **Settling with the wrong object.** Settle with the same receiver (or the processor's event args) that received the message. Settling after that receiver is closed, for example during a shutdown, fails.

> **Mini-challenge:** After the sale, Amit suggests the easiest fix. Increase the invoice subscription's lock duration from 60 seconds to the 5-minute maximum, and change nothing else. What does that fix, and what does it make worse?
>
> <details><summary>Answer</summary>
>
> It fixes today's problem: a 25-second PDF now fits easily, even with a small prefetch buffer. But with `PrefetchCount = 200`, the wait in the buffer was over ten minutes, so it still fails. It also makes crashes worse. When a pod dies while holding a message, that message is hidden for five minutes instead of one. The real fix has two parts: renewal long enough for a bad day, plus prefetch 0. This fixes the cause and does not slow recovery.
>
> </details>

### Prefetch: the hidden lock timer

**Prefetch** lets the client download messages into a local buffer before your code asks for them. It saves round trips (trips to the server and back). The problem is that **a prefetched message is already locked**.

Its clock starts when it reaches the buffer, not when your handler takes it.

"Then we switch renewal on, and prefetch can stay at 200," says Amit.

"Renewal starts only when the message reaches your handler," you say. "In the buffer, nobody renews anything."

"So the loan can end before I open the book?"

"Yes. That's what happened on the sale day."

A simple formula shows if you are safe:

> **Worst-case wait in the buffer ≈ (prefetch count ÷ concurrent handlers) × handler time**

On QuickCart's sale day: (200 ÷ 8) × 25 s = **625 seconds**, but the lock was 60 seconds. The last message had no chance, even before it arrived.

**An everyday example:** A waiter takes twenty order tickets at once and cooks them one at a time. Each ticket's clock started when he took it. Before he reaches the twentieth, the kitchen manager thinks it is lost and prints a copy for another cook.

**Use `PrefetchCount = 0` by default.** Turn prefetch on only after your measurements show that you need it. If you do, keep the result of the formula much lower than the lock duration, even with your *slow-day* handler time.

> **Boundary check:** Prefetch really helps when handlers are fast and steady. Think of a pricing-update worker: 20 ms per message, 16 calls at the same time and prefetch 100. A message waits at most (100 ÷ 16) × 0.02 s ≈ 0.13 seconds in the buffer. That is very far from the lock limit. Let the formula decide, not fear.

**Special cases:**

- **Shutdown leaves the buffer locked.** When a pod stops, the messages still in its prefetch buffer stay locked until their locks expire. Then they return with a higher `DeliveryCount` (the number of delivery attempts). Frequent deployments plus a large prefetch push healthy messages towards `MaxDeliveryCount`.
- **Prefetch with `ReceiveAndDelete`.** The messages in the buffer are already deleted on the broker. A crash loses the whole buffer, silently.

> **Mini-challenge:** On a bad day, the invoice handler's p99 (99 of 100 are faster) is 2 seconds. You run `MaxConcurrentCalls = 16` with a 60-second lock. You want messages in the buffer to wait no more than half the lock. What is the largest safe prefetch?
>
> <details><summary>Answer</summary>
>
> (prefetch ÷ 16) × 2 s ≤ 30 s, so prefetch ≤ 240. A prefetch of about 200 would be safe **for that handler time**. The risk is the "bad day" number. If the template service slows to 25 seconds again, 200 means (200 ÷ 16) × 25 ≈ 312 seconds, and the storm returns. Size for the worst delay your dependencies have ever shown, or keep prefetch at 0.
>
> </details>

### Settlement: every message needs an ending

Every message that you receive in PeekLock mode must end in exactly one of four ways, on every code path:

| Call | What happens | Use it when | Library analogy |
|---|---|---|---|
| `CompleteMessageAsync` | Deleted | The work succeeded | Return the book |
| `AbandonMessageAsync` | Lock released, `DeliveryCount` + 1, delivered again immediately | A temporary failure that is worth trying again now | Give it back unread, so someone can try again |
| `DeadLetterMessageAsync` | Moved to the DLQ with a reason that you write | It will **never** succeed: bad data, or a business rule says no | Send it to the repair desk with a note |
| `DeferMessageAsync` | Hidden but kept. You get it later **by sequence number** | It arrived early and you need it later, not now | "Keep this for me behind the desk" |

**Four messages about QC-20417, four endings:**

| Message | What happened in the handler | Settlement |
|---|---|---|
| `PaymentCaptured` | Invoice created and emailed | Complete |
| `PaymentCaptured` (second copy, after an expired lock) | The idempotency store says "already done" | Complete, and do nothing else |
| `StockReserved` | Arrived before the payment step finished | Defer, and save the sequence number in session state |
| `InvoiceRequested` with a body that cannot be read | A bug in the sender | Dead-letter now, with reason `DeserializationFailed` |

Look at the second row: a duplicate is still **completed**. If you abandon it, it just comes back.

```mermaid
flowchart TB
  R["Message received<br/>PeekLock, locked for you"] --> D{"What happened?"}
  D -->|"work succeeded"| C["Complete<br/>message deleted"]
  D -->|"transient failure"| A["Abandon<br/>lock released, DeliveryCount + 1"]
  D -->|"will never succeed"| X["DeadLetter<br/>parked with a reason"]
  D -->|"arrived early"| F["Defer<br/>fetch later by sequence number"]
  D -->|"you said nothing"| T["Lock expires<br/>like Abandon, plus a duplicate risk"]
  A --> M{"DeliveryCount over MaxDeliveryCount?"}
  T --> M
  M -->|"no"| R
  M -->|"yes"| X
```

Two rules make this safe:

1. **Let `MaxDeliveryCount` count the retries.** After the set number of deliveries (QuickCart uses 5), the broker dead-letters the message itself. Do not build a second retry counter in your code.
2. **Dead-letter at once anything that will never work.** A broken body can never be read, and a declined card will never be approved. Abandoning these five times means five wasted deliveries and five confusing log lines.

> **Boundary check:** Settlement is a promise about the **message**, not about the things your code did. Complete means "delete it". It does not take back an email that went out twice. Also, abandon has no backoff (no waiting time). It returns the message immediately. So when a provider is down, you use up `MaxDeliveryCount` in seconds. Delayed retry is the subject of [Chapter 8](#messaging-failures/h-retry-strategies-from-naive-to-grown-up).

**Special cases:**

- **Settling after the lock is gone** throws `MessageLockLost`. The broker has already given the message to another worker. Do not retry the settle. Log it and trust idempotency.
- **Abandon can add notes.** `AbandonMessageAsync` can change properties. So you can add `last-error` to the message, for the next attempt or for the person who reads the DLQ.
- **Forgotten deferred messages.** Normal receives do not see a deferred message until its TTL ends. If you lose the sequence number, the message is almost certainly lost.

> **Mini-challenge:** The payment worker has two failures. PayGate returns `503 Service Unavailable` for QC-20417. PayGate declines the card for QC-20451 because there is not enough money. Which settlement call does each one get?
>
> <details><summary>Answer</summary>
>
> The `503` is temporary. **Abandon** it (or, better, schedule a delayed retry) and let `MaxDeliveryCount` count. The decline is a business answer. A retry will not change it. **Dead-letter** it at once with a reason like `CardDeclined`. Even better, treat it as a normal result and publish `PaymentFailed`, so the order saga (the multi-step order process) can tell the customer. Abandoning a decline five times just asks PayGate the same question five times.
>
> </details>

### Who can read the body of a dead-letter message

A dead-lettered message keeps its whole body. If it holds an address or payment data, anyone who can read the queue can see it. Messages there don't expire by time-to-live, so the data stays until somebody removes it.

Support staff often get a wide role "just to look". Two facts make that risky. A role given on the namespace reaches every queue and subscription in it. And there is no peek-only permission for messages. Someone who can peek with a data role can also receive, which means they can remove messages.

**What to do.** Put less in the message in the first place: send an ID, and keep the sensitive details in a database with its own access rules. Give support people no data role on the namespace. Instead, offer a small internal tool with its own identity. It shows safe fields only, such as message ID, dead-letter reason, delivery count and order ID. It can offer "resubmit" for one message, and it records who did what.

Where someone really must use a data role, give it on one entity, for a short time, with approval. Also check who can list the namespace's access keys, because a key bypasses the roles. You can turn off key-based access and use only Entra ID.

Error text leaks too. Don't copy the message body or a full stack trace into the dead-letter description.

**How to see that it works.** List the role assignments on the namespace and on each entity. Then sign in as a support user and try to read a body directly. It should fail, while the support tool still works.

### Topics, subscriptions and the `$Default` trap

**In plain English:** A topic takes in one message and gives a copy to every subscription whose rules say "yes". Then each subscription works like a private queue for one team.

A **topic** is a printing press, and each **subscription** is its own version of the newspaper. Each subscription has **rules**, and each rule has a **filter** (a test). A message is copied into a subscription if **any** of its rules match.

Read this again: *any of its rules*. That explains the whole `$Default` problem:

1. Every new subscription starts with a rule called `$Default`. Its filter is `1=1`, so it matches everything.
2. The fraud team **added** a rule: `[high-value] = true`.
3. Rules are joined with **OR**. Everything matched `$Default`, so everything was delivered.

The new filter was right. The problem was the old rule that nobody deleted.

Here is one normal order arriving at the fraud team's subscription:

```mermaid
flowchart TB
  M["OrderPlaced for an ordinary order<br/>property high-value = false"] --> T["Topic order-events"]
  T --> SUB["Subscription fraud-review<br/>two rules"]
  SUB --> R1["Rule $Default<br/>filter 1=1, always true"]
  SUB --> R2["The fraud team's rule<br/>high-value = true"]
  R1 -->|"matches"| ANY{"Does any rule match?"}
  R2 -->|"does not match"| ANY
  ANY -->|"yes, rules are ORed"| IN["Copied into fraud-review<br/>so every order arrives"]
  IN -.->|"the fix"| FIX["Delete $Default, or create the<br/>subscription with your rule"]
```

> **Watch out!** This is the most common wrong Service Bus setting in production, and it fails silently. "Too much data" does not raise an alarm the way "no data" does. Always **delete `$Default` before you add your own rule**. Or create the subscription with your rule from the start. Then add a test that counts the rules on each subscription.

> **Boundary check:** Rules run only once, when a message enters the topic. Changing a rule does not sort old copies again. So after you fix the fraud team's rules, many normal orders are still waiting there. You must process or delete them. Also, a filter is only as good as the properties that the sender sets. For example, if Checkout forgets `high-value` on a €1,500 order, the fraud team never sees it.

There are three kinds of filter:

| Filter | How it matches | Speed | Use it for |
|---|---|---|---|
| **Correlation filter** | Exact matches on system properties (`Subject`, `CorrelationId`, `To`...) and application properties | Fastest, uses the least resources | "type = OrderPlaced", "region = eu" |
| **SQL filter** | An expression like SQL on properties: `sys.Label = 'OrderPlaced' AND [high-value] = true` | Slower, more flexible | Ranges, AND/OR, `LIKE`, `IN` |
| **True / False filter** | Everything or nothing | Instant | Copying everything for audit; turning a subscription off |

A rule can also have an **action**: a small SQL `SET` that changes properties on the copy, for example `SET [priority] = 'high'`. It is useful for adding labels. But do not let it grow into business logic.

> **Aha!** Filters read **properties**, never the body. The broker never reads your payload (message content). So copy any fact that you want to route on (region, type, high-value, tenant) into `ApplicationProperties` in the sender. If the fact is only in the JSON body, no filter can see it.

**Special cases:**

- **Types matter.** A sender sets `high-value` to the **string** `"true"`. This does not match `[high-value] = true`, which compares with a boolean (true or false value). No error appears. The messages just do not arrive. Shared property constants and a contract test (a test of the message shape) catch this.
- **A missing property** makes a comparison "unknown", not false. So `NOT ([high-value] = true)` may not catch messages that have no such property. Test the "property is missing" case on purpose.
- **Many SQL filters reduce speed.** The broker checks every rule for every message that enters the topic. Prefer correlation filters, and keep only the subscriptions you need on a topic.

> **Mini-challenge:** The fraud team has deleted `$Default`. Now it adds a **second** rule to `fraud-review`: `[region] = 'us'`, because it also wants US orders. A €40 order from Ireland and a €1,500 order from Ohio arrive. Which of them reach the subscription? What if the team meant "US orders that are high-value"?
>
> <details><summary>Answer</summary>
>
> The Ohio order arrives: it matches both rules. The €40 Irish order matches neither rule, so it is removed. But now every **US** order of any value also arrives, because rules are joined with OR. If the team meant US **and** high-value, that is one rule with one expression: `[region] = 'us' AND [high-value] = true`.
>
> </details>

### Sessions: a personal banker per customer

A normal queue is like a group of bank tellers. Any free teller takes the next customer. This is great for speed but bad for order. Two workers can handle two messages about the same order at the same time, and finish in the wrong order.

A **session** is like a **personal banker**. All messages with the same `SessionId` (QuickCart uses the order ID) go to **one worker at a time, in order**. That worker holds a **session lock**, not only a message lock. No other worker can touch that session until the lock is released.

But a real bank has a fixed number of bankers. A queue with sessions uses exactly as many "bankers" as there are customers with work today. With 8 customers, the other 52 bankers have nothing to do, however many you hire.

Sessions give two benefits and have one big cost:

- **Benefit 1: session state.** The broker keeps a small piece of data for each session. Store the saga progress there ("payment captured, waiting for stock"). Then a restarted worker continues and does not start again from the beginning.
- **Benefit 2: deferral works well.** If `StockReserved` arrives before `PaymentCaptured`, defer it. Get it when the payment message arrives.
- **The cost: the number of active sessions limits parallel work.** Say only 8 orders are in progress. Then at most 8 workers can do anything, however many pods you run.

> **Maximum useful parallelism = min(active sessions, pods × MaxConcurrentSessions)**

That is what happened in the Friday load test: 8 sessions and 60 pods, so 52 pods did nothing.

> **Aha!** Sessions do not make Service Bus slower. They make it **as parallel as your data is**. Real Black Friday traffic has tens of thousands of active orders, so sessions are fine in production. The load test was wrong because its data had only 8 sessions. Always load-test with a **realistic number of different keys**: how many different order IDs are in progress at the same time.

> **Boundary check:** Sessions keep messages of one `SessionId` in the order that the broker **received** them. Two producers may send events for one order, or a producer may retry in the wrong order. Then the broker keeps the wrong order faithfully. For example, if "cancelled" comes in before "placed", the worker gets them that way round, too. Sessions give one message at a time. They cannot repair what the sender mixed up.

**Special cases:**

- **A message without a `SessionId`** is rejected when you send it to a session-enabled entity. A forgotten property is a clear error, which is good: you see it immediately.
- **The very large session.** One wholesale customer with one order of 5,000 lines is one session. So one worker handles one message at a time. More pods cannot make it faster. If speed matters, split the work into smaller sessions.
- **Session state is small.** It is a piece of data with a size limit (check the current limit for your tier). Keep the saga step and a few sequence numbers there, not the order.

> **Mini-challenge:** On Black Friday, QuickCart has about 40,000 orders in progress. The payment worker runs 20 pods with `MaxConcurrentSessions = 32`. How much parallel work is useful, and what limits speed now?
>
> <details><summary>Answer</summary>
>
> min(40,000, 20 × 32) = **640**. Sessions are no longer the limit; pods are. Adding pods helps until pods × 32 gets close to the number of active sessions. There is also a second, less obvious limit: `SessionIdleTimeout`. If it is long, a pod keeps a quiet session and waits for its next message while other orders wait. So a short idle timeout keeps the 640 slots busy.
>
> </details>

### Many short sessions spend their time opening and closing

A session processor first accepts a free session, then receives its messages, then waits to see whether more arrive. Service Bus has no "this session is finished" signal. So the processor learns that only by waiting for `SessionIdleTimeout`, and then it closes the session.

With long sessions this cost hardly shows. With many tiny ones it rules everything. Suppose QuickCart's notification sessions hold 2 messages each, the work takes 50 milliseconds and the idle timeout is 5 seconds (for illustration). Each slot then spends about 5 seconds waiting for 0.05 seconds of work. The queue grows while the processor's CPU stays low.

If you set no idle timeout, the SDK uses its general operation timeout, which is 60 seconds by default. Set it yourself, and raise the number of sessions handled at once:

```csharp
var options = new ServiceBusSessionProcessorOptions
{
    SessionIdleTimeout = TimeSpan.FromSeconds(2),
    MaxConcurrentSessions = 64,
    MaxConcurrentCallsPerSession = 1   // keeps the order
};
```

A short timeout frees slots sooner, but a session with a late message is closed and accepted again. A higher session count costs little when the work mostly waits, so raise it in steps. Also ask whether you need sessions at all: if order doesn't matter, a normal queue is faster.

**How to see that it works.** Work out sessions per second: arriving messages divided by messages per session. Compare that with what your slots can finish, using the time from accept to close. Then watch the age of the oldest message and throttling while you load test.

### Request and reply over queues

Sometimes the sender needs an answer. QuickCart's checkout API asks a fraud worker about an order, and waits a short time for the result. This is the **request-reply** pattern.

**The everyday example:** you post a form with a return address and a reference number. The office posts the answer to that address, and you match it by the number.

Three message properties do this work:

| Property | What it says |
|---|---|
| `ReplyTo` | The queue for the answer |
| `ReplyToSessionId` | Which session on that queue, so only your instance receives it |
| `CorrelationId` | Which request this answer belongs to |

The steps are:

1. The API sends the request with a new `MessageId`, its reply queue and its own session ID.
2. The worker does the check.
3. It sends a reply with `SessionId` set to your `ReplyToSessionId`, and `CorrelationId` set to your `MessageId`.
4. The API accepts that session on the reply queue and reads the answer.
5. If no answer comes in time, the API follows a planned fallback.

The reply queue must have sessions turned on, so it needs the Standard or Premium tier. This C# shows the caller's side.

```csharp
var sessionId = Guid.NewGuid().ToString();
var request = new ServiceBusMessage(BinaryData.FromObjectAsJson(check))
{
    MessageId = Guid.NewGuid().ToString(),
    ReplyTo = "fraud-replies",
    ReplyToSessionId = sessionId,
    TimeToLive = TimeSpan.FromSeconds(10)   // nobody wants a late check
};

await using var replies =
    await client.AcceptSessionAsync("fraud-replies", sessionId, cancellationToken: ct);
await requestSender.SendMessageAsync(request, ct);

var reply = await replies.ReceiveMessageAsync(TimeSpan.FromSeconds(3), ct);
if (reply is null || reply.CorrelationId != request.MessageId)
    return FraudResult.Unknown;              // hold the order and check later

await replies.CompleteMessageAsync(reply, ct);
return reply.Body.ToObjectFromJson<FraudResult>();
```

The 10 and 3 seconds are for illustration.

**When to use it:** the work must pass through a queue, for example to reach a system that only listens to queues. **When not to:** both services are online and a normal HTTP or gRPC call is allowed. A direct call is simpler and faster.

If the work takes minutes, don't keep the caller waiting. Return "accepted" with a status address instead. That is the asynchronous request-reply pattern.

> **Watch out!** The common mistake is to treat "no reply" as "it didn't happen". The worker may have done the work, and only the reply is late. Make the request safe to repeat, and decide in advance what "unknown" means.

### Time-based features: post-dated letters and expiry dates

**In plain English:** You can tell Service Bus **when** a message should first appear, and **how long** it stays useful. The broker watches the clock. So you do not need your own scheduler or cleanup job.

- **Scheduled messages** are like letters with a future date. `ScheduleMessageAsync` says "deliver this at 09:00 tomorrow" and returns a **sequence number**. You can cancel the delivery with that number. QuickCart uses this for "your delivery is tomorrow" reminders and for delayed retries. No Hangfire, no cron, no timer service.
- **Time to live (TTL)** is an expiry date. Set it for each message (`TimeToLive`) or as a default for the entity (a queue or topic). A payment authorisation (bank approval) that is 30 minutes old is worse than useless, so let the broker remove it. With **dead-lettering on expiration** turned on, expired messages go to the DLQ and do not disappear silently.

> **Watch out!** A queue is not an archive. The Basic tier limits TTL to 14 days. Standard and Premium allow much longer TTLs. But a million old messages in a queue is a backlog, not a history. If you need history, use a log (Chapter 5) or a database.

**Geeta's delivery reminder, from start to end.** Her order QC-20417 is due on Thursday.

- On Monday, the relay schedules a `DeliveryReminder` for Wednesday 09:00. It saves the sequence number on the order.
- On Tuesday the courier moves the delivery to Friday. The order service cancels the scheduled message by its sequence number. It schedules a new one for Thursday 09:00.
- On Wednesday nothing happens.
- On Thursday at 09:00 the reminder appears and the notification worker sends it.

No cron job ran at any time.

> **Boundary check:** A scheduled time means "not before this time", not "exactly at this time". When the system is busy, delivery can be a little late. The broker checks TTL when it looks at a message, so expiry is not an exact timer either. Check the current docs for how idle entities behave. Do not use either feature for anything that needs timing to the exact second. For example, a reminder around 09:00 is fine. The start of a sale at exactly 09:00:00 isn't.

**Special cases:**

- **The entity's TTL is the maximum.** A message may ask for a longer TTL than the entity's default. Then the entity's value is used.
- **Expired while you hold it.** A message can expire while your handler has it locked. For urgent work, check `ExpiresAt` just before you act, not only when it arrives.
- **You need the number to cancel.** If you lose the sequence number, you cannot cancel the scheduled message, and it will be delivered. Save the number with the business record in the same transaction.

> **Mini-challenge:** The payment-authorisation queue has a 30-minute TTL and dead-lettering on expiration. PayGate is down for 45 minutes on a Saturday. When PayGate comes back, where are the authorisations that were waiting at the start of the problem? What should the team that checks the DLQ do with them?
>
> <details><summary>Answer</summary>
>
> Every authorisation older than 30 minutes has expired and moved to the DLQ with reason `TTLExpiredException`. The team must **not** send them all again without thinking. The TTL protected you from exactly this: a 45-minute-old authorisation. The right action is a business decision. Cancel those orders, or ask the customers to pay again, using the DLQ entries as the list. That is why dead-lettering on expiry is useful: you get a list, not silence.
>
> </details>

### Duplicate detection: a bouncer with a short memory

Turn on **duplicate detection** for an entity. The broker then remembers every `MessageId` it saw within a **time window**. The default is 10 minutes, and you can set up to 7 days.

Sometimes a send succeeds but the reply is lost on the network, so the sender tries again. The broker then drops the second copy silently.

It works only if the `MessageId` is **deterministic** (always the same for the same event): `QC-20417:OrderPlaced`, never `Guid.NewGuid()`. A new random ID on every retry makes every retry look like a new message.

**Where it helps QuickCart.** The outbox relay reads a batch and sends `QC-20417:OrderPlaced`. Then it crashes before it marks the row as sent. Thirty seconds later, a new relay instance sends the same row again.

The broker saw that `MessageId` inside the 10-minute window. So it accepts the send and drops the copy. No subscriber ever sees it.

"If the broker throws copies away, why did Geeta get four invoices?" asks Meera.

"Because nobody sent four messages," you say. "There was one, and it was delivered again and again. The bouncer stands at the entrance. This happened inside."

> **Aha!** Duplicate detection protects only the **sending** side, and only inside a time window. It does not help with expired locks, abandon and redelivery, or a replay from the DLQ next week. Your consumers still need to be **idempotent** ([Chapter 2](#messaging-delivery)).

> **Boundary check:** The memory belongs to one entity and lasts only for the window. You choose it when you create the entity; you cannot turn duplicate detection on later. A longer window means more IDs to remember, which reduces speed a little. So choose the shortest window that covers your longest realistic resend delay.

> **Mini-challenge:** The outbox relay is down for 20 minutes during a failed deployment. When it returns, it sends again everything it is not sure about from the last 30 minutes, with the same deterministic IDs. The topic's window is 10 minutes. What do consumers see?
>
> <details><summary>Answer</summary>
>
> Some messages were first sent more than 10 minutes before the resend. They are outside the window, so the broker accepts them as new. Consumers get duplicates of those. Messages sent in the last 10 minutes are dropped. This is why consumers keep an inbox (a list of processed IDs) even with duplicate detection on. The window is short, but outages can be long.
>
> </details>

### Auto-forwarding and chaining

**An everyday example:** post redirection. Letters to your old address go to the new one automatically, without anyone opening them. But this works only inside one country's postal system, never to another country.

Any queue or subscription can **auto-forward** (send on automatically) to another queue or topic in the same namespace. QuickCart uses this in two ways:

- A `payments` subscription forwards into the `payment-commands` queue, which has sessions on. The topic sends copies to many places; the queue keeps the order.
- Several subscriptions forward their **dead letters** to one central `dlq-triage` queue (`ForwardDeadLetteredMessagesTo`). So one job checks everything.

A chain of forwards can have only a few steps, so keep chains short. Also learn about the **transfer dead-letter queue**. If a forward fails (the target is full, disabled or deleted), the message goes to a separate side queue that people forget to watch.

> **Boundary check:** Forwarding works only inside one namespace, so it cannot connect regions or tenants. It also hides a dependency. If `payment-commands` is disabled or full, the `payments` subscription still accepts copies, but the forward fails. The proof is in the transfer DLQ. Set an alert on `TransferDeadLetterMessageCount`, not only on the main DLQ.

### Transactions: atomic, but only inside the namespace

Service Bus supports transactions (all or nothing steps) **inside one namespace**. You can complete an incoming message *and* send two outgoing messages as one unit. All three happen, or none happen. So a workflow step cannot "complete the input and then crash before it sends the output".

**An everyday example:** A bank teller moves money between two of your accounts at the same branch. Both changes are recorded together, or neither is. But the teller cannot include the cheque that you plan to post to your landlord. That is outside the branch.

> **Boundary check:** Receiving is not part of the transaction. Only the **settlement** of the received message is part of it, together with the sends. Transactions also have a time limit and a limit on the number of operations (check the current docs). So keep each one to one small workflow step.

> **Watch out!** A Service Bus transaction **cannot include your database**. "Save the order row and publish the event together" is still the dual-write problem (writing to two systems). It still needs the outbox from [Chapter 3](#messaging-outbox). Transactions across your database and the broker are not supported.

### Big messages: the claim-check pattern

The Standard tier limits messages to 256 KB. Premium supports **large messages** (up to 100 MB, set for each entity; check the current limit). But bigger is not better. A 50 MB message is slow to send, slow to lock and hard to handle in the DLQ.

The better solution is the **claim check**. Put the big file in Blob Storage (cloud file storage). Send a small message with its address, like a ticket for a coat you left. QuickCart sends invoice PDFs, warehouse lists and product image batches this way.

**QuickCart's invoice and its size.** A 2 MB PDF on Premium could be sent as a large message. Instead, the PDF creator uploads `invoices/QC-20417.pdf` to Blob Storage. Then it sends a `SendInvoice` message of about 300 bytes: the blob address, size and SHA-256 hash (a fingerprint of the file).

> **Why Blob Storage, and not a column in Azure SQL, for the PDFs?** Count the sale: 40 invoices a second with 2 MB each are 80 MB a second. In a database, all of that also goes through the log and the backups. In Blob Storage, the row keeps only the address. A database does have one advantage: file and row change in one transaction. **I'd change when** the files are few and small. [Duel in detail](#why-storage/h-blob-storage-or-the-database)

The email worker downloads the file with its own managed identity (an Azure login without a password). Locks stay short, dead letters stay small, and sending a failed message again costs 300 bytes.

**Special cases:**

- **The blob expires before the message.** A rule deletes blobs after 7 days, but a message waits in a backlog for 8. Then the message points to a file that is gone. Keep blobs longer than the message TTL plus the time in the DLQ.
- **Send before the upload finishes.** Upload first, then send. In the other order, a fast consumer may look for a blob that does not exist yet.

The full pattern, with valet keys and async request-reply, is in [Design Patterns · Ch 10 · Claim check, async request-reply and valet key — Pattern: Claim Check](#dp-claim-check-async/h-pattern-claim-check).

### Geo options: copying the building vs copying the post

Service Bus has two features for more than one region. The difference decides if a disaster in one region loses data:

| | Geo-Disaster Recovery (Geo-DR) | Geo-Replication (Premium) |
|---|---|---|
| **What is copied** | **Metadata only** (the setup): queues, topics, subscriptions, rules | **Metadata and messages** (message data and state changes) |
| **Messages still waiting at failover** (the switch to the other region) | **Lost** | Kept, as far as they were already copied (depends on the replication mode) |
| **Example** | Copying only the floor plan of the post office | Copying the floor plan **and** the letters |
| **Failover** | By hand. The pair breaks, and you must build it again before you switch back | Make the second region the main one (planned or forced) |
| **Status** | Available for a long time on Standard and Premium | Generally available for Premium. Support for partitioned namespaces was still being released, so check the current status |

```mermaid
flowchart TB
  subgraph DR["Geo-Disaster Recovery"]
    AL1["Alias hostname"] --> P1["Primary namespace<br/>West Europe"]
    P1 -.->|"metadata only"| S1["Secondary namespace<br/>North Europe"]
  end
  subgraph GR["Geo-Replication, Premium"]
    AL2["Namespace hostname"] --> P2["Primary region"]
    P2 -->|"metadata and messages"| S2["Secondary region"]
  end
  subgraph IND["Independent namespaces"]
    OUT["Outbox per region<br/>can republish"] --> R1["Region A namespace"]
    OUT --> R2["Region B namespace"]
  end
```

In year four, QuickCart learns the Geo-DR lesson the hard way ([Chapter 11](#messaging-operations)). A failover practice "worked" but lost every waiting message. For now, remember: **Geo-DR moves the building, not the post.**

> **Boundary check:** Neither geo feature does these things: run your **consumers** in two regions, keep your database in step, or decide when to fail over. Copying can be late, so even Geo-Replication can lose the last few messages in some modes. For example, an order from the last second before the failure may be missing. The broker is only one part of your plan for a region failure.

> **Mini-challenge:** In a practice run, the `qc-orders-sb-eu` alias (the shared name) is switched with Geo-DR. About 12,000 messages (illustrative) are waiting in its queues and subscriptions. What happens to them, and how does QuickCart still get the work done?
>
> <details><summary>Answer</summary>
>
> They do not move, because Geo-DR copied only the entity definitions. The new main namespace starts empty. The 12,000 messages stay in the old namespace. You can reach them only if that region comes back and someone processes them. QuickCart recovers by **publishing again from the outbox** for the time around the failover. It trusts idempotent consumers to handle duplicates, if the old messages are processed later too.
>
> </details>

---

## How Service Bus, Kafka and RabbitMQ handle it

All the ideas above exist in some form in all three brokers, but they are built very differently. Keep this table. [Chapter 7](#messaging-choosing) gives the full decision.

| Concept | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Core model** | Managed queues and topics; a message is a job | A partitioned log that only adds to the end; a message is a fact | A smart router (exchanges) in front of queues |
| **"I'm working on it"** | PeekLock with a **lock that expires** | No lock. The consumer owns a **partition** (one part of the log) and moves an **offset** (its position) | The **channel** holds an unconfirmed delivery until you ack (confirm), nack (reject) or disconnect |
| **Slow consumer** | Lock expires, the message is delivered to another worker | Go past `max.poll.interval.ms` and you are removed; the group **rebalances** (shares partitions again) | `consumer_timeout` closes the channel; messages return to the queue |
| **Retry** | Abandon; after `MaxDeliveryCount`, automatic DLQ | You build it: retry topics, pause/seek | Nack/requeue (can loop for ever) or dead-letter exchange + TTL retry queues |
| **Dead letters** | **Built in** on every entity, with a reason | You build a DLQ topic | Dead-letter exchange; `x-death` header records history |
| **Ordering** | Per **session**; costs concurrency | Per **partition** by key; nearly free | Per **queue** with one consumer; costs parallelism |
| **Routing / filtering** | SQL and correlation filters on properties | None at the broker; consumers filter | Exchanges: direct, topic, fanout, headers |
| **Delayed delivery** | **Built in**, for each message, can be cancelled | Not built in; needs a separate scheduler | A plugin, or a trick with TTL + dead letters |
| **Per-message TTL** | Yes | No (retention is per topic) | Yes |
| **Duplicate detection** | **In the broker**, by `MessageId`, inside a time window | Idempotent producer, plus transactions inside Kafka | None in the broker; consumers remove duplicates |
| **Transactions** | Inside a namespace, across entities | Producer transactions; read-process-write inside Kafka | Publisher confirms (for each channel); transactions exist but are slow |
| **Replay** | **None**: completed means deleted | **Excellent**: move the offset back | Only with stream queues |
| **Max message size** | 256 KB Standard; large messages on Premium | About 1 MB by default (you can change it) | Large is possible; keep it small |
| **Who runs it** | **Microsoft. Only managed.** | You, Confluent, or Event Hubs' Kafka endpoint | You, an operator on AKS, or a hosted provider |

> **Boundary check:** "Built in" in the Service Bus column means "a setting that you must still choose correctly", as the three crises showed. "You build it" in the Kafka column means real code and real bugs. That is why teams that need workflow features on Kafka often add a framework on top.

### Why, when, pros and cons

**Service Bus is the better choice when** the work is a business workflow (orders, payments, approvals, fulfilment). You also want features that are **broker settings, not code**: sessions, scheduling, TTL for each message, filters in the broker, DLQs and duplicate detection.

You run no brokers yourself. You get Entra ID (Azure sign-in service) for security, private endpoints and Azure's compliance certificates.

**Service Bus is the worse choice when:**

- **You need replay.** This alone rules it out. No setting can fix it.
- **The load is very high.** Think of tens of thousands of events per second, each copied into many subscriptions. This costs a lot on Service Bus, and it slows you down (throttles). Event Hubs and Kafka are built and priced for this. QuickCart moves its clickstream (records of user clicks) in [Chapter 5](#messaging-kafka).
- **You must run outside Azure** or on-premises.
- **You need the lowest possible latency (delay).** A managed service with more layers adds tens of milliseconds. This rarely matters, but it is real.
- **You need to look inside the broker during an incident.** You cannot: no logs, no shell. You have only the metrics and diagnostics that you turned on before.

> **Mini-challenge:** NorthStar's warehouse scanners will send about 5,000 location signals a second. The data team wants to replay three days of them to train a routing model again. Service Bus, Event Hubs or Event Grid?
>
> <details><summary>Answer</summary>
>
> **Event Hubs.** It is a large stream of facts, with many readers and a need for replay. On Service Bus, 5,000 a second copied to several subscriptions would cost a lot and risk throttling, and replay is impossible. Event Grid sends notifications but does not keep a history that you can replay.
>
> </details>

**Azure's other messaging services**, so the list is complete:

| Service | Shape | Choose it over Service Bus when |
|---|---|---|
| **Event Hubs** | A partitioned event stream that keeps events and allows replay; it speaks the Kafka protocol | High volumes of telemetry, clickstream, CDC (database change capture), or anything you will replay |
| **Event Grid** | Pushes events to you; reacts to events from Azure resources | "Tell me when a blob arrives" notifications; very many receivers and no workflow |
| **Storage Queues** | A very simple, very cheap queue | You need basic jobs at huge scale and none of the Service Bus features |

---

## The Azure and C# implementation

You set up the service with Bicep and write the senders and receivers in C#.

> [!CAUTION]
> A new subscription has a `$Default` rule that matches everything. Delete it when you add your own filters.

### Azure architecture at a glance

Look for the fraud subscription: its catch-all rule is gone. Every box with an icon is a real Azure service, with Microsoft's official icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  CO["Checkout<br/>Container Apps"] -->|"OrderPlaced"| T["Service Bus Premium<br/>topic: order-events"]
  T --> S1["Subscription: fulfilment<br/>SQL filter"]
  T --> S2["Subscription: invoices<br/>sessions keyed by order"]
  T --> S3["Subscription: fraud<br/>correlation filter, catch-all rule removed"]
  S1 --> W1["Fulfilment worker<br/>AKS"]
  S2 --> W2["Invoice worker<br/>Azure Functions"]
  W2 --> BL["Blob Storage<br/>claim-check PDFs"]
  S1 -.->|"after max delivery count"| DLQ["Dead-letter queue"]
  W1 -.->|"keyless access"| MI["Managed identity"]
  T -.-> MON["Azure Monitor<br/>DLQ and throttling alerts"]
  T -.->|"Geo-Replication"| T2["Service Bus Premium<br/>secondary region"]
```

> **Shape only.** The code uses `Azure.Messaging.ServiceBus` and `Azure.Identity` on modern .NET. Check the names against the package versions that you install.

### 1. Pick the tier and size the namespace

**The method, in plain English:**

1. If you need topics, sessions or transactions, **do not use Basic**: it has only queues.
2. If you need private networking, steady speed, large messages or capacity of your own, choose **Premium**.
3. **Standard** is good for development, testing and small, steady production loads. You share capacity with other customers and **pay for each operation**, including receives that return nothing.
4. On Premium, capacity comes in **messaging units** in fixed steps (1, 2, 4, 8, 16). Each step doubles both capacity and cost. There is no "6".
5. Estimate from a load test, not from marketing numbers. A rough planning number is about a thousand small messages per second per messaging unit. But measure your own message sizes and patterns.
6. If one namespace at its maximum is still not enough, **split it by business area** (orders, notifications, telemetry) before you shard (split) by key. Move very high streams to Event Hubs.

"Standard has topics and sessions," says Meera. "Why do we pay for Premium?"

"10:05," says Amit. He still remembers the Spring Sale.

"On Standard, we share the capacity with strangers," you say. "That morning, one of them was busy too."

The same choice as a decision tree:

```mermaid
flowchart TB
  Q2{"Need private networking, predictable latency,<br/>large messages or dedicated capacity?"}
  Q1{"Need topics, sessions<br/>or transactions?"}
  B["Basic<br/>queues only, never production"]
  S["Standard<br/>shared capacity, pay per operation<br/>dev, test and small steady loads"]
  P["Premium<br/>dedicated messaging units"]
  MU["Pick 1, 2, 4, 8 or 16 MUs<br/>from a load test, not a brochure"]
  SPLIT["Split by domain<br/>and move firehoses to Event Hubs"]
  Q2 -->|"yes"| P
  Q2 -->|"no"| Q1
  Q1 -->|"yes"| S
  Q1 -->|"no"| B
  P --> MU
  MU -.->|"still not enough at the maximum"| SPLIT
```

| | Basic | Standard | Premium |
|---|---|---|---|
| Queues | Yes | Yes | Yes |
| Topics and subscriptions | **No** | Yes | Yes |
| Sessions, transactions, duplicate detection | **No** | Yes | Yes |
| Max message size | 256 KB | 256 KB | **Large messages** (up to 100 MB, check the current limit) |
| Private endpoints / VNet | No | No | **Yes** |
| Capacity | Shared | Shared, limited by credits | **Your own** messaging units |
| Billing model | Per operation | Base fee + per operation | **Per messaging unit per hour**; operations included |
| Zone redundancy | No | No | Yes, in supported regions |

> **Watch out!** On Premium you also see **partitioned namespaces**. The namespace is split into partitions for more speed, and the messaging units are shared between them. You cannot turn this on or off after creation. Some features behave differently across partitions. Check the current feature list before you use it with sessions, transactions or geo-replication.

**Special cases:**

- **Changing tiers works in one direction.** You can move a Standard namespace to Premium in place. There is no supported way back down (check the current migration docs). If you can afford it, run development and testing on the same tier as production.
- **Messaging units belong to one namespace.** You may put orders and notifications in two namespaces. Then each has its own capacity, and a problem in one does not hit the other. But you pay for two.

### 2. Topology as code: Bicep for the namespace, entities, rules and roles

**The method:**

1. Declare the namespace with **local (SAS key) authentication turned off**, TLS (encryption) 1.2 or higher, public access disabled, and zone redundancy (copies in several data centres) on.
2. Declare every queue, topic and subscription with **explicit settings**. Never trust the portal defaults. They are different in each tier and change over time.
3. Declare the filter of each subscription. Either **replace the `$Default` rule** by declaring a rule with exactly that name, or delete it in a step after deployment. Then **check** it.
4. Give each app identity the **smallest role on the smallest scope**: Sender on one topic, Receiver on one queue. Never give Data Owner on the namespace.

```bicep
// Shape only. Check the latest Microsoft.ServiceBus API version before use.
param location string = resourceGroup().location
param namespaceName string = 'qc-orders-sb-eu'
param paymentWorkerPrincipalId string
param checkoutApiPrincipalId string

resource sb 'Microsoft.ServiceBus/namespaces@2024-01-01' = {
  name: namespaceName
  location: location
  sku: { name: 'Premium', tier: 'Premium', capacity: 4 }
  properties: {
    disableLocalAuth: true          // no connection strings, Entra ID only
    minimumTlsVersion: '1.2'
    publicNetworkAccess: 'Disabled' // reach it through a private endpoint
    zoneRedundant: true
  }
}

resource orderEvents 'Microsoft.ServiceBus/namespaces/topics@2024-01-01' = {
  parent: sb
  name: 'order-events'
  properties: {
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    defaultMessageTimeToLive: 'P7D'
    maxSizeInMegabytes: 5120
    supportOrdering: true
  }
}

resource paymentCommands 'Microsoft.ServiceBus/namespaces/queues@2024-01-01' = {
  parent: sb
  name: 'payment-commands'
  properties: {
    requiresSession: true                   // one order at a time, in order
    maxDeliveryCount: 5                     // then automatic dead-letter
    lockDuration: 'PT1M'
    defaultMessageTimeToLive: 'P14D'
    deadLetteringOnMessageExpiration: true  // expired is visible, not silent
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    maxSizeInMegabytes: 5120
  }
}

resource paymentsSub 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2024-01-01' = {
  parent: orderEvents
  name: 'payments'
  properties: {
    lockDuration: 'PT1M'
    maxDeliveryCount: 5
    deadLetteringOnMessageExpiration: true
    deadLetteringOnFilterEvaluationExceptions: true   // filter errors become visible
    forwardTo: paymentCommands.name                   // fan-out here, ordering there
  }
}

resource fraudSub 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2024-01-01' = {
  parent: orderEvents
  name: 'fraud-review'
  properties: {
    lockDuration: 'PT1M'
    maxDeliveryCount: 5
    deadLetteringOnMessageExpiration: true
    deadLetteringOnFilterEvaluationExceptions: true
  }
}

// Declaring a rule named $Default replaces the match-everything rule with ours.
resource fraudRule 'Microsoft.ServiceBus/namespaces/topics/subscriptions/rules@2024-01-01' = {
  parent: fraudSub
  name: '$Default'
  properties: {
    filterType: 'SqlFilter'
    sqlFilter: { sqlExpression: 'sys.Label = \'OrderPlaced\' AND [high-value] = true' }
  }
}

resource paymentsRule 'Microsoft.ServiceBus/namespaces/topics/subscriptions/rules@2024-01-01' = {
  parent: paymentsSub
  name: '$Default'
  properties: {
    filterType: 'CorrelationFilter'
    correlationFilter: { label: 'OrderPlaced' }   // the fastest kind of filter
  }
}

// Built-in role IDs: check them in your tenant before relying on them.
var sbDataSender = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '69a216fc-b8fb-44d8-bc22-1f3c2cd27a39')
var sbDataReceiver = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4f6d3b9b-027b-4f4c-9142-0e5a2a2247e0')

resource checkoutCanSend 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(orderEvents.id, checkoutApiPrincipalId, sbDataSender)
  scope: orderEvents                       // one topic, not the namespace
  properties: {
    roleDefinitionId: sbDataSender
    principalId: checkoutApiPrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource workerCanReceive 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(paymentCommands.id, paymentWorkerPrincipalId, sbDataReceiver)
  scope: paymentCommands                   // one queue, not the namespace
  properties: {
    roleDefinitionId: sbDataReceiver
    principalId: paymentWorkerPrincipalId
    principalType: 'ServicePrincipal'
  }
}
```

**Check after every deployment.** One command line in the pipeline catches the fraud-team problem before it reaches production:

```bash
# Fail the pipeline if a filtered subscription still has a match-all rule.
az servicebus topic subscription rule list -g rg-qc-messaging \
  --namespace-name qc-orders-sb-eu --topic-name order-events \
  --subscription-name fraud-review \
  --query "[?sqlFilter.sqlExpression=='1=1'] | length(@)"
# Expect 0.
```

You may manage the setup from code instead (for example, a setup job in the release pipeline). Then `ServiceBusAdministrationClient` can create a subscription **together with its first rule**, so the match-everything rule never exists:

```csharp
// Run from a pipeline identity with Manage rights, never from the app itself.
var admin = new ServiceBusAdministrationClient(
    "qc-orders-sb-eu.servicebus.windows.net", new DefaultAzureCredential());

if (!await admin.SubscriptionExistsAsync("order-events", "fraud-review"))
{
    await admin.CreateSubscriptionAsync(
        new CreateSubscriptionOptions("order-events", "fraud-review")
        {
            MaxDeliveryCount = 5,
            LockDuration = TimeSpan.FromMinutes(1),
            DeadLetteringOnMessageExpiration = true,
            EnableDeadLetteringOnFilterEvaluationExceptions = true,
        },
        // This rule REPLACES $Default instead of sitting next to it.
        new CreateRuleOptions("high-value",
            new SqlRuleFilter("sys.Label = 'OrderPlaced' AND [high-value] = true")));
}

// A test that would have caught the fraud incident:
await foreach (var rule in admin.GetRulesAsync("order-events", "fraud-review"))
{
    if (rule.Name == "$Default" && rule.Filter is TrueRuleFilter)
        throw new InvalidOperationException("fraud-review still matches everything");
}
```

> **Try this yourself:** Today, run `az servicebus topic subscription rule list` on every subscription in your own namespace. Count how many have a `$Default` rule next to your own rule. In most teams, the answer is not zero.

### 3. Sending: one client, deterministic IDs, properties for routing

**The method:**

1. Create **one `ServiceBusClient` for each process** and keep it. It holds the AMQP (messaging protocol) connection. A new client for every request uses up all the network connections.
2. Sign in with **managed identity** through `DefaultAzureCredential`. A connection string is a password that never expires.
3. Give every message a **deterministic `MessageId`**, so duplicate detection works on retries.
4. Set **`SessionId`** when the order of messages for one order matters.
5. Copy routing facts into **`ApplicationProperties`** and **`Subject`**, because filters cannot read the body.
6. Set a **TTL for each message** when an old message is worse than no message.
7. Send many messages as a **batch**. `TryAddMessage` tells you when the batch is full. Also handle one message that is too big even for an empty batch.
8. **Schedule** a message and do not sleep in code. Keep the sequence number if you may cancel it.

```csharp
public sealed record OrderPlaced(
    string OrderId, string CustomerId, string Region,
    decimal Total, string Currency, DateTimeOffset PlacedAtUtc);

public sealed class OrderEventSender : IAsyncDisposable
{
    private readonly ServiceBusClient _client;
    private readonly ServiceBusSender _orderEvents;
    private readonly ServiceBusSender _reminders;

    public OrderEventSender(string fullyQualifiedNamespace)
    {
        // Steps 1 + 2: one client, no secrets.
        _client = new ServiceBusClient(fullyQualifiedNamespace, new DefaultAzureCredential(),
            new ServiceBusClientOptions
            {
                TransportType = ServiceBusTransportType.AmqpTcp, // WebSockets only if a firewall forces it
                RetryOptions = new ServiceBusRetryOptions
                {
                    Mode = ServiceBusRetryMode.Exponential,
                    MaxRetries = 5,
                    Delay = TimeSpan.FromMilliseconds(200),
                    MaxDelay = TimeSpan.FromSeconds(30),
                    TryTimeout = TimeSpan.FromSeconds(30),        // long enough to long-poll
                },
            });

        // Senders are cheap and thread-safe: one per destination, kept for the app's lifetime.
        _orderEvents = _client.CreateSender("order-events");
        _reminders = _client.CreateSender("delivery-reminders");
    }

    public Task PublishAsync(OrderPlaced order, CancellationToken ct) =>
        _orderEvents.SendMessageAsync(Build(order), ct);

    private static ServiceBusMessage Build(OrderPlaced order)
    {
        var m = new ServiceBusMessage(JsonSerializer.SerializeToUtf8Bytes(order))
        {
            MessageId = $"{order.OrderId}:OrderPlaced",   // step 3: NOT Guid.NewGuid()
            SessionId = order.OrderId,                    // step 4
            Subject = nameof(OrderPlaced),                // matchable as sys.Label
            CorrelationId = order.OrderId,                // ties logs together across hops
            ContentType = "application/json",
            TimeToLive = TimeSpan.FromHours(24),          // step 6
        };
        m.ApplicationProperties["region"] = order.Region;            // step 5
        m.ApplicationProperties["high-value"] = order.Total > 1000m;
        m.ApplicationProperties["schema-version"] = 1;
        return m;
    }

    // Step 7: batching. Often the difference between hundreds and thousands of messages a second.
    public async Task PublishManyAsync(IReadOnlyList<OrderPlaced> orders, CancellationToken ct)
    {
        var batch = await _orderEvents.CreateMessageBatchAsync(ct);
        try
        {
            foreach (var order in orders)
            {
                var message = Build(order);
                if (batch.TryAddMessage(message)) continue;

                if (batch.Count == 0)
                {
                    // Too big even on its own. It will NEVER fit. Use a claim check instead.
                    throw new InvalidOperationException($"{message.MessageId} exceeds the max size");
                }

                await _orderEvents.SendMessagesAsync(batch, ct);
                batch.Dispose();
                batch = await _orderEvents.CreateMessageBatchAsync(ct);
                if (!batch.TryAddMessage(message))
                    throw new InvalidOperationException($"{message.MessageId} exceeds the max size");
            }
            if (batch.Count > 0) await _orderEvents.SendMessagesAsync(batch, ct);
        }
        finally { batch.Dispose(); }
    }

    // Step 8: "remind Geeta the day before delivery", and cancel if the date moves.
    public async Task<long> ScheduleReminderAsync(string orderId, DateTimeOffset deliveryDay, CancellationToken ct)
    {
        var reminder = new ServiceBusMessage(BinaryData.FromObjectAsJson(new { orderId }))
        {
            MessageId = $"{orderId}:DeliveryReminder:{deliveryDay:yyyyMMdd}",
            Subject = "DeliveryReminder",
        };
        return await _reminders.ScheduleMessageAsync(reminder, deliveryDay.AddDays(-1), ct);
        // Store the returned sequence number with the order.
    }

    public Task CancelReminderAsync(long sequenceNumber, CancellationToken ct) =>
        _reminders.CancelScheduledMessageAsync(sequenceNumber, ct);

    public async ValueTask DisposeAsync()
    {
        await _orderEvents.DisposeAsync();
        await _reminders.DisposeAsync();
        await _client.DisposeAsync();
    }
}
```

> **Watch out!** QuickCart sends through the **outbox relay** from [Chapter 3](#messaging-outbox), never directly from the checkout request. The relay calls the sender above. Its deterministic `MessageId` plus duplicate detection makes one case harmless: the relay publishes and then crashes before it marks the row as sent.

**Special cases:**

- **One message too big for any batch.** The `batch.Count == 0` check finds a message that can never fit, before an empty batch is sent. Send it with a claim check instead.
- **Retries can change the order.** The send of message 1 for an order fails, and the retry happens after message 2 was sent. Then the session receives 2 before 1. When order matters, wait for each send of one order before you start the next one.
- **Scheduling far ahead.** A scheduled message counts in the entity's size from the moment you schedule it. A year of reminders scheduled at once is a large backlog that you do not see.

### 4. Receiving: Processor vs Receiver, and settling on every path

Two client types read messages, and the choice matters:

| | `ServiceBusProcessor` | `ServiceBusReceiver` |
|---|---|---|
| **Style** | Push: you register a handler, and it gives you the messages | Pull: you call `ReceiveMessagesAsync` in your own loop |
| **Lock renewal** | **Automatic**, up to `MaxAutoLockRenewalDuration` | Manual: you call `RenewMessageLockAsync` |
| **Concurrency** (work at the same time) | `MaxConcurrentCalls` (or the session settings) | Whatever your loop does |
| **Long polling** (waiting for messages) | Done for you | Your `TryTimeout` and wait time; with short timeouts you pay for empty receives on Standard |
| **Use it for** | **Almost every worker** | Jobs that empty the DLQ, batch jobs, admin tools, exact control |

**The method for a worker:**

1. Receive in **PeekLock** mode.
2. Turn **auto-complete off**, so you decide every result yourself.
3. Set **`PrefetchCount = 0`** and a small **`MaxConcurrentCalls`**. Increase them only when your measurements support it.
4. Set **`MaxAutoLockRenewalDuration`** to your **worst realistic** handler time, not the average.
5. **Check the idempotency store first.** If the message was already processed, complete it and return.
6. Do the work, record it as processed, then **complete**.
7. For bad data or a business "no": **dead-letter** at once with a clear reason.
8. For anything else: **abandon** and let `MaxDeliveryCount` count.

```csharp
public sealed class InvoiceWorker : BackgroundService
{
    private readonly ServiceBusProcessor _processor;
    private readonly IIdempotencyStore _processed;
    private readonly IInvoiceRenderer _renderer;
    private readonly ILogger<InvoiceWorker> _log;

    public InvoiceWorker(ServiceBusClient client, IIdempotencyStore processed,
                         IInvoiceRenderer renderer, ILogger<InvoiceWorker> log)
    {
        (_processed, _renderer, _log) = (processed, renderer, log);

        _processor = client.CreateProcessor("order-events", "invoices", new ServiceBusProcessorOptions
        {
            ReceiveMode = ServiceBusReceiveMode.PeekLock,           // step 1
            AutoCompleteMessages = false,                           // step 2
            PrefetchCount = 0,                                      // step 3: the sale-day fix
            MaxConcurrentCalls = 8,
            MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5),   // step 4: slow-day worst case
        });
        _processor.ProcessMessageAsync += HandleAsync;
        _processor.ProcessErrorAsync += args =>
        {
            // Connection and lock-renewal problems arrive here, not in the handler.
            _log.LogWarning(args.Exception, "Service Bus error from {Source} on {Entity}",
                args.ErrorSource, args.EntityPath);
            return Task.CompletedTask;
        };
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await _processor.StartProcessingAsync(stoppingToken);
        try { await Task.Delay(Timeout.Infinite, stoppingToken); }
        catch (OperationCanceledException) { }
        finally { await _processor.StopProcessingAsync(); }   // let in-flight messages finish
    }

    private async Task HandleAsync(ProcessMessageEventArgs args)
    {
        var msg = args.Message;
        var ct = args.CancellationToken;
        var key = $"invoice:{msg.MessageId}";

        try
        {
            if (await _processed.ExistsAsync(key, ct))              // step 5
            {
                await args.CompleteMessageAsync(msg, ct);
                return;
            }

            var captured = msg.Body.ToObjectFromJson<PaymentCaptured>()
                           ?? throw new JsonException("empty body");

            await _renderer.RenderAndEmailAsync(captured, ct);       // the slow part
            await _processed.AddAsync(key, ct);                      // step 6
            await args.CompleteMessageAsync(msg, ct);
        }
        catch (JsonException ex)                                     // step 7
        {
            await args.DeadLetterMessageAsync(msg, "DeserializationFailed", Truncate(ex.Message), ct);
        }
        catch (InvoiceRejectedException ex)                          // step 7: a business "no"
        {
            await args.DeadLetterMessageAsync(msg, "InvoiceRejected", ex.Reason, ct);
        }
        catch (Exception ex)                                         // step 8
        {
            _log.LogWarning(ex, "Transient failure on {Id}, delivery {Count}", msg.MessageId, msg.DeliveryCount);
            await args.AbandonMessageAsync(msg, cancellationToken: ct);
        }
    }

    private static string Truncate(string s) => s.Length <= 1000 ? s : s[..1000];
}
```

> **Aha!** The idempotency check is not optional. The worker above can still send a **second email** if it crashes after `RenderAndEmailAsync` but before `AddAsync`. Exactly-once email is not fully possible, but you can make the gap smaller. Record "email sent" with the email provider's own idempotency key. Or create the PDF first, save it, and send it in a separate step. [Chapter 2](#messaging-delivery) explains why you can never close this gap completely.

**Special cases:**

- **Shutdown looks like a failure.** When the processor stops, the handler's cancellation token (a stop signal) fires, and `RenderAndEmailAsync` throws `OperationCanceledException`. The catch-all block treats it as temporary and abandons the message (or the lock just expires). So `DeliveryCount` goes up with every deployment. Count abandons from cancellation separately, so deployments do not look like an incident.
- **The error handler is not for messages.** `ProcessErrorAsync` gets connection and renewal errors, not a message to settle. Do not try to dead-letter from it.

#### Defer: when the second message arrives first

**The method:**

1. A message arrives that you cannot handle **yet** (for example `StockReserved` before `PaymentCaptured`).
2. Call **defer**. The message is hidden but kept, and it keeps its **sequence number**.
3. **Save the sequence number** where you will look later. Session state is perfect for this.
4. When the missing message arrives, **get the deferred one by its sequence number**, process it and complete it.

```csharp
// Inside a session handler (see section 6). Shape only.
if (msg.Subject == "StockReserved" && state.Step != "PaymentCaptured")
{
    state.DeferredSequenceNumbers.Add(msg.SequenceNumber);     // step 3
    await args.SetSessionStateAsync(BinaryData.FromObjectAsJson(state), ct);
    await args.DeferMessageAsync(msg, cancellationToken: ct);   // step 2
    return;
}

// Later, once PaymentCaptured has been handled:
var deferred = await args.GetReceiveActions()
    .ReceiveDeferredMessagesAsync(state.DeferredSequenceNumbers, ct);   // step 4
```

> **Watch out!** If you lose track of a deferred message, it is almost certainly lost. It stays in the queue until its TTL expires, and normal receives do not see it. Always save the sequence number in durable state (saved on disk or database) **before** you defer.

### 5. Locks, renewal and prefetch: the sale-day fix

**The method for choosing lock settings:**

1. Measure your handler's **p99 time on a bad day**, when downstream services (the ones you call) are slow, not when they are healthy.
2. If it is well under the lock duration (60 seconds by default), you are finished. Keep prefetch at 0.
3. If not, set **`MaxAutoLockRenewalDuration`** higher than that bad-day p99. The processor renews the lock in the background.
4. If work can take many minutes, **split it**. Write a "to do" record and complete the message quickly. Do the slow part with a claim check or a second queue.
5. Increase the entity's **lock duration** (up to 5 minutes) only as the last choice. Longer locks also mean that a crashed worker hides a message for longer.
6. Turn prefetch on only with proof. Keep (prefetch ÷ concurrency) × bad-day handler time well under the lock.

QuickCart's changes after the sale:

| Setting | Before | After | Why |
|---|---|---|---|
| `PrefetchCount` | 200 | **0** | No locked messages wait in a buffer |
| `MaxAutoLockRenewalDuration` | `0` (off) | **5 minutes** | Enough for a 25-second PDF, with plenty of extra time |
| `MaxConcurrentCalls` | 8 | 8 | Concurrency was not the problem; prefetch was |
| Invoice design | Create and email in one handler | **Create, save the PDF in Blob, then a separate `SendInvoice` message** | The slow step cannot hold the lock of the fast one |
| Email | No idempotency | **The email provider's idempotency key = invoice ID** | A duplicate delivery cannot become a duplicate email |
| Monitoring | None | **A chart of `DeliveryCount` values and a lock-renewal counter** | More messages with high counts mean that locks are expiring |

Here is the new invoice path, with renewal working in the background:

```mermaid
sequenceDiagram
  participant SB as Service Bus
  participant P as Processor
  participant H as Invoice handler
  participant BL as Blob Storage
  SB->>P: deliver PaymentCaptured for QC-20417, lock 60 s
  Note over P: PrefetchCount 0, so nothing waits locked in a buffer
  P->>H: hand over the message
  loop while the handler renders the PDF, for up to 5 minutes
    P->>SB: renew the lock
  end
  H->>BL: store the rendered PDF
  H->>SB: send a separate SendInvoice message
  H->>SB: complete PaymentCaptured
  Note over SB,H: One delivery. A slow template service only adds delay.
```

> **Production war story:** In a very similar incident in the source material, a payment worker had prefetch 100 and a 2-second handler. Messages near the end of the buffer expired before anyone touched them. They were delivered again to other workers. The payment provider reported duplicate capture *attempts*. Idempotency keys meant that no customer was charged twice. Without them, the team would have had to refund customers. The fix was the same: prefetch 0, lower concurrency, renewal sized for the worst case, and an alert on high delivery counts.

### 6. Sessions: ordered sagas with built-in state

**The method:**

1. Turn on **`requiresSession`** on the queue. You cannot change it later, so decide at the start.
2. Senders set **`SessionId = orderId`**.
3. Use a **session processor**. `MaxConcurrentSessions` is how many *different* orders one instance handles at the same time. **Keep `MaxConcurrentCallsPerSession` at 1**. If you raise it, you destroy the order that you turned sessions on for.
4. At the start of each message, read the **session state**. Move the saga forward, write the state back, then complete. This order matters. If you crash after writing the state but before completing, the redelivered message sees the new state and can safely skip.
5. When the saga ends, **clear the state and release the session**, so it does not stay around.
6. Choose the number of pods from the **realistic number of sessions at one time**, and stop autoscaling there. More pods than active sessions means pods with nothing to do.

```csharp
public sealed class OrderSagaWorker : BackgroundService
{
    private readonly ServiceBusSessionProcessor _processor;

    public OrderSagaWorker(ServiceBusClient client)
    {
        _processor = client.CreateSessionProcessor("payment-commands", new ServiceBusSessionProcessorOptions
        {
            MaxConcurrentSessions = 32,          // 32 different orders at once per instance
            MaxConcurrentCallsPerSession = 1,    // step 3: always 1
            AutoCompleteMessages = false,
            MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5),
            SessionIdleTimeout = TimeSpan.FromSeconds(30),   // let go of quiet sessions
        });
        _processor.ProcessMessageAsync += HandleAsync;
        _processor.ProcessErrorAsync += _ => Task.CompletedTask;   // log it in real code
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await _processor.StartProcessingAsync(stoppingToken);
        try { await Task.Delay(Timeout.Infinite, stoppingToken); }
        catch (OperationCanceledException) { }
        finally { await _processor.StopProcessingAsync(); }
    }

    private static async Task HandleAsync(ProcessSessionMessageEventArgs args)
    {
        var ct = args.CancellationToken;
        var raw = await args.GetSessionStateAsync(ct);                       // step 4
        var state = raw is null ? new SagaState(args.SessionId, "Started")
                                : raw.ToObjectFromJson<SagaState>()!;

        var next = (state.Step, args.Message.Subject) switch
        {
            ("Started", "OrderPlaced")            => state with { Step = "AwaitingPayment" },
            ("AwaitingPayment", "PaymentCaptured") => state with { Step = "AwaitingStock" },
            ("AwaitingStock", "StockReserved")     => state with { Step = "Completed" },
            _ => state,   // already handled or unexpected: no change, still complete it
        };

        await args.SetSessionStateAsync(BinaryData.FromObjectAsJson(next), ct);
        await args.CompleteMessageAsync(args.Message, ct);

        if (next.Step == "Completed")                                       // step 5
        {
            await args.SetSessionStateAsync(null, ct);
            args.ReleaseSession();
        }
    }

    private sealed record SagaState(string OrderId, string Step);
}
```

The saga in that handler is a small state machine (a fixed set of steps), saved in session state between messages:

```mermaid
stateDiagram-v2
  [*] --> Started: first message, no session state yet
  Started --> AwaitingPayment: OrderPlaced
  AwaitingPayment --> AwaitingStock: PaymentCaptured
  AwaitingStock --> Completed: StockReserved
  Completed --> [*]: clear the state and release the session
  note right of AwaitingPayment
    A duplicate or unexpected message leaves
    the state unchanged and is still completed
  end note
```

The fix for the Friday load test was **one line in the test script**: create 20,000 different order IDs, not 8. The real production fix was a limit. QuickCart set its KEDA `maxReplicaCount` close to the realistic number of sessions at one time, divided by `MaxConcurrentSessions`.

That saved money and stopped the question "why do 50 pods do nothing?". [Chapter 9](#messaging-dapr-keda) explains KEDA in detail.

> **Mini-challenge:** QuickCart's notification queue also has sessions on "for ordering". Is it worth limiting parallel work to keep marketing emails in order for each customer? What do you lose and what do you gain if you turn it off?
>
> <details><summary>Answer</summary>
>
> Usually it is not worth it. If two marketing emails to one customer arrive in the "wrong" order, nobody is harmed. But sessions limit parallel work to the number of customers with waiting mail, and add session-lock cost. Without sessions, you get simple competing consumers (workers that share one queue) that grow with the number of pods. The problem: you cannot change `requiresSession` on an existing queue. So you create a new queue, point senders to it, empty the old one and delete it.
>
> </details>

### 7. Filters and actions in code

**The method:**

1. Decide the facts to route on (type, region, value group, tenant). Put their names in **a shared contract package** (shared code for message shapes), so a producer cannot rename one by mistake.
2. For simple "equals" checks, prefer **correlation filters**. They cost the least.
3. Use **SQL filters** for ranges and combinations.
4. Keep **dead-lettering on filter evaluation exceptions** on. Then a broken filter appears as a DLQ entry and does not send messages to the wrong place silently.

```csharp
public static class OrderProps   // step 1: one source of truth for property names
{
    public const string Region = "region";
    public const string HighValue = "high-value";
    public const string SchemaVersion = "schema-version";
}

// Step 2: correlation filter, exact matches only, very fast.
var euInventory = new CreateRuleOptions("eu-orders", new CorrelationRuleFilter
{
    Subject = "OrderPlaced",
    ApplicationProperties = { [OrderProps.Region] = "eu" },
});

// Step 3: SQL filter plus an action that tags the copy.
var priorityFraud = new CreateRuleOptions("very-high-value",
    new SqlRuleFilter($"sys.Label = 'OrderPlaced' AND [{OrderProps.HighValue}] = true"))
{
    Action = new SqlRuleAction("SET [review-priority] = 'urgent'"),
};
```

> **Production war story:** In the source material, a producer deployment renamed `customer-tier` to `customerTier`. A SQL filter used the old name and started to fail on every message. The subscription's DLQ filled with `FilterEvaluationExceptionOccurred`. A DLQ size alert, added after an earlier incident, fired within minutes. **The fix for one incident caught the next one.** The lasting fix was the shared package of property names.

### 8. Transactions: complete-and-send as one step

**The method:**

1. Turn on **cross-entity transactions** on the client.
2. Inside one transaction scope, **receive and complete** the input message and **send** the output messages.
3. Commit. If anything fails, everything is rolled back (undone). The input message is available again, and no outputs were sent.
4. Remember the limit: **everything must be in the same namespace**, and your database is **not** part of it.

```csharp
var client = new ServiceBusClient(fqns, new DefaultAzureCredential(),
    new ServiceBusClientOptions { EnableCrossEntityTransactions = true });   // step 1

var receiver = client.CreateReceiver("payment-commands");
var toShipping = client.CreateSender("shipping-commands");
var toEvents = client.CreateSender("order-events");

var msg = await receiver.ReceiveMessageAsync(TimeSpan.FromSeconds(30), ct);
if (msg is not null)
{
    using (var tx = new TransactionScope(TransactionScopeAsyncFlowOption.Enabled))
    {
        // The first operation picks the entity the transaction runs through.
        await receiver.CompleteMessageAsync(msg, ct);                        // step 2
        await toShipping.SendMessageAsync(new ServiceBusMessage("ship QC-20417") { MessageId = "QC-20417:Ship" }, ct);
        await toEvents.SendMessageAsync(new ServiceBusMessage("payment done") { MessageId = "QC-20417:PaymentCompleted" }, ct);
        tx.Complete();                                                       // step 3
    }
}
```

> **Watch out!** People see "transactions" and try to put an EF Core `SaveChanges` inside the same scope. It does not work as they hope. The broker and your database do not share a transaction coordinator (a part that commits both together). For "database + broker", use the outbox ([Chapter 3](#messaging-outbox)).

### 9. Big payloads: the claim check

**The method:**

1. Write the large content (PDF, warehouse list, image batch) to **Blob Storage**. Build the file name from the business ID.
2. Send a **small message** with the file's location, size, content hash and type.
3. The consumer reads the message and **downloads the file with its own managed identity**. It checks the hash and then processes the file.
4. Delete old files with a Blob **lifecycle policy** (an automatic delete rule) after the keeping time, not inside the handler.

```csharp
// Sender side
var blob = container.GetBlobClient($"invoices/{orderId}.pdf");
await blob.UploadAsync(BinaryData.FromBytes(pdfBytes), overwrite: true, ct);    // step 1

var ticket = new ServiceBusMessage(BinaryData.FromObjectAsJson(new
{
    orderId,
    blobUri = blob.Uri.ToString(),                 // no SAS token: the consumer uses managed identity
    sha256 = Convert.ToHexString(SHA256.HashData(pdfBytes)),
}))
{ MessageId = $"{orderId}:SendInvoice", Subject = "SendInvoice" };
await invoiceSender.SendMessageAsync(ticket, ct);                                 // step 2
```

### 10. Throughput, throttling and the bill

**How each tier charges** (check the Azure pricing page for current numbers; this page never gives prices):

| Tier | You pay for | The trap |
|---|---|---|
| **Basic** | Operations | No topics or sessions. You will grow out of it immediately. |
| **Standard** | A base fee **plus every operation**: sends, deliveries, completes, **and receives that return nothing** | Copying to many subscriptions and repeated checking make far more operations than messages |
| **Premium** | **Messaging units per hour**; operations included | Capacity comes in fixed steps; you pay all month for spare room for the peak |

**Count operations, not messages.** On a topic, one message costs:

> **operations per message ≈ 1 send + (subscriptions × 2)**, because each subscription has one delivery and one complete

With 8,000 events a second and six subscriptions, that is **13 operations per event**. This is about 104,000 operations a second, or about 270 billion a month at that rate. This is how a clickstream on Standard gives a shocking bill. A team that plans for "8,000 operations a second" is wrong by 13 times.

> **Watch out!** **Standard charges for empty receives.** Think of your own loop with a one-second `TryTimeout` inside `while (true)`. On a queue with *no* messages, it makes millions of paid operations a month. Use `ServiceBusProcessor`, or keep `TryTimeout` at the default 30 seconds, so the call waits for messages. If the operation count is far higher than the message count, check this first.

**Premium throttling** (`ServiceBusException` with reason `ServiceBusy`) means that you have used all your messaging units. The SDK retries with backoff. Your jobs are:

1. **Alert when namespace CPU is above about 70%**. This is an *early* warning, before throttling starts.
2. **Add capacity before known peaks** (sales, Black Friday). Going from 4 to 8 MUs takes a minute or two with no downtime. It doubles the hourly cost while it is on.
3. **Reduce capacity after the peak.** Nobody remembers this, so write it in the runbook (the written steps).

```bash
# Pre-scale before the sale, scale back after. Only 1, 2, 4, 8, 16 are valid.
az servicebus namespace update -g rg-qc-messaging -n qc-orders-sb-eu --capacity 8
```

> **Mini-challenge:** On a normal Tuesday, `qc-orders-sb-eu` uses 4 messaging units at about 60% CPU. The Black Friday forecast is 12 times a normal Tuesday's order commands (illustrative). Is adding capacity before the day enough?
>
> <details><summary>Answer</summary>
>
> No. The largest step from 4 units is 16. That is four times the capacity, for twelve times the load. You must reduce the work for each order (send in batches, fewer subscriptions, fewer extra properties). Split by business area, so notifications do not share the orders namespace. Move very high streams to Event Hubs. Then add capacity for what is left, and load-test it before the day.
>
> </details>

### 11. Geo-recovery: what to deploy and how to fail over

**The method for choosing:**

1. Write down your **RPO** (how much data you can lose) and **RTO** (how long you can be down) for *messages*, not only for databases.
2. If you can accept losing waiting messages, and you mainly need the **entity definitions** in a second region, Geo-DR is enough.
3. If waiting messages must survive, use **Geo-Replication** on Premium. Learn its replication mode and how the switch works.
4. If you need **active-active** (both regions serve traffic) or full control, run **separate namespaces in each region**, with an outbox in each region that can publish again.
5. Whatever you choose, **practise it**. A failover that you never tested is only a hope, not a plan.

| Option | RPO for messages | Effort | Fits QuickCart for |
|---|---|---|---|
| **Geo-DR (metadata only)** | **All waiting messages are lost** | Low | Notification queues where a lost reminder is acceptable |
| **Geo-Replication (Premium)** | Small (depends on the replication mode) | Medium | Payment and order commands |
| **Independent namespaces + outbox replay** | Whatever the outbox can rebuild | High | Regional order intake in the EU, US and APAC ([Chapter 7](#messaging-choosing)) |

**Geo-DR failover steps (short):**

1. Confirm that the problem affects the whole region (Azure Service Health), and that the SDK's retries are not enough.
2. Call the messaging lead **and a business decision-maker**. Waiting messages will be lost, so this is a business decision.
3. Switch the alias: `az servicebus georecovery-alias fail-over -g <rg> --namespace-name <secondary> --alias <alias>`. Run it against the second namespace.
4. Clients that use the **alias hostname** connect to the new main namespace.
5. **Publish again from the outbox** for the time around the failover. This is why the outbox matters.
6. Afterwards, **build the pair again** before you can ever switch back.

**Geo-Replication promotion (short):** make the second namespace the main one. Use a *planned* promotion when the main one is healthy, and a *forced* one when it is not. Clients keep using the namespace hostname.

Then check how many messages may not have been copied in your mode, and fix the gap from the outbox. Check the current docs for the exact commands and for the good and bad points of each replication mode, because this feature is newer and still changing.

### 12. Security: zero passwords, smallest scopes

**The method:**

1. Set **`disableLocalAuth: true`**, so connection strings and SAS keys do not work at all.
2. Every app uses a **managed identity** (workload identity on AKS). Use `DefaultAzureCredential` in development, and preferably `ManagedIdentityCredential` in production.
3. Give **Data Sender**, **Data Receiver** or **Data Owner** on each **entity**. Never give Data Owner on the namespace.
4. Connect to Premium through a **private endpoint** (a private network address, `privatelink.servicebus.windows.net`), with public network access turned off.
5. Use **customer-managed keys** (encryption keys that you hold) only if your compliance rules require it.
6. Turn on **diagnostic settings** on the first day. They cannot record the past.

| Role | Can do | Give it to |
|---|---|---|
| **Azure Service Bus Data Sender** | Send | Checkout API, outbox relay |
| **Azure Service Bus Data Receiver** | Receive and settle | Workers |
| **Azure Service Bus Data Owner** | Send, receive and manage entities | The provisioning pipeline, nothing else |

> **Aha!** Giving the smallest access is not only about attackers. With Owner rights on the whole namespace, a buggy app can delete a queue during a deployment. With Receiver rights on one queue, it cannot.

> **Boundary check:** `disableLocalAuth` stops SAS keys. It does not stop mistakes by people with Azure RBAC (role-based access) rights on the namespace. Management roles (Contributor, Owner) can still change or delete entities. So the pipeline identity and the people with those roles are your real risk. Review them like production database admins.

### 13. Monitoring: you can't look inside, so instrument around it

"Let me log in to the broker and look," says Amit.

**"You can't,"** you say. "There are no broker logs, no shell and no thread dumps."

You get Azure Monitor metrics, the diagnostic logs that you turned on **before**, and the telemetry from your own client code.

**Important broker metrics.** For example, a queue that gets 100 messages a minute should call somebody when about 1,000 are waiting.

| Metric | Means | Alert when |
|---|---|---|
| `ActiveMessages` | Waiting messages in each entity | More than about 10 minutes of normal traffic |
| `DeadletteredMessages` | Something will never succeed | **Above 0, always** |
| `ThrottledRequests` | Too much load for the capacity | Above 0 for 5 minutes |
| `ServerErrors` | A fault on the Azure side | Above 0 for 5 minutes; check Service Health |
| `UserErrors` | Your bug: sign-in, missing entity, bad filter | When the rate stays high |
| `NamespaceCpuUsage` | Spare capacity on Premium | Above about 70%: add capacity before throttling starts |
| `ActiveConnections` | Are consumers connected? | Falls to 0 while messages wait |
| `Size` | Getting close to the entity's size limit | Above 80% of the maximum |

**Client-side metrics** are even more important here than on a broker that you host yourself, because only the client can see these things:

| Client metric | Why | Catches |
|---|---|---|
| Handler time (spread of values) | Compare it with the lock duration | Storms of expired locks |
| Spread of `DeliveryCount` values | More high values mean expiring locks or poison messages (that always fail) | Sale-day duplicates |
| Settlement results (complete, abandon, dead-letter, defer) | Shows how your failure handling behaves | Silent dead-lettering |
| Lock renewal count | Renewals mean that handlers are slow | Slow dependencies |
| Active session count | The real limit on parallel work | The test with 60 pods doing nothing |

```csharp
// Program.cs: traces and metrics to Application Insights.
// The Azure Monitor OpenTelemetry Distro picks up Azure SDK spans; check the
// SDK docs if you wire OpenTelemetry by hand.
builder.Services.AddOpenTelemetry()
    .WithMetrics(m => m.AddMeter("QuickCart.Messaging"))
    .UseAzureMonitor();

// In the worker
static readonly Meter Meter = new("QuickCart.Messaging");
static readonly Histogram<double> HandlerSeconds = Meter.CreateHistogram<double>("sb.handler.duration", "s");
static readonly Histogram<int> DeliveryCounts = Meter.CreateHistogram<int>("sb.delivery.count");

DeliveryCounts.Record(msg.DeliveryCount, new KeyValuePair<string, object?>("entity", "invoices"));
HandlerSeconds.Record(sw.Elapsed.TotalSeconds,
    new KeyValuePair<string, object?>("entity", "invoices"),
    new KeyValuePair<string, object?>("outcome", outcome));
```

**KQL (Azure query language) for what metrics do not show** (diagnostic log formats change, so check the current table and column names):

```kusto
// Dead-letter reasons, grouped. Run this BEFORE fixing anything:
// a thousand dead letters is usually one bug.
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.SERVICEBUS"
| where Category == "OperationalLogs" and OperationName == "DeadLetter"
| summarize count() by Reason = tostring(parse_json(Properties).reason), EntityName
| order by count_ desc
```

```kusto
// Operations per day, the cost early-warning. Catches the clickstream bill
// and the empty-receive loop before finance does.
AzureMetrics
| where ResourceProvider == "MICROSOFT.SERVICEBUS"
| where MetricName in ("IncomingMessages", "OutgoingMessages", "IncomingRequests")
| summarize Total = sum(Total) by bin(TimeGenerated, 1d), MetricName
| render columnchart
```

> **Watch out!** **A DLQ alert at "above 100" is too late.** The normal state of a dead-letter queue is **zero**. Alert on **above 0**, give every DLQ a **named owner**, and run a scheduled job that empties and checks it. QuickCart learns what happens without this in [Chapter 11](#messaging-operations). [Chapter 8](#messaging-failures) explains DLQ checking and replay in detail.

> **Mini-challenge:** The DLQ alert on `invoices` fires 40 times a day, every day, for `DeserializationFailed`. All 40 come from a test producer that a QA (testing) team points at production. Someone suggests raising the alert limit to 100. What do you do instead?
>
> <details><summary>Answer</summary>
>
> Fix the cause. The test producer should not have a Data Sender role on a production topic, so remove it and give QA its own namespace. Then empty and delete those dead letters. If you raise the limit, everyone learns to ignore the alert, and the next real poison message hides in the noise. If you really cannot stop a known source, alert for each reason, not on the total.
>
> </details>

### 14. A quick health check from code

When the portal is slow and you need numbers in a script or a dashboard API:

```csharp
var admin = new ServiceBusAdministrationClient(fqns, new DefaultAzureCredential());

var q = (await admin.GetQueueRuntimePropertiesAsync("payment-commands", ct)).Value;
Console.WriteLine($"active={q.ActiveMessageCount} dlq={q.DeadLetterMessageCount} " +
                  $"scheduled={q.ScheduledMessageCount} transferDlq={q.TransferDeadLetterMessageCount}");

var s = (await admin.GetSubscriptionRuntimePropertiesAsync("order-events", "invoices", ct)).Value;
Console.WriteLine($"invoices: active={s.ActiveMessageCount} dlq={s.DeadLetterMessageCount}");
```

> **Aha!** `TransferDeadLetterMessageCount` counts the queue that everybody forgets. It fills when auto-forwarding fails, and no default dashboard shows it. Add it to yours.

### QuickCart's architecture after the redesign

```mermaid
flowchart TB
  API["Outbox relay<br/>deterministic MessageId"] --> TOPIC["Topic order-events<br/>duplicate detection on"]
  TOPIC --> S1["Sub payments<br/>correlation filter OrderPlaced"]
  TOPIC --> S2["Sub fraud-review<br/>high-value only"]
  TOPIC --> S3["Sub invoices<br/>PaymentCaptured"]
  TOPIC --> S4["Sub audit<br/>everything, on purpose"]
  S1 -->|"auto-forward"| Q1["Queue payment-commands<br/>sessions, key orderId"]
  Q1 --> PAY["Saga worker<br/>session state"]
  S2 --> FRAUD["Fraud review"]
  S3 --> INV["Invoice worker<br/>prefetch 0, renewal 5 min"]
  INV -->|"claim check"| BLOB["Blob Storage<br/>invoice PDFs"]
  Q1 -.->|"after 5 deliveries"| DLQ["Central DLQ triage<br/>alert above 0"]
  S3 -.->|"after 5 deliveries"| DLQ
```

### Production guardrails

"Eighteen points," says Amit. "Which ones would have saved our week?"

"Prefetch, `$Default` and the number of sessions," you say. "One for each bad day."

- [ ] **Premium** for production; never Basic.
- [ ] `disableLocalAuth: true`; only managed identities; **roles given for each entity**.
- [ ] Private endpoint with public access disabled (Premium).
- [ ] The setup is in **Bicep or the operator**, never made by hand in the portal.
- [ ] **No `$Default` rule** next to your own rule; a pipeline check makes sure.
- [ ] `deadLetteringOnFilterEvaluationExceptions` and `deadLetteringOnMessageExpiration` **on**.
- [ ] **PeekLock** everywhere; `ReceiveAndDelete` needs a written reason.
- [ ] `AutoCompleteMessages = false`; every code path settles explicitly.
- [ ] `PrefetchCount = 0` unless measurements support more; `MaxAutoLockRenewalDuration` at least the bad-day p99.
- [ ] Deterministic `MessageId`; duplicate detection on; **consumers idempotent in any case**.
- [ ] Sessions only where order is really needed; autoscaling stops at a realistic number of sessions.
- [ ] Routing facts in `ApplicationProperties`, with names from a **shared contract package**.
- [ ] Claim check for anything big; never depend on 100 MB messages.
- [ ] Alerts: DLQ **above 0**, throttling, CPU above 70%, no consumers while messages wait, many high delivery counts.
- [ ] Diagnostic settings on from the first day.
- [ ] A cost alert on **operations** (Standard) or **MU hours** (Premium).
- [ ] A written and **practised** geo plan, with an honest RPO for waiting messages.
- [ ] Clean shutdown: `StopProcessingAsync`, and a termination grace period (time before the pod is killed) long enough for work in progress.

---

## Hands-on lab

Now you cause every surprise of that week yourself, on a queue where nobody waits for an invoice.

**Goal:** watch the lease model fail, and then fix it.

**Setup.** Use the **Service Bus emulator** (a local copy for testing) for development. Microsoft publishes it as a Docker installer that runs next to a SQL container. Check its current status, supported features and config format.

You define entities in a JSON config file. You connect with the emulator's documented development connection string (it uses `UseDevelopmentEmulator=true`). If the emulator does not support a feature you need, use a small **Standard** development namespace. Sessions need Standard or higher.

**Exercise 1: make a lock expire.**

1. Create a queue with a **30-second lock duration** and `MaxDeliveryCount = 5`.
2. Write a processor with `MaxAutoLockRenewalDuration = TimeSpan.Zero`, and a handler that waits 45 seconds before it completes.
3. Send one message. **Watch:** `DeliveryCount` goes to 2 while the first handler is still running. Then the first `CompleteMessageAsync` throws `MessageLockLost`.
4. Set `MaxAutoLockRenewalDuration` to 2 minutes and try again. **Watch:** one delivery, no error.

**Exercise 2: the prefetch trap.**

1. Same queue, renewal on, a handler that takes 2 seconds, `MaxConcurrentCalls = 1`, **`PrefetchCount = 50`**.
2. Send 50 messages. **Watch:** messages near the end of the buffer are delivered again, even with renewal on. Renewal starts in the handler, not in the buffer.
3. Set prefetch to 0. The duplicates stop.

**Exercise 3: the `$Default` rule.**

1. Create a topic and a subscription. Then **add** a rule `[high-value] = true` without deleting anything.
2. Send one message with `high-value = false`. **Watch:** it arrives anyway.
3. Delete `$Default` and send again. Now it is removed.

**Exercise 4: sessions limit parallel work.**

1. Make a queue with sessions. Run a processor with `MaxConcurrentSessions = 20`.
2. Send 200 messages spread over **4** session IDs. **Watch:** only 4 handlers are ever busy.
3. Spread them over 200 session IDs. **Watch:** 20 handlers are busy.

Exercise 4 shows the sessions formula from earlier:

```mermaid
flowchart LR
  subgraph RUN1["Run 1 · 200 messages over 4 session IDs"]
    A1["4 sessions<br/>50 messages each"] --> A2["Processor<br/>MaxConcurrentSessions 20"] --> A3["4 handlers busy<br/>16 slots idle"]
  end
  subgraph RUN2["Run 2 · 200 messages over 200 session IDs"]
    B1["200 sessions<br/>1 message each"] --> B2["Processor<br/>MaxConcurrentSessions 20"] --> B3["20 handlers busy<br/>the rest wait their turn"]
  end
```

**Exercise 5: ReceiveAndDelete loses work.**

1. Receive in `ReceiveAndDelete` mode, and stop the process (Ctrl+C) while a slow handler runs.
2. **Watch:** the message is gone. No DLQ entry, no redelivery, no record.

> **Try this yourself:** After Exercise 1, look at the `DeadLetterReason` of the dead-lettered message. Then dead-letter a message yourself with your own reason and description. You will see why a clear reason helps the first time you check the DLQ at 3 AM.

---

## Production war stories

Four stories, and in three of them everything looked normal for a while.

### "Finance found it, three months late"

A team ran a clickstream on **Standard**: about 8,000 events a second into a topic with six subscriptions. Every event was 13 paid operations. The bill went up by thousands a month, with no change in traffic.

The namespace was also throttling all the time. The finance team found it in a cost review. **Lesson:** calculate *operations*, put a cost alert on every messaging resource, and move very high streams to Event Hubs.

QuickCart does exactly this with its clickstream in [Chapter 5](#messaging-kafka).

### "The idle queue that cost money"

A queue with little traffic on Standard showed **20 times** more operations than messages. Someone had changed `TryTimeout` to one second in their own `while (true)` receive loop. So every empty check was charged.

The SDK default was changed "to respond faster", and nobody wrote down why. **Lesson:** use `ServiceBusProcessor`. If you must write your own loop, wait longer for messages.

### "Two hundred missing emails after a routine deploy"

A notification consumer used `ReceiveAndDelete` "because it's faster". A rolling deployment (pods replaced one by one) stopped pods in the middle of a batch. About 200 messages were deleted at delivery and never processed.

There were no errors and no record. A customer complaint showed the problem. **Lesson:** PeekLock by default, `ReceiveAndDelete` only with a written reason, and a grace period long enough for work in progress.

### "Throttled on Premium, on the biggest day of the year"

A shop sized its Premium namespace for **average** load: 4 messaging units. The peak was five times the average. Some sends failed with `ServiceBusy`.

Going to 8 MUs took about 90 seconds and fixed it. **Lesson:** alert on namespace CPU above 70% as an early warning, and **add capacity** before known peaks. QuickCart now has "scale Service Bus to 8 MUs" as step 3 in its Black Friday runbook, and "scale back to 4" as step 19.

---

## Interview corner

Anjali plays the interviewer, and one word makes her look up. "You said 'retry'," she says. "So what happens the second time?"

Have an answer to that for each question. Say it aloud, then compare.

**Q: What's the difference between PeekLock and ReceiveAndDelete, and which do you use?**
PeekLock locks the message and deletes it only when you complete it. This gives at-least-once delivery. ReceiveAndDelete deletes at delivery, which gives at-most-once: a crash loses the message with no record. Use PeekLock for anything that matters, and make consumers idempotent. More in the [foundational bank](#messaging-interview-foundational).

**Q: Customers are receiving duplicate emails, and there are no errors in the logs. What do you check first?**
Lock expiry. Compare the handler time with the lock duration. Check `PrefetchCount` (prefetched messages are already locked). Confirm that auto lock renewal is set for the worst case. Look at the spread of `DeliveryCount` values. Then make the side effect (the email) idempotent. More in the [production bank](#messaging-interview-production).

**Q: A new subscription with a correct filter receives everything. Why?**
The `$Default` rule (`1=1`) is still there. Rules are joined with OR, so it matches everything. Delete it, or create the subscription with your rule from the start. Add a test that counts the rules.

**Q: We scaled to 60 pods and throughput didn't change. The queue uses sessions.**
The number of active sessions limits parallel work in sessions. Useful parallel work is min(active sessions, pods × `MaxConcurrentSessions`). Load-test with a realistic number of different keys, and stop autoscaling there.

**Q: Is Geo-DR enough for your payment commands?**
No. Geo-DR copies only metadata, so waiting messages are lost at failover. For payments, use Geo-Replication on Premium, or separate regional namespaces with an outbox that can publish again. And practise it. See the [principal bank](#messaging-interview-principal) for the full question on design with many regions.

---

## Check your understanding

1. A handler takes 40 seconds, the lock is 60 seconds, and auto-renewal is off. Prefetch is 0. Is it safe?

<details><summary>Answer</summary>

Today, yes. On a bad day, no. One slow dependency pushes the handler past 60 seconds. Then the message is delivered again while the first worker is still working. Turn renewal on, sized for the worst case.

</details>

2. Where does a message go when forwarding to its target fails, and which counter shows it?

<details><summary>Answer</summary>

Into the transfer dead-letter queue. `TransferDeadLetterMessageCount` in the runtime properties shows it. Most default dashboards do not.

</details>

3. A new subscription with one SQL rule of your own receives every message. Name the cause in one sentence.

<details><summary>Answer</summary>

The `$Default` rule (`1=1`) is still there, and a message is copied if **any** rule matches.

</details>

4. You have 200 active sessions, 10 pods and `MaxConcurrentSessions = 32`. How much parallel work is useful?

<details><summary>Answer</summary>

min(200, 10 × 32) = 200. A hundred and twenty slots do nothing. You could run 7 pods and get the same speed.

</details>

5. Duplicate detection is on with a 10-minute window. Do consumers still need to be idempotent?

<details><summary>Answer</summary>

Yes. The window only catches messages sent again within 10 minutes. Expired locks, abandon and redelivery, and DLQ replays all make duplicates that it never sees.

</details>

6. Payment commands must survive a region failure with very little loss. Geo-DR or Geo-Replication?

<details><summary>Answer</summary>

Geo-Replication on Premium (or separate regional namespaces with an outbox). Geo-DR copies only metadata, so waiting messages are left behind at failover.

</details>

---

## Key takeaways

1. **Service Bus is a system of leases.** A message is a job. It is locked for a time and deleted when completed. There is no replay. Add a log next to it if you may ever need replay.
2. **The lock is a due date.** Renew it for slow work. Keep prefetch at 0 unless you have proof. Set `MaxAutoLockRenewalDuration` for the *bad* day.
3. **Settle every message yourself**: complete, abandon, dead-letter or defer. Let `MaxDeliveryCount` count retries, and dead-letter bad data at once.
4. **Delete `$Default`.** Rules are joined with OR, and the match-everything rule wins. Test the number of rules.
5. **Sessions give order and free saga state**, but parallel work equals the number of active sessions.
6. **Duplicate detection is a seatbelt, not a guarantee.** Use deterministic `MessageId`s plus idempotent consumers.
7. **Transactions stop at the namespace.** Database plus broker still needs the outbox.
8. **On Standard, count operations, not messages.** On Premium, add messaging units before peaks.
9. **Geo-DR copies the building, not the post.** Decide how many waiting messages you can lose (RPO). Then choose Geo-Replication or separate namespaces, and practise it.
10. **You cannot look inside the broker.** Turn on diagnostics on the first day, collect client-side metrics, and set a DLQ alert at **above 0** with a named owner.

Next: [Chapter 5 · Kafka and Event Hubs](#messaging-kafka). There QuickCart needs the one thing that Service Bus can never give: the ability to go back in time.

---

## Next steps

- [Chapter 5 · Kafka and Event Hubs, the replayable firehose](#messaging-kafka)
- [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures)
- [Chapter 11 · Operations and 3 AM war stories](#messaging-operations)

## Sources

- Microsoft Learn: *Azure Service Bus messaging overview*; *Service Bus queues, topics, and subscriptions*; *Message transfers, locks, and settlement*. Also *Message sessions*; *Message deferral*; *Scheduled messages*; *Message expiration (time to live)*; *Duplicate detection*. Also *Topic filters and actions*; *Chaining Service Bus entities with autoforwarding*; *Overview of Service Bus transaction processing*. Also *Large messages support in Premium*; *Service Bus Premium and Standard messaging tiers*; *Partitioned namespaces*. Also *Azure Service Bus Geo-Disaster Recovery*; *Azure Service Bus Geo-Replication*. Also *Authenticate a managed identity with Microsoft Entra ID to access Service Bus*. Also *Azure Service Bus metrics in Azure Monitor*; *Overview of the Service Bus emulator*. Also *Best practices for performance improvements using Service Bus messaging*.
- Azure SDK for .NET: `Azure.Messaging.ServiceBus` client library documentation (`ServiceBusProcessor`, `ServiceBusSessionProcessor`, `ServiceBusAdministrationClient`).
- Azure Architecture Center: *Claim-Check pattern*; *Competing Consumers pattern*; *Sequential Convoy pattern*.
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*: Dead Letter Channel, Claim Check, Message Filter, Content-Based Router.
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11: message brokers vs logs.
- Chris Richardson, microservices.io: *Transactional outbox*, *Saga*.
- The source repository's Service Bus tutorial sections, runbook, monitoring guide, C# samples and production incidents A1–A10, rewritten here as QuickCart's story.
