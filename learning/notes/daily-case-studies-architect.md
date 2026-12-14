---
title: Architect case studies
track: Daily
date: 2026-12-01
summary: Three end-to-end case studies of the situations a solution architect faces (a troubled project, a sceptical client and a new AI practice), showing how the skills in this section work together, step by step.
---

## In short

It's your first Monday on a project in month four of six. The status report on your screen says **green**. The migration tracker beside it is three weeks behind, the offshore and onshore leads haven't spoken directly in a week, and the sponsor expects good news on Friday. Which do you touch first?

Real work never tests one skill at a time. A single week can need a calm status update, a hard conversation, a conflict resolved and an idea pitched. These three case studies follow a solution architect through realistic situations from start to finish. At each decision point, you'll see **the choice, the words used, and why**, with links to the skill pages.

> **About these cases:** they are **composite case studies**, built from situations that commonly happen on consulting and enterprise projects. They are not records of specific real projects, and the names are invented. They are written so you can rehearse the skills.

## Case study 1: Rescuing a project that is going red

### Background

A US asset-management client has a reporting modernisation project. The architect joins in month four of a six-month plan. On paper, the project is **green**. In reality:
- data migration is three weeks behind,
- the offshore and onshore teams are blaming each other,
- the client's sponsor hears only good news in status reports,
- two senior developers disagree openly about the database design.

### Week 1: listen before acting

**Decision:** don't announce changes. Spend the first week listening.

**What the architect did:**
- Thirty-minute one-to-ones with every team member, asking three questions:
  1. "What's working well?"
  2. "What's slowing you down?"
  3. "If you could change one thing, what would it be?"
- Read the last six status reports and compared them with the backlog.

**What emerged:** the real problem wasn't skill. It was **unclear handovers**, **one design decision nobody had recorded**, and **status reports that hid risk**.

**Skills used:** active listening (*Presence and personal habits*), introducing yourself to a tired team (*Introducing yourself*).

**The everyday analogy:** a new doctor on the ward reads the chart and talks to the nurses before changing any prescription. Where the analogy breaks: in an emergency (production down), you act first and listen after. A listening week suits a slow-burning problem, not a fire.

> **Boundary check:** if go-live is ten days away, compress the week into two days and one decision. Say up front "this week I'm listening, decisions come next week", or silence reads as approval of the status quo.

### Week 2: tell the truth upward

**Decision:** change the status from green to **amber**, with a recovery plan, before the client discovers the delay on their own.

**The architect said to the delivery manager first, privately:**
> "I know this is uncomfortable, but the project isn't green. Migration is three weeks behind. If we report it now with a recovery plan, we keep the client's trust. If they find out in month six, we lose it. I'll help you present it."

**The status update sent to the sponsor:**
> **Status: Amber.** Migration is three weeks behind because source-data quality is worse than planned. **Recovery plan:** automated data clean-up (in progress) and a phased go-live: core reports on the original date, the rest three weeks later. **Decision needed by Friday:** approve the phased go-live.

**Sponsor's reaction:** "Thank you for being straight with me. Phase it."

**Skills used:** difficult conversations (pushing back on your own manager, giving bad news), BLUF status updates (*Meetings, updates and emails*).

> **Boundary check:** bad news early is a gift only with a plan or a clear decision attached. Raw alarm with no options just moves your anxiety upward.

**Edge cases and exceptions:**

- **The sponsor asks "Why am I only hearing this now?"** Don't defend old reports; own the present: "You should have heard sooner. From now on you'll get the real status every Friday, risks first."
- **The recovery depends on something you don't control,** such as the client fixing source data. Name that dependency in the update. Amber with a named dependency is honest; amber with hope is a red in waiting.

**Real-world link:** GitLab's openness during its 2017 outage (*Real-world case studies*): early, honest news builds more trust than late surprises.

### Week 3: resolve the design conflict

**Situation:** Arjun wants one shared database; Meera wants separate reporting and transactional stores. The debate has become personal.

**What the architect did:**
1. Met each privately to understand their concerns: Arjun cared about **simplicity for a small team**; Meera cared about **month-end performance**.
2. Brought them together with **agreed criteria first**: performance at month-end, team skills, cost, migration risk.
3. Asked both to **co-write the comparison**.
4. Recorded the decision in an **ADR**, with both names on it.

**Outcome:** separate stores, with Arjun's simplification ideas adopted for the reporting side. Both felt ownership.

**Skills used:** the five-step conflict method and "agree criteria first" (*Handling team conflict*), ADRs (*Daily jargon*).

**What the architect said when they met together:**
> "Before we compare designs, let's agree what good looks like. I've heard four things: month-end performance, what this team can support, cost and migration risk. Anything missing? Then let's score both options against those, together."

> **Boundary check:** criteria first works when the clash is about priorities. If it's personal history, it needs a private conversation; if one design is simply wrong, you decide and explain why.

> 🔗 **Deep dive:** Writing the ADR so the losing side still feels heard is covered in [Enterprise Architecture · Ch 3 · ADRs and RFC culture — Writing blamelessly: the context is a time capsule](#ea-adr-rfc/h-writing-blamelessly-the-context-is-a-time-capsule).

### Week 4: fix the handover process

**What the architect did:** agreed with both team leads a written **end-of-day handover note**, a **14:00 US cut-off** for changing stories, and **build checks before merge**.

**Result after three weeks:** broken builds fell from several a week to about one, and the blame messages stopped.

**Skills used:** introducing a new process (*Introducing new things to the team*), offshore/onshore scenario (*Handling team conflict*).

**Edge case:** a cut-off set in US time lands late at night for an offshore team, so check what it means in their time zone, and review the handover note at the next retro. Drop any field nobody reads, or the note quietly dies.

### Outcome

Core reports went live on the original date and the rest three weeks later, as promised. The sponsor later extended the engagement into a second phase.

The whole rescue at a glance, week by week:

```mermaid
timeline
  title Rescuing the project, week by week
  Week 1 : One-to-ones with every team member : Last six status reports compared with the backlog
  Week 2 : Status changed from green to amber, with a recovery plan : Sponsor approves the phased go-live
  Week 3 : Arjun and Meera agree the criteria first : Decision recorded in an ADR with both names
  Week 4 : Handover note, 2 pm US cut-off and build checks before merge
  Three weeks later : Broken builds fall to about one a week
  Go-live : Core reports on the original date : The rest three weeks later
```

### Lessons

1. **Listen first, act second.** The real problems were different from the visible ones.
2. **Bad news early is a gift.** Amber with a plan beats green that turns red.
3. **Conflicts about design are often about different priorities.** Make the criteria explicit.
4. **Fix the process, not the people.**

### Discussion questions

- What would have happened if the status had stayed green for two more months?
- How would you handle it if the delivery manager refused to change the status?
- Which of your current projects would benefit from a "listening week"?

> **Mini-challenge:** spot what's wrong with the status line the project was sending before week 2: "**Status: Green.** Migration progressing well; some data-quality challenges being worked through. Team morale high."

<details><summary>Answer</summary>

Green while three weeks behind; the real risk hidden in soft words ("challenges being worked through"); no number, no plan, no decision asked. Compare it with the amber update in week 2: cause, recovery plan and a dated decision.

</details>

## Case study 2: Winning over a sceptical client and turning it into new work

### Background

A healthcare client has had disappointing experiences with AI vendors. Their IT director opens the first meeting with: "We've had three vendors promise AI miracles this year. None delivered." The architect's team has been hired for a small integration project, **not** AI.

### Month 1: earn trust on the basics

**Decision:** don't mention AI at all. Deliver the integration project brilliantly.

**What the architect did:**
- Weekly updates in the **same format**, always on time, always with risks first.
- Kept every small promise: "I'll send the diagram by Thursday" arrived Wednesday.
- Spent the **first five minutes** of calls on genuine small talk, remembering details (the director's daughter starting university; a planned trip to Japan).

**Skills used:** status updates (*Meetings, updates and emails*), building trust through small kept promises (*Presence and personal habits*), small talk (*Articulate*).

**The everyday analogy:** a new restaurant wins regulars by getting the bread and the bill right before anyone trusts its tasting menu.

> **Boundary check:** "don't mention AI" is a tactic for a burned client. For a client who asks about AI on day one, hiding what you know just wastes their time.

### Month 2: spot the real pain

During a call, a clinical operations manager mentioned:
> "My team spends hours every week reconciling discharge summaries against the coding system. It's mind-numbing."

**The architect asked follow-up questions instead of pitching:**
> "How many summaries a week? How long does each take? What happens when a code is wrong?"

**The numbers:** about 400 summaries a week, about 10 minutes each, which is **more than 60 hours a week**. Coding errors also delay billing.

**Skills used:** listening for pain, sizing the pain (*Turning ideas into client projects*).

**Edge cases and exceptions:**

- **The numbers are one person's estimate.** "Hours every week" is a feeling until measured. Ask to sit with a coder for an hour and time ten summaries.
- **The person in pain can't buy.** Operations feels it; IT and finance sign. Size it in each one's terms: hours for operations, billing delays for finance.

### Month 3: involve the gatekeepers first

Knowing the IT director's scepticism, the architect went to **compliance and the IT director first**, before any pitch:
> "Before we suggest anything, if an AI tool ever helped with discharge summaries, what would it need to prove to you?"

**Their conditions:** patient data stays in the client's own cloud; every suggestion is traceable to the source text; a human always approves; no "black box".

**Skills used:** stakeholder management, gatekeepers as co-owners (*Stakeholder management*), influence through involvement (*Influencing and negotiation*).

> **Boundary check:** early gatekeepers can stall you if their conditions keep moving. Get the conditions written down, and agree that meeting them earns a pilot.

### Month 4: the one-page proposal

> **Problem:** 60+ hours a week spent manually checking discharge summaries against codes; errors delay billing.
> **Idea:** an assistant that suggests codes **with the exact sentence it relied on**; a coder approves or rejects each one.
> **Built around your rules:** runs in your cloud, every suggestion traceable, a human approves everything.
> **First step:** a 6-week pilot with one department.
> **Success measure:** at least 30% time saved per summary, with no drop in accuracy, measured by your own coders.

**The IT director's response:** "This is the first AI proposal that started with our concerns. Let's try it."

**Skills used:** SCQA and BLUF (*Speaking clearly*), one-page proposal (*Turning ideas into client projects*).

### Month 6: honest results

The pilot saved about 35% of time on standard summaries but struggled on complex multi-condition cases. The architect presented exactly that, with a recommendation: **roll out for standard cases now; improve complex cases in phase two**.

**Outcome:** the client funded the rollout and a phase two.

> **Mini-challenge:** your sales lead wants the results slide titled "Up to 35% time saved". Why push back, and what title would you use?

<details><summary>Answer</summary>

"Up to" is technically true but hides the complex cases, the same buried-caveat trap as NASA's Columbia slide (*Real-world case studies*). Use: "35% faster on standard summaries; complex cases need phase two." The director will find the complex cases anyway, and six months of trust rides on it.

</details>

The same six months from the IT director's side. The trust scores, from 1 (sceptical) to 5 (convinced), are illustrative:

```mermaid
journey
  title The IT director's trust, month by month
  section Month 1
    Opens the first meeting doubting AI vendors: 1: IT director
    Gets on-time weekly updates with risks first: 3: IT director
    Sees small promises kept early: 3: IT director
  section Month 3
    Asked what an AI tool would need to prove: 4: IT director
  section Month 4
    Reads a proposal built around their own rules: 4: IT director
  section Month 6
    Hears honest, mixed pilot results: 4: IT director
    Client funds the rollout and a phase two: 5: IT director
```

### Lessons

1. **Trust is earned on the small things first.** Nobody buys big ideas from someone who misses small deadlines.
2. **Ask about pain before proposing solutions.**
3. **Bring blockers in early** and design around their concerns.
4. **Honest, mixed results build more credibility** than a perfect-looking demo.

### Discussion questions

- Why didn't the architect mention AI in month one?
- What would have happened if the pitch had gone to the business first, without compliance?
- How would you present the pilot if it had saved only 10%?

## Case study 3: Building an AI-assisted delivery practice across projects

### Background

The architect's company wants teams to use AI coding assistants. Some teams already use them informally; others refuse. There are no shared rules, and one client has asked, worried: "Is AI writing our code?"

### Step 1: understand where people are

**Short survey and conversations across five projects** showed three groups:
- **Enthusiasts:** already using AI tools, sometimes without review.
- **Sceptics:** worried about quality, security and job security.
- **Unaware:** not tried it, no strong view.

**Skills used:** listening, ADKAR "where is each person?" (*Introducing new things to the team*).

### Step 2: agree the rules with the right people

The architect formed a small working group: **one enthusiast, one sceptic and one security lead**.

> To the sceptic: "You see the risks clearest. I'd like you to write the review rules."

**The agreed guidelines (one page):**
1. AI-assisted code goes through the **same review** as any other code.
2. **No client secrets or personal data** in prompts.
3. Use AI for **boilerplate, tests and documentation first**; use it for design only with senior review.
4. Teams track **simple measures**: time on routine tasks, defect rates.
5. **Tell clients openly** how AI is used, in the project's governance documents.

**Skills used:** turning your biggest critic into a co-owner (*Introducing new things to the team*), influence (*Influencing and negotiation*).

**The everyday analogy:** asking the sceptic to write the rules is like asking the most cautious parent to plan the school trip's safety list. They see the risks enthusiasts miss.

> **Boundary check:** this works with a principled sceptic. If their real aim is to block, they'll write rules nobody can follow. Add a constraint ("rules a team can follow in a normal sprint") and a review date.

### Step 3: answer the worried client

The architect joined the client call:
> "That's a fair question, and you should ask it. Here's exactly how we use AI. It helps with routine code and tests. Every line is reviewed by an engineer, exactly like code written by hand. No confidential data goes into the tools. And we measure quality: defect rates haven't increased. I'm happy to walk your team through our guidelines."

**Client's reaction:** relief, and a request to share the guidelines with their own internal teams.

**Skills used:** handling a hostile question with the bridge technique (*Articulate*), transparency (*Real-world case studies*: GitLab).

### Step 4: grow through early adopters and evidence

- Two pilot projects for six weeks.
- Monthly **show-and-tell**: teams share what worked and what didn't.
- **Honest reporting**: one pilot found that AI-written tests often missed edge cases, so the guidelines added a rule for edge-case review.
- After three months, adoption spread to most projects, led by teams' own results rather than mandates.

**Skills used:** early adopters, reinforcement (*Introducing new things to the team*), knowledge sharing (*Coaching and mentoring*).

> **Boundary check:** evidence beats mandates for adoption, not for safety. "No client secrets in prompts" is a rule from day one, whatever the pilots show.

> **Mini-challenge:** two months in, an enthusiast lead says: "Review slows us down. Let's skip it for AI-written test files." What do you say?

<details><summary>Answer</summary>

No. The pilot itself found AI-written tests missed edge cases, which is why the edge-case rule exists. Offer to make review lighter (a short edge-case checklist), not optional, and measure how long review actually takes.

</details>

### Lessons

1. **Different people need different conversations**: enthusiasts need guardrails; sceptics need a voice.
2. **Rules written with sceptics are better rules.**
3. **Transparency with clients turns a worry into a selling point.**
4. **Evidence spreads change better than mandates.**

### Discussion questions

- How would you handle an enthusiast who keeps skipping review?
- What measures would convince your most sceptical engineer?
- How would you explain your AI guidelines to a client's board in two minutes?

## How the skills connect

```mermaid
flowchart TB
  L["Listen and understand<br/>Presence · Coaching"] --> T["Build trust<br/>Small promises · Small talk"]
  T --> C["Communicate clearly<br/>BLUF · SCQA · Status updates"]
  C --> H["Handle tension<br/>Difficult conversations · Conflict"]
  H --> I["Influence and propose<br/>Stakeholders · Influence · Client ideas"]
  I --> CH["Lead change<br/>ADKAR · Early adopters"]
  CH --> L
```

Every case follows the same loop: **listen, build trust, communicate clearly, handle tension, influence, lead change, then listen again.**

## Check your understanding

1. Why did the architect spend week 1 listening instead of fixing the obvious problems?

<details><summary>Answer</summary>

The visible problems weren't the real ones: unclear handovers, an unrecorded decision and status reports that hid risk only showed up through listening.

</details>

2. When does "agree the criteria first" fail to settle a design conflict?

<details><summary>Answer</summary>

When the clash is personal, or when one option is simply wrong. The first needs a private conversation; the second needs a decision with reasons.

</details>

3. Why go to compliance and the IT director before pitching the AI idea?

<details><summary>Answer</summary>

They could block it. Asking for their conditions first made them co-owners, and the proposal was built around their rules.

</details>

4. The pilot saved 35% on standard cases and struggled on complex ones. What do you present?

<details><summary>Answer</summary>

Exactly that, with a recommendation: roll out for standard cases now, improve complex cases in phase two.

</details>
