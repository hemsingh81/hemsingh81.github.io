---
title: Chapter 5 · Technology strategy, tech radar and roadmaps
track: Enterprise Architecture
date: 2026-12-02
summary: Thirty databases, five front-end frameworks and a roadmap nobody believes; learn to write a technology strategy as a set of choices, run a tech radar that teams trust, build golden paths instead of cages, rationalise the portfolio with TIME, plan modernisation waves with the 7 Rs, and turn a three-year vision into quarterly roadmaps that respect capacity.
---

## In short

A technology strategy is **not** a list of technologies, a vision statement or a roadmap of features. It is a small set of **choices** about where NexaCorp will concentrate its limited engineering effort, and therefore what it will *stop* doing.

> **Related tracks:** [Azure Services Field Guide: Which Azure service should I pick? The master lookup](#azs-chooser).

- **Rumelt's kernel.** Every real strategy has three parts:
  - a **diagnosis** of the challenge;
  - a **guiding policy** for dealing with it;
  - a set of **coherent actions** that carry the policy out.
- **A paved road, not a cage.** Make the standard path the easiest path, allow sensible exceptions with an ADR, and close only the few roads that are genuinely dangerous.
- **The tech radar** (Adopt, Trial, Assess, Hold) is the visible, versioned record of those choices. It is only trusted if it has a clear governance process and a funded way to retire what's on Hold.
- **Golden paths.** Ankita Bhosale's platform team turns the radar into self-service templates, so following the standard is faster than ignoring it.
- **TIME** (Tolerate, Invest, Migrate, Eliminate) sorts the application portfolio. The **7 Rs** (retire, retain, rehost, replatform, refactor, rearchitect, replace) say *how* each application moves, and **waves** say *when*.
- **Roadmaps that people believe** describe **outcomes, not features**, use **now, next and later** instead of fake dates, and are checked against **dependencies and capacity** before anyone commits to them.

By the end of this chapter, NexaCorp has:

- a one-page strategy;
- radar v1, with four default data stores (one of them a cache only) and one default front-end framework;
- a TIME assessment of its top applications;
- a 30-month modernisation wave plan;
- a quarterly roadmap that the CFO, the CTO and the VPs signed.

## The organisational crisis

### Month 4: the slide with thirty logos

At the month-4 leadership offsite, Jagdish Naidu, the CISO, puts up one slide. It is a grid of thirty logos, one per production database at NexaCorp. There are eight different engines among them.

"Every one of these needs patching, backup testing, encryption-at-rest evidence and access reviews for SOC 2," he says. "We have two database specialists. Three of these engines have no one in the company who has ever upgraded them. One is a MongoDB Atlas cluster that somebody in Marketing Analytics bought on a credit card. It contains customer email addresses."

Tanuja Rege, Head of Data, adds the data view. Customer data is copied between seven of those databases by eleven nightly jobs. Nobody can say which copy is the truth.

Here is the estate, by engine:

```mermaid
pie
  title NexaCorp production databases by engine, month 4, 30 in total
  "Azure SQL Database" : 10
  "Azure Database for PostgreSQL" : 6
  "Azure Cosmos DB" : 5
  "MongoDB Atlas" : 3
  "SQL Server on VMs" : 2
  "MySQL" : 2
  "Cassandra on VMs" : 1
  "Neo4j" : 1
```

Then Nitin Ahluwalia, VP Engineering for Commerce, describes the front end. NexaCorp has **13 customer- and broker-facing web apps** built with **five frameworks**:

- 6 React apps;
- 2 Angular apps;
- 2 AngularJS apps, including the broker portal, on a framework whose official support ended at the end of 2021;
- 2 Vue apps;
- 1 Svelte app.

The design system exists in three incompatible versions. Hiring is a lottery. "We advertised for a Vue engineer last quarter," Nitin says, "hired one, and they left after five months because they were the only one."

### The roadmap nobody believes

Then Gayatri Khanna, VP Product, shows the technology roadmap from twelve months ago. It promised 41 items across four quarters, and nine were delivered. Nobody in the room can say whether the other 32 were cancelled, deferred or still in progress.

"Here's the problem," Gayatri says. "Every quarter, engineering promises a list of features. Then the payments incident happens, or the audit happens, and the list quietly dies. So product teams stopped believing the roadmap. They go directly to the engineers they like."

Anirudh Bhalla, the CEO, has listened for forty minutes. He speaks once:

> "I don't need to understand databases. I need to know three things. What are we going to stop doing? What will customers notice? And when you say 'next quarter', can I believe you?"

### Why this lands on your desk

After the session, Sushant Grover, the CTO, writes you a note:

> "I need a technology strategy by the end of the month. One page that Anirudh will read. And please, not a list of every technology we like. Ankita's team will build whatever you choose, so choose things they can actually pave."

You know what bad strategy looks like, because NexaCorp's last one is in the wiki. It is called "Technology Vision 2025" and has 31 pages. It contains:

- phrases like "cloud-native excellence" and "best-of-breed innovation";
- a list of 60 approved technologies, including all eight database engines;
- a roadmap of 41 features.

It made no choices, so it changed nothing.

> **Aha!** NexaCorp didn't get to 30 databases through bad engineers. It got there because **nobody ever said no**, and saying yes was always free for the team asking. Every engine was a reasonable local decision. Together they became an unreasonable global cost. A strategy's job is to put a price on the global cost.

## The framework in plain English

### Strategy is a set of choices: Rumelt's kernel

Richard Rumelt's *Good Strategy/Bad Strategy* (2011) gives the most practical definition of strategy you'll find. A good strategy has a **kernel** of three parts.

1. **Diagnosis.** What is really going on? What is the crux, the critical obstacle? A good diagnosis simplifies an overwhelming situation into something you can act on.
2. **Guiding policy.** The overall approach for dealing with the obstacle. It's a signpost, not a to-do list. It rules things out.
3. **Coherent actions.** Coordinated steps that carry out the policy. "Coherent" means they reinforce each other, rather than being a wish list.

Rumelt also names the signs of **bad strategy**. NexaCorp's old "Technology Vision 2025" showed all four:

| Sign of bad strategy | What it looked like at NexaCorp |
|---|---|
| **Fluff**: grand words that hide the absence of thinking | "Cloud-native excellence through best-of-breed innovation" |
| **Failure to face the challenge** | Never mentioned the sprawl, the duplicated payment services or the colocation contract ending in year 2 |
| **Mistaking goals for strategy** | "Be the most innovative insurtech in Europe" is a goal. It doesn't say how. |
| **Bad strategic objectives**: a long list of unconnected items | 41 roadmap features and 60 approved technologies |

Here is NexaCorp's new kernel, which became the core of the one-page strategy you'll see in the templates:

```mermaid
flowchart TD
  subgraph diag["Diagnosis"]
    D1["Sprawl taxes every decision<br/>8 DB engines, 5 UI frameworks, 3 logins"]
    D2["Engineering time goes to running variety<br/>not to the core from Chapter 4"]
    D3["Colocation contract ends in year 2<br/>LedgerOne still runs there"]
  end
  subgraph pol["Guiding policy"]
    P1["Concentrate engineering on the core<br/>by making the paved road the easy road<br/>and paying down variety in funded waves"]
  end
  subgraph act["Coherent actions"]
    A1["Radar v1 with few defaults"]
    A2["Golden paths from platform team"]
    A3["20 percent capacity for modernisation"]
    A4["TIME review, eliminate first"]
    A5["Outcome roadmaps checked for capacity"]
  end
  D1 --> P1
  D2 --> P1
  D3 --> P1
  P1 --> A1
  P1 --> A2
  P1 --> A3
  P1 --> A4
  P1 --> A5
```

Look at how the actions reinforce each other:

- The **radar** decides the defaults.
- The **golden paths** make those defaults the easiest choice.
- The **capacity reservation** pays to move the old estate onto them.
- **TIME** decides what moves first.
- The **outcome roadmap** shows executives what customers will notice.

Take any one action away and the others weaken. That is what coherence means.

> **Aha!** The guiding policy says what NexaCorp will **not** do: it will not keep funding variety for its own sake. A strategy that doesn't make anybody slightly unhappy hasn't made a choice.

### Standards vs freedom: a paved road, not a cage

Gayatri's first reaction to "radar with few defaults" was alarm. "So now architecture tells my teams which tools they can use? That's the bottleneck I've been complaining about."

The answer is the **paved road** idea, popularised by Netflix's engineering culture and now standard in platform engineering. Think of a city:

- **Paved roads** are lit, signposted, maintained and fast. Most people use them because they're the best way to get anywhere, not because they're forced to.
- **Off-road driving** is allowed. You can take your 4×4 across the field if you have a good reason, but you maintain your own vehicle and nobody tows you out.
- **Closed roads** are few and marked, for example a bridge that is unsafe. They're closed for safety, not for taste.

| Lane | Meaning | NexaCorp examples | Who supports it |
|---|---|---|---|
| **Paved road** | The default. Supported by the platform team, fast to start, compliant by design | Azure SQL Database, PostgreSQL flexible server, React with TypeScript, Container Apps, the service golden path | Platform team, on-call shared |
| **Off-road with an ADR** | Allowed for a real reason, recorded in an ADR, supported by the team that chose it | Neo4j for the fraud graph, a specialised time-series store for telematics | The choosing team, including on-call and patching |
| **Closed road** | Not allowed for *new* work | New AngularJS, new MongoDB Atlas outside a landing zone, any new data store holding personal data without Security review | Nobody: existing usage gets a retirement plan |

The rule that makes this fair: **teams pay for their own variety.** If you go off-road, you own the patching, the on-call, the security evidence and the hiring for that technology. Most teams, once they see that price, choose the paved road themselves, and that is exactly the point.

Here are the principles behind NexaCorp's paved road. They are written in TOGAF style (name, statement, rationale, implications) in the template library, and summarised here:

```mermaid
mindmap
  root((NexaCorp technology principles))
    Defaults over mandates
      Make the right way the easy way
      Exceptions are allowed with an ADR
    You build it, you run its variety
      Off-road teams own patching and on-call
      Cost of variety is visible
    Retire before you add
      A new engine needs an exit for an old one
      Hold items get sunset dates
    Platform as a product
      Golden paths have users and roadmaps
      Adoption is earned not enforced
    Outcomes over features
      Roadmaps promise customer-visible change
      Dates only for committed work
```

> **Ivory tower alert:** The fastest way to destroy a paved road is to announce it as a mandate before it's paved. If the "standard" path takes three weeks of tickets and the off-road path takes an afternoon, teams will go off-road and resent you for it. **Pave first, then recommend, and only close roads where there's a real safety reason.**

> 🔗 **Deep dive:** How an enterprise builds a paved road for AI coding agents, with templates, a private marketplace and self-service onboarding, is in [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road). The same philosophy for a 40-engineer platform team is in [Services · Interview · Principal · Q50 Platform team and golden paths](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers).

### The tech radar: choices you can see

Thoughtworks has published its **Technology Radar** twice a year for more than a decade. It popularised a simple format that many companies now use internally, including Zalando, which open-sourced its own radar tooling. Thoughtworks also offers a "Build Your Own Radar" tool.

**The four rings** say how much NexaCorp trusts a technology:

| Ring | Meaning at NexaCorp | What a team may do |
|---|---|---|
| **Adopt** | Proven here, supported on the paved road, the default for its job | Use it freely; the platform team supports it |
| **Trial** | Promising, being used in production by one or two teams with an owner | Use it on a real project with the owning team's agreement and an ADR |
| **Assess** | Worth exploring; no production use yet | Spikes, proofs of concept and reading; no production data |
| **Hold** | Don't start anything new with it. Existing usage gets a plan | No new usage; existing usage is listed with a sunset date |

**The four quadrants** group the blips. NexaCorp adapted the Thoughtworks quadrants to its own needs:

- **Languages and frameworks:** C#, TypeScript, React, Python.
- **Data stores:** the 30-database problem lives here.
- **Platforms and infrastructure:** compute, identity, messaging and bought platforms from [Chapter 4](#ea-build-buy).
- **Techniques and tools:** ADRs, infrastructure as code, OpenTelemetry, feature flags.

Here is NexaCorp's radar v1, plotted by how proven each technology is *at NexaCorp* against how well it fits the strategy. The full table, with all 38 blips, is in the templates section.

```mermaid
quadrantChart
  title NexaCorp tech radar v1 as fit vs evidence
  x-axis Little evidence at NexaCorp --> Proven at NexaCorp
  y-axis Poor strategic fit --> Strong strategic fit
  quadrant-1 Adopt
  quadrant-2 Trial or Assess
  quadrant-3 Not on the radar
  quadrant-4 Hold and plan exit
  Azure SQL Database: [0.9, 0.88]
  PostgreSQL flexible server: [0.78, 0.82]
  React with TypeScript: [0.86, 0.9]
  Container Apps: [0.66, 0.8]
  NextJS: [0.35, 0.75]
  Deployment Environments: [0.15, 0.7]
  Developer portal: [0.1, 0.62]
  AngularJS: [0.8, 0.08]
  MongoDB Atlas: [0.55, 0.15]
  Cassandra on VMs: [0.6, 0.2]
  Vue: [0.56, 0.25]
  Svelte: [0.53, 0.18]
```

> **Watch out!** The quadrant chart is a teaching view. NexaCorp's *published* radar uses the standard rings and quadrants, so it can be compared with the Thoughtworks radar and other companies' radars. Don't invent a new visual language for something people need to read in ten seconds.

#### The governance process: who moves a blip?

A radar is only trusted if people know how a blip gets onto it, moves between rings and comes off. NexaCorp's process is light by design:

- **Anyone** can propose a blip, using a short pull request against the radar repository.
- A **Technology Advisory Group (TAG)** meets fortnightly for 45 minutes. It has rotating senior engineers from six teams, plus Ankita (platform), Jagdish's delegate (security), Tanuja's delegate (data) and you.
- The radar is **published every quarter**, with a short "what changed and why" note.
- **Moving something to Adopt requires the platform team's agreement**, because Adopt means "paved and supported". The radar can't promise what the platform doesn't deliver.
- **Moving something to Hold requires a retirement plan** for existing usage, with a sunset date and a funded owner.

```mermaid
flowchart LR
  A["Engineer opens<br/>radar pull request"] --> B["Async review<br/>one week"]
  B --> C{"TAG fortnightly<br/>45 minutes"}
  C -->|"Assess or Trial"| D["Merged with owner<br/>and review date"]
  C -->|"Adopt"| E{"Platform team<br/>can pave it?"}
  C -->|"Hold"| F["Retirement plan<br/>with sunset date"]
  C -->|"Not yet"| G["Feedback to author<br/>reopen any time"]
  E -->|"Yes"| H["Golden path backlog<br/>then Adopt"]
  E -->|"No"| D
  F --> I["Quarterly radar<br/>release note"]
  D --> I
  H --> I
```

And here is the lifecycle of a single blip:

```mermaid
stateDiagram-v2
  [*] --> Assess : proposed by an engineer
  Assess --> Trial : spike succeeded, owner named
  Assess --> Dropped : spike failed or no need
  Trial --> Adopt : two teams in production, platform paves it
  Trial --> Hold : production pain outweighs value
  Adopt --> Hold : better option adopted or vendor risk
  Hold --> Retired : last usage removed
  Dropped --> [*]
  Retired --> [*]
```

#### How to actually retire Hold items

This is the part most radars get wrong. Moving a technology to Hold is easy, because it costs nothing on the day. Actually removing it costs real engineering time, and if nobody funds that time, Hold becomes a museum. NexaCorp's rules:

1. **Hold means "no new usage", not "rewrite now".** Existing systems keep running safely until their turn in the wave plan.
2. **Every Hold item has an inventory.** It lists which apps or databases use it, who owns them and how big each is. Azure Resource Graph and tags provide most of this.
3. **Every Hold item has a sunset date** tied to a wave in the modernisation plan, not to wishful thinking.
4. **Retirement is funded** from the 20% modernisation capacity (see capacity planning below). Teams are not expected to retire things in their spare time.
5. **The platform team provides a migration kit**, such as a MongoDB-to-Cosmos-DB playbook or an AngularJS-to-React component bridge, so that every team doesn't solve the same migration alone.
6. **Opportunistic migration is encouraged.** If a team is rewriting part of a Vue app anyway, it moves to React then.
7. **Celebrate removals.** The quarterly radar note leads with "retired this quarter", not "added this quarter".

> **Aha!** The metric that matters is not "how many blips are on Adopt". It is **"how many engines and frameworks are in production", and whether that number is going down.** NexaCorp's target is to go from 8 database engines to 4 and from 5 front-end frameworks to 2 (React for new work, plus Angular tolerated) by the end of year 3.

> 🔗 **Deep dive:** Choosing *which* data stores belong on the radar is a system design question about data models and workloads. See [System Design · Ch 5 · Polyglot persistence](#sd-storage-engines/h-5-polyglot-persistence) and [System Design · Ch 5 · Which Azure service for which model](#sd-storage-engines/h-which-azure-service-for-which-model). The governance answer here is "polyglot by exception, not by accident".

### Golden paths: Ankita's team makes the standard the shortcut

A radar on its own is a list of opinions. **Ankita Bhosale's platform team** turns it into something teams *feel*: a **golden path**, an opinionated, self-service, supported way to do a common job end to end.

The idea comes from Spotify's engineering culture and has become central to **platform engineering**: treating internal tooling as a product, with users, a roadmap and a product manager. In *Team Topologies* terms, the platform team offers its golden paths **as a service** to stream-aligned teams. It's not a gate those teams have to pass through.

NexaCorp's first golden path covers the most common job: **"create a new backend service that can go to production"**. Here is what a team gets in one command or one portal form:

| Golden path ingredient | What it does | What it replaces |
|---|---|---|
| **Repository template** | C# service skeleton, Dockerfile, tests, `CODEOWNERS`, PR template and an ADR folder | Copying a "similar" service and deleting half of it |
| **Infrastructure as code** | Bicep modules for Container Apps, Azure SQL or PostgreSQL, Key Vault and managed identity, built on Azure Verified Modules | Hand-built resources in the portal |
| **Pipeline templates** | Build, test, security scan, deploy to dev, test and production with approvals | Five different pipeline styles |
| **Landing zone placement** | The service lands in the right subscription, with Azure Policy and networking already applied | Two-week ticket to the cloud team |
| **Observability by default** | OpenTelemetry, dashboards and alerts wired to Azure Monitor | "We'll add logging later" |
| **Security by default** | Managed identity, no secrets in config, private endpoints, Defender for Cloud enabled | A security review that finds all of these in month 3 |
| **Catalogue entry** | Owner, on-call, capability, data classification and radar technologies used | A spreadsheet nobody updates |

Here is how creating a new service felt before and after the first golden path, as one of Mohit Chawla's engineers described it in a retrospective:

```mermaid
journey
  title Creating a new service, month 4 vs month 9
  section Before the golden path
    Find a similar repo to copy: 2: Engineer
    Ticket for subscription and network: 1: Engineer, Cloud team
    Wait two weeks for access: 1: Engineer
    Security review finds secrets in config: 1: Engineer, Security
    First production deploy in week 3: 2: Engineer
  section After the golden path
    Fill one form in the developer portal: 5: Engineer
    Repo, pipeline and infra created: 5: Engineer, Platform
    Policy and identity already compliant: 4: Engineer, Security
    First production deploy on day 2: 5: Engineer
```

The golden path did more for the radar than any mandate could. Teams *chose* Azure SQL and PostgreSQL because those were the databases the template provisioned in four minutes, with backups, encryption and access reviews already sorted. Choosing MongoDB Atlas meant a ticket, a Security review and owning the on-call yourself.

> **Aha!** A golden path is how a technology strategy reaches the keyboard. If your strategy says "Azure SQL is the default" but creating an Azure SQL database still takes a ticket and a fortnight, your real strategy is "whatever is fastest", and teams will follow the real one.

Platform engineering has its own failure modes:

- **Building a platform nobody asked for.** Start with the most painful, most common journey, measured by interviewing teams. NexaCorp started with "new service" because every team created two or three a year and each one took three weeks.
- **The thickest possible platform.** *Team Topologies* recommends the **thinnest viable platform**. Sometimes that is a wiki page and three templates, not a Kubernetes empire.
- **No product management.** Ankita assigned a product manager to the platform in month 5. Adoption, time to first deploy and satisfaction are tracked like any product metric.
- **Mandating adoption.** Ankita's measure of success is voluntary adoption. If teams avoid the golden path, that tells her the golden path needs work.

> 🔗 **Deep dive:** Infrastructure as code as the recipe behind every golden path is covered in [Services · Ch 9 · Infrastructure as code: the recipe, not the meal](#services-deployments/h-infrastructure-as-code-the-recipe-not-the-meal) and [Azure AI Playbook · Step 8: infrastructure as code with Bicep and azd](#azure-workbench/h-step-8-infrastructure-as-code-with-bicep-and-azd). How a platform team hides messaging complexity behind a standard runtime is in [Messaging · Ch 9 · The platform team's answer](#messaging-dapr-keda/h-the-platform-team-s-answer).

### Application portfolio rationalisation: TIME

The radar governs *technologies*. Now look at the *applications* built from them. NexaCorp's EA repository from [Chapter 2](#ea-capabilities) lists about **120 applications and services**, including SaaS. Some are vital, some are duplicates, and a few nobody has logged into for a year.

Gartner's **TIME** model is the simplest useful way to sort a portfolio. Score each application on two axes:

- **Business value:** how much the capabilities it supports matter, how many users it has and how much revenue depends on it. Product and business owners score this.
- **Technical fitness:** maintainability, security posture, cost to run, skills available, and whether it is on Hold technologies. Engineering and architecture score this.

Then place it in one of four boxes:

| | **Low technical fitness** | **High technical fitness** |
|---|---|---|
| **High business value** | **Migrate**: valuable but on a weak foundation. Modernise it. | **Invest**: valuable and healthy. Build on it. |
| **Low business value** | **Eliminate**: costs more than it gives. Retire or replace it. | **Tolerate**: fine as it is. Keep it running cheaply; don't invest. |

```mermaid
quadrantChart
  title NexaCorp TIME assessment, top applications
  x-axis Low technical fitness --> High technical fitness
  y-axis Low business value --> High business value
  quadrant-1 Invest
  quadrant-2 Migrate
  quadrant-3 Eliminate
  quadrant-4 Tolerate
  LedgerOne core: [0.12, 0.8]
  Surviving payments service: [0.78, 0.92]
  SMB customer app: [0.8, 0.88]
  Pricing engine: [0.6, 0.88]
  ClaimFlow: [0.7, 0.72]
  Data warehouse on VMs: [0.28, 0.7]
  Fraud graph: [0.62, 0.68]
  Broker portal AngularJS: [0.1, 0.6]
  Duplicate payments service: [0.45, 0.3]
  Internal quote tool Vue: [0.62, 0.35]
  HR and payroll SaaS: [0.82, 0.3]
  Shadow analytics app: [0.12, 0.25]
  Marketing microsite: [0.42, 0.12]
  Notification scripts: [0.08, 0.4]
```

A few honest notes about TIME:

- **Scores are judgements.** Use a short rubric, with five questions per axis each scored 1–5, and have two people score independently. The value is in the conversation, not the decimals.
- **The surprises are in "Eliminate".** NexaCorp found 16 applications there, out of about 120. Nine of them were SaaS subscriptions with fewer than five active users, and three were shadow IT. Eliminating them cost little and freed licences, attack surface and attention. That made it the cheapest first win of the whole strategy.
- **"Migrate" is where the money goes.** LedgerOne, the data warehouse and the broker portal are all high value on weak foundations. ClaimFlow, by contrast, landed in Invest: healthy enough, as long as Chapter 4's "customise to death" trap is stopped now. They need a *how*, which is where the 7 Rs come in.
- **"Tolerate" is a real decision, not neglect.** The internal quote tool works. It's built on Vue, which is on Hold, but rewriting it would add no customer value. It stays until it needs a major change, and then it moves to React.

> **Watch out!** TIME gets political fast. Nobody wants their application labelled "Eliminate". Frame it as a statement about **the application**, not the team, and pair every Eliminate with a plan for the people: what they'll work on next. The duplicate payments service is in Eliminate because the *company* built the same thing twice, not because Mohit's team did bad work.

### Legacy modernisation: the 7 Rs

The "Rs" started with Gartner's five migration options around 2010. AWS popularised the "6 Rs" and later "7 Rs", and Microsoft's Cloud Adoption Framework uses its own variant. The lists differ slightly; some include "relocate" or "rebuild". NexaCorp uses these seven:

| R | What it means | Effort and risk | NexaCorp example |
|---|---|---|---|
| **Retire** | Switch it off. Archive the data if required. | Lowest | Shadow analytics app; the four notification scripts |
| **Retain** | Keep it as it is, for now, deliberately | Low | HR and payroll SaaS; the internal quote tool on Vue |
| **Rehost** ("lift and shift") | Move it to new infrastructure without changing the code | Low to medium | LedgerOne VMs out of the colocation facility, onto Azure VMs |
| **Replatform** ("lift, tinker and shift") | Swap the platform underneath for a managed service, with small code changes | Medium | SQL Server on VMs to Azure SQL Managed Instance; Cassandra to Cosmos DB |
| **Refactor** | Restructure the code without changing its behaviour, to make it maintainable | Medium | Pricing engine: modularise, add tests |
| **Rearchitect** | Change the architecture substantially, often by extracting services | High | LedgerOne billing strangled out into new services |
| **Replace** | Swap it for a product, usually SaaS | Medium, mostly data and process | Document generation service replaced by a product; marketing microsite moved to a CMS |

Here is the decision tree NexaCorp's architects walk through for each "Migrate" or "Eliminate" application:

```mermaid
flowchart TD
  A["Application in<br/>Migrate or Eliminate"] --> B{"Does anyone<br/>still need it?"}
  B -->|"No"| R1["Retire"]
  B -->|"Yes"| C{"Must it change in<br/>the next 18 months?"}
  C -->|"No"| R2["Retain and review yearly"]
  C -->|"Yes"| D{"Does a product fit<br/>better than our code?"}
  D -->|"Yes"| R3["Replace<br/>see Chapter 4"]
  D -->|"No"| E{"Hard deadline<br/>such as a datacentre exit?"}
  E -->|"Yes"| R4["Rehost now<br/>modernise later"]
  E -->|"No"| F{"Is the platform the<br/>main problem, not the code?"}
  F -->|"Yes"| R5["Replatform"]
  F -->|"No"| G{"Can the design meet<br/>3 years of demand?"}
  G -->|"Yes"| R6["Refactor"]
  G -->|"No"| R7["Rearchitect<br/>strangler fig"]
```

The interesting case is **LedgerOne**, which gets *two* Rs in sequence. It runs on VMs in a colocation facility whose contract ends in year 2. A full rearchitecture can't finish by then. So the plan is:

1. **Rehost LedgerOne in wave 1** (months 4–9 of the programme) to meet the deadline. Nothing about its design changes. It just moves into an Azure landing zone, using Azure Migrate.
2. **Rearchitect it from wave 3** by strangling it capability by capability, starting with billing, which is the part with the highest rate of change and the most customer pain.

Rehosting first can feel like wasted work, because you're moving something you plan to replace. But it removes a hard deadline from the critical path, and it puts LedgerOne inside the landing zone, with its policies, monitoring and network, *before* the strangler work begins. The two-step approach is common for exactly that reason.

> **Watch out!** "Lift and shift, then optimise" has a well-known failure mode: the "optimise" never happens, and you're left running data-centre-shaped VMs at cloud prices. Chapter 6 deals with what that does to the bill. NexaCorp's guard is to give the rearchitect wave a start date and named capacity *in the same plan* as the rehost, and to put the follow-on wave on the CFO's roadmap, not just engineering's.

> 🔗 **Deep dive:** The mechanics of strangling a legacy system safely (routing, branch by abstraction, anti-corruption layers) are in [Design Patterns · Ch 6 · Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) and [Services · Ch 2 · Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern). Moving data out of a legacy system safely is in [Services · Ch 3 · Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely). A full zero-downtime migration plan for a 15-year-old .NET monolith is worked through in [Services · Interview · Principal · Q60](#services-interview-principal/h-q60-plan-the-migration-of-a-15-year-old-net-monolith-to-azure-services-with-zero-downtime). Using AI agents to speed up large migration programmes is covered in [Agentic SDLC · Ch 13 · Step 6: migration programmes with agents](#agentic-legacy/h-step-6-migration-programmes-with-agents).

> **Mini-challenge:** The broker portal is built on AngularJS (Hold, unsupported), has medium-high business value, and is used daily by 2,000 brokers. Saurabh wants to rewrite it in React in one go: "six months, clean slate". Which R would you choose, and how would you de-risk it?

<details><summary>Answer</summary>

It's a **Rearchitect** (a front-end rebuild), but not in one go. Big-bang rewrites of a heavily used application have a poor track record. The old system keeps changing while the new one is being built, and parity takes far longer than planned.

De-risk it with a **strangler fig for the front end**:

- Put a routing layer in front of the portal.
- Rebuild one journey at a time in React, starting with the highest-traffic or most-changed journey, such as "submit a quote".
- Route those pages to the new app, and keep the rest on AngularJS until their turn.

Pair this with the Chapter 4 identity decision. Moving brokers onto the new login *first* makes both apps share one session. Add a sunset date for AngularJS to the radar, and fund the work from the modernisation capacity.

Saurabh gets his clean slate, one journey at a time.

</details>

> 🔗 **Deep dive:** Front-end migrations without a big-bang rewrite, and when micro-frontends help or hurt, are covered in [React · Ch 17 · Architecture at scale and migrations](#react-architecture/h-how-it-works-in-plain-english) and [Angular · Ch 15 · Monorepos and micro-frontends](#ng-micro-frontends/h-modern-vs-legacy-and-the-trade-offs).

### From a 3-year vision to quarterly roadmaps

Gayatri's complaint was that the roadmap was a list of features nobody believed. Anirudh's question was "when you say next quarter, can I believe you?" Those two problems have the same fix: **roadmaps that promise outcomes, are honest about uncertainty, and are checked against capacity**.

#### Start with a vision executives can repeat

A good 3-year technology vision fits in two sentences, and the CEO can repeat it without notes. NexaCorp's:

> **By the end of year 3, any NexaCorp team can take an idea to a compliant, observable production service in a day, on four data stores and one front-end framework, so that most engineering time goes to the core capabilities customers choose us for: risk pricing, embedded insurance and fast claims.**

It has measurable anchors:

- **Lead time for a new service:** from about 3 weeks to 1 day.
- **Database engines:** from 8 to 4.
- **Front-end frameworks:** from 5 to 2.
- **Share of engineering time on core capabilities:** from about 40% (estimated from Chapter 2's capability spend map) to over 60%.
- **Applications:** from about 120 to under 90.

#### Now, next, later instead of fake dates

The **now, next, later** roadmap format, popularised by Janna Bastow, replaces a Gantt chart of promises with three honest horizons:

- **Now** is this quarter and the next one. It is committed, staffed and has dates.
- **Next** is roughly the following two quarters. It is planned and sequenced, but dates are targets, not promises.
- **Later** is beyond that. It sets direction and the outcomes we're aiming for. There are no dates, because a date there would be fiction.

```mermaid
timeline
  title NexaCorp technology roadmap, from month 4
  section Now, committed
    Q2 and Q3 of year 1 : New service live in 2 days via golden path
                        : Duplicate payments service retired
                        : Radar v1 live, no new engines without an ADR
  section Next, planned
    Q4 of year 1 and Q1 of year 2 : LedgerOne out of colocation with no customer downtime
                                  : One customer login across app, broker portal and renewals
                                  : Database engines down from 8 to 6
  section Later, direction
    Year 2 and year 3 : LedgerOne billing switched off, replaced by new services
                      : Broker portal on React, AngularJS gone
                      : Four database engines, most engineering time on core
```

#### Outcomes, not features

The single biggest change to NexaCorp's roadmap was rewriting every line from a **feature** ("build X") into an **outcome** ("customers or teams can now Y, measured by Z"). Melissa Perri's *Escaping the Build Trap* (2018) makes the case at length.

| Old feature-style item | New outcome-style item | Measure |
|---|---|---|
| "Build Kubernetes platform" | "Teams deploy a new service to production in under 2 days" | Median time from repo creation to first production deploy |
| "Migrate MongoDB" | "No customer personal data in unmanaged data stores" | Count of personal-data stores outside landing zones (target: 0) |
| "Rewrite broker portal" | "Brokers submit a quote in under 3 minutes on a supported framework" | Quote submission time; share of portal traffic on React |
| "Extend AuthPilot to every app" | "SMB customers use one login across app, portal and renewals" | Share of sign-ins on the unified login; login-related support tickets |
| "Upgrade LedgerOne servers" | "Leave the colocation facility before the contract ends, with no customer downtime" | Applications remaining in colocation; minutes of customer downtime |

> **Aha!** Outcome-style items survive incidents and audits better than feature lists. If the payments incident eats three weeks, "teams deploy in under 2 days" can still be met with a smaller scope, but "build Kubernetes platform" just slips. Outcomes give teams room to find a cheaper way to the same result, and that's why executives start to believe them.

### Dependency and capacity planning: the reality check

A roadmap is a promise. The fastest way to break a promise is to make it without checking two things:

- **What must happen first?** These are the dependencies.
- **Who is going to do it?** That is capacity.

#### Dependencies

You and Ankita mapped the dependencies between the big roadmap outcomes on a whiteboard. They looked like this:

```mermaid
flowchart LR
  LZ["Landing zones ready"] --> GP["Service golden path v1"]
  LZ --> RH["Rehost LedgerOne<br/>with Azure Migrate"]
  RH --> CX["Colocation exit"]
  DP["Data platform<br/>Tanuja"] --> DW["Data warehouse<br/>replatformed"]
  DW --> CX
  DP --> SA["Shadow analytics<br/>retired"]
  GP --> PAY["Duplicate payments<br/>service retired"]
  ID["AuthPilot for every<br/>customer login"] --> BP["Broker portal<br/>on React"]
  NS["notify-adapter<br/>on NotifyHub"] --> LB["LedgerOne billing<br/>strangled"]
  RH --> LB
  GP --> LB
```

Three things jumped out:

- **Landing zones are on the critical path for almost everything.** Ankita's landing-zone work moved to the top of the "now" column, ahead of the developer portal she was excited about.
- **The colocation exit depends on Tanuja's data platform**, which wasn't in the technology roadmap at all. It was in the data roadmap. Two roadmaps with a hidden dependency between them is how deadlines get missed.
- **LedgerOne billing can't start** until the `notify-adapter` from Chapter 4 is live, because renewal notices and billing letters come from the same flow.

#### Capacity

NexaCorp has about **260 engineers**. You agreed a simple capacity envelope with Sushant and the VPs:

| Bucket | Share of stream-aligned team capacity | Engineers, approximately | What it pays for |
|---|---|---|---|
| **Roadmap outcomes** | 60% | 144 | Product outcomes Gayatri and the VPs prioritise |
| **Modernisation and debt** | 20% | 48 | The wave plan: retire, rehost, replatform, rearchitect |
| **Run** | 20% | 48 | On-call, incidents, upgrades, support (keeping the lights on) |
| **Platform team** | separate | about 20 | Golden paths, landing zones, developer portal (Ankita) |

The 20% for modernisation is **not** a vague promise to "do tech debt when we can". It's allocated to named waves, tracked every quarter, and protected. If a VP wants to borrow it for a product deadline, the trade-off goes to Sushant and is written down.

Then you checked the wave plan's demand against that supply. The first draft didn't fit:

| Quarter | Modernisation demand, engineer-equivalents | Supply at 20% | Gap | Decision |
|---|---|---|---|---|
| Q2 year 1 | 30 | 48 | +18 | Spare capacity goes to the eliminate list, which is cheap and fast |
| Q3 year 1 | 44 | 48 | +4 | OK |
| Q4 year 1 | 61 | 48 | −13 | Broker portal rebuild moves back one quarter |
| Q1 year 2 | 55 | 48 | −7 | Two partner squads on a fixed-scope contract for the rehost tail |
| Q2 year 2 | 46 | 48 | +2 | OK |

> **Aha!** Showing the capacity gap *before* committing is what made Anirudh believe the roadmap. Previous roadmaps had been built from wish lists. This one visibly said no to some things, such as moving the broker portal back a quarter, and that is exactly why people believed the rest.

Here is how the quarterly planning conversation now runs, in about 90 minutes:

```mermaid
sequenceDiagram
  participant G as Gayatri, VP Product
  participant N as Nitin, VP Commerce
  participant A as Ankita, Platform
  participant Y as You, architect
  participant S as Sushant, CTO
  G->>Y: Top outcomes for next quarter, ranked
  Y->>Y: Map outcomes to capabilities and dependencies
  A->>Y: Platform capacity and golden path dates
  N->>Y: Team capacity after run and on-call
  Y->>S: Demand exceeds supply by 13 in Q4
  S->>G: Which outcome moves to Next?
  G-->>S: Broker portal moves, checkout stays
  S->>Y: Publish the roadmap with the trade-off written down
  Y-->>G: Roadmap v3 with now, next and later
```

> 🔗 **Deep dive:** How to set up and measure the delivery side of the roadmap with the DORA metrics is in [Services · Ch 9 · Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics). A principal-level answer on tech debt and modernisation roadmaps is in [Services · Interview · Principal · Q43](#services-interview-principal/h-q43-what-s-your-strategy-for-tech-debt-and-a-modernisation-roadmap). Presenting this roadmap to the board, in one page, is the subject of [Chapter 9](#ea-exec-communication).

> **Mini-challenge:** In month 7, Nitin wants to borrow half of Commerce's modernisation capacity for two months to hit a partner launch date. What do you say?

<details><summary>Answer</summary>

Don't say no by reflex; borrowing can be the right business call. Make the trade-off **explicit and recorded**:

1. Check the dependency map. Which wave items slip, and do they sit on a critical path, such as the colocation exit?
2. If they're off the critical path, agree the loan for a **fixed period**, with a named **payback quarter**, recorded in the roadmap.
3. If they're on the critical path, take it to Sushant with both options and their consequences. The decision is his, not yours.

The failure mode to avoid is a quiet loan that is never repaid. That's how the 20% becomes 0% and the Hold items become permanent.

</details>

### Where TOGAF fits, briefly

If you have studied TOGAF, you'll recognise this chapter's flow.

- The vision and strategy correspond to **Phase A (Architecture Vision)**.
- The target state across business, data, application and technology corresponds to **Phases B–D**.
- TIME and the 7 Rs are the work of **Phase E (Opportunities and Solutions)**.
- The wave plan and roadmap are **Phase F (Migration Planning)**.

You don't need TOGAF's full deliverable set to do any of this well. But it's useful to know that the waves-and-roadmap step has a name. When an auditor or a new board member asks "what's your architecture roadmap and transition plan?", you can point to it. [Chapter 1](#ea-what-is) covers the ADM in more depth.

## Boundaries, trade-offs and anti-patterns

### When to use it

| Practice | Use it when… | NexaCorp's trigger |
|---|---|---|
| **Written technology strategy** (Rumelt kernel) | About 50+ engineers, several teams making overlapping choices, or a forcing event such as a datacentre exit or acquisition | 260 engineers, 22 teams and a colocation deadline |
| **Tech radar with governance** | About 5+ teams; when the same technology question gets debated in several teams | 8 database engines and 5 frameworks |
| **Platform team and golden paths** | About 80–100+ engineers, or when new-service setup takes more than a week and is done many times a year | 3 weeks per new service, about 40 new services a year |
| **TIME portfolio review** | About 50+ applications, or after mergers, or before a cost-reduction push | About 120 applications and services, including SaaS |
| **Modernisation waves with the 7 Rs** | Several legacy systems, plus at least one hard deadline or a strategic platform shift | LedgerOne in colocation; Hold technologies to retire |
| **Outcome roadmaps with capacity checks** | Whenever executives have stopped believing roadmaps | 9 of 41 items delivered last year |

### When NOT to use it

- **Small companies.** Below roughly 30 engineers, a CTO's README of "our defaults and why" does the radar's job. A TAG, quarterly releases and a radar website are theatre at that size.
- **Putting every library on the radar.** The radar is for choices with organisation-wide consequences: data stores, frameworks, platforms and practices. A date library doesn't belong there. Too many blips and nobody reads it.
- **Platform teams too early.** A dedicated platform team for 25 engineers often builds a platform nobody needed. Start with shared templates owned by a rotating group.
- **TIME on a tiny portfolio.** Ten applications don't need a quadrant chart. They need a conversation.
- **Detailed dates for "later".** A Gantt chart with dates in year 3 isn't a plan, it's a guess presented as a plan. Executives eventually notice, and then they stop believing the near-term dates too.

> **Ivory tower alert:** The radar can become an architecture power tool: "Your choice isn't on Adopt, so the answer is no." That is a cage, not a paved road. The test: **can a team go off-road with an ADR in under a week?** If not, your radar is a permission system and teams will route around it, as they routed around the old 9-week review queue.

### Hard boundaries and failure modes

| Failure mode | Symptoms | The fix |
|---|---|---|
| **Strategy as a list** | 60 approved technologies, 41 roadmap items, no "stop" list | Rumelt's kernel: diagnosis, guiding policy, coherent actions. One page. |
| **The radar museum** | Hold items accumulate for years, no sunset dates, no funding | Every Hold item has an inventory, a sunset wave and funded capacity |
| **Adopt without paving** | The radar says "Adopt X", but using X still takes a ticket and a fortnight | Adopt requires the platform team's agreement and a golden path |
| **Golden cage** | Golden path mandated, inflexible and slow to change; teams fork the templates | Platform as a product: measure voluntary adoption and take feature requests |
| **Platform empire** | The platform team builds a custom PaaS on Kubernetes for 2 years | Thinnest viable platform: buy or rent first (Chapter 4), build only the glue |
| **Rehost forever** | Lift-and-shift done, "optimise later" never funded; VMs at cloud prices | Fund the follow-on wave in the same plan; track it on the CFO's roadmap |
| **Big-bang rewrite** | "Six months, clean slate", then 18 months, parity never reached | Strangler fig, journey by journey, with old and new running side by side |
| **TIME as a weapon** | Teams fight over "Eliminate" labels; scores get gamed | Score applications, not teams; pair every Eliminate with a people plan |
| **Capacity loans never repaid** | Modernisation capacity quietly borrowed for features every quarter | Loans are explicit, time-boxed, recorded and approved by the CTO |
| **Roadmap by feature** | "Build Kubernetes platform" slips and nobody knows what was lost | Outcomes with measures; scope flexes while the outcome holds |

### How to choose: the rule

> **Write the strategy as a diagnosis, a guiding policy and a few coherent actions. Publish the choices on a radar that has a clear way on and a funded way off. Pave the defaults before you recommend them. Sort applications with TIME, move them with the 7 Rs in waves, and promise outcomes (not features) only after checking dependencies and capacity.**

## Templates and artefacts

The blank versions are in [the template library](#ea-templates). These are filled in with NexaCorp's month-4 content.

### Template 1: NexaCorp tech radar v1

```markdown
# NexaCorp Technology Radar, v1 (published month 4)

Rings: Adopt | Trial | Assess | Hold
Quadrants: Languages & frameworks | Data stores | Platforms & infrastructure | Techniques & tools
Process: PR to radar repo -> async review -> TAG (fortnightly) -> quarterly release
Retired this quarter: (none yet; first retirements due next quarter)
```

| Quadrant | Blip | Ring | Note and owner |
|---|---|---|---|
| Languages and frameworks | C# on .NET (current LTS) | Adopt | Default for backend services. Platform team |
| Languages and frameworks | TypeScript | Adopt | Default for all front-end and Node tooling |
| Languages and frameworks | React with TypeScript | Adopt | Default for **new** web front ends (ADR-0008); shared design system v4 |
| Languages and frameworks | Python | Adopt | Data, ML and scripting. Tanuja's team |
| Languages and frameworks | Next.js | Trial | SMB customer app team; review in two quarters |
| Languages and frameworks | Angular (current versions) | Hold | No new apps. The 2 existing apps are tolerated and kept upgraded |
| Languages and frameworks | Vue | Hold | No new apps; internal quote tool tolerated; move to React when it next changes |
| Languages and frameworks | Svelte | Hold | Marketing microsite replaced by a CMS in wave 1 |
| Languages and frameworks | AngularJS | Hold | **Unsupported since end of 2021.** Sunset: broker portal and one internal app, by the end of wave 3 |
| Data stores | Azure SQL Database | Adopt | Default relational store; golden path provisions it |
| Data stores | Azure Database for PostgreSQL flexible server | Adopt | Default where PostgreSQL features or skills fit |
| Data stores | Azure Cosmos DB | Adopt | For the workloads and boundaries set in the Chapter 3 ADR |
| Data stores | Azure Managed Redis | Adopt | Cache only, never a system of record |
| Data stores | Azure SQL Managed Instance | Trial | Landing place for SQL Server VM replatforming in wave 2 |
| Data stores | SQL Server on VMs | Hold | 2 instances (LedgerOne). Rehost wave 1, replatform wave 2 |
| Data stores | MongoDB Atlas | Hold | 3 clusters: 1 shadow IT with personal data, 1 behind document generation. Retire or migrate in wave 1–2 |
| Data stores | MySQL | Hold | 2 databases. Consolidate to PostgreSQL in wave 2 |
| Data stores | Cassandra on VMs | Hold | Pricing batch. Rehost wave 1, replatform wave 2 |
| Data stores | Neo4j | Hold | No new uses. Fraud graph runs off-road under its own ADR pending a graph-options review |
| Platforms and infrastructure | Azure Container Apps | Adopt | Default compute for new stateless services (ADR-0002); golden path |
| Platforms and infrastructure | Azure Kubernetes Service | Adopt | Platform-team-run clusters only, for workloads Container Apps can't serve |
| Platforms and infrastructure | Azure Functions | Adopt | Event glue and scheduled jobs |
| Platforms and infrastructure | Azure Landing Zones | Adopt | Every subscription; platform team |
| Platforms and infrastructure | Azure Service Bus | Adopt | Default for commands and workflows between services |
| Platforms and infrastructure | AuthPilot (identity SaaS) | Adopt | Every customer login, through OIDC only (Chapter 4, SRC-004) |
| Platforms and infrastructure | NotifyHub (notifications SaaS) | Adopt | Every customer message, only through `notify-adapter` (Chapter 4, SRC-003) |
| Platforms and infrastructure | Microsoft Entra External ID | Assess | Named fallback for customer identity at AuthPilot's renewal; staff stay on Entra ID |
| Platforms and infrastructure | Azure Communication Services | Trial | Tested exit path behind `notify-adapter`, drilled yearly (Chapter 4) |
| Platforms and infrastructure | Azure Deployment Environments | Assess | Self-service test environments; platform spike next quarter |
| Platforms and infrastructure | Self-managed VMs for app workloads | Hold | Only for rehosted legacy, with an exit wave |
| Techniques and tools | Architecture decision records | Adopt | Every significant decision ([Chapter 3](#ea-adr-rfc)) |
| Techniques and tools | Bicep with Azure Verified Modules | Adopt | Infrastructure as code default |
| Techniques and tools | OpenTelemetry | Adopt | Traces, metrics and logs to Azure Monitor |
| Techniques and tools | Service golden path template | Adopt | Repo, pipeline, IaC and catalogue entry in one step |
| Techniques and tools | Feature flags with Azure App Configuration | Trial | Commerce teams; decouple deploy from release |
| Techniques and tools | AI coding assistants on the paved road | Trial | Under the governed set-up in the Agentic SDLC track |
| Techniques and tools | Internal developer portal, Backstage-style | Assess | Platform team to compare build, hosted and bought options using Chapter 4 |
| Techniques and tools | Micro-frontends | Hold | Not by default; ADR required. The broker portal uses a strangler route instead |

### Template 2: technology strategy one-pager

```markdown
# NexaCorp technology strategy, years 1-3 (one page)

## Diagnosis
NexaCorp's technology variety has become a tax on every decision. We run
8 database engines, 5 front-end frameworks and 3 login systems. Security
patches and audit evidence multiply with each one; hiring pools fragment;
data is copied between 7 databases by 11 jobs. Roughly 40% of engineering
time reaches the capabilities customers choose us for. Our core system,
LedgerOne, sits in a colocation facility whose contract ends in year 2.

## Guiding policy
Concentrate engineering on our core - risk pricing, embedded insurance and
fast claims - by making a small paved road the easiest road, buying or
renting context (see sourcing decisions), and paying down variety in funded
waves. We will not fund variety for its own sake.

## Coherent actions (next 4 quarters)
1. Publish radar v1: 4 default data stores, 1 default front-end framework;
   every Hold item gets an inventory and a sunset wave.
2. Platform team ships the service golden path (target: 2 days to production).
3. Reserve 20% of stream-aligned capacity for modernisation, run as waves.
4. TIME review of top applications; eliminate 16 low-value apps first.
5. Roadmaps become outcomes with measures, checked for dependencies and
   capacity before commitment.

## What we will stop doing
- Starting new work on Hold technologies
- Building context capabilities in-house without a sourcing decision
- Promising dated features beyond the next two quarters

## How we'll know (year 3 targets)
Lead time for a new service: 3 weeks -> 1 day | DB engines: 8 -> 4 |
Front-end frameworks: 5 -> 2 | Core share of engineering time: ~40% -> 60%+ |
Applications: ~120 -> under 90

Owner: Principal architect | Sponsor: Sushant Grover, CTO | Review: quarterly
```

### Template 3: TIME assessment

Scores run from 1 to 5. BV is business value, scored by product and business owners. TF is technical fitness, scored by engineering and architecture.

| Application | BV | TF | TIME | R | Wave | Owner |
|---|---|---|---|---|---|---|
| LedgerOne core (policy and billing) | 4 | 1 | Migrate | Rehost, then rearchitect via strangler | 1, then 3 | Core platform group |
| Surviving payments service | 5 | 4 | Invest | Retain and invest | — | Commerce |
| Duplicate payments service | 2 | 3 | Eliminate | Retire, merge callers into the survivor | 1 | Mohit Chawla's team |
| SMB customer app (React) | 5 | 4 | Invest | Retain and invest | — | SMB product |
| Pricing engine | 5 | 3 | Invest | Refactor: modularise, add tests | 2 | Pricing |
| ClaimFlow (bought, customisations growing) | 4 | 4 | Invest | Retain and simplify: freeze new customisations, move custom intake rules into a NexaCorp service | 2 | Claims |
| Data warehouse on SQL Server VMs | 4 | 2 | Migrate | Replatform onto the data platform | 2 | Data (Tanuja) |
| Fraud graph (Neo4j and Python) | 4 | 3 | Invest | Retain, under its own ADR | — | Fraud |
| Broker portal (AngularJS) | 3 | 1 | Migrate | Rearchitect: React, journey by journey | 3 | Broker product |
| Document generation (MongoDB Atlas) | 3 | 2 | Migrate | Replace with a product | 2 | Policy servicing |
| Pricing batch (Cassandra on VMs) | 4 | 2 | Migrate | Rehost, then replatform | 1, then 2 | Pricing |
| Internal quote tool (Vue) | 2 | 3 | Tolerate | Retain; move to React when it next changes | — | Sales ops |
| HR and payroll SaaS | 2 | 4 | Tolerate | Retain | — | People team |
| Shadow analytics app (MongoDB Atlas) | 2 | 1 | Eliminate | Retire; reports move to the data platform | 1 | Data (Tanuja) |
| Marketing microsite (Svelte) | 1 | 3 | Eliminate | Replace with a CMS product | 1 | Marketing |
| Notification scripts (×4) | 3 | 1 | Eliminate | Retire; callers move to NotifyHub via `notify-adapter` | 1 | Commerce |

Rubric, five questions per axis, each scored 1–5 and averaged:

- **Business value:** capability criticality, revenue dependency, number of users, regulatory necessity, strategic fit.
- **Technical fitness:** radar status of its technologies, security posture, change failure rate, cost to run per user, availability of skills.

### Template 4: modernisation wave plan

The axis shows **programme year and month**. Programme month 1 is NexaCorp's month 5. The dates are placeholders for relative time only.

```mermaid
gantt
  title NexaCorp modernisation waves, programme months
  dateFormat YYYY-MM-DD
  axisFormat Y%y M%m
  section Wave 0 foundations
  Radar v1 published :milestone, w0a, 2001-01-01, 0d
  Landing zones ready :w0b, 2001-01-01, 90d
  Service golden path v1 :w0c, 2001-02-01, 90d
  section Wave 1 retire and rehost
  Retire duplicate payments service :w1a, 2001-02-01, 120d
  Retire shadow apps and scripts :w1b, 2001-03-01, 90d
  Microsite to CMS :w1c, 2001-03-01, 60d
  Rehost LedgerOne and colo VMs :w1d, 2001-04-01, 180d
  Colocation exit :milestone, w1e, 2001-12-15, 0d
  section Wave 2 replatform and replace
  SQL Server VMs to SQL Managed Instance :w2a, after w1d, 150d
  Data warehouse to data platform :w2b, 2001-05-01, 200d
  MySQL consolidated to PostgreSQL :w2c, 2001-09-01, 180d
  Document generation replaced :w2d, 2001-10-01, 150d
  ClaimFlow simplified :w2e, 2001-11-01, 180d
  section Wave 3 refactor and rearchitect
  Broker portal to React by journey :w3a, 2002-01-01, 270d
  LedgerOne billing strangled :w3b, 2001-12-01, 270d
  LedgerOne policy admin strangled :w3d, 2002-08-01, 330d
```

| Wave | Theme | Exit criteria | Capacity, engineer-equivalents | Risk owner |
|---|---|---|---|---|
| 0 | Foundations | Landing zones in use by all new subscriptions; golden path used by 3+ teams | Platform team (about 20) | Ankita Bhosale |
| 1 | Retire and rehost | 16 Eliminate apps gone; LedgerOne and colocation VMs in Azure; colocation exited before contract end | 30–44 | Principal architect |
| 2 | Replatform and replace | DB engines 8 → 6; data warehouse on the data platform; document generation on a product; ClaimFlow upgradable within a quarter of each release | 40–50 | Tanuja Rege |
| 3 | Refactor and rearchitect | LedgerOne billing switched off; broker portal fully on React; LedgerOne policy admin strangling under way | 45–50 | Nitin Ahluwalia |

### Template 5: quarterly roadmap (now, next, later)

```markdown
# NexaCorp technology roadmap v3 (agreed month 4, quarterly review)

## NOW - committed (Q2-Q3, year 1)
| Outcome | Measure (from -> to) | Owner | Depends on | Capacity |
|---|---|---|---|---|
| New service to production in 2 days | 3 weeks -> 2 days median | Ankita Bhosale | Landing zones | Platform |
| One payments API for all callers | 2 services -> 1 | Nitin Ahluwalia | Golden path | 12 eng |
| No new engines without an ADR | Radar v1 live; 0 unreviewed new engines | Principal architect | - | TAG |
| Shadow personal-data stores removed | 3 -> 0 outside landing zones | Tanuja Rege | Data platform reports | 6 eng |

## NEXT - planned, target dates (Q4 year 1 - Q1 year 2)
| Outcome | Measure | Owner | Depends on |
|---|---|---|---|
| Leave colocation with no customer downtime | Apps in colo: 9 -> 0; downtime 0 min | Principal architect | Rehost, data warehouse move |
| SMB customers use one login | Unified sign-ins: 0% -> 80% | Mohit Chawla | AuthPilot extension |
| Fewer database engines | 8 -> 6 | Tanuja Rege | Wave 2 |

## LATER - direction, no dates (year 2-3)
- LedgerOne billing switched off; billing on new services
- Broker portal on React; AngularJS gone
- Four database engines; most engineering time on core capabilities

## Trade-offs recorded this quarter
- Broker portal rebuild moved from NOW to NEXT (capacity gap of 13
  engineer-equivalents in Q4). Decided by Sushant Grover, month 4.
- Commerce may borrow modernisation capacity for at most 6 weeks for a
  partner launch; payback in Q1 year 2.
```

### Template 6: radar blip proposal (pull request template)

```markdown
# Radar proposal: Azure Deployment Environments -> Assess

- Proposed by: Platform team (Ankita Bhosale's group)
- Quadrant: Platforms and infrastructure
- Proposed ring: Assess          Current ring: (new)

## Problem it solves
Teams wait days for test environments; 14 long-lived test environments
cost money 24x7 and drift from production.

## Evidence so far
- Platform spike planned; no production use yet
- Fits radar defaults: Bicep, landing zones, Entra ID access

## Cost of variety
- Owned by the platform team; no new skills needed by stream-aligned teams

## Exit if it fails
- Environment definitions are Bicep; can be run from pipelines instead

## Review date
- Two quarters after merge; move to Trial or drop
```

> **Try this Monday:** Run one query to count your database engines in production (the Azure Resource Graph query in the next section is a start), then ask Finance for SaaS database subscriptions on expense claims. Put the number on a slide with the logos, as Jagdish did. It's the most persuasive single slide in this whole chapter.

## The Microsoft and Azure ecosystem

```mermaid
flowchart LR
  subgraph caf["Cloud Adoption Framework"]
    ST["Strategy and Plan"]
    RD["Ready"]
    AD["Adopt"]
    GV["Govern and Manage"]
  end
  ST --> MIG["Azure Migrate"]
  ST --> LX["EA repository<br/>TIME and lifecycle"]
  RD --> LZ["Azure Landing Zones"]
  RD --> POL["Azure Policy"]
  AD --> AZD["Azure Developer CLI templates"]
  AD --> ADE["Azure Deployment Environments"]
  AD --> GHT["GitHub template repos"]
  GV --> ARG["Azure Resource Graph"]
  GV --> CM["Cost Management"]
  GV --> AM["Azure Monitor"]
```

| Concept in this chapter | Microsoft and Azure tooling | How NexaCorp uses it |
|---|---|---|
| **Strategy, plan and adoption journey** | **Cloud Adoption Framework (CAF)**: methodologies including Strategy, Plan, Ready, Adopt, Govern and Manage, with Secure added in recent versions | Strategy and Plan shape the one-pager and the wave plan. Ready is Ankita's landing zones. Adopt covers migrate and innovate. Govern and Manage connect to [Chapter 7](#ea-governance). The methodology list has changed over time, so **check the current docs**. |
| **Discovery, assessment and rehost** | **Azure Migrate**: discovery and assessment of servers, databases and web apps, dependency analysis, and migration tooling. Recent versions also offer business-case reports (**check the current docs**). | Wave 1: discover the colocation VMs, map dependencies (which revealed two forgotten integrations with LedgerOne), size Azure targets and rehost. |
| **Database replatforming** | **Azure Database Migration Service** and the database assessment features in Azure Migrate (check current tooling names) | Wave 2: SQL Server VMs to Azure SQL Managed Instance; MySQL to PostgreSQL. |
| **Landing zones for every wave** | **Azure Landing Zones** (management groups, platform and application landing zones), with Bicep or Terraform accelerators and **Azure Verified Modules** | Wave 0. Nothing rehosts or gets built outside a landing zone. |
| **Enforcing Hold on the radar** | **Azure Policy**, with the deny effect on disallowed resource types and **exemptions** for existing, inventoried usage | New MySQL servers are denied in application landing zones. The two existing ones are exempted with an expiry date that matches their sunset wave. |
| **Inventory of engines** | **Azure Resource Graph** (KQL across subscriptions) and tags | Counts database resources by type each month for the radar's "variety" metric. |
| **Golden paths: templates** | **Azure Developer CLI (azd)** templates (`azd init`, `azd up`), **GitHub template repositories**, reusable workflows in GitHub Actions, and **Azure Pipelines** templates | The service golden path is a template repo plus an azd-compatible structure and Bicep modules. |
| **Golden paths: environments** | **Azure Deployment Environments** (environment definitions in catalogues, governed by a dev centre) and **Microsoft Dev Box** for developer workstations (**check the current docs** for features and naming) | On the radar at Assess: self-service, policy-compliant test environments that expire automatically. |
| **Developer portal** | **Backstage**, the CNCF open-source developer portal framework originally from Spotify, self-hosted or as a commercial hosted product (**check vendors' current offerings**) | At Assess. The Chapter 4 method applies: build, buy or rent the portal. |
| **Roadmaps and planning** | **Azure Boards** Delivery Plans, or **GitHub Projects** roadmap views | The now, next and later roadmap is a GitHub Project with an outcome field and a dependency link field. |
| **Portfolio and TIME** | EA repository tools such as **SAP LeanIX** or **Ardoq**, which offer application portfolio, lifecycle and technology-risk views (**features vary by edition**) | The ~120 applications, their TIME scores, R decisions and radar technologies, kept in one place. |
| **Cost of variety** | **Cost Management**, with tags such as `radar-ring` and `wave`, and FinOps hubs | Shows what Hold technologies cost per month: Kamini's favourite slide in [Chapter 6](#ea-finops). |

Two snippets the platform team actually uses.

**Count database engines across all subscriptions** (Azure Resource Graph):

```kusto
resources
| where type in~ (
    'microsoft.sql/servers/databases',
    'microsoft.sql/managedinstances',
    'microsoft.dbforpostgresql/flexibleservers',
    'microsoft.dbformysql/flexibleservers',
    'microsoft.documentdb/databaseaccounts',
    'microsoft.cache/redis')
| summarize instances = count() by type
| order by instances desc
// Databases on VMs and external SaaS (e.g. Atlas) won't appear here:
// tag VMs with db-engine=<name> and reconcile SaaS from finance records.
```

**Deny new resources of Hold types** (Azure Policy rule; assign at the application landing-zone management group, and exempt inventoried existing resources with an expiry date):

```json
{
  "mode": "All",
  "policyRule": {
    "if": {
      "field": "type",
      "in": [
        "Microsoft.DBforMySQL/flexibleServers"
      ]
    },
    "then": {
      "effect": "deny"
    }
  }
}
```

> **Watch out!** Policy-enforcing the radar is powerful and easy to overdo. Deny **only** closed roads, such as Hold data stores and resources outside approved regions. For everything else, use the audit effect and dashboards. If you deny every non-Adopt technology, the radar has become a cage, and the Trial and Assess rings stop meaning anything.

> 🔗 **Deep dive:** Choosing where services run (Container Apps, AKS, Functions or App Service), and how to move between them later, is in [Services · Ch 8 · The decision tree](#services-compute/h-the-decision-tree) and [Services · Ch 8 · Migration paths between platforms](#services-compute/h-migration-paths-between-platforms). Strangling a .NET Framework system into modern .NET with agents' help is in [Agentic SDLC · Ch 13 · Step 3: strangler-fig modernisation](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net).

## War stories

> **War story: the radar museum.** A retailer published a beautiful internal radar and moved 40 technologies to Hold in its first year. Nobody funded their removal. Three years later, all 40 were still in production, the radar was regarded as decoration, and teams treated Hold as "legacy but fine". The fix took a new CTO: every Hold item got an inventory and a sunset date, retirement got 15% of capacity, and the quarterly radar note led with "retired". NexaCorp took the lesson directly. **A Hold item without a funded exit is just an opinion.**

> **War story: the golden cage.** A bank's platform team built a single mandatory deployment platform. Every service had to use it, with no exceptions. Changing a template took a change request and a six-week wait. Within a year, teams were quietly forking the templates and hand-editing them, which was worse than having no platform at all. The turnaround began when the platform team appointed a product manager, published a roadmap, accepted pull requests to the templates, and started measuring *voluntary* adoption. Ankita has this story pinned above her desk.

> **War story: the rehost that never ended.** An insurer lifted and shifted 300 VMs to the cloud to exit a datacentre. "Optimise later" was the plan. Three years on, most VMs were still oversized, running 24×7, with the same patching burden as before and a cloud bill higher than the old datacentre. The follow-on waves were never funded, because "the migration was finished". NexaCorp's plan puts the rearchitect wave for LedgerOne, with dates and capacity, in the *same* document as the rehost. That's also why Kamini signed it.

## Interview corner

These questions are expanded, with model answers, in [Interview bank · Tier 2, FinOps, build vs buy, strategy and modernisation](#ea-interview-tier2).

**Q1. What is a technology strategy, and how is it different from a roadmap?**

A strategy is a set of choices that addresses a diagnosed challenge. In Rumelt's terms, it is a diagnosis, a guiding policy and coherent actions, and it says what you'll stop doing. A roadmap is the sequenced plan that carries out those actions over time. A roadmap without a strategy is just a list; a strategy without a roadmap is just a wish. At NexaCorp, the strategy is "concentrate on the core by paving a small road and paying down variety in funded waves", and the roadmap is the now, next and later outcomes that do that.

**Q2. How would you run a tech radar so teams trust it rather than resent it?**

Use clear rings (Adopt, Trial, Assess, Hold) and a light, open process: anyone can propose a blip by pull request, a rotating group of senior engineers reviews it, and the radar is released quarterly with a "what changed and why" note. Adopt requires the platform team to pave it. Hold requires an inventory, a sunset date and funded capacity. Let teams go off-road with an ADR, and make them own the cost of the variety they choose. Measure success by the number of engines in production going down, not by the number of blips.

**Q3. You inherit 30 databases on 8 engines. What do you do in your first 90 days?**

Inventory them with Resource Graph and finance records, and classify by data sensitivity. Fix any personal data outside governed landing zones immediately. Publish a radar with three or four default data stores, provisioned by a golden path so they're the easiest choice. Put the rest on Hold, each with an inventory and a wave. Run TIME on the applications that use them. Start with Eliminate and Retire for quick, cheap wins, and fund the remaining consolidation from a protected capacity allocation. Report the engine count every quarter.

**Q4. How do you choose between rehost, replatform, refactor and rearchitect?**

- **Rehost** when there's a hard deadline and the system has to keep working unchanged.
- **Replatform** when the platform is the problem, for example self-managed databases that could be managed services.
- **Refactor** when the design can meet future demand but the code is hard to change.
- **Rearchitect** when it can't meet the next few years of demand, using a strangler fig, never a big bang.

Retire, retain and replace come first in the decision. Often the right answer is a sequence, as with LedgerOne: rehost to meet the colocation deadline, then rearchitect with funded capacity in the same plan.

**Q5. Executives don't believe the roadmap. How do you fix that?**

- Rewrite items as outcomes with measures.
- Use now, next and later, with dates only for committed work.
- Map dependencies across roadmaps, including the data and platform roadmaps.
- Check demand against a capacity envelope *before* committing, and show the trade-offs you made, such as an item moved to "next".
- Review quarterly, and report what was delivered, what moved and why.

Credibility comes from visibly saying no to some things and then delivering the rest.

## Key takeaways

- **Strategy is choice.** Diagnosis, guiding policy and coherent actions, on one page, with an explicit "stop doing" list.
- **Paved road, not a cage.** Make defaults the easiest path, allow off-road with an ADR, and close only the dangerous roads.
- **A radar needs a way on and a funded way off.** Adopt requires paving; Hold requires an inventory, a sunset wave and capacity.
- **Golden paths are how strategy reaches the keyboard.** Run the platform as a product and measure voluntary adoption.
- **TIME sorts the portfolio; the 7 Rs say how; waves say when.** Eliminate first for cheap wins, and never big-bang a rewrite.
- **Rehost is a step, not a destination.** Fund the follow-on wave in the same plan.
- **Roadmaps promise outcomes, not features.** Use now, next and later, and only commit after checking dependencies and capacity.
- **Protect modernisation capacity.** Loans must be explicit, time-boxed and repaid, or the strategy quietly stops.

## Sources

- Richard Rumelt, *Good Strategy/Bad Strategy: The Difference and Why It Matters* (2011): the kernel of diagnosis, guiding policy and coherent actions, and the signs of bad strategy.
- Thoughtworks Technology Radar (thoughtworks.com/radar), published twice a year, and the Thoughtworks "Build Your Own Radar" tool; Zalando's open-source tech radar (github.com/zalando/tech-radar).
- Gartner's TIME model (Tolerate, Invest, Migrate, Eliminate) for application portfolio rationalisation, widely described in EA practice; Gartner's original "5 Rs" of cloud migration (around 2010) and the later "6 Rs" and "7 Rs" popularised by AWS (see AWS Prescriptive Guidance). Lists vary by source.
- Microsoft Learn: Cloud Adoption Framework (Strategy, Plan, Ready, Adopt, Govern, Secure, Manage), Azure Landing Zones, Azure Migrate, Azure Database Migration Service, Azure Policy (effects and exemptions), Azure Resource Graph, Azure Developer CLI, Azure Deployment Environments, Microsoft Dev Box, Azure Verified Modules, and Microsoft's platform engineering guidance.
- The Open Group, The TOGAF Standard, 10th Edition (2022): ADM Phases A, E and F, and the architecture principles format.
- Matthew Skelton and Manuel Pais, *Team Topologies* (2019): platform teams, the thinnest viable platform and X-as-a-Service.
- CNCF TAG App Delivery, "Platforms White Paper" (2023) and the Platform Engineering Maturity Model; Backstage (backstage.io), a CNCF project.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (2018), and DORA (dora.dev): delivery metrics for measuring golden-path outcomes.
- Melissa Perri, *Escaping the Build Trap* (2018): outcomes over outputs; Janna Bastow's now, next and later roadmap format (ProdPad).
- Simon Wardley, *Wardley Maps*: evolution and the timing of build, buy and rent choices behind radar placements.
- Tanya Reilly, *The Staff Engineer's Path* (2022), on technical vision and strategy documents; Will Larson, *Staff Engineer* (2021) and his essays on engineering strategy at lethain.com.
