---
title: Module 7 answers · Performance fundamentals through real incidents (Q313–Q359)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 7 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering percentiles and averages, Little's law and queueing, latency budgets and the numbers to know, caching fundamentals, throughput and Amdahl's law, and reading saturation and error signals, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 7 of the performance engineering interview bank. The scenarios cover percentiles and averages, Little's law and queueing, latency budgets and the numbers to know, caching fundamentals, throughput and Amdahl's law, and reading saturation and error signals, drawn from banking, e-commerce and social networks.

**All 47 answers are here: Q313–Q359.** 32 are pitched at Solution Architect level and 15 at Enterprise Architect level; each answer says which. The previous module is [Module 6 answers](#perf-m06). The next module continues in [Module 8 answers](#perf-m08). The titles are also listed in the [master index](#perf-index/h-module-7-performance-fundamentals-through-real-incidents-q313-q359).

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

## Percentiles, averages and what users actually feel (Q313–Q320)

### Q313. Shoppers meet the p99 on every visit

> **Scenario.** A fashion retailer's product API has an average latency of 120 ms and a p99 of 1.8 s, and the team calls the slow 1% an edge case. A typical shopping session makes 70 API calls before checkout. What share of sessions see at least one call at p99 or slower, and why should that change which percentile the team targets and how it is reported?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** one API call in a hundred is very slow, and the team thinks that is rare. But a shopper doesn't make one call; they make seventy on the way to checkout. Rare per call becomes common per visit, and the shopper who waits two seconds on a product page is the one who leaves.

**The everyday analogy:** a long drive across town passes 70 traffic lights. Any single light only rarely holds you for a full two minutes, so each light feels harmless. Over 70 lights, though, you will probably hit at least one long red on most journeys. Where the analogy breaks: traffic lights are roughly independent, but slow API calls often cluster on the same slow server or the same heavy shopper, so some sessions get many slow calls and others none.

#### Architectural answer

**1. Root cause / core challenge**

A **percentile** is the value below which a given share of measurements fall: p99 = 1.8 s means 99% of calls finish faster than 1.8 s and 1% take 1.8 s or longer. The **average** (mean) is the total time divided by the number of calls; it says nothing about how bad the slow ones are.

The team is reasoning per call. Shoppers experience sessions. Assuming calls are independent:

1. Chance one call is faster than p99: 0.99.
2. Chance all 70 calls are faster: 0.99 to the power 70.
3. 0.99 to the power 10 is about 0.904; 0.904 to the power 7 is about 0.495.
4. So about **49.5% of sessions see no slow call, and about 50.5% see at least one.**

The "edge case" touches half of all shoppers. The same sum at p99.9 gives 1 − 0.999 to the power 70, about **6.8%**. To keep 99% of 70-call sessions clear of the slow tail, each call would need to be fast at about the **p99.986** level, because 0.99986 to the power 70 is about 0.99.

It gets worse when a page fires calls in parallel: the page waits for the slowest one, so the tail decides page time.

**How to prove it:** stop guessing independence and measure sessions directly. Application Insights records a `SessionId` on each request in the `AppRequests` table, so you can count sessions that met a slow call:

```kusto
// Share of sessions with at least one call of 1.8 s or more
AppRequests
| where TimeGenerated > ago(1d) and AppRoleName == "product-api"
| summarize slow = countif(DurationMs >= 1800), calls = count() by SessionId
| where calls >= 20
| summarize pctSessionsHit = 100.0 * countif(slow > 0) / count()
```

If the measured figure is well below 50%, slow calls are clustering on a minority of sessions; find out which (device, region, basket size, pod).

**2. Production architectural fix**

1. **Report session-level experience first.** The headline becomes "share of sessions in which every call finished under 1 s" (an illustrative threshold), alongside per-call p50, p99 and p99.9. Drop the average from the headline; keep it only for cost and capacity sums.
2. **Target the percentile the session maths demands.** For a call made 70 times per visit, p99 is a mid-journey number. Hold the product API to p99.9 at least, and track the session SLI as the true objective. An **SLI** (service level indicator) is the measured number; an **SLO** (service level objective) is the target you set for it.
3. **Cut the number of calls.** A backend-for-frontend (one API shaped for the page) that returns the product, price and stock in one response turns several exposures to the tail into one. Going from 70 calls to 30 drops the "at least one slow call" share from about 50% to about 26% (1 − 0.99 to the power 30), with no tail work at all.
4. **Then shrink the tail itself.** Break down the slowest 1% by pod, dependency and payload; common causes are garbage-collection pauses, cold cache entries and one slow downstream. For idempotent reads, a hedged request (a second copy sent after, say, the p95 time) can trim the tail at a small extra load.
5. **Guardrail.** Alert on the session SLI's error budget, not on average latency.

**3. Key trade-offs**

- **p99.9 needs volume.** You need thousands of calls per window for a stable estimate; low-traffic endpoints will look noisy.
- **Fewer, larger calls** add a backend-for-frontend to own, and a slow part of the bigger response now delays the whole response.
- **Hedging** adds load (often a few per cent) and must never be used for writes.

**Where this stops working:** the 50% figure assumes independent calls. If slowness is concentrated on a few users (one region, very large baskets), fewer sessions are hit but those are hit repeatedly, and you need segmentation rather than a single percentile.

**Edge cases and exceptions:**

- **Sampling skews the count.** If telemetry is sampled, each stored row stands for `ItemCount` requests; sampled sessions may be partly missing. Use full counts for the session SLI or weight by `ItemCount`.
- **Background calls don't hurt.** A slow prefetch the shopper never waits for shouldn't count; tag calls as blocking or background and compute the session SLI from blocking calls only.

#### Follow-up question and quick answer

> **Follow-up:** The product owner asks for one number for the quarterly review. Which do you give?
>
> **Quick answer:** The share of shopping sessions in which every blocking call finished under the agreed threshold, trended weekly. It maps straight to what a shopper felt, and it moves when either the tail or the call count improves.

> 🔗 **Go deeper:** [Why averages lie: a worked example](#sre-slos/h-why-averages-lie-a-worked-example) · [Q192. Eighty-shard fan-out turns p99 into p50](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50) · [Q428. Fast API calls but four percent slow journeys](#perf-m09/h-q428-fast-api-calls-but-four-percent-slow-journeys)

### Q314. Averaging pod p99s hides a 600 ms tail

> **Scenario.** A payments API runs on 40 pods, and its dashboard shows p99 as the average of the pods' own p99 values: 150 ms. After a customer complaint, an engineer computes p99 from all requests together and gets 600 ms. Two pods on a degraded node serve 5% of traffic, and a fifth of their requests take longer than 600 ms. Why can't percentiles be averaged, and how should the dashboard compute them?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the dashboard takes forty "worst 1%" numbers, one from each server, and averages them. Two sick servers produce most of the slow payments, but in the average they are just two votes out of forty. Customers feel the 600 ms tail; the dashboard shows 150 ms and everyone relaxes.

**The everyday analogy:** a chain of 40 bakeries reports each shop's "longest queue of the day", and head office averages them. Two shops next to a broken railway station have huge queues, but averaged with 38 quiet shops they vanish. Ask instead "how long did the slowest 1% of all customers wait?" and the two shops dominate the answer. Where the analogy breaks: bakeries have fixed queues you can see; a pod's tail depends on what the load balancer sends it, so it can move between pods within minutes.

#### Architectural answer

**1. Root cause / core challenge**

A p99 is a **rank**: the value that 99% of a particular set of requests beat. Each pod's p99 describes only that pod's requests. Averaging 40 of them has two flaws:

- It weights every pod equally, whatever traffic it serves.
- It treats a rank as if it were a quantity you can add. Prometheus's own guidance warns that averaging quantiles produces statistically meaningless results.

The sum with the scenario's numbers, using 100,000 requests to keep it concrete:

1. Degraded pods serve 5%: 5,000 requests.
2. A fifth of those take over 600 ms: 1,000 requests.
3. 1,000 of 100,000 is **1%**, so the slowest 1% of all requests is made up entirely of these, and the true p99 sits at about **600 ms**.

Meanwhile, illustratively, if the 38 healthy pods show p99 of 120 ms and the 2 bad pods 900 ms, the average is (38 × 120 + 2 × 900) / 40 = (4,560 + 1,800) / 40, about **159 ms**. The dashboard's 150 ms is exactly this kind of number.

**How to prove it:** compute p99 over all requests from raw telemetry, then by pod, and put each pod's traffic share next to its p99. The two bad pods stand out on both.

**2. Production architectural fix**

1. **Mitigate now.** Cordon and drain the degraded node so its pods are rescheduled onto healthy nodes, and confirm the overall p99 drops.
2. **Compute the percentile from the combined distribution.** Three correct ways:
   - **Raw events:** `percentile(DurationMs, 99)` over all requests. Kusto returns a nearest-rank estimate using the T-Digest algorithm (a compact summary of a distribution).
   - **Histograms with shared buckets:** each pod counts requests into the same latency ranges; you add the counts across pods and read p99 from the sum. Counts add up correctly; percentiles don't.
   - **Mergeable digests:** Kusto's `tdigest()` per pod, then `tdigest_merge()` and `percentile_tdigest()`, gives a correct fleet p99 from per-pod summaries.

```kusto
// Fleet p99 from per-pod digests, next to the wrong average
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "payments-api"
| summarize d = tdigest(DurationMs), p99 = percentile(DurationMs, 99),
            n = count() by AppRoleInstance
| summarize fleetP99 = percentile_tdigest(tdigest_merge(d), 99),
            wrongAvgP99 = avg(p99), pods = count()
```

3. **Add a "worst pods" panel.** Show the top five pods by p99 with their traffic share, so a sick node is visible in seconds.
4. **Guardrail.** Ban averaged percentiles in the dashboard standard. Prefer histogram metrics over pre-computed per-pod percentiles (Prometheus-style summaries can't be aggregated at all), and enable outlier ejection in the load balancer or mesh so a slow pod gets less traffic.

```mermaid
flowchart LR
  P1["Pod 1 bucket counts"] --> SUM["Add counts per bucket"]
  P2["Pod 2 bucket counts"] --> SUM
  P40["Pod 40 bucket counts"] --> SUM
  SUM --> R["Read p99 from the total: about 600 ms"]
  Q1["Pod 1 p99"] --> AVG["Average of 40 p99s"]
  Q40["Pod 40 p99"] --> AVG
  AVG --> W["Wrong answer: about 150 ms"]
```

**3. Key trade-offs**

| Method | Accuracy | Cost |
|---|---|---|
| Raw events | Best | Log volume and query cost at high traffic |
| Shared-bucket histograms | Limited by bucket width | Cheap; buckets must be chosen well |
| Merged digests | Good, small error near the tails | Needs a query engine that supports them |

**Where this stops working:** if telemetry is heavily sampled, the rare slow requests may be under-represented, and even a correctly merged p99 is wrong; keep unsampled histograms for latency SLIs.

**Edge cases and exceptions:**

- **Different bucket layouts per pod.** If one deployment uses other boundaries, summed buckets no longer line up; enforce one layout per metric in the shared library.
- **Pods restarting mid-window.** A pod that lives two minutes has a tiny sample and a wild p99; per-pod panels should hide pods under a minimum request count.
- **Weighted by sampling.** With sampled rows, use `percentilesw(DurationMs, ItemCount, 99)` so each row counts for the requests it represents.

#### Follow-up question and quick answer

> **Follow-up:** Can you at least average p50s across pods?
>
> **Quick answer:** No, for the same reason: medians are ranks too. Averages of means are fine only when weighted by request count; for any percentile, combine the counts or the raw data, never the results.

> 🔗 **Go deeper:** [Computing percentiles honestly: histograms and bucket boundaries](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Q173. Five tools and no comparable percentiles](#perf-m04/h-q173-five-tools-and-no-comparable-percentiles)

### Q315. Bimodal feed latency the average describes nobody

> **Scenario.** A social app's feed API reports an average latency of 300 ms, with an alert above 400 ms. In reality, 85% of requests are cache hits served in about 40 ms and 15% are misses that take about 1.8 s, so almost no request takes anything like 300 ms. Last week the miss rate rose to 20% and the alert stayed quiet. What should the team plot and alert on instead, and what is the average hiding?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the feed is either very fast or very slow, with almost nothing in between. Averaging the two produces 300 ms, a speed no user ever gets. When more users started getting the slow version, the average crept up but not enough to trip the alarm.

**The everyday analogy:** at a railway station, trains are either the 4-minute metro or the 60-minute delayed express. The departure board reports an "average wait" of 12 minutes, which nobody on the platform has ever waited. When more expresses run late, the average creeps up a little while far more passengers stand in the cold for an hour. Where the analogy breaks: commuters can see which train they're on; your feed users can't tell a cache miss from a broken app, so they just leave.

#### Architectural answer

**1. Root cause / core challenge**

The distribution is **bimodal**: it has two humps, one for cache hits and one for misses. A **cache hit** means the answer was already stored nearby; a **miss** means it had to be built from the source. The average of a two-hump distribution falls in the empty valley between them.

The sums, step by step:

1. At 15% misses: 0.85 × 40 + 0.15 × 1,800 = 34 + 270 = **304 ms**.
2. At 20% misses: 0.80 × 40 + 0.20 × 1,800 = 32 + 360 = **392 ms**, still under the 400 ms alert.
3. The alert fires only when 40 + 1,760 × miss rate passes 400, that is when the miss rate passes about **20.5%**.

So the "latency alert" is really a badly labelled "miss rate above 20.5%" alarm. It ignored a one-third rise in slow requests (15% to 20% of users getting 1.8 s), and it would also ignore misses getting slower if hits got a little faster at the same time.

**What the average hides:** how many users are in the slow hump, and how slow that hump is. Those are two separate numbers with two separate causes (cache effectiveness and the cost of a miss).

**How to prove it:** plot a latency **histogram** or **heatmap** (time on one axis, latency bands on the other, colour for count). Two bright bands at 40 ms and 1.8 s appear immediately, and the upper band thickens last week.

**2. Production architectural fix**

1. **Plot the shape, not a point.** A heatmap of feed latency, plus p50, p95 and p99 lines. With 15% misses, p50 is about 40 ms and p95 and p99 sit in the 1.8 s hump; when the miss rate moves, p90 jumps between the humps, which is a clear signal.
2. **Split by outcome.** Record the cache outcome on each request (a custom property such as `cache=hit|miss`) and chart hit ratio and miss-path p95 as two lines. Now you know which cause moved.

```kusto
// shape only - check the current docs; assumes a "cache" custom property
AppRequests
| where TimeGenerated > ago(7d) and Name == "GET /feed"
| extend cache = tostring(Properties["cache"])
| summarize n = count(), p95 = percentile(DurationMs, 95)
    by cache, bin(TimeGenerated, 1h)
```

3. **Alert on a threshold SLI.** Define "good" as a feed request served in under 500 ms (illustrative). At 15% misses, about 85% are good; at 20%, 80%. Set an SLO such as 85% good and alert on how fast the error budget (the allowed share of bad requests) is being spent. Last week's change would have burned the budget at about 1.3 times the allowed rate (20% bad against 15% allowed) and fired a slow-burn alert.
4. **Shrink the slow hump.** 1.8 s for a miss is the real problem: precompute feeds for active users, serve a stale feed while refreshing in the background, and find what made the miss rate rise (a TTL change, eviction from a full cache, a new feed type).

**3. Key trade-offs**

- **Threshold SLIs** need you to pick "good" up front, which forces a product conversation; that is a feature, not a cost.
- **Per-outcome labels** add metric series; keep the label to two or three values.
- **Precomputing feeds** spends compute and storage on users who may not open the app.

**Where this stops working:** if the distribution is smooth and single-humped, a percentile line alone is enough and the heatmap adds little; the split matters when there are distinct paths (hit and miss, cold and warm, region A and B).

**Edge cases and exceptions:**

- **Partial hits.** A feed assembled from 20 cached items and 2 fetched ones is neither hit nor miss; record the number of misses per request, not a yes or no.
- **Errors that return fast.** A miss that times out and returns an empty feed in 50 ms looks like a hit on a latency chart. Count empty or degraded responses as bad in the SLI.
- **Day-night mix.** At night fewer users are active, so caches are colder and the miss share rises; compare like hours, not the daily average.

#### Follow-up question and quick answer

> **Follow-up:** Product asks why the average went from 304 to 392 ms when "only" 5% more requests missed.
>
> **Quick answer:** Each extra miss adds about 1.76 s over a hit, so 5% more misses adds about 0.05 × 1,760 = 88 ms to the average. The average moves with the miss rate times the miss penalty; that's why you watch both separately.

> 🔗 **Go deeper:** [The latency SLI is a threshold, not an average](#sre-slos/h-the-latency-sli-is-a-threshold-not-an-average) · [1. Why cache: the numbers](#sd-caching/h-1-why-cache-the-numbers)

### Q316. Monthly p95 SLA hides the payroll-hour peak

> **Scenario.** A transaction bank promises corporate clients a p95 API response under 500 ms, measured over each calendar month, and the monthly figure is 210 ms. Its largest client submits payroll files in a two-hour window on the last working day, about 3% of the month's calls, when p95 reaches 2.8 s, and the client is threatening to invoke the SLA. Why does a monthly window dilute the peak, and how would you redefine the measure in the next contract?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank promises fast responses "on average across the month", and it meets that easily. But the client's most important two hours, payroll day, are slow, and they happen to be the hours the client cares about most. The contract measures the wrong thing, so the bank is technically compliant and commercially at risk.

**The everyday analogy:** a wedding caterer promises that 95% of dishes all month will reach the table within 15 minutes. They serve hundreds of quiet weekday lunches perfectly, then the one big wedding on Saturday waits 45 minutes for every course. The monthly figure still looks excellent, and the bride is still furious. Where the analogy breaks: the caterer knows the wedding date months ahead; a bank often does too (payroll is on a calendar), which makes ignoring the peak harder to defend.

#### Architectural answer

**1. Root cause / core challenge**

An **SLA** (service level agreement) is a contractual promise with consequences; an SLO is the internal target behind it. The **measurement window** is the period over which the percentile is computed. A long window mixes the peak with hundreds of quiet hours.

The arithmetic shows the monthly window can't see this peak at all, using 1,000,000 calls a month (illustrative):

1. The payroll window holds 3%: **30,000 calls**.
2. A monthly p95 allows 5% of calls to be slow: **50,000 calls**.
3. Even if **every** payroll call took 2.8 s, they are only 30,000 slow calls, fewer than the 50,000 the p95 ignores.
4. So the monthly p95 is set by the other 97% of calls: about 210 ms.

The window could be completely broken and the SLA would still pass. That is dilution: the measure is mathematically blind to any problem shorter than about 5% of the month, roughly 36 hours of evenly spread traffic.

**How to prove it:** compute the client's p95 per hour for the last six months. The last-working-day hours will stand out each month, along with any others the monthly figure hid.

**2. Production architectural fix**

1. **Fix this month's peak first.** The peak is predictable, so pre-scale before the window (for example with a KEDA Cron scaler, which sets replicas between a `start` and `end` cron expression), and move payroll file intake to an asynchronous pattern: accept the file, acknowledge immediately, process it in the background and report status.
2. **Redefine the SLI around short windows.** Propose for the next contract:
   - **Per-client, per-hour:** in each clock hour with at least a minimum number of calls (say 500, illustrative), at least 95% of that client's calls complete under 500 ms.
   - **A budget of bad hours:** at most a small number of failing hours a month (agreed with the client), so one bad hour is visible and countable.
   - **A named critical window:** payroll and month-end windows get their own target, because the client declares them in advance with expected volumes.
3. **Measure file journeys as journeys.** A payroll file is not "an API call"; add a file-level SLI such as "acknowledged in under 5 s and fully processed within 30 minutes" (illustrative), which matches what the client's treasurer cares about.
4. **Make the client part of the capacity plan.** The contract asks for a volume forecast for critical windows; the bank commits capacity against it. Volume above forecast falls under a softer target.
5. **Govern it.** Transaction banking product owns the SLA wording; SRE owns the SLI definition and data; legal and commercial approve. Success is measured by the number of client escalations and by bad-hour counts trending down, reported in a monthly client service review.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Hourly windows | Peaks become visible and contractual | More breaches to report; needs headroom for peak hours |
| Minimum call count per window | Avoids noisy breaches in quiet hours | Slightly more complex wording |
| Declared critical windows | Capacity matched to real demand | Clients must forecast; disputes over undeclared spikes |

**Where this stops working:** for clients with very low volume (tens of calls an hour), an hourly p95 is noise; switch to a count-based measure such as "no more than N calls over 2 s per day".

**Edge cases and exceptions:**

- **Bank holidays move the window.** "Last working day" shifts with holidays and differs across countries; drive the critical-window calendar from the payments calendar, not a fixed date rule.
- **Client-side retries.** If the client's system retries timed-out calls, a slow hour also becomes a heavy hour; count retries separately so the bank isn't penalised twice, and the client sees their own retry storm.
- **Shared estate.** Other clients' payroll runs land on the same day; the capacity plan must sum all declared windows, not treat each client alone.

#### Follow-up question and quick answer

> **Follow-up:** Commercial worries that hourly windows will cost penalties on every bad hour. What do you say?
>
> **Quick answer:** Price the risk honestly: today the bank is exposed to a client walking away over a measure it can't defend. A bad-hour budget with a credit only beyond it keeps penalties bounded while making the peak a shared, visible commitment.

> 🔗 **Go deeper:** [Request-based vs window-based SLIs](#sre-slos/h-request-based-vs-window-based-slis) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q317. Nine declined authorisations a second at p99.9

> **Scenario.** A card issuer's authorisation service handles 9,000 transactions a second at peak. Its p99 is 90 ms, well inside target, but its p99.9 is 1.2 s, and the processor declines any response slower than 1 s. The team argues that 0.1% is noise. How many customers a second, and an hour, does that tail turn into declines at peak, and which percentile should this service be held to?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when you tap your card, the bank has under a second to say yes. Almost every answer is quick, but one in a thousand is too slow, and a too-slow answer counts as a "no". At this bank's volume, one in a thousand is thousands of embarrassed customers at tills every hour.

**The everyday analogy:** a stadium has turnstiles that lock automatically if a ticket takes more than a second to scan. Nearly every ticket scans instantly, so the operator calls the lock-outs rare. But with tens of thousands of fans arriving at once, "rare" is a steady stream of people stuck at the gate arguing with stewards. Where the analogy breaks: a locked-out fan can try again in seconds; a declined card often ends the sale, and a retry may be declined again or flagged as suspicious.

#### Architectural answer

**1. Root cause / core challenge**

**Authorisation** is the issuer's yes-or-no answer to a card payment, sent back through the **processor** (the network intermediary that carries the request and enforces the 1 s deadline). p99.9 = 1.2 s means at least 0.1% of transactions take 1.2 s or longer, and every one of those is beyond the 1 s deadline.

Step by step at peak:

1. 0.1% of 9,000 a second = 9,000 × 0.001 = **at least 9 declines a second**.
2. Per hour: 9 × 3,600 = **at least 32,400 declined customers**.
3. "At least", because the transactions between 1.0 and 1.2 s are declined too, and the p99.9 alone doesn't tell you how many there are.

Why "noise" is the wrong word: the percentile that matters is set by the **hard deadline**, not by habit. p99 = 90 ms describes the 99th customer in a hundred; the deadline cares about the 1,000th. At this volume, every 0.01% of transactions is 0.9 customers a second, about **3,240 an hour**.

Tails this far out usually have a specific cause: garbage-collection pauses, a lock wait on a hot account, a connection being re-established, or a slow dependency (such as fraud scoring) with no timeout of its own.

**How to prove it:** count directly rather than inferring from percentiles: the number of responses slower than 1 s per minute, from server spans, reconciled against the processor's decline reports for timeouts. Then break the slow ones down by dependency span to find what they share.

**2. Production architectural fix**

1. **Hold the service to a deadline-based SLI.** "Share of authorisations answered within 800 ms (an internal deadline with margin for network)", with a target such as 99.99% (illustrative). At 9,000 a second that still allows 0.9 a second over, so the target is a conversation with the business about the acceptable decline count, in customers, not percentages.
2. **Propagate the deadline.** Every internal call gets what is left of the budget, not a fixed timeout. If fraud scoring hasn't answered by, say, 600 ms (illustrative), the service stops waiting.
3. **Have a fallback decision ready.** When a dependency misses its slice of the budget, decide with a simpler rule set (for example, approve low-value transactions for good customers within a limit, decline risky ones). This is a business risk decision: fraud and credit teams must sign off on it.
4. **Attack the tail causes found in the traces:** tune garbage collection, keep warm connection pools, remove synchronous calls that can be precomputed, and split hot-account locking.
5. **Guardrail.** Alert on the count of over-deadline responses per minute, and add p99.9 and p99.99 to the dashboard. At 9,000 a second, p99.99 has about 54 samples in its tail every minute, so it's measurable.

**3. Key trade-offs**

- **Fallback decisions** cut declines but approve some transactions with less scrutiny; the fraud loss must be weighed against lost sales and customer harm.
- **Tight internal deadlines** mean some slow-but-correct answers are thrown away and replaced by the fallback.
- **Tail work is expensive engineering** for 0.1% of traffic, but at this volume 0.1% is the whole complaint queue.

**Where this stops working:** if the slow 0.1% are slow because a downstream system (the core ledger, say) is genuinely saturated at peak, deadlines and fallbacks only shift the pain; you need capacity or a design change in that dependency.

**Edge cases and exceptions:**

- **Retries double the damage.** A declined customer often taps again; a retry storm during a slow minute raises load further. Detect repeat attempts from the same card within seconds and track them as one customer.
- **Off-peak tails differ.** At 500 transactions a second, p99.9 rests on only 30 samples a minute, so it jumps around; set alerts on counts with a minimum volume.
- **Clock skew.** If the processor's clock and yours disagree, your "under 1 s" may be their "over 1 s"; reconcile against their reported timeouts, not just your own spans.

#### Follow-up question and quick answer

> **Follow-up:** The team says p99.99 is impossible to engineer for. How do you respond?
>
> **Quick answer:** Don't engineer for a percentile; engineer for the deadline. Deadline propagation plus a fallback decision makes the 1 s limit a design property: the service answers by 800 ms whether or not every dependency did, so the tail is capped by construction.

> 🔗 **Go deeper:** [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills) · [The cost of each extra nine](#sre-slos/h-the-cost-of-each-extra-nine)

### Q318. Mean latency KPI improves while complaints double

> **Scenario.** A social media group's board tracks one KPI, mean API response time across 600 services, and it improved 25% this year. Meanwhile, median feed load time slowed by a fifth and complaints about slowness in app-store reviews doubled. Most of the gain came from a new presence heartbeat that answers in 4 ms and is now 40% of all calls. Why did the KPI improve while users suffered, and what would you put in front of the board instead?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the board's speed score went up because a new, trivially fast background call now makes up almost half of all traffic. Real things users do, like opening their feed, got slower. The score measures what the servers do most often, not what users wait for.

**The everyday analogy:** a hospital pharmacy reports its average wait per customer. It starts counting everyone who drops off a prescription slip and walks away in ten seconds. The average wait halves, while patients waiting for their actual medicines sit longer than ever. Where the analogy breaks: the slip drop-off at least involves a person; the heartbeat is a machine talking to a machine, which no user notices at all.

#### Architectural answer

**1. Root cause / core challenge**

A **KPI** (key performance indicator) is the number leaders steer by. This one is a **mean across all calls**, so every call has equal weight, whether it is a feed load a person waits for or a **presence heartbeat** (a tiny background "I'm online" ping the app sends every few seconds). When the mix of calls changes, the mean changes even if no call gets faster. This is a **mix shift**.

Worked through with illustrative numbers:

1. Suppose last year's mean was 200 ms.
2. A 25% improvement makes this year's mean 150 ms.
3. Heartbeats are 40% of calls at 4 ms, contributing 0.4 × 4 = 1.6 ms.
4. The other 60% must contribute 150 − 1.6 = 148.4 ms, so their own mean is 148.4 ÷ 0.6, about **247 ms**.
5. From 200 to 247 ms is about **24% slower** for everything except the heartbeat.

That matches the user story: feed load slowed by a fifth while the KPI "improved" by a quarter. The heartbeat added cheap volume; it didn't remove any slowness.

A second flaw: a server-side mean can't see device time, mobile networks or rendering, which is where users feel "slow".

**How to prove it:** recompute the KPI excluding machine-to-machine calls, and separately weight by user journey. Plot the share of each call type over the year; the heartbeat line will rise as the KPI falls.

**2. Production architectural fix**

1. **Replace the board KPI with journey experience.** Pick four or five **critical user journeys** (a journey is a task a person completes, such as "open feed", "post a photo", "send a message", "start a video"). For each, report the **share of journeys completed under a threshold** measured on the device, plus p75 and p95 trend.
2. **Show one composite and the parts.** The board sees one "good experience" score (the journey shares weighted by how often users do them) with the five lines underneath, plus the app-store slowness complaints per million sessions as an outside check.
3. **Keep service metrics in engineering.** Per-service p99 and error rates stay on team dashboards and SLOs; they're inputs, not the board story.
4. **Set rules for what counts.** Background, health-check and heartbeat calls are excluded from experience metrics by definition, using a tag every service library sets.
5. **Govern and phase it.** The CTO and the chief product officer co-own the journey definitions; an SLO council of journey owners reviews them quarterly. Phase 1 (one quarter): instrument the five journeys on the main apps with real-user monitoring. Phase 2: show old and new KPIs side by side for two board meetings so the board learns why they differ. Phase 3: retire the mean. Success is measured by the new score tracking complaint and retention trends.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Device-side journey metrics | Measures what users feel | SDK work in apps; consent and privacy review |
| Few journeys | Board can follow it | Some teams' work isn't visible at board level |
| Threshold-based shares | Easy to explain ("92% of feed loads were fast") | Thresholds need product agreement and periodic review |

**Where this stops working:** if the product changes shape (a new main surface such as short video), the chosen journeys stop representing users; review the journey list when the product does.

**Edge cases and exceptions:**

- **Faster failures look good.** A journey that errors in 200 ms is fast but bad; count failed and abandoned journeys as not good.
- **Device mix shifts.** If many new users join on older phones, journey times rise with no code change; segment by device class before blaming teams.
- **Gaming the threshold.** Teams can tune just under the line; show p75 and p95 as well as the share so improvements beyond the line still count.

#### Follow-up question and quick answer

> **Follow-up:** A director asks whether the heartbeat should be removed, since it's 40% of calls.
>
> **Quick answer:** That's a cost and battery question, not a latency one: check what it costs in gateway CPU and device battery and whether a longer interval or a push channel would do. It shouldn't be in an experience KPI either way.

> 🔗 **Go deeper:** [Q360. Heartbeats burn 40 percent of gateway CPU](#perf-m08/h-q360-heartbeats-burn-40-percent-of-gateway-cpu) · [Q188. Fast servers and slow first frames](#perf-m04/h-q188-fast-servers-and-slow-first-frames) · [Choosing SLO targets](#sre-slos/h-choosing-slo-targets)

### Q319. Best customers live in the latency tail

> **Scenario.** A grocery group meets its target of p95 page latency under 1 s on 98% of days. Segmenting the data shows the tail is not random: customers with baskets of more than 60 items, who bring in 35% of revenue, see p95 above 3 s on basket and checkout pages, because latency grows with basket size. How should the enterprise SLO framework segment latency, and how do you decide which segments earn their own target?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the website is fast for most shoppers, so the overall target is met. But the family doing a big weekly shop, the customers who spend the most, wait three seconds or more every time they open their basket. The overall number hides them because there are fewer of them than there are quick shoppers.

**The everyday analogy:** a post office at Diwali serves hundreds of people posting one card each in a minute. The few small traders posting 60 parcels each wait ages, because every parcel is weighed separately. The "average customer served in a minute" sign stays true, and the traders who pay most of the takings are the ones fuming. Where the analogy breaks: the post office can open a parcel counter; online, the fix is usually to stop weighing each parcel separately, not to add a queue.

#### Architectural answer

**1. Root cause / core challenge**

**Segmentation** means computing the same metric separately for groups of users or requests. A single p95 across everyone lets any group smaller than 5% of traffic sit entirely in the tail without moving it.

Step by step, with illustrative shares:

1. Suppose big-basket shoppers generate 4% of page views (they visit less often but spend more).
2. Even if all of their basket and checkout views took over 3 s, that's 4% of views, under the 5% that p95 ignores.
3. So the overall p95 stays under 1 s, while the shoppers bringing **35% of revenue** get the worst experience.

The cause is **latency that grows with input size**. Illustratively, if pricing and promotion rules cost about 40 ms per line, done one line at a time: 60 lines × 40 ms = 2.4 s, plus a 0.6 s base = 3 s. A 10-item basket costs 0.4 + 0.6 = 1 s.

**How to prove it:** plot p95 against basket size bands (1-20, 21-40, 41-60, 61+). A rising staircase confirms the per-item cost; a trace of a 60-item basket shows the repeated per-line spans.

**2. Production architectural fix**

1. **Fix the per-item cost.** Price and evaluate promotions for the whole basket in one batched call, recompute only lines that changed, and cache promotion rules in process. The goal is basket latency that stays flat as size grows.
2. **Segment by dimensions that predict experience and value.** The framework standard lists the allowed dimensions: journey (basket, checkout, search), size band, device class, region and channel. Never per-customer identifiers.
3. **Decide which segments earn a target with four tests:**
   - **Value:** the segment carries a material share of revenue or a strategic group (35% clearly qualifies).
   - **Distinct behaviour:** its latency differs consistently from the whole, with an identifiable cause.
   - **Volume:** enough events per window for a stable percentile; as a rule of thumb, at least a few hundred events per window for p95.
   - **Ownership:** one team can act on it.
4. **Add a revenue-weighted view.** Kusto's `percentilesw()` weights each request; weighting by basket value gives "p95 as experienced per unit of revenue", which puts big baskets in the right proportion.
5. **Govern it.** An SLO council (digital product, engineering, commercial) approves segment targets each quarter, with a cap of a handful per journey to avoid sprawl. Success: big-basket p95 under target, and conversion and basket abandonment for that band tracked against it.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Segment targets | Protects high-value groups | More SLOs to own; metric cardinality and cost |
| Revenue weighting | Aligns latency with business value | Can seem to deprioritise small shoppers; explain it |
| Size-band targets | Honest about larger work | Tempts teams to accept "big is slow" instead of fixing it |

**Where this stops working:** if a segment is too small for stable percentiles (a few dozen events an hour), its target becomes noise; use a count of slow events per day or a longer window instead.

**Edge cases and exceptions:**

- **Basket size is a moving label.** A shopper's basket grows during a session; label each request with the size at that moment, not the final size.
- **Cardinality creep.** Adding a new dimension multiplies metric series; size bands, not raw item counts, keep it bounded.
- **Fair-treatment questions.** Visibly faster service for valuable customers can raise fairness concerns; the target protects them from being slower, it doesn't make others wait.

#### Follow-up question and quick answer

> **Follow-up:** Why not just tighten the overall target to p99?
>
> **Quick answer:** p99 would catch big baskets only while they stay under 1% of views, and it would still say nothing about which group suffers or why. A segment target names the group, the cause and the owner.

> 🔗 **Go deeper:** [SLI design: good events over valid events](#sre-slos/h-sli-design-good-events-over-valid-events) · [Q391. Green fleet p99 hides 140 suffering merchants](#perf-m08/h-q391-green-fleet-p99-hides-140-suffering-merchants)

### Q320. Histogram buckets freeze p99 at exactly 1 second

> **Scenario.** A messaging app's chat-history API has reported a p99 of exactly 1,000 ms for six weeks. Its metrics library records latency into histogram buckets with boundaries at 250, 500, 1,000 and 2,500 ms, and the dashboard shows the upper boundary of the bucket that holds the percentile. Traces show the real p99 has drifted from 520 ms to 980 ms in that time. Why did the dashboard hide the drift, and how would you choose bucket boundaries for this service?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the metrics system only knows which range each request fell into, not its exact time. Its range between half a second and one second was so wide that a p99 of 520 ms and one of 980 ms looked identical. The service nearly doubled its tail latency and the chart stayed flat.

**The everyday analogy:** a building's lift display shows only floors 0, 5, 10 and 25. If you are anywhere from floor 6 to floor 10, it says "10". You could climb from 6 to 10 over six weeks and the display would never change. Where the analogy breaks: a lift's position is one number at a time; a histogram describes thousands of requests, so the right fix is more floors where most people are, not more floors everywhere.

#### Architectural answer

**1. Root cause / core challenge**

A **histogram metric** doesn't keep each request's time. It keeps a **counter per bucket**, where a bucket is a range of latencies between two **boundaries**. To report p99 you find the bucket that holds the 99th-percentile request and pick a value inside it.

Here the buckets are 0-250, 250-500, 500-1,000 and 1,000-2,500 ms:

1. Six weeks ago the real p99 was 520 ms: inside 500-1,000, reported as **1,000**.
2. Today it's 980 ms: still inside 500-1,000, reported as **1,000**.
3. Any p99 from 501 to 1,000 ms prints the same number. The error can be up to 500 ms, the full bucket width.

Even interpolation (assuming requests are spread evenly inside the bucket) only guesses; Prometheus's guidance notes that the error is bounded by the width of the bucket that holds the percentile. A p99 stuck exactly on a boundary for weeks is itself a warning sign.

The deeper mistake is buckets chosen without looking at where this service's latency lives: here, between about 100 ms and 1.5 s, with nearly all the interest in 400-1,000 ms.

**How to prove it:** compare the histogram's p99 with p99 computed from raw trace or log durations for the same periods. Six weeks of a flat 1,000 against a rising 520-to-980 line is conclusive.

**2. Production architectural fix**

1. **Put a boundary exactly on each threshold you care about.** If the SLO is "99% under 800 ms" (illustrative), 800 must be a boundary; then the good-request count is exact, with no estimation at all.
2. **Space boundaries geometrically where the data lives.** Each boundary about 1.25 to 1.5 times the previous one gives similar relative error everywhere. For this service, for example: 50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900, 1,000, 1,250, 1,500, 2,000, 2,500, 5,000 ms. That's 17 buckets, about four times the current count, with 100 ms resolution across the critical range.
3. **Or use exponential histograms.** The OpenTelemetry metrics spec defines a Base2 Exponential Bucket Histogram aggregation that picks fine, automatically scaled buckets (default maximum 160 buckets per sign, maximum scale 20). Check that your SDK, collector and backend all support it before relying on it.
4. **Know the default.** The OpenTelemetry default explicit boundaries are 0, 5, 10, 25, 50, 75, 100, 250, 500, 750, 1,000, 2,500, 5,000, 7,500 and 10,000 ms. Even those would have split 500-1,000 at 750 ms; this team's custom four buckets were coarser than the default.
5. **Guardrail.** A weekly job compares histogram percentiles with trace-derived ones for top APIs, and an alert flags any percentile pinned to a boundary for more than a day.

**3. Key trade-offs**

- **More buckets cost more.** Each bucket is a separate time series for every label combination; 17 buckets times 20 routes times 3 regions is about 1,000 series. Keep labels lean.
- **Changing boundaries breaks history.** Old and new data aren't comparable; run both side by side for a few weeks.
- **Exponential histograms** need end-to-end support and are harder to read by hand.

**Where this stops working:** if the service's latency range shifts a lot (a new feature makes calls ten times slower), fixed buckets go stale again; that's when exponential histograms pay for their complexity.

**Edge cases and exceptions:**

- **Units mismatch.** Many libraries record seconds, not milliseconds; a boundary of "500" in a seconds-based histogram is 8 minutes. Check units in the library config, not the dashboard label.
- **Overflow bucket.** Requests above the last boundary all land in one open-ended bucket; if p99.9 lives there, you can't estimate it at all. Make sure the top boundary sits above your timeout.
- **Low traffic.** With a few hundred requests an hour, the p99 bucket may hold a handful of requests; read counts, not just percentiles.

#### Follow-up question and quick answer

> **Follow-up:** Why not just compute p99 from traces and drop histograms?
>
> **Quick answer:** Traces are usually sampled and costly to keep at full volume, so the rare slow requests are exactly what you lose. Histograms count every request cheaply; well-chosen buckets give you both completeness and enough precision.

> 🔗 **Go deeper:** [1. .NET: put the SLO threshold on a bucket boundary](#sre-slos/h-1-net-put-the-slo-threshold-on-a-bucket-boundary) · [Q425. Feed p99 pinned at the top histogram bucket](#perf-m09/h-q425-feed-p99-pinned-at-the-top-histogram-bucket)

> **Mini-challenge:** A marketplace's search page fans out in parallel to 20 index shards and waits for every one before it renders. Each shard's dashboard shows a p50 of 40 ms and a p99 of 400 ms. The team reports "page p99: 400 ms", the average of the 20 shard p99s, and tells product that a typical search takes about 40 ms. Assuming shards are slow independently, what share of searches wait for at least one shard's slow 1%, and what is wrong with both claims?

<details><summary>Answer</summary>

The page waits for its slowest shard, so you multiply chances, as in [Q313](#perf-m07/h-q313-shoppers-meet-the-p99-on-every-visit):

1. Chance one shard beats its p99: 0.99.
2. Chance all 20 do: 0.99 to the power 20. 0.99 to the power 10 is about 0.904, and 0.904 squared is about 0.818.
3. So about **18% of searches** wait 400 ms or more: nearly one in five, not one in a hundred.

Claim one fails twice. Averaging percentiles is meaningless ([Q314](#perf-m07/h-q314-averaging-pod-p99s-hides-a-600-ms-tail)), and a shard's p99 is only about the page's p82. For the page to pass 400 ms just 1% of the time, each shard needs that speed at about p99.95 (0.9995 to the power 20 is about 0.99).

Claim two fails too: the page median sits near each shard's p96 or p97, far above 40 ms.

The fix: report page p50 and p99 from a page-level histogram, hold shards to p99.95, and trim the fan-out or hedge slow shard reads.

</details>

## Little's law, utilisation and why queues explode (Q321–Q328)

### Q321. In-flight count exposes a hidden search queue

> **Scenario.** A marketplace's load balancer shows an average of 4,200 requests in flight to the search service at a steady 1,400 requests a second. The service's own logs say requests take 250 ms on average. Using Little's law, how long does the average request really spend in the system, where could the missing time be hiding, and how would you prove it?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** two numbers that should agree don't. The load balancer sees far more searches "in progress" than a 250 ms service could possibly have, which means searches are spending most of their life waiting somewhere the service's own logs don't look. Shoppers feel the full wait, not the 250 ms.

**The everyday analogy:** a restaurant kitchen says every dish takes 15 minutes to cook, yet the manager counts 135 diners inside at any moment while 45 arrive per hour. That's three hours per diner. The kitchen's timer starts when the ticket hits the pass, not when the diner sat down; the missing time is at the door, the bar and the ticket rail. Where the analogy breaks: diners complain when they wait; requests queue silently inside software buffers that nobody charts unless you ask.

#### Architectural answer

**1. Root cause / core challenge**

**Little's law** says that in any stable system, the average number of items inside (L) equals the arrival rate (λ, "lambda") times the average time each spends inside (W): **L = λ × W**. It holds for any queue or service, whatever the distribution, as long as you measure all three over the same boundary.

Step by step:

1. W = L ÷ λ = 4,200 ÷ 1,400 = **3 s** per request, as seen from the load balancer.
2. The logs say 250 ms. Requests actually being worked on: 1,400 × 0.25 = **350**.
3. The other 4,200 − 350 = **3,850** requests, and **2.75 s** of each request's life (92%), are spent somewhere the logs don't measure.

Where the time can hide, in the order I'd check:

- **The metric itself.** If the load balancer counts open connections rather than active requests, idle keep-alive connections inflate L. Confirm the definition first.
- **In front of the app code.** An ingress proxy's queue, connections waiting to be accepted by the web server, or requests waiting for a free thread. **Thread-pool starvation** (all worker threads blocked on synchronous I/O, so new requests wait for one to free up) produces exactly this: low measured handler time, huge in-flight count.
- **Before the log timer starts.** Authentication middleware, reading a large request body from a slow client, or a rate-limiter queue.
- **Missing requests.** If timeouts and cancellations aren't logged, the slowest requests drop out of the 250 ms average entirely.

**2. Production architectural fix**

1. **Prove it with Little's law per layer.** Measure in-flight count and rate at each boundary: load balancer, ingress, web server, handler. Each layer's W = L ÷ λ, and the layer where W jumps holds the queue.
2. **Read the web server's own queue metrics.** Kestrel publishes `kestrel.queued_connections` (connections waiting to start) and `kestrel.queued_requests` (HTTP/2 and HTTP/3 requests waiting to start); add the runtime's thread-pool queue length and thread count.
3. **Stamp the arrival time.** Have the ingress add a request-start header; the app logs "now minus header" as queue time on every request. Now queue time is a first-class metric.
4. **Fix the cause found:**
   - Thread starvation: make I/O asynchronous end to end; as a stop-gap, raise the minimum thread count.
   - Too few pods for the work: scale out on in-flight requests or queue time, not CPU.
   - No admission limit: cap concurrent requests per pod and reject quickly beyond it, so waiting can't grow to seconds unseen.
5. **Guardrail.** Make server-side duration start at the edge, and alert when the load-balancer duration and the app duration diverge by more than, say, 20% (illustrative).

```mermaid
flowchart LR
  LB["Load Balancer<br/>W = 3 s"] --> ING["Ingress queue"]
  ING --> ACC["Accept queue<br/>kestrel.queued_connections"]
  ACC --> TP["Thread-pool queue"]
  TP --> H["Handler<br/>logged: 250 ms"]
  H --> DS["Search index"]
```

**3. Key trade-offs**

- **Rejecting early** (admission limits) turns hidden waiting into visible errors; clients must retry with backoff or show a friendly message.
- **Edge timestamps** depend on clocks agreeing between ingress and pods; use them for trends and differences, not microsecond precision.
- **Scaling out** hides a starvation bug at a cost; fix the blocking code too.

**Where this stops working:** Little's law needs a stable system over the measurement period. During a fast ramp or a draining backlog, L and λ aren't in balance, and the formula gives a misleading average; measure over steady minutes.

**Edge cases and exceptions:**

- **Streaming and long-poll requests.** A few requests held open for 60 s add huge W; separate them from ordinary search calls before applying the law.
- **Client-side cancellations.** A shopper who types another letter cancels the previous search; if the server keeps working on it, L stays high for work nobody wants. Honour cancellation tokens.
- **Retries counted twice.** Retried requests raise λ at the load balancer but may be logged once; reconcile counts at each layer before dividing.

#### Follow-up question and quick answer

> **Follow-up:** The pods' CPU is only 40%. Doesn't that rule out a capacity problem?
>
> **Quick answer:** No. Threads blocked on I/O use no CPU, so starvation looks idle on the CPU graph. Queue time and thread-pool queue length are the saturation signals here, not CPU.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q221. Redis timeouts that are really thread-pool starvation](#perf-m05/h-q221-redis-timeouts-that-are-really-thread-pool-starvation) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q322. Sixteen small worker pools versus one shared pool

> **Scenario.** A bank sends outgoing payments through 16 separate queues, one per scheme and currency, each served by 4 workers. Each payment takes about 600 ms of worker time, every pool runs at 75% utilisation, and messages wait about 300 ms on average before a worker picks them up. An architect proposes one shared pool of 64 workers with the same total capacity. Why would pooling cut the waiting time sharply without adding capacity, and what isolation would you give up?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank has sixteen small teams of four, each with its own queue. Often one team has a queue while the team next door sits idle, because work can't move between them. One big team serving one queue would almost never leave work waiting, with exactly the same number of people. The catch is that one bad queue could then drag everyone down.

**The everyday analogy:** airport passport control with sixteen separate lines, four officers each, one line per flight. One line snakes back while officers at the next desk wave at nobody. Merge them into one snake queue feeding all 64 desks and the wait nearly disappears, with no extra officers. Where the analogy breaks: travellers are all checked the same way; payments to a scheme whose gateway has stalled can tie up desks for far longer, which one snake queue would spread to everybody.

#### Architectural answer

**1. Root cause / core challenge**

**Utilisation** is the share of time workers are busy. At 75%, each pool of 4 workers is busy on average 3 workers' worth. The arrival rate per pool follows from it: 0.75 × 4 workers ÷ 0.6 s = **5 payments a second**, so 80 a second in total.

The standard model for "random arrivals, random job lengths, c workers, one queue" (called M/M/c, solved by the **Erlang C** formula) gives:

| Set-up | Chance a payment waits | Average wait |
|---|---|---|
| 16 pools of 4 at 75% | about 51% | about 306 ms |
| 1 pool of 64 at 75% | about 1.8% | under 1 ms |

The first row matches the observed 300 ms, so the model fits this system. Pooling cuts average waiting by more than **300 times** at the same capacity.

Why: in small pools, a short burst on one queue finds its 4 workers busy while workers elsewhere are idle. In a big pool, a burst on one scheme is absorbed by whoever is free. Bigger pools can run hotter for the same wait; small pools need lots of spare capacity to keep waits short.

**How to prove it:** replay a day of real arrival times through a simulation of both designs (a few hundred lines of code, or a load-test harness), and check the 16-pool result against today's 300 ms before trusting the 64-pool result.

**2. Production architectural fix**

1. **Pool with bulkheads, not a free-for-all.** A **bulkhead** is a limit that stops one part's trouble from flooding the rest. Use one shared pool of 64, but cap each scheme at, say, 12 concurrent workers and reserve 2 for each scheme (illustrative). Most of the pooling gain remains; no scheme can take everything.
2. **Put a timeout on every scheme call.** The isolation you give up is this: if one scheme's gateway slows from 0.6 s to 30 s, Little's law says it needs 5 a second × 30 s = **150 workers**. In a fully shared pool it would swallow all 64 and stall every scheme. The per-scheme cap plus a timeout limits the damage to that scheme.
3. **Keep priority where it matters.** Instant payments with seconds-long deadlines go ahead of bulk payments with an end-of-day cut-off; two priority classes inside the shared pool, not sixteen pools.
4. **Respect ordering.** If a scheme needs payments in sequence per account, use per-account ordering keys (message sessions) rather than one worker per queue.
5. **Guardrail.** Dashboards show per-scheme wait, workers in use and timeouts; alert when any scheme sits at its cap for more than a minute.

**3. Key trade-offs**

| Design | Waiting | Isolation |
|---|---|---|
| 16 pools of 4 | About 300 ms | Strong; one scheme's failure stays local |
| 1 free-for-all pool | Under 1 ms | None; a stalled scheme blocks all |
| Shared pool with caps and reserves | Close to pooled | Good; bounded blast radius |

**Where this stops working:** if one scheme's work is very different (long batch files next to sub-second payments), mixing them hurts the short jobs; split by job size, not by scheme.

**Edge cases and exceptions:**

- **Cut-off rush.** Near a scheme's cut-off, its demand can exceed its cap; allow a temporary higher cap on a schedule rather than lifting caps permanently.
- **Non-random arrivals.** If payments arrive in large files, the M/M/c numbers are optimistic; simulate with real arrival patterns.
- **Poison messages.** One malformed payment retried endlessly holds a worker; send it to a dead-letter queue after a few attempts.

#### Follow-up question and quick answer

> **Follow-up:** Could you instead cut capacity, given how much the shared pool improves waiting?
>
> **Quick answer:** Yes, partly. At 56 workers (about 86% utilisation) this model gives an average wait of about 14 ms, with about one payment in five waiting at all, but keep headroom for a lost zone and for a scheme's slowdown, and test the smaller pool with replayed traffic first.

> 🔗 **Go deeper:** [Q65. Fraud workers at 92 percent utilisation and a 2-second queue](#perf-m02/h-q65-fraud-workers-at-92-percent-utilisation-and-a-2-second-queue) · [Q384. One merchant drop slows 300 stores in a pool](#perf-m08/h-q384-one-merchant-drop-slows-300-stores-in-a-pool)

### Q323. Half-idle notification workers with 8-second waits

> **Scenario.** A social app's notification workers average 45% utilisation over each hour, yet p99 queueing delay is 8 s. Per-second metrics show why: marketing campaigns and digest jobs are all scheduled on the hour and the half hour, and for about ten seconds at each of those moments arrivals run at nearly twice capacity. Why does a half-idle system queue, and would you fix it with more capacity, with smoothing, or with both?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the workers are idle more than half the time, but all the big jobs arrive at the same moment twice an hour. For ten seconds, twice as much work lands as the workers can handle, and the overflow waits. Someone's "your code is 123456" message waits behind a marketing blast.

**The everyday analogy:** the lifts in an office tower are idle most of the day, yet at 08:59 everyone arrives for the 09:00 meeting and the lobby fills with a queue. The lifts are "45% busy over the hour" and still late for the meeting. Staggered start times empty the lobby without buying a single lift. Where the analogy breaks: people can take the stairs; notification messages have no other route, so they wait in the queue whether they're urgent or not.

#### Architectural answer

**1. Root cause / core challenge**

An hourly average describes the hour, not the moments that matter. Utilisation at 45% over an hour is fully compatible with 100% utilisation and a growing queue for ten seconds twice an hour.

Call capacity C messages a second. Step by step:

1. During the burst, arrivals are about 2C and the workers finish C, so the **backlog grows by C every second**.
2. After 10 s the backlog is 10C messages, which is **10 s of work**. A message arriving at the end of the burst waits about 10 s.
3. After the burst, if background arrivals are about 0.4C (illustrative), spare capacity is 0.6C a second. Draining 10C takes 10 ÷ 0.6, about **17 s**.
4. So for roughly 27 s in every 30 minutes, messages wait between a few and 10 s. Those burst-time messages are a few per cent of the total, which is why **p99 lands at roughly 7 to 8 s** while the median wait is close to zero.

Per-second utilisation is 100% for 10 s; the hourly 45% hides it completely.

**2. Production architectural fix**

1. **Separate urgent from bulk now.** Put transactional notifications (security codes, direct messages, payment alerts) on their own queue and worker pool, or a strict priority lane. This removes the user-harming part of the delay within a day.
2. **Smooth the arrivals.** Make the scheduler spread campaign and digest sends over a window: a random start offset across, for example, 10 minutes (illustrative), and a rate limiter (a token bucket that releases at most, say, 0.7C a second into the queue). Total work is the same; the peak disappears.
3. **Fix the scheduling habit.** Campaign tools default to round times. Change the default to "deliver over 15 minutes" and show marketers the expected finish time.
4. **Add capacity only for what smoothing can't move.** If some bursts must stay (a live-event alert to millions), scale ahead of a known schedule, for example with a KEDA Cron scaler setting `desiredReplicas` between `start` and `end` times. Reactive autoscaling won't help: new workers take longer to start than a 10 s burst lasts.
5. **Guardrail.** Alert on queue age (oldest message waiting) per lane, measured per second or per few seconds, not on hourly utilisation.

**3. Key trade-offs**

| Option | Effect | Cost |
|---|---|---|
| More capacity for the burst | Cuts the wait | Paying for about 2C all hour to use it 20 s an hour |
| Smoothing | Removes the burst | Campaigns finish minutes later |
| Priority lanes | Protects urgent messages now | A second pool or queue to run |
| Scheduled pre-scaling | Handles fixed big moments | Only works for known times |

My answer is both, in that order: lanes and smoothing first, capacity for the bursts you can't move.

**Where this stops working:** if the bursts are user-driven rather than scheduled (a breaking-news moment), you can't smooth the arrivals; then you need priority lanes, headroom and fast scale-out together.

**Edge cases and exceptions:**

- **Time-sensitive campaigns.** A flash-sale alert spread over 15 minutes loses its point; allow a "send now" class with a quota, so marketing chooses which campaigns pay for speed.
- **Retries at the burst.** A downstream push provider that throttles during the burst produces retries that land in the next seconds; use jittered backoff so retries don't form a second wave.
- **Time zones.** "On the hour" in many local time zones creates bursts every hour; spread by user, not by clock.

#### Follow-up question and quick answer

> **Follow-up:** Why not just let the autoscaler handle it?
>
> **Quick answer:** The burst lasts 10 s; scale-out takes far longer to notice, schedule and start pods. By the time new workers are ready, the queue has already drained. Autoscaling suits slow ramps; bursts need smoothing, priority or pre-scaling.

> 🔗 **Go deeper:** [Load levelling: the queue as a shock absorber](#messaging-why/h-load-levelling-the-queue-as-a-shock-absorber) · [Q434. Elastic pool savings assume peaks never coincide](#perf-m09/h-q434-elastic-pool-savings-assume-peaks-never-coincide)

### Q324. Credit bureau concurrency cap sets lending throughput

> **Scenario.** A bank's digital lending platform calls a credit bureau for every application, and the contract caps it at 400 concurrent requests. Bureau responses take 2 s on average, rising to 5 s on busy Monday mornings, and a planned campaign expects 150 applications a second. Using Little's law, what throughput does the cap allow on a normal day and on a Monday, and what would you negotiate in the contract: concurrency, rate or response time?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank may only have 400 credit checks in progress at once. When the bureau is quick, that's plenty. When the bureau is slow, each check occupies a slot for longer, so fewer applications get through, and the bank's campaign capacity is decided by how busy someone else is on a Monday.

**The everyday analogy:** a car park with 400 spaces. If shoppers stay two hours, 200 cars an hour can come and go; if a festival makes everyone stay five hours, only 80 an hour get in, and the queue spills onto the road. The car park didn't shrink; the stay got longer. Where the analogy breaks: drivers choose how long they stay; here the bureau decides how long each check takes, and the bank pays for the queue.

#### Architectural answer

**1. Root cause / core challenge**

**Concurrency** is the number of requests in progress at the same moment; **throughput** is how many complete per second. Little's law links them: concurrency = throughput × response time, so **throughput = concurrency ÷ response time**.

Step by step:

1. Normal day: 400 ÷ 2 s = **200 applications a second**.
2. Monday: 400 ÷ 5 s = **80 a second**.
3. The campaign needs 150 a second. On a normal day that uses 150 × 2 = **300 slots**, 75% of the cap. On a Monday it needs 150 × 5 = **750 slots**, almost twice the cap.
4. On a Monday, 150 − 80 = 70 applications a second can't start; in one hour that's 70 × 3,600 = **252,000** waiting or failed.

The hidden coupling: a **concurrency cap makes your throughput depend on the supplier's latency**. Their slowness becomes your capacity shortfall, at exactly the busiest times.

**2. Production architectural fix**

1. **Negotiate rate and response time, not raw concurrency.** Contract for a guaranteed **rate** (for example 200 a second, illustrative, covering the campaign plus headroom) and a **response-time obligation** at that rate (such as p95 under 2.5 s). Concurrency then becomes a derived figure: rate × agreed worst-case response time. Add a clause that the concurrency allowance rises automatically when the bureau's own latency exceeds the agreed level, or service credits apply.
2. **Enforce the cap on your side, globally.** A shared limiter (a distributed semaphore) across all platform instances keeps the bank under 400, so the bureau never rejects requests and you never hammer it with retries.
3. **Queue and decide asynchronously at peaks.** Accept the application, show "decision in a few minutes", and pull from an admission queue as slots free. Customers get an honest wait instead of an error.
4. **Use fewer bureau calls.** Skip the call when internal data already decides (an existing customer with a recent decision), and never retry blindly: a duplicate search can leave extra marks on the customer's credit file.
5. **Consider a second bureau** for resilience and leverage, subject to credit-risk policy.
6. **Govern it.** The head of lending and procurement own the contract; architecture supplies the Little's law sizing; credit risk approves the bureau-skip rules. Success: applications per second achieved at peak, admission-queue wait, and bureau latency per hour against the contract, reviewed monthly with the supplier.

```mermaid
flowchart LR
  A["Applications<br/>150 per second"] --> Q["Admission queue"]
  Q --> L["Shared limiter<br/>400 slots"]
  L --> B["Credit bureau<br/>2 s normal, 5 s Monday"]
  B --> D["Decision engine"]
```

**3. Key trade-offs**

| Contract term | Bank's benefit | Supplier's view |
|---|---|---|
| Concurrency only | Simple | Supplier carries no latency risk |
| Rate plus response time | Throughput predictable | Supplier must provision for peaks; costs more |
| Auto-rising concurrency | Throughput protected when they slow | Harder to price; needs monitoring both sides |

**Where this stops working:** if the bureau is slow because it's genuinely overloaded, a higher concurrency allowance only deepens their queue and makes responses slower; then you need off-peak scheduling, a second bureau or fewer calls, not more slots.

**Edge cases and exceptions:**

- **Timeouts free slots late.** If your client timeout is 30 s, a hung request holds a slot for 30 s; set the timeout just above the contracted p99 so slots recycle.
- **Campaign spikes, not averages.** 150 a second on average may mean 300 in the minutes after an advert airs; size the admission queue and customer messaging for the spike.
- **Regional rules.** Some markets limit how bureau data can be cached or reused; check with compliance before relying on recent-decision reuse.

#### Follow-up question and quick answer

> **Follow-up:** The bureau offers 800 concurrent slots for a higher fee. Is that the answer?
>
> **Quick answer:** It covers a Monday at 5 s (150 × 5 = 750) only if their latency doesn't get worse with your extra load. Buy it only alongside a response-time obligation; otherwise you're paying for slots that a slower bureau will quietly fill.

> 🔗 **Go deeper:** [Q174. Rate-change rush with untestable bureau APIs](#perf-m04/h-q174-rate-change-rush-with-untestable-bureau-apis) · [Q222. Partner connection budgets across 300 bank services](#perf-m05/h-q222-partner-connection-budgets-across-300-bank-services)

### Q325. Ten-minute outage leaves a 90-minute backlog

> **Scenario.** A marketplace's order-fulfilment consumers were down for ten minutes while orders kept arriving at 900 a second. The consumers can process 1,000 a second, and arrivals stay at 900 for the rest of the evening. The incident lead tells customers the delay will be over in about ten minutes. How long will the backlog really take to drain, why, and what would you change so that recovery takes minutes rather than hours?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the workers that pass orders to the warehouse stopped for ten minutes, but orders kept pouring in and piled up in a waiting line. When the workers came back, they were only a little faster than the flow of new orders, so the pile shrinks very slowly. Customers are told "ten minutes" and are still getting late orders an hour and a half later.

**The everyday analogy:** a passport hall where the e-gates reboot for ten minutes while planes keep landing. When the gates come back they clear 1,000 people a minute, but 900 new arrivals walk in every minute, so the crowd shrinks by only 100 a minute. Where the analogy breaks: tired travellers give up and complain in the hall, while queued orders wait silently, so nobody sees the pile unless you measure it.

#### Architectural answer

**1. Root cause / core challenge**

A few plain terms first. A **consumer** is a worker that takes messages off a queue and processes them. The **backlog** is the number of messages waiting. The **drain rate** is how fast the backlog shrinks: not the consumers' speed, but their speed **minus** the rate of new arrivals. **Headroom** is that spare capacity.

The backlog does not drain at 1,000 a second; it drains at the headroom, 100 a second.

| Step | Calculation | Result |
|---|---|---|
| Backlog built during the outage | 900 a second × 600 s | 540,000 orders |
| Drain rate after restart | 1,000 − 900 | 100 a second |
| Time to drain | 540,000 ÷ 100 | 5,400 s = **90 minutes** |
| Orders that arrive during the drain | 900 × 5,400 | 4.86 million |

There is a half-truth in "about ten minutes". With first-in, first-out processing, the order arriving just as the consumers restart finds 540,000 ahead and waits 540,000 ÷ 1,000 = 540 s, about 9 minutes. So **no single order is more than about ten minutes late**, but that lateness shrinks by only about 6 seconds a minute, so orders stay late for 90 minutes and about 5.4 million orders are affected, not 540,000.

The general rule: **drain time = backlog ÷ (capacity − arrival rate)**. At 90% utilisation (900 of 1,000), every minute of outage costs nine minutes of recovery. At 50% utilisation it would cost one.

**How to prove it:** plot the queue's message count and oldest-message age next to consumer throughput; the count should fall in a straight line at about 100 a second for 90 minutes.

**2. Production architectural fix**

1. **Tonight: tell customers the true shape** ("orders placed before 20:30 may be up to ten minutes late"), then add burst capacity if the downstream can take it: at 2,000 a second (illustrative), the drain rate becomes 1,100 a second and 540,000 clears in about 8 minutes.
2. **Check the next bottleneck before scaling.** Doubling consumers only helps if the warehouse management system and the order database can absorb 2,000 a second. Find that ceiling in a load test, not during an incident.
3. **Set a recovery objective in time, then size for it.** For example: "a 10-minute outage clears within 15 minutes". Recovery capacity then needs arrivals plus backlog ÷ 15 minutes: 900 + 540,000 ÷ 900 s = **1,500 a second**. That is the number to provision for, either warm or within a minute of scale-out.
4. **Autoscale on backlog, and pre-warm.** On AKS, KEDA's Azure Service Bus scaler scales on active message count (`messageCount`), so translate the time objective into a count at the current arrival rate, and keep a minimum replica floor so the first scale step is not a cold start.
5. **Guardrail:** alert on oldest-message age over 60 s, and drill the recovery in a game day each quarter, measuring the drain time against the objective.

**3. Key trade-offs**

- **Warm headroom costs money every hour.** Running at 60% instead of 90% utilisation needs about 1.5 times the consumers.
- **Burst scaling is cheaper but slower.** New consumers take time to start and can overwhelm a downstream that never sees that rate.

**Where this stops working:** when the downstream system, not the consumers, sets the ceiling. If the warehouse system accepts only 1,050 a second, no consumer count beats a 540,000 ÷ 150 = 60-minute drain, and the fix moves to that system's capacity or to shedding non-urgent work during recovery.

**Edge cases and exceptions:**

- **Message time-to-live can silently drop orders.** If the queue's time-to-live is shorter than the wait, old orders expire (deleted, or dead-lettered if configured) and the backlog looks "drained". Check expiry settings and dead-letter counts before declaring recovery.
- **Arrivals rarely stay flat.** If the evening peak rises to 980 a second, the drain rate falls to 20 a second and 540,000 takes 7.5 hours. Model recovery against the forecast curve, not the current rate.

#### Follow-up question and quick answer

> **Follow-up:** Would it be better to process the newest orders first, so fresh orders are on time and only the backlog is late?
>
> **Quick answer:** For a short window it can be, because last-in, first-out keeps new customers on time while the backlog absorbs the lateness. But it can starve the oldest orders indefinitely if headroom is thin, so cap it: process new orders first only while the oldest is under its delivery cut-off, then switch back.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q67. Eleven minutes of consumer lag nobody pushed back on](#perf-m02/h-q67-eleven-minutes-of-consumer-lag-nobody-pushed-back-on)

### Q326. Video jobs stall photo processing in one queue

> **Scenario.** A photo and video sharing app processes uploads from one queue on a shared worker pool. Photo jobs take about 2 s and video jobs about 4 minutes; videos are 5% of jobs but most of the work. Since video uploads grew, photo p99 from upload to visible has risen from 6 s to 3 minutes, though average worker utilisation is only 70%. Why does mixing job sizes hurt the short jobs, and how would you split the work?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** quick photo jobs and slow video jobs share one line and one set of workers. When several videos grab workers at once, photos that should take two seconds wait minutes for a free worker. Users post a photo, see nothing, and post it again.

**The everyday analogy:** a supermarket with no express lane. You hold one pint of milk, and every till is serving a family with a heaped trolley for the week. The shop is not full on average, yet you wait ten minutes for a two-second scan. Where the analogy breaks: in a shop you can see the trolleys and pick a lane; in a shared queue a photo job cannot see what is ahead and has no choice of worker.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: **utilisation** is the share of time workers are busy. **Service time** is how long a job takes once a worker starts it. **Queueing delay** is the wait before a worker starts. **Head-of-line blocking** is when a short job waits behind long ones.

**The work split, step by step:**

- Average service time: 0.95 × 2 s + 0.05 × 240 s = 1.9 + 12 = **13.9 s**.
- Video share of the work: 12 ÷ 13.9 = **86%**, from 5% of jobs.

**The variability, step by step:** a common approximation for waiting time multiplies by (1 + C²) ÷ 2, where C² measures how spread out service times are (C² = 1 for "typical" random jobs, 0 for identical ones).

- Average of squared service time: 0.95 × 4 + 0.05 × 57,600 = 2,883.8.
- Variance: 2,883.8 − 13.9² = 2,883.8 − 193.2 = 2,690.6.
- C² = 2,690.6 ÷ 193.2 ≈ **13.9**, so (1 + 13.9) ÷ 2 ≈ **7.5**.

So at the same 70% utilisation, this mixed queue waits about **7.5 times longer** than a queue of typical jobs. The mechanism: video arrivals are random, so sometimes several land together. With an illustrative pool of 100 workers, Little's law (busy workers = arrival rate × time held) says videos hold about 60 on average (0.25 a second × 240 s), but bursts push that to 75 or more. Photos queued behind waiting videos then wait for whole videos to finish: the 3-minute p99.

**How to prove it:** split queue wait and busy workers by job type; photo p99 spikes should line up with video bursts, not with total load.

**2. Production architectural fix**

```mermaid
flowchart LR
  U["Upload service"] --> R{"Job type"}
  R -->|"photo"| QP["Photo queue"]
  R -->|"video"| QV["Video queue"]
  QP --> WP["Photo pool<br/>15 workers"]
  QV --> SPLIT["Split into<br/>10 s segments"]
  SPLIT --> WV["Video pool<br/>about 85 workers"]
  WV --> J["Join segments"]
  WP --> V["Visible in feed"]
  J --> V
```

1. **Split the queue and the pool by job size.** Route at upload time into a photo queue and a video queue, each with its own workers. Photos need about 4.75 a second × 2 s = 9.5 busy workers; give them 15 (about 63% busy). Videos keep the rest.
2. **Do not rely on priority alone.** A "photos first" queue helps only when a worker frees up. If all workers are busy for 4 minutes with videos, a priority photo still waits, because a started video job cannot be paused. Reserved workers are what protect photos.
3. **Make the big jobs smaller.** Split each video into segments of about 10 seconds that transcode in parallel and are joined at the end. Variability falls, videos finish sooner, and the video pool can share work more evenly.
4. **Scale each pool on its own signal:** photo pool on oldest-message age (target a few seconds), video pool on backlog in minutes of work.
5. **Guardrail:** a photo upload-to-visible SLO (for example p99 under 10 s), and a rule that any job type over 30 s of service time gets its own queue.

**3. Key trade-offs**

- **Two pools waste some capacity.** Idle photo workers cannot help a video surge. Allow photo workers to take short video segments when the photo queue is empty, but never the reverse.
- **Segmenting adds work.** Splitting, joining and per-segment overhead add perhaps a few per cent of compute and some failure cases.

**Where this stops working:** when job sizes are not known before the work starts (for example, a "photo" that is really a 200-image album). Then size-based routing guesses wrong, and you need time-sliced work or a job-size estimate from the upload metadata.

**Edge cases and exceptions:**

- **Live Photos and short clips sit in between.** A 3-second clip that takes 15 s to process belongs with neither class. Route by expected service time, not by file type.
- **Thumbnails are the real user need.** Generating the video thumbnail first, as a photo-class job, makes the post visible quickly while transcoding continues.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add 30% more workers to the shared pool?
>
> **Quick answer:** It helps, because waiting falls as utilisation drops, but variability still multiplies the wait by about 7.5, and the next growth in videos brings it back. Splitting removes the mechanism for less money; extra workers only buy time.

> 🔗 **Go deeper:** [Deep dive 9 · Priority queues, retries and the DLQ](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) · [Q68. New Year upload backlog on a fixed GPU farm](#perf-m02/h-q68-new-year-upload-backlog-on-a-fixed-gpu-farm)

### Q327. Queue alarms set in messages instead of seconds

> **Scenario.** A retail group's order journey passes through six queues owned by six teams, and each team alarms when its queue passes 10,000 messages. At the evening peak of 500 orders a second, every queue can sit just under its alarm while an order spends two minutes in transit, but same-day delivery needs warehouse release within 60 s. How would you turn queue limits into time budgets across the teams, and who owns the end-to-end figure?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** each team watches how many orders sit in its own waiting line, and every line looks fine. But the order has to pass through six lines, and the small waits add up to two minutes, twice what same-day delivery allows. Nobody is alarmed because nobody is watching the whole trip.

**The everyday analogy:** an airport baggage hall with six conveyor belts in a row, each run by a different crew whose rule is "never more than 200 bags on my belt". Each crew is within its rule, yet a bag takes 40 minutes from check-in to the aircraft hold and misses the flight. Where the analogy breaks: a full belt is visible from across the hall; a queue holding 9,999 messages looks exactly as healthy as one holding 10.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: **queue depth** is how many messages are waiting; **queue age** (or wait time) is how long they have waited. **Little's law** connects them: wait time = messages waiting ÷ throughput. A **time budget** is the share of an end-to-end target each step may spend.

A count is not a time:

| Throughput | Wait at 10,000 messages |
|---|---|
| 500 a second (evening peak) | 10,000 ÷ 500 = **20 s** |
| 50 a second (early morning) | 10,000 ÷ 50 = 200 s |

At peak, six queues each just under the alarm add up to 6 × 20 s = **120 s**, the two minutes in the scenario, and that is before any processing time. So the alarms are too loose at peak (they allow double the journey target) and meaningless off-peak, and they measure each team's comfort, not the customer's promise. Count-based alarms spread because tools expose counts by default (KEDA's Service Bus scaler scales on active message count, for example): a standard nobody chose.

**How to prove it:** log each order's acceptance and warehouse-release times; the distribution of the difference at peak is the real figure. Per hop, record each message's wait (dequeue minus enqueue time).

**2. Production architectural fix**

1. **Name the journey objective and its owner.** "99% of orders released to the warehouse within 60 s of acceptance, measured at peak". The owner is the accountable leader for the order-to-warehouse value stream (for example, the head of fulfilment technology), not any of the six teams. That owner holds the end-to-end figure and can move budget between hops.
2. **Split the 60 s into hop budgets.** Measure each hop's current processing time and wait, then allocate. Illustrative split: six hops × (4 s processing + 4 s wait) = 48 s, leaving 12 s reserve for retries and clock error. Each team signs up to a p99 wait in seconds, not a depth.
3. **Alarm on age, everywhere.** Each hop emits "wait time" per message; alert when the p99 wait over 5 minutes passes its budget, or when the oldest message is older than twice the budget. If a team must alarm on depth for tooling reasons, derive the threshold from the budget at the current rate (4 s × 500 a second = 2,000 messages at peak).
4. **Publish one journey dashboard:** end-to-end p99 with the six hop waits stacked against the budget line.
5. **Make it a platform standard.** The architecture forum adopts "queues are alarmed in seconds" as a standard; the platform team ships a shared library that records enqueue and dequeue times, so teams adopt it by upgrading, not by building.
6. **Phase it and measure it:** order journey first (highest revenue at risk), then returns and payments, then everything else over two quarters. Success is the peak p99 back under 60 s, and zero incidents in which the journey breached while every hop alarm stayed green.

**3. Key trade-offs**

- **Budgets create negotiation.** Teams with slow hops will want more of the 60 s. The journey owner decides, using data, and revisits quarterly.
- **Clocks disagree.** Comparing timestamps from different machines carries clock error; use the broker's own enqueue timestamp where available and keep reserve in the budget.

**Where this stops working:** when hops run in parallel or loop (an order waiting for a payment callback, a back-order hold). Then the end-to-end time is not a simple sum, and you need trace-based critical-path measurement per order rather than stacked hop budgets.

**Edge cases and exceptions:**

- **Orders that are meant to wait.** Pre-orders and scheduled deliveries sit in queues by design and wreck an age metric. Exclude them by type, or give them their own queue.
- **Re-queued messages reset their hop clock.** A message moved to a retry queue or re-sent by a team gets a fresh enqueue time, so its hop wait looks short. Carry the original acceptance time in the message and measure end-to-end from that, never from the last enqueue.

#### Follow-up question and quick answer

> **Follow-up:** One team says its hop cannot meet 4 s of wait at peak without doubling its consumers. What do you do?
>
> **Quick answer:** Price it and let the journey owner choose: double that hop's consumers, take budget from a faster hop, or cut a hop by merging two steps. The journey owner decides because only they can trade one team's cost against the shared 60 s.

> 🔗 **Go deeper:** [SLIs, SLOs, SLAs and error budgets](#sre-slos) · [Q160. Payday queue exposes unowned shared bottlenecks](#perf-m04/h-q160-payday-queue-exposes-unowned-shared-bottlenecks)

### Q328. Correlated peaks on a shared streaming platform

> **Scenario.** A social media group plans to move 40 apps onto one shared event-streaming platform. Each app peaks at about three times its own average, but at different hours, so the platform team sizes the shared estate at 1.6 times the combined average instead of three times. On New Year's Eve, every app peaks in the same 15 minutes. How do you size a shared platform when peaks are only sometimes independent, and who pays for the headroom?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** sharing one platform is cheaper because apps take turns being busy. That bet fails on the few nights when everyone is busy at once, and New Year's Eve is the most predictable of those nights. The plan needs a rule for those nights and a fair way to charge for the spare room.

**The everyday analogy:** a national power grid at half-time in a cup final, when millions of kettles switch on together. Homes normally boil water at different times, so operators plan for this one known surge by bringing extra power stations online in advance. Where the analogy breaks: the grid can borrow power from neighbouring countries in seconds, while a streaming platform's extra capacity has to be bought, scaled and warmed up before the surge.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: the **combined average** is the total traffic of all 40 apps averaged over the day. The **coincident peak** is the highest total at any one moment. The **diversity factor** is the sum of each app's own peak divided by the coincident peak: how much sharing saves. **Headroom** is capacity above normal load.

The platform team assumed a diversity factor of 3 ÷ 1.6 ≈ 1.9. That holds on ordinary days and collapses to 1 on New Year's Eve.

**Worked example** (combined average A; the figures for A are illustrative):

| Step | Calculation | Result |
|---|---|---|
| Capacity bought | 1.6 × A | 1.6A |
| New Year's Eve demand | 3 × A | 3A |
| Shortfall during the peak | 3A − 1.6A | 1.4A, almost half the demand |
| Excess over 15 minutes | 1.4A × 900 s | 1,260 seconds of average traffic |
| If A = 400 MB a second | 1.4 × 400 × 900 | about 504 GB not admitted on time |

The key mechanism is **where the excess goes**. A broker with fixed ingress capacity does not queue the overflow for you: Event Hubs, for example, throttles ingress above purchased throughput units with a server-busy error. So the 504 GB piles up in producer buffers, in phones retrying, or on the floor, and each app's behaviour under throttling decides whether users lose messages.

**How to prove it before the night:** replay per-app traffic shifted onto the same 15 minutes in a load test and count throttled requests per app.

**2. Production architectural fix**

1. **Size on two calendars.** Normal days use the diversity-based figure (1.6A plus a margin). A short register of **correlated events** (New Year's Eve, major finals, elections, big product launches) gets an explicit event plan with its own capacity figure.
2. **Pre-scale for known events.** Raise capacity days ahead, not on the night. On Event Hubs Standard, auto-inflate only scales throughput units up, and a namespace caps at 40 throughput units (1 MB or 1,000 events a second of ingress each), so a big estate spreads across namespaces or uses Premium processing units or Dedicated capacity units. Check the current limits and how long a scale step takes.
3. **Tier the traffic.** Tier 1 (message delivery, notifications users wait for) gets guaranteed capacity at the coincident peak. Tier 2 (analytics, view counts, recommendations signals) is buffered at the producer, batched harder or sampled for the 15 minutes, and caught up afterwards.
4. **Make every producer degrade safely.** A platform standard: bounded local buffers, retry with jitter, and a declared behaviour when throttled. Test it in the load test.
5. **Charge for headroom fairly.** Each app pays for the capacity it uses at the platform's coincident peak, not at its own peak, as power networks charge large users. Apps wanting guaranteed tier-1 capacity on correlated nights pay a reservation; apps that peak when the platform is quiet pay little.
6. **Governance:** the platform board (platform owner, FinOps lead and two consuming-app owners) approves the event register and the reservations each quarter. Success is measured as zero tier-1 throttling on registered events, tier-2 caught up within an agreed time (for example 30 minutes), and unit cost per million events.

**3. Key trade-offs**

- **Sizing everything at 3A** removes the risk but costs about 1.9 times the capacity for a quarter of an hour a year.
- **Tiering** is cheap, but needs every app to label its traffic honestly, and tier-2 consumers see gaps or delays on event nights.
- **Coincident-peak charging** is fair but needs good per-app metering.

**Where this stops working:** for correlated surges nobody can schedule, such as a breaking-news event or another provider's outage pushing users to you. Then the event plan does not apply, and only always-on headroom for tier 1 plus fast, tested producer degradation protects you.

**Edge cases and exceptions:**

- **Time zones split New Year's Eve into many peaks.** A global group sees midnight roll round the world, which helps, except for the apps whose audience is concentrated in one zone. Plan per region, not per platform.
- **Partitions are fixed on some tiers.** On Event Hubs Standard the partition count cannot be changed after creation, so pre-scaling throughput does not add parallel consumers. Size partitions for the event-night peak from day one.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why the group should pay for capacity that sits idle 364 days a year. What is your answer?
>
> **Quick answer:** Only tier 1 gets reserved event capacity, and it is the traffic users notice: show the cost of that reservation next to the number of messages that would be delayed or lost on the night. Everything else rides on pooled capacity and catches up afterwards, which is the cheap part of the bet.

> 🔗 **Go deeper:** [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

> **Mini-challenge:** A banking group's payments hub normally receives 4,000 payments a second, and its consumers can process 5,000. The group's resilience standard says a 5-minute outage must clear within 15 minutes, and every team alarms when its queue passes 500,000 messages. Last night the broker was down for 5 minutes. Did the hub meet the standard, what does the 500,000 alarm mean in seconds of waiting, and what would you change in the standard?

<details><summary>Answer</summary>

Work it through as in [Q325](#perf-m07/h-q325-ten-minute-outage-leaves-a-90-minute-backlog):

1. Backlog: 4,000 a second × 300 s = 1,200,000 payments.
2. Drain rate: 5,000 − 4,000 = 1,000 a second, the headroom, not the full 5,000.
3. Drain time: 1,200,000 ÷ 1,000 = 1,200 s = **20 minutes**. Missed: at 80% utilisation, each outage minute costs four of recovery.
4. Clearing in 900 s needs 4,000 + 1,200,000 ÷ 900, about **5,333 a second**, if the ledger behind can take it.

The alarm: wait = depth ÷ throughput. At 5,000 a second, 500,000 messages is 100 s of waiting; at a 3 a.m. rate of 500 a second it is 1,000 s ([Q327](#perf-m07/h-q327-queue-alarms-set-in-messages-instead-of-seconds)). One alarm, two very different promises.

Change the standard: alarm on oldest-message age, state recovery objectives in time, and make each hub show its recovery-capacity sum and prove it in a game-day drain test.

</details>

## Where the time goes: latency budgets and the numbers to know (Q329–Q336)

### Q329. Optimising a call that is off the critical path

> **Scenario.** A marketplace's product page calls pricing, stock, reviews and recommendations in parallel, then renders. Pricing takes 450 ms at p50 and the others take under 300 ms. One team spent a quarter cutting reviews from 290 ms to 80 ms, and page p50 did not move at all. Why not, how do you find the critical path from a trace, and where should next quarter's effort go?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the page waits for four answers at once and can only show itself when the slowest one arrives. Making a fast answer faster changes nothing while the slow one is still on its way. A quarter of engineering went into a part the customer never waited for.

**The everyday analogy:** a family leaving for school. Four children get ready at the same time, and the car leaves when the last one has their shoes on. Teaching the quickest child to dress in one minute instead of three does not get the car out of the drive any sooner. Where the analogy breaks: children are slow in the same order every day, while services take turns being slowest, so on some requests reviews really was the last one out of the door.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: calls made **in parallel** run at the same time. The **critical path** is the chain of steps that decides the total time: here, whichever call finishes last, then rendering. A **trace** is a record of one request with a timed bar (a **span**) for each call it makes.

With parallel calls, the page time is the **maximum** of the calls, not the sum:

- Before: max(450, 290, under 300, under 300) = 450 ms, plus render.
- After: max(450, 80, under 300, under 300) = 450 ms, plus render.

Had the calls been sequential, the reviews work would have cut 210 ms. In parallel, reviews finished 160 ms before pricing on a typical request, so the page never waited for it at p50.

Two refinements matter. First, **the critical path moves**: cut pricing from 450 ms to 200 ms and the page does not drop by 250 ms, only to the next-slowest call (just under 300 ms). Second, **the tail differs from the median**: at p99, each service has its own slow moments, so reviews may sometimes have been the last to finish. That is why you measure critical-path share per percentile rather than reasoning from medians.

**2. Production architectural fix**

1. **Find the critical path from traces.** In Application Insights, the end-to-end transaction details view draws each request as a timeline of dependency calls; open slow and typical samples. Then count across all requests which call finished last:

```kusto
// shape only - check the current docs
dependencies
| where timestamp > ago(1d)
| where operation_Name == "GET /product/{id}"
| extend finished = timestamp + duration * 1ms
| summarize arg_max(finished, target) by operation_Id
| summarize pages = count() by target
| order by pages desc
```

   If pricing finishes last on, say, 85% of pages (illustrative), that is where the time is.
2. **Spend next quarter on pricing, with a stopping point.** The target is "just under the next-slowest call" (about 280 ms); every millisecond below that buys nothing until the others improve too. Options: cache prices per product with a short expiry, precompute prices for listed items, or return the list price immediately and fill personalised discounts in later on the page.
3. **Check the parallelism is real.** Confirm in traces that the four calls start within a few milliseconds of each other. Connection-pool limits or a synchronous call hiding in a loop can quietly turn "parallel" into partly sequential.
4. **Guardrail:** make "critical-path share by dependency" a standard panel on the page's dashboard, and require any latency project to show its target is on the critical path before it starts.

**3. Key trade-offs**

- **Caching prices** risks showing a stale price; you need an expiry short enough for promotions and a re-check at basket time.
- **Progressive rendering** (fill in discounts later) makes p50 faster but adds a moment where the price changes on screen, which can hurt trust.
- **Chasing p99 instead of p50** may point back at reviews; decide which percentile the business target uses before choosing.

**Where this stops working:** when the calls are not independent, for example when recommendations need the price first. Then the page is a chain, the critical path is the sum along that chain, and the gains come from breaking the dependency rather than speeding up one call.

**Edge cases and exceptions:**

- **Timeouts set the real worst case.** If a call has a 2 s timeout and no fallback, its tail decides p99.9 no matter how fast its median is. Give each parallel call a timeout and a default (hide reviews, show list price).
- **Sampling can hide the tail.** If tracing keeps 5% of requests, the slowest 1% are thinly represented; keep all slow traces (tail-based sampling) when studying p99.

#### Follow-up question and quick answer

> **Follow-up:** Was the quarter spent on reviews wasted?
>
> **Quick answer:** For page p50, yes. It may still have cut reviews' compute cost, helped p99, or helped other pages that call reviews alone, so check those before writing it off. The lesson is to measure critical-path share before choosing the target.

> 🔗 **Go deeper:** [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know) · [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view)

### Q330. Static reference lookups over the network in fraud scoring

> **Scenario.** A card issuer's fraud scorer makes about 40 lookups per authorisation against static reference data in Azure Managed Redis: card ranges, merchant categories and country rules, 300 MB in total, refreshed once a day. Even batched, these lookups take 4 ms of a 25 ms scoring budget. Why is an in-process copy thousands of times faster per lookup, and what must you get right about loading and refreshing it?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** for every card payment, the fraud checker asks a separate cache server 40 small questions whose answers change only once a day. Each question has to travel across the network and back. Keeping a copy of that reference data inside the checker's own memory makes the answers almost free, but only if the copy is loaded and swapped safely.

**The everyday analogy:** a chef who walks to the cold store at the back of the restaurant for every pinch of salt. Putting a salt pot on the counter, refilled each morning, saves hundreds of trips a night. Where the analogy breaks: if the pot is refilled with the wrong spice, every dish is wrong at once, while a mistake in the cold store would have been caught by whoever fetched from it.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: an **in-process** copy lives in the scorer's own memory, so a lookup is a memory read. A **network round trip** is the time for a request to reach another machine and the answer to come back. **Batching** sends many lookups in one round trip.

The cost is not Redis's work but the trip.

| Step | Calculation | Result |
|---|---|---|
| Batched cost per lookup now | 4 ms ÷ 40 | 100 µs |
| In-process hash lookup (order of magnitude) | about one memory access | about 100 ns |
| 40 in-process lookups | 40 × 100 ns | about 4 µs |
| Speed-up versus batched | 100 µs ÷ 100 ns | about 1,000 times |
| Versus one unbatched round trip (illustrative 0.5 to 1 ms) | 0.5 ms ÷ 100 ns | 5,000 to 10,000 times |

So moving the data in-process frees about 4 ms, 16% of the 25 ms budget, and removes a dependency: a Redis failover can no longer stall authorisations. The data suits it: 300 MB fits in memory, changes once a day, and every instance needs all of it.

**How to prove it:** a span around the lookup batch in the scorer's traces, compared with Redis server-side latency. If the server says microseconds and the client says milliseconds, the time is network and client overhead.

**2. Production architectural fix**

1. **Publish one versioned snapshot a day:** an immutable file (version, checksum, row counts) in Blob Storage. Redis can stay as a fallback.
2. **Load before serving.** Each scorer loads and validates the snapshot at start-up and reports ready only when it is loaded. A scorer with no data must never take traffic.
3. **Build the right structures.** Merchant categories and country rules are exact-key lookups: in .NET, a `FrozenDictionary`, which costs more to build but gives very fast reads. Card ranges are **intervals**, not keys: store them as a sorted array and binary-search them (about 20 comparisons for a million ranges, still well under a microsecond).
4. **Refresh by swapping, not editing.** Build the new version off the hot path, validate it (row counts, spot checks against known answers), then swap one reference atomically. In-flight scores finish on the old version; the old one is collected later. Never update the live structure in place.
5. **Switch versions at an effective time.** Have every instance load the new version early and activate it at a set time, so all instances apply the same rules from the same moment. Stamp the version on every fraud decision for audit.
6. **Guardrail:** alert on snapshot age (for example, over 26 hours), on version spread across instances, and on any instance failing validation, which keeps the previous version and raises an alarm.

**3. Key trade-offs**

- **Memory per instance.** 300 MB of data can take two to three times that in objects (illustrative), and during a swap two versions coexist. Set memory limits for the peak, not the steady state.
- **Start-up time.** Loading and building adds seconds to each scorer start, which slows scale-out on a surge. Keep a warm minimum.

**Where this stops working:** when the data stops being small or static: per-card or per-customer data (hundreds of gigabytes, changing every second) cannot be copied into each instance, and a remote store with batching, or partitioned in-memory data, comes back.

**Edge cases and exceptions:**

- **Start-up stampede.** If 200 scorers restart together and each fetches 300 MB, that is 60 GB in a minute. Serve the snapshot from Blob Storage or a CDN-style cache, and stagger restarts.
- **Intra-day emergency changes.** A sanctioned country or compromised card range cannot wait a day. Support an urgent delta channel that patches by building and swapping a new version, never by editing in place.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep Redis but put it on the same node as the scorer?
>
> **Quick answer:** That shrinks the network trip but keeps serialisation, a socket call and a second process per lookup, so you go from about 100 µs to perhaps tens of microseconds, not to 100 ns. For small, static, read-only data, in-process is simpler and faster; a local Redis suits shared, changing data.

> 🔗 **Go deeper:** [1. Why cache: the numbers](#sd-caching/h-1-why-cache-the-numbers) · [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view)

### Q331. Sizing view events on the back of an envelope

> **Scenario.** A short-video app wants to record every video view as an event: 3 billion views a day, about 250 bytes each, with an evening peak at four times the daily average. Before choosing any product, estimate the average and peak events a second, the bytes written a day and the storage for 90 days with three replicas. Which of those numbers would push you towards a particular design, and why?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** before picking any tool, the team needs a rough sense of how much data this is and how fast it arrives. Four quick sums answer that in two minutes. One of those numbers turns out to matter far more than the others, and it changes the design.

**The everyday analogy:** planning water stations for a city marathon. You need runners per minute at the busiest point, cups per runner and how many crates to stock. The crate count sounds alarming, but what really shapes the station is how many runners pass each table per minute, because each cup has to be handed out one at a time. Where the analogy breaks: runners cannot be bundled, while view events can be packed together, and that is the main design lever.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: an **event** is one small record ("user X watched video Y for Z seconds"). **Events a second** is the arrival rate. A **replica** is an extra copy of the data kept for safety. **Back-of-the-envelope** means rough, rounded arithmetic good to about a factor of two.

| Quantity | Calculation | Result |
|---|---|---|
| Average rate | 3,000,000,000 ÷ 86,400 s | about **35,000 a second** |
| Peak rate | 35,000 × 4 | about **139,000 a second** |
| Peak bandwidth | 139,000 × 250 bytes | about 35 MB a second (about 280 Mbit/s) |
| Bytes a day | 3,000,000,000 × 250 | **750 GB** |
| 90 days | 750 GB × 90 | 67.5 TB |
| With three replicas | 67.5 TB × 3 | about **200 TB** |

**Which number pushes the design?** Not the bandwidth (35 MB a second is modest), nor the storage (large but ordinary for object storage). The number that shapes the design is **139,000 separate events a second**, because per-event costs multiply:

- Writing each view as a database row means about 139,000 inserts a second at peak, each with its own index updates and overhead.
- A streaming service with an events-per-second limit makes this concrete: an Event Hubs Standard throughput unit allows 1 MB or 1,000 events a second of ingress, whichever comes first. By bytes, the peak needs about 35 units; by event count, about 139, more than the 40 a Standard namespace allows.

So the count, not the size, tells you to **batch**: phones send views in batches, the ingest tier packs them into larger events, and storage writes large compressed files rather than rows.

The second number that matters is **what the data is for**. If the main use is "views per video per minute", that collapses billions of rows into a far smaller table, and the 200 TB of raw history is cold archive.

**2. Production architectural fix**

1. **Batch at the edge.** The app buffers views and sends them every few seconds or every 20 views (illustrative), cutting peak requests to about 7,000 a second.
2. **Pack at ingest.** The ingest service writes packed batches to the event stream, so the stream sees thousands of larger events, not 139,000 small ones. Size partitions and capacity units for both bytes and event count.
3. **Aggregate in the stream.** A stream processor keeps running counts per video per minute and writes those to the serving store that powers view counts and creator dashboards.
4. **Land raw events as compressed columnar files.** Write hourly Parquet files to a data lake; columnar compression on repetitive event data is often several times smaller (illustrative, measure your own). Note that managed storage keeps its own copies (LRS, ZRS and so on), so check whether "three replicas" means the service's redundancy or three copies you pay for.
5. **Guardrail:** write the estimate into the design and compare it with measured rates after launch. A 2x error is fine; a 10x error means an assumption was wrong.

**3. Key trade-offs**

- **Batching adds delay.** View counts lag by the batch interval plus processing, usually acceptable for counts, not for fraud or live features.
- **Batching risks loss.** A phone that dies with 20 unsent views loses them; for view counts that is tolerable, for billing it is not.

**Where this stops working:** when each event drives an immediate, individual action (a fraud check, a paid impression that must be billed exactly once). Then you cannot batch freely, and per-event throughput, idempotency and partitioning by key become the design.

**Edge cases and exceptions:**

- **The peak is not four times everywhere.** A viral video concentrates views on one key; if events are partitioned by video ID, one partition takes a large share of the peak. Partition by user or at random for counting.
- **Duplicate views on retry.** A phone resending a batch after a timeout double-counts unless each batch carries an ID and the ingest deduplicates.

#### Follow-up question and quick answer

> **Follow-up:** Marketing now wants to keep raw views for seven years. What changes?
>
> **Quick answer:** Seven years is about 2,555 days, so about 1.9 PB before compression. Raw data then belongs in compressed columnar files on cool or archive storage tiers, with aggregates kept hot, and you ask which questions really need per-view detail after the first 90 days.

> 🔗 **Go deeper:** [The back-of-the-envelope method, step by step](#sd-numbers/h-the-back-of-the-envelope-method-step-by-step) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions)

### Q332. Category pages saturate node network before CPU

> **Scenario.** A home-goods retailer's catalogue API returns full product documents of about 300 KB, and a category page asks for 48 at a time, roughly 14 MB per page. At 1,500 category pages a second during a sale, the API pods' CPU sits at 35%, yet latency climbs and network throughput flat-lines at the same value on every node. What is saturated, what does the arithmetic say, and what would you change?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** to show a grid of 48 products, the shop sends the full description of every product, including everything only the product page needs. The servers are not working hard; they are stuck pushing bytes out of a pipe that is full. Adding CPU will not help; sending less will.

**The everyday analogy:** a warehouse with quick pickers but one narrow loading door. Each order is a catalogue-sized box when the customer only wanted a postcard, so lorries queue at the door while the pickers stand idle. Where the analogy breaks: a warehouse can open a second door the same day, while a VM's network allowance is fixed by its size, so "a bigger door" means a different, more expensive machine.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: **throughput** here is bytes sent a second. **Bandwidth** is the most the network allows. **Saturation** means a resource is full and work queues for it. A **flat line** at the same value on every node is the signature of a fixed cap, not of demand.

| Step | Calculation | Result |
|---|---|---|
| Bytes per page | 48 × 300 KB | 14.4 MB |
| Bytes a second | 1,500 × 14.4 MB | 21.6 GB a second |
| In bits | 21.6 × 8 | about **173 Gbit/s** |
| One D16s_v5 node's documented maximum | from Learn | 12.5 Gbit/s |
| Nodes needed at 100% of the cap | 173 ÷ 12.5 | about **14 nodes**, with zero margin |

Azure allocates each VM a maximum network bandwidth by size, measured on **egress** (traffic leaving the VM), across all its NICs, for all destinations. An API that sends 14 MB per page is egress-heavy, so when every node hits its cap at once, the excess waits in send buffers and TCP slows down: latency climbs while CPU idles at 35%, because the CPU is waiting for the network. Learn also notes these limits are upper bounds, not guarantees.

What does a category grid actually need? Name, price, one image URL, rating and a few badges: about 2 KB a product (illustrative).

**Worked example:** 48 × 2 KB = 96 KB a page; 1,500 × 96 KB = 144 MB a second, about **1.2 Gbit/s**, roughly 150 times less. The same traffic then fits on a single node's network allowance with room to spare.

**How to prove it:** compare each node's outbound network metric with its VM size's documented bandwidth; check the response size distribution in the API's logs; watch TCP retransmits and send-queue lengths rise together with latency while CPU stays flat.

**2. Production architectural fix**

1. **Today: compress and cap.** Turn on response compression (JSON compresses well; measure the ratio) and cap category requests at the grid's visible rows, loading the rest as the user scrolls. Both cut bytes without a schema change.
2. **This sprint: a category projection.** Add a "summary" shape to the API (or a separate endpoint) that returns only grid fields. Read it from a projection stored alongside the full document, so the database also stops reading 300 KB per product.
3. **Cache the grid, not the products.** Category grids are the same for most shoppers; cache the rendered list (or its JSON) at the edge or in a shared cache for a short time, and add personalisation (prices for a loyalty tier, stock) as a small second call.
4. **Then right-size.** With bytes down 150 times, CPU becomes the limit again; scale on CPU and request rate, and keep a network-egress alert per node.
5. **Guardrail:** a response-size budget in the API contract (for example, category responses under 150 KB), checked in the pipeline's performance tests.

**3. Key trade-offs**

- **Compression costs CPU.** You have 65% spare, so this is a good trade here, but it would not be on CPU-bound pods.
- **A second shape means two contracts.** The summary and full documents can drift; generate both from one source.

**Where this stops working:** when the payload is genuinely the product, as with video, large images or file downloads. Then the bytes are the point, and the answer is to serve them from a CDN or Blob Storage directly so they never pass through API nodes at all.

**Edge cases and exceptions:**

- **Bigger nodes are not linear.** In the Dsv5 series, D2s_v5 through D16s_v5 are all documented at 12,500 Mbps, so doubling node size from 8 to 16 vCPUs adds no bandwidth. Check the network column before resizing.
- **Ingress is not capped the same way.** Azure measures the VM allocation on egress, so the pod receiving 14 MB from a cache sees no limit inbound, but the cache's own nodes are sending it and may be the next to saturate.

#### Follow-up question and quick answer

> **Follow-up:** The team asks for network-optimised VM sizes instead of changing the API. Would that work?
>
> **Quick answer:** It would raise the cap, but 173 Gbit/s still needs many large nodes and you would pay to ship 150 times more bytes than shoppers need, to phones that then have to download them. Fix the payload first; resize only if the trimmed traffic still hits the cap.

> 🔗 **Go deeper:** [Q516. Four-megabyte pages saturate bandwidth, not CPU](#sa-m11/h-q516-four-megabyte-pages-saturate-bandwidth-not-cpu) · [Q91. Two-megabyte feed pages on 3G networks](#perf-m02/h-q91-two-megabyte-feed-pages-on-3g-networks)

### Q333. Physics floor for Sydney to London live audio

> **Scenario.** A social audio app hosts live rooms in which speakers in Sydney and London talk through one mixing server in West Europe, with a target of 150 ms mouth to ear. The cities are about 17,000 km apart, light in fibre covers roughly 200 km per millisecond, and real cable routes are longer. What is the floor before any processing, can the target be met, and where would you place the mixing?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** sound has to travel half way round the world through cables, and that alone uses most of the time allowed. After adding the work of capturing, encoding, smoothing and playing the audio, the target is out of reach between Sydney and London. Worse, the current design sends Sydney-to-Sydney conversations via Europe too.

**The everyday analogy:** two choirs in two valleys trying to sing one song through a very long speaking tube. However good the singers, the sound arrives late and they drift out of time. Put a conductor in each valley and both choirs sing in time locally, accepting that the duet across the hills will always lag. Where the analogy breaks: a speaking tube carries sound directly, while a live room also spends time packaging the voice into packets and smoothing out network jitter, delays that have no echo in the valley.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: **mouth to ear** is the time from a speaker making a sound to a listener hearing it. **One way** means in one direction (half a round trip). A **jitter buffer** holds a little audio at the listener to smooth out packets that arrive unevenly. A **mixing server** combines speakers' audio into one stream; a **forwarding server** (often called an SFU) relays each stream without decoding it.

**The physics floor:**

- Straight-line fibre: 17,000 km ÷ 200 km per ms = **85 ms one way**. No cable follows the straight line, so this is an unreachable lower bound.
- Measured on Azure's backbone (Learn's monthly median round-trip table): Australia East to West Europe is about 264 ms round trip, so about **132 ms one way**; UK South to West Europe is about 11 ms round trip, about 6 ms one way.
- Sydney speaker to London listener via West Europe: about 132 + 6 = **138 ms of network one way**, before either user's home or mobile network.

**The rest of the budget (illustrative, typical of real-time audio):**

| Step | Time |
|---|---|
| Capture and one audio frame | about 20 ms |
| Encode and decode | a few ms |
| Mixing (decode, combine, re-encode) | about 10 to 20 ms |
| Jitter buffer at the listener | about 30 to 60 ms |
| Access networks at both ends | about 10 to 40 ms |

Adding these to 138 ms gives roughly **210 to 280 ms**. So the 150 ms target **cannot be met** for Sydney to London with any placement; even perfect straight fibre would leave 65 ms for everything else.

The larger, fixable problem is **local pairs**. Two Sydney speakers in the same room now talk via Europe: about 264 ms of round-trip network alone, against perhaps 30 to 60 ms with a nearby server.

**2. Production architectural fix**

```mermaid
flowchart LR
  subgraph au["Australia East"]
    S1["Sydney speakers"] --> A["Media server<br/>Australia East"]
  end
  subgraph uk["UK South"]
    L1["London speakers"] --> B["Media server<br/>UK South"]
  end
  A -->|"one cascade link<br/>about 130 ms one way"| B
  B -->|"cascade link"| A
  A --> S2["Sydney listeners"]
  B --> L2["London listeners"]
```

1. **Place media servers near users and cascade them.** Each speaker connects to the nearest region; the regional servers exchange streams over one link. Local pairs stay local (well under 150 ms); cross-continent pairs pay the physics once, not twice.
2. **Forward instead of mixing in the middle.** Relaying streams without decoding removes a decode and re-encode step (about 10 to 20 ms) from every path; let listeners' apps mix a handful of active speakers.
3. **Set honest targets by path.** For example, 150 ms within a region, and "best effort, about 250 ms" between continents. Design the room for it: speaking-turn cues and a visible "speaking" indicator help conversation flow under delay.
4. **Guardrail:** measure mouth-to-ear per path in production (synthetic test calls between regions) and alert when a path exceeds its own target.

**3. Key trade-offs**

- **More regions, more servers.** Cascading needs media servers in every major audience region, even when rooms are small.
- **Client-side mixing** costs phone CPU and bandwidth when many people speak at once; cap active speakers.

**Where this stops working:** when the business really needs sub-150 ms between hemispheres, as with live music jamming. Physics forbids it; the design then changes the product (performers take turns, or one side plays to a delayed backing) rather than the network.

**Edge cases and exceptions:**

- **Rooms with one speaker and a worldwide audience** are a broadcast, not a conversation. Delay barely matters; use one origin and edge delivery, and spend no effort on cascade latency.
- **Mobile users on poor networks** can add 100 ms or more of their own; a target per path should be measured at the network edge as well as end to end, so you know whose delay it is.

#### Follow-up question and quick answer

> **Follow-up:** Would placing one mixing server half way, say in Asia, help Sydney to London?
>
> **Quick answer:** Not for that pair: a server on the path cannot make the path shorter, and any detour makes it longer. It also makes Sydney-to-Sydney and London-to-London worse than local servers would. Regional servers with a cascade are better for every pair.

> 🔗 **Go deeper:** [Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline) · [Q45. New read regions leave Sydney at 310 ms](#perf-m01/h-q45-new-read-regions-leave-sydney-at-310-ms)

### Q334. Ledger working set outgrows memory overnight

> **Scenario.** A bank's ledger database served reads at a p99 of 4 ms for a year. One morning, with no release, p99 jumped to 28 ms. The server has 64 GB of memory for its buffer cache, and the accounts and index pages touched each day have just grown past 70 GB after a merger brought in new customers. Why does crossing that line cause a cliff rather than a slope, and what are your options?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the database keeps the data it uses most in fast memory. After the merger, the data it needs each day no longer fits, so some reads have to go to much slower storage. Because the slowest 1% of reads is what the team measures, a small share of slow reads is enough to make the number jump overnight.

**The everyday analogy:** a library reading room with one big desk that holds 64 books, and readers who need 70 different books through the day. Every time a reader asks for a book that is not on the desk, a librarian walks to the basement stacks, which takes far longer than reaching across the desk. Where the analogy breaks: a librarian would notice the desk is too small and add a shelf, while a database keeps silently evicting and re-fetching pages until someone looks at the numbers.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: the **buffer cache** (in SQL Server, the buffer pool) is memory where the database keeps recently used **pages**, the fixed-size blocks data is stored in. The **working set** is the data actually touched in a period. A **cache miss** is a read that must go to storage. **p99** is the time that 99% of reads beat.

While the working set fits in memory, almost every read is a memory read and p99 reflects query work. Once it does not fit, a share of reads must go to storage. Rough, step-by-step arithmetic (assuming fairly even access; skewed access is kinder, scans are crueller):

- Share of working set that cannot stay in memory: (70 − 64) ÷ 70 ≈ **8.6%**.
- A read that touches two leaf or data pages (illustrative; upper index levels stay hot) has a chance of at least one miss of 1 − 0.914 × 0.914 ≈ **16%**.

That is the cliff. **p99 only looks at the slowest 1%**. When fewer than 1% of reads touch storage, p99 is a memory number. Once more than 1% do, as here at about 16%, p99 becomes a storage number. Storage latency is a different order of magnitude: Learn describes Azure SQL Database General Purpose storage at about 5 to 10 ms, and Business Critical's local SSD at about 1 to 2 ms on average. Two or three sequential misses at 5 to 10 ms each explain 28 ms.

Worse, when pages needed again soon are evicted, the cache **thrashes**, so misses can exceed the simple share, especially if batch jobs or new merger reports scan cold data through the same cache.

**How to prove it:** physical reads a second up sharply, page life expectancy (how long a page stays in memory) dropping, `PAGEIOLATCH` waits (sessions waiting for a page to arrive from storage) dominating wait statistics, and the change lining up with the merged customers' first full business day.

**2. Production architectural fix**

1. **Today: more memory, if a quick resize is possible.** A size with comfortably more than 70 GB of cache (say 100 GB, for growth) restores the old behaviour fastest. On Azure SQL, memory scales with vCores, and Hyperscale offers a memory-optimised premium-series option; check the current sizes.
2. **Find what touches cold pages.** Look for new merger jobs, reports or reconciliation scans reading whole tables during business hours. Move them to a readable secondary or off-peak, so they stop evicting hot pages.
3. **Shrink the working set.** Page or row compression puts more rows per page; drop unused indexes and narrow wide ones; move closed or dormant accounts' history to separate partitions or an archive store, so daily reads touch fewer pages.
4. **Make misses cheaper.** If misses are unavoidable, faster storage (local SSD tiers) turns a 5 to 10 ms miss into about 1 to 2 ms.
5. **Split the cache by data.** Read replicas routed by account range each cache their own half of the working set, so each needs about 35 GB rather than 70 GB.
6. **Guardrail:** a capacity metric of "daily working set ÷ cache memory", alerting at 80%, and a mandatory capacity check in every merger or migration plan.

**3. Key trade-offs**

- **More memory** is quickest but costs every hour, and the next merger repeats the problem.
- **Compression** saves memory and storage but costs CPU on reads and writes.
- **Range-routed replicas** add routing logic and read-your-writes concerns for the primary.

**Where this stops working:** when the working set keeps growing faster than any single machine's memory. Then the answer is partitioning the ledger across databases (sharding by account) so each part's working set fits in its own memory.

**Edge cases and exceptions:**

- **Failover starts with a cold cache.** After a failover the new primary has an empty or partial cache, so p99 can look like this for a while. Warm up by replaying common reads, or accept a known recovery window.
- **Month-end reports reshape the working set.** The set touched on the last business day can be much larger than a normal day's; size for the worst day of the month, not the average.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add a Redis cache in front of the ledger?
>
> **Quick answer:** A ledger's reads must reflect the latest committed balance, so a separate cache adds staleness and invalidation risk to the most sensitive data. Fixing the database's own cache keeps one source of truth; an external cache fits reference data or read-only statements, not live balances.

> 🔗 **Go deeper:** [Q512. Nightly cold scan flushes the working set](#sa-m11/h-q512-nightly-cold-scan-flushes-the-working-set) · [Taming Azure SQL for the ledger](#sd-storage-engines/h-taming-azure-sql-for-the-ledger)

### Q335. Design reviews that arrive without numbers

> **Scenario.** A banking group's architecture board reviews 200 designs a year, and three of last year's biggest performance incidents came from designs that never stated a peak rate, a payload size or the number of network round trips per transaction. The board wants a one-page estimate in every design without slowing delivery. Which few numbers would you require, how would reviewers sanity-check them, and how would you know the rule is working?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** designs are being approved without anyone writing down how busy the system will be, how big its messages are, or how many trips across the network each transaction makes. Three big incidents came straight from those gaps. The fix is a short, standard set of numbers that takes an hour to fill in and minutes to check.

**The everyday analogy:** a building inspector who asks for the load calculation before approving a balcony: how many people, how heavy, how far it sticks out. The inspector does not redesign the balcony; three numbers and one multiplication reveal whether it holds a party of twenty. Where the analogy breaks: a balcony's load is fixed in law, while a system's load grows with the business, so the numbers must be re-checked after launch, not only at approval.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: a **peak rate** is the busiest load to expect, in requests or messages a second. **Payload size** is the bytes per request and response. A **round trip** is one request across the network and its reply; **sequential** round trips happen one after another, so their times add up. An **estimate** here means rounded arithmetic good to about a factor of two.

Incidents like these are arithmetic nobody did, because the review form asked about components and security, not quantities. Three numbers multiply into most of the risks:

| Check | Formula | What it catches |
|---|---|---|
| Bandwidth | peak rate × payload | saturated links and nodes |
| Latency floor | sequential round trips × round-trip time | budgets broken by design |
| Concurrency | peak rate × response time (Little's law) | pool, thread and quota caps |

**Worked example** (an illustrative payment design): 2,000 transactions a second × 40 KB = 80 MB a second, fine. But 6 sequential calls to a service in another region × 80 ms round trip = 480 ms against a 300 ms budget, a failure visible on the page before a line of code. And 2,000 a second × 0.5 s = 1,000 concurrent calls to a partner capped at 400: a second failure.

**2. Production architectural fix**

1. **Require one page, seven numbers.** Peak rate (busiest 15 minutes, now and in three years); payload sizes (typical and largest); sequential round trips per transaction on the critical path, and where each goes (same zone, other region, third party); the latency target and percentile; data growth and the daily working set; the tightest downstream limit (a concurrency cap, quota or rate limit); and the headroom at peak.
2. **Give reviewers a ten-minute sanity check.** Apply the three formulas above; compare against the numbers every engineer should know (memory, same-region, cross-region round trips); compare peak with today's telemetry for a similar system; challenge ratios (peak-to-average outside 2 to 10 times needs an explanation).
3. **Make it fast to fill in.** A template with the formulas built in, and links to telemetry queries that pull current peaks for existing systems. Domain architects coach the first few teams.
4. **Tier the rule.** Tier-1 payment and ledger designs need the full page and a reviewer sign-off; low-risk internal tools need only peak rate and payload. Most designs should not wait for the board at all: a domain architect checks the page asynchronously.
5. **Close the loop after launch.** At 90 days, compare the estimate with measured production numbers. Estimates within 2x are good; a 10x miss triggers a short blameless review of the assumption, not of the author.
6. **Who decides:** the board chair (chief architect) mandates the page; domain architects own the reviews; the SRE or platform team supplies the telemetry queries and the 90-day comparison.

**How to know it works:** track four numbers each quarter: share of designs with a complete page (target over 95% within two quarters); share of estimates within 2x at 90 days; performance incidents whose root cause was an unstated quantity (target zero); and median review lead time (must not rise, or teams will route around the rule).

**3. Key trade-offs**

- **More forms can mean box-ticking.** Keep it to one page and seven numbers; reject essays.
- **Estimates can give false confidence.** A tidy number can hide a wrong assumption, which is why the 90-day comparison matters more than the first review.

**Where this stops working:** for genuinely novel workloads with no comparable telemetry (a new product line, a new AI service). Estimates there are guesses, and the rule should require an early load test and a staged launch instead of trusting the page.

**Edge cases and exceptions:**

- **Third-party limits hidden in contracts.** Concurrency caps and rate limits often live in commercial agreements architects never see; make procurement add them to a shared register.
- **Aggregated risk.** Twenty designs that each use 10% of a shared database are fine one by one and fatal together; the board should keep a running total for shared platforms.

#### Follow-up question and quick answer

> **Follow-up:** A delivery lead says the page will add a week to every project. How do you respond?
>
> **Quick answer:** Measure it: pilot with 20 designs and publish the median time to complete the page and the review lead time. If the page takes more than an hour or two, the template is wrong, not the rule; fix the template.

> 🔗 **Go deeper:** [Common estimation mistakes](#sd-numbers/h-common-estimation-mistakes) · [Q183. Nine hundred APIs with no shared definition of fast](#perf-m04/h-q183-nine-hundred-apis-with-no-shared-definition-of-fast)

### Q336. Store tills over lossy links to the cloud

> **Scenario.** A retail group wants every till in its 1,200 stores to call a cloud price and promotion service directly, retiring the in-store servers. Store links have round trips of 40 to 120 ms, and rural stores on 4G see 2% packet loss at busy times. The target from scan to price on screen is 300 ms, with one call per scan. Is cloud-only viable, what do the network numbers imply, and what would you keep in the store?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every time a cashier scans an item, the till would ask a computer far away for the price. On good links that is fast enough, but on busy rural links some questions get lost and must be asked again, so the price appears late. If the link drops, the till cannot price anything and customers cannot pay.

**The everyday analogy:** a corner shop that phones head office to check the price of every item at the counter. On a crackly line every few calls need "sorry, say that again", and when the line is down the shop cannot sell at all. A printed price list behind the counter, updated every morning, makes the phone a back-up instead of a necessity. Where the analogy breaks: the printed list can go stale quietly, while a till's price file can be checked for its version and freshness automatically.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms: **round-trip time** (RTT) is the time for a message to reach the cloud and the reply to come back. **Packet loss** is the share of network packets that never arrive and must be sent again. The **retransmission timeout** is how long the sender waits before resending a lost packet. A **handshake** is the set of round trips needed to open a secure connection.

**Best case, warm connection:** one round trip of 40 to 120 ms, plus service and till time (say 50 ms, illustrative), fits in 300 ms.

**New connection:** TCP needs one round trip to connect and TLS 1.3 another before the request's own round trip: 3 × 120 ms = **360 ms**, over budget before any work. Connections must be kept open and warm.

**Packet loss, step by step:**

- A small request and reply is about four packets (illustrative). Chance at least one is lost at 2%: 1 − 0.98^4 ≈ **8%** of scans.
- A short exchange has too few later packets to trigger fast recovery, so it often waits for a retransmission timeout. RFC 6298 recommends a minimum of 1 second; Linux has long used about 200 ms.
- So about 8% of scans in those stores take 120 + 200 ms or more: **over 300 ms, about one scan in twelve**, at exactly the busiest times.

**Link failure:** with cloud-only pricing, a store whose link drops cannot sell, and across 1,200 stores a dropped link somewhere is a routine event, not a rare one.

So cloud-only is viable as the **source of truth**, not as the **hot path** for every scan.

**2. Production architectural fix**

```mermaid
flowchart LR
  subgraph cloud["Cloud"]
    P["Price and promotion<br/>service"] --> F["Store price files<br/>versioned deltas"]
  end
  subgraph store["Each store"]
    T["Till with local<br/>price and promo copy"]
    E["Small store edge<br/>cache, optional"]
  end
  F -->|"push deltas<br/>every few minutes"| E
  E --> T
  T -->|"basket-level offers<br/>async, with fallback"| P
```

1. **Keep a local price and promotion copy on each till** (or on a small store edge device that tills share). Store prices typically change a few times a day, and one store's file is likely small enough to hold locally (measure it). A scan becomes a local lookup in microseconds.
2. **Push changes as versioned deltas.** The cloud publishes changes per store; tills apply them atomically and report their version. Set a propagation objective, for example 99% of stores current within 5 minutes, and alert on stores that fall behind.
3. **Call the cloud only where it adds value.** Personalised offers, loyalty balances and basket-level promotions can be checked at total time with a short timeout and a local fallback (apply the standard promotion, reconcile later).
4. **Retire the in-store servers, not the in-store data.** The heavy servers go; the price data stays on hardware the store already has.
5. **Measure per store.** Scan-to-price p99 and price-file age, by store and link type. Pilot in urban stores, then rural, then all 1,200.
6. **Who decides and how success is measured:** retail operations and enterprise architecture jointly own the design; success is scan-to-price p99 under 300 ms in every store, zero sales lost to link outages, and price-file age within the propagation objective.

**3. Key trade-offs**

- **Two copies of prices.** Local copies can be stale; a till charging a price different from the shelf label is a customer-trust and compliance problem, so freshness must be monitored per till.
- **Till software becomes stateful.** Updates, storage and version checks add work for the till platform team.

**Where this stops working:** when pricing becomes truly per-customer and real-time (dynamic prices, individual offers on every item). Then each scan needs fresh, personal data, and the design moves to a store edge with a richer local engine, or to better links in the stores that need it.

**Edge cases and exceptions:**

- **Price changes at a set time.** A promotion that starts at 09:00 must start on every till at 09:00, not when the delta arrives. Ship changes in advance with an effective-from time.
- **Links that are slow but not down.** A 4G link with 10% loss is worse than one that is clearly offline, because tills keep trying. Use a short timeout and switch to local-only mode on sustained loss.

#### Follow-up question and quick answer

> **Follow-up:** Could HTTP/3 over QUIC fix the packet-loss problem and keep cloud-only?
>
> **Quick answer:** It helps: it can recover from loss somewhat faster and avoids one connection's loss blocking others, but a lost packet still costs at least an extra round trip, and it does nothing for a link that is down. It is a good improvement for the cloud calls you keep, not a reason to remove the local copy.

> 🔗 **Go deeper:** [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know) · [Q129. 900 stores outgrow a single VPN Gateway](#sa-m03/h-q129-900-stores-outgrow-a-single-vpn-gateway)

> **Mini-challenge:** A social app's redesigned stories tray has a 400 ms target. The design: the phone opens a fresh TLS 1.3 connection to the API (100 ms round trip), the API makes 3 sequential calls to a profile service in another region (80 ms round trip each), and the reply carries 30 stories with 150 KB of inline thumbnail data each. Peak is 4,000 trays a second, on API nodes allowed an illustrative 12.5 Gbit/s of egress each. Which numbers break the design before any code is written?

<details><summary>Answer</summary>

Two formulas from [Q335](#perf-m07/h-q335-design-reviews-that-arrive-without-numbers) are enough.

**Latency floor (sequential round trips × round-trip time):**
1. New connection: TCP, then TLS 1.3, then the request: 3 × 100 = 300 ms ([Q336](#perf-m07/h-q336-store-tills-over-lossy-links-to-the-cloud)).
2. Profile calls: 3 × 80 = 240 ms.
3. Total: 540 ms of waiting, over budget before any work.

**Bandwidth (peak rate × payload):**
1. Per tray: 30 × 150 KB = 4.5 MB.
2. At peak: 4,000 × 4.5 MB = 18 GB a second, about 144 Gbit/s.
3. 144 ÷ 12.5 is about 12 nodes flat out, the flat line of [Q332](#perf-m07/h-q332-category-pages-saturate-node-network-before-cpu).

The fix: keep connections warm (one round trip, 100 ms), fetch profiles in one parallel batch or cache them in-region (80 ms at most), and send thumbnail URLs for a CDN to serve. At an illustrative 2 KB a story, 4,000 × 60 KB = 240 MB a second, about 1.9 Gbit/s, and the floor drops to about 180 ms.

</details>

## Caching fundamentals: hit ratios, TTLs and warm-up (Q337–Q344)

### Q337. From 90 to 95 percent hit ratio halves database load

> **Scenario.** A fashion retailer's product-detail cache has a 90% hit ratio. Hits take 1 ms and misses 40 ms, and at peak the database takes 6,000 misses a second and runs hot. The team plans to double the database tier; a colleague says a 95% hit ratio would do the same job. Why is the miss ratio the number that matters, what would 95% mean for database load and average latency, and how might you get there?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shop keeps copies of product pages in a fast memory store, but one visit in ten still falls through to the database, and at peak that is too many. The team wants a database twice the size; a colleague thinks catching a few more visits in the fast store would give the same relief for less.

**The everyday analogy:** a pharmacy keeps the 90% of prescriptions it fills most often on the shelf behind the counter, and the clerk walks to the back storeroom for the rest. The storeroom clerk is run off their feet. Hiring a second storeroom clerk halves the strain, but so does stocking the front shelf well enough that only one customer in twenty needs the storeroom. Where the analogy breaks: a pharmacy shelf never empties itself, while a cache can lose everything in one restart, and then the storeroom sees every customer at once.

#### Architectural answer

**1. Root cause / core challenge**

A few plain definitions first:

- A **hit** is a read the cache can answer. The **hit ratio** is the share of reads that are hits.
- A **miss** is a read the cache can't answer, so it goes to the database. The **miss ratio** is 1 minus the hit ratio.
- The database only ever sees misses. So its load is **total reads × miss ratio**.

Work out the total traffic from the scenario:

- 6,000 misses a second ÷ 0.10 miss ratio = **60,000 reads a second**.

Now move the hit ratio from 90% to 95%:

- Miss ratio falls from 10% to 5%.
- Database load = 60,000 × 0.05 = **3,000 a second**. That is half of today.

Hits rose by only 5 points, which sounds small, but misses **halved**. Doubling the database tier also gives each half 3,000 a second, so the colleague is right.

Average latency is a weighted average of hits and misses:

- At 90%: 0.90 × 1 ms + 0.10 × 40 ms = 0.9 + 4.0 = **4.9 ms**.
- At 95%: 0.95 × 1 ms + 0.05 × 40 ms = 0.95 + 2.0 = **2.95 ms**, about 40% lower.

A cooler database also answers misses faster, so the real gain is larger. But **p99**, the latency that 99 in 100 reads beat, is still a miss at 95%, so it improves only as far as misses get faster.

**How to prove where the misses come from:** tag every miss with a reason: never cached, expired, evicted for space, invalidated, or a key variant (the same product cached per locale or query string). Compare with the Azure Managed Redis **Cache Misses**, **Expired Keys** and **Evicted Keys** metrics.

**2. Production architectural fix**

1. **Measure for a week before buying anything.** The miss-reason breakdown tells you which lever works.
2. **Expiry misses: hold entries longer and invalidate on change.** A **TTL** (time to live) is how long an entry stays before the cache deletes it. Publish a product-changed event and delete that key when the product changes. Then the TTL can be hours, with a random spread (jitter) so entries don't expire together.
3. **Evictions: fix memory first.** Eviction means the cache throws entries out to make room. Shrink values (drop unused fields, compress) or add memory. Check the eviction policy: the Azure Managed Redis default is `volatile-lru`, which only evicts keys that have a TTL. Keys without one squat in memory.
4. **Key variants: cache once, assemble per request.** Cache the product core once; keep locale, price and stock as small separate keys with their own TTLs. Strip query parameters that don't change the response.
5. **Fewer duplicate misses.** .NET `HybridCache` lets only one caller per key, per instance, run the database load while the others wait.
6. **Guardrail.** Alert on **misses per second** against the database's tested headroom, not on hit ratio alone.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Double the database | No code; also helps when the cache fails | Paid every hour; hides the miss problem |
| Longer TTL with invalidation | Halves misses cheaply | A missed change event serves stale details |
| More cache memory | Cuts eviction misses | Gains shrink as size grows |

**Where this stops working:** if most remaining misses are cold reads of long-tail products that are each viewed once a day, no TTL or memory change helps. Then the database tier or a read replica has to carry them.

**Edge cases and exceptions:**

- **A higher hit ratio makes the cache load-bearing.** At 95%, a cold cache sends the database 60,000 reads a second instead of 3,000: 20 times its load. Plan for cache failure before you celebrate (see Q344).
- **Server-side hit ratio can mislead.** The Redis figure counts every client's reads, including health checks and batch jobs. Measure the product-detail path itself.

#### Follow-up question and quick answer

> **Follow-up:** If 95% halves the database load, will it also halve page p99?
>
> **Quick answer:** No. p99 is still a miss at 95%, so it only improves as far as a cooler database answers faster. To move p99, make misses cheaper: a better index, or serving a slightly stale copy while you refresh.

> 🔗 **Go deeper:** [1. Why cache: the numbers](#sd-caching/h-1-why-cache-the-numbers) · [Q87. Ninety Redis clusters and a 61 percent median hit ratio](#perf-m02/h-q87-ninety-redis-clusters-and-a-61-percent-median-hit-ratio) · [Q511. volatile-lru with no TTLs rejects writes](#sa-m11/h-q511-volatile-lru-with-no-ttls-rejects-writes)

### Q338. Six-hour TTL expires 30 million entries at once

> **Scenario.** A social network's nightly job warms its profile-card cache at 04:00, loading 30 million entries with a six-hour TTL. Every day at about 10:00, the profile database spikes to 100% CPU for several minutes and profile p99 jumps from 20 ms to 1.5 s, although traffic is smooth. What is synchronising the misses, and how would you change the TTL and refresh design so that expiry is spread out?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every night a job fills the cache with 30 million profile cards, each stamped "throw away after six hours". So at about ten in the morning they all expire together, the database is swamped, and profiles take over a second to appear.

**The everyday analogy:** a bakery bakes every loaf at 4 a.m. and stamps them all "sell within six hours". At 10 a.m. the whole shop is binned at once, and the baker has to rebake everything while a queue forms out of the door. Stagger the stamps, and the baker refreshes a few trays at a time all day. Where the analogy breaks: the cache only rebakes a loaf when someone asks for it, so the rush lands on whatever people happen to read at 10:00, and the rebaked entries all get new stamps from 10:00.

#### Architectural answer

**1. Root cause / core challenge**

The **TTL** (time to live) is how long the cache keeps an entry before deleting it. The job set the same TTL on every entry within one short window. So the entries also expire within one short window: 04:00 + 6 hours = **10:00**. Traffic is smooth; the **expiry** is not.

Show the size of the wave, with an illustrative 20-minute load window:

- 30,000,000 entries ÷ 1,200 seconds = **25,000 expiries a second** around 10:00.
- Every popular profile read in those minutes becomes a **miss** (a read the cache can't answer) and goes to the database.
- If 100 users read the same popular profile in that second, all 100 query the database: a **stampede**.

There is a second trap: the **echo**. The misses at 10:00 refill the cache with fresh six-hour TTLs, so the hot entries now all expire at about **16:00**. The wave shrinks each cycle but keeps returning.

**How to prove it:** plot the Azure Managed Redis **Expired Keys** and **Cache Misses** metrics per minute next to database CPU; the 10:00 spike lines up with expiries, not traffic. Sampled keys' remaining TTLs bunch together.

**2. Production architectural fix**

1. **Stop tomorrow's spike: add jitter to the warm job.** Set each entry's TTL to 6 hours plus or minus a random 20%. Expiry then spreads over 4.8 to 7.2 hours, which is 8,640 seconds: 30,000,000 ÷ 8,640 = about **3,500 expiries a second**, and only the ones that are read cause misses.
2. **Apply jitter on every write, not only in the job.** The cache-aside path (read the cache, load from the database on a miss, write it back) must add jitter too, or the echo returns.
3. **Refresh before expiry.** Give each entry a **soft expiry** before its real TTL. A read after the soft expiry serves the cached copy and triggers one background refresh. Users never wait, and refreshes follow real reads.
4. **Collapse duplicate misses.** Allow one database load per key at a time (a lock key in Redis, or .NET `HybridCache`, which coordinates callers within one instance). Everyone else waits for that one result.
5. **Invalidate on change, and lengthen the TTL.** A profile changes rarely. Publish a profile-changed event and delete the key then. The TTL becomes a safety net, such as 24 hours with jitter.
6. **Question the warm job.** Warm only the most-read cards, or drop the job once refresh-ahead is in place.

```mermaid
flowchart TD
  R["Read profile card"] --> C{"In cache?"}
  C -->|"No"| S["One loader per key<br/>reads the database"]
  C -->|"Yes"| F{"Past soft expiry?"}
  F -->|"No"| H["Serve from cache"]
  F -->|"Yes"| B["Serve cached copy<br/>refresh once in background"]
  S --> W["Write back with TTL<br/>plus or minus 20 percent"]
  B --> W
```

```csharp
// shape only - check the current docs
static TimeSpan Jittered(TimeSpan baseTtl, double spread = 0.2)
{
    var factor = 1 + (Random.Shared.NextDouble() * 2 - 1) * spread;
    return TimeSpan.FromSeconds(baseTtl.TotalSeconds * factor);
}
await db.StringSetAsync(key, card, Jittered(TimeSpan.FromHours(6)));
```

**3. Key trade-offs**

- **Jitter** is one line of code. Some entries expire earlier than before, so total refreshes rise slightly.
- **Soft expiry** means a user may see a card that is a few seconds older than it could be. For profile cards that's fine; for privacy settings it isn't, so invalidate those on change.
- **Single-flight loading** adds a lock or wait path. A stuck loader must time out, or readers wait on it.

**Where this stops working:** if the cache is too small for the morning's working set, misses come from **eviction** (entries thrown out for space), not expiry. Then jitter changes nothing, and memory or smaller entries are the fix.

**Edge cases and exceptions:**

- **The job reruns after a failure.** A retry at 05:30 creates a second synchronised wave at 11:30. Jitter in the job fixes both runs.
- **A celebrity profile still stampedes.** Jitter spreads different keys, not readers of one key. Single-flight loading is what protects the hottest keys.

#### Follow-up question and quick answer

> **Follow-up:** Why not just give the profile cards no TTL at all?
>
> **Quick answer:** Then nothing ever leaves the cache except by eviction, and with the Azure Managed Redis default `volatile-lru` policy, keys without a TTL can't be evicted, so memory fills and writes fail. Keep a long jittered TTL as a safety net and rely on change events for freshness.

> 🔗 **Go deeper:** [6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) · [TTL jitter helper](#sd-caching/h-ttl-jitter-helper) · [Q517. Homepage stampede on a 1.8-second rebuild](#sa-m11/h-q517-homepage-stampede-on-a-1-8-second-rebuild)

### Q339. Cache misses for merchants not on the risk list

> **Scenario.** A payment processor's fraud service checks each transaction's merchant against a risk list cached in Redis. The hit ratio is only 38%, because most merchants are not on the list at all, so every check for a clean merchant misses and goes to the database. Should you cache the "not found" answers, how long can such an answer live when a merchant can be added to the list at any moment, and what alternatives would you weigh?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** for every card payment, the fraud service asks "is this shop on our risk list?" The cache only remembers risky shops, so for the 62% of payments at ordinary shops it has no answer and asks the database every time.

**The everyday analogy:** a nightclub bouncer has a list of banned guests, but when a guest isn't on it he phones head office to double-check, every time, so the queue crawls. A "checked, fine" hand stamp would help, but someone might be banned five minutes after the stamp. Where the analogy breaks: unlike a pocket list, the full risk list can be copied to every bouncer and updated over a radio within seconds, so "not on the list" can become an answer he trusts.

#### Architectural answer

**1. Root cause / core challenge**

Some plain terms:

- The **hit ratio** is the share of lookups the cache can answer.
- A **negative result** is the answer "not found". Most caches only store positive results, the things that exist.
- **Negative caching** means storing "not found" too, with an expiry.

Here the cache stores only merchants on the list. A clean merchant has no key, so the lookup always misses. With an illustrative 10,000 checks a second:

- Misses = 10,000 × (1 − 0.38) = **6,200 database lookups a second**, almost all returning "not found", each adding a round trip to the payment.

The real question is **how stale a "not found" may be**. If a merchant is added while a cached "not found" still lives, its payments pass this check until the entry expires. That window is a **risk exposure**, and the risk team should set it.

**How to prove it:** count checks by outcome and the database queries the fraud service sends. Measure the list too: entries, and changes a day.

**2. Production architectural fix**

1. **If you cache negatives, let them live only as long as the risk team accepts.** A "not found" with a 60-second TTL (illustrative) cuts lookups for busy merchants to one a minute each. Agree that 60 seconds in writing.
2. **Make additions overwrite negatives.** When the risk team adds a merchant, the same operation writes the positive entry to the cache, replacing any "not found". Now the TTL only covers rare race conditions, not normal additions.
3. **Better: hold the whole list, not lookups.** A risk list is usually small compared with all merchants. Load it **in full** into memory in every fraud pod as a set, tagged with a version number. When the set is complete, absence *is* the answer: no miss, no database, no network. Keep it fresh with change events, and reload it in full every few minutes as a safety net.
4. **Fail safe on staleness.** If a pod's copy is older than the agreed window, it falls back to the database or reports itself not ready.
5. **Alternative: a Bloom filter.** A **Bloom filter** is a compact bit pattern that answers "definitely not in the set" or "maybe". It never misses a real member, so only the "maybe" answers go on to the database. Azure Managed Redis offers it through the RedisBloom module on the Memory Optimized, Balanced and Compute Optimized tiers; on Redis 7.4 you choose modules when you create the instance. An in-process filter works too.
6. **Guardrail.** Alert on list age per pod; test "add a merchant, then pay there" in every release.

**3. Key trade-offs**

| Option | Database lookups | Staleness risk | Cost |
|---|---|---|---|
| Negative cache with TTL | One per merchant per TTL | Up to the TTL, unless additions overwrite | Many keys for clean merchants |
| Full list in memory | None | Seconds, via events, with a version check | Memory per pod; reload logic |
| Bloom filter | Only for "maybe" | Must add new members at once | Removals are hard; false positives cost a lookup |

**Where this stops working:** if the list grows into the tens of millions, or "risk" becomes a model score rather than membership, a full copy per pod stops making sense. Then cache scores with short TTLs.

**Edge cases and exceptions:**

- **Unnormalised merchant IDs.** "M-0042" and "m0042" become two keys; one may be on the list while the other is cached as clean. Normalise IDs before every lookup and every write.
- **Random IDs fill the negative cache.** A caller sending made-up merchant IDs creates millions of "not found" keys. Cache negatives only for IDs that exist in the merchant registry.
- **Bloom filters can't forget.** A merchant removed from the list stays a "maybe" until you rebuild the filter. That costs only lookups, never a missed fraud check, but rebuild on a schedule.

#### Follow-up question and quick answer

> **Follow-up:** A reader fetched "not found" from the database just before a merchant was added, then wrote it to the cache just after. How do you stop that stale negative?
>
> **Quick answer:** Write entries with the list version they were read at, and refuse to overwrite a newer version. Or delete the key again a second after each addition. With the full in-memory list and a version check, the race can't happen at all.

> 🔗 **Go deeper:** [7. Failure mode 2: cache penetration](#sd-caching/h-7-failure-mode-2-cache-penetration) · [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Q85. Blocked cards still approved from a 15-minute cache](#perf-m02/h-q85-blocked-cards-still-approved-from-a-15-minute-cache)

### Q340. Reading the cache size curve after user growth

> **Scenario.** A social app's 64 GB Redis cache of user profiles held a 94% hit ratio until daily active users grew by half; it now sits at 78%. Replaying a day of real keys against simulated cache sizes gives 88% at 96 GB, 93% at 128 GB and 95% at 256 GB. How do you read this curve, how do you pick the size that pays for itself, and could a different eviction policy change the answer?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after the user base grew by half, the profile cache answers far fewer requests. A simulation shows how much a bigger cache would help, and the team must decide how much memory is worth buying.

**The everyday analogy:** a family's fridge held a week's food until relatives moved in; now many meals need a trip to the shop. A slightly bigger fridge fixes most of it; one twice that size mostly stores jars nobody opens. Where the analogy breaks: a fridge doesn't choose what to throw out, but a cache does, and a smarter rule for what to keep can act like extra shelf space.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms first:

- The **working set** is the data that people actually read in a period. If it fits in the cache, most reads hit.
- **Eviction** means the cache throws an entry out to make room. The **eviction policy** decides which one.
- A **hit-ratio curve** shows the hit ratio you would get at each cache size.

Growth pushed the working set past 64 GB, so the cache now evicts entries people still read. Read the curve in **misses**, because only misses reach the database:

| Size | Hit ratio | Miss ratio | Database load vs today |
|---|---|---|---|
| 64 GB | 78% | 22% | 100 |
| 96 GB | 88% | 12% | 55 |
| 128 GB | 93% | 7% | 32 |
| 256 GB | 95% | 5% | 23 |

Now look at what each extra step buys:

- 64 to 96 GB: 10 points of misses for 32 GB, about **0.31 points per GB**.
- 96 to 128 GB: 5 points for 32 GB, about **0.16 points per GB**.
- 128 to 256 GB: 2 points for 128 GB, about **0.016 points per GB**, a tenth of the step before.

The **knee** is at about 128 GB. After it, each gigabyte buys very little.

One clue: users grew by half and 64 × 1.5 = 96 GB, yet 96 GB gives 88%, not the old 94%. The working set grew **faster** than users, so check whether entries got bigger before you buy memory.

**2. Production architectural fix**

1. **Turn points into money.** With an illustrative 100,000 reads a second, the four sizes leave 22,000, 12,000, 7,000 and 5,000 database reads a second. Choose the largest step where the extra memory costs less than the database capacity it saves. Here that is almost certainly 128 GB, not 256.
2. **Shrink entries before buying memory.** Drop fields the profile card doesn't show, and compress the rest. Halving the entry size moves you along the curve as if the cache had doubled. Learn says each key also carries about 50 to 100 bytes of overhead, so simulate in bytes, not entry counts.
3. **Check the eviction policy matches the replay.** Azure Managed Redis defaults to `volatile-lru`: evict the least recently used key **that has a TTL** (time to live). Keys without a TTL are never evicted and squat on memory. `allkeys-lru` lets any key go.
4. **Test LFU in the simulator.** **LRU** keeps what was read most recently; **LFU** keeps what is read most often. If a nightly job reads many profiles once, LRU throws out regulars to keep them. If LFU at 96 GB matches LRU at 128 GB, a policy change is cheaper. The Azure Managed Redis policy list I could confirm doesn't include LFU, so check the current docs first.
5. **Guardrail.** Re-run the replay every quarter, or when daily users grow by more than about 20% (illustrative). The curve shifts right as you grow.

**3. Key trade-offs**

- **128 GB** recovers most of the loss and is the likely sweet spot.
- **256 GB** buys two points. It's worth it only if database reads are very expensive, or you need next year's headroom.
- **Flash Optimized tier:** Learn says it moves less-frequently read data from RAM to NVMe storage, at some cost in performance, which may suit a large lukewarm tail.
- **Smaller entries** cost engineering time and some CPU for compression, but they help at every size.
- **A policy change** costs nothing to run but must be proven in replay first.

**Where this stops working:** if most remaining misses are first-ever reads (new users, rarely viewed profiles), the curve flattens and no size helps. Then make misses cheaper, for example with a read replica or a lighter query.

**Edge cases and exceptions:**

- **One day's replay misses weekly patterns.** Weekends and live events read different profiles. Replay a full week.
- **Memory metrics double-count.** With high availability on, the Used Memory metric includes replica memory, so it can read about twice the data size. Use Used Memory Percentage when you compare.

#### Follow-up question and quick answer

> **Follow-up:** The finance team asks why not buy 256 GB once and stop worrying about growth.
>
> **Quick answer:** Because the curve moves with growth. 256 GB buys two points today and slides back as users grow, while the cost is paid every hour. Buy the knee now, shrink entries, and re-run the replay each quarter so the next step is a decision, not a reaction.

> 🔗 **Go deeper:** [13. Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [10. Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Q334. Ledger working set outgrows memory overnight](#perf-m07/h-q334-ledger-working-set-outgrows-memory-overnight)

### Q341. Every deployment empties 40 in-process caches

> **Scenario.** A retail bank's account-overview API keeps a per-pod in-memory cache of product and tariff data in front of a shared database. The service deploys twice a day by rolling 40 pods, and each new pod starts with an empty cache. During every deployment the database takes three times its normal load and p99 doubles for about 15 minutes. Why does a routine deployment cause this, and how would you warm or restructure the cache?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each of 40 copies of the service keeps its own private memory of product and tariff details. Every release replaces all 40, and each new copy starts knowing nothing, so it asks the database for everything again, and customers wait twice as long for a quarter of an hour.

**The everyday analogy:** a restaurant swaps its cooks one by one at each shift change, and every new cook arrives to an empty prep station and heads for the walk-in store, so the store-room door jams. Handing each newcomer a ready prep kit avoids the rush. Where the analogy breaks: forty cooks wouldn't each fetch their own copy of the same recipe card, but forty pods each load the same tariff rows separately.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms first:

- An **in-process cache** lives in a pod's own memory. Nothing outside the pod can use it, and it vanishes when the pod stops.
- A **rolling deployment** replaces pods a few at a time, so the service stays up.
- A **cold** pod has an empty cache; a **warm** pod has a full one.

Two effects add up:

1. **Cold pods miss far more.** Illustrative numbers: a warm pod misses 5% of reads, and a new pod misses about 60% in its first few minutes.
2. **Every pod loads the same data separately.** Product and tariff data are the same for every pod, yet 40 pods fetch the same rows 40 times.

Show the load, with each pod taking the same share of traffic:

- Normal: 40 pods × 5% = **2.0** units of database load.
- During the roll, with about 6 pods cold at any moment: 34 × 5% + 6 × 60% = 1.7 + 3.6 = **5.3** units.
- 5.3 ÷ 2.0 is about **2.7 times**, close to the three times observed.

The database queues under that load, so even warm pods slow down, and p99 (the latency 99 in 100 requests beat) doubles.

**How to prove it:** plot tariff and product queries per second against the rollout timeline, and a per-pod hit ratio climbing from zero on each new pod.

**2. Production architectural fix**

1. **Today: slow the roll.** Replace fewer pods at once (`maxSurge` and `maxUnavailable` in the Kubernetes rollout settings), so fewer cold pods overlap.
2. **Warm before ready.** Load the reference data at start-up, before the pod passes its **readiness probe**, the health check that decides whether it receives traffic. In .NET, a hosted service that awaits the load before the server starts, plus a readiness check on the loaded version, does this. A pod then joins warm.
3. **Load from a snapshot, not the database.** Product and tariff data change rarely and are small. Publish a versioned snapshot file to Blob Storage whenever the data changes. Each pod reads the whole snapshot at start-up: a complete copy, no misses, and no database load at all. Change events update the copy between snapshots.
4. **Add a shared layer for anything you can't preload.** Put Azure Managed Redis behind the in-process cache, for example with .NET `HybridCache` and a Redis secondary. A new pod's local misses then hit Redis, which is already warm, not the database.
5. **Guardrail.** The pipeline watches database load during each deployment and pauses the rollout above an agreed level.

```yaml
# shape only - check the current docs
strategy:
  rollingUpdate:
    maxSurge: 2
    maxUnavailable: 0
readinessProbe:
  httpGet:
    path: /healthz/ready   # fails until the snapshot is loaded
    port: 8080
startupProbe:
  httpGet:
    path: /healthz/ready
    port: 8080
  failureThreshold: 30
  periodSeconds: 2
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Slower roll | No code change | Deployments take longer |
| Warm before ready | Pods join warm | Start-up takes seconds longer; probes must allow for it |
| Snapshot file | Zero database load at start-up | A publishing step; snapshot can lag by minutes |
| Shared Redis layer | Covers data you can't preload | One more network hop and dependency |

**Where this stops working:** if the per-pod cache holds large or per-customer data, such as account balances, it can't be preloaded. Then the shared Redis layer does the work and the in-process cache should stay small.

**Edge cases and exceptions:**

- **Scale-out is a deployment too.** When the autoscaler adds 10 pods at peak, they start cold. The same warm-before-ready step protects you, and matters more then.
- **Forty pods preloading from the database is its own stampede.** If the snapshot is built at start-up from the database, 40 pods run the same heavy query. Build it once, out of band.
- **Snapshot version skew.** During a roll, pods may hold different tariff versions. Log the version so support can tell which one a customer saw.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop the in-process cache and read everything from Redis?
>
> **Quick answer:** You could, and deployments would stop hurting the database. But each read then pays a network round trip, roughly a millisecond instead of microseconds, on data that changes a few times a day. Keep a small, preloaded local copy for the static data and use Redis for the rest.

> 🔗 **Go deeper:** [Q447. Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10) · [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod) · [Q249. Fresh ranking pods take full traffic cold](#perf-m05/h-q249-fresh-ranking-pods-take-full-traffic-cold)

### Q342. Large cached values push Redis p99 to 15 ms

> **Scenario.** A marketplace caches complete product pages in Redis as single serialised values of up to 1.5 MB. The hit ratio is 97%, yet cache-read p99 is 15 ms, against 1 ms for small keys, and the cache nodes' network is close to its ceiling at peak. Why does value size hurt latency for every client of those nodes, and how would you restructure what is cached?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the cache finds pages fine, but each page is huge. Moving them over the network clogs the line, so even tiny lookups that should take a millisecond wait behind them.

**The everyday analogy:** an office block has one lift. Most people ride one floor with a coffee, but a removal crew keeps loading sofas into it. Each sofa trip takes minutes, and everyone with a coffee waits in the lobby, though their own ride is short. Where the analogy breaks: a lift carries one load at a time, while a network link carries many at once; it just slows them all as it nears full.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms first:

- A **serialised value** is an object turned into bytes so it can be stored. Here, a whole product page.
- **Bandwidth** is how many bytes a network link can carry per second.
- **p99** is the latency that 99 in 100 reads beat.

Time on the wire grows with size. With an illustrative 10 Gbit/s link, about 1.25 GB a second:

- A 1 KB value takes about **0.001 ms** to send.
- A 1.5 MB value takes 1.5 ÷ 1,250 seconds = **1.2 ms**, before any queueing.

Now the link's total load. Illustrative: 5,000 page reads a second with an average of 600 KB gives 3 GB a second, which is about **24 Gbit/s**. That's above the illustrative link, so the cache tier needs several nodes running near their ceilings. As a link nears 100% use, waiting time grows sharply, the same queueing rule that makes any busy server slow.

Big values hurt **everyone** on those nodes in three ways:

1. **Shared link.** Small reads queue behind big transfers on the node's network.
2. **Shared connection.** Clients send many requests down one connection and read replies in order. Learn's own example: a large reply A delays a small reply B behind it, and B can time out even though Redis answered it quickly.
3. **Shared work.** Redis does each command's work in turn, so copying a 1.5 MB reply delays the small commands behind it on that shard.

Learn says Azure Managed Redis works best with smaller values and recommends keeping each value **under 512 KB** for the best performance. This cache breaks that by three times.

**How to prove it:** split client-side read latency by value size. Plot the **Cache Write** metric (bytes sent per second) per node against the SKU's tested bandwidth. Sample value sizes with `MEMORY USAGE` on a few thousand keys.

**2. Production architectural fix**

1. **Quick relief: compress.** HTML and JSON usually compress several times over (illustrative). That cuts bytes on the wire at once, for some client CPU. Also give big-value reads their own connection, so small reads don't queue behind them.
2. **Stop caching whole pages: cache the parts.** Split the page into small keys: product core, price, stock, review summary, images list. Each is a few KB. Read only the parts a caller needs, and fetch them together in one pipelined round trip.
3. **Read fields, not blobs.** Store a product as a Redis hash, or as JSON with the RedisJSON module, so a caller that needs the price reads 200 bytes, not 1.5 MB.
4. **Move full pages to the edge.** For anonymous shoppers, cache rendered pages at Azure Front Door, which is built to serve large responses from edge sites. Redis then serves small data, not documents.
5. **Guardrail.** Make the shared cache library reject or log values over a set size. .NET `HybridCache` already refuses entries above `MaximumPayloadBytes`, 1 MB by default. Alert on Cache Write per node at about 70% of the tested ceiling (illustrative).

**3. Key trade-offs**

- **Compression** is quick and cheap but costs CPU on every read and write, and does little for already-compressed data.
- **Smaller keys** mean more keys, more overhead per key (Learn says about 50 to 100 bytes each) and more round trips unless you pipeline.
- **Partial updates** become easy: a price change rewrites one small key instead of a 1.5 MB page.
- **Edge caching** needs careful cache rules so personalised content isn't shared.

**Where this stops working:** if the data is large by nature and always read whole, such as images or video segments, it belongs in Blob Storage behind a CDN, not in Redis.

**Edge cases and exceptions:**

- **Big keys hurt replication too.** Learn notes that large keys make replica sync slow and can break the replication link during a resync. Splitting values protects failover, not just latency.
- **A hot big key concentrates on one shard.** A popular 1.5 MB page always lives on the same shard, so that node saturates first. Split it, or keep a short-lived copy in-process.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't a bigger cache SKU with more bandwidth fix this faster?
>
> **Quick answer:** It raises the ceiling, and Learn says larger sizes get more bandwidth. But small reads would still queue behind 1.5 MB replies on each connection and shard, so p99 stays poor. Use it as a stopgap while you split the values.

> 🔗 **Go deeper:** [Q332. Category pages saturate node network before CPU](#perf-m07/h-q332-category-pages-saturate-node-network-before-cpu) · [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q343. Pre-warming every tier before Black Friday

> **Scenario.** A retail group scales out its web, API and database tiers the night before Black Friday, yet last year the first hour still ran at twice the normal p99 because new capacity started cold: empty CDN caches for new campaign pages, empty Redis replicas, cold database buffers and runtimes that had not warmed up. Across 25 brands, which tiers would you require teams to pre-warm, how, and how would you prove each one is warm before the sale opens?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group bought extra servers for the big sale, but every new server started with empty memory, so for the first hour customers waited twice as long. The question is how to make 25 brands arrive at opening time already warm, and how to check it.

**The everyday analogy:** a wedding caterer hires extra staff and extra chafing dishes for a 1,000-guest buffet, then lights the burners only when the doors open. The first guests get cold food while every dish heats up at once. A good caterer heats every dish an hour early and walks the line with a thermometer. Where the analogy breaks: food warms by itself once lit, but caches only warm when someone reads from them, so you have to send the "guests" yourself.

#### Architectural answer

**1. Root cause / core challenge**

Each tier has its own kind of cold:

- **CDN edge cache:** copies of pages held at sites near users. Learn says each Azure Front Door edge site keeps its own cache, so a new campaign page is missing at every site until someone there asks for it.
- **Redis replicas:** new cache capacity holds nothing until it is loaded.
- **Database buffer pool:** the part of database memory that holds recently read data pages. A cold pool reads from storage, which is far slower than memory.
- **Runtime warm-up:** a new process compiles code on first use, opens connection pools and sets up TLS (encrypted connections). Its first requests are slow.

Why a cold CDN hurts: with a 95% edge hit ratio, the origin sees 5% of requests. Cold, it sees 100%: 100 ÷ 5 = **20 times** the requests, at the worst moment. Every tier repeats the pattern, and the delays stack into the doubled p99.

The enterprise gap: scale-out is in the runbook; "prove it's warm" is not.

**2. Production architectural fix**

1. **Set a standard: warm and proven by T minus 2 hours.** Every brand meets it for four tiers. The platform team supplies the tooling, so teams don't each invent it.
2. **CDN: publish early, then request.** Publish campaign pages at their final, versioned URLs the day before, with long cache lifetimes. Front Door's caching docs describe no preload, so send synthetic requests from several regions. DNS picks each user's edge site, so you can't reach every site; warm the top pages and accept some origin load. **Proof:** the share of `TCP_HIT` in the `X-Cache` header of the access logs for the campaign routes.
3. **Redis: load data, not just nodes.** Run a warm job for the top keys, or import a snapshot, which Learn lists as a way to populate an Azure Managed Redis instance before use. **Proof:** key count and hit ratio during a synthetic replay.
4. **Database: read the hot data.** Replay last year's top read queries against each new replica. On Azure Database for PostgreSQL, `pg_prewarm` loads named tables into memory; it needs `shared_preload_libraries` set. **Proof:** buffer hit ratio and physical reads per second near normal-day values.
5. **Runtimes: warm before ready.** Each pod sends itself warm-up requests and opens its pools before its readiness check passes. **Proof:** synthetic journey p99 at T minus 1 hour within 10% of a normal day's (illustrative).
6. **Governance.** A warmth scorecard per brand feeds the peak-readiness go/no-go at T minus 2 hours. The head of platform and brand engineering leads decide. Success measure: first-hour p99 divided by normal p99, target 1.2 or less (illustrative).
7. **Phased rollout.** Rehearse with the five largest brands in a sale-shaped game day a month out, then extend to all 25.

```mermaid
flowchart LR
  subgraph warm["Warm by T minus 2 h"]
    CDN["Azure Front Door<br/>synthetic requests"]
    RED["Azure Managed Redis<br/>top keys loaded"]
    DB["Database replicas<br/>hot queries replayed"]
    APP["App pods<br/>warm before ready"]
  end
  CDN --> SC["Warmth scorecard<br/>per brand"]
  RED --> SC
  DB --> SC
  APP --> SC
  SC --> GO{"Go or no-go<br/>at T minus 2 h"}
```

**3. Key trade-offs**

- **Earlier scale-out** costs extra hours of capacity, small against a slow first hour at peak, but price it per brand.
- **Synthetic traffic** pollutes analytics and fraud models unless it is tagged and filtered.
- **Publishing pages early** risks a leak; keep prices hidden until opening.
- **Warming the wrong keys** can evict the right ones (see Q419).

**Where this stops working:** warmth covers the traffic you predicted. A product that goes viral at 00:01 is still cold; stampede protection and request coalescing handle that, not more warming.

**Edge cases and exceptions:**

- **Edge content can leave early.** Learn says Front Door makes no guarantee how long content stays cached, and rarely used items may go before their expiry. Re-warm in the last hour, not only the day before.
- **The autoscaler undoes the work.** When warm-up traffic stops, autoscalers scale in. Pin minimum replicas until the sale is under way.
- **An overnight database failover resets the buffer pool.** Re-check the scorecard at T minus 1 hour, not only at T minus 2.

#### Follow-up question and quick answer

> **Follow-up:** A small brand says pre-warming costs more than the slow hour loses. Do you exempt it?
>
> **Quick answer:** Yes, if its numbers show that, because the standard should follow value. But it still runs the scorecard, so the board sees the risk it is accepting, and it still sets minimum replicas, which cost little.

> 🔗 **Go deeper:** [Q104. Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested) · [Q230. Tiered JIT warm-up after every authorisation scale-out](#perf-m05/h-q230-tiered-jit-warm-up-after-every-authorisation-scale-out) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q344. The cache has quietly become load-bearing

> **Scenario.** A social media group finds that 30 of its services run caches with hit ratios above 95%, and their databases have been sized only for the 5% of traffic that misses. In last month's cache failover, one of those databases took 20 times its usual load and was unavailable for 40 minutes. How would you classify load-bearing caches across the group, and what capacity, recovery and testing rules should follow?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the caches work so well that the databases behind them were made small to save money. When a cache briefly failed, all its traffic hit a database built for one twentieth of it, and the service was down for 40 minutes. The group needs to find every cache like this and treat it as essential.

**The everyday analogy:** a town builds houses on a flood plain because the levee has held for years, and the drains are sized only for rain that gets past it. The day the levee is breached, the drains face twenty times their design flow. Where the analogy breaks: a levee breach is rare and slow to repair, while a cache can refill in minutes if the database survives long enough to feed it.

#### Architectural answer

**1. Root cause / core challenge**

A **load-bearing cache** is one whose backing database can't survive the traffic if the cache disappears. The cache has stopped being an optimisation and become part of the system's capacity.

The arithmetic is simple:

- With a 95% hit ratio, the database sees 5% of reads.
- With the cache cold or gone, it sees 100%: 100 ÷ 5 = **20 times** its usual load, exactly what happened.
- At 99%, the factor would be 100 ÷ 1 = **100 times**.

Call 1 ÷ (1 − hit ratio) the **cold-cache factor**. Compare it with the database's **headroom factor**: tested peak capacity ÷ usual load. If the cold-cache factor is bigger, the cache is load-bearing.

The failover itself was probably short. The outage came after: every miss went to the database, the database slowed, and slow misses kept the cache from refilling.

**2. Production architectural fix**

1. **Find and classify, in one month.** For each of the 30 services, compute the cold-cache factor from cache metrics and the headroom factor from load tests. Three classes:
   - **Optimisation:** the database can take full load. Normal rules.
   - **Load-bearing:** the database can't. Strict rules below.
   - **Primary store:** data exists only in the cache. Run it as a database.
2. **Capacity rule for load-bearing caches.** Choose one, per service: size the database for a defined degraded mode (for example, a quarter of full miss traffic, illustrative) **and** add admission control, or pay for enough database headroom to absorb a cold cache. Admission control means capping concurrent database calls, serving stale copies from an in-process cache and shedding low-value requests while the cache refills.
3. **Recovery rule.** High availability on, so primary and replica shards sit on separate nodes, which Azure Managed Redis spreads across zones by default where zones exist. Data persistence for a quick restore. Clients reconnect with backoff and jitter. Misses go through single-flight loading, one database call per key.
4. **Testing rule.** Fail over each load-bearing cache in pre-production every quarter and in production at least yearly, inside an agreed window. Measure time to recover the hit ratio and the database peak.
5. **Governance.** Record the class and both factors in the service catalogue. The architecture board owns the standard; the platform team ships a standard cache library with backoff, single-flight and load shedding built in. Success measure: no load-bearing cache without a passed failover test in the last quarter.

```kusto
// shape only - check the current docs
AzureMetrics
| where MetricName in ("cachehits", "cachemisses")
| summarize v = avg(Average) by Resource, MetricName
| evaluate pivot(MetricName, sum(v))
| extend hitRatio = cachehits / (cachehits + cachemisses)
| extend coldFactor = 1 / (1 - hitRatio)
| where coldFactor > 10
```

**3. Key trade-offs**

| Choice | Cost | Risk left |
|---|---|---|
| Database headroom for a cold cache | Paid every hour, often several times the database bill | Little |
| Degraded mode with admission control | Engineering work; some users see stale or partial pages | Users notice during recovery |
| Stronger cache resilience only | HA and persistence cost | A full cache loss still floods the database |

**Where this stops working:** at very high hit ratios, such as 99.9%, the cold-cache factor is 1,000, and no database can be sized for it. Then the cache *is* the database. Run it with persistence, replicas and failover drills, and stop calling it a cache.

**Edge cases and exceptions:**

- **Partial loss is more common than total loss.** Losing one shard of eight sends that slice of keys to the database: 20 ÷ 8, about 2.5 times the load. Test shard loss, not only full failover.
- **Connections spike too.** Every client reconnecting at once can exhaust database connections even before query load peaks. Cap pool sizes and reconnect with jitter.
- **Cross-service caches.** A cache shared by three services makes all three load-bearing at once. Classify by the cache, then list every dependant.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you'd pay for database capacity that sits idle unless the cache fails.
>
> **Quick answer:** You may not need to. Degraded mode with admission control is cheaper than idle headroom. But the choice must be made per service with the outage cost in view; last month showed 40 minutes of downtime is the price of not choosing.

> 🔗 **Go deeper:** [Q521. Cold cache after a zonal loss floods Azure SQL](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql) · [Q220. Reconnect storm after failover pins database CPU](#perf-m05/h-q220-reconnect-storm-after-failover-pins-database-cpu) · [8. Failure mode 3: cache avalanche](#sd-caching/h-8-failure-mode-3-cache-avalanche)

> **Mini-challenge:** A banking group's draft cache standard says: "a service whose cache hit ratio is above 90% may size its database for twice its normal miss traffic." Account summary serves 50,000 reads a second at a 98% hit ratio, with a database load-tested to 4,000 a second. Branch finder serves 20,000 a second at 60%, with a database tested to 24,000. Which cache is load-bearing, what happens on a cold restart, and what is wrong with the rule?

<details><summary>Answer</summary>

Compare two factors from [Q344](#perf-m07/h-q344-the-cache-has-quietly-become-load-bearing): the cold-cache factor, 1 ÷ (1 − hit ratio), and the headroom factor, tested capacity ÷ today's misses.

**Account summary:** misses = 50,000 × 0.02 = 1,000 a second. Headroom = 4,000 ÷ 1,000 = 4. Cold-cache factor = 1 ÷ 0.02 = 50. Since 50 is bigger than 4, it is **load-bearing**: a cold restart sends 50,000 reads a second at a database tested to 4,000, twelve and a half times its limit.

**Branch finder:** misses = 20,000 × 0.4 = 8,000. Headroom = 24,000 ÷ 8,000 = 3. Cold-cache factor = 1 ÷ 0.4 = 2.5. It survives a cold cache.

The rule is backwards: the higher the hit ratio, the bigger the cold-cache factor, so "twice the misses" covers a cold cache only at hit ratios of 50% or lower. Replace it with the two-factor test, and for load-bearing caches require admission control, warm-before-ready pods ([Q341](#perf-m07/h-q341-every-deployment-empties-40-in-process-caches)) and a regular failover drill.

</details>

## Throughput, concurrency and Amdahl's law (Q345–Q352)

### Q345. Recalculation threads beyond sixteen slow the job

> **Scenario.** A marketplace's nightly loyalty job recalculates points for 40 million customer rows. With 8 threads it runs at 4,000 rows a second, with 16 at 6,500, with 32 at 6,800, and with 64 it falls to 5,200. The team had planned to add more threads. Why does throughput flatten and then fall, what is likely contending, and how would you find the best thread count and raise the ceiling?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** adding workers to the nightly job helped at first, then stopped helping, then made it slower. They are getting in each other's way over something they all share.

**The everyday analogy:** a hotel kitchen washes up after a banquet at one big sink. Two porters are faster than one, and four a bit faster still. With eight, they queue for the tap and bump elbows, and with sixteen, plates get dropped and rewashed. A second sink, or stacking plates into racks, helps far more than a ninth porter. Where the analogy breaks: porters can see the queue at the sink, while threads waiting on a database lock look busy from outside.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms first:

- A **thread** is one worker inside a program that can run at the same time as others.
- **Throughput** is work done per second, here rows a second.
- **Contention** is when workers wait for the same shared thing: a lock, a connection, a disk or a log.

Divide each result by the thread count to see what each thread achieves:

| Threads | Rows a second | Per thread | Gain from doubling |
|---|---|---|---|
| 8 | 4,000 | 500 | |
| 16 | 6,500 | 406 | +63% |
| 32 | 6,800 | 213 | +5% |
| 64 | 5,200 | 81 | −24% |

Run time for 40 million rows: at 6,800 a second, 40,000,000 ÷ 6,800 = about **98 minutes**. At 64 threads, 40,000,000 ÷ 5,200 = about **128 minutes**.

Two forces are at work:

1. **Queueing for a shared resource.** Some part of each row's work happens one at a time. Once that part is busy all the time, extra threads just wait. That's the flattening.
2. **Coordination cost.** Threads that wait also cost something: lock managers track more waiters, deadlocks force retries, and the CPU switches between threads. That cost grows faster than the thread count, so throughput **falls**. The Universal Scalability Law describes exactly this shape.

Likely shared resources in a per-row update job:

- **Database locks or page latches:** threads updating neighbouring rows queue for the same data pages.
- **Log flushes:** a commit per row forces a write to the transaction log per row.
- **The connection pool:** if it holds 16 connections, threads 17 to 64 wait for one.
- **Database CPU or storage** reaching its limit.

**How to prove it:** read the database's wait statistics during each run, the time sessions spend waiting and on what. On SQL Server and Azure SQL these are views such as `sys.dm_os_wait_stats` and `sys.dm_db_wait_stats`. Also log connection-pool wait time and deadlock retries in the job.

**2. Production architectural fix**

1. **Find the knee by sweeping.** Run 8, 12, 16, 20, 24 and 32 threads on a copy of production data. Pick the count after which the next step adds less than about 5% (illustrative). Here that is roughly 16 to 24. Fix the count with a semaphore, so nobody "helps" by adding more.
2. **Batch the writes.** Update 1,000 rows per statement and commit per batch. Round trips fall from 40 million to 40,000, and log flushes fall by the same factor.
3. **Give each thread its own key range.** Partition customers into ranges, so threads touch different data pages and don't queue for the same ones.
4. **Do the arithmetic where the data is.** If the points formula can run as set-based SQL, one statement per range replaces millions of row-by-row calls.
5. **Guardrail.** Track rows a second and the top database wait in every nightly run. Alert if throughput drops 20% from its baseline.

```sql
-- shape only - check the current docs
SELECT TOP (10) wait_type, waiting_tasks_count, wait_time_ms
FROM sys.dm_db_wait_stats
ORDER BY wait_time_ms DESC;
```

**3. Key trade-offs**

- **Bigger batches** hold locks longer and can block daytime traffic if the job overruns into the morning.
- **Range partitioning** needs balanced ranges; a skewed range leaves one thread working long after the rest.
- **Set-based SQL** moves CPU load onto the database, which may be the scarcer resource.

**Where this stops working:** if the database itself is at its CPU or storage limit, no thread count or batch size helps. Then scale the database for the job window, or compute points off the database and bulk-load the results.

**Edge cases and exceptions:**

- **Lock escalation.** On SQL Server, a statement that takes thousands of row locks can be escalated to a table lock (check the current docs for the threshold). Then one batch blocks every other thread. Keep batches below that size.
- **Skewed customers.** A few customers with huge order histories take far longer per row. Spread them across ranges, or process them separately.
- **An idle test copy flatters the sweep.** Sweep in the real job window, or add background load.

#### Follow-up question and quick answer

> **Follow-up:** Why did 64 threads make the job slower rather than just no faster?
>
> **Quick answer:** Because waiting isn't free. More waiters mean longer lock queues, more deadlock retries and more switching between threads, so each row costs more work in total. Past the knee, you add coordination cost without adding capacity.

> 🔗 **Go deeper:** [Q158. Lock waits exhaust authorisation connection pools](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools) · [Q275. Six hundred jobs and a vanishing batch window](#perf-m06/h-q275-six-hundred-jobs-and-a-vanishing-batch-window)

### Q346. Rewriting the rules engine buys 13 percent

> **Scenario.** A payments API's p50 latency is 120 ms. Profiling shows the rules engine takes 18 ms of that, database calls 70 ms, and serialisation and network the rest. A team proposes rewriting the rules engine in a faster language for an eightfold speed-up. Using Amdahl's law, what is the best overall gain, what would you target instead, and when would the rewrite still be worth doing?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a team wants to make one part of the payment system eight times faster, but that part is a small slice of the total time, so customers would barely notice. Most of the wait is in database calls.

**The everyday analogy:** your commute is an 18-minute walk to the station, a 70-minute train ride and a 32-minute bus. Buying an electric scooter that makes the walk eight times faster saves about 16 minutes of a two-hour trip. Finding a faster train saves far more. Where the analogy breaks: a commute's legs happen once each, but an API can run some database calls side by side, which shortens the "train" without a faster train.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms first:

- **p50** is the median: half of requests are faster, half slower.
- **Amdahl's law:** speeding up one part of a job only shrinks the time that part takes. The rest stays the same, so the overall gain is limited by the share you improve.

Work it through:

- The rules engine's share: 18 ÷ 120 = **15%**.
- After an eightfold speed-up, it takes 18 ÷ 8 = **2.25 ms**.
- New total: 120 − 18 + 2.25 = **104.25 ms**.
- Saving: 15.75 ms, which is 15.75 ÷ 120 = **13%**.

Even an **infinitely** fast rules engine only saves the full 18 ms: 102 ms, a 15% gain. That's the ceiling, before a single line is rewritten.

Now the other parts:

- Database calls: 70 ÷ 120 = **58%**.
- Serialisation and network: 120 − 18 − 70 = **32 ms**, which is 27%. That's bigger than the rules engine too.

Halving database time alone saves 35 ms, 29%: more than twice the rewrite's gain.

One caution: this breakdown is for p50. The slowest requests may split differently. Profile **p99** traces separately before you decide where tail effort goes.

**How to prove it:** a distributed trace of the critical path, with a span per database call, shows how many calls there are, how long each takes and whether they run one after another.

**2. Production architectural fix**

1. **Look at the shape of the 70 ms.** Seven sequential calls of 10 ms (illustrative) is a different problem from one slow query.
2. **Run independent calls in parallel.** If the seven calls fall into three dependency stages, parallel calls within each stage cut 70 ms to about 30 ms. Saving: 40 ms, or 33%.
3. **Remove calls.** Cache static reference data, such as merchant category codes, in memory. Combine related reads into one query.
4. **Fix the slowest query.** Check its plan for a missing index or a scan.
5. **Then the 32 ms.** Measure payload sizes and serialisation time, and check that connections are reused rather than opened per call.
6. **Guardrail.** Record a per-component latency budget for the endpoint and check it in a CI load test. A proposal then states which budget line it moves, and by how much, before work starts.

**3. Key trade-offs**

| Option | p50 saving | Cost and risk |
|---|---|---|
| Rewrite the rules engine | About 16 ms, 13% | Months of work; new bugs in money logic |
| Parallelise database calls | About 40 ms, 33% (illustrative) | More concurrent database load per request |
| Cut and cache lookups | Depends on call count | Staleness rules for cached data |

**When the rewrite is still worth it:**

- **CPU cost.** If the rules engine burns most of the API's CPU on every transaction, eight times less CPU means fewer cores. That's a cost case, not a latency one.
- **The tail.** If its garbage-collection pauses dominate p99, a rewrite may fix the tail even though p50 barely moves.
- **After the database work.** Once database time falls to 30 ms, the total is about 80 ms and the rules engine is 18 ÷ 80 = 22% of it. Its share grows as other parts shrink.

**Where this stops working:** Amdahl's law assumes the parts are independent and add up. If the rules engine holds a lock or a connection while it runs, making it faster also shortens other requests' waits, and the gain under load can be bigger than the arithmetic shows.

**Edge cases and exceptions:**

- **Parallel calls raise peak database load.** Each request now runs several queries at once. Check the connection pool size and the database's concurrency limit before you ship.
- **The profiler may have sampled a quiet hour.** Breakdowns change under load as queueing grows. Profile at peak traffic.
- **Rules may grow.** If the business plans to triple the rule count, today's 18 ms becomes 54 ms. Base the decision on next year's rule set.

#### Follow-up question and quick answer

> **Follow-up:** The team says the rewrite also cuts p99 from 400 ms to 300 ms in their test. Does that change your answer?
>
> **Quick answer:** It might, because Amdahl applies per percentile. Ask for the p99 trace breakdown: if the rules engine really is a quarter of the tail, the rewrite is a strong tail fix. I'd still do the database work first because it helps every percentile.

> 🔗 **Go deeper:** [Q329. Optimising a call that is off the critical path](#perf-m07/h-q329-optimising-a-call-that-is-off-the-critical-path) · [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know)

### Q347. Single-threaded presence service at 25 percent CPU

> **Scenario.** A chat app's presence service runs one Node.js process in each 4-vCPU pod. At about 6,000 requests a second per pod, latency climbs sharply, yet pod CPU reads only 25% and the autoscaler, which targets 60%, never adds pods. What is the real capacity of each pod, why is the CPU metric misleading here, and how would you fix both the service and the scaling signal?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the "who's online" service is slowing down, but the dashboard says each server is three-quarters idle, so no servers are added. In fact each server can use only one of its four processors, and that one is flat out.

**The everyday analogy:** a toll plaza has four booths but only one is staffed. Cars queue for a mile, yet the plaza manager's screen says "booths 25% busy", because it averages the one busy booth with three empty ones. The rule "open a new plaza when booths are 60% busy" can never fire. Where the analogy breaks: you can't staff the other booths of a Node.js process; you get more booths by running more processes.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms first:

- **Node.js** runs your JavaScript on a **single main thread**, the **event loop**. A few helper threads handle things like file access and garbage collection, but request handling uses one core.
- A **vCPU** is one virtual processor core.
- The **autoscaler** (the Kubernetes Horizontal Pod Autoscaler, HPA) adds pods when average CPU use passes a target. Kubernetes measures that CPU as a percentage of the pod's CPU **request**, here 4 vCPU.

Work it through:

- One thread can use at most 1 of 4 vCPUs: 1 ÷ 4 = **25%**. The pod reads 25% when its event loop is completely full.
- The target is 60% of 4 vCPU, which is 2.4 vCPU. The process can never use more than about 1, so **the autoscaler can never fire**.
- At 6,000 requests a second on one core, each request costs about 1,000 ms ÷ 6,000 = **0.17 ms** of CPU.

So **each pod's real capacity is about 6,000 requests a second at saturation**. A safe working figure is lower, perhaps 4,000 a second (illustrative), because waiting time grows sharply as a single worker nears 100% busy. Meanwhile, three of the four vCPUs you pay for sit idle.

**How to prove it:**

- Per-thread CPU inside the pod (for example `top -H`) shows one thread pinned at 100%.
- Node's `performance.eventLoopUtilization()` reports the share of time the event loop is busy. It reaches nearly 1 as latency climbs.
- A load test on one pod, stepping up the request rate, shows p99 bending upwards just below 6,000 a second.

**2. Production architectural fix**

1. **Right-size the pods.** Request 1 vCPU per pod and run about four times as many pods. Now 60% CPU means 60% of the one core the process can use, so the autoscaler's signal is honest. This is the simplest fix and needs no code change.
2. **Or run several processes per pod.** Node's `cluster` module forks worker processes that share a server port. This keeps fewer, larger pods, but each worker has its own memory, so presence state must live outside the process, for example in Redis.
3. **Scale on the thing that saturates.** CPU works once pods are 1 vCPU, but a direct signal is better: requests a second per pod, or event-loop utilisation, exposed as a custom metric. KEDA, available as an AKS add-on, can scale on such metrics. Set the target from the load test, such as 4,000 requests a second per pod (illustrative).
4. **Guardrail.** Add a platform rule: a single-threaded runtime gets a CPU request of 1 vCPU per process. Check it in deployment policy.

```yaml
# shape only - check the current docs
resources:
  requests: { cpu: "1", memory: "512Mi" }
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
spec:
  minReplicas: 12
  maxReplicas: 120
  metrics:
  - type: Resource
    resource:
      name: cpu
      target: { type: Utilization, averageUtilization: 60 }
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| 1-vCPU pods | Honest CPU signal, no code change | More pods, more connections to Redis and more scheduling |
| `cluster` workers per pod | Fewer pods | Shared state must move out of process |
| Custom-metric scaling | Scales on the real limit | Metric pipeline to run; target needs re-testing when code changes |

**Where this stops working:** if one slow operation blocks the event loop, such as parsing a huge payload, more pods only spread the pain. Move that work to `worker_threads` or another service.

**Edge cases and exceptions:**

- **A tight CPU limit throttles helper threads.** With a limit of exactly 1 vCPU, garbage-collection threads compete with the event loop and get throttled, causing tail spikes. Set the request to 1 and the limit a little higher, or leave it unset.
- **Long-lived connections don't rebalance.** Presence often uses WebSockets. New pods get only new connections, while old pods stay hot. Scale on connection count too, and shed some connections gently when pods are added.
- **Helper threads hide saturation.** Background garbage collection can push CPU to 28% or 30%, so a fixed "25% means full" alert may miss. Alert on event-loop utilisation instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep 4-vCPU pods and just lower the HPA target to 20%?
>
> **Quick answer:** It would fire, but you'd still pay for three idle cores per pod, and the trigger would sit on a cliff edge where 25% means fully saturated. Right-sizing makes the metric mean what it says and cuts the bill.

> 🔗 **Go deeper:** [Q193. CPU limit throttling at 35 percent use](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use) · [Q219. Blocking JDBC call stalls a reactive event loop](#perf-m05/h-q219-blocking-jdbc-call-stalls-a-reactive-event-loop) · [App Service, Container Apps and VMs: requests per instance](#sd-numbers/h-app-service-container-apps-and-vms-requests-per-instance)

### Q348. Direct-debit run bound by its slowest stage

> **Scenario.** A bank processes a nightly direct-debit file of 30 million instructions through four stages: parsing at 50,000 a second, validation at 40,000, account checks at 9,000 and posting at 12,000. The run takes nearly an hour, and the team has just doubled the parsing servers. Why did the run time not change, how long should the run take after the right fix, and where would you add parallelism next?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every night the bank collects 30 million direct debits, and each passes through four steps in turn. One step, checking the accounts, is far slower than the others, so it sets the pace for the whole run. The team made the fastest step even faster, which changed nothing.

**The everyday analogy:** a laundry washes, dries, irons and folds. The washers handle 50 loads an hour, but the one dryer manages only 9. Buying more washers just grows the pile of wet clothes in front of the dryer. Where the analogy breaks: a laundry can't run one load through several dryers at once, but a well-partitioned account check can run on many workers in parallel.

#### Architectural answer

**1. Root cause / core challenge**

Plain terms first:

- A **pipeline** passes each item through stages in order, with all stages working at once on different items.
- The **bottleneck** is the slowest stage. A pipeline can never run faster than its bottleneck, however fast the others are.

Work it through:

- Account checks: 30,000,000 ÷ 9,000 = 3,333 seconds = about **56 minutes**. That's the "nearly an hour".
- Parsing alone would take 30,000,000 ÷ 50,000 = 600 seconds, 10 minutes. Doubling it makes parsing 5 minutes, but parsing was never the limit, so the run doesn't change. The faster parser just builds a longer queue in front of account checks.

Now fix in order:

- **Fix account checks only**, to 18,000 a second or more: posting at 12,000 becomes the bottleneck. 30,000,000 ÷ 12,000 = 2,500 seconds, about **42 minutes**.
- **Fix account checks and posting**, both to 40,000 a second or more: validation sets the pace. 30,000,000 ÷ 40,000 = 750 seconds, about **12.5 minutes**, plus a minute or two to fill and drain the pipeline.

So the right fix takes the run from 56 minutes to about **13 minutes**, and it needs two stages raised, not one.

```mermaid
flowchart LR
  F["Direct-debit file<br/>30 million instructions"] --> P["Parse<br/>50,000 a second"]
  P --> V["Validate<br/>40,000 a second"]
  V --> A["Account checks<br/>9,000 a second, the limit"]
  A --> PO["Post<br/>12,000 a second"]
  PO --> L["Ledger"]
```

**How to prove it:** measure each stage's throughput and the queue in front of it. The stage with the growing queue in front and idle stages behind is the bottleneck.

**2. Production architectural fix**

1. **Parallelise account checks about five times.** 5 × 9,000 = 45,000 a second. Partition instructions by account number across workers. Find out why each check is slow first: if it calls core banking per instruction, **batch** lookups, such as 500 accounts per call (illustrative), and cache mandate data that doesn't change during the run.
2. **Check what the downstream can take.** By Little's law (items in flight = rate × time each takes), 45,000 a second at 5 ms each (illustrative) means 225 calls in flight. Confirm that core banking allows that concurrency before you rely on it.
3. **Parallelise posting about four times.** 4 × 12,000 = 48,000 a second, again partitioned by account. Watch **hot accounts**: a large biller's collection account receives millions of credits. Sum those credits per creditor and post one entry per batch instead of one per instruction.
4. **Put bounded queues between stages.** A fast parser should slow down when account checks fall behind, rather than filling memory.
5. **Guardrail.** Publish each stage's throughput in every run, and alert when any stage's queue grows for more than a few minutes. Plan capacity changes against the bottleneck, not the stage that's easiest to scale.

**3. Key trade-offs**

| Change | Run time | Cost and risk |
|---|---|---|
| Doubled parsing (done) | 56 min, unchanged | Wasted spend |
| Account checks only | About 42 min | Downstream load rises five times |
| Account checks and posting | About 13 min | Partitioning, hot-account handling, more downstream load |

**Where this stops working:** if core banking caps the account-check rate, no amount of workers helps. Then move the check: pre-validate mandates during the day, or take a nightly snapshot of account status so the run reads a local copy.

**Edge cases and exceptions:**

- **Per-account order matters.** A debit and its reversal for the same account must post in order. Partition by account number so one account always goes through one worker.
- **Skewed partitions.** A few large billers make some partitions far bigger than others. Split by debtor account, not by creditor, so the work spreads evenly.
- **Retries multiply load.** If core banking times out under the higher rate, retries add more calls. Cap retries and back off, or the fix creates its own overload.

#### Follow-up question and quick answer

> **Follow-up:** After the fix, validation is the limit at 12.5 minutes. Is it worth scaling it too?
>
> **Quick answer:** Only if the business needs the run under 12 minutes. Validation is usually stateless and cheap to scale, so doubling it moves the limit to parsing at 10 minutes. Beyond that, each step saves less, which is Amdahl's law again.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Q20. Payroll funding account locks up salary day](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day)

### Q349. Raising the concurrency limit only adds waiting

> **Scenario.** A retailer's checkout service is saturated at about 2,000 orders a second with a concurrency limit of 200, and its p99 is 400 ms. To prepare for a sale, the team raised the limit to 800. Throughput stayed at 2,000 a second and p99 rose to 1.6 s. Using Little's law, explain what happened, and what you would change instead to get more throughput.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the checkout could only finish about 2,000 orders a second, so the team let four times as many in at once. The extra orders just stood in line inside the service: shoppers waited four times longer for no extra sales.

**The everyday analogy:** an emergency department with six doctors adds sixty more waiting-room chairs for a busy night. The doctors still see the same number of patients an hour; the new chairs only change how long each patient sits. Where the analogy breaks: patients can see the queue, but requests waiting inside a service are invisible unless you measure them, and some give up and retry, adding more patients.

#### Architectural answer

**1. Root cause / core challenge**

Three terms. **Throughput** is how many orders finish each second. A **concurrency limit** is the most orders the service works on at once (its "in flight" count). **p99** is the time 99 in 100 orders beat.

**Little's law** links them: average number in flight = throughput × average time inside (L = λ × W). Solve for time, W = L ÷ λ:

| | In flight (L) | Throughput (λ) | Average time (W) |
|---|---|---|---|
| Before | 200 | 2,000/s | 200 ÷ 2,000 = 0.1 s |
| After | 800 | 2,000/s | 800 ÷ 2,000 = 0.4 s |

Average time rose four times, and so did p99. The service was **saturated**: its **bottleneck**, the narrowest point that sets everyone's pace, was busy all the time. The limit only controlled how many orders queue in front of it. The 600 extra orders each wait 600 ÷ 2,000 = 0.3 s, exactly the extra 300 ms.

A common shape (illustrative): 100 database connections, each holding an order transaction for 50 ms. One connection does 1 ÷ 0.05 = 20 orders a second; 100 do 2,000. A bigger front-door limit can't create a 101st connection.

**How to prove it:** chart in-flight requests (`http.server.active_requests` in ASP.NET Core) against completed orders a second: one jumped to about 800, the other stayed flat. In traces, the extra 300 ms sits in waiting spans (pool or lock waits), not working spans.

**2. Production architectural fix**

1. **Lower the limit to the knee.** The **knee** is where more work in flight stops adding throughput and only adds waiting. If an order takes 60 ms with nothing queued (illustrative), keeping the bottleneck busy needs about 2,000 × 0.06 = 120 in flight. A total of about 150 to 160 keeps throughput at 2,000 and cuts p99.
2. **Turn away excess at the door, fast.** A small queue with a short timeout, then a `429` ("busy, try again") or a sale waiting room. A quick "not yet" beats a 1.6 s wait and a retry.

```csharp
// shape only - check the current docs
builder.Services.AddRateLimiter(o => o
    .AddConcurrencyLimiter("checkout", c =>
    {
        c.PermitLimit = 40;   // per pod: 4 pods x 40 = 160
        c.QueueLimit = 10;    // small, bounded line
        c.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
    }));
```

3. **Widen the bottleneck: the only route to more throughput.** In the pool example, move non-essential writes (emails, loyalty points) out of the transaction via an outbox. Halving 50 ms to 25 ms doubles capacity to 100 ÷ 0.025 = 4,000 a second. Add connections only if the database itself has headroom.
4. **Guardrail.** Alert on waiting time (pool wait, `aspnetcore.rate_limiting.request.time_in_queue`), and require a Little's law sum with any limit change.

```mermaid
flowchart LR
  S["Shoppers offer more than 2,000 orders/s"] --> A["Front-door limit<br/>800 in flight"]
  A --> W["About 600 orders waiting<br/>0.3 s each"]
  W --> B["Bottleneck: 100 connections<br/>50 ms each, 2,000 orders/s"]
  B --> D["Completed: 2,000 orders/s"]
  A -.->|"better: limit near the knee"| R["Fast 429 or sale waiting room"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Limit near the knee | Lower p99, same throughput | Some shoppers see "busy" at peak |
| Shorter transactions | Real extra capacity | Code change; side effects become eventual |
| More connections | Quick | Helps only if the database has spare capacity |

**Where this stops working:** Little's law describes steady-state averages. In a flash sale's first minutes the queue is still filling, and if the bottleneck scales itself (an elastic downstream), a higher limit can briefly help while it grows.

**Edge cases and exceptions:**

- **Per-pod limits multiply.** ASP.NET Core's limiter counts per instance, so autoscaling from 4 to 8 pods quietly doubles the total. Derive the per-pod limit from pod count, or enforce it at a shared gateway.
- **Retries hide in the throughput.** Clients that time out and retry turn some of the 2,000 a second into duplicates. Count unique orders and make order creation idempotent.

#### Follow-up question and quick answer

> **Follow-up:** Could the service find the right limit by itself?
>
> **Quick answer:** Yes: an adaptive limiter raises the limit while latency stays near its recent floor and cuts it when latency climbs: Little's law, applied continuously. Give it a hard maximum.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q78. Adaptive concurrency limits for 300 services](#perf-m02/h-q78-adaptive-concurrency-limits-for-300-services) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)

### Q350. Parallel segment search cuts p50 but costs throughput

> **Scenario.** A social network's search service splits each query across 8 threads to search index segments in parallel, cutting p50 from 80 ms to 20 ms. At the evening peak, though, the coordination overhead means each query uses more CPU in total, the service handles half as many queries per core, and p99 is worse than before the change. How do you trade per-request parallelism against throughput, and should the degree of parallelism change under load?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each search is now split among eight workers, so it finishes faster when servers are quiet. But splitting and recombining costs extra effort, so at the evening peak the servers run out of capacity and searches queue. Quiet hours got faster; the peak got slower.

**The everyday analogy:** a wedding caterer can plate a dish with one cook in eight minutes, or with eight cooks in two, but the eight spend time passing bowls and checking each other. When the whole hall orders at once, every cook is busy and the handovers just waste hands. Where the analogy breaks: cooks stop splitting by themselves when they see the rush; software keeps splitting unless you tell it to watch the load.

#### Architectural answer

**1. Root cause / core challenge**

Terms. **p50** (the median) is the time half of all searches beat. An index is stored in pieces called **segments**; searching them in parallel gives each thread a group of segments (a **slice**) and then merges the results. The **degree of parallelism** is the number of threads per search. **Utilisation** is the share of time the CPUs are busy.

Parallelism spends spare cores to buy latency and adds coordination work. With the scenario's numbers (assuming searches are mostly CPU work):

- **Before:** one thread for 80 ms is about 80 ms of CPU. One core handles 1,000 ÷ 80 = 12.5 searches a second.
- **After:** half as many per core is 6.25 a second, so about 160 ms of CPU each. That matches 8 threads × 20 ms = 160.
- **Speed-up:** 80 ÷ 20 = 4 times on 8 threads, not 8. **Amdahl's law** explains the gap: the part that can't be split (planning, merging the top results) caps the speed-up.

At the evening peak, on a 16-core node (illustrative) receiving 150 searches a second (illustrative):

| | Capacity per node | Utilisation at 150/s |
|---|---|---|
| Before | 16 × 12.5 = 200/s | 150 ÷ 200 = 75% |
| After | 16 × 6.25 = 100/s | 150 ÷ 100 = 150% |

At 75%, searches wait a little; a simple queueing model puts average waiting at about ρ ÷ (1 − ρ) service times, where ρ is utilisation: 3 at 75%, 9 at 90%. At 150%, work arrives faster than it can ever finish, so the queue grows until timeouts stop it: the worse p99.

**How to prove it:** load-test at the peak rate with 1, 2, 4 and 8 threads, recording throughput at the p99 target for each.

**2. Production architectural fix**

1. **Make parallelism depend on load.** Many slices when cores are idle, fewer as the node fills: for example 8 slices below 40% CPU, 4 up to 60%, 2 up to 75% and 1 above (illustrative). Drive it from the search pool's queue length as well as CPU, because the queue reacts faster.
2. **Bound the total.** Run slices on one shared pool sized near the core count.
3. **Parallelise only searches that gain.** Aggregations and large ranges benefit; a 5 ms search gains little and still pays the coordination cost.
4. **Cut coordination cost.** Fewer, larger segments mean fewer slices to merge.
5. **On OpenSearch,** this is built in. Concurrent segment search is set by `search.concurrent_segment_search.mode` (`auto`, `all` or `none`; on in `auto` by default since 3.0), and `search.concurrent.max_slice_count` defaults to `max(1, min(cores ÷ 2, 4))`. The docs warn it uses more CPU and heap, suggest starting at 2 slices, scaling first if CPU is already above 50%, and using fewer slices when many clients search at once.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fixed 8 slices | Lowest p50 off-peak | Half the peak capacity; worse peak p99 |
| Load-aware slices | Fast off-peak, efficient at peak | Latency varies by hour; more to test |
| Add nodes to keep 8 slices | Fast at every hour | Roughly double the peak compute |

**Where this stops working:** if searches mostly wait on disk or network rather than CPU, extra threads overlap the waiting at little CPU cost, so fixed parallelism can stay. And if the business values the fast median above peak cost, buying nodes is a fair choice; just make it on purpose.

**Edge cases and exceptions:**

- **One giant search grabs every slice.** A heavy aggregation can block many small searches behind it. Cap slices per search and give heavy searches their own pool.
- **CPU autoscaling chases its own tail.** Parallelism inflates CPU per search, so a CPU-based autoscaler adds nodes for work you created. Scale on searches a second and queue length too.

#### Follow-up question and quick answer

> **Follow-up:** Product says the 20 ms median measurably lifted engagement. How do you keep it?
>
> **Quick answer:** Keep high parallelism where it pays: typeahead and first-page searches, off-peak. Drop it for paging and background searches, and for everyone when the queue grows. Then price the gap: the extra nodes for 8 slices at peak against the engagement gain.

> 🔗 **Go deeper:** [Q345. Recalculation threads beyond sixteen slow the job](#perf-m07/h-q345-recalculation-threads-beyond-sixteen-slow-the-job) · [Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn)

### Q351. Mortgage decision time mostly spent outside the bank

> **Scenario.** A bank's online mortgage decision takes 40 s end to end. Tracing shows 26 s waiting on an external credit bureau and a property-valuation service, and 14 s across 12 internal services. A modernisation programme has budgeted to rewrite the 12 services to make decisions faster. Using Amdahl's law, what is the most the rewrite can deliver, and where would you direct the investment instead?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** an applicant waits 40 seconds for a mortgage answer. Two-thirds of that wait is the bank waiting on two outside companies, yet the money is going into rewriting the bank's own part, which even a perfect rewrite can't fix.

**The everyday analogy:** a family renovating a kitchen waits weeks for the council's approval and the cabinet maker's delivery, then spends three days on building work. Faster builders save at most three days; applying earlier, or ordering cabinets while waiting, saves far more. Where the analogy breaks: the bank can't "apply earlier" to a credit bureau without the applicant's consent, so some shortcuts need compliance sign-off.

#### Architectural answer

**1. Root cause / core challenge**

Terms. **Tracing** records how long each step of one request takes; each step is a **span**. The **critical path** is the chain of steps that sets the total: speed up anything off it and the total doesn't move. **Amdahl's law** says the overall speed-up is limited by the part you don't improve.

With the scenario's numbers:

- The rewrite can touch 14 ÷ 40 = 35% of the time; it can't touch the other 65%.
- **Best case,** internal time falls to zero: 40 → 26 s, which is 40 ÷ 26 = **1.54 times faster**. No rewrite reaches zero.
- **Realistic case,** internal time halves: 14 → 7 s, so 40 → 33 s, **17.5% faster** for a multi-year programme.

Two checks before spending anything:

1. **Are the two external calls in sequence?** Say (illustrative) the bureau takes 8 s and the valuation 18 s, one after the other. Running them **at the same time** makes the wait max(8, 18) = 18 s. That saves 8 s, about what halving all 12 services saves, for a few weeks of work.
2. **Are all 14 internal seconds on the critical path?** Services that run in parallel, or after the answer is shown, save nothing when rewritten. The trace tells you; read it before the business case.

**2. Production architectural fix**

Direct the money at the critical path, in this order:

1. **Overlap the external calls (weeks).** Call the bureau and valuation service in parallel as soon as both have their inputs.
2. **Start them earlier (a quarter).** Start the valuation the moment the address is confirmed, so it runs while the applicant types in income and outgoings. Where the product allows, an automated valuation model gives an instant figure for lower-risk loans. An earlier credit search needs the applicant's consent and the right search type, so compliance approves the wording and timing; check the bureau agreement too.
3. **Manage vendors as performance dependencies.** Measure each from the bank's side (rate, errors, p50 to p99), and put percentile latency targets into contracts.
4. **Only then fix internal services, and only those on the critical path:** run independent checks in parallel, cache product rules and rate tables, remove serial hand-offs.
5. **Change the experience.** Show a "decision in principle" after credit and affordability checks, and finish the valuation in the background with a notification.

**The enterprise levers:**

- **Funding rule.** Any performance investment above a set size must come with a critical-path trace and an Amdahl ceiling ("this can save at most N seconds"). The programme board ranks options by **seconds of p90 decision time removed per unit of cost**.
- **Who decides.** The mortgage product owner and the head of architecture re-baseline the programme; procurement owns vendor latency terms; compliance approves early searches.
- **Success measures.** End-to-end p50 and p90 decision time, application completion rate, and each vendor's caller-side p99 against contract.

**3. Key trade-offs**

| Option | Seconds saved (example) | Cost and risk |
|---|---|---|
| Rewrite all 12 services | At most 14, realistically about 7 | Largest spend; multi-year delivery risk |
| Parallel external calls | About 8 | Small; vendors must take the concurrent load |
| Valuation at address entry | Up to the whole valuation | Paid calls for applicants who drop out |

**Where this stops working:** once the external waits are overlapped and hidden, the 14 internal seconds become the biggest share, and Amdahl's law now favours internal work. And if the 12 services must be rewritten anyway (end of support, running cost), fund it on those grounds, not as a speed project.

**Edge cases and exceptions:**

- **Pre-fetching for applicants who leave.** If 30% abandon after entering the address (illustrative), 30% of valuations are wasted fees. Trigger on a stronger signal, such as confirming the loan amount.
- **A vendor's tail.** A bureau with a 2 s median and a 20 s p99 makes 1 applicant in 100 wait 20 s. Set a timeout with a fallback (refer to an underwriter) rather than letting the decision hang.

#### Follow-up question and quick answer

> **Follow-up:** The sponsor says the rewrite also cuts running costs, so why not do both?
>
> **Quick answer:** Do both if the cost case stands alone, but in order: overlap and pre-start the vendor calls first, because that is cheap and fast. Then re-measure, and scope the rewrite to the services on the new critical path.

> 🔗 **Go deeper:** [Q324. Credit bureau concurrency cap sets lending throughput](#perf-m07/h-q324-credit-bureau-concurrency-cap-sets-lending-throughput) · [Q348. Direct-debit run bound by its slowest stage](#perf-m07/h-q348-direct-debit-run-bound-by-its-slowest-stage) · [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos)

### Q352. Vendor throughput claims measured at saturation

> **Scenario.** A social media group is choosing one message broker for 30 teams. Vendor A's benchmark shows 2 million messages a second and vendor B's 1.2 million, both measured at full saturation with tiny messages. The group's own test, with 2 KB messages and a 50 ms p99 limit, gets 700,000 from A and 900,000 from B. How should the group's benchmarking standard define usable throughput, and what else must it fix to make results comparable?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the vendors measured how fast their brokers go flat out with tiny messages and no time limit. The group needs to know how fast they go with real messages while still delivering on time. On that question the ranking flips, so the standard's definition decides what 30 teams will live with.

**The everyday analogy:** a car maker quotes fuel economy from a smooth test track at steady speed with nobody aboard. A loaded family car on hilly roads gets a different figure, and a rival that looked worse on the track may do better on those roads. Where the analogy breaks: you can't test every car on your own roads, but you can, and should, run every broker on your own workload.

#### Architectural answer

**1. Root cause / core challenge**

Terms. **Saturation** is the point where the broker is as busy as it can be; extra load only queues. **Throughput** is messages handled a second. A **p99 limit** of 50 ms means 99 in 100 messages must arrive within 50 ms of being sent.

A saturation benchmark measures the maximum rate with **no** latency promise. Queues are full and latency is at its worst, so the number is real but nobody can run there.

Message size changes what is measured. Assume the vendors' "tiny" messages were 100 bytes (illustrative):

| Test | Messages a second | Bytes a second |
|---|---|---|
| Vendor A, tiny | 2,000,000 | 2,000,000 × 100 = 200 MB/s |
| Group, A, 2 KB | 700,000 | 700,000 × 2,048 = about 1.43 GB/s |
| Group, B, 2 KB | 900,000 | 900,000 × 2,048 = about 1.84 GB/s |

The vendor test measured **per-message overhead**; the group's test moves about seven times more data and measures **bandwidth** (disk and network). With three stored copies of every message, B's cluster writes about 3 × 1.84 = 5.5 GB/s. Note also that A loses 65% of its headline and B only 25%: A's latency climbs early as load rises.

**2. Production architectural fix**

**Define usable throughput:** "the highest **steady** send rate, held for at least 30 minutes after warm-up, at which **end-to-end p99** (producer send to consumer receive) stays at or below 50 ms, with **no growing backlog**, **no lost messages** and the group's durability settings." Report it per workload profile, not as one number.

**Fix what makes results incomparable:**

1. **Message size mix:** the group's real distribution, for example 70% under 1 KB, 25% around 2 KB and 5% at 20 KB (illustrative).
2. **Durability:** same number of copies, same "acknowledge when stored on N brokers" rule, same disk-flush policy. Lowering durability is the easiest way to win a benchmark.
3. **Batching and compression:** fixed client settings, because they trade latency for throughput.
4. **Shape:** same topics, partitions (parallel lanes in a topic), producers and consumer groups.
5. **Hardware and cost:** same VM size, count and zones, and report throughput at SLO **per unit cost**.
6. **Load generator:** **open-loop**, sending at a fixed rate whatever happens. A closed-loop tester waits for replies, so it slows down when the broker stalls and records fewer slow samples; this error, **coordinated omission**, flatters p99.
7. **Percentiles** from full histograms across all clients; never average per-client p99s.
8. **Bad days:** one run with a broker stopped at minute 20, one with consumers catching up after a pause.
9. **At least three runs** per configuration, with the spread reported.

Use a shared, open harness: the OpenMessaging Benchmark Framework supports Kafka, Pulsar, RabbitMQ, RocketMQ, NATS Streaming, Redis and Pravega, takes message size, rate and partitions per workload, and reports p50 to p99.99.

**The enterprise levers:** the platform architecture board owns the standard; the messaging platform team runs tests in the group's own subscription, and vendors may review their settings in writing first. The score is usable throughput per unit cost, headroom over the 30 teams' forecast peak and recovery behaviour, then features.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Throughput at SLO | Matches how teams will run | Lower numbers; longer tests |
| Several workload profiles | Fair to small and large payloads | More runs to analyse |
| Failure-mode runs | Shows bad-day behaviour | Extra engineering time |

**Where this stops working:** if both brokers clear the group's forecast peak with ample headroom, the performance standard stops deciding anything; choose on ordering guarantees, operations, skills and cost.

**Edge cases and exceptions:**

- **Tiny messages still matter to someone.** Teams sending 100-byte events (likes, views) at huge rates are limited by per-message overhead, so keep a small-message profile.
- **Managed tiers cap throughput.** A managed service's limit may come from its pricing tier, not its engine. Test the exact tier and quotas you would buy.

#### Follow-up question and quick answer

> **Follow-up:** Vendor A says the group's test was misconfigured and offers tuned settings. What do you do?
>
> **Quick answer:** Accept settings that are valid and documented for production, then rerun both vendors with their best production-safe settings under the same rules. Reject anything that lowers durability or changes the workload, and publish both runs.

> 🔗 **Go deeper:** [Q305. Twelve percent benchmark noise hides pricing regressions](#perf-m06/h-q305-twelve-percent-benchmark-noise-hides-pricing-regressions) · [Numbers every engineer should know](#sd-numbers)

> **Mini-challenge:** A retailer's checkout takes 200 ms at p50: 30 ms of validation on CPU, 120 ms waiting on the payment provider, and 50 ms writing the order, which holds one of 60 database connections for the whole write. Throughput is stuck at 1,200 orders a second. Team A proposes a validation rewrite that runs ten times faster. Team B proposes moving the email and loyalty writes out of the transaction through an outbox, cutting the write to 20 ms. Which buys more latency, and which buys more throughput?

<details><summary>Answer</summary>

**Latency, by Amdahl's law ([Q346](#perf-m07/h-q346-rewriting-the-rules-engine-buys-13-percent)):**
- A: validation goes from 30 to 3 ms, saving 27 ms: 200 to 173 ms, 13.5%. Even an instant validator saves only 30 ms, 15%.
- B: the write goes from 50 to 20 ms, saving 30 ms: 200 to 170 ms, 15%.

Nearly a tie.

**Throughput, by Little's law ([Q349](#perf-m07/h-q349-raising-the-concurrency-limit-only-adds-waiting)):** each connection finishes 1 ÷ 0.05 = 20 orders a second, and 60 × 20 = **1,200**, exactly today's ceiling. The pool is the bottleneck.
- A leaves the pool untouched: still 1,200.
- B: 1 ÷ 0.02 = 50 a connection, and 60 × 50 = **3,000 a second**, two and a half times more.

Choose B. Then turn to the biggest slice, the 120 ms payment wait (60% of the time). It holds no connection, so it limits latency but not throughput: measure it from your side and start it as early as its inputs allow.

</details>

## Reading the signals: saturation, errors and the USE and RED methods (Q353–Q359)

### Q353. Orders fall 30 percent while every dashboard is green

> **Scenario.** During a sale, a retailer's checkout dashboards show an error rate of 0.1% and a p99 of 350 ms, both within target. Yet orders a minute are 30% below forecast and below the same hour last week, and no alert has fired. Using the RED method, what is the dashboard missing, where could the lost requests be failing, and how would you alert on rate?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the checkout looks healthy because the orders that reach it succeed quickly. The problem is the orders that never reach it. Nothing on the dashboard counts missing customers, so a third of sale-day orders are vanishing in silence.

**The everyday analogy:** a supermarket manager watches the tills: short queues, no card failures. Meanwhile the front door has jammed half-shut and a third of shoppers give up in the car park. The tills can only report on people who reach them. Where the analogy breaks: a manager would notice a quiet shop floor; a dashboard notices nothing unless someone charts how many shoppers *should* be arriving.

#### Architectural answer

**1. Root cause / core challenge**

The **RED method** gives every request-handling service three signals: **Rate** (requests a second), **Errors** (how many fail) and **Duration** (how long they take). The dashboard has E and D, but no R compared with what **should** be happening.

An error rate is a ratio: failed requests ÷ requests that **arrived**. Requests that never arrive appear in neither half. With an illustrative forecast of 10,000 orders a minute:

- Actual is 30% lower: 7,000 a minute, so 3,000 a minute are missing.
- Visible errors: 0.1% × 7,000 = **7 failed orders a minute**.
- Real loss: **3,000 a minute**, over 400 times what the error panel shows.

p99 looks healthy for the same reason: it describes only requests that arrived.

**Where the lost requests could be failing:**

```mermaid
flowchart LR
  U["Shopper's browser or app"] --> E["Edge: CDN and WAF"]
  E --> G["API gateway and rate limiter"]
  G --> C["Checkout service<br/>dashboard measures here"]
  C --> P["Payment provider<br/>and 3-D Secure"]
  U -.->|"script error, app crash"| X1["Lost: never sent"]
  E -.->|"blocked as bots"| X2["Lost: 403 at the edge"]
  G -.->|"429 or 503"| X3["Lost: rejected upstream"]
  P -.->|"challenge abandoned"| X4["Lost: never confirmed"]
```

- **Browser or app:** a new release fails on some devices, so "Pay" never sends a request.
- **Edge:** a web application firewall (WAF) rule tuned for sale-day bots blocks real shoppers.
- **Gateway:** a rate limit returns `429` (too many requests) before checkout ever counts the request.
- **Payment:** the card-holder check (3-D Secure) times out and shoppers abandon, while checkout already returned 200 for "payment started".
- **Soft errors:** a 200 response saying "promotion unavailable" counts as success.

**How to prove it:** line up counts for the same minute at every hop: basket views, "Pay" clicks from real-user monitoring, edge requests, gateway requests by status, checkout requests and confirmed orders. The hop where the count drops is where orders are lost.

**2. Production architectural fix**

1. **Now:** compare edge and gateway status codes (403, 429, 503) with last week's, check the latest front-end release's errors by device, and check payment confirmation rates. Roll back recent changes at the hop that drops.
2. **Add Rate against a baseline.** Plot orders a minute against the sale forecast and the same minute last week, plus a **funnel**: basket viewed, checkout started, payment submitted, order confirmed, with conversion between steps.
3. **Alert on rate falling:**
   - **Sale days:** page when orders stay below 80% of forecast for 10 minutes (illustrative); use a band, because forecasts are noisy.
   - **Normal days:** page below 70% of the same minute last week for 15 minutes (illustrative). Azure Monitor **dynamic thresholds** can alert on the **Lower than** side; Learn says they learn from 10 days of history, need three weeks for weekly patterns and won't fire until they have three days and 30 samples. A sale day isn't normal, so keep the forecast band for sales.
   - **Funnel steps:** page if "payment submitted to order confirmed" falls below its usual ratio.
4. **Measure outside the service** with real-user monitoring and edge and gateway logs, so requests that died early appear on the same chart.
5. **Count soft errors** by business outcome (placed, promotion rejected, payment declined by reason), not only HTTP status.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Rate against forecast | Catches silent loss on sale days | Forecast misses cause false pages |
| Funnel conversion alerts | Points at the failing hop | Needs consistent client and server events |
| Real-user monitoring | Sees failures before the server | Consent and ad blockers hide some users |

**Where this stops working:** rate alerts need volume. For a small brand with 20 orders a minute, a 30% dip can be chance; use 30 to 60 minute windows or synthetic test purchases instead.

**Edge cases and exceptions:**

- **Bots hold the request rate up.** Bot traffic can keep requests a second steady while real orders fall. Alert on **confirmed orders**, not raw requests.
- **Per-market peaks.** A global sale peaks at different hours by country, so one market's outage hides in the total. Baseline per market.

#### Follow-up question and quick answer

> **Follow-up:** The cause was a WAF rule blocking one mobile carrier's address range. Why did no error alert see it?
>
> **Quick answer:** The WAF answered 403 at the edge, so checkout never saw those requests and its error rate stayed at 0.1%. Count edge blocks in the checkout journey's errors, and alert on blocked requests per carrier or region jumping against last week.

> 🔗 **Go deeper:** [02:47: green dashboards, failing checkouts](#sre-story/h-02-47-green-dashboards-failing-checkouts) · [Golden signals, RED and USE](#sre-cheatsheet/h-golden-signals-red-and-use)

### Q354. Infrastructure looks fine at 35 percent CPU

> **Scenario.** A payments API's p99 has risen to 3 s. On the incident call, CPU is at 35% and memory at 50%, and everyone agrees the infrastructure is fine. Using the USE method, which resources would you list for this service beyond CPU and memory, what saturation signal would you check for each, and in what order would you check them?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** payments are slow, but processor and memory look relaxed. That only proves requests aren't waiting for those two things. They are waiting for something else, and the team needs a list of everything a request can wait for.

**The everyday analogy:** at a motorway toll plaza half the booths are idle, yet traffic is backed up for miles, because the road beyond is narrowed to one lane by roadworks. Counting busy booths tells you nothing about the queue. Where the analogy breaks: drivers can see roadworks; in software the "one lane" may be a pool of 100 connections that no dashboard shows.

#### Architectural answer

**1. Root cause / core challenge**

The **USE method** checks every resource a request needs for **Utilisation** (how busy it is), **Saturation** (how much work is waiting for it) and **Errors**. A **resource** is anything with limited capacity: CPUs, but also connection pools, thread pools, locks and other companies' rate limits.

**Little's law** proves a queue exists before you find it: requests in flight = requests a second × average time each. Suppose (illustrative) 400 requests a second, and average time rose from 150 ms to 1.2 s:

- Before: 400 × 0.15 = **60** in flight.
- Now: 400 × 1.2 = **480** in flight.

About 420 requests are waiting somewhere, and 35% CPU says it isn't for CPU. Also, "35%" is usually an **average** across pods and a minute: one pod can sit at 100% while others idle, and a container can be **throttled** (paused by its CPU limit) while the average looks low.

**2. Production architectural fix**

**The resources, each with its saturation signal:**

| # | Resource | Saturation signal |
|---|---|---|
| 1 | Inbound requests | In flight (`http.server.active_requests`), `kestrel.queued_connections`, `aspnetcore.rate_limiting.queued_requests` |
| 2 | .NET thread pool (shared workers that run request code) | `dotnet.thread_pool.queue.length` rising |
| 3 | Database connection pool | Requests waiting for a connection, and wait time (SqlClient's default maximum is 100) |
| 4 | Outbound HTTP pools (card scheme, fraud service) | Pending requests and connect time per destination |
| 5 | Outbound ports (SNAT) | Load Balancer **Used** against **Allocated SNAT Ports**; **SNAT Connection Count** with state Failed above zero means exhaustion |
| 6 | CPU per container | Throttled periods per pod |
| 7 | Garbage collection | `dotnet.gc.pause.time` growth |
| 8 | App locks | `dotnet.monitor.lock_contentions` |
| 9 | Database server | CPU, log writes, worker threads, blocked sessions on hot account rows |
| 10 | Downstream quotas (HSM, card network, fraud vendor) | `429` responses; queueing in the client |

**SNAT** (source network address translation) lets many private servers share a few public addresses for outbound calls; each connection uses a port, and ports run out.

**The order to check them,** cheapest and strongest evidence first, then outwards along the request's path:

1. **Traces first (2 minutes).** If 2.7 s of 3 s sits in "acquire connection" or one dependency span, go straight to that resource.
2. **Inbound queue and in-flight count:** confirms the Little's law gap.
3. **Thread pool, database pool, outbound pools:** the commonest hidden queues in a .NET payments API. A thread-pool queue that keeps growing usually means blocking calls inside async code.
4. **SNAT ports:** failed SNAT connections look like slow connects and timeouts.
5. **Per-pod throttling and GC pauses:** rules out the hot pod hidden by an average.
6. **The database server and its locks,** then downstream quotas.

**Then fix what you find:** raise a pool only if the database has headroom, replace blocking calls with async ones, reuse `HttpClient` connections, add NAT Gateway (which Learn recommends for more SNAT capacity), or split a hot account row.

**Guardrail.** Make the table the service's standard USE dashboard, and alert on the saturation column, not on CPU.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Full USE list per service | Finds hidden queues fast | Effort to instrument pools and quotas |
| Trace-first triage | Often skips most of the list | Needs trace sampling that keeps slow requests |

**Where this stops working:** USE finds resources that are full. If the slowness is pure extra work, such as a new fraud rule doing ten times more lookups with nothing queueing, no resource looks saturated; a profiler or a span-by-span comparison with last week finds it.

**Edge cases and exceptions:**

- **Saturation moves when you fix it.** Raising the pool from 100 to 300 can push the queue into the database server, where it hurts every service. Watch the next resource down the path after each change.
- **Short spikes vanish in averages.** A 10-second pool exhaustion every minute averages to "fine". Use maximums or short-window percentiles for saturation signals.

#### Follow-up question and quick answer

> **Follow-up:** Traces show 2.6 s in "acquire database connection", but database CPU is 30%. What now?
>
> **Quick answer:** Connections are held too long, not short of database capacity. Look for transactions kept open across an outbound call, such as a fraud check inside the transaction. Moving that call outside usually frees the pool without changing its size.

> 🔗 **Go deeper:** [Q13. Explain the RED and USE methods. When do you use each?](#sre-interview-tier1/h-q13-explain-the-red-and-use-methods-when-do-you-use-each) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q355. Fast failures pull median latency down

> **Scenario.** During an incident, a social app's comment-posting API showed median latency falling from 180 ms to 60 ms, which the on-call engineer first read as good news. In fact, 40% of requests were failing in about 3 ms because a downstream spam filter was refusing connections, and those fast failures were counted in the latency figures. Why does mixing failures into latency mislead, and how should the service report duration and errors?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the "how fast" number improved because four in ten comments were being rejected almost instantly. Rejecting someone quickly isn't serving them quickly. The service should report how fast successful posts were and, separately, how many posts failed.

**The everyday analogy:** a restaurant times how long each guest waits from arrival to being "dealt with". One night the kitchen breaks and the host turns away four in ten guests at the door in seconds. Average waiting time plunges, and the manager's sheet says it was the best night of the year. Where the analogy breaks: the manager would hear complaints at the door; a latency chart has no ears.

#### Architectural answer

**1. Root cause / core challenge**

Terms. **Latency** (or **duration**) is how long a request takes. The **median** (p50) is the middle value: sort all requests by time and half are faster. A **downstream** service is one your service calls, here a spam filter.

Mixed in, failures change what the median describes. Sort 100 requests from fastest to slowest:

- Positions 1 to 40: failures at about 3 ms.
- Positions 41 to 100: the 60 successful posts.
- The median, position 50, is the 10th-fastest success: about the **17th percentile of successes** (10 ÷ 60).

So "median 60 ms" means "the fastest sixth of successful posts took 60 ms", which tells you nothing. The mean is fooled too: if successes stayed at 180 ms, it becomes 0.4 × 3 + 0.6 × 180 = 1.2 + 108 = **about 109 ms**, an apparent 40% improvement during an outage.

It works in reverse as well: when a downstream **times out** after 10 s instead of refusing, failures drag latency up and send engineers hunting a slowness that is really an error.

**How to prove it:** split the same chart by outcome. Successes held near 180 ms; failures sat at 3 ms and made up 40% of traffic.

**2. Production architectural fix**

1. **Headline duration = successful requests only:** p50, p95 and p99 of successful posts.
2. **Errors as their own signal:** failed ÷ all requests, alerted on its own.
3. **A small panel for failure duration.** Slow failures (timeouts) tie up threads; fast ones usually mean refused or rejected and point at a dependency or a limit.
4. **One combined "good request" measure for the target.** A request is good if it **succeeded and** finished within, say, 400 ms (illustrative). Good ÷ all is the service-level indicator (SLI). A fast failure counts as bad, so the incident shows as a 40% drop, not an improvement.
5. **Tag the outcome on every measurement.** For OpenTelemetry's `http.server.request.duration`, the spec sets `error.type` when a request ends in an error and leaves it unset on success; ASP.NET Core emits it, so dashboards can filter on it.

```kusto
// shape only - check the current docs
requests
| where timestamp > ago(30m) and name == "POST /comments"
| summarize n = count(),
            p50 = percentile(duration, 50),
            p99 = percentile(duration, 99)
          by success, bin(timestamp, 1m)
```

6. **Close the design gap.** When the spam filter is down, the API could accept the comment as "pending review", keep it out of public view and screen it on recovery, instead of failing 40% of posts. That is a trust-and-safety decision to agree in advance. A circuit breaker stops the API hammering a filter that is refusing connections.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Success-only duration | Shows what successful users felt | Hides failures unless errors are watched too |
| Combined "good request" SLI | One honest number for targets and alerts | Needs an agreed threshold per endpoint |
| Accept-and-hold when the filter is down | Posting stays available | Abusive content can queue; needs a clear rule |

**Where this stops working:** splitting by success needs an honest definition of failure. If the API returns 200 with an error in the body, every failure is a fast "success" again, so fix status codes (or tag business outcomes) first.

**Edge cases and exceptions:**

- **Client errors aren't service failures.** A `400` for an empty comment is the user's mistake. Track 4xx separately, but investigate sudden jumps: a buggy app release looks like that.
- **Retries multiply fast failures.** Apps that retry instantly on a 3 ms failure can triple the request rate. Count unique posts as well as requests, and give clients back-off with jitter.

#### Follow-up question and quick answer

> **Follow-up:** With your design, which alert would have fired first?
>
> **Quick answer:** The good-request SLI: 40% of posts turned bad at once, burning a month's error budget within minutes, so a fast burn-rate alert pages almost immediately. The error panel then shows the cause class (connection refused).

> 🔗 **Go deeper:** [Q423. Checkout p99 improves because failures got faster](#perf-m09/h-q423-checkout-p99-improves-because-failures-got-faster) · [Latency SLOs burn too](#sre-burn-rate/h-latency-slos-burn-too)

### Q356. Saturation warnings fifteen minutes before the breach

> **Scenario.** A retailer's sale-day alerts are all on p99 latency and error rate, so they fire only after shoppers are already affected. In last year's incident, the database connection-pool wait count and the age of the oldest message in the order queue both started climbing 15 minutes before checkout p99 broke its target. Which saturation signals would you alert on as leading indicators, how would you set their thresholds, and how would you stop them paging people for nothing?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** today the alarm rings only once shoppers are suffering. Last year two "pressure" numbers rose a quarter of an hour earlier. Watching them gives the team 15 minutes to act, as long as they don't also ring every time a busy minute passes harmlessly.

**The everyday analogy:** a riverside town floods when the river tops its banks, but gauges upstream show the water rising hours earlier. Flood wardens act on the upstream gauge, yet they know a brief rise after one shower doesn't call for sandbags. Where the analogy breaks: rivers rise slowly; a software queue can go from calm to overflowing in two minutes, so its gauge must be read every minute.

#### Architectural answer

**1. Root cause / core challenge**

Terms. A **symptom** alert fires on what users feel. A **saturation** signal measures work **waiting** for a resource. A **leading indicator** moves before the symptom does. The **pool wait count** is how many requests are waiting for a database connection; the **oldest message age** is how long the oldest unprocessed order has sat in the queue.

Saturation rises first because queues fill before they overflow. An illustrative order queue:

- Orders arrive at 1,200 a second; workers drain 1,000 a second.
- The backlog grows by 1,200 − 1,000 = 200 a second.
- After 5 minutes: 200 × 300 = 60,000 orders. At 1,000 a second that is 60 s of work, so a new order waits about a minute.

p99 barely moves at first; oldest-message age climbs from the first second.

A pool behaves the same. With 100 connections (illustrative) at 20 ms per query, it serves 100 ÷ 0.02 = 5,000 queries a second. Beyond about 80% of that, waits appear and grow fast.

**2. Production architectural fix**

**Leading indicators, in time units where possible:**

1. **Database pool:** wait time and requests waiting.
2. **Order queue:** oldest message age and estimated time to drain. Azure Service Bus reports counts such as `ActiveMessages` but not age; a small monitor that peeks at the first message computes it.
3. **Thread pool queue length** (`dotnet.thread_pool.queue.length`) and **in-flight requests** against the concurrency limit.
4. **Autoscaler at maximum** replicas, or pods waiting for nodes.
5. **Database** log write rate and CPU against the tier's limit.

**Setting thresholds:**

1. **Replay last year.** Note each signal's value about 15 minutes before p99 broke (for example, oldest age 20 s, pool wait 50 ms; illustrative).
2. **Backtest on 90 days.** Count how often the threshold would have fired with no breach after; aim for at most one false page a month (illustrative).
3. **Confirm in a load test** pushed past capacity, recording each signal at the knee.
4. **Use seconds, not counts.** 60,000 messages is fine at a drain of 10,000 a second and a crisis at 500.

**Stopping pointless pages:**

1. **Sustained:** above threshold for 5 minutes, not one data point.
2. **Rising:** page on "above threshold and still climbing", or projected time-to-breach under 15 minutes.
3. **Two levels:** a warning goes to team chat with a runbook; only the higher level, or two signals together, pages.
4. **Context:** ignore pool alerts below a traffic floor (3 a.m. batch jobs), and suppress during planned load tests with Azure Monitor **alert processing rules**, which can remove notifications on a schedule. Learn says a new rule can take up to 30 minutes to apply, so create it early.
5. **Review precision monthly:** pages acted on ÷ pages sent.

Avoid dynamic thresholds here: a sale day is abnormal by design, and Learn lists Service Bus `ActiveMessages` among the metrics they don't support.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Saturation alerts | Minutes of warning | More signals to tune and own |
| Time units, not counts | Thresholds survive growth | Needs age or drain-rate instrumentation |
| Two-signal paging | Fewer false pages | Misses failures only one signal shows |

**Where this stops working:** leading indicators lead only when failure builds gradually. A bad deploy or a dependency cut-off breaks checkout in seconds; symptom alerts and fast rollback cover that.

**Edge cases and exceptions:**

- **A poison message freezes the age.** One order that always fails can sit at the head and push oldest age up while everything else flows. Dead-letter it after a few attempts and alert on dead-letter growth separately.
- **Autoscaling hides the signal, then stops.** Workers scale out and keep age flat until maximum replicas or the database limit, then age jumps. Alert on "at maximum replicas" as its own warning.

#### Follow-up question and quick answer

> **Follow-up:** The warning fires at 20:05 with 15 minutes to spare. What does the runbook say?
>
> **Quick answer:** In order: add queue workers if the database has headroom; switch off non-essential checkout features (recommendations, loyalty lookups) to cut database load; then turn on the sale waiting room. Each step has an owner and a pre-sale dry run.

> 🔗 **Go deeper:** [3. A Service Bus backlog monitor with age of oldest message](#messaging-operations/h-3-a-service-bus-backlog-monitor-with-age-of-oldest-message) · [Q327. Queue alarms set in messages instead of seconds](#perf-m07/h-q327-queue-alarms-set-in-messages-instead-of-seconds)

### Q357. Six hundred services with six hundred dashboard styles

> **Scenario.** A social media group's 600 services each have dashboards their own teams designed, so in cross-team incidents nobody can read another team's view, and a recent outage took 50 minutes to localise across eight services. The group wants a standard: RED signals for every service and USE signals for every shared resource. What exactly would the standard define, how would you roll it out to 80 teams, and how would you show that it shortened diagnosis?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every team built its own monitoring screens, so in a big outage each screen is unreadable to everyone else, and finding the faulty service among eight took almost an hour. One shared layout, with the same signals in the same places, lets anyone read any service at a glance.

**The everyday analogy:** hospitals use a standard early-warning chart at every bedside: the same vital signs, in the same order, with the same colour bands. A nurse moving between wards spots a deteriorating patient in seconds without learning each ward's paperwork. Where the analogy breaks: patients share one body plan, but services differ, so the standard must leave room for each team's own panels below the shared ones.

#### Architectural answer

**1. Root cause / core challenge**

Terms. **RED** is Rate, Errors and Duration: how many requests a service handles, how many fail and how long they take. **USE** is Utilisation, Saturation and Errors for a **shared resource** such as a database, cache, broker or node pool. To **localise** an incident is to find which component is at fault.

The 50 minutes were mostly translation: 50 ÷ 8 = **about 6 minutes per service** to find the dashboard, decode it and ask its owner. A standard view makes each hop a glance. It also removes build work: 600 ÷ 80 = **7.5 services per team**, each with hand-made dashboards to maintain.

**2. Production architectural fix**

**What the standard defines:**

1. **Signal definitions.**
   - *Rate:* requests a second per route.
   - *Errors:* failed ÷ all requests. 5xx and timeouts count; 4xx are shown separately; "200 with an error body" is banned or tagged.
   - *Duration:* p50, p95 and p99 of **successful** requests, computed from histograms. Never average percentiles from different pods.
   - *Dependencies:* the same signals per outbound destination.
   - *USE:* for each shared resource, utilisation %, saturation in time units (queue wait, oldest message age) and errors.
2. **Names and labels** from the OpenTelemetry semantic conventions: `http.server.request.duration` with `http.route`, `http.response.status_code` and `error.type` (all stable in the spec), plus `service.name`, environment, region and version.
3. **A cardinality budget.** **Cardinality** is the number of distinct label combinations; each is a separate time series to store. Illustratively, 600 services × 20 routes × 4 outcome classes × 15 histogram buckets = **720,000 series** before regions. So: no user or post IDs as labels, and a cap on routes per service.
4. **One generated layout:** row 1 the service's RED, row 2 RED per dependency, row 3 USE for the resources it uses, row 4 deploy and config-change markers. Team panels go below.
5. **Ownership data** (owner, on-call rota, tier, runbook) in the service catalogue that dashboards read.

**Rolling out to 80 teams:**

1. **Make adoption free (months 1-2).** The platform team ships preconfigured OpenTelemetry instrumentation (or the Azure Monitor OpenTelemetry Distro), so RED needs no code, and generates dashboards from the catalogue, for example as templated Azure Managed Grafana dashboards. Three pilot teams find the rough edges.
2. **Start where incidents happen (months 2-4):** the eight services from the outage, then the 50 most frequent in last year's incident timelines.
3. **All tier-1 services (months 4-8), then the rest,** with an automatic conformance scorecard per team.
4. **Gate it:** the production readiness review requires the standard view; exceptions carry an expiry date.

**Who decides:** an observability working group drafts; the architecture review board ratifies; the platform team owns the library and generator; the CTO's office sponsors the scorecard.

**Proving it shortened diagnosis:**

- **Baseline** time to localise (incident declared → faulty component named) from last year's incident records; the recent outage is one point at 50 minutes.
- **Track it quarterly** for incidents touching converted services, against a target such as a median under 15 minutes (illustrative).
- **Game days:** inject a fault into a random converted service and time how long an engineer from another team takes to name it.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Generated dashboards | Same view everywhere; no team upkeep | Less freedom; a generator to maintain |
| Strict label rules | Bounded cost; fast queries | Detail moves to traces |

**Where this stops working:** RED and USE localise failures of speed and availability. Wrong results (bad feed ranking, duplicate notifications) or client-device faults don't show there; they need business-outcome metrics and real-user monitoring.

**Edge cases and exceptions:**

- **Services without requests.** Stream processors and batch jobs need RED redefined as items processed a second, failed items and processing lag, in the same layout.
- **Shared resources nobody owns.** A cache used by 40 services often has no owner, so its red USE row is ignored. Assign an owner before it gets a dashboard.

#### Follow-up question and quick answer

> **Follow-up:** Three senior teams say their custom dashboards are better and refuse. What do you do?
>
> **Quick answer:** Let them keep them, below the standard rows. The standard claims only the top of the page and the definitions, because those are what other teams read at 3 a.m.

> 🔗 **Go deeper:** [Template 3: the RED and USE dashboard for every service](#sre-pillars/h-template-3-the-red-and-use-dashboard-for-every-service) · [Q183. Nine hundred APIs with no shared definition of fast](#perf-m04/h-q183-nine-hundred-apis-with-no-shared-definition-of-fast) · [Cardinality rules](#sre-cheatsheet/h-cardinality-rules)

### Q358. Two thousand CPU alerts a week nobody acts on

> **Scenario.** A banking group's monitoring raises about 2,000 threshold alerts a week, mostly CPU and memory on individual servers, and on-call engineers act on fewer than one in ten. Meanwhile, two of last quarter's payment slowdowns were first reported by customers. How would you move the group from cause-based alerts to symptom-based alerts on customer journeys, and where do saturation alerts still belong?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank's alarms ring constantly about busy servers, and engineers have learned to ignore them. The alarm that matters, "customers can't pay", doesn't exist, so customers raise it instead. Alarm on what customers experience, and keep server alarms for the few cases where they give real warning.

**The everyday analogy:** a block of flats has smoke alarms so sensitive that toast sets them off daily, so residents pull the batteries. When a real fire starts, a neighbour across the street calls the fire brigade. A better building alarms on smoke in the stairwell, where people must escape, and keeps the kitchen detector as a quiet light on the panel. Where the analogy breaks: a fire is obvious once it starts; a payment slowdown can hurt thousands while every server looks normal.

#### Architectural answer

**1. Root cause / core challenge**

Terms. A **cause-based alert** watches a possible cause ("CPU above 80% on server X"). A **symptom-based alert** watches what customers feel ("payments taking over 2 s"). A **customer journey** is a task a customer completes, such as making a payment. A **service level objective (SLO)** is a target for a journey, such as "99.5% of payments complete within 2 s over 30 days" (illustrative).

The arithmetic of alert fatigue:

- 2,000 a week with fewer than 1 in 10 acted on: **at least 1,800 ignored a week**, about 257 a day.
- Across, say, 25 on-call rotas (illustrative): about 10 ignored alerts per rota per day. People learn that alerts mean nothing.

Cause-based alerts fail both ways: they fire when nothing is wrong (a busy server doing its job) and stay silent when customers suffer, because a slow card network or a full connection pool slows payments while every server sits at 40% CPU. That is how two slowdowns reached customers first.

**2. Production architectural fix**

**Moving to symptom-based alerts:**

1. **Audit (weeks 1-4).** Export 90 days of alerts with what happened next. Delete, or demote to dashboards, anything nobody acted on. Expect most of the 2,000 to go.
2. **Define 10 to 15 journeys (weeks 2-8):** make a payment, card authorisation, log in, view balance. Measure each at the edge or API gateway, where every customer request passes: success rate and duration.
3. **Agree SLOs with each journey's business owner,** and alert on **burn rate**: how fast the journey is using up its allowed failures. A fast burn pages within minutes; a slow leak opens a ticket.
4. **Run old and new side by side (6-8 weeks).** Replay last quarter's two slowdowns: the new alerts must fire before the first complaint. Then switch the old paging off.
5. **Tie it to the regulator.** Operational-resilience rules ask banks to keep important business services within impact tolerances. Mapping journeys to those services lets the same SLO data show how close each came.

**Where saturation alerts still belong:**

- **Hard cliffs with no symptom warning:** disk or log space, certificate expiry, connection-pool or outbound-port exhaustion, HSM signing capacity, licence limits.
- **Deadlines:** payment scheme cut-offs and batch windows; alert on "projected finish after the cut-off".
- **Shared platforms:** a platform team's customers are other teams, so its shared database's or broker's saturation **is** its symptom.
- **Capacity planning:** sustained high utilisation opens a ticket for the weekly capacity review, never a page.

**The enterprise levers:**

- **Who decides.** The head of SRE owns the alerting standard; business owners agree journey SLOs; the operational risk committee reviews journey reports quarterly.
- **Standard.** Every paging alert names a journey or a hard cliff, with a runbook and an owner, and is reviewed if its action rate drops below 50% (illustrative).
- **Success measures.** Pages per on-call shift, alert precision (acted on ÷ sent), and the share of customer-affecting incidents caught by monitoring before any customer reports them, with a target such as 90% (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Journey SLO alerts | Fire when customers hurt; fewer pages | Edge measurement and business agreement |
| Burn-rate alerting | Pages on severity, not blips | Harder to explain than a threshold |

**Where this stops working:** symptom alerts need traffic. A journey with a few requests an hour (a rare corporate payment type) gives noisy rates; use synthetic transactions or longer windows, and keep hard-cliff alerts on its key resources.

**Edge cases and exceptions:**

- **Partial outages hide in totals.** One failing card scheme or region barely moves the overall success rate. Add the main dimensions to the journey SLI, within a cardinality budget.
- **Customers retrying.** A failed payment retried successfully counts as one failure and one success. Track journeys by customer attempt too, or a poor retry experience looks like 50% success.

#### Follow-up question and quick answer

> **Follow-up:** An infrastructure lead says, "Turn off CPU alerts and we'll miss the next capacity problem." Your answer?
>
> **Quick answer:** Capacity problems still get caught: utilisation trends open tickets for the capacity review, and hard-cliff resources keep their alerts. What changes is that a busy server no longer wakes anyone at 3 a.m. unless a journey or a cliff is at risk.

> 🔗 **Go deeper:** [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [The alert audit](#sre-burn-rate/h-the-alert-audit) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q359. Nobody measures the 60 external dependencies

> **Scenario.** A retail group's 25 brands call about 60 external services, from payments and tax calculation to address lookup and fraud screening. None is measured from the caller's side, so when a tax API slowed from 80 ms to 2 s on Black Friday, it took 70 minutes to find. How would you apply rate, errors and duration to every external dependency across the group, and who would own the measurements?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group's shops rely on about 60 outside companies, but nobody times how they respond. When the tax service became 25 times slower on the busiest day of the year, every team searched its own code for over an hour. Timing every outside call, the same way everywhere, would have named the tax service in minutes.

**The everyday analogy:** a restaurant group times every dish its kitchens make but never logs when suppliers' deliveries arrive. One Saturday the fish comes two hours late, and each kitchen spends the evening blaming its own chefs. A delivery log at every back door would have shown the cause at a glance. Where the analogy breaks: a late delivery delays one menu, but a slow API ties up servers waiting for it, so work that never needed tax slows down too.

#### Architectural answer

**1. Root cause / core challenge**

Terms. An **external dependency** is a service run by another company that your code calls. **Caller-side** measurement times the call from your own code, including the network and the vendor's queue; a vendor's status page shows only what the vendor sees. **RED** is Rate, Errors and Duration.

Why a slow tax API hurt everything, using Little's law (calls in flight = calls a second × time per call) with an illustrative 300 tax calls a second:

- Before: 300 × 0.08 s = **24** calls in flight.
- During: 300 × 2 s = **600** calls in flight, 25 times more.

Those waiting calls hold threads and connections in every checkout service, so unrelated work slows and each team, seeing its own service degrade, investigated itself first: that is where the 70 minutes went.

**2. Production architectural fix**

1. **One shared outbound client** for all brands: a platform library around the HTTP client that records OpenTelemetry's `http.client.request.duration`, where the spec makes `server.address` required and `error.type` marks failures. That is RED per destination with no extra code. Legacy apps route outbound calls through an egress gateway that records the same metrics.
2. **A dependency register:** name, hostnames (to map `server.address`), owner team, criticality, contracted latency, timeout and fallback.
3. **A group dependency view:** a row per dependency with calls a second, error rate, p50, p99 and the brands calling it. Application Insights already collects HTTP dependencies automatically.

```kusto
// shape only - check the current docs
dependencies
| where timestamp > ago(1h) and type == "HTTP"
| summarize calls = count(),
            failedPct = round(100.0 * countif(success == false) / count(), 2),
            p99 = percentile(duration, 99)
          by target, bin(timestamp, 5m)
| order by p99 desc
```

4. **Alerts per dependency:** p99 above three times normal for 5 minutes, or errors above the contracted level (illustrative). On Black Friday this fires within about 5 to 10 minutes and names the tax API.
5. **Synthetic probes** give quiet dependencies a heartbeat.
6. **Protect callers:** a timeout from the dependency's normal p99, a circuit breaker, and a fallback agreed with the business (for tax, with finance and tax teams, because estimating tax has legal consequences).

```mermaid
flowchart LR
  subgraph brands["25 brand applications"]
    A1["Checkout services"]
    A2["Account services"]
  end
  A1 --> L["Shared outbound client<br/>timeouts and RED metrics"]
  A2 --> L
  L --> V1["Tax API"]
  L --> V2["Payments API"]
  S["Synthetic probes"] --> V1
  L --> M["Azure Monitor<br/>group dependency view"]
  S --> M
  M --> O["Dependency owner team"]
```

**Who owns what:**

| Role | Owns |
|---|---|
| Platform observability team | The library, gateway, pipeline and group view |
| Dependency owner (one integration team per vendor) | Alerts, runbook, timeout, fallback and vendor escalation |
| Vendor management | Contracted latency; monthly reviews with caller-side data |
| Group architecture board | The standard and register; no new vendor goes live without an owner |

**Success measures:** coverage (share of the 60 with caller-side RED and an owner), and time to name a dependency as the cause, from 70 minutes to a target such as under 10 (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shared client library | Same metrics everywhere | A library to maintain per language |
| Named dependency owners | Someone acts in minutes | Integration teams take on on-call |

**Where this stops working:** caller-side metrics show that a dependency is slow, not why. If your own traffic causes it (a retry storm, calls above the contracted rate), the fix is yours, so show your call rate against the vendor's quota too.

**Edge cases and exceptions:**

- **SDKs that hide HTTP.** Some vendor SDKs use their own transport and bypass the shared client. Wrap them in a measured adapter, or mark them uncovered in the register.
- **One quota, 25 brands.** Brands may share one vendor account, so one brand's batch job can throttle everyone's checkout. Show per-brand call rates against the shared quota.

#### Follow-up question and quick answer

> **Follow-up:** The tax vendor's status page stayed green throughout. How do you use your data at the contract review?
>
> **Quick answer:** Show caller-side p99 and errors by minute for the incident, with network time separated out by a synthetic probe near the vendor. Then write percentile latency, measured at an agreed point and backed by service credits, into the contract.

> 🔗 **Go deeper:** [Q478. Tax-calculation vendor slows every checkout to 30 seconds](#perf-m10/h-q478-tax-calculation-vendor-slows-every-checkout-to-30-seconds) · [Q485. Provider status page stays green while writes slow sixfold](#perf-m10/h-q485-provider-status-page-stays-green-while-writes-slow-sixfold)

> **Mini-challenge:** A social media group's login journey runs through an API gateway to the identity service. In an incident, the identity dashboard shows 60,000 login requests a minute, 20% of them failing in about 5 ms because a token-signing dependency refuses connections, and average latency "improving" from 250 ms to 201 ms. Meanwhile the gateway returns `429` to another 30,000 attempts a minute that never reach identity. Last week's same minute had 90,000 logins, all good. How many good logins are lost, and what group standard would show it within minutes?

<details><summary>Answer</summary>

Count good logins against the baseline, as in [Q353](#perf-m07/h-q353-orders-fall-30-percent-while-every-dashboard-is-green):

1. Attempts: 60,000 reaching identity + 30,000 rejected = 90,000, normal demand.
2. Good logins: 60,000 × 0.8 = 48,000.
3. Lost: 90,000 − 48,000 = **42,000 a minute, about 47%**.

The identity dashboard shows 12,000 errors a minute, under a third of the loss, because the `429`s never arrive. Its average is fooled too ([Q355](#perf-m07/h-q355-fast-failures-pull-median-latency-down)): 0.2 × 5 + 0.8 × 250 = 1 + 200 = 201 ms, an "improvement" made of failures.

The standard: measure each critical journey at the gateway, where every attempt passes. The SLI is good attempts (succeeded and under a threshold) ÷ all attempts, `429`s included; rate is compared with the same minute last week; duration covers successes only, with errors as their own signal. Every dependency gets caller-side RED ([Q359](#perf-m07/h-q359-nobody-measures-the-60-external-dependencies)), so token signing names itself. A named journey owner owns the figure.

</details>

## Check your understanding

1. **What saturates first when a single-threaded Node.js service runs in a 4-vCPU pod, and why does the pod's CPU graph never show it?**

<details><summary>Answer</summary>

The event loop: one thread, so one core. When that core is 100% busy, the pod reads 1 ÷ 4 = 25% CPU. An autoscaler targeting 60% of 4 vCPU (2.4 vCPU) can never fire, because the process can't use much more than one. Latency climbs while three vCPUs sit idle. Request 1 vCPU per pod, or run a worker process per core, and scale on requests a second or event-loop utilisation. See [Q347](#perf-m07/h-q347-single-threaded-presence-service-at-25-percent-cpu).

</details>

2. **What saturates first when a database's daily working set grows past its buffer cache, and why is the result a cliff rather than a slope?**

<details><summary>Answer</summary>

Memory runs out, so reads spill to storage. While under 1% of reads touch storage, p99 is a memory number; once more than 1% do, p99 becomes a storage number, a different order of magnitude. In [Q334](#perf-m07/h-q334-ledger-working-set-outgrows-memory-overnight), 70 GB of working set against 64 GB leaves about 8.6% uncached, and a read touching two pages misses about 16% of the time, far past 1%. Hence 4 ms to 28 ms overnight.

</details>

3. **What happens if a nightly job warms 30 million cache entries at 04:00, all with exactly a six-hour TTL?**

<details><summary>Answer</summary>

They all expire together around 10:00. Over an illustrative 20-minute load window that is 30,000,000 ÷ 1,200 = 25,000 expiries a second, and popular keys stampede the database. The refill sets fresh six-hour TTLs, so an echo returns at about 16:00. Jitter every TTL (plus or minus 20% spreads expiry over 8,640 seconds), refresh before expiry, and let only one caller per key load from the database. See [Q338](#perf-m07/h-q338-six-hour-ttl-expires-30-million-entries-at-once).

</details>

4. **What happens to the checkout error-rate panel if a new edge firewall rule blocks 30% of genuine shoppers?**

<details><summary>Answer</summary>

Nothing. Error rate is failures ÷ requests that arrived, and blocked requests never arrive, so they sit in neither half. With 10,000 orders forecast a minute, 3,000 vanish while the panel still shows 0.1% of 7,000: seven errors. p99 looks fine for the same reason. You see it only by plotting rate against a baseline and counting at each hop: edge, gateway, checkout, confirmed orders. See [Q353](#perf-m07/h-q353-orders-fall-30-percent-while-every-dashboard-is-green).

</details>

5. **Sixteen pools of four workers or one shared pool of 64, at the same 75% utilisation: which would you choose for outgoing payments, and why?**

<details><summary>Answer</summary>

The shared pool, with bulkheads. In a small pool a burst finds its four workers busy while others idle: about a 51% chance of waiting and about 306 ms average wait, against about 1.8% and under 1 ms with 64 pooled. But cap each scheme (say 12 workers) and time out every scheme call: a gateway slowing to 30 s would need 5 × 30 = 150 workers and swamp an unguarded pool. See [Q322](#perf-m07/h-q322-sixteen-small-worker-pools-versus-one-shared-pool).

</details>

6. **At the evening peak, would you keep running every search on 8 parallel threads, or make the degree of parallelism depend on load? Why?**

<details><summary>Answer</summary>

Make it depend on load. Eight threads cut p50 from 80 to 20 ms but use about 160 ms of CPU per search instead of 80. On an illustrative 16-core node, capacity halves from 200 to 100 searches a second, so at 150 a second utilisation goes from 75% (waits of about 3 service times, by ρ ÷ (1 − ρ)) to 150%: a queue that never stops growing. Use many slices when cores are idle, one near saturation. See [Q350](#perf-m07/h-q350-parallel-segment-search-cuts-p50-but-costs-throughput).

</details>

7. **Quick calculation: a partner caps you at 300 concurrent calls. Responses take 1.5 s normally and 4 s at peak, and you need 120 calls a second. What throughput does the cap allow, and how many slots do you need?**

<details><summary>Answer</summary>

Little's law: throughput = concurrency ÷ response time.
- Normal: 300 ÷ 1.5 = 200 a second. You need 120 × 1.5 = 180 slots, 60% of the cap.
- Peak: 300 ÷ 4 = 75 a second. You need 120 × 4 = 480 slots, 1.6 times the cap.

At peak, 120 − 75 = 45 calls a second can't start. Negotiate a rate and a response time, not raw concurrency. See [Q324](#perf-m07/h-q324-credit-bureau-concurrency-cap-sets-lending-throughput).

</details>

8. **Quick calculation: a banking app's home screen makes 30 blocking calls per session, each with a p99 of 1.2 s. Assuming independence, what share of sessions meets at least one slow call, and what if each call were held to p99.9?**

<details><summary>Answer</summary>

Chance all 30 beat p99: 0.99 to the power 30. 0.99 to the power 10 is about 0.904, and 0.904 cubed is about 0.739. So about **26%** of sessions meet a slow call. At p99.9, 0.999 to the power 30 is about 0.970, so about **3%**. Cutting calls helps as much as tail work: 70 calls at p99 would hit about half of sessions. See [Q313](#perf-m07/h-q313-shoppers-meet-the-p99-on-every-visit).

</details>

> **Module 7 is complete.** The answers continue in [Module 8 answers](#perf-m08).

## Sources

- [Kusto percentile() and percentiles(): nearest-rank estimate using T-Digest](https://learn.microsoft.com/en-us/kusto/query/percentiles-aggregation-function)
- [Kusto tdigest_merge() and percentile_tdigest()](https://learn.microsoft.com/en-us/kusto/query/tdigest-merge-aggregation-function)
- [Azure Monitor Logs reference: AppRequests table](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apprequests)
- [OpenTelemetry metrics SDK spec: explicit bucket and base2 exponential histogram aggregations](https://opentelemetry.io/docs/specs/otel/metrics/sdk/)
- [Prometheus: histograms and summaries](https://prometheus.io/docs/practices/histograms/)
- [OpenTelemetry semantic conventions: Kestrel web server metrics](https://opentelemetry.io/docs/specs/semconv/dotnet/dotnet-kestrel-metrics/)
- [ASP.NET Core metrics (built-in metrics reference)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-aspnetcore)
- [KEDA Cron scaler](https://keda.sh/docs/latest/scalers/cron/)
- [Azure Event Hubs scalability: throughput units, auto-inflate, processing units](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability)
- [Azure network round-trip latency statistics](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency)
- [Dsv5 size series: network bandwidth per VM size](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/general-purpose/dsv5-series)
- [Azure virtual machine network throughput and bandwidth](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-machine-network-throughput)
- [Azure SQL Database vCore model: service tiers and storage latency](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tiers-sql-database-vcore)
- [RFC 6298: Computing TCP's retransmission timer](https://www.rfc-editor.org/rfc/rfc6298)
- [FrozenDictionary class (.NET)](https://learn.microsoft.com/en-us/dotnet/api/system.collections.frozen.frozendictionary-2)
- [Application Insights: transaction diagnostics and end-to-end transaction details](https://learn.microsoft.com/en-us/azure/azure-monitor/app/failures-performance-transactions)
- [KEDA Azure Service Bus scaler](https://keda.sh/docs/2.18/scalers/azure-service-bus/)
- [Azure Storage data redundancy](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy)
- [Azure Managed Redis development best practices: smaller values, large responses and timeouts, pipelining](https://learn.microsoft.com/en-us/azure/redis/best-practices-development)
- [Azure Managed Redis memory management: volatile-lru default, allkeys-lru, per-key overhead, Used Memory with HA](https://learn.microsoft.com/en-us/azure/redis/best-practices-memory-management)
- [Azure Managed Redis monitoring data reference: Cache Hits, Cache Misses, Expired Keys, Evicted Keys, Cache Write, 512 KB value guidance, big keys and replication](https://learn.microsoft.com/en-us/azure/redis/monitor-cache-reference)
- [Azure Managed Redis overview: tiers, Flash Optimized, HA across nodes and zones, bandwidth by size](https://learn.microsoft.com/en-us/azure/redis/overview)
- [Azure Managed Redis modules: RedisBloom tiers, modules chosen at creation on Redis 7.4](https://learn.microsoft.com/en-us/azure/redis/redis-modules)
- [Azure Managed Redis configuration: eviction policy setting, import to prepopulate a cache](https://learn.microsoft.com/en-us/azure/redis/configure)
- [HybridCache in ASP.NET Core: one factory call per key per instance, MaximumPayloadBytes 1 MB default](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid)
- [Azure Front Door caching: per-edge caches, X-Cache TCP_HIT, no guarantee of cache duration](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Azure Database for PostgreSQL extensions by engine: pg_prewarm needs shared_preload_libraries](https://learn.microsoft.com/en-us/azure/postgresql/extensions/concepts-extensions-by-engine)
- [Kubernetes Horizontal Pod Autoscaler: utilisation as a percentage of the resource request](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [Node.js cluster module](https://nodejs.org/api/cluster.html)
- [Node.js perf_hooks: eventLoopUtilization](https://nodejs.org/api/perf_hooks.html)
- [sys.dm_db_wait_stats for Azure SQL Database](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-db-wait-stats-azure-sql-database)
- [AKS supported Kubernetes versions: KEDA add-on versions](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions)
- [ASP.NET Core rate limiting middleware: concurrency limiter, QueueLimit, per-instance limits](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit)
- [ASP.NET Core built-in HTTP metrics: http.server.active_requests, Kestrel and rate-limiting metrics](https://learn.microsoft.com/en-us/aspnet/core/metrics/http)
- [.NET runtime metrics: thread pool queue length, GC pause time, lock contentions](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-runtime)
- [OpenTelemetry semantic conventions: HTTP metrics (request duration, error.type, server.address)](https://opentelemetry.io/docs/specs/semconv/http/http-metrics/)
- [OpenTelemetry semantic conventions: database client metrics (connection pool)](https://opentelemetry.io/docs/specs/semconv/database/database-metrics/)
- [OpenSearch: concurrent segment search](https://docs.opensearch.org/latest/search-plugins/concurrent-segment-search/)
- [OpenMessaging Benchmark Framework](https://openmessaging.cloud/docs/benchmarks/)
- [Azure Monitor: dynamic thresholds in alert rules](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-dynamic-thresholds)
- [Azure Monitor: alert processing rules](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-processing-rules)
- [Azure Load Balancer diagnostics: SNAT connection count and SNAT port metrics](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-standard-diagnostics)
- [Application Insights dependency tracking](https://learn.microsoft.com/en-us/azure/azure-monitor/app/dependencies)
