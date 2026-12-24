---
title: Interview bank · Principal and architect
track: Services
date: 2026-12-01
summary: Questions 41 to 60 of the architect's interview bank. They cover strategy, data at scale, reliability across regions, platforms, governance, FinOps (cloud cost) and leadership, plus three full system-design rounds. Each has hard follow-ups and model answers.
---

"Should we build our own workflow engine, yes or no?" You could defend both answers, and the interviewer knows it. They put down the pen and wait. But not for a yes or a no.

After this page, you can answer such questions about money, risk and teams with a recommendation, its price and a way back. And you can lead a full system-design round.

## Learning objectives

After reading this page, you'll be able to:

- Give advice that includes cost, risk and a timeline
- Explain consistency, disaster recovery and reliability targets
- Design platforms, security and governance for many teams
- Lead architecture decisions and incidents
- Walk through a system-design round step by step

## In short

This is the top level of the interview bank.

- Questions 1 to 20 ([Junior and mid-level](#services-interview-junior)) test if you know the tools.
- Questions 21 to 40 ([Senior](#services-interview-senior)) test if you can design with them.
- **Questions 41 to 60 test if a company can trust you with its architecture**. This means the money, the risk, the teams and the decisions that nobody else wants to make.

Every question has a short answer, a full answer, what great candidates add, red flags (warning signs), and the hard follow-ups that a real principal interviewer will ask. The last three are full system-design rounds, based on SwiftBite at 10 million users.

## What changes at principal level

Picture two candidates answering "Should SwiftBite move to microservices?"

The **senior** candidate explains bounded contexts (areas with their own words and rules), the Strangler Fig (replacing a system piece by piece), Service Bus and Container Apps. It is correct, and it is a good answer.

The **principal** candidate asks three questions first: "How many teams do we have? What hurts right now, in money or in customers? And what can we stop doing to pay for this?" Then they give a recommendation with a cost, a risk, a timeline and a way to undo it.

> **Aha!** At principal level the interviewer is not checking if you know the pattern. They expect that you do. They check if you know **when not to use it**, **what it costs**, and **how you would get 40 engineers to agree**.

### The five lenses principal answers are judged on

| Lens | What the interviewer listens for | Weak signal | Strong signal |
|---|---|---|---|
| **Strategy** | Do you connect design to business results? | "Microservices are best practice." | "This cuts the time from code to release from two weeks to a day. That unblocks the partner launch." |
| **Org design** | Do you see that teams and system design shape each other (Conway's Law)? | Ignores team structure | "Six teams, so I would aim for about six units that release separately, not twenty." |
| **Risk** | Do you name ways it can fail, blast radius (size of damage) and how to undo it? | Only the path where all goes well | "If this goes wrong, here is how we roll back, and here is the alert that tells us." |
| **Cost** | Do you think in cost per unit (for example per order)? | "The cloud scales." | "This adds about X to the cost per order; here is why it is worth it." |
| **Influence** | Can you lead without authority, and say no? | "I would order it." | "I would write the ADR (decision record), talk to the two doubtful leads first, and test with one team." |

### How to answer: the principal's shape

1. **Clarify** the goal, the limits and what "good" means (two or three questions, not twenty).
2. **Frame** (lay out) the options, usually three, including "do nothing" or "do less".
3. **Recommend** one, and say aloud what you give up.
4. **De-risk** (lower the risk): steps, a small trial, a measure of success, a way back.
5. **Land it** (get it accepted): who must agree, and how you would bring them with you.

> **Watch out!** The most common failure at principal level is a **long brilliant speech**. You talk for twelve minutes about a perfect design and never ask what the business needs. Interviewers write "cannot be trusted with stakeholders (the people affected)". Pause. Ask. Then design.

---

## Strategy and decomposition

"I'd put these two services back together," says a candidate.

"Why?" asks Anita.

"They feel like one."

"I can't take a feeling to two teams."

"Then I'd look at the last six months: how often did both change in the same pull request?"

"Now I have something to show them." A thin answer has an opinion. A strong one brings the evidence.

### Q41. How do you diagnose a distributed monolith, and when would you merge microservices back together?

> **The idea:** Splitting code does not make teams independent. If services must still change and deploy together, you have one system with extra network calls.

**Short answer:** A distributed monolith is a system split into services that still cannot change, deploy or fail on their own. You pay the cost of a distributed system and keep all the tight links of a monolith. I find it using evidence:

- services that must be deployed together;
- many small synchronous calls;
- shared databases;
- changes for every feature that need several teams.

I fix it by drawing the borders again. When two services always change together, I **join them again**. Joining is a success, not a defeat.

**Full answer:**

Imagine SwiftBite in year 3. There are 22 services. Every Thursday, five of them must deploy together "or checkout breaks". That is a warning sign. Here is the checklist I would use to find the problem, with the evidence for each:

| Symptom | How to measure it | What it usually means |
|---|---|---|
| **Lockstep deploys** (released together) | Count releases where 2+ services had to be released in a fixed order (from CI/CD history) | The agreement between them is not stable, or they are one service in two repos |
| **Change coupling** (changing together) | From git history: how often do services A and B change in the same pull request or the same week? | The border is in the wrong place |
| **Chatty synchronous chains** (many calls that wait) | Application Insights Application Map: how deep the calls go and calls per request | A request needs 6 steps to answer one question; delay and failure multiply |
| **Shared database** | Two services read or write the same tables | A hidden link; a change in table design breaks the other team |
| **Shared "common" library with business logic** | Packages that every service must upgrade together | A monolith that came back through NuGet packages |
| **Cross-team features** | Share of features that need 3+ teams | Teams are not organised around the business areas |

At SwiftBite, the data showed that **Ordering and Cart** changed together in 78% of pull requests. They called each other 14 times per checkout, and had been deployed together for six months. They were one bounded context. An engineer who meant well had split it, thinking "smaller is better".

**When to join them again:**
- The two services are in the same **bounded context** (same words, same rules, same team).
- They **change together** most of the time.
- One cannot do anything useful when the other is down.
- The split gives **no benefit from separate scaling**.

**How to join them safely:**
1. Write an ADR (architecture decision record): "Merge Cart into Ordering", with the evidence above.
2. Put both behind one API in APIM first, so clients do not notice.
3. Move Cart's code into Ordering as a **module** (a modular monolith inside one service). At first, keep its tables in a separate schema.
4. Switch traffic, then delete the old Cart service and its pipeline.
5. Measure: how often you deploy, p95 checkout delay, number of incidents.

> **Aha!** Microservices are a **way to reach a goal**, not a score. A principal who can say "we went too far, and here is the evidence" is worth much more than one who defends every split.

**What great candidates add:** they mention Conway's Law and team ownership (one team per service is a good simple rule). They use data about which code changes together, not opinions. And they say that the cure is often a **modular monolith** for each team, not one very large monolith again. Reference: [Chapter 2](#services-breaking-monolith).

**Red flags:** "We should never merge services, that is going backwards." Or the opposite extreme: "Microservices were a mistake, let's put everything back in one app."

**Follow-up:** The team that owns Cart is proud of it and refuses to merge. What do you do?
Show them the data in private first, not in a meeting. Ask what they are afraid of losing. Often it is ownership or being seen, not technology. Offer that the joined module stays theirs, with its own code owners and folder, inside the Ordering app. If they still disagree, take the ADR to the architecture group with both views written fairly, and let the responsible leader decide. Then support the decision, whichever it is.

**Follow-up:** How would you stop a distributed monolith from forming in the first place?
Three guardrails:

- services own their data (no shared tables);
- contracts (agreed API shapes) have versions and tests (consumer-driven contract tests);
- a "new service" needs a short ADR that names the bounded context, the owning team and why it cannot be a module.

Also check every three months which repos change together.

**Follow-up:** Is a modular monolith just a monolith with better marketing?
No. A modular monolith has module borders that are **enforced**: separate projects, internal APIs, architecture tests such as ArchUnitNET or NetArchTest, separate schemas. So you can take a module out later with little work. A "big ball of mud" (a system with no structure) has no borders at all.

---

### Q42. Build vs buy: should SwiftBite build its own messaging, workflow or orchestration platform?

> **The idea:** Every system you build, you must also run. Spend your own effort on what makes your company different, and buy the rest.

**Short answer:** Almost never build things that do not make you different. Buy (or use managed services) for messaging, workflow engines, identity and observability. They are hard and boring, and others do them better.

Build only what makes SwiftBite win, such as dispatch and pricing logic. To decide, look at the total cost of ownership, including the people who must run it at 3 a.m.

**Full answer:**

Here is the trap. Amit's team needs a saga orchestrator (workflow coordinator) for checkout. Someone says: "It is only a state machine and a table. I can build it in two sprints (short work periods)."
Two years later, SwiftBite owns a home-made workflow engine. It has its own retry logic, its own bugs, its own on-call list and one engineer who understands it.

I use a simple table to score it:

| Question | Build | Buy / managed |
|---|---|---|
| Does it **make us different** for customers? | Yes: dispatch, arrival time prediction, pricing | No: queues, identity, logging |
| Is there a **mature managed option** on Azure? | No | Service Bus, Durable Functions, Logic Apps, Entra ID, Application Insights |
| Who runs it at **3 a.m.**? | Us, for ever | Microsoft, under an SLA |
| **Total cost** over 3 years (people + infrastructure + incidents) | Usually guessed 3–5x too low | Visible on the bill |
| **Exit cost** if we change our mind | Code is not tied to a vendor, but much knowledge is lost | Some lock-in (hard to move); reduce it with thin layers at the edges |

For SwiftBite's workflow needs, the choices are:

| Need | Option | Best for | Watch out |
|---|---|---|---|
| Long-running saga in code | **Durable Functions** (orchestrator functions) | Workflows that developers own, retries, timers, steps where a person approves | Orchestrator code must be deterministic (same result every run) |
| Integration flows | **Logic Apps** | Connecting software services, adding partners | Harder to version and test than code |
| Workflow in containers | **Dapr Workflow** on Container Apps or AKS | Teams already using Dapr | Check how mature the feature is for your Dapr version |
| Messaging | **Service Bus** | Commands, sagas, ordered sessions, dead-letter queues | Premium tier for separation and scale |
| Streaming | **Event Hubs** | Rider GPS, click data | It is not a task queue |

> **Real-world scenario:** SwiftBite chose Durable Functions for the checkout saga and Service Bus for messages. The two-sprint "own engine" would have needed exactly what Durable Functions already had: timers for payment timeouts, retries, state that is safe to replay and a monitoring view.

**What great candidates add:** they say that "buy" also has costs (lock-in, limits, price changes). They reduce lock-in at the **edges** (a thin layer around the SDK) instead of building one very basic layer over everything.

**Red flags:** "We will build it because we do not want to be locked to a vendor." With no cost study, that is a belief, not architecture.

**Follow-up:** Durable Functions hits a limit you didn't expect. Now what?
First check whether it is a real limit or a design problem. For example, a very long orchestration history may need "continue as new" (start a fresh history), or too much work may run in parallel. If the limit is real, separate the busy part: keep orchestration for the control flow and move high-volume steps to Service Bus with simple workers. Write the limit in the ADR, so the next team knows.

**Follow-up:** How do you avoid lock-in without crippling yourself?
Lock-in is a cost, not a crime. Keep **business logic** free of SDK types. Put messaging behind small interfaces (`IOrderEvents.Publish`). Use open formats (CloudEvents, OpenTelemetry, OpenAPI) and keep infrastructure as code. Then moving later is expensive but possible. That is the right level of insurance for most companies.

---

### Q43. What's your strategy for tech debt and a modernisation roadmap?

> **The idea:** Tech debt is the later cost of an earlier shortcut. You can only manage it once people can see it and what it costs.

**Short answer:** Treat tech debt (old shortcuts that cost you later) like money debt. Make it visible, put a cost on it, and pay the most expensive debt first. I keep a debt list linked to business pain (incidents, delivery time, cost).

I keep a fixed part of team time for it. I run modernisation as a plan of small steps that can be measured, never one big rewrite.

**Full answer:**

Not all debt is bad. Meera's shortcuts in year 1 helped SwiftBite reach the market. The problem is debt with **no known price**: debt that nobody sees until it breaks. For example, a report reads the Orders table for months, and then comes a busy Friday.

**Step 1: make it visible.** A debt list, one row for each item:

| Item | Pain it causes | Cost of delay | Fix effort | Owner |
|---|---|---|---|---|
| Promotions shares Ordering's database | Two outages last quarter; every table change needs both teams | High | 6 weeks | Promotions team |
| No contract tests on the Partner API | "Small" changes broke partners twice | Medium | 2 weeks | Partner Portal team |
| .NET version two major versions behind on Notifications | Security fixes stop soon | High (deadline) | 1 week | Notifications team |

**Step 2: order by cost of delay.** Think of it as an "interest rate". How much does this debt cost us **every month** in incidents, slow delivery or cloud bills? Fix the highest first.

**Step 3: pay for it.** There are three models, each with trade-offs:

| Model | How it works | Best for | Watch out |
|---|---|---|---|
| **Fixed share** | Each team always spends a set part of its time on debt | Ongoing care | Easy to drop quietly under pressure |
| **Debt sprints** | One special sprint each quarter | Medium items | Debt grows between sprints |
| **Roadmap items** | Big debt becomes a paid project with a business reason | Data moves, platform moves | Needs a senior leader who supports it |

**Step 4: the modernisation roadmap (plan).** Short, in stages, measurable. For example:

- Q1: all services on a supported .NET version.
- Q2: Promotions on its own database.
- Q3: contract tests on every public API.
- Q4: remove the last shared library.

Each step has a measure (incidents, how often you deploy, cost per order).

> **Aha!** Senior leaders do not pay for "refactoring" (cleaning code). They pay for **"two fewer outages a quarter"** and **"new partners added in days, not weeks"**. Put debt in those words.

**What great candidates add:** they mention the DORA metrics as the scoreboard. These are how often you deploy, time from code to production, share of changes that fail, and time to recover.
They also separate debt taken on purpose (a known shortcut with a plan) from debt that happened by accident.

**Red flags:** "We will rewrite it from zero." Or "we will fix debt when we have time" (you never will).

**Follow-up:** The CEO wants features, not debt work. How do you win that argument?
Do not argue in engineering words. Show last quarter's incidents and their cost in lost orders. Show how long the last five features took.
Suggest a small test that everyone can see: "Give us four weeks on the Promotions database and we expect no schema incidents next quarter." Then report back honestly, whatever happens.

**Follow-up:** How do you stop new debt from piling up while you pay down the old?
"Definition of done" includes tests, telemetry and documents. ADRs record planned shortcuts with an end date. And the platform team's golden paths (ready-made recommended ways) make the right way the easy way (see Q50).

---

## Data and consistency at scale

"Do you prefer correct data or an app that always answers?" asks Anita.

"For which data?" asks the candidate. Anita smiles, because that was the point.

"For payments."

"Then I'd rather say 'please wait' than charge a wrong amount. For the menu, I'd rather show an old price than an empty screen."

### Q44. Explain CAP and PACELC in plain words, and apply them to SwiftBite.

> **The idea:** When parts of a system cannot talk, you choose between refusing and answering with old data. Even on a normal day, you trade speed against freshness.

**Short answer:** CAP says: when the network breaks in two (a partition), a distributed system must choose. It can stay **consistent** (refuse some requests) or stay **available** (answer, maybe with old data). PACELC adds the normal day: **even with no partition**, you trade **delay (latency)** against **consistency**.

Different SwiftBite data needs different choices. Payments choose consistency. Menus and rider locations choose availability and speed.

**Full answer:**

Here is the comparison I use. Two SwiftBite offices keep a shared notebook of orders. The phone line between them goes down (a **partition**).
- **Choose consistency (CP):** both offices stop writing until the line is back. Nobody sees a wrong number, but nobody can take orders.
- **Choose availability (AP):** both keep writing. Customers are served, but the notebooks differ and someone must fix it later.

PACELC (from Daniel Abadi) adds: **Else**, when the line is fine, do you wait until both notebooks confirm every write (consistent, slower)? Or do you confirm in one office and copy in the background (less delay)?

For SwiftBite:

| Data | Choice in a partition | Choice normally | Azure fit | Why |
|---|---|---|---|---|
| **Payments and refunds** | Consistency | Consistency | Azure SQL (one writer, ACID) | Charging Geeta twice is worse than a 30-second error |
| **Order state** | Consistency for the write, availability for reads | Consistency | Azure SQL; read model in Cosmos DB | One source of truth for the order status |
| **Menus and catalog** | Availability | Latency | Cosmos DB with session or eventual consistency, plus cache and CDN | A menu 10 seconds old is fine |
| **Rider locations** | Availability | Latency | Redis + Event Hubs | A location from 4 seconds ago is better than none |
| **Shopping cart** | Availability | Latency | Cosmos DB, multi-region | Let people keep adding food; merge when there is a conflict |

Cosmos DB makes this real with **five consistency levels**: strong, bounded staleness, session, consistent prefix and eventual. Most apps use **session** consistency: you always see your own writes, and others may be a little behind.

> **Watch out!** "Our system is CP" means nothing for a whole company. A good design chooses **for each kind of data**. The interviewer wants to hear that menus and payment records follow different rules.

**What great candidates add:** they note that the "C" in CAP (every read sees the latest write) is not the "C" in ACID. They say that partitions are not rare at large scale; they happen on normal days. They connect the choice to **what the user sees**: what does Geeta see during the partition?

**Red flags:** "We will use strong consistency everywhere to be safe." That gives you delay and outages you do not need.

**Follow-up:** Strong consistency for payments, but the payment region goes down. What happens?
Payments are not available until failover. That is a choice made on purpose. With Azure SQL failover groups, you move to the second region. Copying is asynchronous, so a little data may not have arrived (your RPO, the data you may lose). The safety net is **idempotency** and reconciliation (comparing records) with PayFlow. Every payment has an idempotency key. So after failover we ask PayFlow "did this charge happen?" instead of guessing. See [Chapter 5](#services-resilience).

**Follow-up:** How would you explain eventual consistency to the product manager?
"When Spice Route Kitchen changes a price, customers see it in a few seconds, not at once. In return, the menu loads fast for 10 million people and stays up even if one region has problems. At checkout, we always check the price again before we charge, so nobody pays the wrong amount."

---

### Q45. Design multi-region active-active for SwiftBite. How do you resolve write conflicts?

> **The idea:** Active-active means two regions accept writes. Both may change the same data, so you must plan how to avoid or settle that clash.

**Short answer:** Active-active means both regions take real traffic and writes. It is the strongest option against failure and the most complex. I would let many places write only **some** data (carts, preferences, rider state).

Money data keeps one writer, with fast failover. Conflicts are handled by design. Avoid them by splitting data (a home region for each customer or city).

Solve the rest with "last writer wins", merge rules or a conflict feed (a list of conflicts).

**Full answer:**

**Step 1: do you really need it?** Active-active is right when the business cannot accept minutes of downtime **and** you already handle one region well (zones, retries, idempotency). For SwiftBite at 10M users, each minute of the dinner peak is worth a lot of money. So it was right for the ordering path.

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
| Cart | Multi-region writes (Cosmos DB) | Merge: keep all items, newest quantity for each item |
| Customer preferences | Multi-region writes | Last-writer-wins on a timestamp |
| Rider live state | Write in the rider's home region | Avoid conflicts by partitioning by city |
| Orders | Write in the customer's home region | Avoid conflicts; route by home region |
| Payments ledger | Single writer (Azure SQL), failover group | No conflicts by design |

**Step 3: avoid conflicts before you solve them.** The best conflict is one that cannot happen. Send each customer to a **home region** (for example by city) using Front Door and a routing key. Then their writes almost always go to one place. Writing in many regions only matters during failover.

**Step 4: solve the rest.** Cosmos DB has two rules for writes in many regions:
- **Last Writer Wins (LWW):** the default, based on the `_ts` time stamp or a number field you choose. Simple, but it can silently throw away an update made at the same time.
- **Custom:** a merge stored procedure (code in the database), or conflicts go to the **conflict feed** for your code to solve.

For the cart, I would store items as a map (key and value list) and merge them. If Geeta added naan in Region A and rice in Region B during a short glitch, she should get both, not lose one.

> **Production war story:** During a failover drill, SwiftBite found that uses of promo codes were stored in a container with many writers. A code meant for the "first 1,000 orders" was used 1,140 times across two regions. Fix: using a code became an idempotent action with one writer, in the Promotions service's home region. Some things must never have many writers: **counters with limits, money, and stock you cannot oversell**.

**What great candidates add:** they mention testing failover often (game days) and the cost (about double the compute, plus copying). They say services must be **stateless and idempotent** for active-active to work. They refer to the Azure Well-Architected guidance for mission-critical systems.

**Red flags:** letting every region write everything. Or forgetting that SQL has one writer, and pretending failover is instant and loses nothing.

**Follow-up:** Front Door sends Geeta to Region B mid-checkout. What breaks?
If services are stateless, and the order write is idempotent with a key made on the phone, nothing breaks. Region B sends the same command again, and the idempotency key stops a copy. If session data is kept in one region's memory, checkout breaks. So: no user data fixed in memory, carts in copied storage, and payments protected by an idempotency key.

**Follow-up:** How do you know a region is "down" enough to fail over?
Front Door health checks call a deep health address that tests the important dependencies. Add an alert based on the SLO (checkout errors and delay).
For data, the decision to fail over Azure SQL is usually **customer-managed**. This means you start a planned or forced failover; it is not fully automatic. The reason is that a forced failover can lose recent writes. Write the runbook, and practise it.

**Follow-up:** What does active-active cost, and how do you justify it?
About twice the normal compute, plus data moved and copied between regions. Justify it with the cost of downtime: lost orders per minute at peak, refunds and damage to the brand. If one hour of dinner-peak downtime a year costs more than the second region, the region pays for itself.

---

### Q46. How do you separate analytics from operational data? Would you use a data mesh?

> **The idea:** Running the business and studying the business are different kinds of work. Keep heavy reports away from the databases that serve customers.

**Short answer:** Never run heavy reporting on the live service databases. Services send events or data changes to a reporting platform (for example Microsoft Fabric / OneLake, or a data lake with a warehouse), and reports run there.

A data mesh (each business area owns its reporting data as a product) makes sense when many areas and teams create data. For a smaller company, one central platform with clear ownership rules is usually enough.

**Full answer:**

Remember SwiftBite's first outage in [Chapter 1](#services-monolith)? A restaurant earnings report locked the Orders table during the Friday rush. The lesson: **reporting and daily transactions need different things**.

| | Operational (OLTP) | Analytical (OLAP) |
|---|---|---|
| Questions | "What's the status of ORD-7781?" | "Average delivery time by city, by week, last 2 years" |
| Access | Many small reads and writes | A few very large scans |
| Freshness | Now | Minutes to hours is fine |
| Store | Azure SQL, Cosmos DB | Fabric lakehouse / warehouse, Data Lake + Spark, Azure Data Explorer for telemetry |

**How data leaves the services:**

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Domain events** to Event Hubs, captured to the lake | Services publish business events; Event Hubs Capture writes them to storage | Teams that work with events; clear business meaning | Events must be designed for those who read them |
| **Change data capture / mirroring** | Database changes are copied into the reporting store (for example Fabric mirroring for Azure SQL or Cosmos DB, or the Cosmos DB change feed) | A fast start, no app changes | You share internal table designs; reporting breaks when tables change |
| **Batch extracts** | Jobs that run every night | Old systems | Old data; heavy load at certain times |

**Central platform vs data mesh:**

| | Central data platform | Data mesh |
|---|---|---|
| Who owns analytical data | A central data team | Each domain team, as a "data product" |
| Works well when | Few domains, a strong central team | Many domains, the central team is a bottleneck |
| Risk | A slow point; the central team does not understand the business area | Uneven quality without a strong platform and shared rules |
| What makes it work | Clear agreements with the source teams | A platform teams can use themselves, shared standards, shared rule-making |

For SwiftBite at 10M users with 8 business areas, I would choose **mesh-lite** (a small data mesh):

- each area owns and documents the data it publishes (events and clean tables with an owner and a schema);
- a central platform team runs the lakehouse, data catalogue and access controls;
- money numbers (revenue, payouts) have one official model.

**What great candidates add:** they treat reporting data as a **contract** (with versions and an owner). They keep personal data out of the lake unless needed, with hiding (masking) and retention rules.

**Red flags:** "Just give the reporting (BI) team read access to production." Or saying "data mesh" as a fashionable word, with no platform behind it.

**Follow-up:** The finance team and the operations team report different "orders delivered last month" numbers. How do you fix that?
Agree on one definition (what counts as delivered: the rider marked it, or the customer confirmed it?). Build one official number in the shared data model, name an owner, and remove the competing reports. This looks like a data problem, but it is a problem of rules and ownership.

**Follow-up:** CDC is so easy. Why not just mirror every service's database?
Then every service's internal table design leaks into dozens of reports. The day Ordering renames a column, finance breaks. That is exactly the tight link we split the monolith to escape. Mirroring is fine as a start, if a cleaned layer on top is treated as the contract.

---

## Reliability and multi-region

"After a disaster we're back in 15 minutes," says the candidate.

"Who measured that?" asks Anita.

"Nobody yet. It's in the plan."

"Then it's a wish." A strong answer names the last drill, and how long it really took.

### Q47. How do you design for RTO and RPO, and how do you prove disaster recovery actually works?

> **The idea:** RTO is how long you can be down, and RPO is how much data you can lose. The business chooses them, and only a real drill proves them.

**Short answer:** RTO is how long you may be down. RPO is how much data you may lose. Set them **for each business ability** with the business.

Choose the cheapest design that meets them. Prove it with planned disaster recovery (DR) drills that measure real recovery times. A DR plan that was never tested is only a hope.

**Full answer:**

**RTO (Recovery Time Objective):** "Checkout must be back within 15 minutes." **RPO (Recovery Point Objective):** "We may lose at most 5 seconds of orders." Both are **business** decisions. Engineering gives the price.

For SwiftBite I would set levels (tiers):

| Tier | Capability | RTO | RPO | Pattern |
|---|---|---|---|---|
| **Tier 0** | Checkout, payments, order status | Minutes | Seconds | Active-active or hot standby, zone-redundant, data copied to another region |
| **Tier 1** | Delivery tracking, notifications | Under an hour | Minutes | Warm standby, infrastructure as code ready |
| **Tier 2** | Partner reports, promotions admin | Hours | Hours | Redeploy from code, restore from backup |
| **Tier 3** | Internal tools | A day | A day | Backups only |

**The DR options, from cheapest to most expensive:**

| Strategy | RTO | RPO | Cost | How on Azure |
|---|---|---|---|---|
| **Backup and restore** | Hours | Hours | Low | Azure Backup, SQL point-in-time restore, geo-redundant storage; redeploy with Bicep |
| **Pilot light** | Tens of minutes | Minutes | Low to medium | Data is copied, very few servers in region B, add more on failover |
| **Warm standby** | Minutes | Seconds to minutes | Medium | A smaller copy runs in region B |
| **Active-active** | Near zero | Near zero for replicated data | High | Both regions live (see Q45) |

**Proving it works:**
1. **Runbooks** for each tier, in the repo, with named owners.
2. **DR drills every three months**: really fail over Tier 0 to region B, measure the real RTO and RPO, and switch back (fail back).
3. **Chaos experiments** with Azure Chaos Studio: stop a zone, block a dependency, add delay.
4. **Backup restore tests**: every month, restore a database to a test server and check the data.
5. **Track the gaps** as debt items with owners and dates.

> **Production war story:** SwiftBite's first DR drill found that the Key Vault in the second region did not have the PayFlow certificate. The plan said RTO 15 minutes; the drill took 2 hours 10 minutes. That drill was very valuable. It is much better to find this on a quiet Tuesday than during a real outage.

**What great candidates add:** they remember that DR includes **people** (who decides to fail over, who is on call), **dependencies** (DNS, identity, secrets, outside companies such as PayFlow). They also remember **failback** (switching back), which is often harder than failover.

**Red flags:** "Azure handles DR for us." Azure gives you the parts. You design, set up and test the recovery.

**Follow-up:** Region B has no capacity for your VM size during a regional outage. What then?
That is a real risk during large outages, because everyone fails over at the same time. Ways to reduce it:

- reserve capacity for Tier 0;
- use flexible compute (Container Apps, or AKS with several machine sizes);
- keep Tier 0 **already running** in region B (warm or active) instead of planning to create it during the disaster.

**Follow-up:** How do you set RTO and RPO with a business owner who says "zero and zero"?
Show the price of each option. "Zero and zero" for checkout means active-active and about double the cost. "Five minutes and a few seconds" may cost much less. Let them choose with numbers, then write it down and get it signed.

---

### Q48. How do you use SLOs and error budgets as a negotiation tool between product and engineering?

> **The idea:** No system needs to be perfect. An error budget says how much failure is allowed, and that guides how fast teams release.

**Short answer:** An SLO is the reliability target that users really need (for example, "99.9% of checkouts succeed within 2 seconds over 28 days"). The error budget is the failure that is allowed (100% minus the SLO). For example, of 100,000 checkouts, 100 may fail.

While budget is left, teams release quickly. When it is used up, reliability work comes first. So "release faster" against "be careful" stops being an argument. It becomes a shared rule agreed before.

**Full answer:**

Every company has this fight. Product wants features; SRE (the reliability team) wants stability. Without a rule, the loudest person wins. Error budgets replace opinion with an agreement.

**The words:**

| Term | Meaning | SwiftBite example |
|---|---|---|
| **SLI** (indicator) | What you measure | Share of checkout requests that succeed in under 2 s |
| **SLO** (objective) | The target for the SLI | 99.9% over a rolling 28 days |
| **Error budget** | 100% − SLO | 0.1% of checkouts may fail or be slow |
| **SLA** (agreement) | A contract with penalties | Promised to enterprise partners; looser than the SLO |

**The policy (agreed in advance and signed by product and engineering):**

| Budget state | What happens |
|---|---|
| Plenty left | Release freely; experiments and canaries are welcome |
| Half used early in the time window | Extra review for risky changes |
| Being used fast | An alert fires on **burn rate** (how fast the budget goes); stop risky launches |
| Used up | No new features for that service; reliability work until it is back within budget |

**Burn-rate alerts** are the main working tool. Alert when you use the budget many times faster than you can keep up, over both a short and a long time window. This catches fast disasters and slow leaks, without calling someone for every small blip.

In Azure, the SLIs come from Application Insights or Azure Monitor metrics, alerts from Azure Monitor alert rules, and dashboards from workbooks or Grafana.

> **Aha!** The great thing about an error budget is that **it allows product teams to take risks**. If checkout has budget left, the team can release the new promo system on Friday without a fight. The reliability team stops being "the team that says no".

**What great candidates add:** they pick SLOs from the **user journey** (checkout, order tracking), not from server numbers (CPU). They warn against 100% targets. And they say that the SLOs of the things you depend on (PayFlow, Azure services) limit what you can promise.

**Red flags:** "Our SLO is 100%." Or SLOs that nobody reviews, where nothing happens when they are missed.

**Follow-up:** The budget is spent but the CEO insists on launching the partner feature this week. What do you do?
Make the risk clear and make someone own the decision: "We have had three checkout incidents this month. Launching now risks a fourth during the partner announcement. Option A: launch behind a feature flag to 5% of partners, with a kill switch (a quick off button). Option B: wait one week while we fix the root cause." Often a small launch behind a flag satisfies both. If the CEO still says go, write it down, and make sure rollback is ready. Rules serve the business; they do not overrule it.

**Follow-up:** How do you set the first SLO when you have no history?
Measure current performance for a few weeks. Set the SLO a little below what you already achieve. Talk to users about what they really notice. Then make it stricter or easier at each review every three months.

---

### Q49. A major incident is in progress. You're the principal architect. What do you do, and what don't you do?

> **The idea:** In an incident, clear roles matter more than clever ideas. First stop the harm, and look for the root cause later.

**Short answer:** I support the incident commander (the person in charge) and do not take over. I put **stopping the harm before finding the cause** (restore service first, understand later). I bring knowledge about dependencies and safe switches.

I keep the important people informed through the right channel. Afterwards, I lead a blameless review that fixes the deeper causes.

**Full answer:**

Cricket-final night at SwiftBite ([Chapter 11](#services-scale)). Orders are failing. Fifty people join the call. The worst thing a senior person can do is to debug aloud and pull everyone in different directions.

**Roles in a well-run incident:**

| Role | Job |
|---|---|
| **Incident commander** (often Ritu, the SRE lead) | Coordinates, decides, watches the time. Does not debug. |
| **Operations lead** | Works on the keyboard: runs the fixes |
| **Communications lead** | Status page, executives, customer support |
| **Subject experts** | Answer questions, propose options |
| **Principal architect (you)** | Expert adviser: dependencies, blast radius, safe switches |

**What I do:**
1. **Ask what changed.** Most incidents follow a change: a release, a setting change, a traffic jump, a dependency.
2. **Suggest fixes, ordered by safety and speed.** Roll back the last release, turn off the feature flag or drop less important load (pause promotions, switch off suggestions). Then fail over or add more copies.
3. **Protect the most important path:** "Turn off the suggestions box and partner reports; keep checkout and tracking alive."
4. **Think about side effects:** "If we restart all Ordering copies at once, the cache is empty and the database gets a stampede. Restart in small groups."
5. **Write down the decisions** with times, for the review.

**What I do not do:** take command, push a risky "fix" without the commander's decision, blame anyone, or stop talking to executives.

**After the incident:** a **blameless post-incident review** within a few days. It has the timeline, impact, causes (usually several), what went well, and action items with owners. As the architect, I look for fixes to the **whole system**: missing bulkheads (separate resource pools), no circuit breaker, no load shedding, a single point of failure.

> **Production war story:** On cricket-final night, the fastest fix was not very clever. It was a feature flag that Amit had added months before: "disable live recommendations". Turning it off cut database load by a third, and checkout recovered in four minutes. **Design your kill switches before you need them.**

**What great candidates add:** they mention reduced modes designed before, regular updates (every 15–30 minutes, even with no news), and following action items until they are done. A review with no follow-up only leads to the same incident again.

**Red flags:** "I would jump in and find the bug." "I would find out who released it."

**Follow-up:** The rollback doesn't fix it. Now what?
Then the change was probably not the cause, or it left something behind (a changed database schema, a bad cache, waiting messages). Search wider: health of dependencies (Azure status, PayFlow), traffic pattern, recent setting changes. At the same time, keep reducing the harm: drop load and protect the important path. Do not let the call hold on to one theory.

**Follow-up:** An executive joins the bridge and starts asking for updates every two minutes. How do you handle it?
Politely send them to the communications lead, who gives updates at set times. Protect the focus of the people fixing the problem. Afterwards, agree rules for updating executives, so it does not happen again.

**Follow-up:** How do you make sure action items actually happen?
Each one gets an owner, a due date and a ticket. They are reviewed every week in the reliability meeting. The most important system-wide items go on the roadmap with real time set aside, not "when we have time".

---

## Platform and developer experience

"Every team must use our template," says the candidate.

"I lead one of these teams, and I don't want it," says Anita. "What now?"

"Then I'd ask what's missing."

"It can't do what my riders need."

"Then I found a hole in my own road. Thank you. I'd repair the road before I talk about rules."

### Q50. How would you set up a platform team and "golden paths" for 40+ engineers?

> **The idea:** When every team builds its own setup, everyone is slow. A golden path is an easy, supported way to do the common things.

**Short answer:** A platform team builds an internal product (templates, pipelines, infrastructure modules, standard observability). Feature teams (stream-aligned teams) can then release a new service safely in hours, not weeks. A golden path is the ready-made, supported, recommended way to build and run a service.

It is optional, but so easy that almost everyone uses it. Measure the platform by how many developers use it and how fast they become, not by how many tools it owns.

**Full answer:**

By year 3, every SwiftBite team had made its own Dockerfile, pipeline, logging setup and Key Vault pattern. Twelve services, twelve ways. New engineers took three weeks to release anything. Anita asked you to fix it.

The model comes from the book *Team Topologies* (Skelton and Pais):

| Team type | Purpose | SwiftBite example |
|---|---|---|
| **Stream-aligned** | Delivers features for one business flow | Ordering, Delivery, Catalog teams |
| **Platform** | Provides internal services that reduce what other teams must keep in their heads (cognitive load) | Ritu's platform team |
| **Enabling** | Coaches teams on new skills, for a limited time | A team that helps everyone start using OpenTelemetry |
| **Complicated subsystem** | Owns something that needs deep expert knowledge | The dispatch algorithm team |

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
1. **Treat the platform as a product.** It has users (developers), a plan and satisfaction surveys.
2. **A paved road, not a wall.** Teams may leave the path, but then they own the extra work and risk.
3. **Start small.** The smallest useful platform may be a wiki page, a template repo and a few Bicep modules. Do not build an internal cloud on day one.
4. **Measure results:** time to first release for a new service, DORA metrics, share of teams using it, developer satisfaction.
5. **Self-service**, not tickets. If developers must open a ticket and wait three days for a database, the platform has failed.

On Azure, the parts are:

- template repos;
- reusable GitHub Actions workflows or Azure DevOps templates;
- Bicep modules in a private registry;
- Azure Developer CLI (azd) templates;
- Azure Deployment Environments, for environments teams create themselves;
- an internal developer portal (for example Backstage) as the front door.

**What great candidates add:** they say the platform should reduce **cognitive load**, not add another thing to learn. For example, a new engineer releases a small change in the first week and hasn't read a line about pipelines. They warn that the platform team can become a slow point, or lose contact with real developers.

**Red flags:** "The platform team will force Kubernetes on everyone and review every release."

**Follow-up:** A senior team refuses the golden path and builds its own pipeline. Do you force them?
No, but make the trade-off clear. They then own security scanning, proof of compliance (following the rules) and on-call for their own setup. Ask why they left the path: often they found a real gap that the platform should fix. Their solution may become the next version of the golden path.

**Follow-up:** How do you prove the platform team is worth its cost?
Numbers before and after:

- time from "new service idea" to first production release (for example, three weeks down to one day);
- fewer security findings;
- fewer incidents caused by wrong settings;
- developer survey scores.

Turn the engineer hours saved into money for the CFO (finance head).

---

### Q51. For the whole organisation, would you standardise on Azure Container Apps or AKS?

> **The idea:** A standard reduces the number of ways to run things. Pick the simpler platform as the default and require a reason for the exception.

**Short answer:** Make **Container Apps** the standard for most teams. It gives containers, autoscaling (also to zero), revisions, traffic splitting and Dapr, without running Kubernetes yourself. Choose **AKS** when you need full Kubernetes control: custom operators, special networking or scheduling, many GPUs, or a strong platform team to run it.

Many organisations use both. Container Apps is the standard, and AKS is the exception that needs a reason.

**Full answer:**

| Question | Container Apps | AKS |
|---|---|---|
| Who manages the control plane and upgrades? | Azure, completely | You manage node pools, upgrades and add-ons (less with AKS Automatic; check its current status and limits) |
| Kubernetes API access | No | Full |
| Scaling | KEDA-based, including scale to zero | HPA, KEDA, cluster autoscaler; you tune it |
| Traffic splitting | Built in (revisions and weights) | Via service mesh, ingress controller or Argo Rollouts / Flagger |
| Dapr | Built-in option | Install and run it yourself (extension available) |
| Custom operators, CRDs, sidecars of your choice | Limited | Yes |
| Team skills needed | Containers and the Azure portal or Bicep | Kubernetes expertise, on call |
| Best for | Most web APIs, workers, event processors | Platform-heavy organisations, complex workloads, special requirements |

**How I'd decide for SwiftBite:**
- 9 of 11 services are normal HTTP APIs and queue workers, so they go on **Container Apps**.
- The **dispatch engine** needs custom scheduling, machines with much memory and a special sidecar (helper container). It gets a small, well-run **AKS** cluster owned by the platform team.
- Notifications and image processing have sudden peaks and react to events, so they use **Azure Functions** (Flex Consumption).

> **Aha!** "Should we use Kubernetes?" really means "Do we want to run a platform, or use one?" Every hour spent upgrading a cluster is an hour not spent on food delivery.

**What great candidates add:** they think about the **way out**: Container Apps runs standard containers. So moving a service to AKS later changes the deployment, not the code. They also count the people cost: running AKS in production needs real Kubernetes skills on call.

**Red flags:** "AKS, because it is the industry standard," with no word about who runs it. Or "Container Apps can do everything," ignoring real limits.

**Follow-up:** The team says Container Apps is "Kubernetes with training wheels" and they'll outgrow it. Response?
Ask "outgrow it how?" and list real needs. If none of them apply in the next 18 months, the simplicity is a benefit. Write in the ADR the conditions for moving to AKS (for example: we need a custom operator, or network features that Container Apps does not have). Look again when one of them happens.

**Follow-up:** How do you keep costs sane on AKS?
- Choose the right size for node pools and use the cluster autoscaler.
- Use spot node pools (cheap, but can be taken away) for work that can be interrupted.
- Set resource requests and limits, and scale workloads with KEDA.
- Show cost for each namespace or team (for example with AKS cost analysis), so teams see what they spend.

---

### Q52. SwiftBite wants to offer a white-label ordering platform to restaurant chains. Which multi-tenancy pattern would you choose?

> **The idea:** A **tenant** is one customer company using your platform. The choice is how much they share, which affects cost and separation.

**Short answer:** It depends on how much separation, compliance and cost each tenant (customer company) needs. The main patterns are:

- **shared everything** (a tenant ID on every row);
- **shared compute with a database for each tenant**;
- **deployment stamps** (a full copy for one tenant or a group of tenants).

For SwiftBite I would use a **mix**. Small chains share one stamp. Large business chains that need separation get their own stamps.

**Full answer:**

| Pattern | How it works | Isolation | Cost per tenant | Best for | Watch out |
|---|---|---|---|---|---|
| **Pooled (shared everything)** | One app, one database, `TenantId` on every row | Low | Lowest | Many small tenants | One missing `WHERE TenantId` leaks data; noisy neighbours (one tenant slows others) |
| **Shared app, database per tenant** | One app, one database for each tenant (elastic pools help) | Medium to high for data | Medium | Tenants that need separate data | Table changes across hundreds of databases |
| **Schema per tenant** | One database, one schema for each tenant | Medium | Low to medium | A moderate number of tenants | Tools are harder; limits with very many |
| **Deployment stamps** | A full copy of the system for one tenant or a group | High | Highest | Large companies, data location rules, very big tenants | Managing many copies |
| **Hybrid** | Shared for small tenants, stamps for big ones | Depends on the level | Matches the tenant's value | Most real SaaS (software as a service) | Two ways of working to run |

**Key design rules:**
- **The tenant comes from the identity**, never from a request value that the client can change. A token claim (from Entra ID or Entra External ID) points to a tenant.
- **Separate tenants in more than one layer**. Use filters in the app and database features such as row-level security in Azure SQL. Also use a partition key for each tenant in Cosmos DB.
- **Noisy-neighbour protection**: rate limits for each tenant in APIM (`rate-limit-by-key` using the tenant ID), quotas for each tenant, and separate queues for big tenants.
- **Cost for each tenant**: tag stamps; for shared tenants, measure use (orders, API calls) so you can charge them.
- **Adding a tenant as code**: one pipeline creates the tenant's settings and identity and, for stamps, its infrastructure.

The Azure Architecture Center has a full multitenant guide. It includes the **Deployment Stamps** pattern, the standard answer for "we need to grow by copying the whole system".

**What great candidates add:** data location (a European chain may need its data in Europe, so give it its own stamp there), different service levels for each tenant. They also mention moving a tenant from shared to its own stamp as it grows.

**Red flags:** putting `tenantId` in the URL and trusting it. Or one database for each of 10,000 tiny tenants without thinking about how to run them.

**Follow-up:** A pooled tenant runs a huge promotion and slows everyone down. Fix it now and long term?
Now: make that tenant's rate limit stricter in APIM and add more copies. Later: move tenants above a size limit to their own stamp. Design queues and partitions so one tenant cannot block the others.

**Follow-up:** How do you run schema migrations across 300 tenant databases?
Make each change work with old and new code (expand, then contract). Run them through a pipeline in groups (a few test tenants first). Record the version of each database. Make the app work with both versions during the release.

---

## Security and governance

### Q53. Design zero-trust security for SwiftBite's 100 services.

> **The idea:** Zero trust means a request is not safe just because it comes from inside. Every caller must prove who it is and may do only what it needs.

**Short answer:** Zero trust means "never trust, always check". No service is trusted only because it is "inside the network". Every call is authenticated (who is it?) and authorised (may it?), with identities that have the smallest rights, and no secrets.

On Azure: use managed identities everywhere and Entra ID tokens between services. Use private endpoints for data and separated networks. Use Key Vault only where secrets cannot be avoided. Watch constantly with Defender for Cloud.

**Full answer:**

Microsoft's zero-trust principles are: **verify explicitly** (always check), **use least-privilege access** and **assume breach** (act as if an attacker is inside). Here is what each means for SwiftBite's services:

| Principle | Layer | SwiftBite implementation |
|---|---|---|
| **Verify explicitly** | Identity | Every service has a **managed identity**; service-to-service calls carry Entra ID tokens validated by the receiver (or by APIM with `validate-jwt`) |
| | Users | Customers through Entra External ID; staff through Entra ID with Conditional Access and MFA |
| **Least privilege** | Data | Ordering's identity can read and write only the Ordering database; Azure RBAC roles limited to single resources |
| | Admin | Privileged Identity Management: admin rights only when needed, with approval, for a limited time |
| **Assume breach** | Network | Private endpoints for SQL, Cosmos DB, Service Bus and Key Vault; public access turned off; NSGs and Azure Firewall for traffic going out |
| | Detection | Defender for Cloud, Microsoft Sentinel, audit logs, alerts on unusual access |
| | Blast radius | Separate subscriptions for each environment; separate identities for each service; no shared all-powerful service principal |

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

**Simple rules for 100 services:**
1. **No connection strings with passwords.** Use Entra authentication for Azure SQL, and RBAC for Cosmos DB, Service Bus and Storage.
2. **Workload identity federation** for pipelines (GitHub Actions OIDC) and AKS pods, so there are no long-lived secrets anywhere.
3. **App roles** on each API: Payments offers `Payments.Charge`, given only to Ordering's identity.
4. **Rules are enforced**, not hoped for: Azure Policy blocks public network access on data services and requires private endpoints (see Q54).
5. **Secrets that must exist** (outside API keys such as PayFlow's) are kept in Key Vault, read with a managed identity, and changed regularly.

**What great candidates add:** a service mesh with mutual TLS (for example the Istio-based add-on on AKS). It is an **extra** layer for encryption and rules, not a replacement for token checks. And they say zero trust is a journey with stages, not a product you buy.

**Red flags:** "Everything is in a VNet, so it is safe." That is thinking only about the outer wall, exactly what zero trust rejects.

**Follow-up:** An attacker gets code execution inside the Notifications service. What can they reach?
Only what Notifications' identity can reach: its own queue subscription and the email provider key. It cannot read the Payments database (no RBAC role). It cannot reach the internet except allowed addresses (firewall rules). Its unusual behaviour should cause Defender alerts. This limited blast radius is the whole point.

**Follow-up:** Token validation on every internal call adds latency. Is it worth it?
Checking a JWT is a local signature check with cached keys, so it is cheap. Azure Identity libraries keep tokens until they are nearly expired. The cost is small. The benefit is that being inside the network gives an attacker nothing by itself.

---

### Q54. Thirty teams each want their own Azure subscriptions. How do you govern that without slowing them down?

> **The idea:** Manual approval for every team does not scale. Set the rules into the platform once, so teams can move freely inside them.

**Short answer:** Use **landing zones**. A structure of management groups with policies, network, identity and logging is set up in one place (the platform landing zone). Automation creates ready-configured subscriptions for app teams (application landing zones). Azure Policy enforces guardrails, so teams move quickly inside safe limits instead of waiting for manual reviews. For example, somebody tries to open a database to the internet. The platform says no, and nobody has to write a ticket.

**Full answer:**

The Cloud Adoption Framework (CAF, Microsoft's cloud guide) calls this **Azure landing zones**:

| Layer | What it provides | Owned by |
|---|---|---|
| **Management groups** | A tree (Platform, Landing zones → Corp / Online, Sandbox, Decommissioned) where policies pass down | Cloud platform team |
| **Platform landing zone** | Identity, central network (firewall, DNS, connections), central logging and security | Cloud platform team |
| **Application landing zones** | Subscriptions for each workload or team, already connected to network, logging and policy | Created by automation, used by app teams |
| **Policy** | Guardrails: allowed regions, required tags, no public IPs on data services, diagnostic settings on, Defender turned on | Platform team, with app teams' ideas |
| **Subscription vending** (handing out) | A pipeline or portal request creates a new subscription that follows the rules, in minutes | Platform team |

**Policy effects, from mild to strict:**

| Effect | What it does | Use for |
|---|---|---|
| **Audit** | Reports rule breaks | New rules while you introduce them |
| **Modify / DeployIfNotExists** | Fixes things automatically (adds tags, turns on diagnostics) | Routine tidying |
| **Deny** | Blocks the deployment | Strict rules: public storage, regions not allowed |

> **Aha!** Good governance feels like **safety barriers on a mountain road**, not a toll booth where you stop to pay. Teams drive at full speed; they just cannot drive off the cliff. If every deployment needs a ticket to a central team, you have built a toll booth.

**SwiftBite's rollout:** start with policies in **audit** mode for a month. Publish the compliance dashboard. Fix the findings together with teams. Then switch the important rules to **deny**. This avoids a Monday when every pipeline suddenly fails.

**What great candidates add:** policy as code (in Git, with pull requests and tests) and exceptions with end dates. They also add the link to cost control (budgets for each subscription, required cost-centre tags).

**Red flags:** one very large subscription for everything, or a central team that builds every resource by hand for other teams.

**Follow-up:** A team needs an exception to the "no public endpoints" policy for a partner webhook. How do you handle it?
First, try to avoid the exception. The webhook can come in through Front Door and APIM (which are meant to be public), while the service itself stays private. If an exception is truly needed, give a narrow policy exemption with a reason, an owner and an end date, and review it.

**Follow-up:** How do you bring existing "wild west" subscriptions under governance?
Move them into the management group tree with policies in audit mode. Measure compliance. Fix the high-risk items first (public data, missing logging). Then make the rules deny. Over time, move the worst ones into new, clean landing zones.

---

### Q55. How do you govern APIs and events across 40 teams without becoming a bottleneck?

> **The idea:** An API or event is a promise to other teams. Let tools check the promise, and keep people for the decisions that need judgement.

**Short answer:** Treat contracts (agreed API and event shapes) as real products. Have:

- standards (naming, versioning, errors, security);
- a catalogue where everything can be found;
- automatic checks in CI (checking OpenAPI and event schemas, finding breaking changes, contract tests);
- clear owners.

Governance should be mostly automatic. People review only new business areas and breaking changes. For example, Ordering renames a field by mistake, and the build turns red before a partner notices.

**Full answer:**

At 40 teams, SwiftBite had 140 APIs and 60 event types. Two teams published `OrderCreated` with different shapes. A renamed field broke a partner. Nobody knew who owned `RiderShiftChanged`.

**For APIs:**

| Practice | How | Azure / tooling |
|---|---|---|
| **Design standards** | A short style guide: resource naming, splitting results into pages (pagination), error format (RFC 9457 problem details), versioning | Written on the developer portal |
| **Contract first** | OpenAPI written before code; reviewed in the pull request | OpenAPI checking (for example Spectral) in CI |
| **Breaking-change detection** | Compare the new description with the published one; block breaks that are not approved | CI check; API Center for the list and analysis |
| **Discovery** (finding APIs) | A catalogue of every API with owner, version and life stage | **Azure API Center** for the list, APIM developer portal for users |
| **Runtime policy** | Sign-in, rate limits, quotas in one place | **API Management** |
| **Lifecycle** | Design → preview → GA (general release) → deprecated (old) → retired, with notice periods | Versions and revisions in APIM |

**For events:**

| Practice | How |
|---|---|
| **Envelope standard** (common outer format) | CloudEvents format: `id`, `source`, `type`, `time`, `subject`, plus your data |
| **Naming** | `swiftbite.ordering.order.placed.v1`: area, object, a fact in the past tense, version |
| **One owner per event type** | Only the owning service publishes it; others consume |
| **Schema registry** | Store and version schemas (for example the Event Hubs schema registry, or schemas in a shared repo with CI checks) |
| **Compatibility rules** | Add optional fields freely; never remove or reuse fields in one version; a new major version for breaking changes |
| **Catalogue** | Event catalogue with producers, consumers, examples (tools like EventCatalog, or a generated docs site) |
| **Consumer-driven contract tests** | Consumers say what they depend on; the sender's build fails if it breaks that |

> **Watch out!** The biggest event mistake is publishing **internal database rows as events** ("OrderTableRowUpdated"). Consumers then depend on your internal table design, which is exactly the tight link that events should remove. Publish **business facts**: `OrderPlaced`, `OrderDelivered`.

**What great candidates add:** a small architecture group (guild) that owns the standards, with members from the teams who change over time, not a separate police force. They also track numbers such as the share of APIs with an owner and a valid description.

**Red flags:** "Every API change goes through the architecture review board." With 40 teams, that is a slow point that teams will avoid.

**Follow-up:** You must make a breaking change to the public Partner API. How?
Publish v2 next to v1. Announce an end date for v1 with a real notice period. Add `Deprecation` and `Sunset` headers on v1 responses. Watch who still calls v1 (from APIM analytics) and contact those partners directly. Remove v1 only when traffic is almost zero, or the date arrives after plenty of warning.

**Follow-up:** Two teams both claim ownership of the "Customer" concept. Who wins?
Neither, until you look at the bounded contexts. "Customer" in Accounts (identity, profile) is not the same as "Customer" in Promotions (who can get offers, customer groups). Each area owns its own model. Accounts owns identity and publishes `CustomerRegistered`, and others keep their own copies. If they really overlap, the architecture forum decides and writes it in an ADR.

---

## Cost and FinOps

### Q56. What's SwiftBite's cost per order, and how would you set up a FinOps operating model?

> **The idea:** A total bill says little on its own. Divide it by orders to see whether each order is getting cheaper or dearer.

**Short answer:** Cost per order is the total platform cost (cloud plus outside services, maybe plus engineers) divided by orders, tracked over time and for each service. FinOps makes cost a daily engineering number that everyone shares:

- tags and sharing out, so every cost has an owner;
- showback (showing each team its cost);
- budgets and alerts for unusual spending;
- regular reviews to reduce cost;
- commitment discounts for steady use.

**Full answer:**

"The cloud bill went up 40%" sounds frightening. "Orders went up 60% and cost per order fell 12%" is good news. **Unit economics** (cost and income per unit, here per order) turns a cost number into something you can understand.

**How to calculate it:**

```text
cost per order = (Azure spend + third-party services in the order path) / orders delivered

Example breakdown for one month (illustrative numbers only):
  Container Apps and AKS       → allocated by service tags
  Azure SQL + Cosmos DB        → allocated by database / account
  Service Bus + Event Hubs     → allocated by namespace
  Front Door + APIM            → shared, split by request share
  Observability (Log Analytics) → shared, split by ingestion per service
```

Then track it for each service: "Delivery tracking costs X per order, and it grows faster than orders." That is where to look.

**The FinOps way of working** (following the FinOps Foundation's phases: **Inform → Optimise → Operate**):

| Phase | Practices | Azure tools |
|---|---|---|
| **Inform** | A tag standard (service, team, environment, cost centre), enforced by Azure Policy; splitting shared costs; cost dashboards for each team | Azure Cost Management, cost exports, Power BI |
| **Optimise** | Right-sizing, scale to zero, autoscale limits, storage tiers, tuning how much log data you send, reservations and savings plans for the steady base, spot capacity for batch jobs | Azure Advisor advice, reservations, savings plans |
| **Operate** | Budgets and unusual-spend alerts for each subscription and team, monthly cost reviews, cost as part of design decisions | Budgets, anomaly alerts, ADR template with a "cost impact" section |

**SwiftBite's usual savings, in order of what usually saves most:**
1. **Observability data**: very detailed logs in large amounts can cost as much as compute. Use sampling, log levels and cheaper basic or archive tiers where they fit.
2. **Idle non-production**: scale dev and test to zero at night and at weekends.
3. **Databases that are too big**: choose the right size; use serverless or autoscale where traffic has peaks.
4. **Commitments**: reservations or savings plans for the steady baseline (never for the spikes).
5. **A design with many small calls**: fewer calls between services means less compute and less network use.

> **Aha!** The best FinOps tool is **showing costs to the people who make the decisions**. When Amit's team saw its own cost per order on the team dashboard, they cut it by a quarter in a month, and nobody ordered them to.

**What great candidates add:** they treat cost as a **non-functional requirement** (a quality requirement) in design reviews. They say that design choices (synchronous chains, very detailed logs, too many copies) affect cost more than discounts. And they do not cut cost by breaking the SLO.

**Red flags:** "Cost is finance's job." Or buying three-year reservations before you understand the normal base level.

**Follow-up:** The CFO says the cloud bill doubled. What do you do in the first week?
- **Day 1:** check if orders also grew (the cost per order may be fine).
- **Days 1–2:** split the increase by service, resource and meter in Cost Management. Look for unusual things: a log that grew out of control, a forgotten load-test environment, a database made bigger that never went back.
- **Days 3–4:** fix the obvious waste, and set budgets and unusual-spend alerts.
- **Day 5:** report the cause, fixes, savings so far and the larger changes planned.

Be honest about what was a mistake.

**Follow-up:** Should engineering salaries be in cost per order?
For design decisions, often yes: a "cheaper" part that you run yourself and that needs two engineers is not cheaper. For the cloud dashboard, keep infrastructure cost per order separate, so teams can act on it. Show both, and label them clearly.

---

## Leadership and architecture governance

"I'm the architect, so I decide," says a candidate.

"Good. It's Friday, and 40 engineers hear your decision," says Anita. "What do they do on Monday?"

"Probably the same as on Friday." Both laugh. "So I'd write down my reasons, and talk first to the two people who doubt it."

### Q57. How do you run architecture decisions across many teams? Do you believe in architecture review boards?

> **The idea:** A central board that approves everything slows everyone. Record decisions near the work and widen the review only when the impact is wide.

**Short answer:** Make decisions close to the work and record them in Architecture Decision Records (ADRs). A small, advising group reviews them only when they cross team borders, are expensive to undo or set a standard.

An old-style review board that must approve everything becomes a slow point. An "advice process" with clear rights to decide works for many teams.

**Full answer:**

**The ADR** (made popular by Michael Nygard) is a short document in the repo:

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

**Which decisions need a wider review? A simple filter:**

| Decision type | Example | Who decides | Review |
|---|---|---|---|
| **Local, can be undone** | Which library to use inside one service | The team | None; ADR optional |
| **Local, hard to undo** | A service's database technology | The team, with advice | ADR + advice from the architecture forum |
| **Cross-team** | An event schema used by 5 teams | The owning team, with the consumers | ADR reviewed by affected teams |
| **Standard for the whole organisation** | Default compute platform, sign-in model | Architecture forum; the responsible leader approves | ADR + forum decision |

**A forum that works** (SwiftBite's "architecture advice forum"):
- Every week, 45 minutes, open to anyone. Decisions arrive as written ADRs, shared two days before.
- It **advises**: teams must **ask** for advice from affected people and experts. They do not need **permission** (the "advice process").
- The forum can send only the rare decisions that really affect everyone up to the responsible leader.
- Principles and standards are published, short and versioned.

> **Aha!** As a principal, **your influence grows through writing**. A clear ADR that 40 engineers read does more than 40 meetings. A principal who records their own wrong decisions ("ADR-0017 superseded by ADR-0042") teaches everyone that changing your mind is professional.

**What great candidates add:** they think about whether a decision can be **undone** ("one-way or two-way doors") to decide how much process it needs. For example, you can turn off a feature flag in a minute, but you can't take back an API that partners already use. They use **fitness functions** (automatic checks such as "no service calls another's database" or "p95 latency under X"), so tests enforce standards, not meetings.

**Red flags:** "I must approve every design." Or no record of decisions at all, so the same argument comes back every six months.

**Follow-up:** A team made a decision you strongly disagree with, and it's already in production. What do you do?
First, understand their situation; they may know something you do not. If it is a real risk, write it down with evidence and suggest a way forward (often a new ADR that replaces theirs, with a plan to move). Never overrule them in public or change their work without telling them. If they own the risk and it can be undone, sometimes it is right to let them learn, and help them when they change direction.

**Follow-up:** How do you influence teams that don't report to you?
- Trust (be right often and admit when you are wrong).
- Help first (work with them, remove their blockers).
- Write clearly.
- Talk to key people one to one before the decision.
- Make the right thing easy through the golden path.

Using authority is the last choice, and usually a sign that the other tools failed.

---

## System design rounds

The last three questions are the real thing: 45-minute design rounds. The interviewer cares less about your final diagram than about **how you reach it**: asking, estimating, choosing and defending your trade-offs. Each walkthrough has the same shape:

1. **Clarify** the requirements (what it does, and qualities such as speed and safety).
2. **Estimate** capacity with simple maths (say your assumptions aloud).
3. **Draw** the architecture.
4. **Model** the key data.
5. **Break it**: failure modes and what happens.
6. **Trade-offs** you accept.
7. **Roadmap**: month 1, month 6, month 12.

> **Watch out!** Do not skip estimation because "the numbers are invented". Interviewers know they are rough. They want to see you **work out** a number (orders per second, messages per second, storage per day) and let it **guide** a decision. A design that never uses a number is a drawing, not an architecture.

### Q58. Design SwiftBite's checkout for 10 million users and a 15x traffic spike.

> **The idea:** A spike is survived by doing less while the customer waits. Keep the checkout path short and move everything else behind a queue.

**Short answer:**

- Keep the synchronous checkout path short: check, reserve, save the order with an idempotency key, start payment.
- Do everything else later, using the outbox and Service Bus.
- Handle the spike with caching at the edge, autoscaling stateless services, queues and limiting what gets in when overloaded.
- Use a saga for payment, with clear "pending" states.
- Prove it with load tests at 15x before the event.

**Full answer:**

**1. Clarify.**
- What it does: browse menus, build a cart, apply promotions, pay, get confirmation, track the order.
- Qualities: a checkout success SLO (for example 99.9% within 2 seconds), never charge twice, reduce features calmly during spikes, survive across regions.
- The spike: a cricket final, when orders arrive all at once at the innings break.
- Questions I would ask: is the spike expected (a planned event) or sudden? Does PayFlow have its own rate limit? Can some features be turned off during the spike?

**2. Estimate** (say the assumptions aloud):

| Quantity | Assumption | Result |
|---|---|---|
| Orders per normal day | 10M users, about 15% order daily | ~1.5M orders/day |
| Normal dinner peak | 20% of daily orders in the busiest hour | 300k orders/hour ≈ **83 orders/s** |
| Spike | 15x the normal peak | ≈ **1,250 orders/s** |
| Menu and catalog reads | ~40 reads per order placed | ≈ **50,000 reads/s** at spike |
| Writes per order | Order, items, payment record, outbox rows ≈ 10 | ≈ **12,500 row writes/s** at spike |
| Events per order | ~6 events (placed, paid, accepted, picked up, delivered, notified) | ≈ **7,500 events/s** at spike |

The numbers tell us three things:

- **reads must come from cache and CDN** (50k per second should never touch SQL);
- **the write path must be small**;
- **PayFlow's rate limit may be the real bottleneck** (slowest point).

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
1. The app creates an **idempotency key** when the user taps "Place order", and keeps it for retries.
2. APIM checks the token and limits each user's rate. When overloaded, **admission control** (limiting what gets in) returns a friendly "busy, try again in a few seconds" (HTTP 429 or 503 with `Retry-After`). This is better than letting everything time out.
3. The BFF calculates the cart price again from cached catalog data (prices are confirmed at checkout, never trusted from the client).
4. Ordering saves the **order (status `PendingPayment`) and an outbox row in one SQL transaction**. A unique rule on the idempotency key protects it. It returns `202 Accepted` with the order ID in well under a second.
5. The outbox relay publishes `OrderPlaced` to Service Bus.
6. The payment saga charges PayFlow with its own idempotency key. On success it publishes `PaymentSucceeded`, Ordering marks the order `Confirmed`, and the app updates by push or by asking again.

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

At 12,500 writes per second, one database may need help. The options are:

- Azure SQL Hyperscale with a careful schema;
- **sharding orders by city** (each shard is a separate database);
- or moving the order write model to Cosmos DB, partitioned by order ID, while payments stay in SQL.

I would decide with a load test, not a guess.

**5. Failure modes:**

| Failure | What happens | Design answer |
|---|---|---|
| PayFlow slows down | Payment calls pile up | The circuit breaker opens; orders stay `PendingPayment`; the saga retries with backoff; the customer sees "confirming payment" |
| PayFlow rate limit reached | 429s from PayFlow | A token-bucket limiter in front of PayFlow; the queue holds the burst; a higher limit agreed before the event |
| Service Bus unavailable | Events cannot be published | The outbox keeps them safely in SQL; the relay retries; nothing is lost |
| Cache stampede after a deploy | Catalog reads all hit Cosmos DB at once | Fill caches before; join requests; restart copies at different times |
| Hot shard (stadium city) | One city's database is overloaded | Shard by city plus smaller shards, or by a hash of the order ID |
| Region outage | Region A is down | Front Door fails over; stateless services; idempotent retries; SQL failover group |
| Retry storm | Clients and services all retry together | Backoff with random delays, retry budgets, `Retry-After` headers |

**6. Trade-offs I accept:**
- **Asynchronous confirmation**: the customer sees "order placed, confirming payment" for a second or two. That gives much better survival of failures.
- **Eventual consistency** between Ordering and the services after it.
- **Cost**: Service Bus Premium and extra capacity during events cost more. That is cheaper than a failed cricket final.

**7. Roadmap:**

| When | What |
|---|---|
| **Month 1** | Idempotency keys from start to end; outbox; payment saga with pending states; checkout SLO and dashboards; first load test at 3x |
| **Month 6** | Caching and CDN for the catalog; admission control in APIM; load tests at 15x with Azure Load Testing; feature flags to switch off less important features; game day |
| **Month 12** | Order sharding or a Cosmos write model if load tests need it; multi-region active-active for checkout; a second payment provider as backup |

**What great candidates add:** a **pre-scaling plan** for known events (add copies before the match starts, because autoscaling is slow to react). A "degradation menu" agreed with product (what we turn off first). And a room with dashboards where the team sits during the event.

**Red flags:** a synchronous chain of six services in the checkout path, or "autoscaling will handle it" with no load test.

**Follow-up:** What if the message broker goes down right after the order is saved but before the event is published?
That is exactly why the outbox exists. The order and the outbox row are saved in the same SQL transaction. So the event is stored safely even if Service Bus is down. The relay keeps trying, and when Service Bus is back, the event is published. Consumers must be idempotent, because the relay may publish the same message twice (at-least-once delivery).

**Follow-up:** PayFlow says you can only send 500 payment requests per second. Now what?
Then 1,250 orders per second cannot all be charged at once.

- Put the payment commands in a queue (Service Bus).
- Take them out through a rate limiter at 500/s, and show customers "confirming payment" a little longer.
- Ask for a higher limit for event nights.
- Later, add a second provider and share the requests between them.
- Measure: maybe only 60% of orders pay by card, and the others use a wallet with a different limit.

**Follow-up:** How do you test a 15x spike before the real event?
Use Azure Load Testing with realistic scripts (the usual shares of browse, cart and checkout). Run it against an environment like production and increase to 15x while you watch the SLO dashboards. Also run a chaos experiment (Chaos Studio) during the test: stop a zone, slow down the fake PayFlow. Fix the bottleneck and test again. Do it weeks before, not the night before.

---

### Q59. Design real-time rider tracking for 200,000 concurrent riders.

> **The idea:** This is a flood of small location updates. Keep the latest position somewhere fast, and treat the history as a separate need.

**Short answer:**

- Riders send GPS signals with a light protocol into a streaming system (Event Hubs, maybe with Event Grid's MQTT broker in front).
- Stream processors keep the **latest position** in a fast location index in memory (Azure Managed Redis).
- They store a **thinned-out trail** for each trip.
- They push updates to watching customers through Azure Web PubSub or SignalR Service.
- Dispatch asks the location index for the nearest riders.
- All raw signals go to the data lake for analysis.

**Full answer:**

**1. Clarify.**
- Riders: send their location while on shift; it must work on weak mobile networks and save battery.
- Customers: see their rider move smoothly on a map, only during an active delivery.
- Dispatch: "find the 10 nearest free riders to Spice Route Kitchen" in milliseconds.
- Qualities: data only a few seconds old, privacy (location is personal data), traffic peaks in one city.

**2. Estimate:**

| Quantity | Assumption | Result |
|---|---|---|
| Concurrent riders | Given | 200,000 |
| Ping interval | Every 4 s while moving | **50,000 pings/s** |
| Ping size | ~200 bytes (rider ID, lat, long, speed, heading, time, sequence) | ≈ **10 MB/s** ingress, ≈ 36 GB/hour raw |
| Customers watching | ~300,000 active deliveries, one update every 4 s | ≈ **75,000 pushes/s** outbound |
| Dispatch queries | ~1,250 orders/s at spike, one nearest-rider query each | ≈ 1,250 geo queries/s |

> **Aha!** The raw signals are large in total, but the **useful state is tiny**: 200,000 riders × one latest position ≈ tens of megabytes. Keep the busy state small and in memory. Send the large flow to cheap storage.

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
| Device connections | Event Grid namespace **MQTT** broker | MQTT is light and copes with weak networks; Azure manages the connections | HTTPS to a receiving API (simpler, heavier for each signal) |
| Stream backbone | **Event Hubs** | Built for high-volume streams, partitions, replay, Capture | Service Bus is not designed for this amount of measurement data |
| Busy state and location queries | **Azure Managed Redis** with geospatial commands (`GEOADD`, `GEOSEARCH`) | Finds the nearest riders in milliseconds | Cosmos DB location queries (slower, safer storage) |
| Push to customers | **Azure Web PubSub** or **SignalR Service** | Managed WebSockets (open two-way connections) at scale, a group for each order | Asking every few seconds (simpler, wasteful) |
| Trip history | **Cosmos DB** with TTL | One document per trip, deleted automatically for privacy | Azure Data Explorer if you need much analysis |
| Analytics | **Capture** to the lake | Cheap, can be replayed | Stream Analytics for live totals |

**Note on size:** 50,000 events per second is far more than a few Event Hubs Standard throughput units can handle. Each unit covers about 1 MB/s or 1,000 events/s of incoming data (check current limits). Options:

- Premium processing units or a Dedicated cluster, with the size chosen by a load test;
- fewer events at the source. Send only when moving. Send less often while the rider waits at a restaurant. Drop signals where the position did not really change.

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
| Rider in a tunnel, signals stop | Show the last known position with "updating…"; on the phone, estimate movement along the route |
| Signals arrive in the wrong order | A sequence number for each rider; the processor ignores older `seq` |
| Redis node failover | The busy state can be rebuilt: replay recent minutes from what Event Hubs keeps |
| Processor crash | Event Hubs checkpoints (saved read positions); a new copy continues from the last one |
| Stadium hotspot (cricket final) | Partition by a hash of the rider ID, not by city, so one city cannot overload one partition |
| Complaints about battery use | Change how often signals are sent; store them on the phone when offline and send them together later |
| Privacy | The customer sees the location only during their active delivery; trails expire by TTL; raw data in the lake has access control and is kept small |

**6. Trade-offs:**
- **Freshness against cost and battery:** 4 seconds is a product choice; 1 second would make the load four times bigger.
- **Redis for busy state** gives up safe storage to get speed; the stream is the lasting record.
- **MQTT broker** adds one more part, but saves the rider's battery and handles reconnecting well.

**7. Roadmap:**

| When | What |
|---|---|
| **Month 1** | HTTPS intake to Event Hubs, processor to Redis, customer asks every 5 s, trip trails with TTL |
| **Month 6** | MQTT through Event Grid, Web PubSub push, changing signal rates, load test at peak, privacy review |
| **Month 12** | Live arrival-time prediction from the stream, heat maps for operations, processing split by area in two regions |

**What great candidates add:** they separate **busy state, lasting stream and analytics**, and take a clear position on privacy. Rider location is sensitive personal data. So rules for keeping and reading it are part of the design, not added later.

**Red flags:** writing every signal into a relational database, or sending every rider's updates to every customer.

**Follow-up:** Dispatch needs "nearest free rider" but Redis says a rider is free when they've just accepted an order. How do you avoid double assignment?
Assigning a rider must be an atomic action (all in one step) with one writer, not a read of the location index. Dispatch picks candidates from Redis. Then it **claims** a rider with one atomic action. For example, a Redis transaction or Lua script sets `status=busy` only if it is now `free`, or a conditional update is made in the Delivery database. If the claim fails, try the next candidate. The location index is for **finding**; the atomic claim is for **deciding**. This is the same rule as before: "search to find, exact check to decide".

**Follow-up:** The business wants 1-second updates "because a competitor has them". Response?
Show the cost: 4x more events, more battery use and a bigger streaming tier. Suggest a middle way: 1-second updates only for the last 500 metres before arrival (when customers really watch), and 4 seconds at other times. Then run an A/B test (compare two versions) to see if customers notice.

---

### Q60. Plan the migration of a 15-year-old .NET monolith to Azure services with zero downtime.

> **The idea:** A full rewrite is risky and pays off late. Move the system as it is first, then replace it in small steps you can undo.

**Short answer:**

1. Do not rewrite. First move it to Azure as it is (rehost), copying data with very little downtime. Then you stop paying for the old data centre and get telemetry.
2. Then modernise step by step with the Strangler Fig. Put a routing layer in front.
3. Move pages (routes) one by one from ASP.NET (.NET Framework) to ASP.NET Core. Use Microsoft's step-by-step method (a YARP proxy plus System.Web adapters).
4. Take out bounded contexts as services, and split the data last.

Every step can be undone, is measured and is small.

**Full answer:**

In this scenario, SwiftBite has bought a delivery company, "Lakeview Couriers". Its main system is a 15-year-old ASP.NET MVC and WebForms app on .NET Framework. It has a 2 TB SQL Server database in their own data centre, Windows services, scheduled jobs and a message queue. The data-centre lease ends in 12 months.

**1. Clarify:**
- What does "zero downtime" mean to the business? Really zero? Or "no outage that customers see, and a few seconds of read-only mode at midnight is fine"? (Be honest: the **database switch** is where true zero is hardest.)
- Is there a fixed deadline? (The lease ends in 12 months.)
- Compliance and data location rules?
- Team: how many engineers know the old code? Are there tests? (Usually: few people, and almost no tests.)
- Hidden dependencies: file shares, scheduled jobs, mail servers, queries across databases, CLR (.NET code) in SQL, COM components?

**2. Assess (weeks 1–4):**
- List everything and map the dependencies with **Azure Catalyst** (formerly Azure Migrate).
- Add telemetry **before** you change anything: Application Insights on the old app, to learn which pages, endpoints and jobs are really used. (Often 30–40% of an old system is code that is never used.)
- Study the code with upgrade tools (for example the .NET Upgrade Assistant or newer AI-assisted tools; check current names) to estimate the ASP.NET Core work.
- Check the database for compatibility. SQL Agent jobs, queries across databases and CLR point to **Azure SQL Managed Instance** first, not Azure SQL Database.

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
| **A. Rehost** | The old app moves to App Service (Windows, .NET Framework), or to VMs if it needs COM or server access; the database moves to SQL Managed Instance | App: run old and new side by side and move traffic slowly with Front Door / DNS. Database: **online migration** with constant copying (for example the Managed Instance link or Azure Database Migration Service online mode; check current options), then a short, practised switch period |
| **B. Front door and proxy** | Put Front Door in front; deploy a new ASP.NET Core app with **YARP** that sends every route on to the old app | Zero: at first the proxy changes nothing |
| **C. Step-by-step move** | Move routes one by one into ASP.NET Core; **System.Web adapters** help share sessions and logic during the change | Zero: each route is switched in the proxy and can be switched back |
| **D. Extract services** | Take bounded contexts (Tracking, Billing, Notifications) out into services, using events and the Strangler Fig | Zero: hidden launches, side-by-side runs, comparing results |
| **E. Split data** | Each new service gets its own database; keep them in step with events or change data capture during the change | Expand-and-contract table changes; read both and compare before the switch |
| **F. Retire** | Delete old routes and jobs when telemetry shows nobody uses them | Zero |

**4. Data during the change:** at first the shared database stays the **source of truth**. New services read through APIs or copies. When a service takes ownership of its data, use **expand and contract**:

1. Add new tables.
2. Write to both (through one code path with an outbox, not improvised double writes).
3. Fill in old rows.
4. Compare the two with reports.
5. Switch reads.
6. Remove the old columns.

**5. Failure modes:**

| Risk | Mitigation |
|---|---|
| A hidden dependency breaks after the move (a file share, an IP address written in code) | Dependency mapping, side-by-side run, quick DNS rollback |
| The database switch takes longer than planned | Practise the switch at least twice on a copy; measure; plan it for the quietest hour; have a written go/no-go checklist |
| Session data breaks when routes move | System.Web adapters for shared sessions, or first move sessions to a distributed cache |
| A new route behaves differently | Copied traffic or a side-by-side run that compares answers; a feature flag for each route |
| The team gets very tired of a migration with no end | Small stages with results people can see; remove something every quarter; celebrate deletions |

**6. Trade-offs:**
- **Rehost first** means living with the old code in Azure for a while. But it meets the data-centre deadline and lowers the risk of everything after.
- **Managed Instance before Azure SQL Database** gives up some cost and newness to get compatibility now.
- **Step by step** looks slower than one big rewrite on paper. In real life it is much faster, because big rewrites often stop moving.

**7. Roadmap:**

| When | What |
|---|---|
| **Month 1** | Assessment, telemetry on the old app, landing zone ready, a plan to practise the migration, first ADRs |
| **Month 6** | Running on App Service and SQL Managed Instance; leaving the data centre is in progress; Front Door + YARP proxy live; first 10–20% of routes on ASP.NET Core; old queue replaced by Service Bus |
| **Month 12** | Data centre closed; most traffic served by ASP.NET Core; Tracking and Notifications taken out as services; the old app handles only rare cases; a plan to separate the data of the next areas |

**What great candidates add:** they start with **telemetry** and delete unused features instead of moving them. They insist on characterisation tests (tests that record what the old system does today, right or wrong) before they change behaviour.

**Red flags:** "We will rewrite it as microservices from zero and switch over in one weekend." Another is promising real zero downtime for a 2 TB database switch with no plan for copying.

**Follow-up:** Halfway through, the business asks you to pause modernisation for a big feature. What do you do?
Make the cost of pausing clear: two code bases to maintain for longer, and the team forgets the details. Look for overlap: build the new feature in the new ASP.NET Core app, so it **moves the migration forward** instead of adding to the old app. Agree a clear date to start again.

**Follow-up:** The legacy app uses a third-party component that only works on Windows with .NET Framework. Now what?
Keep that part on App Service (Windows) or a VM behind an internal API. Wrap it (an anti-corruption layer, which translates) and move everything around it. Replace it last, or when the vendor offers a modern version. You do not have to put everything in containers to modernise it.

**Follow-up:** How do you know the migration is "done"?
When the old app gets no traffic (telemetry shows zero for an agreed time), the old database has no writers, the old infrastructure is deleted. Also, running cost and incident numbers are at or below the target. Write the final ADR and celebrate the deletion.

---

## Final round: questions to ask your interviewer

At principal level, **your questions are part of the interview**. They show how you think about the job. Choose three or four:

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

Two weeks, about 90 minutes a day. Read the chapter, then **say your answers aloud**. Explaining under pressure is a different skill from knowing.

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

> **Try this yourself:** For every design question, practise the seven steps (clarify, estimate, draw, model, break, trade-offs, roadmap) until they are automatic. Interviewers forgive a missing detail. They rarely forgive a missing structure.

## Summary

- Ask what hurts and what it costs before you recommend.
- State the cost, risk and timeline with every recommendation.
- Set reliability targets with the business and test recovery.
- Let automated guardrails replace manual approval where you can.
- In design rounds, clarify and estimate before you draw.

## Next steps

- [Interview bank · Senior](#services-interview-senior)
- [Chapter 11 · Scale, reliability and cost](#services-scale)
- [Chapter 10 · Security, secrets and governance](#services-security)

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
