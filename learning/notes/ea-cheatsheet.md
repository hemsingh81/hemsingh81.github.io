---
title: Enterprise architect and leader cheat sheet
track: Enterprise Architecture
date: 2026-12-02
summary: Every method and tool in the enterprise architecture track in one line, five decision trees, a table that turns technical phrases into business phrases, the architect's weekly routine, simple rules, a list of bad habits and a 30-60-90 day plan for a new enterprise architect.
---

"Do we need a review for this?" asks Divya. The whole room looks at you. You have about ten seconds, and the book is at home.

With this sheet, you find in one look what a word means and how much process a decision needs. And you can say a technical problem in business words.

## Learning objectives

After reading this page, you'll be able to:

- Find the meaning of an architecture method quickly.
- Choose how much process a decision needs.
- Turn a technical problem into business language.
- Plan your week and your first 90 days.

## In short

Keep this page open in a second browser tab. It shrinks the whole [Enterprise Architecture track](#ea-story) into things you can read quickly in a meeting:

- a one-line meaning of every method;
- five decision trees;
- a table that explains technical problems as risk, income, speed and cost;
- a weekly routine and simple rules;
- the anti-patterns (bad habits) that ruin architecture work;
- a 30-60-90 day plan for your first three months in the role.

This page does not replace the chapters. Every line links to the place where it is taught fully. Every technical decision links on to the tutorial with the engineering. Use this sheet to remember. Use the chapters to understand.

## How to use this sheet

Start with your situation in the first column. Then follow the link.

| When | Go to |
|---|---|
| Someone says a method name and you need the main idea | [The frameworks on one line](#ea-cheatsheet/h-the-frameworks-on-one-line) |
| You need to decide how much process a decision needs | [Decision trees](#ea-cheatsheet/h-decision-trees) |
| You are writing for Rajesh or Seema tonight | [Translate tech into business](#ea-cheatsheet/h-translate-tech-into-business) |
| You are planning your week, or your first 90 days | [The architect's weekly rhythm](#ea-cheatsheet/h-the-architect-s-weekly-rhythm) and [the 30-60-90 day plan](#ea-cheatsheet/h-a-30-60-90-day-plan-for-a-new-enterprise-architect) |
| Your architecture work seems to slow people down | [Anti-pattern quick list](#ea-cheatsheet/h-anti-pattern-quick-list) |

## The frameworks on one line

Somebody uses a word, and everybody nods. Here you can check in one line what it means.

### The whole toolkit on one page

```mermaid
mindmap
  root((Enterprise architect toolkit))
    Foundations
      TOGAF ADM
      BDAT domains
      Principles
      Team Topologies
    Mapping
      Capability maps
      Value streams
      Heat maps
    Decisions
      ADR
      RFC
      Light ARB
    Strategy
      Wardley maps
      TCO
      Tech radar
      Paved road
    Money
      FinOps phases
      FOCUS
      Unit economics
    Governance
      Landing zones
      Azure Policy
      Tech debt quadrant
    People
      Pyramid Principle
      One-page memo
      Influence models
```

### TOGAF and the Architecture Development Method

The TOGAF Standard, 10th Edition (The Open Group, 2022) comes in parts. **Fundamental Content** is the core, including the ADM (the step-by-step method). **Series Guides** explain how to do specific topics. Treat it as a menu where you choose, not a recipe you must follow. Taught in [Chapter 1](#ea-what-is).

| Phase | One line | What you would really do at NexaCorp |
|---|---|---|
| **Preliminary** | Set up the work: scope, principles, governance (rules and who decides), tools | Agree with Vikram what EA is for. Write ten principles, not thirty-one |
| **A · Architecture Vision** | Set the scope, the people involved and the target result; get approval to continue | Answer Rajesh's one line on one page |
| **B · Business Architecture** | Describe capabilities (what the business does), value streams and organisation | Build the capability map at levels 1 and 2 |
| **C · Information Systems Architecture** | Data and application design | Link the 14 payment services and 30 databases to capabilities and owners |
| **D · Technology Architecture** | Platforms, infrastructure and standards | The tech radar, the paved road and landing zones |
| **E · Opportunities and Solutions** | Group changes into work packages and choose how to deliver them | Make "combine payments" and "remove three front-end frameworks" into programmes |
| **F · Migration Planning** | Put the move in order, with cost and dates | The roadmap with dependencies and business cases |
| **G · Implementation Governance** | Check that delivery matches the design | Policy as code, ADR reviews, fitness functions (automatic design checks) |
| **H · Architecture Change Management** | Handle design changes as the world changes | Plan again when the EU AI Act dates or the business strategy change |
| **Requirements Management** (centre) | Every phase adds to and uses one managed list of requirements | One list of architecture requirements in Azure Boards or GitHub Projects |

```mermaid
flowchart LR
  pre["Preliminary<br/>set up the practice"]
  a["A · Vision"]
  b["B · Business"]
  c["C · Data and<br/>Application"]
  d["D · Technology"]
  e["E · Opportunities<br/>and Solutions"]
  f["F · Migration<br/>Planning"]
  g["G · Implementation<br/>Governance"]
  h["H · Change<br/>Management"]
  rm["Requirements<br/>Management"]
  pre --> a --> b --> c --> d --> e --> f --> g --> h
  h -.->|"next cycle"| a
  rm --- a
  rm --- d
  rm --- g
```

> **Ivory tower alert:** Nobody gets promoted for finishing phase C. Run the ADM in small pieces, one capability or one problem at a time. Take weeks, not quarters. If one round takes longer than the business problem can wait, you are doing TOGAF only for itself.

### BDAT and architecture principles

| Term | One line |
|---|---|
| **Business architecture** | What the business does and how it is organised: capabilities, value streams, organisation, processes |
| **Data architecture** | What information exists, who owns it, where it is stored and how it moves |
| **Application architecture** | Which applications exist, what they do, and how they connect |
| **Technology architecture** | The platforms, infrastructure and standards that applications run on |
| **Architecture principle** | A long-lasting rule in four parts: **name**, **statement**, **rationale** (reason), **implications** (what follows) |
| **Good principle test** | It forbids something, a sensible person could disagree with it, and it changes a real decision |

A NexaCorp principle, in the TOGAF format:

| Part | Content |
|---|---|
| **Name** | One system of record (main trusted source) for each business item |
| **Statement** | Every business entity (policy, payment, claim, customer) has exactly one system of record and one named data owner. |
| **Rationale** | Two payment services both claimed to own "payment". This caused double refunds and an audit problem. |
| **Implications** | Other services read through the owner's API or events, never its database. Duplicates go on the combining roadmap with a date. |

### Capability maps and value streams

| Term | One line |
|---|---|
| **Business capability** | *What* the business does, whatever the method or team: "Take payment", not "the payhub service" |
| **Level 1** | 8 to 12 top capabilities that cover the whole business on one slide ("Sell cover", "Collect payment", "Settle claims") |
| **Level 2** | 5 to 10 parts under each level-1 capability; here you see duplicates and ownership |
| **Level 3** | More detail for areas you are changing now; do not map level 3 everywhere |
| **Value stream** | The customer's path through steps that create value ("Quote to policy", "Claim to payout"). Capabilities support each step |
| **Heat map** | The capability map coloured by one measure: spending, duplicates, risk, importance to strategy or problems |
| **Capability-to-application map** | Which applications do which capabilities. Two applications on one capability is a question, not always a problem |

Taught in [Chapter 2](#ea-capabilities). The engineering of service boundaries is in [Services · Ch 2 — Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple).

### Team Topologies

| Term | One line |
|---|---|
| **Stream-aligned team** | Owns one flow of business change from start to end; most teams should be this |
| **Platform team** | Gives internal services that lower the mental load of stream-aligned teams; it treats these services as a product |
| **Enabling team** | Experts who help other teams learn a skill, then leave; architecture work is often best as this |
| **Complicated-subsystem team** | Owns a part that needs deep expert knowledge, such as fraud scoring or pricing models |
| **Collaboration** | Two teams work closely for a limited time to discover something new |
| **X-as-a-Service** | One team uses what another team offers, with very little contact |
| **Facilitating** | One team coaches another to remove blocks or learn a skill |
| **Cognitive load** | The limit of what one team can own well; this is why platforms and boundaries exist |
| **Conway's law** | Systems copy how people in the organisation communicate |
| **Inverse Conway manoeuvre** | Change teams on purpose, so the design you want comes naturally |

> 🔗 **Deep dive:** [Services · Ch 2 — Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart) shows Conway's law applied to service boundaries.

### Decisions: ADR, RFC and ARB

| Term | One line |
|---|---|
| **ADR** | Architecture decision record. One decision, one short file in the repo: Title, Status, Context, Decision, Consequences (Nygard, 2011) |
| **MADR** | A longer ADR template that adds the options considered, with good and bad points |
| **ADR status** | Proposed, Accepted, Deprecated, Superseded (some teams add Rejected) |
| **RFC** | A proposal shared for comments *before* deciding. It ends in a decision, usually recorded as an ADR |
| **ARB** | Architecture review board. It decides only what affects several teams or is expensive to undo, within a published time promise |
| **Decision log** | The list of ADRs from all repos, so a new person can find "why Cosmos DB?" in one search |
| **Fitness function** | An automatic check that a design rule is still true, such as "no service reads another's database" |

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> Accepted: reviewers approve
  Proposed --> Rejected: another option wins
  Accepted --> Deprecated: no longer advised
  Accepted --> Superseded: replaced by a newer ADR
  Deprecated --> [*]
  Superseded --> [*]
  Rejected --> [*]
```

Taught in [Chapter 3](#ea-adr-rfc). A full example of a technical ADR is in [Messaging · Ch 7 — The decision record](#messaging-choosing/h-the-decision-record).

### Strategy tools: Wardley, TCO, radar and paved road

| Term | One line |
|---|---|
| **Wardley map** | The chain from user need down to infrastructure, placed by maturity: Genesis (brand new), Custom-built, Product (+rental), Commodity (+utility) |
| **Build where you differentiate** | Build what is new or custom *and* seen by customers. Buy or rent what is a standard product or commodity |
| **TCO** | Total cost of ownership over three to five years: build or licence, run, people, connecting, compliance, risk and exit |
| **Exit cost** | What it costs to leave a seller or platform. Calculate it before you sign, not after |
| **Tech radar** | A published list of technologies in four rings: **Adopt** (use by default), **Trial** (use on real work, carefully), **Assess** (explore), **Hold** (start nothing new with it) |
| **Radar cadence** | How often. Thoughtworks publishes twice a year. An internal radar every three or six months is enough |
| **Paved road** | A supported default way (template, pipeline, platform, observability, security) that is faster than your own way. Also called a golden path |
| **Paved, not walled** | You may leave the road, with an ADR that says why. The road wins users by being better |
| **Roadmap** | An ordered list of results. Confidence is lower for items further away: now, next, later |

This is NexaCorp's build-or-buy picture from Chapter 4, shown the Wardley way. The positions are illustrative judgements:

```mermaid
quadrantChart
  title NexaCorp components, evolution against visibility
  x-axis Genesis and custom --> Product and commodity
  y-axis Invisible to customers --> Visible to customers
  quadrant-1 Buy or rent, then differentiate on top
  quadrant-2 Build, this is the edge
  quadrant-3 Build only if nobody sells it
  quadrant-4 Utility, never build
  SME risk pricing: [0.2, 0.85]
  Ten minute quote journey: [0.3, 0.92]
  Fraud rules for SMEs: [0.28, 0.45]
  Claims workflow: [0.62, 0.7]
  Customer identity: [0.75, 0.6]
  Notifications: [0.85, 0.4]
  Card acquiring: [0.8, 0.3]
  Cloud compute: [0.95, 0.08]
```

Taught in [Chapter 4](#ea-build-buy) and [Chapter 5](#ea-tech-strategy). The total cost of hosting platforms is shown in [Services · Ch 8 — Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see).

### FinOps and cloud economics

| Term | One line |
|---|---|
| **FinOps** | A way of working where engineering, finance and the business share responsibility for cloud spending (FinOps Foundation) |
| **Inform** | Make costs visible and give them owners: tags, cost allocation (sharing out costs), showback, forecasts |
| **Optimize** | Cut waste and get better prices: right-sizing (correct size), scheduling, commitments |
| **Operate** | Make it normal work: policies, KPIs (key measures), budgets, governance and ongoing improvement |
| **Domains and capabilities** | The framework groups its practices into domains (business results) and capabilities. Names have changed between versions, so check finops.org |
| **Scopes** | Added as a core part in the 2025 version: the area a FinOps practice covers, such as public cloud, SaaS or data centre |
| **FOCUS** | FinOps Open Cost and Usage Specification: one billing-data format for all providers. v1.5 is the newest (December 2026). Exports are often behind: Microsoft, AWS and Google Cloud support v1.2 |
| **FinOps toolkit** | Microsoft's free open-source FinOps starter kits, including **FinOps hubs** (built on Azure Data Explorer and Data Lake Storage, with data in FOCUS format) |
| **Unit economics** | Cost for one unit of value: per policy sold, per payment handled, per active small-business customer |
| **Showback** | Show each team its costs, without billing it; start here |
| **Chargeback** | Bill teams inside the company for their costs; only when they trust how costs are shared |
| **Cost allocation rules** | Rules in Cost Management that split shared costs (platform, networking) between cost centres |
| **Commitment discounts** | Azure Reservations and Azure savings plans for compute: lower prices when you promise to use a certain amount |
| **Azure Hybrid Benefit** | Use your existing eligible Windows Server and SQL Server licences again on Azure |

Taught in [Chapter 6](#ea-finops). Unit cost in a running system is shown in [Services · Ch 11 — FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

### Governance as code: landing zones and Azure Policy

| Term | One line |
|---|---|
| **Azure landing zone** | The Cloud Adoption Framework's model design: levels of management groups, platform landing zones and application landing zones, with rules and identity built in |
| **Management group** | A box above subscriptions; rules and access set here apply to everything below |
| **Platform landing zone** | Shared subscriptions for identity, management (logging) and connectivity (networking) |
| **Application landing zone** | A subscription where a product team builds, inside safety rules it receives automatically |
| **Accelerators** | Ready-made Bicep and Terraform code, including Azure Verified Modules; names change, so check the current docs |
| **Azure Policy definition** | One rule, such as "storage accounts must not allow public blob access" |
| **Initiative** | A group of policy definitions applied together, such as all rules for PCI DSS |
| **Exemption** | A written, time-limited exception to a policy; always give it an end date and an owner |
| **Regulatory compliance dashboard** | Microsoft Defender for Cloud's screen that scores resources against standards such as PCI DSS and ISO 27001 |
| **Microsoft Purview** | Data protection: sensitivity labels and data loss prevention. Its catalogue part retires in November 2027 |
| **OneLake catalog** | The catalogue of Microsoft Fabric: find data, see its owner and manage access |

The Azure Policy effects you'll use most:

| Effect | What it does | Use it when |
|---|---|---|
| **audit** | Records rule breaks; changes nothing | You are measuring before you enforce |
| **auditIfNotExists** | Marks a resource when a related resource is missing, such as diagnostics settings | Checking that related items exist |
| **deny** | Blocks a create or update that breaks the rule | The risk is too high, such as public storage with card data |
| **modify** | Adds, changes or removes properties or tags on create or update | Enforcing tags or settings without blocking teams |
| **append** | Adds fields to a request on create or update | Older or simpler cases that modify does not cover |
| **deployIfNotExists** | Creates a related resource when it is missing, such as a diagnostic setting | Fixing gaps automatically, with a remediation (repair) task for existing resources |
| **disabled** | Turns the policy off | Testing, or changing one assignment |

There are a few more (such as denyAction and manual); check the current docs. This is the shape of NexaCorp's hierarchy (levels) from Chapter 7:

```mermaid
flowchart TB
  root["Tenant root group"]
  nexa["NexaCorp<br/>intermediate root"]
  plat["Platform"]
  lz["Landing zones"]
  sbx["Sandbox"]
  corp["Corp<br/>internal workloads"]
  online["Online<br/>internet-facing"]
  pci["PCI scope<br/>card data"]
  pol["Azure Policy"]
  dfc["Defender for Cloud"]
  cm["Cost Management"]
  root --> nexa
  nexa --> plat
  nexa --> lz
  nexa --> sbx
  lz --> corp
  lz --> online
  lz --> pci
  pol -.-> nexa
  dfc -.-> nexa
  cm -.-> nexa
```

Taught in [Chapter 7](#ea-governance). Security for one application is covered in [Services · Ch 10 — Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

### Technical debt

| Term | One line |
|---|---|
| **Technical debt** | The later cost of a shortcut taken now. Like money debt, it can be a useful tool or a slow disaster |
| **Fowler's quadrant** | A four-box grid: debt is **reckless (careless) or prudent (careful)**, combined with **deliberate (on purpose) or inadvertent (by accident)** |
| **Reckless and deliberate** | "We don't have time for design." The worst kind; a problem of team habits |
| **Prudent and deliberate** | "Ship now, and we know the cost of fixing it." Fine, if you record it and fix it later |
| **Reckless and inadvertent** | "What's a bounded context?" A skills problem; fix it with coaching |
| **Prudent and inadvertent** | "Now we know how we should have done it." Normal learning; fix it as you go |
| **Debt register** | A list of debt items with owner, interest (the ongoing cost) and the effect in business words |
| **Interest** | What the debt costs every month it stays: incidents, slower delivery, audit problems |

```mermaid
quadrantChart
  title NexaCorp debt items on Fowler's quadrant, illustrative
  x-axis Inadvertent --> Deliberate
  y-axis Reckless --> Prudent
  quadrant-1 Prudent and deliberate
  quadrant-2 Prudent and inadvertent
  quadrant-3 Reckless and inadvertent
  quadrant-4 Reckless and deliberate
  LedgerOne batch coupling: [0.3, 0.7]
  Two payment services: [0.25, 0.2]
  Public storage account: [0.7, 0.1]
  Hardcoded acquirer config: [0.8, 0.35]
  Quote cache shortcut: [0.82, 0.8]
  Five front end frameworks: [0.35, 0.3]
```

Taught in [Chapter 7](#ea-governance).

### Data and compliance

| Term | One line |
|---|---|
| **Data owner** | The named business person responsible for one type of data: its quality, access and legal use |
| **Data steward** | The person who looks after the data every day for the owner |
| **System of record** | The one application whose copy of an item is the trusted one |
| **GDPR** | EU and UK data protection law: a legal reason to use data, collect only what is needed, rights of the person, and responsibility |
| **SOC 2** | An auditor's report against the AICPA Trust Services Criteria (security, availability, processing integrity, confidentiality, privacy) |
| **PCI DSS v4.0.1** | The security standard for card data; its later-dated requirements started on 31 March 2025 |
| **ISO/IEC 27001:2022** | The international standard for an information security management system |

Taught in [Chapter 8](#ea-data). Data ownership in code is in [Services · Ch 3 — Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door).

### AI rules and risk

| Term | One line |
|---|---|
| **ISO/IEC 42001** | The international standard for an AI management system |
| **NIST AI RMF** | The US AI Risk Management Framework: Govern, Map, Measure, Manage |
| **EU AI Act** | In force from 1 August 2024. Banned practices from 2 February 2025. Duties for general-purpose AI from 2 August 2025. The "Digital Omnibus" (Regulation (EU) 2026/1744) moved the high-risk dates: stand-alone high-risk to 2 December 2027, AI inside products to 2 August 2028. Check EUR-Lex for later changes |
| **AI risk tier** | An internal level for each AI use by possible harm. It sets how much review, testing and monitoring it gets |

Taught in [Chapter 9](#ea-ai). AI safety rules in production are in [Azure AI · Production — Responsible AI](#azure-production/h-5-responsible-ai-build-it-in-don-t-bolt-it-on).

### Delivery metrics

| Term | One line |
|---|---|
| **Deployment frequency** | How often you release to production |
| **Change lead time** | Time from commit (saving the code) to running in production |
| **Change fail rate** | Share of releases that cause a failure that needs fixing |
| **Failed-deployment recovery time** | How long it takes to recover from a failed release |
| **Rework rate** | A fifth measure in recent DORA reports: unplanned releases to fix problems users see; check dora.dev for the current meaning |

> 🔗 **Deep dive:** [Services · Ch 9 — Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics) shows how to measure and use the four main measures.

### Communication and influence

| Term | One line |
|---|---|
| **Pyramid Principle** | Barbara Minto: the answer first, then about three grouped reasons, then the proof under each |
| **SCQA** | Situation, Complication (what changed or went wrong), Question, Answer: Minto's way to open the pyramid |
| **BLUF** | Bottom line up front: the request or decision in the first sentence |
| **One-page memo** | Request, background, options with good and bad points, recommendation, cost, risk, and what you need from the reader, on one page |
| **Narrative memo** | A longer written document that people read silently at the start of a meeting, instead of slides. Amazon is known to do this |
| **Risk, revenue, speed, cost** | The four points of view for every executive decision; turn every technical argument into at least one |
| **Power–interest grid** | Place people by how much they can affect you and how much they care; give close attention to those high on both |
| **Currencies of exchange** | From Cohen and Bradford's *Influence Without Authority*: find what the other person values (resources, praise, help, less risk) and offer that |
| **Cialdini's principles** | Reciprocity (giving back), commitment and consistency, social proof (others do it), authority, liking, scarcity (rare things), and unity in later editions |
| **SCARF** | David Rock's model of what threatens or rewards people at work: Status, Certainty, Autonomy (freedom), Relatedness (belonging), Fairness |
| **Disagree and commit** | Argue fully before a decision, then support it fully after. Do not reopen it |
| **Staff archetypes** | Will Larson's four types of senior role: tech lead, architect, solver and right hand |

Taught in [Chapter 10](#ea-exec-communication) and [Chapter 11](#ea-leading-influence). Templates are in [the template library](#ea-templates).

## Decision trees

You will make these five decisions every week. Each tree helps you start thinking. It does not replace your judgement.

### Which governance weight for which organisation stage

The most common EA mistake is copying the wrong amount of rules. A 300-person growing company gets the rules of a 5,000-person bank, or the other way round. Match the amount of rules to the company's stage:

```mermaid
flowchart TB
  q1{"How many engineers?"}
  q2{"Regulated data,<br/>such as card or health?"}
  q3{"More than one<br/>business unit or region?"}
  s1["Light<br/>principles and ADRs in repos"]
  s2["Scale-up<br/>ADRs, light review, radar, paved road"]
  s3["Scale-up plus controls<br/>add policy as code and evidence"]
  s4["Enterprise<br/>add capability maps, FinOps practice,<br/>EA repository"]
  s5["Federated enterprise<br/>central guardrails, divisional architects"]
  q1 -->|"under 50"| s1
  q1 -->|"50 to 300"| q2
  q1 -->|"over 300"| q3
  q2 -->|"no"| s2
  q2 -->|"yes"| s3
  q3 -->|"no"| s4
  q3 -->|"yes"| s5
```

| Stage | Typical size | Governance that pays | Governance that hurts |
|---|---|---|---|
| **Start-up** | Under 50 engineers, 1 to 6 teams | A page of principles, ADRs in the repo, one shared platform | A review board, a capability map, an EA tool |
| **Scale-up** (growing company) | 50 to 300 engineers, 6 to 30 teams | ADRs, a small weekly review for decisions across teams, a tech radar, a paved road, showback | Required design approval for every service |
| **Regulated scale-up** (NexaCorp) | As above, with card, insurance or health data | Everything above, plus policy as code, compliance proof, data owners | Checklists done by hand, urgent panic before each quarterly audit |
| **Enterprise** | 300 to 2,000+ engineers | Capability maps linked to spending, a FinOps practice, roadmaps for all projects together, an EA repository (tool that stores the models) | One central board that decides everything |
| **Federated enterprise** (many divisions) | Several business units or regions | Central safety rules and principles; architects in each division decide inside them | Central architects designing each division's systems |

> **Ivory tower alert:** What should decide the amount of rules? It is **blast radius (how much can be harmed) and reversibility (how easy to undo)**, not job level or habit. Some decisions one team can undo within one sprint (short work cycle). Those never need a board. For example, a new library inside one service.

### ADR, RFC or neither

```mermaid
flowchart TB
  q1{"Reversible within<br/>a sprint?"}
  q2{"Affects more than<br/>one team?"}
  q3{"Changes a standard,<br/>spend or risk appetite?"}
  n["Neither<br/>a good PR description"]
  adr["Team ADR<br/>peer review in the repo"]
  rfc["RFC, then ADR<br/>light review within five days"]
  exec["RFC, ADR and<br/>a one-page memo to the exec"]
  q1 -->|"yes, and one team"| n
  q1 -->|"no"| q2
  q2 -->|"no"| adr
  q2 -->|"yes"| q3
  q3 -->|"no"| rfc
  q3 -->|"yes"| exec
```

| Signal | Write |
|---|---|
| Choosing a library inside one service | Nothing except the PR (code change request), unless people will argue about it again |
| A team picks its database engine from the radar's "Adopt" ring | A short team ADR |
| A team wants a database engine that is on "Hold" | An ADR that argues for the exception, checked by the small review |
| A new company-wide standard (broker, front-end framework, identity) | An RFC with a period for comments, then an ADR |
| Anything above your spending limit, or that changes PCI scope (systems that must follow card rules) | RFC, ADR and a one-page memo for Vikram or Seema |

Divya's question from the top of the page needs only one question back.

"Can one team undo it within a sprint?" you ask.

"Yes," says Divya.

"Then no review. Write a good description of the change."

### Build, buy or open source

```mermaid
flowchart TB
  q1{"Does it differentiate us<br/>with customers?"}
  q2{"Is a mature product<br/>or service available?"}
  q3{"Can we meet data residency<br/>and exit terms?"}
  q4{"Can we operate it<br/>ourselves, safely?"}
  build["Build<br/>own it, staff it, fund it"]
  buy["Buy or rent SaaS<br/>with an exit plan"]
  oss["Adopt open source<br/>with a named owner"]
  rethink["Rethink the need<br/>or build a thin layer"]
  q1 -->|"yes"| build
  q1 -->|"no"| q2
  q2 -->|"no"| build
  q2 -->|"yes"| q3
  q3 -->|"yes"| buy
  q3 -->|"no"| q4
  q4 -->|"yes"| oss
  q4 -->|"no"| rethink
```

| Ask | Why it matters |
|---|---|
| Where is it on the Wardley map? | It is rarely worth building parts that are standard products or commodities |
| What is the five-year TCO, including people? | Systems you build need on-call, patching and upgrades for ever |
| What does leaving cost? | Moving data out, contract terms and connecting a new system |
| Who owns it on day 400? | Open source without an owner is software that nobody patches |
| Does it touch regulated data? | PCI scope, GDPR processor terms (rules for a company that handles your data) and audit rights change the answer |

> 🔗 **Deep dive:** For a messaging platform, you can read about the same choice with engineering detail. See [Messaging · Ch 7 — Question zero: do you need a broker at all?](#messaging-choosing/h-question-zero-do-you-need-a-broker-at-all)

### Which FinOps lever first

Act in this order: **see the costs, then remove waste, then get better prices, then change the design**. If you buy commitment discounts while you still waste money, you keep paying for the waste. For example, don't sign for ten machines before you know which four nobody uses.

```mermaid
flowchart TB
  q1{"Is most spend tagged<br/>and owned?"}
  q2{"Idle or out-of-hours<br/>resources?"}
  q3{"Oversized resources?"}
  q4{"Steady baseline usage?"}
  q5{"Big log, egress or<br/>AI token lines?"}
  l1["Allocate first<br/>tags, cost allocation rules, showback"]
  l2["Remove waste<br/>schedules, delete, dev/test pricing"]
  l3["Right-size<br/>Advisor, autoscale"]
  l4["Commit<br/>reservations, savings plans, Hybrid Benefit"]
  l5["Change architecture<br/>log tiers, sampling, region design"]
  q1 -->|"no"| l1
  q1 -->|"yes"| q2
  q2 -->|"yes"| l2
  q2 -->|"no"| q3
  q3 -->|"yes"| l3
  q3 -->|"no"| q4
  q4 -->|"yes"| l4
  q4 -->|"no"| q5
  q5 -->|"yes"| l5
```

| Lever | Best for | Watch out for |
|---|---|---|
| Tags and cost allocation rules | Any spending without an owner | Tags that nobody enforces; use Azure Policy modify or deny |
| Budgets and alerts | Finding surprises early | Alerts sent to a shared mailbox that nobody reads |
| Schedules and deleting unused resources | Test systems at nights and weekends | Shared test systems that other teams need |
| Dev/test pricing | Subscriptions that are not production | Rules on who may use it; check the current docs |
| Right-sizing and autoscale | VMs, databases and clusters that are too big | Autoscale with no upper limit |
| Azure Reservations | Specific, steady resources | Promising usage before right-sizing |
| Azure savings plans for compute | Steady compute spending that moves between services | Promising too much when the work is getting smaller |
| Azure Hybrid Benefit | Eligible Windows Server and SQL Server licences you already have | Licence rules; include the purchasing team |
| Spot VMs (cheap machines that can be taken back) | Batch and test work that can stop and restart | Anything that cannot accept being stopped |
| Log tiers and sampling | Large amounts of data sent to Log Analytics | Losing data you need in an incident; check current tier names |
| Egress (data leaving) and cross-region design | Services in different regions that talk a lot | Saving money but breaking resilience |

> 🔗 **Deep dive:** Controlling telemetry cost is in [Services · Ch 4 — Step 11: keeping the telemetry bill boring](#services-observability/h-step-11-keeping-the-telemetry-bill-boring). AI token cost is in [Azure AI · Tokens and cost — Part 6: every lever that cuts the bill](#azure-tokens-cost/h-part-6-every-lever-that-cuts-the-bill).

### How to escalate

To escalate (ask a higher level to decide) is not failure. Doing it *badly* is failure: alone, late, and with only your side of the story.

```mermaid
flowchart TB
  q1{"Have the two owners<br/>talked directly?"}
  q2{"Is it about facts<br/>or priorities?"}
  q3{"Can the capability map<br/>or a principle settle it?"}
  talk["Get them in one room<br/>you facilitate"]
  data["Get the data<br/>cost, risk, customer impact"]
  settle["Settle it with<br/>the existing principle"]
  joint["Joint escalation<br/>one page, both options, both names"]
  q1 -->|"no"| talk
  q1 -->|"yes"| q2
  q2 -->|"facts"| data
  q2 -->|"priorities"| q3
  q3 -->|"yes"| settle
  q3 -->|"no"| joint
```

This is a good joint escalation from Chapter 11. Sandeep and Divya disagreed about what came first: combining the payment services or a new broker API.

```mermaid
sequenceDiagram
  participant N as Sandeep, VP Engineering
  participant G as Divya, VP Product
  participant Y as You
  participant S as Vikram, CTO
  N->>Y: Consolidation first, or on-call breaks
  G->>Y: Broker API first, or we lose the partner deal
  Y->>N: Cost and incident data for both orders
  Y->>G: Revenue and deadline data for both orders
  Y->>S: One page, two options, both VPs named, one recommendation
  S->>N: Decision, broker API first with a ring-fenced team
  S->>G: Consolidation starts in six weeks, protected
  N-->>G: Disagree and commit
```

| Escalation rule | Why |
|---|---|
| Escalate together, never go around someone | If you go around a VP, they will resist your next ten decisions |
| Put both options on one page, so fairly that each side would sign it | The person deciding trusts a page that both sides accept |
| Say what delay costs | "Every month we don't decide costs about £50K in duplicate running cost" (illustrative) gets attention |
| Recommend, but keep the recommendation apart from the options | You are an advisor, not a referee who pretends to have no opinion |
| Agree first that the decision is final | Disagree and commit, then record it as an ADR |

## Translate tech into business

> [!TIP]
> Say what the problem does to risk, income, speed or cost before you name the technology.

"The payment services are tightly coupled," you say.

"Is that bad?" asks Rajesh. He really wants to know.

"A change to refunds needs four teams and three weeks."

"Oh," says Rajesh. "That's bad."

Executives do not reject technical work. They reject technical *words*. Every argument needs at least one of four points of view: **risk**, **revenue** (income), **speed** or **cost**.

| You might say | Say instead | Lens |
|---|---|---|
| "The payment services are tightly coupled." | "A change to refunds needs four teams and three weeks; competitors ship that in days." | Speed |
| "We have high cyclomatic complexity in LedgerOne." | "One in five releases to the policy ledger causes an incident, and each costs about a day of a team's time." | Risk, cost |
| "We need to refactor payments." | "Consolidating the duplicate payment services removes about £600K a year of duplicate running cost (illustrative) and one PCI scope." | Cost, risk |
| "We should adopt event-driven architecture." | "Partners would get claim updates in seconds instead of overnight, which our two biggest brokers have asked for." | Revenue |
| "Our observability is poor." | "When checkout breaks, it takes us about three hours to find out why. That's three hours of lost premium sales." | Revenue, risk |
| "We have 30 databases." | "We pay for, patch and hire for 30 databases on eight different engines. Four data stores would cover every need." | Cost, speed |
| "Five front-end frameworks is unsustainable." | "Every new front-end hire can work on one fifth of our screens. One standard makes every hire useful everywhere." | Speed |
| "We need multi-region active-active." | "Today a regional Azure outage stops all sales for up to a day. Here are three options and what each costs per hour of outage avoided." | Risk |
| "Technical debt is slowing us down." | "About a third of engineering time goes to working around old shortcuts. Here's the list, ranked by what it costs us each month." | Speed, cost |
| "We need a data catalogue." | "We can't currently prove to an auditor who can see customer data. This fixes that before the next audit." | Risk |
| "Shadow IT is out of control." | "Teams are buying tools we don't know about, so we can't guarantee GDPR compliance or negotiate volume discounts." | Risk, cost |
| "We need an AI platform." | "Five teams are each building AI pilots with customer data and no shared controls. One platform halves the cost and lets us say yes safely." | Risk, speed |
| "The cloud bill is high." | "Cost per policy has risen 20% in a year while volume rose 8% (illustrative). Here's where the extra goes." | Cost |
| "We need an architecture review board." | "Decisions that affect several teams currently take nine weeks. This makes them take five days." | Speed |
| "We should pay down the debt in the auth layer." | "Our identity setup is the most likely route for a data breach. This closes it." | Risk |
| "Kubernetes would give us flexibility." | "We'd need about four more engineers to run it. Container Apps gives us most of the benefit without them." | Cost |

> **Try this Monday:** Take the last technical proposal you wrote. Mark every word Seema would not use. Replace each one with a number in pounds, days, incidents or customers.

## Two skeletons to copy

You will use these two every week: a decision record and a one-page memo. The full, filled-in templates are in [the template library](#ea-templates).

A Nygard-style ADR:

```markdown
# ADR-0007: Use Azure SQL Hyperscale for the policy ledger

Status: Accepted (month 2, week 4).

## Context
The policy ledger is moving off LedgerOne. Cosmos DB vs Azure SQL has been argued
three times, in Teams chats, with no record. The ledger needs multi-row transactions,
seven years of regulated history and reconciliation that auditors can follow.

## Decision
We will move the ledger to Azure SQL Hyperscale. Cosmos DB stays on the radar's
"Adopt" ring for high-scale document workloads such as quote caching.

## Consequences
+ One relational model for reconciliation, and one place for audit evidence.
- Migrating regulated history is a multi-quarter project with a named owner.
Revisit if write volume grows well beyond the assumptions in this record.
```

A one-page memo, answer first:

```markdown
**Ask:** Approve £500K over two quarters, in three gated tranches, to consolidate payments to five services.
**Why now:** Duplicate payment services cost about £600K a year to run (illustrative) and doubled PCI scope.
**Options:** 1) Do nothing. 2) Consolidate to five services (recommended). 3) Buy a platform.
**Cost and return:** About 60% fewer payment incidents; payback in about 14 months; one audit scope instead of two.
**Risk if we wait:** Each new payment method is built twice, and the next audit finds both.
**What I need from you:** A decision on Thursday, and Sandeep's teams protected for two quarters.
```

## The architect's weekly rhythm

A fixed routine protects important work from urgent noise. For example, Friday's writing time is in the calendar before anybody can ask for it. This is the week that NexaCorp's architecture team had settled into by month 6:

```mermaid
timeline
  title The architect's week
  Monday : Read the ADR and RFC queue : Pick one decision to unblock
  Tuesday : Office hours with teams : Walk the floor or the channels
  Wednesday : Light review, 45 minutes : Radar and paved-road backlog
  Thursday : Executive one-to-ones : FinOps and risk review
  Friday : Protected writing time : Ship one artefact
```

| Day | Do | Why |
|---|---|---|
| **Monday** | Read every open ADR and RFC; unblock the oldest | When a decision waits, a team waits |
| **Tuesday** | Two hours of open office hours; join two team stand-ups (short daily meetings) | You learn what really happens; teams learn you are useful |
| **Wednesday** | The small review: 45 minutes, only cross-team decisions, results published the same day | One regular time is better than random meetings |
| **Thursday** | One-to-one talks with Vikram and one other executive; the FinOps review with Anita | You stay informed about the business, and money stays on the list |
| **Friday** | Three hours of writing time with no interruptions; publish one document (an ADR, a radar update, a memo) | Architects who do not write cannot help many teams |
| **Monthly** | Update the capability heat map; review the tech-debt list; mentoring sessions | Slow changes need less frequent checks |
| **Quarterly** | New tech radar; update the roadmap; ask teams about your work | Shows that you change your mind when the facts change |

## Rules of thumb

These are short rules to check before you act.

1. **If teams go around you, you are the problem.** Shadow IT is a price signal about your process.
2. **Make the right thing the easy thing.** Every rule you make a default is a review you never need.
3. **Decide at the lowest level that knows enough.** Escalate because of blast radius and how hard it is to undo, not because of job level.
4. **Two-way doors (easy to undo) get fast decisions; one-way doors (hard to undo) get careful ones.** Most decisions are two-way doors.
5. **Publish a time promise for every review.** Teams can plan around five working days. They cannot plan around "when we can".
6. **One page, or it did not happen.** If you cannot fit it on one page, you do not understand it well enough yet.
7. **Answer first.** The first sentence you send an executive is the request or the conclusion.
8. **Every number has a unit and an owner.** "£400K" is a fact. "£400K, of which £56K is untagged non-production" is something to act on.
9. **Showback before chargeback.** Nobody trusts a bill they have never seen.
10. **Fix visibility, then waste, then prices.** A discount commitment on waste keeps the waste.
11. **Write the ADR while you still remember the situation.** A month later you are only guessing what happened.
12. **Never delete an ADR.** Replace it with a new one, so the history explains itself.
13. **Map level 1 everywhere, level 3 only where you are changing things.** Detail everywhere is never used.
14. **Two applications on one capability is a question, not a judgement.** Sometimes it is on purpose (a migration, a market).
15. **A principle that forbids nothing is not a principle.** "Systems shall be secure" decides nothing.
16. **Ten principles are better than thirty-one.** If nobody can name five, you have too many.
17. **A radar nobody reads is only a blog post.** Link it from the paved road, the PR template and the hiring guide.
18. **"Hold" needs a date and a plan.** "Stop using this" without a migration plan only makes people angry.
19. **Build only what makes you different from others.** Customer identity and notifications rarely do.
20. **Calculate the exit cost before you sign.** Vendor lock-in (being unable to leave) is a cost you pay later, with extra.
21. **Guardrails, not gates.** Use deny for risk you cannot accept and audit for everything else. Give every exemption an end date.
22. **Audit before you enforce.** Run a policy in audit mode for two weeks, see what would break, then decide.
23. **Debt is fine when it is on purpose, careful and written down.** A good list matters more than having no debt.
24. **Every data item type has one owner who is a person, not a team.**
25. **AI rules grow with risk.** A summary tool for an internal wiki and an insurance pricing model do not need the same review.
26. **Measure your work by results.** Lead time, cost per transaction, audit problems and team satisfaction, not the number of designs approved.
27. **Escalate together, never go around someone.**
28. **Coach other architects; do not be the only one.** If every big decision needs you, you are the blockage you were hired to remove.
29. **Listen for a month before you draw.** Your first map should be one the teams recognise, not the one you prefer.
30. **Link to the engineering; do not write it again.** Your job is the decision and its background. The tutorials explain how.

## Anti-pattern quick list

An **anti-pattern** is a common habit that causes harm. Read the second column first. If a row sounds like last week, look at the fix next to it.

| Anti-pattern | What it looks like | The fix | Chapter |
|---|---|---|---|
| **Ivory tower** | Architects make documents and approvals but never deliver; teams go around them | Work inside teams, publish defaults, measure results | [1](#ea-what-is) |
| **Architecture astronaut** | Ideas and target designs so general that they describe nothing real | Link every document to a decision someone must make this quarter | [1](#ea-what-is) |
| **Framework cosplay** (acting out the method) | Doing every TOGAF phase and document because the book lists them | Use the ADM as a menu; work in small pieces | [1](#ea-what-is) |
| **Shelfware capability map** | A beautiful map made once, never updated, linked to nothing | Link it to spending, owners and the roadmap; update monthly | [2](#ea-capabilities) |
| **ADR graveyard** | Hundreds of ADRs that nobody can find or that were never accepted | One index, a status on every record, and teach new people to search | [3](#ea-adr-rfc) |
| **Governance theatre** (for show) | Reviews that approve almost everything, with conditions nobody checks | Replace reviews with automatic checks; review only what cannot be automated | [3](#ea-adr-rfc), [7](#ea-governance) |
| **The review queue** | A board with waiting work measured in weeks | A time promise, a short weekly meeting, and most decisions given back to teams | [3](#ea-adr-rfc) |
| **Not invented here** | Teams build notification or login systems that you can buy | Wardley map plus five-year TCO, decided in an ADR | [4](#ea-build-buy) |
| **Vendor magic** | Buying a platform after a demo, with no exit plan | Test it on real data; put the exit cost in the business case | [4](#ea-build-buy) |
| **A radar nobody reads** | A quarterly radar put on a wiki and forgotten | Make it feed the paved road, PR checks and hiring | [5](#ea-tech-strategy) |
| **Golden cage** | A paved road that is required and worse than other options | Allow teams to leave it with an ADR; treat the road as a product | [5](#ea-tech-strategy) |
| **Roadmap fiction** | A three-year Gantt chart with fixed dates for everything | Now, next, later, with less confidence further away | [5](#ea-tech-strategy) |
| **Chargeback wars** | Teams argue about cost-sharing formulas instead of lowering cost | Show costs first; agree the rules before you bill anyone | [6](#ea-finops) |
| **Cost police** | A central team that blocks spending instead of giving information | Give teams their own unit cost and let them act on it | [6](#ea-finops) |
| **Exemption sprawl** | Too many policy exceptions that never end | Every exemption has an owner and an end date | [7](#ea-governance) |
| **Audit-mode forever** | Policies stay in audit mode for years, and nobody reads the findings | Two weeks in audit, then decide: enforce, fix or remove | [7](#ea-governance) |
| **Pilot purgatory** (stuck in trials) | Many AI trials, none managed, none in production | One AI platform, risk levels and a named data owner for each use | [9](#ea-ai) |
| **PowerPoint architecture** | Forty slides of boxes and arrows for a decision that needs one page | One-page memo, answer first, options with costs | [10](#ea-exec-communication) |
| **Hero architect** | Every important decision waits for one person | Develop more architects; take turns to lead the review | [11](#ea-leading-influence) |
| **Decision by HiPPO** (highest-paid person's opinion) | The opinion of the highest-paid person wins, whatever the facts | Write the options with proof before the meeting | [11](#ea-leading-influence) |

## A 30-60-90 day plan for a new enterprise architect

The first three months decide if teams see you as a road or a toll gate. This is the plan you would follow at NexaCorp. Change the details to fit your company.

```mermaid
gantt
  title The first 90 days
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Days 1 to 30, listen
  Coffee with every team lead :l1, 2026-01-05, 21d
  Baseline lead time, cost and incidents :l2, 2026-01-05, 28d
  First capability map draft :l3, 2026-01-19, 14d
  One-page answer to the CEO :milestone, m1, 2026-02-02, 0d
  section Days 31 to 60, decide
  ADR template and decision index :d1, 2026-02-02, 14d
  Light review with a five-day promise :d2, 2026-02-09, 21d
  Ten principles agreed :d3, 2026-02-16, 14d
  First quick win shipped :milestone, m2, 2026-03-02, 0d
  section Days 61 to 90, enable
  Tech radar v1 :e1, 2026-03-02, 21d
  Paved road scope with platform :e2, 2026-03-02, 28d
  Showback dashboard with finance :e3, 2026-03-09, 21d
  Ninety-day review with the CTO :milestone, m3, 2026-04-03, 0d
```

| Phase | Goal | Do | Avoid | Evidence you're on track |
|---|---|---|---|---|
| **Days 1 to 30 · Listen** | Understand the business, the people and the problems | Meet every team lead and executive; ask the same three questions; record starting numbers for lead time, cost and incidents; draft a level-1 capability map with business leaders; send Rajesh one page | Drawing a future design; announcing standards; criticising the people before you | Leaders correct your capability map, which means they are reading it |
| **Days 31 to 60 · Decide** | Make decisions faster and make them last | Start ADRs in repos; replace the old board with a small weekly review and a five-day promise; agree ten principles; deliver one visible quick win, such as solving a stuck decision | Reviewing everything; writing anything of 40 pages | Typical (median) decision time goes down; teams write ADRs without being asked |
| **Days 61 to 90 · Enable** | Turn the most common decisions into defaults | Publish radar v1; agree the paved road scope with Ritu; get costs by team running with finance; agree the year's roadmap with Vikram | Forcing the paved road before it is better than the other way | A team chooses the paved road without being told; Seema asks to see unit cost |

> **Try this Monday:** However long you have been in your job, write your own three questions for team leads. Book the first five coffees. Nobody regrets listening.

## Next steps

- [The NexaCorp story and cross-link map](#ea-story)
- [The template library](#ea-templates)

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022), Fundamental Content and Series Guides (opengroup.org).
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019), and teamtopologies.com.
- Simon Wardley, *Wardley Maps* (openly published online).
- Barbara Minto, *The Minto Pyramid Principle*.
- Michael Nygard, "Documenting Architecture Decisions" (2011); adr.github.io, including MADR.
- Thoughtworks, *Technology Radar* (thoughtworks.com/radar).
- FinOps Foundation: the FinOps Framework, including the 2025 revision with Scopes, and the FOCUS specification (finops.org, focus.finops.org).
- Microsoft Learn: Cloud Adoption Framework and Azure landing zones; Azure Well-Architected Framework. Azure Policy (definitions, effects, initiatives, exemptions). Microsoft Cost Management (budgets, cost allocation, FOCUS exports); the FinOps toolkit and FinOps hubs. Azure Reservations, Azure savings plans for compute and Azure Hybrid Benefit; Azure Advisor. Microsoft Defender for Cloud regulatory compliance; Microsoft Purview (learn.microsoft.com).
- DORA, research and reports (dora.dev).
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018).
- Martin Fowler, "TechnicalDebtQuadrant" (martinfowler.com/bliki, 2009).
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022).
- Will Larson, *Staff Engineer: Leadership Beyond the Management Track* (2021), and staffeng.com.
- Allan R. Cohen and David L. Bradford, *Influence Without Authority* (Wiley).
- Robert B. Cialdini, *Influence: The Psychology of Persuasion* (new and expanded edition, Harper Business, 2021).
- David Rock, "SCARF: a brain-based model for collaborating with and influencing others", *NeuroLeadership Journal* (2008).
- Aubrey Mendelow's power–interest stakeholder grid (1991), as commonly used in stakeholder analysis.
- Amazon's narrative-memo practice, as described publicly by its leaders.
- PCI Security Standards Council, PCI DSS v4.0.1; AICPA Trust Services Criteria (SOC 2). ISO/IEC 27001:2022; ISO/IEC 42001:2023; NIST AI Risk Management Framework 1.0. Regulation (EU) 2024/1689 (the EU AI Act). Check the current legal status of AI Act dates.
