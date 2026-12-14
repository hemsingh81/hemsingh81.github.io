---
title: The NexaCorp story and cross-link map
track: Enterprise Architecture
date: 2026-12-02
summary: The premise, cast, crisis map and practice evolution behind a story-driven enterprise architecture and technical leadership masterclass, plus a map of every link this track makes into the Services, Messaging, System Design, Design Patterns, Agentic SDLC and Azure AI tutorials.
---

## In short

This track teaches **enterprise architecture (EA) and technical leadership**: the work of making hundreds of engineers move in roughly the same direction without making any of them slower. It's taught through one story. You've just been promoted to principal and enterprise architect at **NexaCorp**, an insurance-and-payments platform for small businesses in the UK and EU. You inherit shadow IT, a £400K-a-month Azure bill, two teams that built the same payment service, and a 40-page architecture document that nobody reads.

Over twelve months you turn an ivory tower into an enablement practice: capability maps the board understands, decision records engineers trust, paved roads that are faster than going around them, guardrails written as code, a cloud bill tied to unit economics, and executive writing that gets decisions made in one meeting.

Every chapter runs the same five-step **leadership mastery loop**. Whenever an enterprise decision touches technical depth this site already teaches (choosing a broker, splitting a monolith, multi-region DR, an AI platform, landing zones, patterns), the chapter explains the decision at board level and links to the exact section that holds the engineering. This page is the map.

## Week 1: the 40-page document

It's 10:00 on the Monday of week 1, two hours after the 07:52 email that made you principal architect. Sushant Grover, the CTO, has booked the small meeting room with the broken blind, and he's brought three things.

The first is a ring binder. It's the **NexaCorp Target State Architecture, v3.2**, all 40 pages of it, printed because, he says, "nobody has ever scrolled past page two on a screen." It has a 2-page glossary, 11 pages of principles ("All services SHALL be loosely coupled"), and a fold-out diagram with 140 boxes and no legend.

"The CEO read the first paragraph," Sushant says. "Then he asked me what it was for. I didn't have a good answer."

The second is a single printed page from Azure Cost Management. Last month's bill is circled in red: **£400K**, up from £150K eighteen months ago. Revenue grew in that time too, but the cloud bill grew roughly three times faster. There's a note in Kamini Sarin's handwriting at the bottom: *"Which product is this? Which customer? Which feature?"* Nobody could tell her.

The third is a two-column screenshot. On the left is `commerce-payments`, built by Nitin Ahluwalia's Commerce teams on Azure SQL. On the right is `payhub`, built by Mohit Chawla's team on Cosmos DB. Both take card payments for small-business insurance premiums. Both talk to the same acquirer. Both have their own retry logic, their own refund flow, their own fraud rules, and their own on-call rota. Together they're two of the **14 microservices in the payments area**, and they disagree about what a "payment" is.

"How did this happen?" you ask.

"The architecture review board," Sushant says. "The queue was nine weeks. Mohit's team couldn't wait nine weeks for a decision on a payments service, so they didn't ask. Nitin's teams did ask. They got approved in week ten, by which point `payhub` was in production. Nobody on the board knew it existed."

He turns the binder over and taps the back cover. "That's the old EA team's legacy. A document nobody reads, a queue nobody waits in, and teams who've learned that the fastest way to get anything done is to route around us. I didn't promote you to run that. I promoted you to make it unnecessary."

Here's what Sushant is describing, drawn the way you'll draw it for him on Friday:

```mermaid
flowchart LR
  team["A product team<br/>needs a decision"]
  arb["Old review board<br/>nine-week queue"]
  doc["40-page target state<br/>unread since v1"]
  wait["Wait nine weeks"]
  bypass["Build it anyway<br/>shadow IT"]
  dup["Duplicate services<br/>30 databases<br/>5 front-end frameworks"]
  bill["£400K a month<br/>nobody can explain"]
  team --> arb
  arb --> wait
  arb -.->|"too slow"| bypass
  doc -.->|"ignored"| team
  bypass --> dup
  wait --> dup
  dup --> bill
```

> **Aha!** Shadow IT is rarely a discipline problem. It's a **price signal**. When the official path costs nine weeks and the unofficial path costs nine days, rational teams choose the unofficial path. You can't fix it by shouting louder. You fix it by making the official path cheaper than the shortcut.

At 11:15 Sushant walks you up one floor to meet Anirudh Bhalla, the CEO. He has a meeting in five minutes and doesn't sit down.

"Sushant says you're the person who's going to fix architecture," he says. "I don't know what that means, and I'm not sure I need to. Here's what I need."

He picks up a marker and writes one line on the glass wall:

**"Make us faster without making us riskier."**

"One page," he says. "Tell me what you'll change, what it costs, and how I'll know it's working. You've got until the end of month 1." And he's gone.

```mermaid
sequenceDiagram
  participant S as Sushant, CTO
  participant Y as You
  participant A as Anirudh, CEO
  participant K as Kamini, CFO
  S->>Y: 40-page document, £400K bill, two payment services
  S->>Y: Make the old review board unnecessary
  Y->>A: First meeting, five minutes
  A->>Y: Make us faster without making us riskier
  A->>Y: One page by the end of month 1
  K-->>Y: Which product, customer and feature burns the money?
  Y->>Y: Week 1 plan, listen before drawing anything
```

You spend the rest of week 1 doing the least glamorous and most important thing an enterprise architect can do: **listening**. You buy coffee for twenty-two team leads. You ask each the same three questions:

1. What slowed you down most last quarter?
2. What decision do you wish someone had made for you?
3. What would you build differently if you could start again?

By Friday you have a page of notes, and the pattern is unmistakable. Nobody asks for *more* architecture. Everybody asks for **fewer surprises, faster answers and somebody who'll make the boring decisions once**. Gayatri Khanna, the VP of Product, puts it more bluntly: "Every time the word 'architecture' appears in a roadmap meeting, my launch date moves right."

That's the job. Not to draw the 141st box. To make the right thing the easy thing, and to explain it in words a CEO, a CFO and a stream-aligned team can all act on.

## The premise

### What NexaCorp is

NexaCorp sells **insurance and payments for small businesses**: public liability, professional indemnity and contents cover for cafés, salons, trades and agencies, paid monthly by card or direct debit, plus a small-business payments product that lets those same customers take card payments themselves. It operates in the UK and the EU. It has two kinds of customer:

| Segment | Who they are | What they want |
|---|---|---|
| **B2C-like SMEs** | Sole traders and micro-businesses who buy a policy online in ten minutes | Instant quotes, a cheap monthly price, and claims paid fast |
| **B2B partners** | Brokers, trade associations and software platforms that embed NexaCorp's cover and payments through APIs | Stable APIs, clear SLAs, and an audit trail that satisfies their own regulators |

The company has about **900 staff**, about **260 engineers** in **22 teams**, and it's grown fast: three acquisitions in four years, each bringing its own stack. The core policy ledger still runs on **LedgerOne**, a 15-year-old system everyone fears and nobody fully understands. Claims run on **ClaimFlow**, a SaaS claims platform. Identity is a mix of Microsoft Entra ID for staff and **AuthPilot**, a customer-identity SaaS that one acquisition brought with it. Notifications go through **NotifyHub**, except where three teams built their own.

### The inherited mess

Here's what you inherit, with the numbers that matter:

| Symptom | The number | Who feels it | Chapter that fixes it |
|---|---|---|---|
| Review queue | 9 weeks, on average, for an architecture review | Every team lead | [Ch 1](#ea-what-is) |
| Duplicated payments | 14 conflicting microservices in payments, two of them doing the same job | Nitin, Mohit, Kamini | [Ch 2](#ea-capabilities) |
| Decisions that don't stick | The Cosmos DB vs Azure SQL debate reopened three times | Saurabh and every new hire | [Ch 3](#ea-adr-rfc) |
| "Let's build our own" | Two teams starting their own notification engine and auth engine | Ankita, Jagdish | [Ch 4](#ea-build-buy) |
| Technology sprawl | 30 databases, 5 front-end frameworks | Hiring managers, Jagdish's security team | [Ch 5](#ea-tech-strategy) |
| Bill shock | £400K a month, growing about 3× faster than revenue | Kamini, then Vandana | [Ch 6](#ea-finops) |
| Audit pain | A SOC 2 audit run from spreadsheets; a public storage account | Jagdish, Ankita | [Ch 7](#ea-governance) |
| Ungoverned AI | Five AI pilots, two using real customer data | Tanuja, Jagdish | [Ch 8](#ea-data-ai) |
| Lost in translation | A £500K refactor pitched in cyclomatic complexity and rejected in five minutes | You, Kamini | [Ch 9](#ea-exec-communication) |
| Autonomy vs alignment | VP priorities that collide; a board called a bottleneck | Nitin, Gayatri, Saurabh | [Ch 10](#ea-leading-influence) |

And here's where the money goes. These shares are **illustrative**: they're the kind of split a company like NexaCorp sees, not a real invoice.

```mermaid
pie showData
  title Where £400K a month goes, illustrative shares in percent
  "Compute for production" : 34
  "Databases, 30 of them" : 22
  "Non-production left running" : 14
  "Logs and telemetry" : 12
  "Data egress and cross-region traffic" : 8
  "AI pilots" : 6
  "Everything else" : 4
```

> **Watch out!** The biggest slice isn't the most interesting one. Production compute is usually the hardest to cut and the easiest to defend. The 14% of non-production running at weekends and the 12% of logs nobody queries are the quick wins. [Chapter 6](#ea-finops) shows how Vandana finds them, and why "who owns this?" is the first question, not "how do we shrink it?"

### Why EA must enable, not gatekeep

There are two caricatures of enterprise architecture, and NexaCorp has lived through both.

The first is the **ivory tower**: a small team that writes target-state documents, runs a review board, and treats every team's design as a draft that needs its approval. It produces beautiful diagrams and slow companies. Teams learn to route around it, and the architecture that actually runs in production drifts further and further from the one in the document.

The second is **no architecture at all**: "you build it, you run it, you choose it." It produces fast teams and an expensive company. Every team makes a locally sensible choice, and the sum of 22 locally sensible choices is 30 databases, 5 front-end frameworks and two payment services.

The job you've been given sits between the two. Sushant's word for it is **enablement**:

| | Ivory tower | No architecture | Enablement (where you're heading) |
|---|---|---|---|
| How decisions get made | A board approves designs | Each team decides alone | Teams decide, inside guardrails, and write it down |
| What architects produce | Documents and approvals | Nothing | Paved roads, principles, decision records, maps |
| How standards are enforced | Reviews and sign-off | They aren't | Policy as code and defaults that are easier than the alternative |
| What architects are measured on | Compliance with the target state | Nothing | Lead time, cost per transaction, audit findings, team satisfaction |
| How it feels to a team | A tollbooth | A free-for-all | A motorway with crash barriers |

> **Ivory tower alert:** If your architecture practice can be described as "a meeting teams must pass before they're allowed to ship", it's a gate, and gates get routed around. If it can be described as "the thing that makes shipping safely faster", it's a road, and teams use roads because they're quicker.

The way to stay on the right side of that line is to model the enterprise as a small number of connected things, and to keep that model alive by tying it to things people already care about: money, risk, teams and customers. Here's NexaCorp's EA metamodel, the spine every chapter hangs off:

```mermaid
erDiagram
  CAPABILITY ||--o{ APPLICATION : "is realised by"
  CAPABILITY ||--o{ VALUE-STREAM-STAGE : "enables"
  APPLICATION ||--o{ DATA-ENTITY : "is system of record for"
  APPLICATION }o--|| TEAM : "is owned by"
  APPLICATION ||--o{ COST-LINE : "incurs"
  APPLICATION ||--o{ DECISION-RECORD : "is shaped by"
  DATA-ENTITY }o--|| DATA-OWNER : "is accountable to"
  TEAM ||--o{ DECISION-RECORD : "writes"
  CAPABILITY {
    string name
    string level
    string strategic_importance
  }
  APPLICATION {
    string name
    string lifecycle
    string hosting
  }
  COST-LINE {
    string tag_cost_centre
    float monthly_gbp
  }
```

> **Aha!** The model is deliberately tiny. Capabilities, applications, data, teams, costs and decisions are enough to answer Anirudh's and Kamini's questions: "Why do we have two payment services?" is a capability with two applications. "Which feature burns the money?" is a cost line with no owner. [Chapter 2](#ea-capabilities) builds the map; [Chapter 6](#ea-finops) wires the cost lines to it.

## Meet the cast

The people of NexaCorp. Each has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Anirudh Bhalla** | CEO | The one-line ask in week 1; the board pack in month 8 | Customers, growth and risk. He reads one page, at most, and he reads the first paragraph twice |
| **Kamini Sarin** | CFO | The bill shock (Ch 6); rejecting the £500K refactor (Ch 9) | Unit economics: cost per policy, cost per payment, and whether a spend line has a name next to it |
| **Sushant Grover** | CTO and your boss | Promoting you; protecting the practice when it gets political (Ch 10) | Enablement, not an ivory tower. He'll back you, once, if you've done the homework |
| **Nitin Ahluwalia** | VP Engineering, Commerce | The payment-service duplication (Ch 2); the priority clash with Gayatri (Ch 10) | His teams' autonomy and their on-call load. His teams built `commerce-payments` |
| **Gayatri Khanna** | VP Product | Every chapter where "architecture" sounds like "delay" | Speed to market. She hates "architecture bottlenecks" and says so in roadmap meetings |
| **Jagdish Naidu** | CISO | The SOC 2 audit and PCI scope surprise (Ch 7); AI governance (Ch 8) | GDPR, SOC 2, PCI DSS and the EU AI Act. He'd rather prevent than detect |
| **Ankita Bhosale** | Head of Platform Engineering | The paved road (Ch 5); landing zones and policy as code (Ch 7) | Golden paths that teams choose because they're faster, not because they're mandatory |
| **Tanuja Rege** | Head of Data | Data ownership and Microsoft Purview (Ch 8); the database consolidation (Ch 5) | Every data entity with one owner, one system of record and one sensitivity label |
| **Mohit Chawla** | Engineering manager | Building `payhub` without asking (Ch 2); the build-vs-buy fight over notifications (Ch 4) | Shipping. He routed around the old board because the board was nine weeks slow |
| **Saurabh Kohli** | Senior engineer you mentor towards architect | Reopening Cosmos DB vs Azure SQL (Ch 3); being mentored (Ch 10) | Being right. Brilliant but blunt; learning that being right isn't the same as being followed |
| **Vandana Shetty** | FinOps lead; joins in Chapter 6 | Cost allocation, unit economics, FOCUS exports and FinOps hubs (Ch 6) | Showback before chargeback, and engineers who see their own cost the day they ship |
| **You** | NexaCorp's new principal and enterprise architect | Every chapter | Decisions that are right now, reversible later, and explained in one page |

Everyone else appears by role only: a board member, an auditor, a new hire, a broker partner, a regulator.

And the outside systems, all fictional:

| System | What it is | Why it matters |
|---|---|---|
| **LedgerOne** | The 15-year-old core policy ledger | Everything depends on it, nobody wants to touch it, and its batch window shapes the whole night |
| **ClaimFlow** | A SaaS insurance claims platform | A "buy" decision that worked, mostly. Its integration is where data ownership gets interesting |
| **AuthPilot** | A customer-identity SaaS that arrived with an acquisition | One of two identity systems; the reason a team wants to build a third (Ch 4) |
| **NotifyHub** | A notifications SaaS | Used by most teams; three teams built their own anyway |

Here's where each person stands when you start. Power is how much they can change your plans; interest is how much they care about architecture right now. The positions are your week-1 judgement, and they move during the year:

```mermaid
quadrantChart
  title Stakeholder map in week 1, power against interest
  x-axis Low interest in architecture --> High interest in architecture
  y-axis Low power --> High power
  quadrant-1 Manage closely
  quadrant-2 Keep satisfied
  quadrant-3 Monitor
  quadrant-4 Keep informed
  Anirudh: [0.22, 0.95]
  Kamini: [0.58, 0.86]
  Sushant: [0.9, 0.9]
  Gayatri: [0.35, 0.78]
  Nitin: [0.62, 0.72]
  Jagdish: [0.74, 0.7]
  Ankita: [0.85, 0.55]
  Tanuja: [0.7, 0.5]
  Mohit: [0.45, 0.32]
  Saurabh: [0.92, 0.2]
```

> **Try this Monday:** Draw this grid for your own organisation, from memory, in ten minutes. Then ask: who is top-left (powerful but not interested)? That's where most architecture initiatives quietly die. You'll learn to move those people right, in [Chapter 10](#ea-leading-influence), by talking about their problem rather than yours.

## The crisis map

Every chapter opens with an organisational crisis. Here's the whole map, in story order:

| Ch | Stage | The crisis | What it forces you to learn |
|---|---|---|---|
| [1](#ea-what-is) | Week 1 | Promoted into chaos. The last EA team ran an ivory tower: a 40-page document, a 9-week review queue, and teams routing around them into shadow IT. | What EA actually is; TOGAF without the bureaucracy; BDAT; Team Topologies; enablement over gatekeeping |
| [2](#ea-capabilities) | Month 1 | Anirudh asks "why do we have two payment services?" Engineering answers in APIs and Kubernetes; the board talks customer acquisition. Nobody can map spend to capabilities. | Business capability maps, value streams, heat maps, and tying applications and cost to them |
| [3](#ea-adr-rfc) | Month 2 | A new hire reopens Cosmos DB vs Azure SQL for the third time. Nobody remembers why it was decided. Decisions live in Teams chats. | Architecture decision records, RFCs, a lightweight review board, and decision hygiene |
| [4](#ea-build-buy) | Month 3 | Teams want to build their own notification and auth engines. Vendors promise magic. | Build vs buy vs open source, Wardley mapping, total cost of ownership, exit plans |
| [5](#ea-tech-strategy) | Month 4 | 30 databases and 5 front-end frameworks: a hiring and security nightmare, and no roadmap anyone believes. | Technology strategy, a tech radar, paved roads, and roadmaps people trust |
| [6](#ea-finops) | Month 5 | Bill shock: £400K a month, growing 3× faster than revenue. Nobody knows which feature burns money. Vandana joins. | FinOps phases, FOCUS, cost allocation, unit economics, and Azure's cost levers |
| [7](#ea-governance) | Month 6 | A SOC 2 audit and a PCI scope surprise. Manual checklists. A storage account found public. Tech debt nobody manages. | Governance as code, landing zones, Azure Policy, compliance evidence, and the tech-debt quadrant |
| [8](#ea-data-ai) | Month 7 | Teams spin up AI pilots with customer data. No data ownership. The EU AI Act on the horizon. | Data ownership, Microsoft Purview, an AI platform with guardrails, and AI risk tiers |
| [9](#ea-exec-communication) | Month 8 | You pitch a £500K refactor in terms of coupling and cyclomatic complexity. Kamini rejects it in five minutes. | The Pyramid Principle, BLUF, one-page memos, and translating tech into risk, revenue, speed and cost |
| [10](#ea-leading-influence) | Months 9–12 | Nitin and Gayatri's priorities collide. The review board is called a bottleneck. You mentor Saurabh. Culture change across autonomous teams. | Leading without authority, influence, mentoring architects, and changing culture at scale |
| — | Any time | You need the artefact, not the chapter. | [The template library](#ea-templates): ADRs, RFCs, scorecards, principles, memos and more |
| — | Before an interview | You need to say it out loud, under pressure. | Interview banks: [Tier 1](#ea-interview-tier1), [Tier 2](#ea-interview-tier2) and [Tier 3](#ea-interview-tier3) |

The same year, laid out in time:

```mermaid
timeline
  title NexaCorp's first year with an enterprise architect
  Week 1 : Promoted into chaos : The 40-page document and the nine-week queue
  Month 1 : Why two payment services? : The first capability map
  Month 2 : Cosmos DB vs Azure SQL, round three : The first decision records
  Month 3 : Build our own notifications and auth? : Wardley maps and total cost of ownership
  Month 4 : Thirty databases and five front-end frameworks : The tech radar and the paved road
  Month 5 : Bill shock at £400K a month : Vandana joins and unit economics arrive
  Month 6 : SOC 2 and a PCI scope surprise : Policy as code and landing zones
  Month 7 : AI pilots with customer data : Purview and the AI platform
  Month 8 : The £500K refactor rejected in five minutes : The one-page memo
  Months 9 to 12 : Competing VPs and a board called a bottleneck : Influence, mentoring and culture
```

And here's how that year feels from Mohit's team's side: the people who routed around the old board in the first place. The scores are illustrative: 5 is "architecture helped us ship", 1 is "architecture cost us a quarter".

```mermaid
journey
  title Mohit's team and architecture over the year, illustrative scores
  section Before you arrive
    Wait nine weeks for a review: 1: Mohit
    Build payhub without asking: 3: Mohit
    Discover commerce-payments exists: 1: Mohit, Nitin
  section Months 1 to 4
    Capability map shows the duplicate: 2: Mohit, Nitin
    ADR settles the database question: 4: Mohit, Saurabh
    Paved road gives a service in a day: 5: Mohit, Ankita
  section Months 5 to 8
    Cost per payment on their dashboard: 4: Mohit, Vandana
    Policy blocks a public storage account: 3: Mohit, Jagdish
  section Months 9 to 12
    Payments consolidation lands: 4: Mohit, Nitin
    Saurabh runs the review, not you: 5: Mohit, Saurabh
```

> **Aha!** Look at the dip in month 6. Guardrails always cost something on the day they bite. The test of a good guardrail isn't whether anyone complains. It's whether the complaint is "this stopped me doing something risky" rather than "this stopped me doing my job". [Chapter 7](#ea-governance) is about telling the two apart.

## How NexaCorp's architecture practice evolves

Here's the architecture practice at four moments in its life. Each change answers a crisis, and each stage keeps what worked from the one before. Notice what disappears along the way: approvals, documents and meetings. Notice what appears: defaults, records, code and numbers.

### Stage 1 · The ivory tower you inherit (week 0)

A central EA team of four reviews every significant design. The review board meets fortnightly and works through a queue; the average wait is nine weeks. The target-state document is the authority, but it describes a company that doesn't exist. Nobody can tell you which applications exist, who owns them, or what they cost.

| What exists | What it actually does |
|---|---|
| The 40-page target state | Sits in SharePoint. Last opened by the board itself |
| The review board | Approves 60% of designs, "approves with conditions" 35%, and never checks the conditions |
| A principles list of 31 items | Contradicts itself in four places; nobody can name five of them |
| An application inventory spreadsheet | 212 rows, 70 of them for systems that no longer exist |

### Stage 2 · Map, decide and write it down (months 1 to 3)

You don't abolish the board in week 1. You make it unnecessary for most decisions. You build a one-page capability map with Nitin, Gayatri and Kamini, and you colour it by spend and pain. You introduce **architecture decision records** in the repo, next to the code, with a two-page template. Decisions that affect one team are that team's ADR, reviewed by its peers. Only decisions that cross team boundaries, or are expensive to reverse, come to a much lighter review: weekly, 45 minutes, with a five-working-day promise.

Here's how a decision lives from month 2 onwards:

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Proposed: author opens a pull request
  Proposed --> Accepted: owners approve within five days
  Proposed --> Rejected: a better option wins
  Accepted --> Deprecated: no longer recommended
  Accepted --> Superseded: a newer ADR replaces it
  Superseded --> [*]
  Deprecated --> [*]
  Rejected --> [*]
```

> 🔗 **Deep dive:** When an ADR is about a technical choice, the depth lives elsewhere on this site. For example, the queue-versus-stream decision behind NexaCorp's payment events is worked through as a full decision record in [Messaging · Ch 7 · Choosing a broker — The decision record](#messaging-choosing/h-the-decision-record). [Chapter 3](#ea-adr-rfc) teaches the enterprise half: who decides, how it's recorded, and how it's found again in a year.

### Stage 3 · Paved roads and guardrails as code (months 4 to 7)

Once decisions are written down, the most common ones become **defaults**. Ankita's platform team builds the paved road: a service template, a pipeline, a landing zone, observability and secrets wiring, all on by default. Choosing the paved road takes a day; going off it is allowed, but you write an ADR saying why. Vandana's cost allocation and Jagdish's compliance controls are built into the same road, so the cheap, compliant option is also the fast one.

Governance moves from review meetings into **Azure Policy**, **Microsoft Defender for Cloud** and **Microsoft Purview**: the storage account that was public in month 6 can't be created public in month 7.

### Stage 4 · Leadership and influence (months 8 to 12)

The last stage has almost no new tools. It's about **people**: one-page memos that get a £500K decision made in a meeting, a review board that senior engineers like Saurabh chair, VPs who settle priority clashes with a shared capability map rather than escalation, and a practice measured on outcomes (lead time, cost per payment, audit findings, team satisfaction) rather than on how many designs it approved.

### The operating model, after

This is NexaCorp's architecture operating model at the end of the year. Read it from the left: most decisions never leave the team.

```mermaid
flowchart LR
  subgraph teams["Stream-aligned teams"]
    t1["Team decision<br/>inside guardrails"]
    t2["Team ADR<br/>in the repo"]
  end
  subgraph platform["Platform and enabling teams"]
    p1["Paved road<br/>templates and pipelines"]
    p2["Azure Policy<br/>guardrails as code"]
    p3["Cost Management<br/>showback by team"]
  end
  subgraph practice["Architecture practice"]
    a1["Capability map<br/>and tech radar"]
    a2["Light review<br/>cross-team decisions only"]
    a3["Coaching and<br/>architect guild"]
  end
  t1 --> t2
  p1 --> t1
  p2 --> t1
  p3 --> t1
  t2 -.->|"crosses teams or is hard to reverse"| a2
  a2 --> a1
  a1 --> p1
  a3 --> t1
```

> **Aha!** The arrows from the platform into the teams matter more than the arrow from the teams into the review. Every rule you turn into a default is a review you never have to hold. That's how a practice of four architects supports 260 engineers without becoming a queue.

### Before and after

The same practice, side by side:

```mermaid
flowchart TB
  subgraph before["Week 0 · Ivory tower"]
    b1["Target-state document"]
    b2["Review board<br/>nine-week queue"]
    b3["Teams route around it"]
    b4["Sprawl and bill shock"]
    b1 --> b2 --> b3 --> b4
  end
  subgraph after["Month 12 · Enablement"]
    f1["Capability map<br/>and principles"]
    f2["Paved road and<br/>policy as code"]
    f3["Teams decide<br/>and write ADRs"]
    f4["Outcomes measured<br/>cost, speed, risk"]
    f1 --> f2 --> f3 --> f4
    f4 -.->|"feedback"| f1
  end
```

| Measure | Week 0 | Month 12, illustrative target | Chapter |
|---|---|---|---|
| Wait for an architecture decision | 9 weeks | 5 working days for cross-team; same day for team-level | [1](#ea-what-is), [3](#ea-adr-rfc) |
| Payment services | 14, two duplicated | 5, one per capability, after a two-quarter consolidation | [2](#ea-capabilities), [9](#ea-exec-communication) |
| Databases in production | 30 engines and editions | 4 on the radar's "Adopt" ring, the rest on "Hold" with exit dates | [5](#ea-tech-strategy) |
| Front-end frameworks | 5 | 1 standard, 1 tolerated, 3 being retired | [5](#ea-tech-strategy) |
| Cloud bill growth vs revenue | About 3× faster | Slower than revenue, with cost per policy falling | [6](#ea-finops) |
| Spend with a named owner | Under half | Over 95% | [6](#ea-finops) |
| Audit evidence | Spreadsheets and screenshots | Policy compliance exports and dashboards | [7](#ea-governance) |
| AI use cases with a named data owner | 0 of 5 | Every one, with a risk tier | [8](#ea-data-ai) |
| Time for the board to approve a major spend | Three meetings | One meeting, one page | [9](#ea-exec-communication) |

> **Watch out!** Those month-12 numbers are targets in a story, not benchmarks. Use the *shape*: fewer queues, more defaults, money with names on it. Set your own numbers from your own baseline, and measure the baseline before you change anything.

### The whole journey as a roadmap

Here's the year as the roadmap you show Sushant in month 1. It's honest about overlap: nothing finishes neatly before the next thing starts.

```mermaid
gantt
  title Architecture practice roadmap, year 1
  dateFormat YYYY-MM-DD
  axisFormat Month %m
  section Foundations
  Listen, map capabilities, baseline :f1, 2026-01-05, 60d
  ADRs and the light review :f2, 2026-02-02, 60d
  section Strategy
  Build vs buy and Wardley maps :s1, 2026-03-02, 45d
  Tech radar and paved road v1 :s2, 2026-04-01, 90d
  section Money and risk
  FinOps with Vandana :m1, 2026-05-01, 120d
  Policy as code and landing zones :m2, 2026-06-01, 90d
  Data and AI governance :m3, 2026-07-01, 90d
  section People
  Executive writing :p1, 2026-08-03, 60d
  Influence, mentoring and culture :p2, 2026-09-01, 120d
```

## The 5-step leadership mastery loop

Every chapter from 1 to 10 is taught with the same five steps, in the same order. Once you've done it a few times, you'll run the loop on your own organisation's problems.

```mermaid
flowchart LR
  s1["1 · The organisational crisis<br/>pain, people and numbers"]
  s2["2 · The framework in plain English<br/>analogies and diagrams"]
  s3["3 · Boundaries and anti-patterns<br/>when, when not, how it fails"]
  s4["4 · Templates and artefacts<br/>filled in for NexaCorp"]
  s5["5 · The Microsoft ecosystem<br/>real tools and where they fit"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next crisis"| s1
```

| Step | Section in each chapter | The question it answers | What you'll get |
|---|---|---|---|
| **1 · The organisational crisis** | The organisational crisis | Why would anyone need this? | A scene with people, money and a deadline. Frameworks stick when you remember the pain they removed. |
| **2 · The framework in plain English** | The framework in plain English | What is it, really, without the bureaucracy? | Analogies, Mermaid diagrams, and only the parts of the framework that change a decision |
| **3 · Boundaries, trade-offs and anti-patterns** | Boundaries, trade-offs and anti-patterns | When should I use it, when shouldn't I, and how does it fail? | Exact organisation-size and stage triggers, the ivory-tower traps, and a "how to choose" rule |
| **4 · Templates and artefacts** | Templates and artefacts | What do I hand to people on Monday? | Copy-pasteable Markdown templates, already filled in with NexaCorp's content |
| **5 · The Microsoft and Azure ecosystem** | The Microsoft and Azure ecosystem | Which tools make it real? | Cost Management, the FinOps toolkit, Azure Policy, landing zones, Purview, GitHub, Azure Boards, Entra, Defender for Cloud and EA repository tools |

Step 3 is the heart of the track. Most EA material stops at step 2: it describes the framework and leaves you to discover, painfully, that a capability map nobody uses is shelfware and a review board with a queue is a tollbooth. Interviews for principal, enterprise architect and engineering leadership roles are won and lost at step 3.

After the five steps, every chapter closes the same way:

| Section | What it's for |
|---|---|
| **War stories** | Two or three short stories of a practice failing or recovering, NexaCorp ones or well-known patterns of failure |
| **Interview corner** | Three to five questions with model answers, linked to the three interview banks |
| **Key takeaways and sources** | Revision notes, and the real standards, books and Microsoft Learn pages behind the chapter |

You'll see these callouts throughout:

> 🔗 **Deep dive:** The technical depth is already on this site. This track explains the enterprise decision, then links you to the exact section.

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that catches experienced leaders.

> **Ivory tower alert:** Governance going too far: the point where a practice starts slowing the teams it exists to help.

> **Try this Monday:** A small, concrete thing you can do at work this week.

> **Mini-challenge:** A scenario to think through, with the answer folded underneath.

> **War story:** A short story of something going wrong, and what it taught.

The NexaCorp story is illustrative: it's the kind of thing that happens in real companies, told through one. The standards, frameworks and Microsoft products are real. Money in examples is illustrative and in pounds; no real vendor prices are quoted. Azure renames things often, so check product names and features against Microsoft Learn before you rely on them.

## The cross-link map

This track has one rule above all others: **explain the enterprise decision, link to the engineering**. This site already has deep tutorials on microservices (the SwiftBite story), messaging (QuickCart), system design (PulseStream), design patterns (NexusCommerce), the Agentic SDLC, the Azure AI Playbook, Angular and React. When an EA decision touches something taught there, the chapter does three things:

1. It explains why the decision matters to the business: risk, revenue, speed or cost.
2. It explains who decides, how it's recorded, and how it's governed.
3. It adds a deep-dive callout that links to the exact section for the engineering, like this:

> 🔗 **Deep dive:** Covered in detail in [Messaging · Ch 7 · Choosing a broker — The five questions, in order](#messaging-choosing/h-the-five-questions-in-order).

Here's where the deep dives live:

```mermaid
mindmap
  root((NexaCorp EA track))
    Services
      Breaking the monolith
      Who owns the data
      Gateways and BFF
      Security and governance
      Deployments and DORA
      Scale, reliability and cost
    Messaging
      Choosing a broker
      The honest cost method
    System Design
      Multi-region and DR
      Data residency
      Polyglot persistence
    Design Patterns
      Strangler fig and ACL
      Resilience patterns
      Selection matrix
    Agentic SDLC
      Enterprise playbook
      Change and ROI
      Legacy codebases
    Azure AI Playbook
      Production guardrails
      Tokens and cost
```

And here's the full map. The left column is the enterprise decision; the middle is where the engineering lives; the right is what this track adds on top.

| EA decision or topic | Where the technical depth lives | What this track adds |
|---|---|---|
| **Choosing a message broker** as an enterprise standard | [Messaging · Ch 7 — The five questions, in order](#messaging-choosing/h-the-five-questions-in-order); [The decision record](#messaging-choosing/h-the-decision-record); [The honest cost method](#messaging-choosing/h-the-honest-cost-method) | Whether a broker belongs on the tech radar's "Adopt" ring, who owns the platform, and how one standard is set for 22 teams without banning the exceptions that need something else ([Ch 3](#ea-adr-rfc), [Ch 5](#ea-tech-strategy)) |
| **Decomposing a monolith** and the payments consolidation | [Services · Ch 2 — Step 3: decide which module to extract first](#services-breaking-monolith/h-step-3-decide-which-module-to-extract-first); [The distributed monolith](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds); [Patterns · Ch 2 — Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith) | Using the capability map to decide which of the 14 payment services to merge, the business case, and the order that keeps revenue safe ([Ch 2](#ea-capabilities), [Ch 9](#ea-exec-communication)) |
| **Team boundaries and Conway's law** | [Services · Ch 2 — Conway's Law](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart); [Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple) | Team Topologies at company scale: aligning 22 teams to capabilities, and the inverse Conway manoeuvre as an org-design decision ([Ch 1](#ea-what-is), [Ch 10](#ea-leading-influence)) |
| **Data ownership** and systems of record | [Services · Ch 3 — Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door); [Database per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database); [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests) | A named data owner per entity, Microsoft Purview classification, and the GDPR accountability chain from the board to the table ([Ch 8](#ea-data-ai)) |
| **Database standards**: Cosmos DB vs Azure SQL, and 30 databases | [System Design · Ch 5 — Polyglot persistence](#sd-storage-engines/h-5-polyglot-persistence); [Services · Ch 3 — Polyglot persistence](#services-data/h-polyglot-persistence-the-right-store-for-each-job) | Turning a recurring technical debate into an ADR, a radar entry and a retirement plan for the long tail ([Ch 3](#ea-adr-rfc), [Ch 5](#ea-tech-strategy)) |
| **Multi-region and disaster recovery** | [System Design · Ch 11 — RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything); [Choosing a DR strategy](#sd-multi-region/h-choosing-a-dr-strategy); [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) | Turning RTO and RPO into a board-level risk appetite, pricing each rung of the DR ladder, and UK and EU residency as a compliance decision ([Ch 7](#ea-governance), [Ch 9](#ea-exec-communication)) |
| **Resilience standards** | [Patterns · Ch 9 — How these patterns combine](#dp-resilience/h-how-these-patterns-combine); [Services · Ch 5 — Retries done right](#services-resilience/h-retries-done-right); [Services · Ch 11 — SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets) | Making resilience a paved-road default and an SLO a business promise, not a team preference ([Ch 5](#ea-tech-strategy), [Ch 7](#ea-governance)) |
| **API gateway and BFF** as shared platforms | [Patterns · Ch 7 — Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends); [Who owns the BFF?](#dp-gateway-bff/h-who-owns-the-bff); [Services · Ch 7 — Azure API Management](#services-gateways/h-azure-api-management-the-reception-desk) | Who funds and owns the shared gateway, the partner API product for brokers, and the platform-team interaction mode ([Ch 1](#ea-what-is), [Ch 4](#ea-build-buy)) |
| **Landing zones, identity and security baselines** | [Services · Ch 10 — Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance); [Identity is the new perimeter](#services-security/h-identity-is-the-new-perimeter); [Patterns · Ch 12 — Gatekeeper](#dp-ops-security/h-pattern-gatekeeper) | The management-group hierarchy, policy initiatives mapped to SOC 2 and PCI DSS, exemptions with expiry dates, and audit evidence ([Ch 7](#ea-governance)) |
| **Deployment and delivery standards** | [Services · Ch 9 — Deploy is not release](#services-deployments/h-deploy-is-not-release); [Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics) | DORA metrics as the practice's own scorecard, and change approval designed for speed rather than ceremony ([Ch 1](#ea-what-is), [Ch 7](#ea-governance)) |
| **Observability standards** and the telemetry bill | [Services · Ch 4 — Monitoring vs observability](#services-observability/h-monitoring-vs-observability); [Step 11: keeping the telemetry bill boring](#services-observability/h-step-11-keeping-the-telemetry-bill-boring) | Observability on the paved road, and log ingestion as a FinOps line with an owner ([Ch 5](#ea-tech-strategy), [Ch 6](#ea-finops)) |
| **Compute placement** and its total cost | [Services · Ch 8 — The decision tree](#services-compute/h-the-decision-tree); [Total cost of ownership](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see) | A small set of approved hosting platforms, and TCO that includes the people who run them ([Ch 4](#ea-build-buy), [Ch 5](#ea-tech-strategy)) |
| **Choosing and combining patterns** | [Patterns · Ch 13 — Choosing in five questions](#dp-selection-matrix/h-choosing-in-five-questions); [Complexity budget](#dp-selection-matrix/h-complexity-budget); [The review checklist](#dp-selection-matrix/h-the-review-checklist) | When a pattern choice needs a cross-team review and when it's a team's own call, and a complexity budget the review board can enforce ([Ch 3](#ea-adr-rfc)) |
| **Agentic SDLC governance** | [Agentic · Ch 9 — The paved road](#agentic-enterprise/h-the-paved-road); [Human approval gates](#agentic-enterprise/h-human-approval-gates); [Agentic · Ch 10 — Measuring what actually matters](#agentic-change-roi/h-measuring-what-actually-matters); [Agentic · Ch 11 — Start with a threat model](#agentic-security/h-start-with-a-threat-model-not-a-settings-file) | Coding agents as an enterprise capability: approved tools, data boundaries, ROI the CFO accepts, and accountability for agent-written code ([Ch 7](#ea-governance), [Ch 8](#ea-data-ai)) |
| **The AI platform on Azure** | [Agentic · Ch 9 — APIM as the AI gateway](#agentic-enterprise/h-apim-as-the-ai-gateway); [Azure AI · Production — Responsible AI](#azure-production/h-5-responsible-ai-build-it-in-don-t-bolt-it-on); [Azure AI · The Azure AI service map](#azure-big-picture/h-the-azure-ai-service-map) | One AI platform instead of five pilots, AI risk tiers, EU AI Act readiness, and Purview labels that follow data into prompts ([Ch 8](#ea-data-ai)) |
| **FinOps, scaling and cost** | [Services · Ch 11 — FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters); [Azure AI · Tokens and cost — Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team); [Services · Ch 11 — The Well-Architected review](#services-scale/h-11-the-well-architected-review) | The FinOps operating model: Inform, Optimize, Operate; FOCUS exports; showback before chargeback; and unit economics Kamini can take to the board ([Ch 6](#ea-finops)) |
| **Legacy modernisation**: LedgerOne | [Patterns · Ch 6 — Strangler fig](#dp-strangler-acl/h-pattern-strangler-fig); [Anti-corruption layer](#dp-strangler-acl/h-pattern-anti-corruption-layer); [Agentic · Ch 13 — Migration programmes with agents](#agentic-legacy/h-step-6-migration-programmes-with-agents) | Funding modernisation as a portfolio, sequencing it by capability, and keeping the board's patience over a multi-year programme ([Ch 5](#ea-tech-strategy), [Ch 9](#ea-exec-communication)) |
| **Front-end standards**: five frameworks | [React · Ch 17 — Trade-offs and anti-patterns](#react-architecture/h-trade-offs-and-anti-patterns); [Angular · Ch 15 — Modern vs legacy, and the trade-offs](#ng-micro-frontends/h-modern-vs-legacy-and-the-trade-offs) | Picking one standard on the radar, the hiring and security case for it, and a retirement plan that doesn't stop feature work ([Ch 5](#ea-tech-strategy)) |

> **Watch out!** A deep-dive link is not a decision. "See the messaging tutorial" doesn't tell a team whether Azure Service Bus is NexaCorp's standard. The ADR does. Links carry the *how*; this track carries the *who decides, why, and what it costs*.

## Master table of contents

| Ch | Page | The question it answers |
|---|---|---|
| — | [The NexaCorp story and cross-link map](#ea-story) | What's the story, who's in it, and where does every deep dive live? (You are here.) |
| — | [Enterprise architect and leader cheat sheet](#ea-cheatsheet) | Every framework on one line, decision trees, phrases, rules of thumb and a 30-60-90 day plan |
| — | [The template library](#ea-templates) | ADRs, RFCs, scorecards, principles, memos and more, ready to copy |
| 1 | [What enterprise architecture actually is](#ea-what-is) | What's EA for, how TOGAF and Team Topologies help, and how do you stop being an ivory tower? |
| 2 | [Business capability maps and value streams](#ea-capabilities) | How do you explain two payment services to a CEO, and tie spend to what the business does? |
| 3 | [Architecture decision records and RFC culture](#ea-adr-rfc) | How do decisions get made once, recorded, and found again a year later? |
| 4 | [Build vs buy vs open source](#ea-build-buy) | When should a team build a notification engine, and when should it buy one? |
| 5 | [Technology strategy, tech radar and roadmaps](#ea-tech-strategy) | How do 30 databases become four, and how do you write a roadmap people believe? |
| 6 | [FinOps and cloud economics on Azure](#ea-finops) | Why is the bill £400K a month, and what's the cost of one policy? |
| 7 | [Governance as code, compliance and technical debt](#ea-governance) | How do you pass SOC 2 and PCI DSS without spreadsheets, and manage debt on purpose? |
| 8 | [Data and AI architecture governance](#ea-data-ai) | Who owns the data, and how do AI pilots become a governed platform? |
| 9 | [Writing and presenting for executives](#ea-exec-communication) | How do you get a £500K decision made in one meeting? |
| 10 | [Leading without authority, mentoring and influence](#ea-leading-influence) | How do you lead VPs you don't manage, and grow the next architects? |
| — | [Interview bank · Tier 1](#ea-interview-tier1) | ADRs, governance, capability maps and TOGAF |
| — | [Interview bank · Tier 2](#ea-interview-tier2) | FinOps, build vs buy, strategy and modernisation |
| — | [Interview bank · Tier 3](#ea-interview-tier3) | Executive scenarios and CTO-level cases |

## Choose your reading path

Start from what you need this quarter:

```mermaid
flowchart TB
  q{"Where are you starting from?"}
  p1["New architect<br/>story, 1, 2, 3, 5, 7,<br/>cheat sheet, then the rest"]
  p2["Engineer moving into leadership<br/>1, 3, 9, 10, then 2, 4, 6"]
  p3["Interview soon<br/>cheat sheet, then Tiers 1, 2 and 3"]
  p4["Talking to executives<br/>2, 6, 9, then the memo templates"]
  q -->|"new in the role"| p1
  q -->|"senior engineer stepping up"| p2
  q -->|"interviewing"| p3
  q -->|"board and budget work"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **A new enterprise or principal architect** | This page → [1](#ea-what-is) → [2](#ea-capabilities) → [3](#ea-adr-rfc) → [5](#ea-tech-strategy) → [7](#ea-governance) → [cheat sheet](#ea-cheatsheet) → [4](#ea-build-buy), [6](#ea-finops), [8](#ea-data-ai), [9](#ea-exec-communication), [10](#ea-leading-influence) | Foundations, then the artefacts you'll be asked for in month 1 (maps, ADRs, a radar, guardrails), then money, data and people. Use the cheat sheet's 30-60-90 plan as your own. |
| **An engineer moving into leadership** | [1](#ea-what-is) → [3](#ea-adr-rfc) → [9](#ea-exec-communication) → [10](#ea-leading-influence) → [2](#ea-capabilities) → [4](#ea-build-buy) → [6](#ea-finops) | You already know the technology. What's new is deciding through other people, writing for executives, and influencing without authority. Skip the deep-dive callouts; you've probably lived them. |
| **Preparing for an interview** | [Cheat sheet](#ea-cheatsheet) → [Tier 1](#ea-interview-tier1) → [Tier 2](#ea-interview-tier2) → [Tier 3](#ea-interview-tier3), dipping into chapters when an answer feels thin | Principal and EA interviews probe boundaries ("when wouldn't you use an ARB?") and translation ("explain this to the CFO"). The chapters' step 3 and step 5 sections are interview gold. |
| **An exec-facing communicator** (head of architecture, VP, CTO) | [2](#ea-capabilities) → [6](#ea-finops) → [9](#ea-exec-communication) → [templates](#ea-templates) → [10](#ea-leading-influence) → [Tier 3](#ea-interview-tier3) | Capability maps and unit economics are the two languages boards speak. Chapter 9 turns them into one-page memos; Tier 3 rehearses the hard conversations. |

**A ten-day plan** for an interview or a new role (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's one-line definitions | Explain "enablement, not gatekeeping" with one NexaCorp example |
| 2 | Chapter 1 | Walk the ADM phases in two minutes, then say which three you'd actually run at NexaCorp |
| 3 | Chapter 2 | Draw NexaCorp's level-1 capability map from memory; colour it by spend |
| 4 | Chapter 3 and the ADR template | Write the Cosmos DB vs Azure SQL ADR in 15 minutes |
| 5 | Tier 1 bank | Answer every question in under two minutes |
| 6 | Chapters 4 and 5 | Build vs buy for notifications; place five technologies on a radar and defend them |
| 7 | Chapters 6 and 7 | Explain the £400K bill to Kamini in unit economics; name three Azure Policy effects and when to use each |
| 8 | Tier 2 bank, Chapter 8 | Time yourself: three minutes per answer, boundaries first |
| 9 | Chapters 9 and 10 | Rewrite the £500K refactor pitch as a one-page memo with the answer first |
| 10 | Tier 3 bank | One full scenario: your first 90 days as NexaCorp's enterprise architect, told to a panel |

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Enterprise architecture (EA)** | The practice of aligning business strategy, information, applications and technology so a whole organisation can change safely and cheaply | [Ch 1](#ea-what-is) |
| **Enablement** | An architecture practice that makes the right thing the easy thing, through defaults and coaching rather than approvals | [Ch 1](#ea-what-is) |
| **Ivory tower** | An architecture team that produces documents and approvals but is disconnected from delivery, and gets routed around | [Ch 1](#ea-what-is) |
| **Shadow IT** | Technology built or bought outside the official process, usually because the official process was too slow | [Ch 1](#ea-what-is) |
| **TOGAF** | The Open Group Architecture Framework; the 10th Edition (2022) is modular, with Fundamental Content and Series Guides | [Ch 1](#ea-what-is) |
| **ADM** | TOGAF's Architecture Development Method: Preliminary, then phases A to H, with Requirements Management at the centre | [Ch 1](#ea-what-is) |
| **BDAT** | The four architecture domains: Business, Data, Application, Technology | [Ch 1](#ea-what-is) |
| **Architecture principle** | A durable rule written as name, statement, rationale and implications | [Ch 1](#ea-what-is) |
| **Team Topologies** | A model of four team types (stream-aligned, enabling, complicated-subsystem, platform) and three interaction modes | [Ch 1](#ea-what-is) |
| **Conway's law** | Systems end up mirroring the communication structure of the organisation that builds them | [Ch 1](#ea-what-is) |
| **Inverse Conway manoeuvre** | Changing the team structure deliberately so the architecture you want becomes the natural one | [Ch 10](#ea-leading-influence) |
| **Business capability** | Something the business does, independent of how or by whom, such as "Take payment" or "Settle a claim" | [Ch 2](#ea-capabilities) |
| **Capability map** | A layered picture of all capabilities (level 1 to level 3), used to tie applications, teams and spend to the business | [Ch 2](#ea-capabilities) |
| **Value stream** | The end-to-end sequence of stages that delivers value to a customer, such as "Quote to policy" | [Ch 2](#ea-capabilities) |
| **Heat map** | A capability map coloured by a measure such as spend, duplication or risk | [Ch 2](#ea-capabilities) |
| **ADR** | Architecture decision record: a short document of one decision, with its context and consequences | [Ch 3](#ea-adr-rfc) |
| **RFC** | Request for comments: a proposal circulated for feedback before a decision is made | [Ch 3](#ea-adr-rfc) |
| **ARB** | Architecture review board: the forum for decisions that cross team boundaries or are hard to reverse | [Ch 3](#ea-adr-rfc) |
| **Wardley map** | A map of a value chain against evolution (genesis, custom-built, product, commodity), used to decide what to build | [Ch 4](#ea-build-buy) |
| **TCO** | Total cost of ownership: licence or build cost plus running, people, integration, risk and exit costs over years | [Ch 4](#ea-build-buy) |
| **Tech radar** | A published view of technologies in four rings: Adopt, Trial, Assess, Hold | [Ch 5](#ea-tech-strategy) |
| **Paved road** | A supported default path (templates, pipelines, platform) that's faster than building your own; also called a golden path | [Ch 5](#ea-tech-strategy) |
| **FinOps** | The operating model for cloud financial management, run in three phases: Inform, Optimize, Operate | [Ch 6](#ea-finops) |
| **FOCUS** | The FinOps Open Cost and Usage Specification: one schema for billing data across clouds; v1.2 is generally available | [Ch 6](#ea-finops) |
| **Unit economics** | Cost per unit of business value, such as cost per policy sold or per payment processed | [Ch 6](#ea-finops) |
| **Showback and chargeback** | Showing teams their costs, and actually billing them internally for those costs | [Ch 6](#ea-finops) |
| **Landing zone** | A pre-configured Azure environment with identity, networking, policy and management already in place | [Ch 7](#ea-governance) |
| **Policy as code** | Governance rules written as code (Azure Policy definitions and initiatives) and enforced automatically | [Ch 7](#ea-governance) |
| **Technical debt quadrant** | Fowler's grid of debt: reckless or prudent, crossed with deliberate or inadvertent | [Ch 7](#ea-governance) |
| **Data owner** | The named business person accountable for a data entity's quality, access and lawful use | [Ch 8](#ea-data-ai) |
| **AI risk tier** | A classification of an AI use case by potential harm, which decides how much governance it needs | [Ch 8](#ea-data-ai) |
| **Pyramid Principle** | Barbara Minto's structure: lead with the answer, then group the supporting arguments beneath it | [Ch 9](#ea-exec-communication) |
| **BLUF** | Bottom line up front: the decision or ask in the first sentence | [Ch 9](#ea-exec-communication) |
| **Power–interest grid** | A stakeholder map of how much each person can affect a decision against how much they care | [Ch 10](#ea-leading-influence) |
| **DORA metrics** | Deployment frequency, change lead time, change fail rate and failed-deployment recovery time | [Ch 1](#ea-what-is), [Ch 7](#ea-governance) |

## A promise before you begin

Nobody became an enterprise architect because they loved meetings. Most of us got here because we were good engineers who cared about the whole system, and then discovered that the whole system includes the CFO, the board, the audit committee and 22 teams with opinions.

This track won't make you love the meetings. It'll make them shorter, and it'll make them count. By the end of it, you'll be able to answer Anirudh's one line, "make us faster without making us riskier", with one page he'll read to the end.

Start with [Chapter 1](#ea-what-is), or open the [cheat sheet](#ea-cheatsheet) and keep it beside you.

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022): Fundamental Content and Series Guides (opengroup.org).
- Matthew Skelton and Manuel Pais, *Team Topologies: Organizing Business and Technology Teams for Fast Flow* (IT Revolution, 2019).
- Simon Wardley, *Wardley Maps* (published openly online, and on learnwardleymapping.com).
- Barbara Minto, *The Minto Pyramid Principle: Logic in Writing, Thinking and Problem Solving*.
- Michael Nygard, "Documenting Architecture Decisions" (2011), and the ADR community resources at adr.github.io.
- Thoughtworks, *Technology Radar* (thoughtworks.com/radar), published twice a year.
- FinOps Foundation, the FinOps Framework and the FOCUS specification (finops.org, focus.finops.org).
- Microsoft Learn: Cloud Adoption Framework, Azure Well-Architected Framework, Azure landing zones, Microsoft Cost Management, the FinOps toolkit and FinOps hubs, Microsoft Purview, Azure Policy, Microsoft Defender for Cloud (learn.microsoft.com).
- DORA, research programme and State of DevOps reports (dora.dev).
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate: The Science of Lean Software and DevOps* (IT Revolution, 2018).
- Martin Fowler, "TechnicalDebtQuadrant" (martinfowler.com/bliki, 2009).
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022).
- Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021), and staffeng.com.
- Amazon's practice of narrative memos instead of slide decks, as described publicly by its leaders in shareholder letters and interviews.
- Melvin Conway, "How Do Committees Invent?", *Datamation* (1968): the origin of Conway's law.
