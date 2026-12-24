---
title: Architect case studies
track: Daily
date: 2026-12-01
summary: Three full case studies of situations that a solution architect meets (a project in trouble, a sceptical client and a new way of working with AI). They show, step by step, how the skills in this section work together.
---

A green status report can be like a watermelon: you only see the red when you cut it open. In these three practice stories, an architect cuts one open. Then they meet a client who's tired of AI promises, and ask a doubter to write the AI rules. Afterwards, you can choose your first step when several problems arrive in the same week.

## Learning objectives

After reading this page, you'll be able to:

- Explain how to take a troubled project back on track
- Describe how to earn the trust of a doubtful client
- Plan how to bring AI-assisted work into several projects
- Choose what to do first when several problems arrive together

## In short

It is your first Monday on a project in month four of six. The status report on your screen says **green**. The migration tracker next to it is three weeks behind. The offshore and onshore leads have not spoken directly for a week. The sponsor expects good news on Friday. What do you handle first?

Real work never tests only one skill. In one week you may need a calm status update, a hard conversation, a solved conflict and a new idea. These three case studies follow a solution architect through realistic situations from start to end. At each decision you see **the choice, the words used and why**, with links to the skill pages.

> **About these cases:** they are **mixed case studies**, made from situations that often happen on consulting and company projects. They are not records of real projects, and the names are invented. They are written so that you can practise the skills.

## Words you need

| Word | Simple meaning |
|---|---|
| Case study | A story used to learn from |
| Sponsor | The senior person who pays for the project |
| Sceptical | Not ready to believe |
| Status | Green, amber or red: good, warning or bad |
| Recovery plan | Steps to get back on track |
| Phased go-live | Releasing the system in parts |
| Handover | Passing work to another team |
| ADR | A short record of a design decision |
| Gatekeeper | A person who can stop it |
| Mandate | An order that everyone must follow |

## Case study 1: Rescuing a project that is going red

In this story, a project is in trouble. Follow it week by week, from listening to fixing how work is passed on.

### Background

A client in the US that manages investments has a project to modernise its reports. The architect joins in month four of a six-month plan. On paper, the project is **green**. In reality:
- data migration is three weeks behind,
- the offshore and onshore teams are blaming each other,
- the client's sponsor hears only good news in status reports,
- two senior developers disagree openly about the database design.

### Week 1: listen before acting

**Decision:** do not announce changes. Spend the first week listening.

**What the architect did:**
- Thirty-minute one-to-ones with every team member, asking three questions:
  1. "What's working well?"
  2. "What's slowing you down?"
  3. "If you could change one thing, what would it be?"
- Read the last six status reports and compared them with the backlog (the list of work).

One of these talks:

> The architect: "What's slowing you down?"
>
> Anjali: "Every morning, I learn what I needed to know yesterday evening."
>
> The architect: "Who could have told you?"
>
> Anjali: "Anybody. So nobody does."

**What the architect found:** the real problem was not skill. It was **unclear handovers**, **one design decision that nobody had written down**, and **status reports that hid risk**.

**Skills used:** active listening (*Presence and personal habits*), introducing yourself to a tired team (*Introducing yourself*).

**An everyday comparison:** a new doctor in a hospital reads the patient's notes and talks to the nurses before changing any medicine. But in an emergency (production down), you act first and listen later. A week of listening suits a slow problem, not a fire.

> **Limit:** if go-live is ten days away, make the week into two days and one decision. Say at the start "this week I'm listening, decisions come next week". If you do not, people think your silence means you agree with how things are now.

### Week 2: tell the truth upward

**Decision:** change the status from green to **amber**, with a recovery plan, before the client finds the delay alone.

**The architect said to the delivery manager first, privately:**
> "I know this is uncomfortable, but the project isn't green. Migration is three weeks behind. If we report it now with a recovery plan, we keep the client's trust. If they find out in month six, we lose it. I'll help you present it."

**The status update sent to the sponsor:**
> **Status: Amber.** Migration is three weeks behind because source-data quality is worse than planned. **Recovery plan:** automated data clean-up (in progress) and a phased go-live: core reports on the original date, the rest three weeks later. **Decision needed by Friday:** approve the phased go-live.

**Sponsor's reaction:** "Thank you for being straight with me. Phase it."

**Skills used:** difficult conversations (pushing back on your own manager, giving bad news), BLUF status updates (*Meetings, updates and emails*).

> **Limit:** early bad news only helps when it comes with a plan or a clear decision. An alarm with no options only passes your worry to your manager. For example, "we're late" is an alarm. "We're late, and here are two ways out" is help.

**Special cases:**

- **The sponsor asks "Why am I only hearing this now?"** Do not defend old reports. Take responsibility now: "You should have heard sooner. From now on you'll get the real status every Friday, risks first."
- **The recovery depends on something you do not control,** such as the client fixing source data. Name this dependency in the update. Amber with a named dependency is honest. Amber that only hopes will turn red.

**Real-world link:** GitLab was open during its 2017 outage (*Real-world case studies*). Early, honest news builds more trust than late surprises.

### Week 3: resolve the design conflict

**Situation:** Arjun wants one shared database. Anjali wants separate stores for reports and for transactions. The argument has become personal.

**What the architect did:**
1. Met each one privately to understand their worries. Arjun cared about **keeping it simple for a small team**. Anjali cared about **speed at month-end**.
2. Brought them together with **agreed criteria first**: performance at month-end, team skills, cost, migration risk.
3. Asked both to **co-write the comparison**.
4. Recorded the decision in an **ADR**, with both names on it.

**Result:** separate stores, using Arjun's ideas to make the reporting side simpler. Both felt that the design was theirs.

**Skills used:** the five-step conflict method and "agree criteria first" (*Handling team conflict*), ADRs (*Daily jargon*).

**What the architect said when they met together:**
> "Before we compare designs, let's agree what good looks like. I've heard four things: month-end performance, what this team can support, cost and migration risk. Anything missing? Then let's score both options against those, together."

> **Limit:** "criteria first" works when people disagree about priorities. If it comes from past personal problems, it needs a private talk. If one design is simply wrong, you decide and explain why.

> 🔗 **More detail:** how to write the ADR so that the losing side still feels heard is in [Enterprise Architecture · Ch 3 · ADRs and RFC culture — Writing blamelessly: the context is a time capsule](#ea-adr-rfc/h-writing-blamelessly-the-context-is-a-time-capsule).

### Week 4: fix the handover process

**What the architect did:** agreed with both team leads a written **end-of-day handover note**, a **14:00 US cut-off** for changing stories, and **build checks before merge**.

The first version of the note was too long:

> Onshore lead: "Twelve fields? Who's going to fill in all that at six in the evening?"
>
> Offshore lead: "I only need three. What's finished, what's broken, and what has changed?"
>
> The architect: "Then the note has three fields."

**Result after three weeks:** broken builds fell from several a week to about one, and the blame messages stopped.

**Skills used:** introducing a new process (*Introducing new things to the team*), offshore/onshore scenario (*Handling team conflict*).

**Special case:** a stop time set in US time is late at night for an offshore team. For example, in winter, 14:00 in New York is 00:30 in India. So check what it means in their time zone. Review the handover note at the next retro. Remove any field that nobody reads, or people will stop using the note.

### Outcome

Core reports went live on the first planned date and the rest three weeks later, as promised. The sponsor later extended the work into a second phase.

The whole rescue in one picture, week by week:

```mermaid
timeline
  title Rescuing the project, week by week
  Week 1 : One-to-ones with every team member : Last six status reports compared with the backlog
  Week 2 : Status changed from green to amber, with a recovery plan : Sponsor approves the phased go-live
  Week 3 : Arjun and Anjali agree the criteria first : Decision recorded in an ADR with both names
  Week 4 : Handover note, 2 pm US cut-off and build checks before merge
  Three weeks later : Broken builds fall to about one a week
  Go-live : Core reports on the original date : The rest three weeks later
```

### Lessons

1. **Listen first, act second.** The real problems were not the ones that people saw.
2. **Early bad news helps.** Amber with a plan is better than green that turns red.
3. **Design conflicts often come from different priorities.** Say the criteria clearly.
4. **Fix the process, not the people.**

### Discussion questions

- What would have happened if the status had stayed green for two more months?
- How would you handle it if the delivery manager refused to change the status?
- Which of your current projects would be helped by a "listening week"?

> **Mini-challenge:** find the problem in the status line that the project sent before week 2: "**Status: Green.** Migration progressing well; some data-quality challenges being worked through. Team morale high."

<details><summary>Answer</summary>

It says green while the work is three weeks behind. Soft words ("challenges being worked through") hide the real risk. There is no number, no plan and no decision asked. Compare it with the amber update in week 2: cause, recovery plan and a decision with a date.

</details>

## Case study 2: Winning over a sceptical client and turning it into new work

In this story, a client doubts the team. Watch how trust comes first, and a new piece of work comes later.

### Background

A healthcare client has had bad experiences with AI suppliers. Their IT director starts the first meeting with: "We've had three vendors promise AI miracles this year. None delivered." The architect's team was hired for a small integration project, **not** AI.

### Month 1: earn trust on the basics

**Decision:** do not talk about AI at all. Deliver the integration project very well.

**What the architect did:**
- Weekly updates in the **same format**, always on time, always with risks first.
- Kept every small promise: "I'll send the diagram by Thursday" arrived Wednesday.
- Used the **first five minutes** of calls for honest small talk, and remembered details (the director's daughter starting university; a planned trip to Japan).

**Skills used:** status updates (*Meetings, updates and emails*), building trust through small kept promises (*Presence and personal habits*), small talk (*Articulate*).

**An everyday comparison:** a new restaurant gets regular customers by first getting the bread and the bill right. Only then do people trust its special menu.

> **Limit:** "don't mention AI" is a choice for a client with a bad past experience. If a client asks about AI on the first day, hiding what you know only wastes their time.

### Month 2: spot the real pain

During a call, a clinical operations manager mentioned:
> "My team spends hours every week reconciling discharge summaries against the coding system. It's mind-numbing."

**The architect asked follow-up questions instead of pitching:**
> "How many summaries a week? How long does each take? What happens when a code is wrong?"

**The numbers:** about 400 summaries a week, about 10 minutes each, which is **more than 60 hours a week**. Coding errors also delay billing.

**Skills used:** listening for pain, sizing the pain (*Turning ideas into client projects*).

**Edge cases and exceptions:**

- **The numbers are one person's guess.** "Hours every week" is a feeling until you measure it. Ask to sit with a coder (the person who adds the codes) for an hour and time ten summaries.
- **The person with the problem cannot buy.** Operations feels the problem. IT and finance approve the money. Explain the size in each one's words: hours for operations, billing delays for finance.

### Month 3: involve the gatekeepers first

The architect knew the IT director did not trust AI. So the architect went to **compliance and the IT director first**, before any proposal:
> "Before we suggest anything, if an AI tool ever helped with discharge summaries, what would it need to prove to you?"

**Their conditions:** patient data stays in the client's own cloud; every suggestion is traceable to the source text; a human always approves; no "black box".

**Skills used:** stakeholder management, gatekeepers as co-owners (*Stakeholder management*), influence through involvement (*Influencing and negotiation*).

> **Limit:** early gatekeepers can delay you if their conditions keep changing. Write the conditions down, and agree that meeting them earns a pilot.

### Month 4: the one-page proposal

> **Problem:** 60+ hours a week spent manually checking discharge summaries against codes; errors delay billing.
> **Idea:** an assistant that suggests codes **with the exact sentence it relied on**; a coder approves or rejects each one.
> **Built around your rules:** runs in your cloud, every suggestion traceable, a human approves everything.
> **First step:** a 6-week pilot with one department.
> **Success measure:** at least 30% time saved per summary, with no drop in accuracy, measured by your own coders.

**The IT director's response:** "This is the first AI proposal that started with our concerns. Let's try it."

**Skills used:** SCQA and BLUF (*Speaking clearly*), one-page proposal (*Turning ideas into client projects*).

### Month 6: honest results

The pilot saved about 35% of the time on normal summaries, but did badly on complex cases with several conditions. The architect showed exactly that, with a recommendation: **roll out for standard cases now; improve complex cases in phase two**.

**Result:** the client paid for the rollout and a phase two.

> **Mini-challenge:** your sales lead wants the results slide to say "Up to 35% time saved". Why do you disagree, and what title do you use?

<details><summary>Answer</summary>

"Up to" is true in a strict way, but hides the complex cases. It is the same hidden-warning trap as NASA's Columbia slide (*Real-world case studies*). Use: "35% faster on standard summaries; complex cases need phase two." The director will find the complex cases anyway, and six months of trust depends on it.

</details>

These are the same six months as the IT director saw them. The trust scores, from 1 (doubtful) to 5 (convinced), are illustrative:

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

1. **You earn trust with small things first.** Nobody buys big ideas from someone who misses small dates.
2. **Ask about the problem before you suggest a solution.**
3. **Include the people who can block you early** and design around their worries.
4. **Honest, mixed results build more trust** than a demo that looks perfect.

### Discussion questions

- Why didn't the architect mention AI in month one?
- What would have happened if the pitch had gone to the business first, without compliance?
- How would you present the pilot if it had saved only 10%?

## Case study 3: Building an AI-assisted delivery practice across projects

In this story, the goal is a new way of working with AI. It moves in four steps, starting with the people.

### Background

The architect's company wants teams to use AI coding assistants. Some teams already use them without any formal agreement. Others refuse. There are no shared rules. One worried client has asked: "Is AI writing our code?"

### Step 1: understand where people are

**A short survey and talks across five projects** showed three groups:
- **Enthusiasts:** already using AI tools, sometimes without review.
- **Sceptics:** worried about quality, security and job security.
- **Unaware:** not tried it, no strong view.

**Skills used:** listening, ADKAR "where is each person?" (*Introducing new things to the team*).

### Step 2: agree the rules with the right people

The architect made a small working group: **one enthusiast (keen user), one sceptic and one security lead**.

> To the sceptic: "You see the risks clearest. I'd like you to write the review rules."
>
> The sceptic: "And if I write forty of them?"
>
> The architect: "Then nobody reads them. You have one page."

**The agreed guidelines (one page):**
1. AI-assisted code goes through the **same review** as any other code.
2. **No client secrets or personal data** in prompts.
3. Use AI for **boilerplate, tests and documentation first**; use it for design only with senior review.
4. Teams track **simple measures**: time on routine tasks, defect rates.
5. **Tell clients openly** how AI is used, in the project's governance documents.

**Skills used:** turning your biggest critic into a co-owner (*Introducing new things to the team*), influence (*Influencing and negotiation*).

**An everyday comparison:** asking the sceptic to write the rules is like asking the most careful parent to write the safety list for a school trip. They see risks that keen people miss.

> **Limit:** this works with a sceptic who is honest. If they really want to stop the tool, they will write rules that nobody can follow. Add a limit ("rules a team can follow in a normal sprint") and a date to review them.

### Step 3: answer the worried client

The architect joined the client call:
> "That's a fair question, and you should ask it. Here's exactly how we use AI. It helps with routine code and tests. Every line is reviewed by an engineer, exactly like code written by hand. No confidential data goes into the tools. And we measure quality: defect rates haven't increased. I'm happy to walk your team through our guidelines."

**The client's reaction:** they felt relieved, and asked to share the guidelines with their own teams.

**Skills used:** handling a hostile question with the bridge technique (*Articulate*), transparency (*Real-world case studies*: GitLab).

### Step 4: grow through early adopters and evidence

- Two pilot projects for six weeks.
- Monthly **show-and-tell**: teams share what worked and what didn't.
- **Honest reporting**: one pilot found that AI-written tests often missed edge cases, for example an empty file. So the guidelines added a rule for edge-case review.
- After three months, most projects used the tools. Teams' own results led this, not orders from above.

**Skills used:** early adopters, reinforcement (*Introducing new things to the team*), knowledge sharing (*Coaching and mentoring*).

> **Limit:** proof is better than orders for getting people to use a tool, but not for safety. "No client secrets in prompts" is a rule from the first day, whatever the pilots show.

> **Mini-challenge:** two months in, an enthusiast lead says: "Review slows us down. Let's skip it for AI-written test files." What do you say?

<details><summary>Answer</summary>

No. The pilot itself found that AI-written tests missed edge cases (unusual situations). That is why the edge-case rule exists. Offer to make the review lighter (a short edge-case list), not optional. Also measure how long the review really takes.

</details>

### Lessons

1. **Different people need different talks**: keen users need guardrails. Sceptics need a voice.
2. **Rules written with sceptics are better rules.**
3. **Being open with clients turns a worry into a strength that helps you sell.**
4. **Proof spreads change better than orders.**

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

The problems that people saw were not the real ones. Unclear handovers, a decision not written down and status reports that hid risk only appeared through listening.

</details>

2. When does "agree the criteria first" fail to settle a design conflict?

<details><summary>Answer</summary>

When the argument is personal, or when one option is simply wrong. The first needs a private talk. The second needs a decision with reasons.

</details>

3. Why go to compliance and the IT director before pitching the AI idea?

<details><summary>Answer</summary>

They could stop it. When you ask for their conditions first, they help to own the idea, and the proposal follows their rules.

</details>

4. The pilot saved 35% on standard cases and struggled on complex ones. What do you present?

<details><summary>Answer</summary>

Exactly that, with a recommendation: roll out for standard cases now, improve complex cases in phase two.

</details>
