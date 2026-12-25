---
title: Chapter 7 · KQL for production forensics
track: Observability and SRE
date: 2026-12-02
summary: A hands-on KQL course built around PulsePay's month-5 live outage. It covers the workspace-based Application Insights tables and their classic names, filtering, percentiles, joins and their traps, parsing, mv-expand, make-series, anomaly detection, top-nested, materialize, correlation by OperationId, the slowest dependency per operation, a "what changed" query, and the dashboards for leaders and on-call engineers, built in Azure Workbooks and Azure Managed Grafana.
---

It's 02:58 on a Saturday night. On one screen, a countdown runs to the biggest ticket sale of the year. On the other, traffic jumps to six times the normal rate. Beside the keyboard, a mug of tea is getting cold. After this page, you can go from "something is wrong" to "roll this back" with a few questions in **KQL**, step by step.

## Learning objectives

After reading this page, you'll be able to:

- Narrow a problem from the whole system to one request
- Filter, group and calculate percentiles in KQL
- Choose the right join kind and avoid wrong results
- Count correctly when your data is sampled
- Build dashboards for leaders and for on-call engineers

## In short

**KQL** (Kusto Query Language) is the language you use to ask questions about your data in Log Analytics. All of PulsePay's telemetry (logs and traces) is stored there. In a live outage, KQL makes a big difference. Without it, fifteen people guess. With it, three people read the answer on a screen.

At 3 AM, you use KQL as a **forensics funnel** (a search that starts wide and gets narrower). First ask "is it us, and how bad?". Then narrow to a service, then to a dependency (a system the service calls), then to a change.

Stop as soon as you know what to roll back. Every query here runs on the **workspace-based Application Insights tables** in `law-pulsepay-prod`:

| Workspace table (Log Analytics) | Classic name (Application Insights "Logs" blade) | One row is… |
|---|---|---|
| `AppRequests` | `requests` | a call that came into your service and that it handled (a server span) |
| `AppDependencies` | `dependencies` | a call that your service made to something else (a client span: HTTP, SQL, Cosmos DB, Service Bus, Redis) |
| `AppTraces` | `traces` | a log line |
| `AppExceptions` | `exceptions` | a recorded exception |

The column names are different too (`TimeGenerated` vs `timestamp`, `OperationId` vs `operation_Id`, `AppRoleName` vs `cloud_RoleName`, `DurationMs` vs `duration`, `Properties` vs `customDimensions`). The full list is in [the four tables](#sre-kql/h-the-four-tables-and-how-one-checkout-fills-them) below.

By the end you will be able to:

- Write the 33 queries in the [query library](#sre-kql/h-the-query-library), from a first count of failures to anomaly (unusual behaviour) detection and "what changed".
- Avoid the five traps that make KQL give wrong answers. They are sampling without `ItemCount` and the default `join` kind. Also time bins that are not complete, averages instead of percentiles, and outer spans that hide inner ones.
- Connect the requests, dependencies, traces and exceptions of one checkout by **`OperationId`** (the W3C trace ID). Find the slowest *leaf* dependency per operation (the slowest call that makes no further calls).
- Build PulsePay's two dashboards. The **exec board** (for leaders), in Azure Workbooks, answers "can merchants take money?". The **on-call board**, in Azure Managed Grafana (`amg-pulsepay`), answers "what do I do next?"

> 🔗 **Deep dive:** the Services track covers the basics of correlation IDs and a first set of war-room (live incident) queries. See [Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room) and [Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words).
> This chapter assumes you have read those, and goes much deeper. [Chapter 6](#sre-azure-monitor) explains how the telemetry gets *into* the workspace and what it costs. [Chapter 3](#sre-async-tracing) explains how traces cross queues.

## Words you need

| Word | Simple meaning |
|---|---|
| Telemetry | Data your services send about what they are doing |
| Log Analytics workspace | The Azure store that holds this data, in tables |
| Query | A question you ask the data |
| Row / column | One record / one field of a record |
| Span | One timed step inside a trace |
| `OperationId` | The trace ID. All rows of one request share it. |
| Dependency | A call from your service to something else |
| Percentile (p99) | 99 out of 100 requests are faster than this time |
| Sampling | Keeping only some of the data |
| Join | Combine rows from two tables that share a value |
| Time bin | A fixed slice of time, such as one minute |
| SLO | A target for how good a service must be |
| Error budget | How much failure the SLO still allows |
| Rollback | Going back to the previous version |
| Canary | A new version tested on a small part of the traffic |

## The 3:00 AM outage

Watch the questions in this story. Each answer tells the team what to ask next.

### Month 5, Saturday 02:58: the ticket sale

One of PulsePay's largest merchants sells festival tickets. Its biggest sale of the year opens at 03:00 UK time. This time suits customers in Asia, where it is mid-morning.

The merchant told PulsePay two weeks before. Manoj added more capacity to the `checkout-api` and `payments-svc` node pools (groups of servers) in advance. Kiran put the sale on the on-call calendar.

Nobody connected this with a quiet change from the evening before. At 23:30 on Friday, the fraud team released **`fraud-svc` 2.14.0**. One change was in how it loads fraud rules for each merchant.

Before, it read a saved rule set from Azure Managed Redis (a cache). Now, when the cache did not have the rules, it asked the Cosmos DB container `merchant-rules` directly, so rule changes would work immediately.

The query filtered on a property that was not the partition key (the field Cosmos DB uses to split the data). So it had to search many partitions. With Friday-night traffic, the canary (the new version on a small part of the traffic) looked perfect: p99 of 190 ms, zero errors.

A fraud-team engineer watched it for the full 30 minutes that the runbook (written steps) asked for, then released it to everyone.

At 02:58 the sale traffic arrived. It was about **six times** the normal Saturday-night rate. Almost all of it was from one large merchant whose rule set has more than 400 rules.

Kiran is awake anyway. She has the merchant's countdown page open on one screen and the on-call board on the other. A mug of tea is getting cold beside the keyboard.

At 02:59:30, half a minute before zero, the merchant's queue page is already full. On her second screen, the `fraud-svc` p99 line goes up very steeply. No alert has fired yet. She says, to nobody, "That's not right."

### 03:02: the page

At 03:02 the fast-burn alert from [Chapter 5](#sre-burn-rate) fired. The checkout availability SLO (99.9% over 30 days) was using its error budget at more than **14.4 times** the safe rate, over both the 1-hour and 5-minute windows.

**Anjali**, who was on call, got one page (urgent alert). In month 3 she got 400 Slack alerts a night. Now she gets one or two a week, so she answers this one in 40 seconds.

Five months earlier, PulsePay had a 45-minute blackout. Fifteen engineers on a call argued about which service was broken. This time the setup is different, and the difference is mostly KQL.

Anjali opens the on-call board in Grafana. She sees checkout success at 81% and falling, and pages Kiran as the second responder.

"I hope I didn't wake you," she writes.

"I've been watching it go up," Kiran answers at once.

Kiran opens the saved queries in `law-pulsepay-prod`. You join at 03:07, mostly to watch.

### 03:05 to 03:16: the funnel

The team ran these steps, query by query. Every query is in the [query library](#sre-kql/h-the-query-library) with an explanation.

1. **03:05, how bad, and where?** Run a first count of failures by service ([Query 1](#sre-kql/h-the-query-library)) and a `top-nested` breakdown ([Query 12](#sre-kql/h-the-query-library)). They show that `checkout-api` returns `504` and `502` on `POST /checkout/pay`.
   `payments-svc` is healthy. `fraud-svc` has no failed *requests*, but its p99 has jumped from 190 ms to over 2,000 ms.
2. **03:08, which dependency?** The query for the slowest dependency per operation ([Query 23](#sre-kql/h-the-query-library)) gives a clear answer. In 93% of slow checkouts, the slowest call is `checkout-api` → `fraud-svc`, and it reaches `checkout-api`'s 2-second timeout.
3. **03:10, the outer call hides the inner one.** The outer HTTP call to `fraud-svc` *contains* everything that `fraud-svc` does. The leaf-dependency query ([Query 24](#sre-kql/h-the-query-library)) shows where the time really goes: `fraud-svc` → Cosmos DB, with **`429`** (too many requests) result codes and more and more retries.
4. **03:12, what changed?** The "what changed" query ([Query 26](#sre-kql/h-the-query-library)) compares failures before and after 02:58 and finds the pattern: `AppVersion == "2.14.0"` on `fraud-svc`, `MerchantTier == "enterprise"`. The deployments query ([Query 28](#sre-kql/h-the-query-library)) shows that `fraud-svc` 2.14.0 was released at 23:30.
5. **03:14, decision.** Kiran acts as incident commander (the leader of the incident; [Chapter 8](#sre-incident-command) defines this role). She asks Manoj to roll `fraud-svc` back to 2.13.4 through the GitOps repository (the Git repository that controls what is deployed). Nobody argues: the proof is on one screen.
6. **03:22**, the rollback is complete. **03:27**, both burn-rate windows are back under 1.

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
    03.14 : Kiran decides to roll back
    03.22 : Rollback complete
    03.27 : Burn rate back under 1
```

*Eleven minutes from alert to cause, twenty-five to recovery. The blackout in week 1 took 45 minutes only to name the broken service.*

### Monday 10:00: "I couldn't tell if merchants could take money"

The outage used about a fifth of the month's checkout error budget (illustrative). This was mostly because the traffic spike made every failing minute count six times more. The festival merchant noticed, but its sale recovered within half an hour. Its account manager had an answer before the merchant asked.

The Monday review is short and blameless (it does not blame any person). The fraud-team engineer did exactly what the canary runbook asked. The problem was the canary itself.

Its traffic level and mix of merchants could not cause throttling (refusing requests) across partitions. The fixes go into the task list of [Chapter 9](#sre-postmortems-chaos).
They are canary checks that include load and a review of the Cosmos DB partition key (the [Databases track covers hot partitions](#db-cosmos-partitioning/h-8-kql-name-the-hot-key)). Also a rule loader that uses the cache first, with a short TTL (time to live).

The review also raises two complaints. They shape the second half of this chapter.

**Vikram**, the CTO, watched the incident channel from 03:15. "I scrolled Slack for 25 minutes and I couldn't tell whether merchants could take money. I don't want CPU graphs. I want one page that says yes or no, and how much budget we have left this month."

**Pankaj**, Head of Operations, has the opposite complaint. "Kiran found it in eleven minutes because Kiran knows KQL. At 3 AM I need Anjali to find it in eleven minutes too, and she shouldn't have to type."

**How much did Saturday cost? (illustrative worked example).**

- Say checkout normally gets about 5 requests a second at 3 AM on a Saturday. So the sale brought about 30 a second.
- From 02:58 to 03:27 is about 1,740 seconds, or about 52,000 checkouts.
- Failures went up to 19% and then down. The average was about 12% over that time: about 6,300 bad checkouts.
- The 30-day budget at 99.9% on 30 million checkouts is 30,000 bad ones.
- So Saturday used 6,300 ÷ 30,000 ≈ **21%**: the "fifth of the month's budget" above.

The same 25 minutes on a quiet Tuesday night would cost about a sixth as much. More traffic makes every failing minute more expensive.

So the month-5 results to deliver are:

1. A **query library** of saved, tested functions that anyone on call can run.
2. An **exec board** (Azure Workbooks) for Vikram and Divya: SLO status, error budget, money flowing, incidents.
3. An **on-call board** (Azure Managed Grafana) for Anjali: burn rates, the failure tree, slowest dependencies and recent changes on one screen.

> **Aha!** Month 5 was not fast because people were clever. It was fast because of three simple decisions made in months 1–4:
>
> - every service sends traces with W3C context, so `OperationId` connects everything;
> - every service sets `AppRoleName` and `AppVersion`, so "which service, which version" is one `summarize`;
> - the release pipeline writes a deployment row, so "what changed" is a query, not a Slack search.

## How it works under the hood

First you see how a query runs. Then the operators come one at a time.

> [!IMPORTANT]
> In sampled data, use `sum(ItemCount)` to count requests. `count()` only counts the rows that were kept.

### Kusto in one picture: an assembly line with a very good warehouse

Think of a KQL query as an **assembly line** (a factory line). Data moves from left to right through stations. The pipe character `|` separates them. Each station takes a table in and gives a table out.

- `where` removes rows.
- `project` removes columns.
- `extend` adds a new column.
- `summarize` turns many rows into a few.
- `join` brings in data from a second line.

Nothing goes backwards, and the order of the stations matters. For example, once `project` has removed a column, a later `where` can't ask for it.

Behind the line is a very good **warehouse**. Log Analytics uses the same engine as Azure Data Explorer. Data is stored in compressed, column-based blocks called **extents**. Each extent knows its time range and keeps an index of the words in its text columns. This gives three rules:

1. **Filter on time first.** The engine skips every extent whose time range is outside your `where TimeGenerated > ago(1h)`. A query without a time filter reads all the data you keep.
2. **Prefer `has` to `contains`.** `has` looks up whole words in the index. `contains` has to read every string. On a busy table, this can be the difference between seconds and a timeout.
3. **Make the data small early.** Every column and row you remove at the start is one the later stations never have to move.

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

*The engine first removes data by time, then by indexed words. Then many servers add up in parallel and combine the results. Your query should let it do all three.*

**In plain English:** KQL is a series of small steps. Each step takes a table and gives a smaller or richer table to the next. The engine is fast because it can skip most of the data, but only if you tell it which data to skip.

On a real assembly line, the factory fixes the order of stations. In KQL you choose it, and the engine only partly changes it for you. The optimiser (the part that plans the query) often moves a simple filter earlier for you.

But it cannot do this past every operator: a `join`, a `union` or a function call can stop it. Write the cheap filters first, so you never have to worry.

"Why does it take so long?" Anjali asks in a practice session. "I only want the last hour."

"Did you tell the query that?" Kiran asks.

**Worked example: why the time filter matters (illustrative).**

- `law-pulsepay-prod` keeps 30 days of interactive (quickly searchable) data in `AppTraces`.
- A query with `where TimeGenerated > ago(1h)` reads about 1 hour in 720 of the stored time.
- The engine skips the other 99.9% without opening it.
- Without the time filter, the same query reads all 720 hours.

Query 33 at the end of the library shows the effect. The version without a time filter timed out. The version with it took under two seconds.

> **Boundary check:** this skipping works only with the table's time column, `TimeGenerated`. A filter on another date, such as a `Properties.PaymentDate` that you added yourself, skips nothing. The engine checks it row by row after reading the data.

**Edge cases and exceptions:**

- **`has` matches whole words only.** `Message has "time"` does not match "timeout", because "time" is not a separate word there. Use `has "timeout"`, or `hasprefix "time"`, on purpose.
- **Very short words are not indexed.** The string-operators docs say the index covers words of three characters or more. A search for a two-character word has to read all the data.
- **`contains` is sometimes right.** When you search for a piece inside a word, such as part of an order ID, `has` cannot help. First filter strongly on time and service, so there is little to read.

> **Mini-challenge:** which of these returns the 504 log lines, and which is faster? (a) `AppTraces | where Message contains "504" | where TimeGenerated > ago(1h)` (b) `AppTraces | where TimeGenerated > ago(1h) | where Message has "504"`
>
> <details><summary>Answer</summary>
>
> Both can return them, but write (b). It filters on time first and uses the index for "504". (a) may read much more data. Also, `contains "504"` matches "15040" or "m_45042", so it can return lines that have nothing to do with a 504.
>
> </details>

### The four tables and how one checkout fills them

When a customer presses "Pay" on a merchant's checkout page, one **trace** starts. Its 32-character trace ID becomes the **`OperationId`** on every row that any service writes for that payment. Each span gets its own **`Id`**.

Each child span records its parent's `Id` as its **`ParentId`**. That is the whole model for connecting data. It comes from OpenTelemetry and W3C Trace Context, covered in [Chapter 2](#sre-otel).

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

*One checkout writes rows into all four tables. They share `OperationId` T, and `Id` and `ParentId` connect them into a tree.*

The same structure as an entity diagram (a picture of tables and their links):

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

*The link from `AppDependencies` to `AppRequests` is how a trace crosses from one service to another. The caller's dependency `Id` is the `ParentId` of the request in the called service.*

**The mapping from classic to workspace names.** Classic (non-workspace) Application Insights resources were retired on 29 February 2024. So `appi-pulsepay` is workspace-based, and its data is stored in `law-pulsepay-prod`. You can still open the **Logs** blade (page) of the Application Insights resource and query with the classic names; the service translates them.

Queries in the workspace, alert rules on the workspace, and Grafana's Azure Monitor data source use the workspace names. Choose one naming style for your query library and keep it. PulsePay uses workspace names everywhere.

| Classic column | Workspace column | Notes |
|---|---|---|
| `timestamp` | `TimeGenerated` | The time column every filter should hit first |
| `operation_Id` | `OperationId` | The W3C trace ID |
| `id` | `Id` | The span ID |
| `operation_ParentId` | `ParentId` | The parent span ID |
| `cloud_RoleName` | `AppRoleName` | Set from the OpenTelemetry `service.name` |
| `cloud_RoleInstance` | `AppRoleInstance` | The pod or instance |
| `application_Version` | `AppVersion` | Set from `service.version`; very important for "what changed" |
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

This mapping shows only the common columns. Check the current docs for the full list before you move a large query library.

> **Watch out!** `ResultCode` is a **string** (text) in both styles. `where ResultCode == 429` compares a string with a number and will not do what you want. Write `where ResultCode == "429"`, or convert it once with `toint(ResultCode)` in an `extend`.

**In plain English:** every row PulsePay stores belongs to one checkout. All rows of a checkout share one ID. Two more IDs on each row say who called whom. With these three, you can rebuild the path of any payment from four separate tables.

**The everyday comparison:** the tracking number of a parcel. Every depot that handles the parcel scans it, and each depot keeps its scans in its own system. The tracking number (`OperationId`) lets you bring them together.

"Received from depot X" (`ParentId`) tells you the order. But a parcel goes through depots one after another. A checkout calls `fraud-svc` and `payments-svc` from the same parent, so the path is a tree, not a line.

**Worked example: the rows that one slow checkout wrote** (IDs shortened, illustrative):

| Table | `Id` | `ParentId` | Who | What |
|---|---|---|---|---|
| `AppRequests` | A | (from the browser) | `checkout-api` | `POST /checkout/pay`, 504, 2,004 ms |
| `AppDependencies` | B | A | `checkout-api` | call to `fraud-svc`, 2,000 ms |
| `AppRequests` | C | B | `fraud-svc` | `POST /score`, 2,350 ms |
| `AppDependencies` | D | C | `fraud-svc` | Cosmos DB query, 429 |
| `AppExceptions` | (none) | A | `checkout-api` | `TaskCanceledException` |

Notice that row C is slower than row B. `checkout-api` stopped waiting at 2 seconds, but `fraud-svc` kept working. This is the "zombie work" (work that nobody waits for) that the [Design Patterns track warns about](#dp-resilience/h-pattern-timeout).

> **Boundary check:** the tree is only complete if context is passed on. A call that does not send `traceparent` starts a new `OperationId`. The tree splits in two, and no error appears anywhere. Query 17 finds these splits.

**Edge cases and exceptions:**

- **Clock differences.** Each service writes `TimeGenerated` from its own clock. A child can seem to start a few milliseconds before its parent. When the gaps are very small, order a trace by the tree (`ParentId`), not only by time.
- **Late rows.** The delay before data arrives is different for each service. So the last few minutes of a trace can be missing when you first query it. Run the query again before you decide a span "never happened".
- **Joining the wrong IDs.** The caller's dependency `Id` matches the called service's request `ParentId`, not its `Id`. Use `on $left.Id == $right.ParentId` when the column names are different.

### Event time and arrival time in log timelines

A log row has at least two useful times. `TimeGenerated` usually says when the event happened, according to its source. `ingestion_time()` says when the row became available to query.

The gap between them can be seconds or many minutes, for example when one node's agent falls behind. So during an incident, the earliest error you can see may not be the first error. A timeline built too soon can put a release before or after the wrong event.

This query shows the delay for each computer. The table name suits container logs, so change it for yours.

```kusto
ContainerLogV2
| where TimeGenerated > ago(1h)
| extend Delay = ingestion_time() - TimeGenerated
| summarize p95 = percentile(Delay, 95), LastRow = max(TimeGenerated) by Computer
```

Before you state a start time, check that all sources have caught up. Say "earliest seen so far" until they have. Remember that source clocks can be wrong, and some sources set `TimeGenerated` only on arrival.

Alert on large delays and on machines that go quiet. Run the same timeline query again in the review, and see whether the start moved. If it did, note which source was slow, and why. That tells you where to add a delay alert before the next incident.

### Sampling, `ItemCount` and why `count()` lies

PulsePay samples traces (keeps only some of them) to save money; that is the cost decision in [Chapter 2](#sre-otel). When the SDK or Collector keeps one request in ten, the kept row has **`ItemCount = 10`**. This means "I represent ten real requests".

If you write `count()`, you count rows, not requests. Your numbers are then wrong by the sampling ratio. It is worse if services sample at different rates: then the ratios between them are wrong too. For example, 100 kept rows can mean 100 requests in one service and 1,000 in another.

The rule:

- **For volumes, use `sum(ItemCount)`.**
- **For failure counts, use `sumif(ItemCount, Success == false)`.**

Percentiles do not use `ItemCount` by default; `percentilew(DurationMs, ItemCount, 99)` does. With fixed-rate head sampling, the two are close. Tail sampling keeps slow and failed traces more often. So with tail sampling, the version without weights looks *worse* than reality.

> **Interview tip:** if a candidate writes `count()` on `AppRequests` in a sampled system, ask what the number means. "Rows stored" is the honest answer. Strong candidates use `sum(ItemCount)` before you ask.

**In plain English:** PulsePay does not keep every request. Each kept row has a number that says how many real requests it represents. If you count rows, you count what was kept. If you add up `ItemCount`, you count what happened.

**The everyday comparison:** an opinion poll. The pollsters do not ask every voter. Each person who answers represents thousands, and the results are weighted.

It would be silly to read the raw count of answers as the election result. And tail sampling goes one step further than a poll: it keeps more failures on purpose.

So numbers without weights are not only rough; they look worse than the truth.

**Worked example: how wrong `count()` can be with tail sampling (illustrative).**

- In one hour, `checkout-api` handled 100,000 payments, and 1,900 failed.
- The Collector keeps every failure (`ItemCount` 1).
- It keeps 10% of the 98,100 successes (9,810 rows, `ItemCount` 10).

| Method | Failed | Total | Failure rate |
|---|---|---|---|
| `count()` | 1,900 | 1,900 + 9,810 = 11,710 | **16.2%** |
| `sum(ItemCount)` | 1,900 | 1,900 + 98,100 = 100,000 | **1.9%** |

The data is the same, but one result is about eight times bigger. One number means a bad night. The other means a SEV1 (the most serious incident).

"16% of our payments fail!" Amit says, and reaches for the phone.

"Which column did you add up?" Kiran asks.

"None. I counted the rows."

The phone goes back on the desk.

> **Boundary check:** `ItemCount` corrects counts for what sampling *removed on purpose*. It cannot bring back events that a head sampler never kept. A rare error that happens once an hour may simply not be in the data. That is why PulsePay's Collector keeps every error trace.

**Edge cases and exceptions:**

- **`ItemCount` is different from row to row** with adaptive or rate-limited sampling. Always add it up. Never multiply `count()` by a fixed ratio that you assumed.
- **Custom tables do not have it.** `Deployments_CL` and similar tables have no `ItemCount`. Use `count()` there, and never mix the two in one ratio.
- **`dcount()` does not use weights.** "Distinct merchants affected" counts only the merchants that appear in kept rows. This misses some quiet merchants. Treat it as a minimum.

> **Mini-challenge:** an engineer reports "fraud-svc failure rate went from 2% to 18% after the sampling change". Nothing else changed. What do you check first?
>
> <details><summary>Answer</summary>
>
> Check whether the query uses `count()`. A change from head sampling to tail sampling that keeps every error makes failures a much bigger share of the *stored rows*. Reality did not change. Run it again with `sum(ItemCount)`, and the 18% will probably fall back to about 2%.
>
> </details>

### Averages hide, percentiles show

Remember the lesson of [Chapter 4](#sre-slos): "average latency 120 ms" hid a p99 of 4 seconds. The many fast requests control `avg(DurationMs)`. It tells you nothing about the slow requests that your customers feel.

Use `percentile(DurationMs, 99)` for one percentile, or `percentiles(DurationMs, 50, 95, 99)` for several in one pass. The output columns are named `percentile_DurationMs_50` and so on. Percentiles in Kusto are estimates (the docs describe how accurate they are). This is fine for operations and not fine for billing.

**In plain English:** an average mixes the fast and the slow into one number that describes nobody. A percentile says "99% of requests were faster than this". That shows what the slowest customers really felt.

**The everyday comparison:** a river is 1 metre deep on average, so you try to walk across it. Then you're swimming in the 3-metre channel in the middle. And a river at least keeps the same depth from one minute to the next.

Latency doesn't, so you must calculate percentiles for each time bin, not once for the whole day.

**Worked example (illustrative).**

- 1,000 checkouts: 985 take 100 ms, and 15 take 4,000 ms.
- The average is (985 × 100 + 15 × 4,000) ÷ 1,000 = **158.5 ms**. It looks "fast".
- The p99 is **4,000 ms**, because the 15 slow requests are more than 1% of the total.

One customer in 67 waited four seconds, and the average hid every one of them.

> **Boundary check:** percentiles describe how values are spread; you cannot add them up. You cannot average hourly p99s to get a daily p99. You cannot combine per-service p99s into an end-to-end p99. Calculate again from the raw rows, or from histograms (counts per range) made for this ([Chapter 4](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries)).

**Edge cases and exceptions:**

- **Very small bins.** The p99 of 20 requests is just the slowest one. On a quiet night, make the bin wider, or show the count next to the percentile.
- **Mixed operations.** In a p99 over `POST /checkout/pay` and a health probe (a test request) together, the many probe requests control the result. Filter to one operation first.

> **Mini-challenge:** Vikram asks for "this month's p99", and an analyst averages the 30 daily p99 values. What is wrong, and how do you fix it?
>
> <details><summary>Answer</summary>
>
> An average of percentiles is not a percentile. It gives too little weight to the busy days, when the slow requests were worst. Calculate `percentilew(DurationMs, ItemCount, 99)` over the whole month in one pass. Better, report the SLI (the measure behind the SLO), such as "percentage of checkouts under 800 ms". That one does add up across days.
>
> </details>

### Joins: the kinds and the traps

A `join` matches rows of the left table with rows of the right table, using one or more key columns. KQL has nine kinds. This is what each one does, with a checkout request on the left and its dependencies on the right:

| Kind | Keeps | Typical forensic use |
|---|---|---|
| `innerunique` (**the default**) | First removes duplicate keys on the **left** side, then does an inner join | Rarely what you want with telemetry; see the trap below |
| `inner` | Every matching pair | Requests with their dependencies |
| `leftouter` | All left rows, matched right columns or nulls | Requests, with dependency details where present |
| `rightouter` | All right rows | Rarely used; swap the sides instead |
| `fullouter` | Everything from both | Reconciling two sources |
| `leftsemi` | Left rows that have a match (left columns only) | "Requests that called Cosmos DB" |
| `rightsemi` | Right rows that have a match | "Dependencies belonging to slow requests" |
| `leftanti` | Left rows with **no** match | "Requests with no dependency data" (broken context passing) |
| `rightanti` | Right rows with no match | "Exceptions with no parent request" (orphans: rows with no parent) |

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

*Always write the join kind. Then make the left side small, filter both sides on time, and use `project` before joining.*

"Nine kinds," Anjali says. "Which one do I learn first?"

"`inner`," Kiran says. "And you always type it. If you don't, you get another one, and nobody tells you."

There are five traps. PulsePay hit all of them in the practice sessions of month 5:

1. **The default kind removes duplicates.** `innerunique` keeps only one left row per key, chosen at random. In `AppDependencies | join (AppRequests) on OperationId`, the left side is dependencies, with many rows per operation. The join silently removes all but one. Your dependency counts become about ten times smaller, and there is no error. Always write `kind=inner` (or the kind you mean).
2. **One side has no time filter.** The `where TimeGenerated > ago(1h)` on the left does not apply to the subquery on the right. Without its own filter, the right side reads all the data you keep.
3. **The big table is on the left.** The engine is fastest with the smaller table on the left. Put the 300 slow requests on the left, not the 3 million dependencies.
4. **Same column names on both sides.** A column that exists on both sides comes back from the right with a `1` at the end (`DurationMs1`, `AppRoleName1`). Rename with `project` inside each side, so the result is easy to read.
5. **Keys with a different type or letter case** match nothing. Make them the same in an `extend` first.

Some joins are between two big tables on a key with very many different values, such as `OperationId`. The `hint.strategy=shuffle` hint can spread this work across servers. Try it when a correct join is slow; do not add it everywhere.

> **Watch out!** `lookup` is not a cheaper `join` for everything. It is made for a big fact table (events) on the left and a **small** dimension table on the right. That is reference data, such as service owners or merchant tiers. Its default kind is `leftouter`. Use it for that and nothing else.

**In plain English:** a join pairs rows from two tables that share a key. The kind of join decides what happens to rows without a partner, and to keys with many partners. With the wrong kind, KQL gives you a wrong number that looks right.

**The everyday comparison:** placing wedding guests from a reply list onto a seating plan. An inner join seats only guests who are on both lists. A left anti join lists the guests who replied but have no seat.

`innerunique` is like a helper who finds three guests with the same family name, seats one, and sends the other two home without telling anyone. But at a wedding you'd see two sad people leave. KQL drops the rows with no sign at all.

> **Boundary check:** a join can only match what both sides contain. Suppose the right side's time filter is narrower than the left's. Operations at the edge of the time window then lose their partners. A `leftanti` query reports "broken context passing" when it is really only the time limit. Give the right side a slightly wider window, such as five minutes on each side.

**Edge cases and exceptions:**

- **Different key names.** Use `join kind=inner (...) on $left.Id == $right.ParentId`. Writing `on Id` would compare the wrong columns.
- **Many-to-many growth.** Joining 3,000 slow requests to every dependency *and* every log line of the same operation creates a huge number of rows. Summarise one side before the join.
- **Empty keys.** Rows with an empty `OperationId` (from callers that record no telemetry) all have the same "key" and can all match each other. Filter `isnotempty(OperationId)` first.

> **Mini-challenge:** you swap the sides of Query 15. The slow `AppRequests` are now on the left and `AppDependencies` on the right. You still do not write the kind. Is the count right now?
>
> <details><summary>Answer</summary>
>
> Yes, but only by luck. `innerunique` removes duplicates on the left side. There is one request row per `OperationId` for `checkout-api`'s payment endpoint, so nothing is lost. But the query is correct only because of the current shape of the data. Next month someone adds a second request row per operation (a retry), and the query breaks with no error. Write `kind=inner` anyway.
>
> </details>

### Time series: `make-series` and anomaly detection

`summarize ... by bin(TimeGenerated, 5m)` gives **one row per time bin**. A bin with no data does not appear at all. That is fine for a chart but bad for maths: a missing bin is not zero, it is just not there.

**`make-series`** gives **one row per series** (a line of values over time). It has a list (array) of values, one per bin. Empty bins get a default value (0 unless you choose another). The syntax is:

```kusto
make-series [kind=nonempty] Aggregation [default = DefaultValue]
    on AxisColumn from Start to End step Step
    [by GroupingColumns]
```

Once you have these arrays, the `series_*` functions can work on them. The most important one for forensics is **`series_decompose_anomalies()`**. It splits each series into three parts:

- **seasonality** (the shape that repeats each day or week: PulsePay's lunchtime and evening peaks);
- **trend** (the slow movement up or down);
- **residual** (what is left).

Then it marks the unusual residual points, using a Tukey-fence test (a standard test for values far outside the normal range). The signature (the form of the function), from the Kusto docs, is:

```kusto
series_decompose_anomalies(Series,
    [Threshold = 1.5,
     Seasonality = -1,         // -1 auto-detects, 0 means none, or a number of bins
     Trend = 'avg',            // 'avg', 'linefit' or 'none'
     Test_points = 0,
     AD_method = 'ctukey',     // 'ctukey' or 'tukey'
     Seasonality_threshold = 0.6])
```

It returns three arrays:

- **`ad_flag`**: +1 for an unusually high value, −1 for unusually low, 0 for normal.
- **`ad_score`**: how far from normal the point is.
- **`baseline`**: what the model expected.

A higher `Threshold` gives fewer, stronger anomalies.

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

*Seasonality plus trend makes the baseline. The residual is tested for unusual values. A spike that looks like last Saturday at 3 AM is not marked; a spike that does not, is marked.*

Two warnings:

- The engine can learn a weekly pattern only if the series covers a few weeks. With one-hour bins, 14 days gives two weekly cycles. That is the practical minimum.
- The **last bin is usually not complete**. If `to now()` includes the current hour, which is only half done, it looks like a sudden drop. End the series at `bin(now(), 1h)` (the `to` value is not included), so only complete bins are scored.

> **Aha!** Anomaly detection does not replace SLO alerts. Burn-rate alerts ([Chapter 5](#sre-burn-rate)) say that customers are being harmed *now*. Anomaly detection says that something is *unusual* and may cause harm later. Month 3's slow 2% leak, which ran for three days, is an example.

**In plain English:** `summarize by bin()` gives rows only for the moments when something happened. `make-series` gives a full timeline with every slot filled, which maths over time needs. Anomaly detection then asks "is this slot unusual compared with the usual shape?"

**The everyday comparison:** a train board that just removes cancelled trains looks clean but misleads you. A board that shows "Cancelled" in the slot tells the truth. `make-series` shows the slot.

But a cancelled train is a fact. An empty bin may mean "no failures" or "no data arrived", and `default = 0` cannot tell these apart. For counts this is usually fine; for latency (delay) it is not. For example, an hour with 0 failures is good news, but a p99 of 0 ms is nonsense.

**Worked example: the bin that is not complete (illustrative).**

- At 03:20, an hourly series that ends at `now()` includes the 03:00 bin with only 20 minutes of data.
- Say the hour normally has 600 failures. The partial bin shows about 200.
- The anomaly test sees a two-thirds "drop" and marks it as unusually low.

End the series at `bin(now(), 1h)`, and the 03:00 bin is left out until it is complete.

> **Boundary check:** anomaly detection says "unusual", not "bad". A planned ticket sale is an anomaly. A real incident that happens every Saturday at 3 AM becomes part of the baseline, and is no longer marked. Keep SLO burn-rate alerts for paging (waking people). Use anomalies for tickets and investigation.

**Edge cases and exceptions:**

- **Time zones.** `TimeGenerated` is in UTC. PulsePay's daily peak moves by an hour in UTC when the UK clocks change. This can look unusual for a few days after each change.
- **Series that are mostly zero.** For a service that fails three times a week, the residual is zeros with a few ones. Every failure looks unusual. Group into bigger time periods, or skip such series.
- **One-time events in the learning period.** The month-5 sale stays in the baseline for the next two weeks. It can hide a smaller spike at the same hour. Remove known events, or raise the threshold for those days.

> **Mini-challenge:** you run Query 19 at 14:05 with `to now()` instead of `to bin(now(), grain)`. What will the last point of the chart show, and why?
>
> <details><summary>Answer</summary>
>
> A sudden drop. The 14:00 bin has only five minutes of failures, so it looks about twelve times smaller than a normal hour. Only the query is wrong.
>
> </details>

### `let`, `materialize()` and query shape

`let` gives a name to a value, a table expression (a query result) or a function, for use later in the query. It makes queries easy to read and easy to change with parameters:

```kusto
let window = 30m;
let slowMs = 800;
let checkout = AppRequests | where TimeGenerated > ago(window) | where AppRoleName == "checkout-api";
```

A `let` that names a **table expression is not saved**. If you use `checkout` three times, the engine may run it three times. **`materialize()`** runs it once and uses the result again inside the same query.

Use it when you refer to a filtered base set more than once. Keep that set small, because it is held in memory (the docs give the limit).

**In plain English:** `let` gives a name to something you will use again. `materialize()` makes sure a named table is calculated once, not each time you mention it.

**The everyday comparison:** a cook chops the onions once into a bowl, then uses the bowl for three dishes. Without the bowl, you chop onions three times. The bowl has a size, though. `materialize()` keeps its result in memory, so it works only for small, filtered sets.

"Then I'll put all 30 days into the bowl," Amit says.

"It's a bowl," Kiran says, "not a swimming pool."

> **Boundary check:** `materialize()` saves work only inside one query. It does not save results between queries or between dashboard panels. For example, six tiles with the same base set still calculate it six times. For that, use a saved function and data that is already summarised.

**Edge cases and exceptions:**

- **Single values need `toscalar()`.** `let threshold = AppRequests | summarize percentile(DurationMs, 99);` is a table, not a number. Wrap it: `let threshold = toscalar(...)`.
- **A `let` that you use once** gets nothing from `materialize()` and costs memory. Use it only for sets that you refer to two or more times.

### The forensics funnel

All the ideas above combine into a series of questions. Each step's query takes a few seconds and makes the next one narrower.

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

*Six questions, each answered by one saved query. You stop as soon as you can mitigate (reduce the harm). The root cause can wait for the postmortem (the review after the incident).*

The funnel finds the **mitigation**, not the root cause.

"But *why* is Cosmos DB throttling?" you ask at 03:12.

"That's a question for Monday," Kiran says. "Tonight I only need to know that rolling back `fraud-svc` stops it."

**In plain English:** the funnel is a fixed order of questions. It goes from "something is wrong" to "roll back this". Each question has a saved query, so nobody has to think up the next step under pressure.

**The everyday comparison:** a family doctor finding the cause of an illness. Is it serious? Which body system?

Which organ? What changed recently? Then one test to confirm.

Good doctors do not order every test at once. But a doctor can wait for results. At 3 AM you stop at the first safe treatment (a rollback, or a switch to a backup) and leave the full diagnosis for the day.

> **Boundary check:** the funnel sees only what PulsePay's telemetry sees. In month 6 the cause was inside acquirer 1 (an outside card company). So the "which leaf" step pointed at the acquirer call and stopped there. That was enough to fail over (switch to another acquirer), but no query could say *why* the acquirer was slow.

**Edge cases and exceptions:**

- **Nothing changed.** Deployments and the Activity log may be empty. Then the change is traffic (Saturday's sale), a dependency (month 6's acquirer) or time (a certificate or a quota). Check traffic volume by merchant before anything else.
- **Two causes at once.** The failure tree shows two big branches. Split the work: one theory per person, each with a time limit, as [Chapter 8](#sre-incident-command/h-the-four-roles) describes.
- **The telemetry itself is broken.** If `AppRequests` stops arriving, the funnel shows "no failures". Check how fresh the data is (`max(TimeGenerated)`) before you trust a quiet screen.

> **Mini-challenge:** on payday in month 6, scheme B (a card network) was failing on acquirer 1. Which funnel step gives Amit the answer, and which query?
>
> <details><summary>Answer</summary>
>
> Step 4, "which leaf?". The leaf dependency is `payments-svc`'s call to acquirer 1. Query 31, split by scheme and acquirer, shows scheme B failing there and healthy on acquirer 2. Step 5 ("what changed?") finds nothing on PulsePay's side. That is also proof that the cause is outside.
>
> </details>

### A join can count one amount twice

A join returns one row for **each matching pair**. If one order has two payment rows, the order appears twice. A sum of order amounts then counts it twice. The query runs without any error.

**An everyday example:** you staple a copy of one receipt to each of its two card slips. If you add up the receipts, you count the shopping twice.

The same trap exists in SQL and KQL. This table shows one order with two payments, in illustrative data.

| Order | Order amount | Payment |
|---|---|---|
| A100 | 80 | 30 |
| A100 | 80 | 50 |

The sum of order amounts says 160. The truth is 80.

To find it, count rows before and after the join. If the number grew, one side has several rows for a key. Then list the keys that appear more than once.

To fix it, make the many side into one row per order **before** joining. This SQL adds up payments first.

```sql
SELECT o.OrderId, o.Amount, p.Paid
FROM Orders AS o
LEFT JOIN (
    SELECT OrderId, SUM(Amount) AS Paid
    FROM Payments
    GROUP BY OrderId
) AS p ON p.OrderId = o.OrderId;
```

In KQL, do the same with `summarize` by the key before `join`, and write `kind=inner` or `kind=leftouter`. A plain KQL `join` is `innerunique`: it keeps only one left row for each key, so rows can vanish. If you only need to know whether a payment exists, use `EXISTS` in SQL or `leftsemi` in KQL.

**The mistake people make:** adding `DISTINCT` to the sum. Two different orders can both cost 80, and one of them disappears.

## Boundaries, trade-offs and anti-patterns

KQL can answer nearly every question about your data. That's why people also use it in the wrong places.

> [!CAUTION]
> The default join kind is `innerunique`. It can give wrong numbers without any error.

### When to use it

- **Live forensics.** "Which service, operation, dependency and version" is exactly what KQL over the four App tables answers fastest.
- **Questions about things with very many values.** `MerchantId` as a Prometheus label made PulsePay's series count grow enormously in week 1. As a value in `Properties`, read with KQL when needed, it does no harm.
- **Joining signals.** Requests with dependencies, exceptions with log lines, application telemetry with the Azure Activity log. Metrics stores cannot join on a trace ID.
- **Finding anomalies and slow leaks.** `make-series` with `series_decompose_anomalies()` finds slow changes that never cross an alert limit.
- **Dashboards that need business details:** success by card scheme, by merchant tier, by acquirer.

### When NOT to use it

- **Not for frequent alerts on simple numbers.** A log search alert can run a KQL query every minute over `AppRequests`. It costs more and fires later than a metric alert or a Prometheus rule.
  For "p99 over 800 ms for 5 minutes", use metrics ([Chapter 5](#sre-burn-rate) shows both). Use KQL alerts when you need a join, a parse or a business detail.
- **Not as a reason for 100% sampling.** "We need every row or the queries are wrong" is false once you use `sum(ItemCount)`. Keeping everything so that KQL feels complete is how the large trace bill of week 3 happened ([Chapter 2](#sre-otel)).
- **Not instead of structured telemetry** (data stored in named fields). Forensics built on `parse` over free text break silently when a log format changes. Put fields in `Properties`. Keep `parse` for services that you have not fixed yet.
- **Not for dashboards that only look impressive.** A wall of 40 KQL tiles that nobody reads costs query time at every refresh. If a tile cannot change a decision, delete it. The exec board in this chapter has six tiles.
- **Not to prove 99.999%.** You cannot honestly measure five nines from sampled telemetry over 30 days. PulsePay does not need it (Vikram's sales team learned that in [Chapter 4](#sre-slos)). KQL will print `99.9993` with no problem; that does not make it true.
- **Not on Basic or Auxiliary tables for live work.** The cheaper table plans charge for each query and support fewer query features (check the current docs for which operators work).
  Moving a table to **Auxiliary / Lake stops its alerts**. This is how PulsePay lost an alert in month 4 ([Chapter 6](#sre-azure-monitor)). The four App tables stay on the **Analytics** plan.

### Hard boundaries and costs

"My query ran into a limit," an engineer says. "How do I raise it?"

"How many rows did you want to read at 3 AM?" Kiran asks.

| Boundary | What it means for you |
|---|---|
| Query result size | The portal and API limit the rows and bytes a query returns (check the current docs for the limits). A forensic query should return tens of rows, not hundreds of thousands. |
| Query timeout | Long queries are cancelled. Filter on time first, summarise before joining, and split very long time ranges. |
| Ingestion latency | Telemetry usually arrives within a few minutes, not seconds. The last few minutes of any chart are not complete. On the on-call board, shade them or remove them. |
| `materialize()` size | Saved results are held in memory during the query. Filter them and keep only needed columns. |
| `make-series` array size | At most 2^20 values per series. Fourteen days of 1-minute bins is about 20,000, so you're far from it; 90 days of 1-second bins is not. |
| `percentile()` accuracy | These are estimates, accurate enough for operations. Do not use them for SLA reports in a contract. Those should use checked data that is already summarised. |
| Sampled data | Counts need `ItemCount`. Head sampling can miss rare events completely. Tail sampling keeps errors and slow traces ([Chapter 2](#sre-otel)). |
| Cross-resource queries | `workspace("...")` and `app("...")` work, but they are slower and need extra permissions. Prefer one workspace per environment ([Ops baseline](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team)). |
| Query cost | Basic and Auxiliary queries are charged by the data they read. Analytics queries still use shared capacity at every dashboard refresh. Seema reviews the refresh intervals. |

> **War story:** *The query that created its own bill.* A team correctly moved very detailed traces to the Basic plan. Then they put a dashboard tile on it that ran a 30-day `contains` search every five minutes. Within a month, the query charges were bigger than the savings on ingestion. **Lesson:** tables that are cheap to store are expensive to query often. Put dashboards on Analytics tables or on summarised data.

## Templates, formulas and queries

These are queries you can copy and change. They follow the same search path, from wide to narrow.

### The query library

These are PulsePay's saved queries, in the order of the forensics funnel. Each runs on `law-pulsepay-prod` with workspace table names. Where the classic style is different in an important way, this is noted. The durations, counts and names in the result descriptions come from a replay of month 5 and are illustrative.

Rules used in all queries:

- The operation name of `checkout-api`'s payment endpoint is `POST /checkout/pay`.
- PulsePay's services put their own properties in `Properties`: `MerchantId`, `MerchantTier`, `CardScheme`, `Acquirer`, and on `fraud-svc` a JSON array `RulesFired`.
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

**What it does.** It counts real requests (not stored rows) and failures for the three services on the payment path, in five-minute groups. `bin(TimeGenerated, 5m)` rounds each time down to the start of its five minutes, so `summarize ... by bin(...)` groups them.

`100.0` (not `100`) makes the division use decimals. Whole-number division would give 0 for anything under 100%.

**What it showed at 03:05.** `checkout-api` had 19% failures, and rising. `payments-svc` and `fraud-svc` were at 0%. This is the first clue that `fraud-svc` is slow, not failing. Its requests succeed in the end, but the caller has already stopped waiting.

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

**What it does.** `project` keeps only the columns you name, in that order, and drops the rest. `take 20` cheaply returns any 20 rows; after `order by`, it returns the newest 20. Use this to *look* at real failures before you summarise them, because summaries hide surprises.

**What it showed.** All 20 had `DurationMs` between 2,000 and 2,010. This is the sign of a timeout set to 2 seconds. Twelve were `504`, eight were `502`. The instance and version columns were evenly spread, so it was not one bad pod.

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

**What it does.** `percentiles()` calculates several percentiles in one pass. It makes one column per percentile with automatic names. `project-rename` gives them names that people can read. `render timechart` draws them over time in the portal.

**What it showed.** `fraud-svc`'s p50 rose only a little, from 40 ms to 300 ms. Its p99 went from 190 ms to over 2,000 ms at 02:59. When the slow end grows much more than the middle, usually only *some* requests take a slow path.

Here, these were large merchants with big rule sets that were not in the cache. The whole service was not slow.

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

**What it does.** `percentile()` counts each stored row as one event. `percentilew()` gives each row a weight of `ItemCount`, so a row that represents ten requests counts ten times. Comparing `StoredRows` with `RealRequests` shows the real sampling ratio.

**Why it matters.** PulsePay's Collector uses tail sampling. It keeps all errors and slow traces and 10% of the rest ([Chapter 2](#sre-otel)). So the p99 without weights looks worse than reality.

In the replay it was 2,004 ms without weights and 1,620 ms with weights. Both broke the SLO. On a quieter day, the difference can decide whether you page someone.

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

**What it does.** It calculates the checkout SLI as [Chapter 4](#sre-slos) defines it. A good event is a request that **succeeded and** finished in under 800 ms. `let slowMs = 800;` gives the limit a name, so you change it in one place.

**Formula:** `GoodPct = 100 × Good / Total`. Against a 99.9% SLO, any five-minute group under 99.9 is using error budget. A group at 81% uses it about 190 times faster than the safe rate (`(100 − 81) / (100 − 99.9) = 190`).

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

**What it does.** It summarises every outgoing call by caller, type and target, with the slowest first.

**What it showed.** Top row: `fraud-svc` → `cosmos-pulsepay-fraud.documents.azure.com`, p95 1,740 ms, 31% "failed". Second row: `checkout-api` → `fraud-svc`, p95 2,000 ms. The first row is the cause; the second is the symptom. Query 24 shows a regular way to separate them.

> **Watch out!** Whether a Cosmos DB `429` counts as `Success == false` depends on the SDK and the instrumentation (the code that records telemetry). For dependencies, check `ResultCode` as well as `Success`.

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

**What it does.** `ProblemId` groups exceptions with the same type and the same place in the code, so 10,000 identical timeouts become one row. `take_any()` picks one example message. `FirstSeen` tells you whether the problem is new.

**What it showed.** `checkout-api`: `TaskCanceledException` from the HTTP client that calls `fraud-svc`, first seen at 02:59. `fraud-svc`: `CosmosHttpResponseError` with status 429, first seen at 02:58. Neither of them existed the Saturday before.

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

**What it does.** `SeverityLevel` goes from 0 (verbose) through 1 (information), 2 (warning) and 3 (error) to 4 (critical). `>= 3` keeps errors and critical lines. It is the KQL form of `tail -f | grep ERROR`, with the trace ID, so you can open the full operation.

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

**What it does.** `parse` compares the message with a pattern made of fixed text and column names. `*` skips anything. A column with a type (`RuleCount:int`) is converted as it is taken out. The last column (`CacheResult`) takes the rest of the string. `startswith` before `parse` keeps the work small.

**What it showed.** `cache=miss`: p95 1,690 ms, average 388 rules. `cache=hit`: p95 35 ms. The slow path is a cache miss on a big rule set.

> **Watch out!** If a row does not match the pattern, `parse` keeps the row and leaves the new columns empty. This silently makes averages wrong. Use **`parse-where`** when you want rows that do not match to be removed, and check how many you removed.

#### Query 10 · extract: one field with a regular expression

```kusto
AppTraces
| where TimeGenerated > ago(1h)
| where AppRoleName == "fraud-svc" and Message has "merchant="
| extend MerchantId = extract(@"merchant=(m_\d+)", 1, Message)
| summarize Lines = count() by MerchantId
| top 5 by Lines desc
```

**What it does.** `extract(regex, captureGroup, text)` returns one captured part of a regular expression (a text pattern). It is useful when you need one field and the line format changes. `@"..."` is a verbatim string (taken exactly as written), so backslashes need no escaping.

`has "merchant="` uses the word index to remove most rows before the regex runs.

**What it showed.** One merchant ID had 88% of the lines: the festival merchant.

#### Query 11 · parse_json and Properties

`payments-svc` writes a JSON body as its log message for acquirer calls. Every App table also has a `Properties` column that is already dynamic (structured JSON).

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

**What it does.** `parse_json()` turns a JSON string into a `dynamic` value that you can read with dots. Values taken from a `dynamic` are still `dynamic`. So wrap them in `tostring()`, `toint()` or `todouble()` before you group or calculate. `Properties` does not need `parse_json()`, because it is already dynamic.

**Two traps.** Keys that contain dots need brackets: `Properties["pulsepay.merchant.tier"]`. And a property that *looks* like a JSON array is usually a **string**. `parse_json(tostring(Properties.RulesFired))` turns it back into an array (Query 13).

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

**What it does.** `top-nested` builds a tree: the top 3 services by failures, the top 3 operations inside each, and the top 3 result codes inside those. `with others` adds a row for everything outside the top N.

This shows whether the top items explain most of the problem. The number columns are named `aggregated_AppRoleName` and so on.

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

**What it does.** `mv-expand` turns one row with an array into one row **per array item**, and copies the other columns. `to typeof(string)` gives the new column the correct type. After this, you can group and time each rule.

**What it showed.** The ten slowest rules were all custom rules of one merchant (`custom_*`), each loaded from Cosmos DB on a cache miss. The built-in rules had not changed.

> **Watch out!** `mv-expand` creates many rows. A 400-item array on a million requests makes 400 million rows. Filter strongly **before** you expand. Use the `limit` option of `mv-expand` when you only need the first few items.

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

**What it does.** `Details` holds the chain of exceptions, each with a parsed stack (the list of code calls). Two `mv-expand` steps open the chain, then the frames (entries). Filtering on a low `level` keeps the frames closest to the point where the error was thrown.

The inner property names (`parsedStack`, `method`, `level`) are **shape only — check the current docs**. Also check one real row before you depend on them, because they depend on the SDK and language.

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

**What it does.** Nothing useful, and that is the point. With no `kind=`, the join is `innerunique`: it keeps **one** random dependency per `OperationId`. In the replay it reported 2,940 dependency calls for slow checkouts.

The true number (Query 16) was 41,200, and nothing warned anyone. PulsePay's library now requires every `join` to state its kind.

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

**What it does.** The small set (slow checkouts) is on the left. The large set (all dependencies in the time window) is on the right, with **its own time filter**. Both sides `project` only what is needed and rename columns, so no names clash.

`OperationId` is the trace ID. So the right side includes dependencies made by *every* service in the trace, not only `checkout-api`.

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

**What it does.** `leftanti` returns left rows with **no** match on the right. A checkout payment always calls `fraud-svc` and `payments-svc`. So a payment request with no dependency rows means broken instrumentation or broken context passing. PulsePay runs this every week. In month 1 it found the gap that [Chapter 3](#sre-async-tracing) fixed.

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

**What it does.** `datatable` creates a small table inside the query. `lookup` adds its columns to each matching row, and keeps rows that do not match. The owner column turns "`fraud-svc` is slow" into "page the Fraud team's on-call". In production, keep the owners table in a saved function, not copied into every query.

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

**What it does.** One row with one array of 336 hourly values, with zero where nothing failed. `from bin(ago(lookback), grain)` starts the first bin exactly on the hour. `to bin(now(), grain)` stops before the current hour, which is not complete.

**Missing values.** `default = 0` is right for counts. For latency, an empty bin is not zero. Use `default = double(null)` and a `series_fill_*` function before any maths (Query 21).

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

1. `make-series ... by AppRoleName` builds one 14-day hourly series for each service.
2. `series_decompose_anomalies(Failed, 2.5, -1, 'linefit')`: threshold 2.5 (stricter than the default 1.5), the repeating pattern found automatically, and a straight-line trend. Its three arrays go into `Flag`, `Score` and `Baseline`.
3. `mv-expand` over several columns expands them **side by side**: one row per hour.
4. The `where` keeps only unusually high values from the last day.

**What it showed** on the Monday after: the Saturday spike. It also showed an anomaly that nobody had noticed: `payout-worker`, every evening since Wednesday, with 30–40 extra failures an hour against a normal level of 5. It became a ticket, not a page: a change to the retry policy.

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

**What it does.** It builds a p95 latency series for every pair of caller and target. It fills gaps with values on a straight line (zero latency has no meaning). It marks pairs that had at least one unusually high point in the last 24 hours.

`array_slice(Flag, -24, -1)` takes the last 24 items. `array_index_of(..., 1)` finds the first `1`.

**Why it is useful.** Run it every day. It finds a dependency that is slowly getting slower *before* it breaks an SLO.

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

**What it does.** `materialize()` calculates the filtered `fraud-svc` set once, and the three breakdowns use it again. Without it, the engine may read `AppRequests` three times. `strcat()` labels each row with the dimension (the property) it came from. So the combined result reads as one ordered list.

**What it showed.** `version 2.14.0`: 41% slow. `tier enterprise`: 63% slow. Every instance: 30–33% slow (so it is not a bad pod). Two values stand out, and they point to the same change.

> **Mini-challenge:** the three parts of the `union` repeat the same aggregation. Rewrite the query so the aggregation appears only once, without `union`.
>
> <details><summary>Answer</summary>
>
> Build an array of labelled values per row and expand it:
> `base | extend Dims = pack_array(strcat("version ", AppVersion), strcat("tier ", Tier), strcat("instance ", AppRoleInstance)) | mv-expand Dimension = Dims to typeof(string) | summarize Total = sum(ItemCount), Slow = sumif(ItemCount, DurationMs > 800) by Dimension`.
>
> Each request now appears three times, once per dimension, so the totals per dimension are still correct. The query is shorter and has one place to change the limit. The cost is that `mv-expand` makes three times more rows. So it is only worth it after the base set is filtered and small, which is exactly what `materialize()` gave you.
>
> </details>

**Speed rules that PulsePay's library follows:**

1. **Time filter first, on `TimeGenerated`,** in every subquery and on both sides of every join.
2. **`has` before `contains`,** and `==` before `=~` (comparing without letter case is slower). Use `has_any` for a list of words.
3. **Filter on `AppRoleName` and `Name` early.** They are short strings that repeat a lot, so they compress and filter well.
4. **`project` before `join` and `mv-expand`,** so you move only the columns you need.
5. **Summarise before joining** where you can: join two summaries, not two raw tables.
6. **`materialize()` anything you use twice.**
7. **Never use `search *`** in a saved query. It reads every column of every table.
8. **Use `parse` and regular expressions last,** after the cheap filters have made the rows fewer.
9. **Return small results.** A forensic query that returns 50,000 rows has not finished asking its question.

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

**What it does.** For each slow checkout, `arg_max(DepMs, ...)` keeps the row of its **single slowest dependency**, with the named columns. Then the second `summarize` asks two things over all slow checkouts. Which dependency is most often the slowest one? What share of the request time does it take?

**What it showed at 03:08.** `checkout-api` → `fraud-svc` was the slowest dependency in 93% of slow checkouts. It took a median (middle value) of 99% of the request time. This is a strong sign. But it is an *outer* span: the call to `fraud-svc` contains everything `fraud-svc` did.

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

**What it does.** A dependency span is a **leaf** if no other span names it as its parent. The call from `checkout-api` to `fraud-svc` has a child (the `fraud-svc` request), so it is removed. The calls from `fraud-svc` to Cosmos DB have no children, so they stay.

What is left shows where time is really spent, not where it only passes through.

**What it showed at 03:10.** `fraud-svc` → `cosmos-pulsepay-fraud.documents.azure.com`: p95 1,700 ms, with thousands of `429` results. Each rule load was retrying while being throttled. That is the cause.

> **Aha!** "Slowest dependency" finds the *door* that the time went through. "Slowest leaf" finds the *room* where the time was spent. In a system with 40 services, you almost always want the room.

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

**What it does.** `union` puts the four tables one after another. `withsource = Source` adds a column that says which table each row came from. Columns that a table does not have come back empty (log lines have no `DurationMs`).

`case()` builds one readable line per row. Sorted by time, it is the story of one checkout across every service, with logs and exceptions in the right places.

**When to use it.** Use it last, to *confirm* what the summaries told you with one real example. The end-to-end transaction view in Application Insights shows the same as a picture. You can paste the KQL version into the incident channel.

**Classic dialect:** `union withsource = Source requests, dependencies, traces, exceptions | where operation_Id == op`.

#### Section H · What changed

Every outage is caused by a change: in code, settings, infrastructure, traffic or a dependency. The "what changed" queries compare **before** and **after** a pivot time (the moment the problem started) and ask which values changed.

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

**What it does.** The `diffpatterns` plugin (add-on) takes rows split into two groups. Here they are bad requests after the pivot and bad requests before it. It finds **combinations of column values** that are much more common in one group than in the other.

It returns each pattern with the percentage of each group that it covers. Give it only category columns: numbers and IDs make useless patterns.

**What it showed at 03:12.** Top pattern: `AppRoleName = fraud-svc`, `AppVersion = 2.14.0`, `MerchantTier = enterprise`. This was 71% of bad requests after the pivot and 2% before. Second pattern: `checkout-api`, `ResultCode = 504`. One query showed both the change and the blast radius (how much was affected).

> **Boundary check:** `diffpatterns` is only as good as the pivot time. If you put it at 03:20, after most of the damage, "before" already contains the bad pattern, so nothing stands out. Choose the pivot from the first-look chart: just before the line starts to rise.

The plugin is available in Log Analytics. Check the current docs for its optional arguments (weight column, threshold, maximum dimensions). The related **`autocluster`** plugin finds common patterns in a single set. It is useful when you do not have a clean "before".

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

**What it does.** This is the simple form of the same question, easy to read aloud on a call. During a canary, two versions appear side by side. In month 5, 2.14.0 was the only version in both periods. The difference was the traffic, which is why `diffpatterns` with `MerchantTier` showed more.

#### Query 28 · What changed: deployments from the release pipeline

```kusto
Deployments_CL
| where TimeGenerated > ago(12h)
| project TimeGenerated, Service, Version, PreviousVersion,
          Environment, Pipeline, CommitSha, Approver
| order by TimeGenerated desc
```

**What it does.** PulsePay's release pipeline writes one row for each production deployment to a custom table, `Deployments_CL`. It uses the Logs Ingestion API and a data collection rule (DCR). Custom tables based on a DCR use the column names you define; the `_s` and `_d` endings belong to the old HTTP Data Collector API.

On the on-call board, this table is drawn as vertical lines on every time chart.

**What it showed.** `fraud-svc`, `2.13.4` → `2.14.0`, Friday 23:30, the evening release.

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

**What it does.** The Azure Activity log records control-plane changes (changes to the Azure resources themselves): scaling, firewall rules, Cosmos DB throughput, App Configuration writes. A diagnostic setting on the subscription sends it to `law-pulsepay-prod`. GitOps code releases do not appear here, which is why Query 28 exists.

**What it showed.** Nothing important in month 5. In month 6, this query shows in the first five minutes that the platform team is not the cause ([Chapter 8](#sre-incident-command)).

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

**The formula.**

- Error budget in events = total events × (1 − SLO).
- For 30 million checkouts at 99.9%, that is 30,000 bad checkouts.
- Budget used = bad events ÷ budget events.

[Chapter 4](#sre-slos) has the full maths; this tile shows the result.

**Worked example (illustrative).** 30 days, 30,000,000 checkouts, 5,400 bad. Budget = 30,000. Used = 5,400 ÷ 30,000 = **18%**, so **82%** is left. Vikram reads one number: 82% left, 12 days into the window.

That reading is from the Friday before the sale. Add Saturday's 6,300 bad checkouts from the worked example above. On Monday the tile shows (5,400 + 6,300) ÷ 30,000 = 39% used, **61% left**. The window moves: after 30 days, Saturday drops out of it, and that budget comes back.

> **Watch out!** A 30-day query over raw `AppRequests` at every dashboard refresh is heavy. For the exec board, PulsePay first adds up good and total counts per hour into a small table, and queries that. Log Analytics **summary rules** can do this inside the workspace (check the current docs for their status and limits). A scheduled job that writes to a custom table also works.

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

**What it does.** It separates **technical failures** (timeouts, errors when talking to the acquirer) from **business declines** (the card's bank said no). Only technical failures are PulsePay's fault. More "not enough money" declines at the end of the month are not an outage. This tile became the most-watched graph in month 6.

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

**What it does.** It calculates again the fast-burn page condition from [Chapter 5](#sre-burn-rate): burn rate = measured bad ratio ÷ allowed bad ratio. A burn rate of 14.4 over 1 hour, confirmed over 5 minutes, uses 2% of a 30-day budget in an hour.

On the board, Anjali sees the same number that paged her, and watches it fall after the fix. (The alert itself runs on metrics where it can; this query is for the person.)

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

**What it does.** It asks the same question in two ways. The first reads all the data you keep and reads every message letter by letter. The second reads only one hour of extents, uses the word index for `timeout`, and passes only two columns to the summary.

With PulsePay's data size, the first timed out. The second took under two seconds.

> **Try this yourself:** in the Log Analytics query editor, open **Query details** (or the query statistics pane) after running each version. Compare the data scanned and the CPU time. The difference is the best reason for the speed rules that you can show a team.

## Azure and code implementation

A good query on one laptop helps one person. Here it becomes something that everybody on call can open.

### The dashboard architecture

At the end of month 5, PulsePay has two boards for two groups of people, both reading the same data.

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
  WB --> Ex["Vikram, Divya, Pankaj"]
  GF --> On["Anjali and the on-call rota"]
```

*Both boards call the same saved functions, so the number for leaders and the number for on-call can never be different.*

**Why two tools?**

- **Workbooks** are in the Azure portal and use Azure RBAC (role-based access control) directly. They suit reports with settings, which leaders open from a bookmark.
- **Grafana** suits screens with a lot of detail that refresh quickly. It mixes PromQL from `amw-pulsepay` with KQL from `law-pulsepay-prod`, and already has Manoj's platform dashboards.

PulsePay runs **Azure Managed Grafana on the Standard tier**, on **Grafana 12**. Standard is the recommended tier. The Essential tier is retiring, and the remaining Essential workspaces are deleted at the end of March 2027 (check the current docs for the exact date).

**In plain English:** two groups ask two different questions. Leaders ask "are we OK?". On-call engineers ask "what do I do next?". One board cannot answer both well. But both boards can read the same saved queries, so they never disagree.

**The everyday comparison:** a car's dashboard and the garage's test computer. The driver needs speed, fuel and a warning light. The mechanic needs fault codes and sensor values.

Both read the same engine. But the car maker builds the car's warning light. Yours is a query that someone wrote, so it can be wrong, and it needs review like code.

> **Boundary check:** two tools means two sets of permissions, two places to fix a broken panel and two bills for query load. It is worth it only because the two groups really are different. Do not add a third board for every new interested person; add a parameter to an existing one.

### The exec board: six tiles, one question

Vikram's question is "can merchants take money, and how much room do we have?". Each tile answers part of it in ten seconds.

| Tile | Source | Shows |
|---|---|---|
| Checkout availability, 30 days | Query 30 | `99.98%` against `99.9%`, green or red |
| Error budget left | Query 30 | `82%`, with a burn-down line over the 30 days |
| Payouts on time | Payouts SLO query | % of payouts completed within 15 minutes against 99.5% |
| Technical success by card scheme, 24 hours | Query 31 | One line per scheme; declines excluded |
| Incidents this month | Incident tracker | Count by severity with time to mitigate |
| Changes this week | Query 28 | Deployments per service and how many were rolled back |

"And where's the CPU?" Manoj asks.

"On the other board," you say. "CPU is a cause. Vikram needs a result."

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

*Tiles with high value and high cost get data that is summarised in advance. Tiles with low value and high cost get deleted. Seema added the vertical axis (cost).*

> **Mini-challenge:** Divya asks to add "API requests per second" to the exec board, because "it's a nice big number". Where is it on the quadrant chart, and what do you say?
>
> <details><summary>Answer</summary>
>
> It has low value for decisions and is cheap to refresh: at best "fine but optional". Requests per second goes up on good days and bad days, so it cannot tell Vikram whether merchants can take money. Offer the payments-by-scheme tile instead, which already shows volume and success together. Or put the request rate on the on-call board, where an engineer can use it.
>
> </details>

### The on-call board: from page to mitigation

Pankaj wanted "Anjali shouldn't have to type". So the on-call board shows the forensics funnel from top to bottom.

| Row | Panels | Source |
|---|---|---|
| 1 · Am I hurting customers? | Burn rate 1 h and 5 m per SLO; checkout SLI; payouts SLI | Query 32, PromQL |
| 2 · Where? | Failure tree; p99 by service | Query 12, Query 3 |
| 3 · Which dependency? | Leaf dependencies by p95 and throttles | Query 24 |
| 4 · What changed? | Deployment markers on every chart; Activity log changes; `diffpatterns` top 5 | Queries 26, 28, 29 |
| 5 · Who owns it? | Failures with owning team and channel | Query 18 |
| 6 · Backlogs | `payouts` queue depth and age of oldest message | Service Bus metrics |

Each panel calls a **saved function**. When you improve a function, every panel that uses it improves. For example, a better `LeafDeps` changes row 3, and nobody has to touch the board.

> 🔗 **Deep dive:** [A Service Bus backlog monitor](#messaging-operations/h-3-a-service-bus-backlog-monitor-with-age-of-oldest-message) explains the Service Bus panels in row 6. It also explains why "age of the oldest message" is better than queue length.

### 1. Saved functions in Bicep

A Log Analytics saved search with a `functionAlias` becomes a function that every query in the workspace can call. PulsePay deploys the library from Git, so a change to a forensic query is reviewed like code.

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

On call, Anjali types `LeafDeps()`, or `LeafDeps("payments-svc", "POST /authorise", 15m)` for another service. **Query packs** are the other choice for sharing queries between workspaces. PulsePay prefers functions, because panels and alerts can call them.

**Edge cases and exceptions:**

- **A function change breaks a panel.** Changing the columns of `LeafDeps` breaks every panel that reads them. Treat column names as a promise. Add a column freely. Rename only with a new version (`LeafDepsV2`) and a plan to move panels to it.
- **Default values hide what you meant.** `LeafDeps()` with no arguments silently means `checkout-api`. In a different incident, that is the wrong service. Panels always pass every argument.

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

Inside the workbook, each query step uses the workbook's time range setting. A tile for "checkout SLI by hour" looks like this. The workbook replaces the `{TimeRange}` placeholder with a time filter (shape only — check the current Workbooks docs for the parameter format):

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

Give the exec group a **Reader** role on the resource group that holds the workbook. Also give them **Log Analytics Reader** (or a smaller custom role) on the workspace. Then leaders can open it without wider access.

> **Boundary check:** Log Analytics Reader on the whole workspace lets a person query every table in it, including tables with merchant data. If leaders should not see raw log lines, use a smaller custom role or access per table (check the current docs for the options). Keep the workbook's queries to summaries.

### 3. The on-call board in Azure Managed Grafana

Grafana's Azure Monitor data source runs KQL on the workspace. It signs in with the Grafana instance's managed identity (an identity that Azure manages, with no password). Give that identity **Monitoring Reader** and **Log Analytics Reader** at the right scope. Grafana macros (placeholders) replace fixed time filters:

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

The query for deployment lines is simply Query 28 with `$__timeFilter(TimeGenerated)`. For latency from managed Prometheus, a panel in the same row uses PromQL on `amw-pulsepay`:

```promql
histogram_quantile(
  0.99,
  sum by (le) (
    rate(http_server_request_duration_seconds_bucket{service_name="checkout-api", http_route="/checkout/pay"}[5m])
  )
)
```

The metric and label names depend on how the OpenTelemetry metrics reach Prometheus (the exporter and any renaming). Check what yours are called before you copy this. Dashboards are kept as JSON in Git and sent with the CLI:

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

- **`$__interval` gets very small.** When you zoom into ten minutes, Grafana may ask for 1-second bins. Each has only a few requests, so percentiles jump a lot. Set a minimum interval on latency panels, such as one minute.
- **The last few minutes look like a sharp drop.** Because data arrives with a delay, the newest bins are not complete. Shade the last few minutes, or end the panel's time range a few minutes before now.

### 4. Running KQL from code and the CLI

Two common uses:

- a release pipeline that stops a canary release if its leaf dependencies are being throttled;
- a script that pastes the output of Query 25 into an incident channel.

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

(The version comes from the pipeline. Never put input you do not trust into KQL.) This gate (automatic check) alone would not have caught month 5, because the quiet 23:30 canary was never throttled. [Chapter 9](#sre-postmortems-chaos) adds a load test before it.

> **Boundary check:** a gate based on a query can only catch what the canary's traffic causes. Month 5's quiet canary passed every check, because it never met a large merchant at sale volume. Add a load test to the gate. Treat "zero calls" as a failure, not a pass (`Calls == 0` means the canary was not tested).

### Production checklist

"Which line would have helped Anjali on Saturday?" Pankaj asks.

"The last one," Kiran says. "The queries were all there. But only one of us had practised them."

- [ ] The four App tables are on the **Analytics** plan; nothing that feeds an alert is on Auxiliary / Lake.
- [ ] Every service sets `service.name` (→ `AppRoleName`) and `service.version` (→ `AppVersion`).
- [ ] Every count in the library uses `sum(ItemCount)`; latency SLIs say whether they use weights.
- [ ] Every `join` states its kind; both sides are filtered on time; the smaller side is on the left.
- [ ] Forensic queries are **saved functions in Git**, reviewed like code, and tested on last month's incident.
- [ ] The release pipeline writes `Deployments_CL`; the Activity log goes to the workspace.
- [ ] Charts remove or shade the last few minutes (ingestion delay) and the last partial bin.
- [ ] The exec board has no more than six tiles, each tied to an SLO or a business outcome.
- [ ] Expensive exec tiles read data that is summarised in advance, not 30 days of raw requests.
- [ ] Grafana is on the Standard tier with a managed identity that has read-only roles.
- [ ] Everyone on the on-call list has practised the funnel on a past incident.

## War stories

Both queries did exactly what they were told. That was the problem. Read each lesson before you trust a result.

> **War story:** *The join that halved the outage.* During a review, an engineer counted failed calls to the card acquirer. The query was `AppDependencies | join (AppRequests | where Success == false) on OperationId`. The engineer reported 400 failures. The real number was more than 9,000.
> The default `innerunique` kind kept one dependency per operation. The review almost decided the acquirer was not involved.
> **Lesson:** write the join kind every time. Check any joined count against a simple count of one side.

> **War story:** *The anomaly that was Tuesday.* A team put `series_decompose_anomalies` into an alert with seven days of 5-minute data and the default threshold. It fired every Tuesday at 09:00, when a large merchant sent its weekly batch of payment links. Seven days held only one weekly cycle, so the model could not learn it. **Lesson:** give anomaly detection at least two or three full repeating cycles. Raise the threshold for alerts. Keep anomalies on tickets, not pages, until they have shown they are reliable.

## Interview corner

"I'd look at the logs," a candidate says.

"Which ones, and for what?" the interviewer asks.

That second answer is the one to practise. Say your steps aloud before you read ours.

**Q1. How do you correlate a request across services and telemetry types in Application Insights?**

By `OperationId`, which is the W3C trace ID sent in the `traceparent` header. Every row in `AppRequests`, `AppDependencies`, `AppTraces` and `AppExceptions` that is written for that operation has it. `Id` and `ParentId` connect rows into a tree: a caller's dependency `Id` is the `ParentId` of the request in the called service.

In KQL, `union withsource = Source AppRequests, AppDependencies, AppTraces, AppExceptions | where OperationId == "..."` gives you the whole story in time order. In the classic style it is `operation_Id` on `requests`, `dependencies` and so on.

If correlation is broken, the usual cause is a step that does not pass on context, such as a queue. You can find these with a `leftanti` join between requests and the dependencies you expect.

**Q2. What's the trap with KQL's default join, and what else goes wrong with joins?**

The default is `innerunique`, which removes duplicate keys on the left side before joining. If the left table has many rows per key (dependencies per operation), it silently removes most rows. I always write `kind=inner` or the kind I mean.

The other problems:

- forgetting the time filter on the right-hand subquery, so it reads all kept data;
- putting the big table on the left;
- same column names coming back with a `1` at the end;
- keys that differ in type or letter case.

For a small reference table, I use `lookup` instead.

**Q3. Checkout p99 doubled ten minutes ago. Walk me through your first five queries.**

1. Failures and p99 by service in five-minute bins, using `sum(ItemCount)`, to see which services changed and when.
2. `top-nested` on the slow or failed requests by service, operation and result code, to find the branch that explains most of them.
3. The slowest dependency per slow operation, with `arg_max`.
4. Filter to leaf dependencies (spans that no other span names as parent), so outer calls do not hide the inner one.
5. "What changed": `diffpatterns` before and after the start time, over version, instance, tier and region, plus deployments and the Activity log.

Then I look at one trace by `OperationId` to confirm. The aim is a mitigation, usually a rollback or failover, not a root cause.

## Check your understanding

1. **Recall:** in a sampled system, why is `sum(ItemCount)` right and `count()` wrong for request volumes?

<details><summary>Answer</summary>

Each stored row represents `ItemCount` real events. `count()` counts stored rows, so it is wrong by the sampling ratio. With tail sampling it also shows far too high a share of failures.

</details>

2. **What happens if** you write `AppDependencies | join (AppRequests) on OperationId` without a kind?

<details><summary>Answer</summary>

The default `innerunique` keeps one random dependency per operation. So dependency counts become about ten times smaller, with no warning. Write `kind=inner`.

</details>

3. **Which would you choose** to find where time was actually spent in a slow checkout: the slowest dependency, or the slowest leaf dependency?

<details><summary>Answer</summary>

The slowest leaf. The slowest dependency is often an outer call that contains everything below it (the door). The leaf is where the time was spent (the room).

</details>

4. **What happens if** an hourly `make-series` ends at `now()` at 09:15?

<details><summary>Answer</summary>

The last bin has only 15 minutes of data. It looks like a sudden drop, which anomaly detection may mark. End at `bin(now(), 1h)`.

</details>

5. **Recall:** what three things made month 5's eleven-minute diagnosis possible before anyone wrote a query?

<details><summary>Answer</summary>

W3C trace context everywhere (so `OperationId` connects everything), `AppRoleName` and `AppVersion` set on every service, and a deployment row written by the release pipeline.

</details>

6. **Which would you choose** for paging on "checkout p99 over 800 ms for 5 minutes": a KQL log search alert or a metric alert?

<details><summary>Answer</summary>

A metric alert (or a Prometheus rule). It is cheaper and fires sooner. Keep KQL alerts for conditions that need a join, a parse or a business detail.

</details>

## Key takeaways

1. **Use the funnel, not a guess:** how bad, where, which dependency, which leaf, what changed, then one trace to confirm. Stop when you can mitigate.
2. **Workspace names everywhere:** `AppRequests`, `AppDependencies`, `AppTraces`, `AppExceptions`, with `TimeGenerated`, `OperationId`, `AppRoleName`. Know the classic names so you can read old queries.
3. **`sum(ItemCount)`, never `count()`,** for volumes in a sampled system. Percentiles, never averages, for latency.
4. **Write every join kind.** `innerunique` is the default, and it gives wrong numbers silently.
5. **Leaf dependencies find the room, not the door.** Remove spans that have children.
6. **"What changed" is a query:** `diffpatterns`, deployments in a custom table, and the Activity log.
7. **`make-series` with `series_decompose_anomalies`** finds slow leaks. Give it two or more repeating cycles and remove the partial bin.
8. **Two boards, one library:** an exec workbook with six result tiles, and an on-call Grafana board laid out like the funnel. Both call saved functions kept in Git.

## Next steps

- [Chapter 8 · Calm incident command and on-call](#sre-incident-command)
- [SRE and KQL cheat sheet](#sre-cheatsheet)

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
