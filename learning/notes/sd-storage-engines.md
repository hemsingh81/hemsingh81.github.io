---
title: Chapter 5 · SQL vs NoSQL and storage engines
track: System Design
date: 2026-12-01
summary: Why one database cannot be a bank ledger, a hit counter and a stream of events at the same time. How to choose the right data model, and what really happens inside B-trees, LSM-trees, write-ahead logs, indexes and Bloom filters, with an Azure design for PulseStream that uses several databases.
---

Help a database to find things faster, and it writes more slowly. Delete a row, and some databases first write something *more*. After this page, you know why both are true. You can choose a database by the work it must do, and name the price before somebody asks.

## Learning objectives

After reading this page, you'll be able to:

- Match a data model to the way you read and write data.
- Compare B-trees with LSM-trees.
- Explain the cost of each index and of each extra database.
- Choose an Azure data service for each kind of work.

## In short

Every database is good at some things and weak at others.

- **Relational** databases (tables with rows) are very good at correct data and flexible queries.
- Other types are **document**, **key-value**, **wide-column**, **graph**, **time-series**, **search** and **vector**. Each gives up something to be very good at one kind of data.
- Inside the database, the big choice is **B-tree** or **LSM-tree**.
  - A B-tree is good for reads. It changes data where it is.
  - An LSM-tree is good for writes. It only adds new data and tidies up later.

This chapter teaches you to pick the right type for each job. It also shows what your choice costs on disk.

> **Related tracks:** [Databases in Depth: Ch 1 · How databases store data on disk and in memory](#db-storage-internals); [Databases in Depth: Ch 5 · PostgreSQL architecture, MVCC and vacuuming](#db-postgres-mvcc).

## Words you need

| Word | Simple meaning |
|---|---|
| Workload | The kind of work the database must do |
| Transaction | A group of changes that all happen or none happen |
| Lock | "I am changing this row. Others must wait." |
| Schema | The defined shape of the data |
| Index | An extra structure that makes searching fast |
| Page | A fixed-size block of data on disk |
| Write-ahead log (WAL) | A list of changes, written before the data is changed |
| B-tree | A sorted tree of pages, changed in place |
| LSM-tree | A design that only appends new files and merges them later |
| Compaction | Merging files and removing old data |
| Tombstone | A marker that says "this key is deleted" |
| Bloom filter | A small memory check: "surely not here" or "maybe here" |
| MVCC | Keeping old row versions so readers do not wait |
| p99 | 99 out of 100 requests are faster than this time |
| OLTP / OLAP | Many small transactions / big analysis queries |

## The scaling crisis

**Year 2, spring. 1.8 million daily users.**

Since [Chapter 4](#sd-replication-sharding), PulseStream's core data has been in Azure SQL. User and post data is split across shards. Read replicas (read-only copies) handle the browsing traffic.

It works. Nisha, PulseStream's database and data engineer, even took a weekend off. On Sunday evening, she is at her cousin's wedding reception with a plate of biryani.

Then her phone shows a graph going straight up, faster than she has ever seen.

**Priya** had just posted a 14-second preview video for her first Drop (a timed limited sale).

**19:00:04.** The video goes live. Priya has 3.1 million followers by now. Her fans always try to like her posts in the first minute.

**19:00:40.** The p99 time of the likes endpoint (API address) goes from 30 ms to 900 ms. Each like does two things in one transaction:

```sql
INSERT INTO Likes (PostId, UserId, CreatedAt) VALUES (@postId, @userId, SYSUTCDATETIME());
UPDATE Posts SET LikeCount = LikeCount + 1 WHERE PostId = @postId;
```

The `INSERT` is fine. The `UPDATE` is not. Every like for this one post wants to lock **the same row**. Only one can have the lock at a time. So they wait in a queue, like cars at one toll booth.

**19:02:15.** The problem spreads. The same database also has the `ClientEvents` table. The mobile app saves every view, scroll and tap there for analytics.

At this hour that is about 40,000 inserts a second. The table has **six secondary indexes** that the growth team added "just in case". The transaction log is now the busiest part of the system.

The time to write to the log disk goes from 1 ms to 25 ms.

**19:03:30.** Checkout for the next Drop starts to time out. It runs on the same group of shards, to keep things "simple". Orders wait behind likes. Likes wait behind analytics events. Analytics events wait behind the log.

**19:06.** Amit (backend engineer #1) turns off the analytics writes with a feature flag (an on/off switch in the app). The log recovers. Checkout works again.

But the like count on Priya's post is wrong by about 40,000 for the rest of the evening. The app's retry logic had given up on thousands of updates.

The next morning, the review after the incident is short. Nisha draws three boxes on the whiteboard.

> **Nisha:** "We're asking one database to do three different jobs at once. First, a **bank ledger** (record book) for orders and payments: every write must be correct, forever. Second, a **hit counter** for likes: millions of tiny additions to a few busy rows. Being wrong by a few for a second is fine. Third, a **firehose** for analytics: a huge stream of events that are only added, and nobody reads them one at a time."
>
> **Meera (CTO):** "And Azure SQL is…?"
>
> **Nisha:** "Excellent at the first one. Fine at the second if we design it well. Wrong for the third at this volume."
>
> **Rajesh (CEO):** "So we need a different database?"
>
> **You:** "We need *the right* database for each job. And before we choose, everyone here should understand what a database really does with a write. If not, we will choose by brand name."

> **Aha!** The problem was not "SQL is slow". It was **three kinds of work with opposite needs, sharing one database, one log and one lock manager**. Many "SQL was not enough for us" stories are really "we put the firehose in the ledger" stories.

## The core mechanism in plain English

Thirteen short topics take you from the shapes of data down to the disk. Don't jump: the later ones use the earlier ones.

> [!IMPORTANT]
> Keep money, stock and similar data in a database with transactions. A **transaction** is a group of changes that all happen, or none of them.

### 1. Data models: eight shapes of data

Think of a big restaurant kitchen. Nobody keeps everything in one cupboard.

- The **cold room** holds fresh food.
- The **spice rack** has many small jars that you take by name.
- The **order spike** (a pin for paper orders) holds orders in the order they came.
- The **recipe folder** is arranged by dish.
- The **account book** in the office records every rupee.

It is the same building, but different storage, because each thing is *used differently*.

But butter moves from the cold room to the table in a second. Moving a billion rows from one database to another takes months. So the first choice matters more than it seems.

Databases are the same. Here are the eight types.

#### Relational (tables, rows, joins)

**How it thinks:** data is kept in tables with a fixed schema. Keys link the tables. You **join** them (combine them) when you query. The query language (SQL) is declarative: you say *what* you want, and the optimiser (the query planner) decides *how*.

**Brilliant at:**

- correctness (transactions, constraints, foreign keys)
- new queries that nobody planned for
- reports across many kinds of data
- data with real links: an order has lines, lines point to products, products belong to creators

**Struggles with:** very many writes on one server, very busy rows, schemas that change every week, and horizontal scaling (adding more servers). Scaling out is possible, as [Chapter 4](#sd-replication-sharding) showed, but you must do that work yourself.

**PulseStream example:** orders, payments, Drop stock, payments to creators. **Azure:** Azure SQL Database, Azure Database for PostgreSQL flexible server.

#### Document (JSON documents, grouped in collections)

**How it thinks:** each record is a complete document, usually JSON. It can contain lists and objects. Documents do not need the same schema. You get a whole document by its key, or search by its fields.

**Brilliant at:** data you read and write as **one unit**. For example, a user profile with its settings, or a post with its caption, tags and media list. One read, no joins. The shape can change one document at a time.

**Struggles with:** many-to-many links, joins across collections (often not supported, or slow), and transactions across many documents (most document databases limit this).

**PulseStream example:** posts, creator profiles, Drop pages. **Azure:** Cosmos DB for NoSQL; Cosmos DB for MongoDB (vCore), which Microsoft has been renaming to Azure DocumentDB (check the current name).

#### Key-value (a giant dictionary)

**How it thinks:** `key → value`. Nothing more. The database does not look inside the value (or it has a few simple types like counters, lists and sets). You get, set, delete and sometimes add to a value by its key.

**Brilliant at:** very high speed and simplicity: login sessions, caches, feature flags, rate-limit counters, and checks like "has this user liked this post?".

**Struggles with:** any question where you do not know the exact key. No free queries, and no secondary indexes (or very limited ones).

**PulseStream example:** sessions, like counters, rate limiting. **Azure:** Azure Managed Redis (in memory), Azure Table Storage (saved on disk, cheap), Cosmos DB point reads (read one item by key).

#### Wide-column (rows with many, sparse, sorted columns)

**How it thinks:** a table where each row has a **partition key** (which server holds it). It also has **clustering columns** (how rows are sorted *inside* that partition). Rows can have different columns. You design the data around your queries. You often store a copy for each query.

**Brilliant at:** huge numbers of writes, data in time order for one thing ("the last 100 comments on post X"). Also good at spreading load evenly over hundreds of servers. Most wide-column databases use LSM-trees, explained below.

**Struggles with:** free queries, joins, and anything you did not design into the table at the start. Deletes are costly (tombstones; see war story 2).

**PulseStream example:** comments for each post, notification inbox for each user. **Azure:** Azure Managed Instance for Apache Cassandra (real Apache Cassandra, managed for you). Also Cosmos DB for Apache Cassandra (speaks the Cassandra protocol, runs on the Cosmos DB engine).

#### Graph (nodes and edges)

**How it thinks:** things are **nodes**, links between them are **edges**, and both can have properties. A query *walks* the graph: "followers of followers who also bought from Priya".

**Brilliant at:** long chains of links: recommendations, groups of fraudsters, how closely people are connected, layers of permissions.

**Struggles with:** simple large queries ("all posts from yesterday"), very high write rates, and analysis of the whole graph. Many teams use a graph database for a problem that two tables with good indexes could solve.

**PulseStream example:** "people you may follow", finding fraud in Drop purchases. **Azure:** Cosmos DB for Apache Gremlin.

#### Time-series (timestamped measurements)

**How it thinks:** every record is `(time, series identity, values)`. Data arrives roughly in time order and is rarely changed. You query a time range and summarise it: "average watch time per minute in the last 6 hours, by country".

**Brilliant at:** system measurements, telemetry (data sent by apps), click data, IoT (smart devices). It compresses data a lot, reads time ranges fast, and removes old data by itself ("delete anything older than 90 days").

**Struggles with:** updates, finding one record by something other than time, and transactions.

**PulseStream example:** the `ClientEvents` firehose. **Azure:** Azure Data Explorer (and Microsoft Fabric Real-Time Intelligence, which uses the same query language, KQL; check current names). Event Hubs (a service that receives event streams) feeds it.

#### Search (inverted index)

**How it thinks:** a normal table goes "row → words". Search stores "word → list of documents that contain it" (an inverted index). It also ranks results. It is built for "find documents with these words, best first".

**Brilliant at:** searching all the text, handling typing mistakes, facets (filter counts like "Shoes (20)"), and ranking by relevance.

**Struggles with:** being the source of truth (the main, correct copy). It is usually a **second copy** filled from your main database. It catches up a little later (eventually consistent).

**PulseStream example:** searching creators, products and captions. **Azure:** Azure AI Search (its text search engine is built on Apache Lucene). More in [Chapter 10](#sd-data-pipelines).

#### Vector (embeddings and nearest-neighbour search)

**How it thinks:** each item is a list of numbers (an **embedding**) that captures its meaning. A query finds the closest lists: "videos similar to this one".

**Brilliant at:** search by meaning, recommendations, and RAG (giving an AI model your data before it answers).

**Struggles with:** exact matching, queries with many filters (unless the database handles filters well), and being a source of truth.

**PulseStream example:** "more like this" for videos. **Azure:** Azure AI Search vector fields, Cosmos DB vector search, PostgreSQL with pgvector. The full details are in [Semantic search and vector stores](#azure-semantic-search) and [Embeddings in depth](#azure-embeddings).

#### The eight shapes side by side

| Model | Unit of access | Query power | Write scale | Consistency (typical) | Schema | PulseStream use | Azure service |
|---|---|---|---|---|---|---|---|
| Relational | Rows, joins | Highest (ad hoc SQL) | One primary per shard | Strong, ACID | Fixed, enforced | Orders, payments, payouts | Azure SQL, PostgreSQL flexible server |
| Document | Whole document | Good within a collection | Very high, partitioned | You can tune it | Flexible | Posts, profiles, Drop pages | Cosmos DB for NoSQL, Azure DocumentDB |
| Key-value | One key | Key only | Extreme | Strong per key, or eventual | None | Sessions, counters, flags | Azure Managed Redis, Table Storage |
| Wide-column | Partition + sorted rows | Only queries you designed for | Extreme, LSM-based | You can tune it (quorums) | Per table, sparse | Comments, inboxes | Managed Instance for Apache Cassandra |
| Graph | Walking links | Relationship queries | Medium | Varies | Flexible | Follow suggestions, fraud | Cosmos DB for Apache Gremlin |
| Time-series | Time ranges | Summaries over time | Very high, add only | Eventual (ingest delay) | Semi-structured | Clickstream, metrics | Azure Data Explorer, Fabric RTI |
| Search | Ranked matches | Full text, facets | Indexed in batches | Eventual (second copy) | Defined index | Search box | Azure AI Search |
| Vector | Nearest neighbours | Similarity + filters | Medium | Eventual (second copy) | Defined index | "More like this" | AI Search, Cosmos DB, pgvector |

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

> **Watch out!** The tree starts with "must several records change together correctly?" for a reason. If the answer is yes and you pick a non-relational database, you will spend two years building transactions yourself, badly.

**A worked example: Nisha's whiteboard, sorted.**

| Workload | Must records change together? | How it is read | Model |
|---|---|---|---|
| Drop order: reserve stock, create order, record payment | Yes, always | By order, by user, unplanned reports | Relational |
| A post with caption, tags and media list | No | Whole object by id | Document |
| "Post 42 has 3,104,212 likes" | No, and a second's delay is fine | By exact key, all the time | Key-value |
| 40,000 client events a second | No | Summarised by time range | Time-series |

> **Boundary check:** the tree chooses a **model**, not a product. One job can need two models. The like **record** must be unique (a constraint). The like **count** is a busy number. Split the work before you choose.

**Edge cases and exceptions:**

- **Some products do many models.** Cosmos DB has document, key-value, graph and Cassandra APIs. PostgreSQL handles JSON, and has add-ons for vectors and time-series. First choose by how you use the data. Then check if a database you already run can do it.
- **"We'll need graph queries one day."** Then you build a second copy on that day. It is not today's source of truth.

> **Mini-challenge:** Rajesh wants "creator payouts": every Friday, each creator gets their share of the week's Drop money. The finance team must be able to explain every rupee. Which branch of the tree, and why not Cosmos DB "because it scales"?

<details><summary>Answer</summary>

Relational. A payout changes several records that must change together (the payout, the ledger entries, the creator's balance). Finance will also ask questions nobody planned for. Payouts run weekly and are not very many, so the scaling argument does not apply.

</details>

### 2. ACID vs BASE

These are two ways of thinking, not two products.

**In plain English:**

- ACID says: "I will never show you a half-done change. Once I say yes, it stays done."
- BASE says: "I will always answer fast, and in the end everyone will agree."

**ACID** is what a bank promises:

- **Atomicity**: a transaction happens fully or not at all. Money leaves one account and reaches the other, never only one of these.
- **Consistency**: the database moves from one correct state to another. Rules (no negative stock, every order line has an order) are never broken.
- **Isolation**: transactions running at the same time do not see each other's half-done work. How strict this is depends on the isolation level (see section 13).
- **Durability**: after it says "committed" (saved), the data survives a crash.

**BASE** is what a social feed promises:

- **Basically Available**: the system answers, even if some parts are down.
- **Soft state**: data may still be changing in the background (copies catching up).
- **Eventually consistent**: if writes stop, all copies end up with the same value.

Example: ACID is like a **notary** (a legal official): slow, careful, and every signature is checked by a witness. BASE is like **news passed by talking**: fast, and everyone hears it in the end. For example, Raju sees 3,104,211 likes and his friend sees 3,104,212. A few seconds later, both see the same number.

But ACID is not always slow like a notary. A good ACID transaction on one row takes about a millisecond. It gets costly when transactions **want the same rows**, or use several machines. For example, two fans in two different Drops don't wait for each other. Two fans who want the same last pair do.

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

Two fans who try to buy the last pair cannot both succeed. The second `UPDATE` waits for the first one's lock. Then it finds `Remaining = 0`. Raju's like on the preview video needs none of this. If the count shows 3,104,211 for a second, nobody is harmed.

> **Boundary check:** ACID works only inside one database. Say the order is in Azure SQL and the payment is at PaySetu. No single transaction covers both. You need a saga (a chain of steps with undo steps) or safe retries. An outbox (save the message with the data, send it later) also helps. See [Chapter 8](#sd-resilience) and the Services track.

**Edge cases and exceptions:**

- **"ACID" does not mean "serialisable"** (as if transactions ran one at a time). Most databases use "read committed" by default. It still allows lost updates if you read a value, calculate in the app and write it back. Do the calculation inside the `UPDATE`, as above.
- **Safe on the primary is not safe everywhere.** With asynchronous geo-replication (copy to another region later), a failover can lose the last few seconds of saved transactions. Check the recovery point objective (how much data you may lose) that your setup promises.

> **Aha!** "SQL = ACID, NoSQL = BASE" is no longer true. Cosmos DB has transactions inside one logical partition and a strong consistency level. Azure SQL has readable copies that are eventually consistent. Ask **for each action**: does *this* write need ACID? PulseStream's payment does. Its like counter does not.

### 3. Normalisation vs denormalisation

**Normalised** data stores each fact **once**. The creator's display name is in the `Creators` table. Posts point to the creator by ID, and you join to show the name.

**Denormalised** data **copies** facts to the places where they are read. Each post document holds the creator's display name and picture address, so the feed needs only one read.

Think of one phone contact list and business cards. Normalised: one contact list, and everyone looks in it. Denormalised: a business card in every wallet. It is fast to read. But when someone changes their number, thousands of cards are wrong.

| | Normalised | Denormalised |
|---|---|---|
| Reads | Need joins | One read |
| Writes | Update one place | Update every copy (or accept old data) |
| Storage | Smallest | Repeated |
| Consistency | Automatic | Your job (events, background jobs) |
| Best for | Ledgers, admin data, anything edited often | Views that are read a lot: feeds, product pages |

PulseStream's rule: **normalise the source of truth, denormalise the read models** (the copies made for reading). When a creator changes their display name, an event updates the copies in the background (the pattern from [Services Chapter 3](#services-data)).

**A worked example (illustrative):**

- Priya changes her name from "Priya R" to "Priya".
- The `Creators` row changes once, in a millisecond.
- Her 4,000 post documents each hold the old name.
- A background job updates 4,000 documents during the next minute.

For that minute, some feed cards show the old name. This time, somebody notices. "Here I'm Priya, and there I'm still Priya R!" says Priya on the phone.

"Give it one more minute," Nisha says. "We keep 4,000 copies of your name, so that the feed needs only one read." That's the price you accepted.

> **Boundary check:** denormalise only data that is **read far more often than it changes**. A display name changes a few times a year and is read millions of times a day: a good choice. A stock count changes every second. Copies of it would always be wrong.

**Edge cases and exceptions:**

- **Some copies must never be updated.** An order line stores the price and product name **at the time of buying**. For example, Raju's order keeps yesterday's price, even if the sneakers cost more today. That is not old data. It is history. Mark these fields clearly, so no sync job "fixes" them.
- **The sync job can fail half way.** Make it safe to repeat and able to continue. Also run a regular check that compares the copies with the source.

### 4. Schema-on-write vs schema-on-read

- **Schema-on-write** (relational): the database checks every write against the schema. Bad data is rejected. To change the schema, you need a migration.
- **Schema-on-read** (document, data lake): the database stores whatever you give it. The *reader* works out the meaning. Changing the shape is easy. Old documents may look different from new ones forever.

**The everyday analogy:** passport control and a shoe box of receipts. Passport control checks every document at the border, so everything inside is valid. The shoe box accepts anything, and the accountant has to sort it all out later, at tax time.

**A worked example:**

- Posts started with one `videoUrl` field (version 1).
- Version 2 allowed several clips, so new posts have a `media` list instead.
- A reader now does this: if `schemaVersion` is 1, put `videoUrl` into a `media` list with one item. If not, use `media`.
- An old document is upgraded the next time it is written. A background job upgrades the rest.

> **Watch out!** "Schemaless" never means "no schema". It means the schema is **in your code**, not in the database. Every reader must handle every version of the document ever written. Add a version number (`"schemaVersion": 3`) from the first day.

**Edge cases and exceptions:**

- **Missing is not the same as null.** A field may be absent in old documents and `null` in new ones. Queries and indexes may treat these differently. Decide which one means "no value", and always write it that way.
- **Old versions stay forever** unless you backfill (update old data). Upgrading on write never touches a post that nobody edits. If you want to delete the code that reads version 1, run a backfill first.

### 5. Polyglot persistence

**Polyglot persistence** means using several kinds of database in one system, each for the job it does best. PulseStream is about to do this.

The benefit is clear: each kind of work gets the right database. The costs are less clear but real:

- more things to run, monitor, back up, secure and learn
- data copied between databases (so they agree only after a delay)
- more ways for an on-call engineer to be confused at 3 a.m.

Rajesh looks at the eight shapes. "So we buy eight databases?"

"Then write eight names next to them," Meera says. "Who gets up at night for each one?" It becomes quiet in the room.

The rule: **add a new database only when some work clearly suffers in the current one, and you can name the owner.** For example, the `ClientEvents` stream hurts the checkout today. A graph of friends hurts nobody yet. Two or three well-chosen databases is healthy. Nine is far too many.

**The everyday analogy:** a home kitchen with a bread maker, a rice cooker, a waffle maker and a yoghurt maker. Each is very good at one job. Each also needs a shelf, cleaning and a manual. After a few months, half of them are not used.

> **Boundary check:** once data is in two databases, writing to both is not one safe step. Say the app writes the order to Azure SQL and then crashes before it sends the event. The search index never learns about the order. Use one source of truth plus a reliable feed (an outbox or a change feed). Do not write to both from the app ("dual writes").

**Edge cases and exceptions:**

- **Restores do not match.** Restore Azure SQL to 10:00 and Cosmos DB to 10:00, and they can still disagree. Each backup is consistent only with itself. You must be able to rebuild the second copies from the source.
- **Security work grows.** Every database needs its own access control, private endpoints (private network addresses), keys or managed identities, and audit logs. Count that work before you add one.

### 6. Under the hood: the write-ahead log

This question sounds simple: how does a database promise that a saved write survives a power cut?

Writing the change straight into the data files is slow and dangerous. It is slow because the files are big and the changes are in random places. It is dangerous because a crash half way through a page leaves broken data.

So almost every serious database uses a **write-ahead log (WAL)**. It is also called the transaction log or redo log.

**In plain English:** before you change anything, write what you are going to change in a notebook. You only ever add to the end of it. If the power fails, the notebook tells you how to finish or undo the work.

Example: a busy restaurant. The chef does not rearrange the whole food store for every order. The waiter first writes each order on the **order pad**, one after another. If there is a fire in the kitchen, the pad shows exactly which orders were promised. The food store can be tidied later.

**The algorithm, step by step:**

1. A transaction changes some data. The database changes the **pages in memory** (the buffer pool) and marks them "dirty" (changed but not yet saved to the data files).
2. It describes each change in a small **log record** ("page 4711, slot 3, LikeCount 12 → 13"). It adds this to the **end** of the log file. Writing one after another like this is very fast on disks.
3. On **commit**, the database forces the log onto permanent storage (an fsync or similar). Only after that does the client hear "committed". The data pages may still be changed only in memory. That is fine.
4. Many transactions that commit at the same moment share one disk write. This is **group commit**. It is why databases can commit thousands of transactions a second on one log.
5. From time to time, a **checkpoint** writes the dirty pages to the data files. It records how far the data files are up to date.
6. After a crash, **recovery** reads the log from the last checkpoint. It **redoes** committed changes that had not reached the data files. It **undoes** changes from transactions that never committed.

```mermaid
flowchart TB
  TX["Transaction:<br/>UPDATE LikeCount"] --> BP["Change page in memory<br/>buffer pool, page now dirty"]
  BP --> LOG["Append log record<br/>to end of WAL"]
  LOG --> FLUSH["On commit: flush WAL<br/>group commit shares one flush"]
  FLUSH --> ACK["Tell client: committed"]
  BP -.->|"later, in background"| CKPT["Checkpoint writes dirty pages<br/>to data files"]
  CRASH["After a crash"] --> REC["Recovery replays the WAL<br/>redo committed, undo the rest"]
```

> **Aha!** This is why the log disk was the limit in the incident. **Every** write on that database (likes, events and orders) went through the same one log. The whole database depends on it. If you fill it with analytics events, payment transactions wait in the same queue.

**A worked example (illustrative):**

- At 19:02, a log write takes 1 ms and 300 transactions are waiting to commit.
- Group commit writes them together: 300 commits in about 1 ms.
- At 19:03, `ClientEvents` fills the log disk, and each write takes 25 ms.
- Now every commit, including an order, waits at least 25 ms. The queue behind it grows.

The order itself was not slow. It was waiting in the wrong queue.

> **Boundary check:** a commit is only as safe as the storage under the log. A disk or controller may say "written" when the data is only in its cache. Then the promise is not real. Managed services handle this for you. If you run your own virtual machines, you need storage that really writes when told to.

**Edge cases and exceptions:**

- **One forgotten transaction can fill the log.** SQL Server cannot clear the log past the oldest transaction that is still open. A session left open over lunch makes the log grow until it is full. Alert on transactions that stay open for a long time.
- **Very large single transactions** (deleting 50 million rows at once) create a very large log. If they fail, undoing them takes a long time. Delete in batches of a few thousand.

> **Mini-challenge:** to "fix" the 25 ms writes, Amit suggests delayed durability: a commit returns before the log is written to disk. Is that acceptable for likes? For orders?

<details><summary>Answer</summary>

For likes, probably yes. Losing a few likes in a crash is acceptable, and you can count them again from the records.

For orders, no. The buyer would hear "paid" for an order that might disappear. That is why the real fix was to give orders their own log, not to weaken the promise.

</details>

The same idea appears in many places. Kafka is basically a log spread across servers ([Messaging Chapter 5](#messaging-kafka)). Replication sends log records to replicas ([Chapter 4](#sd-replication-sharding)). Change data capture reads changes from the log ([Messaging Chapter 3](#messaging-outbox)).

### 7. B-trees: the library card catalogue

Most relational databases (Azure SQL, PostgreSQL, MySQL's InnoDB) store tables and indexes as **B-trees** (to be exact, B+trees).

Example: a library card catalogue with **drawers marked A–F, G–M, N–S, T–Z**. Inside each drawer, dividers split the cards further, until you reach your card. You never look through the whole catalogue. You follow the labels down.

A card drawer never splits itself, but a full B-tree page does. For example, one more card for the full drawer N–S, and you have two half-empty drawers. Most B-tree write costs and fragmentation (data scattered and half-empty) come from these splits.

**How it is built:**

- Data is stored in fixed-size **pages** (8 KB in SQL Server and PostgreSQL).
- The **root page** (the top page) holds a few hundred keys. They divide all the keys into ranges. Each range points to a child page.
- **Intermediate pages** (middle pages) do the same for their own ranges.
- **Leaf pages** (bottom pages) hold the actual rows (for a clustered index), or the key plus a row pointer (for a secondary index). Leaves are linked side by side, so reading a range just moves along them.

Each page holds hundreds of keys, so the tree has **few levels**. With 500 children per page, three levels cover 500 × 500 × 500 = 125 million rows. Four levels cover about 62 billion. Finding any row needs 3–4 page reads. The top levels are almost always in memory already.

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

1. Read the root page. Find the child whose range contains your key.
2. Read that child, and repeat.
3. In the leaf, find the row (with binary search inside the page).

**Insert, step by step:**

1. Find the leaf where the key belongs.
2. If there is space, write it there (in place), and record the change in the WAL.
3. If the page is full, **split** it. Create a new page, move half the rows to it, and add a new key to the parent page. If the parent is full, it splits too. Very rarely, the root splits and the tree gets one level taller.

**Update:** find the row and change it **in place** (and write the WAL record). This is the main habit of a B-tree: one copy of each row, changed where it is.

> **Watch out!** **Random keys cause page splits everywhere.** Say your clustered key is a random GUID (a long random ID). Then every insert goes to a random leaf. Leaves fill unevenly, split all the time, and end up half empty and scattered on disk. Keys that increase in order add to the last leaf instead. Examples are an identity column, or a time-ordered ID like a Snowflake ID or ULID from [Chapter 9](#sd-coordination). War story 1 is about this.

**Fill factor** lets you leave free space in each page when an index is built. Then later inserts do not split the page at once. You use more space to get fewer splits.

**A worked example: 1,000 new orders arrive.**

| Clustered key | Where the 1,000 inserts go | Page splits | Pages touched |
|---|---|---|---|
| Time-ordered `BIGINT` | The last leaf, then a new one | Only a few (new pages at the end) | About 10, all already in memory |
| Random GUID | 1,000 random leaves across the tree | Hundreds, once pages are full | Up to 1,000, many read from disk first |

> **Boundary check:** B-trees are very good when most work is reading and keys arrive in a sensible order. They find it hard to take very many random inserts on one server. That is exactly the firehose kind of work. Then an LSM database, or a different kind of database, is worth it.

**Edge cases and exceptions:**

- **Increasing keys make the last page busy.** With very many inserts, all of them want the same last page at the same moment. SQL Server has `OPTIMIZE_FOR_SEQUENTIAL_KEY` to reduce this waiting. If that is not enough, spread inserts with a partitioned or slightly mixed key.
- **Deletes leave gaps.** Deleting rows frees space inside pages but does not make the tree smaller. If a table loses most of its rows, you must rebuild the index to get the space back.

> **Mini-challenge:** the comments table has 300 million rows and a GUID clustered key. Amit says, "Just raise the fill factor to 100% so pages are full." What happens to insert speed?

<details><summary>Answer</summary>

It gets worse. With random keys and full pages, almost every insert goes to a page with no space and splits it. A **lower** fill factor (say 80%) leaves space and delays splits, but uses more disk. The real fix is still a time-ordered key.

</details>

### 8. LSM-trees: the notebook and the filing cabinet

The **log-structured merge-tree (LSM-tree)** does the opposite: it **never changes data in place**. Databases with many writes use it, such as Apache Cassandra, RocksDB, LevelDB and HBase.

Example: a busy journalist.

- New facts go into a **notebook**. This is fast, in the order they arrive.
- When the notebook is full, she types it as a **sorted report** and files it.
- Sometimes she joins several old reports into one bigger, cleaner report, and throws away old facts.
- To answer a question, she checks the notebook first, then the newest reports, then older ones.

A journalist can stop joining reports when she is tired. An LSM database cannot. If compaction (merging) is slower than the writes, reads get slower every hour until it catches up. For example, 100 new files come every hour, and it can merge only 90. After ten hours, 100 files are waiting.

**The write path, step by step:**

1. Add the write to the **WAL** (to keep it safe, as before).
2. Put it into the **memtable**: a sorted structure in memory (often a skip list or balanced tree).
3. When the memtable is full, stop writing to it and **flush** (save) it to disk as an **SSTable** (sorted string table). This is a file that never changes, sorted by key, with a small index and a Bloom filter.
4. Start a new memtable. Writes never stop.
5. A **delete** is just another write: a **tombstone** marker that says "this key is deleted from now on".
6. In the background, **compaction** merges SSTables. It keeps the newest version of each key, removes old values and (later) tombstones, and writes new, larger SSTables.

**The read path, step by step:**

1. Check the memtable. Found? Done.
2. Check SSTables from **newest to oldest**. For each one, first ask its **Bloom filter** "could this key be in here?". If it says no, skip the file without reading the disk.
3. If it says "maybe", use the SSTable's index to find the right block and read it.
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
| **Size-tiered** | Wait for several SSTables of a similar size, then merge them into one bigger file | Work with many writes | A read may check many files. Big merges need extra disk space for a while, so keep disk free. |
| **Levelled** | Arrange SSTables in levels, each about 10× bigger than the one before. Files in one level do not overlap, so a key is in at most one file per level. | Work with many reads and many updates | Much more rewriting (higher write amplification) |
| **Time-window** | Group SSTables by time period and merge inside each period. A whole old period expires together. | Time-series with TTLs (time to live, automatic expiry) | Bad if you update old data |

> **Aha!** B-trees pay at **write time**: find the page, change it in place, maybe split it. LSM-trees pay **later**: compaction rewrites data in the background. Neither avoids the work. They only move it. That is the whole trade-off.

**A worked example: the life of one key.** Comment `c-77` on post 42 is written at 19:00, edited at 19:05, and deleted at 19:30.

| Moment | What is on disk | A read of `c-77` |
|---|---|---|
| 19:00 | Version 1 in a memtable, then SSTable A | Finds version 1 |
| 19:05 | Version 2 in a newer SSTable B. A still has version 1. | Finds version 2 in B first and stops |
| 19:30 | A tombstone in SSTable C. A and B still have old versions. | Finds the tombstone: "not found" |
| Next compaction | Versions 1 and 2 are removed. The tombstone stays for its grace period (waiting time). | Still "not found" |
| After the grace period | Nothing at all | Not found, with less to skip |

Three writes made three copies on disk, and all stayed until compaction. This is space amplification (using more space than the live data).

> **Boundary check:** LSM-trees are best when data is mostly added. If the same keys are updated or deleted often, old versions and tombstones pile up, and reads must skip them. If your work changes the same rows all day, a B-tree is often better.

**Edge cases and exceptions:**

- **Size-tiered compaction needs free disk.** Merging four large files needs room for the output as well as the inputs for a while. If a server's disk is 90% full, compaction can stop completely.
- **Range deletes and TTLs make many tombstones.** When a whole day of data expires, there is one tombstone per row. The exception is a database that drops whole time periods (time-window compaction).

> **Mini-challenge:** reads on the notifications table are fast at 09:00 and three times slower by 18:00, then fast again the next morning. Writes are steady all day. What is the likely cause?

<details><summary>Answer</summary>

Compaction falls behind during the day. SSTables pile up, so each read checks more files. Overnight, compaction catches up. Give compaction more speed or disk space, or change the strategy to fit the work.

</details>

### 9. The three amplifications

Engineers compare storage engines with three numbers. "Amplification" means how much extra work or space there is.

- **Write amplification**: bytes written to disk ÷ bytes the app wrote. A B-tree rewrites a whole 8 KB page to change a few bytes (and also writes the WAL). An LSM-tree writes each value once to the WAL, once to the first SSTable, and again at every compaction.
- **Read amplification**: disk reads for one request. A B-tree reads 3–4 pages (mostly from memory). An LSM-tree may check several SSTables. Bloom filters reduce this.
- **Space amplification**: bytes on disk ÷ bytes of live data. B-tree pages are partly empty after splits. LSM-trees keep old versions and tombstones until compaction catches up.

**A worked example (illustrative):** one like updates a 100-byte counter row. A B-tree writes a log record (about 150 bytes). At the next checkpoint, it writes the whole 8 KB page.

That is about 80 times the data that changed. But if 50 updates hit the same page before the checkpoint, they share one page write. So amplification depends on your work. It is not a fixed number for each engine.

| | B-tree | LSM-tree, size-tiered | LSM-tree, levelled |
|---|---|---|---|
| Write amplification | Medium (page rewrites) | Low | High (data rewritten across levels) |
| Read amplification | Low, steady | Higher (many files) | Low to medium |
| Space amplification | Medium (half-full pages) | High (needs free space for merges) | Low |
| Write throughput (amount per second) | Good | Excellent | Very good |
| Latency predictability | Very steady | Compaction can cause slow moments | Compaction can cause slow moments |
| Updates in place | Yes | No (new version + compaction) | No |
| Typical engines | SQL Server, PostgreSQL, InnoDB | Cassandra default, many time-series engines | RocksDB, LevelDB |

This chart places the three engines on two of these measures. The places are estimates from the table, not measurements. No engine is cheap for both reads and writes:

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

No column is best for everything. The best one depends on your read/write ratio and how many slow moments you can accept.

> **Boundary check:** these are rough rules. Caching, compression, SSDs and tuning change them a lot. Use them to think about direction, then measure your own work.

### 10. Indexes: the price of fast reads

An index is a **second data structure, kept up to date with the table**. It lets you find rows without reading everything. It is like the index at the back of a book. It is great for finding "consistent hashing, page 212". But every time the author adds a page, someone must update the index.

**Clustered vs secondary:**

- A **clustered index** *is* the table. The rows are stored in its leaf pages, sorted by the clustering key. There is one per table. (In SQL Server, a table without one is a **heap**.)
- A **secondary (non-clustered) index** is a separate B-tree. It holds the index key plus a pointer back to the row. In SQL Server, the pointer is the clustering key. In PostgreSQL, it is the physical place of the row.

**Covering indexes:** if the index has every column the query needs, the database never reads the table. In SQL Server, you add extra columns with `INCLUDE`:

```sql
-- "Latest 20 comments on a post, with author and text" never touches the base table.
CREATE NONCLUSTERED INDEX IX_Comments_Post_Created
ON dbo.Comments (PostId, CreatedAt DESC)
INCLUDE (AuthorId, Body);
```

**Composite indexes and column order:** an index on `(PostId, CreatedAt)` is sorted by `PostId` first, then by `CreatedAt` inside each post. It is perfect for "comments on post X, newest first". It is useless for "all comments created today" (that needs `CreatedAt` first).

This is the **leftmost-prefix rule**. An index helps queries that filter on its first column, or its first two, and so on. It does not help a filter on a later column alone.

Simple rule for column order: **first the equals filters, then the range filters, then the sort columns.**

**A worked example:**

- The query is "Raju's orders from the last 30 days, newest first": `WHERE UserId = @u AND CreatedAt > @since ORDER BY CreatedAt DESC`.
- The equals filter comes first (`UserId`). Then the range and sort column (`CreatedAt DESC`).
- That is exactly the `(UserId, CreatedAt DESC)` index in the design below.

The database jumps straight to Raju's part (a seek), reads a little further, and does not need to sort.

**Filtered (partial) indexes:** index only the rows you query.

```sql
-- Only active Drops are ever looked up by StartTime; there are thousands of old ones.
CREATE NONCLUSTERED INDEX IX_Drops_Active_Start
ON dbo.Drops (StartTime)
WHERE Status = 'Active';
```

PostgreSQL calls these partial indexes (`CREATE INDEX … WHERE …`).

**The write cost of indexes.** Take one insert into a table with six secondary indexes. It is **seven** B-tree inserts, seven sets of log records, and up to seven page splits. This is exactly what happened to `ClientEvents`.

| Index type | Speeds up | Costs |
|---|---|---|
| Clustered | Lookups and ranges on the clustering key | The key you choose decides how inserts happen (in order or random) |
| Secondary | Lookups on other columns | One extra write per insert or update, and extra storage |
| Covering (`INCLUDE`) | Avoids going back to the table | A bigger index, more to write |
| Composite | Filters and sorts on several columns | Only helps queries that match its leftmost prefix |
| Filtered / partial | Queries on a small, clear set of rows | Used only if the query's filter matches |
| Columnstore | Analysis queries that read and total many rows | Slower single-row lookups and updates |

> **Try this yourself:** in any Azure SQL database you own, run `SELECT * FROM sys.dm_db_index_usage_stats WHERE database_id = DB_ID();`. For each index, compare `user_seeks + user_scans + user_lookups` with `user_updates`. An index with zero reads and millions of updates only costs you. (The counters reset when the database restarts, so look over a normal period of time.)

> **Boundary check:** an index helps only a query that can **seek** (jump straight) into it. If a query returns a large part of the table, a scan (reading everything) is often faster. Then the optimiser correctly ignores your index.

**Edge cases and exceptions:**

- **A function on the column hides the index.** `WHERE YEAR(CreatedAt) = 2026` cannot seek on `CreatedAt`. Write a range instead: `CreatedAt >= '2026-01-01' AND CreatedAt < '2027-01-01'`.
- **Different data types can turn a seek into a scan.** In SQL Server, comparing a `VARCHAR` column with an `NVARCHAR` parameter (the default for .NET strings) can convert every row. Match the parameter type to the column type.
- **Columns with few different values** (a `Status` with three values) rarely need their own index. A filtered index on the rare value is usually better.

> **Mini-challenge:** you have only the index `(PostId, CreatedAt DESC) INCLUDE (AuthorId, Body)`. Which of these can seek? (a) Comments on post 42, newest first. (b) Comments on post 42 from today. (c) All comments by author 7. (d) All comments created in the last hour.

<details><summary>Answer</summary>

(a) and (b) can seek, because both start with `PostId`.

(c) and (d) cannot. `AuthorId` is only an included column, and `CreatedAt` alone is not a leftmost prefix. They need their own indexes, if they run often enough to be worth the cost.

</details>

### 11. Bloom filters: a bouncer with a very good memory

In the LSM read path, we "ask the Bloom filter whether this SSTable *might* contain the key". Here is how that works. It is one of the most useful tricks in system design.

A **Bloom filter** answers one question: **"Is this item surely NOT in the set, or MAYBE in the set?"** It never says "surely yes".

Example: a nightclub door guard who does not remember faces, only a few features: "tall, red jacket, glasses". If you have none of the features he remembers for the guest list, you are surely not on it. If you have all of them, you *might* be on it. He then checks the real list.

**The algorithm, step by step:**

1. Start with a row of **m bits**, all 0.
2. Choose **k** different hash functions. Each turns an item into a position from 0 to m−1.
3. **Add** an item: calculate its k positions and set those bits to 1.
4. **Check** an item: calculate its k positions. If **any** of those bits is 0, the item was **surely never added**. If **all** are 1, it was **probably** added. It is also possible that other items set those bits. That is a **false positive**.
5. You cannot remove items from a simple Bloom filter. Clearing a bit might remove another item's mark. Other types, such as counting Bloom filters or cuckoo filters, allow removal.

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

To make false positives 10× rarer, you need only about 4.8 more bits per item. That is why Bloom filters are used everywhere. A few megabytes of memory can save millions of disk reads.

**A small C# example (shape only — check names against the package version you install):**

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

> **Boundary check:** you size a Bloom filter for an expected number of items. If you add many more, false positives rise sharply, until the filter says "maybe" to almost everything. Build a bigger one, or use a scalable type that adds more filters as it grows.

**Edge cases and exceptions:**

- **Raju's history keeps growing.** Say his filter was sized for 1,800 videos and he watches 3,600. The false-positive rate rises from about 1% to roughly 10%. Then good videos start to disappear from his feed. Use a new filter each month, or rebuild on a schedule.
- **Hash quality matters.** Weak or related hash functions set the same bits for different items. This quietly raises the false-positive rate. Use a well-tested hash, as the code above does.

**Where Bloom filters are used:**

- **LSM databases** keep one for each SSTable, so most reads skip most files.
- **Caches** use them to block lookups for keys that do not exist at all (cache penetration, [Chapter 6](#sd-caching)).
- **Web crawlers** (programs that visit web pages) use them for "have I already visited this URL?".
- **Redis** has a Bloom filter data type through a module (RedisBloom). Check that your Azure Managed Redis tier supports the module before you design around it.

> **Mini-challenge:** PulseStream wants to stop showing users videos they have already watched. Each user watches about 300 videos a month, and you keep 6 months of history. How big is a Bloom filter for one user at a 1% false-positive rate? What does a false positive mean for the user? Is a false *negative* possible?

<details><summary>Answer</summary>

About 1,800 items × 9.6 bits ≈ 17,300 bits ≈ 2.1 KB per user. A false positive means one new video is hidden by mistake. This is a bit annoying but does no harm. A false negative is not possible.

</details>

### 12. Row stores vs column stores: OLTP vs OLAP

So far we have talked about **row stores**. All the columns of one row are stored together on the page. This is perfect for "get Raju's order with all its fields".

Analysis asks different questions, such as "total Drop money per country per day for the last year". This uses **three columns** across **billions of rows**. A row store must read every column of every row to get those three.

A **column store** turns the table on its side. Each column is stored separately, in large compressed blocks.

**The everyday analogy:** a shop's receipts and its stock sheet. Each receipt has everything about one sale. It is perfect for "what did this customer buy?". The stock sheet has one line per product with the day's total. It is perfect for "how many pairs did we sell this month?". The sales are the same, but filed in two ways.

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

Why it is so fast for analysis:

- **It reads only the columns you need.** A query on 3 of 40 columns reads about 3/40 of the data.
- **Columns compress very well.** A `City` column has few different values. Store a **dictionary** (Pune = 1, Delhi = 2) and use **run-length encoding** ("Pune × 3,104"). The data often becomes 5–10× smaller.
- **Vectorised execution:** the database processes thousands of values of one column together. Modern processors are very good at this.

**A worked example (illustrative):**

- 1 billion orders, 40 columns, 200 bytes per row: 200 GB in a row store.
- "Money per city per day" needs `City`, `CreatedAt` and `TotalMinor`.
- A row store reads all 200 GB.
- A column store reads only those three columns. That is about 24 GB before compression, and perhaps 3 to 5 GB after it.

The same query takes seconds instead of minutes.

| | OLTP (transactions) | OLAP (analytics) |
|---|---|---|
| Typical query | Get or change a few rows by key | Read and total millions of rows |
| Users | The app, thousands of requests at the same time | Analysts, dashboards, a few heavy queries |
| Storage layout | Row store, B-tree indexes | Column store, compressed |
| Data freshness | Live | Minutes or hours old is usually fine |
| Azure examples | Azure SQL, PostgreSQL, Cosmos DB | Azure Data Explorer, Fabric, Synapse-style warehouses, columnstore indexes in Azure SQL |

> **Aha!** In the incident, analysis work (`ClientEvents`) lived inside a transaction database. The fix is not a faster transaction database. The fix is to move the analysis to a database built for it, and keep heavy reads away from production.

> **Boundary check:** column stores are bad at "get or update this one row". Updating one row touches every column block it is in. So these databases keep changes in a small row-shaped area (delta) and merge them later. Do not run your checkout on a column store.

**Edge cases and exceptions:**

- **Small, frequent inserts make small blocks.** You may insert a few rows at a time into a columnstore. Then they stay in the delta store, and the compressed blocks stay small. Load in batches. In SQL Server, use around 100,000 rows or more per batch for direct compression (check the current guidance).
- **`SELECT *` loses the benefit.** Asking for all 40 columns reads all 40. Name the columns you need.

### 13. MVCC and isolation levels, briefly

A long report reads a table while thousands of likes are changing it. How can neither wait for the other? The answer is **multi-version concurrency control (MVCC)**.

**The everyday analogy:** a museum gives each visitor a printed map with the date of the morning they arrived. The museum can move things all day. Each visitor's map stays the same and makes sense. But the museum must keep every old item in place until the last visitor with an old map leaves. In a database, this is the version store, and it can grow.

The database does not overwrite a row and make readers wait. It keeps **versions**. The old version stays readable for transactions that started earlier, while the new version is being written.

Readers see a consistent **snapshot** (the data as it was at one moment). Writers do not block readers, and readers do not block writers.

"But we *had* that," Amit says. "It's on by default. Why did the likes still wait?"

"A snapshot helps the people who look," Nisha says. "Two likes don't look. Both want to *change* the same row, so one of them waits."

PostgreSQL keeps old row versions in the table and removes them later with `VACUUM`. Azure SQL keeps them in a version store when **read committed snapshot isolation (RCSI)** or **snapshot isolation** is on. RCSI is on by default in Azure SQL Database.

Follow the long report first, and then Like 2. Only one of them has to wait:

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
| Read uncommitted | (very little) | Dirty reads (seeing unsaved changes) | Almost never |
| Read committed (with RCSI: snapshot per statement) | Dirty reads | Non-repeatable reads (a row changes between two reads), phantoms (new rows appear) | The default for most apps |
| Repeatable read | Dirty and non-repeatable reads | Phantoms (in SQL Server) | Rare |
| Snapshot | Reads see one consistent snapshot | Write skew (two writes that together break a rule) | Reports, long reads |
| Serializable | All of the problems above | Nothing (but more waiting and cancelled transactions) | Money movement with complex rules |

[Chapter 7](#sd-consistency) explains how these relate to consistency across many servers (linearizability, causal, eventual).

> **Boundary check:** MVCC removes waiting between readers and writers, not between two writers. Two transactions that update the same row still queue. That is why MVCC did not save the like counter.

**Edge cases and exceptions:**

- **Long snapshots use a lot of storage.** A report that runs for three hours forces the database to keep three hours of old versions. In PostgreSQL, `VACUUM` cannot remove them. In Azure SQL, the version store grows. Run long reports on a replica, or make them shorter.
- **Write skew with snapshot.** The rule is: every live stream needs at least one moderator. There are two. Two admins each see two moderators, and at the same moment each removes a different one. Both checks passed on their snapshot, and the stream has no moderator. Use serialisable isolation, or lock the rows you checked.

> **Mini-challenge:** the finance dashboard runs a 40-minute query on the primary Azure SQL database at 18:00 every day, with snapshot isolation. Writes are fine, but the database storage grows every evening. Why, and what is the fix?

<details><summary>Answer</summary>

The 40-minute snapshot makes the database keep 40 minutes of old row versions in the version store. It grows until the query ends. Move the query to a readable copy, or to the analytics database. Then production keeps old versions only for a short time.

</details>

## Trade-offs and alternatives

Find the row for your data, and then read its last column. That's the bill that comes later.

### The data models

| Model | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| Relational | Correct data and flexible queries | Money, stock, anything with rules across rows. Future queries you do not know yet. | A firehose of incoming data. Data with no stable shape. Single hot counters at very large scale. | ACID, joins, mature tools. Every engineer knows SQL. | Scaling writes past one server is your job | Schema changes on large tables. Sharding code in the app. |
| Document | Read and write an object as one unit | Profiles, posts, catalogues, Drop pages | Data with many links. Transactions across documents. | Flexible schema, one read per view, grows across servers | Repeated data. The partition key is hard to change. | Every reader must handle every document version. Large documents cost more RU. |
| Key-value | Speed and simplicity | Sessions, counters, caches, flags, idempotency keys (to spot repeat requests) | Anything you need to search by value | Under a millisecond, scales easily | No queries, little structure | In-memory stores cost RAM. Options for saving to disk differ. |
| Wide-column | Very many writes, with queries planned in advance | Comments, inboxes, device data for each item | Free queries, frequent deletes, small data | Write capacity grows with servers. Consistency you can tune. | One data design per query. Deletes create tombstones. | Compaction tuning, repairs, one table per kind of query |
| Graph | Queries over many steps of links | Recommendations, fraud groups, permissions | Simple lookups and large scans | Powerful link queries | Hard to scale writes and whole-graph analysis | A new query language and a new team skill |
| Time-series | Take in and total data by time | Metrics, click data, IoT | Records that get updated | Compression, retention (how long data is kept), fast range queries | Weak at single lookups and updates | Pipelines to bring data in. Data arrives seconds to minutes late. |
| Search | Ranked text matching | Search boxes, filters, facets | As the source of truth | Relevance, handles typing mistakes, facets | A copy that catches up later | Keeping the index in step. Rebuilding it when the schema changes. |
| Vector | Similarity by meaning | Search by meaning, "more like this" | Exact matching | Finds things that word search misses | Results are approximate. Needs tuning. | Cost of creating embeddings. Creating them again when models change. |

### B-tree vs LSM-tree

"The LSM-tree writes faster," Amit says. "So why don't we use it for everything?"

"Because it tidies up later," Nisha says, "and *it* chooses when. I don't want it to choose a minute when people are paying."

| | B-tree | LSM-tree |
|---|---|---|
| **Why** | Steady reads, updates in place | Take very many writes, one after another |
| **When to use** | Transaction work with many reads, range queries, frequent updates to existing rows | Heavy incoming writes, mostly new data, data in time order |
| **When NOT to use** | A firehose of writes into many indexes on one server | Work that updates or deletes the same keys all the time |
| **Advantages** | Stable response time, mature, very good for transactions | Many writes per second, good compression, sequential disk access |
| **Disadvantages** | Random writes, page splits, fragmentation | Extra reads, slow moments during compaction, tombstones |
| **Hidden costs** | Planned time for index upkeep, fill factor tuning | Free disk for compaction, compaction tuning, problems with many deletes |

### Denormalisation, indexes and polyglot persistence

| Decision | Why | When NOT | Hidden cost |
|---|---|---|---|
| Denormalise read models | Fewer reads per page | Data that changes often and must be exact everywhere | Background sync jobs and old-data bugs |
| Add a secondary index | Faster reads on that column | Tables with many writes. Indexes nobody uses. | Every write pays for every index |
| Use a covering index | No trip back to the table for busy queries | Large `INCLUDE` lists on columns that change often | A bigger index, more log volume |
| Add a column store | Analysis on large tables | Small tables, single-row lookups | Slower updates. It still shares the server with transaction work. |
| Adopt a new database | Some work clearly suffers | "It is popular". No named owner. | Operations, security, backups, on-call, data sync, learning time |

**How to choose, in one rule:** *Start from how you use the data, not from the product.* For each kind of work, write down:

- the read/write ratio
- whether several records must change together
- the exact queries
- the response time you need
- how old the data may be

The answers give you the model. The model gives you the Azure service.

### Compare two databases on the same real work

A claim such as "seven times faster" means nothing until you know what was timed. Often one side did a simple lookup by key, and the other built a whole page from several tables.

Think of a race where one runner carries a parcel and the other doesn't. The clock is right, but the result tells you little.

A fair test follows these steps:

1. Pick the real questions your app asks, with their share of the traffic. Include writes.
2. Both sides must return the same answer, with the same fields.
3. Give each side its best sensible design: indexes in one, a good partition key in the other.
4. Use the same promises. Safe writes and fresh reads must match, or the faster side is simply doing less.
5. Load the data you expect in two years, with busy keys too. A tiny data set sits in memory.
6. Run long enough for background work, such as compaction (merging old files).
7. Report slow requests as well as the average, and the cost of the resources used.

This table shows why the question matters. The numbers are for illustration.

| Work for PulseStream | Relational | Document store |
|---|---|---|
| Get one profile by ID | 3 ms | 2 ms |
| Page built from profile, orders and offers, stored apart | 20 ms | 45 ms |
| The same page, stored ready-made | 8 ms | 4 ms |

The ready-made page reads fast, but every change must update it. So time that update too.

End with the choice for your work, not a winner in general. The mistake is to copy a published number into a design decision.

## The Azure blueprint and code

One evening showed that likes, clicks and orders need different homes. Here are the addresses on Azure.

> [!CAUTION]
> Don't send a heavy stream of analytics events into your transaction database. The two kinds of work can fail together.

### Which Azure service for which model

| Model | Azure service | What the documents say about the engine | Notes for PulseStream |
|---|---|---|---|
| Relational, OLTP | Azure SQL Database | B-tree row indexes, optional columnstore indexes, In-Memory OLTP tables, RCSI on by default | Orders, payments, Drop stock, payouts |
| Relational, OLTP | Azure Database for PostgreSQL flexible server | B-tree is the default index. Also GIN, GiST and BRIN index types. MVCC with VACUUM. | A good choice if the team likes PostgreSQL and add-ons such as pgvector |
| Document | Cosmos DB for NoSQL | Indexes every property automatically by default (you can change this with indexing policies). Microsoft's research papers on the earlier product describe a Bw-tree index without latches (a B-tree type made for modern hardware). | Posts, profiles, Drop pages, partitioned as in [Chapter 4](#sd-replication-sharding) |
| Document | Azure DocumentDB / Cosmos DB for MongoDB (vCore) | Works like MongoDB. Check the current name and engine details. | If teams already write MongoDB queries |
| Wide-column | Azure Managed Instance for Apache Cassandra | Real Apache Cassandra, LSM-based (memtables, SSTables, compaction) | Comments and inboxes with very many writes |
| Wide-column | Cosmos DB for Apache Cassandra | Speaks the Cassandra protocol on the Cosmos DB engine (not Cassandra's own storage engine) | Use Cassandra drivers without running Cassandra |
| Graph | Cosmos DB for Apache Gremlin | Graph queries with Gremlin | Only for real queries over many links |
| Key-value | Azure Managed Redis | Data structures in memory. Optional saving to disk (snapshot and append-only options; check your tier). | Counters, sessions, caches, rate limits |
| Key-value | Azure Table Storage | PartitionKey + RowKey. Cheap and safely stored. | Large, simple lookups such as share-link targets |
| Time-series | Azure Data Explorer | Column storage with compression and indexing, queried with KQL | The `ClientEvents` firehose |
| Search | Azure AI Search | Inverted index built on Apache Lucene, plus vector fields | Search and "more like this" |

### PulseStream's polyglot redesign

After the incident, the team separates the three kinds of work that Nisha drew on the whiteboard.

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

Rajesh counts. "Yesterday we had one database. Now I see six boxes!"

"And only one of them holds the money," Nisha says. "No like and no click stands in front of it any more."

What changed, and why:

1. **Analytics left the transaction database.** The app now sends events to **Event Hubs**. **Azure Data Explorer** loads them in batches into compressed column storage. The production database no longer gets any analytics writes. (The full pipeline is in [Chapter 10](#sd-data-pipelines).)
2. **Orders and payments stayed in Azure SQL**, in their own database. So the ledger's log carries only ledger writes.
3. **Posts and profiles moved to Cosmos DB for NoSQL**, split by creator, because they are read and written as whole objects.
4. **Likes got their own design**, below.
5. **Search is a second copy**, filled from the Cosmos DB change feed (a list of changes).

> **Why Cosmos DB for posts, and not PostgreSQL?** "Posts have flexible fields" isn't enough as a reason. PostgreSQL stores JSON in a `jsonb` column and gives it an index. What decides is the write load: Cosmos DB spreads posts by creator over many machines without your help. In PostgreSQL, one server takes all writes. **I'd change when** posts need many joins, or PulseStream must be able to leave Azure. [Duel in detail](#why-cosmos/h-cosmos-db-or-postgresql)

### The like counter, three ways

"Likes" is really two pieces of data:

- **The like record**: "Raju liked post 42." It must be unique (a user can like a post only once). It also answers "have I liked this?" when the app draws the heart icon.
- **The count**: "post 42 has 3,104,212 likes." It is read all the time and written all the time. Nobody minds if it is a second old.

The incident happened because the count was **one busy row**, updated inside every like transaction. Here are three better designs.

#### Option A: sharded counters in SQL

Split the busy row into N rows. Pick one at random for each new like. A read adds them up.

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

Waiting for locks drops by about N times. The cost is adding up the rows on every read, and choosing N for each post (busy posts need more shards).

#### Option B: Redis increments plus a periodic flush

Count in memory, and save to the database in batches.

**The algorithm in plain English:**

1. For each like, write the like record (unique per user and post) to Cosmos DB. Then `INCR` (add 1 to) a counter in Redis, and add the post ID to a "dirty posts" (changed posts) set.
2. A background worker runs every few seconds. It takes the changed set. For each counter, it reads and resets the **delta** (the new likes not yet saved) in one safe step. Then it adds the delta to the saved count in Cosmos DB.
3. A read shows the saved count plus any delta not yet saved.
4. If Redis loses data, you lose at most a few seconds of deltas. You can rebuild the true count from the like records.

One like, then one flush, in order:

```mermaid
sequenceDiagram
  participant K as Raju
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

> **Watch out!** If the save to Cosmos DB fails after `GETDEL`, that delta is lost. A production version first writes the delta to a safe "waiting to be saved" record, or adds it back to Redis on failure. Also run a job every night that counts the like records again. Then the count is never wrong for more than a day.

#### Option C: Cosmos DB patch increments directly

Cosmos DB's **partial document update** (change part of a document) has a safe `Increment` operation. The server does it, so your code has no "read, change, write" race. It is the simplest option.

Its limit comes from how the data is stored. All increments to one document go to one **logical partition**, which has a maximum speed (check the current limits per partition). For a normal post, that is plenty.

For Priya's post at 5,000 likes a second, add sharding. Spread the count over several documents (`post42#0` … `post42#9`) and add them up on read.

| Option | Write speed on one hot post | Read cost | Accuracy | Moving parts |
|---|---|---|---|---|
| A. Sharded SQL counters | High (N× less waiting) | SUM over N rows | Exact | Few |
| B. Redis + flush | Very high | One database read + one Redis read | A few seconds behind. Can be rebuilt. | Medium (worker, failure handling) |
| C. Cosmos DB patch | Limited per partition. Shard if busy. | One point read (or N if sharded) | Exact | Few |

PulseStream chose **B for the counter**. The **like records are in Cosmos DB, partitioned by user ID**, so "has Raju liked post 42?" is a cheap point read. A **job every night** also checks the count against the like records.

> **Mini-challenge:** the likes flush worker crashes for 10 minutes during Priya's next preview video. What do users see, and what is lost?

<details><summary>Answer</summary>

A read shows the saved count plus the unsaved delta from Redis. So users still see a live count.

Nothing is lost while Redis is healthy. Deltas build up and are saved when the worker returns. If Redis also lost data, the nightly check against the like records corrects the count.

</details>

### Taming Azure SQL for the ledger

Amit likes `NEWID()`. "It's always unique, and I don't need to ask anybody."

"It's unique, but it lands on a random page," Nisha says. "In a ledger, the next order goes on the next line."

So the ledger stayed in Azure SQL, with a few good habits:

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

**In-Memory OLTP** (tables kept in memory) is another Azure SQL tool. It suits very busy, short-lived data, such as a Drop's reservation table during a 10-minute sale. Rows live in memory in structures that do not use locks. Check that your service tier supports it. Remember that this table data counts against a memory limit.

> **Watch out!** A columnstore index on a transaction table is fine for reports you run *sometimes*. It does not mean you can bring the firehose back. If analysis becomes constant, move it out, as PulseStream did.

### Time-series in Azure Data Explorer

This is the new home of the firehose. You query it with KQL:

```kusto
// Watch time per country, per minute, for the last 6 hours.
ClientEvents
| where Timestamp > ago(6h) and EventType == "video_watch"
| summarize WatchSeconds = sum(DurationMs) / 1000 by Country, bin(Timestamp, 1m)
| order by Timestamp asc
```

You set retention and caching rules per table: how long data is kept, and how much stays on fast storage. So "delete anything older than 90 days" is a setting, not a `DELETE` job every night.

### Production guardrails

The fifth point brings the longest silence. "Which query uses this index?" Nisha asks. Nobody remembers. Then the index can go.

- [ ] For every kind of work, write down how the data is used before you choose a database.
- [ ] Keep money, stock and anything with rules across rows in a relational, ACID database.
- [ ] No analytics firehose writes to a transaction database.
- [ ] Clustered keys increase in order (or by time). Never use random GUIDs.
- [ ] Every secondary index has a named query that uses it. Review unused indexes every three months.
- [ ] Busy counters are sharded, batched, or kept in a key-value store. Never one hot row.
- [ ] Documents have a `schemaVersion`. Readers handle every version still stored.
- [ ] Each new database has an owner, backups, monitoring, access control and a restore practice.
- [ ] Second copies (search, caches, analytics) can be rebuilt from the source of truth.
- [ ] LSM databases have free disk for compaction and a plan for tombstones.

## Back-of-the-envelope

Before the first sum, Amit makes a bet: an index is small, because it's only an index.

**1. How big is that comments index?**

PulseStream at 3M users has about 2 billion comments. The covering index `IX_Comments_Post_Created` stores:

- `PostId` (8 bytes)
- `CreatedAt` (8 bytes)
- `AuthorId` (8 bytes)
- the clustering key `CommentId` (8 bytes)
- the included `Body` (say 100 bytes on average)
- roughly 10 bytes of extra data per row

```text
per row:   8 + 8 + 8 + 8 + 100 + 10 ~ 142 bytes
rows:      2,000,000,000
leaf size: 2e9 x 142 B ~ 284 GB
           (plus ~15% page free space ~ 330 GB)
```

Amit loses his bet. "That's almost a second table!"

"Yes, because `INCLUDE (Body)` copies the text of every comment," Nisha says. Removing `Body` from the index makes it about 85 GB. The price is one lookup in the table for each of the 20 comments shown. For 20 rows, that is a very good trade.

**2. Write amplification on the old ClientEvents table**

```text
events per second (peak):  40,000
indexes per insert:        1 clustered + 6 secondary
                           = 7 B-tree inserts
index entries per second:  40,000 x 7 = 280,000
average log record:        ~150 bytes
log at peak:               280,000 x 150 B ~ 42 MB/s
```

That is 42 MB/s going through the same log that orders need. Moving the events to Event Hubs + Data Explorer removes all of it from the ledger.

**3. The hot-row ceiling**

```text
one row, exclusive lock held ~ 1 ms per increment
  (lock + log flush + commit, optimistic)
max increments/s on that row ~ 1 / 0.001 s = 1,000/s
Priya's teaser at peak       ~ 5,000 likes/s
sharded counters needed      = 5,000 / (~500/s safe
                               per shard) = 10 shards
```

The exact numbers depend on hardware and settings. The main point does not change: one row is one queue.

> **Mini-challenge:** Priya's next post should reach 20,000 likes a second at its busiest. Using the same numbers, how many counter shards would Option A need, and why might you choose Option B instead?

<details><summary>Answer</summary>

20,000 / 500 = 40 shards, and every read adds up 40 rows. This can work. But Option B takes the sudden rush in Redis and writes one delta every few seconds. So the database gets a few writes instead of 20,000 a second.

</details>

## Production war stories

> **Production war story: the GUID that fragmented everything.** An early version of PulseStream's `Comments` table used `NEWID()` GUIDs as the clustered key. With a few million rows, nobody noticed. At 300 million, inserts went to random leaf pages and split them all the time. Pages ended up about 60% full. The index was nearly twice the size it should be, and the log volume grew in the same way. The fix: use a time-ordered `BIGINT` ID as the clustered key ([Chapter 9](#sd-coordination)). The GUID stayed as a unique secondary column for the public API. Inserts went back to the end of the table.

> **Production war story: the tombstone graveyard.** A team at an imaginary partner company used a Cassandra table as a work queue: insert a job, process it, delete it. Reading "the next job" got slower every day. Every delete wrote a tombstone.

> Every read had to skip hundreds of thousands of them until compaction could remove them. (Tombstones are kept for a grace period, so that other copies do not bring deleted data back.) The lesson: LSM-based wide-column databases are very good for data that is mostly added. They are very bad as queues. Use a real queue ([Messaging Chapter 1](#messaging-why)).

> **Production war story: fourteen indexes, three used.** During the incident review, Nisha ran the index-usage query from section 10 on the old `ClientEvents` table. There were fourteen indexes (six on the busy table, eight on related tables). Only three had any reads in the last month. Each had been added for a dashboard that someone built once. Removing eleven indexes cut the write time on that database by half. No design change was needed for this.

## Interview corner

Say your own answer aloud first. For the second question, you really get only one breath.

**Q: When would you choose a document database over a relational one?**
When the data is read and written as one complete unit (a profile, a product page). It also suits a schema that changes often, when you do not need transactions across many records. If money moves, or rules cover several records, stay relational. More in [Tier 1](#sd-interview-tier1).

**Q: Explain B-tree vs LSM-tree in one breath.**
B-trees change pages in place and keep reads cheap and steady. LSM-trees add to a memtable and to sorted files that never change. This makes writes cheap, and they pay later with compaction and extra reads.

**Q: What's a Bloom filter and why would an LSM engine use one?**
It is a small row of bits that says "surely not present" or "maybe present". An LSM database keeps one for each SSTable. A read can then skip files that cannot contain the key, which avoids most disk reads.

**Q: Your table has 12 indexes and inserts are slow. What do you do?**
I measure how each index is used. I remove indexes with no reads and merge ones that overlap. I also ask if this work (often analytics) belongs in a different database. More follow-ups in [Tier 2](#sd-interview-tier2).

**Q: How do you design a counter for a post with millions of likes a minute?**
I separate the like records (unique per user) from the count. I shard the count, or collect it in Redis and save it in batches. I check it against the records from time to time.

## Check your understanding

1. What was the real cause of the crisis: "SQL is slow", or something else?

<details><summary>Answer</summary>

Three kinds of work with opposite needs shared one database, one log and one lock manager: a ledger, a busy counter and an analytics firehose.

</details>

2. Why does a random GUID clustered key hurt insert performance?

<details><summary>Answer</summary>

Each insert goes to a random leaf page. This causes constant page splits, half-empty pages and extra log volume. Time-ordered keys add to the end instead.

</details>

3. In an LSM-tree, what happens on disk when you delete a key?

<details><summary>Answer</summary>

A tombstone is written. Old versions and the tombstone stay until compaction (and a grace period) removes them. Until then, reads must skip them.

</details>

4. A Bloom filter says "maybe". What do you do, and can it ever say "no" wrongly?

<details><summary>Answer</summary>

Check the real data. A "no" is always correct. Bloom filters have false positives, never false negatives.

</details>

5. Which would you choose for "watch time per country per minute, last 6 hours": a covering index in Azure SQL, or Azure Data Explorer?

<details><summary>Answer</summary>

Azure Data Explorer. It is a total over a time range on a firehose of events. A column store does this cheaply and does not touch the production database.

</details>

6. Does MVCC stop two likes on the same post from waiting for each other?

<details><summary>Answer</summary>

No. MVCC stops readers and writers from blocking each other. Writers to the same row still wait in a queue. That is why the counter had to be sharded or moved.

</details>

## Key takeaways

1. **Choose by how you use the data, not by brand name.** First write down reads, writes, rules and how old data may be.
2. **Keep the ledger relational.** Money and stock need ACID. Almost everything else can be less strict.
3. **Never put an analytics firehose into a transaction database.** They share a log and a lock manager, so they fail together.
4. **B-trees pay at write time; LSM-trees pay later.** Match the engine to your read/write ratio.
5. **Every index is a cost on every write.** Keep the ones that a real query uses.
6. **One hot row is one queue.** Shard it, batch it, or move it to a counter store.
7. **Bloom filters give you "surely not" for a few bits per item.** Use them where a useless lookup is costly.
8. **Using many databases has costs as well as benefits.** Add one only when some work really suffers and a named person owns it.

## Next steps

- [Chapter 6 · Distributed caching](#sd-caching)
- [Chapter 4 · Replication, partitioning and sharding](#sd-replication-sharding)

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
