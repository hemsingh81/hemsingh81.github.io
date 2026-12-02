---
title: Introducing new things to the team
track: Daily
date: 2026-12-01
summary: How to get a team to adopt a new tool, process or practice, using the ADKAR model and a step-by-step rollout, with your GitHub Copilot rollout as a worked example.
---

## In short

People don't resist change. They resist **being changed** without understanding why. To introduce something new, explain the **why**, let people **try it safely**, support them while they **learn**, and **celebrate early wins**. Start small with volunteers, then expand.

## Key takeaways

- Explain the **why** before the what.
- Check each person's stage: **ADKAR** (Awareness, Desire, Knowledge, Ability, Reinforcement).
- Start small with **early adopters**, then share results honestly.
- Give your biggest sceptic a **role** in the change.
- Admit it when a change isn't working.

## The ADKAR model

**ADKAR** (from Prosci, a change-management research firm) describes the five things each person needs before a change sticks:

```mermaid
flowchart TB
  A["Awareness<br/>Why do we need this change?"]
  D["Desire<br/>What's in it for me?"]
  K["Knowledge<br/>How do I do it?"]
  AB["Ability<br/>Can I actually do it in my daily work?"]
  R["Reinforcement<br/>What keeps it going?"]
  A --> D --> K --> AB --> R
```

| Step | Question in people's minds | What you do |
|---|---|---|
| **Awareness** | "Why change?" | Share the problem with facts |
| **Desire** | "What's in it for me?" | Show personal benefit: less boring work, fewer late nights |
| **Knowledge** | "How?" | Short demo, guide, examples |
| **Ability** | "Can I do it in real work?" | Pair sessions, time to practise, quick help |
| **Reinforcement** | "Will this last?" | Share wins, measure results, make it the normal way |

If adoption stalls, find which step is missing for that person.

## Step-by-step rollout plan

1. **Start with the problem, not the solution.** "We spend about a day per sprint writing test scaffolding by hand."
2. **Find early adopters.** Ask for 2 or 3 volunteers who are curious. (In Everett Rogers' *Diffusion of Innovations*, early adopters are the people others watch before adopting something themselves.)
3. **Run a small pilot** for 2 to 4 weeks, on real but low-risk work.
4. **Measure something simple**: time saved, defects, team feedback.
5. **Share the results honestly**, including what didn't work.
6. **Write simple guidelines**: when to use it, when not to, how to review it.
7. **Expand to the whole team** with a short demo and pair sessions.
8. **Make it normal**: add it to onboarding, the definition of done, or team templates.

The same eight steps as a flow, with the honest exit if the pilot doesn't pay off:

```mermaid
flowchart TB
  p1["1 · Start with the problem<br/>a fact, not a solution"]
  p2["2 · Find 2 or 3 early adopters"]
  p3["3 · Small pilot for 2 to 4 weeks<br/>real but low-risk work"]
  p4["4 · Measure something simple<br/>time saved, defects, feedback"]
  p5["5 · Share the results honestly"]
  q{"Did it help?"}
  stop["Say so openly<br/>adjust it or stop"]
  p6["6 · Write simple guidelines"]
  p7["7 · Expand to the whole team<br/>short demo and pair sessions"]
  p8(["8 · Make it normal<br/>onboarding, definition of done, templates"])
  p1 --> p2 --> p3 --> p4 --> p5 --> q
  q -->|"yes"| p6
  p6 --> p7 --> p8
  q -->|"no"| stop
  stop -.->|"try a changed version"| p3
```

## Worked example: GitHub Copilot rollout (from your TCW experience)

Your CV says you introduced AI-assisted development at TCW, driving GitHub Copilot adoption and setting usage and review guidelines. Here's how to tell that story with this framework (add your real details):

- **Awareness:** "A lot of our time went on repetitive code: boilerplate, scripts and test scaffolding."
- **Desire:** "Developers could spend more time on the interesting design work."
- **Knowledge:** "I set guidelines: where Copilot helps, where not to use it, and how to review its output."
- **Ability:** "People tried it on real tasks, with the same code review as any other code."
- **Reinforcement:** "It became part of how the team works, and at 3Pillar I'm now building on it to set up AI-assisted SDLC practices across projects."

## How to present a new idea to the team

Use this simple script:

> "I want to share an idea and get your honest view.
> **The problem:** [what's painful today, with a fact].
> **The idea:** [what we could try].
> **What's in it for you:** [less X, more Y].
> **The ask:** a two-week trial with two volunteers, then we decide together.
> **What could go wrong?** I'd really like your concerns."

Asking for concerns early makes people part of the decision, not targets of it.

## Handling pushback

| They say | You say |
|---|---|
| "We don't have time for this." | "Fair. That's why we'll trial it on one small task first. If it doesn't save time, we stop." |
| "The old way works." | "It does. I want to check whether this saves us effort. Let the results decide." |
| "This is just another management fad." | "Let's measure it. If the numbers don't improve, we drop it." |
| "Will this replace us?" | "No. It takes the boring work so you can do more of the work that needs your judgement." |

## Mistakes to avoid

- Announcing a big change by email with no discussion.
- Changing many things at once.
- Forcing it on everyone from day one.
- No follow-up: without reinforcement, people quietly go back to the old way.

## Real-life scenarios

### Scenario 1: Introducing an AI coding assistant to a sceptical team

**The setting:** You want the team to use an AI coding assistant. In the first discussion, three reactions come up:
- Rahul (senior): "AI code is full of bugs. I don't trust it."
- Sneha (mid-level): "Will this be used to measure us or cut the team?"
- Aditya (junior): "Sounds cool, I want to try it!"

**A weak approach:**
> (email) "From Monday, everyone must use the AI assistant. Licences have been assigned."

Rahul ignores it, Sneha worries quietly, and adoption fades in a month.

**A strong approach, mapped to ADKAR:**

- **Awareness:** in the sprint retro, show the real problem.
  > "Last sprint we spent about 30% of our hours on boilerplate and test setup. That's time we're not spending on design."
- **Desire:** speak to each concern.
  > To Rahul: "You're right that AI code needs review. I want your help writing the review rules, because you'll spot the risks best."
  > To Sneha: "This is not a productivity measure and nobody's role is at risk. The goal is less boring work."
- **Knowledge:** a 30-minute demo using the team's own codebase, showing good and bad suggestions.
- **Ability:** a two-week pilot with Aditya and one volunteer, on test scaffolding only, with pair sessions.
- **Reinforcement:** in the next retro, the pilot pair shares what saved time and what didn't. Rahul's review checklist becomes the team standard.

**A typical outcome:** within a month most of the team uses it for boilerplate and tests. Rahul, the biggest sceptic, now owns the review guidelines and has become a supporter.

**Lesson:** **give your biggest critic a role in the change.** Their scepticism becomes your quality control.

### Scenario 2: Introducing Architecture Decision Records (ADRs)

**The setting:** Decisions get re-debated every few weeks because nobody remembers why they were made. You want to introduce ADRs: short documents that record each important decision and its reasons.

**What you say in the team meeting:**
> "Twice this month we spent an hour re-discussing the caching decision. I'd like to try something small: every time we make an important design decision, we write half a page: the context, the options, what we chose and why. I've made a template that takes ten minutes. Let's try it for one month and then decide together if it's worth it."

**Make it easy:**
- A **one-page template** in the repository.
- **You write the first three ADRs yourself**, as examples.
- Link ADRs from pull requests.

**One month later:**
> "When the client asked last week why we chose Snowflake, we answered in two minutes by sharing ADR-004. Shall we keep going?"

**Lesson:** **go first, make it tiny, and show a win** before asking everyone to commit.

### Scenario 3: A new process that failed, and how to handle it honestly

**The setting:** You introduced a mandatory daily design-sync meeting. After three weeks, the team finds it a waste of time. Attendance drops.

**A weak reaction:** insisting harder, or quietly letting it die without comment.

**A strong reaction:**
> "I want to be honest: the daily design sync isn't working. Attendance dropped and the feedback says it's too frequent. That's on me. Let's switch to a 30-minute session twice a week, only when there are topics. Thanks for telling me."

**Lesson:** **admitting a change didn't work builds more trust than forcing it.** People will be more willing to try your next idea.

### Scenario 4: Changing a habit across offshore teams

**The setting:** You want all teams to write unit tests before marking work as done. The offshore team works on tight daily targets and sees tests as "extra".

**What helps:**
- **Talk to the offshore lead first**, privately, to understand their targets.
- **Change the definition of "done"** with the delivery manager, so tests are part of the target, not extra to it.
- **Show the cost of not testing**: "Last month, 40% of our bug-fix time went to issues a basic test would have caught."
- **Celebrate the first team** whose release had zero defects.

**Lesson:** if people are measured on something else, **change what's measured**, not just what's asked.

## Related case studies

- [Architect case studies](#daily-case-studies-architect), case 3: building an AI-assisted delivery practice across projects.
- [Real-world case studies](#daily-case-studies-real-world), case 5 (Microsoft): culture changes through leaders' everyday behaviour.

## Self-check

- For my current change, which ADKAR stage is the most resistant person at?
- Have I given a sceptic a meaningful role?
- What **evidence** will show the change is working, and when will I share it?

## Sources

- Prosci ADKAR model (Jeff Hiatt).
- Everett M. Rogers, *Diffusion of Innovations* (innovators, early adopters, early majority).
- John Kotter, *Leading Change* (create urgency, build a coalition, generate short-term wins).
