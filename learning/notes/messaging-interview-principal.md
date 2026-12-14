---
title: Interview bank · Principal and system design
track: Messaging
date: 2026-12-01
summary: Eighteen principal-level messaging questions, Q41 to Q58, including six full system-design rounds, each with model answers, red flags and hard interviewer follow-ups grounded in QuickCart's journey to 100,000 events a second.
---

## In short

This is the last part of the interview bank, and the hardest. Parts one and two ([Foundational](#messaging-interview-foundational) and [Intermediate and production](#messaging-interview-production)) test whether you know how brokers work and whether you've run them. This part tests something different: **can you make a decision that a whole organisation will live with for five years, and defend it when the interviewer starts pulling threads?**

Twelve principal questions (Q41–Q52) cover hot keys, effectively-once processing, stuck consumer groups, multi-region, schema governance, incidents, cost, testing, hybrid estates, inherited backlogs, Dapr and platform golden paths. Then six full **system-design rounds** (Q53–Q58) walk through QuickCart-sized problems from requirements to a 12-month plan. Every question comes with follow-ups, because at this level the follow-up *is* the interview.

## What changes at principal level

Here's the uncomfortable truth about principal interviews: **nobody is checking whether you know what a partition is.** They assume it. What they're checking is whether you can hold five competing forces in your head at once (correctness, cost, team skills, operational load and time) and pick a path you can explain to a CFO, an SRE and a junior developer in the same meeting.

> **Aha!** A senior engineer answers the question that was asked. A principal engineer first asks whether it's the right question. "Design ordering per customer" often turns out to be "design ordering per order", and that one clarification removes half the system.

### The five lenses your answer is scored on

| Lens | What the interviewer listens for | Weak signal | Strong signal |
|---|---|---|---|
| **Correctness** | Do you know where messages get lost, duplicated or reordered? | "Kafka guarantees exactly-once" | "Exactly-once inside Kafka, effectively-once at the database, and here's the dedupe key" |
| **Operability** | Can someone run this at 3 AM? | A diagram with no alerts | Time-to-drain, DLQ owner, runbook link, the first command you'd type |
| **Economics** | Do you count people, not just VMs? | Infrastructure cost only | Infrastructure + engineers + on-call + the cost of being wrong |
| **Organisation** | Will 40 teams follow it without asking you? | "We'll document it" | A written boundary rule, a template, a CI check and an exceptions process |
| **Reversibility** | Which decisions are one-way doors? | Treats every choice as equal | "Partition count and broker lock-in are one-way; consumer code is two-way" |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>What is it for? What must never happen?"]
  B["2 · Constrain<br/>Numbers: rate, size, retention, RTO, RPO"]
  C["3 · Decide<br/>Shape of traffic → broker → topology"]
  D["4 · Break it<br/>Crash, duplicate, reorder, region loss"]
  E["5 · Operate<br/>Alerts, runbooks, cost, ownership"]
  F["6 · Evolve<br/>Month 1, 6 and 12 · one-way doors named"]
  A --> B --> C --> D --> E --> F
```

Spend the first five minutes of any design round on steps 1 and 2. Interviewers at this level will forgive a missing component; they won't forgive a beautiful architecture for the wrong problem.

> **Watch out!** Don't name a broker in your first two minutes. The moment you say "Kafka" before you've said "100,000 events a second with a 7-year retention requirement", you've told the interviewer you pick tools first and problems second.

### How a 45-minute system-design round usually runs

| Minutes | What you do | What they're checking |
|---|---|---|
| 0–5 | Clarify requirements and non-requirements | Do you prioritise, or treat everything as P0? |
| 5–10 | Capacity maths on the whiteboard | Can you turn a business number into partitions and bytes? |
| 10–25 | Architecture and broker choice | Is every box justified by a requirement? |
| 25–35 | Failure modes | Do you find your own design's weak spots before they do? |
| 35–45 | Operations, cost, rollout and follow-ups | Can this actually ship and be run? |

---

## Part A · Principal questions

### Ordering, correctness and recovery

### Q41. One customer generates 100× the traffic of everyone else. Design an ordering guarantee that survives them.

**Short answer:** First, find the real ordering unit. It's usually per order or per account, not per customer, and keying by `orderId` makes the hot spot disappear. If customer-level ordering is genuinely required, sub-shard the hot customer into a bounded number of ordered lanes, document that relaxation as an explicit trade, and isolate them if their blast radius threatens everyone else.

**Full answer:**

This is **partition skew**, and it's one of the most common self-inflicted Kafka outages. At QuickCart it happened in year 3. A B2B reseller signed up and started pushing bulk orders through the API: about 40× the traffic of the next largest customer. Because the `orders` topic was keyed by `customerId`, every one of their events hashed to partition 7. Lag on partition 7 climbed past two hours; every other partition sat at zero; consumer CPU was low across the fleet. Adding consumers did nothing, because a partition can only be read by one consumer in a group at a time.

> **Aha!** Aggregate lag looked fine. The dashboard that would have caught it was per-partition lag. A hot key is invisible in averages.

**Step 1: challenge the requirement.** Ask "what goes wrong if two events for this customer are processed out of order?" At QuickCart the honest answer was: nothing, as long as events for the *same order* stayed in sequence. `OrderPlaced` must come before `OrderCancelled` for QC-20417, but two different orders from the same reseller don't care about each other. Re-keying by `orderId` spread the reseller across all 120 partitions and the incident ended.

**Step 2: if customer-level ordering is real**, for example an account ledger where every debit and credit must apply in sequence, you have four options:

| Option | How it works | Ordering you keep | Cost |
|---|---|---|---|
| **Re-key to a finer unit** | Key by `orderId` or `accountId:walletId` | Per finer unit | Cheapest; needs a requirement check |
| **Bounded sub-sharding** | Hot customers get `customerId:hash(orderId) % 16` | Per (customer, lane) | Relaxation must be documented and agreed |
| **Dedicated lane** | Hot tenant gets its own topic or queue and consumer fleet | Full, but isolated | Routing complexity; another thing to operate |
| **Sequencer stage** | Parallel ingest, then a stage that orders within a time window | Ordered within the window | Added latency; buffering state |

The sub-sharding code is short, and the danger is that it looks harmless:

```csharp
// Shape only: check names against the package version you install.
static string PartitionKey(Order o, IHotTenantRegistry hot) =>
    hot.IsHot(o.CustomerId)
        ? $"{o.CustomerId}:{(uint)o.OrderId.GetHashCode() % 16}"  // 16 ordered lanes
        : o.CustomerId;
```

> **Watch out!** `string.GetHashCode()` is randomised per process in .NET. Two producers would send the same order to different lanes. Use a stable hash (for example `XxHash32` from `System.IO.Hashing`) for anything that decides placement.

**How each broker expresses the same idea:**

| Broker | Ordering mechanism | Hot-key symptom | Fix |
|---|---|---|---|
| **Kafka / Event Hubs** | Partition key → one partition → one consumer | One partition lags, others idle | Re-key, sub-shard, or a dedicated topic |
| **Service Bus** | `SessionId` → one session → one receiver at a time | One session backs up; session concurrency capped | `SessionId = orderId`, or sub-shard the session id |
| **RabbitMQ** | Single active consumer, or the consistent-hash exchange | One queue's consumer saturates | Consistent-hash across N queues; a dedicated queue for the whale |

**Step 3: protect everyone else.** Even if the hot customer's lane is fine, they can still starve the cluster. Put a per-tenant rate limit at the API (API Management `rate-limit-by-key` on the tenant id) and consider a separate topic with its own consumer group so their backlog can't share fate with retail checkout.

**What great candidates add:**
- They ask about the ordering unit before touching the key.
- They point out that changing a key is itself an ordering hazard. In-flight events for one order can sit on the old and new partitions at once during the cut-over, so you drain or version the switch.
- They add a per-key sequence number and make the consumer assert it's increasing, so a future skew fix that breaks ordering is detected in minutes, not by customer complaints.

**Red flags:**
- "Just add more partitions." That doesn't help a single hot key, and in Kafka it remaps keys and breaks ordering for in-flight work.
- Sub-sharding silently, without telling the business that ordering is now per lane.
- No mention of per-partition lag monitoring.

**Follow-up:** *You can't change the key because 30 downstream consumers depend on it. What now?*
Introduce a new topic with the new key and run both in parallel. A small re-keying stream app (or Azure Stream Analytics / a consumer that republishes) reads `orders.v1` keyed by customer and writes `orders.by-order.v1` keyed by order id. Migrate consumers one at a time, starting with those that suffer most from the skew. Old consumers keep reading the old topic until they move. You pay for double storage for a few weeks; that's the price of not doing a big-bang change to 30 teams.

**Follow-up:** *The whale moves between hot and normal during the day. Does your hot-tenant registry cause reordering?*
Yes, if a customer flips from one lane to sixteen mid-stream, events for one order can land in two lanes. Fix it by making the decision **sticky per order**: the lane is chosen when the order is created and stored on the order, so every later event for that order uses the same key. Or make the hot list change only at a quiet time with a drain step. Never compute the lane from a live, changing signal.

**Follow-up:** *On Service Bus you use sessions keyed by customer. What's the equivalent failure?*
The hot customer's session becomes a single-threaded bottleneck: only one receiver can hold a session lock, so all their messages queue behind each other. Meanwhile `MaxConcurrentSessions` limits how many sessions one processor handles, so other customers' sessions wait for a free slot. The fix is the same: session per order, or sub-shard the session id, and set `MaxConcurrentSessions` from measured throughput rather than the default.

---

### Q42. How do you get exactly-once processing from Kafka into a database?

**Short answer:** You don't. Kafka's transactions cover Kafka-to-Kafka only. What you build is **effectively-once**: write a deterministic message id (or the offset itself) into the database in the *same transaction* as the business effect, with a unique constraint, and commit the Kafka offset only after the database commits. A crash anywhere causes a redelivery that the constraint absorbs.

**Full answer:**

Start by saying the uncomfortable thing clearly, because that's what's being tested. Kafka's idempotent producer stops duplicates *on the write to Kafka*. Kafka transactions plus `isolation.level=read_committed` give genuine exactly-once *within Kafka*: read from one topic, process, write to another, commit the offset, all atomically. That's what Kafka Streams `exactly_once_v2` relies on. But your Azure SQL database is not part of that transaction. The moment a side effect leaves Kafka, you're back to at-least-once delivery plus your own deduplication.

> **Aha!** "Exactly-once" is never a property of a broker. It's a property of the **whole path**, and the weakest link is always the system that isn't the broker.

**The algorithm in plain English:**

1. Read a record. It carries a deterministic id (a business key like `QC-20417:inventory-reserve`, or the `topic-partition-offset` triple).
2. Open a database transaction.
3. Insert the id into `processed_messages` with a **unique constraint**.
4. If the insert fails with a duplicate-key error, this record was already applied. Roll back, move on.
5. Otherwise do the business work **in the same transaction**.
6. Commit. The id and the effect land together or not at all.
7. Commit the Kafka offset **after** the database commit.
8. If you crash between 6 and 7, the record is redelivered and step 4 catches it.

```csharp
// Shape only: check names against the package version you install.
await using var tx = await db.Database.BeginTransactionAsync(ct);
try
{
    db.ProcessedMessages.Add(new ProcessedMessage(messageId, DateTime.UtcNow));
    await db.SaveChangesAsync(ct);                 // step 3
}
catch (DbUpdateException ex) when (ex.IsUniqueViolation())
{
    await tx.RollbackAsync(ct);                    // step 4: already done
    consumer.StoreOffset(result);
    return;
}

await reservations.ReserveAsync(evt, ct);          // step 5: same DbContext, same transaction
await db.SaveChangesAsync(ct);
await tx.CommitAsync(ct);                          // step 6
consumer.StoreOffset(result);                      // step 7: auto-commit flushes stored offsets
```

**The cleaner variant: store the offset in the database.** Keep a table `consumer_positions(topic, partition, next_offset)` and update it in the same transaction as the business write. On startup, `Assign` the partitions and `Seek` to the stored offsets instead of trusting Kafka's committed offsets. Now the database is the single source of truth for both "what happened" and "where am I", and the dedupe table disappears. The cost: you use `Assign` rather than `Subscribe`, so you manage partition assignment yourself (or handle the rebalance callbacks very carefully).

| Approach | What it protects | Trade-off |
|---|---|---|
| **Dedupe table by message id** | Duplicates from redelivery, replay and producer retries (if the id is a business key) | Table grows; needs a retention job |
| **Offset stored in the DB** | Redelivery after crash; exact resume point | Gives up automatic rebalancing; replay from another source isn't deduped |
| **Natural idempotency** (`UPSERT` with version check) | Any duplicate, if the operation is "set state to X at version N" | Only works for state-setting operations, not increments |
| **Kafka transactions** | Kafka-to-Kafka read-process-write | Doesn't reach the database at all |

> **Watch out!** The order of steps 3 and 5 matters more than people think. If you record the id in a *separate* transaction before doing the work, a crash between the two marks work as done that never happened. That's strictly worse than a duplicate: it's silent data loss.

**What great candidates add:**
- They choose a **business key** for the dedupe id rather than the offset, so the same logical event replayed from a different topic (after a migration, say) is still deduplicated.
- They mention a retention window for the dedupe table, sized from the longest possible redelivery gap (replay window plus offset retention).
- They note that Service Bus and RabbitMQ need exactly the same pattern. Service Bus duplicate detection only covers the *send* side within its window, and RabbitMQ has no dedupe at all.

**Red flags:**
- "Turn on `enable.idempotence` and you're exactly-once." That only covers producer retries.
- Committing the offset before the database write.
- Relying on Kafka transactions for an external side effect.

**Follow-up:** *Your consumer calls an external payment API, not a database. Now what?*
You can't put PayGate in your transaction, so you push idempotency to the provider: send a deterministic idempotency key (`QC-20417:capture`) on every attempt, so PayGate returns the original result on a retry. Locally, record the attempt *before* calling and the outcome *after*, and treat "called but no response" as **unknown**, not failed. An unknown outcome triggers a status query to the provider, never a blind retry with a new key.

**Follow-up:** *A rebalance happens mid-batch. What can go wrong with stored offsets?*
With `Subscribe`, partitions can be revoked while you're halfway through a batch. If you commit offsets for records you haven't finished, those are lost; if you don't commit what you did finish, they're redelivered (fine, the dedupe catches them). Commit only completed work in the partitions-revoked handler, and with the cooperative-sticky assignor you only lose the partitions actually being moved, not all of them.

**Follow-up:** *The dedupe table has 4 billion rows and inserts are slowing checkout. What do you do?*
Partition the table by date and drop old partitions instead of deleting rows. Keep only a window that covers the realistic redelivery gap (say 14–30 days, set from offset retention and replay policy). Consider a hash-sharded key and make sure the unique index is the clustered key, so the existence check is one seek. If the volume is truly enormous, move dedupe to Cosmos DB with a TTL on the item. The point to make: the dedupe store is a production database with capacity planning, not an afterthought.

---

### Q43. A consumer group is stuck. Walk me through your diagnosis.

**Short answer:** First prove it's *stuck* rather than *slow*: compare committed offsets twice, 30 seconds apart. Then check, in order: a rebalance loop (processing longer than `max.poll.interval.ms`), a poison record wedging one partition, a hung downstream call, liveness probes killing healthy pods, and a group with no active members. Capture the bad record before you skip anything.

**Full answer:**

It's 02:40 on a Saturday. Chetan's pager says `inventory-reserver lag > 15 min time-to-drain`. The first thing a principal does is **not** restart anything. Restarts destroy evidence, and in Kafka they often make a rebalance problem worse.

**Step 1: stuck or slow?** They look identical on a lag graph and have opposite fixes.

```bash
# Run twice, 30 seconds apart, and compare CURRENT-OFFSET per partition.
kafka-consumer-groups.sh --bootstrap-server $BS --describe --group inventory-reserver
```

| What you see between the two runs | Diagnosis | Next move |
|---|---|---|
| Offsets not moving on any partition | **Stuck** | Look for a rebalance loop or a hang |
| Moving, but slower than the topic grows | **Too slow** | Scale out (up to partition count) or speed up processing |
| Moving on all but one or two partitions | **Skew or poison** | Read the exact record at the stuck offset |
| `CONSUMER-ID` column empty | **No active members** | The group is dead: crashed pods, bad config, auth failure |
| State stuck in `PreparingRebalance` | **One member holding the group hostage** | Find the member that won't rejoin |

**Step 2: rebalance loop?** It's the most common cause and the least obvious one.

```bash
kubectl logs deploy/inventory-reserver --since=10m | grep -iE "rebalanc|revoked|assigned|poll interval"
```

Repeated revoked/assigned cycles every few seconds mean a consumer took longer than `max.poll.interval.ms` between polls, was kicked out, rejoined and lost its work. Every member gets dragged through each rebalance. At QuickCart this happened when a downstream inventory call slowed from 50 ms to 8 seconds and a batch of 500 records took over five minutes. The fix is to process fewer records per poll (`max.poll.records`), raise `max.poll.interval.ms`, or move slow work off the poll thread. The fix is **not** raising `session.timeout.ms`, which governs heartbeats, a different thread.

> **Aha!** On Event Hubs with the .NET `EventProcessorClient`, the same disease shows up as partition ownership flapping between processors. Same root cause: processing outlives the ownership lease.

**Step 3: a poison record?** If one partition is frozen at the same offset, read that exact record without joining the group:

```bash
kafka-console-consumer.sh --bootstrap-server $BS --topic inventory.v1 \
  --partition 7 --offset 1044235 --max-messages 1 --property print.headers=true
```

A record that throws on deserialisation, every time, wedges the partition forever because Kafka has no built-in dead-letter queue. The consumer must catch, park the record in a `*.dlq` topic with headers describing the failure, and move on.

**Step 4: the rest of the checklist, in order:**
1. **Thread dump** of a consumer pod: is the poll thread blocked on a lock, a sync-over-async call or an HTTP client with no timeout?
2. **Pod restarts** climbing: the liveness probe may be killing healthy-but-busy consumers. A liveness probe should check "is the process alive", not "did I process a message recently".
3. **Committed offsets disappeared** after an idle period: offset retention expired, and `auto.offset.reset` sent the group to `earliest` (a replay flood) or `latest` (silent skip).
4. **Broker side**: under-replicated or offline partitions, or a quota throttling this client.

**Step 5: only now, act.** Capture the bad record (to blob storage or the DLQ topic), then skip past it. Resetting offsets requires the group to have no active members, so you scale the deployment to zero first:

```bash
kubectl scale deploy/inventory-reserver --replicas=0
kafka-consumer-groups.sh --bootstrap-server $BS --group inventory-reserver \
  --topic inventory.v1:7 --reset-offsets --to-offset 1044236 --execute
kubectl scale deploy/inventory-reserver --replicas=12
```

**How it looks on the other brokers:**

| Broker | "Stuck" usually means | First command |
|---|---|---|
| **Service Bus** | Lock expiry storm (processing longer than lock duration), or sessions all locked by dead receivers | Check `DeliveryCount` climbing and `ActiveMessages` flat in Azure Monitor |
| **RabbitMQ** | Prefetch exhausted by unacked messages, `consumer_timeout` cancelling consumers, or blocked publishers upstream | `rabbitmqctl list_queues name messages_unacknowledged consumers consumer_utilisation` |
| **Event Hubs** | Ownership flapping, or a checkpoint store (Blob) permission failure | Processor logs for ownership claims and checkpoint errors |

**What great candidates add:**
- They state the **customer impact** first ("inventory reservations are delayed, checkout still accepts orders because of the outbox") so the incident gets the right severity.
- They give the incident commander a **time-to-drain** number, not a lag number.
- They file the follow-up that would have caught it earlier: an alert on rebalance rate, and a per-partition "offset not moving for 5 minutes" alert.

**Red flags:**
- Restarting everything first.
- Skipping offsets without capturing the record.
- Raising `session.timeout.ms` to fix a slow processing loop.

**Follow-up:** *You've skipped the poison record. How do you make sure it's not just lost?*
It's not skipped into the void: it's in the DLQ topic with the original topic, partition, offset, exception type and stack trace as headers. A DLQ has an owner, an alert (depth > 0 for 15 minutes) and a replay tool. Once the bug is fixed, you replay that record through the fixed consumer, which is safe because the consumer is idempotent.

**Follow-up:** *Lag is climbing on all partitions and you're already at one consumer per partition. Now what?*
You've hit the partition-count ceiling, so more pods won't help. Options in order of speed: make each record cheaper (batch the downstream writes, cache reference data, drop unnecessary synchronous calls); add parallelism *inside* a consumer by processing different keys concurrently while keeping per-key order (a keyed work-queue per partition); or shed non-critical work. Increasing partitions is the slow, risky option because it remaps keys. If you do it, drain first.

**Follow-up:** *It turns out the group was fine; the producer stopped. How would you have known faster?*
Monitor the *outcome*: an alert on "no new records on `orders.v1` for 2 minutes during business hours" or a drop in orders per minute compared with the same time last week. Lag alerts only tell you consumers are behind; they're blind to a producer that's silently stopped.

---

### Multi-region and governance

### Q44. Design multi-region messaging for QuickCart. Active-active or active-passive?

**Short answer:** Start with what multi-region is *for*: latency, disaster recovery or data residency each give a different answer. For QuickCart the design that works is independent brokers per region, regional ownership of writes, async replication only for what other regions must read, a single global authority for genuinely contended resources like scarce inventory, and failover by routing. State the RPO honestly: with async replication it's never zero.

**Full answer:**

QuickCart sells in the EU, US and APAC. In year 3 the board asked for "active-active everything". Your job in the interview is to turn that slogan into decisions.

**Step 1: what is it for?**

| Goal | What it really needs | Typical pattern |
|---|---|---|
| **Low latency** for local customers | Writes served in the customer's region | Active-active with regional ownership |
| **Disaster recovery** | A second region that can take over | Active-passive or active-active, with a tested failover |
| **Data residency** (EU data stays in EU) | Data that never leaves its region | Independent regions; only anonymised or aggregate data crosses |

QuickCart needed all three, with an agreed **RTO of 15 minutes and RPO of 60 seconds** for order data.

**Step 2: compare the two models honestly.**

| | Active-passive | Active-active |
|---|---|---|
| Who serves traffic | One region; the other waits | Every region |
| Conflicts | None | **Your problem** |
| RTO | Minutes, if the failover works | Near zero for routing; data catch-up still takes time |
| RPO | Replication lag | Replication lag (still non-zero) |
| Wasted capacity | The standby | Little |
| Biggest risk | Failover is rarely tested, so it doesn't work | Two regions writing the same thing |

**Step 3: the design that works.**

```mermaid
flowchart TB
  FD["Azure Front Door<br/>routes each customer to a home region"]
  subgraph EU["EU West · owns EU customers"]
    EUAPI["Order API + outbox"]
    EUSB["Service Bus EU<br/>commands"]
    EUEH["Event Hubs EU<br/>order events"]
  end
  subgraph US["US East · owns US customers"]
    USAPI["Order API + outbox"]
    USSB["Service Bus US<br/>commands"]
    USEH["Event Hubs US<br/>order events"]
  end
  INV["Inventory authority<br/>one region owns each scarce SKU"]
  LAKE["Analytics lake<br/>replicated, read-only"]
  FD --> EUAPI
  FD --> USAPI
  EUAPI --> EUSB
  EUAPI --> EUEH
  USAPI --> USSB
  USAPI --> USEH
  EUSB --> INV
  USSB --> INV
  EUEH -.->|"async copy"| LAKE
  USEH -.->|"async copy"| LAKE
```

1. **Independent brokers per region.** Never stretch one Kafka or RabbitMQ cluster across regions; inter-region latency breaks quorum behaviour and causes false partitions.
2. **Regional ownership of writes.** A customer has a home region and that region owns their orders. No two regions write the same aggregate, so there's nothing to conflict.
3. **Async replication only for read-only views.** Analytics and search indexes get copies; operational commands don't need to cross.
4. **A global authority for contended resources.** Inventory for scarce SKUs is owned by exactly one region. A cross-region reservation is a synchronous call, and the extra latency is worth it because double-selling the last console costs more than 80 ms.
5. **Failover by routing.** If EU dies, Front Door sends EU customers to US. Their in-flight EU work resumes when EU returns, or is replayed from the outbox. Idempotency absorbs the duplicates that failover always produces.

**Per broker:**

| Broker | Cross-region tools | What to know |
|---|---|---|
| **Service Bus** | **Geo-Disaster Recovery** (metadata only) and **Geo-Replication** on Premium (metadata and data; check current support for partitioned namespaces) | Geo-DR alone loses in-flight messages on failover. Geo-Replication replicates data, but it's still a primary/secondary model, so you plan for promotion and test it. |
| **Kafka** | MirrorMaker 2, or Confluent Cluster Linking | Offsets are translated, not identical, so a failed-over consumer resumes approximately. Design for duplicates. |
| **Event Hubs** | Geo-DR alias (metadata), and geo-replication features (check current status) | Same principle: know whether data or only configuration moves. |
| **RabbitMQ** | Federation or Shovel between independent clusters | Never a stretched cluster. |

> **Production war story:** In a year-3 DR drill, QuickCart failed over a Service Bus namespace using Geo-DR and about 3,000 in-flight messages vanished. The documentation was clear (metadata only), but the team had assumed otherwise. They recovered by replaying from the order outbox, which only worked because the outbox existed. Afterwards, the RPO was written down as "in-flight message count at failover" and the design moved to independent regional namespaces.

**What great candidates add:**
- They say the RPO out loud: "async replication means RPO is non-zero; zero RPO across regions needs synchronous replication, and the latency cost is usually unacceptable."
- They insist on a **scheduled failover drill** and an alert on replication lag (not connector state).
- They handle data residency explicitly: EU personal data doesn't get mirrored to US just because it's convenient.

**Red flags:**
- "Active-active, and the broker handles conflicts." No broker resolves business conflicts for you.
- A single cluster stretched across regions.
- Claiming Service Bus Geo-DR protects messages.

**Follow-up:** *The EU region is down during Black Friday. What happens to in-flight orders?*
Orders already committed to the EU database (with their outbox rows) are safe but stuck until EU returns, unless the database itself is geo-replicated and you promote the replica. New EU customers are routed to US by Front Door and placed there, so they get a slower but working checkout. Payment commands for EU orders already in the EU Service Bus wait, and you tell customers "payment confirming" rather than failing the order. When EU returns, the outbox drains, consumers process the backlog and idempotency absorbs any duplicates from customers who retried. The honest risk to state: a customer who retried in US may now have two orders, so you need a duplicate-order check on the customer's cart id.

**Follow-up:** *Two regions both sell the last unit of a scarce SKU during a partition. How do you prevent or fix it?*
Prevent it by giving each scarce SKU a single owning region and making reservations a synchronous call to the owner. During a network partition, the non-owning region can't reserve, so it either queues the order as "pending stock confirmation" or offers it as a backorder. That trades availability for correctness, deliberately, for about 2% of SKUs. For the other 98%, accept eventual consistency, reconcile and handle the rare oversell with a polite email and a voucher.

**Follow-up:** *How would you prove your RPO of 60 seconds is real?*
Measure it continuously: write a heartbeat event every 10 seconds in each region and alert when the replicated copy in the other region is more than 60 seconds old. Then prove it in a drill: cut replication, write known records, fail over and count what's missing. An RPO you haven't measured is a wish.

---

### Q45. Forty teams publish events. How do you govern schema evolution so nobody breaks anybody at 2 AM?

**Short answer:** Make the safe path automatic: a schema registry or contract repository with a compatibility rule (backward or full), a CI check that fails a pull request on breaking changes, producers owning their schemas, consumer-driven contract tests for critical flows, version headers, and a deprecation policy with dates. Add a human review only for *semantic* changes, which no tool can detect.

**Full answer:**

In year 4 a QuickCart producer renamed `totalAmount` to `orderTotal` at 2 AM. Fourteen consumers broke. Nobody had done anything "wrong" by the rules that existed, because there were no rules. Governance at principal level is about making the right thing the easy thing.

**The rules of safe change:**

| Change | Safe? | Why |
|---|---|---|
| Add an optional field with a default | ✅ | Old consumers ignore it; new consumers handle its absence |
| Add a required field | ❌ | Old messages (and replays) don't have it |
| Remove a field | ⚠️ | Only after proving no consumer reads it |
| Rename a field | ❌ | It's a remove plus an add |
| Widen a type (int32 → int64) | ✅ in most formats | Check your serialiser |
| **Change a field's meaning** | ❌❌ | No tool detects it, and every consumer breaks quietly |

**The governance stack:**

1. **Producer owns the schema.** Each event type has one owning team, recorded in the event catalog.
2. **A registry or contract repo.** On Kafka or Event Hubs, use a schema registry (Azure Schema Registry in Event Hubs, or Confluent Schema Registry) with Avro, Protobuf or JSON Schema, and compatibility set to `BACKWARD` or `FULL`. On Service Bus or RabbitMQ, keep JSON Schemas in a shared contracts repository.
3. **A CI gate.** Every pull request that touches a schema runs a compatibility check against the latest registered version. Breaking changes fail the build unless the event's major version changes.
4. **Version in the envelope.** Put `schema-version` (or the CloudEvents `dataschema`) in a header or application property, not only in the body, so a consumer can route by version without deserialising.
5. **Majors are new events.** A breaking change publishes `order.placed.v2` alongside `v1`. Consumers migrate, then `v1` is retired on a published date.
6. **Consumer-driven contract tests** for money paths: consumers publish the fields they depend on, and the producer's pipeline verifies them (message pacts in Pact are one way).
7. **An event catalog** (AsyncAPI documents, or a simple catalogue page) listing owner, schema, consumers, retention and status.

```mermaid
flowchart TB
  PR["Producer pull request<br/>changes a schema"]
  CHECK["CI compatibility check<br/>against registry"]
  OK["Compatible<br/>publish new minor version"]
  BREAK["Breaking<br/>build fails"]
  MAJOR["New major event v2<br/>published alongside v1"]
  MIG["Consumers migrate<br/>tracked in catalog"]
  RETIRE["v1 retired on<br/>announced date"]
  PR --> CHECK
  CHECK -->|"passes"| OK
  CHECK -->|"fails"| BREAK
  BREAK --> MAJOR --> MIG --> RETIRE
```

> **Aha!** On Kafka, **retention length is a compatibility constraint**. If a consumer deployed today can replay events written 7 days (or 7 years) ago, every schema in that window must still be readable. Almost nobody writes that down.

**What great candidates add:**
- A semantic-change review: changing `status` from an enum to free text passes every schema check and breaks everything. Changes to meaning need a named reviewer from the top consumers.
- The **tolerant reader** rule for consumers: ignore unknown fields, don't fail on optional ones missing.
- Upcasters: a consumer-side function that turns `v1` into the `v2` shape so business code handles one version.

**Red flags:**
- "We'll tell everyone in Slack."
- A central architecture team approving every schema by hand. It doesn't scale to 40 teams and it slows everyone down.
- No plan for replayed old events.

**Follow-up:** *A team needs a breaking change urgently for a regulatory deadline. Your process says 90 days of dual publishing. What do you do?*
Process serves the business, so you shorten the window, but you don't skip the steps. Publish `v2` alongside `v1` immediately, use the catalog to list every `v1` consumer, contact each owner directly, and track migration daily. If some consumers can't move in time, a small adapter that reads `v2` and republishes `v1` buys them time without blocking the producer. Record the exception and its expiry date.

**Follow-up:** *How do you find out which consumers actually read a field before you remove it?*
Ask the catalog first, but don't trust it alone. Instrument consumers: the shared serialisation library can log (as a metric, not content) which fields each consumer accesses, or you run consumer contract tests that declare the fields they use. As a last resort, publish with the field set to a sentinel in a test environment and see what breaks. Removal happens only when the evidence is in.

**Follow-up:** *Service Bus has no schema registry. Does that matter?*
Less than people think. The registry's value is the compatibility check at build time, and you can run that from a contracts repository in CI regardless of the broker. What you lose is broker-side enforcement at publish time, so a misbehaving producer can still publish garbage. Mitigate with a shared publishing library that validates against the schema before sending, and with consumers that dead-letter invalid messages with a clear reason.

---

### Operations and economics

### Q46. Every RabbitMQ publisher in the cluster has stopped. Walk me through the incident.

**Short answer:** Recognise it: publishers stall everywhere while consumers keep working, and the broker reports healthy. That's a memory or disk alarm deliberately blocking publishers. Find the queue holding the memory, drain it by scaling its consumers, buy temporary headroom only if needed, and afterwards bound every queue with `x-max-length` and `x-overflow: reject-publish` so one workload's backlog can never block the whole cluster again.

**Full answer:**

Black Friday, year 3. NorthStar's warehouse services (inherited with the acquisition) run on RabbitMQ. At 19:12 every service that publishes starts timing out: order hand-offs to the warehouse, label printing, everything. Consumers are happily working. The broker's health check is green. The first instinct is "RabbitMQ is down". It isn't. It's **protecting itself**.

> **Aha!** When RabbitMQ's memory use crosses its high watermark (or free disk drops below its limit), it blocks **every publishing connection in the cluster**, not just the one causing the problem. A GPS-scan backlog can stop checkout.

**Minute by minute:**

```bash
rabbitmqctl status | grep -A5 -E "memory|disk_free"          # which alarm?
rabbitmqctl list_connections name state | grep -c blocked     # how many publishers blocked?
rabbitmqctl list_queues name messages memory consumers consumer_utilisation \
  | sort -k3 -rn | head -10                                    # who holds the memory?
```

The last command names the culprit. At NorthStar it was `scanner.telemetry` with 12 million messages: its consumer deployment had been accidentally scaled to zero during an earlier change.

**Then, in order:**

1. **Drain the big queue.** Scale its consumers. This is the real fix.
2. **Buy headroom only if needed.** Temporarily raise the memory watermark (for example to 0.75 of RAM) with a reminder to revert. A permanently raised watermark turns the next incident into an out-of-memory kill, which is worse than a block.
3. **Free disk** if that was the alarm: expand the volume.
4. **Purge a non-critical queue** only with a business owner's sign-off, because it destroys data.

**Prevention, the part that matters:**

```bash
rabbitmqctl set_policy bounded-queues "^(?!amq\.).*" \
  '{"max-length": 1000000, "overflow": "reject-publish"}' --apply-to queues
```

Now an overgrown queue rejects publishes *to itself* (the publisher gets a nack via publisher confirms and can retry or alert), instead of blocking the cluster. Add alerts on `connections_blocked > 0` and on memory approaching the watermark.

**The same failure on other brokers:**

| Broker | Equivalent "one workload hurts everyone" failure | Guardrail |
|---|---|---|
| **RabbitMQ** | Memory or disk alarm blocks all publishers | Bounded queues, `reject-publish`, separate vhosts or clusters for telemetry |
| **Service Bus** | One noisy entity drives namespace CPU, everyone is throttled (`ServerBusy`) | Separate namespaces for firehose vs commands; alert on namespace CPU |
| **Kafka** | One topic fills broker disks; brokers go down | Per-topic retention by size and time, quotas per client, disk-growth forecasting |

**What great candidates add:**
- They ask *why the queue was deep*. If the answer is "we keep 30 days of telemetry in it", RabbitMQ is being used as an archive, and the long-term fix is moving that workload to a stream (RabbitMQ streams, Event Hubs or Kafka).
- They separate telemetry from critical commands so the blast radius is structurally smaller.
- They note that publishers must use **publisher confirms** to learn about rejections; fire-and-forget publishers will lose data silently.

**Red flags:**
- Restarting the cluster.
- Raising the watermark permanently.
- Not knowing that blocking is cluster-wide.

**Follow-up:** *You set `reject-publish`. Now the warehouse publisher gets nacks during peak. Isn't that just moving the outage?*
It moves it to the right place. Instead of every service being blocked by one backlog, the one producer whose queue is full gets a clear signal. That producer should have its own backpressure plan: write to its local outbox and retry later, shed low-value messages, or alert. Checkout keeps working. Bounded failure is the whole point.

**Follow-up:** *The alarm was disk, not memory. What's different?*
Disk alarms usually mean a quorum queue or stream's log is growing faster than it's truncated, or the disk was simply too small. The fix is to expand storage (on AKS, grow the persistent volume) and find the queue or stream holding the most data. Streams need retention by size or age set explicitly. And you check whether the disk limit itself is set sensibly relative to RAM.

**Follow-up:** *Why didn't the broker's health check catch this?*
Because the broker *was* healthy; it was doing exactly what it's designed to do. That's the lesson: monitor outcomes (publish latency, blocked connections, messages flowing end to end), not just component health.

---

### Q47. Compare the real cost of 50,000 messages a second on Service Bus, Event Hubs, Kafka and RabbitMQ.

**Short answer:** Model it in the right units for each product (operations on Service Bus Standard, messaging units on Premium, throughput or processing units on Event Hubs, brokers plus storage plus engineers on self-hosted Kafka or RabbitMQ), include data transfer and retention, and always add the engineering and on-call cost. At this volume Service Bus is usually the wrong tool, Event Hubs or Kafka fits the firehose, and the managed-versus-self-hosted crossover is roughly one engineer's salary.

**Full answer:**

The CFO asked QuickCart this question in year 3. The trap is to open the pricing page and multiply. A principal answer is a **method**, because prices change and the interviewer wants to see you won't be fooled by the wrong unit.

**Step 1: describe the workload precisely.**
- 50,000 messages/sec average, or peak? (QuickCart: 8,000 on a normal Tuesday, 100,000 on Black Friday.)
- Average message size? (1 KB → 50 MB/s at 50k/sec.)
- How many independent readers? (Fan-out multiplies reads.)
- Retention and replay? (Days, months or years.)
- Regions and replication?

**Step 2: price in each product's real unit.**

| Option | Unit you pay for | Hidden multiplier | Fit at 50k/sec |
|---|---|---|---|
| **Service Bus Standard** | Operations (send, receive, complete, even empty receives) | One message to a topic with 3 subscriptions, completed = 1 send + 3 deliveries + 3 completions ≈ **7 operations** | Poor: throttling and a surprising bill |
| **Service Bus Premium** | Messaging units, in steps (1, 2, 4, 8, 16) | The step function: going from 8 to 16 doubles the bill | Command traffic yes; firehose usually no |
| **Event Hubs** | Throughput units (Standard), processing units (Premium) or capacity units (Dedicated) | Ingress *and* egress limits; each consumer group reads the full stream | Designed for this |
| **Kafka, self-hosted on AKS** | VMs, disks, cross-zone and cross-region transfer | **Engineers**: a serious cluster is 0.5–1.5 FTE | Yes, with an ops team |
| **Kafka, managed (Confluent Cloud on Azure)** | Cluster units, throughput, storage, connectors, egress | Connectors and networking | Yes, low ops |
| **RabbitMQ, self-hosted** | VMs, disks, engineers | Sharding across clusters beyond its comfortable rate | Strained for sustained persistent firehose |

> **Production war story:** A QuickCart team put clickstream on Service Bus Standard: 8,000 events/sec into a topic with six subscriptions. Each event cost 1 send + 6 deliveries + 6 completions = **13 operations**, so they were billed for roughly 13 times what they'd modelled, with constant throttling on top. Finance found it three months later. Moving the stream to Event Hubs cut that line item to a small fraction. The lesson: **model operations, not messages.**

**Step 3: add what the spreadsheet forgets.**

| Cost | Why it's forgotten | How to include it |
|---|---|---|
| **Engineering time** | It's in a different budget | FTE × loaded salary ÷ 12 |
| **On-call** | It feels free | Rotation size × stipend × fatigue risk |
| **Cross-zone and cross-region transfer** | Replication factor 3 quietly triples writes across zones | GB/month × transfer rate |
| **Retention storage** | Grows every day | Daily volume × retention × replication, with lifecycle tiers |
| **Peak sizing** | You pay for Black Friday all year | Managed services that scale by config vs clusters that take hours to rebalance |
| **Time to production** | A delay has a revenue cost | Months to production × value of the feature |

**Step 4: decide by crossover, not by line item.** In the repo's case study, self-hosted Kafka looked cheaper on infrastructure, but adding 1.5 engineers reversed the result: the fully managed Event Hubs plus Service Bus design came out cheaper overall *and* reached production about two months sooner. Treat those as illustrative, not quotes; the point is the shape of the comparison.

**What great candidates add:**
- They refuse to quote prices without a date and a source, and use the Azure pricing calculator live.
- They model **peak versus steady state** separately and consider scaling capacity seasonally.
- They name the decision driver: "if we already have a strong Kafka team, self-hosting is rational; if not, the managed option is cheaper once people are counted."

**Red flags:**
- Counting messages instead of operations on Service Bus Standard.
- Leaving out engineering time.
- Quoting a price from memory as if it were current.

**Follow-up:** *The CFO says the messaging bill doubled last month. What do you do in the first week?*
Day 1: break the bill down by resource and meter in Cost Management, and find which line moved. Day 2: correlate with traffic and deployments; a doubled bill with flat traffic usually means a step change (Premium went from 4 to 8 messaging units), a misbehaving client (empty receive loops on Standard, a retry storm) or a new consumer group re-reading a stream. Day 3–4: fix the cause, add a per-resource budget alert, and model the right unit going forward. Day 5: report back with the cause, the fix, and the guardrail that prevents a repeat.

**Follow-up:** *Why is "messaging units double the cost" a design concern, not just a finance concern?*
Because a step function changes when you scale and how you protect peaks. You pre-scale before known events (Black Friday), set a leading alert on namespace CPU rather than reacting to throttling, and you may split workloads across namespaces so a single noisy workload doesn't force the whole namespace up a step.

**Follow-up:** *When is self-hosting Kafka the right call despite all this?*
When you already have the skills and people, you need features the managed options don't give you (full Kafka Connect and Streams ecosystems, specific configuration control, very long tiered retention at your own storage prices), you have data-sovereignty constraints that rule out a vendor, or you operate at a scale where the managed premium is larger than a team's cost.

---

### Q48. How would you test a messaging system before it goes to production?

**Short answer:** Four layers: functional tests with real brokers in containers or a dev namespace; an explicit **duplicate-delivery test** for every consumer; load and soak tests at twice peak for hours, measuring end-to-end latency percentiles and lag stability; and chaos tests that kill brokers and consumers, slow dependencies and inject poison messages. Then test the *operations*: run the runbooks, the DLQ replay and a failover drill as if they were code.

**Full answer:**

> **Aha!** Nobody discovers a broken idempotency check by accident in testing. They discover it as a double charge in production. If the duplicate-delivery test doesn't exist, the property doesn't hold.

**Layer 1: functional.**

| Broker | Local option | Watch out |
|---|---|---|
| **Kafka** | Testcontainers (a real broker in Docker) | Use the same client config as production |
| **RabbitMQ** | Testcontainers or a Docker container with the management plugin | Test with quorum queues, not classic defaults |
| **Service Bus** | The Service Bus emulator (check status and feature coverage), or a real dev namespace | Features like sessions, transactions or some filters may need a real namespace |
| **Event Hubs** | The Event Hubs emulator (check status), or a real namespace | Checkpoint store behaviour needs real Blob storage or Azurite |

**Layer 2: the correctness tests that must exist.**
- **Deliver twice, assert one effect.** For every consumer that changes money, stock or customer-visible state.
- **Out-of-order delivery.** Deliver `OrderCancelled` before `OrderPlaced`; assert the consumer handles it (waits, parks or uses a version check).
- **Poison message.** Assert it reaches the DLQ within the configured attempts and the queue or partition keeps moving.
- **Outbox crash points.** Kill the relay after publish but before marking sent; assert the duplicate is absorbed downstream.

**Layer 3: load and soak.**
- Load to **2× the known peak** for at least an hour (QuickCart tested 200k events/sec for four hours before its first Black Friday on the new platform).
- Measure **p99 end-to-end latency** from publish to effect, not broker throughput averages.
- Watch **lag stability**: lag that rises and falls is fine; lag that trends upward is a capacity failure.
- Soak at 30% load for 24–72 hours to find connection leaks, memory creep, offset retention surprises and certificate expiry.
- Use Azure Load Testing (JMeter or Locust scripts) to drive the API, and broker-native perf tools for raw broker limits.

**Layer 4: chaos.** Azure Chaos Studio can kill pods, stress CPU or add network latency; for brokers you also script your own faults.

| Fault | Pass criteria |
|---|---|
| Kill one Kafka broker mid-load | Writes continue (`min.insync.replicas` met) |
| Kill two brokers holding one partition | Writes rejected loudly, never silently lost |
| Kill a consumer mid-message | Redelivered, deduplicated, one effect |
| Slow the payment provider to 30 seconds | Locks renew or are long enough; no rebalance storm; no duplicate captures |
| Inject a poison message | Dead-lettered; flow continues |
| Fill a broker disk | Degrades and alerts; doesn't drop data silently |
| Fail a whole region | RTO and RPO met |

> **Watch out!** "Slow a dependency to 30 seconds" finds more production bugs than everything else combined. It triggers lock expiry on Service Bus, rebalances on Kafka and `consumer_timeout` cancellations on RabbitMQ, all at once.

**Layer 5: test the operations.** Can an on-call engineer follow the runbook? Does the DLQ alert actually fire? Does the replay tool replay into the right queue? Does the failover drill finish inside the RTO? Run these as scheduled exercises (game days) with a timer.

**What great candidates add:**
- Tests run against **production-like configuration** (lock durations, prefetch, partition counts), because defaults hide the bugs.
- Contract tests between producers and consumers in CI.
- A **shadow mode** before go-live: new consumers process real traffic and compare outputs, but don't write.

**Red flags:**
- "We have unit tests with mocked brokers."
- Load testing only for throughput, never for latency percentiles or lag trend.
- No chaos or failover testing.

**Follow-up:** *What happens if your outbox relay crashes right after publishing to Service Bus, before marking the row as sent?*
On restart the relay sees the row as unsent and publishes it again, so the message is duplicated. Two layers absorb it: set the Service Bus `MessageId` to the outbox row id with duplicate detection enabled on the entity, which drops the resend if it's within the detection window; and the consumer is idempotent anyway, which covers anything outside the window. The test proves it: kill the relay at exactly that point and assert one downstream effect.

**Follow-up:** *How do you load test a dependency you don't control, like PayGate?*
You don't load test their production. You stand up a simulator that mimics their API, latencies, error rates and rate limits (from their documentation and your production telemetry), and you use their sandbox only for functional checks. The simulator also lets you inject the failures that matter: timeouts with unknown outcome, 429s and slow responses.

**Follow-up:** *Your load test passes but production still falls over at peak. What did the test miss?*
Usually one of: the data shape (real traffic has hot keys; the test used random keys), the cache state (tests ran warm, production started cold), the dependency behaviour (the real provider throttled you), or the time dimension (the test ran 20 minutes; production ran four hours and a slow leak caught up). The fix is to replay sampled production traffic shapes and run longer.

---

### Estate design

### Q49. When would you deliberately run two brokers, and how do you stop it becoming a mess?

**Short answer:** When the system has two genuinely different shapes of traffic: a **firehose** of facts many services observe and might replay (Kafka or Event Hubs), and **commands** with one owner, retries, scheduling and a dead-letter path (Service Bus or RabbitMQ). Keep it sane with a written boundary rule, one team owning the bridge, an idempotent copy-not-move bridge, and an honest count of the doubled operational cost.

**Full answer:**

By year 3 QuickCart had both shapes. Order events, clickstream and inventory changes ran at up to 100,000 a second, were read by a dozen services and fed a 7-year analytics lake. Payment captures, stock reservations and notifications ran at about 3,000 a second and each had exactly one owner who needed retries, scheduled reminders and a dead-letter queue.

Forcing both onto one broker means rebuilding the other broker's strengths in application code:

| If you force… | …onto | You end up rebuilding |
|---|---|---|
| Commands | Kafka | Retry with backoff, scheduling, per-message DLQ, delayed redelivery (2–3 weeks of work, then forever maintenance) |
| Firehose | Service Bus | Replay, cheap fan-out to many readers, long retention, and a very large bill |
| Firehose | RabbitMQ | Long retention and replay (streams help, but not to 7 years) and protection from memory alarms |

**The four rules:**

1. **Write the boundary down** so a new engineer can apply it without asking: *"An event many services observe and anyone might replay → Event Hubs/Kafka. A command with one owner, retry semantics and a dead-letter path → Service Bus."*
2. **One team owns the bridge.** The component that turns `OrderPlaced` facts into `CapturePayment` commands is the highest-risk part of the design.
3. **The bridge copies, never moves, and is idempotent both ways.** It sets `MessageId` deterministically so Service Bus duplicate detection and consumer dedupe both work.
4. **Count the cost honestly:** two on-call runbooks, two upgrade cycles, two sets of dashboards and failure modes.

> **Aha!** A good hybrid and a bad hybrid look identical on an architecture diagram. The difference is whether the boundary was *decided* and written down, or *happened* because two teams each picked their favourite.

**What great candidates add:**
- An architecture fitness check: a CI rule or a periodic report that flags a new Service Bus topic with more than five subscriptions (probably should be a stream) or a Kafka topic used for single-consumer commands (probably should be a queue).
- A single observability model across both: the same `traceparent` propagation, the same lag and DLQ dashboards.

**Red flags:**
- "One broker is always simpler." Simpler to buy, not always simpler to build on.
- No owner for the bridge.

**Follow-up:** *The bridge goes down for an hour. What happens?*
The firehose keeps accepting events (Event Hubs retains them), and commands simply aren't created during that hour. When the bridge returns, it resumes from its checkpoint and creates the backlog of commands. Payments are delayed, not lost. The alert you need is "bridge checkpoint not advancing for 5 minutes", and the incident runbook tells support what to say to customers: "payment confirming".

**Follow-up:** *A team wants to add RabbitMQ as a third broker for its routing features. Do you allow it?*
Only with a strong case. Ask which routing feature they need and whether Service Bus subscription filters (SQL and correlation filters) cover it; they usually do. If it's genuinely needed (say a partner integration that speaks AMQP 0-9-1 with complex header routing), allow it with conditions: they own its operations, it sits behind the same observability standards, and the decision is recorded in an ADR with a review date.

---

### Q50. You inherit a system with 40 million messages in one RabbitMQ queue. What do you do?

**Short answer:** Stabilise first: check whether publishers are blocked, whether consumers are attached and working, and whether the backlog is growing. Then ask whether the data is still worth processing (a business decision). If it is, move the backlog to separate infrastructure and drain it at a controlled rate, away from live traffic. Then fix both causes: why it grew and why it was *allowed* to grow, and fix the architecture if a queue was being used as an archive.

**Full answer:**

This is exactly what you found at NorthStar after the acquisition: `shipment-events` held 40 million messages because a requirement to "keep 30 days of events for replay" had been implemented as a queue that nobody consumed.

**The order matters:**

1. **Stabilise.** 40 million messages likely puts the node near its memory watermark, which means publishers across the cluster are blocked or about to be (see Q46).
   ```bash
   rabbitmqctl list_connections name state | grep blocked
   rabbitmqctl list_queues name messages memory consumers consumer_utilisation
   ```
2. **Triage.** `consumer_utilisation` near 1.0 means consumers are saturated, so scale out. Near 0 means they're stuck, so scaling does nothing. Is the backlog growing (emergency) or draining (schedule)?
3. **Ask whether the data still matters.** Stale notifications or telemetry may be worth purging. That's a **business decision**, made by a named owner and written down.
4. **If it must be processed, decouple the recovery.** Shovel the backlog to a separate queue on separate infrastructure and drain it at a controlled rate, so recovering old work doesn't compete with live traffic for the same memory.
5. **Fix why it grew.** A dead consumer, a failed deploy or a real capacity gap. And why nobody noticed: 40 million doesn't happen in an hour, so depth and growth alerts were missing.
6. **Fix why it was allowed to grow.** Bound every queue (`max-length` with `reject-publish`).
7. **Fix the architecture.** A queue is a working set, not an archive. A replay requirement belongs on a stream: RabbitMQ streams for days, Event Hubs or Kafka for longer, with Capture to a lake for years.

| If the queue holds… | Likely right answer |
|---|---|
| Notifications older than a day | Purge with sign-off; nobody wants a "your order shipped" email for last week |
| Telemetry | Purge or bulk-export to storage; process aggregates only |
| Orders or payments | Drain carefully out-of-band with idempotent consumers and reconciliation |
| "Replay history" | Export to a stream or lake; delete the queue |

**What great candidates add:** they communicate before acting (an incident channel, a business owner, a timeline), and they check that consumers are idempotent *before* draining, since a drain at speed will surface every duplicate-handling bug at once.

**Red flags:** starting with "how do I process 40 million messages faster?"; purging money-related messages without sign-off.

**Follow-up:** *The business says all 40 million must be processed, and in order. Now what?*
First check whether "in order" means globally (almost never true) or per key (per shipment). If per key, you can parallelise across keys with a consistent-hash exchange into N queues, each with a single active consumer. Drain on the separate cluster at a rate the downstream systems can absorb, with a reconciliation report at the end comparing processed ids against the original set.

**Follow-up:** *How do you stop the same thing happening on the new Service Bus estate?*
Service Bus has entity size limits rather than memory alarms, but a forgotten subscription still grows until it hits the limit, then sends to the topic fail. The same guardrails apply: alert on active message count growth and on age of the oldest message, delete or auto-delete-on-idle unused subscriptions, and never use a queue or subscription as an archive.

---

### Q51. When would putting Dapr in front of your broker be a mistake?

**Short answer:** When you chose your broker for the features Dapr hides. Dapr's pub/sub API is the intersection of what every supported broker can do, so Kafka replay and offset control, Service Bus sessions and scheduling, and RabbitMQ's richer routing are gone or flattened behind it. Use Dapr for polyglot estates, genuine broker uncertainty, or when you want its DLQ, retries and outbox for free. Don't use it when you'll end up reaching past it.

**Full answer:**

In year 4 QuickCart's platform team adopted Dapr on Azure Container Apps for 40 consumer services. It worked well for most of them. It went badly for two, and the reasons are the interview answer.

| You chose… | …for | Under Dapr pub/sub |
|---|---|---|
| Kafka / Event Hubs | Throughput and fan-out | ✅ Preserved |
| Kafka / Event Hubs | **Replay and offset control** | ❌ Dapr owns the offsets |
| Service Bus | **Sessions and scheduled messages** | ❌ Not part of the portable API |
| RabbitMQ | **Exchange routing, priorities** | ⚠️ Flattened to topics |
| Any | DLQ, retries, outbox | ✅ Dapr adds them, even on Kafka |

**Use Dapr when:**
- The estate is polyglot: one messaging API across .NET, Python, Node and Go.
- You genuinely don't know the broker yet, or multi-cloud is a committed requirement.
- You're on Kafka and want dead-letter topics, declarative retries and an outbox without building them.

**Don't use it when:**
- The service depends on a broker-defining feature (QuickCart's payment saga relied on Service Bus sessions, so it stayed on the native SDK).
- One language, one broker and no plan to switch: you're paying a sidecar per pod for portability you'll never use.
- Latency budgets are very tight, or the team is too small to operate one more moving part.

> **Watch out!** Dapr wraps payloads in a **CloudEvents envelope** by default. A non-Dapr consumer on the same topic suddenly sees an envelope instead of the order. And the envelope `id` isn't a stable business key, so it's no use for idempotency. Keep your own deterministic id inside the payload, or use raw payload mode where mixed consumers exist.

**What great candidates add:** the "tell" that it's costing more than it saves (you add a native Kafka or Service Bus client next to `DaprClient` to reach a feature), and the .NET-only alternative of a library such as MassTransit, NServiceBus, Wolverine or Brighter (check current licences).

**Red flags:** "Dapr makes brokers interchangeable" with no mention of what's lost.

**Follow-up:** *You need to replay seven days of events for one Dapr-based service. How?*
Not through Dapr. Either run a one-off native Kafka/Event Hubs consumer that reads from a timestamp and republishes to a replay topic the Dapr service subscribes to, or temporarily point a separate consumer group at the stream. Either way, the service must be idempotent. If replay is routine, that service shouldn't be behind the Dapr abstraction.

**Follow-up:** *What new failure modes does the sidecar add?*
The sidecar can be unhealthy while the app is healthy (and vice versa), the app can start before the sidecar is ready, sidecar resource limits can throttle throughput, and Dapr version upgrades become part of your release process. Monitor sidecar health and Dapr's own metrics alongside the broker's.

---

### Q52. You're the platform architect. Design the "golden path" for messaging across 40 teams.

**Short answer:** Make the right way the easy way: topology as code from a template, a naming convention, ownership metadata on every entity, a mandatory DLQ policy with alerts and a replay tool, observability on by default (trace propagation, lag and time-to-drain dashboards), a contracts catalog with CI compatibility checks, and a documented exceptions process. Measure adoption, don't mandate it by email.

**Full answer:**

Before the golden path, QuickCart had 300 Service Bus entities, 140 Kafka topics and nobody could answer "who owns `tmp-orders-2`?" during an incident. The golden path fixed that in six months.

| Element | What the platform provides | Why |
|---|---|---|
| **Topology as code** | Bicep modules (Service Bus queues, topics, subscriptions with sane defaults) and Kafka topic definitions (for example Strimzi `KafkaTopic` resources or Terraform) | No portal-clicked entities; reviewable changes |
| **Naming** | `<domain>.<entity>.<event>.v<major>` for events; `<service>.<command>` for queues | Instantly tells you owner and purpose |
| **Ownership** | Required tags: owning team, on-call rotation, data classification, retention reason | Incidents find a human in seconds |
| **Defaults** | Lock duration, `MaxDeliveryCount`, duplicate detection, partitions, retention set from guidance, not left at defaults | Fewer foot-guns |
| **DLQ policy** | Every queue and subscription has a DLQ depth alert, an owner and access to a shared replay tool | A DLQ without an owner is a data-loss bin |
| **Observability** | A shared .NET package: OpenTelemetry, `traceparent` in application properties, standard metrics; dashboards per service generated automatically | Every new service is traceable on day one |
| **Contracts** | Schema in the catalog, CI compatibility gate, AsyncAPI document generated | Breaking changes caught at review |
| **Service template** | `dotnet new quickcart-consumer`: idempotent consumer, inbox table, outbox publisher, health checks, KEDA scale rule | The safe pattern is the starting point |
| **Exceptions** | An ADR with a review date | Flexibility without drift |

```mermaid
flowchart TB
  T["dotnet new template<br/>consumer + outbox + inbox"]
  IAC["Topology module<br/>queue, DLQ alert, tags"]
  CAT["Event catalog<br/>schema + owner"]
  CI["CI gates<br/>schema compatibility · naming · tags"]
  DEP["Deploy to ACA<br/>KEDA rule + Dapr optional"]
  OBS["Dashboards and alerts<br/>generated per service"]
  T --> CI
  IAC --> CI
  CAT --> CI
  CI --> DEP --> OBS
```

**What great candidates add:**
- **Scorecards**: a weekly report showing each team's entities without owners, DLQs with no alert, consumers without idempotency tests. Teams fix what's visible.
- The platform team treats teams as **customers**: the path wins by being faster than the alternative, not by policy.
- Azure Policy to *deny* the worst cases (for example namespaces with local SAS auth enabled, or public network access) while everything else is guidance.

**Red flags:** a 60-page standards document nobody reads; a central team that must approve every queue.

**Follow-up:** *A senior team refuses the golden path because "our use case is special". What do you do?*
Listen first: sometimes they're right and the path has a gap. If so, improve the path for everyone. If not, the exceptions process applies: they document why in an ADR, accept they own the operational consequences (their own alerts, their own runbook), and the exception has a review date. You don't block them; you make the cost of deviating visible.

**Follow-up:** *How do you measure whether the golden path is working?*
Track lead time for a new consumer to reach production, the percentage of entities with owner tags and DLQ alerts, incidents where the cause was a known foot-gun the path prevents, and mean time to find an owner during an incident. If teams adopt it without being told to, it's working.

**Follow-up:** *What's the one default you'd fight hardest for?*
Idempotent consumers with a real duplicate-delivery test in the template. Every broker delivers at least once, and every other safety net (outbox, retries, failover, replay) creates duplicates. Without idempotency, all of them turn into data corruption.

---

## Part B · System design rounds

Each round follows the same shape: clarify, estimate, draw, choose, trace the data, break it, weigh the trade-offs, and plan the first year. The numbers are illustrative capacity maths for the exercise, not measurements, and anything about Azure limits says "check the current docs" because limits change.

### Q53. Design QuickCart's Black Friday order pipeline: 100,000 events a second across the EU, US and APAC.

**Short answer:** Two shapes of traffic, two brokers. Orders are written to each region's database with an outbox; CDC or a relay publishes to a regional Event Hubs (Kafka-compatible) stream sized for the firehose; a bridge turns the few facts that need action into Service Bus commands (sessions per order, DLQ, scheduling). Customers have a home region, scarce SKUs have one owning region, analytics gets everything via Capture, and failover is by routing with idempotency absorbing duplicates.

**Full answer:**

**1 · Clarify the requirements.** Prioritise; everything can't be P0.

| Requirement | Priority | Target |
|---|---|---|
| No lost orders | P0 | An accepted order is always fulfilled or explicitly cancelled |
| No double charges | P0 | Zero duplicate captures |
| Peak throughput | P0 | 100k events/sec for 4 hours |
| Critical path | P0 | Order accepted → payment authorised, p99 under 1 second |
| Lose a region | P0 | Keep selling |
| Analytics | P1 | 7 years, queryable, 5 minutes fresh |
| DR | P1 | RTO 15 minutes, RPO 60 seconds for orders |
| Notifications, shipping | P2 | Within 5 minutes |

**Explicit non-requirements** (they save months): no global ordering (per-order is enough), no synchronous inventory except for scarce SKUs, no zero RPO across regions.

**2 · Estimate capacity.**
- Peak orders: about 3,000/sec platform-wide. Each order produces roughly 10 events (placed, authorised, reserved, allocated, notified…) → \~30k/sec. Clickstream \~60k/sec. Inventory changes \~10k/sec. Total ≈ **100k events/sec**.
- At \~1 KB per event that's **\~100 MB/s** of ingress at peak.
- EU is \~60% of peak → \~60k/sec in the EU region.
- If one consumer instance handles \~1,500 events/sec, the EU needs \~40 consumers for one group, so **\~80 partitions** with 2× headroom (partitions are hard to change later, so size for peak).
- Steady state is about 8k/sec → \~690 GB/day raw for the analytics lake; after columnar compression, a few hundred terabytes over 7 years.
- On Event Hubs Standard, a throughput unit is roughly 1 MB/s or 1,000 events/sec of ingress, and a namespace has a TU ceiling. 60 MB/s in one region points to **Premium or Dedicated** (check current limits and partition maximums).

**3 · Architecture.**

```mermaid
flowchart TB
  FD["Front Door<br/>home-region routing"]
  API["Order API<br/>DB transaction: order + outbox"]
  REL["Outbox relay or CDC"]
  EH["Event Hubs Premium<br/>orders · clicks · inventory<br/>key = orderId or sku"]
  BR["Bridge<br/>facts to commands<br/>one owning team"]
  SB["Service Bus Premium<br/>capture-payment · reserve-stock<br/>sessions = orderId"]
  PAY["Payments worker"]
  INV["Inventory worker"]
  AUTH["Scarce-SKU authority<br/>one owning region"]
  CAP["Event Hubs Capture"]
  LAKE["Data lake<br/>7-year lifecycle"]
  FD --> API --> REL --> EH
  EH --> BR --> SB
  SB --> PAY
  SB --> INV --> AUTH
  EH --> CAP --> LAKE
```

**4 · Broker choice, with reasons.**

| Need | Choice | Why not the others |
|---|---|---|
| 100k/sec firehose, many readers, replay, 7-year tail | **Event Hubs** (Kafka endpoint) or Kafka | Service Bus: cost and throttling at this rate; RabbitMQ: would need several federated clusters and can't hold years |
| Per-order workflow, retries, DLQ, scheduled reminders | **Service Bus Premium** | Kafka: you'd hand-build DLQ, backoff and scheduling |
| Critical-path latency | Event Hubs for the hot path; Service Bus carries commands where \~100–200 ms is acceptable | Measure p99 in load tests rather than trusting typical numbers |

**5 · Data flow for QC-20417.** Ishita clicks Buy → the EU Order API writes the order and an outbox row in one transaction and returns "order received" → the relay publishes `OrderPlaced` keyed by `QC-20417` → the bridge emits `CapturePayment` with `SessionId = QC-20417` and `MessageId = QC-20417:capture` → the payment worker captures with PayGate using that idempotency key → `PaymentCaptured` returns to the stream → inventory, shipping and notifications react → Capture lands everything in the lake.

**6 · Failure modes.**

| Failure | What happens | Why it's safe |
|---|---|---|
| Event Hubs unavailable | Orders still accepted; outbox grows | Outbox decouples acceptance from publishing |
| Relay crashes after publish | Duplicate `OrderPlaced` | Downstream dedupe by order id |
| Payment worker crashes mid-capture | Message redelivered | PayGate idempotency key + local attempt record |
| Poison command | Dead-lettered after `MaxDeliveryCount` | DLQ alert, owner and replay tool |
| EU region lost | EU customers routed to US | Orders in EU DB wait; idempotency absorbs retries |
| Hot SKU | One partition hot | Key by `sku` only for inventory, sub-shard if needed |

**7 · Trade-offs.** Two brokers mean two runbooks and a bridge to own. Event Hubs isn't full Kafka (check support for features like compaction, transactions and Connect if you need them). Lock-in to Azure is real. Premium tiers are step functions, so pre-scale before Black Friday.

**8 · Month 1 / 6 / 12.**
- **Month 1:** outbox in the Order API, idempotency store and the duplicate-delivery test, one region end to end with Event Hubs and Service Bus, dashboards for lag and DLQ.
- **Month 6:** all consumers migrated, bridge hardened, load tested at 200k/sec for 4 hours, chaos tests passing, second region live.
- **Month 12:** third region (APAC), scarce-SKU authority, automated monthly failover drills, cost per order tracked as a unit metric.

**What great candidates add:** a shadow phase before cut-over, never canarying during the peak itself, and pre-scaling capacity before the event rather than reacting to throttling.

**Red flags:** a single broker for everything without justification; synchronous calls from checkout to every downstream; no outbox.

**Follow-up:** *Black Friday traffic is 3× your forecast. What breaks first and what do you do?*
Probably the consumers that do expensive work (payments, inventory) rather than the stream, which absorbs bursts. Lag grows; time-to-drain is the number to watch. You scale consumers up to the partition count (KEDA does this automatically if configured), pre-approved Premium scale-ups go in, and you switch on the degradation ladder: pause recommendations and non-critical enrichment, delay marketing notifications, keep checkout and payments first.

**Follow-up:** *Why not let the Order API publish directly to Event Hubs and skip the outbox?*
Because that's a dual write. The database commit and the publish can't be atomic, so a failure between them either loses the event (order saved, never shipped) or publishes a ghost (event sent, transaction rolled back). The outbox makes "order accepted" a database guarantee and publishing a retryable background job.

**Follow-up:** *Where does the 1-second p99 budget go?*
Roughly: API and database commit tens of milliseconds, relay pickup tens to low hundreds (CDC or a tight polling interval), stream to bridge tens, Service Bus hop up to a couple of hundred, PayGate authorisation the largest share. That's why you measure the whole path with distributed tracing and why the relay's polling interval and the Service Bus hop are the first knobs to tune.

---

### Q54. Design a payments event pipeline with zero message loss and no double charges.

**Short answer:** Zero loss comes from the database outbox, durable broker settings and reconciliation; no double charges come from idempotency at every hop: a deterministic payment key sent to the provider, an attempt ledger with a unique constraint, sessions per order for ordering, and explicit handling of the "unknown outcome" timeout. Card data never enters the messaging layer; only tokens do. A daily reconciliation against the provider's settlement file is the final safety net.

**Full answer:**

**1 · Clarify.** Which operations (authorise, capture, refund)? Peak rate? Does the provider support idempotency keys? PCI scope (card data must stay out of messages)? What's "zero" measured against? QuickCart's answer: the provider's settlement report must match QuickCart's ledger exactly, every day.

**2 · Estimate.** Peak \~3,000 orders/sec → \~3,000 authorisations/sec, a similar number of captures later, plus refunds. Messages are small (under 2 KB). This is **command traffic**, not a firehose: Service Bus Premium territory. Size messaging units from a load test, not from a guess.

**3 · Architecture.**

```mermaid
flowchart TB
  ORD["Order service<br/>order + outbox in one transaction"]
  SB["Service Bus Premium<br/>payment-commands<br/>sessions · duplicate detection"]
  PW["Payment worker<br/>idempotent"]
  LED["Payment ledger DB<br/>attempts · unique key"]
  PG["PayGate<br/>idempotency key"]
  EVT["PaymentCaptured / Failed<br/>via outbox"]
  DLQ["DLQ<br/>owner · alert · replay"]
  REC["Daily reconciliation<br/>ledger vs settlement file"]
  ORD --> SB --> PW
  PW --> LED
  PW --> PG
  LED --> EVT
  SB -.->|"after max deliveries"| DLQ
  LED --> REC
  PG --> REC
```

**4 · The algorithm for one capture, in plain English.**
1. Receive `CapturePayment` for QC-20417 (session `QC-20417`, `MessageId = QC-20417:capture`).
2. In the ledger, insert an attempt row keyed `QC-20417:capture` with status `Pending`. If the key exists and is `Succeeded`, complete the message and stop. If it exists and is `Pending` or `Unknown`, go to step 6.
3. Call PayGate with idempotency key `QC-20417:capture`.
4. On success, in one transaction mark the attempt `Succeeded` and write a `PaymentCaptured` outbox row. Complete the message.
5. On a definite decline, mark `Declined`, emit `PaymentFailed`, complete the message.
6. On a timeout or connection drop, the outcome is **unknown**. Mark `Unknown`, then query PayGate's status for that idempotency key before doing anything else. Never retry with a new key.
7. On a transient provider error, abandon the message so it's redelivered with backoff; after `MaxDeliveryCount` it's dead-lettered and a human looks.

```csharp
// Shape only: check names against the package version you install.
var attempt = await ledger.TryBeginAsync(key, ct);           // unique key insert
if (attempt.Status == AttemptStatus.Succeeded) { await args.CompleteMessageAsync(msg, ct); return; }
if (attempt.Status is AttemptStatus.Pending or AttemptStatus.Unknown && !attempt.IsNew)
    attempt = await ledger.ResolveFromProviderAsync(key, payGate, ct);   // query, don't retry blindly

var result = await payGate.CaptureAsync(cmd.PaymentToken, cmd.Amount, idempotencyKey: key, ct);
await ledger.CompleteWithOutboxAsync(key, result, ct);      // status + outbox row, one transaction
await args.CompleteMessageAsync(msg, ct);
```

**5 · Durability settings.** Service Bus Premium with duplicate detection on the command queue; PeekLock (never ReceiveAndDelete for money); lock duration longer than the worst-case provider call, plus lock renewal; sessions for per-order ordering so a refund can't overtake its capture. If any part uses Kafka, `acks=all`, `min.insync.replicas=2` and replication factor 3.

**6 · Failure modes.**

| Failure | Without design | With design |
|---|---|---|
| Worker dies after PayGate succeeds, before completing the message | Redelivered → second charge | Ledger shows `Pending`; status query finds the capture; no second call |
| PayGate times out | Retry with a new key → double charge | `Unknown` → status query with the same key |
| Lock expires during a slow call | Second worker charges again | Lock renewal + ledger key + provider idempotency |
| Message published twice by the relay | Two captures | Duplicate detection + ledger key |
| Bug drops a message | Silent loss | Reconciliation finds orders without a capture |

**7 · Trade-offs.** The ledger write adds latency to every capture; sessions limit parallelism per order (fine here, since each order is small); reconciliation is batch, so a rare problem is found within a day, not a second. Those are the right trades for money.

**8 · Month 1 / 6 / 12.** Month 1: ledger, idempotency keys, unknown-outcome handling and the "deliver twice, charge once" test. Month 6: chaos tests (slow PayGate to 30 seconds, kill workers mid-call) passing; reconciliation automated with paging on any mismatch. Month 12: second provider for failover with the same ledger, and refunds and partial captures on the same pattern.

**What great candidates add:** they treat the timeout as a third outcome; they keep card data out of messages (tokens only), which keeps the messaging estate out of PCI scope.

**Red flags:** "Service Bus duplicate detection prevents double charges" (it only covers sends inside its window); ReceiveAndDelete anywhere near payments.

**Follow-up:** *The provider doesn't support idempotency keys. Now what?*
You need your own guard before every call: the ledger row with a unique key, and a rule that a `Pending` or `Unknown` attempt is resolved by querying the provider (by your order reference) before any new call. If the provider has no status query either, you serialise captures per order with sessions, keep retries manual for unknown outcomes, and lean harder on reconciliation. Also tell the business it's a provider risk.

**Follow-up:** *Reconciliation finds one order captured twice. What's your incident process?*
Refund the customer immediately (customer first), then treat it as a P1 because the budget for double charges is zero. Trace the order through both captures (the correlation id ties every hop together), find which guard failed, write a test that reproduces it, fix, and add the check that would have caught it sooner. The postmortem goes to the business, not just engineering.

---

### Q55. Design real-time inventory sync between 300 stores and the website.

**Short answer:** Stores publish stock-change events with a per-store sequence number through a local buffer that survives bad Wi-Fi; a regional stream (Event Hubs) keyed by `store:sku` carries them; a consumer applies them to a website availability read model (Cosmos DB or Redis) using the sequence number to ignore stale or duplicate updates; scarce SKUs use a reservation authority; and nightly full snapshots reconcile drift. The website shows "available" from the read model, never by calling stores.

**Full answer:**

**1 · Clarify.** How fresh must the website be (seconds or minutes)? Do online orders reserve store stock (click and collect)? What happens when a store loses connectivity? Which SKUs are scarce? QuickCart: website availability within 30 seconds; click and collect reserves stock; stores lose Wi-Fi for minutes at a time; scarce items are launches and consoles.

**2 · Estimate.** 300 stores × \~50 stock changes a minute on a busy day = 15,000/min ≈ **250 events/sec**, perhaps **2,500/sec** at peak with deliveries and promotions. Events are tiny. Throughput isn't the challenge; **ordering, gaps and drift** are. 300 stores × 20,000 SKUs = 6 million store-SKU pairs in the read model.

**3 · Architecture.**

```mermaid
flowchart TB
  POS["Store POS<br/>sale · return · delivery"]
  BUF["Store gateway<br/>local outbox + sequence number"]
  EH["Event Hubs<br/>stock-changes<br/>key = store:sku"]
  APP["Availability consumer<br/>apply if seq is newer"]
  RM["Availability read model<br/>Cosmos DB or Redis"]
  WEB["Website and app<br/>read only"]
  AUTH["Reservation authority<br/>scarce SKUs, click and collect"]
  SNAP["Nightly full count<br/>snapshot + reconcile"]
  POS --> BUF --> EH --> APP --> RM --> WEB
  WEB --> AUTH
  AUTH --> RM
  SNAP --> RM
```

**4 · Broker choice.** Event Hubs fits: modest rate but many readers (website availability, replenishment, analytics, fraud), plus replay when the read model needs rebuilding. Service Bus would work for this volume, but fan-out to many readers and replay are stream strengths. For store devices that speak MQTT, Event Grid's MQTT broker is an option at the edge (check fit). RabbitMQ would be reasonable inside a single store network, but it adds per-store operations.

**5 · The apply algorithm, in plain English.**
1. Each store gateway gives every change a monotonically increasing `seq` for that store and records it in a local outbox before sending.
2. The consumer reads `{store, sku, seq, newQuantity or delta}`.
3. If `seq` is less than or equal to the last applied `seq` for that store-SKU, ignore it (duplicate or stale).
4. If `seq` skips ahead (a gap), apply it but flag the pair for a targeted recount.
5. Prefer **absolute quantities** ("now 7 on hand") over deltas ("−1") where the POS can provide them, because absolutes are idempotent and self-healing.
6. Write the new state with the `seq` in one conditional update (an ETag or version check in Cosmos DB).

**6 · Failure modes.**

| Failure | Effect | Handling |
|---|---|---|
| Store offline for 20 minutes | Website shows stale stock | Gateway buffers and sends on reconnect; the read model marks the store "stale since 12:04" so the website can say "limited" |
| Duplicate events after reconnect | Double decrement | Sequence check ignores duplicates |
| Events reordered | Wrong quantity | Sequence check; absolutes over deltas |
| Read model corrupted by a bug | Wrong availability everywhere | Replay from Event Hubs into a new read model, then switch |
| Two customers reserve the last unit | Oversell | Reservation authority with a conditional decrement |

**7 · Trade-offs.** Eventual consistency for 98% of SKUs (with a small oversell risk you handle with apologies and vouchers) in exchange for a simple, scalable design; strong consistency only for the 2% where it matters.

**8 · Month 1 / 6 / 12.** Month 1: 10 pilot stores, gateway buffer, read model, nightly reconcile. Month 6: all 300 stores, staleness indicators on the website, replay tooling, gap-triggered recounts. Month 12: reservation authority for click and collect across regions, forecasting fed from the same stream.

**What great candidates add:** they ask whether the POS can send absolute counts; they design for stores being offline as the normal case.

**Red flags:** the website calling store systems synchronously; deltas with no sequence numbers.

**Follow-up:** *A store's clock is wrong by an hour. Does your design care?*
No, because ordering uses the per-store sequence number, not timestamps. Timestamps are for display and analytics only. That's exactly why you don't order by wall-clock time across machines.

**Follow-up:** *The nightly snapshot disagrees with the event-built state for 2% of pairs. What do you do?*
Trust the physical count, overwrite the read model for those pairs, and log the drift by store and SKU. Then investigate the pattern: one store with lots of drift usually means a gateway bug or a POS integration that doesn't emit returns. Drift is a metric to track, not just something to fix silently.

---

### Q56. Design a notification platform (email, SMS, push) with per-user ordering, rate limits and retries.

**Short answer:** Separate lanes for transactional and marketing traffic, so a 20-million-email campaign never delays a one-time passcode. Commands go through Service Bus queues (sessions keyed by order where sequence matters, scheduled messages for quiet hours and digests), workers apply per-user caps and per-provider token buckets, retries honour `Retry-After` with backoff, permanent failures are recorded rather than retried, and every notification has an id for dedupe. Providers: Azure Communication Services for email and SMS, Azure Notification Hubs for push.

**Full answer:**

**1 · Clarify.** Which channels and providers? Which messages are transactional (order confirmed, shipped, passcodes) versus marketing? What does "per-user ordering" mean: every message a user gets, or the lifecycle of one order? Quiet hours, opt-outs, frequency caps? QuickCart: "shipped" must never arrive before "confirmed" for the same order; marketing respects quiet hours and a daily cap; passcodes must arrive within seconds.

**2 · Estimate.** Black Friday: \~2 million orders/day × \~4 transactional messages = **8M/day**, about 90/sec on average and around 1,000/sec at peak. A marketing campaign of 20M emails over 2 hours ≈ **2,800/sec**. The broker isn't the bottleneck; **provider rate limits** are, so the platform's real job is pacing.

**3 · Architecture.**

```mermaid
flowchart TB
  EVT["Order events<br/>from the stream"]
  ROUTER["Notification router<br/>preferences · templates · caps"]
  TQ["Service Bus queue<br/>transactional<br/>sessions = orderId"]
  MQ["Service Bus queue<br/>marketing<br/>scheduled for quiet hours"]
  TW["Transactional senders"]
  MW["Marketing senders<br/>paced by token bucket"]
  ACS["Azure Communication Services<br/>email · SMS"]
  NH["Notification Hubs<br/>push"]
  LOG["Delivery log<br/>notificationId · status"]
  EVT --> ROUTER
  ROUTER --> TQ --> TW
  ROUTER --> MQ --> MW
  TW --> ACS
  TW --> NH
  MW --> ACS
  TW --> LOG
  MW --> LOG
```

**4 · Broker choice.** Service Bus: sessions give per-order sequencing, `ScheduleMessageAsync` handles quiet hours and "remind me in 24 hours" with one line, and DLQ plus `MaxDeliveryCount` handle retries without code. Kafka would need an external scheduler and hand-built DLQs. RabbitMQ's priority queues and delayed-message plugin would also fit well if you already ran it.

**5 · The send algorithm, in plain English.**
1. Receive a command with `notificationId`, user, channel, template and (for lifecycle messages) a per-order sequence number.
2. If `notificationId` is already in the delivery log as sent, complete and stop.
3. If the user has opted out or hit their cap, record "suppressed" and stop.
4. If it's quiet hours for a marketing message, reschedule it for the morning and stop.
5. Take a token from the provider's token bucket; if none, abandon with a short delay (or reschedule).
6. Send. Success → log "sent". `429` → wait for `Retry-After`. `5xx` or timeout → retry with exponential backoff and jitter. Permanent failure (invalid number, hard bounce) → mark the contact invalid and **don't** retry.

**6 · Failure modes.**

| Failure | Effect | Handling |
|---|---|---|
| Campaign floods the system | Passcodes delayed | Separate queues, senders and provider quotas per lane |
| Provider outage | Backlog grows | Retries with backoff; secondary provider for SMS; transactional first on recovery |
| Duplicate command | Two emails | `notificationId` dedupe |
| "Shipped" before "confirmed" | Confused customer | Session per order, or drop messages whose sequence is older than the last sent |
| Invalid phone number | Endless retries | Classify permanent errors; don't dead-letter them, record them |

**7 · Trade-offs.** Sessions per order cap concurrency per order (fine, orders send a handful of messages). Strict per-*user* ordering across all messages would cost a lot of concurrency for little value, so confirm that requirement before building it.

**8 · Month 1 / 6 / 12.** Month 1: transactional lane only, dedupe, delivery log, provider rate limits. Month 6: marketing lane with quiet hours and caps, secondary SMS provider, per-channel dashboards (sent, delivered, bounced, suppressed). Month 12: user preference centre, digest batching, delivery analytics feeding the lake.

**What great candidates add:** they separate lanes by business priority; they treat provider rate limits as the real capacity constraint.

**Red flags:** one shared queue for everything; retrying permanent failures; no dedupe.

**Follow-up:** *Marketing wants to send 20 million emails "right now". The provider allows a fraction of that per second. What do you tell them?*
Do the maths in front of them: at the provider's sustained rate, 20M takes N hours, and that's the fastest it can physically go without being throttled or flagged as spam. Offer options: stagger by time zone (better open rates anyway), segment the highest-value audience first, or arrange a higher provider quota in advance. Never let the campaign borrow the transactional lane's capacity.

**Follow-up:** *Push notifications for "your order is out for delivery" arrive 40 minutes late on Black Friday. Where do you look?*
Follow one notification's trace: was the order event late (upstream lag), was it waiting in the transactional queue (consumer scaling or session concurrency), or was the send slow (provider throttling)? Time-in-queue per lane and the provider's throttling metrics usually answer it in minutes.

---

### Q57. Design a CDC-based data platform that feeds analytics with 7-year retention.

**Short answer:** Capture changes from the transaction logs (Debezium for SQL Server and PostgreSQL, Azure SQL CDC, the Cosmos DB change feed) into Event Hubs via its Kafka endpoint, with schemas in a registry; land everything with Event Hubs Capture in the data lake as raw (bronze), then clean (silver) and business-ready (gold) tables; manage 7 years with storage lifecycle tiers; and solve GDPR erasure up front with crypto-shredding or tokenised personal data, because an append-only 7-year store can't easily delete rows.

**Full answer:**

**1 · Clarify.** Which sources? How fresh (QuickCart: 5 minutes)? "Queryable for 7 years": every raw change, or curated history? GDPR erasure within 30 days? Who consumes: BI, data science, finance audit?

**2 · Estimate.** About 8,000 changes/sec on average at \~1 KB ≈ **690 GB/day raw**. Compressed columnar files shrink that several-fold, so very roughly 100–150 GB/day, or a few hundred terabytes over 7 years before lifecycle tiering. Peak (Black Friday) is about 12× for a few hours, which the stream absorbs.

**3 · Architecture.**

```mermaid
flowchart TB
  SQL["Azure SQL<br/>orders · payments"]
  LEG["Legacy SQL Server<br/>NorthStar"]
  COS["Cosmos DB<br/>catalog"]
  DBZ["Debezium on Kafka Connect<br/>or Azure SQL CDC"]
  CFP["Change feed processor"]
  EH["Event Hubs<br/>Kafka endpoint<br/>schemas in registry"]
  CAP["Capture"]
  BR["Bronze<br/>raw changes"]
  SV["Silver<br/>cleaned, deduplicated"]
  GD["Gold<br/>business tables"]
  BI["BI and data science"]
  SQL --> DBZ
  LEG --> DBZ
  COS --> CFP
  DBZ --> EH
  CFP --> EH
  EH --> CAP --> BR --> SV --> GD --> BI
```

**4 · Broker choice.** A stream, not a queue: many readers, replay to rebuild downstream tables, and a long tail handled by Capture. Event Hubs (Kafka-compatible, so Debezium can write to it) avoids running Kafka; self-hosted Kafka with Connect makes sense if you need the full Connect ecosystem. Service Bus and RabbitMQ are the wrong shape for CDC: they delete on completion and don't replay. Also consider direct database-to-lake replication (for example Microsoft Fabric mirroring; check current source support) when you don't need the events for anything else.

**5 · Data flow and ordering.** Debezium reads the log and emits one event per row change, keyed by primary key, carrying the source log position. Silver applies changes in source-position order per key, so "update before insert" can't corrupt a row. New tables start with a **snapshot** followed by streaming changes from the snapshot's log position.

**6 · Failure modes.**

| Failure | Effect | Handling |
|---|---|---|
| Connector stops silently | Lake goes stale | Alert on freshness (lake watermark vs now), not on connector state |
| Source log truncated before CDC caught up | Gap in history | Retention on the source log sized for outages; re-snapshot if breached |
| Schema change in source | Downstream break | Registry compatibility; Debezium schema change events; contract with source teams |
| Duplicate events after restart | Duplicate rows | Silver dedupes by key + log position |
| Erasure request | Personal data in 7 years of files | Crypto-shredding: per-customer key deleted, data unreadable |

**7 · Trade-offs.** CDC couples you to source table structure (consider an outbox for curated business events instead of raw tables when teams change schemas often). Archive storage is cheap but slow to read, so "queryable" may mean keeping silver/gold on cool storage and only raw bronze in archive.

**8 · Month 1 / 6 / 12.** Month 1: orders table end to end with freshness alerts. Month 6: all core sources, schema registry gates, silver and gold for finance. Month 12: lifecycle policies, crypto-shredding verified by an erasure drill, cost per terabyte tracked.

**What great candidates add:** they bring up GDPR on their own in the first five minutes, and they monitor freshness rather than process health.

**Red flags:** "we'll delete the rows when someone asks"; a queue as the CDC transport.

**Follow-up:** *Legal asks you to prove a customer's data was erased from 7 years of history. How?*
With crypto-shredding, each customer's personal fields were encrypted with a per-customer key held in Key Vault (or a managed HSM). Erasure deletes the key and records the deletion in an audit log. You prove it by showing the key deletion record and by attempting to decrypt a sample, which fails. Non-personal facts (order totals, product ids) remain for analytics, which is usually exactly what legal wants.

**Follow-up:** *A source team renames a column and the silver pipeline breaks. Whose fault is it, and how do you prevent it?*
It's a process gap, not a person. Treat source tables feeding CDC as a published contract: changes go through the same compatibility checks as events, or the source team publishes curated events through an outbox so internal refactors don't leak into analytics.

---

### Q58. Migrate NorthStar's legacy RabbitMQ estate to Azure with zero downtime.

**Short answer:** Never migrate messages; migrate producers and consumers. Make every consumer idempotent first, map RabbitMQ concepts to Service Bus (and telemetry to Event Hubs), bridge traffic by copying from RabbitMQ to Azure, run new consumers in shadow mode until outputs match, then cut over one message type at a time behind feature flags, least critical first and payments last, with instant rollback by flag. Retire RabbitMQ only after a full business cycle, including a month-end and a peak day.

**Full answer:**

**1 · Clarify.** The estate: 3 clusters, about 60 queues, topic exchanges, 25 services, priority queues, the delayed-message plugin, a consistent-hash exchange and a scanner telemetry stream. Constraints: warehouses run 24/7; no downtime window; one quarter.

**2 · Map the concepts first.** This table is half the migration.

| RabbitMQ | Azure equivalent | Watch out |
|---|---|---|
| Topic exchange + bindings | Service Bus topic + subscriptions with SQL or correlation filters | Remove the `$Default` rule on every new subscription, or it receives everything |
| Classic or quorum queue | Service Bus queue | Lock duration replaces "ack whenever" |
| Dead-letter exchange + `x-death` | Built-in DLQ + `DeadLetterReason` and `DeliveryCount` | Triage tooling must be rewritten |
| Per-message TTL | `TimeToLive` | Expired messages can go to the DLQ if configured |
| Delayed-message plugin | `ScheduledEnqueueTime` / `ScheduleMessageAsync` | Native and simpler |
| Priority queues | Separate high and normal queues | No per-message priority in Service Bus |
| Consistent-hash exchange | Sessions (`SessionId` = the hash key) | Session concurrency settings |
| Prefetch | `PrefetchCount` and `MaxConcurrentCalls` | Re-tune; don't copy numbers |
| Scanner telemetry queue | **Event Hubs** | It was a stream all along |

**3 · Architecture of the transition.**

```mermaid
flowchart TB
  P["NorthStar producers<br/>unchanged at first"]
  RMQ["RabbitMQ<br/>still authoritative"]
  OLD["Old consumers<br/>live"]
  BR["Bridge<br/>copies, idempotent<br/>MessageId preserved"]
  SB["Service Bus Premium"]
  NEW["New consumers<br/>shadow: compute and compare"]
  FLAG["Feature flag<br/>per message type"]
  P --> RMQ --> OLD
  RMQ --> BR --> SB --> NEW
  FLAG -.->|"flips authority"| NEW
  FLAG -.->|"flips authority"| OLD
```

**4 · The plan, phase by phase.**
1. **Prerequisites (weeks 1–2):** idempotency in every consumer with the deliver-twice test; Service Bus entities created as code; dashboards and runbooks for both.
2. **Bridge and shadow (weeks 3–6):** the bridge consumes from RabbitMQ and publishes to Service Bus, preserving a deterministic `MessageId`. New consumers run in shadow: process, compute, compare, **no writes**. Exit when outputs match 99.9% for a week with every difference explained.
3. **Cut over (weeks 7–12):** per message type, behind a flag: notifications → telemetry (to Event Hubs) → label printing → shipment updates → anything touching money last. Each type goes 5% → 50% → 100% over about a week. Then flip that producer to publish directly to Azure and stop bridging that type.
4. **Retire (weeks 13+):** stop RabbitMQ publishing, drain to zero, keep it read-only for 30 days as a rollback path, then decommission and **delete the bridge, flags and shadow code**.

**5 · Failure modes.**

| Risk | Handling |
|---|---|
| Duplicates from the bridge | Deterministic `MessageId`, duplicate detection, idempotent consumers |
| Semantic differences (requeue vs abandon, delivery counts) | Shadow comparison catches behaviour differences before they matter |
| Ordering differences | Sessions where the consistent-hash exchange was used; test with real key distributions |
| Rollback needed mid-cut-over | Flip the flag back; old consumers never stopped |
| Bridge failure | Alert on bridge lag; RabbitMQ is still authoritative, so nothing is lost |

**6 · Trade-offs.** Running two systems for a quarter costs money and attention, in exchange for zero downtime and a 30-second rollback. A big-bang weekend cut-over is cheaper on paper and is how warehouses stop shipping.

**7 · Month 1 / 6 / 12.** Month 1: mapping, idempotency, bridge, first shadow results. Month 6 (well, end of quarter): all types cut over, RabbitMQ read-only. Month 12: decommissioned, scaffolding deleted, NorthStar on the same golden path as everyone else.

**What great candidates add:** they put the riskiest type last and wait a full business cycle (including month-end) between big steps; they insist on deleting the scaffolding.

**Red flags:** draining RabbitMQ queues and replaying messages into Service Bus as "the migration"; dual-publishing from producers (a dual write) instead of bridging.

**Follow-up:** *Halfway through, shadow comparison shows 0.4% of shipment updates differ. Do you proceed?*
No. Every difference gets explained before that type cuts over. Typical causes are timing (the shadow saw events in a different order), a requeue-versus-abandon behaviour difference, or a real bug in the new consumer. "Mostly matching" is a bug you're about to ship.

**Follow-up:** *Could you use RabbitMQ's Shovel plugin as the bridge instead of writing one?*
Possibly. RabbitMQ 4 speaks AMQP 1.0 natively and Shovel can move messages over it, and Service Bus speaks AMQP 1.0. But check authentication (Service Bus prefers Entra ID; Shovel would likely need SAS), how message ids and properties map, and how you'll monitor it. A small custom bridge is often easier to observe and make idempotent. Either way, it must copy, not move, while RabbitMQ is authoritative.

**Follow-up:** *What's the single biggest risk in this migration?*
Assuming behaviour is the same because the concepts map. Delivery counts, lock expiry, redelivery timing and ordering all differ subtly. That's why shadow mode with output comparison isn't optional: it's the only way to find the differences before customers do.

---

## Questions to ask your interviewer

At principal level, your questions are part of the assessment. These show you think about the system *and* the organisation.

1. Which messaging decisions here would you most like to reverse, and what's stopping you?
2. How many brokers do you run today, and was that number decided or did it happen?
3. What was your last messaging-related incident, and what changed afterwards?
4. Who owns a dead-letter queue when it starts filling at 3 AM?
5. How do schema changes get reviewed, and has a breaking change reached production in the last year?
6. How do you test failover, and when did you last do it for real?
7. How is messaging cost tracked: per team, per product, per order?
8. What would success look like for this role after the first six months?

## Your 14-day messaging interview prep plan

| Day | Read | Practise |
|---|---|---|
| 1 | [The QuickCart story](#messaging-story) and [Chapter 1 · Why messaging](#messaging-why) | Explain queue vs topic vs stream out loud in two minutes |
| 2 | [Chapter 2 · Delivery, ordering and idempotency](#messaging-delivery) | Draw at-most-once vs at-least-once from memory |
| 3 | [Chapter 3 · The dual-write trap and the outbox](#messaging-outbox) | Walk through every crash point of an outbox relay |
| 4 | [Chapter 4 · Azure Service Bus](#messaging-service-bus) | Explain PeekLock, lock renewal and sessions with QC-20417 |
| 5 | [Chapter 5 · Kafka and Event Hubs](#messaging-kafka) | Diagnose a rebalance loop (Q43) without notes |
| 6 | [Chapter 6 · RabbitMQ](#messaging-rabbitmq) | Explain prefetch starvation and blocked publishers (Q46) |
| 7 | [Chapter 7 · Choosing a broker](#messaging-choosing) | Do the 50k/sec cost method (Q47) on paper |
| 8 | [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures) | Design a checkout saga with compensations |
| 9 | [Chapter 9 · Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda) | Argue for and against Dapr (Q51) |
| 10 | [Chapter 10 · Schemas, testing and migration](#messaging-schemas) | Present the 40-team schema governance plan (Q45) |
| 11 | [Chapter 11 · Operations and 3 AM war stories](#messaging-operations) | Run a mock incident: DLQ filling for three weeks |
| 12 | [Interview bank · Foundational](#messaging-interview-foundational) | Answer every question in under two minutes |
| 13 | [Interview bank · Intermediate and production](#messaging-interview-production) | Have a friend fire follow-ups at you |
| 14 | This page | Do Q53 and one other design round against a 45-minute timer, out loud, on a whiteboard |

> **Try this yourself:** record yourself answering Q53 and play it back. If you named a broker before you'd stated the requirements and the numbers, do it again.

## Sources

- Microsoft Learn: Azure Service Bus documentation, including message sessions, duplicate detection, dead-letter queues, scheduled messages, Premium messaging units, Geo-Disaster Recovery and Geo-Replication. https://learn.microsoft.com/azure/service-bus-messaging/
- Microsoft Learn: Azure Event Hubs documentation, including quotas and limits, Capture, Azure Schema Registry and Event Hubs for Apache Kafka. https://learn.microsoft.com/azure/event-hubs/
- Microsoft Learn: Azure Communication Services and Azure Notification Hubs. https://learn.microsoft.com/azure/communication-services/ and https://learn.microsoft.com/azure/notification-hubs/
- Microsoft Learn: Azure Chaos Studio and Azure Load Testing. https://learn.microsoft.com/azure/chaos-studio/ and https://learn.microsoft.com/azure/load-testing/
- Microsoft Learn: Azure Architecture Center, Transactional Outbox, Saga and Competing Consumers patterns. https://learn.microsoft.com/azure/architecture/patterns/
- Apache Kafka documentation: producer and consumer configuration, transactions, consumer groups and MirrorMaker 2. https://kafka.apache.org/documentation/
- RabbitMQ documentation: memory and disk alarms, quorum queues, streams, Shovel, dead lettering and publisher confirms. https://www.rabbitmq.com/docs
- Dapr documentation: pub/sub building block, CloudEvents and raw payloads. https://docs.dapr.io/
- KEDA documentation: Azure Service Bus, Event Hubs, Kafka and RabbitMQ scalers. https://keda.sh/docs/
- Debezium documentation: SQL Server and PostgreSQL connectors. https://debezium.io/documentation/
- Chris Richardson, microservices.io: Transactional Outbox, Saga and Idempotent Consumer patterns.
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns* (Addison-Wesley).
- AsyncAPI specification (https://www.asyncapi.com/) and Pact message contracts (https://docs.pact.io/).
