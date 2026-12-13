---
title: The PulsePay story and cross-link map
track: Observability and SRE
date: 2026-12-02
summary: The premise, cast, crisis map and telemetry estate behind a story-driven observability and SRE masterclass, plus a map of where every service-specific monitoring topic lives on this site and what this track centralises.
---

## In short

This track teaches **observability and site reliability engineering**: logs, metrics, traces and profiles; OpenTelemetry from the SDK to the Collector; SLIs, SLOs and error budgets; multi-window, multi-burn-rate alerting; Azure Monitor architecture and its bill; KQL for production forensics; calm incident command; blameless postmortems; and chaos engineering. It's taught through one story. You're the new principal SRE at **PulsePay**, a payments platform that has just lost 45 minutes of checkouts while every dashboard stayed green.

This track is the **single source of truth for observability and reliability on the site**. Other tracks keep the telemetry that belongs to their world: correlation IDs in the Services track, consumer lag in the Messaging track, probes in the Kubernetes track, LLM traces in the LLMOps track. This page maps exactly where each of those lives, and what this track explains once so the others don't have to.

Every chapter follows the same loop: a 3:00 AM outage, the mechanism under the hood, the boundaries and anti-patterns, copy-paste templates and queries, and the Azure and code implementation. You'll finish able to turn "the site feels slow" into a number, a trace and a named service in under five minutes, and to defend an SLO in front of a product director, an operations head and an interview panel.

## Week 1: the blackout

### Thursday, 02:44: a one-line change

You started at PulsePay on Monday. You have a laptop, a badge and read access to everything. You don't yet know where anything is.

On Wednesday, the card acquirer's sandbox team complained that PulsePay's test environment opened too many sockets to them. Mandar Bhagwat, a backend engineer on `payments-svc`, took the task. He added one setting to the shared configuration file: `AcquirerClient:MaxConnectionsPerServer`, the most connections each pod may hold to the acquirer, set to 4. He meant it for the sandbox profile, and a colleague approved the one-line change. But the configuration system merges profiles in an order nobody has written down, so the value lands in production too, where each pod has been allowed 200.

Configuration at PulsePay doesn't go through the deployment pipeline. A script pushes it, with no canary, no automatic rollback and no deployment marker on any dashboard. At 02:44 on Thursday, the script rolls the change to all six `payments-svc` pods at once. Every pod passes its readiness probe, because the readiness probe asks "is the process up?" and the process is very much up.

### 02:47: green dashboards, failing checkouts

Three in the morning is usually quiet. Tonight a fashion merchant is running a midnight flash sale across several European time zones, and overnight EU traffic adds the rest: about **140 card authorisations a second**. Each call to the acquirer takes about 350 ms, so four connections let a pod complete about 11 a second, and six pods about 69. Roughly half the demand can be served. The rest queues inside `payments-svc`, waiting its turn for a connection. Nothing crashes. Waiting isn't an error, so nothing logs one. The service just gets slow.

`checkout-api` calls `payments-svc` with a ten-second timeout. From 02:47 the first calls start hitting it. Shoppers on merchants' sites see "Something went wrong, please try again." Many of them do try again, which adds more requests to the queue.

Here's what one failed checkout looked like, reconstructed a week later from the few logs that survived:

```mermaid
sequenceDiagram
  autonumber
  participant S as Shopper browser
  participant FD as Azure Front Door
  participant CO as checkout-api
  participant FR as fraud-svc
  participant PA as payments-svc
  participant GW as Card acquirer
  S->>FD: POST /checkout with card token
  FD->>CO: Forward request
  CO->>FR: Score the payment
  FR-->>CO: Low risk, 40 ms
  CO->>PA: Authorise payment, 10 second timeout
  Note over PA: 4 connections per pod, about 140 callers a second across 6 pods. This request waits in the queue.
  CO-->>FD: 504 after 10 seconds, payments-svc did not answer
  Note over PA,GW: The waiting call is cancelled before it gets a connection. Logged as Error calling acquirer, the operation was canceled
  FD-->>S: Something went wrong, please try again
  S->>FD: Shopper presses Pay again
```

Look at step 6 and the note after it together. `checkout-api` gave up after ten seconds, and `payments-svc` cancelled the call that was still waiting for a connection. It wrote one free-text line, `Error calling acquirer: The operation was canceled.`, with no merchant, no trace ID, no pool name and no wait time. No money moved, because the authorisation was never sent. But the shopper's retry joined the same queue, and a payment retry is only safe with an idempotency key; the Services track's chapter on [idempotency and sagas](#services-resilience) explains why. This track is about the other question: **why did nobody see it?**

The `#alerts` Slack channel carries its usual overnight noise. It gets around **400 alerts a night**: CPU over 80% on a node, a pod restart, "exception logged", a queue over a fixed depth. Not one of them watches checkouts, and everyone muted the channel weeks ago.

Anjali Wagh is on call. The first person to notice anything isn't anyone at PulsePay: at 02:58 the flash-sale merchant phones PulsePay's support line, and at 03:04 support escalates to Anjali by phone. At 03:09 she opens a bridge call.

### 03:09: fifteen people, one bridge, no map

By 03:15 there are fifteen engineers on the call. You join too, camera off, to listen.

Each team opens its own dashboard and reports what it sees:

- The database team: Azure SQL DTUs at 30%. Fine.
- The platform team: AKS nodes at 22% CPU and 40% memory. Fine.
- The cache team: Azure Managed Redis hit rate normal. Fine.
- The edge team: Front Door is returning 504s, but Front Door is "just passing them on".
- The fraud team: `fraud-svc` latency normal. Fine.
- The payments team: `payments-svc` pods all running, no restarts, CPU 18% (down from 31%), memory 41%. Fine.
- The "Checkout health" dashboard built for the sales team: "No data", as it has said for two weeks.

Every dashboard is green. About half of checkout attempts are failing.

The call argues about theories. The `checkout-api` team blames `payments-svc`. The `payments-svc` team points at CPU 18% and says they're barely working. Somebody blames the acquirer. Chandrakant Mahale, the head of operations, asks three times who owns checkout end to end, and nobody answers, because the honest answer is "nobody". The logs aren't any help: they're unstructured strings, different in every service, with no shared ID to follow one request from the browser to the acquirer. Three services use three different tracing libraries, and the `checkout-api` trace stops at the `payments-svc` boundary.

At 03:22 someone restarts `checkout-api`, which makes things worse for two minutes while new pods warm up. At 03:27 Mandar joins the call, reads the chat history and says quietly: "I pushed a config change to `payments-svc` at 02:44. It touched the acquirer client. Could that be it?" It is. The push script rolls the value back at 03:29, the pods pick it up, the queue drains, and at 03:32 checkouts recover.

Nobody updated the status page. It said "All systems operational" for the whole 45 minutes. Ashwini Kher, who runs customer communications, found out about the outage from a merchant's post on social media over breakfast.

```mermaid
timeline
  title The 45-minute blackout, week 1 Thursday
  02.44 : Config push reaches all six payments-svc pods : acquirer limit 200 to 4 per pod
  02.47 : Checkout timeouts begin : about half of attempts fail
  02.58 : The flash-sale merchant phones support
  03.04 : Support escalates to Anjali
  03.09 : Anjali opens a bridge call
  03.15 : 15 engineers, every dashboard green
  03.22 : checkout-api restarted, briefly worse
  03.27 : Mandar raises his own 02.44 change
  03.29 : Config rolled back
  03.32 : Checkout recovers : status page never changed
```

> **Aha!** Every dashboard measured the machines. Nothing measured checkouts. A service that is waiting uses almost no CPU, so a saturation problem can hide behind perfectly calm resource graphs. That's the first lesson of [Chapter 1](#sre-pillars), and it's the heart of the Tier 3 interview question about a p99 breach with CPU, memory and DTUs all under 30%.

### Thursday morning: Mandar

You find Mandar later on Thursday morning. He hasn't slept much. He's written a two-page apology to the payments team, and he wants to know whether he should send it.

You ask him three questions. Did a reviewer approve it? Yes. Did the change go through the deployment pipeline? No: configuration goes out through a push script. Did anything compare the new pods with the old ones before they took all the traffic? No.

"Then the system shipped it," you tell him. "You changed a number. The system let that number reach every production pod at once, in the middle of a flash sale, with nothing watching what merchants felt. And at 03:27 you said it out loud, which is what ended the outage. We're going to fix the system. Don't send the apology. Help us write the canary instead."

He does. By month 2, Mandar is the most vocal supporter of progressive delivery on the payments team, and the author of PulsePay's first SLO-gated canary check.

> **Watch out!** If your incident review produces a name instead of a control, you'll get the same incident next quarter with a different name. Mandar appears in this track because he made the change. He never appears as the cause. [Chapter 9](#sre-postmortems-chaos) shows the draft postmortem that got this wrong, and the rewrite that got it right.

### Friday, 08:30: Sharad's question

Sharad Gharpure, the CTO, books a room at 08:30 on Friday. He invites you, Sayali Jog, Chandrakant, and Vidya Panse, the head of product. Sayali moved across from the platform team a fortnight ago to lead a new SRE function, after asking for one for two years, and she has already taken the night's timeline apart with you. The meeting goes badly in the first four minutes.

Vidya opens with the numbers that matter to her. "We've got two big merchants threatening to leave over checkout conversion. We need the one-click wallet and the new payout dashboard out this quarter. We deploy once a week. That's not enough. I need daily."

Chandrakant has a different number. "We had a 45-minute outage on Thursday because a change went out at quarter to three in the morning with no canary. I want a deploy freeze until we have proper controls. Weekly is already too often."

Vidya: "If we freeze, we lose the merchants anyway."

Chandrakant: "If we keep shipping like this, we lose them faster."

Sharad lets it run for a minute, then turns to you. "I don't want a postmortem that says 'be more careful'. I've read that postmortem four times. Here's what I want. Next time something breaks, I want to know within five minutes which service it is and why. And I want this argument" — he points at Vidya, then at Chandrakant — "settled by a number, not by whoever's louder."

That's the job, and you won't do it alone: Sayali will build it with you.

### Friday: what you write on the whiteboard

On Friday afternoon you get everyone who matters into one room: Sharad, Vidya, Chandrakant, Sayali, Mandar, Anjali, Ninad Sapre who owns AKS and the platform tooling, Aparna Deo from FinOps, and Ashwini.

You draw PulsePay as you understand it after your first week. It takes the whole whiteboard. Then you write four lines underneath.

> 1. **Measure what merchants feel, not what servers feel.** A checkout either succeeded quickly or it didn't. That's the number on the wall. CPU is a clue, never the headline.
> 2. **One request, one trace, end to end.** From the shopper's browser through every service, across every queue, to the database and back, with one ID you can paste into one query.
> 3. **A page means a human must act now.** Everything else is a ticket, a dashboard, or deleted.
> 4. **Error budgets settle the release argument.** While the budget lasts, ship daily. When it's spent, reliability work goes first. Nobody has to win the meeting.

Sayali adds a fifth line in the corner, smaller: **Blameless, not aimless.** "Mandar didn't cause Thursday," she says. "A config push with no canary did. Every review ends with a control we can test, not a person we can blame."

Anjali puts her hand up. "Before we start. I counted last night's alerts. Four hundred and twelve. I acted on none of them. I've been on call every fourth week for a year, and I don't think I've had a full night's sleep on any of them."

That's month 3's problem. You write it on the board and draw a box round it.

Here's what those 412 alerts were, once Anjali sorted them the next week:

```mermaid
pie showData
  title One night in the alerts channel, week 1, illustrative
  "Node CPU over 80 percent" : 124
  "Exception logged, any severity" : 91
  "Pod restarted" : 74
  "Queue depth over a fixed number" : 49
  "Synthetic test flapped" : 33
  "Disk and certificate warnings" : 37
  "Something a human needed to act on" : 4
```

Four out of 412. And on the night of the blackout, not one alert in the channel watched whether checkouts succeeded.

> **Aha!** The blackout wasn't a monitoring gap. PulsePay had more monitoring than it could read. It was a **signal** gap: thousands of facts about machines, and not one question about whether merchants could take money.

## The premise

### What PulsePay is

PulsePay is a payment and checkout platform for online merchants in the UK and the EU. Merchants embed its card checkout on their sites, send payment links by email or text, and receive payouts to their bank accounts. Every payment is screened for fraud before it's authorised. It's seven years old, growing fast, and has never had an SRE team.

| Part of the estate | What it is | Why it matters to reliability |
|---|---|---|
| **Checkout** | `checkout-api` behind Azure Front Door; card checkout embedded in merchants' sites | The thing merchants feel. Its SLO is the number on the wall. |
| **Payments** | `payments-svc`, which calls the card acquirers to authorise payments | Where the blackout happened; the slowest, most external dependency |
| **Fraud screening** | `fraud-svc`, a Python service with a model behind it | On the hot path of every checkout; a latency risk |
| **Payouts** | `payout-worker` reading from the `payouts` Service Bus queue, writing to Azure SQL | Asynchronous; where traces break at the queue (Ch 3) |
| **Merchant portal and API** | `merchant-api`, a Node.js service, plus a web portal | Dashboards, refunds, payment links; Vidya's new features land here |
| **Notifications** | `notification-worker`, consuming events from Event Hubs | Receipts and webhooks; failures are quiet but merchants notice |
| **Platform** | About 40 microservices on AKS and Azure Container Apps | Ninad's world: the clusters, the OpenTelemetry Collector, Grafana |
| **Data** | Azure SQL, Cosmos DB, Azure Managed Redis, Service Bus and Event Hubs | Every hop a request can wait at |

PulsePay's numbers, all illustrative:

| Measure | Value |
|---|---|
| Active merchants | About 48,000 |
| Checkout requests | About 1 million a day; about 30 million in a 30-day window |
| Peak load | About 140 card authorisations a second |
| Payment volume | About £900 million a month |
| Payouts | About 400,000 in a 30-day window (about 13,000 a day) |
| Engineers | About 90, in eleven teams |
| SRE team at the start | Sayali, and now you |

### Why observability needs one home on this site

Before this track, observability on this site lived in a dozen places: correlation IDs in the Services track, consumer lag in the Messaging track, probes in the Kubernetes track, model traces in the LLMOps track. Each is right for its context, and each explains sampling or SLOs slightly differently. That's exactly what PulsePay's telemetry looked like: three tracing libraries, five log formats and two ideas of what "available" means.

The fix for both is the same. **Explain the signals, the SLO maths and the incident practice once, centrally, and let each implementation link to it.** This track owns the *why* and the *which*: which signal, which sampling strategy, which SLO, which burn rate, which table plan, which query. The other tracks own the *how* inside their world, and this page tells you where.

### What this track is not

- **Not a vendor tour.** Azure Monitor and its relatives are the platform in the story because PulsePay runs on Azure. The ideas are vendor-neutral, and OpenTelemetry keeps the code portable.
- **Not a Kubernetes, messaging or security course.** Probes, queues and breach response get a sentence and a link to the track that owns them.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Sharad Gharpure** | CTO | Calls you in after the blackout; signs the error-budget policy (Ch 4); sponsors the first GameDay (Ch 9) | Knowing which service and why within five minutes, and ending the release argument |
| **Vidya Panse** | Head of Product | The Product vs Ops war (Ch 4); the first person to say "we've got budget, let's ship" | Daily releases, merchant conversion, and not being told "no" without a reason |
| **Chandrakant Mahale** | Head of Operations | Wants the deploy freeze (Ch 4); learns to run a calm war room (Ch 8) | Fewer outages, and never again asking "who owns checkout?" on a live call |
| **Sayali Jog** | New SRE lead | Builds the SRE practice with you; writes the error-budget policy; owns the on-call rota | A team that does engineering, not just firefighting, and on-call people who sleep |
| **Mandar Bhagwat** | Backend engineer, payments | Made the config change in week 1; writes the first SLO-gated canary (Ch 4, Ch 5) | Making sure the next bad change is caught at 1% of traffic, not 100% |
| **Anjali Wagh** | On-call engineer | Counts the 412 alerts; misses the real page in month 3; leads the alert clean-up (Ch 5) | Pages she can trust, and a full night's sleep |
| **Ninad Sapre** | Platform engineer | Owns AKS, the OpenTelemetry Collector, managed Prometheus and Grafana (Ch 2, Ch 6) | One telemetry pipeline he can reason about, and no more surprise cardinality |
| **Aparna Deo** | FinOps analyst | The month-4 bill that tripled; the table-plan review; the alert that silently stopped (Ch 6) | Telemetry spend that tracks traffic, not debug logging |
| **Ashwini Kher** | Customer communications and status page lead | The 50 minutes of silence in month 6; the comms lead seat in every SEV1 after that (Ch 8) | Merchants hearing about an outage from PulsePay first |
| **You** | PulsePay's principal SRE | Every chapter | Signals that answer questions, SLOs that settle arguments, incidents that stay calm |

And the people outside PulsePay, all described by role:

| Who | Role in the story |
|---|---|
| **The flash-sale merchant's support lead** | Phones PulsePay's support line at 02:58 on blackout night; later becomes PulsePay's first SLO design partner |
| **Acquirer 1** | Its connection to card scheme B degrades on payday in month 6, causing the SEV1 in Chapter 8; never answers a phone call quickly |
| **A sales director** | Promised merchants 99.99% in month 2, without asking anyone what that costs (Ch 4) |
| **An external chaos-engineering facilitator** | Helps run the first GameDay in month 8 (Ch 9) |

> **Watch out!** Anjali misses a real page in month 3. She doesn't appear as the person who failed. Four hundred alerts a night is a system that trains people to ignore alerts; it worked exactly as designed. [Chapter 5](#sre-burn-rate) redesigns the system, not Anjali.

## The crisis map

Every chapter opens with an outage, a near miss or a bill. Here's the whole map, in story order:

| Ch | Stage | The crisis | What it forces |
|---|---|---|---|
| [1](#sre-pillars) | Week 1 | The 45-minute blackout. CPU and memory dashboards stay green while checkouts fail. Logs are unstructured strings. Someone has added `MerchantId` as a metric label, and the series count explodes. | Monitoring vs observability, the four signals, structured logs, the cardinality rules, golden signals vs resource graphs, and why profiles are still Alpha |
| [2](#sre-otel) | Week 3 | Three tracing SDKs, no shared context propagation and 100% sampling. The trace bill jumps, and traces are still missing. | The OpenTelemetry API, SDK and Collector; the Microsoft OpenTelemetry Distro and the Azure Monitor Distro; head vs tail sampling; one pipeline for every service |
| [3](#sre-async-tracing) | Month 1 | A merchant's £18,420 payout disappears between `merchant-api`, an outbox in `payments-svc`, the `payouts` Service Bus queue and the Python `payout-worker`. The trace breaks four times, worst at the queue. | Context in message headers, span links vs parent-child, batch consumers, Event Hubs, and finding the gap with KQL |
| [4](#sre-slos) | Month 2 | The Product vs Ops war. "Average latency 120 ms" hides a p99 of 4 seconds. A sales director has promised merchants 99.99%. | SLIs that measure what merchants feel, percentiles, SLO targets and their cost, error budgets, and an error-budget policy both sides sign |
| [5](#sre-burn-rate) | Month 3 | 400 alerts a night. Anjali misses the real page. A slow 2% error leak runs for three days without a single alert. | Symptom-based alerting, burn rates, multi-window multi-burn-rate rules, and the alert clean-up |
| [6](#sre-azure-monitor) | Month 4 | Aparna's Log Analytics bill triples. Debug logs sit in the Analytics plan. There's no DCR filtering. A table moved to Auxiliary, and its alert stopped without telling anyone. | Azure Monitor architecture, workspaces, table plans, DCR transformations, managed Prometheus, Managed Grafana and the cost levers |
| [7](#sre-kql) | Month 5 | A live outage. You do KQL forensics across requests, dependencies, traces and exceptions while Sharad asks for an exec dashboard. | KQL from first principles, joins on the operation ID, percentiles, `make-series`, anomaly detection and dashboards people trust |
| [8](#sre-incident-command) | Month 6 | A SEV1 card-network degradation. The war room is chaos. The status page says nothing for 50 minutes. On-call is mostly toil. | Incident roles, severity, the first 15 minutes, status-page cadence, handovers and toil budgets |
| [9](#sre-postmortems-chaos) | Month 8 | A blame-heavy postmortem draft. Then the first GameDay with Azure Chaos Studio: latency injection, pod kills and a zone failure. | Blameless postmortems, contributing factors, action items that stick, chaos hypotheses, blast radius and GameDays |
| [I–III](#sre-interview-tier1) | Any time | The interview loop for PulsePay's next SRE hire, and for yours | Fifty-six questions across three tiers, with model answers and interviewer follow-ups |

The same crises, laid out in time:

```mermaid
timeline
  title PulsePay's road from 400 alerts to calm on-call
  Week 1 : The 45-minute blackout : Green dashboards, failing checkouts : MerchantId as a metric label
  Week 3 : Three tracing SDKs and 100 percent sampling
  Month 1 : A payout vanishes at the Service Bus queue
  Month 2 : Product vs Ops : An average hides a 4 second p99 : Sales promises 99.99
  Month 3 : Anjali misses the real page : A 2 percent leak runs for 3 days
  Month 4 : The Log Analytics bill triples : An alert stops in silence
  Month 5 : Live KQL forensics : The exec dashboard
  Month 6 : SEV1 card-network degradation : 50 minutes of status-page silence
  Month 8 : The blame-heavy draft : The first GameDay
```

In week 2, you and Sayali plot every observability gap you've found on one chart. The axes are your estimates: how much each gap hurts during an incident, and how much effort it takes to close. Everything in the top-left quadrant gets done before month 2.

```mermaid
quadrantChart
  title PulsePay observability gaps in week 2, illustrative
  x-axis Low effort to fix --> High effort to fix
  y-axis Low incident impact --> High incident impact
  quadrant-1 Plan it properly
  quadrant-2 Do it this month
  quadrant-3 Batch with other work
  quadrant-4 Question whether it matters
  No checkout SLI: [0.2, 0.92]
  No deploy markers on dashboards: [0.12, 0.7]
  Unstructured logs: [0.55, 0.75]
  Three tracing SDKs: [0.7, 0.82]
  No context across queues: [0.6, 0.78]
  MerchantId metric label: [0.15, 0.6]
  400 static alerts: [0.35, 0.88]
  No canary stage: [0.45, 0.9]
  Status page owned by nobody: [0.1, 0.55]
  Debug logs at full price: [0.3, 0.35]
  No chaos testing: [0.8, 0.45]
```

> **Aha!** The cheapest fixes had the biggest impact. A checkout SLI is one query; deploy markers are one annotation; a status-page owner is one sentence. Most programmes start with the expensive, interesting work and leave the cheap, boring work that would have shortened blackout night by half an hour.

## PulsePay's telemetry estate, before and after

This is the whiteboard from Friday of week 1, cleaned up. Every red flag on it becomes a chapter.

### Before: three SDKs, one muted channel, no SLO

```mermaid
flowchart LR
  subgraph apps["About 40 services on AKS and Container Apps"]
    net["checkout-api, merchant-api,<br/>notification-worker<br/>classic App Insights SDK 2.x"]
    py["fraud-svc<br/>Python, OpenCensus"]
    js["payments-svc<br/>a Jaeger client, own backend"]
  end
  ai["Application Insights<br/>partial views, 100 percent sampling"]
  jg["Self-hosted Jaeger<br/>one team's traces, no links"]
  law["Log Analytics<br/>every table on the Analytics plan,<br/>debug logs included"]
  prom["Self-hosted Prometheus<br/>MerchantId as a label"]
  graf["Grafana on a VM<br/>CPU and memory dashboards"]
  slack["Slack alerts channel<br/>about 400 a night, muted"]
  sp["Status page<br/>updated by hand, owned by nobody"]
  net --> ai
  py --> ai
  js -.->|"uber-trace-id header"| jg
  ai --> law
  apps --> prom
  prom --> graf
  graf -->|"static thresholds"| slack
  law -->|"exception logged"| slack
```

Read it as a list of findings:

| Finding | Where you can see it | Chapter |
|---|---|---|
| Dashboards show resources, not merchant experience; logs are unstructured; a per-merchant metric label | Grafana and Prometheus | [Ch 1](#sre-pillars) |
| Three tracing libraries, one of them retired, 100% sampling, no shared propagation | The three service boxes | [Ch 2](#sre-otel) |
| Nothing carries context across Service Bus or Event Hubs | Not even drawn, which is the point | [Ch 3](#sre-async-tracing) |
| No SLI, no SLO, no error budget, and an "average latency" chart | Nowhere on the diagram | [Ch 4](#sre-slos) |
| Static thresholds on causes, sent to a channel nobody reads | The Slack box | [Ch 5](#sre-burn-rate) |
| Every table on the most expensive plan, no transformations | The Log Analytics box | [Ch 6](#sre-azure-monitor) |
| No shared queries, no exec view, five log formats to search | The Log Analytics box again | [Ch 7](#sre-kql) |
| Nobody owns the status page, no incident roles | The status page box | [Ch 8](#sre-incident-command) |
| No postmortem template, no failure testing | Not visible at all | [Ch 9](#sre-postmortems-chaos) |

### After: one pipeline, SLOs on the wall, pages people trust

By month 8, the same estate looks like this:

```mermaid
flowchart LR
  apps["About 40 services<br/>OpenTelemetry SDKs through a distro"]
  col["OpenTelemetry Collector<br/>agent per node, gateway tier,<br/>tail sampling, label rules"]
  appi["Application Insights<br/>appi-pulsepay"]
  law["Log Analytics<br/>law-pulsepay-prod,<br/>three table plans"]
  amw["Azure Monitor workspace<br/>amw-pulsepay, managed Prometheus"]
  amg["Azure Managed Grafana<br/>amg-pulsepay, Standard tier"]
  slo["SLO burn-rate alerts<br/>two page rules, one ticket rule"]
  ag["Action group<br/>pages the on-call engineer"]
  sp["Status page<br/>owned by the comms lead"]
  chaos["Azure Chaos Studio<br/>monthly GameDays"]
  apps -->|"OTLP"| col
  col --> appi
  appi --> law
  col -->|"metrics"| amw
  amw --> amg
  law --> amg
  law --> slo
  amw --> slo
  slo --> ag
  ag -.->|"SEV1 and SEV2"| sp
  chaos -.->|"injects faults, checks the SLO"| apps
```

The shape of the change, in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| What the wall shows | CPU and memory per node | Checkout success rate and p99 against the SLO, with deploy markers | [Ch 1](#sre-pillars), [Ch 4](#sre-slos) |
| Instrumentation | Three SDKs, one retired | OpenTelemetry everywhere, through the Microsoft OpenTelemetry Distro for .NET, Node.js and Python, and the Azure Monitor Distro for Java | [Ch 2](#sre-otel) |
| Sampling | 100% head sampling in the SDKs | Parent-based head sampling plus tail sampling in the Collector: every error and slow trace kept | [Ch 2](#sre-otel) |
| Async traces | Broken at every queue | Trace context in message properties, span links for batches | [Ch 3](#sre-async-tracing) |
| Reliability targets | "As high as possible" | 99.9% checkout availability per 30 days, p99 under 800 ms, payouts 99.5% within 15 minutes | [Ch 4](#sre-slos) |
| Release decisions | Product vs Ops, every week | An error-budget policy both signed | [Ch 4](#sre-slos) |
| Alerting | About 400 static-threshold messages a night | Two multi-window burn-rate page rules and one ticket rule per SLO | [Ch 5](#sre-burn-rate) |
| Log storage | Every table on Analytics, debug included | Analytics for what alerts read, Basic for what people search, Auxiliary for what auditors need; DCR transformations drop noise before it's billed | [Ch 6](#sre-azure-monitor) |
| Forensics | Five log formats, no shared ID | One operation ID across requests, dependencies, traces and exceptions; a shared query pack | [Ch 7](#sre-kql) |
| Incidents | Fifteen people on a bridge, no roles | An incident commander, a tech lead, a comms lead and a scribe; first status update within 10 minutes, then every 30 minutes | [Ch 8](#sre-incident-command) |
| Learning | No reviews, then a blame-heavy draft | Blameless postmortems with tracked actions, and a monthly GameDay | [Ch 9](#sre-postmortems-chaos) |

### The numbers that changed

Sharad asked for numbers, so here they are. All of them are illustrative, and all of them are the kind of change a programme like this can produce in eight months.

| Measure | Week 1 | Month 8 |
|---|---|---|
| Alert notifications a night | About 400, in a muted channel | About 4 pages per on-call week, from 31 rules instead of 212 |
| Pages that needed a human | About 1% | Over 90%, reviewed every week |
| Time to name the failing service | 40 minutes (02:47 to 03:27) | Under 5 minutes, in every SEV1 and SEV2 since month 5 |
| Traces complete across the `payouts` queue | None | Every sampled trace |
| Telemetry libraries in use | Three: the classic Application Insights SDK, a Jaeger client and OpenCensus | One API, OpenTelemetry, through two distros |
| Active metric series in Prometheus | About 3.8 million, after the `MerchantId` label (54,000 before it) | About 60,000 |
| Log Analytics ingestion | 3.1 times month 1, by month 4 | About 40% of the month-3 peak after the month-4 clean-up, growing with traffic, not debugging |
| Deploy frequency | Weekly, with freeze arguments | Daily, behind a canary, paused only when the budget is spent |
| First status-page update in a SEV1 | Never, or 50 minutes | Within 10 minutes |

### The SLO model as data

Sayali's favourite whiteboard isn't the architecture. It's the model of how an SLO hangs together, because almost every argument in month 2 was a confusion between two of these boxes.

```mermaid
erDiagram
  USER_JOURNEY ||--o{ SLI : "measured by"
  SLI ||--|| SLO : "has target"
  SLO ||--|| ERROR_BUDGET : "implies"
  ERROR_BUDGET ||--o{ BURN_RATE_ALERT : "watched by"
  BURN_RATE_ALERT }o--|| ACTION_GROUP : "notifies"
  SLO }o--|| SERVICE_OWNER : "owned by"
  ERROR_BUDGET ||--|| BUDGET_POLICY : "governed by"
  SLA ||--o{ SLO : "backed by a stricter"
  USER_JOURNEY {
    string name
    string service
  }
  SLO {
    float target
    int windowDays
    string latencyThreshold
  }
  ERROR_BUDGET {
    float allowedBadFraction
    float minutesPer30Days
  }
```

Read it from the left. A **user journey** ("a shopper pays at checkout") is measured by one or more **SLIs** ("the share of checkout requests that succeeded in under 800 ms"). Each SLI has an **SLO**, a target over a window ("99.9% over 30 days"). The SLO implies an **error budget** ("0.1%, which is 43.2 minutes per 30 days"). **Burn-rate alerts** watch how fast that budget is being spent. A **budget policy** says what happens when it runs out. An **SLA** is a contract with money attached, and it's always looser than the SLO behind it.

> **Aha!** The sales director's 99.99% was an SLA promise with no SLO behind it, no budget and no idea that 99.99% allows 4.3 minutes of failure a month, less than the time it takes PulsePay to roll back a single deploy. [Chapter 4](#sre-slos) does that maths in front of Vidya, Chandrakant and the sales director, and it's the meeting that ends the war.

### Anjali's on-call night, before and after

The cleanest test of a reliability programme is the on-call engineer's night. Here's Anjali's, rated by Anjali, in week 1 and in month 8.

```mermaid
journey
  title Anjali's on-call night, week 1 and month 8
  section Week 1
    Phone buzzes 40 times before midnight: 1: Anjali
    Mutes the alerts channel again: 2: Anjali
    Wakes at 03.10 for a CPU alert that fixes itself: 1: Anjali
    Misses the page that mattered in the noise: 1: Anjali
    Starts the day already tired: 1: Anjali
  section Month 8
    No pages before midnight: 5: Anjali
    One burn-rate page at 02.40 with a runbook link: 3: Anjali
    Trace and KQL name the dependency in 4 minutes: 4: Anjali
    Fails over, budget burn stops, back to sleep: 4: Anjali
    Writes a short note for the morning review: 4: Anjali
```

She still gets woken. On-call is never free. But every page in month 8 means something, arrives with a runbook link and a query, and ends with her going back to sleep.

## The 5-step loop

Every chapter is taught with the same five steps, in the same order:

```mermaid
flowchart LR
  s1["1 · The 3:00 AM outage<br/>what broke, with numbers"]
  s2["2 · How it works under the hood<br/>analogies and diagrams"]
  s3["3 · Boundaries and anti-patterns<br/>when, when not, what it costs"]
  s4["4 · Templates, formulas, queries<br/>KQL, configs, SLO maths"]
  s5["5 · Azure and code<br/>SDKs, Collector, Bicep, az CLI"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next outage"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The outage** | The 3:00 AM outage | Why would anyone need this? | A PulsePay incident with timestamps, numbers and dialogue |
| **2 · Under the hood** | How it works under the hood | What actually happens inside the SDK, the Collector, the workspace or the war room? | Plain English, an analogy, then sequence and flow diagrams that show the real mechanism |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and what does it cost? | When to use it; when not to (cardinality explosions, 100% sampling, vanity dashboards, 99.999% overkill); hard limits and costs |
| **4 · Templates** | Templates, formulas and queries | What can I paste into my own work on Monday? | KQL, Collector configs, SLO maths with worked numbers, runbooks and postmortem templates |
| **5 · Implementation** | Azure and code implementation | How do I build it? | OpenTelemetry in .NET, Python and JavaScript; the distros; Application Insights, Log Analytics, managed Prometheus, Managed Grafana and Chaos Studio; Collector YAML, Bicep, `az` CLI and KQL |

Every chapter then closes with a production checklist, two or three war stories, an interview corner, key takeaways and sources.

Step 3 is where this track earns its keep. Most observability guides tell you what a tool does. Interviews, design reviews and on-call rotas are won or lost on when you *shouldn't* use it: the label that turned 54,000 series into 3.8 million, the sampling rule that dropped every error, the five-nines target that froze a company.

You'll meet these callouts throughout:

> 🔗 **Deep dive:** The topic is covered in depth on another track. This track explains how it fits the reliability picture, then links to the exact section.

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that catches experienced teams.

> **Interview tip:** How to say it in a staff or principal SRE interview, and what the interviewer is really testing.

> **Try this yourself:** A small exercise for your own subscription, cluster or workspace.

> **Mini-challenge:** A design or maths question, with the answer folded underneath.

> **War story:** A short incident and what it taught.

The PulsePay incidents are illustrative. They're the kinds of failure that happen on real payment systems, told through one company. The standards, products and techniques are real, and they move. As of late 2026, OpenTelemetry tracing and logs are stable, metrics have a stable API with SDKs at mixed maturity, and profiles entered public Alpha in March 2026. Microsoft now steers new .NET, Node.js and Python apps to the Microsoft OpenTelemetry Distro, while Java stays on the Azure Monitor OpenTelemetry Distro. The Log Analytics Auxiliary plan is labelled "Auxiliary / Lake" in the portal. Check the current docs before you build.

> **Mini-challenge:** PulsePay's checkout SLO is 99.9% per 30 days. The blackout produced 45 consecutive minutes in which the checkout success rate was far below target. If PulsePay counts budget in "bad minutes", how much of the month's budget did one night burn, and what does the budget policy say happens next?

<details><summary>Answer</summary>

A 99.9% target over 30 days allows 0.1% of 43,200 minutes, which is 43.2 bad minutes. The blackout produced 45, so one night burned about 104% of the month's budget. Under the error-budget policy Sharad signs in month 2, an exhausted budget pauses feature releases for that service until the rolling 30-day window recovers, and the next sprint's top items are the reliability fixes from the postmortem: the canary stage and the checkout SLI alert. Counting by requests instead of minutes gives a bigger number (about 170,000 failed attempts against a budget of 30,000 failures in 30 million requests), but the same conclusion. [Chapter 4](#sre-slos) compares the two ways of counting.

</details>

## The cross-link map

This track has one rule above all others: **explain reliability once, here, and link to the code where it lives.** When a chapter touches something another track already implements, it does three things:

1. It explains the signal, the maths or the decision.
2. It doesn't rebuild the other track's code.
3. It adds a callout linking to the exact section, like this:

> 🔗 **Deep dive:** How a Service Bus message carries its trace context in a .NET service is in [Services Ch 4 · Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus).

Here's which tracks feed which parts of this one:

```mermaid
flowchart LR
  subgraph here["Observability and SRE track"]
    c13["Chapters 1 to 3<br/>signals, OpenTelemetry, async traces"]
    c45["Chapters 4 and 5<br/>SLOs and burn-rate alerts"]
    c67["Chapters 6 and 7<br/>Azure Monitor, cost, KQL"]
    c89["Chapters 8 and 9<br/>incidents, postmortems, chaos"]
  end
  sv["Services track<br/>correlation IDs, war-room KQL"]
  ms["Messaging track<br/>lag, DLQs, 3 AM playbook"]
  k8["Kubernetes and AKS track<br/>probes, autoscaling, GitOps"]
  az["Azure Infrastructure track<br/>ops baseline, BCDR, cost"]
  sd["System Design and Design Patterns<br/>resilience, multi-region"]
  ll["LLMOps and Data Engineering<br/>AI telemetry, data SLOs"]
  sc["Security track<br/>security incident response"]
  sv -.->|"service code"| c13
  ms -.->|"queue telemetry"| c13
  ms -.->|"messaging SLOs"| c45
  k8 -.->|"cluster signals"| c67
  az -.->|"workspace design"| c67
  sd -.->|"patterns under test"| c89
  ll -.->|"specialised signals"| c45
  sc -.->|"breach response"| c89
```

The tables below list every topic this track links out to, the exact sections, and what this track centralises instead of repeating. If you've read the linked section, skip to the right-hand column in the chapter.

### Services and messaging

| Topic | Where the service-specific code lives | What this track centralises |
|---|---|---|
| **Correlation IDs and W3C Trace Context** | [Services Ch 4 · Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words); [Services Ch 4 · W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) | The OpenTelemetry context model, propagators, baggage and what each costs ([Ch 2](#sre-otel)) |
| **What breaks propagation** | [Services Ch 4 · Propagation: the hard part](#services-observability/h-propagation-the-hard-part); [Services Ch 4 · What breaks propagation](#services-observability/h-what-breaks-propagation-the-usual-suspects) | Async boundaries in depth: message properties, span links, batch consumers and Event Hubs checkpoints ([Ch 3](#sre-async-tracing)) |
| **Trace context through Service Bus** | [Services Ch 4 · Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus) | The vanished-payout investigation and the KQL that finds the gap ([Ch 3](#sre-async-tracing), [Ch 7](#sre-kql)) |
| **Sampling, first pass** | [Services Ch 4 · Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything) | Head vs tail sampling, the Collector's tail-sampling processor and the [sampling chooser](#sre-cheatsheet) ([Ch 2](#sre-otel)) |
| **Structured logging** | [Services Ch 4 · Structured logging: logs that machines can query](#services-observability/h-structured-logging-logs-that-machines-can-query); [Step 3: structured logs with scopes](#services-observability/h-step-3-structured-logs-with-scopes) | Logs as one of four signals, the OpenTelemetry logs bridge, and what to keep at which price ([Ch 1](#sre-pillars), [Ch 6](#sre-azure-monitor)) |
| **War-room KQL, first pass** | [Services Ch 4 · Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room) | KQL for forensics from first principles, `make-series`, anomaly detection and the 30-plus snippets in the [cheat sheet](#sre-cheatsheet) ([Ch 7](#sre-kql)) |
| **SLOs and incidents, first pass** | [Services Ch 11 · SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets); [Services Ch 11 · Incidents: who does what](#services-scale/h-incidents-who-does-what-when-it-s-on-fire); [Services Ch 11 · Step 6: SLOs you can see](#services-scale/h-6-slos-you-can-see-and-alerts-that-mean-something) | SLO targets and their cost, the budget policy, burn-rate maths and incident command in depth ([Ch 4](#sre-slos), [Ch 5](#sre-burn-rate), [Ch 8](#sre-incident-command)) |
| **Chaos Studio, first pass** | [Services Ch 11 · Step 8: chaos engineering with Azure Chaos Studio](#services-scale/h-8-chaos-engineering-with-azure-chaos-studio) | Hypotheses, blast radius, the fault catalogue, GameDays and the current state of Chaos Studio ([Ch 9](#sre-postmortems-chaos)) |
| **Dead-letter queues and poison messages** | [Messaging · Dead-letter queues: the lost property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office); [Messaging · What makes a message poison](#messaging-failures/h-what-makes-a-message-poison) | DLQ depth and age as SLIs for the payouts journey, and when a DLQ alert should page ([Ch 3](#sre-async-tracing), [Ch 5](#sre-burn-rate)) |
| **Messaging operations and the 3 AM playbook** | [Messaging · Consumer lag: four shapes, four fixes](#messaging-operations/h-consumer-lag-four-shapes-four-different-fixes); [SLOs for a messaging system](#messaging-operations/h-slos-for-a-messaging-system); [Page or ticket?](#messaging-operations/h-page-or-ticket); [The 3 AM playbook](#messaging-operations/h-7-the-3-am-playbook) | Freshness SLOs for asynchronous journeys (payouts within 15 minutes), and the same page-or-ticket rule applied to every alert ([Ch 4](#sre-slos), [Ch 5](#sre-burn-rate)) |
| **Postmortems, first pass** | [Messaging · Blameless postmortems](#messaging-operations/h-blameless-postmortems); [Messaging · The postmortem template](#messaging-operations/h-the-postmortem-template) | The full blameless method, contributing factors and action items that get done ([Ch 9](#sre-postmortems-chaos)) |

### Kubernetes and AKS

| Topic | Where the platform-specific detail lives | What this track centralises |
|---|---|---|
| **Probes and the termination race** | [Kubernetes Ch 3 · Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences); [Kubernetes Ch 3 · The termination sequence](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) | Why a passing readiness probe proved nothing on blackout night, and what a synthetic check of the journey adds ([Ch 1](#sre-pillars)) |
| **CPU throttling behind a calm graph** | [Kubernetes Ch 3 · CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) | Saturation signals that resource averages hide, and the trace view that exposes them ([Ch 1](#sre-pillars), [Ch 7](#sre-kql)) |
| **Autoscaling** | [Kubernetes Ch 9 · The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula); [Kubernetes Ch 9 · KEDA: 0 to 500 order workers on queue depth](#k8s-autoscaling/h-keda-0-to-500-order-workers-on-queue-depth) | Scaling signals as SLIs; why "pods at maximum" is a ticket, not a page ([Ch 5](#sre-burn-rate)) |
| **GitOps and canaries that judge themselves** | [Kubernetes Ch 10 · Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) | The SLO-based analysis Mandar's canary runs, and the error-budget gate on deploys ([Ch 4](#sre-slos), [Ch 5](#sre-burn-rate)) |

### Azure infrastructure

| Topic | Where the platform detail lives | What this track centralises |
|---|---|---|
| **The operations baseline** | [Azure Infrastructure Ch 9 · Azure Monitor: one agent, one rule, one destination](#az-ops-hybrid/h-azure-monitor-one-agent-one-rule-one-destination); [Ch 9 · Log Analytics workspace design](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team) | Application telemetry on top of that baseline: table plans, DCR transformations and the cost of every signal ([Ch 6](#sre-azure-monitor)) |
| **Composite SLA maths** | [Azure Infrastructure Ch 7 · Composite SLAs: the maths every architect must do by hand](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand) | Why an SLO is measured at the user, not multiplied from vendor SLAs, and how the two numbers relate ([Ch 4](#sre-slos)) |
| **Failover and DR drills** | [Azure Infrastructure Ch 7 · DR drills and runbooks](#az-bcdr/h-dr-drills-and-runbooks); [Ch 7 · RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) | Zone-failure GameDays with Chaos Studio, and how a DR drill becomes a chaos experiment with a hypothesis ([Ch 9](#sre-postmortems-chaos)) |
| **Front Door and health probes** | [Azure Infrastructure Ch 5 · Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors); [Ch 5 · Azure Front Door: the anycast edge](#az-load-balancing/h-azure-front-door-the-anycast-edge) | Edge metrics as the first SLI source, and why blackout night's 504s at the edge were the only honest signal ([Ch 1](#sre-pillars), [Ch 4](#sre-slos)) |
| **Cost visibility** | [Azure Infrastructure Ch 8 · Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible) | The Log Analytics bill specifically: table plans, commitment tiers, DCR filtering and ingestion KQL ([Ch 6](#sre-azure-monitor)) |

### System design and design patterns

| Topic | Where the pattern lives | What this track centralises |
|---|---|---|
| **Timeouts, retries, circuit breakers, bulkheads** | [System Design Ch 8 · Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation); [Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [Design Patterns Ch 9 · Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker); [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead); [System Design Ch 8 · Hedged requests](#sd-resilience/h-hedged-requests-taming-tail-latency) | How you see these patterns working in traces and metrics, why p99 is the SLI that exposes them, and how you prove them with fault injection ([Ch 7](#sre-kql), [Ch 9](#sre-postmortems-chaos)) |
| **Double retries** | [Design Patterns Ch 9 · Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) | Spotting retry storms in dependency telemetry with one KQL query ([cheat sheet](#sre-cheatsheet), [Ch 7](#sre-kql)) |
| **Proving resilience** | [Design Patterns Ch 9 · Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) | The GameDay method, the steady-state hypothesis and abort conditions tied to the SLO ([Ch 9](#sre-postmortems-chaos)) |
| **Multi-region design** | [System Design Ch 11 · Failover and failback runbooks](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button); [Ch 11 · DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days) | Observing two regions as one product: per-region SLIs, a global SLO and the Tier 3 multi-region observability questions ([Ch 4](#sre-slos), [Tier 3](#sre-interview-tier3)) |

### Databases

| Topic | Where the engine detail lives | What this track centralises |
|---|---|---|
| **Slow queries and plans** | [Databases Ch 3 · Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder); [Ch 3 · Query Store runtime statistics in Log Analytics](#db-execution-plans/h-9-azure-monitor-query-store-runtime-statistics-in-log-analytics) | How a database dependency shows up in a trace, and when to hand over from the trace to Query Store ([Ch 7](#sre-kql)) |
| **Blocking and deadlocks** | [Databases Ch 4 · Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock); [Ch 4 · KQL: deadlocks and blocking from diagnostic logs](#db-concurrency/h-11-kql-deadlocks-and-blocking-from-diagnostic-logs) | The "low DTU, high latency" pattern: waiting isn't working, and how to see it from the application side ([Ch 1](#sre-pillars), [Tier 3](#sre-interview-tier3)) |

### LLMOps, data and AI operations

| Topic | Where the specialised telemetry lives | What this track centralises |
|---|---|---|
| **LLM telemetry and GenAI conventions** | [LLMOps Ch 7 · OpenTelemetry GenAI semantic conventions](#llmops-telemetry/h-opentelemetry-genai-semantic-conventions); [Ch 7 · Latency anatomy: TTFT, TPOT and token burn](#llmops-telemetry/h-latency-anatomy-ttft-tpot-and-token-burn) | The OpenTelemetry foundations those conventions build on: spans, attributes, sampling and the Collector ([Ch 2](#sre-otel)) |
| **The two distros** | [LLMOps Ch 7 · The Microsoft OpenTelemetry Distro vs the Azure Monitor Distro](#llmops-telemetry/h-the-microsoft-opentelemetry-distro-vs-the-azure-monitor-distro) | The full picture for every language and the migration path from classic SDKs and OpenCensus ([Ch 2](#sre-otel)) |
| **Redaction and tail sampling in the Collector** | [LLMOps Ch 7 · The OpenTelemetry Collector: second redaction pass and tail sampling](#llmops-telemetry/h-5-the-opentelemetry-collector-second-redaction-pass-and-tail-sampling) | The Collector pipeline as a general design: agent and gateway tiers, processor order and load-balanced tail sampling ([Ch 2](#sre-otel)) |
| **Data freshness SLOs** | [Data Engineering Ch 8 · Freshness and correctness: SLAs, SLOs and error budgets](#de-quality-governance/h-freshness-and-correctness-slas-slos-and-error-budgets); [Data Engineering Tier 3 · Q54 data SLO programme](#de-interview-tier3/h-q54-design-a-data-slo-programme-for-omniretail-where-do-you-start-and-what-do-you-measure) | The general SLO method those data SLOs apply: SLI choice, windows, budgets and policy ([Ch 4](#sre-slos)) |
| **AI-assisted on-call** | [Agentic SDLC Ch 7 · Part 3: the on-call SRE agent](#agentic-deploy-sre/h-part-3-the-on-call-sre-agent); [Ch 7 · Part 7: post-incident reviews the agent drafts and humans own](#agentic-deploy-sre/h-part-7-post-incident-reviews-the-agent-drafts-and-humans-own); [Agentic Tier 2 · Q38 on-call SRE agent vs Azure SRE Agent](#agentic-interview-tier2/h-q38-how-would-you-design-an-on-call-sre-agent-and-how-does-it-compare-with-azure-sre-agent) | Where an agent fits in incident command (scribe, investigator, never commander), and where Azure SRE Agent sits as an option ([Ch 8](#sre-incident-command)) |

### Security and governance

| Topic | Where it lives | What this track centralises |
|---|---|---|
| **Security incident response** | [Security Ch 9 · Security incident response: the lifecycle](#sec-devsecops/h-security-incident-response-the-lifecycle); [Ch 9 · Template 4: incident severity and response matrix](#sec-devsecops/h-template-4-incident-severity-and-response-matrix); [Ch 9 · Post-incident review](#sec-devsecops/h-post-incident-review-fix-the-system-not-the-person) | Availability and latency incidents: the same roles, different first moves; when an SRE incident becomes a security one ([Ch 8](#sre-incident-command)) |
| **Hunting with KQL** | [Security Ch 9 · Hunting with KQL in Microsoft Sentinel](#sec-devsecops/h-7-hunting-with-kql-in-microsoft-sentinel) | The same language for reliability forensics, with the operation ID as the join key ([Ch 7](#sre-kql)) |
| **FinOps, the why** | [Enterprise Architecture Ch 9 · Unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments); [EA · Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts) | Telemetry cost per thousand checkouts as Aparna's unit metric ([Ch 6](#sre-azure-monitor)) |
| **SLOs as a negotiation tool** | [Services principal interview · Q48 SLOs and error budgets as a negotiation tool](#services-interview-principal/h-q48-how-do-you-use-slos-and-error-budgets-as-a-negotiation-tool-between-product-and-engineering) | The full error-budget policy, signed by Vidya and Chandrakant, with the exceptions written down ([Ch 4](#sre-slos)) |

The [Azure Services Field Guide](#azs-story) will link back here for per-service monitoring.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The PulsePay story and cross-link map](#sre-story) | The premise, cast, crisis map, telemetry estate and every link out of this track (you are here) |
| — | [SRE and KQL cheat sheet](#sre-cheatsheet) | Signal and sampling choosers, SLO and burn-rate tables, table plans, 30-plus KQL snippets, incident roles and rules of thumb on one page |
| 1 | [Monitoring vs observability: logs, metrics, traces and profiles](#sre-pillars) | The blackout, the four signals, structured logs, cardinality and golden signals |
| 2 | [OpenTelemetry end to end: SDKs, the Collector and sampling](#sre-otel) | One API, the two distros, the Collector pipeline and head vs tail sampling |
| 3 | [Tracing across async boundaries](#sre-async-tracing) | The vanished payout: context in messages, span links and batch consumers |
| 4 | [SLIs, SLOs, SLAs and error budgets](#sre-slos) | Percentiles, targets and their cost, budgets and the policy that ends the war |
| 5 | [Multi-window, multi-burn-rate alerting](#sre-burn-rate) | From 400 alerts a night to two page rules per SLO |
| 6 | [Azure Monitor architecture and cost](#sre-azure-monitor) | Workspaces, table plans, DCR transformations, managed Prometheus and Grafana |
| 7 | [KQL for production forensics](#sre-kql) | Live-outage queries, `make-series`, anomalies and the exec dashboard |
| 8 | [Calm incident command and on-call](#sre-incident-command) | Roles, severity, status-page cadence, handovers and toil |
| 9 | [Blameless postmortems and chaos engineering](#sre-postmortems-chaos) | The rewrite of a blaming draft, and the first GameDay with Chaos Studio |
| I | [Interview bank · Tier 1](#sre-interview-tier1) | Signals, OpenTelemetry, SLOs and KQL basics (Q1 to Q16) |
| II | [Interview bank · Tier 2](#sre-interview-tier2) | Sampling, burn rates, cardinality, cost and incident command (Q17 to Q38) |
| III | [Interview bank · Tier 3](#sre-interview-tier3) | Multi-region observability, chaos and live outage forensics (Q39 to Q56) |

The whole track on one page:

```mermaid
mindmap
  root((Observability and SRE))
    Signals
      Logs metrics traces
      Profiles in Alpha
      Cardinality
      Golden signals
    OpenTelemetry
      API SDK Collector
      Two Microsoft distros
      Head and tail sampling
      Async context
    Reliability targets
      SLIs and SLOs
      Error budgets
      Burn-rate alerts
      Budget policy
    Azure Monitor
      Table plans
      DCR transformations
      Managed Prometheus
      KQL forensics
    People and practice
      Incident command
      Status pages
      Blameless postmortems
      Chaos and GameDays
```

And the eight months as a plan, the way Sayali tracked it:

```mermaid
gantt
  title PulsePay SRE programme by week, illustrative
  dateFormat YYYY-MM-DD
  axisFormat wk %W
  section Signals
  Checkout SLI and deploy markers     :done, a1, 2000-01-03, 14d
  Structured logs and label rules     :done, a2, 2000-01-10, 28d
  section OpenTelemetry
  One SDK through the distros         :done, b1, 2000-01-17, 42d
  Collector gateway and tail sampling :done, b2, 2000-01-31, 35d
  Async context on queues             :done, b3, 2000-02-07, 28d
  section SLOs and alerts
  SLOs and budget policy              :done, c1, 2000-02-28, 28d
  Burn-rate alerts and clean-up       :done, c2, 2000-03-27, 35d
  section Platform and cost
  Table plans and DCR filters         :done, d1, 2000-04-24, 28d
  Query pack and exec dashboard       :done, d2, 2000-05-22, 28d
  section Practice
  Incident roles and status cadence   :done, e1, 2000-06-19, 35d
  Postmortems and first GameDay       :active, e2, 2000-08-07, 42d
```

The axis counts weeks from the blackout. In the chapters, time is always relative: week 1, month 3, month 8.

## Choose your reading path

Start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Developer<br/>1, 2, 3, then the KQL<br/>half of the cheat sheet"]
  p2["SRE or platform engineer<br/>story, 2, 4, 5, 6, 7,<br/>then 8 and 9"]
  p3["Engineering manager or lead<br/>story, 4, 8, 9,<br/>then 5 for the alert clean-up"]
  p4["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"I instrument the code"| p1
  q -->|"I run the platform"| p2
  q -->|"I own the outcomes"| p3
  q -->|"I have an interview"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **A developer** | This page → [1](#sre-pillars) → [2](#sre-otel) → [3](#sre-async-tracing) → [7](#sre-kql) → [cheat sheet](#sre-cheatsheet) | You add the spans, the attributes and the log fields. Start with what a signal is for and what a label costs, then learn to find your own service in a trace. |
| **An SRE or platform engineer** | This page → [2](#sre-otel) → [4](#sre-slos) → [5](#sre-burn-rate) → [6](#sre-azure-monitor) → [7](#sre-kql) → [8](#sre-incident-command) → [9](#sre-postmortems-chaos) | You run the Collector, the workspace and the rota. The SLO and alerting chapters change what you build; the cost chapter changes what you keep. |
| **An engineering manager or lead** | This page → [4](#sre-slos) → [8](#sre-incident-command) → [9](#sre-postmortems-chaos) → [5](#sre-burn-rate) | You own the release argument, the on-call health and the review culture. Those are decisions, not tools. |
| **Preparing for an interview** | [Cheat sheet](#sre-cheatsheet) → [Tier 1](#sre-interview-tier1) → [Tier 2](#sre-interview-tier2) → [Tier 3](#sre-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: monitoring vs observability, SLO vs SLA, head vs tail sampling, burn rate vs threshold, span link vs parent. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's signal chooser | Explain the blackout: why every dashboard was green, and which one signal would have shown it in a minute |
| 2 | Chapter 1 | Define the four signals and the golden signals; explain why `MerchantId` belongs on a span, not a metric label |
| 3 | Chapter 2 | Draw the Collector pipeline from memory; choose head or tail sampling for checkout and justify it |
| 4 | Chapter 3 | Explain how a trace crosses a Service Bus queue, and when you need a span link instead of a parent |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 4 and 5 | Recite the error budget for 99.9% per 30 days; derive the 14.4 burn rate from first principles |
| 7 | Chapters 6 and 7 | Pick a table plan for debug logs, audit logs and request telemetry; write the p99-by-dependency query without notes |
| 8 | Tier 2 bank | Three minutes per answer, trade-offs first |
| 9 | Chapters 8 and 9 | Run the first 15 minutes of a SEV1 out loud; rewrite a blaming sentence as a contributing factor |
| 10 | Tier 3 bank | The hidden-bottleneck question in full: p99 breaching, CPU, memory and DTUs under 30%, error rate 0%, and five minutes to find it |

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Monitoring** | Watching for failures you already know how to describe, with predefined checks and dashboards | [Ch 1](#sre-pillars) |
| **Observability** | Being able to ask new questions about your system's behaviour from its outputs, without shipping new code | [Ch 1](#sre-pillars) |
| **Log** | A timestamped record of an event; useful when structured as fields, painful as free text | [Ch 1](#sre-pillars) |
| **Metric** | A number measured over time, aggregated, cheap to store and fast to alert on | [Ch 1](#sre-pillars) |
| **Trace** | The path of one request through every service it touched, made of spans | [Ch 1](#sre-pillars), [Ch 2](#sre-otel) |
| **Span** | One timed operation inside a trace, with a parent, attributes and a status | [Ch 2](#sre-otel) |
| **Profile** | Where a process spends CPU or memory, down to the function. OpenTelemetry profiles are in public Alpha. | [Ch 1](#sre-pillars) |
| **Cardinality** | The number of distinct values a label or dimension can take; multiplied across labels, it sets the number of metric series | [Ch 1](#sre-pillars) |
| **Golden signals** | Latency, traffic, errors and saturation: the four questions for any user-facing service | [Ch 1](#sre-pillars) |
| **RED and USE** | Rate, errors, duration for services; utilisation, saturation, errors for resources | [Ch 1](#sre-pillars) |
| **OpenTelemetry (OTel)** | The vendor-neutral standard for generating and exporting telemetry: API, SDKs, the OTLP protocol and the Collector | [Ch 2](#sre-otel) |
| **Collector** | A standalone process that receives, processes and exports telemetry, through pipelines of receivers, processors and exporters | [Ch 2](#sre-otel) |
| **Distro** | A packaged OpenTelemetry SDK with defaults and exporters for one back end, such as Azure Monitor | [Ch 2](#sre-otel) |
| **Context propagation** | Carrying the trace ID and parent span ID from one service to the next, in HTTP headers or message properties | [Ch 2](#sre-otel), [Ch 3](#sre-async-tracing) |
| **W3C Trace Context** | The standard `traceparent` and `tracestate` headers that carry trace context | [Ch 2](#sre-otel) |
| **Span link** | A reference from one span to another trace, used when one operation has many causes, such as a batch of messages | [Ch 3](#sre-async-tracing) |
| **Head sampling** | Deciding whether to keep a trace at its start, before you know how it ends | [Ch 2](#sre-otel) |
| **Tail sampling** | Deciding after the trace finishes, so you can keep every error and every slow trace | [Ch 2](#sre-otel) |
| **SLI** | Service level indicator: a measured ratio of good events to valid events | [Ch 4](#sre-slos) |
| **SLO** | Service level objective: a target for an SLI over a window, such as 99.9% over 30 days | [Ch 4](#sre-slos) |
| **SLA** | Service level agreement: a contract with consequences, always looser than the SLO behind it | [Ch 4](#sre-slos) |
| **Error budget** | The amount of unreliability an SLO allows: 1 minus the target, over the window | [Ch 4](#sre-slos) |
| **Error-budget policy** | The written agreement on what happens when the budget is spent | [Ch 4](#sre-slos) |
| **Percentile (p50, p95, p99)** | The value below which that share of measurements fall; p99 is the experience of the slowest 1% | [Ch 4](#sre-slos) |
| **Burn rate** | How fast you're spending the error budget, relative to spending it evenly over the window; 1 means exactly on budget | [Ch 5](#sre-burn-rate) |
| **Multi-window, multi-burn-rate alert** | An alert that fires only when both a long and a short window exceed the burn-rate threshold | [Ch 5](#sre-burn-rate) |
| **Symptom-based alert** | An alert on what users feel, such as failed checkouts, rather than on a possible cause, such as CPU | [Ch 5](#sre-burn-rate) |
| **Log Analytics workspace** | The Azure Monitor store for logs, queried with KQL; PulsePay's is `law-pulsepay-prod` | [Ch 6](#sre-azure-monitor) |
| **Table plan** | Analytics, Basic or Auxiliary / Lake: how a table is billed, retained, queried and whether it can drive alerts | [Ch 6](#sre-azure-monitor) |
| **DCR** | Data collection rule: defines what's collected, its schema, a KQL transformation and its destination | [Ch 6](#sre-azure-monitor) |
| **Azure Monitor workspace** | The store for managed Prometheus metrics; PulsePay's is `amw-pulsepay` | [Ch 6](#sre-azure-monitor) |
| **KQL** | Kusto Query Language, used across Log Analytics, Application Insights, Resource Graph and Sentinel | [Ch 7](#sre-kql) |
| **Operation ID** | Application Insights' name for the trace ID; the join key across requests, dependencies, traces and exceptions | [Ch 7](#sre-kql) |
| **Incident commander (IC)** | The one person who coordinates an incident; they don't debug | [Ch 8](#sre-incident-command) |
| **Severity (SEV1 to SEV4)** | A shared scale for how bad an incident is, which sets who's called and how often you update | [Ch 8](#sre-incident-command) |
| **Toil** | Manual, repetitive, automatable operational work that grows with the service and has no lasting value | [Ch 8](#sre-incident-command) |
| **MTTD and MTTR** | Mean time to detect and mean time to restore; useful trends, poor targets on their own | [Ch 8](#sre-incident-command) |
| **Blameless postmortem** | A written review that looks for contributing factors in the system, not a person to blame | [Ch 9](#sre-postmortems-chaos) |
| **Chaos engineering** | Running controlled experiments that inject faults to test a hypothesis about how the system behaves | [Ch 9](#sre-postmortems-chaos) |
| **GameDay** | A planned session where a team runs chaos experiments and practises its incident response | [Ch 9](#sre-postmortems-chaos) |
| **Blast radius** | How much of the system, and how many users, a fault or experiment can affect | [Ch 9](#sre-postmortems-chaos) |

## A promise before you begin

This track won't tell you that reliability is everyone's job and leave it there. It'll show you exactly which number answers which question: what the trace proves, what the metric can't, what the SLO decides, and what a human must still judge.

It also won't pretend PulsePay gets everything right. The first fix for missing traces, sampling everything, trips the daily cap and leaves no traces at all on the night they're needed. A cost-saving table move silences the one alert that watched bank acknowledgements. The first postmortem draft blames a person. That's what building a reliability practice looks like from the inside.

The goal isn't to memorise every Azure Monitor setting. It's to look at any system and ask, for each user journey: how would we know it's broken, how fast, how much is acceptable, and who acts when it is?

Back to week 1. Forty-five minutes, fifteen engineers, every dashboard green. Let's start with why.

**Next:** [Chapter 1 · Monitoring vs observability: logs, metrics, traces and profiles](#sre-pillars)

## Sources

- Google, *Site Reliability Engineering* and *The Site Reliability Workbook*, especially the chapters on SLOs, alerting on SLOs, being on call, incident response and postmortem culture (sre.google/books).
- Google, *The Site Reliability Workbook*, chapter 5 "Alerting on SLOs", Table 5-8, multiwindow multi-burn-rate thresholds (sre.google/workbook/alerting-on-slos).
- OpenTelemetry, specification status and signal maturity (opentelemetry.io/docs/specs/status).
- OpenTelemetry blog, profiles public Alpha, March 2026 (opentelemetry.io/blog/2026/profiles-alpha).
- W3C, Trace Context recommendation (w3.org/TR/trace-context).
- Microsoft Learn: enable Azure Monitor OpenTelemetry and the Microsoft OpenTelemetry Distro (learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable).
- Microsoft Learn: migrate from Application Insights classic SDKs to OpenTelemetry (learn.microsoft.com/azure/azure-monitor/app/migrate-to-opentelemetry).
- Microsoft Learn: Log Analytics table plans (learn.microsoft.com/azure/azure-monitor/logs/logs-table-plans).
- Microsoft Learn: data collection transformations (learn.microsoft.com/azure/azure-monitor/essentials/data-collection-transformations).
- Microsoft Learn: Azure Monitor managed service for Prometheus and Azure Managed Grafana overviews (learn.microsoft.com/azure/azure-monitor, learn.microsoft.com/azure/managed-grafana).
- Microsoft Learn: Kusto Query Language reference (learn.microsoft.com/kusto/query).
- Microsoft Learn: Azure Chaos Studio documentation (learn.microsoft.com/azure/chaos-studio).
- Microsoft Tech Community: Azure SRE Agent general availability announcement, March 2026 (techcommunity.microsoft.com).
- Charity Majors, Liz Fong-Jones and George Miranda, *Observability Engineering* (O'Reilly, 2022).
- Alex Hidalgo, *Implementing Service Level Objectives* (O'Reilly, 2020).
