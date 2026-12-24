---
title: The PulsePay story and cross-link map
track: Observability and SRE
date: 2026-12-02
summary: The story, the people, the list of crises and the monitoring setup behind an observability and SRE course taught through one company, plus a map of where each service's monitoring topics are on this site and what this track explains in one place.
---

It's 02:58 on a Thursday. The support phone rings at PulsePay, a payment company. The caller works for an online shop, and the shop's big sale has stopped selling. Nobody at PulsePay knows about it yet. After this page, you can tell the story of that night, and you know the people in it. You can also find the chapter for the problem on your own desk.

## Learning objectives

After reading this page, you'll be able to:

- Describe what went wrong in the PulsePay blackout and why nobody saw it
- Recognise the people and systems that appear in later chapters
- Find the chapter that covers the problem you have
- Choose a reading path that fits your role

## In short

This track teaches **observability and site reliability engineering (SRE)**. Observability means you can tell what a system is doing from the data it sends out. SRE means engineering work that keeps a service reliable.

One story teaches all of it. You are the new principal SRE (a very senior one) at **PulsePay**, a payments company. It has just lost 45 minutes of checkouts, and every dashboard stayed green.

This track is the **one main place on this site for observability and reliability**. Other tracks keep the monitoring data that belongs to their own topic:

- correlation IDs in the Services track;
- consumer lag in the Messaging track;
- probes in the Kubernetes track;
- LLM traces in the LLMOps track.

This page shows where each of those is. It also shows what this track explains once, so the others do not have to.

Every chapter follows the same steps:

- a 3:00 AM outage;
- how things work inside;
- limits and bad habits;
- templates and queries you can copy;
- how to build it in Azure and in code.

By the end, you can turn "the site feels slow" into a number, a trace and a named service in under five minutes. You can also defend an SLO to a product director, an operations head and an interview panel.

## Words you need

| Word | Simple meaning |
|---|---|
| Observability | Being able to tell what a system is doing from the data it sends out |
| SRE | Site reliability engineer, or the engineering work that keeps a service reliable |
| Telemetry | The logs, metrics and traces that software sends out |
| Log | A record of one event, with its time |
| Metric | A number measured again and again over time |
| Trace | The path of one request through all the services it touched |
| Span | One timed step inside a trace |
| Acquirer | The bank-side company that processes card payments |
| Pod | One running copy of a service in Kubernetes |
| Connection pool | A fixed set of open connections that requests share |
| Canary | Give a change to a small part of traffic first, and check it |
| SLI | A measured share of good events, such as successful checkouts |
| SLO | The target for an SLI over a time period |
| Error budget | How much failure the SLO allows |
| Page | An alert that wakes a person up |

## Week 1: the blackout

It's your fourth day at PulsePay. The night looks like any other night.

> [!IMPORTANT]
> A service that is waiting uses almost no CPU. Calm resource graphs don't prove that users are fine.

### Thursday, 02:44: a one-line change

You started at PulsePay on Monday. You have a laptop, a badge and permission to read everything. You do not yet know where anything is.

On Wednesday, the card acquirer's test team complained. PulsePay's test environment opened too many sockets (network connections) to them.

- Amit, a backend engineer on `payments-svc`, took the task.
- He added one setting to the shared configuration file: `AcquirerClient:MaxConnectionsPerServer`, set to 4. It is the most connections each pod may hold to the acquirer.
- He meant it for the test (sandbox) profile. A colleague approved the one-line change.
- But the configuration system joins profiles in an order nobody has written down. So the value also reaches production, where each pod had been allowed 200.

At PulsePay, configuration does not go through the deployment pipeline (the automated release steps). A script pushes it. There is no canary, no automatic rollback and no deployment marker on any dashboard.

At 02:44 on Thursday, the script sends the change to all six `payments-svc` pods at once. Every pod passes its readiness probe (a health check). The probe only asks "is the process up?", and the process is up.

### 02:47: green dashboards, failing checkouts

Three in the morning is usually quiet. Tonight a fashion shop is running a midnight flash sale (a short, big discount sale) across several European time zones. Normal overnight EU traffic adds the rest. Together it is about **140 card authorisations a second** (an authorisation asks the bank to approve a payment).

- Each call to the acquirer takes about 350 ms.
- So four connections let one pod complete about 11 calls a second.
- Six pods complete about 69.

Only about half of the requests can be served. The rest wait in a queue inside `payments-svc` for a free connection. Nothing crashes. Waiting is not an error, so nothing logs one. The service just gets slow.

`checkout-api` calls `payments-svc` with a timeout (maximum wait) of ten seconds. From 02:47, the first calls start to reach it. Shoppers on the shops' sites see "Something went wrong, please try again." Many of them do try again, which adds more requests to the queue.

Here is one failed checkout. It was rebuilt a week later from the few logs that were left:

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

Look at step 6 and the note after it together. `checkout-api` stopped waiting after ten seconds. `payments-svc` then cancelled the call that was still waiting for a connection.

It wrote one plain-text line: `Error calling acquirer: The operation was canceled.` The line had no merchant, no trace ID, no pool name and no wait time.

No money moved, because the authorisation was never sent. But the shopper's retry joined the same queue. A payment retry is only safe with an idempotency key (an ID that stops a double charge). The Services track's chapter on [idempotency and sagas](#services-resilience) explains why. This track asks the other question: **why did nobody see it?**

The `#alerts` Slack channel has its usual night-time noise, about **400 alerts a night**:

- CPU over 80% on a node (one server);
- a pod restart;
- "exception logged";
- a queue over a fixed length.

Not one of them watches checkouts. Everyone muted the channel weeks ago.

Anjali is on call (she must answer problems tonight). Nobody at PulsePay notices first. At 02:58, the flash-sale merchant (the shop) phones PulsePay's support line. At 03:04, support phones Anjali. At 03:09, she opens a bridge call (a group call for the incident).

### 03:09: fifteen people, one bridge, no map

By 03:15, fifteen engineers are on the call. You join too, with your camera off, to listen.

Each team opens its own dashboard and says what it sees:

- The database team: Azure SQL DTUs at 30%. Fine.
- The platform team: AKS nodes at 22% CPU and 40% memory. Fine.
- The cache team: Azure Managed Redis hit rate normal. Fine.
- The edge team (the front entry point): Front Door is returning 504s (timeout errors), but Front Door is "just passing them on".
- The fraud team: `fraud-svc` latency normal. Fine.
- The payments team: `payments-svc` pods all running, no restarts, CPU 18% (down from 31%), memory 41%. Fine.
- The "Checkout health" dashboard built for the sales team: "No data", as it has said for two weeks.

Every dashboard is green. About half of checkout attempts are failing.

The people on the call argue about ideas. The `checkout-api` team blames `payments-svc`. The `payments-svc` team points at CPU 18% and says they are hardly working. Somebody blames the acquirer.

Pankaj, the head of operations, asks three times who owns checkout from start to finish. Nobody answers, because the honest answer is "nobody".

The logs do not help:

- they are free text, different in every service;
- there is no shared ID to follow one request from the browser to the acquirer;
- three services use three different tracing libraries;
- the `checkout-api` trace stops where it reaches `payments-svc`.

At 03:22, someone restarts `checkout-api`. This makes things worse for two minutes while the new pods warm up. At 03:27, Amit joins the call and reads the chat history. He says quietly: "I pushed a config change to `payments-svc` at 02:44. It touched the acquirer client. Could that be it?"

It is. The push script undoes the change at 03:29. The pods pick up the old value, and the queue empties. At 03:32, checkouts work again.

Nobody updated the status page (the public page that shows if the service works). It said "All systems operational" for the whole 45 minutes. Kavya, who handles messages to customers, found out at breakfast, from a merchant's post on social media.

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
  03.27 : Amit raises his own 02.44 change
  03.29 : Config rolled back
  03.32 : Checkout recovers : status page never changed
```

> **Aha!** Every dashboard measured the machines. Nothing measured checkouts. A service that is waiting uses almost no CPU. So a saturation problem (something is full, and work must wait) can hide behind very calm resource graphs. That is the first lesson of [Chapter 1](#sre-pillars). It is also the centre of a Tier 3 interview question: p99 is too slow, while CPU, memory and DTUs are all under 30%.

### Thursday morning: Amit

You find Amit later on Thursday morning. He has not slept much. He has written a two-page apology to the payments team, and he wants to know if he should send it.

You ask him three questions:

- Did a reviewer approve the change? Yes.
- Did it go through the deployment pipeline? No. Configuration goes out through a push script.
- Did anything compare the new pods with the old ones before they took all the traffic? No.

"Then the system released it," you tell him. "You changed a number. The system let that number reach every production pod at once, in the middle of a flash sale. Nothing was watching what merchants saw. And at 03:27 you said it out loud, and that ended the outage. We will fix the system. Don't send the apology. Help us write the canary instead."

He does. By month 2, Amit is the strongest supporter of progressive delivery (releasing in small steps) on the payments team. He also writes PulsePay's first canary check that uses an SLO to pass or fail a release.

> **Watch out!** Your incident review may produce a person's name instead of a control (a safety check). Then the same incident comes back next quarter with a different name. Amit is in this track because he made the change. He is never shown as the cause. [Chapter 9](#sre-postmortems-chaos) shows the first draft of the postmortem (incident review) that got this wrong, and the rewrite that got it right.

### Friday, 08:30: Vikram's question

Vikram, the CTO, books a room at 08:30 on Friday. He invites you and three others:

- Kiran, who moved from the platform team two weeks ago to lead a new SRE team. She had asked for one for two years. She has already gone through the night's timeline with you.
- Pankaj.
- Divya, the head of product.

The meeting goes badly in the first four minutes.

Divya starts with the numbers that matter to her. "Two big merchants may leave because too many shoppers do not finish checkout. We need the one-click wallet and the new payout dashboard this quarter. We deploy once a week. That is not enough. I need daily."

Pankaj has a different number. "We had a 45-minute outage on Thursday. A change went out at quarter to three in the morning with no canary. I want a deploy freeze (no releases) until we have proper controls. Weekly is already too often."

Divya: "If we freeze, we lose the merchants anyway."

Pankaj: "If we keep shipping like this, we lose them faster."

Vikram lets them argue for a minute. Then he turns to you. "I don't want a postmortem that says 'be more careful'. I've read that postmortem four times. Here is what I want. Next time something breaks, I want to know within five minutes which service it is and why. And I want this argument" — he points at Divya, then at Pankaj — "settled by a number, not by who is louder."

That is the job, and you will not do it alone. Kiran will build it with you.

### Friday: what you write on the whiteboard

On Friday afternoon, you bring everyone who matters into one room. They are Vikram, Divya, Pankaj, Kiran, Amit, Anjali and Manoj (he owns AKS and the platform tools). Also Seema from FinOps (cloud cost control) and Kavya.

You draw PulsePay as you understand it after your first week. The drawing fills the whole whiteboard. Then you write four lines under it.

> 1. **Measure what merchants feel, not what servers feel.** A checkout either succeeded quickly or it did not. That is the main number on the wall screen. CPU is only a clue, never the main number.
> 2. **One request, one trace, from start to finish.** From the shopper's browser, through every service and every queue, to the database and back. One ID that you can paste into one query.
> 3. **A page means a human must act now.** Everything else becomes a ticket, a dashboard, or is deleted.
> 4. **Error budgets settle the release argument.** While there is budget left, release daily. When it is used up, reliability work goes first. Nobody has to win the meeting.

Kiran adds a smaller fifth line in the corner: **Blameless, not aimless.** (Do not blame people, but do act.) "Amit didn't cause Thursday," she says. "A config push with no canary did. Every review ends with a control we can test, not a person we can blame."

Anjali puts her hand up. "Before we start. I counted last night's alerts. Four hundred and twelve. I acted on none of them. I've been on call every fourth week for a year, and I don't think I've had a full night's sleep on any of them."

That is the work for month 3. You write it on the board and draw a box around it.

Anjali sorted those 412 alerts the next week. This is what they were:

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

Only 4 out of 412. And on the night of the outage, not one alert in the channel checked whether checkouts succeeded.

> **Aha!** The outage was not caused by too little monitoring. PulsePay had more monitoring than anyone could read. It had too little **signal** (useful information). There were thousands of facts about machines, and no question about whether merchants could take money.

## The premise

On the bridge call, nobody could say who owns checkout. So start with what there is to own.

### What PulsePay is

PulsePay is a payment and checkout company for online shops in the UK and the EU.

- Merchants (the shops) put its card checkout inside their own sites.
- They send payment links by email or text.
- They receive payouts (their money) into their bank accounts.
- Every payment is checked for fraud before it is authorised.

For example, a florist takes an order on the phone. PulsePay texts the customer a payment link, checks the payment for fraud, and pays the florist later.

The company is seven years old and growing fast. It has never had an SRE team.

| Part of the system | What it is | Why it matters to reliability |
|---|---|---|
| **Checkout** | `checkout-api` behind Azure Front Door; card checkout placed inside merchants' sites | What merchants feel. Its SLO is the main number on the wall screen. |
| **Payments** | `payments-svc`, which calls the card acquirers to authorise payments | Where the outage happened. It depends on the slowest outside company. |
| **Fraud screening** | `fraud-svc`, a Python service with a model behind it | Every checkout must pass through it, so it can slow checkout down |
| **Payouts** | `payout-worker` reading from the `payouts` Service Bus queue, writing to Azure SQL | Runs later, in the background. Traces break at the queue (Ch 3). |
| **Merchant portal and API** | `merchant-api`, a Node.js service, plus a web portal | Dashboards, refunds, payment links. Divya's new features go here. |
| **Notifications** | `notification-worker`, reading events from Event Hubs | Receipts and webhooks. Failures are quiet, but merchants notice. |
| **Platform** | About 40 microservices on AKS and Azure Container Apps | Manoj's area: the clusters, the OpenTelemetry Collector, Grafana |
| **Data** | Azure SQL, Cosmos DB, Azure Managed Redis, Service Bus and Event Hubs | A request can be kept waiting at each of these steps |

Divya studies the drawing on the whiteboard. "So who do I call when checkout is slow?"

"A checkout goes through Front Door, `checkout-api`, `fraud-svc` and `payments-svc`," says Manoj. "Then it waits for the acquirer."

"I asked for one name."

"So did Pankaj on Thursday," says Manoj. "Three times."

PulsePay's numbers, all illustrative:

| Measure | Value |
|---|---|
| Active merchants | About 48,000 |
| Checkout requests | About 1 million a day; about 30 million in a 30-day window |
| Peak load | About 140 card authorisations a second |
| Payment volume | About £900 million a month |
| Payouts | About 400,000 in a 30-day window (about 13,000 a day) |
| Engineers | About 90, in eleven teams |
| SRE team at the start | Kiran, and now you |

Be careful with averages here. For example, a million checkouts a day is only about 12 a second. The peak is about 140. A chart of daily averages would never show you a flash sale.

### Why observability needs one home on this site

Before this track, observability on this site was spread over many places. Correlation IDs are in the Services track and consumer lag in the Messaging track. Probes are in the Kubernetes track and model traces in the LLMOps track. Each one is right for its own topic. But each one explains sampling or SLOs a little differently.

PulsePay's monitoring data looked the same: three tracing libraries, five log formats and two ideas of what "available" means.

"Checkout was available all night," says Manoj. "Every pod was up."

"About half of the checkouts failed," says Divya. "Do you call that available?"

Manoj thinks about it. "My pods say yes. Your shoppers say no. We use one word for two things."

The fix for both is the same. **Explain the signals, the SLO maths and the incident habits once, in one place, and let each build link to it.**

- This track owns the *why* and the *which*: which signal, which sampling method, which SLO, which burn rate, which table plan, which query.
- The other tracks own the *how* inside their own topic. This page tells you where.

### What this track is not

- **Not a product tour.** The story uses Azure Monitor and related tools because PulsePay runs on Azure. The ideas work with any vendor, and OpenTelemetry keeps the code easy to move.
- **Not a Kubernetes, messaging or security course.** Probes, queues and security breaches get one sentence and a link to the track that owns them.

## Meet the cast

Read the last column first. Most arguments in this track start there.

Each person has one fixed role on every page of this track.

| Who | Role | Where you see them | What they care about |
|---|---|---|---|
| **Vikram** | CTO | Calls you in after the outage; signs the error-budget policy (Ch 4); supports the first GameDay (Ch 9) | Knowing which service and why within five minutes, and ending the release argument |
| **Divya** | Head of Product | The Product vs Ops fight (Ch 4); the first person to say "we've got budget, let's ship" | Daily releases, more completed checkouts, and not hearing "no" without a reason |
| **Pankaj** | Head of Operations | Wants the deploy freeze (Ch 4); learns to run a calm war room (Ch 8) | Fewer outages, and never again asking "who owns checkout?" on a live call |
| **Kiran** | New SRE lead | Builds the SRE work with you; writes the error-budget policy; owns the on-call rota (duty list) | A team that does engineering, not only emergency work, and on-call people who sleep |
| **Amit** | Backend engineer, payments | Made the config change in week 1; writes the first SLO-gated canary (Ch 4, Ch 5) | Making sure the next bad change is caught at 1% of traffic, not 100% |
| **Anjali** | On-call engineer | Counts the 412 alerts; misses the real page in month 3; leads the alert clean-up (Ch 5) | Pages she can trust, and a full night's sleep |
| **Manoj** | Platform engineer | Owns AKS, the OpenTelemetry Collector, managed Prometheus and Grafana (Ch 2, Ch 6) | One monitoring data path that he can understand, and no more sudden cardinality (too many metric series) |
| **Seema** | FinOps analyst | The month-4 bill that grew three times; the table-plan review; the alert that silently stopped (Ch 6) | Monitoring cost that grows with traffic, not with debug logging |
| **Kavya** | Customer communications and status page lead | The 50 minutes of silence in month 6; the comms lead role in every SEV1 after that (Ch 8) | Merchants hearing about an outage from PulsePay first |
| **You** | PulsePay's principal SRE | Every chapter | Signals that answer questions, SLOs that settle arguments, incidents that stay calm |

These are the people outside PulsePay. They are named only by role:

| Who | Role in the story |
|---|---|
| **The flash-sale merchant's support lead** | Phones PulsePay's support line at 02:58 on the night of the outage. Later becomes PulsePay's first partner for designing SLOs. |
| **Acquirer 1** | Its connection to card scheme B (a card network) gets worse on payday in month 6. This causes the SEV1 (most serious incident) in Chapter 8. It never answers a phone call quickly. |
| **A sales director** | Promised merchants 99.99% in month 2, without asking anyone what that costs (Ch 4) |
| **An outside chaos-testing guide** | Helps run the first GameDay (planned failure practice) in month 8 (Ch 9) |

> **Watch out!** Anjali misses a real page in month 3. She is not shown as the person who failed. Four hundred alerts a night is a system that teaches people to ignore alerts. It worked exactly as it was designed. [Chapter 5](#sre-burn-rate) redesigns the system, not Anjali.

## The crisis map

Every chapter starts with an outage, a near miss (a problem that almost happened) or a bill. Here is the whole list, in story order:

| Ch | Stage | The crisis | What it forces |
|---|---|---|---|
| [1](#sre-pillars) | Week 1 | The 45-minute outage. CPU and memory dashboards stay green while checkouts fail. Logs are free text. Someone has added `MerchantId` as a metric label, and the number of series grows hugely. | Monitoring vs observability, the four signals, structured logs, the cardinality rules, golden signals vs resource graphs, and why profiles are still Alpha |
| [2](#sre-otel) | Week 3 | Three tracing SDKs, no shared way to pass context, and 100% sampling. The trace bill jumps, and traces are still missing. | The OpenTelemetry API, SDK and Collector; the Microsoft OpenTelemetry Distro and the Azure Monitor Distro; head vs tail sampling; one data path for every service |
| [3](#sre-async-tracing) | Month 1 | A merchant's £18,420 payout disappears between `merchant-api`, an outbox in `payments-svc`, the `payouts` Service Bus queue and the Python `payout-worker`. The trace breaks four times, worst at the queue. | Context in message headers, span links vs parent-child, batch consumers, Event Hubs, and finding the gap with KQL |
| [4](#sre-slos) | Month 2 | The Product vs Ops fight. "Average latency 120 ms" hides a p99 of 4 seconds. A sales director has promised merchants 99.99%. | SLIs that measure what merchants feel, percentiles, SLO targets and their cost, error budgets, and an error-budget policy that both sides sign |
| [5](#sre-burn-rate) | Month 3 | 400 alerts a night. Anjali misses the real page. A slow 2% error leak runs for three days without a single alert. | Alerts on symptoms, burn rates, multi-window multi-burn-rate rules, and the alert clean-up |
| [6](#sre-azure-monitor) | Month 4 | Seema's Log Analytics bill grows three times. Debug logs are in the Analytics plan. There is no DCR filtering. A table was moved to Auxiliary, and its alert stopped without telling anyone. | Azure Monitor architecture, workspaces, table plans, DCR transformations, managed Prometheus, Managed Grafana and ways to cut cost |
| [7](#sre-kql) | Month 5 | A live outage. You investigate with KQL across requests, dependencies, traces and exceptions while Vikram asks for a dashboard for senior leaders. | KQL from the basics, joins on the operation ID, percentiles, `make-series`, anomaly (unusual pattern) detection and dashboards people trust |
| [8](#sre-incident-command) | Month 6 | A SEV1 problem with a card network. The war room (incident call) is confused. The status page says nothing for 50 minutes. On-call is mostly toil (repeated manual work). | Incident roles, severity, the first 15 minutes, how often to update the status page, handovers and toil budgets |
| [9](#sre-postmortems-chaos) | Month 8 | A first postmortem draft that blames people. Then the first GameDay with Azure Chaos Studio: added delay, killed pods and a zone failure. | Blameless postmortems, contributing factors (causes), actions that really get done, chaos test ideas, blast radius and GameDays |
| [I–III](#sre-interview-tier1) | Any time | The interviews for PulsePay's next SRE hire, and for your own | Fifty-six questions across three levels, with model answers and follow-up questions |

The same crises, on a timeline:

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

In week 2, you and Kiran put every observability gap you found on one chart. The two axes are your estimates: how much each gap hurts during an incident, and how much work it takes to close. Everything in the top-left quarter gets done before month 2.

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

> **Aha!** The cheapest fixes had the biggest effect. A checkout SLI is one query. A deploy marker is one note on a graph. A status-page owner is one sentence. Most programmes start with the costly, interesting work. They leave the cheap, boring work, which would have made the outage night half an hour shorter.

## PulsePay's telemetry estate, before and after

**Telemetry** is the data a system sends out about itself. PulsePay had plenty of it. It just never came together in one place.

This is the whiteboard from Friday of week 1, made tidy. Every warning mark on it becomes a chapter.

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

Read it as a list of problems:

| Problem | Where you can see it | Chapter |
|---|---|---|
| Dashboards show resources, not what merchants experience; logs are free text; a metric label for each merchant | Grafana and Prometheus | [Ch 1](#sre-pillars) |
| Three tracing libraries, one of them retired, 100% sampling, no shared way to pass context | The three service boxes | [Ch 2](#sre-otel) |
| Nothing passes context across Service Bus or Event Hubs | Not even drawn, and that is the point | [Ch 3](#sre-async-tracing) |
| No SLI, no SLO, no error budget, and an "average latency" chart | Nowhere on the diagram | [Ch 4](#sre-slos) |
| Fixed limits on causes, sent to a channel nobody reads | The Slack box | [Ch 5](#sre-burn-rate) |
| Every table on the most costly plan, no transformations | The Log Analytics box | [Ch 6](#sre-azure-monitor) |
| No shared queries, no view for leaders, five log formats to search | The Log Analytics box again | [Ch 7](#sre-kql) |
| Nobody owns the status page, no incident roles | The status page box | [Ch 8](#sre-incident-command) |
| No postmortem template, no failure testing | Not visible at all | [Ch 9](#sre-postmortems-chaos) |

### After: one pipeline, SLOs on the wall, pages people trust

By month 8, the same system looks like this:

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

The change in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| What the wall screen shows | CPU and memory per node | Checkout success rate and p99 against the SLO, with deploy markers | [Ch 1](#sre-pillars), [Ch 4](#sre-slos) |
| Instrumentation (code that sends the data) | Three SDKs, one retired | OpenTelemetry everywhere, through the Microsoft OpenTelemetry Distro for .NET, Node.js and Python, and the Azure Monitor Distro for Java | [Ch 2](#sre-otel) |
| Sampling (which traces to keep) | 100% head sampling in the SDKs | Parent-based head sampling plus tail sampling in the Collector: every error and slow trace is kept | [Ch 2](#sre-otel) |
| Background (async) traces | Broken at every queue | Trace context in message properties, span links for batches | [Ch 3](#sre-async-tracing) |
| Reliability targets | "As high as possible" | 99.9% checkout availability per 30 days, p99 under 800 ms, payouts 99.5% within 15 minutes | [Ch 4](#sre-slos) |
| Release decisions | Product vs Ops, every week | An error-budget policy that both signed | [Ch 4](#sre-slos) |
| Alerting | About 400 fixed-limit messages a night | Two multi-window burn-rate page rules and one ticket rule per SLO | [Ch 5](#sre-burn-rate) |
| Log storage | Every table on Analytics, debug included | Analytics for what alerts read, Basic for what people search, Auxiliary for what auditors need. DCR transformations drop noise before you pay for it. | [Ch 6](#sre-azure-monitor) |
| Investigating problems | Five log formats, no shared ID | One operation ID across requests, dependencies, traces and exceptions; a shared set of queries | [Ch 7](#sre-kql) |
| Incidents | Fifteen people on a call, no roles | An incident commander, a tech lead, a comms lead and a scribe (note taker). First status update within 10 minutes, then every 30 minutes. | [Ch 8](#sre-incident-command) |
| Learning | No reviews, then a draft that blames people | Blameless postmortems with tracked actions, and a monthly GameDay | [Ch 9](#sre-postmortems-chaos) |

### The numbers that changed

Vikram asked for numbers, so here they are. All of them are illustrative. They are the kind of change that a programme like this can produce in eight months.

| Measure | Week 1 | Month 8 |
|---|---|---|
| Alert messages a night | About 400, in a muted channel | About 4 pages per on-call week, from 31 rules instead of 212 |
| Pages that needed a human | About 1% | Over 90%, reviewed every week |
| Time to name the failing service | 40 minutes (02:47 to 03:27) | Under 5 minutes, in every SEV1 and SEV2 since month 5 |
| Traces complete across the `payouts` queue | None | Every sampled trace |
| Telemetry libraries in use | Three: the classic Application Insights SDK, a Jaeger client and OpenCensus | One API, OpenTelemetry, through two distros |
| Active metric series in Prometheus | About 3.8 million, after the `MerchantId` label (54,000 before it) | About 60,000 |
| Log Analytics ingestion (data sent in) | 3.1 times month 1, by month 4 | About 40% of the month-3 peak after the month-4 clean-up. It grows with traffic, not with debugging. |
| Deploy frequency | Weekly, with arguments about freezes | Daily, behind a canary. Paused only when the budget is used up. |
| First status-page update in a SEV1 | Never, or 50 minutes | Within 10 minutes |

Vikram puts a finger on the third row. "Forty minutes to name one service. How long did the repair take?"

"Two," says Kiran. "Amit spoke at 03:27. The old value was back at 03:29."

"So we don't need faster repairs."

"We need a faster answer to one question," says Kiran. "Where is it?"

### The SLO model as data

Kiran's favourite whiteboard drawing is not the system design. It shows how the parts of an SLO connect, because almost every argument in month 2 came from mixing up two of these boxes.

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

Read it from the left:

- A **user journey** ("a shopper pays at checkout") is measured by one or more **SLIs** ("the share of checkout requests that succeeded in under 800 ms").
- Each SLI has an **SLO**, a target over a time window ("99.9% over 30 days").
- The SLO gives an **error budget** ("0.1%, which is 43.2 minutes per 30 days").
- **Burn-rate alerts** watch how fast that budget is being used.
- A **budget policy** says what happens when it runs out.
- An **SLA** is a contract with money in it. It is always less strict than the SLO behind it.

> **Aha!** The sales director's 99.99% was an SLA promise with no SLO behind it and no budget. The director also did not know that 99.99% allows only 4.3 minutes of failure a month. That is less than the time PulsePay needs to undo one release. [Chapter 4](#sre-slos) does this maths in front of Divya, Pankaj and the sales director. That meeting ends the fight.

### Anjali's on-call night, before and after

The best test of a reliability programme is the night of the on-call engineer. Here is Anjali's night, rated by Anjali, in week 1 and in month 8.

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

She still gets woken up. Being on call is never free. But in month 8, every page means something. It comes with a runbook (steps to follow) link and a query, and it ends with her going back to sleep.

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
| **1 · The outage** | The 3:00 AM outage | Why would anyone need this? | A PulsePay incident with times, numbers and conversation |
| **2 · Under the hood** | How it works under the hood | What really happens inside the SDK, the Collector, the workspace or the war room? | Plain English, a comparison with everyday life, then diagrams that show how it really works |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and what does it cost? | When to use it; when not to (cardinality explosions, 100% sampling, dashboards that only look good, 99.999% that is far more than needed); hard limits and costs |
| **4 · Templates** | Templates, formulas and queries | What can I paste into my own work on Monday? | KQL, Collector configs, SLO maths with worked numbers, runbooks and postmortem templates |
| **5 · Implementation** | Azure and code implementation | How do I build it? | OpenTelemetry in .NET, Python and JavaScript; the distros; Application Insights, Log Analytics, managed Prometheus, Managed Grafana and Chaos Studio; Collector YAML, Bicep, `az` CLI and KQL |

Every chapter then ends with a production checklist, two or three real-style stories, an interview corner, key points and sources.

Step 3 is the most useful part of this track. Most observability guides tell you what a tool does. But interviews, design reviews and on-call work depend on knowing when you *should not* use it. For example:

- the label that turned 54,000 series into 3.8 million;
- the sampling rule that dropped every error;
- the five-nines (99.999%) target that stopped a company's work.

You will see these special boxes in the chapters:

> 🔗 **Deep dive:** Another track covers this topic in detail. This track explains how it fits into reliability, then links to the exact section.

> **Aha!** The moment an idea becomes clear.

> **Watch out!** A trap that even experienced teams fall into.

> **Interview tip:** How to say it in a staff or principal (very senior) SRE interview, and what the interviewer is really testing.

> **Try this yourself:** A small exercise for your own subscription, cluster or workspace.

> **Mini-challenge:** A design or maths question, with the answer folded underneath.

> **War story:** A short incident and what it taught.

The PulsePay incidents are illustrative. They are the kinds of failure that happen on real payment systems, told through one company. The standards, products and methods are real, and they change. As of late 2026:

- OpenTelemetry tracing and logs are stable.
- Metrics have a stable API, but the SDKs are at different levels of readiness.
- Profiles entered public Alpha (early test release) in March 2026.
- Microsoft now guides new .NET, Node.js and Python apps to the Microsoft OpenTelemetry Distro. Java stays on the Azure Monitor OpenTelemetry Distro.
- The Log Analytics Auxiliary plan is labelled "Auxiliary / Lake" in the portal.

Check the current docs before you build.

> **Mini-challenge:** PulsePay's checkout SLO is 99.9% per 30 days. In the outage, the checkout success rate was far below target for 45 minutes in a row. PulsePay counts budget in "bad minutes". How much of the month's budget did one night use, and what does the budget policy say happens next?

<details><summary>Answer</summary>

A 99.9% target over 30 days allows 0.1% of bad time.

- 0.1% of 43,200 minutes is 43.2 bad minutes.
- The outage was 45 minutes.
- So one night used about 104% of the month's budget.

Vikram signs the error-budget policy in month 2. Under it, a used-up budget pauses new feature releases for that service until the rolling 30-day window recovers. The top items in the next sprint are the reliability fixes from the postmortem: the canary stage and the checkout SLI alert.

If you count requests instead of minutes, the number is bigger: about 170,000 failed attempts, against a budget of 30,000 failures in 30 million requests. The conclusion is the same. [Chapter 4](#sre-slos) compares the two ways of counting.

</details>

## The cross-link map

Some topics are built in other tracks of this site, and nobody wants to read the same thing twice.

This track has one rule above all others: **explain reliability once, here, and link to the code where it is.** Sometimes a chapter touches something that another track already builds. Then it does three things:

1. It explains the signal, the maths or the decision.
2. It does not rebuild the other track's code.
3. It adds a callout linking to the exact section, like this:

> 🔗 **Deep dive:** how does a Service Bus message carry its trace context in a .NET service? See [Services Ch 4 · Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus).

These are the tracks that feed into parts of this one:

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

Amit scrolls down and stops. "Do I have to read all of these? I only want to know why a trace ends at a queue."

"Then you need one row," says Kiran. "The middle column is the code, in another track. The right column is what we explain here. If you know the code already, go straight to the right."

### Services and messaging

| Topic | Where the code for each service is | What this track explains |
|---|---|---|
| **Correlation IDs and W3C Trace Context** | [Services Ch 4 · Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words); [Services Ch 4 · W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) | The OpenTelemetry context model, propagators, baggage and what each costs ([Ch 2](#sre-otel)) |
| **What breaks propagation** | [Services Ch 4 · Propagation: the hard part](#services-observability/h-propagation-the-hard-part); [Services Ch 4 · What breaks propagation](#services-observability/h-what-breaks-propagation-the-usual-suspects) | Background boundaries in detail: message properties, span links, batch consumers and Event Hubs checkpoints ([Ch 3](#sre-async-tracing)) |
| **Trace context through Service Bus** | [Services Ch 4 · Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus) | The search for the missing payout and the KQL that finds the gap ([Ch 3](#sre-async-tracing), [Ch 7](#sre-kql)) |
| **Sampling, first pass** | [Services Ch 4 · Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything) | Head vs tail sampling, the Collector's tail-sampling processor and the [sampling chooser](#sre-cheatsheet) ([Ch 2](#sre-otel)) |
| **Structured logging** | [Services Ch 4 · Structured logging: logs that machines can query](#services-observability/h-structured-logging-logs-that-machines-can-query); [Step 3: structured logs with scopes](#services-observability/h-step-3-structured-logs-with-scopes) | Logs as one of four signals, the OpenTelemetry logs bridge, and what to keep at which price ([Ch 1](#sre-pillars), [Ch 6](#sre-azure-monitor)) |
| **War-room KQL, first pass** | [Services Ch 4 · Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room) | KQL for investigating problems from the basics, `make-series`, anomaly detection and the 30-plus snippets in the [cheat sheet](#sre-cheatsheet) ([Ch 7](#sre-kql)) |
| **SLOs and incidents, first pass** | [Services Ch 11 · SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets); [Services Ch 11 · Incidents: who does what](#services-scale/h-incidents-who-does-what-when-it-s-on-fire); [Services Ch 11 · Step 6: SLOs you can see](#services-scale/h-6-slos-you-can-see-and-alerts-that-mean-something) | SLO targets and their cost, the budget policy, burn-rate maths and incident command in detail ([Ch 4](#sre-slos), [Ch 5](#sre-burn-rate), [Ch 8](#sre-incident-command)) |
| **Chaos Studio, first pass** | [Services Ch 11 · Step 8: chaos engineering with Azure Chaos Studio](#services-scale/h-8-chaos-engineering-with-azure-chaos-studio) | Test ideas (hypotheses), blast radius, the list of faults, GameDays and what Chaos Studio can do today ([Ch 9](#sre-postmortems-chaos)) |
| **Dead-letter queues and poison messages** | [Messaging · Dead-letter queues: the lost property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office); [Messaging · What makes a message poison](#messaging-failures/h-what-makes-a-message-poison) | DLQ size and age as SLIs for the payouts journey, and when a DLQ alert should page ([Ch 3](#sre-async-tracing), [Ch 5](#sre-burn-rate)) |
| **Messaging operations and the 3 AM playbook** | [Messaging · Consumer lag: four shapes, four fixes](#messaging-operations/h-consumer-lag-four-shapes-four-different-fixes); [SLOs for a messaging system](#messaging-operations/h-slos-for-a-messaging-system); [Page or ticket?](#messaging-operations/h-page-or-ticket); [The 3 AM playbook](#messaging-operations/h-7-the-3-am-playbook) | Freshness SLOs for background journeys (payouts within 15 minutes), and the same page-or-ticket rule for every alert ([Ch 4](#sre-slos), [Ch 5](#sre-burn-rate)) |
| **Postmortems, first pass** | [Messaging · Blameless postmortems](#messaging-operations/h-blameless-postmortems); [Messaging · The postmortem template](#messaging-operations/h-the-postmortem-template) | The full blameless method, contributing factors and actions that get done ([Ch 9](#sre-postmortems-chaos)) |

### Kubernetes and AKS

For example, all six `payments-svc` pods passed their readiness probe on the outage night, and half of the shoppers couldn't pay. The first row is about that gap.

| Topic | Where the platform detail is | What this track explains |
|---|---|---|
| **Probes and the termination race** | [Kubernetes Ch 3 · Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences); [Kubernetes Ch 3 · The termination sequence](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) | Why a passing readiness probe proved nothing on the outage night, and what a test request of the whole journey adds ([Ch 1](#sre-pillars)) |
| **CPU throttling behind a calm graph** | [Kubernetes Ch 3 · CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) | Saturation signals that resource averages hide, and the trace view that shows them ([Ch 1](#sre-pillars), [Ch 7](#sre-kql)) |
| **Autoscaling** | [Kubernetes Ch 9 · The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula); [Kubernetes Ch 9 · KEDA: 0 to 500 order workers on queue depth](#k8s-autoscaling/h-keda-0-to-500-order-workers-on-queue-depth) | Scaling signals as SLIs; why "pods at maximum" is a ticket, not a page ([Ch 5](#sre-burn-rate)) |
| **GitOps and canaries that judge themselves** | [Kubernetes Ch 10 · Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) | The SLO-based check that Amit's canary runs, and the error-budget gate on releases ([Ch 4](#sre-slos), [Ch 5](#sre-burn-rate)) |

### Azure infrastructure

| Topic | Where the platform detail is | What this track explains |
|---|---|---|
| **The operations baseline** | [Azure Infrastructure Ch 9 · Azure Monitor: one agent, one rule, one destination](#az-ops-hybrid/h-azure-monitor-one-agent-one-rule-one-destination); [Ch 9 · Log Analytics workspace design](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team) | Application monitoring data on top of that base: table plans, DCR transformations and the cost of every signal ([Ch 6](#sre-azure-monitor)) |
| **Composite SLA maths** | [Azure Infrastructure Ch 7 · Composite SLAs: the maths every architect must do by hand](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand) | Why an SLO is measured where the user is, not by multiplying vendor SLAs, and how the two numbers relate ([Ch 4](#sre-slos)) |
| **Failover and DR drills** | [Azure Infrastructure Ch 7 · DR drills and runbooks](#az-bcdr/h-dr-drills-and-runbooks); [Ch 7 · RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) | Zone-failure GameDays with Chaos Studio, and how a DR (disaster recovery) practice becomes a chaos test with a hypothesis ([Ch 9](#sre-postmortems-chaos)) |
| **Front Door and health probes** | [Azure Infrastructure Ch 5 · Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors); [Ch 5 · Azure Front Door: the anycast edge](#az-load-balancing/h-azure-front-door-the-anycast-edge) | Front Door metrics as the first SLI source, and why its 504s on the outage night were the only honest signal ([Ch 1](#sre-pillars), [Ch 4](#sre-slos)) |
| **Cost visibility** | [Azure Infrastructure Ch 8 · Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible) | The Log Analytics bill itself: table plans, commitment tiers, DCR filtering and KQL for data volume ([Ch 6](#sre-azure-monitor)) |

### System design and design patterns

| Topic | Where the pattern is | What this track explains |
|---|---|---|
| **Timeouts, retries, circuit breakers, bulkheads** | [System Design Ch 8 · Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation); [Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [Design Patterns Ch 9 · Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker); [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead); [System Design Ch 8 · Hedged requests](#sd-resilience/h-hedged-requests-taming-tail-latency) | How to see these patterns working in traces and metrics, why p99 is the SLI that shows them, and how to prove them by causing faults on purpose ([Ch 7](#sre-kql), [Ch 9](#sre-postmortems-chaos)) |
| **Double retries** | [Design Patterns Ch 9 · Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) | Finding retry storms (too many retries) in dependency data with one KQL query ([cheat sheet](#sre-cheatsheet), [Ch 7](#sre-kql)) |
| **Proving resilience** | [Design Patterns Ch 9 · Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) | The GameDay method, the hypothesis of normal behaviour, and stop conditions linked to the SLO ([Ch 9](#sre-postmortems-chaos)) |
| **Multi-region design** | [System Design Ch 11 · Failover and failback runbooks](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button); [Ch 11 · DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days) | Watching two regions as one product: SLIs per region, one global SLO and the Tier 3 multi-region observability questions ([Ch 4](#sre-slos), [Tier 3](#sre-interview-tier3)) |

### Databases

On the bridge call, the database team said "DTUs at 30%, fine". But a query that waits for a lock isn't busy either. For example, one long update can hold up fifty short ones, and the DTU chart stays calm.

| Topic | Where the database detail is | What this track explains |
|---|---|---|
| **Slow queries and plans** | [Databases Ch 3 · Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder); [Ch 3 · Query Store runtime statistics in Log Analytics](#db-execution-plans/h-9-azure-monitor-query-store-runtime-statistics-in-log-analytics) | How a database call shows up in a trace, and when to move from the trace to Query Store ([Ch 7](#sre-kql)) |
| **Blocking and deadlocks** | [Databases Ch 4 · Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock); [Ch 4 · KQL: deadlocks and blocking from diagnostic logs](#db-concurrency/h-11-kql-deadlocks-and-blocking-from-diagnostic-logs) | The "low DTU, high latency" pattern: waiting is not working, and how to see it from the application side ([Ch 1](#sre-pillars), [Tier 3](#sre-interview-tier3)) |

### LLMOps, data and AI operations

| Topic | Where the special monitoring data is | What this track explains |
|---|---|---|
| **LLM telemetry and GenAI conventions** | [LLMOps Ch 7 · OpenTelemetry GenAI semantic conventions](#llmops-telemetry/h-opentelemetry-genai-semantic-conventions); [Ch 7 · Latency anatomy: TTFT, TPOT and token burn](#llmops-telemetry/h-latency-anatomy-ttft-tpot-and-token-burn) | The OpenTelemetry basics that those naming rules build on: spans, attributes, sampling and the Collector ([Ch 2](#sre-otel)) |
| **The two distros** | [LLMOps Ch 7 · The Microsoft OpenTelemetry Distro vs the Azure Monitor Distro](#llmops-telemetry/h-the-microsoft-opentelemetry-distro-vs-the-azure-monitor-distro) | The full picture for every language, and how to move from classic SDKs and OpenCensus ([Ch 2](#sre-otel)) |
| **Redaction and tail sampling in the Collector** | [LLMOps Ch 7 · The OpenTelemetry Collector: second redaction pass and tail sampling](#llmops-telemetry/h-5-the-opentelemetry-collector-second-redaction-pass-and-tail-sampling) | The Collector pipeline as a general design: agent and gateway levels, processor order and load-balanced tail sampling ([Ch 2](#sre-otel)) |
| **Data freshness SLOs** | [Data Engineering Ch 8 · Freshness and correctness: SLAs, SLOs and error budgets](#de-quality-governance/h-freshness-and-correctness-slas-slos-and-error-budgets); [Data Engineering Tier 3 · Q54 data SLO programme](#de-interview-tier3/h-q54-design-a-data-slo-programme-for-omniretail-where-do-you-start-and-what-do-you-measure) | The general SLO method that those data SLOs use: choosing the SLI, windows, budgets and policy ([Ch 4](#sre-slos)) |
| **AI-assisted on-call** | [Agentic SDLC Ch 7 · Part 3: the on-call SRE agent](#agentic-deploy-sre/h-part-3-the-on-call-sre-agent); [Ch 7 · Part 7: post-incident reviews the agent drafts and humans own](#agentic-deploy-sre/h-part-7-post-incident-reviews-the-agent-drafts-and-humans-own); [Agentic Tier 2 · Q38 on-call SRE agent vs Azure SRE Agent](#agentic-interview-tier2/h-q38-how-would-you-design-an-on-call-sre-agent-and-how-does-it-compare-with-azure-sre-agent) | Where an AI agent fits in incident command (note taker and investigator, never commander), and where Azure SRE Agent is one option ([Ch 8](#sre-incident-command)) |

### Security and governance

| Topic | Where it is | What this track explains |
|---|---|---|
| **Security incident response** | [Security Ch 9 · Security incident response: the lifecycle](#sec-devsecops/h-security-incident-response-the-lifecycle); [Ch 9 · Template 4: incident severity and response matrix](#sec-devsecops/h-template-4-incident-severity-and-response-matrix); [Ch 9 · Post-incident review](#sec-devsecops/h-post-incident-review-fix-the-system-not-the-person) | Incidents about uptime and slowness: the same roles, different first steps; when an SRE incident becomes a security incident ([Ch 8](#sre-incident-command)) |
| **Hunting with KQL** | [Security Ch 9 · Hunting with KQL in Microsoft Sentinel](#sec-devsecops/h-7-hunting-with-kql-in-microsoft-sentinel) | The same language for reliability investigations, with the operation ID as the join key ([Ch 7](#sre-kql)) |
| **FinOps, the why** | [Enterprise Architecture Ch 9 · Unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments); [EA · Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts) | Monitoring cost per thousand checkouts as Seema's cost measure ([Ch 6](#sre-azure-monitor)) |
| **SLOs as a negotiation tool** | [Services principal interview · Q48 SLOs and error budgets as a negotiation tool](#services-interview-principal/h-q48-how-do-you-use-slos-and-error-budgets-as-a-negotiation-tool-between-product-and-engineering) | The full error-budget policy, signed by Divya and Pankaj, with the exceptions written down ([Ch 4](#sre-slos)) |

The [Azure Services Field Guide](#azs-story) will link back here for monitoring of each service.

## Master table of contents

Here are all the pages of this track, with one line about each.

| # | Page | One line |
|---|---|---|
| — | [The PulsePay story and cross-link map](#sre-story) | The story, people, list of crises, monitoring setup and every link out of this track (you are here) |
| — | [SRE and KQL cheat sheet](#sre-cheatsheet) | Signal and sampling choosers, SLO and burn-rate tables, table plans, 30-plus KQL snippets, incident roles and quick rules on one page |
| 1 | [Monitoring vs observability: logs, metrics, traces and profiles](#sre-pillars) | The outage, the four signals, structured logs, cardinality and golden signals |
| 2 | [OpenTelemetry end to end: SDKs, the Collector and sampling](#sre-otel) | One API, the two distros, the Collector pipeline and head vs tail sampling |
| 3 | [Tracing across async boundaries](#sre-async-tracing) | The missing payout: context in messages, span links and batch consumers |
| 4 | [SLIs, SLOs, SLAs and error budgets](#sre-slos) | Percentiles, targets and their cost, budgets and the policy that ends the fight |
| 5 | [Multi-window, multi-burn-rate alerting](#sre-burn-rate) | From 400 alerts a night to two page rules per SLO |
| 6 | [Azure Monitor architecture and cost](#sre-azure-monitor) | Workspaces, table plans, DCR transformations, managed Prometheus and Grafana |
| 7 | [KQL for production forensics](#sre-kql) | Live-outage queries, `make-series`, anomalies and the dashboard for leaders |
| 8 | [Calm incident command and on-call](#sre-incident-command) | Roles, severity, how often to update the status page, handovers and toil |
| 9 | [Blameless postmortems and chaos engineering](#sre-postmortems-chaos) | The rewrite of a draft that blames people, and the first GameDay with Chaos Studio |
| I | [Interview bank · Tier 1](#sre-interview-tier1) | Signals, OpenTelemetry, SLOs and KQL basics (Q1 to Q16) |
| II | [Interview bank · Tier 2](#sre-interview-tier2) | Sampling, burn rates, cardinality, cost and incident command (Q17 to Q38) |
| III | [Interview bank · Tier 3](#sre-interview-tier3) | Observability across regions, chaos and investigating live outages (Q39 to Q56) |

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

This is the eight months as a plan, the way Kiran tracked it:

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

The chart counts weeks from the outage. In the chapters, time is always counted from the start: week 1, month 3, month 8.

## Choose your reading path

You don't have to read everything in order. Pick the row that matches your role. For example, if one of your traces breaks at a queue this week, read chapter 3 today and the rest later.

Start with what you need this month:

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
| **A developer** | This page → [1](#sre-pillars) → [2](#sre-otel) → [3](#sre-async-tracing) → [7](#sre-kql) → [cheat sheet](#sre-cheatsheet) | You add the spans, the attributes and the log fields. Start with what a signal is for and what a label costs. Then learn to find your own service in a trace. |
| **An SRE or platform engineer** | This page → [2](#sre-otel) → [4](#sre-slos) → [5](#sre-burn-rate) → [6](#sre-azure-monitor) → [7](#sre-kql) → [8](#sre-incident-command) → [9](#sre-postmortems-chaos) | You run the Collector, the workspace and the on-call rota. The SLO and alerting chapters change what you build. The cost chapter changes what you keep. |
| **An engineering manager or lead** | This page → [4](#sre-slos) → [8](#sre-incident-command) → [9](#sre-postmortems-chaos) → [5](#sre-burn-rate) | You own the release argument, the health of on-call work and the review habits. Those are decisions, not tools. |
| **Preparing for an interview** | [Cheat sheet](#sre-cheatsheet) → [Tier 1](#sre-interview-tier1) → [Tier 2](#sre-interview-tier2) → [Tier 3](#sre-interview-tier3), and read parts of chapters when an answer feels weak | Interviewers test the pairs that people mix up: monitoring vs observability, SLO vs SLA, head vs tail sampling, burn rate vs threshold, span link vs parent. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's signal chooser | Explain the outage: why every dashboard was green, and which one signal would have shown it in a minute |
| 2 | Chapter 1 | Define the four signals and the golden signals; explain why `MerchantId` belongs on a span, not a metric label |
| 3 | Chapter 2 | Draw the Collector pipeline from memory; choose head or tail sampling for checkout and give your reason |
| 4 | Chapter 3 | Explain how a trace crosses a Service Bus queue, and when you need a span link instead of a parent |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 4 and 5 | Say the error budget for 99.9% per 30 days; work out the 14.4 burn rate from the basics |
| 7 | Chapters 6 and 7 | Pick a table plan for debug logs, audit logs and request data; write the p99-by-dependency query without notes |
| 8 | Tier 2 bank | Three minutes per answer, trade-offs first |
| 9 | Chapters 8 and 9 | Say the first 15 minutes of a SEV1 out loud; rewrite a blaming sentence as a contributing factor |
| 10 | Tier 3 bank | The full hidden-slowness question: p99 is too slow, CPU, memory and DTUs are under 30%, the error rate is 0%, and you have five minutes to find it |

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Monitoring** | Watching for failures you already know, with checks and dashboards you set up before | [Ch 1](#sre-pillars) |
| **Observability** | Being able to ask new questions about your system from the data it sends out, without releasing new code | [Ch 1](#sre-pillars) |
| **Log** | A record of an event with its time. Useful as named fields, hard to use as free text. | [Ch 1](#sre-pillars) |
| **Metric** | A number measured over time and added up. Cheap to store and fast to alert on. | [Ch 1](#sre-pillars) |
| **Trace** | The path of one request through every service it touched, made of spans | [Ch 1](#sre-pillars), [Ch 2](#sre-otel) |
| **Span** | One timed operation inside a trace, with a parent, attributes and a status | [Ch 2](#sre-otel) |
| **Profile** | Where a process spends CPU or memory, down to the function. OpenTelemetry profiles are in public Alpha. | [Ch 1](#sre-pillars) |
| **Cardinality** | The number of different values a label or dimension can have. Multiplied across labels, it sets the number of metric series. | [Ch 1](#sre-pillars) |
| **Golden signals** | Latency, traffic, errors and saturation: the four questions for any user-facing service | [Ch 1](#sre-pillars) |
| **RED and USE** | Rate, errors, duration for services; utilisation, saturation, errors for resources | [Ch 1](#sre-pillars) |
| **OpenTelemetry (OTel)** | The vendor-neutral standard for creating and sending monitoring data: API, SDKs, the OTLP protocol and the Collector | [Ch 2](#sre-otel) |
| **Collector** | A separate program that receives, processes and sends on monitoring data, through pipelines of receivers, processors and exporters | [Ch 2](#sre-otel) |
| **Distro** | A packaged OpenTelemetry SDK with default settings and exporters for one back end, such as Azure Monitor | [Ch 2](#sre-otel) |
| **Context propagation** | Passing the trace ID and parent span ID from one service to the next, in HTTP headers or message properties | [Ch 2](#sre-otel), [Ch 3](#sre-async-tracing) |
| **W3C Trace Context** | The standard `traceparent` and `tracestate` headers that carry trace context | [Ch 2](#sre-otel) |
| **Span link** | A pointer from one span to another trace, used when one action has many causes, such as a batch of messages | [Ch 3](#sre-async-tracing) |
| **Head sampling** | Deciding whether to keep a trace at its start, before you know how it ends | [Ch 2](#sre-otel) |
| **Tail sampling** | Deciding after the trace finishes, so you can keep every error and every slow trace | [Ch 2](#sre-otel) |
| **SLI** | Service level indicator: a measured ratio of good events to valid events | [Ch 4](#sre-slos) |
| **SLO** | Service level objective: a target for an SLI over a window, such as 99.9% over 30 days | [Ch 4](#sre-slos) |
| **SLA** | Service level agreement: a contract with penalties, always less strict than the SLO behind it | [Ch 4](#sre-slos) |
| **Error budget** | The amount of failure an SLO allows: 1 minus the target, over the window | [Ch 4](#sre-slos) |
| **Error-budget policy** | The written agreement on what happens when the budget is spent | [Ch 4](#sre-slos) |
| **Percentile (p50, p95, p99)** | The value that this share of measurements is below; p99 is what the slowest 1% experience | [Ch 4](#sre-slos) |
| **Burn rate** | How fast you are using the error budget, compared with using it evenly over the window; 1 means exactly on budget | [Ch 5](#sre-burn-rate) |
| **Multi-window, multi-burn-rate alert** | An alert that fires only when both a long and a short time window are above the burn-rate limit | [Ch 5](#sre-burn-rate) |
| **Symptom-based alert** | An alert on what users feel, such as failed checkouts, not on a possible cause, such as CPU | [Ch 5](#sre-burn-rate) |
| **Log Analytics workspace** | The Azure Monitor store for logs, searched with KQL; PulsePay's is `law-pulsepay-prod` | [Ch 6](#sre-azure-monitor) |
| **Table plan** | Analytics, Basic or Auxiliary / Lake: how a table is billed, kept, searched and whether it can fire alerts | [Ch 6](#sre-azure-monitor) |
| **DCR** | Data collection rule: says what is collected, its shape, a KQL transformation and where it goes | [Ch 6](#sre-azure-monitor) |
| **Azure Monitor workspace** | The store for managed Prometheus metrics; PulsePay's is `amw-pulsepay` | [Ch 6](#sre-azure-monitor) |
| **KQL** | Kusto Query Language, used across Log Analytics, Application Insights, Resource Graph and Sentinel | [Ch 7](#sre-kql) |
| **Operation ID** | Application Insights' name for the trace ID; the join key across requests, dependencies, traces and exceptions | [Ch 7](#sre-kql) |
| **Incident commander (IC)** | The one person who organises the response to an incident; this person does not debug | [Ch 8](#sre-incident-command) |
| **Severity (SEV1 to SEV4)** | A shared scale for how bad an incident is. It sets who is called and how often you send updates. | [Ch 8](#sre-incident-command) |
| **Toil** | Manual, repeated work that could be automated. It grows with the service and has no lasting value. | [Ch 8](#sre-incident-command) |
| **MTTD and MTTR** | Mean (average) time to detect and mean time to restore; useful trends, poor targets on their own | [Ch 8](#sre-incident-command) |
| **Blameless postmortem** | A written review that looks for causes in the system, not for a person to blame | [Ch 9](#sre-postmortems-chaos) |
| **Chaos engineering** | Running controlled tests that cause faults, to check an idea about how the system behaves | [Ch 9](#sre-postmortems-chaos) |
| **GameDay** | A planned session where a team runs chaos tests and practises its incident response | [Ch 9](#sre-postmortems-chaos) |
| **Blast radius** | How much of the system, and how many users, a fault or test can affect | [Ch 9](#sre-postmortems-chaos) |

## A promise before you begin

This track will not just tell you that reliability is everyone's job and stop there. It will show you exactly which number answers which question:

- what the trace proves;
- what the metric cannot prove;
- what the SLO decides;
- what a human must still judge.

For example, a trace can prove that a call waited ten seconds. It can't tell you if that's a reason to wake Vikram.

It also does not pretend that PulsePay gets everything right:

- The first fix for missing traces is to keep everything. This hits the daily cap (limit), and leaves no traces at all on the night they are needed.
- Moving a table to save money silences the one alert that watched replies from the bank.
- The first postmortem draft blames a person.

This is what building reliability habits looks like from the inside.

The goal is not to remember every Azure Monitor setting. It is to look at any system and ask, for each user journey:

- How would we know it is broken?
- How fast would we know?
- How much failure is acceptable?
- Who acts when it happens?

Back to week 1. Forty-five minutes, fifteen engineers, every dashboard green. Let us start with why.

**Next:** [Chapter 1 · Monitoring vs observability: logs, metrics, traces and profiles](#sre-pillars)

## Check your knowledge

**1. Why did every dashboard stay green during the outage?**

<details><summary>Show answer</summary>

The dashboards measured machines, not checkouts. Requests were waiting for a free connection, and waiting uses almost no CPU.

</details>

**2. What was the change that caused the outage?**

<details><summary>Show answer</summary>

A connection limit meant for the test profile also reached production. It cut each pod from 200 connections to the acquirer down to 4.

</details>

**3. What should a page mean, according to the four lines on the whiteboard?**

<details><summary>Show answer</summary>

A person must act now. Everything else becomes a ticket or a dashboard, or is deleted.

</details>

## Summary

- The outage came from too little useful signal, not too little monitoring.
- Measure what merchants feel, not what servers feel.
- Follow one request with one trace from start to finish.
- Fix the system with controls, and don't blame a person.
- This track explains the why and the which. Other tracks hold much of the how.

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
