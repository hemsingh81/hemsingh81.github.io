---
title: Interview bank · Principal and system design
track: Messaging
date: 2026-12-01
summary: Eighteen messaging questions for principal engineers, Q41 to Q58, including six full system design rounds, each with model answers, red flags and hard interviewer follow-ups, based on QuickCart's growth to 100,000 events a second.
---

It's 02:40, and a pager rings on the table next to a bed. The laptop is open, and everybody in the call waits for the first command. The most experienced hand of all doesn't touch the keyboard.

After these 18 questions, you can say why. You can also make a decision as big as QuickCart's, name its price, and defend both.

## Learning objectives

After reading this page, you'll be able to:

- Explain ordering, effectively-once processing and recovery in hard cases
- Plan multi-region, schema and platform rules for many teams
- Compare brokers by cost, risk and operations
- Design large messaging systems and safe migrations

## In short

This is the last and hardest part of the interview bank. Parts one and two are [Foundational](#messaging-interview-foundational) and [Intermediate and production](#messaging-interview-production). They test if you know how brokers work, and if you have run them. **Can you make a decision that a whole company will live with for five years?** **And can you defend it when the interviewer asks deeper questions?**

It has two groups:

- **Twelve principal questions (Q41–Q52).** They cover hot (overloaded) keys, effectively-once processing, stuck consumer groups and multi-region. They also cover schema rules, incidents, cost and testing. The last ones are mixed systems, large inherited backlogs, Dapr and golden paths (a standard recommended way for all teams).
- **Six full system design rounds (Q53–Q58).** They take QuickCart-sized problems from requirements to a 12-month plan.

Every question has follow-ups, because at this level the follow-up *is* the interview.

## What changes at principal level

**Nobody is checking if you know what a partition is.** They check if you can think about five competing things at once: correctness, cost, team skills, operations work and time.

Then you must choose a plan that you can explain to a CFO (finance head), an SRE and a junior developer in the same meeting.

> **Aha!** A senior engineer answers the question that was asked. A principal engineer first asks if it is the right question. "Design ordering per customer" is often really "design ordering per order". Asking this one thing removes half the system.

### The five lenses your answer is scored on

| Lens | What the interviewer listens for | Weak signal | Strong signal |
|---|---|---|---|
| **Correctness** | Do you know where messages get lost, duplicated or put in the wrong order? | "Kafka guarantees exactly-once" | "Exactly-once inside Kafka, effectively-once at the database, and here is the dedupe key" |
| **Operability** (easy to run) | Can someone run this at 3 AM? | A diagram with no alerts | Time to drain (catch up), DLQ owner, runbook link, the first command you would type |
| **Economics** | Do you count people, not only servers? | Server cost only | Servers + engineers + on-call + the cost of being wrong |
| **Organisation** | Will 40 teams follow it without asking you? | "We'll document it" | A written boundary rule, a template, an automatic (CI) check and a process for exceptions |
| **Reversibility** | Which decisions cannot be undone? | Treats every choice as equal | "Partition count and broker lock-in are hard to undo; consumer code is easy to change" |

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

In any design round, spend the first five minutes on steps 1 and 2. At this level, interviewers will forgive a missing part. They will not forgive a beautiful design for the wrong problem.

> **Watch out!** Do not name a broker in your first two minutes. Say "100,000 events a second with a 7-year retention (storage) requirement" before you say "Kafka". If not, you have told the interviewer that you choose tools first and problems second.

### How a 45-minute system-design round usually runs

"Design our Black Friday pipeline," says Meera.

"With Kafka," says the candidate, after one minute.

"How long do we have to keep the events?"

The candidate looks at the clock. There are 44 minutes left. "May I start again? How many events a second, how long do you keep them, and what must never happen?"

"Now it's an interview," says Meera.

| Minutes | What you do | What they are checking |
|---|---|---|
| 0–5 | Make clear what is required and what is not | Do you set priorities, or treat everything as top priority (P0)? |
| 5–10 | Capacity maths on the whiteboard | Can you turn a business number into partitions and bytes? |
| 10–25 | Architecture and broker choice | Is there a requirement behind every box? |
| 25–35 | Failure modes (ways it can break) | Do you find the weak points of your design before they do? |
| 35–45 | Operations, cost, rollout and follow-ups | Can this really be released and run? |

---

## Part A · Principal questions

### Ordering, correctness and recovery

"All messages of a customer must stay in order," says Meera.

"Of a customer, or of an order?" asks the candidate.

"Is there a difference?"

"One reseller, ten thousand orders. Per customer, they stand in one line. Per order, they can run side by side."

### Q41. One customer generates 100× the traffic of everyone else. Design an ordering guarantee that survives them.

> **The idea:** One busy key can overload one partition while the others sit idle. Start by asking what really needs order.

**Short answer:**
1. First find what really needs order. It is usually each order or each account, not each customer. If you use `orderId` as the key, the hot spot disappears.
2. If order for the whole customer is really needed, split that customer into a fixed number of ordered lanes. Write down that this weakens the ordering.
3. If this customer's load can hurt everyone else, keep it separate.

**Full answer:**

This is **partition skew** (one partition gets far more work than the others). It is one of the most common Kafka outages that teams cause themselves. At QuickCart it happened in year 3.

A B2B reseller (a business that buys to sell again) signed up and started sending bulk orders through the API. It sent about 40× the traffic of the next largest customer.

- The `orders` topic used `customerId` as the key, so every one of their events went to partition 7.
- Lag (waiting work) on partition 7 grew past two hours.
- Every other partition was at zero.
- Consumer CPU was low everywhere.

Adding consumers did nothing. In one group, only one consumer can read a partition at a time.

> **Aha!** Total lag looked fine. Only a dashboard of lag per partition would have shown it. You cannot see a hot key in averages.

**Step 1: question the requirement.** Ask "what goes wrong if two events for this customer are processed in the wrong order?" At QuickCart the honest answer was: nothing. The only need was that events for the *same order* stayed in order.

`OrderPlaced` must come before `OrderCancelled` for QC-20417. But two different orders from the same reseller do not affect each other. They changed the key to `orderId`.

This spread the reseller across all 120 partitions, and the incident ended.

**Step 2: if ordering for the whole customer is real**, you have four options. An example is an account ledger (record of money), where every debit and credit must be applied in order.

| Option | How it works | Ordering you keep | Cost |
|---|---|---|---|
| **Use a smaller key** | Key by `orderId` or `accountId:walletId` | For each smaller unit | Cheapest; you must check the requirement |
| **Limited sub-sharding** (splitting into parts) | Hot customers get `customerId:hash(orderId) % 16` | Per (customer, lane) | The weaker ordering must be written down and agreed |
| **Own lane** | The hot customer gets its own topic or queue and consumers | Full, but separate | Harder routing; one more thing to run |
| **Sequencer stage** | Receive in parallel, then a step that puts messages in order inside a time window | Ordered inside the window | More delay; must hold data in memory |

The sub-sharding code is short. The danger is that it looks harmless:

```csharp
// Shape only: check names against the package version you install.
static string PartitionKey(Order o, IHotTenantRegistry hot) =>
    hot.IsHot(o.CustomerId)
        ? $"{o.CustomerId}:{(uint)o.OrderId.GetHashCode() % 16}"  // 16 ordered lanes
        : o.CustomerId;
```

> **Watch out!** In .NET, `string.GetHashCode()` gives a different result in each process. Two producers would send the same order to different lanes. For anything that decides where data goes, use a stable hash (for example `XxHash32` from `System.IO.Hashing`).

**How each broker does the same thing:**

| Broker | Ordering method | Hot-key sign | Fix |
|---|---|---|---|
| **Kafka / Event Hubs** | Partition key → one partition → one consumer | One partition is behind, others have nothing to do | New key, sub-shard, or a separate topic |
| **Service Bus** | `SessionId` → one session → one receiver at a time | One session piles up; limit on sessions at once | `SessionId = orderId`, or sub-shard the session ID |
| **RabbitMQ** | Single active consumer, or the consistent-hash exchange | One queue's consumer is fully busy | Spread across N queues with consistent hashing; a separate queue for the very large customer |

**Step 3: protect everyone else.** The hot customer's lane may be fine, but they can still take all the shared capacity. Set a rate limit per tenant (customer) at the API (API Management `rate-limit-by-key` on the tenant ID).

Also consider a separate topic with its own consumer group. Then their backlog cannot affect normal shop checkout.

**What great candidates add:**
- They ask what needs ordering before they change the key.
- They say that changing a key can itself break ordering. During the switch, events for one order can be in the old and the new partition at the same time. So you empty the old one first, or use a new version.
- They add a sequence number per key, and the consumer checks that it goes up. Then if a later skew fix breaks ordering, you find it in minutes, not from customer complaints.

**Red flags:**
- "Just add more partitions." This does not help one hot key. In Kafka it also moves keys and breaks ordering for work already waiting.
- Splitting into lanes without telling the business that ordering is now only per lane.
- No mention of monitoring lag per partition.

**Follow-up:** *You can't change the key because 30 downstream consumers depend on it. What now?*
Create a new topic with the new key, and run both at the same time. A small program reads `orders.v1` (keyed by customer) and writes `orders.by-order.v1` (keyed by order ID). This can be a stream app, Azure Stream Analytics, or a consumer that publishes again. Move consumers one at a time, starting with those that suffer most. The old consumers keep reading the old topic until they move. You pay for double storage for a few weeks. This is the price of not changing 30 teams all at once.

**Follow-up:** *The whale moves between hot and normal during the day. Does your hot-tenant registry cause reordering?*
Yes. (A "whale" is a very large customer.) If a customer changes from one lane to sixteen in the middle, events for one order can go to two lanes. The fix is to make the choice **fixed for each order**: choose the lane when the order is created, and save it on the order. Then every later event for that order uses the same key. Or change the list of hot customers only at a quiet time, after emptying the waiting messages. Never choose the lane from a live value that keeps changing.

**Follow-up:** *On Service Bus you use sessions keyed by customer. What's the equivalent failure?*
The hot customer's session becomes a bottleneck that handles one message at a time. Only one receiver can lock a session, so all their messages wait behind each other. Also, `MaxConcurrentSessions` limits how many sessions one processor handles. So other customers' sessions wait for a free place. The fix is the same: one session per order, or sub-shard the session ID. Set `MaxConcurrentSessions` from measured throughput, not from the default.

---

### Q42. How do you get exactly-once processing from Kafka into a database?

> **The idea:** A Kafka guarantee stops at Kafka. So the database must be able to reject a repeat by itself.

**Short answer:** You do not. Kafka transactions only cover Kafka to Kafka. What you build is **effectively-once**:

- Write a deterministic message ID (same input, same ID), or the offset (position) itself, into the database.
- Do it in the *same transaction* as the business change, with a unique constraint.
- Commit (save) the Kafka offset only after the database commits.

A crash at any point causes the message to be delivered again, and the constraint blocks the duplicate.

**Full answer:**

First say the hard truth clearly, because this is what they are testing.

- Kafka's idempotent producer stops duplicates *on the write into Kafka*.
- Kafka transactions plus `isolation.level=read_committed` give real exactly-once *inside Kafka*: read from one topic, process, write to another and commit the offset, all together. Kafka Streams `exactly_once_v2` relies on this.
- But your Azure SQL database is not part of that transaction.

As soon as an effect leaves Kafka, you are back to at-least-once delivery plus your own removal of duplicates.

> **Aha!** "Exactly-once" is never a feature of a broker. It is a feature of the **whole path**, and the weakest part is always the system that is not the broker.

**The steps in plain English:**

1. Read a record. It has a deterministic ID (a business key like `QC-20417:inventory-reserve`, or the set `topic-partition-offset`).
2. Start a database transaction.
3. Insert the ID into `processed_messages`, which has a **unique constraint** (the database refuses a second copy).
4. If the insert fails with a duplicate-key error, this record was already applied. Roll back and move on.
5. If not, do the business work **in the same transaction**.
6. Commit. The ID and the effect are saved together, or not at all.
7. Commit the Kafka offset **after** the database commit.
8. If you crash between 6 and 7, the record is delivered again, and step 4 catches it.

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

**A cleaner way: save the offset in the database.** Keep a table `consumer_positions(topic, partition, next_offset)`, and update it in the same transaction as the business write. When the program starts, use `Assign` and `Seek` to go to the saved offsets, instead of trusting Kafka's committed offsets.

Now the database is the only true record of both "what happened" and "where am I". The dedupe table is not needed. The cost: you use `Assign` and not `Subscribe`.

So you manage which partitions you read yourself (or handle the rebalance callbacks very carefully).

| Approach | What it protects against | Trade-off |
|---|---|---|
| **Dedupe table by message ID** | Duplicates from redelivery, replay and producer retries (if the ID is a business key) | The table grows; needs a cleanup job |
| **Offset saved in the database** | Redelivery after a crash; exact point to continue from | You lose automatic rebalancing; a replay from another source is not caught |
| **Natural idempotency** (safe to repeat: `UPSERT` with version check) | Any duplicate, if the operation is "set state to X at version N" | Only works for setting a value, not for adding to it |
| **Kafka transactions** | Kafka-to-Kafka read, process, write | Does not reach the database at all |

> **Watch out!** The order of steps 3 and 5 matters more than people think. Say you save the ID in a *separate* transaction before the work, and the program crashes between them. The work is marked as done, but it never happened. This is much worse than a duplicate. It is data loss with no error.

**What great candidates add:**
- For the dedupe ID they choose a **business key** and not the offset. Then the same event replayed from a different topic (after a migration, for example) is still caught.
- They mention how long to keep the dedupe table, based on the longest possible time before redelivery (replay period plus offset retention).
- They say that Service Bus and RabbitMQ need exactly the same pattern. Service Bus duplicate detection only covers *sending*, inside its time window. RabbitMQ has no duplicate removal at all.

**Red flags:**
- "Turn on `enable.idempotence` and you're exactly-once." That only covers producer retries.
- Committing the offset before the database write.
- Relying on Kafka transactions for an effect outside Kafka.

**Follow-up:** *Your consumer calls an external payment API, not a database. Now what?*
You cannot put PayGate in your transaction. So you ask the provider to handle repeats: send a deterministic idempotency key (`QC-20417:capture`) on every attempt. Then PayGate returns the first result on a retry. On your side, record the attempt *before* the call and the result *after*. If you called and got no answer, treat it as **unknown**, not failed. For an unknown result, ask the provider for the status. Never retry blindly with a new key.

**Follow-up:** *A rebalance happens mid-batch. What can go wrong with stored offsets?*
With `Subscribe`, partitions can be taken away while you are halfway through a batch. If you commit offsets for records you have not finished, those records are lost. If you do not commit what you did finish, they are delivered again (this is fine, because the dedupe catches them). In the partitions-revoked handler, commit only finished work. With the cooperative-sticky assignor, you only lose the partitions that are really being moved, not all of them.

**Follow-up:** *The dedupe table has 4 billion rows and inserts are slowing checkout. What do you do?*
- Split the table by date, and drop old parts instead of deleting rows.
- Keep only the period that covers the realistic redelivery gap (for example 14–30 days, based on offset retention and replay rules).
- Consider a hash-sharded key, and make sure the unique index is the clustered key, so the check is one lookup.
- If the volume is really huge, move dedupe to Cosmos DB with a TTL (time to live) on each item.

The main point to make: the dedupe store is a production database that needs capacity planning. It is not a small extra.

---

### Q43. A consumer group is stuck. Walk me through your diagnosis.

> **The idea:** Slow and stuck look alike at first. Prove which one it is, and keep the evidence before you change anything.

**Short answer:** First prove that it is *stuck* and not just *slow*: compare the committed offsets twice, 30 seconds apart. Then check these in order:

- a rebalance loop (processing takes longer than `max.poll.interval.ms`);
- a poison record (one that always fails) blocking one partition;
- a downstream call that never returns;
- liveness probes (health checks) killing healthy pods;
- a group with no active members.

Save the bad record before you skip anything.

**Full answer:**

It is 02:40 on a Saturday. Suresh's pager (alert device) says `inventory-reserver lag > 15 min time-to-drain`. The first thing a principal does is **not** restart anything. A restart destroys evidence. In Kafka it often makes a rebalance problem worse.

**Step 1: stuck or slow?** They look the same on a lag graph, and need opposite fixes.

```bash
# Run twice, 30 seconds apart, and compare CURRENT-OFFSET per partition.
kafka-consumer-groups.sh --bootstrap-server $BS --describe --group inventory-reserver
```

| What you see between the two runs | Diagnosis | Next step |
|---|---|---|
| Offsets not moving on any partition | **Stuck** | Look for a rebalance loop or a program that hangs |
| Moving, but slower than the topic grows | **Too slow** | Add consumers (up to the partition count) or make processing faster |
| Moving on all but one or two partitions | **Skew or poison** | Read the exact record at the stuck offset |
| `CONSUMER-ID` column empty | **No active members** | The group is dead: crashed pods, bad settings, sign-in failure |
| State stuck in `PreparingRebalance` | **One member is blocking the whole group** | Find the member that will not rejoin |

**Step 2: rebalance loop?** This is the most common cause and the least obvious one.

```bash
kubectl logs deploy/inventory-reserver --since=10m | grep -iE "rebalanc|revoked|assigned|poll interval"
```

You see "revoked" and "assigned" again and again, every few seconds. This means a consumer took longer than `max.poll.interval.ms` between polls (requests for more messages). It was removed, joined again and lost its work.

Every member is pulled into each rebalance. At QuickCart, a downstream inventory call slowed from 50 ms to 8 seconds, and a batch of 500 records took more than five minutes.

The fix is one of these:
- process fewer records per poll (`max.poll.records`);
- raise `max.poll.interval.ms`;
- move slow work off the poll thread.

The fix is **not** to raise `session.timeout.ms`. That setting is about heartbeats ("I am alive" signals), which use a different thread.

> **Aha!** On Event Hubs with the .NET `EventProcessorClient`, the same problem appears as partition ownership moving again and again between processors. The cause is the same: processing takes longer than the ownership lease (time-limited claim).

**Step 3: a poison record?** If one partition is frozen at the same offset, read that exact record without joining the group:

```bash
kafka-console-consumer.sh --bootstrap-server $BS --topic inventory.v1 \
  --partition 7 --offset 1044235 --max-messages 1 --property print.headers=true
```

A record that always fails to deserialise (be read into an object) blocks the partition for ever, because Kafka has no built-in dead-letter queue. The consumer must catch the error, save the record in a `*.dlq` topic with headers that describe the failure, and move on.

**Step 4: the rest of the checklist, in order:**
1. **Thread dump** (a snapshot of what each thread is doing) of a consumer pod. Is the poll thread blocked? Look for a lock, a blocking call on async code, or an HTTP client with no timeout.
2. **Pod restarts** going up: the liveness probe may be killing healthy but busy consumers. A liveness probe should check "is the process alive", not "did I process a message recently".
3. **Committed offsets disappeared** after a quiet period. Offset retention ended. Then `auto.offset.reset` sent the group to `earliest` (a flood of old messages) or `latest` (messages skipped with no warning).
4. **Broker side**: under-replicated (too few copies) or offline partitions, or a quota (usage limit) slowing this client.

**Step 5: only now, act.** Save the bad record (to blob storage or the DLQ topic), then skip past it. To reset offsets, the group must have no active members. So first scale the deployment to zero:

```bash
kubectl scale deploy/inventory-reserver --replicas=0
kafka-consumer-groups.sh --bootstrap-server $BS --group inventory-reserver \
  --topic inventory.v1:7 --reset-offsets --to-offset 1044236 --execute
kubectl scale deploy/inventory-reserver --replicas=12
```

**How it looks on the other brokers:**

| Broker | "Stuck" usually means | First thing to check |
|---|---|---|
| **Service Bus** | Many lock expiries (processing is longer than the lock), or all sessions are locked by dead receivers | Check in Azure Monitor if `DeliveryCount` is rising and `ActiveMessages` is flat |
| **RabbitMQ** | Prefetch is full of unacknowledged messages, `consumer_timeout` is cancelling consumers, or publishers earlier in the chain are blocked | `rabbitmqctl list_queues name messages_unacknowledged consumers consumer_utilisation` |
| **Event Hubs** | Ownership keeps moving, or the checkpoint store (Blob) has a permission failure | Processor logs for ownership claims and checkpoint errors |

**What great candidates add:**
- They say the **effect on customers** first ("inventory reservations are delayed, checkout still accepts orders because of the outbox"). Then the incident gets the right severity.
- They give the incident commander (the person leading the response) a **time to drain**, not a lag number.
- They record the follow-up work that would have caught it earlier. This is an alert on how often rebalances happen. It is also a per-partition alert "offset not moving for 5 minutes".

**Red flags:**
- Restarting everything first.
- Skipping offsets without saving the record.
- Raising `session.timeout.ms` to fix a slow processing loop.

**Follow-up:** *You've skipped the poison record. How do you make sure it's not just lost?*
It is not thrown away. It is in the DLQ topic, with headers for the original topic, partition, offset, error type and stack trace (the list of code calls). A DLQ has an owner, an alert (more than 0 messages for 15 minutes) and a replay tool. After the bug is fixed, you replay the record through the fixed consumer. This is safe because the consumer is idempotent.

**Follow-up:** *Lag is climbing on all partitions and you're already at one consumer per partition. Now what?*
You have reached the limit set by the partition count, so more pods will not help. Options, fastest first:
1. Make each record cheaper: write downstream in batches, cache reference data, remove calls you do not need.
2. Work in parallel *inside* a consumer: process different keys at the same time, and keep the order for each key (a work queue per key in each partition).
3. Drop work that is not important.

Adding partitions is the slow and risky option, because it moves keys. If you do it, empty the waiting messages first.

**Follow-up:** *It turns out the group was fine; the producer stopped. How would you have known faster?*
Monitor the *result*. Alert on "no new records on `orders.v1` for 2 minutes during business hours", or on fewer orders per minute than at the same time last week. Lag alerts only tell you that consumers are behind. They cannot see a producer that stopped with no error.

---

### Multi-region and governance

"Both regions take orders at the same time," says the candidate.

"There's one game console left," says Meera. "Europe sells it, and so does the US, in the same second. Who writes the email to the customer who doesn't get it?"

"So the last console needs *one* owner." The candidate draws a new line. "The US has to ask first, and that costs some milliseconds."

### Q44. Design multi-region messaging for QuickCart. Active-active or active-passive?

> **The idea:** The right design depends on why you want more regions. Each extra region brings delay, copying and choices about who owns writes.

**Short answer:** First ask what multi-region is *for*. Speed, disaster recovery and data residency (where data must be kept) each give a different answer. For QuickCart, this design works:

- a separate broker in each region;
- each region owns its own writes;
- async (delayed) copying only for what other regions must read;
- one global owner for things that are really shared and limited, such as scarce stock;
- failover (switching to another region) by changing routing.

Say the RPO (how much data you can lose) honestly: with async copying it is never zero.

**Full answer:**

In active-active, all regions serve traffic. In active-passive, one region serves and another waits.

QuickCart sells in the EU, US and APAC. In year 3 the board asked for "active-active everything". Your job in the interview is to turn that slogan into decisions.

**Step 1: what is it for?**

| Goal | What it really needs | Typical pattern |
|---|---|---|
| **Low delay** for local customers | Writes handled in the customer's region | Active-active, each region owning its data |
| **Disaster recovery** | A second region that can take over | Active-passive or active-active, with a tested failover |
| **Data residency** (EU data stays in the EU) | Data that never leaves its region | Separate regions; only anonymous or summary data crosses |

QuickCart needed all three, with an agreed **RTO (time to recover) of 15 minutes and RPO of 60 seconds** for order data.

**Step 2: compare the two models honestly.**

| | Active-passive | Active-active |
|---|---|---|
| Who serves traffic | One region; the other waits | Every region |
| Conflicts | None | **Your problem** |
| RTO | Minutes, if the failover works | Near zero for routing; catching up data still takes time |
| RPO | The copying delay | The copying delay (still not zero) |
| Unused capacity | The standby region | Little |
| Biggest risk | Failover is rarely tested, so it does not work | Two regions writing the same thing |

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

1. **A separate broker in each region.** Never spread one Kafka or RabbitMQ cluster across regions. The delay between regions breaks the way servers agree (quorum), and servers wrongly think others have failed.
2. **Each region owns its writes.** A customer has a home region, and that region owns their orders. Two regions never write the same record, so there can be no conflict.
3. **Delayed copying only for read-only views.** Analytics and search indexes get copies. Day-to-day commands do not need to cross.
4. **One global owner for shared, limited things.** Exactly one region owns the stock of each scarce SKU (product code). A reservation from another region is a direct (synchronous) call. The extra delay is worth it, because selling the last console twice costs more than 80 ms.
5. **Failover by routing.** If the EU region fails, Front Door (Azure's global router) sends EU customers to the US. Their unfinished EU work continues when the EU returns, or is replayed from the outbox. Failover always creates duplicates, and idempotency absorbs them.

**For each broker:**

| Broker | Tools for copying across regions | What to know |
|---|---|---|
| **Service Bus** | **Geo-Disaster Recovery** (settings only) and **Geo-Replication** on Premium (settings and data; check current support for partitioned namespaces) | Geo-DR alone loses waiting messages on failover. Geo-Replication copies data, but it is still a primary and secondary model. So you plan how to promote the secondary, and test it. |
| **Kafka** | MirrorMaker 2, or Confluent Cluster Linking | Offsets are converted, not identical. So after failover, a consumer continues from about the right place. Design for duplicates. |
| **Event Hubs** | Geo-DR alias (settings), and geo-replication features (check current status) | Same rule: know if data moves, or only settings. |
| **RabbitMQ** | Federation or Shovel (tools that move messages) between separate clusters | Never one cluster spread across regions. |

> **Production war story:** In a disaster-recovery practice in year 3, QuickCart failed over a Service Bus namespace with Geo-DR, and about 3,000 waiting messages disappeared. The documentation was clear (settings only), but the team had assumed something else. They recovered by replaying from the order outbox. This only worked because the outbox existed. Afterwards, the RPO was written down as "the number of waiting messages at failover", and the design changed to a separate namespace in each region.

**What great candidates add:**
- They say the RPO out loud: "async copying means RPO is not zero. Zero RPO across regions needs synchronous copying (wait for both regions), and the delay is usually too high."
- They insist on a **scheduled failover practice** and an alert on copying delay (not on whether the copy tool is running). For example, the tool can run all day and still be 20 minutes behind.
- They handle data residency clearly: EU personal data is not copied to the US just because it is easy.

**Red flags:**
- "Active-active, and the broker handles conflicts." No broker solves business conflicts for you.
- One cluster spread across regions.
- Saying Service Bus Geo-DR protects messages.

**Follow-up:** *The EU region is down during Black Friday. What happens to in-flight orders?*
- Orders already saved in the EU database (with their outbox rows) are safe. But they are stuck until the EU returns, unless the database is also copied to another region and you promote that copy.
- Front Door sends new EU customers to the US, where their orders are placed. Checkout is slower but works.
- Payment commands for EU orders that are already in the EU Service Bus wait. You tell customers "payment confirming" instead of failing the order.
- When the EU returns, the outbox empties and consumers process the backlog. Idempotency absorbs duplicates from customers who retried.

State the real risk: a customer who retried in the US may now have two orders. So you need a duplicate-order check on the customer's cart ID.

**Follow-up:** *Two regions both sell the last unit of a scarce SKU during a partition. How do you prevent or fix it?*
Prevent it: give each scarce SKU one owning region, and make reservations a direct call to the owner. A network partition here means the regions cannot reach each other. Then the other region cannot reserve. So it saves the order as "pending stock confirmation", or offers it as a backorder (sent later). You choose correctness over availability on purpose, for about 2% of SKUs. For the other 98%, accept eventual consistency (correct after a short delay). Compare the records and fix differences. When you rarely sell too many, send a polite email and a voucher.

**Follow-up:** *How would you prove your RPO of 60 seconds is real?*
Measure it all the time. Write a small heartbeat (test) event every 10 seconds in each region. Alert when the copy in the other region is more than 60 seconds old. Then prove it in a practice: cut the copying, write known records, fail over and count what is missing. An RPO that you have not measured is only a hope.

---

### Q45. Forty teams publish events. How do you govern schema evolution so nobody breaks anybody at 2 AM?

> **The idea:** With many teams, good intentions aren't enough. Let automatic checks block breaking changes before release.

**Short answer:** Make the safe way automatic:

- a schema registry (a store of message shapes) or a contract repository;
- a compatibility rule (backward or full);
- a CI check that fails a pull request with a breaking change;
- producers own their schemas;
- consumer-driven contract tests for critical flows;
- version headers;
- a deprecation (removal) policy with dates.

Add a human review only for changes of *meaning*, which no tool can detect.

**Full answer:**

In year 4, a QuickCart producer renamed `totalAmount` to `orderTotal` at 2 AM. Fourteen consumers broke. By the rules of the time, nobody had done anything wrong, because there were no rules. At principal level, governance means making the right thing the easy thing.

**The rules for safe change:**

| Change | Safe? | Why |
|---|---|---|
| Add an optional field with a default | ✅ | Old consumers ignore it; new consumers handle it being absent |
| Add a required field | ❌ | Old messages (and replays) do not have it |
| Remove a field | ⚠️ | Only after proving no consumer reads it |
| Rename a field | ❌ | It is a removal plus an addition |
| Make a type bigger (int32 → int64) | ✅ in most formats | Check your serialiser (the code that converts objects) |
| **Change a field's meaning** | ❌❌ | No tool detects it, and every consumer breaks without warning |

**The layers of control:**

1. **The producer owns the schema.** Each event type has one owning team, recorded in the event catalogue.
2. **A registry or contract repository.** On Kafka or Event Hubs, use a schema registry with Avro, Protobuf or JSON Schema. Examples are Azure Schema Registry in Event Hubs, or Confluent Schema Registry. Set compatibility to `BACKWARD` or `FULL`. On Service Bus or RabbitMQ, keep JSON Schemas in a shared contracts repository.
3. **An automatic check (CI gate).** Every pull request that changes a schema is compared with the latest registered version. A breaking change fails the build, unless the event's major version changes.
4. **Version on the outside of the message.** Put `schema-version` (or the CloudEvents `dataschema`) in a header or application property, not only in the body. Then a consumer can route by version without reading the body.
5. **A new major version is a new event.** A breaking change publishes `order.placed.v2` next to `v1`. Consumers move, and then `v1` is removed on a published date.
6. **Consumer-driven contract tests** for money flows: consumers publish the fields they depend on, and the producer's pipeline checks them (message pacts in Pact are one way).
7. **An event catalogue** (AsyncAPI documents, or a simple web page) listing owner, schema, consumers, retention and status.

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

> **Aha!** On Kafka, **retention length is a compatibility rule**. If a consumer deployed today can replay events written 7 days (or 7 years) ago, every schema from that period must still be readable. Almost nobody writes this down.

**What great candidates add:**
- A review for changes of meaning. Changing `status` from a fixed list to free text passes every schema check and breaks everything. Such changes need a named reviewer from the main consumers.
- The **tolerant reader** rule for consumers: ignore unknown fields, and do not fail when optional ones are missing.
- Upcasters: a function on the consumer side that turns `v1` into the `v2` shape, so business code handles only one version.

**Red flags:**
- "We'll tell everyone in Slack."
- A central architecture team that approves every schema by hand. This does not work for 40 teams, and it slows everyone down.
- No plan for old events that are replayed.

**Follow-up:** *A team needs a breaking change urgently for a regulatory deadline. Your process says 90 days of dual publishing. What do you do?*
The process serves the business. So you make the period shorter, but you do not skip steps.
1. Publish `v2` next to `v1` at once.
2. Use the catalogue to list every `v1` consumer.
3. Contact each owner directly, and check progress every day.
4. If some consumers cannot move in time, a small adapter that reads `v2` and publishes `v1` gives them more time without blocking the producer.
5. Record the exception and its end date.

**Follow-up:** *How do you find out which consumers actually read a field before you remove it?*
Ask the catalogue first, but do not trust only that. You can add measurement to consumers: the shared serialisation library records (as a metric, not the data) which fields each consumer reads. Or you run consumer contract tests that list the fields they use. As a last step, in a test environment, publish with the field set to a special marker value and see what breaks. Remove it only when you have the evidence.

**Follow-up:** *Service Bus has no schema registry. Does that matter?*
Less than people think. The value of a registry is the compatibility check at build time. You can run that check from a contracts repository in CI, whatever broker you use. What you lose is the broker checking at publish time, so a faulty producer can still publish bad data. Reduce the risk with a shared publishing library that checks the schema before sending, and consumers that dead-letter invalid messages with a clear reason.

---

### Operations and economics

"This broker costs nothing," says the candidate. "It's open source."

"Who installs the updates?" asks Suresh. "And whose phone rings on Sunday night?"

The candidate adds two lines under the zero: engineers, and on-call. "It's free to download," they say.

### Q46. Every RabbitMQ publisher in the cluster has stopped. Walk me through the incident.

> **The idea:** RabbitMQ can stop publishers on purpose to protect itself. So a healthy-looking broker can still block the whole system.

**Short answer:**
1. Recognise it: publishers stop everywhere, consumers keep working, and the broker says it is healthy. This is a memory or disk alarm that blocks publishers on purpose.
2. Find the queue that is using the memory, and empty it by adding consumers.
3. Raise limits for a short time only if needed.
4. Afterwards, limit every queue with `x-max-length` and `x-overflow: reject-publish`, so one backlog can never block the whole cluster again.

**Full answer:**

Black Friday, year 3. NorthStar's warehouse services (which came with the company QuickCart bought) run on RabbitMQ. At 19:12 every service that publishes starts to time out: order hand-overs to the warehouse, label printing, everything.

Consumers are working normally. The broker's health check is green. The first thought is "RabbitMQ is down". It is not. It is **protecting itself**.

> **Aha!** RabbitMQ has a memory limit (the high watermark) and a free-disk limit. When memory goes over the limit, or free disk goes below it, RabbitMQ blocks **every publishing connection in the cluster**, not only the one causing the problem. A backlog of GPS scans can stop checkout.

**Minute by minute:**

```bash
rabbitmqctl status | grep -A5 -E "memory|disk_free"          # which alarm?
rabbitmqctl list_connections name state | grep -c blocked     # how many publishers blocked?
rabbitmqctl list_queues name messages memory consumers consumer_utilisation \
  | sort -k3 -rn | head -10                                    # who holds the memory?
```

The last command shows which queue is the cause. At NorthStar it was `scanner.telemetry` with 12 million messages. Its consumer deployment had been set to zero by mistake during an earlier change.

**Then, in order:**

1. **Empty the big queue.** Add consumers. This is the real fix.
2. **Raise limits only if needed.** Raise the memory watermark for a short time (for example to 0.75 of RAM), with a reminder to change it back. If it stays high, the next incident ends with the process being killed for lack of memory, which is worse than a block.
3. **Free disk space** if that was the alarm: make the disk bigger.
4. **Delete the messages of a queue that is not critical** only if a business owner approves, because this destroys data.

**Prevention, the part that matters:**

```bash
rabbitmqctl set_policy bounded-queues "^(?!amq\.).*" \
  '{"max-length": 1000000, "overflow": "reject-publish"}' --apply-to queues
```

Now a queue that is too full rejects new messages *to itself only*. The publisher gets a nack ("not accepted") through publisher confirms, and can retry or alert. The cluster is not blocked. Also add alerts on `connections_blocked > 0` and on memory getting close to the watermark.

**The same failure on other brokers:**

| Broker | How one workload can hurt everyone | Protection |
|---|---|---|
| **RabbitMQ** | A memory or disk alarm blocks all publishers | Queues with size limits, `reject-publish`, separate vhosts (virtual areas) or clusters for measurement data |
| **Service Bus** | One very busy queue or topic uses up namespace CPU, and everyone is throttled (`ServerBusy`) | Separate namespaces for the very high-volume stream and for commands; alert on namespace CPU |
| **Kafka** | One topic fills the broker disks; brokers stop | Retention by size and time per topic, quotas per client, forecasting of disk growth |

**What great candidates add:**
- They ask *why the queue was so long*. If the answer is "we keep 30 days of measurement data in it", RabbitMQ is being used as an archive. The long-term fix is to move that work to a stream (RabbitMQ streams, Event Hubs or Kafka).
- They keep measurement data apart from critical commands, so a problem affects less.
- They say that publishers must use **publisher confirms** to learn about rejections. Publishers that send and do not wait will lose data with no error.

**Red flags:**
- Restarting the cluster.
- Raising the watermark permanently.
- Not knowing that the block affects the whole cluster.

**Follow-up:** *You set `reject-publish`. Now the warehouse publisher gets nacks during peak. Isn't that just moving the outage?*
It moves it to the right place. Before, one backlog blocked every service. Now only the producer whose queue is full gets a clear signal. That producer should have its own plan for this: save to its local outbox and retry later, drop low-value messages, or alert. Checkout keeps working. Keeping a failure small is the whole point.

**Follow-up:** *The alarm was disk, not memory. What's different?*
A disk alarm usually has one of two causes. The log of a quorum queue or stream grows faster than it is trimmed, or the disk was simply too small. The fix is to add storage (on AKS, make the persistent volume bigger). Also find the queue or stream that holds the most data. Streams need retention by size or age set clearly. Also check that the disk limit itself is sensible compared with the RAM.

**Follow-up:** *Why didn't the broker's health check catch this?*
Because the broker *was* healthy. It was doing exactly what it is designed to do. The lesson: monitor results (publish delay, blocked connections, messages moving from start to end), not only whether each part is up.

---

### Q47. Compare the real cost of 50,000 messages a second on Service Bus, Event Hubs, Kafka and RabbitMQ.

> **The idea:** Each product bills a different unit, so convert the load into that unit first. Then add people costs.

**Short answer:**
- Calculate in the billing unit of each product. Service Bus Standard uses operations, and Premium uses messaging units. Event Hubs uses throughput or processing units. Self-hosted Kafka or RabbitMQ uses servers, storage and engineers.
- Include data transfer and retention.
- Always add the cost of engineers and on-call.

At this volume, Service Bus is usually the wrong tool. Event Hubs or Kafka suits the very high-volume stream. Managed and self-hosted cost the same at a difference of about one engineer's salary.

**Full answer:**

The CFO (finance head) asked QuickCart this question in year 3. The mistake is to open the price page and multiply. A principal answer is a **method**, because prices change, and the interviewer wants to see that the wrong unit will not fool you.

**Step 1: describe the workload exactly.**
- Is 50,000 messages/sec the average or the peak? (QuickCart: 8,000 on a normal Tuesday, 100,000 on Black Friday.)
- What is the average message size? (1 KB → 50 MB/s at 50k/sec.)
- How many separate readers are there? (Fan-out, one message to many readers, multiplies reads.)
- Retention and replay? (Days, months or years.)
- Regions and copies?

**Step 2: price each product in its real unit.**

| Option | Unit you pay for | Hidden multiplier | Fit at 50k/sec |
|---|---|---|---|
| **Service Bus Standard** | Operations (send, receive, complete, even receives that return nothing) | One message to a topic with 3 subscriptions, completed = 1 send + 3 deliveries + 3 completions ≈ **7 operations** | Poor: throttling (slowing down) and a surprising bill |
| **Service Bus Premium** | Messaging units, in steps (1, 2, 4, 8, 16) | The steps: going from 8 to 16 doubles the bill | Yes for command traffic; usually no for the big stream |
| **Event Hubs** | Throughput units (Standard), processing units (Premium) or capacity units (Dedicated) | Limits on both incoming *and* outgoing data; each consumer group reads the whole stream | Designed for this |
| **Kafka, self-hosted on AKS** | Virtual machines, disks, transfer between zones and regions | **Engineers**: a serious cluster needs 0.5–1.5 FTE (full-time people) | Yes, with an operations team |
| **Kafka, managed (Confluent Cloud on Azure)** | Cluster units, throughput, storage, connectors, outgoing data | Connectors and networking | Yes, little operations work |
| **RabbitMQ, self-hosted** | Virtual machines, disks, engineers | Above its comfortable rate you must split across clusters | Struggles with a continuous very large stream saved to disk |

> **Production war story:** A QuickCart team put click events on Service Bus Standard: 8,000 events/sec into a topic with six subscriptions. Each event cost 1 send + 6 deliveries + 6 completions = **13 operations**. So the bill was about 13 times what they had planned, and throttling was constant too. Finance found it three months later. Moving the stream to Event Hubs cut that cost to a small part of what it was. The lesson: **calculate operations, not messages.**

**Step 3: add what the spreadsheet forgets.**

| Cost | Why it is forgotten | How to include it |
|---|---|---|
| **Engineering time** | It is in a different budget | FTE × full salary cost ÷ 12 |
| **On-call** | It feels free | Number of people in the rota × on-call payment × tiredness risk |
| **Transfer between zones and regions** | Replication factor 3 (three copies) triples writes across zones without anyone noticing | GB/month × transfer price |
| **Retention storage** | Grows every day | Daily volume × retention × copies, with cheaper tiers for old data |
| **Peak sizing** | You pay for Black Friday all year | Managed services that grow by a setting, compared with clusters that take hours to rebalance |
| **Time to production** | A delay costs money | Months to production × value of the feature |

**Step 4: decide at the break-even point, not line by line.** In the repo's case study, self-hosted Kafka looked cheaper for servers. But adding 1.5 engineers reversed the result. The fully managed Event Hubs plus Service Bus design was cheaper in total, *and* reached production about two months sooner.

Treat these as illustrative, not as real quotes. The point is the shape of the comparison.

**What great candidates add:**
- They refuse to give prices without a date and a source, and use the Azure pricing calculator live.
- They calculate **peak and normal load** separately, and consider changing capacity by season. For example, QuickCart has 8,000 messages a second on a normal Tuesday, and 100,000 on Black Friday.
- They name what decides it: "if we already have a strong Kafka team, running it ourselves makes sense. If not, the managed option is cheaper once people are counted."

**Red flags:**
- Counting messages instead of operations on Service Bus Standard.
- Leaving out engineering time.
- Giving a price from memory as if it were current.

**Follow-up:** *The CFO says the messaging bill doubled last month. What do you do in the first week?*
- **Day 1:** split the bill by resource and meter in Cost Management, and find which line changed.
- **Day 2:** compare with traffic and deployments. A doubled bill with the same traffic usually means one of three things. A step change (Premium went from 4 to 8 messaging units). A client behaving badly (empty receive loops on Standard, a flood of retries). Or a new consumer group reading a stream again.
- **Day 3–4:** fix the cause, add a budget alert per resource, and use the right unit for future estimates.
- **Day 5:** report the cause, the fix, and the protection that stops it happening again.

**Follow-up:** *Why is "messaging units double the cost" a design concern, not just a finance concern?*
Steps change when you add capacity and how you protect busy periods. You add capacity before known events (Black Friday). You set an early alert on namespace CPU and do not wait for throttling. You may split workloads across namespaces. Then one busy workload does not force the whole namespace up a step.

**Follow-up:** *When is self-hosting Kafka the right call despite all this?*
- You already have the skills and people.
- You need features that managed options do not give you. Examples are the full Kafka Connect and Streams tools, special settings, and very long tiered retention at your own storage prices.
- Rules about where data is held prevent using a supplier.
- You are so large that the extra price of a managed service is more than the cost of a team.

---

### Q48. How would you test a messaging system before it goes to production?

> **The idea:** Messaging problems hide in repeats, delays and failures. So your tests must cause them on purpose.

**Short answer:** Test in four layers:

1. Function tests with real brokers in containers or a development namespace.
2. A clear **duplicate-delivery test** for every consumer.
3. Load tests and long (soak) tests at twice the peak for hours, measuring delay from start to end and whether lag stays stable.
4. Chaos tests (breaking things on purpose): kill brokers and consumers, slow dependencies and send poison messages.

Then test the *operations*: run the runbooks (written steps), the DLQ replay and a failover practice as if they were code.

**Full answer:**

> **Aha!** Nobody finds a broken idempotency check by accident in testing. They find it as a double charge in production. If there is no duplicate-delivery test, you cannot say the property is true.

**Layer 1: function tests.**

| Broker | Local option | Be careful |
|---|---|---|
| **Kafka** | Testcontainers (a real broker in Docker) | Use the same client settings as production |
| **RabbitMQ** | Testcontainers or a Docker container with the management plugin | Test with quorum queues, not the classic default |
| **Service Bus** | The Service Bus emulator (check status and which features it covers), or a real development namespace | Features such as sessions, transactions or some filters may need a real namespace |
| **Event Hubs** | The Event Hubs emulator (check status), or a real namespace | Checkpoint store behaviour needs real Blob storage or Azurite |

**Layer 2: the correctness tests that must exist.**
- **Deliver twice, check there is one effect.** For every consumer that changes money, stock or anything the customer sees.
- **Wrong order.** Deliver `OrderCancelled` before `OrderPlaced`. Check the consumer handles it (waits, sets it aside, or uses a version check).
- **Poison message.** Check it reaches the DLQ within the set number of attempts, and the queue or partition keeps moving.
- **Outbox crash points.** Stop the relay after it publishes but before it marks the row as sent. Check the duplicate is absorbed later.

**Layer 3: load and soak.**
- Load to **2× the known peak** for at least an hour. (Before its first Black Friday on the new platform, QuickCart tested 200k events/sec for four hours.)
- Measure **p99 end-to-end delay** (99 of 100 are faster), from publish to effect, not the broker's average throughput.
- Watch **lag stability**. Lag that goes up and down is fine. Lag that keeps going up means not enough capacity.
- Run at 30% load for 24–72 hours to find connections that are not closed, slow memory growth, surprises with offset retention and expired certificates.
- Use Azure Load Testing (JMeter or Locust scripts) to drive the API, and the broker's own performance tools for raw broker limits.

**Layer 4: chaos.** Azure Chaos Studio can kill pods, load the CPU or add network delay. For brokers you also write your own faults.

| Fault | To pass |
|---|---|
| Kill one Kafka broker during load | Writes continue (`min.insync.replicas` still met) |
| Kill two brokers that hold one partition | Writes are rejected clearly, never lost without an error |
| Kill a consumer in the middle of a message | Delivered again, duplicate removed, one effect |
| Slow the payment provider to 30 seconds | Locks renew or are long enough; no storm of rebalances; no duplicate captures (charges) |
| Send a poison message | Dead-lettered; the flow continues |
| Fill a broker disk | Gets worse slowly and alerts; does not drop data without an error |
| Fail a whole region | RTO and RPO met |

> **Watch out!** "Slow a dependency to 30 seconds" finds more production bugs than all the other tests together. It causes lock expiry on Service Bus, rebalances on Kafka and `consumer_timeout` cancellations on RabbitMQ, all at once.

**Layer 5: test the operations.** Can an on-call engineer follow the runbook? Does the DLQ alert really fire? Does the replay tool send to the right queue? Does the failover practice finish inside the RTO? Run these as planned exercises (game days) with a timer.

**What great candidates add:**
- Tests use **production-like settings** (lock durations, prefetch, partition counts), because default values hide the bugs.
- Contract tests between producers and consumers in CI.
- A **shadow mode** before going live: new consumers process real traffic and compare results, but do not write anything. For example, the new shipping consumer works out every label, and no printer moves.

**Red flags:**
- "We have unit tests with fake brokers."
- Load tests that only check throughput, never delay or the lag trend.
- No chaos or failover testing.

**Follow-up:** *What happens if your outbox relay crashes right after publishing to Service Bus, before marking the row as sent?*
After restarting, the relay sees the row as unsent and publishes it again. So there is a duplicate. Two layers stop it. First, set the Service Bus `MessageId` to the outbox row ID, and turn on duplicate detection for the queue or topic. This drops the second send if it is inside the detection window. Second, the consumer is idempotent anyway, which covers anything outside the window. The test proves it: stop the relay at exactly that point. Then check there is one effect downstream.

**Follow-up:** *How do you load test a dependency you don't control, like PayGate?*
You do not load test their production system. You build a simulator (a fake copy) that behaves like their API: the same delays, error rates and rate limits (from their documentation and your production data). Use their sandbox (test system) only for function checks. The simulator also lets you create the failures that matter: timeouts with an unknown result, 429 responses and slow replies.

**Follow-up:** *Your load test passes but production still falls over at peak. What did the test miss?*
Usually one of these:
- the shape of the data (real traffic has hot keys; the test used random keys);
- the cache state (the test ran with a full cache; production started with an empty one);
- how the dependency behaves (the real provider throttled you);
- time (the test ran 20 minutes; production ran four hours, and a slow leak caught up).

The fix is to replay sampled real traffic patterns and to run longer.

---

### Estate design

"We have three brokers," says Meera. "Is that one too many?"

"Who decided on the third one?" asks the candidate.

"Nobody," says Meera. "It came with a company that we bought."

"Then I'd write down first which work goes where. After that, I can tell you if three is too many."

### Q49. When would you deliberately run two brokers, and how do you stop it becoming a mess?

> **The idea:** Two brokers can each fit a different kind of traffic. They need a clear border and someone who owns the link between them.

**Short answer:** When the system has two really different kinds of traffic:

- a **very high-volume stream** of facts that many services watch and may replay (Kafka or Event Hubs);
- **commands** with one owner, retries, scheduling and a dead-letter path (Service Bus or RabbitMQ).

To keep it under control, follow these rules. Write a rule for which traffic goes where. Give one team the bridge (the part that connects them). Make the bridge copy and not move, and make it idempotent. Count the double operating cost honestly.

**Full answer:**

By year 3, QuickCart had both kinds.
- Order events, click events and inventory changes reached up to 100,000 a second. A dozen services read them, and they fed a 7-year analytics store.
- Payment captures, stock reservations and notifications ran at about 3,000 a second. Each had exactly one owner who needed retries, scheduled reminders and a dead-letter queue.

If you force both onto one broker, you must rebuild the other broker's strengths in your own code:

| If you force… | …onto | You end up rebuilding |
|---|---|---|
| Commands | Kafka | Retry with growing waits, scheduling, a DLQ per message, delayed redelivery (2–3 weeks of work, then maintenance for ever) |
| The big stream | Service Bus | Replay, cheap fan-out to many readers, long retention, and you get a very large bill |
| The big stream | RabbitMQ | Long retention and replay (streams help, but not for 7 years) and protection from memory alarms |

**The four rules:**

1. **Write the rule down**, so a new engineer can use it without asking: *"An event many services observe and anyone might replay → Event Hubs/Kafka. A command with one owner, retry semantics and a dead-letter path → Service Bus."*
2. **One team owns the bridge.** The part that turns `OrderPlaced` facts into `CapturePayment` commands is the riskiest part of the design.
3. **The bridge copies, never moves, and is idempotent on both sides.** It sets `MessageId` in a deterministic way, so Service Bus duplicate detection and consumer dedupe both work.
4. **Count the cost honestly:** two on-call runbooks, two upgrade cycles, two sets of dashboards and two sets of failure types.

> **Aha!** A good mixed design and a bad one look the same on an architecture diagram. The difference is this: was the rule *decided* and written down, or did it just *happen* because two teams each chose their favourite?

**What great candidates add:**
- An automatic architecture check (a CI rule or a regular report). It flags a new Service Bus topic with more than five subscriptions (it should probably be a stream). It also flags a Kafka topic used for commands with one consumer (it should probably be a queue).
- One way of monitoring both: the same `traceparent` (tracing ID) passed along, and the same lag and DLQ dashboards.

**Red flags:**
- "One broker is always simpler." It is simpler to buy, but not always simpler to build on.
- No owner for the bridge.

**Follow-up:** *The bridge goes down for an hour. What happens?*
The stream keeps accepting events (Event Hubs keeps them). Commands are simply not created during that hour. When the bridge returns, it continues from its checkpoint (saved position) and creates the waiting commands. Payments are late, not lost. You need the alert "bridge checkpoint not advancing for 5 minutes". The incident runbook tells support what to say to customers: "payment confirming".

**Follow-up:** *A team wants to add RabbitMQ as a third broker for its routing features. Do you allow it?*
Only with a strong reason. Ask which routing feature they need. Ask whether Service Bus subscription filters (SQL and correlation filters) can do it. They usually can. It may be really needed, for example by a partner connection that uses AMQP 0-9-1 with complex header routing. Then allow it with conditions. They run it, and it follows the same monitoring standards. The decision is recorded in an ADR (architecture decision record) with a review date.

---

### Q50. You inherit a system with 40 million messages in one RabbitMQ queue. What do you do?

> **The idea:** A huge queue is a symptom. Stabilise it, decide whether the data still matters, then fix why it grew.

**Short answer:**
1. Make it stable first: check if publishers are blocked, if consumers are connected and working, and if the backlog is growing.
2. Ask if the data is still worth processing (a business decision).
3. If it is, move the backlog to separate servers and empty it at a controlled speed, away from live traffic.
4. Fix both causes: why it grew, and why it was *allowed* to grow.
5. If a queue was being used as an archive, fix the architecture.

**Full answer:**

This is exactly what you found at NorthStar after QuickCart bought it. `shipment-events` held 40 million messages. There was a requirement to "keep 30 days of events for replay", and someone built it as a queue that nobody read.

**The order matters:**

1. **Make it stable.** With 40 million messages, the server is probably near its memory watermark (limit). Then publishers across the cluster are blocked, or soon will be (see Q46).
   ```bash
   rabbitmqctl list_connections name state | grep blocked
   rabbitmqctl list_queues name messages memory consumers consumer_utilisation
   ```
2. **Sort out the situation.** `consumer_utilisation` near 1.0 means consumers are fully busy, so add more. Near 0 means they are stuck, so adding more does nothing. Is the backlog growing (emergency) or getting smaller (plan the time)?
3. **Ask if the data still matters.** Old notifications or measurement data may be worth deleting. That is a **business decision**, made by a named owner and written down.
4. **If it must be processed, separate the recovery.** Use Shovel to move the backlog to a separate queue on separate servers, and empty it at a controlled speed. Then processing old work does not compete with live traffic for the same memory.
5. **Fix why it grew.** A dead consumer, a failed deploy or a real lack of capacity. Also fix why nobody noticed: 40 million does not happen in one hour, so alerts on queue size and growth were missing.
6. **Fix why it was allowed to grow.** Limit every queue (`max-length` with `reject-publish`).
7. **Fix the architecture.** A queue holds current work. It is not an archive. A replay need belongs on a stream: RabbitMQ streams for days, Event Hubs or Kafka for longer, with Capture to a data lake for years.

| If the queue holds… | Likely right answer |
|---|---|
| Notifications older than a day | Delete them after approval; nobody wants a "your order shipped" email from last week |
| Measurement data | Delete it, or export it in bulk to storage; process only summaries |
| Orders or payments | Empty it carefully, away from live traffic, with idempotent consumers and reconciliation (comparing records) |
| "Replay history" | Export to a stream or data lake; delete the queue |

**What great candidates add:** they communicate before acting (an incident channel, a business owner, a timeline). They check that consumers are idempotent *before* emptying the queue, because processing at high speed will show every duplicate-handling bug at once.

**Red flags:** starting with "how do I process 40 million messages faster?"; deleting messages about money without approval.

**Follow-up:** *The business says all 40 million must be processed, and in order. Now what?*
First check whether "in order" means across everything (almost never true) or per key (per shipment). If per key, you can work in parallel across keys: use a consistent-hash exchange to split into N queues, each with a single active consumer. Empty the queue on the separate cluster at a speed the downstream systems can handle. At the end, make a report that compares processed IDs with the original set.

**Follow-up:** *How do you stop the same thing happening on the new Service Bus estate?*
Service Bus has size limits for queues and topics, not memory alarms. But a forgotten subscription still grows until it reaches the limit, and then sends to the topic fail. The same protections apply: alert when the number of active messages grows, and on the age of the oldest message. Delete unused subscriptions, or set auto-delete-on-idle. Never use a queue or subscription as an archive.

---

### Q51. When would putting Dapr in front of your broker be a mistake?

> **The idea:** Dapr offers what all brokers share. If you need a broker's special feature, that layer gets in the way.

**Short answer:** When you chose your broker for the features that Dapr hides. (Dapr is a helper process that gives apps one common interface.) Dapr's pub/sub API only offers what every supported broker can do.

So Kafka replay and offset control, Service Bus sessions and scheduling, and RabbitMQ's richer routing are lost behind it. Use Dapr when you have many programming languages, when you really do not know the broker yet, or when you want its DLQ, retries and outbox for free.

Do not use it if you will end up going around it.

**Full answer:**

In year 4, QuickCart's platform team started using Dapr on Azure Container Apps for 40 consumer services. It worked well for most of them. It went badly for two, and the reasons are the interview answer.

| You chose… | …for | Under Dapr pub/sub |
|---|---|---|
| Kafka / Event Hubs | Throughput and fan-out | ✅ Kept |
| Kafka / Event Hubs | **Replay and offset control** | ❌ Dapr owns the offsets |
| Service Bus | **Sessions and scheduled messages** | ❌ Not part of the common API |
| RabbitMQ | **Exchange routing, priorities** | ⚠️ Reduced to simple topics |
| Any | DLQ, retries, outbox | ✅ Dapr adds them, even on Kafka |

**Use Dapr when:**
- Teams use several languages: one messaging API across .NET, Python, Node and Go.
- You really do not know the broker yet, or running on several clouds is a firm requirement.
- You use Kafka and want dead-letter topics, retries set in settings and an outbox, without building them.

**Do not use it when:**
- The service depends on a special feature of the broker. QuickCart's payment saga (a multi-step process) relied on Service Bus sessions, so it stayed on the native SDK (the broker's own library).
- You have one language, one broker and no plan to change. Then you pay for a sidecar (helper container) on every pod, for flexibility you will never use.
- The delay limits are very strict, or the team is too small to run one more part.

> **Watch out!** By default, Dapr wraps the data in a **CloudEvents envelope** (a standard wrapper). A consumer on the same topic that does not use Dapr suddenly sees an envelope instead of the order. Also, the envelope `id` is not a stable business key, so it cannot be used for idempotency. Keep your own deterministic ID inside the data, or use raw payload mode (no envelope) where you have both kinds of consumers.

**What great candidates add:** the sign that Dapr costs more than it saves. You add a native Kafka or Service Bus client next to `DaprClient` to reach a feature. They also give the option for teams that only use .NET. This is a library such as MassTransit, NServiceBus, Wolverine or Brighter (check current licences).

**Red flags:** "Dapr makes brokers interchangeable", with nothing about what is lost.

**Follow-up:** *You need to replay seven days of events for one Dapr-based service. How?*
Not through Dapr. Run a one-time native Kafka or Event Hubs consumer that reads from a time and publishes again to a replay topic that the Dapr service subscribes to. Or for a short time, point a separate consumer group at the stream. In both cases, the service must be idempotent. If replay is normal for that service, it should not be behind Dapr.

**Follow-up:** *What new failure modes does the sidecar add?*
- The sidecar can be unhealthy while the app is healthy (and the other way round).
- The app can start before the sidecar is ready.
- Limits on the sidecar's resources can reduce throughput.
- Dapr version upgrades become part of your release process.

Monitor sidecar health and Dapr's own metrics, together with the broker's.

---

### Q52. You're the platform architect. Design the "golden path" for messaging across 40 teams.

> **The idea:** Teams follow a standard when it is the easiest path. Give them templates and safe defaults, and measure use.

**Short answer:** Make the right way the easy way:

- broker setup written as code, from a template;
- a naming rule;
- ownership information on every queue and topic;
- a required DLQ policy, with alerts and a replay tool;
- monitoring turned on by default (trace passing, lag and time-to-drain dashboards);
- a contracts catalogue with compatibility checks in CI;
- a written process for exceptions.

Measure how many teams use it. Do not just order them by email.

**Full answer:**

Before the golden path, QuickCart had 300 Service Bus entities (queues, topics and subscriptions) and 140 Kafka topics. During an incident, nobody could answer "who owns `tmp-orders-2`?" The golden path fixed this in six months.

| Part | What the platform provides | Why |
|---|---|---|
| **Broker setup as code** | Bicep modules (Service Bus queues, topics, subscriptions with sensible defaults) and Kafka topic definitions (for example Strimzi `KafkaTopic` resources or Terraform) | Nothing created by clicking in the portal; changes can be reviewed |
| **Naming** | `<domain>.<entity>.<event>.v<major>` for events; `<service>.<command>` for queues | Shows the owner and purpose at once |
| **Ownership** | Required tags: owning team, on-call rota, data classification, reason for retention | In an incident, you find a person in seconds |
| **Defaults** | Lock duration, `MaxDeliveryCount`, duplicate detection, partitions and retention set from guidance, not left as they come | Fewer easy mistakes |
| **DLQ policy** | Every queue and subscription has an alert on DLQ size, an owner and access to a shared replay tool | A DLQ with no owner is a place where data gets lost |
| **Monitoring** | A shared .NET package: OpenTelemetry, `traceparent` in application properties, standard metrics; dashboards per service created automatically | Every new service can be traced from the first day |
| **Contracts** | Schema in the catalogue, compatibility check in CI, AsyncAPI document created | Breaking changes found at review |
| **Service template** | `dotnet new quickcart-consumer`: idempotent consumer, inbox table (handled IDs), outbox publisher, health checks, KEDA scale rule | The safe pattern is the starting point |
| **Exceptions** | An ADR (decision record) with a review date | Flexibility without losing control |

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
- **Scorecards**: a weekly report that shows each team's queues and topics with no owner, DLQs with no alert, and consumers without idempotency tests. Teams fix what they can see.
- The platform team treats other teams as **customers**. The golden path wins by being faster than other ways, not by being a rule. For example, one template gives a team its queue, its alert and its dashboard.
- Azure Policy to *block* the worst cases (for example namespaces with local SAS password sign-in enabled, or open public network access). Everything else is advice.

**Red flags:** a 60-page standards document that nobody reads; a central team that must approve every queue.

**Follow-up:** *A senior team refuses the golden path because "our use case is special". What do you do?*
Listen first. Sometimes they are right, and the path has a gap. Then improve the path for everyone. If they are not right, the exceptions process applies. They write why in an ADR, and accept that they own the operating results (their own alerts, their own runbook). The exception has a review date. You do not block them. You make the cost of being different visible.

**Follow-up:** *How do you measure whether the golden path is working?*
Track:
- the time for a new consumer to reach production;
- the percentage of queues and topics with owner tags and DLQ alerts;
- incidents caused by a known mistake that the path prevents;
- the average time to find an owner during an incident.

If teams use it without being told to, it is working.

**Follow-up:** *What's the one default you'd fight hardest for?*
Idempotent consumers, with a real duplicate-delivery test in the template. Every broker delivers at least once. Every other safety tool (outbox, retries, failover, replay) creates duplicates. Without idempotency, all of them corrupt data.

---

## Part B · System design rounds

"You've drawn nine boxes," says Meera. "Which one can we leave out?"

"None," says the candidate.

"Then tell me for each one what breaks without it."

At box six, the candidate stops and takes it out again.

Each round has the same shape: clarify, estimate, draw, choose, follow the data, break it, weigh the trade-offs, and plan the first year. The numbers are illustrative capacity maths for the exercise, not measurements. For anything about Azure limits, "check the current docs", because limits change.

### Q53. Design QuickCart's Black Friday order pipeline: 100,000 events a second across the EU, US and APAC.

> **The idea:** First split the traffic into events and commands. Then plan how each region keeps working and how repeats are handled.

**Short answer:** There are two kinds of traffic, so use two brokers.
- Each region's database saves orders with an outbox.
- CDC (reading database changes) or a relay sends them to a regional Event Hubs stream (Kafka-compatible), sized for the very high volume.
- A bridge turns the few facts that need action into Service Bus commands (sessions per order, DLQ, scheduling).
- Customers have a home region, and each scarce SKU has one owning region.
- Analytics gets everything through Capture (automatic saving to storage).
- Failover is done by routing, and idempotency absorbs duplicates.

**Full answer:**

**1 · Clarify the requirements.** Set priorities. Not everything can be top priority (P0).

| Requirement | Priority | Target |
|---|---|---|
| No lost orders | P0 | An accepted order is always delivered or clearly cancelled |
| No double charges | P0 | Zero duplicate captures (charges) |
| Peak throughput | P0 | 100k events/sec for 4 hours |
| Critical path | P0 | Order accepted → payment authorised, p99 (99 of 100) under 1 second |
| Lose a region | P0 | Keep selling |
| Analytics | P1 | 7 years, can be queried, at most 5 minutes old |
| DR (disaster recovery) | P1 | RTO (time to recover) 15 minutes, RPO (data you can lose) 60 seconds for orders |
| Notifications, shipping | P2 | Within 5 minutes |

**Things clearly not required** (saying this saves months). No ordering across everything (per order is enough). No direct inventory check except for scarce SKUs. No zero RPO across regions.

**2 · Estimate capacity.**
- Peak orders: about 3,000/sec across the platform.
- Each order creates about 10 events (placed, authorised, reserved, allocated, notified…) → \~30k/sec.
- Click events \~60k/sec.
- Inventory changes \~10k/sec.
- Total ≈ **100k events/sec**.
- At \~1 KB per event, that is **\~100 MB/s** coming in at peak.
- The EU is \~60% of peak → \~60k/sec in the EU region.
- If one consumer instance handles \~1,500 events/sec, the EU needs \~40 consumers for one group. So use **\~80 partitions**, which gives 2× spare room. (Partitions are hard to change later, so size for the peak.)
- Normal load is about 8k/sec → \~690 GB/day of raw data for the analytics lake. After column-based compression, this is a few hundred terabytes over 7 years.
- On Event Hubs Standard, one throughput unit is about 1 MB/s or 1,000 events/sec of incoming data, and a namespace has a maximum number of units. 60 MB/s in one region points to **Premium or Dedicated** (check current limits and partition maximums).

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
| 100k/sec stream, many readers, replay, 7 years of history | **Event Hubs** (Kafka endpoint) or Kafka | Service Bus: cost and throttling at this rate. RabbitMQ: would need several connected clusters and cannot hold years. |
| Process per order, retries, DLQ, scheduled reminders | **Service Bus Premium** | Kafka: you would have to build DLQ, growing retry waits and scheduling yourself |
| Delay on the critical path | Event Hubs for the busy path; Service Bus carries commands where \~100–200 ms is acceptable | Measure p99 in load tests instead of trusting typical numbers |

**5 · Data flow for QC-20417.**
1. Geeta clicks Buy.
2. The EU Order API saves the order and an outbox row in one transaction, and returns "order received".
3. The relay publishes `OrderPlaced` with the key `QC-20417`.
4. The bridge creates `CapturePayment` with `SessionId = QC-20417` and `MessageId = QC-20417:capture`.
5. The payment worker charges with PayGate, using that idempotency key.
6. `PaymentCaptured` goes back to the stream.
7. Inventory, shipping and notifications react.
8. Capture saves everything in the data lake.

**6 · Failure modes.**

| Failure | What happens | Why it is safe |
|---|---|---|
| Event Hubs unavailable | Orders are still accepted; the outbox grows | The outbox separates accepting from publishing |
| Relay crashes after publishing | Duplicate `OrderPlaced` | Services later in the chain remove duplicates by order ID |
| Payment worker crashes during capture | Message delivered again | PayGate idempotency key + a local record of the attempt |
| Poison command | Dead-lettered after `MaxDeliveryCount` | DLQ alert, owner and replay tool |
| EU region lost | EU customers are sent to the US | Orders in the EU database wait; idempotency absorbs retries |
| Very popular SKU | One partition is hot | Key by `sku` only for inventory; split further if needed |

**7 · Trade-offs.** Two brokers mean two runbooks and a bridge to own. Event Hubs is not full Kafka (if you need features such as compaction, transactions and Connect, check they are supported). You become tied to Azure, and this is real. Premium tiers grow in steps, so add capacity before Black Friday.

**8 · Month 1 / 6 / 12.**
- **Month 1:** an outbox in the Order API, an idempotency store and the duplicate-delivery test. One region works from start to end with Event Hubs and Service Bus. Add dashboards for lag and DLQ.
- **Month 6:** all consumers moved, bridge made reliable, load tested at 200k/sec for 4 hours, chaos tests passing, second region live.
- **Month 12:** third region (APAC), one owner for scarce SKUs, automatic monthly failover practice, cost per order tracked as a measure.

**What great candidates add:** a shadow phase before the switch (run the new system without effect, and compare). Never test a release on a small share of users (canary) during the busy period itself. Add capacity before the event, and do not just react to throttling.

**Red flags:** one broker for everything with no reason given; direct calls from checkout to every other service; no outbox.

**Follow-up:** *Black Friday traffic is 3× your forecast. What breaks first and what do you do?*
Probably the consumers that do heavy work (payments, inventory), not the stream, which absorbs sudden rushes. Lag grows, and time to drain is the number to watch.
- Add consumers up to the partition count (KEDA, an autoscaler, does this automatically if set up).
- Apply the pre-approved increases of Premium capacity.
- Switch on the planned steps for reduced service: pause recommendations and extra data that is not critical, delay marketing messages, keep checkout and payments first.

**Follow-up:** *Why not let the Order API publish directly to Event Hubs and skip the outbox?*
Because that is a dual write (two separate writes). The database commit and the publish cannot happen as one step. So a failure between them either loses the event (order saved, never shipped), or publishes a false event (event sent, transaction rolled back). With the outbox, "order accepted" is guaranteed by the database, and publishing is a background job that can be retried.

**Follow-up:** *Where does the 1-second p99 budget go?*
Roughly:
- API and database commit: tens of milliseconds.
- Relay picking up the row: tens to low hundreds (CDC, or checking very often).
- Stream to bridge: tens.
- Service Bus step: up to a couple of hundred.
- PayGate authorisation: the largest part.

That is why you measure the whole path with distributed tracing. The first settings to tune are how often the relay checks, and the Service Bus step.

---

### Q54. Design a payments event pipeline with zero message loss and no double charges.

> **The idea:** Losing a payment and charging twice are different risks. Protect against each one at every step.

**Short answer:**
- **No loss** comes from the database outbox, durable (saved to disk) broker settings and reconciliation (comparing records).
- **No double charges** come from idempotency at every step. Send a deterministic payment key to the provider. Record attempts with a unique constraint. Use sessions per order for ordering. Handle clearly a timeout where the result is unknown.
- Card data never enters the messaging system. Only tokens (stand-in codes) do.
- A daily comparison with the provider's settlement file (list of money moved) is the last safety net.

**Full answer:**

**1 · Clarify.** Which operations (authorise, capture, refund)? What peak rate? Does the provider support idempotency keys? What is the PCI (card security rules) scope (card data must stay out of messages)? "Zero" compared with what? QuickCart's answer: every day, the provider's settlement report must match QuickCart's ledger (money record) exactly.

**2 · Estimate.** Peak \~3,000 orders/sec → \~3,000 authorisations/sec, a similar number of captures later, plus refunds. Messages are small (under 2 KB). This is **command traffic**, not a huge stream, so it fits Service Bus Premium. Choose the number of messaging units from a load test, not from a guess.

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

**4 · The steps for one capture, in plain English.**
1. Receive `CapturePayment` for QC-20417 (session `QC-20417`, `MessageId = QC-20417:capture`).
2. In the ledger, insert an attempt row with key `QC-20417:capture` and status `Pending`. If the key exists and is `Succeeded`, complete the message and stop. If it exists and is `Pending` or `Unknown`, go to step 6.
3. Call PayGate with idempotency key `QC-20417:capture`.
4. On success, in one transaction mark the attempt `Succeeded` and write a `PaymentCaptured` outbox row. Complete the message.
5. On a clear decline, mark `Declined`, send `PaymentFailed`, and complete the message.
6. On a timeout or lost connection, the result is **unknown**. Mark `Unknown`, then ask PayGate for the status of that idempotency key before doing anything else. Never retry with a new key.
7. On a short-lived provider error, abandon the message so it is delivered again after a wait. After `MaxDeliveryCount` it is dead-lettered and a person looks at it.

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

**5 · Durability settings.**
- Service Bus Premium with duplicate detection on the command queue.
- PeekLock (never ReceiveAndDelete for money).
- A lock duration longer than the slowest provider call, plus lock renewal.
- Sessions for ordering per order, so a refund cannot pass its capture.
- If any part uses Kafka: `acks=all`, `min.insync.replicas=2` and replication factor 3.

**6 · Failure modes.**

| Failure | Without this design | With this design |
|---|---|---|
| Worker stops after PayGate succeeds, before completing the message | Delivered again → second charge | Ledger shows `Pending`; the status query finds the capture; no second call |
| PayGate times out | Retry with a new key → double charge | `Unknown` → status query with the same key |
| Lock expires during a slow call | A second worker charges again | Lock renewal + ledger key + provider idempotency |
| The relay publishes a message twice | Two captures | Duplicate detection + ledger key |
| A bug drops a message | Loss with no error | Reconciliation finds orders with no capture |

**7 · Trade-offs.** Writing to the ledger adds delay to every capture. Sessions limit parallel work per order (fine here, because each order has few messages). Reconciliation runs in batches, so a rare problem is found within a day, not within a second. These are the right choices for money.

**8 · Month 1 / 6 / 12.**
- **Month 1:** ledger, idempotency keys, handling of unknown results, and the "deliver twice, charge once" test.
- **Month 6:** chaos tests passing (slow PayGate to 30 seconds, kill workers during a call); reconciliation automated, and it alerts a person on any difference.
- **Month 12:** a second provider for failover using the same ledger, and refunds and partial captures on the same pattern.

**What great candidates add:** they treat the timeout as a third possible result. They keep card data out of messages (tokens only), so the messaging system stays outside PCI scope.

**Red flags:** "Service Bus duplicate detection prevents double charges" (it only covers sends inside its time window); ReceiveAndDelete anywhere near payments.

**Follow-up:** *The provider doesn't support idempotency keys. Now what?*
You need your own check before every call: the ledger row with a unique key. And a rule: before any new call, resolve a `Pending` or `Unknown` attempt by asking the provider (using your order reference). If the provider cannot answer status questions either:
- process captures for one order one at a time, using sessions;
- retry unknown results only by hand;
- depend more on reconciliation;
- tell the business that this is a supplier risk.

**Follow-up:** *Reconciliation finds one order captured twice. What's your incident process?*
1. Refund the customer at once (customer first).
2. Treat it as a P1 (top priority incident), because the allowed number of double charges is zero.
3. Follow the order through both captures (the correlation ID links every step).
4. Find which protection failed, and write a test that repeats the problem.
5. Fix it, and add the check that would have found it sooner.

The postmortem (written review) goes to the business, not only to engineering.

---

### Q55. Design real-time inventory sync between 300 stores and the website.

> **The idea:** Stores have poor connections, so updates can be late or repeated. Each update needs a way to show its age.

**Short answer:**
- Stores publish stock changes with a sequence number per store, through a local buffer that survives bad Wi-Fi.
- A regional stream (Event Hubs), keyed by `store:sku`, carries them.
- A consumer applies them to a read model (a copy of data for reading) that shows website availability, in Cosmos DB or Redis. It uses the sequence number to ignore old or duplicate updates.
- Scarce SKUs use one reservation owner.
- A full snapshot every night fixes any differences.

The website shows "available" from the read model. It never calls the stores.

**Full answer:**

**1 · Clarify.** How current must the website be (seconds or minutes)? Do online orders reserve stock in a store (click and collect)? What happens when a store loses its connection?

Which SKUs are scarce? QuickCart: website availability within 30 seconds; click and collect reserves stock; stores lose Wi-Fi for minutes at a time; scarce items are new launches and consoles.

**2 · Estimate.** 300 stores × \~50 stock changes a minute on a busy day = 15,000/min ≈ **250 events/sec**. At peak, with deliveries and special offers, perhaps **2,500/sec**. Events are very small.

Volume is not the problem. **Order, gaps and drift** (slowly becoming different from reality) are the problem. 300 stores × 20,000 SKUs = 6 million store and SKU pairs in the read model.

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

**4 · Broker choice.** Event Hubs fits. The rate is modest, but there are many readers (website availability, restocking, analytics, fraud), and you need replay to rebuild the read model. Service Bus would work for this volume, but many readers and replay are strengths of a stream.

For store devices that speak MQTT (a small device protocol), Event Grid's MQTT broker is an option at the store side (check that it fits). RabbitMQ would be reasonable inside one store's network, but it adds work to run in every store.

**5 · The steps to apply a change, in plain English.**
1. Each store gateway gives every change a sequence number `seq` that only goes up for that store. It records the change in a local outbox before sending.
2. The consumer reads `{store, sku, seq, newQuantity or delta}`. (A delta is the change, such as "−1".)
3. If `seq` is less than or equal to the last applied `seq` for that store and SKU, ignore it (duplicate or old).
4. If `seq` jumps ahead (a gap), apply it, but mark the pair for a recount.
5. Where the point-of-sale system (POS, the till software) can give them, prefer **full quantities** ("now 7 on hand") to changes ("−1"). Full quantities are safe to repeat, and they correct earlier mistakes.
6. Save the new state with the `seq` in one conditional update (an ETag or version check in Cosmos DB).

**6 · Failure modes.**

| Failure | Effect | Handling |
|---|---|---|
| Store offline for 20 minutes | Website shows old stock | The gateway holds changes and sends them when it reconnects. The read model marks the store "stale since 12:04", so the website can say "limited". |
| Duplicate events after reconnecting | Stock reduced twice | The sequence check ignores duplicates |
| Events in the wrong order | Wrong quantity | Sequence check; full quantities instead of changes |
| Read model damaged by a bug | Wrong availability everywhere | Replay from Event Hubs into a new read model, then switch |
| Two customers reserve the last item | Sold too many | One reservation owner with a conditional decrement (reduce only if stock is above zero) |

**7 · Trade-offs.** For 98% of SKUs you use eventual consistency (correct after a short delay). There is a small risk of selling too many, which you handle with apologies and vouchers. In return you get a simple design that can grow. You use strong consistency (always correct) only for the 2% where it matters.

**8 · Month 1 / 6 / 12.**
- **Month 1:** 10 trial stores, gateway buffer, read model, nightly comparison.
- **Month 6:** all 300 stores, "old data" signs on the website, replay tools, recounts started by gaps.
- **Month 12:** one reservation owner for click and collect across regions, and demand forecasting fed from the same stream.

**What great candidates add:** they ask if the POS can send full counts. They treat stores being offline as normal in their design.

**Red flags:** the website calling store systems directly and waiting; changes with no sequence numbers.

**Follow-up:** *A store's clock is wrong by an hour. Does your design care?*
No, because order comes from the sequence number of each store, not from times. Times are only for display and analytics. This is exactly why you do not order by clock time across different machines.

**Follow-up:** *The nightly snapshot disagrees with the event-built state for 2% of pairs. What do you do?*
Trust the physical count, overwrite the read model for those pairs, and record the differences by store and SKU. Then look for a pattern. One store with many differences usually means a gateway bug, or a till system that does not send returns. Track drift as a metric. Do not only fix it quietly.

---

### Q56. Design a notification platform (email, SMS, push) with per-user ordering, rate limits and retries.

> **The idea:** Urgent and bulk messages have different needs. Keep them apart so one never delays the other.

**Short answer:**
- Separate lanes for transactional messages (about the user's own actions) and marketing messages. Then a campaign of 20 million emails never delays a one-time passcode.
- Commands go through Service Bus queues: sessions keyed by order where the order of messages matters, and scheduled messages for quiet hours and digests (combined summaries).
- Workers apply a cap per user and a token bucket (rate limiter) per provider.
- Retries follow `Retry-After` and wait longer each time. Permanent failures are recorded, not retried.
- Every notification has an ID for removing duplicates.
- Providers: a third-party service for email and SMS, Azure Notification Hubs for push. (Azure Communication Services still sends both, but email and SMS end there on 30 September 2028.)

**Full answer:**

**1 · Clarify.** Which channels and providers? Which messages are transactional (order confirmed, shipped, passcodes) and which are marketing? What does "per-user ordering" mean: every message a user gets, or the life of one order?

Quiet hours, opt-outs, limits on how many? QuickCart: "shipped" must never arrive before "confirmed" for the same order; marketing respects quiet hours and a daily limit; passcodes must arrive within seconds.

**2 · Estimate.** Black Friday: \~2 million orders/day × \~4 transactional messages = **8M/day**, about 90/sec on average and around 1,000/sec at peak. A marketing campaign of 20M emails over 2 hours ≈ **2,800/sec**. The broker is not the limit.

The **provider's rate limits** are. So the platform's real job is to control the sending speed.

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

**4 · Broker choice.** Service Bus: sessions keep order per order. `ScheduleMessageAsync` handles quiet hours and "remind me in 24 hours" in one line. DLQ and `MaxDeliveryCount` handle retries without extra code.

Kafka would need a separate scheduler and DLQs that you build. RabbitMQ's priority queues and delayed-message plugin would also fit well if you already ran it.

**5 · The sending steps, in plain English.**
1. Receive a command with `notificationId`, user, channel, template and (for order messages) a sequence number per order.
2. If `notificationId` is already in the delivery log as sent, complete and stop.
3. If the user has opted out or reached their limit, record "suppressed" (not sent on purpose) and stop.
4. If it is quiet hours and it is a marketing message, schedule it for the morning and stop.
5. Take a token (permission to send) from the provider's token bucket. If there is none, abandon with a short delay (or schedule it again).
6. Send.
   - Success → record "sent".
   - `429` → wait for `Retry-After`.
   - `5xx` or timeout → retry with growing waits and some randomness (exponential backoff and jitter).
   - Permanent failure (wrong number, hard bounce, which means the address does not work) → mark the contact as invalid and **do not** retry.

**6 · Failure modes.**

| Failure | Effect | Handling |
|---|---|---|
| A campaign floods the system | Passcodes are delayed | Separate queues, senders and provider quotas for each lane |
| Provider outage | Backlog grows | Retries with growing waits; a second provider for SMS; transactional messages first when it recovers |
| Duplicate command | Two emails | Remove duplicates by `notificationId` |
| "Shipped" before "confirmed" | Confused customer | One session per order, or drop messages with a sequence number older than the last one sent |
| Invalid phone number | Retries for ever | Recognise permanent errors; do not dead-letter them, record them |

**7 · Trade-offs.** Sessions per order limit parallel work inside one order (fine, because an order sends only a few messages). Strict order per *user* across all messages would cost a lot of speed for little value. So confirm that requirement before you build it.

**8 · Month 1 / 6 / 12.**
- **Month 1:** only the transactional lane, duplicate removal, delivery log, provider rate limits.
- **Month 6:** marketing lane with quiet hours and limits, a second SMS provider, dashboards per channel (sent, delivered, bounced, suppressed).
- **Month 12:** a page where users set preferences, combined summaries, and delivery analytics sent to the data lake.

**What great candidates add:** they separate lanes by business priority. They treat provider rate limits as the real capacity limit.

**Red flags:** one shared queue for everything; retrying permanent failures; no duplicate removal.

**Follow-up:** *Marketing wants to send 20 million emails "right now". The provider allows a fraction of that per second. What do you tell them?*
Do the calculation in front of them: at the provider's steady rate, 20M takes N hours. That is the fastest it can really go without being throttled or marked as spam. Offer options:
- send by time zone, one after another (more people open the emails anyway);
- send to the most valuable group first;
- ask the provider for a higher limit in advance.

Never let the campaign use the capacity of the transactional lane.

**Follow-up:** *Push notifications for "your order is out for delivery" arrive 40 minutes late on Black Friday. Where do you look?*
Follow the trace of one notification. Was the order event late (a delay earlier in the chain)? Was it waiting in the transactional queue (not enough consumers, or the session limit)? Or was sending slow (provider throttling)? Time waiting in the queue for each lane, and the provider's throttling metrics, usually answer it in minutes.

---

### Q57. Design a CDC-based data platform that feeds analytics with 7-year retention.

> **The idea:** Reading changes from the database log avoids a second write. Long retention brings cost and privacy questions you must plan early.

**Short answer:**
- CDC (change data capture) reads changes from the database transaction logs: Debezium for SQL Server and PostgreSQL, Azure SQL CDC, the Cosmos DB change feed.
- Send them into Event Hubs through its Kafka endpoint, with schemas in a registry.
- Event Hubs Capture saves everything in the data lake as raw data (bronze). Then you make clean tables (silver) and business-ready tables (gold).
- Handle 7 years with storage tiers that move old data to cheaper storage.
- Solve GDPR (EU privacy law) erasure from the start, with crypto-shredding (delete the key, so the data cannot be read) or replacing personal data with tokens. A 7-year store where you only add data cannot easily delete rows.

**Full answer:**

**1 · Clarify.** Which sources? How current (QuickCart: 5 minutes)? Does "queryable for 7 years" mean every raw change, or cleaned history? GDPR erasure within 30 days? Who uses it: business reports (BI), data science, finance audit?

**2 · Estimate.**
- About 8,000 changes/sec on average at \~1 KB ≈ **690 GB/day raw**.
- Compressed column-based files are several times smaller. So very roughly 100–150 GB/day.
- That is a few hundred terabytes over 7 years, before moving old data to cheaper tiers.
- The peak (Black Friday) is about 12× for a few hours, which the stream absorbs.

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

**4 · Broker choice.** Use a stream, not a queue. There are many readers, you replay to rebuild later tables, and Capture handles the long history. Event Hubs (Kafka-compatible, so Debezium can write to it) means you do not run Kafka.

Self-hosted Kafka with Connect makes sense if you need all the Connect tools. Service Bus and RabbitMQ have the wrong shape for CDC: they delete messages when completed and cannot replay. You may not need the events for anything else. Then also consider copying directly from database to data lake (for example Microsoft Fabric mirroring; check which sources are supported now).

**5 · Data flow and ordering.** Debezium reads the log and sends one event for each row change. The key is the primary key, and the event carries the position in the source log. The silver step applies changes in source-position order for each key, so "update before insert" cannot damage a row.

A new table starts with a **snapshot** (a full copy), followed by the stream of changes from the log position of the snapshot.

**6 · Failure modes.**

| Failure | Effect | Handling |
|---|---|---|
| The connector stops with no error | Data lake becomes old | Alert on freshness (newest data time in the lake compared with now), not on whether the connector is running |
| Source log deleted before CDC read it | A gap in history | Keep the source log long enough to cover outages; take a new snapshot if this is broken |
| Schema change in the source | Later steps break | Registry compatibility; Debezium schema change events; a contract with source teams |
| Duplicate events after restart | Duplicate rows | The silver step removes duplicates by key + log position |
| Erasure request | Personal data in 7 years of files | Crypto-shredding: delete the customer's own key, so the data cannot be read |

**7 · Trade-offs.** CDC ties you to the structure of the source tables. If teams change schemas often, consider an outbox with prepared business events instead of raw tables. Archive storage is cheap but slow to read. So "queryable" may mean keeping silver and gold on cool storage, and only raw bronze in the archive.

**8 · Month 1 / 6 / 12.**
- **Month 1:** the orders table working from start to end, with freshness alerts.
- **Month 6:** all main sources, schema checks, silver and gold tables for finance.
- **Month 12:** rules that move old data to cheaper tiers, crypto-shredding proved by an erasure practice, cost per terabyte tracked.

**What great candidates add:** they raise GDPR themselves in the first five minutes. They monitor freshness, not only whether processes run.

**Red flags:** "we'll delete the rows when someone asks"; a queue used to carry CDC data.

**Follow-up:** *Legal asks you to prove a customer's data was erased from 7 years of history. How?*
With crypto-shredding, each customer's personal fields were encrypted with their own key, held in Key Vault (or a managed HSM, a secure key device). To erase, you delete the key and record the deletion in an audit log. You prove it by showing the record of the key deletion, and by trying to decrypt a sample, which fails. Facts that are not personal (order totals, product IDs) stay for analytics. This is usually exactly what the legal team wants.

**Follow-up:** *A source team renames a column and the silver pipeline breaks. Whose fault is it, and how do you prevent it?*
It is a gap in the process, not one person's fault. Treat source tables that feed CDC as a published contract. Changes go through the same compatibility checks as events. Or the source team publishes prepared events through an outbox, so changes inside their code do not reach analytics.

---

### Q58. Migrate NorthStar's legacy RabbitMQ estate to Azure with zero downtime.

> **The idea:** Moving stored messages is risky. Run old and new together, switch in small steps, and keep a way back.

**Short answer:** Never move the stored messages. Move the producers and consumers.

1. Make every consumer idempotent first.
2. Match each RabbitMQ idea to a Service Bus one (and measurement data to Event Hubs).
3. Bridge the traffic: copy from RabbitMQ to Azure.
4. Run new consumers in shadow mode (no effect) until the results match.
5. Switch one message type at a time with feature flags (on/off switches), least important first and payments last. You can go back at once by changing the flag.
6. Turn off RabbitMQ only after a full business cycle, including a month end and a peak day.

**Full answer:**

**1 · Clarify.** The current system has 3 clusters, about 60 queues, topic exchanges and 25 services. It has priority queues, the delayed-message plugin, a consistent-hash exchange and a stream of scanner measurement data. Limits: warehouses run 24/7. There is no time when you may stop the system. You have one quarter (three months).

**2 · Match the ideas first.** Half of the migration is done when every row has an answer.

| RabbitMQ | Azure equivalent | Be careful |
|---|---|---|
| Topic exchange + bindings | Service Bus topic + subscriptions with SQL or correlation filters | Remove the `$Default` rule on every new subscription, or it receives everything |
| Classic or quorum queue | Service Bus queue | You now have a lock duration; you cannot confirm whenever you like |
| Dead-letter exchange + `x-death` | Built-in DLQ + `DeadLetterReason` and `DeliveryCount` | Tools for sorting failed messages must be rewritten |
| Per-message TTL | `TimeToLive` | Expired messages can go to the DLQ if set up |
| Delayed-message plugin | `ScheduledEnqueueTime` / `ScheduleMessageAsync` | Built in and simpler |
| Priority queues | Separate high and normal queues | Service Bus has no priority per message |
| Consistent-hash exchange | Sessions (`SessionId` = the hash key) | Session concurrency settings |
| Prefetch | `PrefetchCount` and `MaxConcurrentCalls` | Tune again; do not copy the numbers |
| Scanner telemetry queue | **Event Hubs** | It was really a stream all the time |

**3 · Architecture during the move.**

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

**4 · The plan, step by step.**
1. **First needs (weeks 1–2):** every consumer idempotent, with the deliver-twice test; Service Bus queues and topics created as code; dashboards and runbooks for both systems.
2. **Bridge and shadow (weeks 3–6):** the bridge reads from RabbitMQ and publishes to Service Bus, with a deterministic `MessageId`. New consumers run in shadow: they process, calculate and compare, with **no writes**. Move on when results match 99.9% for a week, and every difference is explained.
3. **Switch over (weeks 7–12):** move one message type at a time, behind a flag. The order is: notifications → measurement data (to Event Hubs) → label printing → shipment updates → anything that touches money last. Each type goes 5% → 50% → 100% over about a week. Then change that producer to publish directly to Azure, and stop bridging that type.
4. **Turn off (weeks 13+):** stop publishing to RabbitMQ and empty it to zero. Keep it read-only for 30 days as a way back. Then remove it and **delete the bridge, flags and shadow code**.

**5 · Failure modes.**

| Risk | Handling |
|---|---|
| Duplicates from the bridge | Deterministic `MessageId`, duplicate detection, idempotent consumers |
| Different behaviour (requeue compared with abandon, delivery counts) | Shadow comparison finds differences before they matter |
| Ordering differences | Sessions where the consistent-hash exchange was used; test with real spread of keys |
| Need to go back during the switch | Turn the flag back; old consumers never stopped |
| Bridge failure | Alert on bridge lag; RabbitMQ is still the main source, so nothing is lost |

**6 · Trade-offs.** Running two systems for a quarter costs money and attention. In return you get no downtime and a way back in 30 seconds. A single big switch over a weekend looks cheaper on paper, and it is how warehouses stop shipping.

**7 · Month 1 / 6 / 12.**
- **Month 1:** matching table, idempotency, bridge, first shadow results.
- **Month 6** (really, the end of the quarter): all types switched over, RabbitMQ read-only.
- **Month 12:** RabbitMQ removed, temporary code deleted, NorthStar on the same golden path as everyone else.

**What great candidates add:** they put the riskiest type last and wait a full business cycle (including a month end) between big steps. They insist on deleting the temporary code.

**Red flags:** emptying RabbitMQ queues and sending the messages into Service Bus as "the migration"; producers publishing to both (a dual write) instead of using a bridge.

**Follow-up:** *Halfway through, shadow comparison shows 0.4% of shipment updates differ. Do you proceed?*
No. Every difference must be explained before that type is switched. Typical causes are timing (the shadow saw events in a different order), a difference between requeue and abandon, or a real bug in the new consumer. "Mostly matching" means you are about to release a bug.

**Follow-up:** *Could you use RabbitMQ's Shovel plugin as the bridge instead of writing one?*
Possibly. RabbitMQ 4 supports AMQP 1.0 itself, Shovel can move messages with it, and Service Bus uses AMQP 1.0. But check:
- sign-in (Service Bus prefers Entra ID; Shovel would probably need SAS keys);
- how message IDs and properties are carried over;
- how you will monitor it.

A small bridge that you write is often easier to watch and to make idempotent. In both cases it must copy, not move, while RabbitMQ is the main source.

**Follow-up:** *What's the single biggest risk in this migration?*
Thinking behaviour is the same because the ideas match. Delivery counts, lock expiry, redelivery timing and ordering are all a little different. That is why shadow mode with result comparison is required. It is the only way to find the differences before customers do.

---

## Questions to ask your interviewer

"Who gets the call when a dead-letter queue fills at 3 AM?" asks the candidate.

Suresh raises a hand.

"And who got it the last time?"

"Also me."

"Then I know what I'd do in my first month."

Your questions are judged too. Pick a few that matter to you.

1. Which messaging decisions here would you most like to change, and what is stopping you?
2. How many brokers do you run today, and was that number decided, or did it just happen?
3. What was your last incident about messaging, and what changed afterwards?
4. Who owns a dead-letter queue when it starts filling at 3 AM?
5. How are schema changes reviewed, and has a breaking change reached production in the last year?
6. How do you test failover, and when did you last do it for real?
7. How is messaging cost tracked: per team, per product, per order?
8. What would success look like for this role after the first six months?

## Your 14-day messaging interview prep plan

The right column counts most. For example, on day 5 you explain a rebalance loop without notes, and you hear which step is missing.

| Day | Read | Practise |
|---|---|---|
| 1 | [The QuickCart story](#messaging-story) and [Chapter 1 · Why messaging](#messaging-why) | Explain queue, topic and stream out loud in two minutes |
| 2 | [Chapter 2 · Delivery, ordering and idempotency](#messaging-delivery) | Draw at-most-once and at-least-once from memory |
| 3 | [Chapter 3 · The dual-write trap and the outbox](#messaging-outbox) | Go through every crash point of an outbox relay |
| 4 | [Chapter 4 · Azure Service Bus](#messaging-service-bus) | Explain PeekLock, lock renewal and sessions with QC-20417 |
| 5 | [Chapter 5 · Kafka and Event Hubs](#messaging-kafka) | Diagnose a rebalance loop (Q43) without notes |
| 6 | [Chapter 6 · RabbitMQ](#messaging-rabbitmq) | Explain prefetch starvation and blocked publishers (Q46) |
| 7 | [Chapter 7 · Choosing a broker](#messaging-choosing) | Do the 50k/sec cost method (Q47) on paper |
| 8 | [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures) | Design a checkout saga with compensations (undo steps) |
| 9 | [Chapter 9 · Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda) | Argue for and against Dapr (Q51) |
| 10 | [Chapter 10 · Schemas, testing and migration](#messaging-schemas) | Present the schema rules plan for 40 teams (Q45) |
| 11 | [Chapter 11 · Operations and 3 AM war stories](#messaging-operations) | Run a practice incident: a DLQ filling for three weeks |
| 12 | [Interview bank · Foundational](#messaging-interview-foundational) | Answer every question in under two minutes |
| 13 | [Interview bank · Intermediate and production](#messaging-interview-production) | Ask a friend to give you quick follow-up questions |
| 14 | This page | Do Q53 and one other design round with a 45-minute timer, out loud, on a whiteboard |

> **Try this yourself:** record yourself answering Q53 and play it back. If you named a broker before you said the requirements and the numbers, do it again.

## Summary

- Say what really needs ordering, and pay for no more than that.
- Use effectively-once: at-least-once delivery plus idempotent processing.
- Turn rules into automatic checks and easy defaults.
- State trade-offs honestly, including cost and people.
- Make every migration reversible.

## Next steps

- [Chapter 7 · Choosing a broker](#messaging-choosing)
- [Chapter 11 · Operations and 3 AM war stories](#messaging-operations)
- [Chapter 10 · Schemas, testing and migration](#messaging-schemas)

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
