---
title: Chapter 7 · KQL for production forensics
track: Observability and SRE
date: 2026-12-02
summary: A hands-on KQL masterclass built around PulsePay's month-5 live outage, covering the workspace-based Application Insights tables and their classic names, filtering, percentiles, joins and their traps, parsing, mv-expand, make-series, anomaly detection, top-nested, materialize, correlation by OperationId, the slowest dependency per operation, a "what changed" query, and the exec and on-call dashboards built from them in Azure Workbooks and Azure Managed Grafana.
---

## In short

**KQL** (Kusto Query Language) is the language you use to ask questions of everything PulsePay's telemetry pipeline stores in Log Analytics. In a live outage it's the difference between fifteen people guessing and three people reading the answer off a screen.

This chapter teaches it the way you'll use it at 3 AM: as a **forensics funnel**. You start wide ("is it us, and how bad?"), narrow to a service, then to a dependency, then to a change, and you stop as soon as you know what to roll back. Every query here runs against the **workspace-based Application Insights tables** in `law-pulsepay-prod`:

| Workspace table (Log Analytics) | Classic name (Application Insights "Logs" blade) | One row is… |
|---|---|---|
| `AppRequests` | `requests` | an incoming call your service handled (a server span) |
| `AppDependencies` | `dependencies` | an outgoing call your service made (a client span: HTTP, SQL, Cosmos DB, Service Bus, Redis) |
| `AppTraces` | `traces` | a log line |
| `AppExceptions` | `exceptions` | a recorded exception |

The column names differ too (`TimeGenerated` vs `timestamp`, `OperationId` vs `operation_Id`, `AppRoleName` vs `cloud_RoleName`, `DurationMs` vs `duration`, `Properties` vs `customDimensions`). The full mapping is in [the four tables](#sre-kql/h-the-four-tables-and-how-one-checkout-fills-them) below.

What you'll be able to do by the end:

- Write the 33 queries in the [query library](#sre-kql/h-the-query-library), from a first-look failure count to anomaly detection and "what changed".
- Avoid the five traps that make KQL lie to you: sampling without `ItemCount`, the default `join` kind, partial time bins, averages instead of percentiles, and outer spans hiding inner ones.
- Correlate requests, dependencies, traces and exceptions for one checkout by **`OperationId`** (the W3C trace ID), and find the slowest *leaf* dependency per operation.
- Build PulsePay's two dashboards: an **exec board** in Azure Workbooks that answers "can merchants take money?", and an **on-call board** in Azure Managed Grafana (`amg-pulsepay`) that answers "what do I do next?"

> 🔗 **Deep dive:** the basics of correlation IDs and a first set of war-room queries are in the Services track: [Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room) and [Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words). This chapter assumes you've seen those and goes much deeper. How the telemetry gets *into* the workspace (and what it costs) is [Chapter 6](#sre-azure-monitor); how traces cross queues is [Chapter 3](#sre-async-tracing).

## The 3:00 AM outage

### Month 5, Saturday 02:58: the ticket sale

One of PulsePay's largest merchants sells festival tickets. Its biggest sale of the year opens at 03:00 UK time, timed for customers in Asia, where it's mid-morning. The merchant warned PulsePay a fortnight ahead. Ninad Sapre pre-scaled the `checkout-api` and `payments-svc` node pools, and Sayali Jog put the sale on the on-call calendar.

What nobody connected was a quiet change from the previous evening. At 23:30 on Friday, the fraud team's release train shipped **`fraud-svc` 2.14.0**. Among other things, it changed how merchant-specific fraud rules are loaded: instead of reading a cached rule set from Azure Managed Redis, it now queried the Cosmos DB container `merchant-rules` directly on a cache miss, so rule edits would take effect immediately. The query filtered on a property that wasn't the partition key, so it fanned out across partitions. At Friday-night traffic, the canary looked perfect: p99 of 190 ms, zero errors. A fraud-team engineer watched the canary for the full 30 minutes the runbook asked for and promoted it.

At 02:58 the sale traffic arrived: about **six times** the normal Saturday-night rate, almost all from one enterprise merchant whose rule set has over 400 rules.

Sayali is awake anyway. She has the merchant's countdown page open on one screen and the on-call board on the other, a mug of tea going cold beside the keyboard. At 02:59:30 the countdown hits zero, the merchant's queue page fills, and on her second screen the `fraud-svc` p99 line lifts off the floor like a plane leaving the runway. Nothing has paged yet. She says, to nobody, "That's not right."

### 03:02: the page

At 03:02 the fast-burn alert from [Chapter 5](#sre-burn-rate) fired: the checkout availability SLO (99.9% over 30 days) was burning at more than **14.4 times** the sustainable rate over both the 1-hour and 5-minute windows. **Anjali Wagh**, on call, got one page. In month 3 she had been getting 400 Slack alerts a night; now she gets one or two a week, so she answers this one in 40 seconds.

Five months earlier, PulsePay had spent 45 minutes in a blackout with 15 engineers on a call arguing about which service was broken. This time the setup is different, and the difference is mostly KQL. Anjali opens the on-call board in Grafana, sees checkout success at 81% and falling, and pages Sayali as secondary. Sayali opens the saved queries in `law-pulsepay-prod`. You join at 03:07, mostly to watch.

### 03:05 to 03:16: the funnel

What follows is the sequence the team ran, query by query. Every query is in the [query library](#sre-kql/h-the-query-library) with its explanation.

1. **03:05, how bad, and where?** A first-look failure count by service ([Query 1](#sre-kql/h-the-query-library)) and a `top-nested` breakdown ([Query 12](#sre-kql/h-the-query-library)) show `checkout-api` returning `504` and `502` on `POST /checkout/pay`. `payments-svc` is healthy. `fraud-svc` has no failed *requests* but its p99 has jumped from 190 ms to over 2,000 ms.
2. **03:08, which dependency?** The slowest-dependency-per-operation query ([Query 23](#sre-kql/h-the-query-library)) shows that in 93% of slow checkouts, the slowest call is `checkout-api` → `fraud-svc`, and it hits `checkout-api`'s 2-second timeout.
3. **03:10, the outer call hides the inner one.** The outer HTTP call to `fraud-svc` *contains* everything `fraud-svc` does. The leaf-dependency query ([Query 24](#sre-kql/h-the-query-library)) shows the actual time is spent in `fraud-svc` → Cosmos DB, with **`429`** (rate-limited) result codes and retries stacking up.
4. **03:12, what changed?** The "what changed" query ([Query 26](#sre-kql/h-the-query-library)) splits failures before and after 02:58 and finds the pattern: `AppVersion == "2.14.0"` on `fraud-svc`, `MerchantTier == "enterprise"`. The deployments query ([Query 28](#sre-kql/h-the-query-library)) shows `fraud-svc` 2.14.0 went out at 23:30.
5. **03:14, decision.** Sayali, acting as incident commander (the role is formalised in [Chapter 8](#sre-incident-command)), asks Ninad to roll `fraud-svc` back to 2.13.4 through the GitOps repository. Nobody debates it: the evidence is on one screen.
6. **03:22**, rollback complete. **03:27**, both burn-rate windows back under 1.

```mermaid
timeline
  title Month 5, the ticket-sale outage
  section Friday
    23.30 : fraud-svc 2.14.0 promoted after a clean 30-minute canary
  section Saturday
    02.58 : Ticket sale opens, traffic rises about six times
    03.02 : Fast-burn page to Anjali
    03.05 : Query 1 and top-nested point at checkout-api
    03.08 : Slowest dependency is the call to fraud-svc
    03.10 : Leaf dependencies show Cosmos DB 429s inside fraud-svc
    03.12 : diffpatterns isolates version 2.14.0 and enterprise merchants
    03.14 : Sayali decides to roll back
    03.22 : Rollback complete
    03.27 : Burn rate back under 1
```

*Eleven minutes from page to diagnosis, twenty-five to recovery. The blackout in week 1 took 45 minutes just to name the broken service.*

### Monday 10:00: "I couldn't tell if merchants could take money"

The outage cost an illustrative fifth of the month's checkout error budget, mostly because the traffic spike made every failing minute count six times over. The festival merchant noticed, but its sale recovered within half an hour, and its account manager had an answer before the merchant asked.

The Monday review is short and blameless. The fraud-team engineer did exactly what the canary runbook asked. The canary was the problem: its traffic level and merchant mix couldn't trigger cross-partition throttling. The fixes go into [Chapter 9](#sre-postmortems-chaos)'s backlog: load-aware canary analysis, a Cosmos DB partition-key review (the [Databases track covers hot partitions](#db-cosmos-partitioning/h-8-kql-name-the-hot-key)), and a cache-first rule loader with a short TTL.

Two complaints come out of the review, and they shape the second half of this chapter.

**Sharad Gharpure**, the CTO, watched the incident channel from 03:15. "I scrolled Slack for 25 minutes and I couldn't tell whether merchants could take money. I don't want CPU graphs. I want one page that says yes or no, and how much budget we have left this month."

**Chandrakant Mahale**, Head of Operations, has the opposite complaint. "Sayali found it in eleven minutes because Sayali knows KQL. At 3 AM I need Anjali to find it in eleven minutes too, and she shouldn't have to type."

**How much did Saturday cost? (illustrative worked example).** Say checkout normally runs about 5 requests a second at 3 AM on a Saturday, so the sale brought about 30 a second. From 02:58 to 03:27 is about 1,740 seconds, or roughly 52,000 checkouts. Failures ramped up to 19% and back down, averaging about 12% across the window: about 6,300 bad checkouts. The 30-day budget at 99.9% on 30 million checkouts is 30,000 bad ones, so Saturday spent 6,300 ÷ 30,000 ≈ **21%**: the "fifth of the month's budget" above. The same 25 minutes on a quiet Tuesday night would have cost a sixth as much. Traffic multiplies the price of every failing minute.

So the month-5 deliverables are:

1. A **query library** of saved, tested functions that anyone on call can run.
2. An **exec board** (Azure Workbooks) for Sharad and Vidya Panse: SLO status, error budget, money flowing, incidents.
3. An **on-call board** (Azure Managed Grafana) for Anjali: burn rates, the failure tree, slowest dependencies and recent changes on one screen.

> **Aha!** The thing that made month 5 fast wasn't cleverness. It was three boring decisions made in months 1–4: every service sends traces with W3C context (so `OperationId` joins everything), every service sets `AppRoleName` and `AppVersion` (so "which service, which version" is one `summarize`), and the release pipeline writes a deployment row (so "what changed" is a query, not a Slack search).

## How it works under the hood

### Kusto in one picture: an assembly line with a very good warehouse

Think of a KQL query as an **assembly line**. Data flows from left to right through stations separated by the pipe character `|`. Each station takes a table in and hands a table out. `where` throws rows off the line. `project` removes columns. `extend` bolts on a new column. `summarize` collapses many rows into a few. `join` brings in parts from a second line. Nothing goes backwards, and the order of stations matters.

Behind the line is a very good **warehouse**. Log Analytics runs on the same engine as Azure Data Explorer: data lands in compressed, column-oriented chunks called **extents**, each of which knows its time range and indexes the terms in its string columns. Three rules follow:

1. **Filter on time first.** The engine skips every extent whose time range doesn't overlap your `where TimeGenerated > ago(1h)`. A query without a time filter reads the whole retention period.
2. **Prefer `has` to `contains`.** `has` looks up whole terms in the index. `contains` has to scan every string. On a busy table that's the difference between seconds and a timeout.
3. **Shrink early.** Every column and row you drop near the top of the query is one the later stations never have to move.

```mermaid
flowchart LR
  subgraph store["Log Analytics workspace law-pulsepay-prod"]
    E1["Extents for 02.00 to 03.00"]
    E2["Extents for 03.00 to 04.00"]
    E3["Older extents"]
  end
  E2 --> W["where TimeGenerated in range<br/>extent pruning"]
  E1 -. "skipped" .-> W
  E3 -. "skipped" .-> W
  W --> F["where AppRoleName has term<br/>term index lookup"]
  F --> P["project<br/>drop unused columns"]
  P --> S["summarize<br/>per-node partial aggregates"]
  S --> M["merge partial results"]
  M --> R["render or return<br/>a small table"]
```

*The engine prunes by time, then by indexed terms, and aggregates in parallel before merging. Your query's job is to let it do all three.*

**In plain English:** KQL is a pipeline of small steps. Each step takes a table and hands a smaller or richer table to the next. The engine underneath is fast because it can skip most of the data, but only if you tell it which data to skip.

Where the analogy breaks: on a real assembly line, the order of stations is fixed by the factory. In KQL you choose it, and the engine only partly reorders it for you. The optimiser often moves a simple filter forward for you, but not through every operator: a `join`, a `union` or a function call can stop it. Write the cheap filters first so you never have to wonder.

**Worked example: why the time filter matters (illustrative).** `law-pulsepay-prod` keeps 30 days of interactive data in `AppTraces`. A query with `where TimeGenerated > ago(1h)` touches roughly 1 hour in 720 of the stored extents' time range; the engine skips the other 99.9% without opening them. Drop the time filter and the same query reads all 720 hours. Query 33 at the end of the library shows the effect: the version without a time filter timed out; the one with it took under two seconds.

> **Boundary check:** pruning relies on the table's time column, `TimeGenerated`. A filter on another datetime, such as a `Properties.PaymentDate` you added yourself, doesn't prune anything; it's evaluated row by row after the scan.

**Edge cases and exceptions:**

- **`has` matches whole terms only.** `Message has "time"` doesn't match "timeout", because "time" isn't a separate term in that word. Use `has "timeout"`, or `hasprefix "time"`, deliberately.
- **Very short terms aren't indexed.** Per the string-operators docs, the term index covers terms of three characters or more; a search for a two-character term falls back to a scan.
- **`contains` is sometimes right.** When you're looking for a fragment inside a word, such as part of an order ID, `has` can't help. Filter hard on time and service first, so the scan is small.

> **Mini-challenge:** which of these returns the 504 log lines, and which is faster? (a) `AppTraces | where Message contains "504" | where TimeGenerated > ago(1h)` (b) `AppTraces | where TimeGenerated > ago(1h) | where Message has "504"`
>
> <details><summary>Answer</summary>
>
> Both can return them, but (b) is the one to write. It filters on time first and uses the term index for "504". (a) may scan far more data, and `contains "504"` also matches "15040" or "m_45042", so it can return lines that have nothing to do with a 504.
>
> </details>

### The four tables and how one checkout fills them

When a customer presses "Pay" on a merchant's checkout page, one **trace** is born. Its 32-character trace ID becomes the **`OperationId`** on every row any service writes while handling that payment. Each span gets its own **`Id`**, and each child span records its parent's `Id` as its **`ParentId`**. That's the whole correlation model. It comes from OpenTelemetry and W3C Trace Context, covered in [Chapter 2](#sre-otel).

```mermaid
sequenceDiagram
  participant C as Shopper browser
  participant CO as checkout-api
  participant FR as fraud-svc
  participant DB as Cosmos DB merchant-rules
  participant PY as payments-svc
  C->>CO: POST /checkout/pay with traceparent
  Note over CO: AppRequests row, Id A, OperationId T
  CO->>FR: POST /score
  Note over CO: AppDependencies row, Id B, ParentId A
  Note over FR: AppRequests row, Id C, ParentId B
  FR->>DB: query rules for merchant
  Note over FR: AppDependencies row, Id D, ParentId C, ResultCode 429
  FR-->>CO: score after retries
  Note over FR: AppTraces row, ParentId C, rule evaluation log
  CO->>PY: authorise card
  Note over CO: AppDependencies row, Id E, ParentId A
  PY-->>CO: approved
  CO-->>C: 200 or 504
  Note over CO: AppExceptions row if the timeout throws
```

*One checkout writes rows into all four tables. They share `OperationId` T, and `Id` and `ParentId` link them into a tree.*

The same structure as an entity diagram:

```mermaid
erDiagram
  AppRequests ||--o{ AppDependencies : "OperationId, Id to ParentId"
  AppRequests ||--o{ AppTraces : "OperationId, ParentId"
  AppRequests ||--o{ AppExceptions : "OperationId, ParentId"
  AppDependencies ||--o| AppRequests : "Id to ParentId of the callee request"
  AppRequests {
    datetime TimeGenerated
    string OperationId
    string Id
    string ParentId
    string AppRoleName
    string Name
    bool Success
    string ResultCode
    real DurationMs
    int ItemCount
    dynamic Properties
  }
  AppDependencies {
    datetime TimeGenerated
    string OperationId
    string Id
    string ParentId
    string Target
    string DependencyType
    real DurationMs
    string ResultCode
  }
  AppTraces {
    datetime TimeGenerated
    string OperationId
    string Message
    int SeverityLevel
  }
  AppExceptions {
    datetime TimeGenerated
    string OperationId
    string ExceptionType
    string OuterMessage
    string ProblemId
    dynamic Details
  }
```

*The `AppDependencies` to `AppRequests` link is how a trace crosses a service boundary: the caller's dependency `Id` is the callee's request `ParentId`.*

**The classic-to-workspace mapping.** Classic (non-workspace) Application Insights resources were retired on 29 February 2024, so `appi-pulsepay` is workspace-based and its data physically lives in `law-pulsepay-prod`. You can still open the Application Insights resource's **Logs** blade and query with the classic names; the service translates them. Queries in the workspace, in alert rules scoped to the workspace, and in Grafana's Azure Monitor data source use the workspace names. Pick one dialect per query library and stick to it. PulsePay uses workspace names everywhere.

| Classic column | Workspace column | Notes |
|---|---|---|
| `timestamp` | `TimeGenerated` | The time column every filter should hit first |
| `operation_Id` | `OperationId` | The W3C trace ID |
| `id` | `Id` | The span ID |
| `operation_ParentId` | `ParentId` | The parent span ID |
| `cloud_RoleName` | `AppRoleName` | Set from the OpenTelemetry `service.name` |
| `cloud_RoleInstance` | `AppRoleInstance` | The pod or instance |
| `application_Version` | `AppVersion` | Set from `service.version`; vital for "what changed" |
| `name` | `Name` | Operation or dependency name |
| `duration` | `DurationMs` | Milliseconds |
| `resultCode` | `ResultCode` | A string, even for HTTP codes |
| `success` | `Success` | Boolean in the workspace table |
| `itemCount` | `ItemCount` | How many real events this sampled row stands for |
| `customDimensions` | `Properties` | Dynamic (JSON) bag of custom attributes |
| `customMeasurements` | `Measurements` | Dynamic bag of numbers |
| `type` (dependencies) | `DependencyType` | HTTP, SQL, Azure Service Bus and so on |
| `target` (dependencies) | `Target` | Host or resource called |
| `message` (traces) | `Message` | The log text |
| `severityLevel` | `SeverityLevel` | 0 verbose to 4 critical |
| `problemId`, `outerMessage` (exceptions) | `ProblemId`, `OuterMessage` | Plus `ExceptionType`, `InnermostMessage`, `Details` |

The mapping above is the common subset; check the current docs for the full column list before you port a large query library.

> **Watch out!** `ResultCode` is a **string** in both dialects. `where ResultCode == 429` compares a string with a number and won't do what you want. Write `where ResultCode == "429"`, or convert once with `toint(ResultCode)` in an `extend`.

**In plain English:** every row PulsePay stores belongs to one checkout, and every checkout has one ID shared by all its rows. Two more IDs per row say who called whom. With those three, you can rebuild any payment's journey from four separate tables.

**The everyday analogy:** a parcel's tracking number. Every depot that handles the parcel scans it, and the scans live in different depots' systems. The tracking number (`OperationId`) lets you pull them all together; "received from depot X" (`ParentId`) tells you the order. Where the analogy breaks: a parcel goes through depots one after another. A checkout calls `fraud-svc` and `payments-svc` from the same parent, so the journey is a tree, not a line.

**Worked example: the rows one slow checkout wrote** (IDs shortened, illustrative):

| Table | `Id` | `ParentId` | Who | What |
|---|---|---|---|---|
| `AppRequests` | A | (from the browser) | `checkout-api` | `POST /checkout/pay`, 504, 2,004 ms |
| `AppDependencies` | B | A | `checkout-api` | call to `fraud-svc`, 2,000 ms |
| `AppRequests` | C | B | `fraud-svc` | `POST /score`, 2,350 ms |
| `AppDependencies` | D | C | `fraud-svc` | Cosmos DB query, 429 |
| `AppExceptions` | (none) | A | `checkout-api` | `TaskCanceledException` |

Notice row C is slower than row B. `checkout-api` gave up at 2 seconds, but `fraud-svc` carried on: the zombie work the [Design Patterns track warns about](#dp-resilience/h-pattern-timeout).

> **Boundary check:** the tree is only as good as context propagation. A hop that doesn't forward `traceparent` starts a new `OperationId`, and the tree splits in two with no error anywhere. Query 17 is how you find those splits.

**Edge cases and exceptions:**

- **Clock skew.** Each service stamps `TimeGenerated` with its own clock. A child can appear to start a few milliseconds before its parent. Order a trace by the tree (`ParentId`), not only by time, when the gaps are tiny.
- **Late rows.** Ingestion latency differs per service, so the last few minutes of a trace can be missing when you first query it. Re-run before concluding a span "never happened".
- **Joining the wrong IDs.** The caller's dependency `Id` matches the callee's request `ParentId`, not its `Id`. Use `on $left.Id == $right.ParentId` when the key names differ.

### Sampling, `ItemCount` and why `count()` lies

PulsePay samples traces (that's [Chapter 2](#sre-otel)'s cost decision). When the SDK or Collector keeps one request in ten, the kept row carries **`ItemCount = 10`**: "I stand for ten real requests". If you write `count()`, you count rows, not requests, and your numbers are wrong by the sampling ratio. Worse, if different services sample at different rates, ratios between them are wrong too.

The rule: **for volumes, use `sum(ItemCount)`; for failure counts, use `sumif(ItemCount, Success == false)`.** Percentiles aren't weighted by default; `percentilew(DurationMs, ItemCount, 99)` is. With fixed-rate head sampling the two are close; with tail sampling, which keeps slow and failed traces preferentially, the unweighted one looks *worse* than reality.

> **Interview tip:** if a candidate writes `count()` against `AppRequests` in a sampled system, ask what the number means. "Rows stored" is the honest answer. Strong candidates reach for `sum(ItemCount)` before you ask.

**In plain English:** PulsePay doesn't keep every request. Each kept row carries a number saying how many real requests it stands for. Count rows and you count what was kept; add up `ItemCount` and you count what happened.

**The everyday analogy:** an opinion poll. Pollsters don't ask every voter; each respondent stands for thousands, and the results are weighted. Reading the raw tally of respondents as the election result would be absurd. Where the analogy breaks: pollsters weight evenly by design. Tail sampling deliberately over-keeps failures, so unweighted numbers aren't just noisy, they're biased towards bad news.

**Worked example: how badly `count()` lies under tail sampling (illustrative).** In one hour, `checkout-api` handled 100,000 payments, and 1,900 failed. The Collector keeps every failure (`ItemCount` 1) and 10% of the 98,100 successes (9,810 rows, `ItemCount` 10).

| Method | Failed | Total | Failure rate |
|---|---|---|---|
| `count()` | 1,900 | 1,900 + 9,810 = 11,710 | **16.2%** |
| `sum(ItemCount)` | 1,900 | 1,900 + 98,100 = 100,000 | **1.9%** |

Same data, an eightfold difference. One number is a bad night; the other is a SEV1.

> **Boundary check:** `ItemCount` corrects counts for what sampling *dropped on purpose*. It can't bring back events a head sampler never kept. A rare error that occurs once an hour may simply not be in the data; that's why PulsePay's Collector keeps every error trace.

**Edge cases and exceptions:**

- **`ItemCount` varies row by row** under adaptive or rate-limited sampling. Always sum it; never multiply `count()` by a fixed ratio you assumed.
- **Custom tables don't have it.** `Deployments_CL` and friends have no `ItemCount`. Use `count()` there, and never mix the two in one ratio.
- **`dcount()` isn't weighted.** "Distinct merchants affected" counts the merchants that appear in kept rows, which under-counts quiet merchants. Treat it as a lower bound.

> **Mini-challenge:** an engineer reports "fraud-svc failure rate went from 2% to 18% after the sampling change" with no other change. What do you check first?
>
> <details><summary>Answer</summary>
>
> Whether the query uses `count()`. A switch from head sampling to tail sampling that keeps every error multiplies the failure share of *stored rows* without changing reality. Re-run with `sum(ItemCount)` and the 18% will probably fall back to about 2%.
>
> </details>

### Averages hide, percentiles show

Recall [Chapter 4](#sre-slos)'s lesson: "average latency 120 ms" hid a p99 of 4 seconds. `avg(DurationMs)` is pulled around by the bulk of fast requests and tells you nothing about the slow tail your customers feel. Use `percentile(DurationMs, 99)` for one percentile, or `percentiles(DurationMs, 50, 95, 99)` for several in one pass (the output columns are named `percentile_DurationMs_50` and so on). Percentiles in Kusto are estimates (the docs describe the accuracy), which is fine for operations and not fine for billing.

**In plain English:** an average blends the fast and the slow into one number that describes nobody. A percentile says "99% of requests were faster than this", which is what the slowest customers actually felt.

**The everyday analogy:** the average depth of a river is 1 metre, so you walk across it, and drown in the 3-metre channel in the middle. Where the analogy breaks: a river's depth doesn't change minute to minute. Latency does, so percentiles must be computed per time bin, not once for the day.

**Worked example (illustrative).** 1,000 checkouts: 985 take 100 ms, 15 take 4,000 ms. The average is (985 × 100 + 15 × 4,000) ÷ 1,000 = **158.5 ms**, comfortably "fast". The p99 is **4,000 ms**: the 15 slow requests are more than 1% of the total. One in 67 customers waited four seconds, and the average hid every one of them.

> **Boundary check:** percentiles describe a distribution; they don't add up. You can't average hourly p99s into a daily p99, or combine per-service p99s into an end-to-end p99. Recompute from the raw rows, or from histograms built for that purpose ([Chapter 4](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries)).

**Edge cases and exceptions:**

- **Tiny bins.** The p99 of 20 requests is just the slowest one. On a quiet night, widen the bin or show the count beside the percentile.
- **Mixed operations.** A p99 across `POST /checkout/pay` and a health probe is dominated by the probe's volume. Filter to one operation first.

> **Mini-challenge:** Sharad asks for "this month's p99" and an analyst averages the 30 daily p99 values. What's wrong, and what's the fix?
>
> <details><summary>Answer</summary>
>
> An average of percentiles isn't a percentile; it under-weights the busy days where the tail was worst. Compute `percentilew(DurationMs, ItemCount, 99)` over the whole month in one pass, or better, report the SLI ("percentage of checkouts under 800 ms"), which does add up across days.
>
> </details>

### Joins: the kinds and the traps

A `join` matches rows from the left table with rows from the right on one or more key columns. KQL has nine kinds. Here's what each does, in terms of a checkout request (left) and its dependencies (right):

| Kind | Keeps | Typical forensic use |
|---|---|---|
| `innerunique` (**the default**) | Deduplicates the **left** side by key first, then inner join | Rarely what you want in telemetry; see the trap below |
| `inner` | Every matching pair | Requests with their dependencies |
| `leftouter` | All left rows, matched right columns or nulls | Requests, with dependency details where present |
| `rightouter` | All right rows | Rarely used; swap the sides instead |
| `fullouter` | Everything from both | Reconciling two sources |
| `leftsemi` | Left rows that have a match (left columns only) | "Requests that called Cosmos DB" |
| `rightsemi` | Right rows that have a match | "Dependencies belonging to slow requests" |
| `leftanti` | Left rows with **no** match | "Requests with no dependency telemetry" (broken propagation) |
| `rightanti` | Right rows with no match | "Exceptions with no parent request" (orphans) |

```mermaid
flowchart TD
  Q{"What do you need<br/>from the right side?"}
  Q -->|"Only to know a match exists"| S["leftsemi"]
  Q -->|"To know a match is missing"| A["leftanti"]
  Q -->|"Its columns, drop unmatched"| I["kind=inner<br/>always say it"]
  Q -->|"Its columns, keep unmatched"| L["leftouter"]
  Q -->|"Small static lookup table"| K["lookup operator"]
  I --> T1["Smaller table on the left"]
  L --> T1
  T1 --> T2["Same time filter on both sides"]
  T2 --> T3["Project keys and needed columns first"]
```

*Always state the join kind. Then make the left side small, filter both sides on time, and project before joining.*

The five traps, all of which PulsePay hit in month 5's practice sessions:

1. **The default kind deduplicates.** `innerunique` keeps one arbitrary left row per key. If you write `AppDependencies | join (AppRequests) on OperationId`, the left side is dependencies, there are many per operation, and the join silently throws all but one away. Your dependency counts drop by an order of magnitude and nothing errors. Always write `kind=inner` (or whichever kind you mean).
2. **One side has no time filter.** The `where TimeGenerated > ago(1h)` you wrote on the left doesn't apply to the subquery on the right. Without its own filter, the right side reads the whole retention period.
3. **The big table is on the left.** The engine is fastest with the smaller table on the left. Put the 300 slow requests on the left, not the 3 million dependencies.
4. **Duplicate column names.** Columns that exist on both sides come back from the right with a `1` suffix (`DurationMs1`, `AppRoleName1`). Rename with `project` inside each side so the result reads clearly.
5. **Mismatched key types or casing** match nothing. Normalise in an `extend` first.

For joins between two big tables on a high-cardinality key such as `OperationId`, the `hint.strategy=shuffle` hint can spread the work across nodes. Try it when a correct join is slow; don't sprinkle it everywhere.

> **Watch out!** `lookup` is not a cheaper `join` for everything. It's designed for a big fact table on the left and a **small** dimension table on the right (service owners, merchant tiers), and its default kind is `leftouter`. Use it for that and nothing else.

**In plain English:** a join pairs rows from two tables that share a key. The kind of join decides what happens to rows without a partner, and to keys with many partners. Get the kind wrong and KQL gives you a confident, wrong number.

**The everyday analogy:** seating wedding guests from an RSVP list onto a seating plan. An inner join seats only guests who appear on both lists. A left anti join lists the guests who replied but have no seat. `innerunique` is a nervous usher who, finding three guests with the same surname, seats one and sends the other two home without telling anyone. Where the analogy breaks: the usher would at least look embarrassed. KQL drops the rows silently.

> **Boundary check:** a join can only match what both sides contain. If the right side's time filter is narrower than the left's, operations that straddle the window edge lose their partners, and a `leftanti` query reports "broken propagation" that's really just a time boundary. Give the right side a slightly wider window, such as five minutes either side.

**Edge cases and exceptions:**

- **Different key names.** Use `join kind=inner (...) on $left.Id == $right.ParentId`. Writing `on Id` would compare the wrong columns.
- **Many-to-many explosions.** Joining 3,000 slow requests to every dependency *and* every log line in the same operation multiplies rows. Summarise one side before joining.
- **Null keys.** Rows with an empty `OperationId` (uninstrumented callers) all share the same "key" and can match each other wildly. Filter `isnotempty(OperationId)` first.

> **Mini-challenge:** you swap Query 15's sides, putting the slow `AppRequests` on the left and `AppDependencies` on the right, and still don't state the kind. Is the count right now?
>
> <details><summary>Answer</summary>
>
> Yes, by luck. `innerunique` deduplicates the left side, and there's one request row per `OperationId` for `checkout-api`'s payment endpoint, so nothing is lost. But the query is now correct only because of the data's shape. Next month someone adds a second request row per operation (a retry) and it quietly breaks. State `kind=inner` anyway.
>
> </details>

### Time series: `make-series` and anomaly detection

`summarize ... by bin(TimeGenerated, 5m)` produces **one row per bin**, and a bin with no data simply doesn't appear. That's fine for a chart but useless for maths: a missing bin isn't zero, it's absent. **`make-series`** produces **one row per series** with an array of values, one per bin, with a default (0 unless you say otherwise) for empty bins. The syntax is:

```kusto
make-series [kind=nonempty] Aggregation [default = DefaultValue]
    on AxisColumn from Start to End step Step
    [by GroupingColumns]
```

Once you have arrays, the `series_*` functions can work on them. The one that matters most for forensics is **`series_decompose_anomalies()`**. It splits each series into three parts:

- **seasonality** (the repeating daily or weekly shape: PulsePay's lunchtime and evening peaks);
- **trend** (the slow drift up or down);
- **residual** (what's left).

Then it flags residual points that are outliers using a Tukey-fence test. The signature, from the Kusto docs, is:

```kusto
series_decompose_anomalies(Series,
    [Threshold = 1.5,
     Seasonality = -1,         // -1 auto-detects, 0 means none, or a number of bins
     Trend = 'avg',            // 'avg', 'linefit' or 'none'
     Test_points = 0,
     AD_method = 'ctukey',     // 'ctukey' or 'tukey'
     Seasonality_threshold = 0.6])
```

It returns three arrays: **`ad_flag`** (+1 for an upward anomaly, −1 for downward, 0 for normal), **`ad_score`** (how far out the point is) and **`baseline`** (what the model expected). A higher `Threshold` means fewer, stronger anomalies.

```mermaid
flowchart LR
  Raw["Raw series<br/>failures per hour, 14 days"] --> D["Decompose"]
  D --> Sea["Seasonal part<br/>daily and weekly shape"]
  D --> Tr["Trend part<br/>avg or linefit"]
  D --> Res["Residual<br/>raw minus seasonal minus trend"]
  Sea --> B["baseline<br/>what was expected"]
  Tr --> B
  Res --> Tk["Tukey fence on residuals<br/>Threshold 1.5 or higher"]
  Tk --> Fl["ad_flag plus 1, minus 1, or 0"]
  Tk --> Sc["ad_score"]
```

*Seasonality plus trend becomes the baseline. The residual is tested for outliers. A spike that matches last Saturday's 3 AM shape isn't flagged; a spike that doesn't, is.*

Two cautions. First, the engine can only learn a weekly pattern if the series covers a few weeks; with hourly bins, 14 days gives you two weekly cycles, which is the practical minimum. Second, the **last bin is usually partial**. If `to now()` includes the current, half-finished hour, it looks like a sudden drop. End the series at `bin(now(), 1h)` (the `to` bound is exclusive), so only complete bins are scored.

> **Aha!** Anomaly detection doesn't replace SLO alerts. Burn-rate alerts ([Chapter 5](#sre-burn-rate)) say customers are hurting *now*; anomaly detection says something is *unusual* and may hurt later, like month 3's slow 2% leak that ran for three days.

**In plain English:** `summarize by bin()` gives you rows for the moments something happened. `make-series` gives you a complete timeline with every slot filled, which is what maths on time needs. Anomaly detection then asks "is this slot unusual compared with the usual shape?"

**The everyday analogy:** a departures board that simply leaves out cancelled trains looks tidy but lies; one that shows "Cancelled" in the slot tells the truth. `make-series` shows the slot. Where the analogy breaks: a cancelled train is a fact. An empty bin might be "no failures" or "no data arrived", and `default = 0` can't tell the difference. For counts that's usually fine; for latency it isn't.

**Worked example: the partial bin (illustrative).** At 03:20, an hourly series that ends at `now()` includes the 03:00 bin with only 20 minutes of data. If the hour normally has 600 failures, the partial bin shows about 200: a two-thirds "drop" that the anomaly test flags as a downward anomaly. End the series at `bin(now(), 1h)` and the 03:00 bin is excluded until it's complete.

> **Boundary check:** anomaly detection says "unusual", not "bad". A planned ticket sale is an anomaly. A real incident that happens every Saturday at 3 AM becomes part of the baseline and stops being flagged. Keep SLO burn-rate alerts as the pager; use anomalies for tickets and investigation.

**Edge cases and exceptions:**

- **Time zones.** `TimeGenerated` is UTC. PulsePay's daily peak shifts by an hour in UTC when the UK clocks change, which can look anomalous for a few days after each change.
- **Mostly-zero series.** A service that fails three times a week has a residual of zeros with occasional ones; every failure looks like an anomaly. Aggregate to a coarser grain or skip such series.
- **One-off events in the training window.** The month-5 sale sits in the next fortnight's baseline and can mask a smaller spike at the same hour. Exclude known events, or raise the threshold for those days.

> **Mini-challenge:** you run Query 19 with `to now()` instead of `to bin(now(), grain)` at 14:05. What will the chart's last point show, and why?
>
> <details><summary>Answer</summary>
>
> A sudden dip. The 14:00 bin holds only five minutes of failures, so it looks about twelve times smaller than a normal hour. Nothing is wrong except the query.
>
> </details>

### `let`, `materialize()` and query shape

`let` names a value, a table expression or a function for the rest of the query. It's how you make queries readable and parameterised:

```kusto
let window = 30m;
let slowMs = 800;
let checkout = AppRequests | where TimeGenerated > ago(window) | where AppRoleName == "checkout-api";
```

A `let` naming a **tabular expression isn't cached**: refer to `checkout` three times and the engine may evaluate it three times. **`materialize()`** evaluates it once and reuses the result within the query. Use it when a filtered base set is referenced more than once, and keep it small, because it's held in memory (the docs give the limit).

**In plain English:** `let` gives a name to something you'll use again. `materialize()` makes sure a named table is computed once, not every time you mention it.

**The everyday analogy:** a chef's mise en place: chop the onions once, into a bowl, then use the bowl in three dishes. Without the bowl, you chop onions three times. Where the analogy breaks: the bowl has a size limit. `materialize()` holds its result in memory, so it only works for small, filtered sets.

> **Boundary check:** `materialize()` saves work only within one query. It doesn't cache between queries or between dashboard panels; for that, use a saved function plus pre-aggregated data.

**Edge cases and exceptions:**

- **Scalars need `toscalar()`.** `let threshold = AppRequests | summarize percentile(DurationMs, 99);` is a table, not a number. Wrap it: `let threshold = toscalar(...)`.
- **A `let` that's used once** gains nothing from `materialize()` and costs memory. Use it only for sets referenced two or more times.

### The forensics funnel

Everything above comes together as a sequence of questions. Each step's query takes a few seconds and narrows the next one.

```mermaid
flowchart TD
  P["Page fires"] --> Q1["1 · How bad and where?<br/>failures and p99 by service"]
  Q1 --> Q2["2 · Which operation?<br/>top-nested by role, name, code"]
  Q2 --> Q3["3 · Which dependency?<br/>slowest per operation"]
  Q3 --> Q4["4 · Which leaf?<br/>remove spans that have children"]
  Q4 --> Q5["5 · What changed?<br/>versions, deploys, config, traffic"]
  Q5 --> Q6["6 · Confirm with one trace<br/>union by OperationId"]
  Q6 --> D{"Clear mitigation?"}
  D -->|"yes"| M["Roll back, fail over<br/>or shed load"]
  D -->|"no"| Q1
```

*Six questions, each answered by one saved query. You stop as soon as you can mitigate; root cause can wait for the postmortem.*

The funnel finds the **mitigation**, not the root cause. At 03:12 Sayali didn't need to know *why* Cosmos DB was throttling, only that rolling back `fraud-svc` would stop it.

**In plain English:** the funnel is a fixed order of questions that narrows from "something is wrong" to "roll back this". Each question has a saved query, so nobody has to invent the next step under pressure.

**The everyday analogy:** a GP working through a differential diagnosis: is it serious, which system, which organ, what changed recently, then one test to confirm. Good doctors don't order every test at once. Where the analogy breaks: a GP can wait for results. At 3 AM you stop at the first safe treatment (a rollback or failover) and leave the full diagnosis for daylight.

> **Boundary check:** the funnel sees only what PulsePay's telemetry sees. In month 6 the cause sat inside acquirer 1, so the "which leaf" step pointed at the acquirer call and stopped there. That was enough to fail over, but no query could say *why* the acquirer was slow.

**Edge cases and exceptions:**

- **Nothing changed.** If deployments and the Activity log are empty, the change is traffic (Saturday's sale), a dependency (month 6's acquirer) or time (a certificate or a quota). Check traffic volume by merchant before anything else.
- **Two causes at once.** The failure tree shows two big branches. Split the incident's attention: one theory per person, each time-boxed, as [Chapter 8](#sre-incident-command/h-the-four-roles) describes.
- **The telemetry is the casualty.** If `AppRequests` stops arriving, the funnel shows "no failures". Check ingestion freshness (`max(TimeGenerated)`) before trusting a quiet screen.

> **Mini-challenge:** on payday in month 6, scheme B was failing on acquirer 1. Which funnel step gives Mandar the answer, and which query?
>
> <details><summary>Answer</summary>
>
> Step 4, "which leaf?". The leaf dependency is `payments-svc`'s call to acquirer 1, and Query 31, broken down by scheme and acquirer, shows scheme B failing there and healthy on acquirer 2. Step 5 ("what changed?") finds nothing on PulsePay's side, which is itself evidence that the cause is external.
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Live forensics.** "Which service, operation, dependency and version" is exactly what KQL over the four App tables answers fastest.
- **High-cardinality questions.** `MerchantId` as a Prometheus label exploded PulsePay's series count in week 1. As a property in `Properties`, read with KQL when needed, it's harmless.
- **Joining signals.** Requests with dependencies, exceptions with log lines, application telemetry with the Azure Activity log. Metrics stores can't join on a trace ID.
- **Anomaly hunting and slow leaks.** `make-series` plus `series_decompose_anomalies()` finds drifts that never cross an alert threshold.
- **Dashboards that need business dimensions:** success by card scheme, by merchant tier, by acquirer.

### When NOT to use it

- **Not for high-frequency alerting on simple numbers.** A log search alert that runs a KQL query every minute across `AppRequests` costs more and fires later than a metric alert or a Prometheus rule. For "p99 over 800 ms for 5 minutes", use metrics ([Chapter 5](#sre-burn-rate) shows both). Use KQL alerts where you need a join, a parse or a business dimension.
- **Not as an excuse for 100% sampling.** "We need every row or the queries are wrong" is false once you use `sum(ItemCount)`. Keeping everything to make KQL feel complete is how the week-3 trace bill happened ([Chapter 2](#sre-otel)).
- **Not as a substitute for structured telemetry.** Forensics built on `parse` over free text break silently when a log format changes. Put fields in `Properties`; keep `parse` for services you haven't fixed yet.
- **Not for vanity dashboards.** A wall of 40 KQL tiles that nobody reads costs query time every refresh. If a tile can't change a decision, delete it. The exec board in this chapter has six tiles.
- **Not to prove 99.999%.** You can't measure five nines from sampled telemetry over a 30-day window with any honesty, and PulsePay doesn't need it (Sharad's sales team learned that in [Chapter 4](#sre-slos)). KQL will happily print `99.9993`; that doesn't make it true.
- **Not on Basic or Auxiliary tables for live work.** The cheaper table plans charge per query and support a narrower query surface (check the current docs for which operators work). Moving a table to **Auxiliary / Lake stops its alerts**, which is how PulsePay lost an alert in month 4 ([Chapter 6](#sre-azure-monitor)). The four App tables stay on the **Analytics** plan.

### Hard boundaries and costs

| Boundary | What it means for you |
|---|---|
| Query result size | The portal and API cap the rows and bytes a query returns (check the current docs for the limits). A forensic query should return tens of rows, not hundreds of thousands. |
| Query timeout | Long queries are cancelled. Time-filter first, aggregate before joining, and split very long ranges. |
| Ingestion latency | Telemetry usually lands within a few minutes, not seconds. The last few minutes of any chart are incomplete; on the on-call board, shade or drop them. |
| `materialize()` size | Materialised results are held in memory for the query. Keep them filtered and projected. |
| `make-series` array size | At most 2^20 values per series. Fourteen days of 1-minute bins is about 20,000, so you're far from it; 90 days of 1-second bins is not. |
| `percentile()` accuracy | Estimates, accurate enough for operations. Not for contractual SLA reports, which should come from pre-aggregated, audited data. |
| Sampled data | Counts need `ItemCount`; rare events can be missed entirely by head sampling. Tail sampling keeps errors and slow traces ([Chapter 2](#sre-otel)). |
| Cross-resource queries | `workspace("...")` and `app("...")` work but are slower and permission-bound. Prefer one workspace per environment ([Ops baseline](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team)). |
| Query cost | Basic and Auxiliary queries are billed on data scanned; Analytics queries still use shared capacity on every dashboard refresh. Aparna Deo reviews refresh intervals. |

> **War story:** *The query that billed itself.* A team rightly moved verbose traces to the Basic plan, then pinned a dashboard tile that ran a 30-day `contains` search over that table every five minutes. Query charges overtook the ingestion savings within a month. **Lesson:** cheap-to-store tables are expensive to query repeatedly; dashboards belong on Analytics or pre-aggregated data.

## Templates, formulas and queries

### The query library

These are PulsePay's saved queries, in the order of the forensics funnel. Each runs against `law-pulsepay-prod` with workspace table names; where the classic dialect differs meaningfully, it's noted. The durations, counts and names in the result descriptions come from the month-5 replay and are illustrative.

Conventions used throughout:

- `checkout-api`'s payment endpoint is the operation `POST /checkout/pay`.
- Custom properties set by PulsePay's services live in `Properties`: `MerchantId`, `MerchantTier`, `CardScheme`, `Acquirer`, and on `fraud-svc` a JSON array `RulesFired`.
- Counts use `sum(ItemCount)` because PulsePay samples.

#### Section A · First look

#### Query 1 · First look: failures by five-minute bin

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName in ("checkout-api", "payments-svc", "fraud-svc")
| summarize Requests = sum(ItemCount),
            Failed   = sumif(ItemCount, Success == false)
          by AppRoleName, bin(TimeGenerated, 5m)
| extend FailurePct = round(100.0 * Failed / Requests, 2)
| order by AppRoleName asc, TimeGenerated asc
```

**What it does.** It counts real requests (not stored rows) and failures for the three services on the payment path, in five-minute buckets. `bin(TimeGenerated, 5m)` rounds each timestamp down to its five-minute boundary, so `summarize ... by bin(...)` groups by bucket. `100.0` (not `100`) forces floating-point division; integer division would give 0 for anything under 100%.

**What it showed at 03:05.** `checkout-api` at 19% failures and climbing; `payments-svc` and `fraud-svc` at 0%. That's the first clue that `fraud-svc` is slow rather than failing: its requests succeed, eventually, but the caller has given up.

**Classic dialect:** `requests | where timestamp > ago(1h) | where cloud_RoleName in (...) | summarize sum(itemCount) ...`.

#### Query 2 · project and take: the last 20 failures

```kusto
AppRequests
| where TimeGenerated > ago(15m)
| where AppRoleName == "checkout-api" and Success == false
| project TimeGenerated, Name, ResultCode, DurationMs,
          OperationId, AppRoleInstance, AppVersion
| order by TimeGenerated desc
| take 20
```

**What it does.** `project` keeps only the columns you name, in that order; everything else is dropped. `take 20` returns any 20 rows, cheaply; after `order by`, it returns the newest 20. Use this to *look* at real failures before aggregating them, because aggregates hide surprises.

**What it showed.** All 20 had `DurationMs` between 2,000 and 2,010: the signature of a timeout set at 2 seconds. Twelve were `504`, eight `502`. The instance and version columns were spread evenly, so it wasn't one bad pod.

#### Query 3 · percentiles per five minutes

```kusto
AppRequests
| where TimeGenerated > ago(2h)
| where AppRoleName == "fraud-svc" and Name == "POST /score"
| summarize percentiles(DurationMs, 50, 95, 99) by bin(TimeGenerated, 5m)
| project-rename p50 = percentile_DurationMs_50,
                 p95 = percentile_DurationMs_95,
                 p99 = percentile_DurationMs_99
| render timechart
```

**What it does.** `percentiles()` computes several percentiles in one pass, producing one column per percentile with generated names. `project-rename` gives them names humans can read. `render timechart` draws them over time in the portal.

**What it showed.** `fraud-svc`'s p50 rose modestly, from 40 ms to 300 ms; its p99 went from 190 ms to over 2,000 ms at 02:59. A tail that widens far more than the median usually means *some* requests hit a slow path (here: enterprise merchants with big rule sets missing the cache), not that the whole service is slow.

#### Query 4 · percentile versus percentilew

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
| summarize p99_rows     = percentile(DurationMs, 99),
            p99_weighted = percentilew(DurationMs, ItemCount, 99),
            StoredRows   = count(),
            RealRequests = sum(ItemCount)
```

**What it does.** `percentile()` treats each stored row as one event. `percentilew()` weights each row by `ItemCount`, so a row standing for ten requests counts ten times. `StoredRows` versus `RealRequests` shows the effective sampling ratio.

**Why it matters.** PulsePay's Collector tail-samples: it keeps all errors and slow traces and 10% of the rest ([Chapter 2](#sre-otel)), so the unweighted p99 looks worse than reality. In the replay, 2,004 ms unweighted against 1,620 ms weighted. Both broke the SLO; on a quieter day, the gap can decide whether you page.

#### Query 5 · The SLI: good events against 800 ms

```kusto
let slowMs = 800;
AppRequests
| where TimeGenerated > ago(6h)
| where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
| summarize Total = sum(ItemCount),
            Good  = sumif(ItemCount, Success == true and DurationMs < slowMs)
          by bin(TimeGenerated, 5m)
| extend GoodPct = round(100.0 * Good / Total, 3)
| render timechart
```

**What it does.** It computes the checkout SLI as [Chapter 4](#sre-slos) defines it: a good event is a request that **succeeded and** finished under 800 ms. `let slowMs = 800;` names the threshold so it's changed in one place.

**Formula:** `GoodPct = 100 × Good / Total`. Against a 99.9% SLO, any five-minute bin under 99.9 is spending budget; a bin at 81% is spending it about 190 times faster than sustainable (`(100 − 81) / (100 − 99.9) = 190`).

#### Query 6 · Failures and latency by dependency target

```kusto
AppDependencies
| where TimeGenerated > ago(1h)
| where AppRoleName in ("checkout-api", "payments-svc", "fraud-svc")
| summarize Calls  = sum(ItemCount),
            Failed = sumif(ItemCount, Success == false),
            p95Ms  = percentile(DurationMs, 95)
          by AppRoleName, DependencyType, Target
| extend FailPct = round(100.0 * Failed / Calls, 2)
| order by p95Ms desc
| take 15
```

**What it does.** It summarises every outgoing call by caller, type and target, slowest first.

**What it showed.** Top row: `fraud-svc` → `cosmos-pulsepay-fraud.documents.azure.com`, p95 1,740 ms, 31% "failed". Second: `checkout-api` → `fraud-svc`, p95 2,000 ms. The first row is the cause; the second is the symptom. You'll see in Query 24 how to separate them systematically.

> **Watch out!** Whether a Cosmos DB `429` counts as `Success == false` depends on the SDK and instrumentation. For dependencies, check `ResultCode` as well as `Success`.

#### Section B · Logs and exceptions

#### Query 7 · Top exceptions by problem

```kusto
AppExceptions
| where TimeGenerated > ago(1h)
| summarize Count = sum(ItemCount),
            FirstSeen = min(TimeGenerated),
            Sample = take_any(OuterMessage)
          by AppRoleName, ProblemId, ExceptionType
| top 10 by Count desc
```

**What it does.** `ProblemId` groups exceptions with the same type and throwing location, so 10,000 identical timeouts become one row. `take_any()` picks one example message; `FirstSeen` tells you whether the problem is new.

**What it showed.** `checkout-api`: `TaskCanceledException` from the HTTP client to `fraud-svc`, first seen 02:59. `fraud-svc`: `CosmosHttpResponseError` with status 429, first seen 02:58. Neither existed the previous Saturday.

**Classic dialect:** `exceptions | summarize sum(itemCount) by cloud_RoleName, problemId, type`.

#### Query 8 · Error logs for one service

```kusto
AppTraces
| where TimeGenerated > ago(30m)
| where AppRoleName == "fraud-svc"
| where SeverityLevel >= 3
| project TimeGenerated, SeverityLevel, Message, OperationId
| order by TimeGenerated desc
| take 50
```

**What it does.** `SeverityLevel` runs from 0 (verbose) through 1 (information), 2 (warning), 3 (error) to 4 (critical). `>= 3` keeps errors and critical. It's the KQL version of `tail -f | grep ERROR`, with the trace ID attached so you can jump to the full operation.

#### Query 9 · parse: pull fields out of a log line

`fraud-svc` still writes one important line as free text:

`Fraud evaluation completed merchant=m_48213 rules=412 elapsedMs=1830 cache=miss`

```kusto
AppTraces
| where TimeGenerated > ago(1h)
| where AppRoleName == "fraud-svc"
| where Message startswith "Fraud evaluation completed"
| parse Message with * "merchant=" MerchantId " rules=" RuleCount:int
                     " elapsedMs=" ElapsedMs:long " cache=" CacheResult
| summarize Evaluations = count(),
            p95Ms       = percentile(ElapsedMs, 95),
            AvgRules    = avg(RuleCount)
          by CacheResult
```

**What it does.** `parse` matches the message against a pattern of literal strings and column names. `*` skips anything. A typed column (`RuleCount:int`) is converted as it's extracted. The last column (`CacheResult`) takes the rest of the string. `startswith` before `parse` keeps the work small.

**What it showed.** `cache=miss`: p95 1,690 ms, average 388 rules. `cache=hit`: p95 35 ms. The slow path is the cache miss on big rule sets.

> **Watch out!** If a row doesn't match the pattern, `parse` keeps the row and leaves the new columns empty. That quietly skews averages. Use **`parse-where`** instead when you want non-matching rows dropped, and check how many you dropped.

#### Query 10 · extract: one field with a regular expression

```kusto
AppTraces
| where TimeGenerated > ago(1h)
| where AppRoleName == "fraud-svc" and Message has "merchant="
| extend MerchantId = extract(@"merchant=(m_\d+)", 1, Message)
| summarize Lines = count() by MerchantId
| top 5 by Lines desc
```

**What it does.** `extract(regex, captureGroup, text)` returns one capture group. It's handy when you need one field and the line format varies. `@"..."` is a verbatim string, so backslashes don't need escaping. `has "merchant="` uses the term index to discard most rows before the regex runs.

**What it showed.** One merchant ID accounted for 88% of the lines: the festival merchant.

#### Query 11 · parse_json and Properties

`payments-svc` logs a JSON body as its message for acquirer calls. Every App table also has a `Properties` column that is already dynamic.

```kusto
AppTraces
| where TimeGenerated > ago(1h)
| where AppRoleName == "payments-svc"
| where Message startswith "{"
| extend Body = parse_json(Message)
| extend Acquirer  = tostring(Body.acquirer),
         Scheme    = tostring(Body.scheme),
         LatencyMs = toint(Body.latencyMs),
         Tier      = tostring(Properties.MerchantTier)
| summarize Calls = count(), p95Ms = percentile(LatencyMs, 95) by Acquirer, Scheme, Tier
```

**What it does.** `parse_json()` turns a JSON string into a `dynamic` value you can navigate with dots. Values pulled out of `dynamic` are still `dynamic`, so wrap them in `tostring()`, `toint()` or `todouble()` before grouping or doing maths. `Properties` doesn't need `parse_json()`; it's dynamic already.

**Two traps.** Keys with dots need brackets: `Properties["pulsepay.merchant.tier"]`. And a property that *looks* like a JSON array is usually a **string**; `parse_json(tostring(Properties.RulesFired))` turns it back into an array (Query 13).

#### Section C · Breakdowns

#### Query 12 · top-nested: the failure tree

```kusto
AppRequests
| where TimeGenerated > ago(30m)
| where Success == false
| top-nested 3 of AppRoleName with others = "other services" by sum(ItemCount),
  top-nested 3 of Name        with others = "other operations" by sum(ItemCount),
  top-nested 3 of ResultCode  by sum(ItemCount)
```

**What it does.** `top-nested` builds a hierarchy: the top 3 services by failures, the top 3 operations within each, and the top 3 result codes within those. `with others` adds a row totalling everything outside the top N, so you can see whether the top items explain most of the problem. Aggregate columns are named `aggregated_AppRoleName` and so on.

**What it showed.** `checkout-api` → `POST /checkout/pay` → `504` and `502`, together 97% of all failures. "Other services" was almost zero. One branch of the tree explains the outage.

#### Query 13 · mv-expand: which fraud rules are slow

`fraud-svc` records the rules that ran as a JSON array in `Properties.RulesFired`, for example `["velocity","geo_mismatch","bin_check"]`.

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName == "fraud-svc"
| extend Rules = parse_json(tostring(Properties.RulesFired))
| mv-expand Rule = Rules to typeof(string)
| summarize Evaluations = sum(ItemCount),
            p95Ms = percentile(DurationMs, 95)
          by Rule
| top 10 by p95Ms desc
```

**What it does.** `mv-expand` turns one row with an array into one row **per array element**, copying the other columns. `to typeof(string)` gives the new column a proper type. After expanding, each rule can be grouped and timed.

**What it showed.** The ten slowest rules were all merchant-specific custom rules (`custom_*`), each loaded from Cosmos DB on a cache miss. Built-in rules were unchanged.

> **Watch out!** `mv-expand` multiplies rows. A 400-element array on a million requests is 400 million rows. Filter hard **before** expanding, and use the `limit` option of `mv-expand` when you only need the first few elements.

#### Query 14 · mv-expand on exception details: the stack frame that throws

```kusto
AppExceptions
| where TimeGenerated > ago(1h)
| where AppRoleName == "fraud-svc" and ExceptionType has "CosmosHttpResponseError"
| mv-expand Detail = Details
| mv-expand Frame = Detail.parsedStack
| extend Method = tostring(Frame.method), Level = toint(Frame.level)
| where Level < 3
| summarize Count = sum(ItemCount) by Method
| top 5 by Count desc
```

**What it does.** `Details` holds the exception chain, each with a parsed stack. Two `mv-expand` steps flatten the chain, then the frames. Filtering on low `level` keeps the frames nearest the throw. The inner property names (`parsedStack`, `method`, `level`) are **shape only — check the current docs** and one real row before you rely on them, because they depend on the SDK and language.

**What it showed.** `merchant_rules.load_rules`, the new function in 2.14.0.

#### Section D · Joins

#### Query 15 · The innerunique trap, reproduced

```kusto
// WRONG: default join kind deduplicates the left side
let window = 30m;
AppDependencies
| where TimeGenerated > ago(window)
| join (
    AppRequests
    | where TimeGenerated > ago(window)
    | where AppRoleName == "checkout-api" and DurationMs > 800
  ) on OperationId
| summarize DependencyCalls = count()
```

**What it does.** Nothing useful, which is the point. With no `kind=`, the join is `innerunique`: it keeps **one** arbitrary dependency per `OperationId`. In the replay it reported 2,940 dependency calls for slow checkouts; the true number (Query 16) was 41,200, and nothing warned anyone. PulsePay's library now requires every `join` to state its kind.

#### Query 16 · inner join: dependencies of slow requests

```kusto
let window = 30m;
let slowMs = 800;
AppRequests
| where TimeGenerated > ago(window)
| where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
| where DurationMs > slowMs
| project OperationId, RequestMs = DurationMs
| join kind=inner (
    AppDependencies
    | where TimeGenerated > ago(window)
    | project OperationId, Caller = AppRoleName, Target, DependencyType,
              DepMs = DurationMs, ResultCode
  ) on OperationId
| summarize Calls = count(), p95DepMs = percentile(DepMs, 95)
          by Caller, Target, DependencyType
| order by p95DepMs desc
```

**What it does.** The small set (slow checkouts) is on the left; the large set (all dependencies in the window) is on the right with **its own time filter**. Both sides `project` only what's needed and rename columns so nothing collides. Because `OperationId` is the trace ID, the right side includes dependencies made by *every* service in the trace, not just `checkout-api`.

#### Query 17 · leftanti: requests with no dependency telemetry

```kusto
let window = 1h;
AppRequests
| where TimeGenerated > ago(window)
| where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
| distinct OperationId
| join kind=leftanti (
    AppDependencies
    | where TimeGenerated > ago(window)
    | where AppRoleName == "checkout-api"
    | distinct OperationId
  ) on OperationId
| count
```

**What it does.** `leftanti` returns left rows with **no** match on the right. A checkout payment always calls `fraud-svc` and `payments-svc`, so a payment request with no dependency rows means broken instrumentation or broken context propagation. PulsePay runs this weekly; in month 1 it found the gap that [Chapter 3](#sre-async-tracing) fixed.

#### Query 18 · lookup: add owners to failures

```kusto
let owners = datatable(AppRoleName: string, Team: string, Channel: string)
[
    "checkout-api",        "Checkout",   "team-checkout",
    "payments-svc",        "Payments",   "team-payments",
    "fraud-svc",           "Fraud",      "team-fraud",
    "payout-worker",       "Payouts",    "team-payouts",
    "merchant-api",        "Merchants",  "team-merchants",
    "notification-worker", "Messaging",  "team-messaging"
];
AppRequests
| where TimeGenerated > ago(30m) and Success == false
| summarize Failed = sum(ItemCount) by AppRoleName
| lookup kind=leftouter owners on AppRoleName
| order by Failed desc
```

**What it does.** `datatable` declares a small inline table; `lookup` adds its columns to each matching row, keeping unmatched rows. The owner column turns "`fraud-svc` is slow" into "page the Fraud team's on-call". In production, keep the owners table in a saved function rather than pasting it into every query.

#### Section E · Time series and anomalies

#### Query 19 · make-series: fourteen days of failures

```kusto
let lookback = 14d;
let grain = 1h;
AppRequests
| where TimeGenerated > ago(lookback)
| where AppRoleName == "checkout-api"
| make-series Failed = sumif(ItemCount, Success == false) default = 0
    on TimeGenerated from bin(ago(lookback), grain) to bin(now(), grain) step grain
| render timechart
```

**What it does.** One row, one array of 336 hourly values, zero where nothing failed. `from bin(ago(lookback), grain)` aligns the first bin to the hour; `to bin(now(), grain)` stops before the current, incomplete hour.

**Missing values.** `default = 0` suits counts. For latency, an empty bin isn't zero; use `default = double(null)` and a `series_fill_*` function before any maths (Query 21).

#### Query 20 · series_decompose_anomalies: what's unusual today

```kusto
let lookback = 14d;
let grain = 1h;
AppRequests
| where TimeGenerated > ago(lookback)
| where AppRoleName in ("checkout-api", "payments-svc", "fraud-svc", "payout-worker")
| make-series Failed = sumif(ItemCount, Success == false) default = 0
    on TimeGenerated from bin(ago(lookback), grain) to bin(now(), grain) step grain
    by AppRoleName
| extend (Flag, Score, Baseline) = series_decompose_anomalies(Failed, 2.5, -1, 'linefit')
| mv-expand TimeGenerated to typeof(datetime),
            Failed      to typeof(long),
            Flag        to typeof(int),
            Score       to typeof(double),
            Baseline    to typeof(double)
| where Flag == 1 and TimeGenerated > ago(1d)
| project TimeGenerated, AppRoleName, Failed,
          Baseline = round(Baseline, 1), Score = round(Score, 2)
| order by Score desc
```

**What it does, step by step.**

1. `make-series ... by AppRoleName` builds one 14-day hourly series per service.
2. `series_decompose_anomalies(Failed, 2.5, -1, 'linefit')`: threshold 2.5 (stricter than the default 1.5), auto-detected seasonality, a fitted linear trend. Its three arrays land in `Flag`, `Score` and `Baseline`.
3. `mv-expand` over several columns expands them **in parallel**: one row per hour.
4. The `where` keeps upward anomalies from the last day.

**What it showed** on the Monday after: the Saturday spike, and an unnoticed anomaly on `payout-worker` every evening since Wednesday, 30–40 extra failures an hour against a baseline of 5. It became a ticket, not a page: a retry policy change.

**To see it as a chart** in Log Analytics, stop before `mv-expand` and add `| project TimeGenerated, Failed, Baseline | render timechart`.

#### Query 21 · Anomalies on dependency latency

```kusto
let lookback = 14d;
let grain = 1h;
AppDependencies
| where TimeGenerated > ago(lookback)
| where AppRoleName in ("checkout-api", "fraud-svc", "payments-svc")
| make-series p95Ms = percentile(DurationMs, 95) default = double(null)
    on TimeGenerated from bin(ago(lookback), grain) to bin(now(), grain) step grain
    by AppRoleName, Target
| extend p95Ms = series_fill_linear(p95Ms)
| extend (Flag, Score, Baseline) = series_decompose_anomalies(p95Ms, 3.0, -1, 'avg')
| extend RecentFlags = array_slice(Flag, -24, -1)
| where array_index_of(RecentFlags, 1) >= 0
| project AppRoleName, Target
```

**What it does.** It builds a p95 latency series for every caller and target pair, fills gaps linearly (latency has no meaningful zero), and flags pairs with at least one upward anomaly in the last 24 hours. `array_slice(Flag, -24, -1)` takes the last 24 elements; `array_index_of(..., 1)` finds the first `1`.

**Why it's useful.** Run daily, it catches a dependency drifting slower *before* it breaks an SLO.

#### Section F · Shape and performance

#### Query 22 · materialize: one base set, many breakdowns

```kusto
let window = 1h;
let base = materialize(
    AppRequests
    | where TimeGenerated > ago(window)
    | where AppRoleName == "fraud-svc"
    | extend Tier = tostring(Properties.MerchantTier)
    | project Success, DurationMs, ItemCount, AppVersion, AppRoleInstance, Tier
);
union
    (base | summarize Total = sum(ItemCount), Slow = sumif(ItemCount, DurationMs > 800) by Dimension = strcat("version ", AppVersion)),
    (base | summarize Total = sum(ItemCount), Slow = sumif(ItemCount, DurationMs > 800) by Dimension = strcat("tier ", Tier)),
    (base | summarize Total = sum(ItemCount), Slow = sumif(ItemCount, DurationMs > 800) by Dimension = strcat("instance ", AppRoleInstance))
| extend SlowPct = round(100.0 * Slow / Total, 2)
| order by SlowPct desc
| take 10
```

**What it does.** `materialize()` computes the filtered `fraud-svc` set once; the three breakdowns reuse it. Without it, the engine may scan `AppRequests` three times. `strcat()` labels each row with the dimension it came from so the union reads as one ranked list.

**What it showed.** `version 2.14.0`: 41% slow. `tier enterprise`: 63% slow. Every instance: 30–33% slow (so not a bad pod). Two dimensions jump out, and they point at the same change.

> **Mini-challenge:** the three branches of the `union` repeat the same aggregation. Rewrite the query so the aggregation appears once, without `union`.
>
> <details><summary>Answer</summary>
>
> Build an array of labelled dimensions per row and expand it: `base | extend Dims = pack_array(strcat("version ", AppVersion), strcat("tier ", Tier), strcat("instance ", AppRoleInstance)) | mv-expand Dimension = Dims to typeof(string) | summarize Total = sum(ItemCount), Slow = sumif(ItemCount, DurationMs > 800) by Dimension`. Each request now appears three times, once per dimension, so the totals per dimension are still right. It's shorter and has one place to change the threshold. The trade-off is that `mv-expand` triples the rows, so it only pays off after the base set is filtered and small, which is exactly what `materialize()` gave you.
>
> </details>

**Performance rules PulsePay's library follows:**

1. **Time filter first, on `TimeGenerated`,** in every subquery and both sides of every join.
2. **`has` before `contains`,** and `==` before `=~` (case-insensitive comparison is slower). Use `has_any` for a list of terms.
3. **Filter on `AppRoleName` and `Name` early;** they're short, repetitive strings that compress and filter well.
4. **`project` before `join` and `mv-expand`,** so you move only the columns you need.
5. **Aggregate before joining** where you can: join two summaries, not two raw tables.
6. **`materialize()` anything used twice.**
7. **Never `search *`** in a saved query. It scans every column of every table.
8. **`parse` and regular expressions last,** after the cheap filters have shrunk the rows.
9. **Return small results.** A forensic query that returns 50,000 rows is a query that hasn't finished asking its question.

#### Section G · Correlation and the slowest dependency

#### Query 23 · Slowest dependency per operation

```kusto
let window = 30m;
let slowMs = 800;
let slowOps =
    AppRequests
    | where TimeGenerated > ago(window)
    | where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
    | where DurationMs > slowMs
    | project OperationId, RequestMs = DurationMs;
slowOps
| join kind=inner (
    AppDependencies
    | where TimeGenerated > ago(window)
    | project OperationId, Caller = AppRoleName, Target, DependencyType,
              DepName = Name, DepMs = DurationMs, ResultCode
  ) on OperationId
| summarize arg_max(DepMs, Caller, Target, DependencyType, DepName, ResultCode),
            RequestMs = take_any(RequestMs)
          by OperationId
| extend ShareOfRequest = round(100.0 * DepMs / RequestMs, 1)
| summarize Operations    = count(),
            MedianShare   = percentile(ShareOfRequest, 50),
            p95DepMs      = percentile(DepMs, 95)
          by Caller, Target, DependencyType
| order by Operations desc
```

**What it does.** For each slow checkout, `arg_max(DepMs, ...)` keeps the row of its **single slowest dependency**, with the named columns. The second `summarize` then asks: across all slow checkouts, which dependency is most often the slowest one, and what share of the request does it take?

**What it showed at 03:08.** `checkout-api` → `fraud-svc` was the slowest dependency in 93% of slow checkouts, taking a median 99% of the request time. That's a strong signal, but it's an *outer* span: the call to `fraud-svc` contains everything `fraud-svc` did.

#### Query 24 · Leaf dependencies: find the real culprit

```kusto
let window = 30m;
let slowMs = 800;
let ops =
    AppRequests
    | where TimeGenerated > ago(window)
    | where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
    | where DurationMs > slowMs
    | distinct OperationId;
let deps = materialize(
    AppDependencies
    | where TimeGenerated > ago(window)
    | where OperationId in (ops)
    | project OperationId, Id, ParentId, Caller = AppRoleName, Target,
              DependencyType, DurationMs, ResultCode, ItemCount
);
let parentIds = union
    (AppRequests | where TimeGenerated > ago(window) | where OperationId in (ops) | project ParentId),
    (deps | project ParentId)
  | distinct ParentId;
deps
| where Id !in (parentIds)
| summarize LeafCalls = sum(ItemCount),
            p95Ms     = percentile(DurationMs, 95),
            Throttled = countif(ResultCode == "429")
          by Caller, Target, DependencyType
| order by p95Ms desc
```

**What it does.** A dependency span is a **leaf** if no other span names it as its parent. The call from `checkout-api` to `fraud-svc` has a child (the `fraud-svc` request), so it's removed. The calls from `fraud-svc` to Cosmos DB have no children, so they stay. What's left is where time is actually spent, not where it's merely passed through.

**What it showed at 03:10.** `fraud-svc` → `cosmos-pulsepay-fraud.documents.azure.com`: p95 1,700 ms, with thousands of `429` results. Each rule load was retrying through throttling. That's the culprit.

> **Aha!** "Slowest dependency" finds the *door* the time went through. "Slowest leaf" finds the *room* it was spent in. In a 40-service system, you almost always want the room.

#### Query 25 · One trace end to end: union by OperationId

```kusto
let op = "4bf92f3577b34da6a3ce929d0e0e4736";
union withsource = Source AppRequests, AppDependencies, AppTraces, AppExceptions
| where TimeGenerated > ago(2h)
| where OperationId == op
| extend What = case(
    Source == "AppRequests",     strcat("REQ  ", Name, "  ", ResultCode),
    Source == "AppDependencies", strcat("DEP  ", DependencyType, " ", Target, "  ", ResultCode),
    Source == "AppTraces",       strcat("LOG  ", Message),
                                 strcat("EXC  ", ExceptionType, "  ", OuterMessage))
| project TimeGenerated, Source, AppRoleName, What, DurationMs, Id, ParentId
| order by TimeGenerated asc
```

**What it does.** `union` stacks the four tables; `withsource = Source` adds a column saying which table each row came from. Columns that don't exist in a table come back empty (traces have no `DurationMs`). `case()` builds one readable line per row. Sorted by time, it's the story of one checkout across every service, with logs and exceptions in the right places.

**When to use it.** Last, to *confirm* what the aggregates told you with one real example. The Application Insights end-to-end transaction view shows the same graphically; the KQL version can be pasted into the incident channel.

**Classic dialect:** `union withsource = Source requests, dependencies, traces, exceptions | where operation_Id == op`.

#### Section H · What changed

Every outage is caused by a change: in code, config, infrastructure, traffic or a dependency. The "what changed" queries compare **before** and **after** a pivot time and ask which dimension's values moved.

#### Query 26 · What changed: before and after with diffpatterns

```kusto
let pivot = ago(30m);
AppRequests
| where TimeGenerated > ago(2h)
| where AppRoleName in ("checkout-api", "fraud-svc", "payments-svc")
| where Success == false or DurationMs > 800
| extend Period       = iff(TimeGenerated >= pivot, "after", "before"),
         MerchantTier = tostring(Properties.MerchantTier),
         CardScheme   = tostring(Properties.CardScheme)
| project Period, AppRoleName, Name, ResultCode, AppVersion,
          AppRoleInstance, MerchantTier, CardScheme
| evaluate diffpatterns(Period, "after", "before")
```

**What it does.** The `diffpatterns` plugin takes a set of rows split into two groups (here, bad requests after versus before the pivot) and finds **combinations of column values** that are much more common in one group than the other. It returns each pattern with the percentage of each group it covers. Keep the input to categorical columns: numbers and IDs make noisy patterns.

**What it showed at 03:12.** Top pattern: `AppRoleName = fraud-svc`, `AppVersion = 2.14.0`, `MerchantTier = enterprise`: 71% of bad requests after the pivot, 2% before. Second: `checkout-api`, `ResultCode = 504`. In one query, the change and the blast radius.

> **Boundary check:** `diffpatterns` is only as good as the pivot. Put it at 03:20, after most of the damage, and "before" already contains the bad pattern, so nothing stands out. Choose the pivot from the first-look chart: just before the line bends.

The plugin is available in Log Analytics; check the current docs for its optional arguments (weight column, threshold, maximum dimensions). Its sibling **`autocluster`** finds common patterns in a single set, which is useful when you don't have a clean "before".

#### Query 27 · What changed: the manual comparison by version

```kusto
let pivot = ago(30m);
AppRequests
| where TimeGenerated > ago(2h)
| where AppRoleName == "fraud-svc"
| extend Period = iff(TimeGenerated >= pivot, "after", "before")
| summarize Total  = sum(ItemCount),
            Failed = sumif(ItemCount, Success == false),
            p99Ms  = percentile(DurationMs, 99)
          by AppVersion, Period
| extend FailPct = round(100.0 * Failed / Total, 2)
| order by AppVersion asc, Period desc
```

**What it does.** The plain version of the same question, easy to read aloud on a call. During a canary, two versions appear side by side. In month 5, 2.14.0 was the only version in both periods; the difference was traffic, which is why `diffpatterns` with `MerchantTier` was more revealing.

#### Query 28 · What changed: deployments from the release pipeline

```kusto
Deployments_CL
| where TimeGenerated > ago(12h)
| project TimeGenerated, Service, Version, PreviousVersion,
          Environment, Pipeline, CommitSha, Approver
| order by TimeGenerated desc
```

**What it does.** PulsePay's release pipeline writes one row per production deployment to a custom table, `Deployments_CL`, through the Logs Ingestion API and a data collection rule. (DCR-based custom tables use the column names you define; the `_s` and `_d` suffixes belong to the legacy HTTP Data Collector API.) On the on-call board this table is drawn as vertical markers on every time chart.

**What it showed.** `fraud-svc`, `2.13.4` → `2.14.0`, Friday 23:30, the evening release train.

#### Query 29 · What changed: control-plane changes in the Activity log

```kusto
AzureActivity
| where TimeGenerated > ago(6h)
| where CategoryValue == "Administrative"
| where ActivityStatusValue in~ ("Success", "Succeeded")
| where OperationNameValue has_any ("write", "delete", "action")
| project TimeGenerated, Caller, OperationNameValue, ResourceGroup,
          Resource = tostring(split(_ResourceId, "/")[-1])
| order by TimeGenerated desc
| take 50
```

**What it does.** The Azure Activity log (sent to `law-pulsepay-prod` by a subscription diagnostic setting) records control-plane changes: scaling, firewall rules, Cosmos DB throughput, App Configuration writes. GitOps code deploys don't appear here, which is why Query 28 exists.

**What it showed.** Nothing relevant in month 5. In month 6, it's the query that clears the platform team in the first five minutes ([Chapter 8](#sre-incident-command)).

#### Section I · Dashboard queries

#### Query 30 · Exec: checkout SLO and error budget for 30 days

```kusto
let slo = 99.9;
AppRequests
| where TimeGenerated > ago(30d)
| where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
| summarize Total = sum(ItemCount),
            Good  = sumif(ItemCount, Success == true and DurationMs < 800)
| extend Availability  = round(100.0 * Good / Total, 3),
         BudgetEvents  = Total * (100.0 - slo) / 100.0,
         BadEvents     = Total - Good
| extend BudgetUsedPct = round(100.0 * BadEvents / BudgetEvents, 1),
         BudgetLeftPct = round(100.0 - 100.0 * BadEvents / BudgetEvents, 1)
| project Availability, BudgetUsedPct, BudgetLeftPct
```

**The formula.** Error budget in events = total events × (1 − SLO). For 30 million checkouts at 99.9%, that's 30,000 bad checkouts. Budget used = bad events ÷ budget events. [Chapter 4](#sre-slos) has the full maths; this tile shows the result.

**Worked example (illustrative).** 30 days, 30,000,000 checkouts, 5,400 bad. Budget = 30,000. Used = 5,400 ÷ 30,000 = **18%**, left **82%**. Sharad reads one number: 82% left, 12 days into the window.

That reading is from the Friday before the sale. Add Saturday's 6,300 bad checkouts from the worked example earlier, and on Monday the tile reads (5,400 + 6,300) ÷ 30,000 = 39% used, **61% left**. The window rolls: in 30 days, Saturday drops out of it, and the budget comes back.

> **Watch out!** A 30-day query over raw `AppRequests` on every dashboard refresh is heavy. For the exec board, PulsePay pre-aggregates hourly good and total counts into a small table and queries that. Log Analytics **summary rules** can do this inside the workspace (check the current docs for their status and limits); a scheduled job writing to a custom table works too.

#### Query 31 · Exec: payment success by card scheme

```kusto
AppDependencies
| where TimeGenerated > ago(24h)
| where AppRoleName == "payments-svc" and Name == "authorise"
| extend Scheme   = tostring(Properties.CardScheme),
         Acquirer = tostring(Properties.Acquirer)
| summarize Attempts = sum(ItemCount),
            Approved = sumif(ItemCount, tostring(Properties.Outcome) == "approved"),
            Errors   = sumif(ItemCount, Success == false)
          by Scheme, Acquirer, bin(TimeGenerated, 1h)
| extend TechnicalSuccessPct = round(100.0 * (Attempts - Errors) / Attempts, 2)
```

**What it does.** It separates **technical failures** (timeouts, errors talking to the acquirer) from **business declines** (the issuer said no). Only technical failures are PulsePay's fault; a month-end spike in insufficient-funds declines isn't an outage. This tile became the most-watched graph in month 6.

#### Query 32 · On-call: burn rate now

```kusto
let slo = 0.999;
let budget = 1.0 - slo;
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
| extend Bad = Success == false or DurationMs >= 800
| summarize Total1h = sum(ItemCount),
            Bad1h   = sumif(ItemCount, Bad),
            Total5m = sumif(ItemCount, TimeGenerated > ago(5m)),
            Bad5m   = sumif(ItemCount, Bad and TimeGenerated > ago(5m))
| extend Burn1h = round((todouble(Bad1h) / Total1h) / budget, 1),
         Burn5m = round((todouble(Bad5m) / Total5m) / budget, 1)
| extend PageNow = Burn1h > 14.4 and Burn5m > 14.4
```

**What it does.** It recomputes the fast-burn page condition from [Chapter 5](#sre-burn-rate): burn rate = observed bad ratio ÷ allowed bad ratio. 14.4 over 1 hour with 5-minute confirmation spends 2% of a 30-day budget in an hour. On the board, Anjali sees the same number that paged her, and watches it fall after the fix. (The alert itself runs on metrics where it can; this query is for the human.)

#### Query 33 · Performance: the slow query and the fast one

```kusto
// SLOW: no time filter, contains, wide rows, late filter
AppTraces
| where Message contains "timeout"
| extend Tier = tostring(Properties.MerchantTier)
| where AppRoleName == "checkout-api"
| summarize count() by Tier

// FAST: time first, indexed term, narrow early, weighted count
AppTraces
| where TimeGenerated > ago(1h)
| where AppRoleName == "checkout-api"
| where Message has "timeout"
| project Tier = tostring(Properties.MerchantTier), ItemCount
| summarize Lines = sum(ItemCount) by Tier
```

**What it does.** Same question, two shapes. The first reads all retention and scans every message character by character. The second prunes to one hour of extents, uses the term index for `timeout` and moves two columns to the aggregation. On PulsePay's volumes, the first timed out; the second took under two seconds.

> **Try this yourself:** in the Log Analytics query editor, open **Query details** (or the query statistics pane) after running each version. Compare the data scanned and CPU time. The gap is the best argument for the performance rules you'll ever show a team.

## Azure and code implementation

### The dashboard architecture

PulsePay ends month 5 with two boards for two audiences, reading the same data.

```mermaid
flowchart LR
  subgraph src["Telemetry stores"]
    LAW["Log Analytics<br/>law-pulsepay-prod"]
    AMW["Azure Monitor workspace<br/>amw-pulsepay"]
    ARG["Azure Resource Graph<br/>alerts and changes"]
  end
  subgraph lib["Query library"]
    FN["Saved functions<br/>CheckoutSli, LeafDeps, WhatChanged"]
  end
  LAW --> FN
  FN --> WB["Azure Workbooks<br/>exec board"]
  FN --> GF["Azure Managed Grafana<br/>amg-pulsepay on-call board"]
  AMW -->|"PromQL"| GF
  ARG --> GF
  WB --> Ex["Sharad, Vidya, Chandrakant"]
  GF --> On["Anjali and the on-call rota"]
```

*Both boards call the same saved functions, so the exec number and the on-call number can never disagree.*

**Why two tools?** Workbooks live in the Azure portal, use Azure RBAC directly and suit parameterised, document-like reports that execs open from a bookmark. Grafana suits dense, fast-refreshing operational screens, mixes PromQL from `amw-pulsepay` with KQL from `law-pulsepay-prod`, and already holds Ninad's platform dashboards. PulsePay runs **Azure Managed Grafana on the Standard tier** (the recommended tier; the Essential tier is retiring, and remaining Essential workspaces are deleted at the end of March 2027: check the current docs for the exact date), on **Grafana 12**.

**In plain English:** two audiences ask two different questions. Executives ask "are we OK?"; on-call engineers ask "what do I do next?" One board can't answer both well, but both boards can read from the same saved queries so they never disagree.

**The everyday analogy:** a car's dashboard and the garage's diagnostic computer. The driver needs speed, fuel and a warning light. The mechanic needs fault codes and sensor readings. Both read the same engine. Where the analogy breaks: a car's warning light is wired by the manufacturer. Yours is a query someone wrote, so it can be wrong, and it needs reviewing like code.

> **Boundary check:** two tools means two sets of permissions, two places to fix a broken panel and two bills for query load. It's worth it only because the audiences are genuinely different. Don't add a third board for every new stakeholder; add a parameter to an existing one.

### The exec board: six tiles, one question

Sharad's question is "can merchants take money, and how much room do we have?" Each tile answers part of it in ten seconds.

| Tile | Source | Shows |
|---|---|---|
| Checkout availability, 30 days | Query 30 | `99.94%` against `99.9%`, green or red |
| Error budget left | Query 30 | `82%`, with a burn-down line over the 30 days |
| Payouts on time | Payouts SLO query | % of payouts completed within 15 minutes against 99.5% |
| Technical success by card scheme, 24 hours | Query 31 | One line per scheme; declines excluded |
| Incidents this month | Incident tracker | Count by severity with time to mitigate |
| Changes this week | Query 28 | Deployments per service and how many were rolled back |

No CPU or pod counts: those are causes, and execs need outcomes.

```mermaid
quadrantChart
  title Which tiles earn a place on a dashboard
  x-axis Low decision value --> High decision value
  y-axis Cheap to refresh --> Expensive to refresh
  quadrant-1 Pre-aggregate it
  quadrant-2 Delete it
  quadrant-3 Fine but optional
  quadrant-4 Keep it
  Error budget left: [0.9, 0.7]
  Checkout SLI now: [0.85, 0.3]
  Success by scheme: [0.8, 0.45]
  CPU per node: [0.15, 0.2]
  Raw log stream: [0.1, 0.85]
  Pod restarts: [0.35, 0.25]
  Thirty day trace search: [0.2, 0.9]
```

*High-value, expensive tiles get pre-aggregated; low-value, expensive tiles get deleted. Aparna added the vertical axis.*

> **Mini-challenge:** Vidya asks to add "API requests per second" to the exec board, because "it's a nice big number". Where does it sit on the quadrant chart, and what do you say?
>
> <details><summary>Answer</summary>
>
> Low decision value, cheap to refresh: "fine but optional" at best. Requests per second rises on good days and bad days alike, so it can't tell Sharad whether merchants can take money. Offer the payments-by-scheme tile instead, which already shows volume and success together, or put the request rate on the on-call board where an engineer can use it.
>
> </details>

### The on-call board: from page to mitigation

Chandrakant's requirement was "Anjali shouldn't have to type", so the on-call board is the forensics funnel laid out top to bottom.

| Row | Panels | Source |
|---|---|---|
| 1 · Am I hurting customers? | Burn rate 1 h and 5 m per SLO; checkout SLI; payouts SLI | Query 32, PromQL |
| 2 · Where? | Failure tree; p99 by service | Query 12, Query 3 |
| 3 · Which dependency? | Leaf dependencies by p95 and throttles | Query 24 |
| 4 · What changed? | Deployment markers on every chart; Activity log changes; `diffpatterns` top 5 | Queries 26, 28, 29 |
| 5 · Who owns it? | Failures with owning team and channel | Query 18 |
| 6 · Backlogs | `payouts` queue depth and age of oldest message | Service Bus metrics |

Each panel calls a **saved function**, so improving a function improves every panel.

> 🔗 **Deep dive:** the Service Bus panels in row 6, and why "age of the oldest message" beats queue length, are covered in [A Service Bus backlog monitor](#messaging-operations/h-3-a-service-bus-backlog-monitor-with-age-of-oldest-message).

### 1. Saved functions in Bicep

A Log Analytics saved search with a `functionAlias` becomes a function every query in the workspace can call. PulsePay deploys the library from Git, so a change to a forensic query is reviewed like code.

```bicep
param workspaceName string = 'law-pulsepay-prod'

resource law 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = {
  name: workspaceName
}

// Shape only — check the current docs for the API version and property names.
resource leafDeps 'Microsoft.OperationalInsights/workspaces/savedSearches@2020-08-01' = {
  parent: law
  name: 'pulsepay-leafdeps'
  properties: {
    category: 'PulsePay forensics'
    displayName: 'Leaf dependencies of slow requests'
    functionAlias: 'LeafDeps'
    functionParameters: 'role:string = "checkout-api", operation:string = "POST /checkout/pay", window:timespan = 30m, slowMs:real = 800'
    query: '''
let ops = AppRequests
    | where TimeGenerated > ago(window)
    | where AppRoleName == role and Name == operation and DurationMs > slowMs
    | distinct OperationId;
let deps = materialize(AppDependencies
    | where TimeGenerated > ago(window) and OperationId in (ops)
    | project OperationId, Id, ParentId, Caller = AppRoleName, Target, DependencyType, DurationMs, ResultCode, ItemCount);
let parentIds = union
    (AppRequests | where TimeGenerated > ago(window) and OperationId in (ops) | project ParentId),
    (deps | project ParentId)
  | distinct ParentId;
deps
| where Id !in (parentIds)
| summarize LeafCalls = sum(ItemCount), p95Ms = percentile(DurationMs, 95), Throttled = countif(ResultCode == "429")
    by Caller, Target, DependencyType
| order by p95Ms desc
'''
  }
}
```

On call, Anjali types `LeafDeps()`, or `LeafDeps("payments-svc", "POST /authorise", 15m)` for another service. **Query packs** are the alternative for sharing queries across workspaces; PulsePay prefers functions because panels and alerts can call them.

**Edge cases and exceptions:**

- **A function change breaks a panel.** Changing `LeafDeps`'s columns breaks every panel that reads them. Treat column names as a contract; add a column freely, rename only with a version (`LeafDepsV2`) and a migration.
- **Default parameters hide intent.** `LeafDeps()` with no arguments silently means `checkout-api`. On a different incident, that's the wrong service. Panels pass every argument explicitly.

### 2. The exec board as a workbook

A workbook is a JSON document (`serializedData`) stored as an Azure resource. Build it in the portal, then export the JSON into Git and deploy it with Bicep.

```bicep
param location string = resourceGroup().location
param workspaceId string

// Shape only — check the current docs for the API version.
resource execBoard 'Microsoft.Insights/workbooks@2023-06-01' = {
  name: guid(resourceGroup().id, 'pulsepay-exec-board')
  location: location
  kind: 'shared'
  properties: {
    displayName: 'PulsePay · Can merchants take money?'
    category: 'workbook'
    sourceId: workspaceId
    serializedData: loadTextContent('workbooks/exec-board.json')
  }
}
```

Inside the workbook, each query step uses the workbook's time-range parameter. A tile for "checkout SLI by hour" looks like this (the `{TimeRange}` placeholder is expanded by the workbook into a time filter; shape only — check the current Workbooks docs for parameter syntax):

```kusto
AppRequests
| where TimeGenerated {TimeRange}
| where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
| summarize Total = sum(ItemCount),
            Good  = sumif(ItemCount, Success == true and DurationMs < 800)
          by bin(TimeGenerated, 1h)
| extend SLI = round(100.0 * Good / Total, 3)
| project TimeGenerated, SLI, Target = 99.9
```

Give the workbook a **Reader** role assignment for the exec group on the resource group holding it, plus **Log Analytics Reader** (or a narrower custom role) on the workspace, so execs can open it without broader access.

> **Boundary check:** workspace-level Log Analytics Reader lets the reader query every table in the workspace, including any that hold merchant data. If the exec group shouldn't see raw log lines, use a narrower custom role or table-level access (check the current docs for the options), and keep the workbook's queries to aggregates.

### 3. The on-call board in Azure Managed Grafana

Grafana's Azure Monitor data source runs KQL against the workspace, authenticated with the Grafana instance's managed identity (give it **Monitoring Reader** and **Log Analytics Reader** at the right scope). Grafana macros replace hard-coded time filters:

```kusto
// Grafana panel: checkout failures with deployment markers drawn from a second query
AppRequests
| where $__timeFilter(TimeGenerated)
| where AppRoleName == "checkout-api" and Name == "POST /checkout/pay"
| summarize Failed = sumif(ItemCount, Success == false), Total = sum(ItemCount)
          by bin(TimeGenerated, $__interval)
| extend FailurePct = 100.0 * Failed / Total
| project TimeGenerated, FailurePct
| order by TimeGenerated asc
```

The deployment annotation query is simply Query 28 with `$__timeFilter(TimeGenerated)`. For latency from managed Prometheus, the same panel row uses PromQL against `amw-pulsepay`:

```promql
histogram_quantile(
  0.99,
  sum by (le) (
    rate(http_server_request_duration_seconds_bucket{service_name="checkout-api", http_route="/checkout/pay"}[5m])
  )
)
```

The metric and label names depend on how the OpenTelemetry metrics reach Prometheus (the exporter and any relabelling); check what yours are called before copying this. Dashboards are kept as JSON in Git and pushed with the CLI:

```bash
# Shape only — the Managed Grafana commands come from the 'amg' az extension; check the current docs.
az extension add --name amg
az grafana dashboard create \
  --name amg-pulsepay \
  --resource-group rg-pulsepay-observability \
  --title "On-call · Checkout and payments" \
  --folder "On-call" \
  --definition @dashboards/oncall-checkout.json \
  --overwrite true
```

**Edge cases and exceptions:**

- **`$__interval` gets tiny.** Zoom into ten minutes and Grafana may ask for 1-second bins, each holding a handful of requests, so percentiles swing wildly. Set a minimum interval on latency panels, such as one minute.
- **The last few minutes look like a cliff.** Ingestion latency means the newest bins are incomplete. Shade the last few minutes or set the panel's time range to end a few minutes before now.

### 4. Running KQL from code and the CLI

Two everyday uses: a release pipeline that refuses to promote a canary if its leaf dependencies are throttling, and a script that pastes Query 25's output into an incident channel.

```bash
# The workspace is identified by its customer ID (a GUID), not its name.
WS_ID=$(az monitor log-analytics workspace show \
  --resource-group rg-pulsepay-observability --workspace-name law-pulsepay-prod \
  --query customerId -o tsv)

az monitor log-analytics query \
  --workspace "$WS_ID" \
  --analytics-query 'LeafDeps("fraud-svc", "POST /score", 15m, 300) | take 5' \
  --timespan PT1H -o table
```

```csharp
// Canary gate: fail the stage if the canary's leaf dependencies are throttled.
// Package names for the Azure Monitor query client have changed over time;
// check the current docs for the logs query package.
using Azure;
using Azure.Identity;
using Azure.Monitor.Query;
using Azure.Monitor.Query.Models;

var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(Environment.GetEnvironmentVariable("GATE_CLIENT_ID")!));
var client = new LogsQueryClient(credential);

string workspaceId = Environment.GetEnvironmentVariable("LAW_WORKSPACE_ID")!;
string version = Environment.GetEnvironmentVariable("CANARY_VERSION")!;

string query = $"""
    AppDependencies
    | where TimeGenerated > ago(15m)
    | where AppRoleName == "fraud-svc" and AppVersion == "{version}"
    | summarize Calls = sum(ItemCount), Throttled = sumif(ItemCount, ResultCode == "429")
    | extend ThrottledPct = iff(Calls == 0, 0.0, 100.0 * Throttled / Calls)
    """;

Response<LogsQueryResult> result = await client.QueryWorkspaceAsync(
    workspaceId, query, new QueryTimeRange(TimeSpan.FromMinutes(20)));

var row = result.Value.Table.Rows.Single();
double throttledPct = row.GetDouble("ThrottledPct") ?? 0;
if (throttledPct > 1.0)
{
    Console.Error.WriteLine($"Canary {version}: {throttledPct:F2}% of Cosmos DB calls throttled. Blocking promotion.");
    Environment.Exit(1);
}
```

(The version comes from the pipeline; never interpolate untrusted input into KQL.) On its own the gate wouldn't have caught month 5, because the quiet 23:30 canary never throttled; [Chapter 9](#sre-postmortems-chaos) adds a load test before it.

> **Boundary check:** a query-based gate can only catch what the canary's traffic triggers. Month 5's quiet canary passed every check because it never met an enterprise merchant at sale volume. Pair the gate with a load test, and treat "zero calls" as a failure (`Calls == 0` means the canary wasn't exercised), not as a pass.

### Production checklist

- [ ] The four App tables are on the **Analytics** plan; nothing that powers an alert is on Auxiliary / Lake.
- [ ] Every service sets `service.name` (→ `AppRoleName`) and `service.version` (→ `AppVersion`).
- [ ] Every count in the library uses `sum(ItemCount)`; latency SLIs say whether they're weighted.
- [ ] Every `join` states its kind; both sides are time-filtered; the smaller side is on the left.
- [ ] Forensic queries are **saved functions in Git**, reviewed like code, with a test run against last month's incident.
- [ ] The release pipeline writes `Deployments_CL`; the Activity log goes to the workspace.
- [ ] Charts drop or shade the last few minutes (ingestion latency) and the last partial bin.
- [ ] The exec board has no more than six tiles, each tied to an SLO or a business outcome.
- [ ] Expensive exec tiles read pre-aggregated data, not 30 days of raw requests.
- [ ] Grafana is on the Standard tier with a managed identity that has read-only roles.
- [ ] Everyone on the rota has run the funnel on a past incident in a practice session.

## War stories

> **War story:** *The join that halved the outage.* During a review, an engineer used `AppDependencies | join (AppRequests | where Success == false) on OperationId` to count failed calls to the card acquirer, and reported 400 failures. The real number was over 9,000. The default `innerunique` kind kept one dependency per operation. The review almost concluded the acquirer wasn't involved. **Lesson:** state the join kind every time, and sanity-check any joined count against a simple count of one side.

> **War story:** *The anomaly that was Tuesday.* A team wired `series_decompose_anomalies` into an alert with seven days of 5-minute data and the default threshold. It fired every Tuesday at 09:00, when a large merchant ran its weekly batch of payment links. Seven days held one weekly cycle, so the model couldn't learn it. **Lesson:** give anomaly detection at least two or three full seasonal cycles, raise the threshold for alerts, and keep anomalies on tickets rather than pages until they've proven themselves.

## Interview corner

**Q1. How do you correlate a request across services and telemetry types in Application Insights?**

By `OperationId`, which is the W3C trace ID carried in the `traceparent` header. Every row in `AppRequests`, `AppDependencies`, `AppTraces` and `AppExceptions` written while handling that operation has it. `Id` and `ParentId` link rows into a tree: a caller's dependency `Id` is the callee's request `ParentId`. In KQL, `union withsource = Source AppRequests, AppDependencies, AppTraces, AppExceptions | where OperationId == "..."` gives you the whole story in time order. In the classic dialect it's `operation_Id` on `requests`, `dependencies` and so on. If correlation is broken, the usual cause is a hop that doesn't propagate context, such as a queue; you can find those with a `leftanti` join between requests and their expected dependencies.

**Q2. What's the trap with KQL's default join, and what else goes wrong with joins?**

The default is `innerunique`, which deduplicates the left side by key before joining. With a many-per-key table on the left (dependencies per operation), it silently drops most rows. I always state `kind=inner` or whatever I mean. The others: forgetting the time filter on the right-hand subquery so it scans all retention; putting the big table on the left; duplicate column names coming back with a `1` suffix; and keys that differ in type or case. For a small dimension table, I use `lookup` instead.

**Q3. Checkout p99 doubled ten minutes ago. Walk me through your first five queries.**

One: failures and p99 by service in five-minute bins, using `sum(ItemCount)`, to see which services moved and when. Two: `top-nested` on the slow or failed requests by service, operation and result code, to find the branch that explains most of it. Three: slowest dependency per slow operation with `arg_max`. Four: filter to leaf dependencies (spans no other span names as parent) so outer calls don't hide the inner one. Five: "what changed", `diffpatterns` before versus after the start time over version, instance, tier and region, plus deployments and the Activity log. Then one trace by `OperationId` to confirm. The aim is a mitigation, usually a rollback or failover, not a root cause.

## Check your understanding

1. **Recall:** in a sampled system, why is `sum(ItemCount)` right and `count()` wrong for request volumes?

<details><summary>Answer</summary>

Each stored row stands for `ItemCount` real events. `count()` counts stored rows, so it's wrong by the sampling ratio, and under tail sampling it over-counts failures badly.

</details>

2. **What happens if** you write `AppDependencies | join (AppRequests) on OperationId` without a kind?

<details><summary>Answer</summary>

The default `innerunique` keeps one arbitrary dependency per operation, so dependency counts drop by an order of magnitude with no warning. Write `kind=inner`.

</details>

3. **Which would you choose** to find where time was actually spent in a slow checkout: the slowest dependency, or the slowest leaf dependency?

<details><summary>Answer</summary>

The slowest leaf. The slowest dependency is often an outer call that contains everything below it (the door); the leaf is where the time was spent (the room).

</details>

4. **What happens if** an hourly `make-series` ends at `now()` at 09:15?

<details><summary>Answer</summary>

The last bin holds 15 minutes of data and looks like a sudden drop, which anomaly detection may flag. End at `bin(now(), 1h)`.

</details>

5. **Recall:** what three things made month 5's eleven-minute diagnosis possible before anyone wrote a query?

<details><summary>Answer</summary>

W3C trace context everywhere (so `OperationId` joins everything), `AppRoleName` and `AppVersion` set on every service, and a deployment row written by the release pipeline.

</details>

6. **Which would you choose** for paging on "checkout p99 over 800 ms for 5 minutes": a KQL log search alert or a metric alert?

<details><summary>Answer</summary>

A metric alert (or a Prometheus rule). It's cheaper and fires sooner. Keep KQL alerts for conditions that need a join, a parse or a business dimension.

</details>

## Key takeaways

1. **The funnel, not the hunch:** how bad, where, which dependency, which leaf, what changed, then one trace to confirm. Stop at a mitigation.
2. **Workspace names everywhere:** `AppRequests`, `AppDependencies`, `AppTraces`, `AppExceptions`, with `TimeGenerated`, `OperationId`, `AppRoleName`. Know the classic names so you can read old queries.
3. **`sum(ItemCount)`, never `count()`,** for volumes in a sampled system; percentiles, never averages, for latency.
4. **State every join kind.** `innerunique` is the default and it lies quietly.
5. **Leaf dependencies find the room, not the door.** Remove spans that have children.
6. **"What changed" is a query:** `diffpatterns`, deployments in a custom table, and the Activity log.
7. **`make-series` plus `series_decompose_anomalies`** catches slow leaks; give it two or more seasonal cycles and drop the partial bin.
8. **Two boards, one library:** an exec workbook of six outcome tiles and an on-call Grafana board laid out as the funnel, both calling saved functions kept in Git.

## Sources

- Kusto docs (Microsoft Learn): [Kusto Query Language overview](https://learn.microsoft.com/kusto/query/), [Best practices for KQL queries](https://learn.microsoft.com/kusto/query/best-practices) and [String operators](https://learn.microsoft.com/kusto/query/datatypes-string-operators)
- Kusto docs: [join operator and join kinds](https://learn.microsoft.com/kusto/query/join-operator), [lookup operator](https://learn.microsoft.com/kusto/query/lookup-operator), [parse operator](https://learn.microsoft.com/kusto/query/parse-operator), [parse_json()](https://learn.microsoft.com/kusto/query/parse-json-function), [mv-expand](https://learn.microsoft.com/kusto/query/mv-expand-operator), [top-nested](https://learn.microsoft.com/kusto/query/top-nested-operator), [materialize()](https://learn.microsoft.com/kusto/query/materialize-function) and [percentile(), percentiles(), percentilew()](https://learn.microsoft.com/kusto/query/percentiles-aggregation-function)
- Kusto docs: [make-series operator](https://learn.microsoft.com/en-us/kusto/query/make-series-operator) and [series_decompose_anomalies()](https://learn.microsoft.com/en-us/kusto/query/series-decompose-anomalies-function)
- Kusto docs: [diffpatterns plugin](https://learn.microsoft.com/kusto/query/diffpatterns-plugin) and [autocluster plugin](https://learn.microsoft.com/kusto/query/autocluster-plugin)
- Microsoft Learn: [Migrate to workspace-based Application Insights resources](https://learn.microsoft.com/azure/azure-monitor/app/convert-classic-resource) (table and column mapping) and the [classic Application Insights retirement notice](https://azure.microsoft.com/updates/we-re-retiring-classic-application-insights-on-29-february-2024)
- Microsoft Learn: [Sampling in Application Insights](https://learn.microsoft.com/azure/azure-monitor/app/sampling-classic-api) and [Enable Azure Monitor OpenTelemetry](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable)
- Microsoft Learn: [Log Analytics table plans](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-table-plans) and [Azure Monitor Logs query limits](https://learn.microsoft.com/azure/azure-monitor/service-limits)
- Microsoft Learn: [Azure Workbooks overview](https://learn.microsoft.com/azure/azure-monitor/visualize/workbooks-overview) and [Azure Managed Grafana overview](https://learn.microsoft.com/azure/managed-grafana/overview); Microsoft Tech Community: [Introducing Azure Managed Grafana 12](https://techcommunity.microsoft.com/blog/azureobservabilityblog/introducing-azure-managed-grafana-12/4500673)
- Microsoft Learn: [Azure Monitor managed service for Prometheus](https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-metrics-overview) and [Logs Ingestion API](https://learn.microsoft.com/azure/azure-monitor/logs/logs-ingestion-api-overview)
- Google, *Site Reliability Engineering* and *The Site Reliability Workbook* (sre.google): chapters on monitoring distributed systems, practical alerting and alerting on SLOs
- W3C: [Trace Context](https://www.w3.org/TR/trace-context/); OpenTelemetry: [semantic conventions for HTTP](https://opentelemetry.io/docs/specs/semconv/http/)
