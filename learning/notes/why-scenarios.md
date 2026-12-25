---
title: Ch 20 · The money dashboard, 27 situations
track: Why This Service?
date: 2026-12-25
summary: One finance dashboard over 90 million payment rows, and 27 things that go wrong with it. For each one you get the weak answer, the strong answer, SQL or C# that is safe to run twice, and the number to watch.
---

An interviewer says: "The dashboard is slow." You fix it. Then the interviewer says: "Now the totals are wrong." This page is that talk, in 27 steps. The same six ideas come back again and again.

## Learning objectives

After reading this page, you'll be able to:

- Find out why a query is slow, before you change anything
- Keep totals fresh without reading 90 million rows
- Update a total so that duplicates, wrong order and a crash can't break it
- Repair, rebuild and switch a table while people use it
- Protect money when a payment, a region or a release fails
- Name one number to watch for each situation

## In short

A total is safe when two things are true. Each event is counted **once**, because a unique key stops the second copy. And "I have seen this event" is saved in the **same database transaction** as the new total.

Speed comes from reading less, not from bigger servers. So look at the plan first, then make the rows fewer, then add machines.

Read a situation, say your answer aloud, then read on.

## The dashboard and its tables

Mango Basket sells groceries in 11 cities. Finance looks at money by city, seller and day. "We have 90 million payment rows," says Rahul, who looks after the data. "And everybody wants the total in two seconds."

"Why not a bigger database?" asks Rohan.

"That's a good interview question," says Kavita. "Let's break this dashboard 27 times, and you tell me."

All story numbers are invented. This is the way of the money:

```mermaid
flowchart TB
  A["Order API"] -->|"one transaction"| B["Order tables and Outbox"]
  B --> C["Relay"]
  C --> D["Service Bus queue"]
  D --> E["Consumer, batches of 100"]
  E -->|"one transaction"| F["PaymentEntry and DailyTotal"]
  F --> G["Redis"]
  G --> H["Dashboard"]
  D -.->|"after too many tries"| I["Dead-letter queue"]
```

Two tables do the work. `PaymentEntry` is a list of facts, where rows are added and never edited. `DailyTotal` is the small table that the dashboard reads.

```sql
CREATE TABLE dbo.PaymentEntry (
  EntryNo   bigint IDENTITY PRIMARY KEY,
  EventId   uniqueidentifier NOT NULL UNIQUE,  -- one event can come in only once
  PaymentId bigint        NOT NULL,            -- a reversal has the same PaymentId
  PaidOn    date          NOT NULL,
  CityId    smallint      NOT NULL,
  SellerId  int           NOT NULL,
  Amount    decimal(19,2) NOT NULL             -- a reversal is negative
);
CREATE TABLE dbo.DailyTotal (
  PaidOn date, CityId smallint, SellerId int,
  Slot tinyint,                                -- explained in situation 8
  Amount decimal(19,2) NOT NULL, Entries int NOT NULL,
  PRIMARY KEY (PaidOn, CityId, SellerId, Slot)
);
```

A **reversal** cancels an earlier payment. It's a new row with a minus, not a change of the old row.

## Part A · Slow queries

### 1. Fifteen seconds, and you can't rewrite the application

**Situation.** The application is nine years old. A stored procedure adds up 90 million rows for each page view. It takes 15 seconds, and finance wants under 8.

**Weak answer.** "I'd add indexes and move to a bigger server."

**Strong answer.** Measure first. Query Store keeps old queries and plans. The actual plan shows which step reads the most rows. Wait statistics show if the query waits for disk, CPU or locks.

Then work from cheap to expensive, and measure after each step:

1. Correct the filter. `WHERE YEAR(PaidOn) = 2026` hides the column from the index. Write a range of dates.
2. Refresh old statistics, because the optimizer plans with them.
3. Add a **columnstore index**. It stores the table by column and compressed, which suits sums over many rows. Each insert then also updates this copy, so measure the writes too.
4. Read a summary table inside the same procedure. The old application doesn't notice.

```sql
CREATE NONCLUSTERED COLUMNSTORE INDEX ncci_Entry
ON dbo.PaymentEntry (PaidOn, CityId, SellerId, Amount);
```

Partitioning helps only when the query filters on the partition column.

**Watch:** rows read divided by rows returned.

### 2. It was 2 seconds, now it's 8

**Situation.** The code is the same. The dashboard query was fast last week.

**Weak answer.** "The data has grown, so we need more CPU."

**Strong answer.** Ask what changed, and when. In Query Store, compare the plan of last week with the plan of today. Usual reasons:

- A new plan, after a statistics update, a restart or an upgrade
- Old statistics, so the optimizer expects 1,000 rows and gets 3 million
- Blocking: the query waits for a lock and uses no CPU
- A new job or report on the same server
- More data, or a user who now asks for a longer period

```sql
SELECT p.plan_id, MAX(rs.last_execution_time) AS last_used,
       SUM(rs.avg_duration * rs.count_executions)
         / SUM(rs.count_executions) / 1000 AS avg_ms    -- stored in microseconds
FROM sys.query_store_plan AS p
JOIN sys.query_store_runtime_stats AS rs ON rs.plan_id = p.plan_id
WHERE p.query_id = 42
GROUP BY p.plan_id;
```

If a new plan is guilty, force the old plan with `sp_query_store_force_plan`. That's first aid. Then find the reason.

**Watch:** duration and CPU time together. Long duration with little CPU means waiting, not working.

### 3. All orders of one customer, fast for some and slow for others

**Situation.** `SELECT * FROM Orders WHERE CustomerId = @c` on 10 million rows. A family needs 0.1 seconds. The hotel kitchens, with 300,000 orders each, need 9 seconds. There is an index on `CustomerId`.

**Weak answer.** "The index is broken. I'd rebuild it."

**Strong answer.** The index finds the rows, but `SELECT *` needs all columns. So SQL Server goes back to the table once for each row. That's called a **key lookup**. 300,000 of them are slow.

The second reason is **parameter sniffing**. SQL Server makes the plan for the first customer it sees and keeps it for the next ones. A plan for 40 rows is bad for 300,000, and the other way round.

Nobody reads 300,000 orders on one screen, so change the question.

```sql
CREATE INDEX ix_Orders_Customer
ON dbo.Orders (CustomerId, PlacedAt DESC) INCLUDE (Total, Status);

SELECT TOP (50) OrderId, PlacedAt, Total, Status
FROM dbo.Orders
WHERE CustomerId = @c
ORDER BY PlacedAt DESC;
```

Now the index has everything (`OrderId` is the clustered key, so it's inside). Each customer costs about 50 rows, large or small.

If you really need all rows: `OPTION (RECOMPILE)` makes a new plan each time, which costs CPU. SQL Server 2022 and Azure SQL can keep several plans for one query, from compatibility level 160 (Parameter Sensitive Plan optimization). Check also that the parameter has the type of the column.

**Watch:** logical reads for a small and a large customer, side by side.

## Part B · Totals that stay fresh

### 4. Fast and up to date at the same time

**Situation.** New payments arrive all day. The dashboard must answer quickly, and the totals must be current.

**Weak answer.** "I'd calculate the totals every night."

**Strong answer.** First ask: "How old may the number be?" Then choose:

| Design | How fresh | What it costs | Choose it when |
|---|---|---|---|
| Closed days from `DailyTotal`, today from `PaymentEntry` | At once | A query over one day of rows | Same database, today is small |
| Indexed view (SQL Server keeps the sum) | At once | Each insert also updates the sum and may wait for a lock | Few writers, simple sums |
| A job every minute | About a minute | A small job | Finance accepts a minute |
| Events and a consumer | Seconds | Outbox, queue, consumer, repair tools | Reports live in another system |

At Mango Basket, orders and reports are in different databases, so they use events. With one database, Kavita would take the first row, without a queue.

**Watch:** the age of the newest payment inside the total.

<details><summary>Kavita asks back: your job every minute reads "all rows with EntryNo above the last one". What can go wrong?</summary>

It can miss rows. A number is given when a row is inserted, not when it's committed. Row 501 can be committed while row 500 is still open. The job sees 501, remembers it, and never looks for 500. So I mark counted rows with a flag, or I count in the same transaction that inserts the row.

</details>

### 5. The payment is saved, but nobody hears about it

**Situation.** The API commits the payment. Then it crashes before it sends the message to Service Bus. The total is wrong for ever.

**Weak answer.** "I'd send the message first" or "I'd put a retry around it."

**Strong answer.** A retry dies together with the process. And a message sent first can tell of a payment that was never saved. SQL Server and Service Bus can't share one transaction. So make it **one write**: save the message in a table, in the same transaction as the payment. This is the **outbox pattern**.

```sql
BEGIN TRAN;
  INSERT dbo.Payment (PaymentId, OrderId, Amount) VALUES (@pid, @oid, @amount);
  INSERT dbo.Outbox  (EventId, Body, SentAt)      VALUES (@eventId, @json, NULL);
COMMIT;
```

A small program, the relay, reads rows with `SentAt IS NULL`. It sends them with `MessageId = EventId`, and then it fills `SentAt`. If the relay crashes between sending and marking, it sends the message again. That's why the consumer must accept duplicates (situation 9).

For payments that are lost already, compare both tables and create the missing events. More in [the outbox chapter](#messaging-outbox).

**Watch:** age of the oldest row with `SentAt IS NULL`.

### 6. The queue grows and the numbers get old

**Situation.** During the festival sale, 150 money events arrive each second. The consumer finishes 100. After 8 minutes, 24,000 messages wait, and the dashboard is 4 minutes old. Finance accepts 40 seconds.

**Weak answer.** "I'd add more instances."

**Strong answer.** Where does one message spend its time: in your code, in another service, or in SQL Server? Compare arrival rate with finish rate:

- Growth: 150 − 100 = 50 messages a second
- After 480 seconds: 50 × 480 = 24,000 messages
- Delay: 24,000 ÷ 100 = 240 seconds

More instances help only if the consumer itself is the limit. Here each message was one transaction with one commit. So the first repair is a **batch**: 100 messages, one transaction, one update for each seller. Now the consumer finishes 300 a second. The backlog of 24,000 is gone after 24,000 ÷ (300 − 150) = 160 seconds.

Then raise the parallel work in small steps, and watch SQL Server. No message gets lost if its time to live is long enough and the lock is longer than one batch.

**Watch:** the age of the oldest message. The length alone says nothing: 24,000 messages can be 10 seconds or 10 hours.

### 7. The queue is happy, the database isn't

**Situation.** Somebody raised the consumer from 3 to 18 instances. The queue shrinks. But SQL Server is at 96% CPU, and now the dashboard is slow.

**Weak answer.** "Then we scale the database too."

**Strong answer.** Count the parallel work. A function that takes single messages runs up to 16 at the same time per instance, and even more on machines with several cores. So 18 instances can mean 18 × 16 = 288 parallel transactions. The database had room for about 30.

So the database sets the speed, and the queue holds the rest:

1. Find the best parallel number with a load test. Raise it until the rows per second stop growing.
2. Set a hard limit: maximum instances × calls per instance.
3. Make each transaction cheaper with batches and the right index.
4. Move the dashboard reads away: a replica, or the summary table with row versions (RCSI, on by default in Azure SQL Database).

```json
{ "version": "2.0",
  "extensions": { "serviceBus": { "maxConcurrentCalls": 5 } } }
```

With at most 6 instances of one core, that's 30 parallel calls. A bigger database comes last.

**Watch:** SQL CPU next to message age. You want CPU under about 70% while the age is still within the promise.

### 8. Everybody waits for one row

**Situation.** One big seller gets half of all orders. Hundreds of events change the same row of `DailyTotal`. The SQL is perfect, but the consumers wait for the lock.

**Weak answer.** "I'd use `NOLOCK`."

**Strong answer.** `NOLOCK` is a hint for readers. It doesn't help two writers. A row lock is held until the transaction ends, so only one transaction at a time can change this row. The newer *optimized locking* doesn't change that for the same row. You have four tools:

- **Fewer updates.** Add up 100 events in the batch, then change the row once.
- **Shorter lock.** Do the total last in the transaction, and never call another service inside.
- **Slots.** Keep eight rows for the seller, not one. Each transaction picks one slot, and the reader adds them up.
- **One writer for each key.** Service Bus sessions give all events of a seller to one consumer at a time. For a big seller, add batches, because one consumer then does all the work.

```sql
DECLARE @slot tinyint = ABS(CHECKSUM(NEWID()) % 8);   -- 0 to 7

SELECT PaidOn, SUM(Amount) AS Amount                  -- the reader
FROM dbo.DailyTotal
WHERE SellerId = @seller AND PaidOn >= @from AND PaidOn < @until
GROUP BY PaidOn;
```

Start with the batch. Add slots only if the lock wait stays high, because each reader pays for them.

**Watch:** lock wait time (`LCK_M_U`, `LCK_M_X`, or `LCK_M_S_XACT_MODIFY` with optimized locking).

## Part C · Duplicates, order and repair

### 9. A hundred payments, counted twice

**Situation.** The consumer adds a batch of 100 to the totals and commits. Then it crashes, before it tells Service Bus "done". All 100 messages come again.

**Weak answer.** "I'd switch on duplicate detection in Service Bus."

**Strong answer.** Duplicate detection drops a message that was *sent* twice. Here it was sent once and *delivered* twice, so it doesn't help. The database must know what it has counted. The new entries and the total go into one transaction, and only entries that are really new are added.

```sql
CREATE TYPE dbo.PaymentEvent AS TABLE (
  EventId uniqueidentifier NOT NULL, PaymentId bigint NOT NULL, PaidOn date NOT NULL,
  CityId smallint NOT NULL, SellerId int NOT NULL, Amount decimal(19,2) NOT NULL);
GO
CREATE PROCEDURE dbo.ApplyPayments @events dbo.PaymentEvent READONLY, @slot tinyint AS
SET NOCOUNT, XACT_ABORT ON;            -- any error rolls everything back
DECLARE @new TABLE (PaidOn date, CityId smallint, SellerId int, Amount decimal(19,2));
BEGIN TRAN;
  -- 1. keep only events we have never seen
  INSERT dbo.PaymentEntry (EventId, PaymentId, PaidOn, CityId, SellerId, Amount)
  OUTPUT inserted.PaidOn, inserted.CityId, inserted.SellerId, inserted.Amount INTO @new
  SELECT DISTINCT e.EventId, e.PaymentId, e.PaidOn, e.CityId, e.SellerId, e.Amount
  FROM @events AS e
  WHERE NOT EXISTS (SELECT 1 FROM dbo.PaymentEntry AS p WHERE p.EventId = e.EventId);

  -- 2. make sure that each total row exists
  INSERT dbo.DailyTotal (PaidOn, CityId, SellerId, Slot, Amount, Entries)
  SELECT DISTINCT n.PaidOn, n.CityId, n.SellerId, @slot, 0, 0
  FROM @new AS n
  WHERE NOT EXISTS (SELECT 1 FROM dbo.DailyTotal AS t WHERE t.PaidOn = n.PaidOn
        AND t.CityId = n.CityId AND t.SellerId = n.SellerId AND t.Slot = @slot);

  -- 3. add the new amounts, one update for each group
  UPDATE t SET Amount = t.Amount + d.Amount, Entries = t.Entries + d.Entries
  FROM dbo.DailyTotal AS t
  JOIN (SELECT PaidOn, CityId, SellerId, SUM(Amount) AS Amount, COUNT(*) AS Entries
        FROM @new GROUP BY PaidOn, CityId, SellerId) AS d
    ON d.PaidOn = t.PaidOn AND d.CityId = t.CityId AND d.SellerId = t.SellerId
  WHERE t.Slot = @slot;
COMMIT;
```

Now check it with bad luck:

- **The batch comes again.** Step 1 finds nothing new, so step 3 adds nothing.
- **The same event is twice in one batch.** `DISTINCT` keeps one.
- **Two consumers get the same event at the same moment.** Both think it's new. The unique key stops the second one with an error, and its whole batch rolls back. On the next try, this event is skipped, and the new ones beside it are counted.

Complete the messages only after `COMMIT`. Error 1205 (deadlock) and errors 2601 and 2627 (unique key) are safe to retry, because nothing was saved. More in [delivery promises](#messaging-delivery).

**Watch:** number of events that were skipped as duplicates. A sudden jump means that a consumer is crashing.

<details><summary>Kavita asks back: why create the row first, and not "update, and insert if it's missing"?</summary>

Between the two steps, another consumer can create the row. My update found nothing, and then my insert sees that the row exists and does nothing. My amounts are lost, and no error tells me. When the row is created first, the update always finds it. `MERGE` without `HOLDLOCK` has a similar gap: two of them can both try to insert.

</details>

### 10. The reversal arrives before the payment

**Situation.** A customer paid 640 for rice and oil, and the order is cancelled. Because of a delay, the reversal of −640 arrives before the payment of +640.

**Weak answer.** "Service Bus keeps the order, so this can't happen."

**Strong answer.** A plain queue doesn't promise the order of *processing*. Two consumers work in parallel, one try can fail, and a repaired message comes back later. So ask what finance needs.

**Only the final total must be right?** Then the order doesn't matter. Each entry has a sign, and +640 − 640 is the same as −640 + 640. That's why `Amount` is a change, and never "the new total is now 9,360". For a short time the total can be 640 too low. That's fine, if the screen shows its time.

**A reversal may count only after its payment?** Then keep it and mark it as *waiting*. When the payment comes, count both. Situation 11 has the SQL.

A Service Bus session for each `PaymentId` makes this rarer: one consumer gets these messages in the order of the queue. But the relay can already send them in the wrong order. So the database must make it harmless.

Is the payment still running? Then save the wish to cancel, and wait for "Completed" or "Failed" before you refund.

**Watch:** number and age of waiting reversals. After 15 minutes, somebody must look.

### 11. Wrong order, duplicates and a restart, all together

**Situation.** The reversal comes first and waits. The payment comes. The consumer crashes and starts again. Both messages are delivered a second time.

**Weak answer.** "I'd check the status in C# and then decide."

**Strong answer.** Give `PaymentEntry` two more columns: `IsReversal bit` and `Counted bit`, both `NOT NULL`. Rows that are there already get `Counted = 1`, and `IsReversal` by their sign. If not, a reversal of an old payment waits for ever. The rule is one sentence: *count everything of this payment that is allowed now and isn't counted yet.* It doesn't ask which message woke it up.

```sql
SET XACT_ABORT ON;
DECLARE @new TABLE (PaidOn date, CityId smallint, SellerId int, Amount decimal(19,2));
DECLARE @r int, @key nvarchar(255) = CONCAT('payment-', @PaymentId);
BEGIN TRAN;
  -- one transaction at a time for this payment
  EXEC @r = sp_getapplock @Resource = @key, @LockMode = 'Exclusive', @LockTimeout = 5000;
  IF @r < 0 BEGIN; THROW 50001, 'Payment is busy, try again', 1; END;

  INSERT dbo.PaymentEntry
        (EventId, PaymentId, PaidOn, CityId, SellerId, Amount, IsReversal, Counted)
  SELECT @EventId, @PaymentId, @PaidOn, @CityId, @SellerId, @Amount, @IsReversal, 0
  WHERE NOT EXISTS (SELECT 1 FROM dbo.PaymentEntry WHERE EventId = @EventId);

  UPDATE e SET Counted = 1
  OUTPUT inserted.PaidOn, inserted.CityId, inserted.SellerId, inserted.Amount INTO @new
  FROM dbo.PaymentEntry AS e
  WHERE e.PaymentId = @PaymentId AND e.Counted = 0
    AND (e.IsReversal = 0 OR EXISTS (SELECT 1 FROM dbo.PaymentEntry AS o
                 WHERE o.PaymentId = e.PaymentId AND o.IsReversal = 0));
  -- then steps 2 and 3 of situation 9: add @new to DailyTotal
COMMIT;
```

This is what happens to the 640:

| Message | Saved | Counted now | Total changes by |
|---|---|---|---|
| Reversal | −640, waiting | Nothing | 0 |
| Payment | +640 | Both | 0 (that's +640 − 640) |
| Reversal again | Already there | Nothing left | 0 |
| Payment again | Already there | Nothing left | 0 |

A crash before `COMMIT` leaves nothing behind. A crash after it is only a duplicate. An index on `PaymentId` keeps this fast. In a batch, take the locks in the order of `PaymentId`, to avoid deadlocks.

**Watch:** rows with `IsReversal = 1 AND Counted = 0` that are older than 15 minutes.

<details><summary>Kavita asks back: why do you need the lock? The unique key is there.</summary>

The unique key protects one event. Here two different events depend on each other. Without the lock, the payment and the reversal can run at the same second. Neither sees the other, because both aren't committed yet. The payment counts itself, and the reversal decides to wait. Then nobody comes to wake it up. The lock on the payment number puts them one after the other.

</details>

### 12. Nine thousand messages in the dead-letter queue

**Situation.** Service Bus moves a message to the **dead-letter queue** (DLQ) after too many failed deliveries, 10 by default. A bug has sent 9,000 messages there. You repair the bug and send them all back at once. SQL Server goes to 96% CPU again.

**Weak answer.** "I'd move them all back, they'll go through now."

**Strong answer.** First understand, then repair, then replay slowly.

1. **Look.** Group the messages by `DeadLetterReason`, event type and app version. Read five of each group. Nothing is lost: the DLQ keeps messages until you take them out.
2. **Sort.** Was it a short problem, a bug, or bad data? Bad data needs a corrected event, with approval and a log. Never edit an amount by hand and send it silently.
3. **Test.** Send 10 messages. Compare the totals of their sellers with the entries.
4. **Replay with a speed limit.** 9,000 messages at 25 a second need 6 minutes.

```csharp
await using var dlq = client.CreateReceiver("payments",
    new ServiceBusReceiverOptions { SubQueue = SubQueue.DeadLetter });
using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(40));   // 25 a second

while (await timer.WaitForNextTickAsync(stop))
{
    var dead = await dlq.ReceiveMessageAsync(TimeSpan.FromSeconds(5), stop);
    if (dead is null) break;
    var again = new ServiceBusMessage(dead) { MessageId = $"{dead.MessageId}-{runId}" };
    await sender.SendMessageAsync(again, stop);    // first send
    await dlq.CompleteMessageAsync(dead, stop);    // then remove
}
```

If the tool crashes between the last two lines, a message exists twice. That's harmless, because the `EventId` in the body is still the same (situation 9).

<details><summary>Kavita asks back: why a new `MessageId`?</summary>

With duplicate detection on, Service Bus accepts a known `MessageId` and silently drops the message. The window is 10 minutes by default and can be 7 days. I'd remove the DLQ copy and lose the payment.

</details>

Stop the replay when SQL CPU goes above your limit, and show finance the text "up to date until 14:10".

**Watch:** DLQ count (alert above zero), and after the replay the difference between entries and totals.

## Part D · Fresh on the screen

### 13. The work takes 2 seconds, the screen is 25 seconds old

**Situation.** The queue is almost empty and the consumer needs 2 seconds. Still, users see old numbers.

**Weak answer.** "The monitoring says 2 seconds, so it must be the browser."

**Strong answer.** The monitoring measures one part of the way. Freshness is the whole way: from the payment to the eye of the user. Write a time at each station:

```mermaid
sequenceDiagram
  participant P as Payment saved
  participant R as Relay
  participant C as Consumer
  participant D as DailyTotal
  participant S as Screen
  P->>R: T1, waits for the next poll
  R->>C: T2, waits in the queue
  C->>D: T3, commit of the total
  D->>S: T4, replica, cache, page refresh
```

The gaps tell you where to look. T1 to T2 is the relay: does it look every 15 seconds? T3 to T4 is the replica, the cache, or a page that refreshes twice a minute.

Send a test payment of 0 through the whole way each minute. Without it, a quiet night looks broken. And print "as of 14:10:05" on the dashboard, taken from the data and not from the clock of the web server.

**Watch:** freshness = time now − time of the newest payment on the screen, for 95 of 100 views.

### 14. Redis holds the old total for a minute

**Situation.** The totals are ready after 2 seconds, but Redis keeps them for 60.

**Weak answer.** "I'd remove the cache" or "I'd delete the key after each payment."

**Strong answer.** Without the cache, each viewer asks SQL Server. With a delete at each payment, a busy seller's key is always empty, and everybody asks at once.

The small solution is often enough: keep the value for 5 seconds, and let only **one** caller load it. `HybridCache` in .NET gives you this "one loader" in each server. Then each server sends at most 12 queries a minute for a key.

If 5 seconds are too old, the writer tells the cache:

1. Commit the total in SQL Server.
2. Then write the new value to Redis, with a version number that only grows.
3. Accept a value only when its version is higher than the one in the cache. A small Lua script checks and writes in one step.
4. Keep a short expiry as a safety net, because step 2 can fail.

The version matters. A slow reader can take the old total from SQL Server, wait, and write it into Redis after your new one.

**Watch:** cache hit rate and the age of the value at the moment of reading. More in [Redis and caching](#why-redis).

### 15. Two updates, one is gone

**Situation.** The total is 400. Consumer A reads 400 and wants to add 30. Consumer B reads 400 and wants to add 20. A writes 430, then B writes 420. The right number is 450.

**Weak answer.** "I'd use a transaction."

**Strong answer.** A transaction alone isn't enough. At the normal isolation level (read committed), both can read 400, because reading doesn't reserve the row. This is a **lost update**. Three solutions, the best one first:

```sql
-- 1. Let the database add. Reading and writing are one step.
UPDATE dbo.SellerTotal SET Total = Total + @amount WHERE SellerId = @s;

-- 2. C# must calculate? Check that nobody was faster (column RowVer rowversion).
UPDATE dbo.SellerTotal SET Total = @newTotal
WHERE SellerId = @s AND RowVer = @rowVerThatIRead;   -- 0 rows: read again and retry

-- 3. Conflicts all the time? Reserve the row while reading, inside BEGIN TRAN.
SELECT Total FROM dbo.SellerTotal WITH (UPDLOCK, ROWLOCK) WHERE SellerId = @s;
```

Number 1 is right for sums. Number 2 is called *optimistic*: good when conflicts are rare. In EF Core you mark the property with `[Timestamp]` and catch `DbUpdateConcurrencyException`. Number 3 is *pessimistic*: others wait, so keep it short.

None of them stops a duplicate message. That's a different problem (situation 9). More in [locks and isolation](#db-concurrency).

**Watch:** number of updates with 0 rows, and the difference between totals and entries.

## Part E · Reports, history and rebuilds

### 16. By seller, city, month, currency, status and region

**Situation.** Finance wants totals by seller, city, month and currency, with filters for status and region. Do you calculate at query time, or build a summary table for each combination?

**Weak answer.** "One table for each report."

**Strong answer.** Six properties have 64 combinations, too many tables to keep correct. Build **one** summary table at the finest level that people ask for, and add up from there.

The level (grain) is day, city, seller, currency, status. Days add up to months. Each city belongs to one region, so the region comes from a join with `City`.

About 2,000 sellers, each active in 2 cities, one currency and 3 statuses, make 2,000 × 2 × 3 = 12,000 rows a day. That's about 4.4 million a year, not 90 million. SQL Server can group that quickly, best with a columnstore index.

```sql
SELECT c.RegionId, t.SellerId, t.Currency, SUM(t.Amount) AS Amount
FROM dbo.DailyTotal2 AS t              -- with Currency and Status in the key
JOIN dbo.City AS c ON c.CityId = t.CityId
WHERE t.PaidOn >= @monthStart AND t.PaidOn < DATEADD(month, 1, @monthStart)
  AND t.Status = @status
GROUP BY c.RegionId, t.SellerId, t.Currency;
```

Add a second, smaller table only for one screen that is measured and still too slow. And know the limits:

- Never add up different currencies.
- An average can't be added. Store sum and count.
- "Number of different customers" can't be added either: one customer buys on two days.
- A status can change. Then subtract from the old status row and add to the new one, in one transaction.

For free questions over many years, use [a warehouse](#de-warehouse-showdown).

**Watch:** rows in the summary table compared with rows in the source. If it's more than about a tenth, the grain is too fine.

### 17. From the 9th to the 15th of March

**Situation.** The summary has one row for each month. Now finance wants any period, for example 9 to 15 March.

**Weak answer.** "For free dates we read the payments again."

**Strong answer.** Store days, not months. A day is the smallest piece that finance asks for, and each period is a sum of days.

```sql
SELECT SUM(Amount) FROM dbo.DailyTotal
WHERE SellerId = @s AND PaidOn >= @from AND PaidOn < DATEADD(day, 1, @to);
```

For ten years at once, keep a monthly table too. Then read whole months from it, and only the first and last days from the daily table.

Two details decide if the number is right:

- Choose the time zone of "a day" once, when the row is written. 23:30 in India is 18:00 UTC.
- Use `>=` and `<`. `BETWEEN` with a date and time forgets most of the last day.

**Watch:** the longest period that users really choose.

### 18. A payment of March is corrected in April

**Situation.** On 2 April, an amount of 9 March is changed from 500 to 450. The total of 9 March must follow.

**Weak answer.** "The nightly job calculates only yesterday, but such cases are rare."

**Strong answer.** Don't edit the old entry. Write two new ones for the business date 9 March: −500 and +450. They go the same way as all others, and the day is right without special code. You also keep the history: what was wrong, and when it was repaired. A deletion is only the −500.

If another system really updates or deletes rows, you need the old and the new value. Change data capture (CDC) gives you both. Or you write the date into a table of "dirty days", and a job calculates these days again from the source. That job and the consumers must take the same lock for the day (`sp_getapplock`). If not, a payment that arrives during the calculation is overwritten.

**Watch:** number of corrections to days older than 30 days.

<details><summary>Kavita asks back: and if finance has closed March already?</summary>

Then accountants often want the correction in April. So I store both dates: the business date and the date of booking. Then I can show March as it was on 31 March, and as it is today.

</details>

### 19. Some old totals are wrong: rebuild them

**Situation.** An old bug made some totals of past months wrong. The source has 90 million rows, and the shop must stay open.

**Weak answer.** "`TRUNCATE` the summary at night and fill it again."

**Strong answer.** First find out how much is wrong. Compare source and summary day by day, on a replica. If only 12 days differ, rebuild these 12 days.

If you must rebuild all, fill a **new** table beside the old one. The hard part is the border between old and new payments. A queue makes it easy:

1. Stop the consumer for some seconds, and wait until its last transaction has ended. Messages wait in the queue, so nothing is lost.
2. Note the border: `SELECT @border = MAX(EntryNo) FROM dbo.PaymentEntry`. Nobody writes now, so no lower number can appear later.
3. Start a consumer version that adds each new batch to **both** tables, in one transaction.
4. Fill the new table with everything up to the border, one day at a time.

```sql
INSERT dbo.DailyTotalNew (PaidOn, CityId, SellerId, Slot, Amount, Entries)
SELECT PaidOn, CityId, SellerId, 255, SUM(Amount), COUNT(*)
FROM dbo.PaymentEntry
WHERE PaidOn = @day AND EntryNo <= @border
GROUP BY PaidOn, CityId, SellerId;
```

The trick is slot 255. The live consumer uses slots 0 to 7, so the two never touch the same row. And if the job runs a day twice, the primary key refuses it. The statement does everything or nothing.

Rest after each day, and stop when CPU goes up.

**Watch:** days finished, and the difference for each finished day (it must be exactly 0).

<details><summary>Kavita asks back: what about reversals that still wait for their payment?</summary>

At the border, I note the waiting rows of situation 11 and leave them out of the rebuild. The live consumer counts them in both tables when the payment comes.

</details>

### 20. Switch to the new table

**Situation.** The new table is ready and checked. The dashboard still reads the old one. New payments arrive each second.

**Weak answer.** "We take the dashboard offline for an hour and rename the tables."

**Strong answer.** The consumer writes to both tables since the border. So no payment can be lost during the switch. What is left is small:

1. **Compare** the new table with `PaymentEntry` in one query. With row versions (RCSI), one statement sees one moment, so running payments don't disturb.
2. **Switch the reader.** The dashboard reads a view, and you change the view.
3. **Use new cache keys**, for example with `v2` in the name. If not, Redis shows the old totals.
4. **Keep writing to both** for a week. Repair the wrong days in the old table too. Then going back is safe, with one more `ALTER VIEW`.

```sql
SET LOCK_TIMEOUT 3000;       -- don't wait long and don't block others
GO
ALTER VIEW dbo.vDailyTotal AS
SELECT PaidOn, CityId, SellerId, SUM(Amount) AS Amount, SUM(Entries) AS Entries
FROM dbo.DailyTotalNew
GROUP BY PaidOn, CityId, SellerId;
```

`ALTER VIEW` needs a short lock on the view. If a long report is running, it waits, and all new readers wait behind it. So the change fails after 3 seconds, and you try again.

**Watch:** difference between entries and new table per day, before and after the switch.

### 21. The totals are right, but it's slower now

**Situation.** Ten minutes after the switch, the dashboard needs 4 seconds. Before it was 1.4. The totals are correct.

**Weak answer.** "The new table needs time to warm up."

**Strong answer.** Perhaps. Compare the plan of the new query with the old one.

| Suspect | How you see it | What you do |
|---|---|---|
| An index of the old table is missing | Scan in the plan, many reads | Create the same index, online if your edition can |
| Statistics from the time when the table was almost empty | Estimated 1 row, actual 40,000 | `UPDATE STATISTICS dbo.DailyTotalNew WITH FULLSCAN` |
| More rows because of slots | Rows read × 9 | Put old days together into one slot |
| Empty cache after the new keys | Many more queries than before | Load the top keys first |
| Readers wait for the double writing | Lock waits, low CPU | Row versions (RCSI), short transactions |

Reason not clear after some minutes? Switch the view back, both tables are current. Don't use `NOLOCK` to win time: it can read rows twice or not at all.

**Watch:** the slowest 5 of 100 requests, and logical reads for each query, old against new.

## Part F · Money, traffic and releases

### 22. Did the customer pay or not?

**Situation.** The call to the payment gateway times out, and the app tries again. Some customers pay twice. Another time, the gateway takes the money, but our service crashes before it saves the result.

**Weak answer.** "I'd increase the timeout and retry three times."

**Strong answer.** A timeout doesn't mean "failed". It means "I don't know". So give the wish to pay a name before the first call. This **idempotency key** is created once, saved, and sent with each try. A gateway that supports such keys then gives back the first result and doesn't take the money again.

```sql
CREATE TABLE dbo.PaymentAttempt (
  IdempotencyKey uniqueidentifier PRIMARY KEY,
  OrderId bigint NOT NULL, Amount decimal(19,2) NOT NULL,
  State varchar(10) NOT NULL,              -- Started, Paid, Failed
  StartedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME());

CREATE UNIQUE INDEX ux_OneOpenPayment ON dbo.PaymentAttempt (OrderId)
WHERE State IN ('Started', 'Paid');       -- one order can't be paid in two browser tabs
```

The order of the steps matters:

1. Save `Started` and commit.
2. Call the gateway with the key. No database transaction is open now.
3. Save `Paid` or `Failed`.

After a crash between 2 and 3, the row still says `Started`. A job takes all rows that are older than 2 minutes and asks the gateway: "What happened to this key?" It never guesses, and it never pays with a new key. The gateway's own message (a webhook) can bring the answer sooner. And once a day, the list of the bank is compared with the table.

**Watch:** payments in state `Started` for more than 5 minutes. More in [payments](#fin-payments).

### 23. Two workers take the same job

**Situation.** Six workers read pending jobs from a table. Two of them pick the same one.

**Weak answer.** "I'd read the job, check the status, and then set it to Working."

**Strong answer.** Between the check and the set, another worker does the same. Make it one step: the `UPDATE` itself takes the job.

```sql
WITH todo AS (
  SELECT TOP (10) * FROM dbo.Job WITH (UPDLOCK, READPAST, ROWLOCK)
  WHERE State = 'Waiting' OR (State = 'Working' AND LeaseUntil < SYSUTCDATETIME())
  ORDER BY JobId)
UPDATE todo
SET State = 'Working', Attempt = Attempt + 1,
    LeaseUntil = DATEADD(minute, 2, SYSUTCDATETIME())
OUTPUT inserted.JobId, inserted.Attempt;
```

`UPDLOCK` reserves the rows. `READPAST` jumps over rows that others hold, so nobody waits. `LeaseUntil` gives the job back when a worker dies.

But a slow worker isn't dead. After 2 minutes, a second worker gets the job, and then the first one wakes up. So finish with a check, and look at the number of rows:

```sql
UPDATE dbo.Job SET State = 'Done'
WHERE JobId = @id AND State = 'Working' AND Attempt = @attemptThatIGot;
-- 0 rows: the job belongs to somebody else now, so roll back your changes
```

Put this in the same transaction as the result. For a payment outside the database, you still need the key of situation 22.

Service Bus gives you locks, retries and a DLQ without code. I'd keep the table for few jobs that are already in this database. See [Service Bus and queues](#why-messaging).

**Watch:** jobs with `Attempt` above 1.

### 24. Paid, but the rice is gone

**Situation.** An order has three steps: create the order, take the payment, reserve the stock. The payment works. The stock service says "sold out".

**Weak answer.** "I'd roll back the transaction."

**Strong answer.** There is no common transaction over three services. Use a **saga**: each step commits alone, and each has a step that corrects it. The correction isn't a rollback. The payment stays visible, and a refund is added.

```mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Paid: payment ok
  Created --> Cancelled: payment refused
  Paid --> Confirmed: stock reserved
  Paid --> Refunding: sold out
  Refunding --> Cancelled: refund confirmed
  Refunding --> NeedsHuman: refund fails for a day
```

With money, I'd use **orchestration**: one service knows the steps and saves the state after each. Each command has a key, so a repeated "refund" is harmless. A refund that fails is tried again, and after a day a person gets it.

Then **change the order of the steps**. Reserve the stock for 10 minutes first, then take the payment, then confirm. A reservation is free to cancel, but a refund makes a customer angry. Now refunds are rare.

**Watch:** orders that are neither confirmed nor cancelled after 15 minutes. More in [the saga chapter](#dp-saga).

### 25. The balance must never go below zero, not even in two regions

**Situation.** A customer's wallet has 900. Two requests come at the same moment, for 600 and for 500. Both read 900. Later the interviewer adds: "And now you have two regions, and the line between them is cut."

**Weak answer.** "I'd check the balance first. And for two regions I'd use active-active."

**Strong answer.** In one database, the check and the change must be one statement:

```sql
SET XACT_ABORT ON;
BEGIN TRAN;
  INSERT dbo.WalletEntry (RequestId, WalletId, Amount)     -- RequestId is unique
  VALUES (@requestId, @walletId, -@amount);

  UPDATE dbo.Wallet SET Balance = Balance - @amount
  WHERE WalletId = @walletId AND Balance >= @amount;

  IF @@ROWCOUNT = 0 BEGIN; THROW 50002, 'Not enough money', 1; END;
COMMIT;
```

The second request waits for the row lock. Then SQL Server checks the condition again with the new balance. 300 isn't enough for 500, so it's refused, and its entry is rolled back too. The same request sent twice fails at the unique `RequestId`, and the app reads this error as "already done". `CHECK (Balance >= 0)` on the table is the last guard.

**Two regions.** When the line is cut, no region can know what the other one approves. No product solves that. You choose:

| Choice | What happens during the cut | Good for |
|---|---|---|
| One home region for each wallet | The other region refuses, or accepts the request as "pending" | Money: my first choice |
| Split the money before: 600 here, 300 there | Both work, but only up to their share | Large balances, many small debits |
| Both approve, repair later | Always open, but the balance can go negative | Small sums, if the business signs the risk |

"Last writer wins" is wrong here, because it throws one debit away. And after a failover, the copy is usually a little behind. The last debits may be missing, so compare before you open again.

**Watch:** refused debits, and the sum of entries against each balance.

<details><summary>Kavita asks back: could a third region decide by majority?</summary>

Yes. With three voters, the side that sees two can continue, and the other side stops. That's a quorum. The price is time: each debit waits for an answer from another region. And the side that is cut off still can't debit.

</details>

### 26. Four times the traffic, and one slow neighbour

**Situation.** The API goes from 600 to 2,400 requests a second. SQL Server is at 95%, requests time out, and the retries bring even more load. In the same hour the payment service gets slow, and then customer data and messages fail too.

**Weak answer.** "I'd scale out the API and use a circuit breaker."

**Strong answer.** More API servers send more queries to a database that is full already. First **stabilise**, then **scale**.

In the first minutes:

1. Accept only what the database can do. Answer the rest with 429 or 503 and `Retry-After`.
2. Cut the retries. Three layers with three tries each are 3 × 3 × 3 = 27 calls for one click. Retry in one layer only, with growing pauses and some randomness.
3. Switch off nice-to-have work: recommendations, exports, reports.

In the next days: cache the top reads, repair the most expensive queries, move reports to a replica, queue slow writes. Then buy a larger database.

**The slow neighbour.** Why does a slow payment service hurt the customer data? Because they share threads, connections and memory. If 300 requests a second wait 10 seconds each, 3,000 requests are open at the same time. So give each neighbour a short timeout and its own small room, called a **bulkhead**:

```csharp
builder.Services.AddHttpClient<PaymentClient>()
    .AddResilienceHandler("payment", pipe => pipe
        .AddConcurrencyLimiter(permitLimit: 60, queueLimit: 0)      // own room
        .AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions()) // stop calling for a while
        .AddTimeout(TimeSpan.FromSeconds(2)));                      // don't wait for long
```

Use `await` everywhere, because `.Result` blocks a thread for the whole wait. Send messages to the customer through a queue. When payment is down, take the order as "payment pending" and tell the customer. More in [resilience](#sd-resilience).

**Watch:** open requests for each neighbour, refused requests, retries as a share of all calls.

### 27. The new version makes errors, and it changed the database

**Situation.** 5% of the users get the new version. After 10 minutes, it has 1.8% errors. The old version has 0.1%. It's slower too. Some payments are already saved in the new form.

**Weak answer.** "I'd look at the logs first" or "I'd restore the database."

**Strong answer.** Stop first. Send all traffic back to the old version now, and search after that. The error rate is 18 times higher, and it's about money. The rule must exist before the release: "above 0.5% for 5 minutes, the pipeline goes back by itself". Keep one new instance and its logs.

**And the database?** Don't roll it back. A restore would delete good payments of the other 95%. This works only if the change was made in small steps, called **expand and contract**. First add new columns that may be empty, and the old version ignores them. Then release code that writes both forms. Remove the old column weeks later, when nobody reads it.

**And the payments of the new version?** Keep them. Find them with the column `AppVersion`, which each entry should have. Compare them with the gateway and with the old rules. Right ones stay. Wrong ones get a correction entry (situation 18).

```mermaid
flowchart TB
  A["Add empty columns"] --> B["New code, 1 percent"]
  B --> C{"Errors, time and<br/>totals as good as before?"}
  C -->|"no"| D["Traffic back to old code<br/>schema stays"]
  D --> E["Check and correct<br/>the new entries"]
  C -->|"yes"| F["5, 25, 100 percent"]
  F --> G["Weeks later<br/>remove the old column"]
```

**Watch:** error rate, slowest requests and money difference, always new version against old version at the same time. More in [database changes without downtime](#db-schema-migrations).

<details><summary>Kavita asks back: how do you release the corrected version?</summary>

First I write a test from the real error. Then the new version calculates without effect, next to the old one, and I compare. After that I go up in steps. Each step needs enough payments to judge, not only enough minutes. A feature flag turns the new rule off without a new release.

</details>

## The same 27 as direct questions

In an interview, you often don't get the whole situation. You get one sentence. Here are 31 of them, each with an answer that you can say in half a minute. Say yours first, then open it.

### Asked directly: slow queries and fresh totals

**The finance dashboard needs 15 seconds, and nobody can rewrite the old application. How do you find the reason, and how do you make it faster?**
<details><summary>Answer</summary>

I measure first: Query Store, the actual plan and the waits. Then I go from cheap to expensive. I correct filters that hide a column from the index, refresh old statistics, and add a columnstore index. If that isn't enough, the stored procedure reads a summary table. The application calls the same procedure and doesn't notice. (Situation 1)

*Also asked as: "How do you improve performance without rewriting the application?"*

</details>

**A dashboard query needed 2 seconds last week, and now it needs 8. How do you investigate?**
<details><summary>Answer</summary>

The code is the same, so I ask what else changed. In Query Store I compare the old plan with the new one. If the plan got worse, I force the old one as first aid. If the plan is the same, I look for locks, a new job on the server, old statistics or a longer period. Long duration with little CPU means waiting. (Situation 2)

</details>

**A payments table has millions of rows, and one query on it is slow. How do you optimise it?**
<details><summary>Answer</summary>

I look at rows read against rows returned. If the query reads a million rows to return 50, it needs an index that fits its filter and its order. I select only the needed columns, write dates as a range and return one page. If it must add up everything, an ordinary index won't save it. Then I use columnstore or a summary table. (Situations 1 to 3)

</details>

**There's an index on the customer number. One customer's list opens in 0.3 seconds, another customer waits 9 seconds for the same query. Why does this happen, and how do you fix it?**
<details><summary>Answer</summary>

Two reasons work together. The big customer has many more rows, and for each one SQL Server goes back to the table for the missing columns. And the plan was made for the first customer it saw. This is **parameter sniffing**.

I prove it first. I run the query for both customers and compare the actual plans: how many rows did it expect, and how many came? Query Store shows if the plan changed.

Then I repair it. I return only the newest 50 rows, with an index that holds all needed columns, so small and large customers cost the same. If all rows are needed, `OPTION (RECOMPILE)` makes a fresh plan for each call and costs some CPU. From compatibility level 160, SQL Server can also keep several plans for one query. The limit: an index alone doesn't help if the query asks for 300,000 rows. (Situation 3)

*Also asked as: "Why does the same query perform differently for different customers?" · "The query is fast for some customer IDs and slow for others, although the index exists. Why?"*

</details>

**Do you calculate the totals when the user asks, keep a summary table, or do something else?**
<details><summary>Answer</summary>

First I ask how old the number may be. In one database, I read the closed days from a summary table and only today from the payments. That's fresh and quick. If the reports live in another system, I send events and a consumer keeps the summary up to date. Adding up 90 million rows for each view is right only for a rare report. (Situation 4)

*Also asked as: "Do you aggregate at query time, or keep summary tables?"*

</details>

**How do you design the totals so that the dashboard answers in under 8 seconds and is still up to date?**
<details><summary>Answer</summary>

I separate the two problems. Speed comes from reading few rows: a small table with totals for each day. Freshness comes from updating this table with each payment, in seconds and not at night. And the screen shows "as of 14:10", so everybody knows the age of the number. (Situations 4 and 13)

</details>

**A payment is saved, but the service crashes before it sends the event. How do you prevent the wrong total?**
<details><summary>Answer</summary>

With the outbox pattern. The event is saved as a row in the same transaction as the payment, so both exist or none. A small relay sends the rows later and marks them. It may send one twice, so the consumer must skip duplicates. For the lost ones from before, I compare both tables and create the missing events. (Situation 5)

</details>

**The queue in front of the dashboard grows, and the totals get older and older. How do you repair this without losing messages or flooding SQL Server?**
<details><summary>Answer</summary>

I compare how many messages arrive and how many are finished each second. Then I look where one message spends its time. Usually it's one commit for each message, so I take 100 messages in one transaction. After that I add parallel work in small steps, and I stop when SQL Server is busy. Nothing is lost, because the messages wait in the queue, if they live long enough. (Situation 6)

</details>

**You added more consumers, and now the database is overloaded. How do you balance the speed of the queue against what SQL Server can do?**
<details><summary>Answer</summary>

The database sets the speed, and the queue holds the rest. A load test shows the best number of parallel transactions. I make this a hard limit: maximum instances times calls for each instance. Then I make each transaction cheaper with batches. The dashboard reads move to a replica. A longer queue for some minutes is better than a database that answers nobody. (Situation 7)

</details>

**All payments of one big seller update the same total row, and the updates block each other. How do you change the design?**
<details><summary>Answer</summary>

I update the row less often: add up 100 events, then change it once, as the last step of the transaction. If it still blocks, I keep eight rows for this seller. Each writer takes one of them, and the reader adds them up. A hint like `NOLOCK` doesn't help, because it's for readers. (Situation 8)

*Also asked as: "How do you reduce contention on a total that everybody updates?" · "How do you redesign the aggregation so that the dashboard totals stay near real time?"*

</details>

### Asked directly: duplicates, order and repair

**The consumer adds 100 payments, crashes before it confirms them, and gets them again. How do you keep them from being counted twice?**
<details><summary>Answer</summary>

The database must remember what it has counted. In one transaction, I insert the event numbers with a unique key, take only those that were really new, and add their sum to the total. If the batch comes again, nothing is new, so nothing is added. I confirm the messages only after the commit. (Situation 9)

</details>

**A reversal arrives before its payment. How do you make sure that the final total is right?**
<details><summary>Answer</summary>

I save each event as a change with a sign, never as "the new total is". Then the order doesn't matter for the sum: plus 640 and minus 640 give zero in both orders. If a reversal must never count alone, I save it as waiting and count both when the payment comes. After 15 minutes, a person looks at those that still wait. (Situation 10)

</details>

**How do you write the database update so that the balance is right with wrong order, duplicates and a restart?**
<details><summary>Answer</summary>

One transaction, three rules. A unique event number stops duplicates. A lock on the payment number puts related events one after the other. And the update counts everything of this payment that's allowed now and isn't counted yet. A crash before the commit leaves nothing, and a crash after it is only a duplicate. (Situation 11)

</details>

**Thousands of payment messages are in the dead-letter queue. How do you investigate and replay them without wrong totals?**
<details><summary>Answer</summary>

I group them by reason and by version of the app, and read some of each group. Then I repair the cause. I replay 10 first and compare the totals. After that comes the rest, with a speed limit. The event number in the body stays the same, so a payment that was already counted is skipped. Only the `MessageId` is new, or duplicate detection could drop the message. (Situation 12)

</details>

**How do you replay failed messages safely, with the database load under control, until the dashboard catches up?**
<details><summary>Answer</summary>

I replay in small batches with a speed limit, and the event number stops a payment from counting twice. I raise the speed only while the database stays healthy.

New payments go first, and the replay gets only the power that's left. I start with 10 messages and compare the totals. Then I go up in steps. I watch the CPU, the locks and the age of the newest live message. If one of them gets worse, the replay slows down or stops.

The dashboard has caught up when the dead-letter queue is empty and the totals fit the payments. Until then, the screen says that some payments are still missing. (Situations 7, 9 and 12)

*Also asked as: "Replaying messages safely: how are you keeping the load on the database under control and ensuring that the dashboard catches up?"*

</details>

**The consumer needs 2 seconds, but the dashboard is 25 seconds behind. What do you measure, and how do you find where the time goes?**
<details><summary>Answer</summary>

I measure freshness from start to end: the time now, minus the time of the newest payment on the screen. Then I write down a time at each station: payment saved, event sent, total written, cache filled, page shown. The largest gap shows the place. A test payment of zero each minute checks the whole way, also at night. (Situation 13)

</details>

**Redis shows old totals. How do you repair this without removing the cache and without more load on SQL Server?**
<details><summary>Answer</summary>

Often a short life is enough: 5 seconds, and only one caller loads the new value. If that's too old, the writer updates Redis after the commit, with a version number. A small script in Redis accepts a value only if its version is higher. So a slow reader can't write an old total over a new one. The short life stays as a safety net. (Situation 14)

*Also asked as: "How do you fix stale dashboard data, without entirely removing the caching and without increasing the load on SQL Server?"*

</details>

**Two consumers read the same total, both add their amount, and one update is lost. How do you prevent this in SQL Server?**
<details><summary>Answer</summary>

I let the database add: `SET Total = Total + @amount`. Then there's no gap between reading and writing. If the new value needs a calculation in code, I use a row version. The update works only if the version is still the same, otherwise I read again. A transaction alone isn't enough at the normal isolation level. (Situation 15)

</details>

### Asked directly: reports, history and rebuilds

**Finance wants to group by seller, city, month, currency, status and region. How do you design this without a table for each combination?**
<details><summary>Answer</summary>

One summary table at the finest level that people ask for: day, city, seller, currency, status. Months are sums of days, and the region comes from a join with the city. That's about 4.4 million rows a year, not 90 million. Averages can't be added up, so I store the sum and the count. (Situation 16)

*Also asked as: "How do you design a summary data model for flexible reports without too many tables?"*

</details>

**Users choose any start and end date. How do you stay fast without reading all payments again?**
<details><summary>Answer</summary>

I store totals for each day, so each period is a sum of a few rows. For many years, a second table holds whole months. Then I read the full months from it, and only the first and last days from the daily table. The time zone of "a day" is decided once, when the row is written. (Situation 17)

*Also asked as: "How do you support arbitrary date ranges without scanning millions of transactions?"*

</details>

**An old payment is changed or deleted later. How do the daily totals of the past stay right?**
<details><summary>Answer</summary>

I don't change the old entry. I write the correction as new entries for the old business date: minus the old amount, plus the new one. They go the normal way, so the old day corrects itself. If another system really changes rows, change data capture gives me the old and the new value. Or a job calculates these days again. (Situation 18)

*Also asked as: "How do historical daily summaries stay accurate when transactions are updated or deleted?"*

</details>

**Some old totals are wrong. How do you rebuild the summary table from 90 million payments while production goes on?**
<details><summary>Answer</summary>

First I compare day by day on a replica, because often only a few days are wrong. For a full rebuild, I fill a new table beside the old one, one day at a time, with breaks. I note a border: older payments come from the job, newer ones from the live consumer. So nothing is missing, and nothing counts twice. (Situation 19)

</details>

**The new summary table is ready. How do you switch the dashboard with almost no downtime, and without losing payments that arrive meanwhile?**
<details><summary>Answer</summary>

The consumer has written to both tables since the border, so nothing gets lost. I compare the new table with the payments. Then I change the view that the dashboard reads, and I use new cache keys. Both tables get all payments for one more week. So I can go back with one command. (Situation 20)

</details>

**The rebuilt totals are correct, but the dashboard is slower than before. What do you look at first?**
<details><summary>Answer</summary>

I compare the plan of the new query with the old one. Usual suspects: an index is missing on the new table, the statistics are from the time when it was almost empty, or the cache is still cold. If I don't see the reason in some minutes, I switch the view back. Both tables are correct, so nobody loses data. (Situation 21)

*Also asked as: "Performance got worse after a change. What do you investigate first, without losing accuracy?"*

</details>

### Asked directly: money, traffic and releases

**A payment call times out, and the client tries again. How do you prevent paying twice, even if your application restarts in between?**
<details><summary>Answer</summary>

A timeout means "I don't know", not "failed". So I create an idempotency key once, save it as "Started" before the first call, and send it with each try. A gateway that supports such keys then gives back the first result. After a restart, a job finds the open rows and asks the gateway what happened. It never pays with a new key. (Situation 22)

</details>

**Two background workers pick up the same transaction at the same moment. How do you prevent that it's processed twice?**
<details><summary>Answer</summary>

Checking and taking must be one step. One `UPDATE` takes the job, raises its attempt number and writes an end time. Other workers skip locked rows. If a worker dies, the job is free after the end time. A slow worker checks at the end that the attempt number is still its own. If not, it rolls back. Service Bus gives me locks and retries, but a message can still come twice. (Situation 23)

</details>

**Order created, payment taken, but the stock can't be reserved. How do you solve this with the Saga pattern?**
<details><summary>Answer</summary>

Each step commits alone and has a step that corrects it. Here the correction is a refund with its own key, and the order becomes cancelled. One service knows the state, so I use orchestration. Then I change the order of the steps: reserve first, then take the money. A free reservation is easier to cancel than a payment. (Situation 24)

</details>

**Two debits arrive at the same time, and together they're more than the balance. How does the balance never go below zero?**
<details><summary>Answer</summary>

Check and change are one statement: subtract, but only where the balance is still high enough. The second debit waits for the first one. Then the database checks again with the new balance and refuses it. A `CHECK` rule on the table is the last guard, and a unique request number stops the same debit from coming twice. (Situation 25)

*Also asked as: "Two concurrent requests read the same bank balance and both debit it. How does it never become negative?"*

</details>

**Two regions lose their connection, and both get debits for the same account. How do you prevent that together they approve too much?**
<details><summary>Answer</summary>

No product can solve this for free. My first choice is one home region for each account. The other region refuses, or answers "pending". The second way is to split the balance before, so each region has its own share. If both must always say yes, the business must accept a negative balance and a repair later. (Situation 25)

</details>

**Traffic is four times higher, and one slow service begins to block the others. How do you keep the API responsive?**
<details><summary>Answer</summary>

First stabilise, then scale. I accept only what the database can do and answer the rest with 429 or 503. I retry in one layer only. The slow service gets a short timeout, a small limit of open calls and a circuit breaker. So it can't take all threads. The shop still takes orders, as "payment pending". More servers come after that. (Situation 26)

*Also asked as: "How do you stop a failure from spreading across the system?" · "The API gets 2,000 requests per second and not 500, the CPU of SQL Server reaches 95%, requests are timing out, and retries increase the load. What do you do?" · "How do you stabilize and scale the system when the traffic increases?"*

</details>

**The new version makes payment errors. What do you do with the release, the database and the payments that it has already processed?**
<details><summary>Answer</summary>

All traffic goes back to the old version at once. The database stays, because the change was made in small steps that the old version can live with. The payments stay too. I find them by the version number in each entry and compare them with the gateway. Wrong ones get a correction entry. (Situation 27)

</details>

## The six ideas behind all 27 answers

For a new question, go through this list.

| Idea | You saw it in |
|---|---|
| Measure where the time goes, then change one thing | 1, 2, 3, 13, 21 |
| Read less: right index, right grain, one loader | 1, 3, 4, 14, 16, 17 |
| A unique key and the change in one transaction | 9, 11, 22, 25 |
| One statement for check and change | 15, 23, 25 |
| The weakest part sets the speed, a queue holds the rest | 6, 7, 12, 26 |
| Add a correction, never edit or delete the past | 10, 18, 24, 27 |

"And if I forget them?" asks Rohan.

"Then ask one question," says Kavita. "What happens if this runs twice?"

## Check your understanding

**1. A colleague saves processed message IDs in Redis and the totals in SQL Server. What can go wrong?**

<details><summary>Answer</summary>

They are two systems, so there is no common transaction. A crash after the total and before the ID counts the message twice. A crash after the ID and before the total never counts it. The ID must live in the same database, and be saved in the same transaction as the total.

</details>

**2. The total of today is 640 too low. One reversal is counted, but its payment never came. Do you repair the row by hand?**

<details><summary>Answer</summary>

No. First look if the payment is still on its way: in the outbox, the queue or the DLQ. If it arrives, the total repairs itself. If you add 640 by hand and the payment comes later, you count it twice. If the payment is really lost, create the missing event with its own ID and send it the normal way.

</details>

## Key takeaways

- **Count once:** unique event ID and new total in one transaction.
- **Order:** store changes with a sign, and order matters much less. Where a rule needs both events, lock on their common key.
- **Speed:** look at the plan, read fewer rows, use batches. Then add machines.
- **The queue is a buffer.** The database decides how fast you empty it.
- **Old data is never edited.** Corrections are new entries.
- **Freshness** is measured from the payment to the screen, not in one part of it.

## What next?

- The queue behind all this: [Service Bus and queues](#why-messaging)
- The bigger designs: [Design questions](#why-architecture)
- Dead letters in depth: [Failures and retries](#messaging-failures)

## Sources

Limits and features as of December 2026. They change, so check the pages before you decide.

- Microsoft Learn, [Columnstore for real-time operational analytics](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/get-started-with-columnstore-for-real-time-operational-analytics?view=sql-server-ver17): a second, column-based copy for reports, its cost, replica advice
- Microsoft Learn, [Monitor performance by using the Query Store](https://learn.microsoft.com/en-us/sql/relational-databases/performance/monitoring-performance-by-using-the-query-store?view=sql-server-ver17): plan history, forcing a plan
- Microsoft Learn, [Parameter Sensitive Plan optimization](https://learn.microsoft.com/en-us/sql/relational-databases/performance/parameter-sensitive-plan-optimization?view=sql-server-ver17): several plans for one query, level 160
- Microsoft Learn, [Create indexed views](https://learn.microsoft.com/en-us/sql/relational-databases/views/create-indexed-views?view=sql-server-ver17): rules and the cost for writes
- Microsoft Learn, [Optimized locking](https://learn.microsoft.com/en-us/sql/relational-databases/performance/optimized-locking?view=sql-server-ver17): locks on the same row, condition checked again, RCSI defaults, wait names
- Microsoft Learn, [Table hints](https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql-table?view=sql-server-ver17): UPDLOCK, READPAST, HOLDLOCK, NOLOCK
- Microsoft Learn, [MERGE](https://learn.microsoft.com/en-us/sql/t-sql/statements/merge-transact-sql?view=sql-server-ver17): concurrency and HOLDLOCK
- Microsoft Learn, [sp_getapplock](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sp-getapplock-transact-sql?view=sql-server-ver17): lock on a name, return codes
- Microsoft Learn, [Partitioned tables and indexes](https://learn.microsoft.com/en-us/sql/relational-databases/partitions/partitioned-tables-and-indexes?view=sql-server-ver17): partitions are skipped only with a filter
- Microsoft Learn, [Service Bus bindings for Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-service-bus): 16 calls per instance, multiplied by cores
- Microsoft Learn, [Service Bus dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues): 10 deliveries by default, no automatic cleaning
- Microsoft Learn, [Duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection): window from 20 seconds to 7 days, accepted and dropped
- Microsoft Learn, [Message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions): order for each session, order lost after a replay
- Microsoft Learn, [Failover groups](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db): copy to another region is asynchronous
- Microsoft Learn, [Build resilient HTTP apps](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience): AddResilienceHandler and its parts
