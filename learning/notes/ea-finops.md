---
title: Chapter 6 · FinOps and cloud economics on Azure
track: Enterprise Architecture
date: 2026-12-02
summary: When NexaCorp's Azure bill hit £400K a month and grew three times faster than revenue, you and a new FinOps lead turned an unreadable invoice into cost per policy, cost per payment and cost per customer, then used tags, showback, commitments and architecture to bend the curve without slowing teams down.
---

## In short

**FinOps** is not "the cloud police". It is the habit of making cloud spend **visible, owned and tied to business value**, so engineers, finance and product can make trade-offs together and quickly. The FinOps Foundation describes it as a loop with three phases: **Inform** (see the spend and who owns it), **Optimize** (make it cheaper for the same value) and **Operate** (make good behaviour routine).

> **Related tracks:** [Azure Infrastructure: Ch 8 · Cloud economics and cost optimisation architecture](#az-cost); [Data Engineering: Ch 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance); [LLMOps and AI Evaluation: Ch 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops).

The single most important move in this chapter is **unit economics**. "£400K a month" means nothing to anyone. "5.2p per payment, up from 3.9p six months ago" starts a real conversation. You will learn how to:

- get there with a tagging standard;
- normalise billing data with **FOCUS**;
- allocate shared costs without starting a war between teams;
- use **budgets, forecasts and anomaly alerts** that reach the right person;
- buy **Reservations and savings plans** without locking your architecture in place;
- pull the architectural levers that actually move the bill: right-sizing, autoscale, storage tiers, egress, log ingestion, idle dev/test, and AI tokens.

On Azure, all of this maps to **Cost Management + Billing**, the open-source **FinOps toolkit** with **FinOps hubs**, **Azure Advisor**, **Azure Policy** and the commitment tools.

> **Aha!** FinOps doesn't try to spend less. It tries to spend **on purpose**. A bill that doubles because payments doubled is good news. A bill that doubles while payments grow 20% is the crisis.

## The organisational crisis

### Month 5, Monday 07:52: the email with one chart

It is month 5 of your time as NexaCorp's principal enterprise architect. Your capability map from [Chapter 2](#ea-capabilities) is on the wall. ADRs from [Chapter 3](#ea-adr-rfc) are finally being written. The radar from [Chapter 5](#ea-tech-strategy) has put three of the five front-end frameworks on **Hold**. You are starting to feel useful.

You're on the 07:40 train, reading the radar comments on your phone, when it arrives. **Kamini Sarin**, the CFO, sends an email to you, **Sushant Grover** (CTO) and the whole engineering leadership group. It has one chart and three sentences.

The chart has two lines. Revenue grew **14%** over the last two quarters. The Azure bill grew **42%**, from about £282K a month to **£400K**.

> "Cloud cost is growing three times faster than revenue. At this rate it overtakes our gross margin target by quarter 3. Which feature is burning the money? I'd like an answer this week, not a project."

### Monday 11:00: the meeting where everyone points somewhere else

Sushant calls a meeting. You hear the classic round of explanations:

- **Nitin Ahluwalia** (VP Engineering, Commerce): "Payments volume is up. Of course compute went up."
- **Gayatri Khanna** (VP Product): "We were told the cloud would be cheaper. Product didn't choose any of these servers."
- **Ankita Bhosale** (Head of Platform Engineering): "Half of it sits in shared AKS clusters and the Log Analytics workspace. Those are 'platform', but platform doesn't create the load. Teams do."
- **Mohit Chawla** (engineering manager): "My team's payment service is small. Look at Nitin's."

Kamini listens for twenty minutes and then asks the only question that matters.

> "If I gave you £100K a month back today, which feature would you turn off?"

Silence. Nobody can answer, because **nobody can connect a pound on the invoice to a feature, a team or a customer**.

### Week 1: what you found in the bill

You spend three evenings with the Cost Management export and a spreadsheet. Here's the picture, summarised as you'd show it to Kamini. All figures are for one month and are **illustrative** to the story.

| Finding | Size | Why it matters |
|---|---|---|
| Spend with no `owner` or `capability` tag | **38%** (about £152K) | Nobody can be asked about it |
| Non-production environments running 24/7 | 11 environments, about £61K | They're used about 55 hours a week |
| Log Analytics ingestion | about £47K | One debug-level logger in the payments area sends more data than all other services combined |
| Two payment services, each with its own Cosmos DB provisioned throughput, Redis and AKS node pool | about £39K combined | The duplication from [Chapter 2](#ea-capabilities) now has a price tag |
| Cross-region traffic: a read replica in a second region that nothing reads during normal hours | about £9K | It was added "for DR" with no RPO target behind it |
| Reservations bought two years ago for VM sizes that were since retired | utilisation **41%** | You're paying for seats nobody sits in |
| Three AI pilots calling large models from notebooks | about £14K and growing 30% a month | No budgets, no owner, no cap |

> **Watch out!** The temptation in week 1 is to start deleting things. Don't. The first deletion that breaks a production dependency will cost you the trust you need for the next twelve months. Make spend **visible** first, then **owned**, then **cheaper**.

### Week 2: Vandana Shetty joins

Sushant had already approved a FinOps lead role. **Vandana Shetty** starts on Monday of week 2. She has run a FinOps practice before. She reads your spreadsheet in ten minutes and says the sentence that frames this chapter:

> "You don't have a cost problem yet. You have a **visibility** problem, then an **ownership** problem, and only then a cost problem. If we fix them in the wrong order, we'll cut the wrong things."

She also says, kindly, that she doesn't want to report to Finance or to Platform alone. "I need to sit between them. If I'm Finance's person, engineers will hide things from me. If I'm Platform's person, Finance won't trust my numbers."

Sushant agrees. Vandana reports to him, with a dotted line to Kamini. You become her architecture partner: she owns the **practice**, you own the **design decisions** that make cost a first-class quality attribute, next to security and reliability.

## The framework in plain English

### FinOps is a household budget for a house where everyone has a credit card

**In plain English:** FinOps is the routine of showing everyone who spends cloud money what they spent and what it bought, so engineering, finance and product can decide together what's worth paying for.

Imagine a large shared house. Twenty-two housemates each have a credit card linked to **one** joint account. Nobody sees the statement except the person who pays it at the end of the month. Some housemates leave the heating on all day. One has subscribed to six streaming services. Another buys groceries in bulk to save money, and half of it goes off.

You could fix this three ways:

1. **Take everyone's card away.** Spending stops, and so does life in the house. This is the old data-centre procurement model: a 6-week purchase order for one server.
2. **Shout at the end of the month.** Nobody knows what they did wrong, so nothing changes.
3. **Show everyone their own spending every week**, agree what "good value" looks like, and buy the things everyone uses (electricity, broadband) on a cheaper long-term contract.

Option 3 is FinOps. The cloud's superpower is that **every engineer can spend money in seconds**. FinOps doesn't remove that power. It adds the feedback loop that the power was missing.

Where the analogy breaks: housemates mostly spend on themselves. Engineers mostly spend on shared customers, and one team's spending can be the reason another team's costs fall. FinOps has to judge spend by the value it creates across the company, not by who held the card.

The FinOps Foundation captures this in a small set of **principles**. Paraphrased (check finops.org for the current wording):

- **Teams need to collaborate.** Finance, engineering, product and procurement work on the same numbers, in near real time.
- **Business value drives technology decisions.** Unit economics and value beat raw totals.
- **Everyone takes ownership of their technology usage.** Accountability sits with the teams that create the spend.
- **FinOps data should be accessible, timely and accurate.** Cost data arrives fast enough to change a decision.
- **FinOps should be enabled centrally.** A central team sets standards, tools and commitments; teams own their usage.
- **Take advantage of the variable cost model of the cloud.** Scale down, turn off, and use commitments where usage is steady.

> **Aha!** Notice the split in the last two principles. **Rate** optimisation (discounts, commitments) is usually central, because it pools usage across the company. **Usage** optimisation (right-sizing, turning things off, architecture) is usually owned by teams, because only they know what their workload needs.

> **Boundary check:** FinOps changes behaviour only where people can change their spend. If a cost is fixed by a contract or a regulator, such as seven years of document retention, showing it to a team informs them but saves nothing. Aim the effort at spend someone can actually move.

### The lifecycle: Inform, Optimize, Operate

**In plain English:** first see where the money goes and who owns it, then make it cheaper for the same value, then build routines so it stays that way. Then go round again.

FinOps isn't a one-off project. It's a loop that every team goes round continuously, at different speeds for different problems.

**The everyday analogy:** keeping a garden. You walk round and see what's growing (inform), you weed and prune (optimize), and you put down mulch and a watering timer so the weeds don't win next month (operate). Skip the mulch, and you're weeding the same bed every weekend.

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

> **Watch out!** Teams often get stuck in **Optimize** forever: a cost-cutting sprint, a big saving, a pat on the back, and six months later the bill is back where it was. Without **Operate**, every saving decays. The loop matters more than any single cut.

#### Worked example: one trip round the loop

Here's the payments debug logger going round the loop once:

| Phase | What happened | Evidence |
|---|---|---|
| Inform | Log ingestion split by team shows payments sends £31K of the £47K log bill | Measured GB per team |
| Optimize | The payments team lowers the log level and moves high-volume tables to a cheaper plan | About £28K a month saved |
| Operate | A log-level check joins the release checklist, and an anomaly alert watches ingestion | The release 2.41 incident is caught the same day |

The third row is what makes the second one last. Without it, the next verbose logger costs another month of surprise.

> **Boundary check:** the loop isn't strictly in order. A runaway AI pilot needs a cap (operate) before anyone has finished allocating its cost (inform). Use the loop to check you've covered all three, not as a waterfall.

### The 2025 framework: Scopes, Domains and Capabilities

**In plain English:** the FinOps Foundation's framework is a checklist of what a FinOps practice can do. The 2025 version adds Scopes, so the same habits cover SaaS, licences, data centres and AI, not just the cloud invoice.

In March 2025 the FinOps Foundation approved a revision of its framework. The biggest change is a new core element called **Scopes**.

A **Scope** is a slice of technology spend that you apply FinOps to. The framework's examples include public cloud, SaaS, data centre and licensing, and AI spend has become a common addition. Check finops.org for the current list. The idea is simple: FinOps started with cloud invoices, but the same discipline applies to your NotifyHub subscription, your AuthPilot per-user licence and your LedgerOne data-centre racks.

**Domains** describe the **business outcomes** of a FinOps practice. Each domain groups a set of **Capabilities**, the concrete things a practice does. Broadly, the domains cover:

- understanding usage and cost;
- quantifying business value;
- optimising usage and cost;
- managing the FinOps practice itself.

The exact domain and capability names have changed between versions, so check the current framework rather than memorising a list.

**The everyday analogy:** a gym's training plan. It lists everything you could train, grouped by goal. Nobody does every exercise every week; you pick what your body needs now. Where the analogy breaks: a gym plan is yours alone. A FinOps framework is shared vocabulary, so the value is that Kamini and the platform team mean the same thing by "allocation".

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

> **Aha!** Scopes solve a real enterprise problem: your SaaS bill is often **as big as** your cloud bill, and nobody watches it. At NexaCorp, Vandana found that NotifyHub and AuthPilot together cost about a third of the Azure bill, and four teams had separate contracts with NotifyHub at different rates.

> **Boundary check:** a new Scope needs its own data source before it needs a process. SaaS invoices rarely carry tags or usage detail, so start with an owner and a renewal date for each contract, and add unit costs only where the vendor gives you usage data.

### Personas: who owns what

**In plain English:** FinOps works when each group owns one clear part of the money: finance owns budgets, teams own their usage, a central lead owns the data and the commitments, and leadership owns the trade-offs.

**The everyday analogy:** a restaurant. The owner sets the budget, the head chef decides portions and suppliers, each cook controls waste at their station, and the accountant reconciles the books. When the accountant starts choosing the fish, dinner is late.

FinOps fails when "everyone is responsible", because that means nobody is. The FinOps Foundation describes core **personas**, such as engineering, finance, product, leadership, procurement and the FinOps practitioner. Here is how NexaCorp assigned them.

| Persona | NexaCorp person | Owns | Does NOT own |
|---|---|---|---|
| Leadership | **Anirudh Bhalla** (CEO), **Sushant** | Cloud cost as a % of revenue target; trade-off calls between speed and cost | Individual resource decisions |
| Finance | **Kamini** | Budgets, forecasts, accounting treatment of commitments, chargeback policy | Choosing VM sizes |
| FinOps practitioner | **Vandana** | Data, reports, standards, commitment portfolio, the monthly review | Teams' usage (she advises, they decide) |
| Architecture | **You** | Cost as a quality attribute; cost sections in ADRs; reference architectures with cost levers built in | Day-to-day optimisation |
| Platform | **Ankita** | Shared platform cost, allocation of shared costs, tag inheritance, Azure Policy | Teams' application spend |
| Product | **Gayatri** | Unit cost targets per product; deciding whether a feature is worth its cost | Infrastructure choices |
| Engineering | **Nitin**, **Mohit** and the 22 team leads | Their own usage, right-sizing, architecture fixes, responding to anomalies | Rate negotiations |
| Procurement | a procurement manager | Contracts with Microsoft and SaaS vendors | Usage |

> **Ivory tower alert:** If the FinOps lead or the architect starts **approving** every new resource, you've rebuilt the 9-week architecture review queue from [Chapter 1](#ea-what-is), only with money. FinOps sets **guardrails and visibility**. Teams keep the right to spend inside them.

> **Boundary check:** a persona table settles who decides, not who does the work. Vandana can advise the payments team to right-size Cosmos DB throughput, but if the team has no time in its sprint, nothing happens. Cost work needs a slot in the teams' own backlogs, agreed with their VP.

**Edge cases and exceptions:**

- **Spend nobody claims.** A subscription whose owner has left goes to the platform team's budget by default, with a 30-day deadline to find a real owner or shut it down. Defaults stop orphans growing.
- **Two personas in one person.** At a smaller company, the platform lead is often the FinOps practitioner too. That's fine, as long as someone outside platform checks the shared-cost split.

> **Mini-challenge:** Gayatri wants to launch a feature that will add about 0.3p to the cost per payment. Nitin's team says it's too expensive. Using the persona table, who decides?

<details><summary>Answer</summary>

Gayatri, as Product: the table gives Product the call on "whether a feature is worth its cost". Nitin's team owns how efficiently it's built, so their job is to give her an honest unit cost and any cheaper design. If the trade-off is large enough to move the company's cloud cost target, it goes to leadership: Sushant, or Anirudh.

</details>

### FOCUS: one language for every bill

**In plain English:** FOCUS is a shared format for cloud and SaaS bills. Once every vendor's data lands in the same columns with the same meanings, you can add them up, compare them and allocate them with one set of reports.

Every cloud and SaaS vendor used to invent its own billing format. Column names, cost definitions and discount handling were all different. A FinOps team spent most of its time translating.

**FOCUS** (the FinOps Open Cost and Usage Specification) fixes that. Think of it as a **universal plug adapter**: whatever the socket (Azure, another cloud, a SaaS vendor), the plug on your side is the same. Where the analogy breaks: an adapter changes the shape, not the voltage. FOCUS standardises column names and meanings, but each vendor still decides what it reports, so two vendors' figures can still differ in detail. FOCUS has had several ratified versions (v1.5 was released in December 2026), and exports often lag the newest one. Microsoft, AWS, Google Cloud and Oracle support it, and **Azure Cost Management exports can produce FOCUS-format data**.

The columns that matter most to an architect:

| FOCUS column | Plain English | Why you care |
|---|---|---|
| `BilledCost` | What appears on the invoice in that period | Matches what Kamini pays |
| `EffectiveCost` | Cost after discounts, with commitment purchases **amortised** across the usage they cover | The fair number to show teams |
| `ListCost` | What it would cost at public list price | Shows how much discounts save |
| `ContractedCost` | Cost at your negotiated rates | Shows negotiated savings separately |
| `ChargeCategory` | Usage, Purchase, Tax, Credit, Adjustment | Separates a Reservation purchase from day-to-day usage |
| `ServiceName`, `ServiceCategory` | What kind of service it is | Group compute, databases, storage, AI |
| `ResourceId`, `ResourceName` | The exact resource | The link back to an owner |
| `SubAccountId` | The Azure subscription | Matches your landing-zone structure |
| `RegionId` | Where it runs | Spot cross-region surprises |
| `CommitmentDiscountId` | Which Reservation or savings plan covered this usage | Commitment utilisation and coverage |
| `PricingCategory` | Standard, Dynamic (such as spot), Committed | Track how much of your usage is discounted |
| `Tags` | Your tags, as key-value pairs | The heart of allocation |

The column list grows between versions. Check the specification at focus.finops.org for the version your exports produce.

> **Aha!** The difference between **billed** and **effective** cost ends many arguments. If NexaCorp prepays a 3-year Reservation in month 6, the **billed** cost spikes in month 6 and the team that benefits looks "free" for three years. **Effective** cost spreads the purchase across the months it covers, so each team sees a fair, steady number. Show teams effective cost. Show Kamini both.

#### Worked example: billed against effective

Suppose, illustratively, NexaCorp prepays £36K in month 6 for a one-year commitment that covers the payments baseline:

| Month | Billed cost of the commitment | Effective cost shown to payments |
|---|---|---|
| Month 6 | £36K, all at once | £3K |
| Months 7 to 17 | £0 | £3K each month |
| Total over the year | £36K | £36K |

Billed cost makes month 6 look like a crisis and the other eleven look free. Effective cost gives the payments team the same £3K every month, which is the number their unit cost should carry.

> **Boundary check:** FOCUS fixes the format, not the allocation. Untagged spend is just as untagged in FOCUS columns, and a vendor that reports only monthly totals still gives you monthly totals. It also doesn't replace your own invoice reconciliation; finance still checks billed cost against the invoice.

**Edge cases and exceptions:**

- **Mixed versions.** Exports from different vendors, or from the same vendor over time, may produce different FOCUS versions. Pin the version in each export and map columns explicitly when it changes.
- **Credits and refunds.** These arrive as their own charge category, sometimes months later. Report them separately, or a team's unit cost jumps in the month a credit lands.

### Unit economics: the number that ends arguments

**In plain English:** divide what a capability costs by how much useful work it did. The result tells you whether you're getting better or worse at delivering each unit of value, whatever happens to the total.

A total bill can only go up or down. A **unit cost** tells you whether the business is getting **more efficient** or less. It's the cost of serving one unit of value: one policy, one payment, one active customer.

**The everyday analogy:** a car's fuel bill against its miles per gallon. A bigger fuel bill after a month of long trips is fine. A bigger bill for the same school run means something's wrong with the car. Unit cost is the miles per gallon.

To get there, you need a chain: **resources → owners → capabilities → business units of value**. That's exactly the capability map from [Chapter 2](#ea-capabilities), with money attached.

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

Here's how the first breakdown of the £400K looked once Vandana had grouped services. The numbers are **illustrative**.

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

Service type is a useful first view, but it doesn't answer Kamini's question. The next step allocates every pound to a **capability**, then divides by the business volume.

**Worked example (illustrative numbers):**

| Capability | Monthly cost after allocation | Business unit | Monthly volume | Unit cost | Six months ago |
|---|---|---|---|---|---|
| Payment processing | £162K | payment processed | 3.1 million | **5.2p** per payment | 3.9p (£100K for 2.56 million) |
| Policy administration | £118K | active policy | 412,000 | **28.6p** per policy | 27.9p |
| Customer onboarding and KYC | £46K | new customer onboarded | 3,800 | **£12.11** per onboarding | £11.40 |
| Claims (ClaimFlow integration) | £31K | claim handled | 6,200 | **£5.00** per claim | £4.95 |
| Shared and unallocated | £43K | — | — | — | — |
| **Total** | **£400K** | active SMB customer | 58,000 | **£6.90** per customer | £5.30 |

Now the story writes itself:

- Payment volume grew **21%**, but payment cost grew **62%**. Cost per payment went from 3.9p to 5.2p, a **33% rise**.
- Policy administration grew more or less in line with volume. It's fine.
- The cost per customer rose from £5.30 to £6.90, mostly because of payments.

So the answer to "which feature burns money?" is: **payments, and specifically the way it's built**, with two overlapping services, a debug logger and an over-provisioned database. That's the same duplication you found in Chapter 2, now with a price.

> **Aha!** Unit economics turn a finance problem into an **engineering** problem that engineers want to solve. Nobody gets excited about "cut £40K". A payments team gets very excited about "beat 4p per payment by quarter 3".

> 🔗 **Deep dive:** The step-by-step build of a cost-per-order metric, including how to pull order volume and cost into one dashboard, is covered in [Services · Ch 11 · Scale, reliability and cost — 10. FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters). This chapter stays at the portfolio level.

> **Watch out!** Pick unit metrics the business already uses. If Kamini's board pack talks about "active SMB customers", don't invent "cost per tenant-month". And keep it to **three to five metrics**. Twenty unit metrics are as unreadable as the raw bill.

> **Mini-challenge:** Next quarter, payment volume grows 10% and the payments team cuts its monthly cost from £162K to £150K. What's the new cost per payment, and how would you describe it to Kamini in one sentence?

<details><summary>Answer</summary>

Volume becomes 3.1 million × 1.1 = 3.41 million payments. Cost per payment = £150K ÷ 3.41 million ≈ **4.4p**, down from 5.2p, about 15% lower. One sentence for Kamini: "We processed 10% more payments for 7% less money, so each payment now costs 4.4p instead of 5.2p, and we're on track for the 4p target."

</details>

> **Boundary check:** a unit cost is only as fair as the allocation behind it. If the £43K of shared and unallocated spend grows, every capability's unit cost looks better than it is. Publish the unallocated share next to the unit costs, and don't set hard targets until allocation coverage is high.

**Edge cases and exceptions:**

- **Volume falls.** Fixed costs spread over fewer payments push unit cost up even when nobody did anything wrong. Show the fixed and variable parts separately when volume drops.
- **A capability serves several units.** Onboarding serves new customers and also re-verifies existing ones. Pick the unit the business reports, and note the other work in a footnote rather than inventing a blended unit.

### Tagging and cost allocation: walls first, sticky notes second

**In plain English:** decide who pays for each resource mainly by where it lives (which subscription), and use labels only for what location can't express. Then agree a fair rule for splitting the things everyone shares.

There are two ways to say who owns a resource on Azure:

- **Structure**: management groups, subscriptions and resource groups. These are **walls**. A resource can only sit in one room, and moving it is work.
- **Tags**: key-value labels on resources. These are **sticky notes**. They're flexible and cheap, but they fall off, get misspelt, and get forgotten.

The mistake is to rely on sticky notes alone. Vandana's rule, which you wrote into an ADR:

> **Allocate by structure where you can, by tags where you must.** One application landing zone subscription per product team and environment gives you most of the allocation for free. Tags then add the dimensions that structure can't: capability, cost centre, data classification.

That ties FinOps to the landing-zone design in [Chapter 7](#ea-governance). Subscription vending, where every team gets its own subscriptions from a template, is as much a FinOps tool as a governance one.

NexaCorp's mandatory tags are deliberately few:

| Tag | Example | Who sets it | Enforced how |
|---|---|---|---|
| `owner` | `team-payments-core` | The team, via IaC | Azure Policy **deny** on resource groups without it |
| `capability` | `payment-processing` | The team, from the capability map | Policy **deny** on resource groups; **modify** inherits it to resources |
| `costCenter` | `CC-4120` | Finance's list | Policy **deny**; values from an allowed list |
| `env` | `prod`, `staging`, `dev`, `sandbox` | IaC pipeline | Policy **deny** with allowed values |
| `dataClass` | `public`, `internal`, `confidential`, `pci` | The team, reviewed by security | Policy **audit** at first, then **deny** |

Five tags. Not twenty-five. Each one answers a question someone actually asks.

> **Watch out!** Tags don't apply backwards. A tag you add today doesn't change last month's cost data. And **not every Azure resource type or charge carries tags into cost data**. Some charges, such as certain marketplace purchases or some shared charges, may arrive untagged. That's why you need **tag inheritance** in Cost Management (it can apply subscription and resource group tags to the usage records of child resources) and **cost allocation rules** for whatever is left. Check the Cost Management docs for which charges support tags.

**Shared costs** are the hard part. NexaCorp's shared AKS clusters, hub network, Log Analytics workspace and Defender plans add up to about £86K a month. There are three common ways to split them:

| Method | How it works | Good for | Trap |
|---|---|---|---|
| **Even split** | Divide equally between consuming teams | Small, stable shared costs | Small teams subsidise big ones |
| **Proportional** | Split in proportion to each team's direct spend, or to a usage metric | Most shared platform costs | Teams that optimise their direct spend seem to "dodge" platform cost |
| **Fixed percentages** | An agreed table, reviewed quarterly | Costs nobody can measure fairly | The table goes stale |
| **Measured usage** | Split by a real usage metric: CPU requests in AKS namespaces, GB ingested per team in logs | Large, measurable shared platforms | Takes engineering effort to measure |

NexaCorp used **measured usage** for the two biggest shared costs (AKS by namespace CPU and memory requests; Log Analytics by GB ingested per team, using a `team` column added in the data collection pipeline) and **proportional** for the rest.

#### Worked example: why the split method mattered for logs

Take the £47K log bill and the payments area's share of it, using the page's own figures:

| Method | How the payments share is worked out | Payments sees | What the team learns |
|---|---|---|---|
| Proportional to direct spend | Payments is about 40% of allocated spend (£162K of £400K) | About £19K | "Logs cost us a share, like everyone" |
| Measured usage | GB ingested by the payments team | £31K | "Our debug logger is two-thirds of the company's log bill" |

The proportional split hides the logger inside an average, and other teams quietly pay for it. The measured split points straight at the cause.

> **Aha!** Measuring log ingestion per team was the single most effective FinOps change at NexaCorp. As soon as the payments team saw that **its** debug logger was £31K of the £47K log bill, they fixed it in two days. Nobody had to ask twice.

> **Boundary check:** structure-first allocation stops working when one subscription is genuinely shared, such as the hub network or a shared AKS cluster. That's where allocation rules and measured usage take over, and every rule you add is one more thing someone can dispute. Keep the rules few and published.

**Edge cases and exceptions:**

- **A resource moves teams.** Moving it between subscriptions changes ownership cleanly; editing a tag changes it only from that day forward. Last month's data still shows the old owner.
- **Charges that never carry tags.** Some marketplace and shared charges arrive untagged. Give them a named owner through a cost allocation rule, rather than leaving them in "unallocated" for ever.

> **Mini-challenge:** A team asks to add a sixth mandatory tag, `project`, "so we can see the cost of each initiative". What do you ask before you agree?

<details><summary>Answer</summary>

Who will use it, and for what decision? If someone reports cost per project monthly and acts on it, it may earn a place, probably as an optional tag first. If not, it becomes the tag nobody maintains, and wrong tags are worse than none. Also check whether structure already answers it: if each initiative has its own resource group, the cost is already visible without a new tag.

</details>

### Showback vs chargeback, and the chargeback wars

**In plain English:** showback shows each team its own costs; chargeback actually moves those costs into the team's budget. Start with showback, and only charge back when the numbers are trusted.

Once costs are allocated, you have to decide what to **do** with them.

- **Showback**: each team **sees** its costs, trends and unit costs. Nobody's budget changes. It's a mirror.
- **Chargeback**: each team's costs are **moved into its budget** in the general ledger. It's an invoice.

**The everyday analogy:** a shared flat with one energy bill. Showback is a smart meter on each person's room, so everyone can see their heater's share. Chargeback is splitting the bill by those meters. If the meters are wrong, chargeback doesn't save energy; it starts arguments about the meters.

Chargeback sounds more grown-up. It often isn't. Here's how allocation maturity usually grows, and what can go wrong.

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

**Chargeback wars** happen when teams spend more energy arguing about the allocation rules than reducing cost. You can recognise them by these signs:

- Engineers move resources between subscriptions to change who pays, without changing what runs.
- Teams refuse to use the shared platform because "platform overhead" lands on their budget, then build their own cluster. That costs the company **more**.
- The monthly review becomes a debate about the split of the shared log workspace, and nobody talks about unit cost.
- Finance spends days each month on journal entries for £300 differences.

> **War story:** In month 7, Mohit's team discovered that the proportional split charged them 18% of shared AKS cost while their pods used 6% of the cluster. Instead of raising it, they quietly asked for their own AKS cluster "for isolation". Ankita caught it in the subscription vending queue. The fix was the measured-usage split by namespace, not a new cluster. A second cluster would have added about £9K a month of baseline cost to save Mohit's team £5K of allocation.

NexaCorp's rule, agreed between Vandana, Kamini and Sushant:

| Spend type | Treatment |
|---|---|
| A team's direct spend in its own subscriptions | **Showback with targets** now; chargeback from year 2 if the data stays trustworthy |
| Shared platform spend | **Showback only**, allocated by measured usage; owned centrally by Ankita's budget |
| Commitment purchases | Owned centrally; teams see the **effective** (amortised) cost |
| AI model usage | Showback per team and per use case, with hard monthly caps on pilots |

> **Ivory tower alert:** Chargeback is a finance tool, not an engineering one. If you introduce it before tags, inheritance and shared-cost rules are trusted, you're punishing teams for data quality problems they didn't create.

> **Boundary check:** chargeback changes behaviour only if teams control their spend and their budgets are real. If a team can't choose its architecture, or its budget is topped up whenever it runs over, chargeback adds journal entries and nothing else.

**Edge cases and exceptions:**

- **A team's success raises its costs.** A team that wins more customers pays more under chargeback. Pair chargeback with unit cost targets, so growth isn't mistaken for waste.
- **Commitment savings land unevenly.** If one team's steady workload earns most of the discount, decide openly whether it keeps the saving or shares it. Otherwise teams compete for commitment coverage.

### Budgets, forecasts and anomaly alerts

**In plain English:** budgets set the limit, forecasts warn you before you hit it, and anomaly alerts catch sudden spikes. Each warning should reach the person who can act on it, fast enough to matter.

**The everyday analogy:** a car dashboard. The fuel gauge shows how far you can go (forecast), the low-fuel light says you're nearly out (actual spend), and the engine warning light says something is wrong right now (anomaly). Where the analogy breaks: a car's warning lights are instant. Cost data can arrive a day late, so a cost alert is more like a letter from the garage.

A budget that only fires at the end of the month is a post-mortem. You want three different signals, each sent to a different person:

| Signal | What it catches | Sent to | Response time |
|---|---|---|---|
| **Forecast alert**: "at the current rate you'll hit 110% of budget" | Steady drift | Team lead and Vandana | Within the week |
| **Actual-spend alert** at 50%, 80% and 100% of budget | Overspend already happening | Team lead; at 100%, the VP | Within two days |
| **Anomaly alert**: daily spend outside the expected range | A sudden spike: a runaway loop, a misconfiguration, a new resource left on | The owning team's on-call channel | Same day |

Here's how an anomaly flows through NexaCorp in practice.

```mermaid
sequenceDiagram
  participant CM as Cost Management
  participant OC as Payments on-call
  participant VS as Vandana
  participant NA as Nitin
  participant KS as Kamini
  CM->>OC: Anomaly alert, Log Analytics up 4x since Tuesday
  OC->>OC: Check recent deploys and diagnostic settings
  OC->>VS: Root cause is a verbose logger enabled in release 2.41
  VS->>OC: Estimated impact £6K this month if fixed today
  OC->>OC: Hotfix ships, ingestion back to normal by evening
  VS->>NA: Summary with cause, impact and fix
  NA->>KS: Forecast update, no budget change needed
  Note over VS,OC: Runbook updated with a log-level check in the release checklist
```

> **Watch out!** Anomaly detection in Cost Management works on cost data that can arrive **hours, sometimes a day or more, after usage**, depending on the service. Cost alerts aren't a substitute for operational alerts. If a runaway Function can burn serious money in an hour, protect it with a **technical** limit (a max scale-out count, an API Management quota, a daily cap on a Log Analytics workspace) as well as a cost alert.

#### Worked example: when does the forecast alert fire?

Illustratively, give the payments subscriptions a £150K monthly budget. By day 10 of a 30-day month they've spent £60K. A simple linear forecast is £60K × 30 ÷ 10 = £180K, which is 120% of budget. The forecast alert at 110% fires on day 10, twenty days before the month-end alert would have. Real forecasts weigh recent days and patterns, so check how your tool calculates them.

> **Boundary check:** a forecast built on last month's pattern is blind to planned change. A launch or a migration month will trip forecast alerts all month. Raise the budget for that month in advance, with a note, instead of training teams to ignore the alert.

> **Mini-challenge:** An anomaly alert fires on Saturday at 09:00 for an AI pilot. Under the runbook, what severity is it if daily cost is 4× expected, and what's the first thing on-call does after acknowledging it?

<details><summary>Answer</summary>

More than 3× expected is **S1**: a 4-hour response with the team's on-call and Vandana. After acknowledging, they locate the resource and meter, and if spend is still climbing, they **contain** it with a technical limit, such as the API Management quota on the pilot's route. The weekend war story is exactly why the alert goes to on-call, not a shared mailbox.

</details>

### Commitment-based discounts: Reservations and savings plans

**In plain English:** you promise to use a certain amount of capacity or spend for one or three years, and you pay a lower rate in return. It's only a saving if you keep using what you promised.

Cloud providers give you a discount if you **commit** to steady usage for one or three years. On Azure there are two main instruments:

| | **Azure Reservations** | **Azure savings plan for compute** |
|---|---|---|
| Analogy | A season ticket for a **specific seat** at a specific stadium | A prepaid card that gives you a discount at **any shop in the chain** |
| You commit to | A specific resource type in a specific region, such as a VM family, a database or a storage capacity | A fixed **hourly spend** on eligible compute, across regions and many compute services |
| Discount | Usually deeper | Usually smaller, in exchange for flexibility |
| Best for | Very stable workloads that won't change family or region: a core SQL database, a baseline AKS node pool | Compute that moves between VM sizes, regions or services as you modernise |
| Covers | Many services beyond VMs, such as some databases and storage (check the docs per service) | Eligible compute services such as VMs, App Service plans and Functions Premium (check the current list) |
| Risk | Your architecture changes and the seat is empty | You commit to an hourly spend you no longer reach |

Exchange and cancellation rules exist but have limits and have changed over time. Check the current docs before you rely on them.

Two numbers tell you whether your commitments are healthy, and you need **both**:

- **Utilisation**: of what you **bought**, how much did you **use**? NexaCorp's old Reservations were at **41%**: they were paying for 100 seats and sitting in 41.
- **Coverage**: of your **eligible steady usage**, how much is **covered** by a commitment? NexaCorp's coverage was about **22%**: most steady compute was still paying the full on-demand rate.

Low utilisation means you **over-bought** or bought the **wrong thing**. Low coverage means you're **leaving discounts on the table**. NexaCorp had both problems at once, which is common after a modernisation.

Here's how both numbers can be bad at once, in illustrative units. Say NexaCorp's eligible steady compute is 100 units an hour, every hour. The old Reservations bought 54 units, but only 22 match workloads that still exist. Utilisation is 22 ÷ 54 ≈ 41%: most of what was bought is wasted. Coverage is 22 ÷ 100 = 22%: most of the steady usage still pays full price. One bad purchase gives you both problems.

Use stability and planned architecture change to pick the instrument for each workload.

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

> **Aha!** Commitments and architecture are linked. If your roadmap from [Chapter 5](#ea-tech-strategy) says "payments moves from VMs to AKS on a different VM family in quarter 3", a 3-year VM Reservation for payments today is a bet **against your own roadmap**. That's why the architect should sign off commitment proposals, not just Finance.

> **Mini-challenge:** NexaCorp has a steady baseline of compute that never drops below a certain level, plus peaks at month-end that are about 60% higher. Vandana proposes covering **100% of the peak** with a savings plan "to maximise the discount". What's wrong with that?

<details><summary>Answer</summary>

A savings plan is an **hourly** commitment. Outside the month-end peak, NexaCorp would only use about 1 ÷ 1.6 ≈ 62% of the committed spend each hour, and the rest is wasted. Utilisation would collapse for most of the month. Commit to the **floor** (the baseline that runs every hour), or slightly below it, and let autoscale plus pay-as-you-go handle the peak. Then review monthly and add commitments in small slices as the floor rises.

</details>

> **Boundary check:** commitments discount the bill you already have; they don't make the architecture any cheaper. Buy them after right-sizing and switching off idle resources, or you lock in a discount on waste. And they're a financial commitment, so the accounting treatment is Kamini's call, not the architect's.

**Edge cases and exceptions:**

- **A merger or a big migration is coming.** Shorten terms, commit less, and prefer savings plans until the target platform is known.
- **The floor is falling.** If consolidation will shrink steady usage, commit below today's floor, as Template 4 does at 85%, and add more in small slices later.

### The architectural cost levers

**In plain English:** the biggest savings come from changing what runs, not from the price you pay for it. Turn off what's idle, shrink what's oversized, scale with demand and cut the hidden data charges, in roughly that order.

**The everyday analogy:** cutting a home energy bill. Switch off the lights in empty rooms and fix the draughts before you haggle over the tariff. A cheaper rate on a house with the windows open is still a waste.

Rate discounts can save a meaningful percentage. **Architecture** decides the number you're discounting. As the architect, this is where you add the most value. Here are the levers NexaCorp used, roughly in the order Vandana recommends trying them.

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

Most resources are sized for a guess made on day one. Azure Advisor flags under-used VMs and databases. A practical rule: size to the **measured peak plus headroom**, not to the theoretical maximum. NexaCorp's policy-admin SQL databases ran at under 20% of their provisioned capacity for six months. Halving them moved nothing on latency.

> **Watch out!** Right-size on **peak**, not average. A database that averages 15% CPU but hits 85% during month-end billing runs can't be halved. Look at a few months of data, including month-end, before you cut.

#### Autoscale

Autoscale turns fixed cost into variable cost. Scale out on real demand signals (queue length, requests per second), scale in when the peak passes, and set **maximums** so a bug can't scale you to the moon.

> 🔗 **Deep dive:** How to set autoscale rules with limits that protect the database is covered in [Services · Ch 11 · Scale, reliability and cost — 1. Autoscale every compute tier, with limits that protect the database](#services-scale/h-1-autoscale-every-compute-tier-with-limits-that-protect-the-database). Autoscale modes and their trade-offs are in [System Design · Ch 3 · Scaling out and statelessness — Autoscaling: a thermostat for servers](#sd-scaling/h-autoscaling-a-thermostat-for-servers).

#### Serverless vs always-on vs committed

Serverless (Azure Functions on a consumption-based plan, Container Apps scaling to zero) is cheapest when load is **spiky or low**. Always-on compute with a commitment is cheapest when load is **steady and high**. There's a break-even point between them, and it moves as volume grows. NexaCorp's quote engine handles bursts during UK business hours and almost nothing overnight. It's a natural serverless fit. The payments core runs a steady baseline all day, so committed AKS capacity wins.

> 🔗 **Deep dive:** The full comparison of App Service, Functions, Container Apps and AKS, including the hidden costs, is in [Services · Ch 8 · Where do services live? — Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see). Scale-to-zero trade-offs such as cold starts are covered in [System Design · Ch 3 · Scaling out and statelessness — Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum).

#### Storage tiers and lifecycle

Azure Blob Storage has access tiers (hot, cool, cold and archive). Cheaper tiers trade lower storage cost for higher access cost and, for archive, retrieval delay. NexaCorp keeps seven years of policy documents for regulatory reasons, but reads almost none after year one. A **lifecycle rule** that moves documents to cooler tiers by age, and to archive after a set period, cut storage cost without any code change.

> 🔗 **Deep dive:** A worked lifecycle rule is in [System Design · Ch 10 · Blobs, search and data pipelines — A lifecycle rule](#sd-data-pipelines/h-a-lifecycle-rule), and storage tiering at very large scale is in [System Design · Case 5 · Video upload and streaming — Deep dive 6 · Storage tiering and retention: taming 255 PB](#sd-case-video/h-deep-dive-6-storage-tiering-and-retention-taming-255-pb).

#### Data egress and cross-region traffic

Data moving **out** of Azure to the internet, and data moving **between** regions, is charged. It's easy to miss because it doesn't appear as a resource. NexaCorp's "DR" read replica in a second region replicated continuously, and a reporting job in the primary region accidentally read from it. That doubled the cross-region traffic. The fix was an RPO and RTO decision first (what does the business actually need?), then the right DR pattern.

> 🔗 **Deep dive:** Choosing a DR strategy by cost and recovery targets is covered in [System Design · Ch 11 · Multi-region and disaster recovery — The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof). Estimating egress is covered in [Numbers every engineer should know — Worked estimate 2: video uploads, storage and egress](#sd-numbers/h-worked-estimate-2-video-uploads-storage-and-egress).

#### Log ingestion

Observability data is often the **fastest-growing line** on a cloud bill, because every new service adds logs and nobody removes any. The levers are:

- sensible log levels in production;
- **sampling** for traces;
- filtering or transforming data at ingestion with data collection rules;
- cheaper log tiers (such as Basic or Auxiliary logs, depending on the table) for high-volume, rarely queried data;
- commitment tiers on the workspace once volume is steady;
- shorter interactive retention, with archive for compliance.

Plan tiers and features change, so check the current Azure Monitor docs.

> 🔗 **Deep dive:** Concrete techniques are in [Services · Ch 4 · Observability and correlation IDs — Step 11: keeping the telemetry bill boring](#services-observability/h-step-11-keeping-the-telemetry-bill-boring) and [Services · Ch 4 · Observability and correlation IDs — Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything).

#### Dev/test environments that sleep

NexaCorp had 11 non-production environments running 168 hours a week. Engineers used them about 55 hours a week. Turning them off outside UK working hours and at weekends cuts their running time by about **two-thirds**:

- Running hours drop from 168 to about 55 a week, so they run 55 ÷ 168 ≈ 33% of the time.
- Compute that can be stopped (VMs, AKS node pools, App Service plans scaled to zero instances where supported) is cut by up to about 67%.
- Storage, databases that can't be paused, and some networking still run, so the saving on the **whole** environment is lower: about **£34K** of the £61K in NexaCorp's case (illustrative).

Add **Azure Dev/Test pricing** for eligible non-production subscriptions, and ephemeral environments that are created per pull request and destroyed after merge.

> **Try this Monday:** List every non-production environment with its monthly cost and the last time someone deployed to it. Anything with no deploy in 30 days goes on a "delete in two weeks unless someone objects" list. You'll be surprised how few people object.

#### AI token costs

AI is NexaCorp's newest and fastest-growing scope. Model usage is billed by tokens (or by provisioned throughput), and costs scale with prompt size, context length, output length and the number of calls an agent makes. The enterprise-level moves are:

- route all model traffic through an **AI gateway** (for example Azure API Management) to meter per team and enforce quotas;
- give each pilot a **hard monthly cap**;
- track **cost per AI-assisted outcome** (per claim summarised, per support ticket deflected), not just total tokens;
- pick the smallest model that meets the quality bar.

> 🔗 **Deep dive:** Token maths, provisioned vs pay-as-you-go break-even and every lever that cuts an AI bill are covered in [Azure AI Playbook · Tokens and cost engineering](#azure-tokens-cost), especially [Part 6: Every lever that cuts the bill](#azure-tokens-cost/h-part-6-every-lever-that-cuts-the-bill) and [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team). An enterprise AI showback design is in [Agentic SDLC · Ch 9 · The enterprise playbook — the FinOps section](#agentic-enterprise/h-bhavna-s-finops). Data and AI governance for these pilots is the subject of [Chapter 8](#ea-data-ai).

Here's the summary table you took to Kamini at the end of month 5. The numbers are **illustrative** monthly run-rate savings.

| Lever | Owner | Effort | Run-rate saving | Risk |
|---|---|---|---|---|
| Non-prod off nights and weekends | Ankita + teams | Low | about £34K | Low: a few engineers need an "on" button |
| Fix the payments debug logger; Basic logs for high-volume tables | Payments team | Low | about £28K | Low |
| Right-size policy-admin SQL and over-provisioned Cosmos DB throughput | Policy and payments teams | Medium | about £22K | Medium: test month-end first |
| Re-plan commitments: new savings plan for the compute floor, let mismatched Reservations be exchanged where allowed | Vandana + you | Medium | about £25K | Medium: depends on roadmap |
| Remove the unread DR replica; adopt a DR pattern that meets the agreed RPO | Payments + you | Medium | about £9K | Medium: needs an RPO and RTO decision |
| Storage lifecycle rules on documents | Policy team | Low | about £6K | Low |
| Caps and a gateway for AI pilots | Tanuja + you | Medium | stops £14K growing 30% a month | Low |
| Consolidate the two payment services | Nitin + Mohit | High | about £20K, plus the people cost of running two services | High: see Chapter 2 |
| **Total** | | | **about £144K a month** | |

Kamini read it, then asked one more question: "How do we stop it creeping back?" That's the **Operate** phase and the maturity model.

> **Boundary check:** every lever trades something. Right-sizing trades headroom, autoscale trades warm capacity for cold starts, cooler storage trades cheap storage for expensive reads, and fewer logs trade cost for evidence during an incident. Cost targets never override the agreed SLOs, RPO and RTO.

**Edge cases and exceptions:**

- **Archive-tier reads.** A regulator's request for a seven-year-old document from archive storage takes hours to retrieve and costs more per read. Keep a "likely to be requested" set in a cooler tier, not archive.
- **Cutting logs before an audit.** Lowering retention saves money until someone needs last quarter's evidence. Check retention rules with Jagdish before moving a table to a cheaper plan.
- **Autoscale without a maximum.** A retry storm scales you out and up the bill at the same time. Every autoscale rule needs a ceiling, as the runbook's common causes list warns.

> **Mini-challenge:** A new reporting service runs on a large always-on App Service plan. It's busy for 2 hours each morning and idle the rest of the day. Which lever do you reach for first, and which one should you not use yet?

<details><summary>Answer</summary>

Follow the flowchart: the service is used, but load varies a lot, so **autoscale or serverless** comes first, perhaps a scheduled scale-down outside the morning window or a move to a plan that scales to zero. Don't buy a **commitment** for it yet. A commitment discounts steady usage, and this service is steady for only 2 hours in 24. Commit after the shape has settled, and only to the floor.

</details>

### FinOps maturity: crawl, walk, run

**In plain English:** maturity describes how much process each FinOps capability needs right now. You can be advanced in one area and just starting in another, and that's normal.

The FinOps Foundation uses **crawl, walk, run** to describe maturity. It's not a ranking to show off. It's a reminder to apply **just enough** process for where you are, capability by capability. You can be at "run" for anomaly response and "crawl" for SaaS.

**The everyday analogy:** learning to drive. You don't practise motorway merging before you can do a hill start, and a good driver on motorways may still be nervous about parallel parking. Skills grow one at a time, in the order you need them.

| Capability | Crawl | Walk | Run |
|---|---|---|---|
| Allocation | Some tags, manual spreadsheet | Mandatory tags enforced, inheritance on, about 90% allocated | Above 95% allocated, shared costs split by measured usage |
| Reporting | Monthly invoice review | Weekly showback per team, FOCUS data in a hub | Daily unit costs in team dashboards |
| Unit economics | None | Three or four unit costs reviewed monthly | Unit cost targets in product OKRs and in ADRs |
| Commitments | Ad hoc purchases | Quarterly review, coverage and utilisation tracked | Rolling small purchases, high utilisation, roadmap-aware |
| Anomalies | Found on the invoice | Alerts to a shared channel | Alerts to the owning team's on-call, with a runbook |
| Architecture | Cost is an afterthought | Cost section in every ADR | Cost is a fitness function tested in CI for key services |

Here's NexaCorp's actual journey, from the email in month 5 to year 2.

```mermaid
timeline
  title NexaCorp FinOps journey
  section Crawl
    Month 5 : Kamini's email : Bill and tag audit : Vandana joins
    Month 6 : Tagging standard and Azure Policy : FOCUS exports to a FinOps hub : Non-prod schedules
  section Walk
    Month 7 : Showback by capability : First three unit costs : Measured AKS and log split
    Month 8 : Commitment re-plan : Anomaly runbook live : AI gateway and caps
    Quarter 4 : Monthly FinOps review routine : Cost section added to the ADR template
  section Run
    Year 2 : Unit cost targets in product OKRs : Chargeback for direct spend : Cost tests in CI for payments
```

And here's how it felt to a stream-aligned team, which is the real measure of success.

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

> **Aha!** The dip in month 6 is normal. Showing a team its costs for the first time feels like an accusation. Vandana handled it with a simple rule: **no names in the all-hands chart, only capabilities, and every team gets its numbers privately one week before anyone else sees them.**

> **Boundary check:** maturity isn't a target in itself. "Run" for commitments makes sense at £400K a month of steady compute; at a tenth of that, "walk" is the right answer for years. Move a capability up only when the next level would change a decision.

## Boundaries, trade-offs and anti-patterns

### When to use it

FinOps is worth a named practice, not just a quarterly glance at the invoice, when one or more of these is true:

| Trigger | Typical threshold | NexaCorp |
|---|---|---|
| Cloud spend is material to margin | Cloud is more than a few percent of revenue, or more than one or two engineers' salaries a month | Yes: £400K a month |
| Spend grows faster than the business | Cloud growth outpaces revenue or volume growth for two quarters running | Yes: 3× faster |
| Many teams can provision | More than about 5 teams with their own subscriptions or clusters | Yes: 22 teams |
| Shared platforms exist | Shared clusters, networks or log workspaces that nobody "owns" financially | Yes |
| Commitments are on the table | Steady usage large enough that discounts matter | Yes |
| New variable-cost scopes appear | AI usage, SaaS with usage-based pricing | Yes: AI pilots, NotifyHub |

**Rule of thumb for staffing:** below about 5 teams, a part-time owner (often the platform lead) is enough. Between about 5 and 30 teams, a dedicated FinOps lead plus a champion in each team. Beyond that, a small central team. Check the FinOps Foundation's guidance for more detailed benchmarks.

### When NOT to use it (or not yet)

| Situation | Why heavy FinOps hurts | Do this instead |
|---|---|---|
| A seed-stage startup spending a few thousand pounds a month | Engineer time costs more than the possible saving | A budget alert and a monthly look at the top five costs |
| A product still searching for product–market fit | Optimising unit cost of a feature nobody wants is waste | Cap spend; optimise once usage is real |
| A one-off migration month | The bill is temporarily double while you run old and new side by side | Budget for the overlap; review after cut-over |
| Teams with no control over their spend | Showing them a bill they can't change only frustrates them | Fix the ownership model first, or show it to whoever can change it |
| Before tags and allocation are trusted | Chargeback on bad data starts wars | Showback only, and fix the data |

> **Ivory tower alert:** The classic failure is a FinOps team that acts as a **toll booth**: every new resource needs a cost approval, every architecture review adds a "cost sign-off", and teams wait days to create a storage account. You've traded a cloud bill problem for a delivery speed problem, and Gayatri will rightly call you a bottleneck. Guardrails (policy, budgets, caps) are automatic. Approvals are for **commitments** and unusually large new spend, not for everyday work.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Guardrail |
|---|---|---|
| **Optimising to the bone** | Removing redundancy, DR or headroom to hit a cost target; an outage costs more than a year of savings | Cost targets never override agreed SLOs, RPO or RTO. Cost is a trade-off, not a winner |
| **Cost police** | FinOps lead names and shames teams in all-hands | Private numbers first; public charts by capability, not by person |
| **Commitment lock-in** | 3-year Reservations block a planned migration | Architect signs every commitment proposal; commit to the floor; prefer savings plans during modernisation |
| **Tag bureaucracy** | 25 mandatory tags, half of them wrong | Five mandatory tags; structure first; more tags only when someone will use them |
| **Gamed unit metrics** | Teams move costs into "shared" to improve their unit cost | Track the unallocated and shared share; publish it |
| **Saving theatre** | Celebrating "list price savings" that were never going to be paid | Report savings on **effective** cost, against a baseline both Finance and engineering agree |
| **Forgetting the denominator** | Celebrating a lower bill while volume fell faster | Always show unit cost next to totals |
| **Ignoring people cost** | Spending three engineer-months to save £500 a month | Estimate engineering effort in every optimisation; skip the ones with poor payback |

> **Watch out!** A falling cloud bill is not automatically good. If NexaCorp's bill drops 10% because payment volume dropped 25%, unit cost went **up**. Never present a total without its unit cost beside it.

> **Mini-challenge:** In year 2, the payments team proposes removing the second-region standby entirely to hit its 4p target. The agreed RPO for payments is 15 minutes (illustrative). What do you say?

<details><summary>Answer</summary>

No, not as proposed. That's the "optimising to the bone" failure mode: cost targets never override agreed RPO and RTO. Ask what the cheapest pattern is that still meets a 15-minute RPO, using the DR ladder, and whether the target itself should be revisited with the business. If the business accepts a weaker RPO, record it in an ADR; then the saving is a decision, not a gamble.

</details>

### How to choose: one rule

> **Make cost visible and owned before you make it smaller, and only make it smaller where the unit cost is getting worse or the spend buys no value.**

In practice: Inform until at least 80–90% of spend has an owner. Optimize the top three unit-cost problems, not the top three line items. Operate with automatic guardrails, and keep human approvals for commitments and unusually large new spend.

## Templates and artefacts

All five templates are filled in with NexaCorp content. Copy them and replace the details. They also live in the [template library](#ea-templates).

### Template 1: tagging standard

```markdown
# NexaCorp Azure tagging standard (v1.2)

Owner: Vandana Shetty (FinOps) · Approver: Ankita Bhosale (Platform) · ADR: ADR-031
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

Chair: Vandana Shetty · Attendees: Kamini Sarin, Sushant Grover, Ankita Bhosale,
you (architecture), Gayatri Khanna or a product delegate, the five largest team leads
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

Capability owner: Nitin Ahluwalia · Engineering lead: Mohit Chawla · FinOps: Vandana Shetty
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
1. Two overlapping payment services (consolidation in progress, ADR-027)
2. Cosmos DB provisioned throughput sized for a peak that happens 2 days a month
3. Log volume per payment (now 0.4 KB, was 3.1 KB)

## Next three actions
| Action                                          | Expected effect   | Owner  | Due     |
|-------------------------------------------------|-------------------|--------|---------|
| Autoscale Cosmos DB throughput for month-end    | −0.2p per payment | Mohit  | Month 9 |
| Retire legacy payment-service-b endpoints       | −0.3p per payment | Nitin  | Month 10|
| Move receipt PDFs to cool tier after 30 days    | −0.02p            | Mohit  | Month 9 |
```

### Template 4: commitment-purchase proposal

```markdown
# Commitment proposal CP-004 — Compute savings plan for the payments and policy floor

Proposer: Vandana Shetty · Architecture review: you · Finance approval: Kamini Sarin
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
3. Do NOT buy 3-year terms until the payments consolidation (ADR-027) lands.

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
Approved by Kamini Sarin and Sushant Grover. Accounting treatment confirmed with Finance:
effective (amortised) cost shown to teams.
```

### Template 5: cost-anomaly runbook

```markdown
# Runbook: cost anomaly response

Owner: Vandana Shetty · Applies to: every production and non-production subscription
Trigger: Cost Management anomaly alert, budget forecast alert, or a FinOps hub threshold query

## Severity
| Severity | Definition (daily effective cost vs expected)    | Response time | Who                    |
|----------|--------------------------------------------------|---------------|------------------------|
| S1       | > 3× expected, or > £5K/day above expected       | 4 hours       | Team on-call + Vandana |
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
7. **Communicate**: one-paragraph summary to the VP; Kamini only if forecast changes.
8. **Learn**: add a preventive check (policy, pipeline check or alert) and log it.

## Common causes at NexaCorp
- Log level left at debug after an incident
- Autoscale max set too high, combined with a retry storm
- A non-prod environment's schedule tag removed
- An AI pilot looping on tool calls
- A new cross-region dependency
```

## The Microsoft and Azure ecosystem

Here's how NexaCorp's FinOps practice maps to Microsoft tooling.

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
| Normalised data | **Cost Management exports** in **FOCUS** format, on a schedule, to a storage account | The single source for every report |
| Data platform | **FinOps hubs** from the open-source **FinOps toolkit**, built on **Azure Data Explorer** and Data Lake Storage (or Microsoft Fabric in newer versions; check the docs) | Long history, KQL queries, unit-cost joins with business volumes |
| Reports | **Power BI reports** from the FinOps toolkit (cost summary, rate optimisation and others) | Monthly review pack, team showback |
| Allocation | **Tag inheritance** and **cost allocation rules** in Cost Management | Pushing resource group tags to usage; splitting shared subscriptions |
| Guardrails | **Azure Policy**: built-in definitions such as "Require a tag on resource groups" (deny) and "Inherit a tag from the resource group if missing" (modify) | Enforcing the tagging standard |
| Budgets and alerts | **Budgets** with actual and forecast thresholds; **anomaly alerts**; **action groups** in Azure Monitor | Routing alerts to team on-call channels |
| Recommendations | **Azure Advisor** cost recommendations; the toolkit's optimisation workbook | Right-sizing and idle resource lists |
| Rate optimisation | **Azure Reservations**, **Azure savings plan for compute**, **Azure Hybrid Benefit**, **Dev/Test pricing**, **spot VMs** | The commitment portfolio and non-prod pricing |
| Architecture reviews | **Well-Architected Framework** cost optimisation pillar and **Azure Well-Architected Review** | Cost questions in ADRs and design reviews |
| Operating model | **Cloud Adoption Framework** guidance on cost management | The FinOps operating model and roles |
| Capability-to-cost link | EA repository tools such as **SAP LeanIX** or **Ardoq** | Mapping applications to capabilities and, depending on product features and integrations, to cost data. Check what your edition supports |

A tagging policy, assigned at the NexaCorp landing zones management group, looks like this (shape only; use the built-in definition where one exists):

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

And a FinOps hub query for cost per capability, which Vandana joins with business volumes in Power BI. Function and column names depend on your hub version, so check the FinOps toolkit docs:

```kusto
Costs()
| where ChargePeriodStart >= startofmonth(ago(30d))
| extend capability = tostring(Tags['capability'])
| summarize EffectiveCost = sum(EffectiveCost) by capability, bin(ChargePeriodStart, 1d)
| order by EffectiveCost desc
```

> **Try this Monday:** Turn on a scheduled **FOCUS** export from Cost Management for your largest billing scope today, even before you build a hub. Cost data history is the one thing you can't create retrospectively, and in three months you'll want it.

> **Boundary check:** the tools give you data, alerts and recommendations, not decisions. Advisor will happily recommend resizing a database that's quiet all month except during month-end billing. Every recommendation still goes past the owning team, with a look at peak usage first.

**Edge cases and exceptions:**

- **Billing account types differ.** Which exports, scopes and connectors are available depends on your agreement type. Check the docs for yours before designing the hub.
- **Cost data lags.** Exports and the hub can be a day or more behind usage. Fast-moving risks still need technical limits.

> 🔗 **Deep dive:** Showback queries in KQL for AI usage are in [Agentic SDLC · Ch 9 · The enterprise playbook — 7. KQL: showback, throttling and an audit detection](#agentic-enterprise/h-7-kql-showback-throttling-and-an-audit-detection). AI budgets and alerts are in [Azure AI Playbook · Tokens and cost engineering — Part 7: Budgets, monitoring and chargeback](#azure-tokens-cost/h-part-7-budgets-monitoring-and-chargeback).

## War stories

> **War story:** **The Reservation nobody could use.** Two years before you arrived, a previous platform lead bought 3-year Reservations for a VM family to "save 40%". Six months later, the team moved those workloads to AKS on a different VM family, and nobody told Finance. For eighteen months, NexaCorp paid for capacity nobody used. Utilisation was 41%, and the "saving" was a loss. **Lesson:** commitments are architecture decisions. Every commitment proposal now goes through you, and the ADR template has a line: "Does this change affect any commitment?"

> **War story:** **The dashboard that started a war.** In month 6, an engineer built a beautiful leaderboard of "most expensive teams" and posted it in the engineering channel. Payments was top. Nitin's team spent two weeks proving that a third of "their" cost was shared platform cost wrongly allocated to them, which was true. The real savings work stopped. Vandana took the leaderboard down and replaced it with private team views plus a public chart **by capability and unit cost**. **Lesson:** public totals by team create defensiveness; private numbers plus public unit costs create improvement.

> **War story:** **The weekend that saved a quarter.** In month 8, a test of a new claims summarisation agent ran over a Friday night with no cap. It retried a failing tool call in a loop. By Saturday morning, it had spent more than the pilot's entire monthly budget. The anomaly alert fired, but it went to a shared mailbox nobody read at weekends. Since then, every AI pilot sits behind the API Management gateway with a hard quota, and anomaly alerts go to the owning team's on-call rota. **Lesson:** cost alerts are slow; **technical limits are instant**. Use both.

## Interview corner

**Q1. A CFO asks you, "Which feature is burning our cloud money?" You have a week. What do you do?**

Don't start cutting. In week 1, get the bill into a normalised form (a FOCUS export), measure how much spend has an owner, and group by subscription and the best tags you have. Map the allocated spend to the capability map, and divide by the three business volumes the board already uses: for NexaCorp, payments, policies and active customers. Present unit costs with a six-month trend, show where unit cost is getting **worse**, and propose the top three fixes with owners, savings and risks. Then set up the routine (showback, a monthly review, anomaly alerts) so the answer stays current. More in [Interview bank · Tier 2](#ea-interview-tier2).

**Q2. Showback or chargeback?**

Showback first, always. Chargeback only works when allocation is trusted, shared costs are split by rules that teams accept, and teams actually control their spend. Otherwise you get chargeback wars: teams optimise the allocation, not the architecture. Many companies stay with showback plus unit cost targets and never need full chargeback. If you do chargeback, start with **direct** spend only and keep shared platform cost central.

**Q3. Reservations vs savings plans: how do you choose, and how do you know it's working?**

Reservations give deeper discounts for a specific resource type and region. Savings plans give smaller discounts but follow compute across services and regions. Choose Reservations for workloads that won't change shape for the term, and savings plans while you're modernising. Commit to the **floor** of usage, not the average or the peak. Track **utilisation** (are we using what we bought?) and **coverage** (how much steady usage is discounted?). You need both to be healthy.

**Q4. How do you stop FinOps becoming an architecture bottleneck?**

Make guardrails automatic (tag policies, budgets, caps, scale limits) and keep human approvals for commitments and unusually large new spend. Put a short cost section in the ADR template instead of a separate cost review. Give teams their own data so they optimise without being asked. Measure the FinOps team by unit-cost improvement and allocation coverage, not by the number of things it blocked.

**Q5. Where does an enterprise architect add the most value in FinOps?**

In **design-time** cost decisions: compute platform choices, data placement and replication, DR patterns tied to real RPO and RTO targets, log and telemetry design, AI gateway patterns, and making sure commitments match the roadmap. Rate optimisation saves a percentage. Architecture decides the number that percentage is taken from. More scenarios are in [Interview bank · Tier 2](#ea-interview-tier2) and executive cases in [Interview bank · Tier 3](#ea-interview-tier3).

> 🔗 **Deep dive:** A system-level version of this question, with a full cost-per-order model, is [Services · Interview · Principal — Q56. What's SwiftBite's cost per order, and how would you set up a FinOps operating model?](#services-interview-principal/h-q56-what-s-swiftbite-s-cost-per-order-and-how-would-you-set-up-a-finops-operating-model).

## Check your understanding

1. Payment volume grew 21% and payment cost grew 62%. What happened to cost per payment, and why does that matter more than the total?

<details><summary>Answer</summary>

It rose from 3.9p to 5.2p, about 33%. The total alone could be explained by growth; the unit cost shows the business got less efficient at processing each payment.

</details>

2. Why show teams effective cost rather than billed cost?

<details><summary>Answer</summary>

Billed cost puts a commitment purchase in the month it's paid, making that month look terrible and the rest look free. Effective cost spreads it over the months it covers, so each team sees a steady, fair number.

</details>

3. Utilisation is 97% and coverage is 30%. What does that tell you, and what would you do?

<details><summary>Answer</summary>

Everything you bought is used, but most steady usage still pays full price. You're leaving discounts on the table. Add commitments in small slices, up to the floor of steady usage, checking the roadmap first.

</details>

4. A team wants chargeback next month. Allocation coverage is 70%. Yes or no?

<details><summary>Answer</summary>

No. Chargeback on untrusted data starts chargeback wars. Stay on showback, raise coverage towards 95%, agree the shared-cost rules, and revisit after allocation has been trusted for a couple of quarters.

</details>

5. An AI pilot can burn its monthly budget overnight. Why isn't an anomaly alert enough?

<details><summary>Answer</summary>

Cost data can arrive hours or a day late, so the alert fires after the money is gone. A technical limit, such as a gateway quota, stops spending immediately. Use both.

</details>

## Key takeaways

- **Visibility, then ownership, then cost.** Fixing them in the wrong order cuts the wrong things.
- FinOps is a loop: **Inform, Optimize, Operate**. Without Operate, every saving decays. The 2025 framework adds **Scopes** so the same discipline covers SaaS, data centre and AI.
- **Unit economics** (cost per payment, per policy, per active customer) turn a finance problem into an engineering challenge teams want to win. Always show unit cost next to totals.
- **FOCUS** gives you one billing language. Show teams **effective** (amortised) cost; show Finance billed and effective.
- Allocate by **structure** (subscriptions from vending) first and **tags** second. Five mandatory tags, enforced by Azure Policy, with inheritance on.
- **Showback before chargeback.** Chargeback on untrusted data starts wars. Split shared costs by measured usage where you can.
- Budgets, forecasts and anomaly alerts go to **different people** with different response times, and fast-moving risks need **technical limits** too.
- Commit to the **floor**. Track both **utilisation** and **coverage**. Commitments are architecture decisions and must match the roadmap.
- The biggest savings come from **architecture**: right-size on peak, autoscale with limits, sleep non-prod, tier storage, cut log volume, keep traffic in region, and cap AI usage.
- Apply **crawl, walk, run** per capability. Just enough FinOps, never a toll booth.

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
