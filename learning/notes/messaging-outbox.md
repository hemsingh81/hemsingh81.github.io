---
title: Chapter 3 · The dual-write trap and the outbox
track: Messaging
date: 2026-12-01
summary: Why "save to the database, then publish" silently loses or invents events, why distributed transactions will not save you, and how the transactional outbox, the inbox and change data capture make it impossible on Azure SQL, Cosmos DB and Kafka.
---

## In short

Almost every service writes these two lines on day one: save the order, then publish `OrderPlaced`. They touch **two different systems**, and no transaction spans both, so sometimes the first succeeds and the second does not. The order exists and nobody downstream ever hears about it. Or, if you flip the lines, downstream hears about an order that does not exist. This chapter shows why retries, try/catch and two-phase commit cannot close that gap, and how the **transactional outbox** closes it structurally: write the message into the database in the **same** transaction as the business row, and let a separate relay (or change data capture) deliver it. You will build it with EF Core and Service Bus, then with Cosmos DB's change feed, then with Debezium and Event Hubs.

> **Related tracks:** [Data Engineering: Ch 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes](#de-oltp-ingestion); [Finance Domain: Ch 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger).

## The production crisis

**Year 2. The Spring Sale Saturday.** At 09:58 Tarun has two windows open: the live order counter and a bacon roll. The counter ticks past 400 a minute and he grins. QuickCart's marketing team has emailed 3 million customers. Traffic is 6 times a normal Saturday. Tarun's checkout code, unchanged since Chapter 1's async redesign, looks perfectly reasonable:

```csharp
db.Orders.Add(order);
await db.SaveChangesAsync(ct);                          // 1. the order is committed
try
{
    await sender.SendMessageAsync(ToMessage(order), ct); // 2. tell everyone else
}
catch (Exception ex)
{
    logger.LogWarning(ex, "Publish failed for {OrderId}", order.Id);  // "we'll look later"
}
return Results.Accepted($"/orders/{order.Id}");
```

**10:05.** The Service Bus **Standard** namespace starts returning throttling errors. Standard runs on shared capacity, and QuickCart's burst plus a noisy neighbour push it over its limits. The SDK retries, the retries run out, the `catch` block logs a warning, and checkout returns **202 Accepted**. The customer sees "Order confirmed!" and a confetti animation.

**10:40.** To "help", someone deploys a hotfix to the checkout API. Rolling restart. A few hundred requests are killed **between line 1 and line 2**. Those orders are committed; their messages were never even attempted. No warning log, because the process died before the `catch` could run.

**Wednesday, four days later.** Finance runs the weekly reconciliation: orders in the database versus payments captured by PayGate. **3,200 orders** are `Confirmed`, unpaid and unshipped. Customers have been told their orders are on the way. Nothing anywhere is in an error state. The warning logs are buried among 40 million other log lines.

Naina is calm, which is worse than shouting. "How do we make this impossible?"

A support agent reads out one of the tickets: "I got the confetti. I got the email. Where is my order?" Nobody can answer, because as far as every system is concerned, nothing went wrong.

Tarun has an idea. "Publish first, then save. If the publish fails, we return an error and nothing is saved."

He ships it on Thursday.

**Friday, 15:12.** A deadlock in the `Orders` table rolls back the insert for order **QC-21993** after `OrderPlaced` has already been published. The payments worker captures **€89.00** from the customer's card. The warehouse packs and ships a kettle. The order **does not exist** in QuickCart's database. Support cannot find it, cannot refund it through the admin screen, and the customer is furious. The team calls it the **ghost shipment**.

"So save-then-publish loses orders, and publish-then-save invents them," you say in the post-incident review. "That is not a bug in either version. It is the dual-write problem, and you cannot fix it by trying harder on the second line. You fix it by having only **one** write."

> **Aha!** Notice the pattern from Chapter 2 again: no crash, no alert, no error state. Dual-write bugs are **silent by construction**. They are found by customers and accountants, days later.

## The core concept in plain English

### Two systems, one promise

**In plain English:** a dual write is code that changes two separate systems and hopes both changes stick. Nothing makes two independent systems agree at the same instant, so the honest question is not "how do I make both succeed?" but "what does the world look like when only one did?"

Imagine you must do two things at once: write "sent the invoice to Ishita" in your diary, **and** post the invoice. You cannot do both in the same instant. If you write the diary first and get hit by a bus before reaching the postbox, your diary lies. If you post first and get hit by a bus before writing the diary, the invoice is out there and you have no record of it.

Your database is the diary. The broker is the postbox. There is no single action that does both.

Where the analogy breaks: you'd eventually remember the letter you meant to post. A service has no memory between requests. Once the process dies between the two lines, nothing knows a second step was ever owed.

> **Boundary check:** the trap isn't specific to brokers. Database plus cache, search index, PayGate call or blob upload: any two systems with no shared transaction behave the same way. The "one write, deliver later" idea in this chapter fixes them all.

### The four outcomes

```
await db.SaveOrderAsync(order);                      // write 1: the database
await broker.PublishAsync(new OrderPlaced(order));   // write 2: the broker
```

| Case | Database | Broker | Result |
|---|---|---|---|
| A | Committed | Published | Fine, the normal case |
| B | Failed | Not attempted | Fine, the caller sees an error |
| C | Committed | **Failed** | **Lost order.** It exists, nobody is told, never paid, never shipped |
| D | Committed | **Process died between the lines** | **Same as C, and not even a log line** |

Flip the order and you get the mirror image:

| Case | Broker | Database | Result |
|---|---|---|---|
| E | Published | **Rolled back** | **Ghost event.** Downstream acts on an order that does not exist |

**The Spring Sale, mapped onto the table:**

| Time | What happened | Case | Evidence left behind |
|---|---|---|---|
| From 10:05 | Throttled sends, retries exhausted, warning logged | C | One warning line per order, among 40 million |
| 10:40 | Rolling restart kills requests between the lines | D | Nothing at all |
| Friday 15:12 | `OrderPlaced` published, then the insert deadlocks | E | A charge and a parcel for an order that isn't there |

The 3,200 were a mix of C and D. Only the C orders left even a log line, which is why "add better logging" was never the fix.

**Edge cases and exceptions:**

- **The commit that looks like a failure.** The database commits, then the connection drops before the API hears "committed". The API reports an error, the client retries, and you get a second order. An idempotency key on `POST /orders` closes it.
- **Case B is not always fine.** If the save fails *after* an earlier side effect in the handler (an email, a stock reservation over HTTP), a third system is in the dual write. Count every system the handler touches.

Both of the crisis's silent failures, side by side:

```mermaid
sequenceDiagram
    participant API as Checkout API
    participant DB as Orders database
    participant SB as Service Bus
    participant D as Payments and warehouse
    alt Save, then publish. Case D
        API->>DB: commit the order
        DB-->>API: committed
        Note over API: rolling restart kills the process here
        Note over SB,D: no OrderPlaced. Never paid, never shipped, no log line.
    else Publish, then save. Case E
        API->>SB: publish OrderPlaced for QC-21993
        SB->>D: deliver
        D->>D: capture 89 EUR and ship a kettle
        API->>DB: insert the order
        DB-->>API: deadlock, rolled back
        Note over DB,D: a ghost shipment for an order that does not exist
    end
```

> **Mini-challenge:** Tarun proposes wrapping both lines in a `TransactionScope`, "so they commit together". The tests pass on his laptop. What happens in production on Azure SQL and Service Bus?
>
> <details><summary>Answer</summary>
>
> It fails at runtime. The Service Bus SDK honours a `TransactionScope` only for Service Bus operations in one namespace. With an Azure SQL connection in the same scope, the transaction would have to become distributed, which Service Bus doesn't support, so the send throws (check the exact error for your SDK version). The tempting "fix", suppressing the scope around the send, quietly brings the dual write back in code that *looks* atomic. The tests passed because they used an in-memory fake sender.
>
> </details>

### Why the obvious fixes do not work

| "Fix" | Why it fails |
|---|---|
| **Retry the publish** | The process can die during the retry. Same hole, smaller. |
| **Publish first, then save** | Case E: ghost events. QC-21993's kettle. |
| **Try/catch and delete the order if the publish fails** | The delete can fail too, and the process can die before the catch runs. |
| **Return an error to the client if the publish fails** | The order is already committed; the client retries and you get two orders. |
| **"Listen to yourself": publish only, and let your own consumer write the order** | Works for some designs, but the API can no longer read its own write immediately (the user refreshes and the order is not there yet), and validation that needs the database must happen before you publish. A valid pattern, with sharp edges. |
| **A distributed transaction (2PC)** | See below. |

> **Boundary check:** "listen to yourself" is the only fix here that removes the dual write, because the broker becomes the only write. The price: the API can only say "received", and rules that need the database (stock, duplicate orders) move into the consumer, where a rejection arrives later as an event rather than an HTTP 400.

### Why distributed transactions will not save you

**Two-phase commit** (2PC) is the classic textbook answer. A coordinator asks every participant "can you commit?" (prepare), and only if all say yes does it say "commit".

```mermaid
sequenceDiagram
    participant C as Coordinator
    participant DB as Database
    participant MB as Broker
    C->>DB: prepare
    DB-->>C: yes, rows locked
    C->>MB: prepare
    MB-->>C: yes
    Note over C: Coordinator crashes here
    Note over DB,MB: Both hold locks and wait, possibly for a long time
    C->>DB: commit
    C->>MB: commit
```

**The everyday analogy:** a wedding. The registrar asks each partner "do you?", and only after two "I do"s pronounces them married. If the registrar faints in between, both stand at the front, unable to leave or marry anyone else, until somebody revives the registrar. They are the locked rows. Where the analogy breaks: a wedding party waits patiently; a checkout under load queues every new order behind those locks.

It fails you in the cloud for four reasons:

1. **The participants do not support it.** Azure Service Bus does not enlist in a database transaction. Kafka transactions cover Kafka only. RabbitMQ has no XA support. Azure SQL's *elastic transactions* span Azure SQL databases, not a broker. A distributed transaction coordinator such as MSDTC is not something you can stretch across Azure SQL Database and Service Bus.
2. **Availability multiplies down.** The transaction can only commit when *every* participant is up. Your checkout now depends on the broker being healthy at the exact moment of every order, which is precisely the coupling messaging was supposed to remove (Chapter 1).
3. **Locks are held across the network.** Between prepare and commit, rows stay locked. Add network latency and you get throughput collapse under load.
4. **The coordinator is a single point of failure.** If it dies after prepare, participants are left "in doubt", holding locks until a human or a recovery process resolves them.

> **Boundary check:** 2PC isn't wrong everywhere: Azure SQL's elastic transactions use it across databases you own. The rule is narrower: never make a **broker** and a **database** share a commit, and never make checkout depend on two systems agreeing in real time.

> **Aha!** Nobody runs 2PC between a database and a message broker in 2026, not because engineers are lazy, but because it trades a rare data bug for a frequent availability outage. The outbox trades it for nothing.

### The insight: make it one write

Your database *can* do a transaction with itself. So **write the message into the database too**, in the same transaction as the order, and let something else deliver it later.

Think of an office with an **out-tray**. You do not walk each letter to the post office. You finish your work, drop the letter in the out-tray, and the post room collects the tray every few minutes. If the post room is closed today, the letters wait in the tray. Nothing is lost, and you never have to stop working because the post office is slow.

```mermaid
flowchart TB
    API["Checkout API"]
    subgraph TX["Azure SQL, one commit"]
        O["Orders row<br/>QC-20417"]
        OB["Outbox row<br/>OrderPlaced QC-20417"]
    end
    API -->|"one transaction"| TX
    R["Outbox relay<br/>reads unsent rows in order"] --> TX
    R -->|"publish, wait for the broker to confirm"| SB["Service Bus topic<br/>order-events"]
    R -->|"then mark the row sent"| TX
    SB --> PAY["Payments<br/>idempotent consumer"]
    SB --> SHIP["Shipping<br/>idempotent consumer"]
```

**The algorithm:**

1. In **one** database transaction, write the business row **and** an outbox row describing the message. They commit together or not at all. No broker involved yet.
2. A separate **relay** process reads unsent outbox rows in order.
3. It publishes each one and **waits for the broker to confirm** it was stored.
4. Only after the confirm does it mark the row sent.
5. If it crashes between 3 and 4, the row is published again on the next pass. That is fine: consumers are idempotent (Chapter 2).

Case C is now impossible: if the order exists, the message row exists beside it, guaranteed by the database. Case E is impossible: if the transaction rolls back, the message row rolls back with it. **The broker being down no longer stops checkout.** It only delays propagation.

**The Spring Sale, replayed with an outbox:**

| Time | Checkout API | Outbox table | Downstream |
|---|---|---|---|
| 10:05 | Saves order and outbox row, returns 202 | Unsent rows pile up while the relay is throttled | A growing delay |
| 10:40 | The restart kills requests mid-flight | Each killed request commits both rows or neither | Nothing half-done |
| Later | Throttling ends | The relay drains the backlog in `Sequence` order | Every order paid and shipped, late |
| Wednesday | | | Reconciliation finds 0 orphaned orders |

> **Boundary check:** the outbox guarantees the message is **eventually** published, not when, and only for writes in the **same** database. If checkout also calls PayGate synchronously or writes to a second database, those are still dual writes.

**Edge cases and exceptions:**

- **Outbox in a different database.** A shared "messaging" database for outbox rows brings the dual write straight back. The outbox row must commit in the same transaction as the business row.
- **The relay is now part of correctness.** If no relay runs, nothing breaks loudly, and nothing ships. That's why step 11 alerts on the oldest unsent row.

> **Mini-challenge:** At 10:40 the rollout kills a request after `db.Orders.Add(order)` but before `SaveChangesAsync` returns. Under the outbox design, what states can QC-20417 end up in?
>
> <details><summary>Answer</summary>
>
> Two. If the commit happened, the order and its outbox row both exist: the customer may have seen an error instead of 202, but the order will be paid and shipped, and a retry with the same idempotency key returns it. If not, neither row exists and nothing downstream hears of it. The crisis's half-states can't occur.
>
> </details>

### The one duplicate you cannot avoid

The classic interview follow-up: *"What happens if your outbox relay crashes right after publishing to Service Bus, before marking the row as sent?"*

The relay restarts, sees the row still unsent, and **publishes it again**. You now have two copies of `OrderPlaced` for QC-20417 in the topic. This is unavoidable, for exactly the reason in Chapter 2: the relay cannot atomically "publish" and "mark sent" across two systems either. The outbox converts **lost messages** into **possible duplicates**, and duplicates are the kind of failure you already know how to absorb.

**The everyday analogy:** recorded delivery. You lose the post office receipt on the walk home, so you can't prove the letter went, and you post a copy. The recipient's assistant keeps a list of reference numbers already opened and bins the second. Your reference number is the `MessageId`; the assistant's list is the inbox.

You absorb it in up to three layers:

1. **Stable message ID.** The relay uses the outbox row's ID as the `MessageId`. Both copies carry the same ID.
2. **Broker duplicate detection** (Service Bus) drops the second copy if it arrives within the detection window. A free, extra net.
3. **The idempotent consumer** (the inbox) catches anything that gets through: resends after the window, replays, rebalances.

Here's the crash, and the nets that catch the second copy:

```mermaid
sequenceDiagram
    participant R as Outbox relay
    participant DB as Outbox table
    participant SB as Service Bus topic
    participant C as Consumer with inbox
    R->>DB: read the unsent row for QC-20417
    R->>SB: publish, MessageId taken from the row
    SB-->>R: stored
    SB->>C: deliver the first copy
    C->>C: inbox records the MessageId, does the work
    Note over R: relay crashes before marking the row sent
    R->>DB: restart, the row is still unsent
    R->>SB: publish again, same MessageId
    alt inside the duplicate detection window
        SB->>SB: duplicate detection drops the copy
    else after the window
        SB->>C: deliver the second copy
        C->>C: MessageId already in the inbox, skip
    end
    Note over R,C: OrderPlaced takes effect once
```

> **Watch out!** Never generate the message ID inside the relay (for example `Guid.NewGuid()` at publish time). Then every resend is a "new" message, duplicate detection cannot help, and your consumers must rely on business keys alone.

> **Boundary check:** "stable ID" means stable for the **same fact**. Two different events must never share an ID, or the nets throw a real event away. QuickCart's `orderId:eventType:version` IDs are only as good as the version counter behind them.

**Edge cases and exceptions:**

- **A relay outage longer than the window.** Duplicate detection remembers IDs for its window only (one hour on `order-events`). A resend after a three-hour outage gets past it; only the inbox stands between you and a double effect.
- **A version that didn't move.** If a bug raises two `OrderUpdated` events without bumping `Version`, both share a `MessageId`, and duplicate detection silently drops the second, real change. Test that every state change increments the version.

### Ordering through the outbox

If downstream needs `OrderPlaced` before `OrderCancelled` for the same order (Chapter 2), the relay must preserve that order.

**The everyday analogy:** a bakery's ticket machine. Customers are served in ticket order only if one person calls the numbers. Put two assistants on the counter, each grabbing "the next ticket", and 57 can be served before 56. The lease is the rule that only one assistant calls numbers.

- **Read in commit order.** Use an increasing sequence column, and read rows ordered by it.
- **Stop on failure, per key.** If publishing a row for QC-20417 fails, do **not** skip ahead to the next QC-20417 row. The repo's reference relay simply stops the batch on the first failure, which is the safe, simple choice.
- **One active relay, or partitioned relays.** Two relays reading the same rows race each other and reorder. Either elect a single leader (an Azure Blob lease or a SQL application lock), or partition the outbox: relay *k* handles rows where `hash(aggregate_id) % N == k`.
- **Carry the key to the broker.** The relay sets `SessionId` (Service Bus) or the record key (Kafka) from the row's `aggregate_id`, so the broker keeps the order the outbox preserved.

> **Watch out!** An increasing identity column is not strictly the same as commit order under concurrency: a transaction that got ID 101 can commit after the one that got ID 102. For ordering **per aggregate**, this rarely matters, because writes to one order are serialised by the order row itself. If you need strict global commit order, use change data capture (below), which reads the transaction log in commit order.

**A worked race.** T1 gets `Sequence` 101 for QC-20417; T2 gets 102 for QC-20450 a millisecond later and commits first. The relay publishes 102, then 101 on its next pass. Globally they're swapped; per order, nothing is out of sequence. That's why per-aggregate ordering is enough for checkout, and why analytics, which wants global commit order, reads the log instead.

> **Boundary check:** the outbox preserves order up to the broker. After that, sessions or partition keys and one consumer per key must keep it. An ordered outbox feeding an unordered subscription buys you nothing.

**Edge cases and exceptions:**

- **The poison row.** A row the broker always rejects (too large, a malformed property) blocks every row behind it under "stop the batch". The `Attempts` alert in step 11 is the guard; park the row, never delete it quietly.

> **Mini-challenge:** Pallavi sees `OrderCancelled` for QC-20417 arrive at payments before `OrderPlaced`, though the outbox has them as rows 4410 and 4412 and the relay runs as a single leader. Where could the order be lost?
>
> <details><summary>Answer</summary>
>
> Either the subscription isn't session-enabled (or the worker processes several messages concurrently), so Service Bus hands them to different threads: check `requiresSession` and the processor's concurrency. Or the relay skipped a failing row 4410 instead of stopping the batch: check its `Attempts` and `LastError`.
>
> </details>

### The inbox: the outbox's twin

The outbox guarantees "if it happened here, it will be published, at least once". The **inbox** guarantees "if it was published, it will be applied here, at most once". Together they give you effectively-once between two services.

| | Outbox | Inbox |
|---|---|---|
| **Lives in** | The producer's database | The consumer's database |
| **Written** | In the same transaction as the business change | In the same transaction as the business change |
| **Key** | The message ID it will publish | The message ID it received |
| **Solves** | Lost and ghost messages | Duplicate side effects |

Chapter 2 built the inbox. This chapter builds the outbox. Most teams need both.

> **Boundary check:** the inbox protects effects in the **same database transaction** as the inbox row. A PayGate capture made inside the handler is outside it: crash after the capture but before the commit, and redelivery captures again. Those effects also need the provider's idempotency key, which is exactly what Pallavi's payments worker passes to PayGate.

### Polling or log tailing?

There are two ways for the relay to find new outbox rows.

**The everyday analogy:** checking your letterbox every five minutes versus the post room phoning you the moment something arrives. The first is simple and costs a walk even when the box is empty. The second is instant, but you need the phone line installed and someone to answer it.

| | Polling relay | Change data capture (log tailing) |
|---|---|---|
| **How** | A process queries the outbox table every few hundred milliseconds | A connector reads the database's transaction log and turns committed rows into events |
| **Latency** | Polling interval (100 ms to a few seconds) | Usually sub-second |
| **Load on the database** | Repeated queries and updates | Reads the log; little query load |
| **Ordering** | By sequence column, per aggregate | Strict commit order from the log |
| **Moving parts** | One small service you own | A CDC feature plus a connector (Debezium on Kafka Connect, or a managed equivalent) |
| **Marking rows sent** | Needed | Not needed: the log position is the bookmark |
| **Best for** | Most teams, especially on Service Bus | High volume, Kafka or Event Hubs pipelines, teams already running Kafka Connect |

**What polling costs.** One relay polling every 250 ms when idle runs about 14,400 queries an hour (illustrative), each an index seek on the filtered unsent index: close to free. It becomes expensive only if the query loses that index and scans millions of sent rows.

> **Boundary check:** CDC moves the relay out of your code, not out of your responsibility. Azure SQL keeps captured changes only for the CDC cleanup job's retention (three days by default; check yours). A connector down longer than that loses changes, quietly.

> **Mini-challenge:** The Returns service handles about 300 returns a day on Service Bus, run by two engineers. A colleague suggests Debezium "because it's the proper way". What do you recommend?
>
> <details><summary>Answer</summary>
>
> A polling relay. At 300 messages a day, polling cost and latency don't matter, and Debezium adds Kafka Connect workers and a connector for two people to run. Reconsider only if Returns needs strict global commit order or feeds a Kafka or Event Hubs pipeline anyway.
>
> </details>

### Change data capture options on Azure

| Option | What it reads | Delivers to | Notes |
|---|---|---|---|
| **Azure SQL / SQL Server CDC + Debezium** | CDC change tables populated from the transaction log | Kafka, or **Event Hubs via its Kafka endpoint** | The mature path. Debezium's outbox event router turns outbox rows into topic records. Check CDC tier requirements for your Azure SQL service tier. |
| **Azure SQL change event streaming** | Database changes streamed natively | Event Hubs | Newer, Microsoft-managed; **check current status and limits** before relying on it |
| **Cosmos DB change feed** | Every insert and update in a container, in order per logical partition | Your code (change feed processor or an Azure Functions trigger) | Effectively a **built-in outbox**. Write the order and an outbox document in one transactional batch. |
| **PostgreSQL logical replication + Debezium** | The write-ahead log | Kafka / Event Hubs | Common for Azure Database for PostgreSQL flexible server; check logical replication settings |
| **Dapr outbox** | Dapr's state store transaction | Any Dapr pub/sub component | Requires writing state through Dapr's state API (Chapter 9) |
| **Event Grid system events** | Blob created, resource changes | Event Grid subscribers | Not a database outbox, but the right tool when "the file landed" *is* the event |

> **Boundary check:** every option inherits its database's limits. The Cosmos DB change feed is ordered **per logical partition**, not across the container; Dapr's outbox covers only writes through Dapr. Pick by where your data already lives.

### When you do not need an outbox

- **The event *is* the record.** In event sourcing, you append events to a store and derive state from them. There is only one write, so there is no dual write.
- **The data store is the stream.** If the Cosmos DB document itself is what downstream needs, the change feed of the orders container is your publication mechanism. No separate outbox document required.
- **Losing a message is acceptable.** Telemetry, cache hints, "user viewed product" events.
- **The broker is the only write.** An API that only enqueues a command, with no database write of its own, has nothing to keep consistent.

> **Mini-challenge:** Outbox or not? (a) Cart writes baskets to Cosmos DB and Recommendations wants basket changes. (b) Search logs "search performed" for analytics. (c) Inventory decrements stock in Azure SQL and must tell the warehouse to reserve it.
>
> <details><summary>Answer</summary>
>
> (a) No separate outbox: the basket document is the event, so use the container's change feed. (b) No: telemetry, and a lost event costs nothing. (c) Yes: a business row plus a command that must not be lost or invented is the textbook dual write.
>
> </details>

## How Service Bus, Kafka and RabbitMQ handle it

None of the three can join a transaction with your database. That is the point of this chapter. But each has its own *internal* transaction features, its own confirmation mechanism the relay must wait for, and its own help (or not) with the inevitable duplicate.

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Joins a DB transaction?** | No | No | No |
| **Internal transactions** | Yes: group sends, completes and dead-letters on Service Bus entities atomically; **send-via** lets you complete a received message and send new ones in one transaction (Standard and Premium) | Yes: transactional producer makes read-process-write **within Kafka** atomic (check Event Hubs tier support for Kafka transactions) | AMQP `tx` mode exists but is slow and covers RabbitMQ only; publisher confirms are the normal choice |
| **What "published" means for the relay** | `SendMessagesAsync` returned successfully: the broker has stored it | The delivery report came back with `acks=all` and `min.insync.replicas=2` | A **publisher confirm** (`basic.ack` from the broker) arrived, **and** no `basic.return` |
| **Help with the relay duplicate** | **Duplicate detection** on `MessageId` within the window (20 s to 7 days, set at creation) | **Idempotent producer** drops retries within one producer session; a relay restart is a new session unless you use a transactional ID | None built in |
| **Natural CDC partner** | Polling relay, or Cosmos DB change feed, or Debezium via Event Hubs | **Debezium + Kafka Connect** is the reference outbox implementation | Polling relay |
| **Trap** | Basic tier has no transactions or duplicate detection | `acks=all` with `min.insync.replicas=1` confirms writes that a single broker failure can lose (incident K3) | An exchange with no matching binding **silently drops** the message, and the relay marks it "sent" (incident R5). Always publish with `mandatory: true` and handle returns. |

**Why and when:**

- **Service Bus** is the easiest outbox target on Azure: a polling relay, `MessageId` from the outbox row, duplicate detection turned on, and the session ID from the aggregate. Use send-via when a *consumer* must "receive one, send others" atomically, for example an orchestrator that completes a command and emits the next step.
- **Kafka / Event Hubs** pairs naturally with **log-based CDC**: Debezium reads the outbox table from the log and publishes in commit order with the aggregate ID as the key. Use Kafka transactions for Kafka-to-Kafka stages after that.
- **RabbitMQ** needs the most care in the relay: confirms *and* returns. A confirm without `mandatory` only tells you the exchange accepted the message, not that any queue received it.

**One row, three relays.** The outbox row for QC-20417 may be marked sent when:

| Broker | Safe to set `ProcessedAt` after... | Marking too early looks like... |
|---|---|---|
| Service Bus | `SendMessageAsync` returns without an exception | A throttled send you'd already moved past |
| Kafka / Event Hubs | The delivery report says persisted, with `acks=all` | Incident K3: success logged, data on one dead broker |
| RabbitMQ | A `basic.ack` arrives **and** no `basic.return` came first | Incident R5: six hours of "sent" rows that reached no queue |

> **Boundary check:** send-via and Kafka transactions make **broker-to-broker** steps atomic. Neither can include your Azure SQL commit, so neither replaces the outbox; they only help the stages after it.

> **Aha!** The outbox pattern is broker-agnostic. The table, the transaction and the idempotent consumer are identical for all three. Only the relay's "did it really get there?" check changes.

## The Azure and C# implementation

QuickCart's target design for checkout:

```mermaid
flowchart TB
    subgraph CHK["Checkout service"]
        API["Checkout API<br/>Container Apps"]
        SQL[("Azure SQL<br/>Orders + Outbox")]
        REL["Outbox relay<br/>BackgroundService<br/>single leader"]
    end
    API -->|"one transaction"| SQL
    REL -->|"read unsent rows in order"| SQL
    REL -->|"MessageId = outbox id<br/>SessionId = order id"| SB["Service Bus Premium<br/>topic order-events<br/>duplicate detection on"]
    SB --> PAY["Payments<br/>inbox + work in one transaction"]
    SB --> INV["Inventory<br/>inbox + work"]
    SB --> SHIP["Shipping<br/>inbox + work"]
    REL --> MON["Application Insights<br/>outbox lag metric"]
```

All code is **shape only — check names against the package version you install** (EF Core 8+, `Azure.Messaging.ServiceBus`, `Microsoft.Azure.Cosmos`, `Azure.Storage.Blobs`).

### 1. Design the outbox table

**The algorithm:**

1. One row per message to publish.
2. An increasing `Sequence` for ordering, a unique `MessageId` for idempotency, and the `AggregateId` that becomes the session or partition key.
3. The payload plus headers, including the trace context captured at write time, so the trace survives the delay.
4. `ProcessedAt` is null until the broker confirms; `Attempts` and `LastError` for diagnosis.
5. A filtered index on unsent rows, so the relay's query stays fast no matter how large the table grows.

```sql
CREATE TABLE dbo.Outbox
(
    Sequence       BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,   -- read order
    MessageId      NVARCHAR(200)  NOT NULL,                     -- idempotency key
    AggregateId    NVARCHAR(100)  NOT NULL,                     -- session / partition key
    MessageType    NVARCHAR(200)  NOT NULL,                     -- e.g. OrderPlaced
    Destination    NVARCHAR(200)  NOT NULL,                     -- topic or queue name
    Payload        NVARCHAR(MAX)  NOT NULL,                     -- JSON
    Headers        NVARCHAR(MAX)  NULL,                         -- traceparent, correlation-id, schema-version
    CreatedAt      DATETIMEOFFSET NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    ProcessedAt    DATETIMEOFFSET NULL,                         -- NULL = not yet confirmed
    Attempts       INT            NOT NULL DEFAULT 0,
    LastError      NVARCHAR(2000) NULL,
    CONSTRAINT UQ_Outbox_MessageId UNIQUE (MessageId)
);

CREATE INDEX IX_Outbox_Unsent ON dbo.Outbox (Sequence)
    INCLUDE (AggregateId) WHERE ProcessedAt IS NULL;
```

**Edge cases and exceptions:**

- **Payloads bigger than the broker allows.** `NVARCHAR(MAX)` accepts a payload Service Bus will reject (the maximum depends on the tier; check the current limits). Check the size at write time, or use a claim check ([Chapter 4](#messaging-service-bus/h-big-messages-the-claim-check-pattern)).
- **Identity gaps.** `IDENTITY` values skip after rollbacks and restarts. Harmless; never write a relay that waits for "the missing number".

Each row then moves through a short lifecycle, driven by the relay (step 3) and the cleanup job (step 10):

```mermaid
stateDiagram-v2
  state "Being published" as Publishing
  [*] --> Unsent: inserted with the order, in one transaction
  Unsent --> Publishing: the relay leader reads it, in Sequence order
  Publishing --> Sent: the broker confirms, ProcessedAt set
  Publishing --> Unsent: send fails or the relay crashes, Attempts plus 1
  Sent --> [*]: deleted in small batches after 7 days
  note right of Unsent
    Alert when the oldest unsent row is over
    60 seconds old, or Attempts goes above 10
  end note
```

### 2. Write the order and the message in one SaveChanges

**The algorithm:**

1. The domain model raises events (`OrderPlaced`) instead of calling the broker.
2. A `SaveChangesInterceptor` collects those events and adds outbox rows to the **same** `DbContext` before saving.
3. EF Core saves the order and the outbox rows in **one** transaction.
4. The API returns 202. The broker is not involved at all.

```csharp
public sealed record OutboxMessage
{
    public long Sequence { get; init; }
    public required string MessageId { get; init; }
    public required string AggregateId { get; init; }
    public required string MessageType { get; init; }
    public required string Destination { get; init; }
    public required string Payload { get; init; }
    public string? Headers { get; init; }
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ProcessedAt { get; set; }
    public int Attempts { get; set; }
    public string? LastError { get; set; }
}

public sealed class OutboxInterceptor : SaveChangesInterceptor
{
    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData data, InterceptionResult<int> result, CancellationToken ct = default)
    {
        var db = data.Context!;
        var aggregates = db.ChangeTracker.Entries<IHasDomainEvents>()
            .Select(e => e.Entity).Where(a => a.DomainEvents.Count > 0).ToList();

        foreach (var aggregate in aggregates)
        {
            foreach (var evt in aggregate.DomainEvents)
            {
                db.Set<OutboxMessage>().Add(new OutboxMessage
                {
                    MessageId   = $"{evt.AggregateId}:{evt.GetType().Name}:{evt.Version}", // deterministic
                    AggregateId = evt.AggregateId,
                    MessageType = evt.GetType().Name,
                    Destination = "order-events",
                    Payload     = JsonSerializer.Serialize(evt, evt.GetType()),
                    Headers     = JsonSerializer.Serialize(new Dictionary<string, string?>
                    {
                        ["traceparent"]    = Activity.Current?.Id,        // W3C format by default
                        ["correlation-id"] = $"checkout-{evt.AggregateId}",
                        ["schema-version"] = "1",
                    }),
                });
            }
            aggregate.ClearDomainEvents();
        }
        return base.SavingChangesAsync(data, result, ct);
    }
}

// The endpoint is now boring, which is the point.
app.MapPost("/orders", async (PlaceOrder cmd, OrdersDbContext db, CancellationToken ct) =>
{
    var order = Order.Place(cmd);              // raises OrderPlaced internally
    db.Orders.Add(order);
    await db.SaveChangesAsync(ct);             // order + outbox rows, one transaction
    return Results.Accepted($"/orders/{order.Id}", new { order.Id, status = "Received" });
});
```

> **Aha!** The checkout API no longer has a dependency on Service Bus at all. If the namespace is throttled, deploying or completely down, customers can still check out. The outbox turns a broker outage into a **delay**, not an outage.

**Edge cases and exceptions:**

- **Bulk updates skip the interceptor.** `ExecuteUpdateAsync`, `ExecuteDeleteAsync` and raw SQL bypass the change tracker, so a "cancel all abandoned orders" job written that way publishes nothing. Use the tracked path, or add outbox rows explicitly in the same transaction.
- **Two saves in one request.** Each `SaveChanges` is its own transaction, so the first save's outbox rows can commit when the second save fails. Keep one save per command, or wrap both in one explicit transaction.

### 3. The relay: a single-leader BackgroundService

**The algorithm:**

1. Become the leader: acquire a lease (an Azure Blob lease here) so only one relay instance publishes at a time. Renew it on every loop; if it is lost, stop publishing.
2. Read the next batch of unsent rows, ordered by `Sequence`.
3. Publish them, setting `MessageId` from the row, `SessionId` from `AggregateId`, and copying the stored headers (including `traceparent`).
4. Wait for Service Bus to confirm the send.
5. Mark the rows processed.
6. On a failure, record the error, stop the batch (to keep order), back off, try again.
7. If the batch was empty, sleep briefly; otherwise loop immediately to drain a backlog.

```csharp
public sealed class OutboxRelay(
    IServiceScopeFactory scopes,
    ServiceBusClient bus,
    BlobClient leaseBlob,
    ILogger<OutboxRelay> log) : BackgroundService
{
    private const int BatchSize = 100;
    private static readonly ActivitySource Source = new("QuickCart.Outbox");

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        var lease = leaseBlob.GetBlobLeaseClient();
        var backoff = TimeSpan.FromMilliseconds(200);

        while (!ct.IsCancellationRequested)
        {
            if (!await TryHoldLeaseAsync(lease, ct))           // step 1
            {
                await Task.Delay(TimeSpan.FromSeconds(5), ct);  // another instance is leader
                continue;
            }

            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<OrdersDbContext>();

            var rows = await db.Outbox                          // step 2
                .Where(m => m.ProcessedAt == null)
                .OrderBy(m => m.Sequence)
                .Take(BatchSize)
                .ToListAsync(ct);

            if (rows.Count == 0)
            {
                await Task.Delay(TimeSpan.FromMilliseconds(250), ct);   // step 7
                continue;
            }

            var failed = false;
            foreach (var row in rows)                                   // strictly in Sequence order
            {
                try
                {
                    using var activity = Source.StartActivity("outbox publish", ActivityKind.Producer);
                    var sender = _senders.GetOrAdd(row.Destination, bus.CreateSender);
                    await sender.SendMessageAsync(ToServiceBusMessage(row), ct);   // steps 3-4
                    row.ProcessedAt = DateTimeOffset.UtcNow;                        // step 5
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    row.Attempts++;
                    row.LastError = ex.Message[..Math.Min(ex.Message.Length, 2000)];
                    log.LogError(ex, "Outbox {MessageId} failed, attempt {Attempts}", row.MessageId, row.Attempts);
                    failed = true;
                    break;                                                          // stop the batch, keep order
                }
            }

            // Persist "sent" marks and failure counters. A crash before this line
            // means the already-sent rows are published again: duplicates, never losses.
            await db.SaveChangesAsync(ct);

            if (failed)
            {
                await Task.Delay(backoff, ct);                                      // step 6
                backoff = TimeSpan.FromMilliseconds(Math.Min(backoff.TotalMilliseconds * 2, 30_000));
            }
            else
            {
                backoff = TimeSpan.FromMilliseconds(200);
            }
        }
    }

    private readonly ConcurrentDictionary<string, ServiceBusSender> _senders = new();

    private static ServiceBusMessage ToServiceBusMessage(OutboxMessage row)
    {
        var msg = new ServiceBusMessage(row.Payload)
        {
            MessageId   = row.MessageId,       // stable: resends are recognisable
            SessionId   = row.AggregateId,     // per-order ordering downstream
            Subject     = row.MessageType,
            ContentType = "application/json",
        };
        var headers = row.Headers is null
            ? new Dictionary<string, string?>()
            : JsonSerializer.Deserialize<Dictionary<string, string?>>(row.Headers)!;
        foreach (var (key, value) in headers)
            if (value is not null) msg.ApplicationProperties[key] = value;
        if (headers.TryGetValue("correlation-id", out var corr)) msg.CorrelationId = corr;
        // Continue the ORIGINAL request's trace, not the relay's. The Service Bus SDK reads
        // Diagnostic-Id on receive; check how your SDK version treats a pre-set value.
        if (headers.TryGetValue("traceparent", out var tp) && tp is not null)
            msg.ApplicationProperties["Diagnostic-Id"] = tp;
        return msg;
    }

    private async Task<bool> TryHoldLeaseAsync(BlobLeaseClient lease, CancellationToken ct)
    {
        try
        {
            if (lease.LeaseId is not null && _held)
            {
                await lease.RenewAsync(cancellationToken: ct);
                return true;
            }
            await lease.AcquireAsync(TimeSpan.FromSeconds(30), cancellationToken: ct);
            return _held = true;
        }
        catch (RequestFailedException ex) when (ex.Status is 409 or 412)
        {
            return _held = false;              // someone else holds it
        }
    }
    private bool _held;
}
```

A few production notes on this relay:

- **Batch sends.** For throughput, use `ServiceBusMessageBatch` per destination and mark the whole batch processed after `SendMessagesAsync` returns. Keep batches within one session ID if strict per-key ordering matters across a failure.
- **Stopping the batch** on the first failure keeps ordering simple. A more refined relay stops only the failing aggregate and carries on with the others.
- **Leader election alternatives:** `sp_getapplock` in Azure SQL (session-scoped application lock), a Kubernetes lease, or running the relay as a single-replica Container App. A **lease** is the most portable.
- **Scaling out:** partition by `hash(AggregateId) % N` with one leader per partition, and a `PartitionNumber` column populated at write time.

**How fast does it drain?** Say each send takes about 10 ms, one at a time (illustrative): about 6,000 messages a minute. At the Spring Sale's 400 to 600 orders a minute that keeps up easily, but a 35-minute throttling episode at 600 a minute leaves about 21,000 unsent rows, which take about four minutes to drain while new orders keep arriving. Batch sends and partitioned relays raise the ceiling; measure your own send latency.

**Edge cases and exceptions:**

- **A batch slower than the lease.** If a slow Service Bus makes a 100-row batch take 40 seconds, the 30-second lease expires mid-batch and a second instance starts on the same rows. Keep a batch's worst case well under the lease, or renew inside the loop.
- **One poison row stops everything.** "Stop the batch" halts **all** publishing, not just one order's. Fine at first; at scale, stop per aggregate instead.

> **Mini-challenge:** Replica A holds the relay lease. A node freeze pauses it for 45 seconds, mid-batch. What happens to rows 9001 to 9100, and is anything lost?
>
> <details><summary>Answer</summary>
>
> At 30 seconds A's lease expires; replica B acquires it and publishes from 9001, since nothing is marked processed. A wakes and finishes its batch before its next lease check. Some rows go out twice, briefly interleaved. Nothing is lost: duplicates share a `MessageId` and are absorbed. Per-order sequence can wobble during the overlap, which is why the relay should check the lease before each send.
>
> </details>

> **Watch out!** Do **not** hold a database transaction open while you publish (for example `SELECT ... WITH (UPDLOCK)` and then a network call). Long locks on the outbox block checkout inserts. Read, publish, then update in a short separate step, and accept the duplicate.

### 4. Duplicate detection as a second net

```bicep
resource orderEvents 'Microsoft.ServiceBus/namespaces/topics@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'order-events'
  properties: {
    requiresDuplicateDetection: true               // must be set at creation
    duplicateDetectionHistoryTimeWindow: 'PT1H'    // longer than your worst relay restart
    supportOrdering: true
    defaultMessageTimeToLive: 'P14D'
  }
}
```

**Why both duplicate detection and an inbox?** Duplicate detection catches the relay's resend if it arrives within the window. It does nothing for consumer-side redelivery (a lost `Complete`), resends after the window (a relay that was down for two hours), DLQ replays, or a different broker. The inbox catches all of those. Treat duplicate detection as a cheap filter that reduces inbox hits, never as the guarantee.

> **Boundary check:** size the window for your worst relay outage, not your typical one. One hour covers a restart, not a relay broken overnight. And because `requiresDuplicateDetection` is fixed at creation, turning it on later means a new topic and migrating every subscription.

### 5. The consumer side: the inbox

Exactly the handler from [Chapter 2](#messaging-delivery): insert `MessageId` into the inbox with a unique key, do the work, commit, then complete the message. With the outbox upstream and the inbox downstream, every hop is effectively-once.

### 6. Variant A: Cosmos DB, where the change feed is the relay

QuickCart's Catalog and Cart services run on Cosmos DB. There, the outbox is almost free.

**The algorithm:**

1. Use the order ID as the partition key for both the order document and its outbox document.
2. Write both in one **transactional batch** (atomic within one logical partition).
3. A change feed processor (or an Azure Functions Cosmos DB trigger) receives new outbox documents in order per partition.
4. It publishes each one to Service Bus with `MessageId` = the outbox document ID, then saves its checkpoint (the lease).
5. A crash before the checkpoint means a redelivery, which duplicate detection and the inbox absorb.
6. A TTL on outbox documents cleans them up automatically.

```csharp
// Lower-case names because Cosmos DB requires "id" and the default serializer keeps names as-is.
public sealed record OutboxDoc(string id, string type, string orderId,
                               string messageType, string payload, int ttl);

// Write: order + outbox doc, same partition key, one atomic batch.
var pk = new PartitionKey(order.Id);
var outboxDoc = new OutboxDoc(
    id: $"{order.Id}:OrderPlaced", type: "outbox", orderId: order.Id,
    messageType: "OrderPlaced", payload: JsonSerializer.Serialize(evt),
    ttl: 60 * 60 * 24 * 7);                              // container must have TTL enabled

using var response = await container.CreateTransactionalBatch(pk)
    .CreateItem(order)
    .CreateItem(outboxDoc)
    .ExecuteAsync(ct);
if (!response.IsSuccessStatusCode)
    throw new InvalidOperationException($"Order batch failed: {response.StatusCode}");

// Relay: the change feed processor. Order documents also appear in the feed,
// so filter on the "type" field.
var processor = container
    .GetChangeFeedProcessorBuilder<OutboxDoc>("outbox-relay", async (ctx, changes, token) =>
    {
        foreach (var doc in changes.Where(d => d.type == "outbox"))
        {
            var msg = new ServiceBusMessage(doc.payload)
            {
                MessageId   = doc.id,            // stable: duplicate detection + inbox
                SessionId   = doc.orderId,
                Subject     = doc.messageType,
                ContentType = "application/json",
            };
            await sender.SendMessageAsync(msg, token);
        }
        // Returning normally checkpoints this batch. Throwing retries it.
    })
    .WithInstanceName(Environment.MachineName)
    .WithLeaseContainer(leaseContainer)
    .Build();
await processor.StartAsync();
```

> **Aha!** The change feed processor gives you leader election, partition distribution across instances and checkpointing for free. It is the easiest correct outbox relay on Azure, as long as your data already lives in Cosmos DB.

**Edge cases and exceptions:**

- **Latest-version mode collapses updates.** The default change feed shows each document's **latest** version. Updated three times between reads, an order shows up once. Insert-only outbox documents are safe; using the order document itself as "the event" silently skips intermediate states.
- **A throw resends the whole batch.** If message three of fifty fails, the handler throws and all fifty come back, so the first two go out again. Stable `MessageId`s make that harmless.

### 7. Variant B: Debezium, Azure SQL CDC and Event Hubs

For the Analytics pipeline in Chapter 5, Meghna wants every order event on an Event Hubs stream in strict commit order, with no polling.

**The algorithm:**

1. Enable CDC on the database and on the `Outbox` table.
2. Run Kafka Connect with the Debezium SQL Server connector (on AKS or Container Apps), pointed at **Event Hubs' Kafka endpoint** as its Kafka cluster.
3. Configure Debezium's **outbox event router** so each outbox row becomes one record: topic from the message type or a routing field, key from `AggregateId`, value from `Payload`.
4. Debezium tracks its position in the log; there is no `ProcessedAt` to update.
5. Clean old outbox rows on a schedule (CDC has already captured them).

The moving parts of Meghna's pipeline:

```mermaid
flowchart TB
  API["Checkout API<br/>order and outbox row, one transaction"]
  SQL[("Azure SQL<br/>Outbox table, CDC enabled")]
  CT["CDC change tables<br/>filled from the transaction log"]
  DBZ["Debezium SQL Server connector<br/>in Kafka Connect workers you host"]
  EH["Event Hubs<br/>Kafka endpoint"]
  AN["Analytics pipeline<br/>events in commit order"]
  CLEAN["Scheduled cleanup<br/>deletes old outbox rows"]
  API --> SQL
  SQL -->|"commit order"| CT
  CT --> DBZ
  DBZ -->|"outbox event router<br/>topic from Destination, key AggregateId"| EH
  EH --> AN
  CLEAN -.-> SQL
```

```sql
EXEC sys.sp_cdc_enable_db;
EXEC sys.sp_cdc_enable_table
     @source_schema = N'dbo', @source_name = N'Outbox', @role_name = NULL;
```

```json
{
  "name": "quickcart-outbox",
  "config": {
    "connector.class": "io.debezium.connector.sqlserver.SqlServerConnector",
    "database.hostname": "quickcart-sql.database.windows.net",
    "database.port": "1433",
    "database.names": "orders",
    "table.include.list": "dbo.Outbox",
    "topic.prefix": "quickcart",
    "transforms": "outbox",
    "transforms.outbox.type": "io.debezium.transforms.outbox.EventRouter",
    "transforms.outbox.table.field.event.id": "MessageId",
    "transforms.outbox.table.field.event.key": "AggregateId",
    "transforms.outbox.table.field.event.payload": "Payload",
    "transforms.outbox.route.by.field": "Destination",
    "transforms.outbox.route.topic.replacement": "${routedByValue}",
    "tombstones.on.delete": "false"
  }
}
```

Shape only: Debezium connector property names change between versions, and authentication to Azure SQL and Event Hubs (SASL settings for the Kafka endpoint, schema history topic, secrets from Key Vault) is omitted for readability. **Check** that your Event Hubs tier supports Kafka Connect and the features your connector uses, and evaluate **Azure SQL change event streaming** as a managed alternative once its status fits your requirements.

**Edge cases and exceptions:**

- **A connector down longer than CDC retention.** The CDC cleanup job deletes captured changes after its retention (three days by default; check yours). A long weekend with a broken connector loses events still sitting in the outbox. Alert on connector status, and keep outbox rows longer than CDC retention so you can re-emit.
- **Changing the outbox's columns.** SQL Server CDC fixes the column list when the capture instance is created. A new column is ignored until you create a new capture instance and switch the connector over.

> **Boundary check:** strict commit order holds as Debezium reads the log. Once records land in different partitions, consumers see order per key only, just as with the polling relay.

### 8. Variant C: the Dapr outbox

If a service already stores its state through Dapr's state API, Dapr can publish atomically with the state write:

```yaml
apiVersion: dapr.io/v1alpha1
kind: Component
metadata:
  name: orders-state
spec:
  type: state.postgresql
  metadata:
    - name: connectionString
      secretKeyRef: { name: orders-db, key: connectionString }
    - name: outboxPublishPubsub
      value: "pubsub"
    - name: outboxPublishTopic
      value: "order-events"
```

This is the single most valuable thing Dapr gives a team that has not built an outbox. The caveat: it couples your persistence to Dapr's state API. A service with a rich EF Core domain model will usually keep its own outbox table (Chapter 9 covers the trade-offs).

### 9. Buy, do not build? The library options

| Library | Outbox | Inbox | Brokers | Licence |
|---|---|---|---|---|
| **MassTransit** | EF Core / Mongo outbox, "bus outbox" for APIs | Yes | Service Bus, RabbitMQ, Kafka (rider), others | Version 9 moved to a commercial licence; **check current terms** |
| **NServiceBus** | Built-in outbox | Built-in deduplication | Service Bus, RabbitMQ, SQL, others | Commercial |
| **Wolverine** | Durable outbox (EF Core, Marten, SQL Server, PostgreSQL) | Yes | Service Bus, RabbitMQ, Kafka, others | Open source (check) |
| **DotNetCore.CAP** | Outbox with its own published-messages table | Received-messages table | RabbitMQ, Kafka, Service Bus, others | Open source |
| **Dapr** | State-store outbox | No (build idempotency yourself) | All Dapr pub/sub components | Open source |

Libraries remove a lot of plumbing: leader election, retries, cleanup, tracing. The trade-off is another dependency with its own upgrade cycle and, sometimes, its own licence costs. Build your own if you need one outbox in one service; adopt a library when twenty services need the same thing.

### 10. Cleanup and retention

**The algorithm:**

1. Keep processed rows for a while: they are your **replay source** when a broker loses data or a consumer needs a re-send.
2. Delete in small batches, off-peak, so cleanup never blocks checkout inserts.
3. Never delete unsent rows; alert on them instead.

**Why seven days?** Incident K3 needed a time window replayed, and the geo failover needed recently-sent rows re-published (war stories below). Keep rows longer than every other clock that might need them: CDC retention, and your consumers' slowest DLQ triage.

```sql
-- Run every 10 minutes. Small batches avoid lock escalation.
WHILE 1 = 1
BEGIN
    DELETE TOP (5000) FROM dbo.Outbox
    WHERE ProcessedAt IS NOT NULL
      AND ProcessedAt < DATEADD(day, -7, SYSDATETIMEOFFSET());
    IF @@ROWCOUNT < 5000 BREAK;
    WAITFOR DELAY '00:00:01';
END
```

### 11. Monitor the outbox like a queue

The outbox **is** a queue, just one inside your database. Watch it like one:

| Signal | Why | Alert when |
|---|---|---|
| **Age of the oldest unsent row** | The single best health signal: how stale is downstream? | Above 60 seconds for 5 minutes |
| **Unsent row count** | Backlog size | Growing for 10 minutes |
| **Relay publish failures** | Broker or permission problems | Any sustained failures |
| **Rows with `Attempts` above 10** | A poison row blocking a key | Any |
| **Relay leader present** | No leader means nothing publishes | No lease renewal for 60 seconds |

**The Spring Sale with this dashboard.** Throttling starts at 10:05; the oldest unsent row passes 60 seconds a minute later, and the alert fires at about 10:11. Tarun sees a delay before any customer notices.

> **Boundary check:** oldest-unsent age says publishing is late, not whether consumers processed anything. Pair it with each subscription's dead-letter and active counts ([Chapter 11](#messaging-operations)).

```csharp
// Publish the lag as a metric from the relay loop.
static readonly Meter Meter = new("QuickCart.Outbox");
static readonly Histogram<double> OutboxAge =
    Meter.CreateHistogram<double>("outbox.oldest_unsent_age", unit: "s");

var oldest = await db.Outbox.Where(m => m.ProcessedAt == null)
    .OrderBy(m => m.Sequence).Select(m => (DateTimeOffset?)m.CreatedAt).FirstOrDefaultAsync(ct);
OutboxAge.Record(oldest is null ? 0 : (DateTimeOffset.UtcNow - oldest.Value).TotalSeconds);
```

```kusto
customMetrics
| where name == "outbox.oldest_unsent_age"
| summarize max_age_s = max(value) by bin(timestamp, 1m), cloud_RoleName
| where max_age_s > 60
```

### Production guardrails

- [ ] No handler writes to a database **and** publishes to a broker directly. Code review checks for `SaveChanges` followed by `Send`/`Publish` in the same method.
- [ ] Business row and outbox row commit in **one** transaction (or one Cosmos DB transactional batch).
- [ ] `MessageId` comes from the outbox row and is deterministic; the relay never invents IDs.
- [ ] The relay waits for the broker's confirmation (Service Bus send completed, Kafka delivery report with `acks=all`, RabbitMQ confirm **and** no return) before marking a row sent.
- [ ] Only one relay publishes a given aggregate at a time (lease, application lock, or partitioned relays).
- [ ] Relay failures stop that aggregate's progress rather than skipping ahead.
- [ ] Service Bus duplicate detection is enabled at creation, with a window longer than the worst relay outage you plan for.
- [ ] Every consumer has an inbox or is naturally idempotent, with a double-delivery test in CI.
- [ ] Oldest-unsent-age is a dashboard metric with an alert, and a runbook explains how to drain or repair.
- [ ] Processed rows are retained long enough to **replay** (7 to 30 days), then deleted in batches.
- [ ] The trace context is stored in the outbox row at write time, so traces continue across the delay.

## Hands-on lab

**Goal:** prove the outbox survives a broker outage and that the relay's duplicate is harmless.

```bash
# SQL Server in Docker (Azure SQL Edge was retired; use SQL Server 2022)
docker run -d --name sql -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=Your_strong_pw1" \
  -p 1433:1433 mcr.microsoft.com/mssql/server:2022-latest
```

Use a Service Bus dev namespace, or the Service Bus emulator (check its current status and which features, such as duplicate detection and sessions, it supports).

1. **Break the broker.** Point the relay at a wrong namespace name. Place ten orders through the API. Checkout still returns 202; the `Outbox` table has ten unsent rows; the oldest-unsent-age metric climbs.
2. **Heal it.** Fix the configuration. Watch the relay drain the ten rows in sequence order.
3. **Force the duplicate.** Add a `Debugger.Break()` or an `Environment.FailFast` right after `SendMessageAsync` and before `SaveChangesAsync`. Run one order. Restart the relay: the same row is published again.
4. **Watch the nets.** With duplicate detection on, the topic contains one message. Now recreate the topic **without** duplicate detection and repeat: two messages arrive, and your consumer's inbox logs "Duplicate skipped" for the second.
5. **The ghost test.** In the API, throw an exception after `db.Orders.Add` but inside the transaction. Confirm that **neither** the order nor the outbox row exists, and nothing was published.

> **Mini-challenge:** run two relay instances **without** the lease and place 50 orders for the same customer with rapid status changes. Count how many arrive out of sequence. Then turn the lease back on and repeat.

## Production war stories

> **Production war story: `acks=all` that guaranteed nothing (incident K3).** A Kafka cluster lost a broker and about 4,000 acknowledged order events vanished. Producers had logged success for every one. `acks=all` was set, but `min.insync.replicas` was 1, so "all" meant "one", and that one died. The data was recovered only because an **outbox table existed**: the team replayed the affected time window from it. **Lesson:** `acks=all` needs `min.insync.replicas=2`, and the outbox doubles as your disaster-recovery source.

> **Production war story: the geo failover that lost in-flight messages (incident A8).** A Service Bus Geo-Disaster Recovery drill failed over to the paired region and about 3,000 in-flight messages disappeared. Geo-DR replicates **metadata only**, not messages; the team had assumed otherwise. Again, the outbox saved them: unsent and recently-sent rows were re-published to the new primary. **Lesson:** know what your DR replicates (Service Bus Premium **Geo-Replication** replicates data too; Geo-DR does not), and keep processed outbox rows long enough to re-send.

> **Production war story: "outbox-only" mode.** On a later Black Friday, QuickCart's EU Kafka cluster lost quorum. The checkout API had a synchronous "fast path" that published directly when the broker was healthy, and it started failing requests. The runbook step was one command that disabled the fast path so every order went only to the outbox. **Checkout was restored in four minutes,** orders accumulated safely, and they drained when Kafka returned. **Lesson:** design so that the broker being down stops *propagation*, never *acceptance*.

> **Production war story: the relay that marked dropped messages "sent" (incident R5 variant).** NorthStar's RabbitMQ relay waited for publisher confirms but did not set `mandatory`. A binding typo meant the exchange routed `order.eu.placed` to no queue. RabbitMQ confirmed (the exchange accepted it), the relay marked six hours of rows as sent, and the messages were silently dropped. **Lesson:** for RabbitMQ, a confirm is not proof of delivery to a queue. Publish with `mandatory: true`, handle `basic.return`, and treat a return as a failure that keeps the row unsent.

## Interview corner

**Q: What is the dual-write problem?**
Writing to a database and publishing to a broker are two operations on two systems with no shared transaction, so one can succeed while the other fails: lost events (save then publish) or ghost events (publish then save). Retries cannot fix it because the process can die between the two. (More in [Interview bank · Foundational](#messaging-interview-foundational).)

**Q: Explain the transactional outbox.**
Write the business row and a message row in one local transaction; a separate relay publishes unsent rows, waits for the broker's confirmation, then marks them sent. It is at-least-once by design, so consumers must be idempotent. CDC (Debezium, Cosmos DB change feed) can replace the polling relay.

**Q: Your outbox relay crashes right after publishing to Service Bus, before marking the row as sent. What happens?**
The row is published again after restart. That duplicate is unavoidable and expected. It carries the same `MessageId` (taken from the outbox row), so Service Bus duplicate detection drops it within the window and the consumer's inbox drops it otherwise. Nothing is lost and nothing happens twice. (Follow-ups in [Interview bank · Intermediate and production](#messaging-interview-production).)

**Q: Why not use a distributed transaction?**
Brokers do not enlist in database transactions; 2PC couples availability (every participant must be up), holds locks across the network, and has a coordinator that can leave participants in doubt. It swaps a rare data bug for frequent outages.

**Q: Polling relay or CDC?**
Polling: simple, one service you own, fine for most loads, slightly higher latency and DB load. CDC: reads the transaction log, strict commit order, lower latency, but more infrastructure (CDC plus a connector). Choose CDC for high-volume Kafka or Event Hubs pipelines; polling for most Service Bus services. (Design-level discussion in [Interview bank · Principal and system design](#messaging-interview-principal).)

## Check your understanding

1. Save-then-publish and publish-then-save fail in opposite ways. Name each failure.

<details><summary>Answer</summary>

Save-then-publish loses events: the order exists and nobody is told. Publish-then-save invents them: downstream acts on an order that was rolled back (the ghost shipment).

</details>

2. Why can't a `try/catch` around the publish fix the dual write?

<details><summary>Answer</summary>

The process can die between the two lines, before the `catch` runs, as the 10:40 restart showed. A catch handles exceptions, not crashes.

</details>

3. The relay crashes after Service Bus stores a message but before marking the row sent. What happens next?

<details><summary>Answer</summary>

On restart it publishes the row again with the same `MessageId`. Duplicate detection drops it within the window; the consumer's inbox drops it after. Nothing is lost or applied twice.

</details>

4. What goes wrong if the outbox table lives in a separate database from the orders?

<details><summary>Answer</summary>

The dual write returns: the order and the outbox row are in two databases with no shared transaction.

</details>

5. The oldest unsent row is 20 minutes old and its `Attempts` is 37. What's probably wrong?

<details><summary>Answer</summary>

A poison row: the broker keeps rejecting it (too large, a bad property, a missing topic) and "stop the batch" holds everything behind it. Read `LastError`, fix or park the row, and the backlog drains.

</details>

## Key takeaways

- **"Save then publish" loses events; "publish then save" invents them.** Both are the dual-write problem, and both fail silently.
- **Retries, try/catch and 2PC do not fix it.** Brokers do not join database transactions, and 2PC trades data bugs for availability outages.
- **The outbox makes it one write:** business row and message row in one local transaction, delivered later by a relay or CDC.
- **The outbox is at-least-once by design.** The relay can always publish twice; stable message IDs, broker duplicate detection and the consumer inbox absorb it.
- **Preserve order** with a sequence column, one active relay per partition of aggregates, and the aggregate ID as session or partition key.
- **On Azure:** EF Core + polling relay + Service Bus for most services; Cosmos DB transactional batch + change feed where data lives in Cosmos; Debezium + Azure SQL CDC + Event Hubs for high-volume streams.
- **Monitor the outbox like a queue,** retain processed rows for replay, and design so a broker outage stops propagation, never checkout.

## Sources

- Chris Richardson, microservices.io: [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [Transaction log tailing](https://microservices.io/patterns/data/transaction-log-tailing.html), [Polling publisher](https://microservices.io/patterns/data/polling-publisher.html).
- Microsoft Learn: [Transactional outbox pattern with Azure Cosmos DB](https://learn.microsoft.com/azure/architecture/databases/guide/transactional-outbox-cosmos).
- Microsoft Learn: [Overview of Service Bus transaction processing](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-transactions) (send-via and cross-entity transactions).
- Microsoft Learn: [Duplicate detection in Azure Service Bus](https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection).
- Microsoft Learn: [Change feed processor in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/nosql/change-feed-processor) and [Transactional batch operations](https://learn.microsoft.com/azure/cosmos-db/nosql/transactional-batch).
- Microsoft Learn: [Change data capture with Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/change-data-capture-overview) and [Apache Kafka Connect support on Azure Event Hubs](https://learn.microsoft.com/azure/event-hubs/event-hubs-kafka-connect-tutorial).
- Debezium documentation: [Outbox event router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html) and the SQL Server connector.
- Dapr documentation: [Transactional outbox](https://docs.dapr.io/developing-applications/building-blocks/state-management/howto-outbox/).
- RabbitMQ documentation: [Publisher confirms and mandatory flag](https://www.rabbitmq.com/docs/confirms).
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 9 (distributed transactions and consensus) and chapter 11 (change data capture).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*: Guaranteed Delivery, Transactional Client, Idempotent Receiver.
