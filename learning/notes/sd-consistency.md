---
title: Chapter 7 · CAP, PACELC and consistency models
track: System Design
date: 2026-12-01
summary: Why network partitions are unavoidable, what CAP and PACELC really say, the full consistency spectrum from linearizability to eventual, quorums, and how to pick the right consistency for each feature on Azure Cosmos DB, Azure SQL and Redis.
---

## In short

Once your data lives in more than one place, **the copies can disagree**. A network partition will eventually cut them apart, and while it lasts you must choose: **refuse some requests (consistency) or answer with possibly stale data (availability)**. Even when the network is healthy, you trade **latency for consistency** on every request. The architect's job isn't to pick one answer for the whole system. It's to pick the **right consistency per feature**: strong for stock and money, relaxed for likes and view counts.

> **Related tracks:** [Databases in Depth: Ch 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency); [Databases in Depth: Ch 8 · Advanced Cosmos DB modelling and consistency levels](#db-cosmos-modeling).

## The scaling crisis

### 10 million users, and a Drop that sold 340 pairs of sneakers PulseStream didn't have

PulseStream has just passed **10 million users**. The app now runs in two Azure regions. **Central India** serves Kunal and the rest of South Asia, and **Southeast Asia** serves the fast-growing audience in Singapore, Jakarta and Manila. **Nikhil Bose** joined last week as SRE lead. On his first Friday, Ishaan Kapoor (co-founder and CEO) announces the biggest Drop yet: **Anushka Rathore's limited sneaker collaboration, 5,000 pairs, 8 p.m. India time**.

Earlier that month, to make the Drop page fast in both regions, an engineer had moved the "pairs remaining" counter into **Redis with active geo-replication**. Each region decrements its own copy, and the two copies sync with each other. It worked beautifully in every load test.

**19:58.** 4.1 million people are watching Anushka's live stream. The counter reads 5,000 in both regions.

Nikhil has the war-room dashboard on the big screen: two green regions, two identical counters, one countdown. Ishaan is on the stream's chat, typing "Two minutes!" in capitals. Nobody in the room has ever asked what happens to that counter if Mumbai and Singapore stop talking.

**20:00:00.** The Drop opens. Orders pour in at 30,000 per second.

**20:00:41.** A network provider has a routing problem between Singapore and Mumbai. Packets between the regions start dropping. Inside each region, everything is healthy. Health checks pass and both apps keep serving.

**20:00:41 – 20:02:10.** For 89 seconds, the two Redis copies can't talk to each other. Each region keeps decrementing **its own** counter, because that's exactly what it was built to do. Central India sells 3,580 pairs. Southeast Asia sells 1,760 pairs. Each region believes it's within the 5,000 limit.

**20:02:10.** The link recovers. The replicas merge their decrements, correctly, by the rules of the data type: 5,000 − 3,580 − 1,760 = **−340**.

Nikhil's dashboard shows a number that should be impossible: **pairs remaining: −340**.

> "How can stock be negative?" Ishaan asks, staring at the screen.
>
> "The counter did exactly what we told it to," Nikhil says. "Both regions stayed available while they couldn't talk to each other. Each accepted orders against stock it couldn't see the other region selling."
>
> Ira Deshpande, the CTO, rubs her eyes. "We chose availability for stock without knowing we'd made a choice."

There's a second, quieter oddity in the incident channel. Kunal posts a screenshot: Anushka's live stream shows **1.21 million likes** for him in Pune, while his cousin in Singapore sees **0.98 million**. Nobody cares about that one. It catches up within two minutes.

The 340 oversold orders cost PulseStream refunds, apology vouchers, and a very public thread from angry sneaker collectors.

The post-incident review comes down to one question you'll answer in this chapter:

> **For each piece of data, what must be true when the network breaks, and what are we willing to pay for it when it doesn't?**

Likes can drift for two minutes. Stock can't drift for a millisecond. The system had the **same** consistency for both, and that was the bug.

## The core mechanism in plain English

### Why network partitions are unavoidable

A **network partition** is any situation where some nodes can't communicate with others, while each side is still running. People imagine a backhoe cutting a cable. That happens, but the everyday causes are far more mundane:

| Cause | What it looks like |
|---|---|
| Cable cut, router or switch failure | Region-to-region or zone-to-zone link drops |
| Routing problem at a network provider | Packets silently dropped between two places, like the PulseStream incident |
| Misconfigured firewall rule or NSG | One service can no longer reach the database, but everything else can |
| A long garbage-collection pause | A node "freezes" for 10 seconds; to everyone else it's unreachable, then it wakes up thinking nothing happened |
| A saturated network card or DNS failure | Requests time out; you can't tell "slow" from "dead" |
| A VM paused for live migration | Same as a GC pause, but caused by the host |

> **Aha!** From inside a node, **a slow network, a dead peer and a partition all look identical**: you sent a message and no reply came back. You can't wait forever, so at some timeout you must decide what to do. That decision is the whole of CAP.

In a single data centre, partitions are rare. Across zones and regions they're a matter of when, not if. **If your data is replicated, you will face partitions.** So "partition tolerance" isn't really optional. The real question is what you do while one is happening.

**The everyday analogy:** a wedding party split across two banks of a river when the only bridge closes. Both halves keep celebrating, and each half can only guess what the other is doing. Where the analogy breaks: wedding guests can shout across the water; replicas can't tell a closed bridge from an empty far bank.

**A worked example:** at 20:00:41 the Southeast Asia API sends a replication message to Central India and waits. Its timeout is 2 seconds (illustrative). After 2 seconds it knows only "no reply". Central India might be down, slow, or perfectly healthy and selling sneakers. Every choice it makes from here (keep selling, stop selling, wait) is a CAP choice, made with no new information.

> **Boundary check:** partitions aren't always clean cuts. They can be **partial** (A reaches B, B reaches C, A can't reach C) or **asymmetric** (A's messages reach B, but not the replies). Designs that assume "two clean halves" break in exactly these shapes, so test with fault injection, not just by switching a region off.

**Edge cases and exceptions:**

- **The paused node wakes up.** After a 10-second GC pause, a former leader may still believe it's in charge and write. Fencing tokens stop it ([Chapter 9: fencing](#sd-coordination/h-part-b-distributed-locks-and-why-they-re-harder-than-they-look)).
- **Healthy health checks.** Each region's own probes passed throughout the incident. Health checks that never cross the partition can't see it; alert on replication lag too.

### CAP, stated correctly

Eric Brewer's **CAP theorem** (a conjecture in 2000, proved by Gilbert and Lynch in 2002) is often taught as "pick two of Consistency, Availability and Partition tolerance". That framing is misleading. Here's the accurate version:

> **When a network partition happens, a replicated system must choose between consistency and availability.**

The definitions matter:

- **C (consistency)** in CAP means **linearizability**: every read sees the most recent completed write, as if there were only one copy of the data.
- **A (availability)** means **every request to a non-failing node gets a non-error response**, eventually.
- **P (partition tolerance)** means the system keeps working, in some defined way, when messages between nodes are lost.

Since partitions will happen, the choice is really **C or A, during a partition**:

**In plain English:** when copies of your data can't reach each other, each copy either stops answering (so it can't be wrong) or keeps answering (so it might be wrong). There's no third option that is both always right and always open.

**The everyday analogy:** two branches of a bank share one ledger by phone, and the line goes dead. Branch B can refuse withdrawals until the line is back (consistent), or pay out and sort it out later (available). If a customer drains the account at both branches at once, only the first choice protects the bank.

```mermaid
flowchart TB
  P["A network partition splits replicas<br/>into two groups that can't talk"]
  Q{"A write or read arrives<br/>on the minority side"}
  CP["CP choice<br/>Refuse or wait:<br/>return an error or time out"]
  AP["AP choice<br/>Answer anyway:<br/>accept the write or serve a stale read"]
  CPR["Result: never wrong,<br/>but some users see errors"]
  APR["Result: always answers,<br/>but replicas diverge and must be<br/>reconciled later"]
  P --> Q
  Q -->|"protect correctness"| CP --> CPR
  Q -->|"protect uptime"| AP --> APR
```

Two clarifications save a lot of confusion in interviews:

1. **CAP says nothing about the system when the network is healthy.** A "CP" system can be perfectly available 99.99% of the time.
2. **CAP is about one piece of data, not a whole product.** PulseStream can be CP for stock and AP for likes. Most real products mix both.

> **Boundary check:** CAP's "availability" is strict: **every** non-failing node must answer. Very few real systems meet it, and CAP says nothing about latency, multi-object transactions or partial failures. Use CAP to name the choice during a partition; use PACELC and the consistency models below to design the rest.

> **Mini-challenge:** Ira says, "We'll be CA: we run in one region, so partitions can't happen." What's wrong with that?

<details><summary>Answer</summary>

Partitions still happen inside one region: between zones, between an app and its database, during a GC pause or a VM live migration. Once data is replicated, you don't get to drop P. A single-node database avoids the choice only by having no replicas, and it pays in availability when that node dies.

</details>

> **Aha!** The PulseStream stock counter was **AP**: both regions stayed available and both accepted writes. An AP stock counter **must** oversell during a partition. That's not a bug in Redis; it's the definition of AP.

### CP vs AP in real life

| | CP during a partition | AP during a partition |
|---|---|---|
| What the minority side does | Refuses writes (and often reads), or blocks until the partition heals | Keeps accepting reads and writes locally |
| What users see | Errors or timeouts for some users | Everything works, but some data is stale or conflicting |
| What happens after the partition | Nothing to fix: there was only ever one truth | Replicas must **reconcile**: merge, pick a winner, or ask a human |
| Typical examples | A single-leader database with synchronous failover; consensus systems like etcd and ZooKeeper; Spanner; Cosmos DB with strong consistency | Dynamo-style stores (Cassandra, Riak) in their default modes; DNS; multi-region write setups with last-writer-wins; CRDT-based caches |
| PulseStream data that needs it | Drop stock, payments, creator payout balances, username uniqueness | Likes, view counts, follower counts, "trending" lists, feed contents |

**How PulseStream chose after the incident:**

- **Drop stock: CP.** If the regions can't agree, a buyer in the cut-off region sees "Checkout temporarily unavailable, retrying…" rather than buying a pair that doesn't exist. Selling 5,000 pairs a few seconds slower is fine. Selling 5,340 is not.
- **Likes and views: AP.** If the regions can't talk, each keeps counting and they merge later. Nobody is harmed by a like count that's 2% off for two minutes.
- **Usernames: CP.** Two people must never claim `@anushka` in two regions at once.
- **Comments: AP, but with ordering rules.** Comments keep flowing during a partition, but a reply must never appear before the comment it replies to (that's causal consistency, coming up shortly).

> **Watch out!** A system can be **neither** C nor A. Many real databases, during some failures, both return errors *and* serve stale data. "CP" and "AP" are labels for a design intention, not guarantees printed on the box. Kleppmann's essay "Please stop calling databases CP or AP" is worth reading for exactly this reason.

**A worked example: the same 89 seconds, replayed as CP.** Stock lives in one write authority in Central India. At 20:00:41, Southeast Asia's checkout calls can't reach it, so for 89 seconds those buyers see "Checkout temporarily unavailable, retrying…". Central India keeps selling. At 20:02:10 the link heals, the waiting Southeast Asia buyers retry, and stock reaches **exactly 0**. The cost: 89 seconds of frustration in one region. The saving: 340 refunds, 340 vouchers and one very public thread.

> **Boundary check:** "CP" doesn't mean everyone gets errors. Only the side that can't reach the write authority, or the majority, refuses. And with only **two** replicas there's no majority, so someone must be designated in advance as the side that keeps working. That's why consensus systems run three or five nodes.

**Edge cases and exceptions:**

- **Reads on the cut-off side.** CP for writes doesn't force CP for reads. Southeast Asia can still show a slightly stale "Only 12 left!" banner while refusing checkout.
- **Retries after the heal.** The refused buyers all retry at once when the link returns. Use jittered backoff and the waiting room from the [flash-sale case study](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery), or the heal itself becomes a stampede.

> **Mini-challenge:** PulseStream has two regions and wants CP stock with automatic failover. During a partition, how does each region know whether it should keep selling?

<details><summary>Answer</summary>

With two regions, neither can tell "the other is dead" from "the link is cut", so automatic failover risks both selling. Either keep a single write authority with **manual** failover, or add a third tie-breaker (a witness or third replica) so a majority of two out of three decides who keeps writing.

</details>

### PACELC: the trade-off you pay every single day

Partitions are rare. **Latency is constant.** Daniel Abadi's **PACELC** extends CAP to cover the normal case:

> **If there is a Partition (P), choose Availability (A) or Consistency (C); Else (E), when the system is running normally, choose Latency (L) or Consistency (C).**

Why is there a latency-consistency trade-off with no partition at all? Because **strong consistency requires coordination**. Before confirming a write, the leader must hear back from other replicas. Before answering a read, it must be sure no newer write exists elsewhere. Coordination means waiting for messages, and messages between regions travel at the speed of light in fibre, about **5 ms per 1,000 km one way**. Mumbai to Singapore is roughly 3,900 km of straight-line distance, and real fibre routes are longer. That's tens of milliseconds per round trip, **on every strongly consistent operation**.

**In plain English:** CAP is about the bad day. PACELC adds the ordinary day: even with a perfect network, guaranteeing freshness means waiting for other copies to agree, and that wait costs time on every request.

**The everyday analogy:** agreeing to text your partner before any purchase. When the phone network is down, you either buy nothing or buy and explain later (PAC). On a normal day, every coffee still waits for a reply (ELC).

**A worked example:** Kunal likes a post: the like goes to the nearest replica and returns in about 2 ms (EL). Two seconds later he buys a pair of sneakers from Pune: checkout waits for the one write authority to confirm (EC). From Singapore, the same purchase pays a cross-region round trip, tens of milliseconds, before "Order placed" appears.

```mermaid
flowchart TB
  START["Is the network partitioned right now?"]
  PYES["Yes: a partition"]
  PNO["No: normal operation"]
  PA["PA: stay available,<br/>accept divergence"]
  PC["PC: stay consistent,<br/>refuse some requests"]
  EL["EL: answer fast<br/>from the nearest replica"]
  EC["EC: wait for coordination<br/>to guarantee freshness"]
  START --> PYES
  START --> PNO
  PYES --> PA
  PYES --> PC
  PNO --> EL
  PNO --> EC
```

A careful classification of well-known systems in their **default** configurations (almost all are tunable, so treat this as a starting point, not gospel):

| System, default configuration | During a partition | Else, normally | Label |
|---|---|---|---|
| Amazon's Dynamo (the 2007 paper), Cassandra, Riak | Available | Low latency | **PA/EL** |
| Google Bigtable, HBase | Consistent | Consistent | **PC/EC** |
| Google Spanner | Consistent | Consistent (pays latency for coordination) | **PC/EC** |
| A single-leader SQL database with synchronous replicas | Consistent | Consistent | **PC/EC** |
| MongoDB (Abadi's original classification, default settings of the time) | Available | Consistent | **PA/EC** |
| Yahoo PNUTS (Abadi's example) | Consistent | Low latency | **PC/EL** |
| Azure Cosmos DB with **strong** consistency | Consistent | Consistent | **PC/EC** |
| Azure Cosmos DB with **session** or **eventual** consistency | Available | Low latency | **PA/EL** |

> **Aha!** Cosmos DB appears twice because **you choose**. That's the modern pattern: one database, tunable consistency, and the architect picks per account and even per request. The question "is Cosmos DB CP or AP?" has no single answer. The answer is "which consistency level did you configure?"

> **Boundary check:** PACELC labels describe **defaults**. A PA/EL store can be configured into EC for some operations, and the reverse. Ask what each **operation** pays, not what the product page says.

### The consistency spectrum

"Consistent" isn't a yes/no property. There's a whole spectrum of guarantees, from "behaves exactly like one copy" to "will agree… someday". Stronger guarantees cost more latency and availability. Weaker ones are cheaper and faster but push complexity into your application.

```mermaid
flowchart TB
  L["Linearizable - strong<br/>One copy, real-time order"]
  S["Sequential<br/>One total order, not real time"]
  C["Causal<br/>Cause before effect, for everyone"]
  SG["Session guarantees<br/>Read-your-writes, monotonic reads,<br/>monotonic writes"]
  CPX["Consistent prefix<br/>Never see writes out of order"]
  E["Eventual<br/>Replicas converge when writes stop"]
  L --> S --> C --> SG --> CPX --> E
  NOTE["Higher up: more coordination, more latency,<br/>less availability during partitions"]
  NOTE -.- L
```

The arrows go from stronger to weaker. Let's walk through each, with a timeline and a PulseStream example.

**In plain English:** each model is a promise about which values a read is allowed to return. Stronger promises rule out more surprises and cost more waiting.

**A worked example: one thread, six promises.** Kunal, in Pune, posts "Where can I buy these?" and, a second later, "Never mind, found the link". His cousin in Singapore reads the thread 300 ms after the reply.

| Model | What the cousin may see |
|---|---|
| Linearizable | Both messages, in order |
| Causal | Nothing, the question alone, or both; **never** the reply alone |
| Kunal's session guarantees | Only Kunal is promised anything; the cousin may see any mix |
| Consistent prefix | A prefix in write order: nothing, the question, or both |
| Eventual | Anything, including the reply alone, until it converges |

#### 1. Linearizability (strong consistency)

**The guarantee:** the system behaves as if there's **a single copy** of the data, and every operation takes effect at one instant between its start and its end. Once a write completes, **every** later read, from anywhere, returns that value or a newer one.

**The analogy:** a single whiteboard in a single room. There's only one board; when you write on it, everyone who looks afterwards sees what you wrote.

```mermaid
sequenceDiagram
  participant A as Buyer in Pune
  participant DB as Stock - linearizable
  participant B as Buyer in Singapore
  A->>DB: Buy last pair - stock 1 to 0
  DB-->>A: Confirmed at 20:00:05.120
  B->>DB: Read stock at 20:00:05.200
  DB-->>B: 0 - sold out
  Note over A,B: Any read that starts after the write finished must see it
```

**What it costs:** every write must be coordinated with enough replicas that no later read can miss it. Across regions, that's cross-region round trips on every write and often every read. During a partition, the minority side must refuse requests.

**PulseStream uses it for:** Drop stock, payment state, username claims, creator payout balances.

#### 2. Sequential consistency

**The guarantee:** all operations appear in **one total order** that every observer agrees on, and that order respects each client's own program order. Unlike linearizability, it doesn't have to respect **real time** across different clients.

**The analogy:** a TV replay of a match. Everyone sees the same events in the same order, but some viewers are watching a few seconds behind live.

**Where it shows up:** it's mostly a theoretical stepping stone, and the model CPU memory models are described against. You'll rarely choose it explicitly for a database, but it explains why "everyone agrees on the order" and "everyone sees it immediately" are two different promises.

#### 3. Causal consistency

**The guarantee:** if one operation **could have influenced** another (A happened before B and B might depend on A), everyone sees A before B. Operations with no causal link (**concurrent** ones) may be seen in different orders by different people.

**The analogy:** a conversation thread. Everyone must see a question before its answer. Two unrelated threads can interleave differently for different readers, and that's fine.

```mermaid
sequenceDiagram
  participant K as Kunal
  participant R as Replica Singapore
  participant V as Viewer in Manila
  K->>R: Comment 1 - Where can I buy these?
  K->>R: Reply 2 - Never mind, found the link
  R-->>V: Shows comment 1, then reply 2
  Note over K,V: Causal: reply 2 depends on comment 1, so nobody may see it first
```

**What goes wrong without it:** a viewer sees "Never mind, found the link" with no question above it, or a reply to a comment that apparently doesn't exist yet.

**What it costs:** tracking dependencies (with version vectors or similar metadata, see [Chapter 9](#sd-coordination)) but **no global coordination**. Causal consistency is the strongest model that can remain available during a partition, which makes it very attractive.

**PulseStream uses it for:** comment threads, DM conversations (a reply must never arrive before the message it answers).

#### 4. Session guarantees: read-your-writes, monotonic reads, monotonic writes

These are promises made **to one client (one session)**, not to the whole world. They're cheap, and they fix the most visible user complaints.

- **Read-your-writes:** after you write something, **you** always see it. Other people might not yet.
- **Monotonic reads:** once you've seen a value, you never see an **older** one later. Time never goes backwards for you.
- **Monotonic writes:** your writes are applied in the order you made them.

**The classic bug without read-your-writes:** Kunal changes his profile photo, the page refreshes, the read goes to a lagging replica, and the old photo comes back. He changes it again. Now there are two update requests and a confused user. This is exactly the "I posted but can't see my post" crisis from [Chapter 4](#sd-replication-sharding).

**The classic bug without monotonic reads:** Kunal refreshes the comments twice. The first refresh hits an up-to-date replica and shows 50 comments. The second hits a lagging replica and shows 47. Three comments "vanished".

```mermaid
sequenceDiagram
  participant K as Kunal
  participant LB as Load balancer
  participant R1 as Replica 1 - up to date
  participant R2 as Replica 2 - 3 seconds behind
  K->>LB: Refresh comments
  LB->>R1: Read
  R1-->>K: 50 comments
  K->>LB: Refresh again
  LB->>R2: Read
  R2-->>K: 47 comments - time went backwards
  Note over K,R2: Monotonic reads would pin Kunal to replica 1 or make R2 wait
```

**PulseStream uses session guarantees for:** profile edits, a user's own posts and comments, settings, and the user's own cart.

#### 5. Consistent prefix

**The guarantee:** readers see writes **in the order they were written**, never a later write without the earlier ones. You might be behind, but you never see a gap or a reordering.

**The analogy:** reading a book with some pages not yet printed. You might be on chapter 3 while the author is on chapter 5, but you'll never read chapter 5 before chapter 3.

**Example:** order status goes `Placed → Paid → Shipped`. Without consistent prefix, a reader might see `Shipped` and then `Paid`.

#### 6. Eventual consistency

**The guarantee:** if writes stop, **all replicas will eventually converge** to the same value. That's the whole promise. It says nothing about how long "eventually" is, or what you'll see in the meantime.

**The analogy:** gossip spreading round an office. Everyone will hear the news eventually, in no particular order.

**What it costs:** almost nothing in coordination. The cost moves into your application: you must tolerate stale reads, out-of-order reads, and resolve conflicting writes.

**PulseStream uses it for:** like counts, view counts, follower counts, trending lists, analytics dashboards.

#### The spectrum in one table

| Model | Guarantees | Cost and coordination | Available during a partition? | PulseStream feature |
|---|---|---|---|---|
| Linearizable | One copy, real-time order | Highest: cross-replica round trips on writes and reads | No (minority side must refuse) | Drop stock, payments, usernames |
| Sequential | One global order, not real time | High | No | Rarely chosen directly |
| Causal | Cause before effect | Moderate: dependency metadata, no global coordination | Yes | Comment threads, DMs |
| Read-your-writes, monotonic reads | Per-session freshness and no time travel | Low: track a session token | Yes (within the session's rules) | Profile, own posts, cart |
| Consistent prefix | No reordering | Low | Yes | Order status timelines |
| Eventual | Converges when writes stop | Lowest | Yes | Likes, views, follower counts |

> **Try this yourself:** take your current product and list ten pieces of data. For each, ask: "What's the worst thing that happens if a user sees a value that's 5 seconds old? What if two regions accept conflicting writes?" You'll usually find two or three items that need strong consistency and seven or eight that don't.

> **Boundary check:** these models describe what reads may **return**, not whether data survives. An eventually consistent store can be very durable, and a linearizable one can lose data if its single copy dies before replicating. Durability and consistency are separate questions.

**Edge cases and exceptions:**

- **One user, two devices.** Session guarantees belong to a **session**, usually one SDK client or token. Kunal's phone and laptop are different sessions unless you share the token server-side.
- **Guarantees per key.** Many stores give ordering per partition key only. Two comments stored under different keys can still appear in either order.

> **Mini-challenge:** Name the missing guarantee for each bug. (a) Kunal likes a post, refreshes, and the like is gone. (b) An order shows `Shipped`, then `Paid`. (c) Viewers see "found the link" with no question above it.

<details><summary>Answer</summary>

(a) Read-your-writes (or monotonic reads if he had already seen it). (b) Consistent prefix. (c) Causal consistency: the reply depends on the question, so nobody may see it first.

</details>

### Isolation levels are not consistency models

This trips up even senior engineers. **Consistency models** (above) describe how **replicas** agree with each other. **Isolation levels** describe how **concurrent transactions** on the same data interact. They're different axes. A single-node database has no replicas but still has isolation levels.

**In plain English:** isolation is about two people editing at the **same time**; consistency is about copies being **in different places**. You can have perfect replicas and still lose an update, or one replica and still see weird interleavings.

**The everyday analogy:** a shared family calendar. Consistency asks whether everyone's phone shows the same calendar. Isolation asks what happens when two people book the last free Saturday at the same moment.

| Isolation level | Prevents | Still allows |
|---|---|---|
| **Read uncommitted** | Almost nothing | Dirty reads (seeing uncommitted data) |
| **Read committed** | Dirty reads and dirty writes | Non-repeatable reads, lost updates, write skew |
| **Repeatable read** (SQL standard) | Non-repeatable reads | Phantoms (in the standard's definition), write skew |
| **Snapshot isolation** | Dirty reads, non-repeatable reads, read skew | **Write skew** |
| **Serializable** | All of the above | Nothing: transactions behave as if run one at a time |

Three anomalies worth knowing by name, with PulseStream examples:

- **Dirty read:** a Drop dashboard reads stock from a transaction that later rolls back, showing a number that never existed. Read committed prevents this.
- **Lost update:** two moderators load a creator's profile, each edits a different field, and each saves the whole document. The second save silently overwrites the first. Fix with an atomic update, `SELECT … FOR UPDATE`/`UPDLOCK`, or **optimistic concurrency with an ETag** (shown later).
- **Write skew:** PulseStream requires **at least one moderator on duty** for every live stream. Two moderators each check "2 on duty", each decides it's safe to sign off, and each updates **their own** row. Both transactions are valid alone; together they leave **zero** moderators. Snapshot isolation allows this because the two transactions wrote different rows. Fix with serializable isolation, or by locking the rows you read (`UPDLOCK`), or by materialising the conflict into a single row both must update.

> **Aha!** "Serializable" (an isolation level) and "linearizable" (a consistency model) sound alike and are often confused. Serializable is about **transactions** looking as if they ran one at a time, in *some* order. Linearizable is about **single objects** looking like one copy in *real-time* order. A system can have one without the other; Spanner advertises both, which is called **strict serializability**.

> **Boundary check:** isolation level names aren't portable. PostgreSQL's `REPEATABLE READ` is snapshot isolation, and Oracle's `SERIALIZABLE` has historically been snapshot isolation too, so it allows write skew. Check which anomalies your engine actually prevents ([isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow)).

**Edge cases and exceptions:**

- **Serializable can still fail.** It prevents anomalies by blocking or aborting one transaction. Your code must retry serialization failures and deadlock victims.
- **Invariants spanning two stores** (a SQL row and a Cosmos DB item) get no isolation at all. Keep each invariant inside one store.

> **Mini-challenge:** Each 21:00 live slot allows three creators. Two creators book at 20:59:59. Each transaction counts "2 booked", sees room, and inserts its **own** booking row. Under snapshot isolation, what happens, and name two fixes.

<details><summary>Answer</summary>

Both commit and the slot has four creators: write skew, because the transactions wrote different rows. Fix it with serializable isolation (or `UPDLOCK` on the rows read), or by materialising the conflict: a `SlotCapacity` row both must conditionally decrement, exactly like Drop stock.

</details>

### Quorums: N, R and W

How do leaderless (Dynamo-style) systems give you a dial between consistency and speed? With **quorums**.

**In plain English:** write to a few copies, read from a few copies, and make sure the two groups always share at least one member. That shared member carries the latest value.

**The everyday analogy:** three friends were at a party. If you always tell two of them the news and always ask two of them later, at least one person you ask heard it.

- **N** = the number of replicas that store each piece of data (say, 3).
- **W** = how many replicas must acknowledge a **write** before it's confirmed.
- **R** = how many replicas must answer a **read** before it returns.

**The rule:** if **R + W > N**, every read set **overlaps** every write set in at least one replica. So at least one replica you read from has the latest confirmed write, and with version numbers you can pick it.

```text
N = 3 replicas: [A] [B] [C]

Write with W = 2   ->  lands on  [A] [B]
Read  with R = 2   ->  asks      [B] [C]
                        overlap:  [B]  has the new value

R + W = 4 > N = 3  ->  overlap guaranteed
```

**The algorithm in plain words (a quorum read):**

1. Send the read to all N replicas (or to R of them).
2. Wait for R replies.
3. Each reply carries a version (a timestamp or version vector).
4. Return the value with the newest version.
5. If some replicas returned older versions, send them the newest value in the background (**read repair**).

Common settings and their character:

| N, W, R | R + W > N? | Behaviour |
|---|---|---|
| 3, 2, 2 | Yes (4 > 3) | The balanced default: tolerates one slow or dead replica for both reads and writes |
| 3, 3, 1 | Yes (4 > 3) | Fast reads, slow and fragile writes (all replicas must be up to write) |
| 3, 1, 3 | Yes (4 > 3) | Fast writes, slow and fragile reads |
| 3, 1, 1 | No (2 > 3 is false) | Fastest and most available, but reads may miss recent writes: eventual |

> **Watch out!** R + W > N gives you a **much stronger** read, but it's **not** automatically linearizable. Concurrent writes, failed writes that landed on fewer than W replicas, clock-based conflict resolution and sloppy quorums can all break it. Dynamo-style quorums are best described as "usually fresh", not "strong".

**A worked example: a failed write that appears and disappears.** N = 3, W = 2, R = 2. A write of version 2 reaches replica A, but B and C time out, so the client is told "failed". Reader 1 asks A and B, gets versions 2 and 1, and returns 2. A moment later, before read repair reaches B, Reader 2 asks B and C and gets version 1. A "failed" write was visible, then invisible: fine for likes, unacceptable for stock.

**Edge cases and exceptions:**

- **Last-writer-wins by clock.** Two concurrent writes are resolved by timestamp, and clock skew picks the loser, silently. Use version vectors or CRDTs where both writes matter ([Chapter 9: clocks](#sd-coordination/h-part-e-clocks-you-can-t-trust)).
- **Tail latency.** A quorum waits for the R-th or W-th reply, so one slow replica in every quorum sets your p99.

> **Mini-challenge:** With N = 5, which W and R let reads and writes both survive two dead replicas while still overlapping?

<details><summary>Answer</summary>

W = 3 and R = 3: 3 + 3 = 6 > 5, and each needs only three of five live replicas.

</details>

#### Sloppy quorums and hinted handoff

What if two of the three "home" replicas for a key are unreachable? A **strict** quorum refuses the write. A **sloppy quorum** accepts it on **other** healthy nodes that aren't the key's usual home, so the system stays available. Those stand-in nodes keep a **hint**: "this really belongs to replica B". When B comes back, the hint is **handed off** to it (**hinted handoff**).

Great for availability. The catch: during the outage, a read using the normal home replicas may not overlap the stand-in nodes at all, so **R + W > N no longer guarantees anything**.

#### Read repair and anti-entropy

Replicas drift. Two mechanisms pull them back together:

1. **Read repair:** when a read sees replicas disagree, it writes the newest value back to the stale ones. Cheap, but data that's never read never gets repaired.
2. **Anti-entropy:** a background process compares replicas and copies missing data. Comparing millions of keys one by one is expensive, so Dynamo-style systems use **Merkle trees**: a tree of hashes where each parent is the hash of its children. Two replicas compare root hashes; if equal, they're identical. If not, they walk down only the branches whose hashes differ, and quickly find the few keys that need syncing.

```mermaid
flowchart TB
  ROOT["Root hash<br/>differs between replicas"]
  L["Left half hash<br/>same on both: skip"]
  R["Right half hash<br/>differs: descend"]
  RL["Keys 500-749<br/>same: skip"]
  RR["Keys 750-999<br/>differs: sync these keys only"]
  ROOT --> L
  ROOT --> R
  R --> RL
  R --> RR
```

### Tunable consistency

Systems like Cassandra let you choose per query: `ONE`, `QUORUM`, `LOCAL_QUORUM` (a quorum within the local region only), `ALL`. Cosmos DB offers five named levels per account, which you can weaken per request. This is the modern reality: **consistency is a per-operation decision**, made by the architect, written down, and enforced in code.

> **Boundary check:** `LOCAL_QUORUM` is strong only **within** a region. Across regions it's asynchronous, so two regions can still accept conflicting writes. Tunable consistency is a dial per operation, not a guarantee for the whole system.

## Trade-offs and alternatives

### Strong consistency (linearizable)

| | |
|---|---|
| **Why** | The data must never be wrong, even briefly: money, stock, uniqueness, locks |
| **When to use** | Writes that check-then-act ("is there stock? then sell"), unique constraints, financial ledgers, leader election |
| **When NOT to use** | High-volume counters, feeds, analytics, anything users read far from where it's written |
| **Advantages** | Simple mental model; no reconciliation code; no "impossible" states |
| **Disadvantages** | Higher latency (cross-replica coordination); reduced availability during partitions; lower throughput |
| **Hidden costs** | Cross-region strong consistency multiplies write latency by distance; in Cosmos DB, strong and bounded staleness reads cost about **twice the RUs** of weaker levels; teams start "temporarily" weakening it under load |

### Causal and session consistency

| | |
|---|---|
| **Why** | Users must never see effects before causes, or lose their own writes |
| **When to use** | User-generated content, conversations, profiles, carts: the vast majority of user-facing data |
| **When NOT to use** | Data where **other** users must see changes instantly and atomically (stock, auctions) |
| **Advantages** | Fixes the most visible user complaints at low cost; stays available during partitions |
| **Disadvantages** | Session tokens must be carried across stateless servers; other users can still see stale data |
| **Hidden costs** | Lost session tokens silently downgrade you to eventual; debugging "why did Kunal see old data" needs request tracing |

### Eventual consistency

| | |
|---|---|
| **Why** | Maximum availability, lowest latency, cheapest |
| **When to use** | Counters, metrics, caches, search indexes, recommendations, feeds |
| **When NOT to use** | Anything with a check-then-act invariant (balances, stock, uniqueness) |
| **Advantages** | Writes accepted anywhere; reads from the nearest replica; survives partitions |
| **Disadvantages** | Stale and out-of-order reads; concurrent writes conflict and must be resolved |
| **Hidden costs** | Conflict-resolution code (last-writer-wins silently drops data); user confusion; "eventually" can be minutes during incidents |

### Quorums (leaderless)

| | |
|---|---|
| **Why** | Tune the consistency-latency dial per operation without a single leader |
| **When to use** | Very high write availability across many nodes; tolerance of individual node failures |
| **When NOT to use** | When you need true linearizability or multi-key transactions |
| **Advantages** | No leader failover; reads and writes keep working with some replicas down |
| **Disadvantages** | R + W > N isn't strong in all cases; conflict resolution still needed |
| **Hidden costs** | Read repair and anti-entropy traffic; tail latency follows the slowest replica in each quorum |

### How to choose: the rule

> **Default to session consistency.** Upgrade to **strong** only for data with a check-then-act invariant. Downgrade to **eventual** for counters and derived data. Write the choice down per entity, and enforce it in code with conditional writes, not hope.

| PulseStream feature | Consistency | Why |
|---|---|---|
| Drop stock | **Strong** (single write authority, conditional decrement) | Overselling costs money and trust |
| Payments and refunds | **Strong** (Azure SQL transactions) | Money |
| Creator payout balance | **Strong** | Money |
| Username claim | **Strong** (unique constraint in one write region) | Two users can't own `@anushka` |
| User's own profile, posts, cart | **Session** | Must see your own writes; others can lag briefly |
| Comment threads, DMs | **Causal / session + ordering** | Replies must never precede what they answer |
| Order status timeline | **Consistent prefix** at minimum | Never show `Shipped` before `Paid` |
| "Only 12 left!" banner | **Bounded staleness** (or eventual with a short cache) | Slightly stale is fine; checkout re-checks strongly |
| Likes, views, follower counts | **Eventual** | Approximate is acceptable; volume is huge |
| Trending list, analytics | **Eventual** | Derived data, recomputed constantly |

> **Aha!** Notice "Only 12 left!" is weak, while checkout is strong. **Display** and **decision** can use different consistency for the same data. Show the cheap, slightly stale number; enforce the invariant with a strongly consistent conditional write at the moment of purchase.

> **Mini-challenge:** Pick a level for each new feature: (a) gift-card balances, (b) the "typing…" indicator in DMs, (c) whether **you** follow a creator, on your own screen, (d) a creator's weekly earnings chart.

<details><summary>Answer</summary>

(a) Strong, with a conditional write: it's money. (b) Eventual: it's gone in seconds anyway. (c) Session: you must see your own follow. (d) Eventual or bounded staleness with a "last updated" time; the payout itself is strong and separate.

</details>

## The Azure blueprint and code

### The PulseStream consistency map on Azure

```mermaid
flowchart TB
  subgraph EDGE["Edge"]
    FD["Azure Front Door"]
  end
  subgraph APP["Both regions"]
    API["PulseStream API"]
  end
  subgraph STRONG["Strong - single write authority"]
    SQL["Azure SQL Hyperscale<br/>Payments, payouts, Drop stock"]
  end
  subgraph SESSION["Session - Cosmos DB, multi-region"]
    COS["Cosmos DB<br/>Profiles, posts, comments, carts"]
  end
  subgraph EVENTUAL["Eventual"]
    RED["Azure Managed Redis<br/>Like and view counters"]
    SRCH["Azure AI Search<br/>Search index"]
  end
  FD --> API
  API -->|"conditional writes"| SQL
  API -->|"session tokens"| COS
  API -->|"increment, merge later"| RED
  COS -.->|"change feed"| SRCH
```

### Cosmos DB's five consistency levels

Cosmos DB sets a **default consistency level on the account** and lets each request **weaken** (never strengthen) it. Here's what each level means in practice. Check Microsoft Learn for the current details, especially for multi-region accounts.

**In plain English:** you pick one default for the whole account, and each request may ask for **less** consistency, never more. The five levels are the spectrum above, packaged as settings.

| Level | Guarantee for readers | Typical cost and constraints | Good for |
|---|---|---|---|
| **Strong** | Linearizable: reads see the latest committed write | Writes coordinate across regions; reads cost about twice the RUs; not available with multi-region writes; restrictions for regions very far apart (check the docs) | Single-item invariants when you can't use SQL |
| **Bounded staleness** | Reads lag writes by at most K versions or T seconds, with consistent prefix | Reads cost about twice the RUs; you choose K and T | "Nearly fresh" displays, global leaderboards with a freshness promise |
| **Session** (default) | Read-your-writes, monotonic reads and writes, consistent prefix **within a session** | Normal RU cost; needs the session token | Most user-facing data |
| **Consistent prefix** | No out-of-order reads; may lag | Normal RU cost | Timelines, status histories |
| **Eventual** | Converges eventually; may read out of order | Lowest latency and cost | Counters, non-critical reads |

> **Watch out!** **Strong** and **multi-region writes** don't mix in Cosmos DB. If you enable writes in several regions, you're choosing availability and low write latency, and you must handle conflicts (last-writer-wins on a property, or a custom merge procedure). That's [Chapter 11](#sd-multi-region) territory.

> **Boundary check:** bounded staleness keeps its promise by slowing writers: when replicas fall too far behind, Cosmos DB throttles writes rather than break the bound (check the docs for current behaviour). That's PACELC in a setting: you bought freshness with availability.

**Edge cases and exceptions:**

- **Session without a token.** A request that carries no session token gets no read-your-writes, even on a Session account. It quietly behaves like a weaker level.
- **Changing the default.** Weakening the account default changes every client that doesn't override it. Treat it as a migration, not a setting tweak.

> **Mini-challenge:** Ira asks for Strong consistency **and** multi-region writes, "so we get both". What do you tell her?

<details><summary>Answer</summary>

Cosmos DB doesn't allow it: multi-region writes and Strong don't mix. Keep Strong-style invariants in one write region (or in Azure SQL), and use multi-region writes only for data whose conflicts you're happy to merge.

</details>

Bicep for the PulseStream account (shape only; check the current API version):

```bicep
resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: 'cosmos-pulse-prod'
  location: 'centralindia'
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    consistencyPolicy: {
      defaultConsistencyLevel: 'Session'
      // For BoundedStaleness you would also set:
      // maxStalenessPrefix: 100000
      // maxIntervalInSeconds: 300
    }
    enableMultipleWriteLocations: false   // one write region keeps conflicts away
    enableAutomaticFailover: true
    locations: [
      { locationName: 'centralindia', failoverPriority: 0, isZoneRedundant: true }
      { locationName: 'southeastasia', failoverPriority: 1, isZoneRedundant: true }
    ]
    disableLocalAuth: true                 // Entra ID only
  }
}
```

### Session tokens across stateless servers

The Cosmos DB SDK tracks the session token **per client instance**. That's fine on a single server. But PulseStream's API runs on dozens of stateless replicas ([Chapter 3](#sd-scaling)). Kunal's write might hit replica 7 and his next read replica 23, whose SDK client has never seen his session. The fix: **return the session token to the client and send it back on the next request**.

**The everyday analogy:** a cloakroom ticket. Any attendant can find your coat if you show the ticket. Lose it and you wait with everyone else, hoping someone remembers you.

The algorithm in plain words:

1. On a write, read the session token from the response headers.
2. Return it to the caller (for example in a response header, or stored in the user's session in Redis).
3. On the next read for that user, pass the token in the request options.
4. Cosmos DB guarantees that read reflects at least that session's writes, waiting or routing as needed.

Kunal's write and his next read, landing on different replicas:

```mermaid
sequenceDiagram
  participant K as Kunal app
  participant R7 as API replica 7
  participant R23 as API replica 23
  participant C as Cosmos DB
  K->>R7: PUT my profile with a new photo
  R7->>C: Upsert the profile
  C-->>R7: Saved, plus a session token
  R7-->>K: 200 OK, token in the x-pulse-session header
  K->>R23: GET my profile, sending the token back
  R23->>C: Read with that session token
  C-->>R23: The profile, including Kunal's write
  R23-->>K: The new photo, not the old one
```

```csharp
// Shape only: check names against the Microsoft.Azure.Cosmos version you install.
using System.Net;
using Microsoft.Azure.Cosmos;

public sealed class ProfileStore(Container profiles)
{
    public async Task<(Profile Saved, string SessionToken)> UpdateAsync(Profile p, CancellationToken ct)
    {
        ItemResponse<Profile> resp = await profiles.UpsertItemAsync(
            p, new PartitionKey(p.UserId), cancellationToken: ct);

        // Steps 1 and 2: capture the session token so another API replica can honour it.
        return (resp.Resource, resp.Headers.Session);
    }

    public async Task<Profile> ReadOwnAsync(string userId, string? sessionToken, CancellationToken ct)
    {
        // Steps 3 and 4: read-your-writes even if this request lands on a different replica.
        var options = new ItemRequestOptions { SessionToken = sessionToken };
        ItemResponse<Profile> resp = await profiles.ReadItemAsync<Profile>(
            userId, new PartitionKey(userId), options, ct);
        return resp.Resource;
    }

    public async Task<Profile> ReadSomeoneElsesAsync(string userId, CancellationToken ct)
    {
        // Other people's profiles can be a little stale: weaken to eventual for speed and cost.
        var options = new ItemRequestOptions { ConsistencyLevel = ConsistencyLevel.Eventual };
        ItemResponse<Profile> resp = await profiles.ReadItemAsync<Profile>(
            userId, new PartitionKey(userId), options, ct);
        return resp.Resource;
    }
}

public sealed record Profile(string id, string UserId, string DisplayName, string PhotoUrl);
```

And in the ASP.NET Core endpoint, the token rides along in a header:

```csharp
app.MapPut("/me/profile", async (Profile p, ProfileStore store, HttpContext http, CancellationToken ct) =>
{
    var (saved, token) = await store.UpdateAsync(p, ct);
    http.Response.Headers["x-pulse-session"] = token;   // the app sends it back next time
    return Results.Ok(saved);
});

app.MapGet("/me/profile", async (ProfileStore store, HttpContext http, CancellationToken ct) =>
{
    string userId = http.User.FindFirst("sub")!.Value;
    string? token = http.Request.Headers["x-pulse-session"];
    return Results.Ok(await store.ReadOwnAsync(userId, token, ct));
});
```

> **Watch out!** Session tokens are **per partition key range**, and a combined token can grow. Store or forward the token for the data the user actually touches; don't concatenate tokens for the whole database into a giant cookie.

> **Boundary check:** the token guarantees reads for **whoever carries it**. It does nothing for other users, and nothing for Kunal's laptop if only his phone has the token.

**Edge cases and exceptions:**

- **The replica hasn't caught up.** If the nearest replica is behind the token, Cosmos DB reports the session as not yet available there (a 404 with a specific substatus; check the docs) and the SDK retries elsewhere. Expect a little extra latency, not an error.
- **A missing or mangled header.** Treat the token as opaque. If it's absent, fall back to a normal Session read and accept that it might be stale.

> **Mini-challenge:** Kunal changes his photo on his phone, then opens PulseStream on his laptop and sees the old one. Suggest two fixes.

<details><summary>Answer</summary>

Store the latest session token per **user** server-side (say in Redis for a minute), so any device's next read can use it. Or, for a short window after a write, read that user's own profile from the write region. Both turn "my device" guarantees into "me" guarantees.

</details>

### Optimistic concurrency with ETags: no lost updates

Two moderators editing the same creator profile is a **lost update** waiting to happen. Cosmos DB gives every item an **ETag** (a version stamp) and lets you write **only if it hasn't changed**.

**The everyday analogy:** a shared document that refuses your save with "someone edited this since you opened it, reload?" You lose nothing; you just redo your change on top of theirs.

The algorithm in plain words:

1. Read the item and remember its ETag.
2. Make your change in memory.
3. Write it back with "only if the ETag still matches".
4. If someone else wrote in between, the database rejects your write (HTTP 412 Precondition Failed).
5. Re-read, re-apply your change, and try again, a bounded number of times.

The same loop as a flowchart:

```mermaid
flowchart TB
  R["Read the item<br/>and remember its ETag"] --> CH["Change it in memory"]
  CH --> W{"Replace it, only if the ETag still matches"}
  W -->|"matches"| OK["Saved"]
  W -->|"412 Precondition Failed<br/>someone else wrote first"| A{"Fewer than 5 attempts so far?"}
  A -->|"yes"| R
  A -->|"no"| FAIL["Give up: too much contention"]
```

```csharp
public async Task<CreatorProfile> AddBadgeAsync(string creatorId, string badge, CancellationToken ct)
{
    for (int attempt = 1; attempt <= 5; attempt++)
    {
        // Step 1: read with its version stamp.
        ItemResponse<CreatorProfile> current = await creators.ReadItemAsync<CreatorProfile>(
            creatorId, new PartitionKey(creatorId), cancellationToken: ct);

        // Step 2: change in memory.
        CreatorProfile updated = current.Resource with
        {
            Badges = current.Resource.Badges.Append(badge).Distinct().ToArray()
        };

        try
        {
            // Step 3: write only if nobody changed it since we read it.
            ItemResponse<CreatorProfile> saved = await creators.ReplaceItemAsync(
                updated, creatorId, new PartitionKey(creatorId),
                new ItemRequestOptions { IfMatchEtag = current.ETag }, ct);
            return saved.Resource;
        }
        catch (CosmosException ex) when (ex.StatusCode == HttpStatusCode.PreconditionFailed)
        {
            // Step 4-5: someone else won the race; loop to re-read and re-apply.
        }
    }
    throw new InvalidOperationException("Too much contention on this creator profile.");
}

public sealed record CreatorProfile(string id, string Name, string[] Badges);
```

> **Aha!** Optimistic concurrency is **linearizable for one item** in practice: every successful write was based on the latest version. It's the cheapest way to get a correct check-then-act on a single document without any locks.

**A worked example:** two moderators add badges to Anushka's profile at once. Both read ETag `e1` with badges `[]`. Moderator A saves `[Verified]`; the ETag becomes `e2`. Moderator B's replace, still carrying `e1`, gets **412**. B re-reads `[Verified]`, appends `Top seller` and saves. Both badges survive.

> **Boundary check:** an ETag protects **one item**. An invariant across two items needs a transactional batch within one logical partition, or a store with multi-row transactions.

**Edge cases and exceptions:**

- **A hot item** turns into a stream of 412s and retries. Add jittered backoff, or use a partial-document patch for simple changes such as adding to an array or incrementing (check which operations are atomic).
- **Bounded attempts.** The five-attempt limit matters: an unbounded loop under contention is a retry storm aimed at one document.

> **Mini-challenge:** A developer sees too many 412s in the logs and "fixes" them by retrying the replace **without** `IfMatchEtag`. What comes back?

<details><summary>Answer</summary>

The lost update. The unconditional write overwrites whatever the other moderator saved. The 412s were the system working; the fix is to re-read and re-apply, or reduce contention.

</details>

### Drop stock: a strongly consistent conditional decrement in Azure SQL

After the incident, PulseStream moved Drop stock out of the active-active Redis counter and into **Azure SQL Hyperscale**, which has a **single primary** (zone-redundant replicas for high availability). Every decrement is a conditional write on that one primary.

**The everyday analogy:** one box office with one roll of tickets. Stalls across town may advertise the show, but every sale is torn from the same roll, so the roll can't sell seat 501 of 500.

The algorithm in plain words:

1. Try to decrement stock **only if enough remains**, in one atomic statement.
2. If a row was updated, the pair is reserved for this buyer.
3. If no row was updated, it's sold out: tell the buyer, don't oversell.

```sql
-- One atomic statement: the check and the act cannot be separated.
UPDATE dbo.DropStock
SET    Remaining = Remaining - @Quantity
WHERE  DropId = @DropId
  AND  Remaining >= @Quantity;

SELECT @@ROWCOUNT AS Reserved;   -- 1 = success, 0 = sold out
```

```csharp
public async Task<bool> TryReserveAsync(Guid dropId, int qty, CancellationToken ct)
{
    await using var conn = new SqlConnection(_connectionString);  // Entra auth via the connection string
    await conn.OpenAsync(ct);
    await using var cmd = new SqlCommand("""
        UPDATE dbo.DropStock SET Remaining = Remaining - @qty
        WHERE DropId = @id AND Remaining >= @qty;
        """, conn);
    cmd.Parameters.AddWithValue("@id", dropId);
    cmd.Parameters.AddWithValue("@qty", qty);
    return await cmd.ExecuteNonQueryAsync(ct) == 1;
}
```

What about the "Only 12 left!" banner shown to 4 million viewers? **Not** from this table on every page view. A background job reads the true number every second and publishes it to Redis and to a Web PubSub broadcast. Viewers see a number up to a second old; the **checkout** path is the only one that touches the strongly consistent row. (The full design, including queueing millions of buyers, is in [Case study 2](#sd-case-flash-sale).)

> **Watch out!** One hot row for a Drop with 30,000 purchases per second will become a **contention bottleneck** (every update locks the same row). At that scale you split stock into **buckets** (for example 50 rows of 100 pairs each, chosen at random by each buyer) so updates spread out, still each one strongly consistent. That's a trick you'll see again in the flash-sale case study.

**A worked example:** one pair is left. Two buyers' `UPDATE`s arrive within a microsecond. SQL takes an update lock on the row, so they run one after the other. The first sees `Remaining = 1`, decrements to 0, and gets `@@ROWCOUNT = 1`. The second finds `Remaining >= 1` false and gets 0: "Sold out". No negative stock is possible, whatever the timing.

> **Boundary check:** this is strong **within** the primary. Geo-replication is asynchronous, so a forced failover can lose the last few seconds of reservations. After any failover, reconcile orders against stock ([reconciliation after the Drop](#sd-case-flash-sale/h-deep-dive-9-reconciliation-after-the-drop)).

**Edge cases and exceptions:**

- **The timeout after commit.** The `UPDATE` commits but the reply is lost, and the client retries: two pairs for one buyer. Record the reservation with a unique order ID in the same transaction, so the retry finds it.
- **Buckets that run dry.** With bucketed stock, one empty bucket doesn't mean sold out. Try another bucket before telling the buyer.

> **Mini-challenge:** `TryReserveAsync` times out after 3 seconds; the app retries twice. Under load, how many pairs can one buyer end up with, and what's the fix?

<details><summary>Answer</summary>

Up to three, if each attempt committed but its reply was slow. Make the reservation idempotent: insert a reservation row keyed by order ID and decrement stock in one transaction, so a retry with the same order ID reserves nothing new.

</details>

### Azure SQL: isolation and replication

- **Isolation:** Azure SQL Database enables **read committed snapshot isolation (RCSI)** by default, so readers don't block writers. **Snapshot isolation** is also available per transaction. Neither prevents **write skew**: for invariants across rows (like "at least one moderator on duty"), use `SERIALIZABLE`, or lock the rows you read with `UPDLOCK`.
- **Replication:** within a region, the high-availability replicas keep committed data safe. **Active geo-replication and failover groups replicate asynchronously** to other regions. Readable geo-secondaries are **eventually consistent** with the primary, and a forced failover can lose the last few seconds of writes (your RPO). Read from geo-secondaries only for data that tolerates lag.

> **Boundary check:** reading "my orders" from a geo-secondary right after checkout breaks read-your-writes: the new order may not have arrived yet. Route a user's own recent writes to the primary.

```csharp
// Write skew protection: lock the rows we read so the invariant can't be broken concurrently.
await using var tx = (SqlTransaction)await conn.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
// SELECT COUNT(*) FROM dbo.ModeratorShifts WITH (UPDLOCK) WHERE StreamId = @s AND OnDuty = 1;
// if count > 1 then UPDATE ... SET OnDuty = 0 WHERE ModeratorId = @me ...
await tx.CommitAsync(ct);
```

### Azure Managed Redis: fast, and only as consistent as you design it

- **Replication is asynchronous.** A write acknowledged by the primary can be lost if the primary fails before replicating. The `WAIT` command reduces the window but doesn't make Redis strongly consistent.
- **Active geo-replication** (multi-region writes) merges concurrent writes using conflict-free replicated data types. For counters, increments and decrements from both sides are **added together**. That's perfect for likes and **exactly wrong for stock**, as the opening crisis proved.
- **Use it for:** like and view counters, caches, rate-limit counters, presence. **Don't** use it as the system of record for anything with an invariant.

> **Boundary check:** a failover can lose acknowledged writes, and active geo-replication always merges rather than refuses. That's fine for anything you'd be relaxed about being off by a few: likes, presence, rate-limit windows.

### Production guardrails

- [ ] Every entity in the data catalogue has a **written consistency level** and a one-line reason.
- [ ] Every check-then-act invariant (stock, balance, uniqueness) is enforced by a **conditional write** in a **single write authority**: SQL statement, ETag match, or unique constraint.
- [ ] No invariant lives in an **active-active** or **multi-write** store.
- [ ] Session tokens are propagated across stateless API replicas for read-your-writes paths.
- [ ] Per-request consistency overrides are **only weaker** than the account default, and reviewed.
- [ ] Display paths and decision paths are separated (cheap stale display, strong check at decision time).
- [ ] Hot single rows have a contention plan (bucketing) before a big event.
- [ ] Geo-secondaries are never read for data that must be fresh.
- [ ] Write-skew-prone invariants use serializable isolation or explicit locks, with a test that runs two transactions concurrently.
- [ ] Dashboards show replication lag and Cosmos DB consistency-related metrics, with alerts.

## Back-of-the-envelope

### What does strong consistency cost in latency?

Take PulseStream's two regions plus a third for a quorum: **Central India**, **Southeast Asia** and **South India**. Use these **illustrative** round-trip times (measure your own; they vary with routes):

```text
Central India  <-> South India    ~ 20 ms RTT
Central India  <-> Southeast Asia ~ 60 ms RTT
South India    <-> Southeast Asia ~ 50 ms RTT
Within one region (across zones)  ~ 1-2 ms RTT
```

**Quorum write latency = time until the W-th fastest replica acknowledges.**

- Leader in Central India, N = 3 regions, **W = 2** (majority): the leader counts itself, and the fastest other replica is South India at 20 ms. **Write ≈ 20 ms + processing.**
- Same setup, **W = 3** (all): must wait for Southeast Asia. **Write ≈ 60 ms.**
- **Session consistency, single write region, async replication**: the write commits within Central India's zones. **Write ≈ 2 ms.**

The two quorum cases on one timeline:

```mermaid
sequenceDiagram
  participant L as Leader, Central India
  participant SI as South India
  participant SEA as Southeast Asia
  L->>L: Write locally
  L->>SI: Replicate
  L->>SEA: Replicate
  SI-->>L: Ack after about 20 ms
  Note over L: W = 2 reached, the write is confirmed
  SEA-->>L: Ack after about 60 ms
  Note over L: W = 3 only confirms now
```

At 30,000 writes per second, the difference between 2 ms and 60 ms per write isn't just user latency. With each in-flight write holding a connection, **Little's Law** says connections in use = rate × time:

```text
30,000 writes/s x 0.002 s =    60 concurrent writes
30,000 writes/s x 0.060 s = 1,800 concurrent writes
```

Thirty times the concurrency, for the same traffic. That's why PulseStream keeps strong consistency for the **few** operations that need it, and nothing else.

> **Boundary check:** "W = 2 costs 20 ms" holds only while South India is healthy. Lose it and every majority write waits for Southeast Asia's 60 ms; lose both and majority writes stop. Latency and availability are the same trade, measured on different days.

> **Mini-challenge:** South India goes down for maintenance during a Drop at 30,000 writes per second with W = 2. Estimate the write latency and concurrent writes.

<details><summary>Answer</summary>

Every write now waits for Southeast Asia: about 60 ms, so 30,000 × 0.06 ≈ 1,800 concurrent writes, thirty times the usual 60. Check that connection pools and the database can hold that before you schedule maintenance during a Drop.

</details>

### What does it cost in Cosmos DB request units?

Strong and bounded staleness reads cost about **2×** the RUs of session or eventual reads. If PulseStream serves **200,000 profile reads per second** at about 1 RU each:

```text
Session:  200,000 x 1 RU = 200,000 RU/s
Strong:   200,000 x 2 RU = 400,000 RU/s
```

Doubling provisioned throughput for data that doesn't need it is real money every month. Check the current pricing page; the ratio, not the price, is the point.

> **Boundary check:** "1 RU per read" assumes a point read of a small (about 1 KB) item. Bigger items and queries cost more at every level, so measure your own request charges before you multiply.

## Production war stories

> **Production war story: the leaderboard that went backwards.** PulseStream's "Top creators this week" leaderboard read from whichever Cosmos DB region was nearest, at eventual consistency. During a creator contest, a creator refreshed and watched her rank go from 3rd to 5th to 3rd. She accused PulseStream of rigging the contest. Nothing was wrong with the data; the reads were bouncing between replicas with different lag. **Fix:** bounded staleness for the contest leaderboard, plus a "last updated 20:14:05" timestamp on screen. Users accept staleness they can see; they don't accept time travel.

> **Production war story: the double username.** A new "multi-region writes" setting was enabled on the user-accounts container to cut sign-up latency in Southeast Asia. Two people signed up as `@chai.lover` within a second of each other, one in each region. Both succeeded. Last-writer-wins resolved the conflict by silently overwriting one account's email. **Fix:** usernames moved to a single-write-region container with a unique key; sign-up latency went up by 40 ms in Southeast Asia, which nobody noticed.

> **Production war story: the moderator write skew.** The "at least one moderator on duty" rule was checked in application code under RCSI. During a shift change, two moderators clicked "end shift" within a second of each other, and a live stream ran unmoderated for 11 minutes. **Fix:** the shift-change transaction now reads with `UPDLOCK` at serializable isolation, and a test runs both sign-offs concurrently and asserts one of them is refused.

## Interview corner

**Q: Explain CAP in one sentence, correctly.**
A: When a network partition separates replicas, a system must choose between refusing some requests to stay consistent, or answering all requests and accepting divergence; when there's no partition, PACELC adds that you still trade latency against consistency.

**Q: Is Cosmos DB CP or AP?**
A: It depends on the configured consistency level. Strong behaves like PC/EC; session, consistent prefix and eventual behave like PA/EL. Multi-region writes rule out strong.

**Q: What's the difference between serializable and linearizable?**
A: Serializable is a transaction isolation guarantee (transactions appear to run one at a time in some order). Linearizable is a single-object consistency guarantee (operations appear to happen at one instant in real-time order, as if one copy). Strict serializability is both.

**Q: Does R + W > N give you strong consistency?**
A: It guarantees the read and write sets overlap, so reads usually see the latest write. But sloppy quorums, concurrent writes and partially failed writes mean it isn't linearizable without extra mechanisms.

**Q: A user updates their profile and immediately sees the old one. What consistency guarantee is missing and how do you fix it?**
A: Read-your-writes. Use session consistency and carry the session token across stateless servers, or route the user's reads to the leader for a short window after a write.

More practice: [Tier 1](#sd-interview-tier1) covers CAP basics, [Tier 2](#sd-interview-tier2) quorums and session guarantees, and [Tier 3](#sd-interview-tier3) multi-region consistency design.

## Check your understanding

1. In one sentence, what does CAP say?

<details><summary>Answer</summary>

During a network partition, a replicated system must choose, per piece of data, between refusing some requests (consistency) and answering with possibly stale or conflicting data (availability).

</details>

2. Why did the geo-replicated Redis counter oversell, even though nothing crashed?

<details><summary>Answer</summary>

It was AP: both regions kept decrementing their own copies during the 89-second partition, and the CRDT merge added the decrements together. Overselling is what an AP stock counter does by definition.

</details>

3. Is R + W > N strong consistency?

<details><summary>Answer</summary>

No. It guarantees overlap, but partial writes, concurrent writes, clock-based conflict resolution and sloppy quorums can still return stale or flip-flopping values.

</details>

4. What happens if a Session-level Cosmos DB read arrives without a session token?

<details><summary>Answer</summary>

It gets no read-your-writes guarantee for that user and may return stale data. Carry the token across stateless servers.

</details>

5. Which anomaly does snapshot isolation still allow, and how do you stop it?

<details><summary>Answer</summary>

Write skew. Use serializable isolation, lock the rows you read with `UPDLOCK`, or materialise the conflict into one row that both transactions must update.

</details>

6. The "Only 12 left!" banner and checkout read the same stock. Should they use the same consistency?

<details><summary>Answer</summary>

No. The banner can be a second stale for millions of viewers; checkout enforces the invariant with a strong conditional write. Display can be stale; decisions must be strong.

</details>

## Key takeaways

- **Partitions are inevitable** once data is replicated; from inside a node, "slow" and "dead" look the same.
- **CAP:** during a partition, choose consistency (refuse) or availability (diverge). It's per piece of data, not per product.
- **PACELC:** without a partition, you still trade **latency** for **consistency** on every request.
- The **consistency spectrum** runs linearizable, sequential, causal, session guarantees, consistent prefix, eventual. Pick per feature.
- **Isolation levels** (read committed to serializable) are a different axis; snapshot isolation still allows **write skew**.
- **Quorums** (R + W > N) give overlap, not guaranteed linearizability.
- On Azure: **Cosmos DB session** as the default, **strong conditional writes** in a single write authority (Azure SQL or ETags) for invariants, **Redis and eventual** for counters.
- **Display can be stale; decisions must be strong.**

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapters 5, 7 and 9: replication, transactions, consistency and consensus.
- Martin Kleppmann, "Please stop calling databases CP or AP" (blog, 2015).
- Eric Brewer, "Towards Robust Distributed Systems" (PODC keynote, 2000) and "CAP Twelve Years Later: How the 'Rules' Have Changed" (IEEE Computer, 2012).
- Seth Gilbert and Nancy Lynch, "Brewer's Conjecture and the Feasibility of Consistent, Available, Partition-Tolerant Web Services" (2002).
- Daniel Abadi, "Consistency Tradeoffs in Modern Distributed Database System Design" (IEEE Computer, 2012): PACELC.
- Giuseppe DeCandia et al., "Dynamo: Amazon's Highly Available Key-value Store" (SOSP 2007): quorums, sloppy quorums, hinted handoff, Merkle trees.
- Maurice Herlihy and Jeannette Wing, "Linearizability: A Correctness Condition for Concurrent Objects" (1990).
- Jepsen analyses (jepsen.io) for real-world consistency testing of databases.
- Microsoft Learn: "Consistency levels in Azure Cosmos DB", "Manage consistency levels in Azure Cosmos DB", "Optimistic concurrency control in Azure Cosmos DB", "Conflict types and resolution policies".
- Microsoft Learn: "Transaction locking and row versioning guide" (SQL Server and Azure SQL), "Active geo-replication" and "Failover groups" for Azure SQL Database.
- Microsoft Learn: Azure Managed Redis, "Active geo-replication".
- Alex Xu, *System Design Interview*, volumes 1 and 2: consistency and quorum discussions in the key-value store design.
