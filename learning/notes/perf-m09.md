---
title: Module 9 answers · Tricky and counter-intuitive performance questions (Q407–Q453)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 9 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering scaling paradoxes, optimisations that backfire, measurement traps, cost traps, correctness traps under load, and bar-raiser curveballs with a hidden assumption, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 9 of the performance engineering interview bank. The scenarios cover scaling paradoxes, optimisations that backfire, measurement traps, cost traps, correctness traps under load, and bar-raiser curveballs with a hidden assumption, drawn from banking, e-commerce and social networks.

**All 47 answers are here: Q407–Q453.** 26 are pitched at Solution Architect level and 21 at Enterprise Architect level; each answer says which. The previous module is [Module 8 answers](#perf-m08). The next module continues in [Module 10 answers](#perf-m10). The titles are also listed in the [master index](#perf-index/h-module-9-tricky-and-counter-intuitive-performance-questions-q407-q453).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn and other official documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and snippets marked "shape only" show the idea rather than a tested script. Timings, volumes and ratios not in a scenario are illustrative. No prices are given apart from the scenarios' own figures. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon, then an everyday scene that works the same way, and where that comparison breaks. |
| **1. Root cause / core challenge** | The resource that saturates first, the hidden limit or coupling, and how to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail. Enterprise Architect answers add the standard, funding model or governance that makes it stick across teams. |
| **3. Key trade-offs** | What the fix costs, ending with where it stops working. |
| **Edge cases and exceptions** | The odd inputs, races and platform exceptions that bend the answer, and what to do about each. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example** that puts the scenario's numbers through the sums. Each section ends with a **mini-challenge**, and the page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read. Spend 30 seconds naming the resource that saturates first and putting a number on it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## More capacity, slower system: concurrency and scaling paradoxes (Q407–Q414)

### Q407. Sixty-four reconciliation workers finish later than sixteen

> **Scenario.** A bank's nightly card reconciliation inserts 90 million matched rows into one Azure SQL table keyed by an ever-increasing identity column. To finish sooner, the team raised parallel workers from 16 to 64. The job now takes 2 hours 50 minutes instead of 2 hours, database CPU sits at 45%, and the top wait is on page latches. The DBA wants a bigger tier. Why did more workers make the job slower, and what would you change before buying more capacity?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the nightly job that records which card transactions match has to finish before the morning. The team added four times as many workers and it finished 50 minutes later, while the database was more than half idle. Buying a bigger database would cost money every night and might make it slower still.

**The everyday analogy:** picture a wedding where every guest must sign the one open page of the guestbook. With 16 guests queuing, the pen changes hands quickly. With 64 guests crowding the table, people jostle, hand the pen back and forth and wait for the page to dry, so fewer names get written per minute. A bigger venue doesn't help; opening the book at several pages does. Where the analogy breaks: the database doesn't just make the extra guests wait in line; each one spins and retries for the page, so the crowd itself burns time.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** assuming the job is short of capacity, when it is queuing for one 8 KB page that every insert must write.

A clustered key on an ever-increasing identity column sends every new row to the **last page of the B-tree**. Each insert takes an exclusive page latch (`PAGELATCH_EX`) on that one in-memory page. Learn calls this last-page insert contention and notes that it typically shows up on servers with 16 or more CPUs. The extra 48 workers didn't add insert capacity. They added contenders for one latch.

Check it with the scenario's numbers:

| Workers | Duration | Rows a second | Time per row in flight (Little's law) |
|---|---|---|---|
| 16 | 7,200 s | 12,500 | 16 ÷ 12,500 = 1.3 ms |
| 64 | 10,200 s | about 8,800 | 64 ÷ 8,800 = 7.3 ms |

Throughput fell 29%, and each row now spends about 6 ms extra queuing for the page. CPU at 45% confirms the engine isn't compute-bound. A bigger tier adds cores, which adds more sessions able to collide on that page. That's why the DBA's fix can make things worse.

**How to prove it:** while the job runs, sample `sys.dm_exec_requests` for `PAGELATCH_EX`. Many sessions waiting on the same `wait_resource` (`db:file:page`) is the signature. Then run the job at 8, 16, 24 and 32 workers and plot rows a second. The curve peaks and then falls, the classic retrograde shape of contention.

**2. Production architectural fix**

1. **Tonight: go back to the peak of the curve.** Set workers to whatever the sweep shows (likely about 16). It costs nothing and restores the 2-hour run.
2. **Turn on the sequential-key optimisation.** Learn lists `OPTIMIZE_FOR_SEQUENTIAL_KEY` as the first remedy; it applies to Azure SQL Database and is off by default.

```sql
-- shape only - check the current docs
ALTER INDEX PK_CardMatch ON dbo.CardMatch
  SET (OPTIMIZE_FOR_SEQUENTIAL_KEY = ON);

SELECT wait_type, COUNT(*) AS sessions, MAX(wait_time) AS max_ms
FROM sys.dm_exec_requests
WHERE wait_type LIKE 'PAGELATCH%' OR wait_type LIKE '%LOG_RATE%'
GROUP BY wait_type;
```

3. **Insert fewer, bigger batches.** Row-by-row inserts take the latch once per row. Use `SqlBulkCopy` or table-valued parameters with batches of thousands of rows (illustrative: 5,000), so each latch hold writes a full page of rows.
4. **Spread the insert point if the latch still dominates.** Learn's other methods: make the identity a nonclustered primary key and cluster on a business key such as `(SettlementDate, MerchantId, Id)`, or lead with a hash bucket (`Id % 16`). Learn advises against a random GUID leading key because of page splits and low page density.
5. **Then look at the next ceiling.** With the latch gone, the job may hit Azure SQL's **transaction log rate governance**, visible as `LOG_RATE_GOVERNOR` waits. That ceiling is per service objective, and *that* is the point at which a bigger tier, or loading transient data into `tempdb` first, is the right purchase.
6. **Guardrail.** Make the worker count a measured setting, not a guess: record rows a second per run and alert when it falls by more than 10% (illustrative).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Back to 16 workers | Instant, free | Ceiling stays at 12,500 rows a second |
| `OPTIMIZE_FOR_SEQUENTIAL_KEY` | One statement, no schema change | Helps throughput; doesn't remove the hot page |
| Bulk batches | Far fewer latch acquisitions | Retry and partial-batch handling in code |
| Re-key or hash bucket | Removes the hot page | Range scans by `Id` get slower; migration effort |
| Bigger tier | More log rate and CPU | No help for the latch; recurring cost |

**Where this stops working:** once inserts are batched and spread, the limit moves to the log rate per tier. Then more workers and a bigger tier really do help, so measure `LOG_RATE_GOVERNOR` before refusing the upgrade.

**Edge cases and exceptions:**

- **Hash buckets break "latest rows" queries.** A report that reads `ORDER BY Id DESC` now touches 16 ranges. Keep a nonclustered index on `Id` for those reads, and test its own insert cost.
- **The same hot page can hide in a nonclustered index.** An index led by `GETDATE()` or `CreatedAt` has its own last page. Learn notes the contention can occur on nonclustered indexes too, so check every index, not just the clustered key.
- **Retries after a failed batch can double-insert.** If a worker times out mid-batch and retries, use a unique key on the source transaction ID so the database rejects the duplicate.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop the clustered index and load into a heap?
>
> **Quick answer:** A heap avoids the B-tree's last page, but inserts still compete for page allocation and you lose ordered reads for the matching queries that follow. It is a reasonable staging pattern: load a heap in parallel, then build the index once at the end. Measure the index build against the window.

> 🔗 **Go deeper:** [Q156. Nightly price import hits the log-rate ceiling](#perf-m03/h-q156-nightly-price-import-hits-the-log-rate-ceiling) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q408. Four-times-larger VMs serve fewer requests per core

> **Scenario.** A marketplace moved its product-detail service from 16-core to 64-core VMs to cut its node count. Each big VM handles only 2.3 times the traffic of a small one, p99 has risen from 70 to 190 ms, and CPU never passes 60%. Profiling shows threads queuing on one lock that guards the in-process price cache. The team plans to raise a support ticket about the new VM size. What is really limiting scale, and how do you choose between fixing the lock and going back to smaller VMs?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the team swapped many small servers for fewer big ones, expecting each big one to do four times the work. It does barely more than twice as much, and product pages got slower. The servers aren't faulty; the code makes every request queue for one shared door.

**The everyday analogy:** a restaurant moves from a kitchen with 16 cooks to one with 64, but there is still a single spice box with one lid, and every dish needs a pinch. Sixteen cooks rarely bump into each other at the box; sixty-four stand in line for it while their pans wait. Four small kitchens, each with its own spice box, would cook more. Where the analogy breaks: in software you can give every cook a free copy of the spice box for reading, because prices change rarely; real spices can't be copied for free.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating "bigger VM, lower throughput per core" as a hardware fault, when it is **Amdahl's law** applied to one lock. Amdahl's law says that if a fraction *s* of each request's work must run one at a time, speed-up on *N* cores is 1 ÷ (*s* + (1 − *s*) ÷ *N*), and can never exceed 1 ÷ *s*.

Fit it to the scenario:

- Ideal: 64 ÷ 16 = 4× the traffic. Observed: 2.3×, so each core does 2.3 ÷ 4 = 58% of the work it used to.
- Solving the ratio speed-up(64) ÷ speed-up(16) = 2.3 gives *s* ≈ **2%**. Check: speed-up(16) = 1 ÷ (0.02 + 0.98 ÷ 16) ≈ 12.3; speed-up(64) = 1 ÷ (0.02 + 0.98 ÷ 64) ≈ 28.3; 28.3 ÷ 12.3 ≈ 2.3.
- So about 2% of each request's time is spent holding the price-cache lock, and **no VM, however large, can deliver more than about 50 cores' worth** of this service in one process.

CPU stalls at 60% because threads are parked waiting for the lock, not computing. p99 rises from 70 to 190 ms because the lock is a single-server queue: as its utilisation approaches 100%, waits grow sharply. More cores per process push it there. Big VMs can also span NUMA nodes, so the lock's cache line bounces further between sockets, which lengthens each hold (check the VM size's topology).

**How to prove it:** `dotnet.monitor.lock_contentions` (System.Runtime meter, .NET 9 and later) climbing with load; a `dotnet-trace` contention view pointing at the cache's `lock`; and a sweep that runs one 64-core VM at 16, 32, 48 and 64 cores' worth of load, then fits the curve.

**2. Production architectural fix**

1. **Mitigate now: run more processes per big VM, or go back to small VMs.** Four pods of 16 cores on a 64-core node give four independent locks, so the node recovers close to 4× at once. This proves the diagnosis too.
2. **Fix the lock. A price cache is read-mostly, so readers shouldn't lock at all.** Publish an immutable snapshot and swap it atomically; readers just read the current reference.

```csharp
// shape only - check the current docs
private volatile FrozenDictionary<string, Price> _prices
    = FrozenDictionary<string, Price>.Empty;

public Price? Get(string sku) =>
    _prices.TryGetValue(sku, out var p) ? p : null;   // no lock

public void Refresh(IEnumerable<KeyValuePair<string, Price>> all) =>
    _prices = all.ToFrozenDictionary();               // one writer
```

   `FrozenDictionary` (.NET 8 and later) costs more to build and is optimised for reads. If prices change per SKU every second, use `ConcurrentDictionary` with per-key updates instead of rebuilding.
3. **Then choose VM size on cost and blast radius, not habit.** With *s* close to zero, compare cost per 1,000 requests at target p99 on 16-core versus 64-core nodes, and what fraction of capacity one VM failure removes (1 of N nodes).
4. **Guardrail.** Add a scaling test to CI: throughput at 4, 8, 16 and 32 threads must stay above 85% of linear (illustrative). A new lock on the hot path then fails the build, not the sale.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Back to 16-core VMs | Immediate, proven | Four times the nodes to patch; more connections to Redis and databases |
| Several pods per 64-core VM | Keeps fewer VMs | Same per-process ceiling; more pods to schedule |
| Lock-free snapshot | Removes the ceiling | Snapshot rebuild cost; brief staleness between swaps |
| `ConcurrentDictionary` | Fine-grained updates | Higher per-read cost than a frozen map |

**Where this stops working:** if the cache is rewritten so often that rebuilding a snapshot costs more CPU than the readers save (thousands of updates a second), use per-key concurrent updates or shard the cache by SKU hash, each shard with its own small lock.

**Edge cases and exceptions:**

- **A lock you can't see.** Removing the cache lock can expose the next serial point: a logging sink, a shared `Random`, a static `HttpClient` handler. Re-run the contention trace after every fix.
- **Readers holding an old snapshot.** A request that read the old map mid-swap prices with the old value. That is fine for display, but the checkout price must come from the pricing service of record, not the cache.
- **Server GC on 64 cores.** Server GC creates heaps per core by default, so memory per pod jumps on a big VM. DATAS (on by default since .NET 9) adapts heap count; check it is on before sizing memory requests.

#### Follow-up question and quick answer

> **Follow-up:** The fix is in. Should you still stay on 64-core VMs?
>
> **Quick answer:** Only if the numbers say so. Compare cost per 1,000 requests at the p99 target and the capacity lost when one VM fails: losing one of 10 big VMs removes 10% of capacity, losing one of 40 small ones removes 2.5%. Pick the size where headroom for one failure costs least.

> 🔗 **Go deeper:** [Q345. Recalculation threads beyond sixteen slow the job](#perf-m07/h-q345-recalculation-threads-beyond-sixteen-slow-the-job) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q409. Eight times more thumbnail threads, fewer thumbnails

> **Scenario.** A photo-sharing app resizes uploads in a worker pool on 8-vCPU nodes. To clear an evening backlog, an engineer raised each worker's thread count from 8 to 64. Throughput fell from 1,900 to 1,500 images a second per node, p99 per image doubled and memory use tripled, while CPU shows 100%. The engineer concludes the nodes are too small. Explain what the extra threads did to a CPU-bound workload, and how you would size the pool and prove the right number.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** resizing photos is pure number-crunching, and each server has eight processors. Telling it to work on 64 photos at once didn't add processors; it made them juggle. The backlog took longer to clear, and each photo waited longer.

**The everyday analogy:** a tailoring shop has eight sewing machines. The owner hires 64 tailors to clear the Diwali orders, so tailors now swap seats every few minutes, re-thread the needle, find their place in the garment and pile half-finished work on every table. Eight machines still sew at most eight garments at a time, and the shuffling eats sewing time. Where the analogy breaks: real tailors tire; threads don't, but each one keeps a half-decoded photo in memory, which is why memory tripled.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** reading 100% CPU as "the node is too small", when the CPU was already full at 8 threads and the extra 56 threads only added the cost of switching between them.

Work it through:

- At 8 threads: 8 vCPUs ÷ 1,900 images a second = **4.2 ms of CPU per image**. The cores were saturated already.
- At 64 threads: throughput fell 21% (1,900 to 1,500), so each image now costs 8 ÷ 1,500 = **5.3 ms of CPU**. About 1.1 ms per image, a fifth of all CPU, now goes on overhead.
- Little's law (items in a system = arrival rate × time in system) for the pool: 64 ÷ 1,500 = **43 ms** in the pool per image, against 8 ÷ 1,900 = 4.2 ms before. Each image shares a core with seven others, so its wall-clock time stretches about eight-fold. p99 only doubled because large images were already the slow tail; small images suffered most.

Where the 1.1 ms goes:

1. **Context switches.** The OS time-slices 64 runnable threads over 8 cores. Each switch is cheap on its own, but it happens constantly.
2. **Cache thrashing.** A decoded photo is megabytes; 8 in flight fit the CPU caches far better than 64. Every switch evicts another image's pixels, so cores stall on memory.
3. **Memory and GC.** 64 decode buffers instead of 8 triples memory and raises allocation pressure, so collection runs more often.
4. **Possible nested parallelism.** Some imaging libraries parallelise internally. 64 threads, each spawning more, multiplies the oversubscription (check your library's settings).

**How to prove it:** run a thread-count sweep on one node with a fixed, replayed image mix: 4, 6, 8, 10, 12, 16 and 32 threads. Record images a second, p99 and memory. The throughput peak sits at or just above the vCPU count; past it, throughput falls and p99 climbs. Also compare involuntary context switches per second (from `pidstat -w` on the node) at 8 and 64.

**2. Production architectural fix**

1. **Now: set the CPU stage back to 8 threads per node.** That alone restores 1,900 images a second.
2. **Split I/O from CPU.** Downloading the original and uploading thumbnails is waiting, not computing. Run it with async I/O and a bounded channel feeding a CPU pool sized to the core count:

```csharp
// shape only - check the current docs
var work = Channel.CreateBounded<Upload>(new BoundedChannelOptions(32)
    { FullMode = BoundedChannelFullMode.Wait });
var cpuWorkers = Enumerable.Range(0, Environment.ProcessorCount)
    .Select(_ => Task.Run(async () => {
        await foreach (var u in work.Reader.ReadAllAsync())
            await SaveAsync(Resize(u));   // Resize is CPU-only
    })).ToArray();
```

   The bounded channel is the backpressure: when the CPU pool is busy, the downloader waits instead of piling decoded images into memory.
3. **Clear backlogs by adding nodes, not threads.** Scale the worker deployment on queue depth (KEDA). Illustrative: a backlog of 3 million images over 20 nodes at 1,900 a second is 3,000,000 ÷ 38,000 ≈ 79 seconds.
4. **Match the container to the pool.** If the pod's CPU limit is below 8, the kernel throttles it; set the CPU request and the thread count from the same value.
5. **Guardrail.** Keep the sweep as a benchmark in CI and fail it if the chosen thread count is more than 10% off the peak (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Threads = vCPUs | Peak throughput, small memory | One slow image blocks a core |
| Threads slightly above vCPUs | Covers brief I/O or page faults | Find the number by sweep, not formula |
| Separate I/O stage | Keeps CPUs busy during downloads | Two pools and a channel to operate |
| More nodes | Linear backlog clearance | Cost while scaled out; cold start of new nodes |

**Where this stops working:** if resizing is offloaded to a GPU or the library becomes I/O-heavy (for example, streaming from slow storage), the right pool size rises above the core count, and only the sweep will tell you by how much.

**Edge cases and exceptions:**

- **One giant panorama.** A 200-megapixel upload can hold a core for seconds. Route images above a size threshold to a separate queue so they don't block the thumbnail stream.
- **Hyper-threading.** 8 vCPUs may be 4 physical cores with two hardware threads each. CPU-heavy pixel loops often gain little from the second thread, so the sweep may peak below 8.
- **A pool sized from the host, not the container.** Current .NET versions base `Environment.ProcessorCount` on the container's CPU limit (check your runtime version), but other runtimes and native libraries may read the host's core count. Read the effective count and log it at start-up.

#### Follow-up question and quick answer

> **Follow-up:** Would async/await fix this?
>
> **Quick answer:** No. Async frees threads while they wait on I/O; resizing never waits, it computes. Async helps the download and upload stages around the CPU pool, which is exactly where you should use it, but the CPU stage still wants one busy thread per core.

> 🔗 **Go deeper:** [Q345. Recalculation threads beyond sixteen slow the job](#perf-m07/h-q345-recalculation-threads-beyond-sixteen-slow-the-job) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q410. More order consumers and more redeliveries

> **Scenario.** A retailer processes orders from a Service Bus queue in peek-lock mode. Before a sale it raised consumers from 10 to 60 instances, each prefetching 500 messages, expecting six times the throughput. Instead, completed orders per minute fell 15%, redelivery counts rose sharply and some orders were processed twice. Each order takes about 400 ms to handle. Why did more consumers slow the queue down, and how do you size prefetch, lock duration and instance count together?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** each order-processing server grabs 500 orders at a time and reserves them, but the reservation runs out before it gets through the pile. Expired orders go back to the queue, another server picks them up, and both process the same order. Adding servers made the piles bigger and the waste worse.

**The everyday analogy:** in a busy library, each reader may reserve 500 books, and a reservation lapses after one hour. A reader who gets through 120 an hour sees most of the pile lapse; the books go back to the shelf, another reader reserves them, and some get read twice. Sixty readers hoarding 500 each makes it worse. Where the analogy breaks: a lapsed library reservation wastes nothing, but a lapsed order lock can mean a customer charged or a parcel shipped twice.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "six times the consumers, six times the throughput". Prefetch, lock duration and handler concurrency form one equation, and adding instances made each side of it worse.

Learn's prefetch guidance is explicit: in peek-lock mode, prefetched messages are locked in the buffer and **the lock timer starts at the moment of prefetch**. If a lock expires in the buffer, the message is treated as abandoned and redelivered, and its delivery count goes up. Learn says the lock duration must at least exceed the processing time of the whole buffer plus one message. The default lock is 1 minute; the maximum is 5.

The buffer equation, per instance: **time a message waits = prefetch × handling time ÷ concurrency**.

- With the processor's default `MaxConcurrentCalls` of 1: 500 × 0.4 s = **200 s**, more than three times a 60-second lock. Almost every message would expire, so the team must already run higher concurrency.
- With 4 concurrent handlers per instance (illustrative): 500 × 0.4 ÷ 4 = **50 s**. That just fits a 60-second lock with 10 instances.
- Sixty instances put six times the concurrency on the same order database and payment service. If handling stretches only 20%, to 480 ms, the wait becomes 500 × 0.48 ÷ 4 = **60 s**. The tail of every buffer now expires.

It feeds itself: expired messages are redelivered and processed again while the first handler's `Complete` fails with a lost lock, and the duplicate work slows handling further. Meanwhile 60 × 500 = **30,000 orders** sit locked in buffers where idle instances can't reach them. Completed orders fall even though work done rises.

**How to prove it:** compare the delivery-count distribution, lost-lock exceptions and handler duration before and after, and the time from enqueue to handler start, which exceeds the lock duration for redelivered messages.

```mermaid
sequenceDiagram
    participant Q as Queue
    participant A as Instance A buffer
    participant B as Instance B buffer
    participant DB as Order database
    Q->>A: prefetch 500, lock clock starts now
    A->>DB: handle orders 1 to 450 in time
    Note over A: orders 451 to 500 lock expires in buffer
    Q->>B: redeliver 451 to 500, delivery count up
    A->>DB: handle order 460 late
    B->>DB: handle order 460 again
    A->>Q: Complete 460 fails, lock lost
    B->>Q: Complete 460 succeeds
```

**2. Production architectural fix**

1. **Now: cut prefetch, not instances.** Drop prefetch to about twice the handler concurrency (4 handlers, prefetch 8). Prefetch only hides the receive round trip, a few milliseconds, against 400 ms of work, so a deep buffer buys almost nothing.
2. **Size instance count from the bottleneck, using Little's law** (concurrent handlers = throughput × handling time). For a target of 300 orders a second (illustrative): 300 × 0.4 = **120 concurrent handlers**, for example 30 instances × 4. Then check that the order database can serve 300 orders a second; if it can't, more handlers only lengthen its queue.
3. **Set lock duration with margin, and renew for outliers.** Keep the lock comfortably above prefetch × handling time ÷ concurrency (8 × 0.4 ÷ 4 = 0.8 s, so a 30-60-second lock is generous). Set `MaxAutoLockRenewalDuration` to cover slow orders. Renewal doesn't help messages still sitting in the buffer, which is why prefetch must stay small.
4. **Make the handler idempotent.** Use the order ID as `MessageId` and record processed IDs under a unique constraint in the same transaction as the side effect. Service Bus duplicate detection only drops repeated *sends* with the same `MessageId` in its window; it does nothing for redelivery after a lost lock.
5. **Guardrail.** Alert on delivery count above 1 for more than 1% of messages (illustrative), and scale on queue depth with a maximum instance count derived from the downstream budget.

**3. Key trade-offs**

| Setting | Higher value | Lower value |
|---|---|---|
| Prefetch | Saves receive round trips | Less hoarding, fewer lapsed locks |
| Lock duration | Survives slow handlers | A crashed instance's messages return sooner |
| Instance count | More parallelism | Less pressure on shared downstreams |

**Where this stops working:** when handlers are sub-millisecond, receive round trips dominate and a large prefetch is right, as Learn notes for cheap processing. The equation still holds; it just allows a much bigger buffer.

**Edge cases and exceptions:**

- **Abandoned messages jump the queue order.** With prefetch on, an abandoned message is fetched again and placed at the end of the local buffer, so the handler sees orders out of sequence. If order matters per customer, use sessions.
- **Poison orders hit the delivery limit quickly.** The default maximum delivery count is 10. With lapsing locks inflating counts, healthy orders can reach the dead-letter queue. Watch `MaxDeliveryCountExceeded` and replay after the fix.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set the lock to the 5-minute maximum and keep prefetch at 500?
>
> **Quick answer:** It hides the expiry but keeps 30,000 orders hostage in buffers, and when an instance crashes its 500 orders wait up to 5 minutes before anyone can process them. During a sale that is a visible stall. A small prefetch fixes the cause; a long lock only moves the pain to failures.

> 🔗 **Go deeper:** [Q253. Prefetch 500 and locks that expire unseen](#sa-m06/h-q253-prefetch-500-and-locks-that-expire-unseen) · [Q63. Queue-depth autoscaling overruns a core banking ceiling](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling)

### Q411. Multithreading order validation raised p99.9 fourfold

> **Scenario.** A brokerage's order-validation stage ran on one thread, checking orders in sequence with a p99.9 of 40 microseconds. To handle a doubling of order flow, the team spread it across four threads that share position state behind a lock. Throughput rose only 30%, and p99.9 climbed to 160 microseconds with frequent spikes. The team now wants eight threads. What went wrong, and how would you scale validation without sharing mutable state across threads?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before an order reaches the market, a fast check confirms the client can afford it. One worker did this very quickly; four workers sharing one ledger of positions mostly wait for each other, and some orders now wait four times longer. Eight workers would wait even more.

**The everyday analogy:** a bank counter has one cashier with one ledger book. To serve more customers, the manager adds three cashiers but keeps one ledger, so they pass the book back and forth, and sometimes the cashier holding it answers the phone while three others stand idle. Give each cashier their own ledger for their own customers and they never need to share. Where the analogy breaks: some limits, such as the whole firm's credit, genuinely span every customer, so one shared figure remains; you have to split that figure up, not just the books.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating threads as capacity when the work is mostly serialised behind one lock. Amdahl's law (speed-up on *N* threads = 1 ÷ (*s* + (1 − *s*) ÷ *N*), where *s* is the share of work that must run one at a time) explains both numbers.

- Four threads gave 1.3×. Solving 1 ÷ (*s* + (1 − *s*) ÷ 4) = 1.3 gives *s* ≈ **0.69**: about 69% of the effective work, including the lock hand-offs, runs one thread at a time.
- Eight threads would give 1 ÷ (0.69 + 0.31 ÷ 8) ≈ **1.37×**, not the 2× the flow needs.

The tail got worse for three reasons, all caused by sharing:

1. **Lock hand-off.** When the lock is contended, a waiting thread may park, and waking a parked thread costs microseconds to tens of microseconds of scheduler time (illustrative). On a 40-microsecond budget, one hand-off is a large share.
2. **Lock-holder pre-emption.** If the OS deschedules the thread holding the lock, every other thread waits for a whole scheduling slice, often milliseconds. Those are the "frequent spikes".
3. **Cache-line ping-pong.** Position state written by four cores moves between their caches on every update, so each access is slower than on one thread.

**How to prove it:** per-stage latency histograms (HdrHistogram) from a constant-rate load generator, so slow orders don't hide queued ones; lock contention counts; and the spike timestamps against scheduler data showing the lock holder was descheduled.

**2. Production architectural fix**

1. **Stop at four threads; don't go to eight.** The arithmetic says eight buys about 5% more.
2. **Partition position state so each thread owns a disjoint slice (the single-writer principle).** Route each order by a hash of its account to one of *N* partitions. Each partition has its own thread, its own positions and its own inbound queue. Nothing is shared, so nothing is locked, and orders for one account stay in sequence because they always reach the same thread.

```text
  gateway --> router: hash(account) mod 4
    |-> q0 -> thread 0: accounts A..   (own state)
    |-> q1 -> thread 1: accounts B..   (own state)
    |-> q2 -> thread 2: accounts C..   (own state)
    '-> q3 -> thread 3: accounts D..   (own state)
  firm limit: split into 4 allowances, coordinator
  tops up a partition that runs low (rare path)
```

3. **Split firm-wide limits into allowances.** Aggregate checks (firm credit, desk exposure) can't live in one partition. Give each partition an allowance of the limit, for example a quarter each, and let a coordinator rebalance them asynchronously when one runs low. The hot path stays lock-free; only the rare top-up is coordinated, and a partition that can't get more allowance rejects conservatively.
4. **Make each thread predictable.** Use single-producer, single-consumer ring buffers between router and partitions, pin each partition thread to its own core, busy-spin rather than park, and avoid allocation on the hot path so the garbage collector has nothing to do.
5. **Guardrail.** A CI benchmark records throughput and p99.9 per partition count; adding a shared structure to the hot path shows up as the curve flattening.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Partition by account | Near-linear scale, no locks | Router hop; rebalancing partitions is a planned operation |
| Limit allowances | Firm checks stay off the hot path | A partition can reject while another has headroom |
| Pinned, spinning threads | Removes wake-up latency | Dedicated cores burn power even when idle |
| Eight threads with the lock | No redesign | About 1.37×, worse tail |

**Where this stops working:** when one account alone produces more orders than one core can validate, for example a single market maker at 40% of flow. Then you must split that account's checks by instrument with their own allowances, or give it a dedicated faster path.

**Edge cases and exceptions:**

- **Skewed hash.** Four partitions don't mean four equal loads. If the top 10 accounts land on one partition, it saturates first. Assign heavy accounts explicitly and hash the rest.
- **Allowance starvation at market open.** A burst can drain one partition's allowance before the coordinator reacts. Size top-ups from the opening minute's flow, and alert when top-up latency rises.
- **Cross-account orders.** A block order allocated across many sub-accounts touches several partitions. Route it to a coordinator path that reserves each partition's part in turn, and accept that it runs slower.

#### Follow-up question and quick answer

> **Follow-up:** A risk officer asks how you guarantee the firm limit is never exceeded if partitions check independently.
>
> **Quick answer:** Each partition can only spend its own allowance, and the allowances sum to at most the firm limit, so the total can't be exceeded. The coordinator moves unused allowance between partitions; it never creates new limit. The cost is occasional conservative rejections, which you measure and report.

> 🔗 **Go deeper:** [Q20. Payroll funding account locks up salary day](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day) · [5. Avoiding garbage-collection pauses in .NET](#fin-matching-engine/h-5-avoiding-garbage-collection-pauses-in-net)

### Q412. Six-replica minimum splits caches and raises conflicts

> **Scenario.** A banking group's resilience standard requires every tier-one service to run at least six replicas across zones. A customer-limits service that keeps account state in a local in-memory cache went from two replicas to six. Its cache hit ratio fell from 90% to 55%, database reads tripled, and optimistic-concurrency conflicts on limit updates rose fivefold, lifting p99 from 30 to 140 ms. The standard's owners say resilience cannot cost performance. How do you reconcile the two, and should the standard change?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a group-wide rule says important services must run six copies so a data-centre failure can't take them down. One service kept a private memory of customer limits in each copy, so six copies meant six separate, half-empty memories that kept disagreeing. Customers now wait longer, and the database works harder.

**The everyday analogy:** a building society opens six counters instead of two, and each clerk keeps a personal card index of customers. A customer who visits a different counter each time finds their card missing, so the clerk phones head office. When one clerk updates a card, the other five still hold the old version and their next update gets refused. Where the analogy breaks: in software you can route each customer to the same counter every time, which a queue of real people would resent.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "six replicas is free resilience". The standard counts copies; the service's design assumed each copy saw most of the traffic.

Two mechanisms, both with simple arithmetic:

- **Hit ratio.** With random load balancing, each replica sees one sixth of each account's requests instead of one half, so an entry is three times more likely to expire before its next use. Each replica also caches the same accounts, so the useful cache space is one sixth of what you pay for. Misses per 100 requests rose from 10 to 45. Some database reads never depended on the cache (updates read the row too), so total reads tripling rather than rising 4.5-fold fits.
- **Conflicts.** A limit update writes the database and refreshes only the local cache. With two replicas, one other copy is left stale; with six, **five** are. The next update from a stale replica carries an old version and fails its optimistic-concurrency check. One stale copy to five matches the **fivefold** rise in conflicts.

p99 went from 30 to 140 ms because more requests pay a database read, and conflicting updates retry.

**How to prove it:** per-replica hit ratio and the number of distinct accounts cached on each replica; conflict rate split by whether the read came from cache; and a test at six replicas with account-affinity routing turned on.

**2. Production architectural fix**

1. **Now: read the version from the database on the update path.** Limit updates should never trust a cached version. This alone removes most conflicts at the cost of one indexed read per update.
2. **Give each account an owner replica.** Route by consistent hash of the account ID (for example a mesh or gateway hash on a header), so each replica holds one sixth of the accounts and serves all their traffic. The hit ratio returns above 90% (there is no duplication now), and each account has one writer, so conflicts largely disappear. When a replica is lost, consistent hashing moves only its sixth of accounts.
3. **Or move state out of the process.** A shared cache (Azure Managed Redis) with a short in-process tier keeps one copy of the truth. Choose this when routing affinity isn't available.
4. **Fix the standard, not just the service.** State the outcome, not the count: "survives the loss of one zone at peak load with p99 within SLO". Six replicas across three zones is one way to meet that; a service with affinity or external state meets it with fewer side effects. Add a clause: services holding in-process state must declare affinity or a shared cache before they scale out.
5. **Governance.** The resilience standard is owned by the architecture review board. Change it through the board, with the platform team and two or three tier-one service owners. Measure success per service: zone-loss drill result, p99 at peak, cache hit ratio and conflict rate, reported quarterly.

**The enterprise lever:** the cost of the standard is real. Here it was about 110 ms of p99 and three times the database reads for this one service. Publish that cost, so the board trades resilience and performance knowingly rather than by decree.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Version read on update | Conflicts fall at once | One extra read per update |
| Account-affinity routing | Hit ratio and single writer restored | Hot accounts load one replica; rebalancing on scale events |
| Shared cache | One copy, any replica serves | Network hop; another tier to run |
| Outcome-based standard | Fits each service's design | Harder to audit than a replica count |

**Where this stops working:** affinity breaks down when one account is hot enough to overload its owner replica, for example a corporate client with thousands of cards. Then that account needs its own sharded counters or the shared-cache design.

**Edge cases and exceptions:**

- **Zone loss with affinity.** Losing a zone moves a third of the accounts to new owners with cold caches. Pre-warm on ownership change, or accept a short burst of database reads and size the database for it.
- **Rolling deployments.** Each restarted replica drops its cache. With six replicas, a deploy is six cold-cache events. Use surge settings that add a pod before removing one, and warm the new pod's slice before it takes traffic.
- **Read-your-writes across channels.** A customer who raises a limit in the app and immediately pays by card may hit two services. Make the authorisation path read limits from the owner or the database, never from a stale copy.

#### Follow-up question and quick answer

> **Follow-up:** The standard's owners ask for one rule that works for all 300 tier-one services. What is it?
>
> **Quick answer:** "Survive the loss of one zone at peak without breaching the service's SLO, proven by a quarterly drill." Replica count becomes each team's design choice, reviewed against that test. Services that hold state must show how it survives scale-out, which is the question this incident should have prompted.

> 🔗 **Go deeper:** [Consistent hashing, step by step](#sd-replication-sharding/h-consistent-hashing-step-by-step) · [Sticky sessions: how they work, and why they hurt](#sd-scaling/h-sticky-sessions-how-they-work-and-why-they-hurt)

### Q413. Raising every autoscaling ceiling slowed the whole sale

> **Scenario.** After last year's Black Friday, a retail group concluded that autoscaling limits had throttled sales, so it raised every service's maximum replica count fourfold across 40 teams. This year the estate scaled out as planned, but connections to the shared order database and Redis passed their limits within ten minutes, and checkout p99 rose from 1.1 s to 7 s. Leadership now wants to remove the limits entirely. What did the review get wrong, and how should limits be set around shared dependencies?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** last year, services hit their size limits during the sale, so this year every team was allowed four times as many copies. Those copies all lean on the same order database and cache, which have fixed capacity, so the extra copies just formed a longer queue. Checkout became six times slower at the most valuable hour of the year.

**The everyday analogy:** at a cricket stadium, every food stall is allowed to quadruple its staff for the final, but all the stalls share one service lift to the kitchen. The lift doesn't get faster; it gets a longer queue of runners, and every order waits for it. Hiring more runners makes the queue longer, not the service quicker. Where the analogy breaks: a runner waiting for a lift costs only time, but each idle service replica holds open database connections, which use up the database's own limited workers.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** concluding that the ceiling was the bottleneck because services hit it. Services scale out when they are slow, and last year they were slow because the shared order database was saturated. The replica ceilings were acting as an accidental limit on load to the database.

The arithmetic (illustrative estate):

- 12 checkout-path services use the order database; each pod's SqlClient pool allows up to 100 connections by default. Last year: 12 × 20 pods = 240 pods. This year: 960. Even at 10 active connections per pod, that is **9,600 concurrent requests** offered to one database whose workers, log rate and CPU didn't change. Azure SQL rejects new requests when worker or session limits are reached (error 10928).
- Little's law (requests in flight = throughput × time in system): if the database completes a fixed number of queries a second, quadrupling the queries in flight roughly quadruples the time each one takes, before retries make it worse. That is how p99 went from 1.1 to 7 s.
- Redis behaves the same way: connection counts rise with pods, and scale-out triggers a storm of new TLS connections just as load peaks.

**How to prove it:** plot pods per service, database `sessions` and worker usage, Redis connected clients and server load, and checkout p99 on one timeline. Saturation of the shared tier precedes the latency jump, and adding pods coincides with it getting worse.

```mermaid
flowchart LR
    db["Azure SQL Database<br/>workers, log rate"] --> reg["Dependency budget<br/>registry"]
    rd["Azure Managed Redis<br/>connections, ops"] --> reg
    reg --> alloc["Per-service share<br/>of each budget"]
    alloc --> max["maxReplicas x pool size<br/>within the share"]
    max --> gate["Admission policy<br/>at deploy time"]
    gate --> test["Whole-estate peak test"]
    test -->|"saturates"| alloc
    edge["Waiting room at the edge"] --> svc["Checkout services"]
    svc --> db
```

**2. Production architectural fix**

1. **On the day: queue at the edge.** Put checkout behind a waiting room so admissions match what the order database can finish, and cut pool sizes on non-checkout services that share it.
2. **Derive limits backwards from each shared dependency.** Each dependency owner publishes a capacity budget: database workers and log rate, Redis connections and operations a second, measured by load test. The budget is split between consuming services by business priority, checkout first.
3. **Turn shares into settings.** For each service: maxReplicas × pool maximum ≤ its connection share, and an in-process concurrency limiter (for example `ConcurrencyLimiter` from `System.Threading.RateLimiting`) on calls to the dependency. Pods beyond the share would only wait, so the ceiling is the point where scaling stops helping.
4. **Scale on the right signal.** Autoscale stateless front ends on demand, but stop scaling a service when its dependency's saturation signal (worker usage, Redis server load) passes its threshold; add capacity to the dependency instead.
5. **Rehearse the estate, not the team.** One peak load test across all 40 teams' services together, because per-team tests each see a healthy, idle database.

**The enterprise lever:** a **dependency budget registry** owned by platform engineering, with dependency owners publishing budgets and the peak-readiness forum (chaired by the CTO's delegate) approving allocations. An admission policy (for example Azure Policy for AKS) rejects a deployment whose maxReplicas × pool size exceeds its allocation. Roll out in three phases: the 12 checkout-path services before the next peak, then all 40 teams, then automated enforcement. Success: no shared dependency above 80% saturation at peak (illustrative), checkout p99 within SLO, and peak-hour conversion, funded by revenue per checkout minute against the cost of database headroom.

**Removing the limits?** No. That turns the next misdiagnosis into an outage with an unbounded cloud bill. Limits should be derived, not deleted.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Budgeted ceilings | Shared tiers stay inside their capacity | Teams lose freedom to scale alone |
| Waiting room | Checkout stays fast for those admitted | Some shoppers wait; needs clear messaging |
| Bigger database | Raises every budget | Cost all year for one peak; still has a ceiling |
| No limits | Simple | Unbounded load and spend on the weakest tier |

**Where this stops working:** budgets only hold if dependencies are measured honestly. If the order database is sharded or moved to a scale-out store, re-derive the budgets; a static registry describing last year's database is worse than none.

**Edge cases and exceptions:**

- **Pool sizes hide in config.** A service with a 400-connection pool and 10 pods uses as much as one with 100 and 40. Budget connections, not pods, and read pool settings from deployed config.
- **Retries multiply load.** At 7 s p99, clients time out and retry, doubling offered load. Cap retries and use jittered backoff, or the budget is spent twice.

#### Follow-up question and quick answer

> **Follow-up:** A team says its service is stateless and should never have a ceiling. Do you agree?
>
> **Quick answer:** Stateless means it holds no data, not that it has no dependencies. If every pod calls the order database or Redis, its ceiling is that dependency's share. A truly self-contained service, such as a static content renderer, can have a high ceiling bounded only by cost.

> 🔗 **Go deeper:** [Q160. Payday queue exposes unowned shared bottlenecks](#perf-m04/h-q160-payday-queue-exposes-unowned-shared-bottlenecks) · [Q620. Connection storms from Flex Consumption bursts](#sa-m13/h-q620-connection-storms-from-flex-consumption-bursts) · [Q125. Sixty teams exceed the regional vCPU quota](#perf-m03/h-q125-sixty-teams-exceed-the-regional-vcpu-quota)

### Q414. Nine chat regions deliver group messages slower than three

> **Scenario.** A messaging group expanded from three to nine regions so that users connect closer to home. Connection latency fell by 40 ms, but group-message delivery p99 rose from 300 to 520 ms and inter-region traffic tripled, because the members of a typical group chat now sit in 3.4 regions instead of 1.6, and every message is relayed between them. The board expected nine regions to be faster everywhere. Why were they not, and how would you place chat state and choose the region count?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the company built more data centres so each user is closer to one. Connecting got slightly faster, but a message to a group now has to travel between more data centres before everyone sees it, so group chats got slower and the network bill grew.

**The everyday analogy:** a family spread across cities used to post letters through three big sorting offices; now nine local post offices are closer to each home. Dropping a letter off is quicker, but a letter to the whole family must now be passed between more offices before it reaches everyone, and the family only feels it has "arrived" when the last cousin gets it. Where the analogy breaks: in a network the offices can forward copies to every other office at the same time, so the cost is the slowest path, not the sum of all paths, provided you design for that.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** optimising the latency you can see on a map (connect time) instead of the latency users feel in a group (the slowest member's delivery).

- **Connection latency is paid once per connection, delivery latency on every message.** Saving 40 ms on connect barely matters to an open chat session.
- **More regions per group means more relays.** Relays per message are regions per group minus one: 0.6 before, 2.4 now, about **four times** as many by the averages. The measured tripling of inter-region traffic is in the same range, and inter-region outbound transfer is billed.
- **A group message is as slow as its slowest leg.** If each leg has its own tail, the message's p99 sits deeper in each leg's tail as legs multiply. With independent legs, the message p99 equals each leg's quantile *q* where *q* to the power of the leg count is 0.99: with 1.6 legs that is about each leg's **p99.4**; with 3.4 legs, about **p99.7**. The new legs are also longer, because members now sit in more distant regions.

Together they turned 300 ms into 520 ms.

**How to prove it:** break delivery p99 down by the number of regions a group spans (1, 2, 3, 4+), and trace one message's path. If relays are chained (sender region to a state region to the others), the trace shows sequential hops that a parallel design would remove.

**2. Production architectural fix**

1. **Separate connection edges from chat state.** Keep nine regions as **gateways** that terminate connections close to users. Place conversation state and ordering in a smaller set of **hub regions** (three or four).
2. **Give every conversation a home hub.** Choose it from where its members and senders are, and re-home periodically as membership changes. A message goes sender gateway to home hub (one backbone hop), where it is ordered and stored, then out to every member gateway **in parallel**. Two hops at most, never a chain.
3. **Choose the region count with a model, not a map.** Replay a week of real messages through candidate layouts (3, 4, 5, 7 or 9 hubs) and score each on message-weighted delivery p99, cross-region GB per million messages and the connect latency for the worst-served 5% of users. Choose the smallest count that meets the delivery target.
4. **Respect residency.** Where a regulator requires messages to stay in a country, pin those conversations' home to an in-country hub, and accept the latency for members abroad.

**The enterprise lever:** region placement is a product and architecture decision, owned by the architecture board with the product owner for messaging. Fund it with a unit cost: inter-region GB and compute per million messages, set against the delivery p99. Roll out in phases: re-home the largest and most active groups first (they produce most relays), then move the long tail, then retire state from gateway-only regions. Success means group delivery p99 back under 300 ms and cross-region traffic per message falling.

**3. Key trade-offs**

| Layout | Delivery p99 | Cost and risk |
|---|---|---|
| Nine full regions | Worst for spread groups | Most relays and egress |
| Nine gateways, three or four hubs | Best for most groups | Hub failover must be planned |
| Three full regions | Good for groups, slower connect | Fewer places to fail over |

**Where this stops working:** for one-to-one chats between users in the same distant region, a hub elsewhere adds a hop both ways. Let such conversations be homed in their shared gateway region; hubs pay off only for groups that span regions.

**Edge cases and exceptions:**

- **Huge broadcast groups.** A channel with millions of members spans every region anyway. Treat it as fan-out through a publish pipeline with per-region distribution, not as a chat with a home hub.
- **Re-homing mid-conversation.** Moving a conversation's home while messages flow can reorder them. Freeze writes for a few hundred milliseconds, move the sequence counter, then resume.
- **Hub loss.** If a hub region fails, its conversations need a new home with their recent history. Replicate each conversation's log to a second hub asynchronously and accept a small loss window, stated in the SLO.

#### Follow-up question and quick answer

> **Follow-up:** The board asks why it shouldn't just shut six of the nine regions.
>
> **Quick answer:** The gateways still earn their keep on connection setup and reconnects over poor mobile networks, and they cost far less than full stacks. Keep them thin, move state to hubs, and judge every region by message-weighted delivery p99 and cost per million messages.

> 🔗 **Go deeper:** [Q44. Home-region writes slow travelling messengers](#perf-m01/h-q44-home-region-writes-slow-travelling-messengers) · [Q112. How many regional stamps a social network needs](#perf-m03/h-q112-how-many-regional-stamps-a-social-network-needs) · [Q195. Cross-zone hops double chat delivery p99](#perf-m04/h-q195-cross-zone-hops-double-chat-delivery-p99)

> **Mini-challenge:** *(Solution Architect)* A bank's statement service renders PDFs from a Service Bus queue in peek-lock mode with the default 1-minute lock. Each PDF needs about 40 ms of pure CPU on an 8-vCPU pod (illustrative). To clear the month-end backlog, an engineer sets 64 concurrent handlers and a prefetch of 10,000 per pod. Their maths: buffer wait = prefetch × handling time ÷ concurrency = 10,000 × 0.04 ÷ 64, about 6 seconds, well inside the lock. Predict what happens, then fix the settings.

<details><summary>Answer</summary>

The twist: the formula is right, but the 40 ms isn't. Rendering is CPU-bound, so 64 handlers share 8 cores and each PDF's wall-clock time stretches. The pod tops out at 8 ÷ 0.04 = 200 PDFs a second, whatever the handler count ([Q409](#perf-m09/h-q409-eight-times-more-thumbnail-threads-fewer-thumbnails)). If switching and cache thrashing add about a quarter, as in Q409, each PDF costs 50 ms of CPU: 160 a second. Little's law gives the real handling time: 64 ÷ 160 = 0.4 s. So the buffer wait is 10,000 × 0.4 ÷ 64 = 62.5 s, past a lock whose clock started at prefetch ([Q410](#perf-m09/h-q410-more-order-consumers-and-more-redeliveries)). The tail of every buffer expires and is rendered twice.

The fix: 8 handlers, one per core, and prefetch 16, so the wait is 16 × 0.04 ÷ 8 = 0.08 s. Scale with pods, not threads: 1.2 million statements in 20 minutes is 1,000 a second, so 5 pods. Key the handler on statement ID.

</details>

## Optimisations and caches that backfire (Q415–Q422)

### Q415. Maximum compression on small internal responses

> **Scenario.** A marketplace's platform team turned on maximum-level compression for every HTTP response between its 80 internal services, to save bandwidth. Most responses are 2 to 4 KB of JSON on a 25 Gbps network. Afterwards, fleet CPU rose 18%, the pricing service's p99 went from 22 to 41 ms, and the network saving was too small to show on the bill. The team still calls compression best practice. When does compression pay, and what policy would you set instead?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the team squeezed every message between its internal services as hard as possible to save network capacity. The messages were tiny and the network was huge, so almost nothing was saved, while every server worked harder squeezing and unsqueezing. Prices on product pages now load nearly twice as slowly.

**The everyday analogy:** an office decides every sandwich must be vacuum-packed before it is carried across the corridor to the meeting room, to save space in the corridor. The corridor was never full, the walk takes seconds, and each sandwich now spends minutes in the packing machine. Vacuum-packing pays when you post food abroad, not across the hall. Where the analogy breaks: compression also changes security, because squeezing secret data alongside data an attacker controls can leak the secret through the size of the result.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "compression is best practice". It is a trade of CPU time for bytes, and it only pays when bytes are the scarce or billed resource.

Do the arithmetic for one 4 KB response on 25 Gbps:

- Time on the wire: 4,096 × 8 bits ÷ 25 × 10⁹ bits a second ≈ **1.3 microseconds**.
- Compressing JSON by even 70% saves about **0.9 microseconds** per response.
- Maximum-level compression costs far more CPU than that on every response at the sender, plus decompression at the receiver (illustrative: tens to hundreds of microseconds; measure your own payloads). That is a trade of hundreds of microseconds for one.

Then multiply along the call path. A pricing request fans out to several services; each hop compresses and decompresses, and 18% more CPU across the fleet raises utilisation, so every queue in front of every core grows. That is how p99 went from 22 to 41 ms.

And the bill never moved because, per Learn, Azure doesn't charge for data transfer between availability zones in the same region, and transfer within one zone is free too. Internal east-west traffic was never a line item.

Learn's guidance on ASP.NET Core response compression agrees on the shape: don't compress very small responses (it gives a floor of about 150 to 1,000 bytes), the providers default to the **fastest** level, and the team overrode that to the slowest.

**How to prove it:** a CPU profile showing time in the compression and decompression routines; p99 per hop with compression off for one canary service; and bytes saved per service multiplied by your actual transfer price for that path, which is zero within a region.

**2. Production architectural fix**

1. **Now: switch compression off for east-west traffic inside a region.** One canary first, then the fleet. Expect most of the 18% CPU back.
2. **Write a policy based on where bytes cost something:**
   - **Internet-facing responses:** compress at the edge or gateway, fastest or medium level, for text payloads above a few KB (illustrative: 1 KB).
   - **Cross-region replication and bulk transfers:** compress, because inter-region outbound transfer is billed and links are longer.
   - **Large internal payloads** (illustrative: above 64 KB, such as catalogue exports): compress at the fastest level.
   - **Small internal RPCs:** don't compress. If size matters, use a compact binary format instead, which cuts bytes and CPU together.
3. **Keep the default level.** In ASP.NET Core the Brotli and Gzip providers default to `CompressionLevel.Fastest`; ASP.NET Core 11 also adds Zstandard and prefers it when the client accepts it.

```csharp
// shape only - check the current docs
builder.Services.AddResponseCompression(o =>
    o.MimeTypes = new[] { "application/json" });
builder.Services.Configure<BrotliCompressionProviderOptions>(o =>
    o.Level = CompressionLevel.Fastest);
app.UseWhen(ctx => ctx.Request.Path.StartsWithSegments("/exports"),
    b => b.UseResponseCompression());   // large responses only
```

4. **Guardrail.** Make compression a platform setting with these rules built in, not a per-team switch, and track "bytes saved per CPU-second" per path in the platform dashboard.

**3. Key trade-offs**

| Path | Compress? | Why |
|---|---|---|
| Browser and mobile clients | Yes, at the edge | Slow links; bytes are user-visible time |
| Cross-region | Yes, fast level | Billed transfer, longer links |
| In-region, small JSON | No | Wire time is microseconds; CPU is the cost |
| In-region, large payloads | Fast level | Real byte savings, modest CPU |

**Where this stops working:** if internal links become the bottleneck, for example a hybrid path over a constrained private circuit to a data centre, bytes become expensive again and compressing even mid-sized payloads at a fast level can win. Re-measure per path.

**Edge cases and exceptions:**

- **Compression over HTTPS with secrets.** ASP.NET Core leaves `EnableForHttps` off by default because compressed responses mixing secrets and attacker-controlled input are exposed to CRIME and BREACH-style attacks. Don't compress responses that echo user input next to tokens.
- **Already-compressed content.** Images, video and archives gain nothing and cost CPU. Restrict compression to text MIME types.
- **Caches and `Vary`.** Compressed and uncompressed variants are cached separately under `Vary: Accept-Encoding`, doubling cache footprint at a CDN or gateway. Normalise `Accept-Encoding` at the edge.

#### Follow-up question and quick answer

> **Follow-up:** A team says its 2 MB catalogue response between two services in the same region should be compressed. Do you allow it?
>
> **Quick answer:** Yes, at the fastest level. 2 MB is about 0.7 ms on the wire at 25 Gbps and fast compression may cut it substantially while freeing buffers and memory on both ends. Better still, page or stream the response so no single call carries 2 MB.

> 🔗 **Go deeper:** [Q89. JSON price ticks burn 62 percent of gateway CPU](#perf-m02/h-q89-json-price-ticks-burn-62-percent-of-gateway-cpu) · [Q94. Six billion JSON events a day versus Avro](#perf-m02/h-q94-six-billion-json-events-a-day-versus-avro)

### Q416. Bots hammer the database through absent negative caching

> **Scenario.** A social network's profile cache reports a 96% hit ratio, yet the profile database runs at 85% CPU and its p99 has doubled. Logs show scrapers requesting millions of usernames that do not exist; each lookup misses the cache, queries the database and caches nothing. The team says the cache is healthy because the hit ratio is high. What does the hit ratio hide, and how do you protect the database without filling the cache with junk?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the cache in front of the profile database answers almost every request, so the dashboard looks green. But bots are asking for millions of made-up usernames, and because the cache never remembers "no such user", every one of those questions lands on the database. Real users pay with slower profiles.

**The everyday analogy:** a pharmacy keeps popular medicines on the counter and fetches the rest from the stockroom. A prankster asks for hundreds of medicines that don't exist, and each time the pharmacist walks to the stockroom, searches and comes back empty-handed, because nobody writes "we don't stock this" on the board. The counter still serves 96% of customers instantly, but the pharmacist is worn out. Where the analogy breaks: a pharmacy can write the prankster's list on a board, but a bot can invent unlimited new names, so writing down every one would fill the whole board.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** reading a ratio as if it were a load. The database feels the **number** of misses, not the percentage of hits.

Illustrative numbers: 400,000 profile lookups a second.

- At a 99% hit ratio, 4,000 reach the database each second.
- At 96%, **16,000** do: four times the database load, from a three-point dip in a ratio dominated by hot, popular profiles.
- If the bots' share is mostly non-existent names, almost all of the extra 12,000 a second are lookups that can never hit, because nothing is cached for "not found".

A healthy hit ratio among real users can therefore coexist with a database being driven by misses that the cache was never designed to absorb. This pattern is called cache penetration.

**How to prove it:** split cache outcomes three ways: hit, miss-found (the row existed) and miss-not-found. Plot database queries per second for each, and group miss-not-found by client IP, network or user agent. The not-found line will track the database CPU.

**2. Production architectural fix**

1. **First, cut the bot traffic at the edge.** Use Azure Front Door WAF rate-limit rules. By default they count per socket IP; Front Door Premium can also group by AS number or JA4 TLS fingerprint (preview), which catches scrapers that rotate IP addresses. Counts are kept per edge location, so size thresholds from one edge's traffic.
2. **Reject impossible names before any lookup.** Usernames have rules (length, characters). A cheap format check stops a share of junk without touching the cache or the database.
3. **Answer "definitely not" with a Bloom filter.** A Bloom filter is a compact bit array that says either "definitely not present" or "maybe present". Keep one of all existing usernames; a "definitely not" never reaches the database. Sizing: about 9.6 bits per name for a 1% false-positive rate, so 500 million usernames (illustrative) need about 600 MB. Azure Managed Redis offers RedisBloom on the Memory Optimized, Balanced and Compute Optimized tiers (not Flash Optimized); with Redis 7.4 it can't be combined with active geo-replication, so check that before you depend on it.
4. **Cache "not found" briefly and cheaply for names that pass the filter.** A false positive (1% of junk) still reaches the database once; cache a tiny marker for 60 seconds (illustrative) in a **separate, capped** keyspace or cache, so junk can't evict real profiles.

```csharp
// shape only - check the current docs
if (!UsernameRules.IsValid(name)) return NotFound();
if (!await bloom.MightExistAsync(name)) return NotFound();   // BF.EXISTS
var cached = await cache.GetAsync($"profile:{name}");
if (cached is NotFoundMarker) return NotFound();
var profile = await db.FindProfileAsync(name);
await cache.SetAsync($"profile:{name}",
    profile ?? NotFoundMarker.Instance,
    profile is null ? TimeSpan.FromSeconds(60) : TimeSpan.FromHours(1));
```

5. **Guardrail.** Alert on the not-found query rate and database queries per 1,000 requests, not on hit ratio alone.

**3. Key trade-offs**

| Defence | Stops | Cost |
|---|---|---|
| Edge rate limits | Volume from few sources | Distributed scrapers slip under per-IP limits |
| Format check | Malformed names | Only filters the obviously wrong |
| Bloom filter | Almost all non-existent names | Memory; must be updated on sign-up |
| Negative cache | Repeated false positives | Cache space; stale "not found" after sign-up |

**Where this stops working:** if usernames are created and deleted at a very high rate, a Bloom filter accumulates deleted names it can't remove and its false-positive rate climbs. Rebuild it on a schedule, or use a cuckoo filter, which supports deletion.

**Edge cases and exceptions:**

- **The new-user race.** A user signs up and a friend looks them up a second later. If the name isn't in the filter yet, or a "not found" marker is cached, the new profile looks missing. Add the name to the filter and delete any negative marker before the sign-up completes.
- **Enumeration is a privacy risk too.** Fast "not found" answers make it cheap to test which usernames exist. Rate-limit by account and network, and consider requiring sign-in for lookups by exact username.
- **Case and Unicode lookalikes.** `Alice`, `alice` and a lookalike with a Cyrillic letter can be different keys. Normalise names the same way in the filter, the cache and the database, or the filter will say "definitely not" for a real user.

#### Follow-up question and quick answer

> **Follow-up:** Why not just cache "not found" for every name with a long TTL and skip the Bloom filter?
>
> **Quick answer:** Because the bot chooses the keys. Millions of unique junk names become millions of cache entries that evict real profiles, so the hit ratio for real users falls while the database load barely moves. A Bloom filter has a fixed size however many junk names arrive.

> 🔗 **Go deeper:** [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Q525. Negative cache markers become an eviction attack](#sa-m11/h-q525-negative-cache-markers-become-an-eviction-attack) · [Q339. Cache misses for merchants not on the risk list](#perf-m07/h-q339-cache-misses-for-merchants-not-on-the-risk-list)

### Q417. Write batching triples throughput and breaks quiet-hour latency

> **Scenario.** A payment processor batched its ledger writes, committing every 50 ms or every 200 payments, whichever came first. Peak throughput tripled, and the team celebrated. Then overnight monitoring showed instant-payment p50 rising from 9 ms to 48 ms when traffic is light, and some cross-border legs began hitting a scheme timeout. Why does this batching hurt latency most when the system is quiet, and how would you design a policy that helps at peak without penalising the quiet hours?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** grouping payments into one database commit made the busy hours much faster. But at night, when payments trickle in, each one sits waiting for a group that never fills, so a typical payment now takes five times longer, and some international payments run out of time.

**The everyday analogy:** an airport shuttle leaves when it has 200 passengers or every 50 minutes, whichever comes first. At rush hour it fills in minutes and moves crowds efficiently. At 2 a.m. a lone traveller waits the full 50 minutes for a bus that would leave nearly empty anyway. Where the analogy breaks: a shuttle has a real cost per trip, so waiting has some value; a database that is idle at night can commit one payment immediately at almost no cost.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** judging the batching policy at peak, where it shines, when its timer only bites in the quiet hours.

Work both ends:

- **Peak (illustrative 20,000 payments a second):** 200 payments arrive in 10 ms, so the size trigger fires first. Each payment waits on average about 5 ms for its batch, and commit costs are shared by 200. Throughput triples.
- **Quiet (illustrative 20 payments a second):** 200 payments would take 10 seconds, so the 50 ms timer always fires first. A payment that opens a batch waits nearly the full 50 ms, often alone. The p50 of 48 ms is the timer's fingerprint: the old 9 ms included its own commit; the new path adds up to 50 ms of waiting to save a commit the idle database didn't need saved.
- **Cross-border legs:** a cross-border payment makes several sequential ledger writes (debit, FX, fees, credit, for example). Four writes × up to 50 ms adds **up to 200 ms**, enough to breach a scheme timeout that was comfortable before.

So the policy makes latency fall as load rises: worst at night, best at peak, the opposite of what payment SLOs want.

**How to prove it:** plot p50 and p99 against arrival rate across 24 hours (latency should be highest at the lowest load), the batch-size histogram by hour (mostly batches of 1-3 at night), and the cross-border trace showing several 40-50 ms gaps before commits.

**2. Production architectural fix**

1. **Now: shorten the timer at night or exempt instant payments.** A 5 ms cap (illustrative) or a bypass for instant and cross-border legs stops the timeouts today.
2. **Replace the timer with self-clocking batching** (also called smart or opportunistic batching). The writer never waits for a batch to fill:
   - If no commit is in flight, commit whatever is queued **now**, even one payment.
   - While a commit is in flight, new arrivals queue. When it finishes, the next commit takes everything queued, up to 200.

```text
  quiet: [p1] commit -> [p2] commit -> [p3] commit
         wait = 0, batch = 1, latency = commit time

  peak:  commit in flight ... 180 arrive meanwhile
         next commit takes 180 -> batch grows with load
```

   Batch size now rises with load automatically: at night each payment commits at once (back to about 9 ms), and at peak batches grow to the cap because commits are always busy.
3. **Keep a size cap and a small maximum wait** as safety limits, not as the batching mechanism.
4. **Reject delayed durability as the shortcut.** SQL's delayed durable commits return before the log is on disk; Learn is clear that committed transactions can be lost on a crash or failover. That is unacceptable for a ledger.
5. **Guardrail.** Add a test at 1%, 10% and 100% of peak load with an SLO on p50 and p99 at each, so a policy that only looks good at peak fails review.

**3. Key trade-offs**

| Policy | Peak throughput | Quiet latency | Complexity |
|---|---|---|---|
| Fixed 50 ms / 200 | High | Poor (up to 50 ms added) | Low |
| No batching | Low | Best | Lowest |
| Self-clocking batching | High | Close to unbatched | One writer loop to own |
| Delayed durability | Highest | Best | Risk of losing committed payments |

**Where this stops working:** if a single commit itself becomes slow (for example, synchronous replication to another region taking 30 ms), self-clocking batches grow even at moderate load and each payment waits up to one commit time. Then reduce commit latency or partition the ledger so there are several writers.

**Edge cases and exceptions:**

- **One bad payment poisons a batch.** A constraint violation fails the whole commit. Validate before batching, and on failure retry the batch without the offender rather than failing 200 payments.
- **Acknowledge only after commit.** A writer that replies "accepted" when a payment joins the queue, not when it is durable, turns a crash into lost payments. Reply after the commit returns.
- **Ordering per account.** Batches preserve arrival order only if one writer owns each account. With several writers, route by account so debits and credits for one account can't cross.

#### Follow-up question and quick answer

> **Follow-up:** Doesn't the database already group commits from concurrent transactions?
>
> **Quick answer:** Many engines combine log flushes from transactions that commit at the same moment, which is free batching at peak. That is the same self-clocking idea inside the engine, and it is why many teams find the application timer bought less than it seemed; measure throughput with the timer removed before keeping it.

> 🔗 **Go deeper:** [Q264. Unbatched tick publishing saturates the brokers](#perf-m06/h-q264-unbatched-tick-publishing-saturates-the-brokers) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q418. In-process product cache inflates GC pauses

> **Scenario.** To cut Redis round trips, a fashion retailer added a 6 GB in-process product cache to each catalogue pod. Median latency fell from 18 ms to 4 ms, but p99.9 rose from 120 ms to 900 ms, and the spikes line up with full garbage collections that now walk the whole cache. The team proposes making the cache bigger to raise the hit ratio further. Explain why the faster cache made the tail worse, and what design keeps the median gain without the pauses.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** keeping the whole product catalogue inside each server's memory made typical page loads four times faster. But every so often the runtime stops the server to tidy its memory, and with 6 GB of products to check, the stops got long. One shopper in a thousand now waits nearly a second, and a bigger cache would make those stops longer still.

**The everyday analogy:** a library keeps every book out on the reading-room tables so readers never wait for the stacks. Day to day it's wonderful. But at stock-take the doors close while staff count every book on every table, and the more books are out, the longer the doors stay shut. Where the analogy breaks: the runtime doesn't need to count books that are tied up in one sealed box, which is exactly the trick the fix uses.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "a bigger cache means a higher hit ratio, so better latency". In a garbage-collected runtime, the cache is also heap the collector must trace.

- **Full collections trace every live object.** A 6 GB cache of product objects (illustrative: 2 million products × about 30 objects each = 60 million objects, with references between them) sits in generation 2. Background GC marks most of it concurrently, but compacting full collections are blocking, and their cost grows with the live object graph.
- **The pod's memory settings make blocking collections likely.** In a container, .NET's default GC heap hard limit is 75% of the memory limit. With a 10 GB limit (illustrative), that is 7.5 GB, of which 6 GB is cache, leaving 1.5 GB for requests. Learn also says that when memory load reaches 90%, the GC becomes more aggressive about full, compacting collections. The cache pushed the pod into that zone.
- **Medians and tails moved in opposite directions.** Most requests now skip a Redis round trip (18 to 4 ms), but each blocking collection freezes every in-flight request at once, and those requests make up the 900 ms tail.

A bigger cache adds objects to trace and pushes memory load closer to the limit, so it lengthens exactly the pauses causing the problem.

**How to prove it:** correlate `dotnet.gc.collections` for `gen2` and `dotnet.gc.pause.time` (System.Runtime meter, .NET 9 and later) with the p99.9 spikes; collect GC events with `dotnet-trace` to see which collections were blocking and compacting; and take a heap snapshot counting objects by type.

```mermaid
flowchart LR
    req["Catalogue request"] --> l1["In-process hot set<br/>about 300 MB, byte arrays"]
    l1 -->|"miss"| l2["Azure Managed Redis<br/>full catalogue"]
    l2 -->|"miss"| src["Product database"]
    chg["Catalogue change event"] --> bus["Service Bus"]
    bus --> l1
```

**2. Production architectural fix**

1. **Now: shrink the in-process cache to the hot set.** Plot hit ratio against cache size from access logs. In most catalogues a small fraction of products serves most views; if 300 MB (illustrative) captures, say, 85% of hits, the median gain mostly survives and the heap shrinks by 95%.
2. **Keep Redis as the second tier for everything else.** In-process misses cost one Redis round trip, not a database query. `HybridCache` provides this two-tier pattern with stampede protection; by default it gives each caller its own deserialised copy, so mark cached types `sealed` with `[ImmutableObject(true)]` to let it reuse instances.
3. **Store in-process entries as few, reference-free objects.** One serialised `byte[]` per product (or one pooled buffer for many) is a single object with no references inside it. Learn notes the GC doesn't need to look inside arrays whose elements contain no references. Sixty million objects become two million, or a few thousand.
4. **Give the pod honest memory headroom.** Set the container limit so cache plus peak request garbage stays well under the 75% heap limit, or set `GCHeapHardLimit` explicitly. Don't rely on `GCLatencyMode.SustainedLowLatency`: it suppresses blocking generation 2 collections but grows the heap, and Learn notes collections still happen under low-memory notifications.
5. **Invalidate by event.** Publish catalogue changes to a Service Bus topic so each pod evicts changed entries, rather than relying on long TTLs.
6. **Guardrail.** Alert on GC pause time and gen2 count, and fail the peak load test if p99.9 exceeds its SLO.

**3. Key trade-offs**

| Option | Median | Tail | Cost |
|---|---|---|---|
| 6 GB object cache | Best | Worst | Memory per pod; long pauses |
| Small hot set plus Redis | Near best | Good | A Redis tier to run |
| Byte-array entries | Small CPU for deserialisation | Good | Serialisation code |
| Bigger cache | Marginally better | Worse | More memory, longer pauses |

**Where this stops working:** if the hot set itself is several GB, as with a long-tail marketplace where views are spread evenly, an in-process tier can't hold it cheaply. Then move it off the managed heap or into a local sidecar cache, or accept the Redis round trip and make it faster.

**Edge cases and exceptions:**

- **Deploys empty every pod's cache at once.** A rolling restart of 40 pods sends their misses to Redis together. Stagger rollouts and warm each new pod's hot set before it takes traffic.
- **Large entries land on the large object heap.** Objects of 85,000 bytes or more go to the LOH, which is collected only with generation 2. Keep product entries smaller, or pool large buffers rather than allocating new ones.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the 6 GB cache and switch to a GC tuned for low pauses?
>
> **Quick answer:** Tuning reduces how often blocking collections happen, not how much they must trace when they do, and the cache keeps growing towards the limit. Removing 58 million objects from the heap removes the work itself. Tune after the redesign, not instead of it.

> 🔗 **Go deeper:** [Q434. Full compacting GC on a 90 GB graph](#sa-m09/h-q434-full-compacting-gc-on-a-90-gb-graph) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Q232. Timeline service spends 18 percent CPU in GC](#perf-m05/h-q232-timeline-service-spends-18-percent-cpu-in-gc)

### Q419. Post-deploy cache warming evicts the hot set

> **Scenario.** A social app deploys its feed service several times a day. After each deploy, a warming job loads the top one million timelines into a shared Redis cache that is already near its memory limit and evicts least-recently-used keys. For the next 20 minutes the hit ratio drops from 94% to 61%, and feed p99 doubles. The team wants to warm two million timelines instead. Why is warming hurting rather than helping, and what would you change?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every time the feed service is updated, a helper job stuffs a million timelines into a shared cache that is already full. To make room, the cache throws out other timelines, and those turn out to be the ones people are actually reading. For twenty minutes, far more feed requests go to the slow database, and users wait twice as long at the tail.

**The everyday analogy:** a small neighbourhood grocery has one shelf by the till. After every delivery, the owner restocks that shelf with the country's top-selling items from a national list, pushing off whatever local regulars actually buy. For the next half hour, regulars ask for their usual and the owner walks to the back store each time. Where the analogy breaks: the cache shelf was never emptied by the delivery in the first place, because a service deploy doesn't touch an external Redis at all.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the team assumes a deploy leaves the cache cold, so warming must help, and more warming must help more.

A shared Redis lives outside the feed pods. A rolling deploy replaces pods, not cache contents. So the cache is already warm when the job starts. The job then writes one million keys into a cache that is near `maxmemory`. Redis evicts on every write that pushes memory past the limit, so each warmed key displaces an existing one.

Under LRU, a freshly written key counts as just used, so any organic key not read since the job started is now "older" than every warmed key. Timelines are per-viewer and read every few minutes, so the moderately hot middle of the working set loses. And a "top one million" list built from yesterday's popularity overlaps poorly with who is online now.

The arithmetic shows the damage:

- Miss ratio goes from 6% to 39%: **6.5 times** the backend reads. At an illustrative 100,000 feed reads a second, the timeline store goes from 6,000 to 39,000 reads a second.
- At a 39% miss rate, the slowest 1% of requests are all misses, plus the queueing those 33,000 extra reads cause. That is why p99 doubles.
- The 20 minutes is how long organic reads take to pull the evicted hot set back in. Warming two million keys displaces twice as much.

Check one more thing. Azure Managed Redis defaults to `volatile-lru`, which only evicts keys with a TTL. If the warming job writes without a TTL and organic keys carry one, warmed keys are **immune to eviction** and every eviction lands on real traffic.

**How to prove it:** on one deploy, skip the warming job and compare hit ratio. During a warm, chart `evicted_keys` from `INFO stats` and keyspace hits. Then sample 10,000 warmed keys and count how many are read in the next hour.

```mermaid
flowchart LR
  D["Rolling deploy<br/>pods replaced"] --> W["Warming job<br/>1M SET commands"]
  W --> R["Azure Managed Redis<br/>near memory limit"]
  R --> E["Eviction of keys<br/>read before the job"]
  E --> M["Organic misses<br/>6 to 39 percent"]
  M --> S["Timeline store<br/>6.5x reads, p99 doubles"]
```

**2. Production architectural fix**

1. **Stop warming when nothing was emptied.** Run the job only if the deploy changed the cache key schema. This alone should remove the dip.
2. **Stop invalidating on every deploy.** If deploys bump a key prefix such as `v42:timeline:`, that is the real cold start. Version keys only when the serialised format changes. Make new code read the old format and write the new one, so the cache migrates as it is read.
3. **When you must warm, warm what is hot now.** Take the keys read in the last 30 minutes from a sampled access log, not a popularity list. Write them with a TTL and jitter. Throttle the job, and **stop as soon as `evicted_keys` rises**: warming into headroom helps, warming into eviction is a swap.
4. **Pick an eviction policy that resists one-off writes.** Under `allkeys-lfu`, a key written once and never read has a low frequency count, so it is evicted before keys read many times. Redis documents LFU's decaying counters for exactly this kind of access-pattern shift. Confirm the policy is available for your Azure Managed Redis tier (check the current docs).
5. **Give the cache headroom.** Learn suggests scaling when Used Memory Percentage is consistently over 75%; a cache living at its limit evicts constantly. Store timelines as post-ID lists, not hydrated posts, to cut memory per key.
6. **Guardrail.** Add a deploy-pipeline check: if hit ratio drops more than 3 points (illustrative) in the 10 minutes after a deploy, pause the rollout and the warmer.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| No warming on schema-stable deploys | Dip disappears | Needs a reliable schema-change flag |
| Recent-access warming, throttled | Helps genuine cold starts | Access-log pipeline; a few minutes' lag |
| `allkeys-lfu` | One-off writes evicted first | New keys can struggle to stay; tune decay |
| More memory | Fewer evictions overall | Recurring cost; scaling down isn't supported on Azure Managed Redis |

**Where this stops working:** if a release truly changes every key's format and the hot set is larger than spare memory, no warming plan avoids a dip. Dual-read (try new key, fall back to old) or a staged format migration wins.

**Edge cases and exceptions:**

- **Synchronised expiry.** Warmed keys written in one burst with the same TTL all expire together hours later, causing a second dip. Add random jitter of 10-20% to every TTL.
- **Active geo-replication.** On a geo-replicated cache, the warming writes replicate to every linked region, so one region's deploy evicts hot keys everywhere. Run warming per region against local access data, or not at all.
- **No TTLs under `volatile-lru`.** If neither warmed nor organic keys carry a TTL, `volatile-lru` behaves like `noeviction`, and writes start failing with out-of-memory errors instead. Set TTLs, or choose an `allkeys-` policy.

#### Follow-up question and quick answer

> **Follow-up:** Why not just double the cache size so warming has room?
>
> **Quick answer:** Extra memory hides the symptom; a bulk job still displaces organic keys whenever memory fills. Fix the warming logic first, then size the cache from the hit-ratio-versus-memory curve, buying memory only while each extra gigabyte still removes a meaningful share of misses.

> 🔗 **Go deeper:** [Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Q341. Every deployment empties 40 in-process caches](#perf-m07/h-q341-every-deployment-empties-40-in-process-caches)

### Q420. Local copies of customer data flood 120 services

> **Scenario.** A banking group told its 120 services to keep local copies of customer reference data instead of calling the customer master, cutting 40 ms from many journeys. When the bank re-segmented 20 million customers in one weekend batch, the change stream flooded every subscriber: local databases spent nine hours applying updates, Monday-morning payment p99 tripled, and some services read half-updated data. The architects say local copies are always faster. What was the hidden cost, and how should the standard govern replicated reference data?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** to save time on every customer journey, each of 120 systems keeps its own copy of customer details. That is fast on a normal day. But one weekend the bank changed a label on 20 million customers at once, and every system had to rewrite its copy. They were still rewriting on Monday morning, so payments slowed, and some systems disagreed about which group a customer belonged to.

**The everyday analogy:** 120 branch offices each keep a printed staff directory so nobody has to phone head office. Then head office reorganises every department in one weekend and faxes all the changed pages to every branch at once. The fax machines jam, clerks spend Monday filing pages instead of serving customers, and two branches give a caller different answers about the same person. Where the analogy breaks: a database can swap a whole directory atomically in seconds, if you send it a new edition rather than 20 million loose pages.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "local copies are always faster" counts only the read. Replication moves the cost to the write side and multiplies it by the number of copies.

- **Write amplification.** 20 million changes × 120 subscribers = **2.4 billion** apply operations, each with index maintenance and log writes, against databases sized for normal traffic.
- **Apply rate.** 20,000,000 rows in nine hours (32,400 s) is about **617 updates a second per subscriber**, sustained. Every subscriber did this at the same time, so the busy period ran into Monday.
- **Contention.** The apply work shared each service's database with its live traffic: log throughput, locks on hot customer rows and buffer-pool churn. That is how payment p99 tripled while no single service looked broken.
- **No consistency boundary.** Each subscriber moved through the stream at its own pace. A payment journey crossing three services could see a customer in segment A in one and segment B in another. Nothing in the design defined "the segmentation as of version N".

The 40 ms saving was real; the standard simply never priced the write side.

**How to prove it:** per subscriber, plot consumer lag, database log write rate and payment p99 over the weekend and Monday. The p99 rise should track apply throughput, not traffic.

**2. Production architectural fix**

Rewrite the reference-data standard as a contract between the data owner and its subscribers.

1. **Classify before you replicate.** Small, stable, read-hot data (segment codes, product tables) may be replicated. Large or volatile data is read from a shared, read-optimised service with a cache. Each new subscription is registered in the data catalogue, so the owner knows all 120 subscribers.
2. **Replicate only the fields you use.** Subscribers declare a projection. If only 15 of the 120 services use segmentation (illustrative), a re-segmentation touches 15 copies, not 120.
3. **Give bulk changes their own lane.** A mass change over a threshold (for example 1 million rows, illustrative) is published as a **versioned snapshot**, not as millions of events. Subscribers bulk-load it into a shadow table, off-peak and at low priority, then switch atomically. Readers see version N or version N+1, never a mixture.
4. **Make the version visible to journeys.** The snapshot carries `segmentationVersion` and an effective-from time. A journey records the version it started with, and services resolve against that version, or reject and retry if they don't have it yet.
5. **Set freshness SLOs and apply budgets.** For example, "single changes visible within 5 minutes; bulk snapshots within 24 hours, never applied between 06:00 and 22:00" (illustrative). Subscribers throttle apply to a CPU and log budget below live traffic.
6. **Rehearse mass changes.** Before a bulk change, estimate rows × subscribers × cost per apply and rehearse it in pre-production against production-sized replicas.

**Governance and funding.** The customer-data owner owns the dataset contract and bulk protocol. The architecture review board approves new subscriptions against the classification. Each replica's storage and apply cost is charged to its subscribing team, so "copy everything" stops being free. For a bank, consistent reference data also matters to risk and regulatory reporting (risk-data aggregation principles such as BCBS 239), so the versioned snapshot doubles as audit evidence of which segmentation a decision used.

**Rollout.** Start with the payment-path subscribers, then the rest by spend. Measure success as: payment p99 unchanged during the next mass change, the share of subscribers on the snapshot protocol, and zero mixed-version reads in sampled journeys.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Local replicas | 40 ms per journey; no runtime dependency | N× write cost, storage and schema coupling |
| Shared read service plus cache | One write path; always consistent | A network hop; a dependency to make highly available |
| Versioned snapshots | Atomic switch; no Monday spill-over | Double storage during the switch; new tooling |
| Field projections | Fewer subscribers per change | Subscribers must declare and maintain them |

**Where this stops working:** if the data changes continuously at high volume, or a change must take effect for every service at one instant (a regulatory cut-over), replicas lose. A central, versioned lookup with caching becomes the better choice.

**Edge cases and exceptions:**

- **A subscriber offline for days.** Replaying days of events costs more than the weekend batch. Let the subscriber rebuild from the latest snapshot plus events after its version, and compact the topic so old events can't pile up.
- **Erasure requests.** Snapshots are copies too. Each snapshot must apply erasures recorded since the previous one, and old snapshot tables must be dropped after the switch, or deleted customers survive in 120 places.
- **Out-of-order single updates.** Two quick changes to one customer can arrive reversed. Carry a per-customer version and ignore any update older than what is stored.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop local copies entirely and have everyone call the customer master?
>
> **Quick answer:** Then one service becomes a dependency of every journey, and its p99 and availability cap all 120. Keep replicas for small, stable, read-hot fields under the snapshot protocol, and serve the rest from a read-optimised, cached master. The classification decides, not a blanket rule either way.

> 🔗 **Go deeper:** [Reference data: the data everybody needs](#services-data/h-reference-data-the-data-everybody-needs) · [Q330. Static reference lookups over the network in fraud scoring](#perf-m07/h-q330-static-reference-lookups-over-the-network-in-fraud-scoring)

### Q421. Speculative prefetch doubles backend load at peak

> **Scenario.** A retail group mandated link prefetching in all 25 brand storefronts: when a shopper hovers over a product, its page is fetched in advance. Median navigation got 300 ms faster, but backend requests rose 2.3 times, 70% of prefetched pages were never opened, and on the sale weekend origin p99 rose for every shopper, including those in checkout. The digital board wants prefetching extended to search results. How do you judge whether prefetching pays, and what limits would you put on it?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the storefronts now fetch a product page as soon as a shopper's mouse rests on it, so the page opens instantly if they click. Most of the time they don't click, so the servers do lots of work nobody sees. On the busiest weekend that wasted work slowed the servers for everyone, including people trying to pay.

**The everyday analogy:** a sweet shop during the festival rush starts packing a box for anyone who pauses at the counter, so buyers walk out faster. Seven boxes in ten are never collected, and the packers are so busy with them that the queue at the till grows. Where the analogy breaks: the shop can't unpack a box, but your edge cache can serve a prefetched page to the next shopper for free, if the page is cacheable.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the board reads the 300 ms median gain as proof that prefetching pays. The gain goes to some shoppers; the cost lands on the shared origin, at peak, for all of them.

Work out how many prefetches there are. Let B be the baseline page requests. Prefetches N split into 30% used (requests that would have happened anyway) and 70% wasted. Total load is B + 0.7N = 2.3B, so:

- N = 1.3B ÷ 0.7 ≈ **1.86B**: about two prefetches per real navigation.
- Useful prefetches: 0.3 × 1.86B ≈ 0.56B. At most about **56%** of navigations got the 300 ms.
- Each useful prefetch costs 0.7 ÷ 0.3 ≈ **2.3 wasted page builds**.

Now see why p99 rose for everyone. If the origin ran at an illustrative 40% utilisation, 2.3 times the load puts it at 92%. In a simple queueing model the wait factor ρ ÷ (1 − ρ) goes from 0.67 to 11.5, about **17 times** more queueing. On the sale weekend the baseline was already higher, so the origin crossed saturation, and checkout shares that origin.

The prefetched pages were almost certainly personalised or carried live price and stock, so they missed the CDN and every one hit the origin. That is the detail that turns cheap speculation into expensive load.

**How to prove it:** split origin requests by the `Sec-Purpose: prefetch` header that browsers send with prefetches. Chart speculative versus real requests against origin p99, by brand, across the sale weekend.

**2. Production architectural fix**

Judge prefetching with one number: **precision** (prefetched pages opened ÷ prefetches issued), set against **origin headroom at peak**. Then write the standard.

1. **Prefetch only what the edge can serve.** Make the prefetched response a cacheable page shell. Load price, stock and personal data after navigation. A prefetch that is an edge hit costs almost nothing at origin. Chrome's documentation notes that some CDNs block speculation for pages that aren't edge-cached, for this reason.
2. **Use less eager triggers.** With the Speculation Rules API, `moderate` eagerness on desktop starts after a 200 ms hover, and `conservative` waits for pointer-down. Chrome caps `moderate` and `conservative` prefetches at two at a time on desktop (first in, first out). Many retail prefetch libraries fire on any hover, with no cap. Browser support beyond Chromium varies (check the current docs).
3. **Make speculation sheddable.** At the edge, give requests carrying `Sec-Purpose: prefetch` the lowest priority. When origin utilisation passes a threshold, reject them outright. MDN notes the server may disallow such requests. Front Door's rules engine can match request headers (check the current docs for your tier). The browser simply navigates normally later.
4. **Protect checkout with a bulkhead.** Route checkout to its own origin pool and capacity, so no browsing traffic, speculative or real, can queue in front of it.
5. **Set budgets in the standard.** For example (illustrative): precision of at least 50%; speculative traffic at most 15% of origin capacity at forecast peak; automatic switch-off when the peak-mode flag is raised.
6. **Search results: not yet.** A results page shows 20 to 50 products, so precision will be lower than on a product grid. Allow only `conservative` eagerness there, behind an A/B test, until precision is proven.

**Who decides and how.** The digital board owns the business case: conversion uplift from faster navigation against the origin cost of wasted builds. The platform team owns the standard and the kill switch. Each brand reports precision, speculative share and conversion monthly. Roll out the shell-and-cache pattern to the highest-traffic brands first.

**3. Key trade-offs**

| Limit | Protects | Costs |
|---|---|---|
| Cacheable shell only | Origin capacity | Page split into shell and late data; more front-end work |
| Moderate or conservative eagerness | Precision | Less gain on fast clickers |
| Edge shedding of prefetches | Peak p99 for everyone | Speculation off exactly when traffic is highest |
| Checkout bulkhead | Revenue path | Separate capacity to fund |

**Where this stops working:** if prefetched pages are fully edge-cached and the origin isn't involved, aggressive prefetching is nearly free and the limits can relax. If precision stays below about 30%, no limit makes it pay; turn it off.

**Edge cases and exceptions:**

- **Inflated analytics.** Prefetches can count as page views and "recently viewed" entries. Exclude requests with `Sec-Purpose: prefetch` from analytics, and never let a GET change state.
- **Stale price on a prefetched page.** A page fetched 30 seconds before the click can show an old price during a flash sale. Load price after navigation, and re-check it at add-to-basket.
- **Save-Data and low-memory devices.** Chrome skips speculation in these cases, so the mobile benefit is smaller than desktop tests suggest. Measure precision and gain by device class.

#### Follow-up question and quick answer

> **Follow-up:** The marketing lead says the 300 ms gain lifted conversion by 1%. Doesn't that settle it?
>
> **Quick answer:** It settles the benefit on ordinary days. It doesn't price the sale weekend, where the same feature slowed checkout for everyone. Measure conversion on the peak weekend with speculation shed under load. If the uplift survives with shedding and a cacheable shell, keep it; the version that overloads the origin is the one to retire.

> 🔗 **Go deeper:** [Q113. Product images vary by device and split the cache](#perf-m03/h-q113-product-images-vary-by-device-and-split-the-cache) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)

### Q422. Native AOT mandate cuts start time and steady-state throughput

> **Scenario.** A social media group mandated ahead-of-time native compilation for all 300 of its .NET services to cut cold starts. Start-up fell from 2.5 s to 0.3 s, but benchmarks of the long-running feed and messaging services now show 12% lower steady-state throughput, and those services need about 10% more nodes. The platform team insists that faster start-up is always better. How do you decide which services should use native compilation, and how should the standard be rewritten?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the company changed how every one of its 300 programs is built so they start in a fraction of a second. That helps programs that start often. But the big programs that run all day now do less work per server, so the company pays for about 10% more servers to run them.

**The everyday analogy:** a ready-made suit is available the moment you walk in; a tailored suit takes fittings but fits better after the tailor has watched how you move. For a one-off event, buy off the rack. For a suit you wear every working day, the fittings pay for themselves. Where the analogy breaks: with .NET you can have a mostly ready suit that keeps getting tailored while you wear it, which is what ReadyToRun gives you.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "faster start-up is always better" treats start-up and steady state as one cost. They are two cost curves. Which one matters depends on how often a service starts and how long each instance runs.

Why steady-state throughput falls:

- **No runtime optimisation.** Learn says Native AOT apps don't use a JIT at run time. A JIT-compiled app gets tiered compilation and **dynamic PGO**, which Learn's .NET 8 notes describe as on by default and worth about 15% on average. It recompiles hot methods using the types and paths it sees in production: devirtualising, inlining and laying out hot code.
- **A conservative CPU target.** The .NET 11 runtime notes describe a "lowest common denominator" instruction set that AOT targets must default to, which can reduce performance. The JIT compiles for the CPU it actually runs on.
- **Slower dynamic paths.** Learn lists that `System.Linq.Expressions` always runs interpreted under Native AOT.

A 12% throughput loss is in line with losing dynamic PGO. Now put it in money terms, illustratively:

| | Feed service |
|---|---|
| Nodes before | 200 |
| Extra nodes after AOT | 20, running all day |
| Pod starts a day | about 50 |
| Start-up saved | 50 × 2.2 s = 110 pod-seconds a day |

Twenty nodes for 86,400 seconds a day buys back 110 pod-seconds of start-up. For a long-running service that is a bad trade. For a scale-to-zero function that starts thousands of times a day, it is a great one.

There is also a compatibility cost. Learn's ASP.NET Core table marks **MVC as not supported** under Native AOT, and Minimal APIs as partially supported. A blanket mandate across 300 services forced rewrites, whatever the performance outcome.

**How to prove it:** for each service, benchmark JIT and AOT builds under production-like load and compare throughput per core at the p99 objective, time to ready, and memory.

**2. Production architectural fix**

Rewrite the standard to **choose by total cost at the SLO**, not by one metric.

1. **Classify services into archetypes:**
   - *Starts often or scales from zero* (event-driven functions, jobs, CLI tools, small sidecars): Native AOT by default.
   - *Long-running and throughput-bound* (feed, messaging, ranking): JIT with ReadyToRun and dynamic PGO by default. Learn says tiered compilation replaces commonly used ReadyToRun methods with JIT-generated code, so you keep peak throughput and still cut start-up.
   - *Bursty but long-running*: decide by benchmark.
2. **Require a two-build scorecard.** The platform's build template produces both builds. CI runs a fixed load test and reports cost per million requests at the SLO, start-to-ready time and memory. The service owner picks the cheaper build and records the decision.
3. **Tune AOT where it is chosen.** Learn documents `OptimizationPreference` set to `Speed` for higher peak throughput. On a uniform fleet, target the instruction sets the nodes actually have (shape only - check the current docs).

```xml
<!-- shape only - check the current docs -->
<PropertyGroup Condition="'$(Archetype)' == 'LongRunning'">
  <PublishReadyToRun>true</PublishReadyToRun>
  <TieredPGO>true</TieredPGO>
</PropertyGroup>
<PropertyGroup Condition="'$(Archetype)' == 'ScaleFromZero'">
  <PublishAot>true</PublishAot>
  <OptimizationPreference>Speed</OptimizationPreference>
</PropertyGroup>
```

4. **Fix cold-start pain where it really lives.** For long-running services, slow scale-out usually comes from dependency handshakes and warm-up, not from process start. Pre-warm connections, keep a small warm minimum, and scale on a leading signal.

**Governance.** Platform engineering owns the templates and the scorecard. The architecture forum owns the archetype rule and approves exceptions. FinOps tracks node count and cost per million requests for the top 20 services by spend. Roll back the feed and messaging services first (they hold most of the 10%), then review the rest at their next release. Success means: node count back to the pre-mandate baseline for long-running services, with start-up gains kept where they pay.

**3. Key trade-offs**

| Build | Start-up | Steady state | Other |
|---|---|---|---|
| Native AOT | Fastest; no warm-up tail | Lower peak; no dynamic PGO | Smaller memory; trimming and reflection limits |
| JIT plus ReadyToRun | Fast | Full peak after tier-up | Larger binaries (Learn: two to three times) |
| Plain JIT | Slowest | Full peak | Warm-up period after each start |

**Where this stops working:** if the group moves long-running services to very short-lived pods (minutes, for spot or scale-to-zero), start-up cost dominates and AOT wins even for feed and messaging.

**Edge cases and exceptions:**

- **Trimming failures on rare paths.** Reflection-heavy libraries can pass tests and fail at run time on a rarely used path after trimming. Treat AOT warnings as errors and cover cold paths in integration tests.
- **Mixed CPU fleets.** An AOT binary built for newer instruction sets can't run on older nodes in the same pool. Pin node pools by CPU generation, or keep the baseline target.
- **Measuring start-up wrongly.** "2.5 s" is often process start, not ready to serve at the p99 objective. Measure time to first request within SLO, or the comparison flatters whichever build warms up less.

#### Follow-up question and quick answer

> **Follow-up:** Native AOT uses less memory. Can't density make up the 10%?
>
> **Quick answer:** Only if the services are memory-bound. Feed and messaging services that run out of CPU first gain nothing from smaller pods, because you still need more cores. The scorecard settles it: measure cost per million requests at the SLO with each build's best packing.

> 🔗 **Go deeper:** [Q248. Start-time standard for 400 retail container images](#perf-m05/h-q248-start-time-standard-for-400-retail-container-images) · [Q230. Tiered JIT warm-up after every authorisation scale-out](#perf-m05/h-q230-tiered-jit-warm-up-after-every-authorisation-scale-out)

> **Mini-challenge:** *(Enterprise Architect)* A banking group's shared Redis tier sits in front of its customer-reference database and serves 60 services: 200,000 reads a second at a 98% hit ratio, with the database at 30% CPU (illustrative). To meet a savings target, the FinOps board proposes halving the cache memory. A vendor model says the hit ratio will fall to 95%, "a three-point dip". Month-end traffic runs 1.3 times normal. Would you approve it?

<details><summary>Answer</summary>

No. The twist: a three-point fall in the hit ratio is a two-and-a-half-fold rise in database reads, because the database feels misses, not ratios ([Q416](#perf-m09/h-q416-bots-hammer-the-database-through-absent-negative-caching)). Misses go from 2% × 200,000 = 4,000 a second to 5% × 200,000 = 10,000. If database CPU tracks reads (illustrative), 30% becomes 75%, and 97.5% at month-end.

Queueing isn't linear. The wait factor ρ ÷ (1 − ρ) goes from 0.3 ÷ 0.7 = 0.43 today to 3 on a normal day and 39 at month-end, about 90 times today's queueing ([Q421](#perf-m09/h-q421-speculative-prefetch-doubles-backend-load-at-peak)). And 95% is optimistic: a squeezed LRU cache loses the moderately hot middle of the working set first ([Q419](#perf-m09/h-q419-post-deploy-cache-warming-evicts-the-hot-set)).

Approve a rule instead: each shared cache gets a miss budget in reads a second against the database's capacity budget ([Q413](#perf-m09/h-q413-raising-every-autoscaling-ceiling-slowed-the-whole-sale)). Any change to cache size or TTL needs a traffic replay showing database peak under 60% (illustrative), and a business case pricing the extra database capacity beside the cache saving.

</details>

## Measurement traps: averages, sampling and coordinated omission (Q423–Q430)

### Q423. Checkout p99 improves because failures got faster

> **Scenario.** After a release, a marketplace's checkout dashboard shows p99 falling from 900 ms to 310 ms, and the team plans to cut capacity. Order volume, however, dropped 6% in the same hour. The release added a 300 ms timeout on the address-validation call, so 8% of checkouts now fail quickly with an error, and the latency metric counts every response alike. What does the dashboard really show, and how would you measure latency and errors so this cannot mislead you again?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the checkout chart says checkout got three times faster. In fact the slowest checkouts didn't get faster; they now fail after a third of a second. The chart counts a quick "sorry, something went wrong" as a fast checkout, while 6% of orders quietly disappeared.

**The everyday analogy:** a call centre proudly reports that average call time has halved. The reason is a new rule: any call that runs past five minutes gets cut off. The difficult callers, the ones who needed help most, now hang up angry and call a competitor. Where the analogy breaks: a cut-off caller may ring back and get through, and some failed checkouts do retry and succeed, which is why orders fell 6% and not the full 8%.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** a lower p99 is read as "checkout got faster", when the population being measured changed.

Before the release, the slowest checkouts were the ones waiting on a slow address-validation call, and they set the 900 ms p99. The new 300 ms timeout cuts exactly those requests off. So the slowest 8% of checkouts became fast **errors**, and the metric treats them like any other response.

The new p99 is now just the timeout plus a little overhead: 300 ms plus about 10 ms is the 310 ms on the chart. **The dashboard is measuring the timeout setting, not the checkout.**

- 8% of checkouts fail; orders fell 6%. The difference of about 2 points is shoppers who retried and got through.
- Successful checkouts are no faster at all. Those that got through still take what they took before, minus the slowest ones, which now fail.
- Cutting capacity on this evidence would remove headroom while 8% of the revenue path is failing.

**How to prove it:** split the same latency histogram by outcome (success versus error) and plot orders per minute against the forecast. In Application Insights, the `requests` table carries `success` and `resultCode`:

```kusto
// shape only - check the current docs
requests
| where timestamp > ago(6h) and name has "checkout"
| summarize p99 = percentile(duration, 99),
            calls = count()
    by success, bin(timestamp, 10m)
| order by timestamp asc
```

Before the release you should see one line; after it, a fast error line appears at about 300 ms with roughly 8% of calls.

**2. Production architectural fix**

1. **Stop the bleeding.** Hold the capacity cut. Make address validation **fail open**: when it times out, accept the address, flag the order for asynchronous validation, and let checkout continue. Address validation is advisory; losing an order is worse than reviewing an address.
2. **Set the timeout from data, not hope.** Measure the dependency's own latency distribution. Set the timeout near its p99.9 with a fallback, not at a round number below its p99.
3. **Measure good events over valid events.** Define the checkout SLI as the share of valid checkout attempts that **succeed and** finish within the threshold (for example 1 s, illustrative). An error is a bad event however fast it is. One number now captures both latency and correctness.
4. **Split latency by outcome everywhere.** ASP.NET Core's `http.server.request.duration` histogram carries `error.type` and `http.response.status_code` attributes, so dashboards can show success latency and error latency as separate lines. Never chart a blended percentile for a revenue path.
5. **Pair technical with business signals.** Put orders per minute against forecast, and conversion from basket to order, on the same dashboard as the latency SLI. A latency "improvement" alongside an order drop is a red flag that should page someone.
6. **Gate releases on all three.** A canary must not raise the error rate, must not lower orders per minute beyond noise, and must not worsen success-only p99. A release that improves blended p99 while errors rise fails the gate.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fail open on address validation | Orders recovered | Some bad addresses reach fulfilment; review queue |
| Good-over-valid SLI | One honest number | Teams must agree what counts as valid |
| Success-only latency | Speed of real checkouts visible | Errors need their own panel and alert |
| Business-KPI gates | Catches what technical metrics miss | Needs a forecast; noisy at low traffic |

**Where this stops working:** if fast failures are legitimate and expected, such as a shopper's invalid card number returning 4xx, counting them as bad events punishes the service for user input. Exclude them from valid events, but only by explicit, reviewed rules.

**Edge cases and exceptions:**

- **Soft errors returned as 200.** Some services return success codes with an error body. Classify outcome by business result (an order ID was created), not by status code alone.
- **Abandoned connections.** If the shopper closes the app mid-checkout, the server may log nothing, or log a client-closed status. Count client-side abandonment from the app or browser, or that loss stays invisible.
- **Retries create duplicates.** Shoppers who retry after a fast error can create two orders if the first attempt actually completed downstream. Use an idempotency key per checkout attempt.

#### Follow-up question and quick answer

> **Follow-up:** Product says a fast error is better than a slow spinner. Aren't they right?
>
> **Quick answer:** Sometimes, when the dependency is essential and a quick error lets the user retry. Then measure it honestly: the error is still a bad event, and the target becomes "fail fast *and* rarely". For an advisory check like address validation, the better answer is a fallback, so the shopper sees neither the spinner nor the error.

> 🔗 **Go deeper:** [SLI design: good events over valid events](#sre-slos/h-sli-design-good-events-over-valid-events) · [Q353. Orders fall 30 percent while every dashboard is green](#perf-m07/h-q353-orders-fall-30-percent-while-every-dashboard-is-green)

### Q424. Fraud service says 12 ms, its caller sees 95

> **Scenario.** A card issuer's fraud service reports a p99 of 12 ms, measured from when its handler starts to when it returns. The authorisation service calling it sees a p99 of 95 ms for the same requests, and the network team has been asked to upgrade the link between them. Packet captures show network time under 2 ms. Where can the missing 80 ms hide, and how would you instrument both sides so the gap is explained rather than argued about?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the fraud team says its checks take 12 ms; the payment team that calls it sees 95 ms. Each team is measuring honestly, but they start and stop their stopwatches at different places. The wire between them takes 2 ms, so upgrading it fixes nothing; the time is lost inside the two programs, waiting in queues.

**The everyday analogy:** a passport office times each appointment from when the applicant sits at the counter until the officer stamps the form: four minutes. Applicants time it from walking through the door: forty minutes. The difference is the ticket machine, the waiting room and the photo booth, none of which the officer sees. Where the analogy breaks: in software both ends have waiting rooms. The caller queues for a connection before it ever leaves the building.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the gap sits "between" two services, so people assume it is the network. The packet capture rules that out: 95 − 12 − 2 leaves about **81 ms inside the two processes**, before the handler starts, after it returns, or in the caller before it sends.

Also, p99s don't subtract. The caller's slowest 1% may not be the same requests as the callee's slowest 1%. You need a per-request breakdown, not two percentiles.

Where the 81 ms can hide:

| Where | Mechanism | Signal (.NET metric) |
|---|---|---|
| Caller, before sending | All pooled connections busy; request waits | `http.client.request.time_in_queue` |
| Caller, new connection | DNS, TCP and TLS setup | `dns.lookup.duration`, `http.client.connection.duration` |
| Caller, retries | A resilience handler retries; one client span covers both tries | Attempt count on the span |
| Caller, after response | Continuation waits for a thread-pool thread | `dotnet.thread_pool.queue.length` |
| Callee, before handler | Connections or HTTP/2 streams queued in Kestrel | `kestrel.queued_connections`, `kestrel.queued_requests` |
| Callee, middleware | Auth, logging, reading the request body | Server span minus handler span |
| Either side | GC pauses | `dotnet.gc.pause.time` |

Learn notes that `http.server.request.duration` starts only once headers are parsed and the `HttpContext` is created. So even the server's own histogram misses time queued before that. The fraud service's handler timer misses more still.

```mermaid
sequenceDiagram
  participant A as Authorisation
  participant P as Connection pool
  participant K as Kestrel
  participant H as Fraud handler
  A->>P: request queued for a connection
  P->>K: sent, about 1 ms on the wire
  K->>K: queued, then middleware
  K->>H: handler starts
  H-->>K: returns after 12 ms
  K-->>A: response written, about 1 ms
  A->>A: continuation waits for a thread
```

**2. Production architectural fix**

1. **One trace, four timestamps.** Propagate W3C trace context (the .NET default). Record a client span in the caller and a server span plus a handler child span in the fraud service. For each request you then have: client start, server start, handler start and end, server end, client end.
2. **Compute the gaps per request, then the percentiles.** Use durations, never cross-host timestamps, because clocks drift. Client span minus server span equals caller queueing plus network plus anything before the server span. Server span minus handler span equals middleware and response writing. Take the slowest 1% of client spans and sum the gaps.
3. **Publish one shared panel.** Both teams view the same breakdown. Illustratively, a result might be pool wait 45 ms, thread-pool delay 20 ms, Kestrel queue 10 ms, middleware 4 ms, network 2 ms and handler 12 ms. That turns the argument into a backlog.
4. **Fix what it shows.** Typical fixes:
   - Pool wait: allow more connections per server, or multiple HTTP/2 connections (`EnableMultipleHttp2Connections`, shape only - check the current docs), and keep connections warm.
   - Thread-pool delay: remove sync-over-async calls, and raise the minimum worker threads only as a stopgap.
   - Kestrel queue: add replicas or reduce per-request CPU.
   - Retries: give the fraud call a time budget, so a retry never runs after the authorisation deadline.
5. **Guardrail.** Set the SLO where the customer feels it: the authorisation service's client span. The fraud team's SLO uses the full server span, not the handler. Alert when client-minus-server time exceeds a set share of the budget.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Full span breakdown | Ends the argument with data | Span volume; tail sampling to keep slow traces |
| More connections | Removes pool wait | More sockets and TLS sessions on the callee |
| Caller-side SLO | Matches customer experience | Callee team is judged partly on caller behaviour |
| Network upgrade | None here | Money spent on 2 ms |

**Where this stops working:** if the breakdown shows the gap is mostly a sidecar proxy or a node-level queue, application spans can't see it; you need proxy metrics or eBPF-level timing for that hop.

**Edge cases and exceptions:**

- **Sampling hides the slow ones.** If traces are head-sampled at 1%, the slowest 1% of requests are barely represented. Use tail sampling that keeps every trace above a latency threshold.
- **Retries inside one span.** A resilience handler can wrap two attempts in one client span, so a timeout plus a fast retry looks like one slow call. Record each attempt as its own child span.
- **Clock skew across hosts.** Comparing a caller timestamp with a callee timestamp can show negative network time. Only compare durations measured on one host.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team says caller-side queueing isn't their problem. Is it?
>
> **Quick answer:** Ownership follows cause. Pool wait and thread-pool delay belong to the caller; Kestrel queueing and middleware belong to the fraud service, which is why its SLO must use the full server span. The shared breakdown assigns each millisecond to a team, so nobody owns all 81 ms by default.

> 🔗 **Go deeper:** [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see) · [Q308. CI latency tests miss coordinated omission](#perf-m06/h-q308-ci-latency-tests-miss-coordinated-omission)

### Q425. Feed p99 pinned at the top histogram bucket

> **Scenario.** A social app computes its feed p99 from a latency histogram whose highest bucket boundary is 1 second, and for three weeks the p99 has read exactly 1.0 s. The team reports it as stable and within the 1.2-second objective. Meanwhile, complaints about slow feeds have doubled, and a client-side sample shows some feed loads taking six seconds. Why is the server-side p99 frozen, what is it hiding, and how would you design the buckets and alerts so the tail stays visible?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the measuring tool that reports feed speed can't count past one second. Anything slower is recorded as "one second or more", so the chart has sat at exactly one second for three weeks while real users wait up to six. The team calls that stable, but the number can't move however bad things get.

**The everyday analogy:** a car park's waiting-time display only has two digits for minutes, so it shows 59 whether a driver has waited one hour or three. The manager reports "under an hour every day". Where the analogy breaks: the display at least looks suspicious when stuck at 59, while a histogram quietly returns a round 1.0 that sits just inside the 1.2-second objective.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** a flat p99 is read as a stable system. A percentile pinned exactly on a bucket boundary is a symptom of the measurement, not of the service.

A classic Prometheus-style histogram stores counts per bucket, ending with a `+Inf` bucket. The Prometheus docs state that if a quantile falls in the highest bucket, `histogram_quantile` returns **the upper bound of the second-highest bucket**. With 1 s as the last finite boundary, any time more than 1% of requests exceed 1 s, p99 reads exactly 1.0.

So the reported p99 can never be greater than 1.0 s. **The 1.2 s objective can never be breached on this dashboard.** It isn't a measurement; it's a flag meaning "more than 1% of requests took over a second".

What the data does still know is the **share in the top bucket**. If, say, 4% of feed loads (illustrative) land above 1 s, then the true p99 sits somewhere between 1 s and the slowest request, and the client sample says that could be six seconds. Complaints doubling fits a growing top-bucket share.

Also, the server histogram covers only server time. The client sees DNS, mobile network, retries and rendering on top, so the client-side tail will always be longer. You need both views.

**How to prove it:** query `rate(..._bucket{le="+Inf"}) - rate(..._bucket{le="1"})` divided by the `+Inf` rate, per hour, over the three weeks. A rising line under a flat p99 is the whole story.

**2. Production architectural fix**

1. **Report the honest number today.** Publish "share of feed loads over 1 s" from the existing buckets. It needs no redeploy, and it moves.
2. **Re-bucket around the objective.** Put a boundary **exactly at 1.2 s**, cluster boundaries near it, and extend the range to 10 or 30 s. For example: 0.1, 0.25, 0.5, 0.75, 1, 1.2, 1.5, 2, 3, 5, 10, 30 (illustrative). For reference, Learn lists OpenTelemetry's default buckets for `http.server.request.duration` as running up to 10 s, so this service's custom buckets cut the range short.
3. **Make the SLO a threshold, not a percentile.** "99% of feed loads complete within 1.2 s" is computed as count at or below 1.2 s divided by total. With a boundary at 1.2 s, that is exact, with no interpolation.
4. **Consider exponential histograms.** OpenTelemetry exponential histograms and Prometheus native histograms adapt their buckets to the data, so there is no fixed top to hit. Check whether your backend, including Azure Monitor managed Prometheus, ingests them before you rely on it (check the current docs).
5. **Alert on what the old dashboard hid.**
   - Multi-window burn-rate alerts on the 1.2 s threshold SLI.
   - An alert when the top finite bucket's overflow share passes 0.5% (illustrative).
   - A meta-alert when any reported percentile equals a bucket boundary for over an hour.
6. **Add the client view.** Record feed load time in the app as its own histogram with the same boundaries, sent with the app's telemetry. Track server and client SLIs side by side.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| More buckets | Tail visible past 1 s | Series count grows with buckets × label combinations |
| Boundary at the objective | Exact SLI | Bucket layout tied to the current objective |
| Exponential histograms | No fixed range to outgrow | Backend support varies; harder to read raw |
| Client-side histogram | Sees what users feel | Mobile sampling and upload delays |

**Where this stops working:** if label cardinality is already high (per endpoint, per region, per app version), adding buckets multiplies series and cost. Then drop labels from the histogram, or move to exponential histograms with a cap on scale.

**Edge cases and exceptions:**

- **Mixed bucket layouts during the change.** Aggregating old-layout and new-layout pods in one query gives nonsense. Rename the metric or tag the layout, and run both for an overlap period before switching dashboards.
- **Wide buckets give false precision.** Interpolating p99 inside a 2-to-5-second bucket assumes even spread. Report "between 2 and 5 s" or the share above the objective, not "3.4 s".
- **Timeouts that never record.** If a request is cut off by a gateway before the app records it, it never reaches the histogram. Count gateway timeouts as bad events in the SLI.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the top bucket to 60 s and keep everything else?
>
> **Quick answer:** That stops the freeze but leaves one huge bucket between 1 and 60 s, so p99 becomes an interpolation guess somewhere inside it. You need boundaries around the objective and spread across the range where the tail actually lives, plus the threshold SLI, which doesn't depend on interpolation at all.

> 🔗 **Go deeper:** [Computing percentiles honestly: histograms and bucket boundaries](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Q320. Histogram buckets freeze p99 at exactly 1 second](#perf-m07/h-q320-histogram-buckets-freeze-p99-at-exactly-1-second)

### Q426. Real-user monitoring never sees the users who leave

> **Scenario.** A fashion retailer's real-user monitoring reports a mobile p75 page load of 2.1 s, so the team marks performance as healthy. The monitoring script loads after the page's main content and sends its beacon on the page load event. Analytics show that 18% of mobile sessions end before that event, mostly on slow networks, and those users never appear in the data. Why is the reported p75 too optimistic, and how would you measure the experience of the users who leave?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the tool that measures how fast pages load only reports for people who wait until the page has fully loaded. Nearly one mobile visitor in five gives up before that, usually because their connection is slow. Those are exactly the people with the worst experience, and the tool never hears from them, so the report looks far better than reality.

**The everyday analogy:** a rail company hands out satisfaction cards at the final station. Passengers who gave up during a long delay and left at an earlier stop never get a card, so the survey says journeys are fine. Where the analogy breaks: the railway at least sells a ticket to everyone, so it can count who left; a page needs an early signal to know a visitor was ever there.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the team treats the p75 of measured sessions as the p75 of all sessions. This is survivorship bias: the measurement starts late and reports only at the finish line.

Two design choices cause it:

- **The script loads after main content.** A visitor who leaves before then never runs it at all.
- **The beacon fires on the load event.** A visitor who leaves after the script ran, but before load, still sends nothing.

Now the arithmetic. Measured sessions are 82% of the total. The 18% who left were mostly on slow networks, so assume (conservatively) they were all slower than every measured session. Then the true p75 across all sessions sits at rank 0.75 ÷ 0.82 ≈ **0.915** of the measured sessions. **The honest p75 is roughly the measured p91 or p92**, which on a mobile retail site is often double the reported figure.

Then there's a second loss: on mobile, the session-end events many scripts rely on often don't fire at all. MDN says `unload` and `pagehide` are unreliable, especially on mobile, and recommends sending on `visibilitychange` instead.

**Worked example:** if the measured distribution has p75 = 2.1 s and p92 = 4.6 s (illustrative), the reported "healthy 2.1 s" becomes about 4.6 s once the leavers are counted. That is well past the 2.5 s p75 that web.dev uses as "good" for Largest Contentful Paint.

**How to prove it:** count server-side page requests and RUM beacons per page. The ratio is your coverage. Then split coverage by network type and country: low coverage where networks are slow confirms the bias.

**2. Production architectural fix**

1. **Start measuring at the first byte.** Inline a tiny snippet at the top of the HTML `head`. It records the navigation, registers `PerformanceObserver` listeners with `buffered: true` (so they still see paint entries that happened earlier), and generates a page-view ID.
2. **Send early, send often.** Fire a small "arrived" beacon as soon as the snippet runs. Then send the final beacon on `visibilitychange` to hidden, using `navigator.sendBeacon`, as MDN recommends. A visitor who leaves now produces "arrived at 0.4 s, left at 5.2 s, no LCP".
3. **Count leavers as slow, not missing.** Treat a session that ends before LCP as a *censored* value: its load time is at least the time it stayed. Report p75 with leavers included at that lower bound, and report the **abandonment rate before LCP** as its own metric.
4. **Use the server's view as the denominator.** CDN and origin logs see every request, including visitors whose JavaScript never ran. Join them to beacons by the page-view ID or request ID to get time to first byte and bytes delivered for everyone.
5. **Segment, don't average.** Report p75 by device class, network type and country, as web.dev recommends for mobile and desktop. A blended number hides the slow-network segment where the leavers live.
6. **Cross-check with independent field data.** The Chrome UX Report gives p75 field data for real Chrome users, collected by the browser rather than your script. If it disagrees with your RUM, trust neither until you know why.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Inline head snippet | Sees almost everyone | A few KB on the critical path; must be tiny |
| Early and final beacons | Leavers counted | More beacon traffic; dedupe by page-view ID |
| Censored-value reporting | Honest p75 | Harder to explain than one number |
| Server-log join | True denominator | Needs a shared ID and a data pipeline |

**Where this stops working:** if visitors leave before even the HTML arrives (DNS or TLS failure, very slow first byte), no page script can see them. Only CDN and edge logs, or the browser's own field data, can.

**Edge cases and exceptions:**

- **Back/forward cache restores.** A page restored from the bfcache appears almost instantly and can flood the data with near-zero loads. Detect restores (`pageshow` with `persisted`) and report them separately.
- **Ad blockers drop beacons.** Some visitors block RUM endpoints, and they aren't random. Serve beacons from your own domain and measure coverage against server logs.
- **Fast leavers who aren't unhappy.** A shopper who taps a link quickly leaves before LCP because they're fast, not frustrated. Separate "left by navigating within the site" from "closed or went back".

#### Follow-up question and quick answer

> **Follow-up:** Marketing says the 18% are bots and bargain-hunters who would never buy. Can you exclude them?
>
> **Quick answer:** Exclude bots by evidence: known user agents, no interaction, data-centre IP ranges. The rest are people on slow networks, which is a market, not noise. Check their conversion on the sessions where they do stay; if it is near the average, the slow pages are costing you real orders.

> 🔗 **Go deeper:** [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see) · [Q188. Fast servers and slow first frames](#perf-m04/h-q188-fast-servers-and-slow-first-frames)

### Q427. Bimodal video start times hide a cache-miss population

> **Scenario.** A short-video app reports a median time to first frame of 0.9 s and a mean of 2.2 s. The media team proposes a new codec that should shave 20% off every start. A histogram shows two humps: cache hits start in about 0.4 s, while cache misses, 30% of plays, start in about 4.5 s. Why is a uniform 20% improvement the wrong target here, and which change would actually move the numbers users notice?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** most videos start almost instantly because a nearby server already has them. Three in ten have to be fetched from far away and take more than four seconds. A new codec that trims every start by a fifth barely helps the fast ones and doesn't touch what makes the slow ones slow, which is the fetch, not the file size.

**The everyday analogy:** a school bus serves a town where seven children in ten live five minutes from school and three live in villages 45 minutes away. Buying a bus with a 20% faster engine saves the town children one minute and the village children nine, and the village children still arrive last. Opening a second pick-up point near the villages changes their morning completely. Where the analogy breaks: a cache can move the "village" closer for some videos without moving the school, by copying popular content to the edge ahead of time.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating a two-hump distribution as one population, so that a uniform percentage cut looks like a uniform benefit.

First, check the scenario's own numbers. If the humps were tight, the mean would be 0.7 × 0.4 + 0.3 × 4.5 = 0.28 + 1.35 = **1.63 s**, not 2.2 s. And with 70% of plays at about 0.4 s, the median would sit inside the hit hump, near 0.4 to 0.5 s, not 0.9 s. So the humps must be wide:

- For a 2.2 s mean, misses must average (2.2 − 0.28) ÷ 0.3 ≈ **6.4 s**. The miss hump has a long tail beyond 4.5 s.
- A 0.9 s median means the hit hump is spread out too: 0.9 s is about the 71st percentile of hits (0.5 ÷ 0.7).

That makes the case stronger. Now look at which percentiles users feel:

- **p75 and p90 fall in the miss hump**, because hits cover only the fastest 70%. The p75 user is a cache miss.
- The codec saves 20% of 0.4 s on a hit: **0.08 s**, which nobody notices.
- On a miss, most of the 4.5 to 6.4 s is fetching the first segment from origin through the CDN's miss path: round trips, origin storage latency and queueing. A smaller file shortens only the transfer part, so the real saving on misses is well below 20%.

**How to prove it:** tag every play with cache status at the edge that served the first segment, and break time to first frame into DNS, connect, first-byte and download for hits and misses separately. If first-byte time dominates misses, a codec can't help.

**2. Production architectural fix**

Target the **share of starts under 1 s** and **p75 by cache status**, then move plays from the miss hump to the hit hump.

1. **Let the feed prefetch the next videos' first segment.** The client knows the next two or three videos. Fetch only their first few seconds while the current one plays, so the miss happens before the swipe. Cap it by bytes; skip it on low-data connections.
2. **Raise the edge hit ratio.**
   - Pre-position first segments of videos that are gaining views quickly, before they go viral.
   - Add a regional mid-tier or origin-shield cache where your CDN offers one, so a miss at one point of presence hits a regional copy instead of origin (check your CDN's current docs).
   - Lengthen TTLs for immutable video segments; they never change once encoded.
3. **Make misses cheaper.** Keep the first segment small (one or two seconds) and start at a lower bitrate, then step up. Serve first segments from the fastest storage tier, replicated to each region where you have viewers.
4. **Only then weigh the codec,** for bandwidth cost and quality on slow networks, judged on p75 and data cost, not the median.

**Worked comparison (using the implied 6.4 s miss average):**

| Change | Hit share | Mean start | p75 sits in |
|---|---|---|---|
| Today | 70% | 2.2 s | Miss hump |
| Codec, generous 20% on all | 70% | about 1.76 s | Miss hump |
| Hit ratio to 85% | 85% | about 1.3 s | Hit hump, under 1 s |

Moving 15 points of plays from about 6.4 s to 0.4 s cuts the mean by 0.15 × 6.0 = 0.9 s and, more importantly, pulls p75 into the hit hump.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Client prefetch of next first segments | Misses vanish for feed swipes | Bandwidth spent on videos never watched |
| Pre-positioning and mid-tier cache | Hit ratio up for everyone | Storage and egress at the edge; popularity prediction |
| Small first segment, low start bitrate | Faster miss path | Brief lower quality at start |
| New codec | Lower bandwidth bills | Encoding cost; device support; little start-time gain |

**Where this stops working:** if misses are mostly genuinely unpopular long-tail videos that nobody will watch twice, pre-positioning wastes storage. Then making the miss path itself faster (regional origin copies and small first segments) is the only lever left.

**Edge cases and exceptions:**

- **Brand-new uploads always miss.** A video posted a minute ago is in no cache. Push the first segment to edges in the uploader's main regions as soon as encoding finishes.
- **Device-cache plays.** A video already on the phone starts almost instantly and flatters the hit hump. Record device-cache plays separately from edge hits.
- **Prefetch on metered data.** Users on limited plans pay for every prefetched segment. Respect data-saver settings, and measure how often prefetched segments are actually watched.

#### Follow-up question and quick answer

> **Follow-up:** The media team says the codec is already funded and nearly done. Should you stop it?
>
> **Quick answer:** No: ship it for what it's good at, lower bandwidth and better quality on slow networks. But stop selling it as the start-time fix. Fund the hit-ratio work against p75 and the share of starts under 1 s, and report the two results separately.

> 🔗 **Go deeper:** [Q105. Long-tail video misses drag APAC first frame](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame) · [Q315. Bimodal feed latency the average describes nobody](#perf-m07/h-q315-bimodal-feed-latency-the-average-describes-nobody) · [Why averages lie: a worked example](#sre-slos/h-why-averages-lie-a-worked-example)

### Q428. Fast API calls but four percent slow journeys

> **Scenario.** A bank's board report says 99.9% of mobile-banking API requests finish within 500 ms, so slowness affects only one customer in a thousand. A typical login-to-payment journey makes 40 API calls, and the complaints team says far more customers report sluggish payments. Treating slow calls as independent, what share of journeys hits at least one slow call, why is the board's conclusion wrong, and what should the bank report to its board and regulator instead?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the board was told that only one request in a thousand is slow, so only one customer in a thousand notices. But a single payment involves forty requests, and the customer waits for all of them. The chance that at least one is slow is about one journey in twenty-five, forty times worse than the board thinks.

**The everyday analogy:** a commuter's drive to work crosses 40 traffic signals. Each signal is stuck on red only one time in a thousand. Most days are fine, but about one commute in 25 hits at least one stuck light, and over a month most regular drivers will have a bad morning. Where the analogy breaks: traffic lights fail independently, but slow API calls often come together, from the same overloaded server or the same weak phone signal, which changes the numbers in both directions.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the board treats a per-request statistic as a per-customer one. Customers experience journeys, and a journey is slow if any call it waits on is slow.

With independent calls:

- P(journey has no slow call) = 0.999^40.
- ln(0.999) ≈ −0.0010005, so 40 × that ≈ −0.04, and e^−0.04 ≈ 0.9608.
- So **about 3.9% of journeys**, roughly 1 in 25, hit at least one call over 500 ms. That is **39 times** the board's figure.

And per customer, over a month of, say, 10 payment journeys (illustrative): 1 − 0.9608^10 ≈ 1 − 0.67 = **33%** of active customers meet at least one sluggish payment. That matches the complaints team far better than "one in a thousand".

Three more reasons the real picture differs:

- **Correlation.** Slow calls cluster: one degraded node, one shard, one customer on a weak signal. Clustering means fewer journeys are hit, but the ones that are get several slow calls and become very slow.
- **Mixing call types.** The 99.9% blends fast reads (balance checks) with slower writes. The payment calls the complaints mention may have a much worse tail than the average.
- **Server-side measurement.** Request timing at the API misses mobile network time, retries and app rendering, which the customer also waits for.

To hit 99.9% of *journeys* under the threshold with 40 independent calls, each call would need to meet it 0.999^(1/40) ≈ **99.9975%** of the time. That isn't a realistic per-call target. The fix has to change the journey, not tighten the API objective.

**2. Production architectural fix**

1. **Measure journeys, end to end, on the device.** Instrument the mobile app so every login-to-payment journey carries a journey ID through all 40 calls. The SLI is "share of payment journeys completed within X seconds", measured from the customer's tap to the confirmation screen.
2. **Report customers, not requests, to the board.** Add "share of active customers who had at least one slow or failed payment journey this month", by segment. That is the figure the complaints team sees.
3. **Cut the call count.** A backend-for-frontend can collapse 40 calls into about 8 (illustrative). At 8 calls, 1 − 0.999^8 ≈ 0.8% of journeys meet a slow call, a fivefold improvement before any service gets faster. Run independent calls in parallel, and cache what doesn't change per journey.
4. **Map to the regulator's lens.** UK firms have had to keep each important business service within its impact tolerance since 31 March 2025, and EU DORA has applied since 17 January 2025. Both look at services to customers, not API calls. "Making a payment" is an important business service; journey SLIs and their trend are the evidence of operating within tolerance, and of how close you came.
5. **Set ownership.** Journey SLOs belong to the product owner of the journey, with the error budget spent jointly by the 10 or so teams whose services it crosses. API SLOs stay as engineering diagnostics underneath.

**What the board pack should show:** journey success within threshold for the top five journeys, the customer-level figure, the trend against the error budget, the worst segments (device, region, network), and the change in call count per journey.

**Rollout.** Start with payments and login, which carry the complaints, then the other important business services. Success means the journey SLI and complaints move together, and the board figure no longer contradicts the complaints team.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Device-side journey SLIs | What customers feel | App instrumentation; consent and privacy review |
| Customer-level metrics | Matches complaints | Needs identity joins; small segments are noisy |
| Backend-for-frontend | Fewer calls, smaller tail exposure | Another service to own; can become a monolith |
| Keep per-call API SLOs | Diagnosis per team | Misleading if shown to the board alone |

**Where this stops working:** if slowness is dominated by one shared cause (a core-banking batch window, say), the independence maths overstates spread and understates depth. Then report the depth too: p95 journey time during the affected window.

**Edge cases and exceptions:**

- **Background calls.** Some of the 40 calls (analytics, prefetches) don't block the screen. Count only calls on the critical path, or the journey looks worse than customers feel.
- **Retries that hide slowness.** The app may retry a slow call silently and succeed. The journey still felt slow; record attempts per call.
- **Biometric and step-up steps.** Waiting for a face scan or a one-time code is user time, not system time. Exclude it from the journey SLI by explicit markers, or the bank gets blamed for the customer finding their phone.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks whether 4% slow journeys actually costs anything. What do you show?
>
> **Quick answer:** Join journey speed to outcomes: abandonment rate, repeat attempts and complaint contacts for slow versus normal journeys. If slow journeys are abandoned or end in a call to the contact centre at a higher rate, multiply by the cost per contact and by lost payments. That turns 4% into a figure the CFO can weigh against the cost of a backend-for-frontend.

> 🔗 **Go deeper:** [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q429. Synthetic probes in data centres certify a slow site

> **Scenario.** A retail group's contract with its web agency pays a bonus when page loads stay under 1 second, measured by synthetic probes that run every five minutes from cloud data centres on fast links with warm caches. The probes show 0.7 s worldwide. Real-user data shows a p75 of 3.8 s in Latin America on mid-range phones. The agency says it has met the contract. What do the probes measure and miss, and how would you rewrite the performance terms?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the agency is paid a bonus based on a robot that loads the website from powerful computers in data centres with perfect internet. The robot says pages load in under a second. Real shoppers in Latin America on ordinary phones wait nearly four seconds. The contract rewards the robot's experience, not the customer's.

**The everyday analogy:** a hotel chain judges its housekeeping by inspecting the show room beside the lobby every morning. The show room is always spotless; the rooms on the fifth floor, where guests actually sleep, are another story. Where the analogy breaks: the hotel could simply inspect random rooms, but a probe can't easily become a mid-range phone on a congested mobile network in another continent; you need the guests' own reports.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating a synthetic probe as a measure of user experience. A probe is a **controlled lab check**: it tells you whether the site works from a privileged vantage point. It can't tell you what customers feel.

What these probes measure, and miss:

| Factor | Probe | Mid-range phone in Latin America |
|---|---|---|
| Network | Data-centre link, low latency | Mobile network, higher RTT, packet loss |
| Device CPU | Server-class | Mid-range: JavaScript parse and run take several times longer |
| Caches | Warm: same URL every 5 minutes | Often cold at the regional edge and in the browser |
| Location | A few cloud regions | Cities far from the nearest edge |
| What is timed | Often HTML plus a few resources | Everything up to the largest content painting |

For example, an Azure Monitor Standard availability test sends a single request, optionally parsing up to 15 dependent requests, from a choice of up to 16 Azure locations (Learn). That is an availability and responsiveness check, not a rendering on a phone.

The sample is also tiny. At one probe every five minutes per location, that is 288 measurements a day per location, all on the same warm path, against what may be millions of real page views.

The agency has met the letter of the contract. The contract measured the wrong thing.

**How to prove it:** put probe results and field p75 by country and device class side by side. Then run a lab test from a Latin American vantage point with an emulated mid-range phone and a throttled mobile network; it should land near the field figure, not the probe's.

**2. Production architectural fix**

Rewrite the performance schedule in the contract.

1. **Pay on field data.** The primary metric is the p75 of real-user measurements, per market and device class, for Largest Contentful Paint, Interaction to Next Paint and Cumulative Layout Shift. Web.dev's "good" thresholds are LCP within 2.5 s, INP of 200 ms or less and CLS of 0.1 or less, at the 75th percentile, segmented by mobile and desktop. A 1-second "page load" for everyone isn't a meaningful target.
2. **Weight by business, never average across the world.** Each market's result counts by its revenue or traffic share. A great North American number can't hide a poor Latin American one.
3. **Measure everyone, including leavers.** The retailer's RUM must count sessions that end before LCP (see Q426). The data is owned and computed by the retailer, not the agency.
4. **Cross-check independently.** Compare with the Chrome UX Report field data per origin. Large gaps trigger a joint review, not a payment.
5. **Keep synthetics for what they are good at.** Use them as availability checks and as regression gates in CI: lab runs on an emulated mid-range device and throttled network, with performance budgets for JavaScript size and lab LCP. They protect the field metric; they don't replace it.
6. **Bonus and malus.** Pay for improvement against a baseline per market, and claw back for regressions caused by the agency's releases. Responsibility for third-party tags added by marketing is assigned in the schedule, with their own budget.

**Governance.** A digital performance council (commercial lead, head of digital, platform architect, agency representative) reviews the scorecard quarterly. Vendor management owns the contract terms; the architecture team owns the metric definitions in an annex: percentile, segmentation, minimum sample size and exclusions such as bots.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Field p75 as the paid metric | Rewards real experience | Noisy in small markets; needs minimum samples |
| Market weighting | Every region matters | Harder to explain than one number |
| CI lab budgets | Catches regressions before release | Lab and field can differ; tuning effort |
| Bonus and malus | Aligns incentives | Tougher negotiation; disputes need clear data rules |

**Where this stops working:** in a market with very little traffic, field data is too sparse to judge monthly. Use quarterly windows there, or a lab test on a representative device and network as the contractual proxy until volume grows.

**Edge cases and exceptions:**

- **Gaming the metric.** An agency can improve LCP by changing which element is largest, without making anything faster for shoppers. Pair LCP with INP and CLS, and review any large jump that coincides with a layout change.
- **Chrome-only field data.** The Chrome UX Report covers Chrome users only. In a market with many iPhone shoppers, rely on your own RUM and use Chrome's report only as a cross-check.
- **Factors outside the agency's control.** A CDN incident or a slow payment widget can breach the target. Define exclusions in the annex in advance, with evidence rules, rather than arguing after each month.

#### Follow-up question and quick answer

> **Follow-up:** The agency asks to keep synthetics in the contract "because they're objective". What do you offer?
>
> **Quick answer:** Keep them as a gate, not a bonus: a release that worsens lab LCP on the agreed device profile beyond the budget doesn't ship. The bonus stays on field data, because shoppers are the ones paying. Objective and relevant are both required.

> 🔗 **Go deeper:** [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see) · [Q173. Five tools and no comparable percentiles](#perf-m04/h-q173-five-tools-and-no-comparable-percentiles)

### Q430. Five percent telemetry sampling erases the celebrity tail

> **Scenario.** To cut its monitoring bill by 60%, a social media group set every service to keep 5% of request telemetry. Dashboards still look smooth, but requests for celebrity accounts, about 0.02% of traffic and by far the slowest, now appear only a handful of times a day, and p99.9 jumps at random between reports. The finance team calls the change a clean saving. What did sampling really cost, and how would you keep the tail visible at the lower price?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** to save money, the company now records only one request in twenty. For ordinary traffic that is plenty. But the slowest requests, those for celebrity accounts, are so rare that only a few get recorded each day, so nobody can see or fix them, and the "worst case" chart jumps around at random.

**The everyday analogy:** a toll plaza photographs one vehicle in twenty to estimate traffic. That works well for cars. But the oversized lorries that block two lanes pass a few times a day, so some days the photos include one and the "worst delay" figure spikes, and other days it looks calm. Where the analogy breaks: the plaza can't know in advance which vehicle is a lorry, but your system can: celebrity requests are labelled the moment they arrive, so you can choose to keep all of them.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** uniform sampling is unbiased on average, so the finance team assumes percentiles survive it. Unbiased isn't the same as precise. For a stratum that is 0.02% of traffic, a 5% sample leaves so few points that the tail estimate is mostly noise.

The mechanism:

- **p99.9 is set by very few requests.** It is the boundary of the slowest 0.1%. Celebrity requests are 0.02% of traffic, a fifth of that slice and the slowest part of it. Whether a celebrity request happens to be in a given report's sample decides where p99.9 lands. That is the random jumping.
- **"A handful a day" means even less than 5%.** At a true 5%, a day's sample should hold 5% of all celebrity requests. If only a handful appear, the effective rate is lower. One common cause is rate-limited sampling: the Azure Monitor OpenTelemetry distro for .NET defaults to **five traces per second**, so at peak the kept share can fall far below any percentage. Check what each service actually runs.
- **The tail has lost its evidence.** Even when the p99.9 number is right, there are no traces to explain it, so the slowest, most visible users can't be diagnosed.

Note also the bill: a 95% cut in trace volume saved 60%. So about 40% of the bill was never trace volume (logs, metrics, fixed costs). There is room to save more elsewhere.

**How to prove it:** in Application Insights, `itemCount` shows the sampling weight of each kept item. Compare kept celebrity requests per hour with the unsampled request-count metric for the same endpoint, and plot sampled p99.9 against a metric-based p99.9.

```mermaid
flowchart LR
  S["300 services<br/>OpenTelemetry SDK"] --> M["Metrics<br/>histograms, never sampled"]
  S --> L["Collector tier 1<br/>load-balancing exporter"]
  L --> T["Collector tier 2<br/>tail sampling"]
  T --> K["Keep 100 percent<br/>errors, slow, celebrity"]
  T --> P["Keep 2 percent<br/>everything else"]
  M --> AM["Azure Monitor"]
  K --> AM
  P --> AM
```

**2. Production architectural fix**

1. **Compute percentiles from metrics, not sampled traces.** Learn's sampling guidance says metrics aren't sampled. Histograms cost per series, not per request, so recording every request into them is cheap. SLOs, dashboards and p99.9 come from these histograms.
2. **Sample traces by tail, not by coin flip.** Run the OpenTelemetry Collector's tail sampling processor with policies such as:
   - `status_code`: keep every error.
   - `latency`: keep every trace above, say, 500 ms (illustrative).
   - `string_attribute`: keep every trace where `account.tier` is `celebrity`.
   - `probabilistic`: keep 1-2% of the rest.
   The README requires all spans of a trace to reach the same collector instance, so put a load-balancing exporter tier in front.
3. **Price it.** Illustratively: celebrity 0.02% + slow or failed 1% + 2% of the rest ≈ **3% of volume**, less than today's 5%, with the tail fully kept.
4. **Cut the other 40%.** Export only error-level logs by default, and drop logs tied to unsampled traces (trace-based log sampling is on by default in the .NET distro). Move verbose tables to cheaper Log Analytics plans; note that a table on the Auxiliary plan stops supporting alerts.

**Governance.** Publish a telemetry standard: metrics unsampled; traces tail-sampled with mandatory keep-policies for errors, slow requests and named high-value cohorts; each service's sampling recorded in a policy record. The observability platform team runs the shared collectors, so services adopt it by configuration, not code. FinOps and SRE jointly own "monitoring cost per million requests" alongside "share of slow requests with a kept trace" (target 100%). Roll out to feed, profile and messaging first, where celebrity traffic lands.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Unsampled histograms | Stable percentiles | Series count; no per-request detail |
| Tail sampling | Every slow and failed trace kept | Collector memory and a two-tier deployment |
| Cohort keep-rules | Celebrities always visible | Attribute must be set early on the root span |
| Uniform 5% sampling | Simple | Tail is noise; rare paths undiagnosable |

**Where this stops working:** during a broad incident, "keep all slow traces" can mean keeping most traces, and the bill spikes exactly when everything is slow. Add a `rate_limiting` or `bytes_limiting` policy as a ceiling, accepting a sampled tail during big incidents.

**Edge cases and exceptions:**

- **Very long traces.** The tail sampler waits a fixed time before deciding (30 s by default). Traces that run longer, such as long-polling or media uploads, get decided on partial data. Raise the wait for those routes, or sample them at the edge by route.
- **Account IDs in metrics.** Putting celebrity account IDs on histogram labels explodes series count. Label by tier (`celebrity`, `standard`), and keep the ID on traces only.
- **Head sampling upstream.** If a client SDK or gateway already head-samples, the tail sampler never sees the dropped spans. Make sure upstream components forward everything to the collector tier.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the tail matters if it is only 0.02% of requests.
>
> **Quick answer:** Because those requests are the most-viewed accounts on the platform, so their slowness is seen by millions of followers and makes the news. The proposal keeps them visible while cutting retained volume from 5% to about 3%, so finance gets a bigger saving and the tail at once.

> 🔗 **Go deeper:** [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) · [Metrics before sampling](#sre-otel/h-metrics-before-sampling) · [Q194. Finding the slow hop with sampled traces](#perf-m04/h-q194-finding-the-slow-hop-with-sampled-traces)

> **Mini-challenge:** *(Solution Architect)* A marketplace charts search latency from a histogram whose buckets end at 0.25, 0.5, 1 and 2 s, against an objective of 99% of searches within 1.5 s. For a month, p99 has read exactly 2.0 s. A release adds a 400 ms timeout on the slow personalisation call, returning an error page, and 4% of searches now fail. Next morning p99 reads 0.45 s, and the team announces a fourfold improvement. What do the two numbers really tell you?

<details><summary>Answer</summary>

The twist: neither number measures search. Each one measures a setting.

Before: when more than 1% of requests land above the last finite boundary, `histogram_quantile` returns that boundary. So 2.0 s meant "over 1% took longer than 2 s, by an unknown amount", and the objective could never be shown breached ([Q425](#perf-m09/h-q425-feed-p99-pinned-at-the-top-histogram-bucket)).

After: the slowest searches now end as errors at about 410 ms. 4% is more than 1%, so p99 falls inside the 0.25 to 0.5 s bucket. The dashboard measures the timeout, counting failures as fast responses ([Q423](#perf-m09/h-q423-checkout-p99-improves-because-failures-got-faster)). "Fourfold" is 2.0 ÷ 0.45, a ratio between two configuration values.

The honest score: at best 96% of searches succeed within 1.5 s, against 99%, so bad searches run at four times the allowance or worse.

The fix: split latency by outcome, add buckets at 1.5 s and on up to 10 s, and make the SLI "succeeded within 1.5 s" divided by all searches.

</details>

## Cost traps: when cheaper is slower and faster is cheaper (Q431–Q438)

### Q431. Spot nodes for checkout are evicted at peak

> **Scenario.** A marketplace moved its checkout workers to spot capacity on AKS, cutting their compute cost by about two-thirds, and for three quiet months nothing went wrong. On the first big sale day, 40% of the spot nodes were evicted within an hour, checkout p99 rose to 6 s, and failed orders cost more than a year of savings. The FinOps lead says the evictions were bad luck. Were they, and which workloads belong on spot capacity?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shop ran its order-taking servers on cut-price spare capacity that the cloud provider can take back at any time. On the busiest day of the year it took back nearly half of them in an hour, and one afternoon of failed orders wiped out a year of savings.

**The everyday analogy:** a caterer staffs weddings with standby waiters from an agency that recalls them whenever a better-paying booking appears. On quiet Tuesdays nobody is recalled. On the busiest Saturday of the wedding season every venue in town is booking, the agency recalls its standby staff, and the caterer loses waiters exactly when the hall is full. Where the analogy breaks: the cloud gives no reason and at most about 30 seconds' notice, and you can't ring the same agency for replacements, because the shortage that recalled your waiters also blocks new spot capacity.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating spot evictions as independent random events, when they are correlated with the very demand you bought the capacity for.

Spot capacity is Azure's unused capacity. Learn is explicit: there is no SLA, Azure evicts spot VMs whenever it needs the capacity back, the in-VM warning through Scheduled Events comes up to 30 seconds before eviction (best effort), and available capacity varies by size, region and time of day. A big sale day is not only your peak. It is a peak for many retailers in the same region, and that pay-as-you-go demand is what reclaims spot capacity. So the chance of eviction rises at the moment your traffic rises. Three quiet months proved nothing: the portal quotes eviction rates per hour from the last 7 days of history, so it described quiet weeks.

Why 40% fewer nodes meant a 6-second p99 rather than a slight slowdown:

- Say checkout was sized for peak at 70% utilisation (illustrative). Losing 40% of the nodes leaves 0.6 of the capacity, so the survivors face 0.7 ÷ 0.6 = **117%** of what they can serve. Above 100%, the queue grows until timeouts and retries cap it.
- Replacement is slow. The autoscaler asks the same spot pool for nodes Azure has just reclaimed, and regular nodes take minutes to provision and warm up while retries add load. Orders in flight on evicted pods fail unless shutdown finishes inside the notice.

**How to prove it:** line up node deletions and eviction entries in the Activity log with the checkout p99 and order-failure curves; look for failed spot scale-ups in the autoscaler events; and query the `SpotResources` table in Azure Resource Graph for the eviction rate of that SKU and region.

**2. Production architectural fix**

1. **Now: take checkout off spot.** Add a regular-priority user pool and remove the spot toleration from the checkout deployment. AKS spot pools carry the taint `kubernetes.azure.com/scalesetpriority=spot:NoSchedule`, so pods without the toleration can't land there.
2. **Size the regular baseline for peak plus the loss of one zone**, and buy it with reservations or a savings plan. Commitment discounts recover part of the saving without the eviction risk.
3. **If any spot stays on the checkout path, make it surplus, never baseline.** The rule: regular capacity alone must carry peak demand at the target p99; spot only adds headroom you can lose in 30 seconds.
4. **Put spot where interruption is cheap.** The test: can this workload lose 100% of its spot nodes in 30 seconds, at the worst moment of the year, without a customer noticing? Image transcoding, recommendation precompute, search re-indexing, CI runners and load generators pass. Checkout, payment and stock reservation fail. With node auto-provisioning (NAP), give tolerant work a `NodePool` that allows both capacity types; Learn notes that NAP prefers spot when both are allowed, so it falls back to on-demand.

```yaml
# shape only - check the current docs
apiVersion: karpenter.sh/v1
kind: NodePool
metadata:
  name: batch-spot-first
spec:
  limits:
    cpu: "400"
  template:
    spec:
      requirements:
      - key: karpenter.sh/capacity-type
        operator: In
        values: ["spot", "on-demand"]
      nodeClassRef:
        group: karpenter.azure.com
        kind: AKSNodeClass
        name: default
```

5. **Guardrail.** An admission policy that rejects the spot toleration on any workload labelled tier 1, and a pre-peak game day that simulates eviction at sale-level load (the scale set APIs offer a simulate-eviction action; check the current docs).

```mermaid
flowchart TB
  subgraph peak["Sale-day capacity"]
    REG["Regular nodes, reserved<br/>carry full peak alone"]
    SPOT["Spot nodes<br/>surplus only"]
  end
  CO["Checkout, payment,<br/>stock reservation"] --> REG
  BG["Transcoding, re-indexing,<br/>CI, precompute"] --> SPOT
  SPOT -. "evicted" .-> OD["On-demand fallback<br/>for tolerant work"]
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Checkout on regular, reserved | Predictable peak; commitment discount | Gives up most of the spot saving on checkout |
| Spot as surplus above a full baseline | Some saving; cheap headroom | Baseline is still paid for; more pools to run |
| Spot for tolerant background work | Large saving where it is safe | Jobs must checkpoint and retry |
| Spot as checkout baseline | Lowest bill on quiet days | Correlated failure at the peak |

**Where this stops working:** if checkout is redesigned to accept orders into a durable queue and confirm them later, workers behind that queue can ride spot, because an eviction delays processing instead of failing orders, but only while the peak-time delay stays inside the promise you make to the customer.

**Edge cases and exceptions:**

- **Deallocate policy blocks scaling.** Learn notes that spot nodes evicted with the `Deallocate` policy count against your compute quota and can cause scaling or upgrade issues. Use `Delete` (the AKS default).
- **On-demand capacity can be short on the same day.** Fallback assumes regular VMs are available when the region is busy. For the checkout baseline, consider on-demand capacity reservations and pre-scale before the sale.
- **Upgrades during sale week.** Spot pool upgrades get no surge nodes and no drain, so freeze node upgrades on spot pools near a peak.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't we just set the max price to -1 so the nodes are never evicted?
>
> **Quick answer:** No. A max price of -1 only stops evictions for price reasons. Azure still evicts spot VMs when it needs the capacity, which is exactly what happens on a regional peak day.

> 🔗 **Go deeper:** [Spot node pools](#k8s-autoscaling/h-spot-node-pools) · [Q247. Burstable fraud pods evicted at payday peak](#perf-m05/h-q247-burstable-fraud-pods-evicted-at-payday-peak) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q432. Cheaper fraud nodes double database spend

> **Scenario.** To cut cost, a card processor moved fraud scoring to a cheaper, slower VM family, and scoring time rose from 15 ms to 40 ms. Each authorisation holds a database connection and transaction open while it waits for the score. Within a month the team had to double the database's vCores and connection pool to keep throughput, and total cost rose 25%. Using Little's law, explain why slower scoring cost more, and how you would compare options by total cost per authorisation.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** to save money, the card processor ran its fraud checks on cheaper, slower machines. Every card payment now waits longer for its fraud score while keeping a database connection busy, so the database needed twice the capacity to handle the same number of payments. The whole system ended up costing a quarter more.

**The everyday analogy:** at a pharmacy counter, each customer keeps a counter spot while the pharmacist phones the doctor to approve the prescription. Switch to a slower, cheaper phone line and every call takes longer, so each customer holds a counter longer, and the shop needs twice as many counters to serve the same queue. Counters cost far more than phone calls. Where the analogy breaks: a database transaction also holds locks, so a longer hold doesn't just occupy a counter; it can block other customers who need the same record, and the cost can grow faster than the hold time.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** pricing the fraud VMs on their own bill, when the slower score is paid for by every resource held open while it runs.

**Little's law** says the average number of things in a system equals arrival rate times time spent inside: *L* = *λ* × *W*. Here *L* is open transactions (and pooled connections), *λ* is authorisations a second and *W* is how long each transaction stays open.

| | Database work | Waiting for score | *W* | *L* at 5,000 auths/s (illustrative) |
|---|---|---|---|---|
| Before | 10 ms (illustrative) | 15 ms | 25 ms | 5,000 × 0.025 = 125 |
| After | 10 ms | 40 ms | 50 ms | 5,000 × 0.050 = 250 |

The database does the same useful work per authorisation, but concurrency doubles. That is the doubled pool. The doubled vCores have a second cause: each open transaction holds its row locks twice as long, so requests that touch the same card, merchant or counter rows block longer. Blocked requests occupy workers, and Azure SQL's maximum concurrent workers scales with vCores (see the resource-limits page for your tier). The team bought vCores to buy workers, not CPU.

**How to prove it:** `sys.dm_db_resource_stats` showing `max_worker_percent` high while `avg_cpu_percent` is moderate; `LCK_M_*` waits rising; and client-side pool metrics showing connection hold time about 50 ms per authorisation.

**Total cost per authorisation**, with illustrative cost shares that reproduce the scenario's +25%:

| Cost line | Before | After |
|---|---|---|
| Fraud compute | 30 | 20 (cheaper VMs) |
| Database | 35 | 70 (vCores doubled) |
| Everything else | 35 | 35 |
| **Total** | **100** | **125** |

The 10 units saved on fraud compute bought 35 units of database.

**2. Production architectural fix**

1. **Take the score out of the transaction.** Score first, then open a short transaction that authorises and writes. Concurrency becomes 5,000 × 0.010 = 50 open transactions, whatever the fraud VM's speed.

```csharp
// shape only - check the current docs
var score = await fraud.ScoreAsync(auth, ct);      // no connection held
await using var conn = await dataSource.OpenConnectionAsync(ct);
await using var tx = await conn.BeginTransactionAsync(ct);
var ok = await ledger.TryAuthoriseAsync(conn, tx, auth, score, ct);
await tx.CommitAsync(ct);                          // about 10 ms held
```

2. **If the score needs in-transaction state** (balance, velocity counters), read it without holding locks, score, then write conditionally on a row version. A version mismatch means re-score, which is rare.
3. **Then compare options on one sheet**: total cost per authorisation at the p99 target, including fraud compute, database, pool and any lock-driven headroom. Re-run the sheet for fast and slow fraud VMs with the score outside the transaction. The slower VMs may now win, because the only thing they cost is 25 ms of authorisation latency.
4. **Shrink the database back** only after a load test at peak authorisations shows `max_worker_percent` and lock waits back at baseline.
5. **Guardrail.** Make "resources held while waiting" part of every design review: for each remote call, list what stays open during it (connections, transactions, locks, threads). Alert on connection hold time per authorisation, not just pool exhaustion.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Fast VMs, score inside transaction | Short hold, no code change | Highest fraud compute cost |
| Slow VMs, score inside transaction | Cheapest fraud line | Doubled database; the current +25% |
| Slow VMs, score outside transaction | Small database, cheap fraud | 25 ms more latency; optimistic-concurrency code |
| Bigger pool only | Quick | More concurrent lock holders; contention can make it worse |

**Where this stops working:** when the authorisation latency budget can't absorb the extra 25 ms (scheme timeouts, a tight p99 target), the fast VMs are back in play; and when the fraud decision must see state that changes within milliseconds for the same card, keep the score close to the data, for example with an in-memory velocity store.

**Edge cases and exceptions:**

- **Two taps of the same card in 40 ms.** With scoring outside the transaction, both see the same pre-state. The conditional write catches it: the second commit fails the version check and is re-scored.
- **Fraud timeouts.** With the score inside the transaction, a slow scoring node holds locks for the full timeout. Outside, a timeout costs nothing in the database; apply a fallback rule and move on.
- **Pool resized without the database.** Raising the pool to 250 against an unchanged database admits more concurrent lock holders, which can lower throughput (retrograde scaling).

#### Follow-up question and quick answer

> **Follow-up:** Finance wants one number to compare the three options. Which?
>
> **Quick answer:** Total cost per authorisation at the p99 target, with all components that scale with hold time included. Show it next to p99 so nobody can buy cost with latency, or latency with cost, without seeing both.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q158. Lock waits exhaust authorisation connection pools](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q433. Per-invocation thumbnails cost four times containers

> **Scenario.** A social app generates thumbnails in serverless functions billed per execution and memory-second, chosen because they were cheap at launch. Traffic is now a steady 9,000 images a second, day and night, and the monthly bill is about four times what the same work costs on a small container cluster, while p99 also suffers whenever new instances start. The team says serverless is always cheaper because it scales to zero. When does that hold, and how would you decide where this workload runs?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app makes small preview images using a pay-per-use service that was cheap when traffic was light. Traffic is now heavy and constant, so the pay-per-use price is paid on every second of every day, and it costs four times more than running its own small machines. Pictures also appear slowly whenever the service starts extra copies.

**The everyday analogy:** a commuter who takes a taxi everywhere. For a few trips a month, taxis beat owning a car: no parking, no insurance, no car sitting idle. If the commuter drives the same route all day, every day, the meter runs constantly, and a leased car costs a fraction of the fares. Where the analogy breaks: a leased car sits in the drive when unused, but a container cluster can also shrink a little at night; what it can't do cheaply is drop to zero and spring back in a second.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "scales to zero" only saves money when the workload is often at or near zero. At a steady 9,000 images a second, there is no idle time to give back, so you pay serverless's unit premium on every second.

Serverless prices each unit of compute higher than a provisioned node, in exchange for not paying when idle. The scenario's bill tells you the premium: the same work costs about 4 times as much. That sets the break-even:

- If serverless costs *k* times as much per busy second, it wins only when a right-sized cluster would sit busy less than 1 ÷ *k* of the time.
- With *k* about 4, a cluster would have to be idle about **75%** of the time for serverless to break even. This workload is busy 100% of the time.

Two platform details make it worse. On the Flex Consumption plan, Learn's cost example for CPU-bound work sets per-instance concurrency to 1, so each busy instance bills for its full memory size while it processes one image. And scale has ceilings: Learn lists a default regional quota of 250 cores for all Flex Consumption apps in a subscription, and a maximum of 1,000 instances per function group. If each thumbnail takes 200 ms of one core (illustrative), 9,000 a second needs 9,000 × 0.2 = **1,800 busy cores**, far beyond the default quota.

The p99 spikes come from cold starts: each new instance loads the runtime and image libraries before serving. Always-ready instances fix that, but Learn bills them a baseline whether busy or not, which at constant load means paying for provisioned capacity at serverless rates.

**How to prove it:** from Azure Monitor, take `OnDemandFunctionExecutionUnits` and the execution count per hour, convert to cost per 1,000 thumbnails, and plot it next to instance count and p99 over a week. A flat instance count with p99 spikes at each scale-out confirms the pattern. Then price the same week on containers from a load test.

**2. Production architectural fix**

1. **Measure the shape, not the average.** Take a month of per-minute arrivals: minimum, p50, peak, and the ratio of peak to average. Steady day-and-night traffic with a low ratio favours provisioned compute.
2. **Move the steady base to containers.** Run thumbnail workers on AKS or Azure Container Apps behind a queue, scaled by KEDA on queue length, with a minimum replica count that covers the overnight trough. Workers stay warm, so start-up never lands on the request path.
3. **Keep serverless for the spiky edges** if they exist: a burst handler for viral spikes or rare formats, where idle time is real.
4. **Right-size the work itself.** Decode once and produce all sizes in one pass; every millisecond cut is cheaper on either platform.
5. **Compare on one unit metric:** cost per 1,000 thumbnails at the p99 target, including the people cost of running a cluster. Decide on that, then re-check every quarter as traffic shape changes.
6. **Guardrail.** A FinOps review trigger: any serverless function whose instance count hasn't dropped near zero for 30 days (illustrative) gets a placement review.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Stay on serverless | No platform to run; instant elasticity | About 4 times the unit cost; cold-start tail; quota ceilings |
| Serverless with always-ready instances | Fewer cold starts | Baseline billing that behaves like a cluster, at serverless rates |
| Containers with queue autoscaling | Lowest cost per image at steady load | Cluster operations, patching and capacity planning |
| Hybrid: containers for base, serverless for spikes | Low base cost plus burst | Two deployment paths to keep in step |

**Where this stops working:** if traffic becomes spiky or near zero for long stretches, so that a right-sized cluster would sit idle for most of the day (with *k* about 4, more than about 75% idle), serverless wins again; and a team with no platform skills may find the cluster's operating cost erases the saving.

**Edge cases and exceptions:**

- **Minimum billable time.** Learn states a minimum billable execution period of 1,000 ms on Flex Consumption, rounded up to 100 ms after that. Check how it applies to your concurrency before modelling short thumbnails.
- **Giant uploads.** A 100-megapixel panorama can take 50 times a normal image. On containers, route it to a separate queue so one image doesn't block a worker's batch; on serverless it inflates GB-seconds silently.
- **Viral spikes outrun a cluster's node scale-out.** Keep queue headroom and a serverless or pre-scaled burst path, or accept that thumbnails lag for a minute while the original image is shown.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks for one rule of thumb for serverless versus containers. What do you say?
>
> **Quick answer:** Work out how much more serverless charges per busy second (here about 4 times). If a right-sized cluster would be busy more than the inverse of that (here about 25% of the time), use containers; below it, serverless. Then sanity-check the tail and the team's ability to run a cluster.

> 🔗 **Go deeper:** [Q120. Cold start is mostly dependency handshakes](#perf-m03/h-q120-cold-start-is-mostly-dependency-handshakes) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q434. Elastic pool savings assume peaks never coincide

> **Scenario.** A bank consolidated 40 Azure SQL databases into one elastic pool and cut their cost by 45%, because each database's average use was low. At month-end close, 30 of them peaked at the same time, the pool hit its limit, and settlement p99 rose from 200 ms to 2.4 s, putting a regulatory deadline at risk. The FinOps team points to the saving on the other 29 days. What assumption broke, and how should the bank decide which databases share a pool?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank moved 40 databases into one shared pot of computing power, because most of the time each one barely used any. But at month-end, 30 of them got busy at the same moment, the shared pot ran out, and settlement slowed by 12 times, close to missing a deadline set by the regulator. Saving money 29 days a month doesn't help if the thirtieth day breaks the law.

**The everyday analogy:** an office block shares one lift bank between 40 firms, because on most days each firm's staff come and go at different times. Then the whole building adopts the same 9 a.m. start. Every lift is full, queues spill into the street, and staff are late for a meeting with an inspector. Where the analogy breaks: you can't rent extra lifts for one morning, but you can scale a pool up for a few days, if someone schedules it before the rush rather than during it.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** sizing a shared pool from average use, when the pool's real requirement is set by how many databases peak at the same time.

Learn's own sizing rule for elastic pools is the larger of two numbers: total databases × average use, or **concurrently peaking databases × peak use**. Learn says pools suit databases whose peaks occur at different times, and that databases with persistent medium-high use shouldn't share a pool. A bank's month-end close is the opposite of independent peaks: settlement, ledger, reconciliation and reporting databases all run off the same calendar.

The arithmetic, with illustrative sizes (vCore pools cost the same per vCore as single databases, so the saving comes only from sharing):

- Before: 40 single databases at 2 vCores each = **80 vCores**.
- Pool: 44 vCores, the 45% saving. On a normal day, 40 × 0.5 vCore average = 20 vCores of demand. Fine.
- Month-end: 30 databases at 2 vCores peak + 10 at 0.5 = **65 vCores of demand on 44**: 148% of capacity.

Above 100%, work queues inside the pool, so p99 doesn't rise gently; it rose 12 times, from 200 ms to 2.4 s. The other 29 days are irrelevant to a deadline that falls on day 30.

**How to prove it:** pull per-database CPU and worker use at 1-minute grain for the last three month-ends, from `sys.elastic_pool_resource_stats` and per-database metrics. Count how many databases sit above 70% of their peak in the same minute. That count, not the average, sizes the pool.

**2. Production architectural fix**

1. **Before next month-end: scale the pool up for the close window**, by automation two days ahead and back down afterwards. Rehearse it once, because changing pool size can briefly drop connections (check the current docs for your tier).
2. **Protect the regulatory databases.** Either move settlement-critical databases out to single databases or their own pool sized for month-end, or set a per-database minimum vCores so their share is reserved. Every reserved vCore reduces the saving, and that is the honest price of the deadline.
3. **Rebalance the rest by calendar.** Build a peak-correlation matrix from the minute data and group databases whose peaks don't coincide: month-end finance with mid-month marketing, daytime branch systems with overnight batch.
4. **Set the enterprise standard.** The data-platform team owns a pooling policy: no pool may hold databases whose combined concurrent peak exceeds pool capacity at the target p99; databases tagged `deadline-bound` need a named exception approved by the risk owner; savings are reported net of month-end headroom.
5. **Fund it properly.** FinOps reports two numbers per pool: monthly saving and the cost of protecting its worst day. A pool whose worst-day cost exceeds its saving is dissolved.
6. **Govern and measure.** The cloud cost forum (FinOps, data platform, operational risk) reviews pools quarterly. Success: settlement p99 at month-end within target, zero deadline breaches, and net saving after headroom. Roll out in phases: finance pools first, then other business lines, each with one rehearsed month-end before sign-off.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| One pool, sized for averages | Largest headline saving | Fails on the one day that matters |
| Scheduled scale-up for month-end | Keeps most of the saving | Automation to run and rehearse; scaling risk at a busy time |
| Per-database minimum vCores | Guaranteed share for critical databases | Shrinks the shared headroom and the saving |
| Separate pools by peak calendar | Real statistical sharing | Analysis effort; more pools to watch |
| Single databases for deadline systems | Isolation, simplest to reason about | Highest cost for those databases |

**Where this stops working:** if nearly all the databases follow the same calendar, pooling saves little once it's sized for the shared peak; then consolidate the workloads themselves (fewer, larger databases) or use reserved single databases instead of a pool.

**Edge cases and exceptions:**

- **Per-database maximum below the peak.** A database capped by its per-database maximum can queue even while the pool has spare vCores. Check the cap on every deadline-bound database.
- **Storage and log, not just CPU.** Month-end loads can hit the pool's log rate or storage limits before CPU. Include log rate in the correlation analysis.
- **Moving databases during close.** Moving a database in or out of a pool drops connections for a few seconds at the end of the operation. Never rebalance during the close window.

#### Follow-up question and quick answer

> **Follow-up:** FinOps says scaling up for month-end wastes money for two days. How do you answer?
>
> **Quick answer:** Price it. Two or three days of extra vCores is a small fraction of the monthly saving, and the alternative is a regulatory breach. Report the saving net of that headroom, so the pool is judged on its real cost.

> 🔗 **Go deeper:** [Q384. One merchant drop slows 300 stores in a pool](#perf-m08/h-q384-one-merchant-drop-slows-300-stores-in-a-pool) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q435. A cheaper region adds 1.8 seconds to chatty checkout

> **Scenario.** A retail group plans to move all its brands to a region where its compute costs 30% less but which is 90 ms of round trip farther from most customers and from its payment provider. A pilot shows checkout makes 20 sequential calls across that distance, so p99 rises by 1.8 seconds and conversion drops 3%. The CFO argues that the VMs are identical and the saving is certain. How do you build the real business case, and what would have to change for the move to pay?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group wants to move its online shops to a cheaper data centre that is farther away. Checkout talks back and forth across that distance 20 times in a row, so paying takes almost two seconds longer, and 3 in every 100 shoppers who would have bought now give up. The saving on servers is real, but so is the lost revenue, and only one of them shows up on the cloud bill.

**The everyday analogy:** a restaurant moves its kitchen to a cheaper unit across the road. Rent falls by a third, but every dish now needs the waiter to cross the road for each component: the starter, the sauce, the side, the garnish. A meal that needed 20 trips now takes far longer, and some diners leave before dessert is ordered. Where the analogy breaks: a restaurant can't fix the road, but software can stop making 20 separate trips, by moving the chatty parts together and crossing the distance only once or twice.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** calling the saving "certain" because the VMs are identical, when the cost of distance lands in revenue, not in the cloud bill.

Latency from distance multiplies by the number of sequential round trips, not by the number of servers:

- 20 sequential calls × 90 ms = **1.8 s**, exactly the pilot's p99 rise. Parallel calls would cost one 90 ms, not twenty.
- Identical VMs don't change physics. Learn publishes typical round-trip times between Azure regions and states that Azure doesn't offer an SLA on them.

The real business case compares two numbers on the same scale:

- **Saving** = 30% × compute spend for the moved workloads (not storage, licences, support or the migration itself).
- **Loss** = 3% of checkout conversions × online revenue × contribution margin.

The move breaks even when 0.30 × *C* = 0.03 × *m* × *R*, so compute must be at least 0.1 × *m* of online revenue (*C* compute, *R* revenue, *m* margin). With an illustrative 25% contribution margin, compute spend would have to exceed **2.5% of online revenue** before the move even pays back, ignoring migration cost and inter-region data transfer. Check your own ratio; for most retailers the compute line is a much smaller share of revenue, which means the move as piloted destroys value.

**How to prove it:** take the pilot's traces and count cross-region spans per checkout; confirm conversion loss with an A/B test that injects latency into a small share of traffic in the current region, so the price of 1.8 s is measured without moving anything.

**2. Production architectural fix**

1. **Re-scope the move by latency class.** Classify every workload: *interactive* (customer waits), *partner-bound* (payment provider, fraud vendor), *near-real-time* and *batch*. Batch, analytics, dev and test, data processing and back-office tools can go to the cheaper region now; they carry most of the saving with none of the conversion risk.
2. **If checkout must move, move it whole.** The 20 calls are cheap when the caller, the services and the data sit in the same region. Then the distance applies only to the user's request and the payment call. Illustrative: 3 sequential crossings × 90 ms = 270 ms instead of 1.8 s.
3. **Cut sequential calls anyway.** Aggregate in a backend-for-frontend, run independent calls in parallel, cache reference data (prices, tax rules) inside the region, and reuse warm connections to the payment provider.
4. **Keep the user edge close.** Front Door terminates TLS at a nearby point of presence (DNS steers each user to it) and can reuse connections to the origin, which removes handshake round trips, though not the origin distance.
5. **Write the placement standard.** "Interactive journeys must have p99 within budget measured from the main customer markets; partner-bound calls must stay within an agreed round-trip budget of each critical partner." The architecture review board applies it to every region proposal.
6. **Decide and measure.** The investment committee (CFO, chief digital officer, enterprise architect) approves on the full case: saving, conversion loss, migration cost, transfer charges. Success metrics: cost per order and conversion rate, tracked for a quarter after each phase.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Move everything as piloted | Full 30% compute saving | 1.8 s p99, 3% conversion loss |
| Move batch and back office only | Most low-risk saving | Two regions to run; smaller headline |
| Move checkout whole, with its data | Saving with about 270 ms added (illustrative) | Data migration, partner latency still higher |
| Refactor checkout to fewer calls first | Faster in any region | Engineering time before any saving |

**Where this stops working:** if compute really is a large share of revenue (thin-margin, compute-heavy businesses), or if most customers are actually nearer the cheap region, the full move can pay; run the break-even with your own numbers before rejecting it.

**Edge cases and exceptions:**

- **Data residency.** Some brands' customer data may have to stay in a jurisdiction. Moving compute but not data reintroduces exactly the cross-region chatter you removed.
- **Payment provider in one place.** If the provider's endpoint is fixed near the old region, every authorisation crosses the distance. Ask whether the provider has a closer endpoint before deciding.
- **Failover makes it worse.** If the cheap region is also the disaster-recovery target, a failover sends all customers through the slower path on the worst day; measure checkout p99 in a failover drill.

#### Follow-up question and quick answer

> **Follow-up:** The CFO says 3% conversion is noise. How do you settle it?
>
> **Quick answer:** Run a controlled latency-injection test in the current region: add 1.8 s to a random small share of checkouts for two weeks and compare conversion with the control group. If the drop holds, it's not noise, and the business case must carry it.

> 🔗 **Go deeper:** [Q135. Eleven sequential mainframe calls per authorisation](#perf-m03/h-q135-eleven-sequential-mainframe-calls-per-authorisation) · [Q190. Testing the latency-costs-conversion claim](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim) · [Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline)

### Q436. Cost per request falls while cost per user rises

> **Scenario.** A social media group's FinOps dashboard celebrates a 30% fall in cost per API request after a client update. The update split one feed call into four smaller calls, so requests per user tripled, cost per daily active user rose 20%, and feed load time on mobile rose by 400 ms. Every team's own metrics improved. Why did the headline unit cost mislead, and which unit metrics should the group use to judge cost and performance together?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the dashboard says each request to the servers got cheaper, so it looks like a win. But the app now makes three times as many requests for each person, so serving each person costs more, and their feed takes longer to appear. The metric measured the size of the slices, not how much cake each person eats.

**The everyday analogy:** a delivery firm proudly reports that the cost per parcel fell by 30%. It did, because the warehouse now splits every order into four separate parcels. Each parcel is smaller and cheaper, but each customer gets four deliveries, four doorbells and four waits. Where the analogy breaks: parcels can arrive in parallel at no extra wait, while on a mobile network the app's four calls often depend on each other, so the waits add up.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** using a unit whose denominator the change itself inflated. Splitting one call into four makes every request smaller, so cost per request falls even when nothing got more efficient.

The scenario's numbers fit together once you notice that the dashboard prices only the API tier:

- API-tier cost per user = requests per user × cost per request = 3 × 0.7 = **2.1 times** what it was.
- Total cost per daily active user rose 20%. If the API tier is a share *s* of per-user cost, then 1 + 1.1 × *s* = 1.2, so *s* is about **18%**. The API tier more than doubled; the rest of the stack stayed flat.
- Why each request got cheaper but the total grew: every request carries fixed overhead (gateway, TLS, authentication, logging, tracing, connection handling) on top of its useful work. Four requests pay that overhead four times.
- Latency: if three of the new calls wait on an earlier one, each adds a mobile round trip. At about 130 ms per round trip (illustrative), 3 × 130 ms is about **400 ms**, the observed rise.

Every team's metric improved because each team's unit was local: the gateway handles cheaper requests, each microservice answers smaller queries faster. Nobody owned the journey.

**How to prove it:** from distributed traces, count requests and sequential depth per feed load before and after the release; join cost allocation (by tag) to daily active users to compute cost per user per service; and compare client-side feed-ready time by release version.

**2. Production architectural fix**

1. **Fix the feed now.** Put a backend-for-frontend in front of the four calls: the phone makes one request, and the server fans out in parallel inside the region, where a round trip costs about a millisecond rather than a mobile round trip.
2. **Set the unit-metric hierarchy as a group standard:**

| Level | Cost metric | Performance metric, always paired |
|---|---|---|
| Business | Cost per daily active user | Sessions per user, retention |
| Journey | Cost per 1,000 feed loads | Feed-ready time p75 and p95 on mobile |
| Shape | Requests and bytes per feed load | Sequential round trips per feed load |
| Component | Cost per request, per service | Service p99 (diagnostic only) |

3. **Rule for dashboards:** component metrics may never be reported as wins on their own. A change is good only if the journey cost and the journey latency don't get worse together.
4. **Gate releases on journey shape.** A client release that raises requests or sequential round trips per feed load beyond an agreed limit (illustrative: +10%) needs an architecture sign-off with the cost impact attached.
5. **Ownership and governance.** The FinOps lead owns cost definitions; the product owner for the feed owns the journey metrics; the platform team provides the per-journey cost allocation through tagging and trace joins. The monthly FinOps review looks at cost per user and cost per 1,000 feed loads first.
6. **Phase it.** Start with the three biggest journeys (feed, post, messaging), then roll the hierarchy out to the rest over two quarters. Success: cost per daily active user and feed p95 both tracked per release, with regressions caught before full rollout.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cost per request | Easy to compute | Gamed by splitting or merging calls |
| Cost per daily active user | Hard to game, business-aligned | Hides which journey drove the change |
| Cost per journey (feed load) | Points to the cause | Needs trace-to-cost joins and tagging discipline |
| Backend-for-frontend aggregation | One mobile round trip | Another service to own; risk of a "god" endpoint |

**Where this stops working:** if the split was made for caching (four small, highly cacheable calls instead of one personalised blob), the four-call design can be cheaper per user once edge cache hit rates rise; judge it by cost per daily active user and feed p95, not by request count.

**Edge cases and exceptions:**

- **Growth hides regressions.** If daily active users grow 30% in the same month, total cost rises anyway; only per-user and per-journey metrics show whether efficiency changed.
- **Cached requests aren't free.** A request served from the CDN still costs edge requests and bandwidth; count it in requests per feed load, even if origin cost is zero.
- **Old app versions.** Users on old clients keep the one-call shape for months. Compare by client version, or the mix will blur the result.

#### Follow-up question and quick answer

> **Follow-up:** Product says the four calls let the feed show the first posts sooner. How do you check?
>
> **Quick answer:** Measure time to first post visible and time to full feed separately on real devices. If the first post appears sooner and users scroll more, the extra cost may be worth it; decide with cost per engaged session, not with cost per request.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Template 3: unit-economics sheet](#ea-finops/h-template-3-unit-economics-sheet)

### Q437. Optimising overnight batch leaves the mainframe bill unchanged

> **Scenario.** A bank pays mainframe software charges based on the peak rolling four-hour average of its mainframe consumption each month. A modernisation team spent six months cutting the overnight batch, which uses 60% of total mainframe CPU, by a third. The monthly bill did not move. The peak four hours fall between 10:00 and 14:00, when online banking and branch traffic are highest. Why did the work save nothing, and where should the next optimisation effort go?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank's mainframe software bill is set by the busiest four hours of the month, not by the total work done. The team made the night-time batch jobs much cheaper to run, but the busiest four hours are at lunchtime, when customers bank online and in branches. Nothing changed in those four hours, so nothing changed on the bill.

**The everyday analogy:** a household's electricity tariff charges by the highest half-hour of demand in the month, not by total units used. The family spends months insulating the loft to cut the overnight heating, while the bill is set by Sunday lunch, when the oven, kettle, washing machine and shower all run at once. Where the analogy breaks: a family can shift the washing to the afternoon, but a bank can't move its customers' lunchtime logins; it can only make each login cheaper, or serve some of them somewhere else.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** optimising the biggest consumer of CPU, when the bill is driven by the busiest four-hour window, not by total CPU.

Under traditional sub-capacity pricing, mainframe software charges follow the monthly peak of the **rolling four-hour average** (R4HA) of consumption, measured in MSUs. Work outside the peak window doesn't move the bill. Illustrative numbers:

| Window | Before | After the batch work |
|---|---|---|
| 01:00 to 05:00, overnight batch | 700 MSU average | 470 MSU |
| 10:00 to 14:00, online peak | 1,000 MSU | 1,000 MSU |
| Bill set by | 1,000 | 1,000 |

Batch is 60% of total CPU and was cut by a third, so total CPU fell by 20%. But almost none of that batch runs between 10:00 and 14:00. The peak is set by online banking, branch transactions and whatever daytime batch, reports and cloud-channel calls land in the same window.

The work wasn't worthless: a shorter batch window lowers the risk of overrunning into the online day and frees capacity for growth. It just didn't touch the meter.

**How to prove it:** take the monthly sub-capacity report and the hourly MSU data, chart the R4HA across the month, and break the peak window down by workload (online transactions, daytime batch, system tasks, cloud-originated calls). Rank the contributors.

**2. Production architectural fix**

1. **Target the window, not the CPU.** Rank every candidate by "MSUs removed from the peak four hours × price per MSU", not by CPU seconds saved overall.
2. **Move daytime batch and reports out of 10:00 to 14:00.** Statement runs, MIS extracts and housekeeping that happen to run at midday are the cheapest win: same work, different hour.
3. **Serve read-only enquiries elsewhere.** Balance, transaction history and statement lookups can be served from a cloud read model fed by change data capture. Count the capture process itself, which runs on the mainframe, and make sure lag doesn't push reads back to the mainframe at the peak.
4. **Make each online transaction cheaper.** Remove chatty cloud-to-mainframe call chains (several calls per customer action), cache static reference data off-platform, and tune the heaviest transactions.
5. **Check specialty-engine eligibility.** Some work types can run on specialty processors that are not counted toward these software charges (check your contract and the vendor's documentation).
6. **Treat capping with care.** Defined capacity (soft capping) limits the R4HA by throttling when the four-hour average exceeds the limit, which caps the bill but slows online banking at the peak. Use it only with a tested service floor.
7. **Review the contract.** Consumption-based pricing bills total consumption, and under that model the batch work would have counted. Compare models with vendor management before the next renewal.
8. **Governance.** A mainframe FinOps forum (capacity planner, FinOps, vendor management, head of channels) owns the peak-window ranking; success is the monthly peak R4HA and the bill, not total CPU.

```text
MSU (illustrative)
1000 |            ######
 700 | ####       ######
 470 | ####       ######   <- batch cut here
     +------------------------
       01-05      10-14   hours
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Reschedule daytime batch | Quick peak reduction | Data arrives later for some users |
| Off-platform read model | Large peak cut for enquiries | Capture cost on the mainframe, lag, new platform |
| Cheaper online transactions | Lowers peak and growth | Engineering on legacy code |
| Soft capping | Caps the bill directly | Online latency at the peak |
| Consumption-based contract | Batch savings count | Different risk profile; negotiation |

**Where this stops working:** once the peak window is shaved to the level of other windows, a new peak appears elsewhere (month-end, payday, the overnight batch itself), and further work must target that window instead; and under consumption-based pricing the whole ranking changes to total MSUs.

**Edge cases and exceptions:**

- **The peak moves to month-end.** Shaving the daily lunchtime peak can expose a month-end or payday window as the new monthly peak. Recompute the R4HA for the whole month after each change.
- **Batch overruns into the day.** If an overnight batch overruns past 10:00 on a bad night, it lands on top of the online peak. Keep the batch improvements; they protect against exactly that.
- **Several partitions, one bill.** If several logical partitions are aggregated for billing, the combined peak matters, not each partition's own peak.

#### Follow-up question and quick answer

> **Follow-up:** Was the six months of batch work wasted?
>
> **Quick answer:** Not for resilience: a shorter batch window lowers overrun risk and frees capacity for growth. But it was mis-sold as a cost saving. The lesson is to name the billing driver before starting the work.

> 🔗 **Go deeper:** [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q438. Budget guardrail freezes scale-out on Black Friday

> **Scenario.** A retail group's FinOps team wired its cloud budget alerts to an automation that blocks further scale-out once monthly spend passes 110% of forecast. On Black Friday the forecast was passed by mid-morning, the automation capped capacity, and checkout p99 reached 9 s for three hours, losing revenue many times the month's overspend. The FinOps team says the guardrail worked as designed. What was wrong with the design, and how should cost controls treat peak-trading capacity?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** a cost-saving robot was told to stop adding servers once spending went over the forecast. On the busiest shopping day of the year, spending went up because customers were buying, the robot stopped adding servers, and checkout crawled for three hours. The robot saved a little money and lost a lot of sales.

**The everyday analogy:** a supermarket manager tells the till supervisor: "If wages pass 110% of the weekly forecast, close tills." On Christmas Eve the shop fills, extra staff are called in, the wage line crosses 110% by mid-morning, and the supervisor closes half the tills while queues reach the car park. Where the analogy breaks: a supervisor would look up and see the queue; the automation only saw a spending number, which was also hours old.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating spend as the thing to control, when on a peak day spend is a consequence of revenue. A guardrail that caps the revenue path fails closed on the day the business makes its money.

Four design faults:

1. **Wrong signal.** Absolute spend rises with demand. The right question is whether spend per order rose, or whether spend rose with no matching demand.
2. **Wrong forecast.** A monthly forecast that doesn't include the planned Black Friday uplift is guaranteed to be passed on the day.
3. **Stale and coarse data.** Learn states that cost data is typically available within 8 to 24 hours and that budgets are evaluated every 24 hours. Budgets also don't stop resources by themselves; this action was custom automation. So the control acted on old data with day-sized steps, then held the cap during the hours that mattered.
4. **Wrong target.** It capped the checkout path rather than discretionary spend.

The unit economics show the cost of the guardrail. If infrastructure costs about 1% of order value and contribution margin is about 20% (both illustrative), every extra unit of peak spend that serves orders returns about 20 units of margin. Capping it to save the overspend was a twenty-to-one loss before counting lost customers.

**How to prove it:** overlay the automation's action time, capacity (replicas, nodes), checkout p99 and orders a minute. Orders a minute should flatten at the cap while sessions keep rising.

**2. Production architectural fix**

1. **Today: remove the automation's power over revenue-path capacity.** Convert it to an alert routed to a person.
2. **Classify workloads into cost-control tiers:**

| Tier | Examples | Automatic action allowed |
|---|---|---|
| Revenue path | Checkout, payment, search, product pages | None; alert humans only |
| Supporting production | Recommendations, analytics feeds | Degrade by feature flag, human approval |
| Non-production and batch | Dev, test, reports, training jobs | Shut down or cap automatically |

3. **Watch unit cost and anomalies, not totals.** Alert when cost per order rises above a band, or when spend rises without matching orders, sessions or other demand signals. That catches the real waste (a runaway job, a leak) without punishing demand.
4. **Plan the peak budget.** The forecast for peak trading includes the uplift from the capacity plan. FinOps and the e-commerce lead pre-approve a peak envelope for the event weeks.
5. **Use engineering limits for engineering risk.** Hard ceilings (maximum replicas, node pool limits, quotas) come from the capacity plan and load tests, are raised before the event, and exist to stop runaway loops, not to enforce a budget.
6. **Governance and measurement.** The cloud cost policy is approved jointly by the CFO's delegate and the head of digital; any automation that can reduce production capacity needs that forum's approval and an on-call owner. Success: zero revenue-path throttling events caused by cost controls, cost per order within band during peak, and peak overspend explained by demand.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Spend-based cap on production | Hard ceiling on the bill | Fails closed at the peak; lost revenue |
| Unit-cost and anomaly alerts | Catches waste, spares demand | Needs order and demand data joined to cost |
| Tiered automation | Saves money where it is safe | Tagging and classification discipline |
| Pre-approved peak envelope | No surprises for finance | Forecasting effort before each event |

**Where this stops working:** if the business has no reliable demand signal to pair with cost (no order or session data in near-real time), unit-cost alerts can't be built and you fall back to human review of spend during events; and a genuine runaway on the revenue path (a retry storm scaling out) still needs an engineering ceiling.

**Edge cases and exceptions:**

- **Bots inflate demand.** Scraper traffic during a sale raises spend and sessions together, so cost per session looks normal. Use cost per order, which bots don't create, alongside bot-mitigation metrics.
- **Reservations and commitments.** Amortised commitments make spend look flat while on-demand burst costs spike. Evaluate the peak envelope against on-demand spend, not the total.
- **Delayed data on day one.** With cost data up to a day late, nothing in Cost Management can steer a three-hour event. Use near-real-time capacity metrics as the proxy during the event and reconcile costs afterwards.

#### Follow-up question and quick answer

> **Follow-up:** FinOps asks what stops a bug from scaling checkout to 10,000 pods if there is no cost cap.
>
> **Quick answer:** An engineering ceiling set from the capacity plan (maximum replicas and node pool limits), an anomaly alert on pods per order, and an on-call owner who can intervene. That stops runaways without capping genuine demand.

> 🔗 **Go deeper:** [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts) · [Q161. Peak compute that regions could not supply](#perf-m04/h-q161-peak-compute-that-regions-could-not-supply)

> **Mini-challenge:** *(Enterprise Architect)* A bank's mainframe software bill follows the monthly peak rolling four-hour average (R4HA). The peak is 10:00 to 14:00 at 1,000 MSU; the next-busiest four hours, 15:00 to 19:00, average 900 MSU (illustrative). The board can fund one proposal. A moves the overnight batch, 40% of all mainframe CPU, to Azure. B serves 60% of daytime balance enquiries, worth 250 MSU in the peak window, from a cloud read model fed by change data capture. Which do you fund, and what saving do you promise?

<details><summary>Answer</summary>

Fund B, and promise 7 to 10%, not 15%. The twist hides in the second-busiest window.

A cuts the most CPU and saves nothing: the batch runs overnight, outside the window that sets the bill ([Q437](#perf-m09/h-q437-optimising-overnight-batch-leaves-the-mainframe-bill-unchanged)).

B removes 0.6 × 250 = 150 MSU from the peak window, leaving 850. But the bill follows the month's peak wherever it falls, so 15:00 to 19:00 at 900 MSU becomes the new peak: (1,000 − 900) ÷ 1,000 = 10%. Count the capture process too. It runs on the mainframe, and copies always move cost to the write side ([Q420](#perf-m09/h-q420-local-copies-of-customer-data-flood-120-services)). If it adds 30 MSU (illustrative) through the day, the new peak is 930: a 7% cut.

Then go after the next window: move its reports and extracts overnight. Report success as the monthly peak R4HA, not CPU saved, and check the contract's tiers before turning MSU into money.

</details>

## Correctness traps under load: consistency, ordering and duplicates (Q439–Q446)

### Q439. Idempotency keys lost in a cache failover

> **Scenario.** A payment API stores idempotency keys in Redis with a 24-hour expiry, which keeps the duplicate check under 1 ms. During a cache failover at peak, recent keys were lost, and client retries created 3,100 duplicate payments in four minutes. The team had argued that idempotency was in place, so retries were safe. Why was that wrong, and what does it cost in latency and throughput to keep the keys where they cannot be lost?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the payment system remembers each payment's unique reference so that, if a customer's app sends the same payment twice, it charges only once. It kept that memory in a fast store that can forget its most recent entries when it switches to a backup. It forgot during the busiest minutes, the apps retried, and 3,100 people were charged twice.

**The everyday analogy:** a cloakroom attendant notes each ticket on a whiteboard, and a helper copies it into a notebook every few seconds. The board falls over and the notebook, missing the last few numbers, takes over. Guests who come back asking "did you take my coat?" get a second ticket for the same coat. Where the analogy breaks: the guests come back precisely because the board fell over, since the failover caused the timeouts that triggered the retries; the risk and the retries arrive together.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "idempotency is in place" is only as true as the durability of the key store. A guarantee kept in a cache is a cache-grade guarantee.

Three faults combined:

1. **Asynchronous replication.** In Azure Cache for Redis, Learn describes the primary acknowledging a write and forwarding it to the replica asynchronously; the Enterprise tiers also replicate partitions asynchronously. A failover promotes a replica that may lack the last writes. The lost keys are the newest ones: exactly the payments clients are about to retry.
2. **Correlated retries.** The failover itself caused timeouts, so clients retried within seconds, inside the window where keys were missing. 3,100 duplicates in 240 seconds is about **13 a second**.
3. **Dual write.** The key lived in Redis while the payment lived in the database. Even without failover, a crash between "payment committed" and "key written" leaves a payment with no key.

**How to prove it:** join duplicate payments to the failover timeline from the Activity log; every duplicate pair should straddle the failover, with the first attempt in the seconds before it.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Payment API
  participant R as Redis primary
  participant P as Promoted replica
  participant D as Database
  C->>A: Pay, key K
  A->>R: Key K absent, write K
  A->>D: Insert payment
  R-->>P: K not yet copied
  Note over R,P: Failover, K lost
  C->>A: Timeout, retry key K
  A->>P: Key K absent
  A->>D: Second payment
```

**2. Production architectural fix**

1. **Now: deduplicate.** Match pairs by customer, amount, merchant and key, and reverse the second payment.
2. **Make the database the authority.** Store the key in the payments database, in the same transaction as the payment, with a unique constraint on (`client_id`, `idempotency_key`). Insert the key row first: a unique violation means "seen before", so return the stored outcome.

```sql
-- shape only - check the current docs
BEGIN TRANSACTION;
INSERT INTO dbo.IdempotencyKey (ClientId, IdemKey, RequestHash, Status)
VALUES (@client, @key, @hash, 'InProgress');   -- duplicate key = error 2627
INSERT INTO dbo.Payment (...) VALUES (...);
UPDATE dbo.IdempotencyKey SET Status = 'Done', Response = @resp
WHERE ClientId = @client AND IdemKey = @key;
COMMIT;
```

3. **Handle the in-flight case.** A retry that finds `InProgress` gets a "still processing" response and polls; it never starts a second payment. Store a hash of the request so a reused key with a different amount is rejected.
4. **Keep Redis, demoted.** Cache completed responses in Redis for the fast path. A cache miss falls through to the database check, so losing Redis costs latency, never correctness.
5. **Carry the key downstream.** Pass the same key to the card scheme or payment provider call, so a crash between commit and response can't double-charge there either.
6. **Guardrail.** A failover drill under peak load in pre-production, with a test that counts duplicates (target zero), and a reconciliation job that flags payments with the same key fields within 24 hours.

**What it costs.** Latency: one extra indexed insert and update inside a transaction that already commits, so no extra commit round trip; illustratively 1 to 3 ms on top of under 1 ms. Throughput: one more row and index entry per payment, illustratively 10% to 20% more log bytes; keys are random, so no new hot page. On Cosmos DB, an item whose `id` is the key, created in the same transactional batch as the payment (both items need the same partition key), does the same job, and Learn guarantees writes under 10 ms at p99 within a region. Set that against 3,100 refunds, complaints and a regulatory report.

**3. Key trade-offs**

| Option | Latency | Correctness |
|---|---|---|
| Redis only | Under 1 ms | Lost on failover; dual write |
| Redis with persistence | Under 1 ms | Snapshot gaps still lose recent keys |
| Database, same transaction | About 1 to 3 ms extra (illustrative) | Survives failover; atomic with payment |
| Database plus Redis response cache | Under 1 ms on hits | Correct; cache is optional |

**Where this stops working:** when the payment spans systems that can't share one transaction (a ledger in one database, the card network outside), the key protects your write but not the external call; then you need the downstream key, an outbox for the call, and reconciliation against the provider's records.

**Edge cases and exceptions:**

- **Expiry shorter than the retry window.** A client that retries after 25 hours with the same key creates a new payment. Keep keys longer than the longest documented client retry window, and reject keys older than it explicitly.
- **Geo-replicated databases.** With asynchronous geo-replication, a regional failover can lose the last seconds of keys and payments together. They stay consistent with each other, but the client may see "unknown" and must query status before retrying.
- **Partial key reuse.** Two different purchases sent with the same key by a buggy client. The request hash catches it; return a clear error, not the first payment's result.

#### Follow-up question and quick answer

> **Follow-up:** Why not make Redis wait for the replica before acknowledging?
>
> **Quick answer:** Waiting for a replica narrows the window but doesn't make the key atomic with the payment, so the dual-write gap remains. Put the key in the same transaction as the payment and use Redis only to speed up repeats.

> 🔗 **Go deeper:** [Idempotency keys: making "pay" safe to retry](#fin-payments/h-idempotency-keys-making-pay-safe-to-retry) · [Q29. Design idempotency keys for a payments API that must handle concurrent duplicates.](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates)

### Q440. Asynchronous stock decrement oversells a flash sale

> **Scenario.** To cut checkout latency, a marketplace moved its stock decrement onto a queue processed after the order is confirmed. Checkout p99 fell from 600 ms to 90 ms. During the next flash sale, the queue fell 40 seconds behind, and 3% of orders were for stock that no longer existed, each needing a refund and an apology. The team wants to keep the speed and add more queue consumers. Why will that not fix it, and where would you put the check instead?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** to make checkout faster, the shop confirmed orders first and subtracted the stock later. During a flash sale, "later" became 40 seconds, and in those seconds the shop kept selling items it had already run out of. Adding more workers to subtract faster shortens the gap but never closes it, because the promise is made before the check.

**The everyday analogy:** a concert box office that sells tickets from a printed seat map and lets a clerk in the back office cross seats off later. On a normal night the clerk keeps up. On release night the clerk falls behind, and the front desk sells the same seats twice. Hiring more clerks helps them catch up, but the front desk is still selling from an out-of-date map. Where the analogy breaks: with one hot item, extra clerks don't even help much, because they all queue to cross off the same seat on the same map.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating an ordering problem as a throughput problem. The decrement moved after the promise, so the queue can only discover an oversell, never prevent it.

Why more consumers won't fix it:

1. **Any lag above zero oversells at the sell-out moment.** Orders accepted during the lag, after the real stock hits zero, are oversold. More consumers shrink the lag on a quiet day; at a flash-sale peak, arrivals outrun them again.
2. **The hot item is a single row.** Every decrement for one product updates the same stock record. Consumers queue on that row's lock, so ten consumers aren't ten times faster for one product.
3. **Little's law sizes the damage.** Unprocessed decrements = arrival rate × lag. At an illustrative 600 orders a second, a 40-second lag means about **24,000 orders** were confirmed without their stock being taken. If stock runs out in the middle of that window, everything after it is oversold: here, 3% of the sale's orders.

The 510 ms saved didn't all come from the decrement. A conditional single-row update takes a few milliseconds; most of the old 600 ms was other synchronous work that moved to the queue along with it.

**How to prove it:** for oversold orders, compare order confirmation time with the time the decrement was processed; every oversold order should be confirmed after the true sell-out and before its decrement ran.

**2. Production architectural fix**

1. **Put the check back in the synchronous path, and keep it tiny.** Reserve stock with an atomic conditional update before confirming the order. Everything else (payment capture where allowed, email, warehouse and ERP sync, analytics) stays on the queue.

```sql
-- shape only - check the current docs
UPDATE dbo.StockBucket
SET Available = Available - @qty
OUTPUT inserted.Available
WHERE Sku = @sku AND BucketId = @bucket AND Available >= @qty;
-- 0 rows: try another bucket; all empty means sold out
```

2. **Split hot stock into buckets.** Divide a flash-sale item's stock across K rows (illustrative: 16 buckets of 625 for 10,000 units) and route each order to a bucket by hash. Contention per row falls by K; a reservation that finds its bucket empty tries the others.
3. **Reject fast when sold out.** Keep a "sold out" flag in the cache, set by the reservation that empties the last bucket. Later shoppers get an instant answer without touching the database. The flag is a hint; the database reservation is the truth.
4. **Release unpaid reservations.** A reservation carries an expiry; a timer returns unpaid stock to its bucket, so abandoned baskets don't strand sale stock.
5. **Expected latency.** Illustratively, 90 ms plus about 5 to 15 ms for the reservation, far from the old 600 ms.
6. **Guardrail.** A flash-sale load test asserting zero oversells at sell-out, and an alert on the gap between confirmed orders and reserved units.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Async decrement, more consumers | Fastest checkout | Oversells at every sell-out |
| Sync reservation, one row | Correct, simple | Hot-row contention at peak |
| Sync reservation, bucketed | Correct at high rates | "Sold out" while one bucket still has stock, until the retry |
| Cache counter as the only check | Very fast | Same durability risk as any cache (see Q439) |

**Where this stops working:** for an extremely hot item (one limited release, hundreds of thousands of contenders), even bucketed reservations face a thundering herd; put an admission queue or lottery in front, so only as many shoppers reach the reservation step as there is stock.

**Edge cases and exceptions:**

- **Multi-item baskets.** Reserving three items across three products can partly succeed. Reserve in a fixed order and release all on any failure, or the basket strands stock.
- **Stock in a slow system of record.** If the ERP owns stock and can't take sale-rate updates, pre-allocate a sale quantity into the fast reservation store before the sale and reconcile afterwards.
- **Returns and cancellations during the sale.** Returned units should go back to a bucket immediately, or the item shows "sold out" while stock sits on the shelf.

#### Follow-up question and quick answer

> **Follow-up:** Can we keep the async design and just oversell by a small margin, then cancel?
>
> **Quick answer:** Only as a deliberate business choice with consent, like airline overbooking: a known, capped oversell rate, a compensation policy and clear customer messaging. As an accident at 3%, it is a correctness bug with a refund bill.

> 🔗 **Go deeper:** [Deep dive 3: the inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim) · [Q22. Sneaker drop outruns a single stock row](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)

### Q441. Like counts go backwards between refreshes

> **Scenario.** A social app shards its like counters and serves reads from any of three replicas to cope with 2 million likes a second. Users now see a post's like count drop between refreshes and then rise again, and the complaints have reached the press. The product lead wants strongly consistent reads, which would roughly quadruple the database cost. What makes the count go backwards, and is there a cheaper guarantee that stops it without paying for strong consistency?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app keeps several copies of each post's like count, and each refresh may read a different copy. Some copies are a fraction of a second behind, so a refresh can show a smaller number than the one before. Nobody needs the exact number; they just need it never to go backwards.

**The everyday analogy:** three scoreboards around a cricket ground, each updated by a different scorer with a slightly different delay. Glance at the fast one, then the slow one, and the score seems to fall by a few runs. Nobody needs every board perfectly in step; they need each spectator to keep watching boards that are at least as up to date as the last one they saw. Where the analogy breaks: a spectator can choose a board, but an app's requests are spread across replicas by a load balancer, so the "keep watching the same board" rule has to be built in.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating "the count went backwards" as a freshness problem that needs the strongest guarantee, when it is an ordering problem that needs only **monotonic reads**: never show a user something older than what they have already seen.

Two mechanisms produce the drop:

1. **Replicas lag by different amounts.** Say a hot post gets 20,000 likes a second (illustrative), replica A lags 50 ms and replica B lags 300 ms. B is behind A by 20,000 × 0.25 s = **5,000 likes**. A refresh served by A, then by B, shows the count fall by 5,000, then rise again.
2. **Sharded counters summed across replicas.** The post's count is the sum of several shards. If the read gathers shards from different replicas at different lags, the sum can dip even when each shard only grows.

Strong consistency would fix both, at a price. In Cosmos DB terms, Learn states strong (and bounded staleness) reads use two replicas and cost twice the RUs of session reads; strong consistency can't be used with multiple write regions; and across regions its write latency is two round trips between the farthest regions plus 10 ms at p99. With a count changing 20,000 times a second, a perfectly fresh number is stale before it reaches the screen anyway.

**How to prove it:** log, per read, the replica served and the counter version returned; for users who complain, show successive reads hitting replicas with different versions. Track replica lag per replica.

**2. Production architectural fix**

1. **Give each user monotonic reads with a version token.** Each read returns the counter's version (or a log sequence number). The client sends back the highest version it has seen; the server reads from a replica at least that fresh, or retries another replica. Cosmos DB's session token works this way: Learn describes it as a minimum version barrier, and session reads stay on single replicas at the same RU cost as weaker levels.
2. **Read all shards of one post from the same replica**, or keep a single aggregated count document updated by a background aggregator every second (illustrative). One document read gives a consistent snapshot of the sum.
3. **Clamp on the client.** Display the maximum of the last shown count and the new value for a post within a session. It costs nothing and hides the residual dips from cache layers.
4. **Show approximate counts on hot posts.** "1.2M likes" absorbs a few thousand likes of difference. Exact counts only for small numbers.
5. **Guardrail.** A synthetic test that reads a hot post repeatedly through the load balancer and fails if any read returns a lower version than the previous one; an alert on replica lag spread.

**3. Key trade-offs**

| Option | Cost | What it guarantees |
|---|---|---|
| Strong consistency | About 2 times read RUs in Cosmos DB; single write region; cross-region write latency | Latest committed value |
| Session or version token | Same read cost as eventual; a token per client | Never older than what you've seen |
| Single aggregated document | Aggregator job; about 1 s freshness (illustrative) | Consistent sum, monotonic if versioned |
| Client clamp | Free | Display never goes backwards in a session |

**Where this stops working:** a version token is per user, so two people comparing phones can still see different counts, and a user who switches device loses their token; if counts carry money (creator payouts, ad billing), count from the authoritative event log, not from display counters.

**Edge cases and exceptions:**

- **Unlikes.** A count can legitimately fall when people unlike. The clamp would hide genuine drops; clamp within a short session only, and accept occasional real decreases.
- **New client, no token.** Learn notes that a client with no session token reads with eventual-level behaviour until it writes. Seed the token from the server-side render or the first response.
- **Region failover.** After failover to a region whose replicas are behind, every user's token is ahead of every replica; serve the best available and let the clamp hide the gap, rather than blocking reads.

#### Follow-up question and quick answer

> **Follow-up:** Why not pin each user to one replica with sticky routing?
>
> **Quick answer:** It works until that replica fails or is rebalanced, and then the user lands on a lagging one and sees the drop. A version token survives replica changes because it carries the freshness requirement with the request.

> 🔗 **Go deeper:** [Causal and session consistency](#sd-consistency/h-causal-and-session-consistency) · [4. Carrying the session token](#db-cosmos-modeling/h-4-carrying-the-session-token) · [Q447. One million likes a second that need not be writes](#perf-m09/h-q447-one-million-likes-a-second-that-need-not-be-writes)

### Q442. Last-writer-wins by timestamp loses limit changes

> **Scenario.** A bank runs its card-limit service active-active in two regions and resolves conflicting updates by keeping the write with the latest timestamp. During a payday peak, a customer's lowered limit was overwritten by an older change from the other region, and spending above the new limit was approved. The two regions' clocks were 40 ms apart. The team proposes tighter clock synchronisation. Why is that not enough, and what does a safe design cost in write latency?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** either of two data centres can change a card's spending limit, and disagreements are settled by "latest timestamp wins". The clocks disagreed by 40 ms, so an older change looked newer and wiped out the customer's lower limit. Better clocks shrink the problem but can't say which of two near-simultaneous changes should win.

**The everyday analogy:** two branch offices stamp letters with their own wall clocks and post them to head office, which obeys whichever has the later stamp. Branch B's clock runs fast, so an older instruction from B beats a newer one from A. Where the analogy breaks: fixing B's clock helps, but at payday volumes instructions arrive milliseconds apart, and no clock can say which one the customer meant to be final.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating conflict resolution as a clock problem, when it is an ordering and authority problem. Last-writer-wins (LWW) picks a winner by timestamp, not by cause and effect.

How 40 ms lost the change, step by step (times illustrative):

- At true time 0, region B raises the limit (an old request). B's clock runs 40 ms fast, so it stamps **+40 ms**.
- At true time 20 ms, region A lowers the limit at the customer's request. A's clock is correct: it stamps **+20 ms**.
- Replication brings both writes together. LWW keeps +40 ms: the **older** raise wins.

Any write made up to 40 ms earlier in the fast region beats a later write in the slow one. Tighter sync shrinks the window but never to zero, and two deeper problems remain:

1. **Concurrent writes have no true order.** If both regions accept a change within the replication delay, neither saw the other. Even with perfect clocks, "latest" is arbitrary for writes that didn't see each other.
2. **LWW silently discards.** The losing write is dropped with no error, so nobody knows a risk control vanished.

Cosmos DB's multi-region-write LWW policy works the same way: by default it keeps the highest system timestamp `_ts`, and only the API for NoSQL allows a custom numeric resolution path or a merge stored procedure.

```mermaid
sequenceDiagram
  participant B as Region B, clock +40 ms
  participant A as Region A, clock correct
  participant M as Merge
  B->>M: Raise limit, stamped +40
  A->>M: Lower limit, stamped +20
  Note over M: Highest stamp wins
  M-->>A: Raise kept, lowering lost
```

**How to prove it:** pull both writes with their timestamps, accepting region and arrival time at the other region; a later real-time write carrying the lower timestamp is the signature.

**2. Production architectural fix**

1. **Now: re-apply lost lowerings.** Find limit decreases that lost to earlier increases in the payday window, restore them and review approvals above them.
2. **Give each card one home region for limit writes.** Route every limit change to the card's home region (by card hash); the other region forwards it. One writer per key means no conflicts to resolve. Reads stay local everywhere.
3. **Use versions, not clocks, inside the home.** Each change is a conditional write on the current version (an ETag or row version). A stale change fails and is re-evaluated, never silently applied.
4. **Merge by business rule for anything still concurrent.** For limits, "most restrictive wins" for risk-reducing changes: a lowering or a freeze always beats a raise, whatever the timestamps. That is a merge rule a custom conflict resolver can encode.
5. **Home failover.** On a regional outage, move homes to the surviving region with a fenced hand-over, so the old home can't accept writes after it is fenced.
6. **Guardrail.** A conflict-rate metric on every multi-writer store, an alert on any discarded risk-reducing write, and a chaos test that skews one region's clock by 100 ms (illustrative) and asserts no lowering is lost.

**What it costs in write latency:**

| Design | Extra write latency | Notes |
|---|---|---|
| Active-active LWW | None | Loses writes silently |
| Home region per card | 0 for home users; one cross-region round trip for others, about 20 to 80 ms (illustrative) | Reads stay local |
| Strong consistency across regions (Cosmos DB) | 2 × round trip between farthest regions + 10 ms at p99 (per Learn) | Single write region only |
| "Most restrictive wins" merge | None | Only for risk-reducing changes |

Limit changes are rare compared with authorisations, so even 80 ms on a limit write is invisible; the authorisation path only reads the limit locally.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Tighter clock sync | Smaller window | Never zero; concurrency unsolved |
| Home region per card | No conflicts, simple reasoning | Cross-region latency for remote writes; home failover design |
| Synchronous cross-region commit | Strongest ordering | Write latency on every change; availability during partitions |
| Semantic merge rule | Zero latency | Only valid where the business rule is unambiguous |

**Where this stops working:** a single home per card breaks down if limit changes must succeed during a partition from both sides (for example, a regulator-mandated freeze that can't wait); then both regions accept writes, and the safe merge rule ("freeze and lower win") carries the correctness, so it must be explicit and tested.

**Edge cases and exceptions:**

- **Hybrid logical clocks.** They fix causality between writes that saw each other, but still order truly concurrent writes arbitrarily. Use them for audit ordering, not for risk decisions.
- **Two raises in a row.** "Most restrictive wins" handles a lowering against a raise, but two concurrent raises need the home-region rule or a version check, or the smaller raise can win by accident.
- **Authorisation reading a stale limit.** Even with correct writes, a local read may lag the home write for a few hundred milliseconds. For lowerings and freezes, push an invalidation to authorisation caches, not just replication.

#### Follow-up question and quick answer

> **Follow-up:** Why not just use Cosmos DB strong consistency across both regions?
>
> **Quick answer:** It rules out multiple write regions, so it is effectively a home-region design for every write, and it adds two cross-region round trips plus 10 ms at p99 to each one. A per-card home region gives the same single-writer safety, only charging the round trip to writes from the other region.

> 🔗 **Go deeper:** [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) · [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree)

### Q443. Dropping ETag checks to cure chat membership conflicts

> **Scenario.** A messaging app stores each group chat's member list as one document and checks its ETag on every update. When a live event drew 5,000 joins a minute into one chat, 60% of updates failed with conflicts, retries piled up and join p99 reached 8 s. An engineer proposes removing the ETag check so the last write wins. What would break, and how would you remodel the data so joins scale without losing members?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every time someone joins a busy group chat, the app rewrites one shared list of members, and it refuses to save if someone else saved first. At a live event the list is being rewritten so often that most saves bounce and people wait 8 seconds to get in. Switching the check off would make joining fast again, but members would silently vanish from the list.

**The everyday analogy:** picture a school reunion where everyone must add their name to the single clipboard at the gate. The rule is that you may only hand back the clipboard if nobody else signed while you were writing; otherwise you queue again for the newest copy. Dropping the rule means people sign photocopies and whoever pins theirs last on the board decides who "came". The fix is a box of name cards: everyone drops their own card in, and nobody waits for anyone. Where the analogy breaks: a database can append to the real list on the server in one step, without anyone carrying a copy away, which is a halfway option the clipboard doesn't have.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** assuming the ETag check causes the conflicts. The check only *reports* them. The cause is a model where every join is a read-modify-write of one shared document.

Each join reads the document, adds a member in the client, then replaces the whole document with `if-match` set to the ETag it read. Learn's optimistic concurrency page says a stale `if-match` is rejected with HTTP 412. Any other write that lands inside your read-to-replace window makes yours fail.

Check it with the scenario's numbers:

- 5,000 joins a minute is only **83 writes a second**. That is tiny for the database. The problem is collision, not capacity.
- If writes arrive at random, the chance that no other write lands in your window of `w` seconds is `e^(-83w)`. A 60% failure rate means `e^(-83w) = 0.4`, so `83w = 0.92` and **w is about 11 ms**. An 11 ms read, merge and replace of a growing document is entirely plausible.
- Each failure retries, which raises the real arrival rate, which widens the collision odds again. That positive feedback, not the database, produced the 8 s p99.

The document also grows with every join, so each read and replace costs more RUs and takes longer (Learn: RU charge rises with item size), widening the window. Learn caps an item at **2 MB**: at about 100 bytes per member (illustrative), the list breaks at roughly 20,000 members anyway.

**What removing the ETag breaks:** two joins both read version 7, each adds its own member, and the second replace overwrites the first. With about 60% of writes overlapping, most peak joins would be **lost without an error**. Lost leaves and bans mean removed members reappear, and because fan-out and permissions read this list, that's a privacy problem.

**How to prove it:** count 412 responses per chat per minute in the Cosmos DB diagnostic logs, plot the document's size over time, and trace one join to show the read-to-replace gap.

**2. Production architectural fix**

1. **Stop the retry storm today.** Cap join retries at about three with jittered backoff, and switch joins to a server-side **patch** (`add` to `/members/-`, per Learn's partial document update), which needs no client read and merge. It keeps every member but is only a bridge: the 2 MB cap and growing RU cost remain.
2. **Remodel: one item per membership.** Store `{ id: userId, chatId, role, joinedAt }` in a `memberships` container with partition key `/chatId`.
   - A join is an **insert**. Two different users never touch the same item, so joins never conflict.
   - Inserting an existing `id` returns 409, which gives idempotency for free: a retried join is harmless.
   - A leave or ban touches one item, where an ETag check is cheap and correct again.
3. **Check the hot partition.** 83 inserts a second at about 6 to 10 RU each (illustrative; read the request-charge header) is under 1,000 RU/s, well within Learn's 10,000 RU/s per logical partition. Storage is 20 GB per logical partition, which is about 200 million members at 100 bytes. If you also host chats far larger than that, use a hierarchical key such as `/chatId` then `/bucket`.
4. **Keep the count cheap to read.** A change feed processor maintains `memberCount` in a summary item with batched `incr` patches. Message fan-out reads memberships with a single-partition, paged query, cached for seconds.
5. **Guardrail.** Add a design-review rule: no unbounded arrays in a document that many users write. Alert on 412 rates above a small threshold (illustrative: 1% per container).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Remove ETag | Fast joins | Silent member loss; resurrected bans |
| Server-side patch append | No read-merge window; quick change | 2 MB ceiling; growing RU per write |
| One item per membership | No conflicts; idempotent joins | Count and roster become derived views; a migration |
| Hierarchical key | Chats beyond 20 GB | Queries must include both levels to stay targeted |

**Where this stops working:** if the product needs an atomic action across the whole roster, such as "join only if the chat has fewer than 1,000 members", per-member items lose the single-document check. You then need a reservation pattern (a capacity counter item updated in the same transactional batch, which Learn limits to one logical partition and 100 operations) or a soft limit enforced later.

**Edge cases and exceptions:**

- **Multi-region writes reintroduce lost updates.** Learn's default conflict policy across write regions is last writer wins at document level. Per-member items make that safe, because two regions rarely write the same member; a single roster document would not be.
- **Join then instant leave.** If the change feed applies `memberCount` deltas out of order, the count can dip below zero briefly. Recompute the count from the membership items on a schedule.

#### Follow-up question and quick answer

> **Follow-up:** The client also shows "who's online" from the same document. Where does presence go now?
>
> **Quick answer:** Out of the database. Presence changes every few seconds and needs no durability, so keep it in a cache with short TTLs per user and chat. The membership items answer "may this person read the chat", which must be durable and correct.

> 🔗 **Go deeper:** [Cosmos DB: ETag replace and conditional patch](#db-concurrency/h-10-cosmos-db-etag-replace-and-conditional-patch) · [Q387. Viral community outgrows its Cosmos DB partition](#perf-m08/h-q387-viral-community-outgrows-its-cosmos-db-partition) · [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys)

### Q444. Distributed transactions across twelve settlement systems

> **Scenario.** After a reconciliation break, a regulator asks a banking group to show that every trade is settled exactly once across its 12 settlement systems. The architecture board proposes wrapping each settlement in a two-phase commit across all of them. A pilot shows throughput falling from 3,000 to 400 settlements a second, with locks held for seconds whenever one system is slow. Why is the proposal tempting and wrong, and what would you offer the regulator instead?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the regulator wants proof that no trade is settled twice or missed. The board's idea is to make all twelve settlement systems agree at the same instant on every trade. That makes the bank seven times slower and lets one sluggish system freeze the rest, while the regulator's real question, "can you prove it?", is answered better another way.

**The everyday analogy:** imagine a cricket captain who won't let a single ball be bowled until all eleven players and the umpire have confirmed by phone, at the same moment, that they're ready. Everyone stands frozen while the slowest phone rings. A real match runs on clear roles and a scorer who records every ball, so any dispute can be checked against the scorebook. Where the analogy breaks: in settlement, an unrecorded or doubled ball moves real money, so the scorebook must be built so that the same ball can't be counted twice even if it's reported twice.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating "exactly once" as a property you buy from a commit protocol, when the regulator is asking for an *outcome you can prove*.

Two-phase commit (2PC) is tempting because it promises atomicity in one sentence. It fails here for four reasons.

- **Locks are held for the slowest participant.** Each system prepares (locks rows and forces a log write), then waits for the coordinator's decision. By Little's law, throughput = locks in flight ÷ hold time. If the pilot sustains a similar number of concurrent settlements, falling from 3,000 to 400 a second means average hold time rose **7.5 times**. If one participant stalls for 2 s, every settlement touching it holds its locks in the other 11 for 2 s.
- **Tails multiply.** If each system has a 1-in-100 slow moment (its p99), a settlement touching all 12 meets at least one slow system with probability 1 − 0.99¹² = **11.4%**. Your p89 becomes the slowest system's p99.
- **Availability multiplies down.** If each system is up 99.95% of the time (illustrative), all 12 together are up 0.9995¹² = **99.4%**, about 50 hours a year of no settlements.
- **It blocks when the coordinator fails.** A participant that has prepared can't decide alone, so it holds locks "in doubt" until the coordinator recovers. Many settlement platforms (packaged products, external market infrastructure) can't join a distributed transaction at all.

And 2PC wouldn't have prevented the original break. Reconciliation breaks usually come from duplicates after retries, missing messages or mismatched reference data, none of which atomic commit addresses.

**2. Production architectural fix**

Offer the regulator **exactly-once effect, proven by evidence**, built from three controls:

1. **A unique settlement identity, enforced at every system.** Each trade carries a settlement instruction id generated once, at trade capture. Each of the 12 systems stores it under a unique constraint (or an idempotency table in front of a packaged product). A replay returns the original result and never settles twice. This is the "at most once" half.
2. **Durable hand-off with a transactional outbox and a saga.** The trade and its outgoing instruction commit together in the originating database. A relay publishes from the outbox until each target confirms. A per-trade saga orchestrator records the state of each leg and retries until confirmed or escalates. This is the "at least once" half. Together they give exactly-once effect without cross-system locks.
3. **Continuous reconciliation as a control, not a nightly job.** A reconciliation service consumes confirmations from all 12 systems and matches them against the trade ledger within minutes. It flags any trade with zero or two settlements and tracks the age of every break.

**What to show the regulator:** a control description and live evidence, not a protocol name. That means unmatched-break count and age by system, the duplicate-rejection count (proof the idempotency control fires), the saga legs stuck beyond threshold, and a quarterly test where you replay a day of instructions into a test environment and show zero duplicates.

**Enterprise levers:**

- **Standard:** the group's settlement integration standard mandates the instruction id, idempotent receipt and outbox publishing. Every new system must pass a duplicate-injection test before go-live.
- **Platform:** one shared idempotency library and outbox relay, owned by the integration platform team, so 12 teams don't build 12 versions.
- **Governance:** the architecture board owns the standard. The chief risk officer owns the control and its evidence. Operations risk reviews break ageing monthly.
- **Rollout:** start with the two systems behind the original break, then the four highest-volume ones, then the rest over three quarters (illustrative).
- **Success:** zero duplicate settlements, breaks resolved within a set number of hours, and throughput kept at 3,000 a second.

**3. Key trade-offs**

| Approach | Strength | Cost |
|---|---|---|
| 2PC across 12 | Simple story | 7.5 times lower throughput; one slow system freezes all; in-doubt locks |
| Idempotency + outbox + saga | Exactly-once effect; no cross-system locks | Temporary inconsistency between legs; more code |
| Continuous reconciliation | Detects every break, any cause | Needs reliable confirmation feeds |

**Where this stops working:** if two legs must be indivisible within milliseconds (for example a cash leg and a securities leg in the same internal book), keep them in one database transaction inside one system. The saga approach is for crossing system boundaries, not for splitting what can live together.

**Edge cases and exceptions:**

- **A packaged system that can't store the id.** Put an idempotent adapter in front of it with its own durable table, and reconcile the adapter against the system's own reports daily.
- **Compensation in settlement is not "undo".** A settled leg can't be unsettled; the compensation is a new reversing instruction with its own id. Design the saga's failure paths with operations, not just engineers.
- **Clock-based matching.** Matching on timestamps breaks around cut-offs and time zones. Match on the instruction id and business date only.

#### Follow-up question and quick answer

> **Follow-up:** The regulator replies that eventual consistency between legs is itself a risk. How do you bound it?
>
> **Quick answer:** Publish a measured bound: for example, 99.9% of legs confirmed within 2 minutes and none open beyond the settlement cut-off (illustrative). Alert on the saga state, and show the regulator the distribution each month. A bounded, monitored window is a control; a lock that freezes 12 systems is a risk.

> 🔗 **Go deeper:** [The Saga pattern](#services-resilience/h-the-saga-pattern) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Idempotent transfers](#fin-ledger/h-idempotent-transfers)

### Q445. Fourteen million duplicate pushes after a failover

> **Scenario.** A social media group's shared notification platform delivers at least once. During a regional failover, 14 million users received the same push two or three times, and the board now demands exactly-once delivery from the platform. Engineers estimate that a global deduplication store would add 30 ms and a cross-region write to each of 400,000 notifications a second. Can any platform promise exactly once to a phone, and what would you build instead?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** when one region went down, the backup region re-sent notifications that had already gone out, so millions of people got the same alert two or three times. The board wants a promise that it never happens again. No system can promise exactly once all the way to a phone, but you can make duplicates rare and invisible.

**The everyday analogy:** think of a courier with a registered parcel who gets no signature slip back because the slip blew away in the wind. Did the parcel arrive? The courier can't know, so the depot sends it again. The fix isn't a perfect courier; it's labelling each parcel so the household's letterbox refuses a second copy of the same label. Where the analogy breaks: phones don't refuse; at best the operating system replaces the first notification with the second, and only if both carry the same label.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** believing exactly-once delivery is a platform feature you can buy, when it's impossible over an unreliable network and the duplicates came from the failover replay, not from the lack of a global store.

- **Why exactly once to a phone is impossible.** The platform hands a message to the push provider (APNs or FCM), which hands it to the device. If an acknowledgement is lost anywhere, the sender can't tell "delivered" from "lost". It must choose between re-sending (duplicates) and not re-sending (losses). That is the classic two-generals problem, and no store fixes it.
- **Where these duplicates came from.** At-least-once consumers checkpoint their position every few seconds. On failover, the standby region resumes from the last replicated checkpoint and re-sends everything after it. 14 million users at 400,000 notifications a second is **about 35 seconds** of platform output (illustrative, if each duplicated user accounts for one notification). That matches a checkpoint or replication lag of tens of seconds.
- **Why the global dedup store doesn't buy what the board wants.**
  - By Little's law, adding 30 ms to 400,000 a second puts **12,000 more notifications in flight** at all times, plus 400,000 cross-region writes a second.
  - If its replication is asynchronous, the records written just before the failure are exactly the ones the standby can't see, so it fails at the one moment it's needed.
  - If it is synchronous, it adds latency to everything and becomes a global dependency that can take the whole platform down.

**2. Production architectural fix**

1. **Give every notification a deterministic id.** Compute it from the source event id, the recipient and the notification type. A replay then regenerates the *same* id instead of a new one.
2. **Let the device collapse duplicates.** Send that id as the provider's collapse identifier. Apple's archived APNs guide says notifications with the same `apns-collapse-id` are shown as one, with a 64-byte limit. On Android, FCM's notification `tag` replaces a notification already being shown with the same tag (check the current docs for platform-specific behaviour). In-app inboxes de-duplicate by id on the client. A duplicate then *arrives* but isn't *seen*.
3. **Shrink the replay window.** Checkpoint more often during normal running, and replicate a compact "sent" ledger (notification id, time) to the standby region asynchronously, with lag measured. On failover, the standby suppresses ids in that ledger. It catches most of the replay without sitting on the hot path.
4. **Set delivery semantics per notification class.** Not every push is equal:
   - **Security and money alerts:** at least once, with collapse ids. A duplicate is better than a missed fraud alert.
   - **Social activity (likes, follows):** after failover, drop anything older than a freshness limit, such as 60 seconds (illustrative). At most once is fine for "someone liked your post".
   - **Marketing:** pause during failover.
5. **Guardrail.** Run a failover drill each quarter and measure the **user-visible duplicate rate per million** notifications displayed.

**Enterprise levers:**

- **Standard:** every producer team uses the platform SDK, which forces a source event id and a notification class. The platform refuses sends without them.
- **Board metric:** replace "exactly once" with two numbers the board can hold you to: missed critical alerts (target zero) and visible duplicates per million (target agreed, illustrative: under 10).
- **Funding:** the collapse-id and ledger changes are a few team-quarters (illustrative). The global store would add a permanent cross-region write bill and a new failure point.
- **Who decides:** the platform product owner proposes the classes, the chief product officer signs off the user experience, and risk signs off the critical class.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Global sync dedup store | Fewer duplicates if healthy | 30 ms each; 12,000 more in flight; a global dependency that fails at failover |
| Deterministic id + collapse | Duplicates invisible on most devices | Depends on provider and OS behaviour |
| Replicated sent ledger | Catches most of the replay | Misses the last moments of lag |
| Drop stale low-value pushes | No replay storm | A few social notifications lost |

**Where this stops working:** collapse ids only hide duplicates the OS still holds. If a user has already swiped the first notification away, a late duplicate may appear again. For anything where a second alert causes harm (for example "your payment of X was taken"), make the message text idempotent too: state a fact with a reference, never an instruction to act.

**Edge cases and exceptions:**

- **FCM collapse keys are limited.** Firebase's docs say FCM keeps collapsible messages for only four distinct collapse keys per device at a time. Use the notification `tag` for display replacement, not one `collapse_key` per notification.
- **Silent pushes that trigger work.** A background push that makes the app sync twice is harmless only if the sync is idempotent. Check the app, not just the display.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the standby region wait until it's sure what the failed region sent before it starts?
>
> **Quick answer:** It can't be sure; the failed region's last writes may never arrive. Waiting turns a duplicate problem into an outage for every notification class, including fraud alerts. Suppress what the ledger knows, collapse the rest on the device and resume within the recovery target.

> 🔗 **Go deeper:** [Exactly-once as the user sees it](#sd-case-chat/h-deep-dive-2-message-flow-sequence-numbers-and-exactly-once-as-the-user-sees-it) · [Ordering and the exactly-once myth](#services-messaging/h-ordering-and-the-exactly-once-myth) · [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late)

### Q446. Thirty-two partitions deliver cancellations before orders

> **Scenario.** A retail group raised the partition count on its shared order-events topic from 1 to 32 to clear a backlog, and throughput rose eightfold. Within days, nine of 25 consuming teams reported cancellations processed before the orders they cancel, leaving refunds stuck, because events were assigned to partitions at random. The teams want to go back to one partition. How do you restore ordering where it matters without giving back the throughput, and what event standard prevents a repeat?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group split its single order feed into 32 lanes to move faster, and it did. But an order and its cancellation can now travel in different lanes, and the cancellation sometimes arrives first, so refunds get stuck. Going back to one lane fixes the order and brings back the backlog.

**The everyday analogy:** picture a restaurant kitchen at the Friday rush that hires 32 cooks and hands out order slips to whoever is free. A "cancel table 12" slip can reach a cook before table 12's order slip reaches another cook, who then cooks a cancelled meal. The fix isn't one cook again; it's "every slip for table 12 goes to the same cook". Where the analogy breaks: a kitchen can shout across the room to fix a mistake, but consumers can't see each other's partitions, so the routing rule must be decided by the producer before the slip is written.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** thinking ordering is a property of the topic. Ordering only ever exists *within a partition*. With one partition, you had total order by accident; with 32 and no key, you have none.

Event Hubs (or Kafka) only keeps events in order within one partition. Learn's Event Hubs page says events published **without a partition key are assigned round robin**, and that a partition key keeps related events "together in the same partition and in the exact order in which they arrived". Here the producers send no key, so an `OrderPlaced` and its `OrderCancelled` land in different partitions. Each partition is read by a different consumer instance with its own lag, so the cancellation can be processed first.

Two sums explain the outcome:

- **Why only eightfold, not 32-fold:** throughput rose to the next bottleneck, typically consumer processing or namespace capacity. Learn notes that pricing units, not partitions, set capacity.
- **Why only 9 of 25 teams:** only consumers that keep per-order state (refunds, fulfilment, loyalty) care about order. Analytics consumers that count events don't. So ordering matters **per order**, not globally, and one partition is far stronger than anyone needs.

**How to prove it:** for affected order ids, compare the partition and enqueue time of each event. Different partitions and a cancellation processed before its order confirm the mechanism.

```mermaid
flowchart LR
  P["Order service<br/>key = orderId"] --> H{"hash of key<br/>mod 32"}
  H --> P7["Partition 7<br/>OrderPlaced then<br/>OrderCancelled"]
  H --> P19["Partition 19<br/>other orders"]
  P7 --> C1["Refund consumer<br/>instance A"]
  P19 --> C2["Refund consumer<br/>instance B"]
```

**2. Production architectural fix**

1. **Today: park, don't reject.** Affected consumers hold a cancellation whose order they haven't seen in a short "waiting for parent" store, and retry it when the order arrives or after a timeout. Stuck refunds clear without a rollback.
2. **Key by the aggregate.** Producers set the partition key to `orderId`. All events for one order go to one partition, in order. With millions of orders, the hash spreads them evenly across all 32 partitions, so you **keep the eightfold throughput**.
3. **Cut over cleanly, because changing the mapping breaks order in flight.** Learn warns that when you change a partition count, the key-to-partition mapping changes. The same is true when you start keying an existing stream. Create a new keyed event hub, dual-publish for a period, move consumers one at a time from a recorded cut-over point, then retire the old one. Learn also says only Premium and Dedicated tiers can increase partitions after creation, so choose the count for future peak now.
4. **Make consumers order-tolerant anyway.** Each event carries a per-order sequence number. Consumers store the last applied sequence per order, skip duplicates and park gaps. Keys protect order in the normal case; sequence numbers protect you from replays and cut-overs.

**The event standard** (owned by the integration architecture forum, enforced by the platform SDK):

- Every domain event carries the aggregate id as its partition key (CloudEvents defines a `partitionkey` extension for exactly this), plus a per-aggregate sequence number and an event id for idempotency.
- Topics are declared **ordered per key** or **unordered** in the schema registry. The SDK refuses keyless publishes to an ordered topic.
- Partition-count changes are a reviewed change with a cut-over plan, like a schema migration.
- **Rollout:** order events first, then payment and stock events, then everything else over two quarters (illustrative).
- **Success:** zero out-of-order incidents and consumer lag held under the agreed target at peak.

**3. Key trade-offs**

| Option | Ordering | Throughput | Cost |
|---|---|---|---|
| Back to 1 partition | Total | Back to the backlog | One consumer per group |
| Key by `orderId` on 32 | Per order | Kept | A planned cut-over |
| Consumers reorder by sequence | Per order | Kept | State and parking logic in every consumer |

**Where this stops working:** if one key is enormous (for example, a marketplace-wide "price changed" stream keyed by a single seller with half the traffic), that partition becomes the bottleneck. You then need a finer key, such as `sellerId` plus `productId`, and must accept that ordering only holds at that finer grain.

**Edge cases and exceptions:**

- **Events that span two aggregates.** A "merge two carts into one order" event belongs to two keys. Publish it under the target's key and make the source consumer read it from there.
- **Consumer rebalance during a deploy.** When a partition moves between instances, the new owner may reprocess from the last checkpoint. That's ordered but duplicated, which the sequence check absorbs.
- **Retries that re-publish.** A producer retry after a timeout can write the same event twice, in order. Idempotent producers or the event id stop the duplicate from being applied twice.

#### Follow-up question and quick answer

> **Follow-up:** One team says it needs ordering across orders too, because it reports "first order of the day". What do you tell it?
>
> **Quick answer:** That's a query about time, not delivery order. Have it compute from each event's business timestamp in its own store, with a small lateness window, instead of forcing the whole group back to one partition.

> 🔗 **Go deeper:** [Q261. Per-card ordering caps fraud stream parallelism](#perf-m06/h-q261-per-card-ordering-caps-fraud-stream-parallelism) · [Ordering and the exactly-once myth](#services-messaging/h-ordering-and-the-exactly-once-myth) · [Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox)

> **Mini-challenge:** *(Solution Architect)* A marketplace sells 10,000 consoles in a flash sale, with about 3,000 order attempts a second at the open (illustrative). Design A decrements a Redis counter with an atomic `DECR`, confirms the order if the result is zero or more, and updates the database from a queue. Design B runs a conditional `UPDATE` on one Azure SQL stock row, holding its lock for about 2 ms (illustrative). Which would you ship, and what would you change first?

<details><summary>Answer</summary>

Neither as drawn. The twist: A is atomic but not durable; B is durable but serial.

`DECR` is atomic, so A can't oversell while the cache stays up. But Redis replicates asynchronously, so a failover promotes a replica missing the latest writes ([Q439](#perf-m09/h-q439-idempotency-keys-lost-in-a-cache-failover)). Lose one second of decrements (illustrative) at the open and up to 3,000 units go back on sale: a possible 30% oversell, discovered too late ([Q440](#perf-m09/h-q440-asynchronous-stock-decrement-oversells-a-flash-sale)).

B is correct, but one row with a 2 ms lock admits 1 ÷ 0.002 = 500 decrements a second. With 3,000 arriving, the queue grows by 2,500 a second; after 4 seconds, 10,000 requests wait, and the last waits 10,000 ÷ 500 = 20 s.

Ship B with buckets: 10 rows of 1,000 units, routed by hash, trying another when empty: 10 × 500 = 5,000 a second, 60% busy at the open. Keep a "sold out" hint in Redis and the idempotency key in the order's transaction.

</details>

## Bar-raiser curveballs: questions with a hidden assumption (Q447–Q453)

### Q447. One million likes a second that need not be writes

> **Scenario.** An interviewer says a social network expects one million likes a second during a global sports final, and asks how you would scale the database to absorb one million writes a second. The like counts shown to users can be a few seconds old, and each user only needs to see their own like at once. What hidden assumption is in the question, and how would you design the path so the database sees a small fraction of those writes?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** during a big final, a million people a second tap "like". The question assumes each tap must become its own database write, right away. But nobody needs the exact total this instant, and each person only needs to see their own heart light up, so most of that work can be bundled before it reaches the database.

**The everyday analogy:** think of a temple's donation boxes on a festival day. Nobody writes each coin into the ledger as it drops. Each box is emptied and counted every hour, and one total per box goes into the book. A devotee knows they gave without checking the ledger. Where the analogy breaks: a like can be taken back, and the same person mustn't like twice, so unlike coins, likes need an identity check before they're counted.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** equating "a like happened" with "a database write happened". The question bundles three different jobs into one synchronous write:

1. **Record that this user liked this post**, durably, at most once.
2. **Show the user their own like** immediately.
3. **Update the post's count**, which may be seconds old.

Only job 1 needs durability per event, and even that needs a durable *append*, not a database row update. Jobs 2 and 3 can be served by state that's cheaper than a database write.

Now the arithmetic. Likes during a final are heavily concentrated: most go to a small set of live posts and clips. Suppose 1 million likes a second land on 20,000 distinct posts in any second (illustrative).

| Path | Writes a second to the database |
|---|---|
| One row per like and one counter update per like | 1,000,000 edges + 1,000,000 counter updates |
| Counter deltas aggregated per post per second | 20,000 |
| Same, per post per 5 seconds | 4,000 |
| Like edges bulk-written in batches of 500 | 2,000 batch operations |

The counter path falls by **50 to 250 times**. The edge path still stores 1 million facts a second, but as large sequential batches, which a store absorbs far more cheaply than 1 million independent transactions.

There's also a hot-key trap: a single viral clip might take 30% of all likes, 300,000 a second. Any design that routes all likes for one post to one partition, of the log or the database, will melt that partition.

**2. Production architectural fix**

1. **Accept the like into a log, not a table.** The like API validates the request and appends `{userId, postId, action, eventId}` to Event Hubs (or Kafka), keyed by `userId`, not `postId`, so a viral post spreads across all partitions. Batch sends from each API instance (illustrative: 100 events per send). At about 200 bytes an event that's about 200 MB a second of ingress. Learn gives Standard partitions roughly 1 MB a second ingress each, so this is Premium or Dedicated territory; size it against the current quotas.
2. **Show the user's own like instantly.** The client renders the like optimistically. The API also adds the post id to the user's "recent likes" set in a cache, so a refresh or a second device shows it. This also gives a fast duplicate check: a second like for the same post is dropped before it reaches the log.
3. **Aggregate counts in two stages.** A stream job reads each partition and keeps a per-post running delta (likes minus unlikes) in memory. Every second it emits one `(postId, delta)` per post it saw. A second, smaller stage keyed by `postId` sums those partial deltas and writes **one counter increment per post per window**. A viral post costs one write per window, however many likes it gets.
4. **Persist edges in bulk.** A separate consumer writes the like edges in batches, idempotently on `eventId`, to the store that answers "who liked this" and "did I like this" later.
5. **Serve counts from a cache.** Reads hit the cached counter, refreshed each window. The "a few seconds old" requirement is the budget that makes all of this legal.
6. **Guardrail.** Load-test at the final's forecast with the real skew (one post at 30%), and alert on aggregator lag in seconds, which is now the user-visible freshness.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Log first, aggregate later | 50 to 250 times fewer counter writes | Counts lag by the window plus processing |
| Key log by user | No hot partition for viral posts | Per-post totals need the second stage |
| Optimistic client and cache | Instant own-like | Rare "like vanished" if the append fails after the UI showed it |
| Bulk edge writes | Cheap durable history | Edges queryable a few seconds later |

**Where this stops working:** if the product starts selling something on likes, such as "the 1,000,000th like wins a prize", or paying creators per like with audit, the count becomes money. Then you need exact, deduplicated counts with a reconciliation against the edge store, not windowed approximations.

**Edge cases and exceptions:**

- **Like, unlike, like within one window.** The in-memory delta nets to +1, which is right; but if the edge consumer sees events out of order across retries, it must apply them by per-user sequence, not arrival.
- **Aggregator crash mid-window.** Deltas since the last checkpoint replay. Make the counter write idempotent per `(postId, windowId)`, or a crash will double-count a window.
- **Bots during the final.** A million likes a second may include scripted traffic. Rate-limit per user and device at the edge, before the log, or you pay to aggregate fraud.

#### Follow-up question and quick answer

> **Follow-up:** The product lead wants the count to tick up live on screen while people watch. Does that break the design?
>
> **Quick answer:** No. Push the windowed count to clients every second or two over the existing real-time channel, and animate between values on the client. It looks live without the database seeing more writes.

> 🔗 **Go deeper:** [The like counter, three ways](#sd-storage-engines/h-the-like-counter-three-ways) · [Q441. Like counts go backwards between refreshes](#perf-m09/h-q441-like-counts-go-backwards-between-refreshes) · [Q25. Viral clip counters bloat one PostgreSQL row](#perf-m01/h-q25-viral-clip-counters-bloat-one-postgresql-row)

### Q448. Zero data loss and 5 ms writes across 900 kilometres

> **Scenario.** A bank's requirements say every payment write must be stored in two data centres 900 km apart before it is acknowledged, with a write p99 of 5 ms. A vendor says its replication product can do it. Using the speed of light in fibre, show why the requirement as written cannot be met, which of the two numbers you would negotiate, and how you would do it without weakening the bank's recovery promise.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank wants each payment saved in two places, far apart, before it says "done", and it wants that to take under 5 ms. Light in glass fibre can't make the trip there and back that quickly. One of the two numbers has to move, and the right one to move is the time limit, not the distance.

**The everyday analogy:** imagine a wedding priest who won't start each ritual until the bride's grandmother, 900 km away, confirms by phone that she's heard the vows. However quick everyone is, the call itself takes time, and no better phone fixes that. You can reorder the ceremony so other rituals happen while you wait, but you can't make the call instant. Where the analogy breaks: the grandmother's "yes" is a durable copy of the payment, and if you skip waiting for it, the copy can be lost in a disaster, which is the very promise the bank made.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** treating latency as an engineering target, when the floor here is set by physics.

Light in fibre travels at about two-thirds of its speed in a vacuum, roughly **200,000 km a second**, or about **5 microseconds per km**.

- **Straight-line floor:** 900 km there and 900 km back is 1,800 km. 1,800 ÷ 200,000 = **9 ms** for the round trip, with zero processing.
- **Real routes are longer.** Fibre follows roads, railways and coasts. A route 1.3 times the straight line (illustrative) is about 1,170 km each way, so about **11.7 ms** round trip.
- **Add the work:** network equipment, the remote durable write and the protocol's own exchange add more, so a realistic write **p99 is about 13 to 16 ms** (illustrative).

So a synchronous write to a site 900 km away can't have a p99 of 5 ms. It can't even have a p0 of 5 ms.

**Ask the vendor what it measured.** A 5 ms claim usually means one of: acknowledgement after the local write with asynchronous replication (fast, but not zero data loss), a p50 or average instead of p99, a lab with short fibre, or "900 km" measured on a map rather than the route.

**Which number to negotiate: the 5 ms.** The 900 km and "stored in both before acknowledging" *are* the recovery promise: zero data loss (RPO 0) even if a whole metropolitan area is lost. The 5 ms is a performance wish, usually derived from an end-to-end payment budget that can be met another way. For contrast, to keep 5 ms with about 2 ms reserved for processing, the round trip must stay under 3 ms. That allows only about 300 km of fibre route, which would change what disaster the bank is protected against.

**2. Production architectural fix**

1. **Reframe the requirement in the bank's language.** "Payment acknowledged to the customer within X ms at p99, with zero data loss for the loss of any single site." Find the real X: the scheme timeout or the customer experience target, which is usually tens or hundreds of milliseconds, not 5.
2. **Keep the synchronous 900 km copy and spend about 15 ms on it.** Then make that 15 ms cheap to the journey:
   - **Overlap work.** Run fraud scoring, limit checks and notification preparation in parallel with the replicated commit, not after it.
   - **Commit once per payment.** Group all of a payment's writes into one transaction, so you pay the round trip once, not per row.
   - **Use group commit for throughput.** Latency doesn't fall, but throughput holds. By Little's law, 5,000 payments a second (illustrative) at 15 ms is only 75 in flight.
3. **Add a near copy for fast local failover.** Learn says Azure availability zones are usually within 100 km and target an inter-zone round trip under about 2 ms. Synchronous zone-redundant storage in the primary region gives fast failover for a single-site failure. The 900 km synchronous copy covers the regional disaster.
4. **Make the trade explicit if X is genuinely 5 ms.** Then the options are: a synchronous second site within about 300 km of fibre, plus an asynchronous third site at 900 km. That keeps RPO 0 for a single site but has a non-zero RPO when both nearby sites fail together. That's a **weaker promise**, and only the bank's risk committee can accept it, in writing.
5. **Prove it.** Measure write p99 and p99.9 on the real link at peak, and run a failover drill that shows zero lost acknowledged payments.

**3. Key trade-offs**

| Design | Write p99 | Recovery promise |
|---|---|---|
| Sync to 900 km | About 13 to 16 ms (illustrative) | RPO 0 for any site or metro loss |
| Sync to 300 km or less, async to 900 km | About 5 ms possible | RPO 0 for one site; seconds if both near sites fail |
| Local only, async to 900 km | Under 5 ms | Seconds of loss in a disaster |

**Where this stops working:** if write volume is so high that even 15 ms commits can't keep up, for example a single hot account forced through one serial ledger, the round trip caps that account's throughput at about 1 ÷ 0.015 = 66 commits a second. You then need to batch postings to the hot account or split it, not move sites.

**Edge cases and exceptions:**

- **A failing link turns sync into async silently.** Some products fall back to asynchronous replication when the far site is slow. Decide the policy up front: stop accepting payments (keeps RPO 0) or degrade (keeps service), and alert either way.
- **Timeouts shorter than the round trip.** A client timeout of 10 ms on a 13 ms commit produces retries and duplicates. Align timeouts with the measured p99.9, and make payment writes idempotent.

#### Follow-up question and quick answer

> **Follow-up:** The vendor offers to "compress" the data to make replication faster. Does that help?
>
> **Quick answer:** Only on bandwidth. A payment write is a few kilobytes, so the time is propagation, not transmission. Compression doesn't shorten the 9 ms round trip at all.

> 🔗 **Go deeper:** [The speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline) · [Q16. Zero data loss halves instant-payment throughput](#perf-m01/h-q16-zero-data-loss-halves-instant-payment-throughput) · [Q238. Zone-redundant commit standard across tier-one ledgers](#perf-m05/h-q238-zone-redundant-commit-standard-across-tier-one-ledgers)

### Q449. Benchmark says NoSQL is seven times faster

> **Scenario.** A marketplace team benchmarked its catalogue on Cosmos DB and Azure SQL: a Cosmos DB point read took 4 ms and the SQL query took 28 ms, so it concluded that NoSQL is seven times faster and plans to migrate. The SQL test joined six tables without suitable indexes, and the real category page needs faceted filters that the proposed Cosmos DB design would answer with cross-partition queries. What did the benchmark actually compare, and how would you run a fair one?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the team timed one database fetching a single product by its key and another doing a big, poorly indexed join, then called the first one "seven times faster". But the page customers actually use needs filtering and counts across many products, which the new design would handle in its slowest way. The test measured two different jobs, not two databases.

**The everyday analogy:** a team races a motorbike down an empty street against a bus stuck in traffic and declares motorbikes seven times faster. But the job is moving 40 commuters along a route with stops, which the motorbike would do in 40 trips. Where the analogy breaks: databases can be tuned for the route, so the fair race isn't bike against bus; it's each vehicle set up as well as it can be for the same commuters.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** comparing a best-case operation on one engine with a worst-case operation on the other, and then generalising to the workload.

What the benchmark actually compared:

| | Cosmos DB test | SQL test | Real category page |
|---|---|---|---|
| Operation | One item by id and partition key | Six-table join | Filter, facet counts, sort, page |
| Indexing | Built for the access | Missing | Needs both designs tuned |
| Items touched | One | Many, by scans | Thousands of matches |

A Cosmos DB point read of a 1 KB item costs one request unit (Learn), and Learn describes single-digit millisecond responses. That's a fine result for **product detail by id**. Azure SQL can do the same job with a clustered key seek; the six-table join without indexes is a scan, so the 28 ms reflects missing indexes, not SQL.

The category page is the opposite case. If the container is partitioned by product id, a "category = shoes, size = 9, brand in (...)" query has no partition key filter, so it **fans out to every physical partition** and pays query costs in each. Facet counts need `GROUP BY` across partitions. Both RU charge and latency grow with partition count and result size. That workload, not point reads, is where the real comparison lives.

**Worked example:** at 4 ms for a point read versus 28 ms for the join, "seven times" is 28 ÷ 4. If an indexed SQL seek takes, say, 3 ms (illustrative) and the Cosmos DB category query fans out to 40 partitions at 2 to 5 ms each in parallel, plus merge, the category page could take 20 to 40 ms and many RUs (illustrative). The ranking can flip once you test the right operation.

**2. Production architectural fix**

Run a fair benchmark in four steps:

1. **Define the workload from production.** Take a week of traces and build the real mix. For example, 70% product detail by id, 20% category listing with two to four facets, 8% search, 2% writes (stock, price), all illustrative. Use production-scale data with real skew: some categories hold 30% of products.
2. **Give each engine its best design.**
   - **Azure SQL:** covering indexes for the category filters, a seek path for product detail and query plans checked with Query Store.
   - **Cosmos DB:** a partition key chosen for the category path (for example a hierarchical key such as category then product), composite indexes for the sort orders and RU measured for every query shape.
   - **Both:** consider moving faceted navigation to a search index. Azure AI Search (Foundry IQ) is built for facets, with facet counts computed per query. Then the database only needs to do point reads.
3. **Measure what matters.** Same region, same client, warmed caches, run at target concurrency and peak rate. Record p50, p99 and p99.9 per operation and per page, plus cost per 1,000 page views (RUs against vCores), plus write latency. A single sequential call proves nothing about the tail.
4. **Decide on the page, not the operation.** Compare end-to-end category-page and product-page latency budgets, and include migration cost and team skills.

**Guardrail:** an architecture-review rule that any "X is faster than Y" claim must state the workload, the data scale, the percentile and the tuning effort on both sides.

**3. Key trade-offs**

| Option | Strength | Weakness |
|---|---|---|
| Migrate to Cosmos DB as designed | Fast point reads | Fan-out and RU cost on the main page |
| Tune Azure SQL | Joins and facets with indexes | Scale-up limits at extreme volume |
| Either plus a search index for facets | Facets fast and cheap | Indexing lag; another service to run |

**Where this stops working:** if the catalogue needs global multi-region writes or massive per-item traffic beyond a single SQL primary, Cosmos DB's design wins regardless of query shape. Then you change the access pattern (search for facets, Cosmos DB for items) rather than force facets through cross-partition queries.

**Edge cases and exceptions:**

- **The cold first request.** Cosmos DB SDKs and SQL connection pools both pay a warm-up cost. Exclude the first minute, or the benchmark measures connection setup.
- **Hot categories.** A partition key by category puts a 30% category in one logical partition. Learn caps a logical partition at 10,000 RU/s, so test the hottest category, not the average.
- **Different consistency.** Cosmos DB reads at strong or bounded staleness cost about twice the RUs of session reads (Learn). Benchmark at the consistency level you'll run in production.

#### Follow-up question and quick answer

> **Follow-up:** After the fair test, both engines meet the budget. How do you decide?
>
> **Quick answer:** On cost per 1,000 page views at peak, the effort to run it and the team's skills. If performance doesn't separate them, don't pay for a migration to get a number you already have.

> 🔗 **Go deeper:** [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail) · [Q254. Twenty-two facets push category search to 900 ms](#perf-m05/h-q254-twenty-two-facets-push-category-search-to-900-ms) · [Q6. Cross-partition queries drive 38 percent of RU spend](#perf-m01/h-q6-cross-partition-queries-drive-38-percent-of-ru-spend)

### Q450. Pilot proves the cloud is slower than the mainframe

> **Scenario.** A bank's CIO tells the board that the cloud is slower than the mainframe: a pilot balance enquiry took 2 ms in CICS and 60 ms on Azure. The cloud version crosses an API gateway, three microservices and ExpressRoute back to the mainframe for the balance itself, while the CICS transaction runs in memory next to its data. What did the pilot really measure, and how would you frame a fair comparison for the board?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank timed a balance check two ways. On the mainframe, the program sat right next to the data. In the cloud pilot, the request travelled through several layers and then all the way back to the mainframe to read the same balance. The 2 ms and 60 ms numbers measure different journeys, so they can't settle "cloud versus mainframe".

**The everyday analogy:** it's like timing how long it takes to take a book off your own shelf, then timing an online order where a courier drives to your house, takes the same book off your shelf and drives it back to you. The courier isn't a slower reader; the trip is longer. Where the analogy breaks: the "courier" also adds things the shelf doesn't, such as security checks and access from any channel, so part of the extra time buys something.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** comparing the CICS transaction's internal time with the cloud's end-to-end time. The pilot measured the cost of an **intermediate hybrid architecture**, in which the cloud still calls the mainframe for the data.

The 2 ms is measured *inside* the mainframe: CICS start to finish, next to its data, excluding how the request reached CICS. The 60 ms is measured from the cloud API's front door, and it **includes** a mainframe call. So the cloud number contains the mainframe number, plus extra layers.

A plausible breakdown (illustrative; get the real one from traces):

| Segment | Time |
|---|---|
| API gateway (TLS, auth, policy) | 5 ms |
| Three microservice hops (serialise, network, own logic) | 3 x 6 = 18 ms |
| ExpressRoute round trip to the data centre | 10 to 20 ms |
| Mainframe integration layer and CICS | 8 ms, of which CICS is 2 ms |
| Response path back | 5 to 10 ms |

The mainframe channel also has a front door. A mobile banking request to CICS today also crosses a gateway, an integration layer and a network. The board never saw that number.

```mermaid
sequenceDiagram
  participant App as Mobile app
  participant GW as API gateway
  participant MS as Three services
  participant ER as ExpressRoute
  participant CICS as CICS and data
  App->>GW: balance request
  GW->>MS: authorised call
  MS->>ER: fetch balance
  ER->>CICS: transaction, 2 ms inside
  CICS-->>ER: balance
  ER-->>MS: balance
  MS-->>GW: response
  GW-->>App: about 60 ms end to end
```

**2. Production architectural fix**

**Frame a fair comparison for the board** on four axes, measured at the same boundary:

1. **Same boundary, same journey.** Measure from the customer channel's edge to response, for both today's mainframe path and the cloud path, at p50, p99 and at peak load. Then compare each against the **customer budget**. A balance screen that answers within, say, 300 ms (illustrative) is fine whether it takes 40 or 60.
2. **Same data locality.** The fair cloud design keeps a read copy of balances in Azure, fed by change data capture from the mainframe, and serves enquiries from it in a few milliseconds. Writes stay on the mainframe. Benchmark that design, not the round trip.
3. **Cost per transaction.** Each balance enquiry served in the cloud is mainframe CPU not consumed. Show the board cost per million enquiries on each path, including the mainframe capacity freed.
4. **Change and resilience.** Lead time for a change, scaling for salary-day peaks, recovery time and failure blast radius are part of "performance" for a board.

**Make the pilot's path faster anyway:**

- Collapse the three services on the enquiry path into one where they always run together.
- Hold warm, pooled connections to the mainframe integration layer.
- Make one round trip per enquiry, not several.

**Enterprise levers:**

- **Standard:** a group benchmarking standard that requires the same boundary, the same percentiles, a stated data location and a stated architecture stage for any platform comparison presented to the board.
- **Governance:** the architecture review board signs off benchmark methods before results go to the executive committee.
- **Funding:** fund the balance read copy as the first strangler step. Measure success by enquiry p99 at the channel, mainframe CPU saved and the percentage of enquiries served from the cloud copy.

**3. Key trade-offs**

| Option | Latency | Cost and risk |
|---|---|---|
| Cloud calling the mainframe | Worst: adds hops to the mainframe path | Easy to start; doubles the dependencies |
| Read copy in Azure via CDC | A few ms in the cloud | Replication lag; reconciliation of balances |
| Leave enquiries on the mainframe | Best inside CICS | Mainframe capacity cost; channel limits |

**Where this stops working:** if the balance must reflect a payment made milliseconds ago (for example, an authorisation decision), a lagging read copy is wrong. Those reads stay on the system of record, or you show "available balance as of" with the lag stated.

**Edge cases and exceptions:**

- **CDC lag on salary day.** The copy can fall seconds or minutes behind at peak. Show the "as of" time and alert on lag.
- **Measuring CICS at a quiet moment.** CICS response time rises under peak load too. Compare both paths at the same peak, not a quiet afternoon.

#### Follow-up question and quick answer

> **Follow-up:** A board member asks for one number. What is it?
>
> **Quick answer:** Customer-visible p99 for a balance enquiry at peak, on each path, against the agreed budget, with cost per million enquiries beside it. If both meet the budget, the decision is about cost and change speed, not 2 ms against 60.

> 🔗 **Go deeper:** [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe) · [Q199. Balance check crosses six teams and mainframe](#perf-m04/h-q199-balance-check-crosses-six-teams-and-mainframe) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q451. Running checkout at the edge to save 80 ms

> **Scenario.** A retail group's innovation team proposes moving checkout logic to edge compute in 100 CDN locations, claiming it will cut 80 ms of round trip for every shopper. Checkout must reserve stock and authorise payment against an inventory store and ledger that live in one region. Before the steering group approves the budget, what assumption should you challenge, how would you estimate the real latency effect, and which parts of the shopping journey would genuinely benefit from the edge?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the idea is to run checkout code in 100 places close to shoppers so each click is quicker. But checkout can't finish without talking to the stock and payment systems, which sit in one region. Moving the code closer to the shopper moves it further from the data, so checkout could get slower, not faster.

**The everyday analogy:** a supermarket moves its tills to the car park entrance to save shoppers a walk. But every item still has to be checked against the stockroom at the back of the store, so the cashier now runs back and forth across the car park for each one. Where the analogy breaks: a smart cashier could carry the whole basket in one trip, and well-designed edge code can do the same, but then it saves almost nothing over doing the work in the store.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** assuming the 80 ms is paid per checkout and that running code at the edge removes it. The round trip that matters is to the **data**, and the data stays in one region.

Today a shopper far from the region pays one long trip to the origin, then the checkout service makes its calls to inventory and the ledger **inside the region**, where each takes about 1 to 3 ms (illustrative).

Model one checkout that needs four sequential data calls (reserve stock, re-price, authorise payment, confirm order), for a shopper 80 ms round trip from the region and 10 ms from the nearest edge (illustrative):

| | Shopper to code | Code to data, 4 sequential calls | Total |
|---|---|---|---|
| Checkout in region | 80 ms | 4 x 2 ms = 8 ms | about 88 ms |
| Checkout at edge | 10 ms | 4 x 75 ms = 300 ms | about 310 ms |

The edge version is **3.5 times slower**, because each data call now crosses the long-haul network. Even if the edge code batched everything into one call to the region, the total would be about 10 + 75 + 8 = 93 ms: no better than today, with 100 more deployment sites to run.

Two more things the proposal misses:

- **Connection setup is already at the edge.** A CDN or Azure Front Door already terminates TCP and TLS near the shopper (Front Door uses DNS to steer each user to a nearby point of presence) and keeps warm connections to the origin. Those handshake savings are already banked.
- **The 80 ms isn't every shopper's.** Only shoppers far from the region pay it. Shoppers in the region's country might be 10 to 20 ms away.

**How to estimate the real effect:**

1. From real-user monitoring, get the distribution of shopper round trip to the origin by country, not a single number.
2. From traces, count **sequential** origin-to-data calls per checkout and per page.
3. Model each step at the edge and in region, as above, weighted by traffic, and calibrate with a small A/B on a non-checkout page.

**2. Production architectural fix**

**Recommend to the steering group:** fund the edge for what it's good at, and spend the checkout money on the checkout path.

1. **Parts of the journey that genuinely benefit from the edge:**
   - Static assets, images and scripts (cache hit means no origin trip at all).
   - Anonymous product and category pages, cached with short TTLs and purged on change.
   - Personalisation that needs only data carried in the request (country, currency, A/B bucket, logged-in flag from a signed cookie).
   - Bot filtering, WAF, rate limiting, redirects and header rewrites.
2. **What to do for checkout instead:**
   - Cut sequential data calls: reserve and re-price in one call, and run fraud scoring in parallel with stock reservation.
   - Pre-connect and warm the checkout API from the basket page, so the shopper's first checkout request doesn't wait on a handshake.
   - For far-away markets with real volume, consider a second region with its own inventory allocation and payment routing. That's a data-architecture decision with a business case, not an edge deployment.
3. **Guardrail:** a placement standard: code runs at the edge only if it needs no regional data, or needs at most one call to it, per user request.

**Enterprise levers:** the steering group approves the edge budget against modelled savings per journey step, using RUM data. Success is measured as checkout p75 and p99 by country, conversion rate by market and origin offload percentage. The platform team owns the edge runtime; product teams consume it through a reviewed pattern.

**3. Key trade-offs**

| Option | Latency effect | Cost and risk |
|---|---|---|
| Checkout at the edge | Worse with sequential data calls | 100 sites to deploy, secure and observe |
| Edge for static, cache, bots | Large for pages and assets | Cache invalidation discipline |
| Fewer sequential checkout calls | Tens of ms saved for every shopper | Code change in checkout |
| Second region with own inventory | Removes the long haul for that market | Stock allocation and data complexity |

**Where this stops working:** if the business moves to a model where stock is allocated to regions in advance and payments are authorised by a regional processor, checkout's data becomes local to each region. Then running checkout in several regions, and eventually closer to the edge, does cut latency.

**Edge cases and exceptions:**

- **Secrets at 100 locations.** Payment calls need credentials. Spreading them to 100 edge sites widens the attack surface and the compliance scope. Keep anything that touches card data or payment credentials in region.
- **Edge cache serving stale prices.** Cached product pages must show prices that checkout will honour, or the shopper sees a different total. Re-price at checkout and show the change clearly.

#### Follow-up question and quick answer

> **Follow-up:** The innovation team says edge databases now exist, so put inventory at the edge too. Answer?
>
> **Quick answer:** Stock is a shared counter that many shoppers decrement at once. Spreading it to 100 sites means either coordinating every reservation across them, which costs the same long-haul trips, or allocating stock per site and accepting false "out of stock" in some places. Test that trade on a real product drop before believing it.

> 🔗 **Go deeper:** [Q108. Personalised product pages defeat the edge at 60x](#perf-m03/h-q108-personalised-product-pages-defeat-the-edge-at-60x) · [Q54. Eleven synchronous calls inside one checkout](#perf-m02/h-q54-eleven-synchronous-calls-inside-one-checkout) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q452. Rewriting the feed in a faster language

> **Scenario.** A social media group's CTO proposes rewriting its feed platform in a systems language, citing benchmarks that show a tenfold speed-up for compute-heavy code. Profiling shows a feed request spends 85% of its time waiting on network calls, caches and storage, and 15% running its own code. The rewrite would take 30 engineers two years. Using Amdahl's law, what is the best end-to-end gain, and where would you spend the same effort instead?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the plan is to spend two years rewriting the feed in a faster language. But the feed spends most of its time waiting on other systems, not computing. Making the computing part ten times faster only trims a small slice off each request, so the same people could get far more by attacking the waiting.

**The everyday analogy:** a commuter's hour-long trip is 51 minutes of trains, platforms and traffic, and 9 minutes of walking. Buying running shoes that make the walk ten times faster saves about 8 minutes. Catching an earlier connection or skipping a change of trains saves far more. Where the analogy breaks: in software, faster code also needs fewer servers, so the running shoes can pay off in money even when they barely change the journey time.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** applying a benchmark speed-up for compute to a request that is mostly waiting.

**Amdahl's law:** if a fraction `p` of the time is sped up by a factor `s`, the new time is `(1 − p) + p ÷ s` of the old.

- With `p` = 0.15 and `s` = 10: 0.85 + 0.015 = **0.865**. The request takes 86.5% of its old time, a gain of **1.16 times**, or 13.5% less latency.
- Even an infinitely fast language gives 0.85, a ceiling of **1.18 times**.

On a 200 ms feed request (illustrative), the rewrite saves 27 ms. Sixty engineer-years for 27 ms.

**But check the profile before trusting it.** "Waiting" can hide CPU problems:

- Garbage-collection pauses and thread-pool starvation appear as waiting in some profilers.
- Serialisation of large payloads is your code's CPU, even if it sits next to a network call.
- Queuing behind a saturated CPU shows up as latency, not compute.

Confirm with on-CPU and off-CPU profiles and distributed traces at peak, not at a quiet hour.

**Where the 85% usually goes** in a feed: sequential calls that could run in parallel, cache misses to storage, fan-out to many candidate sources with the slowest one setting the pace, and over-fetching data that ranking then discards.

**2. Production architectural fix**

Spend the same effort on the waiting, in order of expected return:

1. **Parallelise the critical path.** Draw it from traces. If the request fetches social graph, candidates, then features, then ads in sequence, and two of those are independent, running them together can cut the waiting part substantially. Worked through: if parallelism removes half the waiting, the request takes 0.425 + 0.15 = **0.575** of its old time, a 1.7 times gain. That's far more than the rewrite.
2. **Raise cache hit ratios and precompute.** Precompute feeds for most users (fan-out on write) and compute on read only for accounts with huge followings. Cache candidate lists and features with short TTLs.
3. **Tame the fan-out tail.** With 20 parallel candidate calls, the request waits for the slowest. Use hedged requests for the slowest sources, timeouts with partial results and a candidate budget per source.
4. **Fetch less.** Ask storage only for the fields ranking needs, and paginate candidate sets.
5. **Rewrite only the hot compute kernel, if the profile justifies it.** If ranking is most of the 15% and most of the fleet's CPU, port that one component, behind the same interface. That's a few engineers for a few quarters (illustrative), not 30 for two years.

**Enterprise levers:**

- **Investment rule:** major rewrites need a profile-based business case showing the latency or cost gain end to end, reviewed by the architecture board. Who decides: the CTO, on the board's recommendation.
- **Two business cases, kept separate:** latency (the 13.5% ceiling above) and cost. If the 15% compute is most of the feed fleet's CPU bill, a faster kernel can cut servers. Express it as cost per million feed requests.
- **Success metrics:** feed p99 at peak, time to first post on the device, cost per million requests and engineering time to deliver each step.

**3. Key trade-offs**

| Option | End-to-end gain | Cost and risk |
|---|---|---|
| Full rewrite | At most 1.18 times | 60 engineer-years; two years of frozen features; new bugs |
| Parallelise and cache | Often 1.5 to 2 times (illustrative) | Concurrency bugs; cache invalidation |
| Hedge and budget fan-out | Large at p99 | Extra load from hedges |
| Port the ranking kernel only | Small latency, possibly large cost | Two languages in one service |

**Where this stops working:** if profiling at peak shows the feed is genuinely CPU-bound, for example a heavy ranking model run per candidate making up 60% of the time, the Amdahl sum changes. At `p` = 0.6, a tenfold kernel gives 0.4 + 0.06 = 0.46, more than twice as fast, and a targeted rewrite or a different serving runtime becomes the right investment.

**Edge cases and exceptions:**

- **Tail versus average.** Amdahl on average time can understate tail gains if the slow requests are the CPU-heavy ones (large follow lists). Run the sum on the p99 request's own profile.
- **The rewrite freezes the product.** Two years of feature work on a frozen platform carries its own cost. Count it in the business case.
- **Parallelism raises load.** Fetching in parallel sends the same work faster to downstream stores, raising their peak. Check their headroom before shipping.

#### Follow-up question and quick answer

> **Follow-up:** The CTO says the new language also cuts memory use by half, so the cloud bill falls. Does that change your answer?
>
> **Quick answer:** It changes the cost case, not the latency case. Price it: if memory drives instance size, halving it might cut the feed fleet's cost by a known share. Compare that saving with sixty engineer-years, and with porting only the memory-heavy component.

> 🔗 **Go deeper:** [Deep dive 1: fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) · [Fan-out amplification](#sd-case-news-feed/h-fan-out-amplification)

### Q453. Triple headroom everywhere after a peak-day outage

> **Scenario.** After a two-hour peak-day outage, a conglomerate's board orders every tier-one service across its banking, retail and media units to run with three times its forecast peak capacity, adding a large share to the cloud bill. The post-incident review found that the outage began with a retry storm against one shared configuration service that was already overprovisioned. What hidden assumption is the board making, and how would you redirect the money to measures that would have prevented the outage?

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** after a bad outage, the board has ordered every important system to keep three times more capacity than it ever expects to need. But the outage wasn't caused by too little capacity: a shared settings service was swamped by its own callers retrying over and over, and it already had spare capacity. Tripling everything costs a fortune and wouldn't have stopped it.

**The everyday analogy:** after a crush at a temple gate during a festival, the trust triples the width of every gate in the town. But the crush began because people turned away at one gate kept surging back at once, all at the same moment. A queue marshal and timed entry would have stopped it; wider gates just let a bigger crowd surge. Where the analogy breaks: in software the surge is made by your own systems, so you can fix the behaviour in code rather than only managing the crowd.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** assuming outages are a shortage of capacity, and that capacity buys reliability in proportion. A retry storm is a **feedback loop**: load creates failures, failures create retries, retries create more load. No fixed multiple of capacity outruns it.

The arithmetic shows why:

- If each of three layers (client, gateway, service) retries a failed call three times, one user request can become 4 × 4 × 4 = **64 calls** to the configuration service in the worst case.
- Triple headroom absorbs 3 times the load. The storm can generate up to 64 times. The config service was *already* overprovisioned, and it still fell over.
- Worse, many services likely fetched configuration on every request or at startup, so when it slowed, every caller's latency rose, their own callers timed out and retried, and the failure spread across units.

**The cost side:** tripling capacity for every tier-one service roughly triples their compute bill (or more, if peak forecast already included headroom). That's a permanent cost for a fix aimed at the wrong mechanism.

```mermaid
flowchart LR
  A["Config service<br/>slows down"] --> B["Callers time out"]
  B --> C["Every layer retries<br/>up to 64 calls each"]
  C --> D["Load on config<br/>rises sharply"]
  D --> A
  C --> E["Callers' own threads<br/>tied up waiting"]
  E --> F["Outage spreads<br/>across units"]
```

**2. Production architectural fix**

**Redirect the money to four controls that break the loop:**

1. **Retry discipline (the standard).**
   - Retry at **one layer only**, normally the one closest to the caller.
   - Exponential backoff with jitter, and a cap on attempts.
   - A **retry budget**: retries may add at most about 10% to normal traffic (illustrative), enforced in the shared client library.
2. **Make configuration non-critical at run time.** The App Configuration provider for .NET, for example, caches values and refreshes on an interval, 30 seconds by default per Learn. If a refresh fails, the app keeps using its cached configuration. Require every service to cache and keep last-known-good, to start with baked-in defaults, and never to call the configuration service on the request path.
3. **Protect shared services.** Admission control and load shedding on the configuration service: a per-caller quota, `429` with `Retry-After`, and priority for critical callers. Circuit breakers in callers stop hammering a failing dependency.
4. **Prove it with chaos testing.** Quarterly game days inject latency and errors into shared dependencies (with Chaos Studio or equivalent) and measure the **retry amplification ratio** (calls to the dependency divided by user requests) and the blast radius.

**Right-size headroom, don't abolish it:** set each service's capacity from a model: forecast peak plus a buffer for the loss of one zone plus a margin (illustrative: 25 to 40%), with autoscaling for bursts.

**Enterprise levers:**

- **Who decides:** the board's risk committee owns the risk appetite. The group CTO owns the resilience standard and asks the board to swap "3 times capacity" for "these controls, with this evidence".
- **Funding:** fund the controls from a fraction of the tripling budget (illustrative: 10 to 20% of it, spread across a year), and bank the rest as avoided cost.
- **Rollout:** shared configuration and identity services first (they are dependencies of everything), then tier-one services in each unit, then the rest.
- **Success:** every tier-one service passes a dependency-failure game day, retry amplification under 1.1 at the 99th percentile, and no shared-dependency outage spreading beyond one unit.

**3. Key trade-offs**

| Option | Prevents this outage? | Cost |
|---|---|---|
| Triple headroom everywhere | No: 3 times is less than 64 times | Large, permanent |
| Retry budgets and single-layer retry | Yes | Library change; some requests fail fast |
| Cached config, last-known-good | Yes, for this dependency | Changes may take a refresh interval to apply |
| Load shedding on shared services | Limits blast radius | Some callers get `429`s under stress |
| Game days | Finds the next one | Engineering time each quarter |

**Where this stops working:** if the next outage is a genuine demand surge beyond forecast, such as a viral campaign at 20 times normal, retry discipline won't add capacity. That's where autoscaling limits, quota pre-approval and pre-warming for known events earn their cost, not permanent triple headroom.

**Edge cases and exceptions:**

- **Retries inside SDKs.** Many cloud SDKs retry by default, out of sight. The standard must count SDK retries as a layer, or the budget is fiction.
- **Configuration changes that need to land now.** A kill switch can't wait for a 30-second refresh. Use a push signal or a short-interval sentinel key for those few flags.
- **Cold starts during recovery.** When thousands of pods restart at once, each fetches config simultaneously, which is a retry storm by another name. Add jittered start-up and serve from a local cache where possible.

#### Follow-up question and quick answer

> **Follow-up:** A board member asks, "If 3 times is wrong, what number makes us safe?" How do you answer?
>
> **Quick answer:** There isn't one, because the danger is amplification, not size. Offer evidence instead: each tier-one service's measured retry amplification, its game-day result and its capacity model. Reliability is a behaviour you test, not a multiple you buy.

> 🔗 **Go deeper:** [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Retry with exponential backoff and jitter](#services-interview-junior/h-q8-what-is-retry-with-exponential-backoff-and-jitter-when-should-you-not-retry)

> **Mini-challenge:** *(Enterprise Architect)* A social media group's feed takes 300 ms for distant users: a 60 ms round trip to the region, three sequential but independent storage calls of 50 ms each, 60 ms of ranking CPU and 30 ms of other work (illustrative). The board will fund one of two bids: rewrite ranking in a systems language, five times faster, or run feed assembly at 100 edge sites that are 10 ms from users and 50 ms from the region. Which would you back?

<details><summary>Answer</summary>

Neither first. The twist: each bid assumes the time sits where its tool works, but half the request is sequential waiting.

The rewrite, by Amdahl's law: ranking drops from 60 to 12 ms, giving 252 ms, a 16% gain for years of work ([Q452](#perf-m09/h-q452-rewriting-the-feed-in-a-faster-language)).

The edge: the user leg falls from 60 to 10 ms, but every storage call now crosses the 50 ms gap. 10 + 3 × (50 + 50) + 60 + 30 = 400 ms, a third slower ([Q451](#perf-m09/h-q451-running-checkout-at-the-edge-to-save-80-ms)). Batching the three into one regional call only gets back to 10 + 50 + 150 + 90 = 300 ms.

The option nobody bid for: the three calls are independent, so run them in parallel. 150 ms becomes 50, and the feed takes 60 + 50 + 60 + 30 = 200 ms, a third faster, for a sprint or two. Fund that, re-profile, and make a critical-path trace a condition of every latency bid.

</details>

## Check your understanding

1. **Sixty-four workers insert into an Azure SQL table clustered on an ever-increasing identity column, and the job slows down while CPU sits at 45%. What saturates first?**

<details><summary>Answer</summary>

The last page of the B-tree. Every new row lands on that one 8 KB page, and each insert takes an exclusive page latch (`PAGELATCH_EX`) on it, so extra workers add contenders, not capacity. Prove it with many sessions waiting on the same `wait_resource` and a worker sweep whose throughput peaks, then falls. Try `OPTIMIZE_FOR_SEQUENTIAL_KEY`, bulk batches or a spread key before buying a bigger tier ([Q407](#perf-m09/h-q407-sixty-four-reconciliation-workers-finish-later-than-sixteen)).

</details>

2. **A retailer grows its in-process product cache to 6 GB per pod. The median falls, but p99.9 rises to 900 ms. What saturates first?**

<details><summary>Answer</summary>

The garbage collector. The cache is tens of millions of live objects in generation 2, and blocking, compacting full collections must trace them, freezing every in-flight request at once. With .NET's default heap hard limit at 75% of the container's memory, the cache also pushes memory load towards the point where the GC turns aggressive. Shrink the in-process tier to the hot set, store entries as reference-free byte arrays and keep Redis as the second tier ([Q418](#perf-m09/h-q418-in-process-product-cache-inflates-gc-pauses)).

</details>

3. **What happens if you remove the ETag check on a group chat's member-list document that takes 5,000 joins a minute?**

<details><summary>Answer</summary>

The conflicts vanish from the logs, and so do members. Two joins that read the same version each add their own member, and the second replace silently overwrites the first. With about 60% of writes overlapping, most peak joins would be lost without an error, and lost leaves or bans let removed members back in: a privacy problem. Remodel instead: one item per membership, partitioned by chat, so a join is an insert that never conflicts ([Q443](#perf-m09/h-q443-dropping-etag-checks-to-cure-chat-membership-conflicts)).

</details>

4. **What happens if producers publish order events to a 32-partition event hub without a partition key?**

<details><summary>Answer</summary>

Events are assigned round robin, so an order and its cancellation can land in different partitions, read by consumers with different lag. The cancellation can then be processed first, leaving refunds stuck, because ordering only exists within a partition. Key by `orderId`: one order's events stay together and in order, while millions of orders still spread across all 32 partitions, so you keep the throughput ([Q446](#perf-m09/h-q446-thirty-two-partitions-deliver-cancellations-before-orders)).

</details>

5. **A group mandates Native AOT for every .NET service. For a long-running feed service and a scale-to-zero function, which build would you choose for each, and why?**

<details><summary>Answer</summary>

JIT for the feed service, AOT for the function. Native AOT gives up dynamic PGO, which Learn's .NET 8 notes put at about 15% on average, so a service that runs all day pays in extra nodes for a start-up it rarely makes. A function that starts thousands of times a day banks the start-up saving every time. Give long-running services ReadyToRun with tiered PGO, and settle bursty ones with a two-build benchmark ([Q422](#perf-m09/h-q422-native-aot-mandate-cuts-start-time-and-steady-state-throughput)).

</details>

6. **Like counts go backwards between refreshes on a sharded, replicated counter. Would you pay for strong consistency or settle for monotonic reads, and why?**

<details><summary>Answer</summary>

Monotonic reads. The dip comes from successive reads hitting replicas with different lag, so users need "never older than what I've already seen", not perfect freshness. A version token, such as Cosmos DB's session token, gives that at session-read cost, while strong reads cost twice the RUs and can't be used with multiple write regions. A count changing 20,000 times a second is stale on arrival anyway. Add client clamping and approximate counts for hot posts ([Q441](#perf-m09/h-q441-like-counts-go-backwards-between-refreshes)).

</details>

7. **A mobile journey makes 25 independent API calls, each under 500 ms 99.9% of the time. What share of journeys meets at least one slow call, and what per-call figure would give 99.9% of journeys?**

<details><summary>Answer</summary>

P(no slow call) = 0.999^25. ln(0.999) ≈ −0.0010005; times 25 is about −0.025, and e^−0.025 ≈ 0.9753. So about 2.5% of journeys, 1 in 40, meet a slow call: 25 times the per-call rate. For 99.9% of journeys, each call needs 0.999^(1/25), about 99.996%. That's unrealistic, so shorten or parallelise the journey instead ([Q428](#perf-m09/h-q428-fast-api-calls-but-four-percent-slow-journeys)).

</details>

8. **A card processor handles 4,000 authorisations a second. Each holds a database connection for 10 ms of work plus the fraud-score wait, which rises from 15 to 40 ms after a move to cheaper VMs. The pool holds 150 connections. What happens?**

<details><summary>Answer</summary>

Little's law: connections in use = rate × hold time. Before: 4,000 × 0.025 s = 100, two-thirds of the pool. After: 4,000 × 0.050 s = 200, more than the 150 available, so authorisations queue for connections and latency climbs towards timeouts. The database does no more useful work, but concurrency doubles and row locks are held twice as long. The cheaper VMs get paid for in database capacity ([Q432](#perf-m09/h-q432-cheaper-fraud-nodes-double-database-spend)).

</details>

> **Module 9 is complete.** The answers continue in [Module 10 answers](#perf-m10).

## Sources

- [Resolve last-page insert PAGELATCH_EX contention (methods 1-7)](https://learn.microsoft.com/en-us/troubleshoot/sql/database-engine/performance/resolve-pagelatch-ex-contention)
- [CREATE INDEX: OPTIMIZE_FOR_SEQUENTIAL_KEY applies to Azure SQL Database; sequential keys](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-index-transact-sql)
- [Azure SQL Database resource management: workers, sessions, transaction log rate governance](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-logical-server)
- [Control transaction durability (delayed durability and data-loss risk)](https://learn.microsoft.com/en-us/sql/relational-databases/logs/control-transaction-durability)
- [Service Bus prefetch: lock clock starts at prefetch, balancing prefetch and lock duration](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-prefetch)
- [Service Bus message transfers, locks and settlement (1-minute default, 5-minute maximum lock)](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement)
- [Service Bus dead-letter queues: max delivery count default 10](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [ServiceBusProcessorOptions.MaxConcurrentCalls (default 1)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusprocessoroptions.maxconcurrentcalls)
- [ServiceBusProcessorOptions class (PrefetchCount, MaxAutoLockRenewalDuration)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusprocessoroptions)
- [.NET runtime metrics (dotnet.monitor.lock_contentions, dotnet.gc.pause.time, .NET 9+)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-runtime)
- [FrozenDictionary (.NET 8 and later)](https://learn.microsoft.com/en-us/dotnet/api/system.collections.frozen.frozendictionary)
- [What are Azure availability zones (zone counts; no charge for inter-zone transfer in a region)](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview)
- [Azure bandwidth pricing FAQ (inter-region outbound transfer is charged)](https://azure.microsoft.com/en-us/pricing/details/bandwidth/)
- [Response compression in ASP.NET Core (small-file guidance, Fastest default level, HTTPS risk)](https://learn.microsoft.com/en-us/aspnet/core/performance/response-compression)
- [Azure Managed Redis modules: RedisBloom tiers and geo-replication limits](https://learn.microsoft.com/en-us/azure/redis/redis-modules)
- [WAF rate limiting for Azure Front Door (per-edge counts, groupings)](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit)
- [Large object heap: 85,000-byte threshold, reference-free arrays not traversed](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/large-object-heap)
- [Background garbage collection](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/background-gc)
- [GC latency modes (SustainedLowLatency)](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/latency)
- [GC configuration settings (DATAS default from .NET 9, high memory percent 90%, heap hard limit)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector)
- [HybridCache library in ASP.NET Core (L1 and L2, instance reuse)](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid)
- [Service Bus duplicate detection (send-side MessageId window)](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- [Redis: key eviction (LRU, LFU, policies, INFO stats)](https://redis.io/docs/latest/develop/reference/eviction/)
- [Azure Managed Redis: memory management best practices (default volatile-lru, 75% guidance)](https://learn.microsoft.com/en-us/azure/redis/best-practices-memory-management)
- [Azure Managed Redis: architecture (clustering, zones, scaling down not supported)](https://learn.microsoft.com/en-us/azure/redis/architecture)
- [Azure Managed Redis: configure (eviction policy setting)](https://learn.microsoft.com/en-us/azure/redis/configure)
- [Chrome: prerender and speculation rules (eagerness, limits, tags)](https://developer.chrome.com/docs/web-platform/prerender-pages)
- [MDN: Sec-Purpose header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Purpose)
- [ASP.NET Core support for Native AOT (feature compatibility)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/native-aot)
- [Native AOT deployment overview (no JIT, limitations)](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/)
- [Optimizing AOT deployments (OptimizationPreference)](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/optimizing)
- [ReadyToRun deployment overview (tiered compilation, size)](https://learn.microsoft.com/en-us/dotnet/core/deploying/ready-to-run)
- [Compilation config settings (tiered compilation, dynamic PGO)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/compilation)
- [What's new in .NET 8 runtime (dynamic PGO on by default)](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-8/runtime)
- [What's new in .NET 11 runtime (AOT baseline instruction set)](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-11/runtime)
- [System.Net metrics (.NET)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-system-net)
- [ASP.NET Core built-in HTTP metrics (Kestrel queues, request duration)](https://learn.microsoft.com/en-us/aspnet/core/metrics/http)
- [Prometheus query functions (histogram_quantile)](https://prometheus.io/docs/prometheus/latest/querying/functions/)
- [MDN: Navigator.sendBeacon (visibilitychange guidance)](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon)
- [web.dev: Web Vitals (thresholds, p75 guidance)](https://web.dev/articles/vitals)
- [Application Insights availability tests](https://learn.microsoft.com/en-us/azure/azure-monitor/app/availability)
- [Sampling in Application Insights with OpenTelemetry](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-sampling)
- [OpenTelemetry Collector tail sampling processor README](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md)
- [FCA: operational resilience](https://www.fca.org.uk/firms/operational-resilience)
- [DORA, Regulation (EU) 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj)
- [Add an Azure Spot node pool to an AKS cluster](https://learn.microsoft.com/azure/aks/spot-node-pool)
- [About Azure Spot Virtual Machines: eviction, notice, pricing and eviction history](https://learn.microsoft.com/azure/virtual-machines/spot-vms)
- [Configure node pools for node auto-provisioning: capacity type and weights](https://learn.microsoft.com/azure/aks/node-auto-provisioning-node-pools)
- [Overview of node auto-provisioning in AKS](https://learn.microsoft.com/azure/aks/node-auto-provisioning)
- [Single database vCore resource limits: max concurrent workers](https://learn.microsoft.com/azure/azure-sql/database/resource-limits-vcore-single-databases)
- [Azure Functions Flex Consumption plan: billing, always ready, regional quota](https://learn.microsoft.com/azure/azure-functions/flex-consumption-plan)
- [Estimating consumption-based costs in Azure Functions](https://learn.microsoft.com/azure/azure-functions/functions-consumption-costs)
- [Azure SQL Database elastic pools: when to pool and sizing formula](https://learn.microsoft.com/azure/azure-sql/database/elastic-pool-overview)
- [Azure network round-trip latency statistics](https://learn.microsoft.com/azure/networking/azure-network-latency)
- [Rolling four-hour average and sub-capacity charges](https://www.ibm.com/support/pages/are-you-using-right-4-hour-rolling-average)
- [z/OS group capacity and defined capacity soft capping](https://www.ibm.com/support/knowledgecenter/SSLTBW_2.1.0/com.ibm.zos.v2r1.ieaw100/grcap.htm)
- [Tailored Fit Pricing for IBM Z](https://www.ibm.com/support/z-content-solutions/tailored-fit-pricing)
- [Create and manage budgets: data latency, evaluation, action groups](https://learn.microsoft.com/azure/cost-management-billing/costs/tutorial-acm-create-budgets)
- [High availability for Azure Cache for Redis: asynchronous replication](https://learn.microsoft.com/azure/azure-cache-for-redis/cache-high-availability)
- [Failover and patching for Azure Managed Redis](https://learn.microsoft.com/azure/redis/failover)
- [Azure Cosmos DB consistency levels: session tokens, RU cost, latency](https://learn.microsoft.com/azure/cosmos-db/consistency-levels)
- [Azure Cosmos DB conflict resolution policies](https://learn.microsoft.com/azure/cosmos-db/conflict-resolution-policies)
- [Cosmos DB: database transactions and optimistic concurrency (ETag, if-match, HTTP 412)](https://learn.microsoft.com/en-us/azure/cosmos-db/database-transactions-optimistic-concurrency)
- [Cosmos DB: partial document update (Patch API, 10 operations, conditional patch, path-level conflict resolution)](https://learn.microsoft.com/en-us/azure/cosmos-db/partial-document-update)
- [Cosmos DB: service quotas and default limits (2 MB item, 20 GB and 10,000 RU/s per logical partition, 100-operation batch)](https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits)
- [Cosmos DB: request units (1 KB point read is 1 RU; item size and query shape drive RU)](https://learn.microsoft.com/en-us/azure/cosmos-db/request-units)
- [Cosmos DB overview (single-digit millisecond response times)](https://learn.microsoft.com/en-us/azure/cosmos-db/overview)
- [Event Hubs features (partition keys, round-robin without a key, partition increase only on Premium and Dedicated, key mapping changes)](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features)
- [CloudEvents partitioning extension (partitionkey)](https://github.com/cloudevents/spec/blob/main/cloudevents/extensions/partitioning.md)
- [APNs: communicating with APNs (apns-collapse-id, archived guide)](https://developer.apple.com/library/archive/documentation/NetworkingInternet/Conceptual/RemoteNotificationsPG/CommunicatingwithAPNs.html)
- [FCM: collapsible message types (collapse_key, four keys per device, no ordering guarantee)](https://firebase.google.com/docs/cloud-messaging/customize-messages/collapsible-message-types)
- [FCM HTTP v1 message reference (Android notification tag replaces a shown notification)](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages)
- [Speed of light in fibre and route length (about two-thirds of c)](https://blog.telegeography.com/the-speed-of-light-never-changes-except-when-it-does)
- [Dissecting latency in the internet's fibre infrastructure (about 204,000 km/s in fibre)](https://arxiv.org/abs/1811.10737)
- [Faceted navigation in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/search-faceted-navigation)
- [App Configuration: dynamic configuration in ASP.NET Core (30-second default refresh, cached values kept when refresh fails)](https://learn.microsoft.com/en-us/azure/azure-app-configuration/enable-dynamic-configuration-aspnet-core)
