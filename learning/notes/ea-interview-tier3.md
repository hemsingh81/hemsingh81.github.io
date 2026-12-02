---
title: Interview bank · Tier 3, executive scenarios and CTO-level cases
track: Enterprise Architecture
date: 2026-12-02
summary: Eighteen executive-level scenarios, Q41 to Q58, from your first 90 days and a £400K bill in a board meeting to vendor exits, acquisitions, regulator findings, incidents, value-stream restructuring, EA ROI and AI governance under the EU AI Act, each with model answers, red flags and hard CTO follow-ups.
---

## In short

[Tier 1](#ea-interview-tier1) checked that you know the tools of the trade: ADRs, governance, capability maps and TOGAF. [Tier 2](#ea-interview-tier2) checked that you can use them on hard problems: FinOps, build vs buy, strategy and modernisation. Tier 3 checks something else: **can a CEO, a CFO and a board trust you with the company's technology future?**

These are the questions asked in final rounds for chief architect, head of architecture, VP Engineering and CTO roles. Most have no technical answer at all. They're about money, people, risk, politics and what you say in the room when it matters.

Every answer is anchored in **NexaCorp**: an insurance-and-payments platform for small businesses in the UK and EU, with about 900 staff, 260 engineers in 22 teams, a cloud bill that hit £400K a month, 14 conflicting payment microservices, 30 databases and an executive team that's tired of architecture documents. The questions are grouped in four parts:

- **Part A · Taking over and setting direction:** Q41–Q44.
- **Part B · Governance, risk and trust:** Q45–Q48.
- **Part C · Bets, vendors and money:** Q49–Q53.
- **Part D · Estate, organisation and people:** Q54–Q58.

## How executive-level answers differ

At senior level, the interviewer asks "how would you build it?" At principal level, "should we build it, and how would we know?" At executive level the question becomes: **"What will you do, who will you need to convince, what will it cost, and what will you tell the board?"**

Sushant Grover, NexaCorp's CTO, describes the difference like this: *"A principal architect brings me the right answer. An executive brings me the right answer, the three people who'll resist it, the budget line it comes from, and the one sentence I can say to Anirudh."*

| Lens | Principal answer | Executive answer |
|---|---|---|
| **Frame** | The technical problem | The business outcome at risk, in money, customers or regulatory exposure |
| **Audience** | Engineers and architects | The CEO, CFO, board, regulators and engineers, each in their own language |
| **Options** | Technical options with trade-offs | Options with cost, risk, time and **who loses** in each |
| **Decision** | Recommends | Recommends, names the decision owner, and says what would change the recommendation |
| **People** | Mentions stakeholders | Maps power and interest, plans the conversations in order, and protects people's dignity |
| **Money** | Estimates cost | Shows unit economics, funding model, payback and what gets cut to pay for it |
| **Time** | A roadmap | A sequence of reversible steps, each with a visible win in weeks, not quarters |
| **Failure** | Technical failure modes | Failure of the plan itself: lost sponsor, key person leaves, budget cut, regulator changes |

### The answer shape that works

Strong executive answers follow a recognisable arc. It's the Minto pyramid with a plan attached: **answer first, then reasons, then plan**.

```mermaid
flowchart TB
  A["1 · Headline<br/>the answer in one sentence"] --> B["2 · Stakes<br/>money, customers, risk"]
  B --> C["3 · Diagnosis<br/>what is really going on"]
  C --> D["4 · Options<br/>with cost and who loses"]
  D --> E["5 · Recommendation<br/>and the decision owner"]
  E --> F["6 · First 30 days<br/>a visible win"]
  F --> G["7 · How we know<br/>metrics and tripwires"]
  G --> H["8 · The people<br/>who to convince, in what order"]
```

> **Aha!** Most candidates start at step 3 and never reach step 8. Executives start at step 1 and **live** at step 8. If your answer doesn't name at least one person you'd talk to first, it's still a principal-level answer.

### How these answers are scored

Interviewers for executive roles usually score five things:

1. **Judgement under ambiguity:** do you make a call with incomplete information and say what would change it?
2. **Commercial fluency:** can you talk money, payback and risk without hiding behind engineering words?
3. **Influence:** do you have a plan for the people, not just the systems?
4. **Integrity:** do you say uncomfortable things clearly, including "no" and "I was wrong"?
5. **Communication:** could the board and an engineer both repeat your answer accurately?

Each question below has a **Short answer** (what you'd say in the first 30 seconds), a **Full answer**, **What great candidates add**, **Red flags**, and two or three **Interviewer / CTO follow-ups** with answers.

---

## Part A · Taking over and setting direction

### Q41. You've just been made enterprise architect in a chaotic organisation: shadow IT, a ballooning cloud bill, duplicate services and an architecture document nobody reads. What do you do in your first 90 days?

**Short answer:** Listen for 30 days, deliver two visible wins by day 60, and set up a lightweight operating model by day 90. I wouldn't write a target architecture first. I'd build trust by fixing something painful, make decisions visible with ADRs, and tie every move to a number the executives already care about: cost, speed or risk.

**Full answer:**

The trap is to arrive with a framework. The previous team at NexaCorp did that: a 40-page document, a nine-week review queue, and teams routing around them. The first job is to show you're **not that team**.

```mermaid
timeline
  title NexaCorp, first 90 days as enterprise architect
  section Days 1 to 30, listen
    Week 1 : 30 one-to-ones with VPs, leads and engineers
    Week 2 : Inventory of systems, spend and decisions
    Week 3 : Top five pains ranked by cost and risk
    Week 4 : One-page diagnosis to the CTO
  section Days 31 to 60, deliver
    Week 6 : Kill the ARB queue, publish ADR template
    Week 7 : Cost showback by team with FinOps
    Week 8 : First duplicate service decision made
  section Days 61 to 90, institutionalise
    Week 10 : Capability map v1 with owners
    Week 11 : Tech radar v1 and paved road roadmap
    Week 13 : Quarterly review with the exec team
```

**Days 1–30: listen and count.** I'd hold about 30 one-to-ones, starting with Sushant (my boss), Kamini (who owns the bill shock), Gayatri (who hates bottlenecks) and the engineering managers who've been routing around architecture. I'd ask three questions: what slows you down, what scares you, and what would you never let architecture touch? In parallel, I'd count: applications, databases, spend by subscription, and where decisions are recorded. The output is a **one-page diagnosis**, not a 40-page one.

**Days 31–60: two visible wins.** Pick problems that are painful, visible and fixable within weeks:

- **Replace the review queue** with lightweight ADRs and a two-day turnaround for anything reversible. That's a win for Gayatri on day 35.
- **Cost showback by team**, with the FinOps lead, so every VP sees their own share of the £400K. That's a win for Kamini.

**Days 61–90: make it stick.** A first-cut capability map with named owners, a tech radar, a paved-road roadmap with Ankita's platform team, and a quarterly review with the exec team where I report three numbers: cloud cost per customer, lead time for change, and architecture decisions made versus overdue.

**What I wouldn't do:** announce a target architecture, freeze technology choices, or start a reorganisation. All three spend trust I haven't earned yet.

> 🔗 **Deep dive:** The ivory-tower failure and the alternative are in [Chapter 1 · What enterprise architecture actually is](#ea-what-is). Lightweight decision records are in [Chapter 3](#ea-adr-rfc).

**What great candidates add:**
- They name the **first five people** they'd meet and why, in order.
- They agree **explicit success measures** with their boss in week 1, so "is the new EA working?" has an answer at day 90.
- They separate **listening** from **agreeing**: they collect complaints without promising fixes they can't deliver.

**Red flags:**
- "I'd start by defining the target state architecture."
- No mention of cost, delivery speed or risk: only frameworks.
- Planning to review every project personally.

**Interviewer / CTO follow-up:** *On day 20, a VP asks you to approve a £300K vendor contract that's due to be signed next week. You don't know enough yet. What do you do?*

**Answer:** I don't block it by default, and I don't rubber-stamp it either. I'd spend two hours on it: what problem does it solve, is it reversible, what's the exit clause, and does it duplicate anything we already have? If it's reversible and doesn't duplicate, I'd say yes with two conditions: an ADR recording why, and a 12-month review. If it locks us in for three years and duplicates an existing capability, I'd ask for a short delay or a shorter initial term, and explain why in one paragraph. Either way the VP gets an answer within the week.

**Interviewer / CTO follow-up:** *Your listening tour reveals that the CTO's favourite project is the main cause of the bill shock. What do you do with that?*

**Answer:** I tell him first, privately, with data, before anyone else sees it. "The data says X costs £Y a month, here's why, and here are two options to fix it without killing the project." I'd never let a boss be surprised by my findings in a meeting with his peers. Protecting his credibility while telling him the truth is how you keep both his trust and your integrity.

---

### Q42. You're in a board meeting. A board member asks: "Our Azure bill went from £150K to £400K a month in a year. Revenue grew 30%. Why, and what are you doing about it?" Answer them.

**Short answer:** "Our cloud cost grew about three times faster than revenue because we scaled infrastructure ahead of demand and nobody owned the bill at team level. We've already found roughly a quarter of it is waste we can remove in 90 days without affecting customers. The bigger fix is making each team accountable for cost per customer, which we'll report to you every quarter."

**Full answer:**

A board question isn't a technical question. The board member wants to know three things: **is this under control, is someone accountable, and is it a sign of something worse?** Answer those, in that order, in under two minutes.

The structure I'd use:

1. **The answer first.** "It's under control, here's who owns it, and here's the number we're targeting."
2. **The cause, in one sentence each.** Over-provisioned environments, no reservations or savings plans, a costly data platform built ahead of demand, and no team-level visibility. All illustrative splits, but the shape is typical:

```mermaid
pie title Where the £250K monthly growth went, illustrative
  "Idle and oversized compute" : 30
  "Data and analytics platform" : 25
  "Log ingestion and monitoring" : 15
  "No commitment discounts" : 15
  "Genuine growth in customers" : 15
```

3. **What's already done.** "In the last six weeks we've started showing every team its own costs. Teams have already switched off X."
4. **The target, in business terms.** "We'll bring cloud cost per active customer back to last year's level within two quarters. That means the bill should stabilise around £300K even as we grow." (Illustrative.)
5. **The accountability.** "Kamini and Sushant co-own this. Vandana Shetty, our FinOps lead, reports it monthly."

Notice what I don't say: Kubernetes node pools, reserved instance coverage percentages, log retention tiers. If the board member asks, I'll go there. Otherwise those words cost me credibility.

> **Watch out!** Never blame the previous team or the engineers in a board meeting. "We scaled fast and didn't build cost ownership early enough" is honest and accountable. "The previous architect over-engineered everything" makes the board wonder what you'll say about them next year.

> 🔗 **Deep dive:** Unit economics, showback and the FinOps phases are in [Chapter 6 · FinOps and cloud economics on Azure](#ea-finops). Writing for a one-page reader is in [Chapter 9](#ea-exec-communication).

**What great candidates add:**
- They reframe from **total cost** to **unit cost** (cost per customer, per policy, per payment), because a growing bill can be healthy if unit cost is falling.
- They separate **waste** (remove it) from **investment** (justify it) from **growth** (welcome it).
- They pre-brief the CFO before the board, so she's never surprised.

**Red flags:**
- A ten-minute technical explanation.
- Promising a specific saving they haven't validated.
- "Cloud is just expensive" with no plan.

**Interviewer / CTO follow-up:** *The board member pushes: "Should we just move back on-premises?" What do you say?*

**Answer:** "Not as a reaction to this. Most of our growth was waste and missing discounts, which repatriation wouldn't fix; it would add a capital outlay and slow every team down. For a few steady, predictable workloads, the maths can favour other options, and we'll look at that honestly as part of the strategy review. But the first fix is ownership, not location."

**Interviewer / CTO follow-up:** *What one number would you put on the board pack every quarter?*

**Answer:** Cloud cost as a percentage of revenue, with cost per active customer next to it. The first shows whether we're getting more efficient as a business. The second shows whether engineering decisions are improving. Both can be trended, and both are numbers a board member can repeat accurately.

---

### Q43. Two teams have accidentally built the same payment service. Both are in production. Walk me through the politics and the fix.

**Short answer:** Treat it as a system failure, not a people failure. Get the facts on one page, agree the decision criteria with both leaders *before* comparing the services, make the decision with the CTO as owner, and give the "losing" team a meaningful next mission. Then fix the cause: no capability map, no visible decisions, no early warning.

**Full answer:**

At NexaCorp, Nitin Ahluwalia's commerce team built one payment service; Mohit Chawla's team built the other. Both are proud of their work, both have customers on it, and both leaders will hear any decision as a judgement on them.

**Step 1: depersonalise.** In the first conversation with each leader, separately, I say the same thing: "This happened because we had no way to see it happening. That's an architecture failure, which is now my job. Neither team did anything wrong by building what they were asked to build."

**Step 2: agree the criteria first.** Before anyone compares the services, both leaders agree how we'll decide. If you compare first, everyone will pick criteria that favour their own service.

| Criterion | Weight | Why it matters |
|---|---|---|
| Customer and transaction volume on it today | 25% | Migration risk and effort |
| PCI DSS scope and compliance evidence | 20% | Regulatory exposure |
| Fit with the target payments capability | 20% | Strategic direction |
| Operational maturity: incidents, on-call, observability | 20% | Run cost and reliability |
| Cost to run | 15% | Unit economics |

**Step 3: score transparently and decide with an owner.** Both teams provide data. An EA analyst scores. Sushant, as CTO, is the decision owner, and both leaders know that from the start. The result goes into an ADR with the scores visible.

**Step 4: design the merge, not just the winner.** Often the answer isn't "A wins". It's "A's ledger and B's merchant onboarding flow", migrated with a strangler approach behind one API.

```mermaid
flowchart LR
  C["Callers"] --> G["Payments API facade<br/>one contract"]
  G --> A["Service A<br/>chosen core"]
  G --> B["Service B<br/>being retired"]
  B -.->|"merchants migrated<br/>in waves"| A
  A --> L["One ledger"]
```

**Step 5: give the other team a future.** Mohit's team has deep payments knowledge. If their service is retired, they should lead the migration, then take on a new mission, such as the fraud capability. Retiring a team's work without giving them something better is how you lose your best engineers.

**Step 6: fix the cause.** The real failure was that nobody could see two teams building the same capability. The fix is a capability map with owners, ADRs for new services, and a lightweight "does this exist already?" check in the paved road's service template.

> 🔗 **Deep dive:** The strangler fig and anti-corruption layer for the migration are in [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig). Mapping services to capabilities is in [Chapter 2](#ea-capabilities).

**What great candidates add:**
- They talk to each leader **separately before** any joint meeting.
- They set a **date** for the decision so it doesn't drag on and become tribal.
- They measure the merge's success in customer terms: zero failed payments during migration.

**Red flags:**
- "I'd pick the better-engineered one" without criteria or a decision owner.
- Making the decision in a big meeting where people must defend their work in public.
- No plan for the people on the losing side.

**Interviewer / CTO follow-up:** *Nitin, a VP, says, "My team's service is better and I'll escalate to the CEO if you pick Mohit's." What do you do?*

**Answer:** I'd tell him he's welcome to escalate, and that I'd help him do it well: the criteria, scores and ADR will go with it. Then I'd ask what he thinks the criteria missed. Often an escalation threat is really "I wasn't heard". If he has a fair point, I add it before the decision. If he still escalates, Sushant and Anirudh get a clear page with both views. Escalation is a healthy part of governance, not a betrayal of it.

**Interviewer / CTO follow-up:** *The scoring comes out 51 to 49. What now?*

**Answer:** Then the scores aren't deciding; something else must. I'd look at the reversible option: which choice keeps the most future options open, and which has the cheaper migration path? I'd also ask which team has the capacity to lead the merge. A near-tie is a signal to decide on migration risk and people, and to say so openly in the ADR.

---

### Q44. Anirudh, the CEO, comes back from a conference and says: "I want AI everywhere in this company by next quarter." How do you respond?

**Short answer:** "Yes, and here's how we make it real rather than a slogan." I'd turn "everywhere" into three to five high-value use cases with measurable outcomes, give every other team a safe paved road to experiment, put a fast risk-tiered intake in front of customer data, and report value per use case, not number of pilots.

**Full answer:**

Never answer an enthusiastic CEO with "no" or "it's complicated". Answer with **"yes, and here's the shape"**. The CEO is really saying: *"I'm worried we're falling behind, and I want to see momentum."* Give him momentum he can measure.

**1. Translate "everywhere" into a portfolio.** In a week, with Tanuja and Gayatri, I'd list candidate use cases and score them on value, feasibility and risk:

```mermaid
quadrantChart
  title NexaCorp AI use cases, value against risk
  x-axis Low risk --> High risk
  y-axis Low value --> High value
  quadrant-1 Do carefully with evidence
  quadrant-2 Do now
  quadrant-3 Let teams self-serve
  quadrant-4 Avoid for now
  Claims summariser: [0.45, 0.85]
  Support reply drafts: [0.3, 0.7]
  Code assistants: [0.15, 0.6]
  Fraud signals: [0.6, 0.75]
  Auto claim decisions: [0.9, 0.6]
  Marketing copy: [0.25, 0.35]
  Premium finance scoring: [0.85, 0.5]
```

**2. Commit to three flagships for next quarter**, each with an owner and a business metric: claims summariser (handler minutes saved), support drafts (time to resolve), code assistants (lead time for change).

**3. Open the paved road for everyone else.** A governed AI platform with approved models, a gateway, content safety and cost tags, so any team can experiment safely in days. That's how you get "everywhere" without chaos.

**4. Put a fast front door on risk.** One intake form, four risk tiers, a two-day answer for low-risk cases. High-risk candidates under the EU AI Act, such as credit assessment of sole traders, get full review.

**5. Report value, not activity.** The quarterly update says "the claims summariser saved 1,800 handler hours (illustrative) this quarter", not "we have 40 pilots".

> 🔗 **Deep dive:** The intake, tiers and paved road are in [Chapter 8 · AI governance: a front door, not a wall](#ea-data-ai/h-ai-governance-a-front-door-not-a-wall) and [The AI platform as a paved road](#ea-data-ai/h-the-ai-platform-as-a-paved-road). Choosing the right project shape is in [Azure AI Playbook · Which project type am I?](#azure-project-types/h-which-project-type-am-i).

**What great candidates add:**
- They mention **data readiness** as the usual blocker: AI on data nobody owns fails slowly.
- They give the CEO a **one-line story** he can tell the board: "Three flagship AI products live, every team enabled safely."
- They budget for **AI running costs** per use case from the start.

**Red flags:**
- "AI is overhyped; we should wait."
- Launching 40 pilots with no value measures.
- No mention of customer data, privacy or regulation.

**Interviewer / CTO follow-up:** *Anirudh says, "Three is too few. Our competitor announced twelve." What do you say?*

**Answer:** "We can announce twelve, but I'd rather show you three that work. Announcements don't change our numbers; working products do. Meanwhile every team will have the platform to build their own, so by quarter-end we'll likely have more than twelve experiments running, and three proven ones we can stand behind publicly." Then I'd offer him a monthly demo, because CEOs want to see progress, not read about it.

**Interviewer / CTO follow-up:** *What's the biggest risk in your plan?*

**Answer:** Data, not models. If the claims data product isn't clean and owned, the summariser will be inaccurate and we'll lose trust in AI generally. So the plan includes the data owner and a data product for each flagship, and I'd rather delay a flagship by a month than launch it on data we can't vouch for.

---

## Part B · Governance, risk and trust

### Q45. Gayatri, the VP Product, tells the exec team that "architecture has become the bottleneck". She has data: releases needing architecture sign-off take 11 days longer. How do you respond?

**Short answer:** Thank her, because she's right that a bottleneck exists, and treat it as a design flaw in governance, not a communication problem. Then redesign: push reversible decisions back to teams, encode the standards in the paved road and in policy, keep human review only for the few decisions that are expensive to undo, and publish the queue's numbers every week so everyone can see it shrink.

**Full answer:**

The worst response is defensive: "Architecture review protects quality." It may, but if it adds 11 days to every release, product teams will route around it, and you're back to shadow IT. The best response starts with **"You're right, and here's what I'll change."**

**Diagnose first, in a week.** Pull the last two months of reviews and classify them:

| Kind of decision | Share of reviews (illustrative) | Reversible? | Needs a board? |
|---|---|---|---|
| Library or framework choice inside a service | 35% | Yes | No: the radar and paved road cover it |
| New service using paved-road components | 25% | Mostly | No: a template and an ADR are enough |
| New data store or messaging technology | 15% | Hard | Sometimes: only off-radar choices |
| Cross-team API or data contract change | 15% | Hard | Yes, but by the teams involved |
| New vendor, new regulated data flow, new region | 10% | Very hard | Yes |

Usually, most of the queue is reversible decisions that never needed a meeting.

**Redesign around reversibility.** Amazon's "one-way door, two-way door" idea is the best tool here. Two-way doors (reversible) are decided by teams, recorded in an ADR, and visible to everyone. One-way doors (expensive to undo) get proper review. The board's job shrinks to one-way doors and to improving the paved road so fewer decisions need review at all.

```mermaid
flowchart TB
  A["Team needs a decision"] --> B{"On the tech radar<br/>Adopt ring?"}
  B -->|"yes"| C["Team decides<br/>records an ADR"]
  B -->|"no"| D{"Reversible within<br/>a sprint?"}
  D -->|"yes"| E["Team decides<br/>ADR plus radar proposal"]
  D -->|"no"| F{"Regulated data, new vendor<br/>or cross-team contract?"}
  F -->|"no"| G["Advice process<br/>2 affected teams consulted"]
  F -->|"yes"| H["Architecture forum<br/>decision in 5 working days"]
  C --> R["ADR log<br/>visible to all"]
  E --> R
  G --> R
  H --> R
```

**Make the rules self-serve.** Encode standards in Azure Policy, pipeline checks and service templates, so compliance happens by default and doesn't need a reviewer. Every time the forum sees the same kind of question twice, the answer goes into the paved road.

**Publish the numbers.** Every week: number of decisions, median time to decision, share decided by teams versus the forum. Give Gayatri the dashboard. Nothing rebuilds trust faster than a bottleneck metric that the complainer can watch improve.

> 🔗 **Deep dive:** ADRs and the advice process are in [Chapter 3](#ea-adr-rfc); governance as code is in [Chapter 7](#ea-governance); the ARB-as-bottleneck story is in [Chapter 10](#ea-leading-influence).

**What great candidates add:**
- They agree an **SLA** for the forum (five working days) and a rule that silence means approval after the SLA.
- They make architects **join teams** for one-way-door decisions instead of reviewing them from outside.
- They measure the forum by **lead time and paved-road adoption**, not by number of reviews done.

**Red flags:**
- Defending the board's existence instead of its outcomes.
- "We just need better templates so teams submit higher-quality reviews."
- Removing all governance overnight to win popularity.

**Interviewer / CTO follow-up:** *You introduce ADRs and an Architecture Review Board, and within two months product teams complain that architecture has become a bottleneck slowing down releases. How do you redesign your governance model on Monday morning?*

**Answer:** On Monday morning I'd do five things, in this order:

1. **Stop the queue today.** I'd announce that every review currently waiting on a reversible decision is approved, as long as the team records an ADR by Friday. That clears most of the backlog in one email and shows I mean it.
2. **Publish the decision rules.** One page: the radar and paved road decide most things; teams decide reversible choices with an ADR; the advice process covers cross-team impacts; the ARB, renamed an *architecture forum*, handles only one-way doors: new vendors, regulated data flows, new regions, new core technologies.
3. **Change the ARB's job.** It meets twice a week for 30 minutes instead of monthly, with a five-day SLA. Its second job is to turn repeated questions into paved-road defaults, so the next team doesn't need to ask.
4. **Embed architects.** Each domain gets a named architect who sits in the team's planning, so one-way-door decisions are shaped early rather than judged late.
5. **Measure and share.** A weekly dashboard of decision lead time and how many decisions teams made themselves, sent to Gayatri, Nitin and Sushant. I'd review it with them in four weeks and adjust.

The principle behind all five: governance should make the right thing **easy**, not make every thing **slow**.

**Interviewer / CTO follow-up:** *Jagdish, the CISO, objects: "If teams decide on their own, we'll lose control of security." How do you answer him?*

**Answer:** "You'll gain control, because the controls move from a meeting into the platform." Security standards become Azure Policy assignments and pipeline gates that apply to every deployment, not just the ones that reach the board. Anything touching regulated data still comes to the forum, where he has a seat. And I'd offer him a monthly report of policy exceptions, which gives him far better visibility than a review queue ever did.

**Interviewer / CTO follow-up:** *Six months later, a team makes a bad reversible decision that costs a month to unwind. Do you bring back the review?*

**Answer:** No. One month of rework on a reversible decision is the price of speed, and it's still cheaper than 11 days on every release. I'd run a blameless review, ask what the paved road or radar could have told them, and fix that gap. If the same kind of mistake happens three times, it's no longer reversible in practice, and that category moves up a level.

---

### Q46. A financial regulator's review finds that NexaCorp can't evidence that its payment service would recover within its stated tolerance during a severe disruption. The finding lands on your desk. What do you do?

**Short answer:** Own it, don't argue with it. Brief the executive team within a day, agree an accountable executive, and send the regulator a credible remediation plan with dates. Then do the real work: map the payment service end to end, including third parties; find the single points of failure; fund the fixes; and test them with severe but plausible scenarios, keeping evidence each time.

**Full answer:**

UK and EU financial regulators expect firms like NexaCorp to identify their **important business services**, set a **tolerance** for how long each can be disrupted, map everything those services depend on (people, technology, data and third parties) and **test** that they can stay within tolerance. In the UK this is the operational resilience regime; in the EU, the Digital Operational Resilience Act (DORA) applies to many financial entities. Check which rules apply to your firm and their current details.

The finding means the regulator doesn't believe NexaCorp's evidence. Usually, it's right.

**Week 1: own and organise.**
- Brief Sushant, Jagdish and the COO the same day, with a one-page summary: what was found, what's at risk, and what we'll propose.
- Agree the **accountable executive** (often the COO or CTO) and a programme lead. That's frequently the EA, because this is a cross-cutting mapping problem.
- Draft the response with legal and compliance. Tone: we agree, here's our plan, here's how you'll see progress.

**Weeks 2–6: map the service honestly.** Use the capability map to trace "take a card payment" from customer to settlement:

```mermaid
flowchart LR
  C["Merchant checkout"] --> FD["Azure Front Door"]
  FD --> API["Payments API<br/>UK South only"]
  API --> AUTH["AuthPilot<br/>identity SaaS"]
  API --> LED["LedgerOne<br/>single instance"]
  API --> PSP["Card scheme<br/>gateway"]
  LED --> DB["Azure SQL<br/>no tested failover"]
  API --> NH["NotifyHub<br/>receipts"]
```

The map exposes the problems: a single region, a ledger database whose failover has never been tested, and two SaaS dependencies with no exit or fallback plan.

**Months 2–6: fix and fund.** Prioritise by what breaks the tolerance: tested database failover first, a second region for the payments API next, and a degraded mode in which payments are accepted but receipts are queued if NotifyHub fails. Each fix gets an ADR, a cost and a test.

**Ongoing: test and evidence.** Run scenario tests: region loss, ledger corruption, an identity provider outage. Record the results, including the failures. Regulators trust a firm that finds its own weaknesses more than one that claims to have none.

> 🔗 **Deep dive:** RPO, RTO, the DR ladder and failover runbooks are in [System Design · Ch 11 · The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) and [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days). Compliance as code is in [Chapter 7](#ea-governance).

**What great candidates add:**
- They treat **third parties** as part of the service: contracts, exit plans and concentration risk.
- They link the finding to the **capability map**, so resilience becomes part of normal architecture work, not a one-off project.
- They put **board reporting** in the plan, because the board is usually accountable for resilience in these regimes.

**Red flags:**
- Arguing with the regulator's interpretation in the first response.
- A plan that's all technology and no testing evidence.
- Hiding the finding from the board until it's fixed.

**Interviewer / CTO follow-up:** *Kamini says the second region costs too much. How do you decide?*

**Answer:** Start from the tolerance, not the technology. If the tolerance is four hours and a well-tested warm standby in a second region meets it, we don't need active-active. I'd show her two or three options on the DR ladder with cost and recovery time for each, and a clear line showing which ones meet the tolerance. The cheapest option that meets it, with evidence, is the answer. The cost of a regulatory breach belongs in the comparison too.

**Interviewer / CTO follow-up:** *How do you stop this happening again for other services?*

**Answer:** Make resilience a property of the paved road and the architecture process. Every important business service has a named owner, a mapped dependency chain in the EA repository, a tolerance, and a test date. New dependencies on important services need an ADR that includes the resilience impact. And I'd add "days since last successful recovery test" to the quarterly exec report.

---

### Q47. At 22:40 on a Thursday, the security team finds that a storage account holding customer documents was publicly readable for six days. How do you run the communication with executives?

**Short answer:** Separate running the incident from communicating about it. The incident commander runs the technical response; a named communications lead (often the CISO or a delegate) briefs executives on a fixed schedule with three things every time: what we know, what we don't know yet, and when the next update is. Start the regulatory clocks immediately, because a personal data breach may need reporting to the regulator within 72 hours.

**Full answer:**

Executives don't need detail in an incident. They need **confidence that it's being handled, honest uncertainty, and decisions they must make**. The worst failures in incident communication are silence, false certainty and surprises.

**The first hour.**
- The incident commander (from security operations) contains the exposure: public access off, keys rotated, logs preserved.
- Jagdish, as CISO, briefs Sushant and Anirudh by phone within the hour. Not with a polished message, but a quick one: "Customer documents were publicly readable for up to six days. Access is now closed. We're working out whether anyone downloaded them. Next update at 07:00."
- Legal and the DPO are told, because the 72-hour GDPR clock for notifying the supervisory authority starts when we become **aware** of a personal data breach.

```mermaid
sequenceDiagram
  participant IC as Incident commander
  participant CISO as Jagdish, CISO
  participant EX as CEO and CTO
  participant DPO as DPO and legal
  participant REG as Regulator
  IC->>CISO: Exposure confirmed, access closed at 22:55
  CISO->>EX: Known, unknown, next update 07:00
  CISO->>DPO: Possible personal data breach, clock started
  IC->>CISO: Logs show 3 external IP reads
  CISO->>EX: 07:00 update, decision needed on customer notice
  DPO->>REG: Initial notification within 72 hours
  EX-->>CISO: Approve customer notice and support script
  CISO->>EX: Daily update until closed
```

**The update format.** Every update has the same four lines:

1. **What we know:** facts only, with times.
2. **What we don't know yet**, and when we expect to.
3. **Decisions needed** from executives, with a recommendation.
4. **Next update** time.

**My role as EA** is usually not to run the incident. It's to help with the **blast radius** ("which other storage accounts look like this?"), the **systemic fix** ("why could this happen at all?"), and the executive story afterwards. At NexaCorp, the systemic fix is an Azure Policy assignment that denies public blob access across all landing zones, plus a Defender for Cloud recommendation tracked to zero.

> 🔗 **Deep dive:** The incident response playbook is in [Services · Ch 10 · First, stop the bleeding: the incident response playbook](#services-security/h-first-stop-the-bleeding-the-incident-response-playbook). Policy guardrails at scale are in [Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

**What great candidates add:**
- They know the **regulatory clocks**: GDPR's 72 hours to the supervisory authority, and others that may apply, such as payment or financial-services incident reporting (check which apply).
- They prepare the **customer support script** before any customer notice goes out.
- They run a **blameless review** that leads to a control, not a culprit.

**Red flags:**
- Waiting until all the facts are known before telling executives.
- Saying "no data was accessed" before the logs have been checked.
- Naming the engineer who made the mistake in the executive briefing.

**Interviewer / CTO follow-up:** *Anirudh asks, "Can we just not tell anyone? It was probably nobody." What do you say?*

**Answer:** "We don't get to decide that on a probability. If personal data was exposed and there's a risk to people, we're legally required to notify the regulator, and possibly customers. Not notifying when we should have is far worse for us than the breach itself. What we *can* do is make sure the notice is accurate, calm and comes with clear help for customers." Then I'd make sure the DPO's assessment drives the decision, not my opinion or his.

**Interviewer / CTO follow-up:** *Two weeks later, the board asks, "How do we know this won't happen again?" What's your answer?*

**Answer:** Three layers of evidence. **Prevention:** a deny policy across all subscriptions, so a public storage account can't be created. **Detection:** Defender for Cloud posture alerts routed to on-call, tested monthly. **Proof:** a monthly compliance report showing zero exceptions, and an annual external test. I'd also say honestly that no control is perfect, and that what we've changed is how fast we'd detect and contain the next one.

---

### Q48. When do you say no to the CEO, and how do you do it?

**Short answer:** Rarely, and never to the goal. I say no to a **method** when it creates risk the CEO hasn't seen: legal, security, or a cost that outweighs the benefit. I do it privately, early, with data and at least one alternative that achieves what he actually wants. If he still decides to go ahead and it's legal and safe, I commit fully and record the decision. If it isn't legal or safe, I escalate and don't move.

**Full answer:**

At NexaCorp, Anirudh comes back from a meeting with a large partner bank. He's promised them a white-labelled version of NexaCorp's payments product **in eight weeks**, running in a dedicated environment with their branding and some custom features. The only way to hit eight weeks is to fork the codebase.

A fork would give NexaCorp two products to maintain forever, double the PCI scope, and slow every future release. That's a "no" to the method. But the goal, winning the partner, is good.

**How I say it:**

1. **Privately and fast.** Same day, in his office, not in the exec meeting.
2. **Goal first.** "I want us to win this partner. Let's work out how we get there without a problem that costs us more than the deal."
3. **Consequences in his language.** "A fork means every feature we build costs roughly double, our PCI audit scope doubles, and in a year we'll be slower for every customer, including this partner."
4. **Options, not just objections.**

| Option | Time to first value | Long-term cost | Risk |
|---|---|---|---|
| Fork the codebase | 8 weeks | Very high: two products forever | High: PCI scope, drift |
| Multi-tenant branding on the existing platform | 12 weeks | Low | Low |
| Phased: branded portal in 8 weeks, custom features by week 16 | 8 weeks for the visible part | Low to medium | Medium: needs partner agreement |

5. **A recommendation.** "Option 3. The partner sees their brand live in eight weeks. Custom features follow behind feature flags on our single platform."
6. **Then let him decide.** He's the CEO. If he hears the trade-offs and still chooses something I wouldn't, and it's legal and safe, I commit fully: "disagree and commit". I record it in an ADR, including the risks I raised, so the decision and its context are visible later.

```mermaid
flowchart TB
  A["CEO request"] --> B{"Illegal, unsafe or<br/>a regulatory breach?"}
  B -->|"yes"| X["Say no clearly<br/>escalate if needed"]
  B -->|"no"| C{"Hidden cost or risk<br/>he hasn't seen?"}
  C -->|"no"| Y["Say yes<br/>deliver it"]
  C -->|"yes"| D["Private conversation<br/>goal, cost, options"]
  D --> E{"He still chooses<br/>the risky option?"}
  E -->|"no"| Z["Deliver the<br/>better option"]
  E -->|"yes"| W["Disagree and commit<br/>record it in an ADR"]
```

> 🔗 **Deep dive:** Framing technical risk in business language is in [Chapter 9 · Writing and presenting for executives](#ea-exec-communication).

**What great candidates add:**
- They distinguish **"no, because it's wrong"** (legal and safety lines, which they hold) from **"no, because there's a better way"** (a negotiation).
- They protect the CEO's **promise to the partner** as part of the solution.
- They keep a **track record**: they say no rarely, so it carries weight when they do.

**Red flags:**
- "I'd just do what the CEO says. It's his company."
- "I'd refuse and let him find someone else to do it."
- Saying no in public, in front of his team.

**Interviewer / CTO follow-up:** *Anirudh says, "I hear you, but we're doing the fork." What do you do the next morning?*

**Answer:** Make the fork as safe as possible. Contain it: a separate repository with a clear owner, a written plan to merge back by a date, and a budget line for the extra maintenance so the cost is visible. I'd tell the team the decision and the reasons, without undermining him. In three months, I'd report the actual cost against the estimate, factually, so the next decision is better informed. That's not "I told you so"; it's how organisations learn.

**Interviewer / CTO follow-up:** *What if the CEO asks you to quietly delay a security fix until after a funding round?*

**Answer:** That one I wouldn't do quietly. If the vulnerability is exploitable and exposes customer data, delaying it secretly could mean misleading investors and failing our obligations to customers. I'd tell him that plainly, propose the fastest safe fix, and if he insisted, I'd take it to the CISO and, if necessary, the board's risk committee. There's a difference between disagreeing on a trade-off and hiding a risk. I'll do the first gracefully; I won't do the second.

---

## Part C · Bets, vendors and money

### Q49. Two years ago, NexaCorp bet on ClaimFlow, a claims platform vendor, for all claims handling. It hasn't delivered: outages, a stalled roadmap and rising prices. How do you exit?

**Short answer:** Admit the bet failed, early and plainly, and separate the decision to exit from the plan to exit. Then exit gradually: put an anti-corruption layer between NexaCorp and ClaimFlow, move capabilities out one at a time behind it, keep the contract alive until the last one is moved, and secure your data and the commercial terms before you announce anything to the vendor.

**Full answer:**

A failed vendor bet hurts twice: once in operations and once in pride. The people who chose ClaimFlow are still in the building, possibly including your boss. So the first job is to **make it safe to admit the mistake**.

**1. Frame it as new information, not blame.** "Two years ago, ClaimFlow was a reasonable bet on the information we had. The vendor's roadmap and reliability have changed since. Our job is to respond to the facts we have now."

**2. Quantify the cost of staying.** Executives need a comparison, not a feeling:

| Cost of staying (per year, illustrative) | Cost of leaving (one-off, illustrative) |
|---|---|
| Licence rises: +£180K | Migration engineering: £600K |
| Outage impact: about 40 hours, about £250K in handler time and complaints | Parallel running: £150K |
| Workarounds built by two teams: £300K in engineering time | Data migration and validation: £120K |
| Roadmap features we can't get: hard to price, but real | Training and change: £80K |

A payback of two to three years with lower risk is usually enough for a CFO, especially if staying has a rising trend.

**3. Secure your position before you announce.** Before the vendor knows, check the contract: notice periods, termination fees, **data export rights and formats**, and transition assistance clauses. Test a full data export. If the vendor won't give you your data cleanly, you need to know now, not in month 9.

**4. Exit gradually behind an anti-corruption layer.** Don't plan a big-bang cutover of the whole claims operation.

```mermaid
flowchart LR
  U["Claims handlers<br/>and partner APIs"] --> ACL["Claims API<br/>anti-corruption layer"]
  ACL --> CF["ClaimFlow<br/>shrinking"]
  ACL --> N1["First notice of loss<br/>new service"]
  ACL --> N2["Claim payments<br/>new service"]
  ACL -.-> N3["Assessment workflow<br/>next wave"]
  CF -->|"data sync during<br/>transition"| DP["Claims data product"]
  N1 --> DP
  N2 --> DP
```

Every caller talks to NexaCorp's own claims API. Behind it, capabilities move out one by one, starting with the one that hurts most or is easiest to replace. ClaimFlow shrinks until it can be switched off.

**5. Decide build, buy or a different vendor per capability.** Exiting ClaimFlow doesn't mean building everything. First notice of loss might be built; document handling might be bought from a narrower vendor.

**6. Learn from it.** The ADR that chose ClaimFlow gets updated to "Superseded", with a link to the exit ADR. Future vendor ADRs must include an **exit plan** and a test of data export before signing.

> 🔗 **Deep dive:** The anti-corruption layer and strangler fig are in [Design Patterns · Ch 6 · Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer). Vendor selection with exit costs is in [Chapter 4 · Build vs buy vs open source](#ea-build-buy).

**What great candidates add:**
- They keep the vendor relationship **professional**: you'll need their cooperation for the transition.
- They negotiate a **shorter renewal or month-to-month terms** before announcing the exit.
- They check for **sunk-cost thinking** in the room, and name it gently.

**Red flags:**
- "We'll just rebuild claims in-house over the next year."
- Blaming the person who chose the vendor.
- Announcing the exit before checking data rights and notice periods.

**Interviewer / CTO follow-up:** *The executive who championed ClaimFlow is now your peer, and resists. How do you handle it?*

**Answer:** Privately, with respect for the original decision. I'd show them the data before anyone else and ask for their help: they know the vendor and the contract better than anyone. Often the champion is relieved to have a way out that doesn't make them the villain. If they still resist, I'd bring the comparison to Sushant with their objections fairly stated, not edited out.

**Interviewer / CTO follow-up:** *ClaimFlow offers a 30% discount to stay. Does that change your answer?*

**Answer:** It changes the numbers, so I'd re-run them. But price wasn't the main problem; reliability and roadmap were. A discount doesn't fix outages. If the discount comes with contractual service levels, penalties and roadmap commitments, it's worth considering as a bridge while we exit the most painful capabilities first. I wouldn't let a discount reset the clock on an exit we've already justified.

---

### Q50. Should NexaCorp build or buy its pricing and underwriting engine for small-business insurance?

**Short answer:** Build the part that differentiates and buy the rest. Pricing and underwriting rules for small businesses are likely NexaCorp's competitive edge, so the decision logic and data should be ours. But the commodity parts around it, such as the rules runtime, document generation and payment collection, should be bought or used as managed services. Test the claim of "differentiator" with evidence before committing.

**Full answer:**

"Build what differentiates, buy what doesn't" is easy to say and hard to apply, because every team believes its area differentiates. So the first job is to **test that claim**.

**1. Is it really a differentiator?** Ask three questions:
- Do customers choose us because of it? (Faster quotes, fairer prices for niche trades, instant cover.)
- Would a competitor using the same vendor get the same advantage? If yes, it isn't a differentiator.
- Does it change often, driven by our own data and learning? Differentiators evolve; commodities stabilise.

For NexaCorp, the answer is yes on all three: instant quotes for micro-businesses, using payments data that competitors don't have, is the company's edge.

**2. Map it on the evolution axis.** A Wardley-style view separates the layers:

```mermaid
quadrantChart
  title Pricing engine components, evolution against differentiation
  x-axis Custom built --> Commodity
  y-axis Low differentiation --> High differentiation
  quadrant-1 Rare, check again
  quadrant-2 Build and own
  quadrant-3 Buy or reuse
  quadrant-4 Buy as a service
  Risk models using payments data: [0.15, 0.9]
  Pricing rules and appetite: [0.3, 0.8]
  Quote journey: [0.45, 0.6]
  Rules engine runtime: [0.7, 0.3]
  Document generation: [0.85, 0.15]
  Payment collection: [0.9, 0.2]
```

**3. Decide per layer.**
- **Build:** the risk models, pricing rules and the data pipeline that feeds them. This is where the learning happens.
- **Buy or use managed services:** a rules engine runtime, document generation, payment collection, and the commodity parts of the policy administration system.
- **Insist on owning the data and the rules,** even inside bought components: rules must be exportable and versioned.

**4. Account for regulation.** Pricing decisions affect customers and are watched by regulators. Building means owning model governance: explainability, fairness testing and evidence. Some pricing uses may also fall under AI regulation if they involve natural persons. Budget for that whichever way you go.

**5. Count the full cost of building.** A team of eight engineers for at least two years, plus run costs, plus model governance. If the edge is worth more than that, build. NexaCorp's case: faster quoting lifts conversion by a few points on a large funnel, which is worth far more than the team's cost (illustrative, but the shape is common).

> 🔗 **Deep dive:** The full build vs buy method and scorecard are in [Chapter 4 · Build vs buy vs open source](#ea-build-buy). Wardley mapping is in [Chapter 5](#ea-tech-strategy). AI governance for pricing models is in [Chapter 8 · Risk tiering: four tiers, mapped to the law](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law).

**What great candidates add:**
- They separate **"build the logic"** from **"build the platform"**: you can own the logic on bought infrastructure.
- They set a **review trigger**: if a vendor product catches up, revisit.
- They plan for **talent**: building a differentiator needs people who stay, so it affects hiring and retention plans.

**Red flags:**
- "Always buy; we're not a software company." (NexaCorp is one, whether it likes it or not.)
- "Always build; vendors lock you in."
- No mention of data ownership or regulatory evidence.

**Interviewer / CTO follow-up:** *A vendor offers a configurable pricing engine with "AI built in" for a fraction of the cost. Kamini likes it. What do you say?*

**Answer:** I'd take it seriously and run a proof of value with our own data and our hardest pricing scenarios. If it can express our rules and use our payments signals as well as we can, it might be right for the runtime. But I'd check three things: who owns the models trained on our data, whether we can export the rules and history if we leave, and whether we can explain its decisions to a regulator. If any answer is "no", it's cheap now and expensive later.

**Interviewer / CTO follow-up:** *How do you know, in a year, whether the build was the right call?*

**Answer:** Agree the measures now: quote-to-bind conversion, time to launch a new trade or product, loss ratio on new segments, and cost per quote. If after a year we're not changing pricing faster than we could with a vendor, or conversion hasn't moved, the build isn't delivering its edge, and we should say so.

---

### Q51. Sushant, the CTO, wants a three-year plan to modernise onto Azure PaaS with a second region. Kamini, the CFO, wants cloud costs cut by 25% this year and asks whether cloud is worth it at all. You're asked to recommend a cloud strategy. What do you do?

**Short answer:** Don't pick a side; reframe the conflict around unit economics and risk. Both are partly right: the CTO about long-term agility and resilience, the CFO about waste and accountability. I'd propose a plan that funds modernisation from savings: cut waste first, which is quick and uncontroversial; commit to discounts on steady workloads; then modernise in waves where each wave shows a lower cost per customer or lower risk.

**Full answer:**

This is a conflict between two of your most important stakeholders, and one of them is your boss. If you side with the CTO, the CFO sees architecture as a cost centre that ignores money. If you side with the CFO, your boss feels undermined. The way through is to **change the question** from "spend more or spend less?" to "what does each pound buy?"

**1. Talk to each separately first.** Ask Sushant what outcome he needs: resilience for the regulator, faster delivery, fewer outages? Ask Kamini what she needs: a lower absolute number this year, or confidence that spend is under control and tied to value? Usually the CFO's real need is **predictability and accountability**, and the CTO's is **resilience and speed**. Those aren't in conflict.

**2. Build one shared picture.**

| Bucket (illustrative) | Share of £400K a month | Action | Owner |
|---|---|---|---|
| Waste: idle, oversized, orphaned | 25% | Remove in 90 days | Teams, with FinOps |
| Steady workloads without commitment discounts | 20% | Savings plans and reservations | FinOps and platform |
| Legacy hosting of LedgerOne on IaaS | 20% | Modernise in waves | Platform and domains |
| Growth that tracks customers | 35% | Keep, track unit cost | Product teams |

**3. Sequence it so savings fund modernisation.**

```mermaid
sequenceDiagram
  participant CFO as Kamini, CFO
  participant EA as You
  participant CTO as Sushant, CTO
  participant FO as FinOps lead
  EA->>FO: Size waste and commitment savings
  FO-->>EA: About 25 to 30 percent, illustrative
  EA->>CFO: Savings plan in 2 quarters, unit-cost tracking
  EA->>CTO: Modernisation waves funded from part of the savings
  CFO-->>EA: Agree if spend per customer falls each quarter
  CTO-->>EA: Agree if resilience work starts this year
  EA->>CFO: Quarterly unit-cost report
  EA->>CTO: Quarterly modernisation progress
```

**4. Make the second region a risk decision, not a technology preference.** Show the cost of a warm standby against the regulatory and outage risk it removes. If the payments service's tolerance needs it, it's a cost of doing business. If not, a cheaper recovery option may do.

**5. Answer "is cloud worth it?" honestly.** For variable, fast-changing workloads, the cloud's speed and elasticity are worth a premium. For a few steady, predictable workloads, other options can be cheaper. A credible strategy says where each applies, rather than "cloud for everything" or "cloud is too expensive".

> 🔗 **Deep dive:** Commitment discounts, showback and unit economics are in [Chapter 6 · FinOps and cloud economics on Azure](#ea-finops). DR options by cost are in [System Design · Ch 11 · Choosing a DR strategy](#sd-multi-region/h-choosing-a-dr-strategy).

**What great candidates add:**
- They give both executives a **shared metric**, such as cloud cost per active customer, so they stop arguing about the total.
- They make sure neither executive is **surprised** in the meeting where the strategy is presented.
- They write it as a strategy **memo** with options, not a slide deck that hides the trade-offs.

**Red flags:**
- Siding with the boss by default.
- Treating the CFO's concern as "not understanding technology".
- A strategy that promises both a 25% cut and a large new investment in the same year, without showing how.

**Interviewer / CTO follow-up:** *Kamini insists on a 25% absolute cut this year, no matter what. What do you tell Sushant?*

**Answer:** That a 25% cut is likely achievable from waste and commitments alone, if the teams act, so modernisation can still start, more slowly. I'd show him which waves fit inside the reduced budget and which move to next year, and I'd ask him which matters most, so he makes the trade-off, not me. Then both get a quarterly report on the same page.

**Interviewer / CTO follow-up:** *Savings plans lock in three years of spend. Kamini worries that's the opposite of flexibility. How do you size the commitment?*

**Answer:** Commit only to the floor of usage we're confident we'll keep, typically a portion of the steady baseline, not the peak or the planned growth. Start with a one-year term where the discount difference is small, and ladder commitments over time. The FinOps hub data on the last six to twelve months of usage tells us the floor. Over-committing turns a discount into a liability.

---

### Q52. The modernisation of LedgerOne will take three years and about £6M (illustrative). How do you get it funded, and keep it funded?

**Short answer:** Don't ask for £6M. Ask for the first wave, with a measurable business outcome in six months, and fund the rest as a series of stage gates, each one earned by results. Tie every wave to money (cost avoided, revenue enabled) or risk (regulatory, resilience), report progress in those terms, and keep the programme small enough that a budget cut slows it rather than kills it.

**Full answer:**

Multi-year modernisation programmes die in year 2, when the excitement fades, the sponsor moves on and the CFO asks what's been delivered. The way to survive is to make the programme **look like a series of small, successful investments**, because that's what it should be.

**1. Frame it as a portfolio of bets, not a project.**

```mermaid
gantt
  title LedgerOne modernisation funded in stage gates
  dateFormat YYYY-MM-DD
  axisFormat Q%q
  section Wave 1, approved
    Policy read API and data product :w1, 2027-01-01, 120d
    Gate 1 review :milestone, g1, 2027-05-01, 0d
  section Wave 2, gated
    Payments ledger extraction :w2, 2027-05-01, 180d
    Gate 2 review :milestone, g2, 2027-11-01, 0d
  section Wave 3, gated
    Billing and renewals :w3, 2027-11-01, 240d
    Gate 3 review :milestone, g3, 2028-07-01, 0d
  section Wave 4, gated
    Decommission LedgerOne :w4, 2028-07-01, 150d
```

The dates only make the chart draw; read them as waves across three years.

**2. Give each wave a business case in money or risk.**

| Wave | Outcome | Money or risk measure (illustrative) |
|---|---|---|
| 1 · Policy read API | New products can read policy data without touching LedgerOne | Two product launches no longer blocked; 30% fewer LedgerOne incidents |
| 2 · Payments ledger | Ledger off the legacy database | Removes the biggest operational-resilience gap; licence saving £400K a year |
| 3 · Billing and renewals | Renewal changes ship in days, not months | Retention up through faster pricing changes |
| 4 · Decommission | LedgerOne switched off | Hosting and licence £900K a year saved; security risk removed |

**3. Use a funding model that matches the work.** Product-style funding (a persistent team with a quarterly budget, measured on outcomes) suits modernisation better than a fixed project budget. If the finance process insists on projects, use gated tranches.

**4. Protect against the classic killers.**
- **Sponsor leaves:** have two sponsors, the CTO and a business executive, such as the COO.
- **Budget cut:** each wave delivers value on its own, so stopping after wave 2 still leaves the business better off.
- **Scope creep:** a modernisation is not a rewrite with new features. New features go through product prioritisation.
- **Invisible progress:** a quarterly one-page report with the money and risk measures, not story points.

> 🔗 **Deep dive:** Writing the business case for executives is in [Chapter 9](#ea-exec-communication), including why Kamini rejected a £500K refactor pitched in terms of coupling. Strangling the legacy system safely is in [Services · Ch 2 · Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).

**What great candidates add:**
- They pick wave 1 to be **fast and visible**, even if it isn't the most important technically.
- They show the **cost of doing nothing**, which is rising: licence, incidents, people who can maintain the old system leaving.
- They make it **easy for the CFO to say yes**: small first commitment, clear gates, a way to stop.

**Red flags:**
- Asking for the full £6M up front with a three-year Gantt chart.
- Measures like "percentage of code migrated".
- No plan for running old and new in parallel.

**Interviewer / CTO follow-up:** *Halfway through wave 2, the board cuts the technology budget by 15%. What do you do?*

**Answer:** Protect what's half-built from becoming waste. I'd finish wave 2's current increment, because stopping mid-extraction leaves two half-systems, which is worse than either. Then I'd slow wave 3, not cancel it, and show the board what the cut defers and what it costs: for example, the LedgerOne licence renewal we'll now have to pay for another year. A cut is a decision the board is entitled to make; my job is to make its consequences visible.

**Interviewer / CTO follow-up:** *How do you keep engineers motivated on a three-year modernisation?*

**Answer:** Visible wins and real ownership. Each wave ends with something switched off or something new launched, and we celebrate both. The teams own the new services they build, not just the migration tasks. And the modernisation team rotates people with product teams, so nobody spends three years doing only migration work.

---

### Q53. The CFO asks, "What's the return on our enterprise architecture function?" How do you measure the ROI of EA?

**Short answer:** Measure the outcomes EA is accountable for, not the artefacts it produces. Pick four or five business-facing measures, such as cost per customer, lead time for change, number of duplicate capabilities, risk findings closed and time to decision, set a baseline, and report the trend every quarter. Be honest that attribution is shared: EA influences these outcomes, it doesn't own them alone.

**Full answer:**

EA functions that measure themselves by documents produced, reviews held or models maintained get cut in the first downturn. The CFO's question is fair, and the answer must be in her language.

**1. Start with what EA is for at NexaCorp.** From [Chapter 1](#ea-what-is): help the business spend less on technology duplication, ship faster, and carry less risk. So measure those.

| Outcome | Measure | Baseline (month 1, illustrative) | Now (month 12, illustrative) |
|---|---|---|---|
| Lower cost | Cloud cost per active customer | £4.10 | £2.90 |
| Less duplication | Applications per business capability | 2.6 | 1.7 |
| Faster delivery | Change lead time, median | 9 days | 3 days |
| Faster decisions | Architecture decision time, median | 9 weeks | 4 days |
| Less risk | High-severity architecture risks open | 31 | 9 |
| Simpler estate | Databases and front-end frameworks | 30 and 5 | 19 and 2 |

**2. Put money on the biggest items.** Decommissioned applications save licences and hosting. Consolidated databases save run cost and people time. Avoided duplicate builds save engineering years. Add them up conservatively.

**3. Be honest about attribution.** EA doesn't cut the cloud bill on its own; FinOps and the teams do. Say that. "EA's role was to make the cost visible, set the standards and broker the decisions." A CFO trusts a modest, honest claim far more than a heroic one.

**4. Add leading indicators.** Paved-road adoption, percentage of decisions with ADRs, and the share of spend mapped to capabilities tell you whether future outcomes are on track.

```mermaid
flowchart LR
  subgraph lead["Leading indicators"]
    L1["Paved road adoption"]
    L2["Decisions with ADRs"]
    L3["Spend mapped to capabilities"]
  end
  subgraph lag["Business outcomes"]
    O1["Cost per customer"]
    O2["Lead time for change"]
    O3["Duplicate capabilities"]
    O4["Open high risks"]
  end
  L1 --> O2
  L1 --> O1
  L2 --> O3
  L3 --> O1
  L3 --> O3
  L2 --> O4
```

> 🔗 **Deep dive:** DORA metrics and how to measure delivery are explained in [Agentic SDLC · Ch 10 · Measuring what actually matters](#agentic-change-roi/h-measuring-what-actually-matters). The capability-to-spend mapping is in [Chapter 2](#ea-capabilities).

**What great candidates add:**
- They agree the measures **with the CFO in advance**, so the ROI conversation isn't a surprise exam.
- They report **cost avoided** separately from **cost saved**, and are conservative about the first.
- They include a **qualitative** measure, such as a quarterly survey asking engineering leaders whether architecture helps or hinders.

**Red flags:**
- "EA's value can't really be measured."
- Counting artefacts: number of diagrams, models or reviews.
- Claiming all the cloud savings as EA's own.

**Interviewer / CTO follow-up:** *Kamini says, "Those numbers would have improved anyway as we matured." How do you respond?*

**Answer:** "Some of them, probably. That's why I'd point to the specific decisions EA brokered and their measured effect: the payment service consolidation, the database retirements, the decision-time drop. And I'd invite her to pick one area where we test it: if EA stopped working on it for two quarters, would it still improve? Honest measurement includes being willing to be proven unnecessary somewhere."

**Interviewer / CTO follow-up:** *If you had to cut the EA team by half, what would you stop doing?*

**Answer:** I'd stop anything that doesn't move an outcome: maintaining detailed models of stable systems, reviewing reversible decisions, producing reference documents nobody reads. I'd keep capability mapping with owners, the decision process for one-way doors, the paved-road partnership with platform, and FinOps support. A smaller EA team that enables is more valuable than a larger one that inspects.

---

## Part D · Estate, organisation and people

### Q54. NexaCorp acquires a 120-person competitor with a completely different stack: AWS, a Python monolith, MongoDB and its own identity system. The board wants "synergies" within a year. How do you approach the technology integration?

**Short answer:** Integrate for the deal's value thesis, not for tidiness. First find out why we bought them (customers, product, people or technology), then protect that, secure the basics in the first 100 days (identity, security, compliance, data access), and integrate only where it creates value. Many acquired stacks should run side by side for a year or more, connected by APIs, while the teams keep shipping.

**Full answer:**

The most common M&A technology mistake is to start a big migration because two stacks "should" be one. That burns the acquired team's energy, slows their product and drives their best engineers out, often destroying the very value the deal was meant to buy.

**1. Start from the value thesis.** Ask the CEO and the deal team: why did we buy them?

| If we bought them for… | Integration priority | What to leave alone |
|---|---|---|
| **Customers** | Single sign-on for customers, cross-sell, billing | Their internal stack |
| **A product** | Keep it shipping; integrate it into our journeys by API | Their architecture |
| **People** | Retain key engineers; give them interesting work | Don't force a rewrite on day one |
| **Technology** | Integrate their tech into our platform deliberately | Their surrounding systems |

At NexaCorp, the competitor was bought for its **customers and its underwriting product for tradespeople**. So the product must keep shipping, and the customer journey must join up.

**2. The first 100 days: safety and access.**

```mermaid
flowchart TB
  subgraph d30["Days 1 to 30"]
    A1["Security baseline<br/>and access review"]
    A2["Joint incident<br/>process"]
  end
  subgraph d60["Days 31 to 60"]
    B1["Workforce identity<br/>joined in Microsoft Entra"]
    B2["Compliance gap check<br/>GDPR, PCI, SOC 2"]
  end
  subgraph d100["Days 61 to 100"]
    C1["Customer and product<br/>data shared by API"]
    C2["Integration roadmap<br/>by value"]
  end
  A1 --> B1
  A2 --> B2
  B1 --> C1
  B2 --> C2
```

- **Security baseline:** who has admin access, where are secrets, what's exposed to the internet? An acquired company is often the weakest link in the group.
- **Identity:** connect workforce identity early so people can collaborate and access can be revoked centrally.
- **Compliance:** PCI scope, GDPR records of processing, SOC 2 commitments. Find surprises before customers or auditors do.

**3. Integrate by API, not by migration.** The acquired product exposes APIs for policy data and quoting; NexaCorp's journeys call them. Customer data flows into the Customer 360 data product through the master data registry. Their stack stays on AWS for now.

**4. Decide the long-term platform with evidence.** After six to twelve months, decide whether to migrate to Azure, based on cost, skills and regulatory need, not on "one cloud is tidier". If the answer is "migrate", do it with the acquired team leading, as a strangler, product by product.

> 🔗 **Deep dive:** Joining identity across organisations is in [Design Patterns · Ch 12 · Gatekeeper, federated identity and health](#dp-ops-security). Master data across systems is in [Chapter 8 · Master and reference data](#ea-data-ai/h-master-and-reference-data-the-customer-with-six-definitions).

**What great candidates add:**
- They plan **retention** with HR for key engineers before announcing any technical change.
- They insist on a **"no forced migrations in the first six months"** rule to protect the acquired roadmap.
- They put the acquired estate in the **EA repository** within 60 days, so decisions are made on facts.

**Red flags:**
- "Day one: we migrate them to Azure and our microservices."
- Ignoring the acquired company's security and compliance posture.
- Synergy plans that assume cutting the acquired team's engineers.

**Interviewer / CTO follow-up:** *The board's synergy target assumes £1.5M a year of technology savings in year 1. You think that's unrealistic. What do you do?*

**Answer:** Tell the CFO and CEO early, with a breakdown: which savings are realistic in year 1 (duplicate SaaS licences, tooling, some hosting) and which need a migration that takes 18–24 months. I'd offer a phased target, and point out the risk of forcing year-1 savings: losing the engineers who keep the acquired product running. Better to reset a target in month 2 than miss it in month 12.

**Interviewer / CTO follow-up:** *The acquired CTO is talented but resists every integration step. How do you work with them?*

**Answer:** Treat them as a partner, not an obstacle. Give them a real role in the joint architecture forum and ownership of the integration roadmap for their product. Ask what they're protecting; it's often their team's autonomy and their product's quality, both legitimate. If we agree on the value thesis and the "no forced migration" rule, most resistance fades. If it doesn't, it becomes a leadership conversation for Sushant.

---

### Q55. NexaCorp runs 30 databases across 8 engines. How do you consolidate them, and how far?

**Short answer:** Consolidate to reduce risk and cost, not to reach a magic number. Classify the databases by business value and technical health, retire the dead ones, migrate the unsupported or unpatched ones first, and standardise new work on a small approved set of engines on the tech radar. Keep "one database per service" as a principle; consolidation is about fewer *engines and platforms*, not fewer databases.

**Full answer:**

"30 databases" sounds like a problem, but the number alone isn't. With microservices, many databases can be healthy, because each service owns its data. The real problems at NexaCorp are **eight engines** (more skills, patching and tooling to maintain), **four unsupported versions**, **three databases nobody owns**, and a **shared database** that five services write to directly.

**1. Inventory and classify.** For each database: owner, engine and version, business capability, classification, size, cost, and how many services use it.

**2. Use a TIME-style triage** (tolerate, invest, migrate, eliminate):

```mermaid
quadrantChart
  title NexaCorp databases, business value against technical health
  x-axis Poor technical health --> Good technical health
  y-axis Low business value --> High business value
  quadrant-1 Invest
  quadrant-2 Migrate
  quadrant-3 Eliminate
  quadrant-4 Tolerate
  LedgerOne SQL: [0.2, 0.9]
  Payments Azure SQL: [0.8, 0.85]
  Claims Cosmos DB: [0.7, 0.7]
  Old CRM MySQL: [0.15, 0.3]
  Reporting Postgres: [0.4, 0.55]
  Marketing MongoDB: [0.55, 0.2]
  Orphan test databases: [0.1, 0.05]
```

**3. Set the target engine set on the tech radar.** For example: Azure SQL for relational and transactional data, Cosmos DB for high-scale document workloads, Azure Database for PostgreSQL where open source matters, plus the analytics platform. Everything else moves to **Hold**: no new use.

**4. Sequence by risk.**
- **Eliminate** the orphans first: quick wins, less attack surface.
- **Migrate** unsupported versions next: that's a security and compliance risk today.
- **Untangle the shared database** carefully, service by service, with each service getting its own schema or database and an API in front.
- **Tolerate** healthy outliers until there's a natural reason to move them.

**5. Make the standard self-enforcing.** The paved road offers the approved engines as templates. Azure Policy can restrict which database resource types are allowed in application landing zones, with an exception process.

> 🔗 **Deep dive:** Why the shared database is a trap and how to split it is in [Services · Ch 3 · The shared-database trap](#services-data/h-the-shared-database-trap). Choosing the right engine per workload is in [System Design · Ch 5 · Polyglot persistence](#sd-storage-engines/h-5-polyglot-persistence). The tech radar is in [Chapter 5](#ea-tech-strategy).

**What great candidates add:**
- They distinguish **engine sprawl** (bad) from **database-per-service** (often good).
- They count the **people cost**: each extra engine needs skills for patching, backup, tuning and on-call.
- They plan **data migration validation**: row counts, checksums and parallel reads, not just a cutover date.

**Red flags:**
- "We'll consolidate into one big database."
- A target number of databases with no reason.
- Migrating healthy systems first because they're easy, while unsupported ones stay exposed.

**Interviewer / CTO follow-up:** *A team insists its use case needs a graph database, which isn't on the radar. What do you do?*

**Answer:** Ask for the evidence: what queries, at what scale, and have they tried the approved engines? If the case is real, it's an "Assess" or "Trial" on the radar, with the team owning operations and a review date. The radar isn't a ban; it's a default with a fair way in for new needs. What I won't accept is a new engine with no owner for its operations.

**Interviewer / CTO follow-up:** *How do you show Kamini the value of this work?*

**Answer:** In run cost and risk: licence and hosting saved from retired databases, hours of patching and on-call removed, and the number of unsupported versions down to zero. The last one matters to her too, because unsupported databases are a finding waiting to happen in the next audit.

---

### Q56. Sushant asks you to help restructure 22 engineering teams around value streams instead of technology layers. How do you do it without breaking delivery?

**Short answer:** Design the target from the value streams and the architecture together, because Conway's law means the team structure will shape the system. Use Team Topologies' four team types, move in waves rather than a big-bang reorganisation, keep on-call and ownership clear at every step, and measure flow before and after. Most importantly, involve engineers in the design: a reorganisation done to people fails more often than one done with them.

**Full answer:**

NexaCorp's teams are organised by layer: a front-end team, an API team, a database team, a payments-integration team. Every customer feature needs four teams to coordinate, which is why delivery is slow and why two teams ended up building the same payment service.

**1. Start from value streams.** From the capability map: quote and buy, pay and collect, claim, renew. Each value stream gets **stream-aligned teams** that can deliver end to end.

**2. Apply Team Topologies.**

```mermaid
flowchart TB
  subgraph streams["Stream-aligned teams"]
    S1["Quote and buy<br/>3 teams"]
    S2["Pay and collect<br/>4 teams"]
    S3["Claims<br/>4 teams"]
    S4["Renew and retain<br/>3 teams"]
  end
  P["Platform team<br/>paved road and landing zones"]
  E["Enabling team<br/>architecture and data"]
  CX["Complicated subsystem<br/>pricing models"]
  P -->|"X as a service"| S1
  P -->|"X as a service"| S2
  P -->|"X as a service"| S3
  E -.->|"facilitating"| S2
  E -.->|"facilitating"| S3
  CX -->|"X as a service"| S1
  CX -->|"X as a service"| S4
```

- **Stream-aligned** teams own a slice of a value stream end to end.
- A **platform** team (Ankita's) provides the paved road as a service.
- An **enabling** team, including architects and data specialists, helps stream teams adopt new practices, then steps back.
- A **complicated-subsystem** team owns the pricing models, which need specialist skills.

**3. Do the inverse Conway manoeuvre deliberately.** Decide the architecture you want (for example, one payments domain with clear APIs) and shape the teams to match. If two teams share a service, you'll get two half-owners; if one team owns two unrelated services, you'll get one neglected service.

**4. Move in waves.** Start with one value stream, such as pay and collect, where the pain is greatest. Learn, then move the next. At every step, check: does every service have exactly one owning team? Is every on-call rota covered?

**5. Measure flow.** Before and after: lead time for change, the number of teams involved per feature, deployment frequency, and an engineer survey. If flow doesn't improve after two quarters, revisit the design.

> 🔗 **Deep dive:** Conway's law and how architecture copies the org chart are in [Services · Ch 2 · Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart). Value streams and capability maps are in [Chapter 2](#ea-capabilities); leading change across autonomous teams is in [Chapter 10](#ea-leading-influence).

**What great candidates add:**
- They bring **HR and line managers** in early: reorganisations change people's managers, careers and sometimes contracts.
- They watch **cognitive load**: a stream team that owns too many services will slow down again.
- They let engineers **express preferences** for teams where possible; it's one of the cheapest ways to keep people.

**Red flags:**
- A big-bang reorganisation announced at an all-hands with no consultation.
- Designing teams without looking at the architecture, or the other way round.
- Leaving services without a clear owner "during the transition".

**Interviewer / CTO follow-up:** *The database team will disappear as a team. Its manager is upset. What do you do?*

**Answer:** Talk to him early and honestly, and give him a real choice. His team's skills are valuable: some could form the core of a data platform capability inside the platform team, others could join stream teams as the database experts, and he might lead the enabling work on database consolidation. The message is "your expertise is moving closer to where it's needed", and it must be true, not a euphemism.

**Interviewer / CTO follow-up:** *Three months in, lead time has got worse. Do you reverse it?*

**Answer:** Not yet. A dip during a reorganisation is normal, because people are learning new codebases and relationships. I'd check whether it's the dip or a design flaw: are stream teams waiting on another team for every change? If so, there's a missing platform capability or a wrongly split boundary, and I'd fix that. I'd set a clear checkpoint, say two quarters, and say in advance what result would make us change course.

---

### Q57. Your lead architect on the payments modernisation resigns halfway through. He holds most of the design in his head. What do you do?

**Short answer:** Stabilise, capture, redistribute, then fix the system that allowed one person to hold so much. Use the notice period to record decisions as ADRs and walk-throughs, not to finish more features. Spread ownership across two or three people, stretch a promising engineer like Saurabh with real support, and slow the programme if needed, rather than pushing on with lost knowledge.

**Full answer:**

A key-person departure is a test of whether your architecture practice is a system or a set of heroes. At NexaCorp, the lead payments architect has four weeks' notice and the strangler migration is half done.

**1. Have the honest conversation first.** Understand why he's leaving; sometimes it's fixable, and if it isn't, a respectful exit makes him far more willing to hand over properly. Agree that his notice period has one goal: **knowledge transfer**.

**2. Capture decisions, not documents.**

| Activity | Output | Time |
|---|---|---|
| List every open and recent decision | Backlog of ADRs to write | Week 1 |
| Record ADRs for the ten most important decisions | ADRs with context and rejected options | Weeks 1–2 |
| Recorded walk-throughs of the target architecture and the migration plan | Videos and a diagram set | Weeks 2–3 |
| Pairing on live decisions with the successors | Successors make, he reviews | Weeks 2–4 |
| Risk list: what he worries about most | A one-page risk register | Week 4 |

**3. Redistribute ownership.** Don't replace one hero with another. Split the role:

```mermaid
flowchart LR
  L["Departing lead architect"] --> S["Saurabh<br/>payments target design"]
  L --> M["Mohit's tech lead<br/>migration execution"]
  L --> Y["You<br/>stakeholders and decisions"]
  S --> F["Architecture forum<br/>review of one-way doors"]
  M --> F
```

**4. Stretch Saurabh, with support.** He's brilliant but blunt. This is his chance to grow into an architect, so give him the target design, pair him with you on stakeholder conversations, and agree explicitly what he decides alone and what comes to you.

**5. Re-plan honestly.** Tell Sushant and Nitin the programme may slow by a few weeks, and why. A small, honest delay is better than pressing on and making a one-way-door decision without the knowledge to make it well.

**6. Fix the system.** The real failure was that design lived in one head. From now on: ADRs for every significant decision, architecture walk-throughs recorded quarterly, and at least two people able to explain each critical system.

> 🔗 **Deep dive:** ADRs as organisational memory are in [Chapter 3](#ea-adr-rfc). Mentoring an engineer towards architect is in [Chapter 10](#ea-leading-influence).

**What great candidates add:**
- They check the **bus factor** across all critical systems, not just this one.
- They ask whether the departure reveals a **retention problem**: workload, career path, recognition.
- They keep the door open: good people sometimes come back, or become advisers.

**Red flags:**
- Asking the departing architect to "finish as much as possible" in the notice period.
- Hiring an external replacement and expecting them to absorb two years of context in a month.
- Hiding the impact on the timeline from the sponsor.

**Interviewer / CTO follow-up:** *Saurabh makes a strong design call, but delivers it so bluntly that Nitin's team is upset. How do you handle it?*

**Answer:** Separately and in private. I'd tell Saurabh the call was right and that the delivery cost him support he'll need later, with a specific example of what he said and a different way to say it. Then I'd help him repair it with Nitin's team, ideally by asking them for input on the implementation. Being right is half the job of an architect; being followed is the other half.

**Interviewer / CTO follow-up:** *Should you counter-offer to keep him?*

**Answer:** Only if the reason he's leaving is something we should fix anyway, such as pay below market or no career path, and only if it's fair to his peers. A counter-offer that only buys time usually fails within a year. The better investment is making sure no one person's departure can stall a programme again.

---

### Q58. NexaCorp sells to EU customers and uses AI in claims, fraud and premium finance. As CTO, design the AI governance programme in light of the EU AI Act.

**Short answer:** Inventory every AI system, classify each against the Act's categories with legal counsel, and run a single internal process: risk-tiered intake, a model and agent register, evidence scaled to risk, human oversight that works, and a paved AI platform that makes compliance the default. Treat the high-risk deadlines as fixed planning dates: under the Digital Omnibus, Regulation (EU) 2026/1744, Annex III obligations apply from 2 December 2027 and Annex I from 2 August 2028. Check EUR-Lex for later amendments.

**Full answer:**

**1. Know the law's shape.** The EU AI Act entered into force on 1 August 2024. Prohibited practices have applied since 2 February 2025, and general-purpose AI model obligations since 2 August 2025. The high-risk obligations were originally due from 2 August 2026, but the **Digital Omnibus, Regulation (EU) 2026/1744, in force since 27 July 2026**, moved them: **Annex III (stand-alone) high-risk systems from 2 December 2027**, and **Annex I (product-embedded) ones from 2 August 2028**. Check EUR-Lex for later amendments.

```mermaid
timeline
  title EU AI Act milestones for NexaCorp planning
  section Already applying
    1 Aug 2024 : Act in force
    2 Feb 2025 : Prohibited practices apply
    2 Aug 2025 : General-purpose AI rules apply
  section Digital Omnibus, Regulation 2026/1744
    27 Jul 2026 : Omnibus in force
    2 Dec 2027 : Annex III stand-alone high-risk obligations
    2 Aug 2028 : Annex I product-embedded high-risk obligations
```

**2. Classify NexaCorp's systems.** NexaCorp is mostly a **deployer**, using models through Microsoft Foundry and SaaS tools.

| System | Likely category, for legal to confirm | Why |
|---|---|---|
| Premium-finance creditworthiness for sole traders | Candidate **high-risk** (Annex III) | Creditworthiness assessment of natural persons |
| CV screener for hiring | Candidate **high-risk** (Annex III) | Recruitment and selection |
| Claims summariser | Not high-risk as designed | Summarises; human decides |
| Customer-facing support chatbot | **Transparency** duties | People must know they're talking to AI |
| Fraud signals agent | Generally not high-risk | Fraud detection is carved out of the credit item; check with counsel |
| Code assistants | Minimal | Internal developer use |

**3. Run one governance process, not two.** The internal tiers drive everything; the Act's categories are inputs to the tier.

```mermaid
flowchart TB
  A["AI use-case intake"] --> B{"Prohibited<br/>practice?"}
  B -->|"yes"| X["Stop"]
  B -->|"no"| C{"Annex III or Annex I<br/>candidate?"}
  C -->|"yes"| D["Tier 3<br/>legal classification"]
  C -->|"no"| E["Tier 0 to 2<br/>by internal risk"]
  D --> F["Risk management, data governance,<br/>logging, oversight, FRIA if required"]
  E --> G["Controls scaled to tier"]
  F --> R["Model and agent register"]
  G --> R
  R --> M["Monitoring and<br/>periodic review"]
```

**4. Build the evidence for high-risk candidates now.** As a deployer of a high-risk system, NexaCorp must use it according to the provider's instructions, assign competent human oversight, monitor it, keep logs, and in some cases inform affected people. Deployers assessing creditworthiness or pricing life and health insurance may also need a **fundamental rights impact assessment**. If NexaCorp builds its own credit model, it becomes a **provider**, with much heavier duties: risk management, data governance, technical documentation, conformity assessment and registration. That's a strategic decision, and it might change the build-vs-buy answer for premium finance.

**5. Use the standards as scaffolding.** ISO/IEC 42001 gives the management-system structure; the NIST AI RMF (Govern, Map, Measure, Manage) shapes the risk assessment. Jagdish's ISO 27001 machinery is reused.

**6. Put the controls in the platform.** The AI paved road, with Microsoft Foundry, content safety, evaluations, the AI gateway, Purview labels and DLP, and Azure Policy, makes most obligations default behaviour: logging, approved models, data minimisation and cost tracking.

> 🔗 **Deep dive:** The full programme, templates and Azure mapping are in [Chapter 8 · Risk tiering: four tiers, mapped to the law](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law), [The EU AI Act timeline](#ea-data-ai/h-the-eu-ai-act-timeline-with-the-hedge) and [The model and agent register](#ea-data-ai/h-the-model-and-agent-register-your-memory). The model-risk evidence pack for agents is in [Agentic SDLC · Tier 3 · Q52](#agentic-interview-tier3/h-q52-rekha-must-sign-off-the-agent-platform-under-apexbank-s-model-risk-policy-what-evidence-do-you-give-her).

**What great candidates add:**
- They separate **provider** and **deployer** duties, and spot when a build decision changes the role.
- They connect the Act to **GDPR**: Article 22, DPIAs and lawful basis still apply alongside it.
- They cover the **UK** too, where regulators such as the ICO and FCA apply existing rules to AI rather than a single AI law.

**Red flags:**
- "The deadline moved, so we can wait."
- Engineers self-classifying systems against the Act without legal review.
- A separate AI compliance bureaucracy that duplicates security, privacy and model governance.

**Interviewer / CTO follow-up:** *The Omnibus gives us until December 2027 for the high-risk systems. Gayatri asks why we're not just switching premium-finance scoring back on until then. What do you say?*

**Answer:** "Because the obligations are only part of the risk." GDPR's rules on automated decisions and fairness already apply, a biased credit decision harms a real person today, and the FCA expects fair treatment now. I'd propose switching it back on with a human making every decision, logging, and fairness testing in place, which is most of what the Act will require anyway. That gets the value back this quarter and makes December 2027 a formality instead of a scramble.

**Interviewer / CTO follow-up:** *How do you report AI governance to the board?*

**Answer:** One page, quarterly: number of AI systems by tier; the high-risk candidates and their readiness against the Annex III date; incidents and near misses; intake time for low-risk cases, so the board sees we're enabling as well as controlling; and AI cost per use case against value. Plus one sentence on any legal changes, noting that we check EUR-Lex for amendments.

**Interviewer / CTO follow-up:** *A team wants to fine-tune a general-purpose model on NexaCorp claims data and offer it to partners. Does that change anything?*

**Answer:** Potentially a lot. Making a model available to others under our name could make us a **provider**, and depending on the modification, there may be obligations tied to general-purpose AI models too. There are also GDPR questions about purpose and lawful basis for training on claims data. I'd send it through Tier 3 intake with legal, and ask the commercial question first: is this a business we want to be in?

---

## Questions to ask your interviewer

At executive level, your questions are part of the assessment. They show how you think about the role. Good ones:

- "What would make you say, a year from now, that hiring an enterprise architect was the right call?"
- "Where does architecture sit in decision-making today: who decides on a new vendor, a new region, a new core technology?"
- "What's the relationship between technology and finance like? Who owns the cloud bill?"
- "What was the last big technology decision that went wrong, and what did the organisation learn?"
- "How does the board hear about technology risk today?"
- "What's the one thing you'd like me not to change in my first six months?"

## Key takeaways

- **Lead with the answer, then the stakes, then the plan, then the people.** Executive answers live at the people step.
- **Translate everything into money, customers or risk.** Unit cost beats total cost; risk tolerance beats technology preference.
- **Depersonalise conflict.** Duplicate services, failed vendors and departing architects are system failures to fix, not people to blame.
- **Make governance self-serve.** Decide reversible things in teams, review only one-way doors, encode the rest in the platform, and publish the queue's numbers.
- **Say no to methods, not goals,** and always bring an option that gets the goal another way. Hold legal and safety lines without negotiation.
- **Fund big change in earned stages,** each delivering value on its own, so a budget cut slows the programme rather than kills it.
- **Measure EA by outcomes,** with honest attribution and leading indicators.
- **Run AI governance as one risk-tiered process.** Plan to the Digital Omnibus dates: 2 December 2027 for Annex III and 2 August 2028 for Annex I under Regulation (EU) 2026/1744, and check EUR-Lex for later amendments.

## Sources

- The Open Group, *The TOGAF Standard, 10th Edition* (2022).
- Matthew Skelton and Manuel Pais, *Team Topologies* (IT Revolution, 2019).
- Simon Wardley, *Wardley Maps* (published online and on Medium).
- Barbara Minto, *The Minto Pyramid Principle*.
- Michael Nygard, "Documenting Architecture Decisions" (2011), and adr.github.io.
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution, 2018), and dora.dev.
- FinOps Foundation (finops.org), the FinOps Framework and FOCUS.
- Microsoft Learn: Cloud Adoption Framework, Well-Architected Framework, Azure Landing Zones, Cost Management, the FinOps toolkit, Azure Policy, Microsoft Purview, Microsoft Foundry and Defender for Cloud.
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022), and Will Larson, *Staff Engineer* (2021).
- Amazon's narrative memos and "one-way door, two-way door" decision-making, as described in Amazon shareholder letters.
- Regulation (EU) 2024/1689, the EU Artificial Intelligence Act, and Regulation (EU) 2026/1744 (the Digital Omnibus); check EUR-Lex for later amendments.
- Regulation (EU) 2016/679 (GDPR), Articles 22, 33 and 35; Regulation (EU) 2022/2554 (DORA); UK operational resilience rules from the FCA and PRA (check which apply to your firm).
- ISO/IEC 42001:2023 and the NIST AI Risk Management Framework (AI RMF 1.0).
- Gartner's TIME model (tolerate, invest, migrate, eliminate), described generally.
