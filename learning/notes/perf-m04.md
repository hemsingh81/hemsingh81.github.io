---
title: Module 4 answers · Observability, resilience and performance governance (Q157–Q208)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 4 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering capacity modelling, load testing at enterprise scale, chaos engineering and failover performance, enterprise baselines and SLOs, systemic tail-latency diagnosis, and performance governance under regulation, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 4 of the performance engineering interview bank. The scenarios cover capacity modelling, load testing at enterprise scale, chaos engineering and failover performance, enterprise baselines and SLOs, systemic tail-latency diagnosis, and performance governance under regulation, drawn from banking, e-commerce and social networks.

**All 52 answers are here: Q157–Q208.** 26 are pitched at Solution Architect level and 26 at Enterprise Architect level; each answer says which. The previous module is [Module 3 answers](#perf-m03). The titles are also listed in the [master index](#perf-index/h-module-4-observability-resilience-and-performance-governance-q157-q208).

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

## Capacity modelling and peak planning (Q157–Q165)

### Q157. Designer drop exhausts SQL log throughput first

> **Scenario.** A fashion marketplace plans a 20-minute designer drop expected to bring 60 times normal traffic: 2.4 million visitors in the first five minutes, against a normal checkout peak of 300 orders a second. Last year's plan scaled every tier by the same multiple, yet Azure SQL ran out of log write throughput while the web tier idled at 30% CPU. How do you build a per-tier capacity model from the shopping funnel, and which resource do you size first?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** for 20 minutes the shop expects a huge crowd, but one part can't stretch: the database's ability to write down every change. Last year the team grew everything by the same amount, paid for idle servers, and still choked there, on the most profitable minutes of the year.

**The everyday analogy:** a restaurant kitchen at Friday rush has twenty waiters and one tandoor. Hire sixty times the waiters and you seat more diners, but naan still leaves one oven at one rate. The smart manager counts who orders naan and seats people at the oven's pace. Where the analogy breaks: a kitchen can buy a second oven by tomorrow; the log ceiling is fixed per database, so "a second oven" means a second database.

#### Architectural answer

**1. Root cause / core challenge**

A uniform multiple assumes every tier's demand grows with visitors. It doesn't: each funnel stage has its own conversion rate and cost per action, and each tier has a different kind of ceiling.

- **Elastic ceilings.** The web tier scales out in minutes, and most product views are served from cache. It was oversized.
- **Fixed ceilings.** Azure SQL governs log generation per database. Learn's resource-limit tables give General Purpose a maximum of **50 MiB/s**, Business Critical standard-series **96 MiB/s from 8 vCores upwards**, and Hyperscale **100 MiB/s** (standard-series) or **150 MiB/s** (premium-series). Past those sizes, adding vCores adds CPU, not log rate. So last year's "scale SQL by N" bought CPU nobody needed.

The drop is a write problem: carts, sessions, reservations, orders and outbox rows all become log bytes on one primary.

**How to prove it:**

- `sys.dm_db_resource_stats`: `avg_log_write_percent` pinned near 100 while `avg_cpu_percent` is moderate.
- `LOG_RATE_GOVERNOR` waits dominate `sys.dm_os_wait_stats`, while web-tier CPU sits at 30%.

**Worked example:** at the normal 300 orders a second and 20 KB of log per order (illustrative, from the table below), orders write 6 MB/s. The uniform 60 times says 360 MB/s, beyond every tier. The funnel says orders grow only 5 times, to 30 MB/s. The real danger is the 46 MB/s of session and cart writes the uniform model never priced, which happen to be the part you can move.

**2. Production architectural fix**

1. **Build the funnel model.** For each stage, multiply arrivals by conversion, then by a cost vector per action (CPU milliseconds, log bytes, cache operations, payment calls). Illustrative first five minutes:

| Stage | Rate | Log per action | Log MB/s |
|---|---|---|---|
| Arrivals | 2.4M ÷ 300 s = 8,000/s | session write 4 KB | 32 |
| Add to cart (30%) | 2,400/s | 6 KB | 14 |
| Reserve stock (10%) | 800/s | 4 KB plus retries | 4 |
| Orders (stock-limited) | 1,500/s | 20 KB | 30 |

   That is about 80 MB/s before retries, against a 96 MiB/s ceiling. Visitors grow 60 times, but orders only 5 times, because stock caps them. A uniform multiple gets both wrong.
2. **Measure log bytes per action; don't guess.** In the performance environment, drive one action type at a known rate. Divide the delta in `num_of_bytes_written` on the log file by the number of actions:

```sql
-- shape only - check the current docs
SELECT num_of_bytes_written, sample_ms
FROM sys.dm_io_virtual_file_stats(DB_ID(), 2);
-- run before and after a fixed-rate test of one action
-- log bytes per action = delta bytes / actions completed
```

3. **Size the fixed, shared, slow-to-change resource first.** Rank tiers by three questions: is the ceiling hard, how long does it take to raise, and how many journeys share it? The SQL log scores worst on all three, followed by inventory hot rows and the payment provider's rate limit. The web tier comes last.
4. **Take non-order writes off the log.** Move sessions and carts to Azure Cache for Redis. That removes about 46 of the 80 MB/s in the example. Pre-allocate drop stock as reservation tokens, with SQL as the record of truth only at order commit.
5. **Admit at the rate the log can absorb.** Put a virtual waiting room in front of checkout. Admission rate = 70% of the log ceiling ÷ log bytes per admitted shopper. Shoppers queue at the edge, where waiting is cheap, not in SQL, where it blocks everyone.
6. **Raise the ceiling only where needed.** Put the drop's orders in a dedicated database, which doubles the log budget. Or move to Hyperscale premium-series for 150 MiB/s (check regional availability). Scale days ahead: a service-objective change ends with a brief reconnect.
7. **Prove it.** Run an open-arrival load test shaped like the funnel. The gate is `avg_log_write_percent` at or below 70% at the forecast peak, plus the checkout p99 SLO.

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
| Redis for carts and sessions | Frees most of the log | A cart can be lost on cache failure; needs replication and TTLs |
| Waiting room | Turns overload into a fair queue | Visible wait; needs anti-bot controls |
| Separate drop database | Doubles the log budget | Cross-database reporting and reconciliation |
| Hyperscale premium-series | 150 MiB/s | Only 1.56 times 96; still one writer |

**Where this stops working:** if log bytes after every reduction still exceed one primary's ceiling at the admitted rate, shard orders by key across databases; a waiting room moves the queue but adds no capacity.

**Edge cases and exceptions:**

- **A late index.** Every nonclustered index adds log on each insert. Freeze the schema before the drop, then re-measure bytes per action.
- **Rolled-back work still logs.** An order transaction that times out and retries writes log twice, plus the rollback. An idempotency key lets the retry find the existing row.
- **Cache failover fallback.** If sessions fall back to SQL when Redis fails over, 32 MB/s lands on the log mid-drop. Remove that fallback; degrade to anonymous browsing.

#### Follow-up question and quick answer

> **Follow-up:** The business says a waiting room loses sales. Why not just buy the biggest SQL tier?
>
> **Quick answer:** The biggest tier raises the log ceiling by about half, not 60 times, so the queue forms anyway, inside the database, where it blocks every shopper. A waiting room that admits at the measured rate sells the same stock faster, with fewer failed payments.

> 🔗 **Go deeper:** [Q561. Log rate ceiling throttles a call-record loader](#sa-m12/h-q561-log-rate-ceiling-throttles-a-call-record-loader) · [Admission and inventory](#sd-case-flash-sale/h-admission-and-inventory)

### Q158. Lock waits exhaust authorisation connection pools

> **Scenario.** A card issuer's authorisation service runs 9,000 TPS, and each transaction holds a PostgreSQL connection for about 40 ms. On Black Friday, lock waits on a few large-merchant rows pushed hold time to 400 ms at 11,000 TPS, and the 120 pods, each with a 30-connection pool, ran out of connections. Use Little's Law to show why, then size concurrency, pools and the server's connection limit for a 15,000 TPS peak. What do you change besides the pool size?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each payment needs a turn at one shared record per large shop. On Black Friday those turns took ten times longer, payments piled up holding database connections, and cardholders saw declines while the servers themselves sat mostly idle.

**The everyday analogy:** in a wholesale market, every sale to one big caterer goes in that caterer's single account book, and only one clerk can hold it. More clerks just crowd the desk. Split the account across sixteen books, totalled at day's end, and sixteen clerks write at once. Where the analogy breaks: the market totals its books tonight, but a credit-limit check needs the total now, which is why slotted counters can briefly overshoot.

#### Architectural answer

**1. Root cause / core challenge**

Little's Law: connections in use = throughput × hold time.

- **Normal:** 9,000 × 0.040 s = **360** busy connections, against 120 × 30 = **3,600** in the pools. That is 10% use.
- **Black Friday:** 11,000 × 0.400 s = **4,400** needed, against 3,600. The pools were exhausted by 800 connections, and requests then waited for a connection on top of waiting for the lock.

Throughput rose 22%; hold time rose 10 times. Lock contention multiplied the concurrency demand, and more connections would have made it worse: each extra backend queuing on the same row adds memory and lock-manager work, and the row still admits one writer at a time.

The hot rows are the real limit. If each update holds the merchant row lock for 2 ms (illustrative), one row admits at most 500 updates a second. A large merchant at 600 authorisations a second queues without end, whatever the pool size.

**How to prove it:**

- `pg_stat_activity`: many sessions with `wait_event_type = 'Lock'` on the same relation.
- `pg_locks` joined to `pg_stat_activity` shows the blocking chain ending at a few merchant keys.
- Per-merchant TPS from the authorisation log, compared with 1 ÷ lock hold time.

**2. Production architectural fix**

1. **Fail fast now.** Set `lock_timeout` (for example 50 ms) and a pool acquire timeout just below the scheme's response window. A timed-out authorisation then gets a fast answer from the issuer's fallback rules instead of holding a connection.
2. **Remove the hot row.** This is the change besides pool size.
   - Stop updating a merchant aggregate (exposure, velocity counter) inside the authorisation transaction.
   - Split each hot merchant's counter into N slots (for example 16), and pick a slot by hash of the authorisation ID. The limit becomes N × 500 updates a second.
   - Or write append-only authorisation rows and aggregate them asynchronously, if the risk rule tolerates a second of staleness.
   - Keep network calls (fraud, HSM) outside the transaction, so locks are held only for the SQL.
3. **Size for 15,000 TPS, client side and server side separately.**
   - **Client pools.** With hot rows removed, hold time returns to about 40 ms: 15,000 × 0.040 = 600 connections. Budget for an 80 ms p99, so **1,200**. Over 120 pods that is 10 each; a pool of 15 covers uneven load.
   - **Server backends.** The 40 ms includes application work between statements. Learn advises against raising `max_connections` and recommends the built-in PgBouncer in transaction mode, starting at 2 to 5 times vCores. A backend is then held only from `BEGIN` to `COMMIT`. If that takes 8 ms (illustrative), 15,000 × 0.008 = **120** backends, close to the bottom of Learn's starting range on a 64-vCore server (2 to 5 times vCores is 128 to 320; check the vCores you actually run). If it still takes 40 ms, you need 600 backends, which tells you to shorten the transaction, not to raise the limit.
   - **Server limit.** The default `max_connections` for 16 vCores and above is 5,000 (4,985 user connections). Keep it, and reserve slots for admin, replication and migrations.
4. **Bound concurrency at the pod.** A semaphore at pool size × 1.2 rejects early instead of queueing without limit.
5. **Guardrails.**
   - Alert when the pool wait p99 exceeds 5 ms, or when Little's Law busy connections exceed 60% of the pool.
   - Load-test with the real merchant skew (see [Q167](#perf-m04/h-q167-uniform-test-data-misses-merchant-hot-rows)).

```sql
-- Who is waiting on whom, grouped by blocking query
SELECT blocking.query AS blocker, count(*) AS waiters
FROM pg_stat_activity w
JOIN LATERAL unnest(pg_blocking_pids(w.pid)) b(pid) ON true
JOIN pg_stat_activity blocking ON blocking.pid = b.pid
GROUP BY blocking.query ORDER BY waiters DESC LIMIT 10;
```

**3. Key trade-offs**

- **Slotted counters** remove the serial point, but the exposure check now reads N rows and sums them. A limit check can briefly overshoot by up to N in-flight updates.
- **Asynchronous aggregates** are fastest, but a velocity rule then runs on data up to a second old. Risk must accept that in writing.
- **`lock_timeout`** turns waits into fallback decisions: some approval accuracy lost, every other merchant protected.
- **Bigger pools** cost nothing to configure and fix nothing.

**Where this stops working:** if one merchant's authorisations must check a single exact limit with no overshoot, slots don't help; that merchant needs a dedicated, serialised path, such as an in-memory actor per merchant, sized to its own peak.

**Edge cases and exceptions:**

- **`lock_timeout` is per lock, not per transaction.** PostgreSQL applies it to each lock acquisition, so three locks can wait 150 ms at a 50 ms setting. Add `statement_timeout` and a deadline in code.
- **Transaction pooling breaks session state.** `SET` outside a transaction, session advisory locks and `LISTEN` don't survive PgBouncer's transaction mode. Audit for them, and check prepared-statement settings in the current PgBouncer docs.
- **Deploy surge.** A rolling deploy with 25% surge (illustrative) briefly runs 150 pods: 2,250 client connections at a pool of 15. Budget for it, or deploy outside the peak.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise each pod's pool to 50 and `max_connections` to match?
>
> **Quick answer:** At 400 ms hold, 15,000 TPS needs 6,000 connections, more than the server's 5,000 default, and every one queues on the same rows. More backends mean more memory and context switching while throughput stays capped by the lock. Fix the hold time, and 1,200 connections are enough.

> 🔗 **Go deeper:** [Q617. Sizing client pools, PgBouncer and connection limit](#sa-m13/h-q617-sizing-client-pools-pgbouncer-and-connection-limit) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q159. Award show needs connections not requests modelled

> **Scenario.** A short-video social app will live-stream an award show expected to draw 12 million concurrent viewers, against a usual 1.5 million, with comment and reaction bursts of 900,000 messages a second during the winner reveal. Its WebSocket gateway on AKS was sized on requests per second, not on open connections, memory per connection and fan-out bytes. How do you model connection, memory and egress capacity for the night, and how much headroom do you hold?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** on award night eight times the usual audience will sit in the app at once, each holding an open line, and the reveal makes everyone react in the same second. The plan counted requests, not open lines or bytes out, so the gateway could freeze for millions at the moment the brand most wants them watching.

**The everyday analogy:** a telephone exchange on New Year's Eve fills up on lines, not words: a silent caller still ties up a line. And if every greeting had to be read down every line, the operators would drown, so they read one short bulletin to all. Where the analogy breaks: a silent phone line costs almost nothing, but an idle WebSocket holds memory and TLS state, and dropped apps all redial in the same second.

#### Architectural answer

**1. Root cause / core challenge**

A WebSocket gateway is limited by state and bytes, not requests. An idle connection costs nothing in RPS but holds memory, a file descriptor, TLS state and a slot in the load balancer. Three numbers drive the model:

- **Connections:** 12 million concurrent, 8 times normal.
- **Memory:** kernel socket buffers, TLS session and application buffers per connection.
- **Fan-out bytes:** messages delivered × viewers × bytes, not messages received.

The trap is fan-out. If every one of 900,000 messages a second reached every viewer, delivery would be 10.8 trillion messages a second. No system does that, so the product must decide what each viewer sees. That decision is the capacity plan.

There is also a fourth number: the **reconnect rate**. Losing one gateway pod, or a rolling deploy, sends every client on it to reconnect at once, and TLS handshakes cost far more CPU than steady messages.

**How to prove it:** from last year's peak, plot per-pod connections, memory and egress bytes against CPU. If memory and egress rise faster than CPU, the RPS model was the wrong one.

**2. Production architectural fix**

1. **Measure the per-connection cost.** Soak one pod with idle and busy synthetic connections. Record resident memory per connection and CPU per TLS handshake. Use illustrative figures here: 40 KB per connection, and 100,000 connections per pod at 4 GB.
2. **Model the night (illustrative):**

| Dimension | Calculation | Result |
|---|---|---|
| Pods for connections | 12M ÷ 100,000 | 120 pods |
| Memory | 12M × 40 KB | 480 GB across the fleet |
| Delivered messages | 12M × 15 updates/s | 180M messages/s |
| Egress | 180M × 120 bytes | about 21.6 GB/s, about 173 Gbps |
| Reconnect storm | 100,000 clients per lost pod, over 30 s | about 3,300 extra handshakes/s |

3. **Shape fan-out on the server.** Aggregate reactions into counts every 500 ms per stream; that turns hundreds of thousands of reaction messages into two updates a second per viewer. Sample comments: each viewer receives at most about 10 a second, preferring friends and verified accounts. Batch several updates into one frame. Ingest the 900,000 messages a second into a partitioned stream, and only aggregates and samples go to the gateways.
4. **Size egress per node, not per cluster.** Divide 173 Gbps by each VM size's expected network bandwidth (check the current VM size tables) and take the larger of the node counts from memory and from network. Egress to the internet is billed, so the sampling decision is also a cost decision.
5. **Tame reconnects.** Clients reconnect with jittered exponential back-off. Long-lived connections are drained gradually before a deploy. Freeze deploys for the night. Do TLS termination where handshake CPU is measured and sized.
6. **Hold headroom against the right failure:**
   - Spread across three zones. Losing one zone moves a third of connections, so the survivors need 1.5 times their load. Plan at 60% of measured per-pod connection capacity.
   - Add 20% for forecast error on top of the 12 million, because award-night audiences are hard to predict.
   - Pre-scale nodes and pods an hour before; don't rely on the autoscaler for state that takes minutes to rebuild.
7. **Prove it.** Run a test from distributed generators that holds 14 million connections for an hour, then kills a zone's pods. Gates: reconnect completion time, p99 delivery latency, and per-node egress below 70%.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Aggregation and sampling | Cuts egress by orders of magnitude | Viewers don't see every comment |
| 60% connection target | Survives a zone loss | About 1.7 times the pods of running full |
| Managed service such as Azure Web PubSub | No gateway to operate | Unit limits and cost to check for 12 million connections |
| Per-message compression | Fewer bytes | Memory and CPU per connection; test before enabling |

**Where this stops working:** if the product insists on delivering every message to every viewer, no amount of headroom fits. The bound then moves to the client and the network, and you need a broadcast protocol, such as segment-based delivery through the CDN, rather than per-connection pushes.

**Edge cases and exceptions:**

- **Half-open connections.** A phone switching from Wi-Fi to mobile data often vanishes without closing its socket, so pods hold memory for viewers who left. Use an application ping with a short idle timeout, and count viewers by recent heartbeat.
- **Slow readers.** A viewer on a weak signal can't drain updates, and that connection's send buffer grows, so 40 KB is a floor, not a constant. Cap each buffer, and coalesce or drop updates for slow clients.
- **The reveal is also an app-open storm.** People who hear the news elsewhere open the app at once, each needing a sign-in token. Warm the identity path before the show.

#### Follow-up question and quick answer

> **Follow-up:** Your model says 120 pods. Why not run 240 and skip the testing?
>
> **Quick answer:** Pod count isn't the limit you're unsure about; egress per node, load-balancer flow limits and the reconnect storm are. Doubling pods doesn't change 173 Gbps of egress or a 12-million-client reconnect. The test is what tells you which ceiling comes first.

> 🔗 **Go deeper:** [Worked estimate 3: live comments and WebSocket connections](#sd-numbers/h-worked-estimate-3-live-comments-and-websocket-connections) · [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state)

### Q160. Payday queue exposes unowned shared bottlenecks

> **Scenario.** A retail bank's 140 services all report being ready for payday, but nobody models the shared constraints: one ExpressRoute circuit pair to the mainframe, a CICS region capped by its MIPS budget and a shared Azure SQL elastic pool. Last payday brought three times normal logins, and balance enquiries queued for 40 minutes while every team's dashboard stayed green. How do you build an enterprise capacity model that crosses team boundaries, and who should own the shared constraints?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** 140 teams each checked their own service and said "ready", but nobody added up what payday asks of the few pieces they all share. Customers waited 40 minutes to see their balance while every screen stayed green, on the day trust in a bank is tested most.

**The everyday analogy:** on moving day in a big apartment complex, every flat is packed, but there is one goods lift. Each family's plan works alone; together they queue on the ramp all afternoon. The fix is a society office that books lift slots per flat. Where the analogy breaks: families can see the lift queue, but requests queue invisibly inside timeouts, and every retry joins the back as a new family.

#### Architectural answer

**1. Root cause / core challenge**

Each team sized its own service against its own forecast. Nobody added up demand on what they share. Dashboards stayed green because each service measured its own latency and errors, and a request queued in front of the mainframe looked healthy until it timed out.

The arithmetic of a shared constraint is simple. If the CICS region can complete 2,000 balance transactions a second within its MIPS cap (illustrative), and payday demand is 3 × 900 = 2,700 a second, the backlog grows by 700 a second. Over 20 minutes that is 840,000 requests, and the wait is backlog ÷ service rate: 840,000 ÷ 2,000 = 7 minutes. Payday surges last hours, and retries add to the arrivals. After two hours the backlog is 700 × 7,200 = about 5 million, a 42-minute wait.

Three shared constraints behave this way:

- **ExpressRoute:** circuit bandwidth and the gateway SKU's throughput, both fixed until someone orders more.
- **CICS MIPS:** a budget, often capped by licence and contract, not by hardware.
- **Elastic pool:** one database's surge consumes the pool's vCores and log rate, and starves its neighbours.

**2. Production architectural fix**

1. **Build the demand matrix.** Rows are business journeys (login, balance, payment). Columns are shared constraints. Each cell is the cost per journey: mainframe transactions, ExpressRoute bytes, pool vCore-seconds. Derive it from distributed traces, not from interviews. Application Insights' application map and dependency telemetry show which services call which constraint, and how often.
2. **Multiply by a journey forecast, not a service forecast.** Business teams forecast logins and payments for payday, month-end and tax day. The model turns that into demand per constraint, and compares it with capacity at 70% utilisation.
3. **Name an owner for every shared constraint.** The owner is a capacity steward, usually the platform team that runs it: network for ExpressRoute, the mainframe team for CICS, data platform for the pool. The steward:
   - publishes capacity, current headroom and lead time to increase it;
   - allocates a budget per consuming journey;
   - rejects designs that would exceed the budget without a funded uplift.
4. **Change the architecture where a budget can't move.**
   - Serve balance enquiries from a cache of balances fed by change data capture from the mainframe. A balance that is a few seconds old is acceptable for display. Reserve CICS for transactions that move money.
   - Put admission control in front of each constraint: a token bucket in API Management per journey, so balance enquiries can't starve payments.
   - Set per-database maximum vCores in the elastic pool, so one tenant can't take it all.
5. **Make the queue visible.** Each constraint gets an SLI for queue wait in front of it, shown on every consuming team's dashboard.
6. **Govern it.** A monthly enterprise capacity review, chaired by the head of platform, approves the payday plan. Success measures: zero journeys over budget at peak, forecast error under 15%, and queue wait p99 within SLO.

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
| Balance cache from CDC | Removes most enquiry MIPS | Seconds of staleness; reconciliation rules |
| Per-journey budgets | Payments protected on payday | Teams lose "free" shared capacity |
| More MIPS or circuit bandwidth | Direct headroom | Lead time of weeks; recurring cost |
| Central capacity review | One accountable model | A forum that must stay quick |

**Where this stops working:** if journeys change faster than the monthly review, for example during a digital launch, a static demand matrix goes stale. Then you need the matrix regenerated automatically from traces each week, with alerts when any cell grows by more than an agreed margin.

**Edge cases and exceptions:**

- **Retries hide in the matrix.** Traces usually count successful calls. If client, gateway and service each retry a timed-out mainframe call, CICS sees several times the journey count. Retry at one layer only, and count attempts.
- **Peaks that share a date.** Payday on the Friday before a bank holiday, or on month-end, stacks two forecasts. Join forecasts on the calendar day, never on monthly averages.
- **The cache is stalest when you need it.** Salary posting moves millions of balances at once, so CDC lag peaks on payday morning. Show "balance as at" with a time, and send any fallback reads through the same token bucket.

#### Follow-up question and quick answer

> **Follow-up:** The mainframe team says it can't be the owner, because it doesn't control demand. Who owns it then?
>
> **Quick answer:** It owns the supply and the allocation, not the demand. Each journey owner owns its demand against an allocated budget. The steward's job is to say no, or to state the price and lead time of yes. That split is what makes the payday plan add up.

> 🔗 **Go deeper:** [Dependency and capacity planning: the reality check](#ea-tech-strategy/h-dependency-and-capacity-planning-the-reality-check) · [Q551. Month-end grocery tenant swamps a 260-database pool](#sa-m12/h-q551-month-end-grocery-tenant-swamps-a-260-database-pool)

### Q161. Peak compute that regions could not supply

> **Scenario.** A multi-brand retailer needs 4,000 extra vCPUs on AKS for five peak weeks from late November. Last year two regions could not supply its chosen VM size on Black Friday, and scale-out stalled at 70% of target while checkout p99 tripled. Finance refuses to pay for capacity reservations all year. How do you plan, secure and fund peak compute across regions and VM families, and what does being wrong cost in each direction?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the retailer needs many extra computers for five weeks, and last Black Friday the region simply didn't have enough of the chosen type. Permission to use more isn't the same as the machines being there, and checkout crawled on the days that earn the most.

**The everyday analogy:** in wedding season, the society's permission to hold a function doesn't mean a hall is free on the auspicious Saturday everyone wants. You book the hall early and pay rent whether or not every guest comes. Where the analogy breaks: a hall wants a non-refundable deposit months ahead, while a capacity reservation can be deleted any time; the catch is that you can only create it while the hall is still empty.

#### Architectural answer

**1. Root cause / core challenge**

Two different checks failed to be planned for. Learn separates them plainly: **quota** is the subscription's permission to deploy, and **capacity** is the physical infrastructure in a region or zone. Raising quota doesn't create capacity. Reserved instances and savings plans are billing discounts and guarantee neither.

Last year's plan bet everything on one VM size in two regions, on the busiest day of the year for every retailer. When that size ran short, the autoscaler had nothing else to ask for, so scale-out stopped at 70%.

The finance objection rests on a wrong premise. **On-demand capacity reservations have no term commitment.** Learn says they can be created and deleted at any time and are billed at the pay-as-you-go rate of the VM size while they exist, used or not. Existing reserved instances and savings plans apply to them automatically. So the retailer can reserve for five or six weeks, not a year.

There are limits to state honestly:

- Creating a reservation fails if the capacity isn't there, so you reserve weeks before peak, not on the day.
- Spot VMs, availability sets and some deployment constraints can't use reservations.
- Only listed VM series are supported. Check the current list.

**Worked example:** last year scale-out stopped at 70% of 4,000 vCPUs, 1,200 short. Reserving all 4,000 for five weeks (840 hours) is 3.36 million vCPU-hours at pay-as-you-go rates; all year is about 35 million, over ten times as much. Finance compared the wrong two numbers.

**2. Production architectural fix**

1. **Split the 4,000 vCPUs into three layers** (illustrative):
   - **Guaranteed floor, 2,400 vCPUs.** Checkout, cart, payments and identity, at the P50 forecast. Capacity reservations from early November to early January, created in October while capacity is available.
   - **Flexible layer, 1,600 vCPUs.** On demand, with no guarantee, spread across VM families and regions.
   - **Degrade layer.** Recommendations, personalised search ranking and reviews switch to cheaper modes by feature flag when the flexible layer falls short.
2. **Diversify families and regions.**
   - Qualify two or three interchangeable sizes per tier (for example, an Intel, an AMD and an Arm D-series option), each in its own node pool. Load-test each, because per-vCPU throughput differs.
   - Split reservations across at least two regions and their zones. The traffic layer must be able to move checkout between regions.
   - Raise quota for every qualified family in every region by September.
3. **Wire reservations into AKS.** Associate a capacity reservation group with each guaranteed node pool using `--crg-id`. Learn requires the group to hold a reservation before the pool is created. Updating an existing pool is a preview path, so check the current docs. If node auto-provisioning can't target reservations, keep the guaranteed layer on explicit node pools.
4. **Pre-scale.** Bring the guaranteed layer to its floor two days before Black Friday. Use cluster overprovisioning pods so the first spikes land on warm nodes.
5. **Rehearse in October.** Scale each region to 100% of its peak node count for an hour. That proves quota, reservations, IP address space and image pull at full scale.

**What being wrong costs.** Express both sides in the same unit, the margin at risk:

| Error | Mechanism | Cost |
|---|---|---|
| Too much reserved | Unused reservations billed at pay-as-you-go | Idle vCPU-hours; 1,000 spare vCPUs for 6 weeks is about 1 million vCPU-hours |
| Too little secured | Scale-out stalls; p99 triples | Lost conversion on the highest-margin days, and the brand damage |

Fund the floor where expected shortfall cost (probability of a capacity miss × margin per hour of degraded checkout × hours) exceeds the reservation cost. The CFO and CTO decide this together in the peak readiness review, from that table, not from a habit of "no reservations".

**3. Key trade-offs**

- **Reserving early** buys certainty with six weeks of pay-as-you-go on unused capacity.
- **Multi-family node pools** raise testing and operations work, and may change per-pod throughput.
- **A second region** adds data replication and routing complexity, but it is the only answer to a regional shortage.
- **The degrade layer** costs revenue from features, but keeps checkout whole.

**Where this stops working:** if the peak need is a specialised size, such as large GPU or memory-optimised VMs, that a region simply doesn't stock at volume, reservations can't be created at all. Then the answer is a different architecture or a multi-month supplier commitment, not a five-week plan.

**Edge cases and exceptions:**

- **Zones must match.** A reservation covers one VM size in one region, optionally pinned to a zone. If a node pool spans three zones but reservations sit in one, nodes elsewhere land unreserved. Align zones when you create the pools.
- **Upgrades need surge capacity.** A node image upgrade adds surge nodes beyond the reserved count. Freeze node upgrades for the peak weeks, or reserve the surge too.
- **A region loss doubles the survivor's need.** Decide in advance whether the floor survives losing a region, or the degrade layer absorbs it.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the reservation costs anything if no VM runs on it.
>
> **Quick answer:** Because Azure holds that hardware for you and can't sell it to anyone else. You pay the VM rate either way, and any reserved instances you already own discount it. The question is whether six weeks of that hold costs less than a stalled Black Friday, and the table answers it.

> 🔗 **Go deeper:** [5. NAP NodePool and headroom](#k8s-autoscaling/h-5-nap-nodepool-and-headroom) · [Quotas: the hidden speed limit](#azure-workbench/h-quotas-the-hidden-speed-limit)

### Q162. Running slot booking hot breaks its p99

> **Scenario.** A grocery-delivery platform runs its slot-booking API at 85% average CPU to save cost. Whenever demand rises 10%, p99 jumps from 180 ms to 2.6 seconds while p50 barely moves, and finance now asks why it cannot run at 90%. Explain the latency-versus-utilisation curve behind this behaviour. How do you choose a utilisation target for each tier from its p99 SLO rather than from cost alone?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the booking service is kept busy most of the time to save money. A small rise in customers then makes the slowest bookings fourteen times slower while the typical one looks fine, and shoppers stuck in that delay book elsewhere.

**The everyday analogy:** at a toll plaza with booths busy 70% of the time, a slow tag read is forgotten in seconds. At 90%, one unreadable tag backs the queue up a kilometre, and the cars behind wait far longer than the one at fault. Most drivers still arrive in a quiet gap, which is why the average trip looks normal. Where the analogy breaks: stuck drivers stay put, but timed-out requests are retried, so the queue feeds itself.

#### Architectural answer

**1. Root cause / core challenge**

Queueing delay doesn't grow in line with utilisation; it grows with ρ ÷ (1 − ρ). Kingman's approximation for one queue makes the shape plain:

waiting time ≈ service time × ρ ÷ (1 − ρ) × variability

where variability = (Ca² + Cs²) ÷ 2, the squared coefficients of variation of inter-arrival and service times.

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

Three effects make the real jump bigger than the table:

- **The 85% is an average.** A 5-minute CPU average hides seconds above 100%. Slot releases at fixed times make bursts, so Ca is high. During those seconds the queue grows without bound.
- **Effective capacity is below 100% CPU.** Thread pools, database connections and a lock on popular slots saturate first. If the real ceiling is 92% CPU, then "85%" is already 92% of usable capacity, and 10% more demand is beyond it.
- **p50 doesn't see the queue.** Most requests arrive when no queue exists and take the service time. Only the unlucky ones that land in a burst wait, and they are exactly the p99. That is why p50 barely moves while p99 rises 14 times.

**How to prove it:**

- Plot p99 against per-second throughput, not against 5-minute CPU, from Application Insights request telemetry. The knee will be visible.
- Measure queue time directly: time from request arrival to handler start, and thread-pool queue length (`dotnet-counters` for .NET: `threadpool-queue-length`).
- Run a step-load test: hold 50%, 60%, 70%, 80%, 90% of measured capacity for 10 minutes each, and record p99 at each step.

**2. Production architectural fix**

1. **Derive the target from the SLO.** From the step test, find the throughput at which p99 reaches the SLO, call it X_slo. Then:

   target utilisation = X_slo ÷ X_max ÷ burst factor × failure factor

   Illustrative: p99 reaches 250 ms at 80% of maximum throughput. The peak second is 1.15 times the 5-minute average. Three zones, sized to survive losing one, gives a factor of 2/3 if the survivors must still meet the SLO. 0.80 ÷ 1.15 = 70% without zone loss; 46% if zone loss must stay in SLO.
2. **Decide per tier, because tiers differ.**
   - **Stateless API with many cores:** pooling across many servers flattens the curve, so 65–70% can be safe.
   - **Single-writer or lock-bound tiers**, such as the slot inventory row: run at 50% or less, or remove the serial point.
   - **Batch tiers:** run at 90% or more; nobody waits on their p99.
3. **Reduce variability instead of buying capacity.** Stagger slot releases by postcode, or open a waiting room for the release minute. Kingman's formula says waiting time scales with (Ca² + Cs²) ÷ 2, so when arrivals are far burstier than service, halving Ca² cuts waiting time almost in half at the same utilisation.
4. **Remove the hidden ceilings.** Size thread pools and connection pools from Little's Law, so CPU becomes the real limit.
5. **Scale on a leading signal.** Scale on requests in flight or queue time, not on 5-minute CPU, which reacts after the queue has formed.
6. **Answer finance with a cost per p99 millisecond.** Going from 85% to 70% needs 0.85 ÷ 0.70 = 1.21 times the instances, 21% more compute. Set that against the bookings abandoned when p99 hits 2.6 seconds, measured from last peak's funnel.

**3. Key trade-offs**

| Target | Compute | p99 risk |
|---|---|---|
| 90% | Cheapest | Any burst or 5% forecast error breaks the SLO |
| 70% | 21% more than 85% | SLO holds through bursts, not through zone loss |
| 46% | About 1.85 times the 85% fleet | SLO holds through zone loss |

**Where this stops working:** if arrivals are truly unbounded at a known instant, for example every slot for Christmas week opening at 8 a.m., no utilisation target holds; the burst exceeds any affordable fleet. Then admission control and staggered releases decide p99, not capacity.

**Edge cases and exceptions:**

- **Pauses drain slowly when running hot.** A 200 ms garbage-collection pause (illustrative) at 85% leaves 15% spare to clear the backlog: 200 × 0.85 ÷ 0.15, about 1.1 seconds of extra delay. Cut allocations on the hot path first.
- **CPU limits throttle below 100%.** A Kubernetes CPU limit is enforced per short scheduling period, so a pod averaging 60% can still be throttled. Watch `container_cpu_cfs_throttled_periods_total`.
- **Retries push past 100%.** Retries after a timeout add arrivals exactly at saturation. Cap them with a retry budget, for example 10% extra calls.

#### Follow-up question and quick answer

> **Follow-up:** Autoscaling adds pods within two minutes. Doesn't that let you run at 90%?
>
> **Quick answer:** Only if demand rises slower than the autoscaler reacts. At 90%, a 10% burst saturates the tier in seconds, and the queue built in those two minutes is the 2.6-second p99. Autoscaling covers trends; headroom covers bursts.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Backpressure](#sd-resilience/h-backpressure)

### Q163. Forecasting uploads past a fixed partition count

> **Scenario.** A photo-sharing network's upload pipeline grows 9% a month and peaks at 40,000 uploads a second on New Year's Eve. It feeds an Event Hubs Standard-tier event hub with 32 partitions, a count that tier cannot change after creation, and consumers already lagged 6 minutes at last year's peak. How do you forecast 18 months ahead, including seasonality, and what do you decide now about tier, partitions and consumer parallelism?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** uploads grow every month into a pipe built with a fixed number of lanes. Last New Year's Eve it was full, and this year's peak, two weeks away, is forecast at nearly three times that. If it overflows, photos arrive late or not at all on the night people most want to share them.

**The everyday analogy:** at Diwali the post office has 32 counters bolted to the floor, and your pincode decides your counter. You can't add counter 33, so you open three more post offices and route customers by pincode. Where the analogy breaks: a post office can stay open late to clear the queue, but a full event hub throttles senders at once, and moving a pincode to another office mid-season reorders its parcels.

#### Architectural answer

**1. Root cause / core challenge**

The scenario's product facts are right. Learn says Basic and Standard allow at most 32 partitions per event hub and can't change the count after creation; Premium and Dedicated can increase it but never decrease it.

Now look at last year's peak against the ceilings:

- **Partitions:** Learn's starting point for Standard is about 1 MB/s ingress per partition. One event per upload of about 1 KB gives about 1,000 events a second per partition, so 32 × 1,000 = **32,000 a second**, against 40,000 arrivals.
- **Namespace:** each throughput unit gives 1 MB/s or 1,000 events a second of ingress, and Standard allows at most **40 TUs**: 40,000 events a second. The peak sat exactly on the cap.
- **Consumers:** partitions equal the maximum consumers per consumer group, so 32 at most.

It is now mid-December 2026, so last year's peak was 12 months ago. Compounding 9% a month: 1.09^12 = 2.81. If the New Year's Eve multiple over a December day stays the same, this year's peak is about **112,000 uploads a second**, in two weeks, on a pipeline that topped out at 40,000.

**2. Production architectural fix**

1. **Forecast with seasonality and a range.** Decompose history into trend × weekly pattern × event multiplier. New Year's Eve is an event multiple over the December baseline. Don't extrapolate 9% compounding blindly for 18 months; growth usually slows. Publish two lines (illustrative):

| Horizon | P50 (growth slowing to 4%) | P90 (9% sustained) |
|---|---|---|
| NYE 2026 | 112,000/s | 112,000/s |
| NYE 2027 | 180,000/s | 316,000/s (1.09^24 = 7.91) |
| Mid-2028 | Re-forecast quarterly | Re-forecast quarterly |

2. **Bridge for this New Year's Eve.** A tier change and migration in two weeks is risky. Add three more Standard event hubs in separate namespaces (40 TUs each), and split producers by hash of user ID. Four hubs give 128 partitions, about 128,000 events a second of capacity, and 128 consumers: just above the forecast, so cut bytes as well: send metadata and a blob reference, never image bytes, and batch on the producer. Plan load shedding for non-critical events (analytics copies) for the peak hour.
3. **Decide the target tier now.** Size partitions as the larger of ingress ÷ per-partition ingress and egress ÷ per-partition egress, using Learn's 1–2 MB/s ingress for Premium and Dedicated, then load-test.
   - At 180,000 events a second and about 1.5 MB/s per partition: 120 partitions. Premium allows 100 per event hub and 200 per processing unit across the namespace, with at most 16 PUs. So Premium means two hubs.
   - At the P90 of 316,000: about 210 partitions. **Dedicated** allows 1,024 per event hub. Choose Dedicated if the P90 matters to the business; Premium with sharded hubs if cost matters more.
   - Create the hub with enough partitions for the P90, because adding partitions later remaps partition keys and breaks per-key order.
4. **Plan consumer parallelism.** Measure throughput per consumer at peak. 6 minutes of lag means consumers ran below arrivals. If one consumer does 1,500 events a second (illustrative), 316,000 needs 211 consumers, one per partition. Batch processing and asynchronous downstream calls raise per-consumer throughput before you add partitions.
5. **Guardrails.** Alert when forecast peak exceeds 70% of partition or namespace capacity. Cap the KEDA scaler's `maxReplicaCount` at the partition count.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Sharded Standard hubs | Fast bridge, familiar tier | Producers and consumers know about shards |
| Premium, two hubs | Elastic PUs; partitions can grow | Still sharding; 16 PU cap |
| Dedicated | 1,024 partitions per hub; single tenant | Fixed capacity-unit cost all year |

**Where this stops working:** if per-key order matters for a celebrity account generating more than one partition's throughput, no partition count helps. That key needs its own sub-stream with a sequence number, and consumers that reorder.

**Edge cases and exceptions:**

- **Midnight rolls round the world.** New Year's Eve is a series of peaks an hour apart, one per time zone. Consumers must drain each peak's lag before the next, so size drain time, not only peak rate.
- **Throttled producers retry.** When throughput units run out, sends are rejected as busy and the SDK retries in the worst minute. Give producers a bounded buffer, and shed analytics copies first.
- **Scale-out reshuffles partitions.** Adding consumers mid-peak moves partition ownership, and some events are processed twice. Make consumers idempotent, and scale out before the peak.

#### Follow-up question and quick answer

> **Follow-up:** Why not set 1,024 partitions on Dedicated now and stop forecasting?
>
> **Quick answer:** Partitions themselves aren't billed on Dedicated, but every consumer group must own and checkpoint all 1,024, which costs coordination and checkpoint writes. More important, the forecast also sizes consumers, downstream stores and cost. Size for the P90 plus a margin, and re-forecast every quarter.

> 🔗 **Go deeper:** [Q67. Event Hubs consumers capped by 32 partitions](#sa-m02/h-q67-event-hubs-consumers-capped-by-32-partitions) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions)

### Q164. Capacity requests by email across 300 teams

> **Scenario.** A social network's platform team runs 60 shared AKS clusters for 300 product teams, who request capacity by email before launches. Cluster headroom ranges from 5% to 70%, and last quarter one viral feature starved three unrelated teams for two hours. How do you replace this with an enterprise capacity process, with forecasts, quotas, headroom policies and chargeback, that still lets any team absorb a 20 times viral spike?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** 300 teams ask for cluster space by email, so some clusters are stuffed with idle capacity and others are one surprise from running out. One popular feature grabbed every free machine and stopped three unrelated products for two hours.

**The everyday analogy:** in a hostel mess, each student's thali is guaranteed, and a shared stack of extra rotis feeds whoever is hungriest, capped at three each. The cook bakes the next batch as the stack runs low. Where the analogy breaks: eaten rotis are gone, but burst capacity returns when the spike ends, and pause pods refill the stack by themselves.

#### Architectural answer

**1. Root cause / core challenge**

Email requests produce two failures at once. Clusters that asked loudly sit at 70% idle headroom, paid for and unused. Clusters that didn't ask sit at 5%, one spike from starvation. Nothing in the clusters enforced who could take what, so the viral feature's pods took every free node, and the autoscaler then hit a ceiling (maximum node count, subscription vCPU quota or subnet IPs) while three other teams' pods stayed pending.

The 20 times promise can't mean reserving 20 times for each of 300 teams. That would multiply the fleet many times over. It must mean a **shared burst pool** that relies on spikes being rare and uncorrelated. That is statistical multiplexing: if a few teams spike at once and each needs 19 times its baseline of extra capacity, the pool is sized for those few, not for all 300.

**How to prove it:** for the starvation incident, pull Kubernetes events for `FailedScheduling` and pending-pod duration by namespace, cluster-autoscaler logs for the limit it hit, and the node count against `max-count`.

**Worked example** (illustrative): with an average baseline of 40 vCPUs per team, the fleet runs 12,000. Reserving 20 times for everyone adds 19 × 12,000 = 228,000 vCPUs. A pool for two average teams spiking together adds 2 × 19 × 40 = 1,520, about 13% of baseline and 150 times cheaper.

**2. Production architectural fix**

1. **Replace email with a demand catalogue.** Each team declares, in its service catalogue entry, its steady requests (CPU, memory), growth per quarter, planned launch dates and a burst class. The platform aggregates these into a forecast per cluster and region, refreshed monthly and compared with actual use.
2. **Enforce guaranteed capacity with quotas.** Each namespace gets a `ResourceQuota` on requests equal to its guaranteed share. Guaranteed workloads use a high `PriorityClass`, so nothing lower can evict them.
3. **Give bursts a governed path.**
   - Burst pods run at a lower priority than guaranteed pods but above batch. A viral spike can preempt batch and machine-learning jobs, never another team's guaranteed pods.
   - Each cluster holds burst headroom as low-priority pause pods. The Cluster Autoscaler FAQ describes the pattern: pods at priority -10 hold space; real pods preempt them, and the displaced pause pods trigger scale-up. The headroom is warm, not minutes away.
   - A per-team burst cap (for example 20 times baseline, up to 15% of the cluster, illustrative) stops one feature taking everything. Beyond it, the team's traffic sheds at the gateway or moves to a degraded mode.
4. **Set headroom policy by tier, not by who asked.**
   - Burst pool sized to absorb the largest expected simultaneous spikes, from incident history (for example the top two teams at 20 times).
   - Every ceiling the autoscaler can hit (node-pool `max-count`, regional vCPU quota, subnet IPs) set above the cluster's peak plus burst pool, and checked nightly.
5. **Charge for what is reserved.** Chargeback has two lines. Guaranteed requests are charged to the team at unit cost. The burst pool is a platform overhead shared in proportion to guaranteed requests, plus a usage charge when a team actually bursts. Teams that over-request pay for it, so over-requesting stops.
6. **Govern it.** A monthly capacity review run by the platform product owner: forecast against actual per team, headroom per cluster, and burst events. Success measures:
   - headroom per cluster within the policy band (for example 20–30%);
   - no starvation of guaranteed workloads;
   - time from spike to scheduled pods under 60 seconds;
   - request-to-use ratio rising towards 70%.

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
| Quotas on requests | No team starves another | Teams must forecast; quota changes need a process |
| Pause-pod headroom | Spikes land on warm nodes | Idle capacity paid for by everyone |
| Per-team burst cap | Bounded blast radius | A truly viral feature degrades at its cap |
| Chargeback on requests | Ends over-requesting | Accounting effort; disputes over the shared pool |

**Where this stops working:** if spikes become correlated, such as a global event that makes every team spike together, the multiplexing assumption fails. A shared burst pool can't cover that; it needs event-day pre-scaling planned like a peak, with explicit priorities about which features degrade.

**Edge cases and exceptions:**

- **Quota rejects pods without requests.** Once a `ResourceQuota` covers CPU or memory requests, pods that don't declare them are refused. Add a `LimitRange` with defaults first, or deploys fail on day one.
- **Slow evictions delay bursts.** Preemption honours the victim's graceful termination period, so a batch job with a 10-minute grace period holds its node that long. Keep grace periods short on preemptible tiers.
- **Fragmented headroom.** If pause pods are 2 vCPUs but a burst pod needs 8, freed space is scattered and useless. Size pause pods like the largest burst pod.

#### Follow-up question and quick answer

> **Follow-up:** A team says the quota process will slow its launch. What do you offer?
>
> **Quick answer:** Self-service: raising a quota inside the cluster's spare guaranteed capacity is an automatic pull request, approved by policy in minutes. Only requests that need new nodes or quota go to the capacity review, and those come with a lead time the team can plan around, not an email thread.

> 🔗 **Go deeper:** [2. Priority classes, limits and quotas for every namespace](#k8s-control-plane/h-2-priority-classes-limits-and-quotas-for-every-namespace) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q165. Market close surge across vendor-throttled tiers

> **Scenario.** An asset manager's order platform takes 70% of its 1.2 million daily orders in the last ten minutes before market close, and next year's index-rebalancing days are forecast at four times that. The path crosses an on-premises matching engine, a cloud risk service and a third-party FIX gateway with its own throttles. How do you model end-to-end capacity across owned and vendor-controlled tiers, and which contractual and architectural levers close the gap?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** most of the day's orders arrive in the ten minutes before close, and index-change days will bring four times as many. One link belongs to a vendor who caps how fast you can send. Orders that miss the close leave client portfolios holding the wrong investments overnight.

**The everyday analogy:** it's the last train of the night, and the ticket window, run by another company, sells at its own fixed pace. Passengers arriving at 11:55 for the 11:59 can't all get tickets, however many platforms you have. The fix is a group ticket per tour party, bought earlier, and a second window on standby. Where the analogy breaks: a stranded passenger travels tomorrow, but an order that misses the close never gets the closing price.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic first. 70% of 1.2 million is 840,000 orders in 600 seconds: **1,400 a second on average**. Order flow inside the window isn't flat, so the final minute may run at three times that, 4,200 a second (illustrative). On a rebalancing day at four times: **5,600 a second on average, and about 16,800 a second in the last minute**.

End-to-end capacity is the minimum, across tiers, of capacity ÷ visits per order. A FIX order typically produces several messages (the order, an acknowledgement and one or more execution reports), so the gateway sees a multiple of the order rate.

The real constraint here is a **deadline**, not a rate. Orders must reach the venue before its closing cut-off. If any tier's capacity is below the arrival rate, the backlog must drain before the cut-off, or orders miss the close. So the model asks: at each tier, does the queue built in the burst drain before the deadline?

Vendor tiers add a twist: their capacity is a contract term. A throttle of, say, 500 messages a second per FIX session (illustrative) is a ceiling no amount of your own scaling moves.

**2. Production architectural fix**

1. **Build the model per tier** (illustrative):

| Tier | Owner | Ceiling | Rebalancing need |
|---|---|---|---|
| Order platform | You | Scale out | 16,800 orders/s peak |
| Cloud risk service | You | 8,000 checks/s | 16,800/s |
| Matching engine | You, on-premises | 10,000 orders/s | 16,800/s |
| FIX gateway | Vendor | 4 sessions × 500 msg/s | about 67,000 msg/s at 4 per order |

   The vendor tier is short by a factor of over 30. That is where to start.
2. **Cut orders before buying capacity.** Rebalancing means many portfolios trading the same instruments. Aggregate portfolio orders into one block order per instrument and side, then allocate fills back after execution. If 300 portfolios each trade the same 500 instruments, 150,000 orders become at most 1,000 blocks (one per instrument and side). This is the biggest single lever.
3. **Move work earlier.** Index changes are announced in advance. Generate and risk-check rebalancing orders during the day, and submit close orders as early as the venue's rules allow (check each venue's cut-off times). The last ten minutes then carry only late adjustments.
4. **Take the cloud hop off the per-order path.** Run pre-trade risk once per block, against limits cached next to the order platform. The cloud risk service becomes the source of limits, not a per-order call.
5. **Contractual levers with the gateway vendor.**
   - A published calendar of rebalancing days with a throttle uplift on those days, and agreed notice.
   - Extra FIX sessions, with orders sharded across sessions by account.
   - A capacity SLA expressed in messages a second and p99 acknowledgement latency, not only availability.
   - A joint capacity test each year at forecast volume, in the vendor's test environment with production throttles.
   - A second broker or gateway as a contracted fallback route.
6. **Govern it.** The head of trading technology owns the end-to-end model. A readiness review before each rebalancing date signs off a drain-before-cut-off test at the forecast.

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
| Block aggregation | Cuts orders by an order of magnitude | Allocation fairness rules and audit trail |
| Early submission | Empties the last ten minutes | Less flexibility to react to late prices |
| Cached risk limits | Removes a cloud hop per order | Limits can be seconds stale; needs a kill switch |
| Throttle uplift by contract | Direct headroom | Cost and notice; vendor can still fail |

**Where this stops working:** if orders can't be aggregated, for example separately managed accounts that must trade independently, block aggregation gives little. Then the levers are contractual capacity and a second route, and the model must assume the vendor's stated throttle is the hard ceiling.

**Edge cases and exceptions:**

- **Fills, not orders, make messages.** A block worked during the day can draw hundreds of partial fills, each an execution report. Model messages per block for each execution style, not a flat 4 per order.
- **Late fixes may be forbidden.** Venues often restrict amending close orders after a cut-off (check each venue's rules), so a bug found at 3:55 may be unfixable. Reconcile well before the cut-off.
- **A reconnect eats the throttle.** A FIX session that drops in the final minute must recover and resend messages, using up throttle. Keep the fallback session logged on, not cold.

#### Follow-up question and quick answer

> **Follow-up:** The vendor agrees an uplift but won't let you test at that rate. What do you accept as evidence?
>
> **Quick answer:** Their own capacity test report at the uplifted rate, contract credits if they fail, and your production telemetry from smaller uplift days showing acknowledgement latency below threshold. Then design the fallback route as if the evidence were wrong, because the deadline doesn't move.

> 🔗 **Go deeper:** [Orders, venues and FIX](#fin-cheatsheet/h-orders-venues-and-fix) · [Queue-based load levelling](#arch-change-scale-patterns/h-queue-based-load-levelling)

> **Mini-challenge:** A social app's direct-message service peaks at 6,000 messages a second on 40 pods, each with a 20-connection PostgreSQL pool. Each message holds its connection for 30 ms, most of it application work done between SQL statements. To save cost, the team wants to run 30 pods, lifting peak CPU from 64% to about 85%, and argues that Little's law shows only 180 busy connections. What happens on the next 10% surge, and what would you change?

<details><summary>Answer</summary>

Little's law today: 6,000 × 0.030 s = 180 busy connections out of 800, so the pools look idle. The catch is that each connection is held across application work, so CPU queueing lands inside the hold time. Queueing grows with ρ ÷ (1 − ρ): about 1.8 at 64%, 5.7 at 85% and 14.4 at 93.5%, which is where a 10% surge on 30 pods puts you. That is roughly three, then eight, times today's queueing delay. Illustratively, if hold time stretches to 150 ms, the surge needs 6,600 × 0.15 = 990 connections against 30 × 20 = 600 in the pools, so messages now queue for a connection as well as for a core. The fix: hold the connection only around the SQL (PgBouncer in transaction mode), set the utilisation target from a step test against the p99 SLO, and scale on in-flight requests, not five-minute CPU. See [Q158](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools) and [Q162](#perf-m04/h-q162-running-slot-booking-hot-breaks-its-p99).

</details>

## Load testing at enterprise scale (Q166–Q174)

### Q166. Closed-model test hides on-sale queueing

> **Scenario.** A ticketing marketplace's load test with 5,000 virtual users reported a p99 of 240 ms for its seat-reservation API, yet at the real on-sale p99 reached 4 seconds and requests queued for minutes. Each virtual user waited for a response before sending its next request. What did this closed workload model hide, and how do you redesign the test with an open arrival model, realistic think times and correctly recorded percentiles?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the test played 5,000 polite customers who each waited for an answer before asking again, so it slowed down whenever the system did. Real fans all arrive when sales open, whatever the wait. The test said "fast", the on-sale said "four seconds", and the business launched on false evidence.

**The everyday analogy:** a clinic that books the next patient only when the last one leaves never has a crowded waiting room, however slow the doctor. An emergency department takes whoever walks in, so a slow doctor fills the corridor. Where the analogy breaks: a receptionist can see the crowd outside, but a closed load generator never learns about the requests it didn't send.

#### Architectural answer

**1. Root cause / core challenge**

In a closed model, a fixed population cycles: send, wait for the answer, think, send again. Its throughput is X = N ÷ (R + Z), where N is the users, R the response time and Z the think time.

With 5,000 users, no think time and R = 0.24 s, the test drives about 20,800 requests a second. The trap is what happens when the system slows. If R rises to 1 second, the same 5,000 users can only send 5,000 a second. **The generator backs off exactly when the system struggles**, so the queue can never exceed 5,000 requests in flight. The test measured a system that its own load generator was protecting.

Real fans form an open system. Their arrivals depend on the on-sale clock, not on your response time. Say 1.8 million fans arrive in the first minute, 30,000 a second, against a capacity of about 20,000 (illustrative). The backlog grows by 10,000 a second, and after a minute 600,000 requests are waiting, 30 seconds of queue at full speed. Impatient fans also refresh, which adds arrivals just as the queue grows.

The recording was wrong too. A closed generator measures each request from when it was actually sent. Requests that should have been sent during a stall were never sent, so their delay never appears. This is **coordinated omission**: the slowest moments are under-sampled, and the p99 looks healthy.

**How to prove it:** replay the test and plot generator throughput against response time. If throughput fell as latency rose, the model was closed. Compare the test's arrival rate with the on-sale's per-second arrivals from Front Door or gateway logs.

**2. Production architectural fix**

1. **Build the workload model from the last on-sale.**
   - Per-second arrival curve from the edge logs: how fast it ramps and how long it holds.
   - Journey mix: browse seats, reserve, pay, release.
   - Think-time distributions per step from real sessions, usually skewed (log-normal fits well), not a constant.
   - Retry and refresh behaviour: what share of users refresh after 3, 5 or 10 seconds.
2. **Generate open arrivals.** Azure Load Testing runs JMeter and Locust scripts. JMeter's Open Model Thread Group schedules arrivals at a rate, independent of responses:

```text
rate(0/sec) random_arrivals(60 sec)
rate(30000/sec) random_arrivals(10 min)
rate(30000/sec) pause(1 min)
```

   (Shape only: check the current JMeter and Azure Load Testing docs for support.) Size engines so generators stay below about 70% CPU, and add engines rather than threads.
3. **Record percentiles correctly.**
   - Time each request from its **intended** start, so delay caused by a stall is counted.
   - Count timeouts as failures at the timeout value. Never drop them from the latency series.
   - Merge raw latency histograms across engines before taking percentiles. Averaging each engine's p99 is not a p99.
   - Compare with server-side histograms in Application Insights, and with queue time at the gateway.
4. **Test what the on-sale tests.**
   - A step test to find the maximum sustainable arrival rate (the knee).
   - A spike at the forecast on-sale rate, with retries.
   - The waiting room under that spike: does it admit at the reservation API's capacity and drain the queue fairly?
5. **Gate on arrival rate, not users.** Pass criteria: p99 within SLO at the forecast arrival rate, error rate below threshold, and queue time in front of the API bounded.

**3. Key trade-offs**

| Model | Right for | Weakness |
|---|---|---|
| Closed | Bounded populations, such as 500 call-centre agents | Hides queueing and coordinated omission |
| Open | Public launches, on-sales, APIs called by many clients | Needs many generators; can overwhelm the system by design |
| Open with retries and abandonment | Realistic fan behaviour | More modelling effort; calibrate from logs |

**Where this stops working:** a pure open model ignores feedback. Real fans abandon when the wait is long, and the waiting room changes their behaviour. Once a waiting room fronts the API, the API sees a closed-like admitted stream, and you test the two parts separately: open arrivals into the waiting room, controlled admission behind it.

**Edge cases and exceptions:**

- **Countdown arrivals aren't random.** Random arrivals spread each second evenly, but a countdown makes thousands click in the same fraction of a second. Add a sub-second spike at the on-sale instant.
- **Reused connections hide handshakes.** Virtual users keep connections open; real fans bring new TLS handshakes. Open a fresh connection per arriving session.
- **Your own WAF blocks the test.** A few engines send from a handful of IP addresses and trip per-IP rate limits that millions of real fans never hit. Allowlist the engines, and record that WAF limits were tested separately.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just add think time to the closed model to make it realistic?
>
> **Quick answer:** Think time lowers the rate per user, but the population is still fixed, so the generator still backs off when the system slows. Realism comes from arrivals that don't depend on response time. Think time belongs inside each open-arrival session, between its steps.

> 🔗 **Go deeper:** [7. Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing) · [Q667. Five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity)

### Q167. Uniform test data misses merchant hot rows

> **Scenario.** A payments processor's load test sends 20,000 TPS across randomly chosen synthetic accounts and passes, but production fails at 12,000 TPS because 2% of merchants generate 40% of traffic and their ledger rows serialise. How do you build a production-shaped workload model, with key skew, payload sizes and cache hit ratios, without copying real customer data into the test environment?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the test spread payments evenly over a million made-up accounts, so no account was ever busy. In real life a few big merchants carry much of the traffic, and their records update one at a time. The test passed at 20,000 a second; production fell over at 12,000, hurting the merchants who earn the most.

**The everyday analogy:** stewards test a cricket ground by sending spectators evenly through all twenty gates, and every gate copes. On match day everyone off the metro uses gate 4, which jams while nineteen gates stand empty. Where the analogy breaks: stewards can open the next gate in minutes, but a ledger row can't be redirected without changing the data model.

#### Architectural answer

**1. Root cause / core challenge**

Uniform keys spread load so thinly that no row ever contends. Spread 20,000 TPS over a million synthetic accounts, and each account sees 0.02 TPS. The test measured total throughput, which was never the limit.

Production is skewed. At 12,000 TPS, 40% is 4,800 TPS from 2% of merchants. With 10,000 merchants, that is 200 merchants averaging 24 TPS each, but skew continues inside the head: the largest few may each run at hundreds a second. A ledger row that holds its lock for 1.5 ms per update (illustrative) serialises at about 1 ÷ 0.0015 = 667 updates a second. One merchant at 700 TPS queues without end, and its waiting transactions hold connections and slow everyone else.

So the test passed a question nobody asked (can the system do 20,000 TPS spread evenly?) and missed the real one (can the hottest key do its peak?).

**How to prove it:**

- From production, the rank-frequency curve of TPS per merchant at peak: share of traffic held by the top 1, 10, 100 and 1% of merchants.
- Lock wait time by key from database telemetry during the failure.
- In the test, the same lock-wait metric, which will be near zero. That gap is the defect in the test.

**2. Production architectural fix**

1. **Extract statistics, not rows.** A small job inside the production boundary computes aggregates only, reviewed by data protection:
   - the TPS distribution per merchant, as rank buckets (top 10, 11–100, 101–1,000);
   - payload size percentiles per message type;
   - the cardinality and reuse of keys that drive caches (cards per merchant, repeat customers);
   - time-of-day curves per bucket, because hot merchants peak together at lunchtime.
   Suppress any bucket with fewer than an agreed number of merchants, so no merchant is identifiable. No account numbers, names or card data leave production.
2. **Generate a synthetic population that matches.**
   - Create 10,000 synthetic merchants and assign each a rank. Draw traffic from a power-law (Zipf) distribution fitted so the top 2% get 40%, and the top merchant matches production's peak.
   - Use card numbers from the card schemes' published test ranges, or tokens, never real card data, which keeps the test environment out of PCI DSS scope.
   - Size payloads from the extracted percentiles, including the long tail of large messages.
3. **Reproduce cache behaviour.** Hit ratio depends on working set versus cache size. Match the number of distinct keys and their reuse, size the test cache like production, and warm it up before measuring. Report the observed hit ratio; if it differs from production by more than a few points, the test is invalid.
4. **Validate the model before trusting the result.** Compare the test's distributions with production's: per-merchant TPS quantiles, payload sizes, hit ratio and lock wait. Agree tolerances (for example within 10%) and fail the test run if they don't match.
5. **Then fix the system.** Slot the hot merchants' ledger balances into sub-rows, or post to an append-only journal and update balances in batches (see [Q158](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools)). Re-run with the top merchant at twice its peak.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Aggregates from production | Realistic skew with no customer data | A governed extraction job; privacy review |
| Synthetic Zipf population | Repeatable, scalable | Must be recalibrated as the merchant mix changes |
| Masked production copy | Exact shape | Re-identification risk; often PCI DSS and GDPR scope; avoid |
| Model validation gate | Catches unrealistic tests | Some runs fail for test reasons, not system reasons |

**Where this stops working:** if the failure depends on rare sequences, such as a refund storm against one merchant after a fraud event, distributions alone won't reproduce it. Then add scenario scripts built from incident timelines, still with synthetic identities.

**Edge cases and exceptions:**

- **The privacy rule hides the hot head.** Suppressing buckets with few merchants can delete the top-10 bucket the test needs most. Agree to release the head as a rounded TPS band, or a ratio to the bucket median.
- **Synthetic IDs leak downstream.** Test merchants can reach shared fraud models or reporting. Use reserved ID ranges, and tag test traffic so analytics excludes it.
- **Sequential keys make a false hotspot.** Synthetic merchants created in order get ascending IDs, so inserts pile onto the last index page. Generate keys in production's real format.

#### Follow-up question and quick answer

> **Follow-up:** Why not take production traffic captures and replace the card numbers?
>
> **Quick answer:** A capture with card numbers replaced still carries merchant IDs, amounts and timings that can identify people and businesses, and the capture itself is in PCI DSS scope until it is cleaned. Aggregates give the shape the test needs with far less risk. Use captures only inside the production boundary, for example for shadow tests.

> 🔗 **Go deeper:** [8. KQL: name the hot key](#db-cosmos-partitioning/h-8-kql-name-the-hot-key) · [Q42. Merchant 40017 runs a flash sale and degrades checkout for every other merchant on its shard and in the shared services. Design hot-tenant isolation.](#db-interview-tier3/h-q42-merchant-40017-runs-a-flash-sale-and-degrades-checkout-for-every-other-merchant-on-its-shard-and-in-the-shared-services-design-hot-tenant-isolation)

### Q168. Shadow traffic proves ranking at three times

> **Scenario.** A messaging app must prove its new feed-ranking service at three times today's 250,000 requests a second before a global launch, but staging is a tenth of production size and lacks production's warm caches. The team proposes mirroring live traffic to the new service. How do you run safe shadow and synthetic load in production, keep side effects such as notifications and writes out, and decide when to abort?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the new ranking service must prove it copes with three times today's traffic, and the test environment is too small to prove it. Copying live traffic is realistic, but it can send real notifications or slow the live app, and then the test is the outage.

**The everyday analogy:** a trainee air-traffic controller sits beside a live controller, handles every real flight in parallel, but their microphone doesn't transmit. You learn whether they'd cope, and no pilot ever hears them. Where the analogy breaks: the trainee only watches the radar, but a shadow service reads the same live stores as production, so a struggling trainee can slow the real controller's screen.

#### Architectural answer

**1. Root cause / core challenge**

Mirroring gives realism: real keys, payloads and cache behaviour. It leaves three problems.

- **It only reaches 1 times.** Mirroring 100% of 250,000 requests a second gives 250,000, not 750,000.
- **Side effects.** A ranking service is rarely read-only. It logs impressions, writes features, updates counters and may trigger "you might like" notifications. A shadow copy of each would double them.
- **Shared dependencies.** The shadow reads the same feature store and embedding cache as the live ranker. Three times the load in shadow means four times on those stores (1 live plus 3 shadow), and the live feed pays if they saturate.

Istio's mirroring is "fire and forget": the mirror's responses are discarded, so users never wait on the shadow. But the live sidecars still copy each request, which costs CPU and network. Measure it.

**2. Production architectural fix**

1. **Inventory every side effect.** Trace the new service in staging and list each outbound call and write. Classify each: pure read, idempotent write, or external effect (notification, billing, user-visible counter).
2. **Isolate the shadow in layers.**
   - Run it in its own namespace, with a workload identity that has **read-only** access to shared stores.
   - Use a network policy that allows only read dependencies and a shadow sink, and denies the notification and messaging services.
   - Istio appends `-shadow` to the Host header of mirrored requests. The service switches to shadow mode on that signal: writes go to a separate sink (an event hub used only for analysis), and notifications are suppressed in code too.
   - Add a canary metric: notifications or writes attributed to the shadow identity must be zero. Any non-zero value aborts the test.
3. **Ramp the mirror.** Set `mirrorPercentage` to 1%, 10%, 50% and 100%, first off-peak and then at peak. At each step, check live p99, sidecar CPU and shared-store utilisation.
4. **Reach 3 times without faking the keys.**
   - **Cell concentration.** If production runs in cells, mirror three cells' traffic into one shadow cell sized like one production cell. That cell sees 3 times its normal load with real key distributions, proving per-cell capacity, which is what scaling out by cells needs.
   - **Replay top-up.** Record mirrored requests and replay them shifted in time, with user IDs swapped within the same cohort. Replaying identical requests would inflate cache hit ratios and flatter the result.
   - **Synthetic top-up** from Azure Load Testing inside the virtual network, for paths mirroring can't reach.
5. **Protect shared stores.** Give the shadow cell its own read replica of the feature store, or cap shadow load at what the shared store can take with 30% headroom. Otherwise the test itself becomes the incident.
6. **Automate abort.** Stop the test (set the mirror to 0% and stop replay) within 60 seconds if any of these trips:
   - live feed p99 or error rate burning its SLO at more than 2 times the normal rate;
   - any shared dependency above 75% utilisation;
   - any shadow side-effect counter above zero;
   - shadow queue depth growing for 5 minutes.
7. **Evidence for launch.** Shadow p99 at 3 times per cell, cache hit ratio after warm-up, cost per thousand requests, and an output diff against the live ranker for correctness.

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
| Mirroring | Real keys and warm caches | Only 1 times; sidecar overhead on live pods |
| Cell concentration | Real 3 times per cell | Proves the cell, not global shared stores |
| Replay with cohort swap | More load from real shapes | Engineering effort; still approximate |
| Dedicated read replica | Live path protected | Cost and replica lag during the test |

**Where this stops working:** if the new service's capacity limit is a global shared store, not the cell, cell concentration won't find it. Then you must test the store at 3 times directly, in a controlled window with live traffic protected by priority, or provision the launch-scale store first and test it before any user depends on it.

**Edge cases and exceptions:**

- **Shared rate limits.** If mirrored calls pass a rate limiter whose counters live in a shared store, they spend the real user's quota, and the user gets a 429. Give the shadow its own rate-limit namespace.
- **The shadow signal can be stripped.** A hop that rewrites the Host header removes the `-shadow` suffix, and shadow mode silently turns off. Require a second signal, such as the shadow identity.
- **Replayed tokens expire.** Replay top-up sends requests after user tokens expire, and the fast 401s flatter p99. Swap in test-issued tokens, and exclude auth failures from latency.

#### Follow-up question and quick answer

> **Follow-up:** Mirroring sends real user data to an unreleased service. Is that a privacy problem?
>
> **Quick answer:** It is processing for the same purpose inside the same boundary, but check it with data protection first. Keep the shadow in the same region and compliance scope, apply the same retention and access controls, and delete shadow outputs after analysis. Never send mirrored traffic to another environment.

> 🔗 **Go deeper:** [Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic) · [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)

### Q169. Thirty isolated tests never cover payday

> **Scenario.** A bank's 30 product teams each load-test in isolation, stubbing the shared mainframe, fraud engine and card-scheme simulator, so no test has ever exercised the end-to-end payday path at its 3,500 TPS forecast. An operational-resilience review asks for evidence that payment services stay within tolerance at that peak. How do you set up an enterprise end-to-end performance test, with environments, data, dependency simulators and scheduling, that a regulator would find credible?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** 30 teams each tested their own piece against fake versions of the shared systems, so no one has tested a whole payday payment end to end. The regulator wants proof, and thirty separate passes aren't proof.

**The everyday analogy:** in an office tower, each floor practises evacuating on its own and finishes in four minutes. Nobody has tried thirty floors on one staircase, the only drill that matters in a real fire. Where the analogy breaks: a drill has a fixed headcount, but payday arrivals keep coming, and the stand-in fire brigade, the simulators, must be calibrated against the real one.

#### Architectural answer

**1. Root cause / core challenge**

Thirty green tests don't add up to one end-to-end result. Each team stubbed the shared parts with instant, infinitely scalable fakes, so the tests excluded exactly the constraints that fail on payday: mainframe MIPS, fraud engine latency and queueing in shared middleware. Their latencies also don't compose, because percentiles don't add.

Regulators ask for this evidence directly. Under the UK regime, firms must test regularly that they can stay within impact tolerances in severe but plausible scenarios. In the EU, DORA's Article 25 lists performance testing and end-to-end testing among the tests a resilience programme should include. Either way, a credible test needs four properties: it covers the important business service end to end, its load is traceable to real demand, its limits are stated, and its failures lead to tracked remediation.

**Worked example** (illustrative): if each payment makes two mainframe calls, 3,500 TPS is 7,000 calls a second on CICS, a load no isolated test sent. And a payment crossing five hops, each meeting its own p99, dodges every hop's slowest 1% only 0.99^5 = 95.1% of the time. So about 4.9% of payments hit a slow hop somewhere.

**2. Production architectural fix**

1. **Define the test from the business service, not from the teams.** Map the payment service's journeys (pay a bill, receive salary, card authorisation) to every component they cross. Agree the pass criteria with the service owner: 3,500 TPS for the payday peak duration, p99 within the SLO, and time to complete payments within the impact tolerance with margin.
2. **Build the workload model from production data.** Journey mix, arrival curve over the payday morning, payload sizes and key skew (large employers' salary batches, popular billers), all extracted as aggregates. Add 20% over forecast, then a stress step to find the breaking point.
3. **Use one environment for the whole path.**
   - A shared pre-production environment at production scale for the payment path. It can be built for the test window from infrastructure as code and torn down afterwards.
   - A mainframe test region (LPAR) with a **MIPS allocation matching production**. A test that runs on a small LPAR proves nothing about payday.
   - Real fraud engine and payment hub software, at production configuration.
4. **Simulate only what you can't run, and calibrate it.** External dependencies such as the card schemes and the faster-payments gateway become simulators. Each simulator reproduces production's latency distribution (p50 to p99.9), error rates and throttles, measured from production telemetry. Document every simulator and its calibration source.
5. **Use synthetic data at production volume.** Synthetic customers and accounts at production counts, with the extracted skew. No real customer data.
6. **Schedule it as an enterprise event.** Quarterly, plus before major payday-affecting changes. A test calendar, run by the performance engineering centre, reserves the environment and the mainframe test capacity. The teams join the event; they don't each book their own.
7. **Run a scenario, not just a load.** Severe but plausible: payday peak plus a fraud engine slowed to its p99.9, or one data centre's mainframe link down.
8. **Produce an evidence pack.**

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

9. **Govern it.** The accountable executive for the payment service owns the result. The operational-resilience function reviews the evidence independently. Success measures: the date each important business service was last tested end to end, findings closed on time, and the margin between tested peak and forecast peak.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Ephemeral production-scale environment | Parity without paying all year | Build time; mainframe capacity still booked |
| Calibrated simulators | Repeatable external behaviour | Calibration must be refreshed; can drift |
| Quarterly enterprise event | One credible result | Coordination of 30 teams; slower than isolated tests |
| Stated limitations | Credibility with supervisors | Exposes gaps you must then fund |

**Where this stops working:** some dependencies, such as a scheme's real capacity, can't be tested in pre-production at all. There the evidence shifts to production telemetry from past paydays, contractual capacity commitments, and controlled tests in production at low risk, stated plainly as limitations.

**Edge cases and exceptions:**

- **Synthetic data is too tidy.** Generated customers rarely include closed accounts or thousands of standing orders, and those are the slow paths. Seed the long tail on purpose.
- **Batch overlaps the online peak.** Salary files run in batch on the mainframe during payday morning. Run the batch jobs inside the test window.
- **The clock decides the code path.** Payday logic depends on the business date and cut-off times. Set the environment's business date to a payday, and run across a cut-off.

#### Follow-up question and quick answer

> **Follow-up:** The supervisor asks how you know the simulator for the card scheme is realistic. What do you show?
>
> **Quick answer:** The calibration record: production latency histograms for the scheme interface from the last three paydays, the simulator's output distribution from the test, and the comparison within agreed tolerances. Then the refresh rule: recalibrate each quarter or after any scheme change.

> 🔗 **Go deeper:** [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) · [Q167. Uniform test data misses merchant hot rows](#perf-m04/h-q167-uniform-test-data-misses-merchant-hot-rows)

### Q170. Noisy pipeline gates miss a real regression

> **Scenario.** A retailer added Azure Load Testing to its pipelines with a fail criterion of p95 response time under 300 ms. Now one build in five fails on noise, while last month a genuine 25% checkout regression passed because it stayed under the threshold. How do you design performance gates that catch real regressions, using baselines, repeated runs, statistical comparison and server-side metrics, without blocking every release?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Your automated speed check cries wolf on one build in five, so teams learn to shrug at it, and last month it waved through a real slowdown in checkout, the page that takes the money. You pay in blocked releases and in lost orders.

**The everyday analogy:** A doctor who takes your blood pressure once, in a rushed clinic, against one fixed cut-off will send some healthy people for tests and miss the patient whose pressure has crept up 25% but still sits under the line. A good doctor takes three readings, compares them with your history and checks other signs: repeated runs, a baseline and server-side metrics. Where the analogy breaks: you can't clone a patient, but you can run the old and new build side by side in the same hour, which is a stronger test than any clinic can offer.

#### Architectural answer

**1. Root cause / core challenge**

One absolute threshold on one run is doing two jobs badly: it is an SLO backstop and a regression detector at the same time.

- **It is blind where it matters.** A criterion with no request name applies to the aggregate of all requests in the script. If checkout is 5% of requests (illustrative), a 25% checkout regression barely moves the blended p95.
- **It is too loose.** If checkout's real p95 is about 200 ms, the gate only fires on a regression above 50%.
- **It is too tight for the noise.** One build in five failing means 300 ms sits near the 80th percentile of the run-to-run spread of p95. That spread comes from shared environments, cold caches, JIT warm-up and an estimate built from few samples: 2,000 checkout samples give only 100 above the p95.

**How to prove it:** run the same commit 10 times (an A/A test). Plot p95 per named request per run. The coefficient of variation (CV) tells you the smallest regression any single-run gate can see honestly.

**2. Production architectural fix**

1. **Split the gate in two.** Keep an absolute, request-level ceiling derived from the SLO as a backstop, plus a hard error-rate criterion. Put regression detection in a separate, relative check. Switch the old blended criterion to "warn" while you gather A/A data.
2. **Cut the noise at the source.** Use a dedicated, production-shaped environment with a fixed data set and fixed SKUs. Drive an open arrival rate, not a fixed user count (see [Q166](#perf-m04/h-q166-closed-model-test-hides-on-sale-queueing)). Discard the ramp-up window in analysis. Check engine health: Learn treats an engine as healthy only while average CPU and memory stay below 75%.
3. **Compare against a baseline, not a constant.** Keep a rolling baseline of the last N good runs on main. Better still, interleave runs (baseline, candidate, baseline, candidate) in the same window, so drift in the environment cancels out. Learn's **Trends** view and **Mark baseline** help humans read this; the automated verdict needs your own step over exported results.
4. **Test statistically.** Bootstrap the ratio of candidate p95 to baseline p95 across repeated runs. Fail only when the lower bound of the 95% interval exceeds 1.10. That means "at least a 10% regression, with high confidence".
5. **Add server-side efficiency metrics.** CPU-seconds per 1,000 checkouts, SQL duration per order and allocations per request move far less than client latency. Note that Learn says fail criteria on server-side metrics **can't be set from Azure Pipelines or GitHub Actions**, only in the portal. So the pipeline queries Azure Monitor itself and computes the ratio.
6. **Tier the gates.** Use a 5-minute smoke on each pull request (catches more than 30%), repeated runs with the statistical gate on merge to main, and a soak before peak. Ambiguous results warn and start an automatic bisect; only high-confidence regressions block.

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
| Absolute SLO ceiling only | Simple; protects users | Misses any regression under the ceiling |
| Relative gate with repeats | Catches 10% regressions | 3-4 times the test minutes on main |
| Server-side efficiency ratios | Low noise; finds the tier | Needs your own Azure Monitor query step |

**Where this stops working:** when the regression you care about (say 3%) is smaller than what the noise lets you detect at a sane run count. Pre-merge gates then cost more than they save, and production canary analysis with continuous profiling wins.

**Edge cases and exceptions:**

- **Regressions that only appear under contention.** A new lock or a missing index can look flat at smoke load and explode at 70% utilisation, so the pull-request smoke passes it every time. Keep at least one merge-to-main run at the production-shaped peak rate for this class.
- **Baseline poisoning.** If a slow build slips through, a rolling baseline of "the last N good runs" quietly absorbs it, and the next build looks normal. Pin a quarterly reference baseline and alert when the rolling one drifts from it.

#### Follow-up question and quick answer

> **Follow-up:** How many repeated runs do you need to detect a 10% regression?
>
> **Quick answer:** Roughly n = 2 × (1.96 + 0.84)² × CV² ÷ 0.10² per arm. With a run-to-run CV of 8%, that is about 10 runs each, which is too expensive. So first halve the CV with a stable environment and longer steady-state windows; at 4% you need about 3 runs per arm.

> 🔗 **Go deeper:** [Computing percentiles honestly](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Q667. Five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity)

### Q171. Load generators saturate before the service

> **Scenario.** A live-streaming platform's load test targets 2 million concurrent WebSocket connections, but results flatten at 600,000 while the engine instances show 95% CPU and exhausted ephemeral ports and the service under test is barely busy. How do you prove whether the bottleneck is the generator or the system under test, and how do you distribute connections across engines and regions so the test is realistic?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** The test said the streaming service tops out at 600,000 viewers, but it was the test machines that ran out of breath, not the service. Believe it and you buy servers you don't need.

**The everyday analogy:** You want to know how many fans a cricket ground's turnstiles can admit, so you hire buses to bring a crowd. Twenty-one buses, each with a fixed number of seats, arrive, and the count stalls at the same figure every time while the gate staff stand idle. The seats are ephemeral ports and the buses are source IPs: to test the gates, you need more buses, not faster turnstiles. Where the analogy breaks: real fans trickle in, but a reconnect storm after a deploy arrives as one wave, so model both.

#### Architectural answer

**1. Root cause / core challenge**

The test measured the generator. Two ceilings meet at the same plateau:

- **Ports.** A client socket is identified by source IP, source port, destination IP and destination port. Linux's default `ip_local_port_range` is 32768 to 60999: about 28,200 ports per source IP towards one destination IP and port. Twenty-one engines with one IP each, all hitting one gateway address on 443, top out near 600,000 connections (illustrative arithmetic, but it matches the plateau). If the engines sit behind NAT, the NAT's per-IP port budget is the same kind of ceiling.
- **Threads.** JMeter-style tools hold one thread per virtual user, and Learn recommends at most 250 threads per JMeter engine. For Locust it recommends up to 500 users per engine. Two million sockets would need 8,000 or 4,000 engines. That is far beyond Azure Load Testing's maximum of **400 engine instances per test run** (1,000 concurrent engines per region per subscription).

The service being "barely busy" is the giveaway: the client, not the server, is queueing.

**How to prove it:**

1. **Scale test on the generator.** Halve the connections per engine and double the engines. If the plateau moves, the generator was the limit.
2. **Compare both sides of the wire.** Client latency rises while server-side handling time, accept-queue depth and gateway CPU stay flat.
3. **Read the client errors.** "Cannot assign requested address" (`EADDRNOTAVAIL`) and connect timeouts on the engines, with no matching server rejections.
4. **Calibrate against a null target.** Point the generator at a trivial echo server and record its own ceiling before every large run.

**2. Production architectural fix**

1. **Treat generator health as a test validity rule.** Record CPU, memory, ports in use, connect errors and event-loop lag per engine. Mark the run invalid, not failed, if any engine passes 75% CPU (Learn's health line) or its loop lag passes, say, 50 ms.
2. **Use event-loop clients for connection soak.** One asynchronous process can hold tens of thousands of mostly idle sockets. At 50,000 per VM (illustrative), 2 million needs about 40 VMs plus 30% spare. Run them as a self-hosted node pool or scale set, and keep Azure Load Testing for request-rate and message-rate tests, where its engine model fits.
3. **Widen the port space.** Give each generator several source IPs, expose several gateway frontends or ports, and widen the local port range. Each extra (source IP, destination) pair adds about 28,000 connections.
4. **Spread load the way the audience is spread.** If 45% of viewers are in Asia (illustrative), put 45% of the sockets there. Azure Load Testing can split one test across up to **5 regions**, but only against public endpoints; for private paths, run generator pools in each region yourself.
5. **Model behaviour, not just count.**
   - Ramp: 2 million over 10 minutes is about 3,300 new TLS handshakes a second.
   - Reconnect storm: 2 million in 60 seconds is about 33,000 a second, which is what really hits gateway CPU after a deploy.
   - Steady state: real heartbeat intervals, channel subscriptions and the 900,000-message reveal burst, with delivery latency measured by echoed timestamps, so clock skew doesn't lie.
6. **Guardrail.** Every big run starts with a 5-minute generator calibration; results without it are not published.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Managed Azure Load Testing engines | No fleet to run; built-in dashboards | Thread model and 400-engine cap limit socket count |
| Self-hosted event-loop fleet | Millions of sockets; any region or VNet | You own tooling, metrics and teardown |
| Multi-region generation | Realistic latency, edge and DNS steering | More quota, more coordination, public endpoints only if managed |

**Where this stops working:** when the realism you need is in the last mile (mobile networks, device CPU, carrier NAT). No cloud generator reproduces that; use real-user monitoring and a small device lab.

**Edge cases and exceptions:**

- **TIME_WAIT during reconnect tests.** A socket the client closes sits in TIME_WAIT before its port can be reused, so a reconnect-storm test runs out of ports faster than a steady one. Let the server close, or spread reconnects across more source IPs.
- **A generator that is kinder than reality.** If the client resumes TLS sessions but real devices can't after a deploy (because server ticket keys rotated), the test skips the most expensive handshakes. Turn resumption off for the cold-reconnect scenario.

#### Follow-up question and quick answer

> **Follow-up:** The generator is fixed, and now the gateway flattens at 1.4 million. How do you know it's the gateway this time?
>
> **Quick answer:** Generator health is green and the calibration run passed, so the remaining signals are server-side: accept-queue overflows, rising per-connection memory, gateway CPU or file-descriptor limits near their caps. Add gateway pods; if the plateau moves proportionally, the gateway was the limit.

> 🔗 **Go deeper:** [Worked estimate 3: live comments and WebSocket connections](#sd-numbers/h-worked-estimate-3-live-comments-and-websocket-connections) · [Deep dive 1 · Connection management at 15 million sockets](#sd-case-chat/h-deep-dive-1-connection-management-at-15-million-sockets)

### Q172. Year-round performance environment the CFO wants gone

> **Scenario.** A global retailer spends a fifth of its non-production cloud bill on a full-size performance environment that runs all year but is used for six weeks before peak, and its results still differ from production by 30%. The CFO wants it shut down. How do you decide between ephemeral full-scale environments, scaled-down models with extrapolation and testing in production, and how do you show the return on each?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** The company pays all year for a copy of its shop that it uses for six weeks, and the copy doesn't even behave like the real shop. The finance chief wants the money back; the danger is losing the only full rehearsal before the busiest weeks of the year.

**The everyday analogy:** A family that hosts one big wedding a year doesn't put up a marquee and leave it standing in the garden all year. It hires one for the weekend, built to the same plan every time. Rehearsing in a hall of a different shape (the drifting always-on environment) tells you little about where the buffet queue will form. Where the analogy breaks: marquee firms always have stock, but a region may lack your VM size on the day, hence reservations for the window.

#### Architectural answer

**1. Root cause / core challenge**

The CFO is right about the bill and wrong about the conclusion. Six weeks of use in 52 is about 12% utilisation. Worse, a full-size environment that is 30% off production is not buying fidelity either, so it fails on both cost and evidence.

The 30% gap usually comes from things size doesn't fix:

- data volume and skew, which drive index depth, plan choice and cache hit ratio;
- configuration and SKU drift, because the environment is maintained by hand;
- dependencies that are stubbed, so their latency is missing;
- generators in the wrong region, so edge and network paths differ.

**How to prove it:** replay one recorded production hour in the environment and compare per-tier service time, cache hit ratio and query plans. That decomposes the 30% into named causes.

The real question is: what decision does each test inform, and what is the cheapest evidence with a known error?

**2. Production architectural fix**

1. **Classify what you test.**
   - Linear tiers (stateless pods): capacity per pod is enough.
   - Shared constraints (database log rate, locks, partition counts, cache memory): need full scale or production.
   - Things only production has (real CDN state, third parties, user mix): need testing in production.
2. **Ephemeral full scale for shared constraints.** Build the environment from the same IaC modules and SKUs as production, with a masked data snapshot. Run it for, say, three windows a year (illustrative). The cost falls to roughly the hours used plus build time: often 15-25% of always-on (illustrative). Two catches: quota, and capacity in the region on the day. Learn's on-demand capacity reservations guarantee capacity but bill at the VM's pay-as-you-go rate whether used or not, so hold them only for the test window.
3. **Scaled-down models for continuous checks.** Measure per-unit capacity and the saturation curve of each tier, then extrapolate with a queueing model. This is valid only for linear tiers. Re-fit the model after every peak against production telemetry.
4. **Testing in production for the rest.** Use shadow traffic, synthetic orders flagged end to end, and off-peak load with abort rules (see [Q168](#perf-m04/h-q168-shadow-traffic-proves-ranking-at-three-times)).
5. **Show the return in one table, per option:**
   - running cost per year;
   - **prediction error**: test p99 against production p99 at matched load (target within 10%);
   - defects found before peak, weighted by the impact they would have had;
   - escaped performance incidents at peak.

   Express impact as lost orders per peak hour. If one hour of degraded checkout at peak loses more orders than the environment costs a year, the debate ends quickly.
6. **Governance.**
   - The CFO and CTO decide in the FinOps forum.
   - Platform engineering owns the templates.
   - SRE owns the test-in-production controls.
   - The environment's spend is tagged and shown per test campaign, so a team that asks for a full-scale run sees its cost.

**Phased rollout:**

- Quarter 1: calibrate and codify the environment.
- Quarter 2: first ephemeral run, side by side with the old environment.
- Quarter 3: retire the always-on one, keeping a small "perf-lite" slice for pipeline gates.

**3. Key trade-offs**

| Option | Fidelity | Cost | Risk |
|---|---|---|---|
| Always-on full size | Medium (drifts) | Highest | Low |
| Ephemeral full scale | High if built from production IaC | Low to medium | Capacity on the day |
| Scaled-down plus model | Good for linear tiers only | Lowest | Wrong for shared constraints |
| Testing in production | Highest | Low compute, high engineering | Customer impact if controls fail |

**Where this stops working:** when the full-scale data can't legally be copied, even masked, or the SKUs can't be obtained on demand. Holding capacity reservations all year then costs almost as much as the always-on environment, and testing in production becomes the main evidence.

**Edge cases and exceptions:**

- **Data that can't be rebuilt in a day.** Restoring and warming a multi-terabyte masked snapshot can take longer than the test window. Time the restore in quarter 1 and keep a pre-masked snapshot refreshed.
- **Defects that need days, not hours.** Memory leaks, index fragmentation and certificate or token expiry surface only in long soaks. Budget one multi-day window a year, or let production canaries cover them.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks for one number to decide on. What do you give?
>
> **Quick answer:** Cost per percentage point of prediction error removed, set against expected lost orders at peak. The always-on environment buys about 70% fidelity for its full price. An ephemeral one built from production IaC should buy 90% or more for a fraction, so it wins unless the calibration proves otherwise.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Capacity planning on Azure: methods, not magic numbers](#sd-numbers/h-capacity-planning-on-azure-methods-not-magic-numbers)

### Q173. Five tools and no comparable percentiles

> **Scenario.** A social media group's 12 brands use five load-testing tools and report different percentiles over different windows, so no two results can be compared; one brand's pass at "p95 under 1 second" measured only time to first byte. How do you set a group-wide performance testing standard for tooling, metric definitions, workload models and reporting, without disrupting the teams whose pipelines already work?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** Twelve brands each say "we're fast", but they time with different stopwatches, so nobody can compare them, and one brand's pass didn't time the whole page. Leaders end up making investment calls on numbers that don't mean the same thing.

**The everyday analogy:** Picture a railway network where one station marks a train on time when it leaves the first platform on schedule, and another when it reaches the last stop within five minutes. A train can be on time by the first rule and 40 minutes late by the second: that is time to first byte against time to last byte. A league table needs one definition, not identical clocks. Where the analogy breaks: a train arrives once, but a streamed response trickles in, so even "last byte" needs defining.

#### Architectural answer

**1. Root cause / core challenge**

Five tools are not the problem. **Undefined measurement semantics** are. The same service can honestly report 400 ms or 1.4 seconds depending on choices nobody wrote down:

- **Which clock.** JMeter's "latency" runs from just before the request to the **first** byte of the response. "Elapsed" runs to the **last** byte. The brand that passed at 1 second measured the first, so payload transfer and rendering data never counted.
- **Which window.** Averaging per-minute p95 values is not a p95. Percentiles don't average, and merging per-engine p95s has the same flaw.
- **Which requests.** Blended across all calls, or per named transaction.
- **Which load model.** A closed model hides queueing (coordinated omission); an open one exposes it.
- **What counts.** Whether warm-up is included, and whether fast failures are left in, which flatters the percentile.

**How to prove it:** run one reference service, with known behaviour, through all five tools and the current reporting. The spread of the "p95" is the size of the problem, in milliseconds, for the board.

**Worked example:** one test, two minutes (illustrative).

- Minute 1: 9,000 requests, all about 200 ms. Minute 2, during a slow spell: 1,000 requests, all about 2,000 ms.
- Average of the per-minute p95s: (200 + 2,000) ÷ 2 = 1,100 ms.
- True p95 over all 10,000: the slowest 5% is 500 requests, and all of them sit in minute 2, so the p95 is about 2,000 ms.
- The dashboard under-reports the tail by almost half.

**2. Production architectural fix**

1. **Publish a measurement contract first, tools second.**
   - Latency is client-observed time to the last byte, per named transaction. Report time to first byte separately.
   - Report p50, p95, p99 and max with sample counts, over the steady-state window only.
   - Failed requests are excluded from latency but gated through the error rate.
   - Percentiles come from raw samples or mergeable histograms, never from averaged percentiles.
2. **Standardise the workload model.** Each test declares arrival rate (open model for public endpoints), transaction mix, think time, data skew and duration, in a reviewed profile file.
3. **One result schema, many tools.** Every approved tool exports the same record into one store (for example a Log Analytics or Azure Data Explorer table), so dashboards and comparisons are tool-agnostic.
4. **A paved road, not a mandate.** Offer Azure Load Testing as the managed default, with templates, schema export and pipeline tasks. Mind one detail when mapping: its `response_time_ms` criterion supports percentiles up to p99.99, but `latency` only up to p99. Existing tools stay if they pass certification.
5. **Certify tools by calibration.** Run the reference service through each tool; it is certified when its p95 and p99 land within 5% (illustrative) of the reference.
6. **Roll out without breaking pipelines:**
   - Weeks 1-2: publish the contract and schema.
   - Weeks 3-8: adapters and **dual reporting**. Old pass/fail gates keep working, and the new metrics are reported alongside.
   - Next quarter: group reporting and launch reviews accept only contract-compliant results.
   - After that: new projects start on the paved road, and legacy tools retire when their next major upgrade falls due.
7. **Governance.**
   - A performance guild under the architecture forum owns the contract.
   - Brands own their pipelines.
   - Exceptions go into a register with an expiry date.
   - Success is measured by the share of tier-1 journeys reporting in the standard and the time to compare two brands' results, which goes from weeks to minutes.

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
| Single mandated tool | Easiest comparison | Breaks working pipelines; resentment |
| Contract plus certified tools | Comparable without disruption | Adapters and calibration to maintain |
| Dual reporting period | No pipeline breaks | Two sets of numbers for a quarter |

**Where this stops working:** when a tool can only export summary percentiles, not raw samples or histograms. Its results can't be merged or recomputed, so that tool must be replaced, not adapted.

**Edge cases and exceptions:**

- **Streamed responses.** For a feed that streams items, the last byte may arrive minutes later or never. Define the clock per transaction type, for example "time until the first 20 items are rendered".
- **Silent client retries.** A tool that retries quietly turns a failed request into a slow success, flattering the error rate. The contract must say retries are off, or that every attempt counts as its own sample.

#### Follow-up question and quick answer

> **Follow-up:** A brand says its old 1-second time-to-first-byte target was agreed with product. Do you void it?
>
> **Quick answer:** No. Keep it, relabelled as a time-to-first-byte target, and add a last-byte target alongside. The board report then compares like with like, and the brand loses nothing it agreed, only the ambiguity.

> 🔗 **Go deeper:** [Averages hide, percentiles show](#sre-kql/h-averages-hide-percentiles-show) · [Standards vs freedom: a paved road, not a cage](#ea-tech-strategy/h-standards-vs-freedom-a-paved-road-not-a-cage)

### Q174. Rate-change rush with untestable bureau APIs

> **Scenario.** A mortgage lender must prove its new platform survives a rate-change rush of eight times normal applications, but its credit-bureau and identity-verification providers forbid load tests against their APIs and rate-limit it at 200 requests a second. How do you test end-to-end capacity using simulators calibrated from production latency distributions, and what contractual and architectural evidence covers what the simulators cannot prove?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** When interest rates change, a flood of mortgage applications arrives, and the lender must prove it can cope without being allowed to test the credit-check firms it depends on. Get it wrong and applicants give up just as demand peaks.

**The everyday analogy:** A restaurant kitchen preparing for its busiest Friday depends on a fish supplier who delivers only so many crates an hour and refuses to join a rehearsal. So the chef rehearses with a stand-in who delivers on the supplier's recorded timings from past busy nights. Where the analogy breaks: on the real night every restaurant orders from the same supplier, which past timings can't show, so contracts and a second supplier still matter.

#### Architectural answer

**1. Root cause / core challenge**

There are two questions here, and only one of them is about your platform.

1. **Does the platform carry 8 times the applications?** That is testable, with simulators.
2. **Does the journey hold when the vendors cap you at 200 requests a second?** Do the arithmetic (illustrative). At 15 applications a second normally, with 2 vendor calls each, you use 30 requests a second. At 8 times, you need 240. Above 200, the vendor's limit sets throughput. The excess 40 a second becomes a backlog that grows by 144,000 calls an hour unless the design absorbs it.

There is also a correlated risk that no simulator shows. A rate change hits **every lender at once**, so the bureaus see a market-wide surge just when you need them most. Their latency at that moment is the one number you cannot measure in advance.

**2. Production architectural fix**

1. **Design for the cap before testing it.**
   - Put each vendor behind its own client-side token bucket set below the contract, say 180 requests a second, with a bulkhead and a circuit breaker.
   - Make vendor checks asynchronous: "application received" now, decision later.
   - Prioritise by stage (completing applications first, new quotes last), and reuse results within the window your contract allows.
2. **Build simulators from production, not from the vendor's documentation.** From 90 days of traces, fit per endpoint:
   - the latency distribution (p50, p90, p99 and p99.9), especially on past busy days;
   - how latency grows as you approach the rate limit;
   - the error mix: timeouts, 5xx, and 429s with `Retry-After`;
   - payload sizes, and outage episodes.
3. **Calibrate the simulators.** Replay a recorded production hour with simulators in place. Your platform's metrics must match production within 10% (illustrative) before any capacity result counts.
4. **Run the 8 times test end to end** through your real platform, with the simulators enforcing 200 requests a second. Prove three things:
   - the backlog stays bounded;
   - customer-facing p99 holds;
   - the queue drains within the promised decision time after the rush.
5. **Then stress the vendor assumption.** Rerun with the simulators at 2 and 4 times their production p99, and at half the rate limit. This tells you where your design breaks if the bureaus degrade under the market surge.
6. **Cover the rest with contract and architecture evidence:**
   - **Contract:** a committed rate, plus a pre-notified burst allowance for rate-change events; latency percentiles at that rate; capacity notification duties; assurance reports or a joint capacity exercise; incident reporting. Your jurisdiction's third-party and outsourcing rules may require some of these.
   - **Architecture:** a second bureau and identity provider for failover or split; a degraded mode, such as soft decisions with later verification where policy allows.
   - **Correctness:** low-rate contract tests in each vendor's sandbox. They prove format and behaviour, not capacity.
7. **Governance.**
   - The head of lending operations accepts the decision-time tolerance.
   - Vendor management owns the terms.
   - Architecture owns the simulators and their calibration record.
   - Risk signs off the evidence pack.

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
| Calibrated simulators | Your platform's capacity and backlog behaviour | Vendor behaviour under a market-wide surge |
| Contractual burst commitment | Vendor accountability; notice process | That the vendor will actually deliver |
| Second provider | Real capacity diversity | Cheap: it splits volume and weakens pricing |

**Where this stops working:** when the vendor's latency under the surge, not its rate limit, becomes the bottleneck and no contract will commit to it. Then only a second provider or an asynchronous journey with a longer promised decision time closes the gap.

**Edge cases and exceptions:**

- **Bursts inside an average.** A token bucket averaging 180 a second can still release far more in one second after an idle spell if the bucket is deep, and the vendor may count per second. Keep the bucket depth small, and treat `Retry-After` as a floor, not a hint.
- **Reused results expiring in the queue.** A credit result reused within its permitted window can expire while the application waits in the backlog. Check validity at decision time, and count the re-pulls in your rate budget.

#### Follow-up question and quick answer

> **Follow-up:** The bureau agrees to a one-hour joint test at 400 requests a second. How do you use that hour?
>
> **Quick answer:** Use it to calibrate, not to pass. Step the rate 100, 200, 300, 400 for 10 minutes each, record their latency distribution at each step, and feed those curves back into the simulator. Every future rehearsal then runs against measured vendor behaviour.

> 🔗 **Go deeper:** [Q169. Thirty isolated tests never cover payday](#perf-m04/h-q169-thirty-isolated-tests-never-cover-payday) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

> **Mini-challenge:** A retail group's peak sign-off pack shows checkout passing at "p99 300 ms" for a forecast of 9,000 requests a second. The small print: 3,000 virtual users with no think time, a measured 9,100 requests a second at a 330 ms average response, a p99 that is the mean of eight engines' p99s, and engines averaging 88% CPU. You are the Enterprise Architect asked to sign. What do you reject, and what should the group standard demand instead?

<details><summary>Answer</summary>

Reject all of it, for three reasons. First, the model is closed: X = N ÷ (R + Z) = 3,000 ÷ 0.33 ≈ 9,100, so throughput simply mirrors response time. If R rises to 1 second, the generator sends only 3,000 a second, backing off exactly when real shoppers would pile up, and the requests it never sent are never recorded (coordinated omission). Second, a mean of eight p99s is not a p99; percentiles must come from merged histograms or raw samples. Third, at 88% CPU the engines are past Learn's 75% health line, so the generator may be the bottleneck: the run is invalid, not passed. The standard: open arrivals at 9,000 a second plus a spike with retries, latency timed from intended start to last byte per named transaction, timeouts counted as failures, engine health as a validity rule, and one result schema so every brand's runs compare. See [Q166](#perf-m04/h-q166-closed-model-test-hides-on-sale-queueing) and [Q173](#perf-m04/h-q173-five-tools-and-no-comparable-percentiles).

</details>

## Chaos engineering and failover performance (Q175–Q182)

### Q175. Cold secondary region breaks the instant-payment deadline

> **Scenario.** A pan-European instant-payments processor's failover drill moves 6,000 TPS to the secondary region in 4 minutes, but p99 then rises from 120 ms to 3.5 seconds for 25 minutes: caches and connection pools are cold, and the secondary AKS cluster scales up from 20% capacity. Against the scheme's 10-second end-to-end limit, some payments time out. How do you make failover performance, not just failover, meet the SLO?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** When the payments system switches to its backup region, the switch itself is quick, but the backup is half asleep, so payments crawl and some miss a legal 10-second deadline. Each timeout is money in limbo and a breach the regulator can count.

**The everyday analogy:** A city's main bus depot floods, and on paper the routes move to the reserve depot in four minutes. But only a fifth of the buses there are fuelled, the engines are cold and drivers are still being phoned, so passengers wait half an hour at stops for a service that has officially moved. Where the analogy breaks: a depot can't cheaply run a few routes daily to stay warm, but a region can carry a slice of real traffic.

#### Architectural answer

**1. Root cause / core challenge**

The drill met its recovery time objective and missed the real one. Traffic moved in 4 minutes; **performance** recovered after 29.

**Capacity.** The secondary holds 20% of what it needs. At 6,000 TPS against about 1,200 TPS of capacity, utilisation is 5. The backlog grows by about 4,800 payments every second until pods and nodes arrive. The chain is HPA, then pending pods, then cluster autoscaler, then VM boot, image pull and readiness, and each link takes minutes.

**Cold state.**

- Empty caches send every read to the database just as it is busiest.
- Empty connection pools mean thousands of TLS and database handshakes at once, which can hit the server's connection limit.
- Runtime JIT and dependencies (HSM sessions, scheme gateways) warm up on live payments.

**The deadline is tighter than it looks.** Regulation (EU) 2024/886 requires funds within 10 seconds, and the SCT Inst rulebook gives the payer's PSP, the payee's PSP and the clearing mechanism **9 seconds in total**. The processor's own slice is a fraction of that, so a 3.5-second p99 means the tail breaches the budget once network and counterparties are added.

**How to prove it:** overlay pending-pod count, node count, cache hit ratio, new database connections a second and p99 on one timeline from the drill.

**2. Production architectural fix**

1. **Write a failover performance SLO.** For example: "within 5 minutes of traffic shift, p99 at most 250 ms at 6,000 TPS." Measure "time to SLO" in every drill, not only time to shift.
2. **Hold capacity, don't scale for it.** For a 10-second rail, the secondary's compute must exist before failover.
   - **Active-active:** each region carries half and is sized to take all of it.
   - **Hot standby:** set the node pool minimum to full-load size.
   - If that is too costly, keep node headroom with low-priority placeholder pods: AKS reserves PriorityClass -10 for overprovisioning pods, and real pods pre-empt them in seconds.
   - Use zonal **on-demand capacity reservations** for the node VM size so the nodes can be obtained during a regional event. They bill at pay-as-you-go rates whether used or not, and reserved-instance or savings-plan discounts apply to them.
3. **Keep the secondary warm with real traffic.** Route a steady 10-20% of read and verification traffic there (illustrative), so caches, pools, JIT and dependency sessions stay live. Set minimum pool sizes and keep-alives to the database, HSM and scheme gateways.
4. **Gate readiness on warm-up.** A pod is ready only after synthetic payments have exercised its pools and hot code paths.
5. **Admission control during the shift.** Accept up to the secondary's proven warm capacity. Reject the excess fast and explicitly, which returns funds cleanly, rather than letting it time out with an uncertain status. Drop work whose remaining deadline can't be met.
6. **Protect the database from the cold-cache storm.** Prefetch hot keys after failover, coalesce requests for the same key, and rate-limit cache refills.
7. **Guardrail.** Run a monthly drill at peak-shaped load. Fail the drill if time to SLO exceeds 5 minutes, even when the failover itself "succeeded".

**3. Key trade-offs**

| Option | Time to SLO | Cost | Notes |
|---|---|---|---|
| Cold standby, autoscale | 20-30 min | Lowest | Breaks a 10-second rail |
| Placeholder pods plus reservations | About 2-5 min | Medium | Nodes paid for; pods start fast |
| Active-active, each sized for 100% | Seconds | About double compute | Warm by construction |

**Where this stops working:** when the cold part is a shared dependency you can't pre-warm: a scheme connection or HSM partition that only goes active on failover. Compute headroom doesn't help then; the dependency needs its own active-active arrangement or a contractual warm standby.

**Edge cases and exceptions:**

- **Placeholders that real pods can't use.** Pre-emption only helps if the payment pods could have landed on the placeholder's node. A node selector, taint toleration or zone the placeholders don't share leaves payment pods pending. Give placeholders the same scheduling constraints.
- **Warm traffic that warms the wrong paths.** If the 10-20% you route is read-only, write paths, HSM signing sessions and the scheme gateway stay cold. Include a slice of synthetic end-to-end payments, not just reads.

#### Follow-up question and quick answer

> **Follow-up:** Finance won't pay for a full-size secondary. What is the minimum?
>
> **Quick answer:** Enough warm capacity to carry peak TPS through the time the autoscaler needs to catch up, plus placeholder pods and reservations for the rest. If scaling takes 8 minutes and traffic moves in 4, everything above warm capacity is rejected fast for those minutes. The business then decides whether that loss costs more than the headroom.

> 🔗 **Go deeper:** [Q954. Grey failure triggers and partial failover for payments](#sa-m20/h-q954-grey-failure-triggers-and-partial-failover-for-payments) · [Q521. Cold cache after a zonal loss floods Azure SQL](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql)

### Q176. Losing one zone overloads the other two

> **Scenario.** A fashion marketplace runs across three availability zones at 70% CPU in each. A Chaos Studio experiment that shuts down one zone's AKS node VMs leaves the other two facing 105% of their capacity: p99 climbs from 200 ms to 6 seconds, and the cluster autoscaler takes 11 minutes to add nodes. How much headroom should each zone carry, and how do you choose between static spare capacity, faster scaling and load shedding?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** The shop runs in three separate data centres within one region, each fairly busy. When one goes dark, the other two get more work than they can physically do, and pages take six seconds for eleven minutes. On a sale day, shoppers leave.

**The everyday analogy:** A toll plaza has three booths, each busy 70% of the time. Close one, and the two left must serve more cars than they can, so the queue grows every minute instead of settling. Calling in a relief operator takes eleven minutes, and the supervisor only phones once cars are already backed up, like an autoscaler acting on pending pods. Where the analogy breaks: a plaza can wave cars through free in an emergency, but your equivalent, load shedding, works only if you decided in advance what to wave through.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic: three zones at 70% is 210 units of work. Two zones must carry it, so each runs at 105%. Above 100%, the queue grows without limit, and 6-second p99 is the expected result, not an anomaly.

The rule: to survive losing one of n zones while survivors stay at or below a utilisation u_max, each zone must run at no more than **u_max × (n − 1) ÷ n**. If the p99 SLO holds up to 75% CPU (find this from the latency-versus-utilisation curve, as in [Q162](#perf-m04/h-q162-running-slot-booking-hot-breaks-its-p99)), each zone may run at 75% × 2/3 = **50%**.

The 11 minutes are also partly self-inflicted:

- The cluster autoscaler reacts to **pending pods**, not CPU, so HPA must first create pods that can't be scheduled.
- Learn notes the autoscaler **isn't zone-aware**; the scale sets choose zones. With one node pool per zone, the pool in the dead zone keeps failing to scale, and Learn says the autoscaler may then back off that pool for up to 30 minutes.
- Restrictive zone topology spread constraints can leave pods pending, because the autoscaler's simulation finds no valid node.

**How to prove it:** on one timeline, plot pending pods per zone, autoscaler events (`ScaleUp`, `FailedScaleUp`, backoff), node `Ready` times and p99.

**2. Production architectural fix**

Use all three levers, each sized for its own job.

1. **Static spare for the first 15 minutes.** Moving from 70% to 50% per zone raises compute by 70 ÷ 50 = 1.4 times. That is often too costly alone, so combine it with steps 2 and 3. For example, run at 60% per zone: survivors reach 90% before shedding.
2. **Faster scaling.**
   - Run placeholder pods at PriorityClass -10 (the value AKS reserves for overprovisioning). They hold one zone's worth of pod slots on standing nodes, and real pods pre-empt them in seconds.
   - Pre-pull images and trim start-up to cut readiness time.
   - Use one node pool per zone with `--balance-similar-node-groups`, as Learn recommends. During a zone loss, set the dead zone's pool maximum to its current count so the autoscaler doesn't waste attempts there.
   - Hold zonal capacity reservations for the node VM size in each zone. When a real zone fails, every tenant scales into the surviving zones at once.
3. **Load shedding and brownout.** Turn off non-critical work: recommendations, personalised search ranking, review widgets. Shedding 15% of load, with zones at 60%, gives survivors 90% × 0.85 = about 77%: inside the SLO.
4. **Retest the right way.** In Chaos Studio Workspaces, the **Compute Zone Down** Scenario targets the node scale sets. Scope it to the cluster's `MC_` infrastructure resource group, and note it doesn't cover node pools created by node auto-provisioning. Run it with production-shaped load, and pass only if p99 stays within SLO for the whole run.

| Per-zone steady state | Survivors after loss | With 15% shed | Extra compute vs today |
|---|---|---|---|
| 70% | 105% | 89% | None |
| 60% | 90% | 77% | About 17% |
| 50% | 75% | 64% | About 40% |

**3. Key trade-offs**

- **Static spare:** instant and predictable, but you pay for idle capacity all year.
- **Faster scaling:** cheaper, but it fails exactly when the region is short of capacity during a real zone outage, unless reservations back it.
- **Shedding:** nearly free, but it needs product agreement on what turns off, and it must be tested or it won't fire.
- A 60% steady state plus placeholder pods plus brownout is usually the cheapest mix that holds p99.

**Where this stops working:** when the bottleneck is a stateful tier that can't add capacity in minutes, such as a zone-redundant database already near its limit. Pod headroom won't help; that tier needs its own N+1 sizing.

**Edge cases and exceptions:**

- **Stateful pods on zonal disks.** A pod on a locally redundant (zonal) managed disk can't reschedule into another zone, because the disk attaches only in its own zone; zone-redundant disks can follow. Such replicas must already exist in every zone.
- **Batch jobs grab the headroom first.** Pods at default priority also pre-empt placeholders, so a batch job can take the spare slots before checkout needs them. Run batch on separate pools, or give it a priority below checkout's and above -10 so checkout can still evict it.

#### Follow-up question and quick answer

> **Follow-up:** Zone losses are rare. Why not accept the 11 minutes and save the headroom?
>
> **Quick answer:** Price it. Expected loss is the chance of a zone event in peak hours times 11 minutes of near-total checkout failure, plus the real-outage case where the autoscaler can't get nodes at all. If that is smaller than the cost of 60% plus placeholder pods, accept it, and write the acceptance down with an owner. In practice, the peak-season answer is usually to buy the headroom for those weeks only.

> 🔗 **Go deeper:** [5. NAP NodePool and headroom](#k8s-autoscaling/h-5-nap-nodepool-and-headroom) · [Q956. Zone shutdown chaos misses grey failure](#sa-m20/h-q956-zone-shutdown-chaos-misses-grey-failure)

### Q177. Write-region failover moves European writes abroad

> **Scenario.** A social network writes posts to Cosmos DB in one write region with two read regions. A drill that forces a write-region failover pauses writes for over a minute, then European users' p99 write latency rises from 15 ms to 180 ms because the new write region is in North America. How do you design the drill, the failover priority order and the write topology so a failover keeps post latency within the feed SLO?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** The social network saves every new post in one place. A drill moved that place to North America, so for a minute nobody could post, and afterwards Europeans' posts took twelve times longer to save.

**The everyday analogy:** Imagine every parcel in town must be franked at one post office. Its closure plan says "use the next office on the list", and the list, written years ago, names an office across the ocean, so every parcel now crosses the sea to be stamped and comes back. Where the analogy breaks: with multi-region writes you can frank at two offices at once, which is exactly why you need a conflict policy.

#### Architectural answer

**1. Root cause / core challenge**

Three separate facts combine here.

- **Single-write accounts send every write to the one write region**, whatever the SDK's preferred-region list says. Once the write region moves to North America, every European post pays a transatlantic round trip plus retries. That is where 15 ms becomes 180 ms.
- **The priority order chose North America.** The read region with the next-highest failover priority becomes the write region. Nobody ranked by where the writers are.
- **The drill flattered reality.** Taking a region offline (forced failover) paused writes for about a minute. In a real outage, Learn warns that **service-managed failover can take an hour or more** to be declared and triggered. Writes are unavailable until then, unless you force it yourself or use per-partition automatic failover.

**How to prove it:** SDK diagnostics show the contacted region for every write. Split p99 write latency by client geography and by contacted region before, during and after the drill.

**Worked example:** where 15 ms becomes 180 ms (illustrative except the two p99s).

| Step | Before failover | After failover to North America |
|---|---|---|
| Client to write region | In-region, a few ms | About 80 ms round trip across the Atlantic |
| Commit and acknowledge | About 10 ms | About 10 ms |
| One retry after a timeout or throttle, near the tail | Rare | Another full round trip |
| p99 write latency | 15 ms | About 180 ms |

The pause costs too: at 2,000 posts a second (illustrative), a 60-second write pause is 120,000 posts that failed or waited.

**2. Production architectural fix**

1. **Fix the priority order now.** Add a second European region and give it failover priority 1. Europe-to-Europe failover keeps the round trip short. The cost is one more replicated region's RU/s and storage.
2. **Choose the write topology by the SLO.**
   - **Per-partition automatic failover (PPAF).** It fails over only the affected partitions, typically within about 3 minutes. The Cosmos DB team announced it GA in June 2026, included in the Business Critical tier; check the current Learn page, which may still say preview.
   - **Multi-region writes.** Europe and North America each write locally. Learn says there is no expected downtime in multi-write configurations when SDKs have `ApplicationRegions` or `PreferredRegions` set. Learn's reliability guide ties multiple write regions to the Business Critical tier. Strong consistency isn't available, and conflicts need a policy.
   - **Geo-homed accounts.** A European account and a North American account, each with local failover. This also simplifies residency, at the price of cross-account fan-out for global feeds.
3. **Make conflicts cheap if you choose multi-write.** Posts are append-only with unique IDs, so they rarely conflict. Likes and counters need merge-friendly designs, such as per-region counters summed on read, rather than last-writer-wins.
4. **Design the drill as an experiment.**
   - **Steady state:** production-shaped write load from Azure Load Testing engines in Europe and North America.
   - **Hypothesis:** European p99 post latency stays at or below 25 ms (illustrative feed SLO) within 2 minutes of the fault, with zero lost acknowledged posts.
   - **Fault:** the Chaos Studio Workspaces **Offline region** Action on the account, or a forced failover. Learn's drill advice is to disable service-managed failover first, force the failover, monitor, then fail back and re-enable it.
   - **Abort:** error rate above 2%, or European p99 above 500 ms for 3 minutes.
   - **Measure:** write-unavailable seconds, p99 by geography, session-token read-your-writes failures, and replication lag.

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
| Single write, EU priority 1 | Near in-region | One more region; write pause remains |
| Single write plus PPAF | Near in-region; about 3 min partial pause | Business Critical tier |
| Multi-region writes | Local always; no planned pause | Business Critical tier; conflict policy; no strong consistency |

**Where this stops working:** when the business needs a global, strongly consistent order of writes, such as a single unique-username registry. Multi-write can't give that, so that one container stays single-write with a pause, while posts go multi-write.

**Edge cases and exceptions:**

- **Read-your-writes right after failover.** A read can reach a region that hasn't yet caught up with the user's session, so the SDK waits or retries elsewhere, and the user briefly can't see their own post. Track it in the drill, and show an optimistic local copy.
- **A new client per request.** Apps that create an SDK client per request repeat the account-metadata lookup and stretch the pause. Use one client per process.

#### Follow-up question and quick answer

> **Follow-up:** With multi-region writes, what happens to a European post if West Europe fails mid-write?
>
> **Quick answer:** The client gets an error or timeout and the SDK retries in the next preferred region. If the original write was acknowledged but not yet replicated, it may surface later through the conflict feed when the region returns. So posts need idempotent IDs, and a job must reconcile the conflict feed.

> 🔗 **Go deeper:** [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) · [Q682. Multi-region writes or failover for an EU CRM](#sa-m14/h-q682-multi-region-writes-or-failover-for-an-eu-crm)

### Q178. Resilience testing evidence for 400 bank services

> **Scenario.** An EU banking group must show under DORA that its critical payment and card services withstand severe but plausible disruption, yet only 12 of its 400 services have ever been tested under fault, and none measured throughput while degraded. How do you build a group-wide resilience testing programme that ranks services by business impact, measures latency and throughput under fault, and produces evidence supervisors will accept?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** The bank must convince its regulator that payments and cards keep working when things break, but it has tested only a handful of systems that way and never checked how much work they do while damaged. Without evidence, the bank finds its gaps during a real outage.

**The everyday analogy:** Imagine an office tower of 400 floors where only 12 have ever held a fire drill, all at 7 a.m. with the floors empty. The fire officer wants to know how long the stairs take with everyone on them, and which floors must clear first. Where the analogy breaks: a fire is roughly the same event on every floor, while bank services fail in different shapes (slow rather than dead), so the scenario library matters as much as coverage.

#### Architectural answer

**1. Root cause / core challenge**

DORA has applied since 17 January 2025, and it asks for more than "we survived a failover".

- **Article 24(6):** non-micro entities must test all ICT systems and applications supporting critical or important functions at least yearly.
- **Article 25(1):** the list of tests includes scenario-based, performance and end-to-end testing.
- **Article 11(6):** response and recovery plans are tested at least yearly, including switchovers between primary infrastructure and redundant capacity.
- **Article 24(4) and 24(5):** testers must be independent, internal or external, and every issue found must be prioritised, classified and remedied, with internal validation that it is fixed.

Twelve tested services out of 400, with no degraded-throughput data, fails on coverage and on substance. The hidden problem is that "tested" has no shared meaning. A pod restart and a region switchover under peak load both count as one tick today.

**How to prove the gap:** map each critical or important function to its services and dependencies, then mark each one with its last test date, scenario and whether throughput was measured under fault.

**Worked example:** coverage today is 12 ÷ 400 = 3% of services. If tier 0 is 50 services (illustrative, mid-range of 40-60) and each needs four scenarios a year (zone loss, region switchover, dependency slowdown, third-party outage), that is 200 runs a year, about four a week. One central team can't run that alone, which is why product teams run their own tests on a shared platform.

**2. Production architectural fix**

1. **Rank by business impact.** Run a business impact analysis per critical or important function: payments, card authorisation, ATM, online banking. Use tracing and the CMDB to find every service and shared dependency on each path: DNS, identity, HSM, mainframe, card scheme links. Typically 40-60 services land in tier 0 (illustrative), and the shared dependencies often matter more than any single application.
2. **Turn "withstand" into numbers per function.** For example: card authorisation keeps at least 95% of peak TPS with p99 at most 300 ms during a zone loss, and recovers to SLO within 10 minutes of a region switchover (illustrative). Tie these to the bank's impact tolerances.
3. **Build a severe-but-plausible scenario library:**
   - zone loss and region evacuation;
   - a dependency slowing down, which is grey failure, not a clean outage;
   - loss of an ExpressRoute circuit or HSM partition;
   - a third-party processor outage;
   - cyber isolation of a segment;
   - restore after data corruption.
4. **Always test under load.** Chaos Studio Workspaces Scenarios combine Actions with Azure Load Testing start and stop, for example the "DB Failover Under Load" template. Every run records the same measures: throughput retained, p99 during the fault, time to detect, time to SLO, and data loss.
5. **Make the evidence pack automatic.** Workspaces produce a Scenario report (Actions, timing, status). Learn is explicit that it documents what ran, not whether the application passed, so join it to your telemetry. Each pack holds:
   - the plan, hypothesis and approvals;
   - the tester's independence statement;
   - results against tolerance;
   - findings with owners and dates, and the retest result.

   Store packs immutably and link them to the critical-function map.
6. **Roll out in waves.**
   - Quarter 1: the 12 tested services plus the shared dependencies, in a production-like environment.
   - Quarters 2-3: all of tier 0, with at least one controlled production test per function a year.
   - Quarter 4: tier 1.

   A central resilience platform team provides Workspaces per domain, load profiles and dashboards; product teams run their own tests.
7. **Governance.**
   - The management body approves the programme.
   - The second-line risk function challenges scenarios and tolerances.
   - Internal audit checks the evidence.
   - A monthly operational-resilience forum tracks coverage, findings that are overdue, and retest pass rates.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Production-like environment first | Safe; fast coverage | Supervisors will ask how it maps to production |
| Controlled production tests | Highest credibility | Change control, customer-impact safeguards |
| Central platform, team-run tests | Scales to 400 services | Platform team funding; teams must learn the practice |

**Where this stops working:** for tests that would really move money or customer data, such as an actual switchover of a live card scheme link. Those need scheme-coordinated exercises and tabletop evidence, not injected faults.

**Edge cases and exceptions:**

- **A shared dependency tested through one door.** An HSM or DNS fault tested only through card authorisation says little about ATM or online banking on the same dependency. File the evidence against the dependency and every critical function above it.
- **Third parties you can't inject faults into.** You can simulate a processor outage at your boundary (block egress, inject errors at the gateway) but not test their side. Pair it with the provider's own test evidence, and make sure your contract gives you the right to see it.

#### Follow-up question and quick answer

> **Follow-up:** A supervisor asks why a passing test with p99 at 280 ms during a zone loss proves anything, when production traffic is higher in December.
>
> **Quick answer:** It proves nothing unless the load was peak-shaped. That is why every run records the arrival rate as a fraction of the forecast peak, and tier 0 runs at 100% or more of it. Show the load curve beside the latency curve in the evidence pack.

> 🔗 **Go deeper:** [Q998. DORA reporting, privilege and blameless review after a payments outage](#sa-m20/h-q998-dora-reporting-privilege-and-blameless-review-after-a-payments-outage) · [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)

### Q179. Backup payment provider throttles at a third

> **Scenario.** A global retailer routes card payments through two providers, assuming either can take all traffic. A chaos test that disables one shows the other throttling at 1,800 authorisations a second against a 4,500 peak and asking for a week's notice to raise the limit. How do you turn multi-provider failover into a governed capacity commitment, with regular tests, contract terms and weighted routing, rather than a line on an architecture diagram?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** The shop assumed that if one card-payment company failed, the other would take every payment, but the backup can handle only 40% of the busiest rush. On a peak day that turns away more than half of paying customers until the first provider recovers.

**The everyday analogy:** It is the space-saver spare tyre. It sits in the boot, the checklist says "spare: yes", and only when you fit it on a dark motorway do you read the lower speed limit printed on its side. Where the analogy breaks: you can't negotiate with a tyre, but you can with a provider; a full-size spare is a contract term, and the provider will price it.

#### Architectural answer

**1. Root cause / core challenge**

The diagram promised redundancy that nobody contracted for. The arithmetic: 1,800 out of 4,500 is 40%. At peak, a full failover rejects 2,700 authorisations every second: 60% of payments lost while the other provider is down.

It happened for predictable reasons:

- The provider sized your merchant limit for the share it normally sees, not for your worst day.
- A week's notice means the capacity is a **commercial** commitment. No circuit breaker can create it.
- The failure is correlated. If the primary provider has a market-wide outage, every merchant fails over to the same few backups at once, so even a raised limit is shared capacity.

**2. Production architectural fix**

1. **Write the capacity into the contract.** Each provider commits to carry 100% of your forecast peak plus growth margin: 5,500 a second by next peak, at 20% margin (illustrative). Add:
   - latency percentiles at that rate;
   - failover with no notice;
   - a pre-notified peak calendar;
   - quarterly test rights;
   - service credits if the committed rate isn't delivered.

   Expect providers to ask for volume commitments in return. That is the price of the insurance.
2. **Route by weight in steady state.** Run, say, 60/40 or 50/50 instead of 100/0. Both providers' limits, fraud models, issuer relationships and connection pools stay warm. Approval-rate differences show up in normal data, not during an incident. Route within the contracted ceilings using client-side token buckets per provider.
3. **Control admission during a failover.** When one provider is down, admit up to the survivor's committed rate. Queue briefly for retries. Steer the excess to alternatives: wallets, stored-credential flows on the same provider, or "pay on confirmation" for low-risk orders. Never let retries hammer a throttled provider.
4. **Test it regularly, in production.** Run a quarterly progressive shift: 10% then 50% then 100% to each provider for 15 minutes off-peak, then a peak-shaped rehearsal before the season. Sandbox environments don't carry production limits, so only production shifts are evidence.
5. **Check diversity down the stack.** Two providers sharing an acquirer, a tokenisation vault or a cloud region are one provider during that dependency's outage.
6. **Run it as a capacity register:**

| Provider | Committed rate | Observed peak share | Headroom | Last 100% test | Contract renewal |
|---|---|---|---|---|---|
| A | 5,500 a second | 2,700 | 2,800 | 2026-10 | 2027-06 |
| B | 1,800, to raise | 1,800 | 0 | 2026-11 | 2027-03 |

   (Illustrative figures.)

**Governance and who decides:**

- The payments product owner holds the risk.
- Procurement negotiates the terms.
- Architecture owns routing and tests.
- Finance accepts the cost of volume commitments, weighed against revenue at risk.
- A pre-peak readiness review signs off the register; any provider whose headroom is below 100% of peak needs an exec-approved exception.

**Measure success** by headroom against peak per provider, failover test pass rate, and approval rate and p99 at 100% share.

**3. Key trade-offs**

- **Weighted split:** warm and honest, but it may lose volume-tier pricing with each provider.
- **Contractual burst capacity:** may carry a minimum volume or a fee, which is still cheaper than losing 60% of payments for an hour.
- **Alternative payment methods:** a cheap overflow, but conversion is lower and only some customers can use them.
- **A third provider:** smaller commitments each, at the cost of more integration and reconciliation work.

**Where this stops working:** when the shared failure point sits below both providers, such as a card scheme or issuer processor outage. No provider contract helps there; only stand-in rules and graceful customer messaging do.

**Edge cases and exceptions:**

- **Stored cards that can't move.** Cards tokenised in provider A's vault often can't be charged through provider B without the customer re-entering details, unless you hold network tokens or a portable vault. That stored-credential share can't fail over at all today.
- **Double authorisations.** A request that timed out at provider A may still have been authorised; retrying at B places a second hold on the customer's card. Send a unique merchant reference per attempt, and void the orphan at A.

#### Follow-up question and quick answer

> **Follow-up:** The provider offers "best efforts" to scale within an hour instead of a committed rate. Accept?
>
> **Quick answer:** Only for the growth margin, not the base. Best efforts during a market-wide event means you queue behind every other merchant. The committed rate must cover 100% of peak; best efforts can cover the forecast error on top.

> 🔗 **Go deeper:** [Q953. Active-active, warm standby or pilot light per capability](#sa-m20/h-q953-active-active-warm-standby-or-pilot-light-per-capability) · [Fail closed vs fail open](#azure-production/h-fail-closed-vs-fail-open)

### Q180. Losing one fraud-scoring replica breaks the budget

> **Scenario.** A card issuer's fraud model runs on three GPU-backed AKS pods per region, scoring 6,000 authorisations a second within a 50 ms slice of a 150 ms budget. A chaos experiment that kills one pod sends p99 to 400 ms as queues build on the other two, and authorisations time out into the card scheme's stand-in processing. How do you size for losing a replica, and when do you fall back to a cheaper model?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** A card issuer's fraud checker runs on three machines, and losing one makes the other two so slow that card payments miss their deadline. The card network then decides with cruder rules, letting fraud through or declining good customers.

**The everyday analogy:** Airport security has three scanner lanes, each nearly full. One scanner breaks, and the queues at the other two grow every minute, because passengers arrive faster than two lanes can clear them. A good supervisor doesn't wait for a new scanner; once the queue passes a set length, she sends people through a quicker hand-held check. Where the analogy breaks: the airport fast lane is only for low-risk travellers, while the fallback model scores everyone, so its thresholds must be stricter, not looser.

#### Architectural answer

**1. Root cause / core challenge**

Three replicas mean losing one is a **33% capacity loss**. Normally each pod scores 2,000 a second. After the kill, each must score 3,000.

Suppose a pod's ceiling is about 2,500 a second (illustrative: 80% utilised at normal load). The survivors are then at 120% utilisation, and each queue grows by 500 requests every second:

- after 1 second, a new request waits 500 ÷ 2,500 = 200 ms;
- after 2 seconds, it waits 400 ms.

The 50 ms slice is gone within the first second. Authorisations then miss the scheme's response window and go to **stand-in processing**, where the scheme decides on the issuer's behalf using simpler parameters.

The autoscaler cannot rescue this. A GPU replacement needs a node, drivers and a model load measured in minutes, while the budget is milliseconds. **Headroom here must be static.**

**How to prove it:** on one timeline, plot per-pod queue depth, batch size, GPU utilisation and the scoring p99 against authorisation timeouts.

**2. Production architectural fix**

1. **Size for N+1 per region, using the slice.** Pods needed = ceil(λ ÷ (u_max × μ)) + k, where k is the replicas you can lose at once. With λ = 6,000, μ = 2,500 and u_max = 70% (where p99 still fits in 50 ms; find it by load test), that is ceil(3.43) + 1 = **5 pods**.

   If pods spread across 3 zones and you must survive a zone loss, k is the largest per-zone count. Six pods at two per zone is safer than five.
2. **Prefer more, smaller replicas.** Six smaller GPU slices (or smaller GPU SKUs) instead of three large ones cut the loss from one pod from 33% to 17%. Check that batching efficiency survives the split.
3. **Bound the queue.** Cap each pod's queue at μ × 20 ms, which is 50 requests at 2,500 a second. Anything beyond waits too long to fit the slice, so it should be rejected at once, not queued.
4. **Fall back by deadline, not by failure.** Propagate the remaining budget with each request. If estimated queue wait plus inference exceeds what's left of the 50 ms, score with a cheaper model immediately:
   - a CPU gradient-boosted model distilled from the GPU model, running in about 5 ms (illustrative);
   - or a rules engine with tighter thresholds.

   A slightly weaker score in 10 ms beats a timeout that hands the decision to stand-in.
5. **Govern the fallback model like any other model.**
   - Fraud strategy and model risk sign off its measured precision and recall.
   - They set the stricter decline and step-up thresholds it uses.
   - Its rate is an SLI: alert when more than 1% of traffic is on fallback for 5 minutes.
6. **Prove it monthly.** In a chaos test, kill one pod under peak-shaped load. Pass only if:
   - p99 scoring latency stays at or below 50 ms;
   - the fallback rate stays below the agreed ceiling;
   - no stand-in is triggered.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| N+1 GPU replicas | Full model quality through a pod loss | 33-67% more GPU, idle most of the year |
| Smaller, more replicas | Smaller loss per failure | Possibly lower batching efficiency |
| Deadline-based fallback model | No stand-in; cheap | Weaker fraud detection while active |

**Where this stops working:** when a whole region's GPU pool is lost, or a model bug affects every replica at once. Fallback is then not an exception path but the primary path for hours, and its fraud-loss cost must be budgeted like a business risk.

**Edge cases and exceptions:**

- **GPU memory, not compute, sets the ceiling.** Survivors that take bigger batches to keep up can exceed GPU memory or push each batch past the 50 ms slice. Cap batch size by latency, and measure μ at that cap.
- **Deadlines carried as clock times.** If the remaining budget travels as an absolute timestamp, a 20 ms clock skew between services eats 40% of the slice. Propagate the remaining milliseconds as a duration instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not hedge each scoring request to two pods to protect the tail?
>
> **Quick answer:** Hedging fixes slow outliers, not capacity loss. When one pod is gone, the survivors are already over capacity, and hedges add load exactly when there is none to spare. Hedge only below a utilisation threshold, and rely on headroom and fallback for losses.

> 🔗 **Go deeper:** [Formula: queue time and end-to-end latency](#sre-async-tracing/h-formula-queue-time-and-end-to-end-latency) · [Q94. GPU model-load cold start and a locked environment](#sa-m02/h-q94-gpu-model-load-cold-start-and-a-locked-environment)

### Q181. Region evacuation capacity that was never funded

> **Scenario.** A social platform runs active-active in three regions at 60% of capacity each and assumes it can evacuate any one of them. A game day shows the survivors would need 90%, traffic moves in about a minute while AKS and Cosmos DB scaling takes 10 to 20 minutes, and two shared services were never in the plan. How do you set a group-wide evacuation-capacity standard and fund the headroom across 80 teams?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** The platform promised that if one of its three regions went dark, the other two would carry everyone, but nobody paid for the spare capacity, and two shared services were missing from the plan. In a real outage, users everywhere would see slow feeds or errors.

**The everyday analogy:** In a housing colony, every family agrees that if one block floods in the monsoon, its residents will move in with the other two. But every flat is already 60% full, nobody bought spare mattresses because each family assumed another would, and nobody remembered that the colony's only water pump sits in the block most likely to flood. Where the analogy breaks: families can squeeze in for a night, but servers above 100% don't squeeze, they queue, and latency grows without limit.

#### Architectural answer

**1. Root cause / core challenge**

The evacuation plan is an unfunded promise.

**The arithmetic.** Three regions at 60% is 180 units, and two survivors at 90% each. To keep survivors at, say, 70% (where p99 holds), each region may run at only 70% × 2/3, or about **47%**. That is 28% more capacity than today.

**The timing gap.** Traffic moves in about a minute; AKS and Cosmos DB scaling take 10-20. For that window, survivors run hot or shed load. Cosmos DB has a particular trap. Raising RU/s within the current physical partitions (10,000 RU/s each) is instant, but going beyond needs partition splits that typically take **4-6 hours**, according to Learn. An autoscale maximum set too low cannot be fixed during an evacuation.

**The hidden dependencies.** Two shared services were never in the plan, because the plan was built from team declarations, not from traces.

**Why it went unfunded.** Each of 80 teams would pay for headroom that protects the whole platform, so each team under-buys it.

**2. Production architectural fix**

1. **Publish an evacuation-capacity standard per tier.**
   - **Tier 1:** survive the loss of any one region at forecast peak with p99 inside SLO, using pre-provisioned capacity for the first 20 minutes.
   - **Tier 2:** survive it in degraded mode.
   - **Tier 3:** may be switched off during an evacuation.

   Each service declares its evacuation requirement in vCPU and RU/s per region. Each Cosmos DB container's instant maximum throughput must cover its evacuation load.
2. **Lower the bill before funding it.**
   - **Brownout:** defined degraded modes, such as no recommendations or lower video bitrates, cut evacuation load by 15-25% (illustrative).
   - **Pre-emptible capacity:** batch and machine-learning jobs in surviving regions are evicted on evacuation, so their capacity becomes headroom. If 20% of each region runs pre-emptible work, much of the 28% is already paid for.
   - **Cheap headroom in Cosmos DB:** with autoscale you pay for the RU/s actually reached each hour, subject to the minimum; check current pricing. So a high, pre-split maximum costs far less than idle nodes.
   - **Reserved nodes:** for AKS, keep placeholder pods plus zonal capacity reservations for the gap the steps above can't cover. Reservations bill at pay-as-you-go rates whether used or not, but reserved-instance and savings-plan discounts apply.
3. **Fund it centrally, then allocate.** Treat headroom as a platform insurance premium in a central resilience budget, allocated by tier. Show it back to teams as a resilience surcharge on unit cost per 1,000 requests, so the cost is visible without each team deciding alone whether to buy it.
4. **Find the dependencies from traces.** Build the evacuation dependency map from distributed traces and network flows, and require every shared service to meet the tier of its most critical consumer.
5. **Prove it in stages.**
   - Quarter 1: inventory, dependency map, Cosmos DB maximum throughput fixes.
   - Quarter 2: tier 1 headroom and brownout switches.
   - Quarter 3: evacuate the smallest region off-peak.
   - Quarter 4: a peak-shaped evacuation game day.

**Governance and measurement:**

- The CTO and CFO approve the standard and budget in the architecture and risk forum.
- The platform team owns the mechanisms.
- Each team owns its declaration.
- Success is measured by the share of tier 1 services meeting the standard, the unfunded gap (vCPU and RU/s per region, trending to zero), and time to SLO after evacuation in game days.

**3. Key trade-offs**

| Lever | Cost | Risk |
|---|---|---|
| Static headroom at 47% | About 28% more steady compute | Lowest |
| Pre-emptible batch as headroom | Batch delayed during evacuations | Batch owners must accept eviction |
| Brownout modes | Feature loss for minutes to hours | Must be tested or they fail |
| Autoscale only | Cheapest | 10-20 min overload; region shortages |

**Where this stops working:** when the whole region is short of capacity during a real regional event, because every tenant evacuates into the same survivors. Only capacity you already hold, reserved or running, counts then; anything you plan to scale into may not exist.

**Edge cases and exceptions:**

- **Uneven regions.** If one region carries 45% of traffic because it hosts the largest market, losing it loads the survivors more than the two-thirds formula says. Size every pair of survivors for the loss of the largest region.
- **Data residency blocks evacuation.** Users whose data must stay in a jurisdiction can't be moved to a region outside it. For them the standard is zone resilience in-region plus a degraded mode, not cross-region evacuation.

#### Follow-up question and quick answer

> **Follow-up:** A team argues its service is stateless and scales in 2 minutes, so it needs no headroom. Agree?
>
> **Quick answer:** Only if its 2 minutes are proven under a real evacuation: nodes obtainable, images cached, dependencies warm. Even then, 2 minutes at 90% utilisation can breach p99. So the standard accepts "proven scale time at most 2 minutes, plus brownout" as an alternative to headroom, verified in the game day.

> 🔗 **Go deeper:** [A region-evacuation runbook (outline)](#sd-multi-region/h-a-region-evacuation-runbook-outline) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q182. Game-day findings that never get fixed

> **Scenario.** A marketplace group's quarterly game days across 25 teams have produced 140 findings, such as checkout losing 40% of its throughput when the search cluster slows, but only 15 have been fixed because they compete with feature work. How do you turn chaos results into a governed resilience backlog with measured throughput and recovery targets, owners and funding, and how do you show the board that the risk is falling?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** Teams keep running fire drills on the shop's systems and writing down what broke, but almost none of the problems get fixed, because they lose every priority argument to features. The board can't tell whether risk is falling.

**The everyday analogy:** Think of an annual car inspection that lists "advisories": tyres near the legal limit, a weeping brake hose. Nothing forces a fix, so the list grows until the car fails on a wet motorway. The cure is to price each advisory, give it to a mechanic with a date, and cross it off only after the next inspection confirms it. Where the analogy breaks: a car has one owner, but a finding like checkout-versus-search has two, which is why ownership goes to the team whose code must change.

#### Architectural answer

**1. Root cause / core challenge**

Fifteen of 140 is an 11% fix rate. That is not laziness. The findings lose every prioritisation meeting because they arrive in the wrong currency:

- **No number.** A feature carries a revenue estimate; a finding carries a sentence.
- **No owner or date.** Findings land on a shared wiki, not in a team backlog.
- **No funding.** Fixes compete with features inside each team's fixed capacity.
- **No closure test.** "Fixed" means a ticket closed, not a game day passed.

Many findings also cross team lines. "Checkout loses 40% when search slows" is fixed in checkout's code (a synchronous dependency it shouldn't have), but caused by search. So neither team owns it.

**2. Production architectural fix**

1. **Price each finding in lost orders.** Expected annual loss = how often the trigger occurs × how long it lasts × throughput lost × orders a minute.

   For example (illustrative): search slowdowns happen 6 times a year for 30 minutes. At 40% of 2,000 orders a minute, that is 6 × 30 × 800 = **144,000 orders a year at risk**. Use incident history for frequency. Express everything in orders or orders a minute, which every leader understands.
2. **Set resilience targets per journey**, so findings are judged against a standard. For example: "checkout keeps at least 90% of throughput when any non-critical dependency degrades, and returns to SLO within 5 minutes of the dependency recovering."
3. **Use one finding format and one backlog.** Each finding records:
   - the scenario and the measured result against target;
   - the expected annual loss and the fix options with effort;
   - the owner (the team whose code must change) and a due date by severity: severity 1 in 30 days, severity 2 in 90 (illustrative).

   Findings live in the owning team's backlog, with a group-wide view on top.
4. **Fund it two ways.**
   - Each team reserves a fixed share of capacity for reliability work, for example 15% (illustrative).
   - A central resilience fund pays for cross-team fixes and shared patterns: timeout budgets, bulkheads, fallbacks.

   When a journey misses its resilience target and the severity 1 fix is overdue, that team's feature releases pause until it is fixed or an executive signs an exception. This is the error-budget logic applied to resilience.
5. **Close only on retest.** A finding closes when its game-day scenario reruns under load and passes. Fix classes, not instances: one "no synchronous calls to non-critical dependencies on the checkout path" standard can close a dozen findings.
6. **Show the board falling risk:**
   - **residual risk:** expected annual lost orders from open findings, as a burndown line;
   - share of tier 1 journeys passing their resilience targets under fault;
   - median age of open severity 1 findings, and the retest pass rate;
   - incidents matching an already-known finding: the "we knew" count, which should fall to zero.

**Governance:**

- A monthly resilience review, chaired by the CTO with product leaders, decides trade-offs and exceptions.
- The quarterly board risk committee sees the trend, not the list.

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
| Lost-orders pricing | Findings compete fairly with features | Frequency estimates are rough; review them quarterly |
| Release pause on overdue severity 1 | Fixes actually happen | Product friction; needs executive backing |
| Retest to close | Risk curve is real | Game-day capacity must grow with the backlog |

**Where this stops working:** when findings are architectural (for example, the search and checkout coupling needs a redesign taking quarters). A backlog and a release pause can't fund those. They need a named programme in the annual plan with its own budget, tracked on the same risk curve.

**Edge cases and exceptions:**

- **Triggers that have never happened.** A region loss with no incident history prices at zero expected loss and never gets fixed. Use provider or industry history, and set a minimum severity for tier 1 journeys.
- **Fixes that move the bottleneck.** Decoupling checkout from search can expose the next weakest dependency, so the old scenario passes while a new one fails. On retest, rerun the journey's full scenario set, not just the one finding's.

#### Follow-up question and quick answer

> **Follow-up:** The board asks for one number. Which?
>
> **Quick answer:** Residual expected lost orders a year from open findings, with last quarter's figure beside it. It falls only when fixes pass a retest, so it can't be improved by closing tickets.

> 🔗 **Go deeper:** [Action items that actually close](#sre-postmortems-chaos/h-action-items-that-actually-close) · [GameDays](#sre-postmortems-chaos/h-gamedays)

> **Mini-challenge:** A card issuer's authorisation service runs 12 pods, four in each of three zones, each good for 1,000 authorisations a second, against a peak of 8,400. Step tests show p99 holds up to 80% utilisation. Design A grows to six pods per zone. Design B keeps four per zone, tunes the autoscaler to add pods in two minutes, and hedges slow calls to a second pod. Which survives losing a zone at peak, and why?

<details><summary>Answer</summary>

Today each pod runs at 8,400 ÷ 12,000 = 70%. Lose a zone and eight pods face 8,400 ÷ 8,000 = 105%. Under Design B, each pod's queue grows by 50 requests a second, so after 10 seconds a new authorisation waits 500 ÷ 1,000 = 0.5 seconds; a two-minute autoscaler is an eternity. Hedging makes it worse, adding load when there is none to spare. Design A follows the zone rule: each zone may run at u_max × (n − 1) ÷ n = 80% × 2/3 ≈ 53%, which needs 15,750 a second of capacity, so 18 pods to keep zones even. They run at 46.7%, and the surviving twelve at 70%, under the knee. That costs 1.5 times the pods. If that is too dear, 15 pods leave survivors at 84%, so pair them with placeholder pods and answer the overflow fast from the issuer's fallback rules rather than letting it queue. See [Q176](#perf-m04/h-q176-losing-one-zone-overloads-the-other-two) and [Q180](#perf-m04/h-q180-losing-one-fraud-scoring-replica-breaks-the-budget).

</details>

## Enterprise performance baselines, SLOs and budgets (Q183–Q191)

### Q183. Nine hundred APIs with no shared definition of fast

> **Scenario.** A conglomerate with banking, retail and media divisions runs 900 APIs and has no shared definition of fast: teams quote averages, p95 or p99 over different windows, and the board's quarterly report is all green while customer complaints about slowness rose 30%. How do you define an enterprise performance baseline, with standard SLIs, percentiles, windows and tiers by business criticality, and roll it out without a two-year programme?

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** Nine hundred teams each mark their own homework with a different ruler, so the board sees green while customers wait. Complaints are up 30%, nobody owns the slowness, and the board is steering by numbers that measure nothing customers feel.

**The everyday analogy:** In a hospital A&E, triage, X-ray, the lab and the consultant each report their own average wait, all inside target. The patient still sits there for six hours: the time between departments belongs to nobody, and the patient who hits two slow steps vanishes into every average. Where the analogy breaks: hospital waits simply add up, but percentiles don't, so you must measure the journey's p99 directly.

#### Architectural answer

**1. Root cause / core challenge**

The board is green because every team answers a different question, and none of them is the customer's.

- **Averages hide the tail.** If 98% of calls take 80 ms and 2% take 3 seconds, the mean is about 140 ms and looks healthy. A customer journey that makes ten such calls hits at least one 3-second wait 18% of the time (1 − 0.98^10).
- **Long windows dilute incidents.** A p95 over 24 hours ignores the slowest 72 minutes' worth of requests. A 40-minute evening slowdown can vanish inside it.
- **Measurement sits in the wrong place.** Teams time their own handler, after the request has queued in a gateway or a pool. The customer's wait is in nobody's number.
- **Percentiles can't be rolled up.** You can't average 900 p99s into a board figure, so the report counts "APIs meeting their own target", which is green by construction.

**How to prove it:** take the five journeys with the most complaints. From edge access logs (Front Door logs time per request; its platform metrics give only average, minimum and maximum, so use the logs), compute the hourly share of requests slower than 1 second and overlay the complaint count. Put the teams' reported numbers for the same journeys next to it. That gap is the business case.

**2. Production architectural fix**

1. **One SLI definition.** A latency SLI is *good events ÷ valid events*, where good means "succeeded within threshold T". Measure it at the outermost point the group controls (edge or API gateway), per route and per journey. A ratio adds up across APIs and time windows; a percentile doesn't. Report p50, p95 and p99 for diagnosis only, always computed from histograms and never averaged.
2. **One instrument.** Mandate OpenTelemetry's stable `http.server.request.duration` histogram (unit seconds, with `http.route`, `http.request.method` and `http.response.status_code`). Its advisory buckets include 0.1, 0.25, 0.5, 1 and 2.5 s. Put every tier threshold on a bucket boundary so the good count is exact, not interpolated.
3. **Tiers by business criticality, not by team** (illustrative values):

   | Tier | Examples | Threshold T | Target, rolling 28 days |
   |---|---|---|---|
   | 1 Money and orders | payments, checkout, trades | 500 ms | 99.5% |
   | 2 Customer reads | balances, search, catalogue, playback start | 1 s | 99% |
   | 3 Internal and partner | reporting, back office | 2.5 s | 95% |

   A division may tighten its tier but never loosen it. Streaming and batch APIs get freshness or throughput SLIs as tier extensions.
4. **Standard windows.** The SLO is a rolling 28 days. Alerts use multi-window burn rates (for example 5 minutes with 1 hour). The board sees a monthly good-event ratio and budget burned per journey: at most 30 lines, journeys rather than APIs.
5. **Ninety days, not two years:**
   - **Weeks 1–4:** measure the top 30 journeys from edge and gateway logs. That needs no team effort and replaces the green board straight away.
   - **Weeks 5–8:** tier all 900 APIs from the service catalogue. The business owner picks the tier, and Tier 2 is the default when nobody answers.
   - **Weeks 9–12:** the platform team adds the histogram to service templates and gateway policies, and teams adopt it on their next release. Existing team dashboards stay; only the number reported upwards changes.
6. **Governance.** The architecture board owns a one-page, versioned standard. The platform team owns the measurement pipeline. Each division CTO owns tier assignments and answers for budget burn. Success is two numbers: the share of complaint-heavy journeys inside their SLO, and the correlation between SLO burn and complaints, which should now be strong.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Edge measurement first | Instant coverage; the customer's view | Can't attribute to a service until traces follow |
| Threshold ratio over percentile | Aggregates across APIs and windows | Thresholds need a yearly review |
| Three tiers only | Comparable across divisions | Edge cases ask for exceptions; give them expiry dates |

**Where this stops working:** journeys dominated by client rendering or mobile networks. A server-side SLI can be green while users wait, so those journeys need real-user metrics as their tier SLI.

**Edge cases and exceptions:**

- **Low-volume routes.** A partner API with 40 calls a day makes about 1,120 calls in 28 days, so a 99.5% target allows five or six slow ones; one bad afternoon burns the lot. Set a minimum volume for SLO reporting and fold smaller routes into their journey.
- **Teams that override the buckets.** A service that registers its own boundaries (say 0.3 and 0.75 s) turns the good count for a 500 ms threshold back into an interpolated estimate. Put the bucket set in the versioned standard and reject non-conforming histograms in the pipeline.

#### Follow-up question and quick answer

> **Follow-up:** The retail division says its own p99 target is already met. Why should it accept yours?
>
> **Quick answer:** It keeps its target as an internal objective. The group number is measured at the edge and is the only one reported upwards. If both are green and complaints still rise, the gap is the queueing between the edge and the service, and the edge SLI was built to expose exactly that.

> 🔗 **Go deeper:** [The latency SLI is a threshold, not an average](#sre-slos/h-the-latency-sli-is-a-threshold-not-an-average) · [Computing percentiles honestly](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Q187. Four hundred small regressions slow the feed](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed)

### Q184. Per-service p99 targets miss checkout budget

> **Scenario.** A marketplace's checkout must respond within 800 ms at p99 and calls 11 services, five of them in series. Each team was told to keep its own p99 under 150 ms and all comply, yet end-to-end p99 is 1.9 seconds. Why do per-service percentiles not add up, and how do you allocate a latency budget across serial calls, parallel calls and fan-out so the end-to-end target holds?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Every team kept its promise, yet checkout is more than twice as slow as it should be at the slow end. The customer waits for all of them in a row, plus the gaps between them, at the very moment they were about to pay.

**The everyday analogy:** Think of a visa office where your file passes five counters in order while six more clerks check things on the side. Each clerk is quick 99 times in 100, yet with eleven touching your file, about one applicant in ten meets someone having a slow moment, and the walk between counters was never in anyone's figures. Where the analogy breaks: in software a caller that times out and retries can push the same file through a counter twice, making the wait longer, not shorter.

#### Architectural answer

**1. Root cause / core challenge**

Three effects stack up.

- **The budget was oversubscribed on day one.** Five serial calls at 150 ms each is 750 ms, which leaves 50 ms for the edge, gateway, network hops, serialisation and the six other calls.
- **Tails compound.** If each of the 11 calls independently exceeds its own p99 1% of the time, then 1 − 0.99^11 ≈ 10.5% of checkouts hit at least one call beyond that call's p99. So checkout's p99 is governed by each service's **p99.9** or so (0.99^(1/11) ≈ 0.9991). A team's 150 ms p99 says nothing about its p99.9, which may well be 600 ms.
- **The gaps aren't owned.** Each team measures server-side. Client connection-pool waits, retries (a 150 ms timeout plus one retry costs over 300 ms), gateway queueing and cross-zone hops fall between the spans.

**How to prove it:** take the slowest 1% of checkout traces and break each into critical-path segments. For every call, compare the caller's client span with the callee's server span: the difference is network, pool wait and retries. Expect a few calls at their p99.9 plus gap time, not one slow service.

**2. Production architectural fix**

1. **Draw the critical path.** Serial calls add. A parallel group costs its slowest member. A fan-out costs the maximum of N, which grows with N (see [Q192](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50)).
2. **Budget at the percentile that matters.** For a path of k calls, set each component's target at about p(100 − 1/k): p99.9 here. Summing component p99.9 values gives a safe upper bound for the path. An illustrative 800 ms allocation:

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

3. **Shorten the serial chain.** Starting the parallel group alongside pricing, rather than after it, makes it cost max(pricing, group) instead of the sum. Loyalty points and recommendations don't decide whether the order succeeds, so they move after the response. The critical path drops from 5 serial calls plus a group to 5 calls with an overlapped group. Shortening the chain is the strongest lever, because it removes both mean and tail.
4. **Propagate deadlines.** The gateway stamps an absolute deadline (gRPC deadlines, or a header for HTTP). Each hop sets its timeout to the remaining budget minus its own expected work. A hop doesn't retry when the remaining budget is below the callee's p95. Retries happen once, at one layer, and only for idempotent calls.
5. **Make optional calls optional.** Promotions gets a hard 90 ms deadline and a fallback (no discount shown, applied at confirmation). Only mandatory calls hold the response.
6. **Guardrails.**
   - Record each dependency's p99.9 from the **caller's** client span, so the gaps count.
   - Keep the budget table in the service catalogue next to each dependency's owner.
   - Run a peak-load test that fails if checkout p99 exceeds 800 ms or any segment exceeds its allocation by 20%.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| p99.9 component targets | The end-to-end p99 actually holds | Teams need far more samples and headroom |
| Moving work after the response | Removes whole hops | Eventual consistency; failures need compensation |
| Deadline propagation | No wasted work after the caller has given up | Library changes in every service |

**Where this stops working:** when one serial dependency, such as an external card scheme, has a p99.9 larger than its whole slice. No allocation fixes that. Change the product promise instead: accept the order and confirm payment asynchronously.

**Edge cases and exceptions:**

- **Calls that are slow together.** The 1 − 0.99^11 maths assumes independence. A shared database or a noisy neighbour makes several calls slow at once: fewer checkouts are slow than predicted, but those are much slower. Correlate slow segments within the same trace and isolate the shared cause rather than retuning budgets.
- **Clock skew in absolute deadlines.** A host whose clock runs 200 ms fast thinks every request is already late and refuses work. Send a remaining duration on the wire (gRPC's own wire format does this) and convert it to a local deadline on arrival.

#### Follow-up question and quick answer

> **Follow-up:** The pricing team says a p99.9 target triples its cost. Do you insist?
>
> **Quick answer:** The target applies only to the call on checkout's critical path. Pricing can serve it from a per-basket cache computed when items are added, which is cheap. If it still can't meet it, price the gap: checkout revenue per millisecond against the cost of headroom.

> 🔗 **Go deeper:** [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos) · [Q232. Mobile BFF fan-out with deadlines and partial responses](#sa-m05/h-q232-mobile-bff-fan-out-with-deadlines-and-partial-responses)

### Q185. Market data p99.99 jitter costs members fills

> **Scenario.** A trading venue's market-data gateway publishes 2 million messages a second with a p99 of 40 microseconds, but members complain about p99.99 spikes of 3 milliseconds that cost them fills. Its SLO covers only p99 over one-minute windows. How do you define SLOs that capture the tail members care about, measure it accurately at microsecond resolution, and decide which sources of jitter to engineer out first?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** The price feed is fast nearly all the time, but now and then it freezes for a few thousandths of a second. The freezes land just as prices move, when trading firms race each other, so members lose trades they should have won. The venue's report can't see them, so it says all is well.

**The everyday analogy:** At a motorway toll plaza on a bank-holiday Friday, one barrier sticks for half a minute just as a coach convoy arrives. The daily average barely moves, but every car in that lane, at the busiest moment, is late. Where the analogy breaks: drivers can see a jam and switch lanes, while a member on one feed sees nothing until the late prices arrive, already stale.

#### Architectural answer

**1. Root cause / core challenge**

The SLO watches a quantile that can't see the problem, over a window that dilutes it.

- **Scale.** One minute is 120 million messages. A p99 ignores the slowest 1.2 million. A 3 ms stall delays everything queued behind it, roughly 6,000 messages at 2 million a second, which is 0.005% of the minute: invisible to the p99.
- **Correlation with value.** Stalls are not random. They cluster when message rates burst, after a price move, which is exactly when members are racing for fills. So a p99.99 over the whole day understates the harm in the seconds that matter.
- **The measurement itself is suspect.** If the gateway timestamps in software after it dequeues a message, a stall also delays the timestamp, so the stall is under-recorded (coordinated omission). Histogram buckets of 1 ms can't resolve a 40 µs p99 at all.

**How to prove it:** capture hardware timestamps at the ingress and egress NICs (or from a timestamping network tap) and compute wire-to-wire latency per message. Then line each spike over 1 ms up against per-core counters for the same instant: context switches, interrupts, page faults, GC or allocation events, and the inbound packet rate.

**2. Production architectural fix**

1. **Redefine the SLOs around members' experience** (illustrative numbers):
   - Wire-to-wire p99 ≤ 50 µs and p99.99 ≤ 250 µs, evaluated in **1-second windows**, with the worst window reported per session.
   - At most N messages over 1 ms per trading day, published to members.
   - The same SLIs computed separately for the busiest 1% of seconds, where fills are decided.
2. **Measure at microsecond resolution.**
   - Record into HdrHistogram: recording is a constant-cost operation, and precision is set by significant digits (3 digits keeps error within 0.1%).
   - Write one histogram per second and merge them for any window. Never average percentiles.
   - For synthetic probes, use `recordValueWithExpectedInterval()` so stalls are back-filled rather than omitted.
   - Take both timestamps from the same PTP-disciplined NIC clock, so clock error doesn't masquerade as jitter.
3. **Rank jitter sources with a spike ledger.** For every spike over 1 ms, record what else happened in that millisecond. After a week, sort causes by total messages delayed and fix in that order. Typical sources, roughly in the order they are usually found:
   - scheduler preemption and timer ticks on hot cores;
   - interrupts, including NIC interrupt coalescing, landing on the publishing core;
   - allocation and GC in managed code on the hot path;
   - page faults on first touch, and remote NUMA memory;
   - CPU frequency and idle-state transitions;
   - synchronous logging and periodic housekeeping tasks.
4. **Engineer them out, cheapest first:**
   - Pin hot threads to dedicated cores. Use `nohz_full` adaptive ticks for those cores; the kernel docs note that interrupts and other tasks must also be bound elsewhere for it to help.
   - Steer NIC interrupts to housekeeping cores and busy-poll the receive queue.
   - Pre-fault and lock memory, and keep each thread's memory on its own NUMA node.
   - Make the hot path allocation-free, and log through a lock-free ring buffer drained by another core.
   - Fix CPU frequency and disable deep idle states on hot cores.
5. **Guardrail.** Replay a recorded peak day in pre-production. The gate fails on p99.99 in the worst second, not on the daily p99.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Dedicated, isolated cores | Removes most scheduler jitter | Fewer cores left for throughput |
| Busy polling | No interrupt latency | Cores at 100% use; power and heat |
| 1-second SLO windows | Sees bursts | More data to store; noisier alerts |

**Where this stops working:** once the host is clean, the remaining tail sits in switch buffers during microbursts or in members' own stacks. Further host tuning buys nothing; the next levers are network design (multicast, buffer tuning) and publishing the measurements so members can see where their delay arises.

**Edge cases and exceptions:**

- **The burst after the stall.** When the gateway unblocks, it drains about 6,000 queued messages as fast as it can. The burst can overflow a member's receive buffer or a switch queue, so members see gaps while the gateway's p99.99 looks fine. Pace the drain, and track loss and gap-fill requests alongside latency.
- **Clock events posing as spikes.** If PTP loses lock and the clock is stepped, one message can show a negative or enormous latency. Reject samples outside physical bounds and count them separately, so no fake 3 ms spike enters the SLO.

#### Follow-up question and quick answer

> **Follow-up:** Why not just publish the maximum latency?
>
> **Quick answer:** The maximum is a single sample, usually a one-off such as a failover, so it can't be tracked as a trend or used to compare one day with the next. Use p99.99 per second plus a count of messages over 1 ms as the SLO, and keep the maximum as a diagnostic that triggers a spike-ledger entry.

> 🔗 **Go deeper:** [Computing percentiles honestly](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Tier 3: matching, risk latency and settlement](#fin-interview-tier3)

### Q186. Latency SLOs versus regulatory impact tolerances

> **Scenario.** A UK bank has set impact tolerances for its important business services, such as a maximum tolerable disruption to payments, while its engineering SLO says 99.95% of payments complete within 2 seconds. A supervisor asks how the two relate when payments slow to 30 seconds without failing for three hours. How do you connect latency SLOs, error budgets and impact tolerances into one framework that triggers action before the tolerance is breached?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** Payments kept working but took 30 seconds instead of 2 for three hours. Customers gave up, tried again and paid twice, yet the regulator's yardstick, as the bank wrote it, may show nothing happened at all.

**The everyday analogy:** Think of a commuter railway that counts disruption only when trains are cancelled. One morning the signals fail safe and every train crawls at walking pace for three hours. Where the analogy breaks: passengers on a slow train can get off and take a bus, but payment customers who give up press the button again, so a slow payment system also gets more traffic and duplicates, which slows it further.

#### Architectural answer

**1. Root cause / core challenge**

The two instruments work at different altitudes, and nothing links them.

- **The SLO is a statistic.** At an illustrative 100 payments a second, 30 days is about 259 million payments, and a 0.05% budget allows about 130,000 slow ones. Three hours at 30 seconds makes 1.08 million payments slow: about eight months of budget gone in an afternoon. The SLO did notice; it reports it as a monthly percentage.
- **The impact tolerance is a duration.** The FCA defines it as the maximum tolerable level of disruption to an important business service, measured by a length of time plus any other relevant metrics. Firms had to be able to stay within tolerance under severe but plausible scenarios by 31 March 2025.
- **The gap the supervisor is probing:** if the bank's definition of "disrupted" means "payments failing", three hours of 30-second payments never starts the tolerance clock. Customers abandon payments, retry and create duplicates, and the bank's own definition says nothing happened.

**How to prove it:** take the last slow-but-up incident and replay its per-minute latency against the written definition of disruption. If the tolerance clock would not have started, the framework has a hole.

**2. Production architectural fix**

1. **Define "disrupted" in measurable latency terms.** For each important business service, a minute is *disrupted* when more than X% of payments in it fail or take longer than a harm threshold (for example 10 seconds, set from customer and scheme impact, not engineering comfort). The impact tolerance then counts disrupted minutes, continuously, alongside supplementary metrics such as customers and value affected.
2. **Keep the SLO as the early tripwire.** 2 seconds marks "good"; 10 seconds marks "disrupted". Multi-window burn-rate alerts on the 2-second SLO page within minutes. Here the burn rate is 2,000 times sustainable (100% slow against a 0.05% budget), far past a typical 14.4 fast-burn threshold.
3. **Join them with an escalation ladder keyed to tolerance consumed:**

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

4. **Pre-authorise the degraded modes.** Shedding bulk or scheduled payments to protect immediate ones, or switching to a secondary route, must be decided in advance by the accountable executive. Deciding it at minute 90 is too late.
5. **Test the grey failure.** Add "slow but not failing" scenarios (a database at 20 times normal latency, a slow downstream scheme) to the scenario testing the rules already require. Record time-to-detect, time-to-playbook and disrupted minutes as evidence.
6. **Ownership and reporting:**
   - The accountable executive for operational resilience owns the tolerance and the ladder.
   - Engineering owns the SLOs and burn alerts.
   - The resilience team owns the mapping between them and reports quarterly to the board risk committee: disrupted minutes per service, tolerance headroom, and scenario results.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Latency in the "disrupted" definition | Catches grey failure | More incidents count against the tolerance |
| Ladder keyed to tolerance consumed | Action before breach | Playbooks need rehearsal |
| Pre-authorised shedding | Fast decisions | Some customers delayed on purpose |

**Where this stops working:** when the slowdown is in a payment scheme or a counterparty you don't control. The tolerance still counts, so the framework needs dependency SLIs and an alternative channel, not just internal levers.

**Edge cases and exceptions:**

- **Disruption that flickers.** If the slowdown comes and goes, minute by minute, a clock that resets at every good minute never reaches tolerance. Decide in advance how gaps count (for example, an episode ends only after 30 clean minutes, illustrative).
- **A small cohort with big harm.** A slowdown that hits one corporate client's payroll file can stay under X% of all payments while that client misses its cut-off. Give the supplementary metrics (value and customers affected) their own triggers on the ladder, not just a line in the report.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the impact tolerance at 2 seconds, so it matches the SLO?
>
> **Quick answer:** The tolerance marks intolerable harm to customers or the market. Set it at 2 seconds and every blip becomes a regulatory breach, which destroys the signal. The SLO sits well inside it as the early warning, so action starts long before the tolerance is at risk.

> 🔗 **Go deeper:** [Latency SLOs burn too](#sre-burn-rate/h-latency-slos-burn-too) · [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [Q191. Core ledger SaaS with no latency terms](#perf-m04/h-q191-core-ledger-saas-with-no-latency-terms)

### Q187. Four hundred small regressions slow the feed

> **Scenario.** A social network's 200 teams all have latency SLOs, but missed budgets carry no consequences, and p99 feed load time has crept from 900 ms to 1.6 seconds in a year through 400 small regressions, none large enough to trip any alert. How do you design an enterprise latency budget policy that catches slow creep, assigns ownership of the shared budget and trades feature velocity against performance?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** The feed got 78% slower in a year, one tiny change at a time, and no team broke its own rules. Users feel all of it: fewer posts seen, less time in the app.

**The everyday analogy:** It's a joint family's electricity bill. Everyone leaves one more charger, set-top box or fan on standby; each adds a few watts nobody would notice, and a year later the bill is up 78%. The fix is a meter and an allowance per room, and a rule that a new gadget needs an old one switched off. Where the analogy breaks: a meter reads the same every day, but a benchmark wobbles run to run, so a 2 ms gadget shows only after many repeats.

#### Architectural answer

**1. Root cause / core challenge**

This is a commons problem with a measurement problem inside it.

- **Each change is below the noise.** 700 ms across 400 changes averages 1.75 ms each. If run-to-run p99 noise in a pipeline test is 5%, about 45 ms at 900 ms, no single change can ever fail a gate. Anomaly alerts compare with the recent past, so a slow drift becomes the new normal.
- **The feed budget has no owner.** Feed load time is the sum of many teams' critical-path contributions. Each team's SLO measures its own service, so all 200 can stay green while the feed gets 78% slower.
- **No consequence means no trade.** Without a price on milliseconds, every feature that adds 2 ms is free to the team shipping it and paid for by everyone.

**How to prove it:** use trace critical-path attribution to split today's p99 feed load by owning team, and compare it with the same split a year ago. The deltas form a ledger. Usually 15 to 20 teams account for most of the growth, and some of the growth is demand (bigger feeds), not code.

**2. Production architectural fix**

1. **Make the shared budget explicit.** Name the feed product owner as owner of the end-to-end budget. Allocate it as per-team millisecond allowances on the critical path, starting from today's measured split and ratcheting towards the target, for example 1.6 s to 1.1 s over three quarters (illustrative).
2. **Measure creep where it is detectable.**
   - **Controlled benchmark:** a nightly replay of fixed, recorded traffic on fixed hardware, repeated enough times that a 1–2 ms shift is statistically detectable (compare distributions, not single p99s).
   - **Production ledger:** weekly critical-path attribution with traffic-mix normalisation, so demand changes aren't billed to teams (see [Q189](#perf-m04/h-q189-baselines-that-flag-saturdays-and-miss-tuesdays)).
3. **Account for every change, even small ones.** Each release records its benchmark delta in milliseconds and CPU per request, even when it isn't significant. Deltas accumulate against the team's allowance. Creep becomes a running total instead of 400 invisible events.
4. **Attach consequences through an error-budget-style policy for latency:**
   - Within allowance: ship freely.
   - Over allowance: features that add critical-path work need an offsetting saving or a time-boxed exception signed by the feed owner.
   - Over allowance for two consecutive months: the team spends a fixed share of capacity, for example 20% (illustrative), on payback until it is back inside.
5. **Price milliseconds so velocity can be traded.** Use latency-injection experiments (see [Q190](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim)) to convert milliseconds into engagement. A feature may spend 10 ms if its measured engagement gain is worth more than those 10 ms. That turns a quarrel into arithmetic.
6. **Governance and rollout.**
   - A monthly performance council chaired by the feed product owner and a principal engineer reviews the ledger, approves exceptions and resets allowances.
   - Start with the three biggest surfaces (feed, profile, search), then add surfaces quarterly.
   - The platform team owns the benchmark harness and the attribution pipeline; product teams own their allowances.
   - Success: p99 feed load back to the target, no release with an unmeasured delta, and exceptions closed on time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Per-team allowances | Clear ownership | Attribution disputes; needs good traces |
| Benchmark on every release | Catches 1–2 ms changes | Dedicated hardware and pipeline time |
| Payback capacity | Real consequence | Slower features while a team is over |

**Where this stops working:** when growth is demand, not code: more posts per feed, larger social graphs, richer media. The ledger will show it, and the fix is architectural (precomputed candidates, smaller payloads), not a policy on teams.

**Edge cases and exceptions:**

- **Creep hidden behind a parallel branch.** Milliseconds add only on the critical path, so a branch running alongside a slower one can grow for months at no visible cost. When the slower branch is optimised, all that debt surfaces at once. Track every branch's slack in the ledger, not only its critical-path share.
- **A big win that funds many losses.** A team that saves 30 ms with a cache can then ship 15 small regressions against its allowance, and lose the lot in a cache-miss storm. Record savings and costs as separate lines, and benchmark the allowance with a cold cache too.

#### Follow-up question and quick answer

> **Follow-up:** Won't teams game the benchmark by optimising for the replay?
>
> **Quick answer:** The benchmark is the early warning; the production critical-path ledger is the record of truth. Spot-check with canary comparisons in production. A team that looks clean in the replay but grows in the ledger gets reviewed.

> 🔗 **Go deeper:** [The error budget policy: freeze rules, release gating and exceptions](#sre-slos/h-the-error-budget-policy-freeze-rules-release-gating-and-exceptions) · [Exceptions with an expiry date](#ea-governance/h-exceptions-with-an-expiry-date)

### Q188. Fast servers and slow first frames

> **Scenario.** A short-video app's server p99 is 120 ms, but real-user monitoring shows a p75 time to first frame of 3.8 seconds on low-end Android phones in the markets where most new users join, and day-one retention there is half the global rate. How do you set end-to-end performance budgets covering network, CDN, payload size and device, and which server and delivery changes buy the most time?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** The servers answer in a blink, yet a new user on a cheap phone stares at a blank screen for nearly four seconds before the first video plays. Most of the wait is the phone waking up and repeated trips over a slow network, and those users leave on day one at twice the usual rate.

**The everyday analogy:** On a Friday night the chef plates your dish in two minutes, but the waiter crosses a crowded room separately for the menu, the water, the cutlery and your order. Inlining the manifest is one trip with everything. Where the analogy breaks: every trip across a restaurant costs about the same, but a mobile round trip in one market can cost several times one on office Wi-Fi, so budgets are set per cohort.

#### Architectural answer

**1. Root cause / core challenge**

The server is about 3% of the wait. Time to first frame on a low-end phone over a high-latency mobile network is a chain of **serial round trips** plus **bytes** plus **device work**. Illustratively, with a 200 ms round-trip time and about 3 Mbit/s of usable bandwidth:

| Stage | Illustrative today |
|---|---|
| Cold start to first request (process, runtime, DI, SDKs) | 1,200 ms |
| DNS, TCP and TLS to the API host | 600 ms (3 round trips) |
| Feed API call | 350 ms (1 round trip, 120 ms server, payload) |
| Manifest and init segment, on a second host | 600 ms (new connection plus 2 round trips) |
| First media segment | 800 ms (a 300 KB segment) |
| Decode and render | 250 ms |

That totals 3.8 seconds. Removing the entire 120 ms of server time would save 3%. Round trips and bytes dominate, and each extra hostname adds another connection set-up.

**How to prove it:** instrument the client. Record spans from process start through each stage to the first rendered frame. Android's time to initial display gives the app-start portion. Tag each record with device class, network type and market, and compare p75 and p90 by cohort, not global averages.

**2. Production architectural fix**

1. **Set an end-to-end budget per cohort.** For example, p75 time to first frame ≤ 1.5 s on the low-end reference device class in target markets (illustrative), split as app start 600 ms, network set-up 200 ms, feed 250 ms, first segment 300 ms, render 150 ms. Each slice has an owner: the app team, the edge and delivery team, the feed API team, the media team.
2. **Remove round trips (usually the biggest win):**
   - Pre-connect to the API and media hosts at process start, and consolidate them onto as few hostnames as possible so one HTTP/2 connection carries everything.
   - Use TLS 1.3 with session resumption. Use HTTP/3 only if your edge supports it; check the current docs for your CDN.
   - **Inline the first video's manifest and first-segment URL in the feed response**, so the player starts without another request.
   - Prefetch the first segment of the first two videos while the UI composes.
3. **Shrink the first bytes:**
   - On cold start, begin at the lowest bitrate rung and step up after playback starts.
   - Use short first segments (1–2 seconds).
   - Show a poster frame immediately.
   - Choose codecs the target phones decode in hardware. Check device support, because a newer codec decoded in software is slower, not faster.
4. **Make the edge do its job.** Push first segments of trending videos to points of presence that serve those markets, with an origin shield behind them. Track Front Door's byte hit ratio by endpoint, and the client-side time spent on first-segment fetches. A cache miss to a distant origin can cost more than the whole server budget.
5. **Cut app start.** Ship Baseline Profiles (Android's docs cite about 30% faster code execution from first launch), defer non-essential SDK initialisation, and lazy-load modules.
6. **Guardrails.** A device lab of low-end reference phones runs each release on throttled network profiles. The release gate is p75 time to first frame against budget. A real-user dashboard by market sits next to day-one retention.

**Which changes buy the most:** inlining the manifest and pre-connecting (roughly 600–900 ms), a lower starting bitrate with shorter segments (about 500 ms), edge pre-positioning (removes miss penalties), then app start. Server optimisation comes last.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Prefetching first segments | Instant playback | Wasted data on swiped-past videos; cap it on metered networks |
| Low starting bitrate | Fast start | Lower quality for the first seconds |
| Fewer hostnames | Fewer handshakes | Less freedom to split traffic between providers |

**Where this stops working:** on very poor networks, byte reduction hits a quality floor. Then prefetch on Wi-Fi, or offer a lite mode with a cached first feed.

**Edge cases and exceptions:**

- **Warm starts flatter the number.** A user returning within minutes may hit a live process and a resumed TLS session, so first frame arrives far sooner. Blending them in drags p75 down while new users suffer as before. Tag start type on every record and budget cold start separately.
- **Consent screens and third-party SDKs.** A consent dialogue or an analytics SDK initialised before the feed can add a second that sits in nobody's slice. Give third-party initialisation its own slice and owner, and defer it until after first frame where law and contract allow.

#### Follow-up question and quick answer

> **Follow-up:** Product insists new users must see HD from the first frame. What do you say?
>
> **Quick answer:** Run it as an A/B test: HD start against low-rung start that steps up within a few seconds, measured on day-one retention in the target markets. The data, not taste, decides, and on these networks a fast start usually wins.

> 🔗 **Go deeper:** [How adaptive bitrate playback actually works](#sd-case-video/h-deep-dive-4-how-adaptive-bitrate-playback-actually-works) · [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) · [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see)

### Q189. Baselines that flag Saturdays and miss Tuesdays

> **Scenario.** A grocery retailer's dynamic latency baselines flag its Saturday-morning peak as an anomaly every week, yet missed a 35% p99 regression that shipped on a quiet Tuesday night and ran for nine days. How do you build performance baselines that account for weekly seasonality, release markers and traffic mix, and how do you tell a genuine regression from a change in demand?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** The alarm cries wolf every Saturday, so people stop listening, and when a real wolf arrived on a quiet Tuesday it stayed silent. Shoppers had a slower site for nine days, and the business paid twice: wasted attention and lost orders.

**The everyday analogy:** Think of a post office at Diwali. The postmaster's "unusual queue" alarm rings every festival week, when the place is simply busy. Meanwhile a new franking machine, installed on a quiet Tuesday, adds a minute to every parcel, and everyone blames the season. The right question was "how long does one parcel take?", not "is the queue long?". Where the analogy breaks: the postmaster can time one parcel with a stopwatch, but one request at 2 a.m. is pure noise, so software needs many samples or a side-by-side canary.

#### Architectural answer

**1. Root cause / core challenge**

Both failures come from one design: the baseline asks "is this number unusual for this time?" when the question that matters is "did a change make the same work slower?"

- **Saturday false positives.** Azure Monitor dynamic thresholds start from 10 days of history and learn hourly or daily patterns. They need **at least three weeks** of history to detect weekly seasonality, and some patterns may not be detected at all. A rule that is recreated or edited, or a metric series that is new, never gets there. Saturday's traffic mix is also genuinely different (bigger baskets, more slot-booking calls), so a blended p99 rises for honest reasons.
- **The Tuesday miss.** At night, volume is low, a p99 over a few hundred requests is noisy, and the bands are wide. Learn also notes that thresholds are calculated from the last 10 days and that slow behaviour changes probably won't trigger an alert. After nine days, the regression *is* the baseline.
- **No release context.** Nothing compared the hours after the deploy with comparable hours before it.

**How to prove it:** plot p99 per endpoint hourly over five weeks with deployment annotations overlaid. Next to it, plot server-side work per request (CPU milliseconds, database calls). The Tuesday release shows a step in work per request at flat load. Saturday shows a load and mix change with flat work per request.

**Worked example:** take the follow-up's illustrative figures: a p99 of 300 ms that rose 35% to 405 ms. With thresholds computed from the last 10 days, the regression takes over the history:

| Days since release | Slow days in the 10-day history | What the threshold learns |
|---|---|---|
| 1 | 1 of 10 | Mostly 300 ms, but noisy night hours keep the band wide |
| 9 | 9 of 10 | 405 ms is now normal |

At night a p99 over an illustrative 300 requests is just the third-slowest request, so a real 35% shift hides in the wobble.

**2. Production architectural fix**

1. **Model the week explicitly.** Use hour-of-week baselines (168 one-hour bins) learned from at least five weeks, per endpoint, not per service. In KQL, `series_decompose_anomalies` accepts the season length in bins, so a weekly period on 1-hour bins is 168:

```kusto
// shape only - check table and column names in your workspace
AppRequests
| where TimeGenerated > ago(35d) and Name == "POST /slots/book"
| make-series p99 = percentile(DurationMs, 99) default = 0
    on TimeGenerated step 1h
| extend (flag, score, baseline) =
    series_decompose_anomalies(p99, 2.5, 168, "linefit")
```

2. **Normalise for traffic mix.** Compute p99 per endpoint and per basket-size band, then re-weight to a fixed reference mix (direct standardisation). The headline number becomes "p99 at last quarter's mix", so a heavier Saturday stops looking like a regression.
3. **Anchor every comparison on releases.**
   - Emit a release annotation on every deploy. Supported Azure Pipelines tasks do it automatically; otherwise use the annotation REST call from the pipeline.
   - For each release, compare the 24 hours after with the same hours one week earlier, per endpoint and within the same load band (for example 400–500 requests a second).
   - Best of all, compare canary and baseline pods **at the same time**, because then demand is identical by construction.
4. **Watch demand-independent signals.** CPU milliseconds per request, dependency calls per request and response bytes change with code, not with traffic. A 35% p99 rise with flat work per request is almost always load or mix. A rise in work per request is almost always code.
5. **Write the decision rule down.** Call it a regression if a step coincides with a release marker, latency within the same load band rises beyond the noise, and the canary differs from the baseline. Call it a demand change if load or mix moved and work per request stayed flat.
6. **Backstop with a fixed SLO.** Keep a static latency SLO with a slow-burn alert (for example a 6-hour window). A nine-day regression that eats budget then pages within hours, whatever the baseline has learned. Review release-anchored deltas weekly.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hour-of-week baselines | No more Saturday noise | Five weeks of history; holidays need overrides |
| Mix-adjusted p99 | Separates demand from code | Harder to explain to non-engineers |
| Canary comparison | Strongest evidence | Needs progressive delivery and enough canary traffic |

**Where this stops working:** on low-traffic endpoints, a few hundred requests an hour make any p99 noise. Use synthetic probes at a fixed rate, or longer windows, for those.

**Edge cases and exceptions:**

- **Clock changes.** `make-series` bins in UTC, so when the clocks go forward or back, shoppers' Saturday peak lands one bin away from where the 168-bin model expects it, and you get false alerts for weeks. Convert timestamps to the shoppers' local time before binning, and expect odd 23- and 25-hour days.
- **Mix shifts caused by the release.** If a release makes slot-booking easier, more shoppers book slots, so the traffic mix changes because of the code. Mix normalisation would then explain away a real effect. Check work per request per endpoint first, and normalise only for shifts the release didn't cause.

#### Follow-up question and quick answer

> **Follow-up:** Why not just alert on the static SLO and drop dynamic baselines?
>
> **Quick answer:** A static SLO catches breaches, not regressions inside the budget. A 35% rise from 300 ms to 405 ms can stay under a 500 ms threshold while burning budget and conversion. You need both: the SLO for harm, and release-anchored comparisons for change.

> 🔗 **Go deeper:** [Time series: make-series and anomaly detection](#sre-kql/h-time-series-make-series-and-anomaly-detection) · [Change markers on every panel](#sre-pillars/h-6-change-markers-on-every-panel)

### Q190. Testing the latency-costs-conversion claim

> **Scenario.** A global retailer's teams cite an industry rule of thumb that every 100 ms of extra latency costs 1% of conversion to justify a 40% larger infrastructure budget for a 200 ms p99 target on every page in every market. How do you test that claim against your own data, set SLO tiers by page type and market from measured revenue impact, and decide where faster is no longer worth the money?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** Teams want 40% more infrastructure money, justified by a rule of thumb from someone else's shop many years ago. Nobody has checked it for your shoppers and pages, so you may pay for speed nobody notices while checkout stays too slow.

**The everyday analogy:** A cricket club is told that every minute of queue at the gates loses 1% of the crowd, so it plans to treble the stewards at every gate for every match. But members at the pavilion gate will wait regardless, while walk-up fans on a drizzly weekday turn back at the first long line. The sensible club opens an extra lane on random days and counts who comes in. Where the analogy breaks: at a ground you can count people leaving the queue, but a shopper who abandons a slow page leaves no trace on it, which is why you need a randomised test rather than a headcount.

#### Architectural answer

**1. Root cause / core challenge**

The rule is borrowed, not measured. It comes from one retailer's experiments on the desktop web nearly two decades ago, and it has been repeated far beyond its context. Three problems follow:

- **Sensitivity varies.** Shoppers on checkout, search, product pages and editorial content react very differently to delay, and so do markets with different devices and networks.
- **Wrong metric.** Customers feel page latency, not server p99. Where client rendering and mobile networks dominate, cutting server p99 from 400 ms to 200 ms barely moves Largest Contentful Paint.
- **Uniform targets misallocate money.** A single 200 ms target over-buys headroom where nobody notices and may under-buy on checkout.

So the decision is a marginal one: revenue gained per millisecond against infrastructure cost per millisecond, per page type and market.

**How to prove it:** run the measurement in the next section on two page types before the budget is approved. If the measured effect on content pages is indistinguishable from zero, the case for a uniform target falls.

**2. Production architectural fix**

1. **Start observational, and correct for bias.** Bucket real-user sessions by p75 page latency and compare conversion, controlling for device class, market, traffic source and basket value. Treat the result as a hypothesis: slower sessions come disproportionately from cheaper devices and different shoppers, so raw correlation overstates the effect.
2. **Then measure causally with latency injection.** Randomly add 100 ms and 250 ms of server delay for a small share of sessions on chosen page types, for two to four weeks, and measure conversion and revenue per visitor. Size the test honestly. For a 3% baseline conversion, detecting a 1% *relative* change (0.03 percentage points) needs about:

   n ≈ 16 × p(1 − p) ÷ δ² = 16 × 0.0291 ÷ 0.0003² ≈ 5.2 million sessions per arm.

   That is feasible only on high-traffic page types and markets. Elsewhere, test larger delays and interpolate, or borrow from a similar market. The revenue lost in the test arms is the bounded price of knowing.
3. **Add natural experiments.** Incidents, CDN changes and regional rollouts create free before-and-after data. Use them to cross-check the injected results.
4. **Build two curves per page type and market.**
   - **Value curve:** revenue per visitor against latency.
   - **Cost curve:** infrastructure cost to buy each further 50 ms of p99 (more replicas at lower utilisation, caches, extra regions).

   Set the target where the marginal revenue per millisecond meets the marginal cost.
5. **Publish the tiers.** Illustrative outcome:

   | Page type | SLI | Target |
   |---|---|---|
   | Checkout and payment | Server p99 | 300 ms |
   | Search and product | p75 LCP, plus server p99 | 2.5 s ("good" per Web Vitals), 500 ms |
   | Content and editorial | p75 LCP | 2.5 s; no tighter server target |

   Web Vitals treats LCP of 2.5 seconds or less at the 75th percentile as good, which makes it a sensible customer-side anchor.
6. **Governance and funding.**
   - A performance investment board (CFO delegate, CTO, digital product lead) releases the budget in tranches, each tied to a measured elasticity.
   - Report ROI as revenue per millisecond per page type, and cost per p99 millisecond.
   - Re-measure yearly, because devices, networks and the site itself change.

**Where faster is no longer worth it:** where the measured effect falls below what a feasible test can detect, or where the next 50 ms costs more than it returns. Typically that is already-fast pages and pages where the client, not the server, dominates.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Latency injection | Causal, defensible numbers | Small, bounded revenue loss; governance sign-off |
| Per-page, per-market tiers | Money goes where it pays | More targets to maintain |
| Real-user SLIs for pages | Matches what customers feel | Client instrumentation and privacy review |

**Where this stops working:** new markets and new page types have no traffic to measure. Start from the nearest comparable market with a conservative assumption, and re-test once volume arrives.

**Edge cases and exceptions:**

- **Effects that outlast the session.** A slow visit can lower the chance of a return visit next week, which same-session conversion misses. Track return rate and revenue per user for each test cohort, not only per session.
- **Injected delay isn't natural slowness.** Server-side delay is even; real slowness often arrives as a stalled image or a janky scroll. Treat injected results as one estimate, and cross-check them against natural experiments before cutting a tier.

#### Follow-up question and quick answer

> **Follow-up:** Isn't deliberately slowing real customers unacceptable?
>
> **Quick answer:** It is a bounded experiment: a small share of sessions, a short time, a kill switch and sign-off. Where you can, run the mirror test instead: make one page faster for a random cohort. The alternative is spending 40% more on an unmeasured rule.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Choosing SLO targets](#sre-slos/h-choosing-slo-targets)

### Q191. Core ledger SaaS with no latency terms

> **Scenario.** A bank moving its core ledger to a vendor's SaaS platform finds the vendor's SLA covers availability but says nothing about latency, while its mobile app needs balance queries under 300 ms at p99. Early tests show 450 ms at p99 from the vendor alone. How do you set performance terms, measurement points and remedies with the vendor, and what do you build around the platform if the vendor cannot meet them?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** The bank's new ledger provider promises to stay switched on, but not to be quick, and its answers alone are already too slow for the mobile app. With no number in the contract, the bank can't even complain.

**The everyday analogy:** Think of a jeweller whose vault is run by a security firm. The contract says the vault stays open all day; it says nothing about how long the guard takes to fetch a tray. So the shop stocks a display counter with everyday pieces, checks it against the vault each evening, and fetches from the vault only for big sales. Where the analogy breaks: the counter holds real stock, while a read model holds a copy of a number, so its risk is staleness, hence the "as of" time.

#### Architectural answer

**1. Root cause / core challenge**

There are two problems: a contract with no lever, and an architecture that puts the ledger on the hot path.

- **No lever.** An availability SLA says nothing about a platform that is up but slow. Without performance terms the bank can neither enforce nor even agree a number. For an EU bank, DORA Article 30 requires contracts for ICT services that support critical or important functions to include full service level descriptions with precise quantitative and qualitative performance targets. A core ledger plainly qualifies. UK banks face similar supervisory expectations on outsourcing; check the current PRA guidance.
- **The maths doesn't fit.** 450 ms at p99 from the vendor alone already exceeds the 300 ms budget, before mobile network, edge, the bank's API layer and authentication.
- **Undefined measurement points.** The vendor measures at its ingress, the bank at its egress. The difference (network distance, TLS set-up, connection reuse) is nobody's.
- **The real question:** should a balance query hit the book of record synchronously at all? Most balance reads don't need to.

**How to prove it:** probe from the bank's side of the private connection and break the 450 ms into network round trips, TLS and connection set-up, and vendor processing. Use a vendor server-timing header if one exists, and propagate W3C `traceparent` so both sides can join traces. If a third of it is network or handshakes, part of the gap is the bank's to fix.

**Worked example:** split the 300 ms mobile budget. Only 300 ms and 450 ms come from the scenario:

| Segment | p99 allowance |
|---|---|
| Mobile network and edge | 100 ms |
| Bank API layer and authentication | 50 ms |
| Left for the vendor at point B | 150 ms |
| Vendor measured today | 450 ms, three times its slice |

Even with the bank's share at zero, 450 ms misses 300 ms: hence the 150 ms term below, and a read model whatever the vendor signs.

**2. Production architectural fix**

1. **Agree measurement points.** A is the bank's egress, B the vendor's ingress, C the vendor's processing time. The SLO is written against B (the vendor controls it). A is reported for joint diagnosis.
2. **Negotiate performance terms per API** (illustrative values):
   - Balance read p99 ≤ 150 ms at point B, measured monthly over all calls outside agreed maintenance.
   - Throughput: the latency targets hold at up to three times the forecast peak TPS.
   - Rights: a joint load test before go-live and every year, and per-request timing telemetry with trace context.
   - Notice before releases that may change performance.
   - Remedies that escalate: service credits, then a remediation plan with dates, then step-in or termination rights for persistent breach.
   - Hosting in the bank's primary Azure region with private connectivity, so distance isn't a variable.
3. **Fix the bank's own share.** Use private connectivity in the same region, long-lived pooled connections (no TLS handshake per call) and no chatty multi-call reads.
4. **Build a balance read model regardless.** Consume the vendor's posting events or change feed into a bank-owned store close to the mobile API, and serve balances from it in tens of milliseconds, with an "as of" timestamp.
   - Hold a staleness SLO, for example 99% of postings visible within 2 seconds (illustrative), and alert on lag.
   - Overlay pending items from the bank's own channels, so a payment the customer just made shows at once.
   - Reconcile against vendor snapshots daily.
   - Authoritative decisions, such as funds checks for payments, still call the vendor.
5. **Governance.**
   - The vendor management office owns the contract terms.
   - The architecture board owns the read-model pattern and its reconciliation controls.
   - A quarterly performance review with the vendor uses point-B data both sides have agreed.
   - Record the read model as a derived system in the outsourcing register and the exit plan.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Contractual latency SLOs | Enforceable, auditable | Vendor may price them in; negotiation time |
| Read model | Fast reads independent of the vendor | Staleness, reconciliation and a second store to run |
| Same-region hosting | Removes distance | Limits the vendor's hosting flexibility |

**Where this stops working:** if the vendor exposes no event stream, the read model must poll. Lag and load on the vendor both rise, and at that point vendor selection, not architecture, is the fix.

**Edge cases and exceptions:**

- **A change feed that stops quietly.** If the vendor's event stream stalls, the read model looks healthy while it goes stale. When lag passes the staleness SLO, show the "as of" time to the customer and fall back to rate-limited direct reads from the vendor.
- **Credits that don't bite.** Service credits are usually capped at a share of the monthly fee, so for a critical service they rarely change behaviour. Treat them as a signal; the leverage is in remediation, step-in and exit rights.

#### Follow-up question and quick answer

> **Follow-up:** Won't supervisors worry that the read model is a second ledger?
>
> **Quick answer:** It isn't a book of record. It is a labelled, reconciled cache with a staleness SLO, and decisions that move money still go to the vendor. Document it that way in the outsourcing register, and show the daily reconciliation evidence.

> 🔗 **Go deeper:** [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

> **Mini-challenge:** A social network's profile page waits on ten back-end calls, four of them in series. A new group policy tells each owning team to keep its own p99 under 100 ms, and the board report shows the average of the ten teams' monthly p99s against a 500 ms page target. All ten comply, the report reads 70 ms, and the page's real p99 is 1.1 seconds. Find the flaws, and redesign the policy.

<details><summary>Answer</summary>

Three flaws. Tails compound: 0.99^10 ≈ 0.904, so about 9.6% of page loads meet at least one call beyond its p99, which makes the page's p99 a matter of each call's p99.9 or so, a number nobody reports. Percentiles don't average, so the 70 ms means nothing, and a monthly window dilutes evening slowdowns. And the gaps between spans (pool waits, retries, gateway queueing) belong to no team. The redesign: measure the page at the edge as a good-events ratio (loads under 500 ms ÷ all loads) over a rolling 28 days, which does add up across calls and windows. Make the profile product owner own that budget, split into per-team millisecond allowances on the critical path, set at about p99.9 and measured from the caller's client span. Record every release's delta in a ledger so slow creep shows up. See [Q183](#perf-m04/h-q183-nine-hundred-apis-with-no-shared-definition-of-fast), [Q184](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget) and [Q187](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed).

</details>

## Diagnosing systemic tail latency across microservices (Q192–Q200)

### Q192. Eighty-shard fan-out turns p99 into p50

> **Scenario.** A social feed service fans each request out to 80 ranking shards and waits for all of them. Each shard has a p99 of 25 ms, yet the feed's p50 is 60 ms and its p99 is 220 ms. Explain why the fan-out amplifies the tail, then compare hedged requests, partial results at a deadline and reducing the fan-out. Which do you choose, and what does each cost in extra load?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** Each feed request waits for all 80 helpers. Each is usually quick, but with 80 of them someone is nearly always having a slow moment. So the feed feels sluggish while every part looks healthy.

**The everyday analogy:** A school coach for a day trip leaves only when all 80 children are on board. Each child is late one day in a hundred, yet the coach leaves late most days. Hedging sends a teacher to fetch the straggler; partial results leave on time with whoever is there; a smaller fan-out takes only the ten children on today's trip. Where the analogy breaks: leaving a child behind is unthinkable, while dropping one shard of 80 costs about half a percent of ranking candidates, which is why partial results are acceptable here.

#### Architectural answer

**1. Root cause / core challenge**

A request that waits for all 80 shards is as slow as its slowest shard, so the feed's percentiles are the shards' extreme percentiles.

- The chance that all 80 shards beat their p99 is 0.99^80 ≈ 0.45. So **55% of feed requests** wait on at least one shard slower than 25 ms, so the feed's median is already beyond a shard's p99.
- The feed's p50 is the shard percentile q where q^80 = 0.5: q ≈ 0.9914, about the shard p99.14. That is 60 ms.
- The feed's p99 needs q^80 = 0.99: q ≈ 0.99987, the shard p99.987. That is 220 ms.

So whatever slows any one shard (GC, compaction, a noisy neighbour) sets the feed's latency. A well-known paper on tail latency at scale makes the same point: with a 1-in-100 slow server, a request touching 100 servers is slow 63% of the time.

**How to prove it:** record per-shard latency for each feed request, as span events or a wide event. Check that the slowest shard explains the feed time and that the slow shard changes from request to request (random slowness) rather than always being the same one (a hot shard, which needs rebalancing instead).

**2. Production architectural fix**

Compare the three options:

1. **Hedged requests.** If a shard hasn't replied by its p95, send the same request to a second replica and take the first answer. Hedging at the p95 limits extra load to about 5% of shard calls, which is about 4 extra calls per feed request (80 × 0.05). A shard request is then slow only if both copies are slow, which cuts the extreme tail when slowness is random.
   - **Costs:** every shard needs at least two replicas to hedge to, cancellation must work, and requests must be idempotent reads.
   - **Watch out:** under overload, hedges add load exactly when it hurts. Cap hedges with a budget, for example no more than 10% of calls, and stop hedging when queues grow.
2. **Partial results at a deadline.** Merge whatever has arrived by, say, 40 ms, and drop the stragglers. This adds no load. Illustratively, if 40 ms is the shard p99.5, the chance that all 80 shards are in is 0.995^80 ≈ 0.67. So a third of feeds are missing at least one shard, but on average only 0.4 shards out of 80 (0.5% of candidates).
   - **Cost:** ranking quality. Measure it offline (engagement with full against partial candidate sets) before choosing the deadline.
3. **Reducing the fan-out.** Twenty shards gives 0.99^20 ≈ 0.82 of requests with no shard past its p99, against 0.45 today. But each shard holds four times the data, so its own latency rises. The better version is two-stage retrieval: a precomputed per-user candidate index picks the 8–10 shards that hold relevant authors, and only those are ranked.
   - **Cost:** building and freshening the candidate index, and more memory.

**The choice:** combine them. Hedge at the shard p95 to a replica, with a hedge budget, and keep a hard deadline with partial results as the safety net, so no request waits past its deadline. In parallel, fund two-stage retrieval to cut the fan-out structurally.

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

**Prove it on a canary:** track feed p50 and p99, hedge rate, shards dropped per request and an offline ranking-quality score.

**3. Key trade-offs**

| Option | Extra load | Other cost |
|---|---|---|
| Hedge at p95 | About 5% more shard calls | Replicas, cancellation, overload guard |
| Partial results at a deadline | None | Ranking quality on a third of requests |
| Smaller fan-out | Lower | Bigger shards or a candidate index to build |

**Where this stops working:** hedging fails when slowness is correlated: every replica is slow at once (a shared storage stall, or region-wide overload). A copy then just doubles the queue, and only deadlines and load shedding help.

**Edge cases and exceptions:**

- **Requests that are slow because they are big.** If a shard is slow because the query touches a celebrity's huge author list, the replica is just as slow, and the hedge doubles cost for nothing. Skip hedging requests whose inputs mark them as heavy, or split their work in advance.
- **A deadline that always drops the same shard.** If one shard is always the straggler, partial results silently hide the same 1/80 of content, so some authors vanish from feeds. Track drops per shard and alert when any shard is dropped far more than its share.

#### Follow-up question and quick answer

> **Follow-up:** Why not hedge immediately, sending both copies at once?
>
> **Quick answer:** That doubles shard load for a small extra gain. Waiting until the p95 buys most of the tail benefit for about 5% extra load. If one copy can be cancelled as soon as the other starts work (tied requests), you get more of the benefit for almost no load.

> 🔗 **Go deeper:** [Q232. Mobile BFF fan-out with deadlines and partial responses](#sa-m05/h-q232-mobile-bff-fan-out-with-deadlines-and-partial-responses) · [Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget)

### Q193. CPU limit throttling at 35 percent use

> **Scenario.** A product-search API on AKS shows p99 spikes to 700 ms every few seconds while average CPU is only 35% of its limit. Each pod runs 40 busy threads under a 2-CPU limit, and container metrics show a high proportion of throttled CFS periods. Why does a CPU limit hurt the tail at low average use, and how do you prove it and choose between removing limits, resizing pods or tuning the runtime?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** The search service looks only a third busy, yet every few seconds it freezes and shoppers wait the best part of a second for results. The container gets a fixed slice of CPU per tenth of a second, its 40 threads gobble the slice in a moment, and then it sits frozen. Slow search means fewer baskets.

**The everyday analogy:** Imagine 40 colleagues sharing one phone's hotspot on a plan that refills every hour. They burn the hour's allowance in three minutes and sit offline for the next fifty-seven, though the monthly average looks modest and the mast is idle. Where the analogy breaks: a phone plan usually just slows you down when you run out, while CFS stops the container dead until the next period starts.

#### Architectural answer

**1. Root cause / core challenge**

A CPU limit is not a speed limit; it is an allowance that refills every period. Linux CFS bandwidth control gives the container a quota per 100 ms period, summed across **all** its threads. A 2-CPU limit is 200 ms of CPU per 100 ms of wall-clock time.

- With 40 threads runnable at once, the pod spends 200 ms of quota in **5 ms** of wall-clock time. It is then frozen for the remaining **95 ms**, even if the node has idle cores.
- Average use is 35% of the limit (about 70 ms of CPU per period), but it arrives in bursts. A metric averaged over a minute smooths the bursts away; the throttle counters don't.
- **Why 700 ms:** while all 40 threads compete, each gets about 5 ms of CPU per period (200 ÷ 40). A search request that needs 35 ms of CPU spreads across about 7 periods, which is about 700 ms of wall-clock time. That matches the spikes.
- **Why 40 threads?** .NET sizes itself from `Environment.ProcessorCount`, which honours the CPU limit, rounded up: 2 here. A pool that has grown to 40 threads usually means blocking calls on thread-pool threads (sync over async), so the pool keeps injecting threads, which then all wake together.

**How to prove it:**

- The cAdvisor counters `container_cpu_cfs_throttled_periods_total` and `container_cpu_cfs_periods_total` are in the default metric set of Azure Monitor managed Prometheus on AKS. Their ratio per pod gives the share of periods throttled. Plot it on the same time axis as p99.
- `cpu.stat` inside the container shows `nr_throttled` and `throttled_usec`.
- Run a controlled experiment: remove the limit on one canary pod with the same request size and traffic share. If its p99 drops while CPU use barely changes, throttling is the cause.

**2. Production architectural fix**

1. **Mitigate now.** Raise the limit (for example to 4 CPUs) to cut throttling while you fix the cause. In-place pod resize is GA in Kubernetes 1.35, so on a recent AKS version you can apply it without recreating pods. Check your version and the resize policy.
2. **Choose the durable option:**
   - **Remove the CPU limit, keep an accurate request** (for example about the p90 of steady use). This is the usual choice for latency-sensitive services. The request still guarantees the pod's fair share under contention through `cpu.weight`, and bursts can use idle node CPU. Keep **memory** limits.
   - **Resize the pod** if you must keep limits, for example to cap tenant cost or for Guaranteed QoS with pinned cores. Then set CPU limit = request in **whole cores, sized for the burst**, not the average. More, smaller pods do not help: each pod throttles on its own quota.
   - **Tune the runtime and code.** Remove sync-over-async blocking so the thread pool stays near the core count. Bound parallelism inside each request (for example the scoring fan-out). Remember that GC heap count and thread-pool sizing follow the processor count the runtime sees, so test them under the new settings.
3. **Isolate where removing limits is risky.** Put latency-sensitive services on their own node pool, so batch jobs without limits can't take the idle CPU they now rely on.
4. **Guardrails:**
   - Alert when the throttled-period ratio is above 5% (illustrative) for any latency-tier workload.
   - Add an admission policy: latency-tier workloads must have CPU requests and must not set CPU limits below their measured burst.
   - Load tests report throttled periods alongside p99.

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
| Remove CPU limit | No throttling; bursts use idle CPU | Burstable QoS; needs accurate requests and node isolation |
| Bigger whole-core limit | Predictable; Guaranteed QoS possible | Paid-for idle cores most of the time |
| Fix blocking code | Fewer threads, less burst | Engineering time; the real fix |

**Where this stops working:** when the node itself is saturated. Removing limits removes throttling, not contention, so if every pod is busy each still gets only its weighted share. Then you need more nodes or less CPU per request.

**Edge cases and exceptions:**

- **Sidecars throttle too.** Limits apply per container, so a mesh or logging sidecar with a small CPU limit can throttle on its own and delay every request while the app container's counters look clean. Check the throttle ratio for every container in the pod.
- **Start-up bursts.** At pod start, JIT compilation and cache warm-up run many threads at once, so a limited pod throttles hardest in its first minute. Warm up before reporting ready, or allow more headroom during start-up.

#### Follow-up question and quick answer

> **Follow-up:** The platform team insists every pod has CPU limits for cost control. What do you offer?
>
> **Quick answer:** Control cost with requests and namespace quotas on requests, which drive scheduling and node count. Allow latency-tier workloads to run without CPU limits on a dedicated node pool, and keep limits for batch and multi-tenant work, where hard isolation is the point.

> 🔗 **Go deeper:** [CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) · [Q435. Two-vCPU or eight-vCPU pods for a .NET API](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api)

### Q194. Finding the slow hop with sampled traces

> **Scenario.** A brokerage's order-routing path crosses 14 services, and its p99.9 has doubled to 1.2 seconds, but with 1% head-based trace sampling on-call finds only a handful of slow traces a day, none conclusive. How do you capture and analyse the slow tail specifically, with tail-based sampling, exemplars that link latency histograms to traces and critical-path analysis, to prove which hop is responsible?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** Orders have got slower at the very slow end, and the team can't find out why. It keeps one recording in a hundred, chosen before anyone knows which orders will be slow, so the slow ones are almost never recorded.

**The everyday analogy:** Think of airport CCTV that records one passenger in a hundred, chosen at check-in. Tail-based sampling is a camera that records everyone on a rolling loop and keeps the clips of passengers whose bags never reached the carousel. Where the analogy breaks: a CCTV loop sits on cheap disk, while the Collector holds every in-flight trace in memory until it decides, so traffic rate times decision window sets the bill.

#### Architectural answer

**1. Root cause / core challenge**

Head-based sampling decides at the first span, before anyone knows whether the request will be slow, so it keeps the tail at the same 1% rate as everything else. The number of slow traces kept per day is:

daily orders × 0.001 (beyond p99.9) × 0.01 (sampled) = daily orders ÷ 100,000.

At an illustrative 1 million orders a day, that is 10 traces. Spread across 14 hops and several causes, 10 traces can't separate "hop 9 is slow" from "hop 9 is slow when hop 4 retries". Any trace with a gap from a missing propagation header is useless too.

The fix is to choose traces **after** they finish, by latency, and to analyse them **as a population** against fast traces, not one at a time.

**How to prove the current gap:** count kept traces with root duration over the p99.9 per day, and compare that with the number of orders beyond the p99.9 in the metrics.

**2. Production architectural fix**

1. **Sample everything at the SDK and decide in the Collector.** Services export 100% of spans to a two-tier OpenTelemetry Collector:
   - **Tier 1:** the load-balancing exporter routes every span of a trace, by trace ID, to the same tier-2 instance. The tail sampling processor needs all of a trace's spans on one instance to decide correctly.
   - **Tier 2:** the tail sampling processor keeps traces over a latency threshold, all errors, and a 1% probabilistic baseline for comparison.
2. **Size the decision buffer.** The defaults are a 30-second `decision_wait` and 50,000 traces in memory. At an illustrative 3,000 traces a second, 30 seconds holds 90,000 traces, so raise `num_traces`, or traces are dropped before a decision. The processor is beta, so test it under peak load.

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

3. **Compute metrics before sampling, and attach exemplars.** Latency histograms come from 100% of requests in the SDK, so percentiles stay true. OpenTelemetry exemplars attach a `trace_id` and `span_id` to individual measurements, so a click on the p99.9 bucket opens a kept slow trace. Check that your metrics backend stores and shows exemplars. Make sure the exemplar's trace was kept: the latency policy threshold must sit below the bucket you investigate.

```mermaid
flowchart LR
  SVC["14 services<br/>OTel SDK, export all spans"] --> LB["Collector tier 1<br/>load-balancing exporter by trace ID"]
  LB --> TS["Collector tier 2<br/>tail sampling, 30 s decision wait"]
  TS -->|"slow, errors, 1 percent baseline"| AM["Azure Monitor"]
  SVC --> HIST["Latency histograms<br/>with exemplars"]
  HIST -->|"exemplar trace ID"| AM
```

4. **Analyse the critical path as a population.** For each kept trace, compute every hop's **self time on the critical path**, which excludes time spent waiting on children and includes gaps between spans. Then compare distributions: slow traces against the 1% baseline. The responsible hop is the one whose critical-path share grows most in slow traces, not the one with the largest absolute time. Typical findings: a retry inside one hop, a lock wait, or a connection-pool wait that shows up as a gap before a client span.
5. **Confirm with a second signal.** Check the suspect hop's own metrics at the same timestamps (pool wait time, GC pauses, a dependency's p99.9), then fix it, and watch the p99.9 and that hop's critical-path share fall together.
6. **Guardrails.**
   - A propagation contract test in CI, so no hop breaks the trace.
   - A sampling-policy record, kept in source control, that states thresholds and expected kept volume.
   - A weekly check that kept slow traces match the metric count of slow requests.

Azure Monitor accepts OTLP from the Collector (generally available since June 2026).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Tail-based sampling | Keeps exactly the traces that matter | Collector tier with memory and buffering to run |
| 100% SDK export | Complete decisions | Network and CPU to the Collector |
| Population comparison | Separates cause from coincidence | Analysis tooling and some KQL skill |

**Where this stops working:** when the slow hop is something nobody traces, such as a mainframe, a third-party gateway or a kernel queue. The trace shows only a gap, and you need that component's own logs or packet timing to close it.

**Edge cases and exceptions:**

- **Spans that arrive after the decision.** An order that waits in a queue between hops for longer than `decision_wait` sends spans after its trace was judged, so they may be dropped or kept inconsistently; check how your Collector version handles them. Link asynchronous legs with span links and sample them on their own latency.
- **The worst traces are often incomplete.** A request the client abandoned, or a hop that crashed, may never end or export its spans, so the latency policy never sees the worst cases. Add a policy for client timeouts and errors, and count traces with missing children.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just raise head sampling to 10%?
>
> **Quick answer:** That multiplies cost by ten to keep a hundred slow traces a day, and still samples the tail blindly. Tail sampling keeps every slow trace for a fraction of the cost, because it pays only for the traces you will actually read.

> 🔗 **Go deeper:** [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) · [The load-balancing exporter: tail sampling at scale](#sre-otel/h-the-load-balancing-exporter-tail-sampling-at-scale) · [Q961. Independent sampling ratios fragment payroll traces](#sa-m20/h-q961-independent-sampling-ratios-fragment-payroll-traces)

### Q195. Cross-zone hops double chat delivery p99

> **Scenario.** A messaging platform's chat-delivery p99 rose from 80 ms to 210 ms after it spread across three availability zones, with no code change. Traces show each message makes six service hops, and zone-unaware load balancing sends about two-thirds of those hops across zones. How do you quantify the cross-zone cost, and which topology-aware routing, placement and data-locality changes reduce it without weakening zone resilience?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** Spreading chat across three availability zones made it sturdier but slower: slow-end delivery went from 80 ms to 210 ms. Messages now bounce between data centres, and each bounce can set off many small trips. Users feel it as laggy chat.

**The everyday analogy:** Picture an office spread over three floors, where every document needs six signatures and two-thirds of the signers sit on another floor. The stairs take seconds, until one signer runs up and down ten times for one form, or waits for a lift that comes every three minutes. A full set of signers per floor fixes it. Where the analogy breaks: a lift wait grows with crowding, whereas a lost packet's 200 ms wait is a fixed timer that strikes even a quiet path.

#### Architectural answer

**1. Root cause / core challenge**

Raw distance can't explain it alone, so find the multiplier.

- With six hops and two-thirds crossing zones, a message makes about **4 cross-zone hops**. Microsoft's target for inter-zone round trips is under about 2 ms on the network links. That gives at most about 8 ms extra, while the p99 rose by 130 ms.
- **Round trips per hop multiply it.** A hop that makes 10 sequential cache or database calls to an endpoint in another zone pays 10 cross-zone round trips. New connections per call add TCP and TLS (or mesh mTLS) handshakes, each several round trips.
- **The tail is where it shows.** A cross-zone path has more queues and links, so more chance of loss. On Linux the minimum TCP retransmission timeout is 200 ms by default, so a single lost packet on a hop puts that message well past the old p99.
- Data placement matters too. The cache primary or database leader sits in one zone, so two-thirds of reads cross zones even when the services don't.

**How to quantify it:**

- Tag every span with the zone of the caller and of the callee. The `k8sattributes` processor in the Collector can add the node's `topology.kubernetes.io/zone`; check the attribute names in its docs.
- Compare same-zone against cross-zone latency distributions per hop at p50, p99 and p99.9, and count child round trips per hop.
- Plot node retransmissions (`node_netstat_Tcp_RetransSegs` is in the AKS managed Prometheus defaults) against the p99.

The output is a table: hop, cross-zone share, round trips, added p99. Usually two or three chatty hops explain most of the 130 ms.

**2. Production architectural fix**

1. **Prefer same-zone endpoints.** On Kubernetes Services, set `spec.trafficDistribution: PreferSameZone` (check that your cluster version supports it; `PreferClose` is the older, deprecated alias). If a mesh does the routing, use its locality-aware load balancing with failover to other zones.
2. **Keep every zone able to serve its own traffic.** A preference only works if each zone has healthy endpoints in proportion to its traffic. Use topology spread constraints with `maxSkew: 1` across zones and scale per zone. The preference does **not** account for load, so if one zone's ingress gets more clients, its local pods overload while others idle.
3. **Build zone-aligned cells.** Ingress per zone sends a message into a zone, and all six hops stay there. Cross-zone traffic happens only when local endpoints are unhealthy.
4. **Make data local where you can:**
   - Serve reads from zone-local replicas or caches.
   - Accept that writes to a zone-redundant store cross zones synchronously. That is the price of resilience, so keep it to one write per message.
   - Batch or pipeline per-hop calls, and keep connections long-lived.
5. **Keep resilience explicit.** With three zones, losing one means the other two carry 50% more traffic. Size each zone for 1.5 times its normal share, or accept a known degradation. Same-zone preference fails over automatically when local endpoints disappear.
6. **Prove it.** Run a Chaos Studio experiment that takes one zone's nodes down. Measure delivery p99 during the failover and after it, and require it to stay inside the SLO.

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

Inter-zone data transfer within a region is free in Azure, so this is purely a latency decision, not a cost one.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Same-zone preference | Removes most cross-zone hops | Zone imbalance overloads local pods |
| Zone cells | Predictable latency | Per-zone capacity planning; 1.5 times headroom |
| Local read replicas | Fast reads | Replica lag; more instances |

**Where this stops working:** when messages must reach a partition leader, for example per-conversation ordering. Then the leader's zone decides the path, and partition-aware routing and leader placement beat zone preference.

**Edge cases and exceptions:**

- **Long-lived connections.** Service routing picks an endpoint per connection, not per request. A gRPC or HTTP/2 connection opened during a zone failover stays cross-zone for its whole life, long after local pods return. Set a maximum connection age so traffic drifts back to its home zone.
- **Zone-unaware first hop.** The preference only helps from the point where traffic knows its zone. If the ingress sprays requests across zones, the cell starts in the wrong place. Give each zone its own ingress path, or accept one cross-zone hop at the edge.

#### Follow-up question and quick answer

> **Follow-up:** Why not pin the whole platform to one zone and fail over when needed?
>
> **Quick answer:** That trades a 130 ms latency problem for a whole-zone outage risk and a cold failover. Zone-aligned cells give single-zone latency for almost every message while keeping three warm zones.

> 🔗 **Go deeper:** [Q176. Zonal frontend takes down a three-zone API](#sa-m04/h-q176-zonal-frontend-takes-down-a-three-zone-api) · [Services: a stable name in front of moving pods](#k8s-networking/h-services-a-stable-name-in-front-of-moving-pods)

### Q196. Single gRPC connection queues pricing calls

> **Scenario.** A marketplace's pricing service calls inventory over gRPC through one HTTP/2 connection per pod. At 20,000 RPS, p99 rises to 900 ms while both services stay under 50% CPU, and traces show the time is spent before the request leaves the client. Walk me through proving where the time goes, and how you fix it with connection pooling, stream limits or load balancing that spreads calls across inventory pods.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Every price on the marketplace waits on a stock check, and those checks sit in a queue inside the pricing service before they are even sent. Shoppers see slow pages while every server dashboard says the machines are half idle: a routing mistake, not a hardware shortage.

**The everyday analogy:** Picture a restaurant kitchen at Friday rush where each waiter passes orders through one hatch, and the hatch's rail holds only so many order slips. When the rail is full, the waiter stands there holding the next slip, so the table waits while half the cooks are idle. Worse, each hatch is bolted to one cook, so one cook serves three hatches while another polishes knives. Where the analogy breaks: a crowd at a hatch is visible from the dining room, but this queue lives inside the client process, so the server's metrics never see it.

#### Architectural answer

**1. Root cause / core challenge**

Two limits hide inside "one HTTP/2 connection per pod", and neither shows up as CPU.

- **The stream limit is a concurrency cap.** Learn's gRPC guidance says most servers allow 100 concurrent streams per connection by default, and when a channel reaches that limit, further calls **queue in the client**. By Little's law, one connection's maximum throughput is streams ÷ latency. With 20 pricing pods (illustrative), each sends 1,000 RPS: at 10 ms per call, only 10 streams are in flight. If inventory latency reaches 100 ms, the connection carries at most 100 ÷ 0.1 s = 1,000 RPS, exactly the arrival rate. Beyond that the client queue grows without bound, which is the 900 ms p99 spent "before the request leaves the client".
- **L4 load balancing pins each connection to one pod.** A Kubernetes ClusterIP balances connections, not calls. Learn is explicit: with HTTP/2, all gRPC calls on a connection go to one endpoint. Twenty connections spread randomly over, say, 12 inventory pods leave about two pods idle and some with three or four connections. Those hot pods break the stream budget while the fleet average stays under 50% CPU.

A .NET `GrpcChannel` opens extra HTTP/2 connections automatically, so a single connection usually means a custom `SocketsHttpHandler` with `EnableMultipleHttp2Connections` left false, another language's client, or a proxy that collapses calls onto one upstream connection.

**How to prove it:**

- `http.client.request.time_in_queue` (System.Net.Http meter, .NET 8+) measures time waiting for a connection before anything is sent. Plot its p99 per pod, and enable the experimental `HTTP wait_for_connection` span (.NET 9+) on one canary pod.
- `http.client.open_connections` split by `network.peer.address` shows one connection per pricing pod, and which inventory pod it lands on.
- Server side, chart RPS per inventory pod. A coefficient of variation well above zero confirms pinning.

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

1. **Stop the queue today.** Remove the custom handler or set `EnableMultipleHttp2Connections = true`, so the channel opens another connection when it hits the stream limit. Set a call deadline (for example 150 ms) so queued calls fail fast. Through a ClusterIP this only partly helps, because new connections still land on random pods.
2. **Balance calls, not connections.** Expose inventory through a headless Service and use .NET's client-side load balancing (`Grpc.Net.Client` 2.45.0 or later): a `dns:///` address, the `round_robin` policy and a periodic DNS refresh, so new pods join within seconds. Learn recommends client-side balancing when latency matters, because no proxy hop is added.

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

3. **Or use an L7 proxy** if a mesh is already there: it balances per call, but adds a hop to measure against the budget.
4. **Don't raise the server's stream limit as the fix.** Kestrel's `MaxStreamsPerConnection` can go up, but Learn advises against it: more streams on one connection mean write contention and TCP head-of-line blocking when a packet is lost.
5. **Guardrails.** Alert when `time_in_queue` p99 exceeds about 5 ms, or when the busiest inventory pod takes more than 1.5 times the mean RPS. Add a load test that kills one inventory pod and checks traffic rebalances within the DNS refresh interval.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Multiple connections only | One-line change | Still connection-level placement, so some skew stays |
| Client-side round robin | No extra hop; even spread | Every client tracks endpoints; DNS refresh lag on scale-out |
| L7 proxy or mesh | No client change | Added latency and proxy capacity to run |
| Higher stream limit | Fewer queued calls | Head-of-line blocking; hides the imbalance |

**Where this stops working:** round robin assumes pods are equal. With mixed node sizes, or slow pods, it keeps feeding the slowest one, and a least-request policy (in a proxy, or a custom picker) wins.

**Edge cases and exceptions:**

- **Long-lived streams eat the budget.** A server-streaming subscription holds one stream slot for as long as it stays open. A few dozen stock-update feeds on the same channel leave little room for unary calls, which then queue. Give long-lived streams their own channel.
- **Full share on arrival.** Round robin sends a new inventory pod its full share the moment it turns ready, while its caches are cold and its JIT is still compiling. Warm it up before readiness passes, or use a proxy with slow-start.

#### Follow-up question and quick answer

> **Follow-up:** After the change, inventory scales from 12 to 30 pods for a sale, but the new pods sit idle for a minute. Why?
>
> **Quick answer:** The client only learns about pods when its DNS resolver refreshes, either on the interval or when a connection breaks. Shorten the refresh interval for the sale, pre-scale inventory before the peak, and check that the headless Service publishes only ready pods.

> 🔗 **Go deeper:** [Q487. Sixteen gRPC pods and three doing the work](#sa-m10/h-q487-sixteen-grpc-pods-and-three-doing-the-work) · [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q197. Fleet-wide spikes every sixty seconds

> **Scenario.** A payments API shows p99.9 spikes to 1.5 seconds at almost exactly one-minute intervals, appearing in every service in the call chain at once, while p50 stays flat at 30 ms. The team blames garbage collection, but the spikes line up across services written in three languages. How do you hunt for a fleet-wide periodic cause, such as token refresh, DNS expiry, metric scrapes or scheduled jobs, and what evidence proves which one it is?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** Once a minute, for a second or two, a small share of payments take fifty times longer than usual, and every service in the chain shows it at the same moment. The unlucky customers stare at a spinner mid-payment, and some abandon or pay twice, while the team chases the wrong suspect.

**The everyday analogy:** Think of a school bell. Between bells the corridors are empty; when it rings, a thousand pupils hit the one staircase together and a few get stuck. Ask the average pupil and the corridors are fine. Where the analogy breaks: everyone in a school hears the bell, but in your fleet the bell is hidden, a TTL or a cron schedule nobody remembers, and it need not ring on the hour.

#### Architectural answer

**1. Root cause / core challenge**

The shape of the data already rules most things out.

- **Not garbage collection.** Three runtimes don't collect garbage in step. A shared rhythm means a shared trigger: something all services use (DNS, a proxy, the node, a database), or a scheduler they all obey.
- **A small slice of requests.** p50 is flat, so only requests inside a window of a second or two each minute are hit. One-minute metrics will never show it.
- **A fixed height.** A spike that always tops out near 1.5 seconds is usually a **timeout plus a retry**, not slow work. Look for a component with a timeout of about one second.

So: measure the period and its **phase**, find which span grows inside the window, then **move the suspect** to prove it. The usual suspects:

| Suspect | Fingerprint |
|---|---|
| DNS cache expiry | `dns.lookup.duration` spikes; gap before connect in spans |
| Token or key cache expiry | Token-endpoint span appears in slow traces only |
| Metric scrape or agent flush | Node CPU or network burst at the same second on every node |
| Scheduled job, for example a per-minute CronJob | Aligned to wall-clock second 0; shared database or queue latency rises |
| Connection recycling | `http.client.open_connections` dips and new TLS handshakes |

DNS deserves a careful look. A pod's resolver uses `ndots:5`, so an external name with fewer dots is first tried against each search domain, multiplying queries. When a 60-second record expires in a shared cache, every client re-resolves at once; Learn notes that Azure-provided DNS throttles per VM. A dropped query then waits for the resolver's retry timer.

**Worked example:** size the blast radius from the scenario's numbers.

- A 1.5-second window every 60 seconds covers 1.5 ÷ 60 = 2.5% of the clock.
- If every request in that window were slow, 2.5% of all requests would be slow and even p98 would jump. A p99.9 spike needs only 0.1%, so as few as 0.1 ÷ 2.5 = 1 in 25 requests inside the window may be hit.
- Check p98 and p99 for the same seconds. If they stay calm, only some requests are hit, such as those needing a fresh DNS lookup or token.
- The height fits too: 30 ms of work, a 1-second timeout and a retry of a few hundred milliseconds (illustrative) land near 1.5 seconds.

**2. Production architectural fix**

1. **Measure at one-second resolution.** Export latency histograms with 1 s buckets for a few hours, and keep every slow trace with tail-based sampling (see [Q194](#perf-m04/h-q194-finding-the-slow-hop-with-sampled-traces)).
2. **Find the phase.** Group slow requests by second of the minute:

```kusto
// shape only - check table and column names in your workspace
AppRequests
| where TimeGenerated > ago(6h) and DurationMs > 1000
| extend sec = datetime_part("second", TimeGenerated)
| summarize slow = count() by sec, AppRoleName
| order by sec asc
```

   - **Same second every minute, on every service:** something tied to the wall clock, such as a cron schedule, a minute-aligned agent flush or a vendor batch.
   - **A different second per pod:** per-process timers started at pod start-up, so not fleet-wide after all.
   - **Same second, but not second 0:** a shared cache whose entries were filled together, typically DNS or tokens.
3. **Decompose the slow traces.** Compare spans inside the window with spans outside it. In .NET, `dns.lookup.duration` and the experimental connection spans (.NET 9+) show where the wait sits. For other runtimes, take a packet capture on one node and line it up with the window.
4. **Prove it by moving it.** Correlation is a lead; causation needs an intervention. In a canary:
   - move the CronJob to second 30;
   - change the DNS record TTL to 45 s, or add a node-local DNS cache;
   - change the scrape or flush interval to 45 s.

   If the spike moves with it, you have proof; if not, cross the suspect off.
5. **Fix by suspect.**
   - **DNS:** node-local caching, fully qualified names with a trailing dot (or a lower `ndots` for pods that call external names), and a shorter resolver timeout with retries.
   - **Tokens:** refresh early, at about 80% of lifetime, with jitter, and serve the old token until the new one arrives.
   - **Jobs:** move them off the payment path's shared resources, or rate-limit them.
6. **Guardrail.** A per-second synthetic check that alerts when any 10-second window's p99.9 breaks the SLO, and jitter on every periodic task the platform owns.

**3. Key trade-offs**

- One-second histograms and keeping every slow trace cost storage, so run them for a hunting window only.
- Node-local DNS caching adds a DaemonSet to operate, and can serve stale records for up to the TTL during a failover.
- Jitter spreads load but makes periodic work harder to read in logs.
- Canary experiments on a payments path need change approval; run them on one pod, not a tier.

**Where this stops working:** if the trigger sits outside your estate, such as a provider's or a bank partner's batch, you can only prove the timing and isolate it with timeouts, hedging or queueing. The fix then moves into the vendor contract.

**Edge cases and exceptions:**

- **Pinned or drifting phase.** A cron job sits on the same second for days. A cache expiry repeats every TTL *plus* the time to refill, so its phase slides slowly through the minute. Over 24 hours, a flat line of slow seconds means a schedule; a slow diagonal means a TTL.
- **Stacked causes.** Two triggers can share the minute. Fixing one shrinks the spike, say from 1.5 seconds to 1 second, rather than removing it. Re-run the phase query after each fix before declaring victory or defeat.

#### Follow-up question and quick answer

> **Follow-up:** The spikes appear only in production, never in the performance environment. What does that tell you?
>
> **Quick answer:** The trigger is something only production has: real scrape agents, the real CronJob schedule, the production DNS path or token issuer. List those differences first; one is usually the cause.

> 🔗 **Go deeper:** [DNS TTL choices](#sd-networking/h-dns-ttl-choices) · [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Q194. Finding the slow hop with sampled traces](#perf-m04/h-q194-finding-the-slow-hop-with-sampled-traces)

### Q198. Noisy neighbours on a shared platform

> **Scenario.** A social network's shared AKS platform hosts 300 services from 40 teams. Latency-sensitive services see p99 rise from 60 ms to 500 ms when batch and machine-learning jobs land on the same nodes, and each team blames another with no shared evidence. How do you set platform standards, with workload classes, node isolation, resource requests and per-tenant latency telemetry, that make noisy neighbours diagnosable and preventable, and who pays for the isolation?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** Hundreds of services share the same machines, and when heavy batch and machine-learning jobs land next to a user-facing service, that service slows eightfold. Users get a sluggish feed, and forty teams burn hours blaming each other because nobody can show who was on the machine at the time.

**The everyday analogy:** A block of flats with one shared water tank. Each flat pays for its own rooms, but when the second floor runs six washing machines at once, the fifth-floor shower turns to a trickle, and without a meter on each pipe every tenant blames a different neighbour. Where the analogy breaks: you can hear a washing machine through the wall, but a batch pod on a node is silent unless the platform records who was there, minute by minute.

#### Architectural answer

**1. Root cause / core challenge**

Kubernetes shares far more than it schedules.

- **CPU requests are shares, not reservations of time.** A batch pod with a small request can use every idle core, so a waking latency pod competes for the run queue.
- **CPU limits throttle the victim too.** A latency pod with a tight limit gets throttled in CFS periods even at low average use (see [Q193](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use)).
- **Requests don't cover everything.** Memory bandwidth, L3 cache, the node's disk and network, and kernel interrupt work are shared and never appear in a request. An ML job streaming training data can saturate them all.
- **BestEffort pods have no requests at all.** The scheduler happily stacks them next to anything.

The organisational problem is worse. No one can answer "which pods were on this node when my p99 jumped?", so an eightfold rise, from 60 ms to 500 ms, has no owner.

**How to prove a case today:** join each latency spike with the node it ran on and the pods co-located there. Then compare node CPU saturation, disk queue depth and network throughput in the same minute. Three or four such joins usually end the blame game.

**2. Production architectural fix**

The platform team writes the standard; the platform architecture forum approves it.

1. **Workload classes, declared by label and enforced by policy:**

| Class | QoS and sizing | Placement |
|---|---|---|
| Latency-critical | Guaranteed QoS: requests equal limits, whole CPUs | Dedicated pool, static CPU manager |
| Standard | Burstable: requests set at p95 usage | Shared general pools |
| Batch and ML | Requests required; low PriorityClass; preemptible | Tainted batch, GPU or spot pools |

   AKS supports `cpuManagerPolicy: static` through custom kubelet configuration on a node pool. That gives Guaranteed pods with whole-CPU requests exclusive cores.
2. **Node isolation by default.** Taint the batch and GPU pools, and admit only batch namespaces through tolerations. Use Azure Policy for Kubernetes to deny pods without requests in shared pools, to deny BestEffort outside batch namespaces, and to stop batch workloads from tolerating latency pools.
3. **Quotas per tenant.** A ResourceQuota and LimitRange in every namespace, so one team's viral feature can't take the whole cluster.
4. **Per-tenant latency telemetry as a platform product.**
   - Service p99 by node and node pool.
   - CPU throttled periods per container.
   - Node saturation signals: run queue, disk and network. Add pressure-stall metrics where your node OS and kubelet expose them; check the current docs.
   - A co-tenancy record of which pods ran on which node, minute by minute.

   Publish a "neighbour report" that joins any spike with its co-tenants automatically, so evidence is shared, not argued.
5. **Rollout in phases.**
   - Weeks 1–4: telemetry and the neighbour report.
   - Weeks 5–8: policies in audit mode, with a per-team compliance list.
   - Weeks 9–12: enforce for new namespaces, and move batch and ML to tainted pools.
   - Next quarter: enforce everywhere, with time-boxed exceptions.

**Who pays.** Charge on the larger of requests and usage, by class:

- **Latency-critical teams** pay for whole reserved cores, idle part included: the price of the isolation they asked for.
- **Batch teams** get a cheaper spot or low-priority rate, in exchange for preemption.
- **The platform** funds the telemetry and policy as a shared cost.

This makes isolation a priced choice rather than a fight. Success is measured by p99 variance across nodes for latency-critical services, by the share of latency incidents with a neighbour attribution within one day, and by isolation cost per service.

**3. Key trade-offs**

- **Dedicated pools lower bin-packing.** Fleet utilisation might fall from about 65% to 50% (illustrative). Show that cost next to the incidents it removes.
- **The static CPU manager needs Guaranteed pods** with integer CPUs, so services must be sized properly first.
- **Requests-based chargeback pushes teams to under-request,** which brings back contention. Pair it with policy that sets minimum requests from measured p95 usage.
- **Policy in deny mode can block deployments.** Ship audit first.

**Where this stops working:** some contention is below the node: a noisy neighbour on the shared storage account, database or network path. There, node isolation does nothing, and you need per-tenant quotas or dedicated instances of the shared service.

**Edge cases and exceptions:**

- **DaemonSets live everywhere.** Log shippers, metric agents and security scanners run on every node, the dedicated latency pool included. Give them requests and limits, and count them in the pool's capacity.
- **Hyperthread siblings.** The static CPU manager allocates logical CPUs, and when it can't find whole physical cores, two pods can end up on the two halves of one core and still contend. Request even CPU counts, and check whether your kubelet configuration accepts the `full-pcpus-only` policy option (check the current docs).

#### Follow-up question and quick answer

> **Follow-up:** A latency-critical team asks for its own cluster. Do you agree?
>
> **Quick answer:** Only if a dedicated, tainted node pool with Guaranteed pods doesn't meet its SLO in a measured test. A separate cluster duplicates control-plane, upgrade and security work. If the evidence still says yes, it gets its own cluster, and the team pays its full cost.

> 🔗 **Go deeper:** [QoS classes: who gets evicted first](#k8s-pod-lifecycle/h-qos-classes-who-gets-evicted-first) · [Taints, tolerations and node affinity](#k8s-control-plane/h-taints-tolerations-and-node-affinity) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q199. Balance check crosses six teams and mainframe

> **Scenario.** A bank's mobile balance check crosses Front Door, APIM, three AKS services, ExpressRoute, an on-premises ESB and a mainframe CICS transaction, owned by six teams and two vendors. p99 is 2.4 seconds against a 1-second target, and every team's dashboard shows its own segment healthy. How do you establish end-to-end tracing and shared latency attribution across cloud and on-premises, and govern who fixes which part?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** Checking a balance in the bank's app takes more than twice the promised time for the slowest customers, and six teams and two vendors each hold proof that their part is fine. Customers wait just when they want reassurance, and with no shared evidence the problem has no owner and no budget.

**The everyday analogy:** Think of a passport application moving through six desks in a government office. Each clerk truthfully says, "I dealt with it in five minutes," yet it took three weeks, because it sat in out-trays and the post room between desks. One file number stamped on the folder shows every tray it waited in. Where the analogy breaks: a slow office is slow for everyone, but a slow balance check is slow in a different place each time, so you attribute request by request, not desk by desk.

#### Architectural answer

**1. Root cause / core challenge**

Every dashboard can be green while the journey is red, for three reasons.

- **Percentiles don't add.** Six segments each at a healthy p99 can combine into a 2.4-second journey p99, because each slow journey is slow in a different segment.
- **The gaps belong to no one.** Time on the ExpressRoute links, in ESB queues and in pools waiting for a CICS session sits *between* the measured segments. If a service's span says 80 ms but its caller waited 400 ms, the 320 ms gap is on nobody's dashboard.
- **Each team measures its own definition.** Some use averages, some p95, some server time only.

The core challenge is a single trace ID across cloud, network and mainframe, and an attribution method that works on individual slow requests, not on per-segment percentiles.

**Worked example:** how six healthy p99s make an unhealthy journey. Suppose each segment is independently slow 1% of the time (illustrative). The chance a journey dodges all six slow tails is 0.99 to the power 6, about 94%, so about 6% of journeys hit at least one. The journey's p99 therefore sits deep inside some segment's slow tail: that is how 2.4 seconds appears while every dashboard is green. Closing the 1.4-second gap to the target means finding *which* tail each slow journey fell into.

**2. Production architectural fix**

1. **One trace context end to end.**
   - **Edge and cloud.** Start or accept W3C `traceparent` at the edge and set APIM's Application Insights diagnostic to W3C correlation (`httpCorrelationProtocol`, shape only - check the current docs). Learn warns that logging every request through APIM cut throughput by 40–50% above 1,000 requests a second in internal tests, so sample APIM telemetry. The AKS services propagate context through OpenTelemetry.
   - **ESB.** The ESB vendor must pass `traceparent` through as a header and log it. Where it can't, map it into a correlation field in the message.
   - **Mainframe.** IBM documents OpenTelemetry support in CICS, including joining a trace from an inbound `traceparent`; which features you get depends on the CICS TS release and maintenance level. If yours can't, log the trace ID with the transaction's start and end in the existing monitoring records.
2. **Attribute on slow requests, not on percentiles.** For every journey slower than 1 s, compute each segment's share of the critical path, including the **gap** between a parent's client span and the child's server span. The gap is network plus queueing, and it belongs to the owner of the link or pool. Rank segments by "seconds over budget, summed across slow requests".
3. **Give every segment a budget derived from the journey.**

```mermaid
flowchart LR
  A["Mobile app"] --> B["Front Door and APIM<br/>budget 80 ms"]
  B --> C["Three AKS services<br/>budget 250 ms"]
  C --> D["ExpressRoute hop<br/>budget 2 x RTT"]
  D --> E["On-premises ESB<br/>budget 150 ms"]
  E --> F["CICS transaction<br/>budget 300 ms"]
  F --> G["Journey SLO: 1 s at p99<br/>slack about 150 ms"]
```

   The figures are illustrative; set them from measured data. Measure ExpressRoute round-trip time continuously with Connection Monitor, so "the network" is a number, not an opinion.
4. **Govern by journey, not by team.**
   - **Journey owner.** The product owner for "check balance" owns the end-to-end SLO and the error budget, as part of the bank's important business service.
   - **Segment owners.** Each of the six teams and two vendors owns a segment budget. The vendor budgets go into the contracts, measured at points both sides agree.
   - **Weekly journey review** of one chart: seconds over budget per segment. The top contributor gets the action, whoever owns it. Escalation goes to the business-service governance forum, which can redirect funding.
5. **Roll out in phases.**
   - Month 1: trace IDs through cloud and ESB, with mainframe correlation by log.
   - Month 2: slow-request attribution and the budgets.
   - Month 3: vendor contract amendments, and the same pattern for the next two journeys.

   Success means journey p99 trends toward 1 s, every slow request has an attributed owner, and the unattributed gap share falls below 10%.

**3. Key trade-offs**

- **Tracing costs money and some throughput.** Sample heavily at the edge, and keep every trace above 1 s with tail-based sampling.
- **Vendor changes take contract cycles;** log correlation is a partial substitute until then.
- **Per-segment budgets invite local optimisation.** The journey owner, not a team, owns the slack.
- **Mainframe instrumentation may need a CICS upgrade.** Weigh it against the CICS share in the attribution.

**Where this stops working:** if the mainframe's time is dominated by contention with batch or other channels' work, tracing shows *where* but not *why*. You then need the mainframe's own workload management data and a capacity decision, such as MIPS budget or caching balances off the mainframe, which tracing can't make for you.

**Edge cases and exceptions:**

- **Clocks disagree across estates.** The mainframe, the ESB and the cloud nodes keep different clocks, so subtracting one host's timestamp from another's can give negative or inflated gaps. Compute each gap from durations measured on one clock: the caller's client-span duration minus the callee's server-span duration.
- **Retries hide inside a span.** If the ESB retries a CICS call, one long ESB span hides two attempts, and the time is blamed on the ESB rather than on the failed first try. Ask for a child span per retry.

#### Follow-up question and quick answer

> **Follow-up:** Attribution shows 45% of slow requests waiting for a CICS session in the ESB's connection pool, while CICS itself is fast. Who fixes it?
>
> **Quick answer:** The ESB team owns the pool, so it owns the fix. Use Little's law to size the pool for peak rate times CICS response time, with headroom, and check that CICS can accept that many sessions. The journey owner confirms the outcome in the next weekly review.

> 🔗 **Go deeper:** [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) · [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget) · [Q194. Finding the slow hop with sampled traces](#perf-m04/h-q194-finding-the-slow-hop-with-sampled-traces)

### Q200. Inter-cloud hop dominates product page tail

> **Scenario.** A retailer's storefront runs on Azure, but search and recommendations run on another cloud after an acquisition. Product-page p99 is 1.4 seconds, and 40% of slow requests spend most of their time on the inter-cloud hop, which crosses the public internet with a new TLS handshake per call. How do you measure the inter-cloud contribution, and decide between a private interconnect, connection reuse, co-locating services or migrating one side?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** Product pages wait on search and recommendations that run in another cloud, and the slowest pages spend much of that wait just setting up the call. Shoppers on a slow page leave before they see the product, so the acquisition is quietly costing sales.

**The everyday analogy:** Imagine ringing your bank's call centre with ten questions and hanging up after each one. Every call means the queue and the security questions again, and if the line drops during security you wait for a call-back before you can even ask. Keeping one call open and asking all ten is connection reuse. Where the analogy breaks: on a phone you hear the line drop at once, but TCP only learns of a lost packet when a timer fires, which is why loss shows up as a cliff of about a second rather than a small delay.

#### Architectural answer

**1. Root cause / core challenge**

The expensive part is not the distance; it is opening a new connection on every call over a lossy path.

- **Round trips per call.** A fresh connection costs a TCP handshake (1 RTT) plus a TLS 1.3 handshake (1 RTT, or 2 for TLS 1.2) before the request's own round trip. At an illustrative 25 ms RTT, that is 75–100 ms per call instead of 25 ms, paid on every call.
- **Loss turns into seconds.** A lost SYN or handshake packet waits for a retransmission timer, which starts at about a second on common TCP stacks. That is why the tail, not the median, sits on this hop.
- **Two networks, no single owner.** Each cloud's dashboards show its side as healthy.

So there are two separate problems: handshake round trips, which affect every call, and loss on handshakes, which drives the p99. Fixes differ in which one they remove.

**How to measure it:**

- **Client-side phase timing.** On .NET 9 or later, enable the experimental connection-tracing sources (`Experimental.System.Net.*`) on a sample of pods. Their `DNS lookup`, `socket connect` and `TLS handshake` spans split each slow request into wait, connect, handshake and server time. Learn calls them too verbose for always-on use.
- **The server side's own time.** Take it from the other cloud's traces, joined on `traceparent`. Whatever remains is network.
- **Synthetic probes both ways,** each minute, recording RTT, loss and handshake time, so you have a baseline for every option.

Report one number: the inter-cloud share of p99 product-page time, and the milliseconds of it caused by connection set-up.

**2. Production architectural fix**

Order the options by cost and time, and stop when the target is met.

1. **Connection reuse (days).** Pool long-lived HTTP/2 or keep-alive connections to the other cloud, warmed at start-up and kept alive with pings. This removes the handshake round trips and most of the loss tail, at no infrastructure cost. Check that every proxy in the path keeps connections open.
2. **Cut the calls on the page path (weeks).** Cache recommendation results per product and segment at the storefront, and call search and recommendations in parallel rather than in series. Render recommendations after the first paint if they miss a deadline of, say, 150 ms.
3. **Private interconnect (one to three months).** This replaces internet loss and jitter with a dedicated path. Azure Multicloud Interconnect is built on ExpressRoute; Learn (updated November 2026) lists it as generally available with one cloud provider and in preview with another, so check your provider and region. The alternative is ExpressRoute through a cloud-exchange provider. Either improves loss and variance more than raw RTT; price the port and data charges against internet egress.
4. **Co-locate (one to two quarters).** Run read replicas of the search index and the recommendation model inside Azure, fed asynchronously from the other cloud. The hop leaves the page path entirely, at the cost of a data pipeline and a second serving fleet.
5. **Migrate one side (a year or more).** This is justified by platform strategy, licences and skills, not by this p99 alone.

**The enterprise lever** is a multi-cloud connectivity standard:

- no synchronous cross-cloud call on a customer path without pooled connections, a deadline and a fallback;
- cross-cloud latency and loss published as platform SLIs;
- interconnects funded as a shared capability and charged back per GB.

The decision belongs to the architecture board, using **cost per p99 millisecond**: each option's annual cost divided by the milliseconds it removes, compared with the measured revenue value of a millisecond on product pages (see [Q190](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim)).

**3. Key trade-offs**

| Option | Removes | Cost and risk |
|---|---|---|
| Connection reuse | Handshake RTTs, most loss tail | Pool tuning; stale connections after failover |
| Caching and parallel calls | Calls themselves | Stale recommendations; cache invalidation |
| Private interconnect | Internet loss and jitter | Port and data charges; months to provision |
| Co-location | The whole hop | Data sync pipeline; two serving fleets |
| Migration | The second cloud | Largest cost; long programme risk |

**Where this stops working:** if both clouds' regions are far apart, the RTT itself (say 60–80 ms) exceeds the page's budget for a serial call. Then no network fix is enough, and only co-location or migration meets the target.

**Edge cases and exceptions:**

- **Idle pools get silently cut.** NAT devices and firewalls drop connections idle past their timeout without telling either end, so the first call after a quiet spell waits on a dead connection. Send keep-alive pings more often than the shortest idle timeout in the path, and check each device's setting.
- **One multiplexed connection on a lossy path.** With HTTP/2 over TCP, one lost packet stalls every stream on that connection. Over the internet, pool a few connections, or use HTTP/3 where both sides support it.

#### Follow-up question and quick answer

> **Follow-up:** Connection reuse cut p99 to 650 ms. Is the interconnect still worth buying?
>
> **Quick answer:** Only if the remaining inter-cloud share of p99 is worth more than its cost per millisecond, or if security policy needs a private path anyway. Re-measure the loss-driven tail after reuse; if it has gone, the interconnect becomes a resilience and compliance decision rather than a latency one.

> 🔗 **Go deeper:** [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling) · [HTTP/1.1, HTTP/2 and HTTP/3](#sd-networking/h-http-1-1-http-2-and-http-3) · [Q190. Testing the latency-costs-conversion claim](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim)

> **Mini-challenge:** A marketplace's search API fans each query out to 40 index shards and waits for all of them. Shard p50 is 8 ms and p99 is 20 ms, but shard p99.9 is about 110 ms. Each shard pod runs 20 busy threads under a 1-CPU limit and shows a high share of throttled CFS periods. The team proposes hedging every shard call at its p95. Predict the search API's p99, and say whether hedging is the right first fix.

<details><summary>Answer</summary>

Waiting for all 40 means the search p99 is the shard percentile q where q^40 = 0.99, so q ≈ 0.99975. That is beyond the shard p99.9, so search p99 sits above 110 ms. Even ordinary queries suffer: 1 − 0.99^40 ≈ 33% wait on at least one shard slower than 20 ms. Where does 110 ms come from? A 1-CPU limit is 100 ms of CPU per 100 ms period; 20 threads burn it in 5 ms, then the pod is frozen for about 95 ms. Add the 8 ms of real work and you have the tail. Hedging at p95 adds about two shard calls per query (40 × 0.05), more bursts on pods that are already throttling. Fix the cause first: remove the CPU limit, keep an accurate request, give search its own node pool and cut the thread count. Then hedge with a budget, and merge partial results at a deadline. See [Q192](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50) and [Q193](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use).

</details>

## Performance governance, compliance and throughput (Q201–Q208)

### Q201. HSM signing caps month-end payment throughput

> **Scenario.** A payments institution must sign every outgoing ISO 20022 message with keys held in a FIPS 140-3 Level 3 HSM, and at month-end volumes of 4,000 messages a second, HSM signing latency becomes the bottleneck and queues grow by 20 minutes. Security will not allow private keys in application memory. How do you reach the throughput target, through batch signing where schemes allow, more HSM capacity or a different key hierarchy, while keeping the control intact?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** At month-end the institution must put a tamper-proof digital seal on 4,000 payment messages every second, and the sealing machine can't keep up. Payments queue for twenty minutes, which puts settlement cut-offs, and the customers waiting on them, at risk.

**The everyday analogy:** A notary's office on the last day of the month, with one official seal that may never leave the building and can be pressed only so fast. You speed it up by sending the notary a one-page summary to stamp instead of the whole file (the digest), opening more desks with their own registered seals (more HSMs), and stapling many items under one stamp where the court accepts it (bulk messages). Where the analogy breaks: a notary reads what they stamp, but an HSM signs any digest it receives, so control over *who* may submit digests matters as much as the key itself.

#### Architectural answer

**1. Root cause / core challenge**

If month-end delivers 4,000 messages a second and the signing path completes C a second, the backlog grows by (4,000 − C) every second. Two different limits can set C; find the binding one before buying anything.

- **The HSM's sign rate.** Learn's scaling guidance for Azure Managed HSM (FIPS 140-3 Level 3) gives about 900 RSA-2048 signs a second per instance with one partition available. An instance has three partitions and Learn suggests planning on two, so about 1,800 a second, less than half of 4,000. The same table shows EC P-256 signing at about 330 a second, so "switch to elliptic curves for speed" can be *slower* here. Measure your own HSM.
- **The client's concurrency.** By Little's law, in-flight requests equal throughput times latency. At 10 ms per signing round trip, 4,000 a second needs 40 calls in flight. A signer with 16 sessions or threads caps at 1,600 a second, whatever the HSM can do.

**How to prove it:** chart HSM operations a second, per-operation latency and the signer's in-flight count through a month-end. Flat ops with rising latency means the HSM is saturated; flat ops *below* its rate with low latency means the client is the limit.

**2. Production architectural fix**

The control stays fixed throughout: **private keys never leave a FIPS 140-3 Level 3 boundary**. Everything below works inside it.

1. **Remove client limits first (weeks).**
   - Hash each message in the application and send only the digest to the HSM. The sign call takes a digest, so the payload is tiny.
   - Raise signer concurrency to at least rate times latency with headroom, for example 80 in flight. Spread sessions across all partitions.
2. **Add HSM capacity horizontally (weeks to a quarter).**
   - Size to 4,000 a second at about 70% utilisation, so roughly 5,700 a second of planned capacity. At 1,800 per Managed HSM instance that is four instances.
   - If you must *guarantee* the rate with only one partition per instance up, you need five instances at 100% (4,000 ÷ 900) and seven with the same headroom. Learn limits Managed HSM to five instances per subscription per region, so you would span subscriptions or regions.
   - Load-balance across instances: either the same key in each (check how your HSM replicates keys within a security domain), or a key and certificate per instance, if the scheme accepts several.
3. **Change the key hierarchy, within the boundary.** A root key in the HSM certifies several signing keys, each held in its own HSM partition or cluster, so capacity scales with partitions. Keys in an enclave or in application memory are out; that would breach the control.
4. **Batch, where the scheme allows.**
   - Where the rulebook lets one message carry many transactions, such as a bulk credit-transfer message, a single signature covers the batch. Ten transactions a message cuts signing load tenfold.
   - Signing a hash list of many messages is valid only if every receiver verifies that format. Most schemes require a signature per message, so get the scheme's written confirmation first.
5. **Shape the peak.** Sign by settlement deadline: urgent payments first, deferrable bulk spread across the day. A queue that clears before cut-off is acceptable.
6. **Govern it.** The CISO owns the control and the head of payments owns throughput; together they approve the HSM capacity model quarterly. Test month-end at 1.5 times forecast, and track p99 queue age against cut-off and peak HSM utilisation below 70%.

**3. Key trade-offs**

| Lever | Throughput gain | Cost or risk |
|---|---|---|
| Digest-only, more concurrency | Up to the HSM's rate | Little; a signer code change |
| More HSM instances | Linear | HSM cost; key distribution to manage |
| Key hierarchy | Linear with partitions | More certificates to manage and register |
| Bulk messages | Large | Only where the scheme allows; larger blast radius per signature |
| Peak shaping | Clears by cut-off | Some payments settle later in the day |

**Where this stops working:** if the scheme requires one signature per message with one registered key, and that key can live in only one HSM cluster, throughput is capped by that cluster. Then the lever is a faster HSM tier, or a dedicated or payment-specific HSM with a higher sign rate, measured before you buy.

**Edge cases and exceptions:**

- **Key rotation during the peak.** Rolling the signing key or certificate in month-end week makes every receiver switch under load, and any receiver that is late rejects messages. Freeze rotation inside the peak window and schedule it mid-month.
- **Right digest, wrong scheme.** Once the application builds the digest, a mismatch in hash or padding (for example PSS against PKCS#1 v1.5) still gets a signature back from the HSM, but the receiver rejects it. Test end to end against the scheme's own validator before switching.

#### Follow-up question and quick answer

> **Follow-up:** Security proposes caching signatures for identical messages to save HSM calls. Is that sound?
>
> **Quick answer:** Payment messages are almost never identical, because IDs and timestamps differ, and caching risks attaching a signature to the wrong message. The saving is near zero and the risk real, so decline it.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Q907. Key Vault Premium, Managed HSM or Cloud HSM](#sa-m19/h-q907-key-vault-premium-managed-hsm-or-cloud-hsm) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q202. Synchronous audit writes on the order path

> **Scenario.** A high-frequency trading firm must timestamp order events to within 100 microseconds of UTC and keep complete records under MiFID II. Compliance insists every event is written synchronously to an immutable remote store before the order is acknowledged, adding 6 ms to a 200-microsecond order path. How do you meet the clock-synchronisation and record-keeping rules without a durable remote write on the hot path, and how do you prove nothing is lost?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** Compliance has turned a record-keeping rule into a wait on every single order, making the firm's order path about thirty times slower than it was built to be. In high-frequency trading that means losing fills to faster competitors, when the records could be kept complete without the wait.

**The everyday analogy:** On a hospital ward, every dose must be recorded completely and unalterably, yet nobody makes the nurse walk to the records office in another building before the next patient gets their medicine. The nurse writes the bedside chart, a colleague countersigns, the ward camera records the round, and the charts are collected hourly and checked against the pharmacy log. Where the analogy breaks: a missing chart is easy to spot on a ward, but a missing event in a system stays invisible unless sequence numbers and reconciliation are built in to reveal it.

#### Architectural answer

**1. Root cause / core challenge**

The control has been confused with one way of implementing it. A 6 ms remote write on a 200-microsecond path makes the order path 31 times slower, and in high-frequency trading that is the difference between filling and missing.

Separate the two rules:

- **Clock synchronisation.** The EU rules started as RTS 25 (Delegated Regulation (EU) 2017/574). They now sit in Delegated Regulation (EU) 2025/1155, published in the Official Journal in November 2025, which repealed 2017/574 (check the current text for the date each provision applies from). For activity using a high-frequency algorithmic trading technique, the maximum divergence from UTC stays at 100 microseconds. Secondary summaries say the required timestamp granularity has tightened; check the current text. UK firms follow the retained UK version, so confirm which regime applies to each venue.
- **Record keeping.** MiFIR Article 25 requires firms to keep order and transaction data available to the regulator for five years. The records must be complete, accurate and protected from alteration.

Neither rule says "write remotely before you acknowledge". What they need is a **correct timestamp taken at the event** and a **record that can't be lost or altered**. Both can be met off the hot path, provided you can prove completeness. So the real challenge is evidence, not latency.

**2. Production architectural fix**

1. **Make time traceable.**
   - Use PTP from a GNSS-disciplined grandmaster in each colocation site, with hardware timestamping on the trading NICs. Monitor offset continuously and alarm well inside the limit, for example at 25 microseconds (illustrative).
   - Document traceability to UTC and holdover behaviour if GNSS is lost, and timestamp in hardware when the event happens, not when the log is written.
2. **Record without blocking.** Use three independent records, so losing any one is detectable and recoverable:
   - **Wire capture.** A passive network tap with hardware timestamps records every order message out of band. It adds zero latency to the path.
   - **Local journal.** The application appends each event, with a per-session sequence number, to a local persistent journal and to one peer host in the same rack before acknowledging. Measure the cost; it is typically microseconds, not milliseconds. This survives a single-host failure.
   - **Remote immutable store.** A shipper streams the journal asynchronously to a WORM store in another site within seconds, for example an immutable blob container with a time-based retention policy of at least five years.
3. **Prove nothing is lost.**
   - **Sequence gaps.** The store checks per-session sequence numbers continuously and alarms on any gap.
   - **Three-way reconciliation.** Each day, match the journal, the wire capture and the venue's drop copy and execution reports. Every venue-confirmed order must appear in all three, and any mismatch becomes a case with an owner.
   - **Tamper evidence.** Hash-chain each batch, and store the chain head in the immutable store.
   - **Lag as an SLO.** Alarm if the remote store falls more than 5 seconds behind the journal.
4. **Agree the control with compliance as an objective.** Write it as: "complete, accurate, UTC-traceable, tamper-evident, retained five years, and recoverable with no loss beyond a documented window". Then show compliance how each mechanism meets each clause. The second line of defence signs off, and internal audit tests the reconciliation quarterly.
5. **Test the failure modes on purpose.** Kill a trading host mid-burst, cut the shipper and fail the grandmaster. Then show that reconciliation finds and repairs every gap.

**3. Key trade-offs**

| Design | Hot-path cost | Loss window | Evidence burden |
|---|---|---|---|
| Synchronous remote write | About 6 ms | None | Low |
| Local journal plus peer, async ship | Microseconds | Both hosts lost before ship; wire capture covers it | Reconciliation required |
| Wire capture only | Zero | Content the wire doesn't show | High |

Asynchronous designs move effort from latency into operations and audit evidence, and PTP grandmasters and taps are a capital cost per site.

**Where this stops working:** if the firm's regulator or its own policy explicitly requires the remote durable write before acknowledgement, the design is no longer a choice. Then shorten the distance instead: put a replicated, append-only store in the same colocation site, so the synchronous write costs tens of microseconds, and ship to the remote site asynchronously.

**Edge cases and exceptions:**

- **Leap seconds and smearing.** If a leap second is ever announced, a clock that smears it over hours drifts from UTC by far more than 100 microseconds while it does so. Decide in advance whether trading clocks step or smear, and document how timestamps stay traceable through it.
- **The journal itself stalls.** If the local disk fills or the peer host stops acknowledging, the only safe behaviour is to stop accepting orders, never to acknowledge unrecorded ones. Alarm on journal space and peer lag well before then.

#### Follow-up question and quick answer

> **Follow-up:** The grandmaster loses its satellite signal for 40 minutes. Are you still compliant?
>
> **Quick answer:** Only if the holdover oscillator keeps you within the 100-microsecond limit for that long, and you can show it from offset logs. Design for it with a second grandmaster on an independent source, and define a procedure to stop high-frequency strategies if divergence approaches the limit.

> 🔗 **Go deeper:** [Clocks](#sd-coordination/h-clocks) · [WORM audit logs: the tape nobody can rewind](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind) · [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust)

### Q203. Tokenisation vault calls inflate checkout p99

> **Scenario.** A marketplace's checkout calls an external tokenisation vault for every card operation to keep its own services out of PCI DSS scope, adding about 120 ms per call and three calls per checkout, so checkout p99 is 1.4 seconds against an 800 ms target. How do you cut the latency, by reducing calls, tokenising in the client or co-locating the vault, while keeping the scope reduction, and how does each option change the audit?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** Every card payment makes three round trips to an outside service that guards card numbers, and together they push checkout well past its time target. Some shoppers give up, yet the service exists to keep the company's own systems out of a heavy card-security audit, so the fix must keep that protection.

**The everyday analogy:** A jewellery shop keeps every gem in a bank vault across town. For one sale, an assistant drives to lodge the gem, drives back to fetch it for the valuer, then drives again to lodge it for safekeeping. The smarter shop has the customer hand the gem to the vault's courier at the door, and has the vault deliver straight to the valuer. Where the analogy breaks: carrying a gem through the shop doesn't put the whole shop under inspection, but one server touching a card number pulls every connected system into PCI DSS scope.

#### Architectural answer

**1. Root cause / core challenge**

Three serial calls at about 120 ms each cost 360 ms at the median, and more at p99, because each call adds its own tail. The 120 ms is usually not the vault's work but the path: a cross-region round trip, plus a new TLS handshake whenever the client doesn't reuse a connection.

The design question is **why checkout touches the card at all**. The three calls are typically:

1. tokenise the card number the browser sent to your server;
2. detokenise it to call the payment provider;
3. tokenise again to store a reusable credential.

Each one exists only because card data passes through your servers. Remove that and the calls go too.

**How to prove the split:** break each vault call in slow checkouts into connection set-up, TLS, wait and server time, and rank the three calls by contribution.

**2. Production architectural fix**

1. **Reuse connections and run independent work in parallel (days).** Keep a warm HTTP/2 pool to the vault and pick the vault region nearest checkout. Start fraud scoring, stock reservation and shipping quotes in parallel with the card steps. This often takes 120 ms down to 30–50 ms per call (illustrative), with no audit change.
2. **Cut the calls (weeks).**
   - Store the token from the first tokenisation and use it for everything downstream.
   - Replace "detokenise, then call the provider" with the vault's **forwarding proxy**, if it offers one: send the token, and the vault substitutes the card number and forwards the request to the payment provider in one hop.
   - For stored cards, use **scheme network tokens**, so repeat checkouts need no vault call.

   Three calls become one, or none for returning customers.
3. **Tokenise in the client (one to two months).** Hosted payment fields, in an iframe served by the vault or payment provider, send the card number from the browser straight to the vault. Your server receives only a token. The tokenisation call leaves the server's critical path; it runs while the customer types, before they press Pay.
4. **Co-locate the vault (a quarter or more).** Run the tokenisation service yourself, in the same region as checkout. This gives the lowest latency, but you then operate a cardholder data environment.
5. **Guardrail.** Set a checkout latency budget that allows at most one synchronous card-data call. Alert when vault-call p99 exceeds its budget.

**How each option changes the audit** (confirm the outcome with your QSA and acquirer):

| Option | Effect on scope |
|---|---|
| Pooling, parallel calls, fewer calls | None. Card data still never touches your servers after capture |
| Client-side hosted fields | Can reduce scope further for e-commerce. If every payment element comes from the provider's iframe, the merchant may qualify for SAQ A. Since the January 2025 revision, SAQ A drops requirements 6.4.3 and 11.6.1 but adds an eligibility criterion: the merchant confirms its site isn't susceptible to script attacks that could affect its e-commerce systems. A page that runs your own JavaScript to post the card number points towards SAQ A-EP |
| Co-located, self-run vault | Increases scope. The vault, its network segment and everything connected to it are in the cardholder data environment, which usually means a full assessment |

So the options that keep the scope reduction are the first three. Co-location trades scope for milliseconds, and is rarely worth it unless the vault provider can't serve your region at all.

**3. Key trade-offs**

- **Forwarding proxies and network tokens** tie you more closely to the vault provider's features and pricing.
- **Hosted fields** limit styling and validation of the card form, and make the browser page a security control whose script-attack evidence must be maintained.
- **Parallelising checkout steps** means compensating actions when the card fails, such as releasing a stock reservation.

**Where this stops working:** if the business must run card logic itself, for example a custom routing engine that reads the card's issuing range across many providers, the card data must reach your services. Then scope reduction gives way to a well-segmented cardholder data environment, and co-location becomes the right answer.

**Edge cases and exceptions:**

- **3-D Secure challenges sit outside your budget.** When the issuer asks the shopper to approve in a banking app, checkout waits on a human. Measure the 800 ms target on server time and report challenge time separately, or the vault work is judged against a clock it can't control.
- **Hosted fields that never load.** A strict Content Security Policy, a privacy extension or a corporate proxy can block the provider's iframe. Fall back to the provider's hosted payment page, which still keeps card data off your servers.

#### Follow-up question and quick answer

> **Follow-up:** After the change, one vault call remains, with a p99 of 300 ms during sales. What next?
>
> **Quick answer:** Check whether it is the provider's capacity or your connection pool, using the connection spans. If it is the provider, negotiate a latency term and a regional endpoint closer to checkout. Meanwhile, give the call a deadline with a clear retry path, so a slow vault costs a retry, not a failed order.

> 🔗 **Go deeper:** [PCI DSS scope reduction: never touch the card number](#fin-compliance/h-pci-dss-scope-reduction-never-touch-the-card-number) · [Network tokenisation: never hold the card number](#fin-payments/h-network-tokenisation-never-hold-the-card-number) · [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget)

### Q204. Residency split erodes ranking economies of scale

> **Scenario.** A social network must now keep EU and Indian users' personal data in-region, under regulatory and contractual commitments, so its single global ranking cluster becomes three. Each regional cluster sees a third of the traffic, cache hit ratios fall from 92% to 70%, and ranking cost per request rises 45%. How do you redesign the feed pipeline to meet residency without losing economies of scale, and what may still be shared globally?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** Laws and contracts now require European and Indian users' data to stay in their own regions, so one large feed-ranking system has become three smaller ones. Each runs less efficiently, so the same feed now costs nearly half as much again to produce.

**The everyday analogy:** A big city library is split into three branches, because each reader's borrowing record must stay at their home branch. Bestsellers now need three copies, and a rare book is asked for a third as often at each branch. Yet the catalogue, holding no reader's details, stays one shared index. Where the analogy breaks: a book never expires on the shelf, but a cache entry does, so lower demand per item hurts a cache far more than it hurts a library.

#### Architectural answer

**1. Root cause / core challenge**

Splitting a pool loses three economies of scale at once.

- **Cache hit ratio.** A cache hits when an item is requested again before it expires. With a third of the traffic, each long-tail item is requested a third as often per region, so more of them expire unused. Popular items are now cached three times over. The miss rate rose from 8% to 30%, so the backend does **3.75 times** the feature lookups. That alone explains most of the 45%.
- **Headroom.** Peaks in a smaller pool are relatively larger: variability grows roughly with the square root of load, not linearly. Three pools each need a bigger proportional buffer than one.
- **Fixed costs.** Three of every model server, index and control plane, each underused off-peak.

Note what the law asks for. Neither the GDPR nor India's DPDP Act, as enacted, is a blanket localisation law. The strict in-region requirement here comes from the stated regulatory and contractual commitments. Treat those as the constraint, and let counsel and the DPO define exactly which data it covers.

**2. Production architectural fix**

1. **Classify the data, with counsel deciding (month 1).** Ranking uses four kinds of data:

| Data | Typical classification | Where it may live |
|---|---|---|
| User features, interactions, graph, user embeddings | Personal | In-region only |
| Content authored by users in the region | Personal data of the author | In-region, unless counsel agrees otherwise |
| Non-personal catalogue: publisher, brand, licensed media metadata | Not personal | Global |
| Aggregates, such as popularity counts with minimum-count thresholds | Decided by counsel | Global if approved |

   Model weights trained on personal data are a contested category. Get a written decision before sharing them.
2. **Share what may be shared (months 2–3).**
   - **Code, model architecture and the feature pipeline definitions,** deployed identically to every region.
   - **Global training without moving data,** if counsel approves: train in each region and combine weights centrally (federated averaging). If not, train regionally and share only hyperparameters and evaluation results.
   - **One global non-personal cache tier,** replicated to each region, for catalogue and approved aggregate features. This restores hit ratio on the part of the key space that never needed splitting.
3. **Win back the hit ratio in each region.**
   - Give regional caches more memory. Memory is far cheaper than ranking compute, and hit ratio grows with cache size relative to the working set.
   - Lengthen TTLs for stable features, and coalesce requests so concurrent misses for the same item make one backend call.
   - Precompute candidates for active users in-region during off-peak hours, so request-time ranking does less work.

   Getting the regional hit ratio back to 85% halves backend lookups compared with today: a 15% miss rate instead of 30%.
4. **Pool capacity across workloads, not across regions.** Run regional ranking on a shared regional platform with other services that peak at different times, such as batch precomputation overnight. That recovers some multiplexing within each region.
5. **Measure and govern.**
   - Track **cost per 1,000 feed loads per region**, and report the residency premium to the board as a named cost of compliance.
   - Feed p99 and hit ratio per region become SLIs.
   - A data-classification board, with privacy, legal and architecture, owns the shareable list and reviews it each quarter.

**3. Key trade-offs**

- **Federated or regional training** may lower model quality for smaller regions. Measure engagement per region, and accept a gap only if counsel won't approve sharing.
- **Bigger caches and longer TTLs** add memory cost and staleness, and the feed may show slightly older counts.
- **A global non-personal tier** needs strict controls, so personal data never leaks into it by mistake. Enforce it with schema-level tagging and automated checks in the pipeline.
- **Precomputation** wastes work on users who don't open the app.

**Where this stops working:** if more jurisdictions impose in-region processing, each new region adds a fixed cost floor. Past five or six regions, a lighter regional model, or a regional partner-hosted deployment, may beat replicating the full ranking stack.

**Edge cases and exceptions:**

- **Users who travel or move.** An EU user on holiday in India is still served from the EU region, because residency follows the account's data, not the phone's location. Route by home region and accept the extra round trip; a permanent move needs a governed data migration, not a routing change.
- **Small counts identify people.** A popularity count that is safely anonymous worldwide can point at one person in a small regional community. Apply minimum-count thresholds per region before an aggregate joins the global tier.

#### Follow-up question and quick answer

> **Follow-up:** A product manager wants EU users to see trending posts from India. Does residency forbid it?
>
> **Quick answer:** Showing public content across regions is a product and legal question, not a storage one. The usual pattern serves the rendered public post through the content delivery path, while the Indian user's personal data and the EU viewer's interactions stay in their regions. Counsel signs off on the exact data that crosses.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q205. Performance failures found two weeks before launch

> **Scenario.** A group with 70 delivery teams saw 9 of its 14 major launches last year slip or degrade for performance reasons, nearly all discovered in the final two weeks, because its architecture review board approves designs on diagrams with no capacity or latency evidence. How do you embed performance governance in the delivery lifecycle, with non-functional requirements, design-time models, test gates and production reviews, without making the board a bottleneck?

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** Most of the group's big launches stumble because nobody checks whether a design can take the load until a fortnight before go-live. By then the only choices are to delay or to launch something slow, and both cost revenue and trust.

**The everyday analogy:** A wedding venue is built from sketches, and nobody checks whether the dance floor holds 500 guests until the week before the wedding, when everyone is asked to jump on it. A sensible planning office checks load sums on the drawings, waves garden sheds through and saves full review for big halls. Where the analogy breaks: a floor's load follows known physics, but a traffic forecast can be wrong several times over, which is why the 30-day review that recalibrates the model matters more here than any building inspection.

#### Architectural answer

**1. Root cause / core challenge**

Performance is being discovered, not designed. A diagram shows boxes and arrows but no arrival rate, percentile, payload size or dependency limit. So the first real evidence is the pre-launch load test, two weeks out, when the only levers left are slipping or shipping degraded. Nine out of 14 is 64% of major launches.

There are three gaps:

- **No numbers at design.** Nobody writes down peak arrival rate, target p99 or growth, so nothing can be checked.
- **No model.** Nobody multiplies rate by latency to find concurrency, connections, RU/s or HSM operations, so shared limits stay hidden.
- **Evidence arrives too late.** The first test is near launch. The cost of a finding grows by orders of magnitude from design to the final fortnight.

The fix must not route 70 teams through one board meeting. That just replaces late discovery with a queue.

**2. Production architectural fix**

1. **Tier launches by risk at intake.** A two-minute questionnaire covers peak rate, revenue or regulatory impact, new shared dependencies and expected growth.
   - **Tier A:** high load, critical or regulated. About 15% of launches go to performance review.
   - **Tier B:** peer review by a trained performance champion in the domain.
   - **Tier C:** self-certify with the template; sample audits only.
2. **Make non-functional requirements numeric.** A one-page template: peak arrival rate with its source, p99 and p99.9 targets per user journey, payload sizes, data growth over 18 months, dependency budgets and the failure modes to survive, such as losing a zone.
3. **Require a design-time model.** One sheet per Tier A and B design:
   - concurrency per tier by Little's law;
   - a utilisation target per tier from its p99 SLO;
   - every shared limit hit at peak times 1.5: connection pools, partitions, quotas, vendor throttles.

   Reviewers check the arithmetic, not the diagram.
4. **Gate the lifecycle, not the meeting.**

```mermaid
flowchart LR
  A["Intake<br/>risk tier"] --> B["Design<br/>NFRs and capacity model"]
  B --> C["Build<br/>pipeline regression gate"]
  C --> D["Pre-launch<br/>test at 1.5x forecast,<br/>6 weeks out"]
  D --> E["Launch<br/>canary with SLO burn guard"]
  E --> F["30-day review<br/>forecast vs actual"]
  F -.-> B
```

   - **Build:** automated regression gates against baselines (see [Q170](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression)).
   - **Pre-launch:** a production-shaped test at 1.5 times forecast, six weeks before launch, so there is time to fix what it finds.
   - **Launch:** a canary with an automatic rollback when the error-budget burn rate crosses its threshold.
   - **30 days after launch:** compare forecast with actual. Use the gaps to calibrate future models and templates.
5. **Keep the board fast.** It reviews Tier A asynchronously on the model and evidence, with a five-working-day service level. It meets only for disputes and exceptions, and every exception carries an expiry date. The platform supplies the tooling: load-testing service, templates, dashboards and a capacity-model calculator. The board sets standards; it doesn't do the work.
6. **Roll out in phases.**
   - Quarter 1: pilot with the next ten Tier A launches; train 15 champions.
   - Quarter 2: mandatory for Tier A, optional for B.
   - Quarter 3: all tiers.

**Measures of success:**

- launches slipping or degraded for performance, from 9 of 14 towards 2 or fewer;
- median time from finding a performance issue to launch, rising from two weeks to six or more;
- forecast accuracy at the 30-day review;
- the board's review lead time.

**3. Key trade-offs**

- **The templates cost teams time,** about a day per Tier A design. That is cheap next to a slipped launch, but resented if applied to Tier C.
- **Champions need training and protected time.** Without that, peer review becomes rubber-stamping.
- **A pre-launch test six weeks out** tests an incomplete build. Pair it with the pipeline gates, which catch regressions after that point.
- **Tiering can be gamed.** Sample-audit Tier C, and re-tier any launch that fails in production.

**Where this stops working:** for genuinely novel workloads, the model's inputs are guesses. There, governance should demand an early spike test of the riskiest component in month one, rather than a more detailed model.

**Edge cases and exceptions:**

- **New load without a new design.** A marketing campaign on an existing service changes the traffic, not the architecture, so it never reaches intake. Add a trigger: any forecast peak well above the last tested level, say double (illustrative), re-enters intake as a launch.
- **Scaled-down test environments.** A half-size environment hides limits that don't scale with size, such as connection caps, partition counts or a single shared queue. Test those at full size, or model them explicitly.

#### Follow-up question and quick answer

> **Follow-up:** A business sponsor insists on launching despite a failed pre-launch test. Who decides?
>
> **Quick answer:** The accountable business owner decides, on a written risk acceptance that states the expected degradation, the customer impact and the rollback plan. The board records it as a time-boxed exception and makes sure the 30-day review checks what actually happened.

> 🔗 **Go deeper:** [Guardrails vs gates](#ea-governance/h-guardrails-vs-gates) · [Decisions: ADR, RFC and ARB](#ea-cheatsheet/h-decisions-adr-rfc-and-arb) · [Q170. Noisy pipeline gates miss a real regression](#perf-m04/h-q170-noisy-pipeline-gates-miss-a-real-regression)

### Q206. Mandated mesh sidecars break low-latency budgets

> **Scenario.** A group's platform standard mandates a service mesh with mutual TLS sidecars for all 600 services, and its trading and ad-bidding teams report 2 to 4 ms added per hop at p99, which breaks their latency budgets. How do you measure the real overhead, govern exceptions, and decide between a sidecar-less mesh mode, per-workload exemptions with compensating controls or a separate low-latency platform tier?

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** The group sends every service's traffic through security helpers that add a few milliseconds per hop, and for trading and ad bidding those milliseconds decide whether they win. Those teams now miss their deadlines, or are tempted to bypass the standard altogether.

**The everyday analogy:** An office where one guard checks your badge as you leave a room and another as you enter the next. For office work that is fine; for a Formula 1 pit crew passing a wheel from hand to hand, any guard is too many, so the pit lane is fenced and checked at its entrance instead. Where the analogy breaks: a guard is slow every time, but a proxy costs little at the median and hurts mainly when starved of CPU or busy logging, which is why you tune before you exempt.

#### Architectural answer

**1. Root cause / core challenge**

A sidecar mesh puts **two proxies on every hop**: one beside the caller and one beside the callee, each terminating and re-originating mTLS. At p50 that usually costs well under a millisecond. The 2–4 ms the teams see at p99 usually comes from avoidable causes:

- **Throttled sidecars.** CPU limits set too tight for bursts (see [Q193](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use)).
- **Full access logging and telemetry** on every request.
- **Connection churn** between proxies, protocol sniffing, and retries configured in the mesh on top of the client's own retries.

Whether 2–4 ms is acceptable depends on the budget. An ad auction with a 100 ms deadline and five hops loses 10–20 ms, 10–20% of its budget. A trading path measured in hundreds of microseconds can't afford even one proxy.

The governance problem is that the standard mandates a **mechanism** (sidecars), when what the group needs is a set of **control objectives**: encryption in transit, workload identity, authorisation between services and telemetry.

**How to measure the real overhead:**

- Run the same service on the same node pool, with and without injection. Drive it with an open-loop load at production rate, and record p50, p99, p99.9 and CPU for each.
- Repeat after tuning the sidecar's CPU allocation, log sampling and connection pooling.
- Publish **per-hop mesh overhead** as a platform SLI, so the debate starts from data.

Tuning often recovers most of the p99 penalty. What is left is the real cost.

**2. Production architectural fix**

1. **Tune first (weeks).** Size sidecar CPU for peak, turn off full access logs on hot paths, align retry policies, and keep upstream connections warm. Re-measure.
2. **Restate the standard as control objectives, with approved implementations.** Approve three patterns that meet the objectives:

| Pattern | How it meets the controls | Status on AKS, December 2026 |
|---|---|---|
| Sidecar mesh (default) | Proxy mTLS, identity and policy | Istio add-on, supported |
| Sidecar-less (ambient) mesh | Node-level L4 mTLS; optional L7 waypoints | Istio add-on doesn't yet support ambient; Azure Kubernetes Application Network is ambient-based but in preview; self-managed Istio ambient loses add-on support |
| In-process controls | Application-level mTLS with workload certificates, network policy, authorisation in code | Team-owned, with evidence |

3. **Ad bidding: move towards sidecar-less when supported.** Ambient mode removes the per-pod proxies and keeps L4 mTLS at the node. Until a supported option is GA on your platform, keep tuned sidecars, and pilot Application Network outside production.
4. **Trading: a separate low-latency tier.** Dedicated node pools or clusters with whole-CPU pinning, no mesh and in-process mTLS where traffic crosses hosts. Add strict network segmentation, workload identity and per-host intrusion monitoring as compensating controls. This is a **platform variant** with named owners and its own control evidence, not an exemption.
5. **Govern exceptions.**
   - Any exemption needs measured overhead data, the compensating controls mapped to each objective, a security sign-off and an expiry date of 12 months at most.
   - The platform architecture board approves exceptions; the CISO's delegate confirms that the controls are equivalent.
   - Report the number of active exceptions and their age each quarter. A rising count means the standard is wrong.
6. **Measure success** by per-hop overhead at p99 by platform pattern, by the share of services meeting their latency budget, by zero findings on encryption in transit in audit, and by exception count over time.

**3. Key trade-offs**

- **Ambient mode** changes failure domains. A node-level proxy problem hits every pod on that node, and L7 policy needs waypoint proxies, which add a hop back.
- **In-process mTLS** spreads security code across teams and languages, and needs certificate rotation tested per team.
- **A separate tier** costs a second platform to run and audit. Reserve it for workloads whose budgets are below what any proxy can meet.
- **Tuning sidecars** with more CPU and less logging raises cost and reduces visibility on those hops.

**Where this stops working:** if regulation or a client contract requires L7 authorisation and full per-request audit on every hop, a proxy-free path can't provide it. Then the low-latency tier must implement those controls in the application itself, or the latency budget must change.

**Edge cases and exceptions:**

- **The migration window breaks strict mTLS.** While some workloads move to ambient or in-process mTLS and others stay on sidecars, a strict mesh-wide mTLS policy can reject callers mid-move. Allow permissive mode per namespace for a short, dated window, and watch plaintext traffic fall to zero before going strict again.
- **Market data that never touches the mesh.** Multicast or UDP feeds bypass a TCP proxy mesh entirely. Treat them as out of the mesh's scope, with their own segmentation controls, rather than as exceptions to approve.

#### Follow-up question and quick answer

> **Follow-up:** Forty other teams now ask for the same exemption. What do you do?
>
> **Quick answer:** Ask each of them for the measured overhead after tuning, against its own latency budget. Most will fall away. If many still qualify, the default pattern is too heavy for the group, and the board should change the standard, for example by adopting ambient mode once it is supported, rather than issue 40 exceptions.

> 🔗 **Go deeper:** [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) · [Exceptions with an expiry date](#ea-governance/h-exceptions-with-an-expiry-date) · [Q193. CPU limit throttling at 35 percent use](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use)

### Q207. Mandatory content scanning backs up publishing

> **Scenario.** A short-video platform must scan every upload for illegal content before it becomes visible, and the scanning stage is now the bottleneck: at 15,000 uploads a minute, the queue backs up and median time to publish has grown from 20 seconds to 9 minutes during evening peaks. How do you redesign the pipeline for throughput and time to publish, with tiered checks, prioritisation and elastic capacity, without weakening the safety control?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** Every video must be checked for illegal content before anyone can see it, and in the evening the checking can't keep up, so creators wait nine minutes instead of twenty seconds. The checks can't be skipped, so creators post less, or elsewhere, while the pipeline lags.

**The everyday analogy:** Airport security on a holiday weekend: every passport is checked against a watch list in seconds, most bags pass the X-ray belt, a few are opened by hand and a handful of passengers go to a second interview. Hand-luggage-only travellers get their own lane, and nobody boards unchecked. Where the analogy breaks: at an airport every bag goes through the same belt, but here the fast classifier decides who gets the deeper checks, so its recall is itself part of the safety control.

#### Architectural answer

**1. Root cause / core challenge**

Fifteen thousand uploads a minute is 250 a second. By Little's law, a 20-second time to publish means about 5,000 uploads in the pipeline. At 9 minutes it is about 135,000. The scanner is receiving work faster than it completes it, so the backlog builds through the evening and drains overnight.

Three design choices make it worse:

- **One scan path for everything.** Every video gets the most expensive analysis, even when a cheap check would decide it.
- **Serial stages.** Scanning waits for transcoding, so time to publish is their sum.
- **One FIFO queue.** A 10-minute video blocks dozens of short clips behind it.

**Size the gap.** If a full scan needs, say, 8 GPU-seconds per upload (illustrative), the arrival rate needs 250 × 8 = 2,000 GPU-seconds of work every second: 2,000 busy GPU slots. At a 70% utilisation target, provision about 2,900. Compare that with what the evening fleet actually provides; the difference is the backlog growth.

**How to prove it:** chart queue depth, oldest-item age and scanner throughput through an evening, and split time to publish into wait, scan and transcode from traces.

**2. Production architectural fix**

The control is fixed: **nothing becomes visible until every required check has passed**. Every change below reorders or speeds the checks; none removes one.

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

1. **Tier the checks.**
   - **Tier 0:** hash matching against industry lists of known illegal material takes milliseconds. A match blocks the upload and starts the reporting process at once.
   - **Tier 1:** fast classifiers on keyframes and audio clear most content.
   - **Tier 2:** a deep model runs on the uncertain or high-risk share, perhaps 10–20% (illustrative).
   - **Tier 3:** humans review borderline cases.

   Which checks are *required* for each content type, and the keyframe sampling rate, are safety decisions. The trust-and-safety owner makes them, based on measured recall; engineering doesn't change them to save time.
2. **Run in parallel with transcoding.** Scan the uploaded file, or chunks as they arrive, while transcoding runs, and publish when both finish.
3. **Prioritise without starving anyone.**
   - Use separate queues by length class, so short clips never wait behind long videos.
   - Within a class, weight priority by expected audience, with ageing so no upload waits beyond a cap, for example 5 minutes.
   - Priority changes the *order* of scanning, never *whether* an upload is scanned.
4. **Elastic capacity ahead of the curve.**
   - Scale workers with KEDA on queue depth and oldest-item age.
   - GPU nodes take minutes to join, so pre-scale on a schedule before the evening peak, using last week's curve plus forecast growth.
   - Run the backlog tier on spot capacity, but keep the capacity that serves the SLO on regular VMs.
5. **Fail closed, visibly.** If scanners fail, uploads wait and are never published unscanned; the creator sees a "processing" status with an estimate.
6. **SLOs and guardrails.**
   - Time to publish: p50 under 30 seconds and p95 under 2 minutes at peak (illustrative).
   - Alert on oldest-item age.
   - Track the recall of each tier with labelled test sets, so speed work can't quietly erode safety.

**3. Key trade-offs**

| Change | Gain | Cost or risk |
|---|---|---|
| Tiered checks | Most uploads decided cheaply | Tier thresholds must be governed and audited |
| Parallel with transcode | Time to publish is max, not sum | Wasted transcoding on content that is then blocked |
| Length-class queues and ageing | No head-of-line blocking | More queues to operate |
| Scheduled GPU pre-scale | Capacity ready at peak | Paying for idle GPUs if the forecast is high |

**Where this stops working:** if a regulator requires a specific deep analysis on every upload, so tiering can't skip Tier 2, the only levers left are capacity, efficiency per GPU and parallelism with transcoding. Cost then scales linearly with uploads, and the business case has to fund it.

**Edge cases and exceptions:**

- **Live video can't wait.** A live stream is visible as it happens, so scan-before-publish can't apply. It needs a different control, such as a short broadcast delay, real-time sampling and a fast takedown path, agreed with the trust-and-safety owner.
- **When ageing promotes everything.** If the backlog grows beyond what the fleet clears within the 5-minute cap, every item ages into top priority and the queue becomes plain first-in, first-out again. Reordering can't help then; add capacity, or rate-limit new uploads per account.

#### Follow-up question and quick answer

> **Follow-up:** During a breaking-news event, uploads triple for an hour. What do you do?
>
> **Quick answer:** Keep the control and let time to publish stretch, with honest status messages. Burst onto pre-approved spot and on-demand capacity, and prioritise short clips and verified news accounts within the ageing cap. Afterwards, add the event shape to the capacity model.

> 🔗 **Go deeper:** [Deep dive 5 · Moderation, metadata and the publish flow](#sd-case-video/h-deep-dive-5-moderation-metadata-and-the-publish-flow) · [Q162. Running slot booking hot breaks its p99](#perf-m04/h-q162-running-slot-booking-hot-breaks-its-p99) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

### Q208. Rightsizing savings that tripled peak incidents

> **Scenario.** A retail group's FinOps team cut its cloud bill by 18% by enforcing rightsizing recommendations across 2,000 workloads, and peak-season incidents then tripled as databases and caches lost their headroom. How do you set governance that balances cost and performance, with unit cost per order, protected headroom for peak-critical tiers and joint FinOps and SRE sign-off, and how do you show the balance is right?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** The finance team saved money by shrinking servers that looked oversized, but the databases and caches it shrank were only quiet because it wasn't the busy season. When the peak came they ran out of room, and incidents tripled. The saving was paid back, with interest, in lost sales.

**The everyday analogy:** A cricket ground's manager counts turnstile use during a quiet midweek training session and closes half the gates to save on stewards. Then the final arrives, fans queue outside through the first innings, and new gates can't be built on match day. Where the analogy breaks: a full turnstile shows as a queue anyone can see, but a database can hit its binding limit, such as log rate, while the CPU chart the saving was based on still looks idle.

#### Architectural answer

**1. Root cause / core challenge**

The recommendations were right for the window they looked at, and wrong for the year.

- **The lookback misses the peak.** Azure Advisor's VM rightsizing analyses 7 days of data by default, and can look back at most 90. A recommendation made in summer has never seen last November.
- **The metrics miss the binding limit.** Advisor's VM rightsizing considers CPU, memory and outbound network. Databases and caches usually run out of something else first. In Azure SQL's vCore model, the log rate and IOPS limits scale with vCores, so halving vCores halves the write ceiling even if CPU looked idle. Downsizing a cache cuts memory, connections and bandwidth together.
- **Stateful tiers can't scale out in minutes.** Web tiers recover by autoscaling; databases and caches need their headroom before the peak.
- **The incentive was one-sided.** FinOps counted savings, while incident costs landed on SRE and revenue.

**Worked example:** a summer recommendation meets a November peak (illustrative figures).

- In August, an order database on 16 vCores averages 20% CPU over Advisor's default 7-day lookback, so it is cut to 8 vCores.
- Last November's peak used 70% of its log-rate ceiling on 16 vCores.
- Log rate scales with vCores, so the same peak now needs 70% × 2 = 140% of the new ceiling. Writes throttle, checkout queues behind them, and the incident follows.
- Even the 90-day maximum lookback, run in August, covers May to August and never sees November.

**2. Production architectural fix**

1. **Stop the bleeding (this month).** Freeze automated rightsizing on databases, caches, queues and search. Restore their pre-change sizes, or the forecast peak size, at least four weeks before the next peak, then load-test.
2. **Tag criticality and protect headroom.** Every workload gets a `perf-tier` tag:
   - **Peak-critical stateful:** sized to forecast peak times 1.3 (illustrative), using the binding metric (log rate, IOPS, memory, connections). Rightsizing is allowed only off-season, and only with a peak-load test as evidence.
   - **Peak-critical stateless:** may be rightsized, if autoscaling is proven to reach peak in time. Keep minimum replicas for the first minutes of a surge.
   - **Everything else:** automated rightsizing, as today.
3. **Use seasonality-aware sizing.** Size against last year's peak plus growth, not the trailing window. Better still, *schedule* capacity: scale databases up before the season and down after it, which keeps most of the 18% saving without exposure at peak.
4. **Joint sign-off.** A change to a peak-critical tier needs both a FinOps and an SRE approver, recorded in the change. The forum is a monthly cost-and-capacity review co-chaired by the FinOps lead and the head of SRE, with escalation to the CFO's delegate and the CTO.
5. **One scorecard that shows the balance.** Per value stream, each quarter:
   - **Unit cost per order:** cloud cost of the order path divided by orders.
   - **Peak SLO attainment:** checkout p99 within target during the top 50 trading hours.
   - **Capacity-caused incidents:** target zero at peak.
   - **Peak headroom used:** the share of protected capacity actually consumed at peak. Aim for roughly 60–85% (illustrative). Lower means over-provisioned; higher means the next peak will hurt.

   The balance is right when unit cost falls or holds while peak SLO attainment stays on target and capacity incidents stay at zero.
6. **Price the headroom as insurance.** Compare its annual cost with the expected cost of peak incidents: incident minutes, times revenue per minute at peak, times likelihood. Last season's incidents are the measured cost of the 18% saving on these tiers.
7. **Roll out.** Tag and freeze in month 1, restore and test in months 2–3, run the scorecard from the next quarter, and extend the method to the commitment plan (reservations and savings plans) so commitments match scheduled capacity.

**3. Key trade-offs**

| Choice | Saves | Risks |
|---|---|---|
| Blanket rightsizing | Most money | Peak incidents on stateful tiers |
| Protected static headroom | Nothing on those tiers | Paying for idle capacity most of the year |
| Scheduled seasonal scaling | Most of the saving | Forecast error; scale-up operations failing near peak |
| Joint sign-off | Prevents repeats | Slower changes if the forum becomes a queue |

**Where this stops working:** for spiky, unforecastable demand, such as viral promotions or a competitor's outage, a seasonal schedule doesn't help. Then the answer is architectural: read replicas, write queues and load shedding that let stateful tiers absorb surprises, not headroom policy alone.

**Edge cases and exceptions:**

- **Auto-scaling databases.** A database that scales between a minimum and a maximum, such as Azure SQL Database serverless, still needs its maximum set for peak, and a low minimum or auto-pause can mean a slow first minute when a surge starts (check the current docs). Protect the maximum; rightsize only the minimum.
- **Peaks that aren't seasonal.** Payday, a TV advert or a month-end promotion can stress a tier outside the season. Tie protection to the business calendar.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why unit cost per order rose 4% this quarter after the headroom was restored. How do you answer?
>
> **Quick answer:** Show the rise next to its outcome: peak SLO met, and capacity incidents down from last year's count to zero. Then compare it with the measured revenue lost in last season's incidents. If the insurance costs less than the losses it prevents, the 4% is the price of a reliable peak, and the scheduled-scaling plan shows how much of it you can claw back off-season.

> 🔗 **Go deeper:** [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Q162. Running slot booking hot breaks its p99](#perf-m04/h-q162-running-slot-booking-hot-breaks-its-p99) · [Q161. Peak compute that regions could not supply](#perf-m04/h-q161-peak-compute-that-regions-could-not-supply)

> **Mini-challenge:** A payments institution signs every outgoing ISO 20022 message in Azure Managed HSM. A summer cost review sees signing average 1,100 a second and proposes cutting from four instances to two. Month-end is forecast at 4,000 messages a second, and the signer runs 32 sessions with a 10 ms signing round trip. FinOps says two instances are plenty. As the Enterprise Architect, where is the review wrong, and what governance stops it happening again?

<details><summary>Answer</summary>

Learn's scaling guidance gives about 900 RSA-2048 signs a second per partition, and suggests planning on two of an instance's three partitions: about 1,800 an instance. Two instances give 3,600 a second against 4,000, so the queue grows by 400 a second, 1.44 million messages an hour. At a 70% target you need about 5,700 a second, which is four instances. Worse, the signer is already capped: by Little's law, 32 sessions ÷ 0.010 s = 3,200 a second, whatever the HSM can do, so raise it to about 80 in flight. The review's real flaw is its window: a summer average never saw month-end. Tag the HSM as a peak-critical tier with protected headroom, require joint FinOps and SRE sign-off for any change to it, and test month-end at 1.5 times forecast before anything is downsized. See [Q201](#perf-m04/h-q201-hsm-signing-caps-month-end-payment-throughput) and [Q208](#perf-m04/h-q208-rightsizing-savings-that-tripled-peak-incidents).

</details>

## Check your understanding

1. **A designer drop brings 60 times normal traffic, yet the web tier idles at 30% CPU. What saturates first on Azure SQL, and how do you prove it?**

<details><summary>Answer</summary>

The transaction log. Azure SQL governs log generation per database: Learn's tables give General Purpose 50 MiB/s and Business Critical standard-series 96 MiB/s from 8 vCores upwards, so past that size more vCores buy CPU, not log rate. Carts, sessions, reservations and orders all become log bytes on one primary. Prove it with `avg_log_write_percent` pinned near 100 in `sys.dm_db_resource_stats` while CPU is moderate, and `LOG_RATE_GOVERNOR` waits dominating the wait stats. See [Q157](#perf-m04/h-q157-designer-drop-exhausts-sql-log-throughput-first).

</details>

2. **A Standard-tier event hub has 32 partitions at about 1,000 events a second each. Last New Year's Eve peaked at 40,000 uploads a second, and traffic has grown 9% a month for 12 months. What is this year's peak, and how many Standard hubs would bridge it?**

<details><summary>Answer</summary>

1.09^12 ≈ 2.81, so this year's peak is about 112,000 a second. Each hub is capped by its partitions at 32 × 1,000 = 32,000 a second (a namespace's 40 TUs would allow 40,000), so you need 112,000 ÷ 32,000 = 3.5, rounded up to four hubs in separate namespaces: 128,000 a second and 128 consumers. That is only about 14% margin, so also send metadata and a blob reference, never image bytes. Standard can't change the partition count after creation. See [Q163](#perf-m04/h-q163-forecasting-uploads-past-a-fixed-partition-count).

</details>

3. **A load test aimed at 2 million WebSocket connections flattens at 600,000, while the service under test is barely busy. What saturates first?**

<details><summary>Answer</summary>

The load generator. Linux's default local port range, 32768 to 60999, gives about 28,200 ports per source IP towards one destination IP and port, so 21 single-IP engines top out near 600,000 connections, and engine CPU at 95% confirms it. Halve the connections per engine and double the engines: if the plateau moves, the generator was the limit. Mark any run with an engine above 75% CPU as invalid, not failed. See [Q171](#perf-m04/h-q171-load-generators-saturate-before-the-service).

</details>

4. **For an instant-payment rail with a 10-second limit, would you rely on a cold secondary that autoscales, or hold warm capacity? Why?**

<details><summary>Answer</summary>

Hold warm capacity. A cold standby that autoscales takes 20 to 30 minutes to get back to SLO, while the scheme gives the payer's PSP, the payee's PSP and the clearing mechanism 9 seconds in total. Placeholder pods at PriorityClass -10 plus zonal on-demand capacity reservations get there in about 2 to 5 minutes; the reservations bill at pay-as-you-go rates whether used or not. Active-active sized for 100% is warm in seconds, at about double the compute. Measure time to SLO, not time to shift. See [Q175](#perf-m04/h-q175-cold-secondary-region-breaks-the-instant-payment-deadline).

</details>

5. **What happens to European post latency if a single-write Cosmos DB account fails its write region over to North America?**

<details><summary>Answer</summary>

Every write goes to the one write region, whatever the SDK's preferred-region list says, so each European post pays a transatlantic round trip: in the drill, p99 rose from 15 ms to 180 ms. The read region with the next failover priority became the writer, because nobody ranked regions by where the writers are. In a real outage, service-managed failover can take an hour or more. Give a second European region failover priority 1, or move posts to multi-region writes. See [Q177](#perf-m04/h-q177-write-region-failover-moves-european-writes-abroad).

</details>

6. **What happens if payments slow to 30 seconds for three hours without failing, under an SLO of 99.95% within 2 seconds at 100 payments a second?**

<details><summary>Answer</summary>

The SLO burns fast. Thirty days at 100 a second is about 259 million payments, so the 0.05% budget allows about 130,000 slow ones. Three hours at 100 a second is 1.08 million slow payments: about eight months of budget in an afternoon, a burn rate of 2,000 times. But if the impact tolerance counts only failed payments, its clock never starts. The fix is to define a disrupted minute in latency terms too, for example over 10 seconds. See [Q186](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances).

</details>

7. **Pricing calls inventory over one gRPC connection per pod, and calls queue in the client at 20,000 RPS. Would you raise the server's stream limit, or balance calls on the client? Why?**

<details><summary>Answer</summary>

Balance calls on the client. One connection carries at most streams ÷ latency, and a ClusterIP Service pins each connection to one pod, so a few inventory pods run hot while the average looks idle. Raising `MaxStreamsPerConnection` hides the imbalance and invites write contention and TCP head-of-line blocking, which Learn advises against. Use a headless Service, a `dns:///` address with the `round_robin` policy and a periodic DNS refresh, so calls spread evenly with no proxy hop. See [Q196](#perf-m04/h-q196-single-grpc-connection-queues-pricing-calls).

</details>

8. **Uploads arrive at 15,000 a minute, and median time to publish is 9 minutes. Roughly how many uploads are in the pipeline, and how many GPU slots do you need if a full scan takes 8 GPU-seconds (illustrative) and you target 70% utilisation?**

<details><summary>Answer</summary>

15,000 a minute is 250 a second. By Little's law, 250 × 540 seconds is about 135,000 uploads in the pipeline, against about 5,000 at the old 20 seconds. Scanning needs 250 × 8 = 2,000 GPU-seconds of work every second, which is 2,000 busy slots. At a 70% target, provision 2,000 ÷ 0.7, about 2,900. Tiered checks shrink that cost for most uploads, because only the uncertain share needs the deep model. See [Q207](#perf-m04/h-q207-mandatory-content-scanning-backs-up-publishing).

</details>

> **Module 4 is complete.** All 208 answers in the bank are published; each question number in the [master index](#perf-index) links straight to its answer.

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
