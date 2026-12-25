---
title: Chapter 4 · Concurrency, isolation levels, locking and deadlocks
track: Databases in Depth
date: 2026-12-02
summary: How ShopScale's Black Friday deadlocks happened and how they were removed. Covers what ACID means inside the engine, lock types and lock escalation, isolation levels and row versions, what optimized locking changes in Azure SQL Database, how to read a deadlock graph, a step-by-step way to remove deadlocks, and how PostgreSQL and Cosmos DB handle the same problems.
---

"After you," says one person at the door. "No, please, after you," says the other. Both are polite, both wait, and nobody ever goes in. After this chapter, you can find out who waits for whom in a busy database. You can choose an isolation level on purpose, and remove a whole type of deadlock instead of one.

## Learning objectives

After reading this page, you'll be able to:

- Explain the trade-off between locks and row versions
- Choose an isolation level for your workload
- Explain lock escalation and how to avoid it
- Read a deadlock graph and remove the cause
- Use optimistic concurrency in Cosmos DB

## In short

A database serves thousands of people at the same time. Each person should feel as if they are the only user. This is called **isolation**. You pay for it in one of two ways:

- **Locks.** A transaction marks what it is reading or changing. Others wait. This is safe, but people have to queue.
- **Versions.** A transaction reads an older, saved copy of the row while someone else changes the current one. Readers do not wait for writers. But the old copies must be stored somewhere and cleaned up later.

SQL Server and Azure SQL use both. PostgreSQL uses versions for reads and row locks for writes. Cosmos DB has no locks across many documents. It uses **optimistic concurrency**: when you write, you check that nobody else changed the item since you read it.

The parts you should know well:

1. **Lock modes** (types of lock).
   - **S** (shared) is for reading.
   - **X** (exclusive) is for changing.
   - **U** (update) means "I am reading this row because I will change it". U exists to stop the most common deadlock.
   - **Intent** locks (IS, IX, IU) sit on the table and page above a row lock. So the engine can quickly see that someone is working lower down.
2. **Lock escalation.** One statement may hold about **5,000 locks** on one table or index. Then SQL Server tries to replace them with one table lock. That saves memory, but it can block everyone else.
3. **Isolation levels** decide which anomalies (wrong results from transactions overlapping) you allow: dirty reads, non-repeatable reads, phantoms, lost updates and write skew.
   - **READ COMMITTED SNAPSHOT (RCSI)** gives each statement a consistent snapshot (a fixed picture of the data) without read locks. It is **on by default in Azure SQL Database**.
   - **SNAPSHOT** gives a whole transaction one snapshot.
4. **Row versions** live in **tempdb's version store** in SQL Server. Azure SQL Database uses **accelerated database recovery (ADR)** (a faster way to recover). With ADR, versions live in a **persistent version store** inside your own database (check the current docs for your tier and version).
5. **Optimized locking** is **always on in Azure SQL Database**. It has two parts:
   - It holds one **transaction ID (TID)** lock, instead of keeping every row lock until commit.
   - **Lock after qualification (LAQ)** checks the `WHERE` clause against committed (saved) data before it takes any lock.
   - Together they make blocking, lock memory and escalation much rarer. They do not make deadlocks impossible.
6. **Deadlocks** are circles of waiting. The engine finds one, stops the cheapest transaction with error **1205** and lets the other continue. You read the **deadlock graph** (a report of who held what), find which type of deadlock it is, and fix that whole *type*. Ways to fix: the same access order, the right index, shorter transactions, a lower isolation level, smaller batches and a safe retry.

> 🔗 **Deep dive:** the System Design track explains why isolation levels are not the same as consistency models in [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models). It also gives a first outline in [MVCC and isolation levels, briefly](#sd-storage-engines/h-13-mvcc-and-isolation-levels-briefly). This chapter goes inside the lock manager and the version store.

## Words you need

| Word | Simple meaning |
|---|---|
| Transaction | A group of changes that all happen, or none happen |
| Commit | Save the transaction permanently |
| Rollback | Cancel the transaction and undo its changes |
| Lock | "I am using this. Others may have to wait." |
| Blocking | One session waits for another session's lock |
| Deadlock | Two or more sessions wait for each other in a circle |
| Isolation level | How much one transaction can see of others |
| Row version | An older copy of a row, kept for readers |
| RCSI | Each statement reads saved versions, with no read locks |
| Lock escalation | Many small locks become one table lock |
| Predicate | The condition in a `WHERE` clause |
| Session | One connection to the database |
| p95 | 95 out of 100 requests are faster than this time |
| Idempotent | Safe to repeat. The result is the same as doing it once. |

## The production database crisis

Twenty thousand games consoles, one very low price, and a clock that runs towards midnight.

### Month 3, Black Friday, 00:00: the doors open

It is 23:58, the night before Black Friday. **Kiran** sits at her kitchen table with two monitors, a cup of chai going cold and the on-call phone next to the keyboard. On the war-room call (the emergency team call), Vikram shares the sale page.

It shows a countdown at 00:02:00 above a games console at an extremely low price. "Twenty thousand of them," he says. "Gone by one o'clock and it's our best night ever." Nobody talks about the database. People only talk about it when something goes wrong.

ShopScale's Black Friday sale opens at midnight. The main deal is a games console from merchant 40017, SKU (product code) 77120. There are 20,000 units at a price nobody else is matching. By 00:01, 9,000 shoppers have it in their carts.

At 00:03 Kiran's dashboard shows a new error in the checkout service logs:

```text
Microsoft.Data.SqlClient.SqlException (0x80131904):
Transaction (Process ID 187) was deadlocked on lock
resources with another process and has been chosen as
the deadlock victim. Rerun the transaction.
Error Number: 1205
```

It appears about 30 times a minute. Checkout's error rate goes up to 4%. Each error is a shopper who clicked "Pay" and saw "Something went wrong". Many of them try again, which makes it worse.

Kiran turns on her microphone. "Deadlocks on checkout. Not many. Yet." Rahul's camera turns on. "Deadlocks on *what*?" Nobody can answer. By the end of this chapter you will answer that in minutes, from one XML report.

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
    00.44 : Checkout p95 at 12 seconds and the next alert arrives
  section Firefighting
    01.05 : Expiry job paused and the chain clears
    01.30 : Rahul pulls deadlock graphs from Extended Events
    02.15 : Retry with backoff for 1205 shipped to checkout
  section Morning
    08.00 : Finance dashboard three hours behind
    08.30 : Reports on the on-premises copy found blocking the order feed
```

*There were three separate concurrency problems, on two servers. From outside they looked like one outage.*

### 00:40: one job blocks everyone

At 00:40 things get much worse. Checkout p95 jumps from 400 ms to 12 seconds. The deadlocks are no longer the main problem.

ShopScale's **inventory reservation service** holds a shopper's items for ten minutes after they start checkout. Every minute a background job releases holds that have expired:

```sql
UPDATE i
SET    i.Reserved = i.Reserved - r.Quantity
FROM   dbo.Inventory AS i
JOIN   dbo.InventoryReservations AS r ON r.Sku = i.Sku
WHERE  r.ExpiresAt < SYSUTCDATETIME()
  AND  r.Released = 0;
```

On a normal night it changes a few dozen rows. At 00:40, ten minutes after the first group of abandoned carts, it changes **6,200** `dbo.Inventory` rows in one statement. The job runs inside a .NET `TransactionScope`.

Nobody had set its isolation level, so it ran at **SERIALIZABLE** (the strictest level), which is the default for `TransactionScope`.

- Under SERIALIZABLE, SQL Server holds row and key-range locks until the end of the transaction, even with optimized locking.
- After about 5,000 of them, the engine **escalated** to one exclusive lock on the whole `dbo.Inventory` table.

From then on, every checkout that needs to reserve stock waits for the job. Every new checkout waits behind the ones already waiting.

"How long is the queue?" asks Vikram.

"900 sessions," says Kiran.

"And what is the first one doing? Something important, I hope."

"It's tidying up old reservations."

The expiry job's session is at the front of it. The job itself is slow because it shares the CPU with the sale. So it holds the table lock for 40 seconds. Then it runs again a minute later.

At 01:05 Kiran pauses the job. The chain clears within seconds. But stock that should have been released stays reserved for the rest of the night. So ShopScale shows "sold out" on 800 consoles it still had.

### 01:30: Rahul reads the deadlock graphs

**Rahul** takes the deadlock reports from an Extended Events session (SQL Server's event recorder) on the database. It had been set up in month 1. That turns out to be the best decision anyone made that quarter.

There are 1,140 reports by 01:30, nearly all from before 00:40. After that, the long chain let hardly any checkout get far enough for a deadlock. He sorts them by the two statements involved. They fall into three groups:

```mermaid
pie title Deadlocks on Black Friday night by class, illustrative
  "Opposite access order, checkout vs reservation" : 46
  "Conversion deadlocks under SERIALIZABLE" : 31
  "Key-range locks on reservation inserts" : 17
  "Other" : 6
```

*Nearly every deadlock belonged to one of three types. Fix the type, not each single deadlock.*

1. **Opposite access order.** Checkout reserves stock line by line **in cart order** (the order the shopper added items). The reservation service reserves **in SKU order, highest SKU first**. A shopper buys the console and then a controller. Another flow reserves the controller and then the console. Each holds one row and waits for the other.
2. **Conversion deadlocks** (both try to upgrade their lock). The reservation service reads the stock row ("is there enough?"), then updates it. Under SERIALIZABLE the read takes a shared lock and keeps it. Two sessions both hold S on the console's row. Both try to change it to X. Each waits for the other's S lock to go away. This never ends by itself.
3. **Key-range deadlocks.** SERIALIZABLE protects "the set of rows that match this `WHERE`" with **key-range locks**. For example, one session looks for reservations of a console and finds none. Until it is finished, nobody else may insert one there. Two sessions read first, and each locks a range. Then their inserts into `dbo.InventoryReservations` collide in those ranges.

Here is the schema (table design) they are all competing for:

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

*`dbo.Inventory` is small, very busy and used by every flow. Concurrency problems happen in tables like this.*

### 08:30: the copy nobody was watching

By morning the Azure side is stable. Then **Ashok**, head of finance, asks why the Black Friday revenue dashboard is three hours behind. "It's half past eight," he says. "My screen still believes it's half past five."

The dashboard reads the **old on-premises (company's own server) SQL Server order warehouse**. It receives a constant feed of new orders from Azure.

- On that server, finance's reconciliation (matching) reports run at the default **READ COMMITTED** level, using **locks**. Nobody had ever turned on RCSI there.
- A long report that scans `dbo.Orders` takes shared locks as it goes. The feed's inserts and updates wait for them.
- On a normal day the waits are seconds. On Black Friday there were ten times more orders, and finance ran every report they had. So the feed fell hours behind.

In Azure SQL Database the same reports would never have blocked the feed. RCSI is on by default there, and readers take no shared locks on data. The two copies of the same data had different concurrency rules, and nobody had written that down.

### Why nobody did anything wrong

**You** run the review. As always, you look at the system first, not the people:

- **`TransactionScope` defaults to SERIALIZABLE.** The reservation service's developers never chose that level. It is an old .NET default from the time of distributed transactions. It silently replaces the database's own default. Optimized locking cannot help a transaction that asks for SERIALIZABLE.
- **Nobody owned the access order.** Two teams wrote code that changes the same rows. Each used an order that made sense. Nobody compared the two.
- **The expiry job was designed for a quiet night.** One statement, no batches, no limit.
- **There were no retries.** Error 1205 is the engine saying "please try again". The checkout service treated it as a final failure.
- **The two servers had different isolation defaults**, and the people reading from them did not know.

Vikram's design goal for the next sale:

> **The goal:** no checkout fails because of a deadlock or blocking, even at ten times Black Friday's load. Deadlocks may still happen in the engine. They must be rare, retried safely and invisible to the shopper.

## Storage engine and core mechanics

First come transactions, locks and isolation levels. With these, Rahul's way of reading a deadlock takes only five steps.

> [!IMPORTANT]
> Reading row versions does not stop lost updates. Use atomic statements to change data safely.

### ACID, from the inside

**In plain English:** a transaction is a group of changes that the database treats as one thing. ACID is four promises about that group: all or nothing, rules are kept, nobody sees it half-done, and "done" stays done.

**The everyday comparison:** buying a house through a lawyer.

- Money and keys change hands together, or not at all (atomicity).
- Nobody may sell a house they do not own (consistency).
- Nobody else can buy it while your sale is only half finished (isolation).
- Once the sale is registered, a fire at the lawyer's office does not cancel it (durability).

But a house has one buyer at a time. A database runs thousands of these groups at once. The hard part is letting them overlap without anyone noticing.

ACID is usually taught as four words. Inside the engine, each word is a real method:

| Property | Promise | How SQL Server and Azure SQL do it |
|---|---|---|
| **Atomicity** | All of the transaction or none of it | Every change is logged before it is applied. Rollback reads the log backwards to undo. With ADR, rollback uses the row versions in the persistent version store instead, so it is almost instant |
| **Consistency** | Rules hold before and after | Primary keys, foreign keys, check constraints and unique indexes are checked as part of the transaction. Your application owns the business rules |
| **Isolation** | Transactions running together do not see each other's half-done work | **Locks** and **row versions**, chosen by the isolation level. This chapter |
| **Durability** | Committed means it survives a crash | **Write-ahead logging** (the log is written first). The commit is confirmed only after its log records are saved on disk. Data pages are written later by checkpoint |

Atomicity and durability both come from the **transaction log**, which [Chapter 1](#db-storage-internals/h-the-transaction-log-the-ledger) covers. Consistency is shared between the engine and your code. Isolation is the expensive one. It is the only property that makes transactions *wait for each other*.

> **Aha!** Durability and isolation fail in different ways. A durability failure loses data you were told was safe. An isolation failure gives you two shoppers who both bought the last console, both with valid receipts. Both are bugs in correctness. Only one shows up in a crash test.

#### One checkout, letter by letter

A checkout at 00:05 buys the console (77120) and a controller (77121). Illustrative:

| Step | What happens | Which promise is working |
|---|---|---|
| 1 | Insert the order. Add 1 to `Reserved` for 77120 | Isolation: a lock stops another checkout changing that row in the middle |
| 2 | 77121 is sold out. The `UPDATE ... WHERE OnHand - Reserved >= 1` changes 0 rows and the code throws an error | Consistency: the business rule lives in your `WHERE`, not in the engine |
| 3 | `ROLLBACK` | Atomicity: the order row and the 77120 reservation both disappear |
| 4 | The shopper removes the controller, pays again, `COMMIT`. Seconds later the database fails over (switches to a standby server) | Durability: the log was saved before the commit returned, so the order survives |

> **Check the limits:** ACID covers **one database**. A payment call or a message sent from inside the transaction is outside the group. So a rolled-back order can leave a payment that was already taken (the [Transactional outbox](#messaging-outbox) and sagas fix that). And ACID's C means "rules hold", not "replicas (copies) agree".

**Edge cases and exceptions:**

- **Not every error rolls back.** In SQL Server a broken rule (constraint) fails only that statement. The transaction continues. Use `SET XACT_ABORT ON` in application transactions so any error cancels the whole group.
- **Hints override isolation, table by table.** A `NOLOCK` on one table inside a SERIALIZABLE transaction still reads uncommitted data from that table.

The rest of this section is about isolation. Think of a **library reading room** with a strict librarian:

- Many people may read a book at the same time (**shared** locks work together).
- To write in a book, you need it alone (an **exclusive** lock waits until every reader has finished, and blocks new ones).
- If you are reading a book *because* you will write in it next, you take a special "I'm next" ticket (an **update** lock). Others can still read with you. But nobody else can take an "I'm next" ticket for the same book.
- A sign on the shelf says "someone is working on a book on this shelf" (an **intent** lock). So a person who wants the whole shelf does not have to check every book.

### What gets locked: the lock hierarchy

**In plain English:** the engine locks the row. Then it leaves a marker on each container above it (page, table). So anyone who wants a bigger lock can quickly see that someone is busy inside.

**The everyday comparison:** a hotel. "Do not disturb" hangs on room 412 (row lock). The board for that floor shows 412 is occupied (page intent lock).

The front desk knows there are guests (table intent lock). A film crew that wants the whole hotel asks at the desk, not at 400 doors.

But hotel markers last for the whole stay. With optimized locking, row markers last only while the row is being changed.

SQL Server locks **resources** (things) at several sizes. A transaction that locks a row also puts **intent locks** (markers) on the page and the table above it:

```mermaid
flowchart TD
  DB["Database<br/>shared lock for every connection"] --> Obj["Object: dbo.Inventory<br/>IX intent exclusive"]
  Obj --> HoBT["Index or partition<br/>HoBT"]
  HoBT --> Page["Page 1:40213<br/>IX intent exclusive"]
  Page --> Key["Key: Sku 77120<br/>X exclusive"]
  Page --> Key2["Key: Sku 77121<br/>no lock"]
  Esc["Lock escalation<br/>replaces row locks"] -.-> Obj
```

*Intent locks let the engine answer "can I lock this whole table?" by checking one thing instead of millions.*

The resources you will see in DMVs (system views) and deadlock graphs:

| Resource | Example in a deadlock graph | What it is |
|---|---|---|
| `KEY` | `KEY: 6:72057594045071360 (8194443284a0)` | A row in an index (a hash of its key). In database 6, in the index with that HoBT ID |
| `RID` | `RID: 6:1:40213:7` | A row in a heap (table with no clustered index): database, file, page, slot |
| `PAGE` | `PAGE: 6:1:40213` | An 8 KB page |
| `OBJECT` | `OBJECT: 6:581577110:0` | A table or other object. Escalation goes to this level |
| `HOBT` | | An index or a partition. Escalation goes here with `LOCK_ESCALATION = AUTO` on partitioned tables |
| `XACT` | `XACT` (with optimized locking) | A transaction ID lock: optimized locking's TID lock |
| `METADATA`, `DATABASE`, `APPLICATION` | | Schema information, the database itself, and `sp_getapplock` locks |

**Worked example.** Rahul has a test copy with optimized locking off. A checkout `UPDATE` on SKU 77120 that is not yet committed shows these locks (illustrative):

- `DATABASE` S
- `OBJECT` dbo.Inventory IX
- `PAGE` 1:40213 IX
- `KEY` X

That is four locks for one row. At 00:40 the expiry job tried to escalate to a table X lock. The engine checked one thing, the `OBJECT`.

It saw IX from checkouts, so the attempt failed without looking at a single key. The job kept collecting row locks until a gap appeared. With optimized locking on, the `PAGE` and `KEY` locks are released as soon as the row changes. Only the `OBJECT` IX and one `XACT` lock stay.

> **Check the limits:** the hierarchy says *what* gets locked, not *for how long*. The isolation level decides that. For example, the expiry job kept its lock for 40 seconds, and a normal checkout keeps the same kind of lock for milliseconds. Also, a busy table with a thousand writers has a thousand IX locks. So anything that needs the whole table (DDL, escalation) waits for a gap in all of them.

**Edge cases and exceptions:**

- **Heaps lock `RID`s**, and forwarded records (rows that moved) make them hard to understand. Give busy tables a clustered index.
- **Every index can be locked separately.** Updating an indexed column locks keys in that non-clustered index too. So two statements can collide on an index that neither of them names. See the lookup deadlock type below.

### Lock modes and compatibility

**In plain English:** a lock's mode says what its holder wants to do: read, read then change, or change. The table of compatibility says which of these can share a resource.

**The everyday comparison:** a patient's medical chart. Many nurses can read it at once (S). A doctor who reads it *in order to* change the dose attaches a "reviewing" tag (U).

Nurses can still read, but a second doctor cannot attach a tag. To write the new dose, the doctor needs the chart alone (X).

But under RCSI, readers take no S lock. They read a photocopy made before the doctor started.

| Mode | Taken by | Notes |
|---|---|---|
| **S** shared | Reads under locking isolation levels | At READ COMMITTED it is released after the row is read. At REPEATABLE READ and SERIALIZABLE it is held to the end |
| **U** update | The search step of `UPDATE` and `DELETE`, and `UPDLOCK` hints | Works with S, not with another U. Changed to X when the row matches |
| **X** exclusive | Inserts, updates, deletes | Held until the transaction ends |
| **IS, IX, IU, SIX** | Placed on higher levels above S, X or U locks | SIX means "I have read the whole table and I am changing some rows" |
| **Sch-S, Sch-M** | Schema stability (every query) and schema modification (most DDL, table design changes) | Sch-M blocks everything, including RCSI readers. That caused the 12-minute outage in [Chapter 9](#db-schema-migrations) |
| **Key-range** (RangeS-S, RangeS-U, RangeI-N, RangeX-X) | SERIALIZABLE only | Lock the gap between keys so no new "phantom" row can appear |

Compatibility for the common modes (✓ = both can be given at the same time):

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
| t0 | 187, a report | S | Given |
| t1 | 212, reservation, searching | U | Given: U works with 187's S |
| t2 | 230, checkout, searching | U | **Waits**: U does not work with 212's U |
| t3 | 187 finishes. 212 changes U to X | X | Given. 212 updates and commits |
| t4 | 230 | U, then X | Given |

No deadlock: 230 waited only for 212's short update.

> **Check the limits:** the table covers **one resource**. Circles come from several resources combined. Hints (`UPDLOCK`, `HOLDLOCK`, `TABLOCK`) change the lock modes and how long they last. So a graph shows what the code asked for, not what the engine would have chosen.

**Edge cases and exceptions:**

- **Compatible does not mean given at once.** Requests wait in order. So a new S can wait behind an earlier X that is still *waiting*. This stops writers from waiting forever. It also makes a busy row look blocked to readers.
- **Lots of `LCK_M_S` waits in Azure SQL Database?** RCSI readers take no S locks. So something asked for locking reads: a `READCOMMITTEDLOCK` or `HOLDLOCK` hint, REPEATABLE READ, SERIALIZABLE, or a `TransactionScope` default.

#### Why the U lock exists

Imagine `UPDATE` took S locks while searching, then changed them to X when it found its row. Two sessions update the same row:

1. Both get S, because S works with S.
2. Both try to change to X.
3. X does not work with the other session's S. So they deadlock.

That is a **conversion deadlock**, and it would happen on every busy row.

The U lock breaks the circle. Only one session can hold U on a row. So the second one waits *before* it holds anything the first one needs.

The reservation service lost exactly this protection. It did "read with a normal `SELECT`, decide, then `UPDATE`" under SERIALIZABLE. Its `SELECT` took S locks and *kept* them. That brought back the conversion deadlock the U lock was designed to stop.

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

*A conversion deadlock. Read with `UPDLOCK`, or put the check inside the `UPDATE` itself. Then the second caller waits at the start instead.*

> **Mini-challenge:** at 02:00 a developer suggests adding `WITH (NOLOCK)` to the reservation `SELECT`. No S lock, nothing to change to X, no deadlock. Right?

<details><summary>Answer</summary>

The deadlock goes away, and overselling takes its place. Both calls read "1 left" (maybe not even committed). Both pass the check, both update, and nobody gets an error. Use `UPDLOCK` on the read. Or better, use one atomic (all-in-one-step) `UPDATE ... WHERE OnHand - Reserved >= @q` and check how many rows changed.

</details>

### Blocking vs deadlock

**The everyday comparison:** a bridge with one lane. Blocking is the queue. It moves once the car on the bridge gets across.

A deadlock is two cars facing each other in the middle of the bridge. The lock monitor is a police officer who checks every few seconds and makes one car reverse to the start. He picks the car that is easiest to move.

But the reversing car keeps its passengers. A deadlock victim loses all of its transaction's work.

**Blocking** is a queue. Session B waits for a lock that session A holds. When A commits, B continues. This is normal and usually short. It becomes a problem when the front of the queue is slow, because everything behind it waits too. For example:

- a long transaction,
- a user who left a transaction open,
- a big batch.

That is a **blocking chain**, and 00:40 on Black Friday was one.

A **deadlock** is a circle. A waits for B, and B waits for A, maybe through more sessions. Nobody can ever continue.

- SQL Server's **lock monitor** thread looks for circles every 5 seconds by default. It looks more often when it has found some recently.
- When it finds one, it picks a **victim**. That is the session with the lowest `DEADLOCK_PRIORITY`. If they are equal, it picks the one that is cheapest to roll back (used the least log).
- The victim gets error **1205**, its transaction is rolled back, and the others continue.

| | Blocking | Deadlock |
|---|---|---|
| Shape | A queue | A circle |
| Does it solve itself? | Yes, when the front one commits | No. The engine must stop one |
| What you see | Slowness, timeouts, `LCK_M_*` waits | Error 1205 |
| First tool | Blocking chain query on `sys.dm_exec_requests` | Deadlock graph from Extended Events |
| Usual fix | Shorter transactions at the front | Same order, right index, right isolation |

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

*A chain has a front: fix it and the queue empties. A circle has no front, so the engine breaks it by force.*

**Worked example: Black Friday had both.**

| | Deadlocks, from 00:03 | Blocking chain, 00:40 to 01:05 |
|---|---|---|
| Sessions involved | 2, sometimes 3 | 900 behind one at the front |
| How long each lasted | Up to about 5 seconds | 40 seconds for each job run, every minute |
| What shoppers saw | Errors on 4% of checkouts | p95 at 12 seconds |
| What the engine did | Stopped a victim | Nothing. Blocking is allowed, so the engine never rescues you |

> **Check the limits:** the engine only sees circles inside its own lock manager. A circle that goes through your app never gets 1205. Examples are a thread waiting on a second connection, a `SemaphoreSlim`, or a lock on another server. It hangs until a timeout. Also, `LOCK_TIMEOUT` is -1 by default, which means wait forever.

**Edge cases and exceptions:**

- **Your app can block itself.** You change a row in a transaction on one connection. Then you read the same row through a second `DbContext`. It waits for itself until SqlClient's 30-second command timeout. Share the connection or the transaction.
- **`SET LOCK_TIMEOUT 3000`** turns a long wait into error **1222**. This is good for jobs that should give way to checkout. It fails only the statement, not the transaction, so handle the error.
- **Not every deadlock is about locks.** Worker threads, memory grants and parallel exchanges can form circles too. `exchangeEvent` resources point to the parallelism type.

> **Mini-challenge:** two chains on two nights. At the front of the first is a `running` session with one open transaction: the expiry job's `UPDATE`. At the front of the second is a `sleeping` session with one open transaction. Its last statement was a one-row `UPDATE` from an admin tool, 25 minutes ago. Which one do you kill?

<details><summary>Answer</summary>

Kill the second one. An app that opened a transaction and left it will never finish (it is the "went to lunch" war story). Then fix the tool.

The first one is doing real work. If you killed it, the job would build the chain again a minute later. Pause the job, as Kiran did, then split it into batches.

</details>

### Lock escalation

**The everyday comparison:** a wedding planner books rooms one by one for 300 guests. Then the hotel says, "Just take the whole hotel." There is one contract instead of 300. But now a stranger is turned away, although 50 rooms are empty.

But the planner could say no. SQL Server escalates without asking. It fails only if someone else holds a conflicting table lock.

Every lock uses memory in the lock manager (about a hundred bytes; check the current docs for your version). A statement that updates 10 million rows would hold 10 million locks. To save memory, SQL Server **escalates**:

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

- The limit is about **5,000 locks on a single object**, taken by **one statement**. Escalation may fail because someone else holds a conflicting lock. Then the engine tries again after it has taken more locks.
- By default, escalation goes to the **table**. On a partitioned table with `LOCK_ESCALATION = AUTO`, it goes to the **partition**. `LOCK_ESCALATION = DISABLE` stops it in most cases, but uses more lock memory.
- An escalated **X** lock blocks every other session that needs the table. That includes readers under locking READ COMMITTED. Under RCSI, readers still read versions, so only writers queue.
- **Batching** is the reliable fix. Process 2,000 to 4,000 rows per statement in short transactions. Then you never reach the limit. For example, the 6,200 rows of Black Friday become 4 batches of at most 2,000.
- With **optimized locking**, row and page locks are released as each row is changed (at READ COMMITTED and RCSI). So a 6,200-row update no longer holds 6,200 locks, and escalation is much rarer. Under REPEATABLE READ and SERIALIZABLE, locks are held as before. That is why ShopScale's job still escalated.

**Worked example: the expiry job, three ways** (lock counts illustrative):

| Version | Most locks held | Escalates? | What checkout feels |
|---|---|---|---|
| Black Friday: one statement, SERIALIZABLE | 5,000+ key and range locks, then a table X | Yes | Waits up to 40 seconds |
| One statement, READ COMMITTED set on purpose | Short row locks plus one TID lock | Very unlikely | Waits of milliseconds on shared rows |
| Batches of 2,000 (script 7) | At most about 2,000 rows per transaction | No | Short waits. 200 ms gaps let it through |

6,200 is only 24% over the limit. Jobs do not get slowly worse. They suddenly fail when they cross the limit.

> **Check the limits:** the count is per **statement** and per **object**. Five statements with 4,000 locks each in one transaction never reach it (only low lock memory could escalate them). And batching only helps if each batch **commits**.

**Edge cases and exceptions:**

- **Failed escalation tries again** as more locks build up. The docs describe about every 1,250 extra locks (check them for your version). So one statement can hold far more than 5,000 locks before it succeeds.
- **`LOCK_ESCALATION = AUTO` can add deadlocks.** Two statements each escalate on a different partition, then each wants the other's. Test before you use it on a busy table.

### Isolation levels and the anomalies they allow

**In plain English:** an isolation level decides how much of other people's unfinished work you may notice. Stricter means more waiting. Looser means stranger results.

**The everyday comparison:** the departure board at a train station.

- Dirty read: a platform number is typed, then deleted.
- Non-repeatable read: you look down at your ticket, look up, and the platform has changed.
- Phantom: a new 09:14 train appears between two looks.
- Lost update: two controllers change the platform of the 09:14, and the second one wins without any warning.
- Write skew: there are two last trains. Two controllers each cancel one, because each thinks "the other one is still running".

At a station you would at least see it happen. In a database both transactions commit and nobody gets an error.

An isolation level is an agreement about which anomalies (wrong results) you accept:

- **Dirty read:** you read a change that is later rolled back.
- **Non-repeatable read:** you read a row twice in one transaction and get different values.
- **Phantom:** you run the same range query twice and get a new row the second time.
- **Lost update:** two transactions read the same value and both write. One write silently replaces the other.
- **Write skew:** two transactions read some of the same data. Each makes a decision that is fine alone, but together they break a rule. For example, two doctors both go off call because each saw the other was on call.

Read the last two columns first. Most people expect a "No" there much earlier.

| Level | How SQL Server does it | Dirty | Non-repeatable | Phantom | Lost update | Write skew |
|---|---|---|---|---|---|---|
| READ UNCOMMITTED / `NOLOCK` | No S locks on reads | Possible | Possible | Possible | Possible | Possible |
| READ COMMITTED (locking) | S locks released after each row | No | Possible | Possible | Possible | Possible |
| **RCSI** (Azure SQL Database default) | A snapshot for each statement, from row versions | No | Possible | Possible | Possible | Possible |
| REPEATABLE READ | S locks held to the end | No | No | Possible | No (deadlocks instead) | Possible |
| **SNAPSHOT** | A snapshot for the whole transaction. Update conflict error 3960 | No | No | No | No (error 3960 instead) | Possible |
| SERIALIZABLE | S locks plus key-range locks held to the end | No | No | No | No | No |

Be very careful with `NOLOCK`. It can return rows twice or miss them completely during page splits. The problem is not only uncommitted data. With RCSI available, there is almost never a reason to use it.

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

*Row versions move SNAPSHOT and RCSI to the right. You get more work done at once, and you pay in storage for versions instead of waiting.*

> **Watch out!** RCSI does not stop **lost updates**. Two checkouts both read "stock = 1" and both write "stock = 0". Both succeed. The fix is not a stronger isolation level for everything. Do the check and the change in **one statement** (`UPDATE ... SET Reserved = Reserved + @q WHERE Sku = @sku AND OnHand - Reserved >= @q`) and check how many rows changed. The System Design track shows that pattern in [Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql).

#### Worked example: write skew on the doorbuster limit

The console deal allowed **two per shopper**. This was the first check (only the outline; the real `dbo.Orders` has more columns than the diagram shows):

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

A shopper who already has one console taps "Pay" on the phone and the laptop at the same time.

1. Each transaction reads "1", because neither sees the other's uncommitted insert.
2. Each inserts a line.
3. Both commit, because they wrote **different** rows.

The result is three consoles. RCSI and SNAPSHOT both allow this. They check whether what you *wrote* has changed, never what you *read*.

The fix is to **materialise the conflict** (make both write the same row). Keep one counter row for each shopper and SKU. Enforce the limit with one atomic `UPDATE ... WHERE Bought + @q <= 2`. Now both write the same row, so the second one waits and checks again. `UPDLOCK, HOLDLOCK` on the read also works, but you pay with key-range locks.

> **Check the limits:** isolation levels control transactions **inside one database**. They say nothing about replicas, other databases, or the minutes between "the shopper saw the price" and "clicked Pay". That gap needs a version check when you write (`rowversion` or an ETag).

**Edge cases and exceptions:**

- **Pooled (reused) sessions can keep a level.** In some client and server versions, a `SET TRANSACTION ISOLATION LEVEL` stays for the next user of the connection. Set it clearly for each transaction (check the current docs for your driver).
- **SERIALIZABLE needs an index.** Without an index on the condition, key-range locking locks much more, often the whole table.

> **Mini-challenge:** Amit changes the doorbuster check to SNAPSHOT, "because it's stronger". Are three consoles still possible?

<details><summary>Answer</summary>

Yes. SNAPSHOT raises error 3960 only when two transactions **update the same row**. These insert different rows, so both commit. Only materialising the conflict, `UPDLOCK, HOLDLOCK`, or SERIALIZABLE stops it.

</details>

### RCSI and snapshot isolation: reading old versions

**In plain English:** with versioning on, the database keeps the old copy of each changed row for a while. So readers never wait for writers, and writers never wait for readers.

**The everyday comparison:** a newspaper. While the night team rewrites tomorrow's front page, you get today's printed paper. RCSI gives you a fresh paper for each question.

SNAPSHOT gives you one paper for your whole visit. But old papers can only be thrown away when nobody is reading them. So one reader who never leaves keeps them all.

When RCSI or SNAPSHOT is turned on, every update or delete does this first:

1. **Copies the old row** into a version store.
2. Adds to the current row a pointer to that copy and the ID of the transaction that changed it. In SQL Server this adds **14 bytes** per row the first time the row gets a version.

Readers follow the chain of copies until they find the newest version that was committed before their snapshot started.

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

- **SQL Server without ADR:** in **tempdb**. A long snapshot transaction or a forgotten open transaction stops the cleanup, so tempdb grows. On a busy server this is how tempdb fills a disk.
- **With ADR** (always on in Azure SQL Database, optional in SQL Server 2019 and later): in the **persistent version store (PVS)** inside the user database. This makes ADR's instant rollback possible. It also means that version growth uses the database's own space and log. A long transaction still stops cleanup. Check the current docs for how PVS behaves on your tier and version.

RCSI vs SNAPSHOT:

| | RCSI | SNAPSHOT |
|---|---|---|
| Turned on by | `READ_COMMITTED_SNAPSHOT ON` (changes the default READ COMMITTED) | `ALLOW_SNAPSHOT_ISOLATION ON`. Then each session chooses it with `SET TRANSACTION ISOLATION LEVEL SNAPSHOT` |
| Snapshot taken | At the start of **each statement** | At the **first data access** of the transaction |
| Code changes | None | Every transaction that wants it |
| Update conflicts | Writers block writers as usual | Error **3960** if someone else changed a row you update, after your snapshot. The app must retry |
| Typical use | The default for OLTP (many small app transactions). Readers stop blocking writers | Reports, or reads with many statements that need one consistent view |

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

*Under RCSI the report never waits. On the on-premises copy, under locking READ COMMITTED, the same read would have waited for the writer. And long reads would have blocked the writer too.*

The on-premises problem had the same cause. The reports took S locks. The feed's writes needed X locks. With RCSI on, the reports would have read versions instead.

Turning RCSI on there is a one-line change. But it needs:

- a moment with no other connections,
- enough tempdb for the version store,
- a check for code that depends on readers blocking. This is rare but real: "read, then insert if missing" logic that worked by luck.

Rahul planned it for the next maintenance window.

**Worked example: one long report.** Finance's month-end matching report is one 20-minute transaction with 12 queries.

- Under SNAPSHOT all 12 see the data at minute 0, and the totals agree.
- Under RCSI each sees a later moment, and the totals drift apart.

The feed never waits. But SNAPSHOT keeps the old copy of every changed row for 20 minutes. Then the report writes. At minute 15 it marks orders as matched. The feed changed one of them at minute 7. The result is error **3960**, and 15 minutes of work are rolled back.

The rule: **use SNAPSHOT for long reads, RCSI plus atomic statements for writes, and never one long transaction that does both.**

> **Check the limits:** versioning removes blocking between readers and writers, not between two writers. Two checkouts on SKU 77120 still queue. Also, an RCSI read is the last *committed* value, which may be old a millisecond later. For example, it says "1 console left" while another shopper is already paying for it. If you act on it, you get a lost update. The fix is an atomic statement.

**Edge cases and exceptions:**

- **One idle transaction stops the version store being cleaned.** In tempdb this affects the whole server instance. In the PVS it affects the whole database. Set an alert on the age of the oldest transaction (script 6).
- **"Read, then insert if missing" can break.** It used to work because the second reader waited. Now both read "missing". A unique constraint turns the duplicate into a clear error.

### Optimized locking: TID locking and lock after qualification

**In plain English:** a writer keeps one lock on its own transaction, instead of one lock for each changed row. It stamps each row with its transaction ID. Before it locks anything, the engine checks which rows really match the `WHERE`.

**The everyday comparison:** a restaurant. A party has twelve tables. Instead of a "Reserved" card on each table, the party wears one wristband, and each of its tables is marked with the number.

Lock after qualification is the host who checks the booking list *before* walking around the room. But two parties that want the same table still queue. And two parties that each hold the other's table are still stuck.

**Optimized locking** is a newer way of locking in the database engine. It is **always on in Azure SQL Database**. It is also a SQL Server 2025 feature. There you turn it on for each database, and it needs ADR. Check the current docs for the exact steps and for Managed Instance. It has two parts.

**1. Transaction ID (TID) locking.** With ADR, every row version already carries the ID of the transaction that last changed it. Optimized locking uses that:

- A writer still takes a row or page lock while it changes each row. But it **releases it right after the row is changed**, instead of holding it until commit.
- The only lock the writer holds until commit is **one exclusive lock on its own TID**.
- Another writer that wants the same row sees the row's TID. It waits on that TID lock instead of a row lock.

The result: a transaction that changes 6,200 rows holds about one long lock instead of 6,200. It uses less lock memory, and escalation is rare.

**2. Lock after qualification (LAQ).** Without it, an `UPDATE ... WHERE` takes a U lock on every row it *looks at*. Then it changes it to X on the rows that *match*. With LAQ (which needs RCSI):

- The engine checks the `WHERE` clause against the **latest committed version**, without taking locks.
- It locks only the rows that match.
- If a row changed in the meantime, it checks it again.

Fewer locked rows means fewer collisions between writers that scan the same range.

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

*Two writers on the same row still take turns, as they must. What is gone is the pile of row locks that each one held while doing other work.*

**Worked example: what LAQ saves.** Take the expiry `UPDATE dbo.InventoryReservations SET Released = 1 WHERE ExpiresAt < SYSUTCDATETIME() AND Released = 0`. Say it looks at 50,000 rows to find 6,200 (illustrative):

| | Without optimized locking | With TID and LAQ |
|---|---|---|
| U locks during the search | Up to 50,000, one at a time | None |
| Can it wait on a row it will not change? | Yes, if a checkout holds X there | No. It reads the committed version |
| Locks held until commit | 6,200 X | 1 TID lock |

The middle row is the less obvious gain. Without LAQ, a writer can be blocked by rows it never wanted to change.

What optimized locking does **not** do:

- **It does not stop deadlocks.** Transaction A changed row 1 and wants row 2. Transaction B changed row 2 and wants row 1. They wait on each other's TID locks. That is still a circle, and still error 1205. ShopScale's opposite-order deadlocks happened with optimized locking on.
- **It does not give its benefits to REPEATABLE READ or SERIALIZABLE.** Those levels must hold locks until commit. So the reservation service's `TransactionScope` turned the feature off for exactly the transactions that needed it most. LAQ is also skipped in some cases, such as with certain locking hints (check the current docs for the list).
- **It does not change Sch-M.** DDL still needs schema locks.
- **It does not remove lost updates** in "read, decide, write" code. You still need atomic statements or optimistic checks for that.

> **Interview tip:** when asked "does optimized locking fix deadlocks?", say: "It reduces blocking and lock memory, and LAQ removes many U-lock collisions, so some deadlocks disappear. But two transactions that change the same rows in opposite order still wait on each other's TID locks. Access order is still my job." Then say that it needs ADR and, for LAQ, RCSI.

> **Check the limits:** optimized locking changes **how long** locks are held and **how many**. It never changes **which** transactions conflict. Whether a transaction benefits depends on its isolation level and hints.

**Edge cases and exceptions:**

- **Deadlock graphs look different.** A waiting session may wait on a transaction resource, not a `KEY`. Find the row from the statement and its parameters. Home-made tools that read only `keylock` miss these (check the current docs for the XML).
- **One `HOLDLOCK` hint** makes access to that table SERIALIZABLE. Locks are held to commit, LAQ may be skipped, and the conversion deadlock problem comes back.

### Reading a deadlock graph

**In plain English:** when the engine breaks a deadlock, it records who held what, who wanted what, and who was stopped. That record shows the circle you need to fix.

**The everyday comparison:** a police officer's drawing after a crash at a road junction. One drawing explains one crash. A month of drawings that all show the same right turn tells you what to change.

But the graph shows each process's *last* statement, not the one that took its first lock. So you work out the earlier steps yourself.

A **deadlock graph** is an XML report. The engine writes it every time it stops a victim. Where to find it:

- **SQL Server and Managed Instance:** the built-in **`system_health`** Extended Events session saves `xml_deadlock_report` events in its ring buffer (a fixed-size memory area) and `.xel` files. No setup is needed. But old entries are overwritten, so on a busy server old deadlocks disappear.
- **Azure SQL Database:** create a **database-scoped Extended Events session** with the `sqlserver.database_xml_deadlock_report` event. Write it to a ring buffer or an event file in Azure Storage. You can also send the **Deadlocks** diagnostic category to Log Analytics.

Here is one of ShopScale's Black Friday deadlocks, made shorter. Rahul repeated it the next morning on a test copy with optimized locking turned off. The graph is easier to read that way. In production on Azure SQL Database, at least one side of the same circle shows as a wait on a transaction ID lock. It does not show as a `KEY` lock (check the current docs for the exact XML). The way you read it stays the same.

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

1. **Victim list.** Who was stopped (`process2a1`, the checkout). Look at `logused`: the victim used less log, so it was cheaper to roll back.
2. **Resource list.** This is the circle. Each resource says who **owns** it and in what mode, and who is **waiting** for it and in what mode. Here:
   - `process3f7` owns X on one key and waits for U on another.
   - `process2a1` owns X on that other key and waits for U on the first.
   - So there are two keys in `PK_Inventory`, held in opposite order.
3. **Process list.** For each process you see:
   - the **isolation level** (one is `serializable (4)`: the `TransactionScope` default),
   - the `waitresource`,
   - the `lockMode` it wanted,
   - the **statements** in `executionStack` and `inputbuf`.

   The input buffer shows the *last batch sent*. That may not be the statement that took the first lock. That one came earlier in the same transaction.
4. **Match the keys to rows.** You can match the hash in `KEY: 6:72057594045071360 (5c1d0b3e8a71)` with `%%lockres%%` (`SELECT Sku FROM dbo.Inventory WITH (NOLOCK) WHERE %%lockres%% = '(5c1d0b3e8a71)'`). Do it on a copy, not production, because it scans the table. Here the keys are SKU 77121 and SKU 77120.
5. **Rebuild the timeline.** Each process took its first lock in an earlier statement, then asked for the second. Write it in two columns, statement by statement, and the circle becomes clear. Checkout locked 77120 first (the console was added first). The reservation service locked 77121 first (highest SKU first). Then each asked for the other.

**Worked example: the timeline for this graph.** The `waittime` values (1,203 ms against 1,190 ms) confirm that the checkout started waiting first:

| Step | Checkout, `process2a1` | Reservation, `process3f7` (SERIALIZABLE) |
|---|---|---|
| 1 | Updates 77120 (first in cart): X on `9a4e…` | |
| 2 | | Updates 77121 (highest SKU first): X on `5c1d…` |
| 3 | Wants U on `5c1d…`: waits | |
| 4 | | Wants U on `9a4e…`: waits. **Circle** |
| 5 | Victim (`logused` 1,840 against 5,320). Error 1205 | Continues |

Amit looks at step 5. "So it was our checkout's fault?"

"No, your checkout was only cheaper," says Rahul. "The engine looks at priority and rollback cost. It never asks who started it."

The checkout was stopped, and the SERIALIZABLE transaction, which was the root cause, continued.

> **Check the limits:** one graph is one circle at one moment. It does not tell you how often it happens, which statement took the first lock, or who is at fault. And if the ring buffer has overwritten old entries, you are reading only a sample.

**Edge cases and exceptions:**

- **The same `spid` on several processes** with `exchangeEvent` resources means a parallel query deadlocked with itself. Fix the query plan, not the order.
- **`SET DEADLOCK_PRIORITY LOW`** makes a session the victim, whatever it costs. This is sensible for batch jobs, so that checkout survives.

> **Try this yourself:** in a test database, open two query windows. In the first, run `BEGIN TRAN; UPDATE dbo.Inventory SET Reserved += 1 WHERE Sku = 1;`. In the second, run `BEGIN TRAN; UPDATE dbo.Inventory SET Reserved += 1 WHERE Sku = 2;`. Then run the update for Sku 2 in the first window, and for Sku 1 in the second. One window gets error 1205 within about 5 seconds. Find its graph in your Extended Events session and go through the five steps.

### A systematic method for eliminating deadlocks

**The everyday comparison:** in 1854 a doctor in London marked cholera cases on a street map. He found them close around one water pump in Soho and had its handle removed. Grouping graphs by pairs of statements is like marking the cases on the map.

But deadlocks usually have several causes. The small "Other" group can hide one that only appears under higher load.

Deadlocks feel random. They are not. Every deadlock belongs to a **type** (class), and every type has a known fix. Rahul's method:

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

*Fix the type with the most deadlocks first. Retry is the safety net under every fix, never the fix itself.*

The types and their fixes:

| Type | What you see in the graph | Fix |
|---|---|---|
| **Opposite access order** | Two processes and two resources of the same kind. Each owns one and waits for the other | Change rows in the **same order** everywhere (sort by key before the loop). Or change many rows in one set-based statement |
| **Conversion** | Both own S (or U and S) on the same resource and want X | Use `UPDLOCK` on the read that comes before an update. Or put the check into the `UPDATE`'s `WHERE` and check `@@ROWCOUNT` |
| **Key-range** | `RangeS-U`, `RangeI-N` modes. `serializable` isolation | Do not use SERIALIZABLE unless you need it. Set `TransactionScope`'s isolation clearly. Use a unique constraint instead of "check then insert" |
| **Lookup (reader and writer)** | A `SELECT` holds S on a non-clustered key and waits for the clustered key. An `UPDATE` holds the clustered key and waits for the non-clustered one | A covering index (one with all the needed columns) so the reader never visits the clustered index. Or RCSI so the reader takes no S locks |
| **Escalation** | An `OBJECT` resource in the graph. Very large `logused` | Split the big statement into batches. Partition with `LOCK_ESCALATION = AUTO`. Avoid holding locks under strict isolation |
| **Parallelism** | `exchangeEvent` resources, same `spid` on several processes | Fix the plan (usually a missing index). `MAXDOP 1` for that query through a Query Store hint |
| **Foreign keys and cascades** | Hidden statements on child tables | Index foreign key columns. Avoid cascades on busy tables |

**Worked example: 1,140 graphs, three tickets** (using the illustrative shares from the pie chart):

| Type | Share | About | Ticket |
|---|---|---|---|
| Opposite access order | 46% | 520 | A shared helper that sorts lines by SKU |
| Conversion under SERIALIZABLE | 31% | 350 | One atomic check-and-reserve `UPDATE` |
| Key-range on reservation inserts | 17% | 195 | `ReadCommitted` set clearly in every `TransactionScope` |
| Other | 6% | 70 | Read again after each fix is released |

Each ticket removes a whole type, so the rate drops in clear steps. Read "Other" again after every fix. Removing big types changes the timing and can make a rare one more common.

> **Check the limits:** the goal is "rare, retried, invisible", not zero. Also, retries add waiting time. A 1205 after seconds of waiting, plus the pause before retry, can alone break a 300 ms p99 target.

**Edge cases and exceptions:**

- **Retrying the statement, not the transaction.** After 1205 everything is already rolled back. A T-SQL `CATCH` that runs only the failed `UPDATE` again commits half a transaction.
- **Retrying at two layers.** EF Core's 3 retries inside an HTTP pipeline's 3 retries is up to 16 runs for one click. Pick one layer ([Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter)).

> **Mini-challenge:** week 3 brings a new type:
> - A portal `SELECT` at `repeatable read (3)` holds S on an `IX_Inventory_MerchantId` key (which includes `Reserved`) and waits for `PK_Inventory`.
> - A reservation `UPDATE` holds X on that `PK_Inventory` key and waits for the `IX_Inventory_MerchantId` key.
>
> Which type is it, and what are two fixes?

<details><summary>Answer</summary>

It is the **lookup** type. The reader goes to the non-clustered index and then the clustered one. The writer updates the clustered index and then the index that includes `Reserved`.

- Fix one: a **covering** index for the portal query.
- Fix two, cheaper and wider: find out why it runs at REPEATABLE READ and run it at READ COMMITTED (RCSI), so it takes no S locks.

</details>

Then **always** add a safe retry. Error 1205 means "nothing happened, please try again". Retrying is correct if two things are true:

- The transaction is **idempotent**: running it twice cannot charge twice or reserve twice.
- Retries are limited and spread out with jitter (a small random delay).

EF Core's SQL Server retrying execution strategy treats 1205 as a temporary error. But for a transaction you start yourself, it only retries if you run the whole transaction inside the strategy's delegate (function).

> **Aha!** Most teams try to fix deadlocks one at a time, and each fix only moves the problem. The big step is grouping them. Of ShopScale's 1,140 Black Friday deadlocks, 94% came from three types. So three changes removed almost all of them.

### How ShopScale fixed Black Friday

The changes, in the order they were released:

1. **Retry 1205 in checkout** (02:15 on the night). Three attempts with growing pauses and jitter, with the whole transaction inside EF Core's execution strategy. The checkout transaction already had an idempotency key (a unique ID) for each order, so a retry could not reserve twice. Errors seen by shoppers dropped to almost zero, although the deadlocks continued.
2. **Set the isolation level in the reservation service** (next day). `TransactionScope` now always gets `IsolationLevel.ReadCommitted` (which runs as RCSI in Azure SQL Database). That brought back optimized locking's benefits, removed the key-range deadlocks and stopped the expiry job escalating.
3. **One atomic statement for "check and reserve"** (week 1). Instead of `SELECT` then `UPDATE`, the service runs a single `UPDATE ... WHERE OnHand - Reserved >= @qty` and checks the row count. There is no read lock to change to X, and no lost update.
4. **Same access order** (week 1). Both checkout and the reservation service now sort cart lines by `Sku` before reserving. A shared helper does the sorting, so a third team cannot bring back the old order.
5. **Expiry in batches** (week 1). The job releases at most 2,000 reservations per transaction, in a loop, with a short pause between batches. It never gets near the escalation limit.
6. **RCSI on the on-premises warehouse** (next maintenance window). Finance's reports stopped blocking the order feed. Rahul first set the size of tempdb for the version store.

At the next big sale, a month later, there was less than one deadlock an hour, and no shopper saw one.

| Measure | Black Friday night | The next sale |
|---|---|---|
| Deadlocks | About 30 a minute. 1,140 by 01:30 | Less than one an hour |
| Deadlock errors seen by shoppers | 4% of checkouts | None |
| Expiry job | 6,200 rows in one SERIALIZABLE statement, escalated | Batches of 2,000 at READ COMMITTED |

The retry was released first because it was the only change that was safe at 02:15. It touched one code path, used an idempotency key that already existed, and did not need the team to understand the causes yet. Every later fix removed a cause.

### Stuck readers, forgotten transactions and orphaned locks

Three problems look like "the database is slow", but the cause sits outside the query that waits.

**Old row versions fill the disk.** With row versioning, one open transaction stops the clean-up of every newer version, even if it blocks nobody. So no blocking alert fires while storage or tempdb grows. Look for the oldest active transaction, not for the longest query. `sys.dm_tran_database_transactions` shows when each one began. End it after you know who owns it, watch clean-up catch up, and alert on transaction age.

**A client that reads slowly.** The wait `ASYNC_NETWORK_IO` means the server has rows ready, and the application isn't taking them. The query keeps its locks while it waits. The causes are usually a huge result, slow work for each row inside the read loop, or a busy client machine. Read the rows first, close the reader, then do the work. Return fewer rows and columns. Remember that `TransactionScope` uses Serializable by default, which holds locks much longer.

**Orphaned distributed transactions.** A transaction across two databases has a coordinator that says "commit" or "roll back" at the end. If it dies after a database has promised, that database must wait, and keeps its locks. These locks show under session ID -2. Find the unit of work ID (the transaction's global name) in `sys.dm_tran_locks`:

```sql
SELECT DISTINCT request_owner_guid
FROM   sys.dm_tran_locks
WHERE  request_session_id = -2;
```

Don't guess the outcome. Check the coordinator's records or the other database first. Then resolve it with `KILL 'the-id' WITH COMMIT` or `WITH ROLLBACK`. A wrong choice leaves the two databases disagreeing. To prevent it, avoid transactions across databases where you can, for example with an [outbox](#messaging-outbox).

### Releasing a backlog without slowing every job

Sometimes many jobs wait at once. A blocker ends, a system comes back, or someone releases held work. Starting everything together feels fast, but it often isn't.

Think of a single supermarket till. If forty people push forward at once, nobody pays sooner.

The jobs share processors, disk, log writing and locks. When too many run together, they queue for these things. Each job then holds its own locks longer, which makes the others wait more. All of them finish late, including the one you needed first.

Work through it in this order:

1. Ask what has a deadline, and what the deadline is. A morning price file matters more than a monthly report.
2. List what each urgent job needs before it can start. This is the **critical chain**.
3. Run that chain first, a few jobs at a time.
4. Watch waits and run time. Add more jobs only while total work per minute still rises.
5. Hold the rest, and tell their owners when they will run.

This table shows one release plan, with numbers for illustration.

| Group | Deadline | Run at once |
|---|---|---|
| Stock and prices | 08:00 | 4 |
| Order summaries | Midday | 2 |
| Archive jobs | Tonight | 0 until the others finish |

Before you release, check that each job is safe to run late and safe to run twice. Some jobs use "today's date" and now work on the wrong day.

The mistake is to order the queue by arrival time. The oldest job is not always the most useful one. Write the priority list in a calm week, so nobody has to invent it at night.

### One hot row: when everybody changes the same line

Some rows belong to everyone: the balance of a big merchant, the account that pays all salaries, a "fees" account. Every payment changes the same line, and only one transaction at a time may do that.

**An everyday example:** a village has one guest book and one pen. It doesn't matter how many people can write. They queue for the pen.

So the speed limit is simple: one second divided by the time each transaction holds the lock. These numbers are for illustration.

| What happens while the row is locked | Lock held | Most changes a second |
|---|---|---|
| Only the update and the commit | 2 ms | 500 |
| Three more trips between app and database | 20 ms | 50 |
| A call to another company | 400 ms | 2 to 3 |

More servers don't help. They only make the queue longer, and waiting requests then use up the connection pool.

Work in this order:

1. **Hold the lock for less time.** Do checks and calls before the transaction. Change the shared row last, and commit at once.
2. **Don't change the row at all.** Insert one new line for each payment, and add them up later. Inserts don't wait for each other in the same way.
3. **Split the row.** Keep ten part balances and pick one for each payment. The full balance is their sum.
4. **Collect.** Add up a few hundred changes and write them as one.

Ways 2 to 4 have a price: the exact total takes a little work to read. That's fine for a fees account. If a balance may never go below zero, one place must still decide, so use way 1 there or reserve money in parts.

Look at your list of accounts too. It was perhaps made for reports, but it also decides who must wait for whom.

**The mistake:** you buy a larger database. The queue is for one row, and one row doesn't get wider.

## Boundaries, trade-offs and anti-patterns

No approach is best for everything. Ask who has to wait, and what goes wrong if nobody waits.

### When to use it

- **RCSI** as the default for OLTP on SQL Server, as it already is in Azure SQL Database. It removes blocking between readers and writers without code changes.
- **SNAPSHOT** for reads with many statements that need one consistent view (reports, exports, matching jobs). If they also write, handle retries for error 3960.
- **SERIALIZABLE** only for a small, short transaction that must stop phantoms and write skew. First check that a unique constraint or an atomic statement cannot do the job.
- **`UPDLOCK`** for "read, then update the same row", when you cannot put the check inside the update.
- **`sp_getapplock`** to let only one run of a whole business operation happen at a time (one matching run per merchant), instead of hoping row locks do it. See [An application lock inside Azure SQL](#sd-coordination/h-an-application-lock-inside-azure-sql).
- **Optimized locking**: keep it on wherever it is available. In Azure SQL Database you have no choice, which is good.

### When NOT to use it

"The retry works, and no shopper sees an error," says Vikram on Saturday. "So we're done?"

"The shoppers are happy," says Kiran. "The database still does the same work twice."

- **Do not use `NOLOCK`** to fix blocking. It gives wrong answers (missing and repeated rows), not just uncommitted ones. Use RCSI.
- **Do not accept `TransactionScope`'s default.** Always pass `TransactionOptions` with a clear `IsolationLevel`.
- **Do not use SERIALIZABLE "to be safe".** It causes many more deadlocks and turns off optimized locking's benefits.
- **Do not turn off lock escalation everywhere** to hide a batching problem. You swap blocking for low lock memory.
- **Do not treat retries as the fix.** They hide deadlocks. They do not remove the wasted work or the delay.
- **Do not keep a transaction open across a network call** (a payment provider, a message broker, a user). Every lock it holds then waits for the slowest outside system. Use the outbox pattern ([Transactional outbox](#messaging-outbox)) to keep the database commit separate from sending the message.

### Hard boundaries and costs

"14 bytes for each row," says Ashok. "That I can pay."

"The bytes are cheap," says Rahul. "The expensive thing is one transaction that nobody closes. While it's open, the old copies must stay."

- **Row versions cost space and IO** (disk reads and writes). Every versioned row carries 14 extra bytes, and updates write a copy to the version store (tempdb, or the PVS under ADR). Long transactions stop cleanup. So one forgotten open transaction can fill tempdb or grow the PVS.
- **RCSI does not stop lost updates or write skew.** Only atomic statements, optimistic checks, SERIALIZABLE or application locks do.
- **SNAPSHOT turns conflicts into error 3960.** The application must catch it and retry. Nothing waits, but work is thrown away.
- **Escalation happens at about 5,000 locks per object per statement.** It goes to the table (or partition with `AUTO`), never to pages.
- **The lock monitor checks about every 5 seconds** by default. So a deadlock can make a request wait several seconds before it fails. For example, a shopper taps "Pay", watches the little wheel turn for 5 seconds, and only then gets the error.
- **Optimized locking needs ADR, and LAQ needs RCSI.** Its benefits do not apply under REPEATABLE READ or SERIALIZABLE.
- **Sch-M blocks everyone**, including RCSI readers. Changing table design while the system is running is the subject of [Chapter 9](#db-schema-migrations).
- **Distributed transactions across databases or services** hold locks until the slowest one finishes. For example, if a payment service needs 6 seconds, the stock row stays locked for 6 seconds. Prefer sagas (a chain of small transactions with undo steps). See [Transactions: from ACID to sagas](#services-resilience/h-transactions-from-acid-to-sagas).

> **Mini-challenge:** pick the tool.
> - (a) Finance's month-end export of 12 queries must add up exactly without blocking the feed.
> - (b) Only one matching run per merchant at a time, across several tables.
> - (c) Reserve stock without selling too much.
> - (d) A Cosmos DB cart edited from two devices must never lose an item.

<details><summary>Answer</summary>

- (a) A read-only **SNAPSHOT**.
- (b) **`sp_getapplock`** on the merchant ID. It lets only one run of the business operation happen at a time.
- (c) One **atomic `UPDATE`** with a row-count check.
- (d) An **ETag with `If-Match`**. Apply the change again when you get 412.

</details>

## Cross-engine comparison

**In plain English:** all three engines let many people change the same data at once, but you pay in different ways. SQL Server mostly makes you wait. PostgreSQL keeps old copies. Cosmos DB makes you notice the clash and try again.

**The everyday comparison:** three ticket offices on a sold-out night. One holds your seat while you decide (locks). One shows you a seat plan from a moment ago and checks again when you pay (versions).

One has no queue, and the counter rejects your ticket if the seat was sold after you picked it up (optimistic concurrency).

| Topic | Azure SQL / SQL Server | PostgreSQL | Cosmos DB for NoSQL |
|---|---|---|---|
| **Default isolation** | READ COMMITTED. In Azure SQL Database it works as **RCSI**. In SQL Server it uses locks unless RCSI is turned on | READ COMMITTED, always with an MVCC (many versions) snapshot for each statement | Writes to one item are atomic. What reads promise is set by the **consistency level** (Session by default) |
| **Do readers block writers?** | No under RCSI or SNAPSHOT. Yes under locking READ COMMITTED and stricter | Never | Never |
| **Where old versions live** | tempdb version store, or the persistent version store with ADR | In the table itself, as dead tuples (old rows) until vacuum (cleanup) | Not visible to you. The change feed can show versions |
| **Where row locks are stored** | Lock manager in memory. TID lock with optimized locking | In the row header (`xmax`), so no lock memory per row | No locks across requests |
| **Lock escalation** | Yes, about 5,000 locks per object per statement | **No** | Does not apply |
| **Snapshot isolation** | SNAPSHOT. Conflict error 3960 | REPEATABLE READ is snapshot isolation. Conflict error 40001 | Does not apply across documents |
| **True serializable** | Key-range locking (pessimistic, locks first) | **Serializable snapshot isolation** (optimistic, stops with 40001) | Transactional batch or stored procedure inside **one logical partition** |
| **Deadlock detection** | Lock monitor, about every 5 seconds. Error 1205 | After `deadlock_timeout` (1 second by default). Error 40P01 | No deadlocks. Conflicts return **412 Precondition Failed** |
| **Lost-update protection** | Atomic `UPDATE`, `UPDLOCK`, `rowversion` checks | Atomic `UPDATE`, `SELECT ... FOR UPDATE`, version columns | **ETag** with `If-Match`, or a conditional patch |

Amit stops at the row about deadlocks. "Cosmos DB has none. So let's move the checkout there!"

"The clash comes with you," says Vivek, who runs the carts on Cosmos DB. "It's just called 412, and your own code has to decide what happens next."

### PostgreSQL: versions in the table, locks in the row

**In plain English:** PostgreSQL never writes over a row. An update writes a new copy. Row locks live in the row itself, so there is nothing to escalate.

**The everyday comparison:** a whiteboard that nobody wipes. You write the new number underneath with the time, and a sticky note says "Nisha is changing this". But someone must wipe the board (VACUUM). One reader who stands there for eleven days stops all wiping: that is the crisis in [Chapter 5](#db-postgres-mvcc).

PostgreSQL's MVCC keeps every row version **in the table**. An update writes a new tuple (row version). It marks the old one with the updating transaction's ID in `xmax`.

A reader's snapshot decides which tuple it can see. So readers and writers never block each other. It is also why long transactions cause bloat (wasted space in the table) instead of a full version store. [Chapter 5](#db-postgres-mvcc/h-mvcc-every-row-is-a-stack-of-dated-photographs) tells that story.

Row locks work the same way. A `SELECT ... FOR UPDATE` writes the locker's transaction ID into the row's header.

- There is no entry per row in a shared lock table. So **there is no lock escalation** and no 5,000-lock limit.
- The cost is that taking a row lock changes the page (it is a write).
- Waiting for a row lock means waiting on the holder's **transaction ID**. This is the same idea as SQL Server's optimized locking, many years earlier.

PostgreSQL has more detailed row lock modes than SQL Server:

| Mode | Taken by | Blocks |
|---|---|---|
| `FOR KEY SHARE` | Foreign key checks | Only deletes and key changes |
| `FOR SHARE` | You ask for it | Any update |
| `FOR NO KEY UPDATE` | A plain `UPDATE` that does not change a key | Other updates, not foreign key checks |
| `FOR UPDATE` | You ask for it, `DELETE`, or an `UPDATE` that changes a key | Everything except plain reads |

`SKIP LOCKED` and `NOWAIT` change what happens when a row is already taken: skip it, or fail at once. `SKIP LOCKED` is the standard way to build a work queue in PostgreSQL. It is how **Nisha** would build ShopScale's expiry job on the ledger (money records) side.

Each worker takes a batch of expired rows that are not locked, and never waits for another worker.

**Worked example.** Three such workers face 5,000 expired holds (illustrative). Worker 1 locks holds 1 to 2,000. Worker 2 skips those and locks 2,001 to 4,000.

Worker 3 takes the rest. Nobody waits. Without `SKIP LOCKED`, workers 2 and 3 would queue behind worker 1, then find its rows no longer match. That is three workers doing one worker's job.

Isolation is also different:

- **READ COMMITTED** takes a new snapshot for each statement. If an `UPDATE` finds a row that another transaction is changing, it waits. Then it checks the `WHERE` clause again against the new version. This is very like LAQ.
- **REPEATABLE READ** is snapshot isolation for the whole transaction. Writing a row that changed since the snapshot fails with **40001** (serialization failure). The application must retry.
- **SERIALIZABLE** is **serializable snapshot isolation (SSI)**. It runs like REPEATABLE READ. It records who read and wrote what, using predicate locks (`SIRead`) that never block anyone. If it sees a pattern that could cause write skew, it stops one transaction with **40001**. It is optimistic serializable, while SQL Server's is pessimistic.

Deadlocks still happen in PostgreSQL, for the same reasons (opposite order is the usual one). A waiting session checks for a circle after `deadlock_timeout`, 1 second by default. The victim gets **40P01**. The server log has the details. Set `log_lock_waits = on` to also log waits longer than `deadlock_timeout`.

> **Check the limits:** no escalation does not mean locks are free. A row lock writes to the page, so `FOR UPDATE` over a million rows is a million-row write. Shared row locks held by several transactions need a **multixact** (a group ID), which has its own wraparound limit (check the current docs). And under SERIALIZABLE, 40001 is a normal result that your code must retry.

**Edge cases and exceptions:**

- **`SKIP LOCKED` is for queues, never for reads.** Locked rows just disappear from a report or a balance check.
- **Two clocks:** `lock_timeout` (SQLSTATE `55P03`) covers only lock waits. `statement_timeout` covers the whole statement. Add `idle_in_transaction_session_timeout` for forgotten transactions.

### Cosmos DB: optimistic concurrency with ETags

**In plain English:** nobody waits. Every item has a version tag. You save "only if the tag is still the one I read". If not, you read again and try again.

**The everyday comparison:** a wiki that says "someone edited this page since you opened it". But a wiki always checks. Cosmos DB checks only if you send `If-Match`. Without it, the last writer wins and nobody is told.

Cosmos DB never holds a lock across requests. Every item has a system property **`_etag`**, which changes on every write. To update safely:

1. Send the ETag you read, with an **`If-Match`** condition.
2. If someone else wrote the item in between, the write fails with **412 Precondition Failed**.
3. Read again and retry.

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

*Nobody waits and nobody deadlocks. The cost moves to retries, which are cheap when clashes are rare.*

**Worked example.** A added a controller and B added a headset. In the diagram, B's retry reads cart `u-81` again. It applies *its own change*, the headset, to A's newer version.

If B had not sent `If-Match`, its write would have replaced A's and the controller would be gone. That is exactly the bug behind Vivek's goal of carts that never lose an item.

> **Check the limits:** an ETag protects **one item**. It does not protect a second item you read to make a decision (that is write skew again). On one very busy item, such as a doorbuster stock document, optimistic concurrency becomes a flood of 412s. Switch to a conditional patch or split the counter. Do not just retry harder.

**Edge cases and exceptions:**

- **A 412 means "clash" for an ETag, but "filter failed" for a conditional patch.** For stock, that means sold out. If you retry it, you create your own outage.
- **Retry the change you want, not the whole document.** Sending your old document again with the new ETag is the same lost update with more steps.

For changes to many items, a **transactional batch** or a **stored procedure** gives ACID behaviour with snapshot isolation. It works only for items in **one logical partition** (with limits on operations and size; check the current docs).

That is a strong reason to choose a partition key that keeps items you change together in one partition. [Chapter 7](#db-cosmos-partitioning) and [Chapter 8](#db-cosmos-modeling) cover this.

For counters such as stock, a **conditional patch** with a filter condition (`FROM c WHERE c.available >= 2`) checks and subtracts in one atomic request. It is the same idea as the atomic `UPDATE` in SQL.

> 🔗 **Deep dive:** ETags are a general pattern that solves the lost-update problem. See [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) and [Optimistic concurrency with Cosmos DB ETags](#sd-coordination/h-optimistic-concurrency-with-cosmos-db-etags). Consistency levels are about replicas (copies), not about writers at the same time. They are in [Chapter 8](#db-cosmos-modeling).

The three engines make the same choice in different ways:

- **SQL Server** waits (locks) by default and lets you get more work done at once by using versions.
- **PostgreSQL** reads versions by default and locks only what it writes, with optimistic serializable on top.
- **Cosmos DB** never waits and makes you handle clashes yourself.

A system that uses all three, like ShopScale, needs a written rule for each one about what "the last console" means.

> **Mini-challenge:** one console is left, and two shoppers buy at the same moment. You use an atomic `UPDATE ... WHERE OnHand - Reserved >= 1` in Azure SQL and in PostgreSQL, and a conditional patch with `FROM c WHERE c.available >= 1` in Cosmos DB. What does the loser's code see?

<details><summary>Answer</summary>

- Azure SQL: it waits on the winner's TID lock, LAQ checks again, **0 rows**.
- PostgreSQL: it waits on the row lock, checks the new version again, **`UPDATE 0`**.
- Cosmos DB: no wait, **412** from the failed filter.

The Cosmos DB code must read that 412 as "sold out", not "retry".

</details>

## Scripts and Azure tuning

These scripts show who blocks whom, capture deadlocks and set up safe retries.

> [!WARNING]
> Code using TransactionScope gets SERIALIZABLE by default. Set the isolation level yourself.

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

A head blocker is the session at the front of the queue. Look for one with `status = sleeping` and `open_transaction_count > 0`. That is an application that started a transaction and left it. This is the most common blocking chain of all.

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

A session with thousands of `KEY` locks on one object is about to escalate. An `OBJECT` lock in `X` mode on a busy table is an escalation that has already happened.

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

A ring buffer is lost on failover and holds only a limited number of events. For a sale weekend, use an `event_file` target in an Azure Storage container, so that every graph is kept.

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

(`#released` is a temporary table with `Sku int, Quantity int` columns, created before the loop.) Several runs of the job can work side by side. `READPAST` lets them skip rows that another run has locked. `ORDER BY Sku` keeps the same access order as checkout.

Read `@@ROWCOUNT` **right away** after the `UPDATE`. Statements such as `SET`, `PRINT` and `BEGIN TRANSACTION` reset it. A harmless-looking line in between would make every reservation "insufficient stock".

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

With retries turned on, a `BeginTransactionAsync` *outside* `strategy.ExecuteAsync` throws an `InvalidOperationException`. This stops you replaying half a transaction. Also, if the connection is lost during commit, you do not know if it succeeded.

The strategy runs the delegate again. The order's idempotency key, under a unique index, makes the second run fail safely instead of reserving twice.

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

A PL/pgSQL helper for serializable retries belongs in the application, not the database, because the whole transaction must be run again. The application catches SQLSTATE `40001` and `40P01` and runs it again.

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

Send the **Deadlocks** and **Blocks** diagnostic categories to Log Analytics (the category names exist; the column names show only the general shape, check the current docs):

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

*The dates are stand-ins on a made-up calendar. The order matters: stop the errors shoppers see, then remove each type of deadlock, then prove it under load.*

### Production checklist

- [ ] RCSI is on for every OLTP database (it is by default in Azure SQL Database), and for SQL Server copies that serve reports.
- [ ] Every `TransactionScope` sets a clear isolation level. SERIALIZABLE needs a design review.
- [ ] Optimized locking is confirmed on (Azure SQL Database) or planned (SQL Server 2025, with ADR).
- [ ] A deadlock capture session (Extended Events to a file, or the Deadlocks diagnostic category) runs on every production database, and keeps at least 30 days.
- [ ] A weekly report groups deadlocks by pairs of statements. The top type has an owner.
- [ ] Every flow that changes several rows of the same table sorts them by key first.
- [ ] "Check then change" logic is one atomic statement, or uses `UPDLOCK`, or an ETag check.
- [ ] Batch jobs process at most a few thousand rows per transaction.
- [ ] No transaction stays open across an HTTP call, a message send or user input.
- [ ] Retry these errors a limited number of times, with jitter, on idempotent operations: 1205 and 3960 (SQL Server), 40001 and 40P01 (PostgreSQL) and 412 (Cosmos DB).
- [ ] Alerts exist for head blockers older than 30 seconds, growth of the version store or PVS, and the age of the oldest active transaction.

## War stories

These short stories show what went wrong elsewhere. Each one ends with a lesson you can reuse.

> **War story:** *The `NOLOCK` that counted money twice.* A finance report used `WITH (NOLOCK)` "for speed". During a busy hour, an index rebuild and many inserts split pages while the report was scanning. Some rows were read twice. Revenue for the day came out 3% too high, and the number reached a report for the board before anyone checked. **Lesson:** `NOLOCK` is not "dirty but fast". It can simply be wrong. RCSI gives you reads that do not block and are also correct.

> **War story:** *The transaction that went to lunch.* An admin tool opened a transaction, updated one customer row, then showed a box asking to confirm. The user went to lunch and left the box open. Every checkout for that customer's region queued behind the row lock, then behind each other. The head blocker showed `sleeping` with one open transaction. **Lesson:** never keep a transaction open while waiting for a person. Look for `sleeping` head blockers first. They are almost always this.

> **War story:** *Escalation on the archive job.* A nightly archive job deleted one day's rows from a table of 2 billion rows in one statement. It escalated to a table lock. It blocked the morning batch in another time zone for 25 minutes. The team turned escalation off. The next night, low lock memory slowed the whole server instead. **Lesson:** delete in batches (or switch out a partition). Turning off escalation only moves the cost to a place that is harder to see. Partition switching is one of the tools in [Chapter 6](#db-postgres-scale) and [Chapter 9](#db-schema-migrations).

## Interview corner

These are short versions. For the full answers with follow-up questions, see the interview bank. [Interview bank · Tier 1](#db-interview-tier1) has isolation basics. [Interview bank · Tier 2](#db-interview-tier2) covers MVCC and RCSI in depth. [Interview bank · Tier 3](#db-interview-tier3) covers finding the causes of deadlocks.

**Q1. What's the difference between blocking and a deadlock?**

Blocking is a queue. B waits for a lock that A holds, and continues when A commits. A deadlock is a circle.

A waits for B and B waits for A, so nobody can continue. SQL Server's lock monitor finds circles (about every 5 seconds by default). It stops the cheapest victim with error 1205, and the other transaction continues.

You fix blocking by making the work at the front of the queue shorter. You fix deadlocks by removing the circle, usually with the same access order, the right index or a less strict isolation level.

**Q2. Why does SQL Server have an update (U) lock?**

To stop conversion deadlocks. If updates searched with S locks and then changed to X, two sessions could both hold S on a row and both wait to change. U works with S but not with another U. So the second updater waits before it holds anything.

You bring the problem back if you read with a plain `SELECT` under REPEATABLE READ or SERIALIZABLE and then update. The fix is `UPDLOCK` on the read, or one atomic `UPDATE`.

**Q3. RCSI vs SNAPSHOT isolation: what's the difference, and where do the versions live?**

- RCSI takes a snapshot for each statement. It replaces locking READ COMMITTED with no code changes.
- SNAPSHOT takes one snapshot for each transaction. Sessions must choose it. Clashing updates fail with error 3960.

Both keep old row versions. They are in tempdb's version store in SQL Server. When ADR is on, as it is in Azure SQL Database, they are in the persistent version store inside the user database. Both add 14 bytes to versioned rows. Long transactions stop old versions being cleaned up.

**Q4. Optimized locking is on. Can you still get deadlocks?**

Yes. With TID locking, a writer holds one TID lock instead of many row locks. With LAQ, the engine checks the condition on committed data before locking.

So blocking, lock memory and escalation all drop. But two transactions that change the same rows in opposite order still wait on each other's TID locks. And under REPEATABLE READ or SERIALIZABLE, locks are held as before, so those transactions get no benefit.

**Q5. Walk me through how you'd eliminate deadlocks on a busy system.**

1. Capture every graph (Extended Events to a file, or the Deadlocks diagnostic category in Azure).
2. Group them by pairs of statements and by resource, because most deadlocks come from a few types.
3. Read one graph for each type: victim, resource list (owners and waiters), isolation levels, statements.
4. Name the type: opposite order, conversion, key-range, lookup, escalation or parallelism.
5. Fix the type: sort the keys, use `UPDLOCK` or an atomic statement, remove SERIALIZABLE, add a covering index, use smaller batches, or fix the plan.
6. Add a limited number of retries with jitter for 1205, on idempotent transactions.
7. Then watch the rate for each type, so you can see if a problem comes back.

## Check your understanding

**1. The 5,000-lock threshold is counted per what, and why did the expiry job cross it only on Black Friday?**

<details><summary>Answer</summary>

It is counted per statement and per object. Normally the job changed a few dozen rows. At 00:40 it changed 6,200. The default SERIALIZABLE level of `TransactionScope` kept every lock instead of releasing them.

</details>

**2. Two RCSI checkouts both read 1 console left, then both run `UPDATE ... SET Reserved = Reserved + 1 WHERE Sku = 77120`. What happens?**

<details><summary>Answer</summary>

Both succeed, and `Reserved` goes up by 2. No write is lost, but the check used old data, so you oversold. Put the check in the `WHERE` and check the row count.

</details>

**3. A 20-minute month-end report must agree with itself and never block the feed. RCSI, SNAPSHOT or `NOLOCK`?**

<details><summary>Answer</summary>

Read-only SNAPSHOT. With RCSI the queries see different moments. `NOLOCK` can count rows twice. Watch how much the version store grows while the report runs.

</details>

**4. Three ways "retry on 1205" makes things worse?**

<details><summary>Answer</summary>

- Retrying only the statement.
- Retrying a transaction that also did something outside the database, such as charging a card.
- Retrying at two layers, which multiplies the number of attempts.

</details>

**5. Nisha needs parallel workers for expired holds and a balance check before a payout. Where does `SKIP LOCKED` belong?**

<details><summary>Answer</summary>

Only in the workers. In the balance check it would silently leave out locked rows. The payout would then be decided on a total that is not complete.

</details>

## Key takeaways

1. **Isolation costs either waiting (locks) or storage (versions).** Choose which one you pay, on purpose.
2. **S, U and X, plus intent locks above them.** U exists to stop conversion deadlocks. Intent locks make table-level checks cheap.
3. **Escalation happens at about 5,000 locks per object per statement.** Split big changes into batches. Do not hide the problem by turning it off.
4. **RCSI is the right default for OLTP**, and it is on by default in Azure SQL Database. It does not stop lost updates. Atomic statements do.
5. **Versions live in tempdb, or in the persistent version store with ADR.** Long transactions stop cleanup in both.
6. **Optimized locking (TID plus LAQ) is always on in Azure SQL Database.** It reduces blocking and escalation. But it cannot fix opposite access order, and SERIALIZABLE turns off its benefits.
7. **Never accept `TransactionScope`'s SERIALIZABLE default.**
8. **Read deadlock graphs in this order: victim, resources, processes, keys and timeline.** Then group them into types and fix the type.
9. **Retry 1205, 40001, 40P01 and 412 safely**, on idempotent operations, as a safety net under real fixes.
10. **PostgreSQL stores row locks in the row (no escalation) and offers optimistic serializable. Cosmos DB never locks and uses ETags.**

## Next steps

- [Chapter 5 · PostgreSQL architecture, MVCC and vacuuming](#db-postgres-mvcc)
- [Chapter 3 · Reading execution plans and killing performance killers](#db-execution-plans)
- [Interview bank · Tier 1, indexing, plans, isolation and NoSQL basics](#db-interview-tier1)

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
- Books and posts: Kalen Delaney, *SQL Server Concurrency: Locking, Blocking and Row Versioning* (Redgate). Alex Petrov, *Database Internals* (O'Reilly, 2019). Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapter 7. Also Brent Ozar's and Erik Darling's posts on blocking and deadlocks, in general terms
