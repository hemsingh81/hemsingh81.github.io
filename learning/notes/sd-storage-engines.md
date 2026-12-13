---
title: Chapter 5 · SQL vs NoSQL and storage engines
track: System Design
date: 2026-12-01
summary: Why one database can't be a bank ledger, a hit counter and a firehose at the same time — choosing the right data model, and what really happens inside B-trees, LSM-trees, write-ahead logs, indexes and Bloom filters, with an Azure blueprint for PulseStream's polyglot redesign.
---

## In short

Every database is a set of trade-offs frozen into software. **Relational** databases are brilliant at correctness and flexible queries; **document**, **key-value**, **wide-column**, **graph**, **time-series**, **search** and **vector** stores each give up something to be brilliant at one shape of data. Under the hood, the big choice is **B-tree** (read-friendly, updates in place) versus **LSM-tree** (write-friendly, appends and compacts later). This chapter teaches you to pick the right shape for each job, and to *see* what your choice costs on disk.

> **Related tracks:** [Databases in Depth: Ch 1 · How databases store data on disk and in memory](#db-storage-internals); [Databases in Depth: Ch 5 · PostgreSQL architecture, MVCC and vacuuming](#db-postgres-mvcc).

## The scaling crisis

**Year 2, spring. 1.8 million users.**

Since [Chapter 4](#sd-replication-sharding), PulseStream's data has lived in Azure SQL: user and post data spread across shards, read replicas soaking up the browsing traffic. It works. Tanvi Reddy, PulseStream's database and data engineer, even took a weekend off. On Sunday evening she's at her cousin's wedding reception, plate of biryani in one hand, when her phone lights up with a graph she has never seen go vertical.

Then **Anushka Rathore** posted a 14-second teaser for her first Drop.

**19:00:04.** The video goes up. Anushka has 3.1 million followers by now, and her fans have a ritual: like within the first minute.

**19:00:40.** The likes endpoint p99 climbs from 30 ms to 900 ms. Each like does two things inside one transaction:

```sql
INSERT INTO Likes (PostId, UserId, CreatedAt) VALUES (@postId, @userId, SYSUTCDATETIME());
UPDATE Posts SET LikeCount = LikeCount + 1 WHERE PostId = @postId;
```

The `INSERT` is fine. The `UPDATE` is not. Every single like in the world, for this one post, wants an exclusive lock on **the same row**. They queue up behind each other like cars at a single toll booth.

**19:02:15.** It spreads. The same database also holds the `ClientEvents` table, where the mobile app logs every view, scroll and tap for analytics: about 40,000 inserts a second at this hour, with **six secondary indexes** that the growth team added "just in case". The transaction log is now the busiest thing in the building. Write latency on the log disk climbs from 1 ms to 25 ms.

**19:03:30.** Checkout for the upcoming Drop, which runs on the same shard group for "simplicity", starts timing out. Orders wait behind likes. Likes wait behind analytics events. Analytics events wait behind the log.

**19:06.** Sid (Siddharth Nair, backend engineer #1) kills the analytics writes with a feature flag. The log breathes. Checkout recovers. The like counter on Anushka's post is wrong by about 40,000 for the rest of the evening, because the app's retry logic gave up on thousands of updates.

The post-mortem the next morning is short. Tanvi draws three boxes on the whiteboard.

> **Tanvi:** "We're asking one database engine to be three different things at once. A **bank ledger** for orders and payments: every write must be correct, forever. A **hit counter** for likes: millions of tiny increments to a few hot rows, where being off by a few for a second is fine. And a **firehose** for analytics: a torrent of append-only events that nobody reads one at a time."
>
> **Ira Deshpande (CTO):** "And Azure SQL is…?"
>
> **Tanvi:** "Superb at the first one. Fine at the second if we design it right. Wrong for the third at this volume."
>
> **Ishaan Kapoor (CEO):** "So we need a different database?"
>
> **You:** "We need *the right* database for each job. And before we pick, everyone in this room should understand what a database actually does with a write. Otherwise we'll pick by logo."

That's this chapter.

> **Aha!** The crisis wasn't "SQL is slow". It was **three workloads with opposite needs sharing one engine, one log and one lock manager**. Most "we outgrew SQL" stories are really "we put the firehose in the ledger" stories.

## The core mechanism in plain English

### 1. Data models: eight shapes of data

Think of a big restaurant kitchen. Nobody stores everything in one cupboard. The **walk-in fridge** holds fresh ingredients, the **spice rack** has hundreds of tiny jars you grab by name, the **order spike** holds tickets in the order they arrived, the **recipe binder** is organised by dish, and the **ledger** in the office records every rupee. Same building, different storage, because the *access pattern* is different.

Where the analogy breaks: a kitchen can move the butter from the fridge to the counter in a second. Moving a billion rows from one database to another takes months, so the first choice matters more than it looks.

Databases are the same. Here are the eight shapes you'll meet.

#### Relational (tables, rows, joins)

**How it thinks:** data lives in tables with a fixed schema. Relationships are expressed by keys, and you **join** at query time. The query language (SQL) is declarative: you say *what* you want, and the optimiser decides *how*.

**Brilliant at:** correctness (transactions, constraints, foreign keys), ad-hoc queries nobody predicted, reporting across entities, and data that is genuinely relational: an order has lines, lines point at products, products belong to creators.

**Struggles with:** massive write throughput to a single node, very hot rows, schemas that change every week, and horizontal scaling (possible, as [Chapter 4](#sd-replication-sharding) showed, but it's work you do yourself).

**PulseStream example:** orders, payments, Drop inventory, creator payouts. **Azure:** Azure SQL Database, Azure Database for PostgreSQL flexible server.

#### Document (JSON documents, grouped in collections)

**How it thinks:** each record is a self-contained document, usually JSON, that can nest arrays and objects. There's no fixed schema across documents. You fetch a whole document by its key, or query by fields.

**Brilliant at:** data you read and write as **one unit**: a user profile with its settings, a post with its caption, tags and media list. One read, no joins. Schemas can evolve document by document.

**Struggles with:** many-to-many relationships, joins across collections (often not supported, or slow), and transactions across many documents (limited scope in most document stores).

**PulseStream example:** posts, creator profiles, Drop pages. **Azure:** Cosmos DB for NoSQL; Cosmos DB for MongoDB (vCore), which Microsoft has been rebranding as Azure DocumentDB (check the current name).

#### Key-value (a giant dictionary)

**How it thinks:** `key → value`. That's it. The value is opaque (or has a few simple types like counters, lists, sets). You get, set, delete and maybe increment by key.

**Brilliant at:** extreme speed and simplicity: sessions, caches, feature flags, rate-limit counters, "has this user liked this post?" checks.

**Struggles with:** anything that isn't "I know the exact key". No ad-hoc queries, no secondary indexes (or very limited ones).

**PulseStream example:** sessions, like counters, rate limiting. **Azure:** Azure Managed Redis (in memory), Azure Table Storage (durable, cheap), Cosmos DB point reads.

#### Wide-column (rows with many, sparse, sorted columns)

**How it thinks:** a table where each row has a **partition key** (which node holds it) and **clustering columns** (how rows are sorted *inside* that partition). Rows can have different columns. Data is designed around the queries you'll run, often duplicated for each query.

**Brilliant at:** enormous write volumes, time-ordered data per entity ("the last 100 comments on post X"), and spreading load evenly over hundreds of nodes. Most wide-column engines are built on LSM-trees, which we'll meet shortly.

**Struggles with:** ad-hoc queries, joins, and anything that wasn't designed into the table up front. Deletes are expensive (tombstones; see war story 2).

**PulseStream example:** comments per post, notification inbox per user. **Azure:** Azure Managed Instance for Apache Cassandra (real Apache Cassandra, managed), Cosmos DB for Apache Cassandra (Cassandra wire protocol on the Cosmos DB engine).

#### Graph (nodes and edges)

**How it thinks:** entities are **nodes**, relationships are **edges**, and both can have properties. Queries *walk* the graph: "followers of followers who also bought from Anushka".

**Brilliant at:** deep, variable-length relationships: recommendations, fraud rings, social distance, permission hierarchies.

**Struggles with:** simple bulk queries ("all posts from yesterday"), very high write rates, and global analytics over the whole graph. Many teams adopt a graph database for a problem that two well-indexed tables could have solved.

**PulseStream example:** "people you may follow", fraud detection on Drop purchases. **Azure:** Cosmos DB for Apache Gremlin.

#### Time-series (timestamped measurements)

**How it thinks:** every record is `(time, series identity, values)`. Data arrives roughly in time order, is rarely updated, and is queried by time range with aggregation: "average watch time per minute in the last 6 hours, by country".

**Brilliant at:** metrics, telemetry, clickstream, IoT. Heavy compression, fast range scans, automatic retention ("delete anything older than 90 days").

**Struggles with:** updates, point lookups by non-time keys, transactions.

**PulseStream example:** the `ClientEvents` firehose. **Azure:** Azure Data Explorer (and Microsoft Fabric Real-Time Intelligence, which uses the same query language, KQL; check current names), fed by Event Hubs.

#### Search (inverted index)

**How it thinks:** instead of "row → words", it stores "word → list of documents containing it" (an inverted index), plus ranking. It's built for "find documents matching these words, best first".

**Brilliant at:** full-text search, typo tolerance, facets, relevance ranking.

**Struggles with:** being the source of truth. It's usually a **derived copy** fed from your main database, and it's eventually consistent.

**PulseStream example:** searching creators, products and captions. **Azure:** Azure AI Search (its full-text engine is built on Apache Lucene). Deep dive in [Chapter 10](#sd-data-pipelines).

#### Vector (embeddings and nearest-neighbour search)

**How it thinks:** each item is a list of numbers (an **embedding**) that captures meaning. Queries find the nearest vectors: "videos similar to this one".

**Brilliant at:** semantic search, recommendations, RAG for AI features.

**Struggles with:** exact matching, filtering-heavy queries (unless the engine handles filters well), and being a source of truth.

**PulseStream example:** "more like this" for videos. **Azure:** Azure AI Search vector fields, Cosmos DB vector search, PostgreSQL with pgvector. The full story lives in [Semantic search and vector stores](#azure-semantic-search) and [Embeddings in depth](#azure-embeddings).

#### The eight shapes side by side

| Model | Unit of access | Query power | Write scale | Consistency (typical) | Schema | PulseStream use | Azure service |
|---|---|---|---|---|---|---|---|
| Relational | Rows, joins | Highest (ad hoc SQL) | One primary per shard | Strong, ACID | Fixed, enforced | Orders, payments, payouts | Azure SQL, PostgreSQL flexible server |
| Document | Whole document | Good within a collection | Very high, partitioned | Tunable | Flexible | Posts, profiles, Drop pages | Cosmos DB for NoSQL, Azure DocumentDB |
| Key-value | One key | Key only | Extreme | Strong per key or eventual | None | Sessions, counters, flags | Azure Managed Redis, Table Storage |
| Wide-column | Partition + sorted rows | Designed-in queries only | Extreme, LSM-based | Tunable (quorums) | Per table, sparse | Comments, inboxes | Managed Instance for Apache Cassandra |
| Graph | Traversals | Relationship queries | Moderate | Varies | Flexible | Follow suggestions, fraud | Cosmos DB for Apache Gremlin |
| Time-series | Time ranges | Aggregations over time | Very high, append-only | Eventual (ingest delay) | Semi-structured | Clickstream, metrics | Azure Data Explorer, Fabric RTI |
| Search | Ranked matches | Full text, facets | Batched indexing | Eventual (derived) | Defined index | Search box | Azure AI Search |
| Vector | Nearest neighbours | Similarity + filters | Moderate | Eventual (derived) | Defined index | "More like this" | AI Search, Cosmos DB, pgvector |

#### Choosing, as a decision tree

```mermaid
flowchart TB
  Q1{"Must several records<br/>change together, always correctly?"}
  Q1 -->|"Yes"| REL["Relational<br/>Azure SQL or PostgreSQL"]
  Q1 -->|"No"| Q2{"Do you always know<br/>the exact key?"}
  Q2 -->|"Yes, tiny values,<br/>very hot"| KV["Key-value<br/>Azure Managed Redis"]
  Q2 -->|"Yes, a whole<br/>object at a time"| DOC["Document<br/>Cosmos DB for NoSQL"]
  Q2 -->|"No"| Q3{"What is the question?"}
  Q3 -->|"Words, relevance"| SRCH["Search<br/>Azure AI Search"]
  Q3 -->|"Meaning, similarity"| VEC["Vector<br/>AI Search, Cosmos DB, pgvector"]
  Q3 -->|"Time ranges,<br/>aggregates"| TS["Time-series<br/>Azure Data Explorer"]
  Q3 -->|"Many hops of<br/>relationships"| GR["Graph<br/>Cosmos DB for Gremlin"]
  Q3 -->|"Huge writes, sorted<br/>per partition"| WC["Wide-column<br/>Cassandra"]
```

> **Watch out!** The decision tree starts with "must several records change together correctly?" for a reason. If the answer is yes and you pick anything but a relational store, you'll spend the next two years rebuilding transactions by hand, badly.

**A worked example: Tanvi's whiteboard, sorted.**

| Workload | Must records change together? | How it's read | Model |
|---|---|---|---|
| Drop order: reserve stock, create order, record payment | Yes, always | By order, by user, ad hoc reports | Relational |
| A post with caption, tags and media list | No | Whole object by id | Document |
| "Post 42 has 3,104,212 likes" | No, and a second's lag is fine | By exact key, constantly | Key-value |
| 40,000 client events a second | No | Aggregated by time range | Time-series |

> **Boundary check:** the tree picks a **model**, not a product, and a workload can need two. The like **record** must be unique (a constraint), while the like **count** is a hot number. Split the workload before you choose.

**Edge cases and exceptions:**

- **Multi-model products blur the lines.** Cosmos DB speaks document, key-value, graph and Cassandra APIs; PostgreSQL does JSON, vectors and time-series extensions. Choose by access pattern first, then see whether a store you already run covers it.
- **"We'll need graph queries one day."** Then it's a derived copy you build that day, not today's source of truth.

> **Mini-challenge:** Ishaan wants "creator payouts": every Friday, each creator receives their share of the week's Drop revenue, and finance must be able to explain every rupee. Which branch of the tree, and why not Cosmos DB "because it scales"?

<details><summary>Answer</summary>

Relational. A payout touches several records that must change together (the payout, the ledger entries, the creator's balance), and finance will ask questions nobody predicted. Payouts run weekly at modest volume, so the scale argument doesn't apply.

</details>

### 2. ACID vs BASE

These are two philosophies, not two products.

**In plain English:** ACID says "I will never show you a half-done change, and once I say yes, it stays done". BASE says "I will always answer quickly, and everyone will agree in the end".

**ACID** is the promise a bank makes:

- **Atomicity**: a transaction happens completely or not at all. Debit and credit, never just one.
- **Consistency**: the database moves from one valid state to another; constraints (no negative stock, every order line has an order) are never broken.
- **Isolation**: concurrent transactions don't see each other's half-finished work (how strictly depends on the isolation level; see section 13).
- **Durability**: once it says "committed", it survives a crash.

**BASE** is the promise a social feed makes:

- **Basically Available**: the system answers, even if some parts are down.
- **Soft state**: data may be changing in the background (replicas catching up).
- **Eventually consistent**: if writes stop, all copies converge to the same value.

Analogy: ACID is a **notary**: slow, careful, every signature witnessed. BASE is **word of mouth**: fast, everyone hears eventually, and for a few seconds two friends might tell you different things.

Where the analogy breaks: a notary isn't always slow. A well-designed ACID transaction on one row takes about a millisecond. ACID gets expensive when transactions **collide** on the same rows, or span machines.

**A worked example:** buying the last pair in a Drop.

```sql
BEGIN TRANSACTION;
UPDATE dbo.DropStock SET Remaining = Remaining - 1
WHERE DropId = @dropId AND Remaining > 0;          -- 0 rows if sold out
IF @@ROWCOUNT = 1
    INSERT INTO dbo.Orders (OrderId, UserId, DropId, Status, TotalMinor, CreatedAt)
    VALUES (@orderId, @userId, @dropId, 'Pending', @total, SYSUTCDATETIME());
COMMIT;
```

Two fans racing for the last pair can't both win: the second `UPDATE` waits for the first's lock, then finds `Remaining = 0`. Kunal's like on the teaser needs none of this; if the count shows 3,104,211 for a second, nobody is harmed.

> **Boundary check:** ACID stops at the edge of one database. The moment an order lives in Azure SQL and the payment at PaySetu, no transaction covers both; you need a saga, an outbox or idempotent retries ([Chapter 8](#sd-resilience) and the Services track).

**Edge cases and exceptions:**

- **"ACID" doesn't mean "serialisable".** Most databases default to read committed, which still allows lost updates if you read a value, compute in the app and write it back. Do the arithmetic in the `UPDATE` itself, as above.
- **Durable on the primary isn't durable everywhere.** With asynchronous geo-replication, a failover can lose the last few seconds of committed transactions. Check the recovery point objective your configuration promises.

> **Aha!** It's not "SQL = ACID, NoSQL = BASE" any more. Cosmos DB offers transactions within a logical partition and a strong consistency level; Azure SQL offers readable secondaries that are eventually consistent. The question is **per operation**: does *this* write need ACID? PulseStream's payment does. Its like counter doesn't.

### 3. Normalisation vs denormalisation

**Normalised** data stores each fact **once**. The creator's display name lives in the `Creators` table; posts point to the creator by ID, and you join to show the name.

**Denormalised** data **copies** facts to where they're read. Each post document embeds the creator's display name and avatar URL, so the feed can render with one read.

Think of a phone contact list versus business cards. Normalised: one contact list, everyone looks it up. Denormalised: a business card in every wallet; fast to read, but when someone changes their number, thousands of cards are out of date.

| | Normalised | Denormalised |
|---|---|---|
| Reads | Need joins | One read |
| Writes | Update one place | Update every copy (or accept staleness) |
| Storage | Minimal | Duplicated |
| Consistency | Automatic | Your job (events, background jobs) |
| Best for | Ledgers, admin data, anything edited often | Read-heavy views: feeds, product pages |

PulseStream's rule: **normalise the source of truth, denormalise the read models.** When a creator changes their display name, an event updates the copies in the background (the pattern from [Services Chapter 3](#services-data)).

**A worked example (illustrative):** Anushka renames herself from "Anushka R" to "Anushka Rathore". The `Creators` row changes once, in a millisecond. Her 4,000 post documents each embed the old name, so a background job patches 4,000 documents over the next minute. For that minute, some feed cards show the old name. Nobody notices, and that's exactly the deal you made.

> **Boundary check:** denormalise only what is **read far more than it changes**. A display name changes a few times a year and is read millions of times a day; perfect. A stock count changes every second; copying it everywhere means copies that are always wrong.

**Edge cases and exceptions:**

- **Some copies must never be updated.** An order line stores the price and product name **at the time of purchase**. That's not stale data; it's history. Mark these snapshot fields clearly so nobody's sync job "fixes" them.
- **The sync job can fail halfway.** Make it idempotent and resumable, and keep a periodic check that compares the copies with the source.

### 4. Schema-on-write vs schema-on-read

- **Schema-on-write** (relational): the database checks every write against the schema. Bad data is rejected at the door. Changing the schema means a migration.
- **Schema-on-read** (document, data lake): the database stores whatever you give it. The *reader* interprets it. Changing shape is easy; old documents may look different from new ones forever.

**The everyday analogy:** passport control versus a shoebox of receipts. Passport control checks every document at the border, so everything inside is valid. The shoebox accepts anything, and the accountant sorts it out in April, cursing.

**A worked example:** posts began with one `videoUrl` field (version 1). Version 2 allowed several clips, so new posts have a `media` array instead. A reader now does: if `schemaVersion` is 1, wrap `videoUrl` into a one-item `media` array; otherwise use `media`. Old documents are upgraded lazily, the next time each is written, and a background job mops up the rest.

> **Watch out!** "Schemaless" never means "no schema". It means the schema lives **in your code** instead of the database. Every reader must cope with every version of the document ever written. Version your documents (`"schemaVersion": 3`) from day one.

**Edge cases and exceptions:**

- **Missing is not the same as null.** A field that's absent in old documents and `null` in new ones can behave differently in queries and indexes. Decide which one "no value" means, and write it consistently.
- **Old versions live forever** unless you backfill. Lazy upgrades never touch a post nobody edits. If you want to delete the version-1 reader code, run a backfill first.

### 5. Polyglot persistence

**Polyglot persistence** means using several kinds of database in one system, each for the job it's best at. It's what PulseStream is about to do.

The benefit is obvious: each workload gets the right engine. The costs are less obvious and very real: more things to run, monitor, back up, secure and learn; data copied between stores (and therefore eventual consistency between them); and more ways for an on-call engineer to be confused at 3 a.m.

The rule: **add a new data store only when a workload clearly hurts in the current one, and you can name the owner.** Two or three well-chosen stores is healthy. Nine is a museum.

**The everyday analogy:** a home kitchen with a bread maker, a rice cooker, a waffle iron and a yoghurt machine. Each is great at one job. Each also needs a cupboard, cleaning and a manual, and half of them are gathering dust by spring.

> **Boundary check:** the moment data lives in two stores, writing to both is not atomic. If the app writes the order to Azure SQL and then crashes before publishing the event, the search index never hears about it. Use one source of truth plus a reliable feed (an outbox or a change feed) rather than "dual writes" from the app.

**Edge cases and exceptions:**

- **Restores don't line up.** Restore Azure SQL to 10:00 and Cosmos DB to 10:00 and they still disagree, because each backup is consistent only with itself. Derived stores must be rebuildable from the source.
- **Security multiplies.** Every store needs its own access control, private endpoints, keys or managed identities, and audit logs. Count that work before you add one.

### 6. Under the hood: the write-ahead log

Here's a question that sounds simple: how does a database promise that a committed write survives a power cut?

Writing the change directly into the data files is slow (they're big, and the change touches random places) and dangerous (a crash halfway through a page leaves garbage). So almost every serious database uses a **write-ahead log (WAL)**, also called the transaction log or redo log.

**In plain English:** before changing anything, write down what you're about to change in a notebook that only ever grows at the end. If the lights go out, the notebook tells you how to finish or undo the work.

Analogy: a busy restaurant. The chef doesn't rearrange the whole pantry every time an order comes in. The waiter writes each order on the **order pad** first, in sequence. If the kitchen catches fire, the pad tells you exactly which orders were promised. Reorganising the pantry can happen later, calmly.

**The algorithm, step by step:**

1. A transaction changes some data. The database changes the affected **pages in memory** (the buffer pool) and marks them "dirty".
2. It describes each change as a small **log record** ("page 4711, slot 3, LikeCount 12 → 13") and appends it to the **end** of the log file. Appending is sequential, which disks love.
3. On **commit**, the database forces the log to stable storage (an fsync or equivalent). Only when that returns does the client hear "committed". The data pages may still be dirty in memory; that's fine.
4. Many transactions committing at the same moment share one flush. This is **group commit**, and it's why databases can commit thousands of transactions a second on one log.
5. Periodically, a **checkpoint** writes dirty pages to the data files and records how far the data files are up to date.
6. After a crash, **recovery** reads the log from the last checkpoint: it **redoes** committed changes that hadn't reached the data files, and **undoes** changes from transactions that never committed.

```mermaid
flowchart TB
  TX["Transaction:<br/>UPDATE LikeCount"] --> BP["Change page in memory<br/>buffer pool, page now dirty"]
  BP --> LOG["Append log record<br/>to end of WAL"]
  LOG --> FLUSH["On commit: flush WAL<br/>group commit shares one flush"]
  FLUSH --> ACK["Tell client: committed"]
  BP -.->|"later, in background"| CKPT["Checkpoint writes dirty pages<br/>to data files"]
  CRASH["After a crash"] --> REC["Recovery replays the WAL<br/>redo committed, undo the rest"]
```

> **Aha!** This is why the log disk was the bottleneck in the crisis. **Every** write on that database, likes, events and orders alike, had to flush through the same sequential log. The log is the database's single heartbeat. If you flood it with analytics events, the payment transactions wait in the same queue.

**A worked example (illustrative):** at 19:02, the log flush takes 1 ms and 300 transactions are waiting to commit. Group commit flushes them together: 300 commits in about 1 ms. At 19:03 the log disk is saturated by `ClientEvents`, and each flush takes 25 ms. Now every commit, including an order, waits at least 25 ms, and the queue behind it grows. Nothing was "slow" about the order itself; it was standing in the wrong queue.

> **Boundary check:** the WAL makes a commit as durable as the storage under the log. If a disk or controller acknowledges writes it has only cached, the promise is hollow. Managed services handle this for you; self-managed VMs need storage that honours flushes.

**Edge cases and exceptions:**

- **One forgotten transaction can fill the log.** SQL Server can't truncate the log past the oldest active transaction. A session left open over lunch makes the log grow until it fills. Alert on long-running open transactions.
- **Huge single transactions** (deleting 50 million rows at once) produce a huge log and a long rollback if they fail. Delete in batches of a few thousand.

> **Mini-challenge:** to "fix" the 25 ms flushes, Sid proposes delayed durability: commits return before the log is flushed. Is that acceptable for likes? For orders?

<details><summary>Answer</summary>

For likes, arguably yes: losing a few likes in a crash is tolerable, and they can be recounted from the records. For orders, no: the buyer would be told "paid" for an order that might vanish. That's why the real fix was giving orders a log of their own, not weakening its promise.

</details>

The same idea appears everywhere: Kafka *is* essentially a distributed log ([Messaging Chapter 5](#messaging-kafka)); replication ships log records to replicas ([Chapter 4](#sd-replication-sharding)); change data capture reads the log ([Messaging Chapter 3](#messaging-outbox)).

### 7. B-trees: the library card catalogue

Most relational databases (Azure SQL, PostgreSQL, MySQL's InnoDB) store tables and indexes as **B-trees** (strictly, B+trees).

Analogy: a library card catalogue with **drawers labelled A–F, G–M, N–S, T–Z**. Inside each drawer, dividers narrow it further, until you reach the card. You never scan the whole catalogue; you follow labels down.

Where the analogy breaks: card drawers never split themselves. A B-tree page that fills up does, and that split is where most B-tree write costs and fragmentation come from.

**How it's built:**

- Data is stored in fixed-size **pages** (8 KB in SQL Server and PostgreSQL).
- The **root page** holds a few hundred keys that split the key space, each pointing to a child page.
- **Intermediate pages** do the same for their ranges.
- **Leaf pages** hold the actual rows (for a clustered index) or the key plus a pointer to the row (for a secondary index). Leaves are linked side by side, so range scans just walk along.

Because each page holds hundreds of keys, the tree is **shallow**. With a fan-out of 500, three levels cover 500 × 500 × 500 = 125 million rows; four levels cover about 62 billion. Finding any row costs 3–4 page reads, and the top levels are almost always cached in memory.

```mermaid
flowchart TB
  ROOT["Root page<br/>keys 1000 · 2000 · 3000"]
  ROOT --> I1["Intermediate<br/>keys 1 to 999"]
  ROOT --> I2["Intermediate<br/>keys 1000 to 1999"]
  ROOT --> I3["Intermediate<br/>keys 2000 and up"]
  I2 --> L1["Leaf page<br/>rows 1000 to 1199"]
  I2 --> L2["Leaf page<br/>rows 1200 to 1399"]
  I2 --> L3["Leaf page<br/>rows 1400 to 1999"]
  L1 -.->|"linked list for<br/>range scans"| L2
  L2 -.-> L3
```

**Lookup, step by step:**

1. Read the root page; find the child whose range contains your key.
2. Read that child; repeat.
3. At the leaf, find the row (binary search within the page).

**Insert, step by step:**

1. Find the leaf where the key belongs.
2. If there's space, write it there (in place), and log the change in the WAL.
3. If the page is full, **split** it: allocate a new page, move half the rows across, and add a new separator key to the parent. If the parent is full, it splits too. Very rarely, the root splits and the tree grows one level taller.

**Update:** find the row and change it **in place** (plus the WAL record). This is the B-tree's defining habit: one copy of each row, updated where it lives.

> **Watch out!** **Random keys cause page splits everywhere.** If your clustered key is a random GUID, every insert lands in a random leaf. Leaves fill unevenly, split constantly, end up half-empty and scattered on disk. Sequential keys (an identity column, or a time-ordered ID like a Snowflake ID or ULID from [Chapter 9](#sd-coordination)) append to the right-most leaf instead. War story 1 is about exactly this.

**Fill factor** lets you leave free space in each page when an index is built, so future inserts don't split immediately. It trades space for fewer splits.

**A worked example: 1,000 new orders arrive.**

| Clustered key | Where the 1,000 inserts land | Page splits | Pages touched |
|---|---|---|---|
| Time-ordered `BIGINT` | The right-most leaf, then a fresh one | A handful (new pages at the end) | About 10, all hot in memory |
| Random GUID | 1,000 random leaves across the tree | Hundreds, once pages are full | Up to 1,000, many read from disk first |

> **Boundary check:** B-trees shine when reads dominate and keys arrive in a sensible order. They struggle with very high random-insert rates on one node, which is exactly the firehose shape. That's when an LSM engine, or a different store, earns its keep.

**Edge cases and exceptions:**

- **Sequential keys create a hot right-most page.** Under very high insert rates, every insert wants a latch on the same last page. SQL Server offers `OPTIMIZE_FOR_SEQUENTIAL_KEY` to reduce this contention; past that, spread inserts with a partitioned or slightly scattered key.
- **Deletes leave gaps.** Deleted rows free space inside pages but don't shrink the tree. A table that loses most of its rows needs an index rebuild to give the space back.

> **Mini-challenge:** the comments table has 300 million rows and a GUID clustered key. Sid says, "Just raise the fill factor to 100% so pages are full." What happens to insert speed?

<details><summary>Answer</summary>

It gets worse. With random keys, full pages mean almost every insert lands on a page with no room and splits it. A **lower** fill factor (say 80%) leaves room and delays splits, at the cost of space. The real fix is still a time-ordered key.

</details>

### 8. LSM-trees: the notebook and the filing cabinet

The **log-structured merge-tree (LSM-tree)** takes the opposite bet: **never update in place**. It powers write-heavy engines like Apache Cassandra, RocksDB, LevelDB and HBase.

Analogy: a busy journalist. New facts go into a **notebook** (fast, in order of arrival). When the notebook is full, she types it up as a **sorted, bound report** and files it. Every so often, she merges several old reports into one bigger, cleaner report and throws away anything outdated. To answer a question, she checks the notebook first, then the newest reports, then older ones.

Where the analogy breaks: a journalist can stop merging when she's tired. An LSM engine can't: if compaction falls behind the write rate, reads get slower every hour until it catches up.

**The write path, step by step:**

1. Append the write to the **WAL** (for durability, exactly as before).
2. Insert it into the **memtable**: a sorted structure in memory (often a skip list or balanced tree).
3. When the memtable reaches a size limit, freeze it and **flush** it to disk as an **SSTable** (sorted string table): an immutable file, sorted by key, with a small index and a Bloom filter.
4. Start a fresh memtable. Writes never stop.
5. A **delete** is just another write: a **tombstone** marker saying "this key is deleted as of now".
6. In the background, **compaction** merges SSTables: it keeps the newest version of each key, drops overwritten values and (eventually) tombstones, and writes new, larger SSTables.

**The read path, step by step:**

1. Check the memtable. Found? Done.
2. Check SSTables from **newest to oldest**. For each one, first ask its **Bloom filter** "could this key be in here?" If the filter says no, skip the file without touching the disk.
3. If the filter says "maybe", use the SSTable's index to find the right block and read it.
4. Return the newest version found (or "not found" if the newest is a tombstone).

```mermaid
flowchart TB
  W["Write: like post 42"] --> WAL["Append to WAL"]
  WAL --> MEM["Memtable in memory<br/>sorted by key"]
  MEM -->|"full: flush"| S0["Level 0 SSTables<br/>small, newest"]
  S0 -->|"compaction merges"| S1["Level 1 SSTables<br/>larger, non-overlapping"]
  S1 -->|"compaction merges"| S2["Level 2 SSTables<br/>largest, oldest"]
  R["Read key 42"] --> MEM
  R -.->|"then newest to oldest,<br/>Bloom filter first"| S0
```

**Compaction strategies:**

| Strategy | How it works | Good for | Cost |
|---|---|---|---|
| **Size-tiered** | Wait until there are several SSTables of similar size, then merge them into one bigger file | Write-heavy workloads | Reads may check many files; temporary space spikes during big merges (you need free disk headroom) |
| **Levelled** | Organise SSTables into levels, each about 10× larger than the last; files within a level don't overlap, so a key lives in at most one file per level | Read-heavy and update-heavy workloads | Much more rewriting (higher write amplification) |
| **Time-window** | Group SSTables by time window and compact within the window; whole old windows expire together | Time-series with TTLs | Bad if you update old data |

> **Aha!** B-trees pay at **write time** (find the page, update it in place, maybe split). LSM-trees pay **later** (compaction rewrites data in the background). Neither avoids the work; they move it. That's the whole trade-off in one sentence.

**A worked example: the life of one key.** Comment `c-77` on post 42 is written at 19:00, edited at 19:05, and deleted at 19:30.

| Moment | What's on disk | A read of `c-77` |
|---|---|---|
| 19:00 | Version 1 in a memtable, then SSTable A | Finds version 1 |
| 19:05 | Version 2 in a newer SSTable B; A still holds version 1 | Finds version 2 in B first and stops |
| 19:30 | A tombstone in SSTable C; A and B still hold old versions | Finds the tombstone: "not found" |
| Next compaction | Versions 1 and 2 dropped; the tombstone stays for its grace period | Still "not found" |
| After the grace period | Nothing at all | Not found, with less to skip |

Three writes produced three copies on disk, all kept until compaction. That's space amplification you can watch happen.

> **Boundary check:** LSM-trees love append-mostly data. Frequent updates or deletes to the same keys pile up versions and tombstones, and reads pay to skip them. If your workload rewrites the same rows all day, a B-tree is often the better engine.

**Edge cases and exceptions:**

- **Size-tiered compaction needs free disk.** Merging four large files temporarily needs room for the output as well as the inputs. Running a node at 90% disk is how compaction stops altogether.
- **Range deletes and TTLs make tombstones in bulk.** Expiring a whole day of data writes a tombstone per row, unless the engine drops whole time windows (time-window compaction).

> **Mini-challenge:** reads on the notifications table are fast at 09:00 and three times slower by 18:00, then fast again the next morning. Writes are steady all day. What's the likely cause?

<details><summary>Answer</summary>

Compaction is falling behind during the day. SSTables pile up, so each read checks more files; overnight, compaction catches up. Give compaction more throughput or disk headroom, or switch strategy to match the workload.

</details>

### 9. The three amplifications

Engineers compare storage engines with three numbers:

- **Write amplification**: bytes written to disk ÷ bytes the application wrote. A B-tree rewrites a whole 8 KB page to change a few bytes (plus the WAL). An LSM-tree writes each value once to the WAL, once to the first SSTable, then again at every compaction.
- **Read amplification**: disk reads per logical read. A B-tree reads 3–4 pages (mostly cached). An LSM-tree may check several SSTables, softened by Bloom filters.
- **Space amplification**: bytes on disk ÷ bytes of live data. B-tree pages are partly empty after splits. LSM-trees keep old versions and tombstones until compaction catches up.

**A worked example (illustrative):** one like updates a 100-byte counter row. A B-tree writes a log record (about 150 bytes) and, at the next checkpoint, the whole 8 KB page: about 80 times the data that changed. Batch 50 updates to the same page before the checkpoint, though, and the page write is shared. That's why amplification is a ratio that depends on your workload, not a fixed number per engine.

| | B-tree | LSM-tree, size-tiered | LSM-tree, levelled |
|---|---|---|---|
| Write amplification | Medium (page rewrites) | Low | High (data rewritten across levels) |
| Read amplification | Low, predictable | Higher (many files) | Low to medium |
| Space amplification | Medium (half-full pages) | High (needs headroom for merges) | Low |
| Write throughput | Good | Excellent | Very good |
| Latency predictability | Very predictable | Compaction can cause spikes | Compaction can cause spikes |
| Updates in place | Yes | No (new version + compaction) | No |
| Typical engines | SQL Server, PostgreSQL, InnoDB | Cassandra default, many time-series engines | RocksDB, LevelDB |

Here are the three engines placed on two of those axes (judgement placements from the table, not measurements). Nothing lands in the cheap-both-ways corner:

```mermaid
quadrantChart
  title Write versus read amplification
  x-axis Low write amplification --> High write amplification
  y-axis Low read amplification --> High read amplification
  quadrant-1 Costly both ways
  quadrant-2 Cheap writes and costly reads
  quadrant-3 Cheap both ways
  quadrant-4 Cheap reads and costly writes
  B-tree: [0.5, 0.18]
  LSM size-tiered: [0.18, 0.78]
  LSM levelled: [0.82, 0.4]
```

There's no universally best column. There's only the column that matches your read/write ratio and your tolerance for latency spikes.

> **Boundary check:** these numbers are rules of thumb. Caching, compression, SSDs and the engine's tuning move them a lot. Use them to reason about direction, then measure your own workload.

### 10. Indexes: the price of fast reads

An index is a **second data structure, kept in sync with the table**, that lets you find rows without scanning everything. The book analogy is exact: the index at the back of a book. Great for finding "consistent hashing, page 212". But every time the author adds a page, someone must update the index.

**Clustered vs secondary:**

- A **clustered index** *is* the table: rows are stored in the leaf pages, sorted by the clustering key. One per table. (A table without one in SQL Server is a **heap**.)
- A **secondary (non-clustered) index** is a separate B-tree with the index key plus a pointer back to the row: in SQL Server, the clustering key; in PostgreSQL, the physical row location.

**Covering indexes:** if the index contains every column the query needs, the database never visits the table. In SQL Server you add extra columns with `INCLUDE`:

```sql
-- "Latest 20 comments on a post, with author and text" never touches the base table.
CREATE NONCLUSTERED INDEX IX_Comments_Post_Created
ON dbo.Comments (PostId, CreatedAt DESC)
INCLUDE (AuthorId, Body);
```

**Composite indexes and column order:** an index on `(PostId, CreatedAt)` is sorted by `PostId` first, then `CreatedAt` within each post. It's perfect for "comments on post X, newest first" and useless for "all comments created today" (that would need `CreatedAt` first). This is the **leftmost-prefix rule**: an index helps queries that filter on its first column, or its first two, and so on, but not on a later column alone.

Rule of thumb for column order: **equality filters first, then range filters, then sort columns.**

**A worked example:** the query is "Kunal's orders from the last 30 days, newest first": `WHERE UserId = @u AND CreatedAt > @since ORDER BY CreatedAt DESC`. Equality first (`UserId`), then the range and the sort (`CreatedAt DESC`): that's exactly the `(UserId, CreatedAt DESC)` index in the blueprint below. One seek to Kunal's section, a short walk backwards, no sort step.

**Filtered (partial) indexes:** index only the rows you query.

```sql
-- Only active Drops are ever looked up by StartTime; there are thousands of old ones.
CREATE NONCLUSTERED INDEX IX_Drops_Active_Start
ON dbo.Drops (StartTime)
WHERE Status = 'Active';
```

PostgreSQL calls these partial indexes (`CREATE INDEX … WHERE …`).

**The write cost of indexes.** Every insert into a table with six secondary indexes is **seven** B-tree inserts, seven sets of log records, and up to seven page splits. That's exactly what happened to `ClientEvents`.

| Index type | Speeds up | Costs |
|---|---|---|
| Clustered | Lookups and ranges on the clustering key | Choice of key decides insert pattern (sequential vs random) |
| Secondary | Lookups on other columns | Extra write per insert/update, extra storage |
| Covering (`INCLUDE`) | Avoids lookups back into the table | Bigger index, more to write |
| Composite | Multi-column filters and sorts | Only helps queries that match its leftmost prefix |
| Filtered / partial | Queries on a small, well-defined subset | Only used if the query's filter matches |
| Columnstore | Analytics scans and aggregates | Slower single-row lookups and updates |

> **Try this yourself:** in any Azure SQL database you own, run `SELECT * FROM sys.dm_db_index_usage_stats WHERE database_id = DB_ID();` and compare `user_seeks + user_scans + user_lookups` with `user_updates` for each index. An index with zero reads and millions of updates is pure cost. (The counters reset when the database restarts, so look over a representative period.)

> **Boundary check:** an index only helps a query that can **seek** into it. A query that returns a large share of the table is often faster as a scan, and the optimiser will rightly ignore your index.

**Edge cases and exceptions:**

- **Functions on the column hide the index.** `WHERE YEAR(CreatedAt) = 2026` can't seek on `CreatedAt`. Write the range instead: `CreatedAt >= '2026-01-01' AND CreatedAt < '2027-01-01'`.
- **Type mismatches can turn a seek into a scan.** In SQL Server, comparing a `VARCHAR` column with an `NVARCHAR` parameter (the default for .NET strings) can force a conversion on every row. Match parameter types to column types.
- **Low-selectivity columns** (a `Status` with three values) rarely deserve an index of their own. A filtered index on the rare value is usually the better tool.

> **Mini-challenge:** with only the index `(PostId, CreatedAt DESC) INCLUDE (AuthorId, Body)`, which of these can seek? (a) Comments on post 42, newest first. (b) Comments on post 42 from today. (c) All comments by author 7. (d) All comments created in the last hour.

<details><summary>Answer</summary>

(a) and (b) seek: both start with `PostId`. (c) and (d) can't: `AuthorId` is only an included column, and `CreatedAt` alone isn't a leftmost prefix. They'd need their own indexes, if they're frequent enough to pay for them.

</details>

### 11. Bloom filters: a bouncer with a very good memory

Back to the LSM read path: "ask the Bloom filter whether this SSTable *might* contain the key." Here's how that works, and why it's one of the most useful tricks in system design.

A **Bloom filter** answers one question: **"Is this item definitely NOT in the set, or MAYBE in the set?"** It never says "definitely yes".

Analogy: a nightclub bouncer who doesn't remember faces, only a few features: "tall, red jacket, glasses". If you have none of the features he remembers for the guest list, you're definitely not on it. If you have all of them, you *might* be; he checks the real list.

**The algorithm, step by step:**

1. Start with an array of **m bits**, all 0.
2. Choose **k** different hash functions, each mapping an item to a position from 0 to m−1.
3. **Add** an item: compute its k positions and set those bits to 1.
4. **Check** an item: compute its k positions. If **any** of those bits is 0, the item was **definitely never added**. If **all** are 1, it was **probably** added (or those bits were set by other items: a **false positive**).
5. You can't remove items from a plain Bloom filter (clearing a bit might erase someone else's). Variants like counting Bloom filters or cuckoo filters support deletion.

Adding and checking, side by side:

```mermaid
flowchart TB
  subgraph ADD["Add an item"]
    A1["Item"] --> A2["k hash functions<br/>give k bit positions"] --> A3["Set those k bits to 1"]
  end
  subgraph CHECK["Check an item"]
    C1["Item"] --> C2["The same k hash functions<br/>give the same k positions"] --> C3{"Are all k bits 1?"}
    C3 -->|"no, at least one is 0"| NO["Definitely not in the set<br/>skip the disk read"]
    C3 -->|"yes"| MAYBE["Probably in the set<br/>check the real data"]
  end
```

**Sizing it (plain-text formulas):**

```text
n = number of items you expect to add
p = false-positive rate you can accept (e.g. 0.01 for 1%)

bits needed:     m = -(n x ln p) / (ln 2)^2
                 ~ 9.6 bits per item for p = 1%
hash functions:  k = (m / n) x ln 2
                 ~ 7 for p = 1%

Example: 1,000,000 items at 1%
           -> m ~ 9.6 million bits ~ 1.2 MB, k = 7
         1,000,000 items at 0.1%
           -> about 14.4 bits per item ~ 1.8 MB, k = 10
```

Each 10× improvement in the false-positive rate costs only about 4.8 more bits per item. That's why Bloom filters are everywhere: a few megabytes of memory can save millions of disk reads.

**A small C# implementation (shape only — check names against the package version you install):**

```csharp
using System.Collections;
using System.IO.Hashing;   // NuGet: System.IO.Hashing (XxHash64)
using System.Text;

public sealed class BloomFilter
{
    private readonly BitArray _bits;
    private readonly int _m;   // number of bits
    private readonly int _k;   // number of hash functions

    public BloomFilter(long expectedItems, double falsePositiveRate)
    {
        // m = -(n ln p) / (ln 2)^2 ;  k = (m / n) ln 2
        _m = (int)Math.Ceiling(-expectedItems * Math.Log(falsePositiveRate) / Math.Pow(Math.Log(2), 2));
        _k = Math.Max(1, (int)Math.Round((double)_m / expectedItems * Math.Log(2)));
        _bits = new BitArray(_m);
    }

    public void Add(string item)
    {
        foreach (var position in Positions(item)) _bits[position] = true;
    }

    /// <summary>false = definitely not present; true = probably present.</summary>
    public bool MightContain(string item)
    {
        foreach (var position in Positions(item))
            if (!_bits[position]) return false;
        return true;
    }

    // Double hashing (Kirsch–Mitzenmacher): h_i = h1 + i*h2 gives k good positions from two hashes.
    private IEnumerable<int> Positions(string item)
    {
        var bytes = Encoding.UTF8.GetBytes(item);
        ulong h1 = XxHash64.HashToUInt64(bytes, seed: 0);
        ulong h2 = XxHash64.HashToUInt64(bytes, seed: unchecked((long)0x9E3779B97F4A7C15));  // seed is a long
        for (int i = 0; i < _k; i++)
            yield return (int)((h1 + (ulong)i * h2) % (ulong)_m);
    }
}
```

> **Boundary check:** a Bloom filter is sized for an expected number of items. Keep adding past it and the false-positive rate climbs steeply, until the filter says "maybe" to almost everything. Rebuild it larger, or use a scalable variant that adds filters as it grows.

**Edge cases and exceptions:**

- **Kunal's history keeps growing.** If his filter was sized for 1,800 videos and he watches 3,600, the false-positive rate rises from about 1% to roughly 10%, and good videos start disappearing from his feed. Rotate filters by month, or rebuild on a schedule.
- **Hash quality matters.** Weak or correlated hash functions set the same bits for different items and quietly raise the false-positive rate. Use a well-tested hash, as the code above does.

**Where Bloom filters show up:**

- **LSM engines** keep one per SSTable, so most reads skip most files.
- **Caches** use them to block lookups for keys that don't exist at all (cache penetration, [Chapter 6](#sd-caching)).
- **Web crawlers** use them for "have I already visited this URL?".
- **Redis** offers a Bloom filter data type through a module (RedisBloom); check that your Azure Managed Redis tier supports the module before you design around it.

> **Mini-challenge:** PulseStream wants to stop showing users videos they've already watched. Each user watches about 300 videos a month, and you keep 6 months of history. How big is a per-user Bloom filter at a 1% false-positive rate? What does a false positive mean for the user? Would a false *negative* be possible?

<details><summary>Answer</summary>

About 1,800 items × 9.6 bits ≈ 17,300 bits ≈ 2.1 KB per user. A false positive means one new video wrongly hidden: annoying, harmless. A false negative isn't possible.

</details>

### 12. Row stores vs column stores: OLTP vs OLAP

Everything so far has been about **row stores**: each row's columns sit together on the page. Perfect for "fetch Kunal's order with all its fields".

Analytics asks different questions: "total Drop revenue per country per day for the last year". That touches **three columns** across **billions of rows**. A row store must read every column of every row to get those three.

A **column store** turns the table sideways: each column is stored separately, in large compressed segments.

**The everyday analogy:** a shop's till receipts versus its stock sheet. Each receipt has everything about one sale: perfect for "what did this customer buy?". The stock sheet has one line per product with the day's total: perfect for "how many pairs did we sell this month?". Same sales, filed two ways.

```text
Row store (one page)
[1, Pune,   2026-03-01, 1499]
[2, Delhi,  2026-03-01,  799]
[3, Pune,   2026-03-01, 2499]
[4, Pune,   2026-03-02, 1499]
[5, Delhi,  2026-03-02,  899]

Column store (one segment per column)
OrderId:  1, 2, 3, 4, 5 ...
City:     Pune, Delhi, Pune, Pune, Delhi ...
Date:     2026-03-01 x 3, 2026-03-02 x 2 ...
Amount:   1499, 799, 2499, 1499, 899 ...
```

Why it's so fast for analytics:

- **Read only the columns you need.** A query on 3 of 40 columns reads about 3/40 of the data.
- **Compression loves columns.** A `City` column has few distinct values: store it with a **dictionary** (Pune = 1, Delhi = 2) and **run-length encoding** ("Pune × 3,104"). Ratios of 5–10× are common.
- **Vectorised execution:** the engine processes thousands of values of one column at a time, which modern CPUs are very good at.

**A worked example (illustrative):** 1 billion orders, 40 columns, 200 bytes per row: 200 GB in a row store. "Revenue per city per day" needs `City`, `CreatedAt` and `TotalMinor`. A row store reads all 200 GB. A column store reads only those three columns, say 24 GB before compression, and perhaps 3 to 5 GB after it. The same query goes from minutes to seconds.

| | OLTP (transactions) | OLAP (analytics) |
|---|---|---|
| Typical query | Fetch or change a few rows by key | Scan and aggregate millions of rows |
| Users | The app, thousands of concurrent requests | Analysts, dashboards, a few heavy queries |
| Storage layout | Row store, B-tree indexes | Column store, compressed |
| Data freshness | Live | Minutes to hours old is usually fine |
| Azure examples | Azure SQL, PostgreSQL, Cosmos DB | Azure Data Explorer, Fabric, Synapse-style warehouses, columnstore indexes in Azure SQL |

> **Aha!** The crisis had an OLAP workload (`ClientEvents`) living inside an OLTP database. The fix isn't a faster OLTP database. It's moving the analytics to an engine built for it, and keeping production free of heavy scans.

> **Boundary check:** column stores are poor at "fetch or update this one row". A single-row update touches every column segment it lives in, so engines buffer changes in a row-shaped delta area and merge later. Don't run your checkout on one.

**Edge cases and exceptions:**

- **Trickle inserts make small segments.** Inserting a few rows at a time into a columnstore leaves them in the delta store, and compressed segments stay small. Load in batches (in SQL Server, around 100,000 rows or more per batch for direct compression; check the current guidance).
- **`SELECT *` throws the advantage away.** Asking for all 40 columns reads all 40. Name the columns you need.

### 13. MVCC and isolation levels, briefly

How can a long report read a table while thousands of likes are updating it, without either waiting for the other? **Multi-version concurrency control (MVCC).**

**The everyday analogy:** a museum guide hands each visitor a printed map dated the morning they arrived. The museum can move exhibits all day; each visitor's map stays consistent with itself. Where the analogy breaks: the museum must keep every old exhibit in place until the last visitor holding an old map leaves. That's the version store, and it can grow.

Instead of overwriting a row in place and making readers wait, the database keeps **versions**: the old version stays readable for transactions that started earlier, while the new version is being written. Readers see a consistent **snapshot**; writers don't block readers, and readers don't block writers. (Writers still block other writers on the same row, which is exactly what bit PulseStream's like counter.)

PostgreSQL keeps old row versions in the table and cleans them up with `VACUUM`. Azure SQL keeps them in a version store when **read committed snapshot isolation (RCSI)** or **snapshot isolation** is on; RCSI is on by default in Azure SQL Database.

Here's a long report and two likes touching the same row:

```mermaid
sequenceDiagram
  participant REP as Long report
  participant ROW as Post row, LikeCount
  participant L1 as Like 1
  participant L2 as Like 2
  REP->>ROW: Read, sees version 1
  L1->>ROW: UPDATE, takes the row lock, writes version 2
  REP->>ROW: Read again, still sees committed version 1, no waiting
  L2->>ROW: UPDATE the same row
  Note over L2,ROW: Waits for Like 1's lock
  L1->>ROW: COMMIT, lock released
  ROW-->>L2: Lock granted, writes version 3
  Note over REP,L2: The reader never waited, the second writer did
```

| Isolation level | Prevents | Allows | Typical use |
|---|---|---|---|
| Read uncommitted | (very little) | Dirty reads | Almost never |
| Read committed (with RCSI: statement snapshot) | Dirty reads | Non-repeatable reads, phantoms | The default for most apps |
| Repeatable read | Dirty and non-repeatable reads | Phantoms (in SQL Server) | Rare |
| Snapshot | Reads see one consistent snapshot | Write skew | Reports, long reads |
| Serializable | All of the above anomalies | Nothing (but more blocking/aborts) | Money movement with complex invariants |

How these relate to distributed consistency (linearizability, causal, eventual) is the subject of [Chapter 7](#sd-consistency).

> **Boundary check:** MVCC removes reader-writer waiting, not writer-writer waiting. Two transactions updating the same row still queue, which is why MVCC didn't save the like counter.

**Edge cases and exceptions:**

- **Long snapshots bloat storage.** A report that runs for three hours forces the database to keep three hours of old versions: `VACUUM` can't clean them in PostgreSQL, and the version store grows in Azure SQL. Run long reports on a replica, or make them shorter.
- **Write skew under snapshot.** Rule: every live stream needs at least one moderator. Two admins, each seeing two moderators, each remove a different one at the same moment. Both checks passed on their snapshot; the stream ends up with none. Use serialisable isolation, or lock the rows you checked.

> **Mini-challenge:** the finance dashboard runs a 40-minute query on the primary Azure SQL database at 18:00 every day, under snapshot isolation. Writes are fine, but the database's storage climbs every evening. Why, and what's the fix?

<details><summary>Answer</summary>

The 40-minute snapshot pins 40 minutes of row versions in the version store, so it grows until the query ends. Move the query to a readable secondary, or to the analytics store, so production keeps only short-lived versions.

</details>

## Trade-offs and alternatives

### The data models

| Model | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| Relational | Correctness and flexible queries | Money, inventory, anything with invariants across rows; unknown future queries | Firehose ingestion; data with no stable shape; single hot counters at huge scale | ACID, joins, mature tooling, every engineer knows SQL | Scaling writes beyond one node is your problem | Schema migrations at scale; sharding logic in the app |
| Document | Read and write an object as one unit | Profiles, posts, catalogues, Drop pages | Heavily relational data; cross-document transactions | Flexible schema, one read per view, scales horizontally | Duplication; partition key choice is hard to change | Every reader handles every document version; RU cost of large documents |
| Key-value | Speed and simplicity | Sessions, counters, caches, flags, idempotency keys | Anything you need to query by value | Sub-millisecond, scales easily | No queries, little structure | In-memory stores cost RAM; durability options vary |
| Wide-column | Huge write volumes with designed-in queries | Comments, inboxes, telemetry per entity | Ad-hoc queries, frequent deletes, small data | Linear write scaling, tunable consistency | Model per query; deletes create tombstones | Compaction tuning, repairs, one table per query pattern |
| Graph | Multi-hop relationship queries | Recommendations, fraud rings, permissions | Simple lookups and bulk scans | Expressive traversals | Hard to scale writes and global analytics | A new query language and a new team skill |
| Time-series | Ingest and aggregate by time | Metrics, clickstream, IoT | Records that get updated | Compression, retention, fast range queries | Weak at point lookups and updates | Ingestion pipelines; data arrives seconds to minutes late |
| Search | Ranked text matching | Search boxes, filters, facets | As the source of truth | Relevance, typo tolerance, facets | Eventually consistent copy | Keeping the index in sync; reindexing on schema changes |
| Vector | Similarity by meaning | Semantic search, "more like this" | Exact matching | Finds things keyword search misses | Approximate results; tuning | Embedding costs; re-embedding when models change |

### B-tree vs LSM-tree

| | B-tree | LSM-tree |
|---|---|---|
| **Why** | Predictable reads, in-place updates | Absorb huge write rates sequentially |
| **When to use** | Read-heavy OLTP, range queries, frequent updates to existing rows | Write-heavy ingestion, append-mostly data, time-ordered data |
| **When NOT to use** | Firehose ingest with many indexes on one node | Workloads that update or delete the same keys constantly |
| **Advantages** | Stable latency, mature, great for transactions | High write throughput, good compression, sequential I/O |
| **Disadvantages** | Random writes, page splits, fragmentation | Read amplification, compaction spikes, tombstones |
| **Hidden costs** | Index maintenance windows, fill factor tuning | Disk headroom for compaction, compaction tuning, delete-heavy pain |

### Denormalisation, indexes and polyglot persistence

| Decision | Why | When NOT | Hidden cost |
|---|---|---|---|
| Denormalise read models | Fewer reads per page | Data that changes often and must be exact everywhere | Background sync jobs and staleness bugs |
| Add a secondary index | Faster reads on that column | Write-heavy tables; indexes nobody uses | Every write pays for every index |
| Use a covering index | Avoid table lookups for hot queries | Wide `INCLUDE` lists on frequently updated columns | Larger index, more log volume |
| Add a column store | Analytics on large tables | Small tables, single-row lookups | Slower updates; still competes with OLTP if on the same server |
| Adopt a new database | A workload clearly hurts | "It's trendy"; no named owner | Ops, security, backups, on-call, data sync, learning curve |

**How to choose, in one rule:** *Start from the access pattern, not the product.* Write down, for each workload, the read/write ratio, whether multiple records must change together, the exact queries, the latency target and the tolerance for staleness. The model follows from those answers; the Azure service follows from the model.

## The Azure blueprint and code

### Which Azure service for which model

| Model | Azure service | What's documented about the engine | Notes for PulseStream |
|---|---|---|---|
| Relational, OLTP | Azure SQL Database | B-tree rowstore indexes, optional columnstore indexes, In-Memory OLTP tables, RCSI on by default | Orders, payments, Drops inventory, payouts |
| Relational, OLTP | Azure Database for PostgreSQL flexible server | B-tree default index, plus GIN, GiST, BRIN index types; MVCC with VACUUM | A good fit if the team prefers PostgreSQL and extensions such as pgvector |
| Document | Cosmos DB for NoSQL | Automatic indexing of every property by default (tunable with indexing policies); Microsoft's research papers on its predecessor describe a latch-free Bw-tree index (a B-tree variant built for modern hardware) | Posts, profiles, Drop pages, partitioned per [Chapter 4](#sd-replication-sharding) |
| Document | Azure DocumentDB / Cosmos DB for MongoDB (vCore) | MongoDB-compatible; check the current name and engine details | If teams already write MongoDB queries |
| Wide-column | Azure Managed Instance for Apache Cassandra | Real Apache Cassandra: LSM-based (memtables, SSTables, compaction) | Comments and inboxes at very high write rates |
| Wide-column | Cosmos DB for Apache Cassandra | Cassandra wire protocol on the Cosmos DB engine (not Cassandra's storage engine) | Cassandra drivers without running Cassandra |
| Graph | Cosmos DB for Apache Gremlin | Graph traversals with Gremlin | Only for genuine multi-hop queries |
| Key-value | Azure Managed Redis | In-memory data structures; optional persistence (snapshot and append-only options; check tier) | Counters, sessions, caches, rate limits |
| Key-value | Azure Table Storage | PartitionKey + RowKey; cheap and durable | Large, simple lookups such as share-link targets |
| Time-series | Azure Data Explorer | Columnar storage with compression and indexing, queried with KQL | The `ClientEvents` firehose |
| Search | Azure AI Search | Inverted index built on Apache Lucene, plus vector fields | Search and "more like this" |

### PulseStream's polyglot redesign

After the crisis, the team splits the three workloads Tanvi drew on the whiteboard.

```mermaid
flowchart TB
  APP["PulseStream API<br/>Container Apps"]
  subgraph LEDGER["The ledger: ACID"]
    SQL["Azure SQL<br/>orders · payments · Drops stock"]
  end
  subgraph OBJECTS["Objects and counters"]
    COS["Cosmos DB for NoSQL<br/>posts · profiles · like records"]
    RED["Azure Managed Redis<br/>hot like counters · sessions"]
  end
  subgraph FIREHOSE["The firehose"]
    EH["Event Hubs<br/>client events"]
    ADX["Azure Data Explorer<br/>analytics, 90-day retention"]
  end
  SRCH["Azure AI Search<br/>creators · products · captions"]
  APP --> SQL
  APP --> COS
  APP --> RED
  APP --> EH
  EH --> ADX
  COS -.->|"change feed"| SRCH
  RED -.->|"flush every few seconds"| COS
```

What changed, and why:

1. **Analytics left the OLTP database.** The app now sends client events to **Event Hubs**, and **Azure Data Explorer** ingests them in batches into compressed column storage. The production database no longer sees a single analytics write. (The full pipeline is [Chapter 10](#sd-data-pipelines).)
2. **Orders and payments stayed in Azure SQL**, on their own database, so the ledger's log only carries ledger writes.
3. **Posts and profiles moved to Cosmos DB for NoSQL**, partitioned by creator, because they're read and written as whole objects.
4. **Likes got a purpose-built design**, below.
5. **Search is a derived copy**, fed from the Cosmos DB change feed.

### The like counter, three ways

There are really two pieces of data hiding in "likes":

- **The like record**: "Kunal liked post 42." It must be unique (a user can like a post once) and it answers "have I liked this?" when rendering the heart icon.
- **The count**: "post 42 has 3,104,212 likes." It's read constantly, written constantly, and nobody minds if it's a second behind.

The crisis came from storing the count as **one hot row** updated inside every like transaction. Three better designs:

#### Option A: sharded counters in SQL

Split the hot row into N rows and pick one at random for each increment. Reads sum them.

```sql
CREATE TABLE dbo.PostLikeCounters (
    PostId  BIGINT NOT NULL,
    Shard   TINYINT NOT NULL,          -- 0..N-1
    Likes   BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT PK_PostLikeCounters PRIMARY KEY (PostId, Shard)
);

-- Increment: pick a random shard, so concurrent likes rarely touch the same row.
UPDATE dbo.PostLikeCounters SET Likes = Likes + 1
WHERE PostId = @postId AND Shard = @shard;     -- @shard = random 0..N-1

-- Read: sum the shards (cache the result; see Chapter 6).
SELECT SUM(Likes) FROM dbo.PostLikeCounters WHERE PostId = @postId;
```

Lock contention drops by roughly N times. The cost is an extra aggregation on read and choosing N per post (hot posts need more shards).

#### Option B: Redis increments plus a periodic flush

Count in memory, persist in batches.

**The algorithm in plain English:**

1. On each like, write the like record (unique per user and post) to Cosmos DB, then `INCR` a counter in Redis and add the post ID to a "dirty posts" set.
2. A background worker runs every few seconds: it takes the dirty set, reads and resets each counter's **delta** atomically, and adds the delta to the durable count in Cosmos DB.
3. Reads serve the durable count plus any unflushed delta.
4. If Redis loses data, you lose at most a few seconds of deltas, and you can rebuild the true count from the like records.

One like, then one flush, in order:

```mermaid
sequenceDiagram
  participant K as Kunal
  participant API as Likes API
  participant COS as Cosmos DB
  participant RED as Azure Managed Redis
  participant W as Flush worker
  K->>API: Like post 42
  API->>COS: Write the like record, unique per user and post
  API->>RED: INCR the delta for post 42 and add it to the dirty set
  Note over W: Every few seconds
  W->>RED: Take the dirty set
  W->>RED: Read and reset the delta in one Lua script
  RED-->>W: Delta
  W->>COS: Patch, increment likeCount by the delta
  Note over K,W: Reads show the durable count plus any unflushed delta
```

```csharp
// Shape only — check names against the package version you install.
// NuGet: StackExchange.Redis, Microsoft.Azure.Cosmos
public sealed class LikeCounter(IConnectionMultiplexer redis, Container posts)
{
    private readonly IDatabase _db = redis.GetDatabase();

    // Posts are partitioned by creator, so the dirty marker carries both IDs: "creatorId|postId".
    public async Task RecordLikeAsync(string creatorId, string postId)
    {
        // Two separate calls, not one transaction: the two keys live in different cluster slots,
        // and a clustered Redis rejects a MULTI that spans slots. Increment first, so a crash in
        // between leaves an unflushed delta that the nightly recount repairs, never a lost like.
        await _db.StringIncrementAsync($"likes:delta:{postId}");
        await _db.SetAddAsync("likes:dirty", $"{creatorId}|{postId}");
    }

    // Lua makes "read the delta and reset it" atomic, so no increment is lost between the two steps.
    private const string TakeDelta = "local v = redis.call('GETDEL', KEYS[1]) return v or '0'";

    public async Task FlushAsync(CancellationToken ct)
    {
        foreach (var member in await _db.SetMembersAsync("likes:dirty"))
        {
            string marker = member!;
            var (creatorId, postId) = (marker.Split('|')[0], marker.Split('|')[1]);
            await _db.SetRemoveAsync("likes:dirty", marker);   // a new like will re-add it
            long delta = (long)await _db.ScriptEvaluateAsync(TakeDelta, [new RedisKey($"likes:delta:{postId}")]);
            if (delta == 0) continue;

            // Cosmos DB partial document update: an atomic increment on the server.
            await posts.PatchItemAsync<dynamic>(
                id: postId,
                partitionKey: new PartitionKey(creatorId),   // the container's partition key
                patchOperations: [PatchOperation.Increment("/likeCount", delta)],
                cancellationToken: ct);
        }
    }
}
```

> **Watch out!** If the patch call fails after `GETDEL`, that delta is gone. A production version writes the delta to a durable "pending flush" record first, or re-adds it to Redis on failure. And keep a nightly job that recomputes the true count from the like records, so drift never lasts more than a day.

#### Option C: Cosmos DB patch increments directly

Cosmos DB's **partial document update** supports an atomic `Increment` operation, done on the server, so there's no read-modify-write race in your code. It's the simplest option. Its limit is physics: all increments to one document go to one **logical partition**, which has its own throughput ceiling (check the current per-partition limits). For an ordinary post that's plenty. For Anushka's post at 5,000 likes a second, combine it with sharding: spread the count over several documents (`post42#0` … `post42#9`) and sum them on read.

| Option | Write throughput on one hot post | Read cost | Accuracy | Moving parts |
|---|---|---|---|---|
| A. Sharded SQL counters | High (N× less contention) | SUM over N rows | Exact | Low |
| B. Redis + flush | Very high | One durable read + one Redis read | A few seconds behind; rebuildable | Medium (worker, failure handling) |
| C. Cosmos DB patch | Per-partition limit; shard if hot | One point read (or N if sharded) | Exact | Low |

PulseStream picked **B for the counter**, with **like records in Cosmos DB partitioned by user ID** (so "has Kunal liked post 42?" is a cheap point read), plus a **nightly reconciliation** from the like records.

> **Mini-challenge:** a likes flush worker crashes for 10 minutes during Anushka's next teaser. What do users see, and what's lost?

<details><summary>Answer</summary>

Reads show the durable count plus the unflushed delta from Redis, so users still see a live count. Nothing is lost while Redis is healthy: deltas just accumulate and are flushed when the worker returns. If Redis also lost data, the nightly reconciliation from the like records puts the count right.

</details>

### Taming Azure SQL for the ledger

The ledger stayed in Azure SQL, with a few habits:

```sql
-- 1) Sequential clustered keys (a time-ordered BIGINT from Chapter 9), never random GUIDs.
CREATE TABLE dbo.Orders (
    OrderId    BIGINT        NOT NULL,     -- time-ordered ID: inserts append to the right-most leaf
    UserId     BIGINT        NOT NULL,
    DropId     BIGINT        NOT NULL,
    Status     VARCHAR(20)   NOT NULL,
    TotalMinor BIGINT        NOT NULL,     -- money in minor units (paise)
    CreatedAt  DATETIME2(3)  NOT NULL,
    CONSTRAINT PK_Orders PRIMARY KEY CLUSTERED (OrderId)
);

-- 2) Covering index for the hottest query: "my recent orders".
CREATE NONCLUSTERED INDEX IX_Orders_User_Created
ON dbo.Orders (UserId, CreatedAt DESC)
INCLUDE (Status, TotalMinor, DropId);

-- 3) Filtered index: only open orders are polled by the fulfilment worker.
CREATE NONCLUSTERED INDEX IX_Orders_Open
ON dbo.Orders (CreatedAt)
WHERE Status IN ('Pending', 'Paid');

-- 4) Reporting on the same database? A nonclustered columnstore index lets
--    occasional analytics scan a few columns without touching the rowstore pages.
CREATE NONCLUSTERED COLUMNSTORE INDEX NCCI_Orders_Analytics
ON dbo.Orders (DropId, Status, TotalMinor, CreatedAt);
```

**In-Memory OLTP** (memory-optimized tables) is another tool Azure SQL offers for very hot, short-lived data, such as a Drop's reservation table during a 10-minute sale: rows live in memory with lock-free structures. Check your service tier supports it, and remember that memory-optimized table data counts against a memory quota.

> **Watch out!** A columnstore index on an OLTP table is fine for *occasional* reporting. It's not a licence to put the firehose back. If analytics becomes constant, move it out, like PulseStream did.

### Time-series in Azure Data Explorer

The firehose's new home, queried with KQL:

```kusto
// Watch time per country, per minute, for the last 6 hours.
ClientEvents
| where Timestamp > ago(6h) and EventType == "video_watch"
| summarize WatchSeconds = sum(DurationMs) / 1000 by Country, bin(Timestamp, 1m)
| order by Timestamp asc
```

Retention and caching policies (how long data is kept, and how much is kept on hot storage) are set per table, which is how "delete anything older than 90 days" becomes configuration instead of a nightly `DELETE`.

### Production guardrails

- [ ] Every workload has written-down access patterns before a store is chosen.
- [ ] Money, inventory and anything with cross-row invariants live in a relational, ACID store.
- [ ] No analytics firehose writes to an OLTP database.
- [ ] Clustered keys are sequential (or time-ordered), never random GUIDs.
- [ ] Every secondary index has a named query that uses it; unused indexes are reviewed quarterly.
- [ ] Hot counters are sharded, batched, or kept in a key-value store, never one hot row.
- [ ] Documents carry a `schemaVersion`; readers handle every version still on disk.
- [ ] Each new data store has an owner, backups, monitoring, access control and a restore drill.
- [ ] Derived stores (search, caches, analytics) can be rebuilt from the source of truth.
- [ ] LSM-based stores have disk headroom for compaction and a plan for tombstones.

## Back-of-the-envelope

**1. How big is that comments index?**

PulseStream at 3M users has about 2 billion comments. The covering index `IX_Comments_Post_Created` stores `PostId` (8 bytes), `CreatedAt` (8 bytes), `AuthorId` (8 bytes), the clustering key `CommentId` (8 bytes) and the included `Body` (say 100 bytes on average), plus roughly 10 bytes of row overhead.

```text
per row:   8 + 8 + 8 + 8 + 100 + 10 ~ 142 bytes
rows:      2,000,000,000
leaf size: 2e9 x 142 B ~ 284 GB
           (plus ~15% page free space ~ 330 GB)
```

That's almost a second copy of the table, because `INCLUDE (Body)` copies the comment text. Dropping `Body` from the index shrinks it to about 85 GB, at the cost of a lookup into the table for each of the 20 comments shown. For 20 rows, that's a perfectly good trade.

**2. Write amplification on the old ClientEvents table**

```text
events per second (peak):  40,000
indexes per insert:        1 clustered + 6 secondary
                           = 7 B-tree inserts
index entries per second:  40,000 x 7 = 280,000
average log record:        ~150 bytes
log at peak:               280,000 x 150 B ~ 42 MB/s
```

That's 42 MB/s flowing through the same log that orders need. Moving the events to Event Hubs + Data Explorer takes all of it off the ledger.

**3. The hot-row ceiling**

```text
one row, exclusive lock held ~ 1 ms per increment
  (lock + log flush + commit, optimistic)
max increments/s on that row ~ 1 / 0.001 s = 1,000/s
Anushka's teaser at peak     ~ 5,000 likes/s
sharded counters needed      = 5,000 / (~500/s safe
                               per shard) = 10 shards
```

The exact numbers vary by hardware and configuration. The *shape* doesn't: a single row is a single queue.

> **Mini-challenge:** Anushka's next post is expected to peak at 20,000 likes a second. Using the same numbers, how many counter shards would Option A need, and why might you pick Option B instead?

<details><summary>Answer</summary>

20,000 / 500 = 40 shards, and every read sums 40 rows. That's workable, but Option B absorbs the burst in Redis and writes a single delta every few seconds, so the database sees a handful of writes instead of 20,000 a second.

</details>

## Production war stories

> **Production war story: the GUID that fragmented everything.** An early version of PulseStream's `Comments` table used `NEWID()` GUIDs as the clustered key. At a few million rows nobody noticed. At 300 million, inserts were landing on random leaf pages, splitting them constantly; pages ended up around 60% full and the index was nearly twice the size it should have been, with log volume to match. The fix: a time-ordered `BIGINT` ID as the clustered key ([Chapter 9](#sd-coordination)), with the GUID kept as a unique secondary column for the public API. Inserts went back to appending at the end.

> **Production war story: the tombstone graveyard.** A team at an imaginary partner company used a Cassandra table as a work queue: insert a job, process it, delete it. Reads of "the next job" got slower every day. Every delete had written a tombstone, and every read had to skip over hundreds of thousands of them before compaction could clean up (tombstones are kept for a grace period so replicas don't resurrect deleted data). The lesson: LSM-based wide-column stores are wonderful for append-mostly data and terrible as queues. Use a real queue ([Messaging Chapter 1](#messaging-why)).

> **Production war story: fourteen indexes, three used.** During the crisis review, Tanvi ran the index-usage query from section 10 on the old `ClientEvents` table. Fourteen indexes (six on the hot table, eight on related tables), three with any reads in the last month. Each had been added for a dashboard someone built once. Dropping eleven indexes cut write latency on that database by half, before a single line of architecture changed.

## Interview corner

**Q: When would you choose a document database over a relational one?**
When the data is read and written as one self-contained unit (a profile, a product page), the schema evolves often, and you don't need transactions across many records. If money moves or invariants span records, stay relational. More in [Tier 1](#sd-interview-tier1).

**Q: Explain B-tree vs LSM-tree in one breath.**
B-trees update pages in place and keep reads cheap and predictable; LSM-trees append to a memtable and immutable sorted files, making writes cheap and paying later with compaction and read amplification.

**Q: What's a Bloom filter and why would an LSM engine use one?**
A compact bit array that says "definitely not present" or "maybe present". An LSM engine keeps one per SSTable so a read can skip files that can't contain the key, avoiding most disk reads.

**Q: Your table has 12 indexes and inserts are slow. What do you do?**
Measure index usage; drop indexes with no reads; merge overlapping ones; consider whether the workload (often analytics) belongs in a different store. Deeper follow-ups in [Tier 2](#sd-interview-tier2).

**Q: How do you design a counter for a post with millions of likes a minute?**
Separate the like records (unique per user) from the count; shard the count or accumulate in Redis and flush in batches; reconcile periodically from the records.

## Check your understanding

1. What was the real cause of the crisis: "SQL is slow", or something else?

<details><summary>Answer</summary>

Three workloads with opposite needs sharing one engine, one log and one lock manager: a ledger, a hot counter and an analytics firehose.

</details>

2. Why does a random GUID clustered key hurt insert performance?

<details><summary>Answer</summary>

Each insert lands on a random leaf page, causing constant page splits, half-empty pages and extra log volume. Time-ordered keys append at the end instead.

</details>

3. In an LSM-tree, what happens on disk when you delete a key?

<details><summary>Answer</summary>

A tombstone is written. Old versions and the tombstone stay until compaction (and a grace period) removes them, so reads must skip them meanwhile.

</details>

4. A Bloom filter says "maybe". What do you do, and can it ever say "no" wrongly?

<details><summary>Answer</summary>

Check the real data. A "no" is always correct: Bloom filters have false positives, never false negatives.

</details>

5. Which would you choose for "watch time per country per minute, last 6 hours": a covering index in Azure SQL, or Azure Data Explorer?

<details><summary>Answer</summary>

Azure Data Explorer. It's a time-range aggregate over a firehose, which a column store handles cheaply and without touching the production database.

</details>

6. Does MVCC stop two likes on the same post from waiting for each other?

<details><summary>Answer</summary>

No. MVCC stops readers and writers blocking each other. Writers to the same row still queue, which is why the counter had to be sharded or moved.

</details>

## Key takeaways

1. **Choose by access pattern, not by logo.** Write down reads, writes, invariants and staleness tolerance first.
2. **Keep the ledger relational.** Money and inventory need ACID; almost everything else can relax.
3. **Never mix an OLAP firehose into an OLTP database.** They share a log, a lock manager and a fate.
4. **B-trees pay at write time; LSM-trees pay later.** Match the engine to your read/write ratio.
5. **Every index is a tax on every write.** Keep the ones a real query uses.
6. **One hot row is one queue.** Shard it, batch it, or move it to a counter store.
7. **Bloom filters buy you "definitely not" for a few bits per item.** Use them anywhere a miss is expensive.
8. **Polyglot persistence is a cost as well as a benefit.** Add a store only with a hurting workload and a named owner.

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapters 2–3: data models, storage and retrieval (B-trees, LSM-trees, column storage).
- Patrick O'Neil et al., "The Log-Structured Merge-Tree (LSM-Tree)", *Acta Informatica* (1996).
- Burton H. Bloom, "Space/Time Trade-offs in Hash Coding with Allowable Errors", *Communications of the ACM* (1970).
- Adam Kirsch and Michael Mitzenmacher, "Less Hashing, Same Performance: Building a Better Bloom Filter" (2006).
- Alex Xu, *System Design Interview*, volumes 1 and 2.
- Dharma Shukla et al., "Schema-Agnostic Indexing with Azure DocumentDB", *Proceedings of the VLDB Endowment* (2015).
- Microsoft Learn: Azure SQL Database documentation — clustered and nonclustered indexes, columnstore indexes, In-Memory OLTP, filtered indexes, read committed snapshot isolation.
- Microsoft Learn: Azure Cosmos DB — indexing policies, partial document update (patch), partitioning.
- Microsoft Learn: Azure Data Explorer — data ingestion, retention and caching policies.
- Microsoft Learn: Azure Managed Instance for Apache Cassandra; Azure Cosmos DB for Apache Cassandra and for Apache Gremlin.
- Azure Architecture Center: "Understand data models" and "Choose a data store".
- Apache Cassandra documentation: storage engine, compaction strategies, tombstones.
- PostgreSQL documentation: index types, MVCC and `VACUUM`.
