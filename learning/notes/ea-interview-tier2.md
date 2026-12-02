---
title: Interview bank · Tier 2, FinOps, build vs buy, strategy and modernisation
track: Enterprise Architecture
date: 2026-12-02
summary: Twenty-two questions on cloud economics, sourcing, technology strategy, modernisation and compliance, from unit economics and savings plans to Wardley maps, the 7 Rs, landing zones and the tech debt register, each with a NexaCorp answer, red flags and CTO-style follow-ups.
---

## In short

This is part 2 of the Enterprise Architecture interview bank: **Q19–Q40**. Tier 1 asked "do you understand what EA is for and how to govern without an ivory tower?" Tier 2 asks the harder question: **can you connect architecture to money, sourcing and risk?** That's where principal and enterprise architect interviews are usually won or lost, because it's where engineers stop being able to answer and executives start listening.

The questions cover:

- FinOps and cloud economics on Azure;
- build vs buy vs open source, TCO, Wardley maps and vendor exit;
- tech radars, paved roads and roadmaps;
- application portfolio rationalisation and modernisation at enterprise scale;
- landing zones, technical debt, compliance and data and AI governance;
- how you prove modernisation is actually working.

> **Aha!** In Tier 2 every good answer contains a **number** and a **name**. The number is a unit cost, a percentage or a date. The name is the person who owns the decision. "We should optimise cloud costs" scores nothing. "Cost per payment transaction, owned by Nitin, reviewed monthly with Vandana" scores well.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Economic framing** | You talk in unit costs, ranges and payback, labelled as estimates. |
| **Sourcing judgement** | You can say when to build, buy or adopt open source, and what you'd regret. |
| **Sequencing** | You know what to do first, what to defer and what to stop. |
| **Risk awareness** | You name the compliance, lock-in or delivery risk before you're asked. |
| **Tooling** | You map the idea to real Azure and Microsoft tools, and hedge what changes often. |

### The answer framework

Same five beats as [Tier 1](#ea-interview-tier1), with a money and risk lens on every step:

```mermaid
flowchart TB
  O["1 · Outcome<br/>Which business number moves?"]
  M["2 · Mechanism<br/>How the practice runs, who owns it"]
  B["3 · Boundaries<br/>When it pays, when it does not"]
  F["4 · Failure modes<br/>Cost, lock-in, compliance, people"]
  E["5 · Evidence<br/>Unit metric, report or Azure tool"]
  O --> M --> B --> F --> E
```

### Where this sits

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#ea-interview-tier1) | Q1–Q18 | Foundations: EA's purpose, TOGAF, capabilities, ADRs, governance |
| **Tier 2 (this page)** | Q19–Q40 | FinOps, build vs buy, strategy, modernisation and compliance |
| [Tier 3](#ea-interview-tier3) | Q41 onwards | Executive scenarios and CTO-level cases |

Keep [the cheat sheet](#ea-cheatsheet) and [the template library](#ea-templates) open: the unit-economics sheet, build vs buy scorecard, exit plan, roadmap and debt register quoted below all have full versions there.

> **Watch out!** All money in this bank is **illustrative**. Never quote real vendor prices in an interview unless you're sure they're current. Say "illustrative" or "order of magnitude", and talk about the method.

---

## FinOps and cloud economics

### Q19. Explain the FinOps lifecycle. How would you start a FinOps practice?

**Short answer:** The FinOps Framework (FinOps Foundation) runs in three iterative phases: **Inform** (make costs visible and allocated), **Optimize** (reduce waste and improve rates) and **Operate** (embed cost into everyday decisions and governance). You start with Inform, because you can't optimise what nobody owns, and you build a cross-functional practice of engineering, finance and product rather than a cost-cutting team.

**Full answer:**

In month 5, NexaCorp's Azure bill reached about **£400K a month**, growing three times faster than revenue. Kamini asked which feature was burning money and nobody could tell her. That's a pure Inform failure.

```mermaid
flowchart TB
  I["Inform<br/>Visibility, allocation, unit costs"]
  O["Optimize<br/>Rates and usage"]
  P["Operate<br/>Ownership, budgets, policy"]
  I --> O --> P --> I
```

What each phase meant at NexaCorp, in the order you'd do it:

| Phase | First 90 days at NexaCorp | Owner |
|---|---|---|
| **Inform** | Tag policy, cost allocation by capability and team, first unit metric (cost per payment transaction), weekly cost report per team | Vandana with Ankita's platform team |
| **Optimize** | Right-size the top 20 resources, turn off non-production at night, review log ingestion, then commit to reservations or savings plans on the stable baseline | Teams, coached by Vandana |
| **Operate** | Budgets and alerts per team, cost in the architecture review triggers, a monthly FinOps review with Kamini and Sushant | Vandana, Kamini, Sushant |

The 2025 revision of the Framework added **Scopes** as a core element, so a practice can apply FinOps to more than public cloud (SaaS, licensing, data centres, AI spend). It describes **Domains** as the business outcomes of the practice, each made of capabilities. Name them generally in an interview, and check the current framework pages before quoting exact names.

**What great candidates add:**
- The phases are a **loop**, and different parts of the estate can be in different phases at once.
- FinOps is about **value**, not just reduction. Spending more on a capability that grows revenue is a good FinOps outcome.
- The first hire is a FinOps lead who speaks both finance and engineering, like Vandana, not a tool.

**Red flags:**
- Treating FinOps as "the cost-cutting project".
- Jumping straight to buying reservations before anyone knows what's running.
- Putting FinOps entirely in finance, with no engineering ownership.

**Interviewer / CTO follow-up:** *Kamini wants 20% off the bill in a quarter. Is that realistic?*

**Answer:** Possibly, but say how. Quick wins (idle resources, oversized non-production, unattached disks, log ingestion, commitments on the stable baseline) often find meaningful savings in a fast-grown estate. But commit to a **range** after a two-week discovery, not before. And pair the saving with the growth story: "cost per transaction down", not just "bill down", because the bill should rise if the business grows.

**Interviewer / CTO follow-up:** *Where does FinOps report: CFO or CTO?*

**Answer:** Either can work if both sponsor it. At NexaCorp Vandana reports into engineering (Sushant) with a dotted line to Kamini, because the levers are engineering levers. The monthly review has both in the room. If FinOps lives only under the CFO, engineers treat it as policing.

> 🔗 **Deep dive:** A service-level FinOps operating model is covered in [Services · Interview, principal · Q56 · cost per order and the FinOps operating model](#services-interview-principal/h-q56-what-s-swiftbite-s-cost-per-order-and-how-would-you-set-up-a-finops-operating-model).

---

### Q20. What are unit economics in cloud cost, and which unit would you choose for NexaCorp?

**Short answer:** Unit economics divides cloud cost by a **business unit of value** (cost per transaction, per customer, per policy) so that cost can be judged against growth. A rising bill with a falling unit cost is healthy; a rising unit cost is a warning. Choose units that executives already track, one per major capability.

**Full answer:**

The total bill told Kamini nothing useful. Unit costs did:

| Capability | Unit | Why this unit | Illustrative trend, months 1–5 |
|---|---|---|---|
| Premium collection | Cost per successful payment transaction | Matches how finance thinks about payment margin | Rising |
| Policy administration | Cost per active policy per month | Ties to the core revenue unit | Flat |
| Quote and buy | Cost per quote | Captures pricing compute and partner traffic | Rising fast |
| Whole platform | Cloud cost as a % of revenue | The board-level number | Up from 6% to 9% |

The formula is simple; the hard part is the **numerator**. You need cost allocated to the capability (tags, shared-cost rules) and the unit count from the business (from the payments ledger or the data platform).

```mermaid
flowchart TB
  C["Azure cost data<br/>FOCUS export"]
  T["Allocation<br/>tags and shared-cost rules"]
  N["Cost per capability"]
  B["Business volumes<br/>transactions, policies, quotes"]
  U["Unit cost<br/>per capability, per month"]
  R["Monthly review<br/>with owners"]
  C --> T --> N --> U
  B --> U --> R
```

When you plotted cost per quote, it explained much of the bill shock: a partner integration was calling the pricing API for every keystroke, and each call ran a model. The fix (debounce and cache quotes) cut cost per quote by more than half, illustratively, with no infrastructure change. No reservation would have found that.

> 🔗 **Deep dive:** The same idea at service level, cost per order, is in [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters). For AI features, the per-request cost formula is in [Azure AI · The universal cost formula](#azure-tokens-cost/h-part-4-the-universal-cost-formula).

**What great candidates add:**
- Pick units the business **already reports**, so you don't need to sell a new metric.
- Separate **shared platform cost** from capability cost, or the unit swings when platform investment changes.
- Unit costs make **architecture trade-offs** discussable: "caching saves £0.002 per quote" (illustrative) is a business sentence.

**Red flags:**
- Only reporting the total bill.
- Inventing a unit nobody in the business uses ("cost per container hour").
- Ignoring shared costs, so units look artificially cheap.

**Interviewer / CTO follow-up:** *What if the business can't give you volumes per month?*

**Answer:** Use a proxy you can measure yourself, such as API calls to the "take payment" endpoint from Azure Monitor, while you work with Tanuja's data team to get the real volume from the ledger. Label the proxy clearly. Replace it within a quarter.

**Interviewer / CTO follow-up:** *Cost per transaction went up 15% this month. What do you do?*

**Answer:** Decompose it: did cost rise, volume fall, or both? Then check the drivers (a new feature, a pricing change, a commitment expiring, a logging change). Talk to the owning team before you talk to Kamini, and come back with the cause and the fix together.

---

### Q21. How would you approach tagging and cost allocation across 22 teams?

**Short answer:** Define a **small mandatory tag set** (owner, capability, environment, cost centre), enforce it with **Azure Policy** (inherit from resource groups, deny untagged groups), handle **shared costs** with documented allocation rules, and measure **allocation coverage** as a percentage of spend. Aim for 90% plus allocated within a quarter.

**Full answer:**

At NexaCorp only about 40% of spend could be traced to an owner in month 5. Here's the tag standard you'd publish:

```markdown
## NexaCorp tagging standard v1

| Tag | Required | Example | Enforced by |
|---|---|---|---|
| owner-team | Yes | payments | Policy: deny on resource groups without it |
| capability | Yes | premium-collection | Policy: allowed values from the capability map |
| environment | Yes | prod / nonprod / sandbox | Policy: allowed values |
| cost-centre | Yes | CC-4410 | Policy: inherit from subscription |
| data-classification | Yes in PCI and PII scope | confidential | Policy: audit, then deny |
| expiry-date | Sandbox only | 2027-03-31 | Automation deletes after the date |

Rules: tag resource groups, inherit to resources. One owner per resource group.
Shared platform costs are split by allocation rule (see below), not by tags.
```

How allocation works end to end:

```mermaid
flowchart TB
  subgraph enforce["Enforce at creation"]
    POL["Azure Policy<br/>require and inherit tags"]
    TPL["Paved-road templates<br/>tags pre-filled"]
  end
  subgraph allocate["Allocate in billing"]
    CM["Cost Management<br/>tag inheritance and views"]
    RULE["Cost allocation rules<br/>for shared platform cost"]
  end
  subgraph report["Report"]
    HUB["FinOps hub<br/>cost by team and capability"]
  end
  POL --> CM
  TPL --> CM
  CM --> RULE --> HUB
```

Shared costs (the hub network, Log Analytics workspace, AKS clusters shared by several teams) can't be tagged to one owner. You'd split them by a **documented rule**: by consumption where you can measure it (log GB ingested per team, CPU requests per namespace), and by a fixed proportion where you can't. Cost Management's cost allocation rules can redistribute shared subscription or resource group costs; check current docs for which billing account types support them.

**What great candidates add:**
- **Fewer tags, enforced** beats many tags, ignored. Five mandatory tags is plenty.
- Use **subscription and resource group structure** as the first layer of allocation; tags refine it. A landing-zone design with one subscription per product team makes allocation far easier (see Q36).
- Track **allocation coverage** as a fitness function (Tier 1, Q18).

**Red flags:**
- A 20-tag standard.
- "We'll ask teams to tag their resources" with no enforcement.
- Ignoring Kubernetes, where many workloads share one cluster and need namespace-level allocation.

**Interviewer / CTO follow-up:** *Some Azure resources don't support tags, or costs don't carry them. Now what?*

**Answer:** Some charges (certain marketplace or reservation-related lines, for example) won't carry resource tags directly. Use Cost Management's tag inheritance where it applies, allocate by subscription or resource group structure, and put the remainder through allocation rules. Report the unallocated remainder openly as a percentage, with a target.

**Interviewer / CTO follow-up:** *How do you allocate a shared AKS cluster?*

**Answer:** By namespace, using requested CPU and memory (or actual usage, if you prefer to reward efficiency) as the key, with tools that read cluster usage. Agree the method with the teams, write it down and keep it stable for a year so the numbers are comparable.

---

### Q22. Showback or chargeback? Which would you use, and when?

**Short answer:** **Showback** reports each team's cloud cost to them without moving money; **chargeback** actually bills the cost to their budget. Start with showback to build trust and accuracy, and move to chargeback only when allocation is reliable (90% plus) and teams genuinely control their spend. Many organisations stay on showback for good.

**Full answer:**

| | Showback | Chargeback |
|---|---|---|
| Money moves? | No | Yes, internal cross-charge to budgets |
| Needs accurate allocation? | Helpful | Essential, or disputes take over |
| Changes behaviour by | Visibility and peer comparison | Budget pressure |
| Risk | Ignored if nobody looks | Arguments about shared costs; teams avoid shared platforms to dodge charges |
| NexaCorp month 5 | **Yes**: allocation was 40% | No: it would have been a fight over the other 60% |
| NexaCorp year 2 | Kept for platform costs | Considered for business units with their own P&L |

```mermaid
timeline
  title NexaCorp's path from showback to selective chargeback
  Month 5 : Vandana joins : Tagging standard : First cost view per team
  Month 6 : Weekly showback email per team : Allocation at 70 percent
  Month 8 : Unit costs in the monthly review : Budgets and alerts per team
  Year 2 : Allocation above 90 percent : Chargeback only for business units with their own profit and loss
```

The trap you'd point out: chargeback can **punish the right behaviour**. If teams are charged for the shared payments service, some will be tempted to build their own again to "save money". So platform and shared-capability costs stay as showback, funded centrally, while product-specific spend can be charged back.

**What great candidates add:**
- The real goal is **accountability**, not accounting. Showback with a monthly conversation achieves most of it.
- Showback reports must be **actionable**: top five cost changes, with a recommendation, not a 40-row table.
- Chargeback needs finance processes (cost centres, budgets, dispute handling) to be ready, not just the data.

**Red flags:**
- Chargeback on day 1 with poor allocation.
- Charging teams for shared platforms in a way that encourages duplication.
- Showback reports nobody reads.

**Interviewer / CTO follow-up:** *Nitin says his team's costs went up because other teams use his payments service. How do you handle that in showback?*

**Answer:** That's exactly why you separate a **provider** view from a **consumer** view. Show Nitin's team its total cost and its cost per transaction; show consuming teams their share by transaction volume. Nitin is judged on unit cost, not total. Growth in usage is a success, not a problem.

**Interviewer / CTO follow-up:** *What does a good weekly showback message look like?*

**Answer:** Five lines: this week's cost and trend, unit cost and trend, the biggest change with its cause, one recommendation with an estimated saving, and a link to the dashboard. Sent to the team lead, not a distribution list.

---

### Q23. Azure Reservations or Azure savings plans for compute? How do you decide?

**Short answer:** **Reservations** commit to a specific resource type (for example a VM family in a region) for one or three years, usually for the deepest discount, and suit stable, predictable workloads. **Savings plans for compute** commit to an hourly spend on eligible compute across services and regions, with a smaller discount and much more flexibility. Cover the stable baseline with a mix, based on usage data, and never commit before right-sizing.

**Full answer:**

| | Azure Reservations | Azure savings plans for compute |
|---|---|---|
| Commitment | A resource type, quantity and region (with some size flexibility for VMs) | An hourly spend amount on eligible compute |
| Term | 1 or 3 years | 1 or 3 years |
| Discount | Typically deeper | Typically smaller |
| Flexibility | Lower: tied to type and region; exchange and refund rules apply | Higher: applies across eligible compute services and regions |
| Also covers | Some non-compute services (for example certain database and storage reservations) | Compute only |
| Best for | Steady, predictable workloads that won't move | Workloads that will change shape, region or service |

```mermaid
flowchart TB
  S["Start with 60 to 90 days of usage data"]
  RS["Right-size and clean up first"]
  Q1{"Will this workload keep the same<br/>type and region for the term?"}
  Q2{"Is it compute that may<br/>change service or region?"}
  R["Reservation<br/>for that baseline"]
  SP["Savings plan<br/>for the flexible baseline"]
  PAYG["Leave on pay-as-you-go<br/>or use autoscale and spot"]
  S --> RS --> Q1
  Q1 -->|"Yes"| R
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| SP
  Q2 -->|"No"| PAYG
```

The NexaCorp plan in month 6:

- **Reservations** for the Azure SQL ledger databases (stable, not moving) and the always-on core VM baseline.
- A **savings plan** sized below the steady compute floor across App Service, AKS nodes and Functions, because the payments consolidation will move workloads between services this year.
- **Nothing** committed for the quote engine until the keystroke bug was fixed and the baseline settled.
- **Azure Hybrid Benefit** applied to eligible Windows Server and SQL Server licences NexaCorp already owned.

Where both apply, Azure applies reservation discounts before savings plan benefits. Exchange and cancellation rules for reservations have changed over time, so check the current docs before relying on them.

**What great candidates add:**
- Target **coverage and utilisation**, not "maximum discount". Unused commitments are pure waste.
- Commit in **layers** (for example quarterly tranches) so you can adjust as the architecture changes.
- Architecture decisions affect commitments: a planned move from VMs to Container Apps argues for a savings plan, not a VM reservation.

**Red flags:**
- Buying three-year reservations in week 1 of a FinOps programme.
- Committing to 100% of current usage.
- Not knowing that commitments can go unused.

**Interviewer / CTO follow-up:** *Who decides on commitments, and who pays if they go unused?*

**Answer:** Vandana recommends, Kamini approves (it's a financial commitment), and the cost is held centrally rather than charged to a single team, so teams aren't penalised for architecture changes the enterprise wanted. Utilisation is reported monthly.

**Interviewer / CTO follow-up:** *You're about to modernise half the estate. Should you commit at all?*

**Answer:** Yes, but only on the part that won't change in the term, and favour savings plans over reservations for anything in the modernisation path. Committing nothing leaves money on the table for a year; committing everything locks you into the architecture you're leaving.

---

### Q24. Beyond rates and commitments, what are the architectural levers on cloud cost?

**Short answer:** Rate discounts reduce the **price**; architecture reduces the **quantity**. The big levers are: right-sizing and autoscale, scale-to-zero for spiky workloads, caching, async and batching, storage tiering and lifecycle, cutting cross-region and egress traffic, controlling log ingestion, choosing the right data store, and switching off non-production. Architecture levers usually beat rate levers over a year.

**Full answer:**

The NexaCorp cost lever table, ranked by illustrative impact and effort:

| Lever | Where at NexaCorp | Effort | Illustrative impact |
|---|---|---|---|
| Fix waste in the request path | Quote engine called per keystroke | Low | High |
| Log ingestion | Debug-level logs from 14 payment services into one workspace | Low | High |
| Non-production schedules | Development and test environments on 24/7 | Low | Medium |
| Right-size and autoscale | AKS node pools sized for peak, all day | Medium | Medium |
| Storage lifecycle | Policy documents kept on hot tier forever | Low | Medium |
| Cross-region traffic | A reporting job copies data between regions nightly | Medium | Medium |
| Consolidate duplicates | Two payment services, 30 databases | High | High, over a year |
| Scale to zero | Internal tools on always-on App Service plans | Medium | Low to medium |

```mermaid
pie showData
  title Illustrative NexaCorp bill by driver, month 5, in £K
  "Compute" : 168
  "Databases" : 92
  "Log ingestion and monitoring" : 56
  "Storage" : 28
  "Networking and egress" : 24
  "AI and cognitive services" : 20
  "Other" : 12
```

Two things to say clearly in an interview:

1. **Observability cost is architecture cost.** Log Analytics ingestion was the third biggest line. Fixes: sensible log levels, sampling traces, sending verbose logs to cheaper tiers (Log Analytics has lower-cost plans such as basic logs; check current docs for the plans and their limits), and setting retention by data class.
2. **Duplication is the biggest lever of all,** but the slowest. Consolidating the payment services and databases saves compute, licences, logging and on-call time together. That's the EA lever, and it needs a business case, not a script. See [Chapter 6](#ea-finops).

> 🔗 **Deep dive:** The cost side of broker and compute choices is covered in [Messaging · Ch 7 · The honest cost method](#messaging-choosing/h-the-honest-cost-method) and [Services · Ch 8 · Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see).

**What great candidates add:**
- Azure Advisor's cost recommendations are a good **starting list**, not a strategy.
- Put cost into **design reviews** as a non-functional requirement: "what will this cost per unit at 10× volume?"
- Watch out for **egress and cross-region** charges in multi-region designs; they often appear only after go-live.

**Red flags:**
- Only talking about reservations and discounts.
- Cutting observability blindly, then flying blind in the next incident.
- No sense of which lever is quick and which is strategic.

**Interviewer / CTO follow-up:** *An engineer argues that optimising cost slows feature work. How do you answer?*

**Answer:** Agree that it can, then make it cheap: cost visible in the team's dashboard, Advisor findings as backlog items, paved-road defaults that are already efficient (autoscale on, sensible log levels, lifecycle policies). Most savings should come from good defaults, not heroic sprints.

**Interviewer / CTO follow-up:** *Which lever would you pull first at NexaCorp, and why?*

**Answer:** The quote-engine waste and log ingestion: both low effort, high impact, visible within a month, and they buy credibility with Kamini for the slower consolidation work.

---

### Q25. What is FOCUS, and what is a FinOps hub? Why would an enterprise architect care?

**Short answer:** **FOCUS** (the FinOps Open Cost and Usage Specification) is an open standard schema for cloud cost and usage data; version 1.2 is generally available and AWS, Microsoft, Google Cloud and Oracle support it. **FinOps hubs** are part of Microsoft's open-source **FinOps toolkit**: a reporting platform built on Azure Data Explorer and Data Lake Storage that ingests FOCUS-aligned cost exports. An EA cares because a common schema makes cost a first-class, joinable data set, just like any other enterprise data.

**Full answer:**

Before FOCUS, every provider's bill had its own columns and meanings, and NexaCorp's SaaS invoices (NotifyHub, AuthPilot, ClaimFlow) were in spreadsheets. Joining "what we spend" to "which capability" meant bespoke scripts per source.

```mermaid
flowchart TB
  EXP["Cost Management<br/>FOCUS exports"]
  SAAS["SaaS and licence costs<br/>mapped to FOCUS columns"]
  ADLS["Data Lake Storage<br/>raw and cleaned data"]
  ADX["Azure Data Explorer<br/>FinOps hub database"]
  CAP["Capability map<br/>and team ownership"]
  PBI["Power BI reports<br/>cost by capability and unit"]
  EXP --> ADLS
  SAAS --> ADLS
  ADLS --> ADX
  CAP --> ADX
  ADX --> PBI
```

Why this is an EA topic, not just a FinOps tool choice:

| EA concern | How FOCUS and hubs help |
|---|---|
| One metamodel | Cost rows join to capability, application and team through tags and lookup tables |
| Multi-cloud or SaaS | Same columns for Azure, another cloud and (with mapping) SaaS invoices |
| Data governance | Cost data gets an owner, a schema and a retention rule like any other data product |
| Executive views | Cost per capability and unit cost come from the same governed source every month |

FOCUS defines common columns such as billed cost, effective cost, list cost, charge category, service and region; check the current specification for exact column names. Microsoft Cost Management supports FOCUS exports. The FinOps toolkit also includes Power BI reports, workbooks and the Azure Optimization Engine; its components evolve, so check the current toolkit docs.

**What great candidates add:**
- Treat cost data as a **data product** owned by Vandana, published for every team.
- Start simple: Cost Management views and exports may be enough for months; a hub pays off when you need history, multiple sources and custom joins at scale.
- FOCUS helps with **AI and SaaS spend**, which is often the fastest-growing and least visible.

**Red flags:**
- Building a bespoke cost warehouse with a home-grown schema in 2026.
- Thinking FOCUS is an Azure product.
- Deploying a hub before anyone has agreed allocation rules.

**Interviewer / CTO follow-up:** *Do you need a FinOps hub on day 1?*

**Answer:** No. Day 1 is tags, Cost Management views, budgets and a FOCUS export to storage. Add the hub when monthly questions need history beyond what the portal shows comfortably, joins to the capability map, or SaaS costs in the same view. At NexaCorp that was around month 8.

**Interviewer / CTO follow-up:** *How do you get SaaS costs into the same picture?*

**Answer:** Map each SaaS invoice line to FOCUS-style columns (billed cost, service, period, owner, capability) in a small ingestion job, with procurement as the source. It's imperfect but it puts NotifyHub and AuthPilot next to Azure in the capability view, which is exactly what build vs buy conversations need.

---

## Build, buy and vendor strategy

### Q26. How do you decide between build, buy and open source?

**Short answer:** **Build** what differentiates you and what you must control; **buy** (SaaS or a product) what's commodity and well served by the market; **adopt open source** when the capability is commodity but you need control, portability or cost advantages and can afford to operate it. Decide with a scorecard that weighs differentiation, fit, total cost, risk and exit, not with a vendor demo.

**Full answer:**

In month 3 two teams wanted to build their own notification engine and another wanted to build its own authentication. Vendors promised magic. Here's the frame you'd use:

```mermaid
flowchart TB
  Q1{"Does this capability<br/>differentiate NexaCorp?"}
  Q2{"Is there a mature market<br/>product that fits 80 percent?"}
  Q3{"Can we operate open source<br/>safely at our scale?"}
  B["Build<br/>own it as a product"]
  BUY["Buy<br/>SaaS or product, with an exit plan"]
  OSS["Adopt open source<br/>or a managed OSS service"]
  BUILD2["Build thinly<br/>on cloud primitives"]
  Q1 -->|"Yes"| B
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| BUY
  Q2 -->|"No"| Q3
  Q3 -->|"Yes"| OSS
  Q3 -->|"No"| BUILD2
```

The NexaCorp scorecard for notifications (weights out of 100, scores 1–5):

| Criterion | Weight | Build | Buy NotifyHub | Open source on AKS |
|---|---|---|---|---|
| Strategic differentiation | 15 | 2 | 4 | 3 |
| Functional fit (email, SMS, push, templates, preferences) | 20 | 3 | 5 | 3 |
| Three-year TCO (illustrative) | 20 | 2 | 4 | 3 |
| Time to value | 15 | 1 | 5 | 2 |
| Security and compliance (GDPR, data residency) | 15 | 4 | 3 | 4 |
| Exit and lock-in risk | 15 | 5 | 2 | 4 |
| **Weighted score** | 100 | **2.80** | **3.90** | **3.15** |

Notifications scored low on differentiation: customers don't choose NexaCorp because its emails are clever. So the answer was **buy**, with an anti-corruption layer in front so the vendor can be swapped (see Q29). Authentication went the same way (AuthPilot, already licensed). Pricing and risk models, by contrast, are core differentiation, so those stay **built**.

> 🔗 **Deep dive:** A service-level build vs buy for messaging and workflow is in [Services · Interview, principal · Q42 · build vs buy](#services-interview-principal/h-q42-build-vs-buy-should-swiftbite-build-its-own-messaging-workflow-or-orchestration-platform), and a library-level example in [Messaging · Ch 3 · Buy, do not build? The library options](#messaging-outbox/h-9-buy-do-not-build-the-library-options).

**What great candidates add:**
- **Buy is never zero engineering.** Integration, configuration, identity, data sync and vendor management are real work; put them in the TCO.
- Open source has **three flavours**: self-hosted, managed by a cloud provider, and commercial open source. Their TCO and risk differ a lot.
- Revisit decisions: something you built five years ago may now be a commodity worth buying. See [Chapter 4](#ea-build-buy).

**Red flags:**
- "We always build; vendors are slow." Or "we always buy; engineers are expensive."
- Scorecards with weights chosen after seeing the scores.
- Ignoring the exit cost.

**Interviewer / CTO follow-up:** *The team that wanted to build notifications is upset. How do you handle it?*

**Answer:** Show them the scorecard, and let them challenge the weights. Then give them the interesting part: they own the integration layer, the preference model and the event design, which *is* NexaCorp-specific. Engineers mostly want meaningful work, not a particular build. Recognise the work publicly when it ships.

**Interviewer / CTO follow-up:** *A vendor offers a 40% discount if you sign for three years today. What do you do?*

**Answer:** Decline the deadline. A real discount survives a two-week evaluation. Run the scorecard, check exit terms (data export, notice periods, price caps on renewal), get Jagdish's security review, then negotiate. Urgency created by a sales cycle is not a business reason.

---

### Q27. How do you calculate total cost of ownership for a build vs buy decision?

**Short answer:** TCO counts **every cost over the decision's life** (usually three to five years): acquisition or build, run (cloud, licences), people (engineering, operations, support), integration, security and compliance, change and upgrades, and exit. Compare options on the same horizon, include opportunity cost, and present ranges, not single numbers.

**Full answer:**

The illustrative three-year TCO for notifications at NexaCorp:

```markdown
## TCO · Notifications · 3 years · all figures illustrative, £K

| Cost line | Build in-house | Buy NotifyHub | OSS on AKS |
|---|---|---|---|
| Initial build or integration | 360 (4 engineers × 6 months) | 90 (integration, ACL, migration) | 180 |
| Licences or subscription | 0 | 210 | 0 |
| Azure run cost (compute, storage, logs) | 110 | 15 | 95 |
| SMS and email delivery providers | 150 | included | 150 |
| Ongoing engineering and on-call | 420 (1.5 FTE × 3 yrs) | 120 (0.5 FTE) | 300 (1 FTE+) |
| Security, compliance and audit effort | 45 | 30 | 45 |
| Exit or replacement provision | 0 | 60 | 20 |
| **Total** | **1,085** | **525** | **790** |
| **Range (±)** | ±30% | ±15% | ±25% |

Opportunity cost: the build option ties up a team that could otherwise
deliver the merchant onboarding roadmap.
```

```mermaid
flowchart TB
  A["Acquire<br/>build or integrate"]
  R["Run<br/>cloud, licences, providers"]
  P["People<br/>engineering, on-call, support"]
  C["Comply<br/>security, audit, privacy"]
  U["Change<br/>upgrades, new features"]
  X["Exit<br/>migration, data export"]
  T["Three-year TCO<br/>with ranges"]
  A --> T
  R --> T
  P --> T
  C --> T
  U --> T
  X --> T
```

The line most often missing is **people**. Engineering time is NexaCorp's scarcest resource, and the "free" in-house build cost more than twice the SaaS option once on-call and maintenance were included.

**What great candidates add:**
- Use **loaded** people costs (salary plus overheads), agreed with finance, not just salary.
- Show **sensitivity**: which assumption, if wrong, flips the decision? (Here: if message volume grows 10×, NotifyHub's tiered pricing narrows the gap.)
- Pair TCO with **value**: a cheaper option that delays a revenue feature by six months may cost more.

**Red flags:**
- Comparing a SaaS subscription with only the cloud cost of building.
- One-year horizons for multi-year decisions.
- Single-point estimates with no range.

**Interviewer / CTO follow-up:** *Kamini challenges your loaded engineering cost. What do you do?*

**Answer:** Use her number. The rate should come from finance, not from architecture, so agree it once and use it for every TCO. If it changes the answer, the decision was too close to call on cost alone, and you say so.

**Interviewer / CTO follow-up:** *How do you account for risk in TCO?*

**Answer:** Two ways: widen the range for options with more uncertainty (a new build is ±30%, a known SaaS is ±15%), and add explicit provisions for known risks, such as an exit cost for a vendor or a compliance remediation cost for self-hosted software in PCI scope.

---

### Q28. What is Wardley mapping, and when would you use it?

**Short answer:** A Wardley map (Simon Wardley) plots the components needed to serve a user need on two axes: **visibility to the user** (the value chain, top to bottom) and **evolution** (Genesis, Custom-built, Product (+rental), Commodity (+utility), left to right). It shows which components are commodity (buy or use utility), which are differentiating (build) and how they'll evolve, so it's ideal for build vs buy and strategy conversations.

**Full answer:**

A simplified NexaCorp map for "SME gets insured and pays":

```mermaid
quadrantChart
  title NexaCorp value chain vs evolution, simplified Wardley view
  x-axis Genesis and custom --> Product and commodity
  y-axis Invisible to user --> Visible to user
  quadrant-1 Visible commodity, buy or configure
  quadrant-2 Visible and custom, differentiate here
  quadrant-3 Hidden and custom, question it
  quadrant-4 Hidden commodity, use utility
  Quote experience: [0.35, 0.92]
  Risk pricing models: [0.2, 0.7]
  Embedded partner API: [0.3, 0.8]
  Notifications: [0.75, 0.6]
  Identity: [0.82, 0.55]
  Payment processing: [0.7, 0.45]
  Custom payment service: [0.3, 0.35]
  Compute: [0.95, 0.12]
  Databases: [0.88, 0.2]
```

Mermaid has no native Wardley map, so a quadrant chart is a fair approximation for an interview whiteboard. On a real map you'd draw the dependency lines and movement arrows.

What the map told NexaCorp:

1. **Risk pricing models** and the **embedded partner API** are visible, still custom-built and evolving. That's where to invest engineering.
2. **Notifications** and **identity** have moved to Product. Building them is fighting evolution: buy.
3. The **custom payment service** sits in the "hidden and custom" quadrant while payment processing itself is a product. That's the smell: NexaCorp is custom-building something the market has commoditised. Consolidate onto one thin service on top of a payment provider.
4. **Compute and databases** are utility: use managed Azure services, don't run your own.

**What great candidates add:**
- The power of Wardley mapping is **movement**: components evolve left to right over time, and so should your sourcing.
- **Inertia** is a key concept: the organisation resists moving a component to commodity because of past investment (the second payment service is pure inertia).
- Use maps in **workshops**, not as published artefacts. The conversation is the product. See [Chapter 4](#ea-build-buy) and [Chapter 5](#ea-tech-strategy).

**Red flags:**
- Confusing a Wardley map with a capability map or a 2×2 matrix.
- Placing everything in "custom" because "our version is special".
- No user need at the top.

**Interviewer / CTO follow-up:** *What's the difference between a Wardley map and a capability heatmap?*

**Answer:** A capability heatmap shows **what** the business does and how well, which tells you where to invest. A Wardley map shows **how** a user need is served and how evolved each component is, which tells you how to source and when. Use the heatmap to pick the hotspot (Premium collection), then the Wardley map to decide how to fix it (thin service on a commodity provider).

**Interviewer / CTO follow-up:** *How do you place a component on the evolution axis without arguing forever?*

**Answer:** Use evidence: how many vendors offer it, whether it's described in standards, whether customers expect it as a given, and how stable its feature set is. If three mature SaaS products and a cloud service exist, it's at least Product. Record disagreements and move on.

---

### Q29. How do you manage vendor lock-in and plan an exit?

**Short answer:** Lock-in is a **cost**, not a sin: accept it where the benefit outweighs the switching cost, and limit it where it doesn't. Manage it with an **exit plan written at purchase time**: abstractions at the boundary (an anti-corruption layer), data portability clauses, standard formats and protocols, and a tested export. Weigh the probability you'll ever leave against what isolation costs you every day.

**Full answer:**

Types of lock-in to name at NexaCorp:

| Lock-in type | Example | How to limit it |
|---|---|---|
| **Data** | Customer notification preferences live only in NotifyHub | Keep the master copy in NexaCorp; sync to the vendor |
| **API and code** | Services call AuthPilot SDK directly in 40 places | One internal identity interface; one adapter |
| **Contract** | Three-year term, auto-renew, uncapped price increases | Notice periods, renewal price caps, data export rights |
| **Skills** | Only two people know how ClaimFlow is configured | Documentation, pairing, configuration as code |
| **Platform** | Heavy use of one cloud's managed services | Accept for commodity utilities; abstract at the edges only where you'd realistically move |

The exit plan you'd attach to the NotifyHub contract:

```markdown
## Exit plan · NotifyHub · reviewed annually

- **Trigger events:** price rise above the cap, SLA breaches in 2 consecutive
  quarters, vendor acquisition, data residency change.
- **Data we must get back:** templates, delivery logs (13 months), consent and
  preference records (master is ours already).
- **Export method:** vendor API export plus a nightly copy of delivery events
  to our Data Lake Storage. Tested every 6 months.
- **Abstraction:** all services send through the internal Notifications API;
  only the NotifyHub adapter knows the vendor.
- **Fallback:** Azure Communication Services adapter prototyped; switch-over
  estimate 6–8 weeks (illustrative).
- **Owner:** Customer platform team lead · **Contract notice period:** 90 days.
```

```mermaid
flowchart TB
  S1["Service A"]
  S2["Service B"]
  API["Internal Notifications API<br/>NexaCorp's contract"]
  ACL["Adapter and ACL<br/>vendor mapping"]
  V1["NotifyHub<br/>current vendor"]
  V2["Fallback adapter<br/>prototype only"]
  S1 --> API
  S2 --> API
  API --> ACL
  ACL --> V1
  ACL -.-> V2
```

> 🔗 **Deep dive:** The anti-corruption layer pattern that makes vendor adapters clean is covered in [Design Patterns · Ch 6 · Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer).

**What great candidates add:**
- **Don't abstract everything.** A home-grown "cloud abstraction layer" over every Azure service usually costs more than any realistic migration. Abstract at **business boundaries** (notifications, identity, payments provider) where switching is plausible.
- Exit plans are a **regulatory expectation** in some sectors (financial services outsourcing rules often require them for material outsourcing); check what applies to NexaCorp with compliance.
- Test the export. An untested exit plan is a hope.

**Red flags:**
- "We're cloud-agnostic" as a goal in itself.
- Signing contracts with no data export rights.
- Calling every managed service "lock-in" and avoiding them all.

**Interviewer / CTO follow-up:** *Should NexaCorp be multi-cloud to avoid lock-in?*

**Answer:** Not as a default. Running two clouds doubles platform skills, security tooling and landing zones for a speculative benefit. Accept Azure lock-in for commodity services, keep data in portable formats, use containers and open standards where it's cheap, and revisit if a concrete driver appears (a regulator, an acquisition, a major customer requirement). Write that as an ADR.

**Interviewer / CTO follow-up:** *A key vendor is acquired by a competitor. What happens on Monday?*

**Answer:** Open the exit plan. Check the trigger, confirm data export works today, brief Jagdish on data access risk, ask legal about change-of-control clauses, and start a time-boxed evaluation of the fallback. You don't migrate on Monday; you make sure you *could*.

---

## Technology strategy and platforms

### Q30. What is a tech radar, and how would you run one at NexaCorp?

**Short answer:** A tech radar is a published, regularly refreshed view of the technologies an organisation recommends, with each item in a ring: **Adopt** (use by default), **Trial** (use on real but limited work), **Assess** (explore) and **Hold** (don't start new work with it). Thoughtworks publishes one twice a year, and Zalando and others open-sourced tools to build your own. Internally, it's a governance tool that steers choices without a gate.

**Full answer:**

NexaCorp had 30 databases and five front-end frameworks. The radar was how you'd turn that sprawl into guidance without banning anything overnight.

| Quadrant | Adopt | Trial | Assess | Hold |
|---|---|---|---|---|
| **Languages and frameworks** | .NET, TypeScript, React | – | – | Angular (two existing apps only), AngularJS, Vue, Svelte, Ember, jQuery-era apps |
| **Data stores** | Azure SQL, Cosmos DB, PostgreSQL flexible server, Azure Managed Redis | – | Vector search in Azure AI Search | Self-hosted MongoDB, MySQL on VMs |
| **Platforms** | Container Apps, App Service, Functions | AKS for complicated-subsystem teams only | – | VMs for new workloads |
| **Techniques** | ADRs, trunk-based development, IaC | Fitness functions in CI | Agentic coding with guardrails | Shared databases between services |

```mermaid
flowchart TB
  P["Proposal from any engineer<br/>GitHub issue"]
  R["Radar group reviews<br/>quarterly"]
  E["Evidence from Trial<br/>ADR and team feedback"]
  M["Move ring<br/>publish with rationale"]
  H["Hold items get<br/>a migration path and date"]
  P --> R --> E --> M
  M --> H
```

How it's governed: the radar group is three architects plus four rotating senior engineers. Anyone can propose a blip. Moving into **Adopt** needs evidence from a real Trial. Items on **Hold** get a migration path and, where justified, a portfolio decision (Q32). The radar is linked from the paved road: Adopt items have templates.

> 🔗 **Deep dive:** For converging five front-end frameworks without a big-bang rewrite, see [React · Ch 17 · Architecture at scale and migrations](#react-architecture/h-how-it-works-in-plain-english) and [Angular · Ch 15 · Monorepos and micro-frontends](#ng-micro-frontends/h-how-it-works-in-plain-english).

**What great candidates add:**
- **Hold means "don't start new things with it",** not "rewrite everything by Friday". Existing systems move according to the portfolio plan.
- Each blip needs a **one-paragraph rationale**; a radar without reasons is just a list of opinions.
- The radar should **shrink** choice over time in commodity areas and **open** it in areas of exploration.

**Red flags:**
- A radar that's never updated.
- Everything in Adopt.
- Using the radar to ban technologies with no migration plan.

**Interviewer / CTO follow-up:** *A team wants to use a database on Hold for a new service. What happens?*

**Answer:** It's a forum trigger (Tier 1, Q15). They bring an ADR saying why Adopt options don't fit. Sometimes they're right and the radar was wrong, and you move the item. More often the conversation reveals Azure SQL or Cosmos DB works fine. Either way it takes days, not weeks.

**Interviewer / CTO follow-up:** *How does the radar help hiring and security?*

**Answer:** Fewer Adopt technologies means job adverts that describe a coherent stack, onboarding that takes weeks instead of months, and Jagdish's team patching and scanning a known, small set of runtimes. That's how you'd explain the radar to Anirudh: cost of hiring and size of the attack surface.

---

### Q31. What is a paved road, and how does platform engineering support enterprise architecture?

**Short answer:** A **paved road** (or golden path) is the supported, easiest way to build and run a service: templates, pipelines, landing zones, observability and security built in. **Platform engineering** builds and runs it as an internal product. For EA, it's the most effective governance tool there is: if the paved road embodies the principles, teams comply by default because it's the fastest way to ship.

**Full answer:**

Ankita's platform team owns NexaCorp's paved road. What's on it:

```mermaid
flowchart TB
  DEV["Engineer: new service"]
  TPL["Service template<br/>in the developer portal"]
  REPO["Repo with pipeline,<br/>ADR folder, tests"]
  LZ["Application landing zone<br/>tags and policies applied"]
  RUN["Container Apps or App Service<br/>with managed identity"]
  OBS["Azure Monitor<br/>logs, traces, SLO alerts"]
  SEC["Key Vault and<br/>Defender for Cloud"]
  CAT["Service catalogue entry<br/>owner and capability"]
  DEV --> TPL --> REPO --> LZ --> RUN
  RUN --> OBS
  RUN --> SEC
  REPO --> CAT
```

Each step quietly enforces an enterprise decision:

| Paved-road feature | Principle or ADR it carries |
|---|---|
| Template asks for capability and owner | Capability map stays current (Tier 1, Q8) |
| Tags pre-filled from the template | Cost allocation (Q21) |
| Managed identity, no secrets | Security principle P2 |
| Log levels and sampling defaults | Cost lever on log ingestion (Q24) |
| ADR folder and PR template | Decision records (Tier 1, Q12) |
| Only Adopt-ring runtimes offered | Tech radar (Q30) |

The platform is treated as a **product**: it has a roadmap, users (the 22 teams), adoption metrics and satisfaction surveys. Using it is **optional but obviously better**. Teams can go off-road, but they then own everything the road would have given them, including passing the policy checks.

> 🔗 **Deep dive:** How to set up a platform team and golden paths is in [Services · Interview, principal · Q50 · platform team and golden paths](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers), with a messaging-specific golden path in [Messaging · Interview, principal · Q52](#messaging-interview-principal/h-q52-you-re-the-platform-architect-design-the-golden-path-for-messaging-across-40-teams) and an AI-tooling paved road in [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road).

**What great candidates add:**
- Measure **adoption** (share of services on the road) and **time to first deploy** for a new service. NexaCorp's target: a new service in production in under a day.
- Platform teams fail when they become **ticket queues**. Self-service is the point.
- The EA–platform relationship: EA decides *what* the defaults should be; platform makes them *real*.

**Red flags:**
- Mandating the platform before it's good.
- A platform team that builds what it finds interesting rather than what teams need.
- No way off the road for legitimate edge cases.

**Interviewer / CTO follow-up:** *Teams say the paved road is too restrictive. How do you respond?*

**Answer:** Find out what's missing. Often it's one feature (a queue type, a runtime version) that a team needs. Add it, or document an "off-road with these responsibilities" path. If the complaint is about guardrails that protect PCI or data, explain why they stay, and make them faster rather than looser.

**Interviewer / CTO follow-up:** *How big should Ankita's platform team be for 260 engineers?*

**Answer:** There's no fixed ratio, but a common range is roughly 5–10% of engineering, so something like 12–25 people across landing zones, CI/CD, developer portal and observability, growing with adoption. Justify it with time saved per team, not a ratio.

---

## Portfolio and modernisation

### Q32. How would you rationalise NexaCorp's application portfolio? Explain the TIME model.

**Short answer:** Inventory the applications, map each to capabilities, then score each on **business value** and **technical fitness**. The **TIME** model (popularised by Gartner) places each in one of four actions: **Tolerate** (high technical fitness, lower business value: leave it alone), **Invest** (high on both: improve it), **Migrate** (high value, poor technical fitness: modernise or move it) and **Eliminate** (low on both: retire it). The capability map is what reveals duplicates to eliminate.

**Full answer:**

In month 4 NexaCorp had around 120 applications and services, 30 databases and five front-end frameworks. You'd run rationalisation in four steps:

1. **Inventory**: the service catalogue plus a sweep of Azure subscriptions and SaaS invoices (shadow IT shows up here).
2. **Map to capabilities**: anything sharing an L3 capability with another application is a duplication candidate.
3. **Score**: business value (owners and product) and technical fitness (architects and teams), 1–5 each, with evidence.
4. **Decide and fund**: a TIME action, an owner and a date for each.

```mermaid
quadrantChart
  title NexaCorp portfolio by TIME
  x-axis Low technical fitness --> High technical fitness
  y-axis Low business value --> High business value
  quadrant-1 Invest
  quadrant-2 Migrate
  quadrant-3 Eliminate
  quadrant-4 Tolerate
  Commerce payment service: [0.65, 0.85]
  Second payment service: [0.45, 0.4]
  LedgerOne core: [0.15, 0.8]
  ClaimFlow: [0.7, 0.7]
  Old partner portal: [0.2, 0.2]
  Internal HR tool: [0.75, 0.2]
  Pricing engine: [0.6, 0.9]
  Legacy reporting jobs: [0.25, 0.35]
```

The resulting actions, filled in:

```markdown
## Portfolio decisions · quarter 2

| Application | Capability | Value | Fitness | TIME | Action and date | Owner |
|---|---|---|---|---|---|---|
| Commerce payment service | Premium collection | 5 | 4 | Invest | Becomes the single payment service, Q3 | Nitin |
| Second payment service | Premium collection | 2 | 3 | Eliminate | Migrate merchants onto Commerce service, retire by Q4 | Mohit |
| LedgerOne core | Policy admin, payments | 4 | 1 | Migrate | Strangle by capability over 6 quarters | Enterprise architect |
| Old partner portal | Partner onboarding | 1 | 1 | Eliminate | Switch off after partner API migration, Q3 | Gayatri |
| Internal HR tool | People | 2 | 4 | Tolerate | No investment; review yearly | Corporate IT |
| Legacy reporting jobs | Regulatory reporting | 2 | 2 | Eliminate | Replace with data platform reports, Q4 | Tanuja |
```

**What great candidates add:**
- Elimination is where the money is, but it's also the hardest: every retirement needs a **migration path**, a data plan and a named owner.
- Re-score **annually**; applications move between quadrants as the business changes.
- Include **SaaS** in the portfolio. Shadow IT is mostly SaaS bought on cards.

**Red flags:**
- Scoring technical fitness only and ignoring business value.
- A rationalisation plan with no retirement dates.
- Not involving business owners, so nobody agrees to switch anything off.

**Interviewer / CTO follow-up:** *Who has the authority to retire an application?*

**Answer:** The business owner of the capability, with the CTO's backing. EA recommends and coordinates; it doesn't own the switch. At NexaCorp, retirements were approved in the quarterly portfolio review chaired by Sushant, with Kamini present because retirements free budget.

**Interviewer / CTO follow-up:** *How do you stop the portfolio growing back?*

**Answer:** The paved road's catalogue entry is required for anything to get a production landing zone, procurement routes SaaS above a threshold through a light check against the capability map, and Principle P3 (reuse before build) is part of the forum triggers. Growth is fine; *duplicate* growth is what you stop.

---

### Q33. Explain the 7 Rs of modernisation. How do you choose between them?

**Short answer:** The 7 Rs are the options for each application in a migration or modernisation: **Retire**, **Retain**, **Rehost** (lift and shift), **Relocate** (move platform with no change, for example VMware to a cloud VMware service), **Repurchase** (replace with SaaS), **Replatform** (lift and reshape, such as moving to a managed database) and **Refactor or re-architect** (redesign for cloud-native). The list was popularised by AWS from Gartner's earlier "5 Rs"; Microsoft's Cloud Adoption Framework uses a similar set of strategies. Choose per application, driven by its TIME position and the business case.

**Full answer:**

| R | What it means | Effort | NexaCorp example |
|---|---|---|---|
| **Retire** | Switch it off | Low | Old partner portal |
| **Retain** | Leave it where it is, for now | None | Internal HR tool |
| **Rehost** | Move as-is to cloud VMs | Low | A batch server still on-premises |
| **Relocate** | Move the platform without changing the app | Low | Not used at NexaCorp |
| **Repurchase** | Replace with SaaS | Medium | Home-grown notification code to NotifyHub |
| **Replatform** | Small changes to use managed services | Medium | Self-hosted MySQL to Azure Database for MySQL, or to Azure SQL |
| **Refactor / re-architect** | Redesign, often into services | High | LedgerOne payments and policy capabilities |

```mermaid
flowchart TB
  Q0{"Still needed?"}
  Q1{"Is a SaaS product<br/>a good fit?"}
  Q2{"Does it differentiate<br/>or block change?"}
  Q3{"Can managed services<br/>remove pain cheaply?"}
  RET["Retire"]
  REP["Repurchase"]
  REF["Refactor or re-architect"]
  RPL["Replatform"]
  RH["Rehost or retain"]
  Q0 -->|"No"| RET
  Q0 -->|"Yes"| Q1
  Q1 -->|"Yes"| REP
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| REF
  Q2 -->|"No"| Q3
  Q3 -->|"Yes"| RPL
  Q3 -->|"No"| RH
```

The principle you'd state: **spend refactoring effort only where the business gains**. Refactoring the internal HR tool would be architecture vanity. Refactoring LedgerOne's payment capabilities unlocks the payments consolidation, the PCI scope reduction and the EU expansion. That's where the expensive R goes.

**What great candidates add:**
- Rehost is often a **stepping stone**, not a destination: move first to exit a data centre, then replatform.
- Each R has a different **cost profile over time**: rehost is cheap now and expensive later; refactor is the opposite.
- Tie the choice to the **landing zone**: rehosted workloads need the same guardrails as new ones.

**Red flags:**
- "We'll refactor everything into microservices."
- Lift and shift everything, then wonder why the bill went up.
- Choosing an R per technology ("all .NET apps get rehosted") rather than per business case.

**Interviewer / CTO follow-up:** *Kamini asks why the cloud bill went up after a lift-and-shift. What do you tell her?*

**Answer:** Rehosted VMs were sized for on-premises peak, run 24/7 and still need their old licences and patching, so you pay cloud prices for data-centre habits. The savings come from the next steps: right-sizing, autoscale, Hybrid Benefit, reservations and replatforming. Show her the plan and the date each step lands.

**Interviewer / CTO follow-up:** *How do you decide the order of modernisation?*

**Answer:** By value unlocked per unit of effort, adjusted for risk and dependencies. At NexaCorp the payment capability came first because it unblocked PCI scope reduction and the duplicate retirement, both of which Kamini and Jagdish cared about. Low-value, low-risk applications followed in a background "retire and replatform" stream.

---

### Q34. How would you run a strangler-style modernisation at enterprise scale?

**Short answer:** Replace the legacy system **capability by capability**, routing traffic for each capability to the new implementation while the old one keeps running, until the legacy can be switched off. At enterprise scale the hard parts aren't the routing; they're **sequencing by business value, data migration and synchronisation, funding the long middle, and keeping the old system from growing**. Measure progress by traffic and capabilities moved, not by code written.

**Full answer:**

LedgerOne is NexaCorp's old core: policy administration, premium collection, ledger, part of claims payouts. A rewrite was proposed twice and abandoned twice. The strangler plan you'd present:

```mermaid
gantt
  title LedgerOne strangler waves, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Foundations
  Facade and routing in front of LedgerOne :f1, 2027-01-04, 60d
  Change data capture to the new platform :f2, 2027-01-18, 75d
  section Wave 1 · Payments
  Premium collection on new service :w1, after f1, 120d
  Retire second payment service :w1b, after w1, 45d
  section Wave 2 · Policy
  Renewals and changes :w2, after w1, 150d
  section Wave 3 · Ledger
  Ledger and reporting :w3, after w2, 180d
  section Decommission
  LedgerOne read-only, then off :d1, after w3, 90d
```

Mermaid Gantt charts need calendar dates, so treat the axis as placeholders: in the plan itself, the waves run from quarter 1 to quarter 7 of the programme.

How it runs at enterprise scale:

| Concern | What you'd do |
|---|---|
| **Sequencing** | Order capabilities by value and coupling: payments first (highest value, clearest seam), ledger last (most coupled) |
| **Routing** | A facade (API Management or a gateway) routes each capability to old or new; switch by capability and by customer segment |
| **Data** | One system of record per entity at any time; change data capture to keep the other side in sync during transition; reconciliation reports |
| **Freezing legacy** | A rule: no new features in LedgerOne. Changes go to the new side or wait |
| **Funding** | Funded as a multi-year capability programme, reported quarterly against capabilities moved and cost retired |
| **People** | The LedgerOne experts are on the programme, not left behind maintaining it |

> 🔗 **Deep dive:** The pattern mechanics are covered in [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig), with the combination of strangler, ACL and branch by abstraction in [Design Patterns · Ch 13 · Composition 2](#dp-selection-matrix/h-composition-2-strangler-fig-anti-corruption-layer-branch-by-abstraction). For routing and data sync during the transition, see [Design Patterns · Interview, senior · Q29](#dp-interview-senior/h-q29-in-a-strangler-migration-how-do-you-route-traffic-and-keep-data-in-sync-between-legacy-and-new), and for the service-level walkthrough, [Services · Ch 2 · Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).

**What great candidates add:**
- The **"long middle"** is where strangler programmes die: two systems, double run cost, and executives asking why it isn't finished. Plan for it, fund it and show progress every quarter.
- Use an **anti-corruption layer** so the new services don't inherit LedgerOne's data model.
- **Decommissioning is a deliverable.** If the old system never switches off, you've added a system, not replaced one.

**Red flags:**
- "We'll rewrite LedgerOne in 18 months."
- Strangling by technical layer (move the database first) instead of by capability.
- No rule against new features in the legacy system.

**Interviewer / CTO follow-up:** *Halfway through, run costs are higher than before. Kamini wants to stop. What do you say?*

**Answer:** That was forecast; show her the forecast line from the business case. Then show what's already been retired, the cost curve when wave 3 completes, and what stopping now would cost: two systems indefinitely. Offer a decision point: if wave 2 isn't delivered by the agreed quarter, the board can stop. Executives accept a dip they were told about; they don't accept surprises.

**Interviewer / CTO follow-up:** *How do you stop the new platform becoming the next LedgerOne?*

**Answer:** Fitness functions that enforce module boundaries, ownership by capability, ADRs for cross-cutting decisions and a portfolio review that scores the new system like any other. Legacy isn't about age; it's about losing the ability to change safely.

---

### Q35. How do you build a technology roadmap people actually believe?

**Short answer:** Make it **outcome-based**, not a list of projects. Use a **now / next / later** format with confidence decreasing to the right, tie every item to a capability and a business outcome, show what you're stopping, and review it on a fixed cadence. Belief comes from delivering the "now" column on time, not from detail in the "later" column.

**Full answer:**

NexaCorp had a roadmap in month 4. Nobody believed it: it was a 30-line Gantt chart of projects with exact dates two years out, and half the first quarter had already slipped. Here's the replacement:

```markdown
## NexaCorp technology roadmap · reviewed quarterly

| | Now (this quarter, committed) | Next (next 1–2 quarters, planned) | Later (6–18 months, intent) |
|---|---|---|---|
| **Outcome: faster, cheaper payments** | Single payment service live for new SMEs | Merchants migrated; second service retired | Real-time payouts for claims |
| **Outcome: cloud cost under control** | Tagging at 90%; unit costs reported monthly | Savings plan on stable baseline; log tiering | Cost per transaction down 25% (illustrative target) |
| **Outcome: smaller attack surface** | Public storage blocked by policy | Databases consolidated and engines cut from 8 to 3 | Front-end frameworks from 5 to 2 |
| **Outcome: EU growth ready** | EU landing zone designed | EU data residency for payments | Second EU region |
| **Stopping** | New features in LedgerOne | Self-hosted databases | Vue and jQuery-era apps |
```

```mermaid
timeline
  title NexaCorp roadmap as outcomes
  Now : Single payment service for new SMEs : Tagging at 90 percent : Public storage blocked
  Next : Second payment service retired : Database estate from 30 to 8 : EU data residency for payments
  Later : Real-time claim payouts : Two front-end frameworks : Second EU region
```

What makes people believe it:

1. **Outcomes, not outputs.** Each row is something Anirudh or Kamini cares about.
2. **Honest confidence.** "Now" is committed; "Later" is intent and will change.
3. **A "stopping" row.** Roadmaps that only add things aren't credible.
4. **A cadence.** Reviewed in quarterly planning with Sushant, Gayatri and Nitin; changes are explained, not hidden.
5. **Linked to capability investment.** Every row maps to a heatmap hotspot (Tier 1, Q9).

**What great candidates add:**
- Different audiences, different views: a one-page outcome view for the board, a capability view for VPs, detailed plans inside teams.
- Align the technology roadmap to the **product roadmap**, or they'll compete for the same teams. Gayatri should co-own the "Next" column.
- See [Chapter 5](#ea-tech-strategy) and [Chapter 9](#ea-exec-communication) for presenting it.

**Red flags:**
- Exact dates 18 months out.
- A roadmap of technologies ("adopt Kubernetes") rather than outcomes.
- No link to funding or teams.

**Interviewer / CTO follow-up:** *Gayatri says the roadmap takes teams away from features. How do you resolve it?*

**Answer:** Make capacity explicit. Agree a split in quarterly planning, for example 70% product, 20% platform and modernisation, 10% debt, and show what each modernisation item unblocks for product: the single payment service lets Gayatri launch merchant features in one place instead of two. If she still disagrees, Sushant arbitrates with both cases on one page.

**Interviewer / CTO follow-up:** *The "Now" column slipped. What do you do?*

**Answer:** Say so early, in the next review, with the reason and the new date. Move the item rather than quietly shrinking it. Then check whether "Now" was overcommitted; if it slips two quarters running, commit less.

---

## Governance, risk and compliance

### Q36. What is an Azure landing zone, and how does Azure Policy fit into enterprise governance?

**Short answer:** A **landing zone** is a pre-configured, governed Azure environment that workloads "land" in: subscriptions organised under a **management group hierarchy**, with identity, networking, security, logging and policy already in place. The Cloud Adoption Framework's conceptual architecture separates **platform** landing zones (identity, management, connectivity) from **application** landing zones. **Azure Policy**, assigned at management group level, is how guardrails are applied to every subscription underneath automatically.

**Full answer:**

NexaCorp grew up with a handful of shared subscriptions, one of which held both production payments and a data science sandbox. The landing-zone design you'd agree with Ankita:

```mermaid
flowchart TB
  ROOT["Tenant root group"]
  NX["NexaCorp<br/>intermediate root"]
  PLAT["Platform"]
  ID["Identity"]
  MGMT["Management<br/>Azure Monitor, Log Analytics"]
  CONN["Connectivity<br/>hub networking"]
  LZ["Landing zones"]
  CORP["Corp<br/>internal apps"]
  ONL["Online<br/>internet-facing apps"]
  PCI["PCI<br/>cardholder data environment"]
  SBX["Sandbox"]
  DEC["Decommissioned"]
  ROOT --> NX
  NX --> PLAT
  NX --> LZ
  NX --> SBX
  NX --> DEC
  PLAT --> ID
  PLAT --> MGMT
  PLAT --> CONN
  LZ --> CORP
  LZ --> ONL
  LZ --> PCI
```

Policies are assigned where they apply, and inherited below:

| Scope | Example policies (as initiatives) | Effect |
|---|---|---|
| NexaCorp root | Allowed regions (UK and chosen EU regions); required tags; diagnostic settings to central Log Analytics | deny, modify, deployIfNotExists |
| Landing zones | No public network access on storage and databases; managed identity required where supported; Defender for Cloud plans on | deny, deployIfNotExists |
| PCI | Stricter network rules; approved VM images only; encryption with customer-managed keys where required | deny, audit |
| Sandbox | Budget caps; no peering to production; resources auto-expire | deny, audit |

Policy effects include **audit**, **deny**, **modify**, **deployIfNotExists** and **append**, among others. Group related policies into **initiatives** (policy sets), map them to a standard where Microsoft provides one (Defender for Cloud's regulatory compliance dashboard shows progress against such standards), and use **exemptions** with expiry dates for justified exceptions. Accelerators in Bicep and Terraform, and Azure Verified Modules, can deploy the reference design; their names and packaging change, so check the current CAF docs.

> 🔗 **Deep dive:** Subscription-per-team governance without slowing teams down is in [Services · Interview, principal · Q54](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down), and AI-specific policy ideas are in [Agentic SDLC · Ch 9 · Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas).

**What great candidates add:**
- A dedicated **PCI management group** makes the cardholder data environment's boundary visible and auditable, which directly reduces audit effort (Q38).
- Subscriptions are a **unit of ownership and cost**, so one subscription per product team per environment makes allocation (Q21) easy.
- Landing zones are a **product** of the platform team, versioned and improved, not a one-off project.

**Red flags:**
- One giant subscription for everything.
- Assigning policies subscription by subscription by hand.
- Turning on hundreds of deny policies on day 1.

**Interviewer / CTO follow-up:** *How do you migrate existing workloads into the new landing zones?*

**Answer:** Run the new policies in **audit** mode against existing subscriptions first to see the gap. Move workloads in waves, starting with new and low-risk ones, then production payments into the PCI group with Jagdish's team involved. Some resources can move between subscriptions; others need redeploying, which is easier if they're already defined as code. Check current docs for move support per resource type.

**Interviewer / CTO follow-up:** *Who owns policy definitions: platform, security or EA?*

**Answer:** Jointly, with clear roles: EA and the CISO decide **what** the rule is (as principles and standards), the platform team owns **how** it's implemented and rolled out (policy as code in a repo, reviewed via pull requests), and Defender for Cloud and Policy compliance reports show **whether** it's working. One repo, one pipeline.

---

### Q37. How do you manage technical debt across an enterprise? Explain the debt quadrant and a debt register.

**Short answer:** Martin Fowler's **technical debt quadrant** classifies debt as **reckless or prudent** and **deliberate or inadvertent**. It helps you talk about *how* debt arose, without blame. At enterprise level you manage debt with a **debt register**: each significant item has a capability, owner, "interest" (its ongoing cost or risk), a fix estimate and a decision. Fund it with an explicit capacity share, prioritised by interest, not by how ugly the code is.

**Full answer:**

```mermaid
quadrantChart
  title NexaCorp debt items on the technical debt quadrant
  x-axis Inadvertent --> Deliberate
  y-axis Reckless --> Prudent
  quadrant-1 Prudent and deliberate
  quadrant-2 Prudent and inadvertent
  quadrant-3 Reckless and inadvertent
  quadrant-4 Reckless and deliberate
  Second payment service: [0.3, 0.25]
  Shared payments database: [0.75, 0.2]
  Quote API without caching: [0.25, 0.4]
  LedgerOne batch coupling: [0.2, 0.7]
  Single region ledger: [0.8, 0.85]
  Manual PCI evidence: [0.7, 0.35]
```

In plain words:

- **Prudent and deliberate**: "We'll ship single-region now and revisit for EU." Recorded in ADR-014, with a trigger. Healthy debt.
- **Prudent and inadvertent**: "Now we understand the domain, we'd have split LedgerOne differently." Normal learning.
- **Reckless and deliberate**: "No time to do it properly" with no plan to repay, like services sharing the payments database to hit a launch date.
- **Reckless and inadvertent**: the team didn't know better, like the second payment service built without checking the catalogue.

The register you'd introduce, filled in:

```markdown
## NexaCorp technical debt register (top items)

| ID | Item | Capability | Quadrant | Interest (ongoing cost or risk) | Fix estimate | Decision | Owner | Review |
|---|---|---|---|---|---|---|---|---|
| TD-01 | Two payment services | Premium collection | Reckless, inadvertent | Double PCI scope, double on-call, ~£20K a month run (illustrative) | 2 quarters | Fix: consolidation wave 1 | Nitin | Monthly |
| TD-02 | Services share the payments database | Payments | Reckless, deliberate | Every schema change needs 4 teams; 2 incidents last quarter | 1 quarter | Fix with consolidation | Payments lead | Monthly |
| TD-03 | Manual PCI evidence collection | Risk and compliance | Reckless, deliberate | ~6 engineer-weeks per audit | 6 weeks | Fix: policy and Defender for Cloud evidence | Jagdish's team | Quarterly |
| TD-04 | Single-region ledger | Payments | Prudent, deliberate | Low today; blocks EU active-active | 2–3 quarters | Accept until EU trigger (ADR-014) | Enterprise architect | Quarterly |
| TD-05 | Quote API without caching | Quote and buy | Reckless, inadvertent | Major driver of cost per quote | 2 weeks | Fix now | Pricing team | Done |
```

> 🔗 **Deep dive:** A service-level tech debt and modernisation strategy is in [Services · Interview, principal · Q43](#services-interview-principal/h-q43-what-s-your-strategy-for-tech-debt-and-a-modernisation-roadmap). The governance side is in [Chapter 7](#ea-governance).

**What great candidates add:**
- Talk about **interest**, not principal. Executives fund debt that costs money, slows delivery or creates risk every month.
- Keep **two levels**: team-level debt stays in team backlogs; only cross-team or high-interest items go in the enterprise register.
- An explicit **capacity share** (for example 10–20% of each team's time) plus dedicated funding for big items like TD-01.

**Red flags:**
- "Tech debt" used as a synonym for "code I don't like".
- A register with 400 items and no decisions.
- Asking for a "tech debt sprint" with no measured outcome.

**Interviewer / CTO follow-up:** *How do you get Kamini to fund debt repayment?*

**Answer:** Translate interest into her language: run cost (£ a month), delivery delay (weeks of lead time on a revenue feature) and risk (audit findings, incident likelihood). TD-01 and TD-03 together are a clear business case: lower run cost, a cheaper audit and a smaller PCI scope. Don't mention cyclomatic complexity. See [Chapter 9](#ea-exec-communication).

**Interviewer / CTO follow-up:** *Is all reckless debt bad?*

**Answer:** It's always worth learning from, but not always worth repaying. If the system will be retired in two quarters, living with the debt may be cheapest. The register's "Accept" decision exists for that, with a review date.

---

### Q38. What does an enterprise architect need to know about GDPR, SOC 2 and PCI DSS scope?

**Short answer:** Enough to design so compliance is **built in and cheap to prove**. **GDPR** (and UK GDPR) governs personal data: lawful basis, minimisation, data subject rights, security, breach notification and international transfers. **SOC 2** is an attestation report against the AICPA Trust Services Criteria; Type II covers how controls operated over a period. **PCI DSS** (currently v4.0.1, with the future-dated requirements effective from 31 March 2025) applies to the **cardholder data environment** and everything connected to it; the architect's biggest lever is **reducing scope**.

**Full answer:**

In month 6 NexaCorp had its first SOC 2 audit and a PCI scope surprise: because both payment services and several shared components touched card data, about a third of the estate was in scope. Here's what each regime means for architecture:

| Regime | What it is | Architecture implications at NexaCorp |
|---|---|---|
| **GDPR / UK GDPR** | Law on processing personal data in the EU and UK | Data inventory and classification; minimisation; retention rules; ability to find and delete a person's data; DPIAs for high-risk processing; breach detection to support the 72-hour notification to the supervisory authority; care with transfers outside the UK and EU |
| **SOC 2** | Independent attestation of controls against Trust Services Criteria (security, plus optionally availability, processing integrity, confidentiality, privacy) | Controls must be designed **and evidenced**: access reviews, change management, logging, incident response. Automate evidence where you can |
| **PCI DSS v4.0.1** | Card industry standard for anyone storing, processing or transmitting card data | Minimise the cardholder data environment; segment it; tokenise; avoid storing card data at all where possible |

The PCI scope reduction you'd design:

```mermaid
flowchart TB
  subgraph before["Before · wide scope"]
    B1["Web app collects card numbers"]
    B2["Two payment services"]
    B3["Shared database and logs"]
    B4["Several services that call them"]
  end
  subgraph after["After · narrow scope"]
    A1["Provider-hosted card fields<br/>card data never touches NexaCorp"]
    A2["One payment service<br/>holds tokens only"]
    A3["PCI management group<br/>segmented network"]
  end
  before --> after
```

Using a payment provider's hosted fields or redirect, NexaCorp's systems handle **tokens** rather than card numbers, which can dramatically shrink the assessment scope. The exact self-assessment questionnaire or assessment type depends on the integration and your acquirer, so confirm with a qualified assessor.

> 🔗 **Deep dive:** Data residency choices that support GDPR transfer rules are covered in [System Design · Ch 11 · Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty), and deleting personal data from an event log in [Messaging · Ch 5 · GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world).

**What great candidates add:**
- **Compliance by design**: if the paved road and landing zones carry the controls, evidence becomes a report, not a project.
- Map controls once and reuse: many SOC 2, ISO/IEC 27001:2022 and PCI controls overlap.
- The architect isn't the lawyer. Know enough to ask the right question and involve Jagdish, the DPO and legal early.

**Red flags:**
- "We're compliant because we're on Azure." The shared responsibility model says otherwise.
- Storing card numbers "just in case".
- Treating SOC 2 as a certification you "pass" once.

**Interviewer / CTO follow-up:** *A team wants to log full request bodies for debugging in the payments service. What do you say?*

**Answer:** No for anything that might contain card data or unnecessary personal data. Logs are often the forgotten part of PCI and GDPR scope. Offer structured logs with masked fields, correlation IDs and short-retention debug logging behind a flag, with Jagdish's agreement.

**Interviewer / CTO follow-up:** *How do you make the next SOC 2 audit cheaper?*

**Answer:** Turn manual evidence into automated evidence: Azure Policy compliance reports, Defender for Cloud's regulatory compliance dashboard, access reviews in Microsoft Entra, change history from pull requests and pipelines. NexaCorp's goal was to cut audit preparation from six engineer-weeks to under one (illustrative). See [Chapter 7](#ea-governance).

**Interviewer / CTO follow-up:** *Does the EU AI Act affect NexaCorp?*

**Answer:** Possibly, depending on the use. The Act's high-risk list includes risk assessment and pricing for natural persons in life and health insurance, and creditworthiness assessment. NexaCorp's small-business cover may fall outside those, but that needs legal analysis, and transparency and general-purpose AI obligations can still apply. The Act entered into force on 1 August 2024 with phased obligations, and 2026 proposals would move some high-risk deadlines, so check the current legal status. That's the bridge into Q39.

---

### Q39. What are the basics of data and AI governance an enterprise architect should put in place?

**Short answer:** Start with **ownership and classification**: every important data set has a named owner, a classification and a home in a catalogue. Add **policies** that follow the classification (access, retention, residency, DLP), a **register of AI use cases** with risk tiers, and **guardrails** on how AI systems use data and models. Use frameworks like ISO/IEC 42001 and the NIST AI RMF for structure, and tools like Microsoft Purview to make it real.

**Full answer:**

In month 7, teams at NexaCorp were spinning up AI pilots with customer data. Nobody owned the data, and the EU AI Act was on the horizon. The minimum governance you'd put in place:

| Layer | What it means | NexaCorp implementation |
|---|---|---|
| **Ownership** | Every data domain has a business owner and a technical steward | Data owners per L1 capability (payments data: Nitin's area; claims data: claims lead) |
| **Inventory and catalogue** | Know what data exists and where | Microsoft Purview data map scanning Azure SQL, storage and the data platform |
| **Classification** | Public, internal, confidential, restricted; personal and special-category flags | Purview sensitivity labels and classifications |
| **Policy** | Access, retention, residency, DLP per class | Entra groups for access, retention rules, Purview DLP, Azure Policy for region |
| **AI use case register** | Every AI use case recorded with purpose, data, model, risk tier and owner | A simple register reviewed by Tanuja, Jagdish and you |
| **AI guardrails** | Approved models and endpoints, a gateway, logging, evaluation, human oversight where needed | Approved model catalogue; an AI gateway; evaluation before go-live |

```mermaid
flowchart TB
  UC["Team proposes an AI use case"]
  REG["Register it<br/>purpose, data, model, owner"]
  TIER{"Risk tier?"}
  LOW["Low<br/>paved-road AI pattern"]
  MED["Medium<br/>data owner sign-off, evaluation"]
  HIGH["High<br/>DPIA, legal review, human oversight"]
  LIVE["Go live with monitoring<br/>and periodic review"]
  UC --> REG --> TIER
  TIER -->|"internal data, no decisions about people"| LOW
  TIER -->|"customer data, assistive"| MED
  TIER -->|"decisions about people"| HIGH
  LOW --> LIVE
  MED --> LIVE
  HIGH --> LIVE
```

Useful structures to name: **ISO/IEC 42001** (an AI management system standard), the **NIST AI RMF** (its core functions are Govern, Map, Measure and Manage), and the **EU AI Act** risk categories. Purview's product naming has been changing (data map, unified catalog, information protection, DLP), so hedge exact names in an interview.

> 🔗 **Deep dive:** Responsible AI controls inside an AI application are in [Azure AI · Production-ready · Responsible AI: build it in, don't bolt it on](#azure-production/h-5-responsible-ai-build-it-in-don-t-bolt-it-on), and an enterprise AI gateway in [Agentic SDLC · Ch 9 · APIM as the AI gateway](#agentic-enterprise/h-apim-as-the-ai-gateway). Data platform ownership models, including data mesh, are discussed in [Services · Interview, principal · Q46](#services-interview-principal/h-q46-how-do-you-separate-analytics-from-operational-data-would-you-use-a-data-mesh). The full chapter is [Chapter 8](#ea-data-ai).

**What great candidates add:**
- Governance must make the **safe path the easy path**: a paved-road AI pattern with approved models, logging and evaluation gets teams building in days.
- **Data ownership is a business role**, not an IT role. Owners decide access; IT implements it.
- Proportionality: a low-risk internal summariser shouldn't go through the same process as a pricing model.

**Red flags:**
- Banning AI outright, which pushes it into shadow IT.
- Data governance as a catalogue project with no owners.
- Claiming definite EU AI Act deadlines without checking current status.

**Interviewer / CTO follow-up:** *A team already has a pilot using real customer data in an unapproved tool. What do you do this week?*

**Answer:** Contain without punishing. Stop new data going in, work with Jagdish to assess what was shared and whether any notification duty applies, then move the use case onto the approved pattern quickly so the team doesn't lose momentum. Then ask why they went around the process; usually it's because the approved path didn't exist yet.

**Interviewer / CTO follow-up:** *Who owns the AI use case register?*

**Answer:** Tanuja as Head of Data runs it, Jagdish co-owns the risk tiering, and you make sure it links to the capability map and the architecture forum. Each use case has a business owner accountable for its outcomes.

---

## Proving progress

### Q40. How do you measure modernisation progress, and report it to executives?

**Short answer:** Measure **outcomes and movement**, not activity. Track capabilities and traffic moved to the target state, legacy retired (applications, databases, cost), delivery speed (DORA metrics) on modernised areas, unit cost, and risk closed. Report a one-page scorecard quarterly with trends, and always tie progress back to the business case that funded it.

**Full answer:**

The NexaCorp modernisation scorecard, as Sushant and Kamini would see it in quarter 4:

| Measure | Baseline (month 4) | Quarter 4 (illustrative) | Target (year 2) | Why it matters |
|---|---|---|---|---|
| Payment traffic on the single payment service | 55% | 92% | 100% | The consolidation is real |
| Payment services in production | 14 | 6 | 4 | Fewer moving parts, smaller PCI scope |
| LedgerOne capabilities strangled | 0 of 6 | 2 of 6 | 6 of 6 | Progress on the long middle |
| Database engines | 8 | 5 | 3 | Security and hiring |
| Front-end frameworks | 5 | 3 | 2 | Hiring and design consistency |
| Change lead time, payments | 3 weeks | 4 days | Under 2 days | Speed for Gayatri |
| Cost per payment transaction | 100 (index) | 74 | 60 | Kamini's number |
| Legacy run cost retired | £0 | £35K a month | £90K a month | Funds the programme |
| PCI in-scope subscriptions | 11 | 4 | 2 | Audit cost and risk |

```mermaid
journey
  title Payments team experience through modernisation
  section Month 4
    Change touches two services: 1: Payments team
    Wait on LedgerOne batch window: 1: Payments team
  section Quarter 3
    Single payment service for new SMEs: 3: Payments team
    Paved-road pipeline and policies: 4: Payments team
  section Quarter 4
    Deploy daily with fitness functions: 5: Payments team
    Audit evidence from dashboards: 4: Payments team
```

How you'd report it:

1. **One page, three sentences on top.** "Payments consolidation is 92% done and on track. Cost per transaction is down 26%. LedgerOne is a third strangled, one quarter behind plan because of data migration, with a recovery plan."
2. **Trends, not snapshots.** Each measure has a sparkline or arrow.
3. **Leading and lagging.** Traffic moved and fitness functions are leading; cost retired and audit cost are lagging. Show both, or executives lose patience during the long middle.
4. **Honest red.** Anything behind plan is shown with a cause and a decision needed.

**What great candidates add:**
- Agree the measures **when the programme is funded**, so success isn't redefined later.
- Watch for **vanity metrics**: "services migrated" can rise while nothing is decommissioned.
- **Decommissioning** is the most trusted signal: a system switched off, its cost gone from the bill.

**Red flags:**
- Reporting story points, lines of code or "% complete" estimates.
- A 20-measure dashboard for the board.
- No link between the scorecard and the original business case.

**Interviewer / CTO follow-up:** *Traffic moved is high, but cost hasn't dropped. Why, and what do you do?*

**Answer:** Classic long-middle effect: the old systems are still running. Check whether the legacy has actually been decommissioned or just drained, whether its reservations and licences are still being paid, and whether the new platform is right-sized. Make decommissioning dates first-class milestones and report "cost retired" separately from "traffic moved".

**Interviewer / CTO follow-up:** *Anirudh asks: "Are we done yet?" What's your answer?*

**Answer:** "For payments, nearly: one service, smaller PCI scope, faster changes, and the cost is coming out of the bill. For LedgerOne, a third of the way, finishing in year 2. Modernisation never fully ends, but this programme does, and here's the date we switch LedgerOne off."

**Interviewer / CTO follow-up:** *What's the single measure you'd keep if you could only keep one?*

**Answer:** Cost per payment transaction, alongside a guard on change lead time. It moves only if the architecture got simpler and more efficient, and it's the number the CFO and the board already understand. But never report it alone: a falling unit cost with rising lead time means you've traded speed for savings.

---

## Where to go next

| If you want to… | Go to |
|---|---|
| Revisit foundations: TOGAF, capability maps, ADRs and governance | [Tier 1](#ea-interview-tier1) |
| Practise executive scenarios and CTO-level cases | [Tier 3](#ea-interview-tier3) |
| Revise every framework on one page | [The cheat sheet](#ea-cheatsheet) |
| Copy the TCO, scorecard, exit plan, roadmap and debt register templates | [The template library](#ea-templates) |
| Read the full chapters behind these answers | [Chapter 4](#ea-build-buy), [Chapter 5](#ea-tech-strategy), [Chapter 6](#ea-finops), [Chapter 7](#ea-governance), [Chapter 8](#ea-data-ai) |

> **Mini-challenge:** Kamini gives you two minutes. Using only measures from this page, explain why consolidating the payment services is worth funding.

<details><summary>Answer</summary>

"Today one capability, Premium collection, is served by two services. That doubles our PCI scope, our on-call and part of our Azure bill, and 18% of new customers drop out at the payment step. Consolidating takes two quarters. It cuts cost per payment transaction by about a quarter (illustrative), shrinks PCI in-scope subscriptions from 11 to 4, and lets product ship payment changes in days instead of weeks. We'll report traffic moved and cost retired every month, and the second service is switched off in quarter 4."

</details>

## Sources

- FinOps Foundation, the FinOps Framework (finops.org), including the 2025 framework update with Scopes, and the FOCUS specification (focus.finops.org).
- Microsoft Learn: Cost Management (exports, cost allocation, tag inheritance), Azure Reservations, Azure savings plans for compute, Azure Hybrid Benefit, Azure Advisor, the FinOps toolkit and FinOps hubs.
- Microsoft Learn: Cloud Adoption Framework (landing zones, migration strategies, governance), Azure Landing Zones, Azure Policy, Microsoft Defender for Cloud, Microsoft Purview, Well-Architected Framework (cost optimisation pillar).
- Simon Wardley, *Wardley Maps* (published openly online).
- Thoughtworks Technology Radar, and Zalando's open-source tech radar tooling.
- Gartner's TIME model for application portfolio management (described generally) and the "Rs" of migration as popularised by Gartner and AWS.
- Martin Fowler, "Technical Debt Quadrant" (martinfowler.com, 2009).
- PCI Security Standards Council, PCI DSS v4.0.1; AICPA Trust Services Criteria (SOC 2); EU GDPR and UK GDPR; ISO/IEC 27001:2022; ISO/IEC 42001:2023; NIST AI Risk Management Framework; the EU AI Act (Regulation (EU) 2024/1689), checking current legal status for timelines.
- DORA research (dora.dev) and Forsgren, Humble and Kim, *Accelerate*.
