---
title: Interview bank · Tier 1, ADRs, governance, capability maps and TOGAF
track: Enterprise Architecture
date: 2026-12-02
summary: Eighteen basic questions for enterprise and principal architect interviews, from "what is EA actually for?" to TOGAF, capability maps, Team Topologies, ADRs, review boards and fitness functions. Each has a short answer, a full NexaCorp answer, red flags and follow-up questions like a CTO would ask.
---

The candidate names every phase of TOGAF, in the right order, without one mistake. "Thank you," says Vikram. "And which of them would you drop?" For a moment, you can hear the clock on the wall.

Eighteen basic questions follow, and a definition alone answers none of them. Practise them, and you can explain the job in plain words, with a real example and a choice of your own.

## Learning objectives

After reading this page, you'll be able to:

- Explain what enterprise architecture is for.
- Describe what to keep from TOGAF and what to drop.
- Build and use capability maps and value streams.
- Record decisions with ADRs and RFCs.
- Compare gates with guardrails.

## In short

This is part 1 of the Enterprise Architecture interview bank: **Q1–Q18, the basics**. In the first twenty minutes, these questions show the panel (the interviewers) what you are. Are you an enterprise architect, or a senior engineer with a bigger title? They cover:

- what EA (enterprise architecture) is for;
- TOGAF (a well-known architecture method) without the paperwork;
- capability maps and value streams;
- Conway's law;
- ADRs and RFCs;
- review boards and the governance model (rules for who decides) around them.

Every question gives you:

- a **short answer** you can say in 20 seconds;
- a **full answer** based on NexaCorp, the insurance and payments company where you joined as principal or enterprise architect;
- **what great candidates add**;
- the **red flags** (warning signs) that interviewers listen for;
- two or three **follow-ups**, the kind a CTO or a hiring panel will really ask.

> **Aha!** "Basic" does not mean "easy". Suppose you define TOGAF perfectly but cannot say which parts you would *drop*. The panel will mark you down. Enterprise architecture interviews reward good judgement much more than memory.

## How to use this bank

### How answers are scored

"My answer was correct," says a candidate at the end. "Every word."

"It was," says Vikram. "But I still don't know what you'd do on Monday."

Senior architecture panels do not often check a definition. They listen for five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Business framing** | You start with the result, the customer or the risk, not with the framework (method). |
| **Judgement** | You say when to use the practice, when not to use it, and what you would drop. |
| **Mechanism** | You can say exactly how it works: who meets, what is written, who or what decides. |
| **Enablement** | Your governance makes teams faster. You say how you would know. |
| **Evidence** | You name a measure, a document or a tool you would use on Monday (here: Azure and GitHub). |

### The answer framework

Use the same five steps for almost every question. They work for a 30-second answer and for a 5-minute one.

```mermaid
flowchart TB
  O["1 · Outcome<br/>What business problem or risk does this solve?"]
  M["2 · Mechanism<br/>How it actually runs: people, artefacts, cadence"]
  B["3 · Boundaries<br/>When to use it, when not, what you would drop"]
  F["4 · Failure modes<br/>How it turns into an ivory tower, and how you notice"]
  E["5 · Evidence<br/>The metric, artefact or Azure tool you would use"]
  O --> M --> B --> F --> E
```

> **Watch out!** Candidates often skip step 4. Every EA practice can turn into an ivory tower (work far from real life). Say *how* yours could fail, before anyone asks. This is the strongest sign of experience in this bank.

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Basics: the purpose of EA, TOGAF, capabilities, ADRs, governance |
| [Tier 2](#ea-interview-tier2) | Q19–Q40 | FinOps, build or buy, strategy, modernisation and compliance |
| [Tier 3](#ea-interview-tier3) | Q41 onwards | Cases with senior leaders, at CTO level |

Keep these pages open while you practise:

- [The cheat sheet](#ea-cheatsheet) has a one-line version of every method in this bank.
- [The template library](#ea-templates) has the full templates that the answers quote from: ADR, RFC, principle, ARB (architecture review board) charter and scorecard.
- [The NexaCorp story](#ea-story) has the people and the map of problems, if you want the background of an answer.

### The cast you'll meet in the answers

| Name | Role |
|---|---|
| Rajesh | CEO |
| Seema | CFO |
| Vikram | CTO, your boss |
| Sandeep | VP Engineering, Commerce |
| Divya | VP Product |
| Sanjay | CISO |
| Ritu | Head of Platform Engineering |
| Nisha | Head of Data |
| Amit | Engineering manager |
| Arjun | Senior engineer you mentor |
| Anita | FinOps lead |

> **Try this Monday:** cover the full answer. Read only the question. Answer out loud with a timer. Aim for 30 seconds for the short version and 3 minutes for the full one. Then answer the follow-ups without looking. That is how the real interview feels.

---

## The role and the point of enterprise architecture

### Q1. What's the difference between an enterprise architect, a solution architect and a technical architect?

> **The idea:** Think about how wide each role looks and how far ahead. That matters more than the job title.

**Short answer:** They differ by **scope** (how wide) and **time horizon** (how far ahead).

- An enterprise architect looks across the whole organisation over years. They ask "are we building the right things, so that they fit together, for the strategy?"
- A solution architect designs one solution or programme across several systems, over months.
- A technical architect (sometimes "domain" or "software" architect) goes deep in one technology area or system and owns how it is built.

**Full answer:**

In your first week at NexaCorp, you could see all three at work. All three misunderstood each other.

| | Enterprise architect | Solution architect | Technical architect |
|---|---|---|---|
| **Scope** | The whole company: 22 teams, every capability (thing the business can do) | One programme, e.g. "launch embedded insurance in the EU" | One system or technology, e.g. the payments platform or the data platform |
| **Horizon** | 1–3 years | 3–12 months | Weeks to months |
| **Main question** | Are we spending on the right capabilities, and do they fit together? | How do these systems work together to give this result? | How is this built well, safely and cheaply? |
| **Main documents** | Capability map, principles, target state (the future design), roadmap (plan over time), portfolio view (all systems together) | Solution design, integration view, NFRs (quality needs such as speed), ADRs | Detailed designs, code standards, ADRs, runbooks (operating instructions) |
| **Main audience** | CEO, CFO, CTO, VPs | Product, programme and engineering leads | Engineers |
| **Failure mode** | Ivory tower: nice maps that nobody uses | Designs that ignore the wider company | Local optimisation: the "best" technology for one team only |

The NexaCorp story shows why the difference matters. Two teams, Sandeep's and Amit's, each built a payment service. Both had good technical architects. Each design made sense for its own team. The failure was at the **enterprise** level. Nobody looked across teams at the "take a payment" capability to ask if it already existed.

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

The arrows go both ways on purpose. If an enterprise architect never hears back from technical architects, they design target states that cannot happen. For example, the plan says "one database engine by summer". Only the technical architect knows that the oldest system can't move before winter.

**What great candidates add:**
- In smaller companies, one person does all three jobs, and that is fine. The titles describe *levels of view*, not people.
- The real product of an enterprise architect is **better decisions by other people**, not documents.
- A link to the [Chapter 1 discussion of the EA role](#ea-what-is), and how it differs from a "chief architect who approves things". The same questions from a principal architect's view are in [Services · Interview, principal · Leadership and architecture governance](#services-interview-principal/h-leadership-and-architecture-governance).

**Red flags:**
- "The enterprise architect is the most senior technical person and approves designs." That describes a gatekeeper (someone who only allows or blocks), not an architect.
- Describing EA only as TOGAF documents and document stores.
- No mention of business strategy or money.

**Interviewer / CTO follow-up:** *If you're the enterprise architect, should you still write code?*

**Answer:** Not on work that others wait for. But I must stay close enough to the code to be believed. At NexaCorp I would pair with teams on spikes (short experiments). I would read pull requests on the paved road (the ready-made, supported way). Sometimes I would build a prototype (quick trial version) for a disputed decision.

The test is simple: can I still tell when a design is not realistic? If not, I have lost the right to influence it.

**Interviewer / CTO follow-up:** *Vikram asks why he needs an EA at all when he has good solution architects.*

**Answer:** Because nobody is paid to look *across* their solutions. The two payment services, 30 databases and five front-end frameworks each made sense locally. Together they became a mess.

An enterprise architect turns these shared costs (paying twice, harder hiring, more security risk) into decisions that people can see and own. If I cannot name the shared cost I will reduce in my first six months, you are right to challenge me.

---

### Q2. What is enterprise architecture actually for?

> **The idea:** The point is not diagrams. It is to help the company choose well where to spend on technology.

**Short answer:** EA helps the organisation make **better, faster and more consistent decisions about where to spend on technology**. Then strategy becomes running systems, with less waste and less risk. Its results are decisions, guardrails (safety rules) and a shared map, not documents for their own sake.

**Full answer:**

The last EA team at NexaCorp thought EA was for writing a 40-page architecture document and running a 9-week review queue. The CEO, Rajesh, stopped reading after paragraph one. Teams went around the queue. This is the clearest proof that EA is not for producing documents.

I would answer with four jobs, each linked to a NexaCorp problem:

| Job | What it means | Proof at NexaCorp that it was missing |
|---|---|---|
| **Make the whole picture visible** | Map capabilities, applications, data, teams and spend, so leaders can see what they own | Nobody could link the £400K-a-month Azure bill to capabilities |
| **Guide investment** | Help decide what to build, buy, keep, retire (switch off) or fund next | Two teams built the same payment service |
| **Reduce risk and duplication** | Set principles and guardrails, so the easy way is the safe way | A public storage account, PCI scope surprises, shadow IT (tools used without approval) |
| **Speed up good decisions** | Make decisions quick, written down and reusable | The Cosmos DB vs Azure SQL debate was opened again three times |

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

To Rajesh, in one sentence: "Enterprise architecture makes sure that every pound we spend on technology changes a customer or risk number, without paying twice for the same thing."

**What great candidates add:**
- EA is **a way to reach a goal, not the goal**. Measure it by business results (time to market, spend avoided, risks closed), never by the number of documents.
- The idea of EA as a **product** with customers (teams, senior leaders) who choose whether to use it.
- The smallest useful EA practice is tiny: a capability map, a few principles, ADRs and a light review. See [Chapter 1](#ea-what-is).

**Red flags:**
- "EA is for standardising technology." Standards are a tool, not the purpose.
- "EA ensures compliance with the architecture." Compliance with what, and why?
- Answering only in framework words, with no customer, cost or risk.

**Interviewer / CTO follow-up:** *How would you measure whether your EA practice is working, six months in?*

**Answer:** With four numbers, reported every quarter:

- **Decision lead time:** from the question to an accepted ADR. NexaCorp's old queue was 9 weeks. I would aim for under 2.
- **Duplication avoided:** capabilities merged, with the running cost saved (illustrative).
- **Paved-road use:** the share of new services built on the platform templates.
- **Risk closed:** policy breaks going down.

I would add one sign that is not a number: teams come to us by choice.

**Interviewer / CTO follow-up:** *Seema, the CFO, asks: "What does EA cost me, and what do I get back?"*

**Answer:** Be exact and modest. "The practice is me, two architects and part of Ritu's platform time. In the first year I'll show you three things. These are the merge of the payment services, a plan to reduce databases and frameworks, and a view of the Azure bill as cost per transaction. Each has an owner and a range of savings that I'll report every quarter." CFOs trust named results and ranges more than ROI (return on investment) percentages.

**Interviewer / CTO follow-up:** *Isn't "EA as a product" just a slogan?*

**Answer:** Only if I do not act on it. To act on it means:

- there are users (teams and senior leaders);
- I measure how much they use the work;
- I interview them;
- I remove documents that nobody uses;
- I deliver small things, often.

At NexaCorp, the first "release" was a one-page capability heatmap (a colour-coded map) for Rajesh, not a document store.

---

## TOGAF without the bureaucracy

### Q3. Explain the TOGAF ADM in plain English.

> **The idea:** It is a repeating loop for planning change. You agree where to go, compare it with today, plan the steps and check them.

**Short answer:** The ADM (Architecture Development Method) is TOGAF's repeatable cycle for changing an organisation's architecture. In simple words:

- get ready and agree the vision;
- describe the business, data, applications and technology now, and how they need to be;
- work out the steps to get there and plan the move;
- check the delivery, then keep managing change.

Requirements feed into every step.

**Full answer:**

The TOGAF Standard, 10th Edition (The Open Group, 2022) has a **Fundamental Content** core and **Series Guides**. The ADM is in the core. Its phases are:

| Phase | TOGAF name | Plain English | NexaCorp example |
|---|---|---|---|
| Preliminary | Preliminary | Set up how we will do architecture here | Agree principles, the ADR process and a light review |
| A | Architecture Vision | What do we want to achieve, and why? | "One way to take a payment" |
| B | Business Architecture | Which capabilities and processes change? | The "Collect premium" and "Pay out claim" capabilities |
| C | Information Systems Architectures (Data and Application) | Which data and applications? | Who owns payment data, the two payment services |
| D | Technology Architecture | Which platforms and infrastructure? | Azure SQL, Service Bus, the payments landing zone (basic cloud setup) |
| E | Opportunities and Solutions | What are the options and pieces of work? | Merge, rebuild or buy |
| F | Migration Planning | In what order, at what cost? | Three waves over four quarters |
| G | Implementation Governance | Does delivery match the plan? | Light checkpoints and fitness functions (automatic design tests) |
| H | Architecture Change Management | What changed, and does the architecture need to change? | A new PSD-style payment law means we look again |
| Centre | Requirements Management | Every phase uses requirements and adds to them | A new PCI (card-data standard) requirement arrives in the middle |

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

"Ten rows in that table," says Vikram. "How many years until somebody sees something?"

"For the payment merge, one month," says the candidate. "We'd have a two-page vision, one capability view, one set of ADRs and a plan in three waves."

In an interview, show that you can run it **at the right size**. That is the ADM, without the ceremony.

**What great candidates add:**
- The ADM **repeats** at several levels. You can loop inside phases B–D. You can run small ADM cycles for each programme inside a bigger one.
- Most of the real value and risk is in phases E–G. Many teams write too much for B–D and plan the migration too little.
- The 10th Edition is built in modules. So you are expected to **adapt** it, not take all of it.

**Red flags:**
- Listing phase names with no example.
- Treating it as a waterfall (strict order): "we finish Phase B before starting Phase C."
- Saying you "implemented TOGAF" across a company in a year, without saying what changed for teams.

**Interviewer / CTO follow-up:** *Where does agile delivery fit into the ADM?*

**Answer:** Mostly in Phase G and below. The ADM sets the goal, the guardrails and the waves of migration (moving). Teams deliver inside these in their own agile rhythm.

Architecture runs beside them as a lighter loop. What each wave teaches goes into Phase H, which may start a new small cycle. At NexaCorp, the architecture "sprint" was every quarter, in step with planning, while teams released every day.

**Interviewer / CTO follow-up:** *Which phase would you never skip, even for a small change?*

**Answer:** Phase A, the vision, even if it is three sentences. Without it, I cannot say what "done" or "worth it" means. The vision for the payment merge was: "One payment capability, owned by one team, PCI scope reduced, run cost down. Measured by duplicate services retired and cost per transaction."

---

### Q4. What is BDAT, and why does it matter?

> **The idea:** One change looks different from four sides. Looking at only one side is how problems get missed.

**Short answer:** BDAT is TOGAF's four architecture areas: **Business, Data, Application and Technology**. It matters because you must look at a change from all four sides. Most architecture failures happen when someone designs one area well and ignores another.

**Full answer:**

Think of BDAT as four ways of looking at the same change. NexaCorp's two payment services look different through each one:

| Domain | The question | Seen this way, the payment problem looks like… |
|---|---|---|
| **Business** | Which capabilities, processes, teams and value streams (steps that create value for a customer)? | Two teams own overlapping parts of "take a payment". Product cannot tell which to use |
| **Data** | What data, who owns it, where is it, how sensitive is it? | Two copies of payment records, different formats, unclear PCI scope |
| **Application** | Which applications and services, and how do they talk? | 14 microservices that conflict, two of them doing the same job |
| **Technology** | Which platforms, infrastructure and standards? | Two ways of hosting, two databases, Azure spend paid twice |

```mermaid
erDiagram
  CAPABILITY ||--o{ APPLICATION : "realised by"
  APPLICATION }o--o{ DATA_OBJECT : "reads and writes"
  APPLICATION }o--|| TECHNOLOGY : "runs on"
  TEAM ||--o{ APPLICATION : "owns"
  CAPABILITY ||--o{ TEAM : "aligned to"
  DATA_OBJECT }o--|| DATA_OWNER : "owned by"
```

That diagram is a simple **EA metamodel** (a model of how things connect). Follow its lines when a leader asks a question.

"£30K a month (illustrative)," says Seema. "Which capability is that for?"

"I know the database, and the service that uses it," says the candidate. "But nobody wrote down what the service is for."

"So you don't know."

To answer, you need the chain from technology to application to capability. If one link is missing, there is no answer. That was exactly NexaCorp's situation in month 1.

**What great candidates add:**
- Most organisations are strong in one area (usually technology) and weak in business and data. Say where you would start, and why. That shows judgement.
- **Data** causes the most compliance trouble: GDPR (data protection law), PCI scope and AI governance are all there. See [Chapter 8](#ea-data-ai).
- BDAT is a **checklist**, not four separate teams or documents.

**Red flags:**
- Thinking "D" means "Development" or "Deployment".
- Answering only about technology.
- Suggesting four separate architecture documents, one for each area.

**Interviewer / CTO follow-up:** *Which BDAT domain would you tackle first at NexaCorp, and why?*

**Answer:** Business, with a capability map, because it is the only language that the CEO, CFO and engineers share. Then data ownership for payments, because the PCI and GDPR risk is there. Technology standards come third. If I standardise databases before I know which capabilities they serve, I only move the mess around.

**Interviewer / CTO follow-up:** *Where do security and cost fit, since they aren't one of the four letters?*

**Answer:** They are **concerns that cut across** all four areas, just as quality needs run through a design. Security appears as data classification (D), identity patterns (A) and policy (T). Cost appears as investment in capabilities (B) and spend on resources (T). Treat them as views across BDAT, not as a fifth area.

---

### Q5. What makes a good architecture principle? Give an example.

> **The idea:** A principle should help someone choose between two options. If nobody could disagree, it helps with nothing.

**Short answer:** A good principle is short, **opinionated** (it takes a clear side) and **testable**, and it changes decisions. TOGAF's format is **name, statement, rationale (reason) and implications (what follows)**. If nobody would ever disagree with it ("we value quality"), it is not a principle. It is only a poster.

**Full answer:**

This is a principle you would write for NexaCorp in month 1, in the TOGAF format:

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

The test of a good principle is this: can you name a real decision it would have changed? P3 would have stopped the second payment service in its first sprint.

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

Keep NexaCorp's list to **seven to ten** principles. With more, nobody remembers them.

**What great candidates add:**
- Principles can **conflict** ("reuse before build" against "teams own their stack"). Good ones say which wins, or how to solve it.
- The best principles become **automatic checks**: "all storage is private by default" becomes an Azure Policy deny (a rule that blocks it).
- Each principle needs an owner and a review date, or it gets old and useless.

**Red flags:**
- Principles like "secure by design" or "cloud first" with no implications.
- A list of 30 principles.
- No idea how a principle is enforced or tested.

**Interviewer / CTO follow-up:** *Two of your principles conflict on a real decision. What happens?*

**Answer:** The conflict is the useful part. I write it up as an ADR: which principles clash, the options, and which I chose and why. If the same conflict keeps coming back, I change the principles to say which one comes first.

For example, at NexaCorp "security and compliance principles win over team autonomy (freedom) for anything inside PCI scope".

**Interviewer / CTO follow-up:** *Divya says principles slow her teams down. How do you respond?*

**Answer:** I ask her which principle, and for which decision. Usually the problem is not the principle. It is how it is enforced (a meeting, a form, a wait).

My fix is to make the correct way the fastest way. I give a template, a policy that fails early in the pipeline (automatic build and release steps), and an owner who answers within a day. If a principle still slows her down and gives no benefit, I delete it.

---

### Q6. What would you keep from TOGAF, and what would you drop?

> **The idea:** Separate the ways of thinking from the paperwork. The first help you; the second often slows you.

**Short answer:** Keep the **thinking tools**:

- the order of questions in the ADM;
- BDAT;
- principles;
- the idea of baseline, target and gap (now, future and the difference);
- stakeholder management (working with the people involved) and architecture governance.

Drop or shrink the **heavy documents**: complete lists and tables, long outputs for each phase, big documents written before any work, and any process that makes teams wait.

**Full answer:**

The 10th Edition itself tells you to adapt it. So this question tests if you can adapt it with good judgement. This is the split I would give for a company the size of NexaCorp (around 900 staff, 22 engineering teams):

| Keep | Why | Shrink or drop | Why |
|---|---|---|---|
| ADM as a list of questions in order | It stops you jumping to technology | The full set of documents for each phase | Nobody reads them. The last EA team proved it |
| BDAT domains | Makes you look at business and data | One document per domain | Four documents go out of date four times as fast |
| Principles (name, statement, rationale, implications) | Change real decisions | Lists of 30 principles | Nobody remembers more than ten |
| Baseline, target, gap | The centre of any roadmap | Very detailed "as-is" (current) modelling | You would model things that change before you finish |
| Stakeholder management | Architecture means persuading people | Formal stakeholder tables for every change | A 10-minute power–interest drawing is enough |
| Architecture governance and compliance reviews | Some decisions need a second look | Required review of every change | That creates the 9-week queue |
| The idea of an architecture repository (store) | One place for decisions | A large repository tool on day 1 | Start with ADRs in Git. Add an EA tool later |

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

"You drop the full lists," says Vikram. "What do we lose?"

"The complete picture," says the candidate. "But a complete picture of 22 teams is old before it's finished."

"And if I need it one day?"

"Then we draw the part that you need, on that day."

**What great candidates add:**
- Different companies need different weight. A regulated bank that uses outside suppliers for delivery may really need more of TOGAF's formal process than a product company.
- A certificate gives useful words, but the panel wants to hear what you would *do*.
- Use TOGAF together with lighter tools: ADRs, Team Topologies, Wardley maps and FinOps. See [Chapter 1](#ea-what-is).

**Red flags:**
- "TOGAF is dead, we just do agile." That throws away many years of useful thinking.
- "We implement TOGAF fully." That is the ivory tower in one sentence.
- Not knowing that the 10th Edition is built in modules.

**Interviewer / CTO follow-up:** *The board's auditor asks whether NexaCorp "follows a recognised EA framework". What do you say?*

**Answer:** "Yes. We use the TOGAF Standard, adapted. This is how we adapted it. The ADM phases match our quarterly planning, and our principles follow the TOGAF format. Our decisions are ADRs. Governance is mostly automatic through Azure Policy with a light review board. Here is the one-page description and the evidence." Auditors want a process that is **written down, followed and proven**, not the heaviest one.

**Interviewer / CTO follow-up:** *Would you send your architects on TOGAF certification?*

**Answer:** Yes, for shared words, especially for people who move from engineering into architecture, like Arjun. But I would combine it with real work, such as owning a capability map or running an ADR review. A certificate without practice gives people who can name Phase C but cannot run a decision meeting.

---

## Capabilities, value streams and organisation design

### Q7. What's the difference between a capability, a process and an application?

> **The idea:** Ask three questions: what is done, how it is done, and which software helps. Each answer changes at its own speed.

**Short answer:**

- A **capability** is *what* the business does or must be able to do ("Collect premium"). It does not say how or who.
- A **process** is *how* it is done, as a set of steps in order.
- An **application** is software that supports one or more processes.

Capabilities stay the same for years. Processes change often. Applications change most of all.

**Full answer:**

The easiest way to explain this in an interview is to look at one capability through all three:

| Concept | NexaCorp example | Changes how often? | Who cares most |
|---|---|---|---|
| **Capability** | "Collect premium": being able to take regular payments from a small business that holds a policy (insurance contract) | Rarely: as long as NexaCorp sells insurance | CEO, CFO, product |
| **Process** | Set up direct debit (automatic bank payment) → first collection → try again if it fails → dunning (reminders for unpaid money) → cancel for non-payment | Every year or two | Operations, product |
| **Application** | The two payment services, the old LedgerOne core, the AuthPilot identity SaaS (rented online software) | All the time | Engineering |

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

Look at the diagram as Rajesh would: one capability, served by **two** applications for the same process step. This picture answers "why do we have two payment services?" faster than any architecture document. A list of applications does not show this duplication.

A process map does not show it either. You need the capability layer to connect them.

Why capabilities are the right base:

- They are **stable**, so a map you make today is still useful next year.
- They are **neutral**: they do not belong to an organisation chart, so they survive changes of team structure.
- They are the **shared language** between the board ("we need to be better at onboarding") and engineering ("these six services support onboarding"). Onboarding means bringing new customers in.

> 🔗 **Deep dive:** how do you find the natural dividing lines inside one capability, using domain events and bounded contexts (areas with their own model)? See [Services · Ch 2 · Event storming: how SwiftBite found its seams](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams).

**What great candidates add:**
- Name capabilities with **a noun plus a verb, or a noun phrase** ("Claims assessment", "Premium collection"). Never name them after a system or team ("the ClaimFlow team").
- A capability is not a department. "Finance" is not a capability. "Financial reporting" is.
- Capabilities connect strategy to money: you can heatmap them and put spend against them. See [Chapter 2](#ea-capabilities).

**Red flags:**
- Naming capabilities after applications ("LedgerOne management").
- Treating a capability map as a process flow with arrows.
- Not knowing why stability matters.

**Interviewer / CTO follow-up:** *How is a capability different from a "business service" or a "product"?*

**Answer:** A product is something you sell ("SME combined insurance", for small and medium businesses). A business service is something offered to a customer or another unit, often with a contract. A capability is the *ability* under both.

"SME combined insurance" uses capabilities such as Underwriting (judging the risk), Premium collection and Claims handling. Products come and go. Capabilities stay. For example, if NexaCorp stops selling this insurance, it still collects premiums for all the others.

**Interviewer / CTO follow-up:** *Sandeep asks why he should care, since his team "just builds services".*

**Answer:** Because the capability map makes his team's work visible, so it can get money. Suppose his payment service is the **strategic** (chosen long-term) way to do "Collect premium". Then it gets investment, and the other service is moved onto it.

If nobody can see which capability it serves, it is only one more line in a £400K bill.

---

### Q8. How would you build an L1–L3 capability map for a company like NexaCorp?

> **The idea:** Start wide and go deeper only where a decision needs it. Build it with business people, not for them.

**Short answer:** Start from the top. Take **8–12 level-1 capabilities** from the business model. Break each into **level 2**, and into **level 3** only where you need to make decisions.

Build it in workshops with business and product leaders, not alone. Check it by linking real applications, teams and spend to it. Aim for a usable first version in about four weeks, then improve it.

**Full answer:**

This is how I would do it at NexaCorp in month 1.

**Week 1: draft L1 from the business model.** Read the strategy, the annual report and the product list. Draft level 1 on one page. Borrow ideas from industry reference models (standard example maps; insurance and payments both have them), but do not copy them completely.

**Week 2: workshops for L2.** Run two 90-minute workshops with Divya's product leads, operations and finance. Ask "what must we be able to do?", not "what do you do?".

**Week 3: L3 only where it matters.** Go to level 3 where there is a decision to make. These are payments (the duplication), customer identity (AuthPilot) and notifications (the build or buy argument).

**Week 4: check against reality.** Put the 14 payment microservices, the 30 databases and the 22 teams on the map. If something does not fit, then the map or the systems are wrong.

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

Part of the L3 table for payments, filled in:

| L1 | L2 | L3 | Applications today | Owning team |
|---|---|---|---|---|
| Payments | Premium collection | Mandate (permission to take money) set-up | Commerce payment service; second payment service | Sandeep's team; Amit's team |
| Payments | Premium collection | Collection retries and dunning | Commerce payment service; LedgerOne | Sandeep's team |
| Payments | Payouts and refunds | Claim settlement payout | ClaimFlow; LedgerOne | Claims team |
| Payments | Merchant payments | Card acceptance for SMEs | Second payment service | Amit's team |

The first row is the duplication, now in a form that a CFO can read.

**What great candidates add:**
- **Rule of thumb:** L1 fits on one slide and L2 on one page. L3 exists only in the areas where you are making decisions now.
- Keep **one owner** for the map (EA) and one **business owner** for each L1 capability.
- Keep it where people already look. Use an EA tool such as SAP LeanIX or Ardoq if you have one (features differ, so check the current docs). If not, use a file with version history and a Power BI view.

**Red flags:**
- Building it alone from the organisation chart.
- Going to L4 or L5 everywhere: months of work and no decisions.
- A map with no applications, teams or spend linked to it. It cannot answer any question.

**Interviewer / CTO follow-up:** *Your L1 has 25 boxes. Is that a problem?*

**Answer:** Probably. With 25, I am mixing levels, or naming departments or products as capabilities. I combine them until there are 8–12. The test: can Rajesh read it in under a minute and recognise his business?

**Interviewer / CTO follow-up:** *How do you keep it current?*

**Answer:** I link it to things that already happen.

- A new service must say which capability it serves in the service catalogue (a required field in the paved-road template).
- Quarterly planning uses the map to label investments.
- Cost labels (tags) include a capability tag.

If planning and the bill do not use the map, it goes out of date within a quarter.

**Interviewer / CTO follow-up:** *Nisha asks where data fits on a capability map.*

**Answer:** In two ways. "Data and insight" is an L1 capability of its own. And every capability has **data objects** that it owns or uses: Premium collection owns mandates and payment records. Linking data ownership to capabilities is how I will later name data owners in Purview (Microsoft's data governance tool). See [Chapter 8](#ea-data-ai).

---

### Q9. What is capability heatmapping, and how would you use it?

> **The idea:** Colour turns a list into a picture of where the trouble is. It is most useful when importance and performance disagree.

**Short answer:** A heatmap colours each capability on the map by one or more measures, such as **strategic importance**, **current performance**, **spend** or **risk**. Leaders can then see quickly where to invest, fix or cut. The differences are the useful part: high importance with poor performance is where the money should go.

**Full answer:**

At NexaCorp, I would score each L2 capability on four measures, from 1 to 5, in a workshop with Vikram, Divya and Seema:

| L2 capability | Strategic importance | Current performance | Spend (illustrative, £K a month) | Risk | Signal |
|---|---|---|---|---|---|
| Premium collection | 5 | 2 | 58 | 4 | **Invest and merge** |
| Merchant payments | 4 | 3 | 41 | 4 | Fix PCI scope |
| Claims assessment | 4 | 3 | 22 | 2 | Keep, modernise later |
| Notifications | 2 | 3 | 19 | 2 | **Spending too much: buy, do not build** |
| Regulatory reporting | 3 | 2 | 9 | 5 | **High-risk area** |
| Analytics | 3 | 3 | 47 | 3 | Check the value for the money |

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

Read the chart in the order a senior leader would:

1. **Top-left (invest):** Premium collection. It matters most and works worst, partly because two services share the work.
2. **Bottom-right (spending too much):** Notifications. Average performance and low strategic value, and two teams want to build their own engine. The right talk is "buy NotifyHub or use a shared service", not build.
3. **Risk layer:** Regulatory reporting scores 5 on risk. It goes on Sanjay's list, whatever the other scores are.

**What great candidates add:**
- Scores are **opinions written down**. The value is the talk they start, so record who scored and why.
- Use **at most two or three measures** in one view. A heatmap with seven colours means nothing.
- You can only show spend on a heatmap if you can divide cost between capabilities, and this needs tags. This is where EA and FinOps meet. See [Chapter 6](#ea-finops). For the same idea at service level, see [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

**Red flags:**
- Colouring the whole map red to make a point.
- Scoring alone, so nobody trusts the result.
- Making a heatmap without an action for each problem area.

**Interviewer / CTO follow-up:** *Seema says your spend numbers are guesses. Are they?*

**Answer:** At first, partly. Be honest: "About 60% of spend comes from tags. The rest is divided by a written rule, and I have marked it." Then show the plan to tag more. A marked estimate that gets better every month is more useful than waiting a year for perfect data.

**Interviewer / CTO follow-up:** *Two VPs score the same capability very differently. What do you do?*

**Answer:** Be glad. I have found a real disagreement. I ask each one for the evidence behind the score (incidents, customer complaints, lead time, cost). Often they are scoring different L3s inside the same L2. Then I split the capability, or record both views and take it to Vikram with a recommendation.

---

### Q10. What is a value stream, and how is it different from a capability map?

> **The idea:** A map shows what the business can do. A stream shows the order in which that work reaches a customer.

**Short answer:** A **value stream** is the chain of stages, from start to end, that gives value to a customer or stakeholder. Examples are "Quote to cash" or "Claim to settlement". A capability map shows *what* the business can do, as a stable structure.

A value stream shows *how value moves* across those capabilities, in order. Use them together: the value stream shows where things are slow, and the capability map shows which ability is weak.

**Full answer:**

NexaCorp's most important value stream for small business customers is **"Business owner wants cover → is paying and protected"**:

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

Now add measures to each stage. In month 1, you would find:

| Stage | Median time (illustrative) | Drop-off (people who leave) | Capability behind it | Finding |
|---|---|---|---|---|
| Quote | 6 minutes | 22% | Pricing | Acceptable |
| Bind (start the policy) | 2 minutes | 4% | Policy issuance | Fine |
| **Pay** | **2 days** | **18%** | Premium collection | Mandate set-up goes through two services, depending on the partner channel |
| Protected | 1 hour | 0% | Notifications | Fine |

This one row turns a vague architecture problem into a business case. For example, of 100 owners who reach the payment step, 18 leave, although they have already said yes. Two payment services are not only untidy. Because of them, NexaCorp loses customers between "yes" and "paid". Rajesh understands that sentence.

**What great candidates add:**
- Name value streams from the **customer's point of view**, with a clear trigger (start) and a clear value at the end.
- They are the right place to measure **flow**: lead time, waiting time, drop-off. Capability maps are the right place to measure **investment**.
- Value streams help you choose **team boundaries**: stream-aligned teams fit well with value stream stages. See Q11.

**Red flags:**
- Drawing a detailed process map with swimlanes (rows for each role) and calling it a value stream.
- Naming stages after systems ("LedgerOne step").
- No measures on the stages.

**Interviewer / CTO follow-up:** *Is a value stream the same as a value stream map from lean manufacturing?*

**Answer:** Related, but not the same. Lean **value stream mapping** looks at one flow in detail, with work times, waiting times and waste. Business architecture **value streams** are higher-level, stable stages that you use to plan.

In practice, I use the high-level stream to find the problem stage (Pay). Then I make a lean-style map of that stage to find the waste.

**Interviewer / CTO follow-up:** *How many value streams should NexaCorp model?*

**Answer:** Start with three to five that matter most for revenue and risk: "Cover to paid", "Claim to settlement", "Partner to live", "Renewal" and maybe "Regulatory report". Model more only when a decision needs it.

---

### Q11. Explain Conway's law and how Team Topologies uses it.

> **The idea:** Systems tend to look like the teams that build them. So you can shape the teams to get the design you want.

**Short answer:** **Conway's law** (Melvin Conway, 1968) says that a system's design tends to copy the way the organisation that builds it communicates. **Team Topologies** (by Skelton and Pais) turns this into a design tool: choose the shape of teams on purpose, so that you get the architecture you want.

This is called the **inverse Conway manoeuvre** (using the law the other way round). It defines four team types (stream-aligned, enabling, complicated-subsystem, platform) and three interaction modes (ways teams work together: collaboration, X-as-a-Service, facilitating).

**Full answer:**

NexaCorp is a very clear example of Conway's law. Two teams that rarely talked each built a payment service. The fourteen payment microservices match the way people, team changes and contractors passed through this area over three years. The code is a record of the old organisation chart.

> 🔗 **Deep dive:** for Conway's law at the level of services, see [Services · Ch 2 · Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart). It uses SwiftBite's teams and dividing lines.

The Team Topologies words, used on NexaCorp's future design:

| Team type | Job | NexaCorp example |
|---|---|---|
| **Stream-aligned** | Owns a stream of changes for a customer or value stream, from start to end | "SME onboarding", "Claims", "Partner channel" |
| **Platform** | Gives internal services, so stream teams can move fast with less to keep in their heads | Ritu's platform team: landing zones, paved road, CI/CD (automatic build and release) |
| **Complicated-subsystem** | Owns a part that needs deep expert knowledge | Pricing and risk models. The payments core |
| **Enabling** | Helps other teams learn a skill, then steps away | An architecture and FinOps enabling team, including you |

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

The inverse Conway move at NexaCorp: I would suggest **one** payments team (complicated-subsystem, owning the single payment capability). It offers payments **as a service** to the stream teams. Move Sandeep's and Amit's payment work into it.

The merge of the systems follows the change of teams. If you only merged the code, the two teams would slowly move apart again.

**What great candidates add:**
- **Cognitive load** (how much a team must keep in mind) is the key idea in Team Topologies. If a team owns too much, quality and speed fall. Fourteen services across two teams was too much for both.
- Interaction modes should be **chosen, with an end date**. Collaboration that never ends is a warning sign: the boundary is wrong.
- EA and Team Topologies meet at the capability map: stable capabilities make good team boundaries. See [Chapter 10](#ea-leading-influence) for the people side.

**Red flags:**
- Treating Conway's law as a joke, not as a force that shapes design.
- Redrawing services without changing teams, or changing teams without changing who owns the code.
- Calling every central team a "platform team", including an operations team that works through tickets.

**Interviewer / CTO follow-up:** *Amit's team loses its payment service in your plan. How do you handle that?*

**Answer:** Carefully and early.

- I talk to Amit before any slide goes to Vikram.
- I explain the capability reasons.
- I involve his engineers in designing the merged service.
- I give his team a clear new mission (merchant onboarding did not get enough attention).
- I make sure that nobody's career story is "their thing got killed".

Team changes fail because of people, not diagrams. See [Chapter 10](#ea-leading-influence).

**Interviewer / CTO follow-up:** *Where do architects sit in Team Topologies?*

**Answer:** Mostly in an **enabling** role: they help teams make good decisions and then step back. Some architects join a stream team or complicated-subsystem team for a while during a big change. They should not be a separate approval layer that every team must wait for.

That would be a fifth team type, and the book does not recommend it.

**Interviewer / CTO follow-up:** *How would you measure whether the new team shape is working?*

**Answer:** I use flow measures for the affected teams: the DORA metrics (deployment frequency, change lead time, change fail rate, failed-deployment recovery time). I also count how many dependencies on other teams block a typical change.

The shape is right if the payments team's lead time falls and stream teams stop waiting for it. I check every quarter and adjust.

---

## Decision records and RFC culture

### Q12. What is an ADR, and what deserves one?

> **The idea:** Write down choices that someone will question later or that are costly to undo. Keep the note short.

**Short answer:** An **architecture decision record** is a short document that records one important decision: the situation, the decision and the results. Michael Nygard's 2011 format is Title, Status, Context, Decision, Consequences. A decision needs an ADR when it is **costly to undo, affects more than one team, or people will question it later**.

**Full answer:**

In month 2 at NexaCorp, a new employee opened the Cosmos DB vs Azure SQL debate again, for the third time. Nobody remembered why the team had chosen Azure SQL, because the decision was made in a Teams chat that had moved out of sight.

Senior engineers spent two days arguing it again. An ADR would have ended the talk in five minutes.

This is that ADR, written properly:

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

A quick test for what needs an ADR:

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

Here are typical decisions that need an ADR. They are the choice of database or message broker, how systems are connected, and build or buy. They are also how identity (sign-in) works, where data must be stored (data residency), and breaking a principle.

These do not need an ADR: a new library version, a rule for variable names, a change inside the code that nobody outside sees.

> 🔗 **Deep dive:** a full example of a decision record for choosing a message broker is in [Messaging · Ch 7 · The decision record](#messaging-choosing/h-the-decision-record).

**What great candidates add:**
- ADRs are kept **next to the code** (a `docs/adr` folder), or in a central code repository for decisions that affect the whole company. They are reviewed as pull requests.
- **MADR** is a fuller form that lists the options considered and the reasons that drove the decision. It is useful for disputed decisions.
- The most valuable part is **Consequences**, especially the bad ones and the "revisit if" condition.

**Red flags:**
- ADRs written afterwards to defend a decision already made, with no options.
- 20-page ADRs. That is a design document.
- No idea where ADRs are kept or how anyone finds them.

**Interviewer / CTO follow-up:** *Who writes the ADR, the architect or the team?*

**Answer:** The team that lives with the result writes it, usually the tech lead. The architect coaches, reviews and checks that company-level options were considered. If architects write every ADR, teams stop owning their decisions. Then the architect becomes the bottleneck, like the last EA team.

**Interviewer / CTO follow-up:** *How do you get 22 teams to actually write ADRs?*

**Answer:** Make it easy and make it matter.

- Add a template to the paved-road code repository.
- Add an "ADR link" field to the pull request template, for anything that touches shared capabilities.
- **Quote ADRs in public:** when someone asks "why Azure SQL?", reply with the link.
- Praise a good ADR at the meeting of all engineers.

Within a quarter, "is there an ADR?" becomes the team's question, not mine.

---

### Q13. Walk me through ADR statuses. How does superseding work?

> **The idea:** A decision has a life. When it changes, you write a new record instead of rewriting history.

**Short answer:** An ADR moves from **Proposed** to **Accepted** (or it is rejected). Later it may become **Deprecated** (no longer used) or **Superseded** (replaced by a newer ADR). You never change the main content of an accepted decision. You write a new ADR and link both ways. You only add to the history.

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

The rules I would set at NexaCorp:

| Status | Meaning | What you can change |
|---|---|---|
| **Proposed** | Open for comments, usually as a pull request | Anything |
| **Accepted** | The decision is in force. Teams build on it | Spelling mistakes and links only |
| **Rejected** | Considered and refused. Kept so that nobody suggests it again without knowing | Nothing |
| **Deprecated** | No longer applies (the system was switched off) | Add a note that says why |
| **Superseded** | Replaced by ADR-nnn | Add "Superseded by ADR-nnn" |

A NexaCorp example. In year 2, NexaCorp grows into a second EU region and needs active-active writes (both regions accept writes) for payments. ADR-014 (Azure SQL, writes in one region) had a "revisit if" condition for exactly this.

"ADR-014 isn't true any more," says a new engineer. "I'll just correct it."

"It was true on the day we wrote it," says the payments tech lead. "Write a new one. Then the next person sees both."

The team writes **ADR-041 · Multi-region payments ledger**, which replaces ADR-014. ADR-014 gets one new line, "Superseded by ADR-041", and keeps all its first text. A new employee who reads both sees the whole story: why Azure SQL was right then, and why that changed.

> 🔗 **Deep dive:** some choices about data in several regions would lead to an ADR like ADR-041. To read about them, see [System Design · Ch 11 · Choosing a multi-region data shape](#sd-multi-region/h-choosing-a-multi-region-data-shape).

**What great candidates add:**
- **Rejected** ADRs are as valuable as accepted ones. They stop the same argument a third time.
- Keep a simple **index** (a generated table or a GitHub Projects view) with status, date, owner and capability.
- Replacing an ADR shows a healthy practice, not a failure. Decisions *should* change when the situation changes.

**Red flags:**
- Editing an accepted ADR directly, so the history is lost.
- No "rejected" status, so the same bad idea keeps coming back.
- Status fields that nobody updates, so half the log says "Proposed" for ever.

**Interviewer / CTO follow-up:** *How long should an ADR stay in "Proposed"?*

**Answer:** Set a normal time for a decision, for example **five working days**, written into the process. If nobody objects with a reason in that time, the owner can accept it. Big ADRs that cut across many teams may go to the review meeting, but with the same clock.

Reviews with no end were part of NexaCorp's 9-week queue.

**Interviewer / CTO follow-up:** *A team ignores an accepted ADR. What now?*

**Answer:** First find out why. Often the situation in the ADR has changed and nobody wrote the new ADR. Then help them write it.

If they just ignored it, ask if the decision should be enforced automatically (a policy or a pipeline check). If it cannot be automatic, the next step is a talk with their engineering manager, not blame in public.

---

### Q14. What's the difference between an RFC and an ADR? When would you use each?

> **The idea:** One asks for opinions before a choice. The other records the choice after it is made.

**Short answer:** An **RFC** (request for comments) is a *proposal* that asks for input before a decision. It is usually longer and explores ideas. An **ADR** is the short *record* of the decision after it is made.

A big change often starts as an RFC and ends as one or more ADRs. Small decisions skip the RFC and go straight to an ADR.

**Full answer:**

| | RFC | ADR |
|---|---|---|
| **Purpose** | Explore a problem and options. Collect input | Record a decision and its results |
| **Timing** | Before the decision | When the decision is made |
| **Length** | 3–10 pages | 1–2 pages |
| **Audience** | Everyone affected, often the whole company | Future readers, new employees, auditors |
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

Why I would introduce RFCs at NexaCorp: the payment merge affected four teams, finance and the CISO. If we had started with an ADR, it would have looked like a secret decision. The RFC gave Sandeep, Amit and Sanjay a place to shape it. That is why the decision lasted.

**What great candidates add:**
- RFCs work best with a **clear owner, a deadline and a named decider**. Without these, the debate never ends.
- Use the tools that teams already use: GitHub Discussions or pull requests for RFCs, a `docs/adr` folder for ADRs, a GitHub Projects board to follow both.
- The template library has both templates. See [the template library](#ea-templates) and [Chapter 3](#ea-adr-rfc).

**Red flags:**
- "RFCs are for open-source projects, not companies."
- RFCs with no decider, so the loudest person wins.
- Asking for an RFC for every ADR. That is bureaucracy (too much process).

**Interviewer / CTO follow-up:** *Divya says RFCs slow everything down. Is she right?*

**Answer:** She is right if RFCs are required for small things, or if they have no deadline. Fix both. Use RFCs only for changes that affect three or more teams or touch a shared capability, with 10 working days for comments and a named decider.

Then show her that the payment RFC took three weeks, while the earlier "informal" debate on the same subject had run for six months.

**Interviewer / CTO follow-up:** *What if an RFC gets no comments at all?*

**Answer:** Silence usually means that people did not see it, or did not think it affected them. It does not mean that they agree. Name the people whose systems are affected, ask each one a direct question, and mention it in that team's stand-up (short daily meeting).

If it really causes no disagreement, it probably needed only an ADR.

---

## Governance that unblocks

### Q15. How do you run an architecture review board that unblocks teams instead of blocking them?

> **The idea:** A board helps when it looks at few things and answers quickly. Everything routine should not need it.

**Short answer:** Make the ARB a **fast, advice-giving group for a small set of decisions with big effects**. Publish what it covers. Give a fixed, short reply time. Review in writing first. Automate everything routine. Measure how long it takes. If teams avoid it, it is failing. If teams *ask* for it, it is working.

**Full answer:**

The old NexaCorp ARB had a 9-week queue, reviewed everything and met once a month. Teams went around it. This is how shadow IT and the second payment service happened. This is the new design I would show Vikram:

| Old ARB | New review forum |
|---|---|
| Every change reviewed | Only changes that match published triggers (conditions) |
| Monthly meeting | A 45-minute slot every week. Written review is the normal way |
| 40-page submission | The RFC or ADR that the team already wrote |
| Approve or reject | Give advice. Decide only in the listed cases |
| 9-week queue | Answer within 5 working days, or it is approved |
| Architects only | Architects plus senior engineers like Arjun, who take turns |

The triggers for the forum, published on one page:

- a new shared capability, or a second copy of an existing one;
- anything that comes into PCI scope, or uses special-category personal data (very sensitive data, such as health);
- a new database engine, message broker or front-end framework that is not in the radar's "Adopt" ring;
- a supplier contract above an illustrative £100K a year;
- breaking a principle.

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

How one team saw it, before and after:

```mermaid
journey
  title Amit's team takes a new design to review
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

> 🔗 **Deep dive:** for a principal-level answer on running decisions across many teams, see [Services · Interview, principal · Q57 · architecture review boards](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards).

**What great candidates add:**
- Publish the forum's **numbers** every month: items reviewed, median reply time, share approved the first time.
- Let senior engineers take turns in the forum. This spreads judgement and grows future architects.
- Make **"yes, with conditions"** the normal answer. A "no" must come with another way.

**Red flags:**
- "Every production change goes through the ARB."
- An ARB where all members are architects who no longer do hands-on work.
- No promise about reply time.

**Interviewer / CTO follow-up:** *Divya calls the ARB a bottleneck in an exec meeting. How do you respond in the room?*

**Answer:** With data, and without defending myself. "Last quarter the forum reviewed 23 items. The median reply time was 4 days, and 19 were approved the first time. Which item slowed you down? Let's look at it together after this meeting." If there is a real problem, fix it in public.

If her teams are avoiding reviews that they should have, that is a separate, private talk. See [Chapter 10](#ea-leading-influence).

**Interviewer / CTO follow-up:** *Should the ARB have veto power?*

**Answer:** (A veto is the power to say no and stop something.) Only for a very short list. It has PCI and personal data risk, and building a second copy of a shared capability. Even then, a veto should be rare and go up to Vikram within a week.

For everything else, the forum advises and the team that owns the work decides. A forum that vetoes often has failed to shape decisions earlier.

**Interviewer / CTO follow-up:** *How do you know when to shut the ARB down?*

**Answer:** When automation and the paved road catch almost everything, and the forum often has nothing to discuss. Then I make it a monthly "interesting decisions" meeting for learning. Reaching this point is success.

---

### Q16. Compare centralised, federated and decentralised architecture governance. Which would you choose?

> **The idea:** The question is who gets to decide what. More central control gives consistency and costs speed.

**Short answer:**

- **Centralised** means a central team makes and approves most decisions. It is consistent but slow.
- **Decentralised** means teams decide everything. It is fast but everything goes different ways.
- **Federated** means the centre sets a few company-wide standards and guardrails. Everything else goes to domain architects (architects for one business area) and teams.

For a regulated company the size of NexaCorp, federated is almost always the right answer.

**Full answer:**

| Model | How it works | Strengths | Weaknesses | Fits |
|---|---|---|---|---|
| **Centralised** | A central EA team owns standards and approves designs | Consistency, compliance | Bottleneck, ivory tower, shadow IT | Small, highly regulated places with little change |
| **Federated** | The central team sets principles, guardrails and shared platforms. Domain architects decide inside them | A balance of speed and consistency | Needs strong domain architects and clear boundaries | Medium to large product companies, fast-growing regulated companies |
| **Decentralised** | Teams decide. Architecture is a community of practice | Speed, ownership | Duplication, too many tools, gaps in compliance | Very new start-ups, very experienced engineering cultures |

This is NexaCorp's history:

1. It was decentralised in the start-up years. This gave 30 databases and five front-end frameworks.
2. Then it went too far the other way, to centralised (the 9-week queue).
3. Teams went around the queue.

Shadow IT is what decentralised governance looks like when the official model is centralised. For example, a team pays for a small tool with a company card, because the official way takes nine weeks.

"But we're federated now," says Vikram. "It's on the slide."

"What may a team decide without asking you?" asks the candidate.

Vikram opens his mouth, and closes it again. "Good question," he says.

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

The federated design I would suggest:

- You and two enterprise architects own the principles, the radar, the capability map and the forum.
- Three **domain architects** (senior engineers like Arjun, part-time) sit inside the value streams.
- Ritu's platform team turns guardrails into code.
- Teams decide inside these limits and record ADRs.

> 🔗 **Deep dive:** for federated governance of APIs and events across many teams, see [Services · Interview, principal · Q55 · governing APIs and events without becoming a bottleneck](#services-interview-principal/h-q55-how-do-you-govern-apis-and-events-across-40-teams-without-becoming-a-bottleneck).

**What great candidates add:**
- The model should be **clear and written down**: a one-page table of decision rights that says who decides what.
- The **strength of governance changes with risk**. Systems in PCI scope get more central control than an internal dashboard.
- A good test is "**what decision would a team need permission for?**" If the honest answer is "most of them", you are centralised, whatever the slides say.

**Red flags:**
- "Federated" with no explanation of who decides what.
- Choosing a model without thinking about company size, regulation or maturity (experience level).
- Believing that the model on the organisation chart is the real one.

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

**Answer:** Then the enterprise architects act as domain architects for a while, and I invest in growing them. We work on decisions together. They take turns in the review forum, and I mentor them openly. Arjun's path from senior engineer to domain architect is exactly this.

If I cannot yet staff a federated model, it is a goal, not how we work today.

---

### Q17. What's the difference between guardrails and gates? Give examples.

> **The idea:** One makes you stop and wait for a person. The other lets you keep moving inside safe limits.

**Short answer:** A **gate** stops work until someone approves it (a review meeting, an approval form). A **guardrail** lets work continue but keeps it within safe limits automatically (a policy that blocks public storage, a pipeline check, a default template).

Guardrails work for any number of teams. Gates do not. Use gates only for rare, high-risk decisions that cannot be undone.

**Full answer:**

In month 6, a NexaCorp storage account (cloud file storage) was found open to the public. The checklist said "storage must be private". The reviewer ticked it, and a later change opened it. A gate checked it once. A guardrail would have checked it **all the time**. For example, a review on Tuesday can't see a change on Thursday.

| | Gate | Guardrail |
|---|---|---|
| When it acts | At one moment | All the time, or at every release |
| Who acts | A person | Code |
| Speed | Waits for people | Milliseconds to minutes |
| Works for 22 teams? | No | Yes |
| Typical form | Review meeting, approval | Azure Policy, pipeline check, template default |
| Best for | Rare, new, high-risk things that cannot be undone | Common rules that everyone understands |

Examples at NexaCorp:

| Rule | As a gate (old) | As a guardrail (new) |
|---|---|---|
| Storage must be private | Checklist item in a review | Azure Policy **deny** (block) on public network access for storage accounts |
| Resources must carry cost tags | "Remember to tag" in a wiki | Policy **modify** to copy tags from the resource group, **deny** on resource groups with no tags |
| Only approved regions | ARB approval | Policy **deny** outside UK South, UK West and the chosen EU regions |
| Diagnostic logs on | Manual check | Policy **deployIfNotExists** (add it if missing) to set up diagnostic settings |
| New vendor over the threshold | **Keep as a gate**: the forum and CTO decide | – |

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

> 🔗 **Deep dive:** for policy guardrails for services, with the Azure setup, see [Services · Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance). For the company-wide setup, with management groups and initiatives (sets of policies), see [Chapter 7](#ea-governance).

**What great candidates add:**
- Governing Azure subscriptions (billing and resource containers) for many teams is explained in [Services · Interview, principal · Q54](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down).
- Start new policies in **audit** mode (only report). Measure how much would break. Then move to **deny** with a date and a way to change.
- Every guardrail error message should say **how to fix it**, with a link.
- Use **exemptions** (approved exceptions) with end dates instead of making a policy weaker for everyone.

**Red flags:**
- "We'll have a review for every deployment."
- Turning on a deny policy on all subscriptions on day 1 with no audit period.
- Guardrails so strict that teams need an exemption for normal work. That only moves the gate.

**Interviewer / CTO follow-up:** *A deny policy breaks a team's release on a Friday. Who's at fault?*

**Answer:** The way it was introduced, which means me. A deny policy that surprises a team was introduced badly: no audit period, no warning, or no clear message on how to fix it. I give an exemption with an end date so the release can go.

Then I fix the process: announce policy changes early and run them in audit mode for at least two sprints.

**Interviewer / CTO follow-up:** *Sanjay wants a human sign-off for every PCI-scope change. Gate or guardrail?*

**Answer:** Both, in layers. Guardrails for the rules that can be automatic (network separation, encryption, logging, approved images). A light, fast human gate for changes that change the **scope** of the cardholder data environment (the systems that touch card data).

Those are rare, high-risk and hard to automate. So Sanjay signs off a few decisions a quarter instead of every release.

---

### Q18. What are architecture fitness functions, and how would you measure architecture health?

> **The idea:** A quality you care about should be checked with facts. An automatic check tells you when it slips.

**Short answer:** A **fitness function** is a fact-based check, automatic if possible, that a system still has a quality you care about. Examples: "no service calls the payments database directly", "p95 checkout latency under 400 ms" (95 of 100 checkouts are faster), "no new dependency on LedgerOne".

The idea comes from the book *Building Evolutionary Architectures* (Ford, Parsons and Kua). Measure architecture health with a few fitness functions plus delivery measures such as DORA.

**Full answer:**

Fitness functions turn principles and ADRs into tests. A set for NexaCorp:

| Characteristic | Fitness function | Where it runs | Source decision |
|---|---|---|---|
| Payments has one owner | No service outside the payments team writes to the payments database schema | Architecture test in CI (the automatic build) plus database permissions | ADR-022 |
| Modularity (clean separate parts) | No new code dependency from one domain module into the inside of another | Architecture tests in the build | Principle P5 |
| Old system getting smaller | The number of calls to LedgerOne goes down every month | Azure Monitor query, dashboard | Modernisation roadmap |
| Cost efficiency | Cost per payment transaction within budget | FinOps hub report | FinOps target |
| Security | No public storage accounts, Defender for Cloud secure score above target | Azure Policy, Defender for Cloud | Principle P2 |
| Performance | p95 latency for "take payment" under target | Load test in the pipeline, SLO (service level target) alert | Payments SLO |

> 🔗 **Deep dive:** for tests in the code that protect module boundaries, see [Services · Ch 2 · Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests).

This is the architecture health scorecard you would show Vikram every quarter:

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

Keep it to **ten measures or fewer**, each with a trend arrow and an owner. DORA's research (dora.dev, and the book *Accelerate* by Forsgren, Humble and Kim) links these delivery measures to how well organisations perform.

This gives you a believable way to connect architecture to results. Recent DORA reports also discuss a rework-rate measure. Check the current report before you quote it.

**What great candidates add:**
- Fitness functions can be **atomic** (one check) or **holistic** (a whole-system test such as a load test). They can be **triggered** (run in CI) or **continuous** (running in production).
- Every fitness function should link back to a principle or ADR. If it does not, ask why you are measuring it.
- **Trends matter more than single values.** "Legacy calls down 30% this quarter" is more useful than any single number.

**Red flags:**
- Measuring architecture by documents produced or reviews held.
- Fitness functions that nobody runs, or that always fail and are ignored.
- Using DORA metrics to rank teams against each other. People then cheat the numbers.

**Interviewer / CTO follow-up:** *Give me one fitness function you'd add in week 1.*

**Answer:** The tag coverage check: "percentage of Azure spend carrying a valid capability and owner tag". It is cheap (a Cost Management query), Seema can see it, and it makes every later talk about cost per capability possible. The target is 90% by month 3.

**Interviewer / CTO follow-up:** *A fitness function has been red for six weeks and nobody cares. What does that tell you?*

**Answer:** Either it measures something that does not matter, or nobody who owns it has time to fix it. I ask the owning team. If it does not matter, I delete it and replace the ADR behind it.

If it does matter, the fix goes into next quarter's plan with a named owner. A check that is always red teaches everyone to ignore checks.

**Interviewer / CTO follow-up:** *How would you report architecture health to the board, which doesn't care about coupling?*

**Answer:** (Coupling means how much parts depend on each other.) Turn every measure into speed, cost or risk. "We release payment changes in 2 days instead of 3 weeks." "Cost per transaction is down 18% (illustrative)." "No public data stores for two quarters."

The scorecard stays technical inside engineering. The board sees three sentences. See [Chapter 9](#ea-exec-communication).

---

## Where to go next

| If you want to… | Go to |
|---|---|
| Practise FinOps, build or buy, strategy and modernisation | [Tier 2](#ea-interview-tier2) |
| Practise cases with senior leaders at CTO level | [Tier 3](#ea-interview-tier3) |
| Revise every method on one page | [The cheat sheet](#ea-cheatsheet) |
| Copy the ADR, RFC, principle and ARB templates | [The template library](#ea-templates) |
| Read the full chapters behind these answers | [Chapter 1](#ea-what-is), [Chapter 2](#ea-capabilities), [Chapter 3](#ea-adr-rfc), [Chapter 7](#ea-governance) |

> **Mini-challenge:** without scrolling up, name the four parts of a TOGAF principle, the four Team Topologies team types and the five ADR statuses used on this page.

<details><summary>Answer</summary>

- Principle: name, statement, rationale, implications.
- Team types: stream-aligned, enabling, complicated-subsystem, platform.
- ADR statuses on this page: Proposed, Accepted, Rejected, Deprecated, Superseded. (Nygard's basic set is Proposed, Accepted, Deprecated and Superseded. Rejected is a common addition.)

</details>

## Summary

- Enterprise architecture helps a company make better technology choices.
- Keep TOGAF's thinking tools and shrink the heavy documents.
- A capability is what the business does; a value stream shows how value moves.
- Record important decisions, and discuss big ones before you choose.
- Prefer automatic guardrails, and keep gates for rare, risky choices.

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022): ADM, BDAT domains, format of architecture principles.
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Melvin E. Conway, "How Do Committees Invent?" (*Datamation*, 1968).
- Michael Nygard, "Documenting Architecture Decisions" (2011), and the ADR community resources at adr.github.io, including MADR.
- Neal Ford, Rebecca Parsons and Patrick Kua, *Building Evolutionary Architectures* (O'Reilly).
- DORA research programme (dora.dev) and Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018).
- Microsoft Learn: Azure Policy (effects, initiatives, exemptions), Cloud Adoption Framework governance guidance, Microsoft Defender for Cloud.
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022), and Will Larson, *Staff Engineer* (2021), on decision-making and influence.
