---
title: Interview bank · Tier 1, ADRs, governance, capability maps and TOGAF
track: Enterprise Architecture
date: 2026-12-02
summary: Eighteen foundation questions for enterprise and principal architect interviews, from "what is EA actually for?" to TOGAF, capability maps, Team Topologies, ADRs, review boards and fitness functions, each with a short answer, a full NexaCorp answer, red flags and CTO-style follow-ups.
---

## In short

This is part 1 of the Enterprise Architecture interview bank: **Q1–Q18, the foundations**. These are the questions that decide, in the first twenty minutes, whether the panel sees an enterprise architect or a senior engineer with a bigger title. They cover what EA is for, TOGAF without the bureaucracy, capability maps and value streams, Conway's law, ADRs and RFCs, review boards and the governance model around them.

Every question gives you:

- a **short answer** you can say in 20 seconds;
- a **full answer** anchored in NexaCorp, the insurance-and-payments platform you joined as principal / enterprise architect;
- **what great candidates add**;
- the **red flags** interviewers listen for;
- two or three **follow-ups** of the kind a CTO or a hiring panel will actually throw at you.

> **Aha!** "Foundation" does not mean "easy". A panel that hears you define TOGAF perfectly and then can't say which parts you'd *drop* will mark you down. Enterprise architecture interviews reward judgement far more than recall.

## How to use this bank

### How answers are scored

Senior architecture panels rarely check a definition. They listen for five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Business framing** | You start with the outcome, the customer or the risk, not with the framework. |
| **Judgement** | You say when to use the practice, when not to, and what you'd drop. |
| **Mechanism** | You can describe exactly how the thing runs: who meets, what is written, what decides. |
| **Enablement** | Your governance makes teams faster. You say how you'd know. |
| **Evidence** | You name a metric, an artefact or a tool you'd use on Monday (here: Azure and GitHub). |

### The answer framework

Use the same five beats for almost every question. They work for a 30-second answer and for a 5-minute one.

```mermaid
flowchart TB
  O["1 · Outcome<br/>What business problem or risk does this solve?"]
  M["2 · Mechanism<br/>How it actually runs: people, artefacts, cadence"]
  B["3 · Boundaries<br/>When to use it, when not, what you would drop"]
  F["4 · Failure modes<br/>How it turns into an ivory tower, and how you notice"]
  E["5 · Evidence<br/>The metric, artefact or Azure tool you would use"]
  O --> M --> B --> F --> E
```

> **Watch out!** Beat 4 is the one candidates skip. Every EA practice can turn into an ivory tower. Saying *how* yours would fail, before you're asked, is the single strongest signal of seniority in this bank.

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Foundations: EA's purpose, TOGAF, capabilities, ADRs, governance |
| [Tier 2](#ea-interview-tier2) | Q19–Q40 | FinOps, build vs buy, strategy, modernisation and compliance |
| [Tier 3](#ea-interview-tier3) | Q41 onwards | Executive scenarios and CTO-level cases |

Keep these open beside you:

- [The cheat sheet](#ea-cheatsheet) has the one-line versions of every framework in this bank.
- [The template library](#ea-templates) has the full ADR, RFC, principle, ARB charter and scorecard templates that the answers below quote from.
- [The NexaCorp story](#ea-story) has the cast and the crisis map if you want the context behind an answer.

### The cast you'll meet in the answers

| Name | Role |
|---|---|
| Anirudh Bhalla | CEO |
| Kamini Sarin | CFO |
| Sushant Grover | CTO, your boss |
| Nitin Ahluwalia | VP Engineering, Commerce |
| Gayatri Khanna | VP Product |
| Jagdish Naidu | CISO |
| Ankita Bhosale | Head of Platform Engineering |
| Tanuja Rege | Head of Data |
| Mohit Chawla | Engineering manager |
| Saurabh Kohli | Senior engineer you mentor |
| Vandana Shetty | FinOps lead |

> **Try this Monday:** cover the full answer, read only the question, and answer out loud with a timer. Aim for 30 seconds on the short version and 3 minutes on the full one. Then answer the follow-ups without looking. That is the real interview.

---

## The role and the point of enterprise architecture

### Q1. What's the difference between an enterprise architect, a solution architect and a technical architect?

**Short answer:** They differ by **scope** and **time horizon**. An enterprise architect looks across the whole organisation over years and asks "are we building the right things, in a coherent way, for the strategy?" A solution architect designs one solution or programme across several systems over months. A technical architect (sometimes "domain" or "software" architect) goes deep in one technology area or system and owns how it's built.

**Full answer:**

At NexaCorp in week 1 you could see all three at work, and all three were confused about each other.

| | Enterprise architect | Solution architect | Technical architect |
|---|---|---|---|
| **Scope** | The whole company: 22 teams, every capability | One programme, e.g. "launch embedded insurance in the EU" | One system or technology, e.g. the payments platform or the data platform |
| **Horizon** | 1–3 years | 3–12 months | Weeks to months |
| **Main question** | Are we investing in the right capabilities, and do they fit together? | How do these systems combine to deliver this outcome? | How is this built well, safely and cheaply? |
| **Main artefacts** | Capability map, principles, target state, roadmap, portfolio view | Solution design, integration view, NFRs, ADRs | Detailed designs, code standards, ADRs, runbooks |
| **Main audience** | CEO, CFO, CTO, VPs | Product, programme and engineering leads | Engineers |
| **Failure mode** | Ivory tower: pretty maps nobody uses | Designs that ignore the enterprise picture | Local optimisation: the "best" tech for one team |

The NexaCorp story shows why the distinction matters. Two teams, Nitin's and Mohit's, each built a payment service. Both had competent technical architects. Each design was locally sensible. The failure was at the **enterprise** level: nobody was looking across teams at the "take a payment" capability and asking whether it already existed.

```mermaid
flowchart TB
  EA["Enterprise architect<br/>Which capabilities, which investments, how they fit"]
  SA["Solution architect<br/>How systems combine for one programme"]
  TA["Technical architect<br/>How one system is built well"]
  EA -->|"principles, target state, guardrails"| SA
  SA -->|"solution design, NFRs"| TA
  TA -->|"what is really possible, real costs"| SA
  SA -->|"gaps, exceptions, new patterns"| EA
```

The arrows go both ways on purpose. An enterprise architect who never hears back from technical architects designs fantasy target states.

**What great candidates add:**
- In smaller companies one person does all three, and that's fine. The titles describe *altitudes*, not people.
- The enterprise architect's real product is **better decisions by other people**, not documents.
- A link to the [Chapter 1 discussion of the EA role](#ea-what-is) and how it differs from a "chief architect who approves things". The principal-architect view of the same questions is in [Services · Interview, principal · Leadership and architecture governance](#services-interview-principal/h-leadership-and-architecture-governance).

**Red flags:**
- "The enterprise architect is the most senior technical person and approves designs." That's a gatekeeper, not an architect.
- Describing EA purely as TOGAF artefacts and repositories.
- No mention of business strategy or money.

**Interviewer / CTO follow-up:** *If you're the enterprise architect, should you still write code?*

**Answer:** Not on the critical path, but you must stay close enough to the code to be credible. At NexaCorp you'd pair with teams on spikes, read pull requests on the paved road, and build the occasional prototype for a contested decision. The test is simple: can you still tell when a design is unrealistic? If not, you've lost the right to influence it.

**Interviewer / CTO follow-up:** *Sushant asks why he needs an EA at all when he has good solution architects.*

**Answer:** Because nobody is paid to look *across* their solutions. The duplicate payment services, 30 databases and five front-end frameworks were all locally reasonable decisions that added up to a mess. An enterprise architect turns those cross-cutting costs (duplicate spend, hiring friction, security surface) into visible, owned decisions. If you can't name the cross-cutting cost you'll reduce in your first six months, you're right to be challenged.

---

### Q2. What is enterprise architecture actually for?

**Short answer:** EA exists to help the organisation make **better, faster, more coherent investment decisions** about technology, so that strategy turns into running systems with less waste and less risk. Its outputs are decisions, guardrails and a shared map, not documents for their own sake.

**Full answer:**

The last EA team at NexaCorp thought EA was for producing the 40-page architecture document and running a 9-week review queue. The CEO, Anirudh, stopped reading the document after paragraph one, and teams routed around the queue. That's the clearest proof that EA is not for producing artefacts.

You'd answer with four jobs, each tied to a NexaCorp pain:

| Job | What it means | NexaCorp evidence it was missing |
|---|---|---|
| **Make the landscape visible** | Map capabilities, applications, data, teams and spend so leaders can see what they own | Nobody could map the £400K-a-month Azure bill to capabilities |
| **Steer investment** | Help decide what to build, buy, keep, retire or fund next | Two teams built the same payment service |
| **Reduce risk and duplication** | Set principles and guardrails so the easy path is the safe one | A public storage account, PCI scope surprises, shadow IT |
| **Speed up good decisions** | Make decisions quick, recorded and reusable | The Cosmos DB vs Azure SQL debate reopened three times |

```mermaid
mindmap
  root((What EA is for))
    Visibility
      Capability map
      Application and data inventory
      Spend by capability
    Investment steering
      Build buy or reuse
      Portfolio rationalisation
      Roadmaps people believe
    Risk and coherence
      Principles
      Guardrails as code
      Compliance by default
    Decision speed
      ADRs
      Light reviews
      Paved roads
```

The way you'd say it to Anirudh, in one sentence: "Enterprise architecture makes sure every pound we spend on technology moves a customer or risk number, and that we don't pay twice for the same thing."

**What great candidates add:**
- EA is **a means, not an end**: measure it by business outcomes (time to market, spend avoided, risk closed), never by the number of artefacts produced.
- The idea of EA as a **product** with customers (teams, executives) who choose whether to use it.
- That the minimum viable EA practice is tiny: a capability map, a handful of principles, ADRs and a light review. See [Chapter 1](#ea-what-is).

**Red flags:**
- "EA is for standardising technology." Standardisation is a tool, not the purpose.
- "EA ensures compliance with the architecture." Compliance with what, and why?
- Answering entirely in framework language with no customer, cost or risk.

**Interviewer / CTO follow-up:** *How would you measure whether your EA practice is working, six months in?*

**Answer:** Four numbers, reported quarterly. **Decision lead time** (from question raised to ADR accepted; NexaCorp's old queue was 9 weeks, you'd target under 2). **Duplication avoided** (capabilities consolidated, with illustrative run-cost saved). **Paved-road adoption** (share of new services on the platform templates). **Risk closed** (policy violations trending down). Plus one qualitative signal: teams come to you voluntarily.

**Interviewer / CTO follow-up:** *Kamini, the CFO, asks: "What does EA cost me, and what do I get back?"*

**Answer:** Be specific and modest. "The practice is me, two architects and a share of Ankita's platform time. In the first year I'll show you three things: the payment-service consolidation, a database and framework reduction plan, and a cost-per-transaction view of the Azure bill. Each has an owner and a saving range I'll report quarterly." CFOs trust named outcomes and ranges more than ROI percentages.

**Interviewer / CTO follow-up:** *Isn't "EA as a product" just a slogan?*

**Answer:** Only if you don't act on it. Acting on it means you have users (teams and executives), you measure adoption, you interview them, you kill artefacts nobody uses, and you ship small, often. At NexaCorp, the first "release" was a one-page capability heatmap for Anirudh, not a repository.

---

## TOGAF without the bureaucracy

### Q3. Explain the TOGAF ADM in plain English.

**Short answer:** The ADM (Architecture Development Method) is TOGAF's repeatable cycle for changing an enterprise's architecture. In plain English: get ready, agree the vision, describe where business, data, applications and technology are now and where they need to be, work out the steps to get there, plan the migration, govern the delivery, then keep managing change, with requirements feeding every step.

**Full answer:**

The TOGAF Standard, 10th Edition (The Open Group, 2022) is split into a **Fundamental Content** core and **Series Guides**. The ADM sits in the core. Its phases are:

| Phase | TOGAF name | Plain English | NexaCorp example |
|---|---|---|---|
| Preliminary | Preliminary | Set up how we'll do architecture here | Agree principles, the ADR process and a light review |
| A | Architecture Vision | What are we trying to achieve and why? | "One way to take a payment" |
| B | Business Architecture | Which capabilities and processes change? | The "Collect premium" and "Pay out claim" capabilities |
| C | Information Systems Architectures (Data and Application) | Which data and applications? | Payment data ownership, the two payment services |
| D | Technology Architecture | Which platforms and infrastructure? | Azure SQL, Service Bus, the payments landing zone |
| E | Opportunities and Solutions | What are the options and work packages? | Merge, rebuild or buy |
| F | Migration Planning | In what order, at what cost? | Three waves over four quarters |
| G | Implementation Governance | Does delivery match the intent? | Light checkpoints and fitness functions |
| H | Architecture Change Management | What changed, and does the architecture need to? | New PSD-style regulation triggers a revisit |
| Centre | Requirements Management | Requirements feed and are fed by every phase | A new PCI requirement arrives mid-flight |

```mermaid
flowchart TB
  P["Preliminary<br/>How we do architecture"]
  A["A · Vision"]
  B["B · Business"]
  C["C · Data and Application"]
  D["D · Technology"]
  E["E · Opportunities and Solutions"]
  F["F · Migration Planning"]
  G["G · Implementation Governance"]
  H["H · Change Management"]
  R["Requirements Management<br/>at the centre"]
  P --> A --> B --> C --> D --> E --> F --> G --> H --> A
  R --- A
  R --- C
  R --- E
  R --- G
```

The trick in an interview is to show you can run it **at the right size**. For the payment consolidation at NexaCorp, the whole ADM was one month, a two-page vision, one capability view, one ADR set and a three-wave plan. That's the ADM, just without the ceremony.

**What great candidates add:**
- The ADM is **iterative** at several levels: you can loop within phases B–D, and run small ADM cycles per programme inside a bigger one.
- Phases E–G are where most real value and risk sit. Many practices over-invest in B–D documentation and under-invest in migration planning.
- The 10th Edition's modular structure means you're expected to **tailor** it, not swallow it whole.

**Red flags:**
- Reciting phase names with no example.
- Treating it as a waterfall: "we finish Phase B before starting Phase C."
- Claiming you "implemented TOGAF" across a company in a year, with no mention of what changed for teams.

**Interviewer / CTO follow-up:** *Where does agile delivery fit into the ADM?*

**Answer:** Mostly in Phase G and below. The ADM sets the intent, the guardrails and the migration waves; teams deliver inside those in their own agile cadence. Architecture runs as a parallel, lighter loop: each wave's learning goes into Phase H, which may trigger a new mini-cycle. At NexaCorp the architecture "sprint" was quarterly, aligned to planning, while teams shipped daily.

**Interviewer / CTO follow-up:** *Which phase would you never skip, even for a small change?*

**Answer:** Phase A, the vision, even if it's three sentences. Without it you can't say what "done" or "worth it" looks like. The payment consolidation's vision was: "One payment capability, owned by one team, PCI scope reduced, run cost down. Measured by duplicate services retired and cost per transaction."

---

### Q4. What is BDAT, and why does it matter?

**Short answer:** BDAT is TOGAF's four architecture domains: **Business, Data, Application and Technology**. It matters because it forces you to look at a change from all four angles. Most architecture failures come from designing one domain well and ignoring another.

**Full answer:**

Think of BDAT as four lenses on the same change. NexaCorp's duplicate payment services look different through each:

| Domain | The question | Through this lens, the payment problem looks like… |
|---|---|---|
| **Business** | Which capabilities, processes, organisation and value streams? | Two teams own overlapping slices of "take a payment"; product can't tell which to use |
| **Data** | What data, who owns it, where it lives, how it's classified | Two copies of payment records, different schemas, unclear PCI scope |
| **Application** | Which applications and services, and how do they interact? | 14 conflicting microservices, two of them doing the same job |
| **Technology** | Which platforms, infrastructure and standards? | Two hosting patterns, two databases, duplicated Azure spend |

```mermaid
erDiagram
  CAPABILITY ||--o{ APPLICATION : "realised by"
  APPLICATION }o--o{ DATA_OBJECT : "reads and writes"
  APPLICATION }o--|| TECHNOLOGY : "runs on"
  TEAM ||--o{ APPLICATION : "owns"
  CAPABILITY ||--o{ TEAM : "aligned to"
  DATA_OBJECT }o--|| DATA_OWNER : "owned by"
```

That entity diagram is a simple **EA metamodel**: the relationships that let you answer executive questions. "Which capability does this £30K a month (illustrative) of spend support?" needs the chain from technology to application to capability. If any link is missing, the question has no answer, and that was exactly NexaCorp's situation in month 1.

**What great candidates add:**
- Most organisations are strong in one domain (usually technology) and weak in business and data. Saying where you'd start, and why, shows judgement.
- **Data** is the domain that causes the most compliance pain: GDPR, PCI scope and AI governance all live there. See [Chapter 8](#ea-data-ai).
- BDAT is a **checklist**, not four separate teams or documents.

**Red flags:**
- Treating "D" as "Development" or "Deployment".
- Answering only in technology terms.
- Proposing four separate architecture documents, one per domain.

**Interviewer / CTO follow-up:** *Which BDAT domain would you tackle first at NexaCorp, and why?*

**Answer:** Business, through a capability map, because it's the only language the CEO, CFO and engineers share. Then data ownership for payments, because that's where PCI and GDPR risk sits. Technology standards come third. Standardising databases before you know which capabilities they serve just moves the mess around.

**Interviewer / CTO follow-up:** *Where do security and cost fit, since they aren't one of the four letters?*

**Answer:** They're **cross-cutting concerns** that run through all four domains, the same way quality attributes run through a design. Security shows up as data classification (D), identity patterns (A) and policy (T). Cost shows up as capability investment (B) and resource spend (T). Treat them as views across BDAT, not as a fifth domain.

---

### Q5. What makes a good architecture principle? Give an example.

**Short answer:** A good principle is short, **opinionated** and **testable**, and it changes decisions. TOGAF's format is **name, statement, rationale and implications**. If nobody would ever disagree with it ("we value quality"), it isn't a principle; it's a poster.

**Full answer:**

Here's a principle you'd write for NexaCorp in month 1, in the TOGAF format:

```markdown
## Principle P3 · Reuse before build for shared capabilities

**Statement:** Before building a capability that appears on the NexaCorp
capability map as "shared" (payments, identity, notifications, documents),
a team must check the catalogue and either reuse the existing service or
record an ADR explaining why it cannot.

**Rationale:** Two teams built separate payment services in the same year.
Duplicates double PCI scope, run cost and on-call load, and confuse product.

**Implications:**
- The service catalogue in the developer portal must be accurate; Platform owns it.
- Shared-capability owners must publish an API, an SLO and a roadmap.
- A team that cannot reuse must say what is missing, which becomes backlog
  for the owner, not a licence to fork.
- Exceptions are time-boxed (two quarters) and reviewed.

**Owner:** Enterprise Architecture · **Review date:** quarter 3
```

The test of a good principle is whether you can name a real decision it would have changed. P3 would have stopped the second payment service in its first sprint.

```mermaid
flowchart TB
  Q1{"Would a sensible person<br/>ever disagree with it?"}
  Q2{"Can you name a real decision<br/>it would have changed?"}
  Q3{"Can you test or measure it?"}
  P1["Not a principle<br/>rewrite or delete it"]
  P2["Too vague<br/>add an implication"]
  P3["Keep it<br/>and automate the check if you can"]
  Q1 -->|"No"| P1
  Q1 -->|"Yes"| Q2
  Q2 -->|"No"| P2
  Q2 -->|"Yes"| Q3
  Q3 -->|"No"| P2
  Q3 -->|"Yes"| P3
```

You'd keep NexaCorp's set to **seven to ten** principles. More than that and nobody remembers them.

**What great candidates add:**
- Principles can **conflict** ("reuse before build" vs "teams own their stack"). Good ones say which wins, or how to resolve it.
- The best principles end up as **automated checks**: "all storage is private by default" becomes an Azure Policy deny.
- Each principle needs an owner and a review date, or it fossilises.

**Red flags:**
- Principles like "secure by design" or "cloud first" with no implications.
- A list of 30 principles.
- No idea how a principle is enforced or tested.

**Interviewer / CTO follow-up:** *Two of your principles conflict on a real decision. What happens?*

**Answer:** The conflict is the useful part. You write it up as an ADR: which principles are in tension, the options, and which you chose and why. If the same conflict keeps recurring, you amend the principles to state a precedence. For example, at NexaCorp "security and compliance principles win over team autonomy for anything inside PCI scope".

**Interviewer / CTO follow-up:** *Gayatri says principles slow her teams down. How do you respond?*

**Answer:** Ask her which one, and for which decision. Usually the problem isn't the principle, it's the way it's enforced (a meeting, a form, a wait). Your fix is to make the compliant path the fastest one: a template, a policy that fails fast in the pipeline, an owner who answers in a day. If a principle still slows her down for no benefit, delete it.

---

### Q6. What would you keep from TOGAF, and what would you drop?

**Short answer:** Keep the **thinking tools**: the ADM's sequence of questions, BDAT, principles, the idea of baseline-target-gap, stakeholder management and architecture governance. Drop or shrink the **heavy artefacts**: exhaustive catalogues and matrices, long phase deliverables, big upfront documentation and any process that makes teams wait.

**Full answer:**

The 10th Edition itself encourages tailoring, so this question tests whether you can tailor with judgement. Here's the split you'd give for a company the size of NexaCorp (around 900 staff, 22 engineering teams):

| Keep | Why | Shrink or drop | Why |
|---|---|---|---|
| ADM as a sequence of questions | It stops you jumping to technology | Full deliverable set per phase | Nobody reads them; the last EA team proved it |
| BDAT domains | Forces you to look at business and data | One document per domain | Four documents is four times the drift |
| Principles (name, statement, rationale, implications) | Changes real decisions | 30-principle catalogues | Nobody remembers past ten |
| Baseline, target, gap | The core of any roadmap | Exhaustive "as-is" modelling | You'll model things that change before you finish |
| Stakeholder management | Architecture is persuasion | Formal stakeholder matrices for every change | A 10-minute power–interest sketch is enough |
| Architecture governance and compliance reviews | Some decisions need a second look | Mandatory review of every change | That's the 9-week queue |
| Architecture repository concept | One place for decisions | A heavyweight repository tool on day 1 | Start with ADRs in Git; add an EA tool later |

```mermaid
quadrantChart
  title TOGAF elements by value and cost at NexaCorp
  x-axis Low effort --> High effort
  y-axis Low value --> High value
  quadrant-1 Use selectively
  quadrant-2 Keep and use daily
  quadrant-3 Fine if cheap
  quadrant-4 Drop
  Principles: [0.2, 0.85]
  BDAT lens: [0.15, 0.75]
  Baseline target gap: [0.35, 0.8]
  Migration planning: [0.55, 0.85]
  Full catalogues: [0.85, 0.25]
  Phase deliverables: [0.8, 0.3]
  Stakeholder sketch: [0.1, 0.55]
  Repository tooling: [0.7, 0.55]
```

**What great candidates add:**
- Different contexts need different weight. A regulated bank with outsourced delivery may genuinely need more of TOGAF's formality than a product company.
- Certification is useful vocabulary, but the panel wants to hear what you'd *do*.
- Pair TOGAF with lighter tools: ADRs, Team Topologies, Wardley maps and FinOps. See [Chapter 1](#ea-what-is).

**Red flags:**
- "TOGAF is dead, we just do agile." That throws away decades of useful thinking.
- "We implement TOGAF fully." That's the ivory tower in one sentence.
- No awareness that the 10th Edition is modular.

**Interviewer / CTO follow-up:** *The board's auditor asks whether NexaCorp "follows a recognised EA framework". What do you say?*

**Answer:** "Yes. We use the TOGAF Standard, tailored. Here's our tailoring: the ADM phases map to our quarterly planning, our principles follow the TOGAF format, our decisions are ADRs, and governance is mostly automated through Azure Policy with a light review board. Here's the one-page description and the evidence." Auditors want a **described, followed and evidenced** process, not the heaviest one.

**Interviewer / CTO follow-up:** *Would you send your architects on TOGAF certification?*

**Answer:** Yes for shared vocabulary, especially for people moving from engineering into architecture, like Saurabh. But you'd pair it with real work, such as owning a capability map or running an ADR review. Certification without practice produces people who can name Phase C and can't run a decision meeting.

---

## Capabilities, value streams and organisation design

### Q7. What's the difference between a capability, a process and an application?

**Short answer:** A **capability** is *what* the business does or must be able to do ("Collect premium"), stated without saying how or who. A **process** is *how* it's done, as a sequence of steps. An **application** is a piece of software that supports one or more processes. Capabilities are stable for years; processes change often; applications change most of all.

**Full answer:**

The easiest way to explain this in an interview is one capability seen through all three:

| Concept | NexaCorp example | Changes how often? | Who cares most |
|---|---|---|---|
| **Capability** | "Collect premium": the ability to take recurring payments from a small-business policyholder | Rarely: as long as NexaCorp sells insurance | CEO, CFO, product |
| **Process** | Direct debit set-up → first collection → retry on failure → dunning → cancel for non-payment | Each year or two | Operations, product |
| **Application** | The two payment services, the old LedgerOne core, the AuthPilot identity SaaS | Constantly | Engineering |

```mermaid
flowchart TB
  CAP["Capability<br/>Collect premium"]
  P1["Process<br/>Set up direct debit"]
  P2["Process<br/>Retry and dunning"]
  A1["Application<br/>Commerce payment service"]
  A2["Application<br/>Second payment service"]
  A3["Application<br/>LedgerOne core"]
  CAP --> P1
  CAP --> P2
  P1 --> A1
  P1 --> A2
  P2 --> A1
  P2 --> A3
```

Look at the diagram the way Anirudh would: one capability, served by **two** applications for the same process step. That picture explains the "why do we have two payment services?" question faster than any architecture document. You can't see that duplication from an application list, and you can't see it from a process map either. You need the capability layer to connect them.

Why capabilities are the right anchor:

- They're **stable**, so a map built today is still useful next year.
- They're **neutral**: they don't belong to an org chart, so they survive reorganisations.
- They're the **shared language** between the board ("we need to be better at onboarding") and engineering ("these six services support onboarding").

> 🔗 **Deep dive:** Finding the seams inside one capability, with domain events and bounded contexts, is covered in [Services · Ch 2 · Event storming: how SwiftBite found its seams](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams).

**What great candidates add:**
- Capabilities are named as **noun plus verb or noun phrase** ("Claims assessment", "Premium collection"), never as a system or team ("the ClaimFlow team").
- A capability is not a department. "Finance" is not a capability; "Financial reporting" is.
- Capabilities connect strategy to money: you can heatmap them and allocate spend to them. See [Chapter 2](#ea-capabilities).

**Red flags:**
- Naming capabilities after applications ("LedgerOne management").
- Treating a capability map as a process flow with arrows.
- Not knowing why stability matters.

**Interviewer / CTO follow-up:** *How is a capability different from a "business service" or a "product"?*

**Answer:** A product is something you sell ("SME combined insurance"). A business service is something offered to a customer or another unit, often with a contract. A capability is the *ability* underneath both. "SME combined insurance" draws on capabilities such as Underwriting, Premium collection and Claims handling. Products come and go; capabilities persist.

**Interviewer / CTO follow-up:** *Nitin asks why he should care, since his team "just builds services".*

**Answer:** Because the capability map is how his team's work becomes visible and fundable. If his payment service is the **strategic** realisation of "Collect premium", it gets investment and the other service is migrated onto it. If nobody can see which capability it serves, it's just another line in a £400K bill.

---

### Q8. How would you build an L1–L3 capability map for a company like NexaCorp?

**Short answer:** Start top-down with **8–12 level-1 capabilities** from the business model, break each into **level 2** and, only where you need decisions, **level 3**. Build it in workshops with business and product leaders, not alone. Validate by mapping real applications, teams and spend to it. Aim for a usable v1 in about four weeks, then iterate.

**Full answer:**

Here's how you'd do it at NexaCorp in month 1.

**Week 1: draft L1 from the business model.** Read the strategy, the annual report and the product catalogue. Draft level 1 on one page. Borrow from industry reference models (insurance and payments both have them) but don't copy them whole.

**Week 2: workshops for L2.** Run two 90-minute workshops with Gayatri's product leads, operations and finance. Ask "what must we be able to do?", not "what do you do?".

**Week 3: L3 only where it matters.** Go to level 3 where there's a decision to make: payments (the duplication), customer identity (AuthPilot), notifications (the build vs buy argument).

**Week 4: validate with reality.** Map the 14 payment microservices, the 30 databases and the 22 teams onto the map. Anything that doesn't fit means either the map or the landscape is wrong.

```mermaid
mindmap
  root((NexaCorp L1))
    Customer acquisition
      Partner onboarding
      Quote and buy
    Underwriting
      Risk assessment
      Pricing
    Policy administration
      Policy issuance
      Renewals and changes
    Payments
      Premium collection
      Merchant payments
      Payouts and refunds
    Claims
      First notice of loss
      Claims assessment
      Settlement
    Customer service
      Notifications
      Support
    Risk and compliance
      Fraud detection
      Regulatory reporting
    Data and insight
      Analytics
      AI and models
    Corporate
      Finance and reporting
      People
```

A slice of the L3 table for payments, filled in:

| L1 | L2 | L3 | Applications today | Owning team |
|---|---|---|---|---|
| Payments | Premium collection | Mandate set-up | Commerce payment service; second payment service | Nitin's team; Mohit's team |
| Payments | Premium collection | Collection retries and dunning | Commerce payment service; LedgerOne | Nitin's team |
| Payments | Payouts and refunds | Claim settlement payout | ClaimFlow; LedgerOne | Claims team |
| Payments | Merchant payments | Card acceptance for SMEs | Second payment service | Mohit's team |

That first row is the duplication, now in a format a CFO can read.

**What great candidates add:**
- **Rule of thumb:** L1 fits on one slide, L2 on one page, and L3 exists only in the areas you're actively deciding on.
- Keep **one owner** for the map (EA) and one **business owner** per L1 capability.
- Store it where people already look: an EA tool such as SAP LeanIX or Ardoq if you have one (feature sets vary, so check current docs), otherwise a version-controlled file and a Power BI view.

**Red flags:**
- Building it alone from the org chart.
- Going to L4 or L5 everywhere: months of work, no decisions.
- A map with no applications, teams or spend attached. It can't answer any question.

**Interviewer / CTO follow-up:** *Your L1 has 25 boxes. Is that a problem?*

**Answer:** Probably. At 25 you're mixing levels, or naming departments or products as capabilities. Merge until you're at 8–12. The test is whether Anirudh can read it in under a minute and recognise his business.

**Interviewer / CTO follow-up:** *How do you keep it current?*

**Answer:** Tie it to things that already happen. New services must declare their capability in the service catalogue (a required field in the paved-road template). Quarterly planning uses the map to tag investments. Cost allocation tags include a capability tag. If the map isn't used in planning and in the bill, it rots within a quarter.

**Interviewer / CTO follow-up:** *Tanuja asks where data fits on a capability map.*

**Answer:** Two ways. "Data and insight" is an L1 capability in its own right. And every capability has **data objects** it owns or uses: Premium collection owns mandates and payment records. Mapping data ownership to capabilities is how you'll later assign data owners in Purview. See [Chapter 8](#ea-data-ai).

---

### Q9. What is capability heatmapping, and how would you use it?

**Short answer:** A heatmap colours each capability on the map by one or more measures, such as **strategic importance**, **current performance**, **spend** or **risk**, so leaders can see at a glance where to invest, fix or cut. The power is in the contrasts: high importance plus poor performance is where the money should go.

**Full answer:**

At NexaCorp you'd score each L2 capability on four axes, 1 to 5, in a workshop with Sushant, Gayatri and Kamini:

| L2 capability | Strategic importance | Current performance | Spend (illustrative, £K a month) | Risk | Signal |
|---|---|---|---|---|---|
| Premium collection | 5 | 2 | 58 | 4 | **Invest and consolidate** |
| Merchant payments | 4 | 3 | 41 | 4 | Fix PCI scope |
| Claims assessment | 4 | 3 | 22 | 2 | Keep, modernise later |
| Notifications | 2 | 3 | 19 | 2 | **Over-spending: buy, don't build** |
| Regulatory reporting | 3 | 2 | 9 | 5 | **Risk hotspot** |
| Analytics | 3 | 3 | 47 | 3 | Check value for spend |

```mermaid
quadrantChart
  title Importance vs performance, NexaCorp L2 capabilities
  x-axis Low performance --> High performance
  y-axis Low importance --> High importance
  quadrant-1 Protect and sustain
  quadrant-2 Invest here first
  quadrant-3 Minimise spend
  quadrant-4 Possible over-investment
  Premium collection: [0.25, 0.92]
  Merchant payments: [0.5, 0.78]
  Claims assessment: [0.52, 0.72]
  Notifications: [0.55, 0.3]
  Regulatory reporting: [0.2, 0.55]
  Analytics: [0.5, 0.5]
  Quote and buy: [0.75, 0.88]
```

Read the chart in the order an executive would:

1. **Top-left (invest):** Premium collection. It matters most and works worst, partly because two services split the work.
2. **Bottom-right (over-investment):** Notifications. Moderate performance, low strategic value, and two teams want to build their own engine. That's a "buy NotifyHub or use a shared service" conversation, not a build.
3. **Risk overlay:** Regulatory reporting scores 5 on risk. It goes on Jagdish's list regardless of the other scores.

**What great candidates add:**
- Scores are **opinions made explicit**. The value is the conversation they force, so record who scored and why.
- Use **at most two or three measures** per view. A heatmap with seven colours means nothing.
- Spend only appears on a heatmap if you can allocate cost to capabilities, which needs tags. That's why EA and FinOps meet here. See [Chapter 6](#ea-finops), and for the same idea at service level, [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

**Red flags:**
- Colouring the whole map red to make a point.
- Scoring alone, so nobody trusts the result.
- Heatmapping without proposing an action per hotspot.

**Interviewer / CTO follow-up:** *Kamini says your spend numbers are guesses. Are they?*

**Answer:** At first, partly. Be honest: "About 60% of spend is allocated from tags; the rest is split by a documented rule, and I've labelled it." Then show the plan to raise tag coverage. A labelled estimate that improves monthly is more useful than waiting a year for perfect data.

**Interviewer / CTO follow-up:** *Two VPs score the same capability very differently. What do you do?*

**Answer:** Celebrate it; you've found a real disagreement. Ask each for the evidence behind their score (incidents, customer complaints, lead time, cost). Often they're scoring different L3s inside the same L2. Split the capability or record both views and escalate to Sushant with a recommendation.

---

### Q10. What is a value stream, and how is it different from a capability map?

**Short answer:** A **value stream** is the end-to-end sequence of stages that delivers value to a customer or stakeholder, such as "Quote to cash" or "Claim to settlement". A capability map shows *what* the business can do, as a stable structure; a value stream shows *how value flows* across those capabilities, in order. You use them together: the value stream says where the flow is slow, the capability map says which ability is weak.

**Full answer:**

NexaCorp's most important value stream for small-business customers is **"Business owner wants cover → is paying and protected"**:

```mermaid
flowchart TB
  S1["1 · Discover<br/>SME finds NexaCorp via partner"]
  S2["2 · Quote<br/>Risk details and price"]
  S3["3 · Bind<br/>Accept and issue policy"]
  S4["4 · Pay<br/>Mandate and first premium"]
  S5["5 · Protected<br/>Policy live, documents sent"]
  S1 --> S2 --> S3 --> S4 --> S5
  C1["Capabilities<br/>Partner onboarding"] -.-> S1
  C2["Capabilities<br/>Risk assessment, Pricing"] -.-> S2
  C3["Capabilities<br/>Policy issuance"] -.-> S3
  C4["Capabilities<br/>Premium collection"] -.-> S4
  C5["Capabilities<br/>Notifications"] -.-> S5
```

Now overlay measures on each stage. In month 1 you'd find:

| Stage | Median time (illustrative) | Drop-off | Capability behind it | Finding |
|---|---|---|---|---|
| Quote | 6 minutes | 22% | Pricing | Acceptable |
| Bind | 2 minutes | 4% | Policy issuance | Fine |
| **Pay** | **2 days** | **18%** | Premium collection | Mandate set-up goes through two services, depending on the partner channel |
| Protected | 1 hour | 0% | Notifications | Fine |

That one row turns an abstract architecture problem into a business case: two payment services aren't just untidy, they cost NexaCorp customers who drop out between "yes" and "paid". That's a sentence Anirudh understands.

**What great candidates add:**
- Value streams are named from the **customer's point of view**, with a clear trigger and a clear value outcome.
- They're the right place to measure **flow**: lead time, wait time, drop-off. Capability maps are the right place to measure **investment**.
- Value streams help decide **team boundaries**: stream-aligned teams map well to value-stream stages. See Q11.

**Red flags:**
- Drawing a detailed process map with swimlanes and calling it a value stream.
- Naming stages after systems ("LedgerOne step").
- No measures on the stages.

**Interviewer / CTO follow-up:** *Is a value stream the same as a value stream map from lean manufacturing?*

**Answer:** Related, not identical. Lean **value stream mapping** looks at one flow in detail, with process times, wait times and waste. Business-architecture **value streams** are higher-level, stable stages used to plan. In practice you use the high-level stream to find the problem stage (Pay), then do a lean-style map of that stage to find the waste.

**Interviewer / CTO follow-up:** *How many value streams should NexaCorp model?*

**Answer:** Start with three to five that matter most to revenue and risk: "Cover to paid", "Claim to settlement", "Partner to live", "Renewal" and perhaps "Regulatory report". Model more only when a decision needs it.

---

### Q11. Explain Conway's law and how Team Topologies uses it.

**Short answer:** **Conway's law** (Melvin Conway, 1968) says a system's design tends to copy the communication structure of the organisation that builds it. **Team Topologies** (Skelton and Pais) turns that into a design tool: choose team shapes on purpose so the architecture you want is the one that emerges. That's the **inverse Conway manoeuvre**. It defines four team types (stream-aligned, enabling, complicated-subsystem, platform) and three interaction modes (collaboration, X-as-a-Service, facilitating).

**Full answer:**

NexaCorp is a textbook Conway case. Two teams that rarely talked each built a payment service. Fourteen payment microservices map neatly onto the way people, reorganisations and contractors moved through the area over three years. The code is a fossil record of the org chart.

> 🔗 **Deep dive:** The service-level view of Conway's law, with SwiftBite's teams and seams, is covered in [Services · Ch 2 · Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart).

The Team Topologies vocabulary, applied to NexaCorp's target:

| Team type | Job | NexaCorp example |
|---|---|---|
| **Stream-aligned** | Owns a flow of change for a customer or value stream, end to end | "SME onboarding", "Claims", "Partner channel" |
| **Platform** | Provides internal services so stream teams can move fast with low cognitive load | Ankita's platform team: landing zones, paved road, CI/CD |
| **Complicated-subsystem** | Owns a part that needs deep specialist knowledge | Pricing and risk models; the payments core |
| **Enabling** | Helps other teams learn a capability, then steps away | An architecture and FinOps enabling team, including you |

And the three interaction modes:

```mermaid
flowchart TB
  SA["Stream-aligned team<br/>SME onboarding"]
  PL["Platform team<br/>Paved road and landing zones"]
  CS["Complicated-subsystem team<br/>Payments core"]
  EN["Enabling team<br/>Architecture and FinOps"]
  SA -->|"X-as-a-Service"| PL
  SA -->|"X-as-a-Service"| CS
  EN -->|"Facilitating"| SA
  CS -->|"Collaboration, time-boxed"| PL
```

The inverse Conway move at NexaCorp: you'd recommend **one** payments team (complicated-subsystem, owning the single payment capability) offered **as a service** to the stream teams. Merge Nitin's and Mohit's payment work into it. The architecture consolidation follows the team change; if you only merged the code, the two teams would drift apart again.

**What great candidates add:**
- **Cognitive load** is the key Team Topologies idea: if a team owns too much, quality and speed drop. Fourteen services across two teams was too much load for both.
- Interaction modes should be **chosen and time-boxed**. Collaboration forever is a smell; it means the boundary is wrong.
- EA and Team Topologies meet at the capability map: stable capabilities make good team boundaries. See [Chapter 10](#ea-leading-influence) for the people side.

**Red flags:**
- Treating Conway's law as a joke rather than a design force.
- Redrawing services without changing teams, or reorganising teams without changing ownership of code.
- Calling every central team a "platform team", including a ticket-driven ops team.

**Interviewer / CTO follow-up:** *Mohit's team loses its payment service in your plan. How do you handle that?*

**Answer:** Carefully and early. You talk to Mohit before any slide goes to Sushant. You explain the capability reasoning, involve his engineers in designing the merged service, give his team a clear new mission (merchant onboarding was under-served), and make sure nobody's career story is "their thing got killed". Reorganisations fail on people, not diagrams. See [Chapter 10](#ea-leading-influence).

**Interviewer / CTO follow-up:** *Where do architects sit in Team Topologies?*

**Answer:** Mostly as an **enabling** function: they help teams make good decisions and then step back. Some architects embed temporarily in a stream or complicated-subsystem team during a big change. What they shouldn't be is a separate approval layer every team must queue for. That's a fifth team type the book doesn't recommend.

**Interviewer / CTO follow-up:** *How would you measure whether the new team shape is working?*

**Answer:** Flow metrics for the affected teams: the DORA metrics (deployment frequency, change lead time, change fail rate, failed-deployment recovery time), plus how many cross-team dependencies block a typical change. If the payments team's lead time falls and stream teams stop waiting on it, the shape is right. Check in quarterly and adjust.

---

## Decision records and RFC culture

### Q12. What is an ADR, and what deserves one?

**Short answer:** An **architecture decision record** is a short document that captures one significant decision: its context, the decision, and its consequences. Michael Nygard's 2011 format is Title, Status, Context, Decision, Consequences. A decision deserves an ADR when it's **expensive to reverse, affects more than one team, or will be questioned later**.

**Full answer:**

In month 2 at NexaCorp a new hire reopened the Cosmos DB vs Azure SQL debate for the third time. Nobody remembered why the team had chosen Azure SQL, because the decision lived in a Teams chat that had scrolled away. Two days of senior engineering time went on re-arguing it. An ADR would have ended the conversation in five minutes.

Here's that ADR, written properly:

```markdown
# ADR-014 · Use Azure SQL Database for the payments ledger

**Status:** Accepted · **Date:** month 2 · **Deciders:** payments tech lead,
enterprise architect, Head of Data

## Context
The payments ledger needs multi-row ACID transactions (debit, credit and fee
in one unit), strong consistency, point-in-time restore and SQL reporting for
finance. Write volume is modest (illustrative: a few hundred writes a second
at peak). The team has deep SQL skills. Cosmos DB was considered for its
global distribution and elastic scale.

## Decision
Use Azure SQL Database (Business Critical tier, zone-redundant) for the
payments ledger. Use Cosmos DB only where we need global low-latency reads of
document data, which payments does not today.

## Consequences
- Positive: native transactions, familiar tooling, simpler PCI evidence.
- Negative: single-region write; multi-region active-active would need rework.
- Revisit if: we need active-active writes across regions, or write volume
  grows 20x.
```

What deserves an ADR, as a quick test:

```mermaid
flowchart TB
  Q1{"Hard or costly<br/>to reverse?"}
  Q2{"Affects more than<br/>one team or system?"}
  Q3{"Likely to be<br/>questioned later?"}
  NO["No ADR<br/>a code comment or PR note is enough"]
  YES["Write an ADR<br/>one page, in the repo"]
  Q1 -->|"Yes"| YES
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| YES
  Q2 -->|"No"| Q3
  Q3 -->|"Yes"| YES
  Q3 -->|"No"| NO
```

Typical ADR-worthy decisions: a database or broker choice, an integration style, a build vs buy, an identity pattern, a data residency approach, a deviation from a principle. Not ADR-worthy: a library version bump, a variable naming rule, an internal refactor.

> 🔗 **Deep dive:** A worked broker-choice decision record, end to end, is in [Messaging · Ch 7 · The decision record](#messaging-choosing/h-the-decision-record).

**What great candidates add:**
- ADRs live **next to the code** (a `docs/adr` folder) or in a central repo for enterprise-wide decisions, and are reviewed as pull requests.
- **MADR** is a richer variant with explicit options considered and decision drivers, useful for contested decisions.
- The most valuable section is **Consequences**, especially the negative ones and the "revisit if" trigger.

**Red flags:**
- ADRs written after the fact to justify a decision already made, with no options.
- 20-page ADRs. That's a design document.
- No idea where ADRs are stored or how anyone finds them.

**Interviewer / CTO follow-up:** *Who writes the ADR, the architect or the team?*

**Answer:** The team that owns the consequence writes it, usually the tech lead. The architect coaches, reviews and makes sure enterprise-level options were considered. If architects write every ADR, teams stop owning their decisions, and you become the bottleneck the last EA team was.

**Interviewer / CTO follow-up:** *How do you get 22 teams to actually write ADRs?*

**Answer:** Make it cheap and make it count. Add a template to the paved-road repo, add an "ADR link" field to the PR template for anything touching shared capabilities, and **cite ADRs in public**: when someone asks "why Azure SQL?", reply with the link. Celebrate a good ADR in the engineering all-hands. Within a quarter, "is there an ADR?" becomes the team's question, not yours.

---

### Q13. Walk me through ADR statuses. How does superseding work?

**Short answer:** An ADR moves from **Proposed** to **Accepted** (or is rejected). Later it may become **Deprecated** (no longer relevant) or **Superseded** by a newer ADR that replaces it. You never edit an accepted decision's substance; you write a new ADR and link both ways. The log is append-only history.

**Full answer:**

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> Accepted: review agrees
  Proposed --> Rejected: review declines
  Accepted --> Deprecated: no longer relevant
  Accepted --> Superseded: replaced by a newer ADR
  Rejected --> [*]
  Deprecated --> [*]
  Superseded --> [*]
```

The rules you'd set at NexaCorp:

| Status | Meaning | What you can change |
|---|---|---|
| **Proposed** | Open for comment, usually as a pull request | Anything |
| **Accepted** | The decision stands; teams build on it | Typos and links only |
| **Rejected** | Considered and declined; kept so nobody re-proposes it blindly | Nothing |
| **Deprecated** | No longer applies (the system was retired) | Add a note saying why |
| **Superseded** | Replaced by ADR-nnn | Add "Superseded by ADR-nnn" |

A NexaCorp example. In year 2 NexaCorp expands into a second EU region and needs active-active writes for payments. ADR-014 (Azure SQL, single-region write) had a "revisit if" trigger for exactly this. The team writes **ADR-041 · Multi-region payments ledger**, which supersedes ADR-014. ADR-014 gets one line added, "Superseded by ADR-041", and keeps its full original text. A new hire reading both sees the whole story: why Azure SQL was right then, and why it changed.

> 🔗 **Deep dive:** The multi-region data choices that would drive an ADR like ADR-041 are covered in [System Design · Ch 11 · Choosing a multi-region data shape](#sd-multi-region/h-choosing-a-multi-region-data-shape).

**What great candidates add:**
- **Rejected** ADRs are as valuable as accepted ones. They stop the third re-argument.
- Keep a simple **index** (a generated table or a GitHub Projects view) with status, date, owner and capability.
- Superseding is a sign of a healthy practice, not a failure. Decisions *should* change as context changes.

**Red flags:**
- Editing an accepted ADR in place so history is lost.
- No "rejected" status, so the same bad idea keeps coming back.
- Status fields nobody updates, so half the log is "Proposed" forever.

**Interviewer / CTO follow-up:** *How long should an ADR stay in "Proposed"?*

**Answer:** Set a default decision window, for example **five working days**, written into the process. If nobody objects with a reason in that time, the owner can accept it. Big, cross-cutting ADRs might go to the review forum, but with the same clock. Open-ended review periods were part of NexaCorp's 9-week queue.

**Interviewer / CTO follow-up:** *A team ignores an accepted ADR. What now?*

**Answer:** Find out why first. Often the ADR's context has changed and nobody wrote the superseding ADR; then help them write it. If they simply ignored it, ask whether the decision should be enforced automatically (a policy or a pipeline check). If it can't be automated, the escalation is a conversation with their engineering manager, not a public telling-off.

---

### Q14. What's the difference between an RFC and an ADR? When would you use each?

**Short answer:** An **RFC** (request for comments) is a *proposal* that invites input before a decision, usually longer and exploratory. An **ADR** is the short *record* of the decision once made. A big change often starts as an RFC and ends as one or more ADRs. Small decisions skip the RFC and go straight to an ADR.

**Full answer:**

| | RFC | ADR |
|---|---|---|
| **Purpose** | Explore a problem and options; gather input | Record a decision and its consequences |
| **Timing** | Before the decision | At the moment of decision |
| **Length** | 3–10 pages | 1–2 pages |
| **Audience** | Everyone affected, often company-wide | Future readers, new hires, auditors |
| **Lifespan** | Closes when decided | Lives as long as the decision does |
| **NexaCorp example** | "RFC-007 · Consolidating payments onto one service" | "ADR-022 · Merge onto the Commerce payment service", "ADR-023 · Payment events on Service Bus" |

```mermaid
sequenceDiagram
  participant A as RFC author
  participant T as Affected teams
  participant E as Enterprise architect
  participant F as Review forum
  A->>T: Publish RFC-007 as a GitHub discussion
  T-->>A: Comments and concerns for 10 days
  A->>E: Ask for enterprise options and principles check
  E-->>A: Add reuse option and PCI scope view
  A->>F: Bring the revised RFC for a decision
  F-->>A: Decision with conditions
  A->>A: Write ADR-022 and ADR-023
  A->>T: Close the RFC with links to the ADRs
```

Why you'd introduce RFCs at NexaCorp: the payment consolidation affected four teams, finance and the CISO. Starting with an ADR would have looked like a decision made behind closed doors. The RFC gave Nitin, Mohit and Jagdish a place to shape it, and that's what made the decision stick.

**What great candidates add:**
- RFCs work best with a **clear owner, a deadline and a named decider**. Without them they become endless debates.
- Use the tools teams already use: GitHub Discussions or pull requests for RFCs, a `docs/adr` folder for ADRs, a GitHub Projects board to track both.
- The template library has both templates: see [the template library](#ea-templates) and [Chapter 3](#ea-adr-rfc).

**Red flags:**
- "RFCs are for open-source projects, not companies."
- RFCs with no decider, so the loudest commenter wins.
- Requiring an RFC for every ADR. That's bureaucracy.

**Interviewer / CTO follow-up:** *Gayatri says RFCs slow everything down. Is she right?*

**Answer:** She's right if RFCs are required for small things, or if they have no deadline. Fix both: RFCs only for changes that cross three or more teams or touch a shared capability, with a 10-working-day comment window and a named decider. Then show her the payment RFC took three weeks, while the previous "informal" debate about it had run for six months.

**Interviewer / CTO follow-up:** *What if an RFC gets no comments at all?*

**Answer:** Silence usually means people didn't see it or didn't think it affected them, not agreement. Tag the specific people whose systems are affected, ask each one a direct question, and mention it in the relevant team's stand-up. If it's truly uncontroversial, it probably only needed an ADR.

---

## Governance that unblocks

### Q15. How do you run an architecture review board that unblocks teams instead of blocking them?

**Short answer:** Make the ARB a **fast, advisory forum for a small set of high-impact decisions**, with a published scope, a fixed short turnaround, async-first reviews, and automation for everything routine. Measure its lead time. If teams avoid it, it's failing; if teams *ask* for it, it's working.

**Full answer:**

The previous NexaCorp ARB had a 9-week queue, reviewed everything, and met monthly. Teams routed around it, and that's how shadow IT and the duplicate payment service happened. Here's the redesign you'd present to Sushant:

| Old ARB | New review forum |
|---|---|
| Every change reviewed | Only changes that match published triggers |
| Monthly meeting | Weekly 45-minute slot, async by default |
| 40-page submission | The RFC or ADR the team already wrote |
| Approve or reject | Advise, with a decision only for listed cases |
| 9-week queue | Answer within 5 working days, or it's approved |
| Architects only | Architects plus rotating senior engineers like Saurabh |

The triggers for the forum, published on one page:

- a new shared capability, or duplication of an existing one;
- anything entering PCI scope or processing special-category personal data;
- a new database engine, broker or front-end framework not on the radar's Adopt ring;
- a vendor contract above an illustrative £100K a year;
- a deviation from a principle.

Everything else is a team decision with an ADR.

```mermaid
flowchart TB
  C["Team has a change"]
  T{"Matches a<br/>forum trigger?"}
  P{"Passes automated<br/>policy checks?"}
  S["Ship it<br/>with an ADR in the repo"]
  A["Async review<br/>comments in 3 days"]
  M{"Still contested?"}
  W["Weekly forum<br/>decision in the slot"]
  D["Decision recorded<br/>as an ADR"]
  C --> T
  T -->|"No"| P
  P -->|"Yes"| S
  P -->|"No"| A
  T -->|"Yes"| A
  A --> M
  M -->|"No"| D
  M -->|"Yes"| W --> D
```

A team's experience, before and after:

```mermaid
journey
  title Mohit's team takes a new design to review
  section Old ARB
    Fill in 40-page template: 1: Team
    Wait in 9-week queue: 1: Team
    Present to a panel: 2: Team
    Get vague rejection: 1: Team
  section New forum
    Link the existing RFC: 4: Team
    Async comments in 3 days: 4: Team
    Short forum discussion: 4: Team
    ADR merged same week: 5: Team
```

> 🔗 **Deep dive:** A principal-level answer on running decisions across many teams is in [Services · Interview, principal · Q57 · architecture review boards](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards).

**What great candidates add:**
- Publish the forum's **metrics** monthly: items reviewed, median turnaround, share approved first time.
- Rotate senior engineers into the forum. It spreads judgement and grows future architects.
- Default to **"yes, with conditions"**. A "no" must come with an alternative.

**Red flags:**
- "Every production change goes through the ARB."
- An ARB whose members are all non-practising architects.
- No turnaround commitment.

**Interviewer / CTO follow-up:** *Gayatri calls the ARB a bottleneck in an exec meeting. How do you respond in the room?*

**Answer:** With data, without defensiveness. "Last quarter the forum reviewed 23 items, median turnaround 4 days, 19 approved first time. Which item slowed you down? Let's look at it together after this meeting." If there's a real case, fix it publicly. If her teams are avoiding triggers they should hit, that's a separate, private conversation. See [Chapter 10](#ea-leading-influence).

**Interviewer / CTO follow-up:** *Should the ARB have veto power?*

**Answer:** Only for a very short list: PCI and personal-data risk, and duplication of a shared capability. Even then, the veto should be rare and escalate to Sushant within a week. For everything else the forum advises and the owning team decides. A forum that vetoes often has failed to shape decisions earlier.

**Interviewer / CTO follow-up:** *How do you know when to shut the ARB down?*

**Answer:** When the automation and the paved road catch nearly everything and the forum's agenda is regularly empty. Then shrink it to a monthly "interesting decisions" session for learning. Reaching that point is success.

---

### Q16. Compare centralised, federated and decentralised architecture governance. Which would you choose?

**Short answer:** **Centralised** means a central team makes and approves most decisions: consistent but slow. **Decentralised** means teams decide everything: fast but fragmented. **Federated** sets a small number of enterprise-wide standards and guardrails centrally and pushes everything else to domain architects and teams. For a company of NexaCorp's size and regulation, federated is almost always the right answer.

**Full answer:**

| Model | How it works | Strengths | Weaknesses | Fits |
|---|---|---|---|---|
| **Centralised** | A central EA team owns standards and approves designs | Consistency, compliance | Bottleneck, ivory tower, shadow IT | Small, highly regulated, low-change environments |
| **Federated** | Central team sets principles, guardrails and shared platforms; domain architects decide within them | Balance of speed and coherence | Needs strong domain architects and clear boundaries | Mid-to-large product companies, regulated scale-ups |
| **Decentralised** | Teams decide; architecture is a community of practice | Speed, ownership | Duplication, sprawl, compliance gaps | Early start-ups, very mature engineering cultures |

NexaCorp's history went: decentralised in the start-up years (which produced 30 databases and five front-end frameworks), then an over-correction to centralised (the 9-week queue), which teams bypassed. Shadow IT is what decentralised governance looks like when the official model is centralised.

```mermaid
flowchart TB
  subgraph central["Central · enterprise architecture"]
    PR["Principles and tech radar"]
    GR["Guardrails as code<br/>Azure Policy"]
    SC["Shared capabilities<br/>payments, identity"]
  end
  subgraph domain["Domain architects · per value stream"]
    DA["SME onboarding"]
    DB["Claims"]
    DC["Partner channel"]
  end
  subgraph teams["Stream-aligned teams"]
    T1["Decide within guardrails<br/>write ADRs"]
  end
  PR --> DA
  PR --> DB
  PR --> DC
  GR --> T1
  DA --> T1
  DB --> T1
  DC --> T1
```

The federated design you'd propose: you and two enterprise architects own principles, the radar, the capability map and the forum. Three **domain architects** (senior engineers like Saurabh, part-time) sit inside the value streams. Ankita's platform team turns guardrails into code. Teams decide within that, recording ADRs.

> 🔗 **Deep dive:** Federated governance applied to APIs and events across many teams is in [Services · Interview, principal · Q55 · governing APIs and events without becoming a bottleneck](#services-interview-principal/h-q55-how-do-you-govern-apis-and-events-across-40-teams-without-becoming-a-bottleneck).

**What great candidates add:**
- The model should be **explicit and written down**: a one-page decision-rights table saying who decides what.
- Governance **intensity varies by risk**: PCI-scope systems get more central control than an internal dashboard.
- A good test is "**what decision would a team need permission for?**" If the honest answer is "most of them", you're centralised whatever the slides say.

**Red flags:**
- "Federated" with no explanation of who decides what.
- Choosing a model without reference to company size, regulation or maturity.
- Assuming the org chart's model is the real one.

**Interviewer / CTO follow-up:** *Write me the decision-rights table, quickly.*

**Answer:**

| Decision | Team | Domain architect | Enterprise architect / forum | CTO |
|---|---|---|---|---|
| Libraries, internal design | **Decides** | Informed | – | – |
| New service inside a domain | **Decides** with ADR | Consulted | Informed | – |
| New database or broker on Adopt ring | **Decides** with ADR | Consulted | Informed | – |
| Technology not on the radar | Proposes | Consulted | **Decides** | Informed |
| New shared capability or duplication | Proposes | Consulted | **Decides** | Informed |
| PCI-scope change | Proposes | Consulted | **Decides** with the CISO | Informed |
| Vendor over the threshold | Proposes | Consulted | Recommends | **Decides** |

**Interviewer / CTO follow-up:** *What if your domain architects are too junior?*

**Answer:** Then the enterprise architects act as domain architects for a while, and you invest in growing them: pairing on decisions, rotating them through the review forum, explicit mentoring. Saurabh's path from senior engineer to domain architect is exactly this. A federated model you can't staff yet is a target, not today's operating model.

---

### Q17. What's the difference between guardrails and gates? Give examples.

**Short answer:** A **gate** stops work until someone approves it (a review meeting, a sign-off form). A **guardrail** lets work proceed but keeps it inside safe limits automatically (a policy that blocks public storage, a pipeline check, a default template). Guardrails scale; gates don't. Use gates only for rare, high-risk, irreversible decisions.

**Full answer:**

In month 6 a NexaCorp storage account was found to be publicly accessible. The checklist said "storage must be private", the reviewer ticked it, and a later change opened it. A gate checked it once; a guardrail would have checked it **always**.

| | Gate | Guardrail |
|---|---|---|
| When it acts | At a point in time | Continuously, or on every deploy |
| Who acts | A person | Code |
| Speed | Waits for people | Milliseconds to minutes |
| Scales with 22 teams? | No | Yes |
| Typical form | Review meeting, sign-off | Azure Policy, pipeline check, template default |
| Best for | Rare, novel, irreversible, high-risk | Common, well-understood rules |

Examples at NexaCorp:

| Rule | As a gate (old) | As a guardrail (new) |
|---|---|---|
| Storage must be private | Checklist item in a review | Azure Policy **deny** on public network access for storage accounts |
| Resources must carry cost tags | "Remember to tag" in a wiki | Policy **modify** to inherit tags from the resource group, **deny** on untagged resource groups |
| Only approved regions | ARB approval | Policy **deny** outside UK South, UK West and the chosen EU regions |
| Diagnostic logs on | Manual check | Policy **deployIfNotExists** to configure diagnostic settings |
| New vendor over the threshold | **Keep as a gate**: forum and CTO decision | – |

```mermaid
flowchart TB
  DEV["Engineer opens a pull request"]
  CI["Pipeline checks<br/>lint, tests, IaC scan"]
  POL["Azure Policy<br/>deny, modify, deployIfNotExists"]
  DEP["Deployed to Azure"]
  DFC["Defender for Cloud<br/>continuous posture"]
  FIX["Fast feedback<br/>with the fix in the message"]
  DEV --> CI --> POL --> DEP --> DFC
  CI -->|"fails"| FIX
  POL -->|"denied"| FIX
  DFC -->|"drift found"| FIX
  FIX --> DEV
```

> 🔗 **Deep dive:** Policy-driven guardrails for services, with the Azure setup, are in [Services · Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance). The enterprise rollout, with management groups and initiatives, is in [Chapter 7](#ea-governance).

**What great candidates add:**
- Subscription-level governance for many teams is worked through in [Services · Interview, principal · Q54](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down).
- Roll out new policies in **audit** mode first, measure how much would break, then move to **deny** with a date and a migration path.
- Every guardrail failure message should say **how to fix it**, with a link.
- Use **exemptions** with expiry dates rather than weakening a policy for everyone.

**Red flags:**
- "We'll have a review for every deployment."
- Switching on a deny policy across all subscriptions on day 1 with no audit period.
- Guardrails so strict that teams need an exemption for normal work, which just moves the gate.

**Interviewer / CTO follow-up:** *A deny policy breaks a team's release on a Friday. Who's at fault?*

**Answer:** The rollout, which means you. A deny policy that surprises a team was rolled out badly: no audit period, no notice, or no clear fix message. Grant a time-boxed exemption to unblock the release, then fix the process: publish policy changes ahead of time and run them in audit mode for at least two sprints.

**Interviewer / CTO follow-up:** *Jagdish wants a human sign-off for every PCI-scope change. Gate or guardrail?*

**Answer:** Both, layered. Guardrails for the rules you can automate (network isolation, encryption, logging, approved images). A light, fast human gate for changes that alter the **scope** of the cardholder data environment, because those are rare, high-risk and hard to automate. That keeps Jagdish's sign-off to a handful of decisions a quarter instead of every deploy.

---

### Q18. What are architecture fitness functions, and how would you measure architecture health?

**Short answer:** A **fitness function** is an objective, preferably automated, check that a system still has an architectural characteristic you care about: "no service calls the payments database directly", "p95 checkout latency under 400 ms", "no new dependency on LedgerOne". The idea comes from *Building Evolutionary Architectures* (Ford, Parsons and Kua). You measure architecture health with a small set of fitness functions plus delivery metrics such as DORA.

**Full answer:**

Fitness functions turn principles and ADRs into tests. A NexaCorp set:

| Characteristic | Fitness function | Where it runs | Source decision |
|---|---|---|---|
| Payments has one owner | No service outside the payments team writes to the payments schema | Architecture test in CI plus database permissions | ADR-022 |
| Modularity | No new compile-time dependency from a domain module into another domain's internals | Architecture tests in the build | Principle P5 |
| Legacy shrinking | Count of calls to LedgerOne trends down month on month | Azure Monitor query, dashboard | Modernisation roadmap |
| Cost efficiency | Cost per payment transaction within budget | FinOps hub report | FinOps target |
| Security posture | Zero public storage accounts, Defender for Cloud secure score above target | Azure Policy, Defender for Cloud | Principle P2 |
| Performance | p95 latency for "take payment" under target | Load test in the pipeline, SLO alert | Payments SLO |

> 🔗 **Deep dive:** Code-level architecture tests that enforce module boundaries are covered in [Services · Ch 2 · Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests).

The architecture health scorecard you'd show Sushant each quarter:

```mermaid
flowchart TB
  subgraph delivery["Delivery health · DORA"]
    D1["Deployment frequency"]
    D2["Change lead time"]
    D3["Change fail rate"]
    D4["Failed-deployment recovery time"]
  end
  subgraph structure["Structural health · fitness functions"]
    S1["Boundary violations"]
    S2["Legacy dependency count"]
    S3["Duplicate capabilities"]
  end
  subgraph runtime["Run health"]
    R1["SLOs met"]
    R2["Cost per transaction"]
    R3["Policy compliance"]
  end
  delivery --> SC["Quarterly architecture scorecard"]
  structure --> SC
  runtime --> SC
```

Keep it to **ten measures or fewer**, each with a trend arrow and an owner. DORA's research (dora.dev, and *Accelerate* by Forsgren, Humble and Kim) links these delivery metrics to organisational performance, which gives you a credible way to connect architecture to outcomes. Recent DORA reports also discuss a rework-rate measure; check the current report before quoting it.

**What great candidates add:**
- Fitness functions can be **atomic** (one check) or **holistic** (a load test), and **triggered** (in CI) or **continuous** (in production).
- Every fitness function should trace back to a principle or ADR. If it doesn't, ask why you're measuring it.
- **Trends beat absolutes.** "Legacy calls down 30% this quarter" is more useful than any single number.

**Red flags:**
- Measuring architecture by artefacts produced or reviews held.
- Fitness functions nobody runs, or that fail permanently and get ignored.
- Using DORA metrics to rank teams against each other. That invites gaming.

**Interviewer / CTO follow-up:** *Give me one fitness function you'd add in week 1.*

**Answer:** The tag-coverage check: "percentage of Azure spend carrying a valid capability and owner tag". It's cheap (a Cost Management query), it's visible to Kamini, and it unlocks every later conversation about cost per capability. Target 90% by month 3.

**Interviewer / CTO follow-up:** *A fitness function has been red for six weeks and nobody cares. What does that tell you?*

**Answer:** Either it measures something that doesn't matter, or there's no owner with time to fix it. Ask the owning team. If it doesn't matter, delete it and supersede the ADR behind it. If it does, put the fix in the next quarter's plan with a named owner. A permanently red check teaches everyone to ignore checks.

**Interviewer / CTO follow-up:** *How would you report architecture health to the board, which doesn't care about coupling?*

**Answer:** Translate every measure into speed, cost or risk. "We ship payment changes in 2 days instead of 3 weeks." "Cost per transaction is down 18% (illustrative)." "Zero public data stores for two quarters." The scorecard stays technical inside engineering; the board sees three sentences. See [Chapter 9](#ea-exec-communication).

---

## Where to go next

| If you want to… | Go to |
|---|---|
| Practise FinOps, build vs buy, strategy and modernisation | [Tier 2](#ea-interview-tier2) |
| Practise executive scenarios and CTO-level cases | [Tier 3](#ea-interview-tier3) |
| Revise every framework on one page | [The cheat sheet](#ea-cheatsheet) |
| Copy the ADR, RFC, principle and ARB templates | [The template library](#ea-templates) |
| Read the full chapters behind these answers | [Chapter 1](#ea-what-is), [Chapter 2](#ea-capabilities), [Chapter 3](#ea-adr-rfc), [Chapter 7](#ea-governance) |

> **Mini-challenge:** without scrolling up, name the four things in a TOGAF principle, the four Team Topologies team types and the five ADR statuses used on this page.

<details><summary>Answer</summary>

Principle: name, statement, rationale, implications. Team types: stream-aligned, enabling, complicated-subsystem, platform. ADR statuses on this page: Proposed, Accepted, Rejected, Deprecated, Superseded (Nygard's core set is Proposed, Accepted, Deprecated and Superseded; Rejected is a common addition).

</details>

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022): ADM, BDAT domains, architecture principles format.
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Melvin E. Conway, "How Do Committees Invent?" (*Datamation*, 1968).
- Michael Nygard, "Documenting Architecture Decisions" (2011), and the ADR community resources at adr.github.io, including MADR.
- Neal Ford, Rebecca Parsons and Patrick Kua, *Building Evolutionary Architectures* (O'Reilly).
- DORA research programme (dora.dev) and Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018).
- Microsoft Learn: Azure Policy (effects, initiatives, exemptions), Cloud Adoption Framework governance guidance, Microsoft Defender for Cloud.
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022), and Will Larson, *Staff Engineer* (2021), on decision-making and influence.
