---
title: Interview bank · Intermediate and production
track: Messaging
date: 2026-12-01
summary: Twenty-two production messaging interview questions (Q19–Q40) on exactly-once, ordering, the outbox, Kafka durability, prefetch, locks, sessions, scaling, poison messages, DLQ replay, schemas, migration, alerting, Dapr and KEDA, each with follow-ups.
---

## In short

This is where messaging interviews get real. These 22 questions are the ones asked of mid-level and senior engineers and SREs who will be on call for the system. Each has a short answer, a full answer grounded in QuickCart's incidents, what great candidates add, the red flags, and two or three follow-ups with answers. If any of the basics wobble, go back to [part 1: foundational](#messaging-interview-foundational) first. When these feel solid, finish with [part 3: principal and system design](#messaging-interview-principal).

## How to use this bank

When Chetan Mehta joined QuickCart as SRE lead, he added one question to every interview loop: *"Tell me about a messaging incident you were part of. What was the setting that caused it?"* The candidates who answered with a setting name, a number and a fix got hired. The ones who answered "we had some issues with Kafka" didn't.

That's the difference between part 1 and part 2. The same five-step framework from part 1 still applies (define, mechanism, trade-offs, failure modes, Azure specifics), but production answers sound different:

| Interviewers listen for | Weak | Strong |
|---|---|---|
| **A real setting** | "We tuned the consumer" | "We set `max.poll.interval.ms` to 10 minutes and cut the batch size" |
| **A number** | "It was slow" | "Lag grew 4,000 a minute; time to drain was 3 hours" |
| **A failure story** | Hypothetical only | "Here's how it broke, how we found it, what we changed" |
| **A boundary** | "Kafka has exactly-once" | "Exactly-once inside Kafka; effectively-once into SQL" |
| **A rollback** | Not mentioned | "Each step could be reverted in under 15 minutes" |

Practise the same way: answer out loud first, then read. The follow-ups are the real test.

---

## Delivery guarantees

### Q19. Explain exactly-once semantics. Is it real?

**Short answer:** Partly, and the honest answer names the boundary. Kafka transactions give exactly-once **within Kafka** (read, process, write and commit the offset atomically). Service Bus transactions are atomic **within Service Bus**. Across a broker and your database or a payment API, you build **effectively-once**: at-least-once delivery plus an idempotent consumer.

**Full answer:**

| Where the work happens | Exactly-once? | How |
|---|---|---|
| Kafka topic → Kafka topic | **Yes** | Transactional producer, `SendOffsetsToTransaction`, consumers reading `read_committed` |
| Service Bus entity → Service Bus entity | **Atomic** | A transaction that completes the input and sends the output together |
| Any broker → your SQL database | **Effectively-once** | A dedupe table, or the offset stored in the same database transaction |
| Any broker → an external API (PayGate) | **Only if the API supports idempotency keys** | Send a deterministic key; the provider drops repeats |

Kafka's consume-transform-produce loop, in plain English:
1. Begin a producer transaction.
2. Produce the output records.
3. Add the consumer's offsets to the **same** transaction.
4. Commit. Output and offsets become visible together, or not at all.

```csharp
// Confluent.Kafka — shape only
producer.InitTransactions(TimeSpan.FromSeconds(30));
var result = consumer.Consume(ct);

producer.BeginTransaction();
producer.Produce("stock.reserved.v1", new Message<string, string>
{
    Key = result.Message.Key,
    Value = Reserve(result.Message.Value)
});
producer.SendOffsetsToTransaction(
    new[] { new TopicPartitionOffset(result.TopicPartition, result.Offset + 1) },
    consumer.ConsumerGroupMetadata, TimeSpan.FromSeconds(30));
producer.CommitTransaction();
```

Service Bus can do something similar: complete the input message and send the output message in one transaction, so a crash can't produce output without completing the input.

```csharp
// shape only: with cross-entity transactions, the first entity you touch
// in the transaction becomes the transfer entity — check the docs
var client = new ServiceBusClient(fqdn, credential,
    new ServiceBusClientOptions { EnableCrossEntityTransactions = true });
var receiver = client.CreateReceiver("payments-requested");
var sender = client.CreateSender("payments-captured");

var msg = await receiver.ReceiveMessageAsync();
using (var ts = new TransactionScope(TransactionScopeAsyncFlowOption.Enabled))
{
    await receiver.CompleteMessageAsync(msg);
    await sender.SendMessageAsync(new ServiceBusMessage(Capture(msg)));
    ts.Complete();
}
```

> **Aha!** Neither transaction includes the SQL row you wrote, or the charge PayGate made, in the middle. That's the boundary. Everything outside the broker still needs idempotency.

Here's that boundary drawn on the Kafka loop:

```mermaid
sequenceDiagram
  participant IN as Input topic
  participant SV as Your service
  participant KT as Kafka transaction
  participant EX as SQL or PayGate
  IN->>SV: Consume a record
  SV->>KT: BeginTransaction
  SV->>KT: Produce the output record
  SV->>EX: Write a SQL row or call PayGate
  SV->>KT: SendOffsetsToTransaction
  SV->>KT: CommitTransaction
  Note over KT: Output and offsets visible together, or not at all
  Note over EX: Not in the transaction, so it needs idempotency
```

**What great candidates add:**
- "Exactly-once **processing**" (the effect happens once) is the goal; "exactly-once **delivery**" isn't achievable across a network.
- If you use the Event Hubs Kafka endpoint, they'd check whether transactions are supported on their tier before designing around them.

**Red flags:**
- A flat "yes, Kafka has exactly-once".
- Believing a Service Bus transaction covers database writes.

**Follow-up:** "Your Kafka transaction writes to an output topic and also inserts a SQL row. Is that exactly-once?"
**Answer:** No. SQL isn't part of Kafka's transaction. If the process dies after the SQL commit but before the Kafka commit, the input is reprocessed and the SQL insert runs again. Make the SQL write idempotent (keyed by message ID or offset), or write to SQL only and publish through an outbox.

**Follow-up:** "With Kafka transactions, can a downstream consumer still see records from an aborted transaction?"
**Answer:** Only if it reads with `isolation.level=read_uncommitted`. Java clients default to `read_uncommitted`; librdkafka-based clients such as Confluent.Kafka default to `read_committed`. Set it explicitly either way, so nobody has to remember the defaults.

**Follow-up:** "What exactly does the Service Bus transaction protect you from?"
**Answer:** From the gap between "I sent the next step" and "I completed the input". Without it, a crash in between means the input is redelivered and the output is sent twice. With it, both happen or neither does. It does not protect anything outside Service Bus.

---

### Q20. How do you guarantee message ordering?

**Short answer:** First ask what actually needs ordering. It's almost always per entity (per order, per account), not global. Kafka gives per-key ordering cheaply (same key, same partition). Service Bus uses **sessions**, which cap concurrency. RabbitMQ needs one consumer per queue, single active consumer, or a consistent-hash exchange. Often the best answer is to make consumers tolerant of disorder.

**Full answer:**

In year 2, QuickCart processed `OrderCancelled` before `OrderPlaced` for the same order. The cancellation found nothing to cancel, then the placement created a live order for a customer who had cancelled.

| Broker | Mechanism | Cost to parallelism | What quietly breaks it |
|---|---|---|---|
| **Kafka / Event Hubs** | Same key → same partition | Low; different keys run in parallel | Increasing partitions; retry topics; parallel processing inside a partition |
| **Service Bus** | `SessionId`, one receiver per session | High; concurrency = active sessions | Dead-lettering one message in a session; competing consumers without sessions |
| **RabbitMQ** | One consumer per queue, or single active consumer; consistent-hash exchange for sharding | High without sharding | Requeue (`nack` with requeue puts the message back out of order); multiple consumers |

**The cheaper option: order-tolerant consumers.** Give every event a version or sequence number per entity, and ignore anything older than what you've already applied:

```sql
-- Apply only if this event is newer than what we have
UPDATE dbo.Orders
SET Status = @Status, Version = @Version
WHERE OrderId = @OrderId AND Version < @Version;
-- 0 rows affected → stale or duplicate event; settle it and move on
```

Combine that with a state machine that rejects impossible transitions (you can't cancel an order that doesn't exist yet): park the message with Service Bus `Defer`, or retry later, instead of applying it.

**What great candidates add:**
- Global ordering means one partition and one consumer, so no parallelism; it's almost never truly required.
- Ordering is only as good as the retry design: retries and DLQs are where order quietly breaks.

**Red flags:**
- "Service Bus queues are FIFO, so we're fine" (not with competing consumers and retries).

**Follow-up:** "In a Service Bus session, one message is dead-lettered. What happens to the order?"
**Answer:** The session carries on with the next message, so downstream sees a gap: step 3 is applied without step 2. If that's unacceptable, don't continue: stop processing that session and alert, or defer the following messages and record their sequence numbers in **session state** until the failed one is resolved.

**Follow-up:** "You add a Kafka retry topic. Does per-order ordering survive?"
**Answer:** No. The failed record is processed later than the records behind it for the same key. If order matters, either retry in place (blocking the partition, with backoff and a limit) or **park the key**: remember which keys have a failed record and divert all later records for those keys to the retry path too, so they stay in sequence.

**Follow-up:** "Can producer retries reorder messages in Kafka?"
**Answer:** Yes, without idempotence: with several requests in flight, a failed batch that's retried can land after a later batch. With `enable.idempotence=true`, the broker uses sequence numbers to keep per-partition order even when retrying.

---

### Q21. What is the outbox pattern, and what problem does it solve?

**Short answer:** It solves the **dual write**: saving to the database and publishing to the broker are two separate operations, and one can succeed while the other fails. Write the business row **and** an outbox row in one database transaction; a relay publishes outbox rows to the broker and only then marks them sent. The duplicates this can produce are absorbed by idempotent consumers.

**Full answer:**

In year 2, QuickCart saved orders and then published `OrderPlaced`. During a broker throttle, the saves succeeded and the publishes failed: **3,200 orders were never shipped**. Retrying in a `catch` block doesn't fix it, because the process can die between the two steps. Distributed transactions (2PC) don't either: Azure's brokers don't take part in XA transactions with your database, and 2PC trades availability for locks you don't want.

The algorithm in plain English:
1. In **one** database transaction, write the order row and an `Outbox` row (message ID, type, payload, correlation ID, trace context).
2. A separate relay reads unsent outbox rows, oldest first.
3. It publishes them and **waits for the broker to confirm**.
4. Only then does it mark them sent.
5. If it crashes between 3 and 4, it publishes again. Consumers dedupe.

```mermaid
flowchart TB
  A["Checkout API"] --> T["One SQL transaction<br/>Orders row + Outbox row"]
  T --> R["Outbox relay<br/>reads unsent rows in order"]
  R --> B["Service Bus topic<br/>publish and wait for ack"]
  B --> M["Relay marks rows sent"]
  B --> C["Consumers<br/>idempotent by MessageId"]
```

```csharp
// shape only — run the claim inside a transaction, or run a single active relay
while (!ct.IsCancellationRequested)
{
    var batch = await outbox.ClaimNextBatchAsync(size: 100, ct);   // oldest unsent first
    if (batch.Count == 0) { await Task.Delay(500, ct); continue; }

    using var sbBatch = await sender.CreateMessageBatchAsync(ct);
    foreach (var row in batch)
    {
        var msg = new ServiceBusMessage(row.Payload)
        {
            MessageId = row.MessageId,          // deterministic: QC-20417:OrderPlaced
            CorrelationId = row.CorrelationId,
            Subject = row.Type
        };
        msg.ApplicationProperties["traceparent"] = row.TraceParent;
        if (!sbBatch.TryAddMessage(msg)) break; // send the rest next loop
    }
    await sender.SendMessagesAsync(sbBatch, ct);       // 1. publish and wait
    await outbox.MarkSentAsync(batch.Take(sbBatch.Count), ct); // 2. then mark sent
}
```

Variations: **change data capture** reads the outbox from the database log instead of polling (Debezium with SQL Server CDC into Kafka); on Cosmos DB, the **change feed** is a natural outbox; **Dapr** has a built-in outbox. [Chapter 3](#messaging-outbox) covers all of them.

**What great candidates add:**
- The outbox is at-least-once **by design**. That's fine because consumers are idempotent.
- A deterministic `MessageId` plus Service Bus duplicate detection catches most relay re-sends at the broker.
- Store the trace context in the row so the trace survives the delay.

**Red flags:**
- "We publish first, then save."
- "We wrap the publish in a retry loop."

**Follow-up:** "What happens if your outbox relay crashes right after publishing to Service Bus, before marking the row as sent?"
**Answer:** On restart it reads the row as unsent and publishes it again: a duplicate. Two layers absorb it. If duplicate detection is on and the re-send falls within the window, Service Bus silently drops it because the `MessageId` is the same. If not, the consumer's idempotency check catches it. What you must never do is mark the row sent **before** publishing. That's at-most-once, and a crash then loses the message for good.

**Follow-up:** "Two relay instances run at the same time. What breaks?"
**Answer:** Without coordination, both read the same rows: duplicates, and possibly out-of-order publishing. Claim rows with `UPDLOCK, READPAST` inside a transaction, run a single active relay (a lease or leader election), or partition the outbox by key with one relay per partition when per-key order matters.

**Follow-up:** "The outbox table has grown to 200 million rows. Now what?"
**Answer:** Delete or archive sent rows on a schedule (keep a few days for debugging and replay). Add a filtered index on unsent rows so the relay's query stays fast regardless of history. On very busy systems, partition the table by date and drop whole partitions.

---

### Q22. How does Service Bus duplicate detection work, and what are its limits?

**Short answer:** When `RequiresDuplicateDetection` is on, Service Bus remembers every `MessageId` it receives for a time window and silently drops any repeat sent within that window. It only catches **producer** duplicates, only within the window, and only if your `MessageId` is deterministic.

**Full answer:**

It's a bouncer with a guest list that only covers the last hour: anyone trying to come in twice within the hour is turned away; after that, the list is wiped.

| Limit | What it means in practice |
|---|---|
| **Set at creation** | You choose it when you create the queue or topic; you can't switch it on later (check the current docs) |
| **Time-bound** | The window is configurable (minutes up to days); a repeat after the window gets through |
| **Senders only** | Redelivery to consumers (lock expiry, abandon, crash) is a different problem |
| **Silent** | The duplicate send "succeeds" from the client's point of view |
| **Needs a deterministic ID** | `Guid.NewGuid()` makes every send unique, so nothing is ever caught |
| **Tier** | Not on Basic |
| **Partitioned entities** | Detection is scoped per partition, so keep the partition key or session ID stable for a given `MessageId` (check the docs) |
| **Throughput** | A longer window means more IDs tracked, which can reduce throughput |

```bicep
// shape only — check the API version
resource ordersQueue 'Microsoft.ServiceBus/namespaces/queues@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'orders'
  properties: {
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT1H'
    maxDeliveryCount: 10
    lockDuration: 'PT1M'
    deadLetteringOnMessageExpiration: true
  }
}
```

**How the others compare:** Kafka's **idempotent producer** uses a producer ID and per-partition sequence numbers to drop retried batches within a producer session (and across restarts if you use a transactional ID). RabbitMQ has nothing built in; deduplicate in the consumer.

**What great candidates add:**
- It pairs perfectly with the outbox relay, whose duplicates arrive within seconds.
- It is never a replacement for an idempotent consumer.

**Red flags:**
- "Duplicate detection gives us exactly-once."

**Follow-up:** "The relay was down for three hours and re-sends a batch, with a one-hour window. Are you protected?"
**Answer:** Not by the broker: the window has passed, so the duplicates go through. The consumers' idempotency check is what protects you, which is exactly why you need both layers.

**Follow-up:** "Why not just set the window to the maximum?"
**Answer:** You can, but tracking more IDs costs throughput, and it still does nothing about redelivery to consumers. Size the window to cover realistic producer retries and relay restarts, and rely on consumer idempotency for everything else.

---

## Durability and Kafka internals

### Q23. How does Kafka achieve durability?

**Short answer:** Through replication, not fsync. Each partition has replicas on different brokers, and a write is safe once enough in-sync replicas have it. You need `acks=all` on the producer **and** `min.insync.replicas=2` on the topic (with a replication factor of 3), with unclean leader election turned off.

**Full answer:**

Each partition has one **leader** and some **followers**. Followers that are keeping up form the **in-sync replica set** (ISR). Kafka mostly relies on the operating system's page cache plus replication rather than forcing every write to disk, so the safety comes from having copies on several machines.

```properties
# topic / broker
replication.factor=3
min.insync.replicas=2
unclean.leader.election.enable=false
# producer
acks=all
enable.idempotence=true
```

> **Production war story:** QuickCart's analytics cluster had `acks=all` everywhere and still lost data (the repo's incident K3). Two followers had fallen out of sync, so the ISR was just the leader, and with the default `min.insync.replicas=1`, "all" meant "one". Then the leader's disk failed. The fix was `min.insync.replicas=2`, which makes Kafka **refuse** writes when only one copy exists. A loud failure beats a silent loss.

Here's how "all" came to mean "one":

```mermaid
sequenceDiagram
  participant PR as Producer with acks all
  participant LD as Leader
  participant F1 as Follower 1
  participant F2 as Follower 2
  PR->>LD: Write an order record
  alt Both followers in sync
    LD->>F1: Replicate
    LD->>F2: Replicate
    LD-->>PR: Ack once every in-sync replica has it
  else Followers fell out of sync, ISR is the leader alone
    alt min.insync.replicas is 1
      LD-->>PR: Ack with one copy, lost if this disk fails
    else min.insync.replicas is 2
      LD-->>PR: Not enough replicas, write refused loudly
    end
  end
```

On Azure, if you run Kafka yourself on AKS, spread brokers across availability zones with **rack awareness** (set `broker.rack` from the node's zone label), so the three replicas land in three zones. With Event Hubs or Confluent Cloud, replication is managed for you; your producer still has to handle send failures and retry idempotently.

**What great candidates add:**
- Monitor `UnderReplicatedPartitions` (early warning) and `OfflinePartitionsCount` (page immediately).
- RF 3 with min ISR 2 tolerates one broker down for writes.

**Red flags:**
- "Kafka writes to disk, so it's durable."

**Follow-up:** "What does `unclean.leader.election.enable=true` risk?"
**Answer:** An out-of-sync replica can be elected leader. It doesn't have the latest acknowledged records, so they're silently truncated. You trade data loss for availability, which is almost never the right trade for orders or payments.

**Follow-up:** "How do you get the equivalent guarantee on Event Hubs?"
**Answer:** You don't tune replication; it's part of the service. Choose a tier and region with availability zones, read the current durability description for your tier, and make the producer treat a failed send as failed: retry with the same event identity, and keep consumers idempotent.

---

### Q24. Explain Kafka's `acks` settings.

**Short answer:** `acks=0` waits for nothing. `acks=1` waits for the leader only. `acks=all` waits for all in-sync replicas, and it's only safe when paired with `min.insync.replicas` of at least 2.

**Full answer:**

| Setting | Waits for | Risk | Use for |
|---|---|---|---|
| `acks=0` | Nothing | Loses messages freely | Metrics, telemetry |
| `acks=1` | The leader | Leader dies before followers copy → data lost | Rarely worth it |
| `acks=all` | All in-sync replicas | Safe **with** `min.insync.replicas ≥ 2` | Orders, payments, stock |

The .NET detail that catches people: Confluent.Kafka (built on librdkafka) defaults to `acks=all`, but **idempotence is off by default**, unlike the newer Java client. Turn it on:

```csharp
// shape only
var config = new ProducerConfig
{
    BootstrapServers = bootstrap,
    Acks = Acks.All,
    EnableIdempotence = true,   // no duplicates or reordering from retries
    LingerMs = 5,               // a small batching window
    MessageTimeoutMs = 120_000  // after 2 minutes, surface the failure
};
```

**What great candidates add:**
- Always check the delivery result. `ProduceAsync` throws on failure; the fire-and-forget `Produce` needs a delivery handler.
- `acks=all` costs some latency, which is usually invisible next to the cost of losing an order.

**Red flags:**
- `acks=all` alone, with the broker default `min.insync.replicas=1`.

**Follow-up:** "RF 3, min ISR 2, and two brokers die. What happens to producers?"
**Answer:** Writes fail with a "not enough replicas" error, loudly, by design. Producers should back off and retry; checkout keeps writing to its outbox in the meantime. Consumers can still read from whatever replica is the leader. Kafka is refusing to pretend a single copy is safe.

**Follow-up:** "`ProduceAsync` timed out. Was the message written?"
**Answer:** You can't know: it may have been. That's why you retry with the idempotent producer (which drops a duplicate batch within the producer session) and keep consumers idempotent for whatever slips through.

---

### Q25. What is a rebalance, and why is it a problem?

**Short answer:** Kafka redistributing partitions across a consumer group when a member joins, leaves or is judged dead. Eager rebalancing stops the whole group; cooperative-sticky moves only what must move. The classic outage is the **rebalance loop**, when processing takes longer than `max.poll.interval.ms`.

**Full answer:**

The rebalance loop, step by step: a consumer takes too long between polls → the group evicts it mid-work → rebalance → the work restarts on another member → it takes too long again → forever. Throughput sawtooths, and the logs fill with "partitions revoked" and "partitions assigned".

**The fix is `max.poll.interval.ms` (or faster processing), not `session.timeout.ms`.** Heartbeats run on a background thread and are fine; it's your processing that's too slow. In Confluent.Kafka, `Consume` returns one message at a time, and the poll interval is measured between `Consume` calls, so a single slow handler is enough to trigger it.

```csharp
// shape only
var config = new ConsumerConfig
{
    BootstrapServers = bootstrap,
    GroupId = "shipping",
    PartitionAssignmentStrategy = PartitionAssignmentStrategy.CooperativeSticky,
    GroupInstanceId = Environment.GetEnvironmentVariable("POD_NAME"), // static membership
    MaxPollIntervalMs = 600_000,  // the knob for slow processing
    SessionTimeoutMs = 45_000,
    EnableAutoCommit = false
};
```

Three more tools:
- **Static membership** (`group.instance.id`): a member that restarts within the session timeout gets its partitions back with no rebalance, which is ideal for rolling deploys of a StatefulSet.
- **The newer consumer group protocol** (KIP-848, generally available in Kafka 4.0) moves assignment to the broker and avoids stop-the-world rebalances. Check whether your client version supports it.
- On **Event Hubs**, the `EventProcessorClient` balances partition ownership through Blob Storage, so scaling instances up and down causes similar churn.

**What great candidates add:**
- How they'd diagnose it: grep consumer logs for revoked and assigned; compare offsets 30 seconds apart.
- Each scale event in autoscaling also triggers a rebalance.

**Red flags:**
- Raising `session.timeout.ms` to fix slow processing.

**Follow-up:** "Every rolling deploy causes a group-wide stall. Fix it."
**Answer:** Cooperative-sticky assignment, so only moved partitions pause; static membership with stable pod names (a StatefulSet) and a session timeout longer than a pod restart; and roll one pod at a time. Together these make a deploy almost invisible to the group.

**Follow-up:** "The liveness probe keeps killing busy consumers. What's wrong?"
**Answer:** The probe treats "busy with a long message" as "dead" (the repo's incident K7). Liveness should only check the process is alive. Track processing progress separately and alert on it; don't let Kubernetes restart a pod that's simply working on a slow message, because each restart triggers yet another rebalance.

**Follow-up:** "Throughput sawtooths every few minutes. Walk me through the first five minutes."
**Answer:** Check consumer logs for repeated revoked and assigned events. Measure the handler's p99 time against `max.poll.interval.ms`. Find what got slower (a downstream API, a database lock). Raise the interval as a stopgap, then fix the slow dependency or move slow work out of the consume loop.

---

### Q26. What is log compaction, and when would you use it?

**Short answer:** A Kafka retention policy (`cleanup.policy=compact`) that keeps only the newest value for each key. Use it for **state**, such as current stock levels or the latest price per SKU, so new services can rebuild that state by reading the topic. Don't use it for event streams.

**Full answer:**

QuickCart publishes `inventory.levels.v1`, keyed by SKU and compacted. When Meghna built the new Recommendations service, it read the topic from the beginning and ended up with every SKU's current stock without querying the Inventory database once.

| Policy | Keeps | Good for |
|---|---|---|
| `delete` | Everything newer than the retention period | Events: "order placed" is a fact with a shelf life |
| `compact` | The latest value per key, indefinitely | State: "SKU-42 has 17 in stock" |
| `compact,delete` | Latest per key, but only within retention | State that can expire |

Details that matter:
- Writing a **tombstone** (a null value) marks a key as deleted; the tombstone itself is kept for `delete.retention.ms` so consumers see the delete.
- Compaction isn't instant: the active segment is never compacted, and `min.compaction.lag.ms` holds recent records back.
- Event Hubs supports compaction on some tiers; check yours. Service Bus and RabbitMQ have no equivalent.

**What great candidates add:**
- Tombstones are one of the few ways to erase personal data from Kafka, with caveats (see the follow-up).
- Compacting an event stream destroys the intermediate events, which are the whole point of an event stream.

**Red flags:**
- Turning on compaction for `orders.v1`.

**Follow-up:** "Does a tombstone delete a customer's data immediately?"
**Answer:** No. Older values stay until the cleaner compacts those segments, and copies may exist in mirrors, backups and consumers' own stores. For a GDPR erasure promise you need to account for compaction delay and every copy, or avoid putting personal data in the log at all (store a reference and keep the personal data in a store you can delete from).

**Follow-up:** "A consumer of a compacted topic sees two values for the same key. Is that a bug?"
**Answer:** No. Uncompacted and active segments still hold older values. Consumers must treat the topic as "latest value wins" and apply updates in order.

---

## Consumer tuning

### Q27. What is prefetch, and why is the default dangerous?

**Short answer:** Prefetch is how many unacknowledged messages the broker hands a consumer in advance. RabbitMQ's default is **unlimited**: one consumer hoards the queue while the others starve. On Service Bus, prefetch is a **correctness** risk, because prefetched messages' locks start ticking before your code even sees them.

**Full answer:**

The month QuickCart took over NorthStar, its warehouse queue had 20 consumers and 19 of them were idle. The first one to connect had pulled the whole queue into its own memory (the repo's incident R2). And that memory counted toward the watermark that blocks publishers across the cluster.

| Broker | Default | Risk | Fix |
|---|---|---|---|
| **RabbitMQ** | Unlimited | Starvation and memory pressure | `BasicQosAsync(0, 20, false)`, then tune |
| **Service Bus** | 0 | Prefetched messages' locks expire in the buffer | Keep 0 unless the handler is very fast |
| **Kafka** | Fetches in the background into a local buffer | Memory only (no locks) | Tune fetch sizes for large messages |

```csharp
// RabbitMQ.Client v7 — shape only
await channel.BasicQosAsync(prefetchSize: 0, prefetchCount: 20, global: false);
```

A rule of thumb for RabbitMQ: messages per second you handle × round-trip time in seconds × 2, starting around 20. Then watch `consumer_utilisation`: near 1.0 means saturated (scale out); around 0.3 means starved (prefetch too low).

**What great candidates add:**
- On Service Bus, the safe prefetch is bounded by lock duration divided by handler time.
- Prefetch interacts with fairness: high prefetch plus uneven message cost leaves some consumers overloaded.

**Red flags:**
- "Turn up prefetch for performance" on Service Bus with slow handlers.

**Follow-up:** "Service Bus prefetch 100, a 2-second handler, a 60-second lock. What happens?"
**Answer:** With one handler, the last messages wait around 200 seconds in your buffer. Their locks expire at 60 seconds, so the broker hands them to other workers while they're still sitting in yours. You get duplicate processing, then lock-lost errors when you try to complete them. Prefetch must stay well under (lock duration ÷ handler time) × concurrency, and 0 is usually right.

The same answer in time order:

```mermaid
sequenceDiagram
  participant SB as Service Bus
  participant BUF as Prefetch buffer
  participant H as Handler at 2 s each
  participant W2 as Another worker
  SB->>BUF: 100 messages, and all 100 lock clocks start now
  BUF->>H: Messages 1 to 30 finish inside the 60 s lock
  Note over BUF: Messages 31 to 100 still waiting when their locks expire
  SB->>W2: Redelivers the expired messages
  H->>SB: Complete message 31, two seconds too late
  SB-->>H: MessageLockLost, the other worker has it
```

**Follow-up:** "RabbitMQ `consumer_utilisation` is 0.3. What does it tell you?"
**Answer:** Consumers spend most of their time waiting for messages to arrive, so round trips dominate. Raise prefetch until utilisation climbs. If it's near 1.0 instead, consumers are saturated, and you add more of them.

---

### Q28. How do Service Bus lock renewal and lock-lost errors work?

**Short answer:** The processor renews the message lock in the background until `MaxAutoLockRenewalDuration` (5 minutes by default). If renewal fails or the duration runs out, the lock is lost: the message is redelivered to someone else, and your `Complete` fails with `MessageLockLost`. Your work may then run twice, so it must be idempotent.

**Full answer:**

The lock duration is set on the entity (up to 5 minutes). Renewal is a **client-side** background call, which matters, because a starved client can't renew in time.

```csharp
// shape only
var processor = client.CreateProcessor("invoices", new ServiceBusProcessorOptions
{
    AutoCompleteMessages = false,
    MaxConcurrentCalls = 4,
    PrefetchCount = 0,
    MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(15) // realistic worst case, not p50
});

processor.ProcessErrorAsync += args =>
{
    if (args.Exception is ServiceBusException { Reason: ServiceBusFailureReason.MessageLockLost })
        logger.LogWarning("Lock lost on {Entity}; the message will be redelivered", args.EntityPath);
    else
        logger.LogError(args.Exception, "Service Bus error from {Source}", args.ErrorSource);
    return Task.CompletedTask;
};
```

Newer SDK versions can also tell your handler when its lock is lost, so it can stop early; check the release notes for your version, and always pass the handler's cancellation token into downstream calls.

The invoice-PDF crisis in [Chapter 4](#messaging-service-bus) was this exact problem: renders that took longer than the lock, at a prefetch of 50, so the same invoice was generated three or four times.

**What great candidates add:**
- Lost locks are often a **symptom** of client starvation: CPU-throttled containers, sync-over-async code starving the thread pool, or too much concurrency.
- Don't retry `Complete` after a lost lock; the message belongs to someone else now.

**Red flags:**
- Raising `MaxDeliveryCount` to 100 to "fix" lock-lost errors.

**Follow-up:** "`MaxAutoLockRenewalDuration` is 15 minutes, yet locks are lost after 2. Why?"
**Answer:** Renewal never happened in time. The usual causes: the container is CPU-throttled, the thread pool is starved by blocking calls, the AMQP connection dropped, or there's simply too much concurrency for the pod's resources. Check container CPU limits and throttling metrics, look for `.Result` and `.Wait()` calls, and lower `MaxConcurrentCalls`.

**Follow-up:** "The work takes 45 minutes. Renew the lock for 45 minutes?"
**Answer:** It can work, but it's fragile: any hiccup in 45 minutes of renewals causes a duplicate run. Better: treat the message as a **trigger**, not a container for the work. Record "job started" in your database, complete the message quickly, run the long job in an orchestrator (Durable Functions or a Container Apps job), and publish a "job finished" message at the end.

---

### Q29. How do Service Bus sessions work, and how do they affect concurrency?

**Short answer:** Messages with the same `SessionId` form an ordered stream, and only one receiver can hold a session at a time, which gives you FIFO per session. Concurrency is therefore capped by the number of **active sessions**, not by messages or pods.

**Full answer:**

QuickCart uses `SessionId = OrderId` on the `order-lifecycle` queue, so each order's events are processed in order while different orders run in parallel.

```csharp
// shape only
var processor = client.CreateSessionProcessor("order-lifecycle",
    new ServiceBusSessionProcessorOptions
    {
        AutoCompleteMessages = false,
        MaxConcurrentSessions = 16,
        MaxConcurrentCallsPerSession = 1,          // keep per-order order
        SessionIdleTimeout = TimeSpan.FromSeconds(5)
    });
```

| Knob | What it does | Watch out |
|---|---|---|
| `RequiresSession` | Turns sessions on for the entity | Set at creation; can't be changed later |
| `MaxConcurrentSessions` | Sessions one processor holds at once | Multiplied by pods = your real concurrency, if sessions exist |
| `MaxConcurrentCallsPerSession` | Parallelism inside a session | Anything above 1 breaks the ordering you wanted |
| `SessionIdleTimeout` | How long to hold a quiet session | Too long, and idle sessions hog capacity |
| Session state | A small per-session blob stored at the broker | Good for "which step are we on" |

Compare: Kafka gets per-key order with parallelism capped only by partitions; RabbitMQ uses single active consumer or a consistent-hash exchange.

**What great candidates add:**
- Choose the session key carefully: too coarse (per customer) creates hot sessions; per order is usually right.
- Sessions make queue-depth autoscaling misleading: more pods don't help without more active sessions.

**Red flags:**
- Turning sessions on everywhere "for safety".

**Follow-up:** "Forty pods, a growing backlog, idle CPU, sessions on. Diagnose it."
**Answer:** Only a handful of sessions have messages, say eight busy orders, so at most eight handlers can work no matter how many pods there are (the repo's incident A3). Long idle timeouts make it worse by holding quiet sessions. Options: a finer session key, a separate queue without sessions for messages that don't need ordering, and shorter idle timeouts.

Drawn out, with eight busy orders:

```mermaid
flowchart LR
  subgraph SESS["8 sessions with messages"]
    s1["Session QC-20417<br/>its events in order"]
    s8["7 more busy orders"]
  end
  subgraph PODS["40 pods"]
    busy["8 pods<br/>one session each"]
    idle["32 pods<br/>no session to take"]
  end
  s1 -->|"one receiver at a time"| busy
  s8 -->|"one receiver at a time"| busy
```

**Follow-up:** "Can you turn on sessions for an existing queue?"
**Answer:** No; it's fixed at creation. Create a new session-enabled queue, point producers at it, drain the old one, and cut consumers over.

**Follow-up:** "What would you use session state for?"
**Answer:** Small per-session progress, such as the last applied sequence number or the current step of an order workflow. One use is re-sequencing: if message 5 arrives before 4, defer 5, record its sequence number in session state, and fetch it once 4 has been processed.

---

### Q30. How do you scale consumers, and what limits you?

**Short answer:** Scale on backlog (queue depth or lag), never on CPU. The ceilings are the partition count on Kafka and Event Hubs, the number of active sessions on Service Bus, and, almost always, a downstream dependency such as the database or a payment API.

**Full answer:**

| Limit | Where it bites | What to do |
|---|---|---|
| **Partitions** | Kafka, Event Hubs | Plan partition counts before peak; get more out of each consumer |
| **Active sessions** | Service Bus with sessions | Finer session keys; drop sessions where order doesn't matter |
| **Downstream capacity** | Every broker | Cap concurrency from the dependency's budget |
| **Rebalance churn** | Kafka, Event Hubs processors | Scale in bigger steps, cooperative assignment |

**The maths QuickCart got wrong on its first Black Friday:** 60 pods × `MaxConcurrentCalls` of 16 = 960 concurrent handlers, each wanting a database connection. Azure SQL ran out of workers, everything slowed, and lag got worse as the autoscaler added even more pods.

```text
max replicas ≤ downstream concurrency budget ÷ concurrency per replica
```

**What great candidates add:**
- A queue exists to protect the slow dependency (load levelling). Scaling consumers without limits removes that protection.
- I/O-bound consumers can be stuck with near-zero CPU while the backlog grows, which is why CPU-based scaling fails here.

**Red flags:**
- A CPU-based autoscaler on a consumer that waits on I/O.

**Follow-up:** "The autoscaler went to 80 pods and the database fell over. How do you prevent it?"
**Answer:** Derive the maximum replica count from the database's connection and worker budget, set per-pod concurrency deliberately, and use bulkheads so one consumer can't take every connection. Let the queue absorb the spike; that's its job.

**Follow-up:** "Kafka has 12 partitions and you need three times the throughput on Black Friday."
**Answer:** Two moves. First, raise per-consumer throughput: batch database writes, and run a key-ordered worker pool inside each consumer (different keys in parallel, same key in sequence). Second, plan more partitions **before** the event, during a quiet period, because adding them remaps keys. Don't change partition counts in the middle of the peak.

---

### Q31. What is backpressure, and how does each broker handle it?

**Short answer:** It's the system telling producers to slow down. On Kafka, the producer's buffer fills and sends block or fail, while the broker just stores more. RabbitMQ's memory or disk alarm blocks **every** publisher in the cluster. Service Bus rejects sends at the size quota and throttles with "server busy" errors.

**Full answer:**

| Broker | Backpressure looks like | Mitigation |
|---|---|---|
| **Kafka / Event Hubs** | Producer buffer full, send errors; on Event Hubs, throttled requests at the capacity limit | Size buffers, scale throughput or processing units, keep producers async |
| **RabbitMQ** | Publishers blocked cluster-wide | `x-max-length` plus `x-overflow: reject-publish` on every queue |
| **Service Bus** | Quota exceeded; "server busy" throttling | Retry with backoff; more messaging units on Premium; spread load |

The Azure SDKs already retry transient failures with backoff; tune them rather than wrapping them in your own loops:

```csharp
// shape only
var client = new ServiceBusClient(fqdn, credential, new ServiceBusClientOptions
{
    RetryOptions = new ServiceBusRetryOptions
    {
        Mode = ServiceBusRetryMode.Exponential,
        MaxRetries = 5,
        Delay = TimeSpan.FromMilliseconds(500),
        MaxDelay = TimeSpan.FromSeconds(30),
        TryTimeout = TimeSpan.FromSeconds(30)
    }
});
```

On the producer side: bounded buffers, shedding low-value events first (analytics before orders), and returning `429` with `Retry-After` to your own callers. The **outbox** is a natural backpressure absorber, because the database is the buffer.

**What great candidates add:**
- RabbitMQ's `reject-publish` turns a cluster-wide outage into one queue's problem.

**Red flags:**
- Unbounded in-memory retry lists in producers, which turn a broker slowdown into an out-of-memory crash.

**Follow-up:** "RabbitMQ publishers are blocked and checkout is down. What do you do in the first ten minutes?"
**Answer:** Confirm it's an alarm (blocked connections, memory or disk). Find the queue holding the memory with `rabbitmqctl list_queues name messages memory`. Scale that queue's consumers, because that's the real fix. If needed, raise the watermark temporarily to buy headroom, with a reminder to revert it. Afterwards, bound every queue with `x-max-length` and `reject-publish`.

**Follow-up:** "Service Bus Premium is throttling at peak. Options?"
**Answer:** Check namespace CPU and memory metrics. Add messaging units (Premium can scale them, including automatically; check the current options). Batch your sends, spread traffic across entities, and consider a partitioned namespace. On Standard, there's no tuning: throttling is shared capacity, and the fix is Premium.

---

## Failure handling

### Q32. How do you handle a poison message?

**Short answer:** Classify the failure. Transient failures get retried with backoff, first in-process, then as a delayed retry. Permanent failures are dead-lettered **immediately** with a reason. Never requeue forever.

**Full answer:**

On QuickCart's third Black Friday, one malformed message on a NorthStar queue was rejected with `requeue: true` and redelivered instantly, thousands of times a second, pinning the consumer's CPU at 100% (the repo's incident R3). Across the hall, one bad record wedged partition 7 of a Kafka topic, so every order behind it waited (incident K6).

| Tier | What it catches | Service Bus | RabbitMQ | Kafka |
|---|---|---|---|---|
| **1 · In-process retry** | Blips lasting milliseconds | Polly around the call | Same | Same |
| **2 · Delayed retry** | Outages lasting minutes | `ScheduleMessageAsync` | TTL "wait" queue plus dead-letter exchange | Retry topics with delays |
| **3 · Dead-letter** | Permanent failures | Built-in DLQ with a reason | Dead-letter exchange; `x-death` | A DLQ topic with headers |

| Failure | Transient or permanent? |
|---|---|
| Timeout, 503, `ServerBusy`, deadlock | Transient: retry |
| JSON that won't deserialise, schema version unknown | Permanent: dead-letter now |
| Card declined, order not found | Permanent business outcome: handle it, don't retry |

```csharp
// shape only — tier 2 delayed retry on Service Bus
catch (Exception ex) when (IsTransient(ex))
{
    var attempt = args.Message.ApplicationProperties.TryGetValue("attempt", out var a) ? (int)a + 1 : 1;
    if (attempt > 5)
    {
        await args.DeadLetterMessageAsync(args.Message, "RetriesExhausted", ex.Message);
        return;
    }
    var retry = new ServiceBusMessage(args.Message)
    {
        MessageId = $"{args.Message.MessageId}:retry:{attempt}" // new ID: see the follow-up
    };
    retry.ApplicationProperties["attempt"] = attempt;
    await retrySender.ScheduleMessageAsync(retry,
        DateTimeOffset.UtcNow.AddSeconds(5 * Math.Pow(2, attempt)), args.CancellationToken);
    await args.CompleteMessageAsync(args.Message);
}
catch (Exception ex)
{
    await args.DeadLetterMessageAsync(args.Message, "PermanentFailure", ex.Message);
}
```

**What great candidates add:**
- Sometimes it isn't the message that's poisoned, it's the dependency. If every message fails, it's an outage, not poison (see the follow-up).
- The total retry time should fit the business promise for that flow.

**Red flags:**
- `requeue: true` with no limit.
- Catching every exception and abandoning.

**Follow-up:** "Why does the scheduled retry get a new `MessageId`?"
**Answer:** If duplicate detection is on, a copy with the original `MessageId` sent inside the window is silently dropped, so the retry would vanish. Give the copy a derived ID, and make consumers deduplicate on a business key carried in the message (such as `QC-20417:PaymentRequested`), not only on the broker's `MessageId`.

**Follow-up:** "PayGate is down for 20 minutes and every payment message fails. Is that poison?"
**Answer:** No, it's a dependency outage. A circuit breaker should open and **pause consumption** (stop the processor, or stop polling) instead of burning through retries and flooding the DLQ. Resume when a half-open probe succeeds. Messages wait safely in the queue meanwhile.

**Follow-up:** "A Kafka record fails permanently and blocks partition 7. What are your options?"
**Answer:** Capture it first (read the exact offset with headers). Then write it to a DLQ topic with the original topic, partition, offset and error, commit past it, and move on. If per-key order matters, also park that key so later records for the same order follow it to the retry path. Never skip a record silently.

---

### Q33. How do you replay a dead-letter queue safely?

**Short answer:** Diagnose and fix the cause first. Replay a small sample, then replay in controlled batches through the normal path, with idempotent consumers and a business check that the work is still valid. Record what you replayed and who approved it.

**Full answer:**

The algorithm in plain English:
1. **Group** dead-lettered messages by reason and by time.
2. **Fix** the cause and deploy the fix.
3. **Re-validate**: is this work still wanted? An order may have been cancelled since.
4. **Replay a sample** of 10 and check the outcomes end to end.
5. **Replay the rest in batches** at a controlled rate, watching errors and downstream load.
6. **Archive** what can't be processed, with a business decision about those customers.
7. **Write it down**: what, when, why, who approved.

| Broker | Replay mechanism |
|---|---|
| **Service Bus** | Receive from `<entity>/$deadletterqueue`, send a copy to the original entity, complete the DLQ message; Service Bus Explorer in the portal for small cases |
| **RabbitMQ** | Shovel from the dead-letter queue back to the work exchange; read `x-death` to route correctly |
| **Kafka** | Re-publish from the DLQ topic to a retry topic, or reset a consumer group's offsets to a timestamp |

```csharp
// shape only — controlled DLQ replay
var dlq = client.CreateReceiver("orders", new ServiceBusReceiverOptions
{
    SubQueue = SubQueue.DeadLetter
});
var sender = client.CreateSender("orders");

while (replayed < limit)
{
    var batch = await dlq.ReceiveMessagesAsync(maxMessages: 20, TimeSpan.FromSeconds(5));
    if (batch.Count == 0) break;
    foreach (var m in batch)
    {
        if (m.DeadLetterReason != reasonToReplay) { await dlq.AbandonMessageAsync(m); continue; }
        var copy = new ServiceBusMessage(m) { MessageId = $"{m.MessageId}:replay:{runId}" };
        copy.ApplicationProperties["replayRun"] = runId;
        await sender.SendMessageAsync(copy);
        await dlq.CompleteMessageAsync(m);
        replayed++;
    }
    await Task.Delay(TimeSpan.FromSeconds(1)); // keep downstream comfortable
}
```

**What great candidates add:**
- Consumers deduplicate on a business key, so a fresh broker `MessageId` on the replay is safe.
- Replay goes through the normal path and normal checks, never a side door into the database.

**Red flags:**
- An automatic job that replays everything on a timer.
- Replaying before fixing the cause.

**Follow-up:** "The replay re-sends 10,000 payment requests from last week. What could go wrong?"
**Answer:** Charging for orders that were cancelled in the meantime, at prices that have changed, after the customer was told it failed. The consumer must re-check the order's current state before charging, PayGate must receive an idempotency key, and the business must sign off on replaying money movements.

**Follow-up:** "How do you replay yesterday's events on Kafka?"
**Answer:** For an existing group, stop every member, reset its offsets with `kafka-consumer-groups.sh --reset-offsets --to-datetime ... --execute`, and restart; consumers must be idempotent. Often safer: start a **new** consumer group that rebuilds a fresh read model alongside the old one, compare them, then switch.

---

## Architecture choices

### Q34. Compare fan-out on Kafka, RabbitMQ and Service Bus.

**Short answer:** Kafka stores one copy of each message, and each consumer group reads it independently, so an extra consumer is almost free. RabbitMQ and Service Bus copy each message into every bound queue or subscription, so each new consumer adds storage and broker work.

**Full answer:**

| | Kafka / Event Hubs | RabbitMQ | Service Bus topics |
|---|---|---|---|
| **Storage per extra consumer** | None | A full copy | An independent copy per subscription |
| **Cost of the eleventh consumer** | Another sequential read | More memory, disk and throughput | More operations (Standard) or capacity (Premium) |
| **Replay** | Yes | Streams only | No |
| **Filtering** | In the consumer | At the broker (routing keys, headers) | At the broker (SQL and correlation filters) |
| **Slow consumer affects others?** | No | Only through cluster-wide memory alarms | Through the topic's size quota (see the follow-up) |

On Service Bus Standard, count **operations**, not messages: one message through a topic with three subscriptions, completed by each, is 1 send + 3 deliveries + 3 completions = **7 operations**.

The difference in one picture:

```mermaid
flowchart LR
  subgraph LOG["Kafka or Event Hubs"]
    kp["Producer"] --> kl[("One copy in the log")]
    kl --> kg1["Group A<br/>its own offset"]
    kl --> kg2["Group B<br/>its own offset"]
    kl --> kg3["Group C<br/>its own offset"]
  end
  subgraph COPY["Service Bus topic or RabbitMQ"]
    sp["Producer"] --> st{"Topic or exchange"}
    st --> c1["Copy for A"]
    st --> c2["Copy for B"]
    st --> c3["Copy for C"]
  end
```

**What great candidates add:**
- Broker-side filtering saves consumer bandwidth; consumer-side filtering on Kafka means every group reads everything.
- Event Grid is yet another fan-out model: push delivery to many handlers.

**Red flags:**
- Thinks Kafka copies messages for each consumer group.

**Follow-up:** "Twenty services want `OrderPlaced`. Service Bus topic or Kafka?"
**Answer:** Twenty subscriptions work on Service Bus, and broker filters help, but cost and quota grow with each one. If many of those services are observers (analytics, search indexing, recommendations) that would also like replay, publish to Event Hubs or Kafka for them and keep Service Bus for the few command-like reactions that need DLQs and sessions. That's QuickCart's hybrid from [Chapter 7](#messaging-choosing).

**Follow-up:** "One subscriber has been down for a day. Does it affect the others?"
**Answer:** Their processing is independent, but the dead subscription's backlog counts against the topic's size quota (check the current docs). If it fills, sends to the topic start failing, so one abandoned subscriber can stop publishing for everyone. Alert on per-subscription backlog, set message TTLs, and use auto-delete-on-idle for subscriptions that may be abandoned.

---

### Q35. When would you choose Service Bus over Kafka or Event Hubs?

**Short answer:** Service Bus for business workflows on Azure: commands, sessions, scheduling, per-message TTL, built-in DLQ, transactions and broker-side filters, at moderate throughput, with no brokers to run. Kafka or Event Hubs for high-throughput streams, wide fan-out and replay. Many platforms rightly use both.

**Full answer:**

| QuickCart workload | Choice | Why |
|---|---|---|
| Payment commands | **Service Bus queue** | Duplicate detection, DLQ, sessions, transactions; correctness over volume |
| Order lifecycle events to a few services | **Service Bus topic** | Filters, DLQ per subscription |
| Clickstream, search events | **Event Hubs** | Volume, partitions, replay, Capture |
| Change data capture from databases | **Kafka or Event Hubs** | Logs fit CDC naturally |
| NorthStar warehouse routing | **RabbitMQ today, Service Bus later** | Rich routing; migrated in [Chapter 10](#messaging-schemas) |

The disqualifier, stated first: if anyone says "we might want to reprocess these events later", Service Bus alone is out, because completed messages are deleted.

Kafka on Azure has three shapes:

| Option | Strengths | Trade-offs |
|---|---|---|
| **Event Hubs Kafka endpoint** | No brokers to run, Entra ID, Azure-native | Not every Kafka feature or admin API is supported (check compatibility) |
| **Confluent Cloud** (Azure Native ISV service) | The full Kafka ecosystem: schema registry, connectors, stream processing | Higher cost |
| **Self-hosted on AKS** (e.g. Strimzi) | Full control | Roughly half to one engineer's time to run well |

**What great candidates add:**
- People cost: a serious self-hosted Kafka cluster needs real engineering time, which often outweighs infrastructure cost.
- The choice is per workload, not per company.

**Red flags:**
- "Kafka is always better", or "we're on Azure, so everything goes on Service Bus".

**Follow-up:** "The team wants Kafka for payment commands, for 'consistency' with the rest of the platform. Do you push back?"
**Answer:** Yes. On Kafka they'd rebuild per-message acknowledgement, delayed retry, scheduling and a DLQ by hand, and one poison payment would block a partition. Use Service Bus for the commands and stream the resulting events (`PaymentCaptured`) to Kafka or Event Hubs for everyone who wants to observe them.

**Follow-up:** "Event Hubs Kafka endpoint, Confluent Cloud or self-hosted?"
**Answer:** Event Hubs if the team uses plain producers and consumers and wants zero operations. Confluent if they need the wider ecosystem (managed schema registry, connectors, stream processing). Self-hosted only when there's a hard requirement such as a feature or version, and a team that has budgeted for running it.

---

### Q36. How do you evolve message schemas without breaking consumers?

**Short answer:** Only make additive, optional changes; never rename, remove or repurpose a field in place. Carry an explicit version, use a schema registry where one exists, and run breaking changes as parallel v1 and v2 streams.

**Full answer:**

In year 4 a QuickCart producer renamed `totalAmount` to `orderTotal` at 2 AM, and 14 consumers broke ([Chapter 10](#messaging-schemas)).

| Change | Safe? |
|---|---|
| Add an optional field with a default | Yes |
| Add a required field | No: old messages don't have it |
| Remove an optional field | Only after confirming nobody reads it |
| Rename a field | No: it's a removal plus an addition |
| Widen a type (int to long) | Usually |
| **Change a field's meaning** | **Never**: no tool detects it, and everything breaks quietly |

Compatibility modes in plain English: **backward** means new consumers can read old messages; **forward** means old consumers can read new messages; **full** means both.

Enforcement by broker:
- **Kafka / Event Hubs:** a schema registry (Confluent Schema Registry, or the Event Hubs schema registry) rejects incompatible schemas at publish time rather than at 3 AM in a consumer.
- **Service Bus / RabbitMQ:** put a version in an application property or header, not just the body, so a consumer can decide what to do before deserialising.

```csharp
// shape only — tolerant, version-aware consumer
var version = args.Message.ApplicationProperties.TryGetValue("schemaVersion", out var v) ? (int)v : 1;
var evt = version switch
{
    1 => Upcast(args.Message.Body.ToObjectFromJson<OrderPlacedV1>()),
    2 => args.Message.Body.ToObjectFromJson<OrderPlacedV2>(),
    _ => throw new UnsupportedSchemaVersionException(version)  // dead-letter it, don't crash-loop
};
```

`System.Text.Json` ignores unknown properties by default, which makes consumers tolerant readers; don't switch that off on consumers.

**What great candidates add:**
- On a stream, retention is a compatibility promise: a consumer deployed today may read a message written months ago.
- Consumer-driven contract tests in CI catch breaking changes before they ship.

**Red flags:**
- "We'll coordinate a big-bang deploy of all producers and consumers."

**Follow-up:** "How do you remove a field safely?"
**Answer:** Mark it deprecated. Find every reader (contract tests, registry lineage, or telemetry on field use). Remove the reads, then stop writing the field, and on a stream wait out the retention period before relying on its absence.

**Follow-up:** "A consumer receives a schema version it doesn't know. What should happen?"
**Answer:** Dead-letter it with a clear reason such as `UnsupportedSchemaVersion` and alert. Never crash-loop, and never guess at the meaning. Usually it means a producer deployed before its consumers were ready.

---

### Q37. How would you migrate from RabbitMQ to Service Bus or Kafka?

**Short answer:** Migrate producers and consumers, never the messages themselves. Prepare (idempotent consumers, topology as code, a feature map), bridge and shadow, cut over one message type at a time behind feature flags, then retire. Every step must roll back in minutes.

**Full answer:**

QuickCart's migration of NorthStar from RabbitMQ to Service Bus ([Chapter 10](#messaging-schemas)) started with a feature map, because that's where the real work hides:

| RabbitMQ feature | Service Bus equivalent |
|---|---|
| Topic exchange with routing keys | Topic plus SQL filters on application properties |
| Headers exchange | Correlation filters |
| Fanout exchange | Topic with unfiltered subscriptions |
| Dead-letter exchange, `x-death` | Built-in DLQ with `DeadLetterReason` |
| TTL retry queue | `ScheduleMessageAsync` |
| Priority queues | Separate queues per priority |
| Consistent-hash exchange | Sessions |
| Publisher confirms | Awaited `SendMessageAsync` |
| Quorum queues | Premium with availability zones |

Moving to **Kafka** instead, the biggest job is routing: Kafka has none, so every binding becomes a topic design decision or consumer-side filtering.

```mermaid
flowchart TB
  P["1 · Prepare<br/>idempotent consumers, topology as code, feature map"]
  B["2 · Bridge<br/>copy, never move, Rabbit to Service Bus"]
  S["3 · Shadow<br/>new consumers compute but don't write; compare"]
  C["4 · Cut over per message type<br/>5% then 50% then 100%, behind flags"]
  R["5 · Retire<br/>drain to zero, read-only for 30 days, delete"]
  P --> B --> S --> C --> R
```

**What great candidates add:**
- Least critical message types first; watch a full business cycle between steps.
- Idempotent consumers are a **prerequisite**, because the bridge will create duplicates.

**Red flags:**
- "We'll copy the queues across over a weekend."

**Follow-up:** "The bridge crashes halfway through copying. What happens?"
**Answer:** It restarts from the last message it acknowledged on RabbitMQ, so some messages are copied twice. The bridge must acknowledge RabbitMQ only **after** Service Bus confirms the send; then deterministic `MessageId`s, duplicate detection and idempotent consumers absorb the repeats.

**Follow-up:** "One message type relies on RabbitMQ priority queues. Service Bus has none. What do you do?"
**Answer:** Split into a high-priority and a normal queue and give the high-priority queue more consumers, or have one processor always check the high queue first. Then load-test it, because "priority" on paper often turns out to mean "starvation" for the normal queue.

---

## Operations and platform

### Q38. What metrics would you alert on?

**Short answer:** On every broker: dead-letter depth above zero, and lag or the age of the oldest message measured against the business promise. Then broker health: Kafka under-replicated and offline partitions; RabbitMQ blocked connections and memory alarms; Service Bus throttling, server errors and namespace CPU and memory on Premium.

**Full answer:**

| Broker | Page on | Ticket on |
|---|---|---|
| **All** | DLQ depth > 0 on critical flows; time-to-drain beyond the promise | Slowly rising lag |
| **Kafka** | `OfflinePartitionsCount > 0`; `ActiveControllerCount != 1` | `UnderReplicatedPartitions > 0` for 5 minutes; disk > 85% |
| **RabbitMQ** | Blocked connections > 0 | Memory above 70% of the watermark; `messages_ready` high for 10 minutes |
| **Service Bus** | `ServerErrors` sustained; `ThrottledRequests` at peak | `NamespaceCpuUsage` > 70% (Premium); `ActiveMessages` rising |
| **Event Hubs** | `ThrottledRequests` sustained | Consumer lag from checkpoints rising |

```bash
# shape only — alert when any Service Bus entity has dead-lettered messages
az monitor metrics alert create \
  --name "sb-dlq-not-empty" \
  --resource-group rg-quickcart-messaging \
  --scopes "$SB_NAMESPACE_ID" \
  --condition "max DeadletteredMessages > 0 where EntityName includes *" \
  --window-size 5m --evaluation-frequency 5m \
  --action "$ACTION_GROUP_ID"
```

The principles that matter more than any single metric:
1. Alert on **trend and time-to-drain**, not raw levels.
2. Monitor the **outcome**: orders placed versus shipment requests created, per ten minutes.
3. Every page links to a **runbook**.
4. Every DLQ has a **named owner**.

**What great candidates add:**
- Client-side metrics (handler duration, settle outcomes) matter as much as broker metrics on a managed service.

**Red flags:**
- Alerting on consumer CPU, or on a raw lag number with no time context.

**Follow-up:** "All broker metrics look healthy, but orders aren't shipping. Which alert was missing?"
**Answer:** An outcome alert: the ratio of orders placed to shipment requests created over ten minutes. Plus per-subscription DLQ depth and consumer-side error rates in Application Insights. Broker health says nothing about whether the business flow works.

**Follow-up:** "How do you avoid alert fatigue?"
**Answer:** Only page on conditions that hurt customers, are sustained, and have a clear action and runbook. Send everything else to a ticket queue. Use SLO burn-rate alerts rather than static thresholds, and review every page in a weekly ops meeting: delete or fix any alert nobody acted on.

---

### Q39. What do you gain and lose with Dapr pub/sub?

**Short answer:** You gain one API across brokers and languages, a broker swap through YAML, dead-letter topics, declarative retries and an outbox. You lose the features you probably chose your broker for: Kafka offset control and replay, Service Bus sessions and scheduling, and RabbitMQ's richer routing. You also run a sidecar and inherit the CloudEvents envelope.

**Full answer:**

| You chose | For | Under Dapr pub/sub |
|---|---|---|
| Kafka | Throughput and fan-out | Kept |
| Kafka | Replay and offset control | Gone: Dapr owns the consumer offsets |
| Service Bus | Sessions and scheduling | Not part of the generic API; some components expose partial options through metadata (check and test) |
| RabbitMQ | Routing and priority | Flattened |

A subscriber tells Dapr what to do with each message through its response:

```csharp
// Dapr.AspNetCore — shape only; check how your Dapr version routes DROP vs dead-letter topics
app.MapPost("/orders", [Topic("pubsub", "orders", DeadLetterTopic = "orders-dead")]
async (OrderPlaced order, OrderHandler handler) =>
{
    var result = await handler.HandleAsync(order);
    return result switch
    {
        HandleResult.Ok        => Results.Ok(),                         // SUCCESS
        HandleResult.Transient => Results.Json(new { status = "RETRY" }),
        _                      => Results.Json(new { status = "DROP" })
    };
});
```

Dapr is built into Azure Container Apps, and there's a Dapr extension for AKS. [Chapter 9](#messaging-dapr-keda) covers QuickCart's adoption, including the day the CloudEvents envelope broke a legacy consumer.

**What great candidates add:**
- The rule: Dapr fits when you chose your broker for reasons it preserves, not for reasons it hides.
- The tell that it's costing more than it saves: you're reaching past Dapr to native broker clients.
- For .NET-only shops, a library such as MassTransit or Wolverine is an alternative (check licences, which have changed).

**Red flags:**
- "Dapr makes the broker choice irrelevant."

**Follow-up:** "Dapr publishes to a topic that a legacy non-Dapr service also reads, and the legacy service breaks. Why?"
**Answer:** Dapr wraps the payload in a CloudEvents envelope by default, so the legacy consumer sees an unfamiliar JSON shape. Publish with the raw payload option for that topic (and subscribe raw where needed), or update the consumer to unwrap the envelope.

**Follow-up:** "Can you use the CloudEvents `id` as your idempotency key?"
**Answer:** No. It's generated on each publish, so when your application retries a publish, the duplicate gets a new ID. Carry your own deterministic key inside the payload.

**Follow-up:** "You're on Kafka through Dapr and need to replay from yesterday."
**Answer:** You'd have to stop the sidecars and reset the Dapr consumer group's offsets out-of-band, which is exactly reaching past the abstraction. For a service that needs replay regularly, consume Kafka directly.

---

### Q40. How does KEDA scale message consumers, and what are its limits?

**Short answer:** KEDA watches the broker (queue length, lag) and scales a deployment between zero and a maximum; Azure Container Apps scale rules use KEDA underneath. The limits: partitions and sessions cap useful replicas, scaling from zero has a cold start, metrics are polled, downstream capacity is finite, and the scaler itself needs secure access to the broker.

**Full answer:**

How it works: KEDA polls the trigger (every 30 seconds by default), activates the deployment from zero when there's work, and feeds a metric to the Horizontal Pod Autoscaler, which handles scaling from one to many. After the work stops, it waits for the cooldown period (300 seconds by default) before scaling back to zero.

The same lifecycle as states:

```mermaid
stateDiagram-v2
  state "Zero replicas" as Zero
  state "One replica" as One
  state "Many replicas" as Many
  [*] --> Zero
  Zero --> One: a poll finds work, KEDA activates
  One --> Many: HPA scales on backlog per replica
  Many --> One: backlog drains
  One --> Zero: no work for the cooldown period
  note right of Many
    Capped at maxReplicaCount, and useful
    only up to partitions or active sessions
  end note
```

| Trigger | Scales on | Built-in limit |
|---|---|---|
| `azure-servicebus` | Messages per replica | Doesn't know about sessions: extra replicas may idle |
| `kafka` | Lag per replica | By default won't exceed the partition count |
| `azure-eventhub` | Unprocessed events (from checkpoints) | Partition count; needs a checkpoint store |
| `rabbitmq` | Queue length or message rate | Downstream capacity |
| `cron` | A schedule | Use it to pre-warm before known peaks |

```yaml
# AKS with KEDA — shape only
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: shipping-consumer
spec:
  scaleTargetRef:
    name: shipping-consumer
  minReplicaCount: 1
  maxReplicaCount: 40            # from the downstream budget, not from hope
  pollingInterval: 15
  cooldownPeriod: 300
  triggers:
    - type: azure-servicebus
      metadata:
        namespace: quickcart-prod
        queueName: shipping-requests
        messageCount: "50"        # target backlog per replica
      authenticationRef:
        name: servicebus-workload-identity
---
apiVersion: keda.sh/v1alpha1
kind: TriggerAuthentication
metadata:
  name: servicebus-workload-identity
spec:
  podIdentity:
    provider: azure-workload
```

```bash
# Azure Container Apps — shape only; check your CLI supports identity-based scale rules
az containerapp update -n shipping-consumer -g rg-quickcart \
  --min-replicas 0 --max-replicas 40 \
  --scale-rule-name sb-backlog --scale-rule-type azure-servicebus \
  --scale-rule-metadata "namespace=quickcart-prod" "queueName=shipping-requests" "messageCount=50" \
  --scale-rule-identity "$UAMI_RESOURCE_ID"
```

On QuickCart's fourth Black Friday, reactive scaling alone was too slow for the 8 PM spike, so the platform team added a `cron` trigger that pre-warms consumers at 7:30 PM.

**What great candidates add:**
- **Graceful shutdown**: scaling in sends SIGTERM; stop receiving, finish or abandon in-flight messages within the grace period, then exit.
- Scale-to-zero is a cost-versus-latency decision per consumer.

**Red flags:**
- CPU-based autoscaling for consumers.
- A `maxReplicaCount` of 1,000 with no thought for the database.

**Follow-up:** "KEDA scaled the Kafka consumer to 30 pods, but the topic has 12 partitions."
**Answer:** By default the Kafka scaler won't go past the partition count, precisely because the extra pods would sit idle. If someone overrode that, 18 pods are doing nothing, and every scale step triggers a rebalance. Scale in bigger steps and use cooperative assignment.

**Follow-up:** "Scale-in killed pods mid-message, and customers got duplicate emails. Fix it."
**Answer:** Handle shutdown properly: on SIGTERM, stop the processor from receiving new messages, let in-flight ones finish within `terminationGracePeriodSeconds`, then exit. Anything not completed is redelivered, which is fine as long as sending the email is idempotent (record "receipt sent for QC-20417" before or atomically with sending).

**Follow-up:** "Scaling from zero takes about 45 seconds. Is that acceptable?"
**Answer:** It depends on the flow. For marketing emails, yes. For payments, no: keep at least one replica (two, across zones), because the first customer after a quiet period shouldn't wait 45 seconds to be charged. Decide per consumer, and write the decision down.

---

## Rapid-fire round

| # | Question | One-line answer |
|---|---|---|
| 1 | The Kafka setting that fixes a rebalance loop? | `max.poll.interval.ms` (or faster processing), not `session.timeout.ms` |
| 2 | `min.insync.replicas` with a replication factor of 3? | 2 |
| 3 | The longest Service Bus lock duration? | 5 minutes; renew it for longer work |
| 4 | Safe default `PrefetchCount` on Service Bus? | 0 |
| 5 | Can you enable duplicate detection on an existing queue? | No, only when you create it |
| 6 | What limits concurrency with Service Bus sessions? | The number of active sessions |
| 7 | The RabbitMQ setting that stops one deep queue blocking everyone? | `x-max-length` with `x-overflow: reject-publish` |
| 8 | Compacted topic: events or state? | State |
| 9 | KEDA's default polling interval? | 30 seconds |
| 10 | Is Dapr's CloudEvents `id` a good idempotency key? | No, it changes on every publish |

## Sources

- Microsoft Learn: Service Bus transactions and send-via; duplicate detection; message sessions; message locks and settlement; dead-letter queues; Premium messaging units; Service Bus metrics in Azure Monitor.
- Microsoft Learn: Event Hubs for Apache Kafka; Event Hubs features, consumer groups and checkpointing; Azure Container Apps scale rules.
- Apache Kafka documentation: producer and consumer configuration, transactions, log compaction, KIP-848 (the new consumer rebalance protocol), KIP-932 (share groups).
- Confluent documentation: Confluent.Kafka for .NET and librdkafka configuration.
- RabbitMQ documentation: consumer prefetch, publisher confirms, quorum queues, memory and disk alarms, queue length limits, dead-letter exchanges.
- Dapr documentation: pub/sub, dead-letter topics, CloudEvents and raw payloads, resiliency, outbox.
- KEDA documentation: scalers for Azure Service Bus, Kafka, Azure Event Hubs, RabbitMQ and cron.
- Chris Richardson, microservices.io: the transactional outbox and idempotent consumer patterns.
- Martin Kleppmann, *Designing Data-Intensive Applications*.
- The original Messaging Systems interview questions and production incidents this bank expands.

**Next:** [Part 3 · Principal and system design (Q41–Q58)](#messaging-interview-principal)
