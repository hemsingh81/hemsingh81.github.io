---
title: Interview bank · Principal and architect
track: Services
date: 2026-12-01
summary: Questions 41 to 60 of the architect's interview bank, covering strategy, data at scale, multi-region reliability, platforms, governance, FinOps and leadership, plus three full system-design rounds, each with hard follow-ups and model answers.
---

## In short

This is the last floor of the interview bank. Questions 1 to 20 ([Junior and mid-level](#services-interview-junior)) test whether you know the tools. Questions 21 to 40 ([Senior](#services-interview-senior)) test whether you can design with them. **Questions 41 to 60 test whether you can be trusted with a company's architecture**: the money, the risk, the teams and the decisions nobody else wants to make. Every question comes with a short answer, a full answer, what great candidates add, red flags, and the hard follow-ups a real principal interviewer will throw at you. The last three are full system-design rounds, built on SwiftBite at 10 million users.

## What changes at principal level

Picture two candidates answering "Should SwiftBite move to microservices?"

The **senior** candidate explains bounded contexts, the Strangler Fig, Service Bus and Container Apps. It's correct, and it's a good answer.

The **principal** candidate asks three questions first: "How many teams do we have? What's hurting right now, in money or in customers? And what can we stop doing to pay for this?" Then they give a recommendation with a cost, a risk, a timeline and a way to reverse it.

> **Aha!** At principal level the interviewer isn't checking whether you know the pattern. They assume you do. They're checking whether you know **when not to use it**, **what it costs**, and **how you'd get 40 engineers to agree**.

### The five lenses principal answers are judged on

| Lens | What the interviewer listens for | Weak signal | Strong signal |
|---|---|---|---|
| **Strategy** | Do you tie architecture to business outcomes? | "Microservices are best practice." | "This cuts our deploy lead time from two weeks to a day, which unblocks the partner launch." |
| **Org design** | Do you see that teams and architecture shape each other (Conway's Law)? | Ignores team structure | "Six teams, so I'd aim for about six deployable units, not twenty." |
| **Risk** | Do you name failure modes, blast radius and reversibility? | Happy-path only | "If this goes wrong, here's how we roll back, and here's the alert that tells us." |
| **Cost** | Do you think in unit economics? | "The cloud scales." | "This adds about X to the cost per order; here's why it's worth it." |
| **Influence** | Can you lead without authority, and say no? | "I'd mandate it." | "I'd write the ADR, pre-wire the two sceptical leads, and pilot with one team." |

### How to answer: the principal's shape

1. **Clarify** the goal, the constraints and what "good" means (two or three questions, not twenty).
2. **Frame** the options, usually three, including "do nothing" or "do less".
3. **Recommend** one, with the trade-off you're accepting out loud.
4. **De-risk**: phases, a pilot, a measure of success, a rollback.
5. **Land it**: who needs to agree, and how you'd bring them along.

> **Watch out!** The most common principal-level failure is the **brilliant monologue**. You talk for twelve minutes about a perfect architecture and never ask what the business needs. Interviewers mark it as "can't be trusted with stakeholders". Pause. Ask. Then design.

---

## Strategy and decomposition

### Q41. How do you diagnose a distributed monolith, and when would you merge microservices back together?

**Short answer:** A distributed monolith is a system split into services that still can't change, deploy or fail independently: you pay the costs of distribution and keep all the coupling of a monolith. I diagnose it with evidence (lockstep deploys, chatty synchronous calls, shared databases, cross-team changes for every feature) and fix it either by redrawing boundaries or, when two services always change together, by **merging them back**. Merging is a success, not a defeat.

**Full answer:**

Imagine SwiftBite in year 3. There are 22 services. Every Thursday, five of them must deploy together "or checkout breaks". That's the smell. Here's the diagnostic checklist I'd run, with the evidence for each:

| Symptom | How to measure it | What it usually means |
|---|---|---|
| **Lockstep deploys** | Count releases where 2+ services had to ship in a set order (from CI/CD history) | The contract between them isn't stable, or they're one service in two repos |
| **Change coupling** | From git history: how often do services A and B change in the same pull request or the same week? | The boundary is in the wrong place |
| **Chatty synchronous chains** | Application Insights Application Map: call depth and calls per request | A request needs 6 hops to answer one question; latency and failure multiply |
| **Shared database** | Two services read or write the same tables | Hidden coupling; a schema change breaks the other team |
| **Shared "common" library with business logic** | Packages that every service must upgrade together | A monolith smuggled in through NuGet |
| **Cross-team features** | Share of features that need 3+ teams | Teams are organised against the domain |

In SwiftBite's case, the data said **Ordering and Cart** changed together in 78% of pull requests, called each other 14 times per checkout, and had deployed in lockstep for six months. They were one bounded context split by a well-meaning engineer who thought "smaller is better".

**When to merge back:**
- The two services share the same **bounded context** (same language, same rules, same team).
- They **change together** most of the time.
- One can't do anything useful when the other is down.
- The split brings **no independent scaling** benefit.

**How to merge safely:**
1. Write an ADR: "Merge Cart into Ordering", with the evidence above.
2. Put both behind one API in APIM first, so clients don't notice.
3. Move Cart's code into Ordering as a **module** (a modular monolith inside one service), keep its tables in a separate schema at first.
4. Switch traffic, then delete the old Cart service and its pipeline.
5. Measure: deploy frequency, p95 checkout latency, incident count.

> **Aha!** Microservices are a **means**, not a scorecard. A principal who can say "we went too far, and here's the evidence" is worth far more than one who defends every split.

**What great candidates add:** they mention Conway's Law and team ownership (one team per service is a good rule of thumb), they use git change-coupling data rather than opinions, and they point out that the cure is often a **modular monolith** per team, not one giant monolith again. Reference: [Chapter 2](#services-breaking-monolith).

**Red flags:** "We should never merge services, that's going backwards." Or the opposite extreme: "Microservices were a mistake, let's put everything back in one app."

**Follow-up:** The team that owns Cart is proud of it and refuses to merge. What do you do?
Show them the data privately first, not in a meeting. Ask what they'd lose. Often it's ownership or visibility, not technology. Offer that the merged module stays theirs, with its own code owners and folder, inside the Ordering deployable. If they still disagree, take the ADR to the architecture forum with both views written fairly, and let the accountable leader decide. Then support the decision, whichever way it goes.

**Follow-up:** How would you stop a distributed monolith from forming in the first place?
Three guardrails: services own their data (no shared tables), contracts are versioned and tested (consumer-driven contract tests), and a "new service" needs a short ADR that names the bounded context, the owning team and the reason it can't be a module. Plus a quarterly review of change coupling across repos.

**Follow-up:** Is a modular monolith just a monolith with better marketing?
No. A modular monolith has **enforced** module boundaries (separate projects, internal APIs, architecture tests such as ArchUnitNET or NetArchTest, separate schemas). The difference is that you can extract a module later with low effort. A big ball of mud has no boundaries at all.

---

### Q42. Build vs buy: should SwiftBite build its own messaging, workflow or orchestration platform?

**Short answer:** Almost never build what's undifferentiated. Buy (or use managed) for messaging, workflow engines, identity and observability, because they're hard, boring and someone else does them better. Build only what makes SwiftBite win, like dispatch algorithms and pricing. The decision needs a total-cost-of-ownership view, including the people who'll run it at 3 a.m.

**Full answer:**

The trap looks like this. Dev's team needs a saga orchestrator for checkout. Someone says: "It's just a state machine and a table. I can build it in two sprints." Two years later, SwiftBite owns a home-made workflow engine with its own retry logic, its own bugs, its own on-call rota and one engineer who understands it.

I use a simple scoring table:

| Question | Build | Buy / managed |
|---|---|---|
| Does it **differentiate** us with customers? | Yes: dispatch, ETA prediction, pricing | No: queues, identity, logging |
| Is there a **mature managed option** on Azure? | No | Service Bus, Durable Functions, Logic Apps, Entra ID, Application Insights |
| Who runs it at **3 a.m.**? | Us, forever | Microsoft, under an SLA |
| **Total cost** over 3 years (people + infra + incidents) | Usually underestimated by 3–5x | Visible on the bill |
| **Exit cost** if we change our mind | Low code coupling, high knowledge loss | Some lock-in; reduce with abstractions at the edges |

For SwiftBite's workflow needs, the options look like this:

| Need | Option | Best for | Watch out |
|---|---|---|---|
| Long-running saga in code | **Durable Functions** (orchestrator functions) | Developer-owned workflows, retries, timers, human approval steps | Orchestrator code must be deterministic |
| Integration flows | **Logic Apps** | Connecting SaaS systems, partner onboarding | Harder to version and test like code |
| Workflow in containers | **Dapr Workflow** on Container Apps or AKS | Teams already on Dapr | Check feature maturity for your Dapr version |
| Messaging | **Service Bus** | Commands, sagas, ordered sessions, DLQs | Premium tier for isolation and scale |
| Streaming | **Event Hubs** | Rider GPS, clickstreams | Not a task queue |

> **Real-world scenario:** SwiftBite picked Durable Functions for the checkout saga and Service Bus for messages. The two-sprint "custom engine" would have needed exactly the features Durable Functions already had: timers for payment timeouts, retries, replay-safe state and a monitoring view.

**What great candidates add:** they treat "buy" as a decision with costs too (lock-in, limits, pricing changes), and they reduce lock-in at the **edges** (wrap the SDK behind a thin interface) rather than building a lowest-common-denominator abstraction over everything.

**Red flags:** "We'll build it because we don't want vendor lock-in." With no cost analysis, that's ideology, not architecture.

**Follow-up:** Durable Functions hits a limit you didn't expect. Now what?
First check whether it's a real limit or a design issue (for example, huge orchestration histories that need "continue as new", or fan-out that's too wide). If it's real, isolate the hot path: keep orchestration for the control flow and move high-volume steps onto Service Bus with plain workers. Write down the limit in the ADR so the next team knows.

**Follow-up:** How do you avoid lock-in without crippling yourself?
Lock-in is a cost, not a sin. Keep **business logic** free of SDK types, put messaging behind small ports (`IOrderEvents.Publish`), use open formats (CloudEvents, OpenTelemetry, OpenAPI) and keep infrastructure as code. That makes a future move expensive but possible, which is the right level of insurance for most companies.

---

### Q43. What's your strategy for tech debt and a modernisation roadmap?

**Short answer:** Treat tech debt like financial debt: make it visible, put a cost on it, and pay down the expensive debt first. I keep a debt register linked to business pain (incidents, lead time, cost), reserve a steady share of capacity for it, and run modernisation as a roadmap of small, measurable steps, never a big-bang rewrite.

**Full answer:**

Not all debt is bad. Maya's year-1 shortcuts got SwiftBite to market. The problem is **unpriced** debt: debt nobody can see until it explodes.

**Step 1: make it visible.** A debt register, one row per item:

| Item | Pain it causes | Cost of delay | Fix effort | Owner |
|---|---|---|---|---|
| Promotions shares Ordering's database | Two outages last quarter; every schema change needs both teams | High | 6 weeks | Promotions team |
| No contract tests on the Partner API | Partners broken twice by "small" changes | Medium | 2 weeks | Partner Portal team |
| .NET version two majors behind on Notifications | Security patches stop soon | High (deadline) | 1 week | Notifications team |

**Step 2: prioritise by cost of delay.** I use a simple "interest rate" lens: how much does this debt cost us **per month** in incidents, slow delivery or cloud spend? High interest first.

**Step 3: fund it.** Three models, each with trade-offs:

| Model | How it works | Best for | Watch out |
|---|---|---|---|
| **Fixed share** | Each team spends a steady share of capacity on debt | Continuous hygiene | Easy to quietly drop under pressure |
| **Debt sprints** | A dedicated sprint each quarter | Medium items | Debt piles up between sprints |
| **Roadmap items** | Big debt becomes a funded project with a business case | Migrations, platform moves | Needs an executive sponsor |

**Step 4: the modernisation roadmap.** Short, staged, measurable. For example: "Q1: all services on a supported .NET version. Q2: Promotions on its own database. Q3: contract tests on every public API. Q4: retire the last shared library." Each step has a metric (incidents, deploy frequency, cost per order).

> **Aha!** Executives don't fund "refactoring". They fund **"two fewer outages a quarter"** and **"partners onboarded in days, not weeks"**. Translate debt into those words.

**What great candidates add:** they mention the DORA metrics (deployment frequency, lead time, change failure rate, time to restore) as the scoreboard, and they distinguish deliberate debt (a conscious shortcut with a plan) from accidental debt.

**Red flags:** "We'll rewrite it from scratch." Or "we'll fix debt when we have time" (you never will).

**Follow-up:** The CEO wants features, not debt work. How do you win that argument?
Don't argue in engineering terms. Show the last quarter's incidents and their cost in lost orders, and show lead time for the last five features. Propose a small, visible experiment: "Give us four weeks on the Promotions database and we expect zero schema-related incidents next quarter." Then report back honestly, whatever happens.

**Follow-up:** How do you stop new debt from piling up while you pay down the old?
Definition of done includes tests, telemetry and docs; ADRs record deliberate shortcuts with an expiry date; and the platform team's golden paths make the right thing the easy thing (see Q50).

---

## Data and consistency at scale

### Q44. Explain CAP and PACELC in plain words, and apply them to SwiftBite.

**Short answer:** CAP says that when the network splits (a partition), a distributed system must choose between staying **consistent** (refusing some requests) and staying **available** (answering, possibly with stale data). PACELC adds the everyday case: **even without a partition**, you trade **latency** against **consistency**. Different SwiftBite data deserves different choices: payments choose consistency; menus and rider locations choose availability and speed.

**Full answer:**

Here's the analogy I use. Two SwiftBite offices keep a shared notebook of orders. The phone line between them goes down (a **partition**).
- **Choose consistency (CP):** both offices stop writing until the line comes back. Nobody sees a wrong number, but nobody can take orders either.
- **Choose availability (AP):** both keep writing. Customers are served, but the notebooks disagree and someone must reconcile later.

PACELC (from Daniel Abadi) adds: **Else**, when the line is fine, do you wait for both notebooks to confirm every write (consistency, slower) or confirm locally and sync in the background (lower latency)?

Applied to SwiftBite:

| Data | Choice in a partition | Choice normally | Azure fit | Why |
|---|---|---|---|---|
| **Payments and refunds** | Consistency | Consistency | Azure SQL (single writer, ACID) | Double-charging Ananya is worse than a 30-second error |
| **Order state** | Consistency for the write, availability for reads | Consistency | Azure SQL; read model in Cosmos DB | One source of truth for order status |
| **Menus and catalog** | Availability | Latency | Cosmos DB with session or eventual consistency, plus cache and CDN | A menu that's 10 seconds stale is fine |
| **Rider locations** | Availability | Latency | Redis + Event Hubs | A location from 4 seconds ago beats no location |
| **Shopping cart** | Availability | Latency | Cosmos DB, multi-region | Let people keep adding food; merge on conflict |

Cosmos DB makes this tangible with **five consistency levels**: strong, bounded staleness, session, consistent prefix and eventual. Most apps use **session** consistency: you always read your own writes, others may lag slightly.

> **Watch out!** "Our system is CP" is a meaningless sentence at company level. A good architecture makes **per-data** choices. The interviewer wants to hear that the menu and the payment ledger live under different rules.

**What great candidates add:** they note that CAP's "C" (linearizability) is not ACID's "C", and that partitions are not rare at scale, they're Tuesday. They connect the choice to **user experience**: what does Ananya see during the partition?

**Red flags:** "We'll just use strong consistency everywhere to be safe." That buys latency and outages you don't need.

**Follow-up:** Strong consistency for payments, but the payment region goes down. What happens?
Payments become unavailable until failover. That's a conscious choice. With Azure SQL failover groups, you fail over to the secondary region; with asynchronous replication there's a small window of data that may not have replicated (your RPO). The safety net is **idempotency** and reconciliation with PayFlow: every payment has an idempotency key, so after failover we can ask PayFlow "did this charge happen?" rather than guessing. See [Chapter 5](#services-resilience).

**Follow-up:** How would you explain eventual consistency to the product manager?
"When Spice Route Kitchen changes a price, customers see it within a few seconds, not instantly. In exchange, the menu loads fast for 10 million people and stays up even if one region has problems. For checkout, we always re-check the price before charging, so nobody pays the wrong amount."

---

### Q45. Design multi-region active-active for SwiftBite. How do you resolve write conflicts?

**Short answer:** Active-active means both regions take live traffic and writes. It's the most resilient and the most complex option. I'd only make **some** data multi-writer (carts, preferences, rider state) and keep money-related data single-writer with fast failover. Conflicts are handled by design: avoid them with partitioning (home region per customer or city), then resolve the rest with last-writer-wins, merge rules or a conflict feed.

**Full answer:**

**Step 1: do you really need it?** Active-active is justified when the business can't tolerate minutes of downtime **and** you've already mastered single-region resilience (zones, retries, idempotency). For SwiftBite at 10M users, with dinner peaks worth a lot of money per minute, it was justified for the ordering path.

```mermaid
flowchart TB
  U["Customers and riders"] --> FD["Azure Front Door<br/>WAF, health probes, routing"]
  subgraph R1["Region A"]
    A1["APIM gateway"] --> A2["Ordering, Catalog, Cart<br/>Container Apps"]
    A2 --> A3["Cosmos DB<br/>multi-region writes"]
    A2 --> A4["Azure SQL primary<br/>Payments ledger"]
  end
  subgraph R2["Region B"]
    B1["APIM gateway"] --> B2["Ordering, Catalog, Cart<br/>Container Apps"]
    B2 --> B3["Cosmos DB<br/>multi-region writes"]
    B2 --> B4["Azure SQL secondary<br/>failover group"]
  end
  FD --> A1
  FD --> B1
  A3 <--> B3
  A4 -- "async geo-replication" --> B4
```

**Step 2: classify the data.**

| Data | Write model | Conflict strategy |
|---|---|---|
| Cart | Multi-region writes (Cosmos DB) | Merge: union of items, latest quantity per item |
| Customer preferences | Multi-region writes | Last-writer-wins on a timestamp |
| Rider live state | Write in the rider's home region | Avoid conflicts by partitioning by city |
| Orders | Write in the customer's home region | Avoid conflicts; route by home region |
| Payments ledger | Single writer (Azure SQL), failover group | No conflicts by design |

**Step 3: avoid conflicts before resolving them.** The best conflict is the one that can't happen. Route each customer to a **home region** (for example by city) using Front Door and a routing key, so their writes nearly always land in one place. Multi-writer then only matters during failover.

**Step 4: resolve the rest.** Cosmos DB offers two policies for multi-region writes:
- **Last Writer Wins (LWW):** the default, based on the `_ts` timestamp or a custom numeric path. Simple; can silently drop a concurrent update.
- **Custom:** a merge stored procedure, or conflicts go to the **conflict feed** for your code to resolve.

For the cart, I'd store items as a map and merge: if Ananya added naan in Region A and rice in Region B during a blip, she should get both, not lose one.

> **Production war story:** During a failover drill, SwiftBite found that promo-code redemptions were in a multi-writer container. One code meant for "first 1,000 orders" was redeemed 1,140 times across two regions. Fix: redemptions became a single-writer, idempotent operation in the Promotions service's home region. Some things must never be multi-writer: **counters with limits, money, inventory you can't oversell**.

**What great candidates add:** they mention testing failover regularly (game days), the cost (roughly double the compute plus replication), and that services must be **stateless and idempotent** for active-active to work. They reference the Azure Well-Architected mission-critical guidance.

**Red flags:** making everything multi-writer, or ignoring that SQL is single-writer and pretending failover is instant and lossless.

**Follow-up:** Front Door sends Ananya to Region B mid-checkout. What breaks?
If services are stateless and the order write is idempotent with a key created on the device, nothing: Region B retries the same command and the idempotency key stops a duplicate. If session state lives in one region's memory, the checkout breaks. Hence: no sticky in-memory state, carts in replicated storage, payments keyed by idempotency key.

**Follow-up:** How do you know a region is "down" enough to fail over?
Front Door health probes against a deep health endpoint that checks the critical dependencies, plus an SLO-based alert (error rate and latency on checkout). For data, the decision to fail over Azure SQL is usually **customer-managed** (planned or forced failover) rather than fully automatic, because a forced failover can lose recent writes. Write the runbook, and rehearse it.

**Follow-up:** What does active-active cost, and how do you justify it?
Roughly twice the steady-state compute, plus cross-region data transfer and replication. Justify it with the cost of downtime: lost orders per minute at peak, refunds and brand damage. If one hour of dinner-peak downtime per year costs more than the second region, it pays for itself.

---

### Q46. How do you separate analytics from operational data? Would you use a data mesh?

**Short answer:** Never run heavy analytics on operational databases. Services publish events or change data into an analytics platform (for example Microsoft Fabric / OneLake or a data lake with a warehouse), where reporting happens. Data mesh (domains own their analytical data as products) makes sense when many domains and teams produce data; for a smaller company, a central platform with clear ownership rules is usually enough.

**Full answer:**

Remember SwiftBite's very first outage in [Chapter 1](#services-monolith)? A restaurant earnings report locked the Orders table during the Friday rush. That's the lesson: **analytics and transactions want different things**.

| | Operational (OLTP) | Analytical (OLAP) |
|---|---|---|
| Questions | "What's the status of ORD-7781?" | "Average delivery time by city, by week, last 2 years" |
| Access | Many small reads and writes | Few huge scans |
| Freshness | Now | Minutes to hours is fine |
| Store | Azure SQL, Cosmos DB | Fabric lakehouse / warehouse, Data Lake + Spark, Azure Data Explorer for telemetry |

**How data flows out of services:**

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Domain events** to Event Hubs, captured to the lake | Services publish business events; Event Hubs Capture writes them to storage | Event-driven teams, clean business meaning | Events must be designed for consumers |
| **Change data capture / mirroring** | Database changes replicated into the analytics store (for example Fabric mirroring for Azure SQL or Cosmos DB, or Cosmos DB change feed) | Fast start, no app changes | You export internal schemas; the analytics side breaks when tables change |
| **Batch extracts** | Nightly pipelines | Legacy systems | Stale data; heavy load windows |

**Central platform vs data mesh:**

| | Central data platform | Data mesh |
|---|---|---|
| Who owns analytical data | A central data team | Each domain team, as a "data product" |
| Works well when | Few domains, a strong central team | Many domains, the central team is a bottleneck |
| Risk | Bottleneck; the central team doesn't understand the domain | Inconsistent quality without a strong platform and governance |
| What makes it work | Clear contracts with source teams | Self-serve platform, shared standards, federated governance |

For SwiftBite at 10M users with 8 domains, I'd go **mesh-lite**: domains own and document their published data (events and curated tables with an owner and a schema), a central platform team runs the lakehouse, catalog and access controls, and finance-grade numbers (revenue, payouts) get a single certified model.

**What great candidates add:** they treat analytical data as a **contract** (versioned, with an owner), and they keep personal data out of the lake unless needed, with masking and retention rules.

**Red flags:** "Just give the BI team read access to production." Or "data mesh" said as a buzzword with no platform behind it.

**Follow-up:** The finance team and the operations team report different "orders delivered last month" numbers. How do you fix that?
Agree one definition (what counts as delivered: rider marked delivered, or customer confirmed?), build one certified metric in the semantic model, name an owner, and retire the competing reports. This is a governance problem disguised as a data problem.

**Follow-up:** CDC is so easy. Why not just mirror every service's database?
Because you leak each service's internal schema into dozens of reports. The day Ordering renames a column, finance breaks, which is exactly the coupling we split the monolith to escape. Mirroring is fine as a start, with a curated layer on top that's treated as the contract.

---

## Reliability and multi-region

### Q47. How do you design for RTO and RPO, and how do you prove disaster recovery actually works?

**Short answer:** RTO is how long you can be down; RPO is how much data you can lose. Set them **per business capability** with the business, choose the cheapest architecture that meets them, and prove it with regular, scheduled DR drills that measure real recovery times. An untested DR plan is a hope, not a plan.

**Full answer:**

**RTO (Recovery Time Objective):** "Checkout must be back within 15 minutes." **RPO (Recovery Point Objective):** "We may lose at most 5 seconds of orders." Both are **business** decisions, priced by engineering.

For SwiftBite I'd set tiers:

| Tier | Capability | RTO | RPO | Pattern |
|---|---|---|---|---|
| **Tier 0** | Checkout, payments, order status | Minutes | Seconds | Active-active or hot standby, zone-redundant, geo-replicated data |
| **Tier 1** | Delivery tracking, notifications | Under an hour | Minutes | Warm standby, infrastructure as code ready |
| **Tier 2** | Partner reports, promotions admin | Hours | Hours | Redeploy from code, restore from backup |
| **Tier 3** | Internal tools | A day | A day | Backups only |

**The DR options, cheapest to most expensive:**

| Strategy | RTO | RPO | Cost | How on Azure |
|---|---|---|---|---|
| **Backup and restore** | Hours | Hours | Low | Azure Backup, SQL point-in-time restore, geo-redundant storage; redeploy with Bicep |
| **Pilot light** | Tens of minutes | Minutes | Low to medium | Data replicated, minimal compute in region B, scale up on failover |
| **Warm standby** | Minutes | Seconds to minutes | Medium | Scaled-down copy running in region B |
| **Active-active** | Near zero | Near zero for replicated data | High | Both regions live (see Q45) |

**Proving it works:**
1. **Runbooks** for each tier, in the repo, with named owners.
2. **Quarterly DR drills**: actually fail over Tier 0 to region B, measure the real RTO and RPO, and fail back.
3. **Chaos experiments** with Azure Chaos Studio: kill a zone, block a dependency, add latency.
4. **Backup restore tests**: restore a database to a scratch server monthly and check the data.
5. **Track the gaps** as debt items with owners and dates.

> **Production war story:** SwiftBite's first DR drill found that the secondary region's Key Vault didn't have the PayFlow certificate. The plan said RTO 15 minutes; the drill took 2 hours 10 minutes. That drill was a gift: finding it on a quiet Tuesday beats finding it during a real outage.

**What great candidates add:** they remember that DR includes **people** (who decides to fail over, who's on call), **dependencies** (DNS, identity, secrets, third parties like PayFlow), and **failback**, which is often harder than failover.

**Red flags:** "Azure handles DR for us." Azure gives you the building blocks; you design, configure and test the recovery.

**Follow-up:** Region B has no capacity for your VM size during a regional outage. What then?
That's a real risk during large outages, because everyone fails over at once. Mitigations: capacity reservations for Tier 0, using flexible compute (Container Apps or AKS with several node sizes), and keeping Tier 0 **already running** in region B (warm or active) rather than planning to create it during the disaster.

**Follow-up:** How do you set RTO and RPO with a business owner who says "zero and zero"?
Show the price of each option. "Zero and zero" for checkout means active-active and roughly double the cost. "Five minutes and a few seconds" may be a fraction of that. Let them choose with numbers, then write it down and get it signed.

---

### Q48. How do you use SLOs and error budgets as a negotiation tool between product and engineering?

**Short answer:** An SLO is the reliability target users actually need (for example, "99.9% of checkouts succeed within 2 seconds over 28 days"). The error budget is the allowed failure (100% minus the SLO). While budget remains, teams ship fast; when it's spent, reliability work comes first. It turns "ship faster" vs "be careful" from an argument into a shared rule agreed in advance.

**Full answer:**

Every company has this fight. Product wants features; SRE wants stability. Without a rule, the loudest voice wins. Error budgets replace opinion with a contract.

**The vocabulary:**

| Term | Meaning | SwiftBite example |
|---|---|---|
| **SLI** (indicator) | What you measure | Share of checkout requests that succeed in under 2 s |
| **SLO** (objective) | The target for the SLI | 99.9% over a rolling 28 days |
| **Error budget** | 100% − SLO | 0.1% of checkouts may fail or be slow |
| **SLA** (agreement) | A contract with penalties | Promised to enterprise partners; looser than the SLO |

**The policy (agreed in advance and signed by product and engineering):**

| Budget state | What happens |
|---|---|
| Plenty left | Ship freely; experiments and canaries welcome |
| Half used early in the window | Extra review for risky changes |
| Burning fast | Alert fires on **burn rate**; pause risky launches |
| Exhausted | Feature freeze for that service; reliability work until back in budget |

**Burn-rate alerts** are the key operational tool: alert when you're consuming budget, say, many times faster than sustainable, over both a short and a long window. That catches fast disasters and slow leaks without paging on every blip. In Azure, the SLIs come from Application Insights or Azure Monitor metrics, alerts from Azure Monitor alert rules, and dashboards from workbooks or Grafana.

> **Aha!** The magic of an error budget is that **it gives product permission to take risks**. If checkout has budget left, the team can ship the new promo engine on Friday without a fight. Reliability stops being "the department of no".

**What great candidates add:** they pick SLOs from the **user journey** (checkout, order tracking), not from server metrics (CPU), they warn against 100% targets, and they mention that SLOs for dependencies (PayFlow, Azure services) cap what you can promise.

**Red flags:** "Our SLO is 100%." Or SLOs nobody reviews, with no consequence when they're missed.

**Follow-up:** The budget is spent but the CEO insists on launching the partner feature this week. What do you do?
Make the risk explicit and the decision owned: "We've had three checkout incidents this month. Launching now risks a fourth during the partner announcement. Option A: launch behind a feature flag to 5% of partners with a kill switch. Option B: delay one week while we fix the root cause." Often a flagged, small launch satisfies both. If the CEO still says go, record it, and make sure the rollback is ready. Policies serve the business; they don't overrule it.

**Follow-up:** How do you set the first SLO when you have no history?
Measure current performance for a few weeks, set the SLO slightly below what you already achieve, and talk to users about what they actually notice. Then tighten or loosen at each quarterly review.

---

### Q49. A major incident is in progress. You're the principal architect. What do you do, and what don't you do?

**Short answer:** I support the incident commander rather than taking over, focus on **mitigation before diagnosis** (restore service first, understand later), bring architecture knowledge about dependencies and safe levers, keep stakeholders informed through the right channel, and afterwards drive a blameless review that fixes systemic causes.

**Full answer:**

Cricket-final night at SwiftBite ([Chapter 11](#services-scale)). Orders are failing. Fifty people join the call. The worst thing a senior person can do is start debugging out loud and pulling everyone in different directions.

**Roles in a well-run incident:**

| Role | Job |
|---|---|
| **Incident commander** (often Sanjana, the SRE lead) | Coordinates, decides, keeps time. Doesn't debug. |
| **Operations lead** | Hands on keyboard: runs mitigations |
| **Communications lead** | Status page, executives, customer support |
| **Subject experts** | Answer questions, propose options |
| **Principal architect (you)** | Expert adviser: dependencies, blast radius, safe levers |

**What I do:**
1. **Ask what changed.** Most incidents follow a change: a deploy, a config flip, a traffic spike, a dependency.
2. **Offer mitigations, ranked by safety and speed:** roll back the last deploy, flip the feature flag off, shed non-critical load (pause promotions, disable recommendations), fail over, scale out.
3. **Protect the critical path:** "Turn off the recommendations widget and partner reports; keep checkout and tracking alive."
4. **Think about second-order effects:** "If we restart all Ordering replicas at once, the cache is cold and the database gets a stampede. Restart in batches."
5. **Keep a timeline** of decisions for the review.

**What I don't do:** take over command, push a risky "fix" without the commander's decision, blame anyone, or go silent with executives.

**After the incident:** a **blameless post-incident review** within days. Timeline, impact, contributing factors (usually several), what went well, and action items with owners. As the architect, I look for **systemic** fixes: missing bulkheads, no circuit breaker, no load shedding, a single point of failure.

> **Production war story:** On cricket-final night, the fastest mitigation wasn't technical genius. It was a feature flag Dev had added months earlier: "disable live recommendations". Flipping it cut database load by a third and checkout recovered in four minutes. **Design your kill switches before you need them.**

**What great candidates add:** they mention degraded modes designed in advance, communication cadence (updates every 15–30 minutes even when there's no news), and tracking action items to completion, because a review with no follow-through just repeats itself.

**Red flags:** "I'd jump in and find the bug." "I'd find out who deployed it."

**Follow-up:** The rollback doesn't fix it. Now what?
Then the change probably wasn't the cause, or it left state behind (a migrated schema, poisoned cache, queued messages). Widen the search: dependency health (Azure status, PayFlow), traffic shape, recent config changes. Meanwhile keep mitigating: shed load and protect the critical path. Don't let the call fixate on one theory.

**Follow-up:** An executive joins the bridge and starts asking for updates every two minutes. How do you handle it?
Politely route them to the communications lead, who gives scheduled updates. Protect the responders' focus. Afterwards, agree an executive communication protocol so it doesn't happen again.

**Follow-up:** How do you make sure action items actually happen?
Each one gets an owner, a due date and a ticket; they're reviewed weekly in the reliability forum; and the top systemic items go onto the roadmap with real capacity, not "when we have time".

---

## Platform and developer experience

### Q50. How would you set up a platform team and "golden paths" for 40+ engineers?

**Short answer:** A platform team builds an internal product (templates, pipelines, infrastructure modules, observability defaults) so stream-aligned teams can ship a new service safely in hours, not weeks. A golden path is the paved, supported, opinionated way to build and run a service. It's optional but so easy that nearly everyone takes it. The platform is measured by developer adoption and speed, not by how many tools it owns.

**Full answer:**

By year 3, every SwiftBite team had invented its own Dockerfile, pipeline, logging setup and Key Vault pattern. Twelve services, twelve ways. New engineers took three weeks to ship anything. Lakshmi asked you to fix it.

The model comes from *Team Topologies* (Skelton and Pais):

| Team type | Purpose | SwiftBite example |
|---|---|---|
| **Stream-aligned** | Delivers features for a business flow | Ordering, Delivery, Catalog teams |
| **Platform** | Provides internal services that reduce others' cognitive load | Sanjana's platform team |
| **Enabling** | Coaches teams on new skills, temporarily | A team helping everyone adopt OpenTelemetry |
| **Complicated subsystem** | Owns something needing deep specialist knowledge | The dispatch algorithm team |

**What the golden path contains:**

```mermaid
flowchart TB
  T["Service template<br/>dotnet new swiftbite-service"] --> C["Code defaults<br/>health checks, OpenTelemetry,<br/>resilience handlers, auth"]
  T --> P["Pipeline template<br/>build, test, scan, deploy,<br/>canary, rollback"]
  T --> I["Infrastructure module<br/>Bicep: Container App, identity,<br/>Key Vault refs, alerts"]
  C --> R["Running service in dev<br/>in under one hour"]
  P --> R
  I --> R
  R --> O["Dashboards and SLO alerts<br/>created automatically"]
```

**Principles that make it work:**
1. **Treat the platform as a product.** It has users (developers), a roadmap and satisfaction surveys.
2. **Paved, not walled.** Teams may leave the path, but then they own the extra work and risk.
3. **Start thin.** A "thinnest viable platform" might be a wiki page, a template repo and a few Bicep modules. Don't build an internal cloud on day one.
4. **Measure outcomes:** time to first deploy for a new service, DORA metrics, adoption rate, developer satisfaction.
5. **Self-service** over tickets. If developers must raise a ticket and wait three days for a database, the platform has failed.

On Azure, the building blocks are template repos, reusable GitHub Actions workflows or Azure DevOps templates, Bicep modules in a private registry, Azure Developer CLI (azd) templates, Azure Deployment Environments for self-service environments, and an internal developer portal (for example Backstage) as the front door.

**What great candidates add:** they say the platform should reduce **cognitive load**, not add a new layer to learn, and they warn about the platform team becoming a bottleneck or an ivory tower.

**Red flags:** "The platform team will mandate Kubernetes for everyone and review every deployment."

**Follow-up:** A senior team refuses the golden path and builds its own pipeline. Do you force them?
No, but make the trade-off explicit. They take on ownership of security scanning, compliance evidence and on-call for their custom setup. Ask why they left the path: often they've found a real gap the platform should fix. Their workaround might become the next version of the golden path.

**Follow-up:** How do you prove the platform team is worth its cost?
Before and after numbers: time from "new service idea" to first production deploy (say, three weeks down to one day), fewer security findings, fewer incidents from misconfiguration, and developer survey scores. Translate engineer-hours saved into money for the CFO.

---

### Q51. For the whole organisation, would you standardise on Azure Container Apps or AKS?

**Short answer:** Default to **Container Apps** for most teams, because it gives containers, autoscaling (including to zero), revisions, traffic splitting and Dapr without running Kubernetes yourself. Choose **AKS** when you need full Kubernetes control: custom operators, special networking or scheduling, GPUs at scale, or a strong platform team that will run it. Many organisations end up with both, with Container Apps as the default and AKS as the exception that needs a reason.

**Full answer:**

| Question | Container Apps | AKS |
|---|---|---|
| Who manages the control plane and upgrades? | Azure, entirely | You manage node pools, upgrades and add-ons (less with AKS Automatic; check its current status and limits) |
| Kubernetes API access | No | Full |
| Scaling | KEDA-based, including scale to zero | HPA, KEDA, cluster autoscaler; you tune it |
| Traffic splitting | Built in (revisions and weights) | Via service mesh, ingress controller or Argo Rollouts / Flagger |
| Dapr | Built-in option | Install and run it yourself (extension available) |
| Custom operators, CRDs, sidecars of your choice | Limited | Yes |
| Team skills needed | Containers and the Azure portal or Bicep | Kubernetes expertise, on call |
| Best for | Most web APIs, workers, event processors | Platform-heavy organisations, complex workloads, special requirements |

**How I'd decide for SwiftBite:**
- 9 of 11 services are standard HTTP APIs and queue workers, so they go on **Container Apps**.
- The **dispatch engine** needs custom scheduling, high-memory nodes and a specialised sidecar, so it gets a small, well-run **AKS** cluster owned by the platform team.
- Notifications and image processing are spiky and event-driven, so they use **Azure Functions** (Flex Consumption).

> **Aha!** "Should we use Kubernetes?" is really "Do we want to run a platform, or use one?" Every hour spent on cluster upgrades is an hour not spent on food delivery.

**What great candidates add:** they think about the **exit path**: Container Apps runs standard containers, so moving a service to AKS later is a deployment change, not a rewrite. They also count the people cost: a production AKS estate needs real Kubernetes skills on call.

**Red flags:** "AKS, because it's industry standard," with no mention of who runs it. Or "Container Apps can do everything," ignoring real limits.

**Follow-up:** The team says Container Apps is "Kubernetes with training wheels" and they'll outgrow it. Response?
Ask "outgrow it how?" and list concrete needs. If none of them apply in the next 18 months, the training wheels are a feature. Write the trigger conditions for moving to AKS in the ADR (for example: we need a custom operator, or networking features Container Apps doesn't support) and revisit when one is met.

**Follow-up:** How do you keep costs sane on AKS?
Right-size node pools, use the cluster autoscaler, use spot node pools for interruptible work, set resource requests and limits, scale workloads with KEDA, and show cost per namespace or team (for example with AKS cost analysis) so teams see what they spend.

---

### Q52. SwiftBite wants to offer a white-label ordering platform to restaurant chains. Which multi-tenancy pattern would you choose?

**Short answer:** It depends on isolation, compliance and cost per tenant. The main patterns are **shared everything** (tenant ID on every row), **shared compute with database-per-tenant**, and **deployment stamps** (a full copy per tenant or group of tenants). For SwiftBite I'd use a **hybrid**: small chains share a pooled stamp, and large enterprise chains that demand isolation get dedicated stamps.

**Full answer:**

| Pattern | How it works | Isolation | Cost per tenant | Best for | Watch out |
|---|---|---|---|---|---|
| **Pooled (shared everything)** | One app, one database, `TenantId` on every row | Low | Lowest | Many small tenants | One missing `WHERE TenantId` leaks data; noisy neighbours |
| **Shared app, database per tenant** | One app, a database per tenant (elastic pools help) | Medium to high for data | Medium | Tenants needing data separation | Schema migrations across hundreds of databases |
| **Schema per tenant** | One database, a schema per tenant | Medium | Low to medium | Moderate tenant counts | Harder tooling; limits at large counts |
| **Deployment stamps** | A full copy of the stack per tenant or tenant group | High | Highest | Enterprise, data residency, very large tenants | Fleet management at scale |
| **Hybrid** | Pooled for small tenants, stamps for big ones | Varies by tier | Matches tenant value | Most real SaaS | Two operating models to run |

**Key design rules:**
- **Tenant context comes from identity**, never from a request parameter the client can change. A token claim (from Entra ID or Entra External ID) maps to a tenant.
- **Enforce isolation in more than one layer**: application filters, plus database features such as row-level security in Azure SQL, plus per-tenant partition keys in Cosmos DB.
- **Noisy-neighbour protection**: per-tenant rate limits in APIM (`rate-limit-by-key` using the tenant ID), per-tenant quotas, and separate queues for big tenants.
- **Per-tenant cost visibility**: tag stamps; for pooled tenants, meter usage (orders, API calls) for chargeback.
- **Tenant onboarding as code**: one pipeline creates the tenant's configuration, identity and, for stamps, its infrastructure.

The Azure Architecture Center has a full multitenant guide, including the **Deployment Stamps** pattern, which is the standard answer for "we need to scale out by copying the whole stack".

**What great candidates add:** data residency (a European chain may need its data in Europe, so give it its own stamp in that region), tiered SLAs per tenant, and migrating a tenant from pooled to dedicated as it grows.

**Red flags:** passing `tenantId` in the URL and trusting it, or one database per tenant for 10,000 tiny tenants without thinking about operations.

**Follow-up:** A pooled tenant runs a huge promotion and slows everyone down. Fix it now and long term?
Now: tighten that tenant's rate limit in APIM and scale out. Long term: move tenants above a size threshold to their own stamp, and design queues and partitions so one tenant can't starve others.

**Follow-up:** How do you run schema migrations across 300 tenant databases?
Make migrations backward-compatible (expand, then contract), run them through a pipeline in waves (canary tenants first), track the version per database, and make the app tolerate both versions during the rollout.

---

## Security and governance

### Q53. Design zero-trust security for SwiftBite's 100 services.

**Short answer:** Zero trust means "never trust, always verify": no service is trusted because it's "inside the network". Every call is authenticated and authorised, with least-privilege identities and no secrets. On Azure: managed identities everywhere, Entra ID tokens between services, private endpoints for data, segmented networks, Key Vault only where secrets can't be avoided, and continuous monitoring with Defender for Cloud.

**Full answer:**

Microsoft's zero-trust principles are: **verify explicitly**, **use least-privilege access** and **assume breach**. Here's what each means for SwiftBite's services:

| Principle | Layer | SwiftBite implementation |
|---|---|---|
| **Verify explicitly** | Identity | Every service has a **managed identity**; service-to-service calls carry Entra ID tokens validated by the receiver (or by APIM with `validate-jwt`) |
| | Users | Customers via Entra External ID; staff via Entra ID with Conditional Access and MFA |
| **Least privilege** | Data | Ordering's identity can read and write only the Ordering database; Azure RBAC roles scoped to single resources |
| | Admin | Privileged Identity Management: just-in-time admin, with approval, time-boxed |
| **Assume breach** | Network | Private endpoints for SQL, Cosmos DB, Service Bus and Key Vault; public access disabled; NSGs and Azure Firewall for egress |
| | Detection | Defender for Cloud, Microsoft Sentinel, audit logs, alerts on unusual access |
| | Blast radius | Separate subscriptions per environment; separate identities per service; no shared "god" service principal |

```mermaid
flowchart TB
  C["Customer app"] --> FD["Front Door + WAF"]
  FD --> AP["APIM<br/>validate-jwt, rate limits"]
  AP --> S1["Ordering service<br/>managed identity"]
  S1 -- "Entra token" --> S2["Payments service<br/>validates audience and role"]
  S1 -- "private endpoint, RBAC" --> D1["Ordering database"]
  S2 -- "private endpoint, RBAC" --> D2["Payments database"]
  S2 -- "secret only if unavoidable" --> KV["Key Vault<br/>PayFlow API key"]
  S1 --> SB["Service Bus<br/>private endpoint, RBAC"]
```

**Practical rules for 100 services:**
1. **No connection strings with passwords.** Use Entra authentication to Azure SQL, Cosmos DB RBAC, Service Bus RBAC and Storage RBAC.
2. **Workload identity federation** for pipelines (GitHub Actions OIDC) and AKS pods, so there are no long-lived secrets anywhere.
3. **App roles** on each API: Payments exposes `Payments.Charge`, granted only to Ordering's identity.
4. **Policy enforced**, not hoped for: Azure Policy denies public network access on data services and requires private endpoints (see Q54).
5. **Secrets that must exist** (third-party API keys like PayFlow's) live in Key Vault, are read via managed identity, and are rotated.

**What great candidates add:** a service mesh with mutual TLS (for example the Istio-based add-on on AKS) as an **extra** layer for traffic encryption and policy, not a replacement for token-based authorisation; and the point that zero trust is a journey with phases, not a product you buy.

**Red flags:** "Everything is in a VNet, so it's secure." That's perimeter thinking, and it's exactly what zero trust rejects.

**Follow-up:** An attacker gets code execution inside the Notifications service. What can they reach?
Only what Notifications' identity can reach: its own queue subscription and the email provider key. It can't read the Payments database (no RBAC role), can't reach the internet except allowed endpoints (firewall egress rules), and its unusual behaviour should trigger Defender alerts. That limited blast radius is the whole point.

**Follow-up:** Token validation on every internal call adds latency. Is it worth it?
Validating a JWT is a local signature check with cached keys, so it's cheap. Getting tokens is cached by the Azure Identity libraries until near expiry. The cost is small; the benefit is that a compromised network position alone grants nothing.

---

### Q54. Thirty teams each want their own Azure subscriptions. How do you govern that without slowing them down?

**Short answer:** Use **landing zones**: a management group hierarchy with policies, networking, identity and logging set up centrally (the platform landing zone), and pre-configured subscriptions for application teams (application landing zones) created by automation. Guardrails are enforced by Azure Policy so teams move fast inside safe boundaries, instead of waiting for manual reviews.

**Full answer:**

The Cloud Adoption Framework (CAF) describes this as **Azure landing zones**:

| Layer | What it provides | Owned by |
|---|---|---|
| **Management groups** | A hierarchy (Platform, Landing zones → Corp / Online, Sandbox, Decommissioned) where policies are inherited | Cloud platform team |
| **Platform landing zone** | Identity, hub networking (firewall, DNS, connectivity), central logging and security | Cloud platform team |
| **Application landing zones** | Subscriptions for each workload or team, pre-wired to networking, logging and policy | Created by automation, used by app teams |
| **Policy** | Guardrails: allowed regions, required tags, no public IPs on data services, diagnostic settings on, Defender enabled | Platform team, with app teams' input |
| **Subscription vending** | A pipeline or portal request creates a new, compliant subscription in minutes | Platform team |

**Policy effects, from gentle to strict:**

| Effect | What it does | Use for |
|---|---|---|
| **Audit** | Reports non-compliance | New rules during rollout |
| **Modify / DeployIfNotExists** | Fixes things automatically (adds tags, enables diagnostics) | Hygiene |
| **Deny** | Blocks the deployment | Hard rules: public storage, disallowed regions |

> **Aha!** Good governance feels like **guardrails on a mountain road**, not a toll booth. Teams drive at full speed; they just can't drive off the cliff. If every deployment needs a ticket to a central team, you've built a toll booth.

**SwiftBite's rollout:** start with policies in **audit** mode for a month, publish the compliance dashboard, fix the findings with teams, then switch the critical rules to **deny**. That avoids a Monday where every pipeline suddenly fails.

**What great candidates add:** policy as code (in Git, with pull requests and tests), exemptions with expiry dates, and the link to cost management (budgets per subscription, required cost-centre tags).

**Red flags:** one giant subscription for everything, or a central team that hand-builds every resource for other teams.

**Follow-up:** A team needs an exception to the "no public endpoints" policy for a partner webhook. How do you handle it?
First, try to avoid the exception: the webhook can come in through Front Door and APIM (which are designed to be public) while the service itself stays private. If an exception is truly needed, grant a scoped policy exemption with a reason, an owner and an expiry date, and review it.

**Follow-up:** How do you bring existing "wild west" subscriptions under governance?
Move them into the management group hierarchy with policies in audit mode, measure compliance, fix the high-risk items first (public data, missing logging), then tighten to deny. Migrate the worst ones into new, clean landing zones over time.

---

### Q55. How do you govern APIs and events across 40 teams without becoming a bottleneck?

**Short answer:** Make contracts first-class products: standards (naming, versioning, errors, security), a catalogue where everything is discoverable, automated checks in CI (linting OpenAPI and event schemas, breaking-change detection, contract tests), and clear ownership. Governance should be mostly automated; human review is for new domains and breaking changes only.

**Full answer:**

At 40 teams, SwiftBite had 140 APIs and 60 event types. Two teams published `OrderCreated` with different shapes. A partner was broken by a renamed field. Nobody knew who owned `RiderShiftChanged`.

**For APIs:**

| Practice | How | Azure / tooling |
|---|---|---|
| **Design standards** | A short style guide: resource naming, pagination, error format (RFC 9457 problem details), versioning | Documented on the developer portal |
| **Contract first** | OpenAPI written before code; reviewed in the pull request | OpenAPI linting (for example Spectral) in CI |
| **Breaking-change detection** | Compare the new spec with the published one; block unapproved breaks | CI check; API Center for inventory and analysis |
| **Discovery** | A catalogue of every API with owner, version and lifecycle stage | **Azure API Center** for inventory, APIM developer portal for consumers |
| **Runtime policy** | Auth, rate limits, quotas in one place | **API Management** |
| **Lifecycle** | Design → preview → GA → deprecated → retired, with notice periods | Versions and revisions in APIM |

**For events:**

| Practice | How |
|---|---|
| **Envelope standard** | CloudEvents format: `id`, `source`, `type`, `time`, `subject`, plus your data |
| **Naming** | `swiftbite.ordering.order.placed.v1`: domain, entity, past-tense fact, version |
| **One owner per event type** | Only the owning service publishes it; others consume |
| **Schema registry** | Store and version schemas (for example the Event Hubs schema registry, or schemas in a shared repo with CI checks) |
| **Compatibility rules** | Add optional fields freely; never remove or repurpose fields in a version; new major version for breaking changes |
| **Catalogue** | Event catalogue with producers, consumers, examples (tools like EventCatalog, or a generated docs site) |
| **Consumer-driven contract tests** | Consumers state what they rely on; producers' builds fail if they break it |

> **Watch out!** The biggest event-governance mistake is publishing **internal database rows as events** ("OrderTableRowUpdated"). Consumers then depend on your internal schema, which is exactly the coupling events were meant to remove. Publish **business facts**: `OrderPlaced`, `OrderDelivered`.

**What great candidates add:** a lightweight architecture guild that owns the standards (rotating members from teams, not a separate police force), and governance metrics such as the share of APIs with an owner and a valid spec.

**Red flags:** "Every API change goes through the architecture review board." At 40 teams that's a bottleneck that teams will route around.

**Follow-up:** You must make a breaking change to the public Partner API. How?
Publish v2 alongside v1, announce a deprecation date with a real notice period, add `Deprecation` and `Sunset` headers on v1 responses, monitor who still calls v1 (from APIM analytics), contact those partners directly, and retire v1 only when traffic is near zero or the date arrives with plenty of warning.

**Follow-up:** Two teams both claim ownership of the "Customer" concept. Who wins?
Neither, until you look at the bounded contexts. "Customer" in Accounts (identity, profile) is not "Customer" in Promotions (eligibility, segments). Each context owns its own model; Accounts owns identity and publishes `CustomerRegistered`, and others keep their own projections. If there's a genuine overlap, the architecture forum decides and records it in an ADR.

---

## Cost and FinOps

### Q56. What's SwiftBite's cost per order, and how would you set up a FinOps operating model?

**Short answer:** Cost per order is total platform cost (cloud plus third-party services, optionally plus engineering) divided by orders, tracked over time and by service. FinOps makes cost a shared, daily engineering metric: tagging and allocation so every cost has an owner, showback to teams, budgets and anomaly alerts, regular optimisation reviews, and commitment discounts for steady usage.

**Full answer:**

"The cloud bill went up 40%" is a scary sentence. "Orders went up 60% and cost per order fell 12%" is good news. **Unit economics** turns cost from a number into a story.

**Computing it:**

```text
cost per order = (Azure spend + third-party services in the order path) / orders delivered

Example breakdown for one month (illustrative numbers only):
  Container Apps and AKS       → allocated by service tags
  Azure SQL + Cosmos DB        → allocated by database / account
  Service Bus + Event Hubs     → allocated by namespace
  Front Door + APIM            → shared, split by request share
  Observability (Log Analytics) → shared, split by ingestion per service
```

Then track it per service: "Delivery tracking costs X per order, and it's growing faster than orders." That's where to look.

**The FinOps operating model** (following the FinOps Foundation's phases: **Inform → Optimise → Operate**):

| Phase | Practices | Azure tools |
|---|---|---|
| **Inform** | Tagging standard (service, team, environment, cost centre), enforced by Azure Policy; allocation of shared costs; showback dashboards per team | Azure Cost Management, cost exports, Power BI |
| **Optimise** | Right-sizing, scale to zero, autoscale limits, storage tiers, log ingestion tuning, reservations and savings plans for steady base load, spot capacity for batch | Azure Advisor recommendations, reservations, savings plans |
| **Operate** | Budgets and anomaly alerts per subscription and team, monthly cost reviews, cost as an input to architecture decisions | Budgets, anomaly alerts, ADR template with a "cost impact" section |

**SwiftBite's classic savings, in order of what usually pays most:**
1. **Observability ingestion**: verbose logs at high volume can rival compute. Use sampling, log levels and basic/archive tiers where they fit.
2. **Idle non-production**: scale dev and test to zero at night and weekends.
3. **Over-provisioned databases**: right-size, use serverless or autoscale where traffic is spiky.
4. **Commitments**: reservations or savings plans for the steady baseline (never for the spikes).
5. **Chatty architecture**: fewer cross-service calls means less compute and less networking.

> **Aha!** The best FinOps tool is **visibility to the people who make the decisions**. When Dev's team saw its own cost per order on the team dashboard, they cut it by a quarter in a month, with no mandate from anyone.

**What great candidates add:** they treat cost as a **non-functional requirement** in design reviews, mention that architecture choices (synchronous chains, verbose logging, over-replication) drive cost more than discounts do, and avoid optimising cost at the expense of the SLO.

**Red flags:** "Cost is finance's job." Or buying three-year reservations before understanding the baseline.

**Follow-up:** The CFO says the cloud bill doubled. What do you do in the first week?
Day 1: check whether orders also grew (unit cost may be fine). Day 1–2: break the increase down by service, resource and meter in Cost Management; look for anomalies (a runaway log, a forgotten load-test environment, a scaled-up database that never scaled down). Day 3–4: fix the obvious waste and set budgets and anomaly alerts. Day 5: report back with cause, fixes, savings so far, and the structural changes planned. Be honest about what was a mistake.

**Follow-up:** Should engineering salaries be in cost per order?
For architecture decisions, often yes: a "cheaper" self-managed component that needs two engineers to run is not cheaper. For the cloud dashboard, keep infrastructure cost per order separate so teams can act on it. Show both, and label them clearly.

---

## Leadership and architecture governance

### Q57. How do you run architecture decisions across many teams? Do you believe in architecture review boards?

**Short answer:** Decisions should be made close to the work, recorded in Architecture Decision Records (ADRs), and reviewed by a light, advisory forum only when they cross team boundaries, are expensive to reverse, or set a standard. A traditional review board that approves everything becomes a bottleneck; an advice process with clear decision rights scales.

**Full answer:**

**The ADR** (popularised by Michael Nygard) is a short document in the repo:

```markdown
# ADR-0042: Use Service Bus sessions for per-order message ordering

## Status
Accepted (2 May, year 3)

## Context
Order status events sometimes arrive out of order (Delivered before PickedUp),
confusing customers in the app.

## Options
1. Sessions keyed by OrderId (ordered per order)
2. Sequence numbers + consumer-side reordering
3. Single partition / single consumer (ordered globally)

## Decision
Option 1. Ordering is needed per order, not globally; sessions give it with
parallelism across orders.

## Consequences
+ Correct per-order ordering, scalable across orders
- A stuck session blocks that order's messages; we add session lock monitoring
- Cost impact: Service Bus tier unchanged

## Reversibility
Medium: consumers would need reordering logic to move away.
```

**Which decisions need wider review? A simple filter:**

| Decision type | Example | Who decides | Review |
|---|---|---|---|
| **Local, reversible** | Library choice inside one service | The team | None; ADR optional |
| **Local, hard to reverse** | A service's database technology | The team, with advice | ADR + advice from the architecture forum |
| **Cross-team** | Event schema used by 5 teams | Owning team, with consumers | ADR reviewed by affected teams |
| **Organisation-wide standard** | Default compute platform, auth model | Architecture forum, accountable leader signs off | ADR + forum decision |

**The forum that works** (SwiftBite's "architecture advice forum"):
- Weekly, 45 minutes, open to anyone; decisions come as written ADRs shared two days in advance.
- **Advisory**: teams must **seek** advice from those affected and from experts; they don't need **permission** (the "advice process").
- The forum can escalate only the rare, truly cross-cutting decisions to the accountable leader.
- Principles and standards are published, short and versioned.

> **Aha!** As a principal, **your influence scales through writing**. A clear ADR read by 40 engineers does more than 40 meetings. And a principal who records their own wrong decisions ("ADR-0017 superseded by ADR-0042") teaches everyone that changing your mind is professional.

**What great candidates add:** they think about decision **reversibility** ("one-way vs two-way doors") to decide how much process a decision needs, and they track architecture **fitness functions** (automated checks like "no service calls another's database", "p95 latency under X") so standards are enforced by tests, not meetings.

**Red flags:** "Every design must be approved by me." Or no record of decisions at all, so the same debate repeats every six months.

**Follow-up:** A team made a decision you strongly disagree with, and it's already in production. What do you do?
First, understand their context; they may know something you don't. If it's a real risk, write it down with evidence and propose a path (often an ADR that supersedes theirs with a migration plan). Never overrule publicly or rewrite their work behind their backs. If they own the risk and it's reversible, sometimes the right move is to let them learn, and support them when they change course.

**Follow-up:** How do you influence teams that don't report to you?
Credibility (be right often and admit when you're wrong), helping first (pair with them, unblock them), writing clearly, pre-wiring decisions with key people one-to-one, and making the right thing easy through the golden path. Authority is the last resort and usually a sign the other tools failed.

---

## System design rounds

The last three questions are the real thing: 45-minute design rounds. The interviewer cares less about your final diagram than about **how you get there**: clarifying, estimating, choosing, and defending trade-offs. Each walkthrough follows the same shape:

1. **Clarify** requirements (functional and non-functional).
2. **Estimate** capacity with simple maths (state your assumptions out loud).
3. **Draw** the architecture.
4. **Model** the key data.
5. **Break it**: failure modes and what happens.
6. **Trade-offs** you're accepting.
7. **Roadmap**: month 1, month 6, month 12.

> **Watch out!** Don't skip estimation because "the numbers are made up". Interviewers know they're rough. They want to see you **derive** a number (orders per second, messages per second, storage per day) and let it **drive** a decision. A design that never touches a number is a drawing, not an architecture.

### Q58. Design SwiftBite's checkout for 10 million users and a 15x traffic spike.

**Short answer:** Keep the synchronous checkout path short (validate, reserve, save the order with an idempotency key, start payment), and push everything else to asynchronous processing via the outbox and Service Bus. Absorb the spike with caching at the edge, autoscaling stateless services, queue-based load levelling, admission control for overload, and a saga for payment with clear "pending" states. Prove it with load tests at 15x before the event.

**Full answer:**

**1. Clarify.**
- Functional: browse menus, build a cart, apply promotions, pay, get confirmation, track the order.
- Non-functional: checkout success SLO (for example 99.9% within 2 seconds), no double charges ever, graceful degradation during spikes, multi-region tolerant.
- The spike: a cricket final, when orders arrive in a burst at the innings break.
- Questions I'd ask: Is the spike predictable (scheduled event) or sudden? Does PayFlow have its own rate limit? Can some features be switched off during the spike?

**2. Estimate** (assumptions said out loud):

| Quantity | Assumption | Result |
|---|---|---|
| Orders per normal day | 10M users, about 15% order daily | ~1.5M orders/day |
| Normal dinner peak | 20% of daily orders in the busiest hour | 300k orders/hour ≈ **83 orders/s** |
| Spike | 15x the normal peak | ≈ **1,250 orders/s** |
| Menu and catalog reads | ~40 reads per order placed | ≈ **50,000 reads/s** at spike |
| Writes per order | Order, items, payment record, outbox rows ≈ 10 | ≈ **12,500 row writes/s** at spike |
| Events per order | ~6 events (placed, paid, accepted, picked up, delivered, notified) | ≈ **7,500 events/s** at spike |

The numbers tell us three things: **reads must come from cache and CDN** (50k/s should never touch SQL), **the write path must be lean**, and **PayFlow's rate limit may be the real bottleneck**.

**3. Architecture.**

```mermaid
flowchart TB
  APP["Mobile and web apps<br/>idempotency key per checkout"] --> FD["Front Door + WAF<br/>CDN for images and static menus"]
  FD --> APIM["APIM<br/>auth, rate limits, admission control"]
  APIM --> BFF["Checkout BFF<br/>Container Apps"]
  BFF --> CAT["Catalog<br/>Cosmos DB + Managed Redis"]
  BFF --> PRO["Promotions<br/>cached rules"]
  BFF --> ORD["Ordering service<br/>Container Apps, KEDA"]
  ORD --> SQL["Azure SQL<br/>orders + outbox, one transaction"]
  SQL --> REL["Outbox relay"]
  REL --> SB["Service Bus Premium<br/>topics"]
  SB --> PAY["Payment saga<br/>Durable Functions"]
  PAY --> PF["PayFlow<br/>circuit breaker, token bucket"]
  SB --> NOT["Notifications<br/>Functions"]
  SB --> DEL["Delivery dispatch"]
```

**The checkout request, step by step:**
1. The app generates an **idempotency key** when the user taps "Place order" and keeps it for retries.
2. APIM validates the token and applies per-user rate limits. During overload, **admission control** returns a friendly "busy, retry in a few seconds" (HTTP 429 or 503 with `Retry-After`) instead of letting everything time out.
3. The BFF re-prices the cart from cached catalog data (prices are confirmed at checkout, never trusted from the client).
4. Ordering writes the **order (status `PendingPayment`) and an outbox row in one SQL transaction**, protected by a unique constraint on the idempotency key. It returns `202 Accepted` with the order ID in well under a second.
5. The outbox relay publishes `OrderPlaced` to Service Bus.
6. The payment saga charges PayFlow with its own idempotency key; on success it publishes `PaymentSucceeded`, Ordering marks the order `Confirmed`, and the app updates via push or polling.

**4. Data model** (Ordering database):

```sql
CREATE TABLE Orders (
  OrderId        UNIQUEIDENTIFIER PRIMARY KEY,
  CustomerId     UNIQUEIDENTIFIER NOT NULL,
  RestaurantId   UNIQUEIDENTIFIER NOT NULL,
  CityId         INT NOT NULL,
  Status         VARCHAR(30) NOT NULL,   -- PendingPayment, Confirmed, Cancelled...
  TotalAmount    DECIMAL(10,2) NOT NULL,
  IdempotencyKey VARCHAR(64) NOT NULL,
  CreatedAtUtc   DATETIME2 NOT NULL,
  RowVer         ROWVERSION,
  CONSTRAINT UQ_Orders_Idem UNIQUE (CustomerId, IdempotencyKey)
);

CREATE TABLE Outbox (
  MessageId      UNIQUEIDENTIFIER PRIMARY KEY,
  Type           VARCHAR(100) NOT NULL,
  Payload        NVARCHAR(MAX) NOT NULL,
  CreatedAtUtc   DATETIME2 NOT NULL,
  SentAtUtc      DATETIME2 NULL
);
```

At 12,500 writes per second, a single database may need help: options include Azure SQL Hyperscale with a careful schema, **sharding orders by city** (each shard a separate database), or moving the order write model to Cosmos DB partitioned by order ID, keeping SQL for payments. I'd decide with a load test, not a guess.

**5. Failure modes:**

| Failure | What happens | Design answer |
|---|---|---|
| PayFlow slows down | Payment calls pile up | Circuit breaker opens; orders stay `PendingPayment`; saga retries with backoff; customer sees "confirming payment" |
| PayFlow rate limit hit | 429s from PayFlow | Token-bucket limiter in front of PayFlow; queue absorbs the burst; pre-agreed higher limit for the event |
| Service Bus unavailable | Events can't be published | Outbox holds them safely in SQL; the relay retries; nothing is lost |
| Cache stampede after a deploy | Catalog reads hit Cosmos DB at once | Pre-warm caches; request coalescing; staggered restarts |
| Hot shard (stadium city) | One city's database overloaded | Shard by city plus sub-sharding, or by order ID hash |
| Region outage | Region A down | Front Door fails over; stateless services; idempotent retries; SQL failover group |
| Retry storm | Clients and services retry together | Jittered backoff, retry budgets, `Retry-After` headers |

**6. Trade-offs I'm accepting:**
- **Asynchronous confirmation**: the customer sees "order placed, confirming payment" for a second or two. That buys huge resilience.
- **Eventual consistency** between Ordering and downstream services.
- **Cost**: Service Bus Premium and pre-scaled capacity during events cost more; cheaper than a failed cricket final.

**7. Roadmap:**

| When | What |
|---|---|
| **Month 1** | Idempotency keys end to end; outbox; payment saga with pending states; checkout SLO and dashboards; first load test at 3x |
| **Month 6** | Caching and CDN for catalog; admission control in APIM; load tests at 15x with Azure Load Testing; feature flags to shed non-critical features; game day |
| **Month 12** | Order sharding or Cosmos write model if load tests demand it; multi-region active-active for checkout; second payment provider for failover |

**What great candidates add:** a **pre-scaling plan** for known events (scale out before kick-off, because autoscaling has lag), a "degradation menu" agreed with product (what we turn off first), and a war room with dashboards before the event.

**Red flags:** a synchronous chain of six services in the checkout path, or "autoscaling will handle it" with no load test.

**Follow-up:** What if the message broker goes down right after the order is saved but before the event is published?
That's exactly why the outbox exists. The order and the outbox row are committed in the same SQL transaction, so the event is stored safely even if Service Bus is down. The relay keeps retrying, and when Service Bus recovers, the event is published. Consumers must be idempotent, because the relay may publish the same message twice (at-least-once delivery).

**Follow-up:** PayFlow says you can only send 500 payment requests per second. Now what?
Then 1,250 orders per second can't all be charged instantly. Queue the payment commands (Service Bus), drain them through a rate limiter at 500/s, and show customers "confirming payment" for slightly longer. Negotiate a higher limit for event nights. Longer term, add a second provider and route between them. And measure: maybe only 60% of orders pay by card, and the rest use a wallet with a different limit.

**Follow-up:** How do you test a 15x spike before the real event?
Azure Load Testing with realistic scripts (browse, cart, checkout ratios), against a production-like environment, ramped to 15x, while watching SLO dashboards. Also run a chaos experiment (Chaos Studio) during the test: kill a zone, slow PayFlow's mock. Fix the bottleneck, test again. Do it weeks before, not the night before.

---

### Q59. Design real-time rider tracking for 200,000 concurrent riders.

**Short answer:** Riders send GPS pings over a lightweight protocol into a streaming backbone (Event Hubs, optionally fronted by Event Grid's MQTT broker). Stream processors keep the **latest position** in an in-memory geo index (Azure Managed Redis), store a **downsampled trail** for each trip, and push updates to watching customers through Azure Web PubSub or SignalR Service. Dispatch queries the geo index for the nearest riders. Raw pings go to the lake for analytics.

**Full answer:**

**1. Clarify.**
- Riders: send location while on shift; must work on flaky mobile networks and preserve battery.
- Customers: see their rider move on a map, smoothly, during an active delivery only.
- Dispatch: "find the 10 nearest free riders to Spice Route Kitchen" in milliseconds.
- Non-functional: freshness of a few seconds, privacy (location is personal data), city-level spikes.

**2. Estimate:**

| Quantity | Assumption | Result |
|---|---|---|
| Concurrent riders | Given | 200,000 |
| Ping interval | Every 4 s while moving | **50,000 pings/s** |
| Ping size | ~200 bytes (rider ID, lat, long, speed, heading, time, sequence) | ≈ **10 MB/s** ingress, ≈ 36 GB/hour raw |
| Customers watching | ~300,000 active deliveries, one update every 4 s | ≈ **75,000 pushes/s** outbound |
| Dispatch queries | ~1,250 orders/s at spike, one nearest-rider query each | ≈ 1,250 geo queries/s |

> **Aha!** The raw pings are big, but the **useful state is tiny**: 200,000 riders × one latest position ≈ tens of megabytes. Keep the hot state small and in memory; send the firehose to cheap storage.

**3. Architecture.**

```mermaid
flowchart TB
  R["Rider app<br/>GPS every 4 s while moving"] --> MQ["Event Grid namespace<br/>MQTT broker"]
  MQ --> EH["Event Hubs<br/>partitioned by rider ID"]
  EH --> SP["Location processor<br/>Container Apps, KEDA"]
  SP --> RD["Azure Managed Redis<br/>latest position, geo index"]
  SP --> TR["Cosmos DB<br/>trip trail every 30 s, TTL"]
  SP --> WP["Azure Web PubSub<br/>group per active order"]
  WP --> C["Customer app map"]
  DS["Dispatch service"] --> RD
  EH --> CAP["Event Hubs Capture<br/>to the data lake"]
```

**Component choices:**

| Need | Choice | Why | Alternative |
|---|---|---|---|
| Device connections | Event Grid namespace **MQTT** broker | MQTT is light and handles flaky networks; Azure manages the connections | HTTPS to an ingestion API (simpler, heavier per ping) |
| Stream backbone | **Event Hubs** | Built for high-throughput streams, partitions, replay, Capture | Service Bus is not designed for this volume of telemetry |
| Hot state and geo queries | **Azure Managed Redis** with geospatial commands (`GEOADD`, `GEOSEARCH`) | Millisecond nearest-rider queries | Cosmos DB geospatial queries (slower, more durable) |
| Push to customers | **Azure Web PubSub** or **SignalR Service** | Managed WebSockets at scale, groups per order | Polling every few seconds (simpler, wasteful) |
| Trip history | **Cosmos DB** with TTL | Per-trip documents, auto-expiry for privacy | Azure Data Explorer for analytics-heavy needs |
| Analytics | **Capture** to the lake | Cheap, replayable | Stream Analytics for live aggregates |

**Sizing note:** 50,000 events per second is far beyond a handful of Event Hubs Standard throughput units (each covers roughly 1 MB/s or 1,000 events/s of ingress; check current limits). Options: Premium processing units or a Dedicated cluster sized by a load test, and reducing event count at the source: ping only when moving, send less often when the rider is waiting at a restaurant, and drop pings that didn't change position meaningfully.

**4. Data model:**

```text
Redis (hot state)
  GEO key   riders:geo:{city}          member = riderId, lon/lat
  HASH      rider:{riderId}            status (free/busy), orderId, lastSeq, lastTs

Cosmos DB (container: trips, partition key: /orderId, TTL e.g. 30 days)
  { "id": "ORD-7781", "riderId": "R-2231",
    "points": [ { "t": "...", "lat": ..., "lon": ... } ]   // every ~30 s }

Event (CloudEvents)
  type: swiftbite.delivery.rider.location.v1
  data: { riderId, lat, lon, speed, heading, seq, deviceTime }
```

**5. Failure modes:**

| Failure | Design answer |
|---|---|
| Rider in a tunnel, pings stop | Show last known position with "updating…"; interpolate along the route on the client |
| Pings arrive out of order | Sequence number per rider; processor ignores older `seq` |
| Redis node failover | Hot state is rebuildable: replay recent minutes from Event Hubs retention |
| Processor crash | Event Hubs checkpoints; a new instance resumes from the last checkpoint |
| Stadium hotspot (cricket final) | Partition by rider ID hash, not by city, so one city can't overload one partition |
| Battery drain complaints | Adaptive ping rate; batch on device when offline and send in bulk later |
| Privacy | Location is visible to the customer only during their active delivery; trails expire by TTL; raw data in the lake is access-controlled and minimised |

**6. Trade-offs:**
- **Freshness vs cost and battery:** 4 seconds is a product choice; 1 second would quadruple the load.
- **Redis as hot state** trades durability for speed; the stream is the durable record.
- **MQTT broker** adds a component, but saves rider battery and handles reconnections well.

**7. Roadmap:**

| When | What |
|---|---|
| **Month 1** | HTTPS ingestion to Event Hubs, processor to Redis, customer polling every 5 s, trip trails with TTL |
| **Month 6** | MQTT via Event Grid, Web PubSub push, adaptive ping rates, load test at peak, privacy review |
| **Month 12** | Live ETA prediction from the stream, heat maps for operations, geo-partitioned processing in two regions |

**What great candidates add:** the separation of **hot state, durable stream and analytics**, and a clear privacy stance. Rider location is sensitive personal data, so retention and access rules are part of the design, not an afterthought.

**Red flags:** writing every ping into a relational database, or pushing updates to every customer for every rider.

**Follow-up:** Dispatch needs "nearest free rider" but Redis says a rider is free when they've just accepted an order. How do you avoid double assignment?
Assignment must be an atomic, single-writer operation, not a read of the geo index. Dispatch picks candidates from Redis, then **claims** a rider with an atomic operation (for example a Redis transaction or Lua script that sets `status=busy` only if it's currently `free`, or a conditional update in the Delivery database). If the claim fails, try the next candidate. The geo index is for **finding**, the atomic claim is for **deciding**: the same "search to find, exact check to decide" rule from the rest of this section.

**Follow-up:** The business wants 1-second updates "because a competitor has them". Response?
Show the cost: 4x the events, more battery drain, a bigger streaming tier. Propose a middle path: 1-second updates only in the last 500 metres before arrival (when customers are actually watching), 4 seconds otherwise. Then A/B test whether customers notice.

---

### Q60. Plan the migration of a 15-year-old .NET monolith to Azure services with zero downtime.

**Short answer:** Don't rewrite. First move it to Azure as it is (rehost) with minimal-downtime data replication, so you stop paying for the old data centre and gain telemetry. Then modernise incrementally with the Strangler Fig: put a routing layer in front, migrate route by route from ASP.NET (.NET Framework) to ASP.NET Core using Microsoft's incremental migration approach (a YARP proxy plus System.Web adapters), extract bounded contexts into services, and split the data last. Every step is reversible, measured and small.

**Full answer:**

This is the scenario where SwiftBite acquired a logistics company, "Lakeview Couriers", whose core system is a 15-year-old ASP.NET MVC and WebForms application on .NET Framework, with a 2 TB SQL Server database on-premises, Windows services, scheduled jobs and a message queue. The data-centre lease ends in 12 months.

**1. Clarify:**
- What does "zero downtime" mean to the business? Literally zero, or "no customer-visible outage, a few seconds of read-only mode at midnight is fine"? (Be honest: the **database cutover** is where true zero is hardest.)
- Hard deadline? (Lease ends in 12 months.)
- Compliance and data residency?
- Team: how many engineers know the old code? Are there tests? (Usually: few, and almost none.)
- Hidden dependencies: file shares, scheduled jobs, SMTP relays, cross-database queries, CLR in SQL, COM components?

**2. Assess (weeks 1–4):**
- Inventory and dependency mapping with **Azure Catalyst** (formerly Azure Migrate).
- Add telemetry **before** changing anything: Application Insights on the old app, to learn which pages, endpoints and jobs actually get used. (Often 30–40% of a legacy system is dead code.)
- Code analysis with upgrade tooling (for example the .NET Upgrade Assistant or newer AI-assisted modernisation tools; check current names) to estimate the ASP.NET Core effort.
- Database compatibility assessment (SQL Agent jobs, cross-database queries and CLR point toward **Azure SQL Managed Instance** rather than Azure SQL Database at first).

**3. The migration path:**

```mermaid
flowchart TB
  U["Users"] --> FD["Azure Front Door<br/>single public entry point"]
  FD --> PX["ASP.NET Core app with YARP<br/>new routes served here"]
  PX -- "unmigrated routes" --> OLD["Legacy app on App Service<br/>.NET Framework, rehosted"]
  PX --> NEW["New services<br/>Container Apps"]
  OLD --> MI["Azure SQL Managed Instance<br/>migrated online"]
  NEW --> MI
  NEW --> NDB["New service databases<br/>split out over time"]
  OLD --> SB["Service Bus<br/>replaces the old queue"]
  NEW --> SB
```

| Phase | What happens | Downtime approach |
|---|---|---|
| **A. Rehost** | Legacy app to App Service (Windows, .NET Framework) or VMs if it needs COM or server-level access; database to SQL Managed Instance | App: run old and new in parallel and shift traffic gradually with Front Door / DNS. Database: **online migration** with continuous replication (for example the Managed Instance link or Azure Database Migration Service online mode; check current options), then a short, rehearsed cutover window |
| **B. Front door and proxy** | Put Front Door in front; deploy a new ASP.NET Core app with **YARP** that forwards every route to the legacy app | Zero: it starts as a transparent proxy |
| **C. Incremental migration** | Move routes one by one into ASP.NET Core; **System.Web adapters** help share session and logic during the transition | Zero: each route switches in the proxy and can be switched back |
| **D. Extract services** | Carve out bounded contexts (Tracking, Billing, Notifications) into services, using events and the Strangler Fig | Zero: dark launches, parallel runs, comparison of outputs |
| **E. Split data** | Each extracted service gets its own database; sync via events or change data capture during transition | Expand-and-contract schema changes; dual-read validation before cutover |
| **F. Retire** | Delete legacy routes and jobs when telemetry shows zero use | Zero |

**4. Data model during transition:** the shared database stays the **source of truth** at first. New services read through APIs or replicas; when a service takes ownership of its data, use **expand and contract**: add new tables, write to both (through one code path with an outbox, not ad-hoc dual writes), backfill, verify with reconciliation reports, switch reads, then remove the old columns.

**5. Failure modes:**

| Risk | Mitigation |
|---|---|
| Hidden dependency breaks after rehost (a file share, a hard-coded IP) | Dependency mapping, parallel run, quick DNS rollback |
| Database cutover takes longer than planned | Rehearse the cutover at least twice on a copy; measure; schedule at the quietest hour; have a written go/no-go checklist |
| Session state breaks when routes move | System.Web adapters for shared session, or move session to a distributed cache first |
| New route behaves differently | Shadow traffic or parallel run comparing responses; feature flag per route |
| The team burns out on a never-ending migration | Small phases with visible wins; retire something every quarter; celebrate deletions |

**6. Trade-offs:**
- **Rehost first** means living with the old code in Azure for a while, but it hits the data-centre deadline and de-risks everything after.
- **Managed Instance before Azure SQL Database** trades some cost and modernity for compatibility now.
- **Incremental** is slower than a big-bang rewrite on paper, and much faster in reality, because big-bang rewrites tend to stall.

**7. Roadmap:**

| When | What |
|---|---|
| **Month 1** | Assessment, telemetry on the legacy app, landing zone ready, migration rehearsal plan, first ADRs |
| **Month 6** | Rehosted on App Service and SQL Managed Instance; data centre exit in progress; Front Door + YARP proxy live; first 10–20% of routes on ASP.NET Core; old queue replaced by Service Bus |
| **Month 12** | Data centre closed; most traffic served by ASP.NET Core; Tracking and Notifications extracted as services; legacy app handles only the long tail; plan for data separation of the next contexts |

**What great candidates add:** they start with **telemetry**, delete dead features instead of migrating them, and insist on a characterisation test suite (tests that capture what the old system does today, right or wrong) before changing behaviour.

**Red flags:** "We'll rewrite it in microservices from scratch, and switch over in one weekend." Or promising literal zero downtime for a 2 TB database cutover without a replication strategy.

**Follow-up:** Halfway through, the business asks you to pause modernisation for a big feature. What do you do?
Make the cost of pausing visible (two codebases to maintain for longer, the team's context lost), and look for overlap: build the new feature in the new ASP.NET Core app so it **advances** the migration instead of adding to the legacy app. Agree an explicit date to resume.

**Follow-up:** The legacy app uses a third-party component that only works on Windows with .NET Framework. Now what?
Keep that piece on App Service (Windows) or a VM behind an internal API, wrap it (an anti-corruption layer), and migrate everything around it. Replace it last, or when the vendor offers a modern version. Not everything must be containerised to be modernised.

**Follow-up:** How do you know the migration is "done"?
When the legacy app receives no traffic (telemetry shows zero for an agreed period), the legacy database has no writers, the old infrastructure is deleted, and the run cost and incident rate are at or below target. Write the final ADR and celebrate the deletion.

---

## Final round: questions to ask your interviewer

At principal level, **your questions are part of the interview**. They show how you think about the job. Pick three or four:

1. "What's the biggest architectural decision you expect this role to make in the first year, and what's making it hard?"
2. "How are architecture decisions made today? Who has the final say when teams disagree?"
3. "What does your incident history over the last six months tell you about the system?"
4. "How do you measure engineering effectiveness? Do you track deployment frequency, lead time or SLOs?"
5. "What's the relationship between product and engineering on reliability work? Who wins when they conflict?"
6. "Where does the cloud bill hurt most, and does engineering see its own costs?"
7. "What's something the previous architect, or the current team, would do differently if they started again?"
8. "How will you know, a year from now, that hiring me was a good decision?"

---

## Your 14-day interview prep plan

Two weeks, roughly 90 minutes a day. Read the chapter, then **say your answers out loud**. Explaining under pressure is a different skill from knowing.

| Day | Read | Practise |
|---|---|---|
| 1 | [The SwiftBite story](#services-story) and [Chapter 1 · The humble monolith](#services-monolith) | Explain "why start with a monolith" in 60 seconds |
| 2 | [Chapter 2 · Breaking the monolith](#services-breaking-monolith) | Draw SwiftBite's bounded contexts from memory; explain the Strangler Fig |
| 3 | [Chapter 3 · Who owns the data](#services-data) | Answer Q44 (CAP and PACELC) and Q46 (analytics separation) out loud |
| 4 | [Chapter 4 · Observability and correlation IDs](#services-observability) | Trace a failed checkout across 12 services, step by step |
| 5 | [Chapter 5 · Idempotency, retries and sagas](#services-resilience) | Explain the double-charge fix and the outbox without notes |
| 6 | [Chapter 6 · Messaging and events](#services-messaging) | Service Bus vs Event Grid vs Event Hubs in two minutes; answer Q55 |
| 7 | [Chapter 7 · Gateways, APIs and service discovery](#services-gateways) | Design the Partner API with versioning and rate limits |
| 8 | [Chapter 8 · Where do services live](#services-compute) | Answer Q51 (Container Apps vs AKS) with a recommendation |
| 9 | [Chapter 9 · Zero-downtime deployments](#services-deployments) | Walk through a canary release and a rollback |
| 10 | [Chapter 10 · Security, secrets and governance](#services-security) | Answer Q53 (zero trust) and Q54 (landing zones) |
| 11 | [Chapter 11 · Scale, reliability and cost](#services-scale) | Answer Q47 (RTO/RPO), Q48 (error budgets) and Q56 (cost per order) |
| 12 | [Interview bank · Junior and mid-level](#services-interview-junior) and [Interview bank · Senior](#services-interview-senior) | Rapid-fire: answer each in under 90 seconds |
| 13 | This page, Q41–Q57 | Mock interview with a friend: they pick five questions and three follow-ups |
| 14 | This page, Q58–Q60 | Two timed 45-minute design rounds on a whiteboard; record yourself and review |

> **Try this yourself:** For every design question, practise the seven-step shape (clarify, estimate, draw, model, break, trade-offs, roadmap) until it's automatic. Interviewers forgive a missing detail; they rarely forgive a missing structure.

## Sources

- Sam Newman, *Building Microservices* (2nd edition) and *Monolith to Microservices*.
- Eric Evans, *Domain-Driven Design*.
- Martin Fowler, "MonolithFirst", "Microservice Premium" and "StranglerFigApplication" (martinfowler.com).
- Chris Richardson, microservices.io: Saga, Transactional Outbox, Database per Service, API Gateway patterns.
- Matthew Skelton and Manuel Pais, *Team Topologies*.
- Google, *Site Reliability Engineering* and *The Site Reliability Workbook*: SLOs, error budgets, burn-rate alerting, incident management.
- Eric Brewer, the CAP theorem; Daniel Abadi, "Consistency Tradeoffs in Modern Distributed Database System Design" (PACELC, 2012).
- Zhamak Dehghani, *Data Mesh*.
- Michael Nygard, "Documenting Architecture Decisions" (2011).
- FinOps Foundation, the FinOps Framework (Inform, Optimise, Operate).
- Microsoft Learn: Azure Well-Architected Framework, including mission-critical workload guidance.
- Microsoft Learn: Cloud Adoption Framework, Azure landing zones and subscription vending.
- Microsoft Learn: Azure Architecture Center: multitenant architecture guide and the Deployment Stamps pattern.
- Microsoft Learn: Zero Trust guidance; managed identities; Azure Policy.
- Microsoft Learn: Cosmos DB consistency levels and conflict resolution for multi-region writes.
- Microsoft Learn: Azure SQL failover groups; Azure SQL Managed Instance migration options.
- Microsoft Learn: compare Container Apps with other Azure container options; AKS documentation.
- Microsoft Learn: Event Hubs scalability (throughput units, processing units); Event Grid MQTT broker; Azure Web PubSub.
- Microsoft Learn: incremental ASP.NET to ASP.NET Core migration with YARP and System.Web adapters.
- Microsoft Learn: Azure API Center; API Management policies; Azure Load Testing; Azure Chaos Studio.
