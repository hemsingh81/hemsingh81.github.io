---
title: Chapter 4 · Replication, partitioning and sharding
track: System Design
date: 2026-12-01
summary: How PulseStream's single database grew from 100K to 5 million users with read replicas, read-your-writes fixes, sharding, consistent hashing and hot-key fixes for a celebrity creator, all on Azure.
---

One notice board hangs in the school hall, and 900 children want to read it. So somebody hangs a copy in every corridor. At ten o'clock, the head teacher changes one line on the first board. After this page, you can copy a database, split it into parts, and repair the new trouble that each of the two brings.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between replication and partitioning.
- Fix the problems that replication lag causes for users.
- Choose a shard key and handle a very busy key.
- Explain how consistent hashing moves fewer keys.
- Plan a change to your sharding without downtime.

## In short

One database cannot keep up forever. Then you have two tools.

- **Replication** makes **copies** of the same data. The copies survive failures and share the reads.
- **Partitioning (sharding)** **splits** the data. Each machine holds only a part. This shares the writes and the storage.

Each tool brings a new problem:

- Replication brings **lag** (copies are a little behind): "I posted but I cannot see my post".
- Sharding brings **hotspots** (one busy part): one celebrity overloads one shard.

This chapter shows how both tools work, how to fix their side effects, and how to build them on Azure.

> **Related tracks:** [Databases in Depth: Ch 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning); [Databases in Depth: Ch 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale).

## Words you need

| Word | Simple meaning |
|---|---|
| Replica | A copy of the database |
| Primary / leader | The one copy that accepts writes |
| Replication lag | How far a copy is behind the primary |
| Failover | Another copy takes over when the leader dies |
| Partitioning | Splitting data into parts |
| Shard | One part of the split data, on its own database |
| Shard key | The value that decides which shard a row goes to |
| Hot key | One key that gets far more traffic than others |
| Hash | A function that turns a key into a number |
| Consistent hashing | A way to spread keys so that few move when machines change |
| Quorum | The minimum number of copies that must answer |
| Cache | A fast, temporary copy of data |
| RU/s (request units per second) | How Cosmos DB measures database speed |
| p99 | 99 out of 100 requests are faster than this time |

## The scaling crisis

**Month 12. 180,000 users.** The web servers are stateless (they keep no user data) and scale very well ([Chapter 3](#sd-scaling)). There is one problem. Every web server talks to **one Azure SQL database**.

This week, **Nisha** joins PulseStream. She is its database and data engineer. On her first evening, she watches the database dashboard with Amit.

**20:00.** This is the busiest time every evening. Database CPU is 78%.

**20:06.** CPU is 94%. The feed query ("latest posts from people I follow") takes 1.8 seconds instead of 40 ms.

**20:09.** CPU is 100%. The connection pool (the set of open database connections) is full. Requests start to time out. Last month they moved to a bigger database. That gave them only six more weeks.

Amit refreshes the query store (the record of past queries). The same feed query is at the top. It ran 9,000 times in the last minute.

Nisha points at it. "Every one of those asks a question we answered thirty seconds ago."

"We can't keep buying a bigger database," Nisha says. "Ninety percent of these queries are **reads**. Let's give the reads their own copies."

### Fix 1: read replicas, and a new kind of bug

Two days later, the feed reads go to **read replicas** (copies used only for reading). CPU on the primary drops to 35%. Everyone is happy.

Then users start to complain.

> "I posted a comment and it disappeared!!"
> "I deleted my video but it's still on my profile."
> "I followed Priya and the button switched back to Follow."

**Raju** in Pune posts a comment, then refreshes. The comment is gone. He posts it again. Now there are two.

Nisha checks the replica lag graph. Lag is normally **under a second**. In the busy evening time, it rises to **6–8 seconds**.

Raju's write went to the primary. His refresh read from a replica that did not have the new data yet.

"The data isn't lost," Nisha says. "It's **late**. But to Raju, late looks exactly like lost."

### Fix 2: sharding, and a celebrity

**Year 2, early. 1.2 million daily users.** Replicas solved the reads. Now **writes** are the limit: likes, comments, follows and views.

- Every write must go to the one primary.
- Its log disk is full to its limit.
- A replica cannot help. Replicas copy every write. They do not share the writes.

PulseStream **shards** (splits) its engagement data (likes, comments, follows, views) across 8 databases. A hash of the creator's ID chooses the shard. Writes spread evenly across all eight.

**Year 2, summer. 5 million daily users.** **Priya** now has 6 million followers. Not all of them come every day. She goes live for a sneaker Drop (a timed limited sale).

**18:30.** Priya's ID hashes to shard 6. Shard 6 reaches 100% CPU.

**18:31.** The other seven shards stay at 20%.

**18:34.** Comments on Priya's stream time out. So do comments for 600,000 *other* creators. They share shard 6 with her.

Suresh? Not yet. The SRE team (the people who keep the site running) does not exist yet. Amit writes to the founders' group:

> **Amit:** shard 6 is overloaded, the other shards are doing very little
> **Meera:** how much of our traffic is Priya right now?
> **Nisha:** about **40%**. One creator. One shard.

Meera is the CTO. In the review after the incident, she says it simply: "Spreading data evenly isn't the same as spreading **load** evenly. Our users aren't even. Our design has to cope with that."

## The core mechanism in plain English

PulseStream copied first and split later, and we go the same way. Copies share the reads. Only a split shares the writes.

> [!IMPORTANT]
> The shard key is very hard to change later. Choose it with care.

### Why replicate?

**Replication** keeps **copies of the same data** on several machines.

**In plain English:** never keep only one copy of important data on one machine. And do not make every reader wait for that one copy. Replication means you keep several copies, and you keep them the same.

You do it for three reasons:

1. **Availability:** if one machine dies, another copy can take over.
2. **Read scaling:** many copies can answer many reads at the same time.
3. **Latency (delay):** put a copy close to your users. For example, a replica in Europe for European users.

Think of a popular recipe book in a cookery school.

- With one copy, people must wait in a queue. If someone spills coffee on it, nobody cooks today.
- With ten photocopies, ten students can read at once.
- When the head chef **changes** a recipe, every photocopy is old until someone updates it.

That update delay is the main issue in replication.

Rajesh hears "ten copies" and is happy. "Then we can take ten times more likes!"

"Ten times more *readers*," Nisha says. "A like is a change. It goes to the one original, and then all ten copies must repeat it."

So photocopies don't help when people want to **change** the recipe. For that, you need sharding.

There are three ways to organise the copies.

### Single-leader replication

One copy is the **leader** (also called primary). **All writes go to the leader.** The other copies are **followers** (replicas, secondaries). They copy the leader's changes and answer reads.

**The everyday analogy:** a restaurant kitchen. Only the head chef calls out orders. Each cook writes each order on their own paper, in the order they heard it. Anyone can read the papers. Only the head chef can change an order.

How it works, step by step:

1. The app sends a write to the leader.
2. The leader applies the change. It adds the change to its **replication log** (a list of all changes). In SQL Server and Azure SQL, this is the transaction log.
3. The leader sends the log to every follower.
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

This is the default almost everywhere. Azure SQL, PostgreSQL, MySQL and most managed databases work this way. It is simple. There are never write conflicts, because only one place accepts writes.

**Worked example: Raju's comment through the log.**

- At 20:03:11.000, the leader commits (saves) Raju's comment at log position 9001.
- The replica in another zone applies it at 20:03:11.004.
- The feed replica is busy with a heavy query. It applies it at 20:03:18.

For seven seconds, two correct copies of PulseStream disagree about whether the comment exists. Nothing is broken. This is how asynchronous replication (copy later) is designed to work.

> **Boundary check:** single-leader scales **reads**, never writes. Every write still goes to one machine. Also, a replica is a copy, not a backup. A bad `DELETE` is copied to every follower within seconds.

**Edge cases and exceptions:**

- **Long queries on a replica.** A report that runs for minutes can clash with incoming changes. Depending on the database, the replica either cancels the query or waits to apply the log. Then lag grows. Send heavy reads to a replica with the right size and settings for them.
- **Big migrations.** An index rebuild or a bulk update on the leader is repeated on every follower. This often causes a sudden rise in lag. Run these at quiet times and watch the lag graph.

#### Synchronous, asynchronous or semi-synchronous?

The leader tells the app "done". Do the followers have the change at that moment?

| Mode | When the leader replies "done" | Data safety if the leader dies | Write latency | Availability |
|---|---|---|---|---|
| **Synchronous** | After **all** followers confirm | No loss | Slowest. As slow as the slowest follower. | One slow or dead follower blocks all writes |
| **Asynchronous** | At once, before followers confirm | Recent writes **can be lost** on failover | Fastest | Followers can fall behind. Nothing is blocked. |
| **Semi-synchronous** (quorum) | After **at least one** (or a majority) confirms | No loss if a confirmed follower survives | In between | Can accept some slow followers |

Real systems mix these modes.

- Azure SQL keeps its **high-availability** replicas up to date for local failover. A failover inside the region does not lose committed data.
- **Geo-replication** (copying to another region) is **asynchronous**. It is fast, but a regional failover can lose the last few seconds.

Check the exact promises for each Azure SQL tier you use.

In numbers:

- A synchronous replica in another zone adds about 1–2 ms to every commit.
- A synchronous replica in a region 30 ms away adds 30 ms to every commit.
- So one writer that waits for each commit can do only about 33 commits a second ([Numbers · latency numbers](#sd-numbers/h-latency-numbers-every-engineer-should-know)).

Amit never wants to lose a comment. "Then let's wait for the far region on every write."

"And every like pays 30 ms for it," Nisha says. "I'd wait for the copy in the next zone. That's 1 or 2 ms. The far copy may be late."

That is why synchronous copies stay close, and far copies are asynchronous.

### Multi-leader replication

Several copies accept writes. Usually there is one leader per region. Each leader sends its writes to the others.

**In plain English:** each region saves writes locally and shares the changes later. This is fast and survives failures. But sometimes two regions change the same thing. Then something must decide which change wins.

**The everyday analogy:** two bank branches each keep a copy of the customer records. Each night, they send their changes to each other. A customer updates her address in Pune in the morning and in London in the afternoon. At night, two different answers arrive. The bank needs a rule.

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

**Why use it:**

- Writes are fast in every region.
- Each region keeps working if the link between regions breaks.
- It also fits **offline clients**. A phone that edits a draft without signal is a "leader" of its own data.

**The price is conflicts.** Raju edits his bio in India. At the same time, the same account edits it in Europe. Both writes succeed locally.

When the copies sync, which one wins? You need a rule: last-write-wins (keep the newest time), merge, or ask the user. [Chapter 11](#sd-multi-region) explains conflict resolution and CRDTs (data types that merge by themselves) in detail.

**Worked example: last-write-wins loses a bio.**

- Raju changes his bio in India at 10:00:00.200 (by India's clock).
- Someone using the same account in Europe changes it at 10:00:00.100 (by Europe's clock).
- Europe's clock runs 300 ms slow.

In real time, Europe wrote **last**. But its timestamp is earlier. So last-write-wins keeps India's version. Europe's edit is gone, and no error appears.

Rajesh likes it. "Every region can write? Then we sell the Drops like that too!"

"One pair of sneakers is left," Meera says. "India sells it, and Europe sells it in the same second. Which customer do you call?"

> **Boundary check:** multi-leader works only for data where a conflict rule is **acceptable**. Bios, drafts and likes can merge or lose a write. Stock levels and account balances cannot. Keep those single-leader.

**Edge cases and exceptions:**

- **Clock differences decide "last".** Last-write-wins trusts timestamps from different machines. Use logical versions (counters, not clock times), or accept that some writes will be dropped silently.
- **Deletes come back.** One region deletes a row and the other updates it. The row can appear again. Copy deletes as tombstones (markers that say "deleted"). Keep them long enough to reach every region.

### Leaderless replication

**Any** copy accepts reads and writes. This is called the **Dynamo** style. Cassandra and similar systems use it.

**The everyday analogy:** you ask three friends who watched a match for the score. You wait for two answers. At least two friends saw the latest goal. So one of your two answers must include it. Take the newest answer.

1. The client (or a coordinator server) sends each write to **all N** replicas. It waits for **W** of them to confirm.
2. A read asks **R** replicas and takes the newest version.
3. If **R + W > N**, at least one replica in every read has the latest write. This is a **quorum** (more in [Chapter 7](#sd-consistency)).
4. A replica that missed a write catches up in three ways:
   - **Read repair:** fix old copies that a read finds.
   - **Hinted handoff:** another node holds the write until the missing replica returns.
   - **Anti-entropy:** a background job compares the copies and syncs them.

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

**Why use it:** there is no single leader that can fail. Writes keep working even if some replicas are down.

**The price:** you must tune N, R and W. For example, with N = 3 and W = 3, one sleeping replica stops every write. You must handle two writes to the same key at the same time. And "consistent" now depends on your quorum settings.

**Worked example: when the numbers do not add up.**

- N = 3, W = 1 and R = 1. This is fast and tempting.
- Raju's like is saved on replica A only.
- His next read asks replica C, which does not have it.
- R + W = 2, which is not more than 3. So the read and the write can miss each other completely.

Change to W = 2, R = 2. Now every read includes at least one replica that got the write ([Ch 7 · Quorums: N, R and W](#sd-consistency/h-quorums-n-r-and-w)).

> **Boundary check:** R + W > N means a read **can reach** the latest write. It does not make the system linearisable (behaving like one single copy). Some results can still surprise you: writes at the same time, sloppy quorums (other nodes stand in) during failures, and repairs still running. It is not a transaction.

### Replication lag: three anomalies and how to fix them

With asynchronous replicas, followers are always **a little behind**. Usually by milliseconds, sometimes by seconds. This creates three well-known anomalies (strange results).

**The everyday analogy:** a newspaper. The morning paper is correct for the time it was printed. It cannot know the afternoon's news. A replica is always a bit old. The problems below happen when a reader gets an older paper than the one they already read.

#### 1. Read-your-writes: "I posted but can't see my post"

This is Raju's bug. He writes to the leader. Then he reads from a follower that does not have the change yet.

**Fix options**, from the simplest to the most exact:

1. **Read your own data from the leader.** Your profile, your posts, your settings: always read them from the leader. Other people's data can come from replicas.
2. **Read from the leader for a short time after a write.** After Raju writes, save a marker ("wrote at 20:03:11"). For the next N seconds (a bit more than your normal lag), his reads go to the leader.
3. **Version tokens.** After a write, the leader returns its **position** in the log. This is an LSN (log sequence number), or in Cosmos DB a **session token**. The client sends it with later reads. A replica answers only if it has reached that position. If not, the read waits a little or goes to the leader.
4. **Show the write on screen at once.** The app adds Raju's comment to the screen from its own memory ("optimistic UI") while the server catches up. This fixes only how it **looks**. You must also use one of the fixes above to be correct.

```mermaid
sequenceDiagram
  participant K as Raju app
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
  L-->>API: Comments including Raju's
  API-->>K: Comment is there
```

#### 2. Monotonic reads: time going backwards

Raju refreshes and sees 120 likes. He refreshes again and sees 117. The first read used an up-to-date replica. The second used an older one. The data seems to go **back in time**.

**Fix:** each user always reads from the **same replica**. For example, choose the replica with a hash of the user ID. If that replica fails, switch to another. Accept that the number may jump once.

#### 3. Consistent prefix reads: answers before questions

This happens on a split (partitioned) system. Raju sees a reply ("Yes, restocking Friday!") **before** the question ("Will these come back?"). The two writes went through different partitions with different lag.

**Fix:** keep **related writes in the same partition**. For example, all comments of one thread use the same partition key. Or attach the ID of the earlier message, and hide the reply until that message is visible.

> **Aha!** You cannot remove replication lag. You **design around it**. For every screen, ask: "does this user need to see their own latest write, or is data a second old fine?" Other people's posts in the feed can be a few seconds old. Your own comment must never disappear.

> **Boundary check:** every fix here has a cost. Reading from the leader puts load back on the machine you wanted to protect. Session tokens make some reads wait. Sticky replicas (one fixed replica per user) break when that replica fails. Use these fixes per screen, only where the user would notice.

**Edge cases and exceptions:**

- **Two devices.** Raju posts from his phone and refreshes on his laptop. A token stored per session will not follow him. A marker per user in a shared cache (as in the code below) will.
- **A cache brings lag back.** Say the API caches comments for 30 seconds. Then reading from the leader does not help, because the old cache answers first. For the writer, clear or skip the cache.
- **Lag can be longer than your window.** A fix sends reads to the leader for 5 seconds. It fails when evening lag reaches 8 seconds.

> **Mini-challenge:** Amit releases read-your-writes with a 5-second window, because "lag is under a second". At 20:05, the evening lag is 7 seconds. Raju posts a comment at 20:05:00. He refreshes at 20:05:03 and again at 20:05:06. What does he see each time?

<details><summary>Answer</summary>

At 20:05:03, he is inside the window. His read goes to the leader and the comment is there.

At 20:05:06, the window has closed. His read goes to a replica that only has data up to 20:04:59. The comment **disappears**.

At about 20:05:07, it comes back. This is worse than no fix, because now the comment comes and goes.

The window must cover the **worst** realistic lag (the code below uses 15 seconds). Or use log-position tokens, which do not depend on guessing.

</details>

### Failover and split brain, in brief

When the leader dies, a single-leader system must **fail over** (move to a new leader).

**The everyday analogy:** a cricket captain is injured and leaves. The vice-captain takes over. This is fine. But suppose the captain only went for a drink, and comes back still giving orders. Now the team has two captains. Fencing is like an umpire who accepts orders only from the armband with the highest number.

1. **Detect** that the leader is gone. Usually there are no heartbeats ("I am alive" messages) for some seconds.
2. **Choose** a new leader. A consensus process (nodes agree by vote) or a control plane (the manager service) picks the most up-to-date follower.
3. **Reconfigure** clients to send writes to the new leader.

What can go wrong:

- **Lost writes:** with async replication, the new leader may not have the old leader's last writes.
- **Split brain:** the old leader was not dead, only disconnected. Now **two** leaders accept writes. The usual defence is **fencing**: every leader gets a higher epoch number (term number). Storage rejects writes from older numbers ([Chapter 9](#sd-coordination)).
- **Flapping:** a short network problem causes a failover, and then another one back. For example, the network is gone for a few seconds at 20:05, and by 20:07 you have changed the leader twice.

"So we switch at the first missing heartbeat," Amit says. "Fast is good."

"Fast loses more," Nisha answers. "The new leader hasn't seen the last writes yet. How many comments may we lose? I need that number before the night, not in the night."

On managed Azure databases, the platform detects failures and chooses the new leader for you. Your job is to **know what it promises**: how much data a geo-failover can lose, and how long it takes. Also make your app **reconnect cleanly**.

> **Boundary check:** automatic failover gives you **availability** and accepts **possible data loss**. Decide this for each database before it happens ([Ch 11 · RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything)).

### Partitioning: vertical vs horizontal

Replication copies data. **Partitioning splits it.**

**The everyday analogy:** a library has no more space. It can move whole subjects to other floors (vertical: by feature). Or it can put novels A–M on one floor and N–Z on another (horizontal: by row). The second way can grow further. But a reader who wants "every novel set in Pune" must now visit both floors.

**Vertical partitioning** splits by **columns or features**:
- Move the big `video_description` and `transcript` columns to a separate table. Then the busy `posts` table stays small.
- Move whole features to their own databases: users in one, payments in another, engagement in a third. ("Database per service" in [Services, Chapter 3](#services-data) does the same.)

**Horizontal partitioning (sharding)** splits by **rows**. Rows 1 to a million go on shard A, the next million on shard B. Each shard has the **same schema** (table design) but different rows.

| | Vertical partitioning | Horizontal partitioning (sharding) |
|---|---|---|
| **Splits by** | Columns or features | Rows |
| **Helps with** | Wide tables. Separating types of work. Independent teams. | Too many writes or too much data for one machine |
| **Limit** | Each feature still lives on one machine | Queries and transactions across shards get hard |
| **PulseStream example** | Payments in its own database | Engagement data split across 8, then 16 shards |

> **Boundary check:** vertical partitioning gives you time, not real scale. For example, payments can move to their own database. All the likes still live on one machine. If a feature grows too big for it, you still need sharding. Do it first because it is cheap, but it is not the final answer.

### Choosing a shard key

The **shard key** decides which shard each row goes to. It is the most important decision in this chapter, and the hardest to change.

**In plain English:** the shard key is the label that decides which machine holds each row. A good key spreads the load by itself. A bad key means a year of moving data.

**The everyday analogy:** you give exam halls by the first letter of the surname. In one class, a third of students are called Sharma, Shah or Singh. Hall "S" is too full while hall "Q" is empty. Using roll numbers spreads students evenly. But then it is hard to find "all the Sharmas" in one place.

| Strategy | How it works | Good at | Bad at |
|---|---|---|---|
| **Range** | Keys in order. User IDs 1–1M on shard A, 1M–2M on B. | Range scans ("all orders in March") | Hotspots on the newest range. If the key is a time or a growing ID, **all new writes go to the last shard**. |
| **Hash** | `hash(key)` decides the shard | Spreading load evenly | Range queries (the data is now scattered). Resharding (see consistent hashing). |
| **Directory / lookup** | A lookup table: "creator 42 → shard 6" | Flexibility: move one tenant (customer) or creator anywhere | Everything depends on the directory. It must be fast and always available. |
| **Geo** | By region: Indian users' data in India | Latency and data residency laws (rules about where data is stored) | Uneven regions. Users who move or travel. |

**Rules for a good shard key:**

1. **High cardinality** (many different values): user ID is good, country is not.
2. **It spreads load evenly,** not just data.
3. **Most queries include it,** so a query goes to **one** shard, not all of them.
4. **Stable:** a row should never need to change its shard key.

**Worked example: Nisha compares the choices for engagement data.**

| Candidate | Cardinality | Load spread | In most queries? | Stable? | Verdict |
|---|---|---|---|---|---|
| `country` | ~150 values | Very bad. India has most of the load. | Rarely | Users move | No |
| `created_at` (range) | High | All new writes go to one shard | For time ranges only | Yes | No |
| `creatorId` (hash) | Millions | Even, **except** celebrities | Yes: "comments on this creator's posts" | Yes | Yes, plus hot-key handling |
| `commentId` (hash) | Billions | Perfect | No. Every "comments on post X" read goes to all shards. | Yes | No |

`creatorId` passes three of the four rules. It fails on load for only a few keys. PulseStream accepted this. The next section shows the price.

> **Boundary check:** no key is good for every query. A key that helps the hot path (the busiest requests) makes some other query (admin search, analytics) go to every shard. Choose for the hot path. Send the other queries to a copy made for them: an index, a search service or an analytics database.

> **Mini-challenge:** an intern suggests sharding direct messages by `senderId`, "because senders are high-cardinality and stable". Raju opens a chat with a friend. Which rule does the key break, and what would you use?

<details><summary>Answer</summary>

It breaks "most queries include it". A chat has messages from **both** people. With `senderId`, opening it reads two shards. The inbox reads many shards.

Shard by **conversation ID** instead. All messages in a chat stay together, a read goes to one shard, and the message order stays simple.

</details>

### Hotspots and the celebrity problem

Hashing spreads **keys** evenly. It does nothing about **heavy keys**. Priya is one key with 40% of the load. No hash function can split one key across shards.

**The everyday analogy:** a book signing with one queue per author. Sharing authors evenly between tables does not help when one author is a film star. Her queue goes out of the door while the others wait with nothing to do. You give her a different system: wristbands, time slots and more signing desks.

"Then we go from 8 shards to 16," Amit says. "Half the load on each."

"Half of the *others*," Nisha says. "Priya is one key. She sits on one shard, even if we buy a hundred."

Ways to fix it, from the simplest to the most work:

1. **Cache the hot reads.** Most celebrity load is **reads** (viewers loading her posts and comments). Put them in Redis or at the CDN edge (servers close to users) ([Chapter 6](#sd-caching)). Reads stop reaching the shard.
2. **Split (salt) the hot key.** Replace the one key `priya` with `priya#0` to `priya#15`. Each write goes to a random sub-key, so writes spread across up to 16 shards. A read collects from all 16 and joins the results. Salt only the keys you **know** are hot, because reads cost more.
3. **Split the counter writes and add them up later.** The like counter is the worst case: millions of `+1` on one row. Keep **N sub-counters** (`likes:post123:0` to `:31`). Each like adds to a random one. A reader (or a background job every few seconds) adds them together.
4. **Give the hot key its own shard.** A directory can send `priya` to a **separate, bigger shard**. Then she no longer affects the 600,000 creators who shared shard 6.
5. **Detect it early.** Measure load **per partition key**, not only per shard. Alert when one key takes too large a share of all traffic.

```text
Before                         After salting the hot key
shard 6: priya    ========     shard 1: priya#0    =
         others   =            shard 2: priya#1    =
shard 1..5,7,8:   =            ...
                               shard 8: priya#15 =
                               reads: fan out to 16
                               sub-keys, then merge
```

> **Watch out!** Salting makes **writes** cheap and **reads** expensive (16 lookups instead of 1). Use it only for keys you **know** are hot. Keep a small "hot keys" table that says which keys are salted. Then normal creators keep fast reads from one shard.

**Edge cases and exceptions:**

- **Hot keys appear without warning.** An unknown creator's video can suddenly become very popular at 2 a.m. A list kept by hand will miss it. Measure load per key all the time, and turn on salting automatically above a limit.
- **Salting is hard to undo.** After a key is split into 16 sub-keys, its data is in 16 places. Keep reading all 16 until a background job joins them again, or leave the key salted.

### Consistent hashing, step by step

Why not just use `shard = hash(key) % N`? Because when **N changes**, almost **every key moves**. Going from 8 to 9 shards with `% N` moves about **8 out of 9 keys**. For example, a key with the hash 17 lives on shard 1, because 17 divided by 8 leaves 1. With 9 shards it leaves 8, so the key must move. Every cache misses at once, and you copy almost all the data.

**Consistent hashing** moves only about **1/N** of the keys when a node (server) joins or leaves.

**The everyday analogy:** guests at a round table. Each guest sits in the next chair clockwise from their name card. If you add a chair, only the guests between it and the chair before it move. If you remove a chair, only its guest moves to the next one.

**The idea: a ring.** Take all possible hash values (say 0 to 2⁶⁴ − 1) and bend the line into a circle.

1. **Place the nodes** on the ring by hashing their names: `hash("shard-A")`, `hash("shard-B")`…
2. **Place a key** on the ring by hashing it: `hash("creator:42")`.
3. **Walk clockwise** from the key until you reach the first node. That node owns the key.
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

**Adding a node.** Node D is placed at position 55. Only the keys between 40 and 55 move to D. Node C owned them before. All other keys stay where they are. With N nodes, adding one moves about **1/(N+1)** of the keys.

**Removing a node.** If B leaves, only B's keys move. They go to the next node clockwise (C).

**Lookup algorithm in code terms:**

- Keep the node positions in a **sorted array**.
- Use binary search to find the first position ≥ the key's hash.
- If there is none, take the first position (wrap around).
- This costs O(log V), where V is the number of points on the ring.

**Worked example: PulseStream's cache grows from 8 to 9 nodes.**

- With `% N`, about 8 in 9 keys (89%) change node. The cache hit rate drops badly for minutes.
- With a ring of 160 virtual nodes per server, about 1 in 9 keys (11%) move. All of them move **to** the new node. The other eight nodes keep all the keys that stay with them.

> **Boundary check:** consistent hashing keeps **movement** small. It does not balance **load**. A hot key is still one key on one node. Also, every client must use the same ring. Otherwise two clients send the same key to different nodes.

#### Virtual nodes: why each node appears many times

With only one point per node, the gaps on the ring are random. One node might own 45% of the ring and another 10%.

"And if the big one stops at eight in the evening?" Amit asks.

"Then **all** its load goes to **one** neighbour," Nisha says. "I'd guess the neighbour stops at one minute past eight."

**Virtual nodes** fix both problems. Each real node is placed at **many** points (say 100–200), using `hash("shard-A#vn0")`, `hash("shard-A#vn1")`…

- **Even spread:** with many small pieces, each node's total share averages out.
- **Smooth rebalancing:** when a node leaves, **many** different neighbours take its pieces, not only one.
- **Different sizes:** a node with double capacity gets double the virtual nodes.

#### Rendezvous hashing: the alternative without a ring

**Rendezvous (highest random weight) hashing:** for each key, calculate `score = hash(node + key)` for **every** node. Pick the node with the highest score.

- **Pros:** very simple. There is no ring to keep. Few keys move when nodes change (only the keys of the removed node). It is easy to get the "top 3" nodes for replicas.
- **Cons:** each lookup needs O(N) hash calculations. This is fine for tens of nodes and costly for thousands.

(Google's **jump consistent hash** is another choice. It is tiny and fast. But it works only for numbered buckets that are added or removed at the end.)

### Rebalancing strategies

**The everyday analogy:** moving house. Putting every item into new boxes (`% N`) takes weeks. Suppose you pack into many small labelled boxes from the start (fixed partitions). Then moving only means carrying boxes to new rooms and updating a list of where each box is.

| Strategy | How it works | Used by |
|---|---|---|
| **Hash mod N** | `hash(key) % N` | Only systems that never change N. Avoid it. |
| **Fixed number of partitions** | Create many more partitions than nodes (say 1,024 partitions on 8 nodes). Move **whole partitions** when nodes change. A key never changes partition. | Kafka partitions, Elasticsearch shards, Azure AI Search. Cosmos DB's logical-to-physical mapping uses a similar idea. |
| **Dynamic splitting** | A partition that gets too big or too busy **splits in two**. Small ones can merge. | HBase, Bigtable, Cosmos DB physical partition splits |
| **Proportional to nodes** | Each node owns a fixed number of ranges (virtual nodes). New nodes take ranges from old ones. | Cassandra, Dynamo-style systems |

> **Aha!** For most teams, a "fixed number of partitions" is the most practical choice. PulseStream chose **1,024 logical shards** placed on 8 real databases. To move to 16 databases, they moved whole logical shards and changed the directory. No key was hashed again.

**Worked example: 8 to 16 databases.**

- Each of the 8 databases holds 128 of the 1,024 logical shards.
- To reach 16, move 64 from each one to a new database.
- That is 512 moves. Each move is: copy, catch up, and change one row in the directory.
- Nisha moves 20 a night, at quiet times. She finishes in less than a month, and no key is hashed again.

> **Boundary check:** you cannot split smaller than one logical shard. With 1,024 logical shards, the maximum is 1,024 machines. One hot logical shard cannot be split without changing the key. Choose a number much higher than any machine count you can imagine.

### Cross-shard queries and transactions

After the data is split, some questions need many shards.

**The everyday analogy:** a company with 16 branch offices. "How many customers does the Pune office have?" is one phone call. "Which customers bought sneakers anywhere this week?" is sixteen calls. You cannot answer until the slowest office calls back.

- **Scatter-gather:** send the query to every shard and join the results. It works. But the slowest shard decides your response time, and N shards means N times the work. This is fine for rare admin queries and bad on the hot path.
- **Local vs global secondary indexes:**
  - A **local index** lives on each shard and covers only that shard's rows. A query on a field that is not the shard key still needs scatter-gather.
  - A **global index** is itself split **by the indexed field**. For example, "posts by hashtag", sharded by hashtag. A read goes to one place. A write must update the index on another shard, usually later (asynchronously).
- **Denormalise** (store extra copies): store the data in the way you read it. The feed is prepared in advance for each user ([Case study 3](#sd-case-news-feed)), so reading it never needs a join across shards.
- **Cross-shard transactions:** avoid them on the hot path. Two-phase commit (all shards agree, then all save) across shards is slow and breaks easily. Design so that one business action uses **one shard**. Use **sagas** (a chain of small steps with undo steps) for the rare work across shards ([Services, Chapter 5](#services-resilience)).

**Worked example: the slow tail of a scatter query.**

- Each shard answers within 50 ms 99% of the time.
- A hashtag query goes to all 16 shards and waits for every one.
- The chance that at least one is slower than 50 ms is 1 − 0.99¹⁶ ≈ **15%**.

So the 99th percentile (p99) of one shard becomes about the 85th percentile (p85) of the query. The only cause is asking many shards.

> **Boundary check:** scatter-gather gets worse as you add shards. That is the opposite of why you shard. If a query on the hot path must go to all shards, build another index or a prepared view.

### Resharding without downtime

Sooner or later you change the sharding: more shards, a different key, or moving one busy tenant. There are two main ways.

**The everyday analogy:** a shop moves to a new building without closing. Copy the stock across. Send every new delivery to both addresses. When the new shop has all the stock, close for five minutes, move the sign and open again.

**A. Double writes, then switch reads**
1. Release code that writes to **both** the old and the new layout.
2. Backfill (copy old data) into the new layout.
3. Compare old and new: counts, checksums (a number that proves data matches) and sample rows.
4. Switch reads to the new layout.
5. Stop writing to the old layout. Delete it later.

Risk: the two writes can disagree (one fails and one succeeds). So you must do the comparison step.

**B. Backfill plus change capture, then cut over (usually safer)**
1. Copy a **snapshot** (the data at one moment) into the new layout.
2. Send **every change since the snapshot** into the new layout. Use change data capture (reading changes from the database log) or the change feed.
3. When the new layout is only seconds behind, **pause writes** briefly for the keys (or tenant) you are moving.
4. Wait until the lag is zero. Change the **directory** to the new location. Start writes again.
5. Keep the old copy read-only for a while, as a backup plan.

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

The **directory** (shard map) makes this possible. Routing is a lookup. So moving data is just "copy, catch up, change one entry".

**Worked example: moving Priya to her own shard.**

- Her comments and likes (about 300 GB, illustrative) are copied to the new shard overnight.
- Change capture sends the new writes. By 10:00, lag is only a few seconds.
- At 10:02, writes for `creatorId = priya` pause.
- The remaining changes arrive in 4 seconds. Counts and checksums match.
- The directory changes and writes start again.

Her viewers see a 4-second delay on new comments. The 600,000 other creators on shard 6 see nothing.

> **Boundary check:** the pause affects only one key, but it is still a pause. Do it when the key is quiet (never during her live stream). Practise the rollback: moving the directory back must be as easy as moving it forward.

**Edge cases and exceptions:**

- **Some writers skip the directory.** A batch job with a fixed connection string keeps writing to the old shard after the change. List every writer before you move anything.
- **Cached routes.** A client that caches the shard map writes to the old place until its cache expires. Check ownership when the connection opens (the `ConnectionOptions.Validate` option below does this).

> **Mini-challenge:** Amit suggests resharding engagement data with double writes, because "it's simpler". In the first busy evening, the new database times out on 0.1% of writes. What has happened to the data, and why does Nisha prefer change capture?

<details><summary>Answer</summary>

0.1% of writes were saved in the old layout but not in the new one. So the two now **disagree**, and nothing shows which rows. Only a full comparison finds them.

With change capture, the old layout stays the only source of truth. The new one replays its log. A timeout just means "try again from the last position", so the two copies always end up the same.

</details>

## Trade-offs and alternatives

Read the row **Hidden costs** first, where a table has one. It's the part that nobody mentions in the meeting.

### Replication topologies

| | Single-leader | Multi-leader | Leaderless |
|---|---|---|---|
| **Why** | Simple, no write conflicts | Local writes in every region. Offline clients. | No leader that can fail. You can tune consistency. |
| **When to use** | Almost always, as the default | Writes in several active regions. Shared editing or offline apps. | Writes must almost never fail. Very large key-value workloads. |
| **When NOT to use** | When several regions must accept writes while the network between them is broken | When you cannot define a conflict rule for every write | When you need multi-row transactions or strong consistency by default |
| **Advantages** | Easy to understand. Good tools. Reads scale out. | Fast writes everywhere. Survives a split between regions. | High availability. No failover step. |
| **Disadvantages** | All writes on one machine. Failover takes time. | Conflicts. Hard debugging. | Quorum tuning. Writes at the same time. Read repair costs. |
| **Hidden costs** | Handling replica lag on every screen. Failover practice. | Conflict-handling code and data clean-up. | Complex operations. Extra load from anti-entropy. |

### Synchronous vs asynchronous replication

| | Synchronous | Asynchronous | Semi-synchronous |
|---|---|---|---|
| **When to use** | Money, orders, anything you cannot lose. Within one region. | Read replicas. Copies in other regions. | Most production primaries with local high availability (HA) |
| **When NOT to use** | Across far regions (every write pays the travel time) | When losing the last seconds of writes on failover is not acceptable | When every follower is far away |
| **Hidden cost** | A slow follower slows every write | Lag handling everywhere. Possible data loss on failover. | Harder to decide who counts in the quorum |

### Shard key strategies

For example, only a directory can put Priya alone on her own shard. The price: when the directory is down, nobody finds anything.

| | Range | Hash | Directory | Geo |
|---|---|---|---|---|
| **Why** | Reads in order | Even spread | Full control per key | Latency and data laws |
| **When to use** | Reading time-series data. Ordered IDs where the first part does not keep growing. | Most user or creator data | SaaS with many tenants. Moving busy tenants. | Data residency laws. Regional apps. |
| **When NOT** | Keys that always grow (timestamps, sequences) | Range queries on the key | When you cannot run a highly available directory | Mobile users who travel. Uneven regions. |
| **Hidden costs** | Rebalancing busy ranges | Scatter-gather for ranges. Resharding. | The directory becomes a critical system | Queries across regions. Uneven costs. |

### Hot-key fixes

| Fix | Why / when | When NOT | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|
| **Cache hot reads** | Hotspots with many reads | Hotspots with many writes | The cheapest and fastest fix | Old data | Protection against stampedes (many requests rebuilding the cache together) ([Chapter 6](#sd-caching)) |
| **Salt the key** | One key has too many writes | Keys that are read much more than written | Spreads writes across shards | Each read asks all sub-keys | A "hot keys" list and the code to use it |
| **Sharded counters** | Counters (likes, views) | Values that must be exact on every read | Turns 1 hot row into N quiet rows | A read is a sum. Small delay if added up later. | Jobs that add up the counts regularly |
| **Dedicated shard** | One very large tenant or creator | Thousands of hot keys | Stops one "noisy neighbour" affecting others | Needs directory routing | A bigger, more costly shard for one customer |

### Consistent hashing vs the alternatives

| | Hash mod N | Consistent hashing (vnodes) | Rendezvous hashing | Fixed partitions + directory |
|---|---|---|---|---|
| **Keys moved when a node is added** | Almost all | About 1/N | About 1/N | Only the partitions you choose to move |
| **Lookup cost** | O(1) | O(log V) | O(N) | O(1) table lookup |
| **Best for** | Groups of servers that never change size | Caches, peer-to-peer stores, routing in the client | Small sets of nodes, choosing replicas | Databases and most production sharding |
| **Hidden cost** | Many cache misses and data moves on any change | Tuning the virtual node count. Keeping all clients' rings the same. | CPU per lookup when N is large | Running and caching the directory |

**How to choose:**

- For a **database**, use a **fixed number of logical partitions** plus a directory.
- For a **cache cluster** or routing in the client, use **consistent hashing with virtual nodes**.
- For picking **a few replicas from a small set**, rendezvous hashing is a neat choice.
- Never use `% N` for anything that will grow.

> **Mini-challenge:** PulseStream Local stores pop-up events. Most reads are "events near me this weekend". Most writes come from a few hundred organisers. Rajesh wants it live in every region, with writes allowed everywhere. Using the tables above, which replication topology and which shard key would you start with?

<details><summary>Answer</summary>

Use single-leader for each region's data, not multi-leader. Organisers edit their own events. So writes can go to the event's home region without conflicts, and other regions read from replicas.

Shard (or partition) by a **geographic cell** (a map square) of the event's location. Then "near me" reads use one or a few partitions. Take care with crowded cities, which become hot cells.

Multi-leader would give little benefit here and would add conflict rules for nothing.

</details>

### Resharding approaches

| | Double writes | Snapshot + change capture + cutover |
|---|---|---|
| **Why** | Easy to understand | No mismatch from writing twice. Exact switch-over. |
| **When to use** | Small data. When you control all writers. | Large data. Moving tenants. Changing keys. |
| **Disadvantage** | The two writes can become different | Needs change data capture and a short write pause per key |
| **Hidden cost** | Jobs that compare and fix differences | Tools and practice runs |

## The Azure blueprint and code

Now the copies and the parts get their Azure names.

> [!CAUTION]
> Copies that update later can be behind. Don't read them when a user must see their own change at once.

### Azure architecture at a glance

Follow the two arrows that leave the read router. Writes go to the primary, and so do users who must see their own change. Everybody else reads from the copies. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  APP["Feed and post services<br/>Container Apps"] --> RT["Read router<br/>read-your-writes for 10 seconds"]
  RT -->|"writes and fresh reads"| PRI["Azure SQL Hyperscale<br/>primary"]
  RT -->|"other reads"| HA["Azure SQL Hyperscale<br/>read replicas"]
  PRI -.->|"async"| GEO["Azure SQL<br/>geo-replica in a failover group"]
  APP --> COS["Cosmos DB<br/>comments and likes, hierarchical partition key"]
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

Rajesh reads the bill. "And this second copy? What does it do all day?"

"It waits for the day when the first one fails," Nisha says. "The named replica is another one. That one works all day, for the feed."

> **Why a named replica for the feed, and not more shards?** The feed only reads. A replica has all rows, so it can answer without any change to the keys. Shards also split the writes, but then you need a shard key, a router and a plan for moving data. One warning: each replica must repeat every write. **I'd change when** the writes are the limit, and a bigger server no longer helps. [Duel in detail](#why-sql/h-read-replica-or-sharding)

| Feature | What it gives you | Use it for |
|---|---|---|
| **High-availability replicas** (Business Critical, Hyperscale) | Local copies for automatic failover. In Business Critical and Premium, one can also answer reads through read scale-out. | Surviving a server failure without data loss |
| **Read scale-out** | Add `ApplicationIntent=ReadOnly` to the connection string. Reads then go to a readable replica. | A cheap way to move read-only queries off the primary |
| **Hyperscale named replicas** | Separate readable replicas with their own size and connection address | Keeping heavy read work (feed, analytics) away from the primary |
| **Active geo-replication** | A readable copy in another region, updated asynchronously | Recovery if a region fails. Reads near far-away users. |
| **Failover groups** | A group of databases that fail over together. The read-write and read-only listener (fixed address) names stay the same. | Apps that should not change connection strings on failover |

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

With a failover group, use the listener names instead. Use `<group>.database.windows.net` for read-write and `<group>.secondary.database.windows.net` for read-only. Then a regional failover needs no config change.

This is what the read-write listener does for you when a region fails:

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

This is the simplest fix that works. After a user writes, send **that user's** reads to the primary for a short time. This shows the shape only.

```csharp
public sealed class ReadRouting(IDistributedCache cache, IOptions<DbOptions> options)
{
    // A bit more than the replica lag you see at peak (Raju saw 6–8 seconds).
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

> **Watch out!** The time window must be longer than your **worst** realistic lag, not your average lag. Measure replica lag at the busiest time (Azure SQL shows replica state in DMVs, its built-in status views, and in metrics). Alert when lag is longer than your window. Remember that a user with two devices may write on one and read on the other.

### Azure SQL sharding: the shard map

Sometimes relational data must be sharded. Azure SQL's **Elastic Database client library** keeps a **shard map** (the directory) in a small database. It sends each request to the right shard by key.

This shows the shape only. The library is mature but old. Check its current support status. Before you use it, compare it with routing in your own app or with a distributed database.

```csharp
// The shard map manager lives in its own small database.
ShardMapManager smm = ShardMapManagerFactory.GetSqlShardMapManager(
    shardMapManagerConnectionString, ShardMapManagerLoadPolicy.Lazy);

// A list shard map: each creator ID is explicitly mapped to a shard (a directory).
ListShardMap<long> creators = smm.GetListShardMap<long>("CreatorShardMap");

// Data-dependent routing: open a connection to whichever shard holds this creator.
using SqlConnection conn = creators.OpenConnectionForKey(
    creatorId, shardUserConnectionString, ConnectionOptions.Validate);

// Moving Priya to her own shard = a directory change after copying her data:
// creators.MarkMappingOffline(...); copy and verify; creators.UpdateMapping(...); bring it online.
```

`ConnectionOptions.Validate` checks that the mapping is still correct when the connection opens. So during a move, a request cannot write to a shard that no longer owns the key.

### Cache the shard map at every caller

A lookup table that says which shard holds each key is tiny and rarely changes. Yet if every request asks a central directory service, it becomes a problem twice. Every request pays an extra network trip. And the whole system can't be more available than that one service: if it stops, healthy shards are useless too.

So keep the directory out of the request path. Each service holds a copy of the map in memory and routes on its own. The directory is used to change the map and to hand out copies.

Three things keep the copy safe:

- **Refresh** it on a timer, and also when the map changes, by a message.
- **Keep the old copy** if the directory can't be reached. An old map that is mostly right beats no map. This is called fail-static.
- **Reject wrong routes at the shard.** During a move, a shard that no longer owns a key must refuse the request. The caller then reloads the map and tries again once.

Add a version number to the map, so a caller never replaces a newer copy with an older one. Start a new instance with a saved copy, so it can work even when the directory is down. In the library shown above, check which loading and caching options your version offers.

To see that it works, watch directory calls per second: they should be tiny. Then switch the directory off in a test and check that requests still succeed. Move one key and check that old callers recover.

### Azure Database for PostgreSQL

- **Read replicas:** asynchronous copies in the same region or another one, for read scaling and DR (disaster recovery). During a failover, you can make a replica standalone or swap the roles. Check the current replica and virtual endpoint features.
- **Elastic clusters (Citus):** a distributed PostgreSQL option. You choose a **distribution column** and the cluster spreads tables across nodes. Check its current status and regions before you plan around it.

```sql
-- Citus-style distributed tables (shape only)
SELECT create_distributed_table('comments', 'creator_id');
SELECT create_distributed_table('likes',    'creator_id');
-- Tables distributed on the same column are "co-located": joins on creator_id stay on one node.
SELECT create_reference_table('countries');   -- small lookup table copied to every node
```

### Azure Cosmos DB: logical and physical partitions

Cosmos DB does the sharding for you. But **you choose the partition key**, and that choice decides everything.

- A **logical partition** is all the items with the **same partition key value**. For example, every comment with `creatorId = "priya"`.
- A **physical partition** is a machine-level part that holds **many logical partitions**. Cosmos DB creates, splits and rebalances physical partitions automatically.
- **Your throughput (RU/s) is divided across physical partitions.** One logical partition always lives on **one** physical partition. So it can never use more than that one partition's throughput.

At the time of writing, a physical partition supports up to **10,000 RU/s**. A logical partition can hold up to **20 GB**. Check the current limits on Microsoft Learn before you design around them.

This is exactly the celebrity problem. Say the partition key is `creatorId`. Then **all** of Priya's comments are one logical partition. It is limited to one physical partition's throughput and 20 GB.

With a second key level, each of her posts can live somewhere else:

```mermaid
flowchart TB
  subgraph ONE["Partition key: creatorId"]
    A1["Logical partition: priya<br/>every comment on every post"] --> PP1["One physical partition<br/>its RU/s ceiling and the 20 GB cap"]
  end
  subgraph HIER["Hierarchical key: creatorId, then postId"]
    A2["priya, post 1"] --> PPA["Physical partition A"]
    A3["priya, post 2"] --> PPB["Physical partition B"]
    A4["priya, post N"] --> PPC["Physical partition C"]
  end
```

**Partition key choices for PulseStream's comments:**

| Partition key | What happens |
|---|---|
| `/creatorId` | Priya is one logical partition. It is hot, and it will reach the 20 GB limit. |
| `/postId` | Spreads better. But a very popular post is still one hot partition. "All comments on Priya's posts" must query many partitions. |
| `/id` | Perfect spread. But every read by post must query many partitions. |
| **Hierarchical: `/creatorId`, then `/postId`** | A query by creator goes only where needed. A big creator's data **can use many physical partitions**, because the second level splits it. |
| **Synthetic: `postId + "-" + bucket(0..15)`** for counters | Salting built into the key, for the busiest writes |

**Hierarchical partition keys** (up to three levels) are Cosmos DB's built-in answer when "one tenant or creator is very large". This Bicep (Azure's setup language) shows the shape only:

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

> **Aha!** Cosmos DB's default **session consistency** gives read-your-writes for free **inside one client session**. The bug appears when **another service** (or another client instance) reads for the user without the session token. Pass the token in a header between services. Then Raju's comment never "disappears".

**Finding hot partitions:**

- In Azure Monitor, look at **Normalized RU Consumption** split by **PartitionKeyRangeId** (one bar per physical partition).
- If one bar is near 100% while the others do little, you have a hot partition.
- Diagnostic logs (partition key statistics and RU use per key) show **which key** causes it.

> **Boundary check:** hierarchical keys let a very large **creator** use many partitions. But a very large **post** (all comments on one very popular video) is still one value at the last level. If one post can grow past the limit of a logical partition, add a bucket as a third level, or salt that post's key.

> **Mini-challenge:** the comments container uses only `/creatorId`. Priya's comments reach 19 GB. Her stream tonight should add 2 GB. What happens, and what is the safest fix before tonight?

<details><summary>Answer</summary>

Her logical partition reaches the 20 GB limit (check the current number). Then writes with her `creatorId` start to fail during the stream.

You cannot change a container's partition key in place (check the docs for current migration options). So there is no quick switch to hierarchical keys.

Before tonight, send her new comments to a **new container** with the hierarchical key (`/creatorId`, `/postId`). Read from both. Later, move the old data with the change feed.

</details>

### C#: a sharded like counter

Do not keep one hot row for Priya's post. Keep 32 sub-counters. This shows the shape only.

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

> **Watch out!** In Redis Cluster (and Azure Managed Redis clustering), one command cannot `GET` several keys that are on **different slots** (parts of the cluster). You have two choices. Send many single-key gets together in a pipeline. Or use a **hash tag** like `{post123}:0` to keep all keys in one slot, but then the hotspot is on one node again. For a very hot counter, spread the keys and accept the cost of the pipelined read. The same idea works in Cosmos DB with N items and `PatchOperation.Increment("/count", 1)`.

### C#: a consistent hash ring with virtual nodes

This is for **routing in the client**. For example, choosing which cache node or which group of logical shards owns a key. It shows the shape only. It uses `System.IO.Hashing.XxHash64`.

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

And rendezvous hashing, to compare:

```csharp
public static TNode PickRendezvous<TNode>(string key, IReadOnlyList<TNode> nodes, Func<TNode, string> id) =>
    nodes.MaxBy(n => XxHash64.HashToUInt64(Encoding.UTF8.GetBytes($"{id(n)}|{key}")))!;
```

> **Try this yourself:** put 1,000,000 random keys on the ring with 8 nodes and count the keys per node. Then add a 9th node and count how many keys changed owner. With 160 virtual nodes, you should see an even spread (within a few percent) and about 11% of keys moving. Try `hash % N` for the same change: almost 89% move.

### Production guardrails

"I'll measure the lag tomorrow at ten," Amit says.

"At ten in the morning, it's always fine," Nisha says. "Measure at eight in the evening, when Raju is at home." So that's the first point on the list.

- [ ] **Measure replica lag at the busiest time.** Alert when it is longer than your read-your-writes window.
- [ ] **Every screen has a freshness rule:** "own data from the primary (or with a session token); other people's data from replicas."
- [ ] **Pass Cosmos DB session tokens** between services that read for the user.
- [ ] **Practise failover:** know how long it takes and how much data a geo-failover can lose. Test how the app reconnects.
- [ ] **Check the shard key** for cardinality, load spread, fit with queries and stability before any data is written.
- [ ] **Never shard on a value that only goes up** (timestamps, identity columns) with range partitioning.
- [ ] **Use many more logical partitions than machines,** plus a directory, so resharding moves whole partitions.
- [ ] **Monitor load per key.** Alert when one key takes a set share of total load (say 5%).
- [ ] **Keep a "hot keys" list** that turns on salting, counter sharding or a separate shard for each key.
- [ ] **No cross-shard transactions on the hot path.** Use sagas for rare work across shards.
- [ ] **Practise resharding** on a copy of production data, with checks and a rollback plan.
- [ ] **Limit connection pools**, so web autoscaling cannot use up the database's connection limit.

## Back-of-the-envelope

Rajesh wants one number for his plan: how many databases? Nisha counts the writes first and the storage second. The bigger answer wins.

**Nisha's sizing question at 5 million users:** how many shards does engagement data need, for writes **and** storage, for the next three years?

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

**Step 3: shards.** A load test shows one shard handles **3,000 writes/s** comfortably. You also want each shard to stay under **2 TB**.

```text
For writes     26,000 / 3,000 ~ 9 shards
For storage    30 TB / 2 TB    = 15 shards
Take the larger, add headroom
               -> 16 physical shards in year 3
Start with 1,024 logical partitions on 8 physical
shards; grow to 16 by moving partitions.
```

Rajesh is surprised. "So it isn't the speed?"

"No, it's the space," Nisha says. "Nine shards could take all the writes. But one like is 100 bytes, and we keep 100 million of them a day."

**Step 4: the celebrity.** Priya's post gets **2 million likes in an hour**:

```text
2,000,000 / 3,600 s ~ 555 likes/s on ONE counter
With 32 sub-counters -> ~ 17 writes/s per key: easy
Readers sum 32 values; cache the total for 2 seconds
  -> reads hit Redis, not the shards
```

**Step 5: check the replica lag.**

- The primary writes 6,500 rows/s at the busiest time.
- During a heavy query, a replica can apply only 6,000 rows/s.
- So lag grows by **~500 rows every second**.
- After 10 minutes, the replica is about **300,000 rows (roughly 45 seconds of writes) behind**.

Lag is not only "network delay". It is also about **speed**: how fast the replica can apply changes. That is why the feed reads moved to a **named replica sized for them**.

## Production war stories

**The failover that lost the last 4 seconds.** *(Illustrative, based on a common pattern.)* A team used asynchronous geo-replication. During an incident, they forced a failover. The new primary was 4 seconds behind. A few hundred orders that customers saw as confirmed did not exist after the switch.

**Lesson:**

- Know your **RPO** (how much data a failover can lose; [Chapter 11](#sd-multi-region)).
- Keep an **outbox or event log** that can replay lost writes ([Messaging, Chapter 3](#messaging-outbox)).
- When you have the choice, use **planned** failovers. They wait for replicas to catch up.

**The resharding that emptied every cache.** A team used `hash(userId) % 6` for six cache nodes. During a traffic spike, they added a seventh. Almost every key now pointed to a different node. The hit rate fell from 95% to near zero. The database behind the cache failed under the sudden load.

**Fix:** use consistent hashing with virtual nodes (about 1/7 of keys move, not 6/7). Never resize a cache cluster at the busiest time.

**Lesson:** `% N` is fine until N changes. And N always changes at the worst moment.

**The time-based shard key.** *(Illustrative.)* A team split an events table by `created_at` across monthly shards. All day, every write went to the **current month's** shard. The other eleven shards only answered old reads. The "sharded" system had one hot shard for writes.

**Fix:** split by a hash of a key with many different values. Keep time as a **second** level, or use a combined key like `hash(userId) + time`.

**Lesson:** a shard key that always grows sends all new writes to one place.

## Interview corner

Cover the answer and say your own one aloud first. The fourth question is Priya's evening on shard 6.

**Q: What's the difference between replication and partitioning?**
A: Replication **copies** the same data to several machines. This gives availability and read scaling. Partitioning **splits** data so each machine holds a part. This gives write and storage scaling. Real systems do both: each shard is also replicated.

**Q: A user posts and immediately can't see their post. Why, and how do you fix it?**
A: Their read went to an asynchronous replica that did not have the post yet (replication lag). The fix is read-your-writes. Read the user's own data from the primary. Or send their reads to the primary for a short time after a write. Or use version or session tokens, so a replica answers only when it has caught up.

**Q: Why use consistent hashing instead of hash mod N?**
A: With `% N`, changing N moves almost every key. That causes large data moves and cache misses. Consistent hashing moves only about 1/N of the keys. Virtual nodes make the spread even and the rebalancing smooth.

**Q (with the classic follow-up): Your consistent hashing ring works well, until one celebrity accounts for 40% of traffic on a single shard. How do you fix the hotspot without resharding the whole cluster?**
A: Hashing cannot split one key, so I treat the hot key in a special way.

- Cache her **reads** in Redis and at the edge. This is most of the load.
- **Salt** her write keys (`priya#0..#15`), so writes spread over several shards.
- Use **sharded counters** for likes and views.
- If needed, move her to a **dedicated shard** with a directory rule.

I also detect hot keys all the time, so next time this is automatic. Only the hot key's routing changes. Nothing else moves.

**Q: How would you choose a Cosmos DB partition key for a multi-tenant app where one tenant is 100 times bigger than the rest?**
A: I use a key with many values that matches the main queries. I use **hierarchical partition keys** (tenant, then user or document ID). Then a very large tenant can use many physical partitions, and queries by tenant still go only where needed. I watch the storage limit per logical partition and monitor RU use per partition.

More with follow-ups: [Tier 1](#sd-interview-tier1), [Tier 2](#sd-interview-tier2) and [Tier 3](#sd-interview-tier3).

## Check your understanding

**1. Replicas fixed reads at month 12. Why couldn't they fix writes in year 2?**

<details><summary>Answer</summary>

Every replica must apply every write. So copies share reads, but they never share writes. Only splitting the data (sharding) spreads writes across machines.

</details>

**2. Raju's like count goes from 120 to 117 on refresh. Which anomaly, and the simplest fix?**

<details><summary>Answer</summary>

It is a monotonic reads problem. The second read used an older replica. Give each user one fixed replica, for example by hashing the user ID.

</details>

**3. You add a ninth node to a cache cluster that uses `hash % 8`. What happens?**

<details><summary>Answer</summary>

About 8 in 9 keys now point to a different node. The hit rate drops sharply and the database behind takes the full load. Consistent hashing would move about 1 in 9.

</details>

**4. One creator is 40% of a shard's load. Why doesn't a better hash function help?**

<details><summary>Answer</summary>

A hash sends one key to one place. It cannot split a single key. Cache her reads, salt or shard her busy writes, or give her a dedicated shard.

</details>

**5. Fixed logical partitions plus a directory, or consistent hashing, for a sharded relational database?**

<details><summary>Answer</summary>

Fixed logical partitions plus a directory. Then resharding means moving whole partitions and changing directory entries. No keys are hashed again. Consistent hashing suits caches and routing in the client.

</details>

## Key takeaways

- **Replication copies; partitioning splits.** You will need both.
- **Single-leader** is the default. **Multi-leader** gives writes in each region, but you get conflicts. **Leaderless** gives availability, but you must tune quorums.
- **Async replicas lag.** Design every screen for this. Read-your-writes, monotonic reads and consistent prefix reads all have simple fixes.
- **The shard key is very hard to change later.** It needs many values, even **load**, use in queries, and stability.
- **Hashing spreads keys, not load.** Celebrities need special handling: cache, salt, split counters, or a separate shard.
- **Consistent hashing** moves about 1/N of keys on a change. **Virtual nodes** make the spread even. Never use `% N` for anything that grows.
- **Many logical partitions on fewer machines, plus a directory:** then resharding means moving whole partitions.
- On Azure, for relational data: **SQL read scale-out, Hyperscale named replicas, failover groups**. Or use **Cosmos DB** with careful partition keys, **hierarchical keys** for very large creators, and **session tokens** for read-your-writes.

## Next steps

- [Chapter 5 · SQL vs NoSQL and storage engines](#sd-storage-engines)
- [Chapter 7 · CAP, PACELC and consistency models](#sd-consistency)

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
- Microsoft Learn:
  "Partitioning and horizontal scaling in Azure Cosmos DB"; "Hierarchical partition keys";
  "Consistency levels in Azure Cosmos DB" (session tokens); "Service quotas" (per-partition limits);
  "Diagnose and troubleshoot hot partitions".
- Azure Architecture Center: "Sharding pattern"; "Data partitioning guidance"; "Data partitioning strategies".
