---
title: Chapter 9 · IDs, locks, consensus and clocks
track: System Design
date: 2026-12-01
summary: At 40 to 60 million users PulseStream hits duplicate IDs, a split-brain payout job and comments in the wrong order, so this chapter explains ID generation, distributed locks and fencing tokens, leader election, Raft and Paxos, and logical clocks, with Azure blueprints and C#.
---

## In short

When one database and one server did everything, "give me the next ID", "only one of us should run this job" and "what happened first?" were free. Spread the system over hundreds of machines and all three become hard problems. This chapter covers:
- **unique IDs** that don't need a central counter (Snowflake, UUIDv7, ULID, range allocation)
- **distributed locks** that are honest about their limits (leases and **fencing tokens**)
- **leader election** without split brain
- **consensus** (Raft and Paxos) in plain English
- **clocks** you can't trust, and what to use instead (Lamport and vector clocks).

> **Related tracks:** [Finance Domain: Ch 8 · Order types, limit order books and matching engine internals](#fin-matching-engine); [Databases in Depth: Ch 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency).

On Azure the building blocks are Blob leases, `sp_getapplock`, Cosmos DB ETags, Azure Managed Redis, Durable Functions and Service Bus sessions.

## The scaling crisis

PulseStream has just crossed **40 million daily active users**. Over the last year Tanvi Reddy split the comments, posts and orders tables across **16 shards** (Chapter 4). Everything looked fine, until the same week produced three bugs that all turned out to be the same kind of bug.

### Monday: the replies that went to the wrong conversation

**10:14.** Kunal, a regular user in Pune, replies "Same here, size 9 sold out in 4 seconds 😭" to a comment under Anushka Rathore's sneaker Drop video. His reply appears under a stranger's argument about cricket, on a completely different video.

**10:40.** Support has 300 tickets like it. Siddharth ("Sid") Nair, who leads Core Platform, finds the cause in twenty minutes and goes pale.

"Every shard has its own `IDENTITY` column," he tells you. "Shard 3 created comment 88,410,221. So did shard 11. The feed cache keys comments by ID only. Kunal's reply points at `parentId = 88410221`, and the cache found the other one."

When there was one database there was one counter. Now there are sixteen counters, all counting from 1.

### Wednesday: the creators who got paid twice

**02:00.** The weekly creator payout job starts. It runs on a scheduler that has two instances for high availability. The rule for "who's the leader" is a row in a SQL table: *the instance whose heartbeat is younger than 30 seconds is the leader*. Each instance compares the heartbeat timestamp with **its own clock**.

**02:00:03.** A network blip separates instance B from the database for 40 seconds. When it comes back, its clock is also 12 seconds ahead of instance A's (an NTP sync had failed on that VM for weeks). B reads the table, does the arithmetic with its own wrong clock, decides A's heartbeat is stale, and promotes itself. A never stopped being the leader.

**02:00:51.** Two leaders. Both run the payout job. **3,412 creators are paid twice.** Finance spends a week asking creators to return money, and Ishaan Kapoor (CEO) spends the week apologising to the biggest ones, including Anushka's manager.

**09:15.** The finance lead phones Sid with the bank portal open: "Every creator on page one of this export has two transfers, eleven seconds apart. Tell me that's a display bug." It isn't.

How two leaders happened:

```mermaid
sequenceDiagram
  participant A as Scheduler A, the leader
  participant T as Heartbeat row in SQL
  participant B as Scheduler B, clock 12 s ahead
  A->>T: Heartbeat, stamped with A's clock
  Note over B,T: A network blip cuts B off for 40 seconds
  A->>T: Heartbeat
  Note over B: Reconnects
  B->>T: Read the leader's last heartbeat
  T-->>B: Heartbeat time
  B->>B: Compare with its own wrong clock, it looks stale
  B->>T: Promote itself to leader
  Note over A,B: A never stopped leading, so both run the payout job
```

### Friday: the live chat that answered before the question

**20:31.** Anushka runs a live shopping stream with 2.1 million viewers. A viewer asks "Is the jacket waterproof?" Anushka's moderator answers "Yes, fully waterproof!" In the chat feed, the answer appears **above** the question.

Chat messages are sorted by `createdAt`, a timestamp stamped by whichever of 40 chat servers received the message. One server's clock is 4 seconds fast. Its messages "happen" 4 seconds in the future.

### The Friday post-mortem

Ira Deshpande (CTO) writes three lines on the whiteboard:

1. *We assumed one counter.*
2. *We assumed one leader.*
3. *We assumed one clock.*

"All three were true on one server," she says. "None of them is true now. Fix all three properly, not with three patches."

That's this chapter.

## The core mechanism in plain English

### Part A: giving everything a unique name

Every post, comment, order, message and payout needs an ID. A good ID has to do more than be unique:

**In plain English:** an ID is a name that must never be given to two things. At scale the trick is handing out names on hundreds of machines at once, without them phoning each other first.

**The everyday analogy:** car number plates. Each region issues its own plates with a region code built in, so two offices never issue the same plate without calling each other. A Snowflake ID's worker bits are that region code. Where the analogy breaks: plates don't carry the time of issue; Snowflake IDs do, which is both their superpower and a small privacy leak.


| Property | Why it matters at PulseStream |
|---|---|
| **Unique** across every shard, region and server | Kunal's reply must point at exactly one comment |
| **Generated without asking anyone** | A central counter is a bottleneck and a single point of failure |
| **Roughly time-ordered** | "Newest first" feeds and pagination by ID become cheap; B-tree inserts go to the end of the index |
| **Compact** | IDs are stored in every row, every index, every foreign key and every cache key |
| **Not guessable** (sometimes) | Sequential order numbers leak your sales volume and invite enumeration |

No ID scheme wins on all five. Let's meet the options.

#### Option 1: database auto-increment

**Analogy:** the ticket dispenser at a deli counter. Take a ticket, the next person gets the next number. Perfect, as long as there's **one** dispenser.

How it works: the database keeps a counter per table. Each insert takes the next value. It's unique, ordered, compact (8 bytes for `bigint`) and free.

What breaks at scale:
- **Sharding:** each shard has its own dispenser. That's Monday's bug.
- **Multi-primary:** two writable databases hand out the same numbers.
- **The hot spot:** every insert in the cluster needs the one dispenser.

The classic patch for a small, fixed number of databases is **offsets**: database A hands out 1, 3, 5…; database B hands out 2, 4, 6… (MySQL's `auto_increment_increment` and `auto_increment_offset`). It works for two or three nodes, and it breaks the day you add a fourth, because every node's step has to change.

#### Option 2: UUID version 4 (random)

A UUIDv4 is 128 bits, of which **122 are random**. Every server can create one with no coordination at all.

How unlikely is a collision? The "birthday" maths says you'd need about **2.7 × 10^18** UUIDs before there's a 50% chance of a single duplicate. That's a billion per second for 85 years. Collisions are not your problem.

Your problems are elsewhere:
- **16 bytes**, twice a `bigint`, in every index and foreign key.
- **No order.** New rows land at random places in a B-tree index, which causes page splits, fragmentation and cache misses (Chapter 5 explains why). On a busy table, random keys can make inserts several times slower than sequential keys.
- **Ugly in URLs** and impossible to read out over the phone.

#### Option 3: UUID version 7 (time-ordered)

UUIDv7 (standardised in RFC 9562 in 2024) keeps the 128-bit shape but puts a **48-bit Unix timestamp in milliseconds at the front**, followed by random bits. So UUIDv7s created later sort later. You keep the "no coordination" superpower and get time order and index locality back. In .NET 9 and later, `Guid.CreateVersion7()` makes one.

> **Watch out!** Sorting depends on how your database compares GUIDs. SQL Server's `uniqueidentifier` compares the **last six bytes first**, so a UUIDv7 stored there is *not* stored in time order. If index locality matters on Azure SQL, store it as `binary(16)`, or use a `bigint` scheme like Snowflake. Check your own database's ordering rules before you assume.

#### Option 4: ULID

A ULID is also 128 bits: a **48-bit millisecond timestamp** followed by **80 random bits**, written as **26 characters** of Crockford base32 (for example `01JD8Q7S6Y3M2K9X4T5V0WNB8R`). It's lexicographically sortable as a string, URL-friendly, and avoids look-alike characters such as I, L, O and U. Many libraries have a "monotonic" mode that increments the random part within the same millisecond, so IDs from one process stay strictly ordered.

#### Option 5: Snowflake (64-bit, time-ordered, coordinated once)

Twitter built Snowflake in 2010 for exactly PulseStream's problem: lots of writes, many machines, and a need for IDs that fit in 64 bits and sort by time.

```text
+---+-----------------------+-----------+-------------+
| 0 | 41 bits: timestamp    | 10 bits:  | 12 bits:    |
|   | ms since your epoch   | worker id | sequence    |
+---+-----------------------+-----------+-------------+
 sign  ~69.7 years of ms      1,024       4,096 IDs per
                              workers     ms per worker
```

**The algorithm in plain words:**

1. Each generator process is given a unique **worker ID** between 0 and 1,023 when it starts.
2. To make an ID, read the current time in milliseconds since **your own epoch** (PulseStream's launch day, not 1970: that buys decades).
3. If it's the **same millisecond** as the last ID, add 1 to the sequence. If the sequence passes 4,095, **wait** for the next millisecond.
4. If it's a **new millisecond**, reset the sequence to 0.
5. If the clock has **gone backwards** (NTP corrected it), either wait until it catches up to the last timestamp you used (fine for a few milliseconds) or refuse to issue IDs and raise an alarm (for anything bigger). Never issue IDs with an older timestamp: that's how duplicates are born.
6. Glue the pieces together: `(timestamp << 22) | (workerId << 12) | sequence`.

The only coordination is **once, at startup**: handing out worker IDs so no two live processes share one. Options:
- static config (fine for a fixed fleet of VMs)
- the pod ordinal in a Kubernetes StatefulSet (`id-gen-0`, `id-gen-1`…)
- a **lease** on one of 1,024 slots, renewed while the process lives (Part B explains leases), which suits autoscaled containers.

> **Aha!** A Snowflake ID is a timestamp in disguise. Shift it right by 22 bits, add your epoch, and you know when the post was created to the millisecond. That makes "show me everything after ID X" the same as "show me everything after time T", which is why feeds love it.

#### Option 6: ticket servers and range allocation

Flickr's famous answer was a **ticket server**: a tiny dedicated database whose only job is an auto-increment counter. To survive failure they ran **two**, one handing out odd numbers and one even. Simple and boring, which is a compliment.

The scalable refinement is **range allocation** (also called *hi/lo*):

1. An app instance asks the central sequence for a **block** of 1,000 IDs: "you own 7,001 to 8,000".
2. It hands them out from memory with zero network calls.
3. When it runs low, it fetches the next block in the background.

One round trip per 1,000 IDs instead of one per ID. If an instance dies, its unused IDs are simply skipped. Gaps are fine; duplicates are not. Azure SQL supports this directly with `CREATE SEQUENCE` and `sp_sequence_get_range`.

#### Which one did PulseStream pick?

| Use | Choice | Why |
|---|---|---|
| Posts, comments, chat messages, likes | **Snowflake-style 64-bit** | Fits `bigint`, sorts by time, cheap in feeds and cursors |
| Client-generated idempotency keys, upload IDs | **UUIDv7** | The phone can create it offline, no coordination |
| Public order numbers | **Random, non-sequential** code like `PS-7KQ2-M9XA` | Doesn't leak sales volume or invite enumeration |
| Internal batch IDs in reports | **Range allocation** from an Azure SQL sequence | Simple, human-readable, gaps don't matter |

The same choices as a decision tree:

```mermaid
flowchart TB
  Q1{"Will the public see it?"}
  Q1 -->|"yes, like an order number"| RND["Random, non-sequential code<br/>and check permissions anyway"]
  Q1 -->|"no"| Q2{"Created offline or by the client?"}
  Q2 -->|"yes"| U7["UUIDv7 or ULID"]
  Q2 -->|"no"| Q3{"A busy table that must stay compact?"}
  Q3 -->|"yes"| SF["Snowflake-style 64-bit ID"]
  Q3 -->|"no, simple internal batches"| RA["Range allocation<br/>from an Azure SQL sequence"]
```

> **Watch out!** Sequential public IDs leak information. In World War II, the Allies estimated German tank production from serial numbers on captured tanks ("the German tank problem"). If your order numbers go 100,412 then 100,980 an hour later, a competitor can work out your Drop sales. And `/orders/100413` is an open invitation to enumerate. You still need authorisation checks, but don't hand out the map.

**A worked example: reading a Snowflake ID.** Kunal's reply gets the ID `419430400000151557` (illustrative). Shift right by 22 bits: 100,000,000,000 ms since PulseStream's epoch, about 3.2 years after launch. The next 10 bits give worker 37; the last 12 give sequence 5, the sixth ID that worker issued in that millisecond. Any service can sort, page and date the reply from the ID alone, with no lookup.

> **Boundary check:** time-ordered IDs from different workers are only **roughly** ordered: two workers whose clocks differ by 3 ms can issue IDs in the "wrong" order within those 3 ms. Fine for "newest first"; not a substitute for causal ordering (Part E).

**Edge cases and exceptions:**

- **JavaScript numbers.** A 64-bit ID is larger than JavaScript can hold exactly (above 2^53), so `419430400000151557` silently becomes a different number in the browser. Send 64-bit IDs in JSON as **strings**.
- **Time in the ID is public.** UUIDv7, ULID and Snowflake all reveal creation time. If "when was this account created" is sensitive, don't expose those IDs.

> **Mini-challenge:** To fix Monday quickly, a teammate proposes cache keys of `shard:id` instead of `id`. Does that fix the bug for good?

<details><summary>Answer</summary>

It fixes the cache collision, not the cause. `parentId = 88410221` is still ambiguous everywhere else (APIs, URLs, events, analytics), and resharding would change every key. The real fix is IDs that are globally unique without knowing the shard.

</details>

### Part B: distributed locks, and why they're harder than they look

Sometimes exactly one process should do something: run a database migration, rebuild Anushka's feed cache, send this week's payouts, charge this card. Inside one process you'd use `lock`. Across machines you need a **distributed lock**: some shared place where "I have it" is recorded.

**In plain English:** a distributed lock is a note on a shared noticeboard saying "I'm doing this". The hard part is that the note can outlive the person who wrote it, or the person can outlive the note.

#### The lease: a lock with an expiry date

A plain lock has a fatal flaw: if the holder crashes, nobody ever releases it. So distributed locks are almost always **leases**: "you hold this for 30 seconds; renew it if you need longer; if you vanish, it frees itself".

**Analogy:** a hotel key card. It works until checkout time. If you don't extend your stay, the card stops working and the room goes to someone else, whether or not you've packed.

**The lease algorithm:**
1. Try to create the lock record with your unique owner token and an expiry, **only if it doesn't already exist** (an atomic "set if not exists").
2. If you got it, do the work, renewing the lease well before it expires (for example at one third of the TTL).
3. When done, delete the record **only if it still contains your token** (so you never delete somebody else's lock).
4. If you didn't get it, back off and try later, or give up.

In Redis that's one command, `SET lock:payouts <token> NX PX 30000` (set if Not eXists, expire in 30,000 ms), plus a small Lua script for "delete only if the value is still my token".

#### The problem nobody can wish away: the paused process

Here's the scenario that makes distributed locking genuinely hard:

1. Worker A gets the lease for 30 seconds.
2. A's process **pauses**: a long garbage-collection pause, a VM live migration, a laptop lid closing, a slow disk. From A's point of view no time passes.
3. 30 seconds later the lease expires. Worker B takes it, starts the job and writes results.
4. A wakes up. As far as A knows, it still holds the lock. It writes too.

Two writers. The lock "worked" perfectly, and it didn't help. **A lease can only tell you that you held the lock when you checked. It can't tell you that you still hold it at the moment your write lands.**

#### The fix: fencing tokens

Kleppmann's fencing token idea closes the gap:

1. Every time the lock is granted, the lock service also hands out a **number that only ever goes up**: 33, then 34, then 35.
2. The holder sends that number with **every write** to the thing it's protecting.
3. The storage remembers the **highest token it has seen** and **rejects any write with a lower one**.

```mermaid
sequenceDiagram
    participant A as Worker A
    participant L as Lock service
    participant B as Worker B
    participant S as Payout ledger
    A->>L: acquire lease
    L-->>A: granted, token 33
    Note over A: GC pause, 40 seconds
    Note over L: lease expires
    B->>L: acquire lease
    L-->>B: granted, token 34
    B->>S: write payouts, token 34
    S-->>B: ok, highest token is now 34
    Note over A: wakes up, still thinks it holds the lock
    A->>S: write payouts, token 33
    S-->>A: rejected, 33 is older than 34
```

The storage has become the referee, so the pause doesn't matter. The catch: the storage must **support** the check (a conditional write, a version column, a `WHERE @token >= LastToken` clause). Many systems can; some can't.

#### Redlock, and the debate worth knowing about

A single Redis node can lose a lock if it fails over to a replica that hadn't received the write yet (Redis replication is asynchronous). **Redlock**, proposed by Redis's creator Salvatore Sanfilippo (antirez), tries to fix that:
- run **5 independent Redis masters**
- acquire the lock on a **majority (3 of 5)** within a short time limit
- treat the lock as valid only for the TTL minus the time spent acquiring it.

In 2016 Martin Kleppmann published *How to do distributed locking*, arguing that Redlock is **unsafe when correctness matters**:
- it depends on timing assumptions (bounded network delays, bounded process pauses, clocks that don't jump), which real systems violate
- it doesn't produce fencing tokens, so the paused-process problem remains.

antirez replied in *Is Redlock safe?*, arguing that:
- the timing assumptions are reasonable for real deployments, and every lease-based system has some
- a client can measure elapsed time after acquiring and abandon a lock it isn't sure about.

The fair summary most architects take away is Kleppmann's distinction between two kinds of lock:

| Kind of lock | If it fails, what happens? | Example | What to use |
|---|---|---|---|
| **Efficiency lock** | Some work is done twice. Annoying, not dangerous | Two workers rebuild Anushka's feed cache | A single Redis `SET NX PX` lease is fine |
| **Correctness lock** | Money moves twice, data is corrupted | Payouts, charging cards, inventory | Don't rely on the lock alone: use **fencing tokens** with a consensus-backed lock store, or make the operation itself **idempotent** |

#### Often the best lock is no lock

Before reaching for a distributed lock, ask whether you can design the problem away:

- **Idempotency.** Give the operation a natural key and let the database refuse duplicates. A unique constraint on `(CreatorId, PayoutWeek)` would have made Wednesday's double payout impossible, however many leaders there were. (See [Services Ch 5](#services-resilience).)
- **Optimistic concurrency.** Read a version (an ETag or `rowversion`), then write "only if the version is still what I read". If someone else won, re-read and retry. No lock is held while you think.
- **A single writer per key.** Route all work for one creator to one consumer, using a Service Bus session or a Kafka partition key (see [Messaging Ch 2](#messaging-delivery)). If only one process ever touches creator 42, there's nothing to lock.
- **Let the database lock.** A transaction plus a unique constraint, or an application lock inside one database, is consensus you already pay for.

> **Aha!** A distributed lock asks "who's allowed to act?" Idempotency and fencing ask "is this action still valid?" The second question is the one the storage can actually answer.

**A worked example: sizing a TTL (illustrative).** Rebuilding Anushka's feed cache takes 8 seconds at p50, 25 seconds at p99, and 45 seconds when a long GC pause strikes. With a 30-second lease, about 1% of rebuilds outlive their lease and a second rebuild starts. For an efficiency lock, that's an acceptable 1% of wasted work. For payouts, 1% is thousands of double payments. Same lock, same TTL, different verdict: the lock's **purpose** decides.

> **Boundary check:** fencing needs a resource that checks the token. Your payment provider, email service or push gateway won't. For those, the protection is an **idempotency key** the provider honours, not the lock.

**Edge cases and exceptions:**

- **The renewal thread pauses too.** A GC pause freezes the renewal loop along with the work, so renewing "more often" doesn't save a paused process.
- **Expiry uses the lock server's clock.** If the lock server's clock jumps forwards, leases can expire early. That's one of Kleppmann's objections to timing-based locks.
- **Several locks at once.** A job that locks creator 42 and then creator 7, while another locks 7 then 42, can deadlock across machines. Always acquire multiple locks in a fixed order (say, ascending ID), or redesign to need one.

> **Mini-challenge:** Ishaan's team wants a Redis lock around "send the Drop-start push to 40 million followers". Efficiency lock or correctness lock, and what else do you need?

<details><summary>Answer</summary>

Treat it as an efficiency lock: a duplicate push is annoying, not dangerous. But add an idempotency key per `(dropId, userId)` in the notification service, so a second run skips users already notified. The lock saves work; the key stops the duplicates.

</details>

### Part C: leader election and split brain

Some jobs need exactly one **leader**: a scheduler, a partition owner, a primary database. Leader election is just a lock held for a long time and renewed forever.

**In plain English:** pick exactly one boss, and make sure everyone can tell a former boss's orders from the current boss's.

**The everyday analogy:** a ship has one captain, and every handover is written in the log with a number. An order signed "captain number 35" is ignored once captain 36 has taken command, however loudly number 35 shouts. The epoch is that number. Where the analogy breaks: a crew can see who's on the bridge; servers only see the last message they received, so the number must travel with every order.

**Lease-based election, step by step:**
1. Every candidate tries to acquire the same lease (a Blob lease, a row, a key).
2. Whoever gets it is the leader. It renews the lease every few seconds.
3. The others keep trying, quietly. If the leader stops renewing (crashed, partitioned, paused), the lease expires and one of them takes over.
4. Every time leadership changes, the **epoch** (a fencing token) goes up by one. The leader stamps its epoch on everything it does, and downstream systems reject stale epochs.

**Split brain** is two nodes both believing they're the leader. It happens when the "who's the leader?" decision is made by each node **on its own**, from its **own view** of time or the network. That's exactly Wednesday's bug: each scheduler decided leadership using its own clock and its own reading of a heartbeat row.

The rules that prevent split brain:
- **One referee.** Leadership is granted by a single authority that can say "no": a lease store with atomic conditional writes, or a consensus group.
- **A majority, not a guess.** In consensus systems, a leader needs votes from a **majority**. Two partitions can't both have a majority, so they can't both elect a leader.
- **Epochs everywhere.** Even if an old leader keeps running, its stale epoch makes its writes bounce.
- **Self-demotion.** A leader that can't renew its lease in time must stop acting **before** the lease expires, not after.

**How PulseStream fixed the payout job:**
1. The scheduler takes a **Blob lease** instead of comparing heartbeat timestamps.
2. On every new leadership, it increments an epoch in Azure SQL and stamps it on the payout run.
3. The payout ledger has a unique constraint on `(CreatorId, PayoutWeek)`, so a second payment is impossible even if everything else fails.
4. Payouts go out through the payment provider with an idempotency key of `payout-{CreatorId}-{PayoutWeek}`.

Four independent layers. Any one of them would have stopped Wednesday.

**A worked example: Wednesday, replayed with the fix.** At 02:00:03 scheduler B loses its connection for 40 seconds. Leader A can still reach Blob Storage, so it keeps renewing. At 02:00:43 B reconnects and tries to acquire the lease: **409, already leased**. B stays a candidate. Nobody consulted a clock, so B's 12-second skew is irrelevant. Now flip it: **A** is cut off. A can't renew, steps down after 20 seconds, the lease expires, B acquires it and bumps the epoch to 36. Any write A had in flight carries epoch 35 and bounces.

> **Boundary check:** lease-based election always has a gap with **no** leader, up to the lease length, after a leader dies. That's the price of never having two. Size the lease for how long the job can tolerate waiting, not for how fast failover looks in a demo.

**Edge cases and exceptions:**

- **Clock rates still matter.** Leases don't need synchronised clocks, but they assume clocks tick at similar **rates**: the leader's 20 seconds must not be the referee's 35. The 10-second margin covers normal drift.
- **Unfenced side effects.** A demoted leader's in-flight call to the payment provider can't be fenced. That's why the payout idempotency key exists too.

> **Mini-challenge:** A team adopts the Blob lease election but skips the epoch check and the `(CreatorId, PayoutWeek)` key, "because the lease prevents two leaders". Which failure is still possible?

<details><summary>Answer</summary>

The paused leader. Leader A hits a 40-second GC pause, its lease expires, B takes over and pays creators, then A wakes and finishes its batch. The lease guaranteed one leader **at a time**, not that a former leader stops writing. Only the epoch check and the unique key catch A's late writes.

</details>

### Part D: consensus in plain English

Leases need a referee. But what if the referee crashes? Then you need a **group** of referees that agree on things even when some of them fail. That's **consensus**: several machines agreeing on a single value, or on a single **ordered log** of values, despite crashes and network delays.

**In plain English:** consensus keeps one shared notebook across several machines. Once a page is written, it's final and every machine agrees on it, even if some of them die.

**Analogy:** a committee with an official minutes book. Decisions only count once a **majority** of members have written them into their copies. If members leave the room, the committee keeps working as long as a majority remains. And because two different majorities of the same committee must share at least one member, two conflicting decisions can never both be approved.

**The magic number:** to survive **f** failures you need **2f + 1** members. Three nodes survive one failure, five survive two. Four nodes still only survive one (a majority of four is three), which is why consensus clusters have odd sizes.

**A worked example (illustrative):** a five-node etcd cluster spread over three availability zones as 2, 2 and 1. Zone 1 fails: three nodes remain, a majority, so writes continue after a brief election. If one more node fails, two of five remain, and writes **stop** rather than risk two conflicting logs. Put the same five nodes in two zones as 3 and 2 instead, and losing the zone with three halts the cluster. Consensus needs **three failure domains** to fail over automatically.

> **Aha!** There's a famous theoretical result (Fischer, Lynch and Paterson, 1985, "FLP"): in a fully asynchronous network where messages can take any amount of time, no algorithm can guarantee that consensus always finishes if even one machine may crash. Real systems get around it with **timeouts**: they're always safe, and they make progress whenever the network behaves reasonably.

#### Raft, the understandable one

Raft (Ongaro and Ousterhout, 2014) was designed to be easy to understand, and it mostly is. Every node is in one of three roles: **follower**, **candidate** or **leader**. Time is divided into numbered **terms**, like numbered parliaments; each term has at most one leader.

**Leader election:**
1. Everyone starts as a follower, expecting heartbeats from a leader.
2. Each follower has a **randomised election timeout** (say 150 to 300 ms). If it hears nothing before its timer fires, it becomes a **candidate**, increments the term, votes for itself and asks everyone else for votes.
3. Each node votes **at most once per term**, and only for a candidate whose log is **at least as up to date** as its own.
4. A candidate with votes from a **majority** becomes leader and immediately sends heartbeats so nobody else starts an election.
5. The randomised timers make it unlikely that two candidates start at once; if they split the vote, both time out and try again with a new term.

The three roles, and what moves a node between them:

```mermaid
stateDiagram-v2
  [*] --> Follower
  Follower --> Candidate: election timeout fires with no heartbeat
  Candidate --> Candidate: split vote, try again with a new term
  Candidate --> Leader: votes from a majority
  Candidate --> Follower: hears from a leader of the current term
  Leader --> Follower: sees a higher term
```

```mermaid
sequenceDiagram
    participant N1 as Node 1
    participant N2 as Node 2
    participant N3 as Node 3
    Note over N1,N3: term 7, the leader has crashed
    Note over N2: election timer fires first
    N2->>N1: RequestVote term 8, my last log index is 120
    N2->>N3: RequestVote term 8, my last log index is 120
    N1-->>N2: vote granted
    N3-->>N2: vote granted
    Note over N2: majority reached, leader for term 8
    N2->>N1: heartbeat term 8
    N2->>N3: heartbeat term 8
```

**Log replication:**
1. Clients send commands only to the leader.
2. The leader appends the command to its own log, then sends it to followers in an `AppendEntries` message, along with the index and term of the entry just before it.
3. A follower accepts only if its log matches at that previous entry. If it doesn't, the leader backs up and resends older entries until the logs match.
4. Once a **majority** of nodes have stored the entry, the leader marks it **committed** (advances its *commit index*), applies it to its state machine and answers the client.
5. Followers learn the new commit index in the next message and apply the entry too.

```mermaid
sequenceDiagram
    participant C as Client
    participant L as Leader
    participant F1 as Follower 1
    participant F2 as Follower 2
    C->>L: set payout-epoch = 35
    L->>L: append to log at index 121
    L->>F1: AppendEntries index 121
    L->>F2: AppendEntries index 121
    F1-->>L: stored
    Note over L: 2 of 3 have it, committed
    L-->>C: ok
    L->>F2: AppendEntries again, commit index 121
    F2-->>L: stored
```

**Why it's safe:** an entry is only committed once a majority has it, and a new leader can only win with votes from a majority whose logs are at least as up to date. Any two majorities overlap, so the new leader always has every committed entry. Committed entries are never lost or reordered.

**What happens if the leader crashes halfway?** If the entry reached a majority, it's committed and the next leader has it. If it didn't, it may be overwritten. The client never got an "ok", so it retries, and that retry had better be **idempotent**.

#### Paxos, the famous one

Paxos (Leslie Lamport, published in 1998, explained more gently in *Paxos Made Simple* in 2001) solves the same problem with different vocabulary:

- **Proposers** suggest values, **acceptors** vote, **learners** find out the result.
- **Phase 1, prepare:** a proposer picks a unique proposal number *n* and asks acceptors to *promise* not to accept anything numbered lower than *n*. Each acceptor that promises also reports the highest-numbered value it has **already** accepted, if any.
- **Phase 2, accept:** if a majority promised, the proposer asks them to accept value *v*. The key rule: if any acceptor reported an already-accepted value, the proposer **must** propose the one with the highest number instead of its own. That rule is what stops two different values from ever being chosen.
- A value is **chosen** once a majority has accepted it.

**Multi-Paxos** runs this repeatedly for each slot of a log, with a stable leader skipping phase 1 most of the time, which ends up looking a lot like Raft.

Be honest about the complexity. Basic Paxos fits on a page. Turning it into a production system with leader changes, membership changes, log compaction and disk failures is notoriously hard. Google's *Paxos Made Live* paper describes the engineering effort behind its Chubby lock service. That's why Raft caught on.

> **Watch out!** You will almost certainly never implement Raft or Paxos. You'll **use** systems built on them. The skill an architect needs is knowing what guarantees those systems give, how many failures they survive, and what they cost in latency (every committed write needs a majority round trip).

> **Boundary check:** consensus guarantees that nodes agree on the log. It doesn't guarantee your application acts **once** on what it reads: side effects after a commit still need idempotency. And Raft and Paxos tolerate crashes, not liars: a node that sends wrong data on purpose needs Byzantine fault tolerance, a different and costlier family.

**Edge cases and exceptions:**

- **Slow disks.** Every committed entry is written to disk on a majority, so disk latency, not the network, is often the bottleneck. etcd is known to suffer badly on slow disks.
- **Membership changes.** Adding or removing members is the riskiest moment. Change one member at a time and confirm health in between.
- **Stale reads from an old leader.** A leader cut off in a minority may not know it has been replaced. Reading from it without first confirming with a majority (Raft's read-index or a leader lease) can return stale data. Know which read mode your system uses.

> **Mini-challenge:** For "high availability", someone proposes a two-node etcd cluster. Better or worse than one node?

<details><summary>Answer</summary>

Worse. A majority of two is two, so losing **either** node stops writes: twice the chance of an outage compared with one node. Use three or five.

</details>

#### Where consensus lives in the tools you already use

| System | Consensus inside | What it's used for |
|---|---|---|
| **etcd** | Raft | Kubernetes keeps all cluster state here, including the AKS control plane (managed for you) |
| **Apache ZooKeeper** | Zab, a Paxos-like protocol | Classic coordination service: locks, leader election, configuration |
| **Apache Kafka (KRaft mode)** | A Raft-based protocol | Kafka's metadata, replacing ZooKeeper (see [Messaging Ch 5](#messaging-kafka)) |
| **HashiCorp Consul** | Raft | Service discovery, configuration, locks |
| **CockroachDB, TiKV** | Raft per range of data | Distributed SQL and key-value storage |
| **Google Spanner** | Paxos per data split | Globally distributed SQL |
| **Azure managed databases** | Replicated internally across a quorum of replicas | Azure SQL and Cosmos DB replicate each database or partition across several replicas and manage failover for you. The exact internal protocols aren't something you configure, so treat them as a service guarantee, not an implementation you depend on. |

### Part E: clocks you can't trust

Friday's bug came from believing timestamps. Let's see why they lie.

**In plain English:** every server's clock is a slightly wrong watch. Use watches to tell people roughly when something happened; use counters that follow cause and effect to decide what happened first.

**The everyday analogy:** friends meeting at a café. Your watch says you arrived at 7:02 and mine says 7:01, which proves nothing about who was first. If I texted "I'm here" and you replied "Me too", the order is certain: my text caused your reply. Logical clocks count the texts, not the watches.

**Physical clocks drift.** A server's clock is a quartz crystal, and crystals run slightly fast or slow. A drift of 20 parts per million is about **1.7 seconds a day**. Temperature changes it.

**NTP corrects drift, imperfectly.** The Network Time Protocol periodically asks time servers what time it is and adjusts. Accuracy depends on the network: within a datacentre it can be well under a millisecond, but across the internet it can be tens of milliseconds, and if sync fails silently (Wednesday's VM) the clock just wanders. When NTP finds a big error it may **step** the clock, so time can jump **backwards**. Leap seconds have caused famous outages too.

> **Production war story:** On New Year's Day 2017, Cloudflare's post-mortem described how a leap second made a time difference calculation come out negative in its DNS software, causing some DNS lookups to fail. One second of "impossible" time was enough.

**Wall clock versus monotonic clock.**
- The **wall clock** (`DateTime.UtcNow`) tells you the date. It can jump forwards or backwards.
- The **monotonic clock** (`Stopwatch`, `Environment.TickCount64`) only ever moves forwards. It's meaningless across machines, but it's the right tool for "how long did this take?" and "has my lease expired?".

Rule: **never measure durations or timeouts with the wall clock.** Wednesday's scheduler did exactly that.

**So how do you order events across machines?** Not with wall clocks alone. With **logical clocks**, which track *causality* (what could have influenced what) rather than time.

#### Lamport timestamps

Leslie Lamport's 1978 paper *Time, Clocks, and the Ordering of Events in a Distributed System* gave the simplest answer.

**The algorithm:**
1. Every process keeps a counter, starting at 0.
2. Before each local event (including sending a message), add 1 to the counter and stamp the event with it.
3. Every message carries the sender's counter.
4. On receiving a message, set your counter to **max(yours, the message's) + 1**.

**Example.** Three chat servers start at 0.
- Server A receives the viewer's question: A's counter goes to 1. It forwards the question to B with timestamp 1.
- Server C, independently, receives an unrelated "hello" message: C goes to 1.
- Server B receives the question from A: B = max(0, 1) + 1 = 2.
- The moderator, connected to B, answers: B goes to 3. The answer is stamped 3.

The same example as a sequence:

```mermaid
sequenceDiagram
  participant V as Viewer
  participant A as Server A
  participant B as Server B
  participant C as Server C
  participant M as Moderator
  V->>A: Is the jacket waterproof?
  A->>A: Counter 0 to 1, the question is stamped 1
  A->>B: Forward the question with timestamp 1
  B->>B: max of 0 and 1, plus 1, counter is now 2
  M->>B: Yes, fully waterproof!
  B->>B: Counter 2 to 3, the answer is stamped 3
  Note over C: An unrelated hello also gets 1
```

The question (1) is now guaranteed to sort before the answer (3). **If event X could have caused event Y, X's Lamport timestamp is smaller.** Break ties with the server ID, and every event has a single total order consistent with cause and effect.

The limitation: the reverse isn't true. C's "hello" (1) and B's answer (3) are unrelated, but the numbers make it look as if "hello" came first. **Lamport timestamps can't tell you that two events were concurrent.**

#### Vector clocks

Vector clocks can.

**The algorithm:**
1. Each of the N processes keeps a **vector** of N counters, one per process, all starting at 0.
2. On a local event, increment **your own** entry.
3. Send your whole vector with each message.
4. On receiving, take the **element-wise maximum** of your vector and the received one, then increment your own entry.
5. To compare two events: if every entry of X is ≤ the matching entry of Y (and at least one is smaller), **X happened before Y**. If neither is ≤ the other, they are **concurrent**.

**Example.** Two moderators, on servers A and B, both edit the pinned "Drop rules" message at nearly the same moment.
- Starting state of the message: `[A:2, B:1]`.
- Moderator on A edits: A's vector becomes `[A:3, B:1]`.
- Moderator on B edits, not having seen A's edit: `[A:2, B:2]`.
- Compare `[3,1]` and `[2,2]`: 3 > 2 but 1 < 2. Neither dominates, so the edits are **concurrent**. Surface both to a human, or merge them, instead of silently keeping whichever had the later wall-clock time.

The two edits as a picture:

```mermaid
flowchart TB
  S["Pinned Drop rules message<br/>A=2, B=1"] --> EA["Moderator on server A edits<br/>A=3, B=1"]
  S --> EB["Moderator on server B edits<br/>A=2, B=2"]
  EA --> CMP{"Does either vector dominate?<br/>3 beats 2, but 1 loses to 2"}
  EB --> CMP
  CMP -->|"neither"| CON["Concurrent edits<br/>merge them or show both to a human"]
```

The cost: one counter per participant. Fine for a handful of replicas (Amazon's Dynamo paper used vector clocks for exactly this), too big for millions of phones.

#### Hybrid logical clocks and TrueTime

- **Hybrid logical clocks (HLC)** combine a physical timestamp with a logical counter, so values stay close to real time (readable, usable for "what happened around 20:31?") while still respecting causality. CockroachDB and several other distributed databases use HLC-style timestamps.
- **Google's TrueTime** (Spanner) takes a different approach. It uses GPS receivers and atomic clocks so that every server knows the current time **within a small, known uncertainty window**. When committing a transaction, Spanner **waits out the uncertainty** before making the commit visible. That makes timestamp order match real-world order across the planet. It's an engineering-heavy answer that most teams can't copy, but it shows the principle: **if you can bound the error, you can design around it.**

#### How PulseStream fixed the live chat

**A worked example: Friday, by the numbers.** The question reaches a chat server whose clock is 4 seconds fast and is stamped 20:31:09.2, though it's really 20:31:05.2. The moderator answers 1.8 seconds later through an accurate server: stamped 20:31:07.0. Sorted by timestamp, the answer lands 2.2 seconds **before** the question. With a sequencer, the question gets number 18,204 and the answer 18,231, whatever the clocks say.

Friday's fix needed no fancy clocks:
1. Each live stream's chat is a **single ordered stream**: all messages for stream 9041 are routed (by partition key) to one sequencer at a time.
2. The sequencer assigns a **per-stream sequence number** (1, 2, 3…) as messages arrive. That's the display order.
3. Replies carry `parentId`, so a reply is always rendered after its parent, even if a network delay reorders delivery.
4. Wall-clock timestamps are still stored, for humans ("2 minutes ago"), but **nothing sorts by them**.

> **Boundary check:** logical clocks only capture causality that travels **through your messages**. If the moderator reads the question on one device and answers on another that never received it, no clock can know the answer depended on it, unless the reply carries the question's ID or timestamp. That's why replies carry `parentId` ([the chat case study's sequence numbers](#sd-case-chat/h-deep-dive-2-message-flow-sequence-numbers-and-exactly-once-as-the-user-sees-it) build on this).

**Edge cases and exceptions:**

- **Client timestamps.** A phone's clock can be hours wrong, or set wrong on purpose. Use it for "sent at" display only; never sort or expire anything by it.
- **Restored or migrated VMs.** A VM restored from a snapshot can start with an old clock (see the war stories). Verify clock offset before a node starts issuing IDs or leases.

> **Mini-challenge:** After the sequencer fix, a bug report shows a reply above its question in a stream with two sequencers briefly active during a failover. What field still saves the display, and how?

<details><summary>Answer</summary>

`parentId`. The client renders a reply after its parent whatever the sequence numbers say, and holds a reply briefly if its parent hasn't arrived yet. Sequence numbers give the overall order; causal links repair it where two sequencers overlapped.

</details>

## Trade-offs and alternatives

### Unique IDs

| Scheme | Sortable by time | Size | Coordination | Index locality | Guessable | Hidden costs |
|---|---|---|---|---|---|---|
| Auto-increment | Yes | 8 bytes | One counter per database | Excellent | Very | Breaks with shards or multiple writers; one hot counter |
| Auto-increment with offsets | Roughly | 8 bytes | Fixed set of databases | Good | Very | Re-planning every time you add a node |
| UUIDv4 | No | 16 bytes | None | Poor (random inserts) | No | Bigger indexes, page splits, slower inserts |
| UUIDv7 | Yes (ms) | 16 bytes | None | Good, if the database sorts it as bytes | Partly (timestamp visible) | SQL Server `uniqueidentifier` ordering surprise |
| ULID | Yes (ms) | 16 bytes, or 26 chars as text | None | Good | Partly | Library differences in "monotonic" mode |
| Snowflake | Yes (ms) | 8 bytes | Worker IDs at startup | Excellent | Partly (timestamp, volume) | Clock-backwards handling; worker ID leasing; epoch runs out in about 70 years |
| Ticket server or range allocation | Roughly | 8 bytes | A round trip per block | Good | Yes | The sequence store must be highly available; gaps |

**How to choose:** if it lives in a busy table and needs to be compact, use **Snowflake or range allocation**. If it must be created offline or by clients, use **UUIDv7 or ULID**. If it faces the public, use something **random** and check permissions anyway.

### Distributed locks

| | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| **Redis lease** (`SET NX PX`) | Fast mutual exclusion | Efficiency locks: avoid duplicate work | Money, inventory, anything that must never happen twice | Sub-millisecond, simple | Lost on failover; no fencing | Choosing a TTL: too short gives false expiry, too long gives slow recovery |
| **Redlock** | Survive one Redis node failing | Teams that understand and accept its timing assumptions | When you need provable safety | No single Redis node is critical | Debated safety; still no fencing tokens | Five independent Redis deployments to run |
| **Database lock** (`sp_getapplock`, `SELECT … FOR UPDATE`) | You already have a consistent database | Jobs that write to that same database | Cross-database or very high-frequency locks | Transactional, well understood | Load on the database; held across slow calls is dangerous | Connection held for the whole job |
| **Lease in a consensus store** (etcd, ZooKeeper) or **Blob lease** | Strong single referee | Leader election, long-running ownership | Thousands of fine-grained locks per second | Correct when combined with fencing | Extra infrastructure, or Blob lease limits | Renewal loops, self-demotion logic |
| **No lock** (idempotency, optimistic concurrency, single writer) | Make duplicates harmless | Almost always try this first | When the operation truly can't be made safe | No lock service to fail | Needs careful data design | Unique keys and version columns in every table |

### Leader election

| Approach | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|
| Heartbeat row compared with **local clocks** | Easy | **Split brain**, as on Wednesday | Incidents |
| **Lease** with a single strong referee (Blob lease, database row with conditional update) | Simple, correct with epochs | Referee is a dependency; failover waits for lease expiry | Lease length tuning |
| **Consensus system** (etcd, ZooKeeper, Consul) | Majority-based, strongest guarantees | Another distributed system to run | Expertise; latency per decision |
| **Platform-provided** singleton (Durable Functions instance, Kubernetes lease objects) | Nothing new to build | Bound to that platform | Understanding its failure semantics |

### Consensus

| | Why | When to use | When NOT to use | Hidden costs |
|---|---|---|---|---|
| A managed service that uses consensus internally | You need strong agreement without building it | Metadata, configuration, locks, primary election | High-volume data paths where a majority round trip per write is too slow | Write latency equals the slowest of the fastest majority; cross-region quorums cost tens to hundreds of milliseconds |
| Building your own | Almost never | Research, or you are building a database | Everything else | Years of testing |

### Clocks

| Tool | Gives you | Doesn't give you | Use for |
|---|---|---|---|
| Wall clock | Human-readable time | Safe ordering across machines; safe durations | Display, logs, rough "around when" |
| Monotonic clock | Safe durations on one machine | Anything across machines | Timeouts, lease expiry, latency |
| Lamport timestamp | Order consistent with causality | Detecting concurrency | Total ordering of events, tie-breaking |
| Vector clock | Detects concurrency exactly | Small size with many participants | Replica conflict detection |
| Hybrid logical clock | Causality plus closeness to real time | Bounded error without good NTP | Distributed databases |
| Sequencer per key | Simple, exact order per key | Global order across keys | Chat, per-order events, per-account ledgers |

> **Mini-challenge:** Pick a mechanism for each: (a) a nightly report generator running on three VMs, (b) decrementing Drop stock, (c) rebuilding a creator's feed cache, (d) applying each creator's earnings in order.

<details><summary>Answer</summary>

(a) A leader lease or a Durable Functions singleton, with an idempotent output name per night. (b) No lock: a conditional `UPDATE` in one database. (c) A Redis efficiency lock. (d) A single writer per key: Service Bus sessions keyed by creator.

</details>

## The Azure blueprint and code

Here's how PulseStream wired it together.

```mermaid
flowchart TB
    subgraph APP["PulseStream services"]
        W["Write APIs<br/>posts, comments, chat"]
        G["Snowflake generator<br/>in each process"]
        SCH["Payout scheduler<br/>2 instances"]
        RB["Feed cache rebuilders"]
    end
    BL["Blob Storage<br/>worker-id slots and leader lease"]
    SQL["Azure SQL<br/>epoch table, payout ledger with unique key"]
    COS["Cosmos DB<br/>creator balances with ETags"]
    RED["Azure Managed Redis<br/>efficiency locks"]
    SB["Service Bus<br/>sessions per creator"]
    W --> G
    G -->|"lease one of 1,024 slots"| BL
    SCH -->|"leader lease"| BL
    SCH -->|"increment epoch, write payouts"| SQL
    RB -->|"SET NX PX"| RED
    W -->|"balance updates, if-match ETag"| COS
    W -->|"creator events, SessionId = creatorId"| SB
```

### A Snowflake ID generator in C#

The algorithm from Part A, made testable with .NET's `TimeProvider`. Shape only: check names against the package versions you install.

```csharp
public sealed class SnowflakeIdGenerator
{
    // Layout: 1 sign bit (0) | 41 bits ms since epoch | 10 bits worker | 12 bits sequence
    private const int WorkerBits = 10;
    private const int SequenceBits = 12;
    private const long MaxWorkerId = (1L << WorkerBits) - 1;     // 1,023
    private const long SequenceMask = (1L << SequenceBits) - 1;  // 4,095
    private const long MaxBackwardsWaitMs = 5;

    // Pick your own epoch: PulseStream uses its launch day.
    private readonly long _epochMs;
    private readonly long _workerId;
    private readonly TimeProvider _time;
    private readonly object _gate = new();
    private long _lastMs = -1;
    private long _sequence;

    public SnowflakeIdGenerator(long workerId, DateTimeOffset epoch, TimeProvider? time = null)
    {
        if (workerId is < 0 or > MaxWorkerId)
            throw new ArgumentOutOfRangeException(nameof(workerId));
        _workerId = workerId;
        _epochMs = epoch.ToUnixTimeMilliseconds();
        _time = time ?? TimeProvider.System;
    }

    public long NextId()
    {
        lock (_gate)
        {
            long now = NowMs();

            if (now < _lastMs)                                  // step 5: the clock went backwards
            {
                long behind = _lastMs - now;
                if (behind > MaxBackwardsWaitMs)
                    throw new InvalidOperationException(
                        $"Clock moved backwards by {behind} ms; refusing to issue IDs.");
                now = WaitUntilAfter(_lastMs - 1);              // small jump: wait it out
            }

            if (now == _lastMs)                                 // step 3: same millisecond
            {
                _sequence = (_sequence + 1) & SequenceMask;
                if (_sequence == 0)                             // 4,096 used: wait for the next ms
                    now = WaitUntilAfter(_lastMs);
            }
            else
            {
                _sequence = 0;                                  // step 4: new millisecond
            }

            _lastMs = now;
            return (now << (WorkerBits + SequenceBits))         // step 6: glue it together
                 | (_workerId << SequenceBits)
                 | _sequence;
        }
    }

    public DateTimeOffset GetCreatedAt(long id) =>
        DateTimeOffset.FromUnixTimeMilliseconds((id >> (WorkerBits + SequenceBits)) + _epochMs);

    private long NowMs() => _time.GetUtcNow().ToUnixTimeMilliseconds() - _epochMs;

    private long WaitUntilAfter(long ms)
    {
        long now = NowMs();
        while (now <= ms) { Thread.SpinWait(50); now = NowMs(); }
        return now;
    }
}
```

The decisions inside `NextId`, as a flowchart:

```mermaid
flowchart TB
  N["Read now, in ms since the epoch"] --> B{"Earlier than the last ms used?"}
  B -->|"by more than 5 ms"| ERR["Refuse to issue IDs<br/>and raise an alarm"]
  B -->|"by 5 ms or less"| WAIT["Wait for the clock to catch up"]
  B -->|"no"| SAME{"Same ms as the last ID?"}
  WAIT --> SAME
  SAME -->|"yes"| SEQ["Sequence plus 1"]
  SEQ --> OVF{"Past 4,095?"}
  OVF -->|"yes"| NEXT["Wait for the next ms<br/>sequence back to 0"]
  OVF -->|"no"| GLUE["Glue together<br/>timestamp, worker ID, sequence"]
  SAME -->|"no, a new ms"| RESET["Sequence back to 0"]
  RESET --> GLUE
  NEXT --> GLUE
```

**Getting a worker ID in an autoscaled fleet.** Create 1,024 tiny blobs (`worker-slots/0000` … `worker-slots/1023`). At startup, try to acquire a lease on a random slot, keep trying until one succeeds, and renew it while the process lives. If renewal ever fails, **stop issuing IDs immediately** before the lease can expire, then reacquire. Same pattern as the leader election below.

> **Boundary check:** `_lastMs` lives in memory, so the backwards-clock check protects a running process, not a restarted one. After a restart, either lease a fresh worker slot or persist a minimum timestamp with the slot, as the war story below learned.

**Edge cases and exceptions:**

- **Two processes, one worker ID.** If slot leasing fails open (a process keeps issuing after losing its lease), duplicates return. Stop issuing on lease loss, exactly like a leader.
- **The spin-wait.** Waiting for the next millisecond spins a CPU core briefly. Fine at 4,096 IDs per millisecond; a sign of a hot generator if it happens constantly.

### Leader election with a Blob lease, plus an epoch for fencing

Blob leases are a simple, strongly consistent referee you already have. A lease lasts **15 to 60 seconds** (or is infinite), and only the holder of the lease ID can renew or release it.

**A worked example: a leader that loses its network (illustrative times).**

| Time | What happens |
|---|---|
| 02:00:00 | A acquires the 30-second lease; epoch becomes 35 |
| 02:00:10, :20 | A renews; the lease now runs to 02:00:50 |
| 02:00:25 | A's network to storage drops |
| 02:00:30 | Renewal fails; 10 s since the last success |
| 02:00:40 | Renewal window used up; A steps down |
| 02:00:50 | The lease expires |
| 02:00:53 | B acquires it; epoch becomes 36 |

A stops 10 seconds **before** anyone else could start. That margin is the whole design.

**The algorithm:**
1. Try to acquire a 30-second lease on `leases/payout-scheduler`.
2. If you get it, increment the job's **epoch** in Azure SQL. That's your fencing token.
3. Renew every 10 seconds. If a renewal fails, or 20 seconds pass without a successful one (measured with the **monotonic** clock), **stop working immediately**.
4. Stamp every write with the epoch. The ledger rejects writes with an older epoch.

The elector's states:

```mermaid
stateDiagram-v2
  [*] --> Candidate
  Candidate --> Candidate: someone else holds the lease, wait 10 s and retry
  Candidate --> Leader: acquire the 30-second lease, then increment the epoch
  Leader --> Leader: renew every 10 s
  Leader --> SteppingDown: no successful renewal for 20 s
  Leader --> SteppingDown: the work finishes or the host stops
  SteppingDown --> Candidate: stop working and release the lease
```

```csharp
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Specialized;
using System.Diagnostics;

public sealed class BlobLeaderElector(BlobClient leaseBlob, IEpochStore epochs, ILogger<BlobLeaderElector> log)
{
    private static readonly TimeSpan LeaseDuration = TimeSpan.FromSeconds(30);
    private static readonly TimeSpan RenewEvery = TimeSpan.FromSeconds(10);
    private static readonly TimeSpan GiveUpAfter = TimeSpan.FromSeconds(20); // well inside 30 s

    public async Task RunAsLeaderAsync(Func<long, CancellationToken, Task> work, CancellationToken stop)
    {
        // The blob must exist before it can be leased.
        try { await leaseBlob.UploadAsync(BinaryData.Empty, overwrite: false, stop); }
        catch (Azure.RequestFailedException e) when (e.Status == 409) { /* already exists: fine */ }
        var lease = leaseBlob.GetBlobLeaseClient();

        while (!stop.IsCancellationRequested)
        {
            try { await lease.AcquireAsync(LeaseDuration, cancellationToken: stop); }
            catch (Azure.RequestFailedException e) when (e.Status == 409)    // someone else leads
            {
                await Task.Delay(RenewEvery, stop);
                continue;
            }

            long epoch = await epochs.IncrementAsync("payouts", stop);       // fencing token
            log.LogInformation("Became leader for payouts with epoch {Epoch}", epoch);

            using var leadership = CancellationTokenSource.CreateLinkedTokenSource(stop);
            var renewer = RenewLoopAsync(lease, leadership);
            try { await work(epoch, leadership.Token); }
            finally
            {
                leadership.Cancel();
                await renewer;
                try { await lease.ReleaseAsync(); } catch { /* it will expire anyway */ }
            }
        }
    }

    private async Task RenewLoopAsync(BlobLeaseClient lease, CancellationTokenSource leadership)
    {
        var sinceRenew = Stopwatch.StartNew();                               // monotonic clock
        while (!leadership.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(RenewEvery, leadership.Token);
                TimeSpan left = GiveUpAfter - sinceRenew.Elapsed;
                if (left <= TimeSpan.Zero) throw new TimeoutException("Renewal window used up");
                using var attempt = CancellationTokenSource.CreateLinkedTokenSource(leadership.Token);
                attempt.CancelAfter(left);                                   // a hung call can't outlast the window
                await lease.RenewAsync(cancellationToken: attempt.Token);
                sinceRenew.Restart();
            }
            catch (OperationCanceledException) when (leadership.IsCancellationRequested) { return; }
            catch (Exception e)                                              // includes a timed-out attempt
            {
                log.LogWarning(e, "Lease renewal failed");
                if (sinceRenew.Elapsed >= GiveUpAfter)
                {
                    log.LogError("Could not renew in time: stepping down");
                    leadership.Cancel();                                     // self-demotion
                    return;
                }
            }
        }
    }
}
```

On the database side, the fencing check and the idempotency guard live together:

```sql
-- Epoch per job: the fencing token store
CREATE TABLE dbo.JobEpoch (JobName sysname PRIMARY KEY, Epoch bigint NOT NULL);

-- IEpochStore.IncrementAsync runs this
UPDATE dbo.JobEpoch SET Epoch = Epoch + 1 OUTPUT inserted.Epoch WHERE JobName = @job;

-- The payout ledger: idempotent by design, fenced by epoch
CREATE TABLE dbo.CreatorPayout (
    CreatorId   bigint        NOT NULL,
    PayoutWeek  char(8)       NOT NULL,    -- an ISO week, written YYYY-Www
    Amount      decimal(19,4) NOT NULL,
    Epoch       bigint        NOT NULL,
    CONSTRAINT PK_CreatorPayout PRIMARY KEY (CreatorId, PayoutWeek)   -- never twice
);

-- A write only lands if the caller's epoch is still the current one
INSERT INTO dbo.CreatorPayout (CreatorId, PayoutWeek, Amount, Epoch)
SELECT @creatorId, @week, @amount, @epoch
WHERE @epoch = (SELECT Epoch FROM dbo.JobEpoch WHERE JobName = 'payouts');
-- 0 rows inserted: a newer leader exists. A duplicate-key error: already paid. Both are safe.
```

> **Boundary check:** if Blob Storage itself is unavailable, nobody can become leader and the payout job waits. That's a deliberate CP choice: a late payout is recoverable, a double one is expensive.

**Edge cases and exceptions:**

- **The epoch read can be a snapshot.** Under RCSI, the `INSERT … WHERE @epoch = (SELECT …)` reads the last committed epoch without blocking, so a new leader's increment landing mid-statement can let one old-epoch row through. The primary key still stops a double payment ([how RCSI reads old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions)). For strict fencing, read the epoch with a locking hint (for example `WITH (REPEATABLEREAD)`; check the table-hints docs), so an increment waits for in-flight inserts.
- **A renewal that hangs.** A renewal call stuck on a slow network must not keep a leader alive. The renew loop above bounds every attempt by the time left in the window, so a hung call ends in a step-down, not in silent leadership.

> **Mini-challenge:** Someone raises `GiveUpAfter` to 35 seconds "to reduce flapping", with the 30-second lease unchanged. What can happen?

<details><summary>Answer</summary>

A cut-off leader keeps working for up to 5 seconds after its lease expired, while B may already lead. Ledger writes bounce on the epoch, but A's unfenced calls (to a payment provider, say) can still go out. The step-down must always come before the lease can expire.

</details>

### An application lock inside Azure SQL

When the work and its data live in the same database, `sp_getapplock` gives you a named lock that's released automatically with the transaction. No extra infrastructure.

```sql
BEGIN TRANSACTION;
DECLARE @result int;
EXEC @result = sp_getapplock
     @Resource    = 'rebuild-creator-stats',
     @LockMode    = 'Exclusive',
     @LockOwner   = 'Transaction',
     @LockTimeout = 0;              -- don't wait: if someone else has it, skip this run
IF @result < 0
BEGIN
    ROLLBACK TRANSACTION;
    RETURN;
END;
-- ... do the work inside the same transaction ...
COMMIT TRANSACTION;                 -- releases the lock
```

> **Watch out!** Never hold a database lock (or transaction) across a slow call to another service. That's how one stuck HTTP call blocks a whole table.

> **Boundary check:** an application lock is scoped to **one database** and dies with its transaction. A failover rolls the transaction back and frees the lock, so the job must be safe to restart from the beginning.

### Optimistic concurrency with Cosmos DB ETags

Updating a creator's pending balance without locks: read, change, write **only if nobody changed it in between**.

```csharp
using Microsoft.Azure.Cosmos;
using System.Net;

public async Task AddEarningAsync(Container balances, string creatorId, decimal amount, CancellationToken ct)
{
    for (int attempt = 1; attempt <= 5; attempt++)
    {
        var read = await balances.ReadItemAsync<CreatorBalance>(creatorId, new PartitionKey(creatorId), cancellationToken: ct);
        var balance = read.Resource with { Pending = read.Resource.Pending + amount };
        try
        {
            await balances.ReplaceItemAsync(balance, creatorId, new PartitionKey(creatorId),
                new ItemRequestOptions { IfMatchEtag = read.ETag }, ct);   // only if unchanged
            return;
        }
        catch (CosmosException e) when (e.StatusCode == HttpStatusCode.PreconditionFailed)
        {
            // Someone else won the race. Re-read and try again with a little jitter.
            await Task.Delay(Random.Shared.Next(5, 25 * attempt), ct);
        }
    }
    throw new InvalidOperationException("Too much contention on this balance; route it through a single writer.");
}

public sealed record CreatorBalance(string id, decimal Pending);
```

> **Aha!** If optimistic concurrency keeps failing for one key (Anushka's balance during a Drop), that's a hot key. Stop retrying and move to a **single writer** for that key, for example a Service Bus session per creator that applies updates one at a time.

> **Boundary check:** optimistic concurrency is fair to nobody under contention: a slow writer can lose every race and starve. The five-attempt limit turns starvation into a visible error instead of an endless loop. The same loop, step by step, is in [Chapter 7](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates).

### An efficiency lock with Azure Managed Redis

For "don't rebuild Anushka's feed cache twice at once". StackExchange.Redis's `LockTake` uses `SET NX` with an expiry, and `LockRelease` only deletes the lock if the token still matches.

```csharp
using StackExchange.Redis;

public async Task RebuildFeedOnceAsync(IDatabase redis, string creatorId, Func<Task> rebuild)
{
    string key = $"lock:feed-rebuild:{creatorId}";
    string token = Guid.NewGuid().ToString("N");                  // identifies this holder

    if (!await redis.LockTakeAsync(key, token, TimeSpan.FromSeconds(30)))
        return;                                                    // someone else is on it: fine

    try { await rebuild(); }                                       // must finish well inside 30 s,
    finally { await redis.LockReleaseAsync(key, token); }          // or extend with LockExtendAsync
}
```

Use this only where running twice is wasteful but harmless.

> **Boundary check:** Redis replication is asynchronous, so a failover can lose a freshly taken lock and let a second worker in. That's the definition of an efficiency lock: correct most of the time, harmless when not.

### Singletons with Durable Functions

Durable Functions orchestrations have an **instance ID**. Starting the payout orchestration with a fixed ID such as `payout-{year}-W{week}` makes "one run per week" a property of the platform: check whether that instance exists, and only start it if it doesn't. **Durable Entities** go further: all operations on one entity (for example `CreatorBalance@42`) are processed **one at a time**, which is a single writer without you building a lock.

**Edge cases and exceptions:**

- **The check-then-start race.** Two timer firings can both see "no instance" and both try to start it. Starting an instance whose ID already exists may be rejected or ignored depending on the backend and version (check the docs); treat either as "already running", never as a failure to retry.

```csharp
// Shape only: Durable Functions isolated worker.
[Function("StartWeeklyPayout")]
public static async Task Start([TimerTrigger("0 0 2 * * 3")] TimerInfo timer,
    [DurableClient] DurableTaskClient client)
{
    string instanceId = $"payout-{ISOWeek.GetYear(DateTime.UtcNow)}-W{ISOWeek.GetWeekOfYear(DateTime.UtcNow):00}";
    var existing = await client.GetInstanceAsync(instanceId);
    if (existing is null)
        await client.ScheduleNewOrchestrationInstanceAsync("PayoutOrchestrator",
            new StartOrchestrationOptions(instanceId));
}
```

### A single writer per key with Service Bus sessions

Set `SessionId = creatorId` when sending. Service Bus then guarantees that **one receiver at a time** holds each session, and messages in a session arrive **in order**. All of creator 42's balance changes are applied by one process, in order, with no locks (see [Messaging Ch 4](#messaging-service-bus)).

> **Boundary check:** order is guaranteed **within** a session, not across sessions. And if a receiver stalls past its session lock, another receiver takes over and messages in flight are redelivered, so the handler must still be idempotent. Duplicate detection on `MessageId` only covers repeated **sends** within its configured window.

```csharp
await sender.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(earning))
{
    SessionId = earning.CreatorId.ToString(),       // single writer per creator
    MessageId = earning.EarningId.ToString()        // duplicate detection
});
```

### Range allocation with an Azure SQL sequence

```sql
CREATE SEQUENCE dbo.ReportBatchIds AS bigint START WITH 1 INCREMENT BY 1 CACHE 1000;

-- An app instance reserves a block of 1,000 in one round trip
DECLARE @first sql_variant;
EXEC sys.sp_sequence_get_range
     @sequence_name     = N'dbo.ReportBatchIds',
     @range_size        = 1000,
     @range_first_value = @first OUTPUT;
SELECT CAST(@first AS bigint) AS FirstId;   -- hand out FirstId ... FirstId + 999 from memory
```

Gaps are normal here: `CACHE 1000` means an unexpected database restart can skip up to 1,000 values, and an app instance that dies wastes the rest of its block. Never use these IDs where an auditor expects an unbroken series, such as invoice numbers in some jurisdictions.

> **Boundary check:** geo-replication is asynchronous, so after a forced failover the secondary's sequence may be **behind** the blocks the old primary already handed out, and it can issue them again. After any forced failover, advance the sequence past the highest ID actually stored (`ALTER SEQUENCE … RESTART WITH`) before taking writes.

### Logical clocks in C#

```csharp
public sealed class LamportClock
{
    private long _time;
    public long Tick() => Interlocked.Increment(ref _time);          // local event or send
    public long Receive(long remote)                                  // on message receipt
    {
        long current, next;
        do { current = Volatile.Read(ref _time); next = Math.Max(current, remote) + 1; }
        while (Interlocked.CompareExchange(ref _time, next, current) != current);
        return next;
    }
}

public static class VectorClock
{
    public enum Order { Before, After, Equal, Concurrent }

    public static Order Compare(IReadOnlyDictionary<string, long> a, IReadOnlyDictionary<string, long> b)
    {
        bool aLess = false, bLess = false;
        foreach (var node in a.Keys.Union(b.Keys))
        {
            long x = a.GetValueOrDefault(node), y = b.GetValueOrDefault(node);
            if (x < y) aLess = true;
            if (y < x) bLess = true;
        }
        return (aLess, bLess) switch
        {
            (false, false) => Order.Equal,
            (true, false) => Order.Before,
            (false, true) => Order.After,
            _ => Order.Concurrent                                     // neither dominates
        };
    }
}
```

> **Boundary check:** call `Receive` **before** processing a message, or local events can get timestamps lower than their causes. And a vector clock keyed by node grows with every participant: key it by replica, never by user or device.

### Production guardrails

- [ ] No table on a sharded or multi-writer store uses a per-database `IDENTITY` as a global ID.
- [ ] Every Snowflake generator's worker ID is **leased**, not guessed, and the generator stops on lease loss.
- [ ] The generator **refuses** to issue IDs when the clock jumps backwards by more than a few milliseconds, and that raises an alert.
- [ ] Public-facing identifiers are not sequential; authorisation is checked on every lookup anyway.
- [ ] Every "only once" job has a **natural idempotency key** enforced by a unique constraint, independent of any lock.
- [ ] Every correctness lock comes with a **fencing token** that the storage checks.
- [ ] Leaders **self-demote** before their lease can expire, timed with a **monotonic** clock.
- [ ] Nothing measures timeouts, lease ages or durations with `DateTime.UtcNow`.
- [ ] Nothing that users see is ordered by wall-clock timestamps from different servers; ordering comes from a sequencer, Snowflake IDs from one ordered stream, or a logical clock.
- [ ] Time sync is monitored on every VM (alert on clock offset), not assumed.
- [ ] Database locks are never held across calls to other services.

## Back-of-the-envelope

**How many Snowflake IDs can we make?**
- Per worker: 4,096 per millisecond = **4.1 million per second**.
- With all 1,024 workers: about **4.2 billion per second**.
- PulseStream's peak write rate across posts, comments, likes and chat at 100M DAU is roughly 2 million IDs per second. We use about 0.05% of the theoretical capacity. The real limit is the per-worker rate for a single hot stream, and 4 million a second is plenty.

**When does the epoch run out?**
- 2^41 milliseconds = 2,199,023,255,552 ms ≈ **69.7 years**.
- Starting from PulseStream's launch day instead of 1970 means the problem belongs to the engineers of the 2090s.

**What does ID size cost?**
- 10 billion comment rows. Each ID appears in the primary key, a foreign key in replies, and two secondary indexes: about 4 copies.
- 8-byte IDs: 10 × 10^9 × 4 × 8 bytes = **320 GB**.
- 16-byte IDs: **640 GB**. That's an extra 320 GB of storage, memory for hot index pages, and backup size, purely from the choice of ID.

**How fast do clocks drift apart?**
- 20 parts per million × 86,400 seconds = **1.7 seconds per day** on a server whose time sync has quietly failed. After a week, 12 seconds, which is exactly Wednesday's scheduler.

**What does consensus cost per write?**
- Within one region (three availability zones): a majority round trip of roughly 1 to 2 ms.
- Across three regions on different continents: the round trip to the nearest other region, often **50 to 150 ms**. That's why strongly consistent global writes are expensive (more in [Chapter 11](#sd-multi-region)).

> **Boundary check:** "about 4 copies" understates it on Azure SQL. A table's clustered index key is copied into **every** nonclustered index as the row locator, so a wide clustered key is paid once per index, not once per table.

> **Mini-challenge:** Anushka's live chat peaks at 50,000 messages a second through one stream's sequencer. Can one Snowflake worker keep up, and what actually limits the sequencer?

<details><summary>Answer</summary>

Easily: one worker issues about 4.1 million IDs a second. The limit is everything else the sequencer does per message: persisting it in order and fanning it out. Batch writes per few milliseconds, and partition the work by stream so no sequencer carries two hot streams.

</details>

## Production war stories

> **Production war story: the restored VM that travelled back in time.** A chat-server VM was restored from a snapshot after a disk fault. For the first minute, before NTP corrected it, its clock was 11 minutes in the past. Its Snowflake generator didn't check for backwards clocks against a persisted last timestamp, because the process was brand new. It issued IDs that sorted **11 minutes earlier** than messages already in the feed, so new messages appeared buried in the past. Fix: generators refuse to start until the clock offset is verified as healthy, and worker slots are leased fresh with a recorded "minimum timestamp".

> **Production war story: the lock that outlived its owner.** A cache-rebuild worker took a 30-second Redis lock, then hit a 45-second garbage-collection pause while loading Anushka's 40 million follower IDs into memory. A second worker took the expired lock and started rebuilding too. The first woke up and **released the lock**. Because the release used a plain `DEL`, not "delete if the token is mine", it released the second worker's lock, and a third worker started. Three rebuilds, a Redis memory spike and a slow evening. Fix: token-checked release (as in the code above), streaming the follower list instead of loading it all, and treating the rebuild as an efficiency lock that's safe to run twice.

> **Production war story: the order numbers that told a story.** PulseStream's first order numbers were sequential. A sneaker-reselling forum noticed and posted live estimates of how many pairs each Drop sold, minute by minute, by placing one small order at the start and one at the end. A bot also tried `/orders/1` upwards. Authorisation checks held, so no data leaked, but the business data did. Fix: random public order codes, with the Snowflake ID kept internal.

## Interview corner

**Q: Why not just use UUIDv4 for everything?**
A: It's unique without coordination, but it's 16 bytes and random, so inserts scatter across B-tree indexes and every index and foreign key doubles in size. For busy tables, prefer time-ordered IDs (Snowflake, UUIDv7, ULID). More in the [Tier 1 bank](#sd-interview-tier1).

**Q: Your Snowflake server's clock jumps back 2 seconds. What happens?**
A: If it naively uses the new time, it can reissue IDs it already handed out. A correct generator compares with the last timestamp it used: for a jump of a few milliseconds it waits; for anything bigger it refuses to issue IDs and alerts, and the load balancer sends traffic to other generators. Persisting the last timestamp, or leasing a fresh worker ID after a restart, covers the restart case.

**Q: Is a Redis lock safe for charging a card?**
A: Not on its own. A paused process can still act after its lease has expired, and Redis failover can lose a lock. For correctness, make the charge idempotent (an idempotency key at the payment provider plus a unique constraint), and if you do use a lock, use fencing tokens that the storage checks. Redis locks are fine for efficiency. See the [Tier 2 bank](#sd-interview-tier2).

**Q: Why do Raft clusters have 3 or 5 nodes, not 4?**
A: A majority of 4 is 3, so 4 nodes still only survive 1 failure, the same as 3, while adding latency and cost. With 5 you survive 2.

**Q: How do you order chat messages correctly across 40 servers?**
A: Not by server timestamps. Route each conversation to one sequencer (by partition key) that assigns a per-conversation sequence number, and use `parentId` for replies. Logical clocks help when there's no single sequencer. The [Tier 3 bank](#sd-interview-tier3) goes deeper, and [Case study 4](#sd-case-chat) builds the whole chat system.

## Check your understanding

1. Why did sixteen shards produce duplicate comment IDs, and what's the lasting fix?

<details><summary>Answer</summary>

Each shard's `IDENTITY` column counted from 1 on its own. Use IDs that are unique without coordination at write time: Snowflake-style 64-bit IDs with leased worker IDs, or UUIDv7.

</details>

2. A lease-based lock worked perfectly, yet two workers wrote. How?

<details><summary>Answer</summary>

The first worker paused (GC, VM migration) past its lease, the second took the lock, and the first woke up and wrote anyway. A lease proves you held the lock when you checked, not when your write lands. Fencing tokens or idempotency close the gap.

</details>

3. Why do consensus clusters have three or five nodes?

<details><summary>Answer</summary>

To survive f failures you need 2f + 1 nodes. Four nodes survive one failure, the same as three, at more cost and latency.

</details>

4. Which clock should measure "has my lease expired?", and why?

<details><summary>Answer</summary>

The monotonic clock (`Stopwatch`). The wall clock can jump forwards or backwards when NTP corrects it, which is exactly how Wednesday's scheduler misjudged a heartbeat.

</details>

5. Lamport timestamps say event X has 3 and event Y has 5. Did X happen before Y?

<details><summary>Answer</summary>

Not necessarily. If X caused Y, X's timestamp is smaller, but a smaller timestamp doesn't prove causation. Vector clocks can tell "before" from "concurrent".

</details>

6. Which single database rule would have prevented Wednesday's double payout whatever the schedulers did?

<details><summary>Answer</summary>

A unique constraint on `(CreatorId, PayoutWeek)` in the payout ledger. The second payment fails with a duplicate key, however many leaders exist.

</details>

## Key takeaways

- **One counter, one leader, one clock** are single-server assumptions. At scale, design for many of each.
- **IDs:** Snowflake-style 64-bit IDs for busy internal tables, UUIDv7 or ULID for client-generated IDs, random codes for anything public.
- **Locks are leases**, and leases can't protect against paused processes. For correctness, use **fencing tokens** or, better, make the operation **idempotent**.
- **Split brain** comes from nodes deciding leadership on their own. Use a single referee or a majority, epochs, and self-demotion.
- **Consensus** (Raft, Paxos) gives agreement despite failures with 2f + 1 nodes. Use systems that have it; don't build it.
- **Wall clocks lie.** Use monotonic clocks for durations, and sequencers or logical clocks for ordering.

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapters 8 and 9: unreliable clocks, fencing tokens, linearizability and consensus.
- Martin Kleppmann, "How to do distributed locking" (2016), and Salvatore Sanfilippo (antirez), "Is Redlock safe?" (2016).
- Redis documentation: "Distributed locks with Redis" (the Redlock description).
- Diego Ongaro and John Ousterhout, "In Search of an Understandable Consensus Algorithm" (the Raft paper, 2014), and raft.github.io.
- Leslie Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System" (1978), "The Part-Time Parliament" (1998) and "Paxos Made Simple" (2001).
- Tushar Chandra, Robert Griesemer and Joshua Redstone, "Paxos Made Live: An Engineering Perspective" (2007).
- Michael Fischer, Nancy Lynch and Michael Paterson, "Impossibility of Distributed Consensus with One Faulty Process" (1985).
- Giuseppe DeCandia and others, "Dynamo: Amazon's Highly Available Key-value Store" (2007): vector clocks in practice.
- James Corbett and others, "Spanner: Google's Globally-Distributed Database" (2012): TrueTime.
- Twitter Engineering, "Announcing Snowflake" (2010); Flickr Code, "Ticket Servers: Distributed Unique Primary Keys on the Cheap" (2010).
- IETF RFC 9562, "Universally Unique IDentifiers (UUIDs)" (2024), which defines UUIDv7.
- Cloudflare blog, "How and why the leap second affected Cloudflare DNS" (2017).
- Alex Xu, *System Design Interview*, volume 1: "Design a unique ID generator in distributed systems".
- Microsoft Learn: "Lease Blob" (Azure Storage REST API) and "Leader Election pattern" (Azure Architecture Center); `sp_getapplock` and `sp_sequence_get_range` (Transact-SQL reference); "Optimistic concurrency control" in Azure Cosmos DB; "Durable entities" and orchestration instance management in Durable Functions; "Message sessions" in Azure Service Bus; Azure Managed Redis overview.
