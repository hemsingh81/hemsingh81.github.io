---
title: Chapter 6 · FinOps and cloud economics on Azure
track: Enterprise Architecture
date: 2026-12-02
summary: NexaCorp's Azure bill reached £400K a month and grew three times faster than revenue. You and a new FinOps lead turned a bill nobody could read into cost per policy, per payment and per customer. Then tags, showback, commitments and design changes slowed the growth without slowing teams down.
---

"Which feature would you turn off?" Ask that in a meeting about the cloud bill, and listen how quiet the room gets. Everybody knows the total. Nobody knows what one payment costs. After this page you can answer: you give every cost an owner, you work out the price of one piece, and you know what to cut first and what to leave alone.

## Learning objectives

After reading this page, you'll be able to:

- Explain the Inform, Optimize and Operate loop.
- Calculate a unit cost that leaders understand.
- Allocate costs with structure and tags.
- Choose between showback and chargeback.
- Decide when to buy commitment discounts.

## In short

**FinOps** is not "the cloud police". It is a habit. It makes cloud spend **visible, owned and linked to business value**. Then engineers, finance and product can make choices together, quickly.

The FinOps Foundation describes it as a loop with three phases:

- **Inform:** see the spend and who owns it.
- **Optimize:** make it cheaper for the same value.
- **Operate:** make good behaviour a routine.

> **Related tracks:** [Azure Infrastructure: Ch 8 · Cloud economics and cost optimisation architecture](#az-cost). Also see [Data Engineering: Ch 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance) and [LLMOps and AI Evaluation: Ch 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops).

The most important idea in this chapter is **unit economics** (the cost of one unit of business, such as one payment). "£400K a month" means nothing to anyone. "5.2p per payment, up from 3.9p six months ago" starts a real conversation. You will learn how to:

- get there with a tagging standard (rules for labels on resources);
- put billing data into one format with **FOCUS**;
- split shared costs without fights between teams;
- send **budgets, forecasts and anomaly alerts** (warnings about unusual spend) to the right person;
- buy **Reservations and savings plans** (discounts for promising to use something) without locking your design in place;
- use the design changes that really lower the bill: right-sizing, autoscale, storage tiers, egress (data sent out), log ingestion, idle dev/test, and AI tokens.

On Azure, you do all of this with these tools: **Cost Management + Billing** and the open-source **FinOps toolkit** with **FinOps hubs**. You also use **Azure Advisor**, **Azure Policy** and the commitment tools.

> **Aha!** FinOps does not try to spend less. It tries to spend **on purpose**. A bill that doubles because payments doubled is good news. A bill that doubles while payments grow 20% is the crisis.

## Words you need

| Word | Simple meaning |
|---|---|
| FinOps | Making cloud cost visible, owned and linked to value |
| Unit cost | The cost of one useful thing, such as one payment |
| Tag | A label on a cloud resource, such as `owner` |
| Allocation | Splitting the bill to the teams that caused the cost |
| Showback | Showing a team its costs, with no budget change |
| Chargeback | Moving the cost into the team's own budget |
| FOCUS | One shared format for cloud and SaaS bills |
| Amortised | Spread over the months it covers |
| Reservation | A discount for promising to use one type of resource |
| Savings plan | A discount for promising a fixed spend each hour |
| Utilisation | How much of what you bought you really use |
| Coverage | How much of your steady usage gets a discount |
| Right-sizing | Making a resource the size it really needs to be |
| Anomaly | A sudden, unexpected change in spend |
| Egress | Data sent out of Azure or between regions |

## The organisational crisis

It starts on a train, with an email that has one chart and three sentences.

### Month 5, Monday 07:52: the email with one chart

It is month 5 of your time as NexaCorp's principal enterprise architect. Your capability map from [Chapter 2](#ea-capabilities) is on the wall. Teams are at last writing ADRs (decision records) from [Chapter 3](#ea-adr-rfc). The radar from [Chapter 5](#ea-tech-strategy) has put three of the five front-end frameworks on **Hold**. You are starting to feel useful.

You are on the 07:40 train, reading the radar comments on your phone. Then an email arrives. **Seema**, the CFO, sends it to you, to **Vikram** (CTO) and to all engineering leaders. It has one chart and three sentences.

Two lines, side by side. Revenue grew **14%** over the last two quarters. The Azure bill grew **42%**, from about £282K a month to **£400K**.

> "Cloud cost is growing three times faster than revenue. At this rate it passes our gross margin target by quarter 3. Which feature is burning the money? I'd like an answer this week, not a project."

### Monday 11:00: the meeting where everyone points somewhere else

Vikram calls a meeting. You hear the usual set of explanations:

- **Sandeep** (VP Engineering, Commerce): "Payments volume is up. Of course compute went up."
- **Divya** (VP Product): "We were told the cloud would be cheaper. Product didn't choose any of these servers."
- **Ritu** (Head of Platform Engineering): "Half of it is in shared AKS clusters and the Log Analytics workspace. Those are 'platform', but platform doesn't create the load. Teams do."
- **Amit** (engineering manager): "My team's payment service is small. Look at Sandeep's."

Seema listens for twenty minutes. Then she asks the only question that matters.

> "If I gave you £100K a month back today, which feature would you turn off?"

Silence. Nobody can answer, because **nobody can connect a pound on the bill to a feature, a team or a customer**.

### Week 1: what you found in the bill

You spend three evenings with the Cost Management export and a spreadsheet. Here is the summary, as you would show it to Seema. All figures are for one month and are **illustrative** to the story.

| Finding | Size | Why it matters |
|---|---|---|
| Spend with no `owner` or `capability` tag | **38%** (about £152K) | You cannot ask anyone about it |
| Non-production environments running 24/7 | 11 environments, about £61K | People use them about 55 hours a week |
| Log Analytics ingestion (log data sent in) | about £47K | One logger in the payments area logs at debug level (very detailed). It sends more data than all other services together. |
| Two payment services, each with its own Cosmos DB provisioned throughput (paid capacity), Redis and AKS node pool | about £39K combined | The duplication from [Chapter 2](#ea-capabilities) now has a price |
| Cross-region traffic: a read replica (copy) in a second region that nothing reads in normal hours | about £9K | Someone added it "for DR" (disaster recovery). No RPO (how much data you may lose) was behind it. |
| Reservations bought two years ago for VM sizes that are now retired | utilisation (share used) **41%** | You pay for seats that nobody uses |
| Three AI pilots (trials) calling large models from notebooks | about £14K and growing 30% a month | No budgets, no owner, no limit |

"Eleven test environments, and they run all night?" says Vikram. "Switch them off. Today."

"Which of them does somebody need for tomorrow's release?" you ask.

Vikram doesn't know. You don't know either, and that is the real finding of week 1.

> **Watch out!** In week 1 you will want to start deleting things. Don't. The first delete that breaks something in production will cost you trust, and you need it for the next twelve months. Make spend **visible** first, then **owned**, then **cheaper**.

### Week 2: Anita joins

Vikram had already approved a FinOps lead role. **Anita** starts on Monday of week 2. She has run a FinOps practice before. She reads your spreadsheet in ten minutes. Then she says the sentence that sets up this chapter:

> "You don't have a cost problem yet. You have a **visibility** problem, then an **ownership** problem, and only then a cost problem. If we fix them in the wrong order, we'll cut the wrong things."

She also says, kindly, that she does not want to report only to Finance or only to Platform. "I need to sit between them. If I'm Finance's person, engineers will hide things from me. If I'm Platform's person, Finance won't trust my numbers."

Vikram agrees. Anita reports to him, with a dotted line (a second, weaker reporting line) to Seema. You become her architecture partner. She owns the **practice**. You own the **design decisions** that treat cost as a main quality goal, next to security and reliability.

## The framework in plain English

We start with a house, not with the cloud. Then come the two hard questions: who owns what, and how do you share the rest fairly?

### FinOps is a household budget for a house where everyone has a credit card

**In plain English:** FinOps is a routine. It shows everyone who spends cloud money what they spent and what it bought. Then engineering, finance and product decide together what is worth paying for.

Imagine a large shared house. Twenty-two housemates each have a credit card. All the cards use **one** shared account.

Only the person who pays at the end of the month sees the statement. Some housemates leave the heating on all day. One has six streaming services.

Another buys food in large amounts to save money, and half of it goes bad.

You could fix this in three ways:

1. **Take away everyone's card.** Spending stops, and so does life in the house. This is the old data-centre buying model: a 6-week purchase order for one server.
2. **Shout at the end of the month.** Nobody knows what they did wrong, so nothing changes.
3. **Show everyone their own spending every week.** Agree what "good value" means. Buy shared things (electricity, broadband) on a cheaper long-term contract.

Option 3 is FinOps. The great power of the cloud is that **every engineer can spend money in seconds**.

"So everybody keeps the card?" asks Seema. "Even now?"

"Everybody keeps it," says Anita. "But from today they all see the statement every week. Until now, only you saw it, and only at the end of the month."

But housemates mostly spend on themselves. Engineers mostly spend on shared customers. One team's spending can be the reason another team's costs go down. So FinOps must judge spend by the value it creates for the whole company, not by who held the card.

The FinOps Foundation puts this in a small set of **principles**. In other words (check finops.org for the current wording):

- **Teams need to work together.** Finance, engineering, product and procurement (the buying team) use the same numbers, almost in real time.
- **Business value drives technology decisions.** Unit economics and value matter more than raw totals.
- **Everyone owns their technology usage.** The teams that create the spend answer for it.
- **FinOps data should be easy to get, timely and correct.** Cost data arrives fast enough to change a decision.
- **FinOps should be enabled centrally.** A central team sets standards, tools and commitments. Teams own their usage.
- **Use the variable cost model of the cloud.** Scale down, turn off, and use commitments where usage is steady.

> **Aha!** Look at the split in the last two principles. Making the **rate** (price per unit) better is usually a central job, because it adds up usage across the company. This covers discounts and commitments. Making **usage** better is usually a team job, because only the team knows what its workload needs. This covers right-sizing, turning things off and design. For example, Anita can buy a discount for the whole company. But she can't know whether a database is too big. The team that built it can.

> **Boundary check:** FinOps changes behaviour only where people can change their spend. A contract or a regulator may fix a cost, such as keeping documents for seven years. Showing it to a team informs them but saves nothing. Spend your effort on costs that someone can really change.

### The lifecycle: Inform, Optimize, Operate

**In plain English:** first see where the money goes and who owns it. Then make it cheaper for the same value. Then build routines so it stays that way. Then start again.

FinOps is not a one-time project. It is a loop. Every team goes round it all the time, at different speeds for different problems.

**The everyday example:** looking after a garden. You walk round and see what is growing (inform). You pull weeds and cut plants back (optimize). You cover the soil and set a watering timer so weeds do not win next month (operate). If you skip the last step, you weed the same place every weekend.

```mermaid
flowchart LR
  subgraph inform["Inform"]
    I1["Allocate every pound<br/>to an owner"]
    I2["Show unit costs<br/>and trends"]
    I3["Forecast and budget"]
  end
  subgraph optimize["Optimize"]
    O1["Right-size and<br/>turn off idle"]
    O2["Fix architecture<br/>cost hot spots"]
    O3["Buy commitments<br/>for steady usage"]
  end
  subgraph operate["Operate"]
    P1["Policies and<br/>guardrails"]
    P2["Monthly review<br/>and KPIs"]
    P3["Anomaly response<br/>runbook"]
  end
  I1 --> I2 --> I3 --> O1
  O1 --> O2 --> O3 --> P1
  P1 --> P2 --> P3 --> I1
```

| Phase | The question it answers | NexaCorp's first move |
|---|---|---|
| **Inform** | "Where does the money go, and who owns it?" | A tagging standard, tag inheritance and a showback report by capability |
| **Optimize** | "Can we get the same value for less?" | Shut down non-prod overnight, fix the debug logger, re-plan the Reservations |
| **Operate** | "How do we keep it this way without heroics?" | Azure Policy for tags, a monthly FinOps review, and an anomaly runbook |

> **Watch out!** Teams often get stuck in **Optimize**. They run a cost-cutting sprint, save a lot and feel good. Six months later the bill is back where it was. For example, somebody starts a test machine "only for the weekend", and in spring it still runs. Without **Operate**, every saving fades. The loop matters more than any single cut.

#### Worked example: one trip round the loop

Here is the payments debug logger going round the loop once:

| Phase | What happened | Evidence |
|---|---|---|
| Inform | Splitting log ingestion by team shows that payments sends £31K of the £47K log bill | Measured GB per team |
| Optimize | The payments team lowers the log level and moves high-volume tables to a cheaper plan | About £28K a month saved |
| Operate | The release checklist gets a log-level check, and an anomaly alert watches ingestion | The release 2.41 incident is caught the same day |

The third row makes the second row last. Without it, the next noisy logger costs another month of surprise.

> **Boundary check:** the loop does not always go in order. A runaway AI pilot needs a spending limit (operate) before anyone has finished splitting its cost (inform). Use the loop to check that you covered all three. Do not treat it as a fixed sequence of stages.

### The 2025 framework: Scopes, Domains and Capabilities

**In plain English:** the FinOps Foundation's framework is a checklist of what a FinOps practice can do. The 2025 version adds Scopes. So the same habits cover SaaS (software you rent online), licences, data centres and AI, not just the cloud bill.

In March 2025 the FinOps Foundation approved a new version of its framework. The biggest change is a new core part called **Scopes**.

A **Scope** is one slice of technology spend that you apply FinOps to. The framework's examples include public cloud, SaaS, data centre and licensing. Many people also add AI spend. Check finops.org for the current list.

"NotifyHub isn't in Azure," says Divya. "Why is it on your list?"

"Because we pay for it, and nobody looks at it," says Anita. "Four teams have four contracts, and the prices are different."

That is the whole idea of a Scope. FinOps started with cloud bills. The same discipline also works for your NotifyHub subscription, your AuthPilot per-user licence and your LedgerOne data-centre racks.

**Domains** describe the **business results** of a FinOps practice. Each domain groups a set of **Capabilities** (the real things a practice does). Broadly, the domains cover:

- understanding usage and cost;
- quantifying business value;
- optimising usage and cost;
- managing the FinOps practice itself.

The exact domain and capability names have changed between versions. So check the current framework instead of learning a list by heart.

**The everyday example:** a gym training plan. It lists everything you could train, grouped by goal. Nobody does every exercise every week.

You pick what your body needs now. But a gym plan is only yours. A FinOps framework gives everybody the same words.

Its value is that Seema and the platform team mean the same thing by "allocation" (splitting costs to owners).

```mermaid
mindmap
  root((FinOps at NexaCorp))
    Scopes
      Azure public cloud
      SaaS like NotifyHub and AuthPilot
      LedgerOne data centre
      AI model usage
    Understand usage and cost
      Ingest billing data
      Allocate to owners
      Report and analyse
      Detect anomalies
    Quantify business value
      Unit economics
      Budgets and forecasts
      Benchmarking
    Optimise usage and cost
      Architect for cost
      Right-size workloads
      Commitment discounts
      Licensing
    Manage the practice
      Operating model
      Education
      Policy and governance
      Tool integration
```

> **Aha!** Scopes solve a real company problem. Your SaaS bill is often **as big as** your cloud bill, and nobody watches it. At NexaCorp, Anita found that NotifyHub and AuthPilot together cost about a third of the Azure bill.

> **Boundary check:** a new Scope needs its own data source before it needs a process. SaaS bills rarely have tags or usage detail. So start with an owner and a renewal date for each contract. Add unit costs only where the supplier gives you usage data.

### Personas: who owns what

**In plain English:** FinOps works when each group owns one clear part of the money. Finance owns budgets. Teams own their usage. A central lead owns the data and the commitments. Leadership owns the trade-offs.

**The everyday example:** a restaurant. The owner sets the budget. The head chef decides portion sizes and suppliers. Each cook controls waste at their own station. The accountant checks the books. If the accountant starts choosing the fish, dinner is late.

FinOps fails when "everyone is responsible", because that means nobody is. The FinOps Foundation describes core **personas** (role types), such as engineering, finance, product, leadership, procurement and the FinOps practitioner. Here is how NexaCorp assigned them.

| Persona | NexaCorp person | Owns | Does NOT own |
|---|---|---|---|
| Leadership | **Rajesh** (CEO), **Vikram** | The target for cloud cost as a % of revenue; trade-offs between speed and cost | Single resource decisions |
| Finance | **Seema** | Budgets, forecasts, how commitments appear in the accounts, chargeback (billing teams) policy | Choosing VM sizes |
| FinOps practitioner | **Anita** | Data, reports, standards, the set of commitments, the monthly review | Teams' usage (she advises, they decide) |
| Architecture | **You** | Cost as a quality goal; cost sections in ADRs; reference architectures with cost savings built in | Day-to-day savings work |
| Platform | **Ritu** | Shared platform cost, splitting shared costs, tag inheritance, Azure Policy | Teams' application spend |
| Product | **Divya** | Unit cost targets per product; deciding if a feature is worth its cost | Infrastructure choices |
| Engineering | **Sandeep**, **Amit** and the 22 team leads | Their own usage, right-sizing, design fixes, acting on anomalies | Price talks with suppliers |
| Procurement | a procurement manager | Contracts with Microsoft and SaaS suppliers | Usage |

> **Ivory tower alert:** Do not let the FinOps lead or the architect start **approving** every new resource. Then you have rebuilt the 9-week architecture review queue from [Chapter 1](#ea-what-is), only with money. FinOps sets **guardrails (safe limits) and visibility**. Teams keep the right to spend inside them.

> **Boundary check:** a persona table settles who decides, not who does the work. Anita can advise the payments team to right-size Cosmos DB throughput. If the team has no time in its sprint, nothing happens. Cost work needs a place in the team's own backlog (work list), agreed with their VP.

**Edge cases and exceptions:**

- **Spend nobody claims.** The owner of a subscription may have left. By default, it goes to the platform team's budget. They have 30 days to find a real owner or shut it down. A default stops ownerless resources from piling up.
- **Two personas in one person.** At a smaller company, the platform lead is often the FinOps practitioner too. That is fine, as long as someone outside platform checks how shared cost is split.

> **Mini-challenge:** Divya wants to launch a feature that will add about 0.3p to the cost per payment. Sandeep's team says it is too expensive. Using the persona table, who decides?

<details><summary>Answer</summary>

Divya, as Product. The table gives Product the decision on whether a feature is worth its cost. Sandeep's team owns how efficiently it is built.

So their job is to give her an honest unit cost and any cheaper design. The trade-off may be big enough to move the company's cloud cost target. Then it goes to leadership: Vikram, or Rajesh.

</details>

### FOCUS: one language for every bill

**In plain English:** FOCUS is a shared format for cloud and SaaS bills. All suppliers' data then uses the same columns with the same meanings. So you can add it up, compare it and split it with one set of reports.

In the past, every cloud and SaaS supplier made its own billing format. Column names, cost definitions and discount rules were all different. A FinOps team spent most of its time translating.

**FOCUS** (the FinOps Open Cost and Usage Specification) fixes that. Think of it as a **universal plug adapter**. The socket may be Azure, another cloud or a SaaS supplier. The plug on your side is always the same.

But an adapter changes the shape, not the voltage. FOCUS makes column names and meanings the same. But each supplier still decides what it reports, so two suppliers' figures can still differ in detail.

FOCUS has had several ratified (officially approved) versions. v1.5 was released in December 2026. Exports are often behind the newest one. Microsoft, AWS, Google Cloud and Oracle support it, and **Azure Cost Management exports can produce FOCUS-format data**.

The columns that matter most to an architect:

| FOCUS column | Plain English | Why you care |
|---|---|---|
| `BilledCost` | What appears on the bill in that period | Matches what Seema pays |
| `EffectiveCost` | Cost after discounts. Commitment purchases are **amortised** (spread) over the usage they cover. | The fair number to show teams |
| `ListCost` | What it would cost at the public price | Shows how much discounts save |
| `ContractedCost` | Cost at the prices you negotiated | Shows negotiated savings separately |
| `ChargeCategory` | Usage, Purchase, Tax, Credit, Adjustment | Separates buying a Reservation from daily usage |
| `ServiceName`, `ServiceCategory` | What kind of service it is | Group compute, databases, storage, AI |
| `ResourceId`, `ResourceName` | The exact resource | The link back to an owner |
| `SubAccountId` | The Azure subscription | Matches your landing-zone structure |
| `RegionId` | Where it runs | Find unexpected cross-region costs |
| `CommitmentDiscountId` | Which Reservation or savings plan covered this usage | Commitment utilisation and coverage (share of usage covered) |
| `PricingCategory` | Standard, Dynamic (such as spot, cheap spare capacity), Committed | Track how much of your usage gets a discount |
| `Tags` | Your tags, as key-value pairs | The centre of cost allocation |

The column list grows with new versions. Check the specification at focus.finops.org for the version your exports use.

> **Aha!** The difference between **billed** and **effective** cost ends many arguments. Say NexaCorp pays in advance for a 3-year Reservation in month 6. The **billed** cost jumps in month 6. The team that benefits then looks "free" for three years. **Effective** cost spreads the purchase over the months it covers. So each team sees a fair, steady number. Show teams effective cost. Show Seema both.

#### Worked example: billed against effective

An invented case: NexaCorp pays £36K in advance in month 6 for a one-year commitment. It covers the payments baseline (the usage that is always there):

| Month | Billed cost of the commitment | Effective cost shown to payments |
|---|---|---|
| Month 6 | £36K, all at once | £3K |
| Months 7 to 17 | £0 | £3K each month |
| Total over the year | £36K | £36K |

"Your report is wrong," says Seema. "It says £3K for month 6. I paid £36K."

"Both are right," says Anita. "You paid for a whole year on one day. The team uses it one month at a time."

With billed cost, month 6 looks like a crisis and the other eleven months look free. So the £3K is the number that belongs in the team's unit cost.

> **Boundary check:** FOCUS fixes the format, not the allocation. Untagged spend is still untagged in FOCUS columns. A supplier that reports only monthly totals still gives you monthly totals. FOCUS also does not replace your own bill check. Finance still checks billed cost against the invoice.

**Edge cases and exceptions:**

- **Mixed versions.** Exports from different suppliers, or from one supplier over time, may use different FOCUS versions. Fix the version in each export. When it changes, map the columns on purpose.
- **Credits and refunds.** These arrive as their own charge category, sometimes months later. Report them separately. If not, a team's unit cost jumps in the month a credit arrives.

### Unit economics: the number that ends arguments

**In plain English:** divide what a capability costs by how much useful work it did. The result shows if you are getting better or worse at delivering each unit of value, whatever happens to the total.

A total bill can only go up or down. A **unit cost** tells you if the business is getting **more efficient** or less. It is the cost of serving one unit of value: one policy, one payment or one active customer.

**The everyday example:** a car's fuel bill and its miles per gallon. A bigger fuel bill after a month of long trips is fine. A bigger bill for the same school run means something is wrong with the car. Unit cost is the miles per gallon.

To get there, you need a chain: **resources → owners → capabilities → business units of value**. That is the capability map from [Chapter 2](#ea-capabilities), with money added.

```mermaid
flowchart LR
  R["Azure resources<br/>tagged by capability"] --> D["Direct costs<br/>per capability"]
  S["Shared platform<br/>AKS, hub network, logs"] --> A["Allocation rule<br/>proportional to usage"]
  A --> D
  D --> C1["Policy administration<br/>cost per month"]
  D --> C2["Payment processing<br/>cost per month"]
  D --> C3["Customer onboarding<br/>cost per month"]
  B["Business volumes<br/>from the data platform"] --> U["Unit costs"]
  C1 --> U
  C2 --> U
  C3 --> U
  U --> K["Monthly FinOps review<br/>and product decisions"]
```

Anita grouped the £400K by service. This was the first split. The numbers are **illustrative**.

```mermaid
pie showData
  title NexaCorp Azure bill by service type, month 5, £K, illustrative
  "Compute - AKS, App Service, Functions" : 136
  "Databases - Cosmos DB, Azure SQL" : 88
  "Monitoring and log ingestion" : 48
  "Other - security, Key Vault, backup" : 44
  "Storage" : 32
  "Networking and data transfer" : 28
  "AI model usage" : 24
```

A view by service type is a useful start, but it does not answer Seema's question. The next step gives every pound to a **capability**. Then it divides by the business volume.

**Worked example (illustrative numbers):**

| Capability | Monthly cost after allocation | Business unit | Monthly volume | Unit cost | Six months ago |
|---|---|---|---|---|---|
| Payment processing | £162K | payment processed | 3.1 million | **5.2p** per payment | 3.9p (£100K for 2.56 million) |
| Policy administration | £118K | active policy | 412,000 | **28.6p** per policy | 27.9p |
| Customer onboarding and KYC | £46K | new customer onboarded | 3,800 | **£12.11** per onboarding | £11.40 |
| Claims (ClaimFlow integration) | £31K | claim handled | 6,200 | **£5.00** per claim | £4.95 |
| Shared and unallocated | £43K | — | — | — | — |
| **Total** | **£400K** | active SMB customer | 58,000 | **£6.90** per customer | £5.30 |

Now the meaning is clear:

- Payment volume grew **21%**, but payment cost grew **62%**. Cost per payment went from 3.9p to 5.2p, a **33% rise**.
- Policy administration grew about as fast as volume. It is fine.
- The cost per customer rose from £5.30 to £6.90, mostly because of payments.

So which feature burns money? **Payments, and in particular the way it is built.** It has two overlapping services, a debug logger and a database that is bigger than needed. This is the same duplication you found in Chapter 2, now with a price.

> **Aha!** Unit economics turn a finance problem into an **engineering** problem that engineers want to solve. Nobody gets excited about "cut £40K". A payments team gets very excited about "beat 4p per payment by quarter 3".

> 🔗 **Deep dive:** For a step-by-step build of a cost-per-order metric, see [Services · Ch 11 · Scale, reliability and cost — 10. FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters). It shows how to put order volume and cost in one dashboard. This chapter stays at the level of the whole company.

> **Watch out!** Pick unit measures the business already uses. If Seema's board pack talks about "active SMB customers", don't invent "cost per tenant-month". And keep it to **three to five measures**. Twenty unit measures are as hard to read as the raw bill.

> **Mini-challenge:** Next quarter, payment volume grows 10% and the payments team cuts its monthly cost from £162K to £150K. What is the new cost per payment? How would you tell Seema in one sentence?

<details><summary>Answer</summary>

Step 1: new volume = 3.1 million × 1.1 = 3.41 million payments.
Step 2: cost per payment = £150K ÷ 3.41 million ≈ **4.4p**.

So it is down from 5.2p, about 15% lower.

One sentence for Seema: "We processed 10% more payments for 7% less money, so each payment now costs 4.4p instead of 5.2p. We're on track for the 4p target."

</details>

> **Boundary check:** a unit cost is only as fair as the allocation behind it. If the £43K of shared and unallocated spend grows, every capability's unit cost looks better than it is. Publish the unallocated share next to the unit costs. Don't set strict targets until most spend is allocated.

**Edge cases and exceptions:**

- **Volume falls.** Fixed costs are then split over fewer payments. For example, 12 pounds of fixed cost make 4 pounds each for three payments, but 6 pounds each for two. Unit cost goes up even when nobody did anything wrong. When volume drops, show the fixed and variable parts separately.
- **A capability serves several units.** Onboarding serves new customers and also checks existing ones again. Pick the unit the business reports. Mention the other work in a footnote. Do not invent a mixed unit.

### Tagging and cost allocation: walls first, sticky notes second

**In plain English:** decide who pays for each resource mainly by where it lives (which subscription). Use labels only for what the location cannot show. Then agree a fair rule for splitting the things everyone shares.

There are two ways to say who owns a resource on Azure:

- **Structure**: management groups, subscriptions and resource groups. These are **walls**. A resource can be in only one room, and moving it is work.
- **Tags**: key-value labels on resources. These are **sticky notes**. They are flexible and cheap. But they fall off, get spelled wrongly and get forgotten. For example, one person writes `payments` and another writes `payment`, and the report shows two teams.

The mistake is to depend only on sticky notes. This is Anita's rule, which you wrote into an ADR:

> **Allocate by structure where you can, by tags where you must.** Use one application landing zone subscription per product team and environment. It gives you most of the allocation for free. Tags then add the dimensions that structure can't: capability, cost centre, data classification.

(A landing zone is a ready-made, governed place in Azure where a team runs its workloads.) This links FinOps to the landing-zone design in [Chapter 7](#ea-governance). With subscription vending, every team gets its own subscriptions from a template. It is a FinOps tool as much as a governance tool.

NexaCorp has only a few required tags, on purpose:

| Tag | Example | Who sets it | Enforced how |
|---|---|---|---|
| `owner` | `team-payments-core` | The team, in IaC (infrastructure as code) | Azure Policy **deny** (blocks) resource groups without it |
| `capability` | `payment-processing` | The team, from the capability map | Policy **deny** on resource groups; **modify** copies it down to resources |
| `costCenter` | `CC-4120` | Finance's list | Policy **deny**; values from an allowed list |
| `env` | `prod`, `staging`, `dev`, `sandbox` | IaC pipeline | Policy **deny** with allowed values |
| `dataClass` | `public`, `internal`, `confidential`, `pci` | The team, reviewed by security | Policy **audit** (only report) at first, then **deny** |

Five tags. Not twenty-five. Each one answers a question someone really asks.

> **Watch out!** Tags do not work backwards. A tag you add today does not change last month's cost data. Also, **not every Azure resource type or charge carries tags into cost data**. Some charges, such as some marketplace purchases or some shared charges, may arrive untagged. So you need **tag inheritance** in Cost Management. It can copy subscription and resource group tags to the usage records of the resources inside them. For what is left, use **cost allocation rules**. Check the Cost Management docs for which charges support tags.

**Shared costs** are the hard part. NexaCorp shares AKS clusters, a hub network, a Log Analytics workspace and Defender plans. Together they cost about £86K a month. There are common ways to split them:

| Method | How it works | Good for | Trap |
|---|---|---|---|
| **Even split** | Divide equally between the teams that use it | Small, stable shared costs | Small teams pay part of big teams' cost |
| **Proportional** | Split by each team's direct spend, or by a usage measure | Most shared platform costs | Teams that lower their direct spend seem to escape platform cost |
| **Fixed percentages** | An agreed table, reviewed every quarter | Costs nobody can measure fairly | The table gets out of date |
| **Measured usage** | Split by a real usage measure: CPU requests in AKS namespaces, GB of logs sent per team | Large shared platforms you can measure | It takes engineering work to measure |

NexaCorp used **measured usage** for the two biggest shared costs:

- AKS: by CPU and memory requests per namespace (a team's area in the cluster);
- Log Analytics: by GB sent in per team, using a `team` column added in the data collection pipeline.

It used **proportional** for the rest.

#### Worked example: why the split method mattered for logs

Take the £47K log bill and the payments area's share of it, using the figures on this page:

| Method | How the payments share is worked out | Payments sees | What the team learns |
|---|---|---|---|
| Proportional to direct spend | Payments is about 40% of allocated spend (£162K of £400K) | About £19K | "Logs cost us a share, like everyone" |
| Measured usage | GB sent in by the payments team | £31K | "Our debug logger is two-thirds of the company's log bill" |

The proportional split hides the logger inside an average, and other teams quietly pay for it. The measured split points straight at the cause.

> **Aha!** Measuring log data per team was the most useful FinOps change at NexaCorp. The payments team saw that **its** debug logger was £31K of the £47K log bill. They fixed it in two days. Nobody had to ask twice.

> **Boundary check:** structure-first allocation stops working when one subscription is really shared, such as the hub network or a shared AKS cluster. There you need allocation rules and measured usage. Every rule you add is one more thing someone can dispute. Keep the rules few and published.

**Edge cases and exceptions:**

- **A resource moves to another team.** Moving it to another subscription changes the owner cleanly. Editing a tag changes it only from that day on. Last month's data still shows the old owner.
- **Charges that never have tags.** Some marketplace and shared charges arrive untagged. Give them a named owner with a cost allocation rule. Do not leave them "unallocated" for ever.

> **Mini-challenge:** A team asks to add a sixth required tag, `project`, "so we can see the cost of each initiative". What do you ask before you agree?

<details><summary>Answer</summary>

Who will use it, and for what decision? If someone reports cost per project every month and acts on it, it may be worth it. It would probably start as an optional tag. If not, nobody will keep it up to date, and wrong tags are worse than no tags.

Also check if structure already answers the question. If each initiative has its own resource group, you can already see the cost without a new tag.

</details>

### Showback vs chargeback, and the chargeback wars

**In plain English:** showback shows each team its own costs. Chargeback really moves those costs into the team's budget. Start with showback. Use chargeback only when people trust the numbers.

After you allocate costs, you must decide what to **do** with them.

- **Showback**: each team **sees** its costs, trends and unit costs. No budget changes. It is a mirror.
- **Chargeback**: each team's costs are **moved into its budget** in the general ledger (the main accounts). It is a bill.

**The everyday example:** a shared flat with one energy bill. Showback is a smart meter in each person's room, so everyone can see what their heater uses. Chargeback splits the bill using those meters. If the meters are wrong, chargeback saves no energy. It only starts arguments about the meters.

"Showing is nice," says Seema. "But why don't we simply take the money from their budgets?"

"Because 38% of the bill has no name on it," says Anita. "Whose budget do you want to take that from?"

So chargeback sounds more mature, but often it is not. In the picture, look for the arrow that goes back from the wars to showback. That step back is the clever one.

```mermaid
stateDiagram-v2
  [*] --> Untracked
  Untracked --> Showback: tags and inheritance reach 80 percent
  Showback --> ShowbackWithTargets: unit cost targets agreed with product
  ShowbackWithTargets --> Chargeback: allocation trusted for two quarters
  Chargeback --> ChargebackWars: shared cost rules disputed
  ChargebackWars --> ShowbackWithTargets: Finance pauses chargeback
  Chargeback --> Chargeback: quarterly rule review
  ShowbackWithTargets --> ShowbackWithTargets: monthly FinOps review
```

**Chargeback wars** happen when teams work harder on arguing about the split rules than on cutting cost. These are the signs:

- Engineers move resources between subscriptions to change who pays. What runs does not change.
- Teams refuse to use the shared platform because "platform overhead" goes on their budget. So they build their own cluster. That costs the company **more**.
- The monthly review becomes an argument about splitting the shared log workspace. Nobody talks about unit cost.
- Finance spends days each month on accounting entries for £300 differences.

> **War story:** In month 7, Amit's team found that the proportional split charged them 18% of shared AKS cost. Their pods used only 6% of the cluster. They did not raise it. Instead, they quietly asked for their own AKS cluster "for isolation". Ritu saw the request in the subscription vending queue. The fix was the measured split by namespace, not a new cluster. A second cluster would have added about £9K a month of fixed cost, to save Amit's team £5K of allocation.

This is NexaCorp's rule, agreed by Anita, Seema and Vikram:

| Spend type | Treatment |
|---|---|
| A team's direct spend in its own subscriptions | **Showback with targets** now; chargeback from year 2 if the data stays reliable |
| Shared platform spend | **Showback only**, split by measured usage; paid centrally from Ritu's budget |
| Commitment purchases | Owned centrally; teams see the **effective** (spread) cost |
| AI model usage | Showback per team and per use case, with strict monthly limits on pilots |

> **Ivory tower alert:** Chargeback is a finance tool, not an engineering tool. Suppose you start it before people trust the tags, inheritance and shared-cost rules. Then you punish teams for data quality problems they did not create.

> **Boundary check:** chargeback changes behaviour only if teams control their spend and their budgets are real. Some teams cannot choose their design, or get extra money every time they go over. For them, chargeback adds accounting entries and nothing else.

**Edge cases and exceptions:**

- **A team's success raises its costs.** A team that wins more customers pays more under chargeback. Use unit cost targets with chargeback, so growth is not seen as waste.
- **Commitment savings are uneven.** One team's steady workload may earn most of the discount. Decide openly if it keeps the saving or shares it. If not, teams fight to get commitment coverage.

### Budgets, forecasts and anomaly alerts

**In plain English:** budgets set the limit. Forecasts warn you before you reach it. Anomaly alerts catch sudden jumps. Each warning should reach the person who can act, fast enough to matter.

**The everyday example:** a car dashboard. The fuel gauge shows how far you can go (forecast). The low-fuel light says you are nearly empty (actual spend).

The engine warning light says something is wrong right now (anomaly). But a car's lights are instant, and cost data can arrive a day late.

So a cost alert is more like a letter from the garage.

A budget alert that only comes at month-end is too late. It only explains what already happened. You want three different signals, each sent to a different person:

| Signal | What it catches | Sent to | Response time |
|---|---|---|---|
| **Forecast alert**: "at the current rate you'll hit 110% of budget" | Slow, steady growth | Team lead and Anita | Within the week |
| **Actual-spend alert** at 50%, 80% and 100% of budget | Overspend that is already happening | Team lead; at 100%, the VP | Within two days |
| **Anomaly alert**: daily spend outside the expected range | A sudden jump: a loop that will not stop, a wrong setting, a new resource left on | The owning team's on-call channel | Same day |

Look who hears about the jump first: the team on call, not Seema.

```mermaid
sequenceDiagram
  participant CM as Cost Management
  participant OC as Payments on-call
  participant VS as Anita
  participant NA as Sandeep
  participant KS as Seema
  CM->>OC: Anomaly alert, Log Analytics up 4x since Tuesday
  OC->>OC: Check recent deploys and diagnostic settings
  OC->>VS: Root cause is a verbose logger enabled in release 2.41
  VS->>OC: Estimated impact £6K this month if fixed today
  OC->>OC: Hotfix ships, ingestion back to normal by evening
  VS->>NA: Summary with cause, impact and fix
  NA->>KS: Forecast update, no budget change needed
  Note over VS,OC: Runbook updated with a log-level check in the release checklist
```

> **Watch out!** Cost Management finds anomalies in cost data. That data can arrive **hours after usage, sometimes a day or more**, depending on the service. So cost alerts do not replace operational alerts. A runaway Function can spend serious money in an hour. Protect it with a **technical** limit as well as a cost alert. Examples are a max scale-out count, an API Management quota, or a daily limit on a Log Analytics workspace.

#### Worked example: when does the forecast alert fire?

An invented case: the payments subscriptions get a £150K monthly budget. By day 10 of a 30-day month they have spent £60K.

- Forecast (simple straight line) = £60K × 30 ÷ 10 = £180K.
- £180K is 120% of budget.
- So the forecast alert at 110% fires on day 10. That is twenty days before the month-end alert.

Real forecasts give more weight to recent days and patterns. So check how your tool calculates them.

> **Boundary check:** a forecast based on last month cannot see planned change. A launch or a migration month will set off forecast alerts all month. Raise that month's budget in advance, with a note. If you do not, teams learn to ignore the alert.

> **Mini-challenge:** An anomaly alert fires on Saturday at 09:00 for an AI pilot. The daily cost is 4× what was expected. In the runbook, what severity is it? What does on-call do first after acknowledging it?

<details><summary>Answer</summary>

More than 3× expected is **S1** (the most urgent level). It needs a response in 4 hours from the team's on-call and Anita. After acknowledging, they find the resource and the meter (what is being charged).

If spend is still going up, they **contain** it with a technical limit, such as the API Management quota on the pilot's route. The weekend war story shows why the alert goes to on-call, not to a shared mailbox.

</details>

### When the bill grows but the business doesn't

**In plain English:** if the cloud bill jumps while the number of customers stays flat, something changed in how you use the cloud. Find what and when before you cut anything.

**The everyday example:** your water bill doubles though nobody new moved in. You don't start by taking shorter showers. You look for the leaking pipe.

Work from the big picture down:

1. **Find which service grew.** In Cost Management, group the cost by service, then by resource group and resource.
2. **Find the day it started.** Switch to daily cost. A step on one day points to a change. A slow slope points to data piling up.
3. **Match that day with changes.** Look at releases, new resources and configuration changes.
4. **Check the usual suspects.** Verbose logging, test environments left running, unused disks and copies, data moving between regions, and scaling that never scales back.
5. **Remove waste, then right-size** (choose a size that fits the real load).
6. **Only then buy discounts.** A reservation bought first locks in the waste.
7. **Stop it coming back.** Give every resource an owner tag. Set budgets and anomaly alerts, and review them monthly.

This small example, with numbers for illustration, shows why you split the growth.

| Source of growth | Share of the increase |
|---|---|
| Debug logs left on after a release | 55% |
| A forgotten load test environment | 30% |
| Real growth in stored data | 15% |

Here two fixes, both quick and safe, remove most of the increase.

**When growth is fine:** more cost can be right if each order or request now brings more value. Check the cost per unit.

**The mistake people make:** they ask every team to cut the same percentage. Careful teams suffer, and the real leak stays.

### Commitment-based discounts: Reservations and savings plans

**In plain English:** you promise to use a certain amount of capacity or spend for one or three years. In return you pay a lower price. It saves money only if you keep using what you promised.

Cloud companies give a discount if you **commit** to steady usage for one or three years. On Azure there are two main types:

| | **Azure Reservations** | **Azure savings plan for compute** |
|---|---|---|
| Comparison | A season ticket for one **exact seat** at one stadium | A prepaid card that gives a discount at **any shop in the chain** |
| You commit to | One type of resource in one region, such as a VM family, a database or an amount of storage | A fixed **hourly spend** on compute that qualifies, across regions and many compute services |
| Discount | Usually bigger | Usually smaller, because you get more freedom |
| Best for | Very stable workloads that will not change family or region: a core SQL database, a baseline AKS node pool | Compute that moves between VM sizes, regions or services while you modernise |
| Covers | Many services besides VMs, such as some databases and storage (check the docs for each service) | Compute services that qualify, such as VMs, App Service plans and Functions Premium (check the current list) |
| Risk | Your design changes and the seat is empty | You commit to an hourly spend you no longer reach |

You can exchange or cancel in some cases. There are limits, and the rules have changed over time. Check the current docs before you rely on them.

Two numbers tell you if your commitments are healthy. You need **both**:

- **Utilisation**: of what you **bought**, how much did you **use**? NexaCorp's old Reservations were at **41%**. It was like paying for 100 seats and using 41.
- **Coverage**: of your **steady usage that qualifies**, how much is **covered** by a commitment? NexaCorp's coverage was about **22%**. Most steady compute still paid the full on-demand (pay as you go) price.

Low utilisation means you **bought too much** or bought the **wrong thing**. Low coverage means you are **missing discounts**. NexaCorp had both problems at once. This is common after a modernisation.

Here is how both numbers can be bad at the same time, in illustrative units:

- NexaCorp's steady compute that qualifies is 100 units an hour, every hour.
- The old Reservations bought 54 units.
- Only 22 of them match workloads that still exist.
- Utilisation = 22 ÷ 54 ≈ 41%. Most of what was bought is wasted.
- Coverage = 22 ÷ 100 = 22%. Most steady usage still pays full price.

One bad purchase gives you both problems.

Choose the type for each workload by how stable it is and what design changes are planned.

```mermaid
quadrantChart
  title Which commitment for which NexaCorp workload
  x-axis Likely to change shape --> Stable shape for 3 years
  y-axis Spiky or seasonal usage --> Steady baseline usage
  quadrant-1 Reservation for the baseline
  quadrant-2 Savings plan for the baseline
  quadrant-3 Pay as you go or spot
  quadrant-4 Commit only the floor
  Policy admin SQL: [0.85, 0.85]
  LedgerOne batch VMs: [0.7, 0.75]
  Payments AKS baseline: [0.35, 0.8]
  Customer web App Service: [0.3, 0.65]
  Quote engine Functions: [0.25, 0.25]
  CI build agents: [0.6, 0.2]
  AI pilots: [0.1, 0.15]
  Month end reporting: [0.75, 0.3]
```

> **Aha!** Commitments and design are linked. Say your roadmap from [Chapter 5](#ea-tech-strategy) says payments moves from VMs to AKS on a different VM family in quarter 3. Then a 3-year VM Reservation for payments today is a bet **against your own roadmap**. So the architect should approve commitment proposals, not only Finance.

> **Mini-challenge:** NexaCorp has a steady baseline of compute that never goes lower. At month-end there are peaks about 60% higher. Anita proposes to cover **100% of the peak** with a savings plan "to maximise the discount". What is wrong with that?

<details><summary>Answer</summary>

A savings plan is an **hourly** commitment. Outside the month-end peak, NexaCorp would use only about 1 ÷ 1.6 ≈ 62% of the committed spend each hour. The rest is wasted. Utilisation would be very low for most of the month.

Commit to the **floor** (the baseline that runs every hour), or a little below it. Let autoscale and pay-as-you-go handle the peak. Then review every month. Add commitments in small pieces as the floor rises.

</details>

> **Boundary check:** commitments lower the price of the bill you already have. They do not make the design any cheaper. Right-size and turn off idle resources first. If not, you lock in a discount on waste. A commitment is also a financial promise. So Seema decides how it appears in the accounts, not the architect.

**Edge cases and exceptions:**

- **A merger or big migration is coming.** Use shorter terms, commit less, and prefer savings plans until you know the target platform.
- **The floor is falling.** If merging systems will reduce steady usage, commit below today's floor. Template 4 does this at 85%. Add more in small pieces later.

### The architectural cost levers

**In plain English:** the biggest savings come from changing what runs, not the price you pay for it. Turn off what is idle. Shrink what is too big. Scale with demand. Cut the hidden data charges. Do them roughly in that order.

**The everyday example:** cutting a home energy bill. Turn off lights in empty rooms and fix cold air gaps before you argue about the price per unit. A cheaper price on a house with open windows is still waste.

Price discounts can save a useful percentage. **Design** decides the number you are discounting. As the architect, this is where you add the most value. These are the levers NexaCorp used, roughly in the order Anita suggests trying them.

```mermaid
flowchart TD
  Q1{"Is the resource<br/>used at all?"} -->|"No"| X1["Delete or<br/>shut down"]
  Q1 -->|"Only in work hours"| X2["Schedule off<br/>nights and weekends"]
  Q1 -->|"Yes, all the time"| Q2{"Is it bigger<br/>than it needs?"}
  Q2 -->|"Yes"| X3["Right-size to<br/>measured peak"]
  Q2 -->|"No"| Q3{"Does load<br/>vary a lot?"}
  Q3 -->|"Yes"| X4["Autoscale or<br/>serverless"]
  Q3 -->|"No, steady"| X5["Commit with a<br/>Reservation or savings plan"]
  X3 --> Q4{"Big data, log<br/>or transfer charges?"}
  X4 --> Q4
  X5 --> Q4
  Q4 -->|"Yes"| X6["Tier storage, cut log<br/>volume, keep traffic in region"]
  Q4 -->|"No"| X7["Track unit cost<br/>monthly"]
```

#### Right-sizing

Most resources got their size from a guess on day one. Azure Advisor points out VMs and databases that are used very little. A useful rule: size to the **measured peak plus some spare room**, not to the largest load you can imagine.

NexaCorp's policy-admin SQL databases ran below 20% of their paid capacity for six months. Halving them made no difference to latency (response time).

> **Watch out!** Right-size on the **peak**, not the average. A database may average 15% CPU but reach 85% during month-end billing runs. You cannot halve it. Look at a few months of data, including month-end, before you cut.

#### Autoscale

Autoscale turns a fixed cost into a cost that changes with use. Add instances on real demand signals (queue length, requests per second). Remove them when the peak ends. Set **maximums** so that a bug cannot scale you up without limit.

> 🔗 **Deep dive:** For autoscale rules with limits that protect the database, see [Services · Ch 11 · Scale, reliability and cost — 1. Autoscale every compute tier, with limits that protect the database](#services-scale/h-1-autoscale-every-compute-tier-with-limits-that-protect-the-database). For autoscale modes and their trade-offs, see [System Design · Ch 3 · Scaling out and statelessness — Autoscaling: a thermostat for servers](#sd-scaling/h-autoscaling-a-thermostat-for-servers).

#### Serverless vs always-on vs committed

Serverless means compute that runs only when needed, such as Azure Functions on a consumption-based plan, or Container Apps scaling to zero. It is cheapest when load is **spiky or low**. Always-on compute with a commitment is cheapest when load is **steady and high**.

There is a break-even point between them, and it moves as volume grows.

- NexaCorp's quote engine has bursts in UK business hours and almost nothing at night. Serverless suits it well.
- The payments core runs a steady load all day. So committed AKS capacity wins.

> 🔗 **Deep dive:** For the full comparison of App Service, Functions, Container Apps and AKS, including hidden costs, see [Services · Ch 8 · Where do services live? — Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see).
>
> A cold start is a slow first request. For scale-to-zero trade-offs such as this, see [System Design · Ch 3 · Scaling out and statelessness — Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum).

#### Storage tiers and lifecycle

Azure Blob Storage has access tiers: hot, cool, cold and archive. Cheaper tiers cost less to store but more to read. Archive also makes you wait to get data back.

NexaCorp keeps policy documents for seven years because the regulator requires it. It reads almost none after year one. A **lifecycle rule** moves documents to cooler tiers as they get older, and to archive after a set time. It cut storage cost with no code change.

> **Why Archive at the end, and not only the Cool tier?** Almost nobody reads a policy after year one, and Archive costs the least to store. The price is time: a document can need up to 15 hours to come back. It must also stay at least 180 days, against 30 in Cool. From Cool, it opens in milliseconds. **I'd change when** the regulator or a customer expects the document on the same day. [The tiers in detail](#why-storage/h-the-tiers)

> 🔗 **Deep dive:** For a worked lifecycle rule, see [System Design · Ch 10 · Blobs, search and data pipelines — A lifecycle rule](#sd-data-pipelines/h-a-lifecycle-rule). For storage tiers at very large scale, see [System Design · Case 5 · Video upload and streaming — Deep dive 6 · Storage tiering and retention: taming 255 PB](#sd-case-video/h-deep-dive-6-storage-tiering-and-retention-taming-255-pb).

#### Data egress and cross-region traffic

You pay for data that moves **out** of Azure to the internet, and data that moves **between** regions. It is easy to miss, because it does not show up as a resource.

- NexaCorp's "DR" read replica in a second region copied data all the time.
- A reporting job in the main region read from it by mistake.
- That doubled the cross-region traffic.

The fix was to decide RPO and RTO first (how much data you may lose, and how fast you must recover). In other words: what does the business really need? Then choose the right DR pattern.

> 🔗 **Deep dive:** To choose a DR strategy by cost and recovery targets, see [System Design · Ch 11 · Multi-region and disaster recovery — The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof). For estimating egress, see [Numbers every engineer should know — Worked estimate 2: video uploads, storage and egress](#sd-numbers/h-worked-estimate-2-video-uploads-storage-and-egress).

#### Log ingestion

Monitoring data is often the **fastest-growing line** on a cloud bill. Every new service adds logs and nobody removes any. For example, somebody turns on detailed logs on Tuesday to find a bug. On Wednesday the bug is gone, and the logs stay. These are the levers:

- sensible log levels in production;
- **sampling** (keeping only some) of traces;
- filtering or changing data as it arrives, with data collection rules;
- cheaper log tiers (such as Basic or Auxiliary logs, depending on the table) for large data that people rarely search;
- commitment tiers on the workspace once volume is steady;
- shorter interactive (quickly searchable) retention, with archive for compliance.

Plan tiers and features change, so check the current Azure Monitor docs.

> 🔗 **Deep dive:** For practical methods, see [Services · Ch 4 · Observability and correlation IDs — Step 11: keeping the telemetry bill boring](#services-observability/h-step-11-keeping-the-telemetry-bill-boring). Also see [Services · Ch 4 · Observability and correlation IDs — Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything).

#### Dev/test environments that sleep

NexaCorp had 11 non-production environments running 168 hours a week. Engineers used them about 55 hours a week. Turning them off outside UK working hours and at weekends cuts their running time by about **two-thirds**:

- Running hours drop from 168 to about 55 a week. So they run 55 ÷ 168 ≈ 33% of the time.
- Compute that you can stop costs up to about 67% less. This means VMs, AKS node pools, and App Service plans scaled to zero instances where supported.
- Storage, databases that cannot pause, and some networking still run. So the saving on the **whole** environment is lower. In NexaCorp's case it is about **£34K** of the £61K (illustrative).

"And if I want to test something at nine in the evening?" asks a team lead.

"Then you press the 'on' button," says Ritu. "Nobody has to ask me for permission. It's only that the default is now off."

Also use **Azure Dev/Test pricing** for non-production subscriptions that qualify. And use short-lived environments: create one for each pull request and delete it after merge.

> **Try this Monday:** List every non-production environment with its monthly cost and the date of the last deploy. Any environment with no deploy in 30 days goes on a "delete in two weeks unless someone objects" list. You will be surprised how few people object.

#### AI token costs

AI is NexaCorp's newest and fastest-growing scope. You pay for models by tokens (small pieces of text), or by provisioned throughput. Cost grows with prompt size, context length, output length and the number of calls an agent makes. At company level, do this:

- send all model traffic through an **AI gateway** (for example Azure API Management) to measure each team's use and enforce quotas;
- give each pilot a **strict monthly limit**;
- track **cost per AI-assisted result** (per claim summarised, per support ticket avoided), not just total tokens;
- pick the smallest model that is good enough.

> 🔗 **Deep dive:** For token maths, the break-even between provisioned and pay-as-you-go, and every way to cut an AI bill, see [Azure AI Playbook · Tokens and cost engineering](#azure-tokens-cost). Look especially at [Part 6: Every lever that cuts the bill](#azure-tokens-cost/h-part-6-every-lever-that-cuts-the-bill) and [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team).
>
> For a company AI showback design, see [Agentic SDLC · Ch 9 · The enterprise playbook — the FinOps section](#agentic-enterprise/h-seema-s-finops). For data and AI governance for these pilots, see [Chapter 8](#ea-data-ai).

This is the summary table you took to Seema at the end of month 5. The numbers are **illustrative** monthly run-rate savings (the saving each month once the change is in place).

| Lever | Owner | Effort | Run-rate saving | Risk |
|---|---|---|---|---|
| Non-prod off at nights and weekends | Ritu + teams | Low | about £34K | Low: a few engineers need an "on" button |
| Fix the payments debug logger; Basic logs for high-volume tables | Payments team | Low | about £28K | Low |
| Right-size policy-admin SQL and Cosmos DB throughput that is too big | Policy and payments teams | Medium | about £22K | Medium: test month-end first |
| Re-plan commitments: new savings plan for the compute floor, exchange wrong Reservations where allowed | Anita + you | Medium | about £25K | Medium: depends on roadmap |
| Remove the DR replica nobody reads; use a DR pattern that meets the agreed RPO | Payments + you | Medium | about £9K | Medium: needs an RPO and RTO decision |
| Storage lifecycle rules on documents | Policy team | Low | about £6K | Low |
| Limits and a gateway for AI pilots | Nisha + you | Medium | stops £14K growing 30% a month | Low |
| Merge the two payment services | Sandeep + Amit | High | about £20K, plus the people cost of running two services | High: see Chapter 2 |
| **Total** | | | **about £144K a month** | |

Seema read it, then asked one more question: "How do we stop it creeping back?" The answer is the **Operate** phase and the maturity model.

> **Boundary check:** every lever gives up something.
> - Right-sizing gives up spare room.
> - Autoscale gives up ready capacity and adds cold starts.
> - Cooler storage is cheap to keep but expensive to read.
> - Fewer logs cost less but give less evidence during an incident.
>
> Cost targets never override the agreed SLOs (reliability targets), RPO and RTO.

**Edge cases and exceptions:**

- **Reading from the archive tier.** A regulator may ask for a seven-year-old document. Getting it from archive takes hours and costs more per read. Keep documents that are likely to be requested in a cooler tier, not archive.
- **Cutting logs before an audit.** Shorter retention saves money until someone needs last quarter's evidence. Check retention rules with Sanjay before moving a table to a cheaper plan.
- **Autoscale without a maximum.** A retry storm (many repeated calls) scales you out and raises the bill at the same time. Every autoscale rule needs an upper limit, as the runbook's list of common causes warns.

> **Mini-challenge:** A new reporting service runs on a large always-on App Service plan. It is busy for 2 hours each morning and idle the rest of the day. Which lever do you use first? Which one should you not use yet?

<details><summary>Answer</summary>

Follow the flowchart. The service is used, but load changes a lot. So **autoscale or serverless** comes first. You could schedule a scale-down outside the morning, or move to a plan that scales to zero.

Do not buy a **commitment** for it yet. A commitment discounts steady usage. This service is steady for only 2 hours in 24. Commit after the pattern has settled, and only to the floor.

</details>

### Kubernetes cost: requests, idle capacity and shared buffers

In Kubernetes, a pod's request is the CPU and memory reserved for it. The scheduler places pods by requests, not by real use. So a cluster can look full while its processors are mostly idle, and it still buys more nodes.

Teams often ask for far more than they use, to protect slow requests. This is like each household buying its own generator. Peaks of different teams rarely happen together, so one shared spare pool can be much smaller than many private ones. Charging teams only for what they use hides the waste. Charging by request shows it, but someone still has to own the unused space.

**Split the bill three ways.** The figures are for illustration.

| Part | Monthly cost | Who sees it |
|---|---|---|
| Requested and used | 40,000 | The team |
| Requested but not used | 35,000 | The same team, as its own saving target |
| Not requested by anyone (idle, system pods) | 25,000 | The platform team |

**What to do.** Measure CPU use in short windows, because one-minute averages hide bursts. Also check for throttling: a tight CPU limit can slow a pod while the average looks low. Fix that before you argue about requests. Then agree a rule, such as requests near the normal busy level, and keep a shared buffer for peaks. Lower requests in small steps, and protect the most important services with a higher priority.

**How to see that it works.** Track three numbers each month: used divided by requested, requested divided by node capacity, and slow-request times. The first two should rise while the third stays flat. Fewer nodes is the saving you can show on the bill.

### FinOps maturity: crawl, walk, run

**In plain English:** maturity says how much process each FinOps capability needs right now. You can be advanced in one area and just starting in another. That is normal.

The FinOps Foundation uses **crawl, walk, run** to describe maturity. It is not a rank to show off. It reminds you to use **just enough** process for where you are, one capability at a time. You can be at "run" for anomaly response and at "crawl" for SaaS.

**The everyday example:** learning to drive. You learn a hill start before motorway driving. A good motorway driver may still be nervous about parking. Skills grow one at a time, in the order you need them.

| Capability | Crawl | Walk | Run |
|---|---|---|---|
| Allocation | Some tags, manual spreadsheet | Required tags enforced, inheritance on, about 90% allocated | Above 95% allocated, shared costs split by measured usage |
| Reporting | Monthly bill review | Weekly showback per team, FOCUS data in a hub | Daily unit costs in team dashboards |
| Unit economics | None | Three or four unit costs reviewed monthly | Unit cost targets in product OKRs (goals) and in ADRs |
| Commitments | Buying when someone thinks of it | Quarterly review, coverage and utilisation tracked | Small purchases all the time, high utilisation, follows the roadmap |
| Anomalies | Found on the bill | Alerts to a shared channel | Alerts to the owning team's on-call, with a runbook |
| Architecture | Cost is thought about late | Cost section in every ADR | Cost is a fitness function (automatic design check) tested in CI for key services |

This is NexaCorp's real journey, from the email in month 5 to year 2.

```mermaid
timeline
  title NexaCorp FinOps journey
  section Crawl
    Month 5 : Seema's email : Bill and tag audit : Anita joins
    Month 6 : Tagging standard and Azure Policy : FOCUS exports to a FinOps hub : Non-prod schedules
  section Walk
    Month 7 : Showback by capability : First three unit costs : Measured AKS and log split
    Month 8 : Commitment re-plan : Anomaly runbook live : AI gateway and caps
    Quarter 4 : Monthly FinOps review routine : Cost section added to the ADR template
  section Run
    Year 2 : Unit cost targets in product OKRs : Chargeback for direct spend : Cost tests in CI for payments
```

And this is how it felt to a stream-aligned team (a product team). That is the real measure of success.

```mermaid
journey
  title Payments team experience of FinOps, months 5 to 9
  section Month 5
    Hear about the bill in an all-hands: 2: Payments team
    Asked to justify spend with no data: 1: Payments team
  section Month 6
    See own showback for the first time: 3: Payments team
    Discover the debug logger cost: 2: Payments team
  section Month 7
    Fix logger and right-size Cosmos DB: 4: Payments team
    Cost per payment drops on the dashboard: 5: Payments team
  section Month 9
    Anomaly alert caught in hours not weeks: 4: Payments team
    Cost per payment target added to OKRs: 4: Payments team
```

> **Aha!** The bad feeling in month 6 is normal. When a team sees its costs for the first time, it feels like blame. Anita used a simple rule: **no names in the all-hands chart, only capabilities, and every team gets its numbers privately one week before anyone else sees them.**

> **Boundary check:** maturity is not a goal for its own sake. "Run" for commitments makes sense at £400K a month of steady compute. At a tenth of that, "walk" is the right answer for years. Move a capability up only when the next level would change a decision.

## Boundaries, trade-offs and anti-patterns

FinOps takes time, so match the effort to the size of the bill.

**Think of it like this:** read the electricity meter before you tell the family to switch off lights.

> [!IMPORTANT]
> Make cost visible and owned before you try to cut it. In the wrong order, you cut the wrong things.

### When to use it

FinOps should be a named practice, not just a quick look at the bill every quarter, when one or more of these is true:

| Trigger | Typical threshold | NexaCorp |
|---|---|---|
| Cloud spend matters for margin | Cloud is more than a few percent of revenue, or more than one or two engineers' salaries a month | Yes: £400K a month |
| Spend grows faster than the business | Cloud grows faster than revenue or volume for two quarters in a row | Yes: 3× faster |
| Many teams can create resources | More than about 5 teams with their own subscriptions or clusters | Yes: 22 teams |
| Shared platforms exist | Shared clusters, networks or log workspaces that nobody "owns" for money | Yes |
| Commitments are possible | Steady usage large enough that discounts matter | Yes |
| New kinds of usage-based spend appear | AI usage, SaaS with usage-based pricing | Yes: AI pilots, NotifyHub |

"We have 22 teams," says Vikram. "Do I need 22 FinOps people now?"

"One full-time person," says Anita, "and in every team somebody who likes numbers."

**Rule of thumb for people:**

- Below about 5 teams, a part-time owner (often the platform lead) is enough.
- Between about 5 and 30 teams, use a full-time FinOps lead plus a champion in each team.
- Above that, use a small central team.

Check the FinOps Foundation's guidance for more detailed benchmarks.

### When NOT to use it (or not yet)

| Situation | Why heavy FinOps hurts | Do this instead |
|---|---|---|
| A very young startup spending a few thousand pounds a month | Engineer time costs more than you could save | A budget alert and a monthly look at the top five costs |
| A product still looking for product–market fit (proof that people want it) | Lowering the unit cost of a feature nobody wants is waste | Limit spend; optimise when usage is real |
| A one-time migration month | The bill is double for a while, because old and new run side by side | Budget for the overlap; review after the switch |
| Teams with no control over their spend | A bill they cannot change only frustrates them | Fix ownership first, or show it to whoever can change it |
| Before people trust tags and allocation | Chargeback on bad data starts fights | Showback only, and fix the data |

> **Ivory tower alert:** The classic failure is a FinOps team that acts as a **toll booth** (a gate everyone must stop at). Every new resource needs a cost approval. Every design review adds a "cost sign-off". Teams wait days to create a storage account. You have swapped a cloud bill problem for a slow delivery problem, and Divya will rightly call you a bottleneck.
>
> Guardrails (policy, budgets, limits) are automatic. Approvals are for **commitments** and unusually large new spend, not for daily work.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Guardrail |
|---|---|---|
| **Cutting too deep** | Removing redundancy, DR or spare room to hit a cost target; one outage costs more than a year of savings | Cost targets never override agreed SLOs, RPO or RTO. Cost is one side of a trade-off, not the winner |
| **Cost police** | The FinOps lead names and shames teams at all-hands meetings | Private numbers first; public charts by capability, not by person |
| **Commitment lock-in** | 3-year Reservations block a planned migration | The architect signs every commitment proposal; commit to the floor; prefer savings plans during modernisation |
| **Too many tags** | 25 required tags, half of them wrong | Five required tags; structure first; add more only when someone will use them |
| **Cheating on unit measures** | Teams move costs into "shared" to make their unit cost look better | Track the unallocated and shared part; publish it |
| **Fake savings** | Celebrating savings against list price that you were never going to pay | Report savings on **effective** cost, against a starting point both Finance and engineering agree |
| **Forgetting the volume** | Celebrating a lower bill while volume fell faster | Always show unit cost next to totals |
| **Ignoring people cost** | Spending three engineer-months to save £500 a month | Estimate the engineering work for every saving; skip those that pay back too slowly |

> **Watch out!** A lower cloud bill is not always good. Say NexaCorp's bill drops 10% because payment volume dropped 25%. Then unit cost went **up**. Never show a total without its unit cost next to it.

> **Mini-challenge:** In year 2, the payments team wants to remove the standby in the second region completely to hit its 4p target. The agreed RPO for payments is 15 minutes (illustrative). What do you say?

<details><summary>Answer</summary>

No, not as proposed. That is the "cutting too deep" failure. Cost targets never override the agreed RPO and RTO.

Ask for the cheapest pattern that still meets a 15-minute RPO, using the DR ladder. Also ask if the business should review the target itself. If the business accepts a weaker RPO, record it in an ADR. Then the saving is a decision, not a gamble.

</details>

### How to choose: one rule

> **Make cost visible and owned before you make it smaller. Only make it smaller where the unit cost is getting worse or the spend buys no value.**

In practice:

- **Inform** until at least 80–90% of spend has an owner.
- **Optimize** the top three unit-cost problems, not the top three lines on the bill.
- **Operate** with automatic guardrails. Keep human approval for commitments and unusually large new spend.

## Templates and artefacts

These filled templates cover tags, a monthly review, unit costs, a purchase proposal and a cost alarm runbook.

All five templates are filled in with NexaCorp content. Copy them and change the details. You can also find them in the [template library](#ea-templates).

### Template 1: tagging standard

```markdown
# NexaCorp Azure tagging standard (v1.2)

Owner: Anita (FinOps) · Approver: Ritu (Platform) · ADR: ADR-031
Applies to: every resource group and resource in the NexaCorp tenant
Review: quarterly, at the FinOps review

## Principles
1. Structure first: one subscription per team per environment, from subscription vending.
2. Tags add what structure can't: capability, cost centre, data class.
3. Tags are set in infrastructure as code, never by hand in the portal.
4. Resource groups must carry every mandatory tag; resources inherit them.

## Mandatory tags
| Tag        | Allowed values                                  | Set at         | Enforcement                            |
|------------|-------------------------------------------------|----------------|----------------------------------------|
| owner      | team id from the team catalogue, e.g. team-payments-core | Resource group | Policy: deny if missing          |
| capability | level-2 capability id from the capability map   | Resource group | Policy: deny if missing; modify to inherit |
| costCenter | Finance's cost-centre list, e.g. CC-4120        | Resource group | Policy: deny if not in allowed list    |
| env        | prod, staging, dev, sandbox                     | Resource group | Policy: deny if not in allowed list    |
| dataClass  | public, internal, confidential, pci             | Resource group | Policy: audit now, deny from month 8   |

## Optional tags (use only if someone consumes them)
| Tag        | Purpose                                      |
|------------|----------------------------------------------|
| schedule   | office-hours or always-on, read by the start/stop automation |
| expiresOn  | sandbox resources, YYYY-MM-DD; cleanup job deletes after this date |

## Spelling and format
- Keys are camelCase exactly as above. Values are lower-case kebab-case.
- No personal names in tags. Use team ids.

## Coverage target
- Month 6: 80% of effective cost allocated to an owner
- Month 8: 95%
- Untagged spend is reported weekly by subscription owner.
```

### Template 2: monthly FinOps review agenda

```markdown
# NexaCorp monthly FinOps review — month 8

Chair: Anita · Attendees: Seema, Vikram, Ritu,
you (architecture), Divya or a product delegate, the five largest team leads
Duration: 45 minutes · Pre-read sent 3 working days before

## 1. Headline (5 min)
- Total effective cost vs budget and forecast: £318K vs £330K budget
- Cost per active customer: £5.42 (target £5.50) ↓ from £6.90 in month 5
- Allocation coverage: 93% (target 95%)

## 2. Unit economics (10 min)
| Unit metric          | Last month | This month | Target | Trend |
|----------------------|------------|------------|--------|-------|
| Cost per payment     | 4.6p       | 4.3p       | 4.0p   | ↓     |
| Cost per policy      | 26.1p      | 25.8p      | 25.0p  | ↓     |
| Cost per onboarding  | £11.80     | £11.95     | £11.00 | ↑ investigate |

## 3. Anomalies and incidents (5 min)
- 2 anomalies this month, both resolved inside 24 hours (see runbook log)

## 4. Optimisation backlog (10 min)
- Top 5 open items by run-rate saving, owner and due date
- Items closed since last review, with verified effective-cost saving

## 5. Commitments (5 min)
- Utilisation: savings plan 97%, Reservations 88%
- Coverage of eligible steady compute: 64% (target 70%)
- Proposals for decision: none this month

## 6. Upcoming changes that affect cost (5 min)
- Roadmap items from the architecture board with a cost section in their ADR
- AI pilots requesting cap increases

## 7. Decisions and actions (5 min)
- Recorded in the FinOps decision log with owner and date
```

### Template 3: unit-economics sheet

```markdown
# Unit economics — Payment processing capability (month 8)

Capability owner: Sandeep · Engineering lead: Amit · FinOps: Anita
Source: FinOps hub (FOCUS effective cost) + payments volume from the data platform

## Cost build-up (effective cost, illustrative)
| Component                                   | £K / month | Allocation method          |
|---------------------------------------------|-----------:|----------------------------|
| Direct: payments subscriptions (prod)       | 98         | Subscription               |
| Direct: payments non-prod                   | 9          | Subscription               |
| Shared AKS cluster share                    | 14         | Namespace CPU/memory requests |
| Shared Log Analytics share                  | 6          | GB ingested by team        |
| Shared network hub and Defender share       | 5          | Proportional to direct cost|
| NotifyHub (payment receipts), SaaS scope    | 4          | Messages sent              |
| **Total**                                   | **136**    |                            |

## Volume and unit cost
| Metric                         | Month 5 | Month 8 | Target (Q3) |
|--------------------------------|--------:|--------:|------------:|
| Payments processed (millions)  | 3.10    | 3.16    | —           |
| Total cost (£K)                | 162     | 136     | —           |
| Cost per payment (pence)       | 5.2     | 4.3     | 4.0         |

## What drives the unit cost
1. Two overlapping payment services (consolidation in progress, ADR-0013)
2. Cosmos DB provisioned throughput sized for a peak that happens 2 days a month
3. Log volume per payment (now 0.4 KB, was 3.1 KB)

## Next three actions
| Action                                          | Expected effect   | Owner  | Due     |
|-------------------------------------------------|-------------------|--------|---------|
| Autoscale Cosmos DB throughput for month-end    | −0.2p per payment | Amit   | Month 9 |
| Retire legacy payment-service-b endpoints       | −0.3p per payment | Sandeep | Month 10|
| Move receipt PDFs to cool tier after 30 days    | −0.02p            | Amit   | Month 9 |
```

### Template 4: commitment-purchase proposal

```markdown
# Commitment proposal CP-004 — Compute savings plan for the payments and policy floor

Proposer: Anita · Architecture review: you · Finance approval: Seema
Status: Approved (month 8)

## Context
Eligible compute (AKS nodes, App Service plans, Functions Premium) has had a steady
hourly floor for the last 90 days, even at weekends. Current coverage of that floor is 22%.
Two legacy VM Reservations are at 41% utilisation because the VM family was retired.

## Proposal
1. Buy a 1-year Azure savings plan for compute at an hourly commitment equal to
   about 85% of the 90-day hourly floor (not the average, not the peak).
2. Request exchange or return of the two under-used VM Reservations where the current
   policy allows (check limits before submitting).
3. Do NOT buy 3-year terms until the payments consolidation (ADR-0013) lands.

## Why a savings plan and not Reservations
- The roadmap moves payments from VMs to AKS node pools in quarter 3 and may change VM family.
- Policy admin may move to Container Apps in year 2.
- A savings plan follows compute across services and regions; a Reservation would not.

## Numbers (illustrative, effective cost)
| Measure                         | Before   | After (expected) |
|---------------------------------|----------|------------------|
| Coverage of eligible floor      | 22%      | about 85%        |
| Commitment utilisation          | 41%      | above 95%        |
| Effective compute saving / month| —        | about £25K       |

## Risks and mitigations
| Risk                                    | Mitigation                                       |
|-----------------------------------------|--------------------------------------------------|
| Compute floor drops after consolidation | Committed at 85% of floor; consolidation reduces peak more than floor |
| Workloads move to non-eligible services | Architecture confirms target platforms are eligible (check current list) |
| Utilisation drift                       | Monthly review; alert if utilisation below 90% for 7 days |

## Decision
Approved by Seema and Vikram. Accounting treatment confirmed with Finance:
effective (amortised) cost shown to teams.
```

### Template 5: cost-anomaly runbook

```markdown
# Runbook: cost anomaly response

Owner: Anita · Applies to: every production and non-production subscription
Trigger: Cost Management anomaly alert, budget forecast alert, or a FinOps hub threshold query

## Severity
| Severity | Definition (daily effective cost vs expected)    | Response time | Who                    |
|----------|--------------------------------------------------|---------------|------------------------|
| S1       | > 3× expected, or > £5K/day above expected       | 4 hours       | Team on-call + Anita |
| S2       | 1.5–3× expected                                  | 1 working day | Team lead              |
| S3       | Small drift caught by forecast                   | Next review   | Team lead              |

## Steps
1. **Acknowledge** in #finops-alerts with the subscription and the service.
2. **Locate**: Cost analysis, group by resource and meter for the last 7 days.
3. **Correlate**: recent deployments, config changes (Activity Log), autoscale events,
   diagnostic settings, new resources.
4. **Contain**: if spend is still climbing, apply a technical limit
   (scale cap, Log Analytics daily cap, API Management quota, stop non-prod resource).
   Never delete production data to contain cost.
5. **Fix**: root-cause change through the normal pipeline.
6. **Estimate impact**: effective cost above expected, this month and run-rate.
7. **Communicate**: one-paragraph summary to the VP; Seema only if forecast changes.
8. **Learn**: add a preventive check (policy, pipeline check or alert) and log it.

## Common causes at NexaCorp
- Log level left at debug after an incident
- Autoscale max set too high, combined with a retry storm
- A non-prod environment's schedule tag removed
- An AI pilot looping on tool calls
- A new cross-region dependency
```

## The Microsoft and Azure ecosystem

Read the picture from left to right: it starts with raw bills and ends with a person who does something about them.

```mermaid
flowchart LR
  subgraph sources["Billing and usage"]
    CM["Cost Management"]
    ADV["Azure Advisor"]
    RES["Reservations"]
  end
  subgraph hub["FinOps hub"]
    SA["Storage Account<br/>FOCUS exports"]
    ADX["Azure Data Explorer"]
  end
  subgraph use["Insight and action"]
    PBI["Power BI<br/>FinOps reports"]
    MON["Azure Monitor<br/>alerts"]
    POL["Azure Policy<br/>tag guardrails"]
  end
  CM -->|"scheduled FOCUS export"| SA
  SA --> ADX
  ADX --> PBI
  ADV --> PBI
  RES --> CM
  CM -->|"budgets and anomalies"| MON
  POL -->|"tags on resources"| CM
```

| Concept | Azure tool | What NexaCorp uses it for |
|---|---|---|
| Visibility | **Cost Management + Billing**: cost analysis, saved views | Daily views by subscription, capability tag and service |
| Data in one format | **Cost Management exports** in **FOCUS** format, on a schedule, to a storage account | The one source for every report |
| Data platform | **FinOps hubs** from the open-source **FinOps toolkit**, built on **Azure Data Explorer** and Data Lake Storage (or Microsoft Fabric in newer versions; check the docs) | Long history, KQL queries, joining cost with business volumes for unit cost |
| Reports | **Power BI reports** from the FinOps toolkit (cost summary, rate optimisation and others) | Monthly review pack, team showback |
| Allocation | **Tag inheritance** and **cost allocation rules** in Cost Management | Copying resource group tags to usage; splitting shared subscriptions |
| Guardrails | **Azure Policy**: built-in definitions such as "Require a tag on resource groups" (deny) and "Inherit a tag from the resource group if missing" (modify) | Enforcing the tagging standard |
| Budgets and alerts | **Budgets** with actual and forecast thresholds; **anomaly alerts**; **action groups** in Azure Monitor | Sending alerts to team on-call channels |
| Recommendations | **Azure Advisor** cost recommendations; the toolkit's optimisation workbook | Lists for right-sizing and idle resources |
| Price optimisation | **Azure Reservations**, **Azure savings plan for compute**, **Azure Hybrid Benefit**, **Dev/Test pricing**, **spot VMs** | The set of commitments and non-prod pricing |
| Design reviews | **Well-Architected Framework** cost optimisation pillar and **Azure Well-Architected Review** | Cost questions in ADRs and design reviews |
| Operating model | **Cloud Adoption Framework** guidance on cost management | The FinOps way of working and roles |
| Link from capability to cost | EA repository tools such as **SAP LeanIX** or **Ardoq** | Linking applications to capabilities and, depending on product features and integrations, to cost data. Check what your edition supports |

A tagging policy looks like this. It is assigned at the NexaCorp landing zones management group. This shows only the shape; use the built-in definition where one exists:

```json
{
  "properties": {
    "displayName": "Require an owner tag on resource groups",
    "mode": "All",
    "policyRule": {
      "if": {
        "allOf": [
          { "field": "type", "equals": "Microsoft.Resources/subscriptions/resourceGroups" },
          { "field": "tags['owner']", "exists": "false" }
        ]
      },
      "then": { "effect": "deny" }
    }
  }
}
```

This is a FinOps hub query for cost per capability. Anita joins it with business volumes in Power BI. Function and column names depend on your hub version, so check the FinOps toolkit docs:

```kusto
Costs()
| where ChargePeriodStart >= startofmonth(ago(30d))
| extend capability = tostring(Tags['capability'])
| summarize EffectiveCost = sum(EffectiveCost) by capability, bin(ChargePeriodStart, 1d)
| order by EffectiveCost desc
```

> **Try this Monday:** Today, turn on a scheduled **FOCUS** export from Cost Management for your largest billing scope, even before you build a hub. You cannot create cost history later, and in three months you will want it.

> **Boundary check:** the tools give you data, alerts and recommendations, not decisions. Advisor may suggest resizing a database that is quiet all month except during month-end billing. Every recommendation still goes to the owning team, who check peak usage first.

**Edge cases and exceptions:**

- **Billing account types are different.** Which exports, scopes and connectors you get depends on your agreement type. Check the docs for yours before you design the hub.
- **Cost data is late.** Exports and the hub can be a day or more behind usage. Fast risks still need technical limits.

> 🔗 **Deep dive:** For showback queries in KQL for AI usage, see [Agentic SDLC · Ch 9 · The enterprise playbook — 7. KQL: showback, throttling and an audit detection](#agentic-enterprise/h-7-kql-showback-throttling-and-an-audit-detection). For AI budgets and alerts, see [Azure AI Playbook · Tokens and cost engineering — Part 7: Budgets, monitoring and chargeback](#azure-tokens-cost/h-part-7-budgets-monitoring-and-chargeback).

## War stories

Three stories: a bargain, a ranking list and a Friday night.

> [!CAUTION]
> A long commitment is a design decision. Check the plans for the workload before you buy.

> **War story:** **The Reservation nobody could use.** Two years before you arrived, an earlier platform lead bought 3-year Reservations for one VM family to "save 40%". Six months later, the team moved those workloads to AKS on a different VM family. Nobody told Finance. For eighteen months, NexaCorp paid for much more capacity than it used. Utilisation was 41%, and the "saving" was a loss.
>
> **Lesson:** commitments are design decisions. Every commitment proposal now goes through you. The ADR template has a line: "Does this change affect any commitment?"

> **War story:** **The dashboard that started a war.** In month 6, an engineer built a nice ranking of the "most expensive teams". They posted it in the engineering channel. Payments was at the top. Sandeep's team spent two weeks proving that a third of "their" cost was shared platform cost wrongly given to them.
>
> That was true. The real saving work stopped. Anita removed the ranking. She replaced it with private team views and a public chart **by capability and unit cost**.
>
> **Lesson:** public totals by team make people defend themselves. Private numbers plus public unit costs make them improve.

> **War story:** **The weekend that saved a quarter.** In month 8, a test of a new agent that summarises claims ran over Friday night with no limit. It retried a failing tool call again and again. By Saturday morning, it had spent more than the pilot's whole monthly budget. The anomaly alert fired, but it went to a shared mailbox that nobody read at weekends. Since then, every AI pilot sits behind the API Management gateway with a strict quota. Anomaly alerts go to the owning team's on-call rota.
>
> **Lesson:** cost alerts are slow; **technical limits are instant**. Use both.

## Interview corner

The first question is from a finance chief who wants to know what is burning money.

**Q1. A CFO asks you, "Which feature is burning our cloud money?" You have a week. What do you do?**

Don't start cutting. In week 1:

- Put the bill into one standard format (a FOCUS export).
- Measure how much spend has an owner.
- Group by subscription and the best tags you have.
- Map the allocated spend to the capability map.
- Divide by the three business volumes the board already uses. For NexaCorp these are payments, policies and active customers.

Then show unit costs with a six-month trend. Show where unit cost is getting **worse**. Propose the top three fixes with owners, savings and risks.

Then set up the routine (showback, a monthly review, anomaly alerts) so the answer stays up to date. More in [Interview bank · Tier 2](#ea-interview-tier2).

**Q2. Showback or chargeback?**

Always showback first. Chargeback works only when people trust allocation, teams accept the rules for splitting shared costs, and teams really control their spend. If not, you get chargeback wars. Teams then work on the split, not the design.

Many companies stay with showback plus unit cost targets and never need full chargeback. If you do chargeback, start with **direct** spend only. Keep shared platform cost central.

**Q3. Reservations vs savings plans: how do you choose, and how do you know it's working?**

Reservations give bigger discounts for one resource type and region. Savings plans give smaller discounts but follow compute across services and regions. Choose Reservations for workloads that will not change shape during the term. Choose savings plans while you are modernising.

Commit to the **floor** of usage, not the average or the peak. Track **utilisation** (are we using what we bought?) and **coverage** (how much steady usage gets a discount?). Both need to be healthy.

**Q4. How do you stop FinOps becoming an architecture bottleneck?**

Make guardrails automatic: tag policies, budgets, spending limits and scale limits. Keep human approval for commitments and unusually large new spend. Add a short cost section to the ADR template instead of a separate cost review.

Give teams their own data so they optimise without being asked. Judge the FinOps team by better unit costs and allocation coverage, not by how many things it blocked.

**Q5. Where does an enterprise architect add the most value in FinOps?**

In **design-time** cost decisions:

- compute platform choices;
- where data lives and how it is copied;
- DR patterns linked to real RPO and RTO targets;
- log and telemetry design;
- AI gateway patterns;
- making sure commitments match the roadmap.

Price optimisation saves a percentage. Design decides the number that the percentage is taken from. More scenarios are in [Interview bank · Tier 2](#ea-interview-tier2), and executive cases are in [Interview bank · Tier 3](#ea-interview-tier3).

> 🔗 **Deep dive:** For a system-level version of this question, with a full cost-per-order model, see [Services · Interview · Principal — Q56. What's SwiftBite's cost per order, and how would you set up a FinOps operating model?](#services-interview-principal/h-q56-what-s-swiftbite-s-cost-per-order-and-how-would-you-set-up-a-finops-operating-model).

## Check your understanding

1. Payment volume grew 21% and payment cost grew 62%. What happened to cost per payment, and why does that matter more than the total?

<details><summary>Answer</summary>

It rose from 3.9p to 5.2p, about 33%. Growth alone could explain the total. The unit cost shows that the business became less efficient at processing each payment.

</details>

2. Why show teams effective cost rather than billed cost?

<details><summary>Answer</summary>

Billed cost puts a commitment purchase in the month you pay it. That month looks terrible and the other months look free. Effective cost spreads it over the months it covers. So each team sees a steady, fair number.

</details>

3. Utilisation is 97% and coverage is 30%. What does that tell you, and what would you do?

<details><summary>Answer</summary>

You use everything you bought. But most steady usage still pays full price, so you are missing discounts. Add commitments in small pieces, up to the floor of steady usage. Check the roadmap first.

</details>

4. A team wants chargeback next month. Allocation coverage is 70%. Yes or no?

<details><summary>Answer</summary>

No. Chargeback on data people do not trust starts chargeback wars. Stay on showback. Raise coverage towards 95%, agree the rules for shared cost, and look again after people have trusted allocation for a couple of quarters.

</details>

5. An AI pilot can burn its monthly budget overnight. Why isn't an anomaly alert enough?

<details><summary>Answer</summary>

Cost data can arrive hours or a day late. So the alert fires after the money is gone. A technical limit, such as a gateway quota, stops spending at once. Use both.

</details>

## Key takeaways

- **Visibility, then ownership, then cost.** If you fix them in the wrong order, you cut the wrong things.
- FinOps is a loop: **Inform, Optimize, Operate**. Without Operate, every saving fades. The 2025 framework adds **Scopes**, so the same discipline covers SaaS, data centre and AI.
- **Unit economics** (cost per payment, per policy, per active customer) turn a finance problem into an engineering challenge teams want to win. Always show unit cost next to totals.
- **FOCUS** gives you one billing language. Show teams **effective** (amortised) cost. Show Finance billed and effective.
- Allocate by **structure** (subscriptions from vending) first and **tags** second. Use five required tags, enforced by Azure Policy, with inheritance on.
- **Showback before chargeback.** Chargeback on data people do not trust starts wars. Split shared costs by measured usage where you can.
- Budgets, forecasts and anomaly alerts go to **different people** with different response times. Fast risks need **technical limits** too.
- Commit to the **floor**. Track both **utilisation** and **coverage**. Commitments are design decisions and must match the roadmap.
- The biggest savings come from **design**. Right-size on peak, autoscale with limits and let non-prod sleep. Use storage tiers, cut log volume, keep traffic in one region, and limit AI usage.
- Use **crawl, walk, run** for each capability. Just enough FinOps, never a toll booth.

## Next steps

- [Chapter 7 · Governance as code, compliance and technical debt](#ea-governance)
- [Chapter 9 · Writing and presenting for executives](#ea-exec-communication)

## Sources

- FinOps Foundation, *FinOps Framework* (including the 2025 revision with Scopes), principles, personas and maturity model: finops.org.
- FinOps Foundation, *FOCUS: FinOps Open Cost and Usage Specification* (v1.5 at December 2026): focus.finops.org.
- Microsoft Learn, *Cost Management + Billing documentation*: cost analysis, budgets, anomaly alerts, exports (including FOCUS), tag inheritance and cost allocation rules.
- Microsoft Learn, *FinOps toolkit* and *FinOps hubs* documentation (open source on GitHub).
- Microsoft Learn, *Azure Reservations* and *Azure savings plan for compute* documentation.
- Microsoft Learn, *Azure Advisor cost recommendations*.
- Microsoft Learn, *Azure Policy* built-in definitions for tags.
- Microsoft Learn, *Azure Monitor Logs cost calculations and options* (table plans, commitment tiers).
- Microsoft Learn, *Well-Architected Framework: Cost Optimization pillar*; *Cloud Adoption Framework: manage cloud costs*.
- J.R. Storment and Mike Fuller, *Cloud FinOps*, 2nd edition (O'Reilly, 2023).
- The Open Group, *The TOGAF Standard, 10th Edition* (2022), for the link between capabilities and cost in the architecture repository.
