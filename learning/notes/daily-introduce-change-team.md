---
title: Introducing new things to the team
track: Daily
date: 2026-12-01
summary: How to get a team to adopt a new tool, process or practice, using the ADKAR model and a step-by-step rollout, with your GitHub Copilot rollout as a worked example.
---

## In short

People don't resist change. They resist **being changed** without understanding why. To introduce something new, explain the **why**, let people **try it safely**, support them while they **learn**, and **celebrate early wins**. Start small with volunteers, then expand.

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

## Sources

- Prosci ADKAR model (Jeff Hiatt).
- Everett M. Rogers, *Diffusion of Innovations* (innovators, early adopters, early majority).
- John Kotter, *Leading Change* (create urgency, build a coalition, generate short-term wins).
