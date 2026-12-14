---
title: Introducing new things to the team
track: Daily
date: 2026-12-01
summary: How to get a team to adopt a new tool, process or practice, using the ADKAR model and a step-by-step rollout, with your GitHub Copilot rollout as a worked example.
---

## In short

People don't resist change. They resist **being changed** without understanding why. To introduce something new, explain the **why**, let people **try it safely**, support them while they **learn**, and **celebrate early wins**. Start small with volunteers, then expand.

Monday, 09:15. Licences for an AI coding assistant went live over the weekend with a two-line email. By Friday, a handful of people have tried it, a senior has called it "autocomplete with confidence issues" in the team channel, and a junior has quietly asked whether it's there to replace them. The tool is fine. The rollout isn't.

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

**The everyday analogy:** an adult learning to swim. They need a reason (a beach holiday with the children), the wish to join in, a lesson, practice in the shallow end, and a weekly slot so it sticks. Skip a step and they stay by the poolside. Where the analogy breaks: a team isn't one swimmer. Each person can be at a different step on the same day.

**A worked example: diagnosing a stall.**

| What you hear | Missing step | What to do |
|---|---|---|
| "Why are we doing this?" | Awareness | Show the problem with your team's own numbers |
| "I went to the demo, but my tickets aren't like that." | Ability | Pair with them on one of their own tickets |
| "We used it for a month, then the guidelines page went stale." | Reinforcement | Give the guidelines an owner; review them at retros |

> **Boundary check:** ADKAR diagnoses people; it doesn't judge the change. If the tool is wrong for the work, perfect ADKAR just gets a bad tool adopted.

> **Mini-challenge:** a developer says: "I'd use it, but my licence expired and nobody answered the ticket." Which step is missing?

<details><summary>Answer</summary>

Ability. They have awareness, desire and knowledge; the environment stops them. No talk will fix that. Fix the licence process.

</details>

## Step-by-step rollout plan

1. **Start with the problem, not the solution.** "We spend about a day per sprint writing test scaffolding by hand."
2. **Find early adopters.** Ask for 2 or 3 volunteers who are curious. (In Everett Rogers' *Diffusion of Innovations*, early adopters are the people others watch before adopting something themselves.)
3. **Run a small pilot** for 2 to 4 weeks, on real but low-risk work.
4. **Measure something simple**: time saved, defects, team feedback.
5. **Share the results honestly**, including what didn't work.
6. **Write simple guidelines**: when to use it, when not to, how to review it.
7. **Expand to the whole team** with a short demo and pair sessions.
8. **Make it normal**: add it to onboarding, the definition of done, or team templates.

Rogers's research splits adopters roughly into innovators (2.5%), early adopters (13.5%), early majority (34%), late majority (34%) and laggards (16%). Your pilot volunteers are the first two groups. Most of the team waits for proof from people like them.

> **Boundary check:** a volunteer pilot flatters the result: keen people on easy tasks. Before you expand, try it on one harder task, ideally with a sceptic.

**Edge cases and exceptions:**

- **The change is mandatory**, such as a security control. Don't offer "if it doesn't help, we stop". Explain the why honestly, then put all your effort into knowledge and ability.
- **The novelty wears off.** Early numbers often rise because people are paying attention. Measure for a few weeks, not days.

> 🔗 **Deep dive:** step 8 at organisation scale, making the new way the easiest way: [Enterprise Architecture · Ch 5 · Tech strategy, tech radar and roadmaps — Golden paths](#ea-tech-strategy/h-golden-paths-ankita-s-team-makes-the-standard-the-shortcut).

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

> **Boundary check:** tell only what you actually did. Interviewers probe numbers, so give figures only if you can explain how they were measured.

## How to present a new idea to the team

Use this simple script:

> "I want to share an idea and get your honest view.
> **The problem:** [what's painful today, with a fact].
> **The idea:** [what we could try].
> **What's in it for you:** [less X, more Y].
> **The ask:** a two-week trial with two volunteers, then we decide together.
> **What could go wrong?** I'd really like your concerns."

Asking for concerns early makes people part of the decision, not targets of it.

**Filled in (illustrative):** "Twice this month we spent an hour re-debating the caching decision. The idea: half-page decision records. What's in it for you: fewer repeat debates. The ask: two of us try it for one month. What could go wrong?"

> **Boundary check:** only ask for concerns you can act on. If the decision is already made, say so and ask how to make it work. Fake consultation is worse than none.

## Handling pushback

| They say | You say |
|---|---|
| "We don't have time for this." | "Fair. That's why we'll trial it on one small task first. If it doesn't save time, we stop." |
| "The old way works." | "It does. I want to check whether this saves us effort. Let the results decide." |
| "This is just another management fad." | "Let's measure it. If the numbers don't improve, we drop it." |
| "Will this replace us?" | "No. It takes the boring work so you can do more of the work that needs your judgement." |

> **Boundary check:** say "no" to "Will this replace us?" only if it's true and within your authority. Otherwise say what you know and what you don't, and who can answer.

**Edge cases and exceptions:**

- **The pushback is right.** "We don't have time" during a release crunch is data. Move the pilot, don't argue.
- **Silence.** No pushback often means no interest. Ask each person privately what would stop them using it.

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

> 🔗 **Deep dive:** what a sound review of AI-written code looks like: [Agentic Engineering · Ch 6 · Testing, self-healing builds and code review — Agentic code review: a first pass, not a verdict](#agentic-testing-review/h-agentic-code-review-a-first-pass-not-a-verdict).

> **Mini-challenge:** in week two, the pilot pair reports test scaffolding is 40% faster (illustrative). Your manager says: "Great, roll it out to everything." What do you say?

<details><summary>Answer</summary>

"Yes to the next step, not to everything." The result covers one task type, with volunteers. Expand to test scaffolding for the whole team, track defects as well as speed, and pilot one harder task before going wider.

</details>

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

> 🔗 **Deep dive:** which decisions deserve an ADR at all: [Enterprise Architecture · Ch 3 · ADRs and RFC culture — What deserves an ADR: one-way and two-way doors](#ea-adr-rfc/h-what-deserves-an-adr-one-way-and-two-way-doors).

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

> **Boundary check:** you rarely own the measures. Changing the definition of done needs the delivery manager, and often the client, to agree, because velocity drops for a sprint or two while tests catch up.

## Related case studies

- [Architect case studies](#daily-case-studies-architect), case 3: building an AI-assisted delivery practice across projects.
- [Real-world case studies](#daily-case-studies-real-world), case 5 (Microsoft): culture changes through leaders' everyday behaviour.

## Check your understanding

1. A teammate came to the demo but still uses the old way. Which ADKAR steps would you check first?

<details><summary>Answer</summary>

Desire and Ability. They know how, so either they don't see what's in it for them, or their real work doesn't fit the demo.

</details>

2. Why start with volunteers rather than the whole team?

<details><summary>Answer</summary>

Volunteers tolerate rough edges and become proof that others trust. The catch is that their results flatter the tool.

</details>

3. What happens if you change five things at once?

<details><summary>Answer</summary>

People can't tell what helped, the effort feels overwhelming, and one bad change discredits the rest.

</details>

4. Your sceptic says "AI code is full of bugs." Argue, or give them a role?

<details><summary>Answer</summary>

Give them a role: own the review rules. Their scepticism becomes your quality control.

</details>

5. Your new process clearly isn't working. What do you do?

<details><summary>Answer</summary>

Say so openly, take responsibility, and adjust or stop it. It earns trust for your next idea.

</details>

## Self-check

- For my current change, which ADKAR stage is the most resistant person at?
- Have I given a sceptic a meaningful role?
- What **evidence** will show the change is working, and when will I share it?

## Sources

- Prosci ADKAR model (Jeff Hiatt).
- Everett M. Rogers, *Diffusion of Innovations* (innovators, early adopters, early majority).
- John Kotter, *Leading Change* (create urgency, build a coalition, generate short-term wins).
