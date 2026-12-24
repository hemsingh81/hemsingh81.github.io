---
title: Interview bank · Intermediate and production
track: Messaging
date: 2026-12-01
summary: Twenty-two messaging interview questions from production work (Q19–Q40) on exactly-once, ordering, the outbox, Kafka durability, prefetch, locks, sessions, scaling, poison messages, DLQ replay, schemas, migration, alerting, Dapr and KEDA, each with follow-ups.
---

The lift doesn't come, so you press the button again, and harder. No lift has ever come faster. Production systems have buttons like that too.

After these 22 questions, you can say what really broke, which setting did it, and which quick repair changes nothing.

## Learning objectives

After reading this page, you'll be able to:

- Explain where exactly-once and ordering guarantees stop
- Fix common consumer problems with prefetch, locks and rebalances
- Handle poison messages and replay them safely
- Choose brokers, metrics and scaling for real workloads

## In short

These questions are for mid-level and senior engineers and SREs (people who keep systems running) who will be on call.

Each question has:

- a short answer;
- a full answer based on QuickCart's incidents;
- what great candidates add;
- the red flags (answers that make you fail);
- two or three follow-ups with answers.

If any basic idea is unclear, first go back to [part 1: foundational](#messaging-interview-foundational). When these feel easy, finish with [part 3: principal and system design](#messaging-interview-principal).

## How to use this bank

Suresh joined QuickCart as SRE lead. He added one question to every set of interviews: *"Tell me about a messaging incident you were part of. What was the setting that caused it?"* Candidates who gave a setting name, a number and a fix were hired.

Candidates who said "we had some issues with Kafka" were not.

The five steps from part 1 still apply (define, mechanism, trade-offs, failure modes, Azure specifics). But a good answer about production has something that you can check:

| Interviewers listen for | Weak | Strong |
|---|---|---|
| **A real setting** | "We tuned the consumer" | "We set `max.poll.interval.ms` to 10 minutes and made the batch smaller" |
| **A number** | "It was slow" | "Lag grew 4,000 a minute; time to drain was 3 hours" |
| **A failure story** | Only "what if" | "Here is how it broke, how we found it, and what we changed" |
| **A boundary** (where a promise stops) | "Kafka has exactly-once" | "Exactly-once inside Kafka; effectively-once into SQL" |
| **A rollback** (going back) | Not mentioned | "We could undo each step in under 15 minutes" |

---

## Delivery guarantees

"Do we have exactly-once?" asks Meera.

"Yes," says the candidate. "Kafka can do that."

"Does PayGate know about our Kafka transaction?"

"No." The candidate starts again. "Then my yes ends where Kafka ends. For PayGate, I need a check for repeats."

### Q19. Explain exactly-once semantics. Is it real?

> **The idea:** A guarantee only covers the system that makes it. Once your database or an API is involved, you must handle repeats yourself.

**Short answer:** Partly. An honest answer says where the guarantee stops.

- Kafka transactions give exactly-once **inside Kafka**: read, process, write and commit (save) the offset (reading position) all together, or not at all.
- Service Bus transactions are all-or-nothing **inside Service Bus**.
- Between a broker and your database or a payment API, you build **effectively-once**: at-least-once delivery plus an idempotent consumer (safe to repeat).

**Full answer:**

| Where the work happens | Exactly-once? | How |
|---|---|---|
| Kafka topic → Kafka topic | **Yes** | Transactional producer, `SendOffsetsToTransaction`, consumers reading `read_committed` |
| Service Bus queue/topic → Service Bus queue/topic | **Atomic** (all or nothing) | A transaction that completes the input and sends the output together |
| Any broker → your SQL database | **Effectively-once** | A dedupe table (list of handled IDs), or the offset saved in the same database transaction |
| Any broker → an external API (PayGate) | **Only if the API supports idempotency keys** | Send a deterministic key (same input, same key); the provider drops repeats |

Kafka's read, process, write loop in plain English:
1. Start a producer transaction.
2. Send the output records.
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

Service Bus can do something similar. It completes the input message and sends the output message in one transaction. So a crash cannot produce output without completing the input.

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

> **Aha!** Neither transaction includes the SQL row you wrote, or the charge PayGate made, in the middle. That is the boundary. Everything outside the broker still needs idempotency.

The arrow to "SQL or PayGate" is the only one that a rollback can't take back:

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
- The goal is "exactly-once **processing**" (the effect happens once). "Exactly-once **delivery**" is not possible across a network. For example, the payment message for `QC-20417` may arrive twice, but Geeta pays once.
- If you use the Event Hubs Kafka endpoint, they would check that your tier supports transactions before designing around them.

**Red flags:**
- A simple "yes, Kafka has exactly-once".
- Believing a Service Bus transaction covers database writes.

**Follow-up:** "Your Kafka transaction writes to an output topic and also inserts a SQL row. Is that exactly-once?"
**Answer:** No. SQL is not part of Kafka's transaction. The process may stop after the SQL commit but before the Kafka commit. Then the input is processed again, and the SQL insert runs again. Make the SQL write idempotent (using the message ID or offset as the key). Or write only to SQL and publish through an outbox.

**Follow-up:** "With Kafka transactions, can a downstream consumer still see records from an aborted transaction?"
**Answer:** Only if it reads with `isolation.level=read_uncommitted`. Java clients use `read_uncommitted` by default. Clients based on librdkafka, such as Confluent.Kafka, use `read_committed` by default. Set it yourself in both cases, so nobody has to remember the defaults.

**Follow-up:** "What exactly does the Service Bus transaction protect you from?"
**Answer:** From the gap between "I sent the next step" and "I completed the input". Without it, a crash in between means the input is delivered again, and the output is sent twice. With it, both happen or neither happens. It does not protect anything outside Service Bus.

---

### Q20. How do you guarantee message ordering?

> **The idea:** Order has a price, because ordered messages can't all run in parallel. So keep order only for the items that need it.

**Short answer:** First ask what really needs ordering. It is almost always ordering per item (per order, per account), not across everything.

- Kafka orders by key cheaply (same key, same partition).
- Service Bus uses **sessions**, which limit how much can run at once.
- RabbitMQ needs one consumer per queue, single active consumer, or a consistent-hash exchange.

Often the best answer is to make consumers able to handle messages in the wrong order.

**Full answer:**

In year 2, QuickCart processed `OrderCancelled` before `OrderPlaced` for the same order. The cancellation found nothing to cancel. Then the placement created a live order for a customer who had cancelled.

| Broker | Mechanism | Cost to parallel work | What breaks it without warning |
|---|---|---|---|
| **Kafka / Event Hubs** | Same key → same partition (slice of the topic) | Low; different keys run at the same time | Adding partitions; retry topics; processing in parallel inside one partition |
| **Service Bus** | `SessionId`, one receiver per session | High; work at once = number of active sessions | Dead-lettering one message in a session; competing consumers without sessions |
| **RabbitMQ** | One consumer per queue, or single active consumer; consistent-hash exchange to split the work | High without splitting | Requeue (`nack` with requeue puts the message back in the wrong order); several consumers |

**The cheaper option: consumers that handle any order.** Give every event a version or sequence number for each item. Ignore anything older than what you have already applied:

```sql
-- Apply only if this event is newer than what we have
UPDATE dbo.Orders
SET Status = @Status, Version = @Version
WHERE OrderId = @OrderId AND Version < @Version;
-- 0 rows affected → stale or duplicate event; settle it and move on
```

Add a state machine (a set of allowed steps) that rejects impossible changes. You cannot cancel an order that does not exist yet. Do not apply the message. Instead, set it aside with Service Bus `Defer`, or retry later.

**What great candidates add:**
- Ordering across everything means one partition and one consumer, so nothing runs in parallel. It is almost never really needed. For example, Geeta's cancellation must wait for Geeta's order, but not for other people's orders.
- Ordering is only as good as the retry design. Retries and DLQs (dead-letter queues, for failed messages) are where order breaks without warning.

**Red flags:**
- "Service Bus queues are FIFO (first in, first out), so we're fine" (not true with competing consumers and retries).

**Follow-up:** "In a Service Bus session, one message is dead-lettered. What happens to the order?"
**Answer:** The session continues with the next message. So the systems after it see a gap: step 3 is applied without step 2. If that is not acceptable, do not continue. Either stop processing that session and alert. Or defer the following messages, and save their sequence numbers in **session state** until the failed one is fixed.

**Follow-up:** "You add a Kafka retry topic. Does per-order ordering survive?"
**Answer:** No. The failed record is processed after the records behind it with the same key. If order matters, there are two choices:
- Retry in the same place. This blocks the partition, so use growing waits and a limit.
- **Park the key**: remember which keys have a failed record. Send all later records for those keys to the retry path too, so they stay in order.

**Follow-up:** "Can producer retries reorder messages in Kafka?"
**Answer:** Yes, without idempotence. With several requests being sent at once, a failed batch that is retried can arrive after a later batch. With `enable.idempotence=true`, the broker uses sequence numbers to keep the order in each partition, even with retries.

---

### Q21. What is the outbox pattern, and what problem does it solve?

> **The idea:** A database save and a publish are separate actions. Writing the message into the same database transaction joins them.

**Short answer:** It solves the **dual write** problem. Saving to the database and publishing to the broker are two separate actions, and one can succeed while the other fails. So you write the business row **and** an outbox row in one database transaction.

A relay (a small forwarder) sends outbox rows to the broker, and only then marks them as sent. This can create duplicates, and idempotent consumers ignore them.

**Full answer:**

In year 2, QuickCart saved orders and then published `OrderPlaced`. While the broker was throttling (slowing callers down), the saves succeeded and the publishes failed: **3,200 orders were never shipped**.

- A retry in a `catch` block does not fix it, because the process can stop between the two steps.
- Distributed transactions (2PC, two-phase commit) do not fix it either. Azure's brokers do not join XA transactions with your database. And 2PC makes you less available and adds locks you do not want.

The steps in plain English:
1. In **one** database transaction, write the order row and an `Outbox` row (message ID, type, payload, correlation ID, trace context).
2. A separate relay reads unsent outbox rows, oldest first.
3. It publishes them and **waits for the broker to confirm**.
4. Only then does it mark them as sent.
5. If it crashes between 3 and 4, it publishes again. Consumers remove the duplicate.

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

There are other forms:
- **Change data capture** reads the outbox from the database log instead of checking the table again and again (Debezium with SQL Server CDC into Kafka).
- On Cosmos DB, the **change feed** works naturally as an outbox.
- **Dapr** has a built-in outbox.

[Chapter 3](#messaging-outbox) covers all of them.

**What great candidates add:**
- The outbox is at-least-once **by design**. That is fine because consumers are idempotent.
- A deterministic `MessageId` plus Service Bus duplicate detection stops most repeat sends from the relay at the broker.
- Save the trace context (tracing ID) in the row, so the trace survives the delay.

**Red flags:**
- "We publish first, then save."
- "We wrap the publish in a retry loop."

**Follow-up:** "What happens if your outbox relay crashes right after publishing to Service Bus, before marking the row as sent?"
**Answer:** After restarting, it sees the row as unsent and publishes it again: a duplicate. Two layers stop it. Say duplicate detection is on and the second send is inside the time window. Then Service Bus drops it with no error, because the `MessageId` is the same. If not, the consumer's idempotency check catches it. Never mark the row as sent **before** publishing. That is at-most-once, and a crash then loses the message for ever.

**Follow-up:** "Two relay instances run at the same time. What breaks?"
**Answer:** If they do not coordinate, both read the same rows. This gives duplicates, and messages may be published in the wrong order. There are three solutions:
- take rows with `UPDLOCK, READPAST` inside a transaction;
- run only one active relay (using a lease or leader election);
- split the outbox by key, with one relay per part, when order per key matters.

**Follow-up:** "The outbox table has grown to 200 million rows. Now what?"
**Answer:** Delete or archive sent rows on a schedule (keep a few days for debugging and replay). Add a filtered index (an index on only some rows) for unsent rows, so the relay's query stays fast however much history there is. On very busy systems, split the table by date and drop whole parts.

---

### Q22. How does Service Bus duplicate detection work, and what are its limits?

> **The idea:** The broker remembers message IDs for a while and drops repeats. It can't help outside that memory.

**Short answer:** When `RequiresDuplicateDetection` is on, Service Bus remembers every `MessageId` it receives for a period of time. It drops any repeat sent in that period, with no error. It only catches duplicates from the **producer** (sender), only inside the time window, and only if your `MessageId` is deterministic.

**Full answer:**

It is like a doorman with a guest list that only covers the last hour. If you try to enter twice in that hour, you are turned away. After that, the list is cleared.

| Limit | What it means in practice |
|---|---|
| **Set at creation** | You choose it when you create the queue or topic. You cannot switch it on later (check the current docs). |
| **Limited by time** | You can set the window (minutes up to days). A repeat after the window gets through. |
| **Senders only** | Delivering again to consumers (lock expiry, abandon, crash) is a different problem |
| **Silent** | To the client, the duplicate send looks like a success |
| **Needs a deterministic ID** | `Guid.NewGuid()` makes every send unique, so nothing is ever caught |
| **Tier** | Not on Basic |
| **Partitioned queues and topics** | Detection works separately in each partition. So keep the partition key or session ID the same for a given `MessageId` (check the docs). |
| **Throughput** | A longer window means more IDs to track, which can reduce throughput |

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

**How the others compare:**
- Kafka's **idempotent producer** uses a producer ID and sequence numbers per partition. With these, it drops repeated batches in one producer session (and across restarts if you use a transactional ID).
- RabbitMQ has nothing built in. Remove duplicates in the consumer.

**What great candidates add:**
- It works very well with the outbox relay, whose duplicates arrive within seconds.
- It never replaces an idempotent consumer.

**Red flags:**
- "Duplicate detection gives us exactly-once."

**Follow-up:** "The relay was down for three hours and re-sends a batch, with a one-hour window. Are you protected?"
**Answer:** Not by the broker. The window has ended, so the duplicates get through. The consumers' idempotency check protects you.

**Follow-up:** "Why not just set the window to the maximum?"
**Answer:** You can. But tracking more IDs reduces throughput, and it still does nothing about delivering again to consumers. Choose a window that covers realistic producer retries and relay restarts. For everything else, rely on idempotent consumers.

---

## Durability and Kafka internals

"With `acks=all`, who has a copy of the order?" asks Suresh.

"All brokers," says the candidate.

"All? One has been slow since lunch."

"Then all that are up to date right now. And on a bad day, that could be... one?"

A word like "all" needs a number next to it.

### Q23. How does Kafka achieve durability?

> **The idea:** Data is safe when several brokers hold a copy. The settings decide how many must have it before you're told it's saved.

**Short answer:** Through replication (copies), not through forcing writes to disk (fsync). Each partition has replicas (copies) on different brokers. A write is safe when enough in-sync (up to date) replicas have it. You need:

- `acks=all` on the producer;
- **and** `min.insync.replicas=2` on the topic, with a replication factor of 3;
- and unclean leader election turned off.

**Full answer:**

Each partition has one **leader** and some **followers**. The followers that keep up form the **in-sync replica set** (ISR). Kafka mostly relies on the operating system's memory cache plus replication, instead of forcing every write to disk. So the safety comes from having copies on several machines.

```properties
# topic / broker
replication.factor=3
min.insync.replicas=2
unclean.leader.election.enable=false
# producer
acks=all
enable.idempotence=true
```

> **Production war story:** QuickCart's analytics cluster had `acks=all` everywhere and still lost data (the repo's incident K3). Two followers had fallen behind, so the ISR was only the leader. With the default `min.insync.replicas=1`, "all" meant "one". Then the leader's disk failed. The fix was `min.insync.replicas=2`. This makes Kafka **refuse** writes when only one copy exists. A clear failure is better than silent loss.

The two bad cases differ in one setting:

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

On Azure, if you run Kafka yourself on AKS, spread the brokers across availability zones (separate data centres) with **rack awareness** (set `broker.rack` from the node's zone label). Then the three replicas are in three zones.

With Event Hubs or Confluent Cloud, replication is done for you. Your producer must still handle send failures and retry safely.

**What great candidates add:**
- Monitor `UnderReplicatedPartitions` (early warning) and `OfflinePartitionsCount` (alert a person at once).
- With RF 3 (replication factor) and min ISR 2, you can lose one broker and still write.

**Red flags:**
- "Kafka writes to disk, so it's durable."

**Follow-up:** "What does `unclean.leader.election.enable=true` risk?"
**Answer:** A replica that is behind can become the leader. It does not have the latest confirmed records, so they are deleted with no warning. You accept data loss to stay available. That is almost never right for orders or payments.

**Follow-up:** "How do you get the equivalent guarantee on Event Hubs?"
**Answer:** You do not set up replication. It is part of the service. Choose a tier and region with availability zones, and read the current durability description for your tier. In the producer, treat a failed send as failed: retry with the same event ID, and keep consumers idempotent.

---

### Q24. Explain Kafka's `acks` settings.

> **The idea:** This setting says who must confirm a write. Waiting for more copies is safer and can be slower.

**Short answer:** `acks=0` waits for nothing. `acks=1` waits for the leader only. `acks=all` waits for all in-sync replicas. It is only safe together with `min.insync.replicas` of at least 2.

**Full answer:**

| Setting | Waits for | Risk | Use for |
|---|---|---|---|
| `acks=0` | Nothing | Can lose many messages | Metrics, measurement data |
| `acks=1` | The leader | The leader fails before followers copy → data lost | Rarely worth it |
| `acks=all` | All in-sync replicas | Safe **with** `min.insync.replicas ≥ 2` | Orders, payments, stock |

There is a .NET detail that surprises people. Confluent.Kafka (built on librdkafka) uses `acks=all` by default. But **idempotence is off by default**, unlike the newer Java client. Turn it on:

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
- Always check the delivery result. `ProduceAsync` throws an error on failure. The `Produce` method, which does not wait, needs a delivery handler.
- `acks=all` adds a little delay. It is usually too small to notice, compared with the cost of losing an order.

**Red flags:**
- `acks=all` alone, with the broker default `min.insync.replicas=1`.

**Follow-up:** "RF 3, min ISR 2, and two brokers die. What happens to producers?"
**Answer:** Writes fail with a "not enough replicas" error. This is clear and on purpose. Producers should wait and retry. Meanwhile, checkout keeps writing to its outbox. Consumers can still read from the replica that is the leader. Kafka refuses to pretend that one copy is safe.

**Follow-up:** "`ProduceAsync` timed out. Was the message written?"
**Answer:** You cannot know. It may have been. So retry with the idempotent producer (which drops a repeated batch in the same producer session). Also keep consumers idempotent for anything that still gets through.

---

### Q25. What is a rebalance, and why is it a problem?

> **The idea:** A rebalance moves partitions between members of a group. Work can pause, and slow consumers can cause it again and again.

**Short answer:** A rebalance is when Kafka shares out the partitions again in a consumer group, because a member joins, leaves or is judged dead. Eager rebalancing stops the whole group. Cooperative-sticky rebalancing moves only what must move. The classic failure is the **rebalance loop**, when processing takes longer than `max.poll.interval.ms`.

**Full answer:**

The rebalance loop, step by step:
1. A consumer takes too long before it asks for more messages (polls).
2. The group removes it in the middle of its work.
3. A rebalance happens.
4. The work starts again on another member.
5. It takes too long again. This repeats for ever.

Throughput goes up and down like the teeth of a saw. The logs fill with "partitions revoked" and "partitions assigned".

**The fix is `max.poll.interval.ms` (or faster processing), not `session.timeout.ms`.** Heartbeats ("I am alive" signals) run on a background thread and are fine. Your processing is what is too slow. In Confluent.Kafka, `Consume` returns one message at a time, and the poll interval is measured between `Consume` calls.

So one slow handler (processing code) is enough to cause it.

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
- **Static membership** (`group.instance.id`): a member that restarts within the session timeout gets its partitions back with no rebalance. This is very good for rolling deploys (one pod at a time) of a StatefulSet.
- **The newer consumer group protocol** (KIP-848, generally available in Kafka 4.0) lets the broker assign partitions, and avoids rebalances that stop the whole group. Check that your client version supports it.
- On **Event Hubs**, the `EventProcessorClient` shares out partition ownership through Blob Storage. So adding or removing instances causes similar movement.

**What great candidates add:**
- How they would find the problem: search consumer logs for revoked and assigned; compare offsets 30 seconds apart.
- Each time autoscaling adds or removes a consumer, a rebalance also happens.

**Red flags:**
- Raising `session.timeout.ms` to fix slow processing.

**Follow-up:** "Every rolling deploy causes a group-wide stall. Fix it."
**Answer:** Do three things:
- use cooperative-sticky assignment, so only moved partitions pause;
- use static membership with fixed pod names (a StatefulSet), and a session timeout longer than a pod restart;
- restart one pod at a time.

Together these make a deploy almost invisible to the group.

**Follow-up:** "The liveness probe keeps killing busy consumers. What's wrong?"
**Answer:** The probe treats "busy with a long message" as "dead" (the repo's incident K7). The liveness probe (Kubernetes' check that a pod is alive) should only check that the process is alive. Track processing progress separately and alert on it. Do not let Kubernetes restart a pod that is only working on a slow message, because each restart causes another rebalance.

**Follow-up:** "Throughput sawtooths every few minutes. Walk me through the first five minutes."
**Answer:**
1. Check consumer logs for repeated revoked and assigned events.
2. Compare the handler's p99 time (99 of 100 runs are faster) with `max.poll.interval.ms`.
3. Find what became slower (a downstream API, a database lock).
4. Raise the interval as a short-term fix.
5. Then fix the slow dependency, or move slow work out of the consume loop.

---

### Q26. What is log compaction, and when would you use it?

> **The idea:** Compaction keeps the latest value for each key. So it suits current state, not a history of events.

**Short answer:** A Kafka retention (keeping) rule, `cleanup.policy=compact`, that keeps only the newest value for each key. Use it for **state** (the current situation), such as current stock levels or the latest price per SKU (product code). Then new services can rebuild that state by reading the topic. Do not use it for event streams.

**Full answer:**

QuickCart publishes `inventory.levels.v1`, keyed by SKU and compacted. Nisha built the new Recommendations service. It read the topic from the beginning, and got the current stock of every SKU without querying the Inventory database even once.

| Policy | Keeps | Good for |
|---|---|---|
| `delete` | Everything newer than the retention period | Events: "order placed" is a fact that is useful for a limited time |
| `compact` | The latest value per key, with no time limit | State: "SKU-42 has 17 in stock" |
| `compact,delete` | Latest per key, but only inside retention | State that can expire |

Details that matter:
- Writing a **tombstone** (an empty, null, value) marks a key as deleted. The tombstone itself is kept for `delete.retention.ms`, so consumers see the delete.
- Compaction is not immediate. The active segment (the file being written) is never compacted, and `min.compaction.lag.ms` holds back recent records.
- Event Hubs supports compaction on some tiers; check yours. Service Bus and RabbitMQ have nothing like it.

**What great candidates add:**
- Tombstones are one of the few ways to erase personal data from Kafka, with limits (see the follow-up).
- Compacting an event stream destroys the events in between, which are the whole point of an event stream. For example, an order was placed, paid, packed and sent, and only "sent" is left.

**Red flags:**
- Turning on compaction for `orders.v1`.

**Follow-up:** "Does a tombstone delete a customer's data immediately?"
**Answer:** No. Older values stay until the cleaner compacts those segments. Copies may also exist in mirrors, backups and consumers' own databases. If you promise GDPR (EU privacy law) erasure, you must count the compaction delay and every copy. Or do not put personal data in the log at all: store a reference, and keep the personal data in a store you can delete from.

**Follow-up:** "A consumer of a compacted topic sees two values for the same key. Is that a bug?"
**Answer:** No. Segments that are not yet compacted, and the active one, still hold older values. Consumers must treat the topic as "the latest value wins" and apply updates in order.

---

## Consumer tuning

"We tuned the consumer," says the candidate.

"What did you turn?" asks Suresh.

"Prefetch, from 100 down to 0."

"Down? Why?"

"Our handler needs 2 seconds, and the lock lasts 60. The last of 100 messages would wait about 200 seconds."

Now the answer has a setting, a number and a reason.

### Q27. What is prefetch, and why is the default dangerous?

> **The idea:** Prefetch hands a consumer messages before it asks. Too many can starve other consumers or let locks expire.

**Short answer:** Prefetch is how many unconfirmed messages the broker gives a consumer in advance. RabbitMQ's default is **no limit**: one consumer takes the whole queue, and the others get nothing. On Service Bus, prefetch can cause **wrong results**, because the lock time of prefetched messages starts before your code even sees them.

**Full answer:**

In the month when QuickCart took over NorthStar, its warehouse queue had 20 consumers, and 19 of them were doing nothing. The first one to connect had taken the whole queue into its own memory (the repo's incident R2). That memory also counted towards the watermark (memory limit) that blocks publishers across the cluster.

| Broker | Default | Risk | Fix |
|---|---|---|---|
| **RabbitMQ** | No limit | Other consumers starve; memory fills | `BasicQosAsync(0, 20, false)`, then tune |
| **Service Bus** | 0 | Locks of prefetched messages expire while waiting in local memory | Keep 0 unless the handler is very fast |
| **Kafka** | Fetches in the background into a local buffer | Memory only (no locks) | Tune fetch sizes for large messages |

```csharp
// RabbitMQ.Client v7 — shape only
await channel.BasicQosAsync(prefetchSize: 0, prefetchCount: 20, global: false);
```

A simple starting rule for RabbitMQ: messages per second you handle × round-trip time in seconds × 2, starting at about 20. Then watch `consumer_utilisation`. Near 1.0 means the consumers are fully busy (add more). About 0.3 means they are waiting for messages (prefetch too low).

**What great candidates add:**
- On Service Bus, the safe prefetch limit is the lock duration divided by the handler time.
- Prefetch affects fairness. A high prefetch plus messages of very different cost leaves some consumers overloaded.

**Red flags:**
- "Turn up prefetch for performance" on Service Bus with slow handlers.

**Follow-up:** "Service Bus prefetch 100, a 2-second handler, a 60-second lock. What happens?"
**Answer:** With one handler, the last messages wait about 200 seconds in your local memory. Their locks expire at 60 seconds. So the broker gives them to other workers while they are still waiting with you. You get duplicate processing, then lock-lost errors when you try to complete them. Prefetch must stay well under (lock duration ÷ handler time) × concurrency (work done at once), and 0 is usually right.

Watch message 31. It's finished two seconds too late:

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
**Answer:** Consumers spend most of their time waiting for messages to arrive, so network trips take most of the time. Raise prefetch until utilisation goes up. If it is near 1.0 instead, consumers are fully busy, and you add more of them.

---

### Q28. How do Service Bus lock renewal and lock-lost errors work?

> **The idea:** A lock is a time limit on your claim to a message. If it runs out, another consumer may get the same work.

**Short answer:** The processor renews (extends) the message lock in the background until `MaxAutoLockRenewalDuration` (5 minutes by default). If renewal fails or the time runs out, the lock is lost. The message is given to another consumer, and your `Complete` fails with `MessageLockLost`. Your work may then run twice, so it must be idempotent.

**Full answer:**

The lock duration is set on the queue or subscription (up to 5 minutes). Renewal is a background call made by the **client**. This matters, because a client that is short of resources cannot renew in time.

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

Newer SDK versions can also tell your handler when its lock is lost, so it can stop early. Check the release notes for your version. Always pass the handler's cancellation token (stop signal) into downstream calls.

The invoice PDF crisis in [Chapter 4](#messaging-service-bus) was exactly this problem. Making a PDF took longer than the lock, with a prefetch of 50, so the same invoice was made three or four times.

**What great candidates add:**
- Lost locks are often a **sign** that the client is short of resources. Examples are containers limited in CPU, blocking code that uses up all threads, or too much work at once.
- Do not retry `Complete` after a lost lock. The message belongs to someone else now.

**Red flags:**
- Raising `MaxDeliveryCount` to 100 to "fix" lock-lost errors.

**Follow-up:** "`MaxAutoLockRenewalDuration` is 15 minutes, yet locks are lost after 2. Why?"
**Answer:** The renewal did not happen in time. The usual causes are:
- the container's CPU is throttled (limited);
- the thread pool is used up by blocking calls;
- the AMQP connection dropped;
- there is simply too much work at once for the pod's resources.

Check container CPU limits and throttling metrics. Look for `.Result` and `.Wait()` calls. Lower `MaxConcurrentCalls`.

**Follow-up:** "The work takes 45 minutes. Renew the lock for 45 minutes?"
**Answer:** It can work, but it breaks easily. Any problem during 45 minutes of renewals causes a second run. It is better to treat the message as a **trigger** (a start signal), not as a holder for the work:
1. Record "job started" in your database.
2. Complete the message quickly.
3. Run the long job in an orchestrator (a workflow manager: Durable Functions or a Container Apps job).
4. Publish a "job finished" message at the end.

---

### Q29. How do Service Bus sessions work, and how do they affect concurrency?

> **The idea:** A session groups related messages so one receiver handles them in order. That limits how many can run at once.

**Short answer:** Messages with the same `SessionId` form an ordered line, and only one receiver can hold a session at a time. This gives you first in, first out inside each session. So the amount of work at once is limited by the number of **active sessions**, not by the number of messages or pods.

**Full answer:**

QuickCart uses `SessionId = OrderId` on the `order-lifecycle` queue. So the events of each order are processed in order, while different orders run at the same time.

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

| Setting | What it does | Be careful |
|---|---|---|
| `RequiresSession` | Turns sessions on for the queue or subscription | Set at creation; cannot be changed later |
| `MaxConcurrentSessions` | Sessions one processor holds at once | Multiplied by pods = your real parallel work, if enough sessions exist |
| `MaxConcurrentCallsPerSession` | Parallel work inside one session | Anything above 1 breaks the ordering you wanted |
| `SessionIdleTimeout` | How long to hold a quiet session | If too long, quiet sessions waste capacity |
| Session state | A small piece of data per session, stored at the broker | Good for "which step are we on" |

Compare: Kafka orders per key, and parallel work is limited only by the number of partitions. RabbitMQ uses single active consumer or a consistent-hash exchange.

**What great candidates add:**
- Choose the session key carefully. Too wide (per customer) creates hot (very busy) sessions. Per order is usually right.
- With sessions, autoscaling based on queue length is misleading. More pods do not help if there are no more active sessions.

**Red flags:**
- Turning sessions on everywhere "for safety".

**Follow-up:** "Forty pods, a growing backlog, idle CPU, sessions on. Diagnose it."
**Answer:** Only a few sessions have messages, for example eight busy orders. So at most eight handlers can work, however many pods there are (the repo's incident A3). A long idle timeout makes it worse, because quiet sessions are held. Options:
- use a smaller session key;
- use a separate queue without sessions for messages that do not need ordering;
- use shorter idle timeouts.

Here it is as a diagram, with eight busy orders:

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
**Answer:** No. It is fixed when the queue is created. Create a new queue with sessions, point producers at it, empty the old one, and then move the consumers over.

**Follow-up:** "What would you use session state for?"
**Answer:** For small progress data per session. Examples are the last applied sequence number or the current step of an order process. One use is putting messages back in order. Say message 5 arrives before 4. Defer 5 and save its sequence number in session state. Get it after 4 is processed.

---

### Q30. How do you scale consumers, and what limits you?

> **The idea:** More consumers help only until you hit another limit. Find that limit before you add copies.

**Short answer:** Add consumers based on the backlog (waiting messages: queue depth or lag), never on CPU. The limits are:

- the partition count on Kafka and Event Hubs;
- the number of active sessions on Service Bus;
- and, almost always, a downstream service such as the database or a payment API.

**Full answer:**

| Limit | Where it applies | What to do |
|---|---|---|
| **Partitions** | Kafka, Event Hubs | Plan partition counts before the busy period; get more work from each consumer |
| **Active sessions** | Service Bus with sessions | Smaller session keys; remove sessions where order does not matter |
| **Downstream capacity** | Every broker | Limit parallel work to what the dependency can take |
| **Rebalance churn** (frequent movement) | Kafka, Event Hubs processors | Scale in bigger steps, cooperative assignment |

**QuickCart got this calculation wrong on its first Black Friday:**
- 60 pods × `MaxConcurrentCalls` of 16 = 960 handlers running at once.
- Each one wanted a database connection.
- Azure SQL ran out of workers, and everything became slow.
- Lag became worse, because the autoscaler added even more pods.

```text
max replicas ≤ downstream concurrency budget ÷ concurrency per replica
```

**What great candidates add:**
- A queue exists to protect the slow dependency (load levelling, which smooths the rush). Adding consumers without limits removes that protection.
- Consumers that mostly wait for I/O (network or disk) can be stuck with CPU near zero while the backlog grows. So scaling on CPU fails here.

**Red flags:**
- A CPU-based autoscaler on a consumer that waits for I/O.

**Follow-up:** "The autoscaler went to 80 pods and the database fell over. How do you prevent it?"
**Answer:** Work out the maximum number of pods from the database's connection and worker limits. Set the parallel work per pod on purpose. Use bulkheads (separate limits), so one consumer cannot take every connection. Let the queue hold the rush. That is its job.

**Follow-up:** "Kafka has 12 partitions and you need three times the throughput on Black Friday."
**Answer:** Do two things.
1. Get more work from each consumer: write to the database in batches. Run several workers inside each consumer, split by key (different keys at the same time, same key in order).
2. Plan more partitions **before** the event, during a quiet time, because adding them moves keys. Do not change partition counts in the middle of the busy period.

---

### Q31. What is backpressure, and how does each broker handle it?

> **The idea:** Backpressure is how a system says "slow down". Each broker says it differently, so your producers must be ready.

**Short answer:** It is the system telling producers to slow down.

- On Kafka, the producer's buffer (local memory) fills, and sends wait or fail, while the broker just stores more.
- On RabbitMQ, a memory or disk alarm blocks **every** publisher in the cluster.
- Service Bus rejects sends when the size limit is reached, and throttles with "server busy" errors.

**Full answer:**

| Broker | What backpressure looks like | How to reduce it |
|---|---|---|
| **Kafka / Event Hubs** | Producer buffer full, send errors; on Event Hubs, throttled requests at the capacity limit | Set buffer sizes, add throughput or processing units, keep producers async |
| **RabbitMQ** | Publishers blocked in the whole cluster | `x-max-length` plus `x-overflow: reject-publish` on every queue |
| **Service Bus** | Quota exceeded; "server busy" throttling | Retry with growing waits; more messaging units on Premium; spread the load |

The Azure SDKs already retry short-lived failures with growing waits. Change their settings instead of adding your own retry loops around them:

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

On the producer side:
- use buffers with a size limit;
- drop low-value events first (analytics before orders);
- return `429` with `Retry-After` to your own callers.

The **outbox** absorbs backpressure naturally, because the database is the buffer.

**What great candidates add:**
- RabbitMQ's `reject-publish` turns a failure of the whole cluster into a problem for one queue.

**Red flags:**
- Retry lists in producer memory with no size limit. They turn a slow broker into an out-of-memory crash.

**Follow-up:** "RabbitMQ publishers are blocked and checkout is down. What do you do in the first ten minutes?"
**Answer:**
1. Confirm that it is an alarm (blocked connections, memory or disk).
2. Find the queue that is using the memory with `rabbitmqctl list_queues name messages memory`.
3. Add consumers to that queue. That is the real fix.
4. If needed, raise the watermark for a short time to get some room, with a reminder to change it back.
5. Afterwards, limit every queue with `x-max-length` and `reject-publish`.

**Follow-up:** "Service Bus Premium is throttling at peak. Options?"
**Answer:** Check the namespace CPU and memory metrics. Add messaging units (Premium can add them, also automatically; check the current options). Send in batches, spread traffic across several queues and topics, and consider a partitioned namespace. On Standard, there is nothing to tune: you share capacity with others, and the fix is Premium.

---

## Failure handling

"PayGate says: card declined," says Meera. "What does your consumer do?"

"It tries again," says the candidate. "Three times."

"Does the card get better while we wait?"

"No. The third no is the same as the first. I retry when *waiting* can help. Here, I tell the customer at once."

### Q32. How do you handle a poison message?

> **The idea:** Some failures pass if you wait, and some never will. Treat them differently.

**Short answer:** First decide what kind of failure it is. A poison message is one that always fails.

- Short-lived (transient) failures get retries with growing waits: first inside the process, then as a delayed retry.
- Permanent failures are dead-lettered **at once**, with a reason.
- Never put a message back in the queue for ever.

**Full answer:**

On QuickCart's third Black Friday, one badly formed message on a NorthStar queue was rejected with `requeue: true`. It was delivered again at once, thousands of times a second, and kept the consumer's CPU at 100% (the repo's incident R3).

In another team, one bad record blocked partition 7 of a Kafka topic, so every order behind it waited (incident K6).

| Level | What it catches | Service Bus | RabbitMQ | Kafka |
|---|---|---|---|---|
| **1 · Retry inside the process** | Problems lasting milliseconds | Polly around the call | Same | Same |
| **2 · Delayed retry** | Failures lasting minutes | `ScheduleMessageAsync` | TTL "wait" queue plus dead-letter exchange | Retry topics with delays |
| **3 · Dead-letter** | Permanent failures | Built-in DLQ with a reason | Dead-letter exchange; `x-death` | A DLQ topic with headers |

| Failure | Transient or permanent? |
|---|---|
| Timeout, 503, `ServerBusy`, deadlock | Transient: retry |
| JSON that cannot be read, unknown schema version | Permanent: dead-letter now |
| Card declined, order not found | A permanent business result: handle it, do not retry |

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
- Sometimes the problem is not the message but the dependency. If every message fails, a service is down. It is not poison (see the follow-up).
- The total retry time should fit the business promise for that flow. For example, you can try to send a receipt for an hour, but not the message "your parcel arrives in 10 minutes".

**Red flags:**
- `requeue: true` with no limit.
- Catching every error and abandoning.

**Follow-up:** "Why does the scheduled retry get a new `MessageId`?"
**Answer:** Say duplicate detection is on. A copy with the original `MessageId`, sent inside the window, is dropped with no error. So the retry would disappear. Give the copy a new ID made from the old one. Make consumers remove duplicates using a business key inside the message (such as `QC-20417:PaymentRequested`). Do not use only the broker's `MessageId`.

**Follow-up:** "PayGate is down for 20 minutes and every payment message fails. Is that poison?"
**Answer:** No, a dependency is down. A circuit breaker (a switch that stops calls after many failures) should open and **pause reading messages** (stop the processor, or stop polling). Otherwise you use up retries and fill the DLQ. Start again when a test call (a half-open probe) succeeds. Meanwhile the messages wait safely in the queue.

**Follow-up:** "A Kafka record fails permanently and blocks partition 7. What are your options?"
**Answer:**
1. First save it (read the exact offset with its headers).
2. Write it to a DLQ topic with the original topic, partition, offset and error.
3. Commit past it, and continue.
4. If order per key matters, also park that key, so later records for the same order go to the retry path too.

Never skip a record without recording it.

---

### Q33. How do you replay a dead-letter queue safely?

> **The idea:** Replaying is sending failed work again. Without a fix and a speed limit, it can fail or do harm a second time.

**Short answer:** Find and fix the cause first. Replay a small sample. Then replay in controlled batches through the normal path, with idempotent consumers and a business check that the work is still wanted. Record what you replayed and who approved it.

**Full answer:**

The steps in plain English:
1. **Group** dead-lettered messages by reason and by time.
2. **Fix** the cause and deploy the fix.
3. **Check again**: is this work still wanted? An order may have been cancelled since then.
4. **Replay a sample** of 10, and check the results from start to end.
5. **Replay the rest in batches** at a controlled speed, watching errors and the load on other services.
6. **Archive** what cannot be processed, with a business decision about those customers.
7. **Write it down**: what, when, why, and who approved.

| Broker | How to replay |
|---|---|
| **Service Bus** | Receive from `<entity>/$deadletterqueue`, send a copy to the original queue or topic, complete the DLQ message; Service Bus Explorer in the portal for small cases |
| **RabbitMQ** | Shovel (a tool that moves messages) from the dead-letter queue back to the work exchange; read `x-death` to route correctly |
| **Kafka** | Publish again from the DLQ topic to a retry topic, or move a consumer group's offsets back to a time |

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
- Consumers remove duplicates by a business key, so a new broker `MessageId` on the replay is safe.
- Replay goes through the normal path and normal checks, never directly into the database.

**Red flags:**
- An automatic job that replays everything on a timer.
- Replaying before fixing the cause.

**Follow-up:** "The replay re-sends 10,000 payment requests from last week. What could go wrong?"
**Answer:** You could charge for orders that were cancelled since then, at prices that have changed, after the customer was told it failed. The consumer must check the order's current state before charging. PayGate must receive an idempotency key. The business must approve replaying any movement of money.

**Follow-up:** "How do you replay yesterday's events on Kafka?"
**Answer:** For an existing group:
1. Stop every member.
2. Move its offsets back with `kafka-consumer-groups.sh --reset-offsets --to-datetime ... --execute`.
3. Start the members again. Consumers must be idempotent.

A safer way is often this. Start a **new** consumer group that builds a fresh read model (a copy of the data for reading) next to the old one. Compare them, then switch.

---

## Architecture choices

"Kafka or Service Bus?" asks Meera. "Which one is better?"

"Better for what?" asks the candidate.

Meera names two jobs: payment commands, and clicks on the website.

"Service Bus for the payments, because one bad payment mustn't stop the next. Event Hubs for the clicks, because somebody will want to read them again."

### Q34. Compare fan-out on Kafka, RabbitMQ and Service Bus.

> **The idea:** Fan-out gives one message to many readers. The cost differs between a shared log and separate copies.

**Short answer:** Fan-out means one message goes to many readers. Kafka stores one copy of each message, and each consumer group reads it separately, so an extra consumer is almost free. RabbitMQ and Service Bus copy each message into every bound queue or subscription, so each new consumer adds storage and broker work.

**Full answer:**

| | Kafka / Event Hubs | RabbitMQ | Service Bus topics |
|---|---|---|---|
| **Storage per extra consumer** | None | A full copy | A separate copy per subscription |
| **Cost of the eleventh consumer** | One more read in order | More memory, disk and throughput | More operations (Standard) or capacity (Premium) |
| **Replay** | Yes | Streams only | No |
| **Filtering** | In the consumer | At the broker (routing keys, headers) | At the broker (SQL and correlation filters) |
| **Does a slow consumer affect others?** | No | Only through memory alarms for the whole cluster | Through the topic's size quota (see the follow-up) |

On Service Bus Standard, count **operations**, not messages. Take one message through a topic with three subscriptions, completed by each one:
- 1 send + 3 deliveries + 3 completions = **7 operations**.

Count the boxes that hold data, left and right:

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
- Filtering in the broker saves network traffic to the consumer. On Kafka, filtering happens in the consumer, so every group reads everything.
- Event Grid is another kind of fan-out: it pushes to many handlers.

**Red flags:**
- Thinks Kafka copies messages for each consumer group.

**Follow-up:** "Twenty services want `OrderPlaced`. Service Bus topic or Kafka?"
**Answer:** Twenty subscriptions work on Service Bus, and broker filters help. But cost and quota grow with each one. Many of those services may only watch (analytics, search indexing, recommendations) and would like replay. For them, publish to Event Hubs or Kafka. Keep Service Bus for the few reactions that act like commands and need DLQs and sessions. That is QuickCart's mixed design from [Chapter 7](#messaging-choosing).

**Follow-up:** "One subscriber has been down for a day. Does it affect the others?"
**Answer:** Each one processes separately. But the waiting messages of the dead subscription count towards the topic's size quota (check the current docs). If it fills, sends to the topic start to fail. So one forgotten subscriber can stop publishing for everyone. Alert on the backlog of each subscription, set a TTL (time to live) on messages, and use auto-delete-on-idle for subscriptions that may be forgotten.

---

### Q35. When would you choose Service Bus over Kafka or Event Hubs?

> **The idea:** Choose by the kind of work. Business commands and large event streams need different things.

**Short answer:**
- **Service Bus** is for business processes on Azure. It offers commands, sessions, scheduling, TTL per message, a built-in DLQ, transactions and broker filters. Use it at medium traffic, with no brokers to run.
- **Kafka or Event Hubs** for very busy streams, many readers and replay.

Many platforms correctly use both.

**Full answer:**

| QuickCart workload | Choice | Why |
|---|---|---|
| Payment commands | **Service Bus queue** | Duplicate detection, DLQ, sessions, transactions; being correct matters more than volume |
| Order life events to a few services | **Service Bus topic** | Filters, DLQ per subscription |
| Click events, search events | **Event Hubs** | Volume, partitions, replay, Capture |
| Change data capture from databases | **Kafka or Event Hubs** | Logs suit CDC naturally |
| NorthStar warehouse routing | **RabbitMQ today, Service Bus later** | Rich routing; moved in [Chapter 10](#messaging-schemas) |

One thing rules Service Bus out, so say it first. If anyone says "we might want to process these events again later", Service Bus alone is not enough. This is because completed messages are deleted.

Kafka on Azure comes in three forms:

| Option | Strengths | Trade-offs |
|---|---|---|
| **Event Hubs Kafka endpoint** | No brokers to run, Entra ID (Azure sign-in), built into Azure | Not every Kafka feature or admin API is supported (check compatibility) |
| **Confluent Cloud** (Azure Native ISV service) | The full Kafka ecosystem: schema registry, connectors, stream processing | Higher cost |
| **Self-hosted on AKS** (for example Strimzi) | Full control | Takes about half to one engineer's time to run well |

**What great candidates add:**
- People cost: a serious Kafka cluster that you run yourself needs real engineering time. This often costs more than the servers.
- Choose for each workload, not for the whole company.

**Red flags:**
- "Kafka is always better", or "we're on Azure, so everything goes on Service Bus".

**Follow-up:** "The team wants Kafka for payment commands, for 'consistency' with the rest of the platform. Do you push back?"
**Answer:** Yes. On Kafka they would have to build confirmation per message, delayed retry, scheduling and a DLQ by hand. One poison payment would also block a partition. Use Service Bus for the commands. Stream the resulting events (`PaymentCaptured`) to Kafka or Event Hubs for everyone who wants to watch them.

**Follow-up:** "Event Hubs Kafka endpoint, Confluent Cloud or self-hosted?"
**Answer:**
- Event Hubs if the team uses simple producers and consumers and wants no operations work.
- Confluent if they need the wider set of tools (managed schema registry, connectors, stream processing).
- Self-hosted only when there is a strict need, such as a certain feature or version, and the team has budgeted time to run it.

---

### Q36. How do you evolve message schemas without breaking consumers?

> **The idea:** Old and new programs read the same messages. So a change must not break anyone who hasn't updated yet.

**Short answer:** Only add fields, and make them optional. Never rename, remove or reuse a field in place. Put a version number in the message. Use a schema registry (a store of message shapes) where you have one. Run breaking changes as separate v1 and v2 streams side by side.

**Full answer:**

In year 4, a QuickCart producer renamed `totalAmount` to `orderTotal` at 2 AM, and 14 consumers broke ([Chapter 10](#messaging-schemas)).

| Change | Safe? |
|---|---|
| Add an optional field with a default | Yes |
| Add a required field | No: old messages do not have it |
| Remove an optional field | Only after confirming nobody reads it |
| Rename a field | No: it is a removal plus an addition |
| Make a type bigger (int to long) | Usually |
| **Change a field's meaning** | **Never**: no tool detects it, and everything breaks without warning |

Compatibility modes in plain English:
- **backward** means new consumers can read old messages;
- **forward** means old consumers can read new messages;
- **full** means both.

How each broker can enforce it:
- **Kafka / Event Hubs:** a schema registry (Confluent Schema Registry, or the Event Hubs schema registry) rejects a schema that does not fit when it is published. It does not wait until a consumer fails at 3 AM.
- **Service Bus / RabbitMQ:** put a version in an application property or header, not only in the body. Then a consumer can decide what to do before it reads the body.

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

`System.Text.Json` ignores unknown properties by default. This makes consumers tolerant readers (they accept extra fields). Do not switch that off on consumers.

**What great candidates add:**
- On a stream, retention is a compatibility promise. A consumer deployed today may read a message written months ago.
- Consumer-driven contract tests (tests written from what consumers need) in CI catch breaking changes before release.

**Red flags:**
- "We'll coordinate one big deploy of all producers and consumers at the same time."

**Follow-up:** "How do you remove a field safely?"
**Answer:**
1. Mark it as deprecated (to be removed).
2. Find every reader (contract tests, registry history, or data on which fields are used).
3. Remove the reads.
4. Then stop writing the field.
5. On a stream, wait until the retention period ends before you rely on it being gone.

**Follow-up:** "A consumer receives a schema version it doesn't know. What should happen?"
**Answer:** Dead-letter it with a clear reason such as `UnsupportedSchemaVersion`, and alert. Never crash again and again, and never guess the meaning. Usually it means a producer was deployed before its consumers were ready.

---

### Q37. How would you migrate from RabbitMQ to Service Bus or Kafka?

> **The idea:** Old messages are hard to move safely. Move the programs that send and read them, step by step.

**Short answer:** Move the producers and consumers, never the stored messages. The steps are:

1. Prepare (idempotent consumers, broker setup written as code, a feature map).
2. Bridge (copy live messages to the new broker) and shadow (run the new side to compare, with no effect).
3. Switch one message type at a time, behind feature flags (on/off switches).
4. Then turn off the old system.

Every step must be reversible in minutes.

**Full answer:**

QuickCart moved NorthStar from RabbitMQ to Service Bus ([Chapter 10](#messaging-schemas)). It started with a feature map, because that is where the real work is hidden:

| RabbitMQ feature | Service Bus equivalent |
|---|---|
| Topic exchange with routing keys | Topic plus SQL filters on application properties |
| Headers exchange | Correlation filters |
| Fanout exchange | Topic with subscriptions that have no filter |
| Dead-letter exchange, `x-death` | Built-in DLQ with `DeadLetterReason` |
| TTL retry queue | `ScheduleMessageAsync` |
| Priority queues | A separate queue per priority |
| Consistent-hash exchange | Sessions |
| Publisher confirms | Awaited `SendMessageAsync` |
| Quorum queues | Premium with availability zones |

If you move to **Kafka** instead, the biggest job is routing. Kafka has none, so every binding becomes a decision about topics, or filtering in the consumer.

```mermaid
flowchart TB
  P["1 · Prepare<br/>idempotent consumers, topology as code, feature map"]
  B["2 · Bridge<br/>copy, never move, Rabbit to Service Bus"]
  S["3 · Shadow<br/>new consumers work out results but do not write them, then compare"]
  C["4 · Cut over per message type<br/>5% then 50% then 100%, behind flags"]
  R["5 · Retire<br/>drain to zero, read-only for 30 days, delete"]
  P --> B --> S --> C --> R
```

**What great candidates add:**
- Move the least important message types first. Watch a full business cycle between steps.
- Idempotent consumers are **required first**, because the bridge will create duplicates.

**Red flags:**
- "We'll copy the queues across over a weekend."

**Follow-up:** "The bridge crashes halfway through copying. What happens?"
**Answer:** It starts again from the last message it confirmed on RabbitMQ, so some messages are copied twice. The bridge must confirm to RabbitMQ only **after** Service Bus confirms the send. Then deterministic `MessageId`s, duplicate detection and idempotent consumers ignore the repeats.

**Follow-up:** "One message type relies on RabbitMQ priority queues. Service Bus has none. What do you do?"
**Answer:** Split it into a high-priority queue and a normal queue, and give the high-priority queue more consumers. Or have one processor always check the high queue first. Then load-test it, because "priority" on paper often means in practice that the normal queue never gets served.

---

## Operations and platform

"When does your alert wake me?" asks Suresh.

"When 10,000 messages are waiting," says the candidate.

"They're gone in two minutes, and I'm standing in the kitchen in one sock."

"Then I wake you when it takes longer to empty than we promised the customers."

"For that," says Suresh, "I'd look for the other sock."

### Q38. What metrics would you alert on?

> **The idea:** An alert should show that users or data are at risk. Failed messages and growing delay are the key signs.

**Short answer:** On every broker: dead-letter count above zero, and lag (how far behind) or the age of the oldest message, compared with the business promise. Then broker health: Kafka under-replicated and offline partitions; RabbitMQ blocked connections and memory alarms; Service Bus throttling, server errors, and namespace CPU and memory on Premium.

**Full answer:**

"Page" means wake a person now. "Ticket" means handle it during working hours.

| Broker | Page on | Ticket on |
|---|---|---|
| **All** | DLQ depth > 0 on critical flows; time to drain longer than the promise | Slowly rising lag |
| **Kafka** | `OfflinePartitionsCount > 0`; `ActiveControllerCount != 1` | `UnderReplicatedPartitions > 0` for 5 minutes; disk > 85% |
| **RabbitMQ** | Blocked connections > 0 | Memory above 70% of the watermark; `messages_ready` high for 10 minutes |
| **Service Bus** | `ServerErrors` that continue; `ThrottledRequests` at peak | `NamespaceCpuUsage` > 70% (Premium); `ActiveMessages` rising |
| **Event Hubs** | `ThrottledRequests` that continue | Consumer lag from checkpoints (saved positions) rising |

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

These ideas matter more than any single metric:
1. Alert on **trend and time to drain** (time to catch up), not raw numbers.
2. Monitor the **result**: orders placed compared with shipment requests created, every ten minutes.
3. Every page links to a **runbook** (written steps to follow).
4. Every DLQ has a **named owner**.

**What great candidates add:**
- On a managed service, client metrics (handler time, settle results) matter as much as broker metrics. For example, the broker looks fine while every handler waits four seconds for the database.

**Red flags:**
- Alerting on consumer CPU, or on a raw lag number with nothing about time.

**Follow-up:** "All broker metrics look healthy, but orders aren't shipping. Which alert was missing?"
**Answer:** A result alert: orders placed compared with shipment requests created, over ten minutes. Also DLQ depth per subscription, and consumer error rates in Application Insights. A healthy broker says nothing about whether the business process works.

**Follow-up:** "How do you avoid alert fatigue?"
**Answer:** Alert fatigue means people stop reading alerts because there are too many.
- Only page when customers are hurt, the problem continues, and there is a clear action and runbook.
- Send everything else to a ticket queue.
- Use SLO burn-rate alerts (how fast you use up your allowed errors) instead of fixed limits.
- Review every page in a weekly operations meeting. Delete or fix any alert that nobody acted on.

---

### Q39. What do you gain and lose with Dapr pub/sub?

> **The idea:** A common interface makes brokers easy to swap. The price is that it offers only what they share.

**Short answer:** Dapr is a helper process that gives your app a common interface to services.

- You gain: one API for many brokers and languages, changing broker by editing YAML, dead-letter topics, retry rules in settings, and an outbox.
- You lose the features you probably chose your broker for: Kafka offset control and replay, Service Bus sessions and scheduling, and RabbitMQ's richer routing.
- You also run a sidecar (a helper container next to your app) and get the CloudEvents envelope (a standard wrapper around each message).

**Full answer:**

| You chose | For | Under Dapr pub/sub |
|---|---|---|
| Kafka | Throughput and fan-out | Kept |
| Kafka | Replay and offset control | Gone: Dapr owns the consumer offsets |
| Service Bus | Sessions and scheduling | Not part of the common API; some components offer part of it through metadata (check and test) |
| RabbitMQ | Routing and priority | Lost |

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

Dapr is built into Azure Container Apps, and there is a Dapr extension for AKS. [Chapter 9](#messaging-dapr-keda) describes how QuickCart started using it, including the day the CloudEvents envelope broke an old consumer.

**What great candidates add:**
- The rule: Dapr fits when you chose your broker for features that Dapr keeps, not for features that it hides.
- The sign that it costs more than it saves: you go around Dapr to use the broker's own client libraries.
- For teams that only use .NET, a library such as MassTransit or Wolverine is another choice (check licences, which have changed).

**Red flags:**
- "Dapr makes the broker choice irrelevant."

**Follow-up:** "Dapr publishes to a topic that a legacy non-Dapr service also reads, and the legacy service breaks. Why?"
**Answer:** By default, Dapr wraps the data in a CloudEvents envelope. So the old consumer sees JSON in a shape it does not know. Publish with the raw payload option for that topic (and subscribe raw where needed), or update the consumer to remove the envelope.

**Follow-up:** "Can you use the CloudEvents `id` as your idempotency key?"
**Answer:** No. A new one is created on each publish. So when your app retries a publish, the duplicate gets a new ID. Put your own deterministic key inside the data.

**Follow-up:** "You're on Kafka through Dapr and need to replay from yesterday."
**Answer:** You would have to stop the sidecars. Then you change the offsets of Dapr's consumer group outside Dapr. That is exactly going around the common interface. If a service needs replay often, read from Kafka directly.

---

### Q40. How does KEDA scale message consumers, and what are its limits?

> **The idea:** KEDA adds pods when work is waiting. More pods don't remove limits in the broker or behind it.

**Short answer:** KEDA is a Kubernetes add-on that watches the broker (queue length, lag) and sets the number of pods between zero and a maximum. Azure Container Apps scale rules use KEDA inside. The limits are:

- partitions and sessions limit how many pods are useful;
- starting from zero is slow at first (cold start);
- metrics are checked at intervals, not instantly;
- downstream capacity is limited;
- the scaler itself needs secure access to the broker.

**Full answer:**

How it works:
1. KEDA checks the trigger (every 30 seconds by default).
2. When there is work, it starts the app from zero pods.
3. It gives a metric to the Horizontal Pod Autoscaler, which scales from one pod to many.
4. After the work stops, it waits for the cooldown period (300 seconds by default) before going back to zero.

The way back to zero is the slow one, on purpose:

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
| `azure-servicebus` | Messages per pod | Does not know about sessions: extra pods may do nothing |
| `kafka` | Lag per pod | By default does not go above the partition count |
| `azure-eventhub` | Unprocessed events (from checkpoints) | Partition count; needs a checkpoint store |
| `rabbitmq` | Queue length or message rate | Downstream capacity |
| `cron` | A schedule | Use it to start pods early before known busy times |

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

On QuickCart's fourth Black Friday, scaling only after the load arrived was too slow for the rush at 8 PM. So the platform team added a `cron` trigger that starts consumers early, at 7:30 PM.

**What great candidates add:**
- **Graceful shutdown** (stopping cleanly): when pods are removed, they get SIGTERM (a stop signal). Stop receiving, finish or abandon the current messages within the allowed time, then exit.
- Scaling to zero is a choice between cost and delay for each consumer.

**Red flags:**
- CPU-based autoscaling for consumers.
- A `maxReplicaCount` of 1,000 with no thought for the database.

**Follow-up:** "KEDA scaled the Kafka consumer to 30 pods, but the topic has 12 partitions."
**Answer:** By default, the Kafka scaler does not go above the partition count, exactly because the extra pods would do nothing. Someone may have changed that. Then 18 pods are doing nothing, and every scaling step causes a rebalance. Scale in bigger steps and use cooperative assignment.

**Follow-up:** "Scale-in killed pods mid-message, and customers got duplicate emails. Fix it."
**Answer:** Handle shutdown properly. On SIGTERM:
1. Stop the processor from receiving new messages.
2. Let the current ones finish within `terminationGracePeriodSeconds`.
3. Then exit.

Anything not completed is delivered again. That is fine if sending the email is idempotent (record "receipt sent for QC-20417" before sending, or together with it).

**Follow-up:** "Scaling from zero takes about 45 seconds. Is that acceptable?"
**Answer:** It depends on the flow. For marketing emails, yes. For payments, no. Keep at least one pod (two, in different zones), because the first customer after a quiet time should not wait 45 seconds to be charged. Decide for each consumer, and write the decision down.

---

## Rapid-fire round

Cover the last column, and answer out loud:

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

## Summary

- Say where each guarantee stops.
- Duplicates still happen, so keep consumers idempotent.
- Treat transient and permanent failures differently, and replay with care.
- Scale on backlog, and watch the limits behind the consumers.

## Next steps

- [Interview bank · Principal and system design](#messaging-interview-principal)
- [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures)
- [Chapter 11 · Operations and 3 AM war stories](#messaging-operations)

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
- The original Messaging Systems interview questions and production incidents that this bank expands.

**Next:** [Part 3 · Principal and system design (Q41–Q58)](#messaging-interview-principal)
