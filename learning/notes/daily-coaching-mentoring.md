---
title: Coaching and mentoring
track: Daily
date: 2026-12-01
summary: How to grow the people around you, with the GROW coaching model, situational leadership, delegation and running knowledge-sharing sessions, plus real scenarios with junior and senior engineers.
---

## In short

Great architects don't just design systems. They **grow people** who can design them too. **Mentoring** means sharing your experience and advice. **Coaching** means asking questions that help someone find their own answer. Good leaders switch between the two depending on the person and the situation.

Thursday, 17:40. Neha pings you: "Quick one, how do I set the pipeline variable again?" Third time this month. Answering takes twenty seconds and guarantees a fourth ping. This page is about the slower answer that saves the next hundred.

## Key takeaways

- **Coach** (ask) when the person has the knowledge but needs to think it through; **mentor** (tell and share) when they lack experience.
- Use **GROW** to structure coaching conversations: Goal, Reality, Options, Will.
- Adjust your style to the person's **competence and confidence** (situational leadership).
- **Delegate outcomes, not just tasks**, and build up gradually.
- **Teach in public, correct in private.** Make learning visible across the team.

## Coaching vs mentoring

| | Coaching | Mentoring |
|---|---|---|
| **Main tool** | Questions | Experience and advice |
| **Who has the answer?** | The person being coached | Often the mentor |
| **Focus** | A specific goal or problem | Long-term career and growth |
| **Example** | "What options do you see for the caching problem?" | "When I faced this at a previous client, here's what I learned…" |

**In plain English:** mentoring hands over your experience. Coaching hands over the thinking.

**The everyday analogy:** a mentor is the friend who has run the marathon and tells you where the hills are. A coach runs beside you asking "What pace can you hold?" until you find out. Where the analogy breaks: at work you often switch between the two in one conversation.

```mermaid
flowchart TB
  Q{"Have they met this<br/>kind of problem before?"}
  Q -->|"No"| T["Tell or show first<br/>then coach the next one"]
  Q -->|"Yes"| U{"Is it urgent or<br/>high-risk right now?"}
  U -->|"Yes"| D["Decide together now<br/>debrief afterwards"]
  U -->|"No"| A["Ask: coach them<br/>to their own answer"]
```

> **Boundary check:** coaching assumes the answer is somewhere in their head. If they've never seen the problem, questions feel like a quiz. In a live incident, nobody wants GROW: give the instruction, coach in the debrief.

> **Mini-challenge:** coach or mentor? (a) Ravi asks how to structure his first ADR. (b) Arjun asks whether to take a tech lead role now or wait for an architect role.

<details><summary>Answer</summary>

(a) Mentor first: show a good ADR, then coach his second draft. (b) Coach: only he knows what he values.

</details>

## The GROW model

The **GROW model**, popularised by Sir John Whitmore in *Coaching for Performance*, is the most widely used coaching structure.

```mermaid
flowchart TB
  G["G · Goal<br/>What do you want to achieve?"]
  R["R · Reality<br/>Where are you now? What's getting in the way?"]
  O["O · Options<br/>What could you do?"]
  W["W · Will / Way forward<br/>What will you do, and when?"]
  G --> R --> O --> W
```

**The everyday analogy:** a sat-nav needs a destination, your current position, possible routes, and then you set off. Where the analogy breaks: a sat-nav knows where you are. In coaching, Reality is where people discover they're not where they thought.

> **Boundary check:** GROW is a structure, not a script. If Reality shows the goal was wrong, go back to Goal.

### Questions for each stage

| Stage | Useful questions |
|---|---|
| **Goal** | "What would a good outcome look like?" "What do you want from this conversation?" |
| **Reality** | "What's happening now?" "What have you tried?" "What's stopping you?" |
| **Options** | "What could you do?" "What else?" "What would you do if you had no constraints?" "What would someone you admire do?" |
| **Will** | "Which option will you choose?" "What's the first step?" "When will you do it?" "How can I support you?" |

### A full GROW conversation

**The setting:** Rohan, a mid-level developer, is struggling to present designs in client meetings.

> **Goal**
> You: "What would you like to get better at?"
> Rohan: "Presenting designs without getting nervous and losing the client."
>
> **Reality**
> You: "What happens now when you present?"
> Rohan: "I start explaining the details, the client asks a question I didn't expect, and I lose track."
> You: "What have you tried?"
> Rohan: "Preparing more slides."
>
> **Options**
> You: "What could you do differently?"
> Rohan: "Maybe start with the main point? Practise the questions they might ask?"
> You: "What else?"
> Rohan: "I could present to the team first."
>
> **Will**
> You: "Which will you try for Thursday's review?"
> Rohan: "I'll open with the recommendation in one sentence, and do a 10-minute dry run with you on Wednesday."
> You: "Great. Book the slot."

**Why it works:** Rohan found his own plan, so he owns it. You only asked questions.

**Edge cases and exceptions:**

- **They jump to Options** ("I'll just do more slides"). Go back: "Before we pick, what happens now?" Skipping Reality solves the wrong problem.
- **Will without a date is a wish.** Rohan's plan works because Wednesday and Thursday are in it.

> **Mini-challenge:** spot the bug. You: "What would you like to get better at?" Rohan: "Presenting." You: "Have you thought about opening with the recommendation?"

<details><summary>Answer</summary>

You leapt from Goal to your own Option, dressed as a question. Ask about Reality first: "What happens now when you present?"

</details>

## Situational leadership: match your style to the person

The **Situational Leadership** model, created by Paul Hersey and Ken Blanchard (the style names below are from Blanchard's later SLII version), suggests adapting your style to the person's **competence** and **commitment** for a specific task:

| Person's situation | Style | What you do | Example |
|---|---|---|---|
| New to the task, keen | **Directing** | Clear instructions, close follow-up | A new joiner's first deployment: walk through each step |
| Some skill, losing confidence | **Coaching** | Explain why, ask questions, encourage | A developer stuck on their first design document |
| Skilled, but unsure | **Supporting** | Listen, encourage, share decisions | A senior developer leading their first client demo |
| Skilled and confident | **Delegating** | Hand over the outcome, stay available | A tech lead owning a full module |

The same person might need **directing** on a new technology and **delegating** on something they know well.

**The everyday analogy:** teaching a teenager to drive. In the empty car park you give every instruction; by month three you sit quietly; on their first motorway you're talking again. Where the analogy breaks: a senior engineer may resent being directed, so say why.

Blanchard draws the four styles on two axes: how much you direct and how much you support. Here are the table's examples on that grid, placed by judgement:

```mermaid
quadrantChart
  title Situational leadership styles
  x-axis Low directive --> High directive
  y-axis Low supportive --> High supportive
  quadrant-1 Coaching
  quadrant-2 Supporting
  quadrant-3 Delegating
  quadrant-4 Directing
  New joiner first deployment: [0.78, 0.25]
  Stuck on first design document: [0.75, 0.8]
  Senior developer first client demo: [0.25, 0.8]
  Tech lead owning a full module: [0.2, 0.2]
```

> **Boundary check:** the usual failure is misreading the person. Over-direct a skilled engineer and it feels like micromanaging; under-direct a new joiner and it feels like abandonment. Treat the model as a useful lens: studies testing it have given mixed results.

## Delegation that grows people

1. **Delegate the outcome**, not only the steps: "Own the reporting API. The goal is under 2-second responses at month-end."
2. **Agree the boundaries**: decisions they can make alone, and decisions to check with you.
3. **Agree check-ins** that fit their experience: daily for new tasks, weekly once they're confident.
4. **Resist taking it back** when they struggle. Ask GROW questions instead.
5. **Give the credit publicly** when they succeed.

**A worked example: before and after.** Delegating to Ravi:

- **Before:** "Can you add a cache to the reporting endpoint with a five-minute expiry?"
- **After:** "Own the reporting API's month-end speed. Goal: under 2 seconds. You choose the approach; check with me before changing the data contract or adding cost. Check-ins Tuesday and Friday for two weeks."

> **Boundary check:** "resist taking it back" has a limit. If a client deadline is truly at risk, step in openly and pair with him, saying why. Taking it back silently teaches him he isn't trusted.

## Mentoring: sharing experience well

- **Share stories, not rules**: "On a project in Kazakhstan, we learned that…" sticks better than "Always do X."
- **Share failures too.** They teach more than successes.
- **Ask about their goals** before giving career advice.
- **Open doors**: introduce mentees to people, invite them to meetings they'd normally miss.
- **Meet regularly**, for example 30 minutes every two weeks, with the mentee setting the agenda.

> **Boundary check:** stories turn into "in my day" monologues fast. One story per meeting, then ask what they take from it.

## Knowledge sharing across teams

| Format | Good for | Tip |
|---|---|---|
| **Lunch-and-learn (30 min)** | Sharing a technique or lesson | One topic, one demo, 10 minutes of questions |
| **Design review open to all** | Teaching architecture thinking | Explain *why*, not only *what* |
| **Written guide or ADR** | Lasting reference | Short, with examples |
| **Pair programming / pair design** | Hands-on skill transfer | Let the less experienced person "drive" |
| **LinkedIn post** | Sharing lessons publicly | One lesson, one story, no client confidential details |

> **Boundary check:** a talk fades within weeks unless something written stays behind. Pair every lunch-and-learn with a short guide.

## Real-life scenarios

### Scenario 1: The junior developer who keeps asking the same question

**The setting:** Neha asks you how to configure the pipeline for the third time this month.

**Weak:** answer again (she'll ask a fourth time), or sigh and say "I've told you this."

**Strong (coaching, then a lasting fix):**
> "Let's work it out together. Where would you look first?" *(She finds the config file.)* "What do you think this setting does?" *(She works it out.)* "Exactly. Could you write a one-page guide on this for the next new joiner? You understand it now better than anyone who learned it years ago."

**Why it works:** she learns by doing, and **teaching it** makes the knowledge stick for her and the team.

> **Boundary check:** if people still ask after the guide exists, the problem may be the pipeline, not Neha. Fix the confusing setting, not the person.

### Scenario 2: A senior developer who wants to become an architect

**The setting:** Arjun, a strong senior developer, asks: "How do I become an architect?"

**A mentoring conversation:**
- **Ask first:** "What draws you to architecture? What do you imagine you'd do differently?"
- **Share experience:** "For me, the biggest shift was from 'How do I build this?' to 'What should we build, and what are the trade-offs?'"
- **Give stretch opportunities:** "Lead the design for the next module. Write the ADRs, and present it at the design review. I'll support you."
- **Open doors:** "Join me on the next client architecture call as an observer."

> 🔗 **Deep dive:** a fuller mentoring plan for a senior engineer becoming an architect is in [Enterprise Architecture · Ch 10 · Mentoring senior engineers into architects](#ea-leading-influence/h-mentoring-senior-engineers-into-architects).

### Scenario 3: Feedback while coaching

**The setting:** Rohan presented his design (from the GROW example above). It went better, but he still rushed through the risks.

> "That was a real step up. Opening with the recommendation landed well. The client got it immediately. One thing to try next time: you moved quickly past the risks slide. Pausing there and asking 'Any concerns about these?' would show confidence. How did it feel from your side?"

**Why it works:** specific praise first, **one** improvement, and a question that keeps him reflecting.

## Check your understanding

**1. When do you tell rather than ask?**

<details><summary>Answer</summary>

When they've never met the problem, or in a live incident. Coach the next one, or in the debrief.

</details>

**2. A skilled engineer is new to Kubernetes. Which style?**

<details><summary>Answer</summary>

Directing for that task, and say why, while still delegating the things they know well.

</details>

**3. Neha asks the same question after writing the guide. What do you check?**

<details><summary>Answer</summary>

Whether the tool itself is confusing. Fix the system before the person.

</details>

**4. What does "delegate the outcome" mean?**

<details><summary>Answer</summary>

Hand over the goal and the boundaries, not the steps.

</details>

**5. In coaching, who usually has the answer?**

<details><summary>Answer</summary>

The person being coached. In mentoring, it's often the mentor.

</details>

## Self-check

- In my last three conversations with team members, did I **ask** more than I **told**?
- Who on my team is ready for a **stretch opportunity** I haven't offered yet?
- When did I last share a **failure** and what I learned from it?
- Have I run or attended a **knowledge-sharing session** this month?

## Sources

- Sir John Whitmore, *Coaching for Performance*: the GROW model.
- Paul Hersey and Kenneth Blanchard: Situational Leadership; Ken Blanchard and co-authors, *Leadership and the One Minute Manager* (SLII).
- Michael Bungay Stanier, *The Coaching Habit*: seven essential coaching questions, including "And what else?"
- Liz Wiseman, *Multipliers*: leaders who amplify the intelligence of their teams.
