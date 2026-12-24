---
title: Chapter 10 · Change management, ROI and anti-patterns
track: Agentic SDLC
date: 2026-12-01
summary: SwiftLaunch asks whether "faster" is really faster. ApexBank's PR volume jumps 300% and its lead reviewer burns out. This chapter covers developer resistance, a new review system, honest ROI with worked examples, a board update and 28 anti-patterns with fixes.
---

In a small bakery, the new oven makes four times as many rolls. At the end of the line, the same person packs them, with the same two hands. After this chapter, you can find the slow place in your own team, change how you review code, and say honestly what the agents are worth.

## Learning objectives

After reading this page, you'll be able to:

- Explain why good engineers may resist agents.
- Redesign code review so reviewers don't burn out.
- Choose measures that show real results, not just activity.
- Work out return on investment and state your assumptions.

## In short

Agents make writing code cheap. They **don't** make these things cheap:

- reviewing code,
- trusting code,
- shipping code (putting it in front of users).

They also don't make people want to change how they work.

This chapter is about the human side of the agentic SDLC (software delivery where AI agents do part of the work). You'll learn:

- why good engineers resist,
- how to change code review before your best reviewer burns out (becomes too tired to continue),
- how to measure return honestly, and why "% of code written by AI" is a misleading number,
- the anti-patterns (common mistakes) that make rollouts fail.

You'll leave with a review policy, a PR template, review-load queries, a survey, an ROI model and a 90-day plan.

## Words you need

| Word | Simple meaning |
|---|---|
| PR (pull request) | A request to add your code changes to the main code, after review |
| Lead time | Time from the first commit until the change runs in production |
| Bottleneck | The slowest step. It limits how fast everything else can go |
| Rollout | Giving a new tool or process to more and more people |
| Adoption | People actually using the new tool in their daily work |
| Rubber stamp | Approving something without really reading it |
| ROI (return on investment) | What you gained minus what you spent, divided by what you spent |
| Rework | Fixing work that was already merged |
| Change failure rate | The share of deploys that cause a problem that needs a fix |
| DORA | A research programme. It defines standard measures of software delivery |
| Telemetry | Data a tool sends about how it is used |
| Champion | A team member who helps others use the new tool |
| Auto-merge | The system merges a PR by itself when all checks pass |
| Risk tier | A level (T0 to T3) that shows how risky a change is |
| Anti-pattern | A mistake that looks like a good idea at first |

## The bottleneck

Every arrow is green, and the people behind the numbers are tired. One review queue has grown far too long.

### SwiftLaunch

Month 6, Sunday, 21:05. Vikram sends you a screenshot of Sunita's new dashboard. You're on the sofa with the bank's quarterly planning papers on your knees.

Every arrow in the screenshot is green. Sunita wrote below it: "Agents are WORKING!!!" You have learned to worry when you see three exclamation marks.

| Metric (last 4 weeks vs the 4 weeks before agents) | Before | Now |
|---|---|---|
| Commits per week | 96 | 250 |
| PRs merged per week | 14 | 41 |
| "AI-written code" | n/a | 71% |

> **Vikram:** "Sunita loves this. She wants to cancel the next hire. 'Why hire when agents tripled our output?' It feels faster. But the waitlist v2 feature took three weeks. That is exactly what we estimated before agents. Is it actually faster? I don't know how to answer her."

You ask for four numbers instead of three:

- lead time from first commit to production,
- how much of that time is spent waiting,
- how often merged work comes back as a fix,
- how often a deploy causes a problem.

Ritu collects them from GitHub and Azure on Monday night.

| Metric | Before agents | Now |
|---|---|---|
| Median lead time for changes | 2.9 days | 3.1 days |
| Share of lead time spent waiting for review | 38% | 61% |
| Merged PRs followed by a fix PR to the same files within 21 days | 12% | 34% |
| Deploys that needed a hotfix (urgent fix) or rollback (going back to the old version) | 8% | 14% |

> **Ritu:** "So we make three times as many PRs. They wait twice as long for Vikram. And a third of them come back."
>
> **Pooja:** "Half of my 'PRs merged' are fixes for PRs from Amit's agent."
>
> **Amit:** "That's... fair, actually."

Then there's Rohan, the junior who joined in month 2. He merged 19 PRs in his first month, more than anyone.

On Tuesday, a customer's waitlist webhooks (messages that one system sends to another) start arriving twice. Rohan had shipped the code that handles them. Vivek asks him to explain its retry logic (the code that tries again after a failure).

> **Rohan:** "I... the agent wrote that part. I tested it. It passed."
>
> **Vivek:** "Okay. Why does it retry on a 409?"
>
> **Rohan:** (long pause) "I don't know."

Vivek spends Wednesday fixing it. Nobody blames Rohan. Everybody notices.

The team **feels** faster. Every activity number went up. The result numbers did not improve, or they got worse.

### ApexBank

Quarter 4, week 3, Monday, 07:10. Deepak opens Azure DevOps. He is a staff engineer (a very senior engineer) and the most trusted reviewer at ApexBank.

He is a required reviewer on shared money-handling libraries and settlement code (code that moves money between accounts) in 140 repos. He has **63 review requests** waiting.

The platform from [Chapter 9](#agentic-enterprise) worked. Three hundred engineers now use Claude Code every day. The agent review job from [Chapter 6](#agentic-testing-review) had cut the pilot teams' review queue from 9 days to 2 days. Then came the rollout to more teams:

| Wave 1 and 2 teams, per month | Before rollout | Week 6 of rollout |
|---|---|---|
| PRs opened | 2,100 | 8,400 (+300%) |
| Median PR size (changed lines) | 180 | 520 |
| Deepak's review requests per week | 35 | 140 |
| Median time to first review | 9 hours | 3.4 days |

Deepak tries to keep up. He reviews before stand-up, at lunch and after dinner. By week 4 he is approving at 23:40.

In week 5, the numbers on his own reviews change, and nobody notices. Before, the median time from opening a PR to approving it was 22 minutes. Now it is under 2 minutes.

Week 5, Thursday, 16:52. Deepak approves a PR of 1,140 lines after 47 seconds. Most of it is a sensible refactor (tidying code without changing what it does) of the code that calculates interest. One line in the middle changes `MidpointRounding.ToEven` to `MidpointRounding.AwayFromZero`. This changes how money is rounded.

Friday, 06:15. A job that checks the accounts every night finds 2,300 accounts with one-cent differences in interest. The batch has not yet been written to customer accounts, so no customer is affected.

It is still a Severity 2 incident (a serious problem) at a bank, and needs a written report that the regulator will see.

Friday, 10:00. Deepak messages Manoj.

> **Deepak:** "I approved it. I didn't read it. I haven't really read most of them for two weeks. I can't be the person who approves everything for thirty people and their agents without reading it. I'm taking the two weeks of leave I've been delaying since the summer."

In three weeks, a careful reviewer became someone who approves without reading:

```mermaid
timeline
  title Three weeks from careful reviewer to approving without reading
  Week 3 : 63 review requests waiting on Monday morning
  Week 4 : Approving PRs close to midnight
  Week 5 : Median time from PR open to approval falls from 22 minutes to under 2 : Thursday, a 1,140-line PR approved in 47 seconds
  Week 5 Friday : Reconciliation flags 2,300 accounts with one-cent differences : Deepak tells Manoj he stopped reading and takes leave
```

That same week, the results of the quarterly developer survey arrive:

- **34%** say agents make their work better. **41%** are neutral. **25%** say worse.
- "I didn't become an engineer to proofread a robot." (a senior Java developer)
- "It invented a method on our core ledger client on day 1. I haven't opened it since." (a payments developer)
- "Is this how they'll decide who to cut?" (anonymous)

And Sandeep has a board meeting in six weeks.

> **Sandeep:** "We've spent about two and a half million dollars on this in year 1. The board will ask what we got. The vendor dashboard says 58% of our code is now AI-written. That's good, isn't it?"
>
> **You:** "That's the one number I'd never show the board."

Sandeep frowns. Seema, at the end of the table, slowly nods. She can tell the board exactly what it cost. Nobody can yet tell them what it was **worth**.

## How the agentic solution works

Here you handle people, review, measures and money, in that order. A list of common mistakes closes the section.

> [!IMPORTANT]
> Plan review capacity before each new rollout wave. Faster writing only moves the queue to the reviewers.

### Why good engineers resist

**In plain English:** people rarely resist a tool itself. They resist what they think the tool means for them. Your job is to find out which worry you are facing. Each worry needs a different answer. For example, better example code doesn't help somebody who fears for their job. The wrong answer makes it worse.

**The everyday analogy:** a hospital ward moves from paper charts to tablets. A senior nurse has kept patients safe for twenty years. When she hesitates, she is not being difficult. She knows exactly what the paper chart catches and what the new screen might hide. If you listen to her, she finds the dangerous gaps before they harm a patient.

But a tablet only does what you tell it. An agent acts on its own. So the worry about "loss of control" is more reasonable with agents than with most tools.

Rolling out a tool is a technical project. **Adoption** (people really using it) is a human one. Resistance to agents mostly comes from the sources below. Each needs a different response.

| Source | What it sounds like | What doesn't help | What does help |
|---|---|---|---|
| **Fear** (jobs, being watched) | "Is this how they'll decide who to cut?" | "Don't worry about it." | A written, public promise. Agent usage data is **never** used to review one person's performance. Freed time goes into waiting work. Leaders say this aloud, more than once. |
| **Craft identity** (pride in their skill) | "I didn't become an engineer to proofread a robot." | Saying that doubters are old-fashioned. | Give skilled work to skilled people. Seniors own the hard design, the review standards, the skills and `CLAUDE.md`. They become chief editors, not proofreaders. |
| **A bad first experience** | "It invented an API on day 1. Never again." | More advertising of the tool. | Fix the context (what the agent knows) first ([Chapter 4](#agentic-context)). Choose a first task that will succeed. Run office hours (fixed help times). Show failures openly, so nobody feels stupid. |
| **Overload** | "I don't have time to learn this." | Weekend hackathons. | Protected learning time: four hours every two weeks for the first quarter, booked on the calendar. |
| **Loss of control** | "It touches files I didn't ask it to touch." | "Just use bypass mode." | Plan mode first, permission prompts on, small tasks, and a way to undo changes that people trust. |

> **Aha!** Doubters are your best quality check. At SwiftLaunch, Pooja was the loudest doubter in month 1. By month 4 she was the team's best context engineer. Doubters notice exactly what is wrong. Give them the job of fixing it.

#### A worked example: diagnosing one team's resistance

ApexBank's card-disputes team has 14 engineers and is in wave 2. In a month, they have hardly used the agent at all.

Karan does not send a reminder email. He runs a 30-minute meeting to listen. This is what he hears, and what happens next:

| What he hears | Source | Response | Four weeks later |
|---|---|---|---|
| "Our lead was told the telemetry is 'for planning'. Planning what?" | Fear | Sandeep comes to the team's stand-up and repeats the signed usage-data promise in person | People stop asking the question |
| "It suggested a method our disputes client doesn't have." | Bad first experience | The champion adds the client's real interface to a path-scoped rule (a rule for one folder) ([Chapter 4](#agentic-context)) | Nobody says "It invented a method" at office hours any more |
| "We're three people short and our deadline is in March." | Overload | Manoj moves the team's start to after the deadline, with learning time booked | The team starts later, and keeps using it |

> **Boundary check:** you can only find the real cause if people feel safe telling you the truth. Anonymous channels help. But they cannot repair a culture where honesty was punished before agents arrived. And some objections are simply correct. A team may mostly do tasks that agents do badly (a rare programming language, a hardware lab). Then "not yet" is a fair answer, not resistance.

**Edge cases and exceptions:**

- **The person resisting is the most senior in the team.** Everyone copies them, for better or worse. Do not just send them to a training session. Give them the hardest design job in the rollout, such as owning the team's review checklist or eval set (test tasks for the agent).
- **One loud bad experience.** One story ("it deleted my branch") spreads faster than fifty successes that nobody talks about. Do a short review of it in public, without blaming anyone, and show the fix.

### A change plan that respects people

**In plain English:** every person, not just every team, needs five things from a change plan: the reason, the wish, the knowledge, the practice and the follow-up. If you miss one, people slowly go back to the old way.

**The everyday analogy:** teaching a parent to video-call the grandchildren.

- They need to know why (the family moved abroad).
- They need to want it (they miss the children).
- They need to know which button to press.
- They need to practise a few times, with you next to them.
- Then they need a happy call every Sunday, so the habit stays.

Without the Sunday calls, within a month they are using the old phone again.

The Daily track has a page on [introducing change to a team](#daily-introduce-change-team). It explains **ADKAR**. This is a model from Prosci (a company that studies change). It lists five things each person needs before a change lasts: Awareness, Desire, Knowledge, Ability and Reinforcement. Here is how it fits an agent rollout:

| Stage | The person needs | ApexBank does | SwiftLaunch does |
|---|---|---|---|
| **Awareness** | To understand why this is happening | Sandeep and Manoj explain the "why" (waiting regulatory work, long review queues), not "AI is the future" | Vikram explains the fixed monthly budget and the "launch in a day" promise to customers |
| **Desire** | To want it, personally | Teams choose to join the pilots. The usage-data promise. Freed time goes to work people really want to do. | Each engineer picks the boring task they hate most and tries an agent on it first |
| **Knowledge** | To know how | A 45-minute practice session, a library of good examples, office hours twice a week | Pooja's one-page guide, "how we prompt here" |
| **Ability** | To do it in real work | Working together with a champion on a real ticket. First tasks with guidance. | Group coding sessions on Friday afternoons |
| **Reinforcement** | To keep doing it | Demo days that show failures as well as successes. Champions get credit in performance reviews. Problems are fixed fast. | A retro (team review meeting) item every two weeks: "What did agents make worse?" |

```mermaid
flowchart LR
  A["Awareness<br/>the why, in a town hall"] --> D["Desire<br/>opt-in pilots"]
  D --> K["Knowledge<br/>labs and office hours"]
  K --> AB["Ability<br/>pairing with a champion"]
  AB --> R["Reinforcement<br/>demo days and metrics"]
  R -.->|"friction reports"| P["Platform backlog<br/>fix the top 3"]
  P -.->|"better paved road"| K
```

Four practices do most of the work.

1. **A champions network.**
   - Have one champion for about every 15 to 20 engineers. Choose people others trust, not the most excited ones.
   - Karan leads ApexBank's 20 champions.
   - Each champion officially gets 10% of their time for this. It counts in their performance review.
   - Champions change every two quarters, so nobody becomes the help desk for ever.
2. **Office hours.** Two 45-minute times a week. Anyone can bring a session where they are stuck. Problems found there go into the platform team's to-do list.
3. **Internal demos that include failures.** Every demo shows one thing that went wrong and how it was caught. A demo with only successes makes doubters trust it even less, and they are right.
4. **Volunteers first, default later.** Teams volunteer for each wave. You start with the willing teams, fix what they find, and let their results convince the next wave. Rules that force use come later, if ever. They require **results** ("review queues under a day"), not tools.

> **Enterprise tip:** write the usage-data promise down. Ask Shweta, Sandeep and HR to sign it: "Agent usage data is used for capacity, cost and platform improvement. It is never used to rate individuals." Then design the dashboards so it is hard to break that promise. Show only team totals, for groups of at least five people.

#### A worked example: finding the stuck stage

ADKAR is most useful for finding what is wrong. In week 8, only 40% of ApexBank's mobile team use the agent each week. Other teams in the wave are near 80% (example numbers).

You send a two-minute survey with one question for each stage:

| Stage | Question | Team average (1 to 5) |
|---|---|---|
| Awareness | I understand why ApexBank is doing this | 4.4 |
| Desire | I want to use agents in my work | 3.9 |
| Knowledge | I know how to use them well on our codebase | 2.1 |
| Ability | I've done real work with them successfully | 2.0 |
| Reinforcement | Using them is recognised and supported here | 3.6 |

The first low stage is **Knowledge**. Ability is low because of it.

The stages build on each other, so fix the earliest gap first. A big company meeting about the "why" would waste everyone's time.

At office hours you find the cause. The mobile repos have no `CLAUDE.md`, because the practice session used back-end example code. The champion writes one with the team and runs the session again on their own code.

> **Boundary check:** ADKAR helps you look at how one person changes. It is not a project plan and it promises nothing. It cannot save a tool that really does not fit the work. Scores from small teams change a lot, so also listen to what people say at office hours. Kotter's eight steps (see Sources) work at the level of the whole organisation and add to ADKAR.

**Edge cases and exceptions:**

- **People who join in the middle of the rollout.** New people see the tool as "just how we work" and skip Awareness. They still need to know why. If not, they copy bad habits faster than anyone. Add the usage-data promise and the reasons to the induction for new staff.
- **Rewarding the wrong thing.** Praising "the most sessions" at a demo day is just a ranking table with another name. Praise a failure someone caught, or a PR that was split well.

### Review fatigue: the physics

> **Manoj:** "Everybody writes faster now. Why does everything arrive later?"
>
> **Karan:** "Because it all goes to the same few people at the end. We made their pile bigger, not their day."

One step in a process can only handle so much. In most teams, that step is human review.

Deepak did not burn out because he was weak. He burned out because of simple maths.

Think of a motorway with three lanes going into one toll booth. If you make the motorway nine lanes wide, you do not arrive sooner. The queue at the booth just gets longer.

**Speeding up a step that is not the bottleneck only makes the queue longer.** The queue grows in front of the bottleneck. This is the main idea of the Theory of Constraints (improve the slowest step first).

But a toll booth takes the same time for every car. A review takes longer for a bigger PR, and its quality drops faster than the size grows. So making PRs smaller is like making the booth itself faster.

That is why size is the first change in the new review design below.

For ApexBank, writing code was the motorway and human review was the toll booth.

A simple rule called **Little's Law** shows this. The average number of items in a queue equals the arrival rate multiplied by the average time each item stays there. For example, if 10 PRs arrive each day and each one waits 2 days, 20 PRs are in the queue.

Deepak could do about 25 careful reviews a week. When 35 arrived, he managed with some extra hours. When 140 arrived, only two things could happen:

- **The queue grows with no limit.** Time to first review went from 9 hours to 3.4 days.
- **Each review gets less careful.** Deepak approved in under two minutes. That is not a review. It is only a stamp of approval.

Both happened. The rounding bug was the result you would expect.

#### The arithmetic, worked through

Use the numbers from this page. They come from weeks close to each other, so treat this as a rough picture:

| Step | Calculation | Result |
|---|---|---|
| Time for one careful review | Deepak's median before the problem | 22 minutes |
| Hours needed for 140 careful reviews a week | 140 × 22 minutes | About 51 hours, on top of his own work |
| Gap compared with what he can do carefully | 140 arriving, about 25 possible | 115 short every week |
| What Little's Law says he really finished | 63 waiting ÷ 3.4 days in the queue | About 18 a day, or 130 a week |

So he was finishing about five times more reviews than he could do carefully. The PRs had also grown from 180 to 520 lines. The attention he gave to each line fell by more than thirty times.

Nobody decided to stop reviewing properly. The queue forced it.

> 🔗 **Deep dive:** Little's Law itself, with worked numbers, is in [Numbers every engineer should know — Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week).

> **Boundary check:** Little's Law is true for averages, in a system that stays roughly the same while you measure it. If more work keeps arriving than can be done, the system never settles. The queue just grows. Then the law describes one moment. It does not predict next week. The Theory of Constraints also has a catch. When you fix the review bottleneck, the slowest step moves somewhere else, often to deployment or product decisions. So keep measuring.

**Edge cases and exceptions:**

- **Work arrives all at once.** Agents that run alone overnight deliver 30 PRs at 09:00, not four each hour. The weekly average looks fine, but every morning queue is very bad. Spread out when agents open PRs, or time them to arrive during the review times on the rota.
- **A reviewer who is almost full.** Waiting times grow fast long before a reviewer is "full". A reviewer who is busy 90% of the time makes people wait far longer than one at 70%. Leave spare review capacity. Do not plan up to the last hour.
- **Only one person can approve.** If the only required reviewer for a folder is on leave, nothing in that folder can be approved. That is why owners became groups of at least three.

> **Mini-challenge:** after the new design, ApexBank's Settlement folders get about 110 T2 PRs a week. Five owners can each do about 25 careful reviews a week. Is the queue stable, and would you approve this plan? (Example numbers.)

<details><summary>Answer</summary>

On paper it is stable. Capacity is 125 a week and 110 arrive.

But the reviewers are then busy 88% of the time. Waiting times rise steeply above about 80%. If one owner is on leave, capacity is 100, and the queue starts to grow.

So do not approve it as it is. Either reduce what arrives (smaller and fewer T2 PRs, for example by moving shared helper code out of money folders), or train a sixth owner. Then the group runs nearer 75%.

</details>

> **Aha!** Agents did not create a review problem. They **showed** one that was already there. ApexBank had always depended on a few reviewers who worked extremely hard. When humans wrote the code, those people could keep up. When agents wrote it, they could not. The fix is not a better reviewer. It is a review **system**.

### The review redesign

In week 7, you, Manoj and Karan design review again. Deepak is back from leave and reviews the new design himself. There are nine changes, and each has a reason.

**In plain English:** one tired person no longer checks everything. You build review in layers:

- Machines catch the simple problems.
- Risk decides who looks.
- Small PRs make careful reading possible.
- Proof in the PR means the reviewer only confirms it. They do not have to investigate.

**The everyday analogy:** a hospital emergency department. A triage nurse (a nurse who sorts patients by urgency) sees everyone first. She sends a hurt ankle to the minor-injuries queue. She sends chest pain straight to a senior doctor. Tests are done before the doctor arrives, so the doctor reads results and does not have to order them. Nobody expects one doctor to see every patient.

And review has one advantage. An emergency department can't choose the size of what arrives. A review system can, because a PR can be split.

**1. Smaller PRs, as a rule.** Reviewers find far fewer problems when one review is more than a few hundred lines. A well-known industry study of code review found exactly that.

The new rule:

- A soft limit of **400 reviewable lines** gives a warning.
- A hard limit of **800** makes the build fail, unless the PR has a `size-exception` label and a reason.
- Lockfiles, generated code and snapshots are not counted.

Agents are very good at splitting work. The managed `CLAUDE.md` (the company-wide instruction file) now has a rule. It says: "If a change will exceed 400 reviewable lines, propose a split into stacked PRs before writing code." Stacked PRs are small PRs that build on each other.

**2. Agent pre-review and self-checks.** A draft PR is not yet ready for review. Before it leaves draft, the agent:

1. runs the tests,
2. runs the linters (tools that check code style and simple errors),
3. runs a **review subagent** (a second agent) with the team's checklist,
4. posts a comment that lists what it found and fixed.

The review job from Chapter 6 runs again on the PR. By the time a human looks, the simple problems are gone.

**3. Risk-tiered review with code owners.** Not every change needs the same care. ApexBank puts every PR into a tier, based on which folders it changes:

| Tier | What it covers | Required review | Auto-merge? |
|---|---|---|---|
| **T0** | Docs. Changes to tests only, that remove no assertions (test checks). Small patch updates of dependencies from the approved source | Automated checks only (on Azure Repos, one click from the person on the rota; see the blueprint) | Yes, with a weekly check of a sample |
| **T1** | Normal application changes | One reviewer from the team rota | No |
| **T2** | Money calculations, login and permissions, cryptography, access to customer data | An owner from a named owner **group**, plus one reviewer from the rota | No |
| **T3** | Regulatory logic, database schema changes | Owners, plus the change advisory board (a group that approves risky changes) | No |

On GitHub, a `CODEOWNERS` file says who owns each folder. Azure Repos has no such file. So ApexBank uses **required-reviewer branch policies with path filters** (rules that need certain reviewers for certain folders) to do the same job.

The most important point: owners are now **groups of at least three trained people**, never one person. Before, Deepak was the only required reviewer on 140 repos. Now he is one of five Settlement owners, and he trains the other four.

**4. Spec first, so reviewers check the purpose.** Every PR at T1 and above links to two things ([Chapter 3](#agentic-requirements)):

- its spec (the written description of what to build),
- its acceptance criteria (the conditions it must meet).

The reviewer's first question changes:

- Before: "Is line 214 right?"
- Now: "Does this do what the spec says, and does each acceptance criterion have a test?"

For example, the spec says that a refund is never larger than the payment. The reviewer looks for the test with exactly that case.

A human can answer the second question well in 15 minutes, even for a large change.

**5. Test-first proof.**

- For bug fixes, the PR shows a test that failed before the change and passes after it.
- For T2, it shows that tests cover the changed lines.
- Where the team has set it up, it also shows a mutation-testing score for the changed code. Mutation testing changes your code on purpose and checks that a test notices. Examples are Stryker for .NET and JavaScript, or PIT for Java.

With proof, the PR has to show it is correct. The reviewer does not have to find out.

**6. Auto-merge only for T0, with strong tests.**

- T0 PRs merge by themselves once every check passes and the canary is healthy. (A canary is a small first release to a few users.)
- The T0 definitions are narrow and based on folders.
- Every week, a reviewer from the rota checks a 10% sample of auto-merged PRs afterwards. So the trust is checked, not just assumed.

**7. Review budgets and WIP limits.** WIP means work in progress.

- Each author may have at most **three PRs waiting for review**.
- The PR-checks pipeline warns at four.
- Agents that run alone check the limit before they open a new PR.
- Reviewers get two protected 45-minute review times a day.
- They stop at about 400 lines in one sitting.

**8. Rotating reviewers.** Each team has a review rota with a "reviewer of the day". This person is added to new PRs automatically. The work is shared across the team. It does not all go to the person everyone trusts.

**9. Measure review load.** A dashboard shows these (the queries are in the blueprint):

- review requests per reviewer per week,
- time to first review for each tier,
- the share of all reviews done by the top three reviewers,
- a **rubber-stamp signal**: PRs over 200 lines approved in under two minutes.

That signal measures the **health of the system**. It is reported for each team. Never use it to punish one person.

```mermaid
flowchart TB
  A["Developer and agent<br/>open a draft PR"] --> B["Self-checks<br/>tests, lint, review subagent"]
  B --> C["Azure DevOps PR checks<br/>size, tier, evidence, WIP"]
  C -.->|"over 800 lines"| S["Split into<br/>stacked PRs"]
  S -.-> A
  C --> T0["T0 docs and tests<br/>auto-merge after checks"]
  C --> T1["T1 normal<br/>one rota reviewer"]
  C --> T2["T2 money, auth, data<br/>owner group plus one"]
  C --> T3["T3 regulatory, schema<br/>owners plus CAB"]
  T0 --> M["Merge, canary<br/>and monitor"]
  T1 --> M
  T2 --> M
  T3 --> M
  T0 -.->|"10 percent sample"| AUD["Weekly audit<br/>of auto-merged PRs"]
```

Here is what six weeks of the new system did to the numbers. They are example numbers, but you should expect this pattern:

| Wave 1 and 2 teams | Week 6 of rollout | Six weeks after the redesign |
|---|---|---|
| PRs opened per month | 8,400 | 6,900 (fewer PRs that fix an earlier fix) |
| Median PR size | 520 lines | 210 lines |
| Median time to first review | 3.4 days | 7 hours |
| Deepak's review requests per week | 140 | 22 |
| Rubber-stamp signal (large PRs approved in under 2 minutes) | 31% | 6% |
| Change failure rate | 12.5% | 10% |

> **Production war story:** the rounding problem became ApexBank's favourite training example, but not as a story about Deepak. The review afterwards blamed nobody. It asked: "Why could one tired person be the only protection for the interest calculation?" The answers became changes 1, 3, 5 and 8. Deepak now teaches the review guild (a group of reviewers who learn together), and he starts the session with that PR.

#### Replaying the rounding PR through the new system

Here is the week-5 interest PR again: 1,140 lines with one very harmful line in the middle. This time it goes through the nine changes:

```mermaid
sequenceDiagram
  participant D as Developer and agent
  participant P as PR checks
  participant R as Pre-reviewer
  participant O as Settlement owner
  D->>P: One PR, 1,140 reviewable lines
  P-->>D: Blocked, over the 800-line hard limit
  D->>P: A stack of three PRs, two refactors and one behaviour change
  P-->>O: All three tagged T2, InterestAccrual path
  R-->>O: PR 3 report, rounding mode changed from ToEven to AwayFromZero
  O->>D: Does the spec ask for a rounding change
  D-->>O: No, the agent copied it from another library
  Note over O: Caught in review, not by overnight reconciliation
```

The two refactor PRs are about 560 lines each. They get a size warning, but they pass. Reviewers read them knowing that no behaviour should change. The third PR is 20 lines. The rounding change is at the top of the pre-reviewer's report.

> **Boundary check:** tiers based on folders only see the folder. A rounding helper in `src/Common/` is T1 under these rules, even if every money calculation uses it. So review the folder lists whenever code moves. Also let the pre-reviewer report money-related patterns (rounding modes, currency types) wherever they appear. The new design also costs real time: training owners, managing rotas, and sometimes an annoying split.

**Edge cases and exceptions:**

- **Mechanical changes over 800 lines.** Renaming a namespace can change 3,000 lines, with nothing to check line by line. Use the `size-exception` label. Review the codemod (a script that rewrites code) or script that made the change, not its output.
- **An owner group that gets smaller.** If three of five Settlement owners leave the group in one quarter, you slowly depend on one hard-working person again. Send an alert when any owner group drops below three active reviewers.

> **Mini-challenge:** an agent opens a PR titled "Tidy imports". It changes 60 lines across `src/Shared/Money/` and `src/Reporting/`. It is tiny and looks mechanical. Which tier is it, who reviews it, and can it auto-merge?

<details><summary>Answer</summary>

It is T2, because it changes a money folder and the highest tier wins. A Settlement owner and one reviewer from the rota must approve. Auto-merge is off.

"Tidy imports" can change behaviour. In C#, a changed `using` line can make a call go to a different extension method with the same name. The pre-reviewer is told to list exactly this kind of line.

</details>

### Measuring what actually matters

**In plain English:** count the things that customers and the business feel. How fast do changes reach them? How often do they break? How are your people coping? Do not count the things that are only easy to count (lines, commits, sessions).

**The everyday analogy:** judging a restaurant kitchen by how many pans it dirties. A kitchen using twice as many pans might be serving twice as many meals. Or it might be cooking every dish twice, because the first one was sent back. You learn the truth from the meals served, the plates returned, and how the chefs feel after a busy Saturday.

But a diner sends a bad plate back within minutes. A bad code change can stay in production for weeks without anyone noticing. That is why rework is measured over 21 days.

Sunita's dashboard and the vendor's "58% AI-written" have the same problem. They measure **activity**, not **results**. Activity is easy to count and easy to make bigger. Goodhart's law says it: when a measure becomes a target, it stops being a good measure.

A vanity metric is a number that looks good but tells you little.

| Vanity metric | Why it misleads | Measure this instead |
|---|---|---|
| Lines of code | Agents can write lines without limit. More code means more to maintain. | Lead time for changes and rework rate |
| "% of code AI-written" | It does not say if the code was right, useful or kept. It is easy to cheat. | Change failure rate and escaped defects (bugs that reach users) |
| Commits or PRs per engineer | Splitting work makes it bigger. Ranking tables make this worse. | How often each team deploys, together with PR size |
| Tokens used, as a sign of "adoption" | It measures spending, not value. It rewards waste. | Cost per merged PR, and how useful developers say it is |
| Number of agent sessions | Activity again | Time saved, minus review and rework time |

Claude Code sends OpenTelemetry data (a standard format for usage data) (Chapter 9). It includes `claude_code.lines_of_code.count`, `claude_code.commit.count` and `claude_code.pull_request.count`. These help with **capacity planning and tracking who uses the tool**. They are not return on investment.

**What to measure instead.** Use three views together.

**1. DORA's delivery metrics.** The DORA research programme measures software delivery with four metrics:

- **Deployment frequency:** how often you deploy to production.
- **Lead time for changes:** from commit to running in production.
- **Change failure rate:** the share of deployments that cause a failure needing a fix.
- **Failed-deployment recovery time:** how long it takes to recover from a failed deployment (it was called MTTR before).

The first two measure **throughput** (how much you deliver). The last two measure **stability** (how often it breaks). You need both. Agents can easily raise throughput while stability slowly falls. For example, a team deploys twice as often, and also spends twice as many evenings on urgent fixes.

DORA's research on AI-assisted development has reported that individuals became more productive. It also reported that delivery became less stable where teams did not change practices such as batch size (how much goes in each change). Read the current report at dora.dev. Do not rely on anyone's summary, including this one.

Recent DORA reports also discuss a fifth measure, **rework rate** (unplanned deployments to fix problems that users see). They also group the metrics a little differently. Check dora.dev for the current set. The rework rate in this chapter is similar, but it is measured from PRs, not from deployments.

> 🔗 **Deep dive:** to calculate the four main measures from a pipeline, see [Ch 9 · Zero-downtime deployments — Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics). The interview version is [Q27 in Tier 2](#agentic-interview-tier2/h-q27-how-do-you-measure-the-impact-of-agents-with-dora-and-space).

**2. The SPACE framework.** SPACE comes from researchers at Microsoft, GitHub and the University of Victoria. It says developer productivity has five parts: **S**atisfaction and well-being, **P**erformance, **A**ctivity, **C**ommunication and collaboration, and **E**fficiency and flow.

The simple rule: always measure at least three parts, and never use Activity alone. Deepak's burnout was a sign in Satisfaction and well-being. No activity number would ever have shown it.

**3. Flow and quality metrics.** Split **cycle time** (the time from starting work to delivering it) into parts, because agents change each part differently:

| Part of cycle time | What agents usually do to it |
|---|---|
| Coding time | Makes it much shorter |
| Pickup time (waiting for the first review) | Makes it longer, unless you change how review works |
| Review time | Gets longer as PRs get bigger |
| Deploy time | No change, unless you also automate the deployment checks |

Then add:

- **Escaped defects:** bugs found after release, for every hundred changes.
- **Rework rate:** the share of merged PRs whose files are changed again by a fix within 21 days.
- **Developer experience surveys:** every quarter, anonymous, with the same questions each time (a template is in the blueprint).
- **Cost per merged PR:** model spending plus the cost of running the platform, divided by merged PRs. The "fully loaded" version also includes the cost of people's time.

> **Watch out!** Also measure what would have happened **without** agents (the counterfactual), not just before and after. ApexBank added teams in waves, which made a natural test. It compared teams that had agents with teams that did not yet have them, over the same weeks. If lead time fell by 20% for both groups, the agents did not cause it (maybe a new pipeline did). Statisticians call this "difference in differences". You can just call it "comparing with a control group".

#### A worked example: where SwiftLaunch's time went

Split Ritu's median lead time into waiting and everything else. Use the numbers from this page. The results are approximate, because shares of a median do not add up exactly.

| | Before agents | Now |
|---|---|---|
| Median lead time | 2.9 days | 3.1 days |
| Waiting for review (38%, then 61%) | About 1.1 days | About 1.9 days |
| Everything else: coding, the review itself, deploy | About 1.8 days | About 1.2 days |

The agents **did** help. The time without waiting became about a third shorter. But waiting grew by 0.8 days and removed all of that gain.

This one table explains both Sunita's dashboard (more output) and Vikram's feeling (not faster). That is why you split cycle time into parts. The total hides two changes that go in opposite directions.

> **Boundary check:** DORA measures how well you deliver, not whether you built the right thing. A control group also assumes that both groups would have changed in the same way without agents. Keen volunteer teams might have improved anyway. Treat the results as evidence, not proof.

**Edge cases and exceptions:**

- **Volunteers are not a random sample.** Wave 1 teams chose themselves. Compare how each group changed over time, not their raw numbers. Say clearly that this bias exists.
- **Simple rules miss things.** The rework query counts PRs with titles starting "fix..." or with the label `bug`. An agent PR called "Correct refund rounding" is missed. Add a fix label to the PR template, and check a sample to find what was missed.

> **Mini-challenge:** SwiftLaunch's merged PRs per week went from 14 to 41. Its lead time went from 2.9 to 3.1 days. Its rework rate went from 12% to 34%. In one sentence, what is really happening?

<details><summary>Answer</summary>

Agents made **writing** PRs much cheaper, but review (mostly Vikram) did not keep up, so a third of the work returns.

SwiftLaunch is busier, not faster. The fix is to increase review capacity and make PRs smaller, not to create more code.

</details>

### A worked ROI model for ApexBank

**In plain English:** return on investment is what you got minus what you spent, divided by what you spent. The division is easy. The hard part is being honest on both sides. Count every cost. Count only the gains that really became something useful.

**The everyday analogy:** a café buys a faster coffee machine. The price is the obvious cost. There is also the plumber, the training, and a slow week while staff learn it. And "30 seconds saved per coffee" is not always worth money. It only counts if the café serves more people in the busy morning, or sends a barista home early. Saved seconds spent chatting are worth nothing in the accounts. This last idea is the realisation factor (the share of saved time that becomes real value).

Sandeep asked for an ROI number. You give him a **model** instead. It has honest inputs, the source of each one, and a range, not a single number. Every figure below is an **illustrative** (example) figure, to show the method. Your inputs will be different.

The method has four steps:

1. **Count every cost,** including people, not just tokens.
2. **Measure the total time saved,** then subtract the time agents **add** (extra review, rework). This gives net hours.
3. **Apply a realisation factor.** Freed hours are only worth something if they become delivered work or money not spent. Hours that disappear into meetings are worth nothing. For example, an engineer saves an hour on Thursday, and a new status meeting takes it.
4. **Show a range** (conservative, expected, optimistic). Say which inputs change the result most.

**Year 1 costs (300 engineers).** Model usage is $110 per engineer per month on average. This comes from Seema's showback (a report of what each team used), after caching discounts, at list price, Dec 2026 — check current pricing. Foundry bills in Claude Consumption Units.

| Cost | How it's calculated | Year 1 |
|---|---|---|
| Model usage | 300 engineers times $110 times 12 months | $396,000 |
| Platform team | 6 people at $200,000 fully loaded (salary plus all other costs) | $1,200,000 |
| Infrastructure | Gateway, Dev Box, logging (from Cost Management) | $180,000 |
| Enablement (helping people learn) | Training (300 people times 8 hours times $90) plus champions (20 people at 10% of $180,000) | $576,000 |
| Legal and model-risk review | Estimate | $80,000 |
| **Total** | | **$2,432,000** |

This is where the year-1 money goes. Model usage is only about a sixth of it:

```mermaid
pie title ApexBank year-1 cost, illustrative
  "Platform team" : 1200000
  "Enablement" : 576000
  "Model usage" : 396000
  "Infrastructure" : 180000
  "Legal and model-risk review" : 80000
```

**Year 1 benefits.** A fully loaded engineer costs about $180,000 a year. That is $90 an hour over 2,000 hours. ApexBank counts 44 working weeks, after leave, holidays and training.

| Input | Conservative | Expected | Optimistic | Source |
|---|---|---|---|---|
| Total hours saved per engineer per week | 4.0 | 5.0 | 5.5 | Time-tracking sample, survey, usage data |
| Minus extra review hours | 1.4 | 1.2 | 1.0 | Review-load query |
| Minus rework hours | 0.6 | 0.8 | 0.5 | Rework query times average fix time |
| **Net hours per engineer per week** | **2.0** | **3.0** | **4.0** | |
| Realisation factor | 50% | 60% | 75% | Share of freed time that delivered planned work |
| Realised value (300 times net hours times 44 weeks times $90 times realisation) | $1,188,000 | $2,138,400 | $3,564,000 | |
| Quality adjustment (change in failed changes times cost per failure) | minus $160,000 | $0 | plus $80,000 | Change failure rate trend |
| **Total benefit** | **$1,028,000** | **$2,138,400** | **$3,644,000** | |
| **Net benefit** | minus $1,404,000 | minus $293,600 | plus $1,212,000 | |
| **ROI** (net benefit divided by cost) | **minus 58%** | **minus 12%** | **plus 50%** | |

In the expected case, the realised value is $2.1M. About $750,000 of it is **cash**. ApexBank had planned to hire contractors for its waiting regulatory work, and did not. The rest is planned work delivered sooner.

Never count both the saved hours and the contractors those hours replaced. That counts the same gain twice, and a CFO (chief financial officer) will notice.

Here is the expected column, step by step from hours to ROI:

```mermaid
flowchart TB
  g["Gross time saved<br/>5.0 hours per engineer per week"] -->|"minus 1.2 extra review<br/>minus 0.8 rework"| n["Net time saved<br/>3.0 hours per engineer per week"]
  n -->|"times 300 engineers, 44 weeks, 90 dollars an hour"| v["Freed hours worth<br/>$3,564,000"]
  v -->|"times 60 percent realisation"| r["Realised value<br/>$2,138,400"]
  r -->|"quality adjustment zero"| nb["Net benefit<br/>minus $293,600"]
  c["Year-1 cost<br/>$2,432,000"] -->|"subtracted"| nb
  nb --> roi["Expected year-1 ROI<br/>minus 12 percent"]
```

**Year 2 (650 engineers, expected case).**

- The platform team stays at six people.
- Champions drop to 5% of their time, as the paved road (the easy, approved way of working) matures.
- Model usage rises to $858,000.
- Infrastructure rises to $250,000.
- Enablement is $612,000.
- Legal drops to $30,000.
- The total is **$2,950,000**.

Realised value is 650 times 3 net hours times 44 weeks times $90 times 60%. That is **$4,633,200**. The ROI is about **plus 57%**.

> **Aha!** Look at what changes the result. Take **one hour per week** of net time, across 300 engineers, at 60% realisation. It is worth about **$712,800** a year. The **whole** year-1 token bill is $396,000. The extra review time (1.2 hours a week for each engineer) cost more than the model bill. That is why the new review design is the most valuable ROI work in this chapter. It is also why arguing about model prices mostly misses the point.

> **Enterprise tip:** year 1 of a platform almost always looks like break-even (no gain, no loss) or worse. The costs of the platform team, training and legal review come first. Say this **before** the board asks. Then judge year 1 on early signs (lead time, review health, survey trends) and on the year-2 forecast.

> **Boundary check:** the model is only as good as its weakest input. That is the total hours saved, because people guess too high when they report it themselves. So the Source column uses several sources to check each other. The model also leaves out effects that are hard to price (new people learn faster, some skills get weaker). Describe them in words next to the numbers.

**Edge cases and exceptions:**

- **Cash or capacity.** Only the contractors you did not hire (about $750,000) are cash. If finance asks for "savings", show that line alone, and show the rest as capacity (extra work the team can do).
- **Quality costs come late.** A bug added in quarter 3 may only appear next year. So check the quality adjustment again each quarter.

> **Mini-challenge:** after the new review design, extra review hours in the expected case fall from 1.2 to 0.6 per engineer per week. Everything else stays the same. Using row R4 from the blueprint, what happens to the expected year-1 ROI?

<details><summary>Answer</summary>

- Net hours rise from 3.0 to 3.6.
- Each net hour per week is worth $712,800 at 60% realisation.
- So 0.6 hours adds about $427,680.
- Net benefit moves from minus $293,600 to about plus $134,080.
- ROI moves from minus 12% to about **plus 5.5%**.

Halving the extra review time turns year 1 from a loss into a small gain. The model bill does not change.

</details>

### A worked ROI model for SwiftLaunch

SwiftLaunch has six engineers plus Rohan, so the maths is simpler. The real question is not the ROI percentage. It is Sunita's question: **should we still hire?**

**In plain English:** for a small team, the useful result is not a percentage. It is a decision about the next big cost, here a new person.

**The everyday analogy:** a food-truck owner is thinking about a second fryer. If the queue is at the payment counter, a second fryer just makes more chips that get cold. She needs to know where customers wait before she spends.

| Item | Value |
|---|---|
| Claude spend (fixed maximum) | $1,500 a month, so $18,000 a year |
| Setting up and maintaining context (Pooja's `CLAUDE.md` work, Ritu's settings) | About 100 hours a year at $75, so $7,500 |
| **Total cost** | **$25,500** |
| Net hours saved per engineer per week, after the fixes below | 4 |
| Value (7 engineers times 4 hours times 46 weeks times $75) | $96,600 |
| **ROI** | **Value about 3.8 times the cost**, so net benefit divided by cost (the ApexBank formula) is about plus 279% |

That looks great. But look at the bottleneck. 61% of lead time was waiting for Vikram's review, and a third of the work came back. Writing more code fixes neither problem. So you send Vikram three changes:

1. **Share the review work.** Pooja becomes a required reviewer for front-end code, and Vivek for payments. Vikram reviews only architecture and T2 folders.
2. **Make PRs smaller and write the spec first.** Sunita's one-line requests become three-line specs with acceptance criteria before any agent starts ([Chapter 3](#agentic-requirements)).
3. **Keep the hire, but change the job.** The bottleneck is review and product judgement, not typing. Hire a senior engineer who reviews well and can teach Rohan, not just another person to write code.

Six weeks later:

- Median lead time is 1.6 days.
- Deploys per week went up from 9 to 22.
- Change failure rate went down from 14% to 9%.
- Rework went down from 34% to 15%.

Sunita keeps the hire. She also removes the "AI-written code" box from her dashboard.

> **Small team tip:** in a team of seven, one person's review time **is** the whole system. Measure the share of lead time spent waiting for review. If it is more than half, more agents will make you slower, not faster.

And Rohan? Vivek makes one rule for him, and for anyone in their first six months. Before you open a PR, explain the change to a teammate, or record yourself, with the agent closed.

If you cannot, the PR is not ready. Rohan hates this for two weeks. By month 8, he is the one who notices a problem in a PR from Amit's agent.

An idempotency key (a value that stops the same action running twice) is missing.

Notice what the SwiftLaunch calculation leaves out: a realisation factor. If you use ApexBank's 60%, the value falls to about $57,960. That is still more than twice the cost (about plus 127% with the same formula). The result stays the same even with a stricter guess. A small-team estimate should pass this test.

> **Boundary check:** with seven people, one holiday or one big customer problem changes every number. So read them only as directions, measured over four weeks. Also, the founders' time is not in the cost table. Vikram's review hours and Sunita's spec writing are often the hardest hours to find at a startup. Think about them when you decide, even if they are not in the sum.

### Sandeep's board update

**In plain English:** a board update helps people decide. It is not a celebration. It says what you spent, what changed, what it is worth, what could go wrong and what you are asking for. It fits on one page that a director can read in three minutes.

**The everyday analogy:** a report from a house inspector. You trust it because it lists the problems. If it only says "lovely house", you pay a second inspector.

Two weeks before the board meeting, Sandeep sends you his first version. The headline is "58% of ApexBank code is now written by AI." You sit with him and write it again together, on one page:

| Section | What it says |
|---|---|
| **Headline** | Agentic development is now running for 300 engineers on a zero-trust platform (one that trusts nothing by default). Year 1 is close to break-even, as planned. Year 2 is expected to be clearly positive. Delivery is faster. Quality dropped, we caught it and fixed it, and it has recovered. |
| **What we invested** | $2.4M in year 1: 16% model usage, 49% platform team, 24% enablement, 11% infrastructure and review. |
| **What changed** | Median lead time for changes fell from 9.5 to 6.1 days. Deployment frequency rose 40%. Change failure rate rose from 11% to 12.5%, then fell to 10% after the new review design. Recovery time did not change. Developers who say agents make their work better rose from 34% to 52%. |
| **What it's worth** | Expected year-1 ROI is minus 12% (range minus 58% to plus 50%). About $750,000 of year-1 value is cash: contractors we did not hire. Year 2 is expected at plus 57%, as costs stay flat and usage doubles. |
| **Risks and controls** | The CISO (head of security) and the model-risk team approved the zero-trust platform. One Severity 2 near miss (no customer was affected) led to a new design of code review. |
| **What we are not claiming** | Not "% of code written by AI", which measures activity, not value. Not fewer staff: freed time is going into the waiting regulatory and modernisation work. Not long-term quality: we have only two quarters of data. |
| **What's next** | Wave 3 (350 engineers) over the next two quarters. We ask you to approve the wave 3 budget and keep paying for the platform team. |

The board spends eleven minutes on this item. One director asks, "So, is it working?" Sandeep answers: "Delivery is faster, quality dropped and recovered, and year 1 is an investment year. Here is the year-2 forecast and the signs we will report each quarter." The board approves wave 3.

> **Aha!** The "What we are not claiming" row built more trust than any other row. Boards have heard a lot of exaggerated claims about AI. If the person in charge says clearly where the evidence is weak, the board believes the rest.

> **Boundary check:** the one page is a summary, not the evidence. Keep the model, the queries and the survey results ready, because a director or an auditor may ask about any line. And call the year-2 number a forecast, with what it assumes (usage doubles, costs stay flat). Then nobody remembers it as a promise.

> **Mini-challenge:** Sandeep's first version had this line: "Agents saved $4,752,000 of engineering time this year." Where does that number come from, and what is wrong with it?

<details><summary>Answer</summary>

It is 300 engineers × 4.0 net hours × 44 weeks × $90. It uses the **optimistic** net hours, with **no** realisation factor and **no** costs taken away.

It uses the best case, assumes every freed hour delivered something, and ignores the $2.4M spent. The honest version is the range: realised value of $1.2M to $3.6M, against $2.4M of cost.

</details>

### The anti-pattern catalogue

Here are 28 ways that agent rollouts go wrong, grouped by the area they harm. Each has a sign you can see, the usual cause and the fix.

**In plain English:** an anti-pattern is a mistake that looks like a good idea at the time. If it has a name, a team can say "that's mega-PRs again" in a few words. They do not have to discover the problem again in a review after an incident.

**The everyday analogy:** a pilot's list of known dangers. Pilots do not learn about ice on the wings by flying into it. They learn the warning signs on the ground, and a checklist reminds them at the right moment.

But aviation checklists have been tested for decades. Working with agents is only a few years old, so expect this list to change.

#### Operating agents

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **YOLO mode on laptops** (the agent runs without asking) | Agents run any command without asking, on machines that hold production passwords | Someone turned on bypass mode as their own default "because prompts are slow" | Company settings that turn off bypass and auto modes. Bypass only in throwaway sandboxes (safe, isolated machines) ([Chapter 9](#agentic-enterprise)) |
| **One-shot mega-prompts** (one huge request) | "Build the referrals feature" creates 40 files of code that looks right but is poor | No spec, no plan, no checkpoints | Spec first, plan mode, small steps, and a human check after the plan ([Chapter 3](#agentic-requirements)) |
| **Parallel agents without isolation** | Two agents overwrite each other's changes. Random "works on my branch" bugs | Several sessions use the same working copy | A separate Git worktree or container for each agent ([Chapter 5](#agentic-coding)) |
| **Self-healing CI without limits** (the pipeline fixes itself) | A pipeline agent loops for hours, or changes tests until they pass | No limits on turns, budget or scope. The fixing agent can edit the tests | `--max-turns`, `--max-budget-usd`, block edits to test files in the fix job, and bring in a human after N attempts ([Chapter 6](#agentic-testing-review)) |
| **Secrets in context** | Values from `.env` appear in chat records, logs or PR descriptions | The agent can read secret files, and secrets are stored in files at all | Rules that block secret files, managed identity and Key Vault (Azure tools that keep secrets out of files), and secret scanning with push protection |

#### Context and configuration

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **`CLAUDE.md` bloat** (the file grows too big) | A `CLAUDE.md` of 2,000 lines. Agents follow half of it. Rules disagree with each other | Every incident adds a rule, and nothing is ever removed | Keep the main file short. Move detail into path-scoped rules and skills. Remove old rules every quarter ([Chapter 4](#agentic-context)) |
| **Copy-pasted `CLAUDE.md`** | Rules about frameworks the repo does not use | Copied from a blog or another team | Make a draft with `/init`, then edit it to match the real repo |
| **MCP sprawl** (too many MCP servers, which connect the agent to other tools) | 40 MCP servers, tools that do the same thing, slow sessions, unknown owners | Anyone can add a server | An allow-list in company settings, an owner for every server, a review every quarter ([Chapter 11](#agentic-security)) |
| **Auto-updating models in regulated paths** | Behaviour changes overnight with no code change | Deployments are set to "latest" | Fix the deployment version. Upgrade only on purpose, after evals (tests of the agent) pass |
| **No evals** | "Did the new `CLAUDE.md` help?" Nobody knows | Prompts, skills and settings are changed without tests | Golden tasks (standard test tasks) and regression evals (checks that nothing got worse) for context changes ([Chapter 12](#agentic-evals)) |

#### Review and quality

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **Mega-PRs** | PRs of 1,000 lines approved in minutes | No size rule, and agents are happy to write everything at once | Soft limit 400 and hard limit 800 reviewable lines, and stacked PRs |
| **AI reviewing AI with no human** | An agent reviewer approves agent-written code. It is merged and nobody read it | People see review automation as a replacement, not a filter | Agent review filters and adds notes. A human approves T1 and above |
| **Rubber-stamp approvals** | Large PRs approved in under two minutes | Too much review work, and one person doing most of it | Review budgets, rotas, owner groups, and the rubber-stamp signal on the dashboard |
| **"The agent tested it"** | Tests exist, but they check nothing useful | The same agent wrote the tests after the code, so that they would pass | Test-first proof, acceptance criteria linked to tests, mutation testing for T2 |
| **Scaling generation, not verification** (more writing, no more checking) | PR count triples. Review time and change failure rate rise | Money goes into writing code but not into checking it | Pay for the new review design before (or with) the rollout |
| **Auto-merge on weak tests** | A "safe" type of change merges and breaks something | The types are defined loosely, and there are few tests | Narrow T0 definitions based on folders, canary deploys, weekly checks of a sample |

#### Cost and security

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **Budget-less API keys** | A surprise bill after a loop runs all weekend | Keys have no limits, and teams have no quotas | Token quotas at the gateway, `--max-budget-usd` on jobs that run alone, budget alerts |
| **Shadow AI** (unapproved AI use) | People paste code into personal accounts | The approved way is slow or does not exist | A fast paved road and a clear policy. Block what you must, but make the approved way easier |
| **Over-restriction** | So many prompts and refusals that nobody uses the tool | Every risk is treated as the biggest risk | Set controls by blast radius (how much damage could happen). Allow safe, common commands. Review the block list with users |

#### People and organisation

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **Mandate without enablement** (an order with no help) | "Everyone must use AI by quarter 2". Usage jumps, then quality drops | Tool targets with no training, time or context | Volunteer waves, protected learning time, and require results, not tools |
| **Juniors who can't debug** | PRs are fast, but nobody can explain them during an incident | Juniors skip the hard work that builds understanding | "Explain it without the agent" before PRs, working in pairs, debugging practice with agents off |
| **The hero champion** | One keen person answers every question and burns out | The champion role is not official and nobody takes turns | A network with official time, recognition and rotation |
| **Pilot purgatory** (a trial that never ends) | The pilot goes on for ever and nobody decides | No rules for when it ends | Before the pilot starts, define success, failure and the decision date |
| **"The AI wrote it"** | Nobody takes responsibility for a bug in agent-written code | The tool makes it unclear who is responsible | The engineer who commits is always the official author |
| **Tool-of-the-month churn** | A new tool every few weeks, and nothing works well | Chasing new things instead of building context and skill | Choose one set of tools. Test new tools on a fixed schedule with evals |

#### Measurement

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **Metrics theatre** (numbers for show) | "% AI-written" and lines of code on the leaders' dashboard | Activity is easy to count | DORA plus SPACE, plus rework and escaped defects |
| **Individual leaderboards** (ranking tables of people) | Rankings by tokens or PRs. People split PRs to move up | Measuring people instead of the system | Only team-level numbers, with a written usage-data promise |
| **Judging too early** | The programme is cancelled in month 2 because productivity fell | Every new practice is slower at first, while people learn | Expect the drop, measure early signs, and decide on a date agreed before |

> **Try this yourself:** choose five anti-patterns from this list that you have seen in real life. For each one, write down which of the nine review changes, or which chapter's blueprint, would have prevented it. If none would, you have found a gap. Tell your platform team.

> **Boundary check:** the list gives signs, and one sign can have several causes. A rising change failure rate could be mega-PRs, weak tests, or a deploy pipeline problem that has nothing to do with agents. Confirm the cause before you apply a fix. Add your own rows when an incident review finds a new pattern.

**Edge cases and exceptions:**

- **Fixes that work against each other.** More controls (the fix for YOLO mode) can become over-restriction. Set the controls by blast radius.
- **A fix that becomes the next anti-pattern.** Adding a `CLAUDE.md` rule after every incident is how bloat starts. Each new rule should name the old rule it replaces, or a date to review it.

> **Mini-challenge:** in one month, a team's PR count doubles, the median PR shrinks to a dozen lines, and change failure rate rises. Which two anti-patterns are most likely, and what is your first question?

<details><summary>Answer</summary>

**Individual leaderboards** (people split PRs to move up a chart) and the **metrics theatre** that put the chart there. See the leaderboard war story below.

Ask: "Is any number about individual people being shown or discussed?" If yes, remove it first. People stop splitting PRs when nobody is rewarded for it.

</details>

## Small team vs enterprise: the trade-offs

In the small team, one person's review time can be the whole limit. In the bank, many reviewers feel the load.

### SwiftLaunch

> **Sunita:** "So I can't buy speed with more agents?"
>
> **Vikram:** "Not while every change waits for me. At the moment, I'm the slow part."

| | SwiftLaunch (7 engineers) |
|---|---|
| **Challenges** | One person's review time is the whole system. Activity numbers look amazing and mislead the CEO. A junior is learning with agents. No time for a heavy process. |
| **Available solutions** | 1. Share review across three owners with `CODEOWNERS`. 2. A PR size check and risk tiers in GitHub Actions. 3. Auto-merge for docs and tests only. 4. A dashboard with four numbers: lead time, waiting share, rework, change failure rate. 5. A short survey every quarter. |
| **How to choose** | Fix the biggest wait first. If more than half of lead time is waiting for review, share the review work before anything else. Add auto-merge only when you trust the tests. |
| **Advantages** | Cheap and fast. Everyone sees the same four numbers. The hiring decision is based on evidence. |
| **Disadvantages** | With so little data, the numbers jump from week to week, so look at four-week trends. In a team of seven, the same people own many areas. |
| **Hidden costs** | Pooja's and Vivek's review time (it is real work, so plan for it). Rohan learns more slowly because he must explain before he ships. |

### ApexBank

| | ApexBank (about 650 engineers) |
|---|---|
| **Challenges** | Review work is up 300%. The most relied-on reviewers are burning out. A quarter of developers are unhappy about the change. A board that wants ROI. Regulators who want named approvers. |
| **Available solutions** | 1. The new review design with nine parts. 2. A change plan based on ADKAR, with a champions network. 3. DORA plus SPACE plus rework and escaped defects, compared with control teams. 4. An ROI model with ranges. 5. The anti-pattern list as a health check every quarter. |
| **How to choose** | Do the new review design **before** each new wave, not after. Give training its own budget line. Do not rely on goodwill. Report ranges and early signs until year 2. |
| **Advantages** | Review work people can keep doing. Evidence the board believes. Doubters now own quality. |
| **Disadvantages** | More written process (tiers, templates, rotas). Year-1 ROI looks weak. People get tired of surveys if you ask too often. |
| **Hidden costs** | Champions' time (10% of 20 people equals two full-time engineers). Data engineering work to build the metrics. Training owners. Leaders' time to repeat the usage-data promise until people believe it. |

> **How to choose:** find the slowest step between "idea" and "running in production", and put your effort there. Agents make writing code faster. If writing code was not your bottleneck, the extra code will pile up in front of the step that was.

> **Mini-challenge:** a growing company with 60 engineers asks which column to copy. It has one platform engineer, a SOC 2 audit (a security audit) next quarter and review queues of two days on average. What would you take from each?

<details><summary>Answer</summary>

From SwiftLaunch: the dashboard with four numbers, owner groups in `CODEOWNERS` and a simple size check. One platform engineer cannot run ApexBank's full process.

From ApexBank: risk tiers and written proof in the PR template, because the auditor will ask who approved what, and why.

Leave out the board-level ROI model and a big champions network. Three champions and a survey each quarter are enough for 60 people.

</details>

## The Claude + Azure blueprint

These are rules, templates and spreadsheets you can adapt. Each one helps the reviewer or helps you measure.

### 1. SwiftLaunch: `CODEOWNERS`, a ruleset and a PR size check (GitHub)

**In plain English:** three files make GitHub apply the review rules:

- who owns which folders,
- what `main` requires,
- a check that measures the size and risk of every PR.

**The everyday analogy:** key-card areas in an office. Anyone can walk into the kitchen (docs and tests). The server room needs IT's card. The door checks the card, so nobody has to remember the rule.

There are three owners instead of one. Docs and tests have no owner, so they can auto-merge:

```text
# .github/CODEOWNERS  (the last matching pattern wins)
*                          @swiftlaunch/engineers
/apps/web/                 @swiftlaunch/frontend-owners
/apps/api/                 @swiftlaunch/backend-owners
/apps/api/src/payments/    @swiftlaunch/payments-owners
/apps/api/src/auth/        @swiftlaunch/security-owners
/infra/                    @swiftlaunch/platform-owners
/.github/                  @swiftlaunch/platform-owners
/.claude/                  @swiftlaunch/platform-owners
/CLAUDE.md                 @swiftlaunch/platform-owners
# No owners: T0 paths can merge on green checks alone
/docs/
/tests/
```

A ruleset is a set of rules for a branch. This one is for the default branch. It:

- requires a review from the code owner,
- removes approvals when new commits are pushed,
- requires the size check.

It follows the shape of GitHub's rulesets API. Check the current format. Also check that your GitHub plan allows code-owner review when the required approval count is zero.

```bash
gh api -X POST repos/swiftlaunch/platform/rulesets --input - <<'EOF'
{
  "name": "main-protection",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 0,
        "require_code_owner_review": true,
        "dismiss_stale_reviews_on_push": true,
        "require_last_push_approval": true,
        "required_review_thread_resolution": true
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": true,
        "required_status_checks": [ { "context": "size" }, { "context": "test" } ]
      }
    }
  ]
}
EOF
```

`require_last_push_approval` matters more with agents than without them. The person who pushed last cannot be the one who approves. So an engineer cannot push an agent's last change and approve it immediately.

The size and tier check, with auto-merge for T0:

```yaml
# .github/workflows/pr-size-and-tier.yml
name: pr-size-and-tier
on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review, labeled, unlabeled]

permissions:
  contents: write          # needed to enable auto-merge for T0
  pull-requests: write

jobs:
  size:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Measure size and risk tier
        id: measure
        env:
          BASE_REF: ${{ github.base_ref }}
        run: |
          set -euo pipefail
          BASE="origin/${BASE_REF}"
          EXCLUDES=(':(exclude)package-lock.json' ':(exclude)pnpm-lock.yaml'
                    ':(exclude)**/__snapshots__/**' ':(exclude)**/generated/**')
          CHANGED=$(git diff --numstat "$BASE"...HEAD -- . "${EXCLUDES[@]}" \
                    | awk '{ s += $1 + $2 } END { print s + 0 }')
          FILES=$(git diff --name-only "$BASE"...HEAD)
          # Deleted lines in test files: deleting assertions is never T0.
          DELETED_TEST_LINES=$(git diff --numstat "$BASE"...HEAD -- 'tests/**' '**/*.test.ts' \
                    | awk '{ s += $2 } END { print s + 0 }')

          TIER=1
          if ! grep -Evq '^(docs/|tests/|.*\.md$|.*\.test\.ts$)' <<< "$FILES" \
             && [ "$DELETED_TEST_LINES" -lt 20 ]; then TIER=0; fi
          if grep -Eq '^(apps/api/src/(payments|auth)/|infra/|\.github/workflows/)' <<< "$FILES"; then TIER=2; fi

          echo "changed=$CHANGED" >> "$GITHUB_OUTPUT"
          echo "tier=$TIER" >> "$GITHUB_OUTPUT"
          echo "Reviewable lines: $CHANGED. Risk tier: T$TIER."

      - name: Enforce the size limit
        env:
          CHANGED: ${{ steps.measure.outputs.changed }}
          EXCEPTION: ${{ contains(github.event.pull_request.labels.*.name, 'size-exception') }}
        run: |
          if [ "$CHANGED" -gt 800 ] && [ "$EXCEPTION" != "true" ]; then
            echo "::error::$CHANGED reviewable lines (limit 800). Split into stacked PRs, or add the size-exception label and explain why."
            exit 1
          fi
          if [ "$CHANGED" -gt 400 ]; then
            echo "::warning::$CHANGED reviewable lines. Over 400, reviews get shallow. Consider splitting."
          fi

      - name: Label size and tier
        uses: actions/github-script@v7
        env:
          CHANGED: ${{ steps.measure.outputs.changed }}
          TIER: ${{ steps.measure.outputs.tier }}
        with:
          script: |
            const n = Number(process.env.CHANGED);
            const size = n <= 100 ? 'size/S' : n <= 400 ? 'size/M' : n <= 800 ? 'size/L' : 'size/XL';
            await github.rest.issues.addLabels({
              ...context.repo,
              issue_number: context.issue.number,
              labels: [size, `tier/T${process.env.TIER}`],
            });

      - name: Auto-merge T0 once every required check passes
        if: steps.measure.outputs.tier == '0' && github.event.pull_request.draft == false
        env:
          GH_TOKEN: ${{ github.token }}
          PR_URL: ${{ github.event.pull_request.html_url }}
        run: gh pr merge --auto --squash "$PR_URL"
```

Turn on "Allow auto-merge" in the repo settings, or the last step will not work. GitHub merges only when every required check and rule passes. So auto-merge never skips a check. It only saves a human from clicking the button.

> **Boundary check:** in `CODEOWNERS`, the **last** matching line wins. So a general line near the bottom replaces a careful line above it, without any warning. Under this ruleset, folders with no owner need zero approvals. That is correct for T0. But any folder you forget to give an owner becomes T0 by mistake.

**Edge cases and exceptions:**

- **Binary files and renames.** `git diff --numstat` prints `-` for binary files (files that are not text), and `awk` counts that as zero. A rename with no other change counts as no lines. So a PR that replaces a large binary file looks empty. Report binary changes that are not on an allowed list.
- **Auto-merge stays on.** Suppose a PR already has auto-merge on, and the agent then pushes an `apps/api/` change to it. Auto-merge usually stays on. The code-owner rule protects you. The new folder needs an owner's approval before GitHub will merge.

> **Mini-challenge:** an agent opens a PR that deletes 30 assertions from `tests/refund.test.ts` and changes nothing else. Can it reach `main` without a human reading it?

<details><summary>Answer</summary>

Yes, with one careless click.

- The tier check counts 30 deleted test lines. The limit is under 20, so the PR stays T1 and auto-merge is not turned on.
- But `/tests/` has no owner, and the ruleset requires zero approvals.
- So once the checks pass, anyone with write access can merge it without reviewing it.

Close this gap with an automatic check, not with a habit. Add a required check that fails when 20 or more test lines are deleted, until a code owner adds a reviewed label. Or give `/tests/` an owner, and accept that PRs that only change tests then need one approval.

</details>

### 2. ApexBank: branch policies and PR checks (Azure Repos and Azure Pipelines)

Azure Repos has no `CODEOWNERS` file. Required-reviewer policies with path filters do the same job.

**The everyday analogy:** a bank vault that needs two people. One person cannot open it alone, and the second key belongs to a different team. The branch policy is the vault door. It does not matter how trusted the first person is.

```bash
ORG=https://dev.azure.com/apexbank
PROJECT=payments
REPO_ID=$(az repos show --org "$ORG" -p "$PROJECT" -r settlement-service --query id -o tsv)
COMMON=(--org "$ORG" -p "$PROJECT" --repository-id "$REPO_ID" --branch main --blocking true --enabled true)

# Every PR: one human approval; the author's vote doesn't count; new pushes reset votes.
az repos policy approver-count create "${COMMON[@]}" \
  --minimum-approver-count 1 --creator-vote-counts false \
  --allow-downvotes false --reset-on-source-push true

# The team's review rota is added to every PR automatically (non-blocking).
az repos policy required-reviewer create --org "$ORG" -p "$PROJECT" --repository-id "$REPO_ID" \
  --branch main --blocking false --enabled true \
  --required-reviewer-ids "payments-review-rota@apexbank.example" \
  --message "Today's rota reviewer picks this up."

# T2: money-moving paths need a Settlement owner (a group of five, never one person).
az repos policy required-reviewer create "${COMMON[@]}" \
  --path-filter "/src/Settlement/*;/src/InterestAccrual/*;/src/Shared/Money/*" \
  --required-reviewer-ids "settlement-owners@apexbank.example" \
  --message "Money-moving code: a Settlement owner must approve."

# T3: schema and regulatory paths need their owners too. The CAB happens at the release gate.
az repos policy required-reviewer create "${COMMON[@]}" \
  --path-filter "/db/migrations/*;/src/Regulatory/*" \
  --required-reviewer-ids "regulatory-change-owners@apexbank.example" \
  --message "Regulatory or schema change: T3 owners must approve before the CAB."

# Size, tier, evidence and WIP checks must pass.
az repos policy build create "${COMMON[@]}" \
  --build-definition-id "$PR_CHECKS_PIPELINE_ID" --display-name "PR size, tier and evidence" \
  --queue-on-source-update-only true --manual-queue-only false --valid-duration 720

# Every review comment must be resolved before merge.
az repos policy comment-required create "${COMMON[@]}"
```

Check how your organisation refers to Entra groups (groups in Microsoft's identity service) in `--required-reviewer-ids`.

One more detail about Azure Repos. The rule for the number of approvers applies to the whole branch. So on Azure Repos, "T0 auto-merge" means **auto-complete**:

- The pipeline sets the PR to complete by itself.
- The reviewer on the rota gives one click to confirm that it really is T0.
- Repos that contain only docs can run with no person at all.

Check whether newer policy options let you set approval counts per folder.

The PR-checks pipeline that the build policy runs:

```yaml
# pipelines/pr-checks.yml: build validation for every PR to main
trigger: none
pool: apex-linux-selfhosted          # self-hosted agents with no internet egress

variables:
  SOFT_LIMIT: 400
  HARD_LIMIT: 800
  WIP_LIMIT: 3

steps:
  - checkout: self
    fetchDepth: 0

  - bash: |
      set -euo pipefail
      TARGET_BRANCH="${SYSTEM_PULLREQUEST_TARGETBRANCH#refs/heads/}"
      git fetch --quiet origin "$TARGET_BRANCH"
      BASE="origin/$TARGET_BRANCH"

      CHANGED=$(git diff --numstat "$BASE"...HEAD -- . \
        ':(exclude)**/packages.lock.json' ':(exclude)**/*.Designer.cs' \
        ':(exclude)**/Migrations/*Snapshot.cs' ':(exclude)**/generated/**' \
        | awk '{ s += $1 + $2 } END { print s + 0 }')
      FILES=$(git diff --name-only "$BASE"...HEAD)
      DELETED_TEST_LINES=$(git diff --numstat "$BASE"...HEAD -- 'tests/**' \
        | awk '{ s += $2 } END { print s + 0 }')

      TIER=1
      if ! grep -Evq '^(docs/|tests/|.*\.md$)' <<< "$FILES" && [ "$DELETED_TEST_LINES" -lt 20 ]; then TIER=0; fi
      if grep -Eq '^src/(Settlement|InterestAccrual|Shared/Money|Auth|CustomerData)/' <<< "$FILES"; then TIER=2; fi
      if grep -Eq '^(src/Regulatory/|db/migrations/)' <<< "$FILES"; then TIER=3; fi

      echo "Reviewable lines: $CHANGED. Risk tier: T$TIER."
      echo "##vso[task.setvariable variable=riskTier;isOutput=true]$TIER"

      if [ "$CHANGED" -gt "$HARD_LIMIT" ]; then
        echo "##vso[task.logissue type=error]$CHANGED reviewable lines (limit $HARD_LIMIT). Split into stacked PRs or request a size exception."
        exit 1
      elif [ "$CHANGED" -gt "$SOFT_LIMIT" ]; then
        echo "##vso[task.logissue type=warning]$CHANGED reviewable lines. Over $SOFT_LIMIT, reviews get shallow."
      fi
    name: measure
    displayName: PR size and risk tier
    env:
      SYSTEM_PULLREQUEST_TARGETBRANCH: $(System.PullRequest.TargetBranch)

  - bash: |
      set -euo pipefail
      az devops configure --defaults organization="$ORG_URL" project="$PROJECT_NAME"
      DESC=$(az repos pr show --id "$PR_ID" --query description -o tsv)
      AUTHOR=$(az repos pr show --id "$PR_ID" --query createdBy.uniqueName -o tsv)

      # Evidence: exactly one AI-disclosure option ticked.
      TICKED=$(sed -n '/^## AI disclosure/,/^## Evidence/p' <<< "$DESC" | grep -c '^- \[x\]' || true)
      if [ "$TICKED" -ne 1 ]; then
        echo "##vso[task.logissue type=error]Tick exactly one option in the AI disclosure section of the PR template."
        exit 1
      fi

      # WIP: warn when the author has too many PRs waiting.
      OPEN=$(az repos pr list --creator "$AUTHOR" --status active --query "length(@)" -o tsv)
      if [ "$OPEN" -gt "$WIP_LIMIT" ]; then
        echo "##vso[task.logissue type=warning]$AUTHOR has $OPEN active PRs (team limit $WIP_LIMIT). Help land one before opening more."
      fi

      # T0: set the PR to complete itself once policies pass.
      if [ "$RISK_TIER" = "0" ]; then
        az repos pr update --id "$PR_ID" --auto-complete true --squash true --delete-source-branch true > /dev/null
      fi
    displayName: Evidence, WIP and T0 auto-complete
    env:
      AZURE_DEVOPS_EXT_PAT: $(System.AccessToken)
      ORG_URL: $(System.CollectionUri)
      PROJECT_NAME: $(System.TeamProject)
      PR_ID: $(System.PullRequest.PullRequestId)
      RISK_TIER: $(measure.riskTier)
```

The self-hosted agents (your own build machines) need the Azure CLI with the `azure-devops` extension already installed in their image. They cannot download it while running. The build service identity needs permission to update PRs, and it still cannot **approve** one.

> **Boundary check:** branch policies protect only the branches where you set them. A hotfix branch without them is an unprotected way in. They also cannot tell a careful approval from a rubber stamp. That is what the review-load numbers are for.

**Edge cases and exceptions:**

- **Moved folders are no longer covered.** Path filters are exact text patterns. If you move `/src/Settlement` under `/src/Payments/`, the T2 policy stops applying and nothing tells you. Run the policy script again in the same PR that moves the code.
- **Automation that votes.** If the agent review job runs as an identity that is allowed to vote, its approval could count towards the minimum. Let automation write comments, never approve. Also leave it out of the review-load queries.

### 3. The pre-review subagent and the PR rules in `CLAUDE.md`

**In plain English:** there are two parts. First, rules that every agent reads before it opens a PR. Second, a reviewer agent that can only read. It checks the branch against its spec and writes a report for the human.

**The everyday analogy:** the second pilot walks around the plane before a flight. She checks tyres and fuel caps, so the captain can focus on decisions that only a captain makes. The captain still signs the log.

The rules every agent follows, in the managed `CLAUDE.md`:

```markdown
## Pull requests (every repo)
- Keep each PR under 400 reviewable lines. If a change will be bigger, stop and propose a stack of smaller PRs first.
- Link the work item (AB#1234) and the spec. Map every acceptance criterion to a test.
- For bug fixes, write the failing test first and commit it before the fix.
- Before marking a PR ready, run the tests, the linters and the pre-reviewer subagent, and paste its report as a PR comment.
- Never delete or weaken an assertion without saying so in the PR description.
- Call out any change to rounding, time zones, currency handling or retry behaviour in the PR description, even a one-line change.
- Fill in the AI disclosure section honestly. The engineer who opens the PR is its author of record.
- Don't open a new PR while you have three waiting for review. Help land one instead.
```

The pre-reviewer, shared through the company's private plugin marketplace:

```markdown
---
name: pre-reviewer
description: Reviews the current branch against its linked spec and ApexBank's review checklist before a PR leaves draft. Use before marking any PR ready for review.
tools: Read, Grep, Glob, Bash
disallowedTools: Edit, Write
model: opus
maxTurns: 30
---
You are ApexBank's pre-reviewer. You never edit code. You report.

1. Run `git diff --stat origin/main...HEAD`, then read the full diff.
2. Find the work item linked in the branch name or latest commit (AB#1234) and read its acceptance criteria.
3. For each acceptance criterion, name the test that proves it, or write "missing".
4. If anything changed under Settlement, InterestAccrual, Shared/Money, Auth, CustomerData, Regulatory or db/migrations, list every behavioural change there, line by line. Pay special attention to rounding modes, time zones, currency, null handling and retries.
5. Flag: more than 400 reviewable lines, new dependencies, deleted or weakened tests, catch-all exception handlers, logging of customer data, TODOs.
6. Write a Markdown report with three headings: Must fix, Should fix, Reviewer guide (where a human should look first, and why).
```

Step 4 exists because of the rounding incident. It would not replace Deepak's judgement. It would have put the one important line at the top of his screen.

> **Boundary check:** the pre-reviewer is a filter, not a final decision. It can miss the same things as the agent that wrote the code. A report with no problems proves nothing. It must never approve. "No Must fix items" never means you may read a T2 change quickly.

**Edge cases and exceptions:**

- **The prompt says read-only, but a tool can still write.** `disallowedTools` removes Edit and Write, but `Bash` can still change files (`sed -i`, `git checkout`). Add permission rules that allow only read commands such as `git diff` and `git log`, or run it where the files cannot be changed.
- **Turn limits on very large changes.** With a limit of 30 turns, a very large diff may not be read completely. Tell the agent to write "partial review" at the top when it runs out. Then a missing comment never looks like approval.

### 4. A PR template with AI disclosure and evidence

**In plain English:** the template asks the author to do the reviewer's first twenty minutes of work. The author writes:

- what changed, in their own words,
- the risk tier,
- how much an agent wrote,
- the proof,
- where to look first.

It is like a nurse who passes on work to the next shift: "bed 4, new insulin dose, check her sugar at 2 a.m." This points attention to the risk.

Put it at `.azuredevops/pull_request_template.md` in Azure Repos, or `.github/pull_request_template.md` on GitHub.

```markdown
## What and why
Work item and spec: AB#
In your own words (not the agent's): what changes, and why?

## Risk tier
- [ ] T0 docs, tests (no deleted assertions) or approved dependency patch
- [ ] T1 normal change
- [ ] T2 money, auth, cryptography or customer data
- [ ] T3 regulatory logic or schema change (goes to the CAB)

## AI disclosure
- [ ] No AI assistance
- [ ] AI-assisted: I designed the approach; an agent wrote some of the code
- [ ] Agent-authored: an agent wrote most of the code; I have read every line
Tool and model (for example, Claude Code with Sonnet 5.5):
Session ID (optional):
What I checked by hand:

## Evidence
- [ ] A test that failed before this change and passes after:
- [ ] Each acceptance criterion and the test that proves it:
- [ ] Pre-reviewer report posted, and every "Must fix" resolved or explained
- [ ] Coverage of changed lines:
- [ ] Screenshots or logs for behaviour changes:

## Reviewer guide
Start here (the file or function that matters most):
Safe to skim (generated code, renames, fixtures):
The question I most want a human to answer:
```

The "Reviewer guide" section is the cheapest way to make review faster. The author (with help from the agent) knows where the risk is. Saying this at the start saves the reviewer twenty minutes of searching.

> **Enterprise tip:** use the disclosure to **group** PRs, never to score people. Use it to compare rework and change failure rates for three groups: PRs written by an agent, PRs made with AI help, and PRs made without AI. Never put "share of agent-written PRs" on a dashboard as a target.

> **Boundary check:** a template cannot make anyone honest. An agent can fill in "in your own words" as easily as it writes code. The value is that a false statement becomes something a person did on purpose, and reviewers can check some of them.

### 5. Review-load metrics

**In plain English:** four queries turn PR events into signs of system health:

- whether a few people do most of the reviews,
- how long PRs wait,
- how often big PRs are approved suspiciously fast,
- how PR size is changing.

Think of the waiting-time screen in an emergency department. It judges no doctor. It shows the shift manager where patients are waiting. Deepak wants to be sure about that:

> **Deepak:** "So now there's a chart of how fast I approve?"
>
> **Manoj:** "There's a chart of how full your team's queue is. If big PRs go through in two minutes, we take work away. Nobody gets a score."

First, here is where each team's review data comes from:

```mermaid
flowchart LR
  subgraph apex["ApexBank"]
    ado["Azure DevOps<br/>PR and vote events"] -->|"service hooks"| fn["Azure Functions<br/>a small ingestion function"]
    fn -->|"Logs Ingestion API"| la["Log Analytics<br/>two custom tables"]
    la --> kql["KQL queries<br/>load, first review, fast approvals"]
  end
  subgraph swift["SwiftLaunch"]
    gh["GitHub API<br/>PRs, reviews, changed files"] -->|"nightly job"| pg["PostgreSQL<br/>pr, pr_review, pr_file"]
    pg --> sql["SQL queries<br/>load, waiting share, rework"]
  end
```

**ApexBank (KQL, the Azure log query language).** Azure DevOps service hooks (automatic notifications) send PR and vote events to a small Azure Function. The function writes them to two custom tables in Log Analytics through the Logs Ingestion API. ApexBank chose the table and column names.

```kusto
// 1. Review load per team per week, and how concentrated it is.
let weekly = AdoPrVotes_CL
    | where VotedTime > ago(56d)
    | summarize Reviews = dcount(PrId) by Team, Reviewer, Week = startofweek(VotedTime);
weekly
| sort by Team asc, Week asc, Reviews desc
| extend Rank = row_number(1, prev(Team) != Team or prev(Week) != Week)
| summarize Total = sum(Reviews), Top3 = sumif(Reviews, Rank <= 3),
            Busiest = max(Reviews), Reviewers = dcount(Reviewer) by Team, Week
| extend Top3SharePct = round(100.0 * Top3 / Total, 1)
| order by Team asc, Week desc
```

```kusto
// 2. Time to first review, by risk tier.
AdoPullRequests_CL
| where PublishedTime > ago(28d)
| join kind=leftouter (
    AdoPrVotes_CL | summarize FirstVote = min(VotedTime) by PrId
  ) on PrId
| extend HoursToFirstReview = datetime_diff('minute', FirstVote, PublishedTime) / 60.0
| summarize Prs = count(),
            P50Hours = percentile(HoursToFirstReview, 50),
            P90Hours = percentile(HoursToFirstReview, 90) by Team, RiskTier
| order by Team asc, RiskTier asc
```

```kusto
// 3. Rubber-stamp signal, per team: large non-T0 PRs approved within two minutes of opening.
// A lower bound: it misses quick approvals of PRs that had waited. Never report it per person.
AdoPrVotes_CL
| where VotedTime > ago(28d) and Vote startswith "approved"
| join kind=inner (
    AdoPullRequests_CL | project PrId, Team, PublishedTime, ChangedLines, RiskTier
  ) on PrId
| where ChangedLines > 200 and RiskTier != 0
| extend SecondsToApprove = datetime_diff('second', VotedTime, PublishedTime)
| summarize LargeApprovals = count(), UnderTwoMinutes = countif(SecondsToApprove < 120) by Team
| extend RubberStampPct = round(100.0 * UnderTwoMinutes / LargeApprovals, 1)
| order by RubberStampPct desc
```

```kusto
// 4. PR size trend, segmented by disclosure (a segment, not a target).
AdoPullRequests_CL
| where CreatedTime > ago(90d)
| summarize Prs = count(),
            MedianLines = percentile(ChangedLines, 50),
            P90Lines = percentile(ChangedLines, 90) by Week = startofweek(CreatedTime), AiDisclosure
| order by Week asc
```

**SwiftLaunch (SQL on its PostgreSQL).** A job runs every night. It copies PRs, reviews and changed files from the GitHub API into three tables: `pr`, `pr_review` and `pr_file`.

```sql
-- 1. Weekly review load and waiting time per reviewer.
SELECT date_trunc('week', r.submitted_at) AS week,
       r.reviewer,
       count(*) AS reviews,
       sum(p.additions + p.deletions) AS lines_reviewed,
       percentile_cont(0.5) WITHIN GROUP (
         ORDER BY extract(epoch FROM (r.submitted_at - p.ready_at)) / 3600
       ) AS median_wait_hours
FROM pr_review r
JOIN pr p ON p.id = r.pr_id
WHERE r.submitted_at > now() - interval '8 weeks'
GROUP BY 1, 2
ORDER BY 1 DESC, reviews DESC;

-- 2. Share of lead time spent waiting for the first review.
WITH first_review AS (
  SELECT pr_id, min(submitted_at) AS first_at FROM pr_review GROUP BY pr_id
)
SELECT round(100.0 * avg(extract(epoch FROM (f.first_at - p.ready_at)))
                   / nullif(avg(extract(epoch FROM (p.merged_at - p.created_at))), 0), 1)
       AS pct_of_lead_time_waiting
FROM pr p
JOIN first_review f ON f.pr_id = p.id
WHERE p.merged_at > now() - interval '28 days';

-- 3. Rework rate: merged PRs whose files were changed again by a fix within 21 days.
WITH merged AS (
  SELECT p.id, p.merged_at, f.path
  FROM pr p JOIN pr_file f ON f.pr_id = p.id
  WHERE p.merged_at > now() - interval '90 days'
),
reworked AS (
  SELECT DISTINCT m.id
  FROM merged m
  JOIN pr p2 ON p2.merged_at > m.merged_at
            AND p2.merged_at <= m.merged_at + interval '21 days'
  JOIN pr_file f2 ON f2.pr_id = p2.id AND f2.path = m.path
  WHERE p2.title ILIKE 'fix%' OR 'bug' = ANY (p2.labels)
)
SELECT round(100.0 * (SELECT count(*) FROM reworked)
             / nullif((SELECT count(DISTINCT id) FROM merged), 0), 1) AS rework_pct;
```

**Reading query 1 for one team-week (example numbers).**

- Six Settlement reviewers did 22, 15, 9, 4, 3 and 2 reviews.
- That is 55 in total, and the top three did 46.
- So `Top3SharePct` is 83.6. In practice, the team depends on a few people.

After rotas and owner groups, the same 55 reviews might split 14, 12, 10, 9, 6 and 4. The top three then do 36, a share of 65.5, and nobody burns out.

> **Boundary check:** these signals measure time and amount. They never measure review quality, and they must never judge individual people. The rubber-stamp query finds at least this many, and the real number may be higher. `dcount()` in KQL is an estimate (very close at these sizes; check the docs for its accuracy levels).

**Edge cases and exceptions:**

- **PRs with no review disappear from query 2.** The query uses a left-outer join, so PRs with no vote yet have an empty `FirstVote`. Percentiles ignore empty values. So the longest waits are left out, and the p90 (90% wait less than this) looks better than the truth. Use `coalesce(FirstVote, now())` to count them as still waiting.
- **Votes are reset when new code is pushed.** One reviewer may approve the same PR three times. Query 1 handles this with `dcount(PrId)`. A plain `count()` would count it three times.

### 6. A developer-experience survey template

**In plain English:** a short survey, repeated often, is the only early warning for the Satisfaction and well-being part of SPACE. It is like a regular blood-pressure check. One reading says little. The trend says a lot.

Run it every quarter, anonymously, with the same questions every time, so that trends mean something. Use a five-point scale from "strongly disagree" to "strongly agree", unless the question says something else.

| # | Statement | SPACE dimension |
|---|---|---|
| 1 | I feel positive about how AI agents are changing my work. | Satisfaction and well-being |
| 2 | My workload over the last month was sustainable. | Satisfaction and well-being |
| 3 | I worry that agent usage data could be used to judge me unfairly. | Satisfaction and well-being |
| 4 | Changes my team ships with agents are as reliable as the ones we write ourselves. | Performance |
| 5 | I trust the code that reaches production from my team. | Performance |
| 6 | In a typical week, how many hours do agents save you? (0, 1 to 2, 3 to 5, 6 to 10, more than 10) | Activity, for context only |
| 7 | In a typical week, how many hours do you spend reviewing or fixing agent output? (same scale) | Activity, for context only |
| 8 | I usually get a useful review within one working day. | Communication and collaboration |
| 9 | I know who to ask when an agent goes wrong. | Communication and collaboration |
| 10 | I can stay focused on one task for long periods. | Efficiency and flow |
| 11 | Waiting for reviews or builds blocks me less than last quarter. | Efficiency and flow |
| 12 | I could debug the code my agent wrote without the agent's help. | Skills (an addition to SPACE) |
| 13 | I have enough time to learn these tools properly. | Skills |
| 14 | The one thing that would make agents more useful here is... (free text) | All |
| 15 | The one thing we should stop doing is... (free text) | All |

The rules that help people answer honestly:

- Report only groups of five or more people.
- Publish the results within two weeks, including the bad ones.
- Choose the top three problems and say what you will do about each.
- Never add a question if you are not ready to act on the answer.

> **Boundary check:** surveys measure what people feel, not real time. So use questions 6 and 7 only as background next to usage data. Never use them alone as the ROI input. For question 3, "agree" is bad news, so reverse its scale before you take the average.

### 7. The ROI spreadsheet layout

One sheet, four blocks, three columns for the three cases. Every input has an owner and a source, so anyone can question it. Sandeep does it at once:

> **Sandeep:** "Five hours saved per week. Who says that?"
>
> **You:** "The engineers, and people guess too high. That's why three sources stand next to it."
>
> **Seema:** "And the model cost is mine. That one I can show you on the bill."

| Row | Item | Formula or source | Conservative | Expected | Optimistic |
|---|---|---|---|---|---|
| I1 | Engineers in scope | Input (HR) | 300 | 300 | 300 |
| I2 | Fully loaded cost per hour | Input (Finance) | $90 | $90 | $90 |
| I3 | Working weeks per year | Input (HR) | 44 | 44 | 44 |
| I4 | Model cost per engineer per month | Showback (Seema) | $110 | $110 | $110 |
| C1 | Model usage | `=I1*I4*12` | $396,000 | $396,000 | $396,000 |
| C2 | Platform team | Input (Manoj) | $1,200,000 | $1,200,000 | $1,200,000 |
| C3 | Infrastructure | Cost Management | $180,000 | $180,000 | $180,000 |
| C4 | Enablement | Training plus champions time | $576,000 | $576,000 | $576,000 |
| C5 | Legal and model-risk review | Input (Rekha) | $80,000 | $80,000 | $80,000 |
| C6 | **Total cost** | `=SUM(C1:C5)` | $2,432,000 | $2,432,000 | $2,432,000 |
| B1 | Total hours saved per engineer per week | Time sample, survey, usage data | 4.0 | 5.0 | 5.5 |
| B2 | Extra review hours per engineer per week | Review-load query | 1.4 | 1.2 | 1.0 |
| B3 | Rework hours per engineer per week | Rework query times average fix time | 0.6 | 0.8 | 0.5 |
| B4 | Net hours | `=B1-B2-B3` | 2.0 | 3.0 | 4.0 |
| B5 | Realisation factor | Planned work delivered compared with the plan | 50% | 60% | 75% |
| B6 | Realised value | `=I1*B4*I3*I2*B5` | $1,188,000 | $2,138,400 | $3,564,000 |
| B7 | Quality adjustment | Change in failed changes times cost per failure | minus $160,000 | $0 | $80,000 |
| R1 | Net benefit | `=B6+B7-C6` | minus $1,404,000 | minus $293,600 | $1,212,000 |
| R2 | ROI | `=R1/C6` | minus 58% | minus 12% | 50% |
| R3 | Run cost per merged PR | `=(C1+C3)/merged PRs` (82,800 a year) | $6.96 | $6.96 | $6.96 |
| R4 | Value of one net hour per week | `=I1*1*I3*I2*B5` | $594,000 | $712,800 | $891,000 |

All figures are examples. Row R4 is the one to show leaders. It says how much each hour of extra review or rework costs, in money they understand.

> **Boundary check:** a spreadsheet makes guesses look exact. So keep the three case columns: the range is the honest answer. Be careful with R3 in particular. It divides running cost by merged PRs. When the new design makes PRs smaller and more frequent, cost per PR falls, even though nothing became cheaper. Read it next to the median PR size.

### 8. A 90-day change plan for ApexBank

**In plain English:** the plan does three things. It builds trust first. It gets the review system ready before more work arrives. It bases the board update on twelve weeks of evidence. It is like a wedding planner who books the food before sending the invitations.

| Weeks | Workstream | Actions | Owner | Done when |
|---|---|---|---|---|
| 1 to 2 | Baseline and trust | Measure DORA, review load and rework now, as the starting point (baseline). Run the survey. Publish the signed usage-data promise. Remove "% AI-written" from every dashboard. | You and Manoj | Starting numbers published. Promise signed by Sandeep, Shweta and HR |
| 1 to 2 | Champions | Name 20 champions (10% of their time, written in their goals). Start two office-hour times a week. | Karan | Every wave team has a named champion |
| 3 to 4 | Review redesign v1 | Size check that only warns. Risk tiers and folder policies. Review rotas. PR template. Owner groups replace single owners. | Deepak and Manoj | Every wave repo has tiers and a rota |
| 3 to 4 | Agent self-checks | Release the pre-reviewer subagent and the PR rules through the private marketplace and the managed `CLAUDE.md`. | Manoj | A pre-review report on 80% of new PRs |
| 5 to 6 | Enforcement | The size check blocks at 800 lines. T0 auto-complete in five pilot repos. First demo day, with one failure story. | Deepak and Karan | Median PR size under 300 lines |
| 7 to 8 | Listen and fix | Short survey (five questions). Fix the three biggest problems. Require the spec first for T2. | You | The three fixes are released and announced |
| 9 to 10 | Next wave | Volunteer wave 3 teams start on the paved road, after their repos get tiers and rotas. Change the first champions. | Manoj and Karan | Wave 3 teams have a first merged agent PR |
| 11 to 12 | Readout | ROI model v1 with ranges. Board update. Decide on wave 4 and the list of remaining review work. | You, Seema and Sandeep | Board update given, and the wave 4 decision written down |

Here is the same plan on a calendar, so you can see the work that runs at the same time:

```mermaid
gantt
  title ApexBank's 90-day change plan
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Trust and people
  Baselines, survey and telemetry promise :b1, 2027-01-04, 14d
  Name 20 champions, start office hours :b2, 2027-01-04, 14d
  section Review system
  Review redesign v1, tiers and rotas :r1, after b1, 14d
  Pre-reviewer and PR rules shipped :r2, after b1, 14d
  Size block at 800 lines, T0 auto-complete, demo day :r3, after r1, 14d
  section Listen and scale
  Pulse survey and top three fixes :l1, after r3, 14d
  Wave 3 onboards, champions rotate :l2, after l1, 14d
  ROI model v1 and board update :l3, after l2, 14d
```

And the 30-day version for SwiftLaunch:

| Week | Action | Owner |
|---|---|---|
| 1 | `CODEOWNERS` with three owners. Sunita's dashboard is replaced with the four numbers | Vikram and Ritu |
| 2 | Size check and tiers in GitHub Actions. The PR template. The "explain it without the agent" rule for Rohan's first six months | Ritu and Vivek |
| 3 | Three-line specs with acceptance criteria before any agent work. Auto-merge for docs and tests | Sunita and Pooja |
| 4 | First survey. Measure the four numbers again. Decide what the new hire's job is | Vikram |

> **Boundary check:** the plan assumes no major incident or change freeze (a period with no releases) happens in the twelve weeks. If one does, delay the next wave, never the new review design. Adding teams to a review system that is not ready is exactly how week 5 happened.

### Guardrails checklist

Fifteen boxes. Deepak has only one wish: the first box comes before the next wave, not after it.

- [ ] Review capacity is planned **before** each rollout wave, not after the queue has grown out of control.
- [ ] PR size limits: a warning at 400 reviewable lines and a block at 800, with a labelled way to make exceptions.
- [ ] Risk tiers by folder, with owner **groups** of at least three people, never a single owner.
- [ ] Every PR at T1 and above links a spec and links acceptance criteria to tests.
- [ ] Agents run self-checks and a pre-review before a PR leaves draft.
- [ ] Auto-merge only for narrowly defined T0 changes, with weekly checks of a sample.
- [ ] WIP limits and review rotas are in place, and review time is protected on calendars.
- [ ] Review load, time to first review and the rubber-stamp signal are on a team dashboard.
- [ ] The usage-data promise is written, signed and repeated. No ranking tables of individuals.
- [ ] DORA, SPACE, rework and escaped defects are measured, with control groups where possible.
- [ ] No "% AI-written" or lines-of-code number on any leadership dashboard.
- [ ] The ROI model shows ranges, sources and the rule against counting twice.
- [ ] Champions have official time, recognition and rotation.
- [ ] Juniors explain their changes without the agent before they open a PR.
- [ ] The anti-pattern list is used as a health check every quarter.

## War stories

Three teams meant well. One put up a screen, one let a small clean-up pass, and one had somebody who always helped.

> [!WARNING]
> Don't rank people by how many AI-assisted pull requests they open. People will chase the number instead of the result.

> **Production war story: the leaderboard.** A mid-size software company (this pattern is seen in many places) wanted to celebrate adoption. It put "AI-assisted PRs per engineer" on a screen in the team room. Within a month, PR count rose 2.5 times and the median PR shrank to a dozen lines. Related changes were split into PRs that were deployed separately. So half-finished features reached production, and change failure rate rose. The ranking table was removed in week 6. **Lesson:** people will push up any number you show. Show results for teams, never activity for individuals.

> **Production war story: the "test cleanup" that wasn't T0.** In month 7, SwiftLaunch's agent opened a PR titled "Remove redundant assertions in refund tests". (Redundant means not needed.) It changed only test files. So the first version of the tier check called it T0 and merged it automatically. Three weeks later, a change to the rounding of partial refunds was released with all tests passing. The assertion that would have caught it was one of the 30 "redundant" ones. Vivek found the problem from a customer email. **Lesson:** deleting assertions changes your safety net. It is not a small test-only job. That is why the tier check above counts deleted test lines, and why the `CLAUDE.md` rules say to report tests that were made weaker.

> **Production war story: the hero champion.** During ApexBank's pilot, one payments developer became everyone's unofficial help desk for the agent. Questions arrived in chat at all hours. Nobody counted the time, and their own work fell behind. By the end of the pilot, they had stopped answering without saying anything, and two teams stopped using the tool overnight. **Lesson:** champions are a **network** with official time, credit in performance reviews and rotation. They are not one person.

## Interview corner

These questions test how you lead a change, not only how you set up a tool. Include people and measures in your answer.

**1. PR volume tripled after an agent rollout and your best reviewers are burning out. What do you do?**
Treat review as the bottleneck.

- Require smaller PRs.
- Make agents run self-checks and a pre-review.
- Set review by risk tier, with owner groups instead of single owners.
- Require links to the spec, so reviewers check the purpose.
- Auto-merge only narrow, low-risk types of change that have strong tests.
- Add WIP limits and rotas, and measure review load.

More rollout questions are in [Tier 2](#agentic-interview-tier2).

**2. How would you measure the ROI of agentic development?**
Count all costs, not just tokens: include the platform team, training and review time. Measure total time saved, subtract extra review and rework, and apply a realisation factor for time that really becomes delivered work. Track DORA and SPACE, plus rework and escaped defects. Compare with control teams and give a range. See [Tier 3](#agentic-interview-tier3) for the board-level version.

**3. Why is "% of code written by AI" a bad metric?**
It measures activity, not value. It says nothing about whether the code was correct, kept or useful. It rewards writing more code, and it is very easy to cheat. If you use it at all, use it only to group changes, so you can compare the quality of agent-written changes with other changes.

**4. A team of senior engineers refuses to use agents. How do you handle it?**
Find out which kind of resistance it is: fear, pride in their skill, a bad first experience or too much work. Do not force them. Give them ownership of the things they care about (review standards, `CLAUDE.md`, skills and evals). Fix the context that caused the bad experience. Let volunteer teams show their results. Doubters often become the best owners of quality.

**5. When is auto-merging agent-authored PRs acceptable?**
Only for narrow, low-risk types defined by folder: docs, added tests that delete no assertions, and patch updates from an approved source. You also need strong required checks, a canary deployment and a regular check of a sample afterwards. Never for money, login and permissions, data access, regulatory logic or schema changes.

## Check your understanding

1. Deepak could do about 25 careful reviews a week, and 140 arrived. What two things can happen, and which happened?

<details><summary>Answer</summary>

The queue grows with no limit, or each review gets less careful. Both happened. Time to first review reached 3.4 days, and approvals fell to under two minutes.

</details>

2. Why is "% of code written by AI" a poor board metric, and what would you show instead?

<details><summary>Answer</summary>

It measures activity, not value. It says nothing about whether the code was right or kept, and it is easy to cheat. Show the DORA metrics, rework and escaped defects.

</details>

3. What happens if a PR touches both `docs/` and `src/Shared/Money/`?

<details><summary>Answer</summary>

It is T2, because the highest tier wins. It needs a Settlement owner and a reviewer from the rota, and it cannot auto-merge.

</details>

4. What does the realisation factor stand for, and why does the expected year-1 ROI come out negative?

<details><summary>Answer</summary>

It is the share of freed hours that became delivered work or money not spent (60% in the expected case). Year 1 has large early costs (platform team, enablement, legal) and only 3 net hours, which gives minus 12%.

</details>

5. Agent teams' lead time fell 20%, and so did the control group's. What did the agents do to lead time?

<details><summary>Answer</summary>

Nothing that you can measure. Something both groups had, such as a new pipeline, caused the improvement.

</details>

6. SwiftLaunch spends 61% of lead time waiting for review. Which would you fund first: more agent seats or spreading review?

<details><summary>Answer</summary>

Spreading the review work. More code from agents only makes the queue in front of Vikram longer.

</details>

## Key takeaways

- **Agents move the bottleneck.** Writing code becomes cheap. Review, trust and deployment become the limit. Plan for this before each rollout wave.
- **Resistance has causes.** Fear, pride in skill, bad first experiences and too much work each need a different response. Doubters make excellent owners of quality.
- **Use ADKAR and a champions network:** volunteer waves, office hours, honest demos, protected learning time and official time for champions.
- **Design review again as a system.** This means small PRs, agent self-checks and risk tiers with owner groups. It also means checking purpose against the spec, test proof, narrow auto-merge, WIP limits, rotas and load numbers.
- **Measure results, not activity.** DORA for delivery and SPACE for people, plus rework, escaped defects and cost per merged PR. Never "% AI-written".
- **ROI is a model with ranges.** Use net hours after review and rework, and a realisation factor. Count nothing twice. Tell an honest story for year 1 and year 2.
- **Tell the board what you are not claiming.** It makes the rest believable.
- **Learn the anti-patterns** and check for them every quarter.

Next: ApexBank's platform has rules and its review system is healthy. Now someone hides an instruction inside a GitHub issue. Go on to [Chapter 11 · Agent security and the threat model](#agentic-security).

## Next steps

- [Chapter 11 · Agent security and the threat model](#agentic-security)
- [Chapter 12 · Evaluating agents and measuring quality](#agentic-evals)

## Sources

- DORA: Research programme and the four key metrics. https://dora.dev/
- DORA: Research on AI-assisted software development. https://dora.dev/research/
- Forsgren, Storey, Maddila, Zimmermann, Houck and Butler: "The SPACE of Developer Productivity", ACM Queue (2021). https://queue.acm.org/detail.cfm?id=3454124
- Prosci: The ADKAR model. https://www.prosci.com/methodology/adkar
- John Kotter, *Leading Change* (Harvard Business Review Press).
- Eliyahu Goldratt, *The Goal* (Theory of Constraints).
- GitHub Docs: About code owners. https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners
- GitHub Docs: About rulesets. https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets
- GitHub Docs: Automatically merging a pull request. https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/automatically-merging-a-pull-request
- Microsoft Learn: Branch policies and settings in Azure Repos. https://learn.microsoft.com/en-us/azure/devops/repos/git/branch-policies
- Microsoft Learn: `az repos policy` reference. https://learn.microsoft.com/en-us/cli/azure/repos/policy
- Microsoft Learn: Improve pull request descriptions using templates. https://learn.microsoft.com/en-us/azure/devops/repos/git/pull-request-templates
- Microsoft Learn: Logs Ingestion API in Azure Monitor. https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-ingestion-api-overview
- Claude Code Docs: Monitoring usage with OpenTelemetry. https://code.claude.com/docs/en/monitoring-usage
- Claude Code Docs: Subagents. https://code.claude.com/docs/en/sub-agents
- Claude Code Docs: Claude Code GitHub Actions. https://code.claude.com/docs/en/github-actions
- OWASP: Top 10 for Large Language Model Applications (excessive agency and overreliance). https://genai.owasp.org/llm-top-10/
