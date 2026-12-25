---
title: Chapter 9 · IDs, locks, consensus and clocks
track: System Design
date: 2026-12-01
summary: At 40 to 60 million users PulseStream hits duplicate IDs, a split-brain payout job and comments in the wrong order, so this chapter explains ID generation, distributed locks and fencing tokens, leader election, Raft and Paxos, and logical clocks, with Azure blueprints and C#.
---

What is easy for one server, and very hard for a hundred? Counting to three, for example. Or saying who is the boss, and who came first. After this chapter, you can give out IDs that never clash, keep an old boss from doing damage, and show messages in the right order.

## Learning objectives

After reading this page, you'll be able to:

- Choose a way to create unique IDs without one central counter.
- Explain why a distributed lock is a lease, and what fencing adds.
- Prevent split brain with leader election and consensus.
- Explain why you can't use wall clocks to order events.

## In short

With one database and one server, three things were free:

- "give me the next ID"
- "only one of us should run this job"
- "what happened first?"

Spread the system over hundreds of machines, and all three become hard problems. This chapter covers:
- **unique IDs** that do not need a central counter (Snowflake, UUIDv7, ULID, range allocation)
- **distributed locks**, and what they cannot do (leases and **fencing tokens**)
- **leader election** without split brain (two leaders at once)
- **consensus** (Raft and Paxos) in plain English
- **clocks** you cannot trust, and what to use instead (Lamport and vector clocks).

> **Related tracks:** [Finance Domain: Ch 8 · Order types, limit order books and matching engine internals](#fin-matching-engine); [Databases in Depth: Ch 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency).

On Azure the building blocks are Blob leases, `sp_getapplock`, Cosmos DB ETags, Azure Managed Redis, Durable Functions and Service Bus sessions.

## Words you need

| Word | Simple meaning |
|---|---|
| Shard | One part of a database that is split over many servers |
| ID | A unique name for one record |
| Distributed lock | A lock that many machines can see |
| Lease | A lock that ends by itself after a set time |
| TTL | Time to live: how long something lasts before it is removed |
| Fencing token | A number that only goes up, used to block an old lock holder |
| Leader election | Choosing the one machine that does a job |
| Split brain | Two machines both think they are the leader |
| Consensus | Several machines agreeing, even if some of them fail |
| Majority (quorum) | More than half of the machines |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Clock skew | Two clocks show different times |
| Monotonic clock | A clock that only moves forward |
| Causality | One event caused another |

## The scaling crisis

PulseStream has just passed **40 million daily active users**. Over the last year, Nisha split the comments, posts and orders tables across **16 shards** (Chapter 4). Everything looked fine. Then came a week with three bugs. At first, nobody saw what they had in common.

### Monday: the replies that went to the wrong conversation

**10:14.** Raju is a regular user in Pune. He replies "Same here, size 9 sold out in 4 seconds 😭" to a comment under Priya's sneaker Drop (timed limited sale) video. His reply shows up under a stranger's argument about cricket, on a completely different video.

**10:40.** Support has 300 tickets like this. Amit, who leads Core Platform, finds the cause in twenty minutes. He is shocked.

"Every shard has its own `IDENTITY` column (a counter that numbers new rows)," he tells you. "Shard 3 created comment 88,410,221. So did shard 11. The feed cache finds comments by ID only. Raju's reply points at `parentId = 88410221`, and the cache found the other one."

With one database, there was one counter. Now there are sixteen counters, and all of them count from 1.

### Wednesday: the creators who got paid twice

**02:00.** The weekly job that pays creators starts. A scheduler runs it. The scheduler has two instances (copies), so that one can take over if the other fails.

- The rule for "who is the leader" is a row in a SQL table.
- *The instance with a heartbeat (an "I am alive" signal) younger than 30 seconds is the leader.*
- Each instance compares the heartbeat time with **its own clock**.

**02:00:03.** A short network fault cuts instance B off from the database for 40 seconds. Its clock is also 12 seconds ahead of instance A's, because NTP (the clock sync service) had failed on that VM for weeks.

- B comes back and reads the table.
- It does the sum with its own wrong clock.
- It decides A's heartbeat is too old, and makes itself leader.
- A never stopped being the leader.

**02:00:51.** There are two leaders. Both run the payout job. **3,412 creators are paid twice.** Finance spends a week asking creators to return money. Rajesh (CEO) spends the week saying sorry to the biggest creators, including Priya's manager.

**09:15.** The finance lead phones Amit with the bank website open: "Every creator on page one of this export has two transfers, eleven seconds apart. Tell me that's a display bug." It is not.

This is how there came to be two leaders:

```mermaid
sequenceDiagram
  participant A as Scheduler A, the leader
  participant T as Heartbeat row in SQL
  participant B as Scheduler B, clock 12 s ahead
  A->>T: Heartbeat, stamped with A's clock
  Note over B,T: A short network fault cuts B off for 40 seconds
  A->>T: Heartbeat
  Note over B: Reconnects
  B->>T: Read the leader's last heartbeat
  T-->>B: Heartbeat time
  B->>B: Compare with its own wrong clock, it looks too old
  B->>T: Promote itself to leader
  Note over A,B: A never stopped leading, so both run the payout job
```

### Friday: the live chat that answered before the question

**20:31.** Priya runs a live shopping video with 2.1 million viewers. A viewer asks "Is the jacket waterproof?" Priya's moderator (chat helper) answers "Yes, fully waterproof!" In the chat, the answer appears **above** the question.

Chat messages are sorted by `createdAt`. This is a time added by whichever of 40 chat servers received the message. One server's clock is 4 seconds fast. So its messages seem to happen 4 seconds in the future.

### The Friday post-mortem

A post-mortem is a review after a failure. Meera (CTO) writes three lines on the whiteboard:

1. *We assumed one counter.*
2. *We assumed one leader.*
3. *We assumed one clock.*

"All three were true on one server," she says. "None of them is true now. Fix all three the right way, not with three quick patches."

This chapter explains those fixes.

## The core mechanism in plain English

**Think of it like this:** one person at one desk can hand out ticket numbers easily. With many desks, the desks need a rule, or two people get the same number.

> [!IMPORTANT]
> A lock across servers is a lease with an end time. A paused process can still act after its lease ends, so use fencing tokens or make the action safe to repeat.

### Part A: giving everything a unique name

Every post, comment, order, message and payout needs an ID. A good ID must be more than unique:

**In plain English:** an ID is a name that must never be given to two things. The hard part at large scale is giving out names on hundreds of machines at once, without the machines asking each other first.

**The everyday comparison:** car number plates. Each region makes its own plates, with a region code in them. So two offices never make the same plate, and they do not need to phone each other.

The worker bits in a Snowflake ID are like that region code. One difference: plates do not show when they were made. Snowflake IDs do.

That is very useful, and also leaks a little private information.


| Property | Why it matters at PulseStream |
|---|---|
| **Unique** across every shard, region and server | Raju's reply must point at exactly one comment |
| **Made without asking anyone** | A central counter is a slow point, and if it fails, everything stops |
| **Roughly in time order** | "Newest first" feeds and paging by ID become cheap. New rows go to the end of the B-tree (the sorted tree used for database indexes). |
| **Small** | IDs are stored in every row, every index, every foreign key and every cache key |
| **Hard to guess** (sometimes) | Order numbers in sequence show how much you sell, and let people try other numbers one by one |

No ID method is best at all five. So for each option, ask which weakness you can live with.

#### Option 1: database auto-increment

**Comparison:** the ticket machine at a shop counter. You take a ticket, and the next person gets the next number. It is perfect, as long as there is only **one** machine.

How it works: the database keeps one counter per table. Each new row takes the next number. It is unique, in order, small (8 bytes for `bigint`) and free.

What breaks at large scale:
- **Sharding:** each shard has its own counter. That is Monday's bug.
- **Multi-primary:** two databases that both accept writes give out the same numbers.
- **The hot spot** (busy point): every new row in the whole system needs the one counter.

The old fix for a small, fixed number of databases is **offsets**. Database A gives out 1, 3, 5… and database B gives out 2, 4, 6… (MySQL's `auto_increment_increment` and `auto_increment_offset`). It works for two or three nodes (servers). It breaks when you add a fourth, because every node's step must change.

#### Option 2: UUID version 4 (random)

A UUIDv4 is a 128-bit ID, and **122 of the bits are random**. Every server can make one without asking anyone.

Can two be the same (a collision)? The "birthday" maths says:

- You need about **2.7 × 10^18** UUIDs before there is a 50% chance of even one duplicate.
- That is a billion per second for 85 years.
- So collisions are not your problem.

Your problems are different:
- **16 bytes**, twice the size of a `bigint`, in every index and foreign key.
- **No order.** New rows go to random places in a B-tree index. This causes page splits (full index pages break in two), scattered data and cache misses (Chapter 5 explains why). On a busy table, random keys can make inserts several times slower than keys in order.
- **Ugly in web addresses** and impossible to read out on the phone.

#### Option 3: UUID version 7 (time-ordered)

UUIDv7 (made a standard in RFC 9562 in 2024) is also 128 bits. But it puts a **48-bit Unix timestamp in milliseconds at the front**, and random bits after it. So a UUIDv7 made later sorts later.

You still do not need to ask anyone, and you get time order back, so new rows sit close together in the index. In .NET 9 and later, `Guid.CreateVersion7()` makes one.

> **Watch out!** Sorting depends on how your database compares GUIDs (another name for UUIDs). SQL Server's `uniqueidentifier` compares the **last six bytes first**. So a UUIDv7 stored there is *not* stored in time order. If you need time order in the index on Azure SQL, store it as `binary(16)`, or use a `bigint` method like Snowflake. Check your own database's sorting rules. Do not guess.

#### Option 4: ULID

A ULID is also 128 bits: a **48-bit millisecond timestamp** and then **80 random bits**. It is written as **26 characters** of Crockford base32, a way to write numbers with letters and digits (for example `01JD8Q7S6Y3M2K9X4T5V0WNB8R`).

- It sorts correctly as text, and is safe in web addresses.
- It does not use letters that look alike, such as I, L, O and U.
- Many libraries have a "monotonic" mode. Within the same millisecond, it adds to the random part. So IDs from one process stay strictly in order.

#### Option 5: Snowflake (64-bit, time-ordered, coordinated once)

Twitter built Snowflake in 2010 for the same problem as PulseStream's: many writes, many machines, and IDs that must fit in 64 bits and sort by time.

```text
+---+-----------------------+-----------+-------------+
| 0 | 41 bits: timestamp    | 10 bits:  | 12 bits:    |
|   | ms since your epoch   | worker id | sequence    |
+---+-----------------------+-----------+-------------+
 sign  ~69.7 years of ms      1,024       4,096 IDs per
                              workers     ms per worker
```

**The steps in plain words:**

1. Each generator process (the code that makes IDs) gets a unique **worker ID** between 0 and 1,023 when it starts.
2. To make an ID, read the time in milliseconds since **your own epoch** (your start date). PulseStream uses its launch day, not 1970. That gives decades more.
3. If it is the **same millisecond** as the last ID, add 1 to the sequence (a small counter). If the sequence goes past 4,095, **wait** for the next millisecond.
4. If it is a **new millisecond**, set the sequence back to 0.
5. The clock may have **gone backwards** (NTP corrected it).
   - For a few milliseconds, wait until it reaches the last time you used.
   - For anything bigger, stop giving out IDs and raise an alarm.
   - Never give out IDs with an older time. That is how duplicates happen.
6. Join the pieces together: `(timestamp << 22) | (workerId << 12) | sequence`.

The machines only need to agree **once, at start**: each gets a worker ID, so no two running processes share one. Options:
- fixed settings (fine for a fixed set of VMs)
- the pod number in a Kubernetes StatefulSet (`id-gen-0`, `id-gen-1`…)
- a **lease** on one of 1,024 slots, renewed while the process runs (Part B explains leases). This suits containers that autoscale (are added and removed automatically).

> **Aha!** A Snowflake ID contains a time. Shift it right by 22 bits, add your epoch, and you know when the post was created, to the millisecond. So "show me everything after ID X" means the same as "show me everything after time T". That is why feeds use it.

#### Option 6: ticket servers and range allocation

Flickr's well-known answer was a **ticket server**: a very small database with only one job, a counter that goes up. In case one failed, they ran **two**. One gave out odd numbers and one gave out even numbers. It is simple and boring, and that is a good thing.

A better version for large scale is **range allocation** (also called *hi/lo*):

1. An app instance asks the central sequence for a **block** of 1,000 IDs: "you own 7,001 to 8,000".
2. It gives them out from memory, with no network calls.
3. When it is running low, it gets the next block in the background.

This is one network round trip per 1,000 IDs, not one per ID. If an instance stops, its unused IDs are just skipped. Gaps are fine. Duplicates are not. Azure SQL supports this with `CREATE SEQUENCE` and `sp_sequence_get_range`.

#### Which one did PulseStream pick?

"Let's take one scheme for everything," says Amit, "and never talk about IDs again."

"An order number must hide how much we sell," says Nisha. "The ID of a like must be small, because it stands in every index. No single ID does both."

| Use | Choice | Why |
|---|---|---|
| Posts, comments, chat messages, likes | **Snowflake-style 64-bit** | Fits `bigint`, sorts by time, cheap in feeds and cursors (page markers) |
| Idempotency keys and upload IDs made by the client | **UUIDv7** | The phone can make it while offline, without asking anyone |
| Public order numbers | **Random code, not in sequence**, like `PS-7KQ2-M9XA` | Does not show sales numbers or let people try other numbers |
| Internal batch IDs in reports | **Range allocation** from an Azure SQL sequence | Simple, easy to read, gaps do not matter |

The same choices as a decision tree:

```mermaid
flowchart TB
  Q1{"Will the public see it?"}
  Q1 -->|"yes, like an order number"| RND["Random code, not in sequence<br/>and check permissions anyway"]
  Q1 -->|"no"| Q2{"Created offline or by the client?"}
  Q2 -->|"yes"| U7["UUIDv7 or ULID"]
  Q2 -->|"no"| Q3{"A busy table that must stay small?"}
  Q3 -->|"yes"| SF["Snowflake-style 64-bit ID"]
  Q3 -->|"no, simple internal batches"| RA["Range allocation<br/>from an Azure SQL sequence"]
```

> **Watch out!** Public IDs in sequence leak information. In World War II, the Allies worked out how many German tanks were being made from the serial numbers on captured tanks ("the German tank problem"). Say your order number is 100,412, and an hour later it is 100,980. A competitor can work out your Drop sales. And `/orders/100413` invites people to try other numbers. You still need permission checks, but do not show people the pattern.

**A worked example: reading a Snowflake ID.** Raju's reply gets the ID `419430400000151557` (illustrative).

- Shift right by 22 bits: 100,000,000,000 ms since PulseStream's epoch. That is about 3.2 years after launch.
- The next 10 bits give worker 37.
- The last 12 give sequence 5. So this is the sixth ID that worker made in that millisecond.

Any service can sort, page and date the reply from the ID alone, with no database lookup.

> **Boundary check** (where this stops working): IDs from different workers are only **roughly** in time order. Two workers whose clocks differ by 3 ms can give IDs in the "wrong" order within those 3 ms. That is fine for "newest first". It does not tell you what caused what (Part E).

**Edge cases and exceptions:**

- **JavaScript numbers.** A 64-bit ID is bigger than JavaScript can hold exactly (above 2^53). So in the browser, `419430400000151557` becomes a different number, with no error. Send 64-bit IDs in JSON as **strings**.
- **Time in the ID is public.** UUIDv7, ULID and Snowflake all show when they were created. If "when was this account created" is private, do not show those IDs.

> **Mini-challenge:** To fix Monday quickly, a teammate suggests cache keys of `shard:id` instead of `id`. Does that fix the bug for good?

<details><summary>Answer</summary>

It fixes the clash in the cache, not the cause. `parentId = 88410221` is still unclear everywhere else (APIs, web addresses, events, analytics). Moving data to new shards would also change every key. The real fix is IDs that are unique everywhere, without knowing the shard.

</details>

### Part B: distributed locks, and why they're harder than they look

Sometimes only one process should do a job: run a database change, rebuild Priya's feed cache, send this week's payouts, charge this card. Inside one process you would use `lock`. Across many machines you need a **distributed lock**: a shared place that records "I have it".

**In plain English:** a distributed lock is a note on a shared noticeboard that says "I'm doing this". The hard part: the note can stay after its writer has gone, or the note can disappear while the writer is still working.

#### The lease: a lock with an expiry date

A simple lock has a serious problem: if the holder crashes, nobody ever releases it. So distributed locks are almost always **leases**: "you hold this for 30 seconds. Renew it if you need longer. If you disappear, it frees itself."

**Comparison:** a hotel key card. It works until checkout time. If you do not extend your stay, the card stops working and the room goes to someone else, even if you have not packed.

**The lease steps:**
1. Try to create the lock record with your own unique token (an id for the owner) and an expiry time, **only if it does not exist yet**. This is one atomic step (nothing can interrupt it).
2. If you got it, do the work. Renew the lease well before it ends (for example at one third of the TTL).
3. When done, delete the record **only if it still has your token**. So you never delete another worker's lock.
4. If you did not get it, wait and try later, or give up.

In Redis (a fast in-memory store) that is one command, `SET lock:payouts <token> NX PX 30000` (set only if it does Not eXist, and expire in 30,000 ms). You also need a small Lua script for "delete only if the value is still my token".

#### The problem nobody can wish away: the paused process

This is the case that makes distributed locking really hard:

1. Worker A gets the lease for 30 seconds.
2. A's process **pauses**. The cause may be a long garbage collection (.NET or Java cleaning memory), a VM being moved to another machine, a laptop lid closing, or a slow disk. For A, no time seems to pass.
3. After 30 seconds the lease ends. Worker B takes it, starts the job and writes results.
4. A wakes up. As far as A knows, it still holds the lock. It writes too.

Now there are two writers.

"Then A should check the lock once more," says Amit, "right before it writes."

"And if it falls asleep right after that check?" asks Nisha. **A lease can only tell you that you held the lock when you checked. It cannot tell you that you still hold it at the moment your write arrives.**

#### The fix: fencing tokens

Martin Kleppmann's fencing token idea solves this:

1. Every time the lock is given, the lock service also gives a **number that only goes up**: 33, then 34, then 35.
2. The holder sends that number with **every write** to the thing it is protecting.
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

Now the storage decides who is right, so the pause does not matter. One condition: the storage must **support** the check (a conditional write, a version column, or a `WHERE @token >= LastToken` clause). Many systems can do this. Some cannot.

#### Redlock, and the debate worth knowing about

A single Redis server can lose a lock. This happens if a replica (backup copy) takes over before it received the write, because Redis copies data a little later (asynchronously). Redis's creator, Salvatore Sanfilippo (known as antirez), proposed **Redlock** to fix this:
- run **5 separate Redis masters** (main servers)
- take the lock on a **majority (3 of 5)** within a short time limit
- count the lock as valid only for the TTL minus the time it took to get it.

In 2016, Martin Kleppmann wrote *How to do distributed locking*. He argued that Redlock is **not safe when correct results matter**:
- it depends on timing assumptions (network delays have a limit, process pauses have a limit, clocks do not jump), and real systems break these
- it does not give fencing tokens, so the paused-process problem is still there.

antirez answered in *Is Redlock safe?*. He argued:
- the timing assumptions are reasonable for real systems, and every lease-based system has some
- a client can measure the time used to get the lock, and drop a lock it is not sure about.

Most architects take away Kleppmann's idea that there are two kinds of lock:

| Kind of lock | If it fails, what happens? | Example | What to use |
|---|---|---|---|
| **Efficiency lock** (saves work) | Some work is done twice. Annoying, not dangerous | Two workers rebuild Priya's feed cache | A single Redis `SET NX PX` lease is fine |
| **Correctness lock** (keeps data right) | Money moves twice, or data is damaged | Payouts, charging cards, stock | Do not trust the lock alone. Use **fencing tokens** with a lock store built on consensus, or make the action itself **idempotent** |

#### Often the best lock is no lock

Before you use a distributed lock, ask whether you can design the problem away:

- **Idempotency.** Give the action a natural key and let the database reject duplicates. A unique constraint (a database rule) on `(CreatorId, PayoutWeek)` would have made Wednesday's double payout impossible, with any number of leaders. (See [Services Ch 5](#services-resilience).)
- **Optimistic concurrency** (assume nobody else will change it, then check). Read a version (an ETag or `rowversion`). Then write "only if the version is still what I read". If someone else changed it first, read again and retry. No lock is held while you work.
- **A single writer per key.** Send all work for one creator to one consumer (reader). Use a Service Bus session or a Kafka partition key (see [Messaging Ch 2](#messaging-delivery)). If only one process ever touches creator 42, there is nothing to lock.
- **Let the database lock.** A transaction plus a unique constraint, or an application lock inside one database, gives you agreement that you already pay for.

> **Aha!** A distributed lock asks "who is allowed to act?" Idempotency and fencing ask "is this action still valid?" The storage can really answer only the second question.

**A worked example: choosing a TTL (illustrative).** Rebuilding Priya's feed cache takes:

- 8 seconds at p50 (half of the runs are faster)
- 25 seconds at p99 (99 out of 100 runs are faster)
- 45 seconds when a long GC (memory cleaning) pause happens.

With a 30-second lease, about 1% of rebuilds last longer than their lease, so a second rebuild starts.

- For an efficiency lock, 1% wasted work is acceptable.
- For payouts, 1% means thousands of double payments.

It is the same lock and the same TTL. What the lock is **for** decides whether it is good enough.

> **Boundary check:** fencing needs a target that checks the token. Your payment provider, email service or push service will not. For those, the protection is an **idempotency key** that the provider respects, not the lock.

**Edge cases and exceptions:**

- **The renewal thread pauses too.** A GC pause stops the renewal loop together with the work. So renewing "more often" does not save a paused process.
- **Expiry uses the lock server's clock.** If that clock jumps forward, leases can end early. That is one of Kleppmann's objections to locks that depend on timing.
- **Several locks at once.** One job locks creator 42 and then creator 7. Another locks 7 and then 42. They can deadlock (each waits for the other for ever), even across machines. Always take several locks in a fixed order (for example, lowest ID first), or change the design to need only one.

> **Mini-challenge:** Rajesh's team wants a Redis lock around "send the Drop-start push message to 40 million followers". Is it an efficiency lock or a correctness lock, and what else do you need?

<details><summary>Answer</summary>

Treat it as an efficiency lock: a duplicate push is annoying, not dangerous. But add an idempotency key per `(dropId, userId)` in the notification service. Then a second run skips users who already got the message. The lock saves work. The key stops duplicates.

</details>

### Part C: leader election and split brain

Some jobs need exactly one **leader**: a scheduler, a partition owner, a main (primary) database. Leader election is a lock that is held for a long time and renewed again and again.

**In plain English:** choose exactly one boss. Make sure everyone can tell an old boss's orders from the current boss's orders.

**The everyday comparison:** a ship has one captain, and every change of captain is written in the log book with a number. An order signed "captain number 35" is ignored once captain 36 is in charge, however loudly number 35 shouts.

The epoch (term number) is that number. But a crew can see who is in charge, and a server sees only the last message that it received. So the number must go with every order.

**Election with a lease, step by step:**
1. Every candidate tries to get the same lease (a Blob lease, a database row, or a key).
2. The one that gets it is the leader. It renews the lease every few seconds.
3. The others keep trying, quietly. The leader may stop renewing (it crashed, lost the network or paused). Then the lease ends and one of the others takes over.
4. Every time the leader changes, the **epoch** (a fencing token) goes up by one. The leader puts its epoch on everything it does. The systems that receive the work reject old epochs.

**Split brain** means two nodes both believe they are the leader. It happens when each node decides "who is the leader?" **on its own**, from its **own view** of time or the network. That is Wednesday's bug: each scheduler decided using its own clock and its own reading of a heartbeat row.

The rules that prevent split brain:
- **One referee.** Only one authority gives leadership, and it can say "no". For example, on Wednesday scheduler B only looked at a row and decided. With a referee, B has to ask. This is a lease store with atomic conditional writes (write only if a condition is true), or a consensus group.
- **A majority, not a guess.** In consensus systems, a leader needs votes from a **majority**. When the network splits, both sides cannot have a majority. So they cannot both choose a leader.
- **Epochs everywhere.** Even if an old leader keeps running, its old epoch makes its writes fail.
- **Self-demotion** (stepping down by itself). A leader that cannot renew its lease in time must stop acting **before** the lease ends, not after.

**How PulseStream fixed the payout job:**
1. The scheduler takes a **Blob lease** (a lease on a file in Azure storage). It no longer compares heartbeat times.
2. Each time there is a new leader, it adds one to an epoch in Azure SQL and puts that number on the payout run.
3. The payout ledger (the record of payments) has a unique constraint on `(CreatorId, PayoutWeek)`. So a second payment is impossible, even if everything else fails.
4. Payouts go through the payment provider with an idempotency key of `payout-{CreatorId}-{PayoutWeek}`.

These are four separate layers. Any one of them would have stopped Wednesday.

> **Why a Blob lease, and not a lock in Redis?** A Redis lock is one command, and it's fast. But Redis copies to its replica later. After a failover, the lock can be missing, and two schedulers may start. A payout runs once a week, so speed doesn't matter. The epoch and the unique rule still stay. **I'd change when** the lock only saves double work, such as rebuilding a cache. [Duel in detail](#why-redis/h-sessions-locks-and-services)

**A worked example: Wednesday again, with the fix.**

- At 02:00:03, scheduler B loses its connection for 40 seconds. Leader A can still reach Blob Storage, so it keeps renewing.
- At 02:00:43, B reconnects and tries to get the lease: **409, already leased**. B stays a candidate.
- Nobody checked a clock, so B's 12-second error does not matter.

Now the opposite case: **A** is cut off.

- A cannot renew, so it steps down after 20 seconds.
- The lease ends. B gets it and raises the epoch to 36.
- Any write that A had still on the way carries epoch 35, and is rejected.

> **Boundary check:** after a leader dies, lease-based election always has a time with **no** leader, up to the length of the lease. That is the price of never having two. Choose the lease length by how long the job can wait, not by how fast failover (takeover) looks in a demo.

**Edge cases and exceptions:**

- **Clock speed still matters.** Leases do not need clocks that show the same time. But they assume clocks run at about the same **speed**: the leader's 20 seconds must not be the referee's 35. The 10-second spare time covers normal small differences.
- **Actions that cannot be fenced.** A demoted leader may have a call to the payment provider still on the way. Fencing cannot stop it. That is why the payout idempotency key is also there.

> **Mini-challenge:** A team uses the Blob lease election but leaves out the epoch check and the `(CreatorId, PayoutWeek)` key, "because the lease prevents two leaders". Which failure can still happen?

<details><summary>Answer</summary>

The paused leader. Leader A has a 40-second GC pause. Its lease ends.

B takes over and pays creators. Then A wakes and finishes its batch. The lease promised one leader **at a time**.

It did not promise that an old leader stops writing. Only the epoch check and the unique key catch A's late writes.

</details>

### Part D: consensus in plain English

Leases need a referee. But what if the referee crashes? Then you need a **group** of referees that agree even when some of them fail. That is **consensus**: several machines agree on one value, or on one **ordered log** (list) of values, even with crashes and network delays.

**In plain English:** consensus keeps one shared notebook across several machines. Once a page is written, it is final. Every machine agrees on it, even if some of them die.

**Comparison:** a committee with an official record book. A decision counts only when a **majority** of members have written it in their copies. If some members leave, the committee keeps working while a majority is still there.

Any two majorities of the same committee share at least one member. So two decisions that disagree can never both be approved.

**The important number:** to survive **f** failures you need **2f + 1** members. Three nodes survive one failure, and five survive two. Four nodes still survive only one (a majority of four is three). That is why consensus groups have an odd number of members.

**A worked example (illustrative):** a five-node etcd cluster is spread over three availability zones (separate data centres) as 2, 2 and 1. (etcd is a small shared data store.)

- Zone 1 fails. Three nodes remain. That is a majority, so writes continue after a short election.
- One more node fails. Two of five remain. Writes **stop**, to avoid two logs that disagree.
- Now put the same five nodes in two zones, as 3 and 2. If the zone with three is lost, the cluster stops.

So to take over automatically, consensus needs **three failure domains** (places that fail separately).

> **Aha!** There is a famous result from theory (Fischer, Lynch and Paterson, 1985, called "FLP"). In a network where messages can take any amount of time, no algorithm can promise that consensus always finishes, if even one machine may crash. Real systems handle this with **timeouts**. They are always safe, and they move forward when the network behaves well enough.

#### Raft, the understandable one

Raft (Ongaro and Ousterhout, 2014) was designed to be easy to understand, and it mostly is. Every node has one of three roles: **follower**, **candidate** or **leader**. Time is split into numbered **terms** (periods). Each term has at most one leader.

**Leader election:**
1. Everyone starts as a follower, waiting for heartbeats from a leader.
2. Each follower has a **random election timeout** (say 150 to 300 ms). If it hears nothing before its timer ends, it becomes a **candidate**. It adds one to the term, votes for itself and asks all others for votes.
3. Each node votes **at most once per term**. It votes only for a candidate whose log is **at least as up to date** as its own.
4. A candidate with votes from a **majority** becomes leader. It sends heartbeats at once, so nobody else starts an election.
5. Because the timers are random, two candidates rarely start at the same time. If the votes are split, both time out and try again in a new term.

These are the three roles, and what moves a node from one to another:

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

**Log replication** (copying the log to other nodes):
1. Clients send commands only to the leader.
2. The leader adds the command to the end of its own log. Then it sends it to followers in an `AppendEntries` message, with the position (index) and term of the entry just before it.
3. A follower accepts only if its log matches at that earlier entry. If it does not, the leader goes back and sends older entries again until the logs match.
4. When a **majority** of nodes have stored the entry, the leader marks it **committed** (final, it moves its *commit index* forward). It applies the command to its data (state machine) and answers the client.
5. Followers learn the new commit index from the next message, and apply the entry too.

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

**Why it is safe:** an entry is committed only when a majority has it. A new leader can win only with votes from a majority whose logs are at least as up to date. Any two majorities share a member, so the new leader always has every committed entry.

Committed entries are never lost or put in a new order.

**What if the leader crashes halfway?** If the entry reached a majority, it is committed and the next leader has it. If not, it may be written over. The client never got an "ok", so it retries. That retry must be **idempotent**.

#### Paxos, the famous one

Paxos (Leslie Lamport, published in 1998, explained more simply in *Paxos Made Simple* in 2001) solves the same problem with different words:

- **Proposers** suggest values, **acceptors** vote, and **learners** find out the result.
- **Phase 1, prepare:** a proposer picks a unique proposal number *n*. It asks acceptors to *promise* not to accept anything with a number lower than *n*. Each acceptor that promises also reports the value with the highest number that it has **already** accepted, if it has one.
- **Phase 2, accept:** if a majority promised, the proposer asks them to accept value *v*. The key rule: if any acceptor reported a value it already accepted, the proposer **must** propose the one with the highest number, not its own. This rule stops two different values from ever being chosen.
- A value is **chosen** once a majority has accepted it.

**Multi-Paxos** runs this again for each position in a log. A stable leader skips phase 1 most of the time. The result looks a lot like Raft.

Paxos is complex in practice. Basic Paxos fits on one page. Making it a real production system is known to be very hard: leader changes, changes of members, making the log smaller and disk failures. Google's paper *Paxos Made Live* describes the engineering work behind its Chubby lock service. That is why Raft became popular.

> **Watch out!** You will almost certainly never write Raft or Paxos yourself. You will **use** systems built on them. An architect needs to know what those systems promise and how many failures they survive. You also need to know how much delay they add (every committed write needs a round trip to a majority).

> **Boundary check:** consensus promises that nodes agree on the log. It does not promise that your application acts only **once** on what it reads. Actions done after a commit still need idempotency. Also, Raft and Paxos handle crashes, not liars. A node that sends wrong data on purpose needs Byzantine fault tolerance, a different and more expensive family of methods.

**Edge cases and exceptions:**

- **Slow disks.** Every committed entry is written to disk on a majority. So disk delay, not the network, is often the slowest part. etcd is known to work badly on slow disks.
- **Changing members.** Adding or removing members is the most risky moment. Change one member at a time, and check health in between.
- **Old reads from an old leader.** A leader that is cut off, with only a minority, may not know it was replaced. If you read from it without first checking with a majority (Raft's read-index or a leader lease), you can get old data. Know which read mode your system uses.

> **Mini-challenge:** For "high availability" (staying up when something fails), someone suggests a two-node etcd cluster. Is that better or worse than one node?

<details><summary>Answer</summary>

Worse. A majority of two is two. So losing **either** node stops writes. That is twice the chance of an outage compared with one node. Use three or five.

</details>

#### Where consensus lives in the tools you already use

| System | Consensus inside | What it's used for |
|---|---|---|
| **etcd** | Raft | Kubernetes keeps all cluster state here, including the AKS control plane (the managing part, run for you) |
| **Apache ZooKeeper** | Zab, a protocol like Paxos | A classic coordination service: locks, leader election, settings |
| **Apache Kafka (KRaft mode)** | A protocol based on Raft | Kafka's metadata (data about its own setup), replacing ZooKeeper (see [Messaging Ch 5](#messaging-kafka)) |
| **HashiCorp Consul** | Raft | Finding services, settings, locks |
| **CockroachDB, TiKV** | Raft per range of data | Distributed SQL and key-value storage |
| **Google Spanner** | Paxos per data split | Globally distributed SQL |
| **Azure managed databases** | Copied inside the service across a majority group of replicas | Azure SQL and Cosmos DB copy each database or partition to several replicas and handle failover for you. You do not configure the exact internal protocols. So treat them as a promise of the service, not as a design that you depend on. |

### Part E: clocks you can't trust

Friday's bug happened because the system trusted times from clocks.

"But we have NTP," says Amit. "It corrects every clock."

"On one VM, it hadn't worked for weeks," says Suresh. "Nobody noticed, because a wrong clock looks like any other clock."

**In plain English:** every server's clock is a watch that is a little wrong. Use watches to tell people roughly when something happened. Use counters that follow cause and effect to decide what happened first.

**The everyday comparison:** friends meet at a café. Your watch says you arrived at 7:02 and mine says 7:01. That proves nothing about who came first. But if I text "I'm here" and you reply "Me too", the order is certain, because my text caused your reply. Logical clocks count the texts, not the watches.

**Physical clocks drift** (slowly become wrong). A server's clock uses a quartz crystal, and crystals run a little fast or slow. A drift of 20 parts per million is about **1.7 seconds a day**. Temperature changes it.

**NTP corrects drift, but not perfectly.** The Network Time Protocol asks time servers for the time now and then, and adjusts the clock.

- How exact it is depends on the network. Inside a data centre it can be much less than a millisecond. Across the internet it can be tens of milliseconds.
- If sync fails without any warning (Wednesday's VM), the clock just drifts.
- When NTP finds a big error, it may **step** the clock, so time can jump **backwards**.
- Leap seconds (an extra second sometimes added to world time) have also caused famous outages.

> **Production war story:** On New Year's Day 2017, a leap second affected Cloudflare. Their post-mortem explained that a time difference in their DNS software came out as a negative number, so some DNS lookups failed. One second of "impossible" time was enough.

**Wall clock and monotonic clock.**
- The **wall clock** (`DateTime.UtcNow`) tells you the date and time. It can jump forwards or backwards.
- The **monotonic clock** (`Stopwatch`, `Environment.TickCount64`) only moves forward. Its value means nothing on another machine. But it is the right tool for "how long did this take?" and "has my lease ended?".

Rule: **never measure how long something takes, or timeouts, with the wall clock.** Wednesday's scheduler did exactly that.

**So how do you put events from many machines in order?** Not with wall clocks alone. Use **logical clocks**. They follow *causality* (which event could have affected which), not time.

#### Lamport timestamps

Leslie Lamport's 1978 paper *Time, Clocks, and the Ordering of Events in a Distributed System* gave the simplest answer.

**The steps:**
1. Every process keeps a counter, starting at 0.
2. Before each event of its own (including sending a message), it adds 1 to the counter and puts that number on the event.
3. Every message carries the sender's counter.
4. When a process receives a message, it sets its counter to **max(its own, the message's) + 1**.

**Example.** Three chat servers start at 0.
- Server A receives the viewer's question: A's counter goes to 1. It sends the question to B with number 1.
- Server C, separately, receives an unrelated "hello" message: C goes to 1.
- Server B receives the question from A: B = max(0, 1) + 1 = 2.
- The moderator, connected to B, answers: B goes to 3. The answer gets number 3.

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

Now the question (1) always sorts before the answer (3). **If event X could have caused event Y, X's Lamport timestamp is smaller.** If two numbers are equal, use the server ID to decide. Then all events have one single order that respects cause and effect.

The limit: the opposite is not true. C's "hello" (1) and B's answer (3) are not related, but the numbers make it look as if "hello" came first. **Lamport timestamps cannot tell you that two events were concurrent** (neither one knew about the other).

#### Vector clocks

Vector clocks can tell you that.

**The steps:**
1. Each of the N processes keeps a **vector** (list) of N counters, one per process, all starting at 0.
2. On its own event, a process adds one to **its own** entry.
3. It sends its whole vector with each message.
4. When it receives one, it takes the **larger value in each position** from its vector and the received one. Then it adds one to its own entry.
5. To compare two events: if every entry of X is ≤ the same entry of Y (and at least one is smaller), then **X happened before Y**. If neither is ≤ the other, they are **concurrent**.

**Example.** Two moderators, on servers A and B, both edit the pinned "Drop rules" message at almost the same moment.
- The message starts at `[A:2, B:1]`.
- The moderator on A edits: A's vector becomes `[A:3, B:1]`.
- The moderator on B edits, without having seen A's edit: `[A:2, B:2]`.
- Compare `[3,1]` and `[2,2]`: 3 > 2 but 1 < 2. Neither one is bigger in every position, so the edits are **concurrent**. Show both to a person, or combine them. Do not silently keep the one with the later clock time.

The two edits as a picture:

```mermaid
flowchart TB
  S["Pinned Drop rules message<br/>A=2, B=1"] --> EA["Moderator on server A edits<br/>A=3, B=1"]
  S --> EB["Moderator on server B edits<br/>A=2, B=2"]
  EA --> CMP{"Is either vector bigger in every position?<br/>3 beats 2, but 1 loses to 2"}
  EB --> CMP
  CMP -->|"neither"| CON["Concurrent edits<br/>merge them or show both to a human"]
```

The cost: one counter for each participant. This is fine for a few replicas (Amazon's Dynamo paper used vector clocks for exactly this). It is too big for millions of phones.

#### Hybrid logical clocks and TrueTime

- **Hybrid logical clocks (HLC)** combine a real clock time with a logical counter. So values stay close to real time (readable, usable for "what happened around 20:31?") and still respect cause and effect. CockroachDB and several other distributed databases use timestamps like this.
- **Google's TrueTime** (used by Spanner) works differently.
  - It uses GPS receivers and atomic clocks, so every server knows the current time **within a small, known range of error**.
  - When saving a transaction, Spanner **waits until that error range has passed** before others can see it.
  - So the order of timestamps matches the real order, across the whole planet.
  - It needs heavy engineering that most teams cannot copy. But it shows the idea: **if you know the largest possible error, you can design around it.**

#### How PulseStream fixed the live chat

**A worked example: Friday, in numbers.**

- The question reaches a chat server whose clock is 4 seconds fast. It gets the time 20:31:09.2, but the real time is 20:31:05.2.
- The moderator answers 1.8 seconds later through a correct server: the time is 20:31:07.0.
- Sorted by time, the answer appears 2.2 seconds **before** the question.
- With a sequencer (one service that numbers messages in order), the question gets number 18,204 and the answer 18,231, whatever the clocks say.

Friday's fix needed no special clocks:
1. Each live video's chat is **one ordered stream**. All messages for stream 9041 are sent (by partition key) to one sequencer at a time.
2. The sequencer gives each message a **number in that stream** (1, 2, 3…) as it arrives. That is the order shown.
3. Replies carry `parentId`, so a reply is always shown after its parent, even if the network delivers them in a different order.
4. Clock times are still stored, for people to read ("2 minutes ago"), but **nothing is sorted by them**.

> **Boundary check:** logical clocks only see cause and effect that travels **through your messages**. A moderator may read the question on one device and answer on another that never received it. Then no clock can know that the answer depends on the question, unless the reply carries the question's ID or timestamp. That is why replies carry `parentId` ([the chat case study's sequence numbers](#sd-case-chat/h-deep-dive-2-message-flow-sequence-numbers-and-exactly-once-as-the-user-sees-it) build on this).

**Edge cases and exceptions:**

- **Client times.** A phone's clock can be hours wrong, or set wrong on purpose. Use it only to show "sent at". Never sort or expire anything by it.
- **Restored or moved VMs.** A VM restored from a snapshot (saved copy) can start with an old clock (see the war stories). Check how far the clock is off before a node starts to give out IDs or leases.

> **Mini-challenge:** After the sequencer fix, a bug report shows a reply above its question. It happened in a stream where two sequencers were both active for a short time during a failover. Which field still fixes the display, and how?

<details><summary>Answer</summary>

`parentId`. The app shows a reply after its parent, whatever the sequence numbers say. If the parent has not arrived yet, it holds the reply for a short time. Sequence numbers give the general order. The parent links correct it where two sequencers overlapped.

</details>

### Putting it together: a job scheduler that survives crashes

"Design a job scheduler" is a common interview question, because it uses almost everything in this chapter. A job scheduler runs work at a set time: a reminder at 18:00, or a payout report every night.

**The everyday example:** a kitchen has one board of order tickets with a time on each. A cook takes a due ticket off the board, so no other cook starts the same dish.

A simple design keeps jobs in a database table, and many workers ask it for work. It runs like this.

1. **Store the job** with its next run time, status and attempt number.
2. **Claim** due jobs in one statement, so two workers can't take the same row.
3. **Set a lease**: the claim expires after a few minutes. If the worker dies, another one takes the job.
4. **Renew the lease** while a long job runs.
5. **Finish**: mark it done, or work out the next run time for a repeating job.
6. **Give up** after a set number of attempts, and move the job to a failed list that a person checks.

This query claims up to 20 due jobs in Azure SQL. `READPAST` skips rows that other workers have locked, so nobody waits.

```sql
WITH due AS (
  SELECT TOP (20) *
  FROM dbo.Jobs WITH (ROWLOCK, UPDLOCK, READPAST)
  WHERE RunAt <= SYSUTCDATETIME()
    AND Status <> 'Done'
    AND (LeaseUntil IS NULL OR LeaseUntil < SYSUTCDATETIME())
  ORDER BY RunAt
)
UPDATE due
SET Status = 'Running',
    LeaseUntil = DATEADD(MINUTE, 5, SYSUTCDATETIME()),
    Attempt = Attempt + 1
OUTPUT inserted.JobId, inserted.Attempt;
```

The `Attempt` number works as a fencing token. A worker may only mark a job done if the number still matches its own. So a slow worker that lost its lease can't overwrite the new one.

A job can still run twice: a worker may finish and crash before it records that. So every job must be idempotent (safe to repeat).

**Scale.** Index on `RunAt`. When one table gets too busy, split jobs into partitions, or push due jobs to a queue and let workers read the queue.

**Use a ready service when you can.** A Functions timer, a Container Apps job, Service Bus scheduled messages or Durable Functions timers cover most needs. Build your own only when users create many jobs that they can list, change and cancel.

**The common mistake** is one server with an in-memory timer. It loses its jobs on restart, and runs them twice when you add a second server. The next is to ignore missed runs. Decide for each job whether to run it late, or skip it.

### Scheduled jobs and daylight saving clock changes

Some places move their clocks forward one hour in spring and back in autumn. A job planned for a local time then meets two strange nights. In spring, one hour doesn't exist, so a job at 02:30 may never run. In autumn, one hour happens twice, so it may run twice. No code changed: only the clock did.

"Store everything in UTC" isn't enough. A job fixed at one UTC time moves by an hour in local time for part of the year. That is wrong if a payout report must be ready before a shop or a bank opens at a local time.

So store what the person means: the local time and the zone name, such as `02:30` and `Europe/Berlin`. From this, work out each next run as an exact UTC moment, and put that moment in `RunAt`. Then write down a rule for the two strange nights. One sensible rule:

| Night | Rule |
|---|---|
| The time doesn't exist | Run at the first valid time after it |
| The time happens twice | Run only the first time |

Make a unique key from the job and its local date, so a second run for the same date is refused. Where you can choose, plan nightly jobs outside the hours when clocks change in that zone. Countries change at different hours and dates, and some change the rules, so keep time zone data up to date.

To see that it works, test the scheduler with a fake clock. Run it across one spring night and one autumn night, and count exactly one run for each date.

## Trade-offs and alternatives

Each tool here has a price. In most of these tables, it stands in the last column.

### Unique IDs

| Scheme | Sortable by time | Size | Coordination | Index locality | Guessable | Hidden costs |
|---|---|---|---|---|---|---|
| Auto-increment | Yes | 8 bytes | One counter per database | Excellent | Very | Breaks with shards or several writers; one very busy counter |
| Auto-increment with offsets | Roughly | 8 bytes | Fixed set of databases | Good | Very | You must plan again every time you add a node |
| UUIDv4 | No | 16 bytes | None | Poor (random inserts) | No | Bigger indexes, page splits, slower inserts |
| UUIDv7 | Yes (ms) | 16 bytes | None | Good, if the database sorts it as bytes | Partly (time can be seen) | SQL Server `uniqueidentifier` sorts in an unexpected order |
| ULID | Yes (ms) | 16 bytes, or 26 chars as text | None | Good | Partly | Libraries handle "monotonic" mode differently |
| Snowflake | Yes (ms) | 8 bytes | Worker IDs at startup | Excellent | Partly (time, volume) | Handling clocks that go backwards; leasing worker IDs; the epoch runs out in about 70 years |
| Ticket server or range allocation | Roughly | 8 bytes | A round trip per block | Good | Yes | The sequence store must almost never be down; gaps |

**How to choose:**

- If it lives in a busy table and must be small, use **Snowflake or range allocation**.
- If it must be made offline or by clients, use **UUIDv7 or ULID**.
- If the public can see it, use something **random**, and check permissions anyway.

("Index locality" in the table means: new rows sit close together in the index.)

### Distributed locks

| | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| **Redis lease** (`SET NX PX`) | Fast way to let only one in | Efficiency locks: avoid doing work twice | Money, stock, anything that must never happen twice | Under a millisecond, simple | Lost on failover; no fencing | Choosing a TTL: too short and it ends too early, too long and recovery is slow |
| **Redlock** | Survive one Redis node failing | Teams that understand and accept its timing assumptions | When you need proof that it is safe | No single Redis node is critical | People disagree on its safety; still no fencing tokens | Five separate Redis deployments to run |
| **Database lock** (`sp_getapplock`, `SELECT … FOR UPDATE`) | You already have a consistent database | Jobs that write to that same database | Locks across databases, or very frequent locks | Works with transactions, well understood | Load on the database; dangerous if held during slow calls | A connection is held for the whole job |
| **Lease in a consensus store** (etcd, ZooKeeper) or **Blob lease** | One strong referee | Leader election, owning something for a long time | Thousands of small locks per second | Correct when used with fencing | Extra systems to run, or the limits of Blob leases | Renewal loops, code for stepping down |
| **No lock** (idempotency, optimistic concurrency, single writer) | Make duplicates harmless | Almost always try this first | When the action really cannot be made safe | No lock service that can fail | Needs careful data design | Unique keys and version columns in every table |

"The last row says: no lock," says Rajesh. "Is that a joke?"

"It's what we try first," says Nisha. "If the ledger takes only one payment per creator and week, a second scheduler can do no harm."

### Leader election

| Approach | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|
| Heartbeat row compared with **local clocks** | Easy | **Split brain**, as on Wednesday | Incidents |
| **Lease** with one strong referee (Blob lease, or a database row with a conditional update) | Simple, correct with epochs | You depend on the referee; takeover waits until the lease ends | Tuning the lease length |
| **Consensus system** (etcd, ZooKeeper, Consul) | Based on a majority, strongest promises | Another distributed system to run | Needs experts; delay on every decision |
| **Built into the platform** (Durable Functions instance, Kubernetes lease objects) | Nothing new to build | Tied to that platform | You must understand how it fails |

"With a lease, there are seconds when nobody is the leader," says Meera. "What does that cost us?"

"After a crash, the payouts start a little later," says Amit. "But they start once."

### Consensus

| | Why | When to use | When NOT to use | Hidden costs |
|---|---|---|---|---|
| A managed service that uses consensus inside | You need strong agreement without building it | Metadata, settings, locks, choosing a primary | Very large data flows, where a majority round trip per write is too slow | A write takes as long as the slowest node in the fastest majority; a majority across regions adds tens to hundreds of milliseconds |
| Building your own | Almost never | Research, or you are building a database | Everything else | Years of testing |

"The Raft rules fit on two pages," says Amit. "I could build that myself."

"Read the last three words of the table," says Meera.

### Clocks

| Tool | Gives you | Doesn't give you | Use for |
|---|---|---|---|
| Wall clock | Time that people can read | Safe order across machines; safe measuring of how long | Display, logs, rough "around when" |
| Monotonic clock | Safe measuring of how long on one machine | Anything across machines | Timeouts, lease expiry, latency (delay) |
| Lamport timestamp | An order that respects cause and effect | Knowing if two events were concurrent | One single order of events, breaking ties |
| Vector clock | Knows exactly if events were concurrent | Small size with many participants | Finding conflicts between replicas |
| Hybrid logical clock | Cause and effect, and close to real time | A known maximum error without good NTP | Distributed databases |
| Sequencer per key | Simple, exact order for each key | One order across all keys | Chat, events per order, ledgers per account |

For example, "Priya was live 2 minutes ago" may come from a wall clock. "Has my lease ended?" must come from a monotonic clock. "Which message came first?" needs the sequencer.

> **Mini-challenge:** Pick a method for each: (a) a nightly report job running on three VMs, (b) reducing Drop stock, (c) rebuilding a creator's feed cache, (d) applying each creator's earnings in order.

<details><summary>Answer</summary>

- (a) A leader lease, or a Durable Functions singleton (only one instance), with a fixed output name per night, so a repeat is harmless.
- (b) No lock: a conditional `UPDATE` in one database.
- (c) A Redis efficiency lock.
- (d) A single writer per key: Service Bus sessions with the creator as the key.

</details>

## The Azure blueprint and code

Most of the time, you use a service that already does the hard part. Look at Blob Storage in the picture: one simple service is the referee for the worker IDs and for the payout leader.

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

These are the steps from Part A, written so that you can test them with .NET's `TimeProvider`. It is a sketch only: check the names against the package versions you install.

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
                now = WaitUntilAfter(_lastMs - 1);              // small jump: wait until time catches up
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
            return (now << (WorkerBits + SequenceBits))         // step 6: join the pieces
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
  OVF -->|"no"| GLUE["Join the pieces<br/>timestamp, worker ID, sequence"]
  SAME -->|"no, a new ms"| RESET["Sequence back to 0"]
  RESET --> GLUE
  NEXT --> GLUE
```

**Getting a worker ID when servers are added and removed automatically.**

- Create 1,024 very small blobs (files in Azure storage): `worker-slots/0000` … `worker-slots/1023`.
- At start, try to get a lease on a random slot. Keep trying until one succeeds.
- Renew it while the process runs.
- If a renewal ever fails, **stop giving out IDs at once**, before the lease can end. Then get a lease again.

This is the same pattern as the leader election below.

> **Boundary check:** `_lastMs` is kept in memory. So the backwards-clock check protects a running process, not a restarted one. After a restart, either lease a new worker slot, or save a minimum time with the slot, as the war story below shows.

**Edge cases and exceptions:**

- **Two processes, one worker ID.** A process may keep giving out IDs after it lost its lease. Then duplicates come back. Stop as soon as the lease is lost, just like a leader.
- **The spin-wait.** Waiting for the next millisecond keeps a CPU core busy for a moment. That is fine at 4,096 IDs per millisecond. If it happens all the time, the generator is overloaded.

### Leader election with a Blob lease, plus an epoch for fencing

A Blob lease is a simple referee that you already have, and it is strongly consistent (always shows the latest state). A lease lasts **15 to 60 seconds** (or has no end). Only the holder of the lease ID can renew or release it.

**A worked example: a leader that loses its network (illustrative times).**

| Time | What happens |
|---|---|
| 02:00:00 | A gets the 30-second lease; the epoch becomes 35 |
| 02:00:10, :20 | A renews; the lease now lasts until 02:00:50 |
| 02:00:25 | A loses its network connection to storage |
| 02:00:30 | Renewal fails; 10 s since the last success |
| 02:00:40 | The time allowed for renewal is used up; A steps down |
| 02:00:50 | The lease ends |
| 02:00:53 | B gets it; the epoch becomes 36 |

A stops 10 seconds **before** anyone else could start. That spare time is the most important part of the design.

**The steps:**
1. Try to get a 30-second lease on `leases/payout-scheduler`.
2. If you get it, add one to the job's **epoch** in Azure SQL. That is your fencing token.
3. Renew every 10 seconds. **Stop working at once** if renewals fail and 20 seconds pass without a successful one (measured with the **monotonic** clock).
4. Put the epoch on every write. The ledger rejects writes with an older epoch.

The states of the elector (the code that runs the election):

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
    private static readonly TimeSpan GiveUpAfter = TimeSpan.FromSeconds(20); // safely less than 30 s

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
                attempt.CancelAfter(left);                                   // a stuck call cannot last longer than the time allowed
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

On the database side, the fencing check and the duplicate protection are kept together:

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

-- A write succeeds only if the caller's epoch is still the current one
INSERT INTO dbo.CreatorPayout (CreatorId, PayoutWeek, Amount, Epoch)
SELECT @creatorId, @week, @amount, @epoch
WHERE @epoch = (SELECT Epoch FROM dbo.JobEpoch WHERE JobName = 'payouts');
-- 0 rows inserted: a newer leader exists. A duplicate-key error: already paid. Both are safe.
```

> **Boundary check:** if Blob Storage itself is down, nobody can become leader, and the payout job waits. This is a choice on purpose: consistency before availability (called "CP"). You can recover from a late payout. A double payout is expensive.

**Edge cases and exceptions:**

- **The epoch read can be old.** RCSI is a SQL Server setting where reads see the last committed data without waiting.
  - Under RCSI, the `INSERT … WHERE @epoch = (SELECT …)` reads the last committed epoch without blocking.
  - So if a new leader raises the epoch while the statement runs, one row with the old epoch can get through.
  - The primary key still stops a double payment ([how RCSI reads old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions)).
  - For strict fencing, read the epoch with a locking hint (for example `WITH (REPEATABLEREAD)`; check the table-hints docs). Then raising the epoch waits for inserts that are still running.
- **A renewal that hangs.** A renewal call stuck on a slow network must not keep a leader alive. The renew loop above limits every try to the time left. So a stuck call ends with the leader stepping down, not with a leader that stays by mistake.

> **Mini-challenge:** Someone raises `GiveUpAfter` to 35 seconds "to reduce flapping" (the leader changing again and again). The 30-second lease stays the same. What can happen?

<details><summary>Answer</summary>

A leader that is cut off keeps working for up to 5 seconds after its lease ended, while B may already be leading. Ledger writes are rejected because of the epoch. But A's calls that are not fenced (to a payment provider, for example) can still go out.

A leader must always step down before the lease can end.

</details>

### An application lock inside Azure SQL

When the work and its data are in the same database, `sp_getapplock` gives you a lock with a name. It is released automatically with the transaction. You need no extra systems. For example, a job that corrects the payout ledger reads and writes only this one database.

```sql
BEGIN TRANSACTION;
DECLARE @result int;
EXEC @result = sp_getapplock
     @Resource    = 'rebuild-creator-stats',
     @LockMode    = 'Exclusive',
     @LockOwner   = 'Transaction',
     @LockTimeout = 0;              -- do not wait: if someone else has it, skip this run
IF @result < 0
BEGIN
    ROLLBACK TRANSACTION;
    RETURN;
END;
-- ... do the work inside the same transaction ...
COMMIT TRANSACTION;                 -- releases the lock
```

> **Watch out!** Never hold a database lock (or transaction) during a slow call to another service. That is how one stuck HTTP call blocks a whole table.

> **Boundary check:** an application lock works inside **one database** only, and ends with its transaction. A failover rolls the transaction back and frees the lock. So the job must be safe to start again from the beginning.

### Optimistic concurrency with Cosmos DB ETags

This updates a creator's waiting balance without locks: read, change, and write **only if nobody changed it in between**. For example, the balance is 100, and two earnings arrive together, 20 and 30. Both writers read 100. Without the check, one writes 120, the other writes 130, and the correct 150 never appears.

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

> **Aha!** If optimistic concurrency keeps failing for one key (Priya's balance during a Drop), that is a hot key (a key that gets very much traffic). Stop retrying and use a **single writer** for that key. For example, a Service Bus session per creator applies updates one at a time.

> **Boundary check:** when many writers compete, optimistic concurrency is not fair. A slow writer can lose every time and never succeed. The limit of five tries turns this into a clear error, not an endless loop. The same loop, step by step, is in [Chapter 7](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates).

### An efficiency lock with Azure Managed Redis

This is for "do not rebuild Priya's feed cache twice at the same time". In StackExchange.Redis (a .NET library), `LockTake` uses `SET NX` with an expiry time. `LockRelease` deletes the lock only if the token still matches.

```csharp
using StackExchange.Redis;

public async Task RebuildFeedOnceAsync(IDatabase redis, string creatorId, Func<Task> rebuild)
{
    string key = $"lock:feed-rebuild:{creatorId}";
    string token = Guid.NewGuid().ToString("N");                  // says who holds the lock

    if (!await redis.LockTakeAsync(key, token, TimeSpan.FromSeconds(30)))
        return;                                                    // someone else is doing it: fine

    try { await rebuild(); }                                       // must finish well within 30 s,
    finally { await redis.LockReleaseAsync(key, token); }          // or extend with LockExtendAsync
}
```

Use this only where running twice wastes work but does no harm.

> **Boundary check:** Redis copies to replicas a little later (asynchronously). So a failover can lose a new lock and let a second worker in. That is what an efficiency lock is: right most of the time, and harmless when it is not.

### Singletons with Durable Functions

Each Durable Functions orchestration (a long-running workflow) has an **instance ID**. Start the payout workflow with a fixed ID such as `payout-{year}-W{week}`. Then "one run per week" comes from the platform: check whether that instance exists, and start it only if it does not.

**Durable Entities** go further. All actions on one entity (for example `CreatorBalance@42`) run **one at a time**. That is a single writer without building a lock yourself.

**Edge cases and exceptions:**

- **The check-then-start race.** Two timer runs can both see "no instance", and both try to start it. Starting an instance with an ID that already exists may be rejected or ignored, depending on the backend and version (check the docs). Treat both as "already running", never as a failure to retry.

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

Set `SessionId = creatorId` when you send. Service Bus then promises that **one receiver at a time** holds each session, and that messages in a session arrive **in order**. One process applies all of creator 42's balance changes, in order, with no locks (see [Messaging Ch 4](#messaging-service-bus)).

> **Boundary check:** order is promised only **inside** one session, not across sessions. If a receiver stops for longer than its session lock, another receiver takes over, and messages that were being handled are delivered again. So the handler must still be idempotent. Duplicate detection on `MessageId` only covers repeated **sends** within the time window you set.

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

Gaps are normal here. With `CACHE 1000`, an unexpected database restart can skip up to 1,000 values. An app instance that stops also wastes the rest of its block.

"There's a hole in the report numbers," says Amit. "Who took them?"

"An instance that crashed," says Nisha. "Let it keep them. We have enough."

But never use these IDs where an auditor expects numbers with no gaps, such as invoice numbers in some countries.

> **Boundary check:** geo-replication (copying to another region) is asynchronous. So after a forced failover, the sequence on the second database may be **behind**. It may be behind the blocks the old primary already gave out, and it can give them out again.

> After any forced failover, move the sequence past the highest ID really stored (`ALTER SEQUENCE … RESTART WITH`) before you accept writes.

### Logical clocks in C#

```csharp
public sealed class LamportClock
{
    private long _time;
    public long Tick() => Interlocked.Increment(ref _time);          // own event or send
    public long Receive(long remote)                                  // when a message arrives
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
            _ => Order.Concurrent                                     // neither is bigger in every position
        };
    }
}
```

> **Boundary check:** call `Receive` **before** you process a message. If not, your own events can get numbers lower than the events that caused them. Also, a vector clock with one entry per node grows with every participant. Use one entry per replica, never per user or device.

### Production guardrails

"Which of these would have saved that week?" asks Meera. Amit puts his finger on three of them: the first, the fifth and the ninth. Monday, Wednesday, Friday.

- [ ] No table on a sharded or multi-writer store uses a per-database `IDENTITY` as a global ID.
- [ ] Every Snowflake generator's worker ID is **leased**, not guessed, and the generator stops when it loses the lease.
- [ ] The generator **refuses** to give out IDs when the clock jumps backwards by more than a few milliseconds, and this raises an alert.
- [ ] IDs that the public sees are not in sequence, and permission is still checked on every lookup.
- [ ] Every "only once" job has a **natural idempotency key** enforced by a unique constraint, separate from any lock.
- [ ] Every correctness lock comes with a **fencing token** that the storage checks.
- [ ] Leaders **step down by themselves** before their lease can end, timed with a **monotonic** clock.
- [ ] Nothing measures timeouts, lease ages or durations with `DateTime.UtcNow`.
- [ ] Nothing that users see is ordered by clock times from different servers. The order comes from a sequencer, Snowflake IDs from one ordered stream, or a logical clock.
- [ ] Time sync is watched on every VM (alert when the clock is off), not just assumed.
- [ ] Database locks are never held during calls to other services.

## Back-of-the-envelope

"We've just repaired the IDs," says Meera. "When do I have to pay for this again?"

**How many Snowflake IDs can we make?**
- Per worker: 4,096 per millisecond = **4.1 million per second**.
- With all 1,024 workers: about **4.2 billion per second**.
- PulseStream's peak write rate for posts, comments, likes and chat, at 100M DAU (daily active users), is roughly 2 million IDs per second. We use about 0.05% of the maximum possible. The real limit is the rate of one worker for one very busy stream, and 4 million a second is enough.

**When does the epoch run out?**
- 2^41 milliseconds = 2,199,023,255,552 ms ≈ **69.7 years**.
- PulseStream counts from its launch day, not 1970. So this problem belongs to the engineers of the 2090s.

**What does ID size cost?**
- 10 billion comment rows. Each ID appears in the primary key, in a foreign key in replies, and in two secondary indexes: about 4 copies.
- 8-byte IDs: 10 × 10^9 × 4 × 8 bytes = **320 GB**.
- 16-byte IDs: **640 GB**. That is an extra 320 GB of storage, memory for busy index pages, and backup size, only because of the type of ID.

**How fast do clocks drift apart?**
- 20 parts per million × 86,400 seconds = **1.7 seconds per day** on a server whose time sync has failed without any warning. After a week, it is 12 seconds. That is exactly Wednesday's scheduler.

**What does consensus cost per write?**
- Inside one region (three availability zones): a round trip to a majority takes roughly 1 to 2 ms.
- Across three regions on different continents: the round trip to the nearest other region is often **50 to 150 ms**. That is why strongly consistent writes across the world are expensive (more in [Chapter 11](#sd-multi-region)).

> **Boundary check:** "about 4 copies" is too low on Azure SQL. A table's clustered index key (the key that sets the row order) is copied into **every** nonclustered (extra) index, to find the row. So a wide clustered key is paid once for each index, not once for each table.

> **Mini-challenge:** Priya's live chat reaches 50,000 messages a second through one stream's sequencer. Can one Snowflake worker keep up, and what really limits the sequencer?

<details><summary>Answer</summary>

Easily: one worker makes about 4.1 million IDs a second. The limit is the other work the sequencer does for each message: saving it in order and sending it to everyone (fan-out). Write in batches every few milliseconds. Split the work by stream, so that no sequencer handles two very busy streams.

</details>

## Production war stories

A clock, a lock and an order number: each of them looked harmless.

> [!CAUTION]
> A restored or restarted server can have a wrong clock. An ID generator that trusts it can create IDs in the wrong order.

> **Production war story: the restored VM that travelled back in time.** A chat-server VM was restored from a snapshot after a disk fault. For the first minute, before NTP corrected it, its clock was 11 minutes in the past. Its Snowflake generator did not compare with a saved last time, because the process was brand new. It gave out IDs that sorted **11 minutes earlier** than messages already in the feed. So new messages appeared far back in the past. Fix: generators do not start until the clock is checked and healthy. Worker slots are leased new, with a recorded "minimum timestamp".

> **Production war story: the lock that lasted longer than its owner.**
>
> - A cache rebuild worker took a 30-second Redis lock.
> - It then had a 45-second garbage-collection pause while loading Priya's 40 million follower IDs into memory.
> - A second worker took the expired lock and also started to rebuild.
> - The first woke up and **released the lock**. It used a plain `DEL`, not "delete if the token is mine". So it released the second worker's lock, and a third worker started.
> - The result was three rebuilds, a jump in Redis memory and a slow evening.
>
> Fix: check the token on release (as in the code above). Read the follower list in small parts and not all at once. Treat the rebuild as an efficiency lock that is safe to run twice.

> **Production war story: the order numbers that gave away sales.** PulseStream's first order numbers were in sequence. A sneaker reselling forum noticed. They placed one small order at the start and one at the end, and posted live estimates of how many pairs each Drop sold, minute by minute. A bot also tried `/orders/1` and upwards. Permission checks held, so no customer data leaked. But the business data did. Fix: random public order codes. The Snowflake ID is kept internal.

## Interview corner

Say your answer first, then read the one given. A small story makes it stronger: for example, the worker that fell asleep and still believed that it was the boss.

**Q: Why not just use UUIDv4 for everything?**
A: It is unique without any coordination. But it is 16 bytes and random. So new rows go to scattered places in B-tree indexes, and every index and foreign key is twice as big. For busy tables, prefer IDs in time order (Snowflake, UUIDv7, ULID). More in the [Tier 1 bank](#sd-interview-tier1).

**Q: Your Snowflake server's clock jumps back 2 seconds. What happens?**
A: If it just uses the new time, it can give out IDs it already gave out. A correct generator compares with the last time it used. For a jump of a few milliseconds, it waits. For anything bigger, it refuses to give out IDs and sends an alert, and the load balancer sends traffic to other generators. To cover restarts, save the last time, or lease a new worker ID after a restart.

**Q: Is a Redis lock safe for charging a card?**
A: Not on its own. A paused process can still act after its lease has ended, and a Redis failover can lose a lock. For correct results, make the charge idempotent (an idempotency key at the payment provider plus a unique constraint). If you do use a lock, use fencing tokens that the storage checks. Redis locks are fine for saving work. See the [Tier 2 bank](#sd-interview-tier2).

**Q: Why do Raft clusters have 3 or 5 nodes, not 4?**
A: A majority of 4 is 3. So 4 nodes still survive only 1 failure, the same as 3, but with more delay and cost. With 5 you survive 2.

**Q: How do you order chat messages correctly across 40 servers?**
A: Not by server times. Send each conversation to one sequencer (by partition key), which gives each message a number in that conversation. Use `parentId` for replies. Logical clocks help when there is no single sequencer. The [Tier 3 bank](#sd-interview-tier3) goes deeper, and [Case study 4](#sd-case-chat) builds the whole chat system.

## Check your understanding

1. Why did sixteen shards make duplicate comment IDs, and what is the lasting fix?

<details><summary>Answer</summary>

Each shard's `IDENTITY` column counted from 1 on its own. Use IDs that are unique without coordination at write time: Snowflake-style 64-bit IDs with leased worker IDs, or UUIDv7.

</details>

2. A lease-based lock worked correctly, but two workers wrote. How?

<details><summary>Answer</summary>

The first worker paused (GC, VM move) for longer than its lease. The second took the lock. Then the first woke up and wrote anyway. A lease proves you held the lock when you checked, not when your write arrives. Fencing tokens or idempotency solve this.

</details>

3. Why do consensus clusters have three or five nodes?

<details><summary>Answer</summary>

To survive f failures you need 2f + 1 nodes. Four nodes survive one failure, the same as three, with more cost and delay.

</details>

4. Which clock should measure "has my lease expired?", and why?

<details><summary>Answer</summary>

The monotonic clock (`Stopwatch`). The wall clock can jump forwards or backwards when NTP corrects it. That is exactly how Wednesday's scheduler judged a heartbeat wrongly.

</details>

5. Lamport timestamps say event X has 3 and event Y has 5. Did X happen before Y?

<details><summary>Answer</summary>

Not always. If X caused Y, then X's timestamp is smaller. But a smaller timestamp does not prove that one caused the other. Vector clocks can tell "before" from "concurrent".

</details>

6. Which single database rule would have prevented Wednesday's double payout, whatever the schedulers did?

<details><summary>Answer</summary>

A unique constraint on `(CreatorId, PayoutWeek)` in the payout ledger. The second payment fails with a duplicate key error, however many leaders there are.

</details>

## Key takeaways

- **One counter, one leader, one clock** are true only on a single server. At large scale, design for many of each.
- **IDs:** Snowflake-style 64-bit IDs for busy internal tables, UUIDv7 or ULID for IDs made by clients, random codes for anything public.
- **Locks are leases**, and leases cannot protect against paused processes. For correct results, use **fencing tokens** or, better, make the action **idempotent**.
- **Split brain** comes from nodes that decide on their own who leads. Use one referee or a majority, epochs, and stepping down by itself.
- **Consensus** (Raft, Paxos) gives agreement even with failures, using 2f + 1 nodes. Use systems that have it. Do not build it.
- **Wall clocks can be wrong.** Use monotonic clocks to measure how long, and sequencers or logical clocks for order.

## Next steps

- [Chapter 10 · Blobs, search and data pipelines](#sd-data-pipelines)
- [Chapter 7 · CAP, PACELC and consistency models](#sd-consistency)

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
- Microsoft Learn:
  "Lease Blob" (Azure Storage REST API) and "Leader Election pattern" (Azure Architecture Center);
  `sp_getapplock` and `sp_sequence_get_range` (Transact-SQL reference);
  "Optimistic concurrency control" in Azure Cosmos DB;
  "Durable entities" and orchestration instance management in Durable Functions;
  "Message sessions" in Azure Service Bus; Azure Managed Redis overview.
- Microsoft Learn, [Table hints (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql-table): `READPAST` for work queues in a table.
