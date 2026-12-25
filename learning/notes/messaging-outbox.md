---
title: Chapter 3 · The dual-write trap and the outbox
track: Messaging
date: 2026-12-01
summary: Why "save to the database, then publish" silently loses or invents events, why distributed transactions will not save you, and how the transactional outbox, the inbox and change data capture make it impossible on Azure SQL, Cosmos DB and Kafka.
---

A customer taps "Buy", and a party animation dances over the screen. Then come four quiet days, and everybody at QuickCart thinks that quiet is good. After this page, you can find the gap between two lines of tidy code. And you can build the small table that closes it.

## Learning objectives

After reading this page, you'll be able to:

- Explain the dual-write problem
- Explain how a transactional outbox turns two writes into one
- Choose between polling and change data capture
- Monitor an outbox so problems don't stay hidden

## In short

Almost every service writes these two steps on day one: save the order, then publish `OrderPlaced`. The two steps touch **two different systems**, and no transaction covers both. So sometimes the first works and the second does not.

The order exists, and no later service ever hears about it. If you swap the two steps, later services hear about an order that does not exist.

So this chapter answers two questions:

- why retries, try/catch and two-phase commit cannot close that gap;
- how the **transactional outbox** closes it by design: write the message into the database in the **same** transaction as the business row. Then a separate relay (a sender program), or change data capture, delivers it.

You will build it with EF Core and Service Bus, then with Cosmos DB's change feed (a list of changes). Last, you build it with Debezium and Event Hubs.

> **Related tracks:** [Data Engineering: Ch 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes](#de-oltp-ingestion); [Finance Domain: Ch 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger).

## Words you need

| Word | Simple meaning |
|---|---|
| Dual write | Changing two separate systems and hoping both changes work |
| Transaction | A group of database steps that all succeed or all fail |
| Commit | Save a transaction permanently |
| Roll back | Undo a transaction |
| Outbox | A database table that holds messages until they are sent |
| Relay | A program that reads the outbox and sends the messages |
| Inbox | A table that records which messages you have already handled |
| Change data capture (CDC) | Reading the database's log to find new changes |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once |
| Duplicate detection | The broker drops a message ID it has seen before |
| Lease | A time-limited right that only one copy can hold |
| Aggregate | One business item with its data, such as one order |
| Ghost event | A message about something that never really happened |

## The production crisis

**Year 2. The Spring Sale Saturday.** At 09:58 Amit is watching the live order counter and eating a bacon roll. The counter passes 400 a minute and he smiles.

QuickCart's marketing team has emailed 3 million customers. Traffic is 6 times a normal Saturday. Amit's checkout code has not changed since the move to async (not waiting) in Chapter 1. It looks perfectly reasonable:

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

**10:05.** The Service Bus **Standard** namespace starts returning throttling errors (it refuses requests because there are too many). Standard uses shared capacity. QuickCart's rush, plus another busy customer on the same hardware, push it over its limits.

The SDK retries until the retries run out. The `catch` block writes a warning to the log, and checkout returns **202 Accepted**. The customer sees "Order confirmed!" and a party animation.

**10:40.** To "help", someone releases an urgent fix to the checkout API. The servers restart one by one. A few hundred requests are stopped **between line 1 and line 2**. Those orders are saved, but their messages were never even tried. There is no warning log, because the process died before the `catch` could run.

**Wednesday, four days later.** Finance runs the weekly reconciliation (a comparison of records): orders in the database against payments taken by PayGate. **3,200 orders** are `Confirmed`, unpaid and not shipped. Customers were told their orders are on the way. No system shows any error. The warning logs are hidden among 40 million other log lines.

Meera is calm, which is worse than shouting. "How do we make this impossible?"

A support agent reads one of the tickets aloud: "I got the party animation. I got the email. Where is my order?" Nobody can answer, because to every system nothing went wrong.

Amit has an idea. "Publish first, then save. If the publish fails, we return an error and nothing is saved."

He releases it on Thursday.

**Friday, 15:12.** A deadlock (two database tasks block each other) in the `Orders` table rolls back the save for order **QC-21993**. But `OrderPlaced` has already been published. The payments worker takes **€89.00** from the customer's card.

The warehouse packs and ships a kettle. The order **does not exist** in QuickCart's database. Support cannot find it and cannot refund it from the admin screen, and the customer is very angry. The team calls it the **ghost shipment**.

"So save-then-publish loses orders, and publish-then-save creates false ones," you say in the review after the incident. "Neither version has a simple bug. This is the dual-write problem. You cannot fix it by trying harder on the second line. You fix it by having only **one** write."

> **Aha!** This is the Chapter 2 pattern again: no crash, no alert, no error state. Dual-write bugs are **silent by their nature**. Customers and accountants find them, days later.

## The core concept in plain English

An **outbox** is a database table that holds messages waiting to be sent. You write the message and the business data in one transaction.

> [!IMPORTANT]
> The outbox can send a message more than once. Your consumers still need to handle duplicates.

### Two systems, one promise

**In plain English:** a dual write is code that changes two separate systems and hopes both changes work. Nothing makes two separate systems agree at the same moment. So the honest question is not "how do I make both succeed?" It is "what does the world look like when only one did?"

Imagine you must do two things at once: write "sent the invoice to Geeta" in your diary, **and** post the invoice. You cannot do both at the same moment. If you write in the diary first and have an accident before you reach the post box, your diary is wrong.

If you post first and have an accident before you write, the invoice is sent and you have no record of it.

Your database is the diary. The broker is the post box. No single action does both.

But you would probably remember the letter the next morning. A service can't, because it has no memory between requests. When the process dies between the two lines, nothing knows that a second step was still owed.

> **Boundary check** (how far this idea goes): the problem is not only about brokers. It is the same with a database plus a cache, a search index, a PayGate call or a file (blob) upload. Any two systems with no shared transaction behave this way. For example, a new price is saved in the database, but the cache still shows the old one. The "one write, deliver later" idea in this chapter fixes all of them.

### The four outcomes

```
await db.SaveOrderAsync(order);                      // write 1: the database
await broker.PublishAsync(new OrderPlaced(order));   // write 2: the broker
```

| Case | Database | Broker | Result |
|---|---|---|---|
| A | Committed | Published | Fine, the normal case |
| B | Failed | Not tried | Fine, the caller sees an error |
| C | Committed | **Failed** | **Lost order.** It exists, nobody is told, never paid, never shipped |
| D | Committed | **Process died between the lines** | **Same as C, and not even a log line** |

Swap the order and you get the opposite problem:

| Case | Broker | Database | Result |
|---|---|---|---|
| E | Published | **Rolled back** | **Ghost event.** Later services act on an order that does not exist |

**The Spring Sale, placed in the table:**

| Time | What happened | Case | Evidence left behind |
|---|---|---|---|
| From 10:05 | Sends throttled, retries used up, warning logged | C | One warning line per order, among 40 million |
| 10:40 | Servers restart and stop requests between the lines | D | Nothing at all |
| Friday 15:12 | `OrderPlaced` published, then the save hits a deadlock | E | A charge and a parcel for an order that is not there |

The 3,200 orders were a mix of C and D. Only the C orders left even a log line. That is why "add better logging" was never the fix.

**Edge cases and exceptions:**

- **A commit that looks like a failure.** The database commits, then the connection drops before the API hears "committed". The API reports an error, the client retries, and you get a second order. An idempotency key (an ID that spots repeats) on `POST /orders` fixes it.
- **Case B is not always fine.** The handler may have done something earlier (an email, a stock reservation over HTTP) and *then* the save fails. Now a third system is part of the dual write. Count every system the handler touches.

Here are both of the silent failures from the crisis, side by side:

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

> **Mini-challenge:** Amit suggests putting both lines inside a `TransactionScope` (a .NET block that makes steps one transaction), "so they commit together". The tests pass on his laptop. What happens in production on Azure SQL and Service Bus?
>
> <details><summary>Answer</summary>
>
> It fails while running. The Service Bus SDK only supports a `TransactionScope` for Service Bus actions in one namespace. With an Azure SQL connection in the same scope, the transaction would need to be distributed (across systems). Service Bus does not support that, so the send throws an error (check the exact error for your SDK version). The tempting "fix" is to switch off the scope around the send. That quietly brings the dual write back, in code that *looks* like one step. The tests passed because they used a fake sender in memory.
>
> </details>

### Why the obvious fixes do not work

| "Fix" | Why it fails |
|---|---|
| **Retry the publish** | The process can die during the retry. Same gap, only smaller. |
| **Publish first, then save** | Case E: ghost events. QC-21993's kettle. |
| **Try/catch and delete the order if the publish fails** | The delete can fail too, and the process can die before the catch runs. |
| **Return an error to the client if the publish fails** | The order is already saved. The client retries and you get two orders. |
| **"Listen to yourself": only publish, and let your own consumer write the order** | Works for some designs. But the API can no longer read its own write at once (the user refreshes and the order is not there yet). Checks that need the database must happen before you publish. It is a real pattern, but with difficulties. |
| **A distributed transaction (2PC)** | See below. |

> **Boundary check:** "listen to yourself" is the only fix here that removes the dual write, because the broker becomes the only write. The price: the API can only say "received". Rules that need the database (stock, duplicate orders) move into the consumer. There, a rejection arrives later as an event, not as an HTTP 400 error.

### Why distributed transactions will not save you

**Two-phase commit** (2PC) is the classic textbook answer. A coordinator (a program in charge) asks every participant "can you commit?" (prepare). Only if all say yes does it say "commit".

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

**The everyday example:** a wedding. The official asks each partner "do you?", and only after two "I do"s says they are married. If the official faints in between, both stand at the front.

They cannot leave or marry anyone else until someone wakes the official. They are the locked rows. Wedding guests wait patiently. But at a busy checkout, every new order must wait behind those locks.

It fails in the cloud for four reasons:

1. **The participants do not support it.** Azure Service Bus does not join a database transaction. Kafka transactions cover only Kafka. RabbitMQ has no XA (a standard for distributed transactions) support. Azure SQL's *elastic transactions* cover several Azure SQL databases, not a broker. You cannot stretch a distributed transaction coordinator such as MSDTC across Azure SQL Database and Service Bus.
2. **Availability multiplies down.** The transaction can only commit when *every* participant is up. For example, two systems that are each up 99% of the time are both up only about 98% of the time. And your checkout needs a healthy broker at the exact moment of every order. Messaging was meant to remove exactly this dependency (Chapter 1).
3. **Locks stay held across the network.** Between prepare and commit, rows stay locked. Add network delay and throughput (work per second) collapses under load.
4. **The coordinator is a single point of failure.** If it dies after prepare, participants are left "in doubt". They hold locks until a person or a recovery process sorts it out.

> **Boundary check:** 2PC is not wrong everywhere. Azure SQL's elastic transactions use it across databases that you own. The rule is narrower: never make a **broker** and a **database** share one commit. And never make checkout depend on two systems agreeing at the same moment.

> **Aha!** Nobody runs 2PC between a database and a message broker in 2026. The reason is not laziness. It swaps a rare data bug for frequent outages. The outbox removes the bug without that cost.

### The insight: make it one write

Your database *can* run a transaction with itself. So **write the message into the database too**, in the same transaction as the order, and let something else deliver it later.

Think of an office with an **out-tray** (a box for letters to be posted). You do not walk each letter to the post office. You finish your work, put the letter in the tray, and the post room collects the tray every few minutes.

If the post room is closed today, the letters wait in the tray. Nothing is lost, and you never stop working because the post office is slow.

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

**The steps:**

1. In **one** database transaction, write the business row **and** an outbox row that describes the message. Both are saved, or neither. No broker is involved yet.
2. A separate **relay** process reads unsent outbox rows in order.
3. It publishes each one and **waits for the broker to confirm** that it is stored.
4. Only after the confirmation does it mark the row as sent.
5. If it crashes between 3 and 4, the row is published again next time. That is fine, because consumers are idempotent (Chapter 2).

"But that's still two writes," says Amit. "The order, and then the message."

"Two rows, one commit," you say. "The database saves both or none. So case C is impossible, and case E too."

Meera puts down her mug. "And if the broker is down for an hour?"

"Then we sell for an hour, and the news goes out later."

**A broker outage no longer stops checkout.** It only delays the news.

**The Spring Sale again, with an outbox:**

| Time | Checkout API | Outbox table | Downstream (later services) |
|---|---|---|---|
| 10:05 | Saves order and outbox row, returns 202 | Unsent rows pile up while the relay is throttled | A growing delay |
| 10:40 | The restart stops requests halfway | Each stopped request saves both rows or neither | Nothing half done |
| Later | Throttling ends | The relay clears the waiting rows in `Sequence` order | Every order paid and shipped, late |
| Wednesday | | | The comparison finds 0 orders left behind |

> **Boundary check:** the outbox guarantees the message is published **in the end**, not when. For example, an order from 10:05 is safe, but the warehouse may hear of it at 10:45. And it covers only writes in the **same** database. If checkout also calls PayGate and waits, or writes to a second database, those are still dual writes.

**Edge cases and exceptions:**

- **Outbox in a different database.** A shared "messaging" database for outbox rows brings the dual write straight back. The outbox row must commit in the same transaction as the business row.
- **The relay is now needed for correct results.** If no relay runs, nothing breaks loudly, and nothing is shipped. That is why step 11 raises an alert on the oldest unsent row.

> **Mini-challenge:** At 10:40 the release stops a request after `db.Orders.Add(order)` but before `SaveChangesAsync` returns. With the outbox design, what states can QC-20417 end up in?
>
> <details><summary>Answer</summary>
>
> Two. If the commit happened, both the order and its outbox row exist. The customer may have seen an error instead of 202, but the order will be paid and shipped. A retry with the same idempotency key returns it. If the commit did not happen, neither row exists, and no later service hears of it. The half-done states from the crisis cannot happen.
>
> </details>

### The one duplicate you cannot avoid

A common follow-up question in interviews: *"What happens if your outbox relay crashes just after publishing to Service Bus, before marking the row as sent?"*

The relay restarts, sees that the row is still unsent, and **publishes it again**. Now the topic has two copies of `OrderPlaced` for QC-20417. You cannot avoid this, for the same reason as in Chapter 2.

The relay also cannot "publish" and "mark sent" in one step across two systems. The outbox turns **lost messages** into **possible duplicates**. And you already know how to handle duplicates.

**The everyday example:** registered post. You lose the post office receipt on the way home. You cannot prove the letter was sent, so you post a copy. The receiver's assistant keeps a list of reference numbers already opened and throws away the second. Your reference number is the `MessageId`. The assistant's list is the inbox.

You handle it in up to three layers:

1. **Stable message ID** (one that does not change). The relay uses the outbox row's ID as the `MessageId`. Both copies carry the same ID.
2. **Broker duplicate detection** (Service Bus) drops the second copy if it arrives within the time window. A free, extra safety net.
3. **The idempotent consumer** (the inbox) catches anything that gets through: sends after the window, replays, rebalances.

Here is the crash, and the safety nets that catch the second copy:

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

> **Watch out!** Never create the message ID inside the relay (for example `Guid.NewGuid()` at publish time). Then every second send looks "new". Duplicate detection cannot help, and your consumers must depend on business keys alone.

> **Boundary check:** "stable ID" means the same ID for the **same fact**. Two different events must never share an ID, or the safety nets will throw away a real event. QuickCart's `orderId:eventType:version` IDs are only as good as the version counter behind them.

**Edge cases and exceptions:**

- **A relay outage longer than the window.** Duplicate detection remembers IDs only for its window (10 minutes on `order-events`). A second send after a three-hour outage gets past it. Then only the inbox stops a double effect.
- **A version that did not change.** A bug may raise two `OrderUpdated` events without increasing `Version`. Both then share a `MessageId`, and duplicate detection silently drops the second, real change. Test that every state change increases the version.

### Ordering through the outbox

Later services may need `OrderPlaced` before `OrderCancelled` for the same order (Chapter 2). Then the relay must keep that order.

**The everyday example:** a ticket machine at a bakery. Customers are served in ticket order only if one person calls the numbers. With two assistants, each taking "the next ticket", number 57 can be served before 56. The lease is the rule that only one assistant calls numbers.

- **Read in save order.** Use a column with an increasing number (sequence), and read the rows in that order.
- **Stop on failure, per key.** If publishing a row for QC-20417 fails, do **not** jump ahead to the next QC-20417 row. The repo's example relay simply stops the whole batch at the first failure. This is the safe, simple choice.
- **One active relay, or split relays.** Two relays that read the same rows compete and change the order. Either choose one leader (with an Azure Blob lease or a SQL application lock), or split the outbox: relay *k* handles rows where `hash(aggregate_id) % N == k`.
- **Pass the key to the broker.** The relay sets `SessionId` (Service Bus) or the record key (Kafka) from the row's `aggregate_id`. Then the broker keeps the order that the outbox kept.

> **Watch out!** An increasing ID column is not exactly the same as commit order when many writes happen together. A transaction that got ID 101 can commit after the one that got ID 102. For order **per aggregate** this rarely matters, because writes to one order happen one at a time on the order row. If you need a strict order across everything, use change data capture (below), which reads the transaction log in commit order.

**An example race.** T1 gets `Sequence` 101 for QC-20417. T2 gets 102 for QC-20450 a millisecond later and commits first. The relay publishes 102, then 101 on its next pass.

Across all orders they are swapped. Inside each order, nothing is out of order. That is why order per aggregate is enough for checkout.

Analytics wants the commit order across everything, so it reads the log instead.

> **Boundary check:** the outbox keeps order up to the broker. After that, sessions or partition keys and one consumer per key must keep it. An ordered outbox that feeds an unordered subscription gains you nothing.

**Edge cases and exceptions:**

- **The poison row.** The broker always rejects this row (too large, or a broken property). With "stop the batch", it blocks every row behind it. The `Attempts` alert in step 11 protects you. Set the row aside. Never delete it quietly.

> **Mini-challenge:** Anjali sees `OrderCancelled` for QC-20417 arrive at payments before `OrderPlaced`. But the outbox has them as rows 4410 and 4412, and the relay runs as a single leader. Where could the order be lost?
>
> <details><summary>Answer</summary>
>
> Maybe the subscription does not have sessions turned on (or the worker handles several messages at once). Then Service Bus gives them to different threads. Check `requiresSession` and the processor's concurrency (how many run at once). Or the relay skipped the failing row 4410 instead of stopping the batch: check its `Attempts` and `LastError`.
>
> </details>

### The inbox: the outbox's twin

The outbox guarantees "if it happened here, it will be published, at least once". The **inbox** guarantees "if it was published, it will be applied here, at most once". Together they give you effectively-once between two services.

| | Outbox | Inbox |
|---|---|---|
| **Lives in** | The producer's database | The consumer's database |
| **Written** | In the same transaction as the business change | In the same transaction as the business change |
| **Key** | The message ID it will publish | The message ID it received |
| **Solves** | Lost and ghost messages | Side effects done twice |

Chapter 2 built the inbox. This chapter builds the outbox. Most teams need both.

> **Boundary check:** the inbox protects changes in the **same database transaction** as the inbox row. A PayGate payment made inside the handler is outside it. If it crashes after the payment but before the commit, the redelivery takes the money again. Such actions also need the provider's idempotency key. Anjali's payments worker passes exactly this key to PayGate.

### Polling or log tailing?

**The everyday example:** checking your letter box every five minutes, or the post room phoning you as soon as something arrives. The first is simple but costs a walk even when the box is empty. The second is instant, but you need a phone line and someone to answer it.

"I'd take the phone," says Amit. "Why would anybody still walk to the box?"

"Because you must look after the phone line," you say. "Read the row 'Parts to run' first."

| | Polling relay | Change data capture (log tailing) |
|---|---|---|
| **How** | A process asks the outbox table every few hundred milliseconds | A connector reads the database's transaction log and turns saved rows into events |
| **Delay** | The polling interval (100 ms to a few seconds) | Usually under a second |
| **Load on the database** | Repeated queries and updates | Reads the log, so little query load |
| **Ordering** | By sequence column, per aggregate | Strict commit order from the log |
| **Parts to run** | One small service you own | A CDC feature plus a connector (Debezium on Kafka Connect, or a managed version) |
| **Marking rows sent** | Needed | Not needed: the position in the log is the bookmark |
| **Best for** | Most teams, especially on Service Bus | High volume, Kafka or Event Hubs pipelines, teams that already run Kafka Connect |

**What polling costs.** One relay that polls every 250 ms when idle runs about 14,400 queries an hour (illustrative). Each is a quick index lookup on the filtered index of unsent rows, so it is almost free. It gets expensive only if the query stops using that index and reads through millions of sent rows.

> **Boundary check:** CDC takes the relay out of your code, not out of your responsibility. Azure SQL keeps captured changes only as long as the CDC cleanup job allows (three days by default; check yours). If a connector is down longer than that, you lose changes, with no warning.

> **Mini-challenge:** The Returns service handles about 300 returns a day on Service Bus, run by two engineers. A colleague suggests Debezium "because it's the proper way". What do you advise?
>
> <details><summary>Answer</summary>
>
> A polling relay. At 300 messages a day, polling cost and delay do not matter. Debezium adds Kafka Connect workers and a connector for two people to run. Think again only if Returns needs a strict commit order across everything, or already feeds a Kafka or Event Hubs pipeline.
>
> </details>

### Change data capture options on Azure

| Option | What it reads | Delivers to | Notes |
|---|---|---|---|
| **Azure SQL / SQL Server CDC + Debezium** | CDC change tables filled from the transaction log | Kafka, or **Event Hubs through its Kafka endpoint** | The well-tested way. Debezium's outbox event router turns outbox rows into topic records. Check which Azure SQL service tiers support CDC. |
| **Azure SQL change event streaming** | Database changes streamed by the database itself | Event Hubs | Newer, managed by Microsoft. **Check current status and limits** before you depend on it |
| **Cosmos DB change feed** | Every insert and update in a container, in order per logical partition | Your code (change feed processor or an Azure Functions trigger) | In practice a **built-in outbox**. Write the order and an outbox document in one transactional batch. |
| **PostgreSQL logical replication + Debezium** | The write-ahead log | Kafka / Event Hubs | Common for Azure Database for PostgreSQL flexible server. Check the logical replication settings |
| **Dapr outbox** | Dapr's state store transaction | Any Dapr pub/sub component | You must write state through Dapr's state API (Chapter 9) |
| **Event Grid system events** | Blob created, resource changes | Event Grid subscribers | Not a database outbox, but the right tool when "the file arrived" *is* the event |

> **Boundary check:** every option has the limits of its database. The Cosmos DB change feed is ordered **per logical partition**, not across the whole container. Dapr's outbox only covers writes made through Dapr. Choose by where your data already is.

### Put as little personal data in events as possible

An event is not only a message. It is a copy, and copies stay behind. The outbox table keeps it, the broker holds it, a dead-letter queue can keep it for a long time, and subscribers may log it. Put a customer's address and card details in `OrderPlaced`, and every one of those places now stores them.

**Data minimisation** means keeping only what is needed. So ask, field by field, which subscriber reads it. Often an ID and a few facts are enough:

```json
{
  "orderId": "Q-10482",
  "customerId": "C-7731",
  "total": 42.50,
  "status": "placed"
}
```

The email service then asks the customer service for the address at the moment it sends. That adds a call, and the sender depends on that service being up. This is the price of one protected home for personal data.

If only one subscriber needs a sensitive value, don't send it to all of them. Let that subscriber fetch it, or give it its own tightly controlled message. Encrypting one field helps too, but the keys and the copies still need care.

**Clean up what exists.** Delete published outbox rows after a short period. Review who can read dead-letter queues. Remove message bodies from logs.

**How to see that it works.** Add a test in the build that fails when an event contract gains a field marked as personal. Send a test order with a fake value that is easy to search. Then look for it in the outbox, the queues and the logs. Ask your data protection lead how long each copy may stay.

### When you do not need an outbox

- **The event *is* the record.** In event sourcing, you add events to a store and work out the current state from them. There is only one write, so there is no dual write.
- **The data store is the stream.** If later services need the Cosmos DB document itself, the change feed of the orders container publishes it for you. You do not need a separate outbox document.
- **Losing a message is acceptable.** Telemetry (usage data), cache hints, "user viewed product" events. For example, nobody misses one look at a kettle.
- **The broker is the only write.** Take an API that only puts a command on a queue. It writes nothing to its own database. Then it has nothing to keep in step.

> **Mini-challenge:** Outbox or not? (a) Cart writes baskets to Cosmos DB, and Recommendations wants basket changes. (b) Search logs "search performed" for analytics. (c) Inventory reduces stock in Azure SQL and must tell the warehouse to reserve it.
>
> <details><summary>Answer</summary>
>
> (a) No separate outbox: the basket document is the event, so use the container's change feed. (b) No: it is telemetry, and a lost event costs nothing. (c) Yes: a business row plus a command that must not be lost or made up is the textbook dual write.
>
> </details>

## How Service Bus, Kafka and RabbitMQ handle it

None of the three can join a transaction with your database. That is the point of this chapter. But each has its own *internal* transaction features and its own way of confirming, which the relay must wait for. Each also helps (or does not help) with the duplicate you cannot avoid. For example, Service Bus can drop the relay's second copy, and RabbitMQ can't.

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Joins a database transaction?** | No | No | No |
| **Internal transactions** | Yes: sends, completes and dead-letters on Service Bus entities can happen as one step. **Send-via** lets you complete a received message and send new ones in one transaction (Standard and Premium) | Yes: the transactional producer makes read-process-write **inside Kafka** one step (check Event Hubs tier support for Kafka transactions) | AMQP `tx` mode exists but is slow and covers only RabbitMQ. Publisher confirms are the normal choice |
| **What "published" means for the relay** | `SendMessagesAsync` returned successfully: the broker has stored it | The delivery report came back with `acks=all` and `min.insync.replicas=2` | A **publisher confirm** (`basic.ack` from the broker) arrived, **and** no `basic.return` |
| **Help with the relay's duplicate** | **Duplicate detection** on `MessageId` within the window (20 s to 7 days, set at creation) | **Idempotent producer** drops retries within one producer session. A restarted relay is a new session unless you use a transactional ID | None built in |
| **Natural CDC partner** | Polling relay, or Cosmos DB change feed, or Debezium through Event Hubs | **Debezium + Kafka Connect** is the standard outbox solution | Polling relay |
| **Trap** | Basic tier has no transactions or duplicate detection | `acks=all` with `min.insync.replicas=1` confirms writes that one broker failure can lose (incident K3) | An exchange with no matching binding **silently drops** the message, and the relay marks it "sent" (incident R5). Always publish with `mandatory: true` and handle returns. |

**Why and when:**

- **Service Bus** is the easiest outbox target on Azure: a polling relay, `MessageId` from the outbox row and duplicate detection on. Take the session ID from the aggregate. Use send-via when a *consumer* must "receive one, send others" as one step. An example is an orchestrator (a coordinator) that completes a command and sends the next step.
- **Kafka / Event Hubs** goes naturally with **log-based CDC**: Debezium reads the outbox table from the log and publishes in commit order. The key is the aggregate ID. After that, use Kafka transactions for Kafka-to-Kafka steps.
- **RabbitMQ** needs the most care in the relay: confirms *and* returns. A confirm without `mandatory` only tells you the exchange accepted the message, not that any queue got it.

**One row, three relays.** You may mark the outbox row for QC-20417 as sent when:

| Broker | Safe to set `ProcessedAt` after... | What marking too early looks like... |
|---|---|---|
| Service Bus | `SendMessageAsync` returns with no error | A throttled send that you had already moved past |
| Kafka / Event Hubs | The delivery report says stored, with `acks=all` | Incident K3: success logged, data on one dead broker |
| RabbitMQ | A `basic.ack` arrives **and** no `basic.return` came first | Incident R5: six hours of "sent" rows that reached no queue |

> **Boundary check:** send-via and Kafka transactions make **broker-to-broker** steps happen as one. Neither can include your Azure SQL commit. So neither replaces the outbox. They only help the steps after it.

> **Aha!** The outbox pattern works with any broker. The table, the transaction and the idempotent consumer are the same for all three. Only the relay's "did it really arrive?" check changes.

## The Azure and C# implementation

You build the outbox table, the relay (a sender program) and the inbox. Then you see other versions on Azure.

> [!TIP]
> Watch the outbox like a queue. Old unsent rows mean that news is not getting out.

QuickCart's planned design for checkout:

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

**The steps:**

1. One row for each message to publish.
2. An increasing `Sequence` for order, a unique `MessageId` so repeats can be spotted, and the `AggregateId` that becomes the session or partition key.
3. The payload (message content) plus headers. These include the trace information saved at write time, so the trace survives the delay.
4. `ProcessedAt` is empty until the broker confirms. `Attempts` and `LastError` help you find problems.
5. A filtered index on unsent rows, so the relay's query stays fast however large the table becomes.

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

- **Payloads bigger than the broker allows.** `NVARCHAR(MAX)` accepts a payload that Service Bus will reject (the maximum depends on the tier; check the current limits). Check the size when you write, or use a claim check (store the data elsewhere and send a pointer) ([Chapter 4](#messaging-service-bus/h-big-messages-the-claim-check-pattern)).
- **Gaps in the numbers.** `IDENTITY` values skip numbers after rollbacks and restarts. This is harmless. Never write a relay that waits for "the missing number".

Each row then goes through a short life, moved by the relay (step 3) and the cleanup job (step 10):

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

**The steps:**

1. The business objects (domain model) raise events (`OrderPlaced`) instead of calling the broker.
2. A `SaveChangesInterceptor` (code that runs just before saving) collects those events and adds outbox rows to the **same** `DbContext`.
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

> **Aha!** The checkout API no longer depends on Service Bus at all. If the namespace is throttled, being released or completely down, customers can still check out. The outbox turns a broker outage into a **delay**, not an outage.

**Edge cases and exceptions:**

- **Bulk updates skip the interceptor.** `ExecuteUpdateAsync`, `ExecuteDeleteAsync` and raw SQL do not use the change tracker. So a "cancel all abandoned orders" job written that way publishes nothing. Use the tracked way, or add outbox rows yourself in the same transaction.
- **Two saves in one request.** Each `SaveChanges` is its own transaction. So the first save's outbox rows can be committed even when the second save fails. Keep one save per command, or put both inside one explicit transaction.

### 3. The relay: a single-leader BackgroundService

**The steps:**

1. Become the leader: get a lease (an Azure Blob lease here), so only one relay copy publishes at a time. Renew it on every loop. If you lose it, stop publishing.
2. Read the next batch of unsent rows, ordered by `Sequence`.
3. Publish them. Set `MessageId` from the row and `SessionId` from `AggregateId`, and copy the saved headers (including `traceparent`).
4. Wait for Service Bus to confirm the send.
5. Mark the rows as processed.
6. On a failure, record the error, stop the batch (to keep order), back off (wait longer), and try again.
7. If the batch was empty, sleep for a short time. If not, loop again at once to clear the waiting rows.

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

Some notes for production about this relay:

- **Batch sends.** For more speed, use `ServiceBusMessageBatch` per destination and mark the whole batch processed after `SendMessagesAsync` returns. Keep batches within one session ID if strict order per key matters after a failure.
- **Stopping the batch** at the first failure keeps ordering simple. A better relay stops only the failing aggregate and continues with the others.
- **Other ways to choose a leader:** `sp_getapplock` in Azure SQL (an application lock held by one session) or a Kubernetes lease. You can also run the relay as a Container App with a single copy. A **lease** works in the most places.
- **Scaling out:** split by `hash(AggregateId) % N` with one leader per part, and a `PartitionNumber` column filled at write time.

**How fast does it empty the outbox?** Say each send takes about 10 ms, one at a time (illustrative). That is about 6,000 messages a minute. This easily keeps up with the Spring Sale's 400 to 600 orders a minute.

But 35 minutes of throttling at 600 a minute leaves about 21,000 unsent rows. They take about four minutes to clear while new orders keep arriving. Batch sends and split relays raise the limit. Measure your own send time.

**Edge cases and exceptions:**

- **A batch slower than the lease.** Say a slow Service Bus makes a 100-row batch take 40 seconds. Then the 30-second lease ends in the middle of the batch. A second copy then starts on the same rows. Keep the longest batch time well under the lease, or renew inside the loop.
- **One poison row stops everything.** "Stop the batch" stops **all** publishing, not only one order's. This is fine at first. At large scale, stop per aggregate instead.

> **Mini-challenge:** Copy A holds the relay lease. Its machine (node) freezes and pauses it for 45 seconds, in the middle of a batch. What happens to rows 9001 to 9100, and is anything lost?
>
> <details><summary>Answer</summary>
>
> At 30 seconds A's lease ends. Copy B gets it and publishes from 9001, because nothing is marked processed. A wakes up and finishes its batch before it checks the lease again. Some rows are sent twice, briefly mixed. Nothing is lost: duplicates share a `MessageId` and are absorbed. Order within one order can be wrong during the overlap. That is why the relay should check the lease before each send.
>
> </details>

> **Watch out!** Do **not** keep a database transaction open while you publish (for example `SELECT ... WITH (UPDLOCK)` and then a network call). Long locks on the outbox block checkout from inserting. Read, publish, then update in a short separate step, and accept the duplicate.

### 4. Duplicate detection as a second net

```bicep
resource orderEvents 'Microsoft.ServiceBus/namespaces/topics@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'order-events'
  properties: {
    requiresDuplicateDetection: true               // must be set at creation
    duplicateDetectionHistoryTimeWindow: 'PT10M'   // the default; choose it longer than your worst relay restart
    supportOrdering: true
    defaultMessageTimeToLive: 'P14D'
  }
}
```

**Why both duplicate detection and an inbox?** Duplicate detection catches the relay's second send if it arrives within the window. It does nothing about:

- the consumer getting a message again (a lost `Complete`);
- second sends after the window (a relay that was down for two hours);
- DLQ replays;
- a different broker.

The inbox catches all of these. See duplicate detection as a cheap filter that means fewer inbox hits, never as the guarantee.

> **Boundary check:** choose the window for your worst relay outage, not your usual one. One hour covers a restart, not a relay that is broken all night. And you set `requiresDuplicateDetection` only at creation. Turning it on later means a new topic and moving every subscription.

### 5. The consumer side: the inbox

This is exactly the handler from [Chapter 2](#messaging-delivery): insert `MessageId` into the inbox with a unique key, do the work, commit, then complete the message. With the outbox before and the inbox after, every step is effectively-once.

### 6. Variant A: Cosmos DB, where the change feed is the relay

QuickCart's Catalog and Cart services run on Cosmos DB. There, the outbox is almost free.

**The steps:**

1. Use the order ID as the partition key for both the order document and its outbox document.
2. Write both in one **transactional batch** (all or nothing inside one logical partition).
3. A change feed processor (or an Azure Functions Cosmos DB trigger) receives new outbox documents in order for each partition.
4. It publishes each one to Service Bus with `MessageId` = the outbox document ID. Then it saves its position (the lease).
5. A crash before saving the position means a redelivery, which duplicate detection and the inbox absorb.
6. A TTL (expiry time) on outbox documents removes them automatically.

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

> **Aha!** The change feed processor chooses leaders, shares partitions between copies and saves positions for free. It is the easiest correct outbox relay on Azure, if your data is already in Cosmos DB.

**Edge cases and exceptions:**

- **Latest-version mode merges updates.** By default the change feed shows the **latest** version of each document. If an order changes three times between reads, it appears once. Outbox documents that are only inserted are safe. If you use the order document itself as "the event", you silently miss the steps in between.
- **One error resends the whole batch.** Say message three of fifty fails. The handler throws an error and all fifty come back. So the first two are sent again. Stable `MessageId`s make that harmless.

### 7. Variant B: Debezium, Azure SQL CDC and Event Hubs

For the Analytics pipeline in Chapter 5, the data team wants every order event on an Event Hubs stream in strict commit order, with no polling.

**The steps:**

1. Turn on CDC for the database and for the `Outbox` table.
2. Run Kafka Connect with the Debezium SQL Server connector (on AKS or Container Apps). Point it at **Event Hubs' Kafka endpoint** as its Kafka cluster.
3. Set up Debezium's **outbox event router**, so each outbox row becomes one record. The topic comes from the message type or a routing field. The key is `AggregateId` and the value is `Payload`.
4. Debezium remembers its position in the log. There is no `ProcessedAt` to update.
5. Remove old outbox rows on a schedule (CDC has already captured them).

These are the parts of this pipeline:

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

This is shape only. Debezium property names change between versions. To keep it easy to read, the sign-in settings for Azure SQL and Event Hubs are left out.

These are SASL settings for the Kafka endpoint, the schema history topic and secrets from Key Vault. **Check** that your Event Hubs tier supports Kafka Connect and the features your connector uses. Also look at **Azure SQL change event streaming** as a managed option once its status meets your needs.

**Edge cases and exceptions:**

- **A connector down longer than CDC keeps changes.** The CDC cleanup job deletes captured changes after its retention time (three days by default; check yours). A long weekend with a broken connector loses events that are still in the outbox. Raise an alert on connector status. Keep outbox rows longer than CDC retention, so you can send them again.
- **Changing the outbox's columns.** SQL Server CDC fixes the list of columns when it creates the capture instance. A new column is ignored until you create a new capture instance and move the connector to it.

> **Boundary check:** strict commit order holds while Debezium reads the log. Once records are in different partitions, consumers see order per key only, just as with the polling relay.

### 8. Variant C: the Dapr outbox

If a service already saves its state through Dapr's state API, Dapr can save the state and publish as one step:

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

This is the most valuable thing Dapr gives a team that has not built an outbox. The catch: your data storage now depends on Dapr's state API. A service with a detailed EF Core domain model will usually keep its own outbox table (Chapter 9 covers the trade-offs).

### 9. Buy, do not build? The library options

| Library | Outbox | Inbox | Brokers | Licence |
|---|---|---|---|---|
| **MassTransit** | EF Core / Mongo outbox, "bus outbox" for APIs | Yes | Service Bus, RabbitMQ, Kafka (rider), others | Version 9 moved to a paid commercial licence; **check current terms** |
| **NServiceBus** | Built-in outbox | Built-in removal of duplicates | Service Bus, RabbitMQ, SQL, others | Commercial |
| **Wolverine** | Durable outbox (EF Core, Marten, SQL Server, PostgreSQL) | Yes | Service Bus, RabbitMQ, Kafka, others | Open source (check) |
| **DotNetCore.CAP** | Outbox with its own table of published messages | Table of received messages | RabbitMQ, Kafka, Service Bus, others | Open source |
| **Dapr** | State-store outbox | No (build idempotency yourself) | All Dapr pub/sub components | Open source |

Meera reads the last column first. "Some of these cost money. Can't we just build it ourselves?"

"For one service, yes," you say. "For twenty services, somebody looks after twenty copies. Each needs a leader, retries, cleanup and tracing."

So build your own for one outbox in one service, and use a library when twenty services need the same thing. The price is one more dependency with its own upgrades and, sometimes, its own licence.

### 10. Cleanup and retention

**The steps:**

1. Keep processed rows for a while. You can **replay** from them when a broker loses data or a consumer needs a message again.
2. Delete in small batches, at quiet times, so cleanup never blocks checkout from inserting.
3. Never delete unsent rows. Raise an alert on them instead.

**Why seven days?** In incident K3, a period of time had to be replayed. In the region failover, recently sent rows had to be published again (war stories below). Keep rows longer than every other time limit that might need them: CDC retention, and the slowest DLQ check by your consumers.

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

The outbox **is** a queue, only inside your database. So which number do you watch?

"The row count," says Amit. "Above 1,000, wake me up."

"On a sale day, 1,000 rows are two minutes of orders," you say. "On a quiet night, ten rows can be an hour old. Measure the age first."

| Signal | Why | Alert when |
|---|---|---|
| **Age of the oldest unsent row** | The best single health sign: how old is the news that later services have? | Above 60 seconds for 5 minutes |
| **Unsent row count** | Size of the waiting work | Growing for 10 minutes |
| **Relay publish failures** | Broker or permission problems | Any failures that continue |
| **Rows with `Attempts` above 10** | A poison row blocking a key | Any |
| **Relay leader present** | No leader means nothing is published | No lease renewal for 60 seconds |

**The Spring Sale with this dashboard.** Throttling starts at 10:05. One minute later the oldest unsent row is more than 60 seconds old, and the alert fires at about 10:11. Amit sees a delay before any customer notices.

> **Boundary check:** the age of the oldest unsent row tells you that publishing is late, not whether consumers handled anything. Watch it together with each subscription's dead-letter and active counts ([Chapter 11](#messaging-operations)).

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

Anjali stops at the third point. "The relay never creates IDs. Can we print that one in red?" Amit asks for the first one in red too: "Save and send in one method looks so harmless."

- [ ] No handler writes to a database **and** publishes to a broker directly. Code review looks for `SaveChanges` followed by `Send`/`Publish` in the same method.
- [ ] The business row and the outbox row commit in **one** transaction (or one Cosmos DB transactional batch).
- [ ] `MessageId` comes from the outbox row and is deterministic (same input, same ID). The relay never creates IDs.
- [ ] The relay waits for the broker's confirmation before it marks a row sent. That means: Service Bus send completed, Kafka delivery report with `acks=all`, or RabbitMQ confirm **and** no return.
- [ ] Only one relay publishes a given aggregate at a time (lease, application lock, or split relays).
- [ ] A relay failure stops progress for that aggregate. It does not jump ahead.
- [ ] Service Bus duplicate detection is turned on at creation, with a window longer than the worst relay outage you plan for.
- [ ] Every consumer has an inbox or is naturally idempotent, with a double-delivery test in CI (the automatic build and test system).
- [ ] The age of the oldest unsent row is on a dashboard with an alert. A runbook (written fix-it steps) explains how to clear or repair it.
- [ ] Processed rows are kept long enough to **replay** (7 to 30 days), then deleted in batches.
- [ ] The trace information is saved in the outbox row at write time, so traces continue after the delay.

## Hands-on lab

Now you break the broker yourself, on purpose. Keep the `Outbox` table open while you do it.

**Goal:** prove that the outbox survives a broker outage and that the relay's duplicate is harmless.

```bash
# SQL Server in Docker (Azure SQL Edge was retired; use SQL Server 2022)
docker run -d --name sql -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=Your_strong_pw1" \
  -p 1433:1433 mcr.microsoft.com/mssql/server:2022-latest
```

Use a Service Bus dev namespace, or the Service Bus emulator (check its current status and features, such as duplicate detection and sessions).

1. **Break the broker.** Point the relay at a wrong namespace name. Place ten orders through the API. Checkout still returns 202. The `Outbox` table has ten unsent rows. The age of the oldest unsent row goes up.
2. **Fix it.** Correct the setting. Watch the relay send the ten rows in sequence order.
3. **Force the duplicate.** Add a `Debugger.Break()` or an `Environment.FailFast` just after `SendMessageAsync` and before `SaveChangesAsync`. Run one order. Restart the relay: the same row is published again.
4. **Watch the safety nets.** With duplicate detection on, the topic has one message. Now create the topic again **without** duplicate detection and repeat: two messages arrive, and your consumer's inbox logs "Duplicate skipped" for the second.
5. **The ghost test.** In the API, throw an error after `db.Orders.Add` but inside the transaction. Check that **neither** the order nor the outbox row exists, and nothing was published.

> **Mini-challenge:** run two relay copies **without** the lease, and place 50 orders for the same customer with fast status changes. Count how many arrive out of order. Then turn the lease on again and repeat.

## Production war stories

In three of these four stories, an outbox table rescues the messages. In the last one, the table says "sent", and it isn't true.

> **Production war story: `acks=all` that guaranteed nothing (incident K3).** A Kafka cluster lost a broker, and about 4,000 acknowledged order events disappeared. Producers had logged success for every one. `acks=all` was set, but `min.insync.replicas` was 1. So "all" meant "one", and that one died. The data was recovered only because an **outbox table existed**: the team replayed the affected time period from it. **Lesson:** `acks=all` needs `min.insync.replicas=2`, and the outbox is also your source for disaster recovery.

> **Production war story: the region failover that lost messages in progress (incident A8).** A Service Bus Geo-Disaster Recovery drill switched to the paired region. About 3,000 messages in progress disappeared. Geo-DR copies **metadata only** (settings and names), not messages. The team had thought otherwise. Again the outbox saved them: unsent and recently sent rows were published again to the new primary. **Lesson:** know what your disaster recovery copies. Service Bus Premium **Geo-Replication** copies data too; Geo-DR does not. Keep processed outbox rows long enough to send again.

> **Production war story: "outbox-only" mode.** On a later Black Friday, QuickCart's EU Kafka cluster lost quorum (not enough servers to agree). The checkout API had a "fast path" that published directly and waited when the broker was healthy, and it started failing requests. The runbook had one command that turned off the fast path, so every order went only to the outbox. **Checkout worked again in four minutes.** Orders collected safely and were sent when Kafka returned. **Lesson:** design so that a broker outage stops the *spreading* of news, never the *accepting* of orders.

> **Production war story: the relay that marked dropped messages "sent" (a form of incident R5).** NorthStar's RabbitMQ relay waited for publisher confirms but did not set `mandatory`. A typing mistake in a binding meant the exchange sent `order.eu.placed` to no queue. RabbitMQ confirmed (the exchange accepted it), the relay marked six hours of rows as sent, and the messages were silently dropped. **Lesson:** for RabbitMQ, a confirm does not prove delivery to a queue. Publish with `mandatory: true`, handle `basic.return`, and treat a return as a failure that keeps the row unsent.

## Interview corner

Meera plays the interviewer. "Don't start with the pattern," she says. "Tell me what the customer sees."

So begin every answer with the trouble, for example "the order was saved, and nobody was told". Then name the solution, and compare.

**Q: What is the dual-write problem?**
Writing to a database and publishing to a broker are two actions on two systems with no shared transaction. So one can work while the other fails: lost events (save then publish) or ghost events (publish then save). Retries cannot fix it, because the process can die between the two. (More in [Interview bank · Foundational](#messaging-interview-foundational).)

**Q: Explain the transactional outbox.**
Write the business row and a message row in one local transaction. A separate relay publishes unsent rows, waits for the broker's confirmation, then marks them sent. It is at-least-once by design, so consumers must be idempotent. CDC (Debezium, Cosmos DB change feed) can replace the polling relay.

**Q: Your outbox relay crashes right after publishing to Service Bus, before marking the row as sent. What happens?**
The row is published again after the restart. You cannot avoid that duplicate, and it is expected. It carries the same `MessageId` (from the outbox row). So Service Bus duplicate detection drops it within the window, and the consumer's inbox drops it after that. Nothing is lost and nothing happens twice. (Follow-ups in [Interview bank · Intermediate and production](#messaging-interview-production).)

**Q: Why not use a distributed transaction?**
Brokers do not join database transactions. 2PC ties availability together (every participant must be up), holds locks across the network, and has a coordinator that can leave participants in doubt. It swaps a rare data bug for frequent outages.

**Q: Polling relay or CDC?**
Polling is simple, one service that you own, and fine for most loads. It has a little more delay and database load. CDC reads the transaction log, gives strict commit order and less delay, but needs more infrastructure (CDC plus a connector). Choose CDC for high-volume Kafka or Event Hubs pipelines, and polling for most Service Bus services. (Design discussion in [Interview bank · Principal and system design](#messaging-interview-principal).)

## Check your understanding

1. Save-then-publish and publish-then-save fail in opposite ways. Name each failure.

<details><summary>Answer</summary>

Save-then-publish loses events: the order exists and nobody is told. Publish-then-save creates false ones: later services act on an order that was rolled back (the ghost shipment).

</details>

2. Why can't a `try/catch` around the publish fix the dual write?

<details><summary>Answer</summary>

The process can die between the two lines, before the `catch` runs, as the 10:40 restart showed. A catch handles errors, not crashes.

</details>

3. The relay crashes after Service Bus stores a message but before marking the row sent. What happens next?

<details><summary>Answer</summary>

After the restart it publishes the row again with the same `MessageId`. Duplicate detection drops it within the window, and the consumer's inbox drops it after that. Nothing is lost or applied twice.

</details>

4. What goes wrong if the outbox table lives in a separate database from the orders?

<details><summary>Answer</summary>

The dual write comes back: the order and the outbox row are in two databases with no shared transaction.

</details>

5. The oldest unsent row is 20 minutes old and its `Attempts` is 37. What's probably wrong?

<details><summary>Answer</summary>

A poison row: the broker keeps rejecting it (too large, a bad property, a missing topic), and "stop the batch" holds everything behind it. Read `LastError`, fix or set aside the row, and the waiting rows are sent.

</details>

## Key takeaways

- **"Save then publish" loses events. "Publish then save" creates false ones.** Both are the dual-write problem, and both fail silently.
- **Retries, try/catch and 2PC do not fix it.** Brokers do not join database transactions, and 2PC swaps data bugs for outages.
- **The outbox makes it one write:** business row and message row in one local transaction, delivered later by a relay or CDC.
- **The outbox is at-least-once by design.** The relay can always publish twice. Stable message IDs, broker duplicate detection and the consumer inbox absorb it.
- **Keep the order** with a sequence column, one active relay for each group of aggregates, and the aggregate ID as session or partition key.
- **On Azure:** EF Core + polling relay + Service Bus for most services. Cosmos DB transactional batch + change feed where the data is in Cosmos. Debezium + Azure SQL CDC + Event Hubs for high-volume streams.
- **Monitor the outbox like a queue,** and keep processed rows so you can replay. Design so that a broker outage delays the news and never stops checkout.

## Next steps

- [Chapter 4 · Azure Service Bus, the enterprise workhorse](#messaging-service-bus)
- [Chapter 5 · Kafka and Event Hubs, the replayable firehose](#messaging-kafka)
- [Chapter 2 · Delivery, ordering and idempotency](#messaging-delivery)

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
