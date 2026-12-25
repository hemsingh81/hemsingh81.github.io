---
title: Module 4 answers · Observability, resilience and performance governance (Q157–Q208)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architecture answers to the Module 4 performance engineering questions, for Solution Architect and Enterprise Architect level. They cover capacity planning, large load tests, chaos testing and failover speed, company-wide baselines and SLOs, finding slow responses across services, and managing speed under regulation. Each answer gives the root cause, the production fix, the trade-offs, where the fix stops working, and a hard follow-up question.
---

This page answers 52 questions about planning capacity, testing, failure and performance rules. You'll see how to predict load, prove a system can take it, and keep it fast over time. It helps because many outages come from a limit nobody measured.

## Learning objectives

After reading this page, you'll be able to:

- Build a capacity model that finds which layer runs out first.
- Design load tests and failure tests that show how production really behaves.
- Set speed targets and time budgets that teams can own.
- Trace slow requests across many services and name the slow step.
- Set rules that balance speed, cost and legal duties.

## In short

This page has the full answers to Module 4 of the performance engineering interview bank. The questions cover these topics:

- Capacity modelling (working out how much of each resource you need).
- Load testing at enterprise scale (large tests across many teams).
- Chaos engineering (breaking things on purpose to test them) and speed during failover (switching to a backup).
- Company-wide baselines and SLOs (service level objectives, the agreed targets for a service).
- Finding the cause of tail latency (the slowest few responses) across many services.
- Managing performance when regulations apply.

The examples come from banking, e-commerce and social networks.

**All 52 answers are here: Q157–Q208.** 26 are written for Solution Architect level and 26 for Enterprise Architect level. Each answer says which. The previous module is [Module 3 answers](#perf-m03). The next module is [Module 5 answers](#perf-m05). The titles are also listed in the [master index](#perf-index/h-module-4-observability-resilience-and-performance-governance-q157-q208).

In December 2026, product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn and other official documents. The pages used are listed under Sources.

- Where a question assumes something the documents do not confirm, the answer says so.
- Anything that could not be confirmed is marked "check the current docs".
- Snippets marked "shape only" show the idea. They are not tested scripts.
- Timings, volumes and ratios that are not in a question are illustrative.
- No prices are given, except the numbers in the questions themselves.
- All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem without technical words. Then an everyday situation that works the same way, and where that comparison fails. |
| **1. Root cause / core challenge** | The resource that fills up first and the hidden limit or dependency. Also how to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the safety check. Enterprise Architect answers also add the standard, funding model or rules that make it last across teams. |
| **3. Key trade-offs** | What the fix costs. It ends with where the fix stops working. |
| **Edge cases and exceptions** | Unusual inputs, timing problems and platform exceptions that change the answer, and what to do about each. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example**. It puts the question's numbers into the calculation. Each section ends with a **mini-challenge** (a small exercise). The page ends with an eight-question quiz.

> **Interview tip:** Say your answer aloud before you read.
>
> - Spend 30 seconds naming the resource that fills up first, and give a number for it.
> - Spend two minutes on the fix, in order.
> - Spend 30 seconds on trade-offs.
>
> Interviewers notice when you suggest a bigger SKU (size or tier) before you name the real limit.

## Capacity modelling and peak planning (Q157–Q165)

### Q157. Designer drop exhausts SQL log throughput first

> **Scenario.** A fashion marketplace plans a 20-minute designer sale expected to bring 60 times normal traffic: 2.4 million visitors in the first five minutes. The normal checkout peak is 300 orders a second. Last year's plan made every layer bigger by the same amount. But Azure SQL ran out of log write throughput while the web layer sat at 30% CPU. How do you build a capacity model for each layer from the shopping steps (funnel), and which resource do you size first?

> **The idea:** Each layer has its own limit and its own cost per action. Making all layers bigger by the same amount can miss the one that runs out first.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** for 20 minutes the shop expects a very large crowd. One part cannot grow to match: how fast the database can write down every change. Last year the team made everything bigger by the same amount. They paid for unused servers and still got stuck on that one part, during the most profitable minutes of the year.

**The everyday analogy:** a restaurant kitchen on a busy Friday has twenty waiters and one tandoor (clay oven).

- With sixty times the waiters, you can seat more guests.
- But naan bread still comes from one oven, at one speed.
- A good manager counts who orders naan and seats people only as fast as the oven can cook.

Where the analogy fails: a kitchen can buy a second oven by tomorrow. The log limit is fixed for each database, so "a second oven" means a second database.

#### Architectural answer

**1. Root cause / core challenge**

Using the same multiple everywhere assumes that demand on every tier grows with visitors. It does not. Each stage of the shopping funnel (the steps from visit to order) has its own conversion rate and its own cost per action. Each tier also has a different kind of limit.

- **Limits that stretch.** The web tier can add servers in minutes. Most product views come from the cache. This tier was too big.
- **Fixed limits.** Azure SQL limits how fast each database can write its transaction log (the record of every change). Learn's resource-limit tables give these maximums:
  - General Purpose: **50 MiB/s**.
  - Business Critical standard-series: **96 MiB/s from 8 vCores upwards**.
  - Hyperscale: **100 MiB/s** (standard-series) or **150 MiB/s** (premium-series).

Above those sizes, more vCores give more CPU but no more log speed. So last year's "scale SQL by N" bought CPU that nobody needed.

The drop is a write problem. Carts, sessions, reservations, orders and outbox rows (messages saved to be sent later) all become log bytes on one primary database.

**How to prove it:**

- In `sys.dm_db_resource_stats`, `avg_log_write_percent` stays near 100 while `avg_cpu_percent` is moderate.
- `LOG_RATE_GOVERNOR` waits are the largest entry in `sys.dm_os_wait_stats`, while web-tier CPU stays at 30%.

**Worked example:** the table below assumes 20 KB of log per order (illustrative).

- At the normal 300 orders a second, orders write 6 MB/s.
- "60 times everything" gives 360 MB/s. No tier can do that.
- The funnel shows orders grow only 5 times, to 30 MB/s.
- The real danger is 46 MB/s of session and cart writes. The simple model never counted them. They are also the part you can move.

**2. Production architectural fix**

1. **Build the funnel model.** For each stage, multiply arrivals by the conversion rate. Then multiply by the cost of each action: CPU milliseconds, log bytes, cache operations and payment calls. Illustrative first five minutes:

| Stage | Rate | Log per action | Log MB/s |
|---|---|---|---|
| Arrivals | 2.4M ÷ 300 s = 8,000/s | session write 4 KB | 32 |
| Add to cart (30%) | 2,400/s | 6 KB | 14 |
| Reserve stock (10%) | 800/s | 4 KB plus retries | 4 |
| Orders (stock-limited) | 1,500/s | 20 KB | 30 |

   The total is about 80 MB/s before retries. The limit is 96 MiB/s. Visitors grow 60 times, but orders grow only 5 times, because stock limits them. Using one multiple gets both wrong.

2. **Measure log bytes per action. Do not guess.** In the performance test environment, run one type of action at a known rate. Take the increase in `num_of_bytes_written` on the log file. Divide it by the number of actions:

```sql
-- shape only - check the current docs
SELECT num_of_bytes_written, sample_ms
FROM sys.dm_io_virtual_file_stats(DB_ID(), 2);
-- run before and after a fixed-rate test of one action
-- log bytes per action = delta bytes / actions completed
```

3. **Size the fixed, shared, slow-to-change resource first.** Rank the tiers with three questions:
   - Is the limit fixed?
   - How long does it take to raise it?
   - How many user journeys share it?

   The SQL log is worst on all three. Next come the busy inventory rows and the payment provider's rate limit. The web tier comes last.
4. **Remove non-order writes from the log.** Move sessions and carts to Azure Cache for Redis. In the example, that removes about 46 of the 80 MB/s. Create reservation tokens for the drop stock in advance. SQL holds the official record only when the order is committed.
5. **Let people in only as fast as the log can handle.** Put a virtual waiting room (an online queue) in front of checkout. Admission rate = 70% of the log limit ÷ log bytes for each shopper let in. Shoppers wait at the edge, where waiting is cheap. They do not wait in SQL, where one wait blocks everyone.
6. **Raise the limit only where needed.** Put the drop's orders in a separate database. That doubles the total log capacity. Or move to Hyperscale premium-series for 150 MiB/s (check which regions offer it). Do the scaling days before, because changing the service size ends with a short reconnect.
7. **Prove it.** Run a load test with open arrivals (new users keep arriving even when the system is slow), following the funnel. To pass, `avg_log_write_percent` must be 70% or lower at the forecast peak. Checkout must also meet its p99 SLO (99% of requests faster than the target).

```mermaid
flowchart LR
    V["8,000 visitors/s"] --> W["Web tier and CDN<br/>elastic, size last"]
    V --> S["Sessions and carts"]
    S --> R["Azure Cache for Redis"]
    V --> Q["Waiting room<br/>admits at log budget"]
    Q --> O["Orders 1,500/s"]
    O --> D["Azure SQL Database<br/>fixed log ceiling, size first"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Redis for carts and sessions | Frees most of the log | A cart can be lost if the cache fails. You need replication and TTLs (expiry times). |
| Waiting room | Turns overload into a fair queue | Users see a wait. You need protection against bots. |
| Separate drop database | Doubles the log capacity | Reports and matching must work across databases. |
| Hyperscale premium-series | 150 MiB/s | Only 1.56 times 96. There is still one writer. |

**Where this stops working:** you may reduce log bytes as far as possible and still exceed one primary's limit at your admission rate. Then you must shard (split) orders by key across several databases. A waiting room moves the queue but adds no capacity.

**Edge cases and exceptions:**

- **A late index.** Every nonclustered index adds log writes on each insert. Stop schema changes before the drop, then measure bytes per action again.
- **Rolled-back work still writes log.** An order transaction that times out and retries writes the log twice, plus the rollback. Use an idempotency key (a unique ID so a repeat is recognised), so the retry finds the existing row.
- **Fallback when the cache fails.** If sessions go back to SQL when Redis fails over, 32 MB/s of extra writes hit the log during the drop. Remove that fallback. Let users browse without signing in instead.

#### Follow-up question and quick answer

> **Follow-up:** The business says a waiting room loses sales. Why not just buy the biggest SQL tier?
>
> **Quick answer:** The biggest tier raises the log limit by about half, not 60 times. So a queue still forms, inside the database, where it blocks every shopper. A waiting room that admits people at the measured rate sells the same stock faster, with fewer failed payments.

> 🔗 **Go deeper:** [Q561. Log rate ceiling throttles a call-record loader](#sa-m12/h-q561-log-rate-ceiling-throttles-a-call-record-loader) · [Admission and inventory](#sd-case-flash-sale/h-admission-and-inventory)

### Q158. Lock waits exhaust authorisation connection pools

> **Scenario.** A card company's authorisation service runs 9,000 TPS, and each transaction holds a PostgreSQL connection for about 40 ms. On Black Friday, lock waits on a few large shops' rows pushed hold time to 400 ms at 11,000 TPS. The 120 pods, each with a 30-connection pool, ran out of connections. Use Little's Law (in-progress work = arrival rate x time each takes) to show why. Then size concurrency, pools and the server's connection limit for a 15,000 TPS peak. What do you change besides the pool size?

> **The idea:** Connections in use equal requests per second multiplied by the time each one holds a connection. A longer hold time can empty the pool.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every payment to a large shop must take a turn at one shared record for that shop. On Black Friday each turn took ten times longer. Payments piled up while holding database connections. Cardholders were declined, although the servers were mostly idle.

**The everyday analogy:** in a wholesale market, every sale to one big caterer goes into that caterer's single account book. Only one clerk can hold the book at a time.

- More clerks only crowd the desk.
- Instead, split the account into sixteen books and add them up at the end of the day.
- Now sixteen clerks can write at the same time.

Where the analogy fails: the market adds up its books tonight. A credit-limit check needs the total now. That is why split counters can go slightly over the limit for a moment.

#### Architectural answer

**1. Root cause / core challenge**

Little's Law says: connections in use = throughput (requests per second) × hold time (how long each one holds a connection).

- **Normal day:** 9,000 × 0.040 s = **360** busy connections. The pools hold 120 × 30 = **3,600**. That is 10% use.
- **Black Friday:** 11,000 × 0.400 s = **4,400** connections needed, but only 3,600 exist. The pools were short by 800. Requests then waited for a connection, and after that waited for the lock.

Throughput rose 22%. Hold time rose 10 times. Waiting for locks multiplied the number of connections needed. More connections would have made it worse. Each extra backend (server process for one connection) queuing on the same row uses memory and lock-manager work. The row still allows only one writer at a time.

The busy rows are the real limit. Suppose each update holds the merchant row lock for 2 ms (illustrative). Then one row allows at most 500 updates a second. A large merchant with 600 authorisations a second builds a queue that never ends, whatever the pool size.

**How to prove it:**

- `pg_stat_activity` shows many sessions with `wait_event_type = 'Lock'` on the same relation (table).
- Join `pg_locks` to `pg_stat_activity`. The chain of blocked sessions ends at a few merchant keys.
- From the authorisation log, take TPS (transactions per second) for each merchant. Compare it with 1 ÷ lock hold time.

**2. Production architectural fix**

1. **Fail fast now.** Set `lock_timeout` (for example 50 ms). Set a pool acquire timeout (maximum wait for a connection) just below the card scheme's response deadline. A timed-out authorisation then gets a quick answer from the issuer's fallback rules. It does not keep holding a connection.
2. **Remove the busy row.** This is the change besides pool size.
   - Stop updating a merchant total (exposure, velocity counter) inside the authorisation transaction.
   - Split each busy merchant's counter into N slots (for example 16). Choose the slot by a hash of the authorisation ID. The limit becomes N × 500 updates a second.
   - Or only add new authorisation rows and total them later in the background. Do this only if the risk rule accepts data that is one second old.
   - Keep network calls (fraud, HSM) outside the transaction. Locks are then held only while SQL runs. An HSM is a hardware security module, a special device for cryptography.
3. **Size for 15,000 TPS. Do the client side and the server side separately.**
   - **Client pools.** With busy rows removed, hold time returns to about 40 ms: 15,000 × 0.040 = 600 connections. Plan for an 80 ms p99, so **1,200**. Over 120 pods that is 10 each. A pool of 15 allows for uneven load.
   - **Server backends.** The 40 ms includes application work between SQL statements. Learn advises against raising `max_connections`. It recommends the built-in PgBouncer (a connection pooler) in transaction mode, starting at 2 to 5 times the number of vCores.
     - A backend is then held only from `BEGIN` to `COMMIT`.
     - If that takes 8 ms (illustrative): 15,000 × 0.008 = **120** backends.
     - On a 64-vCore server, 2 to 5 times vCores is 128 to 320. So 120 is close to the bottom of that range. Check how many vCores you actually run.
     - If it still takes 40 ms, you need 600 backends. That tells you to make the transaction shorter, not to raise the limit.
   - **Server limit.** For 16 vCores and above, the default `max_connections` is 5,000 (4,985 user connections). Keep it. Reserve some slots for administration, replication and migrations.
4. **Limit concurrency in each pod.** Use a semaphore (a counter that limits parallel work) set to pool size × 1.2. It rejects extra requests early instead of letting the queue grow without limit.
5. **Safety checks.**
   - Alert when the p99 wait for a pool connection is over 5 ms. Also alert when busy connections from Little's Law are over 60% of the pool.
   - Load test with the real uneven spread across merchants (see [Q167](#perf-m04/h-q167-uniform-test-data-misses-merchant-hot-rows)).

```sql
-- Who is waiting on whom, grouped by blocking query
SELECT blocking.query AS blocker, count(*) AS waiters
FROM pg_stat_activity w
JOIN LATERAL unnest(pg_blocking_pids(w.pid)) b(pid) ON true
JOIN pg_stat_activity blocking ON blocking.pid = b.pid
GROUP BY blocking.query ORDER BY waiters DESC LIMIT 10;
```

**3. Key trade-offs**

- **Split counters** remove the single queue. But the exposure check must now read N rows and add them up. A limit check can go over for a moment, by up to N updates still in progress.
- **Totals built in the background** are fastest. But a velocity rule (a limit on how often a card is used) then uses data up to one second old. The risk team must accept that in writing.
- **`lock_timeout`** turns long waits into fallback decisions. You lose some approval accuracy, but every other merchant is protected.
- **Bigger pools** cost nothing to set and fix nothing.

**Where this stops working:** one merchant may need a single exact limit that must never be exceeded. Split slots do not help then. That merchant needs its own path that handles one request at a time. An example is an in-memory actor (a single worker that owns the data), sized for its own peak.

**Edge cases and exceptions:**

- **`lock_timeout` applies to each lock, not to the whole transaction.** PostgreSQL applies it to every lock request. So three locks can wait 150 ms with a 50 ms setting. Also set `statement_timeout` and a deadline in code.
- **Transaction pooling loses session settings.** In PgBouncer's transaction mode, these do not work: `SET` outside a transaction, session advisory locks and `LISTEN`. Check your code for them. Also check prepared-statement settings in the current PgBouncer docs.
- **Extra pods during deployment.** A rolling deployment with 25% surge (extra pods, illustrative) briefly runs 150 pods. At a pool of 15, that is 2,250 client connections. Plan for this, or deploy outside the peak.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise each pod's pool to 50 and `max_connections` to match?
>
> **Quick answer:** With a 400 ms hold time, 15,000 TPS needs 6,000 connections. That is more than the server's default of 5,000, and every one queues on the same rows. More backends use more memory and more CPU switching, while the lock still limits throughput. Fix the hold time, and 1,200 connections are enough.

> 🔗 **Go deeper:** [Q617. Sizing client pools, PgBouncer and connection limit](#sa-m13/h-q617-sizing-client-pools-pgbouncer-and-connection-limit) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q159. Award show needs connections not requests modelled

> **Scenario.** A short-video social app will live-stream an award show expected to have 12 million viewers at once, against the usual 1.5 million. When the winner is shown, comments and reactions burst to 900,000 messages a second. Its WebSocket gateway on AKS was sized by requests per second, not by open connections, memory per connection and bytes sent out. How do you model connection, memory and outgoing network capacity for the night, and how much spare do you keep?

> **The idea:** Long-lived connections use memory and network even when idle. So count connections and bytes, not only requests.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** on award night, eight times the usual audience will use the app at the same time. Each person holds an open connection. When the winner is announced, everyone reacts in the same second. The plan counted requests, not open connections or bytes sent out. So the gateway could freeze for millions of viewers at the most important moment.

**The everyday analogy:** a telephone exchange on New Year's Eve runs out of lines, not words.

- A silent caller still uses a line.
- If every greeting had to be read to every line, the operators could never keep up.
- So they read one short news summary to everyone.

Where the analogy fails: a silent phone line costs almost nothing. An idle WebSocket (a connection that stays open for messages both ways) still uses memory and TLS (encryption) state. And apps that lose their connection all reconnect in the same second.

#### Architectural answer

**1. Root cause / core challenge**

A WebSocket gateway is limited by stored state and bytes, not by requests. An idle connection adds nothing to requests per second (RPS). But it holds memory, a file descriptor (an operating system handle), TLS state and a place in the load balancer. Three numbers drive the model:

- **Connections:** 12 million at the same time, 8 times normal.
- **Memory:** for each connection, the kernel's socket buffers, the TLS session and the application's buffers.
- **Fan-out bytes:** messages delivered × viewers × bytes. Fan-out means sending one message to many users. Count what goes out, not what comes in.

Fan-out is the main danger. Suppose every one of 900,000 messages a second reached every viewer. That is 10.8 trillion deliveries a second. No system can do that. So the product team must decide what each viewer sees. That decision is the capacity plan.

There is also a fourth number: the **reconnect rate**. If one gateway pod is lost, or during a rolling deployment, all its clients reconnect at once. A TLS handshake (setting up encryption) costs far more CPU than normal messages.

**How to prove it:** use data from last year's peak. For each pod, plot connections, memory and egress (outgoing) bytes against CPU. If memory and egress grow faster than CPU, the RPS model was the wrong model.

**2. Production architectural fix**

1. **Measure the cost of each connection.** Run a long test on one pod with test connections, some idle and some busy. Record the memory used per connection and the CPU per TLS handshake. Here we use illustrative numbers: 40 KB per connection, and 100,000 connections per pod at 4 GB.
2. **Model the night (illustrative):**

| Dimension | Calculation | Result |
|---|---|---|
| Pods for connections | 12M ÷ 100,000 | 120 pods |
| Memory | 12M × 40 KB | 480 GB across the fleet |
| Delivered messages | 12M × 15 updates/s | 180M messages/s |
| Egress | 180M × 120 bytes | about 21.6 GB/s, about 173 Gbps |
| Reconnect storm | 100,000 clients per lost pod, over 30 s | about 3,300 extra handshakes/s |

3. **Control fan-out on the server.**
   - Combine reactions into counts every 500 ms for each stream. Hundreds of thousands of reaction messages become two updates a second per viewer.
   - Show only a sample of comments. Each viewer gets at most about 10 a second, with friends and verified accounts first.
   - Put several updates into one frame (one network message).
   - Take the 900,000 messages a second into a partitioned stream. Only the combined counts and samples go to the gateways.
4. **Size egress per node, not per cluster.** Divide 173 Gbps by the expected network bandwidth of each VM size (check the current VM size tables). Work out the node count needed for memory and for network, and take the larger one. Azure charges for data sent to the internet. So the sampling decision is also a cost decision.
5. **Control reconnects.**
   - Clients wait longer after each failed try (exponential back-off), with a random delay added (jitter).
   - Before a deployment, close long connections slowly, a few at a time.
   - Allow no deployments that night.
   - End TLS at a point where you have measured handshake CPU and sized for it.
6. **Keep spare capacity (headroom) for the right failure:**
   - Spread across three zones. If one zone is lost, a third of the connections move. The other zones then need 1.5 times their load. So plan at 60% of the measured connection capacity of each pod.
   - Add 20% on top of the 12 million for forecast error, because award night audiences are hard to predict.
   - Add nodes and pods one hour before. Do not rely on the autoscaler for connection state that takes minutes to rebuild.
7. **Prove it.** Run a test from load generators in several places. Hold 14 million connections for an hour, then kill one zone's pods. To pass, check the time for all clients to reconnect, p99 delivery delay, and egress per node below 70%.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Aggregation and sampling | Cuts egress by 100 times or more | Viewers do not see every comment |
| 60% connection target | Survives losing a zone | About 1.7 times the pods compared with running full |
| Managed service such as Azure Web PubSub | No gateway to run yourself | Check unit limits and cost for 12 million connections |
| Per-message compression | Fewer bytes | Uses memory and CPU on each connection. Test before turning it on. |

**Where this stops working:** the product team may insist that every viewer gets every message. Then no amount of spare capacity is enough. The limit moves to the user's device and network. You then need a broadcast method, such as sending messages in segments through the CDN (content delivery network), not pushing on each connection.

**Edge cases and exceptions:**

- **Half-open connections.** A phone moving from Wi-Fi to mobile data often disappears without closing its connection. Pods then hold memory for viewers who have left. Send an application ping with a short idle timeout. Count viewers by recent heartbeat (regular "I am here" signal).
- **Slow readers.** A viewer with a weak signal cannot receive updates fast enough. The send buffer for that connection then grows. So 40 KB is the minimum, not a fixed value. Limit each buffer. For slow clients, combine or drop updates.
- **The winner news also makes people open the app.** People who hear the news elsewhere open the app at once, and each needs a sign-in token. Prepare the sign-in path before the show.

#### Follow-up question and quick answer

> **Follow-up:** Your model says 120 pods. Why not run 240 and skip the testing?
>
> **Quick answer:** You are not unsure about the pod count. You are unsure about egress per node, load balancer flow limits and the reconnect storm. Twice the pods does not change 173 Gbps of egress or 12 million clients reconnecting. Only the test shows which limit you reach first.

> 🔗 **Go deeper:** [Worked estimate 3: live comments and WebSocket connections](#sd-numbers/h-worked-estimate-3-live-comments-and-websocket-connections) · [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state)

### Q160. Payday queue exposes unowned shared bottlenecks

> **Scenario.** A retail bank's 140 services all say they are ready for payday. But nobody models the shared limits. These are one pair of ExpressRoute circuits to the mainframe, a CICS region limited by its MIPS budget and a shared Azure SQL elastic pool. Last payday had three times normal logins. Balance checks waited for 40 minutes while every team's dashboard stayed green. How do you build a company capacity model that crosses team borders? Who should own the shared limits?

> **The idea:** Each team can be ready while a shared part is not. Someone has to add up all the demand on every shared limit.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** 140 teams each checked their own service and said "ready". Nobody added up what payday asks from the few parts they all share. Customers waited 40 minutes to see their balance while every screen showed green. This happened on the day when trust in a bank matters most.

**The everyday analogy:** it is moving day in a large block of flats.

- Every family has packed, but there is only one goods lift.
- Each family's plan works on its own. Together, they wait in line all afternoon.
- The fix is an office that books lift times for each flat.

Where the analogy fails: families can see the queue for the lift. Requests queue where nobody can see them, inside timeouts. And every retry goes to the back of the queue like a new family.

#### Architectural answer

**1. Root cause / core challenge**

Each team sized its own service using its own forecast. Nobody added up the demand on the shared parts. Dashboards stayed green because each service measured only its own latency and errors. A request waiting in front of the mainframe looked healthy until it timed out.

The maths of a shared limit is simple. The example numbers are illustrative.

- The CICS region (a mainframe transaction system) can finish 2,000 balance transactions a second within its MIPS limit. MIPS is a measure of mainframe processing power.
- Payday demand is 3 × 900 = 2,700 a second.
- So the queue grows by 700 a second.
- Over 20 minutes that is 840,000 requests.
- Wait time = queue length ÷ processing rate: 840,000 ÷ 2,000 = 7 minutes.
- Payday peaks last for hours, and retries add more requests.
- After two hours the queue is 700 × 7,200 = about 5 million. That is a 42-minute wait.

Three shared parts behave this way:

- **ExpressRoute** (a private network link to Azure): the circuit bandwidth and the gateway SKU's throughput are fixed until someone orders more.
- **CICS MIPS:** a budget. It is often limited by licence and contract, not by hardware.
- **Elastic pool** (databases sharing resources): a surge on one database uses up the pool's vCores and log rate. The other databases get too little.

**2. Production architectural fix**

1. **Build the demand matrix (a table of who uses what).** Rows are business journeys (login, balance, payment). Columns are shared limits. Each cell is the cost per journey: mainframe transactions, ExpressRoute bytes, pool vCore-seconds. Get the numbers from distributed traces (records of a request across services), not from interviews. In Application Insights, the application map and dependency data show which services call which shared part, and how often.
2. **Multiply by a journey forecast, not a service forecast.** Business teams forecast logins and payments for payday, month-end and tax day. The model turns that into demand on each shared part. It compares the demand with capacity at 70% use.
3. **Name an owner for every shared limit.** The owner is a capacity steward (the person responsible). This is usually the platform team that runs that part: network for ExpressRoute, the mainframe team for CICS, the data platform team for the pool. The steward:
   - publishes the capacity, the current spare capacity and how long it takes to get more;
   - gives each journey a budget;
   - rejects designs that would go over the budget without money to add capacity.
4. **Change the design where a budget cannot increase.**
   - Answer balance questions from a cache of balances. Feed it from the mainframe with change data capture (a stream of data changes). A balance that is a few seconds old is fine to display. Keep CICS for transactions that move money.
   - Control admission in front of each limit. Use a token bucket (a rate limiter) in API Management for each journey. Then balance questions cannot block payments.
   - Set a maximum number of vCores for each database in the elastic pool. Then one database cannot take everything.
5. **Make the queue visible.** For each shared limit, add an SLI (service level indicator, a measured value) for the waiting time in front of it. Show it on the dashboard of every team that uses it.
6. **Govern it.** The head of platform leads a capacity review every month and approves the payday plan. Measures of success: no journey goes over budget at peak, forecast error is under 15%, and p99 queue wait is within its SLO.

```mermaid
flowchart LR
    J1["Login journey"] --> APIM["API Management<br/>per-journey budgets"]
    J2["Balance journey"] --> APIM
    J3["Payment journey"] --> APIM
    APIM --> BC["Balance cache<br/>fed by CDC"]
    APIM --> ER["ExpressRoute<br/>steward: network"]
    ER --> CICS["CICS region<br/>steward: mainframe team"]
    APIM --> EP["Elastic pool<br/>steward: data platform"]
    CICS -.-> BC
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Balance cache from CDC | Removes most of the MIPS used by balance questions | Data is some seconds old. You need rules to check it matches. |
| Per-journey budgets | Payments are protected on payday | Teams lose "free" shared capacity |
| More MIPS or circuit bandwidth | Direct extra capacity | Takes weeks to get. The cost repeats. |
| Central capacity review | One model that someone is responsible for | The meeting must stay quick |

**Where this stops working:** journeys may change faster than the monthly review, for example during a digital launch. A fixed demand table then goes out of date. In that case, rebuild the table from traces automatically every week. Alert when any cell grows by more than an agreed amount.

**Edge cases and exceptions:**

- **Retries are not visible in the table.** Traces usually count successful calls. If the client, the gateway and the service each retry a timed-out mainframe call, CICS gets several times the journey count. Retry at one layer only, and count every attempt.
- **Two peaks on one date.** Payday on the Friday before a bank holiday, or on month-end, adds two forecasts together. Combine forecasts by calendar day, never by monthly averages.
- **The cache is most out of date when you need it.** Salary payments change millions of balances at once. So the change capture delay is highest on payday morning. Show "balance as at" with a time. Send any fallback reads through the same token bucket.

#### Follow-up question and quick answer

> **Follow-up:** The mainframe team says it can't be the owner, because it doesn't control demand. Who owns it then?
>
> **Quick answer:** The mainframe team owns the supply and how it is shared out, not the demand. Each journey owner is responsible for their own demand, within a given budget. The steward's job is to say no, or to say what a yes will cost and how long it takes. That split is what makes the payday plan add up.

> 🔗 **Go deeper:** [Dependency and capacity planning: the reality check](#ea-tech-strategy/h-dependency-and-capacity-planning-the-reality-check) · [Q551. Month-end grocery tenant swamps a 260-database pool](#sa-m12/h-q551-month-end-grocery-tenant-swamps-a-260-database-pool)

### Q161. Peak compute that regions could not supply

> **Scenario.** A shop with several brands needs 4,000 extra vCPUs on AKS for five busy weeks from late November. Last year two regions could not supply the chosen VM size on Black Friday. Scale-out stopped at 70% of target while checkout p99 tripled. Finance will not pay for capacity reservations all year. How do you plan, secure and pay for peak compute across regions and VM families? What does a wrong guess cost, too high or too low?

> **The idea:** Permission to create servers is not the same as hardware being there. Plan both well before the busy weeks.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the retailer needs many extra computers for five weeks. Last Black Friday, the region simply did not have enough of the chosen type. Having permission to use more is not the same as the machines being there. Checkout became very slow on the days that earn the most.

**The everyday analogy:** in wedding season, permission to hold a party does not mean a hall is free on the popular Saturday. You book the hall early and pay rent even if not every guest comes. Where the analogy fails: a hall wants a deposit months ahead that you cannot get back. A capacity reservation can be deleted at any time. The problem is that you can only create it while the hall is still empty.

#### Architectural answer

**1. Root cause / core challenge**

The plan missed two different checks. Learn separates them clearly:

- **Quota** is the subscription's permission to deploy.
- **Capacity** is the physical hardware in a region or zone.

A higher quota does not create capacity. Reserved instances and savings plans are price discounts. They guarantee neither one.

Last year's plan depended on one VM size in two regions, on the busiest day of the year for every retailer. When that size ran out, the autoscaler had nothing else to ask for. So scale-out stopped at 70%.

Finance's objection is based on a wrong idea. **On-demand capacity reservations have no minimum term.** Learn says you can create and delete them at any time. While they exist, you pay the normal pay-as-you-go price of the VM size, used or not.

Existing reserved instances and savings plans apply to them automatically. So the retailer can reserve for five or six weeks, not a year.

There are limits, and you should say them honestly:

- Creating a reservation fails if the capacity is not there. So you reserve weeks before the peak, not on the day.
- Spot VMs, availability sets and some deployment settings cannot use reservations.
- Only listed VM series are supported. Check the current list.

**Worked example:** last year scale-out stopped at 70% of 4,000 vCPUs, so it was 1,200 short.

- Reserving all 4,000 for five weeks (840 hours) is 3.36 million vCPU-hours at pay-as-you-go prices.
- Reserving them all year is about 35 million, more than ten times as much.
- Finance compared the wrong two numbers.

**2. Production architectural fix**

1. **Split the 4,000 vCPUs into three layers** (illustrative):
   - **Guaranteed floor, 2,400 vCPUs.** For checkout, cart, payments and identity, at the P50 forecast (the middle, most likely estimate). Use capacity reservations from early November to early January. Create them in October, while capacity is available.
   - **Flexible layer, 1,600 vCPUs.** Bought on demand, with no guarantee. Spread it across VM families and regions.
   - **Degrade layer (features that can be reduced).** The flexible layer may fall short. Then recommendations, personalised search ranking and reviews switch to cheaper modes using feature flags (on/off switches).
2. **Use different VM families and regions.**
   - Test two or three sizes per tier that can replace each other (for example, an Intel, an AMD and an Arm D-series option). Put each in its own node pool. Load test each one, because throughput per vCPU is different.
   - Split reservations across at least two regions and their zones. The traffic layer must be able to move checkout between regions.
   - By September, raise the quota for every tested family in every region.
3. **Connect reservations to AKS.** Link a capacity reservation group to each guaranteed node pool with `--crg-id`. Learn requires the group to have a reservation before you create the pool. Updating an existing pool is a preview feature, so check the current docs. If node auto-provisioning cannot use reservations, keep the guaranteed layer on normal named node pools.
4. **Scale up early.** Bring the guaranteed layer to its floor two days before Black Friday. Run cluster overprovisioning pods (placeholder pods that hold spare room). Then the first traffic spikes go to nodes that are already running.
5. **Practise in October.** Scale each region to 100% of its peak node count for one hour. This proves quota, reservations, IP address space and image downloads at full size.

**What being wrong costs.** Describe both sides in the same unit, the profit at risk:

| Error | Mechanism | Cost |
|---|---|---|
| Too much reserved | You pay pay-as-you-go prices for unused reservations | Idle vCPU-hours. 1,000 spare vCPUs for 6 weeks is about 1 million vCPU-hours. |
| Too little secured | Scale-out stops. p99 becomes three times worse. | Lost sales on the most profitable days, and damage to the brand |

Pay for the floor when the expected cost of running short is higher than the cost of the reservation. The expected cost is:

probability of not getting capacity × profit lost per hour of poor checkout × hours.

The CFO and CTO decide this together in the peak readiness review. They use the table, not a habit of "no reservations".

**3. Key trade-offs**

- **Reserving early** gives certainty. The price is up to six weeks of pay-as-you-go charges on unused capacity.
- **Node pools with several VM families** need more testing and operations work. Throughput per pod may also differ.
- **A second region** makes data copying and traffic routing more complex. But it is the only answer to a shortage in one region.
- **The degrade layer** loses some income from those features, but keeps checkout working fully.

**Where this stops working:** the peak may need a special size, such as large GPU or memory-optimised VMs, that a region does not have in large numbers. Then you cannot create reservations at all. The answer is a different design, or a supplier commitment made many months ahead, not a five-week plan.

**Edge cases and exceptions:**

- **Zones must match.** A reservation covers one VM size in one region, and can be tied to one zone. If a node pool covers three zones but the reservations are in one, nodes in other zones are not reserved. Match the zones when you create the pools.
- **Upgrades need extra capacity.** A node image upgrade adds temporary extra nodes above the reserved number. Stop node upgrades during the peak weeks, or reserve the extra nodes too.
- **Losing a region doubles the need in the other one.** Decide in advance what happens. Must the floor survive a region loss, or does the degrade layer take the pressure?

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the reservation costs anything if no VM runs on it.
>
> **Quick answer:** Because Azure holds that hardware for you and cannot sell it to anyone else. You pay the VM price either way, and reserved instances you already own give a discount on it. The question is whether holding it for six weeks costs less than a Black Friday where scaling stops. The table answers that.

> 🔗 **Go deeper:** [5. NAP NodePool and headroom](#k8s-autoscaling/h-5-nap-nodepool-and-headroom) · [Quotas: the hidden speed limit](#azure-workbench/h-quotas-the-hidden-speed-limit)

### Q162. Running slot booking hot breaks its p99

> **Scenario.** A grocery-delivery platform runs its delivery-slot booking API at 85% average CPU to save money. When demand rises 10%, p99 jumps from 180 ms to 2.6 seconds while p50 hardly moves. Finance now asks why it cannot run at 90%. Explain the curve of delay against utilisation behind this. How do you choose each layer's CPU target from its p99 SLO, not from cost alone?

> **The idea:** The busier a system is, the longer each request waits, and the wait grows very fast near full load. Choose the target from the speed you promise.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** to save money, the booking service is kept busy most of the time. Then a small rise in customers makes the slowest bookings fourteen times slower. The typical booking still looks fine. Shoppers who get the slow response go and book somewhere else.

**The everyday analogy:** think of a road toll station.

- With booths busy 70% of the time, one slow tag reading is forgotten in seconds.
- At 90%, one unreadable tag makes a kilometre-long queue. The cars behind wait much longer than the car that caused it.
- Most drivers still arrive at a quiet moment. That is why the average trip looks normal.

Where the analogy fails: stuck drivers stay where they are. But requests that time out are sent again, so the queue makes itself longer.

#### Architectural answer

**1. Root cause / core challenge**

Waiting time does not grow evenly with utilisation (how busy the system is). It grows with ρ ÷ (1 − ρ), where ρ is the fraction of time the server is busy. Kingman's formula is an estimate for one queue, and it shows the shape clearly:

waiting time ≈ service time × ρ ÷ (1 − ρ) × variability

Here variability = (Ca² + Cs²) ÷ 2. Ca and Cs measure how uneven the arrival times and the service times are (coefficients of variation).

```text
utilisation   rho/(1-rho)   vs at 70%
   70%            2.3          1.0x
   80%            4.0          1.7x
   85%            5.7          2.4x
   90%            9.0          3.9x
   93.5%         14.4          6.2x
   95%           19.0          8.1x
   98%           49.0         21.0x
```

Three effects make the real jump bigger than the table shows:

- **The 85% is an average.** A 5-minute CPU average hides seconds above 100%. Slots are released at fixed times, which creates bursts, so Ca is high. During those seconds the queue grows with no limit.
- **The usable capacity is below 100% CPU.** Thread pools, database connections and a lock on popular slots fill up first. Suppose the real limit is 92% CPU. Then "85%" is already 92% of the usable capacity, and 10% more demand goes past it.
- **p50 does not show the queue.** p50 is the middle response time. Most requests arrive when there is no queue, so they take only the service time. Only the unlucky requests that arrive during a burst wait. They are exactly the p99 (the slowest 1%). That is why p50 hardly moves while p99 rises 14 times.

**How to prove it:**

- In Application Insights request data, plot p99 against throughput for each second, not against 5-minute CPU. You will see the knee (the point where the curve turns sharply up).
- Measure queue time directly: the time from when a request arrives to when its handler starts. Also measure thread-pool queue length (in .NET, use `dotnet-counters`: `threadpool-queue-length`).
- Run a step-load test. Hold 50%, 60%, 70%, 80% and 90% of measured capacity for 10 minutes each. Record p99 at each step.

**2. Production architectural fix**

1. **Get the target from the SLO.** From the step test, find the throughput at which p99 reaches the SLO. Call it X_slo. Then:

   target utilisation = X_slo ÷ X_max ÷ burst factor × failure factor

   An illustrative example:

   - p99 reaches 250 ms at 80% of maximum throughput.
   - The busiest second is 1.15 times the 5-minute average.
   - There are three zones. If the service must survive losing one and still meet the SLO, the failure factor is 2/3.
   - 0.80 ÷ 1.15 = 70% if you ignore zone loss.
   - It is 46% if the SLO must hold during a zone loss.
2. **Decide for each tier, because tiers are different.**
   - **Stateless API with many cores:** the load is shared across many servers, which makes the curve flatter. So 65–70% can be safe.
   - **Single-writer or lock-limited tiers**, such as the slot inventory row: run at 50% or less, or remove the single point where requests must wait in line.
   - **Batch tiers:** run at 90% or more, because no user waits on their p99.
3. **Make the load more even instead of buying capacity.** Release slots at different times for different postcodes, or open a waiting room for the release minute. In Kingman's formula, waiting time grows with (Ca² + Cs²) ÷ 2. So when arrivals are much more uneven than service times, halving Ca² almost halves the waiting time at the same utilisation.
4. **Remove the hidden limits.** Size thread pools and connection pools with Little's Law, so that CPU becomes the real limit.
5. **Scale on an early signal.** Add servers based on requests in progress or queue time. Do not use 5-minute CPU, because it reacts after the queue has already formed.
6. **Answer finance with a cost for each millisecond of p99.** Going from 85% to 70% needs 0.85 ÷ 0.70 = 1.21 times the instances, which is 21% more compute. Compare that with the bookings lost when p99 reaches 2.6 seconds. Measure those from last peak's funnel.

**3. Key trade-offs**

| Target | Compute | p99 risk |
|---|---|---|
| 90% | Cheapest | Any burst or a 5% forecast error breaks the SLO |
| 70% | 21% more than 85% | SLO holds during bursts, but not during a zone loss |
| 46% | About 1.85 times the servers needed at 85% | SLO holds during a zone loss |

**Where this stops working:** sometimes arrivals have no upper limit at a known moment. For example, every slot for Christmas week opens at 8 a.m. Then no utilisation target will work, because the burst is bigger than any server fleet you can afford.

In that case, admission control (limiting who gets in) and releasing slots at different times decide p99, not capacity.

**Edge cases and exceptions:**

- **After a pause, a busy server recovers slowly.** A garbage-collection pause (memory clean-up) of 200 ms at 85% leaves only 15% spare to clear the queue. That is 200 × 0.85 ÷ 0.15, about 1.1 seconds of extra delay (illustrative). First reduce memory allocations in the most used code.
- **CPU limits slow pods even below 100%.** Kubernetes applies a CPU limit over very short time periods. So a pod that averages 60% can still be throttled (paused). Watch `container_cpu_cfs_throttled_periods_total`.
- **Retries push load past 100%.** Retries after a timeout add new requests exactly when the system is full. Limit them with a retry budget, for example 10% extra calls.

#### Follow-up question and quick answer

> **Follow-up:** Autoscaling adds pods within two minutes. Doesn't that let you run at 90%?
>
> **Quick answer:** Only if demand grows more slowly than the autoscaler reacts. At 90%, a 10% burst fills the tier in seconds. The queue built during those two minutes is the 2.6-second p99. Autoscaling handles slow trends. Spare capacity handles bursts.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Backpressure](#sd-resilience/h-backpressure)

### Q163. Forecasting uploads past a fixed partition count

> **Scenario.** A photo-sharing network's upload pipeline grows 9% a month and peaks at 40,000 uploads a second on New Year's Eve. It feeds an Event Hubs Standard-tier event hub with 32 partitions. That tier cannot change the number after creation. Consumers were already 6 minutes behind at last year's peak. How do you forecast 18 months ahead, including seasons, and what do you decide now about tier, partitions and parallel consumers?

> **The idea:** Some settings can't be changed after creation. Forecast far enough ahead to choose them well.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** uploads grow every month, but the pipe for them has a fixed number of lanes. Last New Year's Eve it was full. This year's peak, two weeks from now, is forecast at nearly three times higher. If the pipe overflows, photos arrive late or never, on the night when people most want to share them.

**The everyday analogy:** at Diwali, a post office has 32 counters that are fixed to the floor. Your postcode decides which counter you use. You cannot add counter 33. So you open three more post offices and send customers to them by postcode. Where the analogy fails: a post office can stay open late to clear the queue, but a full event hub slows down senders at once. Also, moving a postcode to another office during the season changes the order of its parcels.

#### Architectural answer

**1. Root cause / core challenge**

The product facts in the question are correct. Learn says Basic and Standard allow at most 32 partitions (parallel lanes) per event hub, and you cannot change the number after creation. Premium and Dedicated can increase it but never reduce it.

Now compare last year's peak with the limits:

- **Partitions:** Learn's starting guide for Standard is about 1 MB/s of incoming data per partition. With one event of about 1 KB for each upload, that is about 1,000 events a second per partition. So 32 × 1,000 = **32,000 a second**, but 40,000 arrived.
- **Namespace:** each throughput unit (TU, a block of capacity) allows 1 MB/s or 1,000 events a second coming in. Standard allows at most **40 TUs**, which is 40,000 events a second. The peak was exactly at the limit.
- **Consumers:** each consumer group can have at most one active consumer per partition, so at most 32.

It is now mid-December 2026, so last year's peak was 12 months ago. Growth of 9% a month, compounded, is 1.09^12 = 2.81 times. Suppose New Year's Eve is the same multiple of a normal December day as before.

Then this year's peak is about **112,000 uploads a second**. It is two weeks away, and the pipeline reached its limit at 40,000.

**2. Production architectural fix**

1. **Forecast with seasons and a range.** Split the history into three parts: long-term trend × weekly pattern × event multiplier. New Year's Eve is an event multiple above the normal December level. Do not extend 9% compound growth for 18 months without thinking, because growth usually slows. Publish two forecasts (illustrative). P50 is the middle estimate. P90 is a high estimate that should be passed only 10% of the time.

| Horizon | P50 (growth slowing to 4%) | P90 (9% sustained) |
|---|---|---|
| NYE 2026 | 112,000/s | 112,000/s |
| NYE 2027 | 180,000/s | 316,000/s (1.09^24 = 7.91) |
| Mid-2028 | Re-forecast quarterly | Re-forecast quarterly |

2. **A temporary solution for this New Year's Eve.** Changing tier and moving data in two weeks is risky.
   - Add three more Standard event hubs in separate namespaces (40 TUs each). Split producers (senders) by a hash of the user ID.
   - Four hubs give 128 partitions, about 128,000 events a second of capacity, and 128 consumers. That is only a little above the forecast.
   - So also send fewer bytes. Send metadata and a reference to the stored file (blob), never the image itself. Send events in batches.
   - Plan load shedding (dropping less important work) for non-critical events, such as copies for analytics, during the peak hour.
3. **Choose the target tier now.** Calculate partitions two ways: incoming data ÷ incoming limit per partition, and outgoing data ÷ outgoing limit per partition. Take the larger number. Use Learn's figure of 1–2 MB/s incoming for Premium and Dedicated, then load test.
   - At 180,000 events a second and about 1.5 MB/s per partition, you need 120 partitions.
   - Premium allows 100 per event hub and 200 per processing unit (PU) across the namespace, with at most 16 PUs. So Premium means two hubs.
   - At the P90 of 316,000, you need about 210 partitions. **Dedicated** allows 1,024 per event hub.
   - Choose Dedicated if the P90 matters to the business. Choose Premium with several hubs if cost matters more.
   - Create the hub with enough partitions for the P90. Adding partitions later moves partition keys to new partitions and breaks the order for each key.
4. **Plan parallel consumers.** Measure how many events each consumer handles at peak. A lag of 6 minutes means consumers were slower than arrivals. Suppose one consumer handles 1,500 events a second (illustrative). Then 316,000 needs 211 consumers, one per partition. Processing in batches and calling other services asynchronously raise the speed of each consumer. Do this before adding partitions.
5. **Safety checks.** Alert when the forecast peak is over 70% of partition or namespace capacity. Set the KEDA scaler's `maxReplicaCount` (maximum copies) to the number of partitions.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Sharded Standard hubs | Quick temporary fix, familiar tier | Producers and consumers must know about the shards (splits) |
| Premium, two hubs | PUs can be changed. Partitions can grow. | Still split. Limit of 16 PUs. |
| Dedicated | 1,024 partitions per hub. Not shared with other customers. | Fixed capacity unit cost all year |

**Where this stops working:** a celebrity account may produce more events than one partition can handle, while the order for that key must be kept. Then no number of partitions helps. That key needs its own sub-stream with a sequence number, and consumers that put events back in order.

**Edge cases and exceptions:**

- **Midnight moves around the world.** New Year's Eve is a series of peaks one hour apart, one for each time zone. Consumers must clear the backlog from each peak before the next one. So size for the time to clear it, not only for the peak rate.
- **Slowed senders retry.** When throughput units run out, sends are rejected as "busy" and the SDK retries during the worst minute. Give senders a buffer with a size limit. Drop the analytics copies first.
- **Adding consumers moves partitions.** Adding consumers during the peak changes which consumer owns each partition, and some events are processed twice. Make consumers idempotent (processing twice has the same effect as once), and scale up before the peak.

#### Follow-up question and quick answer

> **Follow-up:** Why not set 1,024 partitions on Dedicated now and stop forecasting?
>
> **Quick answer:** Dedicated does not charge for partitions themselves. But every consumer group must own all 1,024 and record its position (checkpoint) in each, which costs coordination and writes. More important, the forecast also sizes consumers, downstream data stores and cost. Size for the P90 plus some margin, and forecast again every quarter.

> 🔗 **Go deeper:** [Q67. Event Hubs consumers capped by 32 partitions](#sa-m02/h-q67-event-hubs-consumers-capped-by-32-partitions) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions)

### Q164. Capacity requests by email across 300 teams

> **Scenario.** A social network's platform team runs 60 shared AKS clusters for 300 product teams, who ask for capacity by email before launches. Spare room in clusters ranges from 5% to 70%. Last quarter one viral feature left three other teams without resources for two hours. How do you replace this with a company capacity process, with forecasts, limits, spare-capacity rules and chargeback, that still lets any team absorb a 20 times viral jump?

> **The idea:** Asking for capacity by email shares it unfairly. Clear limits, guarantees and charging let spare room go where it is needed.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** 300 teams ask for cluster space by email. So some clusters are full of unused capacity, and others are one surprise away from running out. One popular feature took every free machine and stopped three other products for two hours.

**The everyday analogy:** in a student hostel kitchen, each student's plate of food is guaranteed. A shared pile of extra bread feeds whoever is hungriest, with a limit of three pieces each. The cook bakes more when the pile gets low. Where the analogy fails: eaten bread is gone, but burst capacity comes back when the spike ends. And pause pods (empty placeholder pods) refill the pile by themselves.

#### Architectural answer

**1. Root cause / core challenge**

Email requests cause two problems at the same time.

- Clusters whose teams asked strongly have 70% unused capacity, paid for but not used.
- Clusters whose teams did not ask have only 5% spare. One spike leaves them without enough.

Nothing in the clusters controlled who could take what. So the viral feature's pods took every free node. The autoscaler then hit a limit (maximum node count, subscription vCPU quota or subnet IP addresses). Pods of three other teams stayed pending (waiting to start).

The promise of 20 times cannot mean reserving 20 times for each of 300 teams. That would make the fleet many times bigger. It must mean a **shared burst pool** that works because spikes are rare and do not happen together.

This is called statistical multiplexing (many users share spare capacity). Suppose only a few teams spike at once, and each needs 19 times its normal size as extra capacity. Then you size the pool for those few, not for all 300.

**How to prove it:** for the incident, get:

- Kubernetes events for `FailedScheduling`, and how long pods were pending, for each namespace;
- cluster autoscaler logs showing which limit it hit;
- the node count compared with `max-count`.

**Worked example** (illustrative):

- The average normal size is 40 vCPUs per team, so the fleet runs 12,000.
- Reserving 20 times for everyone adds 19 × 12,000 = 228,000 vCPUs.
- A pool for two average teams spiking at the same time adds 2 × 19 × 40 = 1,520.
- That is about 13% of the normal size, and 150 times cheaper.

**2. Production architectural fix**

1. **Replace email with a demand catalogue.** In its service catalogue entry, each team declares:
   - its normal requests (CPU, memory);
   - its growth each quarter;
   - planned launch dates;
   - a burst class.

   The platform adds these up into a forecast for each cluster and region. It updates monthly and compares the forecast with actual use.
2. **Protect guaranteed capacity with quotas.** Each namespace gets a `ResourceQuota` on requests equal to its guaranteed share. Guaranteed workloads use a high `PriorityClass`, so nothing with lower priority can evict (remove) them.
3. **Give bursts a controlled route.**
   - Burst pods have lower priority than guaranteed pods but higher than batch jobs. A viral spike can preempt (push out) batch and machine learning jobs, but never another team's guaranteed pods.
   - Each cluster keeps spare room for bursts using low-priority pause pods. The Cluster Autoscaler FAQ describes this pattern. Pods at priority -10 hold the space. Real pods push them out. The pushed-out pause pods then make the cluster add nodes. So the spare room is ready now, not minutes away.
   - A burst limit per team (for example 20 times the normal size, up to 15% of the cluster, illustrative) stops one feature from taking everything. Above the limit, the team's traffic is rejected at the gateway or moves to a reduced mode.
4. **Set headroom rules by importance, not by who asked.**
   - Size the burst pool for the largest expected set of spikes at the same time, using incident history (for example the top two teams at 20 times).
   - Every limit the autoscaler can hit (node pool `max-count`, regional vCPU quota, subnet IP addresses) must be higher than the cluster's peak plus the burst pool. Check this every night.
5. **Charge for what is reserved.** The bill to teams (chargeback) has two lines.
   - Guaranteed requests are charged to the team at cost price.
   - The burst pool is a shared platform cost, split in proportion to guaranteed requests. A team also pays a usage charge when it actually bursts.

   Teams that ask for too much now pay for it, so they stop doing it.
6. **Govern it.** The platform product owner runs a monthly capacity review. It covers forecast against actual use per team, spare capacity per cluster, and burst events. Measures of success:
   - spare capacity per cluster stays inside the agreed range (for example 20–30%);
   - guaranteed workloads are never left without resources;
   - pods are scheduled less than 60 seconds after a spike starts;
   - the ratio of actual use to requested resources rises towards 70%.

```yaml
# shape only - check the current docs
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata: { name: burst }
value: 1000          # above batch, below guaranteed
preemptionPolicy: PreemptLowerPriority
---
apiVersion: v1
kind: ResourceQuota
metadata: { name: guaranteed, namespace: team-reels }
spec:
  hard: { requests.cpu: "400", requests.memory: 1600Gi }
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Quotas on requests | No team takes resources from another | Teams must forecast. Changing a quota needs a process. |
| Spare room held by pause pods | Spikes go to nodes that are already running | Everyone pays for unused capacity |
| Burst limit per team | The damage from one team is limited | A very popular feature gets reduced service at its limit |
| Chargeback on requests | Teams stop asking for too much | Accounting work, and arguments about the shared pool |

**Where this stops working:** spikes may start happening together, for example when a world event makes every team spike at once. Then the idea of sharing fails. A shared burst pool cannot cover it. You must add capacity before the event, planned like a peak, and agree in advance which features to reduce.

**Edge cases and exceptions:**

- **A quota rejects pods that declare no requests.** Once a `ResourceQuota` covers CPU or memory requests, pods without them are refused. First add a `LimitRange` with default values. Otherwise deployments fail on the first day.
- **Slow evictions delay bursts.** Preemption respects the removed pod's shutdown time (graceful termination period). A batch job with a 10-minute period keeps its node that long. Keep these periods short for jobs that can be preempted.
- **Spare room in small pieces.** Suppose pause pods are 2 vCPUs but a burst pod needs 8. The freed space is spread across nodes and cannot be used. Make pause pods as big as the largest burst pod.

#### Follow-up question and quick answer

> **Follow-up:** A team says the quota process will slow its launch. What do you offer?
>
> **Quick answer:** Self-service. If the cluster has spare guaranteed capacity, raising a quota is an automatic pull request, approved by policy in minutes. Only requests that need new nodes or more Azure quota go to the capacity review. Those come with a waiting time the team can plan for, not an email discussion.

> 🔗 **Go deeper:** [2. Priority classes, limits and quotas for every namespace](#k8s-control-plane/h-2-priority-classes-limits-and-quotas-for-every-namespace) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q165. Market close surge across vendor-throttled tiers

> **Scenario.** An asset manager's order platform takes 70% of its 1.2 million daily orders in the last ten minutes before the market closes. Next year's index-rebalancing days are expected to be four times that. The path crosses an on-premises matching engine, a cloud risk service and an outside FIX gateway with its own limits. How do you model capacity from start to end across parts you own and parts suppliers control? Which contract and design changes close the gap?

> **The idea:** A surge in a short window needs capacity on every part of the path. Parts owned by suppliers need their limits written into contracts.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** most of the day's orders arrive in the last ten minutes before the market closes. On days when market indexes change, four times as many will arrive. One part of the path belongs to a vendor (an outside supplier) who limits how fast you can send. If orders miss the close, client portfolios hold the wrong investments overnight.

**The everyday analogy:** it is the last train of the night. Another company runs the ticket window and sells at its own fixed speed. Passengers who arrive at 11:55 for the 11:59 train cannot all get tickets, however many platforms you have. The fix is one group ticket for each tour group, bought earlier, and a second window ready to use. Where the analogy fails: a passenger left behind can travel tomorrow. An order that misses the close never gets the closing price.

#### Architectural answer

**1. Root cause / core challenge**

Start with the numbers.

- 70% of 1.2 million is 840,000 orders in 600 seconds: **1,400 a second on average**.
- Orders in that window do not arrive evenly. The last minute may be three times higher: 4,200 a second (illustrative).
- A rebalancing day is when funds adjust to an index change. On that day, at four times: **5,600 a second on average, and about 16,800 a second in the last minute**.

End-to-end capacity is the smallest value, across all tiers, of capacity ÷ visits per order. A FIX order (FIX is a standard trading message format) usually creates several messages: the order, an acknowledgement and one or more execution reports. So the gateway receives several times the order rate.

The real limit here is a **deadline**, not a rate. Orders must reach the trading venue before its closing time. If any tier is slower than the arrival rate, a backlog builds.

That backlog must clear before the closing time, or orders miss the close. So for each tier the model asks: does the queue from the burst clear before the deadline?

Vendor tiers add another problem. Their capacity is set by the contract. Suppose the limit is 500 messages a second per FIX session (illustrative). No amount of scaling on your side changes that.

**2. Production architectural fix**

1. **Build the model for each tier** (illustrative):

| Tier | Owner | Ceiling | Rebalancing need |
|---|---|---|---|
| Order platform | You | Scale out | 16,800 orders/s peak |
| Cloud risk service | You | 8,000 checks/s | 16,800/s |
| Matching engine | You, on-premises | 10,000 orders/s | 16,800/s |
| FIX gateway | Vendor | 4 sessions × 500 msg/s | about 67,000 msg/s at 4 per order |

   The vendor tier has less than one thirtieth of the capacity it needs. Start there.

2. **Reduce the number of orders before buying capacity.** Rebalancing means many portfolios trade the same instruments (shares, bonds and so on). Combine portfolio orders into one block order (one large combined order) for each instrument and side (buy or sell). After execution, share the results back to the portfolios. For example, 300 portfolios each trade the same 500 instruments. Then 150,000 orders become at most 1,000 blocks. This change has the biggest effect.
3. **Do work earlier.** Index changes are announced in advance. Create and risk-check rebalancing orders during the day. Send close orders as early as the venue's rules allow (check each venue's cut-off times). Then the last ten minutes carry only late changes.
4. **Remove the cloud call from each order's path.** Run the pre-trade risk check once per block, using limits cached next to the order platform. The cloud risk service then supplies the limits. It is no longer called for every order.
5. **Contract terms to agree with the gateway vendor.**
   - A published calendar of rebalancing days with a higher rate limit on those days, and an agreed notice period.
   - Extra FIX sessions, with orders split across sessions by account.
   - A capacity SLA (service level agreement) stated in messages a second and p99 acknowledgement time, not only availability.
   - A joint capacity test every year at the forecast volume, in the vendor's test system with the same limits as production.
   - A second broker or gateway under contract as a backup route.
6. **Govern it.** The head of trading technology owns the end-to-end model. Before each rebalancing date, a readiness review approves a test showing the queue clears before the cut-off at the forecast volume.

```mermaid
flowchart LR
    P["Portfolio orders"] --> B["Block aggregation<br/>one order per instrument and side"]
    B --> R["Risk check per block<br/>cached limits"]
    R --> M["Matching engine<br/>on-premises"]
    M --> F["FIX gateway<br/>vendor throttle"]
    F --> V["Venue close auction"]
    F -.-> F2["Fallback broker route"]
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Block aggregation | Cuts the number of orders by 10 times or more | Needs fair sharing rules and an audit trail |
| Early submission | Leaves little to do in the last ten minutes | Less able to react to late price changes |
| Cached risk limits | Removes a cloud call for every order | Limits can be seconds old. Needs a kill switch (an emergency stop). |
| Throttle uplift by contract | Direct extra capacity | Costs money and needs notice. The vendor can still fail. |

**Where this stops working:** sometimes orders cannot be combined, for example separately managed accounts that must trade on their own. Then block orders give little benefit. The remaining options are more contracted capacity and a second route. The model must treat the vendor's stated limit as a fixed maximum.

**Edge cases and exceptions:**

- **Messages come from fills, not only orders.** A block traded during the day can be filled in hundreds of small parts. Each part sends an execution report. Model messages per block for each trading style, not a fixed 4 per order.
- **Late fixes may not be allowed.** Venues often limit changes to close orders after a cut-off (check each venue's rules). So a bug found at 3:55 may be impossible to fix. Check and match the orders well before the cut-off.
- **Reconnecting uses up the limit.** A FIX session may drop in the last minute. It must then recover and send messages again, which uses part of the rate limit. Keep the backup session logged in all the time, not switched off.

#### Follow-up question and quick answer

> **Follow-up:** The vendor agrees an uplift but won't let you test at that rate. What do you accept as evidence?
>
> **Quick answer:** Accept their own capacity test report at the higher rate, and money back in the contract if they fail. Also use your production data from smaller days with the higher limit, showing acknowledgement times below the target. Then design the backup route as if this evidence were wrong, because the deadline does not move.

> 🔗 **Go deeper:** [Orders, venues and FIX](#fin-cheatsheet/h-orders-venues-and-fix) · [Queue-based load levelling](#arch-change-scale-patterns/h-queue-based-load-levelling)

> **Mini-challenge:** A social app's direct-message service peaks at 6,000 messages a second on 40 pods, each with a 20-connection PostgreSQL pool. Each message holds its connection for 30 ms, most of it application work done between SQL statements. To save cost, the team wants to run 30 pods, lifting peak CPU from 64% to about 85%, and argues that Little's law shows only 180 busy connections. What happens on the next 10% surge, and what would you change?

<details><summary>Answer</summary>

Little's law today: 6,000 × 0.030 s = 180 busy connections out of 800. So the pools look almost empty.

The problem is that each connection is held while the application does work. So waiting for CPU becomes part of the hold time.

Waiting time grows with ρ ÷ (1 − ρ), where ρ is how busy the CPU is:

- about 1.8 at 64%;
- 5.7 at 85%;
- 14.4 at 93.5%, which is where a 10% surge puts you on 30 pods.

That is about three times, then eight times, today's waiting time.

For example (illustrative), suppose hold time grows to 150 ms. The surge then needs 6,600 × 0.15 = 990 connections. The pools hold only 30 × 20 = 600. So messages now wait for a connection as well as for a CPU core.

The fix:

- Hold the connection only while SQL runs (PgBouncer in transaction mode).
- Set the utilisation target from a step test against the p99 SLO.
- Scale on requests in progress, not on five-minute CPU.

See [Q158](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools) and [Q162](#perf-m04/h-q162-running-slot-booking-hot-breaks-its-p99).

</details>

## Load testing at enterprise scale (Q166–Q174)

### Six kinds of performance test, and the question each one answers

"We load tested it" can mean many things. Each kind of test answers one question, and passing one says little about the others.

**The everyday example:** before a lift opens, someone checks it with a normal load and with too much weight. Someone else checks that it still works after thousands of trips.

This table shows the six kinds and what each one finds. The names vary a little between teams.

| Test | Shape of the load | Question it answers | Typical finding |
|---|---|---|---|
| Smoke | A few users, a few minutes | Does the script and system work at all? | Broken test data or login |
| Load | Expected normal and peak | Do we meet our targets? | Slow query at peak |
| Stress | Rise past the peak | How does it fail, and does it recover? | Retries keep it down |
| Spike | Sudden jump, then drop | Can it take a rush? | Scaling starts too late |
| Soak (endurance) | Normal load for hours or days | Does it get worse over time? | Memory or connection leak |
| Breakpoint | Small steps until it breaks | What is the real limit? | One shared part fills first |

**How to run them in order:**

1. Write the pass rule first, for example "p99 under 500 ms and under 0.1% errors".
2. Run a smoke test on each change.
3. Run a load test against a baseline (an earlier result you trust).
4. Then add stress and spike tests before a big event.
5. Run a soak test before a peak, and after changes to memory or connection handling.

For illustration, a ticket shop expects 800 requests a second. Its load test passes. A spike test from 50 to 800 in ten seconds fails, because new replicas need 90 seconds to start. The fix is a higher minimum before the sale, which no load test would have shown.

**When not to run one:** don't run stress or breakpoint tests against production without agreement, safety limits and a stop button. Warn the owners of shared services and outside suppliers first.

**The common mistake** is to stop the test when the load stops. Keep measuring while the load falls. A system that stays slow after the rush has a second problem, such as a long backlog or a retry storm.

### Q166. Closed-model test hides on-sale queueing

> **Scenario.** A ticketing marketplace's load test with 5,000 virtual users showed a p99 of 240 ms for its seat-booking API. But at the real ticket release, p99 reached 4 seconds and requests queued for minutes. Each virtual user waited for a reply before sending the next request. What did this closed workload model (new work only after a reply) hide? How do you redesign the test with an open arrival model, realistic pauses between actions and correctly recorded percentiles?

> **The idea:** If each test user waits for a reply before sending again, a slow system gets less load. Real users keep arriving anyway.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the test acted like 5,000 patient customers who each waited for an answer before asking again. So when the system slowed down, the test slowed down too. Real fans all arrive when ticket sales open, however long the wait is. The test said "fast", the real sale said "four seconds", and the business launched based on wrong evidence.

**The everyday analogy:**

- A clinic that calls the next patient only when the last one leaves never has a crowded waiting room, however slow the doctor is.
- A hospital emergency room accepts everyone who walks in, so a slow doctor fills the corridor.

Where the analogy fails: a receptionist can see the crowd outside. A closed load generator never finds out about the requests it did not send.

#### Architectural answer

**1. Root cause / core challenge**

In a closed model, a fixed number of users repeat a loop: send, wait for the answer, think, send again. Throughput is X = N ÷ (R + Z). N is the number of users, R the response time and Z the think time (the pause between actions).

With 5,000 users, no think time and R = 0.24 s, the test sends about 20,800 requests a second. The problem is what happens when the system slows. If R rises to 1 second, the same 5,000 users can send only 5,000 a second.

**The load generator slows down exactly when the system is struggling.** So there can never be more than 5,000 requests in progress. The test measured a system that its own load generator was protecting.

Real fans are an open system. When they arrive depends on the sale's opening time, not on your response time. An illustrative example:

- 1.8 million fans arrive in the first minute, which is 30,000 a second.
- Capacity is about 20,000 a second.
- So the backlog grows by 10,000 a second.
- After one minute, 600,000 requests are waiting. That is 30 seconds of queue at full speed.
- Impatient fans also refresh the page, which adds more requests just as the queue grows.

The recording was also wrong. A closed generator times each request from the moment it was actually sent. Requests that should have been sent during a freeze were never sent. So their delay is never recorded. This is called **coordinated omission** (the slowest moments are missed). So the p99 looks healthy.

**How to prove it:** run the test again and plot the generator's throughput against response time. If throughput fell as latency rose, the model was closed. Compare the test's arrival rate with the real sale's arrivals per second, taken from Front Door or gateway logs.

**2. Production architectural fix**

1. **Build the workload model from the last sale.**
   - The arrivals per second from the edge logs: how fast it rises and how long it lasts.
   - The mix of user journeys: browse seats, reserve, pay, release.
   - Think time for each step, taken from real sessions. It is usually uneven (a log-normal curve fits well), not one fixed value.
   - Retry and refresh behaviour: what share of users refresh after 3, 5 or 10 seconds.
2. **Generate open arrivals.** Azure Load Testing runs JMeter and Locust scripts. JMeter's Open Model Thread Group starts new users at a set rate, whatever the responses do:

```text
rate(0/sec) random_arrivals(60 sec)
rate(30000/sec) random_arrivals(10 min)
rate(30000/sec) pause(1 min)
```

   (Shape only: check the current JMeter and Azure Load Testing docs for support.) Keep each load generator machine (engine) below about 70% CPU. Add engines rather than threads.

3. **Record percentiles correctly.**
   - Time each request from when it **should** have started. Then delay caused by a freeze is counted.
   - Count timeouts as failures, with the timeout value as their time. Never remove them from the latency data.
   - Combine the raw latency histograms from all engines before you calculate percentiles. The average of each engine's p99 is not a p99.
   - Compare with server-side histograms in Application Insights, and with queue time at the gateway.
4. **Test what happens at a sale.**
   - A step test to find the highest arrival rate the system can keep up with (the knee).
   - A sudden spike at the forecast sale rate, including retries.
   - The waiting room during that spike: does it let users in at the speed of the reservation API, and clear the queue fairly?
5. **Set pass rules on arrival rate, not user count.** To pass, p99 must be within the SLO at the forecast arrival rate. The error rate must be below the limit. Queue time in front of the API must stay limited.

**3. Key trade-offs**

| Model | Right for | Weakness |
|---|---|---|
| Closed | Fixed groups of users, such as 500 call-centre agents | Hides queues and coordinated omission |
| Open | Public launches, ticket sales, APIs called by many clients | Needs many load generators. It can overload the system, on purpose. |
| Open with retries and abandonment | Behaves like real fans | More modelling work. Tune it using logs. |

**Where this stops working:** a pure open model ignores feedback. Real fans give up when the wait is long, and a waiting room changes what they do. Once a waiting room is in front of the API, the API receives a controlled flow, similar to a closed model.

Then test the two parts separately: open arrivals into the waiting room, and controlled admission behind it.

**Edge cases and exceptions:**

- **Countdown arrivals are not random.** Random arrivals spread evenly inside each second. But with a countdown, thousands click in the same fraction of a second. Add a very short spike (less than a second) at the opening moment.
- **Reused connections hide setup costs.** Virtual users keep connections open. Real fans create new TLS handshakes. Open a new connection for each arriving session.
- **Your own WAF blocks the test.** A WAF (web application firewall) may limit requests per IP address. A few engines send from very few IP addresses and hit limits that millions of real fans never hit. Add the engines to the allowed list, and note that the WAF limits were tested separately.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just add think time to the closed model to make it realistic?
>
> **Quick answer:** Think time lowers each user's request rate. But the number of users is still fixed, so the generator still slows down when the system slows. A test is realistic when arrivals do not depend on response time. Think time belongs inside each open-arrival session, between its steps.

> 🔗 **Go deeper:** [7. Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing) · [Q667. Five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity)

### Q167. Uniform test data misses merchant hot rows

> **Scenario.** A payments processor's load test sends 20,000 TPS spread randomly across fake accounts and passes. But production fails at 12,000 TPS, because 2% of merchants create 40% of traffic, and their ledger rows are updated one at a time. How do you build a test load shaped like production, with uneven keys, message sizes and cache hit ratios, without copying real customer data into the test system?

> **The idea:** Real traffic is uneven, with a few very busy keys. A test with evenly spread data never fights over the same row.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the test spread payments evenly over a million made-up accounts, so no account was ever busy. In real life a few big merchants get much of the traffic, and their records can only be updated one at a time. The test passed at 20,000 a second. Production failed at 12,000, and hurt the merchants who bring the most money.

**The everyday analogy:** staff test a cricket ground by sending people evenly through all twenty gates, and every gate copes. On match day, everyone from the metro uses gate 4. It gets jammed while nineteen gates are empty. Where the analogy fails: staff can open the next gate in minutes. A ledger row cannot be moved elsewhere without changing the data model.

#### Architectural answer

**1. Root cause / core challenge**

Evenly spread keys make the load so thin that no row is ever fought over. Spread 20,000 TPS over a million made-up accounts, and each account gets 0.02 TPS. The test measured total throughput, which was never the limit.

Production traffic is skewed (very uneven).

- At 12,000 TPS, 40% is 4,800 TPS, from only 2% of merchants.
- With 10,000 merchants, that is 200 merchants averaging 24 TPS each.
- The skew continues inside that group. The largest few may each run at hundreds a second.
- Suppose a ledger row holds its lock for 1.5 ms per update (illustrative). Then updates go one at a time, at about 1 ÷ 0.0015 = 667 a second.
- One merchant at 700 TPS builds a queue that never ends. Its waiting transactions hold connections and slow everyone else.

So the test answered a question nobody asked: can the system do 20,000 TPS spread evenly? It missed the real question: can the busiest key handle its peak?

**How to prove it:**

- From production, rank merchants by TPS at peak. Find the share of traffic held by the top 1, 10, 100 and 1% of merchants.
- From database data during the failure, get lock wait time for each key.
- In the test, the same lock wait measure will be near zero. That difference shows what is wrong with the test.

**2. Production architectural fix**

1. **Take statistics, not rows.** A small job runs inside the production security boundary and calculates only totals and summaries. The data protection team reviews it. It collects:
   - TPS per merchant, grouped by rank (top 10, 11–100, 101–1,000);
   - payload size percentiles for each message type;
   - how many different keys drive the caches, and how often they are reused (cards per merchant, repeat customers);
   - time-of-day curves for each group, because busy merchants peak together at lunchtime.

   Remove any group with fewer than an agreed number of merchants, so no merchant can be identified. No account numbers, names or card data leave production.
2. **Create a made-up (synthetic) set of merchants that matches.**
   - Create 10,000 synthetic merchants and give each a rank. Spread traffic with a power-law (Zipf) curve, where a few get most of the traffic. Tune it so the top 2% get 40% and the top merchant matches production's peak.
   - Use card numbers from the card schemes' published test ranges, or tokens. Never use real card data. This keeps the test environment outside PCI DSS scope (the card security standard).
   - Set payload sizes from the collected percentiles, including the rare very large messages.
3. **Copy the cache behaviour.** The cache hit ratio (share of reads answered from cache) depends on the size of the active data compared with the cache size. Match the number of different keys and how often they are reused. Make the test cache the same size as production, and warm it up before measuring. Report the hit ratio you see. If it differs from production by more than a few points, the test is not valid.
4. **Check the model before you trust the result.** Compare the test's data with production's: TPS per merchant at different percentiles, payload sizes, hit ratio and lock wait. Agree allowed differences (for example within 10%). Fail the test run if they do not match.
5. **Then fix the system.** Split the busy merchants' ledger balances into several sub-rows. Or write entries to an append-only journal and update balances in batches (see [Q158](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools)). Run the test again with the top merchant at twice its peak.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Aggregates from production | Realistic skew with no customer data | A controlled extraction job and a privacy review |
| Synthetic Zipf population | Repeatable, and can be made bigger | Must be tuned again as the mix of merchants changes |
| Masked production copy | Exactly the same shape | People may be identified again. Often falls under PCI DSS and GDPR. Avoid. |
| Model validation gate | Catches unrealistic tests | Some runs fail because of the test, not the system |

**Where this stops working:** the failure may depend on a rare order of events, such as many refunds against one merchant after a fraud case. Statistics alone will not reproduce it. Then add test scripts built from the incident timeline, still with made-up identities.

**Edge cases and exceptions:**

- **The privacy rule can hide the busiest merchants.** Removing groups with few merchants may delete the top 10 group, which the test needs most. Agree to share that group as a rounded TPS range, or as a multiple of the group's middle value (median).
- **Synthetic IDs spread to other systems.** Test merchants can reach shared fraud models or reports. Use reserved ID ranges, and mark test traffic so analytics ignores it.
- **IDs in order create a false busy spot.** Synthetic merchants created one after another get rising IDs, so inserts all go to the last index page. Create keys in the same format as real production keys.

#### Follow-up question and quick answer

> **Follow-up:** Why not take production traffic captures and replace the card numbers?
>
> **Quick answer:** A capture with card numbers replaced still has merchant IDs, amounts and timings that can identify people and businesses. The capture is also in PCI DSS scope until it is cleaned. Summary statistics give the test what it needs with much less risk. Use captures only inside the production boundary, for example for shadow tests.

> 🔗 **Go deeper:** [8. KQL: name the hot key](#db-cosmos-partitioning/h-8-kql-name-the-hot-key) · [Q42. Merchant 40017 runs a flash sale and degrades checkout for every other merchant on its shard and in the shared services. Design hot-tenant isolation.](#db-interview-tier3/h-q42-merchant-40017-runs-a-flash-sale-and-degrades-checkout-for-every-other-merchant-on-its-shard-and-in-the-shared-services-design-hot-tenant-isolation)

### Q168. Shadow traffic proves ranking at three times

> **Scenario.** A messaging app must prove its new feed-ranking service at three times today's 250,000 requests a second before a global launch. But staging is a tenth of production's size and does not have its warm caches. The team suggests copying live traffic to the new service. How do you run shadow and fake load safely in production, stop side effects such as notifications and writes, and decide when to stop?

> **The idea:** Copying live traffic gives a realistic test, but only at today's volume. Stop the copy from sending messages or writing data.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the new ranking service must show it can handle three times today's traffic. The test environment is too small to show this. Copying live traffic is realistic. But it can send real notifications or slow the live app, and then the test causes the outage.

**The everyday analogy:** a trainee air traffic controller sits beside a working controller. The trainee handles every real flight at the same time, but their microphone is switched off. You learn whether they could cope, and no pilot ever hears them. Where the analogy fails: the trainee only watches the radar screen. A shadow service (a copy that gets live traffic but whose answers are thrown away) reads the same live data stores as production. So a struggling trainee can slow down the real controller's screen.

#### Architectural answer

**1. Root cause / core challenge**

Mirroring (sending a copy of live traffic) is realistic: real keys, real payloads and real cache behaviour. It leaves three problems.

- **It only reaches 1 times.** Mirroring 100% of 250,000 requests a second gives 250,000, not 750,000.
- **Side effects.** A ranking service rarely only reads. It logs what users saw, writes features, updates counters and may send "you might like" notifications. A shadow copy of each would double them.
- **Shared dependencies.** The shadow reads the same feature store and embedding cache as the live ranker. Three times the load in shadow means four times the load on those stores (1 live plus 3 shadow). If they fill up, the live feed suffers.

Istio's mirroring is "fire and forget": the copy's responses are thrown away, so users never wait for the shadow. But the live sidecars (helper containers next to each service) still copy every request. That uses CPU and network. Measure it.

**2. Production architectural fix**

1. **List every side effect.** In staging, trace the new service and list every outgoing call and write. Mark each one as: read only, safe-to-repeat write (idempotent), or external effect (notification, billing, a counter the user can see).
2. **Separate the shadow in several layers.**
   - Run it in its own namespace, with a workload identity that has **read-only** access to shared stores.
   - Use a network policy that allows only the read dependencies and a "shadow sink" (a separate place to collect output). Block the notification and messaging services.
   - Istio adds `-shadow` to the Host header of mirrored requests. When the service sees this, it switches to shadow mode. Writes go to a separate sink (an event hub used only for analysis). Notifications are also turned off in the code.
   - Add a safety metric: the number of notifications or writes from the shadow identity must be zero. Any value above zero stops the test.
3. **Increase the mirrored share step by step.** Set `mirrorPercentage` to 1%, 10%, 50% and 100%, first outside peak hours and then at peak. At each step, check live p99, sidecar CPU and how busy the shared stores are.
4. **Reach 3 times without using fake keys.**
   - **Cell concentration.** Production may run in cells (independent copies of the system, each serving some users). Then mirror three cells' traffic into one shadow cell that is the same size as one production cell. That cell gets 3 times its normal load with real key patterns. This proves the capacity of one cell, which is what matters when you grow by adding cells.
   - **Replay extra load.** Record mirrored requests and send them again later, with user IDs swapped between similar users. Replaying identical requests would raise the cache hit ratio and make the result look better than it is.
   - **Synthetic extra load** from Azure Load Testing inside the virtual network, for code paths that mirroring cannot reach.
5. **Protect the shared stores.** Give the shadow cell its own read copy (replica) of the feature store. Or limit shadow load to what the shared store can take while keeping 30% spare. Otherwise the test itself becomes the incident.
6. **Stop automatically.** Stop the test (set the mirror to 0% and stop replay) within 60 seconds if any of these happens:
   - the live feed's p99 or error rate uses up its SLO allowance at more than 2 times the normal speed;
   - any shared dependency is over 75% busy;
   - any shadow side-effect counter is above zero;
   - the shadow queue keeps growing for 5 minutes.
7. **Evidence for launch.** Collect shadow p99 at 3 times load per cell and cache hit ratio after warm-up. Also collect cost per thousand requests. Compare its output with the live ranker's output to check it is correct.

```mermaid
flowchart LR
    U["Live requests"] --> G["Istio gateway"]
    G --> L["Live ranker"]
    G -.->|"mirror, responses dropped"| S["Shadow cell<br/>three cells of traffic"]
    S --> FR["Feature store<br/>read replica"]
    S --> SK["Shadow sink<br/>Event Hubs"]
    S -.-x N["Notification service<br/>denied by policy"]
    A["Abort controller"] -.-> G
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Mirroring | Real keys and warm caches | Only 1 times. Sidecars add load to live pods. |
| Cell concentration | A real 3 times load per cell | Proves the cell, not the shared global stores |
| Replay with cohort swap | More load with real shapes | Engineering work, and still not exact |
| Dedicated read replica | The live path is protected | Costs money, and the replica may lag during the test |

**Where this stops working:** the new service's limit may be a shared global store, not the cell. Then cell concentration will not find it. You must test that store at 3 times directly, in a planned time window, with live traffic given priority.

Or create the launch-size store first and test it before any user depends on it.

**Edge cases and exceptions:**

- **Shared rate limits.** Mirrored calls may pass a rate limiter whose counters are in a shared store. Then they use up the real user's allowance, and the user gets a 429 ("too many requests"). Give the shadow its own rate limit counters.
- **The shadow signal can be removed.** A step that rewrites the Host header removes the `-shadow` ending, and shadow mode turns off without any warning. Also require a second signal, such as the shadow identity.
- **Replayed tokens expire.** Replay sends requests after the users' tokens have expired. The quick 401 (not signed in) errors make p99 look better. Use tokens created for the test, and do not count sign-in failures in latency.

#### Follow-up question and quick answer

> **Follow-up:** Mirroring sends real user data to an unreleased service. Is that a privacy problem?
>
> **Quick answer:** It processes data for the same purpose inside the same boundary, but check with the data protection team first. Keep the shadow in the same region and compliance scope. Use the same rules for keeping and accessing data, and delete shadow output after analysis. Never send mirrored traffic to another environment.

> 🔗 **Go deeper:** [Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic) · [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)

### Q169. Thirty isolated tests never cover payday

> **Scenario.** A bank's 30 product teams each load-test alone, replacing the shared mainframe, fraud engine and card-scheme simulator with fakes. So no test has ever run the whole payday path at its forecast 3,500 TPS. An operational-resilience review asks for proof that payment services stay within limits at that peak. How do you set up a company-wide end-to-end speed test, with systems, data, fake dependencies and timing, that a regulator would believe?

> **The idea:** Tests that replace shared parts with fakes remove the real limits. Only a test of the whole path shows how they behave together.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** 30 teams each tested their own part against fake versions of the shared systems. So nobody has tested a whole payday payment from start to finish. The regulator wants proof, and thirty separate test passes are not proof.

**The everyday analogy:** in an office tower, each floor practises leaving the building on its own and finishes in four minutes. Nobody has tried all thirty floors on one staircase. That is the only practice that matters in a real fire. Where the analogy fails: a fire drill has a fixed number of people, but payday requests keep arriving. Also, the practice "fire brigade" (the simulators) must be checked against the real one.

#### Architectural answer

**1. Root cause / core challenge**

Thirty passing tests do not add up to one end-to-end result. Each team replaced the shared parts with fakes (stubs) that answer at once and never run out of capacity. So the tests removed exactly the limits that fail on payday: mainframe MIPS, fraud engine delay and queues in shared middleware.

Their latency results cannot be added either, because percentiles do not add.

Regulators ask for this evidence directly.

- Under the UK rules, firms must test regularly that they can stay within impact tolerances (the most disruption allowed) in severe but believable situations.
- In the EU, Article 25 of DORA (the Digital Operational Resilience Act) lists performance testing and end-to-end testing among the tests a resilience programme should include.

In both cases, a believable test needs four things:

- it covers the important business service from start to end;
- its load can be traced to real demand;
- its limits are stated;
- its failures lead to fixes that are tracked.

**Worked example** (illustrative):

- If each payment makes two mainframe calls, 3,500 TPS is 7,000 calls a second on CICS. No separate team test sent that load.
- Take a payment that passes five steps (hops), each meeting its own p99.
- It avoids every step's slowest 1% only 0.99^5 = 95.1% of the time.
- So about 4.9% of payments hit a slow step somewhere.

**2. Production architectural fix**

1. **Define the test from the business service, not from the teams.** The journeys of the payment service include pay a bill, receive salary and card authorisation. Map each journey to every component it passes through. Agree the pass rules with the service owner:
   - 3,500 TPS for the whole payday peak;
   - p99 within the SLO;
   - time to complete payments inside the impact tolerance, with some margin.
2. **Build the workload model from production data.** Include journey mix, arrivals over the payday morning, payload sizes and key skew. Key skew means large employers' salary batches and popular billers. Take all of these as totals and summaries. Add 20% above the forecast, then a stress step to find the breaking point.
3. **Use one environment for the whole path.**
   - A shared pre-production environment for the payment path at production size. You can build it from infrastructure as code for the test period and delete it afterwards.
   - A mainframe test region (LPAR, a separate partition of the mainframe) with a **MIPS allocation the same as production**. A test on a small LPAR proves nothing about payday.
   - The real fraud engine and payment hub software, with production settings.
4. **Simulate only what you cannot run, and tune the simulators.** External systems such as the card schemes and the faster payments gateway become simulators. Each one copies production's latency spread (p50 to p99.9), error rates and rate limits, measured from production data. Write down every simulator and the source of its settings.
5. **Use synthetic data at production size.** Made-up customers and accounts in the same numbers as production, with the same skew. No real customer data.
6. **Plan it as a company-wide event.** Run it every quarter, and also before major changes that affect payday. The performance engineering centre keeps a test calendar and books the environment and mainframe test capacity. Teams join the event. They do not each book their own.
7. **Test a situation, not only a load.** It should be severe but believable. One example is payday peak plus a fraud engine slowed to its p99.9. Another is one data centre's mainframe link down.
8. **Produce a set of evidence documents.**

```text
Evidence pack, per test run
- Scope: business service, journeys, components
- Workload model and its production source
- Environment parity: what differs from production
- Simulators: calibration data and date
- Results: TPS, p99, time-to-complete vs tolerance
- Breaking point and first bottleneck
- Findings: owner, fix date, retest date
- Sign-off: service owner, independent reviewer
```

9. **Govern it.** The senior manager responsible for the payment service owns the result. The operational resilience team reviews the evidence independently. Measures of success:
   - the date each important business service was last tested end to end;
   - findings fixed on time;
   - the gap between the tested peak and the forecast peak.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Temporary production-size environment | Same as production, without paying all year | Time to build. Mainframe capacity must still be booked. |
| Tuned simulators | External behaviour is repeatable | Settings must be updated, or they become wrong over time |
| Quarterly company-wide event | One believable result | 30 teams must coordinate. Slower than separate tests. |
| Stated limitations | Supervisors trust the result more | Shows gaps that you must then pay to fix |

**Where this stops working:** some dependencies cannot be tested before production at all, such as a card scheme's real capacity. There the evidence must come from production data from past paydays, capacity promises in contracts, and low-risk tests in production. State these clearly as limitations.

**Edge cases and exceptions:**

- **Synthetic data is too clean.** Made-up customers rarely include closed accounts or thousands of standing orders, and those are the slow paths. Add these rare cases on purpose.
- **Batch jobs overlap the online peak.** Salary files run as batch jobs on the mainframe during payday morning. Run the batch jobs during the test.
- **The date changes which code runs.** Payday logic depends on the business date and cut-off times. Set the environment's business date to a payday, and run the test across a cut-off.

#### Follow-up question and quick answer

> **Follow-up:** The supervisor asks how you know the simulator for the card scheme is realistic. What do you show?
>
> **Quick answer:** Show the tuning record. It has production latency histograms for the scheme interface from the last three paydays. It has the simulator's response times in the test, and a comparison showing they are within agreed limits. Then show the refresh rule. Tune again every quarter or after any change to the scheme.

> 🔗 **Go deeper:** [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) · [Q167. Uniform test data misses merchant hot rows](#perf-m04/h-q167-uniform-test-data-misses-merchant-hot-rows)

### Q170. Noisy pipeline gates miss a real regression

> **Scenario.** A shop added Azure Load Testing to its pipelines, failing a build if p95 response time is 300 ms or more. Now one build in five fails from random noise. Last month a real 25% checkout slowdown passed, because it stayed under the limit. How do you design speed checks that catch real slowdowns, using baselines, repeated runs, statistics and server measures, without blocking every release?

> **The idea:** One fixed limit, checked once, is noisy and misses slow decline. Compare with a baseline over several runs.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** your automatic speed check gives a false alarm on one build in five. So teams learn to ignore it. Last month it also passed a real slowdown in checkout, the page that takes the money. You pay with blocked releases and lost orders.

**The everyday analogy:** a doctor takes your blood pressure once, in a busy clinic, and compares it with one fixed limit.

- Some healthy people are sent for more tests.
- A patient whose pressure has risen 25%, but is still under the limit, is missed.

A good doctor takes three readings, compares them with your history and checks other signs. In testing, these are repeated runs, a baseline (a normal result to compare with) and server-side metrics. Where the analogy fails: you cannot copy a patient.

But you can run the old and new build side by side in the same hour, which is a stronger test than any clinic can do.

#### Architectural answer

**1. Root cause / core challenge**

One fixed limit, checked once, is doing two jobs badly. It is both a safety net for the SLO and a regression detector (a check for things getting worse).

- **It cannot see where it matters.** A rule with no request name applies to all requests in the script combined. If checkout is 5% of requests (illustrative), a 25% slowdown in checkout hardly moves the combined p95.
- **It is too loose.** If checkout's real p95 is about 200 ms, the gate fails only when it gets more than 50% worse.
- **It is too strict for the noise.** One build in five fails. So 300 ms is near the 80th percentile of the p95 results from run to run. That variation comes from shared environments, cold caches, JIT warm-up (the runtime compiling code) and too few samples. With 2,000 checkout samples, only 100 are above the p95.

**How to prove it:** run the same commit 10 times (an A/A test, which compares a version with itself). Plot p95 for each named request in each run. The coefficient of variation (CV, the spread divided by the average) tells you the smallest slowdown a single run can honestly detect.

**2. Production architectural fix**

1. **Split the gate into two.** Keep a fixed upper limit for each request, taken from the SLO, as a safety net, plus a strict error rate rule. Check for regressions separately, by comparing with earlier results. While you collect A/A data, change the old combined rule to "warn".
2. **Reduce noise at the source.** Use a separate environment shaped like production, with fixed data and fixed SKUs. Send requests at a fixed arrival rate, not with a fixed number of users (see [Q166](#perf-m04/h-q166-closed-model-test-hides-on-sale-queueing)). Ignore the warm-up period when you analyse. Check that the load engines are healthy: Learn says an engine is healthy only while average CPU and memory stay below 75%.
3. **Compare with a baseline, not a fixed number.** Keep a baseline from the last N good runs on the main branch. Even better, run them in turns (baseline, new, baseline, new) in the same time window, so changes in the environment cancel out. Learn's **Trends** view and **Mark baseline** help people read the results. An automatic pass or fail needs your own step that works on the exported results.
4. **Use statistics.** Bootstrapping means sampling your results many times to estimate how sure you can be. Use it on the ratio of new p95 to baseline p95 across repeated runs. Fail only when the low end of the 95% confidence range is above 1.10. That means "at least a 10% slowdown, and we are very confident".
5. **Add server-side efficiency metrics.** CPU-seconds per 1,000 checkouts, SQL time per order and memory allocations per request vary much less than response time seen by the client. Note that Learn says fail rules on server-side metrics **cannot be set from Azure Pipelines or GitHub Actions**, only in the portal. So the pipeline must query Azure Monitor itself and calculate the ratio.
6. **Use levels of gates.**
   - A 5-minute quick test (smoke test) on each pull request, which catches slowdowns of more than 30%.
   - Repeated runs with the statistical gate when code is merged to main.
   - A long test (soak) before a peak.

   Unclear results give a warning and start an automatic search for the commit that caused it (bisect). Only slowdowns you are very sure of block a release.

```yaml
# shape only - check the current docs
version: v0.1
testId: checkout-gate
testPlan: checkout.jmx
engineInstances: 4
failureCriteria:
  - percentage(error) > 1
  - Checkout: p95(response_time_ms) > 450
  - Checkout: p99(response_time_ms) > 900
autoStop:
  errorPercentage: 20
  timeWindow: 60
```

```mermaid
flowchart LR
  PR["Pull request<br/>5 min smoke"] --> M["Merge to main"]
  M --> R["4 interleaved runs<br/>baseline and candidate"]
  R --> S{"Ratio lower bound<br/>above 1.10?"}
  S -->|"Yes"| B["Block and bisect"]
  S -->|"No"| C{"SLO ceiling or<br/>errors breached?"}
  C -->|"Yes"| B
  C -->|"No"| P["Release candidate"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Absolute SLO ceiling only | Simple, and protects users | Misses any slowdown below the limit |
| Relative gate with repeats | Catches 10% slowdowns | 3-4 times more test minutes on main |
| Server-side efficiency ratios | Little noise, and shows which tier | Needs your own Azure Monitor query step |

**Where this stops working:** the slowdown you care about (say 3%) may be smaller than what you can detect with a sensible number of runs. Then gates before merging cost more than they save. Comparing a small canary release in production, with continuous profiling (measuring where code spends time), works better.

**Edge cases and exceptions:**

- **Slowdowns that appear only under contention** (parts competing for one resource). A new lock or a missing index can look fine under light load and become very slow at 70% utilisation. So the pull request quick test passes it every time. For this kind of problem, keep at least one run on merge to main at the production-like peak rate.
- **A bad baseline.** If a slow build gets through, a baseline of "the last N good runs" slowly includes it, and the next build looks normal. Keep a fixed reference baseline each quarter. Alert when the rolling baseline moves away from it.

#### Follow-up question and quick answer

> **Follow-up:** How many repeated runs do you need to detect a 10% regression?
>
> **Quick answer:** Roughly n = 2 × (1.96 + 0.84)² × CV² ÷ 0.10² for each side (old and new). With a run-to-run CV of 8%, that is about 10 runs each, which is too expensive. So first halve the CV with a stable environment and longer steady periods. At 4% you need about 3 runs for each side.

> 🔗 **Go deeper:** [Computing percentiles honestly](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Q667. Five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity)

### Q171. Load generators saturate before the service

> **Scenario.** A live-streaming platform's load test aims for 2 million open WebSocket connections. But results stop rising at 600,000. The test machines show 95% CPU and no free network ports, while the service being tested is hardly busy. How do you prove whether the limit is in the load generator or the system under test? How do you spread connections across machines and regions so the test is realistic?

> **The idea:** A load test can hit the test machine's own limit. Check the load generator before you blame the system.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the test said the streaming service stops at 600,000 viewers. In fact the test machines ran out of capacity, not the service. If you believe the result, you will buy servers you do not need.

**The everyday analogy:** you want to know how many fans a cricket ground's entry gates can let in, so you hire buses to bring a crowd. Twenty-one buses arrive, each with a fixed number of seats. The count stops at the same number every time, while the gate staff have nothing to do.

- The seats are ephemeral ports (temporary port numbers used by a client).
- The buses are source IP addresses.
- To test the gates, you need more buses, not faster gates.

Where the analogy fails: real fans arrive slowly over time. But after a deployment, everyone reconnects in one big wave. Model both.

#### Architectural answer

**1. Root cause / core challenge**

The test measured the load generator. Two limits produce the same flat line:

- **Ports.** A client connection is identified by source IP, source port, destination IP and destination port.
  - Linux's default `ip_local_port_range` is 32768 to 60999. That is about 28,200 ports for each source IP to one destination IP and port.
  - Twenty-one engines with one IP each, all connecting to one gateway address on port 443, stop near 600,000 connections. This calculation is illustrative, but it matches the flat line.
  - If the engines sit behind NAT (network address translation, which shares one public IP), the NAT's port limit for each IP is the same kind of limit.
- **Threads.** JMeter-style tools use one thread for each virtual user. Learn recommends at most 250 threads per JMeter engine. For Locust it recommends up to 500 users per engine.
  - Two million connections would need 8,000 or 4,000 engines.
  - Azure Load Testing allows at most **400 engine instances per test run** (and 1,000 engines running at once per region per subscription).

The service being "barely busy" is the clue: requests are waiting on the client side, not on the server.

**How to prove it:**

1. **Test the generator with more engines.** Use half the connections per engine and twice the engines. If the flat line moves, the generator was the limit.
2. **Compare both ends of the connection.** Latency seen by the client rises, while server processing time, the accept queue (new connections waiting) and gateway CPU stay flat.
3. **Read the client errors.** You see "Cannot assign requested address" (`EADDRNOTAVAIL`) and connection timeouts on the engines, with no matching rejections on the server.
4. **Test against an empty target.** Point the generator at a very simple echo server. Record the generator's own limit before every large run.

**2. Production architectural fix**

1. **Make generator health a rule for a valid test.** For each engine, record CPU, memory, ports in use, connection errors and event loop lag. Loop lag is delay in the program's main loop. Mark the run invalid, not failed, if any engine goes over 75% CPU (Learn's health limit). Do the same if its loop lag goes over, say, 50 ms.
2. **Use event loop clients for long connection tests.** One asynchronous process can hold tens of thousands of mostly idle connections. At 50,000 per VM (illustrative), 2 million needs about 40 VMs plus 30% spare. Run them as your own node pool or scale set. Keep Azure Load Testing for request rate and message rate tests, where its engine design fits well.
3. **Get more ports.** Give each generator several source IPs. Offer several gateway front addresses or ports. Widen the local port range. Each extra (source IP, destination) pair adds about 28,000 connections.
4. **Place the load where the audience is.** If 45% of viewers are in Asia (illustrative), put 45% of the connections there. Azure Load Testing can split one test across up to **5 regions**, but only for public endpoints. For private network paths, run your own generator pools in each region.
5. **Model behaviour, not only the number.**
   - Ramp up: 2 million over 10 minutes is about 3,300 new TLS handshakes a second.
   - Reconnect storm: 2 million in 60 seconds is about 33,000 a second. This is what really loads the gateway CPU after a deployment.
   - Normal running: real heartbeat intervals, channel subscriptions and the burst of 900,000 messages at the winner reveal. Measure delivery delay with timestamps that are sent back to the sender, so differences between machine clocks do not give wrong results.
6. **Safety check.** Every big run starts with a 5-minute calibration of the generator. Results without it are not published.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Managed Azure Load Testing engines | No servers to run. Built-in dashboards. | One thread per user and a cap of 400 engines limit the connection count |
| Self-hosted event-loop fleet | Millions of connections, in any region or VNet (private network) | You own the tools, metrics and clean-up |
| Multi-region generation | Realistic delay, edge and DNS routing | Needs more quota and coordination. The managed service works only with public endpoints. |

**Where this stops working:** when the realism you need is in the last part of the path (mobile networks, device CPU, the mobile operator's NAT). No cloud load generator can copy that. Use real user monitoring and a small set of test devices.

**Edge cases and exceptions:**

- **TIME_WAIT during reconnect tests.** When the client closes a connection, the port stays in TIME_WAIT (a waiting period) before it can be used again. So a reconnect storm test runs out of ports faster than a steady test. Let the server close the connection, or spread reconnects across more source IPs.
- **A generator that is easier than real life.** The test client may resume TLS sessions (reuse an earlier encryption setup). Real devices may not be able to after a deployment, because the server's ticket keys changed. Then the test skips the most expensive handshakes. Turn session resumption off for the cold reconnect test.

#### Follow-up question and quick answer

> **Follow-up:** The generator is fixed, and now the gateway flattens at 1.4 million. How do you know it's the gateway this time?
>
> **Quick answer:** The generator is healthy and the calibration run passed. So look at the server side: accept queue overflows, rising memory per connection, gateway CPU or file descriptor limits near their maximum. Add gateway pods. If the limit rises in the same proportion, the gateway was the limit.

> 🔗 **Go deeper:** [Worked estimate 3: live comments and WebSocket connections](#sd-numbers/h-worked-estimate-3-live-comments-and-websocket-connections) · [Deep dive 1 · Connection management at 15 million sockets](#sd-case-chat/h-deep-dive-1-connection-management-at-15-million-sockets)

### Q172. Year-round performance environment the CFO wants gone

> **Scenario.** A global shop spends a fifth of its non-production cloud bill on a full-size performance test system. It runs all year but is used only six weeks before peak, and its results still differ from production by 30%. The CFO wants it shut down. How do you choose between short-lived full-size systems, smaller ones with calculated scaling, and testing in production? How do you show the return on each?

> **The idea:** A test system is useful only if it matches what you need to prove. Different questions need different kinds of test.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the company pays all year for a copy of its online shop, but uses it for only six weeks. The copy does not even behave like the real shop. The finance chief wants the money back. The risk is losing the only full practice run before the busiest weeks of the year.

**The everyday analogy:** a family that holds one big wedding a year does not leave a large party tent standing in the garden all year. It rents one for the weekend, built to the same plan each time. Practising in a hall with a different shape (the always-on environment that has slowly changed) tells you little about where people will queue for food. Where the analogy fails: a tent company always has tents. A region may not have your VM size on the day, so you need reservations for that period.

#### Architectural answer

**1. Root cause / core challenge**

The CFO is right about the bill but wrong about the answer. Six weeks of use in 52 weeks is about 12% use. Worse, an environment that is full size but 30% different from production does not give reliable results either. So it fails on both cost and evidence.

The 30% difference usually comes from things that size does not fix:

- data volume and skew (uneven spread), which change index depth, the chosen query plan and cache hit ratio;
- settings and SKU differences that grow over time, because people maintain the environment by hand;
- dependencies replaced by fakes, so their delay is missing;
- load generators in the wrong region, so the network paths are different.

**How to prove it:** replay one recorded hour of production traffic in the environment. For each tier, compare processing time, cache hit ratio and query plans. That splits the 30% into named causes.

The real question is: what decision does each test support, and what is the cheapest evidence whose error you know?

**2. Production architectural fix**

1. **Sort what you test into groups.**
   - Linear tiers (stateless pods): the capacity of one pod is enough to know.
   - Shared limits (database log rate, locks, partition counts, cache memory): need full size or production.
   - Things that exist only in production (real CDN state, outside suppliers, the mix of users): need testing in production.
2. **Temporary full-size environments for shared limits.** Use the same IaC (infrastructure as code) modules and SKUs as production to build the environment. Give it a masked copy of the data (sensitive values hidden). Run it for, say, three periods a year (illustrative).
   - The cost drops to about the hours used plus the time to build it: often 15-25% of always-on (illustrative).
   - Two problems: quota, and capacity in the region on the day.
   - Azure's on-demand capacity reservations guarantee capacity, but Learn says you pay the VM's pay-as-you-go price whether you use it or not. So keep them only for the test period.
3. **Scaled-down models for continuous checks.** Measure the capacity of one unit and the curve showing where each tier fills up. Then estimate bigger sizes with a queueing model. This works only for linear tiers. Tune the model again after every peak using production data.
4. **Test in production for the rest.** Use shadow traffic, and test orders that are marked from start to end. Add load outside peak hours with clear stop rules (see [Q168](#perf-m04/h-q168-shadow-traffic-proves-ranking-at-three-times)).
5. **Show the return for each option in one table:**
   - running cost per year;
   - **prediction error**: test p99 compared with production p99 at the same load (target within 10%);
   - problems found before peak, weighted by how much harm they would have done;
   - performance incidents at peak that were not caught.

   Express the harm as lost orders per peak hour. If one hour of slow checkout at peak loses more orders than the environment costs in a year, the argument ends quickly.
6. **Governance.**
   - The CFO and CTO decide in the FinOps forum (the group that manages cloud costs).
   - Platform engineering owns the templates.
   - SRE (site reliability engineering) owns the safety controls for testing in production.
   - The environment's cost is tagged and shown for each test campaign. So a team that asks for a full-size run sees what it costs.

**Roll out in phases:**

- Quarter 1: tune the environment and write it as code.
- Quarter 2: first temporary run, next to the old environment.
- Quarter 3: remove the always-on environment. Keep a small "perf-lite" part for pipeline gates.

**3. Key trade-offs**

| Option | Fidelity | Cost | Risk |
|---|---|---|---|
| Always-on full size | Medium (drifts) | Highest | Low |
| Ephemeral full scale | High if built from production IaC | Low to medium | Capacity on the day |
| Scaled-down plus model | Good for linear tiers only | Lowest | Wrong for shared constraints |
| Testing in production | Highest | Low compute, high engineering | Customers are affected if safety controls fail |

**Where this stops working:** when the full-size data cannot legally be copied, even masked, or the VM sizes cannot be obtained when needed. Then keeping capacity reservations all year costs almost as much as the always-on environment. Testing in production becomes the main evidence.

**Edge cases and exceptions:**

- **Data that cannot be rebuilt in a day.** Restoring and warming a masked copy of many terabytes can take longer than the test period. Time the restore in quarter 1. Keep a masked copy ready and updated.
- **Problems that take days to appear.** Memory leaks, index fragmentation and expiry of certificates or tokens appear only in long tests (soaks). Plan one test of several days each year, or let production canaries catch these.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks for one number to decide on. What do you give?
>
> **Quick answer:** Give the cost for each percentage point of prediction error removed, compared with the expected lost orders at peak. The always-on environment gives about 70% accuracy at its full price. A temporary one built from production code should give 90% or more for much less money. So it wins, unless the tuning shows otherwise.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Capacity planning on Azure: methods, not magic numbers](#sd-numbers/h-capacity-planning-on-azure-methods-not-magic-numbers)

### Q173. Five tools and no comparable percentiles

> **Scenario.** A social media group's 12 brands use five load-testing tools and report different percentiles over different time windows. So no two results can be compared. One brand passed "p95 under 1 second" by measuring only the time to the first byte. How do you set a group standard for tools, measure definitions, load models and reporting, without disturbing teams whose pipelines already work?

> **The idea:** Results can't be compared if each tool measures something else. Agree the definitions before choosing tools.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** twelve brands each say "we are fast", but each measures time in a different way. So nobody can compare them. One brand's pass did not even time the whole page. Leaders make spending decisions from numbers that do not mean the same thing.

**The everyday analogy:** in a railway network, one station says a train is on time if it leaves the first platform on schedule. Another says it is on time if it reaches the last stop within five minutes. A train can be on time by the first rule and 40 minutes late by the second. That is the difference between time to first byte and time to last byte. To compare stations, you need one definition, not identical clocks. Where the analogy fails: a train arrives once. A streamed response arrives bit by bit, so even "last byte" must be defined.

#### Architectural answer

**1. Root cause / core challenge**

Five tools are not the problem. **Nobody has defined what is measured.** The same service can honestly report 400 ms or 1.4 seconds, depending on choices that nobody wrote down:

- **Which timer.** JMeter's "latency" runs from just before the request to the **first** byte of the response. "Elapsed" runs to the **last** byte. The brand that passed at 1 second measured the first. So the time to transfer the data never counted.
- **Which time window.** The average of per-minute p95 values is not a p95. You cannot average percentiles. Combining per-engine p95 values has the same problem.
- **Which requests.** All calls mixed together, or each named transaction.
- **Which load model.** A closed model hides queues (coordinated omission). An open model shows them.
- **What counts.** Whether warm-up is included, and whether fast failures stay in the data, which makes the percentile look better.

**How to prove it:** run one test service with known behaviour through all five tools and the current reports. The difference between their "p95" values, in milliseconds, shows the board the size of the problem.

**Worked example:** one test, two minutes (illustrative).

- Minute 1: 9,000 requests, all about 200 ms.
- Minute 2, during a slow period: 1,000 requests, all about 2,000 ms.
- Average of the per-minute p95 values: (200 + 2,000) ÷ 2 = 1,100 ms.
- The true p95 of all 10,000 requests: the slowest 5% is 500 requests. All of them are in minute 2, so the p95 is about 2,000 ms.
- The dashboard shows a slow tail that is almost half the real value.

**2. Production architectural fix**

1. **Publish the measurement rules first, and choose tools second.**
   - Latency is the time seen by the client to the last byte, for each named transaction. Report time to first byte separately.
   - Report p50, p95, p99 and maximum, with the number of samples, for the steady period only.
   - Failed requests are left out of latency, but checked through the error rate.
   - Calculate percentiles from raw samples or histograms that can be combined, never from averaged percentiles.
2. **Standardise the workload model.** Each test states its arrival rate (open model for public endpoints), transaction mix, think time, data skew and duration in a reviewed profile file.
3. **One result format, many tools.** Every approved tool exports the same record into one data store (for example a Log Analytics or Azure Data Explorer table). Then dashboards and comparisons work whatever tool was used.
4. **A recommended path, not a rule.** Offer Azure Load Testing as the managed default, with templates, result export and pipeline tasks. Note one detail when you map metrics: its `response_time_ms` criterion supports percentiles up to p99.99, but `latency` only up to p99. Existing tools can stay if they pass certification.
5. **Certify tools by testing them.** Run the test service through each tool. A tool is certified when its p95 and p99 are within 5% (illustrative) of the known values.
6. **Introduce it without breaking pipelines:**
   - Weeks 1-2: publish the rules and the result format.
   - Weeks 3-8: build adapters (converters) and report **both** ways. Old pass and fail gates keep working, and new metrics are shown next to them.
   - Next quarter: group reports and launch reviews accept only results that follow the rules.
   - After that: new projects start on the recommended path. Old tools are removed when their next major upgrade is due.
7. **Governance.**
   - A performance guild (a cross-team group) under the architecture forum owns the rules.
   - Brands own their pipelines.
   - Exceptions go into a list, each with an end date.
   - Success is measured by the share of most important (tier-1) journeys reporting in the standard way. Also by the time needed to compare two brands, which drops from weeks to minutes.

```json
{
  "schema": "perf-result/v1",
  "brand": "brand-07",
  "transaction": "feed-load",
  "clock": "last-byte",
  "window": "steady-state",
  "arrivalModel": "open",
  "rps": 4200,
  "samples": 1512000,
  "p50Ms": 180, "p95Ms": 610, "p99Ms": 1120,
  "errorPct": 0.4,
  "tool": "azure-load-testing",
  "histogramRef": "blob://perf/run-8841/hist"
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Single mandated tool | Easiest comparison | Breaks working pipelines and annoys teams |
| Contract plus certified tools | Results can be compared without disruption | Adapters and tool checks must be maintained |
| Dual reporting period | No pipeline breaks | Two sets of numbers for a quarter |

**Where this stops working:** when a tool can export only summary percentiles, not raw samples or histograms. Its results cannot be combined or calculated again. That tool must be replaced, not adapted.

**Edge cases and exceptions:**

- **Streamed responses.** For a feed that sends items one after another, the last byte may arrive minutes later or never. Define the timer for each type of transaction, for example "time until the first 20 items are shown".
- **Hidden client retries.** A tool that retries without telling you turns a failed request into a slow success, which makes the error rate look better. The rules must say retries are off, or that each attempt counts as its own sample.

#### Follow-up question and quick answer

> **Follow-up:** A brand says its old 1-second time-to-first-byte target was agreed with product. Do you void it?
>
> **Quick answer:** No. Keep it, rename it as a time-to-first-byte target, and add a last-byte target next to it. Then the board report compares the same things. The brand loses nothing that was agreed, only the confusion.

> 🔗 **Go deeper:** [Averages hide, percentiles show](#sre-kql/h-averages-hide-percentiles-show) · [Standards vs freedom: a paved road, not a cage](#ea-tech-strategy/h-standards-vs-freedom-a-paved-road-not-a-cage)

### Q174. Rate-change rush with untestable bureau APIs

> **Scenario.** A mortgage lender must prove its new platform survives a rush of eight times normal applications after a rate change. But its credit-check and identity providers do not allow load tests against their APIs, and limit it to 200 requests a second. How do you test the whole flow with simulators built from real delay patterns? What contract and design evidence covers what simulators cannot prove?

> **The idea:** You can simulate a supplier you can't test, but not change its limit. Design for that limit and put it in the contract.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** when interest rates change, very many mortgage applications arrive at once. The lender must prove it can cope, but it is not allowed to load test the credit check companies it depends on. If it gets this wrong, applicants give up just when demand is highest.

**The everyday analogy:** a restaurant kitchen is preparing for its busiest Friday. Its fish supplier delivers only so many boxes an hour and refuses to join a practice run. So the chef practises with a stand-in, who delivers at the speeds recorded on past busy nights. Where the analogy fails: on the real night, every restaurant orders from the same supplier. Past records cannot show this. So contracts and a second supplier still matter.

#### Architectural answer

**1. Root cause / core challenge**

There are two questions here, and only one is about your platform.

1. **Can the platform handle 8 times the applications?** You can test this with simulators.
2. **Does the whole process still work when vendors limit you to 200 requests a second?** Do the sums (illustrative).
   - Normally there are 15 applications a second, with 2 vendor calls each, so 30 requests a second.
   - At 8 times, you need 240.
   - Above 200, the vendor's limit sets your throughput.
   - The extra 40 a second becomes a backlog that grows by 144,000 calls an hour, unless the design can hold it.

There is also a shared risk that no simulator shows. A rate change affects **every lender at once**. So the credit bureaus get a rush from the whole market just when you need them most. Their response time at that moment is the one number you cannot measure in advance.

**2. Production architectural fix**

1. **Design for the limit before you test it.**
   - Give each vendor its own rate limiter (token bucket) on your side, set below the contract limit, say 180 requests a second. Add a bulkhead (separate resources, so one slow vendor cannot block the others) and a circuit breaker (stops calling a failing service for a while).
   - Make vendor checks asynchronous: say "application received" now, and send the decision later.
   - Give priority by stage (applications about to complete first, new quotes last). Reuse results for as long as your contract allows.
2. **Build simulators from production data, not from the vendor's documents.** From 90 days of traces, work out for each endpoint:
   - the latency spread (p50, p90, p99 and p99.9), especially on past busy days;
   - how latency grows as you get close to the rate limit;
   - the types of errors: timeouts, 5xx (server errors) and 429 ("too many requests") with `Retry-After`;
   - payload sizes, and past outages.
3. **Check the simulators against reality.** Replay one recorded hour of production with the simulators in place. Your platform's measurements must match production within 10% (illustrative) before any capacity result counts.
4. **Run the 8 times test from start to end** through your real platform, with the simulators limiting to 200 requests a second. Prove three things:
   - the backlog does not grow without limit;
   - p99 seen by customers stays within target;
   - the queue clears within the promised decision time after the rush.
5. **Then test your assumption about the vendor.** Run again with simulators at 2 and 4 times their production p99, and at half the rate limit. This shows where your design fails if the bureaus slow down during a market rush.
6. **Cover the rest with contract and design evidence:**
   - **Contract:** a promised rate, plus an extra burst allowance for rate-change events that you announce in advance. Latency percentiles at that rate. A duty to tell you about capacity problems. Audit reports or a joint capacity exercise. Incident reporting. Your country's rules on third parties and outsourcing may require some of these.
   - **Design:** a second credit bureau and identity provider, to take over or share the load. A reduced mode, such as a provisional decision with checks done later, if company policy allows.
   - **Correctness:** tests at a low rate in each vendor's test system (sandbox). They prove the data format and behaviour, not capacity.
7. **Governance.**
   - The head of lending operations accepts how long decisions may take.
   - The vendor management team owns the contract terms.
   - The architecture team owns the simulators and their accuracy records.
   - The risk team approves the evidence documents.

```mermaid
flowchart LR
  T["Production traces<br/>90 days"] --> F["Fitted latency and<br/>error profiles"]
  G["Load generator<br/>8x arrivals"] --> P["Lending platform"]
  P --> Q["Token bucket<br/>180 rps per vendor"]
  Q --> SB["Bureau simulator"]
  Q --> SI["Identity simulator"]
  F --> SB
  F --> SI
  P --> M["Backlog, p99,<br/>drain time"]
```

**3. Key trade-offs**

| Evidence | Proves | Cannot prove |
|---|---|---|
| Calibrated simulators | Your platform's capacity and how the backlog behaves | How the vendor behaves when the whole market rushes |
| Contractual burst commitment | The vendor is responsible, and there is a notice process | That the vendor will really deliver |
| Second provider | Real extra capacity from a different source | That it is cheap: it splits your volume and weakens your price |

**Where this stops working:** the bottleneck may be the vendor's response time during the rush, not its rate limit, and no contract will promise a value. Then only a second provider, or an asynchronous process with a longer promised decision time, closes the gap.

**Edge cases and exceptions:**

- **Bursts hidden inside an average.** A token bucket may average 180 a second. If the bucket is large, it can still release many more in one second after a quiet period. The vendor may count per second. Keep the bucket small. Treat `Retry-After` as the minimum wait, not a suggestion.
- **Reused results expire while waiting.** A credit result that you reuse within its allowed time can expire while the application waits in the backlog. Check it is still valid at decision time. Count the new calls in your rate budget.

#### Follow-up question and quick answer

> **Follow-up:** The bureau agrees to a one-hour joint test at 400 requests a second. How do you use that hour?
>
> **Quick answer:** Use the hour to tune your simulator, not to pass a test. Run 100, 200, 300 and 400 requests a second for 10 minutes each. Record their response time spread at each step, and put those curves into the simulator. Then every future practice run uses measured vendor behaviour.

> 🔗 **Go deeper:** [Q169. Thirty isolated tests never cover payday](#perf-m04/h-q169-thirty-isolated-tests-never-cover-payday) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

> **Mini-challenge:** A retail group's peak sign-off pack shows checkout passing at "p99 300 ms" for a forecast of 9,000 requests a second. Here is the small print. It used 3,000 virtual users with no think time. It measured 9,100 requests a second at a 330 ms average response. The p99 is the mean of eight engines' p99s, and engines averaged 88% CPU. You are the Enterprise Architect asked to sign. What do you reject, and what should the group standard demand instead?

<details><summary>Answer</summary>

Reject all of it, for three reasons.

1. The model is closed: X = N ÷ (R + Z) = 3,000 ÷ 0.33 ≈ 9,100. So throughput only reflects the response time. If R rises to 1 second, the generator sends only 3,000 a second. It slows down exactly when real shoppers would pile up, and the requests it never sent are never recorded (coordinated omission).
2. The average of eight p99 values is not a p99. Percentiles must come from combined histograms or raw samples.
3. At 88% CPU the engines are above Learn's 75% healthy limit. So the generator may be the bottleneck. The run is invalid, not passed.

The group standard should demand:

- open arrivals at 9,000 a second, plus a spike with retries;
- latency timed from when each request should have started to the last byte, for each named transaction;
- timeouts counted as failures;
- engine health as a rule for a valid run;
- one result format, so every brand's runs can be compared.

See [Q166](#perf-m04/h-q166-closed-model-test-hides-on-sale-queueing) and [Q173](#perf-m04/h-q173-five-tools-and-no-comparable-percentiles).

</details>

## Chaos engineering and failover performance (Q175–Q182)

### Q175. Cold secondary region breaks the instant-payment deadline

> **Scenario.** A pan-European instant-payments processor's failover drill moves 6,000 TPS to the second region in 4 minutes. But p99 then rises from 120 ms to 3.5 seconds for 25 minutes. Caches and connection pools are empty, and the second AKS cluster has to grow from 20% capacity. The scheme's end-to-end limit is 10 seconds, and some payments time out. How do you make speed during failover, not only the failover itself, meet the target (SLO)?

> **The idea:** Moving traffic is only half of failover. The second region also needs warm caches, connections and enough capacity.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when the payment system switches to its backup region, the switch itself is quick. But the backup is not ready. So payments become very slow and some miss a legal 10-second limit. Each timeout leaves money in an unknown state and is a rule break that the regulator can count.

**The everyday analogy:** a city's main bus depot floods. On paper the routes move to the backup depot in four minutes. But only a fifth of the buses there have fuel, the engines are cold and drivers are still being phoned. Passengers wait half an hour at stops for a service that has officially moved. Where the analogy fails: a depot cannot cheaply run a few routes every day to stay ready. But a region can carry a small part of real traffic.

#### Architectural answer

**1. Root cause / core challenge**

The drill met its recovery time target but missed the target that really matters. Traffic moved in 4 minutes. **Speed** only recovered after 29 minutes.

**Capacity.** The secondary region has only 20% of what it needs.

- 6,000 TPS arrive, but capacity is about 1,200 TPS. So utilisation (load ÷ capacity) is 5.
- The backlog grows by about 4,800 payments every second until pods and nodes arrive.
- The chain is: HPA (pod autoscaler), then pods waiting, then the cluster autoscaler, then VM start, image download and readiness check. Each step takes minutes.

**Cold state** (nothing is warmed up).

- With empty caches, every read goes to the database just when it is busiest.
- With empty connection pools, thousands of TLS and database handshakes happen at once. This can reach the server's connection limit.
- Runtime JIT (compiling code) and dependencies (HSM sessions, payment scheme gateways) warm up using live payments.

**The deadline is shorter than it looks.** Regulation (EU) 2024/886 requires the money to arrive within 10 seconds. The SCT Inst rulebook (the euro instant payment rules) gives the payer's PSP (payment service provider), the payee's PSP and the clearing system **9 seconds in total**.

The processor gets only a part of that. So with a 3.5-second p99, the slowest payments go over budget once network and other parties are added.

**How to prove it:** on one timeline from the drill, plot pending pod count, node count, cache hit ratio, new database connections per second and p99.

**2. Production architectural fix**

1. **Write a speed SLO for failover.** For example: "within 5 minutes of moving traffic, p99 is at most 250 ms at 6,000 TPS." In every drill, measure "time to SLO", not only time to move traffic.
2. **Keep capacity ready. Do not wait for scaling.** For a 10-second payment system, the secondary's compute must exist before failover.
   - **Active-active:** each region carries half and is big enough to take all of it.
   - **Hot standby:** set the node pool minimum to the full load size.
   - If that costs too much, keep spare nodes with low-priority placeholder pods. AKS reserves PriorityClass -10 for these overprovisioning pods. Real pods push them out in seconds.
   - Use zonal **on-demand capacity reservations** for the node VM size, so you can get the nodes during a regional event. You pay pay-as-you-go prices whether you use them or not. Reserved instance or savings plan discounts apply.
3. **Keep the secondary warm with real traffic.** Send a steady 10-20% of read and verification traffic there (illustrative). Then caches, pools, JIT and dependency sessions stay active. Set minimum pool sizes and keep-alive settings for the database, HSM and scheme gateways.
4. **Pods are ready only after warm-up.** A pod is marked ready only after test payments have used its pools and most used code.
5. **Control admission during the move.** Accept only as much as the secondary has proved it can handle warm. Reject the rest quickly and clearly, so the money is returned cleanly. Do not let them time out with an unknown status. Drop work that cannot finish before its deadline.
6. **Protect the database from a flood of cache misses.** Load the most used keys into the cache after failover. Combine requests for the same key. Limit how fast the cache is refilled.
7. **Safety check.** Run a drill every month with load shaped like peak. The drill fails if time to SLO is more than 5 minutes, even if the failover itself "succeeded".

**3. Key trade-offs**

| Option | Time to SLO | Cost | Notes |
|---|---|---|---|
| Cold standby, autoscale | 20-30 min | Lowest | Breaks a 10-second payment limit |
| Placeholder pods plus reservations | About 2-5 min | Medium | You pay for nodes. Pods start fast. |
| Active-active, each sized for 100% | Seconds | About double compute | Always warm |

**Where this stops working:** when the cold part is a shared dependency that you cannot warm up in advance. Examples are a scheme connection or an HSM partition that becomes active only on failover. Spare compute does not help then. That dependency needs its own active-active setup, or a warm standby promised in a contract.

**Edge cases and exceptions:**

- **Placeholders that real pods cannot use.** Pushing out a placeholder only helps if the payment pod can run on that node. If node selectors, taint tolerations or zones are different, payment pods stay waiting. Give placeholders the same scheduling rules.
- **Warm traffic that warms the wrong code.** If the 10-20% you send is read only, then write paths, HSM signing sessions and the scheme gateway stay cold. Include some test payments that go end to end, not only reads.

#### Follow-up question and quick answer

> **Follow-up:** Finance won't pay for a full-size secondary. What is the minimum?
>
> **Quick answer:** Keep enough warm capacity to carry peak TPS until the autoscaler catches up, plus placeholder pods and reservations for the rest. If scaling takes 8 minutes and traffic moves in 4, everything above warm capacity is rejected quickly during those minutes. The business then decides if that loss costs more than the spare capacity.

> 🔗 **Go deeper:** [Q954. Grey failure triggers and partial failover for payments](#sa-m20/h-q954-grey-failure-triggers-and-partial-failover-for-payments) · [Q521. Cold cache after a zonal loss floods Azure SQL](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql)

### Q176. Losing one zone overloads the other two

> **Scenario.** A fashion marketplace runs across three availability zones at 70% CPU in each. A Chaos Studio test (a planned failure) shuts down one zone's AKS nodes. The other two then need 105% of their capacity. p99 climbs from 200 ms to 6 seconds, and the cluster autoscaler takes 11 minutes to add nodes. How much spare room should each zone keep? How do you choose between idle spare capacity, faster scaling and dropping some work?

> **The idea:** When one zone fails, the others share its work. Keep enough spare room so they stay below full.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shop runs in three separate data centres (zones) in one region, and each is fairly busy. When one stops, the other two get more work than they can do. Pages take six seconds for eleven minutes. On a sale day, shoppers leave.

**The everyday analogy:** a road toll station has three booths, each busy 70% of the time. If one closes, the other two must serve more cars than they can. So the queue grows every minute and does not settle. A replacement worker takes eleven minutes to arrive, and the manager only phones after cars are already queuing. That is like an autoscaler that reacts to waiting pods. Where the analogy fails: a toll station can let cars through for free in an emergency. Your version, load shedding (dropping less important work), only works if you decided in advance what to drop.

#### Architectural answer

**1. Root cause / core challenge**

The sums: three zones at 70% is 210 units of work. Two zones must carry it, so each runs at 105%. Above 100%, the queue grows with no limit. A p99 of 6 seconds is the expected result, not a surprise.

The rule: you have n zones and want the remaining ones to stay at or below a utilisation u_max after losing one. Then each zone must run at no more than **u_max × (n − 1) ÷ n**.

- Suppose the p99 SLO holds up to 75% CPU. Find this from the latency and utilisation curve, as in [Q162](#perf-m04/h-q162-running-slot-booking-hot-breaks-its-p99).
- Then each zone may run at 75% × 2/3 = **50%**.

Part of the 11 minutes is caused by your own setup:

- The cluster autoscaler reacts to **pending pods** (pods waiting for a node), not to CPU. So HPA must first create pods that cannot be placed.
- Learn notes the autoscaler **is not zone-aware**. The scale sets choose the zones. With one node pool per zone, the pool in the dead zone keeps failing to scale. Learn says the autoscaler may then pause that pool for up to 30 minutes.
- Strict rules for spreading pods across zones can leave pods pending, because the autoscaler's simulation finds no valid node.

**How to prove it:** on one timeline, plot pending pods per zone, autoscaler events (`ScaleUp`, `FailedScaleUp`, backoff), node `Ready` times and p99.

**2. Production architectural fix**

Use all three methods, each sized for its own job.

1. **Fixed spare capacity for the first 15 minutes.** Going from 70% to 50% per zone needs 70 ÷ 50 = 1.4 times the compute. That alone often costs too much, so combine it with steps 2 and 3. For example, run at 60% per zone. The other two reach 90% before anything is dropped.
2. **Faster scaling.**
   - Run placeholder pods at PriorityClass -10 (the value AKS reserves for overprovisioning). They hold room for one zone's worth of pods on running nodes. Real pods push them out in seconds.
   - Download images in advance and make start-up shorter, so pods are ready sooner.
   - Use one node pool per zone with `--balance-similar-node-groups`, as Learn recommends. When a zone is lost, set the dead zone's pool maximum to its current count. Then the autoscaler does not waste attempts there.
   - Keep zonal capacity reservations for the node VM size in each zone. When a real zone fails, every customer of Azure tries to scale into the other zones at once.
3. **Load shedding and brownout** (running with fewer features). Turn off non-critical work: recommendations, personalised search ranking, review boxes. Dropping 15% of load, with zones at 60%, gives the others 90% × 0.85 = about 77%. That is inside the SLO.
4. **Test again the right way.** In Chaos Studio Workspaces, the **Compute Zone Down** scenario targets the node scale sets. Limit it to the cluster's `MC_` resource group (where AKS keeps its infrastructure). Note that it does not cover node pools created by node auto-provisioning. Run it with load shaped like production. Pass only if p99 stays within the SLO for the whole run.

| Per-zone steady state | Survivors after loss | With 15% shed | Extra compute vs today |
|---|---|---|---|
| 70% | 105% | 89% | None |
| 60% | 90% | 77% | About 17% |
| 50% | 75% | 64% | About 40% |

**3. Key trade-offs**

- **Fixed spare capacity:** works at once and is predictable, but you pay for unused capacity all year.
- **Faster scaling:** cheaper. But during a real zone outage the region may be short of capacity, and then it fails, unless reservations support it.
- **Shedding:** almost free. But the product team must agree what to turn off, and you must test it, or it will not work when needed.
- Running at 60%, plus placeholder pods, plus brownout is usually the cheapest mix that keeps p99 in target.

**Where this stops working:** when the bottleneck is a stateful tier (one that holds data) that cannot add capacity in minutes. An example is a zone-redundant database that is already near its limit. Spare pods will not help. That tier needs its own N+1 sizing (one spare more than needed).

**Edge cases and exceptions:**

- **Stateful pods on zonal disks.** A locally redundant (zonal) managed disk attaches only in its own zone. So a pod using one cannot move to another zone. Zone-redundant disks can follow. So copies of such pods must already exist in every zone.
- **Batch jobs take the spare room first.** Pods at default priority also push out placeholders. So a batch job can take the spare room before checkout needs it. Run batch jobs on separate pools. Or give them a priority below checkout and above -10, so checkout can still push them out.

#### Follow-up question and quick answer

> **Follow-up:** Zone losses are rare. Why not accept the 11 minutes and save the headroom?
>
> **Quick answer:** Calculate the cost. Expected loss is the chance of a zone failure during peak hours, times 11 minutes of almost complete checkout failure. Add the real outage case where the autoscaler cannot get nodes at all. If that is less than the cost of running at 60% plus placeholder pods, accept it, and write the decision down with a named owner. In practice, the answer for peak season is usually to buy the spare capacity for those weeks only.

> 🔗 **Go deeper:** [5. NAP NodePool and headroom](#k8s-autoscaling/h-5-nap-nodepool-and-headroom) · [Q956. Zone shutdown chaos misses grey failure](#sa-m20/h-q956-zone-shutdown-chaos-misses-grey-failure)

### Q177. Write-region failover moves European writes abroad

> **Scenario.** A social network writes posts to Cosmos DB in one write region, with two read regions. A drill forces the write region to fail over. Writes stop for more than a minute. Then European users' p99 write time rises from 15 ms to 180 ms, because the new write region is in North America. How do you design the drill, the failover order and the write layout so that failover keeps posting speed within the feed target?

> **The idea:** With one write region, every write travels to it. Moving that region can put it far from most of your users.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the social network saves every new post in one place. A practice drill moved that place to North America. So for a minute nobody could post. After that, Europeans' posts took twelve times longer to save.

**The everyday analogy:** every parcel in a town must be stamped at one post office. Its closure plan says "use the next office on the list". The list was written years ago and names an office across the ocean. So now every parcel crosses the sea to be stamped and comes back. Where the analogy fails: with multi-region writes you can stamp at two offices at the same time. That is exactly why you then need a rule for conflicts.

#### Architectural answer

**1. Root cause / core challenge**

Three separate facts combine here.

- **With a single write region, every write goes to that region.** This is true whatever the SDK's preferred region list says. Once the write region moves to North America, every European post crosses the Atlantic and back, plus retries. That is how 15 ms becomes 180 ms.
- **The priority order chose North America.** The read region with the next failover priority becomes the write region. Nobody ranked the regions by where the writers are.
- **The drill looked better than reality.** Taking a region offline (forced failover) paused writes for about a minute. In a real outage, Learn warns that **service-managed failover can take an hour or more** to be declared and started. Writes are not possible until then, unless you force the failover yourself or use per-partition automatic failover.

**How to prove it:** SDK diagnostics show which region each write used. Split p99 write latency by the user's location and by the region used, before, during and after the drill.

**Worked example:** how 15 ms becomes 180 ms (all numbers are illustrative except the two p99 values).

| Step | Before failover | After failover to North America |
|---|---|---|
| Client to write region | In the same region, a few ms | About 80 ms round trip across the Atlantic |
| Commit and acknowledge | About 10 ms | About 10 ms |
| One retry after a timeout or throttle, in the slowest requests | Rare | Another full round trip |
| p99 write latency | 15 ms | About 180 ms |

The pause also has a cost. At 2,000 posts a second (illustrative), a 60-second pause means 120,000 posts failed or waited.

**2. Production architectural fix**

1. **Fix the priority order now.** Add a second European region and give it failover priority 1. A failover from Europe to Europe keeps the round trip short. The cost is the RU/s (request units, Cosmos DB's unit of throughput) and storage for one more copy.
2. **Choose the write design to match the SLO.**
   - **Per-partition automatic failover (PPAF).** It moves only the affected partitions, usually within about 3 minutes. The Cosmos DB team announced it as generally available (GA) in June 2026, included in the Business Critical tier. Check the current Learn page, which may still say preview.
   - **Multi-region writes.** Europe and North America each write locally. Learn says no downtime is expected with multiple write regions when SDKs have `ApplicationRegions` or `PreferredRegions` set. Learn's reliability guide links multiple write regions to the Business Critical tier. Strong consistency is not available, and you need a rule for conflicts.
   - **Accounts by home region.** One European account and one North American account, each with its own local failover. This also makes data location rules easier. The price is that global feeds must read from both accounts.
3. **If you choose multi-region writes, make conflicts harmless.** Posts are only added, with unique IDs, so they rarely conflict. Likes and counters need designs that merge well, such as one counter per region, added together when read. Do not use "last writer wins" for them.
4. **Design the drill as an experiment.**
   - **Normal behaviour (steady state):** write load shaped like production, from Azure Load Testing engines in Europe and North America.
   - **Hypothesis:** European p99 post latency stays at or below 25 ms (illustrative feed SLO) within 2 minutes of the fault, and no confirmed post is lost.
   - **Fault:** the Chaos Studio Workspaces **Offline region** action on the account, or a forced failover. Learn advises: first turn off service-managed failover, force the failover, watch, then move back and turn it on again.
   - **Stop rule:** error rate above 2%, or European p99 above 500 ms for 3 minutes.
   - **Measure:** seconds when writes were impossible, p99 by location, failures to read your own write (session tokens), and replication lag (copy delay).

```mermaid
flowchart LR
  EU["European users"] --> W1["Azure Cosmos DB<br/>West Europe write"]
  NA["North American users"] --> W2["Azure Cosmos DB<br/>East US write"]
  W1 <-->|"async replication"| W2
  W1 -.->|"failover priority 1"| R1["North Europe<br/>read region"]
  W2 -.->|"failover priority 1"| R2["West US<br/>read region"]
```

**3. Key trade-offs**

| Topology | European write p99 after failover | Cost and complexity |
|---|---|---|
| Single write, EU priority 1 | Near in-region | One more region. Writes still pause. |
| Single write plus PPAF | Near in-region. Partial pause of about 3 min. | Business Critical tier |
| Multi-region writes | Always local. No planned pause. | Business Critical tier, conflict rule, no strong consistency |

**Where this stops working:** when the business needs one global, strictly ordered record of writes, such as a single list of unique usernames. Multi-region writes cannot give that. So that one container stays single-write and accepts a pause, while posts use multi-region writes.

**Edge cases and exceptions:**

- **Reading your own write just after failover.** A read may go to a region that does not yet have the user's latest data. The SDK then waits or retries elsewhere, and the user cannot see their own post for a short time. Measure this in the drill, and show a local copy of the post at once.
- **A new client for each request.** Some apps create a new SDK client for each request. That repeats the account information lookup and makes the pause longer. Use one client per process.

#### Follow-up question and quick answer

> **Follow-up:** With multi-region writes, what happens to a European post if West Europe fails mid-write?
>
> **Quick answer:** The client gets an error or timeout, and the SDK retries in the next preferred region. If the first write was confirmed but not yet copied, it may appear later in the conflict feed when the region returns. So posts need IDs that make repeats safe (idempotent), and a job must process the conflict feed.

> 🔗 **Go deeper:** [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) · [Q682. Multi-region writes or failover for an EU CRM](#sa-m14/h-q682-multi-region-writes-or-failover-for-an-eu-crm)

### Q178. Resilience testing evidence for 400 bank services

> **Scenario.** An EU banking group must show under DORA (an EU resilience law) that its key payment and card services survive serious but realistic disruption. But only 12 of its 400 services have ever been tested with faults, and none measured throughput while damaged. How do you build a group testing programme that ranks services by business impact, measures delay and throughput during faults, and gives evidence supervisors will accept?

> **The idea:** Surviving a test is not enough evidence. Measure speed and throughput while something is broken, starting with the most important services.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank must convince its regulator that payments and cards keep working when things break. But it has tested only a few systems that way, and never measured how much work they do while damaged. Without proof, the bank will find its weak points during a real outage.

**The everyday analogy:** an office tower has 400 floors, but only 12 have ever held a fire drill, always at 7 a.m. when the floors are empty. The fire officer wants to know how long the stairs take when everyone is on them, and which floors must leave first. Where the analogy fails: a fire is much the same on every floor. Bank services fail in different ways (often slow rather than stopped). So the list of test situations matters as much as how many services you cover.

#### Architectural answer

**1. Root cause / core challenge**

DORA has applied since 17 January 2025. It asks for more than "we survived a failover".

- **Article 24(6):** all firms except micro-firms must test, at least once a year, all ICT (IT) systems and applications that support critical or important functions.
- **Article 25(1):** the list of tests includes scenario-based, performance and end-to-end testing.
- **Article 11(6):** response and recovery plans are tested at least once a year, including switching between the main infrastructure and backup capacity.
- **Article 24(4) and 24(5):** testers must be independent, whether from inside or outside the firm. Every problem found must be prioritised, classified and fixed, with internal checks that it is really fixed.

Testing only 12 of 400 services, with no throughput data while degraded, fails on both coverage and quality. The hidden problem is that "tested" has no agreed meaning. Today a pod restart and a region switch under peak load both count as one tick.

**How to prove the gap:** list each critical or important function with its services and dependencies. For each, note the last test date, the situation tested, and whether throughput was measured during the fault.

**Worked example:**

- Coverage today is 12 ÷ 400 = 3% of services.
- Suppose tier 0 (the most important) is 50 services (illustrative, in the range of 40-60).
- Each needs four test situations a year: zone loss, region switch, a slow dependency and a supplier outage.
- That is 200 test runs a year, about four a week.
- One central team cannot run all of these alone. So product teams run their own tests on a shared platform.

**2. Production architectural fix**

1. **Rank by business impact.** Do a business impact analysis for each critical or important function: payments, card authorisation, ATM, online banking. Use tracing and the CMDB (the database of IT components) to find every service and shared dependency on each path: DNS, identity, HSM, mainframe, card scheme links. Usually 40-60 services end up in tier 0 (illustrative). Shared dependencies often matter more than any single application.
2. **Turn "withstand" into numbers for each function.** For example (illustrative):
   - card authorisation keeps at least 95% of peak TPS with p99 at most 300 ms during a zone loss;
   - it returns to its SLO within 10 minutes of a region switch.

   Link these numbers to the bank's impact tolerances.
3. **Build a library of severe but believable situations:**
   - zone loss and moving out of a region;
   - a dependency becoming slow. This is a "grey failure", not a clean outage;
   - loss of an ExpressRoute circuit or HSM partition;
   - an outage at a third-party processor;
   - cutting off part of the network after a cyber attack;
   - restoring data after it is damaged.
4. **Always test under load.** Chaos Studio Workspaces scenarios combine actions with starting and stopping Azure Load Testing, for example the "DB Failover Under Load" template. Every run records the same measures: how much throughput remains, p99 during the fault, time to detect, time to return to the SLO, and data lost.
5. **Create the evidence pack automatically.** Workspaces produce a scenario report (actions, timing, status). Learn says clearly that this shows what ran, not whether the application passed. So combine it with your monitoring data. Each pack contains:
   - the plan, hypothesis and approvals;
   - a statement that the tester is independent;
   - results compared with the tolerance;
   - problems found, with owners and dates, and the retest result.

   Store packs so they cannot be changed, and link them to the list of critical functions.
6. **Roll out in stages.**
   - Quarter 1: the 12 services already tested plus the shared dependencies, in an environment like production.
   - Quarters 2-3: all of tier 0, with at least one controlled test in production per function each year.
   - Quarter 4: tier 1.

   A central resilience platform team provides workspaces for each business area, load profiles and dashboards. Product teams run their own tests.
7. **Governance.**
   - The management body (board) approves the programme.
   - The second-line risk team (an independent risk function) questions the situations and tolerances.
   - Internal audit checks the evidence.
   - A monthly operational resilience meeting tracks coverage, overdue problems and retest pass rates.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Production-like environment first | Safe, and covers services quickly | Supervisors will ask how it compares with production |
| Controlled production tests | Most believable | Needs change control and protection for customers |
| Central platform, team-run tests | Can grow to 400 services | The platform team needs funding, and teams must learn the practice |

**Where this stops working:** for tests that would really move money or customer data, such as a real switch of a live card scheme link. Those need exercises agreed with the card scheme and discussion-based (tabletop) evidence, not injected faults.

**Edge cases and exceptions:**

- **A shared dependency tested through only one service.** You may test an HSM or DNS fault only through card authorisation. That says little about ATM or online banking, which use the same dependency. Record the evidence against the dependency and against every critical function that uses it.
- **Suppliers you cannot break.** You can simulate a processor outage on your side (block outgoing traffic, add errors at the gateway), but you cannot test their side. Also get the supplier's own test evidence, and make sure your contract gives you the right to see it.

#### Follow-up question and quick answer

> **Follow-up:** A supervisor asks why a passing test with p99 at 280 ms during a zone loss proves anything, when production traffic is higher in December.
>
> **Quick answer:** It proves nothing unless the load was shaped like the peak. That is why every run records the arrival rate as a share of the forecast peak, and tier 0 runs at 100% of it or more. In the evidence pack, show the load curve next to the latency curve.

> 🔗 **Go deeper:** [Q998. DORA reporting, privilege and blameless review after a payments outage](#sa-m20/h-q998-dora-reporting-privilege-and-blameless-review-after-a-payments-outage) · [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)

### Q179. Backup payment provider throttles at a third

> **Scenario.** A global shop sends card payments through two providers and assumes either can take all the traffic. A chaos test turns off one. The other starts refusing at 1,800 authorisations a second, against a 4,500 peak, and asks for a week's notice to raise the limit. How do you turn two-provider failover into a managed capacity promise, with regular tests, contract terms and weighted routing, not just a line on a diagram?

> **The idea:** A backup provider is only real if it can take the load. Agree the capacity and test it often.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the shop assumed that if one card payment company failed, the other would take every payment. But the backup can handle only 40% of the busiest rush. On a peak day, it would turn away more than half of paying customers until the first provider recovers.

**The everyday analogy:** it is like a small emergency spare tyre. It sits in the car boot, and your checklist says "spare: yes". Only when you fit it on a dark motorway do you read the lower speed limit printed on its side. Where the analogy fails: you cannot negotiate with a tyre, but you can with a provider. A full-size spare is a term in the contract, and the provider will charge for it.

#### Architectural answer

**1. Root cause / core challenge**

The diagram promised a backup that no contract covered. The sums:

- 1,800 out of 4,500 is 40%.
- At peak, moving all traffic rejects 2,700 authorisations every second.
- So 60% of payments are lost while the other provider is down.

This happened for predictable reasons:

- The provider set your limit for the share of traffic it normally sees, not for your worst day.
- A week's notice means the capacity is a **business agreement**. No circuit breaker can create it.
- The failures are linked. If the main provider has an outage for everyone, every shop moves to the same few backups at once. So even a raised limit is shared capacity.

**2. Production architectural fix**

1. **Put the capacity in the contract.** Each provider promises to carry 100% of your forecast peak plus a growth margin. That is 5,500 a second by next peak, with a 20% margin (illustrative). Add:
   - latency percentiles at that rate;
   - failover with no notice;
   - a peak calendar shared in advance;
   - the right to test every quarter;
   - money back (service credits) if the promised rate is not delivered.

   Expect providers to ask you to promise a minimum volume in return. That is the price of this insurance.
2. **Split traffic between providers all the time.** Run, say, 60/40 or 50/50 instead of 100/0. Then both providers' limits, fraud models, links with card-issuing banks and connection pools stay active. Differences in approval rates appear in normal data, not during an incident. Keep within the contracted limits using a rate limiter (token bucket) for each provider.
3. **Control admission during a failover.** When one provider is down, accept only up to the other's promised rate. Hold retries in a short queue. Send the extra customers to other options: digital wallets, saved-card payments on the same provider, or "pay on confirmation" for low-risk orders. Never let retries keep hitting a provider that is limiting you.
4. **Test it regularly, in production.** Every quarter, outside peak hours, move 10%, then 50%, then 100% of traffic to each provider for 15 minutes each. Then do a peak-shaped practice before the busy season. Test systems (sandboxes) do not have production limits, so only production tests count as evidence.
5. **Check the parts underneath.** Two providers may share an acquirer (the bank that processes card payments), a token vault or a cloud region. When that shared part fails, they act as one provider.
6. **Keep it as a capacity list:**

| Provider | Committed rate | Observed peak share | Headroom | Last 100% test | Contract renewal |
|---|---|---|---|---|---|
| A | 5,500 a second | 2,700 | 2,800 | 2026-10 | 2027-06 |
| B | 1,800, to raise | 1,800 | 0 | 2026-11 | 2027-03 |

   (Illustrative figures.)

**Governance and who decides:**

- The payments product owner owns the risk.
- The procurement team negotiates the terms.
- The architecture team owns routing and tests.
- Finance accepts the cost of volume promises, compared with the sales at risk.
- A readiness review before peak approves the list. Any provider with spare capacity below 100% of peak needs an exception approved by senior leaders.

**Measure success** by spare capacity compared with peak for each provider, failover test pass rate, and approval rate and p99 when one provider takes 100%.

**3. Key trade-offs**

- **Split by weight:** both stay active and tested, but you may lose lower prices for high volume with each provider.
- **Contracted burst capacity:** may need a minimum volume or a fee. That is still cheaper than losing 60% of payments for an hour.
- **Other payment methods:** a cheap way to take overflow, but fewer customers complete the purchase and only some can use them.
- **A third provider:** smaller promises from each, but more integration and account matching work.

**Where this stops working:** when the failing part is below both providers, such as a card scheme or issuer processor outage. No provider contract helps then. Only stand-in approval rules and clear messages to customers help.

**Edge cases and exceptions:**

- **Saved cards that cannot move.** Cards stored as tokens in provider A's vault often cannot be charged through provider B unless the customer enters them again. Network tokens or a vault you can move avoid this. Today that saved-card share cannot fail over at all.
- **Double authorisations.** A request that timed out at provider A may still have been approved. Trying again at B puts a second hold on the customer's card. Send a unique merchant reference for each attempt, and cancel the extra one at A.

#### Follow-up question and quick answer

> **Follow-up:** The provider offers "best efforts" to scale within an hour instead of a committed rate. Accept?
>
> **Quick answer:** Accept it only for the growth margin, not for the base amount. "Best efforts" during a market-wide problem means you wait behind every other merchant. The promised rate must cover 100% of peak. Best efforts can cover forecast error above that.

> 🔗 **Go deeper:** [Q953. Active-active, warm standby or pilot light per capability](#sa-m20/h-q953-active-active-warm-standby-or-pilot-light-per-capability) · [Fail closed vs fail open](#azure-production/h-fail-closed-vs-fail-open)

### Q180. Losing one fraud-scoring replica breaks the budget

> **Scenario.** A card company's fraud model runs on three GPU-based AKS pods per region. It scores 6,000 authorisations a second, using 50 ms of a 150 ms budget. A chaos test kills one pod. p99 jumps to 400 ms as queues build on the other two, and authorisations time out into the card scheme's stand-in processing (the scheme decides instead). How do you size to survive losing one copy, and when do you switch to a cheaper model?

> **The idea:** Losing one of three copies removes a third of the capacity. The rest must still be able to carry the load.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a card issuer's fraud checker runs on three machines. Losing one makes the other two so slow that card payments miss their deadline. The card network then decides using simpler rules. It lets some fraud through or declines good customers.

**The everyday analogy:** airport security has three scanner lanes, each nearly full. One scanner breaks. The queues at the other two grow every minute, because passengers arrive faster than two lanes can handle. A good supervisor does not wait for a new scanner. Once the queue passes a set length, she sends people through a quicker hand check. Where the analogy fails: the airport fast lane is only for low-risk travellers. The backup model scores everyone, so its limits must be stricter, not softer.

#### Architectural answer

**1. Root cause / core challenge**

With three replicas, losing one is a **33% capacity loss**. Normally each pod scores 2,000 a second. After one is killed, each must score 3,000.

Suppose a pod can do at most about 2,500 a second (illustrative: 80% busy at normal load). Then the two remaining pods are at 120%, and each queue grows by 500 requests every second:

- after 1 second, a new request waits 500 ÷ 2,500 = 200 ms;
- after 2 seconds, it waits 400 ms.

The 50 ms slice is used up within the first second. Authorisations then miss the card scheme's response deadline and go to **stand-in processing**, where the scheme decides for the issuer using simpler settings.

The autoscaler cannot save this. A new GPU pod needs a node, drivers and loading the model, which takes minutes. The budget is in milliseconds. **So spare capacity here must already exist.**

**How to prove it:** on one timeline, plot queue depth per pod, batch size, GPU use and the scoring p99 against authorisation timeouts.

**2. Production architectural fix**

1. **Size each region with one spare (N+1), using the time slice.**
   - Pods needed = ceil(λ ÷ (u_max × μ)) + k.
   - λ is the arrival rate and μ is what one pod can do. u_max is the highest safe utilisation. k is the number of pods you can lose at once, and ceil means round up.
   - Take λ = 6,000, μ = 2,500 and u_max = 70%. At 70%, p99 still fits in 50 ms (find this by load test). That gives ceil(3.43) + 1 = **5 pods**.

   If pods are spread over 3 zones and you must survive a zone loss, k is the largest number of pods in one zone. Six pods, two per zone, is safer than five.
2. **Use more, smaller replicas.** Six smaller GPU slices (or smaller GPU SKUs) instead of three large ones mean that losing one pod loses 17% instead of 33%. Check that grouping requests into batches still works well after the split.
3. **Limit the queue.** Limit each pod's queue to μ × 20 ms, which is 50 requests at 2,500 a second. Anything beyond that would wait too long for the slice. So reject it at once, do not queue it.
4. **Switch to the backup model based on the deadline, not on failure.** Send the remaining time budget with each request. If the expected queue wait plus model time is more than what is left of the 50 ms, use a cheaper model at once:
   - a CPU gradient-boosted model (a simpler tree-based model) trained to copy the GPU model, running in about 5 ms (illustrative);
   - or a rules engine with stricter limits.

   A slightly weaker score in 10 ms is better than a timeout that gives the decision to stand-in.
5. **Govern the backup model like any other model.**
   - The fraud strategy and model risk teams approve its measured precision (how many alerts are real fraud) and recall (how much fraud it catches).
   - They set the stricter limits for declining or asking for extra checks.
   - Its usage rate is a measured indicator (SLI): alert when more than 1% of traffic uses the backup for 5 minutes.
6. **Prove it every month.** In a chaos test, kill one pod under peak-shaped load. Pass only if:
   - p99 scoring latency stays at or below 50 ms;
   - the backup model rate stays below the agreed limit;
   - no stand-in is triggered.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| N+1 GPU replicas | Full model quality when a pod is lost | 33-67% more GPU, unused most of the year |
| Smaller, more replicas | Each failure loses less | Batching may be less efficient |
| Deadline-based fallback model | No stand-in, and cheap | Weaker fraud detection while it is in use |

**Where this stops working:** when a whole region's GPU pool is lost, or a model bug affects every replica at once. Then the backup is no longer a rare case but the main path for hours. Plan its fraud loss cost like any business risk.

**Edge cases and exceptions:**

- **GPU memory, not processing power, sets the limit.** The remaining pods take bigger batches to keep up. They may run out of GPU memory, or each batch may take more than the 50 ms slice. Limit batch size by latency, and measure μ at that limit.
- **Deadlines sent as clock times.** You may send the remaining budget as a fixed time of day. Then a 20 ms clock difference between services uses 40% of the slice. Send the remaining milliseconds as a length of time instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not hedge each scoring request to two pods to protect the tail?
>
> **Quick answer:** Hedging (sending a second copy of a request) helps with a few slow requests, not with lost capacity. With one pod gone, the others are already over capacity. Extra copies add load when there is none to spare. Hedge only when utilisation is below a set limit, and use spare capacity and the backup model for losses.

> 🔗 **Go deeper:** [Formula: queue time and end-to-end latency](#sre-async-tracing/h-formula-queue-time-and-end-to-end-latency) · [Q94. GPU model-load cold start and a locked environment](#sa-m02/h-q94-gpu-model-load-cold-start-and-a-locked-environment)

### Q181. Region evacuation capacity that was never funded

> **Scenario.** A social platform runs active-active in three regions at 60% of capacity each, and assumes it can move all traffic out of any one. A practice day shows the other two would need 90%. Traffic moves in about a minute, but AKS and Cosmos DB take 10 to 20 minutes to scale, and two shared services were never in the plan. How do you set a group rule for spare capacity to empty a region, and pay for it across 80 teams?

> **The idea:** A plan to empty one region needs spare room in the others. If nobody pays for that room, the plan can't work.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the platform promised that if one of its three regions went dark, the other two would serve everyone. But nobody paid for the spare capacity, and two shared services were missing from the plan. In a real outage, users everywhere would see slow feeds or errors.

**The everyday analogy:** in a housing estate, every family agrees that if one block floods in the rainy season, its residents will move into the other two blocks. But every flat is already 60% full. Nobody bought spare mattresses, because each family thought another would. And nobody remembered that the estate's only water pump is in the block most likely to flood. Where the analogy fails: families can squeeze in for a night. Servers above 100% cannot squeeze. They queue, and latency grows with no limit.

#### Architectural answer

**1. Root cause / core challenge**

The evacuation plan (moving all users out of a region) is a promise nobody paid for.

**The sums.**

- Three regions at 60% is 180 units of work.
- Two remaining regions then run at 90% each.
- To keep them at, say, 70% (where p99 stays good), each region may run at only 70% × 2/3, about **47%**.
- That means 28% more capacity than today.

**The timing gap.** Traffic moves in about a minute. AKS and Cosmos DB scaling take 10-20 minutes. During that time, the remaining regions run very busy or drop requests.

Cosmos DB has a special trap. Raising RU/s within the current physical partitions (10,000 RU/s each) is instant. Going higher needs partition splits, which Learn says usually take **4-6 hours**. If the autoscale maximum is set too low, you cannot fix it during an evacuation.

**The hidden dependencies.** Two shared services were never in the plan, because the plan was built from what teams said, not from traces.

**Why nobody paid.** Each of the 80 teams would pay for spare capacity that protects the whole platform. So each team buys too little.

**2. Production architectural fix**

1. **Publish an evacuation capacity standard for each tier.**
   - **Tier 1:** survive the loss of any one region at forecast peak, with p99 inside the SLO, using capacity that already exists for the first 20 minutes.
   - **Tier 2:** survive it with reduced features.
   - **Tier 3:** may be switched off during an evacuation.

   Each service states its evacuation needs in vCPU and RU/s per region. The instant maximum throughput of each Cosmos DB container must cover its evacuation load.
2. **Reduce the cost before paying for it.**
   - **Brownout:** agreed reduced modes, such as no recommendations or lower video quality, cut evacuation load by 15-25% (illustrative).
   - **Capacity that can be taken back:** batch and machine learning jobs in the remaining regions are stopped during an evacuation, so their capacity becomes spare. If 20% of each region runs such jobs, much of the 28% is already paid for.
   - **Cheap spare capacity in Cosmos DB:** with autoscale you pay for the RU/s actually reached each hour, with a minimum (check current pricing). So a high maximum with partitions split in advance costs much less than unused nodes.
   - **Reserved nodes:** for AKS, keep placeholder pods plus zonal capacity reservations for the gap the steps above cannot cover. You pay pay-as-you-go prices for reservations whether you use them or not, but reserved instance and savings plan discounts apply.
3. **Pay for it centrally, then share the cost.** Treat spare capacity like an insurance payment in a central resilience budget, shared by tier. Show each team a resilience charge on top of its cost per 1,000 requests. Then the cost is visible, but no team decides alone whether to buy it.
4. **Find dependencies from traces.** Build the map of evacuation dependencies from distributed traces and network traffic data. Every shared service must meet the tier of its most important user.
5. **Prove it in stages.**
   - Quarter 1: list everything, map dependencies, fix Cosmos DB maximum throughput.
   - Quarter 2: tier 1 spare capacity and brownout switches.
   - Quarter 3: evacuate the smallest region outside peak hours.
   - Quarter 4: a game day (planned failure practice) that evacuates a region with peak-shaped load.

**Governance and measurement:**

- The CTO and CFO approve the standard and budget in the architecture and risk forum.
- The platform team owns the tools and methods.
- Each team owns its own statement of needs.
- Success is measured by:
  - the share of tier 1 services that meet the standard;
  - the gap not yet funded (vCPU and RU/s per region, moving towards zero);
  - time to return to the SLO after evacuation in game days.

**3. Key trade-offs**

| Lever | Cost | Risk |
|---|---|---|
| Static headroom at 47% | About 28% more compute all the time | Lowest |
| Pre-emptible batch as headroom | Batch work is delayed during evacuations | Batch owners must accept being stopped |
| Brownout modes | Features are lost for minutes to hours | Must be tested, or they fail |
| Autoscale only | Cheapest | Overloaded for 10-20 minutes, and regions may run short |

**Where this stops working:** when a whole region is short of capacity during a real regional event, because every Azure customer moves into the same remaining regions. Only capacity you already hold, reserved or running, counts then. Anything you plan to scale into may not exist.

**Edge cases and exceptions:**

- **Regions of different size.** One region may carry 45% of traffic because it serves the largest market. Losing it loads the others more than the two-thirds formula suggests. Size each pair of remaining regions for the loss of the largest one.
- **Data location rules block evacuation.** Some users' data must stay in one legal area. They cannot be moved to a region outside it. For them, the standard is zone resilience inside the region plus a reduced mode, not moving to another region.

#### Follow-up question and quick answer

> **Follow-up:** A team argues its service is stateless and scales in 2 minutes, so it needs no headroom. Agree?
>
> **Quick answer:** Agree only if the 2 minutes are proven in a real evacuation: nodes can be obtained, images are cached and dependencies are warm. Even then, 2 minutes at 90% use can break p99. So the standard accepts "proven scaling time of at most 2 minutes, plus brownout" instead of spare capacity, checked in the game day.

> 🔗 **Go deeper:** [A region-evacuation runbook (outline)](#sd-multi-region/h-a-region-evacuation-runbook-outline) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q182. Game-day findings that never get fixed

> **Scenario.** A marketplace group's quarterly practice-failure days across 25 teams have produced 140 findings. For example, checkout loses 40% of its throughput when the search cluster slows. Only 15 are fixed, because fixes compete with new features. How do you turn these results into a managed list of resilience work with measured throughput and recovery targets, owners and funding? How do you show the board that risk is going down?

> **The idea:** Fixes lose to new features when their cost is unclear. Give each finding a number, an owner and a retest.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** teams keep practising failures on the shop's systems and writing down what broke. But almost none of the problems get fixed, because new features always get priority over them. The board cannot tell if risk is going down.

**The everyday analogy:** a yearly car inspection lists warnings: tyres near the legal limit, a slightly leaking brake pipe. Nothing forces a fix, so the list grows until the car fails on a wet motorway. The solution is to give each warning a cost, give it to a mechanic with a date, and remove it only after the next inspection confirms the fix. Where the analogy fails: a car has one owner. A problem like checkout versus search involves two teams. So the owner is the team whose code must change.

#### Architectural answer

**1. Root cause / core challenge**

15 of 140 is an 11% fix rate. That is not laziness. The problems (findings) lose every priority meeting because they are described in the wrong way:

- **No number.** A feature comes with an estimate of income. A finding comes with one sentence.
- **No owner or date.** Findings are put on a shared wiki, not in a team's task list (backlog).
- **No funding.** Fixes compete with features inside each team's fixed capacity.
- **No test for closing.** "Fixed" means a ticket was closed, not that a game day passed.

Many findings also involve several teams. "Checkout loses 40% when search slows" is fixed in checkout's code (it has a synchronous dependency it should not have), but it is caused by search. So neither team takes ownership.

**2. Production architectural fix**

1. **Give each finding a cost in lost orders.** Expected yearly loss = how often the trigger happens × how long it lasts × share of throughput lost × orders per minute.

   For example (illustrative):
   - search slows down 6 times a year for 30 minutes;
   - 40% of 2,000 orders a minute is lost;
   - 6 × 30 × 800 = **144,000 orders a year at risk**.

   Use incident history to estimate how often. Express everything in orders or orders per minute, which every leader understands.
2. **Set resilience targets for each user journey**, so findings are judged against a standard. For example: "checkout keeps at least 90% of throughput when any non-critical dependency slows, and returns to the SLO within 5 minutes after the dependency recovers."
3. **Use one format and one task list.** Each finding records:
   - the situation tested and the measured result compared with the target;
   - the expected yearly loss and fix options with their effort;
   - the owner (the team whose code must change) and a due date based on severity: severity 1 in 30 days, severity 2 in 90 (illustrative).

   Findings are in the owning team's backlog, with a company-wide view above.
4. **Fund it in two ways.**
   - Each team keeps a fixed share of its time for reliability work, for example 15% (illustrative).
   - A central resilience fund pays for fixes across teams and shared solutions: timeout budgets, bulkheads and fallbacks.

   A journey may miss its resilience target while the severity 1 fix is late. Then that team stops releasing features until it is fixed, or a senior leader signs an exception. This is the error budget idea (a limit on allowed failure) applied to resilience.
5. **Close only after a retest.** A finding closes when its game-day test runs again under load and passes. Fix whole groups of problems, not single cases. One rule, "no synchronous calls to non-critical dependencies on the checkout path", can close a dozen findings.
6. **Show the board that risk is falling:**
   - **remaining risk:** expected lost orders a year from open findings, as a line going down over time;
   - share of tier 1 journeys that pass their resilience targets during faults;
   - middle (median) age of open severity 1 findings, and the retest pass rate;
   - incidents that match an already-known finding: the "we knew" count, which should fall to zero.

**Governance:**

- A monthly resilience review, led by the CTO with product leaders, decides trade-offs and exceptions.
- The board's risk committee sees the trend every quarter, not the full list.

```mermaid
flowchart LR
  GD["Game day<br/>under load"] --> F["Finding vs<br/>journey target"]
  F --> Q["Price in lost<br/>orders a year"]
  Q --> O["Owner and<br/>due date"]
  O --> FU{"Funded by team<br/>share or central fund?"}
  FU --> FX["Fix the class<br/>of problem"]
  FX --> RT["Rerun scenario"]
  RT -->|"Fails"| FX
  RT -->|"Passes"| C["Close and update<br/>residual risk"]
  C --> B["Board trend"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Lost-orders pricing | Findings compete fairly with features | Frequency estimates are rough. Review them quarterly. |
| Release pause on overdue severity 1 | Fixes really happen | Product teams dislike it, and senior leaders must support it |
| Retest to close | The risk line is real | Game-day capacity must grow with the list |

**Where this stops working:** when findings are design problems (for example, the link between search and checkout needs a redesign that takes several quarters). A task list and a release pause cannot pay for those. They need a named programme in the yearly plan with its own budget, tracked on the same risk line.

**Edge cases and exceptions:**

- **Triggers that have never happened.** A region loss with no incident history gets zero expected loss and is never fixed. Use history from the cloud provider or the industry, and set a minimum severity for tier 1 journeys.
- **Fixes that move the weak point.** Separating checkout from search can reveal the next weakest dependency. The old test passes while a new one fails. When you retest, run the journey's full set of tests, not only the one for this finding.

#### Follow-up question and quick answer

> **Follow-up:** The board asks for one number. Which?
>
> **Quick answer:** The expected lost orders a year from open findings, with last quarter's number next to it. It goes down only when fixes pass a retest. So nobody can improve it just by closing tickets.

> 🔗 **Go deeper:** [Action items that actually close](#sre-postmortems-chaos/h-action-items-that-actually-close) · [GameDays](#sre-postmortems-chaos/h-gamedays)

> **Mini-challenge:** A card issuer's authorisation service runs 12 pods, four in each of three zones, each good for 1,000 authorisations a second, against a peak of 8,400. Step tests show p99 holds up to 80% utilisation. Design A grows to six pods per zone. Design B keeps four per zone, tunes the autoscaler to add pods in two minutes, and hedges slow calls to a second pod. Which survives losing a zone at peak, and why?

<details><summary>Answer</summary>

Today each pod runs at 8,400 ÷ 12,000 = 70%. Lose a zone and eight pods face 8,400 ÷ 8,000 = 105%.

**Design B** fails:

- Each pod's queue grows by 50 requests a second.
- After 10 seconds, a new authorisation waits 500 ÷ 1,000 = 0.5 seconds.
- An autoscaler that takes two minutes is far too slow.
- Hedging makes it worse, because it adds load when there is none to spare.

**Design A** follows the zone rule:

- Each zone may run at u_max × (n − 1) ÷ n = 80% × 2/3 ≈ 53%.
- That needs 15,750 a second of capacity, so 18 pods to keep the zones equal.
- They run at 46.7%. After losing a zone, the twelve remaining pods run at 70%, below the knee.

That costs 1.5 times the pods. If that is too expensive, 15 pods leave the remaining ones at 84%. Then add placeholder pods, and answer the extra requests quickly from the issuer's fallback rules instead of letting them queue.

See [Q176](#perf-m04/h-q176-losing-one-zone-overloads-the-other-two) and [Q180](#perf-m04/h-q180-losing-one-fraud-scoring-replica-breaks-the-budget).

</details>

## Enterprise performance baselines, SLOs and budgets (Q183–Q191)

### Q183. Nine hundred APIs with no shared definition of fast

> **Scenario.** A large group with banking, retail and media divisions runs 900 APIs and has no shared meaning of "fast". Teams report averages, p95 or p99 over different time windows. The board's quarterly report is all green, while complaints about slowness rose 30%. How do you define a company speed baseline, with standard measures (SLIs), percentiles, time windows and levels by business importance, and introduce it without a two-year programme?

> **The idea:** "Fast" has no meaning until everyone measures it the same way. Define what is timed, the percentile and the time window.

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** nine hundred teams each mark their own work using a different ruler. So the board sees green while customers wait. Complaints are up 30%, nobody is responsible for the slowness, and the board makes decisions from numbers that do not measure what customers feel.

**The everyday analogy:** in a hospital emergency department, the first check, the X-ray, the lab and the senior doctor each report their own average wait, all within target. The patient still waits six hours. The time between departments belongs to nobody. And a patient who hits two slow steps disappears inside every average. Where the analogy fails: hospital waits simply add up, but percentiles do not. So you must measure the p99 of the whole journey directly.

#### Architectural answer

**1. Root cause / core challenge**

The board is green because every team answers a different question, and none of them is the customer's question.

- **Averages hide the slow requests.** Suppose 98% of calls take 80 ms and 2% take 3 seconds. The average is about 140 ms and looks healthy. A customer journey that makes ten such calls hits at least one 3-second wait 18% of the time (1 − 0.98^10).
- **Long windows hide incidents.** A p95 over 24 hours ignores the slowest 5%, which is 72 minutes' worth of requests. A 40-minute slowdown in the evening can disappear inside it.
- **Measurement is in the wrong place.** Teams time their own code, after the request has already waited in a gateway or a pool. The customer's wait is in nobody's number.
- **Percentiles cannot be added up.** You cannot average 900 p99 values into one board number. So the report counts "APIs that meet their own target", which is always green by design.

**How to prove it:** take the five journeys with the most complaints. Use the edge access logs (Front Door logs the time of each request; its built-in metrics give only average, minimum and maximum, so use the logs).

Work out the share of requests slower than 1 second for each hour, and plot it next to the number of complaints. Put the teams' reported numbers for the same journeys beside it. That difference is the business case.

**2. Production architectural fix**

1. **One SLI definition.** A latency SLI is *good events ÷ valid events*. "Good" means the request succeeded within a time limit T.
   - Measure it at the outermost point the company controls (edge or API gateway), for each route and each journey.
   - A ratio can be added up across APIs and time periods. A percentile cannot.
   - Report p50, p95 and p99 only to help find problems. Always calculate them from histograms, and never average them.
2. **One measuring tool.** Require OpenTelemetry's stable `http.server.request.duration` histogram (in seconds, with `http.route`, `http.request.method` and `http.response.status_code`). Its suggested buckets (ranges) include 0.1, 0.25, 0.5, 1 and 2.5 s. Put every tier's limit on a bucket edge, so the count of good requests is exact, not estimated.
3. **Tiers by business importance, not by team** (illustrative values):

   | Tier | Examples | Threshold T | Target, rolling 28 days |
   |---|---|---|---|
   | 1 Money and orders | payments, checkout, trades | 500 ms | 99.5% |
   | 2 Customer reads | balances, search, catalogue, playback start | 1 s | 99% |
   | 3 Internal and partner | reporting, back office | 2.5 s | 95% |

   A division may make its tier stricter but never looser. Streaming and batch APIs get extra SLIs for data freshness or throughput.
4. **Standard time windows.** The SLO covers the last 28 days (rolling). Alerts use burn rates (how fast the allowed failures are used up) over two windows together, for example 5 minutes with 1 hour. The board sees each month, for each journey, the share of good events and the error budget (allowed failures) used. That is at most 30 lines, for journeys, not APIs.
5. **Ninety days, not two years:**
   - **Weeks 1–4:** measure the top 30 journeys from edge and gateway logs. Teams do not need to do any work, and this replaces the green report at once.
   - **Weeks 5–8:** give every one of the 900 APIs a tier, using the service catalogue. The business owner chooses the tier. If nobody answers, it is Tier 2.
   - **Weeks 9–12:** the platform team adds the histogram to service templates and gateway rules. Teams get it in their next release. Existing team dashboards stay. Only the number reported to leaders changes.
6. **Governance.**
   - The architecture board owns a one-page standard with version numbers.
   - The platform team owns the measurement system.
   - Each division CTO owns the tier choices and is responsible for the budget used.
   - Success is two numbers: the share of the most-complained-about journeys that meet their SLO, and how closely SLO burn matches complaints. That match should now be strong.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Edge measurement first | Covers everything at once, from the customer's view | Cannot show which service is slow until tracing is added |
| Threshold ratio over percentile | Can be added up across APIs and windows | Limits need a yearly review |
| Three tiers only | Divisions can be compared | Unusual cases ask for exceptions. Give each an end date. |

**Where this stops working:** journeys where most time is spent drawing the screen or on mobile networks. A server-side SLI can be green while users wait. For those journeys, use real user measurements as the tier's SLI.

**Edge cases and exceptions:**

- **Routes with few requests.** A partner API with 40 calls a day has about 1,120 calls in 28 days. A 99.5% target then allows only five or six slow ones, and one bad afternoon uses them all. Set a minimum number of requests for SLO reporting, and include smaller routes in their journey.
- **Teams that change the buckets.** A service may set its own bucket edges (say 0.3 and 0.75 s). That makes the good count for a 500 ms limit an estimate again. Put the bucket set in the versioned standard. In the pipeline, reject histograms that do not match.

#### Follow-up question and quick answer

> **Follow-up:** The retail division says its own p99 target is already met. Why should it accept yours?
>
> **Quick answer:** It can keep its target as an internal goal. The company number is measured at the edge, and it is the only one reported to leaders. Both may be green while complaints still rise. Then the gap is waiting between the edge and the service, and the edge SLI was built to show exactly that.

> 🔗 **Go deeper:** [The latency SLI is a threshold, not an average](#sre-slos/h-the-latency-sli-is-a-threshold-not-an-average) · [Computing percentiles honestly](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Q187. Four hundred small regressions slow the feed](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed)

### Q184. Per-service p99 targets miss checkout budget

> **Scenario.** A marketplace's checkout must reply within 800 ms at p99. It calls 11 services, five of them one after another. Each team was told to keep its own p99 under 150 ms, and all do. Yet end-to-end p99 is 1.9 seconds. Why do the per-service percentiles not add up? How do you share a time budget across one-by-one calls, parallel calls and fan-out so the end-to-end target holds?

> **The idea:** Separate targets for each service don't add up to the user's total. Share one time budget along the whole path.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every team kept its promise, but the slowest checkouts are more than twice as slow as they should be. The customer waits for all the services one after another, plus the gaps between them, just when they are about to pay.

**The everyday analogy:** in a visa office, your file passes five counters one after another. Six more clerks check things at the same time. Each clerk is quick 99 times out of 100. But eleven clerks handle your file. So about one applicant in ten meets someone having a slow moment. And nobody ever counted the walk between counters. Where the analogy fails: in software, a caller that times out can retry. That can send the same file through a counter twice, which makes the wait longer, not shorter.

#### Architectural answer

**1. Root cause / core challenge**

Three effects add together.

- **The budget was overspent from the first day.** Five calls one after another at 150 ms each is 750 ms. That leaves only 50 ms for the edge, gateway, network steps, serialisation (turning data into bytes) and the six other calls.
- **Slow tails combine.** Suppose each of the 11 calls goes over its own p99 1% of the time, independently. Then 1 − 0.99^11 ≈ 10.5% of checkouts hit at least one call slower than that call's p99. So checkout's p99 depends on roughly each service's **p99.9** (0.99^(1/11) ≈ 0.9991). A team's 150 ms p99 says nothing about its p99.9, which may well be 600 ms.
- **Nobody owns the gaps.** Each team measures time on the server side. Some time is inside nobody's measured time. This includes waiting for a client connection pool, gateway queues and calls between zones. It also includes retries (a 150 ms timeout plus one retry costs over 300 ms).

**How to prove it:** take the slowest 1% of checkout traces. Split each into the parts on the critical path (the chain that decides total time). For every call, compare the caller's client span (timed section) with the called service's server span.

The difference is network, pool waiting and retries. Expect a few calls at their p99.9 plus gap time, not one slow service.

**2. Production architectural fix**

1. **Draw the critical path.** Calls in series add up. A group of parallel calls costs as much as its slowest member. A fan-out (many calls at once) costs the slowest of N, which grows as N grows (see [Q192](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50)).
2. **Set budgets at the right percentile.** For a path of k calls, set each part's target at about p(100 − 1/k), which is p99.9 here. Adding the p99.9 values of the parts gives a safe upper limit for the path. An illustrative 800 ms budget:

```mermaid
flowchart LR
  EDGE["Edge, gateway, auth<br/>100 ms"] --> CART["Cart 50 ms"]
  CART --> PRICE["Pricing 90 ms"]
  CART --> GRP["Tax, shipping, address, promotions<br/>in parallel with pricing, max 90 ms"]
  PRICE --> INV["Inventory reserve 90 ms"]
  GRP --> INV
  INV --> FRAUD["Fraud score 100 ms"]
  FRAUD --> PAY["Payment auth 120 ms"]
  PAY --> RESP["Response, 550 ms used<br/>250 ms reserve"]
  PAY -.-> LATER["After response: loyalty,<br/>recommendations, email"]
```

3. **Make the chain of serial calls shorter.** Start the parallel group at the same time as pricing, not after it. Then the cost is the larger of pricing and the group, not the sum. Loyalty points and recommendations do not decide whether the order succeeds, so move them after the response. The critical path drops from 5 serial calls plus a group to 5 calls with a group running beside them. A shorter chain helps the most, because it reduces both the average and the slow tail.
4. **Pass deadlines along.**
   - The gateway sets one final deadline (gRPC deadlines, or a header for HTTP).
   - Each step sets its timeout to the time left minus the time its own work needs.
   - A step does not retry when the time left is less than the next service's p95.
   - Retry once, at one layer only, and only for calls that are safe to repeat (idempotent).
5. **Make optional calls really optional.** Promotions gets a strict 90 ms deadline and a fallback (no discount shown; apply it at confirmation). Only required calls make the response wait.
6. **Safety checks.**
   - Record each dependency's p99.9 from the **caller's** client span, so the gaps are counted.
   - Keep the budget table in the service catalogue next to each dependency's owner.
   - Run a peak load test that fails if checkout p99 is over 800 ms, or any part goes more than 20% over its budget.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| p99.9 component targets | The end-to-end p99 is really met | Teams need many more samples and more spare capacity |
| Moving work after the response | Removes whole steps | Data is updated a little later (eventual consistency). Failures need a correcting action. |
| Deadline propagation | No wasted work after the caller has given up | Library changes in every service |

**Where this stops working:** when one serial dependency, such as an external card scheme, has a p99.9 larger than its whole share. No budget split fixes that. Change the promise to the customer instead: accept the order and confirm the payment later (asynchronously).

**Edge cases and exceptions:**

- **Calls that are slow at the same time.** The 1 − 0.99^11 calculation assumes each call is independent. A shared database or a noisy neighbour (another user of shared hardware) makes several calls slow at once. Then fewer checkouts are slow than predicted, but those are much slower. Look for slow parts that happen together in the same trace, and remove the shared cause instead of changing budgets.
- **Clock differences with fixed deadlines.** A server whose clock is 200 ms fast thinks every request is already late and refuses it. Send the time remaining over the network instead (gRPC's own format does this), and turn it into a local deadline when it arrives.

#### Follow-up question and quick answer

> **Follow-up:** The pricing team says a p99.9 target triples its cost. Do you insist?
>
> **Quick answer:** The target applies only to the call on checkout's critical path. Pricing can answer it from a cache for each basket, worked out when items are added, which is cheap. If it still cannot meet the target, calculate the price of the gap: checkout income lost per millisecond compared with the cost of spare capacity.

> 🔗 **Go deeper:** [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos) · [Q232. Mobile BFF fan-out with deadlines and partial responses](#sa-m05/h-q232-mobile-bff-fan-out-with-deadlines-and-partial-responses)

### Q185. Market data p99.99 jitter costs members fills

> **Scenario.** A trading venue's market-data gateway sends 2 million messages a second with a p99 of 40 microseconds. But members complain about p99.99 jumps of 3 milliseconds that lose them trades. Its SLO covers only p99 over one-minute windows. How do you set targets that cover the slowest cases members care about, measure them precisely in microseconds, and decide which causes of random delay to remove first?

> **The idea:** A target on p99 ignores the rarest, slowest cases. Measure what the users of the system actually feel.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the price feed is fast almost all the time, but sometimes it stops for a few thousandths of a second. These stops happen just when prices move, when trading firms are competing to be first. So members lose trades they should have won. The venue's report cannot see the stops, so it says everything is fine.

**The everyday analogy:** on a busy holiday Friday, one barrier at a motorway toll station sticks for half a minute just as a line of buses arrives. The daily average hardly changes. But every car in that lane, at the busiest moment, is late. Where the analogy fails: drivers can see a traffic jam and change lanes. A member on one feed sees nothing until the late prices arrive, already out of date.

#### Architectural answer

**1. Root cause / core challenge**

The SLO watches a percentile that cannot see the problem, over a time window that hides it.

- **Size.** One minute is 120 million messages. A p99 ignores the slowest 1.2 million. A 3 ms stall delays everything waiting behind it, about 6,000 messages at 2 million a second. That is 0.005% of the minute, so p99 cannot see it.
- **Timing matters.** Stalls are not random. They happen when message rates jump, after a price moves. That is exactly when members are racing for fills (completed trades). So a p99.99 over the whole day makes the harm in the important seconds look too small.
- **The measurement may be wrong too.** The gateway may record the time in software after it takes a message off the queue. Then a stall also delays the timestamp. So the stall is recorded as shorter than it was (coordinated omission). Histogram buckets of 1 ms cannot measure a 40 µs p99 at all.

**How to prove it:** record hardware timestamps at the incoming and outgoing network cards (NICs), or with a network tap that adds timestamps. Calculate the time from wire in to wire out for each message.

Then compare each spike over 1 ms with per-core counters at the same moment. Check context switches, interrupts, page faults, memory clean-up or allocation events, and the incoming packet rate.

**2. Production architectural fix**

1. **Define new SLOs around what members experience** (illustrative numbers):
   - Wire-to-wire p99 ≤ 50 µs and p99.99 ≤ 250 µs, checked in **1-second windows**, reporting the worst window for each trading session.
   - At most N messages over 1 ms per trading day, published to members.
   - The same indicators calculated separately for the busiest 1% of seconds, when trades are won or lost.
2. **Measure to the microsecond.**
   - Record into HdrHistogram. Recording always costs the same small time, and you choose the precision in significant digits (3 digits keeps error within 0.1%).
   - Write one histogram per second, and combine them for any time window. Never average percentiles.
   - For synthetic test probes, use `recordValueWithExpectedInterval()`. It fills in the samples missed during stalls.
   - Take both timestamps from the same NIC clock, kept accurate by PTP (a precise time protocol). Then clock error does not look like jitter (variation in delay).
3. **Rank the causes of jitter with a list of spikes.** For every spike over 1 ms, record what else happened in that millisecond. After a week, sort causes by the total number of messages delayed, and fix them in that order. Common causes, roughly in the order they are usually found:
   - the operating system pausing the thread, and timer ticks on busy cores;
   - interrupts (including grouping of network card interrupts) arriving on the core that publishes;
   - memory allocation and garbage collection in managed code on the main path;
   - page faults on first use, and memory on a different CPU socket (remote NUMA);
   - changes in CPU speed and idle power states;
   - logging that blocks, and regular housekeeping tasks.
4. **Remove them, cheapest first:**
   - Give the important threads their own dedicated cores. Use `nohz_full` (fewer timer ticks) on those cores. The kernel documents note that interrupts and other tasks must also be moved to other cores for it to help.
   - Send network card interrupts to other "housekeeping" cores, and have the thread check the receive queue constantly (busy polling).
   - Load and lock memory in advance, and keep each thread's memory on its own NUMA node (the memory close to its CPU).
   - Make the main path allocate no memory. Write logs to a lock-free ring buffer that another core empties.
   - Keep CPU speed fixed and turn off deep sleep states on those cores.
5. **Safety check.** Replay a recorded busiest day in pre-production. The test fails on the p99.99 of the worst second, not on the daily p99.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Dedicated, isolated cores | Removes most scheduling jitter | Fewer cores left for throughput |
| Busy polling | No interrupt delay | Cores are 100% used, with more power and heat |
| 1-second SLO windows | Shows bursts | More data to store, and more noisy alerts |

**Where this stops working:** once the server is clean, the remaining delay is in network switch buffers during very short bursts, or in members' own systems. More server tuning gives nothing. The next steps are network design (multicast, buffer settings) and publishing the measurements, so members can see where their delay comes from.

**Edge cases and exceptions:**

- **The burst after a stall.** When the gateway starts again, it sends about 6,000 waiting messages as fast as it can. This burst can overflow a member's receive buffer or a switch queue. Members then see missing messages, while the gateway's p99.99 looks fine. Send the backlog at a controlled speed, and track lost messages and requests to resend alongside latency.
- **Clock changes that look like spikes.** PTP may lose its time source, and the clock is then suddenly moved. One message can then show a negative or very large delay. Reject values that are physically impossible and count them separately. Then no false 3 ms spike enters the SLO.

#### Follow-up question and quick answer

> **Follow-up:** Why not just publish the maximum latency?
>
> **Quick answer:** The maximum is one single sample, usually a rare event such as a failover. So you cannot follow it as a trend or compare one day with the next. Use p99.99 per second plus a count of messages over 1 ms as the SLO. Keep the maximum as a diagnostic value that adds an entry to the spike list.

> 🔗 **Go deeper:** [Computing percentiles honestly](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Tier 3: matching, risk latency and settlement](#fin-interview-tier3)

### Q186. Latency SLOs versus regulatory impact tolerances

> **Scenario.** A UK bank has set impact tolerances (the most disruption it accepts) for its important services, such as payments. Its engineering SLO says 99.95% of payments complete within 2 seconds. A supervisor asks how the two relate when payments slow to 30 seconds, without failing, for three hours. How do you join speed targets, error budgets and impact tolerances into one system that acts before the tolerance is broken?

> **The idea:** A speed target is an early warning, while an impact tolerance is the most disruption you accept. Link the two with clear steps of action.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** payments kept working but took 30 seconds instead of 2, for three hours. Customers gave up, tried again and paid twice. Yet the regulator's measure, as the bank wrote it, may show that nothing happened at all.

**The everyday analogy:** a commuter railway counts disruption only when trains are cancelled. One morning the signals go into safe mode, and every train moves at walking speed for three hours. Where the analogy fails: passengers on a slow train can get off and take a bus. But payment customers who give up press the button again. So a slow payment system also gets more traffic and duplicate payments, which slows it even more.

#### Architectural answer

**1. Root cause / core challenge**

The two measures work at different levels, and nothing connects them.

- **The SLO is a statistic.**
  - At an illustrative 100 payments a second, 30 days is about 259 million payments.
  - A 0.05% error budget (allowed failures) then allows about 130,000 slow payments.
  - Three hours at 30 seconds makes 1.08 million payments slow. That is about eight months of budget used in one afternoon.
  - The SLO did notice. But it reports it as a monthly percentage.
- **The impact tolerance is a length of time.** The FCA (the UK financial regulator) defines it for an important business service. It is the maximum level of disruption that can be tolerated. You measure it by a length of time plus any other relevant measures. Firms had to be able to stay within tolerance in severe but believable situations by 31 March 2025.
- **The gap the supervisor is looking for:** the bank may define "disrupted" as "payments failing". Then three hours of 30-second payments never starts the tolerance timer. Customers give up, retry and create duplicates, and the bank's own definition says nothing happened.

**How to prove it:** take the last incident where the service was slow but running. Compare its latency, minute by minute, with the written definition of disruption. If the tolerance timer would not have started, the framework has a gap.

**2. Production architectural fix**

1. **Define "disrupted" using latency you can measure.** Do this for each important business service. A minute is *disrupted* when more than X% of payments in it fail or take longer than a harm limit. An example limit is 10 seconds. Set it from the harm to customers and the payment scheme, not from what engineers find comfortable. The impact tolerance then counts disrupted minutes in a row, along with other measures such as customers and money affected.
2. **Keep the SLO as the early warning.** 2 seconds means "good". 10 seconds means "disrupted". Alerts on the 2-second SLO over two time windows call someone within minutes. Here the burn rate (speed of using the budget) is 2,000 times the sustainable rate (100% slow against a 0.05% budget). That is far above a typical 14.4 fast-burn alert level.
3. **Join the two with steps of action based on how much tolerance has been used:**

```mermaid
flowchart TD
  SLI["Per-minute payment SLI<br/>good under 2 s, disrupted over 10 s"] --> BURN{"Fast burn on the<br/>2 s SLO"}
  BURN -->|"yes"| INC["Page on-call, open incident"]
  INC --> CLOCK["Tolerance clock starts at the<br/>first disrupted minute"]
  CLOCK --> Q25{"25 percent of<br/>tolerance used"}
  Q25 -->|"yes"| PLAY["Run playbook: fail over,<br/>shed non-urgent payments"]
  PLAY --> Q50{"50 percent used"}
  Q50 -->|"yes"| EXEC["Executive incident lead,<br/>customer communications"]
  EXEC --> Q75{"75 percent used"}
  Q75 -->|"yes"| REG["Prepare regulator notification"]
```

4. **Approve the reduced modes in advance.** The responsible senior manager must decide in advance about two options. One is dropping bulk or scheduled payments to protect immediate ones. The other is switching to a second route. Deciding it at minute 90 is too late.
5. **Test the "grey failure"** (working but badly). Add "slow but not failing" situations to the scenario tests that the rules already require. Examples are a database at 20 times its normal latency, or a slow payment scheme downstream. Record time to detect, time to start the response plan and disrupted minutes as evidence.
6. **Ownership and reporting:**
   - The senior manager responsible for operational resilience owns the tolerance and the action steps.
   - Engineering owns the SLOs and burn alerts.
   - The resilience team owns the link between them. Every quarter it reports to the board risk committee: disrupted minutes per service, tolerance left and test results.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Latency in the "disrupted" definition | Catches grey failure | More incidents count against the tolerance |
| Ladder keyed to tolerance consumed | Action happens before the limit is broken | Response plans need practice |
| Pre-authorised shedding | Quick decisions | Some customers are delayed on purpose |

**Where this stops working:** when the slowdown is in a payment scheme or another bank that you do not control. The tolerance still counts. So the framework needs indicators for dependencies and another route for payments, not only internal actions.

**Edge cases and exceptions:**

- **Disruption that comes and goes.** If the slowdown starts and stops minute by minute, a timer that resets at every good minute never reaches the tolerance. Decide in advance how gaps count. For example, an episode ends only after 30 good minutes in a row (illustrative).
- **A small group with big harm.** A slowdown may affect one company customer's payroll file. It can stay under X% of all payments, while that customer misses its deadline. So give the other measures (value and customers affected) their own trigger levels in the action steps. A line in a report is not enough.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the impact tolerance at 2 seconds, so it matches the SLO?
>
> **Quick answer:** The tolerance marks harm to customers or the market that cannot be accepted. If you set it at 2 seconds, every small problem becomes a breach of regulations, and the signal becomes useless. The SLO sits well inside the tolerance as the early warning, so action starts long before the tolerance is at risk.

> 🔗 **Go deeper:** [Latency SLOs burn too](#sre-burn-rate/h-latency-slos-burn-too) · [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [Q191. Core ledger SaaS with no latency terms](#perf-m04/h-q191-core-ledger-saas-with-no-latency-terms)

### Q187. Four hundred small regressions slow the feed

> **Scenario.** A social network's 200 teams all have speed targets, but missing them has no result. p99 feed load time has crept from 900 ms to 1.6 seconds in a year, through 400 small slowdowns, none big enough to fire an alert. How do you design a company delay-budget policy that catches slow creep, gives someone ownership of the shared budget, and balances new features against speed?

> **The idea:** Many tiny slowdowns add up, though none raises an alarm. Someone must own the shared total and record every change.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the feed became 78% slower in a year, one very small change at a time, and no team broke its own rules. Users feel all of it: they see fewer posts and spend less time in the app.

**The everyday analogy:** think of a large family's electricity bill. Everyone leaves one more charger, TV box or fan on standby. Each uses a few watts that nobody notices. A year later the bill is up 78%. The fix is a meter and a limit for each room, and a rule that a new device needs an old one switched off. Where the analogy fails: a meter gives the same reading every day. A performance test gives slightly different results each run, so a 2 ms change shows only after many repeats.

#### Architectural answer

**1. Root cause / core challenge**

This is a shared resource problem (everyone uses it, nobody protects it), with a measurement problem inside it.

- **Each change is smaller than the noise.** 700 ms across 400 changes is about 1.75 ms each. If p99 varies by 5% from one pipeline test run to another, that is about 45 ms at 900 ms. So no single change can ever fail a gate. Anomaly alerts compare with the recent past, so a slow drift becomes the new normal.
- **The feed budget has no owner.** Feed load time is the total of many teams' parts of the critical path. Each team's SLO measures its own service. So all 200 can be green while the feed gets 78% slower.
- **No result means no trade-off.** If milliseconds have no price, every feature that adds 2 ms is free for the team that ships it, and everyone pays.

**How to prove it:** use traces to split today's p99 feed load by the team that owns each part of the critical path. Compare it with the same split a year ago. The differences form a list of who added what.

Usually 15 to 20 teams cause most of the growth. Some of the growth comes from demand (bigger feeds), not from code.

**2. Production architectural fix**

1. **Make the shared budget clear.** Name the feed product owner as the owner of the total budget. Give each team a number of milliseconds on the critical path. Start from today's measured split and lower it step by step towards the target, for example from 1.6 s to 1.1 s over three quarters (illustrative).
2. **Measure slow creep where you can see it.**
   - **Controlled benchmark:** every night, replay the same recorded traffic on the same hardware. Repeat enough times that a 1–2 ms change can be proved statistically (compare the whole spread of results, not single p99 values).
   - **Production record:** every week, split the critical path by team. Adjust for changes in the mix of traffic, so teams are not charged for changes in demand (see [Q189](#perf-m04/h-q189-baselines-that-flag-saturdays-and-miss-tuesdays)).
3. **Record every change, even small ones.** Each release records its change in benchmark time (milliseconds) and CPU per request. Do this even when the change is too small to be certain. These changes are added up against the team's limit. So slow creep becomes a running total instead of 400 invisible events.
4. **Give it consequences, with a policy for latency like an error budget:**
   - Inside the limit: release freely.
   - Over the limit: new work on the critical path needs an equal saving elsewhere. The other option is an exception with an end date, signed by the feed owner.
   - Over the limit for two months in a row: the team spends a fixed share of its time on speeding up. An example is 20% (illustrative). It does this until it is back inside.
5. **Give milliseconds a price, so teams can trade them.** Use tests that add delay on purpose (see [Q190](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim)) to turn milliseconds into user activity. A feature may use 10 ms if its measured gain in activity is worth more than those 10 ms. That turns an argument into a calculation.
6. **Governance and rollout.**
   - A monthly performance council, led by the feed product owner and a principal engineer, reviews the record, approves exceptions and resets limits.
   - Start with the three biggest screens (feed, profile, search), then add more every quarter.
   - The platform team owns the benchmark system and the tool that splits time by team. Product teams own their limits.
   - Success: p99 feed load back to the target, no release without a measured change, and exceptions closed on time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Per-team allowances | Clear ownership | Arguments about who caused what. Needs good traces. |
| Benchmark on every release | Catches 1–2 ms changes | Dedicated hardware and pipeline time |
| Payback capacity | A real consequence | Features are slower while a team is over its limit |

**Where this stops working:** when the growth comes from demand, not code: more posts per feed, larger friend networks, richer media. The record will show this. The fix is then in the design (preparing results in advance, smaller data), not a policy on teams.

**Edge cases and exceptions:**

- **Growth hidden behind a parallel branch.** Milliseconds count only on the critical path. A branch running beside a slower one can grow for months with no visible cost. When someone speeds up the slower branch, all that hidden growth appears at once. Track the spare time (slack) of every branch in the record, not only the critical path share.
- **One big win that pays for many losses.** A team saves 30 ms with a cache. It can then add 15 small slowdowns within its limit, and lose everything when many cache misses happen. Record savings and costs on separate lines, and also test the limit with an empty (cold) cache.

#### Follow-up question and quick answer

> **Follow-up:** Won't teams game the benchmark by optimising for the replay?
>
> **Quick answer:** The benchmark is only the early warning. The production critical path record is the official truth. Check some changes with canary comparisons in production. A team that looks good in the replay but grows in the record gets reviewed.

> 🔗 **Go deeper:** [The error budget policy: freeze rules, release gating and exceptions](#sre-slos/h-the-error-budget-policy-freeze-rules-release-gating-and-exceptions) · [Exceptions with an expiry date](#ea-governance/h-exceptions-with-an-expiry-date)

### Q188. Fast servers and slow first frames

> **Scenario.** A short-video app's server p99 is 120 ms. But real users show a p75 time to the first video frame of 3.8 seconds. This is on cheap Android phones in the markets where most new users join. Day-one retention there is half the global rate. How do you set budgets for the whole path, covering network, CDN, data size and device? Which server and delivery changes save the most time?

> **The idea:** Fast servers don't mean a fast app. On phones, network trips, data size and the device often take most of the time.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the servers answer very quickly. But a new user with a cheap phone looks at a blank screen for almost four seconds before the first video plays. Most of the wait is the phone starting up and many round trips over a slow network. Those users leave on the first day at twice the usual rate.

**The everyday analogy:** on a busy Friday night, the chef prepares your meal in two minutes. But the waiter crosses a crowded room separately for the menu, the water, the knife and fork, and your order. Putting the video's information into the first response is like one trip with everything. Where the analogy fails: every trip across a restaurant takes about the same time. But a mobile round trip in one country can take several times longer than on office Wi-Fi. So budgets are set for each group of users.

#### Architectural answer

**1. Root cause / core challenge**

The server is only about 3% of the wait. Time to first frame on a cheap phone over a slow mobile network is made of **round trips one after another**, plus **bytes**, plus **work on the device**. For example (illustrative), with a 200 ms round-trip time and about 3 Mbit/s of usable bandwidth:

| Stage | Illustrative today |
|---|---|
| Cold start to first request (process, runtime, DI, SDKs) | 1,200 ms |
| DNS, TCP and TLS to the API host | 600 ms (3 round trips) |
| Feed API call | 350 ms (1 round trip, 120 ms server, payload) |
| Manifest and init segment, on a second host | 600 ms (new connection plus 2 round trips) |
| First media segment | 800 ms (a 300 KB segment) |
| Decode and render | 250 ms |

The total is 3.8 seconds. (A cold start is when the app starts from nothing. The manifest is the file that lists the video parts, called segments.) Removing all 120 ms of server time would save only 3%. Round trips and bytes are the main cost. Each extra host name adds another connection setup.

**How to prove it:** add measurement to the app. Record timed steps from the process starting, through each stage, to the first frame on screen. Android's "time to initial display" gives the app start part. Label each record with device type, network type and country. Compare p75 and p90 for each group, not global averages.

**2. Production architectural fix**

1. **Set a total budget for each user group.** For example, p75 time to first frame ≤ 1.5 s on the standard cheap test phone in target countries (illustrative). Split it as: app start 600 ms, network setup 200 ms, feed 250 ms, first segment 300 ms, drawing 150 ms. Each part has an owner: the app team, the edge and delivery team, the feed API team and the media team.
2. **Remove round trips (usually the biggest gain):**
   - Open connections to the API and media servers as soon as the app starts. Use as few host names as possible, so one HTTP/2 connection carries everything.
   - Use TLS 1.3 with session resumption. Use HTTP/3 only if your edge supports it (check the current docs for your CDN).
   - **Put the first video's manifest and first segment URL inside the feed response**, so the player starts without another request.
   - Download the first segment of the first two videos in advance while the screen is being built.
3. **Make the first data smaller:**
   - On a cold start, begin with the lowest quality (bitrate) and raise it after playback starts.
   - Use short first segments (1–2 seconds).
   - Show a still image from the video at once.
   - Choose video formats (codecs) that the target phones decode with hardware. Check device support, because a newer format decoded by software is slower, not faster.
4. **Use the edge well.** Copy the first segments of popular videos to edge locations (points of presence) that serve those countries. Put a protective caching layer (origin shield) behind them. In Front Door, track the byte hit ratio for each endpoint. In the app, track the time spent downloading first segments. A cache miss that goes to a far server can cost more than the whole server budget.
5. **Shorten app start.** Ship Baseline Profiles (pre-compiled hints; Android's documents mention about 30% faster code from the first launch). Delay the setup of software kits (SDKs) that are not essential, and load modules only when needed.
6. **Safety checks.** A set of cheap test phones runs each release on slowed network settings. The release passes only if p75 time to first frame is within budget. A real-user dashboard by country is shown next to day-one retention (users who come back after the first day).

**Which changes buy the most:**

1. Putting the manifest in the response and connecting early (roughly 600–900 ms).
2. A lower starting quality with shorter segments (about 500 ms).
3. Copying content to the edge in advance (removes cache miss delays).
4. Faster app start.

Server tuning comes last.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Prefetching first segments | Playback starts at once | Data is wasted on videos the user skips. Limit it on paid mobile data. |
| Low starting bitrate | Fast start | Lower quality in the first seconds |
| Fewer hostnames | Fewer handshakes | Less freedom to split traffic between providers |

**Where this stops working:** on very poor networks, you cannot shrink the data below a certain quality. Then download in advance on Wi-Fi, or offer a light mode that shows a saved first feed.

**Edge cases and exceptions:**

- **Warm starts make the number look better.** A user who returns after a few minutes may find the app still running and can resume the TLS session. So the first frame appears much sooner. Mixing these into the data lowers p75, while new users are as slow as before. Label the start type on every record, and set a separate budget for cold starts.
- **Consent screens and third-party SDKs.** A consent pop-up or an analytics kit started before the feed can add a second that belongs to nobody's budget. Give third-party setup its own budget and owner. Delay it until after the first frame where law and contracts allow.

#### Follow-up question and quick answer

> **Follow-up:** Product insists new users must see HD from the first frame. What do you say?
>
> **Quick answer:** Run it as an A/B test (two versions shown to different users). Compare starting in HD with starting low and improving within a few seconds. Measure day-one retention in the target countries. Let the data decide, not personal opinion. On these networks, a fast start usually wins.

> 🔗 **Go deeper:** [How adaptive bitrate playback actually works](#sd-case-video/h-deep-dive-4-how-adaptive-bitrate-playback-actually-works) · [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) · [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see)

### Q189. Baselines that flag Saturdays and miss Tuesdays

> **Scenario.** A grocery shop's automatic delay baselines report its Saturday morning peak as unusual every week. Yet they missed a 35% p99 slowdown released on a quiet Tuesday night, which ran for nine days. How do you build baselines that allow for weekly patterns, release dates and traffic mix? How do you tell a real slowdown from a change in demand?

> **The idea:** A number can be unusual only because demand changed. Compare the same kind of work before and after each release.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the alarm gives a false warning every Saturday, so people stop listening to it. When a real problem arrived on a quiet Tuesday, it stayed silent. Shoppers had a slower site for nine days. The business paid twice: wasted attention and lost orders.

**The everyday analogy:** at Diwali, a post office's "unusual queue" alarm rings every festival week, when the office is simply busy. Meanwhile a new stamping machine, installed on a quiet Tuesday, adds a minute to every parcel, and everyone blames the season. The right question was "how long does one parcel take?", not "is the queue long?". Where the analogy fails: the postmaster can time one parcel with a stopwatch. But one request at 2 a.m. is just random noise. So software needs many samples, or a canary (new version on a small share) running side by side.

#### Architectural answer

**1. Root cause / core challenge**

Both failures come from one design. The baseline asks "is this number unusual for this time?". The real question is "did a change make the same work slower?".

- **False alarms on Saturday.** Azure Monitor dynamic thresholds (limits learned from history) start from 10 days of data and learn hourly or daily patterns.
  - They need **at least three weeks** of history to find weekly patterns, and some patterns may never be found.
  - A rule that is created again or edited, or a new metric series, never gets there.
  - Saturday's mix of traffic is also really different (bigger baskets, more slot booking calls). So a combined p99 rises for good reasons.
- **The missed Tuesday problem.** At night there is little traffic. A p99 over a few hundred requests varies a lot, so the allowed band is wide. Learn also notes that limits are calculated from the last 10 days, and slow changes in behaviour probably will not raise an alert. After nine days, the regression *is* the baseline.
- **No release information.** Nothing compared the hours after the deployment with similar hours before it.

**How to prove it:** plot p99 for each endpoint, hour by hour over five weeks, with deployment markers on top. Next to it, plot the server work for each request (CPU milliseconds, database calls). The Tuesday release shows a jump in work per request while load stays flat.

Saturday shows a change in load and mix, while work per request stays flat.

**Worked example:** use the illustrative numbers from the follow-up: a p99 of 300 ms that rose 35% to 405 ms. When limits are computed from the last 10 days, the regression slowly takes over the history:

| Days since release | Slow days in the 10-day history | What the threshold learns |
|---|---|---|
| 1 | 1 of 10 | Mostly 300 ms, but noisy night hours keep the band wide |
| 9 | 9 of 10 | 405 ms is now normal |

At night, with an illustrative 300 requests, a p99 is just the third-slowest request. So a real 35% rise hides inside the random variation.

**2. Production architectural fix**

1. **Model the week directly.** Use baselines for each hour of the week (168 one-hour groups, called bins). Learn them from at least five weeks of data. Do this for each endpoint, not each service. In KQL (the Azure log query language), `series_decompose_anomalies` accepts the season length in bins. So a weekly period with 1-hour bins is 168:

```kusto
// shape only - check table and column names in your workspace
AppRequests
| where TimeGenerated > ago(35d) and Name == "POST /slots/book"
| make-series p99 = percentile(DurationMs, 99) default = 0
    on TimeGenerated step 1h
| extend (flag, score, baseline) =
    series_decompose_anomalies(p99, 2.5, 168, "linefit")
```

2. **Adjust for the mix of traffic.** Calculate p99 for each endpoint and each basket size group. Then combine them using one fixed reference mix (this is called direct standardisation). The main number becomes "p99 at last quarter's mix". Then a heavier Saturday no longer looks like a regression.
3. **Tie every comparison to a release.**
   - Add a release marker (annotation) on every deployment. Supported Azure Pipelines tasks do this automatically. Otherwise, call the annotation REST API from the pipeline.
   - Do this for each release and each endpoint. Compare the 24 hours after the release with the same hours one week earlier. Use similar load (for example 400–500 requests a second).
   - Best of all, compare canary pods and old pods **at the same time**. Then demand is the same for both.
4. **Watch measures that do not depend on demand.** CPU milliseconds per request, dependency calls per request and response size change with the code, not with traffic. A 35% p99 rise with no change in work per request is almost always load or mix. A rise in work per request is almost always code.
5. **Write down the decision rule.**
   - It is a regression if three things are true. The jump happens at a release marker. Latency at the same load rises more than normal variation. The canary differs from the old version.
   - It is a change in demand if load or mix changed and work per request stayed the same.
6. **Add a fixed SLO as a safety net.** Keep a fixed latency SLO with a slow-burn alert (for example over a 6-hour window). Then a nine-day regression that uses up the error budget alerts within hours, whatever the baseline has learned. Review the changes per release every week.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hour-of-week baselines | No more Saturday false alarms | Needs five weeks of history. Holidays need manual changes. |
| Mix-adjusted p99 | Separates demand from code | Harder to explain to non-engineers |
| Canary comparison | Strongest evidence | Needs gradual rollout and enough canary traffic |

**Where this stops working:** on endpoints with little traffic. A few hundred requests an hour make any p99 mostly noise. For those, use test probes at a fixed rate, or longer time windows.

**Edge cases and exceptions:**

- **Clock changes.** `make-series` groups time in UTC. When clocks go forward or back, the shoppers' Saturday peak lands one group away from where the 168-group model expects it. You then get false alerts for weeks. Convert times to the shoppers' local time before grouping, and expect odd days with 23 or 25 hours.
- **Mix changes caused by the release itself.** If a release makes slot booking easier, more shoppers book slots, so the mix changes because of the code. Mix adjustment would then hide a real effect. Check work per request for each endpoint first. Adjust only for changes the release did not cause.

#### Follow-up question and quick answer

> **Follow-up:** Why not just alert on the static SLO and drop dynamic baselines?
>
> **Quick answer:** A fixed SLO catches broken limits, not regressions that stay within the limit. A 35% rise from 300 ms to 405 ms can stay under a 500 ms limit while it uses up the error budget and loses sales. You need both: the SLO to catch harm, and comparisons at each release to catch change.

> 🔗 **Go deeper:** [Time series: make-series and anomaly detection](#sre-kql/h-time-series-make-series-and-anomaly-detection) · [Change markers on every panel](#sre-pillars/h-6-change-markers-on-every-panel)

### Q190. Testing the latency-costs-conversion claim

> **Scenario.** A global shop's teams quote a rule of thumb that every extra 100 ms loses 1% of sales. They use it to justify 40% more infrastructure budget for a 200 ms p99 target on every page in every market. How do you test the claim with your own data? How do you set speed targets by page type and market from measured money impact, and decide where faster is no longer worth it?

> **The idea:** A rule of thumb from another business may not fit yours. Test with your own users how speed changes sales.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** teams want 40% more money for infrastructure. Their reason is a general rule from another company's shop many years ago. Nobody has checked it for your shoppers and pages. So you may pay for speed that nobody notices, while checkout stays too slow.

**The everyday analogy:** a cricket club is told that every minute of queue at the gates loses 1% of the crowd. So it plans three times as many stewards at every gate for every match. But members at their own gate will wait anyway, while casual fans on a rainy weekday turn back at the first long line. The sensible club opens an extra lane on random days and counts who comes in. Where the analogy fails: at a ground, you can count people who leave the queue. A shopper who leaves a slow page leaves no sign on it. That is why you need a randomised test, not a head count.

#### Architectural answer

**1. Root cause / core challenge**

The rule is borrowed, not measured. It comes from one retailer's experiments on desktop web sites almost twenty years ago, and it has been repeated far outside that situation. Three problems follow:

- **Sensitivity differs.** Shoppers on checkout, search, product pages and articles react very differently to delay. So do countries with different devices and networks.
- **Wrong measure.** Customers feel page speed, not server p99. Drawing the page on the device and mobile networks may take most of the time. Then cutting server p99 from 400 ms to 200 ms hardly changes Largest Contentful Paint (LCP, when the main content appears).
- **One target for all wastes money.** A single 200 ms target buys too much capacity where nobody notices, and perhaps too little on checkout.

So the decision is about the margin: the extra revenue from each millisecond compared with the extra infrastructure cost of each millisecond, for each page type and country.

**How to prove it:** run the measurement in the next section on two page types before the budget is approved. If the measured effect on content pages is no different from zero, the argument for one target for all fails.

**2. Production architectural fix**

1. **Start by looking at existing data, and correct for bias.** Group real user sessions by p75 page load time and compare conversion (share of visits that buy). Allow for device type, country, traffic source and basket value. Treat the result as a guess to be tested. Slower sessions come more often from cheaper devices and different shoppers, so a simple comparison makes the effect look too big.
2. **Then measure cause and effect by adding delay on purpose.** Choose a small share of sessions on chosen page types. Add 100 ms or 250 ms of server delay at random, for two to four weeks. Measure conversion and revenue per visitor. Size the test honestly. Say the normal conversion rate is 3%, and you want to detect a 1% *relative* change (0.03 percentage points). That needs about:

   n ≈ 16 × p(1 − p) ÷ δ² = 16 × 0.0291 ÷ 0.0003² ≈ 5.2 million sessions per arm.

   (p is the conversion rate, δ is the change to detect, and an "arm" is one group in the test.) Only busy page types and countries can reach this. Elsewhere, test larger delays and estimate the smaller ones between them. Or borrow from a similar country. The revenue lost in the test groups is the limited price of knowing.
3. **Add natural experiments.** Incidents, CDN changes and region-by-region rollouts give free before-and-after data. Use them to check the results from added delay.
4. **Draw two curves for each page type and country.**
   - **Value curve:** revenue per visitor against latency.
   - **Cost curve:** infrastructure cost to gain each extra 50 ms of p99 (more replicas at lower utilisation, caches, extra regions).

   Set the target where the extra revenue per millisecond equals the extra cost.
5. **Publish the tiers.** Illustrative result:

   | Page type | SLI | Target |
   |---|---|---|
   | Checkout and payment | Server p99 | 300 ms |
   | Search and product | p75 LCP, plus server p99 | 2.5 s ("good" per Web Vitals), 500 ms |
   | Content and editorial | p75 LCP | 2.5 s; no tighter server target |

   Web Vitals (Google's page quality measures) says an LCP of 2.5 seconds or less at the 75th percentile is good. That makes it a sensible customer-side reference point.
6. **Governance and funding.**
   - A performance investment board releases the budget in parts, each tied to a measured effect. (The board is a person acting for the CFO, the CTO and the digital product lead.)
   - Report return as revenue per millisecond for each page type, and cost per millisecond of p99.
   - Measure again every year, because devices, networks and the site itself change.

**Where faster is no longer worth it:** where the measured effect is too small for any practical test to detect. Or where the next 50 ms costs more than it earns. Usually these are pages that are already fast. They are also pages where the user's device, not the server, takes most of the time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Latency injection | Numbers that show cause and can be defended | A small, limited loss of revenue, and it needs approval |
| Per-page, per-market tiers | Money goes where it pays back | More targets to look after |
| Real-user SLIs for pages | Matches what customers feel | Needs measurement code on the device and a privacy review |

**Where this stops working:** new countries and new page types have no traffic to measure. Start from the most similar market with a careful assumption, and test again when there is enough traffic.

**Edge cases and exceptions:**

- **Effects that last after the visit.** A slow visit can make a return visit next week less likely. Measuring conversion only in the same session misses this. Track return rate and revenue per user for each test group, not only per session.
- **Added delay is not the same as real slowness.** Server delay affects everything equally. Real slowness often appears as an image that does not load or jerky scrolling. Treat the added-delay results as one estimate, and check them against natural experiments before you relax a tier.

#### Follow-up question and quick answer

> **Follow-up:** Isn't deliberately slowing real customers unacceptable?
>
> **Quick answer:** It is a limited experiment: a small share of sessions, a short time, a kill switch (an immediate stop) and approval. Where possible, run the opposite test: make one page faster for a random group. The other choice is to spend 40% more based on a rule that nobody has measured.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Choosing SLO targets](#sre-slos/h-choosing-slo-targets)

### Q191. Core ledger SaaS with no latency terms

> **Scenario.** A bank is moving its core ledger to a vendor's SaaS platform. The vendor's SLA (service agreement) covers availability but says nothing about speed. The bank's mobile app needs balance queries under 300 ms at p99. Early tests show 450 ms at p99 from the vendor alone. How do you set speed terms, measurement points and remedies with the vendor? What do you build around the platform if the vendor cannot meet them?

> **The idea:** An uptime promise says nothing about speed. Put speed terms in the contract, and design in case they are missed.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank's new ledger provider promises to stay switched on, but not to be fast. The provider's answers alone are already too slow for the mobile app. With no number in the contract, the bank cannot even complain.

**The everyday analogy:** a jeweller keeps stock in a vault run by a security company. The contract says the vault is open all day. It says nothing about how long the guard takes to bring a tray. So the shop keeps a counter with everyday pieces, checks it against the vault each evening, and goes to the vault only for big sales. Where the analogy fails: the counter holds real items. A read model (a copy of data made for fast reading) holds a copy of a number. So its risk is that it is out of date, which is why it shows an "as of" time.

#### Architectural answer

**1. Root cause / core challenge**

There are two problems: a contract that gives no power, and a design that puts the ledger on the live request path.

- **No power.** An availability SLA says nothing about a system that is running but slow. Without performance terms, the bank cannot enforce a number or even agree one. For an EU bank, DORA Article 30 covers contracts for IT services that support critical or important functions. They must include full service level descriptions with exact performance targets, both measured and described. A core ledger clearly counts. UK banks face similar regulator expectations on outsourcing (check the current PRA guidance).
- **The numbers do not fit.** The vendor alone takes 450 ms at p99. That is already more than the 300 ms budget, before the mobile network, edge, the bank's API layer and sign-in checks.
- **No agreed measurement points.** The vendor measures where requests arrive at its side. The bank measures where they leave its side. The difference (network distance, TLS setup, reusing connections) belongs to nobody.
- **The real question:** should a balance query go to the official record (book of record) at all, while the user waits? Most balance reads do not need to.

**How to prove it:** send test requests from the bank's side of the private connection. Split the 450 ms into network round trips, TLS and connection setup, and vendor processing. Use a vendor server-timing header if there is one.

Pass the W3C `traceparent` header so both sides can join their traces. If a third of the time is network or handshakes, part of the gap is the bank's job to fix.

**Worked example:** split the 300 ms mobile budget. Only 300 ms and 450 ms come from the question:

| Segment | p99 allowance |
|---|---|
| Mobile network and edge | 100 ms |
| Bank API layer and authentication | 50 ms |
| Left for the vendor at point B | 150 ms |
| Vendor measured today | 450 ms, three times its slice |

Even if the bank's share were zero, 450 ms would miss 300 ms. So we need the 150 ms contract term below, and a read model whatever the vendor agrees to sign.

**2. Production architectural fix**

1. **Agree where to measure.** A is where requests leave the bank. B is where they arrive at the vendor. C is the vendor's processing time. The SLO is written for B (the vendor controls it). A is reported to help both sides find problems.
2. **Negotiate performance terms for each API** (illustrative values):
   - Balance read p99 ≤ 150 ms at point B, measured monthly over all calls outside agreed maintenance time.
   - Throughput: the latency targets still apply at up to three times the forecast peak TPS.
   - Rights: a joint load test before launch and every year, and timing data for each request with trace information.
   - Notice before releases that may change performance.
   - Remedies that get stronger step by step: money back, then a fix plan with dates. If the problem continues, the right to take over (step in) or end the contract.
   - Hosting in the bank's main Azure region with private network connections, so distance is not a factor.
3. **Fix the bank's own part.** Use a private connection in the same region. Use long-lived pooled connections (no TLS handshake on each call). Allow no reads that need many calls.
4. **Build a balance read model anyway.** Take the vendor's posting events or change feed into a store the bank owns, close to the mobile API. Answer balance requests from it in tens of milliseconds, with an "as of" time.
   - Set a target for how old the data can be, for example 99% of postings visible within 2 seconds (illustrative), and alert on delay.
   - Add pending items from the bank's own channels, so a payment the customer just made appears at once.
   - Compare with the vendor's snapshots every day.
   - Decisions that need the official value, such as checking funds for a payment, still call the vendor.
5. **Governance.**
   - The vendor management office owns the contract terms.
   - The architecture board owns the read model pattern and the checks that it matches.
   - A quarterly performance review with the vendor uses point B data that both sides have agreed.
   - Record the read model as a copied (derived) system in the outsourcing register and in the exit plan.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Contractual latency SLOs | Can be enforced and audited | The vendor may charge for them, and negotiation takes time |
| Read model | Fast reads that do not depend on the vendor | Data may be out of date, needs matching, and is a second store to run |
| Same-region hosting | Removes distance | Gives the vendor less choice about hosting |

**Where this stops working:** if the vendor offers no event stream, the read model must keep asking for changes (polling). Delay and load on the vendor both rise. Then the fix is choosing a different vendor, not changing the design.

**Edge cases and exceptions:**

- **A change feed that stops without warning.** If the vendor's event stream stops, the read model looks healthy while it gets out of date. When the delay passes the age target, show the customer the "as of" time, and switch to direct reads from the vendor, with a rate limit.
- **Money back that does not matter.** Service credits are usually limited to a share of the monthly fee. So for a critical service they rarely change behaviour. Treat them as a signal. The real power is in fix plans, step-in rights and exit rights.

#### Follow-up question and quick answer

> **Follow-up:** Won't supervisors worry that the read model is a second ledger?
>
> **Quick answer:** It is not the official record. It is a labelled cache that is checked against the vendor, with a target for how old it can be. Decisions that move money still go to the vendor. Describe it that way in the outsourcing register, and show the evidence from the daily checks.

> 🔗 **Go deeper:** [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

> **Mini-challenge:** A social network's profile page waits on ten back-end calls, four of them in series. A new group policy tells each owning team to keep its own p99 under 100 ms. The board report shows the average of the ten teams' monthly p99s against a 500 ms page target. All ten comply and the report reads 70 ms. Yet the page's real p99 is 1.1 seconds. Find the flaws, and redesign the policy.

<details><summary>Answer</summary>

There are three flaws.

1. Slow tails combine. 0.99^10 ≈ 0.904, so about 9.6% of page loads meet at least one call slower than its p99. So the page's p99 depends on each call's p99.9 or so, a number nobody reports.
2. Percentiles cannot be averaged, so the 70 ms means nothing. A monthly window also hides slow evenings.
3. The gaps between spans (pool waits, retries, gateway queues) belong to no team.

The new design:

- Measure the page at the edge as a ratio of good events (loads under 500 ms ÷ all loads) over a rolling 28 days. This does add up correctly across calls and time periods.
- Make the profile product owner own that budget.
- Split it into milliseconds for each team on the critical path, set at about p99.9 and measured from the caller's client span.
- Record the change from every release in a running record, so slow creep becomes visible.

See [Q183](#perf-m04/h-q183-nine-hundred-apis-with-no-shared-definition-of-fast), [Q184](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget) and [Q187](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed).

</details>

## Diagnosing systemic tail latency across microservices (Q192–Q200)

### Q192. Eighty-shard fan-out turns p99 into p50

> **Scenario.** A social feed service sends each request to 80 ranking shards and waits for all of them. Each shard has a p99 of 25 ms, yet the feed's p50 is 60 ms and its p99 is 220 ms. Explain why fan-out makes the slowest requests worse. Then compare hedged requests, returning partial results at a deadline, and calling fewer shards. Which do you choose, and how much extra load does each add?

> **The idea:** The more shards you wait for, the more likely one is slow. Ask fewer, or don't wait for all of them.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each feed request waits for all 80 helper services. Each one is usually quick. But with 80 of them, one is almost always having a slow moment. So the feed feels slow while every part looks healthy.

**The everyday analogy:** a school bus for a day trip leaves only when all 80 children are on board. Each child is late one day in a hundred, yet the bus leaves late on most days. There are three fixes:

- Hedging sends a teacher to fetch the late child.
- Partial results means leaving on time with whoever is there.
- A smaller fan-out takes only the ten children who are on today's trip.

Where the analogy fails: you would never leave a child behind. But dropping one shard out of 80 loses about half a percent of the items to rank. That is why partial results are acceptable here.

#### Architectural answer

**1. Root cause / core challenge**

Fan-out means one request calls many services at once. A shard is one slice of the data. A request that waits for all 80 shards is as slow as its slowest shard. So the feed's percentiles depend on the shards' most extreme percentiles.

- The chance that all 80 shards are faster than their p99 is 0.99^80 ≈ 0.45. So **55% of feed requests** wait for at least one shard slower than 25 ms. The feed's middle request is already worse than a shard's p99.
- The feed's p50 is the shard percentile q where q^80 = 0.5. That gives q ≈ 0.9914, about the shard p99.14. That is 60 ms.
- The feed's p99 needs q^80 = 0.99. That gives q ≈ 0.99987, the shard p99.987. That is 220 ms.

So anything that slows any one shard sets the feed's latency. Examples are garbage collection, data compaction and a noisy neighbour. A well-known paper on tail latency at large scale says the same. If 1 server in 100 is slow, a request that uses 100 servers is slow 63% of the time.

**How to prove it:** record the latency of each shard for every feed request, as span events or one detailed event. Check that the slowest shard explains the feed time. Also check that the slow shard is different from request to request (random slowness).

If it is always the same one (a hot shard), you need to rebalance data instead.

**2. Production architectural fix**

Compare the three options:

1. **Hedged requests** (send a second copy). If a shard has not answered by its p95 time, send the same request to a second copy of the shard (replica) and use the first answer.
   - Hedging at p95 keeps the extra load to about 5% of shard calls. That is about 4 extra calls per feed request (80 × 0.05).
   - A shard request is then slow only if both copies are slow. This reduces the extreme tail when slowness is random.
   - **Costs:** every shard needs at least two replicas, cancelling the other call must work, and requests must be reads that are safe to repeat.
   - **Be careful:** during overload, extra copies add load at the worst time. Set a budget, for example no more than 10% of calls, and stop hedging when queues grow.
2. **Partial results at a deadline.** Combine whatever has arrived by, say, 40 ms, and drop the late shards. This adds no load.
   - Suppose (illustrative) 40 ms is the shard p99.5. The chance that all 80 shards arrive is then 0.995^80 ≈ 0.67.
   - So a third of feeds miss at least one shard. But on average only 0.4 shards out of 80 are missing (0.5% of items).
   - **Cost:** ranking quality. Measure it offline (user activity with all items against some items) before you choose the deadline.
3. **A smaller fan-out.** With 20 shards, 0.99^20 ≈ 0.82 of requests have no shard over its p99, compared with 0.45 today. But each shard then holds four times the data, so each shard is slower. A better version has two steps: a prepared index for each user picks the 8–10 shards that hold relevant authors, and only those are ranked.
   - **Cost:** you must build the index, keep it up to date, and use more memory.

**The choice:** combine them.

- Hedge at the shard p95 to a replica, with a hedge budget.
- Keep a strict deadline with partial results as the safety net, so no request waits past its deadline.
- At the same time, pay for the two-step retrieval to reduce the fan-out in the design.

```mermaid
sequenceDiagram
  participant F as Feed service
  participant A as Shard 17 replica A
  participant B as Shard 17 replica B
  F->>A: rank request, feed deadline 45 ms
  Note over F,A: no reply by the shard p95, 12 ms
  F->>B: hedged copy of the same request
  B-->>F: reply at 19 ms
  F->>A: cancel
  Note over F: merge at 45 ms with whatever shards have answered
```

**Prove it on a canary:** track feed p50 and p99, hedge rate, shards dropped per request and an offline ranking quality score.

**3. Key trade-offs**

| Option | Extra load | Other cost |
|---|---|---|
| Hedge at p95 | About 5% more shard calls | Replicas, cancellation and overload protection |
| Partial results at a deadline | None | Ranking quality drops on a third of requests |
| Smaller fan-out | Lower | Bigger shards, or a candidate index to build |

**Where this stops working:** hedging fails when slowness happens in all copies together (a stall in shared storage, or overload across the region). A copy then only doubles the queue. Only deadlines and load shedding help.

**Edge cases and exceptions:**

- **Requests that are slow because they are big.** A shard may be slow because the query includes a celebrity's very long list of posts. The replica is just as slow, and the hedge doubles the cost for nothing. Do not hedge requests whose inputs show they are heavy, or split their work in advance.
- **A deadline that always drops the same shard.** If one shard is always the late one, partial results quietly hide the same 1/80 of content. So some authors disappear from feeds. Track drops per shard, and alert when any shard is dropped much more than its share.

#### Follow-up question and quick answer

> **Follow-up:** Why not hedge immediately, sending both copies at once?
>
> **Quick answer:** That doubles the shard load for a small extra gain. Waiting until the p95 gets most of the benefit for about 5% extra load. If one copy can be cancelled as soon as the other starts working (tied requests), you get more of the benefit for almost no extra load.

> 🔗 **Go deeper:** [Q232. Mobile BFF fan-out with deadlines and partial responses](#sa-m05/h-q232-mobile-bff-fan-out-with-deadlines-and-partial-responses) · [Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget)

### Q193. CPU limit throttling at 35 percent use

> **Scenario.** A product-search API on AKS has p99 jumps to 700 ms every few seconds, while average CPU is only 35% of its limit. Each pod runs 40 busy threads with a 2-CPU limit. Container measures show many throttled CFS periods (the Linux scheduler paused the container). Why does a CPU limit hurt the slowest requests when average use is low? How do you prove it, and choose between removing limits, resizing pods or tuning the runtime?

> **The idea:** A CPU limit gives a fixed amount of time in each short period. Busy threads can use it up and pause, even when average use is low.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the search service looks only a third busy, but every few seconds it freezes, and shoppers wait almost a second for results. The container gets a fixed amount of CPU for each tenth of a second. Its 40 threads use it all in a moment, and then it must wait. Slow search means fewer sales.

**The everyday analogy:** 40 work colleagues share one phone's internet connection, on a plan whose allowance refills every hour. They use the whole hour's amount in three minutes and are offline for the other fifty-seven. The monthly average looks small, and the mobile network is not busy. Where the analogy fails: a phone plan usually only slows you down when you run out. CFS stops the container completely until the next period starts.

#### Architectural answer

**1. Root cause / core challenge**

A CPU limit is not a speed limit. It is an amount of CPU time that refills every period. Linux CFS (the Completely Fair Scheduler) bandwidth control gives the container a quota for each 100 ms period, counted across **all** its threads.

A 2-CPU limit means 200 ms of CPU time in each 100 ms of real time.

- With 40 threads ready to run at once, the pod uses the 200 ms quota in **5 ms** of real time. It is then frozen for the other **95 ms**, even if the server (node) has free cores.
- Average use is 35% of the limit (about 70 ms of CPU per period). But it arrives in bursts. A measure averaged over a minute hides the bursts. The throttle counters (which count pauses) do not.
- **Why 700 ms:**
  - While all 40 threads compete, each gets about 5 ms of CPU per period (200 ÷ 40).
  - A search request that needs 35 ms of CPU spreads over about 7 periods.
  - That is about 700 ms of real time, which matches the spikes.
- **Why 40 threads?** .NET sets its size from `Environment.ProcessorCount`, which follows the CPU limit, rounded up: 2 here. A thread pool that has grown to 40 usually means blocking calls on pool threads (sync over async: waiting for async work in a blocking way). So the pool keeps adding threads, which then all wake together.

**How to prove it:**

- The cAdvisor (container metrics) counters `container_cpu_cfs_throttled_periods_total` and `container_cpu_cfs_periods_total` are in the default metrics of Azure Monitor managed Prometheus on AKS. Their ratio for each pod shows the share of periods that were throttled. Plot it on the same time line as p99.
- `cpu.stat` inside the container shows `nr_throttled` and `throttled_usec`.
- Run a controlled test: remove the limit on one canary pod with the same request size and share of traffic. If its p99 falls while CPU use hardly changes, throttling is the cause.

**2. Production architectural fix**

1. **Reduce the harm now.** Raise the limit (for example to 4 CPUs) to cut throttling while you fix the cause. Changing pod size in place is generally available in Kubernetes 1.35. So on a recent AKS version you can apply it without recreating pods. Check your version and the resize policy.
2. **Choose the lasting solution:**
   - **Remove the CPU limit and keep an accurate request** (the guaranteed amount, for example about the p90 of normal use). This is the usual choice for services where latency matters. The request still guarantees the pod's fair share when CPU is busy, through `cpu.weight`. Bursts can use free CPU on the node. Keep **memory** limits.
   - **Resize the pod** if you must keep limits, for example to limit a customer's cost or to get Guaranteed QoS (the highest service class) with fixed cores. Then set CPU limit = request, in **whole cores, sized for the burst**, not the average. More, smaller pods do not help, because each pod is throttled on its own quota.
   - **Tune the runtime and code.** Remove the blocking sync-over-async calls, so the thread pool stays close to the number of cores. Limit parallel work inside each request (for example the scoring fan-out). The number of garbage collection heaps and the thread pool size follow the processor count the runtime sees. So test them with the new settings.
3. **Separate where removing limits is risky.** Put latency-sensitive services on their own node pool. Then batch jobs without limits cannot take the free CPU these services now depend on.
4. **Safety checks:**
   - Alert when the share of throttled periods is above 5% (illustrative) for any latency-sensitive workload.
   - Add an admission policy (a rule checked at deployment): latency-sensitive workloads must have CPU requests and must not set CPU limits below their measured burst.
   - Load test reports show throttled periods next to p99.

```yaml
# shape only - check the current docs
resources:
  requests:
    cpu: "1500m"     # about p90 of measured use
    memory: "2Gi"
  limits:
    memory: "2Gi"    # no CPU limit for the latency tier
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Remove CPU limit | No throttling, and bursts use free CPU | Burstable QoS class. Needs accurate requests and separate nodes. |
| Bigger whole-core limit | Predictable, and Guaranteed QoS is possible | You pay for cores that are idle most of the time |
| Fix blocking code | Fewer threads and smaller bursts | Engineering time. This is the real fix. |

**Where this stops working:** when the node itself is full. Removing limits removes throttling, not competition. If every pod is busy, each still gets only its share. Then you need more nodes or less CPU per request.

**Edge cases and exceptions:**

- **Sidecars are throttled too.** Limits apply to each container. So a mesh or logging sidecar (helper container) with a small CPU limit can be throttled on its own. It then delays every request, while the app container's counters look fine. Check the throttle share for every container in the pod.
- **Start-up bursts.** When a pod starts, code compilation (JIT) and cache warm-up run many threads at once. So a limited pod is throttled most in its first minute. Warm up before the pod reports ready, or allow more CPU during start-up.

#### Follow-up question and quick answer

> **Follow-up:** The platform team insists every pod has CPU limits for cost control. What do you offer?
>
> **Quick answer:** Control cost with requests and with namespace quotas on requests, because requests decide scheduling and node count. Let latency-sensitive workloads run without CPU limits on their own node pool. Keep limits for batch work and shared customer work, where strict separation is the goal.

> 🔗 **Go deeper:** [CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) · [Q435. Two-vCPU or eight-vCPU pods for a .NET API](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api)

### Q194. Finding the slow hop with sampled traces

> **Scenario.** A brokerage's order path crosses 14 services, and its p99.9 has doubled to 1.2 seconds. It uses 1% head-based trace sampling (choose at the start which requests to record). So on-call staff find only a few slow traces a day, none clear. How do you capture and study the slow requests in particular? Use tail-based sampling, links from delay charts to traces and critical-path analysis, to prove which step is to blame.

> **The idea:** Choosing which traces to keep before a request finishes misses most slow ones. Decide after you know how long it took.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the slowest orders have become even slower, and the team cannot find out why. It keeps a record of only one order in a hundred. It chooses before anyone knows which orders will be slow. So the slow ones are almost never recorded.

**The everyday analogy:** airport cameras record one passenger in a hundred, chosen at check-in. Tail-based sampling is like a camera that records everyone on a repeating loop and saves only the clips of passengers whose bags never arrived. Where the analogy fails: a camera loop is stored on cheap disk. The Collector (the service that receives trace data) keeps every unfinished trace in memory until it decides. So traffic rate times decision time sets the cost.

#### Architectural answer

**1. Root cause / core challenge**

A trace is a record of one request across services. Head-based sampling decides whether to keep it at the first step (span), before anyone knows whether the request will be slow. So slow requests are kept at the same 1% rate as all the others. The number of slow traces kept each day is:

daily orders × 0.001 (beyond p99.9) × 0.01 (sampled) = daily orders ÷ 100,000.

At an illustrative 1 million orders a day, that is 10 traces. With 14 steps (hops) and several causes, 10 traces cannot show the difference between "hop 9 is slow" and "hop 9 is slow when hop 4 retries". A trace with a gap because a tracing header was not passed on is also useless.

The fix is to choose traces **after** they finish, based on latency. Then analyse them **as a group** against fast traces, not one by one.

**How to prove the current gap:** count the kept traces each day whose total time is over the p99.9. Compare this with the number of orders over the p99.9 in the metrics.

**2. Production architectural fix**

1. **Record everything in the SDK and decide in the Collector.** Services send 100% of spans to an OpenTelemetry Collector with two layers:
   - **Layer 1:** the load-balancing exporter sends every span of one trace, using the trace ID, to the same layer 2 instance. The tail sampling processor needs all spans of a trace on one instance to decide correctly.
   - **Layer 2:** the tail sampling processor keeps traces slower than a latency limit, all errors, and a random 1% as a normal sample for comparison.
2. **Size the waiting buffer.** By default, `decision_wait` is 30 seconds and up to 50,000 traces are kept in memory. At an illustrative 3,000 traces a second, 30 seconds holds 90,000 traces. So raise `num_traces`, or traces are thrown away before a decision. The processor is in beta (not final), so test it under peak load.

```yaml
# shape only - check the current docs
processors:
  tail_sampling:
    decision_wait: 30s
    num_traces: 200000
    policies:
      - name: slow-orders
        type: latency
        latency: {threshold_ms: 600}
      - name: errors
        type: status_code
        status_code: {status_codes: [ERROR]}
      - name: baseline
        type: probabilistic
        probabilistic: {sampling_percentage: 1}
```

3. **Calculate metrics before sampling, and attach exemplars.** Latency histograms come from 100% of requests in the SDK, so percentiles stay correct. An OpenTelemetry exemplar attaches a `trace_id` and `span_id` to single measurements. So a click on the p99.9 bucket opens a saved slow trace. Check that your metrics system stores and shows exemplars. Make sure the exemplar's trace was kept: the latency rule's limit must be below the bucket you study.

```mermaid
flowchart LR
  SVC["14 services<br/>OTel SDK, export all spans"] --> LB["Collector tier 1<br/>load-balancing exporter by trace ID"]
  LB --> TS["Collector tier 2<br/>tail sampling, 30 s decision wait"]
  TS -->|"slow, errors, 1 percent baseline"| AM["Azure Monitor"]
  SVC --> HIST["Latency histograms<br/>with exemplars"]
  HIST -->|"exemplar trace ID"| AM
```

4. **Study the critical path across many traces.** For each kept trace, calculate every hop's **self time on the critical path**. This leaves out time spent waiting for the services it calls, and includes gaps between spans. Then compare the slow traces with the 1% normal sample. The guilty hop is the one whose share of the critical path grows the most in slow traces, not the one with the largest time. Common findings:
   - a retry inside one hop;
   - a lock wait;
   - a wait for a pooled connection, which shows as a gap before a client span.
5. **Confirm with a second source.** Check the suspect service's own metrics at the same times (pool wait time, garbage collection pauses, a dependency's p99.9). Then fix it, and watch the p99.9 and that hop's share of the critical path fall together.
6. **Safety checks.**
   - A test in CI (the build pipeline) that trace headers are passed on, so no hop breaks the trace.
   - A written sampling policy, kept in source control, that states limits and the expected number of kept traces.
   - A weekly check that the number of kept slow traces matches the count of slow requests in metrics.

Azure Monitor accepts OTLP (the OpenTelemetry data format) from the Collector (generally available since June 2026).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Tail-based sampling | Keeps exactly the traces that matter | A Collector layer with memory and buffering to run |
| 100% SDK export | Decisions use complete data | Network and CPU to send data to the Collector |
| Population comparison | Separates real causes from chance | Needs analysis tools and some KQL skill |

**Where this stops working:** when the slow hop is something nobody traces, such as a mainframe, an outside gateway or a queue inside the operating system. The trace shows only a gap. You need that component's own logs or packet timing to fill it.

**Edge cases and exceptions:**

- **Spans that arrive after the decision.** An order may wait in a queue between hops longer than `decision_wait`. Its spans then arrive after the trace was judged. They may be dropped, or kept in a confusing way (check how your Collector version handles them). Connect asynchronous steps with span links, and sample them using their own latency.
- **The worst traces are often incomplete.** A request that the client gave up on, or a service that crashed, may never finish or send its spans. So the latency rule never sees the worst cases. Add a rule for client timeouts and errors, and count traces with missing parts.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just raise head sampling to 10%?
>
> **Quick answer:** That makes the cost ten times higher to keep a hundred slow traces a day, and it still chooses slow requests by chance. Tail sampling keeps every slow trace for a small part of that cost, because you pay only for traces you will actually read.

> 🔗 **Go deeper:** [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) · [The load-balancing exporter: tail sampling at scale](#sre-otel/h-the-load-balancing-exporter-tail-sampling-at-scale) · [Q961. Independent sampling ratios fragment payroll traces](#sa-m20/h-q961-independent-sampling-ratios-fragment-payroll-traces)

### Q195. Cross-zone hops double chat delivery p99

> **Scenario.** A messaging platform's chat delivery p99 rose from 80 ms to 210 ms after it spread across three availability zones, with no code change. Traces show each message makes six calls between services, and load balancing that ignores zones sends about two-thirds of them across zones. How do you measure the cost of crossing zones? Which routing, placement and data location changes reduce it without weakening zone safety?

> **The idea:** Crossing zones adds a little time to each hop. Many hops and unbalanced routing make it add up.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** spreading chat across three availability zones (separate data centres in one region) made it safer but slower. The slowest deliveries went from 80 ms to 210 ms. Messages now jump between data centres, and each jump can cause many small trips. Users feel the chat lagging.

**The everyday analogy:** an office is spread over three floors. Every document needs six signatures, and two-thirds of the signers sit on another floor. The stairs take only seconds, until one signer goes up and down ten times for one form, or waits for a lift that comes every three minutes. The fix is a full set of signers on each floor. Where the analogy fails: waiting for a lift gets worse as it gets busier. A lost network packet's 200 ms wait is a fixed timer, which can happen even on a quiet path.

#### Architectural answer

**1. Root cause / core challenge**

Distance alone cannot explain it, so look for what multiplies it.

- With six hops (steps between services) and two-thirds crossing zones, a message makes about **4 cross-zone hops**. Microsoft's target for a round trip between zones is under about 2 ms on the network links. That adds at most about 8 ms, but the p99 rose by 130 ms.
- **Several round trips per hop multiply the cost.**
  - A hop that makes 10 cache or database calls one after another, to a server in another zone, pays 10 cross-zone round trips.
  - A new connection for each call adds TCP and TLS (or mesh mTLS) handshakes, each with several round trips.
- **The effect shows in the slowest requests.** A path across zones has more queues and links, so more chance of losing data. On Linux, the minimum TCP wait before resending lost data is 200 ms by default. So one lost packet on one hop puts that message far past the old p99.
- Where data lives matters too. The main copy of the cache or the database leader is in one zone. So two-thirds of reads cross zones, even when the services do not.

**How to measure it:**

- Label every span with the zone of the caller and of the called service. The `k8sattributes` processor in the Collector can add the node's `topology.kubernetes.io/zone` (check the attribute names in its docs).
- For each hop, compare latency within a zone and across zones at p50, p99 and p99.9. Count the child round trips per hop.
- Plot the nodes' TCP resends (`node_netstat_Tcp_RetransSegs` is in the AKS managed Prometheus defaults) against the p99.

The result is a table: hop, share that crosses zones, round trips, added p99. Usually two or three "chatty" hops (with many round trips) explain most of the 130 ms.

**2. Production architectural fix**

1. **Prefer endpoints in the same zone.** On Kubernetes Services, set `spec.trafficDistribution: PreferSameZone` (check that your cluster version supports it; `PreferClose` is the older name, now deprecated). If a service mesh does the routing, use its location-aware load balancing with failover to other zones.
2. **Make sure every zone can serve its own traffic.** A preference works only if each zone has enough healthy endpoints for its share of traffic. Use topology spread constraints with `maxSkew: 1` across zones, and scale each zone. The preference does **not** consider load. So if one zone's entry point gets more clients, its local pods are overloaded while others are idle.
3. **Build cells that stay in one zone.** With an entry point (ingress) in each zone, a message enters a zone and all six hops stay there. It crosses zones only when local endpoints are unhealthy.
4. **Keep data local where you can:**
   - Read from replicas or caches in the same zone.
   - Accept that writes to a zone-redundant store cross zones while you wait. That is the price of safety. So keep it to one write per message.
   - Group calls together (batch) or send them without waiting for each answer (pipeline), and keep connections open for a long time.
5. **Plan for failure openly.** With three zones, losing one means the other two carry 50% more traffic. Size each zone for 1.5 times its normal share, or accept a known drop in quality. Same-zone preference moves traffic automatically when local endpoints disappear.
6. **Prove it.** Run a Chaos Studio experiment that stops one zone's nodes. Measure delivery p99 during and after the failover, and require it to stay inside the SLO.

```yaml
# shape only - check the current docs
apiVersion: v1
kind: Service
metadata: {name: fanout}
spec:
  selector: {app: fanout}
  ports: [{port: 8080}]
  trafficDistribution: PreferSameZone
```

Data transfer between zones in one region is free in Azure. So this decision is only about latency, not cost.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Same-zone preference | Removes most cross-zone hops | Uneven zones overload local pods |
| Zone cells | Predictable latency | Capacity planning per zone, with 1.5 times spare room |
| Local read replicas | Fast reads | Replicas lag behind, and there are more servers |

**Where this stops working:** when messages must reach a partition leader, for example to keep messages in one conversation in order. Then the leader's zone decides the path. Routing that knows the partition, and choosing where leaders live, work better than zone preference.

**Edge cases and exceptions:**

- **Long-lived connections.** Service routing chooses an endpoint for each connection, not for each request. A gRPC or HTTP/2 connection opened during a zone failover keeps crossing zones for its whole life, long after local pods return. Set a maximum connection age, so traffic slowly returns to its home zone.
- **A first hop that ignores zones.** The preference helps only from the point where traffic knows its zone. If the entry point spreads requests across zones, the cell starts in the wrong place. Give each zone its own entry path, or accept one cross-zone hop at the edge.

#### Follow-up question and quick answer

> **Follow-up:** Why not pin the whole platform to one zone and fail over when needed?
>
> **Quick answer:** That swaps a 130 ms latency problem for the risk of losing the whole service in a zone outage, with a cold failover. Zone-based cells give single-zone speed for almost every message and keep three warm zones.

> 🔗 **Go deeper:** [Q176. Zonal frontend takes down a three-zone API](#sa-m04/h-q176-zonal-frontend-takes-down-a-three-zone-api) · [Services: a stable name in front of moving pods](#k8s-networking/h-services-a-stable-name-in-front-of-moving-pods)

### Q196. Single gRPC connection queues pricing calls

> **Scenario.** A marketplace's pricing service calls inventory over gRPC using one HTTP/2 connection per pod. At 20,000 RPS, p99 rises to 900 ms while both services stay under 50% CPU. Traces show the time is spent before the request leaves the caller. Walk me through proving where the time goes. How do you fix it with connection pooling, stream limits or load balancing that spreads calls across inventory pods?

> **The idea:** One connection allows only a limited number of calls at once. Extra calls wait inside the caller, where CPU graphs don't show it.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every price on the marketplace needs a stock check. These checks wait in a queue inside the pricing service before they are even sent. Shoppers see slow pages while every server screen says the machines are half idle. It is a routing mistake, not a lack of hardware.

**The everyday analogy:** in a restaurant kitchen on a busy Friday, each waiter passes orders through one window, and the rail there holds only so many order papers. When the rail is full, the waiter stands holding the next paper, so the table waits while half the cooks are idle. Worse, each window is fixed to one cook. So one cook serves three windows while another has nothing to do. Where the analogy fails: you can see a crowd at a window from the dining room. This queue is inside the client program, so the server's measurements never see it.

#### Architectural answer

**1. Root cause / core challenge**

Two limits are hidden in "one HTTP/2 connection per pod", and neither shows as CPU use.

- **The stream limit caps how many calls run at once.** A stream is one call inside an HTTP/2 connection. Learn's gRPC guide says most servers allow 100 streams at once per connection by default. When a channel reaches that limit, more calls **queue in the client**.
  - By Little's law, one connection's maximum throughput is streams ÷ latency.
  - With 20 pricing pods (illustrative), each sends 1,000 requests a second (RPS).
  - At 10 ms per call, only 10 streams are in use.
  - If inventory latency reaches 100 ms, the connection carries at most 100 ÷ 0.1 s = 1,000 RPS, exactly the arrival rate.
  - Above that, the client queue grows with no limit. That is the 900 ms p99 spent "before the request leaves the client".
- **L4 load balancing ties each connection to one pod.** A Kubernetes ClusterIP (the default internal address) balances connections, not calls. Learn says clearly that with HTTP/2, all gRPC calls on one connection go to one endpoint.
  - Twenty connections spread at random over, say, 12 inventory pods leave about two pods idle and some with three or four connections.
  - Those busy pods break the stream limit, while the average over all pods stays under 50% CPU.

A .NET `GrpcChannel` opens extra HTTP/2 connections automatically. So a single connection usually has one of these causes. One is a custom `SocketsHttpHandler` with `EnableMultipleHttp2Connections` left false. Another is a client in another language. The third is a proxy that sends all calls down one connection to the server.

**How to prove it:**

- `http.client.request.time_in_queue` (from the System.Net.Http meter, .NET 8+) measures the time waiting for a connection before anything is sent. Plot its p99 for each pod. Also turn on the experimental `HTTP wait_for_connection` span (.NET 9+) on one canary pod.
- `http.client.open_connections`, split by `network.peer.address`, shows one connection per pricing pod and which inventory pod it goes to.
- On the server side, chart RPS per inventory pod. A large spread between pods (coefficient of variation well above zero) confirms that connections are stuck to certain pods.

```mermaid
flowchart LR
  subgraph P["Pricing pods"]
    P1["pricing-1"]
    P2["pricing-2"]
    P3["pricing-3"]
  end
  S["ClusterIP Service<br/>balances connections"]
  subgraph I["Inventory pods"]
    I1["inventory-a: 3 connections, hot"]
    I2["inventory-b: 0 connections, idle"]
    I3["inventory-c: 1 connection"]
  end
  P1 --> S
  P2 --> S
  P3 --> S
  S --> I1
  S --> I3
```

**2. Production architectural fix**

1. **Stop the queue today.** Remove the custom handler, or set `EnableMultipleHttp2Connections = true`, so the channel opens another connection when it reaches the stream limit. Set a call deadline (for example 150 ms), so queued calls fail fast. With a ClusterIP this helps only partly, because new connections still go to random pods.
2. **Balance calls, not connections.** Expose inventory with a headless Service (which returns each pod's address) and use .NET's client-side load balancing (`Grpc.Net.Client` 2.45.0 or later). Use a `dns:///` address, the `round_robin` policy (take turns) and a regular DNS refresh, so new pods are used within seconds. Learn recommends client-side balancing when latency matters, because no proxy step is added.

```csharp
// shape only - check the current docs
builder.Services.AddSingleton<ResolverFactory>(
    _ => new DnsResolverFactory(refreshInterval: TimeSpan.FromSeconds(30)));
builder.Services.AddGrpcClient<Inventory.InventoryClient>(o =>
        o.Address = new Uri("dns:///inventory-headless.shop.svc.cluster.local:5001"))
    .ConfigureChannel(o =>
    {
        o.Credentials = ChannelCredentials.SecureSsl;
        o.ServiceConfig = new ServiceConfig {
            LoadBalancingConfigs = { new RoundRobinConfig() } };
    });
```

3. **Or use an L7 proxy** (one that understands requests) if you already have a service mesh. It balances each call, but adds a step you must measure against the budget.
4. **Do not fix it by raising the server's stream limit.** You can raise Kestrel's `MaxStreamsPerConnection`, but Learn advises against it. More streams on one connection cause competition when writing, and head-of-line blocking (one lost packet delays all streams behind it).
5. **Safety checks.** Alert when the p99 of `time_in_queue` is over about 5 ms, or when the busiest inventory pod gets more than 1.5 times the average RPS. Add a load test that stops one inventory pod and checks that traffic rebalances within the DNS refresh time.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Multiple connections only | A one-line change | Balancing is still per connection, so some unevenness stays |
| Client-side round robin | No extra step, even spread | Every client tracks the pods, and new pods appear with a DNS delay |
| L7 proxy or mesh | No client change | More delay, and proxy capacity to run |
| Higher stream limit | Fewer queued calls | Head-of-line blocking, and hides the uneven spread |

**Where this stops working:** round robin assumes all pods are equal. With different node sizes, or slow pods, it keeps sending to the slowest one. Then a "least requests" policy (in a proxy, or a custom chooser) works better.

**Edge cases and exceptions:**

- **Long-lived streams use up the limit.** A server streaming subscription holds one stream slot as long as it is open. A few dozen stock update feeds on one channel leave little room for single calls, which then queue. Give long-lived streams their own channel.
- **A new pod gets a full share at once.** Round robin gives a new inventory pod its full share as soon as it is ready. But its caches are empty and its code is still compiling. Warm it up before it reports ready. Or use a proxy with slow start (traffic increases gradually).

#### Follow-up question and quick answer

> **Follow-up:** After the change, inventory scales from 12 to 30 pods for a sale, but the new pods sit idle for a minute. Why?
>
> **Quick answer:** The client learns about pods only when its DNS lookup refreshes, on a timer or when a connection breaks. Shorten the refresh time for the sale, add inventory pods before the peak, and check that the headless Service lists only ready pods.

> 🔗 **Go deeper:** [Q487. Sixteen gRPC pods and three doing the work](#sa-m10/h-q487-sixteen-grpc-pods-and-three-doing-the-work) · [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q197. Fleet-wide spikes every sixty seconds

> **Scenario.** A payments API has p99.9 jumps to 1.5 seconds almost exactly every minute. They happen in every service of the call chain at once, while p50 stays flat at 30 ms. The team blames garbage collection, but the jumps line up across services written in three languages. How do you find a regular cause across all servers? Think of token refresh, DNS expiry, metric collection or scheduled jobs. What evidence proves which one it is?

> **The idea:** When every service slows at the same moment, they share a trigger. Look for something that runs on a regular timer.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** once a minute, for a second or two, a small share of payments take fifty times longer than usual. Every service in the chain shows it at the same moment. The unlucky customers watch a loading circle in the middle of paying. Some give up or pay twice, while the team looks for the wrong cause.

**The everyday analogy:** think of a school bell. Between bells, the corridors are empty. When it rings, a thousand pupils reach the one staircase together, and a few get stuck. Ask the average pupil, and the corridors are fine. Where the analogy fails: everyone in a school hears the bell. In your systems, the bell is hidden: an expiry time (TTL) or a scheduled job (cron) that nobody remembers. It does not have to ring on the hour.

#### Architectural answer

**1. Root cause / core challenge**

The shape of the data already rules out most causes.

- **It is not garbage collection** (memory clean-up). Three different runtimes do not clean memory at the same moment. A shared rhythm means a shared trigger: something all services use (DNS, a proxy, the node, a database), or a scheduler they all follow.
- **Only a small share of requests is affected.** p50 is flat, so only requests in a one or two second window each minute are hit. Metrics measured once a minute will never show it.
- **The height is always the same.** A spike that always stops near 1.5 seconds is usually a **timeout plus a retry**, not slow work. Look for a part with a timeout of about one second.

So measure the period and its **phase** (which second it starts). Find which span (step in the trace) gets longer in the window. Then **move the suspect** to prove it. The usual suspects are:

| Suspect | Fingerprint |
|---|---|
| DNS cache expiry | `dns.lookup.duration` spikes. A gap before connect in spans. |
| Token or key cache expiry | A token server span appears only in slow traces |
| Metric scrape or agent flush | A CPU or network burst at the same second on every node |
| Scheduled job, for example a per-minute CronJob | Starts at second 0 of the clock. Shared database or queue latency rises. |
| Connection recycling | `http.client.open_connections` drops, and there are new TLS handshakes |

DNS needs a careful look. A pod's DNS resolver uses `ndots:5`. So an outside name with fewer dots is first tried with each search domain added, which creates many more queries.

When a 60-second record expires in a shared cache, every client looks it up again at the same time. Learn notes that Azure's DNS limits the query rate for each VM. A dropped query then waits for the resolver's retry timer.

**Worked example:** work out how many requests are affected, using the question's numbers.

- A 1.5-second window every 60 seconds covers 1.5 ÷ 60 = 2.5% of the time.
- If every request in that window were slow, 2.5% of all requests would be slow, and even p98 would jump.
- A p99.9 spike needs only 0.1% of requests to be slow. So as few as 0.1 ÷ 2.5 = 1 in 25 requests in the window may be hit.
- Check p98 and p99 for the same seconds. If they stay normal, only some requests are hit, for example those that need a new DNS lookup or token.
- The height fits too: 30 ms of work, a 1-second timeout and a retry of a few hundred milliseconds (illustrative) add up to about 1.5 seconds.

**2. Production architectural fix**

1. **Measure every second.** For a few hours, export latency histograms in 1-second groups, and keep every slow trace using tail-based sampling (see [Q194](#perf-m04/h-q194-finding-the-slow-hop-with-sampled-traces)).
2. **Find the second.** Group slow requests by the second of the minute:

```kusto
// shape only - check table and column names in your workspace
AppRequests
| where TimeGenerated > ago(6h) and DurationMs > 1000
| extend sec = datetime_part("second", TimeGenerated)
| summarize slow = count() by sec, AppRoleName
| order by sec asc
```

   - **The same second every minute, on every service:** something linked to the clock. Examples are a scheduled job, an agent that sends data each minute, or a supplier's batch job.
   - **A different second for each pod:** timers that start when each pod starts. So it is not really fleet-wide.
   - **The same second, but not second 0:** a shared cache whose entries were filled at the same time, usually DNS or tokens.
3. **Take the slow traces apart.** Compare spans inside the window with spans outside it. In .NET, `dns.lookup.duration` and the experimental connection spans (.NET 9+) show where the wait is. For other runtimes, record network packets on one node and compare them with the window.
4. **Prove it by moving it.** A match in time is only a clue. To prove cause, you must change something. In a canary:
   - move the CronJob to second 30;
   - change the DNS record TTL to 45 s, or add a DNS cache on each node;
   - change the scrape or flush interval to 45 s.

   If the spike moves too, you have proof. If not, remove that suspect.
5. **Fix according to the cause.**
   - **DNS:** cache DNS on each node. Use full names with a dot at the end (or a lower `ndots` for pods that call outside names). Use a shorter resolver timeout with retries.
   - **Tokens:** refresh early, at about 80% of the lifetime, with a random delay (jitter). Keep using the old token until the new one arrives.
   - **Jobs:** move them away from resources shared with the payment path, or limit their rate.
6. **Safety check.** A test request every second, which alerts when the p99.9 of any 10-second window breaks the SLO. Also add jitter to every regular task the platform owns.

**3. Key trade-offs**

- One-second histograms and keeping every slow trace cost storage. So use them only during the investigation.
- A DNS cache on each node adds a DaemonSet (one copy per node) to run. It can give old records for up to the TTL during a failover.
- Jitter spreads the load, but makes regular tasks harder to follow in logs.
- Canary tests on a payment path need change approval. Run them on one pod, not a whole tier.

**Where this stops working:** if the trigger is outside your systems, such as a provider's or partner bank's batch job. Then you can only prove the timing and protect yourself with timeouts, hedging or queues. The fix then moves into the supplier contract.

**Edge cases and exceptions:**

- **A fixed or moving second.** A scheduled job stays on the same second for days. A cache expiry repeats every TTL *plus* the time to refill, so its second slowly moves through the minute. Over 24 hours, a flat line of slow seconds means a schedule. A slowly sloping line means a TTL.
- **Several causes together.** Two triggers can share the minute. Fixing one makes the spike smaller, for example from 1.5 seconds to 1 second, but does not remove it. Run the grouping query again after each fix before you decide you have succeeded or failed.

#### Follow-up question and quick answer

> **Follow-up:** The spikes appear only in production, never in the performance environment. What does that tell you?
>
> **Quick answer:** The trigger is something that only production has: real monitoring agents, the real scheduled job timing, the production DNS path or the token server. First list these differences. One of them is usually the cause.

> 🔗 **Go deeper:** [DNS TTL choices](#sd-networking/h-dns-ttl-choices) · [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Q194. Finding the slow hop with sampled traces](#perf-m04/h-q194-finding-the-slow-hop-with-sampled-traces)

### Q198. Noisy neighbours on a shared platform

> **Scenario.** A social network's shared AKS platform hosts 300 services from 40 teams. Speed-critical services see p99 rise from 60 ms to 500 ms when batch and machine-learning jobs land on the same nodes. Each team blames another, with no shared evidence. How do you set platform rules, with workload classes, separate nodes, resource requests and delay data per team, so noisy neighbours can be found and prevented? Who pays for the separation?

> **The idea:** Workloads on one machine share more than the scheduler manages. Speed-critical work needs its own rules and visibility.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** hundreds of services share the same machines. When heavy batch and machine learning jobs land next to a service that users depend on, that service becomes eight times slower. Users get a slow feed. Forty teams waste hours blaming each other, because nobody can show who was on the machine at the time.

**The everyday analogy:** a block of flats has one shared water tank. Each flat pays for its own rooms. But when the second floor runs six washing machines at once, the fifth floor shower becomes a trickle. Without a meter on each pipe, every tenant blames a different neighbour. Where the analogy fails: you can hear a washing machine through the wall. A batch pod on a node is silent, unless the platform records who was there, minute by minute.

#### Architectural answer

**1. Root cause / core challenge**

Kubernetes shares much more than it schedules. A "noisy neighbour" is another workload on the same machine that uses up shared resources.

- **CPU requests are shares, not reserved time.** A batch pod with a small request can use every idle core. So a latency-sensitive pod that wakes up must wait in line for CPU.
- **CPU limits also slow the victim.** A latency pod with a tight limit is throttled (paused) even at low average use (see [Q193](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use)).
- **Requests do not cover everything.** Memory bandwidth, the L3 cache (shared CPU memory), the node's disk and network, and operating system interrupt work are all shared. None of them appears in a request. A machine learning job reading large training data can fill them all.
- **BestEffort pods have no requests at all.** The scheduler places them next to anything.

The organisation problem is worse. Nobody can answer "which pods were on this node when my p99 jumped?". So an eight times rise, from 60 ms to 500 ms, has no owner.

**How to prove a case today:** for each latency spike, find the node it ran on and the other pods there. Then compare node CPU use, disk queue length and network throughput in the same minute. Three or four such matches usually end the arguments.

**2. Production architectural fix**

The platform team writes the standard, and the platform architecture forum approves it.

1. **Workload classes, set by a label and enforced by policy:**

| Class | QoS and sizing | Placement |
|---|---|---|
| Latency-critical | Guaranteed QoS: requests equal limits, whole CPUs | Dedicated pool, static CPU manager |
| Standard | Burstable: requests set at p95 usage | Shared general pools |
| Batch and ML | Requests required. Low PriorityClass. Can be preempted. | Tainted batch, GPU or spot pools |

   QoS means quality of service class. AKS supports `cpuManagerPolicy: static` through custom kubelet (node agent) settings on a node pool. This gives Guaranteed pods that request whole CPUs their own cores.

2. **Separate nodes by default.** Put a taint (a "keep out" mark) on the batch and GPU pools. Only batch namespaces get the toleration (permission) to run there. Use Azure Policy for Kubernetes to:
   - reject pods without requests in shared pools;
   - reject BestEffort pods outside batch namespaces;
   - stop batch workloads from tolerating latency pools.
3. **Limits for each tenant.** Give every namespace a ResourceQuota and a LimitRange, so one team's popular feature cannot take the whole cluster.
4. **Latency data for each tenant, offered by the platform.**
   - Service p99 by node and node pool.
   - CPU throttled periods for each container.
   - Signs that a node is full: run queue (tasks waiting for CPU), disk and network. Add pressure stall measures where your node operating system and kubelet provide them (check the current docs).
   - A record of which pods ran on which node, minute by minute.

   Publish a "neighbour report" that automatically matches any spike with the pods that shared the node. Then people share evidence instead of arguing.
5. **Roll out in stages.**
   - Weeks 1–4: data collection and the neighbour report.
   - Weeks 5–8: policies in audit mode (they report but do not block), with a list for each team of what does not comply.
   - Weeks 9–12: enforce for new namespaces, and move batch and ML to tainted pools.
   - Next quarter: enforce everywhere, with exceptions that have end dates.

**Who pays.** Charge for the larger of requests and actual use, by class:

- **Latency-critical teams** pay for whole reserved cores, including idle time. That is the price of the separation they asked for.
- **Batch teams** pay a cheaper spot or low-priority price, and accept that they can be stopped.
- **The platform** pays for monitoring and policy as a shared cost.

This makes separation a choice with a price, not an argument. Success is measured by:

- how much p99 differs between nodes for latency-critical services;
- the share of latency incidents where the neighbour is found within one day;
- the cost of separation per service.

**3. Key trade-offs**

- **Dedicated pools waste more space** (lower bin packing). Fleet use might fall from about 65% to 50% (illustrative). Show this cost next to the incidents it removes.
- **The static CPU manager needs Guaranteed pods** with whole CPUs. So services must be sized correctly first.
- **Charging by requests makes teams request too little,** which brings back competition. Add a policy that sets minimum requests from measured p95 use.
- **Policy that blocks can stop deployments.** Start with audit mode.

**Where this stops working:** some competition happens outside the node: a noisy neighbour on a shared storage account, database or network path. Node separation does nothing there. You need limits for each tenant, or separate instances of the shared service.

**Edge cases and exceptions:**

- **DaemonSets run everywhere.** Log collectors, metric agents and security scanners run on every node, including the dedicated latency pool. Give them requests and limits, and count them in the pool's capacity.
- **Hyperthread pairs.** The static CPU manager hands out logical CPUs. When it cannot find whole physical cores, two pods can share the two halves of one core and still compete. Request an even number of CPUs, and check whether your kubelet settings accept the `full-pcpus-only` option (check the current docs).

#### Follow-up question and quick answer

> **Follow-up:** A latency-critical team asks for its own cluster. Do you agree?
>
> **Quick answer:** Agree only if a dedicated, tainted node pool with Guaranteed pods fails to meet its SLO in a measured test. A separate cluster means doing the control plane, upgrades and security work twice. If the evidence still says yes, the team gets its own cluster and pays its full cost.

> 🔗 **Go deeper:** [QoS classes: who gets evicted first](#k8s-pod-lifecycle/h-qos-classes-who-gets-evicted-first) · [Taints, tolerations and node affinity](#k8s-control-plane/h-taints-tolerations-and-node-affinity) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q199. Balance check crosses six teams and mainframe

> **Scenario.** A bank's mobile balance check passes through Front Door, APIM, three AKS services, ExpressRoute, an on-premises ESB (integration bus) and a mainframe CICS transaction. Six teams and two vendors own the parts. p99 is 2.4 seconds against a 1-second target, and every team's dashboard shows its own part as healthy. How do you set up tracing from start to end and a shared view of where time goes, across cloud and on-premises? Who decides who fixes which part?

> **The idea:** Each part can look healthy while the whole journey is slow. Trace one request from start to end.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** for the slowest customers, checking a balance in the bank's app takes more than twice the promised time. Six teams and two vendors each have proof that their own part is fine. Customers wait just when they want to feel sure. With no shared evidence, the problem has no owner and no budget.

**The everyday analogy:** a passport application passes through six desks in a government office. Each clerk says truthfully, "I handled it in five minutes." Yet it took three weeks, because it waited in trays and the post room between desks. One file number stamped on the folder shows every tray where it waited. Where the analogy fails: a slow office is slow for everyone. A slow balance check is slow in a different place each time. So you must find the cause request by request, not desk by desk.

#### Architectural answer

**1. Root cause / core challenge**

Every dashboard can be green while the whole journey is red, for three reasons.

- **Percentiles do not add up.** Six parts, each with a healthy p99, can together give a journey p99 of 2.4 seconds. That is because each slow journey is slow in a different part.
- **The gaps belong to nobody.** Some time is *between* the measured parts. It is spent on the ExpressRoute links, and in ESB (enterprise service bus, a message router) queues. It is also spent in pools waiting for a CICS session. A service's span may say 80 ms while its caller waited 400 ms. The 320 ms gap is on nobody's dashboard.
- **Each team measures in its own way.** Some use averages, some p95, some only server time.

The main challenge is one trace ID across cloud, network and mainframe. You also need a way to assign blame that looks at single slow requests, not at percentiles of each part.

**Worked example:** how six healthy p99 values give an unhealthy journey. Suppose each part is slow 1% of the time, independently (illustrative).

- The chance that a journey avoids all six slow cases is 0.99 to the power 6, about 94%.
- So about 6% of journeys hit at least one.
- The journey's p99 is therefore deep inside some part's slow tail. That is how 2.4 seconds appears while every dashboard is green.

To close the 1.4-second gap to the target, you must find *which* slow part each slow journey hit.

**2. Production architectural fix**

1. **One trace context from start to end.** (Trace context is the ID that travels with a request.)
   - **Edge and cloud.** Create or accept the W3C `traceparent` header at the edge. Set APIM's (API Management) Application Insights logging to W3C correlation (`httpCorrelationProtocol`, shape only - check the current docs). Learn warns that in internal tests, logging every request through APIM reduced throughput by 40–50% above 1,000 requests a second. So log only a sample in APIM. The AKS services pass the context with OpenTelemetry.
   - **ESB.** The ESB vendor must pass the `traceparent` header through and log it. Where it cannot, copy it into an ID field in the message.
   - **Mainframe.** IBM documents OpenTelemetry support in CICS, including joining a trace from an incoming `traceparent`. Which features you get depends on the CICS TS release and maintenance level. If yours cannot do it, write the trace ID with the transaction's start and end in the existing monitoring records.
2. **Assign blame using slow requests, not percentiles.** For every journey slower than 1 s, work out each part's share of the critical path. Include the **gap** between a caller's client span and the server span of the service it calls. The gap is network plus queueing, and it belongs to the owner of the link or pool. Rank the parts by "seconds over budget, added across slow requests".
3. **Give every part a budget taken from the journey.**

```mermaid
flowchart LR
  A["Mobile app"] --> B["Front Door and APIM<br/>budget 80 ms"]
  B --> C["Three AKS services<br/>budget 250 ms"]
  C --> D["ExpressRoute hop<br/>budget 2 x RTT"]
  D --> E["On-premises ESB<br/>budget 150 ms"]
  E --> F["CICS transaction<br/>budget 300 ms"]
  F --> G["Journey SLO: 1 s at p99<br/>slack about 150 ms"]
```

   These figures are illustrative. Set them from measured data. Measure ExpressRoute round-trip time all the time with Connection Monitor, so "the network" is a number, not an opinion.

4. **Govern by journey, not by team.**
   - **Journey owner.** The product owner for "check balance" owns the end-to-end SLO and error budget, as part of the bank's important business service.
   - **Part owners.** Each of the six teams and two vendors owns a budget for its part. Put vendor budgets in the contracts, measured at points both sides agree.
   - **Weekly journey review** of one chart: seconds over budget for each part. The biggest contributor gets the action, whoever owns it. If needed, take it to the business service governance forum, which can move funding.
5. **Roll out in stages.**
   - Month 1: trace IDs through cloud and ESB, with mainframe matching through logs.
   - Month 2: the analysis of slow requests and the budgets.
   - Month 3: changes to vendor contracts, and the same method for the next two journeys.

   Success means journey p99 moves towards 1 s, every slow request has a named owner, and the share of time in unexplained gaps drops below 10%.

**3. Key trade-offs**

- **Tracing costs money and some throughput.** Sample strongly at the edge, and keep every trace over 1 s with tail-based sampling.
- **Changes by vendors take a contract cycle.** Matching logs is a partial replacement until then.
- **Budgets for each part can lead teams to improve only their own part.** The journey owner, not a team, owns the spare time.
- **Mainframe measurement may need a CICS upgrade.** Compare that cost with CICS's share of the slow time.

**Where this stops working:** the mainframe's time may be mostly competition with batch jobs or other channels' work. Then tracing shows *where* but not *why*. You need the mainframe's own workload management data and a capacity decision, such as more MIPS budget or caching balances outside the mainframe. Tracing cannot make that decision for you.

**Edge cases and exceptions:**

- **Clocks differ between systems.** The mainframe, the ESB and the cloud servers have different clocks. Subtracting one machine's time from another's can give negative or too large gaps. Calculate each gap from durations measured on one clock: the caller's client span length minus the called service's server span length.
- **Retries hidden inside one span.** If the ESB retries a CICS call, one long ESB span hides two tries. Then the ESB is blamed instead of the failed first try. Ask for a child span for each retry.

#### Follow-up question and quick answer

> **Follow-up:** Attribution shows 45% of slow requests waiting for a CICS session in the ESB's connection pool, while CICS itself is fast. Who fixes it?
>
> **Quick answer:** The ESB team owns the pool, so it owns the fix. Use Little's law to size the pool: peak request rate times CICS response time, plus spare capacity. Check that CICS can accept that many sessions. The journey owner confirms the result at the next weekly review.

> 🔗 **Go deeper:** [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) · [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget) · [Q194. Finding the slow hop with sampled traces](#perf-m04/h-q194-finding-the-slow-hop-with-sampled-traces)

### Q200. Inter-cloud hop dominates product page tail

> **Scenario.** A shop's website runs on Azure, but after buying another company, search and recommendations run on another cloud. Product-page p99 is 1.4 seconds. 40% of slow requests spend most of their time crossing between clouds, over the public internet with a new TLS handshake for each call. How do you measure that cost, and choose between a private link, reusing connections, placing services together or moving one side?

> **The idea:** Opening a new connection for each call costs extra round trips. Reuse connections before you move systems.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** product pages wait for search and recommendations that run in another company's cloud. On the slowest pages, much of that wait is just setting up the call. Shoppers on a slow page leave before they see the product. So the company purchase is quietly losing sales.

**The everyday analogy:** you phone your bank with ten questions and hang up after each one. Every new call means queuing and answering security questions again. If the line drops during the security check, you wait for a call back before you can even ask. Keeping one call open and asking all ten questions is connection reuse. Where the analogy fails: on a phone you hear the line drop at once. TCP learns of a lost packet only when a timer runs out. So loss shows as a sudden delay of about a second, not a small one.

#### Architectural answer

**1. Root cause / core challenge**

The expensive part is not the distance. It is opening a new connection for every call over a path that loses data.

- **Round trips per call.** A new connection needs a TCP handshake (1 RTT, round-trip time). It also needs a TLS 1.3 handshake (1 RTT, or 2 for TLS 1.2). Both come before the request's own round trip. At an illustrative 25 ms RTT, that is 75–100 ms per call instead of 25 ms, paid on every call.
- **Loss becomes seconds.** A lost SYN (first TCP packet) or handshake packet waits for a resend timer, which starts at about one second on common TCP systems. That is why the slowest requests, not the middle ones, depend on this hop.
- **Two networks and no single owner.** Each cloud's dashboards show its own side as healthy.

So there are two separate problems: handshake round trips, which affect every call, and lost handshake packets, which drive the p99. Each fix removes a different one.

**How to measure it:**

- **Time each step on the client side.** On .NET 9 or later, turn on the experimental connection tracing sources (`Experimental.System.Net.*`) on a sample of pods. Their `DNS lookup`, `socket connect` and `TLS handshake` spans split each slow request into waiting, connecting, handshake and server time. Learn says they produce too much data to keep on all the time.
- **The server's own time.** Get it from the other cloud's traces, matched on `traceparent`. Everything left over is network.
- **Test probes in both directions** every minute, recording RTT, lost packets and handshake time. Then you have a starting point to compare each option with.

Report one number: the share of p99 product page time spent between the clouds, and how many milliseconds of it come from connection setup.

**2. Production architectural fix**

Order the options by cost and time, and stop when the target is met.

1. **Reuse connections (days).** Keep a pool of long-lived HTTP/2 or keep-alive connections to the other cloud. Open them at start-up and keep them alive with pings. This removes the handshake round trips and most of the delays from loss, with no infrastructure cost. Check that every proxy on the path keeps connections open.
2. **Make fewer calls for the page (weeks).** Cache recommendation results for each product and customer group in the storefront. Call search and recommendations at the same time, not one after the other. If recommendations miss a deadline of, say, 150 ms, show them after the page first appears.
3. **Private interconnect (one to three months).** A dedicated path replaces the internet's loss and variation.
   - Azure Multicloud Interconnect is built on ExpressRoute. Learn (updated November 2026) lists it as generally available with one cloud provider and in preview with another, so check your provider and region.
   - The other option is ExpressRoute through a cloud exchange provider.
   - Either one improves loss and variation more than basic round-trip time. Compare the port and data charges with internet data costs.
4. **Place services together (one to two quarters).** Run read copies of the search index and the recommendation model inside Azure, updated from the other cloud in the background. The hop then leaves the page path completely. The cost is a data pipeline and a second set of servers.
5. **Move one side (a year or more).** This is justified by platform strategy, licences and skills, not by this p99 alone.

**The company-wide rule** is a standard for connecting clouds:

- no synchronous call between clouds on a customer path without pooled connections, a deadline and a fallback;
- latency and loss between clouds published as platform indicators (SLIs);
- private links paid for as a shared service and charged back per GB.

The architecture board decides, using **cost per p99 millisecond**. That is each option's yearly cost divided by the milliseconds it removes. Compare it with the measured income value of one millisecond on product pages (see [Q190](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim)).

**3. Key trade-offs**

| Option | Removes | Cost and risk |
|---|---|---|
| Connection reuse | Handshake round trips and most delays from loss | Pool tuning, and old connections after failover |
| Caching and parallel calls | The calls themselves | Old recommendations, and cache clearing work |
| Private interconnect | Internet loss and variation | Port and data charges, and months to set up |
| Co-location | The whole hop | A data copy pipeline and two sets of servers |
| Migration | The second cloud | The largest cost and the risk of a long project |

**Where this stops working:** the two clouds' regions may be far apart. The round trip itself (say 60–80 ms) is then more than the page's budget for one call after another. Then no network fix is enough. Only placing services together or moving them meets the target.

**Edge cases and exceptions:**

- **Idle connections are cut without warning.** NAT devices and firewalls drop connections that are idle longer than their timeout, and tell neither side. So the first call after a quiet period waits on a dead connection. Send keep-alive pings more often than the shortest idle timeout on the path, and check each device's setting.
- **One shared connection on a path with loss.** With HTTP/2 over TCP, one lost packet stops every stream on that connection. Over the internet, keep a few connections, or use HTTP/3 where both sides support it.

#### Follow-up question and quick answer

> **Follow-up:** Connection reuse cut p99 to 650 ms. Is the interconnect still worth buying?
>
> **Quick answer:** Look at the delay left between the clouds. The link is worth it only if removing it costs less, per millisecond, than it is worth. It is also worth it if security policy needs a private path anyway. Measure the delays from loss again after connection reuse. If they are gone, the private link becomes a decision about reliability and compliance, not about latency.

> 🔗 **Go deeper:** [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling) · [HTTP/1.1, HTTP/2 and HTTP/3](#sd-networking/h-http-1-1-http-2-and-http-3) · [Q190. Testing the latency-costs-conversion claim](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim)

> **Mini-challenge:** A marketplace's search API fans each query out to 40 index shards and waits for all of them. Shard p50 is 8 ms and p99 is 20 ms, but shard p99.9 is about 110 ms. Each shard pod runs 20 busy threads under a 1-CPU limit and shows a high share of throttled CFS periods. The team proposes hedging every shard call at its p95. Predict the search API's p99, and say whether hedging is the right first fix.

<details><summary>Answer</summary>

**The search p99.** Waiting for all 40 shards means the search p99 is the shard percentile q where q^40 = 0.99. That gives q ≈ 0.99975. That is beyond the shard p99.9, so the search p99 is above 110 ms.

Even normal queries suffer: 1 − 0.99^40 ≈ 33% wait for at least one shard slower than 20 ms.

**Where 110 ms comes from:**

- A 1-CPU limit allows 100 ms of CPU in each 100 ms period.
- 20 threads use it all in 5 ms. Then the pod is frozen for about 95 ms.
- Add the 8 ms of real work, and you get the slow tail.

**Hedging is not the right first fix.** Hedging at p95 adds about two shard calls per query (40 × 0.05). That means more bursts on pods that are already throttled.

**Fix the cause first:**

- remove the CPU limit and keep an accurate request;
- give search its own node pool;
- reduce the number of threads.

Then add hedging with a budget, and combine partial results at a deadline.

See [Q192](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50) and [Q193](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use).

</details>

## Performance governance, compliance and throughput (Q201–Q208)

### Q201. HSM signing caps month-end payment throughput

> **Scenario.** A payments institution must sign every outgoing ISO 20022 message with keys held in a FIPS 140-3 Level 3 HSM (secure key hardware). At month-end volumes of 4,000 messages a second, signing speed becomes the limit, and queues grow by 20 minutes. Security will not allow private keys in application memory. How do you reach the target, by signing in batches where schemes allow, adding HSM capacity or changing the key hierarchy, while keeping the control?

> **The idea:** A hardware key store can sign only so fast. Find whether the limit is the hardware or the way you call it.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** at month-end, the company must put a tamper-proof digital signature on 4,000 payment messages every second. The signing machine (HSM, hardware security module) cannot keep up. Payments wait for twenty minutes. That puts settlement deadlines, and the customers waiting for them, at risk.

**The everyday analogy:** a notary's office on the last day of the month has one official seal. It may never leave the building, and can only be used so fast. You can speed things up in three ways:

- Send the notary a one-page summary to stamp instead of the whole file (this is the digest).
- Open more desks, each with its own registered seal (more HSMs).
- Staple many items under one stamp where the court accepts it (bulk messages).

Where the analogy fails: a notary reads what they stamp. An HSM signs any digest it receives. So controlling *who* may send digests matters as much as protecting the key.

#### Architectural answer

**1. Root cause / core challenge**

Suppose month-end brings 4,000 messages a second and the signing path completes C a second. Then the queue grows by (4,000 − C) every second. Two different limits can set C. Find which one is in force before you buy anything.

- **The HSM's signing speed.**
  - Azure Managed HSM is rated FIPS 140-3 Level 3, a US security standard. Learn's scaling guide gives about 900 RSA-2048 signatures a second per instance when one partition is available.
  - An instance has three partitions, and Learn suggests planning on two. That is about 1,800 a second, less than half of 4,000.
  - The same table shows EC P-256 (an elliptic curve method) at about 330 signatures a second. So "switch to elliptic curves for speed" can be *slower* here. Measure your own HSM.
- **How many requests the client sends at once.** By Little's law, requests in progress = throughput × latency. At 10 ms per signing round trip, 4,000 a second needs 40 calls at once. A signing service with 16 sessions or threads can do at most 1,600 a second, whatever the HSM can do.

**How to prove it:** during a month-end, chart HSM operations per second, latency per operation and the number of requests in progress in the signing service.

- Operations stay flat while latency rises: the HSM is full.
- Operations stay flat *below* its rate while latency is low: the client is the limit.

**2. Production architectural fix**

The security rule stays fixed all the way: **private keys never leave a FIPS 140-3 Level 3 boundary**. Everything below works inside it.

1. **Remove the client limits first (weeks).**
   - Calculate a hash (short fingerprint, called a digest) of each message in the application, and send only the digest to the HSM. The sign call takes a digest, so the data sent is very small.
   - Raise the number of parallel signing requests to at least rate × latency plus spare, for example 80 at once. Spread sessions across all partitions.
2. **Add more HSM capacity (weeks to a quarter).**
   - Size for 4,000 a second at about 70% use, so plan about 5,700 a second of capacity. At 1,800 per Managed HSM instance, that is four instances.
   - You may need to *guarantee* the rate with only one partition per instance working. Then you need five instances at 100% (4,000 ÷ 900), and seven with the same spare capacity.
   - Learn limits Managed HSM to five instances per subscription per region. So you would use several subscriptions or regions.
   - Share the load across instances. You can use the same key in each (check how your HSM copies keys inside a security domain). Or use a separate key and certificate for each instance, if the scheme accepts several.
3. **Change how keys are arranged, inside the boundary.** A root key in the HSM approves several signing keys. Each signing key is in its own HSM partition or cluster, so capacity grows with partitions. Keys in a protected memory area (enclave) or in application memory are not allowed, because that breaks the rule.
4. **Sign in batches where the payment scheme allows it.**
   - The scheme rules may let one message carry many transactions, such as a bulk credit transfer. Then one signature covers the whole batch. Ten transactions per message cuts signing work to one tenth.
   - Signing one list of hashes of many messages works only if every receiver checks that format. Most schemes require one signature per message. So get the scheme's written agreement first.
5. **Spread out the peak.** Sign in order of settlement deadline: urgent payments first, and bulk payments that can wait spread over the day. A queue that clears before the deadline is acceptable.
6. **Govern it.** The CISO (chief information security officer) owns the security rule, and the head of payments owns the throughput. Together they approve the HSM capacity plan every quarter. Test month-end at 1.5 times the forecast. Track the p99 age of the queue against the deadline, and keep peak HSM use below 70%.

**3. Key trade-offs**

| Lever | Throughput gain | Cost or risk |
|---|---|---|
| Digest-only, more concurrency | Up to the HSM's rate | Small: a code change in the signing service |
| More HSM instances | Grows in line with instances | HSM cost, and keys to distribute and manage |
| Key hierarchy | Grows in line with partitions | More certificates to manage and register |
| Bulk messages | Large | Only where the scheme allows. One bad signature affects more. |
| Peak shaping | Clears by the deadline | Some payments settle later in the day |

**Where this stops working:** the scheme may require one signature per message with one registered key, and that key may live in only one HSM cluster. Then that cluster limits throughput. The remaining options are a faster HSM tier, or a dedicated or payment-specific HSM with a higher signing rate. Measure it before you buy.

**Edge cases and exceptions:**

- **Changing keys during the peak.** Suppose you replace the signing key or certificate in month-end week. Every receiver must then switch while busy, and any late receiver rejects messages. Do not change keys during the peak period. Do it in the middle of the month.
- **A correct digest in the wrong format.** The application builds the digest, so it can use a wrong hash or padding type (for example PSS instead of PKCS#1 v1.5). The HSM still signs it. But the receiver rejects the signature. Before you switch, test from end to end with the scheme's own checking tool.

#### Follow-up question and quick answer

> **Follow-up:** Security proposes caching signatures for identical messages to save HSM calls. Is that sound?
>
> **Quick answer:** Payment messages are almost never identical, because their IDs and times differ. Caching risks attaching a signature to the wrong message. The saving is almost zero and the risk is real, so say no.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Q907. Key Vault Premium, Managed HSM or Cloud HSM](#sa-m19/h-q907-key-vault-premium-managed-hsm-or-cloud-hsm) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q202. Synchronous audit writes on the order path

> **Scenario.** A high-frequency trading firm must timestamp order events to within 100 microseconds of UTC and keep complete records under MiFID II. Compliance wants every event written to a remote store that cannot be changed, before the order is confirmed. This adds 6 ms to a 200-microsecond order path. How do you meet the clock and record rules without a remote write on the busy path? How do you prove nothing is lost?

> **The idea:** Keeping good records and writing them remotely before confirming are two different things. Meet the goal without waiting on the busy path.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the compliance team has turned a record-keeping rule into a wait on every single order. The order path is now about thirty times slower than it was built to be. In high-frequency trading that means losing trades to faster competitors. The records could be kept complete without the wait.

**The everyday analogy:** on a hospital ward, every dose of medicine must be recorded fully and in a way that cannot be changed. But nobody makes the nurse walk to the records office in another building before the next patient gets medicine.

- The nurse writes the chart at the bedside.
- A colleague signs it too.
- The ward camera records the round.
- Charts are collected every hour and checked against the pharmacy records.

Where the analogy fails: on a ward, a missing chart is easy to see. In a computer system, a missing event stays invisible, unless sequence numbers and matching checks are built to show it.

#### Architectural answer

**1. Root cause / core challenge**

The rule has been confused with one way of meeting it. A 6 ms remote write on a 200 microsecond path makes it 31 times slower. In high-frequency trading that is the difference between getting the trade and missing it.

Separate the two rules:

- **Keeping clocks accurate.**
  - The EU rules began as RTS 25 (Delegated Regulation (EU) 2017/574).
  - They are now in Delegated Regulation (EU) 2025/1155. It was published in the Official Journal in November 2025, and replaced 2017/574. Check the current text for the date each part starts to apply.
  - For trading with high-frequency algorithms, the largest allowed difference from UTC (world standard time) stays at 100 microseconds.
  - Other summaries say the required timestamp detail has become stricter (check the current text).
  - UK firms follow the version kept in UK law. So confirm which rules apply to each trading venue.
- **Record keeping.** MiFIR Article 25 requires firms to keep order and transaction data available to the regulator for five years. The records must be complete, accurate and protected from changes.

Neither rule says "write to a remote place before you confirm the order". They need a **correct time recorded at the event** and a **record that cannot be lost or changed**. You can meet both away from the hot path (the time-critical path), if you can prove nothing is missing. So the real challenge is evidence, not speed.

**2. Production architectural fix**

1. **Make time traceable.**
   - Use PTP (Precision Time Protocol) from a master clock set by satellite (GNSS) at each data centre near the exchange. Use hardware timestamps on the trading network cards. Watch the clock difference all the time, and alert well inside the limit, for example at 25 microseconds (illustrative).
   - Write down how the time links back to UTC, and what happens if the satellite signal is lost (holdover). Take the timestamp in hardware when the event happens, not when the log is written.
2. **Record without waiting.** Use three separate records, so that losing any one can be detected and repaired:
   - **Network capture.** A passive tap with hardware timestamps records every order message from the side. It adds no delay.
   - **Local journal.** Before confirming, the application adds each event to a journal, with a sequence number for each session. It writes to its local disk and to one partner server in the same rack. Measure the cost. It is usually microseconds, not milliseconds. This survives the failure of one server.
   - **Remote store that cannot be changed.** A sender copies the journal in the background, within seconds, to a WORM store (write once, read many) at another site. An example is an immutable blob container with a time-based retention rule of at least five years.
3. **Prove nothing is lost.**
   - **Missing numbers.** The store checks the sequence numbers of each session all the time and alerts on any gap.
   - **Three-way matching.** Every day, compare the journal, the network capture and the venue's copy of your orders (drop copy) and execution reports. Every order the venue confirmed must be in all three. Every mismatch becomes a case with an owner.
   - **Proof of no tampering.** Link each batch to the one before with a hash (a fingerprint chain), and store the latest link in the immutable store.
   - **Delay as a target (SLO).** Alert if the remote store is more than 5 seconds behind the journal.
4. **Agree the rule with compliance as a goal, not a method.** Write it as: "complete, accurate, traceable to UTC, tampering can be detected, kept five years, and recoverable with no loss beyond a written time window". Then show compliance how each part of the design meets each point. The risk and compliance function (second line of defence) approves it. Internal audit tests the matching every quarter.
5. **Break things on purpose.** Stop a trading server in the middle of a burst, cut the sender and fail the master clock. Then show that the matching finds and repairs every gap.

**3. Key trade-offs**

| Design | Hot-path cost | Loss window | Evidence burden |
|---|---|---|---|
| Synchronous remote write | About 6 ms | None | Low |
| Local journal plus peer, async ship | Microseconds | Both servers lost before the copy. The network capture covers this. | Matching is required |
| Wire capture only | Zero | Content that does not appear on the network | High |

Background (asynchronous) designs move the effort from delay into operations and audit evidence. PTP master clocks and network taps are an equipment cost at each site.

**Where this stops working:** the regulator or the firm's own policy may clearly require the remote write before confirmation. Then you have no choice about the design. Instead, shorten the distance: put a copied, add-only store in the same data centre near the exchange.

The waiting write then costs tens of microseconds, and you copy to the remote site in the background.

**Edge cases and exceptions:**

- **Leap seconds.** A leap second may one day be announced. Some clocks spread it over hours ("smearing"). Such a clock is far more than 100 microseconds from UTC during that time. Decide in advance whether trading clocks jump or smear. Write down how timestamps stay traceable during it.
- **The journal stops.** If the local disk is full or the partner server stops confirming, the only safe action is to stop accepting orders. Never confirm an order that is not recorded. Alert on journal disk space and partner delay well before that.

#### Follow-up question and quick answer

> **Follow-up:** The grandmaster loses its satellite signal for 40 minutes. Are you still compliant?
>
> **Quick answer:** Only if the backup clock inside (holdover oscillator) keeps you within the 100 microsecond limit for that time. You must also show it from the difference logs. Plan for this with a second master clock using a separate time source. Also define a procedure to stop high-frequency strategies if the difference gets close to the limit.

> 🔗 **Go deeper:** [Clocks](#sd-coordination/h-clocks) · [WORM audit logs: the tape nobody can rewind](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind) · [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust)

### Q203. Tokenisation vault calls inflate checkout p99

> **Scenario.** A marketplace's checkout calls an outside tokenisation vault (it swaps card numbers for safe codes) for every card action. So its own services stay out of PCI DSS scope. Each call adds about 120 ms, with three calls per checkout, so checkout p99 is 1.4 seconds against an 800 ms target. How do you cut the delay, by making fewer calls, tokenising in the user's device or placing the vault nearby, while keeping the reduced scope? How does each option change the audit?

> **The idea:** Calls made one after another add their delays. Make fewer calls, reuse connections and place the service closer.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every card payment makes three calls to an outside service that keeps card numbers safe. Together they push checkout far over its time target, and some shoppers give up. But the service exists to keep the company's own systems out of a large card security audit. So the fix must keep that protection.

**The everyday analogy:** a jewellery shop keeps every gem in a bank vault across town. For one sale, an assistant drives to the vault to leave the gem. Then they drive back to fetch it for the person who values it. Then they drive again to leave it there for safety. A smarter shop lets the customer give the gem to the vault's courier at the door. The vault then delivers it straight to the valuer. Where the analogy fails: carrying a gem through the shop does not put the whole shop under inspection. But one server that touches a card number brings every connected system into PCI DSS scope (the card security audit).

#### Architectural answer

**1. Root cause / core challenge**

Three calls one after another, at about 120 ms each, cost 360 ms in a typical case. They cost more at p99, because each call adds its own slow tail. The 120 ms is usually not the vault's work but the path. It is a round trip to another region. A new TLS handshake is added whenever the client does not reuse a connection.

The design question is **why checkout touches the card at all**. The three calls are usually:

1. turn the card number the browser sent to your server into a token (a safe stand-in value);
2. turn the token back into the number (detokenise) to call the payment provider;
3. make a token again to save the card for later use.

Each one exists only because card data passes through your servers. Remove that, and the calls go too.

**How to prove the split:** for each vault call in slow checkouts, split the time into connection setup, TLS, waiting and server time. Then rank the three calls by how much they add.

**2. Production architectural fix**

1. **Reuse connections and do independent work in parallel (days).** Keep a ready HTTP/2 connection pool to the vault, and choose the vault region nearest checkout. Start fraud scoring, stock reservation and shipping price requests at the same time as the card steps. This often reduces 120 ms to 30–50 ms per call (illustrative), with no audit change.
2. **Make fewer calls (weeks).**
   - Save the token from the first call and use it for every later step.
   - Replace "detokenise, then call the provider" with the vault's **forwarding proxy**, if it offers one. You send the token, and the vault puts in the card number and sends the request to the payment provider in one step.
   - For saved cards, use **scheme network tokens** (tokens issued by the card network), so returning customers need no vault call.

   Three calls become one, or none for returning customers.
3. **Create the token in the browser (one to two months).** Use hosted payment fields in an iframe (a small embedded page), served by the vault or payment provider. They send the card number straight from the browser to the vault. Your server receives only a token. The token call leaves the server's critical path. It runs while the customer is typing, before they press Pay.
4. **Put the vault next to checkout (a quarter or more).** Run the token service yourself, in the same region as checkout. This gives the lowest delay, but then you run a cardholder data environment (the systems that handle card data).
5. **Safety check.** Set a checkout latency budget that allows at most one card data call that the user waits for. Alert when the vault call p99 goes over its budget.

**How each option changes the audit** (confirm the result with your QSA, the approved auditor, and your acquirer, the bank that processes card payments):

| Option | Effect on scope |
|---|---|
| Pooling, parallel calls, fewer calls | None. Card data still never touches your servers after capture. |
| Client-side hosted fields | Can reduce the scope further for online shops. See the note below. |
| Co-located, self-run vault | Increases scope. The vault, its network area and everything connected to it are in the cardholder data environment. This usually means a full assessment. |

About the hosted fields option:

- If every payment element comes from the provider's iframe, the merchant may qualify for SAQ A (the shortest self-assessment form).
- Since the January 2025 update, SAQ A drops requirements 6.4.3 and 11.6.1. But it adds a condition: the merchant confirms its site is not open to script attacks that could affect its online sales systems.
- A page that runs your own JavaScript to send the card number points towards SAQ A-EP.

So the options that keep the smaller scope are the first three. Placing the vault yourself trades scope for milliseconds. It is rarely worth it, unless the vault provider cannot serve your region at all.

**3. Key trade-offs**

- **Forwarding proxies and network tokens** tie you more closely to the vault provider's features and prices.
- **Hosted fields** limit how you style and check the card form. They also make the browser page a security control, and you must keep evidence that it is protected from script attacks.
- **Running checkout steps in parallel** means you need actions to undo work when the card fails, such as releasing reserved stock.

**Where this stops working:** the business may need to run card logic itself, for example its own routing that reads which bank issued the card, across many providers. Then card data must reach your services.

So you cannot keep the small scope. You need a well separated cardholder data environment, and placing the vault yourself becomes the right answer.

**Edge cases and exceptions:**

- **3-D Secure checks are outside your budget.** When the card issuer asks the shopper to approve in a banking app, checkout waits for a person. Measure the 800 ms target on server time, and report the approval time separately. Otherwise the vault work is judged by a timer it cannot control.
- **Hosted fields that never load.** Something can block the provider's iframe. It may be a strict Content Security Policy (browser rule about what may load), a privacy add-on or a company proxy. Then use the provider's own hosted payment page, which still keeps card data off your servers.

#### Follow-up question and quick answer

> **Follow-up:** After the change, one vault call remains, with a p99 of 300 ms during sales. What next?
>
> **Quick answer:** Use the connection spans to check whether the cause is the provider's capacity or your connection pool. If it is the provider, agree a latency term and a regional endpoint closer to checkout. Meanwhile, give the call a deadline and a clear way to retry, so a slow vault costs a retry, not a failed order.

> 🔗 **Go deeper:** [PCI DSS scope reduction: never touch the card number](#fin-compliance/h-pci-dss-scope-reduction-never-touch-the-card-number) · [Network tokenisation: never hold the card number](#fin-payments/h-network-tokenisation-never-hold-the-card-number) · [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget)

### Q204. Residency split erodes ranking economies of scale

> **Scenario.** A social network must now keep EU and Indian users' personal data inside those regions, under laws and contracts. So its one global ranking cluster becomes three. Each sees a third of the traffic. Cache hit ratios fall from 92% to 70%, and ranking cost per request rises 45%. How do you redesign the feed pipeline to meet residency without losing the savings of size, and what may still be shared globally?

> **The idea:** Splitting one system by region loses the savings of size, such as a high cache hit ratio. Share only what the law allows.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** laws and contracts now require European and Indian users' data to stay in their own regions. So one large feed ranking system has become three smaller ones. Each works less efficiently, so the same feed now costs almost half as much again to produce.

**The everyday analogy:** a big city library is split into three branches, because each reader's borrowing record must stay at their home branch. Popular books now need three copies. A rare book is requested only a third as often at each branch. But the catalogue, which holds no reader details, stays one shared list. Where the analogy fails: a book never expires on the shelf, but a cache entry does. So lower demand per item hurts a cache much more than it hurts a library.

#### Architectural answer

**1. Root cause / core challenge**

Splitting one pool loses three benefits of size (economies of scale) at once.

- **Cache hit ratio.**
  - A cache hits when an item is asked for again before it expires.
  - With a third of the traffic, each rare (long tail) item is asked for only a third as often in each region. So more items expire unused.
  - Popular items are now cached three times.
  - The miss rate rose from 8% to 30%. So the backend does **3.75 times** as many feature lookups. That alone explains most of the 45%.
- **Spare capacity.** Peaks in a smaller pool are relatively bigger, because variation grows roughly with the square root of load, not in a straight line. Each of three pools needs a larger share of spare capacity than one pool.
- **Fixed costs.** Three of every model server, index and control plane, each underused outside peak.

Note what the law asks. Neither the GDPR nor India's DPDP Act, as passed, is a general law requiring all data to stay in the country. The strict in-region rule here comes from the stated regulatory and contract promises.

Treat those as the limit, and let the lawyers and the DPO (data protection officer) define exactly which data it covers.

**2. Production architectural fix**

1. **Sort the data into types, with the lawyers deciding (month 1).** Ranking uses four kinds of data:

| Data | Typical classification | Where it may live |
|---|---|---|
| User features, interactions, graph, user embeddings | Personal | In-region only |
| Content authored by users in the region | Personal data of the author | In-region, unless the lawyers agree otherwise |
| Non-personal catalogue: publisher, brand, licensed media metadata | Not personal | Global |
| Aggregates, such as popularity counts with minimum-count thresholds | Decided by the lawyers | Global if approved |

   Whether model weights (the learned numbers in a model) trained on personal data may be shared is disputed. Get a written decision before you share them. (Embeddings are lists of numbers that describe a user or item.)

2. **Share what may be shared (months 2–3).**
   - **Code, model design and feature pipeline definitions,** deployed the same way in every region.
   - **Global training without moving data,** if the lawyers approve: train in each region and combine the weights centrally (federated averaging). If not, train in each region and share only training settings (hyperparameters) and test results.
   - **One global cache layer for non-personal data,** copied to each region, for the catalogue and approved summary features. This brings back the hit ratio for the part of the data that never needed splitting.
3. **Win back the hit ratio in each region.**
   - Give the regional caches more memory. Memory is much cheaper than ranking computation, and the hit ratio grows as the cache gets larger compared with the active data.
   - Keep stable features longer (longer TTLs), and combine requests, so many misses for the same item at once make one backend call.
   - Prepare candidate items for active users inside the region outside peak hours, so ranking at request time does less work.

   Raising the regional hit ratio back to 85% halves backend lookups compared with today: a 15% miss rate instead of 30%.
4. **Share capacity between workloads, not between regions.** Run regional ranking on a shared platform in that region. Share it with other services that peak at different times, such as overnight batch preparation. That wins back some sharing within each region.
5. **Measure and govern.**
   - Track **cost per 1,000 feed loads per region**. Report the extra cost of residency to the board as a named cost of compliance.
   - Feed p99 and hit ratio per region become indicators (SLIs).
   - A data classification board, with privacy, legal and architecture members, owns the list of what may be shared and reviews it every quarter.

**3. Key trade-offs**

- **Federated or regional training** may make models weaker for smaller regions. Measure user activity per region, and accept a gap only if the lawyers will not approve sharing.
- **Bigger caches and longer TTLs** add memory cost and older data, and the feed may show slightly old counts.
- **A global layer for non-personal data** needs strict controls, so personal data never gets in by mistake. Enforce this with labels in the data structure and automatic checks in the pipeline.
- **Preparing results in advance** wastes work for users who do not open the app.

**Where this stops working:** if more countries require processing in their own region, each new region adds a fixed minimum cost. Above five or six regions, a smaller regional model, or a system hosted by a partner in the region, may cost less than copying the whole ranking system.

**Edge cases and exceptions:**

- **Users who travel or move.** An EU user on holiday in India is still served from the EU region. This is because residency follows the account's data, not the phone's location. Send requests to the home region and accept the extra round trip. A permanent move needs a controlled data migration, not a routing change.
- **Small counts can identify people.** A popularity count that is anonymous across the world can point to one person in a small regional community. Apply a minimum count for each region before a summary goes into the global layer.

#### Follow-up question and quick answer

> **Follow-up:** A product manager wants EU users to see trending posts from India. Does residency forbid it?
>
> **Quick answer:** Showing public content across regions is a product and legal question, not a storage question. The usual method sends the finished public post through the content delivery path. The Indian user's personal data and the EU viewer's actions stay in their own regions. The lawyers approve exactly which data crosses.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q205. Performance failures found two weeks before launch

> **Scenario.** A group has 70 delivery teams. Last year 9 of its 14 big launches were late or performed badly for speed reasons, almost all found in the last two weeks. This is because its architecture review board approves designs from diagrams, with no capacity or delay evidence. How do you build speed checks into the delivery steps, with non-functional requirements, design-time models, test gates and production reviews, without making the board a bottleneck?

> **The idea:** A diagram can't show whether a design is fast enough. Ask for numbers and a capacity model early.

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** most of the company's big launches have problems, because nobody checks whether a design can carry the load until two weeks before going live. By then, the only choices are to delay or to launch something slow. Both cost money and trust.

**The everyday analogy:** a wedding hall is built from rough drawings. Nobody checks whether the dance floor can hold 500 guests until a week before the wedding, when everyone is asked to jump on it. A sensible planning office checks the load calculations on the drawings. It lets small garden sheds pass quickly and keeps the full review for big halls. Where the analogy fails: the load on a floor follows known physics, but a traffic forecast can be wrong by several times. So the 30-day review that corrects the model matters more here than any building inspection.

#### Architectural answer

**1. Root cause / core challenge**

Teams find out about performance at the end instead of designing for it. A diagram shows boxes and arrows, but no arrival rate, percentile, data size or limit of a dependency. So the first real evidence is the load test two weeks before launch.

By then the only options are to delay or to launch with poor performance. 9 out of 14 is 64% of major launches.

There are three gaps:

- **No numbers at design time.** Nobody writes down the peak arrival rate, target p99 or growth, so nothing can be checked.
- **No model.** Nobody multiplies rate by latency to find concurrency, connections, RU/s or HSM operations. So shared limits stay hidden.
- **Evidence comes too late.** The first test is close to launch. A problem found in the last two weeks costs many times more than one found at design time.

The fix must not send 70 teams through one board meeting. That only swaps late discovery for a long queue.

**2. Production architectural fix**

1. **Sort launches by risk at the start.** A two-minute form asks about peak rate, effect on revenue or regulation, new shared dependencies and expected growth.
   - **Tier A:** high load, critical or regulated. About 15% of launches get a performance review.
   - **Tier B:** reviewed by a trained performance champion (a local expert) in the same area.
   - **Tier C:** the team checks itself using the template, with random audits only.
2. **Write non-functional requirements (how well the system must work) as numbers.** Use a one-page template. It holds peak arrival rate and where it came from, and p99 and p99.9 targets for each user journey. It also holds data sizes, data growth over 18 months and budgets for dependencies. Last, it lists failures to survive, such as losing a zone.
3. **Require a model at design time.** One sheet for each Tier A and B design:
   - concurrency at each tier using Little's law;
   - a utilisation target for each tier based on its p99 SLO;
   - every shared limit reached at peak times 1.5: connection pools, partitions, quotas and supplier limits.

   Reviewers check the calculations, not the diagram.
4. **Put checks into the delivery process, not into meetings.**

```mermaid
flowchart LR
  A["Intake<br/>risk tier"] --> B["Design<br/>NFRs and capacity model"]
  B --> C["Build<br/>pipeline regression gate"]
  C --> D["Pre-launch<br/>test at 1.5x forecast,<br/>6 weeks out"]
  D --> E["Launch<br/>canary with SLO burn guard"]
  E --> F["30-day review<br/>forecast vs actual"]
  F -.-> B
```

   - **Build:** automatic regression checks against baselines (see [Q170](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression)).
   - **Before launch:** a test shaped like production at 1.5 times the forecast, six weeks before launch. Then there is time to fix what it finds.
   - **Launch:** a canary with automatic rollback when the error budget burn rate passes its limit.
   - **30 days after launch:** compare the forecast with what happened. Use the differences to improve future models and templates.
5. **Keep the board fast.** It reviews Tier A launches in writing, without a meeting, using the model and the evidence, within five working days. It meets only for disagreements and exceptions, and every exception has an end date. The platform team provides the tools: a load test service, templates, dashboards and a capacity calculator. The board sets the standards. It does not do the work.
6. **Roll out in stages.**
   - Quarter 1: try it with the next ten Tier A launches, and train 15 champions.
   - Quarter 2: required for Tier A, optional for B.
   - Quarter 3: all tiers.

**Measures of success:**

- launches delayed or slow for performance reasons, from 9 of 14 down to 2 or fewer;
- the typical (median) time between finding a performance problem and launch, rising from two weeks to six or more;
- how accurate the forecast was at the 30-day review;
- how long the board takes to review.

**3. Key trade-offs**

- **The templates take team time,** about a day for each Tier A design. That is cheap compared with a delayed launch, but teams would dislike it if applied to Tier C.
- **Champions need training and protected time.** Without it, peer reviews become automatic approvals.
- **A test six weeks before launch** tests software that is not finished. Use it together with the pipeline checks, which catch slowdowns after that.
- **Teams can cheat the tiers.** Audit a sample of Tier C, and move any launch that fails in production to a higher tier.

**Where this stops working:** for truly new kinds of workload, the model's inputs are only guesses. Then the process should require an early trial test (spike) of the riskiest part in month one, rather than a more detailed model.

**Edge cases and exceptions:**

- **New load without a new design.** A marketing campaign on an existing service changes the traffic, not the design, so it never reaches the intake form. Add a trigger: a forecast peak far above the last tested level, say double (illustrative), goes back to the start as a launch.
- **Smaller test environments.** A half-size environment hides limits that do not change with size, such as connection caps, partition counts or one shared queue. Test those at full size, or include them clearly in the model.

#### Follow-up question and quick answer

> **Follow-up:** A business sponsor insists on launching despite a failed pre-launch test. Who decides?
>
> **Quick answer:** The responsible business owner decides, with a written risk acceptance. It states the expected slowdown, the effect on customers and the rollback plan. The board records it as an exception with an end date, and makes sure the 30-day review checks what really happened.

> 🔗 **Go deeper:** [Guardrails vs gates](#ea-governance/h-guardrails-vs-gates) · [Decisions: ADR, RFC and ARB](#ea-cheatsheet/h-decisions-adr-rfc-and-arb) · [Q170. Noisy pipeline gates miss a real regression](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression)

### Q206. Mandated mesh sidecars break low-latency budgets

> **Scenario.** A group's platform rule requires a service mesh with mutual TLS sidecars for all 600 services. Its trading and ad-bidding teams report 2 to 4 ms added per step at p99, which breaks their delay budgets. How do you measure the real extra time and control exceptions? How do you choose between a mesh mode without sidecars, exemptions per workload with other controls, or a separate low-delay platform level?

> **The idea:** A sidecar mesh adds two proxies to every step. Most requests barely notice, but very tight delay budgets do.

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** the company sends every service's traffic through small security helpers (sidecars). They add a few milliseconds at each step. For trading and ad bidding, those milliseconds decide whether they win. These teams now miss their deadlines, or feel tempted to skip the standard completely.

**The everyday analogy:** in an office, one guard checks your badge when you leave a room and another when you enter the next. For office work, that is fine. A racing team changing a wheel passes it from hand to hand, and any guard is too many. So the pit area is fenced, and people are checked at the gate instead. Where the analogy fails: a guard is slow every time. A proxy costs very little in a typical case and hurts mainly when it lacks CPU or writes many logs. That is why you tune before you allow exceptions.

#### Architectural answer

**1. Root cause / core challenge**

A sidecar mesh puts **two proxies on every hop**: one next to the caller and one next to the called service. Each one ends and restarts the mTLS connection (mutual TLS, where both sides prove who they are).

In a typical (p50) case, this usually costs much less than a millisecond. The 2–4 ms the teams see at p99 usually comes from causes that can be avoided:

- **Throttled sidecars.** CPU limits are too low for bursts (see [Q193](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use)).
- **Full access logs and monitoring data** for every request.
- **Frequently reopened connections** between proxies, automatic protocol detection, and retries set in the mesh on top of the client's own retries.

Whether 2–4 ms is acceptable depends on the budget. An ad auction with a 100 ms deadline and five hops loses 10–20 ms, which is 10–20% of its budget. A trading path measured in hundreds of microseconds cannot afford even one proxy.

The governance problem is that the standard requires a **method** (sidecars). What the company really needs is a set of **control goals**: encryption while data travels, a verified identity for each service, permission checks between services, and monitoring data.

**How to measure the real extra cost:**

- Run the same service on the same node pool, with and without the sidecar added. Send load at a fixed arrival rate like production, and record p50, p99, p99.9 and CPU for each.
- Repeat after tuning the sidecar's CPU, log sampling and connection pooling.
- Publish **mesh delay per hop** as a platform indicator (SLI), so the discussion starts from data.

Tuning often removes most of the p99 delay. What remains is the real cost.

**2. Production architectural fix**

1. **Tune first (weeks).** Give sidecars enough CPU for peak and turn off full access logs on busy paths. Make retry rules match, and keep connections to the next service open. Measure again.
2. **Rewrite the standard as control goals, with approved ways to meet them.** Approve three patterns that meet the goals:

| Pattern | How it meets the controls | Status on AKS, December 2026 |
|---|---|---|
| Sidecar mesh (default) | Proxy mTLS, identity and policy | Istio add-on, supported |
| Sidecar-less (ambient) mesh | L4 mTLS on each node, with optional L7 waypoint proxies | The Istio add-on does not yet support ambient. Azure Kubernetes Application Network is based on ambient but is in preview. Running Istio ambient yourself loses add-on support. |
| In-process controls | mTLS inside the application with workload certificates, network policy, permission checks in code | The team owns it, with evidence |

3. **Ad bidding: move towards no sidecars when this is supported.** Ambient mode removes the proxy in each pod and keeps L4 mTLS on the node. Until a supported option is generally available on your platform, keep tuned sidecars, and try Application Network outside production.
4. **Trading: a separate low-latency tier.** Separate node pools or clusters with whole CPUs fixed to pods, no mesh, and mTLS inside the application where traffic goes between servers. Add strict network separation, workload identity and intrusion monitoring on each server as replacement controls. This is a **different version of the platform**, with named owners and its own evidence for the controls, not an exemption.
5. **Govern exceptions.**
   - Every exemption needs measured delay data, the replacement controls matched to each goal, a security approval and an end date of 12 months at most.
   - The platform architecture board approves exceptions. A person acting for the CISO confirms that the controls are equal.
   - Report the number and age of active exceptions every quarter. A rising number means the standard is wrong.
6. **Measure success** by:
   - delay per hop at p99 for each platform pattern;
   - share of services that meet their latency budget;
   - no audit findings on encryption while data travels;
   - the number of exceptions over time.

**3. Key trade-offs**

- **Ambient mode** changes what fails together. A proxy problem on a node affects every pod on that node. L7 rules need waypoint proxies, which add a step back.
- **mTLS inside the application** spreads security code across teams and languages, and each team must test certificate renewal.
- **A separate tier** means a second platform to run and audit. Keep it for workloads whose budgets are too small for any proxy.
- **Tuning sidecars** with more CPU and less logging costs more and shows less about those steps.

**Where this stops working:** regulation or a customer contract may require L7 permission checks and a full audit record of every request on every hop. A path without proxies cannot provide that. Then the low-latency tier must build those controls into the application itself, or the latency budget must change.

**Edge cases and exceptions:**

- **The move can break strict mTLS.** During the move, some services use ambient or in-application mTLS and others keep sidecars. A strict mesh-wide mTLS rule can then reject callers. Allow "permissive" mode (encrypted or not) per namespace for a short period with an end date. Watch unencrypted traffic fall to zero before you go back to strict.
- **Market data that never goes through the mesh.** Multicast or UDP feeds (messages not using TCP connections) skip a TCP proxy mesh completely. Treat them as outside the mesh, with their own network separation controls, not as exceptions to approve.

#### Follow-up question and quick answer

> **Follow-up:** Forty other teams now ask for the same exemption. What do you do?
>
> **Quick answer:** Ask each team for the measured delay after tuning, compared with its own latency budget. Most requests will then disappear. If many teams still qualify, the standard method is too heavy for the company. Then the board should change the standard, for example by using ambient mode once it is supported, instead of giving 40 exceptions.

> 🔗 **Go deeper:** [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) · [Exceptions with an expiry date](#ea-governance/h-exceptions-with-an-expiry-date) · [Q193. CPU limit throttling at 35 percent use](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use)

### Q207. Mandatory content scanning backs up publishing

> **Scenario.** A short-video platform must scan every upload for illegal content before it can be seen, and the scan is now the slowest step. At 15,000 uploads a minute, the queue builds up, and median time to publish has grown from 20 seconds to 9 minutes at evening peaks. How do you redesign the pipeline for more throughput and faster publishing, with levels of checking, priorities and flexible capacity, without weakening the safety control?

> **The idea:** When work arrives faster than it is checked, the queue grows. Use more capacity and priorities without skipping the check.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every video must be checked for illegal content before anyone can see it. In the evening the checking cannot keep up, so creators wait nine minutes instead of twenty seconds. The checks cannot be skipped. So while the system is slow, creators post less, or post somewhere else.

**The everyday analogy:** think of airport security on a holiday weekend.

- Every passport is checked against a list of wanted people in seconds.
- Most bags pass through the X-ray belt.
- A few bags are opened by hand.
- A few passengers go to a second interview.

Passengers with only hand luggage get their own queue, and nobody boards without being checked. Where the analogy fails: at an airport, every bag goes on the same belt. Here, the fast automatic classifier decides who gets the deeper checks. So how much it catches (its recall) is itself part of the safety control.

#### Architectural answer

**1. Root cause / core challenge**

15,000 uploads a minute is 250 a second. By Little's law, a 20-second time to publish means about 5,000 uploads are in the pipeline. At 9 minutes it is about 135,000. The scanner receives work faster than it finishes it. So the backlog grows during the evening and clears overnight.

Three design choices make it worse:

- **One scan path for everything.** Every video gets the most expensive analysis, even when a cheap check could decide.
- **Steps one after another.** Scanning waits for video conversion (transcoding), so time to publish is the sum of both.
- **One first-in, first-out (FIFO) queue.** One 10-minute video holds up dozens of short clips behind it.

**Work out the gap** (illustrative):

- Suppose a full scan needs 8 GPU-seconds per upload (one graphics processor working for 8 seconds).
- Arrivals need 250 × 8 = 2,000 GPU-seconds of work every second, which is 2,000 busy GPU slots.
- At a 70% use target, provide about 2,900.

Compare that with what the evening servers really provide. The difference is how fast the backlog grows.

**How to prove it:** during an evening, chart queue length, age of the oldest item and scanner throughput. Use traces to split time to publish into waiting, scanning and transcoding.

**2. Production architectural fix**

The safety control is fixed: **nothing becomes visible until every required check has passed**. Every change below changes the order or speed of the checks. None removes a check.

```mermaid
flowchart LR
  U["Upload"] --> H["Tier 0: hash match<br/>against known-content lists"]
  H --> Q["Queues by length class"]
  Q --> C["Tier 1: fast classifiers<br/>keyframes and audio"]
  C --> D["Tier 2: deep model<br/>uncertain or high-risk"]
  D --> R["Tier 3: human review<br/>borderline only"]
  U --> T["Transcode in parallel"]
  C --> P["Publish when checks<br/>and transcode both pass"]
  D --> P
  R --> P
  T --> P
```

1. **Use levels (tiers) of checks.**
   - **Tier 0:** hash matching (comparing digital fingerprints) against industry lists of known illegal material takes milliseconds. A match blocks the upload and starts the reporting process at once.
   - **Tier 1:** fast classifiers (automatic models) look at key video frames and audio, and clear most content.
   - **Tier 2:** a deeper model checks the uncertain or high-risk share, perhaps 10–20% (illustrative).
   - **Tier 3:** people review borderline cases.

   Which checks are *required* for each type of content, and how many frames to sample, are safety decisions. The trust and safety owner makes them, based on measured recall. Engineers do not change them to save time.
2. **Scan at the same time as transcoding.** Scan the uploaded file, or parts of it as they arrive, while transcoding runs. Publish when both finish.
3. **Set priorities without leaving anyone waiting for ever.**
   - Use separate queues for different video lengths, so short clips never wait behind long videos.
   - Inside a group, give priority by the expected number of viewers. Also use "ageing": priority rises the longer an item waits, so no upload waits past a limit, for example 5 minutes.
   - Priority changes the *order* of scanning, never *whether* an upload is scanned.
4. **Add capacity before it is needed.**
   - Scale workers with KEDA (a Kubernetes tool that scales on events), based on queue length and age of the oldest item.
   - GPU servers take minutes to start. So add them on a schedule before the evening peak, using last week's traffic curve plus forecast growth.
   - Run the backlog work on spot capacity (cheaper servers that can be taken back). Keep the capacity that meets the target on normal VMs.
5. **Fail closed, and show it.** If scanners fail, uploads wait. They are never published without scanning. The creator sees a "processing" status with an estimated time.
6. **Targets and safety checks.**
   - Time to publish: p50 under 30 seconds and p95 under 2 minutes at peak (illustrative).
   - Alert on the age of the oldest item.
   - Measure how much each tier catches (recall) with test sets of labelled examples, so work on speed cannot quietly weaken safety.

**3. Key trade-offs**

| Change | Gain | Cost or risk |
|---|---|---|
| Tiered checks | Most uploads are decided cheaply | The limits between tiers must be governed and audited |
| Parallel with transcode | Time to publish is the longer of the two, not the sum | Transcoding is wasted on content that is then blocked |
| Length-class queues and ageing | Long videos no longer block short ones | More queues to run |
| Scheduled GPU pre-scale | Capacity is ready at peak | You pay for idle GPUs if the forecast is too high |

**Where this stops working:** a regulator may require a particular deep analysis on every upload, so you cannot skip Tier 2 for any of them. Then the only options are more capacity, better use of each GPU and running at the same time as transcoding.

Cost then grows in line with uploads, and the business case must pay for it.

**Edge cases and exceptions:**

- **Live video cannot wait.** A live stream is visible as it happens, so "scan before publishing" cannot work. It needs a different control, agreed with the trust and safety owner. Use a short broadcast delay, checks on samples in real time and a fast way to take it down.
- **When ageing raises every item.** If the backlog is more than the servers can clear within the 5-minute limit, every item reaches top priority. The queue becomes simple first-in, first-out again. Changing the order cannot help then. Add capacity, or limit new uploads per account.

#### Follow-up question and quick answer

> **Follow-up:** During a breaking-news event, uploads triple for an hour. What do you do?
>
> **Quick answer:** Keep the safety control and let time to publish grow, with honest status messages. Use extra spot and on-demand capacity that was approved in advance. Give priority to short clips and verified news accounts, within the ageing limit. Afterwards, add the shape of this event to the capacity model.

> 🔗 **Go deeper:** [Deep dive 5 · Moderation, metadata and the publish flow](#sd-case-video/h-deep-dive-5-moderation-metadata-and-the-publish-flow) · [Q162. Running slot booking hot breaks its p99](#perf-m04/h-q162-running-slot-booking-hot-breaks-its-p99) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q208. Rightsizing savings that tripled peak incidents

> **Scenario.** A retail group's FinOps team cut the cloud bill by 18% by forcing size reductions on 2,000 workloads. Then peak-season incidents tripled, as databases and caches lost their spare room. How do you set rules that balance cost and speed, with cost per order, protected spare capacity for peak-critical layers and joint sign-off by FinOps and SRE? How do you show the balance is right?

> **The idea:** Cutting unused capacity can remove the room needed at peak. Balance cost savings with protected spare capacity.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the finance team saved money by making servers smaller where they looked too big. But the databases and caches were only quiet because it was not the busy season. When the peak came, they ran out of capacity, and incidents tripled. The saving was lost, and more, in lost sales.

**The everyday analogy:** a cricket ground manager counts how many gates are used during a quiet weekday practice. He closes half of them to save on staff. Then the final arrives. Fans queue outside during the first part of the match, and new gates cannot be built on match day. Where the analogy fails: a full gate shows as a queue anyone can see. A database can reach its real limit while the CPU chart used for the saving still looks idle. One such limit is log rate (how fast it can write its change log).

#### Architectural answer

**1. Root cause / core challenge**

Rightsizing means changing resources to a size that matches use. The recommendations were right for the period they looked at, and wrong for the whole year.

- **The look-back period misses the peak.** Azure Advisor's VM rightsizing looks at 7 days of data by default, and at most 90. A recommendation made in summer has never seen last November.
- **The measures miss the real limit.**
  - Advisor's VM rightsizing looks at CPU, memory and outgoing network.
  - Databases and caches usually run out of something else first.
  - In Azure SQL's vCore model, the log rate and IOPS (disk operations per second) limits grow with vCores. So half the vCores means half the maximum write speed, even if CPU looked idle.
  - Making a cache smaller reduces memory, connections and bandwidth all at once.
- **Tiers that hold data cannot grow in minutes.** Web tiers recover by scaling automatically. Databases and caches need their spare capacity before the peak.
- **Only one side had a reason to act.** The FinOps team (cloud cost management) counted savings. The cost of incidents fell on SRE and on revenue.

**Worked example:** a summer recommendation meets a November peak (illustrative figures).

- In August, an order database on 16 vCores averages 20% CPU over Advisor's default 7-day look-back. So it is cut to 8 vCores.
- Last November's peak used 70% of its log rate limit on 16 vCores.
- Log rate grows with vCores. So the same peak now needs 70% × 2 = 140% of the new limit. Writes are slowed, checkout queues behind them, and the incident follows.
- Even the longest look-back, 90 days, run in August, covers May to August and never sees November.

**2. Production architectural fix**

1. **Stop the harm (this month).** Stop automatic rightsizing on databases, caches, queues and search. Restore their old sizes, or the size for the forecast peak, at least four weeks before the next peak. Then load test.
2. **Label importance and protect spare capacity.** Every workload gets a `perf-tier` label:
   - **Peak-critical stateful** (holds data): sized to forecast peak times 1.3 (illustrative), using the measure that limits it (log rate, IOPS, memory, connections). Rightsizing is allowed only outside the season, and only with a peak load test as evidence.
   - **Peak-critical stateless** (holds no data): may be rightsized, if autoscaling is proven to reach peak size in time. Keep enough minimum copies for the first minutes of a rush.
   - **Everything else:** automatic rightsizing, as today.
3. **Size for the seasons.** Size against last year's peak plus growth, not the recent past. Even better, *schedule* capacity: make databases bigger before the season and smaller after it. This keeps most of the 18% saving without risk at peak.
4. **Two approvals.** A change to a peak-critical tier needs a FinOps approver and an SRE approver, recorded with the change. The meeting is a monthly cost and capacity review, led together by the FinOps lead and the head of SRE. Disagreements go to a person acting for the CFO and to the CTO.
5. **One scorecard that shows the balance.** For each value stream (the chain of work that serves customers), every quarter:
   - **Unit cost per order:** the cloud cost of the order path divided by the number of orders.
   - **Peak SLO attainment:** checkout p99 within target during the 50 busiest trading hours.
   - **Incidents caused by capacity:** the target at peak is zero.
   - **Peak headroom used:** how much of the protected spare capacity was really used at peak. Aim for roughly 60–85% (illustrative). Lower means too much was bought. Higher means the next peak will cause problems.

   The balance is right when unit cost falls or stays the same, peak SLO results stay on target, and capacity incidents stay at zero.
6. **Treat spare capacity as insurance, with a price.** Compare its yearly cost with the expected cost of peak incidents. That is minutes of incidents, times revenue per minute at peak, times how likely they are. Last season's incidents are the measured cost of the 18% saving on these tiers.
7. **Roll out.** Label and freeze in month 1. Restore and test in months 2–3. Use the scorecard from the next quarter. Also apply the method to the long-term purchase plan (reservations and savings plans), so purchases match the scheduled capacity.

**3. Key trade-offs**

| Choice | Saves | Risks |
|---|---|---|
| Blanket rightsizing | Most money | Peak incidents on data-holding tiers |
| Protected static headroom | Nothing on those tiers | You pay for idle capacity most of the year |
| Scheduled seasonal scaling | Most of the saving | Forecast errors, and scaling up may fail close to peak |
| Joint sign-off | Stops the problem happening again | Changes are slower if the meeting becomes a queue |

**Where this stops working:** for sudden demand that cannot be forecast, such as a viral promotion or a competitor's outage, a seasonal schedule does not help. Then the answer is in the design: read replicas, write queues and load shedding, so that data tiers can take surprises. Rules about spare capacity are not enough alone.

**Edge cases and exceptions:**

- **Databases that scale automatically.** A database that scales between a minimum and a maximum, such as Azure SQL Database serverless, still needs its maximum set for peak. A low minimum or auto-pause can make the first minute of a rush slow (check the current docs). Protect the maximum, and rightsize only the minimum.
- **Peaks that are not seasonal.** Payday, a TV advert or a month-end promotion can stress a tier outside the season. Link protection to the business calendar.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why unit cost per order rose 4% this quarter after the headroom was restored. How do you answer?
>
> **Quick answer:** Show the rise next to the result: the peak SLO was met, and capacity incidents fell from last year's number to zero. Then compare it with the measured revenue lost in last season's incidents. If the insurance costs less than the losses it prevents, the 4% is the price of a reliable peak. The scheduled scaling plan shows how much of it you can win back outside the season.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Q162. Running slot booking hot breaks its p99](#perf-m04/h-q162-running-slot-booking-hot-breaks-its-p99) · [Q161. Peak compute that regions could not supply](#perf-m04/h-q161-peak-compute-that-regions-could-not-supply)

> **Mini-challenge:** A payments institution signs every outgoing ISO 20022 message in Azure Managed HSM. A summer cost review sees signing average 1,100 a second and proposes cutting from four instances to two. Month-end is forecast at 4,000 messages a second, and the signer runs 32 sessions with a 10 ms signing round trip. FinOps says two instances are plenty. As the Enterprise Architect, where is the review wrong, and what governance stops it happening again?

<details><summary>Answer</summary>

**The capacity is wrong.**

- Learn's scaling guide gives about 900 RSA-2048 signatures a second per partition, and suggests planning on two of an instance's three partitions: about 1,800 per instance.
- Two instances give 3,600 a second, but 4,000 are needed.
- So the queue grows by 400 a second, which is 1.44 million messages an hour.
- At a 70% use target you need about 5,700 a second, which is four instances.

**The signing service is also limited.** By Little's law, 32 sessions ÷ 0.010 s = 3,200 a second, whatever the HSM can do. So raise it to about 80 requests at once.

**The real mistake is the time window.** A summer average never saw month-end.

**Governance:**

- Label the HSM as a peak-critical tier with protected spare capacity.
- Require approval from both FinOps and SRE for any change to it.
- Test month-end at 1.5 times the forecast before anything is made smaller.

See [Q201](#perf-m04/h-q201-hsm-signing-caps-month-end-payment-throughput) and [Q208](#perf-m04/h-q208-rightsizing-savings-that-tripled-peak-incidents).

</details>

## Check your understanding

1. **A designer drop brings 60 times normal traffic, yet the web tier idles at 30% CPU. What saturates first on Azure SQL, and how do you prove it?**

<details><summary>Answer</summary>

The transaction log fills up first. Azure SQL limits how fast each database can write its log. Learn's tables give General Purpose 50 MiB/s and Business Critical standard-series 96 MiB/s from 8 vCores upwards.

So above that size, more vCores buy more CPU, not more log speed. Carts, sessions, reservations and orders all become log bytes on one primary database.

To prove it: `avg_log_write_percent` stays near 100 in `sys.dm_db_resource_stats` while CPU is moderate, and `LOG_RATE_GOVERNOR` waits are the largest in the wait statistics. See [Q157](#perf-m04/h-q157-designer-drop-exhausts-sql-log-throughput-first).

</details>

2. **A Standard-tier event hub has 32 partitions at about 1,000 events a second each. Last New Year's Eve peaked at 40,000 uploads a second, and traffic has grown 9% a month for 12 months. What is this year's peak, and how many Standard hubs would bridge it?**

<details><summary>Answer</summary>

1.09^12 ≈ 2.81, so this year's peak is about 112,000 a second. Each hub is limited by its partitions to 32 × 1,000 = 32,000 a second (a namespace's 40 TUs would allow 40,000). So you need 112,000 ÷ 32,000 = 3.5, rounded up to four hubs in separate namespaces.

That gives 128,000 a second and 128 consumers. This is only about 14% spare, so also send only metadata and a reference to the stored file, never the image bytes. Standard cannot change the number of partitions after creation. See [Q163](#perf-m04/h-q163-forecasting-uploads-past-a-fixed-partition-count).

</details>

3. **A load test aimed at 2 million WebSocket connections flattens at 600,000, while the service under test is barely busy. What saturates first?**

<details><summary>Answer</summary>

The load generator fills up first. Linux's default local port range, 32768 to 60999, gives about 28,200 ports for each source IP to one destination IP and port. So 21 engines with one IP each stop near 600,000 connections.

Engine CPU at 95% confirms it. Use half the connections per engine and twice the engines. If the flat line moves, the generator was the limit.

Mark any run with an engine above 75% CPU as invalid, not failed. See [Q171](#perf-m04/h-q171-load-generators-saturate-before-the-service).

</details>

4. **For an instant-payment rail with a 10-second limit, would you rely on a cold secondary that autoscales, or hold warm capacity? Why?**

<details><summary>Answer</summary>

Keep warm capacity ready. A cold standby that scales automatically takes 20 to 30 minutes to get back to the SLO. But the scheme gives the payer's PSP, the payee's PSP and the clearing system only 9 seconds in total.

Placeholder pods at PriorityClass -10 plus zonal on-demand capacity reservations get there in about 2 to 5 minutes. You pay pay-as-you-go prices for the reservations whether you use them or not. Active-active, sized for 100%, is ready in seconds, at about double the compute.

Measure time to SLO, not time to move traffic. See [Q175](#perf-m04/h-q175-cold-secondary-region-breaks-the-instant-payment-deadline).

</details>

5. **What happens to European post latency if a single-write Cosmos DB account fails its write region over to North America?**

<details><summary>Answer</summary>

Every write goes to the single write region, whatever the SDK's preferred region list says. So each European post crosses the Atlantic and back. In the drill, p99 rose from 15 ms to 180 ms.

The read region with the next failover priority became the write region, because nobody ranked the regions by where the writers are. In a real outage, service-managed failover can take an hour or more. Give a second European region failover priority 1, or move posts to multi-region writes. See [Q177](#perf-m04/h-q177-write-region-failover-moves-european-writes-abroad).

</details>

6. **What happens if payments slow to 30 seconds for three hours without failing, under an SLO of 99.95% within 2 seconds at 100 payments a second?**

<details><summary>Answer</summary>

The error budget is used up very fast. Thirty days at 100 a second is about 259 million payments, so the 0.05% budget allows about 130,000 slow ones. Three hours at 100 a second is 1.08 million slow payments.

That is about eight months of budget in one afternoon, a burn rate of 2,000 times. But if the impact tolerance counts only failed payments, its timer never starts. The fix is to define a disrupted minute using latency too, for example over 10 seconds. See [Q186](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances).

</details>

7. **Pricing calls inventory over one gRPC connection per pod, and calls queue in the client at 20,000 RPS. Would you raise the server's stream limit, or balance calls on the client? Why?**

<details><summary>Answer</summary>

Balance the calls on the client. One connection can carry at most streams ÷ latency. A ClusterIP Service ties each connection to one pod, so a few inventory pods are very busy while the average looks idle.

Raising `MaxStreamsPerConnection` hides the uneven load. It also causes competition when writing and TCP head-of-line blocking, and Learn advises against it. Use a headless Service, a `dns:///` address with the `round_robin` policy and a regular DNS refresh.

Then calls spread evenly with no proxy step. See [Q196](#perf-m04/h-q196-single-grpc-connection-queues-pricing-calls).

</details>

8. **Uploads arrive at 15,000 a minute, and median time to publish is 9 minutes. Roughly how many uploads are in the pipeline? A full scan takes 8 GPU-seconds (illustrative) and you target 70% utilisation. How many GPU slots do you need?**

<details><summary>Answer</summary>

15,000 a minute is 250 a second. By Little's law, 250 × 540 seconds is about 135,000 uploads in the pipeline, compared with about 5,000 at the old 20 seconds. Scanning needs 250 × 8 = 2,000 GPU-seconds of work every second, which is 2,000 busy slots.

At a 70% target, provide 2,000 ÷ 0.7, about 2,900. Checking in tiers lowers this cost for most uploads, because only the uncertain share needs the deep model. See [Q207](#perf-m04/h-q207-mandatory-content-scanning-backs-up-publishing).

</details>

> **Module 4 is complete.** The answers continue in [Module 5 answers](#perf-m05).

## Summary

- Model each layer separately and find the shared limits that nobody owns.
- Test with realistic traffic, uneven keys and the whole path, not with fakes alone.
- Plan spare capacity for a lost zone or region, and prove it in drills.
- Define speed the same way everywhere, and give each shared budget an owner.
- Trace slow requests end to end before you choose a fix.

## Next steps

- [Module 5 · Runtime, data access and platform](#perf-m05)
- [Module 3 · Cloud and infrastructure optimisation](#perf-m03)

## Sources

- [Azure SQL Database single database vCore resource limits (log rate, write IO latency)](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-vcore-single-databases)
- [Azure Database for PostgreSQL flexible server limits (max_connections, PgBouncer guidance)](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-limits)
- [Event Hubs quotas and limits](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- [Event Hubs features: partitions, per-partition throughput, consumer parallelism](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features)
- [On-demand capacity reservation overview](https://learn.microsoft.com/en-us/azure/virtual-machines/capacity-reservation-overview)
- [Use capacity reservation groups with AKS node pools](https://learn.microsoft.com/azure/aks/use-capacity-reservation-groups)
- [Azure Load Testing overview (JMeter, Locust, VNet injection, fail criteria)](https://learn.microsoft.com/en-us/azure/app-testing/load-testing/overview-what-is-azure-load-testing)
- [Azure Load Testing service limits](https://learn.microsoft.com/en-us/azure/app-testing/load-testing/resource-limits-quotas-capacity)
- [Apache JMeter component reference: Open Model Thread Group](https://jmeter.apache.org/usermanual/component_reference.html#Open_Model_Thread_Group)
- [Istio traffic mirroring task](https://istio.io/latest/docs/tasks/traffic-management/mirroring/)
- [Cluster Autoscaler FAQ: overprovisioning and scale-up latency](https://github.com/kubernetes/autoscaler/blob/master/cluster-autoscaler/FAQ.md)
- [DORA Article 25: testing of ICT tools and systems](https://www.springlex.eu/en/packages/dora/dora-regulation/article-25/)
- [PRA SS1/21 scenario testing chapter](https://prarulebook.co.uk/guidance/supervisory-statements/ss01-21---operational-resilience-impact-tolerances-for-important-business-services/6-scenario-testing/31-03-2022?p=1)
- [FCA operational resilience: insights and observations](https://www.fca.org.uk/firms/operational-resilience/insights-observations)
- [Azure Load Testing: define fail criteria (client and server metrics, auto-stop)](https://learn.microsoft.com/en-us/azure/load-testing/how-to-define-test-criteria)
- [Azure Load Testing: compare test runs, trends and baselines](https://learn.microsoft.com/en-us/azure/load-testing/how-to-compare-multiple-test-runs)
- [Azure Load Testing: configure high-scale load and engine health](https://learn.microsoft.com/en-us/azure/load-testing/how-to-high-scale-load)
- [Azure Load Testing: service limits](https://learn.microsoft.com/en-us/azure/load-testing/resource-limits-quotas-capacity)
- [Azure Load Testing: generate load from multiple regions](https://learn.microsoft.com/azure/load-testing/how-to-generate-load-from-multiple-regions)
- [Apache JMeter glossary: elapsed time, latency, connect time](https://jmeter.apache.org/usermanual/glossary.html)
- [Linux kernel ip-sysctl: ip_local_port_range defaults](https://www.kernel.org/doc/html/latest/networking/ip-sysctl.html)
- [Chaos Studio Workspaces overview](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspaces-overview)
- [Chaos Studio Workspaces vs Experiments (classic)](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspaces-vs-experiments)
- [Chaos Studio Workspaces: supported resources and Actions](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspaces-supported-resources)
- [Chaos Studio: test AKS resilience with Workspaces](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-aks-guidance)
- [Chaos Studio fault library, Experiments (classic)](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-fault-library)
- [AKS cluster autoscaler overview and best practices](https://learn.microsoft.com/en-us/azure/aks/cluster-autoscaler-overview)
- [Reliability in Azure Cosmos DB (failover, PPAF, multi-region writes, RPO)](https://learn.microsoft.com/en-us/azure/reliability/reliability-cosmos-db)
- [Cosmos DB per-partition automatic failover GA (June 2026)](https://devblogs.microsoft.com/cosmosdb/announcing-the-general-availability-of-per-partition-automatic-failover-for-azure-cosmos-db-nosql/)
- [Cosmos DB: best practices for scaling provisioned throughput](https://learn.microsoft.com/en-us/azure/cosmos-db/scaling-provisioned-throughput-best-practices)
- [DORA Article 11: response and recovery (testing incl. switchovers)](https://www.springlex.eu/en/packages/dora/dora-regulation/article-11/)
- [DORA Article 24: general requirements for resilience testing](https://www.springlex.eu/en/packages/dora/dora-regulation/article-24/)
- [DORA Article 26: threat-led penetration testing](https://www.springlex.eu/en/packages/dora/dora-regulation/article-26/)
- [EPC: SEPA Instant Credit Transfer scheme](https://www.europeanpaymentscouncil.eu/what-we-do/sepa-instant-credit-transfer)
- [ECB: instant payments](https://www.ecb.europa.eu/paym/retail/instant_payments/html/index.en.html)
- [Azure availability zones overview: inter-zone latency and data transfer](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview)
- [Kubernetes Service: traffic distribution control](https://kubernetes.io/docs/concepts/services-networking/service/)
- [OpenTelemetry Collector tail sampling processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md)
- [OpenTelemetry metrics data model: exemplars](https://opentelemetry.io/docs/specs/otel/metrics/data-model/)
- [OpenTelemetry semantic conventions: HTTP metrics](https://opentelemetry.io/docs/specs/semconv/http/http-metrics/)
- [FCA PS21/3 Building operational resilience](https://www.fca.org.uk/publications/policy-statements/ps21-3-building-operational-resilience)
- [FCA Handbook glossary: impact tolerance](https://handbook.fca.org.uk/handbook/glossary/G3506i.html)
- [FCA Handbook SYSC 15A.2 operational resilience requirements](https://handbook.fca.org.uk/handbook/SYSC/15A/2.html)
- [DORA Article 30: key contractual provisions](https://www.springlex.eu/en/packages/dora/dora-regulation/article-30/)
- [Azure Monitor dynamic thresholds](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-dynamic-thresholds)
- [Kusto series_decompose_anomalies()](https://learn.microsoft.com/en-us/kusto/query/series-decompose-anomalies-function)
- [Application Insights release annotations](https://learn.microsoft.com/en-us/azure/azure-monitor/app/failures-performance-transactions)
- [Azure Front Door monitoring data reference](https://learn.microsoft.com/en-us/azure/frontdoor/monitor-front-door-reference)
- [The Tail at Scale, summary of the CACM paper](https://blog.acolyer.org/2015/01/15/the-tail-at-scale/)
- [cAdvisor Prometheus metrics](https://github.com/google/cadvisor/blob/master/docs/storage/prometheus.md)
- [Azure Monitor managed Prometheus default scrape metrics](https://learn.microsoft.com/en-us/azure/azure-monitor/containers/prometheus-metrics-scrape-default)
- [Environment.ProcessorCount and container CPU limits](https://learn.microsoft.com/en-us/dotnet/api/system.environment.processorcount)
- [HdrHistogram](https://github.com/HdrHistogram/HdrHistogram)
- [Linux kernel NO_HZ: reducing scheduling-clock ticks](https://docs.kernel.org/timers/no_hz.html)
- [Android app startup time (TTID and TTFD)](https://developer.android.com/topic/performance/vitals/launch-time)
- [Android Baseline Profiles overview](https://developer.android.com/topic/performance/baselineprofiles/overview)
- [Web Vitals thresholds](https://web.dev/articles/vitals)
- [Performance best practices with gRPC (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/grpc/performance)
- [gRPC client-side load balancing (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/grpc/loadbalancing)
- [System.Net metrics in .NET (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-system-net)
- [Networking tracing in .NET: experimental connection tracing (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/telemetry/tracing)
- [Name resolution for VMs: Azure-provided DNS throttling and client-side caching (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-name-resolution-for-vms-and-role-instances)
- [DNS for Services and Pods: ndots:5 (Kubernetes docs)](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/)
- [Prometheus configuration: default scrape_interval (Prometheus docs)](https://prometheus.io/docs/prometheus/latest/configuration/configuration/)
- [Customize AKS node configuration: cpuManagerPolicy (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/aks/custom-node-configuration)
- [Integrate API Management with Application Insights: logging overhead and sampling (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-app-insights)
- [CICS and OpenTelemetry (IBM docs)](https://www.ibm.com/docs/en/SSJL4D_6.x/fundamentals/otel/otelintro.html)
- [What is Azure Multicloud Interconnect? (Microsoft Learn)](https://learn.microsoft.com/azure/multicloud-interconnect/overview)
- [Managed HSM overview: FIPS 140-3 Level 3 (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/overview)
- [Managed HSM scaling guidance: sign operations per second (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/scaling-guidance)
- [Managed HSM service limits (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/service-limits)
- [Azure Cloud HSM overview (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/cloud-hsm/overview)
- [Commission Delegated Regulation (EU) 2017/574, RTS 25 clock synchronisation (legislation.gov.uk copy)](https://www.legislation.gov.uk/eur/2017/574)
- [Commission Delegated Regulation (EU) 2025/1155 (EUR-Lex)](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32025R1155)
- [MiFIR Article 25: obligation to maintain records (ESMA interactive single rulebook)](https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mifir/article-25-obligation-maintain-records)
- [Important updates for merchants validating to SAQ A (PCI SSC blog)](https://blog.pcisecuritystandards.org/important-updates-announced-for-merchants-validating-to-self-assessment-questionnaire-a)
- [Istio-based service mesh add-on for AKS: limitations (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/aks/istio-about)
- [Azure Kubernetes Application Network overview, preview (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/application-network/overview)
- [Azure Advisor VM and VMSS right-sizing recommendations (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/advisor/advisor-cost-recommendations)
- [Azure Well-Architected: performance testing](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/performance-test)
