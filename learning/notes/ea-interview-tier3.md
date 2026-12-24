---
title: Interview bank · Tier 3, executive scenarios and CTO-level cases
track: Enterprise Architecture
date: 2026-12-02
summary: Eighteen questions about situations with senior leaders, Q41 to Q58. They run from your first 90 days and a £400K bill in a board meeting to leaving suppliers, takeovers, regulator findings, incidents, reorganising teams around value streams, EA ROI and AI governance under the EU AI Act. Each has model answers, red flags and hard CTO follow-ups.
---

Rajesh, the CEO, already has his coat on. A partner is waiting for him, and he asks for one sentence about the payments problem. Five good people in the room know everything about it, and nobody has the sentence.

Eighteen cases follow, and each one has money, risk and people in it. Practise them, and you can say that one sentence first, and then defend it.

## Learning objectives

After reading this page, you'll be able to:

- Plan your first 90 days in a troubled organisation.
- Answer leaders in words about money, customers and risk.
- Handle conflict between teams and leaders.
- Plan big bets, exits and funding in stages.
- Make changes to systems and teams without stopping delivery.

## In short

[Tier 1](#ea-interview-tier1) checked that you know the basic tools: ADRs, governance, capability maps and TOGAF. [Tier 2](#ea-interview-tier2) checked that you can use them on hard problems: FinOps, build or buy, strategy and modernisation. Tier 3 checks something else: **can a CEO, a CFO and a board trust you with the company's technology future?**

People ask these questions in final interviews for chief architect, head of architecture, VP Engineering and CTO jobs. Most have no technical answer at all. They are about money, people, risk, office politics and what you say in the room when it matters.

Every answer is based on **NexaCorp**. It is an insurance and payments platform for small businesses in the UK and EU. It has:

- about 900 staff, with 260 engineers in 22 teams;
- a cloud bill that reached £400K a month;
- 14 payment microservices that conflict with each other;
- 30 databases;
- senior leaders who are tired of architecture documents.

The questions are in four parts:

- **Part A · Taking over and setting direction:** Q41–Q44.
- **Part B · Governance, risk and trust:** Q45–Q48.
- **Part C · Bets, vendors and money:** Q49–Q53.
- **Part D · Estate, organisation and people:** Q54–Q58.

## How executive-level answers differ

At senior level, the interviewer asks "how would you build it?" At principal level, the question is "should we build it, and how would we know?" At executive (top leader) level, it becomes a bigger one. **"What will you do, who will you need to convince, what will it cost, and what will you tell the board?"**

Vikram, NexaCorp's CTO, explains the difference like this: *"A principal architect brings me the right answer. An executive brings me the right answer, the three people who'll resist it, the budget line it comes from, and the one sentence I can say to Rajesh."*

| Lens | Principal answer | Executive answer |
|---|---|---|
| **Frame** | The technical problem | The business result at risk, in money, customers or trouble with regulators |
| **Audience** | Engineers and architects | The CEO, CFO, board, regulators and engineers, each in their own words |
| **Options** | Technical options with trade-offs | Options with cost, risk, time and **who loses** in each |
| **Decision** | Recommends | Recommends, names who decides, and says what would change the recommendation |
| **People** | Mentions stakeholders | Maps who has power and interest, plans the talks in order, and protects people's dignity |
| **Money** | Estimates cost | Shows cost per unit, how it is paid for, payback time and what is cut to pay for it |
| **Time** | A roadmap | A set of steps that can be undone, each with a visible success in weeks, not quarters |
| **Failure** | Technical ways to fail | Ways the plan itself fails: lost sponsor (senior supporter), a key person leaves, budget cut, the regulator changes rules |

### The answer shape that works

Strong executive answers follow a clear shape. It is the Minto pyramid (conclusion at the top) with a plan added: **answer first, then reasons, then plan**.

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

> **Aha!** Most candidates start at step 3 and never reach step 8. Executives start at step 1 and **live** at step 8. If your answer does not name at least one person you would talk to first, it is still a principal-level answer.

### How these answers are scored

"I'd put an anti-corruption layer in front," says the candidate.

"Rajesh is still standing at the door," says Vikram. "What do I tell him?"

Interviewers for executive jobs usually score five things:

1. **Judgement when things are unclear:** do you decide with incomplete information, and say what would change your decision?
2. **Business sense:** can you talk about money, payback and risk without hiding behind engineering words?
3. **Influence:** do you have a plan for the people, not only the systems?
4. **Honesty:** do you say hard things clearly, including "no" and "I was wrong"?
5. **Communication:** could both the board and an engineer repeat your answer correctly?

Each question below has a **Short answer** (what you would say in the first 30 seconds) and a **Full answer**. It also has **What great candidates add**, **Red flags**, and two or three **Interviewer / CTO follow-ups** with answers.

---

## Part A · Taking over and setting direction

### Q41. You've just been made enterprise architect in a chaotic organisation: shadow IT, a ballooning cloud bill, duplicate services and an architecture document nobody reads. What do you do in your first 90 days?

> **The idea:** New architects earn trust by fixing something that hurts. Listen first, then show a result.

**Short answer:** Listen for 30 days. Deliver two visible successes by day 60. Set up a light way of working by day 90.

I would not write a target architecture first. I would build trust by fixing something that hurts, and make decisions visible with ADRs. I would link every step to a number the senior leaders already care about: cost, speed or risk.

**Full answer:**

The trap is to arrive with a framework. The last team at NexaCorp did that: a 40-page document, a nine-week review queue, and teams going around them. Your first job is to show that you are **not that team**.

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

**Days 1–30: listen and count.** I would hold about 30 one-to-one talks. I would start with:

- Vikram (my boss);
- Seema (who is responsible for the shock of the bill);
- Divya (who hates bottlenecks);
- the engineering managers who have been going around architecture.

I would ask three questions: what slows you down, what scares you, and what would you never let architecture touch? At the same time, I would count applications, databases, spend by subscription, and where decisions are written down. The result is a **one-page diagnosis**, not a 40-page one.

**Days 31–60: two visible successes.** Choose problems that hurt, that people can see, and that can be fixed in weeks:

- **Replace the review queue** with light ADRs and a two-day reply for anything that can be undone. Divya gets a success on day 35.
- **Showback of cost by team**, with the FinOps lead, so every VP sees their own part of the £400K. Seema gets a success.

**Days 61–90: make it last.** Deliver:

- a first version of the capability map with named owners;
- a tech radar;
- a paved-road roadmap with Ritu's platform team;
- a review every quarter with the senior leaders. I report three numbers: cloud cost per customer, lead time for change, and architecture decisions made against decisions overdue.

**What I would not do:** announce a target architecture, freeze technology choices or start to reorganise teams. All three use trust that I have not earned yet.

> 🔗 **Deep dive:** the ivory tower failure and the other way are in [Chapter 1 · What enterprise architecture actually is](#ea-what-is). Light decision records are in [Chapter 3](#ea-adr-rfc).

**What great candidates add:**
- They name the **first five people** they would meet and why, in order.
- In week 1, they agree **clear measures of success** with their boss, so on day 90 there is an answer to "is the new EA working?"
- They keep **listening** separate from **agreeing**: they collect complaints without promising fixes they cannot deliver.

**Red flags:**
- "I'd start by defining the target state architecture."
- No mention of cost, delivery speed or risk: only frameworks.
- Planning to review every project personally.

**Interviewer / CTO follow-up:** *On day 20, a VP asks you to approve a £300K vendor contract that's due to be signed next week. You don't know enough yet. What do you do?*

**Answer:** I do not block it automatically, and I do not approve it without looking. I spend two hours on it. What problem does it solve, and can it be undone? What are the terms for leaving? Do we already have something that does this?

If it can be undone and is not a duplicate, I say yes with two conditions. These are an ADR that records why, and a review after 12 months. It may lock us in for three years and duplicate something we have. Then I ask for a short delay or a shorter first term, and explain why in one paragraph.

In both cases, the VP gets an answer within the week.

**Interviewer / CTO follow-up:** *Your listening tour reveals that the CTO's favourite project is the main cause of the bill shock. What do you do with that?*

**Answer:** I tell him first, in private, with data, before anyone else sees it. "The data says X costs £Y a month, here's why, and here are two options to fix it without killing the project." I never let a boss learn my findings by surprise in a meeting with his equals.

I protect his reputation while I tell him the truth. This is how you keep both his trust and your honesty.

---

### Q42. You're in a board meeting. A board member asks: "Our Azure bill went from £150K to £400K a month in a year. Revenue grew 30%. Why, and what are you doing about it?" Answer them.

> **The idea:** A board wants a short cause, an action and a date. Say it in business words, not cloud words.

**Short answer:** "Our cloud cost grew about three times faster than revenue. We added infrastructure before we needed it, and nobody owned the bill at team level. We have already found that about a quarter of it is waste. We can remove it in 90 days without affecting customers. The bigger fix is to make each team responsible for cost per customer. We will report that to you every quarter."

**Full answer:**

A board question is not a technical question. The board member wants to know three things. **Is this under control, is someone responsible, and is it a sign of something worse?** Answer these, in this order, in less than two minutes.

The structure I would use:

1. **The answer first.** "It's under control, here's who owns it, and here's the number we're targeting."
2. **The causes, one sentence each.** Environments were bigger than needed, and there were no reservations or savings plans. An expensive data platform was built before it was needed. Teams could not see their costs. All splits are illustrative, but the shape is typical:

```mermaid
pie title Where the £250K monthly growth went, illustrative
  "Idle and oversized compute" : 30
  "Data and analytics platform" : 25
  "Log ingestion and monitoring" : 15
  "No commitment discounts" : 15
  "Genuine growth in customers" : 15
```

3. **What is already done.** "In the last six weeks we've started showing every team its own costs. Teams have already switched off X."
4. **The target, in business words.** "We'll bring cloud cost per active customer back to last year's level within two quarters. That means the bill should stay steady at around £300K even as we grow." (Illustrative.)
5. **Who is responsible.** "Seema and Vikram co-own this. Anita, our FinOps lead, reports it monthly."

Notice what I do not say: Kubernetes node pools, how much is covered by reserved instances, how long logs are kept. If the board member asks, I will talk about them. If not, those words would cost me trust.

> **Watch out!** Never blame the last team or the engineers in a board meeting. "We scaled fast and didn't build cost ownership early enough" is honest and takes responsibility. "The previous architect over-engineered everything" makes the board wonder what you will say about them next year.

> 🔗 **Deep dive:** unit economics, showback and the FinOps phases are in [Chapter 6 · FinOps and cloud economics on Azure](#ea-finops). Writing for a reader who has one page is in [Chapter 9](#ea-exec-communication).

**What great candidates add:**
- They change the talk from **total cost** to **unit cost** (cost per customer, per policy, per payment). A growing bill can be healthy if unit cost is falling.
- They separate **waste** (remove it) from **investment** (give reasons for it) and **growth** (welcome it).
- They brief the CFO before the board meeting, so she is never surprised.

**Red flags:**
- A technical explanation that lasts ten minutes.
- Promising an exact saving that they have not checked.
- "Cloud is just expensive" with no plan.

**Interviewer / CTO follow-up:** *The board member pushes: "Should we just move back on-premises?" What do you say?*

**Answer:** "Not as a reaction to this. Most of our growth was waste and discounts we did not use. Moving back (called repatriation) would not fix that. It would mean buying hardware and would slow every team down. For a few steady, predictable workloads, the numbers may favour other options. We will look at that honestly in the strategy review. But the first fix is ownership, not location."

**Interviewer / CTO follow-up:** *What one number would you put on the board pack every quarter?*

**Answer:** Cloud cost as a percentage of revenue, with cost per active customer next to it. The first shows if the business is becoming more efficient. The second shows if engineering decisions are getting better. Both can be shown as trends, and a board member can repeat both correctly. For example, if the cost grows by 10% and the customers by 30%, each customer costs less than before.

---

### Q43. Two teams have accidentally built the same payment service. Both are in production. Walk me through the politics and the fix.

> **The idea:** The problem is in how the company shares information, not in the people. Agree how to decide before you compare.

**Short answer:** Treat it as a failure of the system, not of people.

1. Put the facts on one page.
2. Agree with both leaders how you will decide, *before* you compare the services.
3. Make the decision with the CTO as its owner.
4. Give the "losing" team a new mission that matters.
5. Then fix the cause: no capability map, no visible decisions, no early warning.

**Full answer:**

At NexaCorp, Sandeep's commerce team built one payment service. Amit's team built the other. Both are proud of their work, both have customers on it, and both leaders will hear any decision as a judgement about them.

**Step 1: take the personal side out.** I talk with each leader alone first, and say the same thing. "This happened because we had no way to see it happening. That's an architecture failure, which is now my job. Neither team did anything wrong by building what they were asked to build."

**Step 2: agree the criteria (points to judge by) first.** Before anyone compares the services, both leaders agree how we will decide. If you compare first, everyone chooses criteria that favour their own service.

| Criterion | Weight | Why it matters |
|---|---|---|
| Customer and transaction volume on it today | 25% | Risk and effort of moving |
| PCI DSS scope and compliance evidence | 20% | Risk with regulators |
| Fit with the target payments capability | 20% | Long-term direction |
| Operational maturity: incidents, on-call, observability | 20% | Running cost and reliability |
| Cost to run | 15% | Cost per unit |

**Step 3: score openly and let the owner decide.** Both teams give data. An EA analyst scores. Vikram, as CTO, owns the decision, and both leaders know this from the start. The result goes into an ADR with the scores visible.

**Step 4: design the merge, not only the winner.** Often the answer is not "A wins". It is "A's ledger and B's merchant onboarding flow". Move to it step by step (the strangler approach) behind one API.

```mermaid
flowchart LR
  C["Callers"] --> G["Payments API facade<br/>one contract"]
  G --> A["Service A<br/>chosen core"]
  G --> B["Service B<br/>being retired"]
  B -.->|"merchants migrated<br/>in waves"| A
  A --> L["One ledger"]
```

**Step 5: give the other team a future.** Amit's team knows payments very well. If their service is retired, they should lead the move, then take a new mission, such as the fraud capability. If you retire a team's work and give them nothing better, you lose your best engineers.

**Step 6: fix the cause.** The real failure was that nobody could see two teams building the same capability. The fix is a capability map with owners, ADRs for new services, and a light "does this exist already?" check in the paved road's service template.

> 🔗 **Deep dive:** for the strangler fig and anti-corruption layer used in the move, see [Design Patterns · Ch 6 · Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig). Linking services to capabilities is in [Chapter 2](#ea-capabilities).

**What great candidates add:**
- They talk to each leader **alone** before any meeting together.
- They set a **date** for the decision, so it does not drag on and split people into camps.
- They measure the success of the merge in customer terms: no failed payments during the move.

**Red flags:**
- "I'd pick the better-engineered one" with no criteria and no decision owner.
- Making the decision in a big meeting where people must defend their work in front of others.
- No plan for the people on the losing side.

**Interviewer / CTO follow-up:** *Sandeep, a VP, says, "My team's service is better and I'll escalate to the CEO if you pick Amit's." What do you do?*

**Answer:** I tell him he is free to escalate, and that I will help him do it well: the criteria, scores and ADR will go with it. Then I ask what he thinks the criteria missed.

Often a threat to escalate really means "I wasn't heard". If he has a fair point, I add it before the decision. If he still escalates, Vikram and Rajesh get one clear page with both views.

Escalation is a healthy part of governance, not a betrayal.

**Interviewer / CTO follow-up:** *The scoring comes out 51 to 49. What now?*

**Answer:** Then the scores are not deciding, so something else must. I look for the choice that is easiest to undo: which one keeps the most options open, and which one has the cheaper way to move?

I also ask which team has the people to lead the merge. An almost equal score tells you to decide on moving risk and people, and to say this openly in the ADR.

---

### Q44. Rajesh, the CEO, comes back from a conference and says: "I want AI everywhere in this company by next quarter." How do you respond?

> **The idea:** Keep the leader's energy and narrow the plan. A few useful uses with results beat many trials.

**Short answer:** "Yes, and here's how we make it real and not only a slogan." I would turn "everywhere" into three to five valuable uses with results we can measure. I would give every other team a safe paved road to experiment.

I would put a fast intake (entry check) that sorts by risk in front of customer data. I would report value for each use, not the number of pilots.

**Full answer:**

Never answer an excited CEO with "no" or "it's complicated". Answer with **"yes, and here's the shape"**. The CEO is really saying: *"I'm worried we are falling behind, and I want to see progress."* Give him progress that he can measure.

**1. Turn "everywhere" into a portfolio (a set of uses).** In one week, with Nisha and Divya, I would list possible uses. We would score them on value, how possible they are and risk:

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

**2. Promise three flagship (leading) products for next quarter.** Each has an owner and a business measure:

- claims summary tool (minutes saved for claims handlers);
- support reply drafts (time to solve a case);
- code assistants (lead time for change).

**3. Open the paved road for everyone else.** A controlled AI platform with approved models, a gateway, content safety (filters for harmful text) and cost tags. Any team can then experiment safely within days. That is how you get "everywhere" without chaos.

**4. Put a fast front door on risk.** One intake form, four risk levels, and a two-day answer for low-risk cases. Uses that may be high-risk under the EU AI Act, such as judging the credit of sole traders (one-person businesses), get a full review.

**5. Report value, not activity.** The update every quarter says "the claims summariser saved 1,800 handler hours (illustrative) this quarter", not "we have 40 pilots".

> 🔗 **Deep dive:** for the intake, levels and paved road, see [Chapter 8 · AI governance: a front door, not a wall](#ea-data-ai/h-ai-governance-a-front-door-not-a-wall) and [The AI platform as a paved road](#ea-data-ai/h-the-ai-platform-as-a-paved-road). For choosing the right type of project, see [Azure AI Playbook · Which project type am I?](#azure-project-types/h-which-project-type-am-i).

**What great candidates add:**
- They say that **data readiness** is usually what blocks progress: AI on data that nobody owns fails slowly.
- They give the CEO a **one-line story** for the board: "Three leading AI products are live, and every team can use AI safely."
- They plan money for **AI running costs** for each use from the start.

**Red flags:**
- "AI is overhyped; we should wait."
- Starting 40 pilots with no measures of value.
- No mention of customer data, privacy or law.

**Interviewer / CTO follow-up:** *Rajesh says, "Three is too few. Our competitor announced twelve." What do you say?*

**Answer:** "We can announce twelve, but I would rather show you three that work. Announcements do not change our numbers. Working products do. Meanwhile every team will have the platform to build their own. So by the end of the quarter we will probably have more than twelve experiments running. We will also have three proven ones that we can support in public." Then I offer him a demonstration every month, because CEOs want to see progress, not read about it.

**Interviewer / CTO follow-up:** *What's the biggest risk in your plan?*

**Answer:** Data, not models. If the claims data product is not clean and owned, the summariser will make mistakes, and people will stop trusting AI in general. So the plan includes a data owner and a data product for each flagship.

I would rather delay a flagship by a month than launch it on data we cannot trust.

---

## Part B · Governance, risk and trust

### Q45. Divya, the VP Product, tells the exec team that "architecture has become the bottleneck". She has data: releases needing architecture sign-off take 11 days longer. How do you respond?

> **The idea:** If the data shows a delay, accept it. Then change how decisions are checked, not how you explain it.

**Short answer:** Thank her, because she is right that there is a bottleneck. Treat it as a fault in the design of governance, not a problem of communication. Then redesign:

- give decisions that can be undone back to teams;
- put the standards into the paved road and into policy;
- keep human review only for the few decisions that are costly to undo;
- publish the queue numbers every week, so everyone can see the queue get smaller.

**Full answer:**

The worst reply is to defend yourself: "Architecture review protects quality." It may. But if it adds 11 days to every release, product teams will go around it, and you are back to shadow IT. The best reply starts with **"You're right, and here's what I'll change."**

**First find the cause, in one week.** Take the last two months of reviews and sort them:

| Kind of decision | Share of reviews (illustrative) | Reversible? | Needs a board? |
|---|---|---|---|
| Choice of library or framework inside a service | 35% | Yes | No: the radar and paved road cover it |
| New service built from paved-road parts | 25% | Mostly | No: a template and an ADR are enough |
| New data store or messaging technology | 15% | Hard | Sometimes: only choices not on the radar |
| Change to an API or data contract used by several teams | 15% | Hard | Yes, but by the teams involved |
| New vendor, new flow of regulated data, new region | 10% | Very hard | Yes |

Usually, most of the queue is decisions that can be undone and never needed a meeting.

**Redesign around whether a decision can be undone.** Amazon's idea of "one-way door, two-way door" is the best tool here. Two-way doors (can be undone) are decided by teams, written in an ADR and visible to everyone.

One-way doors (costly to undo) get a proper review. The board then has a smaller job: one-way doors, and improving the paved road so that fewer decisions need review at all.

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

**Let teams help themselves with the rules.** Put the standards into Azure Policy, pipeline checks and service templates. Then teams follow them by default, with no reviewer. When the forum sees the same kind of question twice, the answer goes into the paved road.

**Publish the numbers.** Every week: number of decisions, median time to decide, and the share decided by teams compared with the forum. Give Divya the dashboard. Trust comes back fastest when the person who complained can watch the bottleneck number improve.

> 🔗 **Deep dive:** ADRs and the advice process are in [Chapter 3](#ea-adr-rfc). Governance as code is in [Chapter 7](#ea-governance). The story of the ARB as a bottleneck is in [Chapter 10](#ea-leading-influence).

**What great candidates add:**
- They agree an **SLA** (promised reply time) for the forum (five working days), and a rule that no answer after that time means approval.
- For one-way-door decisions, they have architects **join the teams**, instead of reviewing from outside.
- They measure the forum by **lead time and use of the paved road**, not by the number of reviews done.

**Red flags:**
- Defending the board's existence instead of its results.
- "We just need better templates so teams submit higher-quality reviews."
- Removing all governance in one night to become popular.

**Interviewer / CTO follow-up:** *You introduce ADRs and an Architecture Review Board, and within two months product teams complain that architecture has become a bottleneck slowing down releases. How do you redesign your governance model on Monday morning?*

**Answer:** On Monday morning, I would do five things, in this order:

1. **Stop the queue today.** I announce that every review waiting on a decision that can be undone is approved, if the team writes an ADR by Friday. One email clears most of the waiting work and shows that I am serious.
2. **Publish the decision rules.** One page:
   - the radar and paved road decide most things;
   - teams decide choices that can be undone, with an ADR;
   - the advice process covers effects on other teams;
   - the ARB, now called an *architecture forum*, handles only one-way doors: new vendors, regulated data flows, new regions, new core technologies.
3. **Change the ARB's job.** It meets once a week for 45 minutes instead of every two weeks, with a five-day SLA. Its second job is to turn questions that repeat into paved-road defaults, so the next team does not need to ask.
4. **Put architects inside teams.** Each domain gets a named architect who joins the team's planning. Then one-way-door decisions are shaped early, not judged late.
5. **Measure and share.** A dashboard every week shows decision lead time and how many decisions teams made themselves. I send it to Divya, Sandeep and Vikram. In four weeks, I review it with them and adjust.

The idea behind all five: governance should make the right thing **easy**, not make every thing **slow**.

**Interviewer / CTO follow-up:** *Sanjay, the CISO, objects: "If teams decide on their own, we'll lose control of security." How do you answer him?*

**Answer:** "You will gain control, because the controls move from a meeting into the platform." Security standards become Azure Policy assignments and pipeline gates. These apply to every release, not only to the ones that reach the board.

Anything that touches regulated data still comes to the forum, where he has a seat. I would also offer him a monthly report of policy exceptions. This shows him much more than a review queue ever did.

**Interviewer / CTO follow-up:** *Six months later, a team makes a bad reversible decision that costs a month to unwind. Do you bring back the review?*

**Answer:** No. One month of repeat work on a decision that could be undone is the price of speed. It is still cheaper than 11 days on every release.

I would run a blameless review (looking for causes, not for a person to blame). I would ask what the paved road or radar could have told them, and fill that gap. The same kind of mistake may happen three times. Then in practice it cannot easily be undone, and that type of decision moves up a level.

---

### Q46. A financial regulator's review finds that NexaCorp can't evidence that its payment service would recover within its stated tolerance during a severe disruption. The finding lands on your desk. What do you do?

> **The idea:** A regulator needs proof, not promises. Own the finding, plan the repair and test that it works.

**Short answer:** Accept it as your own, and do not argue with it. Brief the senior leaders within a day, agree one responsible leader, and send the regulator a believable repair plan with dates. Then do the real work:

- map the payment service from start to end, including outside suppliers;
- find the single points of failure (one part whose failure stops everything);
- pay for the fixes;
- test them with severe but believable situations, and keep evidence each time.

**Full answer:**

UK and EU financial regulators expect firms like NexaCorp to do these things:

1. name their **important business services**;
2. set a **tolerance** (the longest time each service may be disrupted);
3. map everything those services depend on (people, technology, data and outside suppliers);
4. **test** that they can stay within the tolerance.

In the UK this is the operational resilience (ability to recover) rules. In the EU, the Digital Operational Resilience Act (DORA) applies to many financial organisations. Check which rules apply to your firm and their current details.

The finding means that the regulator does not believe NexaCorp's evidence. Usually, the regulator is right.

**Week 1: take ownership and organise.**
- Brief Vikram, Sanjay and the COO (chief operating officer) the same day, with a one-page summary. It says what was found, what is at risk, and what we will propose.
- Agree the **accountable executive** (responsible leader, often the COO or CTO) and a programme lead. The lead is often the EA, because this is a mapping problem that crosses many areas.
- Write the reply with the legal and compliance teams. The tone: we agree, here is our plan, here is how you will see progress.

**Weeks 2–6: map the service honestly.** Use the capability map to follow "take a card payment" from the customer to settlement (the final money transfer):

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

"The ledger has a backup," says an engineer. "It's all set up."

"When did you last switch to it?" asks the candidate. Nobody can remember a date.

The map shows the problems. There is only one region. A ledger database's failover (switch to a backup) has never been tested. Two SaaS dependencies have no exit or backup plan.

**Months 2–6: fix and pay for it.** Order the work by what breaks the tolerance:

1. tested database failover first;
2. a second region for the payments API next;
3. a degraded mode (reduced service), in which payments are accepted but receipts wait in a queue if NotifyHub fails.

Each fix gets an ADR, a cost and a test.

**All the time: test and keep evidence.** Run scenario tests: loss of a region, damaged ledger data, an outage at the identity (sign-in) provider. Record the results, including the failures. Regulators trust a firm that finds its own weak points more than a firm that says it has none.

> 🔗 **Deep dive:** RPO is how much data you can lose, and RTO is how fast you must recover. For these, the DR (disaster recovery) ladder and failover runbooks, see [System Design · Ch 11 · The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) and [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days). For compliance as code, see [Chapter 7](#ea-governance).

**What great candidates add:**
- They treat **outside suppliers** as part of the service: contracts, exit plans and concentration risk (too much depending on one supplier).
- They link the finding to the **capability map**, so resilience becomes part of normal architecture work, not a one-time project.
- They put **reporting to the board** in the plan, because under these rules the board is usually responsible for resilience.

**Red flags:**
- Arguing about the regulator's reading of the rules in the first reply.
- A plan that is all technology, with no test evidence.
- Hiding the finding from the board until it is fixed.

**Interviewer / CTO follow-up:** *Seema says the second region costs too much. How do you decide?*

**Answer:** Start from the tolerance, not from the technology. Say the tolerance is four hours. A well-tested warm standby (a backup that is already partly running) in a second region may meet it. Then we do not need active-active (both regions serving at once).

I would show her two or three options on the DR ladder, with the cost and recovery time of each. A clear line would show which ones meet the tolerance. The answer is the cheapest option that meets it, with evidence.

The comparison should also include the cost of breaking the regulator's rules.

**Interviewer / CTO follow-up:** *How do you stop this happening again for other services?*

**Answer:** Make resilience part of the paved road and the architecture process. Every important business service has a named owner, a mapped chain of dependencies in the EA repository, a tolerance and a test date.

A new dependency for an important service needs an ADR that says how it affects resilience. I would also add "days since last successful recovery test" to the quarterly report to senior leaders.

---

### Q47. At 22:40 on a Thursday, the security team finds that a storage account holding customer documents was publicly readable for six days. How do you run the communication with executives?

> **The idea:** One person fixes the incident and another keeps leaders informed. Say what you know and what you don't.

**Short answer:** Keep running the incident separate from communicating about it. The incident commander (the person in charge) runs the technical response. A named communications lead (often the CISO or a person they choose) briefs senior leaders at fixed times. They always give three things: what we know, what we do not know yet, and when the next update is.

Start counting the legal deadlines at once, because a personal data breach may have to be reported to the regulator within 72 hours.

**Full answer:**

Senior leaders do not need details during an incident. They need **confidence that someone is handling it, honesty about what is unknown, and a clear view of the decisions they must make**. The worst mistakes in incident communication are silence, false certainty and surprises.

**The first hour.**
- The incident commander (from security operations) stops the exposure: public access off, keys (secret passwords for the storage) changed, logs kept safe.
- Sanjay, as CISO, briefs Vikram and Rajesh by phone within the hour. It is a quick message, not a polished one: "Customer documents were publicly readable for up to six days. Access is now closed. We're working out whether anyone downloaded them. Next update at 07:00."
- Legal and the DPO (data protection officer) are told. The GDPR limit of 72 hours to tell the data regulator starts when we become **aware** of a personal data breach.

```mermaid
sequenceDiagram
  participant IC as Incident commander
  participant CISO as Sanjay, CISO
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
2. **What we don't know yet**, and when we expect to know.
3. **Decisions needed** from senior leaders, with a recommendation.
4. **Next update** time.

**My role as EA** is usually not to run the incident. It is to help with three things:

- the **blast radius** (how far the problem reaches): "which other storage accounts look like this?";
- the **fix for the whole system**: "why could this happen at all?";
- the story for senior leaders afterwards.

At NexaCorp, the fix for the whole system is an Azure Policy assignment. It blocks public blob (file storage) access in all landing zones. We add a Defender for Cloud recommendation that we follow until it reaches zero.

> 🔗 **Deep dive:** the incident response playbook (step-by-step plan) is in [Services · Ch 10 · First, stop the bleeding: the incident response playbook](#services-security/h-first-stop-the-bleeding-the-incident-response-playbook). Policy guardrails for many teams are in [Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

**What great candidates add:**
- They know the **legal deadlines**. These include the GDPR 72 hours to the data regulator, and others that may apply. An example is incident reporting for payments or financial services (check which apply).
- They write the **script for customer support** before any notice goes to customers.
- They run a **blameless review** that leads to a new control, not to a guilty person.

**Red flags:**
- Waiting until all the facts are known before telling senior leaders.
- Saying "no data was accessed" before anyone has checked the logs.
- Naming the engineer who made the mistake in the briefing to senior leaders.

**Interviewer / CTO follow-up:** *Rajesh asks, "Can we just not tell anyone? It was probably nobody." What do you say?*

**Answer:** "We cannot decide that on a guess about probability. If personal data was exposed and people are at risk, the law requires us to tell the regulator, and maybe the customers. Failing to tell when we should is far worse for us than the breach itself. What we *can* do is make sure the notice is correct and calm, and gives customers clear help." Then I make sure that the DPO's assessment decides this, not my opinion or his.

**Interviewer / CTO follow-up:** *Two weeks later, the board asks, "How do we know this won't happen again?" What's your answer?*

**Answer:** Three layers of evidence.

- **Prevention:** a deny policy on all subscriptions, so nobody can create a public storage account.
- **Detection:** security posture alerts from Defender for Cloud go to the on-call person, and are tested every month.
- **Proof:** a monthly compliance report showing no exceptions, and a yearly test by an outside company.

I would also say honestly that no control is perfect. What we changed is how fast we will find and contain the next one.

---

### Q48. When do you say no to the CEO, and how do you do it?

> **The idea:** Support the goal and question the method. Bring another way to reach it.

**Short answer:** Rarely, and never to the goal. I say no to a **method** when it creates a risk the CEO has not seen: legal, security, or a cost bigger than the benefit. I do it in private, early, with data and at least one other way to get what he really wants.

If he still decides to go ahead, and it is legal and safe, I support it fully and write down the decision. If it is not legal or safe, I take it higher and do not give way.

**Full answer:**

At NexaCorp, Rajesh comes back from a meeting with a large partner bank. He has promised them a white-label version (sold under the partner's brand) of NexaCorp's payments product **in eight weeks**. It would run in its own environment with their branding and some custom features.

The only way to meet eight weeks is to fork the codebase (copy the code and change the copy).

A fork would give NexaCorp two products to maintain for ever, double the PCI scope and slow every future release. So the answer to the method is "no". But the goal, winning the partner, is good.

**How I say it:**

1. **In private and fast.** The same day, in his office, not in the meeting of senior leaders.
2. **Goal first.** "I want us to win this partner. Let's work out how we get there without a problem that costs us more than the deal."
3. **Results in his words.** "A fork means every feature we build costs roughly double. Our PCI audit scope doubles. In a year we'll be slower for every customer, including this partner."
4. **Options, not only objections.**

| Option | Time to first value | Long-term cost | Risk |
|---|---|---|---|
| Fork the codebase | 8 weeks | Very high: two products for ever | High: PCI scope, the copies drift apart |
| Partner branding on the existing multi-tenant platform (one system shared by many customers) | 12 weeks | Low | Low |
| In phases: branded portal in 8 weeks, custom features by week 16 | 8 weeks for the visible part | Low to medium | Medium: needs the partner to agree |

5. **A recommendation.** "Option 3. The partner sees their brand live in eight weeks. Custom features follow behind feature flags on our single platform."
6. **Then let him decide.** He is the CEO. He may hear the trade-offs and still choose something I would not. If it is legal and safe, I support it fully: "disagree and commit". I write it in an ADR, with the risks I raised, so that people can see the decision and its situation later.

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

> 🔗 **Deep dive:** explaining technical risk in business words is in [Chapter 9 · Writing and presenting for executives](#ea-exec-communication).

**What great candidates add:**
- They separate **"no, because it's wrong"** (legal and safety limits, which they hold) from **"no, because there's a better way"** (a negotiation).
- They protect the CEO's **promise to the partner** as part of the solution.
- They have a **history** of saying no only rarely, so it counts when they do.

**Red flags:**
- "I'd just do what the CEO says. It's his company."
- "I'd refuse and let him find someone else to do it."
- Saying no in public, in front of his team.

**Interviewer / CTO follow-up:** *Rajesh says, "I hear you, but we're doing the fork." What do you do the next morning?*

**Answer:** Make the fork as safe as possible. Limit it with a separate code repository that has a clear owner. Write a plan to merge it back by a set date. Add a budget line for the extra maintenance, so the cost is visible.

I tell the team the decision and the reasons, without weakening him. After three months, I report the real cost against the estimate, with facts only, so the next decision is better informed. This is not "I told you so". It is how organisations learn.

**Interviewer / CTO follow-up:** *What if the CEO asks you to quietly delay a security fix until after a funding round?*

**Answer:** I would not do that one quietly. Suppose attackers can use the weakness and it exposes customer data. Then delaying it in secret could mislead investors and break our duties to customers.

I would tell him that plainly and suggest the fastest safe fix. If he still insisted, I would take it to the CISO and, if needed, to the board's risk committee. Disagreeing about a trade-off is different from hiding a risk.

I will do the first politely. I will not do the second.

---

## Part C · Bets, vendors and money

### Q49. Two years ago, NexaCorp bet on ClaimFlow, a claims platform vendor, for all claims handling. It hasn't delivered: outages, a stalled roadmap and rising prices. How do you exit?

> **The idea:** Admitting a bad bet is the first step. Leaving is safest one capability at a time.

**Short answer:** Admit early and clearly that the choice failed, and keep the decision to leave separate from the plan for leaving. Then leave step by step:

- put an anti-corruption layer (a translator) between NexaCorp and ClaimFlow;
- move capabilities out one at a time behind it;
- keep the contract until the last one has moved;
- secure your data and the business terms before you tell the supplier anything.

**Full answer:**

A failed choice of supplier hurts twice: in daily work and in pride. The people who chose ClaimFlow still work here, perhaps including your boss. So the first job is to **make it safe to admit the mistake**.

**1. Present it as new information, not as blame.** "Two years ago, ClaimFlow was a reasonable bet on the information we had. The vendor's roadmap and reliability have changed since. Our job is to respond to the facts we have now."

**2. Put numbers on the cost of staying.** Senior leaders need a comparison, not a feeling:

| Cost of staying (per year, illustrative) | Cost of leaving (one-off, illustrative) |
|---|---|
| Licence price rises: +£180K | Engineering work to move: £600K |
| Effect of outages: about 40 hours, about £250K in handler time and complaints | Running both at once: £150K |
| Workarounds built by two teams: £300K in engineering time | Moving and checking data: £120K |
| Roadmap features we cannot get: hard to price, but real | Training and change: £80K |

For example, the first column adds up to 730 thousand pounds a year, and the second to 950 thousand, once. If the money comes back in two to three years, with lower risk, this is usually enough for a CFO, especially if the cost of staying keeps rising.

**3. Protect your position before you announce.** Before the supplier knows, check the contract. Look at notice periods, fees for ending early and terms about help with the move. Also look at **the right to get your data out and in what formats**.

Test a full data export. If the supplier will not give you your data cleanly, you need to know now, not in month 9.

**4. Leave step by step behind an anti-corruption layer.** Do not plan to switch all claims work in one big step.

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

Every system that calls claims talks to NexaCorp's own claims API. Behind it, capabilities move out one by one, starting with the one that hurts most or is easiest to replace. ClaimFlow gets smaller until you can switch it off.

**5. Decide build, buy or another supplier for each capability.** Leaving ClaimFlow does not mean building everything. You might build first notice of loss (the first report of a claim). You might buy document handling from a more specialised supplier.

**6. Learn from it.** The ADR that chose ClaimFlow is marked "Superseded" (replaced), with a link to the ADR about leaving. Future ADRs about suppliers must include an **exit plan** and a test of data export before signing.

> 🔗 **Deep dive:** the anti-corruption layer and strangler fig are in [Design Patterns · Ch 6 · Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer). Choosing suppliers with exit costs in mind is in [Chapter 4 · Build vs buy vs open source](#ea-build-buy).

**What great candidates add:**
- They keep the relationship with the supplier **professional**: you will need their help during the move.
- They negotiate a **shorter renewal or month-to-month terms** before they announce that they will leave.
- They watch for **sunk-cost thinking** (not wanting to stop because money is already spent) in the room, and name it gently.

**Red flags:**
- "We'll just rebuild claims in-house over the next year."
- Blaming the person who chose the supplier.
- Announcing that you will leave before you check data rights and notice periods.

**Interviewer / CTO follow-up:** *The executive who championed ClaimFlow is now your peer, and resists. How do you handle it?*

**Answer:** In private, with respect for the first decision. I show them the data before anyone else and ask for their help, because they know the supplier and contract better than anyone. Often the person who supported it is glad to find a way out that does not make them look bad.

If they still resist, I take the comparison to Vikram with their objections stated fairly, not cut out.

**Interviewer / CTO follow-up:** *ClaimFlow offers a 30% discount to stay. Does that change your answer?*

**Answer:** It changes the numbers, so I would calculate them again. But price was not the main problem. Reliability and the roadmap were.

A discount does not fix outages. The discount may come with service levels in the contract, penalties and promises about the roadmap. Then it may be worth using as a bridge while we move out the most painful capabilities first.

I would not let a discount restart the clock on an exit that we have already shown to be right.

---

### Q50. Should NexaCorp build or buy its pricing and underwriting engine for small-business insurance?

> **The idea:** Split the thing into parts. Own the part that sets you apart and buy the common parts.

**Short answer:** Build the part that makes us different and buy the rest. (Underwriting means judging the risk before you insure it.) Pricing and underwriting rules for small businesses are probably NexaCorp's advantage over competitors. So the decision logic and data should be ours.

But the common parts around it, such as the software that runs the rules, document generation and payment collection, should be bought or used as managed services. Before you commit, check with evidence that it really makes us different.

**Full answer:**

"Build what differentiates, buy what doesn't" is easy to say and hard to do, because every team believes that its area makes the company different.

"Our documents are special," says a team lead. "Nobody else has these templates."

"Has a customer ever chosen us because of a PDF?" asks Divya.

So the first job is to **test that belief**.

**1. Does it really make us different?** Ask three questions:
- Do customers choose us because of it? (Faster quotes, fairer prices for unusual trades, instant cover.)
- Would a competitor using the same supplier get the same advantage? If yes, it does not make us different.
- Does it change often, driven by our own data and learning? Things that make you different keep changing. Common things become stable.

For NexaCorp, the answer is yes to all three: instant quotes for micro-businesses (very small firms), using payment data that competitors do not have, is the company's advantage.

**2. Place it on the evolution axis.** A Wardley-style view separates the layers:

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

**3. Decide for each layer.**
- **Build:** the risk models, pricing rules and the data pipeline that feeds them. The learning happens here.
- **Buy or use managed services:** software that runs a rules engine, document generation, payment collection, and the common parts of the policy administration system.
- **Insist that we own the data and the rules,** even inside bought parts: we must be able to export the rules and keep versions of them.

**4. Think about regulation.** Pricing decisions affect customers, and regulators watch them. If we build, we own model governance (control of the models): explaining decisions, testing for fairness and keeping evidence. Some pricing uses may also come under AI law if they involve individual people. Plan money for this whichever way you choose.

**5. Count the full cost of building.** A team of eight engineers for at least two years, plus running costs, plus model governance. If the advantage is worth more than that, build.

NexaCorp's case: faster quoting raises conversion (quotes that become sales) by a few points on a very large number of quotes. This is worth much more than the team costs (illustrative, but this pattern is common).

> 🔗 **Deep dive:** the full build or buy method and scorecard are in [Chapter 4 · Build vs buy vs open source](#ea-build-buy). Wardley mapping is in [Chapter 5](#ea-tech-strategy). AI governance for pricing models is in [Chapter 8 · Risk tiering: four tiers, mapped to the law](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law).

**What great candidates add:**
- They separate **"build the logic"** from **"build the platform"**: you can own the logic and run it on bought infrastructure.
- They set a **review trigger**: if a supplier's product catches up, look again.
- They plan for **talent** (skilled people): building your advantage needs people who stay, so it affects hiring and keeping staff.

**Red flags:**
- "Always buy; we're not a software company." (NexaCorp is one, whether it likes it or not.)
- "Always build; vendors lock you in."
- No mention of who owns the data, or of evidence for regulators.

**Interviewer / CTO follow-up:** *A vendor offers a configurable pricing engine with "AI built in" for a fraction of the cost. Seema likes it. What do you say?*

**Answer:** I would take it seriously and run a proof of value (a short trial) with our own data and our hardest pricing cases. If it can express our rules and use our payment signals as well as we can, it may be right for running the rules. But I would check three things:

- who owns the models trained on our data;
- whether we can export the rules and history if we leave;
- whether we can explain its decisions to a regulator.

If any answer is "no", it is cheap now and expensive later.

**Interviewer / CTO follow-up:** *How do you know, in a year, whether the build was the right call?*

**Answer:** Agree the measures now:

- quote-to-bind conversion (share of quotes that become policies);
- time to launch a new trade or product;
- loss ratio (claims paid compared with premiums) on new groups of customers;
- cost per quote.

Say that after a year, we do not change pricing faster than we could with a supplier. Or conversion has not moved. Then building is not giving its advantage, and we should say so.

---

### Q51. Vikram, the CTO, wants a three-year plan to modernise onto Azure PaaS with a second region. Seema, the CFO, wants cloud costs cut by 25% this year and asks whether cloud is worth it at all. You're asked to recommend a cloud strategy. What do you do?

> **The idea:** The two goals can help each other. Remove waste first, and use the savings to pay for change.

**Short answer:** Do not pick a side. Change the conflict into a question about cost per unit and risk. Both are partly right: the CTO about long-term speed and resilience, the CFO about waste and responsibility. I would suggest a plan that pays for modernisation from savings:

- first cut waste, which is quick and nobody argues about it;
- then commit to discounts on steady workloads;
- then modernise in waves, where each wave shows a lower cost per customer or lower risk.

(PaaS means platform services that Azure runs for you.)

**Full answer:**

This is a conflict between two of your most important stakeholders, and one of them is your boss. If you side with the CTO, the CFO sees architecture as a cost that ignores money. If you side with the CFO, your boss feels you have not supported him.

The way through is to **change the question** from "spend more or spend less?" to "what does each pound buy?" For example, a pound for an unused test machine buys nothing. A pound for a tested backup buys a quiet night.

**1. Talk to each one alone first.** Ask Vikram what result he needs: resilience for the regulator, faster delivery, fewer outages? Ask Seema what she needs: a lower total number this year, or confidence that spend is controlled and linked to value?

Usually the CFO's real need is **being able to predict costs and knowing who is responsible**. The CTO's real need is **resilience and speed**. These do not conflict.

**2. Build one shared picture.**

| Bucket (illustrative) | Share of £400K a month | Action | Owner |
|---|---|---|---|
| Waste: unused, too big, abandoned | 25% | Remove in 90 days | Teams, with FinOps |
| Steady workloads with no commitment discounts | 20% | Savings plans and reservations | FinOps and platform |
| LedgerOne still hosted the old way on IaaS (rented virtual machines) | 20% | Modernise in waves | Platform and domain teams |
| Growth that follows customer numbers | 35% | Keep, follow unit cost | Product teams |

**3. Order the work so that savings pay for modernisation.**

```mermaid
sequenceDiagram
  participant CFO as Seema, CFO
  participant EA as You
  participant CTO as Vikram, CTO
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

**4. Treat the second region as a decision about risk, not about taste in technology.** Show the cost of a warm standby next to the regulator and outage risk that it removes. The payments service's tolerance may need it. Then it is a cost of doing business. If not, a cheaper recovery option may be enough.

**5. Answer "is cloud worth it?" honestly.** Some workloads vary and change fast. For these, the speed and elasticity (growing and shrinking on demand) of the cloud are worth the extra price. For a few steady, predictable workloads, other options can be cheaper.

A believable strategy says where each is true. It does not say "cloud for everything" or "cloud is too expensive".

> 🔗 **Deep dive:** commitment discounts, showback and unit economics are in [Chapter 6 · FinOps and cloud economics on Azure](#ea-finops). DR options by cost are in [System Design · Ch 11 · Choosing a DR strategy](#sd-multi-region/h-choosing-a-dr-strategy).

**What great candidates add:**
- They give both leaders a **shared measure**, such as cloud cost per active customer, so they stop arguing about the total.
- They make sure that neither leader is **surprised** in the meeting where the strategy is presented.
- They write it as a strategy **memo** with options, not as slides that hide the trade-offs.

**Red flags:**
- Siding with the boss automatically.
- Treating the CFO's worry as "not understanding technology".
- A strategy that promises both a 25% cut and a big new investment in the same year, without showing how.

**Interviewer / CTO follow-up:** *Seema insists on a 25% absolute cut this year, no matter what. What do you tell Vikram?*

**Answer:** A 25% cut is probably possible from waste and commitments alone, if the teams act. So modernisation can still start, more slowly. I would show him which waves fit inside the smaller budget and which move to next year.

I would ask him which matters most, so that he makes the trade-off, not me. Then both of them get the same report every quarter.

**Interviewer / CTO follow-up:** *Savings plans lock in three years of spend. Seema worries that's the opposite of flexibility. How do you size the commitment?*

**Answer:** Commit only to the lowest level of use that we are sure we will keep. Usually this is part of the steady base, not the peak or the planned growth. Start with a one-year term where the difference in discount is small, and add commitments in steps over time.

The FinOps hub data on the last six to twelve months of use shows us the lowest level. If you commit too much, the discount becomes a debt.

---

### Q52. The modernisation of LedgerOne will take three years and about £6M (illustrative). How do you get it funded, and keep it funded?

> **The idea:** Large budgets are easy to refuse or cut. Ask for one stage that proves its worth, then the next.

**Short answer:** Do not ask for £6M. Ask for the first wave, with a business result you can measure within six months. Fund the rest as a set of stage gates (checkpoints where the next money is approved), each one earned by results.

Link every wave to money (cost avoided, revenue made possible) or risk (regulation, resilience). Report progress in these words. Keep the programme small enough that a budget cut slows it but does not kill it.

**Full answer:**

Modernisation programmes that run for several years often die in year 2. The excitement fades, the sponsor moves on and the CFO asks what has been delivered.

"£6M," says Seema. "When do I see something for it?"

"In three years," says the candidate. Seema closes the folder. "Let me start again," says the candidate. "The first part, in six months."

To survive, the programme must **look like a set of small, successful investments**, because that is what it should be.

**1. Present it as a portfolio of bets, not one project.**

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

The dates are only there so the chart can be drawn. Read them as waves over three years.

**2. Give each wave a business case in money or risk.**

| Wave | Outcome | Money or risk measure (illustrative) |
|---|---|---|
| 1 · Policy read API | New products can read policy data without touching LedgerOne | Two product launches no longer blocked; 30% fewer LedgerOne incidents |
| 2 · Payments ledger | Ledger moves off the old database | Removes the biggest gap in operational resilience; saves £400K a year in licences |
| 3 · Billing and renewals | Renewal changes are released in days, not months | More customers stay, because prices can change faster |
| 4 · Decommission (switch off) | LedgerOne switched off | Saves £900K a year in hosting and licences; removes a security risk |

**3. Use a way of funding that fits the work.** Product-style funding suits modernisation better than a fixed project budget. This means a team that stays, with a budget each quarter, judged on results. If the finance process insists on projects, use money released in parts at gates.

**4. Protect against the usual killers.**
- **The sponsor leaves:** have two sponsors, the CTO and a business leader, such as the COO.
- **Budget cut:** each wave gives value by itself, so stopping after wave 2 still leaves the business better off.
- **Scope creep** (the work slowly grows): a modernisation is not a rewrite with new features. New features go through the product's normal priority process.
- **Progress nobody sees:** a one-page report every quarter with the money and risk measures, not story points.

> 🔗 **Deep dive:** for writing the business case for senior leaders, see [Chapter 9](#ea-exec-communication). It includes why Seema refused a £500K refactor (code redesign) that was explained in terms of coupling. For replacing the old system safely with the strangler method, see [Services · Ch 2 · Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).

**What great candidates add:**
- They choose a wave 1 that is **fast and visible**, even if it is not the most important technically.
- They show the **cost of doing nothing**, which is rising: licences, incidents, and the people who can maintain the old system leaving.
- They make it **easy for the CFO to say yes**: a small first commitment, clear gates and a way to stop.

**Red flags:**
- Asking for the whole £6M at the start with a three-year Gantt chart.
- Measures like "percentage of code migrated".
- No plan for running the old and new systems side by side.

**Interviewer / CTO follow-up:** *Halfway through wave 2, the board cuts the technology budget by 15%. What do you do?*

**Answer:** Make sure that half-built work does not become waste. I would finish the current step of wave 2, because stopping in the middle of moving something out leaves two half-systems, which is worse than either.

Then I would slow wave 3, not cancel it. I would show the board what the cut delays and what it costs: for example, we will now have to pay for the LedgerOne licence for another year.

The board has the right to make a cut. My job is to make its results visible.

**Interviewer / CTO follow-up:** *How do you keep engineers motivated on a three-year modernisation?*

**Answer:** With visible successes and real ownership. Each wave ends with something switched off or something new launched, and we celebrate both. The teams own the new services they build, not only the moving tasks.

And people in the modernisation team swap with people in product teams, so nobody spends three years only moving old systems.

---

### Q53. The CFO asks, "What's the return on our enterprise architecture function?" How do you measure the ROI of EA?

> **The idea:** Show changes the business can feel, such as cost, speed and risk. Counting documents proves nothing.

**Short answer:** (ROI means return on investment: what you get back for what you spend.) Measure the results that EA is responsible for, not the documents it produces. Choose four or five measures that the business cares about. Examples are cost per customer, lead time for change, number of duplicate capabilities, risk findings closed and time to decide.

Set a starting value and report the trend every quarter. Say honestly that the credit is shared: EA influences these results but does not own them alone.

**Full answer:**

EA teams that measure themselves by documents written, reviews held or models kept get cut in the first bad year. The CFO's question is fair, and the answer must be in her language.

**1. Start with the purpose of EA at NexaCorp.** From [Chapter 1](#ea-what-is): help the business spend less on duplicate technology, release faster and carry less risk. So measure these things.

| Outcome | Measure | Baseline (month 1, illustrative) | Now (month 12, illustrative) |
|---|---|---|---|
| Lower cost | Cloud cost per active customer | £6.90 | £5.30 |
| Less duplication | Applications per business capability | 2.6 | 1.7 |
| Faster delivery | Change lead time, median | 9 days | 3 days |
| Faster decisions | Architecture decision time, median | 9 weeks | 4 days |
| Less risk | Open high-severity (serious) architecture risks | 31 | 9 |
| Simpler set of systems | Databases and front-end frameworks | 30 and 5 | 19 and 3 |

**2. Put money on the biggest items.** Switched-off applications save licences and hosting. Merged databases save running cost and people's time. Duplicate systems that were never built save years of engineering. Add these up carefully, and do not overstate them. For example, count a third payment service only if a team really had it in its plan.

**3. Be honest about who caused what.** EA does not cut the cloud bill alone. FinOps and the teams do.

Say so. "EA's role was to make the cost visible, set the standards and broker the decisions." ("Broker" means help people reach them.) A CFO trusts a modest, honest claim much more than a heroic one.

**4. Add leading indicators (early signs).** Look at use of the paved road, the percentage of decisions with ADRs and the share of spend linked to capabilities. These show whether future results are on track.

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

> 🔗 **Deep dive:** DORA metrics and how to measure delivery are explained in [Agentic SDLC · Ch 10 · Measuring what actually matters](#agentic-change-roi/h-measuring-what-actually-matters). Linking capabilities to spend is in [Chapter 2](#ea-capabilities).

**What great candidates add:**
- They agree the measures **with the CFO at the start**, so the ROI talk is not a surprise exam.
- They report **cost avoided** separately from **cost saved**, and are careful about the first.
- They include a measure that is **not a number**. An example is a survey every quarter. It asks engineering leaders if architecture helps them or gets in the way.

**Red flags:**
- "EA's value can't really be measured."
- Counting documents: the number of diagrams, models or reviews.
- Claiming all the cloud savings as EA's own.

**Interviewer / CTO follow-up:** *Seema says, "Those numbers would have improved anyway as we matured." How do you respond?*

**Answer:** "Some of them probably would. That is why I point to the exact decisions that EA helped to make, and their measured effect: the merge of the payment services, the databases we retired, the fall in decision time." I would also invite her to choose one area where we test it. If EA stopped working on it for two quarters, would it still improve?

Honest measurement includes being willing to learn that we are not needed somewhere.

**Interviewer / CTO follow-up:** *If you had to cut the EA team by half, what would you stop doing?*

**Answer:** I would stop anything that does not change a result. That means keeping detailed models of stable systems, reviewing decisions that can be undone, and writing reference documents that nobody reads. I would keep:

- capability mapping with owners;
- the decision process for one-way doors;
- the work with the platform team on the paved road;
- support for FinOps.

A smaller EA team that helps teams is worth more than a larger one that inspects them.

---

## Part D · Estate, organisation and people

### Q54. NexaCorp acquires a 120-person competitor with a completely different stack: AWS, a Python monolith, MongoDB and its own identity system. The board wants "synergies" within a year. How do you approach the technology integration?

> **The idea:** First ask why the company was bought, and protect that. Join systems only where it adds value.

**Short answer:** (Synergies means gains from joining two companies.) Integrate to get the value the company paid for, not to make things tidy. First find out why we bought them (customers, product, people or technology), then protect that.

In the first 100 days, secure the basics (identity, security, compliance, access to data). Join systems only where this creates value. Many bought systems should run side by side for a year or more, connected by APIs, while the teams keep releasing.

**Full answer:**

The most common technology mistake in M&A (mergers and acquisitions, joining or buying companies) is to start a big move because two sets of tools "should" be one. This uses up the energy of the bought team, slows their product and makes their best engineers leave.

Often it destroys the value that the company paid for.

"Now we have two of everything," says a board member. "Which one do we switch off first?"

"What did we buy them for?" asks the candidate.

"For their customers, and for the product for tradespeople."

"Then I'd touch those two last."

**1. Start from the reason for the deal.** Ask the CEO and the deal team: why did we buy them?

| If we bought them for… | Integration priority | What to leave alone |
|---|---|---|
| **Customers** | One sign-on for customers, selling more products to them, billing | Their internal tools |
| **A product** | Keep releasing it. Connect it to our customer journeys by API | Their architecture |
| **People** | Keep the key engineers. Give them interesting work | Do not force a rewrite on day one |
| **Technology** | Bring their technology into our platform on purpose | The systems around it |

At NexaCorp, the competitor was bought for its **customers and its insurance product for tradespeople**. So the product must keep releasing, and the customer's journey must be joined up.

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

- **Basic security:** who has admin (full control) access, where are the secrets (passwords and keys), what is open to the internet? A bought company is often the weakest point in the group.
- **Identity:** connect staff sign-in early, so people can work together and access can be removed from one place.
- **Compliance:** PCI scope, GDPR records of how data is processed, SOC 2 promises. Find surprises before customers or auditors do.

**3. Connect by API, not by moving.** The bought product offers APIs for policy data and quotes. NexaCorp's journeys call them. Customer data goes into the Customer 360 data product (one full view of each customer) through the master data registry (the official list). Their systems stay on AWS for now.

**4. Decide the long-term platform with evidence.** After six to twelve months, decide whether to move to Azure. Base it on cost, skills and legal needs, not on "one cloud is tidier". If the answer is "move", let the bought team lead it, step by step (strangler), product by product.

> 🔗 **Deep dive:** joining identity across organisations is in [Design Patterns · Ch 12 · Gatekeeper, federated identity and health](#dp-ops-security). Master data across systems is in [Chapter 8 · Master and reference data](#ea-data-ai/h-master-and-reference-data-the-customer-with-six-definitions).

**What great candidates add:**
- They plan with HR how to **keep** key engineers before they announce any technical change.
- They insist on a rule of **"no forced migrations in the first six months"**, to protect the bought company's roadmap.
- They put the bought systems in the **EA repository** within 60 days, so decisions are based on facts.

**Red flags:**
- "Day one: we migrate them to Azure and our microservices."
- Ignoring the bought company's security and compliance state.
- Savings plans that assume cutting engineers from the bought team.

**Interviewer / CTO follow-up:** *The board's synergy target assumes £1.5M a year of technology savings in year 1. You think that's unrealistic. What do you do?*

**Answer:** Tell the CFO and CEO early, with the details. Say which savings are realistic in year 1 (duplicate SaaS licences, tools, some hosting). Say which need a move that takes 18–24 months. I would suggest a target in phases.

I would also point out the risk of forcing savings in year 1: losing the engineers who keep the bought product running. It is better to change a target in month 2 than to miss it in month 12.

**Interviewer / CTO follow-up:** *The acquired CTO is talented but resists every integration step. How do you work with them?*

**Answer:** Treat them as a partner, not as a problem. Give them a real role in the joint architecture forum and ownership of the integration roadmap for their product. Ask what they are protecting.

Often it is their team's freedom and their product's quality, and both are fair. If we agree on the reason for the deal and the "no forced migration" rule, most resistance goes away. If it does not, it becomes a talk between leaders, with Vikram.

---

### Q55. NexaCorp runs 30 databases across 8 engines. How do you consolidate them, and how far?

> **The idea:** The goal is less risk and cost, not a perfect number. Start with what is unused or unsupported.

**Short answer:** (To consolidate means to combine into fewer.) Combine to reduce risk and cost, not to reach a special number. Sort the databases by business value and technical health. Retire the dead ones.

Move the unsupported or unpatched ones first (no security updates). Put new work on a small approved set of database engines on the tech radar. Keep "one database per service" as a principle.

The aim is fewer *engines and platforms*, not fewer databases.

**Full answer:**

"30 databases" sounds like a problem, but the number alone is not. With microservices, many databases can be healthy, because each service owns its data. NexaCorp's real problems are:

- **eight engines** (more skills, updates and tools to look after);
- **four unsupported versions**;
- **three databases that nobody owns**;
- a **shared database** that five services write to directly.

"So let's say ten," says Vikram. "Ten databases, by the end of the year."

"Which twenty do we switch off?" asks the candidate.

"I don't know."

"Neither do I. But I know three that nobody owns. I'd start there."

**1. List and sort.** For each database: owner, engine and version, business capability, data sensitivity class, size, cost, and how many services use it.

**2. Use a TIME-style sort** (tolerate, invest, migrate, eliminate):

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

**3. Set the target engines on the tech radar.** For example:

- Azure SQL for relational (table) data and transactions;
- Cosmos DB for very large volumes of document data;
- Azure Database for PostgreSQL where open source matters;
- plus the analytics platform.

Everything else moves to **Hold**: no new use.

**4. Order the work by risk.**
- **Eliminate** the databases with no owner first: quick wins, and less for attackers to reach.
- **Migrate** unsupported versions next: that is a security and compliance risk today.
- **Separate the shared database** carefully, one service at a time. Each service gets its own schema (set of tables) or database, with an API in front.
- **Tolerate** healthy unusual ones until there is a natural reason to move them.

**5. Make the standard enforce itself.** The paved road offers the approved engines as templates. Azure Policy can limit which database types are allowed in application landing zones, with a way to ask for exceptions.

> 🔗 **Deep dive:** why a shared database is a trap, and how to split it, is in [Services · Ch 3 · The shared-database trap](#services-data/h-the-shared-database-trap). Choosing the right engine for each workload is in [System Design · Ch 5 · Polyglot persistence](#sd-storage-engines/h-5-polyglot-persistence) (using different databases for different needs). The tech radar is in [Chapter 5](#ea-tech-strategy).

**What great candidates add:**
- They separate **too many engines** (bad) from **one database per service** (often good).
- They count the **people cost**: each extra engine needs skills for updates, backup, tuning and on-call.
- They plan **checks of the moved data**, not only a switch date. These are row counts, checksums (a code that shows data is unchanged) and reading from both systems at once.

**Red flags:**
- "We'll consolidate into one big database."
- A target number of databases with no reason.
- Moving healthy systems first because they are easy, while unsupported ones stay at risk.

**Interviewer / CTO follow-up:** *A team insists its use case needs a graph database, which isn't on the radar. What do you do?*

**Answer:** Ask for the evidence: what queries, at what scale, and have they tried the approved engines? If the need is real, it goes on the radar as "Assess" or "Trial", with the team responsible for running it and a review date.

The radar is not a ban. It is a default, with a fair way in for new needs. What I will not accept is a new engine with nobody responsible for running it.

**Interviewer / CTO follow-up:** *How do you show Seema the value of this work?*

**Answer:** In running cost and risk: licences and hosting saved from retired databases, hours of updates and on-call removed, and the number of unsupported versions down to zero. The last one matters to her too, because an unsupported database will probably become a finding at the next audit.

---

### Q56. Vikram asks you to help restructure 22 engineering teams around value streams instead of technology layers. How do you do it without breaking delivery?

> **The idea:** Team changes reshape the system too. Move in steps and design it with the engineers.

**Short answer:** Design the target from the value streams and the architecture together, because Conway's law means that the team structure will shape the system. Use the four team types from Team Topologies. Move in waves, not all at once.

Keep on-call and ownership clear at every step. Measure flow before and after. Most of all, involve engineers in the design.

A reorganisation done to people fails more often than one done with them.

**Full answer:**

NexaCorp's teams are organised by technical layer: a front-end team, an API team, a database team, a payment integration team. Every customer feature needs four teams to work together. That is why delivery is slow, and why two teams built the same payment service.

**1. Start from value streams.** From the capability map: quote and buy, pay and collect, claim, renew. Each value stream gets **stream-aligned teams** that can deliver from start to end.

**2. Use Team Topologies.**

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

- **Stream-aligned** teams own a part of a value stream from start to end.
- A **platform** team (Ritu's) offers the paved road as a service.
- An **enabling** team, with architects and data experts, helps stream teams learn new ways of working, then steps back.
- A **complicated-subsystem** team owns the pricing models, which need expert skills.

**3. Use the inverse Conway manoeuvre on purpose.** Decide the architecture you want (for example, one payments domain with clear APIs) and shape the teams to match. If two teams share a service, you get two half-owners. For example, both see the alarm at night, and both think that the other team is already up. If one team owns two services that are not related, you get one service that nobody looks after.

**4. Move in waves.** Start with one value stream, such as pay and collect, where the pain is biggest. Learn, then move the next one. At every step, check: does every service have exactly one owning team? Is every on-call rota (schedule) covered?

**5. Measure flow.** Before and after: lead time for change, the number of teams needed for each feature, deployment frequency and a survey of engineers. If flow does not improve after two quarters, look at the design again.

> 🔗 **Deep dive:** Conway's law says architecture copies the organisation chart. To learn more, see [Services · Ch 2 · Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart). For value streams and capability maps, see [Chapter 2](#ea-capabilities). For leading change across autonomous teams, see [Chapter 10](#ea-leading-influence).

**What great candidates add:**
- They bring in **HR and line managers** early: reorganisations change people's managers, careers and sometimes contracts.
- They watch **cognitive load** (how much a team must keep in mind): a stream team with too many services will become slow again.
- They let engineers **say which team they prefer** where possible. It is one of the cheapest ways to keep people.

**Red flags:**
- A sudden full reorganisation announced at a company meeting, with nobody asked first.
- Designing teams without looking at the architecture, or the other way round.
- Leaving services with no clear owner "during the transition".

**Interviewer / CTO follow-up:** *The database team will disappear as a team. Its manager is upset. What do you do?*

**Answer:** Talk to him early and honestly, and give him a real choice. His team's skills are valuable. Some people could form the core of a data platform capability inside the platform team.

Others could join stream teams as database experts. He might lead the enabling work on combining databases. The message is "your expertise is moving closer to where it's needed".

It must be true, not a polite cover for bad news.

**Interviewer / CTO follow-up:** *Three months in, lead time has got worse. Do you reverse it?*

**Answer:** Not yet. A dip during a reorganisation is normal, because people are learning new code and new working relationships. I would check if it is the normal dip or a fault in the design.

Are stream teams waiting for another team for every change? If yes, a platform capability is missing or a boundary is in the wrong place, and I would fix that. I would set a clear checkpoint, for example two quarters, and say in advance what result would make us change direction.

---

### Q57. Your lead architect on the payments modernisation resigns halfway through. He holds most of the design in his head. What do you do?

> **The idea:** The real risk is knowledge held by one person. Write it down, share it and fix how that happened.

**Short answer:** Make things stable, write down the knowledge, share it out, then fix the system that let one person hold so much. Use the notice period (the weeks before he leaves) to record decisions as ADRs and walk-throughs, not to finish more features.

Share ownership between two or three people. Give a promising engineer like Arjun a bigger challenge with real support. Slow the programme if needed, instead of going on with lost knowledge.

**Full answer:**

When a key person leaves, you learn if your architecture practice is a system or a group of heroes. At NexaCorp, the lead payments architect has four weeks' notice, and the strangler migration is half done.

**1. Have the honest talk first.** Understand why he is leaving. Sometimes you can fix it. If you cannot, a respectful goodbye makes him much more willing to hand over properly. Agree that his notice period has one goal: **passing on knowledge**.

**2. Record decisions, not documents.**

| Activity | Output | Time |
|---|---|---|
| List every open and recent decision | A list of ADRs to write | Week 1 |
| Write ADRs for the ten most important decisions | ADRs with the situation and the rejected options | Weeks 1–2 |
| Recorded walk-throughs of the target design and the migration plan | Videos and a set of diagrams | Weeks 2–3 |
| Work together on current decisions with the people who take over | They decide, he reviews | Weeks 2–4 |
| Risk list: what worries him most | A one-page risk register | Week 4 |

**3. Share out ownership.** Do not replace one hero with another. Split the role:

```mermaid
flowchart LR
  L["Departing lead architect"] --> S["Arjun<br/>payments target design"]
  L --> M["Amit's tech lead<br/>migration execution"]
  L --> Y["You<br/>stakeholders and decisions"]
  S --> F["Architecture forum<br/>review of one-way doors"]
  M --> F
```

**4. Give Arjun a bigger challenge, with support.** He is brilliant but very direct. This is his chance to grow into an architect. Give him the target design, join him in talks with stakeholders, and agree clearly what he decides alone and what comes to you.

**5. Make a new, honest plan.** Tell Vikram and Sandeep that the programme may be a few weeks slower, and why. A small, honest delay is better than rushing on and making a one-way-door decision without the knowledge to make it well.

**6. Fix the system.** The real failure was that the design lived in one person's head. From now on: ADRs for every important decision, architecture walk-throughs recorded every quarter, and at least two people who can explain each critical system.

> 🔗 **Deep dive:** ADRs as the memory of the organisation are in [Chapter 3](#ea-adr-rfc). Mentoring an engineer towards architect is in [Chapter 10](#ea-leading-influence).

**What great candidates add:**
- They check the **bus factor** (how many people must leave before the work stops) for all critical systems, not only this one.
- They ask if this shows a **problem with keeping people**: workload, career path, recognition.
- They stay friendly: good people sometimes come back, or become advisers.

**Red flags:**
- Asking the leaving architect to "finish as much as possible" in the notice period.
- Hiring a replacement from outside and expecting them to learn two years of background in a month.
- Hiding the effect on the timeline from the sponsor.

**Interviewer / CTO follow-up:** *Arjun makes a strong design call, but delivers it so bluntly that Sandeep's team is upset. How do you handle it?*

**Answer:** Privately, and as a separate matter. I would tell Arjun that the decision was right, and that the way he said it lost him support that he will need later. I would give an exact example of what he said, and another way to say it.

Then I would help him repair things with Sandeep's team, ideally by asking them for ideas on how to build it. Being right is half of an architect's job. Having people follow you is the other half.

**Interviewer / CTO follow-up:** *Should you counter-offer to keep him?*

**Answer:** (A counter-offer is a better offer to make him stay.) Make one only if the reason he is leaving is something we should fix anyway. Examples are pay below the market or no career path. And make it only if it is fair to his colleagues.

A counter-offer that only buys time usually fails within a year. It is better to spend on making sure that one person leaving can never stop a programme again.

---

### Q58. NexaCorp sells to EU customers and uses AI in claims, fraud and premium finance. As CTO, design the AI governance programme in light of the EU AI Act.

> **The idea:** You can't govern what you haven't listed. Then give higher-risk systems more proof and more human checks.

**Short answer:** List every AI system. Put each one into the Act's categories with legal advisers. Run one internal process:

- an intake sorted by risk level;
- a register of models and agents (AI programs that act by themselves);
- more evidence for higher risk;
- human checks that really work;
- a paved AI platform that makes compliance the default.

Treat the high-risk deadlines as fixed dates for planning. Under the Digital Omnibus, Regulation (EU) 2026/1744, Annex III duties apply from 2 December 2027 and Annex I from 2 August 2028. Check EUR-Lex (the official EU law website) for later changes.

**Full answer:**

**1. Know the shape of the law.** The EU AI Act entered into force on 1 August 2024. Banned practices have applied since 2 February 2025, and duties for general-purpose AI models since 2 August 2025.

The high-risk duties were first due from 2 August 2026. But the **Digital Omnibus, Regulation (EU) 2026/1744, in force since 27 July 2026**, moved them. **Annex III (stand-alone) high-risk systems now apply from 2 December 2027**. **Annex I (built into products) ones apply from 2 August 2028**. Check EUR-Lex for later amendments.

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

**2. Sort NexaCorp's systems.** NexaCorp is mostly a **deployer** (it uses AI made by others), using models through Microsoft Foundry and SaaS tools.

"Six systems," says Rajesh. "That's not many."

"Six that somebody told us about," says the candidate. "That's why the list comes first."

| System | Likely category, for legal to confirm | Why |
|---|---|---|
| Premium-finance creditworthiness (can they repay) for sole traders | Possibly **high-risk** (Annex III) | Judging the credit of individual people |
| CV screener for hiring | Possibly **high-risk** (Annex III) | Recruitment and selection |
| Claims summariser | Not high-risk as designed | It only summarises. A person decides |
| Support chatbot for customers | **Transparency** duties (being open) | People must know that they are talking to AI |
| Fraud signals agent | Generally not high-risk | Fraud detection is left out of the credit item. Check with legal advisers |
| Code assistants | Minimal | Used by developers inside the company |

**3. Run one governance process, not two.** The internal levels control everything. The Act's categories are one input for choosing the level.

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

**4. Start collecting evidence now for systems that may be high-risk.** As a deployer of a high-risk system, NexaCorp must:

- use it as the provider (maker) instructs;
- give the human oversight job to people with the right skills;
- monitor it and keep logs;
- in some cases, tell the people affected.

Some deployers judge credit, or set prices for life and health insurance. They may also need a **fundamental rights impact assessment** (a study of effects on people's basic rights).

NexaCorp may build its own credit model. Then it becomes a **provider**, with much heavier duties. These are risk management, data governance, technical documents, a conformity assessment (a formal check that it meets the law) and registration.

That is a strategic decision, and it may change the build or buy answer for premium finance.

**5. Use standards as a frame.** ISO/IEC 42001 gives the structure of the management system. The NIST AI RMF (Govern, Map, Measure, Manage) shapes the risk assessment. Sanjay's ISO 27001 (information security) processes are reused.

**6. Put the controls into the platform.** The AI paved road includes Microsoft Foundry, content safety and evaluations (tests of model quality). It also includes the AI gateway, Purview labels and DLP, and Azure Policy. With it, most duties happen by default: logging, approved models, using as little data as possible and tracking cost.

> 🔗 **Deep dive:** for the full programme, templates and Azure mapping, see [Chapter 8 · Risk tiering: four tiers, mapped to the law](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law). Also see [The EU AI Act timeline](#ea-data-ai/h-the-eu-ai-act-timeline-with-the-hedge) and [The model and agent register](#ea-data-ai/h-the-model-and-agent-register-your-memory). For the set of model-risk evidence for agents, see [Agentic SDLC · Tier 3 · Q52](#agentic-interview-tier3/h-q52-rekha-must-sign-off-the-agent-platform-under-apexbank-s-model-risk-policy-what-evidence-do-you-give-her).

**What great candidates add:**
- They separate **provider** and **deployer** duties, and notice when a build decision changes the role.
- They link the Act to **GDPR**: Article 22 (automated decisions), DPIAs and a legal reason for using data still apply next to it.
- They cover the **UK** too, where regulators such as the ICO (data) and FCA (finance) apply existing rules to AI instead of one AI law.

**Red flags:**
- "The deadline moved, so we can wait."
- Engineers deciding by themselves which category a system is in, without a legal review.
- A separate AI compliance office that repeats the work of security, privacy and model governance.

**Interviewer / CTO follow-up:** *The Omnibus gives us until December 2027 for the high-risk systems. Divya asks why we're not just switching premium-finance scoring back on until then. What do you say?*

**Answer:** "Because the obligations are only part of the risk." The GDPR rules on automated decisions and fairness already apply. A biased (unfair) credit decision harms a real person today, and the FCA expects fair treatment now.

I would suggest switching it back on with a person making every decision, with logging and fairness testing in place. This is most of what the Act will require anyway. That gets the value back this quarter, and makes December 2027 a simple formality instead of a rush.

**Interviewer / CTO follow-up:** *How do you report AI governance to the board?*

**Answer:** One page, every quarter:

- number of AI systems in each risk level;
- the possibly high-risk ones and how ready they are for the Annex III date;
- incidents and near misses;
- time taken for intake of low-risk cases, so the board sees that we help as well as control;
- AI cost for each use compared with its value.

Plus one sentence on any legal changes, noting that we check EUR-Lex for amendments.

**Interviewer / CTO follow-up:** *A team wants to fine-tune a general-purpose model on NexaCorp claims data and offer it to partners. Does that change anything?*

**Answer:** (Fine-tuning means extra training on your own data.) It could change a lot. If we offer a model to others under our name, we could become a **provider**. Depending on how much we change the model, duties for general-purpose AI models may also apply.

There are also GDPR questions about the purpose and the legal reason for training on claims data. I would send it through Tier 3 intake with the legal team, and first ask the business question: is this a business we want to be in?

---

## Questions to ask your interviewer

At executive level, your questions are part of the test. They show how you think about the job. Good ones:

- "What would make you say, a year from now, that hiring an enterprise architect was the right call?"
- "Where does architecture sit in decision-making today: who decides on a new vendor, a new region, a new core technology?"
- "What's the relationship between technology and finance like? Who owns the cloud bill?"
- "What was the last big technology decision that went wrong, and what did the organisation learn?"
- "How does the board hear about technology risk today?"
- "What's the one thing you'd like me not to change in my first six months?"

## Key takeaways

- **Start with the answer, then what is at risk, then the plan, then the people.** Executive answers live at the people step.
- **Turn everything into money, customers or risk.** Unit cost matters more than total cost. Risk tolerance matters more than technology taste.
- **Take the personal side out of conflict.** Duplicate services, failed suppliers and leaving architects are failures of the system to fix, not people to blame.
- **Let teams help themselves with governance.** Decide things that can be undone inside teams, and review only one-way doors. Put the rest into the platform, and publish the queue numbers.
- **Say no to methods, not to goals,** and always bring an option that reaches the goal another way. Hold legal and safety limits without negotiation.
- **Pay for big change in stages that are earned.** Each stage gives value by itself. So a budget cut slows the programme instead of killing it.
- **Measure EA by results,** with honest credit and early indicators.
- **Run AI governance as one process sorted by risk.** Plan to the Digital Omnibus dates under Regulation (EU) 2026/1744. They are 2 December 2027 for Annex III and 2 August 2028 for Annex I. Check EUR-Lex for later amendments.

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
- Amazon's narrative memos (written reports instead of slides) and "one-way door, two-way door" decision-making, as described in Amazon shareholder letters.
- Regulation (EU) 2024/1689, the EU Artificial Intelligence Act, and Regulation (EU) 2026/1744 (the Digital Omnibus); check EUR-Lex for later amendments.
- Regulation (EU) 2016/679 (GDPR), Articles 22, 33 and 35; Regulation (EU) 2022/2554 (DORA). UK operational resilience rules from the FCA and PRA (check which apply to your firm).
- ISO/IEC 42001:2023 and the NIST AI Risk Management Framework (AI RMF 1.0).
- Gartner's TIME model (tolerate, invest, migrate, eliminate), described in general.
