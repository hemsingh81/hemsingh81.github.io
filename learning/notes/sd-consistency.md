---
title: Chapter 7 · CAP, PACELC and consistency models
track: System Design
date: 2026-12-01
summary: Why network partitions cannot be avoided, what CAP and PACELC really say, all the consistency models from linearizability to eventual, quorums, and how to choose the right consistency for each feature on Azure Cosmos DB, Azure SQL and Redis.
---

Two shops sell from one basket. Both count every pair, and nobody makes a mistake. When can you still not trust the number? After this page, you can answer that. You can say for each piece of data how fresh it must be, and what that freshness costs. The word for it is **consistency**: do all copies show the same value?

## Learning objectives

After reading this page, you'll be able to:

- Explain CAP correctly, and what PACELC adds to it.
- Compare the consistency models from strongest to weakest.
- Choose a consistency level for each feature.
- Use quorums, session tokens and ETags to protect data.

## In short

When your data lives in more than one place, **the copies can disagree**. One day a network partition (a break in the network) will cut them off from each other. While it lasts, you must choose:

- **refuse some requests** (consistency), or
- **answer with data that may be old** (availability).

Even when the network is healthy, every request trades **latency (waiting time) for consistency**. The architect should not pick one answer for the whole system. The job is to pick the **right consistency for each feature**: strong for stock and money, relaxed for likes and view counts.

> **Related tracks:** [Databases in Depth: Ch 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency); [Databases in Depth: Ch 8 · Advanced Cosmos DB modelling and consistency levels](#db-cosmos-modeling).

## Words you need

| Word | Simple meaning |
|---|---|
| Replica | A copy of the data on another server |
| Partition | A network break: some servers cannot reach others, but all still run |
| Consistency | All copies give the same, current answer |
| Availability | Every request still gets an answer, not an error |
| Latency | The time you wait for a response |
| Stale | Old, not up to date |
| Linearizable (strong) | Behaves like there is only one copy of the data |
| Eventual consistency | Copies will agree later, after writes stop |
| Quorum | The minimum number of copies that must answer |
| Leader | The one replica that accepts the writes |
| Failover | Switching to a backup when the main server fails |
| Invariant | A rule that must always be true, such as "stock is never below 0" |
| Transaction | A group of database steps that all succeed or all fail |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| RU (request unit) | Cosmos DB's unit of cost for a read or write |

## The scaling crisis

### 10 million users, and a Drop that sold 340 pairs of sneakers PulseStream didn't have

PulseStream now has more than **10 million users**. The app runs in two Azure regions:

- **Central India** serves Raju and the rest of South Asia.
- **Southeast Asia** serves the fast-growing audience in Singapore, Jakarta and Manila.

**Suresh** joined last week as SRE lead (site reliability engineer, keeps the site running). On his first Friday, Rajesh (co-founder and CEO) announces the biggest Drop yet: **Priya's limited sneaker collaboration (joint product), 5,000 pairs, 8 p.m. India time**.

Earlier that month, an engineer wanted the Drop page to be fast in both regions. So the engineer moved the "pairs remaining" counter into **Redis with active geo-replication** (both regions can write). Each region lowers its own copy, and the two copies sync with each other. It worked very well in every load test.

**19:58.** 4.1 million people are watching Priya's live stream. The counter shows 5,000 in both regions.

Suresh has the dashboard for the launch room on the big screen. He sees two green regions, two equal counters and one countdown. Rajesh is in the stream's chat, typing "Two minutes!" in capital letters.

Nobody in the room has ever asked what happens to the counter if Mumbai and Singapore stop talking to each other.

**20:00:00.** The Drop opens. People press Buy 30,000 times per second. Payment is much slower, so most of them wait in a line, and only about 40 pairs are sold each second.

**20:00:41.** A network company has a routing problem (data takes a wrong path) between Singapore and Mumbai. Data packets between the regions start to get lost. Inside each region, everything is healthy. Health checks pass, and both apps keep working.

**20:00:41 – 20:02:10.** For 89 seconds, the two Redis copies cannot talk to each other. Each region keeps lowering **its own** counter, because it was built to do exactly that. At the end, Central India has sold 3,580 pairs, and Southeast Asia 1,760. Each region thinks it is within the limit of 5,000.

**20:02:10.** The link works again. The two copies combine their subtractions, correctly, by the rules of the data type: 5,000 − 3,580 − 1,760 = **−340**.

Suresh's dashboard shows a number that should be impossible: **pairs remaining: −340**.

> "How can stock be negative?" Rajesh asks, looking at the screen.
>
> "The counter did exactly what we told it to do," Suresh says. "Both regions kept working while they could not talk to each other. Each one accepted orders without seeing what the other was selling."
>
> Meera, the CTO, rubs her eyes. "We chose availability for stock, and we did not know we had made a choice."

There is a second, smaller problem in the incident chat. Raju posts a screenshot. In Pune, Priya's live stream shows him **1.21 million likes**. His cousin in Singapore sees **0.98 million**. Nobody cares about this one. The numbers match again within two minutes.

The 340 extra orders cost PulseStream refunds and apology vouchers. Angry sneaker collectors also wrote a very public thread about it.

The review after the incident comes down to one question, which you will answer in this chapter:

> **For each piece of data: what must be true when the network breaks? And what will we pay for that when the network is working?**

Likes can be different for two minutes. Stock cannot be wrong even for a millisecond. The system used the **same** consistency for both, and that was the bug.

## The core mechanism in plain English

You need words for the bad day (partitions and CAP) and words for the normal day (PACELC). Then come the levels between strict and relaxed.

> [!IMPORTANT]
> Shown data can be old. Decisions, such as selling the last item, must be strong.

### Why network partitions are unavoidable

A **network partition** is any case where some nodes (servers) cannot reach others, while each side is still running. People imagine a digging machine cutting a cable. That happens, but the common causes are much more ordinary:

| Cause | What it looks like |
|---|---|
| Cable cut, router or switch failure | Region-to-region or zone-to-zone link drops |
| Routing problem at a network provider | Packets silently dropped between two places, like the PulseStream incident |
| Wrong firewall rule or NSG (network security group) | One service can no longer reach the database, but everything else can |
| A long garbage-collection pause (memory clean-up) | A node "freezes" for 10 seconds. Others cannot reach it. Then it wakes up and thinks nothing happened. |
| A network card that is too busy, or a DNS failure | Requests time out. You cannot tell "slow" from "dead". |
| A VM (virtual machine) paused to move it to another host | Same as a GC pause, but caused by the host |

> **Aha!** From inside a node, **a slow network, a dead server and a partition all look the same**. You sent a message and no reply came back. You cannot wait forever. So after a time limit (timeout), you must decide what to do. That decision is the whole of CAP.

Inside one data centre, partitions are rare. Across zones and regions, they will happen sooner or later. **If your data is replicated (copied), you will face partitions.** So "partition tolerance" is not really a choice. The real question is what you do while a partition is happening.

**The everyday analogy:** a wedding party is split on two sides of a river when the only bridge closes. Both halves keep celebrating, and each half can only guess what the other is doing. But wedding guests can shout across the water. Replicas cannot tell a closed bridge from an empty other side.

**A worked example:** at 20:00:41, the Southeast Asia API sends a replication message to Central India and waits. Its timeout is 2 seconds (illustrative). After 2 seconds, it only knows "no reply".

Central India might be down, or slow, or working well and selling sneakers. From now on, every choice (keep selling, stop selling, wait) is a CAP choice. It has no new information to help.

> **Boundary check:** partitions are not always clean cuts. They can be **partial**: A reaches B, B reaches C, but A cannot reach C. For example, Suresh's laptop reaches both regions, while the regions cannot reach each other. They can be **asymmetric** (one-way): A's messages reach B, but the replies do not come back. Designs that expect "two clean halves" break in exactly these cases. So test by creating failures on purpose (fault injection), not only by switching a region off.

**Edge cases and exceptions:**

- **The paused node wakes up.** After a 10-second GC pause, an old leader may still think it is in charge and write data. Fencing tokens (numbers that block old leaders) stop this ([Chapter 9: fencing](#sd-coordination/h-part-b-distributed-locks-and-why-they-re-harder-than-they-look)).
- **Healthy health checks.** Each region's own checks passed during the whole incident. A health check that never crosses the partition cannot see it. So also alert on replication lag (how far copies are behind).

### CAP, stated correctly

Eric Brewer's **CAP theorem** is often taught as "pick two of Consistency, Availability and Partition tolerance". He suggested it in 2000, and Gilbert and Lynch proved it in 2002. The "pick two" version is misleading. This is the correct version:

> **When a network partition happens, a replicated system must choose between consistency and availability.**

The definitions matter:

- **C (consistency)** in CAP means **linearizability**: every read sees the latest finished write, as if there is only one copy of the data.
- **A (availability)** means **every request to a working node gets a response that is not an error**, sooner or later.
- **P (partition tolerance)** means the system keeps working, in some defined way, when messages between nodes are lost.

Partitions will happen. So the real choice is **C or A, during a partition**:

**In plain English:** when copies of your data cannot reach each other, each copy has two choices. It can stop answering, so it cannot be wrong. Or it can keep answering, so it might be wrong. No third choice is always correct and always open.

**The everyday analogy:** two bank branches share one account book by phone, and the phone line stops working. Branch B can refuse withdrawals until the line is back (consistent). Or it can pay out and fix any problems later (available). A customer might empty the account at both branches at once. Then only the first choice protects the bank.

```mermaid
flowchart TB
  P["A network partition splits replicas<br/>into two groups that cannot talk"]
  Q{"A write or read arrives<br/>on the minority side"}
  CP["CP choice<br/>Refuse or wait:<br/>return an error or time out"]
  AP["AP choice<br/>Answer anyway:<br/>accept the write or serve a stale read"]
  CPR["Result: never wrong,<br/>but some users see errors"]
  APR["Result: always answers,<br/>but replicas become different and<br/>must be fixed later"]
  P --> Q
  Q -->|"protect correctness"| CP --> CPR
  Q -->|"protect uptime"| AP --> APR
```

Two points help a lot in interviews:

1. **CAP says nothing about the system when the network is healthy.** A "CP" system can be fully available 99.99% of the time.
2. **CAP is about one piece of data, not a whole product.** PulseStream can be CP for stock and AP for likes. Most real products mix both.

> **Boundary check:** CAP's "availability" is strict: **every** working node must answer. Very few real systems do this. CAP also says nothing about latency, transactions over many objects, or partial failures. Use CAP to name your choice during a partition. Use PACELC and the consistency models below to design everything else.

> **Mini-challenge:** Meera says, "We will be CA. We run in one region, so partitions cannot happen." What is wrong with that?

<details><summary>Answer</summary>

Partitions still happen inside one region: between zones, between an app and its database, during a GC pause or a VM live migration (move). Once data is replicated, you cannot drop P. A database on one node avoids the choice only because it has no replicas. It then loses availability when that node dies.

</details>

> **Aha!** The PulseStream stock counter was **AP**: both regions stayed available, and both accepted writes. An AP stock counter **must** sell too much during a partition. This is not a bug in Redis. It is what AP means.

### CP vs AP in real life

| | CP during a partition | AP during a partition |
|---|---|---|
| What the smaller side does | Refuses writes (and often reads), or waits until the partition is fixed | Keeps accepting reads and writes locally |
| What users see | Errors or timeouts for some users | Everything works, but some data is old or conflicting |
| What happens after the partition | Nothing to fix: there was only ever one correct version | Replicas must **reconcile**: merge, pick a winner, or ask a person |
| Typical examples | A single-leader database with synchronous failover (the backup is always fully up to date). Consensus systems (servers that vote) like etcd and ZooKeeper. Spanner. Cosmos DB with strong consistency. | Dynamo-style stores (Cassandra, Riak) in their default modes. DNS. Multi-region write setups where the last writer wins. CRDT-based caches (data types that merge without conflicts). |
| PulseStream data that needs it | Drop stock, payments, creator payout balances, unique usernames | Likes, view counts, follower counts, "trending" lists, feed contents |

**What PulseStream chose after the incident:**

- **Drop stock: CP.** If the regions cannot agree, a buyer in the cut-off region sees "Checkout temporarily unavailable, retrying…". This is better than buying a pair that does not exist. Selling 5,000 pairs a few seconds slower is fine. Selling 5,340 is not.
- **Likes and views: AP.** If the regions cannot talk, each keeps counting and they merge later. A like count that is 2% wrong for two minutes harms nobody.
- **Usernames: CP.** Two people must never get `@priya` in two regions at the same time.
- **Comments: AP, but with ordering rules.** Comments keep working during a partition. But a reply must never appear before the comment it answers. This is called causal consistency, explained soon.

> **Watch out!** A system can be **neither** C nor A. During some failures, many real databases return errors *and* also return old data. "CP" and "AP" describe what the design tries to do. They are not guarantees. Kleppmann's essay "Please stop calling databases CP or AP" is worth reading for this reason.

**A worked example: the same 89 seconds with a CP design.**

- Only one place may write stock, and it is in Central India.
- At 20:00:41, Southeast Asia's checkout calls cannot reach it. For 89 seconds, those buyers see "Checkout temporarily unavailable, retrying…".
- Central India keeps selling.
- At 20:02:10, the link works again. The waiting Southeast Asia buyers try again, and stock reaches **exactly 0**.

The cost: 89 seconds of frustration in one region. The saving: 340 refunds, 340 vouchers and one very public thread.

> **Boundary check:** "CP" does not mean everyone gets errors. Only the side that cannot reach the write location, or the majority, refuses requests. With only **two** replicas, there is no majority. For example, India has one vote and Singapore has one vote, and that decides nothing. So you must decide in advance which side keeps working. That is why consensus systems run three or five nodes.

**Edge cases and exceptions:**

- **Reads on the cut-off side.** CP for writes does not force CP for reads. Southeast Asia can still show a slightly old "Only 12 left!" banner while it refuses checkout.
- **Retries after the fix.** When the link returns, all refused buyers try again at once. Use jittered backoff (wait a random, growing time) and the waiting room from the [flash-sale case study](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery). If not, the recovery itself causes a stampede (a sudden crowd of requests).

> **Mini-challenge:** PulseStream has two regions and wants CP stock with automatic failover. During a partition, how does each region know whether it should keep selling?

<details><summary>Answer</summary>

With two regions, neither side can tell "the other side is dead" from "the link is cut". So automatic failover risks both sides selling. Either keep one write location with **manual** failover (a person switches it).

Or add a third voter (a witness or third replica), so that two out of three decide who keeps writing.

</details>

### PACELC: the trade-off you pay every single day

Partitions are rare. **Latency is always there.** Daniel Abadi's **PACELC** extends CAP to cover normal times:

> **If there is a Partition (P), choose Availability (A) or Consistency (C); Else (E), when the system is running normally, choose Latency (L) or Consistency (C).**

Why is there a trade between latency and consistency when nothing is broken? Because **strong consistency needs coordination** (servers talking before they answer).

- Before it confirms a write, the leader must hear back from other replicas.
- Before it answers a read, it must be sure no newer write exists somewhere else.

Coordination means waiting for messages. Messages between regions travel at the speed of light in fibre cables, about **5 ms per 1,000 km one way**. Mumbai to Singapore is about 3,900 km in a straight line, and real cable routes are longer.

That means tens of milliseconds for each round trip, **on every strongly consistent operation**.

**In plain English:** CAP is about the bad day. PACELC adds the normal day. Even with a perfect network, a promise of fresh data means waiting for other copies to agree. That wait costs time on every request.

**The everyday analogy:** you agree to text your partner before you buy anything. When the phone network is down, you either buy nothing, or you buy and explain later (PAC). On a normal day, every coffee still waits for a reply (ELC).

**A worked example:** Raju likes a post. The like goes to the nearest replica and returns in about 2 ms (EL). Two seconds later, he buys a pair of sneakers from Pune.

Checkout waits for the one write location to confirm (EC). From Singapore, the same purchase needs a round trip to another region. That adds tens of milliseconds before "Order placed" appears.

```mermaid
flowchart TB
  START["Is the network partitioned right now?"]
  PYES["Yes: a partition"]
  PNO["No: normal operation"]
  PA["PA: stay available,<br/>accept different copies"]
  PC["PC: stay consistent,<br/>refuse some requests"]
  EL["EL: answer fast<br/>from the nearest replica"]
  EC["EC: wait for other copies<br/>to be sure data is fresh"]
  START --> PYES
  START --> PNO
  PYES --> PA
  PYES --> PC
  PNO --> EL
  PNO --> EC
```

One product stands in two rows of the table. Look for it, and ask yourself why. All labels are for the **default** settings, and almost all of these can be changed.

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

> **Aha!** Cosmos DB appears twice because **you choose**. This is the modern pattern: one database with adjustable consistency. The architect picks a level for each account, and even for each request. The question "is Cosmos DB CP or AP?" has no single answer. The answer is "which consistency level did you set?"

> **Boundary check:** PACELC labels describe **default** settings. You can set a PA/EL store to behave as EC for some operations, and the other way round. Ask what each **operation** costs, not what the product page says. For example, Raju's like costs 2 ms, and a purchase from Singapore costs tens of milliseconds.

### The consistency spectrum

"Consistent" is not just yes or no. There is a whole range of guarantees. It goes from "behaves exactly like one copy" to "will agree some day". Stronger guarantees cost more latency and availability. Weaker ones are cheaper and faster, but your application must do more work.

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

The arrows go from stronger to weaker. We will look at each one, with a timeline and a PulseStream example.

**In plain English:** each model is a promise about which values a read may return. Stronger promises allow fewer surprises and cost more waiting.

**A worked example: one conversation, six promises.** Raju, in Pune, posts "Where can I buy these?". A second later, he posts "Never mind, found the link". His cousin in Singapore reads the comments 300 ms after the reply.

| Model | What the cousin may see |
|---|---|
| Linearizable | Both messages, in order |
| Causal | Nothing, the question alone, or both; **never** the reply alone |
| Raju's session guarantees | Only Raju gets a promise. The cousin may see any mix. |
| Consistent prefix | The first part in write order: nothing, the question, or both |
| Eventual | Anything, even the reply alone, until the copies agree |

#### 1. Linearizability (strong consistency)

**The guarantee:** the system behaves as if there is **one copy** of the data. Every operation takes effect at one moment between its start and its end. After a write finishes, **every** later read, from anywhere, returns that value or a newer one.

**The analogy:** one whiteboard in one room. There is only one board. When you write on it, everyone who looks later sees what you wrote.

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

**What it costs:** every write must be coordinated with enough replicas that no later read can miss it. Across regions, this means round trips between regions on every write, and often on every read. During a partition, the smaller side must refuse requests.

**PulseStream uses it for:** Drop stock, payment state, claiming usernames, creator payout balances.

#### 2. Sequential consistency

**The guarantee:** all operations appear in **one single order** that everyone agrees on. That order also keeps each client's own order of actions. Unlike linearizability, it does not have to match **real time** between different clients.

**The analogy:** a TV replay of a sports match. Everyone sees the same events in the same order, but some viewers are a few seconds behind live.

**Where it appears:** it is mostly a theory step between other models. CPU memory models are also described by comparing them with it. You will rarely choose it for a database. But it shows that "everyone agrees on the order" and "everyone sees it at once" are two different promises.

#### 3. Causal consistency

**The guarantee:** sometimes one operation **could have affected** another: A happened before B, and B might depend on A. Then everyone sees A before B. Operations with no cause link (**concurrent** ones) may appear in different orders to different people. For example, one comment from Pune and one from Manila, written at the same moment, may change places.

**The analogy:** a chat conversation. Everyone must see a question before its answer. Two separate conversations can mix in a different way for different readers, and that is fine.

```mermaid
sequenceDiagram
  participant K as Raju
  participant R as Replica Singapore
  participant V as Viewer in Manila
  K->>R: Comment 1 - Where can I buy these?
  K->>R: Reply 2 - Never mind, found the link
  R-->>V: Shows comment 1, then reply 2
  Note over K,V: Causal: reply 2 depends on comment 1, so nobody may see it first
```

**What goes wrong without it:** a viewer sees "Never mind, found the link" with no question above it. Or a viewer sees a reply to a comment that does not seem to exist yet.

**What it costs:** the system must track which write depends on which (with version vectors or similar extra data, see [Chapter 9](#sd-coordination)). But it needs **no global coordination**. Causal consistency is the strongest model that can still stay available during a partition. That makes it very useful.

**PulseStream uses it for:** comment threads and DMs (direct messages). A reply must never arrive before the message it answers.

#### 4. Session guarantees: read-your-writes, monotonic reads, monotonic writes

These are promises to **one client (one session)**, not to everyone. They are cheap, and they fix the problems users notice most.

- **Read-your-writes:** after you write something, **you** always see it. Other people might not see it yet.
- **Monotonic reads:** after you see a value, you never see an **older** one later. Time never goes backwards for you.
- **Monotonic writes:** your writes are applied in the order you made them.

**The classic bug without read-your-writes:** Raju changes his profile photo, and the page reloads. The read goes to a replica that is behind, so the old photo appears. He changes it again.

Now there are two update requests and a confused user. This is the "I posted but cannot see my post" problem from [Chapter 4](#sd-replication-sharding).

**The classic bug without monotonic reads:** Raju refreshes the comments twice. The first refresh reads an up-to-date replica and shows 50 comments. The second reads a replica that is behind and shows 47. Three comments "disappeared".

```mermaid
sequenceDiagram
  participant K as Raju
  participant LB as Load balancer
  participant R1 as Replica 1 - up to date
  participant R2 as Replica 2 - 3 seconds behind
  K->>LB: Refresh comments
  LB->>R1: Read
  R1-->>K: 50 comments
  K->>LB: Refresh again
  LB->>R2: Read
  R2-->>K: 47 comments - time went backwards
  Note over K,R2: Monotonic reads would pin Raju to replica 1 or make R2 wait
```

**PulseStream uses session guarantees for:** profile edits, a user's own posts and comments, settings, and the user's own cart.

#### 5. Consistent prefix

**The guarantee:** readers see writes **in the order they were written**. They never see a later write without the earlier ones. You might be behind, but you never see a gap or a wrong order.

**The analogy:** reading a book while some pages are not printed yet. You might be on chapter 3 while the author is on chapter 5. But you will never read chapter 5 before chapter 3.

**Example:** order status goes `Placed → Paid → Shipped`. Without consistent prefix, a reader might see `Shipped` and then `Paid`.

#### 6. Eventual consistency

**The guarantee:** if writes stop, **all replicas will in the end have the same value**. That is the whole promise. It does not say how long this takes, or what you will see before that. For example, Raju saw 1.21 million likes and his cousin saw 0.98 million. The promise was kept.

**The analogy:** news spreading round an office by chat. Everyone will hear it in the end, in no fixed order.

**What it costs:** almost no coordination. The cost moves into your application. It must accept old reads and reads in the wrong order, and it must settle conflicting writes.

**PulseStream uses it for:** like counts, view counts, follower counts, trending lists, analytics dashboards.

#### The spectrum in one table

| Model | Guarantees | Cost and coordination | Available during a partition? | PulseStream feature |
|---|---|---|---|---|
| Linearizable | One copy, real-time order | Highest: round trips between replicas on writes and reads | No (the smaller side must refuse) | Drop stock, payments, usernames |
| Sequential | One global order, not real time | High | No | Rarely chosen directly |
| Causal | Cause before effect | Medium: extra data about dependencies, no global coordination | Yes | Comment threads, DMs |
| Read-your-writes, monotonic reads | Fresh data for your session, and time never goes back | Low: track a session token | Yes (within the session's rules) | Profile, own posts, cart |
| Consistent prefix | No wrong order | Low | Yes | Order status timelines |
| Eventual | Copies agree after writes stop | Lowest | Yes | Likes, views, follower counts |

> **Try this yourself:** take your current product and list ten pieces of data. For each one, ask two questions. "What is the worst thing that happens if a user sees a value that is 5 seconds old?" "What if two regions accept conflicting writes?" Usually two or three items need strong consistency, and seven or eight do not.

> **Boundary check:** these models describe what reads may **return**, not whether data is safe from loss. An eventually consistent store can be very durable (keeps data safely). A linearizable store can lose data if its only copy dies before it is copied. Durability and consistency are separate questions.

**Edge cases and exceptions:**

- **One user, two devices.** Session guarantees belong to one **session**, usually one SDK client (code library) or token. Raju's phone and laptop are different sessions, unless your server shares the token between them.
- **Guarantees per key.** Many stores keep order only within one partition key (a group of data). Two comments stored under different keys can still appear in either order.

> **Mini-challenge:** Name the missing guarantee for each bug. (a) Raju likes a post, refreshes, and the like is gone. (b) An order shows `Shipped`, then `Paid`. (c) Viewers see "found the link" with no question above it.

<details><summary>Answer</summary>

(a) Read-your-writes (or monotonic reads, if he had already seen it). (b) Consistent prefix. (c) Causal consistency: the reply depends on the question, so nobody may see the reply first.

</details>

### Isolation levels are not consistency models

Even senior engineers get confused here. **Consistency models** (above) describe how **replicas** agree with each other. **Isolation levels** describe how **transactions running at the same time** on the same data affect each other. These are two different things. A database on one node has no replicas, but it still has isolation levels.

**In plain English:** isolation is about two people editing at the **same time**. Consistency is about copies being **in different places**.

"This table has only one copy," Amit says. "So it's always consistent."

"One copy, yes," Nisha says. "But two people write on it at the same moment, and one of them loses their change."

**The everyday analogy:** a shared family calendar. Consistency asks if everyone's phone shows the same calendar. Isolation asks what happens when two people book the last free Saturday at the same moment.

| Isolation level | Prevents | Still allows |
|---|---|---|
| **Read uncommitted** | Almost nothing | Dirty reads (seeing data that is not saved for good yet) |
| **Read committed** | Dirty reads and dirty writes | Non-repeatable reads (the same read gives a new value), lost updates, write skew |
| **Repeatable read** (SQL standard) | Non-repeatable reads | Phantoms, meaning new rows appearing (in the standard's definition), write skew |
| **Snapshot isolation** | Dirty reads, non-repeatable reads, read skew (mixing old and new data) | **Write skew** |
| **Serializable** | All of the above | Nothing: transactions behave as if they run one at a time |

Three problems (anomalies) to know by name, with PulseStream examples:

- **Dirty read:** a Drop dashboard reads stock from a transaction that is later rolled back (cancelled). It shows a number that never existed. Read committed stops this.
- **Lost update:** two moderators open a creator's profile. Each edits a different field, and each saves the whole document. The second save silently replaces the first. Fix it with an atomic update (one unbreakable step), with `SELECT … FOR UPDATE`/`UPDLOCK` (row locks), or with **optimistic concurrency using an ETag** (shown later).
- **Write skew:** PulseStream needs **at least one moderator on duty** for every live stream. Two moderators each check and see "2 on duty". Each decides it is safe to sign off, and each updates **their own** row. Each transaction is valid alone. Together they leave **zero** moderators. Snapshot isolation allows this, because the two transactions changed different rows. Fix it with one of these:
  - serializable isolation;
  - locking the rows you read (`UPDLOCK`);
  - putting the rule into a single row that both must update (materialising the conflict).

> **Aha!** "Serializable" (an isolation level) and "linearizable" (a consistency model) sound similar, and people often mix them up. Serializable is about **transactions** looking as if they ran one at a time, in *some* order. Linearizable is about **single objects** looking like one copy, in *real-time* order. A system can have one without the other. Spanner says it has both, which is called **strict serializability**.

> **Boundary check:** the same isolation level name can mean different things in different databases. PostgreSQL's `REPEATABLE READ` is snapshot isolation. Oracle's `SERIALIZABLE` has also been snapshot isolation in the past, so it allows write skew. Check which problems your database really stops ([isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow)).

**Edge cases and exceptions:**

- **Serializable can still fail.** It stops these problems by blocking or cancelling one transaction. Your code must retry after a serialization failure, or when the database cancels it to break a deadlock (two transactions waiting for each other).
- **Rules across two stores** (a SQL row and a Cosmos DB item) get no isolation at all. Keep each rule inside one store.

> **Mini-challenge:** Each 21:00 live slot allows three creators. Two creators book at 20:59:59. Each transaction counts "2 booked", sees free space, and adds its **own** booking row. Under snapshot isolation, what happens? Name two fixes.

<details><summary>Answer</summary>

Both transactions commit, and the slot has four creators. This is write skew, because the transactions wrote different rows. Fix it with serializable isolation (or `UPDLOCK` on the rows you read). Or put the rule into one row: a `SlotCapacity` row that both must lower only if space is left, just like Drop stock.

</details>

### Quorums: N, R and W

Some systems have no leader (Dynamo-style). How do they let you choose between consistency and speed? With **quorums**.

**In plain English:** write to a few copies, and read from a few copies. Make sure the two groups always share at least one copy. That shared copy has the latest value.

**The everyday analogy:** three friends share news. You always tell the news to two of them. Later you always ask two of them. At least one of the people you ask has heard it.

- **N** = the number of replicas that store each piece of data (say, 3).
- **W** = how many replicas must acknowledge a **write** before it's confirmed.
- **R** = how many replicas must answer a **read** before it returns.

**The rule:** if **R + W > N**, every group you read from **shares** at least one replica with every group you wrote to. So at least one replica you read has the latest confirmed write. Version numbers tell you which one it is.

```text
N = 3 replicas: [A] [B] [C]

Write with W = 2   ->  lands on  [A] [B]
Read  with R = 2   ->  asks      [B] [C]
                        overlap:  [B]  has the new value

R + W = 4 > N = 3  ->  overlap guaranteed
```

**The steps in plain words (a quorum read):**

1. Send the read to all N replicas (or to R of them).
2. Wait for R replies.
3. Each reply carries a version (a timestamp or version vector).
4. Return the value with the newest version.
5. If some replicas returned older versions, send them the newest value in the background (**read repair**).

Common settings and their character:

| N, W, R | R + W > N? | Behaviour |
|---|---|---|
| 3, 2, 2 | Yes (4 > 3) | The balanced default: reads and writes still work with one slow or dead replica |
| 3, 3, 1 | Yes (4 > 3) | Fast reads. Writes are slow and fail easily (all replicas must be up). |
| 3, 1, 3 | Yes (4 > 3) | Fast writes. Reads are slow and fail easily. |
| 3, 1, 1 | No (2 > 3 is false) | Fastest and most available, but reads may miss recent writes: eventual |

> **Watch out!** R + W > N gives you a **much stronger** read, but it is **not** automatically linearizable. These can break it: writes at the same time, failed writes that reached fewer than W replicas, choosing a winner by clock time, and sloppy quorums. It is best to say Dynamo-style quorums are "usually fresh", not "strong".

**A worked example: a failed write that appears and then disappears.** N = 3, W = 2, R = 2.

1. A write of version 2 reaches replica A. B and C time out, so the client is told "failed".
2. Reader 1 asks A and B. It gets versions 2 and 1, and returns 2.
3. A moment later, before read repair reaches B, Reader 2 asks B and C. It gets version 1.

A "failed" write was visible, and then not visible. This is fine for likes, but not acceptable for stock.

**Edge cases and exceptions:**

- **Last-writer-wins by clock.** Two writes at the same time are settled by their timestamps. Clock differences between servers (clock skew) pick the loser, and nobody is told. Use version vectors or CRDTs where both writes matter ([Chapter 9: clocks](#sd-coordination/h-part-e-clocks-you-can-t-trust)).
- **Tail latency (the slowest requests).** A quorum waits for the R-th or W-th reply. So one slow replica in every quorum sets your p99 (the time that 99% of requests beat).

> **Mini-challenge:** With N = 5, which W and R let reads and writes both keep working with two dead replicas, and still overlap?

<details><summary>Answer</summary>

W = 3 and R = 3: 3 + 3 = 6 > 5, and each needs only three of the five replicas to be alive.

</details>

#### Sloppy quorums and hinted handoff

What if two of the three "home" replicas for a key cannot be reached? A **strict** quorum refuses the write. A **sloppy quorum** accepts it on **other** healthy nodes that are not the key's usual home, so the system stays available.

These stand-in nodes keep a **hint** (a note): "this really belongs to replica B". When B comes back, the data is **handed off** to it (**hinted handoff**).

This is very good for availability. But there is a problem. During the failure, a read from the normal home replicas may not include any stand-in node. So **R + W > N no longer guarantees anything**.

#### Read repair and anti-entropy

Replicas slowly become different. Two methods bring them back together:

1. **Read repair:** when a read finds that replicas disagree, it writes the newest value to the old ones. It is cheap, but data that is never read is never repaired.
2. **Anti-entropy:** a background process compares replicas and copies missing data. Comparing millions of keys one by one costs a lot. So Dynamo-style systems use **Merkle trees**. This is a tree of hashes (short fingerprints of data), where each parent is the hash of its children. Two replicas compare the top (root) hashes. If they are equal, the replicas are the same. If not, they go down only the branches with different hashes, and quickly find the few keys to sync.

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

Systems like Cassandra let you choose for each query: `ONE`, `QUORUM`, `LOCAL_QUORUM` (a quorum inside the local region only), or `ALL`. Cosmos DB offers five named levels for each account, and you can make them weaker for one request.

Amit is pleased. "I've set `QUORUM`. Now our database is strong."

"That *query* is strong," Suresh says. "The next one says `ONE`, and nobody wrote down why."

So **consistency is a decision for each operation**. The architect makes it, writes it down, and enforces it in code.

> **Boundary check:** `LOCAL_QUORUM` is strong only **inside** one region. Between regions, copying happens later (asynchronous). So two regions can still accept conflicting writes. Adjustable consistency is a setting for each operation, not a guarantee for the whole system.

## Trade-offs and alternatives

Stronger consistency costs more time and availability. In each table, read **When NOT to use** first. One of these rows would have saved 340 orders.

### Strong consistency (linearizable)

| | |
|---|---|
| **Why** | The data must never be wrong, even for a moment: money, stock, uniqueness, locks |
| **When to use** | Writes that check first and then act ("is there stock? then sell"), unique constraints, money records (ledgers), leader election |
| **When NOT to use** | Very busy counters, feeds, analytics, anything users read far from where it is written |
| **Advantages** | Easy to understand. No code to fix conflicts. No "impossible" states. |
| **Disadvantages** | Higher latency (replicas must coordinate). Less availability during partitions. Lower throughput. |
| **Hidden costs** | Strong consistency across regions adds write latency for every bit of distance. In Cosmos DB, strong and bounded staleness reads cost about **twice the RUs** of weaker levels. Under load, teams weaken it "just for now". |

### Causal and session consistency

| | |
|---|---|
| **Why** | Users must never see an effect before its cause, or lose their own writes |
| **When to use** | Content made by users, conversations, profiles, carts: almost all data that users see |
| **When NOT to use** | Data where **other** users must see changes at once and all together (stock, auctions) |
| **Advantages** | Fixes the problems users notice most, at low cost. Stays available during partitions. |
| **Disadvantages** | Session tokens must be passed between servers that keep no state. Other users can still see old data. |
| **Hidden costs** | If a session token is lost, you silently get eventual consistency. To debug "why did Raju see old data", you need request tracing. |

### Eventual consistency

"Eventually," Rajesh repeats. "Is that today, or next week?"

"On a good day, it's before you finish the question," Suresh says. "On a bad day, it's minutes."

| | |
|---|---|
| **Why** | Highest availability, lowest latency, cheapest |
| **When to use** | Counters, measurements, caches, search indexes, recommendations, feeds |
| **When NOT to use** | Anything with a check-then-act rule (balances, stock, uniqueness) |
| **Advantages** | Any location accepts writes. Reads come from the nearest replica. Keeps working during partitions. |
| **Disadvantages** | Old reads and reads in the wrong order. Writes at the same time conflict and must be settled. |
| **Hidden costs** | Code to settle conflicts (last-writer-wins silently loses data). Confused users. "Eventually" can mean minutes during incidents. |

### Quorums (leaderless)

For example, with three copies and W = 2, one replica can be down and Raju's like is still saved.

| | |
|---|---|
| **Why** | Choose between consistency and speed for each operation, without a single leader |
| **When to use** | When writes must stay available across many nodes, even if some nodes fail |
| **When NOT to use** | When you need true linearizability or transactions over many keys |
| **Advantages** | No leader switching. Reads and writes keep working with some replicas down. |
| **Disadvantages** | R + W > N is not strong in all cases. You still need to settle conflicts. |
| **Hidden costs** | Extra traffic for read repair and anti-entropy. The slowest requests depend on the slowest replica in each quorum. |

### How to choose: the rule

> **Start with session consistency.** Move up to **strong** only for data with a check-then-act rule. Move down to **eventual** for counters and derived data (data calculated from other data). Write down the choice for each type of data. Enforce it in code with conditional writes (write only if a condition is true), not with hope.

| PulseStream feature | Consistency | Why |
|---|---|---|
| Drop stock | **Strong** (one write location, conditional decrease) | Selling too much costs money and trust |
| Payments and refunds | **Strong** (Azure SQL transactions) | Money |
| Creator payout balance | **Strong** | Money |
| Username claim | **Strong** (unique constraint in one write region) | Two users cannot own `@priya` |
| User's own profile, posts, cart | **Session** | You must see your own writes. Others can be a little behind. |
| Comment threads, DMs | **Causal / session + ordering** | Replies must never come before what they answer |
| Order status timeline | **Consistent prefix** at minimum | Never show `Shipped` before `Paid` |
| "Only 12 left!" banner | **Bounded staleness** (old only up to a set limit), or eventual with a short cache | A little old is fine. Checkout checks again strongly. |
| Likes, views, follower counts | **Eventual** | A rough number is fine. The volume is huge. |
| Trending list, analytics | **Eventual** | Derived data, calculated again all the time |

> **Why Azure SQL for payments, and not Cosmos DB with strong reads?** Strong consistency says that everybody reads the newest value. It doesn't say that three records change together. A refund touches the payment, the order and the ledger. In Cosmos DB, a normal transaction ends at one key value, with 100 operations and 2 MB. In SQL, it covers all three. **I'd change when** everything of one payment fits under one key. [Duel in detail](#why-sql/h-sql-or-nosql)

> **Aha!** See that the "Only 12 left!" banner is weak, but checkout is strong. **Showing** data and **deciding** with data can use different consistency for the same data. Show the cheap, slightly old number. At the moment of purchase, protect the rule with a strongly consistent conditional write.

> **Mini-challenge:** Pick a level for each new feature. (a) Gift-card balances. (b) The "typing…" sign in DMs. (c) Whether **you** follow a creator, on your own screen. (d) A creator's weekly earnings chart.

<details><summary>Answer</summary>

(a) Strong, with a conditional write, because it is money. (b) Eventual: it disappears in seconds anyway. (c) Session: you must see your own follow. (d) Eventual or bounded staleness, with a "last updated" time. The payout itself is strong and separate.

</details>

## The Azure blueprint and code

Now each kind of data gets its place. The strict kinds have one place to write, and the relaxed kinds live near the user.

> [!WARNING]
> Redis replication is asynchronous. The primary can confirm a write and then lose it, so don't rely on it alone for strict rules.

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

Cosmos DB sets a **default consistency level on the account**. Each request can make it **weaker**, never stronger. Here is what each level means in practice. Check Microsoft Learn for current details, especially for accounts in several regions.

**In plain English:** you pick one default for the whole account. Each request may ask for **less** consistency, never more. The five levels are the range of models above, offered as settings.

| Level | Guarantee for readers | Typical cost and constraints | Good for |
|---|---|---|---|
| **Strong** | Linearizable: reads see the latest committed write | Writes coordinate across regions. Reads cost about twice the RUs. Not available with multi-region writes. Limits for regions very far apart (check the docs). | Rules on a single item when you cannot use SQL |
| **Bounded staleness** | Reads are behind writes by at most K versions or T seconds, with consistent prefix | Reads cost about twice the RUs. You choose K and T. | "Almost fresh" displays, global leaderboards (rank lists) that promise how fresh they are |
| **Session** (default) | Read-your-writes, monotonic reads and writes, consistent prefix **within a session** | Normal RU cost. Needs the session token. | Most data that users see |
| **Consistent prefix** | No reads in the wrong order. May be behind. | Normal RU cost | Timelines, status histories |
| **Eventual** | Copies agree in the end. Reads may be out of order. | Lowest latency and cost | Counters, reads that are not important |

> **Watch out!** In Cosmos DB, you cannot use **Strong** together with **multi-region writes**. If you allow writes in several regions, you choose availability and fast writes. You must then handle conflicts (last-writer-wins on one property, or your own merge procedure). [Chapter 11](#sd-multi-region) covers this.

> **Boundary check:** bounded staleness keeps its promise by slowing down writers. When replicas are too far behind, Cosmos DB throttles (limits) writes so the limit is not broken (check the docs for current behaviour). This is PACELC as a setting: you paid for freshness with availability.

**Edge cases and exceptions:**

- **Session without a token.** A request with no session token gets no read-your-writes, even on a Session account. It silently behaves like a weaker level.
- **Changing the default.** If you weaken the account default, every client without its own setting changes. Treat it as a migration (a planned move), not a small settings change.

> **Mini-challenge:** Meera asks for Strong consistency **and** multi-region writes, "so we get both". What do you tell her?

<details><summary>Answer</summary>

Cosmos DB does not allow it: multi-region writes and Strong cannot be used together. Keep strict rules in one write region (or in Azure SQL). Use multi-region writes only for data where you are happy to merge conflicts.

</details>

Bicep (Azure's language for describing resources) for the PulseStream account. It shows the shape only, so check the current API version:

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

The Cosmos DB SDK tracks the session token **for each client object**. This is fine with one server. But PulseStream's API runs on dozens of replicas that keep no user state ([Chapter 3](#sd-scaling)).

Raju's write might reach replica 7, and his next read replica 23. The SDK client on replica 23 has never seen his session. The fix: **return the session token to the app, and the app sends it back on the next request**.

**The everyday analogy:** a ticket at a coat counter. Any worker can find your coat if you show the ticket. If you lose it, you wait with everyone else and hope someone remembers you.

The steps in plain words:

1. On a write, read the session token from the response headers.
2. Return it to the caller (for example in a response header, or save it in the user's session in Redis).
3. On the next read for that user, pass the token in the request options.
4. Cosmos DB guarantees that the read includes at least that session's writes. It waits or redirects if needed.

Follow Raju's second request. It lands on a server that has never seen him, and only the token helps:

```mermaid
sequenceDiagram
  participant K as Raju app
  participant R7 as API replica 7
  participant R23 as API replica 23
  participant C as Cosmos DB
  K->>R7: PUT my profile with a new photo
  R7->>C: Upsert the profile
  C-->>R7: Saved, plus a session token
  R7-->>K: 200 OK, token in the x-pulse-session header
  K->>R23: GET my profile, sending the token back
  R23->>C: Read with that session token
  C-->>R23: The profile, including Raju's write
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

In the ASP.NET Core endpoint, the token travels in a header:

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

> **Watch out!** Session tokens are **per partition key range** (a slice of the data), and a combined token can grow large. Store or pass the token only for the data the user really uses. Do not join tokens for the whole database into one huge cookie.

> **Boundary check:** the token guarantees reads for **whoever carries it**. It does nothing for other users. It also does nothing for Raju's laptop if only his phone has the token.

**Edge cases and exceptions:**

- **The replica is behind.** The nearest replica may be behind the token. Then Cosmos DB says the session is not available there yet (a 404 with a specific substatus code; check the docs). The SDK then tries another place. Expect a little extra delay, not an error.
- **A missing or damaged header.** Do not try to read or change the token. If it is missing, do a normal Session read and accept that the data might be old.

> **Mini-challenge:** Raju changes his photo on his phone. Then he opens PulseStream on his laptop and sees the old one. Suggest two fixes.

<details><summary>Answer</summary>

First fix: store the latest session token for each **user** on the server (say in Redis for a minute). Then the next read from any device can use it. Second fix: for a short time after a write, read that user's own profile from the write region.

Both turn a promise for "my device" into a promise for "me".

</details>

### Optimistic concurrency with ETags: no lost updates

Two moderators editing the same creator profile can easily cause a **lost update**. Cosmos DB gives every item an **ETag** (a version stamp). You can write **only if the item has not changed**.

**The everyday analogy:** a shared document refuses your save and says "someone edited this since you opened it, reload?" You lose nothing. You make your change again on top of theirs.

The steps in plain words:

1. Read the item and remember its ETag.
2. Make your change in memory.
3. Write it back with "only if the ETag is still the same".
4. If someone else wrote in between, the database rejects your write (HTTP 412 Precondition Failed).
5. Read again, make your change again, and retry, for a limited number of times.

The same steps as a flowchart:

```mermaid
flowchart TB
  R["Read the item<br/>and remember its ETag"] --> CH["Change it in memory"]
  CH --> W{"Replace it, only if the ETag still matches"}
  W -->|"matches"| OK["Saved"]
  W -->|"412 Precondition Failed<br/>someone else wrote first"| A{"Fewer than 5 attempts so far?"}
  A -->|"yes"| R
  A -->|"no"| FAIL["Give up: too many writers at once"]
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

> **Aha!** In practice, optimistic concurrency is **linearizable for one item**: every successful write was based on the latest version. It is the cheapest way to do a correct check-then-act on one document without any locks.

**A worked example:** two moderators add badges to Priya's profile at the same time.

1. Both read ETag `e1` with badges `[]`.
2. Moderator A saves `[Verified]`, and the ETag becomes `e2`.
3. Moderator B tries to save with `e1` and gets **412**.
4. B reads `[Verified]` again, adds `Top seller` and saves.

Both badges are kept.

> **Boundary check:** an ETag protects **one item**. For a rule across two items, you need a transactional batch within one logical partition, or a database with transactions over many rows.

**Edge cases and exceptions:**

- **A hot (very busy) item** gets many 412 errors and retries. Add jittered backoff. For simple changes, such as adding to a list or adding to a number, you can update only part of the document (check which operations are atomic).
- **Limited attempts.** The limit of five attempts matters. A loop with no limit on a busy item creates a retry storm (a flood of retries) on one document.

> **Mini-challenge:** A developer sees too many 412 errors in the logs. To "fix" them, the developer retries the replace **without** `IfMatchEtag`. What problem comes back?

<details><summary>Answer</summary>

The lost update. A write with no condition replaces whatever the other moderator saved. The 412 errors showed that the system was working. The right fix is to read again and apply the change again, or to have fewer writers on the same item.

</details>

### Drop stock: a strongly consistent conditional decrement in Azure SQL

After the incident, PulseStream moved Drop stock out of the Redis counter that both regions could write. It now lives in **Azure SQL Hyperscale**, which has **one primary** (main database), with zone-redundant replicas for high availability. Every decrease is a conditional write on that one primary.

**The everyday analogy:** one ticket office with one roll of tickets. Shops across town may advertise the show. But every ticket is torn from the same roll, so it cannot sell seat 501 of 500.

The steps in plain words:

1. Lower the stock **only if enough remains**, in one atomic (unbreakable) statement.
2. If a row was updated, the pair is reserved for this buyer.
3. If no row was updated, it is sold out. Tell the buyer, and do not sell too much.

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

Millions of viewers see the "Only 12 left!" banner. It does **not** read this table on every page view. A background job reads the true number every second.

It sends it to Redis and to a Web PubSub broadcast (a live message to all viewers). Viewers see a number that is up to a second old. Only the **checkout** path uses the strongly consistent row.

The full design, including a queue for millions of buyers, is in [Case study 2](#sd-case-flash-sale).

> **Watch out!** Say a Drop has one busy row and 30,000 purchases per second. Every update locks the same row, so buyers wait in line for it. This is called a **contention bottleneck**. At that size, split the stock into **buckets**, for example 50 rows of 100 pairs each. Each buyer gets a random bucket, so updates spread out, and each one is still strongly consistent. You will see this again in the flash-sale case study.

**A worked example:** one pair is left. Two buyers' `UPDATE`s arrive within a microsecond. SQL locks the row for updates, so they run one after the other.

- The first sees `Remaining = 1`, lowers it to 0, and gets `@@ROWCOUNT = 1`.
- The second finds that `Remaining >= 1` is false, gets 0, and shows "Sold out".

Negative stock is not possible, whatever the timing.

> **Boundary check:** this is strong **inside** the primary. Copying to other regions happens later. So a forced failover can lose the reservations from the last few seconds. After any failover, compare orders with stock and fix differences ([reconciliation after the Drop](#sd-case-flash-sale/h-deep-dive-9-reconciliation-after-the-drop)).

**Edge cases and exceptions:**

- **A timeout after the commit.** The `UPDATE` is saved, but the reply is lost, and the client tries again. Now one buyer has two pairs. Record the reservation with a unique order ID in the same transaction, so the retry finds it.
- **Empty buckets.** With buckets, one empty bucket does not mean sold out. Try another bucket before you tell the buyer.

> **Mini-challenge:** `TryReserveAsync` times out after 3 seconds, and the app retries twice. Under load, how many pairs can one buyer get, and what is the fix?

<details><summary>Answer</summary>

Up to three, if each attempt was saved but its reply was slow. Make the reservation idempotent. In one transaction, add a reservation row with the order ID as its key, and lower the stock. Then a retry with the same order ID reserves nothing new.

</details>

### Azure SQL: isolation and replication

- **Isolation:** Azure SQL Database turns on **read committed snapshot isolation (RCSI)** by default, so readers do not block writers. You can also use **snapshot isolation** for one transaction. Neither one stops **write skew**. For rules across rows (such as "at least one moderator on duty"), use `SERIALIZABLE`, or lock the rows you read with `UPDLOCK`.
- **Replication:** inside a region, the high-availability replicas keep committed data safe. **Active geo-replication and failover groups copy asynchronously** (a little later) to other regions. Readable copies in other regions (geo-secondaries) are **eventually consistent** with the primary. A forced failover can lose the last few seconds of writes. This allowed loss is your RPO (recovery point objective). Read from geo-secondaries only for data that may be a little behind.

> **Boundary check:** if you read "my orders" from a geo-secondary just after checkout, you break read-your-writes. The new order may not be there yet. Send a user's own recent writes and reads to the primary.

```csharp
// Write skew protection: lock the rows we read so the invariant can't be broken concurrently.
await using var tx = (SqlTransaction)await conn.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
// SELECT COUNT(*) FROM dbo.ModeratorShifts WITH (UPDLOCK) WHERE StreamId = @s AND OnDuty = 1;
// if count > 1 then UPDATE ... SET OnDuty = 0 WHERE ModeratorId = @me ...
await tx.CommitAsync(ct);
```

### Azure Managed Redis: fast, and only as consistent as you design it

"So we throw Redis out?" Amit asks after the incident.

"No," Suresh says. "It counted the likes all evening, and nobody complained. We gave it the wrong job when we gave it the stock."

- **Replication is asynchronous.** The primary can confirm a write and then fail before copying it, so the write is lost. The `WAIT` command makes this risk smaller, but it does not make Redis strongly consistent.
- **Active geo-replication** (writes in several regions) merges writes made at the same time, using conflict-free replicated data types. For counters, the increases and decreases from both sides are **added together**. This is perfect for likes and **completely wrong for stock**, as the story at the start showed.
- **Use it for:** like and view counters, caches, rate-limit counters, presence (who is online). **Do not** use it as the main source of truth for anything with a rule that must not break.

> **Boundary check:** a failover can lose writes that were confirmed. Active geo-replication always merges and never refuses. This is fine for anything where being wrong by a few does not matter: likes, presence, rate-limit time windows.

### Production guardrails

Suresh starts the list with one word: stock. "And now I need one line that says why."

"Because I never want to say sorry to 340 people again," Rajesh says. That fits on one line.

- [ ] Every type of data in the data catalogue (list of data) has a **written consistency level** and a one-line reason.
- [ ] Every check-then-act rule (stock, balance, uniqueness) is protected by a **conditional write** in **one write location**. This can be a SQL statement, an ETag match, or a unique constraint.
- [ ] No such rule lives in an **active-active** or **multi-write** store.
- [ ] Session tokens are passed between API replicas on paths that need read-your-writes.
- [ ] Consistency settings for one request are **only weaker** than the account default, and someone reviews them.
- [ ] Paths that show data and paths that decide are separate (cheap, older data to show, a strong check to decide).
- [ ] A single very busy row has a plan (buckets) before a big event.
- [ ] Geo-secondaries are never read for data that must be fresh.
- [ ] Rules that can suffer write skew use serializable isolation or explicit locks, with a test that runs two transactions at the same time.
- [ ] Dashboards show replication lag and Cosmos DB consistency measurements, with alerts.

## Back-of-the-envelope

Meera asks, "If strong is so safe, why don't we take it everywhere?"

Suresh answers with two prices: one in milliseconds, one in request units. The numbers are illustrative.

### What does strong consistency cost in latency?

Take PulseStream's two regions plus a third one for voting: **Central India**, **Southeast Asia** and **South India**. Use these **illustrative** round-trip times (RTT). Measure your own, because they change with the network routes:

```text
Central India  <-> South India    ~ 20 ms RTT
Central India  <-> Southeast Asia ~ 60 ms RTT
South India    <-> Southeast Asia ~ 50 ms RTT
Within one region (across zones)  ~ 1-2 ms RTT
```

**Quorum write latency = time until the W-th fastest replica confirms.**

- Leader in Central India, N = 3 regions, **W = 2** (majority). The leader counts itself, and the fastest other replica is South India at 20 ms. **Write ≈ 20 ms + processing.**
- Same setup, **W = 3** (all). It must wait for Southeast Asia. **Write ≈ 60 ms.**
- **Session consistency, one write region, copying later.** The write commits inside Central India's zones. **Write ≈ 2 ms.**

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

At 30,000 writes per second, the difference between 2 ms and 60 ms is more than user waiting time. Each write that is still running holds a connection. **Little's Law** says connections in use = rate × time:

```text
30,000 writes/s x 0.002 s =    60 concurrent writes
30,000 writes/s x 0.060 s = 1,800 concurrent writes
```

That is thirty times more work open at once, for the same traffic. That is why PulseStream uses strong consistency only for the **few** operations that need it.

> **Boundary check:** "W = 2 costs 20 ms" is true only while South India is healthy. If you lose it, every majority write waits for Southeast Asia's 60 ms. If you lose both, majority writes stop. Latency and availability are the same trade, seen on different days.

> **Mini-challenge:** South India is down for maintenance during a Drop, with 30,000 writes per second and W = 2. Estimate the write latency and the number of writes running at once.

<details><summary>Answer</summary>

Every write now waits for Southeast Asia: about 60 ms. So 30,000 × 0.06 ≈ 1,800 writes at once, thirty times the usual 60. Check that connection pools and the database can handle this before you plan maintenance during a Drop.

</details>

### What does it cost in Cosmos DB request units?

Strong and bounded staleness reads cost about **2×** the RUs of session or eventual reads. Say PulseStream serves **200,000 profile reads per second** at about 1 RU each:

```text
Session:  200,000 x 1 RU = 200,000 RU/s
Strong:   200,000 x 2 RU = 400,000 RU/s
```

Paying for double throughput for data that does not need it wastes real money every month. Check the current pricing page. The point is the ratio, not the price.

> **Boundary check:** "1 RU per read" assumes a point read (one item by its ID) of a small item, about 1 KB. Bigger items and queries cost more at every level. So measure your own request charges before you multiply.

## Production war stories

> **Production war story: the leaderboard that went backwards.** PulseStream's "Top creators this week" leaderboard (rank list) read from the nearest Cosmos DB region, with eventual consistency. During a creator contest, a creator refreshed the page. She saw her rank go from 3rd to 5th to 3rd. She said PulseStream was cheating in the contest. The data itself was fine. The reads were jumping between replicas that were behind by different amounts.
>
> **Fix:** bounded staleness for the contest leaderboard, and a "last updated 20:14:05" time on screen. Users accept old data when they can see its age. They do not accept time going backwards.

> **Production war story: the double username.** Someone turned on "multi-region writes" for the user accounts container, to make sign-up faster in Southeast Asia. Two people signed up as `@chai.lover` within a second of each other, one in each region. Both succeeded. Last-writer-wins settled the conflict by silently replacing one account's email.
>
> **Fix:** usernames moved to a container with one write region and a unique key. Sign-up in Southeast Asia became 40 ms slower, and nobody noticed.

> **Production war story: the moderator write skew.** The app code checked the "at least one moderator on duty" rule under RCSI. During a shift change, two moderators clicked "end shift" within a second of each other. A live stream then had no moderator for 11 minutes.
>
> **Fix:** the shift-change transaction now reads with `UPDLOCK` at serializable isolation. A test runs both sign-offs at the same time and checks that one of them is refused.

## Interview corner

Answer each one aloud first, then compare. If your first answer begins with "pick two", read the CAP section again.

**Q: Explain CAP in one sentence, correctly.**
A: When a network partition separates replicas, a system must choose. It can refuse some requests and stay consistent, or answer all requests and let copies differ. When there is no partition, PACELC adds that you still trade latency against consistency.

**Q: Is Cosmos DB CP or AP?**
A: It depends on the consistency level you set. Strong behaves like PC/EC. Session, consistent prefix and eventual behave like PA/EL. You cannot use strong with multi-region writes.

**Q: What's the difference between serializable and linearizable?**
A: Serializable is a guarantee about transaction isolation: transactions appear to run one at a time, in some order. Linearizable is a consistency guarantee about one object: each operation appears to happen at one moment, in real-time order, as if there is one copy. Strict serializability means both.

**Q: Does R + W > N give you strong consistency?**
A: It guarantees that the read group and the write group overlap, so reads usually see the latest write. But it is not linearizable without extra methods. This is because of sloppy quorums, writes at the same time and partly failed writes.

**Q: A user updates their profile and immediately sees the old one. What consistency guarantee is missing and how do you fix it?**
A: Read-your-writes is missing. Use session consistency and pass the session token between servers. Or send the user's reads to the leader for a short time after a write.

More practice: [Tier 1](#sd-interview-tier1) covers CAP basics. [Tier 2](#sd-interview-tier2) covers quorums and session guarantees. [Tier 3](#sd-interview-tier3) covers consistency design across regions.

## Check your understanding

1. In one sentence, what does CAP say?

<details><summary>Answer</summary>

During a network partition, a replicated system must choose for each piece of data. It can refuse some requests (consistency), or answer with data that may be old or conflicting (availability).

</details>

2. Why did the geo-replicated Redis counter sell too much, even though nothing crashed?

<details><summary>Answer</summary>

It was AP. Both regions kept lowering their own copies during the 89-second partition, and the CRDT merge added the subtractions together. An AP stock counter will always sell too much in this case.

</details>

3. Is R + W > N strong consistency?

<details><summary>Answer</summary>

No. It guarantees an overlap. But some things can still return old values, or values that change back and forth. These are partial writes, writes at the same time, choosing a winner by clock time and sloppy quorums.

</details>

4. What happens if a Session-level Cosmos DB read arrives without a session token?

<details><summary>Answer</summary>

It gets no read-your-writes guarantee for that user, and may return old data. Pass the token between servers.

</details>

5. Which anomaly does snapshot isolation still allow, and how do you stop it?

<details><summary>Answer</summary>

Write skew. Use serializable isolation, lock the rows you read with `UPDLOCK`, or put the conflict into one row that both transactions must update.

</details>

6. The "Only 12 left!" banner and checkout read the same stock. Should they use the same consistency?

<details><summary>Answer</summary>

No. The banner can be a second old for millions of viewers. Checkout protects the rule with a strong conditional write. Showing data may use old values, but decisions must be strong.

</details>

## Key takeaways

- **Partitions will happen** once data is replicated. From inside a node, "slow" and "dead" look the same.
- **CAP:** during a partition, choose consistency (refuse) or availability (let copies differ). The choice is for each piece of data, not for the whole product.
- **PACELC:** without a partition, you still trade **latency** for **consistency** on every request.
- The **consistency models**, from strongest to weakest, are linearizable, sequential, causal, session guarantees, consistent prefix and eventual. Pick one for each feature.
- **Isolation levels** (read committed to serializable) are a different thing. Snapshot isolation still allows **write skew**.
- **Quorums** (R + W > N) give an overlap, not guaranteed linearizability.
- On Azure, use **Cosmos DB session** as the default. For strict rules, use **strong conditional writes** in one write location (Azure SQL or ETags). Use **Redis and eventual** for counters.
- **Shown data can be old. Decisions must be strong.**

## Next steps

- [Chapter 9 · IDs, locks, consensus and clocks](#sd-coordination)
- [Chapter 11 · Multi-region and disaster recovery](#sd-multi-region)
- [Chapter 4 · Replication, partitioning and sharding](#sd-replication-sharding)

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
