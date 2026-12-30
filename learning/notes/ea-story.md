---
title: The NexaCorp story and cross-link map
track: Enterprise Architecture
date: 2026-12-02
summary: The story, people and problems behind a course on enterprise architecture and technical leadership, how the architecture work changes over one year, and a map of every link into the Services, Messaging, System Design, Design Patterns, Agentic SDLC and Azure AI tutorials.
---

On a small table lie a heavy ring binder and one printed page with a red circle on it. Nobody can say who still needs the first, or what the second pays for. Since eight o'clock this morning, both are yours. After this page, you know the company NexaCorp and its people, and you can find the right chapter for each of its problems.

## Learning objectives

After reading this page, you'll be able to:

- Describe NexaCorp and the problems you take over.
- Explain why architecture should help teams, not block them.
- Follow the five steps that every chapter uses.
- Choose a reading path that fits your needs.

## In short

This track teaches **enterprise architecture (EA) and technical leadership**. EA is the work of helping hundreds of engineers move in about the same direction. It must not make any of them slower.

It is taught through one story. You have just been promoted to principal and enterprise architect at **NexaCorp**. NexaCorp is an insurance and payments company for small businesses in the UK and EU.

You take over these problems:

- shadow IT (systems that teams built or bought without approval);
- an Azure bill of £400K a month;
- two teams that built the same payment service;
- a 40-page architecture document that nobody reads.

Over twelve months you change an ivory tower (a team that writes documents far from real work) into an enablement practice (a team that helps others work well). It has:

- capability maps (pictures of what the business does) that the board understands;
- decision records that engineers trust;
- paved roads (ready-made standard paths) that are faster than avoiding them;
- guardrails (safety rules) written as code;
- a cloud bill linked to unit economics (cost per unit of business);
- writing for executives that gets a decision in one meeting.

Every chapter uses the same five steps, called the **leadership mastery loop**. Some company decisions need technical detail that this site already teaches. Examples are choosing a broker, splitting a monolith, multi-region DR (disaster recovery), an AI platform, landing zones and patterns.

The chapter then explains the decision for the board. It also links to the exact section with the engineering. This page is the map.

## Words you need

| Word | Simple meaning |
|---|---|
| Enterprise architecture (EA) | Planning how a whole company's business, data and systems fit and change |
| Enablement | Helping teams do the right thing, instead of approving or blocking them |
| Ivory tower | Architects who write documents far away from real work |
| Shadow IT | Technology built or bought without official approval |
| Review board | A group that checks and approves designs |
| Guardrail | A safety rule that stops dangerous actions |
| Paved road | A supported, ready-made way to build that is fast to use |
| Capability | Something the business does, such as taking a payment |
| Decision record (ADR) | A short document about one decision and its reasons |
| RFC | A written proposal that asks others for comments |
| Unit economics | The cost of one unit of business, such as one policy |
| FinOps | Managing cloud money as a shared job |
| Stakeholder | A person who is affected by a decision or can change it |
| Stream-aligned team | A team that delivers one flow of business work |

## Week 1: the 40-page document

It is 10:00 on Monday in week 1. Two hours ago, the 07:52 email made you principal architect. Vikram, the CTO (head of technology), has booked the small meeting room with the broken blind. He has brought three things.

The first is a ring binder. It holds the **NexaCorp Target State Architecture, v3.2** (a description of the future systems). All 40 pages are printed because, he says, "nobody has ever scrolled past page two on a screen." It has:

- a glossary of 2 pages;
- 11 pages of principles ("All services SHALL be loosely coupled", meaning they must not depend heavily on each other);
- a large folded diagram with 140 boxes and no key to explain them.

"The CEO read the first paragraph," Vikram says. "Then he asked me what it was for. I did not have a good answer."

The second is one printed page from Azure Cost Management. Last month's bill has a red circle around it: **£400K**. A year ago it was £150K.

Income also grew in that time, but the cloud bill grew about three times faster. At the bottom, Seema has written a note by hand: *"Which product is this? Which customer? Which feature?"* Nobody could tell her.

The third is a screenshot with two columns.

- On the left is `commerce-payments`, built by Sandeep's Commerce teams on Azure SQL.
- On the right is `payhub`, built by Amit's team on Cosmos DB.

Both take card payments for small-business insurance premiums (the price paid for insurance). Both talk to the same acquirer (the bank that handles the card payments). Each has its own retry logic, refund steps, fraud rules and on-call rota.

They are two of the **14 microservices (small separate services) in the payments area**. They even disagree about what a "payment" is.

"How did this happen?" you ask.

"The architecture review board," Vikram says. "The queue was nine weeks. Amit's team could not wait nine weeks for a decision about a payments service. So they did not ask. Sandeep's teams did ask. They got approval in week ten. By then `payhub` was already in production (running for real users). Nobody on the board knew it existed."

He turns the binder over and taps the back cover. "This is what the old EA team left behind. A document nobody reads. A queue nobody waits in. And teams who have learned that the fastest way to get work done is to go around us. I did not promote you to run that. I promoted you to make it unnecessary."

On Friday you draw it for him. Follow the arrow that says "too slow". Amit's team went that way:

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

> **Aha!** Shadow IT is usually not caused by bad discipline. It is a **price signal** (the price is telling you something). The official path costs nine weeks. The unofficial path costs nine days. So sensible teams choose the unofficial path. For example, if the only bakery in town has a queue of two hours, people start to bake at home. Nobody calls them rebels. Shouting louder does not fix it. You fix it by making the official path cheaper than the shortcut.

At 11:15, Vikram takes you up one floor to meet Rajesh, the CEO (head of the company). He has a meeting in five minutes and does not sit down.

"Vikram says you are the person who will fix architecture," he says. "I do not know what that means. I am not sure I need to. Here is what I need."

He takes a marker pen and writes one line on the glass wall:

**"Make us faster without making us riskier."**

"One page," he says. "Tell me what you will change, what it costs, and how I will know it is working. You have until the end of month 1." Then he leaves.

```mermaid
sequenceDiagram
  participant S as Vikram, CTO
  participant Y as You
  participant A as Rajesh, CEO
  participant K as Seema, CFO
  S->>Y: 40-page document, £400K bill, two payment services
  S->>Y: Make the old review board unnecessary
  Y->>A: First meeting, five minutes
  A->>Y: Make us faster without making us riskier
  A->>Y: One page by the end of month 1
  K-->>Y: Which product, customer and feature burns the money?
  Y->>Y: Week 1 plan, listen before drawing anything
```

For the rest of week 1, you do the least exciting and most important job of an enterprise architect: **listening**. You buy coffee for twenty-two team leads. You ask each of them the same three questions:

1. What slowed you down most last quarter?
2. What decision do you wish someone had made for you?
3. What would you build differently if you could start again?

By Friday you have a page of notes, and the pattern is very clear. Nobody asks for *more* architecture. Everybody asks for **fewer surprises, faster answers, and someone to make the boring decisions once**.

Divya, the VP of Product (senior product leader), says it more directly: "Every time the word 'architecture' appears in a roadmap meeting, my launch date moves later."

That is the job. It is not to draw box number 141. It is to make the right thing the easy thing. It is also to explain it in words that a CEO, a CFO (head of finance) and a stream-aligned team can all use.

## The premise

A café owner buys insurance on a phone, in ten minutes. She never sees what stands behind that phone: 22 teams, 30 databases and two payment services.

### What NexaCorp is

NexaCorp sells **insurance and payments for small businesses** such as cafés, salons, trades and agencies.

- The insurance types are public liability (harm to other people), professional indemnity (mistakes in your work) and contents (your things).
- Customers pay monthly by card or direct debit (automatic bank payment).
- A small-business payments product lets the same customers take card payments themselves.

It works in the UK and the EU. It has two kinds of customer:

| Segment | Who they are | What they want |
|---|---|---|
| **B2C-like SMEs** (small businesses that buy like normal shoppers) | One-person businesses and very small firms who buy a policy online in ten minutes | Instant prices, a cheap monthly cost, and fast payment of claims |
| **B2B partners** (other businesses) | Brokers (sellers in the middle), trade associations and software platforms that build NexaCorp's insurance and payments into their products through APIs | Stable APIs, clear SLAs (promised service levels), and an audit trail (record of who did what) that satisfies their own regulators |

"Which of the two is more important?" you ask Divya.

"The café owner leaves after ten bad minutes," she says. "The broker stays longer, and remembers more. For example, we once changed an API on a Friday and told nobody. No café noticed. One broker did, and on Monday the whole company knew that voice."

The company has about **900 staff** and about **260 engineers** in **22 teams**. It has grown fast. It bought three companies in four years, and each came with its own technology.

- The main policy records still run on **LedgerOne**. It is a 15-year-old system that everyone fears and nobody fully understands.
- Claims run on **ClaimFlow**, a SaaS (rented online software) claims platform.
- For identity (who you are when you log in), staff use Microsoft Entra ID. Customers use **AuthPilot**, a SaaS that one bought company brought with it.
- Notifications (messages to users) go through **NotifyHub**, except where three teams built their own.

### The inherited mess

Behind each number stands somebody who has a bad week because of it. Look for them in the third column:

| Symptom | The number | Who feels it | Chapter that fixes it |
|---|---|---|---|
| Review queue | 9 weeks, on average, for an architecture review | Every team lead | [Ch 1](#ea-what-is) |
| Duplicated payments | 14 conflicting microservices in payments, two of them doing the same job | Sandeep, Amit, Seema | [Ch 2](#ea-capabilities) |
| Decisions that don't stick | The Cosmos DB vs Azure SQL debate reopened three times | Arjun and every new hire | [Ch 3](#ea-adr-rfc) |
| "Let's build our own" | Two teams starting their own notification engine and auth engine | Ritu, Sanjay | [Ch 4](#ea-build-buy) |
| Technology sprawl | 30 databases, 5 front-end frameworks | Hiring managers, Sanjay's security team | [Ch 5](#ea-tech-strategy) |
| Bill shock | £400K a month, growing about 3× faster than revenue | Seema, then Anita | [Ch 6](#ea-finops) |
| Audit pain | A SOC 2 audit run from spreadsheets; a public storage account | Sanjay, Ritu | [Ch 7](#ea-governance) |
| Data without an owner | One customer in six systems, claims data in nine places | Nisha, Seema | [Ch 8](#ea-data) |
| Ungoverned AI | Seventeen AI pilots on customer data, and nobody approved them | Sanjay, Nisha | [Ch 9](#ea-ai) |
| Lost in translation | A £500K refactor (code clean-up) explained with cyclomatic complexity (a code difficulty score) and rejected in five minutes | You, Seema | [Ch 10](#ea-exec-communication) |
| Freedom vs shared direction | VP priorities that clash; a board that people say slows them down | Sandeep, Divya, Arjun | [Ch 11](#ea-leading-influence) |

This is where the money goes. These shares are **illustrative**. They show the kind of split a company like NexaCorp sees. They are not a real invoice.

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

> **Watch out!** The biggest slice is not the most interesting one. Production compute (the servers that run the live system) is usually hardest to cut and easiest to defend. The quick wins are elsewhere. 14% is non-production (test systems) left running at weekends. 12% is logs that nobody reads. [Chapter 6](#ea-finops) shows how Anita finds them. It also shows why the first question is "who owns this?", not "how do we shrink it?"

### Why EA must enable, not gatekeep

People often picture enterprise architecture in two extreme ways. NexaCorp has lived through both.

The first is the **ivory tower**. A small team writes documents about the future systems and runs a review board. It treats every team's design as a draft that needs approval.

The result is beautiful diagrams and slow companies. For example, the diagram in the binder has 140 boxes, but nobody on the board knew that `payhub` was running. Teams learn to go around it. The real system in production becomes more and more different from the document.

The second is **no architecture at all**: "you build it, you run it, you choose it." The result is fast teams and an expensive company. Each team makes a choice that is sensible for itself. But 22 such choices add up to 30 databases, 5 front-end frameworks and two payment services.

"So which one are you?" Sandeep asks you in week 1. "The police, or the free party?"

"Neither," you say. "When your team needs a normal database, you should have it in a day, with the safety already inside. When you need something strange, you write one page that says why."

"And who says no?"

"For a storage account that is open to the world, a machine does. For most other things, nobody. Our way should simply be the quicker one."

"That sounds like more work for you than for me," Sandeep says.

He's right. Your job is between the two. Vikram calls it **enablement**:

| | Ivory tower | No architecture | Enablement (where you're heading) |
|---|---|---|---|
| How decisions are made | A board approves designs | Each team decides alone | Teams decide inside safety rules, and write it down |
| What architects produce | Documents and approvals | Nothing | Paved roads, principles, decision records, maps |
| How standards are enforced | Reviews and sign-off | They are not | Policy as code (rules checked by software) and defaults that are easier than other choices |
| How architects are measured | Do systems match the target document | Nothing | Lead time (time to deliver a change), cost per transaction, audit problems found, team satisfaction |
| How it feels to a team | A toll gate where you stop and wait | Everyone does anything | A fast road with safety barriers |

> **Ivory tower alert:** Is your architecture work "a meeting teams must pass before they may release"? Then it is a gate, and people go around gates. Is it "the thing that makes safe releases faster"? Then it is a road, and teams use roads because they are quicker.

To stay on the right side, describe the company as a few connected things. Link them to what people already care about: money, risk, teams and customers. For example, the line between an application and a team answers a question at three in the morning: "Who do I call?" This is NexaCorp's EA metamodel (the list of things we track and how they connect). Every chapter builds on it:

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

> **Aha!** The model is very small on purpose. Capabilities, applications, data, teams, costs and decisions are enough to answer Rajesh's and Seema's questions.
>
> - "Why do we have two payment services?" means one capability has two applications.
> - "Which feature burns the money?" means a cost line has no owner.
>
> [Chapter 2](#ea-capabilities) builds the map. [Chapter 6](#ea-finops) connects the cost lines to it.

## Meet the cast

These are the people of NexaCorp. Each one keeps the same role on every page of this track. Read the last column twice, because it tells you which words each of them hears. For example, Seema never asks about databases. She asks what one policy costs.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Rajesh** | CEO | The one-line request in week 1; the board report pack in month 8 | Customers, growth and risk. He reads one page at most, and reads the first paragraph twice |
| **Seema** | CFO | The bill shock (Ch 6); the wrong revenue report (Ch 8); rejecting the £500K refactor (Ch 10) | Unit economics: cost per policy, cost per payment, and whether a spend line has a name next to it |
| **Vikram** | CTO and your boss | Promoting you; protecting your work when it gets political (Ch 11) | Enablement, not an ivory tower. He will support you once, if you have prepared well |
| **Sandeep** | VP Engineering, Commerce | The duplicate payment services (Ch 2); the priority conflict with Divya (Ch 11) | His teams' freedom and their on-call workload. His teams built `commerce-payments` |
| **Divya** | VP Product | Every chapter where "architecture" sounds like "delay" | Getting products out fast. She hates "architecture bottlenecks" (places where work gets stuck) and says so in roadmap meetings |
| **Sanjay** | CISO (head of security) | The SOC 2 audit and PCI scope surprise (Ch 7); AI rules (Ch 9) | GDPR, SOC 2, PCI DSS and the EU AI Act (laws and security standards). He would rather prevent problems than find them later |
| **Ritu** | Head of Platform Engineering | The paved road (Ch 5); landing zones and policy as code (Ch 7) | Golden paths (recommended ways) that teams choose because they are faster, not because they are forced |
| **Nisha** | Head of Data | Data ownership, one customer record and data contracts (Ch 8); combining databases (Ch 5) | Every data item type with one owner, one system of record (main trusted source) and one sensitivity label |
| **Amit** | Engineering manager | Building `payhub` without asking (Ch 2); the build-or-buy argument about notifications (Ch 4) | Delivering. He went around the old board because it was nine weeks slow |
| **Arjun** | Senior engineer you mentor (coach) towards architect | Finding out why the Cosmos DB vs Azure SQL question keeps coming back (Ch 3); being mentored (Ch 11) | Being right. Very clever but blunt. He is learning that being right does not mean people will follow you |
| **Anita** | FinOps lead; joins in Chapter 6 | Sharing out costs, unit economics, FOCUS exports and FinOps hubs (Ch 6) | Showback (show costs) before chargeback (bill costs), and engineers who see their own cost the day they release |
| **You** | NexaCorp's new principal and enterprise architect | Every chapter | Decisions that are right now, can be changed later, and fit on one page |

All other people appear by role only: a board member, an auditor, a new hire, a broker partner, a regulator.

These are the outside systems. All are invented:

| System | What it is | Why it matters |
|---|---|---|
| **LedgerOne** | The 15-year-old main policy records system | Everything depends on it and nobody wants to touch it. Its batch window (time for night jobs) controls the whole night |
| **ClaimFlow** | A SaaS insurance claims platform | A "buy" decision that mostly worked. Connecting to it raises hard questions about who owns the data |
| **AuthPilot** | A customer-identity SaaS that came with a bought company | One of two identity systems. It is why a team wants to build a third (Ch 4) |
| **NotifyHub** | A notifications SaaS | Most teams use it. Three teams still built their own |

This is where each person stands when you start. Power means how much they can change your plans. Interest means how much they care about architecture now. The positions are your judgement in week 1, and they move during the year:

```mermaid
quadrantChart
  title Stakeholder map in week 1, power against interest
  x-axis Low interest in architecture --> High interest in architecture
  y-axis Low power --> High power
  quadrant-1 Manage closely
  quadrant-2 Keep satisfied
  quadrant-3 Monitor
  quadrant-4 Keep informed
  Rajesh: [0.22, 0.95]
  Seema: [0.58, 0.86]
  Vikram: [0.9, 0.9]
  Divya: [0.35, 0.78]
  Sandeep: [0.62, 0.72]
  Sanjay: [0.74, 0.7]
  Ritu: [0.85, 0.55]
  Nisha: [0.7, 0.5]
  Amit: [0.45, 0.32]
  Arjun: [0.92, 0.2]
```

> **Try this Monday:** Draw this grid for your own organisation from memory, in ten minutes. Then ask: who is top-left (powerful but not interested)? Most architecture efforts die quietly there. In [Chapter 11](#ea-leading-influence) you learn to move those people to the right. You talk about their problem, not yours.

## The crisis map

Every chapter starts with a crisis in the company. Here is the full map, in story order:

| Ch | Stage | The crisis | What it forces you to learn |
|---|---|---|---|
| [1](#ea-what-is) | Week 1 | Promoted into chaos. The last EA team was an ivory tower. It had a 40-page document and a 9-week review queue. Teams went around it into shadow IT. | What EA really is. TOGAF (a popular EA method) without the heavy process. BDAT. Team Topologies. Helping instead of blocking |
| [2](#ea-capabilities) | Month 1 | Rajesh asks "why do we have two payment services?" Engineers answer with APIs and Kubernetes. The board talks about winning customers. Nobody can link spending to capabilities. | Business capability maps, value streams, heat maps, and linking applications and cost to them |
| [3](#ea-adr-rfc) | Month 2 | A new hire asks "Cosmos DB or Azure SQL?" again, for the third time. Nobody remembers why it was decided. Decisions live in Teams chats. | Architecture decision records, RFCs, a small review board, and good decision habits |
| [4](#ea-build-buy) | Month 3 | Teams want to build their own notification and login systems. Sellers promise magic. | Build vs buy vs open source, Wardley mapping, total cost of ownership, exit plans |
| [5](#ea-tech-strategy) | Month 4 | 30 databases and 5 front-end frameworks. This makes hiring and security very hard, and nobody believes any roadmap. | Technology strategy, a tech radar (list of what to use or avoid), paved roads, and roadmaps people trust |
| [6](#ea-finops) | Month 5 | A shocking bill: £400K a month, growing 3× faster than income. Nobody knows which feature spends the money. Anita joins. | FinOps phases, FOCUS, sharing out costs, unit economics, and ways to lower Azure costs |
| [7](#ea-governance) | Month 6 | A SOC 2 audit and a PCI scope surprise. Checklists done by hand. A storage account found open to the public. Technical debt (old shortcuts in the system) that nobody manages. | Governance as code (rules enforced by software), landing zones, Azure Policy, compliance proof, and the tech-debt quadrant |
| [8](#ea-data) | Month 7, first week | A customer asks what NexaCorp holds about her. She is in six systems and nine places. Nobody owns the data. | Data ownership, one customer record, labels and lineage, data products and data contracts |
| [9](#ea-ai) | Month 7, last week | Seventeen teams use AI on customer data, and nobody approved it. The EU AI Act is coming. | A fast front door for AI, risk levels, a register, human oversight and an AI platform with safety rules |
| [10](#ea-exec-communication) | Month 8 | You ask for a £500K refactor and talk about coupling (how parts depend on each other) and cyclomatic complexity. Seema rejects it in five minutes. | The Pyramid Principle, BLUF, one-page memos, and explaining technology as risk, income, speed and cost |
| [11](#ea-leading-influence) | Months 9–12 | Sandeep's and Divya's priorities clash. People say the review board slows work. You coach Arjun. You change habits across independent teams. | Leading without being the boss, influence, coaching architects, and changing habits in a large company |
| — | Any time | You need the document to copy, not the chapter. | [The template library](#ea-templates): ADRs, RFCs, scorecards, principles, memos and more |
| — | Before an interview | You need to say it aloud, under pressure. | Interview banks: [Tier 1](#ea-interview-tier1), [Tier 2](#ea-interview-tier2) and [Tier 3](#ea-interview-tier3) |

The same year, shown on a time line:

```mermaid
timeline
  title NexaCorp's first year with an enterprise architect
  Week 1 : Promoted into chaos : The 40-page document and the nine-week queue
  Month 1 : Why two payment services? : The first capability map
  Month 2 : Cosmos DB vs Azure SQL, round three : The first decision records
  Month 3 : Build our own notifications and auth? : Wardley maps and total cost of ownership
  Month 4 : Thirty databases and five front-end frameworks : The tech radar and the paved road
  Month 5 : Bill shock at £400K a month : Anita joins and unit economics arrive
  Month 6 : SOC 2 and a PCI scope surprise : Policy as code and landing zones
  Month 7 : One customer in six systems : Data owners and contracts : AI pilots with customer data : A front door for AI
  Month 8 : The £500K refactor rejected in five minutes : The one-page memo
  Months 9 to 12 : Competing VPs and a board called a bottleneck : Influence, mentoring and culture
```

And this is how the year feels to Amit's team. They are the people who first went around the old board. The scores are illustrative. 5 means "architecture helped us release". 1 means "architecture cost us a quarter (three months)".

```mermaid
journey
  title Amit's team and architecture over the year, illustrative scores
  section Before you arrive
    Wait nine weeks for a review: 1: Amit
    Build payhub without asking: 3: Amit
    Discover commerce-payments exists: 1: Amit, Sandeep
  section Months 1 to 4
    Capability map shows the duplicate: 2: Amit, Sandeep
    ADR settles the database question: 4: Amit, Arjun
    Paved road gives a service in a day: 5: Amit, Ritu
  section Months 5 to 8
    Cost per payment on their dashboard: 4: Amit, Anita
    Policy blocks a public storage account: 3: Amit, Sanjay
  section Months 9 to 12
    Payments consolidation lands: 4: Amit, Sandeep
    Arjun runs the review, not you: 5: Amit, Arjun
```

> **Aha!** Look at the drop in month 6. A safety rule always costs something on the day it stops you. A complaint alone does not tell you if the rule is good. A good rule makes people say "this stopped me doing something risky". A bad rule makes them say "this stopped me doing my job". [Chapter 7](#ea-governance) teaches how to tell them apart.

## How NexaCorp's architecture practice evolves

Here is the architecture work at four points in time. Each change answers a crisis. Each stage keeps what worked before. Some things disappear: approvals, documents and meetings. Other things appear: defaults, records, code and numbers.

### Stage 1 · The ivory tower you inherit (week 0)

A central EA team of four people reviews every important design. The review board meets every two weeks and works through a queue. The average wait is nine weeks.

The target document is the official rule, but it describes a company that does not exist. Nobody can say which applications exist, who owns them, or what they cost.

| What exists | What it actually does |
|---|---|
| The 40-page target document | Sits in SharePoint (the company file site). Only the board itself last opened it |
| The review board | Approves 60% of designs and "approves with conditions" 35%. It never checks the conditions |
| A list of 31 principles | Disagrees with itself in four places. Nobody can name five of them |
| A spreadsheet listing applications | 212 rows. 70 of them are for systems that no longer exist |

### Stage 2 · Map, decide and write it down (months 1 to 3)

You do not close the board in week 1. You make it unnecessary for most decisions.

"So we may choose our test tools ourselves?" a team lead asks, and waits for the trick.

"If only your team has to live with it, yes," you say. "Write two pages, and a colleague reads them. If three teams have to live with it, bring it to the weekly review."

"And how many weeks is that?"

"Five working days."

- You build a one-page capability map with Sandeep, Divya and Seema. You colour it by spending and problems.
- You start **architecture decision records**. They live in the repo (code storage), next to the code, with a two-page template.
- A decision that affects one team is that team's ADR. Other engineers in the team review it.
- Only some decisions go to a much lighter review: those that affect several teams, or are expensive to undo. It meets weekly for 45 minutes and promises an answer within five working days.

This is the life of a decision from month 2:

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

> 🔗 **Deep dive:** When an ADR is about a technical choice, the detail is elsewhere on this site. For example, NexaCorp chose between a queue and a stream for its payment events. The full decision record is in [Messaging · Ch 7 · Choosing a broker — The decision record](#messaging-choosing/h-the-decision-record). [Chapter 3](#ea-adr-rfc) teaches the company side: who decides, how it is recorded, and how to find it a year later.

### Stage 3 · Paved roads and guardrails as code (months 4 to 7)

After decisions are written down, the most common ones become **defaults**.

"What does it cost me to leave your road?" Amit asks Ritu.

"One page that says why," she says. "And at night, your own team answers the phone."

"And if I stay on it?"

"Then your service runs tomorrow."

- Ritu's platform team builds the paved road. It has a service template, a pipeline (automatic build and release), a landing zone (ready-made Azure setup), observability (seeing what the system does) and secrets setup. All are on by default.
- Using the paved road takes a day. You may leave it, but you must write an ADR that says why.
- Anita's cost sharing and Sanjay's compliance controls (checks for laws and standards) are built into the same road. So the cheap, safe choice is also the fast one.

Rules move from review meetings into **Azure Policy**, **Microsoft Defender for Cloud** and **Microsoft Purview**. A storage account was public in month 6. In month 7, nobody can create a public one.

### Stage 4 · Leadership and influence (months 8 to 12)

The last stage has almost no new tools. It is about **people**:

- one-page memos that get a £500K decision made in one meeting;
- a review board led by senior engineers such as Arjun;
- VPs who settle priority conflicts with a shared capability map, instead of taking them to senior managers;
- work measured by results (lead time, cost per payment, audit problems, team satisfaction), not by how many designs were approved.

### The operating model, after

This is how NexaCorp's architecture work runs at the end of the year. Read it from the left. Most decisions never leave the team.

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

> **Aha!** The arrows from the platform into the teams matter more than the arrow from the teams to the review. Each rule you make a default is a review you never need. That is how four architects can support 260 engineers without creating a queue.

### Before and after

The same work, side by side:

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
| Wait for an architecture decision | 9 weeks | 5 working days across teams; same day inside one team | [1](#ea-what-is), [3](#ea-adr-rfc) |
| Payment services | 14, two duplicated | 5, one per capability, after combining them over two quarters | [2](#ea-capabilities), [10](#ea-exec-communication) |
| Databases in production | 30 engines and editions | 4 in the radar's "Adopt" ring (use these). The rest in "Hold" (stop using) with end dates | [5](#ea-tech-strategy) |
| Front-end frameworks | 5 | 1 standard, 1 allowed, 3 being removed | [5](#ea-tech-strategy) |
| Cloud bill growth vs income | About 3× faster | Slower than income, with cost per policy going down | [6](#ea-finops) |
| Spend with a named owner | Under half | Over 95% | [6](#ea-finops) |
| Proof for audits | Spreadsheets and screenshots | Policy compliance reports and dashboards | [7](#ea-governance) |
| Important datasets with a named owner | None | Every one | [8](#ea-data) |
| AI uses with a named owner | 0 of 17 | Every one, with a risk level | [9](#ea-ai) |
| Time for the board to approve a major spend | Three meetings | One meeting, one page | [10](#ea-exec-communication) |

> **Watch out!** The month-12 numbers are targets in a story. They are not industry standards. Copy the *direction*: fewer queues, more defaults, money with owners' names. Set your own numbers from your own baseline (starting figures). Measure the baseline before you change anything.

### The whole journey as a roadmap

This is the year as a roadmap that you show Vikram in month 1. It is honest about overlap. No piece of work ends neatly before the next one starts.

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
  FinOps with Anita :m1, 2026-05-01, 120d
  Policy as code and landing zones :m2, 2026-06-01, 90d
  Data governance :m3, 2026-07-01, 90d
  AI governance :m4, 2026-07-27, 90d
  section People
  Executive writing :p1, 2026-08-03, 60d
  Influence, mentoring and culture :p2, 2026-09-01, 120d
```

## The 5-step leadership mastery loop

> [!TIP]
> Pay close attention to step 3 in each chapter. It shows when a method should not be used.

Chapters 1 to 11 all use the same five steps, in the same order. After a few chapters, you can use the loop on problems in your own company.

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
| **1 · The organisational crisis** | The organisational crisis | Why would anyone need this? | A scene with people, money and a deadline. You remember a method when you remember the pain it removed. |
| **2 · The framework in plain English** | The framework in plain English | What is it really, without the heavy process? | Everyday comparisons, Mermaid diagrams, and only the parts that change a decision |
| **3 · Boundaries, trade-offs and anti-patterns** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and how does it fail? | Clear signs by company size and stage, the ivory-tower traps, and a "how to choose" rule |
| **4 · Templates and artefacts** | Templates and artefacts | What do I give people on Monday? | Markdown templates you can copy, already filled in with NexaCorp's content |
| **5 · The Microsoft and Azure ecosystem** | The Microsoft and Azure ecosystem | Which tools make it real? | Cost Management, the FinOps toolkit, Azure Policy, landing zones, Purview, GitHub, Azure Boards, Entra, Defender for Cloud and EA repository tools |

Step 3 is the most important part of this track. Most EA material stops at step 2. It describes the method and lets you learn the hard way.

A capability map that nobody uses is wasted work. A review board with a queue is a toll gate. Interviews for principal, enterprise architect and engineering leader roles are won or lost at step 3.

After the five steps, every chapter ends in the same way:

| Section | What it's for |
|---|---|
| **War stories** | Two or three short stories of a practice failing or recovering, from NexaCorp or well-known failure patterns |
| **Interview corner** | Three to five questions with sample answers, linked to the three interview banks |
| **Key takeaways and sources** | Revision notes, and the real standards, books and Microsoft Learn pages used in the chapter |

You will see these boxes often:

> 🔗 **Deep dive:** The technical detail is already on this site. This track explains the company decision, then links you to the exact section.

> **Aha!** The moment an idea becomes clear.

> **Watch out!** A trap that even experienced leaders fall into.

> **Ivory tower alert:** Rules going too far. The work starts to slow the teams it should help.

> **Try this Monday:** A small, clear action you can take at work this week.

> **Mini-challenge:** A situation to think about. The answer is folded below it.

> **War story:** A short story of something going wrong, and the lesson.

The NexaCorp story is illustrative. It shows the kind of thing that happens in real companies, told through one company. The standards, methods and Microsoft products are real.

Money in examples is illustrative and in pounds. No real seller prices are given. Azure often renames things, so check product names and features in Microsoft Learn before you depend on them.

## The cross-link map

Some engineering topics are taught elsewhere on this site. This section tells you where to find them.

This track has one main rule: **explain the company decision, then link to the engineering**. This site already has detailed tutorials on:

- microservices (the SwiftBite story);
- messaging (QuickCart);
- system design (PulseStream);
- design patterns (NexusCommerce);
- the Agentic SDLC, the Azure AI Playbook, Angular and React.

When an EA decision touches one of these topics, the chapter does three things:

1. It explains why the decision matters to the business: risk, income, speed or cost.
2. It explains who decides, how it is recorded, and how it is managed.
3. It adds a deep-dive box that links to the exact engineering section, like this:

> 🔗 **Deep dive:** Covered in detail in [Messaging · Ch 7 · Choosing a broker — The five questions, in order](#messaging-choosing/h-the-five-questions-in-order).

These are the places the deep dives live:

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

This is the full map. The left column is the company decision. The middle column shows where the engineering is. The right column is what this track adds.

| EA decision or topic | Where the technical depth lives | What this track adds |
|---|---|---|
| **Choosing a message broker** (a middle system that passes messages) as a company standard | [Messaging · Ch 7 — The five questions, in order](#messaging-choosing/h-the-five-questions-in-order); [The decision record](#messaging-choosing/h-the-decision-record); [The honest cost method](#messaging-choosing/h-the-honest-cost-method) | Should the broker be in the radar's "Adopt" ring? Who owns the platform? How to set one standard for 22 teams and still allow teams that need something else ([Ch 3](#ea-adr-rfc), [Ch 5](#ea-tech-strategy)) |
| **Splitting a monolith** (one large application) and combining payment services | [Services · Ch 2 — Step 3: decide which module to extract first](#services-breaking-monolith/h-step-3-decide-which-module-to-extract-first); [The distributed monolith](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds); [Patterns · Ch 2 — Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith) | Use the capability map to choose which of the 14 payment services to merge. Build the business case, and choose an order that keeps income safe ([Ch 2](#ea-capabilities), [Ch 10](#ea-exec-communication)) |
| **Team boundaries and Conway's law** | [Services · Ch 2 — Conway's Law](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart); [Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple) | Team Topologies for a whole company: match 22 teams to capabilities, and change team shapes to get the system design you want (inverse Conway) ([Ch 1](#ea-what-is), [Ch 11](#ea-leading-influence)) |
| **Data ownership** and systems of record | [Services · Ch 3 — Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door); [Database per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database); [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests) | A named owner for each type of data, sensitivity labels, and a clear GDPR line of responsibility from the board to the database table ([Ch 8](#ea-data)) |
| **Database standards**: Cosmos DB vs Azure SQL, and 30 databases | [System Design · Ch 5 — Polyglot persistence](#sd-storage-engines/h-5-polyglot-persistence); [Services · Ch 3 — Polyglot persistence](#services-data/h-polyglot-persistence-the-right-store-for-each-job) | Turn a repeated technical argument into an ADR, a radar entry, and a plan to remove the many rarely used ones ([Ch 3](#ea-adr-rfc), [Ch 5](#ea-tech-strategy)) |
| **Multi-region and disaster recovery** | [System Design · Ch 11 — RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything); [Choosing a DR strategy](#sd-multi-region/h-choosing-a-dr-strategy); [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) | Turn RTO (time to recover) and RPO (data you may lose) into a board decision about accepted risk. Price each level of DR. Treat keeping data in the UK and EU as a legal decision ([Ch 7](#ea-governance), [Ch 10](#ea-exec-communication)) |
| **Resilience standards** (staying up when parts fail) | [Patterns · Ch 9 — How these patterns combine](#dp-resilience/h-how-these-patterns-combine); [Services · Ch 5 — Retries done right](#services-resilience/h-retries-done-right); [Services · Ch 11 — SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets) | Make resilience a default on the paved road. Make an SLO (service target) a business promise, not a team's personal choice ([Ch 5](#ea-tech-strategy), [Ch 7](#ea-governance)) |
| **API gateway and BFF** (a back end made for one front end) as shared platforms | [Patterns · Ch 7 — Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends); [Who owns the BFF?](#dp-gateway-bff/h-who-owns-the-bff); [Services · Ch 7 — Azure API Management](#services-gateways/h-azure-api-management-the-reception-desk) | Who pays for and owns the shared gateway, the partner API product for brokers, and how teams work with the platform team ([Ch 1](#ea-what-is), [Ch 4](#ea-build-buy)) |
| **Landing zones, identity and security baselines** | [Services · Ch 10 — Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance); [Identity is the new perimeter](#services-security/h-identity-is-the-new-perimeter); [Patterns · Ch 12 — Gatekeeper](#dp-ops-security/h-pattern-gatekeeper) | The levels of Azure management groups, groups of policies matched to SOC 2 and PCI DSS, exceptions with end dates, and proof for audits ([Ch 7](#ea-governance)) |
| **Deployment and delivery standards** | [Services · Ch 9 — Deploy is not release](#services-deployments/h-deploy-is-not-release); [Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics) | DORA metrics (delivery speed and safety measures) as the architecture team's own score, and change approval built for speed, not ritual ([Ch 1](#ea-what-is), [Ch 7](#ea-governance)) |
| **Observability standards** and the telemetry (system data) bill | [Services · Ch 4 — Monitoring vs observability](#services-observability/h-monitoring-vs-observability); [Step 11: keeping the telemetry bill boring](#services-observability/h-step-11-keeping-the-telemetry-bill-boring) | Observability on the paved road, and log collection as a cost line with an owner ([Ch 5](#ea-tech-strategy), [Ch 6](#ea-finops)) |
| **Where code runs** and its total cost | [Services · Ch 8 — The decision tree](#services-compute/h-the-decision-tree); [Total cost of ownership](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see) | A small set of approved hosting platforms, and TCO (total cost) that includes the people who run them ([Ch 4](#ea-build-buy), [Ch 5](#ea-tech-strategy)) |
| **Choosing and combining patterns** | [Patterns · Ch 13 — Choosing in five questions](#dp-selection-matrix/h-choosing-in-five-questions); [Complexity budget](#dp-selection-matrix/h-complexity-budget); [The review checklist](#dp-selection-matrix/h-the-review-checklist) | When a pattern choice needs a review across teams and when the team decides alone. A limit on complexity that the review board can apply ([Ch 3](#ea-adr-rfc)) |
| **Agentic SDLC governance** (rules for AI agents that help build software) | [Agentic · Ch 9 — The paved road](#agentic-enterprise/h-the-paved-road); [Human approval gates](#agentic-enterprise/h-human-approval-gates); [Agentic · Ch 10 — Measuring what actually matters](#agentic-change-roi/h-measuring-what-actually-matters); [Agentic · Ch 11 — Start with a threat model](#agentic-security/h-start-with-a-threat-model-not-a-settings-file) | Coding agents as a company ability: approved tools, limits on data, ROI (return on money) that the CFO accepts, and clear responsibility for code written by agents ([Ch 7](#ea-governance), [Ch 9](#ea-ai)) |
| **The AI platform on Azure** | [Agentic · Ch 9 — APIM as the AI gateway](#agentic-enterprise/h-apim-as-the-ai-gateway); [Azure AI · Production — Responsible AI](#azure-production/h-5-responsible-ai-build-it-in-don-t-bolt-it-on); [Azure AI · The Azure AI service map](#azure-big-picture/h-the-azure-ai-service-map) | One AI platform instead of seventeen trials, AI risk levels, getting ready for the EU AI Act, and Purview labels that stay with data inside prompts ([Ch 9](#ea-ai)) |
| **FinOps, scaling and cost** | [Services · Ch 11 — FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters); [Azure AI · Tokens and cost — Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team); [Services · Ch 11 — The Well-Architected review](#services-scale/h-11-the-well-architected-review) | The FinOps way of working: Inform, Optimize, Operate. FOCUS exports. Showback before chargeback. Unit economics that Seema can take to the board ([Ch 6](#ea-finops)) |
| **Updating old systems**: LedgerOne | [Patterns · Ch 6 — Strangler fig](#dp-strangler-acl/h-pattern-strangler-fig); [Anti-corruption layer](#dp-strangler-acl/h-pattern-anti-corruption-layer); [Agentic · Ch 13 — Migration programmes with agents](#agentic-legacy/h-step-6-migration-programmes-with-agents) | Pay for the updates as a set of investments, order them by capability, and keep the board patient over several years ([Ch 5](#ea-tech-strategy), [Ch 10](#ea-exec-communication)) |
| **Front-end standards**: five frameworks | [React · Ch 17 — Trade-offs and anti-patterns](#react-architecture/h-trade-offs-and-anti-patterns); [Angular · Ch 15 — Modern vs legacy, and the trade-offs](#ng-micro-frontends/h-modern-vs-legacy-and-the-trade-offs) | Choose one standard on the radar, explain the hiring and security reasons, and plan removal without stopping new features ([Ch 5](#ea-tech-strategy)) |

> **Watch out!** A deep-dive link is not a decision. "See the messaging tutorial" does not tell a team if Azure Service Bus is NexaCorp's standard. The ADR does. Links explain *how*. This track explains *who decides, why, and what it costs*.

## Master table of contents

You don't have to start at the top. Look for the question that somebody asked you last week.

| Ch | Page | The question it answers |
|---|---|---|
| — | [The NexaCorp story and cross-link map](#ea-story) | What is the story, who is in it, and where is every deep dive? (You are here.) |
| — | [Enterprise architect and leader cheat sheet](#ea-cheatsheet) | Every method on one line, decision trees, useful phrases, simple rules and a 30-60-90 day plan |
| — | [The template library](#ea-templates) | ADRs, RFCs, scorecards, principles, memos and more, ready to copy |
| 1 | [What enterprise architecture actually is](#ea-what-is) | What is EA for, how do TOGAF and Team Topologies help, and how do you stop being an ivory tower? |
| 2 | [Business capability maps and value streams](#ea-capabilities) | How do you explain two payment services to a CEO, and link spending to what the business does? |
| 3 | [Architecture decision records and RFC culture](#ea-adr-rfc) | How do you make a decision once, record it, and find it a year later? |
| 4 | [Build vs buy vs open source](#ea-build-buy) | When should a team build a notification engine, and when should it buy one? |
| 5 | [Technology strategy, tech radar and roadmaps](#ea-tech-strategy) | How do 30 databases become four, and how do you write a roadmap that people believe? |
| 6 | [FinOps and cloud economics on Azure](#ea-finops) | Why is the bill £400K a month, and what's the cost of one policy? |
| 7 | [Governance as code, compliance and technical debt](#ea-governance) | How do you pass SOC 2 and PCI DSS without spreadsheets, and manage technical debt on purpose? |
| 8 | [Data governance: owners, products and contracts](#ea-data) | Whose data is this, what does it mean, and where did it go? |
| 9 | [AI governance: front door, risk tiers and register](#ea-ai) | Which AI do we have, who could it hurt, and how do trials become a managed platform? |
| 10 | [Writing and presenting for executives](#ea-exec-communication) | How do you get a £500K decision made in one meeting? |
| 11 | [Leading without authority, mentoring and influence](#ea-leading-influence) | How do you lead VPs who do not report to you, and develop the next architects? |
| — | [Interview bank · Tier 1](#ea-interview-tier1) | ADRs, governance, capability maps and TOGAF |
| — | [Interview bank · Tier 2](#ea-interview-tier2) | FinOps, build vs buy, strategy and modernisation |
| — | [Interview bank · Tier 3](#ea-interview-tier3) | Executive scenarios and CTO-level cases |

## Choose your reading path

Start from what you need in the next three months:

```mermaid
flowchart TB
  q{"Where are you starting from?"}
  p1["New architect<br/>story, 1, 2, 3, 5, 7,<br/>cheat sheet, then the rest"]
  p2["Engineer moving into leadership<br/>1, 3, 10, 11, then 2, 4, 6"]
  p3["Interview soon<br/>cheat sheet, then Tiers 1, 2 and 3"]
  p4["Talking to executives<br/>2, 6, 10, then the memo templates"]
  q -->|"new in the role"| p1
  q -->|"senior engineer stepping up"| p2
  q -->|"interviewing"| p3
  q -->|"board and budget work"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **A new enterprise or principal architect** | This page → [1](#ea-what-is) → [2](#ea-capabilities) → [3](#ea-adr-rfc) → [5](#ea-tech-strategy) → [7](#ea-governance) → [cheat sheet](#ea-cheatsheet) → [4](#ea-build-buy), [6](#ea-finops), [8](#ea-data), [9](#ea-ai), [10](#ea-exec-communication), [11](#ea-leading-influence) | First the basics. Then the documents people will ask you for in month 1 (maps, ADRs, a radar, safety rules). Then money, data, AI and people. Use the cheat sheet's 30-60-90 plan as your own. |
| **An engineer moving into leadership** | [1](#ea-what-is) → [3](#ea-adr-rfc) → [10](#ea-exec-communication) → [11](#ea-leading-influence) → [2](#ea-capabilities) → [4](#ea-build-buy) → [6](#ea-finops) | You already know the technology. What is new: deciding through other people, writing for executives, and influencing without being the boss. Skip the deep-dive boxes. You have probably done that work. |
| **Preparing for an interview** | [Cheat sheet](#ea-cheatsheet) → [Tier 1](#ea-interview-tier1) → [Tier 2](#ea-interview-tier2) → [Tier 3](#ea-interview-tier3), reading chapters when an answer feels weak | Principal and EA interviews test limits ("when would you not use an ARB?") and translation ("explain this to the CFO"). Step 3 and step 5 of each chapter are very useful. |
| **Someone who talks to executives** (head of architecture, VP, CTO) | [2](#ea-capabilities) → [6](#ea-finops) → [10](#ea-exec-communication) → [templates](#ea-templates) → [11](#ea-leading-influence) → [Tier 3](#ea-interview-tier3) | Boards understand capability maps and unit economics best. Chapter 10 turns them into one-page memos. Tier 3 lets you practise hard conversations. |

**A ten-day plan** for an interview or a new role (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's one-line meanings | Explain "enablement, not gatekeeping" with one NexaCorp example |
| 2 | Chapter 1 | Explain the ADM phases in two minutes. Then say which three you would really run at NexaCorp |
| 3 | Chapter 2 | Draw NexaCorp's level-1 capability map from memory; colour it by spend |
| 4 | Chapter 3 and the ADR template | Write the Cosmos DB vs Azure SQL ADR in 15 minutes |
| 5 | Tier 1 bank | Answer every question in under two minutes |
| 6 | Chapters 4 and 5 | Build or buy for notifications. Put five technologies on a radar and defend your choices |
| 7 | Chapters 6 and 7 | Explain the £400K bill to Seema in unit economics; name three Azure Policy effects and when to use each |
| 8 | Tier 2 bank, Chapters 8 and 9 | Time yourself: three minutes per answer, limits first |
| 9 | Chapters 10 and 11 | Rewrite the £500K refactor request as a one-page memo with the answer first |
| 10 | Tier 3 bank | One full situation: tell a panel about your first 90 days as NexaCorp's enterprise architect |

## Vocabulary

Don't learn this list. Come back to it when a chapter uses a word that you've forgotten.

| Term | Plain meaning | Taught in |
|---|---|---|
| **Enterprise architecture (EA)** | Matching business strategy, information, applications and technology, so a whole company can change safely and cheaply | [Ch 1](#ea-what-is) |
| **Enablement** | Architecture work that makes the right thing easy, using defaults and coaching instead of approvals | [Ch 1](#ea-what-is) |
| **Ivory tower** | An architecture team that makes documents and approvals, is far from real delivery, and gets avoided | [Ch 1](#ea-what-is) |
| **Shadow IT** | Technology built or bought outside the official process, usually because that process was too slow | [Ch 1](#ea-what-is) |
| **TOGAF** | The Open Group Architecture Framework. The 10th Edition (2022) is in separate parts: Fundamental Content and Series Guides | [Ch 1](#ea-what-is) |
| **ADM** | TOGAF's Architecture Development Method: Preliminary, then phases A to H, with Requirements Management at the centre | [Ch 1](#ea-what-is) |
| **BDAT** | The four architecture domains: Business, Data, Application, Technology | [Ch 1](#ea-what-is) |
| **Architecture principle** | A long-lasting rule written as name, statement, rationale (reason) and implications (what follows) | [Ch 1](#ea-what-is) |
| **Team Topologies** | A model with four team types (stream-aligned, enabling, complicated-subsystem, platform) and three ways teams work together | [Ch 1](#ea-what-is) |
| **Conway's law** | Systems end up copying how people in the company communicate | [Ch 1](#ea-what-is) |
| **Inverse Conway manoeuvre** | Changing team structure on purpose, so the system design you want comes naturally | [Ch 11](#ea-leading-influence) |
| **Business capability** | Something the business does, whoever does it and however, such as "Take payment" or "Settle a claim" | [Ch 2](#ea-capabilities) |
| **Capability map** | A picture of all capabilities in levels (level 1 to level 3), used to link applications, teams and spending to the business | [Ch 2](#ea-capabilities) |
| **Value stream** | All the steps, from start to end, that give a customer value, such as "Quote to policy" | [Ch 2](#ea-capabilities) |
| **Heat map** | A capability map coloured by a measure such as spend, duplication or risk | [Ch 2](#ea-capabilities) |
| **ADR** | Architecture decision record: a short document about one decision, its situation and its results | [Ch 3](#ea-adr-rfc) |
| **RFC** | Request for comments: a proposal shared for comments before a decision | [Ch 3](#ea-adr-rfc) |
| **ARB** | Architecture review board: the group for decisions that affect several teams or are hard to undo | [Ch 3](#ea-adr-rfc) |
| **Wardley map** | A map of what a service needs, showing how mature each part is (genesis, custom-built, product, commodity). It helps decide what to build | [Ch 4](#ea-build-buy) |
| **TCO** | Total cost of ownership: the licence or build cost, plus running, people, connecting, risk and leaving costs over years | [Ch 4](#ea-build-buy) |
| **Tech radar** | A published list of technologies in four rings: Adopt, Trial, Assess, Hold | [Ch 5](#ea-tech-strategy) |
| **Paved road** | A supported default way (templates, pipelines, platform) that is faster than building your own. Also called a golden path | [Ch 5](#ea-tech-strategy) |
| **FinOps** | A way of managing cloud money, in three phases: Inform, Optimize, Operate | [Ch 6](#ea-finops) |
| **FOCUS** | The FinOps Open Cost and Usage Specification: one shared format for billing data from different clouds. v1.2 is generally available (released for everyone) | [Ch 6](#ea-finops) |
| **Unit economics** | Cost per unit of business value, such as cost per policy sold or per payment processed | [Ch 6](#ea-finops) |
| **Showback and chargeback** | Showing teams their costs, and actually billing them internally for those costs | [Ch 6](#ea-finops) |
| **Landing zone** | A ready-made Azure environment with identity, networking, rules and management already set up | [Ch 7](#ea-governance) |
| **Policy as code** | Rules written as code (Azure Policy definitions and initiatives, which are groups of rules) and applied automatically | [Ch 7](#ea-governance) |
| **Technical debt quadrant** | Fowler's four-box grid of debt: careless or careful, combined with on purpose or by accident | [Ch 7](#ea-governance) |
| **Data owner** | The named business person responsible for the quality, access and legal use of one type of data | [Ch 8](#ea-data) |
| **AI risk tier** | A level given to an AI use by how much harm it could do. It decides how many rules it needs | [Ch 9](#ea-ai) |
| **Pyramid Principle** | Barbara Minto's structure: give the answer first, then group the reasons under it | [Ch 10](#ea-exec-communication) |
| **BLUF** | Bottom line up front: put the decision or request in the first sentence | [Ch 10](#ea-exec-communication) |
| **Power–interest grid** | A map of people: how much each can affect a decision, and how much they care | [Ch 11](#ea-leading-influence) |
| **DORA metrics** | Deployment frequency, change lead time, change fail rate and failed-deployment recovery time | [Ch 1](#ea-what-is), [Ch 7](#ea-governance) |

## A promise before you begin

Nobody became an enterprise architect because they love meetings. Most of us got here because we were good engineers who cared about the whole system. Then we found that the whole system includes the CFO, the board, the audit committee and 22 teams with opinions.

This track will not make you love meetings. It will make them shorter and more useful. At the end, you can answer Rajesh's one line, "make us faster without making us riskier", with one page that he reads to the end.

Start with [Chapter 1](#ea-what-is), or open the [cheat sheet](#ea-cheatsheet) and keep it next to you.

## Check your knowledge

**1. What problems do you take over at NexaCorp?**

<details><summary>Show answer</summary>

They include shadow IT, a large Azure bill, two teams building the same payment service, and a long document nobody reads.

</details>

**2. What does "enablement" mean here?**

<details><summary>Show answer</summary>

Teams decide inside safety rules and write their decisions down. Architects provide paved roads, principles, records and maps.

</details>

**3. Which of the five steps does the page call most important?**

<details><summary>Show answer</summary>

Step 3, boundaries, trade-offs and anti-patterns. It shows when to use a method, when not to, and how it fails.

</details>

## Summary

- NexaCorp is a company that sells insurance and payments to small businesses.
- You take over slow reviews, duplicated work, high costs and unrecorded decisions.
- Good architecture helps teams move safely instead of stopping them.
- Every chapter follows the same five steps.
- The story and its money figures are illustrative.

## Next steps

- [Chapter 1 · What enterprise architecture actually is](#ea-what-is)
- [Enterprise architect and leader cheat sheet](#ea-cheatsheet)

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022): Fundamental Content and Series Guides (opengroup.org).
- Matthew Skelton and Manuel Pais, *Team Topologies: Organizing Business and Technology Teams for Fast Flow* (IT Revolution, 2019).
- Simon Wardley, *Wardley Maps* (published openly online, and on learnwardleymapping.com).
- Barbara Minto, *The Minto Pyramid Principle: Logic in Writing, Thinking and Problem Solving*.
- Michael Nygard, "Documenting Architecture Decisions" (2011), and the ADR community resources at adr.github.io.
- Thoughtworks, *Technology Radar* (thoughtworks.com/radar), published twice a year.
- FinOps Foundation, the FinOps Framework and the FOCUS specification (finops.org, focus.finops.org).
- Microsoft Learn (learn.microsoft.com): Cloud Adoption Framework, Azure Well-Architected Framework and Azure landing zones. Also Microsoft Cost Management, the FinOps toolkit and FinOps hubs. Also Microsoft Purview, Azure Policy and Microsoft Defender for Cloud.
- DORA, research programme and State of DevOps reports (dora.dev).
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate: The Science of Lean Software and DevOps* (IT Revolution, 2018).
- Martin Fowler, "TechnicalDebtQuadrant" (martinfowler.com/bliki, 2009).
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022).
- Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021), and staffeng.com.
- Amazon's practice of narrative memos instead of slide decks, as described publicly by its leaders in shareholder letters and interviews.
- Melvin Conway, "How Do Committees Invent?", *Datamation* (1968): the origin of Conway's law.
