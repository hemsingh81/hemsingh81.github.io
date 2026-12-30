---
title: Interview bank · Tier 2, FinOps, build vs buy, strategy and modernisation
track: Enterprise Architecture
date: 2026-12-02
summary: Twenty-two questions on cloud costs, build or buy, technology strategy, modernisation and compliance, from unit economics and savings plans to Wardley maps, the 7 Rs, landing zones and the tech debt register. Each has a NexaCorp answer, red flags and follow-up questions like a CTO would ask.
---

"We really should save money in the cloud," says the candidate. Seema nods and waits. Nothing more comes. "How much?" she asks. "And who does it?"

Twenty-two questions follow, on cloud cost, buying choices, strategy and change. Practise them, and you can answer in a way that a CFO can write down.

## Learning objectives

After reading this page, you'll be able to:

- Explain how to start a FinOps practice and share out costs.
- Decide between building, buying and using open source.
- Describe a tech radar, a paved road and a believable roadmap.
- Plan how to modernise many applications.
- Cover compliance, debt and data rules at a company level.

## In short

This is part 2 of the Enterprise Architecture interview bank: **Q19–Q40**. Tier 1 asked: "do you understand what EA is for?" It also asked how to govern without living in an ivory tower (far from real work).

Tier 2 asks a harder question: **can you connect architecture to money, buying decisions and risk?** Principal and enterprise architect interviews are usually won or lost here.

This is where engineers can no longer answer, and senior leaders start to listen.

The questions cover:

- FinOps (managing cloud money) and cloud costs on Azure;
- build or buy or open source, TCO (total cost over years), Wardley maps and leaving a supplier;
- tech radars, paved roads and roadmaps;
- cleaning up the application list and modernising a whole company;
- landing zones, technical debt, compliance, and data and AI governance;
- how you prove that modernisation really works.

> **Aha!** In Tier 2, every good answer has a **number** and a **name**. The number is a cost per unit, a percentage or a date. The name is the person who owns the decision. "We should optimise cloud costs" scores nothing. "Cost per payment transaction, owned by Sandeep, reviewed every month with Anita" scores well.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Economic framing** | You talk about costs per unit, ranges and payback (time to earn the money back), and you say they are estimates. |
| **Sourcing judgement** | You can say when to build, buy or use open source, and what you would regret. |
| **Sequencing** | You know what to do first, what to leave for later and what to stop. |
| **Risk awareness** | You name the compliance, lock-in (hard to leave a supplier) or delivery risk before anyone asks. |
| **Tooling** | You link the idea to real Azure and Microsoft tools, and you warn about things that change often. |

### The answer framework

It has the same five steps as [Tier 1](#ea-interview-tier1). At every step, you also think about money and risk:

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
| [Tier 1](#ea-interview-tier1) | Q1–Q18 | Basics: the purpose of EA, TOGAF, capabilities, ADRs, governance |
| **Tier 2 (this page)** | Q19–Q40 | FinOps, build or buy, strategy, modernisation and compliance |
| [Tier 3](#ea-interview-tier3) | Q41 onwards | Cases with senior leaders, at CTO level |

Keep [the cheat sheet](#ea-cheatsheet) and [the template library](#ea-templates) open. The full versions of these documents quoted below are there: the unit economics sheet, the build or buy scorecard, the exit plan, the roadmap and the debt register.

> **Watch out!** All money in this bank is **illustrative** (an example only). In an interview, never quote real supplier prices unless you are sure they are current. Say "illustrative" or "order of magnitude" (a rough size), and talk about the method.

---

## FinOps and cloud economics

### Q19. Explain the FinOps lifecycle. How would you start a FinOps practice?

> **The idea:** You can't improve a cost that nobody owns. So start by making spend visible.

**Short answer:** The FinOps Framework (from the FinOps Foundation) has three phases that repeat:

- **Inform:** make costs visible and give each cost an owner.
- **Optimize:** cut waste and get better prices.
- **Operate:** make cost part of daily decisions and governance.

You start with Inform, because you cannot improve what nobody owns. You build a shared practice of engineering, finance and product people, not a cost-cutting team.

**Full answer:**

In month 5, NexaCorp's Azure bill reached about **£400K a month**. It was growing three times faster than revenue. Seema asked which feature was burning money, and nobody could tell her. This is a clear failure of the Inform phase.

```mermaid
flowchart TB
  I["Inform<br/>Visibility, allocation, unit costs"]
  O["Optimize<br/>Rates and usage"]
  P["Operate<br/>Ownership, budgets, policy"]
  I --> O --> P --> I
```

What each phase meant at NexaCorp, in the order you would do it:

| Phase | First 90 days at NexaCorp | Owner |
|---|---|---|
| **Inform** | Tag (label) policy, costs divided by capability and team, first unit measure (cost per payment transaction), weekly cost report for each team | Anita with Ritu's platform team |
| **Optimize** | Right-size (match the size to the need) the top 20 resources. Turn off non-production at night. Check how much log data is stored. Then commit to reservations or savings plans for the steady base load | Teams, coached by Anita |
| **Operate** | Budgets and alerts for each team, cost as one of the triggers for architecture review, a monthly FinOps review with Seema and Vikram | Anita, Seema, Vikram |

The 2025 version of the Framework added **Scopes** as a core part. So a practice can use FinOps for more than public cloud (rented software, licences, data centres, AI spend). It describes **Domains** as the business results of the practice, each made of capabilities.

In an interview, name them in general terms. Check the current framework pages before you quote exact names.

**What great candidates add:**
- The phases are a **loop**. Different parts of the systems can be in different phases at the same time.
- FinOps is about **value**, not only cutting. Spending more on a capability that grows revenue is a good FinOps result.
- The first hire is a FinOps lead who understands both finance and engineering, like Anita. It is not a tool.

**Red flags:**
- Treating FinOps as "the cost-cutting project".
- Buying reservations before anyone knows what is running.
- Putting FinOps only in finance, with no ownership in engineering.

**Interviewer / CTO follow-up:** *Seema wants 20% off the bill in a quarter. Is that realistic?*

**Answer:** Perhaps, but say how. In a system that grew fast, quick wins often find real savings. Look at unused resources, oversized non-production and disks not attached to anything. Also look at log storage and commitments for the steady base load.

But promise a **range** only after two weeks of looking, not before. And link the saving to the growth story: "cost per transaction down", not only "bill down", because the bill should rise if the business grows.

**Interviewer / CTO follow-up:** *Where does FinOps report: CFO or CTO?*

**Answer:** Either can work if both support it. At NexaCorp, Anita reports into engineering (Vikram) with a "dotted line" (a second, weaker link) to Seema, because engineering controls the things that change cost. Both attend the monthly review. If FinOps belongs only to the CFO, engineers see it as policing.

> 🔗 **Deep dive:** to see how FinOps works day to day at the level of one service, read [Services · Interview, principal · Q56 · cost per order and the FinOps operating model](#services-interview-principal/h-q56-what-s-swiftbite-s-cost-per-order-and-how-would-you-set-up-a-finops-operating-model).

---

### Q20. What are unit economics in cloud cost, and which unit would you choose for NexaCorp?

> **The idea:** A total bill doesn't say if you are doing well. Cost per piece of business does.

**Short answer:** Unit economics divides cloud cost by a **business unit of value** (cost per transaction, per customer, per policy). Then you can judge cost against growth. A bill that rises while the unit cost falls is healthy. For example, 100 pounds for 1,000 payments is 10 pence each. 150 pounds for 2,000 payments is a bigger bill, but only 7.5 pence each.

A rising unit cost is a warning. Choose units that senior leaders already follow, one for each main capability.

**Full answer:**

The total bill told Seema nothing useful. Unit costs did:

| Capability | Unit | Why this unit | Illustrative trend, months 1–5 |
|---|---|---|---|
| Premium collection | Cost per successful payment transaction | Matches how finance thinks about payment margin (profit on each payment) | Rising |
| Policy administration | Cost per active policy per month | Links to the main revenue unit | Flat |
| Quote and buy | Cost per quote | Shows the pricing computing and partner traffic | Rising fast |
| Whole platform | Cloud cost as a % of revenue | The number for the board | Up from 6% to 9% |

The formula is simple. The hard part is the **top number** (the cost). You need the cost assigned to the capability, with tags and rules for shared costs. You also need the unit count from the business (from the payments ledger or the data platform).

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

When you charted cost per quote, it explained much of the bill shock. A partner's system was calling the pricing API every time a user typed one letter, and each call ran a model. The fix was to debounce (wait until typing stops) and cache (save and reuse) quotes.

This cut cost per quote by more than half (illustrative), with no infrastructure change. No reservation would have found that.

> 🔗 **Deep dive:** for the same idea at service level, cost per order, see [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters). For the formula for cost per request in AI features, see [Azure AI · The universal cost formula](#azure-tokens-cost/h-part-4-the-universal-cost-formula).

**What great candidates add:**
- Choose units the business **already reports**, so you do not need to sell a new measure.
- Keep **shared platform cost** separate from capability cost. If not, the unit cost moves when platform spending changes.
- Unit costs let people discuss **architecture trade-offs**: "caching saves £0.002 per quote" (illustrative) is a business sentence.

**Red flags:**
- Reporting only the total bill.
- Inventing a unit that nobody in the business uses ("cost per container hour").
- Ignoring shared costs, so units look cheaper than they are.

**Interviewer / CTO follow-up:** *What if the business can't give you volumes per month?*

**Answer:** Use a proxy (a stand-in number) that I can measure myself, such as API calls to the "take payment" endpoint from Azure Monitor. Meanwhile I work with Nisha's data team to get the real volume from the ledger. Mark the proxy clearly. Replace it within a quarter.

**Interviewer / CTO follow-up:** *Cost per transaction went up 15% this month. What do you do?*

**Answer:** I break it into parts: did cost go up, did volume go down, or both? Then I check the causes (a new feature, a price change, a commitment that ended, a change in logging).

I talk to the owning team before I talk to Seema. Then I come back with the cause and the fix together.

---

### Q21. How would you approach tagging and cost allocation across 22 teams?

> **The idea:** Every cost needs an owner. Use a few required labels and let the platform enforce them.

**Short answer:**

- Set a **small required set of tags** (owner, capability, environment, cost centre).
- Enforce it with **Azure Policy** (copy tags from resource groups, block groups with no tags).
- Handle **shared costs** with written rules.
- Measure **allocation coverage** (the share of spend with a known owner) as a percentage.

Aim for 90% or more allocated within a quarter.

**Full answer:**

In month 5, NexaCorp could link only about 40% of spend to an owner. This is the tag standard you would publish:

```markdown
## NexaCorp tagging standard v1

| Tag | Required | Example | Enforced by |
|---|---|---|---|
| owner-team | Yes | payments | Policy: deny on resource groups without it |
| capability | Yes | premium-collection | Policy: allowed values from the capability map |
| environment | Yes | prod / nonprod / sandbox | Policy: allowed values |
| cost-centre | Yes | CC-4410 | Policy: inherit from subscription |
| data-class | Yes in PCI and PII scope | confidential | Policy: audit, then deny |
| expiry-date | Sandbox only | 2027-03-31 | Automation deletes after the date |

Rules: tag resource groups, inherit to resources. One owner per resource group.
Shared platform costs are split by allocation rule (see below), not by tags.
```

How allocation works from start to end:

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

Shared costs cannot be tagged to one owner. Examples are the hub network, the Log Analytics workspace (log store) and AKS clusters (Kubernetes) used by several teams. You would divide them by a **written rule**.

Divide by use where you can measure it (log GB stored per team, CPU requested per namespace, a team's area in the cluster). Divide by a fixed share where you cannot.

Cost Management's cost allocation rules can move shared subscription or resource group costs to others. Check the current docs for which billing account types support this.

**What great candidates add:**
- **A few tags that are enforced** are better than many tags that are ignored. Five required tags are enough.
- Use the **structure of subscriptions and resource groups** as the first layer of allocation. Tags add detail. A landing zone design with one subscription for each product team makes allocation much easier (see Q36).
- Track **allocation coverage** as a fitness function (Tier 1, Q18).

**Red flags:**
- A standard with 20 tags.
- "We'll ask teams to tag their resources" with no enforcement.
- Ignoring Kubernetes, where many workloads share one cluster and need allocation by namespace.

**Interviewer / CTO follow-up:** *Some Azure resources don't support tags, or costs don't carry them. Now what?*

**Answer:** Some charges (for example, some marketplace or reservation lines) do not carry resource tags directly. I use Cost Management's tag inheritance (tags passed down) where it applies, divide by subscription or resource group structure, and put the rest through allocation rules.

I report the part with no owner openly, as a percentage, with a target.

**Interviewer / CTO follow-up:** *How do you allocate a shared AKS cluster?*

**Answer:** By namespace. The key is the CPU and memory requested (or actual use, if I want to reward efficiency), read with tools that see cluster use. I agree the method with the teams, write it down and keep it the same for a year, so the numbers can be compared.

---

### Q22. Showback or chargeback? Which would you use, and when?

> **The idea:** One only shows teams their costs; the other takes money from their budget. Trust in the numbers must come first.

**Short answer:** **Showback** shows each team its cloud cost without moving money. **Chargeback** really charges the cost to the team's budget. Start with showback to build trust and accuracy. Move to chargeback only when allocation is reliable (90% or more) and teams really control their spend. Many organisations stay with showback for good.

**Full answer:**

| | Showback | Chargeback |
|---|---|---|
| Money moves? | No | Yes, an internal charge to budgets |
| Needs accurate allocation? | It helps | Necessary, or arguments take over |
| Changes behaviour by | Visibility and comparing with others | Pressure on the budget |
| Risk | Ignored if nobody looks | Arguments about shared costs. Teams avoid shared platforms to avoid charges |
| NexaCorp month 5 | **Yes**: allocation was 40% | No: it would have been a fight about the other 60% |
| NexaCorp year 2 | Kept for platform costs | Considered for business units with their own P&L (profit and loss account) |

```mermaid
timeline
  title NexaCorp's path from showback to selective chargeback
  Month 5 : Anita joins : Tagging standard : First cost view per team
  Month 6 : Weekly showback email per team : Allocation at 70 percent
  Month 8 : Unit costs in the monthly review : Budgets and alerts per team
  Year 2 : Allocation above 90 percent : Chargeback only for business units with their own profit and loss
```

The trap you should point out: chargeback can **punish good behaviour**.

"The shared payments service costs my budget money every month," says a team lead. "We could build our own. It's only a small one."

"That's how we got two," says Anita.

So platform and shared capability costs stay as showback, paid centrally. Spend that belongs to one product can be charged back.

**What great candidates add:**
- The real goal is **accountability** (people own their spend), not bookkeeping. Showback plus a monthly talk gets most of it.
- Showback reports must be **useful for action**: the top five cost changes, with a suggestion, not a table of 40 rows.
- Chargeback needs finance processes (cost centres, budgets, handling disputes) to be ready, not only the data.

**Red flags:**
- Chargeback on day 1 with poor allocation.
- Charging teams for shared platforms in a way that leads to duplication.
- Showback reports that nobody reads.

**Interviewer / CTO follow-up:** *Sandeep says his team's costs went up because other teams use his payments service. How do you handle that in showback?*

**Answer:** This is why I keep a **provider** view (who runs it) separate from a **consumer** view (who uses it). I show Sandeep's team its total cost and its cost per transaction. I show the teams that use it their share, by number of transactions.

Sandeep is judged on unit cost, not total cost. More use is a success, not a problem.

**Interviewer / CTO follow-up:** *What does a good weekly showback message look like?*

**Answer:** Five lines. Give this week's cost and trend, then unit cost and trend. Give the biggest change and its cause, then one suggestion with an estimated saving. End with a link to the dashboard. Send it to the team lead, not to a mailing list.

---

### Q23. Azure Reservations or Azure savings plans for compute? How do you decide?

> **The idea:** Both trade a promise for a lower price. The difference is how much freedom you keep.

**Short answer:**

- **Reservations** commit to one specific resource type (for example a VM family in one region) for one or three years. They usually give the biggest discount and suit steady workloads.
- **Savings plans for compute** commit to an amount of spend per hour on suitable compute, across services and regions. The discount is smaller, but they are much more flexible.

Cover the steady base load with a mix, based on usage data. Never commit before right-sizing. For example, you promise to pay for 10 machines and then need only 6. You pay for 4 empty ones until the term ends.

**Full answer:**

| | Azure Reservations | Azure savings plans for compute |
|---|---|---|
| Commitment | A resource type, quantity and region (VMs have some flexibility on size) | An amount per hour on suitable compute |
| Term | 1 or 3 years | 1 or 3 years |
| Discount | Usually bigger | Usually smaller |
| Flexibility | Lower: fixed to type and region. There are rules for exchange and refund | Higher: applies across suitable compute services and regions |
| Also covers | Some non-compute services (for example certain database and storage reservations) | Compute only |
| Best for | Steady workloads that will not move | Workloads that will change shape, region or service |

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

- **Reservations** for the Azure SQL ledger databases (steady, not moving) and for the base set of VMs that always run.
- A **savings plan**, smaller than the lowest steady compute use, across App Service, AKS nodes and Functions. This is because the payment merge will move workloads between services this year.
- **No** commitment for the quote engine until the typing bug was fixed and usage became stable.
- **Azure Hybrid Benefit** (using licences you already own on Azure) for suitable Windows Server and SQL Server licences that NexaCorp already had.

Where both apply, Azure uses the reservation discount before the savings plan. The rules for exchanging and cancelling reservations have changed over time, so check the current docs before you depend on them.

**What great candidates add:**
- Aim for good **coverage and utilisation** (how much is covered, and how much of the commitment you use), not "the biggest discount". An unused commitment is pure waste.
- Commit in **layers** (for example, a part each quarter), so you can adjust as the architecture changes.
- Architecture decisions affect commitments: a planned move from VMs to Container Apps is a reason for a savings plan, not a VM reservation.

**Red flags:**
- Buying three-year reservations in week 1 of a FinOps programme.
- Committing to 100% of current use.
- Not knowing that commitments can go unused.

**Interviewer / CTO follow-up:** *Who decides on commitments, and who pays if they go unused?*

**Answer:** Anita recommends and Seema approves (it is a financial commitment). The cost is held centrally, not charged to one team, so teams are not punished for architecture changes that the company wanted. Utilisation is reported every month.

**Interviewer / CTO follow-up:** *You're about to modernise half the estate. Should you commit at all?*

**Answer:** Yes, but only on the part that will not change during the term. For anything that will be modernised, prefer savings plans to reservations. If I commit nothing, we pay too much for a year. If I commit everything, we are locked into the architecture we are leaving.

---

### Q24. Beyond rates and commitments, what are the architectural levers on cloud cost?

> **The idea:** A discount makes each unit cheaper. A design change can mean you need fewer units.

**Short answer:** Rate discounts lower the **price**. Architecture lowers the **quantity**. The main levers (ways to change cost) are:

- right-sizing and autoscale (adding and removing capacity automatically);
- scale-to-zero (nothing runs when idle) for uneven workloads;
- caching, async (done later) and batching (grouped);
- storage tiers (hot and cheap cold levels) and lifecycle rules;
- less traffic across regions and egress (data leaving the cloud);
- controlling log ingestion (log data taken in);
- choosing the right data store;
- turning off non-production.

Over a year, architecture levers usually save more than price levers.

**Full answer:**

The NexaCorp table of cost levers, ordered by illustrative effect and effort:

| Lever | Where at NexaCorp | Effort | Illustrative impact |
|---|---|---|---|
| Fix waste in the request path | Quote engine called at every key press | Low | High |
| Log ingestion | Debug-level (very detailed) logs from 14 payment services into one workspace | Low | High |
| Non-production schedules | Development and test environments running 24/7 | Low | Medium |
| Right-size and autoscale | AKS node pools (groups of machines) sized for the peak, all day | Medium | Medium |
| Storage lifecycle | Policy documents kept in the expensive "hot" tier for ever | Low | Medium |
| Cross-region traffic | A reporting job copies data between regions every night | Medium | Medium |
| Remove duplicates | Two payment services, 30 databases | High | High, over a year |
| Scale to zero | Internal tools on App Service plans that always run | Medium | Low to medium |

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

1. **The cost of observability (logs and monitoring) is an architecture cost.** Log Analytics ingestion was the third biggest line on the bill. Fixes:
   - sensible log levels;
   - sampling traces (keeping only some);
   - sending very detailed logs to cheaper tiers (Log Analytics has lower-cost plans such as basic logs; check the current docs for the plans and their limits);
   - setting how long to keep data by type of data.
2. **Duplication is the biggest lever of all,** but the slowest. Merging the payment services and databases saves compute, licences, logging and on-call time together. This is the EA lever. It needs a business case, not a script. See [Chapter 6](#ea-finops).

> 🔗 **Deep dive:** for the cost side of choosing message brokers and compute, see [Messaging · Ch 7 · The honest cost method](#messaging-choosing/h-the-honest-cost-method) and [Services · Ch 8 · Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see).

**What great candidates add:**
- Azure Advisor's cost suggestions are a good **first list**, not a strategy.
- Put cost into **design reviews** as a non-functional requirement (a quality need): "what will this cost per unit at 10× volume?"
- Watch for **egress and cross-region** charges in designs with several regions. They often appear only after go-live.

**Red flags:**
- Talking only about reservations and discounts.
- Cutting monitoring without thought, then being unable to see in the next incident.
- No idea which lever is quick and which is long-term.

**Interviewer / CTO follow-up:** *An engineer argues that optimising cost slows feature work. How do you answer?*

**Answer:** I agree that it can, then I make it cheap. Put cost on the team's dashboard and Advisor findings in the work list. Give paved-road defaults that are already efficient (autoscale on, sensible log levels, lifecycle rules). Most savings should come from good defaults, not from big special efforts.

**Interviewer / CTO follow-up:** *Which lever would you pull first at NexaCorp, and why?*

**Answer:** The quote engine waste and log ingestion. Both need little effort, have a big effect and show results within a month. They also earn Seema's trust for the slower merge work.

---

### Q25. What is FOCUS, and what is a FinOps hub? Why would an enterprise architect care?

> **The idea:** Cost data from different sellers looks different. A shared format lets you compare it in one place.

**Short answer:** **FOCUS** (the FinOps Open Cost and Usage Specification) is an open standard format for cloud cost and usage data. Version 1.2 is generally available, and AWS, Microsoft, Google Cloud and Oracle support it.

**FinOps hubs** are part of Microsoft's open-source **FinOps toolkit**. A hub is a reporting platform built on Azure Data Explorer and Data Lake Storage that takes in cost exports in FOCUS format. An EA cares because a shared format makes cost a proper data set that can be joined with other company data.

**Full answer:**

Before FOCUS, every supplier's bill had its own columns and meanings. NexaCorp's bills for rented software (NotifyHub, AuthPilot, ClaimFlow) were in spreadsheets. To join "what we spend" to "which capability", you needed a special script for each source.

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

Why this is an EA subject, not only a choice of FinOps tool:

| EA concern | How FOCUS and hubs help |
|---|---|
| One metamodel | Cost rows join to capability, application and team through tags and lookup tables |
| Several clouds or SaaS | Same columns for Azure, another cloud and (with mapping) SaaS invoices |
| Data governance | Cost data gets an owner, a format and a retention rule (how long to keep it), like any other data product |
| Views for senior leaders | Cost per capability and unit cost come from the same controlled source every month |

FOCUS defines shared columns such as billed cost, effective cost, list cost, charge category, service and region. Check the current specification for exact column names. Microsoft Cost Management supports FOCUS exports. The FinOps toolkit also includes Power BI reports, workbooks and the Azure Optimization Engine. Its parts change, so check the current toolkit docs.

**What great candidates add:**
- Treat cost data as a **data product** owned by Anita and published for every team.
- Start simple. Cost Management views and exports may be enough for months. A hub is worth it when you need history, several sources and your own joins at large scale.
- FOCUS helps with **AI and SaaS spend**, which often grows fastest and is hardest to see.

**Red flags:**
- Building your own cost data store with your own format in 2026.
- Thinking that FOCUS is an Azure product.
- Setting up a hub before anyone has agreed the allocation rules.

**Interviewer / CTO follow-up:** *Do you need a FinOps hub on day 1?*

**Answer:** No. Day 1 is tags, Cost Management views, budgets and a FOCUS export to storage. Add the hub when monthly questions need more history than the portal shows easily, joins to the capability map, or SaaS costs in the same view. At NexaCorp that was around month 8.

**Interviewer / CTO follow-up:** *How do you get SaaS costs into the same picture?*

**Answer:** A small data job turns each SaaS invoice line into FOCUS-style columns (billed cost, service, period, owner, capability). The purchasing team (procurement) is the source. It is not perfect, but it puts NotifyHub and AuthPilot next to Azure in the capability view. That is exactly what build or buy talks need.

---

## Build, buy and vendor strategy

### Q26. How do you decide between build, buy and open source?

> **The idea:** Ask if this thing makes your company different. If not, you probably shouldn't write it yourself.

**Short answer:**

- **Build** what makes you different from competitors and what you must control.
- **Buy** (rented software or a product) what is a commodity (the same everywhere) and well served by the market.
- **Use open source** when the capability is a commodity but you need control, portability (easy to move) or lower cost, and you can afford to run it.

Decide with a scorecard that weighs difference, fit, total cost, risk and exit. Do not decide from a supplier's demonstration.

**Full answer:**

In month 3, two teams wanted to build their own notification engine, and another wanted to build its own sign-in system (authentication). Suppliers promised magic. This is the method you would use:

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

The NexaCorp scorecard for notifications (weights add to 100, scores 1–5):

| Criterion | Weight | Build | Buy NotifyHub | Open source on AKS |
|---|---|---|---|---|
| Makes us different (strategy) | 15 | 2 | 4 | 3 |
| Fits the needs (email, SMS, push, templates, user choices) | 20 | 3 | 5 | 3 |
| Three-year TCO (illustrative) | 20 | 2 | 4 | 3 |
| Time until useful | 15 | 1 | 5 | 2 |
| Security and compliance (GDPR, where data is stored) | 15 | 4 | 3 | 4 |
| Exit and lock-in risk | 15 | 5 | 2 | 4 |
| **Weighted score** | 100 | **2.80** | **3.90** | **3.15** |

Notifications scored low on making NexaCorp different: customers do not choose NexaCorp because its emails are clever. So the answer was **buy**, with an anti-corruption layer (a translator between our code and theirs) in front, so the supplier can be changed (see Q29).

Sign-in went the same way (AuthPilot, already licensed). Pricing and risk models, in contrast, are what makes NexaCorp different, so they stay **built**.

> 🔗 **Deep dive:** for build or buy at service level, for messaging and workflow, see [Services · Interview, principal · Q42 · build vs buy](#services-interview-principal/h-q42-build-vs-buy-should-swiftbite-build-its-own-messaging-workflow-or-orchestration-platform). For an example about code libraries, see [Messaging · Ch 3 · Buy, do not build? The library options](#messaging-outbox/h-9-buy-do-not-build-the-library-options).

**What great candidates add:**
- **Buying never means zero engineering.** Connecting, setting up, sign-in, copying data and managing the supplier are real work. Put them in the TCO.
- Open source comes in **three kinds**: you host it, a cloud supplier runs it for you, or commercial open source (a company sells it with support). Their TCO and risk are very different.
- Look at decisions again. Something you built five years ago may now be a commodity worth buying. See [Chapter 4](#ea-build-buy).

**Red flags:**
- "We always build; vendors are slow." Or "we always buy; engineers are expensive."
- Scorecards where the weights were chosen after seeing the scores.
- Ignoring the cost of leaving.

**Interviewer / CTO follow-up:** *The team that wanted to build notifications is upset. How do you handle it?*

**Answer:** I show them the scorecard and let them question the weights. Then I give them the interesting part: they own the connection layer, the model of user choices and the event design, which *are* special to NexaCorp.

Most engineers want work that matters, not one particular thing to build. I praise the work in public when it ships.

**Interviewer / CTO follow-up:** *A vendor offers a 40% discount if you sign for three years today. What do you do?*

**Answer:** I refuse the deadline. A real discount is still there after a two-week check. I run the scorecard and check the exit terms (getting data out, notice periods, limits on price rises at renewal). I get Sanjay's security review, then negotiate. Pressure from a sales period is not a business reason.

---

### Q27. How do you calculate total cost of ownership for a build vs buy decision?

> **The idea:** The first price is a small part of the story. Count every cost until the day you leave.

**Short answer:** TCO counts **every cost over the life of the decision** (usually three to five years):

- buying or building;
- running (cloud, licences);
- people (engineering, operations, support);
- connecting to other systems;
- security and compliance;
- changes and upgrades;
- leaving.

Compare the options over the same number of years. Include opportunity cost (what you cannot do because people are busy). Show ranges, not single numbers.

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

"We already have the engineers," says a team lead. "So building it is free, isn't it?"

Seema puts her finger on the number 420. "Those are the same engineers, for three years. It's twice the licence."

The line most often left out is **people**. The "free" in-house build cost more than twice as much as the SaaS option, once night duty and maintenance were included.

**What great candidates add:**
- Use **loaded** people costs (salary plus overheads, meaning extra costs such as office and benefits), agreed with finance, not only salary.
- Show **sensitivity**: which assumption, if wrong, changes the decision? (Here: if the number of messages grows 10×, NotifyHub's step pricing makes the gap smaller.)
- Put TCO next to **value**: a cheaper option that delays a revenue feature by six months may cost more.

**Red flags:**
- Comparing a SaaS subscription with only the cloud cost of building.
- Looking only one year ahead for a decision that lasts many years.
- One single estimate with no range.

**Interviewer / CTO follow-up:** *Seema challenges your loaded engineering cost. What do you do?*

**Answer:** Use her number. The rate should come from finance, not from architecture. Agree it once and use it for every TCO. If it changes the answer, then the choice was too close to decide on cost alone, and I say so.

**Interviewer / CTO follow-up:** *How do you account for risk in TCO?*

**Answer:** In two ways. First, widen the range for options with more uncertainty (a new build is ±30%, a well-known SaaS is ±15%). Second, add clear amounts for known risks, such as the cost of leaving a supplier, or the cost of fixing compliance for self-hosted software in PCI scope.

---

### Q28. What is Wardley mapping, and when would you use it?

> **The idea:** It draws what users need and how mature each part is. That helps you see what to build and what to buy.

**Short answer:** A Wardley map (by Simon Wardley) places the parts needed to meet a user's need on two axes:

- **visibility to the user** (the value chain, from top to bottom);
- **evolution** (how mature it is), from left to right: Genesis (brand new), Custom-built, Product (+rental), Commodity (+utility).

It shows which parts are commodity (buy them or use a utility), which make you different (build them) and how they will change. So it is very good for build or buy and strategy talks. For example, nobody at NexaCorp wants to make their own electricity. Sending a text message is moving the same way.

**Full answer:**

A simple NexaCorp map for "SME gets insured and pays":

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

Mermaid (the diagram tool) has no real Wardley map type, so a quadrant chart is a fair stand-in for an interview whiteboard. On a real map, you would draw the dependency lines and arrows showing movement.

What the map told NexaCorp:

1. **Risk pricing models** and the **embedded partner API** are visible, still custom-built and changing. Spend engineering effort there.
2. **Notifications** and **identity** have become Products. Building them means fighting the way the market is moving: buy.
3. The **custom payment service** sits in the "hidden and custom" area, although payment processing itself is a product. This is the warning sign: NexaCorp is building its own version of something the market already sells as a commodity. Merge into one thin service on top of a payment provider.
4. **Compute and databases** are utility (like electricity). Use managed Azure services. Do not run your own.

**What great candidates add:**
- The strength of Wardley mapping is **movement**. Parts move from left to right over time, so your way of getting them should change too.
- **Inertia** (not wanting to change) is a key idea. The organisation resists moving a part to commodity because of money and work already spent (the second payment service is pure inertia).
- Use maps in **workshops**, not as published documents. The talk is the valuable result. See [Chapter 4](#ea-build-buy) and [Chapter 5](#ea-tech-strategy).

**Red flags:**
- Mixing up a Wardley map with a capability map or a 2×2 chart.
- Putting everything in "custom" because "our version is special".
- No user need at the top.

**Interviewer / CTO follow-up:** *What's the difference between a Wardley map and a capability heatmap?*

**Answer:** A capability heatmap shows **what** the business does and how well. It tells you where to invest. A Wardley map shows **how** a user need is met and how mature each part is.

It tells you how to get each part, and when. I use the heatmap to find the problem area (Premium collection), then the Wardley map to decide how to fix it (a thin service on a commodity provider).

**Interviewer / CTO follow-up:** *How do you place a component on the evolution axis without arguing forever?*

**Answer:** With evidence: how many suppliers offer it, whether standards describe it, whether customers expect it as normal, and how stable its features are. If three mature SaaS products and a cloud service exist, it is at least Product. Write down disagreements and move on.

---

### Q29. How do you manage vendor lock-in and plan an exit?

> **The idea:** Some lock-in is fine if you get enough for it. Plan the way out while you still have the power to ask.

**Short answer:** Lock-in (being hard to leave) is a **cost**, not a wrong act. Accept it where the benefit is bigger than the cost of switching, and limit it where it is not. Manage it with an **exit plan written when you buy**:

- a separating layer at the boundary (an anti-corruption layer);
- contract terms about getting your data out;
- standard formats and protocols;
- a data export that you have tested.

Compare the chance that you will ever leave with what the protection costs you every day.

**Full answer:**

Types of lock-in to name at NexaCorp:

| Lock-in type | Example | How to limit it |
|---|---|---|
| **Data** | Customers' notification choices exist only in NotifyHub | Keep the master copy at NexaCorp. Copy it to the supplier |
| **API and code** | Services call the AuthPilot code library directly in 40 places | One internal identity interface. One adapter |
| **Contract** | Three-year term, renews automatically, no limit on price rises | Notice periods, price limits at renewal, the right to get data out |
| **Skills** | Only two people know how ClaimFlow is set up | Documentation, working in pairs, settings stored as code |
| **Platform** | Heavy use of one cloud's managed services | Accept it for commodity services. Add separating layers at the edges only where you might really move |

The exit plan you would attach to the NotifyHub contract:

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
- **Fallback:** adapter for a second email and SMS provider prototyped; switch-over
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

> 🔗 **Deep dive:** for the anti-corruption layer pattern, which makes supplier adapters clean, see [Design Patterns · Ch 6 · Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer).

**What great candidates add:**
- **Do not put a layer around everything.** A home-made "cloud abstraction layer" over every Azure service usually costs more than any realistic move. Add layers at **business boundaries** (notifications, identity, payment provider), where switching could really happen.
- Some sectors have a **regulatory expectation** for exit plans (rules for financial services often require them for important outsourced work). Check with compliance what applies to NexaCorp.
- Test the export. An exit plan you have not tested is only a hope.

**Red flags:**
- "We're cloud-agnostic (able to use any cloud)" as a goal by itself.
- Signing contracts that give no right to get your data out.
- Calling every managed service "lock-in" and avoiding all of them.

**Interviewer / CTO follow-up:** *Should NexaCorp be multi-cloud to avoid lock-in?*

**Answer:** Not as the normal choice. Two clouds double the platform skills, security tools and landing zones, for a benefit we may never need. Accept Azure lock-in for commodity services.

Keep data in formats that are easy to move. Use containers and open standards where this is cheap. Look again if a real reason appears (a regulator, a takeover, a requirement from a big customer). Write this as an ADR.

**Interviewer / CTO follow-up:** *A key vendor is acquired by a competitor. What happens on Monday?*

**Answer:** Open the exit plan. Check the trigger. Confirm that the data export works today.

Tell Sanjay about the risk to data access. Ask the legal team about change-of-control clauses (contract terms for when ownership changes). Start a time-limited study of the fallback option.

You do not move on Monday. You make sure that you *could*.

---

## Technology strategy and platforms

### Q30. What is a tech radar, and how would you run one at NexaCorp?

> **The idea:** It is a shared list that says what to use, try or stop. It works only if someone keeps it current.

**Short answer:** A tech radar is a published list of the technologies an organisation recommends, updated regularly. Each item sits in a ring:

- **Adopt:** use by default.
- **Trial:** use on real but limited work.
- **Assess:** explore.
- **Hold:** do not start new work with it.

Thoughtworks publishes one twice a year. Zalando and others have released open-source tools to build your own. Inside a company, it is a governance tool that guides choices without a gate.

**Full answer:**

NexaCorp had 30 databases and five front-end frameworks. The radar was how you would turn this mess into guidance, without banning anything overnight.

| Quadrant | Adopt | Trial | Assess | Hold |
|---|---|---|---|---|
| **Languages and frameworks** | .NET, TypeScript, React | – | – | Angular (two existing apps only), AngularJS, Vue, Svelte, Ember, jQuery-era apps |
| **Data stores** | Azure SQL, Cosmos DB, PostgreSQL flexible server, Azure Managed Redis | – | Vector search in Azure AI Search | Self-hosted MongoDB, MySQL on VMs |
| **Platforms** | Container Apps, App Service, Functions | AKS for complicated-subsystem teams only | – | VMs for new workloads |
| **Techniques** | ADRs, trunk-based development, IaC (infrastructure as code) | Fitness functions in CI | Agentic coding (AI agents that write code) with guardrails | Shared databases between services |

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

How it is governed: the radar group is three architects plus four senior engineers who take turns. Anyone can suggest a blip (a new item on the radar). To move into **Adopt** you need evidence from a real Trial.

Items on **Hold** get a way to move off them and, where it makes sense, a decision in the portfolio review (Q32). The paved road links to the radar: Adopt items have templates.

> 🔗 **Deep dive:** to learn how to bring five front-end frameworks together without rewriting everything at once, see [React · Ch 17 · Architecture at scale and migrations](#react-architecture/h-how-it-works-in-plain-english) and [Angular · Ch 15 · Monorepos and micro-frontends](#ng-micro-frontends/h-how-it-works-in-plain-english).

**What great candidates add:**
- **Hold means "don't start new things with it".** It does not mean "rewrite everything by Friday". Existing systems move as the portfolio plan says.
- Each blip needs **one paragraph of reasons**. A radar without reasons is only a list of opinions.
- Over time, the radar should **reduce** choice in commodity areas and **open** it in areas you are exploring.

**Red flags:**
- A radar that is never updated.
- Everything in Adopt.
- Using the radar to ban technologies with no plan to move off them.

**Interviewer / CTO follow-up:** *A team wants to use a database on Hold for a new service. What happens?*

**Answer:** It is a trigger for the forum (Tier 1, Q15). The team brings an ADR that says why the Adopt options do not fit. Sometimes they are right, the radar was wrong, and I move the item.

More often, the talk shows that Azure SQL or Cosmos DB works well. Either way it takes days, not weeks.

**Interviewer / CTO follow-up:** *How does the radar help hiring and security?*

**Answer:** With fewer Adopt technologies, job adverts describe one clear set of tools, and new people learn them in weeks, not months. Sanjay's team updates and scans a small, known set of runtimes (software that runs the code).

That is how I would explain the radar to Rajesh: the cost of hiring, and the size of the attack surface (the places an attacker could get in).

---

### Q31. What is a paved road, and how does platform engineering support enterprise architecture?

> **The idea:** People choose the easiest route. Build the good practice into that route, and they follow it.

**Short answer:** A **paved road** (or golden path) is the supported and easiest way to build and run a service. Templates, pipelines, landing zones, monitoring and security are built in. **Platform engineering** builds and runs it as an internal product.

For EA, it is the most powerful governance tool there is. If the paved road contains the principles, teams follow them by default, because it is the fastest way to release. For example, nobody has to remember the cost tags, because the template has already filled them in.

**Full answer:**

Ritu's platform team owns NexaCorp's paved road. This is what is on it:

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

Each step quietly applies a company decision:

| Paved-road feature | Principle or ADR it carries |
|---|---|
| Template asks for capability and owner | Capability map stays current (Tier 1, Q8) |
| Tags filled in by the template | Cost allocation (Q21) |
| Managed identity (Azure handles the sign-in), no stored passwords | Security principle P2 |
| Default log levels and sampling | Cost lever on log ingestion (Q24) |
| ADR folder and pull request template | Decision records (Tier 1, Q12) |
| Only Adopt ring runtimes offered | Tech radar (Q30) |

The platform is treated as a **product**: it has a roadmap, users (the 22 teams), measures of use and satisfaction surveys. Using it is **optional but clearly better**. Teams can leave the road. Then they own everything the road would have given them, including passing the policy checks.

> 🔗 **Deep dive:** for setting up a platform team and golden paths, see [Services · Interview, principal · Q50 · platform team and golden paths](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers).
>
> There is a golden path for messaging in [Messaging · Interview, principal · Q52](#messaging-interview-principal/h-q52-you-re-the-platform-architect-design-the-golden-path-for-messaging-across-40-teams). There is a paved road for AI tools in [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road).

**What great candidates add:**
- Measure **adoption** (share of services on the road) and **time to first deploy** (first release) for a new service. NexaCorp's target: a new service in production in less than a day.
- Platform teams fail when they become **ticket queues**. Self-service (teams do it themselves) is the point.
- The link between EA and platform: EA decides *what* the defaults should be. The platform team makes them *real*.

**Red flags:**
- Forcing teams to use the platform before it is good.
- A platform team that builds what it finds interesting, not what teams need.
- No way to leave the road for real special cases.

**Interviewer / CTO follow-up:** *Teams say the paved road is too restrictive. How do you respond?*

**Answer:** Find out what is missing. Often it is one feature (a type of queue, a runtime version) that a team needs. Add it, or write down an "off-road, with these responsibilities" way. If the complaint is about guardrails that protect PCI or data, I explain why they stay, and make them faster, not looser.

**Interviewer / CTO follow-up:** *How big should Ritu's platform team be for 260 engineers?*

**Answer:** There is no fixed ratio, but a common range is about 5–10% of engineering. So something like 12–25 people across landing zones, CI/CD, developer portal (one website for developer tools) and monitoring, growing as use grows. Justify it with time saved per team, not with a ratio.

---

## Portfolio and modernisation

### Q32. How would you rationalise NexaCorp's application portfolio? Explain the TIME model.

> **The idea:** Score each application on two things: worth to the business and technical health. The pair suggests what to do.

**Short answer:** (To rationalise means to decide what to keep, improve, move or remove.) List the applications and link each to capabilities. Then score each on **business value** and **technical fitness** (technical health). The **TIME** model (made popular by Gartner) puts each in one of four actions:

- **Tolerate** (good technical fitness, lower business value): leave it alone.
- **Invest** (high on both): improve it.
- **Migrate** (high value, poor technical fitness): modernise or move it.
- **Eliminate** (low on both): retire it.

The capability map shows the duplicates to remove.

**Full answer:**

In month 4, NexaCorp had around 120 applications and services, 30 databases and five front-end frameworks. You would do the clean-up in four steps:

1. **Inventory** (make a full list): the service catalogue, plus a check of Azure subscriptions and SaaS invoices (shadow IT appears here).
2. **Link to capabilities:** an application that shares an L3 capability with another one may be a duplicate.
3. **Score:** business value (owners and product) and technical fitness (architects and teams), 1–5 each, with evidence.
4. **Decide and fund:** a TIME action, an owner and a date for each.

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

The actions that came out, filled in:

```markdown
## Portfolio decisions · quarter 2

| Application | Capability | Value | Fitness | TIME | Action and date | Owner |
|---|---|---|---|---|---|---|
| Commerce payment service | Premium collection | 5 | 4 | Invest | Becomes the single payment service, Q3 | Sandeep |
| Second payment service | Premium collection | 2 | 3 | Eliminate | Migrate merchants onto Commerce service, retire by Q4 | Amit |
| LedgerOne core | Policy admin, payments | 4 | 1 | Migrate | Strangle by capability over 6 quarters | Enterprise architect |
| Old partner portal | Partner onboarding | 1 | 1 | Eliminate | Switch off after partner API migration, Q3 | Divya |
| Internal HR tool | People | 2 | 4 | Tolerate | No investment; review yearly | Corporate IT |
| Legacy reporting jobs | Regulatory reporting | 2 | 2 | Eliminate | Replace with data platform reports, Q4 | Nisha |
```

"Nobody uses the old partner portal," says Divya. "Can't we switch it off today?"

"Who signed in last week?" asks the candidate.

Divya looks it up. Two partners did. "All right," she says. "First we call them."

**What great candidates add:**
- Most of the money is in removing applications, but it is also the hardest part. Every retirement needs a **way to move users**, a plan for the data and a named owner.
- Score again **every year**. Applications move between the four groups as the business changes.
- Include **SaaS** in the portfolio. Shadow IT is mostly SaaS that people buy with company cards.

**Red flags:**
- Scoring technical fitness only and ignoring business value.
- A clean-up plan with no retirement dates.
- Not including business owners, so nobody agrees to switch anything off.

**Interviewer / CTO follow-up:** *Who has the authority to retire an application?*

**Answer:** The business owner of the capability, with the CTO's support. EA recommends and organises. It does not own the switch. At NexaCorp, retirements were approved in the portfolio review every quarter, led by Vikram. Seema attended, because retirements free up budget.

**Interviewer / CTO follow-up:** *How do you stop the portfolio growing back?*

**Answer:** Three things:

- Nothing gets a production landing zone without an entry in the paved road's service catalogue.
- Purchasing sends SaaS above a set price through a light check against the capability map.
- Principle P3 (reuse before build) is one of the forum triggers.

Growth is fine. What you stop is growth of *duplicates*.

---

### Q33. Explain the 7 Rs of modernisation. How do you choose between them?

> **The idea:** Not every application deserves a rewrite. Match the amount of change to the value you get.

**Short answer:** The 7 Rs are the choices for each application when you move or modernise:

- **Retire:** switch it off.
- **Retain:** keep it as it is.
- **Rehost** (lift and shift): move it unchanged.
- **Relocate:** move the platform with no change, for example VMware to a cloud VMware service.
- **Repurchase:** replace it with SaaS.
- **Replatform** (lift and reshape): small changes, such as moving to a managed database.
- **Refactor or re-architect:** redesign it for the cloud (cloud-native).

AWS made the list popular, building on Gartner's earlier "5 Rs". Microsoft's Cloud Adoption Framework uses a similar set of strategies. Choose for each application, based on its TIME position and the business case.

**Full answer:**

| R | What it means | Effort | NexaCorp example |
|---|---|---|---|
| **Retire** | Switch it off | Low | Old partner portal |
| **Retain** | Leave it where it is, for now | None | Internal HR (people) tool |
| **Rehost** | Move it unchanged to cloud VMs | Low | A batch server still on-premises (in your own building) |
| **Relocate** | Move the platform without changing the app | Low | Not used at NexaCorp |
| **Repurchase** | Replace with SaaS | Medium | Home-made notification code to NotifyHub |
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

The principle you would state: **spend redesign effort only where the business gains**. Redesigning the internal HR tool would be architecture for pride. Redesigning LedgerOne's payment capabilities makes possible the payments merge, the smaller PCI scope and the growth in the EU. That is where the expensive R goes.

**What great candidates add:**
- Rehost is often a **step on the way**, not the end: move first to leave a data centre, then replatform.
- Each R has a different **cost over time**. Rehost is cheap now and expensive later. Refactor is the opposite.
- Link the choice to the **landing zone**: rehosted workloads need the same guardrails as new ones.

**Red flags:**
- "We'll refactor everything into microservices."
- Lift and shift everything, then wonder why the bill went up.
- Choosing an R by technology ("all .NET apps get rehosted") instead of by business case.

**Interviewer / CTO follow-up:** *Seema asks why the cloud bill went up after a lift-and-shift. What do you tell her?*

**Answer:** The moved VMs were sized for the peak of the old data centre. They run 24/7 and still need their old licences and updates. So we pay cloud prices for data-centre habits.

The savings come from the next steps: right-sizing, autoscale, Hybrid Benefit, reservations and replatforming. I show her the plan and the date of each step.

**Interviewer / CTO follow-up:** *How do you decide the order of modernisation?*

**Answer:** By value gained for each unit of effort, adjusted for risk and dependencies. At NexaCorp, the payment capability came first, because it made possible a smaller PCI scope and retiring the duplicate. Both Seema and Sanjay cared about these. Low-value, low-risk applications followed in a background "retire and replatform" stream of work.

---

### Q34. How would you run a strangler-style modernisation at enterprise scale?

> **The idea:** Replace the old system a piece at a time while it keeps working. Then switch the old parts off.

**Short answer:** Replace the old (legacy) system **one capability at a time**. For each capability, send traffic to the new version while the old one keeps running, until you can switch the old one off. In a large company, the routing is not the hard part. The hard parts are:

- **the order, by business value**;
- **moving data and keeping it in step**;
- **paying for the long middle period**;
- **stopping the old system from growing**.

Measure progress by traffic and capabilities moved, not by code written.

**Full answer:**

LedgerOne is NexaCorp's old core system: policy administration, premium collection, ledger (money records), part of claims payouts. A rewrite was proposed twice and dropped twice. This is the strangler plan you would show:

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

Mermaid Gantt charts need calendar dates, so treat the time axis as placeholders. In the plan itself, the waves run from quarter 1 to quarter 7 of the programme.

How it runs in a large company:

| Concern | What you would do |
|---|---|
| **Order** | Order capabilities by value and coupling (how tightly parts depend on each other): payments first (highest value, clearest dividing line), ledger last (most connected) |
| **Routing** | A facade (one front door, API Management or a gateway) sends each capability to old or new. Switch by capability and by customer group |
| **Data** | One system of record (the official copy) for each kind of data at any time. Change data capture (copying each change) keeps the other side up to date during the move. Reconciliation reports (checks that both match) |
| **Freezing legacy** | A rule: no new features in LedgerOne. Changes go to the new side or wait |
| **Funding** | Paid as a capability programme over several years, reported every quarter: capabilities moved and cost retired |
| **People** | The LedgerOne experts work on the programme. They are not left behind to maintain the old system |

> 🔗 **Deep dive:** for how the pattern works, see [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig). For strangler, ACL (anti-corruption layer) and branch by abstraction used together, see [Design Patterns · Ch 13 · Composition 2](#dp-selection-matrix/h-composition-2-strangler-fig-anti-corruption-layer-branch-by-abstraction). For routing and keeping data in step during the move, see [Design Patterns · Interview, senior · Q29](#dp-interview-senior/h-q29-in-a-strangler-migration-how-do-you-route-traffic-and-keep-data-in-sync-between-legacy-and-new). For a walk-through at service level, see [Services · Ch 2 · Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).

**What great candidates add:**
- Strangler programmes die in the **"long middle"**: two systems, double running cost, and senior leaders asking why it is not finished. Plan for it, pay for it and show progress every quarter.
- Use an **anti-corruption layer**, so the new services do not copy LedgerOne's data model.
- **Switching off is a result you must deliver.** If the old system is never switched off, you have added a system, not replaced one.

**Red flags:**
- "We'll rewrite LedgerOne in 18 months."
- Replacing by technical layer (move the database first) instead of by capability.
- No rule against new features in the old system.

**Interviewer / CTO follow-up:** *Halfway through, run costs are higher than before. Seema wants to stop. What do you say?*

**Answer:** We predicted this. I show her the forecast line in the business case. Then I show what has already been switched off, and the cost line when wave 3 is complete. I also show what stopping now would cost: two systems with no end date.

I offer a decision point: if wave 2 is not delivered by the agreed quarter, the board can stop. Senior leaders accept a bad period they were warned about. They do not accept surprises.

**Interviewer / CTO follow-up:** *How do you stop the new platform becoming the next LedgerOne?*

**Answer:** Use fitness functions that enforce module boundaries, and ownership by capability. Write ADRs for decisions that cross teams. Run a portfolio review that scores the new system like any other. A system is not "legacy" because of its age. It is legacy when you can no longer change it safely.

---

### Q35. How do you build a technology roadmap people actually believe?

> **The idea:** Be exact about the near future and honest about the far one. Show results, and show what you will stop.

**Short answer:** Base it on **results**, not on a list of projects. Use a **now / next / later** layout, where you are less sure the further right you go. Link every item to a capability and a business result.

Show what you are stopping. Review it at fixed times. People believe it when you deliver the "now" column on time, not because the "later" column has a lot of detail. For example, "public storage blocked this quarter" is a promise. "A second EU region" is still only a plan.

**Full answer:**

NexaCorp had a roadmap in month 4. Nobody believed it. It was a 30-line Gantt chart (a bar chart of tasks over time) with exact dates two years ahead. Half of the first quarter's items were already late. This is the replacement:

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

1. **Results, not tasks.** Each row is something that Rajesh or Seema cares about.
2. **Honest certainty.** "Now" is promised. "Later" is a plan and will change.
3. **A "stopping" row.** People do not believe a roadmap that only adds things.
4. **A fixed rhythm.** It is reviewed in quarterly planning with Vikram, Divya and Sandeep. Changes are explained, not hidden.
5. **Linked to capability investment.** Every row matches a problem area on the heatmap (Tier 1, Q9).

**What great candidates add:**
- Different readers need different views: one page of results for the board, a capability view for VPs, detailed plans inside teams.
- Match the technology roadmap to the **product roadmap**. If not, the two compete for the same teams. Divya should own the "Next" column together with you.
- See [Chapter 5](#ea-tech-strategy) and [Chapter 10](#ea-exec-communication) for how to present it.

**Red flags:**
- Exact dates 18 months ahead.
- A roadmap of technologies ("adopt Kubernetes") instead of results.
- No link to money or teams.

**Interviewer / CTO follow-up:** *Divya says the roadmap takes teams away from features. How do you resolve it?*

**Answer:** Make the split of team time clear. Agree it in quarterly planning, for example 70% product, 20% platform and modernisation, 10% debt. Show what each modernisation item makes possible for product: with one payment service, Divya can launch merchant features in one place instead of two.

If she still disagrees, Vikram decides, with both cases on one page.

**Interviewer / CTO follow-up:** *The "Now" column slipped. What do you do?*

**Answer:** Say so early, at the next review, with the reason and the new date. Move the item openly. Do not quietly make it smaller. Then check if "Now" had too much in it. If it slips two quarters in a row, promise less.

---

## Governance, risk and compliance

### Q36. What is an Azure landing zone, and how does Azure Policy fit into enterprise governance?

> **The idea:** Teams start in an environment that is already set up safely. Rules then keep it that way.

**Short answer:** A **landing zone** is a ready-made, controlled Azure environment that workloads "land" in. Subscriptions are arranged under a **management group hierarchy** (a tree of folders for subscriptions). Identity, networking, security, logging and policy are already set up.

The Cloud Adoption Framework's model separates **platform** landing zones (identity, management, connectivity) from **application** landing zones. **Azure Policy**, set at management group level, applies guardrails automatically to every subscription below it.

**Full answer:**

NexaCorp grew up with a few shared subscriptions. One of them held both production payments and a data science sandbox (test area). This is the landing zone design you would agree with Ritu:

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

"What does a new team get on its first day?" asks Vikram.

"An empty subscription that already knows the rules," says the candidate.

"And if somebody opens a storage account to the internet?"

"Then Azure says no. Nobody has to be awake for that."

Policies are set at a level, and the levels below inherit them:

| Scope | Example policies (as initiatives) | Effect |
|---|---|---|
| NexaCorp root | Allowed regions (UK and chosen EU regions); required tags; diagnostic settings to central Log Analytics | deny, modify, deployIfNotExists |
| Landing zones | No public network access on storage and databases; managed identity required where supported; Defender for Cloud plans on | deny, deployIfNotExists |
| PCI | Stricter network rules; only approved VM images; encryption with customer-managed keys (keys you control) where required | deny, audit |
| Sandbox | Budget limits; no peering (network link) to production; resources expire automatically | deny, audit |

Policy effects (what a policy does) include **audit**, **deny**, **modify**, **deployIfNotExists** and **append**, among others.

- Group related policies into **initiatives** (sets of policies).
- Link them to a standard where Microsoft provides one (the regulatory compliance dashboard in Defender for Cloud shows progress against such standards).
- Use **exemptions** with end dates for exceptions that have a good reason.

Accelerators (ready starting code) in Bicep and Terraform, and Azure Verified Modules, can deploy the reference design. Their names and packaging change, so check the current CAF (Cloud Adoption Framework) docs.

> 🔗 **Deep dive:** for governing one subscription per team without slowing teams down, see [Services · Interview, principal · Q54](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down). For policy ideas about AI, see [Agentic SDLC · Ch 9 · Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas).

**What great candidates add:**
- A separate **PCI management group** makes the edge of the cardholder data environment easy to see and audit. This directly reduces audit work (Q38).
- A subscription is a **unit of ownership and cost**. So one subscription per product team per environment makes allocation (Q21) easy.
- Landing zones are a **product** of the platform team, with versions and improvements. They are not a one-time project.

**Red flags:**
- One giant subscription for everything.
- Setting policies by hand, one subscription at a time.
- Turning on hundreds of deny policies on day 1.

**Interviewer / CTO follow-up:** *How do you migrate existing workloads into the new landing zones?*

**Answer:** First, run the new policies in **audit** mode on the current subscriptions to see the gap. Move workloads in waves. Start with new and low-risk ones.

Then move production payments into the PCI group, with Sanjay's team involved. Some resources can move between subscriptions. Others must be deployed again, which is easier if they are already defined as code.

Check the current docs for which resource types support moving.

**Interviewer / CTO follow-up:** *Who owns policy definitions: platform, security or EA?*

**Answer:** All three together, with clear roles:

- EA and the CISO decide **what** the rule is (as principles and standards).
- The platform team owns **how** it is built and rolled out (policy as code in a code repository, reviewed with pull requests).
- Defender for Cloud and Policy compliance reports show **whether** it works.

One repository, one pipeline.

---

### Q37. How do you manage technical debt across an enterprise? Explain the debt quadrant and a debt register.

> **The idea:** Debt competes for money only when people can see it. Give each item an owner and say what it costs.

**Short answer:** (Technical debt is shortcuts in the system that you pay for later.) Martin Fowler's **technical debt quadrant** sorts debt in two ways. It is **reckless (careless) or prudent (sensible)**, and **deliberate or inadvertent (by accident)**. It helps you talk about *how* the debt started, without blame.

Across a company, manage it with a **debt register** (a list). Each important item has a capability, an owner, its "interest" (ongoing cost or risk), a fix estimate and a decision. Give it a clear share of team time, and order the work by interest, not by how ugly the code is. For example, an ugly report that runs once a year costs almost nothing. A shared database that stops four teams at every change is expensive.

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

In simple words:

- **Prudent and deliberate:** "We'll ship single-region now and revisit for EU." Written in ADR-014, with a condition to look again. This is healthy debt.
- **Prudent and inadvertent:** "Now we understand the domain, we'd have split LedgerOne differently." This is normal learning.
- **Reckless and deliberate:** "No time to do it properly", with no plan to fix it. An example is services sharing the payments database to meet a launch date.
- **Reckless and inadvertent:** the team did not know better. An example is the second payment service, built without checking the catalogue.

This is the register you would introduce, filled in:

```markdown
## NexaCorp technical debt register (top items)

| ID | Item | Capability | Quadrant | Interest (ongoing cost or risk) | Fix estimate | Decision | Owner | Review |
|---|---|---|---|---|---|---|---|---|
| TD-01 | Two payment services | Premium collection | Reckless, inadvertent | Double PCI scope, double on-call, ~£20K a month run (illustrative) | 2 quarters | Fix: consolidation wave 1 | Sandeep | Monthly |
| TD-02 | Services share the payments database | Payments | Reckless, deliberate | Every schema change needs 4 teams; 2 incidents last quarter | 1 quarter | Fix with consolidation | Payments lead | Monthly |
| TD-03 | Manual PCI evidence collection | Risk and compliance | Reckless, deliberate | ~6 engineer-weeks per audit | 6 weeks | Fix: policy and Defender for Cloud evidence | Sanjay's team | Quarterly |
| TD-04 | Single-region ledger | Payments | Prudent, deliberate | Low today; blocks EU active-active | 2–3 quarters | Accept until EU trigger (ADR-014) | Enterprise architect | Quarterly |
| TD-05 | Quote API without caching | Quote and buy | Reckless, inadvertent | Major driver of cost per quote | 2 weeks | Fix now | Pricing team | Done |
```

> 🔗 **Deep dive:** for a plan for technical debt and modernisation at the level of one service, see [Services · Interview, principal · Q43](#services-interview-principal/h-q43-what-s-your-strategy-for-tech-debt-and-a-modernisation-roadmap). The governance side is in [Chapter 7](#ea-governance).

**What great candidates add:**
- Talk about **interest** (what the debt costs each month), not principal (the size of the fix). Senior leaders pay to fix debt that costs money, slows delivery or creates risk every month.
- Keep **two levels**. A team's own debt stays in the team's work list. Only debt that crosses teams, or has high interest, goes into the company register.
- Give a clear **share of time** (for example 10–20% of each team's time), plus separate money for big items like TD-01.

**Red flags:**
- Using "tech debt" to mean "code I don't like".
- A register with 400 items and no decisions.
- Asking for a "tech debt sprint" with no measured result.

**Interviewer / CTO follow-up:** *How do you get Seema to fund debt repayment?*

**Answer:** Put the interest into her language. That means running cost (£ a month), delay (weeks of extra lead time on a revenue feature) and risk (audit findings, chance of incidents). TD-01 and TD-03 together make a clear business case: lower running cost, a cheaper audit and a smaller PCI scope.

Do not mention cyclomatic complexity (a code complexity score). See [Chapter 10](#ea-exec-communication).

**Interviewer / CTO follow-up:** *Is all reckless debt bad?*

**Answer:** You should always learn from it, but it is not always worth paying back. If the system will be retired in two quarters, living with the debt may be cheapest. The register has an "Accept" decision for this, with a review date.

---

### Q38. What does an enterprise architect need to know about GDPR, SOC 2 and PCI DSS scope?

> **The idea:** You are not the lawyer or the auditor. Your job is to design so that rules are easy to meet and prove.

**Short answer:** Enough to design so that compliance is **built in and cheap to prove**.

- **GDPR** (and UK GDPR) is the law for personal data. It covers a legal reason to use it, keeping only what you need, and the rights of the person. It also covers security, reporting breaches (leaks) and sending data to other countries.
- **SOC 2** is an auditor's report against the AICPA Trust Services Criteria. Type II covers how the controls worked over a period of time.
- **PCI DSS** (currently v4.0.1) applies to the **cardholder data environment** and everything connected to it. The requirements that had a future date are in force from 31 March 2025. The architect's strongest tool is to **reduce scope** (make that area smaller).

**Full answer:**

In month 6, NexaCorp had its first SOC 2 audit and a surprise about PCI scope. Because both payment services and several shared parts touched card data, about a third of all systems were in scope. This is what each rule set means for architecture:

| Regime | What it is | Architecture implications at NexaCorp |
|---|---|---|
| **GDPR / UK GDPR** | Law about using personal data in the EU and UK | A list of data and how sensitive it is; keep only what you need; rules for how long to keep it; be able to find and delete a person's data; DPIAs (risk assessments) for high-risk use; find breaches in time for the 72-hour report to the supervisory authority (data regulator); care when data leaves the UK and EU |
| **SOC 2** | Independent check of controls against Trust Services Criteria (security, plus optionally availability, processing integrity, confidentiality, privacy) | Controls must be designed **and proven with evidence**: access reviews, change management, logging, handling incidents. Collect evidence automatically where you can |
| **PCI DSS v4.0.1** | Card industry standard for anyone who stores, processes or sends card data | Make the cardholder data environment as small as possible; separate it; tokenise (replace card numbers with safe codes); avoid storing card data at all where possible |

This is the PCI scope reduction you would design:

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

You can use a payment provider's hosted fields (input boxes run by the provider). Or you can use a redirect (sending the customer to the provider's page). Then NexaCorp's systems handle **tokens** instead of card numbers. This can make the assessment scope much smaller.

The exact self-assessment questionnaire or type of assessment depends on how you connect and on your acquirer (the bank that processes your card payments). So confirm with a qualified assessor.

> 🔗 **Deep dive:** for choices about where data is stored, which help with GDPR transfer rules, see [System Design · Ch 11 · Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty). For deleting personal data from an event log, see [Messaging · Ch 5 · GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world).

**What great candidates add:**
- **Compliance by design:** if the paved road and landing zones carry the controls, evidence becomes a report, not a project.
- Map each control once and reuse it. Many SOC 2, ISO/IEC 27001:2022 and PCI controls overlap.
- The architect is not the lawyer. Know enough to ask the right question, and involve Sanjay, the DPO (data protection officer) and the legal team early.

**Red flags:**
- "We're compliant because we're on Azure." The shared responsibility model (Azure does part, you do part) says this is not true.
- Storing card numbers "just in case".
- Treating SOC 2 as a certificate that you "pass" once.

**Interviewer / CTO follow-up:** *A team wants to log full request bodies for debugging in the payments service. What do you say?*

**Answer:** No, for anything that may contain card data or personal data you do not need. People often forget that logs are part of PCI and GDPR scope.

I offer logs with a fixed structure and hidden fields, and correlation IDs (one ID that follows a request). I also offer debug logging that is switched on by a flag and kept for a short time, with Sanjay's agreement.

**Interviewer / CTO follow-up:** *How do you make the next SOC 2 audit cheaper?*

**Answer:** Replace manual evidence with automatic evidence. Use Azure Policy compliance reports and the regulatory compliance dashboard in Defender for Cloud. Use access reviews in Microsoft Entra, and change history from pull requests and pipelines. NexaCorp's goal was to cut audit preparation from six engineer-weeks to less than one (illustrative). See [Chapter 7](#ea-governance).

**Interviewer / CTO follow-up:** *Does the EU AI Act affect NexaCorp?*

**Answer:** Possibly, depending on the use. The Act's high-risk list includes risk assessment and pricing for individual people in life and health insurance, and judging whether a person can repay credit. NexaCorp's cover for small businesses may not be in those.

That needs a legal review, and duties about transparency and general-purpose AI can still apply. The Act entered into force on 1 August 2024, with duties starting in stages. In 2026, the Digital Omnibus (Regulation (EU) 2026/1744) moved the high-risk deadlines to December 2027 and August 2028. So check EUR-Lex for later changes. This leads to Q39.

---

### Q39. What are the basics of data and AI governance an enterprise architect should put in place?

> **The idea:** Start with who owns each dataset and how sensitive it is. The other rules build on those two facts.

**Short answer:** Start with **ownership and classification** (how sensitive each data set is). Every important data set has a named owner, a class and a place in a catalogue. Then add:

- **policies** that follow the class (access, how long to keep it, where it is stored, DLP);
- a **register of AI use cases** with risk levels;
- **guardrails** on how AI systems use data and models.

(DLP means data loss prevention: stopping sensitive data from leaking.) For structure, use frameworks such as ISO/IEC 42001 and the NIST AI RMF. To make it work in practice, use tools such as Microsoft Purview for labels and DLP, and the OneLake catalog.

**Full answer:**

In month 7, teams at NexaCorp were starting AI pilots with customer data. Nobody owned the data, and the EU AI Act was coming. This is the minimum governance you would set up:

| Layer | What it means | NexaCorp implementation |
|---|---|---|
| **Ownership** | Every data domain (area) has a business owner and a technical steward (caretaker) | A data owner for each L1 capability (payments data: Sandeep's area; claims data: the claims lead) |
| **Inventory and catalogue** | Know what data exists and where | A catalogue (OneLake catalog in Fabric, Unity Catalog in Databricks), plus scans of Azure SQL and storage |
| **Classification** | Public, internal, confidential, restricted; flags for personal and special-category data | Purview sensitivity labels and classifications |
| **Policy** | Access, keeping time, location and DLP for each class | Entra groups for access, retention rules, Purview DLP, Azure Policy for region |
| **AI use case register** | Every AI use case written down with purpose, data, model, risk level and owner | A simple register checked by Nisha, Sanjay and you |
| **AI guardrails** | Approved models and endpoints, a gateway (one controlled entry point), logging, testing, human checks where needed | Approved model list; an AI gateway; testing before go-live |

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

"Who owns the claims data?" asks the interviewer.

"The data team," says the candidate.

"They store it. Who decides who may see it?"

The candidate needs a moment. "The claims lead. So that's the name I should write down."

Useful frameworks to name:

- **ISO/IEC 42001**, a standard for a management system for AI;
- the **NIST AI RMF** (risk management framework), with core functions Govern, Map, Measure and Manage;
- the risk categories of the **EU AI Act**.

One dated fact helps here. On 12 November 2026, Microsoft announced that the catalogue part of Purview (Unified Catalog and Data Map) will retire in November 2027. Labels and DLP stay. So don't propose a new Purview catalogue.

> 🔗 **Deep dive:** for responsible AI controls inside an AI application, see [Azure AI · Production-ready · Responsible AI: build it in, don't bolt it on](#azure-production/h-5-responsible-ai-build-it-in-don-t-bolt-it-on). For a company AI gateway, see [Agentic SDLC · Ch 9 · APIM as the AI gateway](#agentic-enterprise/h-apim-as-the-ai-gateway). Models for owning data platforms, including data mesh (each business area owns its data), are discussed in [Services · Interview, principal · Q46](#services-interview-principal/h-q46-how-do-you-separate-analytics-from-operational-data-would-you-use-a-data-mesh). The full chapters are [Chapter 8](#ea-data) for data and [Chapter 9](#ea-ai) for AI.

**What great candidates add:**
- Governance must make the **safe way the easy way**. A ready-made AI pattern on the paved road, with approved models, logging and testing, lets teams start building in days.
- **Data ownership is a business role**, not an IT role. Owners decide who gets access. IT sets it up.
- Match the effort to the risk: a low-risk internal summary tool should not go through the same process as a pricing model.

**Red flags:**
- Banning AI completely. This pushes it into shadow IT.
- Treating data governance as a catalogue project with no owners.
- Stating exact EU AI Act deadlines without checking the current position.

**Interviewer / CTO follow-up:** *A team already has a pilot using real customer data in an unapproved tool. What do you do this week?*

**Answer:** Limit the damage without punishing anyone. Stop new data going in. Work with Sanjay to find out what was shared and whether we must report it.

Then move the use case to the approved pattern quickly, so the team does not lose speed. Then ask why they went around the process. Usually the approved way did not exist yet.

**Interviewer / CTO follow-up:** *Who owns the AI use case register?*

**Answer:** Nisha, as Head of Data, runs it. Sanjay shares ownership of the risk levels. I make sure it links to the capability map and the architecture forum. Each use case has a business owner who is responsible for its results.

---

## Proving progress

### Q40. How do you measure modernisation progress, and report it to executives?

> **The idea:** Being busy is not progress. Show what has moved, what has been switched off and what improved.

**Short answer:** Measure **results and movement**, not activity. Follow:

- capabilities and traffic moved to the new design;
- old things switched off (applications, databases, cost);
- delivery speed (DORA metrics) in modernised areas;
- unit cost;
- risks closed.

Report a one-page scorecard every quarter with trends, and always link progress to the business case that paid for it.

**Full answer:**

This is the NexaCorp modernisation scorecard as Vikram and Seema would see it in quarter 4:

| Measure | Baseline (month 4) | Quarter 4 (illustrative) | Target (year 2) | Why it matters |
|---|---|---|---|---|
| Payment traffic on the single payment service | 55% | 92% | 100% | The merge is real |
| Payment services in production | 14 | 6 | 4 | Fewer moving parts, smaller PCI scope |
| LedgerOne capabilities strangled (replaced) | 0 of 6 | 2 of 6 | 6 of 6 | Progress through the long middle |
| Database engines | 8 | 5 | 3 | Security and hiring |
| Front-end frameworks | 5 | 3 | 2 | Hiring and consistent design |
| Change lead time, payments | 3 weeks | 4 days | Under 2 days | Speed for Divya |
| Cost per payment transaction | 100 (index) | 74 | 60 | Seema's number |
| Legacy run cost retired | £0 | £35K a month | £90K a month | Pays for the programme |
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

How you would report it:

1. **One page, with three sentences at the top.** "Payments consolidation is 92% done and on track. Cost per transaction is down 26%. LedgerOne is a third strangled, one quarter behind plan because of data migration, with a recovery plan."
2. **Trends, not single moments.** Each measure has a sparkline (tiny trend line) or an arrow.
3. **Leading and lagging.** Traffic moved and fitness functions are leading (early) signs. Cost retired and audit cost are lagging (later) results. Show both, or senior leaders lose patience in the long middle.
4. **Honest red.** Show anything behind plan, with the cause and the decision needed.

**What great candidates add:**
- Agree the measures **when the programme gets its money**, so nobody changes the meaning of success later.
- Watch for **vanity metrics** (numbers that look good but mean little): "services migrated" can go up while nothing is switched off.
- **Switching off** is the most trusted sign: a system is off, and its cost has gone from the bill.

**Red flags:**
- Reporting story points, lines of code or "% complete" guesses.
- A board dashboard with 20 measures.
- No link between the scorecard and the first business case.

**Interviewer / CTO follow-up:** *Traffic moved is high, but cost hasn't dropped. Why, and what do you do?*

**Answer:** This is the usual long middle effect: the old systems are still running. I check whether the old system is really switched off or only empty of traffic. I check whether we still pay for its reservations and licences, and whether the new platform is the right size.

I make switch-off dates main milestones, and report "cost retired" separately from "traffic moved".

**Interviewer / CTO follow-up:** *Rajesh asks: "Are we done yet?" What's your answer?*

**Answer:** "For payments, nearly: one service, smaller PCI scope, faster changes, and the cost is leaving the bill. For LedgerOne, a third of the way, finishing in year 2. Modernisation never fully ends, but this programme does, and here's the date we switch LedgerOne off."

**Interviewer / CTO follow-up:** *What's the single measure you'd keep if you could only keep one?*

**Answer:** Cost per payment transaction, with a second check on change lead time. It only moves if the architecture became simpler and more efficient. The CFO and the board already understand it. But never report it alone: if unit cost falls while lead time rises, you have traded speed for savings.

---

## Where to go next

| If you want to… | Go to |
|---|---|
| Look again at the basics: TOGAF, capability maps, ADRs and governance | [Tier 1](#ea-interview-tier1) |
| Practise cases with senior leaders at CTO level | [Tier 3](#ea-interview-tier3) |
| Revise every method on one page | [The cheat sheet](#ea-cheatsheet) |
| Copy the TCO, scorecard, exit plan, roadmap and debt register templates | [The template library](#ea-templates) |
| Read the full chapters behind these answers | [Chapter 4](#ea-build-buy), [Chapter 5](#ea-tech-strategy), [Chapter 6](#ea-finops), [Chapter 7](#ea-governance), [Chapter 8](#ea-data), [Chapter 9](#ea-ai) |

> **Mini-challenge:** Seema gives you two minutes. Using only measures from this page, explain why merging the payment services is worth paying for.

<details><summary>Answer</summary>

"Today one capability, Premium collection, is served by two services. That doubles our PCI scope, our on-call work and part of our Azure bill, and 18% of new customers leave at the payment step. Merging them takes two quarters. It cuts cost per payment transaction by about a quarter (illustrative). It reduces PCI in-scope subscriptions from 11 to 4, and lets product release payment changes in days instead of weeks. We'll report traffic moved and cost retired every month, and the second service is switched off in quarter 4."

</details>

## Summary

- Make cloud cost visible and owned, then reduce it.
- Build what makes you different, and count the full cost of every option.
- A radar and a paved road turn strategy into daily choices.
- Modernise in steps, matching the change to the value.
- Report results to leaders, not activity.

## Sources

- FinOps Foundation, the FinOps Framework (finops.org), including the 2025 framework update with Scopes, and the FOCUS specification (focus.finops.org).
- Microsoft Learn: Cost Management (exports, cost allocation, tag inheritance), Azure Reservations, Azure savings plans for compute, Azure Hybrid Benefit, Azure Advisor, the FinOps toolkit and FinOps hubs.
- Microsoft Learn: Cloud Adoption Framework (landing zones, migration strategies, governance), Azure Landing Zones, Azure Policy, Microsoft Defender for Cloud, Microsoft Purview, Well-Architected Framework (cost optimisation pillar).
- Simon Wardley, *Wardley Maps* (published openly online).
- Thoughtworks Technology Radar, and Zalando's open-source tech radar tooling.
- Gartner's TIME model for application portfolio management (described in general) and the "Rs" of migration as made popular by Gartner and AWS.
- Martin Fowler, "Technical Debt Quadrant" (martinfowler.com, 2009).
- PCI Security Standards Council, PCI DSS v4.0.1; AICPA Trust Services Criteria (SOC 2). EU GDPR and UK GDPR; ISO/IEC 27001:2022; ISO/IEC 42001:2023. NIST AI Risk Management Framework; the EU AI Act (Regulation (EU) 2024/1689). Check the current legal status for timelines.
- DORA research (dora.dev) and Forsgren, Humble and Kim, *Accelerate*.
