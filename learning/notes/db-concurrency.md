---
title: Chapter 4 · Concurrency, isolation levels, locking and deadlocks
track: Databases in Depth
date: 2026-12-02
summary: How ShopScale's Black Friday deadlocks happened and were eliminated, what ACID means inside the engine, how S, U, X and intent locks and lock escalation work, how isolation levels, RCSI and snapshot isolation use row versions in tempdb or the persistent version store, what optimized locking's TID locking and lock after qualification change in Azure SQL Database, how to read a deadlock graph from system_health or Extended Events, a systematic method for removing deadlocks, and how PostgreSQL MVCC and Cosmos DB ETags handle the same problems.
---

## In short

A database serves thousands of people at once while making each of them feel alone. That illusion is **isolation**, and it's paid for with one of two currencies:

- **Locks.** A transaction marks what it's reading or changing, and others wait. This is safe but makes people queue.
- **Versions.** A transaction reads an older, committed copy of the row while someone else changes the current one. Readers don't queue behind writers, but the old copies must be stored somewhere and cleaned up later.

SQL Server and Azure SQL use both. PostgreSQL uses versions for reads and row-level locks for writes. Cosmos DB has no multi-document locks at all and uses **optimistic concurrency**: you check, when you write, that nobody else changed the item since you read it.

The mechanics to own:

1. **Lock modes.** **S** (shared) for reading, **X** (exclusive) for changing, and **U** (update) for "I'm reading this row in order to change it". U exists to prevent the most common deadlock. **Intent** locks (IS, IX, IU) sit on the table and page above a row lock, so the engine can see at a glance that someone is working lower down.
2. **Lock escalation.** When one statement holds about **5,000 locks** on one table or index, SQL Server tries to swap them for a single table lock. That saves memory, and it can block everyone else.
3. **Isolation levels** decide which anomalies you allow: dirty reads, non-repeatable reads, phantoms, lost updates and write skew. **READ COMMITTED SNAPSHOT (RCSI)** gives each statement a consistent snapshot without read locks, and it's **on by default in Azure SQL Database**. **SNAPSHOT** gives a whole transaction one snapshot.
4. **Row versions** live in **tempdb's version store** in SQL Server. With **accelerated database recovery (ADR)**, which Azure SQL Database uses, they live in a **persistent version store** inside the user database (check the current docs for your tier and version).
5. **Optimized locking** is **always on in Azure SQL Database**. It holds a single **transaction ID (TID)** lock instead of keeping every row lock until commit, and **lock after qualification (LAQ)** checks the `WHERE` clause against committed data before taking any lock. Together they make blocking, lock memory and escalation much rarer. They don't make deadlocks impossible.
6. **Deadlocks** are cycles of waiting. The engine detects one, kills the cheapest transaction with error **1205** and lets the other carry on. You read the **deadlock graph**, classify the deadlock and fix its *class*: consistent access order, the right index, shorter transactions, a lower isolation level, smaller batches, and a safe retry.

> 🔗 **Deep dive:** the System Design track explains why isolation levels aren't consistency models in [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models), and gives a first sketch in [MVCC and isolation levels, briefly](#sd-storage-engines/h-13-mvcc-and-isolation-levels-briefly). This chapter goes inside the lock manager and the version store.

## The production database crisis

### Month 3, Black Friday, 00:00: the doors open

23:58, the night before Black Friday. **Rukmini Oak** sits at her kitchen table with two monitors, a cup of chai going cold and the on-call phone face up by the keyboard. On the war-room call, Prakash shares the sale page: a countdown at 00:02:00 above a console priced like a typo. "Twenty thousand of them," he says. "Gone by one o'clock and it's our best night ever." Nobody mentions the database. Nobody ever does, until it's all anyone mentions.

ShopScale's Black Friday sale opens at midnight. The headline deal is a games console from merchant 40017, SKU 77120, with 20,000 units at a price nobody else is matching. By 00:01 there are 9,000 shoppers with it in their carts.

At 00:03 Rukmini's dashboard shows a new error in the checkout service logs:

```text
Microsoft.Data.SqlClient.SqlException (0x80131904):
Transaction (Process ID 187) was deadlocked on lock
resources with another process and has been chosen as
the deadlock victim. Rerun the transaction.
Error Number: 1205
```

It's arriving about 30 times a minute. Checkout's error rate climbs to 4%. Each error is a shopper who clicked "Pay" and saw "Something went wrong", and many of them try again, which makes it worse.

Rukmini unmutes. "Deadlocks on checkout. Not many. Yet." Gangadhar's camera flicks on. "Deadlocks on *what*?" Nobody can answer. By the end of this chapter you'll answer that in minutes, from one XML report.

```mermaid
timeline
  title Month 3, Black Friday night
  section The sale opens
    00.00 : Doorbuster SKU 77120 goes live with 20,000 units
    00.03 : First deadlock victims, error 1205 at 30 a minute
    00.10 : Checkout error rate at 4 percent
  section The blocking chain
    00.40 : Reservation expiry job updates 6,200 Inventory rows
    00.40 : Lock escalation to a table lock on dbo.Inventory
    00.41 : 900 sessions blocked behind one head blocker
    00.44 : Checkout p95 at 12 seconds and Rukmini is paged
  section Firefighting
    01.05 : Expiry job paused and the chain clears
    01.30 : Gangadhar pulls deadlock graphs from Extended Events
    02.15 : Retry with backoff for 1205 shipped to checkout
  section Morning
    08.00 : Finance dashboard three hours behind
    08.30 : Reports on the on-premises copy found blocking the order feed
```

*Three separate concurrency problems, on two servers, that looked like one outage from the outside.*

### 00:40: one job blocks everyone

At 00:40 things get much worse. Checkout p95 jumps from 400 ms to 12 seconds, and the deadlocks are no longer the main problem.

ShopScale's **inventory reservation service** holds a shopper's items for ten minutes once they start checkout. Every minute a background job releases expired holds:

```sql
UPDATE i
SET    i.Reserved = i.Reserved - r.Quantity
FROM   dbo.Inventory AS i
JOIN   dbo.InventoryReservations AS r ON r.Sku = i.Sku
WHERE  r.ExpiresAt < SYSUTCDATETIME()
  AND  r.Released = 0;
```

On an ordinary night it touches a few dozen rows. At 00:40, ten minutes after the first wave of abandoned carts, it touches **6,200** `dbo.Inventory` rows in one statement. The job runs inside a .NET `TransactionScope`, and nobody had set its isolation level, so it ran at **SERIALIZABLE**, the default for `TransactionScope`. Under SERIALIZABLE, SQL Server holds row and key-range locks until the end of the transaction, even with optimized locking. After about 5,000 of them, the engine **escalated** to a single exclusive lock on the whole `dbo.Inventory` table.

From that moment, every checkout that needs to reserve stock waits for the job. Every new checkout waits behind the ones waiting. Rukmini's blocking query shows a chain 900 sessions long, with the expiry job's session at its head. The job itself is slow because it's competing with the sale for CPU, so it holds the table lock for 40 seconds. Then it runs again a minute later.

At 01:05 Rukmini pauses the job. The chain clears within seconds. Reserved stock that should have been released stays reserved for the rest of the night, so ShopScale shows "sold out" on 800 consoles it still had.

### 01:30: Gangadhar reads the deadlock graphs

**Gangadhar Shenoy** pulls the deadlock reports from a database-scoped Extended Events session (it had been set up in month 1, which turns out to be the best decision anyone made that quarter). There are 1,140 by 01:30. He sorts them by the pair of statements involved, and they fall into three groups:

```mermaid
pie title Deadlocks on Black Friday night by class, illustrative
  "Opposite access order, checkout vs reservation" : 46
  "Conversion deadlocks under SERIALIZABLE" : 31
  "Key-range locks on reservation inserts" : 17
  "Other" : 6
```

*Nearly every deadlock belonged to one of three classes. Fix the class, not the individual deadlock.*

1. **Opposite access order.** Checkout reserves stock line by line **in cart order**, the order the shopper added items. The reservation service reserves **in SKU order, highest SKU first**. A shopper with the console then a controller, and another flow reserving the controller then the console, each hold one row and wait for the other.
2. **Conversion deadlocks.** The reservation service reads the stock row ("is there enough?"), then updates it. Under SERIALIZABLE the read takes a shared lock it keeps. Two sessions both hold S on the console's row; both try to convert to X; each waits for the other's S to go away. Forever.
3. **Key-range deadlocks.** SERIALIZABLE protects "the set of rows matching this `WHERE`" with **key-range locks**. Inserts into `dbo.InventoryReservations` from two sessions collide in the ranges each one locked by reading first.

Here's the schema they're all fighting over:

```mermaid
erDiagram
  ORDERS ||--|{ ORDER_LINES : contains
  INVENTORY ||--o{ ORDER_LINES : "sold as"
  INVENTORY ||--o{ INVENTORY_RESERVATIONS : "held by"
  ORDERS ||--o{ INVENTORY_RESERVATIONS : "reserves for"
  ORDERS {
    bigint OrderSeq PK
    int MerchantId
    varchar Status
    datetime2 CreatedAt
  }
  ORDER_LINES {
    bigint OrderLineId PK
    bigint OrderSeq FK
    int Sku FK
    int Quantity
  }
  INVENTORY {
    int Sku PK
    int OnHand
    int Reserved
    rowversion RowVer
  }
  INVENTORY_RESERVATIONS {
    bigint ReservationId PK
    int Sku FK
    bigint OrderSeq FK
    int Quantity
    datetime2 ExpiresAt
    bit Released
  }
```

*`dbo.Inventory` is small, hot and shared by every flow. Small, hot and shared is where concurrency problems live.*

### 08:30: the copy nobody was watching

By morning the Azure side is stable. Then **Narendra Bhide**, head of finance, asks why the Black Friday revenue dashboard is three hours behind.

The dashboard reads the **legacy on-premises SQL Server order warehouse**, which receives a continuous feed of new orders from Azure. On the on-premises server, finance's reconciliation reports run at the default **READ COMMITTED** isolation level, implemented with **locks**, because nobody had ever turned on RCSI there. A long report scanning `dbo.Orders` takes shared locks as it goes, and the feed's inserts and updates wait for them. On a normal day the waits are seconds. On Black Friday, with ten times the orders and finance running every report they had, the feed falls hours behind.

In Azure SQL Database the same reports would never have blocked the feed, because RCSI is on by default and readers there take no shared locks on data. The two copies of the same data had different concurrency rules, and nobody had written that down.

### Why nobody did anything wrong

**You** run the review. As always, you start with the system, not the people:

- **`TransactionScope` defaults to SERIALIZABLE.** The reservation service's developers never chose that level. It's a .NET default from an era of distributed transactions, and it silently overrides the database's own default. Optimized locking can't help a transaction that asks for SERIALIZABLE.
- **Nobody owned the access order.** Two teams wrote code that touches the same rows, each in a sensible order. Nobody compared the two.
- **The expiry job was sized for a quiet night.** One statement, no batching, no limit.
- **Retries weren't in place.** Error 1205 is the engine saying "please try again". The checkout service treated it as fatal.
- **The two servers had different isolation defaults**, and the people reading from them didn't know.

Prakash's design goal for the next sale:

> **The goal:** no checkout fails because of a deadlock or blocking, even at ten times Black Friday's load. Deadlocks may still happen in the engine; they must be rare, retried safely and invisible to the shopper.

## Storage engine and core mechanics

### ACID, from the inside

**In plain English:** a transaction is a bundle of changes the database treats as one thing. ACID is the four promises that come with the bundle: all or nothing, rules intact, nobody sees it half-done, and "done" stays done.

**The everyday analogy:** buying a house through a solicitor. Money and keys change hands together or not at all (atomicity). Nobody may sell a house they don't own (consistency). Nobody else can buy it while your sale is halfway through (isolation). Once the deed is registered, a fire at the solicitor's office doesn't undo it (durability). Where the analogy breaks: a house sale runs one buyer at a time. A database runs thousands of bundles at once, and the art is letting them overlap unnoticed.

ACID is usually taught as four words. Inside the engine, each word is a mechanism:

| Property | Promise | Mechanism in SQL Server and Azure SQL |
|---|---|---|
| **Atomicity** | All of the transaction or none of it | Every change is logged before it's applied. Rollback replays the log backwards (undo). With ADR, rollback uses the row versions in the persistent version store instead, so it's close to instant |
| **Consistency** | Constraints hold before and after | Primary keys, foreign keys, check constraints and unique indexes are checked as part of the transaction; the application owns the business rules |
| **Isolation** | Concurrent transactions don't see each other's half-done work | **Locks** and **row versions**, chosen by the isolation level. This chapter |
| **Durability** | Committed means it survives a crash | **Write-ahead logging**: the commit isn't acknowledged until its log records are hardened to durable storage. Data pages are written later by checkpoint |

Atomicity and durability both come from the **transaction log**, which [Chapter 1](#db-storage-internals/h-the-transaction-log-the-ledger) covers. Consistency is shared between the engine and your code. Isolation is the expensive one, because it's the only property that makes transactions *wait for each other*.

> **Aha!** Durability and isolation fail differently. A durability failure loses data you were told was safe. An isolation failure gives you two shoppers who both bought the last console, both with valid receipts. Both are correctness bugs; only one shows up in a crash test.

#### One checkout, letter by letter

A checkout at 00:05 buys the console (77120) and a controller (77121). Illustrative:

| Step | What happens | Promise at work |
|---|---|---|
| 1 | Insert the order; add 1 to `Reserved` for 77120 | Isolation: a lock stops another checkout changing that row mid-way |
| 2 | 77121 is sold out: the `UPDATE ... WHERE OnHand - Reserved >= 1` changes 0 rows and the code throws | Consistency: the business rule lives in your `WHERE`, not the engine |
| 3 | `ROLLBACK` | Atomicity: the order row and the 77120 reservation both vanish |
| 4 | Shopper drops the controller, pays again, `COMMIT`; the database fails over seconds later | Durability: the log was hardened before the commit returned, so the order survives |

> **Boundary check:** ACID covers **one database**. A payment call or a message sent from inside the transaction sits outside the bundle, so a rolled-back order can leave a captured payment (the [Transactional outbox](#messaging-outbox) and sagas fix that). And ACID's C means "constraints hold", not "replicas agree".

**Edge cases and exceptions:**

- **Not every error rolls back.** In SQL Server a constraint violation fails only the statement; the transaction carries on. Use `SET XACT_ABORT ON` in application transactions so any error dooms the bundle.
- **Hints beat isolation, table by table.** A `NOLOCK` on one table inside a SERIALIZABLE transaction still reads dirty data from that table.

The rest of this section is about isolation. Think of a **library reading room** with a strict librarian:

- Anyone may read a book at the same time as other readers (**shared** locks are compatible with each other).
- To write in a book, you need it to yourself (an **exclusive** lock waits until every reader has finished, and blocks new ones).
- If you're reading a book *because* you're about to write in it, you take a special "I'm next" token (an **update** lock). Readers can still read alongside you, but nobody else can take an "I'm next" token for the same book.
- A sign on the shelf says "someone is working on a book on this shelf" (an **intent** lock), so a person who wants the whole shelf doesn't have to check every book.

### What gets locked: the lock hierarchy

**In plain English:** the engine locks the row, then leaves a marker on each container above it (page, table), so anyone wanting a bigger lock sees at a glance that someone is busy inside.

**The everyday analogy:** a hotel. "Do not disturb" hangs on room 412 (row lock); the floor board shows 412 occupied (page intent lock); the front desk knows there are guests (table intent lock). A film crew wanting the whole hotel asks the desk, not 400 doors. Where the analogy breaks: hotel markers last the whole stay; with optimized locking, row markers last only while the row is changed.

SQL Server locks **resources** at several levels of granularity. A transaction that locks a row also places **intent locks** on the page and the table above it:

```mermaid
flowchart TD
  DB["Database<br/>shared lock for every connection"] --> Obj["Object: dbo.Inventory<br/>IX intent exclusive"]
  Obj --> HoBT["Index or partition<br/>HoBT"]
  HoBT --> Page["Page 1:40213<br/>IX intent exclusive"]
  Page --> Key["Key: Sku 77120<br/>X exclusive"]
  Page --> Key2["Key: Sku 77121<br/>no lock"]
  Esc["Lock escalation<br/>replaces row locks"] -.-> Obj
```

*Intent locks let the engine answer "can I lock this whole table?" by checking one resource instead of millions.*

The resources you'll see in DMVs and deadlock graphs:

| Resource | Example in a deadlock graph | What it is |
|---|---|---|
| `KEY` | `KEY: 6:72057594045071360 (8194443284a0)` | A row in an index (a hash of its key), in database 6, in the index identified by that HoBT ID |
| `RID` | `RID: 6:1:40213:7` | A row in a heap: database, file, page, slot |
| `PAGE` | `PAGE: 6:1:40213` | An 8 KB page |
| `OBJECT` | `OBJECT: 6:581577110:0` | A table or other object; the target of escalation |
| `HOBT` | | An index or a partition, the target of escalation with `LOCK_ESCALATION = AUTO` on partitioned tables |
| `XACT` | `XACT` (with optimized locking) | A transaction ID lock: optimized locking's TID lock |
| `METADATA`, `DATABASE`, `APPLICATION` | | Schema metadata, the database itself, and `sp_getapplock` locks |

**Worked example.** An uncommitted checkout `UPDATE` on SKU 77120, on Gangadhar's test copy with optimized locking off, shows these locks (illustrative): `DATABASE` S, `OBJECT` dbo.Inventory IX, `PAGE` 1:40213 IX, `KEY` X. Four locks for one row. When the expiry job tried to escalate to a table X lock at 00:40, the engine checked one resource, the `OBJECT`, saw IX from checkouts, and the attempt failed without visiting a single key; the job kept collecting row locks until a gap appeared. With optimized locking on, the `PAGE` and `KEY` locks go as soon as the row changes, leaving the `OBJECT` IX and one `XACT` lock.

> **Boundary check:** the hierarchy says *what* gets locked, not *for how long*: that's the isolation level's job. And a hot table with a thousand writers has a thousand IX grants, so anything needing the whole table (DDL, escalation) waits for a gap in all of them.

**Edge cases and exceptions:**

- **Heaps lock `RID`s**, and forwarded records make them hard to reason about. Give hot tables a clustered index.
- **Every index is its own lock target.** Updating an indexed column locks keys in that non-clustered index too, so two statements can collide on an index neither names: the lookup deadlock class below.

### Lock modes and compatibility

**In plain English:** a lock's mode says what its holder intends: read, read-to-change, or change. The matrix says which intentions can share a resource.

**The everyday analogy:** a patient's chart. Many nurses can read it at once (S). A doctor reading it *in order to* change the dose clips on a "reviewing" tag (U): nurses still read, but a second doctor can't clip it. Writing the new dose needs the chart alone (X). Where the analogy breaks: under RCSI, readers take no S lock; they read a photocopy from before the doctor started.

| Mode | Taken by | Notes |
|---|---|---|
| **S** shared | Reads under locking isolation levels | Released after the row is read at READ COMMITTED; held to the end at REPEATABLE READ and SERIALIZABLE |
| **U** update | The search phase of `UPDATE` and `DELETE`, and `UPDLOCK` hints | Compatible with S, not with another U. Converted to X when the row qualifies |
| **X** exclusive | Inserts, updates, deletes | Held until the transaction ends |
| **IS, IX, IU, SIX** | Placed on higher levels above S, X or U locks | SIX means "I've read the whole table and I'm changing some rows" |
| **Sch-S, Sch-M** | Schema stability (every query) and schema modification (most DDL) | Sch-M blocks everything, including RCSI readers. That's [Chapter 9](#db-schema-migrations)'s 12-minute outage |
| **Key-range** (RangeS-S, RangeS-U, RangeI-N, RangeX-X) | SERIALIZABLE only | Lock the gap between keys so no phantom row can appear |

Compatibility, for the common modes (✓ = can be granted at the same time):

| Requested ↓ / Held → | IS | S | U | IX | X |
|---|---|---|---|---|---|
| **IS** | ✓ | ✓ | ✓ | ✓ | ✗ |
| **S** | ✓ | ✓ | ✓ | ✗ | ✗ |
| **U** | ✓ | ✓ | ✗ | ✗ | ✗ |
| **IX** | ✓ | ✗ | ✗ | ✓ | ✗ |
| **X** | ✗ | ✗ | ✗ | ✗ | ✗ |

**Worked example.** Three sessions reach SKU 77120 within milliseconds, under locking READ COMMITTED (illustrative):

| Time | Session | Asks for | Result |
|---|---|---|---|
| t0 | 187, a report | S | Granted |
| t1 | 212, reservation, searching | U | Granted: U is compatible with 187's S |
| t2 | 230, checkout, searching | U | **Waits**: U isn't compatible with 212's U |
| t3 | 187 finishes; 212 converts U to X | X | Granted; 212 updates and commits |
| t4 | 230 | U, then X | Granted |

No deadlock: 230 waited only for 212's short update.

> **Boundary check:** the matrix covers **one resource**. Cycles come from combinations of resources, and hints (`UPDLOCK`, `HOLDLOCK`, `TABLOCK`) change modes and durations, so a graph shows what the code asked for, not what the engine would have picked.

**Edge cases and exceptions:**

- **Compatible isn't granted.** Requests queue in order, so a new S can wait behind an earlier *waiting* X. That stops writers starving, and makes a hot row look blocked to readers too.
- **Lots of `LCK_M_S` waits in Azure SQL Database?** RCSI readers take no S locks, so something asked for locking reads: a `READCOMMITTEDLOCK` or `HOLDLOCK` hint, REPEATABLE READ, SERIALIZABLE, or a `TransactionScope` default.

#### Why the U lock exists

Imagine `UPDATE` took S locks while it searched and converted them to X when it found its row. Two sessions updating the same row would both get S (compatible), both try to convert to X (incompatible with the other's S), and deadlock. That's a **conversion deadlock**, and it would happen on every hot row.

The U lock breaks the cycle: only one session can hold U on a row, so the second waits *before* it holds anything the first needs. That's exactly what the reservation service lost when it did "read with a normal `SELECT`, decide, then `UPDATE`" under SERIALIZABLE: its `SELECT` took and *kept* S locks, which recreated the conversion deadlock the U lock was designed to prevent.

```mermaid
sequenceDiagram
  participant A as Reservation call A
  participant LM as Lock manager
  participant B as Reservation call B
  A->>LM: SELECT stock for Sku 77120, S lock held to end
  LM-->>A: granted S
  B->>LM: SELECT stock for Sku 77120, S lock held to end
  LM-->>B: granted S, compatible with A
  A->>LM: UPDATE Sku 77120, convert S to X
  LM-->>A: wait, B holds S
  B->>LM: UPDATE Sku 77120, convert S to X
  LM-->>B: wait, A holds S
  Note over A,B: cycle, the lock monitor picks a victim
  LM-->>B: error 1205, rolled back
  LM-->>A: X granted
```

*A conversion deadlock. Reading with `UPDLOCK`, or doing the check inside the `UPDATE` itself, makes the second caller wait at the start instead.*

> **Mini-challenge:** at 02:00 a developer suggests adding `WITH (NOLOCK)` to the reservation `SELECT`: no S lock, nothing to convert, no deadlock. Right?

<details><summary>Answer</summary>

The deadlock goes, and an oversell replaces it. Both calls read "1 left" (perhaps uncommitted), both pass the check, both update, and nobody gets an error. Use `UPDLOCK` on the read, or better, one atomic `UPDATE ... WHERE OnHand - Reserved >= @q` with a row-count check.

</details>

### Blocking vs deadlock

**The everyday analogy:** a single-lane bridge. Blocking is the queue: it moves once the car on the bridge crosses. A deadlock is two cars nose to nose mid-bridge. The lock monitor is the officer who walks out every few seconds and makes the easiest car reverse to the start. Where the analogy breaks: the reversing car keeps its passengers; a victim loses all its transaction's work.

**Blocking** is a queue: session B waits for a lock session A holds, and when A commits, B proceeds. It's normal and usually brief. It becomes a problem when the head of the queue is slow (a long transaction, a user who left a transaction open, a big batch), because everything behind it waits too. That's a **blocking chain**, and 00:40 on Black Friday was one.

A **deadlock** is a cycle: A waits for B, and B waits for A, possibly through more sessions. Nobody can proceed, ever. SQL Server's **lock monitor** thread looks for cycles every 5 seconds by default, and more often when it has recently found some. When it finds one it picks a **victim**: the session with the lowest `DEADLOCK_PRIORITY`, and among equals, the one cheapest to roll back (the least log used). The victim gets error **1205**, its transaction is rolled back, and the others continue.

| | Blocking | Deadlock |
|---|---|---|
| Shape | A queue | A cycle |
| Resolves itself? | Yes, when the head commits | No; the engine must kill one |
| Symptom | Latency, timeouts, `LCK_M_*` waits | Error 1205 |
| First tool | Blocking chain query on `sys.dm_exec_requests` | Deadlock graph from Extended Events |
| Usual fix | Shorter transactions at the head | Consistent order, right index, right isolation |

```mermaid
flowchart LR
  subgraph CHAIN["Blocking: a queue that drains"]
    H["Expiry job<br/>head blocker"] --> W1["Checkout 1<br/>waiting"]
    W1 --> W2["Checkout 2<br/>waiting"]
    W2 --> W3["898 more<br/>waiting"]
  end
  subgraph CYCLE["Deadlock: a cycle that never drains"]
    A["Checkout<br/>holds 77120"] -->|"wants 77121"| B["Reservation<br/>holds 77121"]
    B -->|"wants 77120"| A
  end
```

*A chain has a head: fix it and the queue drains. A cycle has no head, so the engine breaks it by force.*

**Worked example: Black Friday had both.**

| | Deadlocks, from 00:03 | Blocking chain, 00:40 to 01:05 |
|---|---|---|
| Sessions involved | 2, sometimes 3 | 900 behind one head |
| How long each lasted | Up to about 5 seconds | 40 seconds per job run, every minute |
| What shoppers saw | Errors on 4% of checkouts | p95 at 12 seconds |
| What the engine did | Killed a victim | Nothing: blocking is legal, so it never rescues you |

> **Boundary check:** the engine only sees cycles inside its own lock manager. A cycle through your app (a thread waiting on a second connection, a `SemaphoreSlim`, a lock on another server) never gets 1205; it hangs until a timeout. And `LOCK_TIMEOUT` defaults to -1, wait forever.

**Edge cases and exceptions:**

- **Your app can block itself.** A transaction on one connection, then a read of the same row through a second `DbContext`, waits on itself until SqlClient's 30-second command timeout. Share the connection or transaction.
- **`SET LOCK_TIMEOUT 3000`** turns a long wait into error **1222**, good for jobs that should yield to checkout. It fails the statement, not the transaction, so handle it.
- **Not every deadlock is about locks.** Worker threads, memory grants and parallel exchanges can form cycles too; `exchangeEvent` resources point to the parallelism class.

> **Mini-challenge:** two chains on two nights. Head one is `running`, one open transaction, the expiry job's `UPDATE`. Head two is `sleeping`, one open transaction, last statement a one-row admin-tool `UPDATE` 25 minutes ago. Which do you kill?

<details><summary>Answer</summary>

Head two: an app that opened a transaction and walked away will never finish (it's the "went to lunch" war story); fix the tool. Head one is doing real work, and the job would rebuild the chain a minute later. Pause it, as Rukmini did, then batch it.

</details>

### Lock escalation

**The everyday analogy:** a wedding planner booking rooms one by one for 300 guests, until the hotel says, "Just take the whole hotel." One contract instead of 300, and a stranger is turned away although 50 rooms are empty. Where the analogy breaks: the planner could refuse. SQL Server escalates unasked, failing only if someone holds a conflicting table lock.

Every lock costs memory in the lock manager (on the order of a hundred bytes; check the current docs for your version). A statement that updates 10 million rows would hold 10 million locks. To protect memory, SQL Server **escalates**:

```mermaid
stateDiagram-v2
  [*] --> RowLocks: statement starts taking row or key locks
  RowLocks --> Check: about 5,000 locks on one object from one statement
  RowLocks --> Check: lock memory pressure
  Check --> TableLock: no conflicting lock on the table
  Check --> Retry: another session holds a conflicting lock
  Retry --> RowLocks: keep going, try again after more locks
  TableLock --> [*]: one S or X lock on the table until the transaction ends
  RowLocks --> [*]: statement ends below the threshold
```

*Escalation goes straight from rows to the table, or to the partition with `LOCK_ESCALATION = AUTO`. It never escalates to pages.*

What to remember:

- The threshold is about **5,000 locks on a single object** acquired by **one statement**. If escalation fails because someone else holds a conflicting lock, the engine tries again after more locks have been taken.
- Escalation targets the **table** by default. On a partitioned table with `LOCK_ESCALATION = AUTO`, it targets the **partition**. `LOCK_ESCALATION = DISABLE` prevents it in most cases, at the cost of lock memory.
- An escalated **X** lock blocks every other session that needs the table, including readers under locking READ COMMITTED. Under RCSI, readers still read versions, so only writers queue.
- **Batching** is the reliable fix: process 2,000 to 4,000 rows per statement in short transactions, and the threshold is never reached.
- With **optimized locking**, row and page locks are released as each row is modified (at READ COMMITTED and RCSI), so a 6,200-row update no longer piles up 6,200 held locks and escalation becomes much rarer. Under REPEATABLE READ and SERIALIZABLE locks are held as before, which is why ShopScale's job still escalated.

**Worked example: the expiry job, three ways** (lock counts illustrative):

| Version | Locks at peak | Escalates? | Checkout feels |
|---|---|---|---|
| Black Friday: one statement, SERIALIZABLE | 5,000+ key and range locks, then a table X | Yes | Waits up to 40 seconds |
| One statement, explicit READ COMMITTED | Short row locks plus one TID lock | Very unlikely | Millisecond waits on shared rows |
| Batches of 2,000 (script 7) | At most about 2,000 rows per transaction | No | Short waits; 200 ms gaps let it through |

6,200 is only 24% over the threshold: jobs don't degrade gracefully, they fall off a cliff.

> **Boundary check:** the count is per **statement**, per **object**. Five 4,000-lock statements in one transaction never hit it (only lock memory pressure could escalate them). And batching only helps if each batch **commits**.

**Edge cases and exceptions:**

- **Failed escalation retries** as more locks pile up (the docs describe roughly every 1,250 further locks; check them for your version), so one statement can hold far more than 5,000 locks before it succeeds.
- **`LOCK_ESCALATION = AUTO` can add deadlocks**: two statements each escalate on a different partition, then want each other's. Test before using it on a hot table.

### Isolation levels and the anomalies they allow

**In plain English:** an isolation level decides how much of other people's unfinished work you may notice. Stricter means more waiting; looser means stranger results.

**The everyday analogy:** a station departure board. Dirty read: a platform number typed, then deleted. Non-repeatable read: look down at your ticket, look up, the platform's changed. Phantom: a new 09:14 appears between glances. Lost update: two controllers change the 09:14's platform and the second silently wins. Write skew: two controllers each cancel one of the two last trains, each because "the other is still running". Where the analogy breaks: at a station you'd see it happen. In a database both transactions commit and nobody gets an error.

An isolation level is a contract about which anomalies you accept:

- **Dirty read:** you read a change that's later rolled back.
- **Non-repeatable read:** you read a row twice in one transaction and get different values.
- **Phantom:** you run the same range query twice and get a new row the second time.
- **Lost update:** two transactions read the same value, both write, and one write silently overwrites the other.
- **Write skew:** two transactions read overlapping data, each makes a decision that's valid alone, and together they break a rule (two doctors both go off call because each saw the other was on call).

| Level | How it's implemented in SQL Server | Dirty | Non-repeatable | Phantom | Lost update | Write skew |
|---|---|---|---|---|---|---|
| READ UNCOMMITTED / `NOLOCK` | No S locks on reads | Possible | Possible | Possible | Possible | Possible |
| READ COMMITTED (locking) | S locks released after each row | No | Possible | Possible | Possible | Possible |
| **RCSI** (Azure SQL Database default) | Statement-level snapshot from row versions | No | Possible | Possible | Possible | Possible |
| REPEATABLE READ | S locks held to the end | No | No | Possible | No (deadlocks instead) | Possible |
| **SNAPSHOT** | Transaction-level snapshot; update conflict error 3960 | No | No | No | No (error 3960 instead) | Possible |
| SERIALIZABLE | S locks plus key-range locks held to the end | No | No | No | No | No |

`NOLOCK` deserves a special warning: it can return rows twice or skip them entirely during page splits, not just uncommitted data. With RCSI available, there's almost never a reason to use it.

```mermaid
quadrantChart
  title SQL Server isolation levels, protection vs concurrency
  x-axis Low concurrency --> High concurrency
  y-axis Weak protection --> Strong protection
  quadrant-1 Strong and concurrent
  quadrant-2 Strong but blocking
  quadrant-3 Weak and blocking
  quadrant-4 Fast but risky
  SERIALIZABLE: [0.12, 0.95]
  REPEATABLE READ: [0.25, 0.65]
  SNAPSHOT: [0.72, 0.8]
  RCSI: [0.85, 0.5]
  READ COMMITTED locking: [0.4, 0.42]
  NOLOCK: [0.92, 0.08]
```

*Row versioning moves SNAPSHOT and RCSI to the right: you get concurrency by paying in version storage instead of waiting.*

> **Watch out!** RCSI doesn't prevent **lost updates**. Two checkouts that both read "stock = 1" and both write "stock = 0" each succeed. The fix isn't a stronger isolation level for everything; it's doing the check and the change in **one statement** (`UPDATE ... SET Reserved = Reserved + @q WHERE Sku = @sku AND OnHand - Reserved >= @q`) and checking the row count. The System Design track shows that pattern in [Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql).

#### Worked example: write skew on the doorbuster limit

The console deal allowed **two per shopper**. The first check (shape only; the real `dbo.Orders` has more columns than the diagram shows):

```sql
-- One transaction, at READ COMMITTED (RCSI)
SELECT @already = COALESCE(SUM(l.Quantity), 0)
FROM   dbo.Orders AS o
JOIN   dbo.OrderLines AS l ON l.OrderSeq = o.OrderSeq
WHERE  o.CustomerId = @CustomerId AND l.Sku = 77120;

IF @already + @Quantity <= 2
    INSERT dbo.OrderLines (OrderSeq, Sku, Quantity)
    VALUES (@OrderSeq, 77120, @Quantity);
```

A shopper who owns one console taps "Pay" on phone and laptop at once. Each transaction reads "1" (neither sees the other's uncommitted insert), each inserts a line, and both commit, because they wrote **different** rows. Three consoles. RCSI and SNAPSHOT both let it through: they check whether what you *wrote* changed, never what you *read*.

The cure is to **materialise the conflict**: keep a per-shopper, per-SKU counter row and enforce the limit with one atomic `UPDATE ... WHERE Bought + @q <= 2`. Now both write the same row, so the second waits and re-checks. `UPDLOCK, HOLDLOCK` on the read also works, at the price of key-range locks.

> **Boundary check:** isolation levels govern transactions **inside one database**. They say nothing about replicas, other databases, or the minutes between "the shopper saw the price" and "clicked Pay". That gap needs a version check on write (`rowversion` or an ETag).

**Edge cases and exceptions:**

- **Pooled sessions can carry a level over.** On some client and server versions a `SET TRANSACTION ISOLATION LEVEL` survives into the next user of the connection. Set it explicitly per transaction (check the current docs for your driver).
- **SERIALIZABLE needs an index.** Without one on the predicate, key-range locking falls back to locking far more, often the whole table.

> **Mini-challenge:** Vasant switches the doorbuster check to SNAPSHOT, "because it's stronger". Three consoles still possible?

<details><summary>Answer</summary>

Yes. SNAPSHOT raises 3960 only when two transactions **update the same row**. These insert different rows, so both commit. Only materialising the conflict, `UPDLOCK, HOLDLOCK`, or SERIALIZABLE stops it.

</details>

### RCSI and snapshot isolation: reading old versions

**In plain English:** with versioning on, the database keeps the previous copy of each changed row for a while, so readers never wait for writers and writers never wait for readers.

**The everyday analogy:** a newspaper. While the night desk rewrites tomorrow's front page, you're handed today's printed edition. RCSI gives you a fresh edition per question; SNAPSHOT gives you one edition for your whole visit. Where the analogy breaks: old editions can only be binned once nobody is reading them, so one reader who never leaves keeps them all.

When RCSI or SNAPSHOT is enabled, every update or delete first **copies the old row** into a version store and stamps the current row with a pointer to that copy and the ID of the transaction that changed it. In SQL Server that stamp adds **14 bytes** per row the first time the row is versioned. Readers walk the chain until they find the newest version committed before their snapshot started.

```mermaid
flowchart LR
  Cur["Current row Sku 77120<br/>Reserved 1,840<br/>written by tx 9007"] --> V1["Version<br/>Reserved 1,838<br/>tx 9002"]
  V1 --> V2["Version<br/>Reserved 1,835<br/>tx 8990"]
  V2 --> V3["Version<br/>Reserved 1,831<br/>tx 8971"]
  subgraph store["Version store"]
    V1
    V2
    V3
  end
  Rdr["Reader with snapshot<br/>taken before tx 9002"] -.-> V2
  Clean["Cleanup<br/>removes versions no snapshot needs"] -.-> V3
```

*Readers never wait for tx 9007. They read the newest version that was committed when their snapshot began.*

Where the version store lives:

- **SQL Server without ADR:** in **tempdb**. A long-running snapshot transaction or a forgotten open transaction prevents cleanup, so tempdb grows. On a busy server that's how tempdb fills a disk.
- **With ADR** (always on in Azure SQL Database, optional in SQL Server 2019 and later): in the **persistent version store (PVS)** in the user database. That's what makes ADR's instant rollback possible, and it means version growth shows up in the database's own space and log. A long transaction still stops cleanup. Check the current docs for the exact PVS behaviour on your tier and version.

RCSI vs SNAPSHOT:

| | RCSI | SNAPSHOT |
|---|---|---|
| Turned on by | `READ_COMMITTED_SNAPSHOT ON` (changes the default READ COMMITTED) | `ALLOW_SNAPSHOT_ISOLATION ON`, then each session opts in with `SET TRANSACTION ISOLATION LEVEL SNAPSHOT` |
| Snapshot taken | At the start of **each statement** | At the **first data access** of the transaction |
| Code changes | None | Every transaction that wants it |
| Update conflicts | Writers block writers as usual | Error **3960** if a row you update was changed by someone else since your snapshot. The app must retry |
| Typical use | The default for OLTP; readers stop blocking writers | Reports or multi-statement reads that need one consistent view |

```mermaid
sequenceDiagram
  participant W as Checkout writer
  participant Row as Inventory row 77120
  participant VS as Version store
  participant R as Report under RCSI
  W->>Row: UPDATE Reserved from 1,838 to 1,840
  Row->>VS: copy old version, Reserved 1,838
  R->>Row: SELECT Reserved
  Row-->>R: changed by an uncommitted transaction
  R->>VS: follow the version pointer
  VS-->>R: Reserved 1,838, the last committed value
  W->>Row: COMMIT
  R->>Row: next statement, new snapshot
  Row-->>R: Reserved 1,840
```

*Under RCSI the report never waits. On the on-premises copy, under locking READ COMMITTED, the same read would have waited for the writer, and long reads would have blocked the writer in turn.*

The on-premises problem had the same root. The reports took S locks; the feed's writes needed X; with RCSI on, the reports would have read versions instead. Turning RCSI on there is a one-line change, but it needs a moment with no other connections, enough tempdb for the version store, and a check for code that relies on readers blocking (rare, but real: "read then insert if absent" logic that worked by accident). Gangadhar scheduled it for the next maintenance window.

**Worked example: one long report.** Finance's month-end reconciliation is a 20-minute transaction of 12 queries. Under SNAPSHOT all 12 see minute 0 and the totals agree; under RCSI each sees a later moment and they drift. The feed never waits, but SNAPSHOT keeps every changed row's old copy for 20 minutes. Then the report writes: at minute 15 it marks orders reconciled, one of which the feed changed at minute 7. Error **3960**; 15 minutes of work roll back. The rule: **SNAPSHOT for long reads, RCSI plus atomic statements for writes, never one long transaction doing both.**

> **Boundary check:** versioning removes reader-writer blocking, not writer-writer blocking: two checkouts on SKU 77120 still queue. And an RCSI read is the last *committed* value, which may be stale a millisecond later. Act on it and you have a lost update; the cure is an atomic statement.

**Edge cases and exceptions:**

- **One idle transaction pins the version store**: instance-wide in tempdb, database-wide in the PVS. Alert on the oldest transaction's age (script 6).
- **"Read, then insert if absent" can break.** It used to work because the second reader waited; now both read "absent". A unique constraint turns the duplicate into a clean error.

### Optimized locking: TID locking and lock after qualification

**In plain English:** a writer keeps one lock on its own transaction instead of one per changed row, and stamps each row with its transaction ID. Before locking anything, the engine checks which rows really match the `WHERE`.

**The everyday analogy:** a restaurant. Instead of a "Reserved" card on each of a party's twelve tables, the party wears one wristband, and its tables are chalked with the number. Lock after qualification is the host checking the booking list *before* walking the floor. Where the analogy breaks: two parties wanting the same table still queue, and two each holding the other's table are still stuck.

**Optimized locking** is a newer locking design in the database engine. It's **always on in Azure SQL Database**, and it's a SQL Server 2025 feature (where you enable it per database, and it needs ADR; check the current docs for the exact steps and for Managed Instance). It has two parts.

**1. Transaction ID (TID) locking.** With ADR, every row version already carries the ID of the transaction that last changed it. Optimized locking uses that:

- A writer still takes a row or page lock while it modifies each row, but **releases it straight after the row is changed**, instead of holding it until commit.
- The only lock the writer holds until commit is **one exclusive lock on its own TID**.
- Another writer that wants the same row sees the row's TID, and waits on that TID lock instead of a row lock.

The result: a transaction that modifies 6,200 rows holds roughly one long-lived lock instead of 6,200. Lock memory falls, and escalation becomes rare.

**2. Lock after qualification (LAQ).** Without it, an `UPDATE ... WHERE` takes a U lock on every row it *examines*, then converts it to X on the rows that *qualify*. With LAQ (which needs RCSI), the engine evaluates the `WHERE` clause against the **latest committed version** without taking locks, and only locks the rows that qualify. If a row changed in the meantime, it re-checks it. Fewer rows locked means fewer collisions between writers scanning the same range.

```mermaid
sequenceDiagram
  participant C1 as Checkout tx 9007
  participant E as Engine with optimized locking
  participant C2 as Checkout tx 9010
  C1->>E: UPDATE Inventory WHERE Sku 77120 AND stock available
  E->>E: LAQ evaluates predicate on committed version, no U locks
  E->>E: row qualifies, short X row lock, modify, release row lock
  E-->>C1: 1 row, tx 9007 holds only its TID lock
  C2->>E: UPDATE Inventory WHERE Sku 77121
  E-->>C2: different row, no wait, 1 row
  C2->>E: UPDATE Inventory WHERE Sku 77120
  E->>E: row stamped with tx 9007, still open
  E-->>C2: wait on TID lock of tx 9007
  C1->>E: COMMIT, release TID lock
  E->>E: re-evaluate predicate for tx 9010 on new committed value
  E-->>C2: 1 row if stock still available
```

*Two writers on the same row still serialise, as they must. What's gone is the pile of row locks each one used to hold while doing other work.*

**Worked example: what LAQ saves.** Say the expiry `UPDATE dbo.InventoryReservations SET Released = 1 WHERE ExpiresAt < SYSUTCDATETIME() AND Released = 0` examines 50,000 rows to find 6,200 (illustrative):

| | Without optimized locking | With TID and LAQ |
|---|---|---|
| U locks during the search | Up to 50,000, one at a time | None |
| Can it wait on a row it won't change? | Yes, if a checkout holds X there | No: it reads the committed version |
| Locks held until commit | 6,200 X | 1 TID lock |

The middle row is the subtle win: without LAQ, a writer can be blocked by rows it never meant to change.

What optimized locking does **not** do:

- **It doesn't stop deadlocks.** If tx A changed row 1 and wants row 2, and tx B changed row 2 and wants row 1, they wait on each other's TID locks. That's still a cycle, and still error 1205. ShopScale's opposite-order deadlocks happened with optimized locking on.
- **It doesn't apply its benefits to REPEATABLE READ or SERIALIZABLE.** Those levels require locks to be held until commit, so the reservation service's `TransactionScope` turned the feature off for exactly the transactions that needed it most. LAQ is also skipped in some cases, such as certain locking hints; check the current docs for the list.
- **It doesn't change Sch-M.** DDL still needs schema locks.
- **It doesn't remove lost updates** in "read, decide, write" code. Atomic statements or optimistic checks still do that.

> **Interview tip:** when asked "does optimized locking fix deadlocks?", say: "It reduces blocking and lock memory, and LAQ removes many U-lock collisions, so some deadlocks disappear. But two transactions that change the same rows in opposite order still wait on each other's TID locks. Access order is still my job." Then mention that it needs ADR and, for LAQ, RCSI.

> **Boundary check:** optimized locking changes **how long** and **how many** locks are held, never **which** transactions conflict. Whether a transaction benefits depends on its isolation level and hints.

**Edge cases and exceptions:**

- **Graphs look different.** A waiter may wait on a transaction resource, not a `KEY`; find the row from the statement and parameters. Home-made parsers that read only `keylock` miss these (check the current docs for the XML).
- **One `HOLDLOCK` hint** makes that table access SERIALIZABLE: locks held to commit, LAQ possibly skipped, and the conversion-deadlock recipe back.

### Reading a deadlock graph

**In plain English:** when the engine breaks a deadlock it records who held what, who wanted what, and whom it killed. That record is the cycle you need to fix.

**The everyday analogy:** a traffic officer's sketch after a junction collision. One sketch explains one crash; a month of sketches all showing the same right turn tells you what to redesign. Where the analogy breaks: the graph shows each process's *last* statement, not the one that took its first lock, so you reconstruct the run-up yourself.

A **deadlock graph** is an XML report the engine writes every time it kills a victim. Where you find it:

- **SQL Server and Managed Instance:** the built-in **`system_health`** Extended Events session captures `xml_deadlock_report` events in its ring buffer and `.xel` files. No setup needed, but it rolls over, so on a busy server old deadlocks disappear.
- **Azure SQL Database:** create a **database-scoped Extended Events session** with the `sqlserver.database_xml_deadlock_report` event, written to a ring buffer or an event file in Azure Storage. You can also send the **Deadlocks** diagnostic category to Log Analytics.

Here's one of ShopScale's Black Friday deadlocks, trimmed. Gangadhar reproduced it the next morning on a test copy with optimized locking switched off, because the graph reads more clearly that way. In production on Azure SQL Database, at least one side of the same cycle shows up as a wait on a transaction ID lock rather than a `KEY` lock (check the current docs for the exact XML). The reading method doesn't change.

```xml
<deadlock>
  <victim-list>
    <victimProcess id="process2a1" />
  </victim-list>
  <process-list>
    <process id="process2a1" spid="187" isolationlevel="read committed (2)"
             waitresource="KEY: 6:72057594045071360 (5c1d0b3e8a71)" lockMode="U"
             transactionname="user_transaction" logused="1840" waittime="1203">
      <executionStack>
        <frame procname="unknown" line="1">UPDATE [dbo].[Inventory] SET [Reserved] = [Reserved] + @p0 WHERE [Sku] = @p1 AND ...</frame>
      </executionStack>
      <inputbuf>(@p0 int,@p1 int) UPDATE [dbo].[Inventory] ... -- checkout, Sku 77121</inputbuf>
    </process>
    <process id="process3f7" spid="212" isolationlevel="serializable (4)"
             waitresource="KEY: 6:72057594045071360 (9a4e2f60c3d8)" lockMode="U"
             transactionname="user_transaction" logused="5320" waittime="1190">
      <executionStack>
        <frame procname="unknown" line="1">UPDATE [dbo].[Inventory] SET [Reserved] = [Reserved] + @q WHERE [Sku] = @s</frame>
      </executionStack>
      <inputbuf>(@q int,@s int) UPDATE [dbo].[Inventory] ... -- reservation, Sku 77120</inputbuf>
    </process>
  </process-list>
  <resource-list>
    <keylock hobtid="72057594045071360" dbid="6" objectname="shopscale.dbo.Inventory"
             indexname="PK_Inventory" mode="X">
      <owner-list><owner id="process3f7" mode="X" /></owner-list>
      <waiter-list><waiter id="process2a1" mode="U" requestType="wait" /></waiter-list>
    </keylock>
    <keylock hobtid="72057594045071360" dbid="6" objectname="shopscale.dbo.Inventory"
             indexname="PK_Inventory" mode="X">
      <owner-list><owner id="process2a1" mode="X" /></owner-list>
      <waiter-list><waiter id="process3f7" mode="U" requestType="wait" /></waiter-list>
    </keylock>
  </resource-list>
</deadlock>
```

Read it in this order:

1. **Victim list.** Who was killed (`process2a1`, the checkout). Note the `logused`: the victim used less log, so it was cheaper to roll back.
2. **Resource list.** This is the cycle. Each resource says who **owns** it and in what mode, and who is **waiting** for it and in what mode. Here: `process3f7` owns X on one key and waits for U on another; `process2a1` owns X on that other key and waits for U on the first. Two keys in `PK_Inventory`, held in opposite order.
3. **Process list.** For each process: the **isolation level** (one is `serializable (4)`: the `TransactionScope` default), the `waitresource`, the `lockMode` it wanted, and the **statements** in `executionStack` and `inputbuf`. The input buffer shows the *last batch sent*, which may not be the statement that took the first lock; that one was earlier in the same transaction.
4. **Map the keys to rows.** The hash in `KEY: 6:72057594045071360 (5c1d0b3e8a71)` can be matched with `%%lockres%%` (`SELECT Sku FROM dbo.Inventory WITH (NOLOCK) WHERE %%lockres%% = '(5c1d0b3e8a71)'`), on a copy rather than production, because it scans. Here it's SKU 77121 and SKU 77120.
5. **Reconstruct the timeline.** Each process took its first lock in an earlier statement, then asked for the second. Write it as two columns, statement by statement, and the cycle becomes obvious: checkout locked 77120 first (console added first), the reservation service locked 77121 first (highest SKU first), and each then asked for the other.

**Worked example: the timeline for this graph.** The `waittime` values (1,203 ms against 1,190 ms) confirm the checkout started waiting first:

| Step | Checkout, `process2a1` | Reservation, `process3f7` (SERIALIZABLE) |
|---|---|---|
| 1 | Updates 77120 (first in cart): X on `9a4e…` | |
| 2 | | Updates 77121 (highest SKU first): X on `5c1d…` |
| 3 | Wants U on `5c1d…`: waits | |
| 4 | | Wants U on `9a4e…`: waits. **Cycle** |
| 5 | Victim (`logused` 1,840 against 5,320); error 1205 | Carries on |

The victim is chosen by priority and rollback cost, never blame: the checkout died, and the SERIALIZABLE root cause carried on.

> **Boundary check:** one graph is one cycle at one moment. It won't say how often it happens, which statement took the first lock, or who's at fault, and a ring buffer that rolled over means you're reading a sample.

**Edge cases and exceptions:**

- **Same `spid` on several processes** with `exchangeEvent` resources is a parallel query deadlocking with itself: fix the plan, not the order.
- **`SET DEADLOCK_PRIORITY LOW`** makes a session the victim regardless of cost: sensible for batch jobs, so checkout survives.

> **Try this yourself:** in a test database, open two query windows. In the first, `BEGIN TRAN; UPDATE dbo.Inventory SET Reserved += 1 WHERE Sku = 1;`. In the second, `BEGIN TRAN; UPDATE dbo.Inventory SET Reserved += 1 WHERE Sku = 2;`. Then run the update for Sku 2 in the first window, and for Sku 1 in the second. One window gets error 1205 within about 5 seconds. Find its graph in your Extended Events session and walk through the five steps.

### A systematic method for eliminating deadlocks

**The everyday analogy:** in 1854 a London doctor plotted cholera cases on a street map, found them clustered round one Soho pump, and had its handle removed. Grouping graphs by statement pair is plotting the cases. Where the analogy breaks: deadlocks usually have several pumps, and the small "Other" slice can hide one that only appears at higher load.

Deadlocks feel random. They aren't. Every deadlock belongs to a **class**, and every class has a known fix. Gangadhar's method:

```mermaid
flowchart TD
  Cap["1. Capture every graph<br/>Extended Events, retained"] --> Group["2. Group by statement pair<br/>and resource"]
  Group --> Class{"3. Classify the cycle"}
  Class -->|"same rows, opposite order"| Order["Fix access order<br/>sort keys first"]
  Class -->|"S to X conversion"| Conv["Read with UPDLOCK<br/>or one atomic UPDATE"]
  Class -->|"key-range locks"| Iso["Lower isolation<br/>drop SERIALIZABLE"]
  Class -->|"reader and writer via lookup"| Idx["Covering index<br/>or RCSI"]
  Class -->|"escalation or big batch"| Batch["Smaller batches<br/>short transactions"]
  Class -->|"parallel exchange"| Par["Index or MAXDOP<br/>for that query"]
  Order --> Retry["4. Retry 1205<br/>idempotent, with jitter"]
  Conv --> Retry
  Iso --> Retry
  Batch --> Retry
  Retry --> Watch["5. Watch the rate<br/>alert on regressions"]
```

*Fix the class with the most deadlocks first. Retry is the safety net under every fix, never the fix itself.*

The classes, with their fixes:

| Class | Signature in the graph | Fix |
|---|---|---|
| **Opposite access order** | Two processes, two resources of the same kind, each owns one and waits for the other | Touch rows in a **consistent order** everywhere (sort by key before the loop); or do the multi-row change in one set-based statement |
| **Conversion** | Both own S (or U and S) on the same resource and want X | `UPDLOCK` on the read that precedes an update, or fold the check into the `UPDATE`'s `WHERE` and check `@@ROWCOUNT` |
| **Key-range** | `RangeS-U`, `RangeI-N` modes; `serializable` isolation | Don't use SERIALIZABLE unless you need it; set `TransactionScope`'s isolation explicitly; use a unique constraint instead of "check then insert" |
| **Lookup (reader and writer)** | A `SELECT` holding S on a non-clustered key and waiting for the clustered key, and an `UPDATE` holding the clustered key and waiting for the non-clustered one | A covering index so the reader never visits the clustered index; or RCSI so the reader takes no S locks |
| **Escalation** | An `OBJECT` resource in the graph; huge `logused` | Batch the big statement; partition with `LOCK_ESCALATION = AUTO`; avoid holding locks under strict isolation |
| **Parallelism** | `exchangeEvent` resources, same `spid` on several processes | Fix the plan (usually a missing index); `MAXDOP 1` for that query via a Query Store hint |
| **Foreign keys and cascades** | Hidden statements on child tables | Index foreign key columns; avoid cascades on hot tables |

**Worked example: 1,140 graphs, three tickets** (from the pie chart's illustrative shares):

| Class | Share | About | Ticket |
|---|---|---|---|
| Opposite access order | 46% | 520 | Shared helper that sorts lines by SKU |
| Conversion under SERIALIZABLE | 31% | 350 | One atomic check-and-reserve `UPDATE` |
| Key-range on reservation inserts | 17% | 195 | Explicit `ReadCommitted` in every `TransactionScope` |
| Other | 6% | 70 | Re-read after each fix ships |

Each ticket removes a whole class, so the rate falls in visible steps. "Other" is re-read after every fix, because removing big classes changes timing and can promote a rare one.

> **Boundary check:** the goal is "rare, retried, invisible", not zero. And the retry net costs latency: a 1205 after seconds of waiting, plus backoff, can blow a 300 ms p99 alone.

**Edge cases and exceptions:**

- **Retrying the statement, not the transaction.** After 1205 everything is already rolled back; a T-SQL `CATCH` that re-runs only the failed `UPDATE` commits half a transaction.
- **Retrying at two layers.** EF Core's 3 retries under an HTTP pipeline's 3 retries is up to 16 runs per click. Pick one layer ([Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter)).

> **Mini-challenge:** week 3 brings a new class: a portal `SELECT` at `repeatable read (3)` holds S on an `IX_Inventory_MerchantId` key (which includes `Reserved`) and waits for `PK_Inventory`; a reservation `UPDATE` holds X on that `PK_Inventory` key and waits for the `IX_Inventory_MerchantId` key. Which class, and two fixes?

<details><summary>Answer</summary>

The **lookup** class: the reader goes non-clustered then clustered; the writer updates clustered then the index that includes `Reserved`. Fix one: a **covering** index for the portal query. Fix two, cheaper and broader: find why it runs at REPEATABLE READ and run it at READ COMMITTED (RCSI), so it takes no S locks.

</details>

Then, **always**, add a safe retry. Error 1205 means "nothing happened; please try again". Retrying is correct, provided the transaction is **idempotent** (running it twice can't charge twice or reserve twice) and retries are limited and spread out with jitter. EF Core's SQL Server retrying execution strategy treats 1205 as transient, but it only retries a user-started transaction if you run the whole transaction inside the strategy's delegate.

> **Aha!** Most teams try to fix deadlocks one at a time, and every fix moves the problem. The breakthrough is grouping. Of ShopScale's 1,140 Black Friday deadlocks, 94% came from three classes, so three changes removed nearly all of them.

### How ShopScale fixed Black Friday

The changes, in the order they shipped:

1. **Retry 1205 in checkout** (02:15 on the night). Three attempts with exponential backoff and jitter, the whole transaction inside EF Core's execution strategy. The checkout transaction already had an idempotency key per order, so a retry couldn't double-reserve. Shopper-visible errors dropped to almost zero, even though the deadlocks continued.
2. **Explicit isolation in the reservation service** (next day). `TransactionScope` now always gets `IsolationLevel.ReadCommitted` (which runs as RCSI in Azure SQL Database). That restored optimized locking's benefits, removed the key-range deadlocks and stopped the expiry job escalating.
3. **One atomic statement for "check and reserve"** (week 1). Instead of `SELECT` then `UPDATE`, the service runs a single `UPDATE ... WHERE OnHand - Reserved >= @qty` and checks the row count. No read lock to convert, no lost update.
4. **Consistent access order** (week 1). Both checkout and the reservation service now sort cart lines by `Sku` before reserving. A shared helper does the sorting, so a third team can't reintroduce the old order.
5. **Batched expiry** (week 1). The job releases at most 2,000 reservations per transaction, in a loop, with a short pause between batches. It never comes near the escalation threshold.
6. **RCSI on the on-premises warehouse** (next maintenance window). Finance's reports stopped blocking the order feed. Gangadhar sized tempdb for the version store first.

At the next big sale, a month later, the deadlock rate was under one an hour, and none reached a shopper.

| Measure | Black Friday night | The next sale |
|---|---|---|
| Deadlocks | About 30 a minute; 1,140 by 01:30 | Under one an hour |
| Shopper-visible deadlock errors | 4% of checkouts | None |
| Expiry job | 6,200 rows in one SERIALIZABLE statement, escalated | Batches of 2,000 at READ COMMITTED |

The retry shipped first because it was the only change safe at 02:15: one code path, an idempotency key that already existed, and no need to understand the causes yet. Every later fix removed a cause.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **RCSI** as the default for OLTP on SQL Server, as it already is in Azure SQL Database. It removes reader-writer blocking without code changes.
- **SNAPSHOT** for multi-statement reads that need one consistent view (reports, exports, reconciliations), with retry handling for error 3960 if they also write.
- **SERIALIZABLE** only for a small, short transaction that must prevent phantoms and write skew, and where you've checked that a unique constraint or an atomic statement can't do the job instead.
- **`UPDLOCK`** for the "read, then update the same row" pattern, when you can't fold the check into the update.
- **`sp_getapplock`** to serialise a whole business operation (one reconciliation run per merchant), instead of hoping row locks do it. See [An application lock inside Azure SQL](#sd-coordination/h-an-application-lock-inside-azure-sql).
- **Optimized locking**: on wherever it's available. In Azure SQL Database you don't have a choice, which is good.

### When NOT to use it

- **Don't use `NOLOCK`** to fix blocking. It returns wrong answers (missing and duplicated rows), not just uncommitted ones. Use RCSI.
- **Don't accept `TransactionScope`'s default.** Always pass `TransactionOptions` with an explicit `IsolationLevel`.
- **Don't use SERIALIZABLE "to be safe".** It multiplies deadlocks and disables optimized locking's benefits.
- **Don't disable lock escalation globally** to hide a batching problem. You trade blocking for lock memory pressure.
- **Don't treat retries as the fix.** They hide deadlocks; they don't remove the wasted work or the latency.
- **Don't hold a transaction open across a network call** (a payment provider, a message broker, a user). Every lock it holds waits for the slowest dependency. Use the outbox pattern ([Transactional outbox](#messaging-outbox)) to separate the database commit from the message.

### Hard boundaries and costs

- **Row versioning costs space and IO.** Every versioned row carries 14 extra bytes, and updates write a copy to the version store (tempdb, or the PVS under ADR). Long-running transactions prevent cleanup, so one forgotten open transaction can fill tempdb or grow the PVS.
- **RCSI doesn't prevent lost updates or write skew.** Only atomic statements, optimistic checks, SERIALIZABLE or application locks do.
- **SNAPSHOT moves conflicts to error 3960.** The application must catch it and retry; nothing waits, but work is thrown away.
- **Escalation happens at about 5,000 locks per object per statement**, to the table (or partition with `AUTO`), never to pages.
- **The lock monitor checks about every 5 seconds** by default, so a deadlock can make a request wait several seconds before it fails.
- **Optimized locking needs ADR, and LAQ needs RCSI.** Its benefits don't apply under REPEATABLE READ or SERIALIZABLE.
- **Sch-M blocks everyone**, including RCSI readers. Online schema changes are [Chapter 9](#db-schema-migrations)'s subject.
- **Distributed transactions across databases or services** hold locks for the slowest participant. Prefer sagas; see [Transactions: from ACID to sagas](#services-resilience/h-transactions-from-acid-to-sagas).

> **Mini-challenge:** pick the tool. (a) Finance's 12-query month-end export must total exactly without blocking the feed. (b) One reconciliation run per merchant at a time, across several tables. (c) Reserve stock without overselling. (d) A Cosmos DB cart edited from two devices must never lose an item.

<details><summary>Answer</summary>

(a) Read-only **SNAPSHOT**. (b) **`sp_getapplock`** on the merchant ID, which serialises the business operation. (c) One **atomic `UPDATE`** with a row-count check. (d) An **ETag with `If-Match`**, re-applying the change on 412.

</details>

## Cross-engine comparison

**In plain English:** all three engines let many people change the same data at once, but bill it differently: SQL Server mostly makes you wait, PostgreSQL keeps old copies, and Cosmos DB makes you notice the clash and retry.

**The everyday analogy:** three box offices on a sold-out night. One holds your seat while you decide (locks). One hands you a seating plan from a moment ago and checks at the till (versions). One has no queue, and the till rejects your ticket if the seat sold since you picked it up (optimistic concurrency).

| Concern | Azure SQL / SQL Server | PostgreSQL | Cosmos DB for NoSQL |
|---|---|---|---|
| **Default isolation** | READ COMMITTED; implemented as **RCSI** in Azure SQL Database, with locks in SQL Server unless RCSI is turned on | READ COMMITTED, always with MVCC snapshots per statement | Per-item atomic writes; read guarantees set by the **consistency level** (Session by default) |
| **Do readers block writers?** | Not under RCSI or SNAPSHOT; yes under locking READ COMMITTED and stricter | Never | Never |
| **Where old versions live** | tempdb version store, or the persistent version store with ADR | In the table itself, as dead tuples until vacuum | Not exposed; the change feed can show versions |
| **Row lock storage** | Lock manager in memory; TID lock with optimized locking | In the row header (`xmax`), so no lock memory per row | No locks across requests |
| **Lock escalation** | Yes, about 5,000 locks per object per statement | **No** | Not applicable |
| **Snapshot isolation** | SNAPSHOT; conflict error 3960 | REPEATABLE READ is snapshot isolation; conflict error 40001 | Not applicable across documents |
| **True serializable** | Key-range locking (pessimistic) | **Serializable snapshot isolation** (optimistic, aborts with 40001) | Transactional batch or stored procedure within **one logical partition** |
| **Deadlock detection** | Lock monitor, about every 5 seconds; error 1205 | After `deadlock_timeout` (1 second by default); error 40P01 | No deadlocks; conflicts return **412 Precondition Failed** |
| **Lost-update protection** | Atomic `UPDATE`, `UPDLOCK`, `rowversion` checks | Atomic `UPDATE`, `SELECT ... FOR UPDATE`, version columns | **ETag** with `If-Match`, or a conditional patch |

### PostgreSQL: versions in the table, locks in the row

**In plain English:** PostgreSQL never overwrites a row in place; an update writes a new copy. Row locks live in the row itself, so there's nothing to escalate.

**The everyday analogy:** a whiteboard nobody rubs out. You write the new figure underneath with the time, and a sticky note says "Kamala is changing this". Where the analogy breaks: someone must wipe the board (VACUUM), and one reader standing there for eleven days stops all wiping: [Chapter 5](#db-postgres-mvcc)'s crisis.

PostgreSQL's MVCC keeps every row version **in the table**: an update writes a new tuple and marks the old one with the updating transaction's ID in `xmax`. A reader's snapshot decides which tuple it can see. That's why readers and writers never block each other, and also why long transactions cause bloat instead of a full version store, which is [Chapter 5](#db-postgres-mvcc/h-mvcc-every-row-is-a-stack-of-dated-photographs)'s story.

Row locks work the same way: a `SELECT ... FOR UPDATE` writes the locker's transaction ID into the row's header. There's no per-row entry in a shared lock table, so **there's no lock escalation** and no 5,000-lock threshold. The cost is that taking a row lock dirties the page (it's a write). Waiting for a row lock means waiting on the holder's **transaction ID**, which is the same idea as SQL Server's optimized locking, many years earlier.

PostgreSQL's row lock modes are finer than SQL Server's:

| Mode | Taken by | Blocks |
|---|---|---|
| `FOR KEY SHARE` | Foreign key checks | Only deletes and key changes |
| `FOR SHARE` | Explicit | Any update |
| `FOR NO KEY UPDATE` | Plain `UPDATE` that doesn't change a key | Other updates, not foreign key checks |
| `FOR UPDATE` | Explicit, `DELETE`, key-changing `UPDATE` | Everything except plain reads |

`SKIP LOCKED` and `NOWAIT` change what a locker does when a row is taken: skip it, or fail at once. `SKIP LOCKED` is the standard way to build a work queue in PostgreSQL, and it's how **Kamala Sundaram** would build ShopScale's expiry job on the ledger side: each worker grabs a batch of unlocked expired rows and never waits for another worker.

**Worked example.** Suppose three such workers face 5,000 expired holds (illustrative). Worker 1 locks holds 1 to 2,000; worker 2 skips those and locks 2,001 to 4,000; worker 3 takes the rest. Nobody waits. Without `SKIP LOCKED`, workers 2 and 3 would queue behind worker 1, then find its rows no longer match: three workers doing one worker's job.

Isolation is also different:

- **READ COMMITTED** takes a new snapshot per statement. If an `UPDATE` finds a row being changed by another transaction, it waits, then re-checks the `WHERE` clause against the new version: very like LAQ.
- **REPEATABLE READ** is snapshot isolation for the whole transaction. A write to a row changed since the snapshot fails with **40001** (serialization failure). The application must retry.
- **SERIALIZABLE** is **serializable snapshot isolation (SSI)**: it runs like REPEATABLE READ, tracks read and write dependencies with predicate locks (`SIRead`) that never block anyone, and aborts one transaction with **40001** if it detects a pattern that could produce write skew. It's optimistic serializable, where SQL Server's is pessimistic.

Deadlocks still happen in PostgreSQL, for the same reasons (opposite order is the usual one). A waiting session checks for a cycle after `deadlock_timeout`, 1 second by default, and the victim gets **40P01**. The server log has the details; set `log_lock_waits = on` to also log waits longer than `deadlock_timeout`.

> **Boundary check:** no escalation doesn't mean free locks. A row lock writes to the page, so `FOR UPDATE` over a million rows is a million-row write. Shared row locks held by several transactions need a **multixact**, which has its own wraparound horizon (check the current docs). And under SERIALIZABLE, 40001 is a normal outcome your code must retry.

**Edge cases and exceptions:**

- **`SKIP LOCKED` is for queues, never for reads**: locked rows simply vanish from a report or a balance check.
- **Two clocks**: `lock_timeout` (SQLSTATE `55P03`) covers lock waits only; `statement_timeout` covers the whole statement. Add `idle_in_transaction_session_timeout` for forgotten transactions.

### Cosmos DB: optimistic concurrency with ETags

**In plain English:** nobody waits. Every item has a version tag, and you save "only if the tag is still the one I read"; otherwise you re-read and try again.

**The everyday analogy:** a wiki that says "someone edited this page since you opened it". Where the analogy breaks: the wiki always checks. Cosmos DB checks only if you send `If-Match`; without it, the last writer silently wins.

Cosmos DB never holds a lock across requests. Every item has a system property **`_etag`**, which changes on every write. To update safely, you send the ETag you read with an **`If-Match`** condition. If someone else wrote the item in between, the write fails with **412 Precondition Failed**, and you re-read and retry.

```mermaid
sequenceDiagram
  participant A as Cart service A
  participant C as Cosmos DB carts container
  participant B as Cart service B
  A->>C: read cart u-81, ETag e1
  B->>C: read cart u-81, ETag e1
  A->>C: replace with If-Match e1
  C-->>A: 200 OK, new ETag e2
  B->>C: replace with If-Match e1
  C-->>B: 412 Precondition Failed
  B->>C: re-read cart u-81, ETag e2
  B->>C: merge change, replace with If-Match e2
  C-->>B: 200 OK, new ETag e3
```

*Nobody waits and nobody deadlocks. The cost moves to retries, which are cheap when conflicts are rare.*

**Worked example.** Say A added a controller and B a headset. In the diagram, B's retry re-reads cart `u-81` and re-applies *its own change*, the headset, to A's newer version. Had B sent no `If-Match`, its write would have replaced A's and the controller would have vanished: exactly the bug behind Jyoti's goal of carts that never lose an item.

> **Boundary check:** an ETag guards **one item**, not a second item you read to decide (write skew again). On one very hot item, such as a doorbuster stock document, optimistic concurrency becomes a 412 storm; switch to a conditional patch or split the counter rather than retrying harder.

**Edge cases and exceptions:**

- **A 412 means "conflict" for an ETag, but "filter failed" for a conditional patch**, which for stock means sold out. Retrying that is a self-made outage.
- **Retry the intent, not the document.** Re-sending your stale document with the new ETag is the lost update with extra steps.

For multi-item changes, a **transactional batch** or a **stored procedure** gives ACID semantics, with snapshot isolation, but only for items in **one logical partition** (with operation and size limits; check the current docs). That's a strong reason to choose a partition key that keeps items you change together in one partition, which [Chapter 7](#db-cosmos-partitioning) and [Chapter 8](#db-cosmos-modeling) cover. For counters such as stock, a **conditional patch** with a filter predicate (`FROM c WHERE c.available >= 2`) does the check and the decrement in one atomic request, the same idea as the atomic `UPDATE` in SQL.

> 🔗 **Deep dive:** ETags as a general pattern, including the lost-update problem they solve, are explained in [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) and [Optimistic concurrency with Cosmos DB ETags](#sd-coordination/h-optimistic-concurrency-with-cosmos-db-etags). Consistency levels, which are about replicas rather than concurrent writers, are in [Chapter 8](#db-cosmos-modeling).

The three engines make one trade-off differently. **SQL Server** waits (locks) by default and lets you buy concurrency with versions. **PostgreSQL** reads versions by default and locks only what it writes, with optimistic serializable on top. **Cosmos DB** never waits and makes you handle conflicts yourself. A system that uses all three, like ShopScale, needs a written rule for each about what "the last console" means.

> **Mini-challenge:** the last console, two shoppers, same instant: an atomic `UPDATE ... WHERE OnHand - Reserved >= 1` in Azure SQL and in PostgreSQL, and a conditional patch with `FROM c WHERE c.available >= 1` in Cosmos DB. What does the loser's code see?

<details><summary>Answer</summary>

Azure SQL: waits on the winner's TID lock, LAQ re-checks, **0 rows**. PostgreSQL: waits on the row lock, re-checks the new version, **`UPDATE 0`**. Cosmos DB: no wait, **412** from the failed filter. The Cosmos DB code must read that 412 as "sold out", not "retry".

</details>

## Scripts and Azure tuning

### 1. The blocking chain, head blocker first

```sql
-- Who is blocking whom, with the head of each chain
WITH r AS (
  SELECT s.session_id, r.blocking_session_id, r.wait_type, r.wait_time,
         r.wait_resource, s.open_transaction_count, s.status,
         t.text AS sql_text
  FROM sys.dm_exec_sessions AS s
  LEFT JOIN sys.dm_exec_requests AS r ON r.session_id = s.session_id
  OUTER APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
  WHERE s.is_user_process = 1
)
SELECT r.*,
       CASE WHEN r.blocking_session_id = 0
             AND EXISTS (SELECT 1 FROM r AS b WHERE b.blocking_session_id = r.session_id)
            THEN 'HEAD BLOCKER' END AS role
FROM r
WHERE r.blocking_session_id <> 0
   OR EXISTS (SELECT 1 FROM r AS b WHERE b.blocking_session_id = r.session_id)
ORDER BY role DESC, r.wait_time DESC;
```

A head blocker with `status = sleeping` and `open_transaction_count > 0` is an application that started a transaction and went away. That's the most common blocking chain of all.

### 2. What locks a session holds

```sql
SELECT tl.request_session_id,
       tl.resource_type,
       tl.request_mode,
       tl.request_status,
       OBJECT_NAME(p.object_id) AS object_name,
       COUNT(*) AS lock_count
FROM sys.dm_tran_locks AS tl
LEFT JOIN sys.partitions AS p ON p.hobt_id = tl.resource_associated_entity_id
WHERE tl.resource_database_id = DB_ID()
GROUP BY tl.request_session_id, tl.resource_type, tl.request_mode,
         tl.request_status, p.object_id
ORDER BY lock_count DESC;
```

A session with thousands of `KEY` locks on one object is about to escalate. An `OBJECT` lock in `X` mode on a hot table is an escalation that already happened.

### 3. Capture deadlocks in Azure SQL Database

```sql
-- Database-scoped session; in SQL Server, read system_health instead (script 4)
CREATE EVENT SESSION [deadlocks] ON DATABASE
ADD EVENT sqlserver.database_xml_deadlock_report
ADD TARGET package0.ring_buffer (SET max_memory = 4096)
WITH (STARTUP_STATE = ON);
GO
ALTER EVENT SESSION [deadlocks] ON DATABASE STATE = START;
GO

-- Read the graphs from the ring buffer
WITH t AS (
  SELECT CAST(st.target_data AS xml) AS x
  FROM sys.dm_xe_database_session_targets AS st
  JOIN sys.dm_xe_database_sessions AS s ON s.address = st.event_session_address
  WHERE s.name = N'deadlocks' AND st.target_name = N'ring_buffer'
)
SELECT ev.value('@timestamp', 'datetime2')                       AS utc_time,
       ev.query('data[@name="xml_report"]/value/deadlock')       AS deadlock_graph
FROM t
CROSS APPLY t.x.nodes('RingBufferTarget/event') AS e(ev)
ORDER BY utc_time DESC;
```

A ring buffer is lost on failover and holds a limited number of events. For a sale weekend, use an `event_file` target in an Azure Storage container so every graph is kept.

### 4. Deadlocks from `system_health` on SQL Server

```sql
SELECT x.ev.value('@timestamp', 'datetime2') AS utc_time,
       x.ev.query('data/value/deadlock')      AS deadlock_graph
FROM (
  SELECT CAST(event_data AS xml) AS ed
  FROM sys.fn_xe_file_target_read_file('system_health*.xel', NULL, NULL, NULL)
  WHERE object_name = 'xml_deadlock_report'
) AS f
CROSS APPLY f.ed.nodes('/event') AS x(ev)
ORDER BY utc_time DESC;
```

### 5. Group deadlocks by statement pair

```sql
-- Turn many graphs into a short list of classes (run against the captured graphs)
WITH g AS (
  SELECT ev.query('data[@name="xml_report"]/value/deadlock') AS d
  FROM (SELECT CAST(st.target_data AS xml) AS x
        FROM sys.dm_xe_database_session_targets AS st
        JOIN sys.dm_xe_database_sessions AS s ON s.address = st.event_session_address
        WHERE s.name = N'deadlocks') AS t
  CROSS APPLY t.x.nodes('RingBufferTarget/event') AS e(ev)
)
SELECT LEFT(p.value('(inputbuf)[1]', 'nvarchar(max)'), 120) AS statement_start,
       p.value('@isolationlevel', 'nvarchar(40)')            AS isolation,
       p.value('@lockMode', 'nvarchar(10)')                  AS wanted_mode,
       COUNT(*) AS appearances
FROM g
CROSS APPLY g.d.nodes('deadlock/process-list/process') AS pl(p)
GROUP BY LEFT(p.value('(inputbuf)[1]', 'nvarchar(max)'), 120),
         p.value('@isolationlevel', 'nvarchar(40)'),
         p.value('@lockMode', 'nvarchar(10)')
ORDER BY appearances DESC;
```

On Black Friday this query turned 1,140 graphs into a list with three lines at the top.

### 6. Isolation, versioning and optimized locking settings

```sql
SELECT name,
       is_read_committed_snapshot_on,
       snapshot_isolation_state_desc,
       is_accelerated_database_recovery_on,
       is_optimized_locking_on          -- shape only, check the current docs for your version
FROM sys.databases
WHERE name = DB_NAME();

-- SQL Server (not Azure SQL Database): turn RCSI on for the warehouse
-- Needs no other active connections; ROLLBACK IMMEDIATE disconnects them
ALTER DATABASE OrderWarehouse SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
ALTER DATABASE OrderWarehouse SET ALLOW_SNAPSHOT_ISOLATION ON;

-- Version store size and the oldest transactions holding it
SELECT SUM(reserved_page_count) * 8 / 1024 AS version_store_mb
FROM sys.dm_tran_version_store_space_usage;

SELECT TOP (5) session_id, transaction_id, elapsed_time_seconds
FROM sys.dm_tran_active_snapshot_database_transactions
ORDER BY elapsed_time_seconds DESC;

-- With ADR: persistent version store size per database
SELECT DB_NAME(database_id) AS db, persistent_version_store_size_kb / 1024 AS pvs_mb,
       oldest_active_transaction_id
FROM sys.dm_tran_persistent_version_store_stats;
```

### 7. The atomic reserve and the batched expiry

```sql
-- Check and reserve in one statement: no read lock to convert, no lost update
UPDATE dbo.Inventory
SET    Reserved = Reserved + @Quantity
WHERE  Sku = @Sku
  AND  OnHand - Reserved >= @Quantity;

IF @@ROWCOUNT = 0
    THROW 50001, 'Insufficient stock', 1;

-- Release expired reservations in small batches, well below escalation
DECLARE @done int = 1;
WHILE @done > 0
BEGIN
    BEGIN TRAN;

    WITH expired AS (
        SELECT TOP (2000) ReservationId, Sku, Quantity
        FROM dbo.InventoryReservations WITH (UPDLOCK, READPAST)
        WHERE ExpiresAt < SYSUTCDATETIME() AND Released = 0
        ORDER BY Sku                      -- the same order checkout uses
    )
    UPDATE expired SET Released = 1
    OUTPUT inserted.Sku, inserted.Quantity INTO #released (Sku, Quantity);

    SET @done = @@ROWCOUNT;

    UPDATE i SET i.Reserved = i.Reserved - r.Qty
    FROM dbo.Inventory AS i
    JOIN (SELECT Sku, SUM(Quantity) AS Qty FROM #released GROUP BY Sku) AS r
      ON r.Sku = i.Sku;

    COMMIT;
    TRUNCATE TABLE #released;
    WAITFOR DELAY '00:00:00.200';
END;
```

(`#released` is a temporary table created before the loop with `Sku int, Quantity int` columns.) `READPAST` lets parallel runs of the job skip rows another run has locked; `ORDER BY Sku` keeps the access order the same as checkout's.

Read `@@ROWCOUNT` **immediately** after the `UPDATE`: statements such as `SET`, `PRINT` and `BEGIN TRANSACTION` reset it, and a harmless-looking line in between makes every reservation "insufficient stock".

### 8. .NET: explicit isolation and safe retries

```csharp
// Never accept TransactionScope's SERIALIZABLE default
var options = new TransactionOptions
{
    IsolationLevel = IsolationLevel.ReadCommitted,   // RCSI in Azure SQL Database
    Timeout = TimeSpan.FromSeconds(10)
};
using var scope = new TransactionScope(TransactionScopeOption.Required, options,
                                       TransactionScopeAsyncFlowOption.Enabled);

// EF Core: retry 1205 by running the whole transaction inside the execution strategy
services.AddDbContext<CheckoutDb>(o => o.UseAzureSql(conn, sql =>
    sql.EnableRetryOnFailure(maxRetryCount: 3,
                             maxRetryDelay: TimeSpan.FromSeconds(2),
                             errorNumbersToAdd: null)));

var strategy = db.Database.CreateExecutionStrategy();
await strategy.ExecuteAsync(async ct =>
{
    await using var tx = await db.Database.BeginTransactionAsync(ct);
    // Sort lines by Sku so every flow locks rows in the same order
    foreach (var line in cart.Lines.OrderBy(l => l.Sku))
    {
        var rows = await db.Database.ExecuteSqlInterpolatedAsync($@"
            UPDATE dbo.Inventory SET Reserved = Reserved + {line.Quantity}
            WHERE Sku = {line.Sku} AND OnHand - Reserved >= {line.Quantity}", ct);
        if (rows == 0) throw new OutOfStockException(line.Sku);
    }
    db.Orders.Add(order);          // order carries its idempotency key
    await db.SaveChangesAsync(ct);
    await tx.CommitAsync(ct);
}, CancellationToken.None);
```

With retries enabled, a `BeginTransactionAsync` *outside* `strategy.ExecuteAsync` throws an `InvalidOperationException`, which stops you replaying half a transaction. And a connection lost during commit is ambiguous: the strategy runs the delegate again, so the order's idempotency key, under a unique index, makes the second run fail cleanly instead of reserving twice.

### 9. PostgreSQL: who blocks whom, and a skip-locked worker

```sql
-- Blocked sessions and the sessions blocking them
SELECT a.pid, pg_blocking_pids(a.pid) AS blocked_by, a.wait_event_type, a.wait_event,
       now() - a.xact_start AS xact_age, left(a.query, 80) AS query
FROM pg_stat_activity AS a
WHERE cardinality(pg_blocking_pids(a.pid)) > 0;

-- A batch of expired holds, without waiting on other workers
WITH batch AS (
  SELECT hold_id FROM ledger.holds
  WHERE expires_at < now() AND released = false
  ORDER BY hold_id
  LIMIT 2000
  FOR UPDATE SKIP LOCKED
)
UPDATE ledger.holds h SET released = true
FROM batch WHERE h.hold_id = batch.hold_id;

-- Server parameters worth setting (as server parameters on flexible server)
-- log_lock_waits = on, deadlock_timeout = '1s', lock_timeout per role or session
ALTER ROLE ledger_api SET lock_timeout = '3s';
```

A PL/pgSQL helper for serializable retries belongs in the application, not the database, because the whole transaction must be retried. The application catches SQLSTATE `40001` and `40P01` and reruns it.

### 10. Cosmos DB: ETag replace and conditional patch

```csharp
// Optimistic concurrency on a cart document
ItemResponse<Cart> read = await carts.ReadItemAsync<Cart>(cartId, pk);
Cart cart = read.Resource;
cart.Lines.Add(newLine);
try
{
    await carts.ReplaceItemAsync(cart, cartId, pk,
        new ItemRequestOptions { IfMatchEtag = read.ETag });
}
catch (CosmosException ex) when (ex.StatusCode == HttpStatusCode.PreconditionFailed)
{
    // Someone else changed it: re-read, re-apply, retry (bounded)
}

// Atomic check-and-decrement on a stock item
await stock.PatchItemAsync<StockItem>(sku, skuPk,
    new[] { PatchOperation.Increment("/available", -2) },
    new PatchItemRequestOptions { FilterPredicate = "FROM c WHERE c.available >= 2" });
```

### 11. KQL: deadlocks and blocking from diagnostic logs

With the **Deadlocks** and **Blocks** diagnostic categories sent to Log Analytics (category names exist; column names are shape only, check the current docs):

```kusto
AzureDiagnostics
| where Category == "Deadlocks"
| where TimeGenerated > ago(24h)
| summarize deadlocks = count() by bin(TimeGenerated, 5m), DatabaseName_s
| render timechart

AzureDiagnostics
| where Category == "Blocks"
| where TimeGenerated > ago(24h)
| project TimeGenerated, DatabaseName_s, duration_d, lock_mode_s, resource_owner_type_s
| order by duration_d desc
```

```bash
# Send the categories to a workspace (names shown; check the current docs)
az monitor diagnostic-settings create \
  --name orders-concurrency \
  --resource "/subscriptions/<sub>/resourceGroups/rg-shopscale-data/providers/Microsoft.Sql/servers/sql-shopscale/databases/orders" \
  --workspace "/subscriptions/<sub>/resourceGroups/rg-shopscale-ops/providers/Microsoft.OperationalInsights/workspaces/law-shopscale" \
  --logs '[{"category":"Deadlocks","enabled":true},{"category":"Blocks","enabled":true}]'
```

```mermaid
gantt
  title Black Friday remediation, from the night to the next sale
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Night
  Pause the expiry job :done, n1, 2026-03-01, 1d
  Retry 1205 in checkout :done, n2, 2026-03-01, 1d
  section Week 1
  Explicit ReadCommitted in reservation service :w1, 2026-03-02, 1d
  Atomic check and reserve :w2, after w1, 2d
  Sort lines by Sku in every flow :w3, after w1, 2d
  Batched expiry job :w4, after w2, 2d
  Deadlock grouping dashboard :w5, after w3, 2d
  section Window
  RCSI on the on-premises warehouse :m1, 2026-03-14, 1d
  section Proof
  Load test at 10x Black Friday :p1, 2026-03-20, 3d
  Next sale :milestone, p2, 2026-03-28, 0d
```

*Dates are placeholders on a relative calendar. The order matters: stop shopper-visible errors, then remove each deadlock class, then prove it under load.*

### Production checklist

- [ ] RCSI is on for every OLTP database (it is by default in Azure SQL Database), and for SQL Server copies that serve reports.
- [ ] Every `TransactionScope` sets an explicit isolation level; SERIALIZABLE needs a design review.
- [ ] Optimized locking is confirmed on (Azure SQL Database) or planned (SQL Server 2025, with ADR).
- [ ] A deadlock capture session (Extended Events to a file, or the Deadlocks diagnostic category) runs on every production database, retained for at least 30 days.
- [ ] A weekly report groups deadlocks by statement pair; the top class has an owner.
- [ ] Every flow that changes several rows of the same table sorts them by key first.
- [ ] "Check then change" logic is a single atomic statement, or uses `UPDLOCK`, or an ETag check.
- [ ] Batch jobs process at most a few thousand rows per transaction.
- [ ] No transaction stays open across an HTTP call, a message send or user input.
- [ ] Errors 1205 and 3960 (SQL Server), 40001 and 40P01 (PostgreSQL) and 412 (Cosmos DB) are retried a bounded number of times, with jitter, on idempotent operations.
- [ ] Alerts exist for head blockers older than 30 seconds, version store or PVS growth, and the oldest active transaction's age.

## War stories

> **War story:** *The `NOLOCK` that double-counted revenue.* A finance report used `WITH (NOLOCK)` "for speed". During a busy hour, an index rebuild and heavy inserts caused page splits under the report's scan, and some rows were read twice. Revenue for the day came out 3% high, and the number reached a board pack before anyone checked. **Lesson:** `NOLOCK` isn't "dirty but fast"; it can be simply wrong. RCSI gives you non-blocking reads that are also correct.

> **War story:** *The transaction that went to lunch.* An admin tool opened a transaction, updated one customer row, then showed a confirmation dialog. The operator went to lunch with the dialog open. Every checkout for that customer's region queued behind the row lock, then behind each other. The head blocker showed `sleeping` with one open transaction. **Lesson:** never hold a transaction open across user input. Look for `sleeping` head blockers first; they're almost always this.

> **War story:** *Escalation on the archive job.* A nightly archive deleted a day's rows from a 2-billion-row table in one statement. It escalated to a table lock and blocked the morning batch in another time zone for 25 minutes. The team turned off escalation; the next night lock memory pressure slowed the whole server instead. **Lesson:** batch the delete (or switch out a partition). Turning off escalation treats the symptom by moving the cost somewhere less visible. Partition switching is part of [Chapter 6](#db-postgres-scale)'s and [Chapter 9](#db-schema-migrations)'s toolkits.

## Interview corner

Short versions here. The full answers with follow-ups are in [Interview bank · Tier 1](#db-interview-tier1) (isolation basics), [Interview bank · Tier 2](#db-interview-tier2) (MVCC and RCSI in depth) and [Interview bank · Tier 3](#db-interview-tier3) (deadlock forensics).

**Q1. What's the difference between blocking and a deadlock?**

Blocking is a queue: B waits for a lock A holds and continues when A commits. A deadlock is a cycle: A waits for B and B waits for A, so nobody can proceed. SQL Server's lock monitor detects cycles (about every 5 seconds by default), kills the cheapest victim with error 1205, and the other transaction continues. Blocking is fixed by shortening what the head blocker does; deadlocks are fixed by removing the cycle, usually with a consistent access order, the right index or a less strict isolation level.

**Q2. Why does SQL Server have an update (U) lock?**

To prevent conversion deadlocks. If updates searched with S locks and converted to X, two sessions could both hold S on a row and both wait to convert. U is compatible with S but not with another U, so the second updater waits before it holds anything. You recreate the problem when you read with a plain `SELECT` under REPEATABLE READ or SERIALIZABLE and then update; the fix is `UPDLOCK` on the read or a single atomic `UPDATE`.

**Q3. RCSI vs SNAPSHOT isolation: what's the difference, and where do the versions live?**

RCSI takes a snapshot per statement and replaces locking READ COMMITTED with no code changes; SNAPSHOT takes one snapshot per transaction, sessions opt in, and conflicting updates fail with error 3960. Both store old row versions: in tempdb's version store in SQL Server, or in the persistent version store in the user database when ADR is on, as it is in Azure SQL Database. Both add 14 bytes to versioned rows, and long-running transactions stop version cleanup.

**Q4. Optimized locking is on. Can you still get deadlocks?**

Yes. TID locking means a writer holds one TID lock instead of many row locks, and LAQ evaluates predicates on committed data before locking, so blocking, lock memory and escalation all fall. But two transactions that modify the same rows in opposite order still wait on each other's TID locks. And under REPEATABLE READ or SERIALIZABLE, locks are held as before, so the benefits disappear for those transactions.

**Q5. Walk me through how you'd eliminate deadlocks on a busy system.**

Capture every graph (Extended Events to a file, or the Deadlocks diagnostic category in Azure). Group them by statement pair and resource, because most deadlocks come from a few classes. Read one graph per class: victim, resource list (owners and waiters), isolation levels, statements. Classify: opposite order, conversion, key-range, lookup, escalation or parallelism. Fix the class: sort keys, `UPDLOCK` or an atomic statement, drop SERIALIZABLE, a covering index, smaller batches, or a plan fix. Add bounded, jittered retries for 1205 on idempotent transactions. Then track the rate per class so a regression is visible.

## Check your understanding

**1. The 5,000-lock threshold is counted per what, and why did the expiry job cross it only on Black Friday?**

<details><summary>Answer</summary>

Per statement, per object. Normally the job touched a few dozen rows; at 00:40 it touched 6,200, and the SERIALIZABLE `TransactionScope` default held every lock instead of releasing them.

</details>

**2. Two RCSI checkouts both read 1 console left, then both run `UPDATE ... SET Reserved = Reserved + 1 WHERE Sku = 77120`. What happens?**

<details><summary>Answer</summary>

Both succeed and `Reserved` rises by 2. No write is lost, but the check was stale: an oversell. Put the check in the `WHERE` and test the row count.

</details>

**3. A 20-minute month-end report must agree with itself and never block the feed. RCSI, SNAPSHOT or `NOLOCK`?**

<details><summary>Answer</summary>

Read-only SNAPSHOT. RCSI lets the queries drift apart; `NOLOCK` can double-count. Watch version store growth while it runs.

</details>

**4. Three ways "retry on 1205" makes things worse?**

<details><summary>Answer</summary>

Retrying only the statement; retrying a transaction with an outside side effect such as a card charge; retrying at two layers, which multiplies attempts.

</details>

**5. Kamala needs parallel workers for expired holds and a balance check before a payout. Where does `SKIP LOCKED` belong?**

<details><summary>Answer</summary>

Only in the workers. In the balance check it would silently drop locked rows and decide the payout on an incomplete total.

</details>

## Key takeaways

1. **Isolation costs either waiting (locks) or storage (versions).** Choose the currency on purpose.
2. **S, U and X, plus intent locks above them.** U exists to stop conversion deadlocks; intent locks make table-level checks cheap.
3. **Escalation happens at about 5,000 locks per object per statement.** Batch big changes; don't hide the problem by disabling it.
4. **RCSI is the right default for OLTP**, and it's on by default in Azure SQL Database. It doesn't stop lost updates; atomic statements do.
5. **Versions live in tempdb, or in the persistent version store with ADR.** Long transactions stop cleanup on both.
6. **Optimized locking (TID plus LAQ) is always on in Azure SQL Database.** It cuts blocking and escalation, but it can't fix opposite access order, and SERIALIZABLE switches its benefits off.
7. **Never accept `TransactionScope`'s SERIALIZABLE default.**
8. **Read deadlock graphs as victim, resources, processes, keys and timeline**, then group them into classes and fix the class.
9. **Retry 1205, 40001, 40P01 and 412 safely**, on idempotent operations, as a net under real fixes.
10. **PostgreSQL stores row locks in the row (no escalation) and offers optimistic serializable; Cosmos DB never locks and uses ETags.**

## Sources

- Microsoft Learn: [Transaction locking and row versioning guide](https://learn.microsoft.com/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide)
- Microsoft Learn: [Optimized locking](https://learn.microsoft.com/sql/relational-databases/performance/optimized-locking)
- Microsoft Learn: [Accelerated database recovery](https://learn.microsoft.com/sql/relational-databases/accelerated-database-recovery-concepts)
- Microsoft Learn: [Deadlocks guide](https://learn.microsoft.com/sql/relational-databases/sql-server-deadlocks-guide) and [Analyze and prevent deadlocks in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/analyze-prevent-deadlocks)
- Microsoft Learn: [Understand and resolve blocking problems in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/understand-resolve-blocking)
- Microsoft Learn: [SET TRANSACTION ISOLATION LEVEL](https://learn.microsoft.com/sql/t-sql/statements/set-transaction-isolation-level-transact-sql) and [Table hints](https://learn.microsoft.com/sql/t-sql/queries/hints-transact-sql-table)
- Microsoft Learn: [Use the system_health session](https://learn.microsoft.com/sql/relational-databases/extended-events/use-the-system-health-session) and [Extended Events in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/xevent-db-diff-from-svr)
- Microsoft Learn: [Implementing an implicit transaction using TransactionScope](https://learn.microsoft.com/dotnet/framework/data/transactions/implementing-an-implicit-transaction-using-transaction-scope) and [EF Core connection resiliency](https://learn.microsoft.com/ef/core/miscellaneous/connection-resiliency)
- Microsoft Learn: [What's new in SQL Server 2025](https://learn.microsoft.com/sql/sql-server/what-s-new-in-sql-server-2025)
- PostgreSQL documentation: [Concurrency control](https://www.postgresql.org/docs/current/mvcc.html), [Transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html), [Explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) and [Lock management settings](https://www.postgresql.org/docs/current/runtime-config-locks.html)
- Dan R. K. Ports and Kevin Grittner, "Serializable Snapshot Isolation in PostgreSQL", VLDB 2012
- Azure Cosmos DB docs: [Optimistic concurrency control](https://learn.microsoft.com/azure/cosmos-db/nosql/database-transactions-optimistic-concurrency), [Transactional batch](https://learn.microsoft.com/azure/cosmos-db/nosql/transactional-batch) and [Partial document update](https://learn.microsoft.com/azure/cosmos-db/partial-document-update)
- Hal Berenson and others, "A Critique of ANSI SQL Isolation Levels", SIGMOD 1995
- Books and posts: Kalen Delaney, *SQL Server Concurrency: Locking, Blocking and Row Versioning* (Redgate); Alex Petrov, *Database Internals* (O'Reilly, 2019); Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapter 7; Brent Ozar's and Erik Darling's posts on blocking and deadlocks, in general terms
