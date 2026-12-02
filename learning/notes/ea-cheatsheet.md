---
title: Enterprise architect and leader cheat sheet
track: Enterprise Architecture
date: 2026-12-02
summary: Every framework and tool in the enterprise architecture track on one line, five decision trees, a tech-to-business phrase table, the architect's weekly rhythm, rules of thumb, an anti-pattern list and a 30-60-90 day plan for a new enterprise architect.
---

## In short

This is the page to keep open in a second tab. It compresses the whole [Enterprise Architecture track](#ea-story) into things you can scan in a meeting: one-line definitions of every framework, five decision trees, a phrase table for translating technical problems into risk, revenue, speed and cost, a weekly rhythm, rules of thumb, the anti-patterns that kill architecture practices, and a 30-60-90 day plan for your first quarter in the role.

Nothing here replaces the chapters. Every line links back to where it's taught properly, and every technical decision links on to the tutorial that holds the engineering. Use this sheet to remember; use the chapters to understand.

## How to use this sheet

| When | Go to |
|---|---|
| Someone says a framework name and you need the gist | [The frameworks on one line](#ea-cheatsheet/h-the-frameworks-on-one-line) |
| You need to decide how much process a decision deserves | [Decision trees](#ea-cheatsheet/h-decision-trees) |
| You're writing for Anirudh or Kamini tonight | [Translate tech into business](#ea-cheatsheet/h-translate-tech-into-business) |
| You're planning your week, or your first 90 days | [The architect's weekly rhythm](#ea-cheatsheet/h-the-architect-s-weekly-rhythm) and [the 30-60-90 day plan](#ea-cheatsheet/h-a-30-60-90-day-plan-for-a-new-enterprise-architect) |
| Your practice feels like it's slowing people down | [Anti-pattern quick list](#ea-cheatsheet/h-anti-pattern-quick-list) |

## The frameworks on one line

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

The TOGAF Standard, 10th Edition (The Open Group, 2022) is modular: **Fundamental Content** (the core, including the ADM) plus **Series Guides** (how-to guidance on specific topics). Treat it as a menu, not a recipe. Taught in [Chapter 1](#ea-what-is).

| Phase | One line | What you'd actually do at NexaCorp |
|---|---|---|
| **Preliminary** | Set up the practice: scope, principles, governance, tools | Agree with Sushant what EA is for, and write ten principles, not thirty-one |
| **A · Architecture Vision** | Define scope, stakeholders and the target outcome; get approval to proceed | Answer Anirudh's one line on one page |
| **B · Business Architecture** | Model capabilities, value streams and organisation | Build the level-1 and level-2 capability map |
| **C · Information Systems Architecture** | Data and application architecture | Map the 14 payment services and 30 databases to capabilities and owners |
| **D · Technology Architecture** | Platforms, infrastructure and standards | The tech radar, the paved road and landing zones |
| **E · Opportunities and Solutions** | Group the changes into work packages and choose delivery vehicles | Decide "consolidate payments" and "retire three front-end frameworks" as programmes |
| **F · Migration Planning** | Sequence, cost and schedule the transition | The roadmap with dependencies and business cases |
| **G · Implementation Governance** | Make sure delivery matches the architecture | Policy as code, ADR reviews, fitness functions |
| **H · Architecture Change Management** | Handle changes to the architecture as the world moves | Re-plan when the EU AI Act timetable or the business strategy shifts |
| **Requirements Management** (centre) | Every phase feeds and draws from a managed set of requirements | A single backlog of architecture requirements in Azure Boards or GitHub Projects |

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

> **Ivory tower alert:** Nobody gets promoted for completing phase C. Run the ADM in thin slices, one capability or one problem at a time, in weeks rather than quarters. If a cycle takes longer than the business problem it's solving, you're doing TOGAF for TOGAF's sake.

### BDAT and architecture principles

| Term | One line |
|---|---|
| **Business architecture** | What the business does and how it's organised: capabilities, value streams, organisation, processes |
| **Data architecture** | What information exists, who owns it, where it lives and how it moves |
| **Application architecture** | Which applications exist, what they do, and how they integrate |
| **Technology architecture** | The platforms, infrastructure and standards the applications run on |
| **Architecture principle** | A durable rule in four parts: **name**, **statement**, **rationale**, **implications** |
| **Good principle test** | It rules something out, someone could reasonably disagree with it, and it changes a real decision |

A NexaCorp principle, in the TOGAF format:

| Part | Content |
|---|---|
| **Name** | One system of record per business entity |
| **Statement** | Every business entity (policy, payment, claim, customer) has exactly one system of record and one named data owner. |
| **Rationale** | Two payment services each claiming to own "payment" caused duplicated refunds and an audit finding. |
| **Implications** | Other services read through the owner's API or events, never its database. Duplicates go on the consolidation roadmap with a date. |

### Capability maps and value streams

| Term | One line |
|---|---|
| **Business capability** | *What* the business does, independent of *how* or *who*: "Take payment", not "the payhub service" |
| **Level 1** | 8 to 12 top-level capabilities that cover the whole business on one slide ("Sell cover", "Collect payment", "Settle claims") |
| **Level 2** | 5 to 10 children of each level-1 capability; where duplication and ownership show up |
| **Level 3** | Detail for the areas you're actively changing; don't map level 3 everywhere |
| **Value stream** | The customer's journey through stages that create value ("Quote to policy", "Claim to payout"), each stage enabled by capabilities |
| **Heat map** | The capability map coloured by one measure: spend, duplication, risk, strategic importance or pain |
| **Capability-to-application map** | Which applications realise which capabilities; two applications on one capability is a question, not automatically a problem |

Taught in [Chapter 2](#ea-capabilities). The engineering of service boundaries lives in [Services · Ch 2 — Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple).

### Team Topologies

| Term | One line |
|---|---|
| **Stream-aligned team** | Owns a flow of change for a business domain, end to end; most teams should be this |
| **Platform team** | Provides internal services that reduce stream-aligned teams' cognitive load, consumed as a product |
| **Enabling team** | Specialists who help other teams build a capability, then step away; an architecture practice often works best as one |
| **Complicated-subsystem team** | Owns a part that needs deep specialist knowledge, such as fraud scoring or pricing models |
| **Collaboration** | Two teams work closely for a limited time to discover something new |
| **X-as-a-Service** | One team consumes another's offering with minimal interaction |
| **Facilitating** | One team coaches another to remove obstacles or learn a skill |
| **Cognitive load** | The limit on how much a team can own well; the reason platforms and boundaries exist |
| **Conway's law** | Systems mirror the communication structure of the organisation that builds them |
| **Inverse Conway manoeuvre** | Restructure teams on purpose so the architecture you want becomes the natural one |

> 🔗 **Deep dive:** Conway's law applied to service boundaries is worked through in [Services · Ch 2 — Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart).

### Decisions: ADR, RFC and ARB

| Term | One line |
|---|---|
| **ADR** | One decision, one short file in the repo: Title, Status, Context, Decision, Consequences (Nygard, 2011) |
| **MADR** | A richer ADR template that adds considered options and their pros and cons |
| **ADR status** | Proposed, Accepted, Deprecated, Superseded (some teams add Rejected) |
| **RFC** | A proposal circulated for comment *before* deciding; it ends in a decision, usually recorded as an ADR |
| **ARB** | Architecture review board: decides only what crosses team boundaries or is expensive to reverse, against a published time promise |
| **Decision log** | The index of ADRs across repos, so a new hire can find "why Cosmos DB?" in one search |
| **Fitness function** | An automated check that an architectural property still holds, such as "no service reads another's database" |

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

Taught in [Chapter 3](#ea-adr-rfc). A full worked technical ADR is in [Messaging · Ch 7 — The decision record](#messaging-choosing/h-the-decision-record).

### Strategy tools: Wardley, TCO, radar and paved road

| Term | One line |
|---|---|
| **Wardley map** | A value chain (from user need down to infrastructure) plotted against evolution: Genesis, Custom-built, Product (+rental), Commodity (+utility) |
| **Build where you differentiate** | Build what's in genesis or custom-built *and* visible to customers; buy or rent what's product or commodity |
| **TCO** | Total cost of ownership over three to five years: build or licence, run, people, integration, compliance, risk and exit |
| **Exit cost** | What it costs to leave a vendor or a platform; price it before you sign, not after |
| **Tech radar** | A published list of technologies in four rings: **Adopt** (use by default), **Trial** (use on real work, with care), **Assess** (explore), **Hold** (don't start anything new with it) |
| **Radar cadence** | Thoughtworks publishes twice a year; an internal radar every quarter or half is plenty |
| **Paved road** | A supported default path (template, pipeline, platform, observability, security) that's faster than going your own way; also called a golden path |
| **Paved, not walled** | Leaving the road is allowed, with an ADR that says why; the road earns users by being better |
| **Roadmap** | A sequence of outcomes with confidence levels that fall the further out you look: now, next, later |

Here's NexaCorp's build-or-buy picture from Chapter 4, in Wardley terms. Positions are illustrative judgements:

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

Taught in [Chapter 4](#ea-build-buy) and [Chapter 5](#ea-tech-strategy). The hosting-platform TCO is worked through in [Services · Ch 8 — Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see).

### FinOps and cloud economics

| Term | One line |
|---|---|
| **FinOps** | An operating model where engineering, finance and the business share accountability for cloud spend (FinOps Foundation) |
| **Inform** | Make costs visible and allocated: tags, cost allocation, showback, forecasts |
| **Optimize** | Reduce waste and improve rates: right-sizing, scheduling, commitments |
| **Operate** | Make it routine: policies, KPIs, budgets, governance and continuous improvement |
| **Domains and capabilities** | The framework groups its practices into domains (business outcomes) and capabilities; names have shifted between revisions, so check finops.org |
| **Scopes** | Added as a core element in the 2025 framework revision: the boundary a FinOps practice applies to, such as public cloud, SaaS or data centre |
| **FOCUS** | FinOps Open Cost and Usage Specification: one billing-data schema across providers; v1.2 is GA, and Microsoft Cost Management exports support it |
| **FinOps toolkit** | Microsoft's open-source FinOps starter kits, including **FinOps hubs** (built on Azure Data Explorer and Data Lake Storage, with FOCUS-aligned data) |
| **Unit economics** | Cost per unit of value: cost per policy sold, per payment processed, per active SME customer |
| **Showback** | Showing each team its costs, without billing it; start here |
| **Chargeback** | Billing teams internally for their costs; only once allocation is trusted |
| **Cost allocation rules** | Rules in Cost Management that split shared costs (platform, networking) across cost centres |
| **Commitment discounts** | Azure Reservations and Azure savings plans for compute: lower rates for committed usage |
| **Azure Hybrid Benefit** | Reuse existing eligible Windows Server and SQL Server licences on Azure |

Taught in [Chapter 6](#ea-finops). Unit cost in a running system is in [Services · Ch 11 — FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

### Governance as code: landing zones and Azure Policy

| Term | One line |
|---|---|
| **Azure landing zone** | The Cloud Adoption Framework's conceptual architecture: a management group hierarchy, platform landing zones and application landing zones, with policy and identity built in |
| **Management group** | A container above subscriptions; policy and access assigned here flow down |
| **Platform landing zone** | Shared subscriptions for identity, management (logging) and connectivity (networking) |
| **Application landing zone** | A subscription where a workload team builds, inside guardrails it inherits |
| **Accelerators** | Ready-made Bicep and Terraform implementations, including Azure Verified Modules; names change, so check the current docs |
| **Azure Policy definition** | One rule, such as "storage accounts must not allow public blob access" |
| **Initiative** | A set of policy definitions assigned together, such as everything mapped to PCI DSS |
| **Exemption** | A recorded, time-limited exception to a policy assignment; always give it an expiry date and an owner |
| **Regulatory compliance dashboard** | Microsoft Defender for Cloud's view of how resources score against standards such as PCI DSS and ISO 27001 |
| **Microsoft Purview** | Data governance: a data map, a catalogue (now branded a unified catalog), sensitivity labels and data loss prevention; check current naming |

The Azure Policy effects you'll use most:

| Effect | What it does | Use it when |
|---|---|---|
| **audit** | Logs non-compliance; changes nothing | You're measuring before you enforce |
| **auditIfNotExists** | Flags a resource when a related resource is missing, such as diagnostics settings | Checking that companions exist |
| **deny** | Blocks a non-compliant create or update | The risk is unacceptable, such as public storage holding card data |
| **modify** | Adds, updates or removes properties or tags on create or update | Enforcing tags or settings without blocking teams |
| **append** | Adds fields to a request on create or update | Older or simpler cases that modify doesn't cover |
| **deployIfNotExists** | Deploys a related resource when it's missing, such as a diagnostic setting | Fixing gaps automatically, with a remediation task for existing resources |
| **disabled** | Switches the policy off | Testing, or an assignment-level override |

There are a few more (such as denyAction and manual); check the current docs. Here's the shape of NexaCorp's hierarchy from Chapter 7:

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

Taught in [Chapter 7](#ea-governance). Workload-level security is in [Services · Ch 10 — Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

### Technical debt

| Term | One line |
|---|---|
| **Technical debt** | The future cost of a shortcut taken now; like financial debt, it can be a sensible tool or a slow disaster |
| **Fowler's quadrant** | Debt is **reckless or prudent**, crossed with **deliberate or inadvertent** |
| **Reckless and deliberate** | "We don't have time for design." The worst kind; a culture problem |
| **Prudent and deliberate** | "Ship now, and we know the cost of fixing it." Fine, if it's recorded and repaid |
| **Reckless and inadvertent** | "What's a bounded context?" A skills problem; fix with coaching |
| **Prudent and inadvertent** | "Now we know how we should have done it." Normal learning; repay as you go |
| **Debt register** | A list of debt items with owner, interest (the ongoing cost) and a business-language impact |
| **Interest** | What the debt costs every month it stays: incidents, slower delivery, audit findings |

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

### Data, AI and compliance

| Term | One line |
|---|---|
| **Data owner** | The named business person accountable for an entity's quality, access and lawful use |
| **Data steward** | The person who looks after the data day to day on the owner's behalf |
| **System of record** | The one application whose copy of an entity is authoritative |
| **GDPR** | EU and UK data protection law: lawful basis, minimisation, rights of the data subject, accountability |
| **SOC 2** | An attestation report against the AICPA Trust Services Criteria (security, availability, processing integrity, confidentiality, privacy) |
| **PCI DSS v4.0.1** | The card-data security standard; its future-dated requirements became effective on 31 March 2025 |
| **ISO/IEC 27001:2022** | The international standard for an information security management system |
| **ISO/IEC 42001** | The international standard for an AI management system |
| **NIST AI RMF** | The US AI Risk Management Framework: Govern, Map, Measure, Manage |
| **EU AI Act** | In force from 1 August 2024; prohibited practices from 2 February 2025; general-purpose AI obligations from 2 August 2025; high-risk dates are moving under a 2026 provisional "Digital Omnibus" agreement (stand-alone high-risk to 2 December 2027, product-embedded to 2 August 2028). Check the current legal status |
| **AI risk tier** | An internal classification of each AI use case by harm, which sets how much review, testing and monitoring it gets |

Taught in [Chapter 8](#ea-data-ai). Data ownership in code is in [Services · Ch 3 — Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door); production AI guardrails are in [Azure AI · Production — Responsible AI](#azure-production/h-5-responsible-ai-build-it-in-don-t-bolt-it-on).

### Delivery metrics

| Term | One line |
|---|---|
| **Deployment frequency** | How often you deploy to production |
| **Change lead time** | Time from commit to running in production |
| **Change fail rate** | Share of deployments that cause a failure needing remediation |
| **Failed-deployment recovery time** | How long it takes to recover from a failed deployment |
| **Rework rate** | A fifth measure in recent DORA reports: unplanned deployments to fix user-facing problems; check dora.dev for the current definition |

> 🔗 **Deep dive:** How to instrument and use the four keys is in [Services · Ch 9 — Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics).

### Communication and influence

| Term | One line |
|---|---|
| **Pyramid Principle** | Barbara Minto: the answer first, then three or so grouped arguments, then the evidence under each |
| **SCQA** | Situation, Complication, Question, Answer: Minto's way into the top of the pyramid |
| **BLUF** | Bottom line up front: the ask or decision in the first sentence |
| **One-page memo** | Ask, context, options with trade-offs, recommendation, cost, risk, and what you need from the reader, on one page |
| **Narrative memo** | A longer prose document read silently at the start of the meeting, as Amazon is known to do, instead of slides |
| **Risk, revenue, speed, cost** | The four lenses every executive decision is judged through; translate every technical argument into at least one |
| **Power–interest grid** | Map stakeholders by how much they can affect you and how much they care; manage high-power, high-interest people closely |
| **Currencies of exchange** | Cohen and Bradford's *Influence Without Authority*: find what the other person values (resources, recognition, help, reduced risk) and trade in it |
| **Cialdini's principles** | Reciprocity, commitment and consistency, social proof, authority, liking, scarcity (and unity in later editions) |
| **SCARF** | David Rock's model of what threatens or rewards people at work: Status, Certainty, Autonomy, Relatedness, Fairness |
| **Disagree and commit** | Argue fully before a decision, then back it fully after; the opposite of relitigating |
| **Staff archetypes** | Will Larson's tech lead, architect, solver and right hand; useful for describing what kind of senior role you're in |

Taught in [Chapter 9](#ea-exec-communication) and [Chapter 10](#ea-leading-influence). Templates are in [the template library](#ea-templates).

## Decision trees

Five decisions you'll make every week. Each tree is a starting point for judgement, not a replacement for it.

### Which governance weight for which organisation stage

The single most common mistake in EA is importing the governance of a 5,000-person bank into a 300-person scale-up, or the reverse. Match the weight to the stage:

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
| **Scale-up** | 50 to 300 engineers, 6 to 30 teams | ADRs, a light weekly review for cross-team decisions, a tech radar, a paved road, showback | Mandatory design sign-off for every service |
| **Regulated scale-up** (NexaCorp) | As above, with card, insurance or health data | Everything above, plus policy as code, compliance evidence, data owners | Manual checklists, quarterly audit fire drills |
| **Enterprise** | 300 to 2,000+ engineers | Capability maps tied to spend, a FinOps practice, portfolio roadmaps, an EA repository | A single central board deciding everything |
| **Federated enterprise** | Several business units or regions | Central guardrails and principles; divisional architects decide inside them | Central architects designing divisional systems |

> **Ivory tower alert:** Governance weight should follow **blast radius and reversibility**, not seniority or habit. A decision one team can reverse in a sprint never needs a board.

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
| Choice of library inside one service | Nothing beyond the PR, unless it'll be argued about again |
| A team picks its database engine from the radar's "Adopt" ring | A short team ADR |
| A team wants a database engine on "Hold" | An ADR with the exception argued, reviewed by the light review |
| A new enterprise standard (broker, front-end framework, identity) | An RFC with a comment window, then an ADR |
| Anything over your spending threshold, or that changes PCI scope | RFC, ADR and a one-page memo for Sushant or Kamini |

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
| Where is it on the Wardley map? | Product and commodity components are rarely worth building |
| What's the five-year TCO, including people? | Built systems need on-call, patching and upgrades forever |
| What does leaving cost? | Data export, contract terms and re-integration effort |
| Who owns it on day 400? | Open source without an owner is unpatched software |
| Does it touch regulated data? | PCI scope, GDPR processor terms and audit rights change the answer |

> 🔗 **Deep dive:** For a messaging platform, the same choice with the engineering detail is in [Messaging · Ch 7 — Question zero: do you need a broker at all?](#messaging-choosing/h-question-zero-do-you-need-a-broker-at-all)

### Which FinOps lever first

Pull levers in order: **visibility, then waste, then rates, then architecture**. Commitment discounts on top of waste just lock the waste in.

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
| Tags and cost allocation rules | Any spend without an owner | Tags nobody enforces; use Azure Policy modify or deny |
| Budgets and alerts | Catching surprises early | Alerts that go to a shared mailbox nobody reads |
| Schedules and deleting idle resources | Non-production at nights and weekends | Shared test environments other teams depend on |
| Dev/test pricing | Non-production subscriptions | Eligibility rules; check the current docs |
| Right-sizing and autoscale | Over-provisioned VMs, databases, clusters | Autoscale with no upper limit |
| Azure Reservations | Specific, steady resources | Committing before right-sizing |
| Azure savings plans for compute | Steady compute spend that moves between services | Over-committing on a shrinking workload |
| Azure Hybrid Benefit | Existing eligible Windows Server and SQL Server licences | Licence compliance; involve procurement |
| Spot VMs | Interruptible batch and test work | Anything that can't tolerate eviction |
| Log tiers and sampling | Large Log Analytics ingestion | Losing data you need in an incident; check current tier names |
| Egress and cross-region design | Chatty services across regions | Breaking resilience to save money |

> 🔗 **Deep dive:** Telemetry cost control is in [Services · Ch 4 — Step 11: keeping the telemetry bill boring](#services-observability/h-step-11-keeping-the-telemetry-bill-boring); AI token cost is in [Azure AI · Tokens and cost — Part 6: every lever that cuts the bill](#azure-tokens-cost/h-part-6-every-lever-that-cuts-the-bill).

### How to escalate

Escalation isn't failure. Escalating *badly* is: alone, late, and with only your side of the story.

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

Here's what a good joint escalation looked like in Chapter 10, when Nitin and Gayatri disagreed about whether payments consolidation or a new broker API came first:

```mermaid
sequenceDiagram
  participant N as Nitin, VP Engineering
  participant G as Gayatri, VP Product
  participant Y as You
  participant S as Sushant, CTO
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
| Escalate jointly, never around someone | Going around a VP costs you the next ten decisions with them |
| Put both options on one page, written fairly enough that each side would sign it | The decider trusts a page both sides recognise |
| Name the cost of delay | "Every month we don't decide costs about £50K in duplicate run cost" (illustrative) focuses minds |
| Recommend, but separate the recommendation from the options | You're an advisor, not a referee who pretends to have no view |
| Agree beforehand that the decision is final | Disagree and commit, then record it as an ADR |

## Translate tech into business

Executives don't reject technical work. They reject technical *words*. Every argument needs at least one of four lenses: **risk**, **revenue**, **speed** or **cost**.

| You might say | Say instead | Lens |
|---|---|---|
| "The payment services are tightly coupled." | "A change to refunds needs four teams and three weeks; competitors ship that in days." | Speed |
| "We have high cyclomatic complexity in LedgerOne." | "One in five releases to the policy ledger causes an incident, and each costs about a day of a team's time." | Risk, cost |
| "We need to refactor payments." | "Consolidating the duplicate payment services removes about £600K a year of duplicate running cost (illustrative) and one PCI scope." | Cost, risk |
| "We should adopt event-driven architecture." | "Partners would get claim updates in seconds instead of overnight, which our two biggest brokers have asked for." | Revenue |
| "Our observability is poor." | "When checkout breaks, it takes us about three hours to find out why. That's three hours of lost premium sales." | Revenue, risk |
| "We have 30 databases." | "We pay for, patch and hire for 30 different database technologies. Four would cover every need." | Cost, speed |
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

> **Try this Monday:** Take the last technical proposal you wrote. Highlight every word Kamini wouldn't use. Replace each one with a number in pounds, days, incidents or customers.

## Two skeletons to copy

The full, filled-in set lives in [the template library](#ea-templates). These two are the ones you'll use every week.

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
**What I need from you:** A decision on Thursday, and Nitin's teams protected for two quarters.
```

## The architect's weekly rhythm

A rhythm protects the work that matters from the work that shouts. Here's the week NexaCorp's practice settled into by month 6:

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
| **Monday** | Read every open ADR and RFC; unblock the oldest | A decision waiting is a team waiting |
| **Tuesday** | Two hours of open office hours; drop into two team stand-ups | You learn what's really happening; teams learn you're useful |
| **Wednesday** | The light review: 45 minutes, cross-team decisions only, outcomes published the same day | One predictable slot beats ad-hoc meetings |
| **Thursday** | One-to-ones with Sushant and one other exec; the FinOps review with Vandana | Keeps the business context fresh and money on the agenda |
| **Friday** | Three hours of protected writing; publish one artefact (an ADR, a radar update, a memo) | Architects who don't write don't scale |
| **Monthly** | Capability heat-map refresh; tech-debt register review; mentoring sessions | Slow-moving signals need a slower cadence |
| **Quarterly** | Tech radar release; roadmap re-plan; a practice survey of teams | Shows the practice changing its mind when evidence changes |

## Rules of thumb

1. **If teams route around you, you're the problem.** Shadow IT is a price signal about your process.
2. **Make the right thing the easy thing.** Every rule you turn into a default is a review you never hold.
3. **Decide at the lowest level that has the context.** Escalate on blast radius and reversibility, not on rank.
4. **Two-way doors get fast decisions; one-way doors get careful ones.** Most decisions are two-way doors.
5. **Publish a time promise for every review.** Five working days is a promise teams can plan around; "when we can" isn't.
6. **One page, or it didn't happen.** If you can't put it on one page, you don't understand it well enough yet.
7. **Answer first.** The first sentence of anything you send an executive is the ask or the conclusion.
8. **Every number has a unit and an owner.** "£400K" is a fact; "£400K, of which £56K is untagged non-production" is an action.
9. **Showback before chargeback.** Nobody trusts a bill they've never seen.
10. **Fix visibility, then waste, then rates.** Committing to discounts on waste locks the waste in.
11. **Write the ADR while the context is fresh.** A decision recorded a month later is a reconstruction.
12. **Never delete an ADR.** Supersede it, so the history explains itself.
13. **Map level 1 everywhere, level 3 only where you're changing things.** Detail everywhere is shelfware.
14. **Two applications on one capability is a question, not a verdict.** Sometimes it's deliberate (a migration, a market).
15. **A principle that rules nothing out isn't a principle.** "Systems shall be secure" decides nothing.
16. **Ten principles beat thirty-one.** If nobody can name five, you have too many.
17. **A radar nobody reads is a blog post.** Link it from the paved road, the PR template and the hiring guide.
18. **"Hold" needs a date and a path.** Saying "stop using this" without a migration plan just creates resentment.
19. **Build only what differentiates you.** Customer identity and notifications rarely do.
20. **Price the exit before you sign.** Vendor lock-in is a cost you pay later, with interest.
21. **Guardrails, not gates.** Use deny for unacceptable risk, audit for everything else, and expire every exemption.
22. **Audit before you enforce.** Turn a policy on in audit mode for two weeks; see what would break; then decide.
23. **Debt is fine when it's deliberate, prudent and written down.** The register matters more than the zero.
24. **Every data entity has one owner who's a person, not a team.**
25. **AI governance scales with risk.** A summariser for internal wikis and an underwriting model don't need the same review.
26. **Measure the practice by outcomes.** Lead time, cost per transaction, audit findings and team satisfaction, not designs approved.
27. **Escalate jointly, never around someone.**
28. **Coach architects, don't be the only one.** If every big decision needs you, you're the bottleneck you were hired to remove.
29. **Listen for a month before you draw.** Your first map should be the one the teams recognise, not the one you prefer.
30. **Link to the engineering; don't rewrite it.** Your job is the decision and its context; the tutorials hold the how.

## Anti-pattern quick list

| Anti-pattern | What it looks like | The fix | Chapter |
|---|---|---|---|
| **Ivory tower** | Architects who produce documents and approvals but never ship; teams route around them | Embed with teams, publish defaults, measure outcomes | [1](#ea-what-is) |
| **Architecture astronaut** | Abstractions and target states so general they describe nothing real | Tie every artefact to a decision someone has to make this quarter | [1](#ea-what-is) |
| **Framework cosplay** | Running every TOGAF phase and deliverable because the book lists them | Use the ADM as a menu; run thin slices | [1](#ea-what-is) |
| **Shelfware capability map** | A beautiful map made once, never updated, linked to nothing | Wire it to spend, owners and the roadmap; refresh monthly | [2](#ea-capabilities) |
| **ADR graveyard** | Hundreds of ADRs nobody can find or that were never accepted | One index, a status on every record, and a search habit for new hires | [3](#ea-adr-rfc) |
| **Governance theatre** | Reviews that approve almost everything, with conditions nobody checks | Replace reviews with automated checks; review only what can't be automated | [3](#ea-adr-rfc), [7](#ea-governance) |
| **The review queue** | A board with a backlog measured in weeks | A time promise, a light weekly slot, and most decisions pushed back to teams | [3](#ea-adr-rfc) |
| **Not invented here** | Teams building notification or identity engines that the market sells | Wardley map plus five-year TCO, decided in an ADR | [4](#ea-build-buy) |
| **Vendor magic** | Buying a platform on a demo, with no exit plan | Proof of value on real data; exit cost priced in the business case | [4](#ea-build-buy) |
| **A radar nobody reads** | A quarterly radar posted to a wiki and forgotten | Make it the input to the paved road, PR checks and hiring | [5](#ea-tech-strategy) |
| **Golden cage** | A paved road that's mandatory and worse than the alternatives | Make leaving the road allowed with an ADR; treat the road as a product | [5](#ea-tech-strategy) |
| **Roadmap fiction** | A three-year Gantt chart with fixed dates for everything | Now, next, later, with confidence falling over time | [5](#ea-tech-strategy) |
| **Chargeback wars** | Teams arguing over allocation formulas instead of reducing cost | Showback first; agree allocation rules before billing anyone | [6](#ea-finops) |
| **Cost police** | A central team that blocks spending instead of informing it | Give teams their own unit cost and let them act on it | [6](#ea-finops) |
| **Exemption sprawl** | Policy exemptions that never expire | Every exemption has an owner and an expiry date | [7](#ea-governance) |
| **Audit-mode forever** | Policies left in audit mode for years, generating ignored findings | Two weeks in audit, then decide: enforce, fix or retire | [7](#ea-governance) |
| **Pilot purgatory** | Many AI pilots, none governed, none in production | One AI platform, risk tiers and a named data owner per use case | [8](#ea-data-ai) |
| **PowerPoint architecture** | Forty slides of boxes and arrows for a decision that needs one page | One-page memo, answer first, options with costs | [9](#ea-exec-communication) |
| **Hero architect** | Every important decision waits for one person | Grow architects; rotate who chairs the review | [10](#ea-leading-influence) |
| **Decision by HiPPO** | The highest-paid person's opinion wins, regardless of evidence | Write options down with evidence before the meeting | [10](#ea-leading-influence) |

## A 30-60-90 day plan for a new enterprise architect

The first quarter decides whether teams see you as a road or a tollbooth. The plan below is the one you'd follow at NexaCorp; swap the specifics for your own.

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
| **Days 1 to 30 · Listen** | Understand the business, the people and the pain | Meet every team lead and exec; ask the same three questions; baseline lead time, cost and incident numbers; draft a level-1 capability map with business leaders; send Anirudh one page | Drawing a target state; announcing standards; criticising predecessors | Leaders correct your capability map, which means they're reading it |
| **Days 31 to 60 · Decide** | Make decisions faster and make them stick | Introduce ADRs in repos; replace the old board with a light weekly review and a five-day promise; agree ten principles; ship one visible quick win, such as unblocking a stuck decision | Reviewing everything; writing a 40-page anything | Median decision time drops; teams start writing ADRs unprompted |
| **Days 61 to 90 · Enable** | Turn the most common decisions into defaults | Publish radar v1; scope the paved road with Ankita; get showback by team live with finance; agree the year's roadmap with Sushant | Mandating the paved road before it's better than the alternative | A team chooses the paved road without being told to; Kamini asks for the unit-cost view |

> **Try this Monday:** Whatever day of your tenure it is, write your own three questions for team leads and book the first five coffees. Listening is the one step nobody regrets.

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022), Fundamental Content and Series Guides (opengroup.org).
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019), and teamtopologies.com.
- Simon Wardley, *Wardley Maps* (openly published online).
- Barbara Minto, *The Minto Pyramid Principle*.
- Michael Nygard, "Documenting Architecture Decisions" (2011); adr.github.io, including MADR.
- Thoughtworks, *Technology Radar* (thoughtworks.com/radar).
- FinOps Foundation: the FinOps Framework, including the 2025 revision with Scopes, and the FOCUS specification (finops.org, focus.finops.org).
- Microsoft Learn: Cloud Adoption Framework and Azure landing zones; Azure Well-Architected Framework; Azure Policy (definitions, effects, initiatives, exemptions); Microsoft Cost Management (budgets, cost allocation, FOCUS exports); the FinOps toolkit and FinOps hubs; Azure Reservations, Azure savings plans for compute and Azure Hybrid Benefit; Azure Advisor; Microsoft Defender for Cloud regulatory compliance; Microsoft Purview (learn.microsoft.com).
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
- PCI Security Standards Council, PCI DSS v4.0.1; AICPA Trust Services Criteria (SOC 2); ISO/IEC 27001:2022; ISO/IEC 42001:2023; NIST AI Risk Management Framework 1.0; Regulation (EU) 2024/1689 (the EU AI Act). Check the current legal status of AI Act dates.
