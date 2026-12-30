---
title: The template library: ADR, RFC, scorecards, memos and more
track: Enterprise Architecture
date: 2026-12-02
summary: Twenty-six templates to copy for the enterprise architect's year, from ADRs and RFCs to cost models, FinOps reviews, executive memos and a 30-60-90 plan. Each has a blank version, a short NexaCorp example and a link to the chapter that explains it.
---

It's 17:40. A team lead has an empty page, a meeting tomorrow at nine, and one word on the screen: "Decision". With this page, you don't begin with an empty page again. You take one of 26 templates, look at a filled example, cut what you don't need, and start with the hardest part.

## Learning objectives

After reading this page, you'll be able to:

- Choose the right template for a task.
- Fill in the hardest section first.
- Link documents instead of copying facts.
- Plan when each template is used during the year.

## In short

This page is the course's `templates/` folder. Each template appears twice:

- a **blank version** you can copy straight into a repo (code storage), a wiki or a document;
- a **short filled example** from NexaCorp, so you can see what a good one looks like.

Each one has a one-line **when to use** and a link to the chapter that explains the reasons. The templates are short on purpose. Sometimes a template takes longer to fill in than the decision takes to make. Then people skip it, fill it with false content, or both. For example, nobody needs four pages to choose the name of a folder.

| # | Template | Use it when | Chapter |
|---|---|---|---|
| 1 | ADR (Nygard) | Recording one decision that someone might reverse | [Ch 3](#ea-adr-rfc) |
| 2 | ADR (MADR) | Recording a decision with several serious options | [Ch 3](#ea-adr-rfc) |
| 3 | RFC | Proposing a decision that is hard to undo and affects several teams | [Ch 3](#ea-adr-rfc) |
| 4 | ARB request and decision record | Asking the review board for advice or a decision | [Ch 3](#ea-adr-rfc) |
| 5 | Architecture principle card | Writing a principle teams can apply without you | [Ch 1](#ea-what-is) |
| 6 | Capability map (L1–L3) | Showing what the business does, separate from systems | [Ch 2](#ea-capabilities) |
| 7 | Application portfolio and TIME | Deciding which applications to keep as they are, invest in, move or remove | [Ch 2](#ea-capabilities) |
| 8 | Build vs buy weighted scorecard | Choosing between building, buying and open source | [Ch 4](#ea-build-buy) |
| 9 | TCO model (3–5 years) | Comparing the full cost of options over time | [Ch 4](#ea-build-buy) |
| 10 | Vendor exit plan | Signing with any vendor you depend on | [Ch 4](#ea-build-buy) |
| 11 | Tech radar entry | Placing one technology in Adopt, Trial, Assess or Hold | [Ch 5](#ea-tech-strategy) |
| 12 | Tech radar review | The quarterly radar meeting | [Ch 5](#ea-tech-strategy) |
| 13 | Quarterly roadmap one-pager | Showing leaders what changes this quarter and why | [Ch 5](#ea-tech-strategy) |
| 14 | Modernisation wave plan | Putting a long migration (move) into ordered steps | [Ch 5](#ea-tech-strategy) |
| 15 | FinOps monthly review | The monthly talk about cloud cost | [Ch 6](#ea-finops) |
| 16 | Unit-economics sheet | Turning the bill into cost for each customer result | [Ch 6](#ea-finops) |
| 17 | Cost-allocation tagging standard | Giving every pound of cost an owner | [Ch 6](#ea-finops) |
| 18 | Governance policy request | Asking for a new safety rule or an exception | [Ch 7](#ea-governance) |
| 19 | Tech-debt register | Tracking debt with its ongoing cost, not only its existence | [Ch 7](#ea-governance) |
| 20 | Risk register entry | Recording one risk with an owner and a response | [Ch 7](#ea-governance), [Ch 8](#ea-data), [Ch 9](#ea-ai) |
| 21 | Architecture review checklist | Reviewing a design in 30 minutes | [Ch 3](#ea-adr-rfc), [Ch 7](#ea-governance) |
| 22 | One-page executive memo | Asking an executive for a decision | [Ch 10](#ea-exec-communication) |
| 23 | Six-page narrative outline | Making a strategic case that needs depth | [Ch 10](#ea-exec-communication) |
| 24 | Stakeholder map | Planning who to persuade, and how | [Ch 11](#ea-leading-influence) |
| 25 | Mentoring plan, senior to architect | Developing the next architect on purpose | [Ch 11](#ea-leading-influence) |
| 26 | 30-60-90 plan | Starting a new architecture or leadership role | [Ch 1](#ea-what-is), [Ch 11](#ea-leading-influence) |

## How to use these templates

A good template is short. A good user makes it shorter.

> [!TIP]
> Delete sections you don't need. Each template shows the most you might write, not the least.

### Five rules before you copy anything

1. **Delete sections you do not need.** Each template shows the most you might write, not the least. If a section would say "N/A" (not applicable), remove it.
2. **Fill the hardest section first.** For an ADR that is Consequences. For a TCO it is the exit cost. For a memo it is the one-sentence request. If you cannot fill it, you are not ready to write the rest.
3. **Keep templates in the repo**, with version history, next to the work they control. Change a template through a pull request (a reviewed change), like any other standard.
4. **Link, do not copy.** An RFC links to the scorecard and TCO. The ADR links to the RFC. The roadmap links to the ADRs. One fact lives in one place.
5. **Measure use, not obedience.** If nobody uses a template, the template is wrong, not the teams.

"Section 7 asks about risks, and we only change the colour of a button," says Amit. "What do I write there?"

"Nothing," you say. "Delete the section."

"Am I allowed to?"

"It's rule number one."

> **Ivory tower alert:** A set of templates becomes an ivory tower when a checklist forces people to use it. People should use it because it saves time. A team may produce a good decision in a different shape. Then accept the decision, and ask what they would change in the template.

### How the templates flow through a decision

Most templates do not work alone. They are stops on one journey. It starts with "someone has an idea". It ends with "we have delivered it, and we are watching what it costs".

```mermaid
flowchart TD
    IDEA["An idea or a problem"]
    PRIN["Principle cards<br/>does it fit"]
    RFC["RFC<br/>options and debate"]
    SCORE["Scorecard and TCO<br/>evidence"]
    ARB["ARB request<br/>advice or decision"]
    ADR["ADR<br/>the record"]
    ROAD["Roadmap and wave plan<br/>when"]
    WORK["Work items<br/>delivery"]
    RUN["FinOps review<br/>debt and risk registers"]
    MEMO["Executive memo<br/>if money or risk is big"]
    IDEA --> PRIN --> RFC
    RFC --> SCORE --> ARB
    ARB --> ADR --> ROAD --> WORK --> RUN
    SCORE -.-> MEMO -.-> ARB
    RUN -.->|"assumptions change"| RFC
```

The dotted line at the bottom matters most. The FinOps review may show costs at three times the TCO estimate. The risk register may show a new law. For example, NexaCorp sends three times as many messages as planned, and the bought tool gets as expensive as a home-made one. That is the signal to look at the ADR again. You write a new ADR that replaces the old one.

### The year's cadence

```mermaid
timeline
    title When each template is used across a year
    Every week : ARB requests and office hours : ADRs and RFCs as decisions arise
    Every month : FinOps monthly review : Unit-economics sheet : Tech-debt register top 10
    Every quarter : Tech radar review : Quarterly roadmap one-pager : Risk register review : Capability heatmap refresh
    Every half year : Application portfolio TIME review : ARB charter review : Vendor exit plan test
    Every year : Six-page strategy narrative : Five-year TCO refresh : Principles review
```

```mermaid
mindmap
  root((Template library))
    Decide
      ADR Nygard
      ADR MADR
      RFC
      ARB request
      Review checklist
    Shape strategy
      Principle card
      Capability map
      TIME portfolio
      Tech radar
      Roadmap
      Wave plan
    Spend wisely
      Build vs buy
      TCO
      Vendor exit
      FinOps review
      Unit economics
      Tagging standard
    Govern
      Policy request
      Debt register
      Risk register
    Lead
      Executive memo
      Six-page narrative
      Stakeholder map
      Mentoring plan
      30 60 90 plan
```

## Decision records

A decision that nobody wrote down gets made again, usually in a longer meeting.

### 1. ADR (Nygard)

**When to use:** one decision that matters to the system design and that someone might reasonably reverse. Explained in [Chapter 3](#ea-adr-rfc).

```markdown
# ADR-NNNN: [Short noun phrase describing the decision]

- Status: Proposed | Accepted | Rejected | Deprecated | Superseded by ADR-NNNN
- Date: [when the status last changed]
- Deciders: [names and roles]

## Context
[The forces at play, written as facts at the time: requirements, constraints,
volumes, skills, deadlines. Neutral. No recommendation yet.]

## Decision
We will [decision in active voice].

## Consequences
[What becomes easier, what becomes harder, what we accept, what follow-up
work this creates. Include at least one honest negative.]
```

**NexaCorp example:**

```markdown
# ADR-0002: Use Azure Container Apps for new stateless services

- Status: Accepted
- Date: Month 2, week 3
- Deciders: Ritu (Head of Platform Engineering)

## Context
New services land on 4 different compute platforms. 3 teams run their own
AKS clusters with no shared upgrade plan. Most new services are stateless
HTTP APIs or queue consumers under 2 vCPU. The platform team has 6 people.

## Decision
We will deploy new stateless services to Azure Container Apps on the paved
road. AKS remains for workloads that need features Container Apps lacks,
via an ARB request.

## Consequences
Easier: one deployment template, scale to zero for dev, fewer clusters to
patch. Harder: less control over networking and node pools. We accept that
2 teams will need AKS exceptions. Follow-up: migration guide (Epic 4380).
```

### 2. ADR (MADR style)

**When to use:** a decision with more than one serious option, or one that affects more than one team. Explained in [Chapter 3](#ea-adr-rfc).

```markdown
# ADR-NNNN: [Title as a decision]

- Status: [Proposed | Accepted | Rejected | Deprecated | Superseded by ...]
- Date:
- Deciders:            (who decides)
- Consulted:           (whose advice was sought)
- Informed:            (who is told)
- Source RFC:          (if any)

## Context and problem statement
[2–4 sentences. End with the question being decided.]

## Decision drivers
- [driver 1, with weight if scored]
- [driver 2]

## Considered options
1. [option]
2. [option]
3. [option]

## Decision outcome
Chosen option: "[option]", because [justification tied to the drivers].

### Consequences
- Good: ...
- Bad: ...
- Neutral: ...

### Confirmation
[How we'll know the decision is being followed: a test, a policy, a metric,
a review question.]

## Pros and cons of the options
### [Option 1]
- Good, because ...
- Bad, because ...

## More information
[Links: RFC, scorecard, TCO, work items, related ADRs.]
```

**NexaCorp example** (shortened; the full version is ADR-0007 in [Chapter 3](#ea-adr-rfc)):

```markdown
# ADR-0007: Use Azure SQL Hyperscale for the policy ledger, not Cosmos DB

- Status: Accepted · Date: Month 2, week 4
- Deciders: Principal architect · Consulted: Platform, Data, CISO's office
- Source RFC: RFC-009

## Context and problem statement
The ledger needs multi-row transactions, audit reporting and 7-year
retention, and will outgrow its current tier in under two years.
Which store should hold it for the next five years?

## Decision drivers
Transactions 25% · Reporting 15% · Headroom 15% · Skills 15% ·
Cost 10% · Audit 10% · Reversibility 10%

## Considered options
Hyperscale 4.55 · Business Critical 4.15 · PostgreSQL 3.90 · Cosmos DB 2.65

## Decision outcome
Chosen: Hyperscale, because it keeps relational integrity and skills while
moving the storage ceiling past the 5-year forecast.

### Consequences
Bad: no multi-region writes; accepted. Supersede if that changes.

### Confirmation
Azure Policy audits the ledger's SKU.
```

### 3. RFC

**When to use:** a decision that is hard to undo and affects several teams, before you decide it. Explained in [Chapter 3](#ea-adr-rfc).

```markdown
# RFC-NNN: [Title]

| Field          | Value                                   |
|----------------|-----------------------------------------|
| Driver         |                                         |
| Approver       | (one person)                            |
| Agree          | (formal veto, compliance only, if any)  |
| Contributors   |                                         |
| Status         | Draft | Open | Deciding | Closed        |
| Comments close | [date, 5–10 working days after opening] |
| Door type      | One-way | Two-way                       |

## 1. Summary (5 lines maximum)
## 2. Problem and evidence
## 3. Goals and non-goals
## 4. Options (at least 3, including "do nothing")
| Option | Summary | Pros | Cons |
## 5. Recommendation
## 6. Rollout or migration outline
## 7. Risks and mitigations
## 8. Open questions
## 9. Comment summary (written by the driver when comments close)
## 10. Outcome: link to ADR(s)
```

**NexaCorp example (shortened from RFC-012):**

| Field | Value |
|---|---|
| Title | RFC-012: Consolidate commerce-payments and payhub |
| Driver / Approver / Agree | Amit / Vikram / Sanjay (PCI scope) |
| Door type | One-way (hard to undo): team ownership, data migration, PCI scope (systems that must follow card rules) |
| Summary | Two payment services do the same job. Make one Payments capability on commerce-payments. Over three quarters, payhub users move behind an anti-corruption layer (a translator between old and new). |
| Options | 1 keep both with a shared code library · 2 combine step by step (strangler) · 3 combine all at once (big-bang) · 4 buy a platform that coordinates payments |
| Comment summary | 31 comments. Risk in the busy season moved card migration to after it. The option to use an outside seller was left for the build-vs-buy review |
| Outcome | Accepted with changes → ADR-0013 |

"31 comments," says Amit. "Do they all hate it?"

"31 comments mean that people read it," you say. "Nobody read the 40-page document, and it got no comments at all."

### 4. ARB request and decision record

**When to use:** asking the architecture review board for advice (decisions easy to undo) or a decision (decisions hard to undo). Ask something that has an answer. For example, "What do you think of AKS?" has none. "May we run these workers on a shared pool?" has one. Explained in [Chapter 3](#ea-adr-rfc).

```markdown
# ARB request: [title]

- Requesting team:
- Contact:
- Door type: One-way | Two-way
- What we need: Advice | Decision | Exception to a standard
- Needed by: [date] (why this date)
- Links: RFC / draft ADR / design doc / diagram

## The question in one sentence
## What we've already considered (2–4 bullets)
## What happens if the ARB says no

---------------------------------------------------------------
# ARB decision record (filled by the ARB)

- Request received:        Triaged:          Decided:
- SLA met: Yes | No (reason)
- Mode: Consulted (team decides) | Decided (approver named)
- Outcome: Accepted | Accepted with changes | Rejected | Advice given
- Conditions or changes:
- Resulting ADR:
- Review again if: [trigger]
```

**NexaCorp example:**

```markdown
# ARB request: AKS for the claims document OCR workers

- Requesting team: Claims Processing · Contact: tech lead
- Door type: Two-way · Need: Exception to ADR-0002 (Container Apps default)
- Needed by: Month 3, week 2 (ClaimFlow integration sprint)
- The question: may we run GPU-backed OCR workers on a shared AKS pool?
- Considered: Container Apps GPU workload profiles; a managed OCR service
- If no: we use the managed OCR service and accept higher per-page cost

# ARB decision record
- Received: Mon · Triaged: Mon · Decided: Wed · SLA met: Yes
- Mode: Consulted. Team decides.
- Outcome: Advice given. Prefer Container Apps GPU profiles if regions
  and quotas allow; otherwise AKS on the platform team's shared cluster,
  not a new cluster.
- Resulting ADR: Claims ADR-0004 (team repo)
- Review again if: OCR volume exceeds 5x forecast
```

## Strategy and portfolio

A company can't improve everything in one year. These templates put the choice on one page, so people can disagree about the same thing.

### 5. Architecture principle card

**When to use:** writing a principle that teams can use for their own decisions without asking you. TOGAF's form is: name, statement, rationale (reason), implications (what follows). Explained in [Chapter 1](#ea-what-is).

```markdown
## Principle: [Short, memorable name]

**Statement:** [One sentence a team can test a decision against.]

**Rationale:** [Why this matters to the business, in business terms.]

**Implications:**
- [What teams will do differently]
- [What it costs]
- [When it does NOT apply]

**Test question:** [The one question a reviewer asks.]
**Owner:** · **Review date:**
```

**NexaCorp example:**

```markdown
## Principle: Reversible by default

**Statement:** Prefer the option that is cheapest to undo, unless a
one-way door is justified in an ADR.

**Rationale:** NexaCorp grows ~40% a year. What's right at 180,000 customers
may be wrong at 500,000. Reversible choices keep the option to change cheap.

**Implications:**
- Standard interfaces (OpenTelemetry, OCI images, SQL) over proprietary ones
  where the cost difference is small.
- Every vendor contract has an exit plan (template 10).
- Doesn't apply when a one-way door gives a clear, recorded advantage
  (for example ADR-0007).

**Test question:** "How hard would this be to undo in 12 months?"
**Owner:** Principal architect · **Review:** yearly
```

### 6. Capability map (L1–L3)

**When to use:** describing *what* the business does, separate from systems and team charts. Then you can link spending, risk and ownership to it. Explained in [Chapter 2](#ea-capabilities).

| L1 capability | L2 capability | L3 capability | Owning team | Main applications | Health (1–5) | Strategic importance | Spend (illustrative, monthly) |
|---|---|---|---|---|---|---|---|
| [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | Differentiating / Core / Commodity | [ ] |

**NexaCorp example (extract):**

| L1 | L2 | L3 | Team | Applications | Health | Importance | Spend, illustrative |
|---|---|---|---|---|---|---|---|
| Policy management | Underwriting | Risk scoring | Policy Pricing | pricing-api, LedgerOne rules | 2 | Differentiating | £38K |
| Policy management | Policy administration | Endorsements | Policy Core | policy-ledger | 4 | Core | £52K |
| Payments | Collect payments | Card payments | Payments (two teams today) | commerce-payments, payhub | 2 | Core | £71K |
| Payments | Collect payments | Direct debit | Payments (two teams today) | commerce-payments, payhub | 3 | Core | £24K |
| Claims | First notice of loss | Document intake | Claims Processing | ClaimFlow, ocr-workers | 3 | Core | £29K |
| Customer | Identity | Sign-in and MFA | Identity | Microsoft Entra External ID, legacy auth | 3 | Commodity | £11K |
| Customer | Engagement | Notifications | Three teams | 3 home-grown senders | 1 | Commodity | £17K |

> **Aha!** Two rows already tell a story that the board understands. Payments has two teams for one capability. Notifications (messages to users) is a commodity (a standard thing anyone can buy). It has three home-made solutions and the worst health score. That is Chapter 2's crisis and Chapter 4's chance in two lines.

### 7. Application portfolio and TIME assessment

**When to use:** twice a year, to decide for each application whether to **T**olerate (keep as it is), **I**nvest, **M**igrate (move) or **E**liminate (remove). You judge business value and technical fit. Explained in [Chapter 2](#ea-capabilities) and used to plan waves in [Chapter 5](#ea-tech-strategy).

| Application | Capability | Business value (1–5) | Technical fit (1–5) | TIME | Reason | Action and date | Owner |
|---|---|---|---|---|---|---|---|
| [ ] | [ ] | [ ] | [ ] | T / I / M / E | [ ] | [ ] | [ ] |

Simple rule:

- high value and high fit: **Invest**;
- high value, low fit: **Migrate**;
- low value, high fit: **Tolerate**;
- low value, low fit: **Eliminate**.

**NexaCorp example:**

| Application | Capability | Value | Fit | TIME | Reason | Action |
|---|---|---|---|---|---|---|
| policy-ledger | Endorsements | 5 | 4 | Invest | Core, healthy, ADR-0007 | Hyperscale, quarter 3 |
| LedgerOne | Risk scoring rules | 4 | 1 | Migrate | Critical rules, end-of-support platform | Strangle, waves 1–3 |
| commerce-payments | Card payments | 5 | 4 | Invest | Consolidation base, ADR-0013 | Absorb payhub |
| payhub | Card payments | 4 | 3 | Eliminate | Duplicate of commerce-payments | Decommission, year 2 |
| ClaimFlow | Document intake | 4 | 4 | Invest | Bought SaaS, works | Renew with exit plan |
| Internal quote calculator v1 | Quotes | 2 | 3 | Tolerate | Few users, stable | No change; review in 6 months |
| 3 notification senders | Notifications | 2 | 1 | Eliminate | Commodity, built 3 times | Replace via build-vs-buy |

```mermaid
quadrantChart
    title NexaCorp TIME assessment, month 4
    x-axis Low technical fit --> High technical fit
    y-axis Low business value --> High business value
    quadrant-1 Invest
    quadrant-2 Migrate
    quadrant-3 Eliminate
    quadrant-4 Tolerate
    policy ledger: [0.8, 0.9]
    pay gateway: [0.75, 0.85]
    ClaimFlow: [0.7, 0.7]
    LedgerOne: [0.15, 0.75]
    payments api: [0.55, 0.62]
    quote calculator v1: [0.6, 0.3]
    notification senders: [0.15, 0.25]
```

> **Watch out!** payhub sits in the Invest area of the chart but is marked **Eliminate**. TIME is where you start, not a fixed formula. A valuable application that *does the same job* as another may still be removed. Always fill in the reason column.

### 8. Build vs buy weighted scorecard

**When to use:** choosing between building, buying SaaS (rented online software), or using open source for one capability. Explained in [Chapter 4](#ea-build-buy).

```markdown
# Build vs buy: [capability]

Is this capability differentiating, core or commodity? [answer + why]
Hard gates (any "fail" eliminates the option):
- [ ] Data residency (UK/EU)   - [ ] Security and compliance (SOC 2, PCI if relevant)
- [ ] Exit possible within [N] months

| Criterion (weight %)        | Build | Buy: [vendor] | Open source: [project] |
|-----------------------------|:-----:|:-------------:|:----------------------:|
| Fit to need (  )            |       |               |                        |
| Time to value (  )          |       |               |                        |
| 5-year TCO (  )             |       |               |                        |
| Operability and skills (  )|       |               |                        |
| Lock-in and exit cost (  )  |       |               |                        |
| Strategic differentiation ( )|      |               |                        |
| Weighted total (out of 5)   |       |               |                        |

Recommendation:              Decided in: ADR-NNNN
```

**NexaCorp example:** notifications (email, SMS, push) for policy documents and payment reminders.

| Criterion (weight) | Build in-house | Buy: NotifyHub | Open source + Azure Communication Services |
|---|:-:|:-:|:-:|
| Hard gates (residency, SOC 2, exit) | Pass | Pass (EU region, contract exit clause) | Pass |
| Fit to need (20%) | 4 | 4 | 3 |
| Time to value (20%) | 2 | 5 | 3 |
| 5-year TCO, illustrative (20%) | 2 | 4 | 4 |
| Operability and skills (15%) | 2 | 4 | 3 |
| Lock-in and exit (15%) | 5 | 2 | 4 |
| Differentiation (10%) | 1 | 1 | 1 |
| **Weighted total** | **2.75** | **3.60** | **3.15** |

> **Update, December 2026:** Microsoft is retiring Azure Communication Services. Email and SMS end on 30 September 2028. If you score this again today, the third option needs another sending service.

"NotifyHub gets a 2 for lock-in, and it still wins?" asks Sanjay.

"Lock-in is 15% of the weight," you say. "And because of that 2, we write an exit plan before we sign."

Notifications are **commodity**: no customer chooses NexaCorp for its reminder emails. Buy NotifyHub. Have an exit plan for this seller (template 10) that keeps message templates and consent records in NexaCorp's own storage. Decided in ADR-0015.

> 🔗 **Deep dive:** For sending notifications to many users with messaging, see [System Design · Case 3 · Notifications and news feed](#sd-case-news-feed).

### 9. TCO model (3–5 years)

**When to use:** comparing the full cost of options over time. Include the costs people forget: people, migration, running and exit. Explained in [Chapter 4](#ea-build-buy).

| Cost line (£K, illustrative) | Year 0 (set-up) | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 | Total |
|---|---|---|---|---|---|---|---|
| Licences or subscriptions | | | | | | | |
| Cloud infrastructure | | | | | | | |
| Build effort (people) | | | | | | | |
| Run and support (people) | | | | | | | |
| Migration and integration | | | | | | | |
| Training and hiring | | | | | | | |
| Security and compliance | | | | | | | |
| Exit or switching cost | | | | | | | |
| **Total** | | | | | | | |

Assumptions: [volumes, growth, salary rate, price increases]. Sensitivity (what changes the result most): [what doubles the cost].

**NexaCorp example:** notifications, 5 years. Every figure is **illustrative**, not a vendor price.

| £K, illustrative | Build in-house | Buy: NotifyHub |
|---|---|---|
| Year 0: set-up, build, migration | 260 | 70 |
| Years 1–5: licences | 0 | 5 × 48 = 240 |
| Years 1–5: cloud and messaging fees | 5 × 30 = 150 | 5 × 30 = 150 |
| Years 1–5: run and support people | 5 × 110 = 550 | 5 × 25 = 125 |
| Compliance work (SOC 2 evidence) | 40 | 10 |
| Exit cost (estimated, if needed) | 0 | 60 |
| **5-year total** | **1,000** | **655** |

"We haven't signed yet, and you already count the exit?" asks Seema.

"Before we sign, the seller still says yes to our questions," you say.

Sensitivity: if message volume grows three times, NotifyHub's tiered licence (price levels) could reach the cost of building by year 4. Set a review when volume is 2× the forecast.

> 🔗 **Deep dive:** You can price infrastructure options in a scorecard in an honest way. See [Messaging · Ch 7 · Choosing a broker — The honest cost method](#messaging-choosing/h-the-honest-cost-method).

### 10. Vendor exit plan

**When to use:** when you sign, for every outside seller that NexaCorp depends on. Test it once a year. Explained in [Chapter 4](#ea-build-buy).

```markdown
# Vendor exit plan: [vendor and product]

- Capability served:          - Contract end / notice period:
- Data held by vendor:        - Data export format and frequency:
- Integration points:         - Abstraction layer we own:
- Exit triggers: [price rise > X%, SLA breaches, acquisition, security incident]
- Target replacement options: [1–3]
- Estimated exit effort and cost (illustrative):
- Exit runbook owner:          - Last tested:
- Contract clauses checked: [data return, deletion certificate, transition support]
```

**NexaCorp example:**

```markdown
# Vendor exit plan: NotifyHub (notifications SaaS)

- Capability: Customer engagement > Notifications
- Contract: 3 years, 90-day notice
- Data held: message templates, delivery logs (90 days), opt-out lists
- Export: nightly export of templates and opt-outs to NexaCorp storage;
  consent records are mastered in NexaCorp's own database, never only
  in NotifyHub
- Abstraction: notify-adapter service; no team calls NotifyHub directly
- Exit triggers: price rise >20% at renewal, 2 SLA breaches in a quarter,
  change of ownership, a security incident affecting customer data
- Replacements: another email and SMS provider plus open-source templating;
  a second SaaS vendor
- Effort: about 8 engineer-weeks, £60K illustrative
- Owner: Customer Engagement tech lead · Last tested: month 9 (dry run of
  template export and adapter switch in staging)
```

### 11. Tech radar entry

**When to use:** putting one technology, tool, platform or method in a ring (Adopt, Trial, Assess, Hold), so teams know what is safe to use. Explained in [Chapter 5](#ea-tech-strategy).

```markdown
## [Technology name]

- Quadrant: Languages and frameworks | Tools | Platforms | Techniques
- Ring: Adopt | Trial | Assess | Hold
- Previous ring: [ring, date] or New
- Proposed by: [team]           - Sponsor: [architect or platform lead]
- Why this ring (3 lines):
- Evidence: [teams using it, incidents, cost, hiring data]
- Guidance: [how to use it safely; paved-road support yes/no]
- Related ADRs:
- Review again: [date or trigger]
```

**NexaCorp example:**

```markdown
## Vue.js

- Quadrant: Languages and frameworks
- Ring: Hold (for new work)
- Previous ring: none recorded; 1 of 5 front-end frameworks in use
- Proposed by: Front-end guild     - Sponsor: Ritu
- Why Hold: NexaCorp runs 5 front-end frameworks across 22 teams. Each one
  needs its own component library, security patching and hiring pipeline.
  React is Adopt (ADR-0008); Angular is Hold except for 2 existing apps.
- Evidence: 2 apps on Vue, 1 maintainer each; shared design system exists
  only in React.
- Guidance: existing Vue apps are supported and patched; no new Vue apps.
  Migrate when the app next needs a major rewrite.
- Review again: month 12
```

### 12. Tech radar review

**When to use:** the meeting every three months where radar entries move between rings. Explained in [Chapter 5](#ea-tech-strategy).

```markdown
# Tech radar review: [quarter]

Attendees: [architects, platform, 3–5 rotating engineers]   Time: 90 minutes

1. Blips proposed to move (10 minutes each, maximum 6)
   | Blip | From | To | Proposer | Evidence | Decision |
2. New blips proposed (Assess or Trial only; nothing enters at Adopt)
3. Hold items with no exit plan: who owns migrating away?
4. Radar health: how many teams used Trial items? Any Hold items growing?
5. Publish: radar site updated; announcement in engineering channel
```

**NexaCorp example (quarter 3):**

| Blip | From | To | Evidence | Decision |
|---|---|---|---|---|
| Azure Container Apps | Trial | Adopt | 31 services, 2 incidents (both config), platform-supported | Moved; ADR-0002 is the default |
| OpenTelemetry | Trial | Adopt | Payments and Policy traced end to end | Moved |
| Azure SQL Hyperscale | Assess | Trial | ADR-0007; ledger migration in progress | Moved, Trial until migration completes |
| Self-built auth library | (none) | Hold | 3 teams rolling their own token handling; security findings | New blip at Hold; use Microsoft Entra ID for staff and AuthPilot for customers |
| Vue.js | Hold | Hold | 2 apps, no growth | No change |

### 13. Quarterly roadmap one-pager

**When to use:** showing leaders and teams what architecture work changes this quarter, as results, not projects. For example, "Move to Hyperscale" is a project. "The policy ledger has room for five more years" is a result. Explained in [Chapter 5](#ea-tech-strategy).

```markdown
# Technology roadmap: [quarter]   Owner: [name]   Updated: [date]

## The one thing that matters this quarter
[One sentence, in business terms.]

| Outcome (business words) | Measure, baseline → target | Initiatives | Owner | Confidence |
|--------------------------|----------------------------|-------------|-------|------------|
|                          |                            |             |       | High/Med/Low |

## Now / Next / Later
- Now (this quarter):
- Next (next quarter):
- Later (6–12 months, no dates promised):

## Decisions needed from leadership
## What we are NOT doing this quarter
```

**NexaCorp example (quarter 3):**

| Outcome | Measure | Initiatives | Owner | Confidence |
|---|---|---|---|---|
| SME customers can pay by the newest methods | Lead time for a new method: about 2 quarters → 6 weeks | RFC-012 phase 1 (direct debit on one path) | Payments | Medium |
| Policy ledger ready for EU launch | Storage headroom: under 2 years → 5+ years | ADR-0007 Hyperscale migration | Policy Core | High |
| Cloud cost grows slower than revenue | Cost per active policy, illustrative £0.83 → £0.70 | Tagging standard; reservations review | FinOps lead | Medium |
| Fewer front-end stacks to secure | Frameworks used by new work: 5 → 1 | Radar: React Adopt, others Hold | Platform | High |

**Not doing this quarter:** splitting the ledger by bounded context (business area) (TD-031). No new API gateway. No AI feature that uses customer data before the AI use policy is approved.

### 14. Modernisation wave plan

**When to use:** ordering a migration that lasts several quarters, so each wave (step) gives value and lowers risk for the next. Explained in [Chapter 5](#ea-tech-strategy).

| Wave | Timing | Scope (apps or capabilities) | Pattern | Business value delivered | Entry criteria | Exit criteria | Risks |
|---|---|---|---|---|---|---|---|
| 0 | | Foundations | | | | | |
| 1 | | | | | | | |
| 2 | | | | | | | |

**NexaCorp example:** moving the risk-scoring rules out of LedgerOne, the old main system.

| Wave | Timing | Scope | Pattern | Value | Exit criteria |
|---|---|---|---|---|---|
| 0 | Quarter 3 | Landing zone, CI/CD, observability, ACL in front of LedgerOne | Anti-corruption layer | Nothing visible; makes waves safe | All LedgerOne calls go through the ACL |
| 1 | Quarter 4 | Van and courier risk rules | Strangler fig | Pricing changes in days, not months, for the fastest-growing segment | 100% of van quotes priced outside LedgerOne for 30 days |
| 2 | Year 2, quarter 1 | Shop and café rules | Strangler fig | EU rules can be added without LedgerOne releases | Same, for retail |
| 3 | Year 2, quarter 2 | Remaining rules; LedgerOne read-only | Strangler fig, then archive | Licence and hosting removed | LedgerOne switched off; data archived for 7 years |

"So in quarter 3, I'll see nothing?" asks Rajesh.

"Nothing new, and nothing broken," says Vikram. "From quarter 4, van prices change in days, not months."

> 🔗 **Deep dive:** The migration patterns are explained in detail in one place. See [Design Patterns · Ch 6 · Strangler fig, branch by abstraction and ACL — How these patterns combine](#dp-strangler-acl/h-how-these-patterns-combine).

## Cloud economics

Nobody can save money on a bill that nobody can read. Here, every pound gets an owner.

### 15. FinOps monthly review

**When to use:** the monthly talk between engineering, finance and product about cloud spending. Explained in [Chapter 6](#ea-finops).

```markdown
# FinOps monthly review: [month]   Chair: FinOps lead   45 minutes

1. Headline (5 min): total spend vs budget vs forecast; unit cost trend
2. Top 5 movers (15 min): what grew or shrank most, and why
   | Service or team | Last month | This month | Change | Explanation | Action |
3. Unit economics (10 min): cost per [business unit]; target vs actual
4. Optimisation pipeline (10 min): recommendations, owners, savings
   | Recommendation | Est. monthly saving | Owner | Status |
5. Commitments (5 min): reservation and savings-plan coverage, expiries
Decisions and owners:
Unallocated spend (untagged) %:
```

**NexaCorp example (month 8; all figures illustrative):**

| Item | Value |
|---|---|
| Headline | £318K this month vs £400K in month 5; budget £330K; forecast £322K |
| Unit cost | Cost per payment 4.3p (target 4.0p) |
| Top mover up | Log Analytics ingestion +£14K: debug logging left on after an incident in Claims. Action: reset log level; move verbose tables to a cheaper log tier (check current tier options) |
| Top mover down | Payments compute −£11K after right-sizing and scale-to-zero in dev |
| Pipeline | Savings plan for compute: est. £18K a month, owner Anita, awaiting Seema's approval |
| Unallocated spend | 7% (was 38% in month 5) |
| Decisions | Ritu to add a log-level policy to the paved road; savings plan memo to Seema this week |

### 16. Unit-economics sheet

**When to use:** turning the cloud bill into cost per business result. Then the CFO (head of finance) can see whether growth is getting more or less efficient. Explained in [Chapter 6](#ea-finops).

| Capability or product | Monthly cost (allocated) | Business driver | Driver volume | Unit cost | Last month | Target | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | £ | [policies, payments, quotes…] | | £ per [unit] | | | |

**NexaCorp example (month 8; all figures illustrative):**

| Capability | Monthly cost | Driver | Volume | Unit cost | Last month | Target |
|---|---|---|---|---|---|---|
| Policy administration | £108K | Active policies | 419,000 | 25.8p per policy | 26.1p | 25.0p |
| Payments | £146K | Successful payments | 3.4M | 4.3p per payment | 4.6p | 4.0p |
| Quotes | £16K | Quotes issued | 610,000 | 2.6p per quote | 2.8p | 2.5p |
| Claims intake | £28K | Claims handled | 6,200 | £4.52 per claim | £4.70 | £4.50 |
| Shared platform | £20K | Allocated by usage | — | — | — | — |

> 🔗 **Deep dive:** The same idea at service level is in [Services · Ch 11 · Scale, reliability and cost — 10. FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

### 17. Cost-allocation tagging standard

**When to use:** giving every pound in the bill an owner and a capability. For example, a server called `test-final-2` doesn't tell Anita who pays for it. The tag `owner-team` does. Explained in [Chapter 6](#ea-finops).

| Tag key | Required on | Allowed values | Example | Enforced by |
|---|---|---|---|---|
| [ ] | Resource group / resource | [ ] | [ ] | [policy, pipeline, review] |

**NexaCorp standard (v1, month 5):**

| Tag key | Required on | Allowed values | Example | Enforced by |
|---|---|---|---|---|
| `owner-team` | Resource group | Team names from the team catalogue | `payments` | Azure Policy deny on resource groups |
| `capability` | Resource group | L2 capability IDs from the capability map | `PAY-COLLECT` | Azure Policy deny on resource groups |
| `env` | Resource group | `prod`, `staging`, `dev`, `sandbox` | `prod` | Azure Policy deny |
| `cost-centre` | Resource group | Finance cost-centre codes | `CC-4120` | Azure Policy deny |
| `data-class` | Resource group | `public`, `internal`, `confidential`, `pci`, `personal` | `pci` | Azure Policy deny; reviewed by the CISO's office |
| All of the above | Resources | Inherited from the resource group | — | Azure Policy modify (inherit tag from resource group) |

Rules:

- tags (labels on Azure resources) are lower-case with hyphens;
- values come from agreed lists, not free text;
- shared platform costs are split with Cost Management cost allocation rules, by usage where possible;
- exceptions go through template 18.

## Governance and risk

Some rules, debts and risks are known to everybody and written down by nobody. These four templates change that.

### 18. Governance policy request

**When to use:** asking for a new safety rule (an Azure Policy assignment, a pipeline check) or an exception from one. Explained in [Chapter 7](#ea-governance).

```markdown
# Policy request: [new guardrail | exemption]  [title]

- Requested by:                 - Risk or standard addressed:
- Scope: [management group / subscription / resource group]
- Proposed effect: audit | deny | modify | deployIfNotExists | append
- Rollout: audit for [N] weeks → deny on [date]
- Expected impact: [resources non-compliant today; teams affected]
- Remediation path for teams: [paved-road module, docs]
- For exemptions: reason, compensating controls, expiry date (max 90 days
  without ARB), owner
- Approver:                     - Linked ADR:
```

**NexaCorp example:**

```markdown
# Policy request: new guardrail. Storage accounts must not allow public
# network access

- Requested by: CISO's office, after month 6 finding (a storage account
  with public blob access)
- Standard: SOC 2 (logical access), PCI DSS v4.0.1 network segmentation
- Scope: "landing-zones" management group (all application subscriptions)
- Effect: audit for 3 weeks → deny; built-in policy definitions for
  storage public network access (check current definition names)
- Impact: 23 accounts non-compliant today; 7 teams
- Remediation: paved-road Bicep module with private endpoints; office hours
- Exemption: marketing static site account, 60 days, compensating control:
  only public assets, no customer data; owner Marketing tech lead
- Approver: Sanjay · Linked ADR: ADR-0021
```

### 19. Tech-debt register

**When to use:** tracking technical debt (old shortcuts) with its **interest** (the ongoing cost of not fixing it), so it competes fairly with new features. Sort it with Martin Fowler's quadrant: reckless (careless) or prudent (careful), deliberate (on purpose) or inadvertent (by accident). Explained in [Chapter 7](#ea-governance).

| ID | Debt | Capability | Quadrant | Interest (cost of not fixing) | Principal (cost to fix) | Trigger to fix | Owner | Status |
|---|---|---|---|---|---|---|---|---|
| [ ] | [ ] | [ ] | Prudent-deliberate / Reckless-deliberate / Prudent-inadvertent / Reckless-inadvertent | [hours, incidents, £ a month] | [weeks, £] | [date or event] | | |

**NexaCorp example (top four):**

| ID | Debt | Quadrant | Interest | Principal | Trigger | Owner |
|---|---|---|---|---|---|---|
| TD-02 | Two payment services | Reckless-inadvertent | Each new method built twice (\~1 quarter of 2 teams); 2 on-call rotas | 3 quarters (RFC-012) | In progress | Payments |
| TD-019 | LedgerOne risk rules | Prudent-deliberate (year 0 shortcut) | Pricing change takes \~10 weeks; vendor support ends | 4 waves | Wave plan, template 14 | Policy Pricing |
| TD-027 | No contract tests between quotes and pricing | Prudent-inadvertent | 3 incidents last quarter, \~40 hours each | 3 weeks | Next incident or quarter 4 | Quotes |
| TD-031 | Ledger is one large shared database | Prudent-deliberate (ADR-0007) | Schema changes need 3 teams to coordinate | 2–3 quarters | When a 4th team needs to write to it | Policy Core |

> **Aha!** The interest column is what gets money for fixing debt. Seema can approve this in a minute: "TD-027 costs about 120 engineer-hours a quarter in incidents. Fixing it costs about 120 hours once." She cannot act on "We should add contract tests".

### 20. Risk register entry

**When to use:** recording one important risk with an owner, a score and a response. For example, "security" is only a topic. "Somebody pastes a customer list into a public chatbot" is a risk. Explained in [Chapter 7](#ea-governance) and, for the risks of data and AI, in [Chapter 8](#ea-data) and [Chapter 9](#ea-ai).

```markdown
# Risk R-NNN: [risk as "event, causing impact"]

- Category: Security | Compliance | Resilience | Vendor | Delivery | Data and AI
- Owner:                       - Raised: [date]   - Review: [date]
- Cause:
- Impact if it happens:
- Likelihood (1–5):   Impact (1–5):   Score:   Appetite: [within / outside]
- Response: Avoid | Reduce | Transfer | Accept
- Actions (owner, due):
- Residual score after actions:
- Linked: ADRs, policies, debt items
```

**NexaCorp example:**

```markdown
# Risk R-044: Customer personal data used in unapproved AI pilots,
# causing a GDPR breach and EU AI Act exposure

- Category: Data and AI          - Owner: Nisha (Head of Data)
- Raised: month 7                - Review: monthly until residual <= 8
- Cause: teams spin up AI pilots with production extracts; no data
  ownership or AI use policy yet
- Impact: regulatory action, customer trust, forced shutdown of pilots
- Likelihood 4 · Impact 5 · Score 20 · Outside appetite
- Response: Reduce
- Actions: AI use policy (Sanjay, month 8); Purview sensitivity
  labels on customer data (Nisha, month 8); approved AI landing
  zone with no production personal data by default (Ritu,
  month 9); inventory of AI pilots (principal architect, 2 weeks)
- Residual: likelihood 2 · impact 5 · score 10
- Note: EU AI Act timelines for high-risk systems may change; check the
  current legal status before each review
```

### 21. Architecture review checklist

**When to use:** reviewing a design in about 30 minutes, at the ARB (review board) or in a pull request. Explained in [Chapter 3](#ea-adr-rfc) and [Chapter 7](#ea-governance).

```markdown
# Architecture review checklist   Design: [name]   Reviewer: [name]

Decision hygiene
- [ ] Is the door type stated (one-way or two-way)? Is the process matched?
- [ ] Are there at least two real options, with the rejected ones explained?
- [ ] Is there an ADR (or a draft) with honest negative consequences?

Business fit
- [ ] Which capability does this serve? Does another team already serve it?
- [ ] What business measure moves if this succeeds?

Data
- [ ] Who owns each data set? What's its classification?
- [ ] Is personal or card data stored, copied or sent to a new place?

Reliability and operations (Well-Architected pillars)
- [ ] RPO and RTO stated and tested? Failure modes listed?
- [ ] Observability: traces, metrics, logs, alerts with owners?

Security
- [ ] Managed identities, no secrets in code; private endpoints for data
- [ ] Threat model done for new external surfaces?

Cost
- [ ] Unit cost estimated? Tags per the standard? Budget alert set?

Change and exit
- [ ] How would we undo this in 12 months? Vendor exit plan if bought?
- [ ] Is anything here on the radar's Hold ring?

Outcome: Accept | Accept with changes | Revisit   SLA met: Yes/No
```

**NexaCorp example (shortened, quote-session service on Cosmos DB):**

| Check | Finding |
|---|---|
| Door type | Two-way (easy to undo) inside the team; asked for advice, not approval |
| Options | Cosmos DB for NoSQL vs Azure Managed Redis vs Azure SQL. Cosmos chosen for TTL (automatic delete after a time) and reading one item by quote ID |
| ADR | Quotes team ADR-0003 drafted. Bad side: reports across quotes need the change feed (list of changes) sent into the data platform |
| Data | Contains personal data (name, business address); labelled `personal`; deleted after 30 days (TTL) |
| Reliability | RPO 15 minutes is acceptable (data you may lose; quotes can be made again); reads from several regions not needed |
| Cost | Estimated £0.004 per quote, illustrative; autoscale maximum set; budget alert added |
| Outcome | Accept with changes: partition key `/quoteId` confirmed; add the TTL to the data catalogue entry |

> **Why Cosmos DB for quotes, and not Azure SQL?** A quote is read whole, by one ID, and nobody joins it with other tables. Cosmos DB also deletes it after 30 days by itself. Azure SQL could carry this load too, and it answers new questions with joins. Here, reports need an extra path through the change feed. **I'd change when** the business wants reports over all quotes every day. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

> 🔗 **Deep dive:** A review checklist for patterns is in [Design Patterns · Ch 13 · The pattern selection matrix — The review checklist](#dp-selection-matrix/h-the-review-checklist). The Well-Architected review is in [Services · Ch 11 · Scale, reliability and cost — 11. The Well-Architected review](#services-scale/h-11-the-well-architected-review).

## Communication

Rajesh reads one page at most. So the first sentence must already say what you want.

### 22. One-page executive memo

**When to use:** asking an executive for a decision. Give the answer first (the Minto pyramid): the decision, then three reasons, then detail they can skip. Explained in [Chapter 10](#ea-exec-communication).

```markdown
# [Decision needed, in one line]

To:            From:            Date:            Decision by:

## The ask (2 sentences)
[What you want approved, how much, and what the business gets.]

## Why now (3 bullets, business words only)
-
-
-

## Options
| Option | Cost (illustrative) | Outcome | Risk |
| Do nothing |  |  |  |
| Recommended |  |  |  |
| Alternative |  |  |  |

## What we'll measure, and when you'll hear from us
## The risk of saying no
Appendix (optional, not required reading): technical detail, ADR links
```

**NexaCorp example:**

```markdown
# Approve £480K over three quarters to give every customer the same
# payment options

To: Rajesh, Seema                  From: Principal architect, with
Sandeep and Amit                   Decision by: end of month 8

## The ask
Approve £480K (illustrative, mostly existing staff time redirected) to
merge our two payment systems into one. SME customers get the newest
payment methods 2 quarters sooner, and new methods ship in about 6 weeks,
not about 2 quarters.

## Why now
- SME customers can't pay the way Commerce customers can; it's the #2
  reason in SME churn interviews.
- Two payment systems double the card-security audit scope and cost.
- Peak renewal season starts in quarter 4; we must start before it.

## Options
| Option | Cost | Outcome | Risk |
| Do nothing | £0 now; ~£300K a year in duplicated work | No change | Audit scope stays double |
| Merge in 3 phases (recommended) | £480K | One system by year 2 Q1 | Managed: no card moves during peak |
| Buy a payment platform | £250K a year+ | Fast, less control | Lock-in; reviewed next year |

## What we'll measure
Lead time for a new payment method; services in card-security scope;
SME payment-method adoption. Monthly one-line update to you both.

## The risk of saying no
We keep paying twice for every payment feature, and SME churn stays high.
```

### 23. Six-page narrative outline

**When to use:** a strategy proposal that needs depth. People read it silently at the start of a meeting (the Amazon-style written memo, described generally). Explained in [Chapter 10](#ea-exec-communication).

```markdown
# [Title: the strategy or decision]   Pages: 6 maximum, prose not bullets

1. Introduction (½ page): the purpose of this document and the decision
   or alignment you want at the end of the meeting
2. Context and tenets (1 page): where we are, with numbers; the 3–5 tenets
   (beliefs) that guide our choices
3. The problem (1 page): customer and business impact; what happens if we
   do nothing
4. The proposal (1½ pages): what we'll do, in what order, and why this
   order; what we won't do
5. Alternatives considered (½ page): and why we didn't choose them
6. Costs, risks and measures (1 page): illustrative investment, risks with
   owners, the 3–5 measures and their targets
7. Asks (½ page): decisions needed, from whom, by when
Appendices: FAQ (anticipated hard questions), data tables, ADR links
```

**NexaCorp example:** "Year 2 technology strategy: fewer, better platforms"

| Section | NexaCorp content (one line each) |
|---|---|
| Introduction | Agree the year-2 platform strategy and its three measures |
| Context and tenets | 30 databases, 5 front-end frameworks, £400K a month at the highest. Tenets (basic rules): easy to undo by default, buy commodity things, one paved road |
| The problem | Hiring, security patching and cost all grow with the number of technology stacks, not the number of customers |
| The proposal | Move to 4 data stores, 1 front-end framework, 1 default place to run code, over 4 waves |
| Alternatives | "Let teams choose freely" and "force everything from the centre", both rejected with reasons |
| Costs, risks, measures | Illustrative £1.2M of effort used differently. Measures: technology stacks in use, cost per policy, lead time for changes |
| Asks | Approve the wave plan; agree that new work on Hold technologies needs an ARB exception |
| FAQ | "Will teams lose their freedom?" "What if React becomes unpopular?" "Who pays for migrations?" |

## Leadership

The hardest part of this job is not a diagram. It's a person who listens politely and doesn't agree.

**Think of it like this:** a recipe card saves you from starting again each time. You still change it to suit the meal.

### 24. Stakeholder map

**When to use:** planning whom you need to persuade, what each person cares about, and how often to talk. Explained in [Chapter 11](#ea-leading-influence).

| Stakeholder | Role | Influence (1–5) | Interest (1–5) | Cares about | Current stance | Desired stance | Approach | Cadence |
|---|---|---|---|---|---|---|---|---|
| [ ] | | | | | Opposed / Neutral / Supportive | | | |

**NexaCorp example (month 9):**

| Stakeholder | Role | Infl. | Int. | Cares about | Now | Want | Approach | Cadence |
|---|---|---|---|---|---|---|---|---|
| Rajesh | CEO | 5 | 2 | Growth, customers, risk | Neutral | Supportive | One-page memos only; customer outcomes | Quarterly |
| Seema | CFO | 5 | 4 | Unit economics, predictability | Sceptical | Supportive | Unit-cost trend monthly; no jargon | Monthly |
| Divya | VP Product | 4 | 5 | Speed, no bottlenecks | Opposed to ARB | Supportive | ARB SLA scorecard; co-own the roadmap | Fortnightly |
| Sandeep | VP Eng, Commerce | 4 | 5 | His team's roadmap, peak season | Cautious | Supportive | Involve in RFC-012 early; protect peak | Weekly |
| Sanjay | CISO | 4 | 4 | Audit evidence, PCI scope | Supportive | Champion | Share ADRs as audit evidence | Fortnightly |
| Amit | Eng manager | 2 | 5 | His team's future after consolidation | Anxious | Supportive | New mission agreed before announcement | Weekly |

"What if Seema sees this table?" asks Arjun.

"Then she should be able to say: that's fair," you say. "If you'd have to hide a word, choose another one."

```mermaid
quadrantChart
    title NexaCorp stakeholders by influence and interest, month 9
    x-axis Low interest --> High interest
    y-axis Low influence --> High influence
    quadrant-1 Manage closely
    quadrant-2 Keep satisfied
    quadrant-3 Monitor
    quadrant-4 Keep informed
    Rajesh: [0.3, 0.95]
    Seema: [0.7, 0.92]
    Divya: [0.92, 0.78]
    Sandeep: [0.88, 0.72]
    Sanjay: [0.72, 0.75]
    Amit: [0.9, 0.35]
    Nisha: [0.6, 0.55]
```

### 25. Mentoring plan: senior engineer to architect

**When to use:** developing the next architect on purpose instead of hoping it happens. Explained in [Chapter 11](#ea-leading-influence).

```markdown
# Mentoring plan: [mentee] → [target role]   Mentor:   Period: 6 months

## Where they are now (strengths, and the one thing holding them back)
## What "ready" looks like (3–5 observable behaviours)
## Stretch assignments (one per 6–8 weeks)
| Assignment | Skill it builds | Support | Done when |
## Feedback rhythm
- Weekly 30-minute 1:1; one piece of written feedback a month
## Reading and shadowing
## Checkpoints: month 2, month 4, month 6 (with their manager)
```

**NexaCorp example:**

```markdown
# Mentoring plan: Arjun → architect           Mentor: principal architect
# Period: months 9–15

## Now
Strengths: the best systems thinker in Payments; spots failure modes first.
Holding him back: "brilliant but blunt". He wins arguments and loses
people. Two teams avoid inviting him to reviews.

## Ready looks like
1. Runs an RFC to a decision without being the loudest voice
2. Writes ADRs that people on the losing side call fair
3. Explains a trade-off to Seema in business words, in 2 minutes
4. Gets invited to reviews he isn't required at

## Stretch assignments
| Assignment | Builds | Support | Done when |
| Drive RFC-014 (event schema standard) | Facilitation, disagree and commit | Pre-read each draft | Closed on time, ADR merged |
| Co-chair ARB office hours for a quarter | Advice, not approval | Debrief after each | 2 teams return voluntarily |
| Write the payments section of the year-2 narrative | Executive writing | Two rounds of edits | Seema reads it without questions on jargon |
| Mentor a mid-level engineer | Patience, coaching | Monthly check-in | Mentee's feedback is positive |

## Feedback
Weekly 1:1; monthly written note using situation, behaviour, impact.

## Reading
The Staff Engineer's Path (Reilly); Staff Engineer (Larson); the Minto
pyramid principle.
```

### 26. 30-60-90 plan

**When to use:** the first three months of a new architecture or leadership role. Explained in [Chapter 1](#ea-what-is) and [Chapter 11](#ea-leading-influence).

| Phase | Goal | Activities | Deliverables | Measure of success |
|---|---|---|---|---|
| Days 1–30: listen | | | | |
| Days 31–60: diagnose and first wins | | | | |
| Days 61–90: commit | | | | |

**NexaCorp example (you, as the new principal architect):**

| Phase | Goal | Activities | Deliverables | Success looks like |
|---|---|---|---|---|
| Days 1–30 | Understand before you change anything | 1:1s (one-to-one talks) with all 10 leaders and 22 tech leads; read the bill; join 5 team stand-ups (short daily meetings); search for old decisions | A one-page "what I heard" note to Vikram; list of the top 10 decisions that people keep reopening | Leaders say "you listened"; no new process announced |
| Days 31–60 | Two visible wins that make teams faster | ADR-0001 and the first 10 ADRs written for past decisions; ARB office hours; first capability map draft | ADR-0007 accepted; ARB charter (written rules) v1 drafted; capability map L1–L2 | The ledger argument ends; the first team asks for office hours |
| Days 61–90 | Promise change that can be measured | ARB SLAs (promised times) start; RFC-012 opened; draft tagging standard with platform and finance | ARB scorecard; quarterly roadmap one-pager; RFC-012 | Typical (median) ARB decision time under 2 weeks; Divya agrees the scorecard measures |

> **Try this Monday:** Pick the three templates that would have saved you most time last quarter. Copy them into your team's repo under `docs/templates`. Delete every section you would not fill in. Use them on the next real decision. Then improve them in a later pull request.

## Check your knowledge

**1. Which section should you fill in first?**

<details><summary>Show answer</summary>

The hardest one. For an ADR it is Consequences, for a cost model the exit cost, and for a memo the one-sentence request.

</details>

**2. Why should documents link to each other and not copy?**

<details><summary>Show answer</summary>

So that one fact lives in one place. For example, an ADR links to its RFC.

</details>

**3. What does it mean if nobody uses a template?**

<details><summary>Show answer</summary>

The template is wrong, not the teams. Measure use, not obedience.

</details>

## Summary

- Each template has a blank version and a filled example.
- Delete what you don't need and fill the hardest part first.
- Keep templates in the repo and change them through pull requests.
- Link documents to each other so each fact lives in one place.
- Templates should save time, not act as a forced checklist.

## Next steps

- [Chapter 3 · Architecture decision records and RFC culture](#ea-adr-rfc)
- [Enterprise architect and leader cheat sheet](#ea-cheatsheet)

## Sources

- Michael Nygard, "Documenting Architecture Decisions" (2011); adr.github.io and MADR.
- The Open Group, The TOGAF Standard, 10th Edition (2022): architecture principles (name, statement, rationale, implications) and governance.
- Thoughtworks Technology Radar (rings Adopt, Trial, Assess, Hold); Zalando's open-source tech radar tooling.
- Gartner's TIME model for application portfolio rationalisation (Tolerate, Invest, Migrate, Eliminate), described generally.
- Simon Wardley, Wardley Maps, on commodity vs differentiating capabilities.
- FinOps Foundation (finops.org): the FinOps Framework and FOCUS.
- Microsoft Learn: Cloud Adoption Framework, Well-Architected Framework and Azure Landing Zones. Also Cost Management (cost allocation rules, budgets) and the FinOps toolkit. Also Azure Policy (tag and storage built-in policies) and Microsoft Purview.
- Martin Fowler, "Technical Debt Quadrant" (2009).
- Barbara Minto, *The Minto Pyramid Principle*.
- Amazon's narrative memo practice, described generally from public accounts.
- Tanya Reilly, *The Staff Engineer's Path* (2022); Will Larson, *Staff Engineer* (2021).
- Matthew Skelton and Manuel Pais, *Team Topologies* (2019).
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (2018); DORA (dora.dev).
