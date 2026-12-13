---
title: Chapter 4 · Replication, partitioning and sharding
track: System Design
date: 2026-12-01
summary: How PulseStream's single database survived 100K to 5 million users using read replicas, read-your-writes fixes, sharding, consistent hashing and hot-key tricks for a celebrity creator, all on Azure.
---

## In short

When one database can't keep up, you have two tools. **Replication** makes **copies** of the same data, to survive failures and spread out reads. **Partitioning (sharding)** **splits** the data so each machine holds only part of it, which spreads out writes and storage. Replication brings **lag** ("I posted but can't see my post"); sharding brings **hotspots** (one celebrity melting one shard). This chapter shows how both work, how to fix their side effects, and how to build them on Azure.

> **Related tracks:** [Databases in Depth: Ch 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning); [Databases in Depth: Ch 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale).

## The scaling crisis

**Month 12. 180,000 users.** The web tier is stateless and scales beautifully ([Chapter 3](#sd-scaling)). There's just one problem: every instance talks to **one Azure SQL database**.

This week, **Tanvi Reddy** joins PulseStream as its database and data engineer. On her first evening she watches the database dashboard with Sid (Siddharth Nair).

**20:00.** The daily evening peak. Database CPU: 78%.
**20:06.** 94%. The feed query ("latest posts from people I follow") takes 1.8 seconds instead of 40 ms.
**20:09.** 100%. The connection pool fills. Requests start timing out. Upgrading the database to a bigger size last month bought six weeks.

Sid refreshes the query store. The same feed query sits at the top, run 9,000 times in the last minute. "Every one of those," Tanvi says, pointing, "asks a question we answered thirty seconds ago."

"We can't keep buying a bigger database," Tanvi says. "Ninety percent of these queries are **reads**. Let's give the reads their own copies."

### Fix 1: read replicas, and a new kind of bug

Two days later, the feed reads go to **read replicas**. CPU on the primary drops to 35%. Everyone celebrates.

Then the support tickets start.

> "I posted a comment and it disappeared!!"
> "I deleted my video but it's still on my profile."
> "I followed Anushka and the button switched back to Follow."

**Kunal** in Pune posts a comment, then refreshes. It's gone. He posts it again. Now there are two.

Tanvi checks the replica lag graph: normally **under a second**, but during the evening peak it climbs to **6–8 seconds**. Kunal's write went to the primary; his refresh read from a replica that hadn't caught up yet.

"The data isn't lost," Tanvi says. "It's **late**. But to Kunal, late looks exactly like lost."

### Fix 2: sharding, and a celebrity

**Year 2, early. 1.2 million users.** Replicas solved reads. Now **writes** are the wall: likes, comments, follows and views. Every write must go to the one primary. Its log disk is saturated, and no replica can help, because replicas only copy writes, they don't share them.

PulseStream **shards** its engagement data across 8 databases, with the shard chosen by a hash of the creator's ID. Writes spread out nicely across all eight.

**Year 2, summer. 5 million users.** **Anushka Rathore**, now with 6 million followers, goes live for a sneaker Drop.

**18:30.** Shard 6 (the one Anushka's ID hashes to) hits 100% CPU.
**18:31.** The other seven shards sit at 20%.
**18:34.** Comments on Anushka's stream time out. So do comments on the 600,000 *other* creators who happen to share shard 6 with her.

Nikhil? Not yet: the SRE team doesn't exist. Sid pings the founders' group:

> **Sid:** shard 6 is on fire, the rest are bored
> **Ira:** how much of our traffic is Anushka right now?
> **Tanvi:** about **40%**. One creator. One shard.

Ira Deshpande, the CTO, puts it plainly at the post-mortem: "Spreading data evenly isn't the same as spreading **load** evenly. Our users aren't even. Our design has to cope with that."

That's this chapter.

## The core mechanism in plain English

### Why replicate?

**Replication** keeps **copies of the same data** on several machines. You do it for three reasons:

**In plain English:** don't keep your only copy of anything precious on one machine, and don't make every reader queue for that one copy. Replication is the habit of keeping several copies, and the discipline of keeping them in step.

The reasons, more precisely:

1. **Availability:** if one machine dies, another copy can take over.
2. **Read scaling:** many copies can serve many reads at once.
3. **Latency:** put a copy close to your users (a replica in Europe for European users).

Think of a popular recipe book in a cookery school. One copy means a queue, and if someone spills coffee on it, nobody cooks today. Ten photocopies mean ten students can read at once. But when the head chef **changes** a recipe, every photocopy is out of date until someone updates it. That update delay is the whole story of replication. Where the analogy breaks: photocopies don't help when the queue is for **changing** the recipe. Copies spread reads; they never spread writes, which is why this chapter needs sharding as well.

There are three ways to organise the copies.

### Single-leader replication

One copy is the **leader** (also called primary). **All writes go to the leader.** The other copies are **followers** (replicas, secondaries) that copy the leader's changes and serve reads.

**The everyday analogy:** a restaurant pass. Only the head chef calls orders; the line cooks copy each call onto their own tickets, in the order they heard it. Anyone can read a ticket, but only the head chef can change the order.

How it works, step by step:

1. The app sends a write to the leader.
2. The leader applies the change and appends it to its **replication log** (for SQL Server and Azure SQL, the transaction log).
3. The leader streams the log to every follower.
4. Each follower applies the changes **in the same order**.
5. Reads can go to any follower, or to the leader.

```mermaid
flowchart TB
  APPW["App: writes"] --> L["Leader<br/>accepts all writes"]
  L -.->|"replication log stream"| F1["Follower 1<br/>reads only"]
  L -.->|"replication log stream"| F2["Follower 2<br/>reads only"]
  L -.->|"replication log stream"| F3["Follower 3<br/>in another region"]
  APPR["App: reads"] --> F1
  APPR --> F2
```

It's the default almost everywhere: Azure SQL, PostgreSQL, MySQL and most managed databases work this way. It's simple, and there are never write conflicts, because only one place accepts writes.

**Worked example: Kunal's comment through the log.** At 20:03:11.000 the leader commits Kunal's comment at log position 9001. The zone replica applies it at 20:03:11.004. The feed replica, busy with a heavy query, applies it at 20:03:18. For seven seconds, two honest copies of PulseStream disagree about whether the comment exists. Nothing is broken; that's asynchronous replication working as designed.

> **Boundary check:** single-leader scales **reads**, never writes: every write still lands on one machine. And a replica is a copy, not a backup; a bad `DELETE` replicates faithfully to every follower within seconds.

**Edge cases and exceptions:**

- **Long queries on a replica.** A report running for minutes can conflict with incoming changes; depending on the engine, the replica either cancels the query or delays applying the log, and lag grows. Send heavy reads to a replica sized and configured for them.
- **Big migrations.** An index rebuild or bulk update on the leader is replayed on every follower, often as a lag spike. Run them off-peak and watch the lag graph while they replay.

#### Synchronous, asynchronous or semi-synchronous?

When the leader says "done" to the app, have the followers got the change yet?

| Mode | When the leader replies "done" | Data safety if the leader dies | Write latency | Availability |
|---|---|---|---|---|
| **Synchronous** | After **all** followers confirm | No loss | Slowest: as slow as the slowest follower | One slow or dead follower blocks all writes |
| **Asynchronous** | Immediately, before followers confirm | Recent writes **can be lost** on failover | Fastest | Followers can fall behind without blocking anything |
| **Semi-synchronous** (quorum) | After **at least one** (or a majority) confirms | No loss if a confirmed follower survives | In between | Tolerates some slow followers |

Real systems mix them. Azure SQL keeps its **high-availability** replicas in step for local failover (so a failover within the region doesn't lose committed data), while **geo-replication** to another region is **asynchronous** (fast, but a regional failover can lose the last few seconds). Check the exact guarantees for each Azure SQL tier you use.

In numbers: a synchronous replica in another zone adds about 1–2 ms to every commit. A synchronous replica in a region 30 ms away adds 30 ms, which caps a single serial writer at about 33 commits a second ([Numbers · latency numbers](#sd-numbers/h-latency-numbers-every-engineer-should-know)). That's why synchronous copies stay close and distant copies are asynchronous.

### Multi-leader replication

Several copies accept writes (usually one leader per region). Each leader replicates its writes to the others.

**In plain English:** let each region write locally and swap changes afterwards. Fast and resilient, but sometimes two regions change the same thing, and somebody has to decide who wins.

**The everyday analogy:** two branches of a bank that each keep a copy of the customer ledger and post their changes to each other overnight. If a customer updates her address in Pune in the morning and in London in the afternoon, the overnight post brings two different answers, and the bank needs a rule.

```mermaid
flowchart TB
  subgraph IN["India region"]
    UIN["Users in India"] --> LIN["Leader India"]
  end
  subgraph EU["Europe region"]
    UEU["Users in Europe"] --> LEU["Leader Europe"]
  end
  LIN <-.->|"replicate both ways"| LEU
  LIN --> CR["Conflict resolution<br/>when both change the same row"]
  LEU --> CR
```

**Why:** low-latency writes in every region, and each region keeps working if the link between them breaks. It also fits **offline clients** (a phone editing a draft without signal is a "leader" of its own data).

**The price is conflicts.** If Kunal edits his bio in India while the same account edits it in Europe, both writes succeed locally. When they replicate, which one wins? You need a rule: last-write-wins, merge, or ask the user. [Chapter 11](#sd-multi-region) covers conflict resolution and CRDTs in depth.

**Worked example: last-write-wins loses a bio.** Kunal changes his bio in India at 10:00:00.200 (by India's clock). Someone using the same account in Europe changes it at 10:00:00.100 (by Europe's clock, which runs 300 ms fast). In real time Europe wrote **last**, but its timestamp is earlier, so last-write-wins keeps India's version, and Europe's edit vanishes without an error.

> **Boundary check:** multi-leader only works for data where a conflict rule is **acceptable**. Bios, drafts and likes can merge or lose a write; stock levels and account balances can't. Keep those single-leader.

**Edge cases and exceptions:**

- **Clock skew decides "last".** Last-write-wins trusts timestamps from different machines. Use logical versions, or accept that some writes will be silently dropped.
- **Deletes come back.** A delete in one region and an update in the other can resurrect the row. Replicate deletes as tombstones and keep them long enough to reach everyone.

### Leaderless replication

**Any** copy accepts reads and writes. This is the **Dynamo** style, used by Cassandra and similar systems.

**The everyday analogy:** asking three friends who watched the match for the score. If you insist on two answers, and at least two of them saw the latest goal, one of your two is bound to know it; take the newest.

1. The client (or a coordinator) sends each write to **all N** replicas, and waits for **W** of them to confirm.
2. Reads ask **R** replicas and take the newest version.
3. If **R + W > N**, at least one replica in every read has the latest write. That's a **quorum** (more in [Chapter 7](#sd-consistency)).
4. Replicas that missed a write catch up through **read repair** (fixing stale copies found during reads), **hinted handoff** (a neighbour holds the write until the missing replica returns) and **anti-entropy** (a background process that compares and syncs).

```mermaid
flowchart TB
  C["Client<br/>N = 3, W = 2, R = 2"]
  C -->|"write"| A["Replica A"]
  C -->|"write"| B["Replica B"]
  C -.->|"write, missed while down"| X["Replica C"]
  A -->|"ack"| C
  B -->|"ack"| C
  RD["Later read<br/>asks any 2"] --> B
  RD --> X
  X -.->|"stale value found"| REP["Read repair<br/>C is updated"]
```

**Why:** no single leader to fail, and writes keep working even if some replicas are down. **The price:** tuning N, R and W, handling concurrent writes to the same key, and accepting that "consistent" depends on your quorum settings.

**Worked example: when the sums don't add up.** With N = 3, W = 1 and R = 1 (fast, tempting), Kunal's like lands on replica A only. His next read asks replica C, which hasn't heard. R + W = 2, not more than 3, so the read and the write can miss each other entirely. Move to W = 2, R = 2 and every read set overlaps every write set in at least one replica ([Ch 7 · Quorums: N, R and W](#sd-consistency/h-quorums-n-r-and-w)).

> **Boundary check:** R + W > N makes the latest write **reachable**, not linearisable: concurrent writes, sloppy quorums during failures and in-flight repairs can still return surprising results. It's a probability-shaped promise, not a transaction.

### Replication lag: three anomalies and how to fix them

With asynchronous replicas, followers are always **slightly behind**. Usually by milliseconds, sometimes by seconds. That creates three classic anomalies.

**The everyday analogy:** newspaper editions. The morning edition is accurate as of when it was printed, and it can't know about the afternoon's news. A replica is always some edition behind; the anomalies below are what happens when a reader picks up an older edition than the one they've already read.

#### 1. Read-your-writes: "I posted but can't see my post"

That's Kunal's bug. He writes to the leader, then reads from a follower that hasn't caught up.

**Fix options**, from simplest to most precise:

1. **Read your own data from the leader.** Your profile, your posts, your settings: always read from the leader. Other people's data can come from replicas.
2. **Read from the leader for a short time after a write.** After Kunal writes, set a marker ("wrote at 20:03:11"). For the next N seconds (a bit more than your typical lag), his reads go to the leader.
3. **Version tokens.** After a write, the leader returns a **position** in its log (an LSN, or in Cosmos DB a **session token**). The client sends it on later reads. A replica only answers if it has caught up to that position; otherwise the read waits briefly or goes to the leader.
4. **Show the write in the UI immediately.** The app adds Kunal's comment to the screen from its own memory ("optimistic UI") while the server catches up. This fixes how it **looks**, but must be combined with one of the above for correctness.

```mermaid
sequenceDiagram
  participant K as Kunal app
  participant API as API
  participant L as Leader
  participant F as Follower
  K->>API: Post comment
  API->>L: INSERT comment
  L-->>API: OK, log position 9001
  API-->>K: 201 Created, token 9001
  K->>API: Refresh comments, token 9001
  API->>F: Have you applied position 9001?
  F-->>API: Only up to 8990
  API->>L: Read from the leader instead
  L-->>API: Comments including Kunal's
  API-->>K: Comment is there
```

#### 2. Monotonic reads: time going backwards

Kunal refreshes and sees 120 likes. He refreshes again and sees 117. His first read hit a fresh replica, his second a stale one. Data appears to go **backwards in time**.

**Fix:** make each user read from the **same replica** every time (for example, choose the replica by hashing the user ID). If that replica fails, switch, accepting a possible one-off jump.

#### 3. Consistent prefix reads: answers before questions

On a partitioned system, Kunal sees a reply ("Yes, restocking Friday!") **before** the question it answers ("Will these come back?"), because the two writes went through different partitions with different lag.

**Fix:** keep **causally related writes in the same partition** (all comments of one thread share a partition key), or attach the "depends on" message ID and hold back a reply until its parent is visible.

> **Aha!** Replication lag isn't a bug you remove. It's a **property you design around**. The question for every screen is: "does this user need to see their own latest write, or is a second-old view fine?" The feed of other people's posts can be a few seconds stale. Your own comment must never vanish.

> **Boundary check:** every fix here costs something. Reading from the leader puts load back on the machine you were trying to protect; session tokens make some reads wait; sticky replicas break when that replica fails. Apply them per screen, only where the user would notice.

**Edge cases and exceptions:**

- **Two devices.** Kunal posts from his phone and refreshes on his laptop. A per-session token won't follow him; a per-user marker in a shared cache (like the code below) will.
- **A cache re-creates lag.** If the API caches comments for 30 seconds, read-your-writes from the leader is undone one layer up. Invalidate or bypass the cache for the writer.
- **Lag spikes outlast the window.** A fix that routes to the leader for 5 seconds fails when evening lag hits 8.

> **Mini-challenge:** Sid ships read-your-writes with a 5-second window, because "lag is under a second". At 20:05 the evening lag is 7 seconds. Kunal posts a comment at 20:05:00 and refreshes at 20:05:03 and again at 20:05:06. What does he see each time?

<details><summary>Answer</summary>

At 20:05:03 he's inside the window, so his read goes to the leader and the comment is there. At 20:05:06 the window has closed, his read goes to a replica that's only up to 20:04:59, and the comment **disappears**. Then at about 20:05:07 it comes back. Worse than no fix: now it flickers. The window must cover the **worst** realistic lag (the code below uses 15 seconds), or use log-position tokens that don't depend on guessing.

</details>

### Failover and split brain, in brief

When the leader dies, single-leader systems must **fail over**:

**The everyday analogy:** a cricket captain goes off injured, and the vice-captain takes over. Fine, unless the captain was only fetching a drink and walks back on still setting fields: now the team has two captains. Fencing is the umpire who accepts orders only from the armband with the highest number.

1. **Detect** that the leader is gone (usually: missed heartbeats for some seconds).
2. **Choose** a new leader (the most up-to-date follower, chosen by a consensus process or a control plane).
3. **Reconfigure** clients to send writes to the new leader.

What can go wrong:

- **Lost writes:** with async replication, the new leader may be missing the old leader's last writes.
- **Split brain:** the old leader wasn't dead, just cut off. Now **two** leaders accept writes. The standard defence is **fencing**: every leader gets an increasing epoch number, and storage rejects writes from older epochs ([Chapter 9](#sd-coordination)).
- **Flapping:** a failover triggered by a short network blip, then another one back.

On managed Azure databases the platform handles detection and election for you. Your job is to **understand what it guarantees** (how much data a geo-failover can lose, how long it takes) and to make your app **reconnect gracefully**.

> **Boundary check:** automatic failover trades **availability** for **possible data loss**: with asynchronous replication, the faster you promote, the more unreplicated writes you abandon. Decide that trade-off per database, in advance ([Ch 11 · RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything)).

### Partitioning: vertical vs horizontal

Replication copies data. **Partitioning splits it.**

**The everyday analogy:** a library that runs out of room. It can move whole subjects to other floors (vertical: by feature), or split the fiction shelves A–M on one floor and N–Z on another (horizontal: by row). The second scales further, but a reader wanting "every novel set in Pune" now visits both floors.

**Vertical partitioning** splits by **columns or features**:
- Move the big `video_description` and `transcript` columns into a separate table, so the hot `posts` table stays small.
- Move whole features to their own databases: users in one, payments in another, engagement in a third. (This is also what "database per service" does in [Services, Chapter 3](#services-data).)

**Horizontal partitioning (sharding)** splits by **rows**: rows 1 to a million on shard A, the next million on shard B. Each shard has the **same schema** but different rows.

| | Vertical partitioning | Horizontal partitioning (sharding) |
|---|---|---|
| **Splits by** | Columns or features | Rows |
| **Helps with** | Wide tables; separating workloads; independent teams | Too many writes or too much data for one machine |
| **Limit** | Each feature still lives on one machine | Cross-shard queries and transactions get hard |
| **PulseStream example** | Payments in its own database | Engagement data split across 8, then 16 shards |

> **Boundary check:** vertical partitioning buys time, not scale: each feature still lives on one machine, and a feature that outgrows it needs sharding anyway. Do it first because it's cheap, but don't mistake it for the destination.

### Choosing a shard key

The **shard key** decides which shard each row lives on. It's the most important and the hardest-to-change decision in this chapter.

**In plain English:** the shard key is the label that decides which machine each row lives on. Choose it well and load spreads by itself; choose it badly and you'll spend a year moving data.

**The everyday analogy:** assigning exam halls by the first letter of the surname. In a class where a third of students are called Sharma, Shah or Singh, hall "S" overflows while hall "Q" sits empty. Assigning by roll number spreads them evenly, until the invigilator wants "all the Sharmas" in one place.

| Strategy | How it works | Good at | Bad at |
|---|---|---|---|
| **Range** | Keys in order: user IDs 1–1M on shard A, 1M–2M on B | Range scans ("all orders in March") | Hotspots on the newest range: if the key is a time or a growing ID, **all new writes hit the last shard** |
| **Hash** | `hash(key)` decides the shard | Spreading load evenly | Range queries (now scattered); resharding (see consistent hashing) |
| **Directory / lookup** | A lookup table: "creator 42 → shard 6" | Flexibility: move one tenant or creator anywhere | The directory is a dependency that must be fast and highly available |
| **Geo** | By region: Indian users' data in India | Latency and data residency laws | Uneven regions; users who move or travel |

**Rules for a good shard key:**

1. **High cardinality:** many distinct values (user ID, yes; country, no).
2. **Even spread of load,** not just of data.
3. **Present in most queries,** so a query can go to **one** shard instead of all of them.
4. **Stable:** a row should never need to change its shard key.

**Worked example: Tanvi scores the candidates for engagement data.**

| Candidate | Cardinality | Load spread | In most queries? | Stable? | Verdict |
|---|---|---|---|---|---|
| `country` | ~150 values | Terrible: India dominates | Rarely | Users move | No |
| `created_at` (range) | High | All new writes hit one shard | For time ranges only | Yes | No |
| `creatorId` (hash) | Millions | Even, **except** celebrities | Yes: "comments on this creator's posts" | Yes | Yes, plus hot-key handling |
| `commentId` (hash) | Billions | Perfect | No: every "comments on post X" read scatters | Yes | No |

`creatorId` wins on three of four rules and fails on load for a handful of keys. That's the deal PulseStream took, and the next section is the bill.

> **Boundary check:** no key is good for every query. A key that serves the hot path makes some other query (admin search, analytics) scatter across every shard. Choose for the hot path and send the rest to a copy built for it: an index, a search service or an analytics store.

> **Mini-challenge:** an intern proposes sharding direct messages by `senderId`, "because senders are high-cardinality and stable". Kunal opens a conversation with a friend. Which rule does the key break, and what would you use?

<details><summary>Answer</summary>

"Present in most queries." Opening a conversation reads messages **both** people sent, so with `senderId` it touches two shards, and the inbox touches many. Shard by **conversation ID** instead: every message in a thread lives together, reads hit one shard, and ordering within the thread stays simple.

</details>

### Hotspots and the celebrity problem

Hashing spreads **keys** evenly. It does nothing about **heavy keys**. Anushka is one key that carries 40% of the load, and no hash function can split one key across shards.

**The everyday analogy:** a book signing with one queue per author. Spreading authors evenly across tables doesn't help when one of them is a film star: her queue is out of the door while the others chat. You don't fix it by reshuffling tables; you give her a different system (wristbands, timed slots, more signing desks).

Ways to fix it, from simplest to most involved:

1. **Cache the hot reads.** Most celebrity load is **reads** (viewers loading her posts and comments). Put them in Redis or at the CDN edge ([Chapter 6](#sd-caching)). Reads stop touching the shard.
2. **Split (salt) the hot key.** Instead of one key `anushka`, use `anushka#0` to `anushka#15`. Writes go to a random sub-key, spreading across up to 16 shards. Reads gather from all 16 and merge. You only salt the **known-hot** keys, because reads get more expensive.
3. **Shard the counter writes, aggregate later.** The like counter is the worst offender: millions of `+1` on one row. Keep **N sub-counters** (`likes:post123:0` to `:31`); each like increments a random one; a reader (or a background job every few seconds) sums them.
4. **Give the hot key its own home.** A directory-based route can send `anushka` to a **dedicated, bigger shard**, isolating her from the 600,000 creators who used to share shard 6.
5. **Detect it early.** Track load **per partition key**, not just per shard, and alert when any single key passes a share of total traffic.

```text
Before                         After salting the hot key
shard 6: anushka  ========     shard 1: anushka#0  =
         others   =            shard 2: anushka#1  =
shard 1..5,7,8:   =            ...
                               shard 8: anushka#15 =
                               reads: fan out to 16
                               sub-keys, then merge
```

> **Watch out!** Salting makes **writes** cheap and **reads** expensive (16 lookups instead of 1). Do it only for keys you **know** are hot, and decide salting per key with a small "hot keys" table, so ordinary creators keep their fast single-shard reads.

**Edge cases and exceptions:**

- **Hot keys appear without warning.** An unknown creator's video goes viral at 2 a.m. A registry maintained by hand misses it. Detect per-key load continuously and turn on salting automatically above a threshold.
- **Salting is hard to undo.** Once a key is spread over 16 sub-keys, its data lives in 16 places. Keep reading all 16 until a background job folds them back, or leave a salted key salted.

### Consistent hashing, step by step

Why not just `shard = hash(key) % N`? Because when **N changes**, almost **every key moves**. Going from 8 to 9 shards with `% N` moves about **8 out of 9 keys**. Every cache misses at once, and you're copying nearly the whole dataset.

**Consistent hashing** moves only about **1/N** of the keys when a node joins or leaves.

**The everyday analogy:** a round table where every guest sits in the next free chair clockwise from their name card. Add a chair, and only the guests between it and the previous chair move. Remove a chair, and only its guest moves on.

**The idea: a ring.** Imagine the full range of hash values (say 0 to 2⁶⁴ − 1) bent into a circle.

1. **Place the nodes** on the ring by hashing their names: `hash("shard-A")`, `hash("shard-B")`…
2. **Place a key** on the ring by hashing it: `hash("creator:42")`.
3. **Walk clockwise** from the key until you meet the first node. That node owns the key.
4. **Wrap around:** if you pass the top of the ring, continue from zero.

```mermaid
flowchart TB
  A["Node A<br/>position 10"] -->|"clockwise"| B["Node B<br/>position 40"]
  B -->|"clockwise"| C["Node C<br/>position 70"]
  C -->|"clockwise, wraps past 100"| A
  K1["Key creator:42<br/>hashes to 25"] -.->|"next node clockwise"| B
  K2["Key creator:7<br/>hashes to 55"] -.->|"next node clockwise"| C
  K3["Key creator:99<br/>hashes to 85"] -.->|"wraps around"| A
```

**Adding a node.** Node D lands at position 55. Only the keys between 40 and 55 (previously owned by C) move to D. Everything else stays put. With N nodes, adding one moves roughly **1/(N+1)** of the keys.

**Removing a node.** If B leaves, only B's keys move, to the next node clockwise (C).

**Lookup algorithm in code terms:** keep node positions in a **sorted array**; binary-search for the first position ≥ the key's hash; if none, take the first position (wrap around). That's O(log V), where V is the number of points on the ring.

**Worked example: PulseStream's cache grows from 8 to 9 nodes.** With `% N`, about 8 in 9 keys (89%) change node, so the hit rate collapses for minutes. With a ring of 160 virtual nodes per server, about 1 in 9 keys (11%) move, all of them **to** the new node; the other eight keep every key they had.

> **Boundary check:** consistent hashing minimises **movement**; it doesn't balance **load**. A hot key is still one key on one node, and every client must hold the same ring, or two clients will send the same key to different nodes.

#### Virtual nodes: why each node appears many times

With only one point per node, the gaps on the ring are random, so one node might own 45% of the ring and another 10%. And when a node leaves, **all** its load lands on **one** neighbour.

**Virtual nodes** fix both: each physical node is placed at **many** points (say 100–200), using `hash("shard-A#vn0")`, `hash("shard-A#vn1")`…

- **Even spread:** with many small slices, each node's total share averages out.
- **Smooth rebalancing:** when a node leaves, its many slices are taken over by **many** different neighbours, not one.
- **Different sizes:** a node with twice the capacity gets twice as many virtual nodes.

#### Rendezvous hashing: the alternative without a ring

**Rendezvous (highest random weight) hashing:** for each key, compute `score = hash(node + key)` for **every** node, and pick the node with the highest score.

- **Pros:** very simple, no ring to maintain, minimal movement when nodes change (only the departed node's keys move), and easy to get the "top 3" nodes for replicas.
- **Cons:** each lookup costs O(N) hash computations, which is fine for tens of nodes and expensive for thousands.

(Google's **jump consistent hash** is another option: tiny and fast, but only for numbered buckets that are added or removed at the end.)

### Rebalancing strategies

**The everyday analogy:** moving house. Repacking every item into new boxes (`% N`) takes weeks. Packing into many small labelled boxes from the start (fixed partitions) means moving is just carrying boxes into new rooms and updating the list of which box is where.

| Strategy | How it works | Used by |
|---|---|---|
| **Hash mod N** | `hash(key) % N` | Nothing that ever changes N. Avoid. |
| **Fixed number of partitions** | Create far more partitions than nodes (say 1,024 partitions on 8 nodes). Move **whole partitions** when nodes change; keys never change partition | Kafka partitions, Elasticsearch shards, Azure AI Search, Cosmos DB's logical-to-physical mapping in spirit |
| **Dynamic splitting** | A partition that grows too big or too hot **splits in two**; small ones can merge | HBase, Bigtable, Cosmos DB physical partition splits |
| **Proportional to nodes** | Each node owns a fixed number of ranges (virtual nodes); new nodes take ranges from existing ones | Cassandra, Dynamo-style systems |

> **Aha!** "Fixed number of partitions" is the most practical choice for most teams. PulseStream picked **1,024 logical shards** mapped onto 8 physical databases. Moving to 16 databases meant moving whole logical shards with a directory change, not rehashing a single key.

**Worked example: 8 to 16 databases.** Each of the 8 databases holds 128 of the 1,024 logical shards. To reach 16, move 64 from each to a new database: 512 moves, each a copy, a catch-up and a one-row directory change. Tanvi moves 20 a night, off-peak, and finishes in under a month without a single key being rehashed.

> **Boundary check:** you can't split finer than your logical shard count. With 1,024 logical shards, 1,024 machines is the ceiling, and one hot logical shard can't be split without a key change. Pick a number generously above any machine count you can imagine.

### Cross-shard queries and transactions

Once data is split, some questions span shards.

**The everyday analogy:** a question for a company with 16 branch offices. "How many customers does the Pune office have?" is one phone call. "Which customers bought sneakers anywhere this week?" is sixteen calls, and you can't answer until the slowest office calls back.

- **Scatter-gather:** send the query to every shard, merge the results. Works, but the slowest shard decides your latency, and N shards means N times the work. Fine for rare admin queries, bad on the hot path.
- **Local vs global secondary indexes:**
  - A **local index** lives on each shard and only indexes that shard's rows. Querying by a non-shard-key field still means scatter-gather.
  - A **global index** is itself partitioned **by the indexed field** (for example, "posts by hashtag", sharded by hashtag). Reads go to one place; writes must update the index on another shard, usually asynchronously.
- **Denormalise:** store the data the way it's read. The feed is precomputed per user ([Case study 3](#sd-case-news-feed)), so reading it never needs a cross-shard join.
- **Cross-shard transactions:** avoid them on the hot path. Two-phase commit across shards is slow and fragile. Prefer designs where one business operation touches **one shard**, and use **sagas** for the rare multi-shard workflow ([Services, Chapter 5](#services-resilience)).

**Worked example: the tail of a scatter.** Each shard answers within 50 ms 99% of the time. A hashtag query fans out to all 16 shards and waits for every one. The chance that at least one is slower than 50 ms is 1 − 0.99¹⁶ ≈ **15%**. The shard's p99 has become the query's p85, purely through fan-out.

> **Boundary check:** scatter-gather gets worse as you add shards, the exact opposite of what sharding is for. If a query must scatter on the hot path, the data model is telling you to build another index or a precomputed view.

### Resharding without downtime

Sooner or later you change the sharding: more shards, a different key, or moving a hot tenant. Two main approaches:

**The everyday analogy:** moving a shop to new premises without closing. Copy the stock across, forward every new delivery to both addresses, and when the new shop is fully stocked, close the doors for five minutes, swap the sign and reopen.

**A. Double writes, then switch reads**
1. Deploy code that writes to **both** the old and new layout.
2. Backfill old data into the new layout.
3. Compare old and new (counts, checksums, sampled rows).
4. Switch reads to the new layout.
5. Stop writing to the old layout; delete it later.

Risk: the two writes can disagree (one fails, one succeeds), so the comparison step is essential.

**B. Backfill plus change capture, then cut over (usually safer)**
1. Copy a **snapshot** of the data into the new layout.
2. Stream **every change since the snapshot** (change data capture, or the change feed) into the new layout.
3. When the new layout is only seconds behind, briefly **pause writes** for the moving keys (or the moving tenant).
4. Let the stream drain to zero lag, flip the **directory** to the new location, resume writes.
5. Keep the old copy read-only for a while as a fallback.

```mermaid
flowchart TB
  S1["1 · Snapshot copy<br/>old shard to new shard"] --> S2["2 · Stream changes<br/>change data capture"]
  S2 --> S3{"Lag below<br/>a few seconds?"}
  S3 -->|"no"| S2
  S3 -->|"yes"| S4["3 · Pause writes<br/>for the moving keys only"]
  S4 --> S5["4 · Drain to zero lag<br/>verify counts and checksums"]
  S5 --> S6["5 · Flip the directory<br/>resume writes"]
  S6 --> S7["6 · Old copy read-only<br/>delete after a safe period"]
```

The **directory** (shard map) is what makes this possible: routing is a lookup, so moving data is just "copy, catch up, flip one entry".

**Worked example: moving Anushka to her own shard.** Her comments and likes (about 300 GB, illustrative) are snapshotted to the new shard overnight. Change capture streams new writes, and lag falls to a few seconds by 10:00. At 10:02, writes for `creatorId = anushka` pause; the stream drains in 4 seconds; counts and checksums match; the directory flips; writes resume. Her viewers see a 4-second blip on new comments. The 600,000 other creators who shared shard 6 with her see nothing.

> **Boundary check:** the cutover pause is per key, but it's still a pause. Do it when the key is quiet (never during her live stream), and rehearse the rollback: flipping the directory back must be as easy as flipping it forward.

**Edge cases and exceptions:**

- **Writers that skip the directory.** A batch job with a hard-coded connection string keeps writing to the old shard after the flip. Inventory every writer before you move anything.
- **Cached routes.** Clients that cache the shard map write to the old location until their cache expires. Validate ownership at connection time (the `ConnectionOptions.Validate` option below does exactly this).

> **Mini-challenge:** Sid proposes resharding engagement data with double writes, because "it's simpler". The new layout's database times out on 0.1% of writes during the first evening peak. What has happened to the data, and why does Tanvi prefer change capture?

<details><summary>Answer</summary>

0.1% of writes succeeded in the old layout and failed in the new one, so the two now **disagree**, and nothing says which rows. Only a full comparison finds them. With change capture, the old layout stays the single source of truth; the new one replays its log, so a timeout just means "retry from the last position", and the copies converge by construction.

</details>

## Trade-offs and alternatives

### Replication topologies

| | Single-leader | Multi-leader | Leaderless |
|---|---|---|---|
| **Why** | Simple, no write conflicts | Local writes in every region; offline clients | No leader to fail; tunable consistency |
| **When to use** | Almost always, as the default | Multi-region active-active writes; collaborative or offline apps | Very high write availability; key-value workloads at large scale |
| **When NOT to use** | When writes must be accepted in several regions during a partition | When you can't define a conflict rule for every write | When you need multi-row transactions or strong consistency by default |
| **Advantages** | Easy reasoning; mature tooling; reads scale out | Low write latency everywhere; survives region splits | High availability; no failover step |
| **Disadvantages** | All writes on one machine; failover takes time | Conflicts; complex debugging | Quorum tuning; concurrent writes; read repair costs |
| **Hidden costs** | Replica lag handling in every screen; failover drills | Conflict-resolution code and data clean-up | Operational complexity; anti-entropy load |

### Synchronous vs asynchronous replication

| | Synchronous | Asynchronous | Semi-synchronous |
|---|---|---|---|
| **When to use** | Money, orders, anything you can't lose; within one region | Read replicas; cross-region copies | Most production primaries with local HA |
| **When NOT to use** | Across far-away regions (every write pays the round trip) | When losing the last seconds of writes on failover is unacceptable | When every follower is far away |
| **Hidden cost** | A slow follower slows every write | Lag handling everywhere; possible data loss on failover | Complexity in deciding who counts towards the quorum |

### Shard key strategies

| | Range | Hash | Directory | Geo |
|---|---|---|---|---|
| **Why** | Ordered scans | Even spread | Full control per key | Latency and residency |
| **When to use** | Time-series reads; ordered IDs with a non-monotonic prefix | Most user or creator data | Multi-tenant SaaS; moving hot tenants | Data residency laws; regional apps |
| **When NOT** | Keys that always grow (timestamps, sequences) | Range queries on the key | When you can't run a highly available directory | Mobile users who travel; uneven regions |
| **Hidden costs** | Rebalancing hot ranges | Scatter-gather for ranges; resharding | The directory becomes critical infrastructure | Cross-region queries; uneven costs |

### Hot-key fixes

| Fix | Why / when | When NOT | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|
| **Cache hot reads** | Read-heavy hotspots | Write-heavy hotspots | Cheapest, fastest win | Staleness | Stampede protection ([Chapter 6](#sd-caching)) |
| **Salt the key** | One key has too many writes | Keys that are read far more than written | Spreads writes across shards | Reads fan out to all sub-keys | A "hot keys" registry and the logic to use it |
| **Sharded counters** | Counters (likes, views) | Values that must be exact on every read | Turns 1 hot row into N cool rows | Reads are sums; slight delay if aggregated | Periodic aggregation jobs |
| **Dedicated shard** | One giant tenant or creator | Thousands of hot keys | Isolates the noisy neighbour | Needs directory routing | A bigger, more expensive shard for one customer |

### Consistent hashing vs the alternatives

| | Hash mod N | Consistent hashing (vnodes) | Rendezvous hashing | Fixed partitions + directory |
|---|---|---|---|---|
| **Keys moved when a node is added** | Almost all | About 1/N | About 1/N | Only the partitions you choose to move |
| **Lookup cost** | O(1) | O(log V) | O(N) | O(1) table lookup |
| **Best for** | Fixed-size, never-changing pools | Caches, peer-to-peer stores, client-side routing | Small node sets, replica selection | Databases and most production sharding |
| **Hidden cost** | Mass cache misses and data moves on any change | Tuning the virtual node count; keeping clients' rings in sync | CPU per lookup at large N | Running and caching the directory |

**How to choose:** for a **database**, use a **fixed number of logical partitions** plus a directory. For a **cache cluster** or client-side routing, use **consistent hashing with virtual nodes**. For picking **a few replicas from a small set**, rendezvous hashing is elegant. Never use `% N` for anything that will grow.

> **Mini-challenge:** PulseStream Local stores pop-up events. Most reads are "events near me this weekend" and most writes come from a few hundred organisers. Ishaan wants it live in every region, with writes allowed everywhere. Using the tables above, which replication topology and which shard key would you start with?

<details><summary>Answer</summary>

Single-leader per region's data, not multi-leader: organisers edit their own events, so writes can go to the home region of the event without conflicts, and other regions read replicas. Shard (or partition) by a **geographic cell** of the event's location, so "near me" reads hit one or a few partitions, with care for dense cities that become hot cells. Multi-leader would buy little here and add conflict rules for no gain.

</details>

### Resharding approaches

| | Double writes | Snapshot + change capture + cutover |
|---|---|---|
| **Why** | Simple to reason about | No dual-write inconsistency; precise cutover |
| **When to use** | Small datasets; when you control all writers | Large datasets; moving tenants; changing keys |
| **Disadvantage** | The two writes can diverge | Needs change data capture and a brief per-key write pause |
| **Hidden cost** | Reconciliation jobs | Tooling and rehearsals |

## The Azure blueprint and code

### Azure architecture at a glance

Here's PulseStream's data tier from this chapter in one picture. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  APP["Feed and post services<br/>Container Apps"] --> RT["Read router<br/>read-your-writes for 10 seconds"]
  RT -->|"writes and fresh reads"| PRI["Azure SQL Hyperscale<br/>primary"]
  RT -->|"other reads"| HA["Azure SQL Hyperscale<br/>read replicas"]
  PRI -.->|"async"| GEO["Azure SQL<br/>geo-replica in a failover group"]
  APP --> COS["Cosmos DB<br/>posts and likes, hierarchical partition key"]
  COS --- P1["Physical partition 1"]
  COS --- P2["Physical partition 2"]
  COS --- P3["Physical partition N"]
  APP --> RED["Azure Managed Redis<br/>sharded like counters for celebrities"]
```

### PulseStream's data tier after this chapter

```mermaid
flowchart TB
  APP["Stateless API instances"]
  subgraph CORE["Core data: Azure SQL Hyperscale"]
    P["Primary<br/>all writes"]
    HA["HA replica<br/>local failover"]
    NR["Named replica<br/>feed and profile reads"]
  end
  subgraph ENG["Engagement data: Azure Cosmos DB"]
    CDB["Container comments and likes<br/>partition key: creatorId then postId"]
  end
  APP -->|"writes and read-your-writes"| P
  APP -->|"ApplicationIntent=ReadOnly"| NR
  P -.->|"log stream"| HA
  P -.->|"log stream"| NR
  P -.->|"async geo-replication"| GEO["Geo-secondary<br/>another region"]
  APP -->|"session token"| CDB
  APP --> RD["Azure Managed Redis<br/>hot reads and sharded counters"]
```

### Azure SQL: replicas for reads, failover for safety

| Feature | What it gives you | Use it for |
|---|---|---|
| **High-availability replicas** (Business Critical, Hyperscale) | Local copies for automatic failover; Business Critical and Premium can serve reads from one through read scale-out | Surviving a node failure without data loss |
| **Read scale-out** | Add `ApplicationIntent=ReadOnly` to the connection string and reads go to a readable replica | Cheap offloading of read-only queries |
| **Hyperscale named replicas** | Independent readable replicas with their own size and connection endpoint | Isolating heavy read workloads (feed, analytics) from the primary |
| **Active geo-replication** | Asynchronous readable secondary in another region | Regional disaster recovery; reads near distant users |
| **Failover groups** | A group of databases that fail over together, with stable read-write and read-only listener names | Apps that shouldn't change connection strings on failover |

Two connection strings, one database:

```text
# Shown wrapped; each is ONE line in real config.

# Writes, and reads that must see the user's latest write
Server=tcp:sql-pulse.database.windows.net;
Database=pulse;
Authentication=Active Directory Managed Identity;
Encrypt=True;

# Reads that can be slightly stale
# (another user's feed, public profiles)
Server=tcp:sql-pulse.database.windows.net;
Database=pulse;
Authentication=Active Directory Managed Identity;
Encrypt=True;
ApplicationIntent=ReadOnly;
```

With a failover group, use the listener names instead (`<group>.database.windows.net` for read-write, `<group>.secondary.database.windows.net` for read-only), so a regional failover doesn't need a config change.

Here's what the read-write listener does for you when a region fails:

```mermaid
sequenceDiagram
  participant APP as API instances
  participant L as Read-write listener
  participant P as Primary, region 1
  participant G as Geo-secondary, region 2
  APP->>L: Connect using the group name
  L->>P: Route to the current primary
  P-->>G: Asynchronous geo-replication
  Note over P: Region 1 fails
  Note over G: Failover promotes the geo-secondary
  APP->>L: Reconnect with the same connection string
  L->>G: Route to the new primary
  Note over P,G: Writes that hadn't replicated yet can be lost in a forced failover
```

### C#: read-your-writes routing

The simplest fix that works: after a user writes, route **that user's** reads to the primary for a short window. Shape only.

```csharp
public sealed class ReadRouting(IDistributedCache cache, IOptions<DbOptions> options)
{
    // A bit more than the replica lag you see at peak (Kunal saw 6–8 seconds).
    private static readonly TimeSpan Window = TimeSpan.FromSeconds(15);

    public Task MarkWriteAsync(string userId, CancellationToken ct) =>
        cache.SetStringAsync($"rw:{userId}", "1",
            new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = Window }, ct);

    public async Task<string> ConnectionStringForReadAsync(string userId, CancellationToken ct)
    {
        bool recentWriter = await cache.GetStringAsync($"rw:{userId}", ct) is not null;
        return recentWriter ? options.Value.Primary : options.Value.ReadOnlyReplica;
    }
}

// In the endpoint that posts a comment:
//   await db.InsertCommentAsync(...);            // goes to the primary
//   await routing.MarkWriteAsync(userId, ct);    // this user reads from the primary for 15 s
//
// In the endpoint that loads comments:
//   var cs = await routing.ConnectionStringForReadAsync(userId, ct);
```

> **Watch out!** The window must be longer than your **worst** realistic lag, not your average. Measure replica lag at peak (Azure SQL exposes replica state through DMVs and metrics), alert when it exceeds your window, and remember that a user on two devices may write on one and read on the other.

### Azure SQL sharding: the shard map

For relational data that must be sharded, Azure SQL's **Elastic Database client library** keeps a **shard map** (the directory) in a small database, and routes each request to the right shard by key. Shape only. The library is mature but old; check its current support status, and compare it with application-level routing or a distributed database before adopting it.

```csharp
// The shard map manager lives in its own small database.
ShardMapManager smm = ShardMapManagerFactory.GetSqlShardMapManager(
    shardMapManagerConnectionString, ShardMapManagerLoadPolicy.Lazy);

// A list shard map: each creator ID is explicitly mapped to a shard (a directory).
ListShardMap<long> creators = smm.GetListShardMap<long>("CreatorShardMap");

// Data-dependent routing: open a connection to whichever shard holds this creator.
using SqlConnection conn = creators.OpenConnectionForKey(
    creatorId, shardUserConnectionString, ConnectionOptions.Validate);

// Moving Anushka to her own shard = a directory change after copying her data:
// creators.MarkMappingOffline(...); copy and verify; creators.UpdateMapping(...); bring it online.
```

`ConnectionOptions.Validate` checks the mapping is still current when the connection opens, so a request can't write to a shard that just lost ownership of the key during a move.

### Azure Database for PostgreSQL

- **Read replicas:** asynchronous copies in the same or another region, for read scaling and DR. Promote a replica to standalone or swap roles during failover (check the current replica and virtual endpoint features).
- **Elastic clusters (Citus):** a distributed PostgreSQL option where you choose a **distribution column** and the cluster shards tables across nodes. Check its current status and regions before you plan around it.

```sql
-- Citus-style distributed tables (shape only)
SELECT create_distributed_table('comments', 'creator_id');
SELECT create_distributed_table('likes',    'creator_id');
-- Tables distributed on the same column are "co-located": joins on creator_id stay on one node.
SELECT create_reference_table('countries');   -- small lookup table copied to every node
```

### Azure Cosmos DB: logical and physical partitions

Cosmos DB does the sharding for you, but **you choose the partition key**, and that choice decides everything.

- A **logical partition** is all the items with the **same partition key value** (for example, every comment with `creatorId = "anushka"`).
- A **physical partition** is a machine-level slice that holds **many logical partitions**. Cosmos DB creates, splits and rebalances physical partitions automatically.
- **Your throughput (RU/s) is divided across physical partitions.** A single logical partition always lives on **one** physical partition, so it can't use more than that one physical partition's throughput.

At the time of writing, a physical partition supports up to **10,000 RU/s**, and a logical partition can hold up to **20 GB**. Check the current limits on Microsoft Learn before designing around them.

That's exactly the celebrity problem: if the partition key is `creatorId`, **all** of Anushka's comments form one logical partition, capped at one physical partition's throughput and 20 GB.

Here's the difference a second key level makes for her:

```mermaid
flowchart TB
  subgraph ONE["Partition key: creatorId"]
    A1["Logical partition: anushka<br/>every comment on every post"] --> PP1["One physical partition<br/>its RU/s ceiling and the 20 GB cap"]
  end
  subgraph HIER["Hierarchical key: creatorId, then postId"]
    A2["anushka, post 1"] --> PPA["Physical partition A"]
    A3["anushka, post 2"] --> PPB["Physical partition B"]
    A4["anushka, post N"] --> PPC["Physical partition C"]
  end
```

**Partition key choices for PulseStream's comments:**

| Partition key | What happens |
|---|---|
| `/creatorId` | Anushka is one logical partition: hot, and it will hit the 20 GB cap |
| `/postId` | Spreads better, but a viral post is still one hot partition; "all comments on Anushka's posts" is a cross-partition query |
| `/id` | Perfect spread, but every read by post becomes a cross-partition query |
| **Hierarchical: `/creatorId`, then `/postId`** | Queries by creator stay targeted, and a big creator's data **can span many physical partitions** because the second level splits it |
| **Synthetic: `postId + "-" + bucket(0..15)`** for counters | Salting built into the key for the hottest write paths |

**Hierarchical partition keys** (up to three levels) are Cosmos DB's built-in answer to "one tenant or creator is enormous". Bicep, shape only:

```bicep
resource comments 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = {
  parent: db
  name: 'comments'
  properties: {
    resource: {
      id: 'comments'
      partitionKey: {
        paths: [ '/creatorId', '/postId' ]   // hierarchical (multi-hash) partition key
        kind: 'MultiHash'
        version: 2
      }
    }
    options: { autoscaleSettings: { maxThroughput: 40000 } }
  }
}
```

And in C#:

```csharp
// Write: the full hierarchical key.
var pk = new PartitionKeyBuilder().Add(comment.CreatorId).Add(comment.PostId).Build();
ItemResponse<Comment> created = await comments.CreateItemAsync(comment, pk);

// Read-your-writes across services: pass the session token along.
string sessionToken = created.Headers.Session;

var readOptions = new ItemRequestOptions { SessionToken = sessionToken };
ItemResponse<Comment> mine = await comments.ReadItemAsync<Comment>(comment.Id, pk, readOptions);

// Query all comments on one post: a targeted query on both levels.
var query = new QueryDefinition("SELECT * FROM c WHERE c.creatorId = @c AND c.postId = @p")
    .WithParameter("@c", comment.CreatorId).WithParameter("@p", comment.PostId);
```

> **Aha!** Cosmos DB's default **session consistency** gives read-your-writes **within a client session** for free. The bug appears when **another service** (or another client instance) reads on the user's behalf without the session token. Pass the token in a header between services, and Kunal's comment never "disappears".

**Spotting hot partitions:** in Azure Monitor, look at **Normalized RU Consumption** split by **PartitionKeyRangeId** (one bar per physical partition). One bar near 100% while the others idle means a hot partition. Diagnostic logs (the partition key statistics and RU consumption per key) tell you **which key** is the culprit.

> **Boundary check:** hierarchical keys let a giant **creator** span partitions, but a giant **post** (one viral video's comments) is still one value at the last level. If a single post can outgrow a logical partition's limits, add a bucket as a third level, or salt that post's key.

> **Mini-challenge:** the comments container uses `/creatorId` only. Anushka's comments reach 19 GB, and her stream tonight is expected to add 2 GB. What happens, and what's the least risky fix before tonight?

<details><summary>Answer</summary>

Her logical partition hits the 20 GB limit (check the current number) and writes with her `creatorId` start failing mid-stream. A container's partition key can't be changed in place (check the docs for current migration options), so there's no quick switch to hierarchical keys. Before tonight: send her new comments to a **new container** with the hierarchical key (`/creatorId`, `/postId`), read from both, and migrate the old data afterwards with the change feed.

</details>

### C#: a sharded like counter

Instead of one hot row for Anushka's post, keep 32 sub-counters. Shape only.

```csharp
public sealed class ShardedCounter(IDatabase redis, int shards = 32)
{
    // Write: increment ONE random sub-counter. 32 cool keys instead of 1 hot key.
    public Task IncrementAsync(string counterId) =>
        redis.StringIncrementAsync($"{counterId}:{Random.Shared.Next(shards)}");

    // Read: sum all sub-counters (cache this total for a second or two on hot posts).
    public async Task<long> ReadAsync(string counterId)
    {
        var keys = Enumerable.Range(0, shards)
            .Select(i => (RedisKey)$"{counterId}:{i}").ToArray();
        RedisValue[] values = await redis.StringGetAsync(keys);
        return values.Sum(v => v.HasValue ? (long)v : 0L);
    }
}
```

> **Watch out!** In Redis Cluster (and Azure Managed Redis clustering), a multi-key `GET` across keys on **different slots** isn't allowed in one command. Either read them in a pipeline of single-key gets, or use a **hash tag** like `{post123}:0` to keep them in one slot, which brings the hotspot back to one node. For a truly hot counter, spread the keys and pay for the pipelined read. The same idea works in Cosmos DB with N items and `PatchOperation.Increment("/count", 1)`.

### C#: a consistent hash ring with virtual nodes

For **client-side routing** (for example, choosing which cache node or which logical shard group owns a key). Shape only. Uses `System.IO.Hashing.XxHash64`.

```csharp
using System.IO.Hashing;
using System.Text;

public sealed class ConsistentHashRing<TNode> where TNode : notnull
{
    private sealed record Snapshot(ulong[] Positions, TNode[] Owners);

    private readonly int _virtualNodesPerWeight;
    private readonly Func<TNode, string> _nodeId;
    private readonly SortedDictionary<ulong, TNode> _ring = new();
    private readonly object _writeLock = new();
    private Snapshot _snapshot = new(Array.Empty<ulong>(), Array.Empty<TNode>());

    public ConsistentHashRing(Func<TNode, string> nodeId, int virtualNodesPerWeight = 160)
    {
        _nodeId = nodeId;
        _virtualNodesPerWeight = virtualNodesPerWeight;
    }

    // Step 1: place each node at many points ("virtual nodes"). Bigger nodes get more points.
    public void Add(TNode node, int weight = 1)
    {
        lock (_writeLock)
        {
            for (int i = 0; i < _virtualNodesPerWeight * weight; i++)
                _ring[Hash($"{_nodeId(node)}#vn{i}")] = node;
            Publish();
        }
    }

    public void Remove(TNode node)
    {
        lock (_writeLock)
        {
            foreach (var position in _ring.Where(e => e.Value.Equals(node)).Select(e => e.Key).ToList())
                _ring.Remove(position);
            Publish();
        }
    }

    // Steps 2–4: hash the key, binary-search for the first point clockwise, wrap around.
    public TNode GetNode(string key)
    {
        var snap = Volatile.Read(ref _snapshot);
        if (snap.Positions.Length == 0) throw new InvalidOperationException("The ring is empty.");

        ulong h = Hash(key);
        int i = Array.BinarySearch(snap.Positions, h);
        if (i < 0) i = ~i;                          // index of the first position greater than h
        if (i == snap.Positions.Length) i = 0;      // past the top of the ring: wrap to the start
        return snap.Owners[i];
    }

    // For replication: the next k DISTINCT physical nodes clockwise.
    public IReadOnlyList<TNode> GetNodes(string key, int count)
    {
        var snap = Volatile.Read(ref _snapshot);
        var result = new List<TNode>(count);
        if (snap.Positions.Length == 0) return result;

        int start = Array.BinarySearch(snap.Positions, Hash(key));
        if (start < 0) start = ~start;
        for (int step = 0; step < snap.Positions.Length && result.Count < count; step++)
        {
            var owner = snap.Owners[(start + step) % snap.Positions.Length];
            if (!result.Contains(owner)) result.Add(owner);
        }
        return result;
    }

    // Readers never lock: they read an immutable snapshot that writers swap atomically.
    private void Publish() =>
        Volatile.Write(ref _snapshot, new Snapshot(_ring.Keys.ToArray(), _ring.Values.ToArray()));

    private static ulong Hash(string s) => XxHash64.HashToUInt64(Encoding.UTF8.GetBytes(s));
}
```

And rendezvous hashing, for comparison:

```csharp
public static TNode PickRendezvous<TNode>(string key, IReadOnlyList<TNode> nodes, Func<TNode, string> id) =>
    nodes.MaxBy(n => XxHash64.HashToUInt64(Encoding.UTF8.GetBytes($"{id(n)}|{key}")))!;
```

> **Try this yourself:** put 1,000,000 random keys through the ring with 8 nodes, count keys per node, then add a 9th node and count how many keys changed owner. With 160 virtual nodes you should see an even spread (within a few percent) and about 11% of keys moving. Try `hash % N` for the same change: almost 89% move.

### Production guardrails

- [ ] **Measure replica lag at peak** and alert when it exceeds your read-your-writes window.
- [ ] **Every screen has a freshness decision:** "own data from the primary (or with a session token); others' data from replicas."
- [ ] **Pass Cosmos DB session tokens** between services that read on the user's behalf.
- [ ] **Failover drills:** know how long a failover takes and how much data a geo-failover can lose, and test the app's reconnect behaviour.
- [ ] **Shard key reviewed** for cardinality, load spread, query fit and stability before any data is written.
- [ ] **Never shard on a monotonically increasing value** (timestamps, identity columns) with range partitioning.
- [ ] **Many more logical partitions than machines,** plus a directory, so resharding moves whole partitions.
- [ ] **Per-key load monitoring** with an alert when one key passes a share of total load (say 5%).
- [ ] **A "hot keys" registry** that turns on salting, counter sharding or dedicated placement per key.
- [ ] **No cross-shard transactions on the hot path;** sagas for rare multi-shard workflows.
- [ ] **Resharding rehearsed** on a copy of production data, with verification and a rollback plan.
- [ ] **Connection pools capped** so web autoscale can't exhaust the database's connection limit.

## Back-of-the-envelope

**Tanvi's sizing question at 5 million users:** how many shards does engagement data need, for writes **and** storage, for the next three years?

**Step 1: write rate.**

```text
Likes          100 million / day
Comments        10 million / day
Follows          2 million / day
Total          ~ 112 million writes / day

Average        112,000,000 / 86,400 s ~ 1,300 writes/s
Peak (x5)      ~ 6,500 writes/s
Growth to 20M users in 3 years (x4)
               -> peak ~ 26,000 writes/s
```

**Step 2: storage.**

```text
Comment        ~ 500 bytes with indexes and overhead
Like           ~ 100 bytes
Per day        10M x 500 B + 100M x 100 B
               ~ 5 GB + 10 GB = 15 GB/day
Per year       ~ 5.5 TB; three years with growth ~ 30 TB+
```

**Step 3: shards.** Suppose a load test shows one shard handles **3,000 writes/s** comfortably and you want to keep each shard under **2 TB**:

```text
For writes     26,000 / 3,000 ~ 9 shards
For storage    30 TB / 2 TB    = 15 shards
Take the larger, add headroom
               -> 16 physical shards in year 3
Start with 1,024 logical partitions on 8 physical
shards; grow to 16 by moving partitions.
```

**Step 4: the celebrity.** Anushka's post gets **2 million likes in an hour**:

```text
2,000,000 / 3,600 s ~ 555 likes/s on ONE counter
With 32 sub-counters -> ~ 17 writes/s per key: easy
Readers sum 32 values; cache the total for 2 seconds
  -> reads hit Redis, not the shards
```

**Step 5: replica lag sanity check.** If the primary writes 6,500 rows/s at peak, and a replica's apply rate drops to 6,000 rows/s during a heavy query, lag grows by **~500 rows every second**. After a 10-minute spike, the replica is about **300,000 rows (roughly 45 seconds of writes) behind**. Lag isn't just "network delay"; it's a **throughput** race. That's why the feed reads moved to a **named replica sized for them**.

## Production war stories

**The failover that lost the last 4 seconds.** *(Illustrative, based on a common pattern.)* A team relied on asynchronous geo-replication and forced a failover during an incident. The new primary was 4 seconds behind, so a few hundred orders that customers had seen confirmed simply didn't exist after the switch. **Lesson:** know your **RPO** (how much data a failover can lose; [Chapter 11](#sd-multi-region)), keep an **outbox or event log** that can replay lost writes ([Messaging, Chapter 3](#messaging-outbox)), and prefer **planned** failovers (which wait for replicas to catch up) when you have the choice.

**The resharding that emptied every cache.** A team used `hash(userId) % 6` for six cache nodes, then added a seventh during a traffic spike. Almost every key now mapped to a different node: the hit rate fell from 95% to near zero, and the database behind the cache collapsed under the sudden load. **Fix:** consistent hashing with virtual nodes (about 1/7 of keys move, not 6/7), and never resize a cache cluster during peak. **Lesson:** `% N` is fine until N changes, and N always changes at the worst moment.

**The time-based shard key.** *(Illustrative.)* An events table was range-partitioned by `created_at` across monthly shards. Every write, all day, went to the **current month's** shard, while the other eleven shards only served old reads. The "sharded" system had exactly one hot shard for writes. **Fix:** hash-partition by a high-cardinality key, and keep time as a **secondary** dimension (or use a composite key like `hash(userId) + time`). **Lesson:** a shard key that always grows sends all new writes to one place.

## Interview corner

**Q: What's the difference between replication and partitioning?**
A: Replication **copies** the same data to several machines, for availability and read scaling. Partitioning **splits** data so each machine holds part of it, for write and storage scaling. Real systems do both: each shard is itself replicated.

**Q: A user posts and immediately can't see their post. Why, and how do you fix it?**
A: Their read hit an asynchronous replica that hadn't caught up (replication lag). Fix with read-your-writes: read the user's own data from the primary, route their reads to the primary for a short window after a write, or use version or session tokens so replicas only answer once caught up.

**Q: Why use consistent hashing instead of hash mod N?**
A: With `% N`, changing N remaps almost every key, causing mass data movement and cache misses. Consistent hashing remaps only about 1/N of the keys, and virtual nodes make the spread even and the rebalancing smooth.

**Q (with the classic follow-up): Your consistent hashing ring works well, until one celebrity accounts for 40% of traffic on a single shard. How do you fix the hotspot without resharding the whole cluster?**
A: Hashing can't split one key, so treat the hot key specially. Cache her **reads** at Redis and the edge (most of the load). **Salt** her write keys (`anushka#0..#15`) so writes spread over several shards, and use **sharded counters** for likes and views. If needed, move her to a **dedicated shard** with a directory override. Detect hot keys continuously so this is automatic next time. Only the hot key's routing changes; nothing else moves.

**Q: How would you choose a Cosmos DB partition key for a multi-tenant app where one tenant is 100 times bigger than the rest?**
A: High-cardinality keys that match the main queries, and **hierarchical partition keys** (tenant, then user or document ID) so a huge tenant can span many physical partitions while queries by tenant stay targeted. Watch the per-logical-partition storage limit, and monitor RU use per partition.

More with follow-ups: [Tier 1](#sd-interview-tier1), [Tier 2](#sd-interview-tier2) and [Tier 3](#sd-interview-tier3).

## Check your understanding

**1. Replicas fixed reads at month 12. Why couldn't they fix writes in year 2?**

<details><summary>Answer</summary>

Every replica must apply every write, so copies spread reads but never share writes. Only splitting the data (sharding) spreads writes across machines.

</details>

**2. Kunal's like count goes from 120 to 117 on refresh. Which anomaly, and the simplest fix?**

<details><summary>Answer</summary>

Monotonic reads: the second read hit a staler replica. Pin each user to one replica, for example by hashing the user ID.

</details>

**3. You add a ninth node to a cache cluster that uses `hash % 8`. What happens?**

<details><summary>Answer</summary>

About 8 in 9 keys map to a different node, the hit rate collapses and the database behind takes the full load. Consistent hashing would move about 1 in 9.

</details>

**4. One creator is 40% of a shard's load. Why doesn't a better hash function help?**

<details><summary>Answer</summary>

A hash maps one key to one place; it can't split a single key. Cache her reads, salt or shard her hot writes, or give her a dedicated shard.

</details>

**5. Fixed logical partitions plus a directory, or consistent hashing, for a sharded relational database?**

<details><summary>Answer</summary>

Fixed logical partitions plus a directory: resharding becomes moving whole partitions and flipping directory entries, with no keys rehashed. Consistent hashing suits caches and client-side routing.

</details>

## Key takeaways

- **Replication copies; partitioning splits.** You'll need both.
- **Single-leader** is the default. **Multi-leader** buys regional writes at the cost of conflicts. **Leaderless** buys availability at the cost of quorum tuning.
- **Async replicas lag.** Design every screen for it: read-your-writes, monotonic reads and consistent prefix reads all have simple fixes.
- **The shard key is the decision you can't easily undo.** High cardinality, even **load**, present in queries, stable.
- **Hash spreads keys, not load.** Celebrities need special handling: cache, salt, shard counters, isolate.
- **Consistent hashing** moves about 1/N of keys on change; **virtual nodes** make it even. Never use `% N` for anything that grows.
- **Many logical partitions on fewer machines, plus a directory,** makes resharding a matter of moving whole partitions.
- On Azure: **SQL read scale-out, Hyperscale named replicas, failover groups** for relational data; **Cosmos DB** with careful partition keys, **hierarchical keys** for giants, and **session tokens** for read-your-writes.

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): chapter 5 (Replication) and chapter 6 (Partitioning).
- Alex Xu, *System Design Interview*, volume 1: "Design consistent hashing" and "Design a key-value store".
- David Karger et al., "Consistent Hashing and Random Trees" (1997).
- Giuseppe DeCandia et al., "Dynamo: Amazon's Highly Available Key-value Store" (2007): leaderless replication, quorums, hinted handoff.
- David Thaler and Chinya Ravishankar, "Using Name-Based Mappings to Increase Hit Rates" (1998): rendezvous (highest random weight) hashing.
- John Lamping and Eric Veach, "A Fast, Minimal Memory, Consistent Hash Algorithm" (2014): jump consistent hash.
- Fay Chang et al., "Bigtable: A Distributed Storage System for Structured Data" (2006): range partitioning and tablet splitting.
- Microsoft Learn: "Read queries on replicas (read scale-out)"; "Hyperscale secondary replicas" (HA and named replicas); "Active geo-replication"; "Failover groups overview".
- Microsoft Learn: "Elastic Database client library" and "Shard map management" for Azure SQL Database.
- Microsoft Learn: "Read replicas in Azure Database for PostgreSQL flexible server"; "Elastic clusters in Azure Database for PostgreSQL" (check current status).
- Microsoft Learn: "Partitioning and horizontal scaling in Azure Cosmos DB"; "Hierarchical partition keys"; "Consistency levels in Azure Cosmos DB" (session tokens); "Service quotas" (per-partition limits); "Diagnose and troubleshoot hot partitions".
- Azure Architecture Center: "Sharding pattern"; "Data partitioning guidance"; "Data partitioning strategies".
