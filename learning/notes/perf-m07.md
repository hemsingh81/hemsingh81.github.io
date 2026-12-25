---
title: Module 7 answers · Performance fundamentals through real incidents (Q313–Q359)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full answers to the Module 7 performance scenarios, at Solution Architect and Enterprise Architect level. Topics are percentiles and averages, Little's law and queues, latency budgets and numbers to know, caching basics, throughput and Amdahl's law, and reading saturation and error signals. Each answer gives the root cause, the production fix, the trade-offs, where the fix stops working, and a harder follow-up question.
---

This page answers 47 questions that teach performance basics through real incidents. You'll meet percentiles, queues, time budgets, caches, throughput and warning signals. These ideas help you explain almost any slow system.

## Learning objectives

After reading this page, you'll be able to:

- Read percentiles correctly and report what users really feel.
- Use Little's law and utilisation to explain why queues grow.
- Find the critical path and the slowest part of a request.
- Choose cache lifetimes and sizes, and plan warm-up.
- Alert on user symptoms and on resources that are filling up.

## In short

This page has the full answers to Module 7 of the performance engineering interview questions. The examples come from banking, e-commerce (online shopping) and social networks. The topics are:

- percentiles (for example, "99% of calls are faster than this") and averages
- Little's law and queueing (how waiting lines form)
- latency budgets (how much time each step may use) and the numbers to know
- caching basics (keeping ready copies of data close by)
- throughput (work done per second) and Amdahl's law (the limit of running work in parallel)
- reading saturation (how full or overloaded something is) and error signals

**All 47 answers are here: Q313–Q359.** 32 are at Solution Architect level and 15 at Enterprise Architect level. Each answer says which. The previous module is [Module 6 answers](#perf-m06). The next module is [Module 8 answers](#perf-m08). The titles are also in the [master index](#perf-index/h-module-7-performance-fundamentals-through-real-incidents-q313-q359).

We checked product behaviour, defaults, limits, versions and dates in December 2026. We used Microsoft Learn and other official documents, and they are listed under Sources.

- Some scenarios assume something the documents do not confirm. The answer says so.
- Anything we could not confirm is marked "check the current docs".
- Snippets marked "shape only" show the idea. They are not tested scripts.
- Timings, volumes and ratios that are not in a scenario are illustrative (examples only).
- No prices are given, except the scenarios' own figures.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem without technical words. Then an everyday scene that works the same way, and where the comparison fails. |
| **1. Root cause / core challenge** | What gets full first, and any hidden limit or link between parts. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the damage, then the lasting fix, then the guardrail (a check that stops it coming back). Enterprise Architect answers also add a standard, a way to fund it, or rules that make all teams follow it. |
| **3. Key trade-offs** | What the fix costs. It ends with where the fix stops working. |
| **Edge cases and exceptions** | Unusual inputs, timing clashes and platform exceptions that change the answer, and what to do about each. |
| **Follow-up** | The next, harder question from the interviewer, with an answer in 2–3 sentences. |

Some root-cause sections end with a **worked example**. It puts the scenario's numbers into the sums. Each section ends with a **mini-challenge** (a small exercise). The page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read.
>
> - Spend 30 seconds naming what gets full first, and give a number for it.
> - Spend two minutes on the fix, in order.
> - Spend 30 seconds on trade-offs.
>
> Interviewers notice if you ask for a bigger SKU (server size or price tier) before you name the real limit.

## Percentiles, averages and what users actually feel (Q313–Q320)

### Q313. Shoppers meet the p99 on every visit

> **Scenario.** A fashion shop's product API has an average delay of 120 ms and a p99 of 1.8 s. The team calls the slow 1% a rare case. A normal shopping visit makes 70 API calls before checkout. What share of visits see at least one call at p99 or slower? Why should this change which percentile the team aims for and how it is reported?

> **The idea:** A user makes many calls in one visit. So even a rare slow call reaches a large share of visits.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** one API call in a hundred is very slow. The team thinks that is rare. But a shopper does not make one call. They make seventy before checkout. Something rare for one call becomes common for one visit. The shopper who waits two seconds on a product page is the one who leaves.

**The everyday analogy:** a long drive across town passes 70 traffic lights. Any one light only rarely stops you for a full two minutes, so each light seems harmless. But over 70 lights, you will probably hit at least one long red on most trips. Where the analogy fails: traffic lights do not affect each other much. Slow API calls often group on the same slow server or the same heavy shopper. So some sessions (visits) get many slow calls and others get none.

#### Architectural answer

**1. Root cause / core challenge**

A **percentile** is the value that a given share of measurements fall below. p99 = 1.8 s means 99% of calls finish faster than 1.8 s, and 1% take 1.8 s or longer. The **average** (mean) is the total time divided by the number of calls.

It says nothing about how bad the slow ones are.

The team is thinking about single calls. Shoppers feel whole sessions. Assume the calls do not affect each other:

1. Chance that one call is faster than p99: 0.99.
2. Chance that all 70 calls are faster: 0.99 to the power 70.
3. 0.99 to the power 10 is about 0.904. Then 0.904 to the power 7 is about 0.495.
4. So about **49.5% of sessions see no slow call, and about 50.5% see at least one.**

The "edge case" (rare case) reaches half of all shoppers. The same sum at p99.9 is 1 − 0.999 to the power 70, about **6.8%**. Suppose you want 99% of 70-call sessions to have no slow call.

Then each call must be fast at about the **p99.986** level, because 0.99986 to the power 70 is about 0.99.

It gets worse when a page sends calls at the same time (in parallel). The page waits for the slowest one, so the slowest calls decide the page time.

**How to prove it:** do not guess that calls are independent. Measure sessions directly. Application Insights (Azure's app monitoring tool) stores a `SessionId` on each request in the `AppRequests` table. So you can count the sessions that had a slow call:

```kusto
// Share of sessions with at least one call of 1.8 s or more
AppRequests
| where TimeGenerated > ago(1d) and AppRoleName == "product-api"
| summarize slow = countif(DurationMs >= 1800), calls = count() by SessionId
| where calls >= 20
| summarize pctSessionsHit = 100.0 * countif(slow > 0) / count()
```

The result may be well below 50%. That means slow calls are grouping on a small set of sessions. Find out which ones (device, region, basket size, pod). A pod is one running copy of the app.

**2. Production architectural fix**

1. **Report what a whole session feels first.** The main number becomes "share of sessions in which every call finished under 1 s" (an illustrative limit). Show p50, p99 and p99.9 per call next to it. Remove the average from the main report. Keep it only for cost and capacity sums.
2. **Target the percentile that the session sums need.** For a call made 70 times per visit, p99 is something most visits will hit. Hold the product API to at least p99.9. Track the session SLI as the real goal. An **SLI** (service level indicator) is the measured number. An **SLO** (service level objective) is the target you set for it.
3. **Make fewer calls.** A backend-for-frontend is one API built for what the page needs. It returns the product, price and stock in one response. Then one call can hit the slow tail (the slowest calls), not several. Going from 70 calls to 30 changes the "at least one slow call" share from about 50% to about 26% (1 − 0.99 to the power 30). You get this with no work on the slow calls.
4. **Then make the slow tail faster.** Break down the slowest 1% by pod, dependency (another service you call) and payload (data size). Common causes are:
   - garbage-collection pauses (the runtime stops to free memory)
   - cold cache entries (data not yet in the cache)
   - one slow downstream service (a service you call)

   For idempotent reads (safe to repeat), you can use a hedged request. You send a second copy after some time, for example the p95 time. This can cut the slow tail for a small extra load.
5. **Guardrail.** Alert on the session SLI's error budget (the allowed share of bad results), not on average latency.

**3. Key trade-offs**

- **p99.9 needs a lot of traffic.** You need thousands of calls in each time window for a stable number. Quiet endpoints will jump around.
- **Fewer, larger calls** mean a backend-for-frontend that someone must own. Also, one slow part now delays the whole bigger response.
- **Hedging** adds load (often a few per cent). Never use it for writes.

**Where this stops working:** the 50% figure assumes calls are independent. Maybe slowness hits only a few users (one region, very large baskets). Then fewer sessions are hit, but those are hit again and again. You then need to split users into groups, not use one percentile.

**Edge cases and exceptions:**

- **Sampling changes the count.** Sampling means you store only some telemetry (monitoring data). Then each stored row stands for `ItemCount` requests. Parts of a session may be missing. Use full counts for the session SLI, or weight by `ItemCount`.
- **Background calls do not hurt.** A slow prefetch (loading ahead) that the shopper never waits for should not count. Tag each call as blocking or background. Work out the session SLI from blocking calls only.

#### Follow-up question and quick answer

> **Follow-up:** The product owner asks for one number for the three-monthly review. Which number do you give?
>
> **Quick answer:** The share of shopping sessions in which every blocking call finished under the agreed limit, shown week by week. It matches what a shopper felt. It improves when the slow tail shrinks or when the page makes fewer calls.

> 🔗 **Go deeper:** [Why averages lie: a worked example](#sre-slos/h-why-averages-lie-a-worked-example) · [Q192. Eighty-shard fan-out turns p99 into p50](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50) · [Q428. Fast API calls but four percent slow journeys](#perf-m09/h-q428-fast-api-calls-but-four-percent-slow-journeys)

### Q314. Averaging pod p99s hides a 600 ms tail

> **Scenario.** A payments API runs on 40 pods, and its dashboard shows p99 as the average of each pod's own p99: 150 ms. After a customer complaint, an engineer works out p99 from all requests together and gets 600 ms. Two pods on a faulty node serve 5% of traffic, and a fifth of their requests take longer than 600 ms. Why can percentiles not be averaged, and how should the dashboard calculate them?

> **The idea:** A percentile is a position in a sorted list of requests. You must work it out from all requests together, not by averaging.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the dashboard takes forty "worst 1%" numbers, one from each server, and averages them. Two sick servers cause most of the slow payments. But in the average they are only two numbers out of forty. Customers feel the slowest 600 ms. The dashboard shows 150 ms, so nobody worries.

**The everyday analogy:** a company has 40 bakeries. Each shop reports its "longest queue of the day", and head office averages them. Two shops next to a broken railway station have huge queues. But mixed with 38 quiet shops, the problem disappears. Ask a different question: "how long did the slowest 1% of all customers wait?" Then the two shops make up the answer. Where the analogy fails: bakery queues stay in one place and you can see them. A pod's slow calls depend on what the load balancer sends it. So the problem can move between pods within minutes.

#### Architectural answer

**1. Root cause / core challenge**

A p99 is a **rank** (a position in a sorted list). It is the value that 99% of one set of requests beat. Each pod's p99 describes only that pod's requests. Averaging 40 of them has two problems:

- It gives every pod the same weight, however much traffic it serves.
- It treats a rank like a quantity you can add. Prometheus (a metrics tool) warns in its own guide that averaging percentiles gives results with no statistical meaning.

Here is the sum with the scenario's numbers, using 100,000 requests as an example:

1. The sick pods serve 5%: 5,000 requests.
2. A fifth of those take over 600 ms: 1,000 requests.
3. 1,000 of 100,000 is **1%**. So the slowest 1% of all requests is made only of these. The true p99 is about **600 ms**.

Now the wrong way, with illustrative numbers. Say the 38 healthy pods show a p99 of 120 ms, and the 2 bad pods show 900 ms. The average is (38 × 120 + 2 × 900) / 40 = (4,560 + 1,800) / 40, about **159 ms**.

The dashboard's 150 ms is exactly this kind of number.

**How to prove it:** work out p99 over all requests from raw telemetry. Then work it out per pod, and show each pod's share of traffic next to its p99. The two bad pods are easy to see in both.

**2. Production architectural fix**

1. **Reduce the damage now.** Cordon the sick node (server): stop new pods going there. Then drain it, so its pods move to healthy nodes. Check that the overall p99 drops.
2. **Work out the percentile from all the data together.** There are three correct ways:
   - **Raw events:** `percentile(DurationMs, 99)` over all requests. Kusto (Azure's query language) returns an estimate using the T-Digest method (a small summary of how values are spread).
   - **Histograms with shared buckets:** a histogram counts requests in latency ranges (buckets). Every pod uses the same ranges. You add the counts across pods and read p99 from the total. You can add counts correctly. You cannot add percentiles.
   - **Mergeable digests:** make a `tdigest()` per pod in Kusto. Then use `tdigest_merge()` and `percentile_tdigest()`. This gives a correct p99 for all pods from the per-pod summaries.

```kusto
// Fleet p99 from per-pod digests, next to the wrong average
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "payments-api"
| summarize d = tdigest(DurationMs), p99 = percentile(DurationMs, 99),
            n = count() by AppRoleInstance
| summarize fleetP99 = percentile_tdigest(tdigest_merge(d), 99),
            wrongAvgP99 = avg(p99), pods = count()
```

3. **Add a "worst pods" panel.** Show the five pods with the highest p99, with their share of traffic. Then you can see a sick node in seconds.
4. **Guardrail.** Do not allow averaged percentiles in the dashboard standard. Use histogram metrics, not percentiles already worked out per pod. Prometheus-style summaries (that kind of metric) cannot be combined at all. Also turn on outlier ejection in the load balancer or mesh (the layer that routes calls between services). It sends less traffic to a slow pod.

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
| Raw events | Best | Many logs and costly queries when traffic is high |
| Shared-bucket histograms | Limited by bucket width | Cheap. You must choose the buckets well |
| Merged digests | Good, with a small error for the highest percentiles | Needs a query tool that supports them |

**Where this stops working:** if you sample telemetry heavily, you may keep too few of the rare slow requests. Then even a correctly combined p99 is wrong. Keep unsampled histograms for latency SLIs.

**Edge cases and exceptions:**

- **Different bucket ranges per pod.** If one deployment uses other bucket limits, the added counts no longer match. Set one bucket layout per metric in the shared library.
- **Pods that restart in the time window.** A pod that lived two minutes has very little data and a strange p99. Per-pod panels should hide pods with too few requests.
- **Sampled rows.** Use `percentilesw(DurationMs, ItemCount, 99)`. Then each row counts for all the requests it stands for.

#### Follow-up question and quick answer

> **Follow-up:** Can you average the p50 values across pods, at least?
>
> **Quick answer:** No, for the same reason. A median (p50, the middle value) is also a rank. You can average means only if you weight them by request count. For any percentile, combine the counts or the raw data, never the results.

> 🔗 **Go deeper:** [Computing percentiles honestly: histograms and bucket boundaries](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries) · [Q173. Five tools and no comparable percentiles](#perf-m04/h-q173-five-tools-and-no-comparable-percentiles)

### Q315. Bimodal feed latency the average describes nobody

> **Scenario.** A social app's feed API reports an average delay of 300 ms, with an alert above 400 ms. In fact, 85% of requests are cache hits served in about 40 ms, and 15% are misses that take about 1.8 s. So almost no request takes about 300 ms. Last week the miss rate rose to 20% and the alert stayed silent. What should the team chart and alert on instead, and what is the average hiding?

> **The idea:** If requests form a fast group and a slow group, the average describes neither. Show the spread, or split the two groups.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the feed is either very fast or very slow, with almost nothing in between. The average of the two is 300 ms, a speed no user ever gets. Then more users started getting the slow version. The average went up, but not enough to set off the alert.

**The everyday analogy:** at a railway station, you get either the 4-minute metro or the 60-minute late express train. The board shows an "average wait" of 12 minutes. Nobody on the platform has ever waited 12 minutes. When more express trains are late, the average rises a little. But many more passengers stand in the cold for an hour. Where the analogy fails: passengers know which train they are waiting for. Your users cannot tell a cache miss from a broken app, so they just leave.

#### Architectural answer

**1. Root cause / core challenge**

The results are **bimodal**: they form two separate groups, one for cache hits and one for misses. A **cache hit** means the answer was already stored nearby. A **miss** means it had to be built from the original data. The average of two groups falls in the empty space between them.

The sums, step by step:

1. With 15% misses: 0.85 × 40 + 0.15 × 1,800 = 34 + 270 = **304 ms**.
2. With 20% misses: 0.80 × 40 + 0.20 × 1,800 = 32 + 360 = **392 ms**. This is still under the 400 ms alert.
3. The alert fires only when 40 + 1,760 × miss rate goes over 400. That happens when the miss rate goes over about **20.5%**.

So the "latency alert" is really an alarm for "miss rate above 20.5%", with the wrong name. It missed a one-third rise in slow requests (from 15% to 20% of users waiting 1.8 s). It would also miss slower misses if hits got a little faster at the same time.

**What the average hides:** how many users are in the slow group, and how slow that group is. These are two separate numbers with two separate causes (how well the cache works, and how long a miss takes).

**How to prove it:** draw a latency **histogram** or **heatmap**. A heatmap shows clock time on one axis and latency ranges on the other, with colour for the count. Two bright lines at 40 ms and 1.8 s appear at once. The upper line got thicker last week.

**2. Production architectural fix**

1. **Show the whole spread, not one number.** Draw a heatmap of feed latency, plus p50, p95 and p99 lines. With 15% misses, p50 is about 40 ms, and p95 and p99 are in the 1.8 s group. When the miss rate changes, p90 jumps between the two groups. That is a clear signal.
2. **Split by result.** Record hit or miss on each request (a custom field such as `cache=hit|miss`). Draw hit ratio and miss p95 as two lines. Now you know which cause changed.

```kusto
// shape only - check the current docs; assumes a "cache" custom property
AppRequests
| where TimeGenerated > ago(7d) and Name == "GET /feed"
| extend cache = tostring(Properties["cache"])
| summarize n = count(), p95 = percentile(DurationMs, 95)
    by cache, bin(TimeGenerated, 1h)
```

3. **Alert on a "good request" SLI.** Say "good" means a feed request served in under 500 ms (illustrative). With 15% misses, about 85% are good. With 20%, 80% are good. Set an SLO such as 85% good. Alert on how fast the error budget (the allowed share of bad requests) is used up. Last week used it at about 1.3 times the allowed rate (20% bad against 15% allowed). That would have fired a slow-burn alert (an alert for slow, steady damage).
4. **Make the slow group faster.** A 1.8 s miss is the real problem. You can:
   - build feeds in advance for active users
   - show an old (stale) feed while a new one loads in the background
   - find why the miss rate rose. It may be a change to TTL (how long an entry is kept), a full cache removing entries, or a new feed type

**3. Key trade-offs**

- **"Good request" SLIs** need you to decide what "good" is first. This forces a talk with the product team. That is useful, not a cost.
- **Labels per result** create more metric series. Keep the label to two or three values.
- **Building feeds in advance** uses compute and storage for users who may not open the app.

**Where this stops working:** if the results form one smooth group, a percentile line is enough and the heatmap adds little. The split matters when there are different paths (hit and miss, cold and warm, region A and B).

**Edge cases and exceptions:**

- **Partial hits.** A feed made from 20 cached items and 2 fetched ones is not a pure hit or miss. Record the number of misses per request, not yes or no.
- **Errors that return fast.** A miss may time out and return an empty feed in 50 ms. On a latency chart it looks like a hit. Count empty or reduced responses as bad in the SLI.
- **Day and night.** At night fewer users are active, so caches are colder and more requests miss. Compare the same hours, not the daily average.

#### Follow-up question and quick answer

> **Follow-up:** The product team asks: "only" 5% more requests missed. Why did the average go from 304 to 392 ms?
>
> **Quick answer:** Each extra miss takes about 1.76 s longer than a hit. So 5% more misses adds about 0.05 × 1,760 = 88 ms to the average. The average changes with the miss rate times the extra time of a miss. That is why you watch both separately.

> 🔗 **Go deeper:** [The latency SLI is a threshold, not an average](#sre-slos/h-the-latency-sli-is-a-threshold-not-an-average) · [1. Why cache: the numbers](#sd-caching/h-1-why-cache-the-numbers)

### Q316. Monthly p95 SLA hides the payroll-hour peak

> **Scenario.** A business bank promises company clients a p95 API reply under 500 ms, measured over each calendar month. The monthly figure is 210 ms. Its biggest client sends payroll files in a two-hour window on the last working day, about 3% of the month's calls. In that window p95 reaches 2.8 s, and the client threatens to use the SLA. Why does a monthly window hide the peak, and how would you redefine the measure in the next contract?

> **The idea:** A long measurement window mixes the busy hour with many quiet ones. The peak then disappears from the number.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank promises fast responses, measured over the whole month, and it easily meets that promise. But the client's two most important hours, on payroll day, are slow. The contract measures the wrong thing. So the bank follows the contract but may still lose the client.

**The everyday analogy:** a wedding caterer promises that 95% of dishes all month will reach the table within 15 minutes. Hundreds of quiet weekday lunches go perfectly. Then at one big wedding on Saturday, every course takes 45 minutes. The monthly number still looks excellent, and the bride is still very angry. Where the analogy fails: the caterer knows the wedding date months ahead. A bank often does too, because payroll is on a calendar. So ignoring the busy time is even harder to defend.

#### Architectural answer

**1. Root cause / core challenge**

An **SLA** (service level agreement) is a promise in a contract, with penalties if it is broken. An SLO is the internal target behind it. The **measurement window** is the time period used to work out the percentile. A long window mixes the busy time with hundreds of quiet hours.

The sum shows that a monthly window cannot see this busy time at all. Use 1,000,000 calls a month (illustrative):

1. The payroll window has 3% of them: **30,000 calls**.
2. A monthly p95 allows 5% of calls to be slow: **50,000 calls**.
3. Say **every** payroll call took 2.8 s. That is only 30,000 slow calls. This is fewer than the 50,000 that p95 ignores.
4. So the monthly p95 comes from the other 97% of calls: about 210 ms.

The window could fail completely and the SLA would still pass. This is called dilution (a small problem gets lost in a large total). The measure cannot see any problem shorter than about 5% of the month. That is roughly 36 hours, if traffic is spread evenly.

**How to prove it:** work out the client's p95 per hour for the last six months. The last-working-day hours will stand out each month. You will also see any other problems the monthly number hid.

**2. Production architectural fix**

1. **Fix this month's busy time first.** You know when it comes, so add capacity before the window. For example, use a KEDA Cron scaler (a tool that scales on a timetable). It sets the number of replicas (copies) between a `start` and an `end` cron expression (time rule). Also make payroll file upload asynchronous. Accept the file, confirm at once, process it in the background and report the status.
2. **Base the SLI on short windows.** Propose this for the next contract:
   - **Per client, per hour:** look at each clock hour with at least a minimum number of calls (say 500, illustrative). In that hour, at least 95% of the client's calls must finish under 500 ms.
   - **A budget of bad hours:** only a small number of failing hours are allowed each month, agreed with the client. So one bad hour can be seen and counted.
   - **A named critical window:** payroll and month-end windows get their own target. The client announces them in advance, with the expected volumes.
3. **Measure the whole file journey.** A payroll file is not just "an API call". Add a file-level SLI, such as "confirmed in under 5 s and fully processed within 30 minutes" (illustrative). This is what the client's treasurer (the person who manages their money) cares about.
4. **Make the client part of capacity planning.** The contract asks the client to forecast volume for critical windows. The bank reserves capacity for that forecast. Volume above the forecast gets an easier target.
5. **Set clear owners (governance).** The transaction banking product team owns the SLA wording. SRE (site reliability engineering, the team that keeps services healthy) owns the SLI definition and data. Legal and commercial teams approve it. Success means fewer client complaints raised to managers and fewer bad hours. Report both in a monthly client service review.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Hourly windows | Busy times become visible and part of the contract | More breaches (broken targets) to report. Needs spare capacity for busy hours |
| Minimum call count per window | Avoids false breaches in quiet hours | Wording is a bit more complex |
| Declared critical windows | Capacity matches real demand | Clients must forecast. Possible arguments about spikes they did not declare |

**Where this stops working:** some clients send very few calls (tens per hour). Then an hourly p95 is random noise. Use a count instead, such as "no more than N calls over 2 s per day".

**Edge cases and exceptions:**

- **Bank holidays move the window.** "Last working day" changes with holidays and differs between countries. Take the critical-window calendar from the payments calendar, not from a fixed date rule.
- **Client-side retries.** The client's system may retry calls that timed out. Then a slow hour also becomes a heavy hour. Count retries separately. The bank is then not punished twice, and the client can see its own retry storm (a flood of repeat calls).
- **Shared systems.** Other clients run payroll on the same day. The capacity plan must add up all declared windows, not look at each client alone.

#### Follow-up question and quick answer

> **Follow-up:** The commercial team fears paying a penalty for every bad hour if you use hourly windows. What do you say?
>
> **Quick answer:** Explain the real risk. Today the bank could lose a client over a measure it cannot defend. Give a budget of bad hours, and pay a credit only above that budget. Penalties stay limited, and both sides can see the busy time and commit to it.

> 🔗 **Go deeper:** [Request-based vs window-based SLIs](#sre-slos/h-request-based-vs-window-based-slis) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q317. Nine declined authorisations a second at p99.9

> **Scenario.** A card company's authorisation service handles 9,000 transactions a second at peak. Its p99 is 90 ms, well within target. But its p99.9 is 1.2 s, and the processor refuses any reply slower than 1 s. The team says 0.1% is just noise. How many customers a second, and an hour, does this slow tail turn into refused payments at peak? Which percentile should this service be held to?

> **The idea:** A small percentage of a large volume is many real customers. Choose the percentile from the deadline and the traffic.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when you tap your card, the bank has less than a second to say yes. Almost every answer is quick. But one in a thousand is too slow, and a slow answer counts as "no". At this bank's volume, that is thousands of embarrassed customers at shop tills every hour.

**The everyday analogy:** a stadium has entry gates that lock if a ticket takes more than a second to scan. Nearly every ticket scans at once, so the operator says lock-outs are rare. But tens of thousands of fans arrive together. So there is a steady line of people stuck at the gate, arguing with staff. Where the analogy fails: a locked-out fan can try again in seconds. A declined card often ends the sale. A second try may also be declined, or marked as suspicious.

#### Architectural answer

**1. Root cause / core challenge**

**Authorisation** is the card issuer's (your bank's) yes-or-no answer to a payment. It goes back through the **processor**. The processor is the company in the middle that carries the request and applies the 1 s time limit. p99.9 = 1.2 s means at least 0.1% of transactions take 1.2 s or longer. All of them are past the 1 s limit.

At the busiest time, step by step:

1. 0.1% of 9,000 a second = 9,000 × 0.001 = **at least 9 declines a second**.
2. Per hour: 9 × 3,600 = **at least 32,400 declined customers**.
3. We say "at least" because transactions between 1.0 and 1.2 s are declined too. The p99.9 alone does not tell you how many there are.

Why it is wrong to call this "noise" (unimportant): the **hard deadline** (the fixed time limit) decides which percentile matters, not habit. p99 = 90 ms describes the 99th customer in a hundred. The deadline affects the 1,000th. At this volume, every 0.01% of transactions is 0.9 customers a second, about **3,240 an hour**.

Very slow requests like these usually have a clear cause:

- garbage-collection pauses (the runtime stops to free memory)
- a wait for a lock on a busy account
- a connection that has to be opened again
- a slow dependency, such as fraud scoring, with no timeout of its own

**How to prove it:** count directly. Do not guess from percentiles. Count responses slower than 1 s per minute, using server spans (timed records of each step). Compare the count with the processor's reports of declines caused by timeouts. Then break down the slow ones by dependency span to find what they have in common.

**2. Production architectural fix**

1. **Measure against the deadline.** Use this SLI: "share of authorisations answered within 800 ms". This is an internal deadline that leaves time for the network. Set a target such as 99.99% (illustrative). At 9,000 a second, that still allows 0.9 a second to be late. So discuss the target with the business as a number of declined customers, not as a percentage.
2. **Pass the deadline along.** Each internal call gets the time that is left, not a fixed timeout. If fraud scoring has not answered by, say, 600 ms (illustrative), the service stops waiting.
3. **Have a backup decision ready.** Sometimes a dependency misses its share of the time. Then decide with simpler rules. For example, approve small payments from good customers within a limit, and decline risky ones. This is a business risk decision. The fraud and credit teams must approve it.
4. **Fix the causes found in the traces (records of each request's path).**
   - tune garbage collection
   - keep connections open and ready in pools
   - remove live calls whose results can be worked out in advance
   - reduce locking on busy accounts
5. **Guardrail.** Alert on the number of late responses per minute. Add p99.9 and p99.99 to the dashboard. At 9,000 a second, p99.99 has about 54 samples above it every minute, so you can measure it.

**3. Key trade-offs**

- **Backup decisions** reduce declines, but some payments get fewer checks. Compare the fraud loss with lost sales and harm to customers.
- **Tight internal deadlines** mean some slow but correct answers are thrown away and replaced by the backup decision.
- **Fixing the slowest requests is costly work** for 0.1% of traffic. But at this volume, that 0.1% is all of the complaints.

**Where this stops working:** maybe the slow 0.1% are slow because another system, such as the core ledger (main account records), is really overloaded at busy times. Then deadlines and backups only move the problem. You need more capacity or a design change in that system.

**Edge cases and exceptions:**

- **Retries make it worse.** A declined customer often taps again. Many retries in a slow minute add even more load. Spot repeat tries from the same card within seconds, and count them as one customer.
- **Quiet times behave differently.** At 500 transactions a second, p99.9 is based on only 30 samples a minute, so it jumps around. Alert on counts, with a minimum traffic level.
- **Clock differences.** The processor's clock and yours may not agree. Your "under 1 s" may be their "over 1 s". Compare with their reported timeouts, not only your own spans.

#### Follow-up question and quick answer

> **Follow-up:** The team says nobody can engineer for p99.99. What do you answer?
>
> **Quick answer:** Do not design for a percentile. Design for the deadline. Pass the deadline along and have a backup decision. Then the service answers by 800 ms even if a dependency did not. The design itself limits how slow a request can be.

> 🔗 **Go deeper:** [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills) · [The cost of each extra nine](#sre-slos/h-the-cost-of-each-extra-nine)

### Q318. Mean latency KPI improves while complaints double

> **Scenario.** A social media group's board tracks one KPI (key measure): mean API reply time across 600 services. It improved 25% this year. Meanwhile, median feed load time got a fifth slower, and app-store complaints about slowness doubled. Most of the gain came from a new "I am online" signal that replies in 4 ms and is now 40% of all calls. Why did the KPI improve while users suffered, and what would you show the board instead?

> **The idea:** A mean across all calls changes when the mix of calls changes. It can improve while the things users wait for get worse.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the board's speed score got better because a new, very fast background call is now almost half of all traffic. Real user actions, such as opening the feed, got slower. The score measures what the servers do most often, not what users wait for.

**The everyday analogy:** a hospital pharmacy reports its average wait per customer. It starts to count everyone who drops off a paper prescription and leaves in ten seconds. The average wait is cut in half. But patients waiting for their medicines sit longer than before. Where the analogy fails: dropping off paper still involves a person. A heartbeat is one machine talking to another, and no user notices it at all.

#### Architectural answer

**1. Root cause / core challenge**

A **KPI** (key performance indicator) is the number leaders use to make decisions. This one is a **mean across all calls**. So every call counts the same.

It may be a feed load that a person waits for. Or it may be a **presence heartbeat** (a tiny "I'm online" message the app sends every few seconds). When the mix of calls changes, the mean changes even if no call gets faster. This is called a **mix shift**.

Here it is with illustrative numbers:

1. Say last year's mean was 200 ms.
2. A 25% improvement makes this year's mean 150 ms.
3. Heartbeats are 40% of calls at 4 ms. They add 0.4 × 4 = 1.6 ms.
4. The other 60% must add 150 − 1.6 = 148.4 ms. So their own mean is 148.4 ÷ 0.6, about **247 ms**.
5. Going from 200 to 247 ms is about **24% slower** for everything except the heartbeat.

This matches what users say. Feed load got a fifth slower while the KPI "improved" by a quarter. The heartbeat added many cheap calls. It did not remove any slowness.

There is a second problem. A mean measured on the server cannot see time on the device, on mobile networks or in drawing the screen. That is where users feel "slow".

**How to prove it:** work out the KPI again without machine-to-machine calls. Also work it out by user journey. Draw the share of each call type over the year. The heartbeat line goes up as the KPI goes down.

**2. Production architectural fix**

1. **Replace the board's KPI with what users experience.** Choose four or five **critical user journeys**. A journey is a task a person completes, such as "open feed", "post a photo", "send a message" or "start a video". For each, report the **share of journeys that finish under a time limit**, measured on the device. Also show the p75 and p95 trend.
2. **Show one combined score and its parts.** The board sees one "good experience" score. It combines the journey shares, with more weight for journeys users do more often. The five lines appear below it. Add app-store complaints about slowness per million sessions as an outside check.
3. **Keep service numbers inside engineering.** p99 and error rates per service stay on team dashboards and SLOs. They feed into the story, but they are not the board's story.
4. **Set rules for what counts.** Background, health-check and heartbeat calls are never part of experience measures. Every service library marks them with a tag.
5. **Set owners and do it in steps.** The CTO and the chief product officer both own the journey definitions. A group of journey owners (an SLO council) reviews them every quarter.
   - Step 1 (one quarter): measure the five journeys in the main apps with real-user monitoring (timing from real users' devices).
   - Step 2: show the old and new KPIs side by side at two board meetings, so the board learns why they differ.
   - Step 3: stop using the mean.

   Success means the new score follows the same trend as complaints and user retention (users staying).

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Journey measures from the device | Measures what users feel | Work on the app code libraries (SDK). Needs a consent and privacy review |
| Few journeys | The board can follow it | Some teams' work is not visible to the board |
| Shares under a time limit | Easy to explain ("92% of feed loads were fast") | The limits need product agreement and regular review |

**Where this stops working:** if the product changes a lot (for example, a new main screen such as short video), the chosen journeys no longer describe users. Review the journey list when the product changes.

**Edge cases and exceptions:**

- **Fast failures look good.** A journey that shows an error in 200 ms is fast but bad. Count failed and abandoned (given up) journeys as not good.
- **The device mix changes.** If many new users have older phones, journey times go up with no code change. Split results by device type before you blame a team.
- **Gaming the limit.** Teams can tune just under the line. Show p75 and p95 as well as the share. Then work that goes beyond the line still counts.

#### Follow-up question and quick answer

> **Follow-up:** A director asks whether to remove the heartbeat, because it is 40% of calls. What do you say?
>
> **Quick answer:** That is a question about cost and battery, not latency. Check how much gateway CPU and phone battery it uses. See if a longer gap between heartbeats, or a push channel (the server sends when needed), would work. It should not be in an experience KPI either way.

> 🔗 **Go deeper:** [Q360. Heartbeats burn 40 percent of gateway CPU](#perf-m08/h-q360-heartbeats-burn-40-percent-of-gateway-cpu) · [Q188. Fast servers and slow first frames](#perf-m04/h-q188-fast-servers-and-slow-first-frames) · [Choosing SLO targets](#sre-slos/h-choosing-slo-targets)

### Q319. Best customers live in the latency tail

> **Scenario.** A grocery group meets its target of p95 page time under 1 s on 98% of days. Splitting the data shows the slow requests are not random. Customers with more than 60 items in the basket bring 35% of sales. They see p95 above 3 s on basket and checkout pages, because delay grows with basket size. How should the company's speed targets split delay by group, and how do you decide which groups get their own target?

> **The idea:** One overall percentile can hide a small group that is always slow. Split the measure by groups that matter.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the website is fast for most shoppers, so the overall target is met. But a family doing a big weekly shop waits three seconds or more every time they open their basket. These customers spend the most. The overall number hides them because there are fewer of them than quick shoppers.

**The everyday analogy:** at Diwali (a festival), a post office serves hundreds of people, and each posts one card in a minute. A few small traders post 60 parcels each and wait a long time, because every parcel is weighed separately. The sign "average customer served in a minute" is still true. But the traders, who pay most of the money, are very angry. Where the analogy fails: a post office can open a parcel counter. Online, the fix is usually to stop weighing each parcel separately, not to add a queue.

#### Architectural answer

**1. Root cause / core challenge**

**Segmentation** means working out the same measure separately for groups of users or requests. With one p95 for everyone, a group smaller than 5% of traffic can be completely slow and p95 does not move.

Step by step, with illustrative shares:

1. Say big-basket shoppers make 4% of page views. They visit less often but spend more.
2. Even if all their basket and checkout views took over 3 s, that is 4% of views. It is under the 5% that p95 ignores.
3. So the overall p95 stays under 1 s. But the shoppers who bring **35% of revenue** get the worst experience.

The cause is **latency that grows with input size**. As an illustration, say pricing and promotion rules take about 40 ms per line, one line at a time. Then 60 lines × 40 ms = 2.4 s.

Add a 0.6 s base and you get 3 s. A 10-item basket costs 0.4 + 0.6 = 1 s.

**How to prove it:** draw p95 against basket size groups (1-20, 21-40, 41-60, 61+). If the line goes up in steps, each item adds cost. A trace of a 60-item basket shows the same span repeated for every line.

**2. Production architectural fix**

1. **Fix the cost per item.** Price the whole basket and check promotions in one batched call. Work out again only the lines that changed. Keep promotion rules cached inside the process. The goal is that basket latency stays flat when the basket grows.
2. **Split by things that predict experience and value.** The company standard lists the allowed ways to split: journey (basket, checkout, search), size group, device type, region and channel. Never split by individual customer ID.
3. **Use four tests to decide which groups get their own target:**
   - **Value:** the group brings a large share of revenue, or it is strategically important (35% clearly passes).
   - **Different behaviour:** its latency is always different from the total, and you can find the cause.
   - **Volume:** there are enough events in each window for a stable percentile. As a simple rule, at least a few hundred events per window for p95.
   - **Ownership:** one team can act on it.
4. **Add a view weighted by revenue.** Kusto's `percentilesw()` gives each request a weight. Weight by basket value. The result is "p95 per unit of revenue", so big baskets count in the right proportion.
5. **Set owners (governance).** A group from digital product, engineering and commercial (an SLO council) approves group targets each quarter. Allow only a few per journey, so the list does not grow too large. Success means big-basket p95 is under target. Also track conversion (visits that end in a purchase) and abandoned baskets for that group.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Group targets | Protects valuable groups | More SLOs to own. More metric cardinality (number of series) and cost |
| Weighting by revenue | Latency matches business value | It can look like small shoppers matter less. Explain it |
| Targets per basket size | Honest about bigger work | Teams may accept "big is slow" instead of fixing it |

**Where this stops working:** a very small group (a few dozen events an hour) cannot give a stable percentile, so its target is noise. Count slow events per day instead, or use a longer window.

**Edge cases and exceptions:**

- **Basket size changes.** A basket grows during a session. Tag each request with the size at that moment, not the final size.
- **Growing cardinality.** Each new way to split multiplies the number of metric series. Use size groups, not exact item counts, to keep it limited.
- **Fairness questions.** Faster service for valuable customers can raise concerns. This target stops them being slower than others. It does not make others wait.

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the overall target stricter, at p99?
>
> **Quick answer:** p99 would catch big baskets only if they are more than 1% of views. It would still not say which group suffers or why. A group target names the group, the cause and the owner.

> 🔗 **Go deeper:** [SLI design: good events over valid events](#sre-slos/h-sli-design-good-events-over-valid-events) · [Q391. Green fleet p99 hides 140 suffering merchants](#perf-m08/h-q391-green-fleet-p99-hides-140-suffering-merchants)

### Q320. Histogram buckets freeze p99 at exactly 1 second

> **Scenario.** A messaging app's chat-history API has reported a p99 of exactly 1,000 ms for six weeks. Its measuring library counts delays in buckets (ranges) with edges at 250, 500, 1,000 and 2,500 ms. The dashboard shows the top edge of the bucket that holds the percentile. Traces show the real p99 has slowly moved from 520 ms to 980 ms in that time. Why did the dashboard hide this, and how would you choose bucket edges for this service?

> **The idea:** A histogram only counts requests in ranges. It can't show detail that falls inside one wide range.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the metrics system does not know each request's exact time. It only knows which range the time fell into. The range from half a second to one second was very wide. So a p99 of 520 ms and one of 980 ms looked the same. The slowest requests got almost twice as slow, and the chart stayed flat.

**The everyday analogy:** a lift display shows only floors 0, 5, 10 and 25. Anywhere from floor 6 to floor 10, it says "10". You could climb from 6 to 10 over six weeks and the display would never change. Where the analogy fails: a lift is in one place at a time. A histogram describes thousands of requests. So the fix is more floors where most people are, not more floors everywhere.

#### Architectural answer

**1. Root cause / core challenge**

A **histogram metric** does not store each request's time. It stores a **count per bucket**. A bucket is a range of latencies between two **boundaries** (limits). To report p99, you find the bucket that holds the request at the 99th percentile, then pick a value inside it.

Here the buckets are 0-250, 250-500, 500-1,000 and 1,000-2,500 ms:

1. Six weeks ago the real p99 was 520 ms. It was inside 500-1,000, and was shown as **1,000**.
2. Today it is 980 ms. It is still inside 500-1,000, and is shown as **1,000**.
3. Any p99 from 501 to 1,000 ms shows the same number. The error can be up to 500 ms, the full width of the bucket.

Some tools use interpolation (they assume requests are spread evenly inside the bucket). This is still only a guess. Prometheus's guide says the error can be as large as the width of the bucket that holds the percentile. A p99 that sits exactly on a boundary for weeks is a warning sign.

The bigger mistake is that nobody looked at where this service's latency is before choosing buckets. Here it is between about 100 ms and 1.5 s, and the important part is 400-1,000 ms.

**How to prove it:** compare the histogram's p99 with p99 worked out from raw trace or log times for the same periods. Say the histogram stays flat at 1,000 for six weeks while the raw line rises from 520 to 980. That proves it.

**2. Production architectural fix**

1. **Put a boundary exactly on each limit you care about.** If the SLO is "99% under 800 ms" (illustrative), 800 must be a boundary. Then the count of good requests is exact, with no guessing.
2. **Make boundaries grow by a ratio where the data is.** Make each boundary about 1.25 to 1.5 times the one before. This gives a similar error, in percent, everywhere. For this service, for example: 50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900, 1,000, 1,250, 1,500, 2,000, 2,500, 5,000 ms. That is 17 buckets, about four times as many as now, with 100 ms detail across the important range.
3. **Or use exponential histograms.** The OpenTelemetry (a monitoring standard) metrics spec defines a Base2 Exponential Bucket Histogram. It chooses fine buckets and scales them automatically (default maximum 160 buckets per sign, maximum scale 20). Before you rely on it, check that your SDK, collector and backend (metrics storage) all support it.
4. **Know the default.** The OpenTelemetry default boundaries are 0, 5, 10, 25, 50, 75, 100, 250, 500, 750, 1,000, 2,500, 5,000, 7,500 and 10,000 ms. Even these would split 500-1,000 at 750 ms. This team's own four buckets were less detailed than the default.
5. **Guardrail.** A weekly job compares histogram percentiles with percentiles from traces for the top APIs. An alert fires if any percentile sits on a boundary for more than a day.

**3. Key trade-offs**

- **More buckets cost more.** Each bucket is a separate time series (a line of metric data) for every label combination. 17 buckets times 20 routes times 3 regions is about 1,000 series. Keep labels few.
- **Changing boundaries breaks history.** You cannot compare old and new data. Run both side by side for a few weeks.
- **Exponential histograms** need support in every part of the pipeline, and they are harder to read by hand.

**Where this stops working:** the service's latency range may move a lot (for example, a new feature makes calls ten times slower). Then fixed buckets become out of date again. In that case exponential histograms are worth their extra complexity.

**Edge cases and exceptions:**

- **Wrong units.** Many libraries record seconds, not milliseconds. A boundary of "500" in a seconds histogram means 8 minutes. Check units in the library settings, not the dashboard label.
- **Overflow bucket.** All requests above the last boundary go into one bucket with no upper limit. If p99.9 is in there, you cannot estimate it at all. Make sure the top boundary is above your timeout.
- **Low traffic.** With a few hundred requests an hour, the p99 bucket may hold only a few requests. Look at counts, not only percentiles.

#### Follow-up question and quick answer

> **Follow-up:** Why not just work out p99 from traces and stop using histograms?
>
> **Quick answer:** Traces are usually sampled and costly to keep in full. So you lose exactly the rare slow requests. Histograms count every request cheaply. Well-chosen buckets give you every request and enough detail.

> 🔗 **Go deeper:** [1. .NET: put the SLO threshold on a bucket boundary](#sre-slos/h-1-net-put-the-slo-threshold-on-a-bucket-boundary) · [Q425. Feed p99 pinned at the top histogram bucket](#perf-m09/h-q425-feed-p99-pinned-at-the-top-histogram-bucket)

> **Mini-challenge:** A marketplace's search page sends each search to 20 index shards (slices of the index) at the same time. It waits for all of them before it shows the page. Each shard's dashboard shows a p50 of 40 ms and a p99 of 400 ms. The team reports "page p99: 400 ms", which is the average of the 20 shard p99s. They tell the product team that a typical search takes about 40 ms. Assume each shard is slow independently of the others. What share of searches wait for at least one shard's slow 1%? What is wrong with both claims?

<details><summary>Answer</summary>

A shard is one slice of the search index. The page sends to all of them at once and waits for the slowest. So you multiply the chances, as in [Q313](#perf-m07/h-q313-shoppers-meet-the-p99-on-every-visit):

1. Chance one shard is faster than its p99: 0.99.
2. Chance all 20 are: 0.99 to the power 20. 0.99 to the power 10 is about 0.904, and 0.904 squared is about 0.818.
3. So about **18% of searches** wait 400 ms or more. That is nearly one in five, not one in a hundred.

The first claim is wrong for two reasons. Averaging percentiles has no meaning ([Q314](#perf-m07/h-q314-averaging-pod-p99s-hides-a-600-ms-tail)). Also, a shard's p99 is only about the page's p82.

Say you want the page to go over 400 ms only 1% of the time. Then each shard needs to meet 400 ms at about p99.95 (0.9995 to the power 20 is about 0.99).

The second claim is also wrong. The page's middle value (median) is near each shard's p96 or p97, far above 40 ms.

The fix:

- report page p50 and p99 from a histogram measured at page level
- hold shards to p99.95
- reduce the number of shards you call at once, or hedge (send a second copy of) slow shard reads

</details>

## Little's law, utilisation and why queues explode (Q321–Q328)

### Q321. In-flight count exposes a hidden search queue

> **Scenario.** A marketplace's load balancer shows on average 4,200 requests in progress to the search service, at a steady 1,400 requests a second. The service's own logs say requests take 250 ms on average. Using Little's law, how long does an average request really spend in the system? Where could the missing time be hiding, and how would you prove it?

> **The idea:** Little's law links requests in progress, arrival rate and time. If they don't match, some waiting isn't being measured.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** two numbers that should match do not match. The load balancer sees far more searches "in progress" than a 250 ms service could have. So searches spend most of their time waiting in a place the service's own logs do not look. Shoppers feel the full wait, not the 250 ms.

**The everyday analogy:** a restaurant kitchen says every dish takes 15 minutes to cook. But the manager counts 135 diners inside at any moment, while 45 arrive per hour. That is three hours per diner. The kitchen's timer starts when the order reaches the cooks, not when the diner sat down. The missing time is at the door, at the bar and while orders wait their turn. Where the analogy fails: diners complain when they wait. Requests wait silently inside software buffers (holding areas), and nobody charts them unless you ask.

#### Architectural answer

**1. Root cause / core challenge**

**Little's law** works for any stable system (one where arrivals and departures are in balance). The average number of items inside (L) equals the arrival rate (λ, "lambda") times the average time each spends inside (W): **L = λ × W**.

It works for any queue or service and any spread of times. You must only measure all three at the same start and end points.

Step by step:

1. W = L ÷ λ = 4,200 ÷ 1,400 = **3 s** per request, seen from the load balancer.
2. The logs say 250 ms. So requests actually being worked on are 1,400 × 0.25 = **350**.
3. The other 4,200 − 350 = **3,850** requests are waiting. **2.75 s** of each request's time (92%) is spent somewhere the logs do not measure.

Here is where the time can hide, in the order I would check:

- **The metric itself.** The load balancer may count open connections, not active requests. Then idle keep-alive connections (kept open for reuse) make L too high. Check the definition first.
- **Before the app code.** Requests may wait in a queue in the ingress proxy (the front door). Connections may wait for the web server to accept them. Or requests wait for a free thread. **Thread-pool starvation** means all worker threads are blocked waiting on synchronous I/O, so new requests wait for a free one. It gives exactly this picture: low measured handler time and a huge in-flight count.
- **Before the log timer starts.** Authentication middleware (login checks), reading a large request body from a slow client, or a rate-limiter queue.
- **Missing requests.** If timeouts and cancelled requests are not logged, the slowest requests are missing from the 250 ms average.

**2. Production architectural fix**

1. **Prove it with Little's law at each layer.** Measure in-flight count and rate at each point: load balancer, ingress, web server, handler. For each layer, W = L ÷ λ. The layer where W jumps holds the queue.
2. **Read the web server's own queue metrics.** Kestrel (the .NET web server) publishes `kestrel.queued_connections` (connections waiting to start). It also publishes `kestrel.queued_requests` (HTTP/2 and HTTP/3 requests waiting to start). Add the runtime's thread-pool queue length and thread count.
3. **Record the arrival time.** Have the ingress add a request-start header. The app logs "now minus header" as queue time on every request. Now you measure queue time directly.
4. **Fix the cause you find:**
   - Thread starvation: make I/O asynchronous from start to end. As a short-term fix, raise the minimum thread count.
   - Too few pods for the work: add pods based on in-flight requests or queue time, not CPU.
   - No limit on entry: limit concurrent (at the same time) requests per pod, and reject quickly above the limit. Then waiting cannot grow to seconds without anyone seeing it.
5. **Guardrail.** Start measuring server-side duration at the edge (the first entry point). Alert when the load-balancer duration and the app duration differ by more than, say, 20% (illustrative).

```mermaid
flowchart LR
  LB["Load Balancer<br/>W = 3 s"] --> ING["Ingress queue"]
  ING --> ACC["Accept queue<br/>kestrel.queued_connections"]
  ACC --> TP["Thread-pool queue"]
  TP --> H["Handler<br/>logged: 250 ms"]
  H --> DS["Search index"]
```

**3. Key trade-offs**

- **Rejecting early** (limits on entry) turns hidden waiting into visible errors. Clients must retry with backoff (waiting longer each time) or show a friendly message.
- **Edge timestamps** need the clocks on the ingress and pods to agree. Use them for trends and differences, not for microsecond accuracy.
- **Adding pods** hides a starvation bug, and costs money. Fix the blocking code too.

**Where this stops working:** Little's law needs a stable system during the time you measure. In a fast rise in traffic, or while a backlog is clearing, L and λ are not in balance. The formula then gives a wrong average. Measure over steady minutes.

**Edge cases and exceptions:**

- **Streaming and long-poll requests** (held open until there is data). A few requests open for 60 s add a huge W. Separate them from normal search calls before you use the law.
- **Cancelled by the client.** A shopper who types another letter cancels the last search. If the server keeps working on it, L stays high for work nobody wants. Obey cancellation tokens (the signal to stop).
- **Retries counted twice.** Retried requests raise λ at the load balancer but may be logged once. Match the counts at each layer before you divide.

#### Follow-up question and quick answer

> **Follow-up:** The pods' CPU is only 40%. Does that not show it is not a capacity problem?
>
> **Quick answer:** No. Threads blocked on I/O use no CPU. So starvation looks idle on the CPU graph. Here the signs of saturation are queue time and thread-pool queue length, not CPU.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q221. Redis timeouts that are really thread-pool starvation](#perf-m05/h-q221-redis-timeouts-that-are-really-thread-pool-starvation) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q322. Sixteen small worker pools versus one shared pool

> **Scenario.** A bank sends outgoing payments through 16 separate queues, one per scheme and currency, each served by 4 workers. Each payment takes about 600 ms of worker time. Every worker group is 75% busy, and messages wait about 300 ms on average before a worker takes them. An architect suggests one shared group of 64 workers with the same total capacity. Why would sharing cut waiting sharply without adding capacity, and what separation would you lose?

> **The idea:** One large shared pool wastes less than many small ones. A free worker can take work from any queue.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank has sixteen small teams of four, each with its own queue. Often one team has a queue while the team next to it has nothing to do, because work cannot move between them. One big team serving one queue would almost never leave work waiting, with the same number of people. The catch is that one bad queue could then slow everyone down.

**The everyday analogy:** airport passport control has sixteen separate lines, one per flight, with four officers each. One line grows long while officers at the next desk have nobody to serve. Join them into one queue for all 64 desks and the wait almost disappears, with no extra officers. Where the analogy fails: officers check all travellers the same way. But payments to a scheme (a payment network) whose gateway has stopped can hold workers much longer. With one queue, that delay spreads to everybody.

#### Architectural answer

**1. Root cause / core challenge**

**Utilisation** is the share of time workers are busy. At 75%, each pool of 4 workers has on average 3 workers busy. From this you get the arrival rate per pool: 0.75 × 4 workers ÷ 0.6 s = **5 payments a second**. That is 80 a second in total.

The usual model is for random arrivals, random job times, c workers and one queue. It is called M/M/c, and the **Erlang C** formula solves it. It gives:

| Set-up | Chance a payment waits | Average wait |
|---|---|---|
| 16 pools of 4 at 75% | about 51% | about 306 ms |
| 1 pool of 64 at 75% | about 1.8% | under 1 ms |

The first row matches the 300 ms you see, so the model fits this system. Joining the pools cuts average waiting by more than **300 times**, with the same number of workers.

Why: in a small pool, a short burst on one queue finds all 4 workers busy, while workers in other pools are free. In a big pool, any free worker takes the burst. Big pools can run busier for the same wait. Small pools need a lot of spare capacity to keep waits short.

**How to prove it:** replay one day of real arrival times through a simulation of both designs. This is a few hundred lines of code, or a load-test tool. First check that the 16-pool result matches today's 300 ms. Then trust the 64-pool result.

**2. Production architectural fix**

1. **Share the pool, but with bulkheads.** A **bulkhead** is a limit that stops one part's trouble from spreading to the rest. Use one shared pool of 64. But limit each scheme to, say, 12 workers at once, and reserve 2 for each scheme (illustrative). You keep most of the gain, and no scheme can take everything.
2. **Put a timeout on every call to a scheme.** With sharing you lose some isolation (separation). Say one scheme's gateway slows from 0.6 s to 30 s. Little's law says it then needs 5 a second × 30 s = **150 workers**. In a fully shared pool it would take all 64 and stop every scheme. The per-scheme limit plus a timeout keeps the damage inside that scheme.
3. **Keep priority where it matters.** Instant payments have deadlines of a few seconds. They go ahead of bulk payments that only need to finish by the end of day. Use two priority levels inside the shared pool, not sixteen pools.
4. **Keep the order.** A scheme may need payments in order for each account. Then use an ordering key per account (message sessions), not one worker per queue.
5. **Guardrail.** Dashboards show waiting time, busy workers and timeouts per scheme. Alert when a scheme stays at its limit for more than a minute.

**3. Key trade-offs**

| Design | Waiting | Isolation |
|---|---|---|
| 16 pools of 4 | About 300 ms | Strong. One scheme's failure stays in its own pool |
| 1 pool with no limits | Under 1 ms | None. A stopped scheme blocks all |
| Shared pool with limits and reserves | Close to the single pool | Good. The damage is limited |

**Where this stops working:** one scheme's work may be very different, such as long batch files next to sub-second payments. Mixing them hurts the short jobs. Then split by job size, not by scheme.

**Edge cases and exceptions:**

- **Rush before cut-off.** Near a scheme's cut-off (deadline for the day), demand can go over its limit. Raise the limit for a short time on a schedule, not for ever.
- **Arrivals that are not random.** If payments arrive in large files, the M/M/c numbers look better than reality. Simulate with real arrival patterns.
- **Poison messages.** One broken payment retried again and again holds a worker. After a few tries, move it to a dead-letter queue (a queue for failed messages).

#### Follow-up question and quick answer

> **Follow-up:** The shared pool improves waiting a lot. So could you cut capacity instead?
>
> **Quick answer:** Yes, partly. With 56 workers (about 86% utilisation) this model gives an average wait of about 14 ms, and about one payment in five waits at all. But keep spare capacity for losing a zone or a scheme slowing down. Test the smaller pool with replayed traffic first.

> 🔗 **Go deeper:** [Q65. Fraud workers at 92 percent utilisation and a 2-second queue](#perf-m02/h-q65-fraud-workers-at-92-percent-utilisation-and-a-2-second-queue) · [Q384. One merchant drop slows 300 stores in a pool](#perf-m08/h-q384-one-merchant-drop-slows-300-stores-in-a-pool)

### Q323. Half-idle notification workers with 8-second waits

> **Scenario.** A social app's notification workers are on average 45% busy over each hour, yet p99 queue delay is 8 s. Per-second data shows why. Marketing campaigns and summary emails are all set for the hour and half hour, and for about ten seconds each time, work arrives at nearly twice capacity. Why does a half-idle system build a queue, and would you fix it with more capacity, by spreading the load, or both?

> **The idea:** An average over an hour hides short bursts. Work queues whenever it arrives faster than it can be done.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the workers have nothing to do more than half the time. But all the big jobs arrive together twice an hour. For ten seconds, twice as much work arrives as the workers can handle, and the extra waits. So someone's "your code is 123456" message waits behind a large marketing send.

**The everyday analogy:** the lifts in an office tower are idle most of the day. But at 08:59 everyone arrives for the 09:00 meeting and a queue fills the entrance hall. The lifts are "45% busy over the hour" and people are still late. Different start times would clear the hall without buying one new lift. Where the analogy fails: people can take the stairs. Messages have no other way to go, so they wait in the queue, urgent or not.

#### Architectural answer

**1. Root cause / core challenge**

An hourly average describes the whole hour, not the moments that matter. The workers can be 45% busy over an hour, and still be 100% busy with a growing queue for ten seconds, twice an hour.

Say the workers can handle C messages a second. Step by step:

1. During the burst (sudden rush), about 2C arrive each second and the workers finish C. So the **backlog (waiting messages) grows by C every second**.
2. After 10 s the backlog is 10C messages. That is **10 s of work**. A message that arrives at the end of the burst waits about 10 s.
3. After the burst, say normal arrivals are about 0.4C (illustrative). Then spare capacity is 0.6C a second. Clearing 10C takes 10 ÷ 0.6, about **17 s**.
4. So for about 27 s in every 30 minutes, messages wait from a few seconds up to 10 s. These messages are a few per cent of the total. That is why **p99 is about 7 to 8 s** while the middle (median) wait is close to zero.

Measured per second, the workers are 100% busy for 10 s. The hourly 45% hides this completely.

**2. Production architectural fix**

1. **Separate urgent from bulk now.** Transactional messages are ones a user is waiting for (security codes, direct messages, payment alerts). Give them their own queue and workers, or a lane that always goes first. This removes the harmful part of the delay within a day.
2. **Spread out the arrivals.** Make the scheduler send campaigns and digests (summary messages) over a time window. Add a random start delay across, for example, 10 minutes (illustrative). Also add a rate limiter (a token bucket) that lets at most, say, 0.7C a second into the queue. The total work is the same, but the peak is gone.
3. **Fix the scheduling habit.** Campaign tools suggest round times by default. Change the default to "deliver over 15 minutes", and show marketers when it will finish.
4. **Add capacity only for what spreading cannot move.** Some bursts must stay (a live-event alert to millions). For those, add workers before the known time. For example, a KEDA Cron scaler sets `desiredReplicas` (number of copies) between `start` and `end` times. Autoscaling that reacts to load will not help. New workers take longer to start than a 10 s burst lasts.
5. **Guardrail.** Alert on queue age (how long the oldest message has waited) for each lane. Measure it every second or few seconds. Do not alert on hourly utilisation.

**3. Key trade-offs**

| Option | Effect | Cost |
|---|---|---|
| More capacity for the burst | Shorter wait | Pay for about 2C all hour, to use it 20 s an hour |
| Spreading (smoothing) | Removes the burst | Campaigns finish a few minutes later |
| Priority lanes | Protects urgent messages now | A second pool or queue to run |
| Adding workers on a timetable | Handles fixed big moments | Only works for known times |

My answer is both, in this order: first lanes and spreading, then capacity for the bursts you cannot move.

**Where this stops working:** bursts may come from users, not from a schedule (a breaking-news moment). Then you cannot spread the arrivals. You need priority lanes, spare capacity and fast scale-out (adding workers) together.

**Edge cases and exceptions:**

- **Time-sensitive campaigns.** A flash-sale alert spread over 15 minutes is useless. Allow a "send now" type with a limit (quota), so marketing chooses which campaigns pay for speed.
- **Retries during the burst.** A push provider may slow you down (throttle) during the burst. Then retries land in the next seconds. Use backoff with jitter (random, growing delays) so retries do not make a second wave.
- **Time zones.** "On the hour" in many local time zones makes a burst every hour. Spread by user, not by the clock.

#### Follow-up question and quick answer

> **Follow-up:** Why not just let the autoscaler deal with it?
>
> **Quick answer:** The burst lasts 10 s. Noticing it, placing new pods and starting them takes much longer. By the time new workers are ready, the queue is already empty. Autoscaling suits slow rises. Bursts need spreading, priority or adding workers in advance.

> 🔗 **Go deeper:** [Load levelling: the queue as a shock absorber](#messaging-why/h-load-levelling-the-queue-as-a-shock-absorber) · [Q434. Elastic pool savings assume peaks never coincide](#perf-m09/h-q434-elastic-pool-savings-assume-peaks-never-coincide)

### Q324. Credit bureau concurrency cap sets lending throughput

> **Scenario.** A bank's online lending system calls a credit-check company for every application, and the contract allows at most 400 requests at once. Replies take 2 s on average, rising to 5 s on busy Monday mornings. A planned campaign expects 150 applications a second. Using Little's law, what throughput does the limit allow on a normal day and on a Monday? What would you negotiate in the contract: requests at once, rate or reply time?

> **The idea:** Throughput equals requests in progress divided by response time. When the partner slows down, fewer finish each second.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank may have only 400 credit checks in progress at once. A credit bureau is a company that holds credit records. When the bureau is quick, 400 is plenty. When it is slow, each check holds a place for longer, so fewer applications get through. So how many loans the bank can process depends on how busy someone else is on a Monday.

**The everyday analogy:** a car park has 400 spaces. If shoppers stay two hours, 200 cars an hour can come and go. If a festival makes everyone stay five hours, only 80 an hour get in, and the queue goes onto the road. The car park did not get smaller. People just stayed longer. Where the analogy fails: drivers choose how long they stay. Here the bureau decides how long each check takes, and the bank pays for the queue.

#### Architectural answer

**1. Root cause / core challenge**

**Concurrency** is the number of requests in progress at the same moment. **Throughput** is how many finish per second. Little's law connects them: concurrency = throughput × response time. So **throughput = concurrency ÷ response time**.

Step by step:

1. Normal day: 400 ÷ 2 s = **200 applications a second**.
2. Monday: 400 ÷ 5 s = **80 a second**.
3. The marketing campaign needs 150 a second. On a normal day that uses 150 × 2 = **300 slots** (places), 75% of the limit. On a Monday it needs 150 × 5 = **750 slots**, almost twice the limit.
4. On a Monday, 150 − 80 = 70 applications a second cannot start. In one hour that is 70 × 3,600 = **252,000** waiting or failed.

The hidden link is this: a **concurrency cap (limit) makes your throughput depend on the supplier's latency**. When they are slow, you lose capacity, at exactly the busiest times.

**2. Production architectural fix**

1. **Agree on rate and response time, not only concurrency.** Put in the contract a guaranteed **rate** (for example 200 a second, illustrative, enough for the campaign plus spare). Add a **response-time duty** at that rate (such as p95 under 2.5 s). Then concurrency is worked out from these: rate × the agreed worst response time. Add a clause: when the bureau is slower than agreed, the concurrency limit goes up automatically, or the bank gets service credits (money back).
2. **Apply the limit on your side, for all instances.** Use one shared limiter (a distributed semaphore, a counter all servers share). It keeps the bank under 400. So the bureau never rejects requests, and you never flood it with retries.
3. **At busy times, queue and decide later.** Accept the application and show "decision in a few minutes". Take requests from a waiting queue as places become free. Customers get an honest wait, not an error.
4. **Make fewer bureau calls.** Skip the call when your own data already decides (an existing customer with a recent decision). Never retry without thinking. A second search can leave extra marks on the customer's credit file.
5. **Think about a second bureau.** It gives backup and bargaining power, if credit-risk policy allows.
6. **Set owners (governance).** The head of lending and the procurement (buying) team own the contract. Architecture supplies the sizing from Little's law. Credit risk approves the rules for skipping the bureau. Review these with the supplier every month:
   - applications per second reached at peak
   - waiting time in the queue
   - bureau latency per hour compared with the contract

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
| Concurrency only | Simple | Supplier takes no risk when it is slow |
| Rate plus response time | Throughput is predictable | Supplier must prepare for peaks. Costs more |
| Concurrency that rises automatically | Throughput is protected when they slow down | Harder to price. Both sides must monitor |

**Where this stops working:** the bureau may be slow because it is really overloaded. Then a higher concurrency limit only makes their queue longer and responses slower. You need to run work at quieter times, use a second bureau or make fewer calls. More slots will not help.

**Edge cases and exceptions:**

- **Timeouts free places late.** If your client timeout is 30 s, a stuck request holds a place for 30 s. Set the timeout just above the p99 in the contract, so places are reused.
- **Campaign peaks, not averages.** 150 a second on average may mean 300 in the minutes after an advert is shown. Size the waiting queue and customer messages for the peak.
- **Regional rules.** Some countries limit how bureau data can be stored or reused. Check with the compliance team before you reuse recent decisions.

#### Follow-up question and quick answer

> **Follow-up:** The bureau offers 800 concurrent slots for a higher fee. Does that solve the problem?
>
> **Quick answer:** It covers a Monday at 5 s (150 × 5 = 750) only if their latency does not get worse under your extra load. Buy it only with a response-time duty. If not, you pay for slots that a slower bureau will quietly fill.

> 🔗 **Go deeper:** [Q174. Rate-change rush with untestable bureau APIs](#perf-m04/h-q174-rate-change-rush-with-untestable-bureau-apis) · [Q222. Partner connection budgets across 300 bank services](#perf-m05/h-q222-partner-connection-budgets-across-300-bank-services)

### Q325. Ten-minute outage leaves a 90-minute backlog

> **Scenario.** A marketplace's order consumers were down for ten minutes while orders kept arriving at 900 a second. The consumers can process 1,000 a second, and arrivals stay at 900 for the rest of the evening. The incident lead tells customers the delay will end in about ten minutes. How long will the backlog really take to clear, and why? What would you change so that recovery takes minutes, not hours?

> **The idea:** A backlog shrinks only by the spare speed, not by the full speed. Little spare capacity means a slow recovery.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the workers that pass orders to the warehouse stopped for ten minutes. Orders kept coming and piled up in a queue. When the workers started again, they were only a little faster than the new orders arriving. So the pile shrinks very slowly. Customers were told "ten minutes", but orders are still late an hour and a half later.

**The everyday analogy:** in an airport passport hall, the automatic gates restart for ten minutes while planes keep landing. Then the gates clear 1,000 people a minute, but 900 new people walk in every minute. So the crowd shrinks by only 100 a minute. Where the analogy fails: tired travellers give up and complain in the hall. Queued orders wait silently, so nobody sees the pile unless you measure it.

#### Architectural answer

**1. Root cause / core challenge**

First, some plain words:

- A **consumer** is a worker that takes messages off a queue and processes them.
- The **backlog** is the number of messages waiting.
- The **drain rate** is how fast the backlog shrinks. It is the consumers' speed **minus** the rate of new arrivals, not their speed alone.
- **Headroom** is that spare capacity.

The backlog does not shrink at 1,000 a second. It shrinks at the headroom, 100 a second.

| Step | Calculation | Result |
|---|---|---|
| Backlog built during the outage | 900 a second × 600 s | 540,000 orders |
| Drain rate after restart | 1,000 − 900 | 100 a second |
| Time to drain | 540,000 ÷ 100 | 5,400 s = **90 minutes** |
| Orders that arrive during the drain | 900 × 5,400 | 4.86 million |

"About ten minutes" is half true. The queue is first-in, first-out. So an order that arrives just as the consumers restart has 540,000 ahead of it.

It waits 540,000 ÷ 1,000 = 540 s, about 9 minutes. So **no single order is more than about ten minutes late**. But that delay shrinks by only about 6 seconds each minute.

So orders stay late for 90 minutes. About 5.4 million orders are affected, not 540,000.

The general rule: **drain time = backlog ÷ (capacity − arrival rate)**. At 90% utilisation (900 of 1,000), every minute of outage needs nine minutes to recover. At 50% utilisation it would need one.

**How to prove it:** draw the queue's message count and the age of the oldest message next to consumer throughput. The count should fall in a straight line, at about 100 a second, for 90 minutes.

**2. Production architectural fix**

1. **Tonight: tell customers what is really happening** ("orders placed before 20:30 may be up to ten minutes late"). Then add extra capacity, if the systems after you can take it. At 2,000 a second (illustrative), the drain rate becomes 1,100 a second, and 540,000 clears in about 8 minutes.
2. **Check the next bottleneck before you add workers.** Twice as many consumers help only if the warehouse management system and the order database can take 2,000 a second. Find that limit in a load test, not during an incident.
3. **Set a recovery goal as a time, then size for it.** For example: "a 10-minute outage clears within 15 minutes". Then you need capacity for new arrivals plus backlog ÷ 15 minutes: 900 + 540,000 ÷ 900 s = **1,500 a second**. Plan for that number, either always running (warm) or added within a minute.
4. **Scale automatically on backlog, and warm up first.** On AKS (Azure Kubernetes Service), KEDA's Azure Service Bus scaler scales on the number of active messages (`messageCount`). So turn your time goal into a message count at the current arrival rate. Keep a minimum number of replicas, so the first step is not a cold start (starting from nothing).
5. **Guardrail:** alert when the oldest message is older than 60 s. Every quarter, practise the recovery in a game day (a planned test of failure). Compare the drain time with your goal.

**3. Key trade-offs**

- **Spare running capacity costs money every hour.** Running at 60% instead of 90% utilisation needs about 1.5 times as many consumers.
- **Adding capacity only when needed is cheaper but slower.** New consumers take time to start. They can also overload a system behind them that has never seen that rate.

**Where this stops working:** when the system after the consumers sets the limit. If the warehouse system takes only 1,050 a second, more consumers cannot beat a 540,000 ÷ 150 = 60-minute drain. Then you must increase that system's capacity, or drop (shed) work that is not urgent during recovery.

**Edge cases and exceptions:**

- **Message time-to-live can lose orders without any error.** Time-to-live is how long a message may stay in the queue. If it is shorter than the wait, old orders expire. They are deleted, or moved to the dead-letter queue if you set that up. Then the backlog looks "cleared". Check expiry settings and dead-letter counts before you say you have recovered.
- **Arrivals rarely stay flat.** If the evening peak rises to 980 a second, the drain rate falls to 20 a second, and 540,000 takes 7.5 hours. Plan recovery against the forecast of traffic, not today's rate.

#### Follow-up question and quick answer

> **Follow-up:** Should you process the newest orders first? Then new orders are on time and only the backlog is late.
>
> **Quick answer:** For a short time it can be. Last-in, first-out keeps new customers on time, and only the backlog is late. But with little spare capacity, the oldest orders may never be processed. So set a limit: process new orders first only while the oldest is still within its delivery cut-off, then switch back.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q67. Eleven minutes of consumer lag nobody pushed back on](#perf-m02/h-q67-eleven-minutes-of-consumer-lag-nobody-pushed-back-on)

### Q326. Video jobs stall photo processing in one queue

> **Scenario.** A photo and video sharing app processes uploads from one queue with a shared group of workers. Photo jobs take about 2 s and video jobs about 4 minutes. Videos are 5% of jobs but most of the work. Since video uploads grew, photo p99 from upload to visible has risen from 6 s to 3 minutes, though workers are only 70% busy on average. Why does mixing job sizes hurt the short jobs, and how would you split the work?

> **The idea:** When long and short jobs share workers, short ones wait behind long ones. Give them separate queues.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** quick photo jobs and slow video jobs share one queue and one set of workers. Sometimes several videos take workers at the same time. Then photos that need two seconds wait minutes for a free worker. Users post a photo, see nothing, and post it again.

**The everyday analogy:** a supermarket has no fast checkout for small baskets. You hold one carton of milk, and every checkout is serving a family with a full week's shopping. The shop is not full on average, but you wait ten minutes for a two-second scan. Where the analogy fails: in a shop you can see the trolleys and choose a line. In a shared queue, a photo job cannot see what is ahead and cannot choose a worker.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- **Utilisation** is the share of time workers are busy.
- **Service time** is how long a job takes after a worker starts it.
- **Queueing delay** is the wait before a worker starts.
- **Head-of-line blocking** is when a short job waits behind long ones.

**How the work is split, step by step:**

- Average service time: 0.95 × 2 s + 0.05 × 240 s = 1.9 + 12 = **13.9 s**.
- Videos' share of the work: 12 ÷ 13.9 = **86%**, from only 5% of jobs.

**How different the job times are, step by step:** a common estimate for waiting time multiplies by (1 + C²) ÷ 2. C² measures how spread out service times are. C² = 1 for "typical" random jobs, and 0 if all jobs take the same time.

- Average of the squared service time: 0.95 × 4 + 0.05 × 57,600 = 2,883.8.
- Variance (spread): 2,883.8 − 13.9² = 2,883.8 − 193.2 = 2,690.6.
- C² = 2,690.6 ÷ 193.2 ≈ **13.9**, so (1 + 13.9) ÷ 2 ≈ **7.5**.

So at the same 70% utilisation, this mixed queue waits about **7.5 times longer** than a queue of typical jobs. Why it happens: videos arrive at random, so sometimes several arrive together. Take an example pool of 100 workers.

Little's law says busy workers = arrival rate × time each is held. So videos hold about 60 workers on average (0.25 a second × 240 s). But bursts push that to 75 or more.

Then photos behind waiting videos wait for whole videos to finish. That causes the 3-minute p99.

**How to prove it:** split queue wait and busy workers by job type. The photo p99 spikes should happen at the same times as video bursts, not as total load.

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

1. **Split the queue and the workers by job size.** At upload time, send each job to a photo queue or a video queue, each with its own workers. Photos need about 4.75 a second × 2 s = 9.5 busy workers. Give them 15 (about 63% busy). Videos get the rest.
2. **Priority alone is not enough.** A "photos first" queue helps only when a worker becomes free. If all workers are busy with 4-minute videos, a priority photo still waits, because a video job that has started cannot be paused. Reserved workers are what protect photos.
3. **Make the big jobs smaller.** Cut each video into parts of about 10 seconds. Convert (transcode) the parts in parallel and join them at the end. Job times differ less, videos finish sooner, and the video workers share work more evenly.
4. **Scale each pool on its own measure.** Photo pool: age of the oldest message (target a few seconds). Video pool: backlog, counted in minutes of work.
5. **Guardrail:** set an SLO from photo upload to visible (for example p99 under 10 s). Add a rule: any job type that takes over 30 s gets its own queue.

**3. Key trade-offs**

- **Two pools waste some capacity.** Idle photo workers cannot help when many videos arrive. Let photo workers take short video parts when the photo queue is empty, but never the other way round.
- **Cutting videos into parts adds work.** You must split and join the parts, and each part has an extra cost. This adds perhaps a few per cent of compute, plus some new ways to fail.

**Where this stops working:** when you do not know the job size before the work starts. For example, a "photo" is really an album of 200 images. Then routing by size guesses wrong. You need to work in small time slices, or estimate the job size from the upload information.

**Edge cases and exceptions:**

- **Live Photos and short clips are in the middle.** A 3-second clip that takes 15 s to process fits neither group. Route by expected processing time, not by file type.
- **The small preview image is what users need.** Make the video's preview image (thumbnail) first, as a photo-type job. The post appears quickly while the video conversion continues.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add 30% more workers to the shared pool?
>
> **Quick answer:** It helps, because waits fall when workers are less busy. But the spread in job times still multiplies the wait by about 7.5, and more videos will bring the problem back. Splitting removes the cause for less money. Extra workers only buy time.

> 🔗 **Go deeper:** [Deep dive 9 · Priority queues, retries and the DLQ](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) · [Q68. New Year upload backlog on a fixed GPU farm](#perf-m02/h-q68-new-year-upload-backlog-on-a-fixed-gpu-farm)

### Q327. Queue alarms set in messages instead of seconds

> **Scenario.** A retail group's order process passes through six queues owned by six teams, and each team alerts when its queue passes 10,000 messages. At the evening peak of 500 orders a second, every queue can sit just below its alert while an order takes two minutes to get through. But same-day delivery needs the warehouse to get it within 60 s. How would you turn queue limits into time budgets across teams, and who owns the end-to-end figure?

> **The idea:** The same number of messages means different waiting times. Set limits on the age of work, in seconds.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** each team watches how many orders wait in its own queue, and every queue looks fine. But an order passes through six queues. The small waits add up to two minutes, twice what same-day delivery allows. Nobody worries because nobody watches the whole trip.

**The everyday analogy:** an airport baggage hall has six conveyor belts in a row. A different team runs each belt, and each has the rule "never more than 200 bags on my belt". Every team follows its rule. But a bag still takes 40 minutes from check-in to the aircraft and misses the flight. Where the analogy fails: you can see a full belt from across the hall. A queue with 9,999 messages looks just as healthy as one with 10.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- **Queue depth** is how many messages are waiting.
- **Queue age** (wait time) is how long they have waited.
- **Little's law** connects them: wait time = messages waiting ÷ throughput (messages processed per second).
- A **time budget** is the share of the total end-to-end target that each step may use.

A count is not a time:

| Throughput | Wait at 10,000 messages |
|---|---|
| 500 a second (evening peak) | 10,000 ÷ 500 = **20 s** |
| 50 a second (early morning) | 10,000 ÷ 50 = 200 s |

At peak, say all six queues are just under the alarm. Then the waits add up to 6 × 20 s = **120 s**. That is the two minutes in the scenario, even before any processing time.

So the alarms are too loose at peak (they allow twice the journey target). Off-peak they mean nothing. And they measure whether each team is comfortable, not the promise to the customer.

Alarms on counts spread because tools show counts by default. For example, KEDA's Service Bus scaler scales on the active message count. Nobody actually chose this as a standard.

**How to prove it:** record when each order is accepted and when it is sent to the warehouse. The spread of the difference at peak is the real figure. For each step (hop), record each message's wait (time it left the queue minus time it entered).

**2. Production architectural fix**

1. **Name the goal for the whole journey and its owner.** "99% of orders reach the warehouse within 60 s of being accepted, measured at peak". The owner is the leader responsible for the whole order-to-warehouse flow (for example, the head of fulfilment technology), not one of the six teams. That owner looks after the end-to-end number and can move time between steps.
2. **Split the 60 s into a budget for each step.** Measure each step's current processing time and wait, then share out the time. An illustrative split: six steps × (4 s processing + 4 s wait) = 48 s. That leaves 12 s spare for retries and clock error. Each team agrees to a p99 wait in seconds, not a queue depth.
3. **Alarm on age, everywhere.** Each step records the wait time of each message. Alert when the p99 wait over 5 minutes goes over its budget, or when the oldest message is older than twice the budget. A team's tool may only alarm on depth. Then work out the threshold from the budget at the current rate (4 s × 500 a second = 2,000 messages at peak).
4. **Publish one journey dashboard:** end-to-end p99, with the six step waits stacked against the budget line.
5. **Make it a platform standard.** The architecture forum (design review group) adopts the rule "queues are alarmed in seconds". The platform team provides a shared library that records when each message enters and leaves a queue. Teams get it by upgrading, not by building it.
6. **Do it in steps and measure it.** Start with the order journey (most revenue at risk), then returns and payments, then everything else over two quarters. Success means peak p99 is back under 60 s. It also means no incident where the journey broke its target while every step alarm stayed green.

**3. Key trade-offs**

- **Budgets lead to discussions.** Teams with slow steps will want more of the 60 s. The journey owner decides using data, and reviews it every quarter.
- **Clocks disagree.** Comparing times from different machines includes clock error. Use the broker's (queue server's) own time of arrival where you can, and keep spare time in the budget.

**Where this stops working:** when steps run in parallel or repeat (an order waiting for a payment reply, or held because an item is out of stock). Then the total time is not a simple sum.

You need to measure the critical path (the chain that decides the total) for each order from traces, not from stacked budgets.

**Edge cases and exceptions:**

- **Orders that are meant to wait.** Pre-orders and timed deliveries wait in queues on purpose, and ruin an age measure. Leave them out by type, or give them their own queue.
- **Re-queued messages restart their clock.** A message may be moved to a retry queue, or sent again by a team. It then gets a new entry time, so its step wait looks short. Keep the first acceptance time inside the message. Measure end-to-end from that, never from the last time it entered a queue.

#### Follow-up question and quick answer

> **Follow-up:** One team says its step cannot keep the wait to 4 s at peak unless it has twice as many consumers. What do you do?
>
> **Quick answer:** Work out the cost and let the journey owner choose. The choices are: double that step's consumers, take time from a faster step, or remove a step by joining two. The journey owner decides, because only they can trade one team's cost against the shared 60 s.

> 🔗 **Go deeper:** [SLIs, SLOs, SLAs and error budgets](#sre-slos) · [Q160. Payday queue exposes unowned shared bottlenecks](#perf-m04/h-q160-payday-queue-exposes-unowned-shared-bottlenecks)

### Q328. Correlated peaks on a shared streaming platform

> **Scenario.** A social media group plans to move 40 apps onto one shared event-streaming platform. Each app peaks at about three times its own average, but at different hours. So the platform team sizes the shared system at 1.6 times the combined average, not three times. On New Year's Eve, every app peaks in the same 15 minutes. How do you size a shared platform when peaks are only sometimes separate, and who pays for the spare capacity?

> **The idea:** Peaks that happen at different times share capacity well. Plan for the events where everyone peaks together.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** sharing one platform is cheaper, because apps are busy at different times. That idea fails on the few nights when everyone is busy at once. New Year's Eve is the easiest of those nights to predict. The plan needs a rule for those nights, and a fair way to charge for the spare space.

**The everyday analogy:** a country's power grid at half-time in a football cup final. Millions of kettles switch on together. Homes usually boil water at different times, so operators plan for this one known surge and start extra power stations in advance. Where the analogy fails: the grid can borrow power from other countries in seconds. A streaming platform's extra capacity must be bought, scaled and warmed up before the surge.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- The **combined average** is the total traffic of all 40 apps, averaged over the day.
- The **coincident peak** is the highest total at any one moment.
- The **diversity factor** is each app's own peak, all added up, divided by the coincident peak. It shows how much sharing saves.
- **Headroom** is capacity above normal load.

The platform team assumed a diversity factor of 3 ÷ 1.6 ≈ 1.9. That is true on normal days. On New Year's Eve it falls to 1.

**Worked example** (A is the combined average; the figures for A are illustrative):

| Step | Calculation | Result |
|---|---|---|
| Capacity bought | 1.6 × A | 1.6A |
| New Year's Eve demand | 3 × A | 3A |
| Shortfall during the peak | 3A − 1.6A | 1.4A, almost half the demand |
| Extra over 15 minutes | 1.4A × 900 s | equal to 1,260 seconds of average traffic |
| If A = 400 MB a second | 1.4 × 400 × 900 | about 504 GB not accepted on time |

The key question is **where the extra goes**. A broker with a fixed limit on incoming data does not queue the extra for you. For example, Event Hubs (Azure's streaming service) throttles (refuses) incoming data above the throughput units you bought, with a server-busy error.

So the 504 GB builds up in the sending apps' memory, on phones that retry, or is lost. How each app behaves when throttled decides whether users lose messages.

**How to prove it before the night:** in a load test, replay each app's traffic moved onto the same 15 minutes. Count throttled requests per app.

**2. Production architectural fix**

1. **Plan with two calendars.** Normal days use the figure based on diversity (1.6A plus a margin). Keep a short list of **correlated events** (when all apps peak together): New Year's Eve, major finals, elections, big product launches. Each gets its own plan with its own capacity figure.
2. **Add capacity before known events.** Raise capacity days ahead, not on the night. On Event Hubs Standard, auto-inflate only raises throughput units, never lowers them. A namespace (a container for event hubs) has a maximum of 40 throughput units (each allows 1 MB or 1,000 events a second of incoming data). So a large system spreads over several namespaces, or uses Premium processing units or Dedicated capacity units. Check the current limits and how long it takes to scale up.
3. **Split traffic into two tiers (levels).**
   - Tier 1 (message delivery, notifications users wait for) gets guaranteed capacity at the coincident peak.
   - Tier 2 (analytics, view counts, data for recommendations) waits in the sending app for the 15 minutes. Or it is batched harder or sampled, and caught up later.
4. **Make every sending app (producer) fail safely.** Set a platform standard: a limited local buffer, retries with jitter (random delays), and a stated behaviour when throttled. Test it in the load test.
5. **Charge for spare capacity fairly.** Each app pays for what it uses at the platform's coincident peak, not at its own peak. Power companies charge large users like this. Apps that want guaranteed tier-1 capacity on these nights pay a reservation fee. Apps that are busy when the platform is quiet pay little.
6. **Governance (who decides):** the platform board approves the event list and reservations every quarter. The board is the platform owner, the FinOps (cloud cost) lead and two owners of apps that use it. Success means:
   - no tier-1 throttling on listed events
   - tier 2 caught up within an agreed time (for example 30 minutes)
   - a known cost per million events

**3. Key trade-offs**

- **Sizing everything at 3A** removes the risk. But it costs about 1.9 times the capacity for a quarter of an hour a year.
- **Tiers** are cheap. But every app must label its traffic honestly, and tier-2 users of the data see gaps or delays on event nights.
- **Charging at the coincident peak** is fair, but needs good measurement per app.

**Where this stops working:** surges that nobody can plan, such as breaking news, or another provider failing so its users come to you. Then the event plan does not help. Only spare capacity that is always on for tier 1, plus producers that are tested to fail safely, will protect you.

**Edge cases and exceptions:**

- **Time zones split New Year's Eve into many peaks.** A global company sees midnight move around the world, which helps. But apps whose users are mostly in one zone do not get this benefit. Plan per region, not per platform.
- **Partitions are fixed on some tiers.** A partition is one ordered lane of an event hub. On Event Hubs Standard you cannot change the number after creation. So adding throughput in advance does not add more parallel readers. Size partitions for the event-night peak from the first day.

#### Follow-up question and quick answer

> **Follow-up:** The CFO (finance head) asks why the group should pay for capacity that does nothing 364 days a year. What do you answer?
>
> **Quick answer:** Only tier 1 gets reserved capacity for events, and that is the traffic users notice. Show the cost of the reservation next to the number of messages that would be late or lost that night. Everything else uses shared capacity and catches up later. That part of the plan is cheap.

> 🔗 **Go deeper:** [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

> **Mini-challenge:** A banking group's payments hub normally receives 4,000 payments a second. Its consumers can process 5,000. The group's resilience (recovery) standard says a 5-minute outage must be cleared within 15 minutes. Every team sets an alarm for when its queue goes over 500,000 messages. Last night the broker (queue server) was down for 5 minutes. Did the hub meet the standard? How many seconds of waiting does the 500,000 alarm mean? What would you change in the standard?

<details><summary>Answer</summary>

Work it out as in [Q325](#perf-m07/h-q325-ten-minute-outage-leaves-a-90-minute-backlog):

1. Backlog: 4,000 a second × 300 s = 1,200,000 payments.
2. Drain rate: 5,000 − 4,000 = 1,000 a second. This is the spare capacity, not the full 5,000.
3. Drain time: 1,200,000 ÷ 1,000 = 1,200 s = **20 minutes**. The standard was missed. At 80% utilisation, each minute of outage needs four minutes of recovery.
4. To clear in 900 s you need 4,000 + 1,200,000 ÷ 900, about **5,333 a second**, if the ledger (account records system) behind can take it.

The alarm: wait = depth ÷ throughput. At 5,000 a second, 500,000 messages means 100 s of waiting. At a 3 a.m. rate of 500 a second it means 1,000 s ([Q327](#perf-m07/h-q327-queue-alarms-set-in-messages-instead-of-seconds)). One alarm gives two very different promises.

Change the standard:

- alarm on the age of the oldest message
- state recovery goals as times
- make each hub show its recovery-capacity sum, and prove it in a game-day drain test

</details>

## Where the time goes: latency budgets and the numbers to know (Q329–Q336)

### Q329. Optimising a call that is off the critical path

> **Scenario.** A marketplace's product page calls pricing, stock, reviews and recommendations at the same time, then draws the page. Pricing takes 450 ms at p50, and the others take under 300 ms. One team spent three months cutting reviews from 290 ms to 80 ms, and page p50 did not change at all. Why not, how do you find the critical path from a trace, and where should next quarter's work go?

> **The idea:** Only the slowest of the parallel calls decides the total. Making another call faster changes nothing.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the page asks for four answers at once. It can only appear when the slowest one arrives. Making a fast answer faster changes nothing while the slow one is still coming. A quarter (three months) of engineering went into a part the customer never waited for.

**The everyday analogy:** a family leaving for school. Four children get ready at the same time, and the car leaves when the last one has shoes on. Teaching the fastest child to dress in one minute, not three, does not make the car leave any sooner. Where the analogy fails: the same children are slow every day. Services take turns at being slowest, so on some requests reviews really was the last one out.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- Calls made **in parallel** run at the same time.
- The **critical path** is the chain of steps that decides the total time. Here it is whichever call finishes last, then drawing the page.
- A **trace** is a record of one request, with a timed bar (a **span**) for each call it makes.

With parallel calls, the page time is the **longest** of the calls, not their sum:

- Before: max(450, 290, under 300, under 300) = 450 ms, plus render (drawing).
- After: max(450, 80, under 300, under 300) = 450 ms, plus render.

If the calls ran one after another, the reviews work would have saved 210 ms. But they run in parallel. On a typical request, reviews finished 160 ms before pricing. So at p50 the page never waited for reviews.

Two more points matter. First, **the critical path moves**. Cut pricing from 450 ms to 200 ms and the page does not get 250 ms faster.

It only drops to the next slowest call (just under 300 ms). Second, **the slowest requests differ from typical ones**. At p99, each service has its own slow moments.

So reviews may sometimes have finished last. That is why you measure each call's share of the critical path at each percentile. Do not reason from medians (middle values) only.

**2. Production architectural fix**

1. **Find the critical path from traces.** In Application Insights, the end-to-end transaction details view shows each request as a timeline of calls to other services. Open some slow and some typical ones. Then count, over all requests, which call finished last:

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

2. **Spend next quarter on pricing, and know when to stop.** The target is "just under the next slowest call" (about 280 ms). Going lower than that gains nothing until the other calls get faster too. Options:
   - cache prices per product for a short time
   - work out prices for listed items in advance
   - show the list price at once, and add personal discounts later on the page
3. **Check the calls really run in parallel.** Confirm in traces that the four calls start within a few milliseconds of each other. A limit in the connection pool, or a blocking call hidden in a loop, can make "parallel" calls partly run one by one.
4. **Guardrail:** add a standard "share of critical path per dependency" panel to the page's dashboard. Every latency project must show that its target is on the critical path before it starts.

**3. Key trade-offs**

- **Caching prices** risks showing an old price. You need a short expiry that suits promotions, and a price check again at the basket.
- **Showing the page in stages** (discounts added later) makes p50 faster. But the price then changes on screen, which can reduce trust.
- **Targeting p99 instead of p50** may point back to reviews. First decide which percentile the business target uses.

**Where this stops working:** when the calls depend on each other, for example if recommendations need the price first. Then the page is a chain, and the critical path is the sum along that chain. You gain by removing the dependency, not by speeding up one call.

**Edge cases and exceptions:**

- **Timeouts set the real worst case.** Say a call has a 2 s timeout and no fallback (backup answer). Then its slowest cases decide p99.9, however fast its median is. Give each parallel call a timeout and a default (hide reviews, show list price).
- **Sampling can hide the slowest requests.** If tracing keeps 5% of requests, you see very few of the slowest 1%. When you study p99, keep all slow traces (tail-based sampling, which decides after the request ends).

#### Follow-up question and quick answer

> **Follow-up:** Was the quarter spent on reviews wasted?
>
> **Quick answer:** For page p50, yes. It may still have cut the compute cost of reviews, improved p99, or helped other pages that call reviews alone. Check those before you call it wasted. The lesson is to measure the critical path before you choose what to fix.

> 🔗 **Go deeper:** [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know) · [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view)

### Q330. Static reference lookups over the network in fraud scoring

> **Scenario.** A card company's fraud scorer makes about 40 lookups per authorisation in Azure Managed Redis. The reference data is fixed: card ranges, shop categories and country rules. It is 300 MB in total, updated once a day. Even grouped, these lookups take 4 ms of a 25 ms scoring budget. Why is a copy inside the process thousands of times faster per lookup? What must you get right about loading and updating it?

> **The idea:** Reading from the program's own memory is far faster than a network call. It suits data that rarely changes.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** for every card payment, the fraud checker asks a separate cache server 40 small questions. The answers change only once a day. Each question must travel across the network and back. A copy of that reference data inside the checker's own memory makes the answers almost free. But you must load and replace the copy safely.

**The everyday analogy:** a chef walks to the cold room at the back of the restaurant for every small pinch of salt. A salt pot on the counter, filled each morning, saves hundreds of trips a night. Where the analogy fails: if the pot is filled with the wrong spice, every dish is wrong at once. A mistake in the cold room would be noticed by whoever went to get it.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- An **in-process** copy lives in the scorer's own memory, so a lookup is only a memory read.
- A **network round trip** is the time for a request to reach another machine and the answer to come back.
- **Batching** sends many lookups in one round trip.

The cost is not the work Redis (a cache server) does. It is the trip.

| Step | Calculation | Result |
|---|---|---|
| Batched cost per lookup now | 4 ms ÷ 40 | 100 µs |
| In-process hash lookup (rough size) | about one memory access | about 100 ns |
| 40 in-process lookups | 40 × 100 ns | about 4 µs |
| How much faster than batched | 100 µs ÷ 100 ns | about 1,000 times |
| Compared with one unbatched round trip (illustrative 0.5 to 1 ms) | 0.5 ms ÷ 100 ns | 5,000 to 10,000 times |

So moving the data into the process frees about 4 ms, 16% of the 25 ms time budget. It also removes a dependency. A Redis failover (switch to a backup server) can no longer stop card approvals.

The data suits this: 300 MB fits in memory, it changes once a day, and every instance needs all of it.

**How to prove it:** add a timed span around the group of lookups in the scorer's traces. Compare it with the latency Redis measures on its server side. If the server says microseconds and the client says milliseconds, the time goes on the network and client work.

**2. Production architectural fix**

1. **Publish one snapshot (full copy) a day, with a version.** It is a file that never changes (version, checksum, row counts) in Blob Storage (Azure file storage). Redis can stay as a backup.
2. **Load before serving.** Each scorer loads and checks the snapshot when it starts. It reports "ready" only when the load is done. A scorer with no data must never get traffic.
3. **Use the right data structures.**
   - Merchant categories and country rules are looked up by an exact key. In .NET, use a `FrozenDictionary`. It takes longer to build but reads very fast.
   - Card ranges are **intervals** (from one number to another), not keys. Store them in a sorted array and use binary search. That is about 20 comparisons for a million ranges, still well under a microsecond.
4. **Update by replacing, not editing.** Build the new version away from the live request path. Check it (row counts, spot checks against known answers). Then switch one reference to it in a single step. Scores already running finish on the old version, and the old one is removed from memory later. Never edit the live data.
5. **Switch versions at a set time.** Every instance loads the new version early and starts using it at a set time. So all instances apply the same rules from the same moment. Record the version on every fraud decision for audit.
6. **Guardrail:** alert on:
   - snapshot age (for example, over 26 hours)
   - different versions across instances
   - any instance where the check fails (it keeps the old version and raises an alarm)

**3. Key trade-offs**

- **Memory per instance.** 300 MB of data can take two to three times that as objects (illustrative). During a switch, two versions exist at once. Set memory limits for this peak, not for normal running.
- **Start-up time.** Loading and building adds seconds to each scorer start. This slows adding instances during a surge. Keep a minimum number already running.

**Where this stops working:** when the data is no longer small or fixed. Data per card or per customer (hundreds of gigabytes, changing every second) cannot be copied into each instance. Then you go back to a remote store with batching, or to data split (partitioned) across instances in memory.

**Edge cases and exceptions:**

- **Everyone starting at once.** If 200 scorers restart together and each fetches 300 MB, that is 60 GB in a minute. Serve the snapshot from Blob Storage or a CDN-style cache (copies near users), and restart them at different times.
- **Urgent changes during the day.** A sanctioned (banned) country or a stolen card range cannot wait a day. Add a fast channel for small changes. It still builds and switches to a new version, and never edits the live data.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep Redis, but put it on the same node (server) as the scorer?
>
> **Quick answer:** That makes the network trip shorter. But each lookup still needs serialisation (turning data into bytes), a socket call and a second process. So you go from about 100 µs to perhaps tens of microseconds, not to 100 ns. For small, fixed, read-only data, in-process is simpler and faster. A local Redis suits data that is shared and changes.

> 🔗 **Go deeper:** [1. Why cache: the numbers](#sd-caching/h-1-why-cache-the-numbers) · [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view)

### Q331. Sizing view events on the back of an envelope

> **Scenario.** A short-video app wants to record every video view as an event. There are 3 billion views a day, about 250 bytes each, with an evening peak four times the daily average. Before you choose any product, estimate the average and peak events a second and the bytes written a day. Also estimate the storage for 90 days with three copies. Which of these numbers would push you towards a certain design, and why?

> **The idea:** Rough sums before design show the size of the problem. Events per second, bytes per day and storage point to the design.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** before choosing any tool, the team needs a rough idea of how much data there is and how fast it arrives. Four quick sums answer that in two minutes. One of those numbers matters much more than the others, and it changes the design.

**The everyday analogy:** planning water tables for a city marathon (long running race). You need runners per minute at the busiest point, cups per runner and how many boxes to keep in stock. The number of boxes sounds scary. But what really shapes the table is how many runners pass each minute, because each cup is handed out one at a time. Where the analogy fails: you cannot group runners together. You can group view events, and that is the main design choice.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- An **event** is one small record ("user X watched video Y for Z seconds").
- **Events a second** is the arrival rate.
- A **replica** is an extra copy of the data, kept for safety.
- **Back-of-the-envelope** means rough sums with rounded numbers, correct to within about two times.

| Quantity | Calculation | Result |
|---|---|---|
| Average rate | 3,000,000,000 ÷ 86,400 s | about **35,000 a second** |
| Peak rate | 35,000 × 4 | about **139,000 a second** |
| Peak bandwidth (data per second) | 139,000 × 250 bytes | about 35 MB a second (about 280 Mbit/s) |
| Bytes a day | 3,000,000,000 × 250 | **750 GB** |
| 90 days | 750 GB × 90 | 67.5 TB |
| With three replicas | 67.5 TB × 3 | about **200 TB** |

**Which number drives the design?** Not the bandwidth (35 MB a second is small). Not the storage either (large, but normal for object storage, which is cheap file storage). The number that shapes the design is **139,000 separate events a second**, because the cost of each event multiplies:

- If each view is saved as a database row, that is about 139,000 inserts a second at peak. Each one also updates indexes and has its own overhead.
- A streaming service with a limit on events per second shows this clearly. One Event Hubs Standard throughput unit (a unit of capacity) accepts 1 MB or 1,000 events a second, whichever comes first. By bytes, the peak needs about 35 units. By event count, it needs about 139. A Standard namespace (a container for event hubs) allows only 40.

So the count, not the size, tells you to **batch** (send many together). Phones send views in groups. The ingest (intake) service packs them into larger events. Storage writes large compressed files, not rows.

The second number that matters is **what the data is for**. The main use may be "views per video per minute". Then billions of rows become a much smaller table. The 200 TB of raw history is rarely read archive data.

**2. Production architectural fix**

1. **Batch on the phone.** The app holds views and sends them every few seconds or every 20 views (illustrative). This cuts peak requests to about 7,000 a second.
2. **Pack at intake.** The ingest service writes packed groups to the event stream. So the stream sees thousands of larger events, not 139,000 small ones. Size partitions and capacity units for both bytes and event count.
3. **Count in the stream.** A stream processor keeps a running count per video per minute. It writes these counts to the store that shows view counts and creator dashboards.
4. **Save raw events as compressed columnar files.** Columnar files store data column by column. Write hourly Parquet files (a columnar format) to a data lake (a large store for raw files). Repeated event data often becomes several times smaller this way (illustrative, measure your own). Managed storage already keeps its own copies (LRS, ZRS and so on). So check whether "three replicas" means the service's own copies or three copies you pay for.
5. **Guardrail:** write the estimate into the design and compare it with real rates after launch. An error of 2 times is fine. An error of 10 times means an assumption was wrong.

**3. Key trade-offs**

- **Batching adds delay.** View counts are late by the batch interval plus processing time. This is usually fine for counts, but not for fraud or live features.
- **Batching can lose data.** A phone that dies with 20 unsent views loses them. That is acceptable for view counts, but not for billing.

**Where this stops working:** when each event needs its own action at once (a fraud check, or a paid advert view that must be billed exactly once). Then you cannot batch freely. The design is then about throughput per event, idempotency (safe to repeat) and splitting by key.

**Edge cases and exceptions:**

- **The peak is not four times everywhere.** A viral (suddenly very popular) video puts many views on one key. If events are partitioned by video ID, one partition gets a large share of the peak. For counting, partition by user or at random.
- **Views counted twice after a retry.** A phone that resends a batch after a timeout counts it twice. To stop this, give each batch an ID and let ingest remove duplicates.

#### Follow-up question and quick answer

> **Follow-up:** Marketing now wants to keep raw views for seven years. What changes?
>
> **Quick answer:** Seven years is about 2,555 days, so about 1.9 PB before compression. Raw data should then be in compressed columnar files on cool or archive storage tiers (cheaper storage for rarely read data). Keep the totals in fast storage. Ask which questions really need single views after the first 90 days.

> 🔗 **Go deeper:** [The back-of-the-envelope method, step by step](#sd-numbers/h-the-back-of-the-envelope-method-step-by-step) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions)

### Q332. Category pages saturate node network before CPU

> **Scenario.** A home-goods shop's catalogue API returns full product records of about 300 KB. A category page asks for 48 at once, about 14 MB per page. At 1,500 category pages a second during a sale, API pod CPU is 35%. Yet delay grows and network throughput stops at the same value on every node. What is full, what does the maths say, and what would you change?

> **The idea:** A network link can carry only so many bytes a second. Large responses can fill it while CPU stays low.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** to show a grid of 48 products, the shop sends the full description of every product. This includes data that only the product page needs. The servers are not working hard. They are stuck pushing data through a connection that is full. More CPU will not help. Sending less will.

**The everyday analogy:** a warehouse has fast pickers but one narrow loading door. Each order is a box as big as a catalogue, when the customer only wanted a postcard. So lorries queue at the door while the pickers wait. Where the analogy fails: a warehouse can open a second door the same day. A VM's network limit is fixed by its size. So a "bigger door" means a different, more expensive machine.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- **Throughput** here means bytes sent per second.
- **Bandwidth** is the most the network allows.
- **Saturation** means a resource is full and work waits for it.
- A **flat line** at the same value on every node (server) shows a fixed limit, not demand.

| Step | Calculation | Result |
|---|---|---|
| Bytes per page | 48 × 300 KB | 14.4 MB |
| Bytes a second | 1,500 × 14.4 MB | 21.6 GB a second |
| In bits | 21.6 × 8 | about **173 Gbit/s** |
| Documented maximum for one D16s_v5 node | from Learn | 12.5 Gbit/s |
| Nodes needed at 100% of the limit | 173 ÷ 12.5 | about **14 nodes**, with nothing spare |

Azure gives each VM (virtual machine) a maximum network bandwidth based on its size. It is measured on **egress** (traffic leaving the VM), over all its network cards (NICs), to all destinations. An API that sends 14 MB per page has a lot of egress.

When every node hits its limit at once, the extra data waits in send buffers and TCP (the network protocol) slows down. So latency rises while CPU stays idle at 35%, because the CPU is waiting for the network.

Learn (Microsoft's documentation) also says these limits are maximums, not guarantees.

What does a category grid really need? Name, price, one image link, rating and a few labels. That is about 2 KB a product (illustrative).

**Worked example:** 48 × 2 KB = 96 KB a page. 1,500 × 96 KB = 144 MB a second, about **1.2 Gbit/s**. That is roughly 150 times less. The same traffic then fits easily within one node's network limit.

**How to prove it:** compare each node's outbound network metric with the documented bandwidth for its VM size. Check the spread of response sizes in the API's logs. Watch TCP retransmits (resends) and send-queue lengths rise with latency while CPU stays flat.

**2. Production architectural fix**

1. **Today: compress and limit.** Turn on response compression (JSON compresses well; measure how much). Limit category requests to the rows visible in the grid, and load more as the user scrolls. Both send fewer bytes without changing the data model.
2. **This sprint: a smaller category view.** Add a "summary" form to the API (or a separate endpoint) that returns only the grid fields. Read it from a projection (a small copy made for this view) stored next to the full document. Then the database also stops reading 300 KB per product.
3. **Cache the grid, not the products.** Most shoppers see the same category grids. Cache the list (or its JSON) for a short time at the edge (servers near users) or in a shared cache. Add personal data (loyalty-level prices, stock) with a small second call.
4. **Then choose the right size.** With 150 times fewer bytes, CPU is the limit again. Scale on CPU and request rate, and keep a network egress alert per node.
5. **Guardrail:** set a size limit in the API contract (for example, category responses under 150 KB). Check it in the performance tests in the pipeline.

**3. Key trade-offs**

- **Compression uses CPU.** You have 65% spare, so it is a good trade here. It would not be on pods short of CPU.
- **A second data form means two contracts.** The summary and full documents can slowly differ. Create both from one source.

**Where this stops working:** when the data really is the product, such as video, large images or file downloads. Then the bytes are needed. Serve them straight from a CDN or Blob Storage, so they never pass through API nodes.

**Edge cases and exceptions:**

- **Bigger nodes do not always help.** In the Dsv5 series, D2s_v5 to D16s_v5 are all documented at 12,500 Mbps. So going from 8 to 16 vCPUs (virtual cores) adds no bandwidth. Check the network column before you change size.
- **Incoming traffic is not limited in the same way.** Azure measures the VM limit on egress. So a pod that receives 14 MB from a cache sees no limit on the way in. But the cache's own nodes are sending it, and may be the next to fill up.

#### Follow-up question and quick answer

> **Follow-up:** The team wants VM sizes with faster networking instead of changing the API. Would that work?
>
> **Quick answer:** It would raise the limit. But 173 Gbit/s still needs many large nodes. You would pay to send 150 times more bytes than shoppers need, to phones that must then download them. Fix the data size first. Change VM size only if the smaller traffic still hits the limit.

> 🔗 **Go deeper:** [Q516. Four-megabyte pages saturate bandwidth, not CPU](#sa-m11/h-q516-four-megabyte-pages-saturate-bandwidth-not-cpu) · [Q91. Two-megabyte feed pages on 3G networks](#perf-m02/h-q91-two-megabyte-feed-pages-on-3g-networks)

### Q333. Physics floor for Sydney to London live audio

> **Scenario.** A social audio app runs live rooms. Speakers in Sydney and London talk through one mixing server in West Europe, with a target of 150 ms from mouth to ear. The cities are about 17,000 km apart. Light in fibre travels about 200 km per millisecond, and real cable routes are longer. What is the lowest possible delay before any processing? Can the target be met, and where would you put the mixing?

> **The idea:** A signal can't travel faster than light in the cable. Work out that lowest delay before you set a target.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** sound must travel half way round the world through cables. That alone uses most of the allowed time. Add the work of recording, encoding, smoothing and playing the audio, and the target cannot be met between Sydney and London. Even worse, the current design also sends Sydney-to-Sydney talk through Europe.

**The everyday analogy:** two choirs in two valleys try to sing one song through a very long speaking tube. However good the singers are, the sound arrives late and they fall out of time. Put a leader in each valley and both choirs sing in time locally. The song across the hills will always be late. Where the analogy fails: a tube carries sound directly. A live audio room also spends time putting the voice into packets and smoothing uneven network timing. The tube has nothing like that.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- **Mouth to ear** is the time from a speaker making a sound until a listener hears it.
- **One way** means in one direction (half a round trip).
- A **jitter buffer** holds a little audio on the listener's side to even out packets that arrive unevenly.
- A **mixing server** combines the speakers' audio into one stream.
- A **forwarding server** (often called an SFU) passes on each stream without decoding it.

**The physics limit:**

- Fibre cable in a straight line: 17,000 km ÷ 200 km per ms = **85 ms one way**. No cable runs straight, so you can never reach even this.
- Measured on Azure's own network (Learn's monthly median round-trip table): Australia East to West Europe is about 264 ms round trip, so about **132 ms one way**. UK South to West Europe is about 11 ms round trip, about 6 ms one way.
- Sydney speaker to London listener through West Europe: about 132 + 6 = **138 ms of network one way**, before either user's home or mobile network.

**The rest of the time (illustrative, typical for live audio):**

| Step | Time |
|---|---|
| Recording one audio frame | about 20 ms |
| Encode and decode | a few ms |
| Mixing (decode, combine, encode again) | about 10 to 20 ms |
| Jitter buffer at the listener | about 30 to 60 ms |
| Local networks at both ends | about 10 to 40 ms |

Adding these to 138 ms gives roughly **210 to 280 ms**. So the 150 ms target **cannot be met** from Sydney to London, wherever you put the servers. Even a perfect straight fibre would leave only 65 ms for everything else.

The bigger problem, which you can fix, is **local pairs**. Two Sydney speakers in the same room now talk through Europe. That is about 264 ms of network round trip alone, compared with perhaps 30 to 60 ms with a nearby server.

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

1. **Put media servers near users and connect them (cascade).** Each speaker connects to the nearest region. The regional servers share streams over one link. Local pairs stay local (well under 150 ms). Pairs on different continents pay the distance once, not twice.
2. **Forward, do not mix, in the middle.** Passing streams on without decoding removes one decode and encode step (about 10 to 20 ms) from every path. Let the listeners' apps mix the few active speakers.
3. **Set honest targets for each path.** For example, 150 ms inside a region, and "best effort, about 250 ms" between continents. Design the room for this: cues for whose turn it is, and a clear "speaking" sign, help talk flow despite the delay.
4. **Guardrail:** measure mouth-to-ear time for each path in production (automatic test calls between regions). Alert when a path goes over its own target.

**3. Key trade-offs**

- **More regions, more servers.** Cascading needs media servers in every large audience region, even when rooms are small.
- **Mixing on the phone** uses its CPU and bandwidth when many people speak at once. Limit the number of active speakers.

**Where this stops working:** when the business really needs under 150 ms between the two halves of the world, for example musicians playing together live. Physics does not allow it. Then you change the product (players take turns, or one side plays over a delayed recording), not the network.

**Edge cases and exceptions:**

- **One speaker and a worldwide audience** is a broadcast, not a conversation. Delay hardly matters. Use one source and deliver from edge servers. Do not spend effort on cascade latency.
- **Mobile users on poor networks** can add 100 ms or more by themselves. Measure each path's target both at the network edge and end to end. Then you know whose delay it is.

#### Follow-up question and quick answer

> **Follow-up:** Would one mixing server half way, say in Asia, help Sydney to London?
>
> **Quick answer:** Not for that pair. A server on the path cannot make the path shorter, and any detour makes it longer. It also makes Sydney-to-Sydney and London-to-London worse than local servers would. Regional servers connected in a cascade are better for every pair.

> 🔗 **Go deeper:** [Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline) · [Q45. New read regions leave Sydney at 310 ms](#perf-m01/h-q45-new-read-regions-leave-sydney-at-310-ms)

### Q334. Ledger working set outgrows memory overnight

> **Scenario.** A bank's ledger database served reads at a p99 of 4 ms for a year. One morning, with no release, p99 jumped to 28 ms. The server has 64 GB of memory for its buffer cache. The account and index pages used each day have just grown past 70 GB after a merger brought new customers. Why does crossing that line cause a sudden drop (a cliff) rather than a slow one (a slope), and what are your options?

> **The idea:** Reads are fast while the data in use fits in memory. Just past that point, many reads go to disk.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the database keeps the most used data in fast memory. After the merger, the data needed each day no longer fits. So some reads must go to much slower storage. The team measures the slowest 1% of reads. A small share of slow reads is enough to make that number jump overnight.

**The everyday analogy:** a library has one big desk that holds 64 books, and readers need 70 different books during the day. Each time someone asks for a book not on the desk, a librarian walks to the basement shelves. That takes much longer than reaching across the desk. Where the analogy fails: a librarian would notice the desk is too small and add a shelf. A database keeps removing and reloading pages without saying anything, until someone looks at the numbers.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- The **buffer cache** (in SQL Server, the buffer pool) is memory where the database keeps recently used **pages**.
- A page is a fixed-size block that data is stored in.
- The **working set** is the data actually used in a period.
- A **cache miss** is a read that must go to storage.
- **p99** is the time that 99% of reads beat.

While the working set fits in memory, almost every read comes from memory. So p99 reflects query work. When it no longer fits, some reads must go to storage.

Here is a rough sum, step by step. It assumes all data is used about equally. If some data is used much more, things are better. If large scans read everything, things are worse.

- Share of the working set that cannot stay in memory: (70 − 64) ÷ 70 ≈ **8.6%**.
- Say a read touches two data pages (illustrative; the upper index levels stay in memory). The chance of at least one miss is 1 − 0.914 × 0.914 ≈ **16%**.

That is the sudden jump (cliff). **p99 only looks at the slowest 1%**. When fewer than 1% of reads go to storage, p99 is a memory time.

Once more than 1% do (here about 16%), p99 becomes a storage time. Storage is about ten or more times slower. Microsoft Learn gives about 5 to 10 ms for Azure SQL Database General Purpose storage.

For the local SSD (fast disk) of Business Critical it gives about 1 to 2 ms on average. Two or three misses one after another, at 5 to 10 ms each, explain 28 ms.

It can be worse. If pages that will be needed again soon are removed, the cache **thrashes** (keeps removing and reloading). Then there are more misses than the simple share. This is very likely if batch jobs or new merger reports read rarely used data through the same cache.

**How to prove it:**

- physical reads per second rise sharply
- page life expectancy (how long a page stays in memory) falls
- `PAGEIOLATCH` waits (sessions waiting for a page from storage) are the largest wait type
- the change starts on the merged customers' first full business day

**2. Production architectural fix**

1. **Today: add memory, if you can resize quickly.** Choose a size with clearly more than 70 GB of cache (say 100 GB, for growth). This brings back the old behaviour fastest. On Azure SQL, memory grows with vCores (virtual cores). Hyperscale offers a memory-optimised premium-series option. Check the current sizes.
2. **Find what reads rarely used pages.** Look for new merger jobs, reports or reconciliation (record matching) scans that read whole tables in business hours. Move them to a readable secondary (a copy used for reading) or to quiet hours. Then they stop pushing busy pages out.
3. **Make the working set smaller.**
   - Page or row compression puts more rows on each page.
   - Delete indexes nobody uses, and make wide ones narrower.
   - Move history of closed or unused accounts to separate partitions or an archive store. Then daily reads touch fewer pages.
4. **Make misses cheaper.** If you cannot avoid misses, faster storage (local SSD tiers) turns a 5 to 10 ms miss into about 1 to 2 ms.
5. **Split the cache by data.** Use read replicas (copies) and send each account range to one of them. Each then caches its own half of the working set, about 35 GB instead of 70 GB.
6. **Guardrail:** add a capacity measure, "daily working set ÷ cache memory", and alert at 80%. Require a capacity check in every merger or migration plan.

**3. Key trade-offs**

- **More memory** is the fastest fix. But you pay every hour, and the next merger brings the problem back.
- **Compression** saves memory and storage but uses more CPU on reads and writes.
- **Replicas by account range** need routing logic. You must also make sure users can read their own recent writes, which are on the primary (main database).

**Where this stops working:** when the working set keeps growing faster than any one machine's memory. Then split the ledger (account records) across several databases (sharding by account). Each part's working set then fits in its own memory.

**Edge cases and exceptions:**

- **After a failover the cache is cold.** After a switch to the backup, the new primary's cache is empty or only partly filled. So p99 may look like this for a while. Warm it by replaying common reads, or accept a known recovery time.
- **Month-end reports change the working set.** The data used on the last business day can be much larger than on a normal day. Size for the worst day of the month, not the average.

#### Follow-up question and quick answer

> **Follow-up:** Why not just put a Redis cache in front of the ledger?
>
> **Quick answer:** A ledger read must show the latest saved balance. A separate cache adds a risk of old data and of failing to remove old entries, on the most sensitive data. Fixing the database's own cache keeps one source of truth. A separate cache suits reference data or read-only statements, not live balances.

> 🔗 **Go deeper:** [Q512. Nightly cold scan flushes the working set](#sa-m11/h-q512-nightly-cold-scan-flushes-the-working-set) · [Taming Azure SQL for the ledger](#sd-storage-engines/h-taming-azure-sql-for-the-ledger)

### Q335. Design reviews that arrive without numbers

> **Scenario.** A banking group's architecture board reviews 200 designs a year. Three of last year's biggest speed incidents came from designs that never gave a peak rate, message size or number of network round trips per transaction. The board wants a one-page estimate in every design without slowing delivery. Which few numbers would you require, how would reviewers check they make sense, and how would you know the rule works?

> **The idea:** A few simple numbers show whether a design can work. Ask for them before the system is built.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** designs are approved without written numbers. Nobody records how busy the system will be, how big its messages are, or how many network trips each transaction makes. Three big incidents came directly from these gaps. The fix is a short, standard set of numbers. It takes an hour to fill in and minutes to check.

**The everyday analogy:** a building inspector asks for the weight calculation before approving a balcony: how many people, how heavy, how far it sticks out. The inspector does not redesign the balcony. Three numbers and one multiplication show whether it can hold a party of twenty. Where the analogy fails: the law fixes a balcony's load limit. A system's load grows with the business. So you must check the numbers again after launch, not only at approval.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- A **peak rate** is the busiest load you expect, in requests or messages per second.
- **Payload size** is the bytes in each request and response.
- A **round trip** is one request across the network and its reply.
- **Sequential** round trips happen one after another, so their times add up.
- An **estimate** here means rounded sums, correct to within about two times.

Incidents like these come from sums nobody did. The review form asked about parts and security, not about quantities. Multiplying a few numbers finds most of the risks:

| Check | Formula | What it catches |
|---|---|---|
| Bandwidth | peak rate × payload | full network links and nodes |
| Latency floor (lowest possible time) | sequential round trips × round-trip time | time targets broken by the design itself |
| Concurrency (work in progress at once) | peak rate × response time (Little's law) | limits on pools, threads and quotas |

**Worked example** (an illustrative payment design):

- 2,000 transactions a second × 40 KB = 80 MB a second. This is fine.
- But 6 calls one after another to a service in another region × 80 ms round trip = 480 ms, against a 300 ms budget. You can see this failure on the page before any code is written.
- And 2,000 a second × 0.5 s = 1,000 calls at once to a partner that allows 400. That is a second failure.

**2. Production architectural fix**

1. **Require one page with seven numbers.**
   - peak rate (busiest 15 minutes, now and in three years)
   - payload sizes (typical and largest)
   - sequential round trips per transaction on the critical path (the chain that decides total time), and where each goes (same zone, other region, third party)
   - the latency target and percentile
   - data growth and the daily working set (data used each day)
   - the tightest limit in a service you call (a concurrency cap, quota or rate limit)
   - the spare capacity (headroom) at peak
2. **Give reviewers a ten-minute check.** Use the three formulas above. Compare with the numbers every engineer should know (memory, same-region and cross-region round trips). Compare the peak with today's telemetry for a similar system. Question the ratios: a peak-to-average ratio outside 2 to 10 times needs an explanation.
3. **Make it quick to fill in.** Give a template with the formulas built in, and links to telemetry queries that show current peaks for existing systems. Domain architects (architects for a business area) help the first few teams.
4. **Ask less from low-risk designs.** Tier-1 (most critical) payment and ledger designs need the full page and a reviewer's approval. Low-risk internal tools need only peak rate and payload. Most designs should not wait for the review board at all. A domain architect checks the page when free.
5. **Check again after launch.** At 90 days, compare the estimate with real production numbers. An estimate within 2x is good. A 10x miss gets a short blameless review (no blame on people) of the assumption, not of the author.
6. **Who decides:** the board chair (chief architect) makes the page compulsory. Domain architects own the reviews. The SRE (reliability) or platform team provides the telemetry queries and the 90-day comparison.

**How to know it works:** track four numbers every quarter:

- share of designs with a complete page (target over 95% within two quarters)
- share of estimates within 2x at 90 days
- performance incidents caused by a number nobody stated (target zero)
- median review waiting time (it must not rise, or teams will avoid the rule)

**3. Key trade-offs**

- **More forms can lead to box-ticking.** Keep it to one page and seven numbers. Reject long essays.
- **Estimates can give false confidence.** A neat number can hide a wrong assumption. That is why the 90-day comparison matters more than the first review.

**Where this stops working:** for really new workloads with no similar telemetry (a new product line, a new AI service). Estimates there are guesses. The rule should require an early load test and a launch in stages, not trust the page.

**Edge cases and exceptions:**

- **Supplier limits hidden in contracts.** Concurrency and rate limits are often in commercial contracts that architects never see. Ask the buying (procurement) team to add them to a shared list.
- **Combined risk.** Twenty designs that each use 10% of a shared database are fine one at a time and fail together. The board should keep a running total for shared platforms.

#### Follow-up question and quick answer

> **Follow-up:** A delivery lead says the page will add a week to every project. What do you answer?
>
> **Quick answer:** Measure it. Try it on 20 designs and publish the median time to fill in the page and the review waiting time. If the page takes more than an hour or two, the template is wrong, not the rule. Fix the template.

> 🔗 **Go deeper:** [Common estimation mistakes](#sd-numbers/h-common-estimation-mistakes) · [Q183. Nine hundred APIs with no shared definition of fast](#perf-m04/h-q183-nine-hundred-apis-with-no-shared-definition-of-fast)

### Q336. Store tills over lossy links to the cloud

> **Scenario.** A retail group wants every checkout till in its 1,200 stores to call a cloud price and offer service directly, removing the in-store servers. Store links have round trips of 40 to 120 ms, and rural stores on 4G lose 2% of packets at busy times. The target from scan to price on screen is 300 ms, with one call per scan. Can cloud-only work, what do the network numbers mean, and what would you keep in the store?

> **The idea:** A call to the cloud depends on the store's network every time. Keep needed data in the store.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every time a cashier scans an item, the till would ask a computer far away for the price. On good network links that is fast enough. But on busy rural links some messages get lost and must be sent again, so the price appears late. If the link fails, the till cannot price anything and customers cannot pay.

**The everyday analogy:** a small local shop phones head office to check the price of every item. On a noisy line, every few calls need "sorry, say that again". When the line is down, the shop cannot sell at all. A printed price list behind the counter, updated each morning, means the phone is only a backup. Where the analogy fails: a printed list can become old without anyone noticing. A till can check its price file's version and age automatically.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- **Round-trip time** (RTT) is the time for a message to reach the cloud and the reply to come back.
- **Packet loss** is the share of network packets that never arrive and must be sent again.
- The **retransmission timeout** is how long the sender waits before sending a lost packet again.
- A **handshake** is the set of round trips needed to open a secure connection.

**Best case, connection already open:** one round trip of 40 to 120 ms, plus service and till time (say 50 ms, illustrative), fits in 300 ms.

**New connection:** TCP needs one round trip to connect. TLS 1.3 (encryption) needs another. Then comes the request's own round trip: 3 × 120 ms = **360 ms**. That is over budget before any work. So connections must be kept open and ready.

**Packet loss, step by step:**

- A small request and reply is about four packets (illustrative). With 2% loss, the chance that at least one is lost is 1 − 0.98^4 ≈ **8%** of scans.
- A short exchange has too few later packets to trigger fast recovery. So it often waits for a retransmission timeout. RFC 6298 (the internet standard) recommends at least 1 second. Linux has long used about 200 ms.
- So about 8% of scans in those stores take 120 + 200 ms or more. That is **over 300 ms, about one scan in twelve**, at exactly the busiest times.

**Link failure:** with prices only in the cloud, a store that loses its link cannot sell. With 1,200 stores, a lost link somewhere happens often, not rarely.

So the cloud can be the **source of truth** (the master data). It should not be on the **hot path** (the live step) of every scan.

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

1. **Keep a local copy of prices and promotions on each till** (or on a small device in the store that tills share). Store prices usually change a few times a day. One store's file is probably small enough to keep locally (measure it). A scan then becomes a local lookup that takes microseconds.
2. **Send changes as versioned deltas** (only what changed, with a version number). The cloud publishes changes per store. Each till applies each change all at once and reports its version. Set a goal for how fast changes arrive, for example 99% of stores up to date within 5 minutes. Alert on stores that fall behind.
3. **Call the cloud only where it adds value.** Personal offers, loyalty balances and basket-level promotions can be checked when the total is calculated. Use a short timeout and a local fallback (apply the standard promotion and correct it later).
4. **Remove the in-store servers, not the in-store data.** The large servers go. The price data stays on hardware the store already has.
5. **Measure per store.** Track scan-to-price p99 and price-file age, by store and link type. Try it first in city stores, then rural ones, then all 1,200.
6. **Who decides and how success is measured:** retail operations and enterprise architecture own the design together. Success means:
   - scan-to-price p99 under 300 ms in every store
   - no sales lost because a link failed
   - price files no older than the update goal allows

**3. Key trade-offs**

- **Two copies of prices.** Local copies can be out of date. A till that charges a different price from the shelf label harms customer trust and breaks rules. So monitor freshness on each till.
- **Till software now stores state (data).** Updates, storage and version checks add work for the team that runs the till platform.

**Where this stops working:** when prices really are per customer and live (changing prices, a personal offer on every item). Then each scan needs fresh personal data. The design moves to a stronger pricing engine in the store, or better network links in the stores that need them.

**Edge cases and exceptions:**

- **Price changes at a set time.** A promotion that starts at 09:00 must start on every till at 09:00, not when the change arrives. Send changes early with an "effective from" time.
- **Links that are slow but not down.** A 4G mobile link with 10% loss is worse than a link that is clearly offline, because tills keep trying. Use a short timeout, and switch to local-only mode when loss continues.

#### Follow-up question and quick answer

> **Follow-up:** Could HTTP/3 over QUIC (a newer web protocol) fix packet loss, so you can stay cloud-only?
>
> **Quick answer:** It helps. It can recover from loss somewhat faster, and loss on one stream does not block the others. But a lost packet still costs at least one extra round trip, and it does nothing when the link is down. It is a good improvement for the cloud calls you keep, not a reason to remove the local copy.

> 🔗 **Go deeper:** [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know) · [Q129. 900 stores outgrow a single VPN Gateway](#sa-m03/h-q129-900-stores-outgrow-a-single-vpn-gateway)

> **Mini-challenge:** A social app has a new design for its stories tray, with a 400 ms target. The phone opens a new TLS 1.3 (encrypted) connection to the API, with a 100 ms round trip. The API then calls a profile service in another region 3 times, one after another, at 80 ms per round trip. The reply carries 30 stories, each with 150 KB of small preview images inside it. Peak is 4,000 trays a second. Each API node may send 12.5 Gbit/s (illustrative). Which numbers break the design before anyone writes code?

<details><summary>Answer</summary>

Two formulas from [Q335](#perf-m07/h-q335-design-reviews-that-arrive-without-numbers) are enough.

**Latency floor (sequential round trips × round-trip time):**
1. New connection: TCP, then TLS 1.3, then the request: 3 × 100 = 300 ms ([Q336](#perf-m07/h-q336-store-tills-over-lossy-links-to-the-cloud)).
2. Profile calls: 3 × 80 = 240 ms.
3. Total: 540 ms of waiting. This is over budget before any work.

**Bandwidth (peak rate × payload):**
1. Per tray: 30 × 150 KB = 4.5 MB.
2. At peak: 4,000 × 4.5 MB = 18 GB a second, about 144 Gbit/s.
3. 144 ÷ 12.5 means about 12 nodes running completely full. That is the flat line of [Q332](#perf-m07/h-q332-category-pages-saturate-node-network-before-cpu).

The fix:

- keep connections open (one round trip, 100 ms)
- get all profiles in one parallel batch, or cache them in the same region (80 ms at most)
- send thumbnail (small preview image) links, and let a CDN (servers near users) deliver the images

At an illustrative 2 KB a story, 4,000 × 60 KB = 240 MB a second, about 1.9 Gbit/s. The lowest possible time then falls to about 180 ms.

</details>

## Caching fundamentals: hit ratios, TTLs and warm-up (Q337–Q344)

### Q337. From 90 to 95 percent hit ratio halves database load

> **Scenario.** A fashion shop's product page cache has a 90% hit ratio. Hits take 1 ms and misses 40 ms. At peak the database takes 6,000 misses a second and is overloaded. The team plans to double the database size. A colleague says a 95% hit ratio would do the same. Why is the miss ratio the number that matters? What would 95% mean for database load and average delay, and how might you reach it?

> **The idea:** The database only sees the misses. Going from 10% misses to 5% halves its load.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shop keeps copies of product pages in a fast memory store (a cache). But one visit in ten still goes to the database, and at busy times that is too many. The team wants a database twice as big. A colleague thinks that answering a few more visits from the cache would help just as much, for less.

**The everyday analogy:** a pharmacy keeps the medicines behind the counter that cover 90% of requests. The clerk walks to the back storeroom for the rest, and is very busy. A second storeroom clerk halves the pressure. So does stocking the front shelf so well that only one customer in twenty needs the storeroom. Where the analogy fails: a shelf never empties itself. A cache can lose everything in one restart, and then every customer goes to the storeroom at once.

#### Architectural answer

**1. Root cause / core challenge**

First, some plain definitions:

- A **hit** is a read the cache can answer. The **hit ratio** is the share of reads that are hits.
- A **miss** is a read the cache cannot answer, so it goes to the database. The **miss ratio** is 1 minus the hit ratio.
- The database only sees misses. So its load is **total reads × miss ratio**.

Work out the total traffic from the scenario:

- 6,000 misses a second ÷ 0.10 miss ratio = **60,000 reads a second**.

Now raise the hit ratio from 90% to 95%:

- The miss ratio falls from 10% to 5%.
- Database load = 60,000 × 0.05 = **3,000 a second**. That is half of today's load.

Hits went up by only 5 points, which sounds small. But misses **halved**. Doubling the database tier also gives each half 3,000 a second. So the colleague is right.

Average latency is a weighted average of hits and misses:

- At 90%: 0.90 × 1 ms + 0.10 × 40 ms = 0.9 + 4.0 = **4.9 ms**.
- At 95%: 0.95 × 1 ms + 0.05 × 40 ms = 0.95 + 2.0 = **2.95 ms**, about 40% lower.

A less busy database also answers misses faster, so the real gain is larger. But **p99** (the time that 99 of 100 reads beat) is still a miss at 95%. So it only improves as much as misses get faster.

**How to prove where the misses come from:** tag every miss with a reason:

- never cached
- expired
- removed to make space
- invalidated (deleted on purpose because the data changed)
- a different form of the key (the same product cached once per language or query string)

Compare this with the Azure Managed Redis metrics **Cache Misses**, **Expired Keys** and **Evicted Keys**.

**2. Production architectural fix**

1. **Measure for a week before you buy anything.** The list of miss reasons tells you which fix will work.
2. **Misses from expiry: keep entries longer and delete on change.** A **TTL** (time to live) is how long an entry stays before the cache deletes it. When a product changes, publish a "product changed" event and delete that key. Then the TTL can be hours. Add a small random spread (jitter) so entries do not all expire together.
3. **Misses from eviction: fix memory first.** Eviction means the cache removes entries to make room. Make values smaller (remove unused fields, compress) or add memory. Check the eviction policy. The Azure Managed Redis default is `volatile-lru`, which only removes keys that have a TTL. Keys without a TTL stay in memory for good.
4. **Many forms of one key: cache once, build the page per request.** Cache the main product data once. Keep language, price and stock as small separate keys with their own TTLs. Remove query parameters that do not change the response.
5. **Fewer repeated misses.** With .NET `HybridCache`, only one caller per key, per instance, loads from the database. The others wait.
6. **Guardrail.** Alert on **misses per second** against the tested spare capacity of the database, not on hit ratio alone.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Double the database | No code. Also helps when the cache fails | Paid every hour. Hides the miss problem |
| Longer TTL with deletion on change | Halves misses cheaply | A lost change event shows old details |
| More cache memory | Fewer misses from eviction | Each extra step of size helps less |

**Where this stops working:** maybe most misses left are cold reads of rarely viewed products, each viewed once a day. Then no change to TTL or memory helps. The database tier or a read replica (a copy used for reading) must take them.

**Edge cases and exceptions:**

- **A higher hit ratio makes the system depend on the cache.** At 95%, an empty cache sends the database 60,000 reads a second instead of 3,000. That is 20 times its load. Plan for cache failure before you celebrate (see Q344).
- **The server's hit ratio can mislead.** The Redis figure counts reads from every client, including health checks and batch jobs. Measure the product-detail path on its own.

#### Follow-up question and quick answer

> **Follow-up:** 95% halves the database load. Will it also halve page p99?
>
> **Quick answer:** No. p99 is still a miss at 95%. It only improves as much as a less busy database answers faster. To improve p99, make misses cheaper: add a better index, or show a slightly old copy while you refresh it.

> 🔗 **Go deeper:** [1. Why cache: the numbers](#sd-caching/h-1-why-cache-the-numbers) · [Q87. Ninety Redis clusters and a 61 percent median hit ratio](#perf-m02/h-q87-ninety-redis-clusters-and-a-61-percent-median-hit-ratio) · [Q511. volatile-lru with no TTLs rejects writes](#sa-m11/h-q511-volatile-lru-with-no-ttls-rejects-writes)

### Q338. Six-hour TTL expires 30 million entries at once

> **Scenario.** A social network's nightly job warms its profile-card cache at 04:00. It loads 30 million entries with a six-hour TTL. Every day at about 10:00, the profile database jumps to 100% CPU for several minutes. Profile p99 jumps from 20 ms to 1.5 s, although traffic is steady. What makes the misses happen together? How would you change the TTL and refresh design so entries expire at different times?

> **The idea:** Entries saved at the same time with the same lifetime expire together. Add some random time to each.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every night a job fills the cache with 30 million profile cards. Each one is marked "delete after six hours". So at about ten in the morning they all expire together. The database is flooded, and profiles take more than a second to appear.

**The everyday analogy:** a bakery bakes every loaf at 4 a.m. and marks them all "sell within six hours". At 10 a.m. all the bread is thrown away at once. The baker must bake everything again while a queue goes out of the door. If the loaves have different times, the baker replaces a few trays at a time all day. Where the analogy fails: the cache only "bakes" an entry again when someone asks for it. So the rush depends on what people read at 10:00, and the new entries all count their six hours from 10:00.

#### Architectural answer

**1. Root cause / core challenge**

The **TTL** (time to live) is how long the cache keeps an entry before deleting it. The job set the same TTL on every entry within a short time window. So the entries also expire within a short window: 04:00 + 6 hours = **10:00**. Traffic is even, but **expiry** is not.

Here is the size of the wave, assuming the load took 20 minutes (illustrative):

- 30,000,000 entries ÷ 1,200 seconds = **25,000 expiries a second** around 10:00.
- Every read of a popular profile in those minutes is a **miss** (the cache cannot answer) and goes to the database.
- If 100 users read the same popular profile in that second, all 100 query the database. This is a **stampede** (many requests rushing for the same thing).

There is a second trap: the **echo**. The misses at 10:00 refill the cache with new six-hour TTLs. So the busy entries now all expire at about **16:00**. The wave gets smaller each time, but keeps coming back.

**How to prove it:** draw the Azure Managed Redis **Expired Keys** and **Cache Misses** metrics per minute next to database CPU. The 10:00 spike matches expiries, not traffic. If you sample some keys, their remaining TTLs are close together.

**2. Production architectural fix**

1. **Stop tomorrow's spike: add jitter to the warm job.** (The warm job fills the cache in advance.) Set each entry's TTL to 6 hours plus or minus a random 20%. Expiry then spreads over 4.8 to 7.2 hours, which is 8,640 seconds. 30,000,000 ÷ 8,640 = about **3,500 expiries a second**. Only the entries that are read cause misses.
2. **Add jitter on every write, not only in the job.** The cache-aside path must add jitter too. In that path, you read the cache; on a miss you load from the database and write it back. If it adds no jitter, the echo returns.
3. **Refresh before expiry.** Give each entry a **soft expiry** that comes before its real TTL. A read after the soft expiry gets the cached copy and starts one refresh in the background. Users never wait, and refreshes follow real reads.
4. **Join repeated misses into one.** Allow only one database load per key at a time. Use a lock key in Redis, or .NET `HybridCache`, which manages callers inside one instance. Everyone else waits for that one result.
5. **Delete on change, and make the TTL longer.** A profile changes rarely. Publish a "profile changed" event and delete the key then. The TTL is only a safety net, such as 24 hours with jitter.
6. **Ask if you need the warm job.** Warm only the most read cards, or remove the job once refresh-before-expiry is working.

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

- **Jitter** is one line of code. Some entries expire earlier than before, so there are slightly more refreshes in total.
- **Soft expiry** means a user may see a card that is a few seconds older. That is fine for profile cards. It is not fine for privacy settings, so delete those when they change.
- **Single-flight loading** (only one loader at a time) adds a lock or a waiting step. A stuck loader must time out, or readers wait on it.

**Where this stops working:** the cache may be too small for the morning's working set (data people read). Then misses come from **eviction** (entries removed to make space), not expiry. Jitter changes nothing, and the fix is more memory or smaller entries.

**Edge cases and exceptions:**

- **The job runs again after a failure.** A retry at 05:30 makes a second wave at 11:30. Jitter in the job fixes both runs.
- **A famous person's profile still causes a stampede.** Jitter spreads different keys, not many readers of one key. Single-flight loading is what protects the busiest keys.

#### Follow-up question and quick answer

> **Follow-up:** Why not just give the profile cards no TTL at all?
>
> **Quick answer:** Then nothing leaves the cache except by eviction. With the Azure Managed Redis default policy `volatile-lru`, keys without a TTL cannot be evicted. So memory fills up and writes fail. Keep a long TTL with jitter as a safety net, and use change events to keep data fresh.

> 🔗 **Go deeper:** [6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) · [TTL jitter helper](#sd-caching/h-ttl-jitter-helper) · [Q517. Homepage stampede on a 1.8-second rebuild](#sa-m11/h-q517-homepage-stampede-on-a-1-8-second-rebuild)

### Q339. Cache misses for merchants not on the risk list

> **Scenario.** A payment processor's fraud service checks each payment's merchant against a risk list cached in Redis. The hit ratio is only 38%, because most merchants are not on the list at all. So every check for a clean merchant misses and goes to the database. Should you cache the "not found" answers? How long can such an answer live, when a merchant can be added to the list at any time? What other options would you compare?

> **The idea:** "Not found" is also an answer worth caching. How long it may live depends on how soon a new entry must count.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** for every card payment, the fraud service asks "is this shop on our risk list?" The cache only remembers risky shops. So for the 62% of payments at normal shops, it has no answer and asks the database every time.

**The everyday analogy:** a nightclub doorman has a list of banned guests. When a guest is not on it, he phones head office to check again, every time, so the queue moves slowly. A "checked, OK" stamp on the hand would help. But someone might be banned five minutes after the stamp. Where the analogy fails: every doorman can have a copy of the full risk list, updated by radio within seconds. Then he can trust "not on the list" as an answer.

#### Architectural answer

**1. Root cause / core challenge**

Some plain words:

- The **hit ratio** is the share of lookups the cache can answer.
- A **negative result** is the answer "not found". Most caches store only positive results, the things that exist.
- **Negative caching** means storing "not found" too, with an expiry time.

Here the cache stores only merchants on the list. A safe merchant has no key, so its lookup always misses. With 10,000 checks a second (illustrative):

- Misses = 10,000 × (1 − 0.38) = **6,200 database lookups a second**. Almost all return "not found", and each adds a round trip to the payment.

The real question is **how old a "not found" answer may be**. Say a merchant is added while a cached "not found" still exists. Its payments pass this check until the entry expires. That time is a **risk exposure**, and the risk team should decide how long it may be.

**How to prove it:** count checks by result, and the database queries the fraud service sends. Measure the list too: how many entries, and how many changes a day.

**2. Production architectural fix**

1. **If you cache "not found", keep it only as long as the risk team accepts.** Take a "not found" with a 60-second TTL (illustrative). It means one lookup a minute for each busy merchant. Get agreement to 60 seconds in writing.
2. **Make new additions replace "not found".** When the risk team adds a merchant, the same operation writes the positive entry to the cache. It replaces any "not found". Then the TTL only covers rare timing clashes, not normal additions.
3. **Better: keep the whole list, not single lookups.** A risk list is usually small compared with all merchants. Load it **in full** into memory in every fraud pod, as a set, with a version number. When the set is complete, "not in the set" *is* the answer. There is no miss, no database call and no network call. Keep it fresh with change events. Also reload it in full every few minutes as a safety net.
4. **Fail safely when the copy is old.** If a pod's copy is older than the agreed time, it asks the database, or reports that it is not ready.
5. **Another option: a Bloom filter.** A **Bloom filter** is a small pattern of bits that answers "definitely not in the set" or "maybe". It never misses a real member, so only the "maybe" answers go to the database. Azure Managed Redis offers it through the RedisBloom module on the Memory Optimized, Balanced and Compute Optimized tiers. On Redis 7.4 you choose modules when you create the instance. A filter inside your own process also works.
6. **Guardrail.** Alert on the age of the list in each pod. In every release, test "add a merchant, then pay there".

**3. Key trade-offs**

| Option | Database lookups | Risk of old data | Cost |
|---|---|---|---|
| Cache "not found" with TTL | One per merchant per TTL | Up to the TTL, unless additions replace it | Many keys for safe merchants |
| Full list in memory | None | Seconds, using events, with a version check | Memory in each pod. Reload code |
| Bloom filter | Only for "maybe" | New members must be added at once | Removing is hard. A false "maybe" costs a lookup |

**Where this stops working:** the list may grow to tens of millions. Or "risk" may become a score from a model, not just being on a list. Then a full copy in each pod no longer makes sense. Cache scores with short TTLs instead.

**Edge cases and exceptions:**

- **Merchant IDs written in different ways.** "M-0042" and "m0042" become two keys. One may be on the list while the other is cached as safe. Put IDs into one standard form before every lookup and write.
- **Random IDs fill the cache.** A caller sending invented merchant IDs creates millions of "not found" keys. Cache "not found" only for IDs that exist in the merchant register.
- **Bloom filters cannot forget.** A merchant removed from the list stays a "maybe" until you rebuild the filter. This only costs extra lookups, never a missed fraud check. Still, rebuild on a schedule.

#### Follow-up question and quick answer

> **Follow-up:** A reader got "not found" from the database just before a merchant was added. It then wrote that to the cache just after. How do you stop this old "not found"?
>
> **Quick answer:** Write each entry with the list version it was read at, and never overwrite a newer version. Or delete the key again one second after each addition. With the full list in memory and a version check, this timing clash cannot happen at all.

> 🔗 **Go deeper:** [7. Failure mode 2: cache penetration](#sd-caching/h-7-failure-mode-2-cache-penetration) · [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Q85. Blocked cards still approved from a 15-minute cache](#perf-m02/h-q85-blocked-cards-still-approved-from-a-15-minute-cache)

### Q340. Reading the cache size curve after user growth

> **Scenario.** A social app's 64 GB Redis cache of user profiles had a 94% hit ratio until daily users grew by half. It is now 78%. You replay a day of real keys against simulated cache sizes. This gives 88% at 96 GB, 93% at 128 GB and 95% at 256 GB. How do you read this curve, and how do you choose the size that pays for itself? Could a different eviction policy (what gets removed first) change the answer?

> **The idea:** A bigger cache helps less with each step once the popular data fits. Compare what each extra hit saves with its cost.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after the number of users grew by half, the profile cache answers far fewer requests. A simulation shows how much a bigger cache would help. The team must decide how much memory is worth buying.

**The everyday analogy:** a family's fridge held a week of food until relatives moved in. Now many meals need a trip to the shop. A slightly bigger fridge fixes most of this. A fridge twice that size mostly holds jars nobody opens. Where the analogy fails: a fridge does not choose what to throw out. A cache does, and a smarter rule for what to keep can work like extra shelf space.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- The **working set** is the data that people actually read in a period. If it fits in the cache, most reads hit.
- **Eviction** means the cache removes an entry to make room. The **eviction policy** decides which one.
- A **hit-ratio curve** shows the hit ratio you would get at each cache size.

Growth pushed the working set above 64 GB. So the cache now removes entries that people still read. Read the curve as **misses**, because only misses reach the database:

| Size | Hit ratio | Miss ratio | Database load compared with today |
|---|---|---|---|
| 64 GB | 78% | 22% | 100 |
| 96 GB | 88% | 12% | 55 |
| 128 GB | 93% | 7% | 32 |
| 256 GB | 95% | 5% | 23 |

Now look at what each extra step gives:

- 64 to 96 GB: misses fall 10 points for 32 GB, about **0.31 points per GB**.
- 96 to 128 GB: 5 points for 32 GB, about **0.16 points per GB**.
- 128 to 256 GB: 2 points for 128 GB, about **0.016 points per GB**, a tenth of the step before.

The **knee** (the point where the gain becomes small) is at about 128 GB. After it, each gigabyte gives very little.

One clue: users grew by half, and 64 × 1.5 = 96 GB. Yet 96 GB gives 88%, not the old 94%. So the working set grew **faster** than the users. Check whether entries got bigger before you buy memory.

**2. Production architectural fix**

1. **Turn points into money.** With 100,000 reads a second (illustrative), the four sizes send 22,000, 12,000, 7,000 and 5,000 reads a second to the database. Choose the biggest step where the extra memory costs less than the database capacity it saves. Here that is almost certainly 128 GB, not 256.
2. **Make entries smaller before you buy memory.** Remove fields the profile card does not show, and compress the rest. Halving the entry size moves you along the curve as if the cache had doubled. Microsoft Learn says each key also has about 50 to 100 bytes of overhead. So simulate in bytes, not in number of entries.
3. **Check the eviction policy matches your simulation.** Azure Managed Redis uses `volatile-lru` by default. It removes the least recently used key **that has a TTL** (time to live). Keys without a TTL are never removed and keep using memory. `allkeys-lru` lets any key be removed.
4. **Test LFU in the simulator.** **LRU** (least recently used) keeps what was read most recently. **LFU** (least frequently used) keeps what is read most often. Say a nightly job reads many profiles once. LRU then removes regularly read profiles to keep those. If LFU at 96 GB does as well as LRU at 128 GB, changing the policy is cheaper. The Azure Managed Redis policy list I could confirm does not include LFU, so check the current docs first.
5. **Guardrail.** Run the replay again every quarter, or when daily users grow by more than about 20% (illustrative). The curve moves right as you grow.

**3. Key trade-offs**

- **128 GB** wins back most of the loss and is probably the best point.
- **256 GB** gains two points. It is worth it only if database reads are very costly, or you need space for next year.
- **Flash Optimized tier:** Microsoft Learn says it moves data that is read less often from RAM to NVMe storage (fast disk). This costs some speed. It may suit a large amount of data that is read only sometimes.
- **Smaller entries** cost engineering time and some CPU for compression, but they help at every size.
- **A policy change** costs nothing to run, but you must prove it in the replay first.

**Where this stops working:** if most misses left are first-time reads (new users, rarely viewed profiles), the curve becomes flat and no size helps. Then make misses cheaper, for example with a read replica or a lighter query.

**Edge cases and exceptions:**

- **A one-day replay misses weekly patterns.** Weekends and live events read different profiles. Replay a full week.
- **Memory metrics count twice.** With high availability (a standby copy) on, the Used Memory metric includes the copy's memory. So it can read about twice the data size. Use Used Memory Percentage when you compare.

#### Follow-up question and quick answer

> **Follow-up:** The finance team asks: why not buy 256 GB once and stop worrying about growth?
>
> **Quick answer:** Because the curve moves as you grow. 256 GB gains two points today and loses them as users increase, while you pay every hour. Buy up to the knee now, make entries smaller, and run the replay each quarter. Then the next step is a planned decision, not a rushed reaction.

> 🔗 **Go deeper:** [13. Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [10. Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Q334. Ledger working set outgrows memory overnight](#perf-m07/h-q334-ledger-working-set-outgrows-memory-overnight)

### Q341. Every deployment empties 40 in-process caches

> **Scenario.** A retail bank's account-summary API keeps a small cache of product and rate data inside each pod, in front of a shared database. The service is released twice a day by replacing 40 pods one group at a time, and each new pod starts with an empty cache. During every release the database takes three times its normal load and p99 doubles for about 15 minutes. Why does a normal release cause this, and how would you warm or redesign the cache?

> **The idea:** A new pod starts with an empty cache. Replacing many pods sends their reads to the database.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each of 40 copies of the service keeps its own private memory of product and tariff (price rule) details. Every release replaces all 40. Each new copy starts with nothing, so it asks the database for everything again. Customers then wait twice as long for a quarter of an hour.

**The everyday analogy:** a restaurant replaces its cooks one by one at each shift change. Each new cook finds an empty work table and goes to the storeroom, so the storeroom door gets blocked. Giving each new cook a ready set of ingredients stops the rush. Where the analogy fails: forty cooks would not each fetch their own copy of the same recipe card. Forty pods (running copies) each load the same tariff rows separately.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- An **in-process cache** lives in one pod's own memory. Nothing outside the pod can use it, and it is lost when the pod stops.
- A **rolling deployment** replaces pods a few at a time, so the service keeps running.
- A **cold** pod has an empty cache. A **warm** pod has a full one.

Two effects add together:

1. **Cold pods miss much more.** Illustrative numbers: a warm pod misses 5% of reads. A new pod misses about 60% in its first few minutes.
2. **Every pod loads the same data separately.** Product and tariff data is the same for every pod. But 40 pods fetch the same rows 40 times.

Here is the load, if each pod takes the same share of traffic:

- Normal: 40 pods × 5% = **2.0** units of database load.
- During the rollout, with about 6 pods cold at any moment: 34 × 5% + 6 × 60% = 1.7 + 3.6 = **5.3** units.
- 5.3 ÷ 2.0 is about **2.7 times**. This is close to the three times that was seen.

The database queues requests under this load. So even warm pods slow down, and p99 (the time 99 of 100 requests beat) doubles.

**How to prove it:** draw tariff and product queries per second against the rollout timeline. Also draw the hit ratio per pod, which starts at zero on each new pod and climbs.

**2. Production architectural fix**

1. **Today: slow the rollout.** Replace fewer pods at once (`maxSurge` and `maxUnavailable` in the Kubernetes rollout settings). Then fewer cold pods exist at the same time.
2. **Warm up before "ready".** Load the reference data when the pod starts, before it passes its **readiness probe**. That is the health check that decides if the pod gets traffic. In .NET, use a hosted service (a start-up task) that waits for the load before the server starts. Add a readiness check on the loaded version. A pod then joins warm.
3. **Load from a snapshot, not the database.** Product and tariff data change rarely and are small. When the data changes, publish a versioned snapshot (full copy) file to Blob Storage (Azure file storage). Each pod reads the whole snapshot when it starts. It gets a complete copy, with no misses and no database load at all. Change events update the copy between snapshots.
4. **Add a shared cache for data you cannot load in advance.** Put Azure Managed Redis (a shared cache service) behind the in-process cache. For example, use .NET `HybridCache` with Redis as the second level. A new pod's local misses then go to Redis, which is already warm, not the database.
5. **Guardrail.** The pipeline watches database load during each deployment. It pauses the rollout if load goes above an agreed level.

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
| Slower rollout | No code change | Deployments take longer |
| Warm up before ready | Pods join warm | Start-up takes a few seconds longer. Health probes must allow for it |
| Snapshot file | No database load at start-up | Needs a publishing step. Snapshot can be minutes old |
| Shared Redis layer | Covers data you cannot load in advance | One more network step and one more dependency |

**Where this stops working:** if the cache in each pod holds large or per-customer data, such as account balances, you cannot load it in advance. Then the shared Redis layer does the work, and the in-process cache should stay small.

**Edge cases and exceptions:**

- **Adding pods is like a deployment.** When the autoscaler adds 10 pods at peak, they start cold. The same warm-up-before-ready step protects you, and matters even more then.
- **Forty pods loading from the database at once is a stampede.** Suppose each pod builds the snapshot from the database at start-up. Then 40 pods run the same heavy query. Build it once, separately.
- **Different snapshot versions.** During a rollout, pods may hold different tariff versions. Record the version, so support can tell which one a customer saw.

#### Follow-up question and quick answer

> **Follow-up:** Why not remove the in-process cache and read everything from Redis?
>
> **Quick answer:** You could, and deployments would stop hurting the database. But each read then needs a network round trip, about a millisecond instead of microseconds. This data changes only a few times a day. Keep a small local copy, loaded in advance, for the fixed data, and use Redis for the rest.

> 🔗 **Go deeper:** [Q447. Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10) · [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod) · [Q249. Fresh ranking pods take full traffic cold](#perf-m05/h-q249-fresh-ranking-pods-take-full-traffic-cold)

### Q342. Large cached values push Redis p99 to 15 ms

> **Scenario.** A marketplace caches full product pages in Redis as single values of up to 1.5 MB. The hit ratio is 97%. Yet cache-read p99 is 15 ms, against 1 ms for small keys. The cache nodes' network is close to its limit at peak. Why does value size slow every user of those nodes, and how would you change what is cached?

> **The idea:** A very large value takes longer to send and fills the network. Other reads on the same server have to wait.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the cache finds pages quickly, but each page is huge. Moving them over the network blocks the connection. So even tiny lookups that should take a millisecond wait behind them.

**The everyday analogy:** an office building has one lift. Most people go one floor with a cup of coffee. But a moving company keeps loading sofas into it. Each sofa trip takes minutes, and everyone with coffee waits downstairs, though their own ride is short. Where the analogy fails: a lift carries one load at a time. A network link carries many at once. It just slows them all down as it gets close to full.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- A **serialised value** is an object turned into bytes so it can be stored. Here it is a whole product page.
- **Bandwidth** is how many bytes a network link can carry per second.
- **p99** is the time that 99 of 100 reads beat.

The time to send data grows with its size. Take an example link of 10 Gbit/s, about 1.25 GB a second:

- A 1 KB value takes about **0.001 ms** to send.
- A 1.5 MB value takes 1.5 ÷ 1,250 seconds = **1.2 ms**, before any waiting.

Now the total load on the link. Say there are 5,000 page reads a second, 600 KB each on average (illustrative). That is 3 GB a second, about **24 Gbit/s**.

This is more than the example link. So the cache needs several nodes (servers), each running near its limit. As a link gets close to 100% use, waiting time rises sharply.

Any busy server slows down by the same queueing rule.

Big values hurt **everyone** on these nodes in three ways:

1. **Shared link.** Small reads wait behind big transfers on the node's network.
2. **Shared connection.** Clients send many requests down one connection and read the replies in order. Microsoft Learn gives this example: a large reply A delays a small reply B behind it. B can then time out, even though Redis answered it quickly.
3. **Shared work.** Redis does commands one after another. So copying a 1.5 MB reply delays the small commands behind it on that shard (one slice of the cache).

Microsoft Learn says Azure Managed Redis works best with smaller values. It recommends keeping each value **under 512 KB** for the best performance. This cache is three times over that.

**How to prove it:** split client-side read latency by value size. Draw the **Cache Write** metric (bytes sent per second) for each node against the tested bandwidth of the SKU (size tier). Check value sizes with `MEMORY USAGE` on a few thousand keys.

**2. Production architectural fix**

1. **Quick help: compress.** HTML and JSON usually become several times smaller (illustrative). This sends fewer bytes at once, for some client CPU. Also give reads of big values their own connection. Then small reads do not wait behind them.
2. **Stop caching whole pages. Cache the parts.** Split the page into small keys: main product data, price, stock, review summary, image list. Each is a few KB. Read only the parts a caller needs, and fetch them together in one pipelined round trip (several commands sent at once).
3. **Read fields, not whole blocks.** Store a product as a Redis hash (named fields), or as JSON with the RedisJSON module. Then a caller that needs the price reads 200 bytes, not 1.5 MB.
4. **Move full pages to the edge.** For shoppers who are not signed in, cache finished pages at Azure Front Door. It is built to send large responses from edge sites (servers near users). Redis then sends small data, not whole documents.
5. **Guardrail.** Make the shared cache library reject or record values over a set size. .NET `HybridCache` already refuses entries larger than `MaximumPayloadBytes`, 1 MB by default. Alert on Cache Write per node at about 70% of the tested limit (illustrative).

**3. Key trade-offs**

- **Compression** is quick and cheap to add. But it uses CPU on every read and write, and does little for data that is already compressed.
- **Smaller keys** mean more keys and more overhead per key (Microsoft Learn says about 50 to 100 bytes each). Without pipelining, they also mean more round trips.
- **Partial updates** become easy. A price change rewrites one small key, not a 1.5 MB page.
- **Edge caching** needs careful cache rules, so personal content is not shared with others.

**Where this stops working:** some data is large by nature and always read whole, such as images or video parts. Put it in Blob Storage behind a CDN, not in Redis.

**Edge cases and exceptions:**

- **Big keys also hurt replication (copying to a backup).** Microsoft Learn says large keys make copying to the replica slow. They can break the replication link while it syncs again. Splitting values protects failover too, not only latency.
- **A busy big key sits on one shard.** A popular 1.5 MB page always lives on the same shard, so that node fills up first. Split it, or keep a short-lived copy inside the process.

#### Follow-up question and quick answer

> **Follow-up:** Would a bigger cache SKU (size) with more bandwidth not fix this faster?
>
> **Quick answer:** It raises the limit, and Microsoft Learn says larger sizes get more bandwidth. But small reads would still wait behind 1.5 MB replies on each connection and shard, so p99 stays bad. Use it as a short-term fix while you split the values.

> 🔗 **Go deeper:** [Q332. Category pages saturate node network before CPU](#perf-m07/h-q332-category-pages-saturate-node-network-before-cpu) · [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q343. Pre-warming every tier before Black Friday

> **Scenario.** A retail group scales up its web, API and database layers the night before Black Friday. Yet last year the first hour still ran at twice the normal p99. This was because new capacity started cold. CDN caches for new campaign pages were empty, and so were Redis copies. Database memory was cold and runtimes were not yet warmed up. Across 25 brands, which layers would you make teams warm in advance, and how? How would you prove each is warm before the sale opens?

> **The idea:** New capacity is often empty and slow. Warm every layer, and check it, before the peak.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group bought extra servers for the big sale. But every new server started with empty memory, so for the first hour customers waited twice as long. The question is how to have all 25 brands already warm (memory filled) at opening time, and how to check it.

**The everyday analogy:** a wedding caterer hires extra staff and extra food warmers for 1,000 guests, but switches them on only when the doors open. The first guests get cold food while every dish heats at once. A good caterer heats every dish an hour early and checks each one with a thermometer. Where the analogy fails: food warms by itself once the heat is on. A cache warms only when someone reads from it, so you must send the "guests" yourself.

#### Architectural answer

**1. Root cause / core challenge**

Each layer has its own kind of "cold":

- **CDN edge cache:** copies of pages kept at sites near users. Microsoft Learn says each Azure Front Door edge site keeps its own cache. So a new campaign page is missing at every site until someone there asks for it.
- **Redis replicas:** new cache capacity holds nothing until you load it.
- **Database buffer pool:** the part of database memory that holds recently read data pages. When it is cold, reads come from storage, which is much slower than memory.
- **Runtime warm-up:** a new process compiles code the first time it is used, opens connection pools and sets up TLS (encrypted connections). Its first requests are slow.

Why a cold CDN hurts: with a 95% edge hit ratio, the origin (your own servers) sees 5% of requests. When cold, it sees 100%. 100 ÷ 5 = **20 times** the requests, at the worst moment. Every layer does the same, and the delays add up to the doubled p99.

The company-wide gap: adding servers is written in the runbook (the step-by-step guide). "Prove it is warm" is not.

**2. Production architectural fix**

1. **Set a standard: warm and proven 2 hours before the start (T minus 2).** Every brand meets it for four layers. The platform team provides the tools, so teams do not each invent their own.
2. **CDN: publish early, then request.** Publish campaign pages at their final, versioned URLs the day before, with long cache times. Front Door's caching documents describe no preload feature. So send test (synthetic) requests from several regions. DNS chooses each user's edge site, so you cannot reach every site. Warm the top pages and accept some load on the origin. **Proof:** the share of `TCP_HIT` in the `X-Cache` header in the access logs for the campaign pages.
3. **Redis: load data, not only servers.** Run a warm job for the most used keys, or import a snapshot (saved copy). Microsoft Learn lists import as a way to fill an Azure Managed Redis instance before use. **Proof:** number of keys and hit ratio during a test replay.
4. **Database: read the busy data.** Replay last year's most common read queries against each new replica (copy). On Azure Database for PostgreSQL, `pg_prewarm` loads named tables into memory. It needs `shared_preload_libraries` to be set. **Proof:** buffer hit ratio and physical reads per second are close to normal-day values.
5. **Runtimes: warm up before "ready".** Each pod sends itself warm-up requests and opens its connection pools before its readiness check passes. **Proof:** test journey p99 one hour before start is within 10% of a normal day's (illustrative).
6. **Governance (who decides).** A warm-up scorecard for each brand feeds the go or no-go decision 2 hours before the start. The head of platform and the brand engineering leads decide. Success measure: first-hour p99 divided by normal p99, target 1.2 or less (illustrative).
7. **Roll out in steps.** A month before, practise with the five largest brands in a game day (a full test) shaped like the sale. Then extend it to all 25.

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

- **Adding capacity earlier** costs extra hours. This is small compared with a slow first hour at peak, but work out the price per brand.
- **Test traffic** confuses analytics and fraud models unless you tag it and filter it out.
- **Publishing pages early** risks a leak. Keep prices hidden until opening.
- **Warming the wrong keys** can push out the right ones (see Q419).

**Where this stops working:** warm-up only covers the traffic you expected. A product that suddenly becomes very popular at 00:01 is still cold. That needs stampede protection (stop many requests loading the same thing) and request coalescing (join same requests into one), not more warm-up.

**Edge cases and exceptions:**

- **Edge content can leave early.** Microsoft Learn says Front Door does not promise how long content stays cached. Rarely used items may be removed before they expire. Warm again in the last hour, not only the day before.
- **The autoscaler undoes the work.** When warm-up traffic stops, autoscalers remove pods. Fix the minimum number of replicas until the sale has started.
- **A database failover in the night empties the buffer pool.** Check the scorecard again one hour before, not only two hours before.

#### Follow-up question and quick answer

> **Follow-up:** A small brand says warming in advance costs more than one slow hour loses. Do you let it skip?
>
> **Quick answer:** Yes, if its numbers show that, because the rule should follow value. But it still fills in the scorecard, so the board sees the risk it accepts. It still sets a minimum number of replicas, which costs little.

> 🔗 **Go deeper:** [Q104. Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested) · [Q230. Tiered JIT warm-up after every authorisation scale-out](#perf-m05/h-q230-tiered-jit-warm-up-after-every-authorisation-scale-out) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q344. The cache has quietly become load-bearing

> **Scenario.** A social media group finds that 30 of its services have cache hit ratios above 95%. Their databases are sized only for the 5% of traffic that misses. In last month's cache failover, one of those databases took 20 times its usual load and was down for 40 minutes. How would you find and group the caches that carry the load across the group, and what capacity, recovery and testing rules should follow?

> **The idea:** A cache is load-bearing when the database can't cope without it. Then losing the cache is an outage.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the caches work so well that the databases behind them were made small to save money. When one cache failed for a short time, all its traffic hit a database built for one twentieth of it. The service was down for 40 minutes. The group needs to find every cache like this and treat it as essential.

**The everyday analogy:** a town builds houses on low land by a river, because the flood wall has held for years. The drains are only big enough for rain that gets past the wall. The day the wall breaks, the drains face twenty times the water they were built for. Where the analogy fails: a broken flood wall is rare and slow to repair. A cache can refill in minutes, if the database survives long enough to feed it.

#### Architectural answer

**1. Root cause / core challenge**

A **load-bearing cache** is one where the database behind it cannot survive the traffic if the cache disappears. The cache is no longer just a speed-up. It has become part of the system's capacity.

The sum is simple:

- With a 95% hit ratio, the database sees 5% of reads.
- With the cache empty or gone, it sees 100%: 100 ÷ 5 = **20 times** its normal load. This is exactly what happened.
- At 99%, it would be 100 ÷ 1 = **100 times**.

Call 1 ÷ (1 − hit ratio) the **cold-cache factor**. Compare it with the database's **headroom factor** (spare room): tested peak capacity ÷ normal load. If the cold-cache factor is bigger, the cache is load-bearing.

The failover (switch to backup) itself was probably short. The long outage came after. Every miss went to the database, the database slowed down, and slow misses stopped the cache from refilling.

**2. Production architectural fix**

1. **Find and sort them, within one month.** For each of the 30 services, work out the cold-cache factor from cache metrics, and the headroom factor from load tests. There are three groups:
   - **Speed-up only:** the database can take the full load. Normal rules.
   - **Load-bearing:** the database cannot. Strict rules below.
   - **Main store:** the data exists only in the cache. Run it as a database.
2. **Capacity rule for load-bearing caches.** Choose one option for each service:
   - Size the database for a planned reduced mode (for example, a quarter of the full miss traffic, illustrative), **and** add admission control.
   - Or pay for enough database capacity to handle an empty cache.

   Admission control means limiting database calls running at once, serving old copies from a cache inside the process, and dropping less important requests while the cache refills.
3. **Recovery rule.** Turn high availability on, so the main and copy shards (slices of the cache) are on separate nodes (servers). Azure Managed Redis spreads them across zones by default, where zones exist. Use data persistence (saving to disk) for a fast restore. Clients reconnect with backoff (longer waits each time) and jitter (random delay). Misses use single-flight loading: one database call per key.
4. **Testing rule.** Fail over each load-bearing cache every quarter in pre-production, and at least once a year in production, in an agreed time window. Measure how long the hit ratio takes to recover, and the database peak.
5. **Governance.** Record the group and both factors in the service catalogue (the list of services). The architecture board owns the standard. The platform team provides a standard cache library with backoff, single-flight and load shedding (dropping requests) built in. Success measure: every load-bearing cache has passed a failover test in the last quarter.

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
| Database capacity for an empty cache | Paid every hour, often several times the database bill | Little |
| Reduced mode with admission control | Engineering work. Some users see old or partial pages | Users notice during recovery |
| Only make the cache stronger | High availability and persistence cost | Losing the whole cache still floods the database |

**Where this stops working:** at very high hit ratios, such as 99.9%, the cold-cache factor is 1,000. No database can be sized for that. Then the cache *is* the database. Run it with persistence, copies and failover practice, and stop calling it a cache.

**Edge cases and exceptions:**

- **Losing part is more common than losing all.** Losing one shard of eight sends that share of keys to the database. That is 20 ÷ 8, about 2.5 times the load. Test losing a shard, not only full failover.
- **Connections also jump.** All clients reconnecting at once can use up all database connections, even before the query load peaks. Limit pool sizes and reconnect with jitter.
- **Caches shared between services.** A cache shared by three services makes all three load-bearing at once. Sort by cache, then list everything that depends on it.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you would pay for database capacity that does nothing unless the cache fails. What do you say?
>
> **Quick answer:** You may not need to. A reduced mode with admission control is cheaper than idle capacity. But each service must choose, knowing the cost of an outage. Last month showed that not choosing cost 40 minutes of downtime.

> 🔗 **Go deeper:** [Q521. Cold cache after a zonal loss floods Azure SQL](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql) · [Q220. Reconnect storm after failover pins database CPU](#perf-m05/h-q220-reconnect-storm-after-failover-pins-database-cpu) · [8. Failure mode 3: cache avalanche](#sd-caching/h-8-failure-mode-3-cache-avalanche)

> **Mini-challenge:** A banking group has a draft cache standard. It says: "a service whose cache hit ratio is above 90% may size its database for twice its normal miss traffic." Account summary serves 50,000 reads a second with a 98% hit ratio. Its database was load-tested to 4,000 a second. Branch finder serves 20,000 a second with a 60% hit ratio. Its database was tested to 24,000. Which cache is load-bearing (the database cannot cope without it)? What happens on a cold restart (empty cache)? What is wrong with the rule?

<details><summary>Answer</summary>

Compare the two factors from [Q344](#perf-m07/h-q344-the-cache-has-quietly-become-load-bearing):

- cold-cache factor = 1 ÷ (1 − hit ratio)
- headroom factor = tested capacity ÷ today's misses

**Account summary:**

- Misses = 50,000 × 0.02 = 1,000 a second.
- Headroom = 4,000 ÷ 1,000 = 4.
- Cold-cache factor = 1 ÷ 0.02 = 50.
- 50 is bigger than 4, so it is **load-bearing**. After a cold restart (empty cache), 50,000 reads a second hit a database tested to 4,000. That is twelve and a half times its limit.

**Branch finder:**

- Misses = 20,000 × 0.4 = 8,000.
- Headroom = 24,000 ÷ 8,000 = 3.
- Cold-cache factor = 1 ÷ 0.4 = 2.5.
- It survives an empty cache.

The rule is the wrong way round. The higher the hit ratio, the bigger the cold-cache factor. So "twice the misses" only covers an empty cache at hit ratios of 50% or lower. Replace it with the two-factor test. For load-bearing caches, also require:

- admission control
- pods that warm up before they are "ready" ([Q341](#perf-m07/h-q341-every-deployment-empties-40-in-process-caches))
- regular failover practice

</details>

## Throughput, concurrency and Amdahl's law (Q345–Q352)

### Q345. Recalculation threads beyond sixteen slow the job

> **Scenario.** A marketplace's nightly loyalty job recalculates points for 40 million customer rows. With 8 threads it does 4,000 rows a second, with 16 it does 6,500, with 32 it does 6,800, and with 64 it falls to 5,200. The team had planned to add more threads. Why does throughput stop rising and then fall, what are threads probably competing for? How would you find the best number of threads and raise the limit?

> **The idea:** More threads help until they compete for the same lock or resource. After that, they make things slower.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** adding workers to the nightly job helped at first. Then it stopped helping. Then it made the job slower. The workers get in each other's way over something they all share.

**The everyday analogy:** after a big dinner, a hotel kitchen washes up at one large sink. Two helpers are faster than one, and four a bit faster again. With eight, they wait for the tap and bump into each other. With sixteen, plates get dropped and washed again. A second sink, or putting plates into racks, helps far more than a ninth helper. Where the analogy fails: helpers can see the queue at the sink. Threads waiting on a database lock look busy from outside.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- A **thread** is one worker inside a program that can run at the same time as others.
- **Throughput** is work done per second, here rows per second.
- **Contention** is when workers wait for the same shared thing: a lock, a connection, a disk or a log.

Divide each result by the number of threads to see what each thread does:

| Threads | Rows a second | Per thread | Gain from doubling |
|---|---|---|---|
| 8 | 4,000 | 500 | |
| 16 | 6,500 | 406 | +63% |
| 32 | 6,800 | 213 | +5% |
| 64 | 5,200 | 81 | −24% |

Run time for 40 million rows: at 6,800 a second, 40,000,000 ÷ 6,800 = about **98 minutes**. With 64 threads, 40,000,000 ÷ 5,200 = about **128 minutes**.

Two things cause this:

1. **Waiting for a shared resource.** Part of the work for each row can only happen one at a time. Once that part is busy all the time, extra threads just wait. That is why the line becomes flat.
2. **Cost of coordination.** Waiting threads also cost something. The database's lock manager tracks more waiters, deadlocks (two threads blocking each other) force retries, and the CPU switches between threads. This cost grows faster than the number of threads, so throughput **falls**. The Universal Scalability Law (a formula for this) describes exactly this shape.

Likely shared resources in a job that updates row by row:

- **Database locks or page latches** (short locks on a data page): threads updating rows next to each other wait for the same pages.
- **Log flushes:** a commit (save) per row forces a write to the transaction log for each row.
- **The connection pool:** if it holds 16 connections, threads 17 to 64 wait for one.
- **Database CPU or storage** reaching its limit.

**How to prove it:** read the database's wait statistics during each run. These show how long sessions wait, and for what. On SQL Server and Azure SQL these are views such as `sys.dm_os_wait_stats` and `sys.dm_db_wait_stats`. Also record connection-pool waiting time and deadlock retries in the job.

**2. Production architectural fix**

1. **Find the best point by testing.** Run 8, 12, 16, 20, 24 and 32 threads on a copy of production data. Choose the number after which the next step adds less than about 5% (illustrative). Here that is about 16 to 24. Fix the number with a semaphore (a counter that limits how many run), so nobody "helps" by adding more.
2. **Write in batches.** Update 1,000 rows per statement and commit once per batch. Round trips to the database fall from 40 million to 40,000. Log flushes fall by the same factor.
3. **Give each thread its own range of keys.** Split customers into ranges, so threads use different data pages and do not wait for the same ones.
4. **Do the sums where the data is.** The points formula may be able to run as set-based SQL (one statement for many rows). Then one statement per range replaces millions of row-by-row calls.
5. **Guardrail.** In every nightly run, record rows per second and the biggest database wait. Alert if throughput falls 20% below its normal level.

```sql
-- shape only - check the current docs
SELECT TOP (10) wait_type, waiting_tasks_count, wait_time_ms
FROM sys.dm_db_wait_stats
ORDER BY wait_time_ms DESC;
```

**3. Key trade-offs**

- **Bigger batches** hold locks longer. If the job runs into the morning, they can block daytime traffic.
- **Splitting by range** needs ranges of similar size. One large range leaves one thread working long after the others finish.
- **Set-based SQL** moves CPU work to the database, which may be the resource you have least of.

**Where this stops working:** if the database is already at its CPU or storage limit, no number of threads or batch size helps. Then make the database bigger during the job window, or calculate points outside the database and bulk-load (load all at once) the results.

**Edge cases and exceptions:**

- **Lock escalation.** On SQL Server, a statement may take thousands of row locks. It may then get one lock on the whole table instead (check the current docs for the limit). Then one batch blocks every other thread. Keep batches below that size.
- **Uneven customers.** A few customers have huge order histories and take much longer per row. Spread them across ranges, or process them separately.
- **A quiet test copy makes results look too good.** Test during the real job window, or add background load.

#### Follow-up question and quick answer

> **Follow-up:** Why did 64 threads make the job slower, and not just no faster?
>
> **Quick answer:** Because waiting is not free. More waiting threads mean longer lock queues, more deadlock retries and more switching between threads. So each row costs more work in total. Past the best point, you add coordination cost and no capacity.

> 🔗 **Go deeper:** [Q158. Lock waits exhaust authorisation connection pools](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools) · [Q275. Six hundred jobs and a vanishing batch window](#perf-m06/h-q275-six-hundred-jobs-and-a-vanishing-batch-window)

### Q346. Rewriting the rules engine buys 13 percent

> **Scenario.** A payments API's p50 delay is 120 ms. Profiling shows the rules engine takes 18 ms of that, database calls 70 ms, and message conversion and network the rest. A team suggests rewriting the rules engine in a faster language to make it eight times faster. Using Amdahl's law (the slowest remaining part limits the gain), what is the best total gain, what would you work on instead? When would the rewrite still be worth it?

> **The idea:** Speeding up one part saves only the time that part takes. Look at the largest share first.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a team wants to make one part of the payment system eight times faster. But that part is only a small share of the total time, so customers would hardly notice. Most of the waiting is in database calls.

**The everyday analogy:** your trip to work is an 18-minute walk to the station, a 70-minute train ride and a 32-minute bus. An electric scooter that makes the walk eight times faster saves about 16 minutes of a two-hour trip. A faster train saves much more. Where the analogy fails: each part of a trip happens once, one after another. An API can run some database calls at the same time, which shortens the "train" without a faster train.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- **p50** is the median (middle value): half of requests are faster, half slower.
- **Amdahl's law:** speeding up one part of a job only shortens the time of that part. The rest stays the same. So the total gain is limited by the share you improve.

Work it through:

- The rules engine's share: 18 ÷ 120 = **15%**.
- After making it eight times faster, it takes 18 ÷ 8 = **2.25 ms**.
- New total: 120 − 18 + 2.25 = **104.25 ms**.
- Saving: 15.75 ms, which is 15.75 ÷ 120 = **13%**.

Even an **infinitely** fast rules engine saves only the full 18 ms: 102 ms, a 15% gain. That is the maximum, before anyone rewrites a single line.

Now the other parts:

- Database calls: 70 ÷ 120 = **58%**.
- Serialisation (turning data into bytes) and network: 120 − 18 − 70 = **32 ms**, which is 27%. That is also bigger than the rules engine.

Just halving database time saves 35 ms, 29%. That is more than twice the gain from the rewrite.

One warning: this breakdown is for p50. The slowest requests may split differently. Look at **p99** traces separately before you decide where to work on the slowest requests.

**How to prove it:** a distributed trace (a timed record across services) of the critical path, with a span per database call. It shows how many calls there are, how long each takes and whether they run one after another.

**2. Production architectural fix**

1. **Look at what makes up the 70 ms.** Seven calls of 10 ms one after another (illustrative) is a different problem from one slow query.
2. **Run independent calls at the same time.** Say the seven calls form three stages, where each stage needs the one before. Running the calls in each stage in parallel cuts 70 ms to about 30 ms. Saving: 40 ms, or 33%.
3. **Remove calls.** Cache fixed reference data, such as merchant category codes, in memory. Join related reads into one query.
4. **Fix the slowest query.** Check its query plan for a missing index or a full scan.
5. **Then the 32 ms.** Measure message sizes and serialisation time. Check that connections are reused, not opened for each call.
6. **Guardrail.** Record a time budget for each part of the endpoint and check it in a load test in CI (the automated build pipeline). Then each proposal says which budget line it changes, and by how much, before work starts.

**3. Key trade-offs**

| Option | p50 saving | Cost and risk |
|---|---|---|
| Rewrite the rules engine | About 16 ms, 13% | Months of work. New bugs in money logic |
| Run database calls in parallel | About 40 ms, 33% (illustrative) | More database load at the same moment per request |
| Remove and cache lookups | Depends on number of calls | Needs rules for how old cached data may be |

**When the rewrite is still worth it:**

- **CPU cost.** Maybe the rules engine uses most of the API's CPU on every transaction. Then eight times less CPU means fewer cores. That is a reason about cost, not latency.
- **The slowest requests.** Maybe its garbage-collection pauses (stops to free memory) dominate p99. Then a rewrite may fix the slowest requests, even though p50 hardly changes.
- **After the database work.** Once database time falls to 30 ms, the total is about 80 ms. The rules engine is then 18 ÷ 80 = 22% of it. Its share grows as other parts shrink.

**Where this stops working:** Amdahl's law assumes the parts are independent and add up. The rules engine may hold a lock or a connection while it runs. Then making it faster also shortens the waits of other requests. Under load, the gain can be bigger than the sum shows.

**Edge cases and exceptions:**

- **Parallel calls raise peak database load.** Each request now runs several queries at once. Check the connection pool size and the database's limit on concurrent work before you release.
- **The profiler may have measured a quiet hour.** The breakdown changes under load as queues grow. Profile at peak traffic.
- **The rules may grow.** If the business plans three times as many rules, today's 18 ms becomes 54 ms. Base the decision on next year's rules.

#### Follow-up question and quick answer

> **Follow-up:** The team says that in their test the rewrite also cuts p99 from 400 ms to 300 ms. Does that change your answer?
>
> **Quick answer:** It might, because Amdahl's law applies to each percentile separately. Ask for the breakdown of p99 traces. If the rules engine really is a quarter of the slowest requests' time, the rewrite is a strong fix for them. I would still do the database work first, because it helps every percentile.

> 🔗 **Go deeper:** [Q329. Optimising a call that is off the critical path](#perf-m07/h-q329-optimising-a-call-that-is-off-the-critical-path) · [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know)

### Q347. Single-threaded presence service at 25 percent CPU

> **Scenario.** A chat app's presence (who is online) service runs one Node.js process in each pod with 4 vCPUs. At about 6,000 requests a second per pod, delay rises sharply. Yet pod CPU shows only 25%, and the autoscaler, which aims for 60%, never adds pods. What is the real capacity of each pod, why is the CPU number misleading? How would you fix both the service and the scaling signal?

> **The idea:** A single main thread can use only one core. Average CPU of the whole pod then looks low while that core is full.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the "who's online" service is getting slower. But the dashboard says each server is three-quarters idle, so no servers are added. In fact each server can use only one of its four processors, and that one is completely busy.

**The everyday analogy:** a road toll station has four payment booths, but only one has a worker. Cars queue for a mile. But the manager's screen says "booths 25% busy", because it averages the one busy booth with three empty ones. The rule "open a new station when booths are 60% busy" can never start. Where the analogy fails: you cannot put staff in the other booths of a Node.js process. To get more booths, you run more processes.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- **Node.js** (a JavaScript server runtime) runs your code on a **single main thread**, called the **event loop**. A few helper threads do things such as file access and freeing memory. But request handling uses one core.
- A **vCPU** is one virtual processor core.
- The **autoscaler** (the Kubernetes Horizontal Pod Autoscaler, HPA) adds pods (running copies) when average CPU use goes above a target. Kubernetes measures CPU as a share of the pod's CPU **request** (the CPU it asked for), here 4 vCPU.

Work it through:

- One thread can use at most 1 of 4 vCPUs: 1 ÷ 4 = **25%**. So the pod shows 25% when its event loop is completely full.
- The target is 60% of 4 vCPU, which is 2.4 vCPU. The process can never use more than about 1. So **the autoscaler can never start**.
- At 6,000 requests a second on one core, each request uses about 1,000 ms ÷ 6,000 = **0.17 ms** of CPU.

So **the real maximum of each pod is about 6,000 requests a second**. A safe working figure is lower, perhaps 4,000 a second (illustrative). This is because waiting time rises sharply as a single worker gets close to 100% busy. Meanwhile, three of the four vCPUs you pay for do nothing.

**How to prove it:**

- CPU per thread inside the pod (for example `top -H`) shows one thread stuck at 100%.
- Node's `performance.eventLoopUtilization()` gives the share of time the event loop is busy. It gets close to 1 as latency rises.
- A load test on one pod, raising the request rate step by step, shows p99 bending up just below 6,000 a second.

**2. Production architectural fix**

1. **Choose the right pod size.** Request 1 vCPU per pod and run about four times as many pods. Now 60% CPU means 60% of the one core the process can use. So the autoscaler's signal is correct. This is the simplest fix and needs no code change.
2. **Or run several processes per pod.** Node's `cluster` module starts several worker processes that share one network port. This keeps fewer, larger pods. But each worker has its own memory, so presence data must be stored outside the process, for example in Redis.
3. **Scale on what actually gets full.** CPU works once pods have 1 vCPU, but a direct signal is better. Use requests per second per pod, or event-loop utilisation, sent as a custom metric. KEDA, available as an AKS add-on, can scale on such metrics. Set the target from the load test, such as 4,000 requests a second per pod (illustrative).
4. **Guardrail.** Add a platform rule: a single-threaded runtime gets a CPU request of 1 vCPU per process. Check it in the deployment policy.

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
| 1-vCPU pods | Correct CPU signal, no code change | More pods, more connections to Redis and more scheduling |
| `cluster` workers per pod | Fewer pods | Shared data must move out of the process |
| Scaling on a custom metric | Scales on the real limit | A metric pipeline to run. Test the target again when code changes |

**Where this stops working:** one slow operation may block the event loop, such as reading a huge message. Then more pods only spread the problem. Move that work to `worker_threads` or to another service.

**Edge cases and exceptions:**

- **A tight CPU limit slows the helper threads.** Take a limit of exactly 1 vCPU. Memory-cleaning threads then compete with the event loop and get throttled (slowed by the system). This causes spikes in the slowest requests. Set the request to 1 and the limit a bit higher, or set no limit.
- **Long connections do not move.** Presence often uses WebSockets (connections that stay open). New pods only get new connections, while old pods stay busy. Scale on connection count too, and gently close some connections when you add pods.
- **Helper threads hide that the pod is full.** Background memory cleaning can push CPU to 28% or 30%. So a fixed "25% means full" alert may miss it. Alert on event-loop utilisation instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep pods with 4 vCPU and just lower the HPA target to 20%?
>
> **Quick answer:** It would then start, but you would still pay for three idle cores per pod. The trigger would also be very close to the edge, where 25% means completely full. The right pod size makes the metric mean what it says and lowers the bill.

> 🔗 **Go deeper:** [Q193. CPU limit throttling at 35 percent use](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use) · [Q219. Blocking JDBC call stalls a reactive event loop](#perf-m05/h-q219-blocking-jdbc-call-stalls-a-reactive-event-loop) · [App Service, Container Apps and VMs: requests per instance](#sd-numbers/h-app-service-container-apps-and-vms-requests-per-instance)

### Q348. Direct-debit run bound by its slowest stage

> **Scenario.** A bank processes a nightly direct-debit file of 30 million instructions in four steps. It reads at 50,000 a second, checks format at 40,000, checks accounts at 9,000 and posts at 12,000. The run takes nearly an hour, and the team has just doubled the reading servers. Why did the run time not change? How long should it take after the right fix, and where would you add parallel work next?

> **The idea:** A pipeline moves at the speed of its slowest step. Adding capacity anywhere else changes nothing.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every night the bank collects 30 million direct debits (automatic payments from customers' accounts). Each one goes through four steps in order. One step, checking the accounts, is far slower than the others, so it sets the speed of the whole run. The team made the fastest step even faster, which changed nothing.

**The everyday analogy:** a laundry washes, dries, irons and folds. The washing machines do 50 loads an hour, but the one dryer does only 9. More washing machines only make a bigger pile of wet clothes before the dryer. Where the analogy fails: a laundry cannot split one load over several dryers. But an account check that is split well (partitioned) can run on many workers at once.

#### Architectural answer

**1. Root cause / core challenge**

Plain words first:

- A **pipeline** passes each item through stages in order. All stages work at the same time on different items.
- The **bottleneck** is the slowest stage. A pipeline can never run faster than its bottleneck, however fast the other stages are.

Work it through:

- Account checks: 30,000,000 ÷ 9,000 = 3,333 seconds = about **56 minutes**. That is the "nearly an hour".
- Parsing (reading the file) alone would take 30,000,000 ÷ 50,000 = 600 seconds, 10 minutes. Doubling it makes parsing take 5 minutes. But parsing was never the limit, so the run time does not change. The faster parser just makes a longer queue before account checks.

Now fix them in order:

- **Fix account checks only**, to 18,000 a second or more. Then posting (writing to accounts) at 12,000 becomes the bottleneck. 30,000,000 ÷ 12,000 = 2,500 seconds, about **42 minutes**.
- **Fix account checks and posting**, both to 40,000 a second or more. Then validation sets the speed. 30,000,000 ÷ 40,000 = 750 seconds, about **12.5 minutes**, plus a minute or two to fill and empty the pipeline.

So the right fix cuts the run from 56 minutes to about **13 minutes**. It needs two stages made faster, not one.

```mermaid
flowchart LR
  F["Direct-debit file<br/>30 million instructions"] --> P["Parse<br/>50,000 a second"]
  P --> V["Validate<br/>40,000 a second"]
  V --> A["Account checks<br/>9,000 a second, the limit"]
  A --> PO["Post<br/>12,000 a second"]
  PO --> L["Ledger"]
```

**How to prove it:** measure each stage's throughput and the queue before it. The bottleneck is the stage with a growing queue before it and idle stages after it.

**2. Production architectural fix**

1. **Run account checks in parallel, about five times more.** 5 × 9,000 = 45,000 a second. Share the instructions between workers by account number. First find out why each check is slow. If it calls core banking (the main account system) once per instruction, **batch** the lookups, such as 500 accounts per call (illustrative). Also cache mandate data (the customer's permission to debit) that does not change during the run.
2. **Check what the next system can take.** Little's law says items in progress = rate × time each takes. So 45,000 a second at 5 ms each (illustrative) means 225 calls in progress. Make sure core banking allows that many at once before you depend on it.
3. **Run posting in parallel, about four times more.** 4 × 12,000 = 48,000 a second, again split by account. Watch for **hot accounts** (very busy ones). A large company's collection account receives millions of payments. Add up those credits per creditor (receiver) and write one entry per batch, not one per instruction.
4. **Put queues with a size limit between stages.** When account checks fall behind, a fast parser should slow down, not fill memory.
5. **Guardrail.** Publish each stage's throughput in every run. Alert when any stage's queue grows for more than a few minutes. Plan capacity changes for the bottleneck, not for the stage that is easiest to scale.

**3. Key trade-offs**

| Change | Run time | Cost and risk |
|---|---|---|
| Parsing doubled (already done) | 56 min, no change | Money wasted |
| Account checks only | About 42 min | Load on the next system rises five times |
| Account checks and posting | About 13 min | Splitting work, handling hot accounts, more load on other systems |

**Where this stops working:** if core banking limits the rate of account checks, more workers do not help. Then move the check. Check mandates in advance during the day, or take a nightly copy of account status so the run reads it locally.

**Edge cases and exceptions:**

- **Order matters for each account.** A debit and its reversal (undo) on the same account must be written in order. Split by account number, so one account always goes to one worker.
- **Uneven splits.** A few large billers (companies collecting money) make some parts much bigger than others. Split by debtor (payer) account, not by creditor, so work spreads evenly.
- **Retries add load.** If core banking times out under the higher rate, retries add more calls. Limit retries and wait longer between them, or the fix creates its own overload.

#### Follow-up question and quick answer

> **Follow-up:** After the fix, validation is the limit, at 12.5 minutes. Is it worth scaling validation too?
>
> **Quick answer:** Only if the business needs the run in under 12 minutes. Validation usually keeps no state and is cheap to scale. Doubling it moves the limit to parsing, at 10 minutes. After that each step saves less. That is Amdahl's law again.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q61. Overnight post-trade batch meets a T+1 cutoff](#perf-m02/h-q61-overnight-post-trade-batch-meets-a-t-1-cutoff) · [Q20. Payroll funding account locks up salary day](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day)

### Q349. Raising the concurrency limit only adds waiting

> **Scenario.** A shop's checkout service is full at about 2,000 orders a second with a concurrency limit of 200, and its p99 is 400 ms. Before a sale, the team raised the limit to 800. Throughput stayed at 2,000 a second and p99 rose to 1.6 s. Using Little's law, explain what happened, and what you would change to get more throughput.

> **The idea:** A full system can't finish more work by accepting more at once. The extra requests only wait.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the checkout could finish only about 2,000 orders a second. So the team let four times as many in at once. The extra orders just waited in line inside the service. Shoppers waited four times longer, and there were no extra sales.

**The everyday analogy:** a hospital emergency room has six doctors. For a busy night it adds sixty more chairs in the waiting room. The doctors still see the same number of patients an hour. The new chairs only change how long each patient sits. Where the analogy fails: patients can see the queue. Requests waiting inside a service cannot be seen unless you measure them. Some give up and retry, which adds more.

#### Architectural answer

**1. Root cause / core challenge**

Three terms:

- **Throughput** is how many orders finish each second.
- A **concurrency limit** is the most orders the service works on at once (its "in flight" count).
- **p99** is the time that 99 of 100 orders beat.

**Little's law** connects them: average number in flight = throughput × average time inside (L = λ × W). To get the time: W = L ÷ λ.

| | In flight (L) | Throughput (λ) | Average time (W) |
|---|---|---|---|
| Before | 200 | 2,000/s | 200 ÷ 2,000 = 0.1 s |
| After | 800 | 2,000/s | 800 ÷ 2,000 = 0.4 s |

Average time went up four times, and so did p99. The service was **saturated** (completely full). Its **bottleneck** (the narrowest point, which sets everyone's speed) was busy all the time.

The limit only controlled how many orders wait in front of it. The 600 extra orders each wait 600 ÷ 2,000 = 0.3 s. That is exactly the extra 300 ms.

A common example (illustrative): there are 100 database connections, and each holds an order transaction for 50 ms. One connection does 1 ÷ 0.05 = 20 orders a second, so 100 do 2,000. A bigger limit at the front door cannot create a 101st connection.

**How to prove it:** chart requests in flight (`http.server.active_requests` in ASP.NET Core) next to finished orders per second. The first jumped to about 800. The second stayed flat. In traces, the extra 300 ms is in waiting spans (waiting for the pool or a lock), not working spans.

**2. Production architectural fix**

1. **Lower the limit to the knee.** The **knee** is the point where more work in flight stops adding throughput and only adds waiting. Say an order takes 60 ms when nothing is queued (illustrative). Then keeping the bottleneck busy needs about 2,000 × 0.06 = 120 in flight. A total of about 150 to 160 keeps throughput at 2,000 and lowers p99.
2. **Reject extra requests at the door, quickly.** Keep a small queue with a short timeout. Then return a `429` ("busy, try again"), or show a sale waiting room. A quick "not yet" is better than a 1.6 s wait and a retry.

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

3. **Make the bottleneck wider. This is the only way to more throughput.** In the pool example, move writes that are not essential (emails, loyalty points) out of the transaction. Use an outbox (save the task, do it later). Cutting 50 ms to 25 ms doubles capacity to 100 ÷ 0.025 = 4,000 a second. Add connections only if the database itself has spare capacity.
4. **Guardrail.** Alert on waiting time (pool wait, `aspnetcore.rate_limiting.request.time_in_queue`). Require a Little's law sum with any change to a limit.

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
| Shorter transactions | Real extra capacity | Code change. Side tasks finish a bit later |
| More connections | Quick | Helps only if the database has spare capacity |

**Where this stops working:** Little's law describes averages in a steady state. In the first minutes of a flash sale the queue is still filling. Also, if the bottleneck can grow by itself (a system behind that scales), a higher limit can help for a short time while it grows.

**Edge cases and exceptions:**

- **Limits per pod multiply.** ASP.NET Core's limiter counts per instance. So going from 4 to 8 pods doubles the total without anyone noticing. Work out the per-pod limit from the number of pods, or apply it at a shared gateway.
- **Retries hide inside the throughput.** Clients that time out and retry make some of the 2,000 a second duplicates. Count unique orders, and make order creation idempotent (safe to repeat).

#### Follow-up question and quick answer

> **Follow-up:** Could the service find the right limit by itself?
>
> **Quick answer:** Yes. An adaptive limiter raises the limit while latency stays near its recent low point, and cuts it when latency rises. This is Little's law used all the time. Give it a fixed maximum too.

> 🔗 **Go deeper:** [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Q78. Adaptive concurrency limits for 300 services](#perf-m02/h-q78-adaptive-concurrency-limits-for-300-services) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)

### Q350. Parallel segment search cuts p50 but costs throughput

> **Scenario.** A social network's search service splits each query across 8 threads that search index parts at the same time. This cuts p50 from 80 ms to 20 ms. But at the evening peak, the extra coordination means each query uses more CPU in total. The service handles half as many queries per core, and p99 is worse than before. How do you balance parallel work per request against throughput? Should the number of threads change with load?

> **The idea:** Splitting one query over threads makes it faster but uses more total work. Under load, that lowers throughput.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each search is now split between eight workers, so it finishes faster when servers are quiet. But splitting and joining costs extra work. So at the evening peak the servers run out of capacity and searches queue. Quiet hours got faster, and the peak got slower.

**The everyday analogy:** at a wedding, one cook can fill a dish in eight minutes, or eight cooks can do it in two. But the eight spend time passing bowls and checking each other. When the whole hall orders at once, every cook is busy, and the passing just wastes hands. Where the analogy fails: cooks stop splitting the work when they see the rush. Software keeps splitting unless you tell it to watch the load.

#### Architectural answer

**1. Root cause / core challenge**

Terms:

- **p50** (the median) is the time that half of all searches beat.
- A search index is stored in pieces called **segments**. To search them in parallel, each thread gets a group of segments (a **slice**). Then the results are joined.
- The **degree of parallelism** is the number of threads per search.
- **Utilisation** is the share of time the CPUs are busy.

Parallel work uses spare cores to get lower latency, and it adds coordination work. With the scenario's numbers (assuming searches are mostly CPU work):

- **Before:** one thread for 80 ms uses about 80 ms of CPU. One core handles 1,000 ÷ 80 = 12.5 searches a second.
- **After:** half as many per core is 6.25 a second, so about 160 ms of CPU each. This matches 8 threads × 20 ms = 160.
- **Speed-up:** 80 ÷ 20 = 4 times on 8 threads, not 8 times. **Amdahl's law** explains why. The part that cannot be split (planning, joining the top results) limits the speed-up.

At the evening peak, take a 16-core node (illustrative) that receives 150 searches a second (illustrative):

| | Capacity per node | Utilisation at 150/s |
|---|---|---|
| Before | 16 × 12.5 = 200/s | 150 ÷ 200 = 75% |
| After | 16 × 6.25 = 100/s | 150 ÷ 100 = 150% |

At 75%, searches wait a little. A simple queueing model says average waiting is about ρ ÷ (1 − ρ) times the service time, where ρ is utilisation. That is 3 at 75% and 9 at 90%.

At 150%, work arrives faster than it can ever be finished. So the queue grows until timeouts stop it. That is the worse p99.

**How to prove it:** load-test at the peak rate with 1, 2, 4 and 8 threads. For each, record the throughput while p99 stays on target.

**2. Production architectural fix**

1. **Change parallelism with the load.** Use many slices when cores are idle, and fewer as the node fills. For example: 8 slices below 40% CPU, 4 up to 60%, 2 up to 75% and 1 above that (illustrative). Decide from the search pool's queue length as well as CPU, because the queue reacts faster.
2. **Limit the total.** Run all slices on one shared pool, sized close to the number of cores.
3. **Run in parallel only searches that gain.** Aggregations (totals and groups) and large ranges gain. A 5 ms search gains little and still pays the coordination cost.
4. **Reduce coordination cost.** Fewer, larger segments mean fewer slices to join.
5. **On OpenSearch (a search engine), this is built in.** The setting `search.concurrent_segment_search.mode` controls it (`auto`, `all` or `none`; on in `auto` by default since 3.0). `search.concurrent.max_slice_count` defaults to `max(1, min(cores ÷ 2, 4))`. The documents warn that it uses more CPU and heap (memory). They suggest starting with 2 slices, adding capacity first if CPU is already above 50%, and using fewer slices when many clients search at once.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Always 8 slices | Lowest p50 off-peak | Half the peak capacity. Worse peak p99 |
| Slices that follow the load | Fast off-peak, efficient at peak | Latency differs by hour. More to test |
| Add nodes and keep 8 slices | Fast at every hour | About twice the compute at peak |

**Where this stops working:** if searches mostly wait for disk or network, not CPU, extra threads wait at the same time and use little CPU. Then fixed parallelism can stay. Also, if the business values the fast median more than the peak cost, buying nodes is a fair choice. Just make it on purpose.

**Edge cases and exceptions:**

- **One huge search takes every slice.** A heavy aggregation can block many small searches behind it. Limit slices per search, and give heavy searches their own pool.
- **CPU autoscaling reacts to its own work.** Parallelism raises CPU per search. So a CPU-based autoscaler adds nodes for work that you created. Scale on searches per second and queue length too.

#### Follow-up question and quick answer

> **Follow-up:** The product team says the 20 ms median clearly made users more active. How do you keep it?
>
> **Quick answer:** Keep high parallelism where it pays: typeahead (suggestions while typing) and first-page searches, outside peak hours. Turn it off for later pages and background searches, and for everyone when the queue grows. Then show the price of the gap: extra nodes for 8 slices at peak, against the gain in user activity.

> 🔗 **Go deeper:** [Q345. Recalculation threads beyond sixteen slow the job](#perf-m07/h-q345-recalculation-threads-beyond-sixteen-slow-the-job) · [Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn)

### Q351. Mortgage decision time mostly spent outside the bank

> **Scenario.** A bank's online mortgage decision takes 40 s from start to end. Tracing shows 26 s waiting on an outside credit-check company and a property-valuation service, and 14 s across 12 internal services. A modernisation programme has budget to rewrite the 12 services to decide faster. Using Amdahl's law, what is the most the rewrite can gain, and where would you spend the money instead?

> **The idea:** The part you don't control limits how much faster you can get. Spend money where the time really goes.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** a person applying for a mortgage (home loan) waits 40 seconds for an answer. Two-thirds of that time, the bank is waiting for two outside companies. Yet the money is going into rewriting the bank's own part. Even a perfect rewrite cannot fix the wait.

**The everyday analogy:** a family redoing a kitchen waits weeks for the council's approval and the cabinet maker's delivery. Then the building work takes three days. Faster builders save three days at most. Applying earlier, or ordering cabinets while waiting, saves much more. Where the analogy fails: the bank cannot "apply earlier" to a credit bureau (a company with credit records) without the applicant's consent. So some shortcuts need approval from the compliance (rules) team.

#### Architectural answer

**1. Root cause / core challenge**

Terms:

- **Tracing** records how long each step of one request takes. Each step is a **span**.
- The **critical path** is the chain of steps that decides the total time. If you speed up something that is not on it, the total does not change.
- **Amdahl's law** says the total speed-up is limited by the part you do not improve.

With the scenario's numbers:

- The rewrite can change 14 ÷ 40 = 35% of the time. It cannot change the other 65%.
- **Best case,** internal time falls to zero: 40 → 26 s, which is 40 ÷ 26 = **1.54 times faster**. No rewrite reaches zero.
- **Realistic case,** internal time is halved: 14 → 7 s, so 40 → 33 s. That is **17.5% faster**, for a programme lasting several years.

Check two things before spending anything:

1. **Do the two outside calls run one after the other?** Say (illustrative) the bureau takes 8 s and the valuation (price estimate of the house) 18 s. If they run **at the same time**, the wait is max(8, 18) = 18 s. That saves 8 s. This is about what halving all 12 services saves, for a few weeks of work.
2. **Are all 14 internal seconds on the critical path?** Some services run in parallel, or after the answer is shown. Rewriting them saves nothing. The trace shows this. Read it before you write the business case (the money argument).

**2. Production architectural fix**

Spend the money on the critical path, in this order:

1. **Run the outside calls together (weeks).** Call the bureau and the valuation service at the same time, as soon as both have the data they need.
2. **Start them earlier (one quarter).** Start the valuation as soon as the address is confirmed. It then runs while the applicant types in income and spending. Where the product allows it, an automated valuation model gives an instant figure for lower-risk loans. An earlier credit search needs the applicant's consent and the right type of search. So compliance approves the wording and timing. Check the bureau contract too.
3. **Treat vendors (outside suppliers) as part of performance.** Measure each one from the bank's side (rate, errors, p50 to p99). Put percentile latency targets into the contracts.
4. **Only then fix internal services, and only those on the critical path.** Run independent checks in parallel. Cache product rules and rate tables, and remove steps that wait for each other.
5. **Change what the user sees.** Show a "decision in principle" (early likely answer) after the credit and affordability checks. Finish the valuation in the background and send a notification.

**What to do at company level:**

- **Funding rule.** Any performance spending above a set size must come with a critical-path trace and an Amdahl limit ("this can save at most N seconds"). The programme board ranks options by **seconds of p90 decision time saved per unit of cost**.
- **Who decides.** The mortgage product owner and the head of architecture set a new plan for the programme. The buying (procurement) team owns vendor latency terms. Compliance approves early searches.
- **Success measures.** End-to-end p50 and p90 decision time, the share of applications completed, and each vendor's p99 as seen by the bank, compared with the contract.

**3. Key trade-offs**

| Option | Seconds saved (example) | Cost and risk |
|---|---|---|
| Rewrite all 12 services | At most 14, realistically about 7 | Largest spend. Risk over several years of delivery |
| Outside calls in parallel | About 8 | Small. Vendors must handle calls at the same time |
| Valuation when the address is entered | Up to the whole valuation time | Paid calls for applicants who give up |

**Where this stops working:** after the outside waits run together and are hidden, the 14 internal seconds become the biggest share. Then Amdahl's law favours internal work. Also, the 12 services may need rewriting anyway (end of vendor support, running cost). Then fund it for those reasons, not as a speed project.

**Edge cases and exceptions:**

- **Early calls for people who leave.** If 30% give up after entering the address (illustrative), 30% of valuation fees are wasted. Start on a stronger signal, such as the applicant confirming the loan amount.
- **A vendor's slowest cases.** A bureau with a 2 s median and a 20 s p99 makes 1 applicant in 100 wait 20 s. Set a timeout with a fallback (send to an underwriter, a person who judges loans). Do not let the decision hang.

#### Follow-up question and quick answer

> **Follow-up:** The sponsor (who pays for the programme) says the rewrite also lowers running costs. So why not do both?
>
> **Quick answer:** Do both if the cost case is strong on its own, but in order. First run the vendor calls in parallel and start them early, because that is cheap and fast. Then measure again, and limit the rewrite to the services on the new critical path.

> 🔗 **Go deeper:** [Q324. Credit bureau concurrency cap sets lending throughput](#perf-m07/h-q324-credit-bureau-concurrency-cap-sets-lending-throughput) · [Q348. Direct-debit run bound by its slowest stage](#perf-m07/h-q348-direct-debit-run-bound-by-its-slowest-stage) · [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos)

### Q352. Vendor throughput claims measured at saturation

> **Scenario.** A social media group is choosing one message broker for 30 teams. Supplier A's benchmark shows 2 million messages a second and supplier B's 1.2 million, both measured at full load with tiny messages. The group's own test, with 2 KB messages and a 50 ms p99 limit, gets 700,000 from A and 900,000 from B. How should the group's benchmark standard define useful throughput, and what else must it fix so results can be compared?

> **The idea:** The highest number at full load is not useful if requests are too slow there. Measure throughput within the delay limit.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the vendors measured how fast their brokers (message servers) go at full power, with tiny messages and no time limit. The group needs to know how fast they go with real messages while still delivering on time. On that question the ranking changes. So the definition in the standard decides what 30 teams must live with.

**The everyday analogy:** a car maker states fuel use from a smooth test track, at steady speed, with an empty car. A loaded family car on hilly roads uses a different amount. A rival car that looked worse on the track may do better on those roads. Where the analogy fails: you cannot test every car on your own roads. But you can, and should, test every broker with your own workload.

#### Architectural answer

**1. Root cause / core challenge**

Terms:

- **Saturation** is the point where the broker is as busy as it can be. Extra load only waits in line.
- **Throughput** is messages handled per second.
- A **p99 limit** of 50 ms means 99 of 100 messages must arrive within 50 ms of being sent.

A saturation benchmark (test) measures the top rate with **no** promise about latency. Queues are full and latency is at its worst. So the number is real, but nobody can run there.

Message size changes what you measure. Assume the vendors' "tiny" messages were 100 bytes (illustrative):

| Test | Messages a second | Bytes a second |
|---|---|---|
| Vendor A, tiny | 2,000,000 | 2,000,000 × 100 = 200 MB/s |
| Group, A, 2 KB | 700,000 | 700,000 × 2,048 = about 1.43 GB/s |
| Group, B, 2 KB | 900,000 | 900,000 × 2,048 = about 1.84 GB/s |

The vendor test measured **the overhead of each message**. The group's test moves about seven times more data and measures **bandwidth** (disk and network). With three stored copies of each message, B's cluster writes about 3 × 1.84 = 5.5 GB/s.

Also, A loses 65% of its advertised number and B only 25%. A's latency starts rising early as load grows.

**2. Production architectural fix**

**Define usable throughput.** It is "the highest **steady** send rate, held for at least 30 minutes after warm-up, at which:

- **end-to-end p99** (from the producer, the sender, to the consumer, the receiver) is at or below 50 ms
- there is **no growing backlog**
- there are **no lost messages**
- the group's durability settings (safe storage rules) are used".

Report it for each type of workload, not as one number.

**Fix what makes results impossible to compare:**

1. **Mix of message sizes:** the group's real spread, for example 70% under 1 KB, 25% around 2 KB and 5% at 20 KB (illustrative).
2. **Durability:** the same number of copies, the same "confirm when stored on N brokers" rule, and the same disk-flush (write to disk) policy. Lowering durability is the easiest way to win a benchmark.
3. **Batching and compression:** fixed client settings, because they trade latency for throughput.
4. **Layout:** the same topics, partitions (parallel lanes in a topic), producers and consumer groups.
5. **Hardware and cost:** the same VM size, number and zones. Report throughput at the target **per unit of cost**.
6. **Load generator:** **open-loop**, meaning it sends at a fixed rate whatever happens. A closed-loop tester waits for replies. So it slows down when the broker stalls and records fewer slow samples. This error is called **coordinated omission**, and it makes p99 look better than it is.
7. **Percentiles** from full histograms across all clients. Never average p99 values from each client.
8. **Bad days:** one run with a broker stopped at minute 20, and one with consumers catching up after a pause.
9. **At least three runs** for each set-up, and report how much the results differ.

Use a shared, open test tool. The OpenMessaging Benchmark Framework supports Kafka, Pulsar, RabbitMQ, RocketMQ, NATS Streaming, Redis and Pravega. Each workload sets message size, rate and partitions. It reports p50 to p99.99.

**What to do at company level:** the platform architecture board owns the standard. The messaging platform team runs the tests in the group's own cloud subscription. Vendors may first review their settings in writing.

Score in this order: usable throughput per unit of cost, spare capacity above the 30 teams' forecast peak and behaviour during recovery, then features.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Throughput while meeting the target | Matches how teams will really run | Lower numbers. Longer tests |
| Several workload types | Fair to small and large messages | More runs to study |
| Runs with failures | Shows behaviour on a bad day | Extra engineering time |

**Where this stops working:** both brokers may handle the group's forecast peak with plenty to spare. Then the performance standard no longer decides anything. Choose on ordering guarantees, operations, skills and cost.

**Edge cases and exceptions:**

- **Tiny messages still matter to some teams.** Teams sending 100-byte events (likes, views) at very high rates are limited by the overhead of each message. So keep a small-message test type.
- **Managed tiers limit throughput.** In a managed service, the limit may come from its price tier, not its engine. Test the exact tier and quotas you would buy.

#### Follow-up question and quick answer

> **Follow-up:** Vendor A says the group's test was set up wrongly, and offers tuned settings. What do you do?
>
> **Quick answer:** Accept settings that are valid and documented for production. Then run both vendors again, each with its best settings that are safe for production, under the same rules. Reject anything that lowers durability or changes the workload. Publish both runs.

> 🔗 **Go deeper:** [Q305. Twelve percent benchmark noise hides pricing regressions](#perf-m06/h-q305-twelve-percent-benchmark-noise-hides-pricing-regressions) · [Numbers every engineer should know](#sd-numbers)

> **Mini-challenge:** A shop's checkout takes 200 ms at p50. That is 30 ms of checking (validation) on CPU, 120 ms waiting for the payment provider, and 50 ms writing the order. The write holds one of 60 database connections the whole time. Throughput is stuck at 1,200 orders a second. Team A wants to rewrite validation so it runs ten times faster. Team B wants to move the email and loyalty writes out of the transaction with an outbox (save the task, do it later). That cuts the write to 20 ms. Which idea improves latency more? Which improves throughput more?

<details><summary>Answer</summary>

**Latency, by Amdahl's law ([Q346](#perf-m07/h-q346-rewriting-the-rules-engine-buys-13-percent)):**
- A: validation goes from 30 to 3 ms and saves 27 ms: 200 to 173 ms, 13.5%. Even an instant validator saves only 30 ms, 15%.
- B: the write goes from 50 to 20 ms and saves 30 ms: 200 to 170 ms, 15%.

The two are nearly equal.

**Throughput, by Little's law ([Q349](#perf-m07/h-q349-raising-the-concurrency-limit-only-adds-waiting)):** each connection finishes 1 ÷ 0.05 = 20 orders a second, and 60 × 20 = **1,200**. That is exactly today's limit. So the connection pool is the bottleneck.

- A does not change the pool: still 1,200.
- B: 1 ÷ 0.02 = 50 per connection, and 60 × 50 = **3,000 a second**, two and a half times more.

Choose B. Then look at the biggest part, the 120 ms payment wait (60% of the time). It holds no connection, so it limits latency but not throughput. Measure it from your side, and start it as early as you have the data it needs.

</details>

### The Universal Scalability Law: finding the peak

Amdahl's law says more workers give smaller and smaller gains. Real systems can do worse: after a peak, more workers give less throughput. The Universal Scalability Law (USL), by Neil Gunther, describes that curve.

**The everyday example:** a few cooks in one kitchen share the stove and take turns. With many cooks, they also spend their time telling each other what they're doing.

The formula has two costs, for N workers, threads or servers.

```text
speed-up(N) = N / (1 + a(N - 1) + b*N(N - 1))

a = contention: time spent waiting for a turn (a lock, one log)
b = coherency:  time spent keeping each other up to date
```

With `b = 0` you get Amdahl's law: the curve flattens but never falls. Any `b` above zero makes it fall in the end. The peak is near `N = square root of ((1 - a) / b)`.

This table uses made-up values of `a = 0.05` and `b = 0.001`.

| Workers | Speed-up |
|---|---|
| 8 | 5.7 |
| 16 | 8.0 |
| 32 | 9.0 |
| 64 | 7.8 |

The peak is near 31 workers. Above that, you pay for more machines and get less work.

**How to use it:**

1. Measure throughput at five or more sizes, for example 1, 2, 4, 8, 16 and 32.
2. Change only the size. Keep the data and the work mix the same.
3. Fit `a` and `b` to the results with a curve-fitting tool.
4. If `a` is large, shorten or split the thing everyone waits for.
5. If `b` is large, share less: partition the data, or stop workers needing to agree.
6. Measure again, because the fix moves the peak.

**When to use it:** to plan capacity, or to show why adding replicas will not help. **When not to:** it can't name the bottleneck for you, and it can't see a limit you never reached. A hard cap, such as a full connection pool or a log rate limit, can bend the curve sharply.

**The common mistake** is to test two small sizes and draw a straight line to 64. The coherency cost is tiny at small sizes and large at big ones. So the line promises throughput that never arrives.

## Reading the signals: saturation, errors and the USE and RED methods (Q353–Q359)

### Q353. Orders fall 30 percent while every dashboard is green

> **Scenario.** During a sale, a shop's checkout dashboards show an error rate of 0.1% and a p99 of 350 ms, both within target. Yet orders per minute are 30% below forecast and below the same hour last week, and no alert has fired. Using the RED method (Rate, Errors, Duration), what is the dashboard missing, where could the lost requests be failing? How would you alert on rate?

> **The idea:** A low error rate and fast replies say nothing about requests that never arrive. Watch the request rate too.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the checkout looks healthy because the orders that reach it succeed quickly. The problem is the orders that never reach it. Nothing on the dashboard counts missing customers. So a third of orders on sale day disappear without anyone noticing.

**The everyday analogy:** a supermarket manager watches the checkouts: short queues and no card failures. Meanwhile the front door is stuck half closed, and a third of shoppers give up in the car park. The checkouts can only report on people who reach them. Where the analogy fails: a manager would notice an empty shop. A dashboard notices nothing unless someone charts how many shoppers *should* be arriving.

#### Architectural answer

**1. Root cause / core challenge**

The **RED method** gives every service that handles requests three signals: **Rate** (requests per second), **Errors** (how many fail) and **Duration** (how long they take). The dashboard has E and D. It has no R compared with what **should** be happening.

An error rate is a ratio: failed requests ÷ requests that **arrived**. Requests that never arrive are in neither number. Say the forecast is 10,000 orders a minute (illustrative):

- The real number is 30% lower: 7,000 a minute. So 3,000 a minute are missing.
- Errors you can see: 0.1% × 7,000 = **7 failed orders a minute**.
- Real loss: **3,000 a minute**. That is over 400 times what the error panel shows.

p99 looks healthy for the same reason. It only describes requests that arrived.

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
- **Edge:** a web application firewall (WAF, a filter for bad web traffic) has a rule set for sale-day bots, and it blocks real shoppers.
- **Gateway:** a rate limit returns `429` (too many requests) before checkout ever counts the request.
- **Payment:** the card-holder check (3-D Secure) times out and shoppers give up. Meanwhile checkout already returned 200 (success) for "payment started".
- **Soft errors:** a 200 response that says "promotion unavailable" counts as success.

**How to prove it:** compare counts for the same minute at every step. Count basket views, "Pay" clicks from real-user monitoring and edge requests. Count gateway requests by status, checkout requests and confirmed orders. The step where the count drops is where orders are lost.

**2. Production architectural fix**

1. **Now:** compare edge and gateway status codes (403, 429, 503) with last week's. Check errors by device in the latest front-end release. Check payment confirmation rates. Undo recent changes at the step where the count drops.
2. **Add Rate compared with a normal level.** Chart orders per minute against the sale forecast and the same minute last week. Also add a **funnel** (steps with fewer people at each): basket viewed, checkout started, payment submitted, order confirmed, with the share that moves from step to step.
3. **Alert when the rate falls:**
   - **Sale days:** page (call the on-call engineer) when orders stay below 80% of forecast for 10 minutes (illustrative). Use a range, because forecasts are not exact.
   - **Normal days:** page below 70% of the same minute last week for 15 minutes (illustrative). Azure Monitor **dynamic thresholds** (limits learned from history) can alert on the **Lower than** side. Microsoft Learn says they learn from 10 days of history, need three weeks for weekly patterns, and will not fire until they have three days and 30 samples. A sale day is not normal, so keep the forecast range for sales.
   - **Funnel steps:** page if the share from "payment submitted to order confirmed" falls below its usual level.
4. **Measure outside the service** with real-user monitoring and edge and gateway logs. Then requests that failed early appear on the same chart.
5. **Count soft errors** by business result (order placed, promotion rejected, payment declined by reason), not only HTTP status.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Rate compared with forecast | Catches silent loss on sale days | A wrong forecast causes false pages |
| Funnel step alerts | Points to the failing step | Needs matching events from client and server |
| Real-user monitoring | Sees failures before the server | Consent rules and ad blockers hide some users |

**Where this stops working:** rate alerts need a lot of traffic. For a small brand with 20 orders a minute, a 30% drop can be chance. Use windows of 30 to 60 minutes, or automated test purchases, instead.

**Edge cases and exceptions:**

- **Bots keep the request rate up.** Traffic from bots (automated programs) can keep requests per second steady while real orders fall. Alert on **confirmed orders**, not raw requests.
- **Peaks differ by market.** A worldwide sale peaks at different hours in each country. So an outage in one market is hidden in the total. Set a normal level for each market.

#### Follow-up question and quick answer

> **Follow-up:** The cause was a WAF rule that blocked one mobile network's address range. Why did no error alert see it?
>
> **Quick answer:** The WAF answered 403 (forbidden) at the edge, so checkout never saw those requests and its error rate stayed at 0.1%. Count edge blocks as errors in the checkout journey. Alert when blocked requests for any carrier or region jump compared with last week.

> 🔗 **Go deeper:** [02:47: green dashboards, failing checkouts](#sre-story/h-02-47-green-dashboards-failing-checkouts) · [Golden signals, RED and USE](#sre-cheatsheet/h-golden-signals-red-and-use)

### Q354. Infrastructure looks fine at 35 percent CPU

> **Scenario.** A payments API's p99 has risen to 3 s. On the incident call, CPU is at 35% and memory at 50%, and everyone agrees the servers are fine. Use the USE method (Utilisation, Saturation, Errors). Which resources would you list for this service beyond CPU and memory? What sign of being full would you check for each, and in what order?

> **The idea:** Low CPU and memory don't mean everything is fine. Requests may be waiting for a pool, a lock or a queue.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** payments are slow, but processor and memory look calm. That only shows that requests are not waiting for those two things. They are waiting for something else. The team needs a list of everything a request can wait for.

**The everyday analogy:** at a motorway toll station half the booths are idle, but traffic is backed up for miles. The road ahead is down to one lane because of roadworks. Counting busy booths tells you nothing about the queue. Where the analogy fails: drivers can see roadworks. In software, the "one lane" may be a pool of 100 connections that no dashboard shows.

#### Architectural answer

**1. Root cause / core challenge**

The **USE method** checks every resource a request needs for three things:

- **Utilisation** (how busy it is)
- **Saturation** (how much work is waiting for it)
- **Errors**

A **resource** is anything with limited capacity. CPUs are one. So are connection pools, thread pools, locks and other companies' rate limits.

**Little's law** shows that a queue exists before you find it: requests in flight = requests per second × average time of each. Say (illustrative) there are 400 requests a second, and the average time rose from 150 ms to 1.2 s:

- Before: 400 × 0.15 = **60** in flight.
- Now: 400 × 1.2 = **480** in flight.

About 420 requests are waiting somewhere. CPU at 35% says they are not waiting for CPU. Also, "35%" is usually an **average** across pods and over a minute. One pod can be at 100% while others are idle. And a container can be **throttled** (paused by its CPU limit) while the average looks low.

**2. Production architectural fix**

**The resources, each with its sign of saturation:**

| # | Resource | Sign of saturation |
|---|---|---|
| 1 | Incoming requests | In flight (`http.server.active_requests`), `kestrel.queued_connections`, `aspnetcore.rate_limiting.queued_requests` |
| 2 | .NET thread pool (shared workers that run request code) | `dotnet.thread_pool.queue.length` rising |
| 3 | Database connection pool | Requests waiting for a connection, and wait time (SqlClient's default maximum is 100) |
| 4 | Outgoing HTTP pools (card scheme, fraud service) | Pending requests and connect time for each destination |
| 5 | Outgoing ports (SNAT) | Load Balancer **Used** compared with **Allocated SNAT Ports**. **SNAT Connection Count** with state Failed above zero means ports have run out |
| 6 | CPU per container | Throttled periods per pod |
| 7 | Garbage collection (freeing memory) | `dotnet.gc.pause.time` growth |
| 8 | Locks in the app | `dotnet.monitor.lock_contentions` |
| 9 | Database server | CPU, log writes, worker threads, sessions blocked on busy account rows |
| 10 | Limits of services you call (HSM, card network, fraud vendor) | `429` responses. Queueing in the client |

An HSM is a hardware security module (a secure device for keys). **SNAT** (source network address translation) lets many private servers share a few public addresses for outgoing calls. Each connection uses one port, and ports can run out.

**The order to check them.** Start with the cheapest and strongest evidence, then move outwards along the request's path:

1. **Traces first (2 minutes).** If 2.7 s of 3 s is in "acquire connection" or one dependency span, go straight to that resource.
2. **Incoming queue and in-flight count:** these confirm the gap that Little's law showed.
3. **Thread pool, database pool, outgoing pools:** these are the most common hidden queues in a .NET payments API. A thread-pool queue that keeps growing usually means blocking calls inside async code.
4. **SNAT ports:** failed SNAT connections look like slow connects and timeouts.
5. **Throttling per pod and garbage-collection pauses:** these rule out one busy pod hidden by an average.
6. **The database server and its locks,** then limits of services you call.

**Then fix what you find:**

- make a pool bigger only if the database has spare capacity
- replace blocking calls with async ones
- reuse `HttpClient` connections
- add NAT Gateway (which Microsoft Learn recommends for more SNAT capacity)
- or split a busy account row

**Guardrail.** Make the table above the service's standard USE dashboard. Alert on the saturation column, not on CPU.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Full USE list for each service | Finds hidden queues quickly | Work to add measurements for pools and limits |
| Look at traces first | Often skips most of the list | Trace sampling must keep the slow requests |

**Where this stops working:** USE finds resources that are full. Maybe the slowness is only extra work, such as a new fraud rule doing ten times more lookups, with nothing waiting. Then no resource looks full. A profiler, or comparing spans with last week's, finds it.

**Edge cases and exceptions:**

- **The full point moves when you fix it.** You may raise the pool from 100 to 300. That can move the queue into the database server, where it hurts every service. After each change, watch the next resource along the path.
- **Short spikes disappear in averages.** A pool empty for 10 seconds every minute looks "fine" on average. Use maximums, or percentiles over short windows, for saturation signals.

#### Follow-up question and quick answer

> **Follow-up:** Traces show 2.6 s in "acquire database connection", but database CPU is 30%. What do you do now?
>
> **Quick answer:** Connections are held too long. The database is not short of capacity. Look for transactions kept open during an outgoing call, such as a fraud check inside the transaction. Moving that call outside usually frees the pool without changing its size.

> 🔗 **Go deeper:** [Q13. Explain the RED and USE methods. When do you use each?](#sre-interview-tier1/h-q13-explain-the-red-and-use-methods-when-do-you-use-each) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool)

### Q355. Fast failures pull median latency down

> **Scenario.** During an incident, a social app's comment API showed median delay falling from 180 ms to 60 ms. The on-call engineer first thought this was good news. In fact, 40% of requests were failing in about 3 ms. A spam filter service behind it was refusing connections, and those quick failures were counted in the delay numbers. Why does mixing failures into delay mislead, and how should the service report delay and errors?

> **The idea:** Fast failures make the typical time look better. Measure successful and failed requests separately.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the "how fast" number got better because four in ten comments were rejected almost at once. Rejecting someone quickly is not serving them quickly. The service should report how fast the successful posts were. It should report how many posts failed separately.

**The everyday analogy:** a restaurant times how long each guest waits from arriving until being "dealt with". One night the kitchen breaks, and the host sends four in ten guests away at the door within seconds. The average wait drops sharply, and the manager's report says it was the best night of the year. Where the analogy fails: the manager would hear complaints at the door. A latency chart cannot hear anything.

#### Architectural answer

**1. Root cause / core challenge**

Terms:

- **Latency** (or **duration**) is how long a request takes.
- The **median** (p50) is the middle value: sort all requests by time and half are faster.
- A **downstream** service is one that your service calls, here a spam filter.

When failures are mixed in, the median describes something else. Sort 100 requests from fastest to slowest:

- Positions 1 to 40: failures at about 3 ms.
- Positions 41 to 100: the 60 successful posts.
- The median, position 50, is the 10th fastest success. That is about the **17th percentile of successes** (10 ÷ 60).

So "median 60 ms" means "the fastest sixth of successful posts took 60 ms". That tells you nothing. The mean is wrong too.

If successes stayed at 180 ms, the mean becomes 0.4 × 3 + 0.6 × 180 = 1.2 + 108 = **about 109 ms**. It looks like a 40% improvement during an outage.

It also works the other way. A downstream service may **time out** after 10 s instead of refusing. Then failures push latency up, and engineers search for slowness that is really an error.

**How to prove it:** split the same chart by result (success or failure). Successes stayed near 180 ms. Failures were at 3 ms and made up 40% of traffic.

**2. Production architectural fix**

1. **Main duration = successful requests only:** p50, p95 and p99 of successful posts.
2. **Errors as a separate signal:** failed ÷ all requests, with its own alert.
3. **A small panel for how long failures take.** Slow failures (timeouts) keep threads busy. Fast ones usually mean refused or rejected, and point to a dependency or a limit.
4. **One combined "good request" measure for the target.** A request is good if it **succeeded and** finished within, say, 400 ms (illustrative). Good ÷ all is the service-level indicator (SLI). A fast failure counts as bad. So the incident shows as a 40% drop, not an improvement.
5. **Tag the result on every measurement.** For OpenTelemetry's `http.server.request.duration`, the spec sets `error.type` when a request ends in an error, and leaves it empty on success. ASP.NET Core sends it, so dashboards can filter on it.

```kusto
// shape only - check the current docs
requests
| where timestamp > ago(30m) and name == "POST /comments"
| summarize n = count(),
            p50 = percentile(duration, 50),
            p99 = percentile(duration, 99)
          by success, bin(timestamp, 1m)
```

6. **Fix the design gap.** When the spam filter is down, the API could accept the comment as "waiting for review". It keeps the comment hidden from the public and checks it when the filter is back. That is better than failing 40% of posts. The trust and safety team must agree to this in advance. A circuit breaker (stops calls to a failing service for a while) stops the API from hitting a filter that refuses connections.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Duration of successes only | Shows what successful users felt | Hides failures unless you also watch errors |
| Combined "good request" SLI | One honest number for targets and alerts | Needs an agreed time limit for each endpoint |
| Accept and hold when the filter is down | Users can still post | Abusive content can queue up. Needs a clear rule |

**Where this stops working:** splitting by success needs an honest meaning of "failure". The API may return 200 (success) with an error inside the response. Then every failure is a fast "success" again. So fix the status codes (or tag business results) first.

**Edge cases and exceptions:**

- **Client errors are not service failures.** A `400` (bad request) for an empty comment is the user's mistake. Track 4xx errors separately. But check sudden jumps, because a broken app release looks like that.
- **Retries multiply fast failures.** Apps that retry at once after a 3 ms failure can triple the request rate. Count unique posts as well as requests. Make clients wait longer between retries, with jitter (random delay).

#### Follow-up question and quick answer

> **Follow-up:** With your design, which alert would have fired first?
>
> **Quick answer:** The good-request SLI. 40% of posts turned bad at once, using up a month's error budget (allowed bad requests) within minutes. So a fast burn-rate alert (budget used too quickly) pages almost at once. The error panel then shows the type of cause (connection refused).

> 🔗 **Go deeper:** [Q423. Checkout p99 improves because failures got faster](#perf-m09/h-q423-checkout-p99-improves-because-failures-got-faster) · [Latency SLOs burn too](#sre-burn-rate/h-latency-slos-burn-too)

### Q356. Saturation warnings fifteen minutes before the breach

> **Scenario.** A shop's sale-day alerts all watch p99 delay and error rate, so they fire only after shoppers are already hurt. In last year's incident, two numbers started rising 15 minutes before checkout p99 missed its target. They were the count of waits for a database connection and the age of the oldest message in the order queue. Which signs of fullness would you alert on early? How would you set their limits, and how would you stop them waking people for nothing?

> **The idea:** Work starts waiting before users feel it. Alert on waiting, as well as on delay and errors.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** today the alarm rings only when shoppers are already suffering. Last year two "pressure" numbers rose a quarter of an hour earlier. Watching them gives the team 15 minutes to act. But they must not ring every time a busy minute passes without harm.

**The everyday analogy:** a town by a river floods when the river goes over its banks. Water meters further up the river show it rising hours earlier. Flood teams act on those meters. But they know a short rise after one rain shower does not need sandbags. Where the analogy fails: rivers rise slowly. A software queue can go from calm to overflowing in two minutes, so you must read its meter every minute.

#### Architectural answer

**1. Root cause / core challenge**

Terms:

- A **symptom** alert fires on what users feel.
- A **saturation** signal measures work **waiting** for a resource.
- A **leading indicator** changes before the symptom does.
- The **pool wait count** is how many requests are waiting for a database connection.
- The **oldest message age** is how long the oldest order not yet processed has waited in the queue.

Saturation rises first because queues fill up before they overflow. Here is an example order queue:

- Orders arrive at 1,200 a second, and workers clear 1,000 a second.
- The backlog grows by 1,200 − 1,000 = 200 a second.
- After 5 minutes: 200 × 300 = 60,000 orders. At 1,000 a second that is 60 s of work. So a new order waits about a minute.

p99 hardly moves at first. The age of the oldest message rises from the first second.

A connection pool behaves the same way. With 100 connections (illustrative) and 20 ms per query, it serves 100 ÷ 0.02 = 5,000 queries a second. Above about 80% of that, waits appear and grow fast.

**2. Production architectural fix**

**Leading indicators, measured in time where possible:**

1. **Database pool:** wait time and number of requests waiting.
2. **Order queue:** age of the oldest message and estimated time to empty the queue. Azure Service Bus reports counts such as `ActiveMessages`, but not age. A small monitor that looks at the first message without removing it (peek) can work out the age.
3. **Thread pool queue length** (`dotnet.thread_pool.queue.length`) and **requests in flight** compared with the concurrency limit.
4. **Autoscaler at its maximum** number of replicas, or pods waiting for nodes (servers).
5. **Database** log write rate and CPU compared with the tier's limit.

**How to set thresholds (alert levels):**

1. **Replay last year.** Note each signal's value about 15 minutes before p99 broke its target (for example, oldest age 20 s, pool wait 50 ms; illustrative).
2. **Test on the last 90 days.** Count how often the threshold would have fired without a problem after it. Aim for at most one false page a month (illustrative).
3. **Confirm in a load test** pushed past capacity. Record each signal at the knee (the point where performance starts to fall).
4. **Use seconds, not counts.** 60,000 messages is fine if the queue clears 10,000 a second, and a crisis at 500 a second.

**How to stop useless pages:**

1. **Lasting:** above the threshold for 5 minutes, not one data point.
2. **Rising:** page when it is "above the threshold and still rising", or when the predicted time to failure is under 15 minutes.
3. **Two levels:** a warning goes to the team chat with a runbook (step-by-step guide). Only the higher level, or two signals together, pages.
4. **Context:** ignore pool alerts when traffic is very low (3 a.m. batch jobs). Turn off notifications during planned load tests with Azure Monitor **alert processing rules**, which can do this on a schedule. Microsoft Learn says a new rule can take up to 30 minutes to start working, so create it early.
5. **Check accuracy every month:** pages someone acted on ÷ pages sent.

Do not use dynamic thresholds (limits learned from history) here. A sale day is meant to be unusual. Also, Microsoft Learn lists Service Bus `ActiveMessages` as a metric they do not support.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Saturation alerts | Some minutes of warning | More signals to tune and own |
| Time, not counts | Thresholds still work as you grow | Need to measure age or drain rate |
| Page only on two signals | Fewer false pages | Misses failures that only one signal shows |

**Where this stops working:** leading indicators are only early when a failure builds up slowly. A bad release or a lost dependency can break checkout in seconds. Symptom alerts and a fast rollback (return to the old version) cover that.

**Edge cases and exceptions:**

- **One bad message keeps the age high.** A poison message (one that always fails) can stay at the front. It pushes the oldest age up while everything else moves. Move it to the dead-letter queue after a few tries, and alert on dead-letter growth separately.
- **Autoscaling hides the signal, then stops.** Workers scale out and keep the age flat until the maximum replicas or the database limit. Then the age jumps. Alert on "at maximum replicas" as a separate warning.

#### Follow-up question and quick answer

> **Follow-up:** The warning fires at 20:05, with 15 minutes to spare. What does the runbook (step-by-step guide) say?
>
> **Quick answer:** In this order: add queue workers if the database has spare capacity. Switch off checkout features that are not essential (recommendations, loyalty lookups) to reduce database load. Then turn on the sale waiting room. Each step has an owner and is practised before the sale.

> 🔗 **Go deeper:** [3. A Service Bus backlog monitor with age of oldest message](#messaging-operations/h-3-a-service-bus-backlog-monitor-with-age-of-oldest-message) · [Q327. Queue alarms set in messages instead of seconds](#perf-m07/h-q327-queue-alarms-set-in-messages-instead-of-seconds)

### Q357. Six hundred services with six hundred dashboard styles

> **Scenario.** A social media group's 600 services each have dashboards designed by their own teams. So in incidents across teams, nobody can read another team's view, and a recent outage took 50 minutes to find across eight services. The group wants a standard: RED signals for every service and USE signals for every shared resource. What exactly would the standard define, how would you roll it out to 80 teams, and how would you show it made finding faults faster?

> **The idea:** Teams read each other's data faster when it looks the same. Define the few signals everyone must show.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every team built its own monitoring screens. So in a big outage, nobody can read another team's screen. Finding the broken service among eight took almost an hour. With one shared layout, with the same signals in the same places, anyone can read any service quickly.

**The everyday analogy:** hospitals use one standard chart at every bed. It shows the same body measurements, in the same order, with the same colour ranges. A nurse moving between wards sees a patient getting worse in seconds, without learning each ward's forms. Where the analogy fails: all patients have the same kind of body, but services differ. So the standard must leave room for each team's own panels under the shared ones.

#### Architectural answer

**1. Root cause / core challenge**

Terms:

- **RED** is Rate, Errors and Duration: how many requests a service handles, how many fail, and how long they take.
- **USE** is Utilisation, Saturation and Errors for a **shared resource**, such as a database, cache, message broker or node pool (group of servers).
- To **localise** an incident is to find which part is broken.

Most of the 50 minutes was spent translating. 50 ÷ 8 = **about 6 minutes per service** to find the dashboard, understand it and ask its owner. With a standard view, each service takes one look.

It also removes building work. 600 ÷ 80 = **7.5 services per team**, each with hand-made dashboards to look after.

**2. Production architectural fix**

**What the standard defines:**

1. **Signal definitions.**
   - *Rate:* requests per second for each route.
   - *Errors:* failed ÷ all requests. 5xx errors and timeouts count. 4xx errors are shown separately. "200 with an error body" is banned or tagged.
   - *Duration:* p50, p95 and p99 of **successful** requests, worked out from histograms. Never average percentiles from different pods.
   - *Dependencies:* the same signals for each service you call.
   - *USE:* for each shared resource, utilisation %, saturation as time (queue wait, oldest message age) and errors.
2. **Names and labels** from the OpenTelemetry semantic conventions (standard naming rules): `http.server.request.duration` with `http.route`, `http.response.status_code` and `error.type` (all stable in the spec), plus `service.name`, environment, region and version.
3. **A cardinality budget.** **Cardinality** is the number of different label combinations. Each one is a separate time series that must be stored. For example, 600 services × 20 routes × 4 result types × 15 histogram buckets = **720,000 series**, before regions. So do not use user or post IDs as labels, and limit the number of routes per service.
4. **One generated layout:**
   - row 1: the service's RED
   - row 2: RED for each dependency
   - row 3: USE for the resources it uses
   - row 4: markers for releases and settings changes

   Team panels go below.
5. **Ownership data** (owner, on-call rota, tier, runbook) in the service catalogue, which the dashboards read.

**Rolling it out to 80 teams:**

1. **Make adoption free (months 1-2).** The platform team provides ready-made OpenTelemetry instrumentation (measurement code), or the Azure Monitor OpenTelemetry Distro, so RED needs no code. It also creates dashboards from the catalogue, for example as templated Azure Managed Grafana dashboards. Three pilot (first test) teams find the problems.
2. **Start where incidents happen (months 2-4):** the eight services from the outage, then the 50 that appear most often in last year's incident timelines.
3. **All tier-1 (most critical) services (months 4-8), then the rest,** with an automatic scorecard per team that shows how well it follows the standard.
4. **Make it a condition:** the production readiness review (check before going live) requires the standard view. Exceptions have an end date.

**Who decides:** an observability (monitoring) working group writes the draft. The architecture review board approves it. The platform team owns the library and the dashboard generator. The CTO's office supports the scorecard.

**Proving it made diagnosis faster:**

- **Starting figure:** time to localise (from "incident declared" to "broken part named"), taken from last year's incident records. The recent outage is one point, at 50 minutes.
- **Track it every quarter** for incidents that involve converted services, against a target such as a median under 15 minutes (illustrative).
- **Game days:** cause a fault on purpose in a random converted service. Time how long an engineer from another team takes to name it.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Generated dashboards | The same view everywhere. No upkeep for teams | Less freedom. A generator to maintain |
| Strict label rules | Limited cost. Fast queries | Detail moves to traces |

**Where this stops working:** RED and USE find failures of speed and availability. They do not show wrong results (bad feed ranking, duplicate notifications) or faults on users' devices. Those need business-result metrics and real-user monitoring.

**Edge cases and exceptions:**

- **Services that have no requests.** Stream processors and batch jobs need RED defined again. Use items processed per second, failed items and processing delay, in the same layout.
- **Shared resources with no owner.** A cache used by 40 services often has no owner, so nobody acts when its USE row is red. Give it an owner before it gets a dashboard.

#### Follow-up question and quick answer

> **Follow-up:** Three senior teams say their own dashboards are better, and refuse to change. What do you do?
>
> **Quick answer:** Let them keep them, under the standard rows. The standard only takes the top of the page and the definitions, because those are what other teams read at 3 a.m.

> 🔗 **Go deeper:** [Template 3: the RED and USE dashboard for every service](#sre-pillars/h-template-3-the-red-and-use-dashboard-for-every-service) · [Q183. Nine hundred APIs with no shared definition of fast](#perf-m04/h-q183-nine-hundred-apis-with-no-shared-definition-of-fast) · [Cardinality rules](#sre-cheatsheet/h-cardinality-rules)

### Q358. Two thousand CPU alerts a week nobody acts on

> **Scenario.** A banking group's monitoring raises about 2,000 threshold alerts a week, mostly CPU and memory on single servers. On-call engineers act on fewer than one in ten. Meanwhile, customers were the first to report two of last quarter's payment slowdowns. How would you move the group from alerts about causes to alerts about symptoms on customer journeys? Where do alerts about fullness still belong?

> **The idea:** A high CPU number is only a possible cause. Alert first on what customers can't do.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank's alarms ring all the time about busy servers, and engineers have learned to ignore them. The alarm that matters, "customers cannot pay", does not exist. So customers report it instead. Alarm on what customers experience. Keep server alarms only for the few cases where they give real warning.

**The everyday analogy:** a block of flats has smoke alarms so sensitive that toast sets them off every day, so people remove the batteries. When a real fire starts, a neighbour across the street calls the fire brigade. A better building sounds the alarm for smoke on the stairs, where people must escape. The kitchen sensor only shows a quiet light on a control panel. Where the analogy fails: a fire is obvious once it starts. A slow payment system can harm thousands while every server looks normal.

#### Architectural answer

**1. Root cause / core challenge**

Terms:

- A **cause-based alert** watches a possible cause ("CPU above 80% on server X").
- A **symptom-based alert** watches what customers feel ("payments taking over 2 s").
- A **customer journey** is a task a customer completes, such as making a payment.
- A **service level objective (SLO)** is a target for a journey, such as "99.5% of payments finish within 2 s over 30 days" (illustrative).

The sums behind alert fatigue (people stop reacting to alerts):

- 2,000 a week, and fewer than 1 in 10 acted on: **at least 1,800 ignored a week**, about 257 a day.
- Say there are 25 on-call rotas (duty teams; illustrative): about 10 ignored alerts per rota per day. People learn that alerts mean nothing.

Cause-based alerts fail in both directions. They fire when nothing is wrong (a busy server doing its job). They stay silent when customers suffer. A slow card network or a full connection pool slows payments while every server is at 40% CPU. That is how customers found two slowdowns first.

**2. Production architectural fix**

**How to move to symptom-based alerts:**

1. **Review (weeks 1-4).** Export 90 days of alerts and what happened after each. Delete any alert nobody acted on, or move it to a dashboard. Expect most of the 2,000 to go.
2. **Define 10 to 15 journeys (weeks 2-8):** make a payment, card authorisation (approval), log in, view balance. Measure each at the edge or API gateway, which every customer request passes through: success rate and duration.
3. **Agree SLOs with each journey's business owner.** Alert on **burn rate**: how fast the journey is using up its allowed failures. A fast burn pages (calls the on-call engineer) within minutes. A slow leak opens a ticket.
4. **Run old and new alerts side by side (6-8 weeks).** Replay the two slowdowns from last quarter. The new alerts must fire before the first complaint. Then turn off the old paging.
5. **Connect it to the regulator.** Operational-resilience rules ask banks to keep important business services within impact tolerances (the most disruption allowed). Link journeys to those services. Then the same SLO data shows how close each one came.

**Where saturation alerts still belong:**

- **Sudden limits with no early symptom (hard cliffs).** Examples are disk or log space, certificate expiry, and running out of connection pool or outgoing ports. Others are HSM (secure key device) signing capacity and licence limits.
- **Deadlines:** payment scheme cut-offs and batch windows. Alert on "expected finish is after the cut-off".
- **Shared platforms:** a platform team's customers are other teams. So saturation of its shared database or broker **is** its symptom.
- **Capacity planning:** high utilisation for a long time opens a ticket for the weekly capacity review, never a page.

**What to do at company level:**

- **Who decides.** The head of SRE (reliability) owns the alerting standard. Business owners agree journey SLOs. The operational risk committee reviews journey reports every quarter.
- **Standard.** Every alert that pages names a journey or a hard cliff, and has a runbook (step-by-step guide) and an owner. It is reviewed if people act on less than 50% of them (illustrative).
- **Success measures.** Pages per on-call shift, alert accuracy (acted on ÷ sent), and the share of customer-affecting incidents that monitoring finds before any customer reports them. Set a target such as 90% (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Journey SLO alerts | Fire when customers are hurt. Fewer pages | Needs measurement at the edge and business agreement |
| Burn-rate alerting | Pages based on how serious it is, not short spikes | Harder to explain than a simple limit |

**Where this stops working:** symptom alerts need traffic. A journey with only a few requests an hour (a rare company payment type) gives jumpy rates. Use automated test transactions or longer windows, and keep hard-cliff alerts on its key resources.

**Edge cases and exceptions:**

- **Partial outages hide in totals.** One failing card scheme or region hardly changes the overall success rate. Split the journey SLI by the main categories, within a cardinality budget (limit on number of series).
- **Customers trying again.** A payment that fails and then succeeds counts as one failure and one success. Also track journeys per customer attempt. If not, a bad retry experience looks like 50% success.

#### Follow-up question and quick answer

> **Follow-up:** An infrastructure lead says, "If we turn off CPU alerts, we will miss the next capacity problem." What do you answer?
>
> **Quick answer:** Capacity problems are still caught. Usage trends open tickets for the capacity review, and resources with hard limits keep their alerts. The change is that a busy server no longer wakes anyone at 3 a.m. unless a journey or a hard limit is at risk.

> 🔗 **Go deeper:** [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [The alert audit](#sre-burn-rate/h-the-alert-audit) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q359. Nobody measures the 60 external dependencies

> **Scenario.** A retail group's 25 brands call about 60 outside services, from payments and tax calculation to address lookup and fraud checks. None is measured from the caller's side. So when a tax API slowed from 80 ms to 2 s on Black Friday, it took 70 minutes to find. How would you measure rate, errors and duration for every outside dependency across the group, and who would own the measures?

> **The idea:** A supplier's status page doesn't show what your code sees. Measure each outside call from your side.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group's shops depend on about 60 outside companies, but nobody times how fast they answer. On the busiest day of the year, the tax service became 25 times slower. Every team searched its own code for over an hour. If every outside call had been timed the same way everywhere, the tax service would have been named in minutes.

**The everyday analogy:** a restaurant group times every dish its kitchens make but never records when suppliers deliver. One Saturday the fish arrives two hours late, and each kitchen spends the evening blaming its own cooks. A delivery record at every back door would show the cause at once. Where the analogy fails: a late delivery delays one menu. A slow API keeps servers busy waiting for it, so work that never needed tax slows down too.

#### Architectural answer

**1. Root cause / core challenge**

Terms:

- An **external dependency** is a service run by another company that your code calls.
- **Caller-side** measurement times the call from your own code, including the network and the vendor's queue. A vendor's status page shows only what the vendor sees.
- **RED** is Rate, Errors and Duration.

Why a slow tax API hurt everything. Use Little's law (calls in progress = calls per second × time per call) with 300 tax calls a second (illustrative):

- Before: 300 × 0.08 s = **24** calls in progress.
- During: 300 × 2 s = **600** calls in progress, 25 times more.

Those waiting calls hold threads and connections in every checkout service. So other work slows down too. Each team saw its own service get worse and checked itself first. That is where the 70 minutes went.

**2. Production architectural fix**

1. **One shared client for outgoing calls** for all brands. It is a platform library around the HTTP client that records OpenTelemetry's `http.client.request.duration`. The spec makes `server.address` required, and `error.type` marks failures. That gives RED for each destination with no extra code. Old (legacy) apps send outgoing calls through an egress gateway (an exit point) that records the same metrics.
2. **A list of dependencies:** name, hostnames (to match `server.address`), owner team, how critical it is, latency in the contract, timeout and fallback (backup plan).
3. **A group view of dependencies:** one row per dependency with calls per second, error rate, p50, p99 and the brands that call it. Application Insights already collects HTTP dependencies automatically.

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

4. **Alerts for each dependency:** p99 above three times normal for 5 minutes, or errors above the contract level (illustrative). On Black Friday this would fire within about 5 to 10 minutes and name the tax API.
5. **Synthetic probes** (automatic test calls) keep checking dependencies that get little traffic.
6. **Protect the callers.** Use a timeout based on the dependency's normal p99. Add a circuit breaker (stops calls for a while when it is failing), and a fallback agreed with the business. For tax, agree the fallback with the finance and tax teams, because estimating tax has legal effects.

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
| Platform observability (monitoring) team | The library, gateway, data pipeline and group view |
| Dependency owner (one integration team per vendor) | Alerts, runbook, timeout, fallback and raising problems with the vendor |
| Vendor management | Latency in contracts. Monthly reviews with data measured by us |
| Group architecture board | The standard and the list. No new vendor goes live without an owner |

**Success measures:** coverage (share of the 60 with caller-side RED and an owner), and time to name a dependency as the cause. Move from 70 minutes to a target such as under 10 (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shared client library | The same metrics everywhere | A library to maintain for each programming language |
| Named dependency owners | Someone acts within minutes | Integration teams take on on-call duty |

**Where this stops working:** caller-side metrics show that a dependency is slow, not why. Your own traffic may be the cause (a retry storm, or calls above the rate in the contract). Then the fix is yours. So also show your call rate next to the vendor's quota.

**Edge cases and exceptions:**

- **Vendor libraries that hide HTTP.** Some vendor SDKs use their own transport and skip the shared client. Wrap them in an adapter that measures, or mark them as not covered in the list.
- **One quota, 25 brands.** Brands may share one vendor account. So one brand's batch job can throttle (slow or block) everyone's checkout. Show each brand's call rate against the shared quota.

#### Follow-up question and quick answer

> **Follow-up:** The tax vendor's status page stayed green the whole time. How do you use your data at the contract review?
>
> **Quick answer:** Show your own p99 and errors, minute by minute, for the incident. Use a synthetic probe near the vendor to separate out network time. Then write percentile latency into the contract, measured at an agreed point and backed by service credits (money back).

> 🔗 **Go deeper:** [Q478. Tax-calculation vendor slows every checkout to 30 seconds](#perf-m10/h-q478-tax-calculation-vendor-slows-every-checkout-to-30-seconds) · [Q485. Provider status page stays green while writes slow sixfold](#perf-m10/h-q485-provider-status-page-stays-green-while-writes-slow-sixfold)

> **Mini-challenge:** A social media group's login goes through an API gateway to the identity service. During an incident, the identity dashboard shows 60,000 login requests a minute. 20% of them fail in about 5 ms, because a token-signing service refuses connections. Average latency seems to "improve" from 250 ms to 201 ms. At the same time, the gateway returns `429` (too many requests) to another 30,000 attempts a minute, which never reach identity. In the same minute last week there were 90,000 logins, all good. How many good logins are lost? What group standard would show this within minutes?

<details><summary>Answer</summary>

Count good logins against the normal level, as in [Q353](#perf-m07/h-q353-orders-fall-30-percent-while-every-dashboard-is-green):

1. Attempts: 60,000 reaching identity + 30,000 rejected = 90,000, which is normal demand.
2. Good logins: 60,000 × 0.8 = 48,000.
3. Lost: 90,000 − 48,000 = **42,000 a minute, about 47%**.

The identity dashboard shows 12,000 errors a minute. That is under a third of the loss, because the `429` requests never arrive. Its average is also wrong ([Q355](#perf-m07/h-q355-fast-failures-pull-median-latency-down)): 0.2 × 5 + 0.8 × 250 = 1 + 200 = 201 ms. The "improvement" comes from failures.

The standard:

- measure each critical journey at the gateway, which every attempt passes
- the SLI is good attempts (succeeded and under a time limit) ÷ all attempts, including `429`s
- compare the rate with the same minute last week
- measure duration for successes only, and show errors as a separate signal
- every dependency gets caller-side RED ([Q359](#perf-m07/h-q359-nobody-measures-the-60-external-dependencies)), so token signing shows up by name
- a named journey owner owns the number

</details>

## Check your understanding

1. **A single-threaded Node.js service runs in a pod with 4 vCPU. What gets full first, and why does the pod's CPU graph never show it?**

<details><summary>Answer</summary>

The event loop: it is one thread, so it uses one core. When that core is 100% busy, the pod shows 1 ÷ 4 = 25% CPU. An autoscaler that targets 60% of 4 vCPU (2.4 vCPU) can never start, because the process cannot use much more than one.

Latency rises while three vCPUs do nothing. Request 1 vCPU per pod, or run one worker process per core. Scale on requests per second or event-loop utilisation. See [Q347](#perf-m07/h-q347-single-threaded-presence-service-at-25-percent-cpu).

</details>

2. **A database's daily working set grows bigger than its buffer cache. What gets full first, and why is the result a sudden jump, not a slow slope?**

<details><summary>Answer</summary>

Memory runs out, so some reads go to storage. While under 1% of reads go to storage, p99 is a memory time. Once more than 1% do, p99 becomes a storage time, which is ten or more times slower.

In [Q334](#perf-m07/h-q334-ledger-working-set-outgrows-memory-overnight), the working set is 70 GB and memory is 64 GB. About 8.6% is not cached. A read that touches two pages misses about 16% of the time, far above 1%.

So reads went from 4 ms to 28 ms overnight.

</details>

3. **A nightly job loads 30 million cache entries at 04:00, all with exactly a six-hour TTL. What happens?**

<details><summary>Answer</summary>

They all expire together around 10:00. With an illustrative 20-minute load window, that is 30,000,000 ÷ 1,200 = 25,000 expiries a second. Popular keys then cause a stampede (many requests hit the database together). The refill sets new six-hour TTLs, so an echo comes back at about 16:00.

- Add jitter (random spread) to every TTL. Plus or minus 20% spreads expiry over 8,640 seconds.
- Refresh entries before they expire.
- Let only one caller per key load from the database.

See [Q338](#perf-m07/h-q338-six-hour-ttl-expires-30-million-entries-at-once).

</details>

4. **A new edge firewall rule blocks 30% of real shoppers. What happens to the checkout error-rate panel?**

<details><summary>Answer</summary>

Nothing. Error rate is failures ÷ requests that arrived. Blocked requests never arrive, so they are in neither number.

With 10,000 orders forecast per minute, 3,000 disappear while the panel still shows 0.1% of 7,000: seven errors. p99 looks fine for the same reason. You only see it if you chart the rate against a normal level and count at each step: edge, gateway, checkout, confirmed orders. See [Q353](#perf-m07/h-q353-orders-fall-30-percent-while-every-dashboard-is-green).

</details>

5. **For outgoing payments, which would you choose at 75% utilisation: sixteen pools of four workers, or one shared pool of 64? Why?**

<details><summary>Answer</summary>

The shared pool, with bulkheads (limits per scheme). In a small pool, a burst finds its four workers busy while others are idle. There is about a 51% chance of waiting and about 306 ms average wait.

With 64 in one pool, it is about 1.8% and under 1 ms. But limit each scheme (say 12 workers) and set a timeout on every scheme call. A gateway that slows to 30 s would need 5 × 30 = 150 workers and would fill a pool with no limits. See [Q322](#perf-m07/h-q322-sixteen-small-worker-pools-versus-one-shared-pool).

</details>

6. **At the evening peak, would you keep running every search on 8 parallel threads? Or would you change the number of threads with the load? Why?**

<details><summary>Answer</summary>

Make it depend on load. Eight threads cut p50 from 80 to 20 ms, but each search uses about 160 ms of CPU, not 80. On a 16-core node (illustrative), capacity halves from 200 to 100 searches a second.

So at 150 a second, utilisation goes from 75% to 150%. At 75%, the wait is about 3 service times, by ρ ÷ (1 − ρ). At 150%, the queue never stops growing.

Use many slices when cores are idle, and one when the node is nearly full. See [Q350](#perf-m07/h-q350-parallel-segment-search-cuts-p50-but-costs-throughput).

</details>

7. **Quick calculation: a partner allows at most 300 calls at the same time. Responses take 1.5 s normally and 4 s at peak. You need 120 calls a second. What throughput does the limit allow, and how many slots (places) do you need?**

<details><summary>Answer</summary>

Little's law: throughput = concurrency ÷ response time.
- Normal: 300 ÷ 1.5 = 200 a second. You need 120 × 1.5 = 180 slots, 60% of the limit.
- Peak: 300 ÷ 4 = 75 a second. You need 120 × 4 = 480 slots, 1.6 times the limit.

At peak, 120 − 75 = 45 calls a second cannot start. Agree a rate and a response time with the partner, not only a concurrency number. See [Q324](#perf-m07/h-q324-credit-bureau-concurrency-cap-sets-lending-throughput).

</details>

8. **Quick calculation: a banking app's home screen makes 30 blocking calls per session, each with a p99 of 1.2 s. Assume the calls are independent. What share of sessions gets at least one slow call? What if each call were held to p99.9?**

<details><summary>Answer</summary>

Chance that all 30 are faster than p99: 0.99 to the power 30. 0.99 to the power 10 is about 0.904, and 0.904 cubed is about 0.739. So about **26%** of sessions get a slow call.

At p99.9, 0.999 to the power 30 is about 0.970, so about **3%**. Making fewer calls helps as much as fixing the slow ones: with 70 calls at p99, about half of sessions would be hit. See [Q313](#perf-m07/h-q313-shoppers-meet-the-p99-on-every-visit).

</details>

> **Module 7 is complete.** The answers continue in [Module 8 answers](#perf-m08).

## Summary

- Use percentiles from all requests, over short enough windows, and never average them.
- Queues grow when work arrives faster than it can be done, even for a few seconds.
- Speed up what is on the critical path, and fix the slowest step first.
- A cache's miss ratio and recovery decide how much load the database sees.
- Watch request rate, errors, duration and waiting work, not only CPU.

## Next steps

- [Module 8 · Real-time, multi-tenant and security paths](#perf-m08)
- [Master index · Performance engineering](#perf-index)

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
- [Neil J. Gunther, A general theory of computational scalability based on rational functions](https://arxiv.org/abs/0808.1431)
