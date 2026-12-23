---
title: Module 9 answers · Tricky and counter-intuitive performance questions (Q407–Q453)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 9 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering scaling paradoxes, optimisations that backfire, measurement traps, cost traps, correctness traps under load, and bar-raiser curveballs with a hidden assumption, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

This page answers 47 tricky questions where the obvious answer is often wrong. More threads can slow things, a saving can cost more, and a good number can hide a problem. Each answer helps you spot the hidden mistake before you act.

## Learning objectives

After reading this page, you'll be able to:

- Explain why more threads, copies or capacity can make a system slower.
- Spot optimisations and caches that backfire under real load.
- Recognise measurements that hide the slowest users.
- Judge cost savings by their effect on speed, sales and safety.
- Find the hidden assumption in a question before you answer it.

## In short

This page gives the full answers to Module 9 of the performance engineering interview questions. The examples come from banking, online shops (e-commerce) and social networks. They cover six topics:

- Scaling paradoxes: you add capacity, and the system gets slower.
- Optimisations (changes to make things faster) that make things worse.
- Measurement traps: the numbers mislead you.
- Cost traps.
- Correctness traps under load: wrong results when traffic is high.
- Bar-raiser curveballs: surprise questions with a hidden assumption. A bar-raiser is a very strict interviewer.

**All 47 answers are here: Q407–Q453.** 26 are at Solution Architect level and 21 at Enterprise Architect level. Each answer says which. The previous module is [Module 8 answers](#perf-m08). The next module continues in [Module 10 answers](#perf-m10). The titles are also listed in the [master index](#perf-index/h-module-9-tricky-and-counter-intuitive-performance-questions-q407-q453).

We checked product behaviour, defaults, limits, versions and dates in December 2026. We used Microsoft Learn and other official documents. The pages we used are listed under Sources.

- Some scenarios assume something that the documents do not confirm. The answer tells you when this happens.
- Anything we could not confirm is marked "check the current docs".
- Snippets marked "shape only" show the idea. They are not tested scripts.
- Times, volumes and ratios that are not in a scenario are illustrative (examples only).
- The only prices given are the ones in the scenarios.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The problem in a real system, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no technical words. Then an everyday scene that works the same way, and where that comparison fails. |
| **1. Root cause / core challenge** | The resource that fills up first, and the hidden limit or link between parts. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the guardrail (a check that stops it happening again). Enterprise Architect answers also say how to make it stick across teams: a standard, a way to pay, or rules. |
| **3. Key trade-offs** | What the fix costs. It ends with when the fix stops working. |
| **Edge cases and exceptions** | Unusual inputs, timing problems and platform exceptions that change the answer, and what to do about each. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example**. It does the sums with the scenario's numbers. Each section ends with a **mini-challenge** (a small test question). The page ends with a quiz of eight questions.

> **Interview tip:** Answer out loud before you read.
> - Spend 30 seconds naming the resource that fills up first, and give it a number.
> - Spend two minutes on the fix, step by step.
> - Spend 30 seconds on trade-offs.
>
> Interviewers notice when you ask for a bigger SKU (server size) before you name the real limit.

## More capacity, slower system: concurrency and scaling paradoxes (Q407–Q414)

### Q407. Sixty-four reconciliation workers finish later than sixteen

> **Scenario.** A bank's nightly card matching job inserts 90 million matched rows into one Azure SQL table whose key always increases. To finish sooner, the team raised parallel workers from 16 to 64. The job now takes 2 hours 50 minutes instead of 2 hours, database CPU is 45%. The top wait is on page latches (short locks on data pages). The database admin wants a bigger size. Why did more workers make the job slower, and what would you change before buying more capacity?

> **The idea:** If every new row goes to the same page, all workers queue for it. More workers then mean a longer queue.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every night, a job records which card transactions match. It must finish before the morning. The team added four times as many workers, and it finished 50 minutes later. During this time, the database was more than half idle. A bigger database would cost money every night, and it might make the job even slower.

**The everyday analogy:** think of a wedding where every guest must sign one open page of the guest book. With 16 guests in the queue, the pen moves quickly from person to person. With 64 guests around the table, people push each other. They pass the pen back and forth and wait for the page to dry. So fewer names get written each minute. A bigger hall does not help. Opening the book at several pages does help.

Where the analogy fails: the database does not just make the extra guests wait in a line. Each one keeps spinning and retrying to get the page. So the crowd itself wastes time.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think the job needs more capacity. In fact, it is queuing for one 8 KB page that every insert must write.

The table has a clustered key (the key that sets the row order) on an identity column that always goes up. So every new row goes to the **last page of the B-tree** (the tree structure of the index).

- Each insert takes an exclusive page latch (`PAGELATCH_EX`) on that one page in memory. A latch is a short internal lock.
- Learn calls this last-page insert contention (many writers fighting for the last page). It says this usually shows up on servers with 16 or more CPUs.
- The extra 48 workers added no insert capacity. They only added more sessions fighting for one latch.

Check it with the scenario's numbers. Little's law says: items in progress = rate × time each one takes.

| Workers | Duration | Rows a second | Time per row in progress (Little's law) |
|---|---|---|---|
| 16 | 7,200 s | 12,500 | 16 ÷ 12,500 = 1.3 ms |
| 64 | 10,200 s | about 8,800 | 64 ÷ 8,800 = 7.3 ms |

Throughput (rows done each second) fell by 29%. Each row now spends about 6 ms more waiting for the page. CPU is at 45%, so the database is not limited by processing power.

A bigger tier adds cores. More cores let more sessions hit that page at once. So the DBA's fix can make things worse.

**How to prove it:**

1. While the job runs, check `sys.dm_exec_requests` many times for `PAGELATCH_EX`.
2. Look for many sessions waiting on the same `wait_resource` (`db:file:page`). That is the clear sign.
3. Run the job with 8, 16, 24 and 32 workers, and plot rows a second.
4. The line goes up to a peak and then falls. This is the normal shape when workers fight each other.

**2. Production architectural fix**

1. **Tonight: go back to the best number of workers.** Use the number where the test peaks (probably about 16). It costs nothing and gives you the 2-hour run again.
2. **Turn on the sequential-key optimisation.** Learn lists `OPTIMIZE_FOR_SEQUENTIAL_KEY` as the first fix. It works on Azure SQL Database, and it is off by default.

```sql
-- shape only - check the current docs
ALTER INDEX PK_CardMatch ON dbo.CardMatch
  SET (OPTIMIZE_FOR_SEQUENTIAL_KEY = ON);

SELECT wait_type, COUNT(*) AS sessions, MAX(wait_time) AS max_ms
FROM sys.dm_exec_requests
WHERE wait_type LIKE 'PAGELATCH%' OR wait_type LIKE '%LOG_RATE%'
GROUP BY wait_type;
```

3. **Insert fewer, bigger batches.** Inserting one row at a time takes the latch once for every row. Use `SqlBulkCopy` or table-valued parameters. Send batches of thousands of rows (illustrative: 5,000). Then each latch hold writes a full page of rows.
4. **If the latch is still the main wait, spread out where rows are inserted.** Learn gives other methods:
   - Make the identity a nonclustered primary key, and cluster on a business key such as `(SettlementDate, MerchantId, Id)`.
   - Or put a hash bucket first in the key (`Id % 16`). This splits rows into 16 groups.
   - Learn advises against a random GUID as the first key column. It splits pages and leaves them half empty.
5. **Then look for the next limit.** Without the latch, the job may hit Azure SQL's **transaction log rate governance** (a cap on log writes per second). You see it as `LOG_RATE_GOVERNOR` waits. The cap depends on the service tier. *At that point*, buying a bigger tier makes sense. Loading temporary data into `tempdb` first also makes sense.
6. **Guardrail.** Choose the number of workers by measuring, not by guessing. Record rows a second for each run. Send an alert when it falls by more than 10% (illustrative).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Back to 16 workers | Instant, free | The limit stays at 12,500 rows a second |
| `OPTIMIZE_FOR_SEQUENTIAL_KEY` | One statement, no schema change | Helps throughput. Does not remove the busy page |
| Bulk batches | The latch is taken far less often | Code must handle retries and half-done batches |
| New key or hash bucket | Removes the busy page | Range scans by `Id` get slower. Migration takes work |
| Bigger tier | More log rate and CPU | Does not help the latch. You pay every month |

**Where this stops working:** after inserts are batched and spread out, the limit becomes the log rate of the tier. Then more workers and a bigger tier really do help. So measure `LOG_RATE_GOVERNOR` before you refuse the upgrade.

**Edge cases and exceptions:**

- **Hash buckets break "latest rows" queries.** A report that reads `ORDER BY Id DESC` now has to read 16 ranges. Keep a nonclustered index on `Id` for those reads, and test what it costs on inserts.
- **A nonclustered index can have the same busy page.** An index that starts with `GETDATE()` or `CreatedAt` has its own last page. Learn says this problem can happen on nonclustered indexes too. So check every index, not only the clustered key.
- **A retry after a failed batch can insert rows twice.** A worker may time out in the middle of a batch and try again. Put a unique key on the source transaction ID. Then the database rejects the copy.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop the clustered index and load into a heap?
>
> **Quick answer:** A heap (a table with no clustered index) has no last B-tree page. But inserts still compete to get new pages, and the matching queries that follow can no longer read rows in order. It is a sensible way to stage data: load a heap in parallel, then build the index once at the end. Check that the index build fits inside the time window.

> 🔗 **Go deeper:** [Q156. Nightly price import hits the log-rate ceiling](#perf-m03/h-q156-nightly-price-import-hits-the-log-rate-ceiling) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q408. Four-times-larger VMs serve fewer requests per core

> **Scenario.** A marketplace moved its product service from 16-core to 64-core VMs to use fewer nodes. Each big VM handles only 2.3 times the traffic of a small one, p99 rose from 70 to 190 ms, and CPU never goes above 60%. Profiling shows threads queuing on one lock that protects the price cache inside the app. The team plans to raise a support ticket about the new VM size. What really limits scale, and how do you choose between fixing the lock and returning to smaller VMs?

> **The idea:** Work that must run one at a time limits the speed-up from more cores. One shared lock can do this.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the team replaced many small servers with fewer big ones. They expected each big one to do four times the work. It does only a little more than twice as much, and product pages got slower. The servers are fine. The code makes every request wait in line for one shared thing.

**The everyday analogy:** a restaurant moves from a kitchen with 16 cooks to one with 64. But there is still only one spice box with one lid, and every dish needs some spice. With 16 cooks, two rarely need the box at the same time. With 64 cooks, they stand in a queue for it while their pans wait. Four small kitchens, each with its own spice box, would cook more.

Where the analogy fails: in software, every cook can get a free copy of the spice box for reading, because prices rarely change. Real spices cannot be copied for free.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think "bigger VM, less work per core" is a hardware fault. In fact, it is **Amdahl's law** acting on one lock.

Amdahl's law in simple words:

- Some fraction *s* of each request's work must run one at a time.
- Then the speed-up on *N* cores is 1 ÷ (*s* + (1 − *s*) ÷ *N*).
- The speed-up can never be more than 1 ÷ *s*.

Apply it to the scenario:

- Ideal: 64 ÷ 16 = 4× the traffic. Seen: 2.3×. So each core does 2.3 ÷ 4 = 58% of the work it did before.
- Solve speed-up(64) ÷ speed-up(16) = 2.3. This gives *s* ≈ **2%**.
- Check: speed-up(16) = 1 ÷ (0.02 + 0.98 ÷ 16) ≈ 12.3.
- speed-up(64) = 1 ÷ (0.02 + 0.98 ÷ 64) ≈ 28.3.
- 28.3 ÷ 12.3 ≈ 2.3. It matches.
- So each request spends about 2% of its time holding the price-cache lock. This means **no VM of any size can give more than about 50 cores' worth** of this service in one process.

CPU stops at 60% because threads are asleep, waiting for the lock. They are not computing. p99 (99% of requests are faster than this) goes up from 70 to 190 ms. The lock works like one queue with one server.

As it gets close to 100% busy, waiting times grow very fast. More cores in one process push it towards that point.

Big VMs can also span NUMA nodes (groups of CPU and memory). Then the lock's memory has to travel between CPU sockets, so each hold takes longer. Check the VM size's layout.

**How to prove it:**

- `dotnet.monitor.lock_contentions` (System.Runtime meter, .NET 9 and later) goes up with load.
- A `dotnet-trace` contention view points at the cache's `lock`.
- Test one 64-core VM with 16, 32, 48 and 64 cores' worth of load, then fit the curve.

**2. Production architectural fix**

1. **Reduce the harm now: run more processes on each big VM, or go back to small VMs.** Four pods of 16 cores on a 64-core node have four separate locks. So the node gets back close to 4× at once. This also proves your diagnosis.
2. **Fix the lock. A price cache is mostly read, so readers should not lock at all.** Build a snapshot that never changes, and swap it in one step. Readers just read the current one.

```csharp
// shape only - check the current docs
private volatile FrozenDictionary<string, Price> _prices
    = FrozenDictionary<string, Price>.Empty;

public Price? Get(string sku) =>
    _prices.TryGetValue(sku, out var p) ? p : null;   // no lock

public void Refresh(IEnumerable<KeyValuePair<string, Price>> all) =>
    _prices = all.ToFrozenDictionary();               // one writer
```

   `FrozenDictionary` (.NET 8 and later) takes longer to build, and is made for fast reads. If prices change per SKU (product code) every second, do not rebuild it. Use `ConcurrentDictionary` and update one key at a time.

3. **Then choose the VM size by cost and failure impact, not habit.** When *s* is close to zero, compare 16-core and 64-core nodes on two things:
   - Cost per 1,000 requests at the target p99.
   - How much capacity you lose when one VM fails (1 of N nodes).
4. **Guardrail.** Add a scaling test to CI (the automatic build pipeline). Throughput at 4, 8, 16 and 32 threads must stay above 85% of linear (illustrative). Linear means double the threads gives double the work. Then a new lock on the busy code path fails the build, not the sale.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Back to 16-core VMs | Works at once, already proven | Four times the nodes to patch. More connections to Redis and databases |
| Several pods per 64-core VM | Keeps fewer VMs | Each process has the same limit. More pods to place |
| Snapshot with no lock | Removes the limit | Cost of rebuilding the snapshot. Data is a little old between swaps |
| `ConcurrentDictionary` | Updates one item at a time | Each read costs more than with a frozen map |

**Where this stops working:** the cache may change so often (thousands of updates a second) that rebuilding snapshots costs more CPU than the readers save. Then update single keys, or split the cache into shards (parts) by SKU hash, each with its own small lock.

**Edge cases and exceptions:**

- **A lock you cannot see.** After you remove the cache lock, another one-at-a-time point may appear. It could be a logging output, a shared `Random`, or a static `HttpClient` handler. Run the contention trace again after every fix.
- **Readers with an old snapshot.** A request that read the old map during a swap uses the old price. That is fine for showing a price. But the checkout price must come from the official pricing service, not the cache.
- **Server GC on 64 cores.** Server GC (the .NET memory cleaner mode for servers) creates one heap (memory area) per core by default. So memory per pod jumps on a big VM. DATAS (on by default since .NET 9) changes the number of heaps to fit. Check it is on before you set memory requests.

#### Follow-up question and quick answer

> **Follow-up:** The fix is in. Should you still stay on 64-core VMs?
>
> **Quick answer:** Only if the numbers support it. Compare cost per 1,000 requests at the p99 target, and the capacity lost when one VM fails. Losing one of 10 big VMs removes 10% of capacity. Losing one of 40 small ones removes 2.5%. Pick the size where spare capacity for one failure costs least.

> 🔗 **Go deeper:** [Q345. Recalculation threads beyond sixteen slow the job](#perf-m07/h-q345-recalculation-threads-beyond-sixteen-slow-the-job) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q409. Eight times more thumbnail threads, fewer thumbnails

> **Scenario.** A photo-sharing app resizes uploads with a group of worker threads on 8-vCPU nodes. To clear an evening backlog, an engineer raised each worker's threads from 8 to 64. Throughput fell from 1,900 to 1,500 images a second per node, p99 per image doubled and memory use tripled, while CPU shows 100%. The engineer says the nodes are too small. Explain what the extra threads did to CPU-heavy work, how you would size the thread group and how you would prove the right number.

> **The idea:** Once the processors are full, more threads can't do more work. They add the cost of switching and use more memory.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** making photos smaller is pure calculation, and each server has eight processors. Telling a server to work on 64 photos at once did not add processors. It only made them switch between photos. The waiting pile took longer to clear, and each photo waited longer.

**The everyday analogy:** a tailor shop has eight sewing machines. The owner hires 64 tailors to finish the Diwali orders. Now the tailors swap seats every few minutes. Each time, they thread the needle again, find their place in the clothes, and leave half-done work on every table. Eight machines still sew at most eight pieces at a time, and all the swapping takes away sewing time.

Where the analogy fails: real tailors get tired, but threads do not. However, each thread keeps a half-opened photo in memory. That is why memory went up three times.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you see 100% CPU and think "the node is too small". In fact, the CPU was already full with 8 threads. The extra 56 threads only added the cost of switching between them.

Work it out:

- With 8 threads: 8 vCPUs ÷ 1,900 images a second = **4.2 ms of CPU per image**. The cores were already full.
- With 64 threads: throughput fell by 21% (1,900 to 1,500). So each image now costs 8 ÷ 1,500 = **5.3 ms of CPU**.
- That is about 1.1 ms of extra CPU per image. So a fifth of all CPU is now wasted.
- Little's law: items in a system = arrival rate × time in system. So 64 ÷ 1,500 = **43 ms** in the pool per image.
- Before, it was 8 ÷ 1,900 = 4.2 ms.

Each image now shares a core with seven other images, so it takes about eight times longer on the clock. p99 only doubled, because large images were already the slowest. Small images suffered most.

Where the 1.1 ms goes:

1. **Context switches** (the CPU changing from one thread to another). The operating system shares 8 cores between 64 ready threads in short turns. Each switch is cheap, but it happens all the time.
2. **Cache thrashing** (the CPU's fast memory keeps being overwritten). An opened photo is several megabytes. 8 photos fit in the CPU caches much better than 64. Every switch pushes out another image's pixels, so cores wait for main memory.
3. **Memory and GC.** 64 image buffers instead of 8 use three times the memory. More memory is allocated, so the garbage collector (GC, the automatic memory cleaner) runs more often.
4. **Possible parallel work inside parallel work.** Some image libraries already use several threads internally. If 64 threads each start more, there are far too many threads. Check your library's settings.

**How to prove it:** test different thread counts on one node with the same fixed set of images: 4, 6, 8, 10, 12, 16 and 32 threads. Record images a second, p99 and memory. Throughput is highest at or just above the number of vCPUs.

Above that, throughput falls and p99 goes up. Also compare forced context switches per second at 8 and 64 threads (use `pidstat -w` on the node).

**2. Production architectural fix**

1. **Now: set the CPU stage back to 8 threads per node.** This alone gives 1,900 images a second again.
2. **Separate I/O from CPU.** I/O means input and output, such as network transfers. Downloading the original and uploading thumbnails is mostly waiting, not calculating. Do it with async I/O (waiting without blocking a thread). Feed a CPU pool, sized to the number of cores, through a channel (a queue in memory) with a size limit:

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

   The size limit gives backpressure (telling the sender to slow down). When the CPU pool is busy, the downloader waits. It does not pile opened images into memory.

3. **To clear a backlog, add nodes, not threads.** Scale the workers by queue length with KEDA (a Kubernetes autoscaling tool). Illustrative: a backlog of 3 million images over 20 nodes at 1,900 a second each is 3,000,000 ÷ 38,000 ≈ 79 seconds.
4. **Make the container size match the pool.** If the pod's CPU limit is below 8, the kernel slows it down (throttling). Set the CPU request and the thread count from the same value.
5. **Guardrail.** Keep the thread-count test as a benchmark in CI. Fail it if the chosen number of threads is more than 10% below the peak (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Threads = vCPUs | Highest throughput, small memory | One slow image blocks a core |
| Threads a little above vCPUs | Covers short I/O waits or page faults | You find the number by testing, not by a formula |
| Separate I/O stage | CPUs stay busy during downloads | Two pools and a channel to run |
| More nodes | Backlog clears faster in proportion | Cost while they run. New nodes are slow to start |

**Where this stops working:** the right pool size can be higher than the number of cores. This happens if resizing moves to a GPU (graphics processor), or the library does a lot of I/O (for example, reading from slow storage). Only a test will tell you how much higher.

**Edge cases and exceptions:**

- **One huge panorama photo.** A 200-megapixel upload can keep a core busy for seconds. Send images above a size limit to a separate queue, so they do not block the other thumbnails.
- **Hyper-threading.** 8 vCPUs may be only 4 real cores with two hardware threads each. Heavy pixel work often gains little from the second thread. So the best number may be below 8.
- **A pool sized from the host, not the container.** Current .NET versions set `Environment.ProcessorCount` from the container's CPU limit (check your runtime version). Other runtimes and native libraries may read the host's core count instead. Read the number your app actually sees, and log it at start-up.

#### Follow-up question and quick answer

> **Follow-up:** Would async/await fix this?
>
> **Quick answer:** No. Async frees a thread while it waits for I/O. Resizing never waits; it calculates. Async helps the download and upload steps around the CPU pool, and you should use it there. The CPU stage still wants one busy thread per core.

> 🔗 **Go deeper:** [Q345. Recalculation threads beyond sixteen slow the job](#perf-m07/h-q345-recalculation-threads-beyond-sixteen-slow-the-job) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q410. More order consumers and more redeliveries

> **Scenario.** A shop processes orders from a Service Bus queue in peek-lock mode (a message is locked while handled). Before a sale, it raised consumers from 10 to 60, each prefetching (taking in advance) 500 messages, expecting six times the throughput. Instead, finished orders per minute fell 15%, redelivery rose sharply and some orders were processed twice. Each order takes about 400 ms. Why did more consumers slow the queue, and how do you size prefetch, lock time and consumer count together?

> **The idea:** Prefetched messages start their lock time while they wait. Too many of them expire and get delivered again.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** each order server takes 500 orders at once and reserves them. But the reservation ends before the server finishes the pile. The unfinished orders go back to the queue. Another server takes them, and both servers process the same order. Adding servers made the piles bigger and wasted more work.

**The everyday analogy:** in a busy library, each reader can reserve 500 books, and a reservation ends after one hour. A reader who finishes 120 an hour loses most of the pile. Those books go back to the shelf, another reader reserves them, and some are read twice. With sixty readers each holding 500 books, it gets worse.

Where the analogy fails: a lost library reservation wastes nothing. A lost order lock can mean that a customer is charged twice or a parcel is sent twice.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you expect "six times the consumers, six times the throughput". But three settings work together as one equation, and adding instances made things worse. The settings are:

- Prefetch: how many messages are fetched early.
- Lock duration: how long a message is reserved.
- Handler concurrency: how many messages are processed at the same time.

Learn's advice on prefetch is clear:

- In peek-lock mode (reserve a message, then confirm it), prefetched messages are locked while they wait in the local buffer.
- **The lock timer starts when the message is prefetched.**
- If the lock ends while the message is still in the buffer, it is treated as abandoned. It is delivered again, and its delivery count goes up.
- The lock duration must be at least longer than the time to process the whole buffer plus one message.
- The default lock is 1 minute. The maximum is 5.

The buffer equation, for each instance: **time a message waits = prefetch × handling time ÷ concurrency**.

- The processor's default `MaxConcurrentCalls` is 1. Then: 500 × 0.4 s = **200 s**. That is more than three times a 60-second lock. Almost every message would expire. So the team must already use higher concurrency.
- With 4 handlers at once per instance (illustrative): 500 × 0.4 ÷ 4 = **50 s**. That just fits a 60-second lock with 10 instances.
- Sixty instances send six times the load to the same order database and payment service. Say handling becomes only 20% slower, at 480 ms. Then the wait is 500 × 0.48 ÷ 4 = **60 s**. Now the last messages in every buffer expire.

Then the problem feeds itself:

- Expired messages are delivered and processed again.
- The first handler's `Complete` call fails, because it lost the lock.
- The double work makes handling even slower.
- Also, 60 × 500 = **30,000 orders** sit locked in buffers, where free instances cannot get them.

So fewer orders are finished, even though more work is done.

**How to prove it:** compare these before and after the change:

- How many times messages were delivered.
- The number of lost-lock errors.
- How long each handler takes.
- The time from joining the queue to the handler starting. For redelivered messages, this is longer than the lock duration.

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

1. **Now: reduce prefetch, not instances.** Set prefetch to about twice the handler concurrency (4 handlers, prefetch 8). Prefetch only hides the network trip to fetch a message. That is a few milliseconds, compared with 400 ms of work. So a large buffer gives almost nothing.
2. **Choose the number of instances from the slowest part, using Little's law** (handlers at once = throughput × handling time).
   - For a target of 300 orders a second (illustrative): 300 × 0.4 = **120 handlers at once**.
   - For example, 30 instances × 4.
   - Then check that the order database can serve 300 orders a second. If it cannot, more handlers only make its queue longer.
3. **Set the lock duration with spare time, and renew it for slow orders.**
   - Keep the lock well above prefetch × handling time ÷ concurrency. Here 8 × 0.4 ÷ 4 = 0.8 s, so a lock of 30-60 seconds gives plenty of room.
   - Set `MaxAutoLockRenewalDuration` to cover slow orders.
   - Renewal does not help messages still waiting in the buffer. That is why prefetch must stay small.
4. **Make the handler idempotent** (running it twice has the same effect as once).
   - Use the order ID as `MessageId`.
   - Save processed IDs under a unique constraint, in the same transaction as the real change.
   - Service Bus duplicate detection only removes repeated *sends* with the same `MessageId` in its time window. It does nothing about redelivery after a lost lock.
5. **Guardrail.** Alert when more than 1% of messages (illustrative) have a delivery count above 1. Scale on queue length, with a maximum number of instances based on what the services behind it can handle.

**3. Key trade-offs**

| Setting | Higher value | Lower value |
|---|---|---|
| Prefetch | Fewer network trips to receive | Less hoarding, fewer expired locks |
| Lock duration | Slow handlers still finish | Messages from a crashed instance come back sooner |
| Instance count | More work in parallel | Less load on shared services behind |

**Where this stops working:** if handlers take less than a millisecond, most time goes on network trips, and a large prefetch is correct. Learn says this for cheap processing. The equation is still true. It just allows a much bigger buffer.

**Edge cases and exceptions:**

- **Abandoned messages change the order.** With prefetch on, an abandoned message is fetched again and put at the end of the local buffer. So the handler sees orders in the wrong sequence. If order matters for each customer, use sessions (groups of messages handled in order).
- **Bad orders hit the delivery limit quickly.** The default maximum delivery count is 10. Expiring locks push the counts up, so good orders can end up in the dead-letter queue (a queue for failed messages). Watch for `MaxDeliveryCountExceeded`, and send those messages again after the fix.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set the lock to the 5-minute maximum and keep prefetch at 500?
>
> **Quick answer:** That hides the expiry, but 30,000 orders stay locked in buffers where nobody else can get them. When an instance crashes, its 500 orders wait up to 5 minutes before anyone can process them. During a sale, customers see that delay. A small prefetch fixes the cause. A long lock only moves the problem to the moment of failure.

> 🔗 **Go deeper:** [Q253. Prefetch 500 and locks that expire unseen](#sa-m06/h-q253-prefetch-500-and-locks-that-expire-unseen) · [Q63. Queue-depth autoscaling overruns a core banking ceiling](#perf-m02/h-q63-queue-depth-autoscaling-overruns-a-core-banking-ceiling)

### Q411. Multithreading order validation raised p99.9 fourfold

> **Scenario.** A brokerage's order-checking step ran on one thread, one order after another, with a p99.9 of 40 microseconds. To handle twice the orders, the team spread it over four threads that share position data behind a lock. Throughput rose only 30%, and p99.9 rose to 160 microseconds with frequent jumps. The team now wants eight threads. What went wrong, and how would you scale the checks without threads sharing data that changes?

> **The idea:** Threads that share changing data must take turns. Give each thread its own data so they don't wait.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before an order goes to the market, a fast check confirms that the client can pay for it. One worker did this very quickly. Four workers that share one record of positions (what each client holds) mostly wait for each other. Some orders now wait four times longer. Eight workers would wait even more.

**The everyday analogy:** a bank counter has one cashier with one account book. To serve more customers, the manager adds three cashiers but keeps only one book. So they pass the book back and forth. Sometimes the cashier with the book answers the phone, and three others stand and wait. If each cashier has their own book for their own customers, they never need to share.

Where the analogy fails: some limits, such as the whole firm's credit limit, really do cover every customer. So one shared number remains. You have to split that number too, not only the books.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think more threads mean more capacity. But most of the work goes one at a time through one lock.

Amdahl's law explains both numbers. Speed-up on *N* threads = 1 ÷ (*s* + (1 − *s*) ÷ *N*). Here *s* is the share of work that must run one at a time.

- Four threads gave 1.3×. Solving 1 ÷ (*s* + (1 − *s*) ÷ 4) = 1.3 gives *s* ≈ **0.69**. So about 69% of the real work, including passing the lock around, runs one thread at a time.
- Eight threads would give 1 ÷ (0.69 + 0.31 ÷ 8) ≈ **1.37×**. The order flow needs 2×.

The slowest requests (the tail) got worse for three reasons. All three come from sharing:

1. **Passing the lock.** When many threads want the lock, a waiting thread may go to sleep. Waking it costs from a few to tens of microseconds (illustrative). You only have 40 microseconds, so one handover is a big part of it.
2. **The lock holder is paused.** The operating system may pause the thread that holds the lock. Then every other thread waits for a whole time slice, often milliseconds. These are the "frequent spikes".
3. **Cache-line ping-pong.** Four cores write the position data, so it moves between their CPU caches on every update. Each access is slower than with one thread.

**How to prove it:**

- Record a latency histogram for each stage (for example with HdrHistogram). Use a load generator that sends at a fixed rate, so slow orders do not hide the queued ones.
- Count lock contention.
- Compare the time of each spike with operating system data. It shows that the lock holder was paused.

**2. Production architectural fix**

1. **Stay at four threads. Do not go to eight.** The maths says eight gives only about 5% more.
2. **Split the position data so each thread owns its own part.** This is the single-writer principle: only one thread writes each piece of data.
   - Send each order to one of *N* partitions, using a hash of its account.
   - Each partition has its own thread, its own positions and its own input queue.
   - Nothing is shared, so nothing is locked.
   - Orders for one account stay in order, because they always reach the same thread.

```text
  gateway --> router: hash(account) mod 4
    |-> q0 -> thread 0: accounts A..   (own state)
    |-> q1 -> thread 1: accounts B..   (own state)
    |-> q2 -> thread 2: accounts C..   (own state)
    '-> q3 -> thread 3: accounts D..   (own state)
  firm limit: split into 4 allowances, coordinator
  tops up a partition that runs low (rare path)
```

3. **Split firm-wide limits into shares.** Some checks cover the whole firm (firm credit, desk exposure). They cannot live in one partition.
   - Give each partition a share of the limit, for example a quarter each.
   - A coordinator moves shares between partitions in the background when one runs low.
   - The main path has no lock. Only the rare top-up needs coordination.
   - A partition that cannot get more share rejects the order, to be safe.
4. **Make each thread's timing steady.**
   - Put ring buffers (fixed-size queues) between the router and the partitions, with one writer and one reader each.
   - Give each partition thread its own core.
   - Let it spin (keep checking) instead of sleeping.
   - Do not allocate memory on the main path, so the garbage collector has nothing to do.
5. **Guardrail.** A CI benchmark records throughput and p99.9 for each number of partitions. If someone adds shared data to the main path, the line goes flat and you see it.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Partition by account | Scales almost in a straight line, no locks | One extra hop in the router. Moving partitions must be planned |
| Limit shares | Firm checks stay off the main path | A partition can reject while another still has room |
| Pinned, spinning threads | No wake-up delay | The cores use power even when there is no work |
| Eight threads with the lock | No redesign | About 1.37×, and a worse tail |

**Where this stops working:** one account alone may send more orders than one core can check. An example is one market maker (a firm that trades all the time) with 40% of the orders. Then split that account's checks by instrument (the thing traded), each with its own share. Or give it its own faster path.

**Edge cases and exceptions:**

- **Uneven hashing.** Four partitions do not mean four equal loads. If the top 10 accounts land on one partition, it fills up first. Place the heavy accounts by hand, and hash the rest.
- **Shares run out at market open.** A sudden burst can use up one partition's share before the coordinator reacts. Set the top-up size from the traffic in the first minute. Alert when top-ups become slow.
- **Orders across many accounts.** A block order (one big order split across many sub-accounts) touches several partitions. Send it to a coordinator path that reserves each partition's part one after another. Accept that this is slower.

#### Follow-up question and quick answer

> **Follow-up:** A risk officer asks: if partitions check on their own, how can you promise that the firm limit is never passed?
>
> **Quick answer:** Each partition can only spend its own share. All the shares added together are never more than the firm limit, so the total cannot go over it. The coordinator moves unused share between partitions. It never creates new limit. The cost is that some orders are sometimes rejected to be safe. Measure these and report them.

> 🔗 **Go deeper:** [Q20. Payroll funding account locks up salary day](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day) · [5. Avoiding garbage-collection pauses in .NET](#fin-matching-engine/h-5-avoiding-garbage-collection-pauses-in-net)

### Q412. Six-replica minimum splits caches and raises conflicts

> **Scenario.** A banking group's resilience rule requires every most important service to run at least six copies across zones. A customer-limits service that keeps account data in its own memory cache went from two copies to six. Its cache hit ratio fell from 90% to 55%, database reads tripled, and clashes on limit updates (optimistic-concurrency conflicts) rose five times. So p99 rose from 30 to 140 ms. The rule's owners say resilience cannot cost speed. How do you settle this, and should the rule change?

> **The idea:** More copies mean each one sees fewer requests. So an in-memory cache hits less often and updates clash more.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a company-wide rule says important services must run six copies, so that losing a data centre cannot stop them. One service kept its own private memory of customer limits inside each copy. So six copies meant six separate memories, each half empty, that often disagreed. Customers now wait longer, and the database works harder.

**The everyday analogy:** a building society (a kind of bank) opens six counters instead of two. Each clerk keeps their own box of customer cards. A customer who goes to a different counter each time is not in the box, so the clerk phones head office. When one clerk updates a card, the other five still have the old one, and their next update is refused.

Where the analogy fails: in software, you can send each customer to the same counter every time. Real people in a queue would not like that.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think "six replicas give free safety". The company rule counts copies. But the service was designed with the idea that each copy sees most of the traffic.

There are two causes, both with simple maths:

- **Hit ratio** (how often the cache has the answer).
  - With random load balancing, each replica now sees one sixth of each account's requests, not one half. So an entry is three times more likely to expire before it is used again.
  - Each replica also caches the same accounts. So you only get one sixth of the cache space you pay for.
  - Misses per 100 requests went from 10 to 45.
  - Some database reads never depended on the cache, because updates read the row too. So it makes sense that total reads tripled, not rose 4.5 times.
- **Conflicts.**
  - An update to a limit writes the database and refreshes only the local cache.
  - With two replicas, one other copy is left old. With six, **five** are old.
  - The next update from an old replica carries an old version. It fails the optimistic concurrency check (a check that nobody else changed the row).
  - Five old copies instead of one matches the **fivefold** rise in conflicts.

p99 went from 30 to 140 ms, because more requests read the database, and failed updates try again.

**How to prove it:**

- Check the hit ratio and the number of different accounts cached on each replica.
- Split the conflict rate by whether the read came from the cache.
- Test with six replicas and account affinity turned on (each account always goes to the same replica).

**2. Production architectural fix**

1. **Now: read the version from the database when you update.** A limit update should never trust a cached version. This alone removes most conflicts. The cost is one indexed read for each update.
2. **Give each account one owner replica.**
   - Route by consistent hash of the account ID, for example with a mesh or gateway hash on a header.
   - Each replica then holds one sixth of the accounts and serves all their traffic.
   - The hit ratio goes back above 90%, because nothing is stored twice.
   - Each account has one writer, so conflicts almost disappear.
   - If a replica is lost, consistent hashing moves only its sixth of the accounts.
3. **Or move the data out of the process.** Use a shared cache (Azure Managed Redis) with a small, short-lived cache inside each process. Then there is one copy of the truth. Choose this when you cannot route by account.
4. **Fix the company rule, not only this service.**
   - State the result you want, not the number of copies: "survives the loss of one zone at peak load with p99 within SLO". A zone is a separate data centre site. SLO means the agreed service target.
   - Six replicas across three zones is one way to do it. A service with affinity, or with data kept outside, does it with fewer side effects.
   - Add one more rule for services that keep data in their process. Before adding copies, they must say how they use affinity or a shared cache.
5. **Governance (who decides).**
   - The architecture review board owns the resilience rule.
   - Change it through the board, with the platform team and two or three owners of tier-one (most important) services.
   - For each service, measure: the zone-loss drill result, p99 at peak, cache hit ratio and conflict rate. Report every three months.

**The enterprise lever** (what makes the change happen across the company): the rule has a real cost. Here it was about 110 ms of p99 and three times the database reads, for this one service. Show that cost. Then the board chooses between safety and speed knowing the facts, not just by order.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Version read on update | Conflicts fall at once | One extra read per update |
| Account-affinity routing | Good hit ratio and one writer again | Busy accounts load one replica. Accounts move when you scale |
| Shared cache | One copy, any replica can serve | One network hop. Another layer to run |
| Rule based on results | Fits each service's design | Harder to check than a replica count |

**Where this stops working:** affinity fails when one account is so busy that it overloads its owner replica. An example is a company customer with thousands of cards. That account needs its own split counters, or the shared-cache design.

**Edge cases and exceptions:**

- **Losing a zone with affinity.** A third of the accounts move to new owners with empty caches. Warm the caches (fill them early) when ownership changes. Or accept a short burst of database reads, and make the database big enough for it.
- **Rolling deployments.** Every restarted replica loses its cache. With six replicas, one deploy gives six cold-cache moments. Add a new pod before removing an old one, and warm its share before it takes traffic.
- **Reading your own change from another channel.** A customer raises a limit in the app and pays by card right away. Two services may be involved. The payment approval path must read limits from the owner or the database, never from an old copy.

#### Follow-up question and quick answer

> **Follow-up:** The owners of the rule ask for one rule that works for all 300 tier-one services. What is it?
>
> **Quick answer:** "Survive the loss of one zone at peak without breaking the service's SLO, and prove it with a drill every three months." Each team then chooses its replica count, and the choice is checked against this test. Services that keep data must show how it still works when they add copies. This incident should have made someone ask that question.

> 🔗 **Go deeper:** [Consistent hashing, step by step](#sd-replication-sharding/h-consistent-hashing-step-by-step) · [Sticky sessions: how they work, and why they hurt](#sd-scaling/h-sticky-sessions-how-they-work-and-why-they-hurt)

### Q413. Raising every autoscaling ceiling slowed the whole sale

> **Scenario.** After last year's Black Friday, a retail group decided that autoscaling limits had held back sales. So it raised every service's maximum replica count four times, across 40 teams. This year the system scaled out as planned. But connections to the shared order database and Redis passed their limits within ten minutes, and checkout p99 rose from 1.1 s to 7 s. Leaders now want to remove all limits. What did the review get wrong, and how should limits be set around shared dependencies?

> **The idea:** A maximum can protect a shared database from too much load. Set limits backwards from what the shared parts can take.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** last year, services reached their size limits during the sale. So this year every team could run four times as many copies. All those copies use the same order database and cache, which have a fixed capacity. So the extra copies only made a longer queue. Checkout became six times slower at the most valuable hour of the year.

**The everyday analogy:** at a cricket stadium, every food stall may have four times more staff for the final. But all the stalls share one small lift to the kitchen. The lift does not get faster. It just gets a longer queue of staff, and every order waits for it. Hiring more staff makes the queue longer, not the service faster.

Where the analogy fails: a person waiting for a lift only loses time. But each idle service replica also holds open database connections. These use up the database's own limited workers.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think the replica limit was the problem, because services reached it. But services add copies when they are slow. Last year they were slow because the shared order database was full. The replica limits were, by accident, limiting the load on the database.

The maths (illustrative system):

- 12 services on the checkout path use the order database. By default, each pod's SqlClient pool (its set of open connections) allows up to 100 connections.
- Last year: 12 × 20 pods = 240 pods. This year: 960.
- Even with only 10 active connections per pod, that is **9,600 requests at once** sent to one database. Its workers, log rate and CPU did not change.
- Azure SQL rejects new requests when it reaches its worker or session limits (error 10928).
- Little's law says: requests in progress = throughput × time in system. The database can finish only a fixed number of queries a second. So four times as many queries in progress means each one takes about four times longer, even before retries make it worse. That is how p99 went from 1.1 to 7 s.
- Redis behaves the same way. More pods mean more connections. Adding pods also creates many new TLS (encrypted) connections at once, just when load is highest.

**How to prove it:** put these on one timeline: pods per service, database `sessions` and worker use, Redis connected clients and server load, and checkout p99. The shared layer fills up before latency jumps. Adding pods happens as it gets worse.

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

1. **On the day: make users queue at the front.** Put checkout behind a waiting room, so users enter only as fast as the order database can finish. Also make the pool sizes smaller on services that share the database but are not part of checkout.
2. **Work out limits backwards, starting from each shared dependency** (a service that others need).
   - Each dependency owner publishes a capacity budget, measured by load test.
   - For the database: workers and log rate. For Redis: connections and operations a second.
   - The budget is divided between the services that use it, by business priority. Checkout comes first.
3. **Turn each share into settings.**
   - For each service: maxReplicas × pool maximum ≤ its share of connections.
   - Add a limit inside the process on calls to the dependency, for example `ConcurrencyLimiter` from `System.Threading.RateLimiting`.
   - Pods above the share would only wait. So the replica limit is the point where adding pods stops helping.
4. **Scale on the right signal.**
   - Autoscale front-end services that keep no data, based on demand.
   - Stop adding pods when the dependency's warning signal passes its limit (worker use, Redis server load). Add capacity to the dependency instead.
5. **Practise with everything together, not one team at a time.** Run one peak load test with the services of all 40 teams. When a team tests alone, it sees a healthy, idle database.

**The enterprise lever:** keep a **dependency budget registry** (a list of who may use how much).

- The platform engineering team owns it.
- Dependency owners publish budgets.
- The peak-readiness group, led by someone acting for the CTO, approves the shares.
- An automatic policy (for example Azure Policy for AKS) rejects a deployment if maxReplicas × pool size is more than its share.
- Roll out in three phases: first the 12 checkout services before the next peak, then all 40 teams, then automatic enforcement.
- Success means no shared dependency is more than 80% full at peak (illustrative). Also, checkout p99 is within SLO, and busy-hour sales are good.
- Pay for it by comparing revenue for each minute of checkout with the cost of spare database capacity.

**Should we remove the limits?** No. Then the next wrong diagnosis becomes an outage with a cloud bill that has no limit. Limits should be calculated, not removed.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Limits from budgets | Shared layers stay within capacity | Teams can no longer scale freely on their own |
| Waiting room | Checkout stays fast for those let in | Some shoppers wait. You need clear messages |
| Bigger database | Raises every budget | You pay all year for one peak, and it still has a limit |
| No limits | Simple | Unlimited load and spend on the weakest layer |

**Where this stops working:** budgets only work if the dependencies are measured honestly. If the order database is sharded or moved to a store that scales out, calculate the budgets again. A list that describes last year's database is worse than no list.

**Edge cases and exceptions:**

- **Pool sizes hide in configuration.** A service with 10 pods and a pool of 400 connections uses as much as one with 40 pods and a pool of 100. Budget connections, not pods. Read pool settings from the deployed configuration.
- **Retries multiply load.** At 7 s p99, clients time out and try again, which doubles the load. Limit retries, and add growing, random waits between them (backoff with jitter). Otherwise the budget is used twice.

#### Follow-up question and quick answer

> **Follow-up:** A team says its service keeps no data (stateless) and should never have a replica limit. Do you agree?
>
> **Quick answer:** Stateless means it keeps no data. It does not mean it needs nothing else. If every pod calls the order database or Redis, its limit is its share of that dependency. A service that really needs nothing else, such as one that draws fixed content, can have a high limit set only by cost.

> 🔗 **Go deeper:** [Q160. Payday queue exposes unowned shared bottlenecks](#perf-m04/h-q160-payday-queue-exposes-unowned-shared-bottlenecks) · [Q620. Connection storms from Flex Consumption bursts](#sa-m13/h-q620-connection-storms-from-flex-consumption-bursts) · [Q125. Sixty teams exceed the regional vCPU quota](#perf-m03/h-q125-sixty-teams-exceed-the-regional-vcpu-quota)

### Q414. Nine chat regions deliver group messages slower than three

> **Scenario.** A messaging group grew from three to nine regions so users connect closer to home. Connection time fell by 40 ms. But group message delivery p99 rose from 300 to 520 ms and traffic between regions tripled. Members of a typical group chat are now in 3.4 regions instead of 1.6, and every message is passed between them. The board expected nine regions to be faster everywhere. Why were they not, and how would you place chat data and choose the number of regions?

> **The idea:** A group message must reach members in every region. More regions can mean more crossings before the last person gets it.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the company built more data centres, so each user is closer to one. Connecting got a little faster. But a message to a group must now travel between more data centres before everyone sees it. So group chats got slower, and the network bill went up.

**The everyday analogy:** a family living in different cities used to send letters through three large sorting offices. Now nine small post offices are closer to each home. Posting a letter is quicker. But a letter to the whole family must now go between more offices before everyone gets it. The family only feels it has "arrived" when the last cousin gets it.

Where the analogy fails: in a network, one office can send copies to all other offices at the same time. Then the cost is the slowest path, not all paths added together. But you must design for that.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you improve the delay you can see on a map (time to connect). Users in a group feel a different delay: how long until the slowest member gets the message.

- **Connection delay is paid once per connection. Delivery delay is paid on every message.** Saving 40 ms on connecting hardly matters for a chat that is already open.
- **More regions per group means more relays** (forwards between regions). Relays per message are regions per group minus one. That was 0.6 before and is 2.4 now. So by the averages, about **four times** as many. The measured traffic between regions tripled, which is close. Data sent out between regions is billed.
- **A group message is as slow as its slowest path.** Each path has its own slow cases. With more paths, a slow one is more likely.
  - If paths are independent, take each path's percentile *q*. Then *q* to the power of the number of paths must be 0.99.
  - With 1.6 paths, that is about each path's **p99.4**.
  - With 3.4 paths, it is about **p99.7**.
  - The new paths are also longer, because members now sit in regions further apart.

Together, these changed 300 ms into 520 ms.

**How to prove it:** split delivery p99 by the number of regions in each group (1, 2, 3, 4+). Then trace the path of one message. Relays may be chained: sender region to a state region, and then to the others. The trace then shows hops one after another, which a parallel design would remove.

**2. Production architectural fix**

1. **Separate user connections from chat data.** Keep nine regions as **gateways**, which hold user connections close to users. Keep conversation data and message ordering in a smaller number of **hub regions** (three or four).
2. **Give every conversation a home hub.**
   - Choose it by where its members and senders are. Move it from time to time as members change.
   - A message goes from the sender's gateway to the home hub (one hop on the fast backbone network).
   - The hub orders and stores it, then sends it to every member gateway **at the same time**.
   - There are at most two hops, never a chain.
3. **Choose the number of regions with a model, not a map.**
   - Replay one week of real messages through possible layouts (3, 4, 5, 7 or 9 hubs).
   - Score each on three things. Delivery p99 weighted by message count. GB across regions per million messages. Connect delay for the worst-served 5% of users.
   - Choose the smallest number that meets the delivery target.
4. **Follow data location rules (residency).** A regulator may require messages to stay in one country. Then keep those conversations in a hub in that country, and accept the delay for members abroad.

**The enterprise lever:** where to place regions is a product and architecture decision. The architecture board owns it with the product owner for messaging.

- Fund it with a cost per unit: GB between regions and compute per million messages, compared with delivery p99.
- Roll out in phases. First move the largest and most active groups, because they cause most relays. Then move the rest. Then remove chat data from the gateway-only regions.
- Success means group delivery p99 is below 300 ms again, and traffic between regions per message goes down.

**3. Key trade-offs**

| Layout | Delivery p99 | Cost and risk |
|---|---|---|
| Nine full regions | Worst for groups spread out | Most relays and outgoing data |
| Nine gateways, three or four hubs | Best for most groups | You must plan for a hub failing |
| Three full regions | Good for groups, slower to connect | Fewer places to fail over to |

**Where this stops working:** think of a one-to-one chat between two users in the same far-away region. A hub somewhere else adds a hop in both directions. Let such chats have their home in the users' own gateway region. Hubs only help groups that cross regions.

**Edge cases and exceptions:**

- **Very large broadcast groups.** A channel with millions of members covers every region anyway. Treat it as fan-out (one message copied to many) through a publishing pipeline that delivers region by region. Do not treat it as a chat with a home hub.
- **Moving a home during a chat.** Moving a conversation's home while messages are flowing can change their order. Stop writes for a few hundred milliseconds, move the sequence counter, then start again.
- **Losing a hub.** If a hub region fails, its conversations need a new home with their recent history. Copy each conversation's log to a second hub in the background. Accept that a small number of messages may be lost, and state this in the SLO.

#### Follow-up question and quick answer

> **Follow-up:** The board asks why not just close six of the nine regions.
>
> **Quick answer:** The gateways are still useful. They help with setting up connections and reconnecting over poor mobile networks, and they cost much less than full regions. Keep them small and move data to the hubs. Judge every region by delivery p99 weighted by message count, and cost per million messages.

> 🔗 **Go deeper:** [Q44. Home-region writes slow travelling messengers](#perf-m01/h-q44-home-region-writes-slow-travelling-messengers) · [Q112. How many regional stamps a social network needs](#perf-m03/h-q112-how-many-regional-stamps-a-social-network-needs) · [Q195. Cross-zone hops double chat delivery p99](#perf-m04/h-q195-cross-zone-hops-double-chat-delivery-p99)

> **Mini-challenge:** *(Solution Architect)* A bank's statement service makes PDFs from a Service Bus queue. It uses peek-lock mode with the default 1-minute lock. Each PDF needs about 40 ms of pure CPU on a pod with 8 vCPUs (illustrative). To clear the month-end backlog, an engineer sets 64 handlers at once and a prefetch of 10,000 per pod. Their maths: buffer wait = prefetch × handling time ÷ concurrency = 10,000 × 0.04 ÷ 64, about 6 seconds. That is well inside the lock. Predict what happens, then fix the settings.

<details><summary>Answer</summary>

The surprise: the formula is right, but the 40 ms is wrong.

- Making PDFs is CPU work, so 64 handlers share 8 cores. Each PDF takes longer on the clock.
- The pod can do at most 8 ÷ 0.04 = 200 PDFs a second, with any number of handlers ([Q409](#perf-m09/h-q409-eight-times-more-thumbnail-threads-fewer-thumbnails)).
- Say switching and cache thrashing add about a quarter, as in Q409. Then each PDF costs 50 ms of CPU: 160 a second.
- Little's law gives the real handling time: 64 ÷ 160 = 0.4 s.
- So the buffer wait is 10,000 × 0.4 ÷ 64 = 62.5 s. That is longer than the lock, and the lock timer started at prefetch ([Q410](#perf-m09/h-q410-more-order-consumers-and-more-redeliveries)).
- The last messages in every buffer expire and are made twice.

The fix:

- Use 8 handlers, one per core, and prefetch 16. Then the wait is 16 × 0.04 ÷ 8 = 0.08 s.
- Add pods, not threads. 1.2 million statements in 20 minutes is 1,000 a second, so you need 5 pods.
- Use the statement ID to make the handler safe to repeat.

</details>

## Optimisations and caches that backfire (Q415–Q422)

### Q415. Maximum compression on small internal responses

> **Scenario.** A marketplace's platform team turned on maximum compression for every HTTP reply between its 80 internal services, to save network traffic. Most replies are 2 to 4 KB of JSON on a 25 Gbps network. Afterwards total CPU rose 18%, the pricing service's p99 went from 22 to 41 ms. The saving was too small to see on the bill. The team still calls compression good practice. When does compression pay, and what rule would you set instead?

> **The idea:** Compression spends processor time to save bytes. It only pays when bytes are slow or costly to send.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the team compressed (made smaller) every message between its internal services as much as possible, to save network capacity. The messages were tiny and the network was huge, so almost nothing was saved. But every server worked harder to compress and decompress. Prices on product pages now load almost twice as slowly.

**The everyday analogy:** an office wants to save space in the corridor. So every sandwich must be vacuum-packed before someone carries it to the meeting room. The corridor was never full, and the walk takes seconds. But now each sandwich spends minutes in the packing machine. Vacuum-packing is worth it when you post food to another country, not across the hall.

Where the analogy fails: compression also affects security. If secret data is compressed together with data that an attacker controls, the size of the result can reveal the secret.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think "compression is always good practice". In fact, you pay CPU time to save bytes. It only helps when bytes are scarce or cost money.

Do the sums for one 4 KB response on a 25 Gbps network:

- Time on the wire: 4,096 × 8 bits ÷ 25 × 10⁹ bits a second ≈ **1.3 microseconds**.
- Even if compression makes JSON 70% smaller, it saves only about **0.9 microseconds** per response.
- Maximum compression costs much more CPU than that for every response at the sender. The receiver also has to decompress. This is tens to hundreds of microseconds (illustrative; measure your own data).
- So you spend hundreds of microseconds to save one.

Then multiply along the call path. One pricing request calls several services. Each hop compresses and decompresses. 18% more CPU across all servers makes them busier, so every queue in front of every core gets longer. That is how p99 went from 22 to 41 ms.

The bill did not change. Learn says Azure does not charge for data moved between availability zones (separate data centre sites) in the same region. Data moved inside one zone is free too. So internal service-to-service (east-west) traffic was never on the bill.

Learn's advice on ASP.NET Core response compression says the same:

- Do not compress very small responses. It gives a lowest size of about 150 to 1,000 bytes.
- The compression providers use the **fastest** level by default. The team changed it to the slowest.

**How to prove it:**

- A CPU profile that shows time spent compressing and decompressing.
- p99 for each hop, with compression turned off on one canary service (a small test copy).
- Bytes saved per service, times your real transfer price for that path. Inside a region the price is zero.

**2. Production architectural fix**

1. **Now: turn compression off for service-to-service traffic inside a region.** Try one canary first, then all servers. Expect to get back most of the 18% CPU.
2. **Write a rule based on where bytes cost something:**
   - **Responses to the internet:** compress at the edge or gateway, at fastest or medium level, for text above a few KB (illustrative: 1 KB).
   - **Copying between regions and large transfers:** compress, because data sent out between regions is billed and the links are longer.
   - **Large internal messages** (illustrative: above 64 KB, such as catalogue exports): compress at the fastest level.
   - **Small internal calls:** do not compress. If size matters, use a compact binary format. It saves bytes and CPU together.
3. **Keep the default level.** In ASP.NET Core, the Brotli and Gzip providers default to `CompressionLevel.Fastest`. ASP.NET Core 11 also adds Zstandard and prefers it when the client accepts it.

```csharp
// shape only - check the current docs
builder.Services.AddResponseCompression(o =>
    o.MimeTypes = new[] { "application/json" });
builder.Services.Configure<BrotliCompressionProviderOptions>(o =>
    o.Level = CompressionLevel.Fastest);
app.UseWhen(ctx => ctx.Request.Path.StartsWithSegments("/exports"),
    b => b.UseResponseCompression());   // large responses only
```

4. **Guardrail.** Make compression a platform setting with these rules built in, not a switch each team sets. Show "bytes saved per CPU-second" for each path on the platform dashboard.

**3. Key trade-offs**

| Path | Compress? | Why |
|---|---|---|
| Browser and mobile clients | Yes, at the edge | Slow links. Users feel the extra bytes as waiting time |
| Between regions | Yes, fast level | Data transfer is billed, and links are longer |
| Inside a region, small JSON | No | Sending takes microseconds. CPU is the real cost |
| Inside a region, large data | Fast level | Real byte savings for a modest amount of CPU |

**Where this stops working:** an internal link may become the slowest part. An example is a narrow private line to your own data centre. Then bytes matter again, and compressing even medium-sized data at a fast level can help. Measure each path again.

**Edge cases and exceptions:**

- **Compression over HTTPS with secrets.** ASP.NET Core keeps `EnableForHttps` off by default. A compressed response that mixes secrets with attacker input is open to attacks such as CRIME and BREACH. Do not compress responses that repeat user input next to tokens.
- **Content that is already compressed.** Images, video and archive files get no smaller and cost CPU. Only compress text content types.
- **Caches and `Vary`.** With `Vary: Accept-Encoding`, the cache stores compressed and uncompressed copies separately. This doubles the space used at a CDN (content delivery network) or gateway. Make `Accept-Encoding` the same for all requests at the edge.

#### Follow-up question and quick answer

> **Follow-up:** A team says its 2 MB catalogue response between two services in the same region should be compressed. Do you allow it?
>
> **Quick answer:** Yes, at the fastest level. 2 MB takes about 0.7 ms to send at 25 Gbps. Fast compression may make it much smaller and free memory on both sides. Even better, split it into pages or stream it, so that no single call carries 2 MB.

> 🔗 **Go deeper:** [Q89. JSON price ticks burn 62 percent of gateway CPU](#perf-m02/h-q89-json-price-ticks-burn-62-percent-of-gateway-cpu) · [Q94. Six billion JSON events a day versus Avro](#perf-m02/h-q94-six-billion-json-events-a-day-versus-avro)

### Q416. Bots hammer the database through absent negative caching

> **Scenario.** A social network's profile cache shows a 96% hit ratio, yet the profile database is at 85% CPU and its p99 has doubled. Logs show scrapers asking for millions of user names that do not exist. Each lookup misses the cache, queries the database and caches nothing. The team says the cache is healthy because the hit ratio is high. What does the hit ratio hide, and how do you protect the database without filling the cache with useless entries?

> **The idea:** A high hit ratio can still leave many misses. Lookups for things that don't exist may never be cached.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the cache in front of the profile database answers almost every request, so the dashboard looks healthy. But bots (automatic programs) ask for millions of made-up usernames. The cache never remembers "no such user", so every one of these questions goes to the database. Real users get slower profiles.

**The everyday analogy:** a chemist keeps popular medicines on the counter and gets the rest from the stockroom. A joker asks for hundreds of medicines that do not exist. Each time, the chemist walks to the stockroom, searches and comes back with nothing, because nobody writes "we don't sell this" on a board. The counter still serves 96% of customers at once, but the chemist is exhausted.

Where the analogy fails: a chemist can write the joker's list on a board. A bot can invent endless new names, so writing all of them would fill the whole board.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you read a percentage as if it were the load. The database feels the **number** of misses, not the percentage of hits. A hit means the cache has the answer. A miss means it does not.

Illustrative numbers: 400,000 profile lookups a second.

- At a 99% hit ratio, 4,000 reach the database each second.
- At 96%, **16,000** reach it. That is four times the database load, from a fall of only three points. The ratio is mostly made of popular profiles.
- The bots may mostly ask for names that do not exist. Then almost all the extra 12,000 a second can never hit, because nothing is cached for "not found".

So real users can have a good hit ratio while the database is loaded with misses the cache was never designed to stop. This is called cache penetration.

**How to prove it:**

- Split cache results into three groups: hit, miss-found (the row existed) and miss-not-found.
- Plot database queries a second for each group.
- Group the miss-not-found requests by client IP, network or user agent.
- The not-found line will move together with the database CPU.

**2. Production architectural fix**

1. **First, block the bot traffic at the edge.**
   - Use Azure Front Door WAF (web application firewall) rate-limit rules.
   - By default they count per socket IP. Front Door Premium can also group by AS number (network owner number) or JA4 TLS fingerprint (preview). This catches bots that keep changing IP address.
   - Counts are kept separately at each edge location. So set limits based on the traffic of one edge.
2. **Reject impossible names before any lookup.** Usernames have rules (length, allowed characters). A cheap format check removes some junk without touching the cache or database.
3. **Answer "definitely not" with a Bloom filter.**
   - A Bloom filter is a small list of bits. It answers either "definitely not there" or "maybe there".
   - Keep one for all existing usernames. A "definitely not" never reaches the database.
   - Size: about 9.6 bits per name gives a 1% false-positive rate (wrong "maybe" answers). So 500 million usernames (illustrative) need about 600 MB.
   - Azure Managed Redis offers RedisBloom on the Memory Optimized, Balanced and Compute Optimized tiers (not Flash Optimized).
   - With Redis 7.4 you cannot use it together with active geo-replication (copies in several regions that all accept writes). Check this before you depend on it.
4. **For names that pass the filter, cache "not found" for a short time and at low cost.**
   - A false positive (1% of junk) still reaches the database once.
   - Cache a tiny marker for 60 seconds (illustrative).
   - Keep these in a **separate** key space or cache with a size limit, so junk cannot push out real profiles.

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

5. **Guardrail.** Alert on the rate of not-found queries and on database queries per 1,000 requests, not only on hit ratio.

**3. Key trade-offs**

| Defence | Stops | Cost |
|---|---|---|
| Edge rate limits | High traffic from a few sources | Bots spread over many addresses stay under per-IP limits |
| Format check | Badly formed names | Only removes clearly wrong names |
| Bloom filter | Almost all names that do not exist | Uses memory. Must be updated at sign-up |
| Negative cache (remembering "not found") | Repeated false positives | Cache space. An old "not found" may remain after sign-up |

**Where this stops working:** usernames may be created and deleted very often. A Bloom filter cannot remove deleted names, so its wrong "maybe" rate goes up. Rebuild it on a schedule, or use a cuckoo filter, which can delete.

**Edge cases and exceptions:**

- **The new-user timing problem.** A user signs up, and a friend searches for them a second later. If the name is not yet in the filter, or "not found" is still cached, the new profile seems to be missing. Add the name to the filter and delete any "not found" marker before sign-up finishes.
- **Guessing usernames is also a privacy risk.** Fast "not found" answers make it cheap to test which usernames exist. Limit request rates by account and network. Consider requiring sign-in to look up an exact username.
- **Capital letters and similar-looking characters.** `Alice`, `alice` and a copy using a Cyrillic letter can be different keys. Clean up names in the same way in the filter, the cache and the database. If not, the filter will say "definitely not" for a real user.

#### Follow-up question and quick answer

> **Follow-up:** Why not just cache "not found" for every name with a long TTL (time to live) and skip the Bloom filter?
>
> **Quick answer:** Because the bot chooses the keys. Millions of different junk names become millions of cache entries, which push out real profiles. Then the hit ratio for real users falls, and the database load hardly changes. A Bloom filter stays the same size, however many junk names arrive.

> 🔗 **Go deeper:** [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Q525. Negative cache markers become an eviction attack](#sa-m11/h-q525-negative-cache-markers-become-an-eviction-attack) · [Q339. Cache misses for merchants not on the risk list](#perf-m07/h-q339-cache-misses-for-merchants-not-on-the-risk-list)

### Q417. Write batching triples throughput and breaks quiet-hour latency

> **Scenario.** A payment processor grouped its ledger writes, committing every 50 ms or every 200 payments, whichever came first. Peak throughput tripled, and the team celebrated. Then overnight data showed instant payments' p50 rising from 9 ms to 48 ms when traffic is light. Some cross-border steps began to hit a scheme timeout. Why does this grouping hurt delay most when the system is quiet, and what rule would help at peak without punishing quiet hours?

> **The idea:** Waiting to fill a batch helps when traffic is high. When traffic is low, each request just waits for the timer.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the team grouped payments into one database commit (save). This made busy hours much faster. But at night, only a few payments arrive. Each one waits for a group that never gets full. So a typical payment now takes five times longer, and some international payments run out of time.

**The everyday analogy:** an airport bus leaves when it has 200 passengers or every 50 minutes, whichever comes first. At busy times it fills in minutes and moves crowds well. At 2 a.m. a single traveller waits the full 50 minutes for a bus that will leave almost empty anyway.

Where the analogy fails: each bus trip has a real cost, so waiting has some value. A database that is idle at night can save one payment at once, at almost no cost.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you judge the batching rule at peak time, where it works very well. But its timer only hurts in quiet hours.

Look at both ends:

- **Peak (illustrative 20,000 payments a second):** 200 payments arrive in 10 ms, so the size limit triggers first. Each payment waits about 5 ms on average. The cost of one commit is shared by 200. Throughput triples.
- **Quiet (illustrative 20 payments a second):** 200 payments would take 10 seconds to arrive, so the 50 ms timer always triggers first.
  - A payment that starts a batch waits almost the full 50 ms, often alone.
  - The p50 (the middle value) of 48 ms shows the timer clearly.
  - The old 9 ms included the payment's own commit. The new path adds up to 50 ms of waiting, to save a commit that the idle database did not need to save.
- **Cross-border payments:** they write to the ledger (account book) several times, one after another (debit, currency exchange, fees, credit, for example). Four writes × up to 50 ms adds **up to 200 ms**. That is enough to pass a payment scheme's time limit, which was easy to meet before.

So with this rule, delay goes down as load goes up. It is worst at night and best at peak. This is the opposite of what payment SLOs need.

**How to prove it:**

- Plot p50 and p99 against arrival rate over 24 hours. Delay should be highest when load is lowest.
- Plot batch sizes by hour. At night most batches hold 1-3 payments.
- A trace of a cross-border payment shows several gaps of 40-50 ms before commits.

**2. Production architectural fix**

1. **Now: make the timer shorter at night, or let urgent payments skip it.** Use a 5 ms limit (illustrative), or a bypass for instant and cross-border payments. Either one stops the timeouts today.
2. **Replace the timer with self-clocking batching** (also called smart or opportunistic batching). The writer never waits for a batch to fill:
   - If no commit is running, commit whatever is waiting **now**, even one payment.
   - While a commit is running, new payments queue. When it finishes, the next commit takes everything waiting, up to 200.

```text
  quiet: [p1] commit -> [p2] commit -> [p3] commit
         wait = 0, batch = 1, latency = commit time

  peak:  commit in flight ... 180 arrive meanwhile
         next commit takes 180 -> batch grows with load
```

   Now batch size grows with load by itself. At night each payment commits at once (back to about 9 ms). At peak, batches grow to the limit because a commit is always running.

3. **Keep a size limit and a small maximum wait** as safety limits, not as the main batching method.
4. **Do not use delayed durability as a shortcut.** SQL's delayed durable commits return before the log is saved to disk. Learn says clearly that committed transactions can be lost in a crash or failover. That is not acceptable for a ledger.
5. **Guardrail.** Add a test at 1%, 10% and 100% of peak load, with a target for p50 and p99 at each. Then a rule that only looks good at peak fails review.

**3. Key trade-offs**

| Rule | Peak throughput | Quiet-hour delay | Complexity |
|---|---|---|---|
| Fixed 50 ms / 200 | High | Poor (up to 50 ms added) | Low |
| No batching | Low | Best | Lowest |
| Self-clocking batching | High | Almost the same as no batching | One writer loop to maintain |
| Delayed durability | Highest | Best | Risk of losing committed payments |

**Where this stops working:** one commit itself may become slow. For example, copying to another region before confirming may take 30 ms. Then self-clocking batches grow even at medium load, and each payment waits up to one commit time.

In that case, make commits faster, or split the ledger into partitions so there are several writers.

**Edge cases and exceptions:**

- **One bad payment spoils a batch.** A broken database rule makes the whole commit fail. Check payments before batching. If it still fails, retry the batch without the bad one, so 200 payments do not all fail.
- **Confirm only after the commit.** A writer that says "accepted" when a payment joins the queue, before it is saved, will lose payments in a crash. Reply after the commit returns.
- **Order per account.** Batches keep the arrival order only if one writer owns each account. With several writers, route by account, so debits and credits for one account cannot pass each other.

#### Follow-up question and quick answer

> **Follow-up:** Does the database not already group commits from transactions running at the same time?
>
> **Quick answer:** Many database engines write the logs of transactions that commit at the same moment in one go. This is free batching at peak. It is the same self-clocking idea, inside the engine. So many teams find that their own timer gave less than they thought. Measure throughput without the timer before you keep it.

> 🔗 **Go deeper:** [Q264. Unbatched tick publishing saturates the brokers](#perf-m06/h-q264-unbatched-tick-publishing-saturates-the-brokers) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q418. In-process product cache inflates GC pauses

> **Scenario.** To reduce Redis calls, a fashion shop added a 6 GB product cache inside each catalogue pod. Median delay fell from 18 ms to 4 ms. But p99.9 rose from 120 ms to 900 ms, and the jumps match full garbage collections that now walk the whole cache. The team suggests a bigger cache to raise the hit ratio. Explain why the faster cache made the slowest requests worse, and what design keeps the median gain without the pauses.

> **The idea:** A large in-memory cache also gives the garbage collector more to check. That can lengthen the slowest requests.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** keeping the whole product catalogue in each server's memory made normal page loads four times faster. But sometimes the .NET runtime stops the server to clean up memory. With 6 GB of products to check, these stops became long. One shopper in a thousand now waits almost a second. A bigger cache would make the stops even longer.

**The everyday analogy:** a library keeps every book out on the reading-room tables, so readers never wait for books from the store room. On normal days this is great. But at stock-check time, the doors close while staff count every book on every table. The more books are out, the longer the doors stay closed.

Where the analogy fails: the runtime does not need to count books that are packed in one sealed box. The fix uses exactly this idea.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think "a bigger cache gives more hits, so it is faster". With a garbage collector (GC, the automatic memory cleaner), the cache is also memory the collector must check.

- **A full collection checks every live object.**
  - A 6 GB cache of product objects stays in generation 2 (the area for long-living objects).
  - Illustrative: 2 million products × about 30 objects each = 60 million objects that point to each other.
  - Background GC marks most of it while the app runs. But compacting full collections (which also move objects together) stop the app.
  - Their cost grows with the number of live objects and links.
- **The pod's memory settings make these stopping collections likely.**
  - In a container, .NET's default GC heap hard limit is 75% of the memory limit.
  - With a 10 GB limit (illustrative), that is 7.5 GB. The cache uses 6 GB, so 1.5 GB is left for requests.
  - Learn also says that when memory load reaches 90%, the GC does full, compacting collections more eagerly. The cache pushed the pod into that zone.
- **The middle value and the slowest values moved in opposite directions.** Most requests now skip a Redis call (18 to 4 ms). But each stopping collection freezes every running request at once. Those requests make up the 900 ms slow tail.

A bigger cache adds more objects to check and uses more of the memory limit. So it makes the very pauses that cause the problem longer.

**How to prove it:**

- Compare `dotnet.gc.collections` for `gen2` and `dotnet.gc.pause.time` (System.Runtime meter, .NET 9 and later) with the p99.9 spikes.
- Collect GC events with `dotnet-trace` to see which collections stopped the app and compacted.
- Take a heap snapshot and count objects by type.

```mermaid
flowchart LR
    req["Catalogue request"] --> l1["In-process hot set<br/>about 300 MB, byte arrays"]
    l1 -->|"miss"| l2["Azure Managed Redis<br/>full catalogue"]
    l2 -->|"miss"| src["Product database"]
    chg["Catalogue change event"] --> bus["Service Bus"]
    bus --> l1
```

**2. Production architectural fix**

1. **Now: shrink the in-process cache to the hot set** (the items used most).
   - Plot hit ratio against cache size from access logs.
   - In most catalogues, a small share of products gets most views.
   - If 300 MB (illustrative) gives, say, 85% of hits, you keep most of the speed gain and shrink the heap by 95%.
2. **Keep Redis as the second level for everything else.** A miss in the process costs one Redis call, not a database query. `HybridCache` provides this two-level pattern and stops many requests rebuilding the same entry at once. By default it gives each caller its own copy. Mark cached types `sealed` with `[ImmutableObject(true)]` so it can reuse the same object.
3. **Store cache entries as few objects with no links inside.**
   - One serialised `byte[]` per product (or one pooled buffer for many) is a single object with no references inside.
   - Learn says the GC does not need to look inside arrays whose items contain no references.
   - Sixty million objects become two million, or a few thousand.
4. **Give the pod enough real memory.**
   - Set the container limit so that cache plus peak request garbage stays well under the 75% heap limit. Or set `GCHeapHardLimit` yourself.
   - Do not rely on `GCLatencyMode.SustainedLowLatency`. It holds back stopping generation 2 collections but makes the heap grow. Learn says collections still happen when memory is low.
5. **Remove old entries by event.** Publish catalogue changes to a Service Bus topic, so each pod removes changed entries. Do not rely on long expiry times.
6. **Guardrail.** Alert on GC pause time and the number of gen2 collections. Fail the peak load test if p99.9 is above its target.

**3. Key trade-offs**

| Option | Median | Tail | Cost |
|---|---|---|---|
| 6 GB object cache | Best | Worst | Memory per pod. Long pauses |
| Small hot set plus Redis | Near best | Good | A Redis layer to run |
| Byte-array entries | A little CPU to deserialise | Good | Serialisation code |
| Bigger cache | Slightly better | Worse | More memory, longer pauses |

**Where this stops working:** the hot set itself may be several GB. An example is a marketplace with very many products that are all viewed about equally. Then a cache inside the process cannot hold it cheaply.

Move it outside the managed heap, or into a local sidecar cache (a helper container next to the app). Or accept the Redis call and make it faster.

**Edge cases and exceptions:**

- **A deploy empties every pod's cache at once.** A rolling restart of 40 pods sends all their misses to Redis together. Restart in stages, and fill each new pod's hot set before it takes traffic.
- **Large entries go to the large object heap (LOH).** Objects of 85,000 bytes or more go there, and it is cleaned only together with generation 2. Keep product entries smaller, or reuse large buffers instead of creating new ones.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the 6 GB cache and switch to a GC tuned for short pauses?
>
> **Quick answer:** Tuning changes how often stopping collections happen, not how much they must check when they do. And the cache keeps growing towards the limit. Removing 58 million objects from the heap removes the work itself. Tune after the redesign, not instead of it.

> 🔗 **Go deeper:** [Q434. Full compacting GC on a 90 GB graph](#sa-m09/h-q434-full-compacting-gc-on-a-90-gb-graph) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Q232. Timeline service spends 18 percent CPU in GC](#perf-m05/h-q232-timeline-service-spends-18-percent-cpu-in-gc)

### Q419. Post-deploy cache warming evicts the hot set

> **Scenario.** A social app releases its feed service several times a day. After each release, a warming job loads the top one million timelines into a shared Redis cache. The cache is already almost full and removes the least recently used keys. For the next 20 minutes, the hit ratio falls from 94% to 61% and feed p99 doubles. The team wants to warm two million timelines instead. Why does warming hurt instead of help, and what would you change?

> **The idea:** Loading data into a cache that is already full pushes other data out. Warming helps only if something was emptied.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every time the feed service is updated, a helper job puts a million timelines into a shared cache that is already full. To make space, the cache throws out other timelines. Those are the ones people are actually reading. For twenty minutes, many more feed requests go to the slow database. The slowest users wait twice as long.

**The everyday analogy:** a small local grocery has one shelf by the till. After every delivery, the owner fills that shelf with the best-selling items in the whole country, from a national list. This pushes off what local regular customers actually buy. For the next half hour, regulars ask for their usual things, and the owner walks to the back store each time.

Where the analogy fails: the delivery never emptied this shelf. A service deploy does not touch an external Redis at all.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the team thinks a deploy leaves the cache empty (cold). So warming (filling it early) must help, and more warming must help more.

A shared Redis lives outside the feed pods. A rolling deploy replaces pods, not the cache contents. So the cache is already full of useful data when the job starts. Then:

- The job writes one million keys into a cache that is close to `maxmemory`.
- Redis removes old keys (eviction) on every write that goes over the limit.
- So each warmed key pushes out an existing one.

Under LRU (least recently used is removed first), a newly written key counts as just used. So every real key not read since the job started now looks "older" than every warmed key. Timelines belong to one viewer each, and are read every few minutes.

So the fairly active middle part of the working set is lost. Also, a "top one million" list from yesterday matches poorly with who is online now.

The numbers show the damage:

- The miss ratio goes from 6% to 39%. That is **6.5 times** the reads to the backend. At an illustrative 100,000 feed reads a second, the timeline store goes from 6,000 to 39,000 reads a second.
- With a 39% miss rate, the slowest 1% of requests are all misses. The 33,000 extra reads also cause queues. That is why p99 doubles.
- The 20 minutes is how long normal reads take to bring the removed hot set back. Warming two million keys would push out twice as much.

Check one more thing. Azure Managed Redis uses `volatile-lru` by default. It only removes keys that have a TTL (time to live). If the job writes without a TTL and real keys have one, warmed keys **can never be removed**. Then every eviction hits real traffic.

**How to prove it:**

- On one deploy, skip the warming job and compare the hit ratio.
- During a warm, chart `evicted_keys` from `INFO stats` and keyspace hits.
- Then take 10,000 warmed keys and count how many are read in the next hour.

```mermaid
flowchart LR
  D["Rolling deploy<br/>pods replaced"] --> W["Warming job<br/>1M SET commands"]
  W --> R["Azure Managed Redis<br/>near memory limit"]
  R --> E["Eviction of keys<br/>read before the job"]
  E --> M["Organic misses<br/>6 to 39 percent"]
  M --> S["Timeline store<br/>6.5x reads, p99 doubles"]
```

**2. Production architectural fix**

1. **Stop warming when nothing was emptied.** Run the job only if the deploy changed the format of the cache keys. This alone should remove the dip.
2. **Stop clearing the cache on every deploy.** If deploys change a key prefix such as `v42:timeline:`, that is the real empty start. Change key versions only when the stored data format changes. Make new code read the old format and write the new one, so the cache moves over as it is read.
3. **When you must warm, warm what is popular now.**
   - Take the keys read in the last 30 minutes from a sampled access log, not a popularity list.
   - Write them with a TTL, with a little random variation (jitter).
   - Limit the job's speed.
   - **Stop as soon as `evicted_keys` goes up.** Warming into free space helps. Warming that causes eviction only swaps one key for another.
4. **Choose an eviction policy that is not fooled by one-off writes.**
   - Under `allkeys-lfu` (least frequently used is removed first), a key written once and never read has a low count. So it is removed before keys that are read many times.
   - Redis documents that LFU counters slowly go down, for exactly this kind of change in use.
   - Check that your Azure Managed Redis tier offers this policy (check the current docs).
5. **Keep free space in the cache.** Learn suggests scaling when Used Memory Percentage is often over 75%. A full cache removes keys all the time. Store timelines as lists of post IDs, not full posts, so each key uses less memory.
6. **Guardrail.** Add a check to the deploy pipeline. If the hit ratio falls more than 3 points (illustrative) in the 10 minutes after a deploy, pause the rollout and the warming job.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| No warming when the format is the same | The dip disappears | You need a reliable flag for format changes |
| Warm from recent reads, slowly | Helps when the cache really is empty | You need an access-log pipeline. Data is a few minutes late |
| `allkeys-lfu` | One-off writes are removed first | New keys may find it hard to stay. Tune how fast counts fall |
| More memory | Fewer evictions overall | You pay every month. Azure Managed Redis does not support scaling down |

**Where this stops working:** a release may really change the format of every key, and the hot set may be bigger than free memory. Then no warming plan can avoid a dip. It is better to read both formats (try the new key, then the old), or to move the format over in stages.

**Edge cases and exceptions:**

- **Keys expiring together.** Keys warmed in one burst with the same TTL all expire at the same moment hours later, which causes a second dip. Add 10-20% random variation to every TTL.
- **Active geo-replication.** On a geo-replicated cache, warming writes are copied to every linked region. So one region's deploy pushes out popular keys everywhere. Warm each region from its own access data, or do not warm at all.
- **No TTLs under `volatile-lru`.** If neither warmed nor real keys have a TTL, `volatile-lru` behaves like `noeviction`. Then writes start to fail with out-of-memory errors. Set TTLs, or choose an `allkeys-` policy.

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the cache twice as big, so warming has space?
>
> **Quick answer:** More memory hides the problem. A bulk job will still push out real keys whenever memory fills. Fix the warming logic first. Then choose the size from a chart of hit ratio against memory. Buy more memory only while each extra gigabyte still removes a useful share of misses.

> 🔗 **Go deeper:** [Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Q341. Every deployment empties 40 in-process caches](#perf-m07/h-q341-every-deployment-empties-40-in-process-caches)

### Q420. Local copies of customer data flood 120 services

> **Scenario.** A banking group told its 120 services to keep local copies of customer data instead of calling the customer master system. This saved 40 ms on many journeys. Then the bank regrouped 20 million customers in one weekend batch. The change stream flooded every subscriber. Local databases took nine hours to apply updates, Monday morning payment p99 tripled, and some services read half-updated data. The architects say local copies are always faster. What was the hidden cost, and how should the rule control copied data?

> **The idea:** A local copy makes reading fast but adds writes for every change. A bulk change is multiplied by the number of copies.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** to save time on every customer journey, each of 120 systems keeps its own copy of customer details. On a normal day this is fast. But one weekend, the bank changed a label on 20 million customers at once. Every system had to rewrite its copy. They were still rewriting on Monday morning. So payments slowed down, and some systems disagreed about which group a customer was in.

**The everyday analogy:** 120 branch offices each keep a printed staff list, so nobody has to phone head office. Then head office reorganises every department in one weekend and faxes all the changed pages to every branch at once. The fax machines jam. Staff spend Monday filing pages instead of serving customers. Two branches give a caller different answers about the same person.

Where the analogy fails: a database can swap a whole list in one step in seconds. You must send it a new full version instead of 20 million separate pages.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "local copies are always faster" only counts the read. Copying (replication) moves the cost to writes, and multiplies it by the number of copies.

- **Write amplification** (one change causing many writes). 20 million changes × 120 subscribers (systems that receive copies) = **2.4 billion** apply operations. Each one updates indexes and writes logs, in databases sized for normal traffic.
- **Apply rate.** 20,000,000 rows in nine hours (32,400 s) is about **617 updates a second for each subscriber**, without a break. Every subscriber did this at the same time. So the busy period ran into Monday.
- **Competing for resources.** The copy work used the same database as each service's live traffic. They shared log speed, locks on popular customer rows and the memory cache of data pages. So payment p99 tripled, while no single service looked broken.
- **No shared point of consistency.** Each subscriber moved through the changes at its own speed. A payment passing through three services could see a customer in segment A in one and segment B in another. Nothing in the design said what "the segments as of version N" means.

The 40 ms saving was real. The company rule just never counted the cost of writing.

**How to prove it:** for each subscriber, plot how far behind it is, its database log write rate and payment p99 over the weekend and Monday. The p99 rise should follow the copy work, not the traffic.

**2. Production architectural fix**

Rewrite the reference-data rule as an agreement between the data owner and the systems that receive it.

1. **Classify data before you copy it.** Small data that rarely changes and is read a lot (segment codes, product tables) may be copied. Large or fast-changing data is read from a shared service, built for reading, with a cache. Each new subscription is recorded in the data catalogue, so the owner knows all 120 subscribers.
2. **Copy only the fields you use.** Each subscriber lists the fields it needs (a projection). If only 15 of the 120 services use segmentation (illustrative), a re-segmentation changes 15 copies, not 120.
3. **Give bulk changes a separate path.**
   - A very large change (for example over 1 million rows, illustrative) is sent as a **versioned snapshot**. This is a full copy with a version number, not millions of events.
   - Subscribers load it into a spare (shadow) table, at quiet times and low priority, then switch in one step.
   - Readers see version N or version N+1, never a mix.
4. **Let each customer journey see the version.** The snapshot carries `segmentationVersion` and a start time. A journey records the version it began with. Services answer using that version, or reject and retry if they do not have it yet.
5. **Set targets for freshness and limits for copying.** For example, "single changes visible within 5 minutes; bulk snapshots within 24 hours, never applied between 06:00 and 22:00" (illustrative). Subscribers limit the copy work to a CPU and log budget lower than live traffic.
6. **Practise large changes first.** Before a bulk change, estimate rows × subscribers × cost per change. Practise it in pre-production with copies of production size.

**Who owns it and who pays.**

- The customer-data owner owns the data agreement and the bulk process.
- The architecture review board approves new subscriptions using the classification.
- Each team pays for the storage and copy work of its own replica. So "copy everything" is no longer free.
- For a bank, consistent reference data also matters for risk and regulator reports (risk-data rules such as BCBS 239). So the versioned snapshot is also proof for auditors of which segmentation a decision used.

**Rollout.** Start with the subscribers on the payment path, then the others by spend. Measure success by:

- Payment p99 does not change during the next large change.
- The share of subscribers using the snapshot process.
- No mixed-version reads in sampled journeys.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Local replicas | Saves 40 ms per journey. No need for another service at run time | N× write cost and storage, and every copy depends on the data format |
| Shared read service plus cache | One write path. Always consistent | One network hop. A dependency that must always be available |
| Versioned snapshots | Switch in one step. No overrun into Monday | Double storage during the switch. New tools |
| Field projections | Fewer subscribers for each change | Subscribers must list their fields and keep the list current |

**Where this stops working:** the data may change all the time in large amounts. Or a change may need to reach every service at the same moment (a regulator's switch-over date). Then local copies are the wrong choice. One central, versioned lookup with caching is better.

**Edge cases and exceptions:**

- **A subscriber that was offline for days.** Replaying days of events costs more than the weekend batch. Let it rebuild from the latest snapshot plus events after that version. Compact the topic (keep only the latest value per key), so old events cannot pile up.
- **Requests to delete personal data (erasure).** Snapshots are copies too. Each snapshot must apply deletions made since the last one. Drop old snapshot tables after the switch, or deleted customers stay in 120 places.
- **Single updates in the wrong order.** Two quick changes to one customer can arrive reversed. Send a version number for each customer, and ignore any update older than what is already stored.

#### Follow-up question and quick answer

> **Follow-up:** Why not remove all local copies and have everyone call the main customer system?
>
> **Quick answer:** Then one service is needed by every journey, and its p99 and uptime limit all 120 systems. Keep copies only for small, stable fields that are read a lot, using the snapshot process. Serve the rest from a main system built for fast reads, with a cache. Let the classification decide, not one blanket rule in either direction.

> 🔗 **Go deeper:** [Reference data: the data everybody needs](#services-data/h-reference-data-the-data-everybody-needs) · [Q330. Static reference lookups over the network in fraud scoring](#perf-m07/h-q330-static-reference-lookups-over-the-network-in-fraud-scoring)

### Q421. Speculative prefetch doubles backend load at peak

> **Scenario.** A retail group required link prefetching on all 25 brand sites: when a shopper points at a product, its page is loaded in advance. Median page changes got 300 ms faster. But server requests rose 2.3 times, 70% of prefetched pages were never opened, and on sale weekend server p99 rose for every shopper, including those in checkout. The digital board wants prefetching added to search results. How do you judge whether prefetching is worth it, and what limits would you set?

> **The idea:** Loading pages before a click helps only if people open them. Unused loads still cost the servers at peak.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the online shops now load a product page as soon as a shopper's mouse rests on the link. So the page opens at once if they click. Most of the time they do not click. So the servers do a lot of work that nobody sees. On the busiest weekend, this wasted work slowed the servers for everyone, including people trying to pay.

**The everyday analogy:** during the festival rush, a sweet shop starts packing a box for anyone who stops at the counter, so buyers can leave faster. Seven boxes in ten are never collected. The packers are so busy with them that the queue at the till gets longer.

Where the analogy fails: the shop cannot unpack a box. But your edge cache can give a prefetched page to the next shopper for free, if the page can be cached.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the board sees the 300 ms gain in median time and thinks this proves that prefetching (loading before the click) is worth it. The gain goes to some shoppers. The cost falls on the shared origin (your own servers), at peak, for all of them.

Work out how many prefetches there are. Let B be the normal number of page requests. There are N prefetches. 30% are used (requests that would happen anyway) and 70% are wasted. Total load is B + 0.7N = 2.3B. So:

- N = 1.3B ÷ 0.7 ≈ **1.86B**. That is about two prefetches for each real page visit.
- Useful prefetches: 0.3 × 1.86B ≈ 0.56B. So at most about **56%** of page visits got the 300 ms gain.
- Each useful prefetch costs 0.7 ÷ 0.3 ≈ **2.3 wasted page builds**.

Now see why p99 went up for everyone.

- Say the origin was 40% busy (illustrative). With 2.3 times the load, it is 92% busy.
- In a simple queue model, the waiting factor ρ ÷ (1 − ρ) goes from 0.67 to 11.5. Here ρ means how busy the server is.
- That is about **17 times** more waiting in queues.
- On the sale weekend, the normal load was already higher. So the origin became completely full. Checkout uses the same origin.

The prefetched pages almost certainly had personal content, or live price and stock. So the CDN could not serve them, and every one went to the origin. This is what turns cheap guessing into expensive load.

**How to prove it:** split origin requests by the `Sec-Purpose: prefetch` header, which browsers send with prefetches. Chart guessed (speculative) requests and real requests against origin p99, for each brand, over the sale weekend.

**2. Production architectural fix**

Judge prefetching by one number: **precision** (prefetched pages that were opened ÷ prefetches sent). Compare it with the **spare capacity of the origin at peak**. Then write the rule.

1. **Only prefetch what the edge can serve.** Make the prefetched response a basic page shell that can be cached. Load price, stock and personal data after the user opens the page. A prefetch answered by the edge costs almost nothing at the origin. Chrome's documents say some CDNs block prefetching for pages that are not cached at the edge, for this reason.
2. **Start prefetching less eagerly.**
   - With the Speculation Rules API, `moderate` eagerness on desktop starts after the mouse rests for 200 ms. `conservative` waits until the user presses down.
   - Chrome allows only two `moderate` and `conservative` prefetches at a time on desktop (first in, first out).
   - Many shop prefetch libraries start on any mouse-over, with no limit.
   - Support in browsers other than Chromium varies (check the current docs).
3. **Make prefetches easy to drop.**
   - At the edge, give requests with `Sec-Purpose: prefetch` the lowest priority.
   - When the origin gets too busy, reject them completely. MDN says the server may refuse such requests.
   - Front Door's rules engine can match request headers (check the current docs for your tier).
   - The browser then loads the page normally later.
4. **Protect checkout with a bulkhead** (a separate area, so trouble cannot spread). Give checkout its own origin pool and capacity. Then no browsing traffic, guessed or real, can queue in front of it.
5. **Put limits in the rule.** For example (illustrative):
   - Precision of at least 50%.
   - Prefetch traffic at most 15% of origin capacity at the expected peak.
   - Turn prefetching off automatically when peak mode is on.
6. **Search results: not yet.** A results page shows 20 to 50 products, so precision will be lower than on a product grid. Allow only `conservative` eagerness there, in an A/B test (compare two versions), until precision is proven.

**Who decides.**

- The digital board owns the business case: more sales from faster pages, compared with the origin cost of wasted work.
- The platform team owns the rule and the off switch.
- Each brand reports precision, share of prefetch traffic and sales every month.
- Start the shell-and-cache pattern with the busiest brands.

**3. Key trade-offs**

| Limit | Protects | Costs |
|---|---|---|
| Only a cacheable shell | Origin capacity | Page is split into shell and late data. More front-end work |
| Moderate or conservative eagerness | Precision | Less gain for people who click fast |
| Edge drops prefetches when busy | Peak p99 for everyone | Prefetching is off just when traffic is highest |
| Separate checkout area | The path that earns money | You pay for separate capacity |

**Where this stops working:** prefetched pages may be fully cached at the edge, with the origin not involved. Then heavy prefetching is almost free and you can relax the limits. If precision stays below about 30%, no limit makes it worth it. Turn it off.

**Edge cases and exceptions:**

- **Wrong analytics.** Prefetches can be counted as page views and "recently viewed" items. Leave requests with `Sec-Purpose: prefetch` out of analytics. Never let a GET request change any data.
- **Old price on a prefetched page.** A page fetched 30 seconds before the click can show an old price during a flash sale. Load the price after the page opens, and check it again when adding to the basket.
- **Save-Data and low-memory devices.** Chrome does not prefetch in these cases. So the gain on mobile is smaller than desktop tests suggest. Measure precision and gain for each type of device.

#### Follow-up question and quick answer

> **Follow-up:** The marketing lead says the 300 ms gain increased sales conversion by 1%. Does that not settle it?
>
> **Quick answer:** It shows the benefit on normal days. It does not count the sale weekend, when the same feature slowed checkout for everyone. Measure conversion on a peak weekend with prefetching dropped under high load. If the gain remains with dropping and a cacheable shell, keep it. Remove only the version that overloads the origin.

> 🔗 **Go deeper:** [Q113. Product images vary by device and split the cache](#perf-m03/h-q113-product-images-vary-by-device-and-split-the-cache) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)

### Q422. Native AOT mandate cuts start time and steady-state throughput

> **Scenario.** A social media group required ahead-of-time native compilation (compiling to machine code before running) for all 300 of its .NET services, to cut slow starts. Start time fell from 2.5 s to 0.3 s. But tests of the long-running feed and messaging services now show 12% lower steady throughput, so they need about 10% more nodes. The platform team says faster start is always better. How do you decide which services should use native compilation, and how should the rule be rewritten?

> **The idea:** Fast start and fast steady running are different goals. Choose per service which one matters more.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the company changed how all 300 of its programs are built, so that they start in less than a second. This helps programs that start often. But the large programs that run all day now do less work on each server. So the company pays for about 10% more servers.

**The everyday analogy:** a ready-made suit is yours the moment you walk in. A tailor-made suit needs fittings, but it fits better after the tailor has seen how you move. For a one-time event, buy ready-made. For a suit you wear every working day, the fittings are worth it.

Where the analogy fails: with .NET you can have a mostly ready suit that keeps being adjusted while you wear it. That is what ReadyToRun gives you.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "faster start-up is always better" treats start-up and normal running as one cost. They are two different costs. Which one matters depends on how often a service starts and how long each copy runs.

Why normal-running throughput falls:

- **No improvement while running.** Learn says Native AOT apps (compiled fully before they run) do not use a JIT (just-in-time compiler) at run time.
  - A JIT-compiled app gets tiered compilation and **dynamic PGO** (re-compiling using what happens in real use).
  - Learn's .NET 8 notes say dynamic PGO is on by default and gives about 15% on average.
  - It rebuilds busy methods using the types and code paths seen in production. It removes indirect calls, puts small methods inline and arranges busy code well.
- **A cautious CPU target.** The .NET 11 runtime notes say AOT builds must by default target a "lowest common denominator" set of CPU instructions. This can reduce speed. The JIT compiles for the real CPU it runs on.
- **Slower dynamic features.** Learn says `System.Linq.Expressions` is always interpreted (not compiled) under Native AOT.

A 12% throughput loss fits with losing dynamic PGO. Now look at the money, with illustrative numbers:

| | Feed service |
|---|---|
| Nodes before | 200 |
| Extra nodes after AOT | 20, running all day |
| Pod starts a day | about 50 |
| Start-up saved | 50 × 2.2 s = 110 pod-seconds a day |

You pay for twenty nodes for 86,400 seconds a day, to get back 110 pod-seconds of start-up. For a service that runs all the time, this is a bad deal. For a function that scales to zero and starts thousands of times a day, it is a great deal.

There is also a cost in what works. Learn's ASP.NET Core table says **MVC is not supported** under Native AOT, and Minimal APIs are partly supported. A rule for all 300 services forced rewrites, whatever the speed result.

**How to prove it:** for each service, test both JIT and AOT builds under load like production. Compare throughput per core at the p99 target, time until ready, and memory.

**2. Production architectural fix**

Rewrite the rule so teams **choose by total cost while meeting the SLO**, not by one number.

1. **Group services into types:**
   - *Starts often or scales from zero* (functions started by events, jobs, command-line tools, small sidecars): Native AOT by default.
   - *Runs a long time and needs high throughput* (feed, messaging, ranking): JIT with ReadyToRun and dynamic PGO by default. ReadyToRun means code is partly compiled in advance. Learn says tiered compilation replaces often-used ReadyToRun methods with JIT code. So you keep peak speed and still start faster.
   - *Busy in bursts but long-running*: decide by testing.
2. **Require a scorecard with both builds.** The platform's build template makes both. CI runs a fixed load test and reports cost per million requests at the SLO, time from start to ready, and memory. The service owner picks the cheaper build and records the decision.
3. **Tune AOT where you choose it.** Learn documents `OptimizationPreference` set to `Speed` for higher peak throughput. If all servers are the same, target the CPU instructions they really have (shape only - check the current docs).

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

4. **Fix slow starts where the real cause is.** For long-running services, slow scale-out usually comes from connecting to other services and warming up, not from starting the process. Open connections early, keep a small number of warm copies, and scale on an early warning signal.

**Who decides.**

- Platform engineering owns the templates and the scorecard.
- The architecture forum owns the service-type rule and approves exceptions.
- FinOps (the cloud cost team) tracks node count and cost per million requests for the 20 services that cost most.
- Change the feed and messaging services back first, because they hold most of the 10%. Review the others at their next release.
- Success means: long-running services are back to the old node count, and faster start-up is kept where it pays.

**3. Key trade-offs**

| Build | Start-up | Steady state | Other |
|---|---|---|---|
| Native AOT | Fastest. No slow warm-up period | Lower peak. No dynamic PGO | Less memory. Limits on trimming and reflection |
| JIT plus ReadyToRun | Fast | Full peak after tier-up | Larger files (Learn: two to three times) |
| Plain JIT | Slowest | Full peak | Warm-up period after each start |

**Where this stops working:** the company may move long-running services to pods that live only minutes (for cheap spot machines or scale-to-zero). Then start-up cost matters most, and AOT wins even for feed and messaging.

**Edge cases and exceptions:**

- **Trimming failures on rare code paths.** Trimming removes unused code. Libraries that use reflection (finding code at run time) can pass tests and then fail on a rarely used path. Treat AOT warnings as errors, and cover rare paths in integration tests.
- **Servers with different CPUs.** An AOT program built for newer CPU instructions cannot run on older nodes in the same pool. Group node pools by CPU generation, or keep the basic target.
- **Measuring start-up wrongly.** "2.5 s" is often the time for the process to start, not the time until it can serve within the p99 target. Measure the time to the first request within SLO. If not, the comparison favours the build with less warm-up measured.

#### Follow-up question and quick answer

> **Follow-up:** Native AOT uses less memory. Can we not fit more pods per node and win back the 10%?
>
> **Quick answer:** Only if the services are limited by memory. Feed and messaging services that run out of CPU first gain nothing from smaller pods, because you still need more cores. The scorecard decides it: measure cost per million requests at the SLO with each build packed as well as possible.

> 🔗 **Go deeper:** [Q248. Start-time standard for 400 retail container images](#perf-m05/h-q248-start-time-standard-for-400-retail-container-images) · [Q230. Tiered JIT warm-up after every authorisation scale-out](#perf-m05/h-q230-tiered-jit-warm-up-after-every-authorisation-scale-out)

> **Mini-challenge:** *(Enterprise Architect)* A banking group has a shared Redis layer in front of its customer-reference database. It serves 60 services: 200,000 reads a second at a 98% hit ratio, with the database at 30% CPU (illustrative). To save money, the FinOps board wants to halve the cache memory. A supplier's model says the hit ratio will fall to 95%, "a three-point dip". Month-end traffic is 1.3 times normal. Would you approve it?

<details><summary>Answer</summary>

No. The surprise: a fall of three points in the hit ratio means two and a half times more database reads. The database feels misses, not percentages ([Q416](#perf-m09/h-q416-bots-hammer-the-database-through-absent-negative-caching)).

- Misses go from 2% × 200,000 = 4,000 a second to 5% × 200,000 = 10,000.
- Say database CPU follows reads (illustrative). Then 30% becomes 75%, and 97.5% at month-end.

Queues do not grow in a straight line.

- The waiting factor ρ ÷ (1 − ρ) is 0.3 ÷ 0.7 = 0.43 today.
- It becomes 3 on a normal day and 39 at month-end. That is about 90 times today's queueing ([Q421](#perf-m09/h-q421-speculative-prefetch-doubles-backend-load-at-peak)).

Also, 95% is hopeful. A smaller LRU cache loses the fairly active middle part of the working set first ([Q419](#perf-m09/h-q419-post-deploy-cache-warming-evicts-the-hot-set)).

Approve a rule instead:

- Each shared cache gets a miss budget, in reads a second, compared with the database's capacity budget ([Q413](#perf-m09/h-q413-raising-every-autoscaling-ceiling-slowed-the-whole-sale)).
- Any change to cache size or TTL needs a replay of real traffic. It must show the database peak under 60% (illustrative).
- It also needs a business case that shows the cost of extra database capacity next to the cache saving.

</details>

## Measurement traps: averages, sampling and coordinated omission (Q423–Q430)

### Q423. Checkout p99 improves because failures got faster

> **Scenario.** After a release, a marketplace's checkout dashboard shows p99 falling from 900 ms to 310 ms, and the team plans to cut capacity. But order volume fell 6% in the same hour. The release added a 300 ms timeout on the address check call, so 8% of checkouts now fail quickly with an error. The delay measure counts every reply the same. What does the dashboard really show, and how would you measure delay and errors so this cannot fool you again?

> **The idea:** If slow requests now fail early, the delay number improves. Measure successful requests and failures separately.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the checkout chart says checkout became three times faster. In fact, the slowest checkouts did not get faster. They now fail after about a third of a second. The chart counts a quick "sorry, something went wrong" as a fast checkout. Meanwhile, 6% of orders quietly disappeared.

**The everyday analogy:** a call centre proudly reports that the average call time is now half as long. The reason is a new rule: any call over five minutes is cut off. The difficult callers, who needed help most, now hang up angry and go to a competitor.

Where the analogy fails: a cut-off caller may ring back and get through. Some failed checkouts also try again and succeed. That is why orders fell 6%, not the full 8%.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you read a lower p99 as "checkout got faster". In fact, the group being measured changed.

Before the release, the slowest checkouts were waiting for a slow address check. They set the 900 ms p99. The new 300 ms timeout cuts off exactly those requests. So the slowest 8% of checkouts became fast **errors**. The metric counts them like any other response.

The new p99 is just the timeout plus a little extra: 300 ms plus about 10 ms gives the 310 ms on the chart. **The dashboard is measuring the timeout setting, not the checkout.**

- 8% of checkouts fail, and orders fell 6%. The difference of about 2 points is shoppers who tried again and got through.
- Successful checkouts are not faster at all. Those that get through take the same time as before. Only the slowest ones are gone, because they now fail.
- If you cut capacity based on this, you remove spare room while 8% of the money path is failing.

**How to prove it:** split the same latency histogram by result (success or error), and plot orders per minute against the forecast. In Application Insights, the `requests` table has `success` and `resultCode`:

```kusto
// shape only - check the current docs
requests
| where timestamp > ago(6h) and name has "checkout"
| summarize p99 = percentile(duration, 99),
            calls = count()
    by success, bin(timestamp, 10m)
| order by timestamp asc
```

Before the release you should see one line. After it, a fast error line appears at about 300 ms, with about 8% of calls.

**2. Production architectural fix**

1. **Stop the damage.** Pause the capacity cut. Make address checking **fail open**: when it times out, accept the address, mark the order to be checked later, and let checkout continue. The address check is only advice. Losing an order is worse than reviewing an address.
2. **Set the timeout from real data, not hope.** Measure how long the address service really takes. Set the timeout near its p99.9, with a fallback (a plan B). Do not pick a round number below its p99.
3. **Count good events out of valid events.** The checkout SLI (the measure of service quality) is a share of valid checkout attempts. It counts those that **succeed and** finish in time (for example 1 s, illustrative). An error is a bad event, however fast it is. One number now covers both speed and correctness.
4. **Always split latency by result.** ASP.NET Core's `http.server.request.duration` histogram has `error.type` and `http.response.status_code` attributes. So dashboards can show success time and error time as separate lines. Never chart one mixed percentile for a path that earns money.
5. **Show business numbers next to technical ones.** Use the same dashboard as the latency SLI. Put orders per minute against forecast there, and the share of baskets that become orders. A faster latency together with fewer orders is a warning that should alert someone.
6. **Block releases on all three.** A canary (a small first release) must not raise the error rate. It must not lower orders per minute beyond normal variation. It must not make success-only p99 worse. A release that improves mixed p99 while errors go up fails the check.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fail open on address check | Orders come back | Some bad addresses reach delivery. You need a review queue |
| Good-over-valid SLI | One honest number | Teams must agree what "valid" means |
| Success-only latency | You see the speed of real checkouts | Errors need their own panel and alert |
| Business-number checks | Catch what technical metrics miss | Need a forecast. Noisy when traffic is low |

**Where this stops working:** some fast failures are correct and expected. An example is a shopper's wrong card number, which returns a 4xx code. Counting these as bad events blames the service for user input. Remove them from valid events, but only with clear rules that have been reviewed.

**Edge cases and exceptions:**

- **Hidden errors returned as 200.** Some services return a success code with an error inside. Judge the result by the business outcome (an order ID was created), not only the status code.
- **Dropped connections.** If the shopper closes the app during checkout, the server may log nothing, or a "client closed" status. Count this from the app or browser, or you never see the loss.
- **Retries create copies.** A shopper who tries again after a fast error may create two orders, if the first one actually finished further down the line. Use an idempotency key for each checkout attempt.

#### Follow-up question and quick answer

> **Follow-up:** The product team says a fast error is better than a slow loading spinner. Are they not right?
>
> **Quick answer:** Sometimes. If the service is essential, a quick error lets the user try again. Then measure it honestly: the error is still a bad event, and the target becomes "fail fast *and* rarely". For a check that is only advice, like address checking, a fallback is better. Then the shopper sees no spinner and no error.

> 🔗 **Go deeper:** [SLI design: good events over valid events](#sre-slos/h-sli-design-good-events-over-valid-events) · [Q353. Orders fall 30 percent while every dashboard is green](#perf-m07/h-q353-orders-fall-30-percent-while-every-dashboard-is-green)

### Q424. Fraud service says 12 ms, its caller sees 95

> **Scenario.** A card company's fraud service reports a p99 of 12 ms, measured from when its handler starts to when it returns. The authorisation service that calls it sees a p99 of 95 ms for the same requests. The network team has been asked to upgrade the link. Packet captures show network time under 2 ms. Where can the missing 80 ms be, and how would you measure both sides so the gap is explained instead of argued about?

> **The idea:** Time can be spent inside a program before your timer starts or after it ends. Measure from both sides of the call.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the fraud team says its checks take 12 ms. The payment team that calls it sees 95 ms. Both teams measure honestly, but they start and stop their clocks at different places. The network between them takes only 2 ms, so upgrading it fixes nothing. The time is lost inside the two programs, waiting in queues.

**The everyday analogy:** a passport office times each appointment from when the person sits at the desk until the officer stamps the form: four minutes. The people time it from when they walk in the door: forty minutes. The difference is the ticket machine, the waiting room and the photo booth. The officer sees none of them.

Where the analogy fails: in software, both sides have waiting rooms. The caller waits for a connection before the request even leaves.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the gap is "between" two services, so people think it is the network. A packet capture (a record of network traffic) proves it is not. 95 − 12 − 2 leaves about **81 ms inside the two programs**.

That is before the handler (the code that does the work) starts, after it returns, or in the caller before it sends.

Also, you cannot subtract p99 values. The slowest 1% for the caller may not be the same requests as the slowest 1% for the fraud service. You need the times broken down for each request, not two percentiles.

Where the 81 ms can hide:

| Where | What happens | Signal (.NET metric) |
|---|---|---|
| Caller, before sending | All pooled connections are busy. The request waits | `http.client.request.time_in_queue` |
| Caller, new connection | DNS, TCP and TLS setup | `dns.lookup.duration`, `http.client.connection.duration` |
| Caller, retries | A retry handler tries again. One client span covers both tries | Attempt count on the span |
| Caller, after response | The next step waits for a thread-pool thread | `dotnet.thread_pool.queue.length` |
| Fraud service, before handler | Connections or HTTP/2 streams wait in Kestrel (the .NET web server) | `kestrel.queued_connections`, `kestrel.queued_requests` |
| Fraud service, middleware | Sign-in checks, logging, reading the request body | Server span minus handler span |
| Either side | GC pauses | `dotnet.gc.pause.time` |

A span is one timed step in a trace. Learn says `http.server.request.duration` starts only after the headers are read and the `HttpContext` is created. So even the server's own histogram misses time spent queuing before that. The fraud service's handler timer misses even more.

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

1. **One trace, four time points.**
   - Pass the W3C trace context along (the .NET default).
   - Record a client span in the caller. Record a server span and a handler child span in the fraud service.
   - Then for each request you have: client start, server start, handler start and end, server end, client end.
2. **Calculate the gaps for each request first, then the percentiles.**
   - Use durations. Never compare clock times from two machines, because clocks drift.
   - Client span minus server span = caller queueing + network + anything before the server span.
   - Server span minus handler span = middleware and writing the response.
   - Take the slowest 1% of client spans and add up the gaps.
3. **Show one shared panel.** Both teams look at the same breakdown. An illustrative result: pool wait 45 ms, thread-pool delay 20 ms, Kestrel queue 10 ms, middleware 4 ms, network 2 ms and handler 12 ms. Now the argument becomes a list of jobs to do.
4. **Fix what it shows.** Common fixes:
   - Pool wait: allow more connections per server, or several HTTP/2 connections (`EnableMultipleHttp2Connections`, shape only - check the current docs), and keep connections warm.
   - Thread-pool delay: remove sync-over-async calls (blocking a thread while waiting). Raise the minimum worker threads only as a short-term fix.
   - Kestrel queue: add replicas or use less CPU per request.
   - Retries: give the fraud call a time budget, so a retry never runs after the deadline for approving the payment.
5. **Guardrail.** Set the SLO where the customer feels it: the payment approval service's client span. The fraud team's SLO uses the full server span, not the handler. Alert when the client-minus-server time is more than a set share of the budget.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Full span breakdown | Ends the argument with facts | Many spans. Needs tail sampling to keep slow traces |
| More connections | Removes pool wait | More sockets and TLS sessions on the fraud service |
| SLO measured at the caller | Matches what the customer feels | The fraud team is judged partly on the caller's behaviour |
| Network upgrade | Nothing here | Money spent to save part of 2 ms |

**Where this stops working:** the breakdown may show that most of the gap is in a sidecar proxy (a helper next to the app). Or it may be in a queue on the node. Application spans cannot see it. You then need proxy metrics or very low-level (eBPF) timing for that hop.

**Edge cases and exceptions:**

- **Sampling hides the slow ones.** With head sampling (deciding at the start) at 1%, the slowest requests hardly appear. Use tail sampling, which decides at the end and keeps every trace above a time limit.
- **Retries inside one span.** A retry handler can put two attempts inside one client span. Then a timeout plus a fast retry looks like one slow call. Record each attempt as its own child span.
- **Clocks that differ between machines.** Comparing a time from the caller with a time from the fraud service can show a negative network time. Only compare durations measured on one machine.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team says queueing on the caller's side is not their problem. Is that right?
>
> **Quick answer:** The owner is whoever causes it. Pool wait and thread-pool delay belong to the caller. Kestrel queueing and middleware belong to the fraud service, so its SLO must use the full server span. The shared breakdown gives every millisecond to a team, so no one team owns all 81 ms by default.

> 🔗 **Go deeper:** [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see) · [Q308. CI latency tests miss coordinated omission](#perf-m06/h-q308-ci-latency-tests-miss-coordinated-omission)

### Q425. Feed p99 pinned at the top histogram bucket

> **Scenario.** A social app works out feed p99 from a delay histogram whose highest bucket edge is 1 second. For three weeks, p99 has shown exactly 1.0 s. The team calls it steady and within the 1.2-second target. Meanwhile, complaints about slow feeds have doubled, and a sample from users' devices shows some feeds take six seconds. Why is the server p99 stuck, what is it hiding, and how would you design buckets and alerts so the slow tail stays visible?

> **The idea:** A histogram can't report above its highest range. A number stuck exactly on an edge is a warning.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the tool that measures feed speed cannot count past one second. Anything slower is recorded as "one second or more". So the chart has shown exactly one second for three weeks, while real users wait up to six. The team calls this stable. But the number cannot move, however bad things get.

**The everyday analogy:** a car park's waiting-time sign has only two digits for minutes. So it shows 59 whether a driver waited one hour or three. The manager reports "under an hour every day".

Where the analogy fails: a sign stuck at 59 at least looks strange. A histogram quietly returns a round 1.0, which looks fine because it is just under the 1.2-second target.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think a flat p99 means a stable system. A percentile stuck exactly on a bucket limit is a sign of a problem with the measurement, not the service.

A classic Prometheus-style histogram counts requests in buckets (time ranges). The last bucket is called `+Inf` and has no upper limit. The Prometheus documents say: if a percentile falls in the highest bucket, `histogram_quantile` returns **the upper limit of the second-highest bucket**.

Here the last real limit is 1 s. So whenever more than 1% of requests take over 1 s, p99 shows exactly 1.0.

So the reported p99 can never be more than 1.0 s. **This dashboard can never show that the 1.2 s target was missed.** It is not a measurement. It is only a flag that means "more than 1% of requests took over a second".

The data still knows the **share in the top bucket**. Say 4% of feed loads (illustrative) take more than 1 s. Then the true p99 is somewhere between 1 s and the slowest request. The client sample says that could be six seconds. Complaints doubling fits a top bucket that is growing.

Also, the server histogram only covers server time. The client also sees DNS, the mobile network, retries and drawing the page. So the client's slow cases are always longer. You need both views.

**How to prove it:** for each hour over the three weeks, run `rate(..._bucket{le="+Inf"}) - rate(..._bucket{le="1"})` and divide by the `+Inf` rate. A rising line under a flat p99 tells the whole story.

**2. Production architectural fix**

1. **Report the honest number today.** Publish "share of feed loads over 1 s" from the current buckets. No new deploy is needed, and this number moves.
2. **Set new buckets around the target.**
   - Put a limit **exactly at 1.2 s**, put several limits near it, and extend the range to 10 or 30 s.
   - For example: 0.1, 0.25, 0.5, 0.75, 1, 1.2, 1.5, 2, 3, 5, 10, 30 (illustrative).
   - Learn lists OpenTelemetry's default buckets for `http.server.request.duration` as going up to 10 s. So this service's own buckets made the range shorter.
3. **Make the SLO a limit, not a percentile.** "99% of feed loads finish within 1.2 s" is the count at or below 1.2 s divided by the total. With a bucket limit at 1.2 s, this is exact, with no estimating.
4. **Consider exponential histograms.** OpenTelemetry exponential histograms and Prometheus native histograms change their buckets to fit the data, so there is no fixed top to hit. Check that your monitoring system, including Azure Monitor managed Prometheus, accepts them before you depend on them (check the current docs).
5. **Alert on what the old dashboard hid.**
   - Burn-rate alerts (how fast you use up your allowed errors) over several time windows, on the 1.2 s SLI.
   - An alert when the share above the top bucket limit passes 0.5% (illustrative).
   - An alert about the alerts: when any reported percentile equals a bucket limit for more than an hour.
6. **Add the client view.** Record feed load time in the app as its own histogram with the same limits, sent with the app's usage data. Show server and client SLIs side by side.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| More buckets | You see times over 1 s | The number of data series grows with buckets × label combinations |
| A limit at the target | Exact SLI | Buckets are tied to today's target |
| Exponential histograms | No fixed range to outgrow | Not all systems support them. Raw data is harder to read |
| Client-side histogram | Shows what users feel | Mobile sampling and late uploads |

**Where this stops working:** there may already be many labels (per endpoint, region, app version). Then more buckets multiply the data series and the cost. Remove some labels from the histogram, or move to exponential histograms with a limit on detail.

**Edge cases and exceptions:**

- **Old and new buckets mixed during the change.** One query over pods with old buckets and pods with new buckets gives nonsense. Rename the metric or add a label for the layout. Run both for a while before you switch dashboards.
- **Wide buckets look more exact than they are.** Estimating p99 inside a bucket from 2 to 5 seconds assumes an even spread. Report "between 2 and 5 s", or the share above the target, not "3.4 s".
- **Timeouts that are never recorded.** If a gateway cuts off a request before the app records it, it never reaches the histogram. Count gateway timeouts as bad events in the SLI.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the top bucket to 60 s and keep everything else?
>
> **Quick answer:** That stops the frozen number but leaves one huge bucket from 1 to 60 s. Then p99 is only a guess somewhere inside it. You need bucket limits near the target and across the range where the slow requests really are. You also need the limit-based SLI, which needs no estimating at all.

> 🔗 **Go deeper:** [Computing percentiles honestly: histograms and bucket boundaries](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Q320. Histogram buckets freeze p99 at exactly 1 second](#perf-m07/h-q320-histogram-buckets-freeze-p99-at-exactly-1-second)

### Q426. Real-user monitoring never sees the users who leave

> **Scenario.** A fashion shop's real-user monitoring shows a mobile p75 page load of 2.1 s, so the team says speed is fine. The monitoring script loads after the main content and sends its data when the page finishes loading. Data shows 18% of mobile visits end before that, mostly on slow networks, and those users never appear. Why is the reported p75 too good, and how would you measure the experience of users who leave?

> **The idea:** A measurement that reports only at the end misses people who leave early. Those are often the slowest visits.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the tool that measures page load speed only reports visitors who wait until the page has fully loaded. Almost one mobile visitor in five gives up before that, usually because their connection is slow. These are exactly the people with the worst experience, and the tool never hears from them. So the report looks much better than the truth.

**The everyday analogy:** a rail company gives out feedback cards at the last station. Passengers who gave up during a long delay and left at an earlier stop never get a card. So the survey says journeys are fine.

Where the analogy fails: the railway sells everyone a ticket, so it can count who left. A page needs an early signal to know a visitor was ever there.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the team treats the p75 of measured visits as the p75 of all visits. This is survivorship bias (only counting those who stayed). The measurement starts late and only reports at the end.

Two design choices cause this:

- **The script loads after the main content.** A visitor who leaves before then never runs it at all.
- **The beacon (a small message sent back) is sent when loading ends.** A visitor who leaves after the script starts, but before loading ends, sends nothing.

Now the maths.

- Measured visits are 82% of all visits.
- The 18% who left were mostly on slow networks. So assume (carefully) that they were all slower than every measured visit.
- Then the true p75 for all visits is at position 0.75 ÷ 0.82 ≈ **0.915** of the measured visits.
- **So the honest p75 is about the measured p91 or p92.** On a mobile shop site, that is often double the reported figure.

There is a second loss. On mobile, the end-of-visit events that many scripts use often do not fire. MDN says `unload` and `pagehide` are not reliable, especially on mobile. It advises sending on `visibilitychange` instead.

**Worked example:** say the measured data has p75 = 2.1 s and p92 = 4.6 s (illustrative). Once you count the people who left, the "healthy 2.1 s" becomes about 4.6 s. That is far over the 2.5 s p75 that web.dev calls "good" for Largest Contentful Paint (the time until the main content shows).

**How to prove it:** count page requests on the server and RUM (real user monitoring) beacons for each page. Their ratio shows how many visits you see. Then split this by network type and country. If you see fewer visits where networks are slow, the bias is confirmed.

**2. Production architectural fix**

1. **Start measuring from the first byte.** Put a tiny piece of script at the top of the HTML `head`. It records the page visit, registers `PerformanceObserver` listeners with `buffered: true` (so they also see drawing events that already happened), and creates a page-view ID.
2. **Send early, and send often.**
   - Send a small "arrived" beacon as soon as the script runs.
   - Then send the final beacon when `visibilitychange` changes to hidden, using `navigator.sendBeacon`, as MDN advises.
   - A visitor who leaves now gives you "arrived at 0.4 s, left at 5.2 s, no LCP" (LCP is Largest Contentful Paint).
3. **Count people who left as slow, not as missing.** If a visit ends before LCP, its load time is at least as long as they stayed. Include these visits in p75 using that minimum time. Also report the **share who leave before LCP** as its own metric.
4. **Use the server's view as the total.** CDN and origin logs see every request, including visitors whose JavaScript never ran. Join them to beacons by page-view ID or request ID. Then you have time to first byte and bytes sent for everyone.
5. **Split the data, do not average it.** Report p75 by device type, network type and country, as web.dev advises for mobile and desktop. One mixed number hides the slow-network group, where the leavers are.
6. **Check against independent data from real users.** The Chrome UX Report gives p75 data from real Chrome users, collected by the browser, not your script. If it disagrees with your RUM, trust neither until you know why.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Script at the top of the head | Sees almost everyone | A few KB that the page must load first. It must be tiny |
| Early and final beacons | Leavers are counted | More beacon traffic. Remove duplicates by page-view ID |
| Using minimum times for leavers | Honest p75 | Harder to explain than one number |
| Joining server logs | The true total | Needs a shared ID and a data pipeline |

**Where this stops working:** some visitors leave before the HTML even arrives (DNS or TLS failure, or a very slow first byte). No page script can see them. Only CDN and edge logs, or the browser's own data, can.

**Edge cases and exceptions:**

- **Pages restored by the back/forward cache.** The browser can restore a page almost instantly (the bfcache). This can fill the data with loads near zero. Detect these (`pageshow` with `persisted`) and report them separately.
- **Ad blockers drop beacons.** Some visitors block monitoring addresses, and these visitors are not random. Send beacons to your own domain, and compare coverage with server logs.
- **People who leave fast but are not unhappy.** A shopper who quickly clicks a link leaves before LCP because they are fast, not annoyed. Separate "moved to another page on the site" from "closed or went back".

#### Follow-up question and quick answer

> **Follow-up:** Marketing says the 18% are bots and bargain hunters who would never buy. Can you leave them out?
>
> **Quick answer:** Remove bots only with evidence: known user agents, no clicks or touches, data-centre IP ranges. The others are people on slow networks. They are real customers, not noise. Check how often they buy on the visits where they do stay. If it is close to the average, the slow pages are costing you real orders.

> 🔗 **Go deeper:** [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see) · [Q188. Fast servers and slow first frames](#perf-m04/h-q188-fast-servers-and-slow-first-frames)

### Q427. Bimodal video start times hide a cache-miss population

> **Scenario.** A short-video app reports a median time to first video frame of 0.9 s and a mean of 2.2 s. The media team suggests a new video format that should cut every start by 20%. A histogram shows two peaks: cache hits start in about 0.4 s, while cache misses, 30% of plays, start in about 4.5 s. Why is an equal 20% gain the wrong goal here, and which change would really move the numbers users notice?

> **The idea:** Two groups need two answers. Improving every start by the same share may not help the slow group enough.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** most videos start almost at once, because a nearby server already has them. Three in ten have to be fetched from far away, and take more than four seconds. A new codec (video compression method) makes every start a fifth shorter. This hardly helps the fast ones. It also does not change why the slow ones are slow. The cause is the fetching, not the file size.

**The everyday analogy:** a school bus serves a town. Seven children in ten live five minutes from school. Three live in villages 45 minutes away. A bus with a 20% faster engine saves the town children one minute and the village children nine. The village children still arrive last. A second pick-up point near the villages would change their morning completely.

Where the analogy fails: a cache can bring the "village" closer for some videos without moving the school. It does this by copying popular videos to the edge (servers near users) in advance.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the data has two humps (two separate groups), but you treat it as one group. Then the same percentage cut seems to help everyone equally.

First, check the scenario's own numbers.

- If both humps were narrow, the mean (average) would be 0.7 × 0.4 + 0.3 × 4.5 = 0.28 + 1.35 = **1.63 s**, not 2.2 s.
- Also, with 70% of plays at about 0.4 s, the median (middle value) would be inside the hit group, near 0.4 to 0.5 s, not 0.9 s.

So the humps must be wide:

- For a mean of 2.2 s, misses must average (2.2 − 0.28) ÷ 0.3 ≈ **6.4 s**. The miss group has a long tail beyond 4.5 s.
- A median of 0.9 s means the hit group is spread out too. 0.9 s is about the 71st percentile of hits (0.5 ÷ 0.7).

This makes the case even stronger. Now look at the percentiles users feel:

- **p75 and p90 are in the miss group**, because hits are only the fastest 70%. The p75 user had a cache miss.
- The codec saves 20% of 0.4 s on a hit: **0.08 s**. Nobody notices this.
- On a miss, most of the 4.5 to 6.4 s is fetching the first segment (the first few seconds of video). It comes from the origin through the CDN's miss path. That means network round trips, slow origin storage and queues. A smaller file only shortens the transfer part. So the real saving on misses is well below 20%.

**How to prove it:**

- Mark each play with the cache status at the edge server that sent the first segment.
- Split time to first picture into DNS, connect, first byte and download, separately for hits and misses.
- If time to first byte is most of the miss time, a codec cannot help.

**2. Production architectural fix**

Set targets for the **share of starts under 1 s** and **p75 by cache status**. Then move plays from the miss group to the hit group.

1. **Let the app fetch the first segment of the next videos early.** The app knows the next two or three videos. While the current one plays, fetch only their first few seconds. Then the miss happens before the user swipes. Limit it by bytes, and skip it on low-data connections.
2. **Raise the edge hit ratio.**
   - Copy the first segments of fast-growing videos to the edge early, before they become very popular.
   - Add a middle cache for each region, or an origin shield (a cache that protects the origin), if your CDN offers one. Then a miss at one edge site hits a regional copy, not the origin (check your CDN's current docs).
   - Keep video segments cached longer. Once made, they never change.
3. **Make misses cheaper.** Keep the first segment small (one or two seconds). Start at a lower bitrate (quality), then step up. Serve first segments from the fastest storage, copied to every region where you have viewers.
4. **Only then think about the codec,** for bandwidth cost and quality on slow networks. Judge it on p75 and data cost, not the median.

**Worked comparison (using the 6.4 s miss average worked out above):**

| Change | Hit share | Mean start | p75 sits in |
|---|---|---|---|
| Today | 70% | 2.2 s | Miss group |
| Codec, a generous 20% on all | 70% | about 1.76 s | Miss group |
| Hit ratio to 85% | 85% | about 1.3 s | Hit group, under 1 s |

Moving 15 points of plays from about 6.4 s to 0.4 s cuts the mean by 0.15 × 6.0 = 0.9 s. More important, it moves p75 into the hit group.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| App fetches next first segments early | No misses while swiping the feed | Bandwidth used on videos nobody watches |
| Early copying and a middle cache | Higher hit ratio for everyone | Storage and outgoing data at the edge. You must predict popularity |
| Small first segment, low starting bitrate | Faster misses | Lower quality for a moment at the start |
| New codec | Lower bandwidth bills | Encoding cost. Device support. Little gain in start time |

**Where this stops working:** most misses may be for videos that really are unpopular, which nobody will watch twice. Then early copying wastes storage. The only option left is to make the miss path faster (regional origin copies and small first segments).

**Edge cases and exceptions:**

- **New uploads always miss.** A video posted a minute ago is in no cache. Send its first segment to edges in the uploader's main regions as soon as encoding ends.
- **Plays from the phone's own cache.** A video already on the phone starts almost at once and makes the hit group look better. Record these separately from edge hits.
- **Early fetching on mobile data.** Users with limited data plans pay for every segment fetched early. Respect data-saver settings, and measure how often these segments are actually watched.

#### Follow-up question and quick answer

> **Follow-up:** The media team says the codec is already paid for and almost done. Should you stop it?
>
> **Quick answer:** No. Release it for what it is good at: less bandwidth and better quality on slow networks. But stop calling it the fix for start time. Fund the hit-ratio work, measured by p75 and the share of starts under 1 s. Report the two results separately.

> 🔗 **Go deeper:** [Q105. Long-tail video misses drag APAC first frame](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame) · [Q315. Bimodal feed latency the average describes nobody](#perf-m07/h-q315-bimodal-feed-latency-the-average-describes-nobody) · [Why averages lie: a worked example](#sre-slos/h-why-averages-lie-a-worked-example)

### Q428. Fast API calls but four percent slow journeys

> **Scenario.** A bank's board report says 99.9% of mobile banking API requests finish within 500 ms, so slowness affects only one customer in a thousand. A normal journey from login to payment makes 40 API calls, and the complaints team says far more customers report slow payments. If slow calls happen independently, what share of journeys hits at least one? Why is the board wrong, and what should the bank report to the board and regulator instead?

> **The idea:** One journey makes many calls. A rare slow call becomes common when you count journeys.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the board was told that only one request in a thousand is slow, so only one customer in a thousand notices. But one payment uses forty requests, and the customer waits for all of them. The chance that at least one is slow is about one journey in twenty-five. That is forty times worse than the board thinks. A journey here means everything the customer does to finish one task.

**The everyday analogy:** a drive to work passes 40 traffic lights. Each light gets stuck on red only one time in a thousand. Most days are fine. But about one drive in 25 meets at least one stuck light. Over a month, most daily drivers will have a bad morning.

Where the analogy fails: traffic lights fail on their own. Slow API calls often come together, from the same overloaded server or the same weak phone signal. This changes the numbers in both directions.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** the board reads a number about requests as a number about customers. Customers feel whole journeys. A journey is slow if any call it waits for is slow.

If calls are independent (one does not affect another):

- Chance that a journey has no slow call = 0.999^40.
- ln(0.999) ≈ −0.0010005. Times 40 is about −0.04. e^−0.04 ≈ 0.9608.
- So **about 3.9% of journeys**, roughly 1 in 25, have at least one call over 500 ms. That is **39 times** the board's number.

Now per customer. Say a customer makes 10 payment journeys a month (illustrative). Then 1 − 0.9608^10 ≈ 1 − 0.67 = **33%** of active customers have at least one slow payment. This matches what the complaints team hears much better than "one in a thousand".

Three more reasons the real picture is different:

- **Correlation (slow calls come together).** One weak node, one shard, or one customer with a weak signal. Then fewer journeys are hit, but those hit get several slow calls and become very slow.
- **Mixed call types.** The 99.9% mixes fast reads (balance checks) with slower writes. The payment calls in the complaints may have a much worse tail than average.
- **Measured on the server.** Timing at the API misses mobile network time, retries and the app drawing the screen. The customer waits for these too.

Say you want 99.9% of *journeys* under the limit, with 40 independent calls. Then each call must meet it 0.999^(1/40) ≈ **99.9975%** of the time. That is not a realistic target for one call. So the fix must change the journey, not just make the API target stricter.

**2. Production architectural fix**

1. **Measure whole journeys, on the phone.** Make the mobile app give every journey from login to payment a journey ID, passed through all 40 calls. The SLI is "share of payment journeys finished within X seconds". Measure from the customer's tap to the confirmation screen.
2. **Report customers, not requests, to the board.** Add "share of active customers who had at least one slow or failed payment journey this month", by customer group. This is the number the complaints team sees.
3. **Make fewer calls.**
   - A backend-for-frontend (a server layer built for one app) can turn 40 calls into about 8 (illustrative).
   - With 8 calls, 1 − 0.999^8 ≈ 0.8% of journeys meet a slow call. That is five times better, before any service gets faster.
   - Run independent calls in parallel. Cache data that does not change during a journey.
4. **Connect it to what regulators look at.**
   - UK firms have had to keep each important business service within its impact tolerance (the most disruption allowed) since 31 March 2025.
   - The EU DORA rules have applied since 17 January 2025.
   - Both look at services to customers, not API calls. "Making a payment" is an important business service. Journey SLIs and their trend show that you stay within tolerance, and how close you came.
5. **Decide who owns it.** Journey targets belong to the product owner of the journey. The error budget (the amount of failure allowed) is shared by the 10 or so teams whose services it uses. API targets stay underneath, for engineers to find problems.

**What the board report should show:**

- Journeys finished within the limit, for the top five journeys.
- The customer-level number.
- The trend against the error budget.
- The worst groups (device, region, network).
- The change in the number of calls per journey.

**Rollout.** Start with payments and login, which get the complaints. Then the other important business services. Success means the journey SLI and complaints move together, and the board's number no longer disagrees with the complaints team.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Journey SLIs measured on the device | Shows what customers feel | App changes. Consent and privacy review |
| Customer-level metrics | Match complaints | Must link data by identity. Small groups give noisy numbers |
| Backend-for-frontend | Fewer calls, less chance of a slow one | One more service to own. It can grow too large |
| Keep API targets per call | Each team can find its own problems | Misleading if the board sees only these |

**Where this stops working:** slowness may come mostly from one shared cause (a core-banking batch window, for example). Then the independence maths shows too many customers affected, and too little pain for each. In that case, also report how bad it is: p95 journey time during that window.

**Edge cases and exceptions:**

- **Background calls.** Some of the 40 calls (analytics, early loading) do not block the screen. Count only calls the user waits for. If not, the journey looks worse than customers feel.
- **Retries that hide slowness.** The app may retry a slow call quietly and succeed. The journey still felt slow. Record the attempts for each call.
- **Face scans and one-time codes.** Waiting for these is the user's time, not the system's. Mark them and leave them out of the journey SLI. Otherwise the bank is blamed while the customer is looking for their phone.

#### Follow-up question and quick answer

> **Follow-up:** The CFO (finance chief) asks whether 4% slow journeys costs any money. What do you show?
>
> **Quick answer:** Compare journey speed with results, for slow and normal journeys. Look at how many are given up, how many are tried again, and how many lead to complaint calls. Slow journeys may be given up or end in a call more often. If so, multiply by the cost per call and by lost payments. Then 4% becomes a money figure. The CFO can compare it with the cost of a backend-for-frontend.

> 🔗 **Go deeper:** [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q429. Synthetic probes in data centres certify a slow site

> **Scenario.** A retail group's web agency gets a bonus when pages load in under 1 second. This is measured by synthetic probes (robot tests) every five minutes. They run from cloud data centres on fast links with warm caches. The probes show 0.7 s everywhere. Real users in Latin America on mid-range phones see a p75 of 3.8 s. The agency says it has met the contract. What do the probes measure and miss, and how would you rewrite the speed terms?

> **The idea:** A robot test on a fast network shows only the best case. Judge users' speed with data from real users.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** an agency gets a bonus based on a robot that loads the website. The robot runs on powerful computers in data centres with a perfect internet connection. The robot says pages load in under a second. Real shoppers in Latin America on ordinary phones wait almost four seconds. The contract pays for the robot's experience, not the customer's.

**The everyday analogy:** a hotel group judges its cleaning by checking the show room next to the lobby every morning. The show room is always perfectly clean. The rooms on the fifth floor, where guests really sleep, are a different story.

Where the analogy fails: the hotel could simply check random rooms. But a probe (the test robot) cannot easily act like a mid-range phone on a busy mobile network on another continent. You need reports from the guests themselves.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you treat a synthetic probe (an automatic test visit) as a measure of user experience. A probe is a **controlled lab test**. It tells you whether the site works from a very good starting point. It cannot tell you what customers feel.

What these probes measure, and what they miss:

| Factor | Probe | Mid-range phone in Latin America |
|---|---|---|
| Network | Data-centre line, low delay | Mobile network, longer delays, lost packets |
| Device CPU | Server-grade | Mid-range: reading and running JavaScript takes several times longer |
| Caches | Warm: same address every 5 minutes | Often empty at the regional edge and in the browser |
| Location | A few cloud regions | Cities far from the nearest edge |
| What is timed | Often the HTML plus a few files | Everything until the largest content is drawn |

For example, Learn describes the Azure Monitor Standard availability test. It sends a single request and can also load up to 15 linked requests. You choose up to 16 Azure locations. It checks that the site is up and answering. It does not draw the page on a phone.

The sample is also very small. One probe every five minutes per location gives 288 measurements a day per location. All of them use the same warm path. Real page views may be in the millions.

The agency has followed the exact words of the contract. The contract measured the wrong thing.

**How to prove it:**

- Put probe results next to real-user (field) p75, by country and device type.
- Then run a lab test from Latin America, copying a mid-range phone on a slowed mobile network.
- The result should be close to the real-user number, not the probe's number.

**2. Production architectural fix**

Rewrite the performance section of the contract.

1. **Pay based on real-user data.**
   - The main measure is the p75 from real users, for each market and device type.
   - Measure Largest Contentful Paint (time until the main content shows). Also measure Interaction to Next Paint (delay after a tap) and Cumulative Layout Shift (how much the page jumps).
   - Web.dev's "good" limits are LCP within 2.5 s, INP of 200 ms or less and CLS of 0.1 or less. They apply at the 75th percentile, split by mobile and desktop.
   - A 1-second "page load" for everyone is not a useful target.
2. **Weight by business. Never average the whole world.** Each market's result counts by its share of revenue or traffic. Then a great North American number cannot hide a poor Latin American one.
3. **Measure everyone, including people who leave.** The retailer's RUM must count visits that end before LCP (see Q426). The retailer owns and calculates the data, not the agency.
4. **Check independently.** Compare with Chrome UX Report data for each website address (origin). A large gap starts a joint review, not a payment.
5. **Keep probes for what they do well.** Use them to check the site is up, and to block bad releases in CI. These are lab runs on a copied mid-range device and slow network, with limits for JavaScript size and lab LCP. They protect the real-user number; they do not replace it.
6. **Bonus and penalty.** Pay for improvement compared with a starting level in each market. Take money back if the agency's releases make things worse. The contract also says who is responsible for outside scripts added by marketing, with their own budget.

**Who decides.** A digital performance council (commercial lead, head of digital, platform architect and an agency person) reviews the results every three months. The team that manages suppliers owns the contract terms. The architecture team writes the metric definitions in an appendix: percentile, groups, smallest sample size, and what is left out, such as bots.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Pay on real-user p75 | Rewards real experience | Numbers jump in small markets. You need a minimum sample size |
| Weight by market | Every region matters | Harder to explain than one number |
| Lab limits in CI | Catch problems before release | Lab and real results can differ. Tuning takes work |
| Bonus and penalty | Both sides want the same thing | Harder negotiation. Disputes need clear data rules |

**Where this stops working:** in a market with very little traffic, there is too little real-user data to judge each month. Use three-month periods there. Or use a lab test on a typical device and network in the contract until traffic grows.

**Edge cases and exceptions:**

- **Tricking the metric.** An agency can improve LCP by changing which item is the largest, without making anything faster for shoppers. Use LCP together with INP and CLS. Check any large jump that happens at the same time as a layout change.
- **Chrome-only data.** The Chrome UX Report only covers Chrome users. In a market with many iPhone shoppers, depend on your own RUM, and use Chrome's report only to check.
- **Things the agency cannot control.** A CDN problem or a slow payment widget can cause a missed target. Write the exceptions into the appendix in advance, with rules for proof. Do not argue after each month.

#### Follow-up question and quick answer

> **Follow-up:** The agency asks to keep probe results in the contract "because they are objective". What do you offer?
>
> **Quick answer:** Keep probes as a release check, not for the bonus. A release that makes lab LCP worse than the limit, on the agreed device settings, is not released. The bonus stays on real-user data, because shoppers are the ones who pay. A measure must be both objective and relevant.

> 🔗 **Go deeper:** [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see) · [Q173. Five tools and no comparable percentiles](#perf-m04/h-q173-five-tools-and-no-comparable-percentiles)

### Q430. Five percent telemetry sampling erases the celebrity tail

> **Scenario.** To cut its monitoring bill by 60%, a social media group made every service keep 5% of request data (sampling). Dashboards still look smooth. But requests for celebrity accounts, about 0.02% of traffic and by far the slowest, now appear only a few times a day. p99.9 jumps randomly between reports. The finance team calls it a clean saving. What did sampling really cost, and how would you keep the slow tail visible at the lower price?

> **The idea:** Keeping a small sample leaves very few rare requests. Work out percentiles from all requests, then choose which traces to keep.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** to save money, the company now records only one request in twenty (sampling). For normal traffic, that is enough. But the slowest requests, for celebrity accounts, are very rare. Only a few get recorded each day, so nobody can see them or fix them. The "worst case" chart jumps around at random.

**The everyday analogy:** a toll station photographs one vehicle in twenty to estimate traffic. That works well for cars. But very large lorries that block two lanes pass only a few times a day. So on some days the photos include one, and the "worst delay" figure jumps. On other days it looks calm.

Where the analogy fails: the toll station cannot know in advance which vehicle is a lorry. Your system can. Celebrity requests are labelled as soon as they arrive, so you can choose to keep all of them.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** random sampling is fair on average, so the finance team thinks percentiles stay correct. Fair on average does not mean exact. For a group that is only 0.02% of traffic, a 5% sample leaves so few points that the tail estimate is mostly random.

How it happens:

- **Very few requests decide p99.9.** p99.9 is the line where the slowest 0.1% begins. Celebrity requests are 0.02% of traffic. That is a fifth of that slowest part, and the slowest of it. Whether a celebrity request is in the sample decides where p99.9 falls. That is why it jumps.
- **"A few a day" means even less than 5%.** With a true 5% rate, a day should keep 5% of all celebrity requests. If only a few appear, the real rate is lower. A common cause is rate-limited sampling. The Azure Monitor OpenTelemetry package for .NET keeps **five traces a second** by default. So at peak, the share kept can be far lower than any percentage. Check what each service really uses.
- **The evidence for the tail is gone.** Even when the p99.9 number is right, there are no traces to explain it. So the slowest, most visible users cannot be investigated.

Also look at the bill. Cutting trace volume by 95% saved 60%. So about 40% of the bill was never from trace volume (logs, metrics, fixed costs). You can save more elsewhere.

**How to prove it:** in Application Insights, `itemCount` shows how many requests each kept item stands for. Compare the kept celebrity requests per hour with the full request-count metric for the same endpoint. Plot p99.9 from sampled data against p99.9 from metrics.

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

1. **Calculate percentiles from metrics, not sampled traces.** Learn's sampling advice says metrics are not sampled. A histogram costs money per data series, not per request. So recording every request in a histogram is cheap. SLOs, dashboards and p99.9 come from these histograms.
2. **Sample traces at the end, based on what happened, not by chance** (tail sampling). Run the OpenTelemetry Collector's tail sampling processor with rules such as:
   - `status_code`: keep every error.
   - `latency`: keep every trace over, say, 500 ms (illustrative).
   - `string_attribute`: keep every trace where `account.tier` is `celebrity`.
   - `probabilistic`: keep 1-2% of the rest.

   The README requires all spans (steps) of one trace to reach the same collector instance. So put a load-balancing exporter layer in front.
3. **Work out the cost.** Illustratively: celebrity 0.02% + slow or failed 1% + 2% of the rest ≈ **3% of volume**. That is less than today's 5%, and the whole tail is kept.
4. **Cut the other 40%.**
   - Send only error-level logs by default.
   - Drop logs that belong to traces you did not keep (this is on by default in the .NET package).
   - Move large tables to cheaper Log Analytics plans. Note that a table on the Auxiliary plan no longer supports alerts.

**Rules and ownership.**

- Publish a monitoring standard: metrics are not sampled; traces use tail sampling, and must keep errors, slow requests and named important user groups.
- Record each service's sampling settings.
- The monitoring platform team runs the shared collectors, so services join by configuration, not code.
- FinOps and SRE (site reliability engineers) together own "monitoring cost per million requests", and also "share of slow requests with a kept trace" (target 100%).
- Roll out first to feed, profile and messaging, where celebrity traffic goes.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Histograms with every request | Steady percentiles | Number of data series. No detail per request |
| Tail sampling | Every slow and failed trace is kept | Collector memory and a two-layer setup |
| Keep-rules for user groups | Celebrities are always visible | The attribute must be set early, on the first span |
| Random 5% sampling | Simple | The tail is random noise. Rare problems cannot be found |

**Where this stops working:** in a large incident, "keep all slow traces" can mean keeping most traces. Then the bill jumps just when everything is slow. Add a `rate_limiting` or `bytes_limiting` rule as a maximum. Accept that the tail is sampled during big incidents.

**Edge cases and exceptions:**

- **Very long traces.** The tail sampler waits a fixed time before it decides (30 s by default). Longer traces, such as long polling or media uploads, are decided with only part of the data. Make the wait longer for those routes, or sample them at the edge by route.
- **Account IDs in metrics.** Putting celebrity account IDs on histogram labels creates a huge number of data series. Label by level (`celebrity`, `standard`), and keep the ID only on traces.
- **Sampling earlier in the chain.** If a client library or gateway already samples at the start, the tail sampler never sees the dropped spans. Make sure everything before the collectors sends all data to them.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the tail matters if it is only 0.02% of requests.
>
> **Quick answer:** Those requests are for the most viewed accounts on the platform. So millions of followers see the slowness, and it gets into the news. The plan keeps them visible and cuts stored volume from 5% to about 3%. So finance saves more and keeps the tail at the same time.

> 🔗 **Go deeper:** [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) · [Metrics before sampling](#sre-otel/h-metrics-before-sampling) · [Q194. Finding the slow hop with sampled traces](#perf-m04/h-q194-finding-the-slow-hop-with-sampled-traces)

> **Mini-challenge:** *(Solution Architect)* A marketplace charts search latency from a histogram with buckets ending at 0.25, 0.5, 1 and 2 s. The target is 99% of searches within 1.5 s. For a month, p99 has shown exactly 2.0 s. A release adds a 400 ms timeout on a slow personalisation call, which returns an error page. Now 4% of searches fail. The next morning, p99 shows 0.45 s, and the team announces that search is four times better. What do the two numbers really tell you?

<details><summary>Answer</summary>

The surprise: neither number measures search. Each one measures a setting.

Before:

- When more than 1% of requests are above the last real bucket limit, `histogram_quantile` returns that limit.
- So 2.0 s meant "over 1% took longer than 2 s, and we do not know how much longer".
- The dashboard could never show that the target was missed ([Q425](#perf-m09/h-q425-feed-p99-pinned-at-the-top-histogram-bucket)).

After:

- The slowest searches now end as errors at about 410 ms.
- 4% is more than 1%, so p99 falls inside the 0.25 to 0.5 s bucket.
- The dashboard measures the timeout, and counts failures as fast responses ([Q423](#perf-m09/h-q423-checkout-p99-improves-because-failures-got-faster)).
- "Four times better" is 2.0 ÷ 0.45, the ratio of two configuration settings.

The honest score: at best 96% of searches succeed within 1.5 s, and the target is 99%. So there are at least four times more bad searches than allowed.

The fix:

- Split latency by success and failure.
- Add bucket limits at 1.5 s and on up to 10 s.
- Make the SLI "succeeded within 1.5 s" divided by all searches.

</details>

## Cost traps: when cheaper is slower and faster is cheaper (Q431–Q438)

### Q431. Spot nodes for checkout are evicted at peak

> **Scenario.** A marketplace moved its checkout workers to spot capacity (cheap servers that can be taken back) on AKS. This cut their compute cost by about two-thirds. For three quiet months nothing went wrong. On the first big sale day, 40% of spot nodes were taken back within an hour. Checkout p99 rose to 6 s, and failed orders cost more than a year of savings. The FinOps lead calls it bad luck. Was it, and which workloads belong on spot capacity?

> **The idea:** Cheap spare capacity can be taken back when demand is high. That may be just when you need it.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shop ran its order servers on cheap spare capacity (spot) that the cloud provider can take back at any time. On the busiest day of the year, the provider took back almost half of them within an hour. One afternoon of failed orders wiped out a year of savings.

**The everyday analogy:** a catering company uses standby waiters from an agency for weddings. The agency calls them away whenever a better-paying booking comes. On quiet Tuesdays nobody is called away. On the busiest Saturday of the wedding season, every venue in town is booking. The agency calls its standby staff away, and the caterer loses waiters just when the hall is full.

Where the analogy fails: the cloud gives no reason, and at most about 30 seconds' warning. You also cannot ask the same agency for new waiters. The same shortage that took your waiters stops you getting new spot capacity.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you treat spot evictions (the cloud taking machines back) as random events that do not depend on each other. In fact, they happen together with the high demand you bought the machines for.

Spot capacity is Azure's unused capacity. Learn says clearly:

- There is no SLA (no promise of availability).
- Azure removes spot VMs whenever it needs the capacity back.
- The warning inside the VM, through Scheduled Events, comes up to 30 seconds before (not guaranteed).
- The capacity available changes by VM size, region and time of day.

A big sale day is not only your peak. It is a peak for many shops in the same region. Their pay-as-you-go demand is what takes spot capacity back.

So the chance of eviction goes up just when your traffic goes up. Three quiet months proved nothing. The portal shows eviction rates per hour based on the last 7 days, so it showed quiet weeks.

Why losing 40% of nodes gave a 6-second p99, not a small slowdown:

- Say checkout was sized to be 70% busy at peak (illustrative). Losing 40% of nodes leaves 0.6 of the capacity. So the remaining nodes face 0.7 ÷ 0.6 = **117%** of what they can serve. Above 100%, the queue keeps growing until timeouts and retries limit it.
- Replacing nodes is slow. The autoscaler asks the same spot pool for the nodes Azure has just taken. Normal nodes take minutes to create and warm up, while retries add load. Orders being processed on removed pods fail, unless the pod shuts down cleanly within the warning time.

**How to prove it:**

- Put node deletions and eviction entries in the Activity log next to the checkout p99 and failed-order lines.
- Look for failed spot scale-ups in the autoscaler events.
- Query the `SpotResources` table in Azure Resource Graph for the eviction rate of that SKU (VM size) and region.

**2. Production architectural fix**

1. **Now: take checkout off spot.** Add a normal-priority node pool, and remove the spot toleration from the checkout deployment. AKS spot pools have the taint `kubernetes.azure.com/scalesetpriority=spot:NoSchedule`. Pods without the toleration (permission) cannot run there.
2. **Size the normal baseline for peak plus the loss of one zone.** Buy it with reservations or a savings plan (a discount for committing in advance). This gets back part of the saving without the eviction risk.
3. **If any spot stays on the checkout path, use it only as extra, never as the base.** The rule: normal capacity alone must handle peak demand at the target p99. Spot only adds spare room that you can lose in 30 seconds.
4. **Use spot where interruption is cheap.** Here is the test. Can this work lose 100% of its spot nodes in 30 seconds, at the worst moment of the year, without a customer noticing?
   - These pass: image conversion, preparing recommendations in advance, rebuilding the search index, CI build machines and load generators.
   - These fail: checkout, payment and reserving stock.
   - With node auto-provisioning (NAP, AKS creating nodes for you), give such work a `NodePool` that allows both types. Learn says NAP prefers spot when both are allowed, so it falls back to on-demand.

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

5. **Guardrail.**
   - An automatic policy that rejects the spot toleration on any workload labelled tier 1 (most important).
   - A practice day before the peak that copies eviction at sale-level load. The scale set APIs offer a "simulate eviction" action (check the current docs).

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
| Checkout on normal, reserved nodes | Predictable peak. Commitment discount | Loses most of the spot saving on checkout |
| Spot as extra above a full baseline | Some saving. Cheap spare room | You still pay for the baseline. More pools to run |
| Spot for background work that can be interrupted | Large saving where it is safe | Jobs must save progress and retry |
| Spot as the checkout baseline | Lowest bill on quiet days | Many nodes fail together at peak |

**Where this stops working:** you could redesign checkout to accept orders into a durable (saved) queue and confirm them later. Then the workers behind the queue can use spot. An eviction delays processing but does not fail orders. But this only works while the delay at peak stays within what you promise the customer.

**Edge cases and exceptions:**

- **The Deallocate policy blocks scaling.** Learn says spot nodes removed with the `Deallocate` policy still count against your compute quota (limit). This can cause scaling or upgrade problems. Use `Delete` (the AKS default).
- **Normal capacity can also be short that day.** The fallback assumes normal VMs are available when the region is busy. For the checkout baseline, consider on-demand capacity reservations, and add nodes before the sale.
- **Upgrades during sale week.** Upgrades of spot pools get no extra (surge) nodes and do not move pods off first. So stop node upgrades on spot pools near a peak.

#### Follow-up question and quick answer

> **Follow-up:** Could we not just set the max price to -1, so the nodes are never removed?
>
> **Quick answer:** No. A max price of -1 only stops evictions because of price. Azure still removes spot VMs when it needs the capacity. That is exactly what happens on a busy day in the region.

> 🔗 **Go deeper:** [Spot node pools](#k8s-autoscaling/h-spot-node-pools) · [Q247. Burstable fraud pods evicted at payday peak](#perf-m05/h-q247-burstable-fraud-pods-evicted-at-payday-peak) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q432. Cheaper fraud nodes double database spend

> **Scenario.** To save money, a card processor moved fraud scoring to a cheaper, slower VM family, and scoring time rose from 15 ms to 40 ms. Each authorisation holds a database connection and transaction open while waiting for the score. Within a month, the team had to double database vCores and the connection pool to keep throughput, and total cost rose 25%. Using Little's law, explain why slower scoring cost more, and how you would compare options by total cost per authorisation.

> **The idea:** A slow step makes every resource it holds wait too. So cheaper compute can raise the cost elsewhere.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** to save money, the card payment company ran its fraud checks on cheaper, slower machines. Now every card payment waits longer for its fraud score, while it keeps a database connection busy. So the database needed twice the capacity for the same number of payments. The whole system ended up costing a quarter more.

**The everyday analogy:** at a chemist's, each customer keeps a place at the counter while the chemist phones the doctor to approve the prescription. With a slower, cheaper phone line, every call takes longer. So each customer holds a counter longer, and the shop needs twice as many counters for the same queue. Counters cost much more than phone calls.

Where the analogy fails: a database transaction also holds locks. A longer hold does not only use a counter. It can block other customers who need the same record. So the cost can grow faster than the hold time.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you look only at the bill for the fraud VMs. But every resource held open while the score runs also pays for the slow score.

**Little's law** says: average number of things inside a system = arrival rate × time spent inside. Written as *L* = *λ* × *W*.

- *L* is open transactions (and connections from the pool).
- *λ* is payment approvals (authorisations) a second.
- *W* is how long each transaction stays open.

| | Database work | Waiting for score | *W* | *L* at 5,000 auths/s (illustrative) |
|---|---|---|---|---|
| Before | 10 ms (illustrative) | 15 ms | 25 ms | 5,000 × 0.025 = 125 |
| After | 10 ms | 40 ms | 50 ms | 5,000 × 0.050 = 250 |

The database does the same useful work for each approval, but twice as many are open at once. That explains the doubled pool.

The doubled vCores have a second cause. Each open transaction holds its row locks twice as long. So requests that need the same card, merchant or counter rows wait longer.

Waiting requests use up workers. The maximum number of workers in Azure SQL grows with vCores (see the resource limits page for your tier). So the team bought vCores to get more workers, not more CPU.

**How to prove it:**

- `sys.dm_db_resource_stats` shows high `max_worker_percent` while `avg_cpu_percent` is moderate.
- `LCK_M_*` (lock) waits go up.
- App-side pool metrics show each approval holds a connection for about 50 ms.

**Total cost per approval.** These cost shares are illustrative, chosen to give the scenario's +25%:

| Cost line | Before | After |
|---|---|---|
| Fraud compute | 30 | 20 (cheaper VMs) |
| Database | 35 | 70 (vCores doubled) |
| Everything else | 35 | 35 |
| **Total** | **100** | **125** |

Saving 10 units on fraud compute cost 35 more units of database.

**2. Production architectural fix**

1. **Move the score outside the transaction.** Get the score first. Then open a short transaction that approves and writes. Then only 5,000 × 0.010 = 50 transactions are open at once, however slow the fraud VM is.

```csharp
// shape only - check the current docs
var score = await fraud.ScoreAsync(auth, ct);      // no connection held
await using var conn = await dataSource.OpenConnectionAsync(ct);
await using var tx = await conn.BeginTransactionAsync(ct);
var ok = await ledger.TryAuthoriseAsync(conn, tx, auth, score, ct);
await tx.CommitAsync(ct);                          // about 10 ms held
```

2. **If the score needs data used in the transaction** (balance, counters of recent use), read it without holding locks, then score. Write only if the row version has not changed. If it changed, score again. This is rare.
3. **Then compare the options on one sheet.** Show total cost per approval at the p99 target: fraud compute, database, pool and any extra capacity caused by locks. Calculate again for fast and slow fraud VMs with the score outside the transaction. The slower VMs may now win, because their only cost is 25 ms more delay per approval.
4. **Shrink the database again** only after a load test at peak shows `max_worker_percent` and lock waits back to normal.
5. **Guardrail.** In every design review, ask what is held while waiting. For each remote call, list what stays open (connections, transactions, locks, threads). Alert on connection hold time per approval, not only on an empty pool.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Fast VMs, score inside transaction | Short hold, no code change | Highest fraud compute cost |
| Slow VMs, score inside transaction | Cheapest fraud line | Database doubles. This is today's +25% |
| Slow VMs, score outside transaction | Small database, cheap fraud | 25 ms more delay. Code for version checks |
| Only a bigger pool | Quick | More transactions hold locks at once. It can get worse |

**Where this stops working:**

- The time budget for approval may not allow the extra 25 ms (card scheme time limits, a strict p99 target). Then fast VMs are an option again.
- The fraud decision may need data for the same card that changes within milliseconds. Then keep the score close to the data, for example with a store in memory that tracks recent use.

**Edge cases and exceptions:**

- **Two payments with the same card within 40 ms.** With scoring outside the transaction, both see the same old data. The version check catches it: the second commit fails and is scored again.
- **Fraud timeouts.** With the score inside the transaction, a slow scoring node holds locks for the whole timeout. Outside, a timeout costs the database nothing. Use a fallback rule and continue.
- **Pool made bigger but not the database.** Raising the pool to 250 with the same database lets more transactions hold locks at once. This can lower throughput (more workers give less output).

#### Follow-up question and quick answer

> **Follow-up:** Finance wants one number to compare the three options. Which one?
>
> **Quick answer:** Total cost per approval at the p99 target, including every part that grows with hold time. Show it next to p99. Then nobody can save money by adding delay, or buy speed with money, without both being visible.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q158. Lock waits exhaust authorisation connection pools](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q433. Per-invocation thumbnails cost four times containers

> **Scenario.** A social app makes thumbnails (small images) in serverless functions billed per run and per memory-second, chosen because they were cheap at launch. Traffic is now a steady 9,000 images a second, day and night. The monthly bill is about four times the cost of the same work on a small container cluster, and p99 suffers when new instances start. The team says serverless is always cheaper because it scales to zero. When is that true, and how would you decide where this work runs?

> **The idea:** Paying per run saves money when there are idle periods. Steady traffic may be cheaper on servers that stay on.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app makes small preview images (thumbnails) with a pay-per-use service. It was cheap when traffic was low. Traffic is now high all the time, so you pay the pay-per-use price every second of every day. It costs four times more than running your own small machines. Also, pictures appear slowly whenever the service starts extra copies.

**The everyday analogy:** a person takes a taxi everywhere. For a few trips a month, a taxi is cheaper than owning a car: no parking, no insurance, no car standing unused. But if the person drives the same route all day, every day, the meter never stops. A leased car costs much less than all those fares.

Where the analogy fails: a leased car just stands on the drive when unused. A container cluster can also shrink a little at night. What it cannot do cheaply is go to zero and start again within a second.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "scales to zero" only saves money if the work is often at or near zero. Here there are 9,000 images a second all the time. There is no idle time to save, so you pay serverless's higher price per unit every second.

Serverless (the provider runs the machines, and you pay per use) charges more for each unit of computing than your own nodes. In return, you pay nothing when idle. The scenario's bill shows the difference: the same work costs about 4 times more. This gives the break-even point:

- If serverless costs *k* times more per busy second, it only wins when a well-sized cluster would be busy less than 1 ÷ *k* of the time.
- With *k* about 4, a cluster would need to be idle about **75%** of the time for serverless to cost the same. This work is busy 100% of the time.

Two platform details make it worse:

- On the Flex Consumption plan, Learn's cost example for CPU-heavy work sets one task per instance. So each busy instance is billed for all its memory while it processes one image.
- Scale has limits. Learn lists a default regional quota of 250 cores for all Flex Consumption apps in one subscription, and at most 1,000 instances per function group.
- Say each thumbnail takes 200 ms of one core (illustrative). Then 9,000 a second needs 9,000 × 0.2 = **1,800 busy cores**. That is far above the default quota.

The p99 spikes come from cold starts. Each new instance loads the runtime and image libraries before it can serve. Always-ready instances fix that. But Learn bills them a base charge, busy or not. At constant load, that means paying for reserved capacity at serverless prices.

**How to prove it:**

- From Azure Monitor, take `OnDemandFunctionExecutionUnits` and the number of runs per hour.
- Turn this into cost per 1,000 thumbnails.
- Plot it next to instance count and p99 over a week. A flat instance count, with p99 spikes at each scale-out, confirms the pattern.
- Then price the same week on containers, using a load test.

**2. Production architectural fix**

1. **Look at the shape of traffic, not the average.** Take one month of arrivals per minute: lowest, p50, peak, and peak divided by average. Steady traffic day and night, with a low ratio, suits your own machines.
2. **Move the steady base to containers.** Run thumbnail workers on AKS or Azure Container Apps behind a queue. Scale them with KEDA by queue length. Keep a minimum number of copies that covers the quiet night hours. Workers stay warm, so start-up never delays a request.
3. **Keep serverless for sudden peaks**, if you have them. Use it for viral spikes or rare file types, where there really is idle time.
4. **Make the work itself smaller.** Open each image once and make all sizes in one pass. Every millisecond saved is cheaper on both platforms.
5. **Compare with one number:** cost per 1,000 thumbnails at the p99 target, including the staff cost of running a cluster. Decide with that number. Check again every three months as traffic changes.
6. **Guardrail.** A FinOps review trigger: if a serverless function's instance count has not dropped near zero for 30 days (illustrative), review where it should run.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Stay on serverless | No platform to run. Instant scaling | About 4 times the unit cost. Slow cold starts. Quota limits |
| Serverless with always-ready instances | Fewer cold starts | A base charge like a cluster, at serverless prices |
| Containers that scale with the queue | Lowest cost per image at steady load | Running the cluster, patching and capacity planning |
| Mix: containers for base, serverless for peaks | Low base cost plus peak handling | Two ways of deploying to keep in step |

**Where this stops working:** traffic may become very uneven, or close to zero for long periods. Then a well-sized cluster would be idle most of the day. With *k* about 4, more than about 75% idle means serverless wins again.

Also, a team with no platform skills may find that running the cluster costs as much as it saves.

**Edge cases and exceptions:**

- **Minimum billed time.** Learn says Flex Consumption bills at least 1,000 ms per run, and after that rounds up to 100 ms. Check how this works with your concurrency before you calculate costs for short thumbnail jobs.
- **Huge uploads.** A 100-megapixel panorama can take 50 times longer than a normal image. On containers, send it to a separate queue, so one image does not block a worker's batch. On serverless, it quietly adds to GB-seconds (the billing unit).
- **Viral peaks are faster than a cluster can add nodes.** Keep spare room in the queue and a serverless or pre-scaled path for peaks. Or accept that thumbnails are a minute late, and show the original image meanwhile.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks for one simple rule for serverless or containers. What do you say?
>
> **Quick answer:** Work out how much more serverless charges per busy second (here about 4 times). If a well-sized cluster would be busy more than 1 divided by that number (here about 25% of the time), use containers. Below that, use serverless. Then check the slowest response times and whether the team can run a cluster.

> 🔗 **Go deeper:** [Q120. Cold start is mostly dependency handshakes](#perf-m03/h-q120-cold-start-is-mostly-dependency-handshakes) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q434. Elastic pool savings assume peaks never coincide

> **Scenario.** A bank merged 40 Azure SQL databases into one elastic pool and cut their cost 45%, because each database's average use was low. At month-end close, 30 of them peaked at the same time and the pool reached its limit. Settlement p99 rose from 200 ms to 2.4 s, putting a regulatory deadline at risk. The FinOps team points to the saving on the other 29 days. What assumption failed, and how should the bank decide which databases share a pool?

> **The idea:** A shared pool saves money if peaks happen at different times. Size it for the days when they happen together.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank moved 40 databases into one shared pool of computing power, because most of the time each one used very little. But at month-end, 30 of them became busy at the same time. The shared pool ran out. Settlement (finishing payments between banks) became 12 times slower, and almost missed a deadline set by the regulator. Saving money on 29 days a month does not help if day thirty breaks the law.

**The everyday analogy:** 40 companies in one office building share the lifts, because on most days their staff arrive at different times. Then the whole building changes to a 9 a.m. start. Every lift is full, the queue goes into the street, and staff are late for a meeting with an inspector.

Where the analogy fails: you cannot rent extra lifts for one morning. But you can make a pool bigger for a few days, if someone plans it before the rush, not during it.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you size a shared pool from average use. But the size it really needs depends on how many databases are busy at the same time.

Learn's own rule for sizing elastic pools is the larger of two numbers:

- All databases × average use.
- Or **databases that peak at the same time × peak use**.

Learn says pools suit databases that are busy at different times. Databases that are often fairly busy should not share a pool. A bank's month-end close is the opposite of separate peaks. Settlement, ledger, reconciliation (matching records) and reporting databases all follow the same calendar.

The maths, with illustrative sizes. A vCore in a pool costs the same as in a single database, so you only save by sharing.

- Before: 40 single databases with 2 vCores each = **80 vCores**.
- Pool: 44 vCores, the 45% saving. On a normal day, demand is 40 × 0.5 vCore average = 20 vCores. Fine.
- Month-end: 30 databases at a 2 vCore peak + 10 at 0.5 = **65 vCores of demand on 44**. That is 148% of capacity.

Above 100%, work waits in a queue inside the pool. So p99 does not rise gently. It rose 12 times, from 200 ms to 2.4 s. The other 29 days do not matter to a deadline on day 30.

**How to prove it:**

- For the last three month-ends, get each database's CPU and worker use per minute, from `sys.elastic_pool_resource_stats` and per-database metrics.
- Count how many databases are above 70% of their peak in the same minute.
- That count, not the average, decides the pool size.

**2. Production architectural fix**

1. **Before next month-end: make the pool bigger for the close days.** Automate it two days early, and reduce it afterwards. Practise once, because changing pool size can briefly drop connections (check the current docs for your tier).
2. **Protect the databases the regulator cares about.** Either move settlement databases out into single databases or their own pool sized for month-end. Or set a minimum vCores per database, so their share is reserved. Every reserved vCore reduces the saving. That is the honest price of meeting the deadline.
3. **Group the rest by calendar.** From the per-minute data, build a table showing which databases peak together. Put databases with different peak times in one pool: month-end finance with mid-month marketing, daytime branch systems with night batch jobs.
4. **Set a company rule.** The data platform team owns a pooling policy:
   - No pool may hold databases whose combined peak at the same time is more than the pool can handle at the target p99.
   - Databases marked `deadline-bound` need a named exception, approved by the risk owner.
   - Savings are reported after taking away the extra month-end capacity.
5. **Pay for it properly.** FinOps reports two numbers for each pool: the monthly saving, and the cost of protecting its worst day. A pool whose worst-day cost is higher than its saving is closed.
6. **Review and measure.** A cloud cost group (FinOps, data platform, operational risk) reviews pools every three months.
   - Success: settlement p99 at month-end is within target, no missed deadlines, and a real saving after the extra capacity.
   - Roll out in stages: finance pools first, then other business areas. Each needs one practice month-end before approval.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| One pool sized for averages | Largest saving on paper | Fails on the one day that matters |
| Planned scale-up at month-end | Keeps most of the saving | Automation to run and practise. Risk of scaling at a busy time |
| Minimum vCores per database | Guaranteed share for critical databases | Less shared spare room and less saving |
| Separate pools by peak calendar | Real sharing between different peaks | Work to analyse. More pools to watch |
| Single databases for deadline systems | Kept apart, easiest to understand | Highest cost for those databases |

**Where this stops working:** if almost all databases follow the same calendar, pooling saves little once the pool is sized for the shared peak. Then combine the work itself (fewer, larger databases). Or use reserved single databases instead of a pool.

**Edge cases and exceptions:**

- **A per-database maximum below its peak.** A database limited by its own maximum can queue even when the pool has free vCores. Check this limit on every deadline database.
- **Storage and log, not only CPU.** Month-end work can reach the pool's log rate or storage limit before CPU. Include log rate when you study which databases peak together.
- **Moving databases during the close.** Moving a database into or out of a pool drops connections for a few seconds at the end. Never move databases during the close period.

#### Follow-up question and quick answer

> **Follow-up:** FinOps says making the pool bigger for month-end wastes money for two days. How do you answer?
>
> **Quick answer:** Put a price on it. Two or three days of extra vCores is a small part of the monthly saving. The other choice is breaking a regulator's rule. Report the saving after taking away this extra capacity, so the pool is judged on its real cost.

> 🔗 **Go deeper:** [Q384. One merchant drop slows 300 stores in a pool](#perf-m08/h-q384-one-merchant-drop-slows-300-stores-in-a-pool) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q435. A cheaper region adds 1.8 seconds to chatty checkout

> **Scenario.** A retail group plans to move all brands to a region where compute costs 30% less. That region is 90 ms of round trip farther from most customers and from its payment provider. A trial shows checkout makes 20 calls one after another across that distance. So p99 rises 1.8 seconds and sales conversion falls 3%. The CFO says the VMs are the same and the saving is certain. How do you build the real business case, and what would need to change for the move to pay?

> **The idea:** Distance costs time on every call made one after another. That can lose more sales than cheaper servers save.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the company wants to move its online shops to a cheaper data centre that is further away. Checkout sends messages back and forth across that distance 20 times, one after another. So paying takes almost two seconds longer. 3 in every 100 shoppers who would have bought now give up. The saving on servers is real, but so is the lost money from sales. Only one of them shows on the cloud bill.

**The everyday analogy:** a restaurant moves its kitchen to a cheaper building across the road. Rent falls by a third. But now the waiter must cross the road for each part of every dish: the starter, the sauce, the side and the decoration. A meal that needed 20 trips now takes much longer, and some guests leave before ordering dessert.

Where the analogy fails: a restaurant cannot change the road. Software can stop making 20 separate trips. It can put the parts that talk a lot close together, and cross the distance only once or twice.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you call the saving "certain" because the VMs are the same. But the cost of distance shows up in lost sales, not on the cloud bill.

Delay from distance grows with the number of round trips done one after another, not with the number of servers:

- 20 calls in a row × 90 ms = **1.8 s**. This is exactly the rise in the pilot's p99. Parallel calls would cost one 90 ms, not twenty.
- Identical VMs do not change physics. Learn publishes typical round-trip times between Azure regions, and says Azure gives no SLA on them.

The real business case compares two numbers in the same units:

- **Saving** = 30% × compute spend for the moved workloads. This does not include storage, licences, support or the move itself.
- **Loss** = 3% of checkout sales × online revenue × contribution margin (profit left after direct costs).

The move breaks even when 0.30 × *C* = 0.03 × *m* × *R*. Here *C* is compute spend, *R* is revenue and *m* is margin. So compute spend must be at least 0.1 × *m* of online revenue.

With an illustrative 25% contribution margin, compute spend would need to be more than **2.5% of online revenue** before the move even pays for itself. This ignores the cost of moving and of data transfer between regions.

Check your own numbers. For most shops, compute is a much smaller share of revenue. So the move, as tested in the pilot, loses money.

**How to prove it:**

- From the pilot's traces, count the calls that cross regions for each checkout.
- Confirm the lost sales with an A/B test (compare two groups). Add delay on purpose to a small share of traffic in the current region. Then you learn the cost of 1.8 s without moving anything.

**2. Production architectural fix**

1. **Plan the move by how urgent each workload is.** Sort every workload: *interactive* (a customer is waiting), *partner-bound* (payment provider, fraud supplier), *near-real-time* and *batch*. Batch jobs, analytics, development and test, data processing and internal tools can move to the cheaper region now. They give most of the saving with no risk to sales.
2. **If checkout must move, move all of it.** The 20 calls are cheap when the caller, services and data are in the same region. Then distance only affects the user's request and the payment call. Illustrative: 3 crossings one after another × 90 ms = 270 ms, instead of 1.8 s.
3. **Reduce calls in a row anyway.** Combine them in a backend-for-frontend (a server layer for one app). Run independent calls in parallel. Cache reference data (prices, tax rules) inside the region. Reuse open connections to the payment provider.
4. **Keep the user's entry point close.** Front Door ends the TLS (encrypted) connection at a nearby edge site, found through DNS. It can reuse connections to the origin. This removes set-up round trips, but not the distance to the origin.
5. **Write a placement rule.** "Interactive journeys must meet the p99 budget, measured from the main customer markets. Partner calls must stay within an agreed round-trip time to each key partner." The architecture review board applies it to every region proposal.
6. **Decide and measure.** An investment group (CFO, chief digital officer, enterprise architect) approves the full case: saving, lost sales, cost of moving and transfer charges. Measure success by cost per order and conversion rate (share of visitors who buy), for three months after each stage.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Move everything as tested | Full 30% compute saving | 1.8 s p99, 3% fewer sales |
| Move only batch and internal tools | Most of the low-risk saving | Two regions to run. A smaller headline number |
| Move all of checkout with its data | Saving, with about 270 ms added (illustrative) | Moving the data. Partner delay still higher |
| First change checkout to make fewer calls | Faster in any region | Engineering time before any saving |

**Where this stops working:** compute may really be a large share of revenue (businesses with thin margins and heavy computing). Or most customers may actually be closer to the cheap region. Then moving everything can pay. Work out the break-even with your own numbers before you say no.

**Edge cases and exceptions:**

- **Data location rules (residency).** Some brands may have to keep customer data in one country or area. Moving the compute but not the data brings back exactly the cross-region chatter you removed.
- **Payment provider in one place.** If the provider's address is fixed near the old region, every payment approval crosses the distance. Ask if the provider has a closer address before you decide.
- **Failover makes it worse.** If the cheap region is also the disaster recovery target, a failover sends all customers on the slower path on the worst day. Measure checkout p99 in a failover practice.

#### Follow-up question and quick answer

> **Follow-up:** The CFO says 3% of sales is just noise. How do you settle it?
>
> **Quick answer:** Run a controlled test in the current region. Add 1.8 s of delay to a small random share of checkouts for two weeks. Compare their sales with the others. If the fall is still there, it is not noise, and the business case must include it.

> 🔗 **Go deeper:** [Q135. Eleven sequential mainframe calls per authorisation](#perf-m03/h-q135-eleven-sequential-mainframe-calls-per-authorisation) · [Q190. Testing the latency-costs-conversion claim](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim) · [Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline)

### Q436. Cost per request falls while cost per user rises

> **Scenario.** A social media group's FinOps dashboard celebrates a 30% fall in cost per API request after a client update. The update split one feed call into four smaller calls. So requests per user tripled, cost per daily active user rose 20%, and mobile feed load time rose 400 ms. Every team's own measures improved. Why did the headline unit cost mislead? Which unit measures should the group use to judge cost and speed together?

> **The idea:** A cost per request can fall just because there are more requests. Measure cost per user or per completed journey.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the dashboard says each request to the servers became cheaper, so it looks like a success. But the app now makes three times as many requests for each person. So serving each person costs more, and their feed takes longer to appear. The metric measured the size of each slice, not how much cake each person eats.

**The everyday analogy:** a delivery company proudly says the cost per parcel fell by 30%. It did, because the warehouse now splits every order into four parcels. Each parcel is smaller and cheaper, but each customer gets four deliveries, four doorbell rings and four waits.

Where the analogy fails: parcels can arrive at the same time with no extra wait. On a mobile network, the app's four calls often depend on each other, so the waits add up.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you use a unit cost where the change itself made the bottom number (the count) bigger. Splitting one call into four makes each request smaller. So cost per request falls, even when nothing became more efficient.

The scenario's numbers make sense once you see that the dashboard only prices the API layer:

- API cost per user = requests per user × cost per request = 3 × 0.7 = **2.1 times** what it was.
- Total cost per daily active user rose by 20%. Say the API layer is a share *s* of the cost per user. Then 1 + 1.1 × *s* = 1.2, so *s* is about **18%**. The API cost more than doubled, and the rest of the system stayed the same.
- Why each request got cheaper but the total grew: every request has a fixed extra cost on top of its real work. Examples are gateway, TLS, sign-in checks, logging, tracing and connection handling. Four requests pay this extra cost four times.
- Delay: if three of the new calls wait for an earlier one, each adds a mobile round trip. At about 130 ms per round trip (illustrative), 3 × 130 ms is about **400 ms**, which matches the rise.

Every team's metric got better, because each team measured only its own part. The gateway handles cheaper requests. Each service answers smaller questions faster. Nobody owned the whole journey.

**How to prove it:**

- From distributed traces, count requests and the number of steps in a row for each feed load, before and after the release.
- Join cost data (by tag) to daily active users to get cost per user per service.
- Compare the time until the feed is ready on the phone, by release version.

**2. Production architectural fix**

1. **Fix the feed now.** Put a backend-for-frontend in front of the four calls. The phone makes one request. The server calls the four services in parallel inside the region, where a round trip costs about a millisecond, not a mobile round trip.
2. **Set levels of cost measures as a company rule:**

| Level | Cost measure | Speed measure, always shown with it |
|---|---|---|
| Business | Cost per daily active user | Sessions per user, users who return |
| Journey | Cost per 1,000 feed loads | Time until feed is ready, p75 and p95 on mobile |
| Shape | Requests and bytes per feed load | Round trips in a row per feed load |
| Component | Cost per request, per service | Service p99 (only for finding problems) |

3. **Rule for dashboards:** component measures may never be reported as a success alone. A change is good only if journey cost and journey delay do not get worse together.
4. **Check releases for journey shape.** An app release may raise requests or round trips in a row per feed load above an agreed limit (illustrative: +10%). Then it needs architecture approval, with the cost effect shown.
5. **Ownership.**
   - The FinOps (cloud cost) lead owns the cost definitions.
   - The product owner of the feed owns the journey measures.
   - The platform team provides cost per journey, using tags and trace data.
   - The monthly FinOps review looks first at cost per user and cost per 1,000 feed loads.
6. **Do it in stages.** Start with the three biggest journeys (feed, post, messaging). Then apply the levels to the rest over six months. Success: every release tracks cost per daily active user and feed p95, and problems are caught before full rollout.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cost per request | Easy to calculate | Easy to trick by splitting or joining calls |
| Cost per daily active user | Hard to trick, linked to the business | Does not show which journey caused the change |
| Cost per journey (feed load) | Points to the cause | Needs trace and cost data joined, and careful tagging |
| Backend-for-frontend combining calls | One mobile round trip | One more service to own. It can become one giant endpoint |

**Where this stops working:** the split may have been made for caching: four small calls that cache very well, instead of one large personal response. Then four calls can be cheaper per user once the edge cache hit rate goes up.

Judge by cost per daily active user and feed p95, not by number of requests.

**Edge cases and exceptions:**

- **Growth hides problems.** If daily active users grow 30% in the same month, total cost goes up anyway. Only per-user and per-journey measures show whether efficiency changed.
- **Cached requests are not free.** A request served by the CDN still costs an edge request and bandwidth. Count it in requests per feed load, even if the origin cost is zero.
- **Old app versions.** Users with old apps keep making one call for months. Compare by app version, or the mix will hide the result.

#### Follow-up question and quick answer

> **Follow-up:** The product team says the four calls let the feed show the first posts sooner. How do you check?
>
> **Quick answer:** On real devices, measure the time until the first post shows and the time until the full feed shows, separately. If the first post shows sooner and users scroll more, the extra cost may be worth it. Decide using cost per engaged session, not cost per request.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Template 3: unit-economics sheet](#ea-finops/h-template-3-unit-economics-sheet)

### Q437. Optimising overnight batch leaves the mainframe bill unchanged

> **Scenario.** A bank pays mainframe software fees based on the peak rolling four-hour average of mainframe use each month. A team spent six months cutting the overnight batch, which uses 60% of total mainframe CPU, by a third. The monthly bill did not change. The peak four hours are between 10:00 and 14:00, when online banking and branch traffic are highest. Why did the work save nothing, and where should the next tuning effort go?

> **The idea:** Some bills follow the busiest period, not total use. Tuning work outside that period saves nothing on the bill.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank's mainframe software bill depends on the busiest four hours of the month, not on the total work done. The team made the night batch jobs much cheaper to run. But the busiest four hours are at lunchtime, when customers bank online and in branches. Nothing changed in those four hours, so the bill did not change.

**The everyday analogy:** a home's electricity price depends on the busiest half hour of the month, not on total units used. The family spends months insulating the roof to cut night heating. But the bill is set by Sunday lunch, when the oven, kettle, washing machine and shower all run at once.

Where the analogy fails: a family can move the washing to the afternoon. A bank cannot move when customers log in at lunch. It can only make each login cheaper, or serve some of them from another system.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you improve the biggest user of CPU. But the bill depends on the busiest four-hour period, not on total CPU.

With traditional sub-capacity pricing (pay for part of the machine used), mainframe software charges follow the highest point in the month of the **rolling four-hour average** (R4HA). This is the average use over the last four hours, measured in MSUs (units of mainframe processing).

Work outside that busiest period does not change the bill. Illustrative numbers:

| Window | Before | After the batch work |
|---|---|---|
| 01:00 to 05:00, night batch | 700 MSU average | 470 MSU |
| 10:00 to 14:00, online peak | 1,000 MSU | 1,000 MSU |
| Bill set by | 1,000 | 1,000 |

Batch is 60% of total CPU and was cut by a third, so total CPU fell by 20%. But almost none of that batch runs between 10:00 and 14:00. The peak comes from online banking, branch transactions, and any daytime batch, reports and cloud calls in the same period.

The work was still useful. A shorter batch period means less risk of running into the online day, and leaves room to grow. It just did not change the bill.

**How to prove it:** take the monthly sub-capacity report and the hourly MSU data. Chart the R4HA over the month. Split the peak period by workload (online transactions, daytime batch, system tasks, calls from the cloud). Rank them by size.

**2. Production architectural fix**

1. **Aim at the peak period, not at total CPU.** Rank each idea by "MSUs removed from the peak four hours × price per MSU". Do not rank by total CPU seconds saved.
2. **Move daytime batch and reports out of 10:00 to 14:00.** Statement runs, management reports and clean-up jobs that run at midday are the cheapest win. It is the same work at a different time.
3. **Serve read-only questions somewhere else.** Balance, transaction history and statement lookups can come from a read copy in the cloud. Change data capture (a stream of database changes) feeds it. Count the cost of the capture process, which runs on the mainframe. Make sure delay does not send reads back to the mainframe at peak.
4. **Make each online transaction cheaper.** Remove long chains of cloud-to-mainframe calls (several calls for one customer action). Cache data that rarely changes off the mainframe. Tune the heaviest transactions.
5. **Check for special processors.** Some kinds of work can run on specialty processors that do not count towards these software charges (check your contract and the supplier's documents).
6. **Be careful with capping.** Defined capacity (soft capping) limits the R4HA by slowing work when the four-hour average goes over the limit. It limits the bill but slows online banking at peak. Use it only with a tested minimum service level.
7. **Review the contract.** Consumption-based pricing charges for total use. Under that model, the batch work would have counted. Compare the models with the supplier management team before the next renewal.
8. **Who decides.** A mainframe cost group (capacity planner, FinOps, supplier management, head of channels) owns the ranking of the peak period. Success is measured by the monthly peak R4HA and the bill, not total CPU.

```text
MSU (illustrative)
1000 |            ######
 700 | ####       ######
 470 | ####       ######   <- batch cut here
     +------------------------
       01-05      10-14   hours
```

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Move daytime batch to another time | Quick fall in the peak | Some users get data later |
| Read copy outside the mainframe | Large peak cut for lookups | Capture cost on the mainframe, delay, a new platform |
| Cheaper online transactions | Lowers the peak and growth | Engineering work on old code |
| Soft capping | Limits the bill directly | Slower online banking at peak |
| Consumption-based contract | Batch savings count | Different risks. Must be negotiated |

**Where this stops working:** you may cut the peak period to the level of other periods. Then a new peak appears somewhere else (month-end, payday, or the night batch itself). Then you must work on that period. Under consumption-based pricing, the whole ranking changes to total MSUs.

**Edge cases and exceptions:**

- **The peak moves to month-end.** Cutting the daily lunchtime peak can reveal a month-end or payday period as the new monthly peak. Calculate the R4HA for the whole month after each change.
- **Batch runs late into the day.** On a bad night, batch may run past 10:00 and add to the online peak. Keep the batch improvements, because they protect against exactly this.
- **Several partitions, one bill.** If several logical partitions (separate virtual mainframes) are billed together, the combined peak matters, not each partition's own peak.

#### Follow-up question and quick answer

> **Follow-up:** Were the six months of batch work wasted?
>
> **Quick answer:** Not for reliability. A shorter batch period lowers the risk of running late and leaves room to grow. But it was wrongly sold as a way to save money. The lesson: find out what sets the bill before you start the work.

> 🔗 **Go deeper:** [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q438. Budget guardrail freezes scale-out on Black Friday

> **Scenario.** A retail group's FinOps team linked cloud budget alerts to an automation that blocks more scale-out when monthly spending passes 110% of forecast. On Black Friday, the forecast was passed by mid-morning, the automation capped capacity. Checkout p99 was 9 s for three hours, losing sales many times the month's extra spend. The FinOps team says the control worked as designed. What was wrong with the design, and how should cost controls treat peak-trading capacity?

> **The idea:** Spending rises on a sales day because sales rise. A limit on the path that earns money can lose far more.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** an automatic cost control was told to stop adding servers once spending went over the forecast. On the busiest shopping day of the year, spending went up because customers were buying. The control stopped adding servers, and checkout was very slow for three hours. It saved a little money and lost many sales.

**The everyday analogy:** a supermarket manager gives the till supervisor a rule. "If wages go over 110% of the weekly forecast, close tills." On Christmas Eve the shop fills up and extra staff are called in. By mid-morning wages pass 110%. The supervisor closes half the tills while the queues reach the car park.

Where the analogy fails: a supervisor would look up and see the queue. The automation only saw a spending number, and that number was hours old.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you treat spending as the thing to control. On a peak day, spending is a result of sales. A limit on the path that earns money stops things just on the day the business earns most.

Four design mistakes:

1. **Wrong signal.** Total spend goes up with demand. The right question is: did spend per order go up, or did spend go up without more demand?
2. **Wrong forecast.** A monthly forecast that leaves out the planned Black Friday increase is certain to be passed on that day.
3. **Old and rough data.** Learn says cost data usually arrives within 8 to 24 hours, and budgets are checked every 24 hours. Budgets also do not stop resources by themselves; this action was custom automation. So the control acted on old data in steps of a day, and then kept the limit on during the hours that mattered.
4. **Wrong target.** It limited the checkout path, not optional spending.

The unit numbers show what the limit cost. Say infrastructure costs about 1% of order value, and contribution margin is about 20% (both illustrative). Then every extra unit of peak spend that serves orders brings back about 20 units of profit.

Limiting it to save the overspend lost twenty times more than it saved, even before counting lost customers.

**How to prove it:** put these on one chart: the time the automation acted, capacity (replicas, nodes), checkout p99 and orders per minute. Orders per minute should stop rising at the limit while visits keep rising.

**2. Production architectural fix**

1. **Today: remove the automation's power over capacity on the money path.** Change it into an alert sent to a person.
2. **Sort workloads into cost-control levels:**

| Level | Examples | Automatic action allowed |
|---|---|---|
| Money path | Checkout, payment, search, product pages | None. Only alert people |
| Supporting production | Recommendations, analytics feeds | Turn features down with a feature flag, after a person approves |
| Non-production and batch | Development, test, reports, training jobs | Shut down or limit automatically |

3. **Watch unit cost and unusual changes, not totals.** Alert when cost per order goes above a range. Also alert when spending goes up without more orders, visits or other demand. This catches real waste (a job out of control, a leak) without punishing demand.
4. **Plan the peak budget.** The forecast for peak sales includes the increase from the capacity plan. FinOps and the online shop lead approve a peak spending range for the event weeks in advance.
5. **Use engineering limits for engineering risk.** Firm limits (maximum replicas, node pool limits, quotas) come from the capacity plan and load tests. Raise them before the event. They are there to stop runaway loops, not to enforce a budget.
6. **Who decides and how to measure.** The cloud cost policy is approved together by someone acting for the CFO and the head of digital. Any automation that can reduce production capacity needs their approval and an on-call owner. Success:
   - Cost controls never slow the money path.
   - Cost per order stays in range during the peak.
   - Extra spending at peak is explained by demand.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Spending limit on production | A firm top limit on the bill | Stops scaling at the peak. Lost sales |
| Unit-cost and unusual-change alerts | Catch waste, leave demand alone | Order and demand data must be joined to cost data |
| Levels of automation | Saves money where it is safe | Needs careful tagging and sorting |
| Peak range approved in advance | No surprises for finance | Forecasting work before each event |

**Where this stops working:** the business may have no reliable demand data in near-real time (orders or visits) to compare with cost. Then you cannot build unit-cost alerts, and a person must review spending during events.

Also, a real runaway on the money path (a flood of retries that keeps adding servers) still needs an engineering limit.

**Edge cases and exceptions:**

- **Bots make demand look higher.** Scraper traffic during a sale raises spending and visits together, so cost per visit looks normal. Use cost per order, because bots do not place orders. Also watch the measures from your bot blocking.
- **Reservations and commitments.** Prepaid discounts spread over time make spending look flat, while pay-as-you-go peak costs jump. Compare the peak range with pay-as-you-go spending, not the total.
- **Late data on the first day.** Cost data can be up to a day late, so Cost Management cannot guide a three-hour event. During the event, use near-real-time capacity metrics instead. Check the costs afterwards.

#### Follow-up question and quick answer

> **Follow-up:** FinOps asks: without a cost limit, what stops a bug from scaling checkout to 10,000 pods?
>
> **Quick answer:** Set an engineering limit from the capacity plan (maximum replicas and node pool limits). Add an alert when pods per order look unusual, and an on-call owner who can step in. This stops runaway scaling without limiting real demand.

> 🔗 **Go deeper:** [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts) · [Q161. Peak compute that regions could not supply](#perf-m04/h-q161-peak-compute-that-regions-could-not-supply)

> **Mini-challenge:** *(Enterprise Architect)* A bank's mainframe software bill follows the monthly peak of the rolling four-hour average (R4HA). The peak is 10:00 to 14:00 at 1,000 MSU. The next busiest four hours, 15:00 to 19:00, average 900 MSU (illustrative). The board can pay for one plan.
> - Plan A moves the night batch, 40% of all mainframe CPU, to Azure.
> - Plan B answers 60% of daytime balance questions from a read copy in the cloud, fed by change data capture. This is worth 250 MSU in the peak period.
>
> Which do you fund, and what saving do you promise?

<details><summary>Answer</summary>

Fund B, and promise 7 to 10%, not 15%. The surprise is in the second-busiest period.

A cuts the most CPU and saves nothing. The batch runs at night, outside the period that sets the bill ([Q437](#perf-m09/h-q437-optimising-overnight-batch-leaves-the-mainframe-bill-unchanged)).

B:

- It removes 0.6 × 250 = 150 MSU from the peak period, which leaves 850.
- But the bill follows the month's peak, wherever it is. So 15:00 to 19:00 at 900 MSU becomes the new peak.
- The saving is (1,000 − 900) ÷ 1,000 = 10%.
- Count the capture process too. It runs on the mainframe. Copies always add cost on the write side ([Q420](#perf-m09/h-q420-local-copies-of-customer-data-flood-120-services)).
- If it adds 30 MSU (illustrative) all day, the new peak is 930. That is a 7% cut.

Then work on the next period: move its reports and data extracts to the night. Report success as the monthly peak R4HA, not CPU saved. Check the pricing bands in the contract before you turn MSU into money.

</details>

## Correctness traps under load: consistency, ordering and duplicates (Q439–Q446)

### Q439. Idempotency keys lost in a cache failover

> **Scenario.** A payment API stores idempotency keys (to spot repeats) in Redis with a 24-hour expiry, so the duplicate check takes under 1 ms. During a cache failover at peak, recent keys were lost, and client retries created 3,100 duplicate payments in four minutes. The team had said idempotency was in place, so retries were safe. Why was that wrong, and what does it cost in delay and throughput to keep the keys where they cannot be lost?

> **The idea:** A duplicate check is only as safe as the place that keeps the keys. A cache can lose them.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the payment system remembers a unique reference for each payment. So if a customer's app sends the same payment twice, it charges only once. It kept this memory in a fast store that can lose its newest entries when it switches to a backup. It lost them during the busiest minutes, the apps tried again, and 3,100 people were charged twice.

**The everyday analogy:** a cloakroom worker writes each ticket on a whiteboard, and a helper copies it into a notebook every few seconds. The whiteboard falls over, and the notebook takes over, missing the last few numbers. Guests who come back to ask "did you take my coat?" get a second ticket for the same coat.

Where the analogy fails: the guests come back because the board fell over. The switch to the backup caused the timeouts that made apps try again. So the risk and the retries arrive together.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** "we have idempotency" (doing something twice has the same effect as once) is only as safe as the store that keeps the keys. A promise kept in a cache is only as strong as the cache.

Three faults happened together:

1. **Copying in the background (asynchronous replication).** In Azure Cache for Redis, Learn says the primary confirms a write and sends it to the replica afterwards. The Enterprise tiers also copy partitions in the background. A failover (switch to backup) promotes a replica that may not have the last writes. The lost keys are the newest ones: exactly the payments that apps are about to retry.
2. **Retries at the same moment.** The failover itself caused timeouts. So apps tried again within seconds, while the keys were still missing. 3,100 duplicates in 240 seconds is about **13 a second**.
3. **Writing in two places (dual write).** The key was in Redis, and the payment was in the database. Even without failover, a crash between "payment saved" and "key written" leaves a payment with no key.

**How to prove it:** match duplicate payments to the failover time in the Activity log. Every pair of duplicates should be on both sides of the failover, with the first try in the seconds before it.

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

1. **Now: remove the duplicates.** Match pairs by customer, amount, merchant and key, and refund the second payment.
2. **Make the database the source of truth.**
   - Store the key in the payments database, in the same transaction as the payment.
   - Put a unique constraint (no two rows the same) on (`client_id`, `idempotency_key`).
   - Insert the key row first. A uniqueness error means "seen before", so return the saved result.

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

3. **Handle a payment still in progress.** A retry that finds `InProgress` gets a "still processing" reply and asks again later. It never starts a second payment. Store a hash of the request, so a reused key with a different amount is rejected.
4. **Keep Redis, in a smaller role.** Cache finished responses in Redis for speed. If the cache does not have it, check the database. Then losing Redis only costs speed, never correctness.
5. **Pass the key on.** Send the same key in the call to the card scheme or payment provider. Then a crash between saving and replying cannot charge twice there either.
6. **Guardrail.**
   - A failover practice under peak load in pre-production, with a test that counts duplicates (target zero).
   - A matching job (reconciliation) that flags payments with the same key fields within 24 hours.

**What it costs.**

- Delay: one extra indexed insert and update, inside a transaction that already commits. So there is no extra commit round trip. Illustratively 1 to 3 ms on top of under 1 ms.
- Throughput: one more row and index entry for each payment, illustratively 10% to 20% more log data. Keys are random, so there is no new busy page.
- On Cosmos DB, an item whose `id` is the key, created in the same transactional batch as the payment, does the same job. Both items need the same partition key. Learn promises writes under 10 ms at p99 within a region.
- Compare this with 3,100 refunds, complaints and a report to the regulator.

**3. Key trade-offs**

| Option | Delay | Correctness |
|---|---|---|
| Redis only | Under 1 ms | Keys lost on failover. Writes in two places |
| Redis saved to disk | Under 1 ms | Gaps between saves still lose recent keys |
| Database, same transaction | About 1 to 3 ms extra (illustrative) | Survives failover. Saved together with the payment |
| Database plus Redis response cache | Under 1 ms when cached | Correct. The cache is optional |

**Where this stops working:** a payment may cross systems that cannot share one transaction (a ledger in one database, the card network outside). Then the key protects your write but not the outside call. You also need to pass the key on, use an outbox (a table of messages to send) for the call, and check against the provider's records.

**Edge cases and exceptions:**

- **Key expires before retries stop.** An app that retries after 25 hours with the same key creates a new payment. Keep keys longer than the longest documented retry period. Reject keys older than that with a clear message.
- **Geo-replicated databases.** With background copying to another region, a regional failover can lose the last few seconds of keys and payments together. They still match each other. But the app may see "unknown", and must check the status before it retries.
- **A key used for two things.** A faulty app may send two different purchases with the same key. The request hash finds this. Return a clear error, not the first payment's result.

#### Follow-up question and quick answer

> **Follow-up:** Why not make Redis wait for the replica before it confirms?
>
> **Quick answer:** Waiting for a replica makes the gap smaller, but the key and the payment are still not saved together. So the two-places problem remains. Save the key in the same transaction as the payment, and use Redis only to answer repeats faster.

> 🔗 **Go deeper:** [Idempotency keys: making "pay" safe to retry](#fin-payments/h-idempotency-keys-making-pay-safe-to-retry) · [Q29. Design idempotency keys for a payments API that must handle concurrent duplicates.](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates)

### Q440. Asynchronous stock decrement oversells a flash sale

> **Scenario.** To make checkout faster, a marketplace moved its stock reduction to a queue. The queue is processed after the order is confirmed. Checkout p99 fell from 600 ms to 90 ms. In the next flash sale, the queue fell 40 seconds behind. 3% of orders were for stock that no longer existed, each needing a refund and an apology. The team wants to keep the speed and add more queue consumers. Why will that not fix it, and where would you put the check?

> **The idea:** If stock is reduced after the order is confirmed, overselling can only be found later. Check before you promise.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** to make checkout faster, the shop confirmed orders first and reduced the stock count later. During a flash sale, "later" became 40 seconds. In those seconds, the shop kept selling items that had already run out. Adding more workers to reduce stock faster makes the gap shorter, but never closes it, because the promise is made before the check.

**The everyday analogy:** a concert ticket office sells seats from a printed seat map, and a clerk in the back office crosses seats off later. On a normal night the clerk keeps up. On the first day of sales the clerk falls behind, and the front desk sells the same seats twice. More clerks help them catch up, but the front desk still sells from an old map.

Where the analogy fails: with one very popular item, more clerks hardly help, because they all queue to cross off the same seat on the same map.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you treat a problem of order as a problem of speed. The stock reduction moved to after the promise. So the queue can only discover that you sold too much (an oversell). It cannot stop it.

Why more consumers will not fix it:

1. **Any delay above zero oversells at the moment stock runs out.** Orders accepted during the delay, after the real stock is zero, are oversold. More consumers make the delay smaller on a quiet day. At a flash sale peak, orders arrive faster than they can handle again.
2. **The popular item is one row.** Every stock reduction for one product updates the same record. Consumers wait for the lock on that row. So ten consumers are not ten times faster for one product.
3. **Little's law shows the size of the damage.** Waiting stock reductions = arrival rate × delay. At an illustrative 600 orders a second, a 40-second delay means about **24,000 orders** were confirmed without stock being taken. If stock runs out in the middle of that period, every later order is oversold: here, 3% of the sale's orders.

Not all of the 510 ms saved came from the stock update. A conditional update of one row takes a few milliseconds. Most of the old 600 ms was other work that moved to the queue at the same time.

**How to prove it:** for oversold orders, compare the time the order was confirmed with the time the stock reduction ran. Every oversold order should have been confirmed after the real sell-out and before its reduction ran.

**2. Production architectural fix**

1. **Put the check back before the confirmation, and keep it tiny.** Reserve stock with one atomic (all-or-nothing) conditional update before you confirm the order. Everything else stays on the queue: taking payment (where allowed), email, warehouse and ERP (business system) updates, analytics.

```sql
-- shape only - check the current docs
UPDATE dbo.StockBucket
SET Available = Available - @qty
OUTPUT inserted.Available
WHERE Sku = @sku AND BucketId = @bucket AND Available >= @qty;
-- 0 rows: try another bucket; all empty means sold out
```

2. **Split popular stock into buckets.**
   - Spread a flash-sale item's stock across K rows (illustrative: 16 buckets of 625 for 10,000 units).
   - Send each order to a bucket by hash.
   - Waiting for each row is K times smaller.
   - If a reservation finds its bucket empty, it tries the others.
3. **Reject quickly when sold out.** The reservation that empties the last bucket sets a "sold out" flag in the cache. Later shoppers get an instant answer without using the database. The flag is only a hint. The database reservation is the truth.
4. **Release unpaid reservations.** Each reservation has an expiry time. A timer returns unpaid stock to its bucket, so left baskets do not trap sale stock.
5. **Expected delay.** Illustratively, 90 ms plus about 5 to 15 ms for the reservation. That is far from the old 600 ms.
6. **Guardrail.** A flash sale load test that checks zero oversells at sell-out, and an alert on the gap between confirmed orders and reserved units.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Reduce stock later, more consumers | Fastest checkout | Oversells at every sell-out |
| Reserve at once, one row | Correct, simple | Waiting on one busy row at peak |
| Reserve at once, buckets | Correct at high rates | May say "sold out" while one bucket still has stock, until the retry |
| A cache counter as the only check | Very fast | Can lose data like any cache (see Q439) |

**Where this stops working:** for an extremely popular item (one limited release with hundreds of thousands of buyers), even buckets face a huge rush all at once. Put an entry queue or a lottery in front. Then only as many shoppers reach the reservation step as there are items.

**Edge cases and exceptions:**

- **Baskets with several items.** Reserving three products can partly succeed. Reserve them in a fixed order, and release all if any fails. If not, the basket traps stock.
- **Stock held in a slow main system.** The ERP may own stock and be unable to take updates at sale speed. Then move a sale quantity into the fast reservation store before the sale, and match the numbers afterwards.
- **Returns and cancellations during the sale.** Put returned units back into a bucket at once. If not, the item shows "sold out" while stock is on the shelf.

#### Follow-up question and quick answer

> **Follow-up:** Can we keep the background design, oversell by a small amount and then cancel?
>
> **Quick answer:** Only as a planned business choice that customers accept, like airlines selling more seats than the plane has. You need a known, limited oversell rate, a compensation policy and clear messages. As an accident at 3%, it is a bug with a refund bill.

> 🔗 **Go deeper:** [Deep dive 3: the inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim) · [Q22. Sneaker drop outruns a single stock row](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)

### Q441. Like counts go backwards between refreshes

> **Scenario.** A social app splits its like counters and reads from any of three copies, to handle 2 million likes a second. Users now see a post's like count go down between refreshes and then up again, and the complaints have reached the press. The product lead wants strongly consistent reads, which would make the database cost about four times higher. What makes the count go backwards, and is there a cheaper promise that stops it without paying for strong consistency?

> **The idea:** Reading different copies can show an older value after a newer one. Often you only need values that never go back.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app keeps several copies of each post's like count. Each refresh may read a different copy. Some copies are a fraction of a second behind. So a refresh can show a smaller number than before. Nobody needs the exact number. They only need it never to go down.

**The everyday analogy:** a cricket ground has three scoreboards. A different person updates each one, with a slightly different delay. Look at the fast one, then the slow one, and the score seems to fall by a few runs. Not every board needs to match exactly. Each viewer only needs to look at boards at least as new as the last one they saw.

Where the analogy fails: a viewer can choose a board. But a load balancer spreads an app's requests across replicas. So the rule "keep watching a board that is new enough" must be built in.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think "the count went down" means you need the freshest data and the strongest guarantee. In fact it is a problem of order. You only need **monotonic reads**: never show a user something older than what they already saw.

Two things cause the drop:

1. **Replicas are behind by different amounts.**
   - Say a popular post gets 20,000 likes a second (illustrative). Replica A is 50 ms behind and replica B is 300 ms behind.
   - B is behind A by 20,000 × 0.25 s = **5,000 likes**.
   - A refresh served by A, then by B, shows the count fall by 5,000, then rise again.
2. **Sharded counters added up from different replicas.** The post's count is the sum of several shards (parts). If the read takes shards from replicas with different delays, the total can go down, even though each shard only grows.

Strong consistency (every read sees the latest write) would fix both, but it costs. For Cosmos DB:

- Learn says strong (and bounded staleness) reads use two replicas and cost twice the RUs (request units, the price measure) of session reads.
- Strong consistency cannot be used with multiple write regions.
- Across regions, its write delay is two round trips between the furthest regions plus 10 ms at p99.

A count that changes 20,000 times a second is already old when it reaches the screen, however fresh the read.

**How to prove it:** for each read, log which replica served it and which counter version it returned. For users who complain, show that reads one after another hit replicas with different versions. Track how far behind each replica is.

**2. Production architectural fix**

1. **Give each user monotonic reads with a version token.**
   - Each read returns the counter's version (or a log sequence number).
   - The app sends back the highest version it has seen.
   - The server reads from a replica at least that new, or tries another one.
   - Cosmos DB's session token works like this. Learn describes it as a minimum version barrier. Session reads use one replica and cost the same RUs as weaker levels.
2. **Read all shards of one post from the same replica.** Or keep one total count document, updated by a background job every second (illustrative). Reading one document gives a consistent total.
3. **Hold the number on the app side.** Within one session, show the larger of the last shown count and the new value. It costs nothing and hides the small drops from cache layers.
4. **Show rounded counts on popular posts.** "1.2M likes" hides a difference of a few thousand. Show exact counts only for small numbers.
5. **Guardrail.** An automatic test reads a popular post many times through the load balancer. It fails if any read returns a lower version than the one before. Also alert on the gap between replica delays.

**3. Key trade-offs**

| Option | Cost | What it guarantees |
|---|---|---|
| Strong consistency | About 2 times the read RUs in Cosmos DB. One write region. Slower writes across regions | The latest saved value |
| Session or version token | Same read cost as eventual consistency. A token for each client | Never older than what you have seen |
| One total count document | A background job. About 1 s behind (illustrative) | A consistent total. Never goes down if versioned |
| Hold the number in the app | Free | The display never goes down within a session |

**Where this stops working:** a version token belongs to one user. So two people comparing phones can still see different counts, and a user who changes device loses their token. If counts are about money (creator payments, ad billing), count from the official event log, not from the counters on screen.

**Edge cases and exceptions:**

- **Unlikes.** A count can really fall when people remove a like. Holding the number would hide real falls. So hold it only for a short session, and accept that real falls sometimes happen.
- **A new app with no token.** Learn says a client with no session token reads with eventual-level behaviour until it writes. Give it a first token from the server-built page or the first response.
- **Region failover.** After switching to a region whose replicas are behind, every user's token is newer than every replica. Serve the best data you have and let the app hold the number. Do not block reads.

#### Follow-up question and quick answer

> **Follow-up:** Why not always send each user to the same replica (sticky routing)?
>
> **Quick answer:** It works until that replica fails or is moved. Then the user lands on one that is behind and sees the drop. A version token still works when replicas change, because the request itself says how new the data must be.

> 🔗 **Go deeper:** [Causal and session consistency](#sd-consistency/h-causal-and-session-consistency) · [4. Carrying the session token](#db-cosmos-modeling/h-4-carrying-the-session-token) · [Q447. One million likes a second that need not be writes](#perf-m09/h-q447-one-million-likes-a-second-that-need-not-be-writes)

### Q442. Last-writer-wins by timestamp loses limit changes

> **Scenario.** A bank runs its card-limit service active-active in two regions and, when updates clash, keeps the write with the latest time. During a payday peak, a customer's lowered limit was overwritten by an older change from the other region, and spending above the new limit was approved. The two regions' clocks were 40 ms apart. The team suggests better clock syncing. Why is that not enough, and what does a safe design cost in write delay?

> **The idea:** The latest clock time doesn't always mean the latest change. Give one place the right to decide the order.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** either of two data centres can change a card's spending limit. When they disagree, "the latest timestamp wins". Their clocks differed by 40 ms. So an older change looked newer and removed the customer's lower limit. Better clocks make the problem smaller, but cannot say which of two changes made at almost the same time should win.

**The everyday analogy:** two branch offices put the time from their own wall clocks on letters and post them to head office. Head office obeys the letter with the later time. Branch B's clock runs fast, so an older instruction from B beats a newer one from A.

Where the analogy fails: fixing B's clock helps. But on payday, instructions arrive milliseconds apart, and no clock can say which one the customer wanted to be final.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you treat conflicting writes as a clock problem. In fact it is a problem of order and of who is in charge. Last-writer-wins (LWW) picks a winner by timestamp, not by which change came after which.

How 40 ms lost the change, step by step (times illustrative):

- At real time 0, region B raises the limit (an old request). B's clock is 40 ms fast, so it records **+40 ms**.
- At real time 20 ms, region A lowers the limit because the customer asked. A's clock is correct, so it records **+20 ms**.
- Copying brings both writes together. LWW keeps +40 ms: the **older** raise wins.

Any write made up to 40 ms earlier in the fast region beats a later write in the slow one. Better clock syncing makes this gap smaller but never zero. And two deeper problems remain:

1. **Writes at the same time have no real order.** If both regions accept a change before the other's copy arrives, neither saw the other. Even with perfect clocks, "latest" is a random choice for writes that did not see each other.
2. **LWW drops the loser silently.** The losing write disappears with no error, so nobody knows a safety control is gone.

Cosmos DB's LWW policy for multiple write regions works the same way. By default it keeps the write with the highest system timestamp `_ts`. Only the API for NoSQL allows your own numeric field to decide, or a merge stored procedure.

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

**How to prove it:** get both writes with their timestamps, the region that accepted each, and when each arrived in the other region. A write that happened later in real time but has the lower timestamp is the proof.

**2. Production architectural fix**

1. **Now: apply the lost limit reductions again.** Find reductions that lost to earlier increases during the payday period. Restore them, and check payments approved above them.
2. **Give each card one home region for limit changes.** Send every limit change to the card's home region (chosen by card hash). The other region forwards it. One writer per card means there are no conflicts. Reads stay local everywhere.
3. **Inside the home region, use versions, not clocks.** Each change is written only if the current version matches (an ETag or row version). An old change fails and is checked again. It is never applied silently.
4. **Merge anything still at the same time with a business rule.** For limits, "the most restrictive wins" for changes that reduce risk. A reduction or a freeze always beats a raise, whatever the timestamps say. A custom conflict resolver can apply this rule.
5. **Moving the home.** If a region fails, move homes to the other region with a fenced handover (the old home is blocked from writing first).
6. **Guardrail.**
   - A conflict rate metric on every store with several writers.
   - An alert on any dropped risk-reducing write.
   - A chaos test (causing faults on purpose) that moves one region's clock by 100 ms (illustrative) and checks that no reduction is lost.

**What it costs in write delay:**

| Design | Extra write delay | Notes |
|---|---|---|
| Both regions write, LWW | None | Loses writes silently |
| Home region per card | 0 for users near home. One cross-region round trip for others, about 20 to 80 ms (illustrative) | Reads stay local |
| Strong consistency across regions (Cosmos DB) | 2 × round trip between the furthest regions + 10 ms at p99 (per Learn) | Only one write region |
| "Most restrictive wins" merge | None | Only for changes that reduce risk |

Limit changes are rare compared with payment approvals. So even 80 ms on a limit change is not noticed. The approval path only reads the limit locally.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Better clock syncing | A smaller gap | Never zero. Same-time writes still not solved |
| Home region per card | No conflicts, easy to understand | Cross-region delay for distant writes. You must design moving the home |
| Wait for both regions before saving | Strongest order | Delay on every change. Availability suffers if the regions cannot talk |
| Business merge rule | No delay | Only works where the business rule is completely clear |

**Where this stops working:** limit changes may need to work from both sides while the regions cannot talk. An example is a freeze that a regulator requires at once. Then one home per card fails, and both regions accept writes.

The safe merge rule ("freeze and reduction win") keeps things correct. So it must be written clearly and tested.

**Edge cases and exceptions:**

- **Hybrid logical clocks** (clocks that also count cause and effect). They put writes that saw each other in the right order. They still order writes made at the same time randomly. Use them for audit order, not for risk decisions.
- **Two raises in a row.** "Most restrictive wins" handles a reduction against a raise. But two raises at the same time need the home-region rule or a version check. If not, the smaller raise can win by accident.
- **Approval reads an old limit.** Even with correct writes, a local read may be a few hundred milliseconds behind the home. For reductions and freezes, also tell the approval caches to drop the old value. Do not rely only on copying.

#### Follow-up question and quick answer

> **Follow-up:** Why not just use Cosmos DB strong consistency across both regions?
>
> **Quick answer:** It does not allow multiple write regions. So in effect it is a one-home design for every write. It also adds two cross-region round trips plus 10 ms at p99 to each one. A home region per card gives the same one-writer safety. You only pay the round trip for writes that come from the other region.

> 🔗 **Go deeper:** [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) · [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree)

### Q443. Dropping ETag checks to cure chat membership conflicts

> **Scenario.** A messaging app stores each group chat's member list as one document and checks its ETag (version tag) on every update. When a live event brought 5,000 joins a minute into one chat, 60% of updates failed with clashes, retries piled up and join p99 reached 8 s. An engineer suggests removing the ETag check so the last write wins. What would break, and how would you reshape the data so joins scale without losing members?

> **The idea:** A version check reports that two writers collided. To fix it, stop all of them writing the same item.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every time someone joins a busy group chat, the app rewrites one shared list of members. It refuses to save if someone else saved first. At a live event, the list is rewritten so often that most saves are rejected, and people wait 8 seconds to get in. Turning the check off would make joining fast again. But members would disappear from the list with no error.

**The everyday analogy:** at a school reunion, everyone must add their name to one clipboard at the gate. The rule: you may hand back the clipboard only if nobody else signed while you were writing. If someone did, you queue again for the newest copy. Without the rule, people sign photocopies. Whoever pins their copy to the board last decides who "came". The fix is a box of name cards. Everyone drops in their own card, and nobody waits for anyone.

Where the analogy fails: a database can add to the real list on the server in one step, without anyone taking a copy away. That is a halfway option that the clipboard does not have.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think the ETag check (saving only if the version has not changed) causes the conflicts. The check only *reports* them. The cause is the design: every join reads one shared document, changes it and writes it back.

Each join does this:

- Read the document.
- Add a member in the app.
- Replace the whole document with `if-match` set to the ETag it read.

Learn's optimistic concurrency page says an old `if-match` value is rejected with HTTP 412. Any other write that happens between your read and your replace makes yours fail.

Check it with the scenario's numbers:

- 5,000 joins a minute is only **83 writes a second**. That is very small for the database. The problem is collisions, not capacity.
- If writes arrive at random, the chance that no other write happens in your window of `w` seconds is `e^(-83w)`.
- A 60% failure rate means `e^(-83w) = 0.4`. So `83w = 0.92`, and **w is about 11 ms**. 11 ms to read, merge and replace a growing document is very believable.
- Each failure tries again. This raises the real write rate, which makes collisions even more likely. This loop, not the database, caused the 8 s p99.

The document also grows with every join. So each read and replace costs more RUs and takes longer (Learn: the RU charge rises with item size). This makes the window bigger. Learn limits an item to **2 MB**. At about 100 bytes per member (illustrative), the list would break at about 20,000 members anyway.

**What removing the ETag breaks:** two joins both read version 7. Each adds its own member, and the second replace overwrites the first. With about 60% of writes overlapping, most joins at peak would be **lost with no error**.

Lost "leave" and "ban" changes mean removed members come back. Delivery and permissions read this list, so that is a privacy problem.

**How to prove it:**

- Count 412 responses for each chat per minute in the Cosmos DB diagnostic logs.
- Plot the document's size over time.
- Trace one join to show the gap between read and replace.

**2. Production architectural fix**

1. **Stop the flood of retries today.** Limit join retries to about three, with growing, random waits (jittered backoff). Change joins to a server-side **patch** (`add` to `/members/-`, per Learn's partial document update). The app then does not need to read and merge. It keeps every member, but it is only a temporary step: the 2 MB limit and growing RU cost remain.
2. **Change the design: one item for each membership.** Store `{ id: userId, chatId, role, joinedAt }` in a `memberships` container with partition key `/chatId`.
   - A join is an **insert**. Two different users never touch the same item, so joins never conflict.
   - Inserting an `id` that already exists returns 409. So a repeated join is harmless (idempotent) at no extra work.
   - A leave or ban touches one item. An ETag check there is cheap and correct again.
3. **Check for a busy partition.**
   - 83 inserts a second at about 6 to 10 RU each (illustrative; read the request-charge header) is under 1,000 RU/s. That is well within Learn's 10,000 RU/s for each logical partition.
   - Storage is 20 GB per logical partition. That is about 200 million members at 100 bytes.
   - If you also have chats much larger than that, use a hierarchical key (two or more levels) such as `/chatId` then `/bucket`.
4. **Keep the member count cheap to read.** A change feed processor (which reads the stream of changes) keeps `memberCount` in a summary item, using grouped `incr` patches. Message delivery reads memberships with a paged query on one partition, cached for a few seconds.
5. **Guardrail.** Add a design review rule: no lists that grow without limit inside a document that many users write to. Alert when the rate of 412 errors passes a small limit (illustrative: 1% per container).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Remove ETag | Fast joins | Members lost silently. Banned users come back |
| Server-side patch to add | No read-merge gap. Quick change | 2 MB limit. Each write costs more RU as it grows |
| One item per membership | No conflicts. Repeated joins are harmless | Count and member list are built from items. A migration |
| Hierarchical key | Chats over 20 GB | Queries must include both levels to stay targeted |

**Where this stops working:** the product may need one all-or-nothing action across the whole list, such as "join only if the chat has fewer than 1,000 members". With one item per member, you lose the single check on one document.

Then you need a reservation pattern (a counter item updated in the same transactional batch). Learn limits a batch to one logical partition and 100 operations. Or use a soft limit that is checked later.

**Edge cases and exceptions:**

- **Writing in several regions brings lost updates back.** Learn's default conflict rule across write regions is last writer wins for the whole document. One item per member makes this safe, because two regions rarely write the same member. One shared member list would not be safe.
- **Join, then leave at once.** If the change feed applies `memberCount` changes in the wrong order, the count can briefly go below zero. Recount from the membership items on a schedule.

#### Follow-up question and quick answer

> **Follow-up:** The app also shows "who's online" from the same document. Where does online status go now?
>
> **Quick answer:** Out of the database. Online status changes every few seconds and does not need to be saved for good. Keep it in a cache with a short expiry per user and chat. The membership items answer "may this person read the chat", which must be saved and correct.

> 🔗 **Go deeper:** [Cosmos DB: ETag replace and conditional patch](#db-concurrency/h-10-cosmos-db-etag-replace-and-conditional-patch) · [Q387. Viral community outgrows its Cosmos DB partition](#perf-m08/h-q387-viral-community-outgrows-its-cosmos-db-partition) · [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys)

### Q444. Distributed transactions across twelve settlement systems

> **Scenario.** After a mismatch in the books, a regulator asks a banking group to show that every trade is settled exactly once across its 12 settlement systems. The architecture board suggests wrapping each settlement in a two-phase commit (all systems agree before any saves) across all of them. A trial shows throughput falling from 3,000 to 400 settlements a second, with locks held for seconds when any system is slow. Why is the idea tempting and wrong, and what would you offer the regulator instead?

> **The idea:** Committing across many systems at once makes each one wait for the slowest. Make each step safe to repeat and check the results.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the regulator wants proof that no trade is settled twice or missed. (Settling means completing the exchange of money and shares.) The board's idea is to make all twelve settlement systems agree at the same moment on every trade. That makes the bank seven times slower, and one slow system freezes all the others. The regulator's real question, "can you prove it?", has a better answer.

**The everyday analogy:** a cricket captain will not allow a single ball yet. First, all eleven players and the umpire must confirm by phone, at the same moment, that they are ready. Everyone stands still while the slowest phone rings. A real match uses clear roles and a scorer who records every ball. Then any argument can be checked in the scorebook.

Where the analogy fails: in settlement, a ball that is missed or counted twice moves real money. So the scorebook must be built so the same ball cannot be counted twice, even if it is reported twice.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think "exactly once" is something you get from a commit protocol (a way of saving across systems). But the regulator asks for a *result you can prove*.

Two-phase commit (2PC) looks attractive because it promises "all or nothing" in one sentence. (All systems first prepare, then all save.) It fails here for four reasons.

- **Locks are held until the slowest system is ready.**
  - Each system prepares (locks rows and writes its log to disk), then waits for the coordinator's decision.
  - By Little's law, throughput = locks in progress ÷ hold time.
  - Say the pilot runs a similar number of settlements at once. Then falling from 3,000 to 400 a second means the average hold time grew **7.5 times**.
  - If one system stops for 2 s, every settlement using it holds its locks in the other 11 for 2 s.
- **Slow moments add up.** Say each system has a slow moment 1 time in 100 (its p99). A settlement that uses all 12 meets at least one slow system with probability 1 − 0.99¹² = **11.4%**. Your p89 becomes the slowest system's p99.
- **Uptime multiplies down.** Say each system is up 99.95% of the time (illustrative). All 12 together are up 0.9995¹² = **99.4%** of the time. That is about 50 hours a year with no settlements.
- **It blocks when the coordinator fails.** A system that has prepared cannot decide alone. It holds its locks "in doubt" until the coordinator is back. Many settlement platforms (bought packages, outside market systems) cannot join a distributed transaction at all.

Also, 2PC would not have stopped the original mismatch. Mismatches in reconciliation (matching records) usually come from duplicates after retries, missing messages or reference data that does not match. All-or-nothing saving fixes none of these.

**2. Production architectural fix**

Offer the regulator **an exactly-once result, proven by evidence**. Build it from three controls:

1. **One unique ID for each settlement, checked by every system.**
   - Each trade gets a settlement instruction ID, created once when the trade is captured.
   - Each of the 12 systems stores it under a unique constraint (or in an idempotency table in front of a bought package).
   - A repeat returns the first result and never settles twice. This is the "at most once" half.
2. **Safe handover with a transactional outbox and a saga.**
   - The trade and its outgoing instruction are saved together in the source database.
   - A relay sends from the outbox (a table of messages to send) until each target confirms.
   - A saga coordinator (which manages a multi-step process) for each trade records the state of each step. It retries until confirmed, or raises it to a person.
   - This is the "at least once" half. Together they give an exactly-once result, with no locks across systems.
3. **Matching all the time, not only at night.** A reconciliation service receives confirmations from all 12 systems and matches them against the trade ledger within minutes. It flags any trade with zero or two settlements. It tracks how old each mismatch is.

**What to show the regulator:** a description of the control and live evidence, not a protocol name:

- Number and age of unmatched items for each system.
- Number of duplicates rejected (proof that the control works).
- Saga steps stuck longer than the limit.
- A test every three months: replay one day of instructions in a test system and show zero duplicates.

**Company-wide actions:**

- **Standard:** the group's settlement integration rule requires the instruction ID, idempotent receiving and outbox publishing. Every new system must pass a test that sends duplicates before it goes live.
- **Platform:** one shared idempotency library and outbox relay, owned by the integration platform team. Then 12 teams do not build 12 versions.
- **Ownership:** the architecture board owns the rule. The chief risk officer owns the control and its evidence. Operations risk reviews the age of mismatches every month.
- **Rollout:** start with the two systems behind the original mismatch. Then the four with the most volume. Then the rest over nine months (illustrative).
- **Success:** zero duplicate settlements, mismatches solved within a set number of hours, and throughput stays at 3,000 a second.

**3. Key trade-offs**

| Approach | Strength | Cost |
|---|---|---|
| 2PC across 12 | Easy to explain | Throughput 7.5 times lower. One slow system freezes all. Locks held in doubt |
| Idempotency + outbox + saga | Exactly-once result. No locks across systems | Steps may disagree for a short time. More code |
| Matching all the time | Finds every mismatch, whatever the cause | Needs reliable confirmation feeds |

**Where this stops working:** two steps may need to happen together within milliseconds (for example the money step and the shares step in the same internal ledger). Then keep them in one database transaction inside one system. The saga is for crossing between systems, not for splitting things that can stay together.

**Edge cases and exceptions:**

- **A bought system that cannot store the ID.** Put an idempotent adapter in front of it with its own saved table. Match the adapter against the system's own reports every day.
- **Fixing a settlement is not "undo".** A finished step cannot be cancelled. The fix is a new reversing instruction with its own ID. Design the saga's failure paths together with operations staff, not only engineers.
- **Matching by time.** Matching on timestamps breaks around cut-off times and time zones. Match on the instruction ID and business date only.

#### Follow-up question and quick answer

> **Follow-up:** The regulator replies that steps agreeing only later (eventual consistency) is itself a risk. How do you limit it?
>
> **Quick answer:** Publish a measured limit. For example, 99.9% of steps are confirmed within 2 minutes, and none is still open after the settlement cut-off (illustrative). Alert on the saga state, and show the regulator the spread of times each month. A limited, watched time window is a control. A lock that freezes 12 systems is a risk.

> 🔗 **Go deeper:** [The Saga pattern](#services-resilience/h-the-saga-pattern) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Idempotent transfers](#fin-ledger/h-idempotent-transfers)

### Q445. Fourteen million duplicate pushes after a failover

> **Scenario.** A social media group's shared notification platform delivers at least once. During a regional failover, 14 million users got the same push alert two or three times, and the board now demands exactly-once delivery. Engineers estimate that a global duplicate-check store would add 30 ms and a cross-region write to each of 400,000 notifications a second. Can any platform promise exactly once to a phone, and what would you build instead?

> **The idea:** A network can't promise that a message arrives exactly once. Let the receiver recognise repeats.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** when one region went down, the backup region sent notifications again that had already been sent. So millions of people got the same alert two or three times. The board wants a promise that it will never happen again. No system can promise "exactly once" all the way to a phone. But you can make duplicates rare and invisible.

**The everyday analogy:** a courier delivers a registered parcel, but the signed receipt blows away in the wind. Did the parcel arrive? The courier cannot know, so the depot sends it again. The fix is not a perfect courier. The fix is to label each parcel, so the home's letterbox refuses a second copy with the same label.

Where the analogy fails: phones do not refuse. At best, the operating system replaces the first notification with the second, and only if both have the same label.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you believe exactly-once delivery is a feature you can buy. It is impossible over an unreliable network. The duplicates came from replaying during failover, not from the lack of a global store.

- **Why exactly once to a phone is impossible.**
  - The platform gives a message to the push provider (APNs for Apple, or FCM for Google), which gives it to the device.
  - If a confirmation is lost anywhere, the sender cannot tell "delivered" from "lost".
  - It must choose: send again (duplicates) or not send again (losses).
  - This is the classic "two generals" problem, and no store fixes it.
- **Where these duplicates came from.**
  - Consumers that deliver at least once save their position (checkpoint) every few seconds.
  - On failover, the backup region continues from the last copied checkpoint and sends everything after it again.
  - 14 million users at 400,000 notifications a second is **about 35 seconds** of platform output (illustrative, if each affected user stands for one notification).
  - This matches a checkpoint or copying delay of tens of seconds.
- **Why a global duplicate store does not give the board what it wants.**
  - By Little's law, adding 30 ms at 400,000 a second puts **12,000 more notifications in progress** at all times. It also adds 400,000 writes across regions a second.
  - If it copies in the background, the records written just before the failure are exactly the ones the backup cannot see. So it fails at the one moment you need it.
  - If it waits for the copy, it adds delay to everything and becomes a global dependency that can stop the whole platform.

**2. Production architectural fix**

1. **Give every notification an ID that is always calculated the same way.** Calculate it from the source event ID, the receiver and the notification type. Then a replay makes the *same* ID again, not a new one.
2. **Let the device combine duplicates.**
   - Send that ID as the provider's collapse identifier.
   - Apple's old (archived) APNs guide says notifications with the same `apns-collapse-id` show as one. The limit is 64 bytes.
   - On Android, FCM's notification `tag` replaces a shown notification with the same tag (check the current docs for platform differences).
   - In-app inboxes remove duplicates by ID in the app.
   - A duplicate then *arrives* but is not *seen*.
3. **Make the replayed window smaller.** Save checkpoints more often in normal running. Also copy a small "sent" list (notification ID, time) to the backup region in the background, and measure how far behind it is. On failover, the backup does not send IDs in that list. This catches most of the replay without being on the main path.
4. **Set delivery rules for each type of notification.** Not every push is equally important:
   - **Security and money alerts:** at least once, with collapse IDs. A duplicate is better than a missed fraud alert.
   - **Social activity (likes, follows):** after failover, drop anything older than a limit, such as 60 seconds (illustrative). "At most once" is fine for "someone liked your post".
   - **Marketing:** pause during failover.
5. **Guardrail.** Run a failover practice every three months. Measure the **duplicates that users can see, per million** notifications shown.

**Company-wide actions:**

- **Standard:** every producer team uses the platform's code library (SDK). It requires a source event ID and a notification type. The platform refuses to send without them.
- **Board measure:** replace "exactly once" with two numbers the board can check: missed critical alerts (target zero) and visible duplicates per million (agreed target, illustrative: under 10).
- **Funding:** the collapse ID and sent-list changes cost a few team-quarters (illustrative). The global store would add a permanent cross-region write bill and a new point of failure.
- **Who decides:** the platform product owner proposes the types, the chief product officer approves the user experience, and the risk team approves the critical type.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Global store that copies before confirming | Fewer duplicates when healthy | 30 ms each. 12,000 more in progress. A global dependency that fails at failover |
| Calculated ID + collapse | Duplicates not visible on most devices | Depends on how the provider and phone behave |
| Copied "sent" list | Catches most of the replay | Misses the last moments of delay |
| Drop old low-value pushes | No flood of replays | A few social notifications lost |

**Where this stops working:** collapse IDs only hide duplicates while the first notification is still there. If the user has already swiped it away, a late duplicate may show again. Some second alerts cause harm (for example "your payment of X was taken").

For these, make the message text safe to see twice: state a fact with a reference number, and never ask the user to act.

**Edge cases and exceptions:**

- **FCM collapse keys are limited.** Firebase's documents say FCM keeps collapsible messages for only four different collapse keys per device at a time. To replace what is shown, use the notification `tag`. Do not use one `collapse_key` per notification.
- **Silent pushes that start work.** A background push that makes the app sync twice is harmless only if syncing is safe to repeat. Check the app, not only the screen.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the backup region wait until it is sure what the failed region sent, before it starts?
>
> **Quick answer:** It can never be sure. The failed region's last writes may never arrive. Waiting turns a duplicate problem into an outage for every notification type, including fraud alerts. Block what the sent list knows, combine the rest on the device, and restart within the recovery time target.

> 🔗 **Go deeper:** [Exactly-once as the user sees it](#sd-case-chat/h-deep-dive-2-message-flow-sequence-numbers-and-exactly-once-as-the-user-sees-it) · [Ordering and the exactly-once myth](#services-messaging/h-ordering-and-the-exactly-once-myth) · [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late)

### Q446. Thirty-two partitions deliver cancellations before orders

> **Scenario.** A retail group raised partitions on its shared order-events topic from 1 to 32 to clear a backlog, and throughput rose eight times. Within days, nine of 25 reading teams reported cancellations processed before the orders they cancel, leaving refunds stuck, because events went to partitions at random. The teams want to return to one partition. How do you get order back where it matters without losing the throughput, and what event standard stops it happening again?

> **The idea:** Order is kept only inside one partition. Send events that belong together with the same key.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the company split its single order feed into 32 lanes to go faster, and it did. But now an order and its cancellation can travel in different lanes. Sometimes the cancellation arrives first, so refunds get stuck. Going back to one lane fixes the order, but brings back the pile of waiting work.

**The everyday analogy:** a restaurant kitchen at Friday rush hires 32 cooks and gives each order slip to whoever is free. A "cancel table 12" slip can reach one cook before table 12's order slip reaches another cook, who then cooks a cancelled meal. The fix is not one cook again. The fix is "every slip for table 12 goes to the same cook".

Where the analogy fails: in a kitchen, someone can shout across the room to fix a mistake. Consumers cannot see each other's partitions (lanes). So the producer must choose the route before the slip is written.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think order is a feature of the topic (the whole stream). Order only exists *inside one partition*. With one partition, you had full order by luck. With 32 and no key, you have none.

Event Hubs (or Kafka) only keeps events in order inside one partition. Learn's Event Hubs page says:

- Events published **without a partition key are assigned round robin** (in turns).
- A partition key keeps related events "together in the same partition and in the exact order in which they arrived".

Here the producers send no key. So an `OrderPlaced` and its `OrderCancelled` go to different partitions. Each partition is read by a different consumer instance, with its own delay. So the cancellation can be processed first.

Two facts explain the result:

- **Why only eight times faster, not 32 times:** throughput rose until it hit the next limit, usually consumer processing or namespace capacity. Learn says pricing units, not partitions, set capacity.
- **Why only 9 of 25 teams:** only consumers that keep a state for each order (refunds, fulfilment, loyalty) care about order. Analytics consumers that just count events do not. So order matters **per order**, not across everything. One partition is much stronger than anyone needs.

**How to prove it:** for the affected order IDs, compare the partition and arrival time of each event. Different partitions, with a cancellation processed before its order, prove the cause.

```mermaid
flowchart LR
  P["Order service<br/>key = orderId"] --> H{"hash of key<br/>mod 32"}
  H --> P7["Partition 7<br/>OrderPlaced then<br/>OrderCancelled"]
  H --> P19["Partition 19<br/>other orders"]
  P7 --> C1["Refund consumer<br/>instance A"]
  P19 --> C2["Refund consumer<br/>instance B"]
```

**2. Production architectural fix**

1. **Today: hold, do not reject.** A consumer may get a cancellation for an order it has not seen. It then puts it in a short "waiting for the order" store. It tries again when the order arrives, or after a time limit. Stuck refunds clear without rolling back the change.
2. **Use the order as the key.** Producers set the partition key to `orderId`. All events for one order go to one partition, in order. With millions of orders, the hash spreads them evenly over all 32 partitions, so you **keep the eight times throughput**.
3. **Switch over carefully, because changing the key mapping breaks order for events in progress.**
   - Learn warns that when you change the partition count, the mapping from key to partition changes. The same is true when you start adding keys to an existing stream.
   - Create a new event hub that uses keys. Publish to both for a while. Move consumers one at a time from a recorded switch point. Then remove the old one.
   - Learn also says only Premium and Dedicated tiers can add partitions after creation. So choose a count for future peaks now.
4. **Make consumers cope with wrong order anyway.** Each event carries a sequence number for its order. Consumers store the last number applied for each order, skip duplicates and hold events when there is a gap. Keys protect order in normal times. Sequence numbers protect you from replays and switch-overs.

**The event rules** (owned by the integration architecture group, enforced by the platform SDK):

- Every business event carries the ID of the thing it is about (for example the order) as its partition key. CloudEvents defines a `partitionkey` extension for exactly this. It also carries a sequence number for that thing, and an event ID for idempotency.
- Topics are declared **ordered per key** or **unordered** in the schema registry. The SDK refuses to publish without a key to an ordered topic.
- A change to the partition count is reviewed, with a switch-over plan, like a database schema migration.
- **Rollout:** order events first, then payment and stock events, then everything else over six months (illustrative).
- **Success:** zero wrong-order incidents, and consumer delay stays under the agreed target at peak.

**3. Key trade-offs**

| Option | Ordering | Throughput | Cost |
|---|---|---|---|
| Back to 1 partition | Full | The backlog returns | One consumer per group |
| Key by `orderId` on 32 | Per order | Kept | A planned switch-over |
| Consumers reorder by sequence number | Per order | Kept | Stored state and holding logic in every consumer |

**Where this stops working:** one key may be huge. An example is a "price changed" stream for a whole marketplace, keyed by seller, where one seller has half the traffic. Then that partition is the limit. You need a finer key, such as `sellerId` plus `productId`. Order then only holds at that finer level.

**Edge cases and exceptions:**

- **Events about two things.** A "merge two carts into one order" event belongs to two keys. Publish it under the target's key, and make the source's consumer read it from there.
- **Partitions moving during a deploy.** When a partition moves to another instance, the new one may process again from the last checkpoint. The order is kept, but events repeat. The sequence number check handles this.
- **Retries that publish again.** A producer that retries after a timeout can write the same event twice, in order. An idempotent producer or the event ID stops it being applied twice.

#### Follow-up question and quick answer

> **Follow-up:** One team says it also needs order across orders, because it reports the "first order of the day". What do you tell them?
>
> **Quick answer:** That is a question about time, not delivery order. They should calculate it from each event's business timestamp in their own store, allowing a short delay for late events. Do not force the whole company back to one partition.

> 🔗 **Go deeper:** [Q261. Per-card ordering caps fraud stream parallelism](#perf-m06/h-q261-per-card-ordering-caps-fraud-stream-parallelism) · [Ordering and the exactly-once myth](#services-messaging/h-ordering-and-the-exactly-once-myth) · [Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox)

> **Mini-challenge:** *(Solution Architect)* A marketplace sells 10,000 games consoles in a flash sale, with about 3,000 order attempts a second at the start (illustrative).
> - Design A reduces a Redis counter with an atomic (all-or-nothing) `DECR`. It confirms the order if the result is zero or more, and updates the database from a queue.
> - Design B runs a conditional `UPDATE` on one Azure SQL stock row, and holds its lock for about 2 ms (illustrative).
>
> Which would you release, and what would you change first?

<details><summary>Answer</summary>

Neither as described. The surprise: A is atomic but can lose data. B is safe but does one at a time.

Design A:

- `DECR` is atomic, so A cannot oversell while the cache stays up.
- But Redis copies data to the replica in the background. A failover promotes a replica that lacks the latest writes ([Q439](#perf-m09/h-q439-idempotency-keys-lost-in-a-cache-failover)).
- Lose one second of reductions (illustrative) at the start, and up to 3,000 units go back on sale. That is a possible 30% oversell, found too late ([Q440](#perf-m09/h-q440-asynchronous-stock-decrement-oversells-a-flash-sale)).

Design B:

- B is correct. But one row with a 2 ms lock allows only 1 ÷ 0.002 = 500 reductions a second.
- With 3,000 arriving, the queue grows by 2,500 a second.
- After 4 seconds, 10,000 requests are waiting, and the last one waits 10,000 ÷ 500 = 20 s.

Release B with buckets:

- Use 10 rows of 1,000 units. Choose a row by hash, and try another when it is empty.
- That gives 10 × 500 = 5,000 a second, so it is 60% busy at the start.
- Keep a "sold out" hint in Redis, and keep the idempotency key in the order's transaction.

</details>

## Bar-raiser curveballs: questions with a hidden assumption (Q447–Q453)

### Q447. One million likes a second that need not be writes

> **Scenario.** An interviewer says a social network expects one million likes a second during a global sports final. They ask how you would scale the database to take one million writes a second. Like counts shown to users may be a few seconds old. Each user only needs to see their own like at once. What hidden assumption is in the question? How would you design the path so the database sees only a small part of those writes?

> **The idea:** Recording an action and writing to the database don't have to be the same step. Collect likes first, then write totals.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** during a big final, a million people a second tap "like". The question assumes each tap must become its own database write at once. But nobody needs the exact total right now. Each person only needs to see their own heart light up. So most of that work can be grouped before it reaches the database.

**The everyday analogy:** think of donation boxes at a temple on a festival day. Nobody writes each coin in the account book as it drops. Each box is emptied and counted every hour, and one total per box goes in the book. A visitor knows they gave without checking the book.

Where the analogy fails: a like can be removed, and the same person must not like twice. So, unlike coins, likes need a check of who sent them before they are counted.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you treat "a like happened" as "a database write happened". The question puts three different jobs into one write that the user waits for:

1. **Record that this user liked this post**, safely, at most once.
2. **Show the user their own like** at once.
3. **Update the post's count**, which may be a few seconds old.

Only job 1 needs to be saved for every event. Even that only needs a safe *append* (add to the end of a log), not an update of a database row. Jobs 2 and 3 can use data that is cheaper than a database write.

Now the maths. During a final, likes go mostly to a few live posts and clips. Say 1 million likes a second go to 20,000 different posts in any second (illustrative).

| Method | Writes a second to the database |
|---|---|
| One row per like and one counter update per like | 1,000,000 edges + 1,000,000 counter updates |
| Counter changes added up per post per second | 20,000 |
| Same, per post every 5 seconds | 4,000 |
| Like records written in batches of 500 | 2,000 batch operations |

An "edge" here is the record that a user liked a post.

The counter writes become **50 to 250 times** fewer. The edge path still stores 1 million facts a second. But it stores them in large, ordered batches, which a database handles much more cheaply than 1 million separate transactions.

There is also a hot-key trap (one key that gets too much traffic). One viral clip might get 30% of all likes, which is 300,000 a second. A design that sends all likes for one post to one partition, of the log or the database, will overload that partition.

**2. Production architectural fix**

1. **Put the like into a log, not a table.**
   - The like API checks the request and appends `{userId, postId, action, eventId}` to Event Hubs (or Kafka).
   - Use `userId` as the key, not `postId`. Then a viral post spreads over all partitions.
   - Each API instance sends in batches (illustrative: 100 events per send).
   - At about 200 bytes per event, that is about 200 MB a second coming in.
   - Learn gives Standard partitions about 1 MB a second of incoming data each. So this needs Premium or Dedicated. Check the current limits.
2. **Show the user's own like at once.**
   - The app shows the like right away, before the server confirms (optimistic).
   - The API also adds the post ID to the user's "recent likes" set in a cache, so a refresh or a second device shows it.
   - This also gives a fast duplicate check: a second like for the same post is dropped before it reaches the log.
3. **Add up counts in two stages.**
   - A stream job reads each partition and keeps the change for each post (likes minus unlikes) in memory.
   - Every second it sends one `(postId, delta)` for each post it saw.
   - A second, smaller stage, keyed by `postId`, adds these part-totals and writes **one counter increase per post per time window**.
   - A viral post costs one write per window, however many likes it gets.
4. **Save the like records in batches.** A separate consumer writes them into the store that later answers "who liked this" and "did I like this". The writes are safe to repeat, by `eventId`.
5. **Serve counts from a cache.** Reads use the cached counter, updated every window. The fact that "a few seconds old" is acceptable makes all of this possible.
6. **Guardrail.** Load-test at the expected traffic of the final, with the real uneven spread (one post with 30%). Alert on the counting job's delay in seconds, which is now how old the number users see is.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Log first, add up later | 50 to 250 times fewer counter writes | Counts are late by the window plus processing |
| Log keyed by user | No busy partition for viral posts | Totals per post need the second stage |
| App shows the like at once, plus cache | Your own like appears instantly | Rarely, a like disappears if saving fails after the screen showed it |
| Bulk writes of like records | Cheap, safe history | Records can be searched a few seconds later |

**Where this stops working:** the product may start to sell something based on likes. An example is "the 1,000,000th like wins a prize". Or it may pay creators per like with audits. Then the count is money. You need exact counts without duplicates, checked against the like records, not estimates for each time window.

**Edge cases and exceptions:**

- **Like, unlike, like within one window.** The change in memory adds up to +1, which is right. But if retries make the edge consumer see events in the wrong order, it must apply them by each user's sequence number, not by arrival.
- **The counting job crashes in the middle of a window.** Changes since the last checkpoint are processed again. Make the counter write safe to repeat for each `(postId, windowId)`, or a crash counts a window twice.
- **Bots during the final.** A million likes a second may include automatic scripts. Limit the rate per user and device at the edge, before the log. If not, you pay to count fraud.

#### Follow-up question and quick answer

> **Follow-up:** The product lead wants the count to go up live on screen while people watch. Does that break the design?
>
> **Quick answer:** No. Send the latest window's count to apps every second or two over the existing real-time channel. Let the app animate between numbers. It looks live, and the database gets no more writes.

> 🔗 **Go deeper:** [The like counter, three ways](#sd-storage-engines/h-the-like-counter-three-ways) · [Q441. Like counts go backwards between refreshes](#perf-m09/h-q441-like-counts-go-backwards-between-refreshes) · [Q25. Viral clip counters bloat one PostgreSQL row](#perf-m01/h-q25-viral-clip-counters-bloat-one-postgresql-row)

### Q448. Zero data loss and 5 ms writes across 900 kilometres

> **Scenario.** A bank has a requirement for every payment write. It must be stored in two data centres 900 km apart before it is confirmed, with write p99 of 5 ms. A supplier says its replication product can do it. Using the speed of light in fibre, show why the requirement as written cannot be met. Which of the two numbers would you negotiate? How would you do it without weakening the bank's recovery promise?

> **The idea:** Distance sets a lowest delay that no product can beat. Change the distance or the promise.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank wants each payment saved in two places, far apart, before it says "done". It also wants this to take under 5 ms. Light in glass fibre cannot go there and back that fast. So one of the two numbers must change. The right one to change is the time limit, not the distance.

**The everyday analogy:** the bride's grandmother is 900 km away. A wedding priest waits for her to confirm each vow by phone before he starts the next part. However quick everyone is, the call takes time, and no better phone fixes that. You can do other things while you wait, but you cannot make the call instant.

Where the analogy fails: the grandmother's "yes" stands for a safe copy of the payment. If you do not wait for it, the copy can be lost in a disaster. That is exactly the promise the bank made.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you treat delay as something engineers can always reduce. Here the lowest possible value is set by physics.

Light in fibre travels at about two-thirds of its speed in a vacuum. That is about **200,000 km a second**, or about **5 microseconds per km**.

- **Lowest value in a straight line:** 900 km there and 900 km back is 1,800 km. 1,800 ÷ 200,000 = **9 ms** for the round trip, with no processing at all.
- **Real routes are longer.** Fibre follows roads, railways and coasts. A route 1.3 times the straight line (illustrative) is about 1,170 km each way. That is about **11.7 ms** round trip.
- **Add the work:** network equipment, the safe write at the far end and the protocol's own messages add more. So a realistic write **p99 is about 13 to 16 ms** (illustrative).

So a write that waits for a site 900 km away cannot have a p99 of 5 ms. It cannot even do it once (not even a p0 of 5 ms).

**Ask the supplier what they measured.** A claim of 5 ms usually means one of these:

- They confirmed after the local write and copied in the background (fast, but data can be lost).
- They reported p50 or the average, not p99.
- They tested in a lab with short fibre.
- They measured "900 km" on a map, not along the cable route.

**Which number to negotiate: the 5 ms.**

- The 900 km and "saved in both before confirming" *are* the recovery promise. No data is lost (RPO 0, recovery point objective zero), even if a whole city area is lost.
- The 5 ms is a speed wish. It usually comes from an overall time budget for a payment, which can be met in another way.
- For comparison: to keep 5 ms with about 2 ms kept for processing, the round trip must be under 3 ms. That only allows about 300 km of fibre route. This changes which disasters the bank is protected against.

**2. Production architectural fix**

1. **Restate the need in the bank's words.** "A payment is confirmed to the customer within X ms at p99, with no data lost if any one site is lost." Find the real X: the payment scheme's time limit or the customer experience target. It is usually tens or hundreds of milliseconds, not 5.
2. **Keep the 900 km copy that is made before confirming, and spend about 15 ms on it.** Then make those 15 ms cost the journey less:
   - **Do work at the same time.** Run fraud scoring, limit checks and notification preparation while the commit is being copied, not after.
   - **Commit once per payment.** Put all of a payment's writes in one transaction, so you pay the round trip once, not for every row.
   - **Use group commit for throughput** (commit many together). The delay does not fall, but throughput stays high. By Little's law, 5,000 payments a second (illustrative) at 15 ms is only 75 in progress.
3. **Add a nearby copy for fast local failover.** Learn says Azure availability zones are usually within 100 km. They aim for a round trip between zones under about 2 ms. In the main region, copy storage between zones before confirming. This gives fast failover when one site fails. The 900 km copy covers a disaster for the whole region.
4. **If X really is 5 ms, state the trade openly.** The option is then a second site within about 300 km of fibre, updated before confirming. Add a third site at 900 km, updated in the background.
   - This keeps RPO 0 when one site fails.
   - Data can be lost when both nearby sites fail together.
   - This is a **weaker promise**. Only the bank's risk committee can accept it, in writing.
5. **Prove it.** Measure write p99 and p99.9 on the real link at peak. Run a failover practice that shows no confirmed payment is lost.

**3. Key trade-offs**

| Design | Write p99 | Recovery promise |
|---|---|---|
| Wait for the copy at 900 km | About 13 to 16 ms (illustrative) | RPO 0 if any site or city area is lost |
| Wait for a copy within 300 km, background copy to 900 km | About 5 ms is possible | RPO 0 for one site. Seconds of loss if both near sites fail |
| Local only, background copy to 900 km | Under 5 ms | Seconds of data lost in a disaster |

**Where this stops working:** write volume may be so high that even 15 ms commits cannot keep up. An example is one very busy account that must go through one ledger, one at a time.

The round trip then limits that account to about 1 ÷ 0.015 = 66 commits a second. You then need to group the entries for that account, or split it. Moving sites will not help.

**Edge cases and exceptions:**

- **A failing link may silently switch to background copying.** Some products do this when the far site is slow. Decide the rule in advance: stop accepting payments (keeps RPO 0), or continue with less safety (keeps the service). Alert in both cases.
- **Timeouts shorter than the round trip.** An app timeout of 10 ms on a 13 ms commit causes retries and duplicates. Set timeouts from the measured p99.9, and make payment writes safe to repeat.

#### Follow-up question and quick answer

> **Follow-up:** The supplier offers to "compress" the data to make copying faster. Does that help?
>
> **Quick answer:** Only with bandwidth. A payment write is a few kilobytes. So the time is the travel, not the sending. Compression does not make the 9 ms round trip any shorter.

> 🔗 **Go deeper:** [The speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline) · [Q16. Zero data loss halves instant-payment throughput](#perf-m01/h-q16-zero-data-loss-halves-instant-payment-throughput) · [Q238. Zone-redundant commit standard across tier-one ledgers](#perf-m05/h-q238-zone-redundant-commit-standard-across-tier-one-ledgers)

### Q449. Benchmark says NoSQL is seven times faster

> **Scenario.** A marketplace team compared its catalogue on Cosmos DB and Azure SQL: a Cosmos DB point read took 4 ms and the SQL query 28 ms. So it decided that NoSQL is seven times faster and plans to move. The SQL test joined six tables without proper indexes. The real category page needs filtered search that the planned Cosmos DB design would answer with cross-partition queries. What did the test really compare, and how would you run a fair one?

> **The idea:** A fair test compares the same real work. A simple lookup on one side and a complex page on the other doesn't.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the team timed one database reading a single product by its key, and another doing a large join (combining tables) with poor indexes. Then they called the first one "seven times faster". But the page customers really use needs filtering and counting across many products. The new design would do that in its slowest way. The test measured two different jobs, not two databases.

**The everyday analogy:** a team races a motorbike down an empty street against a bus stuck in traffic, and says motorbikes are seven times faster. But the real job is moving 40 commuters along a route with stops. The motorbike would need 40 trips.

Where the analogy fails: databases can be tuned for the route. So the fair race is not bike against bus. It is each vehicle set up as well as possible for the same commuters.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you compare the easiest operation on one database with the hardest on the other, and then apply the result to all the work.

What the test really compared:

| | Cosmos DB test | SQL test | Real category page |
|---|---|---|---|
| Operation | One item by ID and partition key | Join of six tables | Filter, facet counts, sort, pages |
| Indexing | Built for this access | Missing | Both designs need tuning |
| Items read | One | Many, by scanning | Thousands of matches |

Facet counts are the numbers next to filters, such as "Size 9 (120)".

Learn says a Cosmos DB point read (by ID and partition key) of a 1 KB item costs one request unit, and describes responses in single-digit milliseconds. That is a good result for **product details by ID**.

Azure SQL can do the same job with a clustered key seek (going straight to the row). The six-table join with no indexes is a scan (reading everything). So the 28 ms shows missing indexes, not a slow SQL.

The category page is the opposite case. Say the container is partitioned by product ID. Then a query like "category = shoes, size = 9, brand in (...)" has no partition key to filter on.

So it **goes to every physical partition**, and pays query costs in each one. Facet counts need `GROUP BY` across partitions. Both RU cost and delay grow with the number of partitions and the size of the result.

The real comparison is about this work, not point reads.

**Worked example:**

- At 4 ms for a point read and 28 ms for the join, "seven times" is just 28 ÷ 4.
- Say an indexed SQL seek takes 3 ms (illustrative).
- Say the Cosmos DB category query goes to 40 partitions in parallel, at 2 to 5 ms each, and then combines the results.
- Then the category page could take 20 to 40 ms and many RUs (illustrative).

The winner can change once you test the right operation.

**2. Production architectural fix**

Run a fair test in four steps:

1. **Define the work from production.** Take one week of traces and build the real mix. For example (all illustrative): 70% product details by ID, 20% category lists with two to four filters, 8% search and 2% writes (stock, price). Use data of production size with the real uneven spread: some categories hold 30% of products.
2. **Give each database its best design.**
   - **Azure SQL:** covering indexes (indexes that hold all needed columns) for category filters, a direct seek for product details, and query plans checked with Query Store.
   - **Cosmos DB:** a partition key chosen for the category path (for example a hierarchical key: category, then product). Add composite indexes for the sort orders. Measure the RU cost for every type of query.
   - **Both:** think about moving the filter counts to a search index. Azure AI Search (Foundry IQ) is built for facets and calculates facet counts for each query. Then the database only needs point reads.
3. **Measure what matters.**
   - Same region, same client, warmed caches, at the target number of users and peak rate.
   - Record p50, p99 and p99.9 for each operation and each page.
   - Record cost per 1,000 page views (RUs against vCores) and write delay.
   - One call on its own proves nothing about the slowest cases.
4. **Decide based on the page, not the single operation.** Compare the full time budgets for the category page and product page. Include the cost of moving and the team's skills.

**Guardrail:** an architecture review rule. Any claim that "X is faster than Y" must state the work, the data size, the percentile and the tuning done on both sides.

**3. Key trade-offs**

| Option | Strength | Weakness |
|---|---|---|
| Move to Cosmos DB as designed | Fast point reads | The main page hits all partitions and costs many RUs |
| Tune Azure SQL | Joins and filter counts with indexes | A limit to how large one server can get |
| Either one, plus a search index for filters | Filter counts fast and cheap | The index is slightly late. One more service to run |

**Where this stops working:** the catalogue may need writes in many regions, or so much traffic per item that one SQL primary cannot handle it. Then Cosmos DB's design wins, whatever the query type. Then change how you access data (search for filter counts, Cosmos DB for items). Do not force filter counts through queries across partitions.

**Edge cases and exceptions:**

- **The slow first request.** Cosmos DB code libraries and SQL connection pools both need to warm up. Leave out the first minute, or the test measures connection set-up.
- **Popular categories.** With category as the partition key, a category with 30% of products sits in one logical partition. Learn limits a logical partition to 10,000 RU/s. So test the busiest category, not the average one.
- **Different consistency levels.** Learn says Cosmos DB reads at strong or bounded staleness cost about twice the RUs of session reads. Test at the consistency level you will use in production.

#### Follow-up question and quick answer

> **Follow-up:** After the fair test, both databases meet the time budget. How do you decide?
>
> **Quick answer:** By cost per 1,000 page views at peak, the effort to run it and the team's skills. If speed does not separate them, do not pay for a move to get a number you already have.

> 🔗 **Go deeper:** [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail) · [Q254. Twenty-two facets push category search to 900 ms](#perf-m05/h-q254-twenty-two-facets-push-category-search-to-900-ms) · [Q6. Cross-partition queries drive 38 percent of RU spend](#perf-m01/h-q6-cross-partition-queries-drive-38-percent-of-ru-spend)

### Q450. Pilot proves the cloud is slower than the mainframe

> **Scenario.** A bank's CIO tells the board that the cloud is slower than the mainframe. A trial balance check took 2 ms in CICS and 60 ms on Azure. The cloud version passes an API gateway, three microservices and ExpressRoute back to the mainframe for the balance itself. The CICS transaction runs in memory next to its data. What did the trial really measure, and how would you set up a fair comparison for the board?

> **The idea:** Two timings can start and end at different points. Compare the same journey, with data in the same place.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank timed a balance check in two ways. On the mainframe, the program sits right next to the data. In the cloud test, the request passed through several layers and then went all the way back to the mainframe to read the same balance. The 2 ms and 60 ms numbers measure different trips. So they cannot decide "cloud or mainframe".

**The everyday analogy:** first you time how long it takes to take a book off your own shelf. Then you time an online order: a courier drives to your house, takes the same book off your shelf and drives it back to you. The courier is not a slower reader. The trip is just longer.

Where the analogy fails: the "courier" also adds things the shelf does not, such as security checks and access from any channel. So part of the extra time buys something.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you compare the time inside the CICS transaction (the mainframe's transaction system) with the full time seen from the cloud. The test measured a **temporary mixed design**, where the cloud still calls the mainframe for the data.

The 2 ms is measured *inside* the mainframe: from CICS start to finish, next to the data. It does not include how the request reached CICS. The 60 ms is measured from the front door of the cloud API, and it **includes** a mainframe call.

So the cloud number contains the mainframe number, plus extra layers.

A possible breakdown (illustrative; get the real one from traces):

| Part | Time |
|---|---|
| API gateway (TLS, sign-in checks, rules) | 5 ms |
| Three hops between small services (packing data, network, own logic) | 3 x 6 = 18 ms |
| ExpressRoute (private line) round trip to the data centre | 10 to 20 ms |
| Mainframe connection layer and CICS | 8 ms, of which CICS is 2 ms |
| Response path back | 5 to 10 ms |

The mainframe channel also has a front door. Today, a mobile banking request to CICS also passes a gateway, a connection layer and a network. The board never saw that number.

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

**Give the board a fair comparison** on four points, all measured between the same start and end:

1. **Same start and end, same journey.** Measure from the edge of the customer channel to the response. Do this for both today's mainframe path and the cloud path, at p50, p99 and peak load. Then compare each with the **customer's time budget**. Say a balance screen should answer within 300 ms (illustrative). Then it is fine whether it takes 40 or 60.
2. **Data in the same place.** A fair cloud design keeps a read copy of balances in Azure. Change data capture feeds it from the mainframe. It answers balance questions in a few milliseconds. Writes stay on the mainframe. Test that design, not the round trip.
3. **Cost per transaction.** Each balance question answered in the cloud uses no mainframe CPU. Show the board cost per million questions on each path, including the mainframe capacity set free.
4. **Change and resilience.** To a board, "performance" covers more than speed. It includes how long a change takes, scaling for salary-day peaks, recovery time and how much fails when something breaks.

**Make the test path faster anyway:**

- Join the three services on the balance path into one, if they always run together.
- Keep warm, shared (pooled) connections to the mainframe connection layer.
- Make one round trip per balance question, not several.

**Company-wide actions:**

- **Standard:** a company rule for tests. Any platform comparison shown to the board must use the same start and end, the same percentiles, a stated data location and a stated stage of the design.
- **Approval:** the architecture review board approves test methods before results go to the top executives.
- **Funding:** fund the balance read copy as the first strangler step (replacing the old system piece by piece). Measure success by balance p99 at the channel, mainframe CPU saved and the percentage of questions answered from the cloud copy.

**3. Key trade-offs**

| Option | Delay | Cost and risk |
|---|---|---|
| Cloud calls the mainframe | Worst: adds hops to the mainframe path | Easy to start. Twice as many things to depend on |
| Read copy in Azure via CDC (change data capture) | A few ms in the cloud | The copy is a little late. Balances must be checked against the mainframe |
| Keep balance questions on the mainframe | Best inside CICS | Cost of mainframe capacity. Limits for channels |

**Where this stops working:** the balance may need to include a payment made milliseconds ago (for example, when approving a payment). Then a copy that is behind is wrong. Those reads stay on the official system, or you show "available balance as of" with the delay stated.

**Edge cases and exceptions:**

- **Copy delay on salary day.** The copy can be seconds or minutes behind at peak. Show the "as of" time and alert on the delay.
- **Measuring CICS at a quiet time.** CICS also gets slower under peak load. Compare both paths at the same peak, not on a quiet afternoon.

#### Follow-up question and quick answer

> **Follow-up:** A board member asks for one number. What is it?
>
> **Quick answer:** The p99 that the customer sees for a balance check at peak, on each path, compared with the agreed budget. Show cost per million checks next to it. If both meet the budget, the decision is about cost and speed of change, not 2 ms against 60.

> 🔗 **Go deeper:** [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe) · [Q199. Balance check crosses six teams and mainframe](#perf-m04/h-q199-balance-check-crosses-six-teams-and-mainframe) · [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips)

### Q451. Running checkout at the edge to save 80 ms

> **Scenario.** A retail group's innovation team suggests moving checkout logic to edge compute in 100 CDN locations. It claims this will save 80 ms of round trip for every shopper. But checkout must hold stock and authorise payment. The stock store and ledger it needs are in one region. Before the steering group approves the money, which assumption should you question? How would you estimate the real effect on delay? Which parts of shopping would really gain from the edge?

> **The idea:** Running code close to the user doesn't move the data. If the data stays far away, the trip remains.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the idea is to run checkout code in 100 places close to shoppers, so each click is faster. But checkout cannot finish without talking to the stock and payment systems, which are in one region. Moving the code closer to the shopper moves it further from the data. So checkout could get slower, not faster.

**The everyday analogy:** a supermarket moves its tills to the car park entrance to save shoppers a walk. But every item still has to be checked with the store room at the back of the shop. So the till worker now runs back and forth across the car park for each one.

Where the analogy fails: a smart till worker could carry the whole basket in one trip, and well-designed edge code can do the same. But then it saves almost nothing compared with doing the work in the shop.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think the 80 ms is paid once per checkout, and running code at the edge (sites near users) removes it. The round trip that matters is the one to the **data**. The data stays in one region.

Today, a shopper far from the region pays one long trip to the origin (the main servers). Then the checkout service calls stock (inventory) and the ledger **inside the region**, where each call takes about 1 to 3 ms (illustrative).

Model one checkout that needs four data calls one after another (reserve stock, recalculate price, approve payment, confirm order). The shopper is 80 ms round trip from the region and 10 ms from the nearest edge site (illustrative):

| | Shopper to code | Code to data, 4 calls in a row | Total |
|---|---|---|---|
| Checkout in region | 80 ms | 4 x 2 ms = 8 ms | about 88 ms |
| Checkout at edge | 10 ms | 4 x 75 ms = 300 ms | about 310 ms |

The edge version is **3.5 times slower**, because each data call now crosses the long-distance network. Say the edge code put everything into one call to the region. The total would be about 10 + 75 + 8 = 93 ms. That is no better than today, with 100 more sites to run.

The plan misses two more things:

- **Connection set-up already happens at the edge.** A CDN or Azure Front Door already ends the TCP and TLS connection near the shopper. Front Door uses DNS to send each user to a nearby edge site. It keeps warm connections to the origin. So you already have these savings.
- **Not every shopper pays 80 ms.** Only shoppers far from the region do. Shoppers in the region's own country may be 10 to 20 ms away.

**How to estimate the real effect:**

1. From real user monitoring, get the spread of shopper round trip times to the origin, by country. Do not use a single number.
2. From traces, count the data calls from the origin made **one after another**, for each checkout and page.
3. Model each step at the edge and in the region, as above, weighted by traffic. Check the model with a small A/B test (compare two versions) on a page that is not checkout.

**2. Production architectural fix**

**Advise the steering group:** pay for the edge for what it is good at, and spend the checkout money on the checkout path.

1. **Parts of the journey that really gain from the edge:**
   - Fixed files, images and scripts (if cached, there is no trip to the origin at all).
   - Product and category pages for visitors who are not signed in, cached for a short time and cleared when they change.
   - Personal touches that need only data already in the request (country, currency, A/B test group, a signed-in flag from a signed cookie).
   - Blocking bots, WAF (web application firewall), rate limiting, redirects and header changes.
2. **What to do for checkout instead:**
   - Make fewer data calls one after another. Reserve and recalculate the price in one call. Run fraud scoring at the same time as stock reservation.
   - Connect to the checkout API early and warm it from the basket page. Then the shopper's first checkout request does not wait for connection set-up.
   - For far-away markets with real volume, think about a second region with its own stock share and payment routing. That is a data design decision with a business case, not an edge deployment.
3. **Guardrail:** a placement rule. Code runs at the edge only if it needs no data from the region, or needs at most one call to it, for each user request.

**Company-wide actions:**

- The steering group approves the edge budget against estimated savings for each step of the journey, using real user data.
- Measure success by checkout p75 and p99 by country, and conversion rate (share of visitors who buy) by market. Also measure the share of traffic kept off the origin.
- The platform team owns the edge runtime. Product teams use it through a reviewed pattern.

**3. Key trade-offs**

| Option | Effect on delay | Cost and risk |
|---|---|---|
| Checkout at the edge | Worse, with data calls one after another | 100 sites to deploy, secure and monitor |
| Edge for fixed files, cache, bots | Large gain for pages and files | Cache clearing must be done carefully |
| Fewer checkout calls in a row | Tens of ms saved for every shopper | Code change in checkout |
| Second region with its own stock | Removes the long distance for that market | Splitting stock and more complex data |

**Where this stops working:** the business may share out stock to regions in advance, and have a regional processor approve payments. Then checkout's data is local to each region. In that case, running checkout in several regions, and later closer to the edge, does reduce delay.

**Edge cases and exceptions:**

- **Secrets in 100 places.** Payment calls need passwords or keys. Putting them in 100 edge sites gives attackers more targets and widens the compliance work. Keep anything that touches card data or payment keys inside the region.
- **Edge cache showing old prices.** Cached product pages must show prices that checkout will accept. If not, the shopper sees a different total. Recalculate the price at checkout and show any change clearly.

#### Follow-up question and quick answer

> **Follow-up:** The innovation team says edge databases exist now, so put stock at the edge too. What do you answer?
>
> **Quick answer:** Stock is one shared counter that many shoppers reduce at once. Spreading it to 100 sites means one of two things. Either every reservation must be agreed across sites, which costs the same long trips. Or each site gets its own share, and some places wrongly say "out of stock". Test this choice on a real product launch before you believe it.

> 🔗 **Go deeper:** [Q108. Personalised product pages defeat the edge at 60x](#perf-m03/h-q108-personalised-product-pages-defeat-the-edge-at-60x) · [Q54. Eleven synchronous calls inside one checkout](#perf-m02/h-q54-eleven-synchronous-calls-inside-one-checkout) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q452. Rewriting the feed in a faster language

> **Scenario.** A social media group's CTO suggests rewriting its feed platform in a systems language, quoting tests that show ten times faster compute-heavy code. Profiling shows a feed request spends 85% of its time waiting on network calls, caches and storage, and 15% running its own code. The rewrite would take 30 engineers two years. Using Amdahl's law, what is the best end-to-end gain, and where would you put the same effort instead?

> **The idea:** Faster code only shortens the time spent running code. Waiting for other systems stays the same.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the plan is to spend two years rewriting the feed in a faster programming language. But the feed spends most of its time waiting for other systems, not calculating. Making the calculating part ten times faster only removes a small slice from each request. The same people could gain far more by reducing the waiting.

**The everyday analogy:** a one-hour trip to work is 51 minutes of trains, platforms and traffic, and 9 minutes of walking. Running shoes that make the walk ten times faster save about 8 minutes. Catching an earlier train, or avoiding one change of train, saves far more.

Where the analogy fails: in software, faster code also needs fewer servers. So the running shoes can save money, even when they hardly change the trip time.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you apply a speed test for calculation to a request that is mostly waiting.

**Amdahl's law:** say a fraction `p` of the time is made `s` times faster. Then the new time is `(1 − p) + p ÷ s` of the old time.

- With `p` = 0.15 and `s` = 10: 0.85 + 0.015 = **0.865**. The request takes 86.5% of its old time. That is a gain of **1.16 times**, or 13.5% less delay.
- Even a language that is infinitely fast gives 0.85. The most you can gain is **1.18 times**.

On a feed request of 200 ms (illustrative), the rewrite saves 27 ms. That is sixty engineer-years for 27 ms.

**But check the profile (the measurement of where time goes) before you trust it.** "Waiting" can hide CPU problems:

- Garbage collection pauses, and a lack of free threads, look like waiting in some profilers.
- Turning large data into messages (serialisation) is your code using CPU, even next to a network call.
- Queuing for a full CPU looks like delay, not calculation.

Check with profiles of time on the CPU and off the CPU, and with distributed traces at peak, not at a quiet hour.

**Where the 85% usually goes** in a feed:

- Calls made one after another that could run in parallel.
- Cache misses that go to storage.
- Calls to many sources, where the slowest one sets the speed.
- Fetching too much data, which ranking then throws away.

**2. Production architectural fix**

Spend the same effort on the waiting, starting with the biggest expected gain:

1. **Run the main path in parallel.**
   - Draw the path from traces.
   - Say the request fetches the list of friends, then candidate posts, then features, then adverts, in order. If two of these do not depend on each other, run them together. This can cut the waiting a lot.
   - Example: if parallel work removes half the waiting, the request takes 0.425 + 0.15 = **0.575** of its old time. That is a 1.7 times gain, far more than the rewrite.
2. **Get more cache hits and prepare results in advance.** Build most users' feeds in advance when posts are written (fan-out on write). Build them at read time only for accounts with very many followers. Cache candidate lists and features for a short time.
3. **Control the slowest of many calls.** With 20 candidate calls in parallel, the request waits for the slowest. For the slowest sources, use hedged requests (send a second copy and use the first answer). Use timeouts that return partial results, and a time budget for each source.
4. **Fetch less.** Ask storage only for the fields that ranking needs. Fetch candidate lists in pages.
5. **Rewrite only the busy calculation part, if the profile supports it.** Ranking may be most of the 15% and most of the servers' CPU. Then rewrite only that part, with the same interface. That needs a few engineers for a few quarters (illustrative), not 30 for two years.

**Company-wide actions:**

- **Spending rule:** a large rewrite needs a business case based on profiles, showing the gain in delay or cost from start to end. The architecture board reviews it. The CTO decides, using the board's advice.
- **Two separate business cases:** delay (the 13.5% maximum above) and cost. If the 15% calculation is most of the feed servers' CPU bill, a faster core part can remove servers. Show this as cost per million feed requests.
- **Success measures:** feed p99 at peak, time until the first post shows on the phone, cost per million requests, and engineering time to deliver each step.

**3. Key trade-offs**

| Option | Gain from start to end | Cost and risk |
|---|---|---|
| Full rewrite | At most 1.18 times | 60 engineer-years. No new features for two years. New bugs |
| Run in parallel and cache | Often 1.5 to 2 times (illustrative) | Timing bugs. Keeping caches up to date |
| Hedged calls and time budgets | Large gain at p99 | Extra load from second copies |
| Rewrite only the ranking core | Small delay gain, possibly large cost saving | Two languages in one service |

**Where this stops working:** profiling at peak may show that the feed really is limited by CPU. An example is a heavy ranking model run for every candidate, taking 60% of the time. Then the Amdahl sum changes.

At `p` = 0.6, a tenfold faster core gives 0.4 + 0.06 = 0.46, more than twice as fast. Then a targeted rewrite, or a different model-serving system, is the right investment.

**Edge cases and exceptions:**

- **Slowest requests against the average.** The slow requests may use the most CPU (users who follow very many accounts). Then using Amdahl on the average time can make their gain look too small. Do the sum on the profile of the p99 request itself.
- **The rewrite stops the product.** Two years with no new features has its own cost. Include it in the business case.
- **Running in parallel adds load.** It sends the same work to the databases behind faster, and raises their peak. Check they have spare room before you release.

#### Follow-up question and quick answer

> **Follow-up:** The CTO says the new language also uses half as much memory, so the cloud bill falls. Does that change your answer?
>
> **Quick answer:** It changes the cost case, not the delay case. Put a number on it. If memory decides the server size, halving it may cut the cost of the feed servers by a known share. Compare that saving with sixty engineer-years, and with rewriting only the part that uses a lot of memory.

> 🔗 **Go deeper:** [Deep dive 1: fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) · [Fan-out amplification](#sd-case-news-feed/h-fan-out-amplification)

### Q453. Triple headroom everywhere after a peak-day outage

> **Scenario.** A large group had a two-hour outage on a peak day. Its board then ordered three times forecast peak capacity for every most important service in banking, retail and media. This adds a large share to the cloud bill. The review found that the outage began with a retry storm (too many retries). It hit one shared configuration service that already had too much capacity. What hidden assumption is the board making? How would you redirect the money to things that would have stopped the outage?

> **The idea:** More capacity can't stop a loop where retries create more load. Find the cause of the outage first.

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** after a bad outage, the board ordered every important system to keep three times more capacity than it ever expects to need. But too little capacity did not cause the outage. A shared settings service was flooded by its own callers trying again and again, and it already had spare capacity. Making everything three times bigger costs a fortune and would not have stopped it.

**The everyday analogy:** after a crowd crush at a temple gate during a festival, the trust makes every gate in the town three times wider. But the crush started because people who were turned away at one gate all pushed back at the same moment. A queue manager and timed entry would have stopped it. Wider gates only let a bigger crowd push.

Where the analogy fails: in software, your own systems make the rush. So you can fix their behaviour in code, not only manage the crowd.

#### Architectural answer

**1. Root cause / core challenge**

**The trap:** you think outages mean too little capacity, and that more capacity gives more reliability in the same proportion. A retry storm is a **feedback loop**: load causes failures, failures cause retries, and retries cause more load. No fixed multiple of capacity can stay ahead of it.

The maths shows why:

- Say each of three layers (client, gateway, service) retries a failed call three times. In the worst case, one user request becomes 4 × 4 × 4 = **64 calls** to the configuration (settings) service.
- Three times spare capacity handles 3 times the load. The storm can make up to 64 times. The config service *already* had more capacity than it needed, and it still fell over.
- Worse, many services probably fetched settings on every request or at start-up. So when it slowed, every caller got slower, their own callers timed out and retried, and the failure spread across business units.

**The cost side:** three times the capacity for every tier-one (most important) service roughly triples their compute bill (or more, if the peak forecast already had spare room). That is a permanent cost for a fix aimed at the wrong cause.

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

**Spend the money instead on four controls that break the loop:**

1. **Rules for retries (the standard).**
   - Retry at **one layer only**, usually the one closest to the caller.
   - Wait longer after each try, with some random variation (exponential backoff with jitter), and limit the number of tries.
   - A **retry budget**: retries may add at most about 10% to normal traffic (illustrative). The shared client library enforces this.
2. **Make settings not essential while the app runs.**
   - For example, the App Configuration provider for .NET keeps values and refreshes them at intervals, 30 seconds by default according to Learn.
   - If a refresh fails, the app keeps using the settings it already has.
   - Require every service to cache settings, keep the last good copy, start with built-in default values, and never call the settings service while handling a request.
3. **Protect shared services.** Make the settings service reject extra load (load shedding): a limit for each caller, a `429` reply with `Retry-After`, and priority for critical callers. Circuit breakers (which stop calls to a failing service for a while) in callers stop them from hitting it again and again.
4. **Prove it by causing faults on purpose (chaos testing).** Every three months, hold practice days that add delay and errors to shared services (with Chaos Studio or similar). Measure the **retry amplification ratio** (calls to the shared service divided by user requests) and how far the failure spreads.

**Choose spare capacity sensibly; do not remove it.** Set each service's capacity from a model. Use forecast peak, plus room for losing one zone, plus a margin (illustrative: 25 to 40%). Add autoscaling for bursts.

**Company-wide actions:**

- **Who decides:** the board's risk committee decides how much risk is acceptable. The group CTO owns the reliability rule and asks the board to replace "3 times capacity" with "these controls, with this evidence".
- **Funding:** pay for the controls with a small part of the tripling budget (illustrative: 10 to 20% of it, spread over a year). Record the rest as cost avoided.
- **Rollout:** shared settings and sign-in services first, because everything depends on them. Then tier-one services in each unit, then the rest.
- **Success:**
  - Every tier-one service passes a practice day where something it depends on fails.
  - Retry amplification is under 1.1 at the 99th percentile.
  - No failure of a shared service spreads beyond one unit.

**3. Key trade-offs**

| Option | Stops this outage? | Cost |
|---|---|---|
| Triple spare capacity everywhere | No: 3 times is less than 64 times | Large and permanent |
| Retry budgets and retry at one layer | Yes | Library change. Some requests fail quickly |
| Cached settings, last good copy | Yes, for this shared service | A change may take one refresh period to apply |
| Load shedding on shared services | Limits how far a failure spreads | Some callers get `429` errors under stress |
| Practice days | Finds the next weakness | Engineering time every three months |

**Where this stops working:** the next outage may be a real rush far above the forecast, such as a viral campaign at 20 times normal. Retry rules do not add capacity. That is when autoscaling limits, quota approved in advance and warming up before known events are worth paying for. Permanent triple spare capacity is not.

**Edge cases and exceptions:**

- **Retries hidden inside code libraries.** Many cloud SDKs (client libraries) retry by default, without you seeing it. The rule must count these as a layer, or the budget is not real.
- **Setting changes that must apply now.** An emergency off switch cannot wait for a 30-second refresh. For those few flags, use a push signal or a special key that is checked often.
- **Cold starts during recovery.** When thousands of pods restart at once, they all fetch settings at the same moment. This is a retry storm with another name. Add random start delays, and use a local cache where you can.

#### Follow-up question and quick answer

> **Follow-up:** A board member asks, "If 3 times is wrong, what number makes us safe?" How do you answer?
>
> **Quick answer:** There is no such number, because the danger is retries multiplying the load, not the size of the system. Offer evidence instead: for each tier-one service, its measured retry amplification, its practice-day result and its capacity model. Reliability is behaviour that you test, not a number of times more capacity that you buy.

> 🔗 **Go deeper:** [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Retry with exponential backoff and jitter](#services-interview-junior/h-q8-what-is-retry-with-exponential-backoff-and-jitter-when-should-you-not-retry)

> **Mini-challenge:** *(Enterprise Architect)* A social media company's feed takes 300 ms for distant users (illustrative):
> - a 60 ms round trip to the region,
> - three storage calls of 50 ms each, made one after another although they do not depend on each other,
> - 60 ms of ranking CPU,
> - and 30 ms of other work.
>
> The board will pay for one of two plans. One rewrites ranking in a systems language, five times faster. The other builds the feed at 100 edge sites, 10 ms from users and 50 ms from the region. Which would you support?

<details><summary>Answer</summary>

Neither one first. The surprise: each plan assumes the time is where its tool works, but half the request is waiting for calls made one after another.

The rewrite, by Amdahl's law:

- Ranking falls from 60 to 12 ms, giving 252 ms.
- That is a 16% gain for years of work ([Q452](#perf-m09/h-q452-rewriting-the-feed-in-a-faster-language)).

The edge:

- The user's trip falls from 60 to 10 ms.
- But every storage call now crosses the 50 ms gap.
- 10 + 3 × (50 + 50) + 60 + 30 = 400 ms, a third slower ([Q451](#perf-m09/h-q451-running-checkout-at-the-edge-to-save-80-ms)).
- Putting the three calls into one call to the region only gets back to 10 + 50 + 150 + 90 = 300 ms.

The option nobody offered:

- The three calls are independent, so run them in parallel.
- 150 ms becomes 50 ms.
- The feed takes 60 + 50 + 60 + 30 = 200 ms. That is a third faster, for one or two sprints of work.

Pay for that, measure again, and require a trace of the critical path (the chain of steps that sets the total time) for every plan to reduce delay.

</details>

## Check your understanding

1. **Sixty-four workers insert into an Azure SQL table clustered on an identity column that always goes up. The job slows down while CPU is at 45%. What fills up first?**

<details><summary>Answer</summary>

The last page of the B-tree.

- Every new row goes to that one 8 KB page.
- Each insert takes an exclusive page latch (`PAGELATCH_EX`) on it. So extra workers add more competition, not capacity.
- Prove it: many sessions wait on the same `wait_resource`. A test with different worker counts shows throughput going up to a peak, then falling.
- Try `OPTIMIZE_FOR_SEQUENTIAL_KEY`, bulk batches or a key that spreads rows, before you buy a bigger tier ([Q407](#perf-m09/h-q407-sixty-four-reconciliation-workers-finish-later-than-sixteen)).

</details>

2. **A retailer grows the product cache inside its process to 6 GB per pod. The median falls, but p99.9 rises to 900 ms. What fills up first?**

<details><summary>Answer</summary>

The garbage collector has too much to do.

- The cache is tens of millions of live objects in generation 2.
- Full collections that stop the app and compact memory must check them all. They freeze every running request at once.
- .NET's default heap hard limit is 75% of the container's memory. The cache also pushes memory load towards the point where the GC works much harder.
- Fix: shrink the in-process cache to the hot set, store entries as byte arrays with no references, and keep Redis as the second level ([Q418](#perf-m09/h-q418-in-process-product-cache-inflates-gc-pauses)).

</details>

3. **A group chat's member list is one document that gets 5,000 joins a minute. What happens if you remove the ETag check?**

<details><summary>Answer</summary>

The conflicts disappear from the logs, and so do members.

- Two joins that read the same version each add their own member. The second replace silently overwrites the first.
- With about 60% of writes overlapping, most joins at peak would be lost with no error.
- Lost "leave" or "ban" changes let removed members back in. That is a privacy problem.
- Change the design instead: one item for each membership, partitioned by chat. Then a join is an insert that never conflicts ([Q443](#perf-m09/h-q443-dropping-etag-checks-to-cure-chat-membership-conflicts)).

</details>

4. **What happens if producers publish order events to a 32-partition event hub without a partition key?**

<details><summary>Answer</summary>

Events are sent to partitions in turns (round robin).

- So an order and its cancellation can go to different partitions, read by consumers with different delays.
- The cancellation can then be processed first, and refunds get stuck. Order only exists inside one partition.
- Use `orderId` as the key. One order's events stay together and in order. Millions of orders still spread over all 32 partitions, so you keep the throughput ([Q446](#perf-m09/h-q446-thirty-two-partitions-deliver-cancellations-before-orders)).

</details>

5. **A company requires Native AOT for every .NET service. There is a long-running feed service and a function that scales to zero. Which build would you choose for each, and why?**

<details><summary>Answer</summary>

JIT for the feed service, and AOT for the function.

- Native AOT gives up dynamic PGO, which Learn's .NET 8 notes say is worth about 15% on average. So a service that runs all day pays with extra nodes, for a start-up it rarely does.
- A function that starts thousands of times a day gains the start-up saving every time.
- Give long-running services ReadyToRun with tiered PGO. For bursty ones, decide by testing both builds ([Q422](#perf-m09/h-q422-native-aot-mandate-cuts-start-time-and-steady-state-throughput)).

</details>

6. **Like counts go backwards between refreshes on a counter that is sharded and replicated. Would you pay for strong consistency or accept monotonic reads, and why?**

<details><summary>Answer</summary>

Monotonic reads.

- The drop happens because reads one after another hit replicas with different delays. So users need "never older than what I have already seen", not perfect freshness.
- A version token, such as Cosmos DB's session token, gives this at the cost of a session read. Strong reads cost twice the RUs and cannot be used with multiple write regions.
- A count that changes 20,000 times a second is already old when it arrives anyway.
- Also hold the number in the app, and show rounded counts for popular posts ([Q441](#perf-m09/h-q441-like-counts-go-backwards-between-refreshes)).

</details>

7. **A mobile journey makes 25 independent API calls. Each is under 500 ms 99.9% of the time. What share of journeys has at least one slow call? What figure for each call would give 99.9% of journeys?**

<details><summary>Answer</summary>

- P(no slow call) = 0.999^25.
- ln(0.999) ≈ −0.0010005. Times 25 is about −0.025, and e^−0.025 ≈ 0.9753.
- So about 2.5% of journeys, 1 in 40, have a slow call. That is 25 times the rate for one call.
- For 99.9% of journeys, each call needs 0.999^(1/25), about 99.996%.
- That is not realistic. So make the journey shorter or run calls in parallel instead ([Q428](#perf-m09/h-q428-fast-api-calls-but-four-percent-slow-journeys)).

</details>

8. **A card payment company handles 4,000 payment approvals a second. Each holds a database connection for 10 ms of work plus the wait for a fraud score. That wait rises from 15 to 40 ms after a move to cheaper VMs. The pool holds 150 connections. What happens?**

<details><summary>Answer</summary>

Little's law: connections in use = rate × hold time.

- Before: 4,000 × 0.025 s = 100, two thirds of the pool.
- After: 4,000 × 0.050 s = 200, more than the 150 available.
- So approvals queue for connections, and delay rises towards timeouts.
- The database does no more useful work, but twice as many are in progress and row locks are held twice as long. The cheaper VMs are paid for with database capacity ([Q432](#perf-m09/h-q432-cheaper-fraud-nodes-double-database-spend)).

</details>

> **Module 9 is complete.** The answers continue in [Module 10 answers](#perf-m10).

## Summary

- More threads, copies or regions can make things slower when something is shared.
- Check what a fast or cheap option costs elsewhere in the system.
- Ask what a number leaves out, such as failures, leavers or rare requests.
- Correctness under load needs one owner of order and safe repeats.
- Question the assumption before you buy capacity or rewrite code.

## Next steps

- [Module 10 · Real-life war rooms](#perf-m10)
- [Module 8 · Real-time, multi-tenant and security paths](#perf-m08)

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
