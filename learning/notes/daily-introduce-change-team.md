---
title: Introducing new things to the team
track: Daily
date: 2026-12-01
summary: How to get a team to start using a new tool, process or habit, with the ADKAR model and a step-by-step rollout. Your GitHub Copilot rollout is the worked example.
---

Monday morning. Vivek opens the laptop, and there's a new button in the editor. Nobody said why it's there, or who asked for it. After this page, you can bring in something new without such a surprise, so that people try it because they see the reason.

## Learning objectives

After reading this page, you'll be able to:

- Explain the five ADKAR steps each person needs
- Plan a rollout that starts with a few volunteers
- Present a new idea with a short script
- Answer common objections calmly

## In short

People do not really fight change. They fight **being changed** without knowing why. To bring in something new, explain the **why** and let people **try it safely**. Support them while they **learn**, and **celebrate early successes**. Start small with volunteers, then include more people.

Monday, 09:15. Licences for an AI coding assistant started at the weekend, with a two-line email. By Friday, only a few people have tried it. A senior developer has called it "autocomplete with confidence issues" in the team chat. A junior has quietly asked if it will take their job. The tool is fine. The rollout (the way it was introduced) is not.

## Words you need

| Word | Simple meaning |
|---|---|
| Rollout | Introducing something new, step by step |
| Adopt | Start using something |
| ADKAR | Awareness, Desire, Knowledge, Ability, Reinforcement |
| Reinforcement | Actions that keep the change going |
| Early adopter | A person who tries new things early |
| Pilot | A small first test |
| Sceptic | A person who doubts it |
| Pushback | Objections from people |
| Boilerplate | Repeated standard code |
| Definition of done | The checklist before work is finished |

## Key takeaways

- Explain the **why** before the what.
- Check each person's stage: **ADKAR** (Awareness, Desire, Knowledge, Ability, Reinforcement).
- Start small with **early adopters**, then share the results honestly.
- Give your strongest sceptic (doubter) a **role** in the change.
- Say so when a change does not work.

## The ADKAR model

**ADKAR** describes five things that each person needs before a change lasts. It comes from Prosci, a company that studies change:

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

If people stop using it, find which step is missing for each person.

**An everyday comparison:** an adult learning to swim. They need a reason (a beach holiday with the children) and the wish to join in. Then a lesson, practice in shallow water and a weekly time so it lasts. If you skip a step, they stay beside the pool. But a team is not one swimmer. Each person can be at a different step on the same day. For example, Rohan already practises, while Vivek still asks why.

**A worked example: finding why it stopped.**

| What you hear | Missing step | What to do |
|---|---|---|
| "Why are we doing this?" | Awareness | Show the problem with your team's own numbers |
| "I went to the demo, but my tickets aren't like that." | Ability | Pair with them on one of their own tickets |
| "We used it for a month, then the guidelines page went stale." | Reinforcement | Give the guidelines an owner; review them at retros |

> **Limit:** ADKAR shows where each person is. It does not say if the change is good. If the tool is wrong for the work, perfect ADKAR only gets a bad tool adopted.

> **Mini-challenge:** a developer says: "I'd use it, but my licence expired and nobody answered the ticket." Which step is missing?

<details><summary>Answer</summary>

Ability. They know why, want it and know how. Something around them stops them. A talk will not fix that. Fix the licence process.

</details>

## Step-by-step rollout plan

1. **Start with the problem, not the solution.** "We spend about a day per sprint writing test scaffolding by hand."
2. **Find early adopters.** Ask for 2 or 3 curious volunteers. (In Everett Rogers' book *Diffusion of Innovations*, about how new ideas spread, others watch early adopters before they try something.)
3. **Run a small pilot** for 2 to 4 weeks, on real but low-risk work.
4. **Measure something simple**: time saved, defects, team opinions. For example, write down how long one test takes by hand, and how long it takes with the tool.
5. **Share the results honestly**, including what did not work.
6. **Write simple guidelines**: when to use it, when not to, how to check it.
7. **Include the whole team** with a short demo and pair sessions.
8. **Make it normal**: add it to training for new people, the definition of done or team templates.

Rogers's research divides people into innovators (2.5%), early adopters (13.5%), early majority (34%), late majority (34%) and laggards (16%, the last ones). Your pilot volunteers are the first two groups. Most of the team waits for proof from people like them.

> **Limit:** a volunteer pilot makes results look too good: keen people do easy tasks. Before you include everyone, try one harder task, ideally with a sceptic.

**Special cases:**

- **The change is required**, such as a security rule. Do not offer "if it doesn't help, we stop". Explain why honestly. Then put all your effort into knowledge and ability.
- **The excitement ends.** Early numbers often go up because people are paying attention. Measure for some weeks, not some days.

> 🔗 **More detail:** step 8 for a whole organisation, where the new way becomes the easiest way: [Enterprise Architecture · Ch 5 · Tech strategy, tech radar and roadmaps — Golden paths](#ea-tech-strategy/h-golden-paths-ritu-s-team-makes-the-standard-the-shortcut).

The same eight steps as a diagram, with an honest way to stop if the pilot does not help:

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

### Choosing your first win in a new place

When you're new, your first result teaches people what it's like to work with you. So choose it for trust, not for size. A big idea may be right and still be the wrong first step.

If you move into a shared house, you don't repaint it in week one. You repair the tap that everybody complains about.

Score each idea with these questions:

| Question | A good first win |
|---|---|
| Who feels the problem? | Many people, often |
| Can it be done in your time? | Yes, with room to spare |
| Will people see the result? | Without a slide from you |
| Who must agree or change habits? | Few people |
| What happens if it fails? | Little harm, easy to undo |

Before you start, ask why the problem is still there. Someone has probably tried. You may find a missing permission, a hidden dependency or an owner who feels blamed. That answer can change your choice.

Then do it with the people who suffer from the problem. When it works, say their names first. You want them to ask for the next step with you.

Plans that change how everybody works, such as a new standard, are easier later. By then people have seen you finish something.

The mistake people make is to start three things to look busy. Three half-finished things look worse than one small finished one.


## Worked example: GitHub Copilot rollout (from your TCW experience)

Your CV says that you brought AI-assisted development to TCW. You led the adoption of GitHub Copilot and wrote rules for using and reviewing it. Here is how to tell that story with these steps (add your real details):

- **Awareness:** "A lot of our time went on repetitive code: boilerplate, scripts and test scaffolding."
- **Desire:** "Developers could spend more time on the interesting design work."
- **Knowledge:** "I set guidelines: where Copilot helps, where not to use it, and how to review its output."
- **Ability:** "People tried it on real tasks, with the same code review as any other code."
- **Reinforcement:** "It became part of how the team works, and at 3Pillar I'm now building on it to set up AI-assisted SDLC practices across projects."

> **Limit:** tell only what you really did. Interviewers ask about numbers, so give a number only if you can explain how it was measured.

## How to present a new idea to the team

Use this simple script:

> "I want to share an idea and get your honest view.
> **The problem:** [what's painful today, with a fact].
> **The idea:** [what we could try].
> **What's in it for you:** [less X, more Y].
> **The ask:** a two-week trial with two volunteers, then we decide together.
> **What could go wrong?** I'd really like your concerns."

If you ask for worries early, people help to make the decision. The decision is not just done to them.

**Filled in (illustrative):** "Twice this month we spent an hour re-debating the caching decision. The idea: half-page decision records. What's in it for you: fewer repeat debates. The ask: two of us try it for one month. What could go wrong?"

> **Limit:** only ask for worries that you can do something about. If the decision is already made, say so and ask how to make it work. For example: "The tool is decided. The rules for it aren't. What should we write into them?" Pretending to ask is worse than not asking.

## Handling pushback

| They say | You say |
|---|---|
| "We don't have time for this." | "Fair. That's why we'll trial it on one small task first. If it doesn't save time, we stop." |
| "The old way works." | "It does. I want to check whether this saves us effort. Let the results decide." |
| "This is just another management fad." | "Let's measure it. If the numbers don't improve, we drop it." |
| "Will this replace us?" | "No. It takes the boring work so you can do more of the work that needs your judgement." |

> **Limit:** say "no" to "Will this replace us?" only if it is true and you have the power to say it. If not, say what you know, what you do not know and who can answer.

**Special cases:**

- **The objection is right.** "We don't have time" during a busy release is useful information. Move the pilot. Do not argue.
- **Silence.** No objections often means no interest. Ask each person privately what would stop them using it.

That private question can sound like this:

> You: "You were quiet this morning. What would stop you from using it?"
>
> Pooja: "My tasks are tiny. I'd need longer to ask the tool than to write the code."
>
> You: "That helps me. Then we won't start with your tasks."

## Mistakes to avoid

- Announcing a big change by email with no talk about it.
- Changing many things at the same time.
- Making everyone use it from the first day.
- No follow-up. Without reinforcement, people quietly return to the old way.

The second mistake often comes from the keenest person in the room, and sometimes that's you:

> Rohan: "Can we change the task board, too? And the chat? I have a list!"
>
> You: "I like the list. Which one costs us the most time today?"
>
> Rohan: "The board, honestly."
>
> You: "Then the board first. In a month, we'll look at your list again."

## Real-life scenarios

### Scenario 1: Introducing an AI coding assistant to a sceptical team

**The situation:** you want the team to use an AI coding assistant. In the first talk, three reactions appear:
- Vivek (senior): "AI code is full of bugs. I don't trust it."
- Pooja (mid-level): "Will this be used to measure us or cut the team?"
- Rohan (junior): "Sounds cool, I want to try it!"

**A weak approach:**
> (email) "From Monday, everyone must use the AI assistant. Licences have been assigned."

Vivek ignores it, Pooja worries quietly, and after a month people stop using it.

**A strong approach, mapped to ADKAR:**

- **Awareness:** in the sprint retro, show the real problem.
  > "Last sprint we spent about 30% of our hours on boilerplate and test setup. That's time we're not spending on design."
- **Desire:** speak to each concern.
  > To Vivek: "You're right that AI code needs review. I want your help writing the review rules, because you'll spot the risks best."
  > To Pooja: "This is not a productivity measure and nobody's role is at risk. The goal is less boring work."
- **Knowledge:** a 30-minute demo using the team's own codebase, showing good and bad suggestions.
- **Ability:** a two-week pilot with Rohan and one volunteer, on test scaffolding only, with pair sessions.
- **Reinforcement:** in the next retro, the pilot pair shares what saved time and what didn't. Vivek's review checklist becomes the team standard.

**A typical result:** within a month, most of the team uses it for boilerplate and tests. Vivek, the strongest sceptic, now owns the review rules and supports the tool.

**Lesson:** **give your strongest critic a role in the change.** Their doubt becomes your quality check.

> 🔗 **More detail:** what a good review of AI-written code looks like: [Agentic Engineering · Ch 6 · Testing, self-healing builds and code review — Agentic code review: a first pass, not a verdict](#agentic-testing-review/h-agentic-code-review-a-first-pass-not-a-verdict).

> **Mini-challenge:** in week two, the pilot pair says test scaffolding is 40% faster (illustrative). Your manager says: "Great, roll it out to everything." What do you say?

<details><summary>Answer</summary>

"Yes to the next step, not to everything." The result covers one type of task, with volunteers. Use it for test scaffolding in the whole team. Count defects as well as speed. Test one harder task before you go further.

</details>

### Scenario 2: Introducing Architecture Decision Records (ADRs)

**The situation:** the team discusses the same decisions again every few weeks, because nobody remembers why they were made. You want to introduce ADRs: short documents that record each important decision and its reasons.

**What you say in the team meeting:**
> "Twice this month we spent an hour re-discussing the caching decision. I'd like to try something small: every time we make an important design decision, we write half a page: the context, the options, what we chose and why. I've made a template that takes ten minutes. Let's try it for one month and then decide together if it's worth it."

**Make it easy:**
- A **one-page template** in the repository.
- **You write the first three ADRs yourself**, as examples.
- Link ADRs from pull requests.

**One month later:**
> "When the client asked last week why we chose Snowflake, we answered in two minutes by sharing ADR-004. Shall we keep going?"

**Lesson:** **go first, make it tiny, and show a win** before asking everyone to commit.

> 🔗 **Deep dive:** which decisions deserve an ADR at all: [Enterprise Architecture · Ch 3 · ADRs and RFC culture — What deserves an ADR: one-way and two-way doors](#ea-adr-rfc/h-what-deserves-an-adr-one-way-and-two-way-doors).

### Scenario 3: A new process that failed, and how to handle it honestly

**The situation:** you started a required daily design meeting. After three weeks, the team finds it a waste of time. Fewer people come.

**A weak reaction:** pushing harder, or stopping it quietly without saying anything.

**A strong reaction:**
> "I want to be honest: the daily design sync isn't working. Attendance dropped and the feedback says it's too frequent. That's on me. Let's switch to a 30-minute session twice a week, only when there are topics. Thanks for telling me."

**Lesson:** **saying that a change did not work builds more trust than forcing it.** People will be more ready to try your next idea.

### Scenario 4: Changing a habit across offshore teams

**The situation:** you want all teams to write unit tests before they call work done. The offshore team has strict daily targets and sees tests as "extra".

**What helps:**
- **Talk to the offshore lead first**, privately, to understand their targets.
- **Change the definition of "done"** with the delivery manager, so tests are part of the target, not extra to it.
- **Show the cost of not testing**: "Last month, 40% of our bug-fix time went to issues a basic test would have caught."
- **Celebrate the first team** whose release had zero defects.

**Lesson:** if people are judged by something else, **change what you measure**, not just what you ask.

> **Limit:** you rarely control the measures. To change the definition of done, the delivery manager, and often the client, must agree. The team finishes less for a sprint or two while tests catch up.

## Related case studies

- [Architect case studies](#daily-case-studies-architect), case 3: building an AI-assisted delivery practice across projects.
- [Real-world case studies](#daily-case-studies-real-world), case 5 (Microsoft): culture changes through what leaders do every day.

## Check your understanding

1. A teammate came to the demo but still uses the old way. Which ADKAR steps would you check first?

<details><summary>Answer</summary>

Desire and Ability. They know how. So either they do not see their own benefit, or their real work is different from the demo.

</details>

2. Why start with volunteers rather than the whole team?

<details><summary>Answer</summary>

Volunteers accept small problems and become proof that others trust. But their results make the tool look better than it is.

</details>

3. What happens if you change five things at once?

<details><summary>Answer</summary>

People cannot tell what helped, it feels like too much, and one bad change makes people doubt the others.

</details>

4. Your sceptic says "AI code is full of bugs." Argue, or give them a role?

<details><summary>Answer</summary>

Give them a role: they own the review rules. Their doubt becomes your quality check.

</details>

5. Your new process clearly isn't working. What do you do?

<details><summary>Answer</summary>

Say so openly, take responsibility, and adjust or stop it. It earns trust for your next idea.

</details>

## Self-check

- For my current change, at which ADKAR step is the person who doubts most?
- Have I given a sceptic a useful role?
- What **evidence** will show the change is working, and when will I share it?

## Sources

- Prosci ADKAR model (Jeff Hiatt).
- Everett M. Rogers, *Diffusion of Innovations* (innovators, early adopters, early majority).
- John Kotter, *Leading Change* (create urgency, build a coalition, generate short-term wins).
