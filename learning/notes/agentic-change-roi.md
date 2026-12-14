---
title: Chapter 10 · Change management, ROI and anti-patterns
track: Agentic SDLC
date: 2026-12-01
summary: SwiftLaunch asks whether "faster" is really faster while ApexBank's PR volume jumps 300% and its lead reviewer burns out, so this chapter covers developer resistance, a review-system redesign, honest ROI with worked models, a board update and 28 anti-patterns with fixes.
---

## In short

Agents make writing code cheap. They don't make **reviewing, trusting or shipping** code cheap, and they don't make people want to change how they work. This chapter is about the human side of the agentic SDLC: why good engineers resist, how to redesign code review before your best reviewer burns out, how to measure return honestly (and why "% of code written by AI" is a trap), and the anti-patterns that sink rollouts. You'll leave with a review policy, a PR template, review-load queries, a survey, an ROI model and a 90-day plan.

## The bottleneck

### SwiftLaunch

Month 6, Sunday, 21:05. Pranav sends you a screenshot of Leela's new dashboard. You're on the sofa with the bank's quarterly planning pack on your knees. The screenshot is all green arrows, and Leela's caption underneath reads "Agents are WORKING!!!" You've learned to worry about three exclamation marks.

| Metric (last 4 weeks vs the 4 weeks before agents) | Before | Now |
|---|---|---|
| Commits per week | 96 | 250 |
| PRs merged per week | 14 | 41 |
| "AI-written code" | n/a | 71% |

> **Pranav:** "Leela loves this. She wants to cancel the next hire. 'Why hire when agents tripled our output?' It feels faster. But the waitlist v2 feature took three weeks, which is exactly what we estimated before agents. Is it actually faster? I don't know how to answer her."

You ask for four numbers instead of three: lead time from first commit to production, how much of that time is spent waiting, how often merged work comes back as a fix, and how often a deploy causes a problem. Tara pulls them from GitHub and Azure on Monday night.

| Metric | Before agents | Now |
|---|---|---|
| Median lead time for changes | 2.9 days | 3.1 days |
| Share of lead time spent waiting for review | 38% | 61% |
| Merged PRs followed by a fix PR to the same files within 21 days | 12% | 34% |
| Deploys that needed a hotfix or rollback | 8% | 14% |

> **Tara:** "So we produce three times the PRs, and they wait twice as long for Pranav, and a third of them come back."
>
> **Nupur:** "Half of my 'PRs merged' are fixing Chirag's agent's PRs."
>
> **Chirag:** "That's... fair, actually."

Then there's Uday, the junior who joined in month 2. He merged 19 PRs in his first month, more than anyone. On Tuesday a customer's waitlist webhooks start arriving twice. Ojas asks Uday to walk him through the retry logic in the handler Uday shipped.

> **Uday:** "I... the agent wrote that part. I tested it. It passed."
>
> **Ojas:** "Okay. Why does it retry on a 409?"
>
> **Uday:** (long pause) "I don't know."

Ojas spends Wednesday fixing it. Nobody blames Uday. Everybody notices.

Velocity **feels** faster. Every activity number went up. The outcome numbers didn't move, or got worse.

### ApexBank

Quarter 4, week 3, Monday, 07:10. Alok Mathur, staff engineer and the most trusted reviewer at ApexBank, opens Azure DevOps. He's a required reviewer on shared money-handling libraries and settlement code in 140 repos. He has **63 review requests** waiting.

The platform from [Chapter 9](#agentic-enterprise) worked. Three hundred engineers now use Claude Code every day. [Chapter 6](#agentic-testing-review)'s agent review job had cut the pilot teams' 9-day review queue to 2 days. Then the rollout happened:

| Wave 1 and 2 teams, per month | Before rollout | Week 6 of rollout |
|---|---|---|
| PRs opened | 2,100 | 8,400 (+300%) |
| Median PR size (changed lines) | 180 | 520 |
| Alok's review requests per week | 35 | 140 |
| Median time to first review | 9 hours | 3.4 days |

Alok tries to keep up. He reviews before stand-up, at lunch and after dinner. By week 4 he's approving at 23:40. In week 5 the numbers on his own reviews quietly change: the median time between opening a PR and approving it falls from 22 minutes to under 2.

Week 5, Thursday, 16:52. Alok approves a 1,140-line PR after 47 seconds. Most of it is a sensible refactor of interest-accrual code. One line in the middle changes `MidpointRounding.ToEven` to `MidpointRounding.AwayFromZero`.

Friday, 06:15. The overnight reconciliation job flags 2,300 accounts with one-cent differences in accrued interest. The batch hasn't posted to customer accounts yet, so no customer is affected. It's still a Severity 2 incident at a bank, with a regulator-facing write-up.

Friday, 10:00. Alok messages Madhav.

> **Alok:** "I approved it. I didn't read it. I haven't really read most of them for two weeks. I can't be the human rubber stamp for thirty people and their agents. I'm taking the two weeks of leave I've been postponing since the summer."

Here's how three weeks wore a careful reviewer down to a rubber stamp:

```mermaid
timeline
  title Three weeks from careful reviewer to rubber stamp
  Week 3 : 63 review requests waiting on Monday morning
  Week 4 : Approving PRs close to midnight
  Week 5 : Median time from PR open to approval falls from 22 minutes to under 2 : Thursday, a 1,140-line PR approved in 47 seconds
  Week 5 Friday : Reconciliation flags 2,300 accounts with one-cent differences : Alok tells Madhav he stopped reading and takes leave
```

That same week, the quarterly developer survey comes back:

- **34%** say agents make their work better. **41%** are neutral. **25%** say worse.
- "I didn't become an engineer to proofread a robot." (a senior Java developer)
- "It invented a method on our core ledger client on day 1. I haven't opened it since." (a payments developer)
- "Is this how they'll decide who to cut?" (anonymous)

And Girish has a board meeting in six weeks.

> **Girish:** "We've spent about two and a half million dollars on this in year 1. The board will ask what we got. The vendor dashboard says 58% of our code is now AI-written. That's good, isn't it?"
>
> **You:** "That's the one number I'd never show the board."

Girish frowns. Bhavna, at the end of the table, nods slowly. She can tell the board what it cost to the cent. Nobody can yet tell them what it was **worth**.

## How the agentic solution works

### Why good engineers resist

**In plain English:** people rarely resist a tool. They resist what they think the tool means for them. Your job is to find out which worry you're facing, because each one has a different cure, and the wrong cure makes it worse.

**The everyday analogy:** a hospital ward switching from paper charts to tablets. The senior nurse who has kept patients safe for twenty years isn't being stubborn when she hesitates. She knows exactly what the paper chart catches that the new screen might hide. Listen to her and she finds the dangerous gaps before a patient does. Where the analogy breaks: a tablet only does what it's told, while an agent acts on its own, so the "loss of control" worry is more justified with agents than with most tools.

Rolling out a tool is a technical project. **Adoption** is a human one. Most resistance to agents comes from three places, and each needs a different response.

| Source | What it sounds like | What doesn't help | What does help |
|---|---|---|---|
| **Fear** (jobs, surveillance) | "Is this how they'll decide who to cut?" | "Don't worry about it." | A written, public promise: agent telemetry is **never** used for individual performance reviews, and freed capacity goes into the backlog. Leaders say it out loud, more than once. |
| **Craft identity** | "I didn't become an engineer to proofread a robot." | Calling sceptics dinosaurs. | Give craft work to the craft people. Seniors own the hard design, the review standards, the skills and `CLAUDE.md`. They become editors-in-chief, not proofreaders. |
| **A bad first experience** | "It invented an API on day 1. Never again." | More marketing. | Fix the context first ([Chapter 4](#agentic-context)). Pick a first task designed to succeed. Run office hours. Show failure modes openly so nobody feels foolish. |
| **Overload** | "I don't have time to learn this." | Weekend hackathons. | Protected learning time: four hours every two weeks for the first quarter, on the calendar. |
| **Loss of control** | "It touches files I didn't ask it to touch." | "Just use bypass mode." | Plan mode first, permission prompts on, small tasks, and a rollback story people trust. |

> **Aha!** Sceptics are your best quality control. At SwiftLaunch, Nupur was the loudest sceptic in month 1, and she became the team's best context engineer by month 4. Sceptics notice exactly what's wrong. Give them the job of fixing it.

#### A worked example: diagnosing one team's resistance

ApexBank's card-disputes team (14 engineers) is in wave 2 and has opened almost no agent sessions in a month. Instead of sending a reminder email, Sachin runs a 30-minute listening session. What he hears, and what happens next:

| What he hears | Source | Response | Four weeks later |
|---|---|---|---|
| "Our lead was told the telemetry is 'for planning'. Planning what?" | Fear | Girish repeats the signed telemetry promise at the team's stand-up, in person | The question stops coming up |
| "It suggested a method our disputes client doesn't have." | Bad first experience | The champion adds the client's real interface to a path-scoped rule ([Chapter 4](#agentic-context)) | "It invented a method" disappears from office hours |
| "We're three people short and our deadline is in March." | Overload | Madhav moves the team's start to after the deadline, with learning time booked | Adoption starts later, and sticks |

> **Boundary check:** diagnosing resistance only works if people feel safe telling you the truth. Anonymous channels help, but they can't repair a culture where honesty was punished before agents arrived. And some objections are simply correct: if a team's work is mostly tasks agents do badly (a niche language, a hardware lab), "not yet" is a valid answer, not resistance.

**Edge cases and exceptions:**

- **The resister is the most senior person on the team.** Everyone copies them, in either direction. Give them the hardest design job in the rollout (owning the team's review checklist or eval set), not a seat in a training session.
- **One loud bad experience.** A single story ("it deleted my branch") spreads faster than fifty quiet successes. Run a short blameless review of it in public, and show the fix.

### A change plan that respects people

**In plain English:** a change plan makes sure every person, not just every team, gets five things: the reason, the wish, the know-how, the practice and the follow-up. Miss one and the change quietly reverts.

**The everyday analogy:** teaching a parent to video-call the grandchildren. They need to know why (the family moved abroad), to want it (they miss them), to know which button to press, to actually do it a few times with you on the sofa beside them, and then to get a happy call every Sunday so the habit sticks. Skip the Sundays and within a month they're back on the landline.

The Daily track's page on [introducing change to a team](#daily-introduce-change-team) explains **ADKAR**, Prosci's model of the five things each person needs before a change sticks: Awareness, Desire, Knowledge, Ability and Reinforcement. Here's how it maps to an agent rollout:

| Stage | The person needs | ApexBank does | SwiftLaunch does |
|---|---|---|---|
| **Awareness** | To understand why this is happening | Girish and Madhav explain the "why" (regulatory backlog, review queues), not "AI is the future" | Pranav explains the hard monthly budget and the "launch in a day" promise to customers |
| **Desire** | To want it, personally | Opt-in pilots. The telemetry promise. Freed time goes to work people actually want to do. | Each engineer picks the chore they most hate and tries an agent on it first |
| **Knowledge** | To know how | A 45-minute lab, a pattern library, office hours twice a week | Nupur's one-page "how we prompt here" guide |
| **Ability** | To do it in real work | Pairing with a champion on a real ticket. Guided first tasks. | Mob sessions on Friday afternoons |
| **Reinforcement** | To keep doing it | Demo days that show failures as well as wins. Champions recognised in performance reviews. Friction fixed fast. | Retro item every two weeks: "What did agents make worse?" |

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

1. **A champions network.** One champion for roughly every 15 to 20 engineers, chosen for credibility, not enthusiasm. Sachin leads ApexBank's 20 champions. Each gets 10% of their time, officially, and it counts in their performance review. Champions rotate every two quarters so nobody becomes the permanent help desk.
2. **Office hours.** Two 45-minute slots a week where anyone can bring a stuck session. Problems found there feed the platform backlog.
3. **Internal demos that include failures.** Every demo shows one thing that went wrong and how it was caught. A demo full of only successes makes sceptics more sceptical, and they're right to be.
4. **Opt-in before default.** Teams volunteer for each wave. You onboard the willing first, fix what they find, and let their results persuade the next wave. Mandates come later, if at all, and they mandate **outcomes** ("review queues under a day"), not tools.

> **Enterprise tip:** Write the telemetry promise down and get Shalini, Girish and HR to sign it: "Agent usage data is used for capacity, cost and platform improvement. It is never used to rate individuals." Then design the dashboards so they can't easily break that promise: team-level aggregates, with a minimum group size of five.

#### A worked example: finding the stuck stage

ADKAR is most useful as a diagnostic. In week 8, ApexBank's mobile team has a 40% weekly-active rate while the other wave teams sit near 80% (illustrative numbers). You send a two-minute pulse survey with one question per stage:

| Stage | Question | Team average (1 to 5) |
|---|---|---|
| Awareness | I understand why ApexBank is doing this | 4.4 |
| Desire | I want to use agents in my work | 3.9 |
| Knowledge | I know how to use them well on our codebase | 2.1 |
| Ability | I've done real work with them successfully | 2.0 |
| Reinforcement | Using them is recognised and supported here | 3.6 |

The first low stage is **Knowledge**, and Ability follows it. Stages build in order, so fix the earliest gap; a town hall about the "why" would waste everyone's time. Office hours find the cause: the mobile repos have no `CLAUDE.md`, because the lab used a back-end sample. The champion writes one with the team and reruns the lab on their code.

> **Boundary check:** ADKAR is a lens for individual change, not a project plan or a guarantee. It won't rescue a tool that genuinely doesn't fit the work, and pulse scores from small teams swing a lot, so read them alongside what people say in office hours. Kotter's eight steps (in the sources) work at organisation level and complement it.

**Edge cases and exceptions:**

- **People who join mid-rollout.** New starters treat the tool as "just how we work" and skip Awareness. They still need the why, or they'll copy bad habits faster than anyone. Put the telemetry promise and the reasons into onboarding.
- **Reinforcement that rewards the wrong thing.** Praising "most sessions" at a demo day is a leaderboard by another name. Praise the caught failure and the well-split PR instead.

### Review fatigue: the physics

**In plain English:** when one step in a process can only handle so much, making the steps before it faster just piles work up in front of it. For most teams that step is human review, and agents make the pile grow very fast.

Alok didn't burn out because he was weak. He burned out because of arithmetic.

Think of a motorway with three lanes feeding a single toll booth. Widen the motorway to nine lanes and you don't get there faster. You get a longer queue at the booth. **Speeding up any step that isn't the bottleneck just makes the queue in front of the bottleneck longer.** That's the core idea of the Theory of Constraints. Where the analogy breaks: a toll booth takes the same time for every car, but a review takes longer for a bigger PR, and its quality falls faster than the size grows. So shrinking PRs is like making the booth itself faster, which is why size is the first lever in the redesign below.

For ApexBank, code generation was the motorway and human review was the toll booth.

A simple rule called **Little's Law** makes this concrete: the average number of items in a queue equals the arrival rate multiplied by the average time each item spends there. Alok could do about 25 careful reviews a week. When 35 arrived, he managed with some overtime. When 140 arrived, there were only two possible outcomes:

- **The queue grows without limit.** Time to first review went from 9 hours to 3.4 days.
- **Each review gets shallower.** Alok's approvals fell to under two minutes. That's not a review. It's a stamp.

Both happened. The rounding bug was the predictable result.

#### The arithmetic, worked through

Put the page's own numbers through it. They come from neighbouring weeks, so treat this as a rough snapshot:

| Step | Calculation | Result |
|---|---|---|
| Time per careful review | Alok's median before the crisis | 22 minutes |
| Hours needed for 140 reviews a week at that depth | 140 × 22 minutes | About 51 hours, on top of his own work |
| Shortfall against careful capacity | 140 arriving, about 25 possible | 115 short every week |
| What Little's Law says he was actually clearing | 63 waiting ÷ 3.4 days in the queue | About 18 a day, or 130 a week |

He was clearing roughly five times his careful capacity, on PRs that had grown from 180 to 520 lines. Per line, his attention fell more than thirtyfold. Nobody decided to stop reviewing properly. The queue decided for him.

> 🔗 **Deep dive:** Little's Law itself, with worked numbers, is in [Numbers every engineer should know — Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week).

> **Boundary check:** Little's Law holds for averages in a system that's roughly stable over the period you measure. When arrivals keep exceeding capacity there's no steady state: the queue just grows, and the law describes a snapshot rather than predicting next week. The Theory of Constraints also has a sting in its tail: fix the review bottleneck and the constraint moves, usually to deployment or product decisions, so keep measuring.

**Edge cases and exceptions:**

- **Bursty arrivals.** Headless agents that work overnight deliver 30 PRs at 09:00 rather than four an hour. The weekly average looks fine while every morning queue is awful. Spread agent PR creation out, or time it to land in the rota's review blocks.
- **Utilisation near 100%.** Waits grow sharply long before a reviewer is "full": a reviewer who is busy 90% of the time keeps people waiting far longer than one at 70%. Plan review capacity with headroom, not to the last hour.
- **Single points of failure.** When the only required reviewer for a path is on leave, capacity for that path drops to zero. That's why owners became groups of at least three.

> **Mini-challenge:** after the redesign, ApexBank's Settlement paths get about 110 T2 PRs a week. Five owners can each do about 25 careful reviews a week. Is the queue stable, and would you sign off this plan? (Illustrative numbers.)

<details><summary>Answer</summary>

It's stable on paper: 125 a week of capacity against 110 arriving. But that's 88% utilisation, and waits climb steeply above about 80%, so one owner on leave (capacity 100) tips it into a growing queue. Don't sign it off as it stands. Cut arrivals (smaller, fewer T2 PRs, for example by moving shared helpers out of money paths) or train a sixth owner, so the group runs nearer 75%.

</details>

> **Aha!** Agents didn't create a review problem. They **revealed** one. ApexBank had always depended on a few heroic reviewers. At human writing speed, the heroes could keep up. At agent speed, they couldn't. The fix isn't a better hero. It's a review **system**.

### The review redesign

You, Madhav and Sachin redesign review in week 7. Alok, back from leave, reviews the redesign itself. Nine changes, each with a reason.

**In plain English:** instead of one tired person checking everything, you build review in layers. Machines catch the boring problems, risk decides who looks, small PRs make looking possible, and evidence means the reviewer confirms rather than investigates.

**The everyday analogy:** a hospital emergency department. A triage nurse sees everyone first and sends a sprained ankle to the minor-injuries queue and chest pain straight to a senior doctor. Tests are run before the consultant arrives, so she reads results instead of ordering them. Nobody expects one consultant to see every patient in the building. Where the analogy breaks: patients arrive whatever size they are, but PRs can be split, so a review system can shape its own arrivals in a way no emergency department can.

**1. Smaller PRs, by policy.** Reviewers find far fewer problems once a review goes beyond a few hundred lines at a time; an often-cited industry study of code review found exactly that. The new rule: a soft limit of **400 reviewable lines** (a warning) and a hard limit of **800** (the build fails unless the PR has a `size-exception` label and a reason). Lockfiles, generated code and snapshots don't count. Agents are very good at splitting work. The managed `CLAUDE.md` now says: "If a change will exceed 400 reviewable lines, propose a split into stacked PRs before writing code."

**2. Agent pre-review and self-checks.** Before a PR leaves draft, the agent runs the tests, the linters and a **review subagent** with the team's checklist, then posts a self-review comment listing what it found and fixed. The pipeline's review job from Chapter 6 runs again on the PR. By the time a human looks, the boring problems are gone.

**3. Risk-tiered review with code owners.** Not every change deserves the same scrutiny. ApexBank sorts every PR into a tier by the paths it touches:

| Tier | What it covers | Required review | Auto-merge? |
|---|---|---|---|
| **T0** | Docs, test-only changes that don't delete assertions, patch-level dependency updates from the approved feed | Automated checks only (on Azure Repos, a one-click rota confirmation; see the blueprint) | Yes, with a weekly sample audit |
| **T1** | Normal application changes | One reviewer from the team rota | No |
| **T2** | Money calculations, auth, cryptography, customer data access | An owner from a named owner **group**, plus one rota reviewer | No |
| **T3** | Regulatory logic, database schema migrations | Owners, plus the change advisory board | No |

On GitHub, a `CODEOWNERS` file maps paths to owners. Azure Repos has no `CODEOWNERS` file, so ApexBank uses **required-reviewer branch policies with path filters** to do the same job. Crucially, owners are now **groups of at least three trained people**, never one person. Alok used to be a single required reviewer on 140 repos. Now he's one of five Settlement owners, and he trains the other four.

**4. Spec-first, so reviewers check intent.** Every T1 and above PR links to its spec and acceptance criteria ([Chapter 3](#agentic-requirements)). The reviewer's first question changes from "Is line 214 right?" to "Does this do what the spec says, and does each acceptance criterion have a test?" That's a question a human can answer well in 15 minutes, even for a large change.

**5. Test-first evidence.** For bug fixes, the PR shows a test that failed before the change and passes after. For T2, it shows coverage of the changed lines and, where the team has set it up, a mutation-testing score on the changed code (tools like Stryker for .NET and JavaScript or PIT for Java change your code on purpose and check that a test notices). Evidence moves the burden of proof from the reviewer to the PR.

**6. Auto-merge only for T0, with strong tests.** T0 PRs merge automatically once every check passes and the canary is healthy. Definitions are narrow and path-based. Every week, a rota reviewer audits a 10% sample of auto-merged PRs after the fact, so trust is checked, not assumed.

**7. Review budgets and WIP limits.** WIP means work in progress. Each author may have at most **three PRs waiting for review**. The PR-checks pipeline warns at four, and headless agents check the limit before they open a new PR. Reviewers get two protected 45-minute review blocks a day and stop at about 400 lines per sitting.

**8. Rotating reviewers.** Each team runs a review rota with a "reviewer of the day", added automatically to new PRs. Load spreads across the team instead of piling up on the person everyone trusts.

**9. Measure review load.** A dashboard (the queries are in the blueprint) shows review requests per reviewer per week, time to first review by tier, the share of all reviews done by the top three reviewers, and a **rubber-stamp signal**: approvals of PRs over 200 lines in under two minutes. That signal is a measure of **system health**, reported per team, never a stick to beat individuals with.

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

Here's what six weeks of the new system did to the numbers. These are illustrative, but they're the shape you should expect:

| Wave 1 and 2 teams | Week 6 of rollout | Six weeks after the redesign |
|---|---|---|
| PRs opened per month | 8,400 | 6,900 (fewer "fix the fix" PRs) |
| Median PR size | 520 lines | 210 lines |
| Median time to first review | 3.4 days | 7 hours |
| Alok's review requests per week | 140 | 22 |
| Rubber-stamp signal (large PRs approved in under 2 minutes) | 31% | 6% |
| Change failure rate | 12.5% | 10% |

> **Production war story:** the rounding incident became ApexBank's favourite training example, but not as a story about Alok. The blameless review asked "Why could one tired person be the only safeguard on interest calculation?" The answers became changes 1, 3, 5 and 8. Alok now teaches the review guild, and he opens the session with that PR.

#### Replaying the rounding PR through the new system

Here's the week-5 interest-accrual PR again, 1,140 lines with one fatal line in the middle, replayed through the nine changes:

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

The two refactors (about 560 lines each: a size warning, but they pass) are read knowing no behaviour should change. The third PR is 20 lines, and the rounding change tops the pre-reviewer's report.

> **Boundary check:** tiers drawn by path only see what's in the path. A rounding helper in `src/Common/` is T1 under these rules even if every money path calls it. Review the path lists whenever code moves, and let the pre-reviewer flag money-sensitive patterns (rounding modes, currency types) wherever they appear. The redesign also costs real time: owner training, rota admin and the occasional frustrating split.

**Edge cases and exceptions:**

- **Mechanical changes over 800 lines.** A namespace rename can touch 3,000 lines with nothing to review line by line. Use the `size-exception` label and review the codemod or script that made the change instead of its output.
- **An owner group that shrinks.** If three of five Settlement owners move on in a quarter, the group quietly becomes a hero again. Alert when any owner group drops below three active reviewers.

> **Mini-challenge:** an agent opens a PR titled "Tidy imports" that changes 60 lines across `src/Shared/Money/` and `src/Reporting/`. It's tiny and looks mechanical. Which tier is it, who reviews it, and can it auto-merge?

<details><summary>Answer</summary>

T2, because it touches a money path and the highest tier wins. A Settlement owner plus one rota reviewer must approve, and auto-merge is off. "Tidy imports" can change behaviour: in C#, a changed `using` directive can make a call bind to a different extension method with the same name. That's exactly the kind of line the pre-reviewer is told to list.

</details>

### Measuring what actually matters

**In plain English:** count the things customers and the business feel (how fast changes reach them, how often they break, how people cope), not the things that are easy to count (lines, commits, sessions).

**The everyday analogy:** judging a restaurant kitchen by how many pans it dirties. A kitchen using twice the pans might be serving twice the meals, or cooking every dish twice because the first was sent back. You learn the truth from covers served, plates returned and how the chefs feel at the end of a Saturday. Where the analogy breaks: diners send a bad plate back in minutes, while a bad change can sit quietly in production for weeks, which is why rework is measured over a 21-day window.

Leela's dashboard and the vendor's "58% AI-written" have the same flaw. They measure **activity**, not **outcomes**. Activity is easy to count and easy to inflate. As Goodhart's law puts it: when a measure becomes a target, it stops being a good measure.

| Vanity metric | Why it misleads | Measure this instead |
|---|---|---|
| Lines of code | Agents can produce unlimited lines. More code is more to maintain. | Lead time for changes and rework rate |
| "% of code AI-written" | Says nothing about whether the code was right, useful or kept. Easy to game. | Change failure rate and escaped defects |
| Commits or PRs per engineer | Splitting work inflates it. Leaderboards make it worse. | Deployment frequency per team, with PR size |
| Tokens used as "adoption" | Measures spend, not value. Rewards waste. | Cost per merged PR, and developer-reported usefulness |
| Number of agent sessions | Activity again | Time saved, net of review and rework |

Claude Code's OpenTelemetry metrics (Chapter 9) include `claude_code.lines_of_code.count`, `claude_code.commit.count` and `claude_code.pull_request.count`. They're useful for **capacity planning and adoption tracking**. They are not return on investment.

**What to measure instead.** Use three lenses together.

**1. DORA's delivery metrics.** The DORA research programme measures software delivery with four metrics:

- **Deployment frequency:** how often you deploy to production.
- **Lead time for changes:** from commit to running in production.
- **Change failure rate:** the share of deployments that cause a failure needing a fix.
- **Failed-deployment recovery time:** how long it takes to recover from a failed deployment (formerly called MTTR).

The first two measure **throughput**. The last two measure **stability**. You need both, because agents can easily raise throughput while quietly lowering stability. DORA's research on AI-assisted development has reported individual productivity gains alongside drops in delivery stability where teams didn't adapt practices like batch size. Read the current report at dora.dev rather than relying on anyone's summary, including this one.

Recent DORA reports also discuss a fifth measure, **rework rate** (unplanned deployments made to fix user-facing problems), and group the metrics slightly differently; check dora.dev for the current set. The rework rate used in this chapter is a close cousin, measured from PRs rather than deployments.

> 🔗 **Deep dive:** how to compute the four keys from a pipeline is in [Ch 9 · Zero-downtime deployments — Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics), and the interview version is [Q27 in Tier 2](#agentic-interview-tier2/h-q27-how-do-you-measure-the-impact-of-agents-with-dora-and-space).

**2. The SPACE framework.** SPACE, from researchers at Microsoft, GitHub and the University of Victoria, says developer productivity has five dimensions: **S**atisfaction and well-being, **P**erformance, **A**ctivity, **C**ommunication and collaboration, and **E**fficiency and flow. The rule of thumb: always measure at least three dimensions, and never use Activity alone. Alok's burnout was a Satisfaction and well-being signal that no activity metric would ever have caught.

**3. Flow and quality metrics.** Break **cycle time** into its parts, because agents change each part differently:

| Part of cycle time | What agents usually do to it |
|---|---|
| Coding time | Shrinks a lot |
| Pickup time (waiting for the first review) | Grows, unless you redesign review |
| Review time | Grows with PR size |
| Deploy time | Unchanged, unless you also automate deployment checks |

Then add:

- **Escaped defects:** bugs found after release, per hundred changes.
- **Rework rate:** the share of merged PRs whose files are changed again by a fix within 21 days.
- **Developer experience surveys:** quarterly, anonymous, the same questions each time (a template is in the blueprint).
- **Cost per merged PR:** model spend plus platform run cost, divided by merged PRs. Fully loaded, it includes people's time too.

> **Watch out!** Measure the **counterfactual**, not just the before and after. ApexBank onboarded teams in waves, which gave it a natural experiment. It compared teams that had agents with teams that didn't yet, over the same weeks. If lead time fell by 20% for both groups, the agents didn't cause it (maybe a new pipeline did). Statisticians call this "difference in differences". You can just call it "comparing with a control group".

#### A worked example: where SwiftLaunch's time went

Split Tara's median lead time into waiting and everything else, using the page's own numbers (approximate, since shares of a median don't add exactly):

| | Before agents | Now |
|---|---|---|
| Median lead time | 2.9 days | 3.1 days |
| Waiting for review (38%, then 61%) | About 1.1 days | About 1.9 days |
| Everything else: coding, the review itself, deploy | About 1.8 days | About 1.2 days |

The agents **did** work: the non-waiting part shrank by about a third. But waiting grew by 0.8 days and ate the whole gain. One table explains both Leela's dashboard (more output) and Pranav's gut feeling (no faster). That's why you break cycle time into parts: the total hides two movements in opposite directions.

> **Boundary check:** DORA measures how well you deliver, not whether you built the right thing. Control groups also assume both groups would have moved alike without agents, and keen volunteer teams might have improved anyway. Treat results as evidence, not proof.

**Edge cases and exceptions:**

- **Volunteers aren't a random sample.** Wave 1 teams chose themselves. Compare each group's change over time, not its absolute numbers, and state the bias out loud.
- **Heuristics miss.** The rework query counts PRs titled "fix..." or labelled `bug`. An agent that titles its PR "Correct refund rounding" slips through. Add a fix label to the PR template and sample the misses.

> **Mini-challenge:** SwiftLaunch's PRs merged per week went from 14 to 41. Its lead time went from 2.9 to 3.1 days. Its rework rate went from 12% to 34%. In one sentence, what's really happening?

<details><summary>Answer</summary>

The agents made **producing** PRs much cheaper, but review capacity (mostly Pranav) didn't grow and quality checks didn't adapt, so work piles up waiting for review and a third of it comes back as rework. SwiftLaunch is busier, not faster. The fix is to widen the review bottleneck and shrink PRs, not to generate more code.

</details>

### A worked ROI model for ApexBank

**In plain English:** return on investment is what you got minus what you spent, divided by what you spent. The division is easy. The hard part is honesty on both sides: every cost, and only the gains that really turned into something.

**The everyday analogy:** a café buys a faster coffee machine. The price tag is the obvious cost, but there's also the plumber, the training and a slow week while staff learn it. And "30 seconds saved per coffee" is only worth money if the café serves more people in the morning rush or sends a barista home early. Seconds saved and spent chatting are worth nothing on the accounts. That last step is the realisation factor.

Girish asked for an ROI number. You give him a **model** instead: a set of honest inputs, where each one came from, and a range, not a single number. Every figure below is **illustrative**, built to show the method. Your inputs will differ.

The method has four steps:

1. **Count every cost,** including people, not just tokens.
2. **Measure gross time saved,** then subtract the time agents **add** (extra review, rework). That gives net hours.
3. **Apply a realisation factor.** Freed hours are only worth something if they turn into shipped work or avoided spend. Hours that disappear into meetings are worth nothing.
4. **Show a range** (conservative, expected, optimistic), and say which inputs drive it.

**Year 1 costs (300 engineers).** Model usage is $110 per engineer per month on average, from Bhavna's showback after caching discounts, at list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units.

| Cost | How it's calculated | Year 1 |
|---|---|---|
| Model usage | 300 engineers times $110 times 12 months | $396,000 |
| Platform team | 6 people at $200,000 fully loaded | $1,200,000 |
| Infrastructure | Gateway, Dev Box, logging (from Cost Management) | $180,000 |
| Enablement | Training (300 people times 8 hours times $90) plus champions (20 people at 10% of $180,000) | $576,000 |
| Legal and model-risk review | Estimate | $80,000 |
| **Total** | | **$2,432,000** |

Here's where the year-1 money goes. Model usage is about a sixth of it:

```mermaid
pie title ApexBank year-1 cost, illustrative
  "Platform team" : 1200000
  "Enablement" : 576000
  "Model usage" : 396000
  "Infrastructure" : 180000
  "Legal and model-risk review" : 80000
```

**Year 1 benefits.** A fully loaded engineer costs about $180,000 a year, or $90 an hour over 2,000 hours. ApexBank counts 44 working weeks after leave, holidays and training.

| Input | Conservative | Expected | Optimistic | Source |
|---|---|---|---|---|
| Gross hours saved per engineer per week | 4.0 | 5.0 | 5.5 | Time-tracking sample, survey, telemetry |
| Minus extra review hours | 1.4 | 1.2 | 1.0 | Review-load query |
| Minus rework hours | 0.6 | 0.8 | 0.5 | Rework query times average fix time |
| **Net hours per engineer per week** | **2.0** | **3.0** | **4.0** | |
| Realisation factor | 50% | 60% | 75% | Share of freed capacity that shipped roadmap work |
| Realised value (300 times net hours times 44 weeks times $90 times realisation) | $1,188,000 | $2,138,400 | $3,564,000 | |
| Quality adjustment (change in failed changes times cost per failure) | minus $160,000 | $0 | plus $80,000 | Change failure rate trend |
| **Total benefit** | **$1,028,000** | **$2,138,400** | **$3,644,000** | |
| **Net benefit** | minus $1,404,000 | minus $293,600 | plus $1,212,000 | |
| **ROI** (net benefit divided by cost) | **minus 58%** | **minus 12%** | **plus 50%** | |

Of the expected $2.1M of realised value, about $750,000 is **cash**: contractors ApexBank had planned for its regulatory backlog and didn't hire. The rest is roadmap work delivered sooner. Never count both the hours and the contractors they replaced. That's double counting, and a CFO will spot it.

Here's the expected column traced from hours to ROI:

```mermaid
flowchart TB
  g["Gross time saved<br/>5.0 hours per engineer per week"] -->|"minus 1.2 extra review<br/>minus 0.8 rework"| n["Net time saved<br/>3.0 hours per engineer per week"]
  n -->|"times 300 engineers, 44 weeks, 90 dollars an hour"| v["Freed hours worth<br/>$3,564,000"]
  v -->|"times 60 percent realisation"| r["Realised value<br/>$2,138,400"]
  r -->|"quality adjustment zero"| nb["Net benefit<br/>minus $293,600"]
  c["Year-1 cost<br/>$2,432,000"] -->|"subtracted"| nb
  nb --> roi["Expected year-1 ROI<br/>minus 12 percent"]
```

**Year 2 (650 engineers, expected case).** The platform team stays at six people. Champions drop to 5% of their time as the paved road matures. Model usage rises to $858,000, infrastructure to $250,000, enablement to $612,000, and legal to $30,000, for a total of **$2,950,000**. Realised value is 650 times 3 net hours times 44 weeks times $90 times 60%, or **$4,633,200**. That's an ROI of about **plus 57%**.

> **Aha!** Look at what drives the result. Each **one hour per week** of net time across 300 engineers, at 60% realisation, is worth about **$712,800** a year. The **entire** year-1 token bill is $396,000. Alok's review tax was worth more than the model bill. That's why the review redesign is the most valuable ROI work in this chapter, and why arguing about model prices is mostly a distraction.

> **Enterprise tip:** Year 1 of a platform almost always looks like break-even or worse, because the platform team, enablement and legal review are front-loaded. Say so **before** the board asks. Then judge year 1 on leading indicators (lead time, review health, survey trends) and the year-2 case.

> **Boundary check:** the model is only as good as its weakest input: gross hours saved, which people overestimate when they self-report, hence the triangulated Source column. It also leaves out hard-to-price effects (faster onboarding, skills that fade); name them in words beside the numbers.

**Edge cases and exceptions:**

- **Cash versus capacity.** Only the contractors not hired (about $750,000) are cash. If finance asks for "savings", show that line alone and the rest as capacity.
- **Quality costs arrive late.** A defect added in quarter 3 may surface next year, so revisit the quality adjustment each quarter.

> **Mini-challenge:** after the review redesign, extra review hours in the expected case fall from 1.2 to 0.6 per engineer per week. Everything else stays the same. Using row R4 from the blueprint, what happens to expected year-1 ROI?

<details><summary>Answer</summary>

Net hours rise from 3.0 to 3.6. Each net hour per week is worth $712,800 at 60% realisation, so 0.6 hours adds about $427,680. Net benefit moves from minus $293,600 to about plus $134,080, and ROI from minus 12% to about **plus 5.5%**. Halving the review tax turns year 1 from a loss into a small gain without touching the model bill.

</details>

### A worked ROI model for SwiftLaunch

At six engineers plus Uday, the maths is simpler, and the real question isn't the ROI percentage. It's Leela's question: **should we still hire?**

**In plain English:** for a small team the useful output isn't a percentage. It's a decision about the next big spend, here a hire. **The everyday analogy:** a food-truck owner thinking about a second fryer. If the queue is at the till, a second fryer just makes more chips go cold. She needs to know where customers wait before she spends.

| Item | Value |
|---|---|
| Claude spend (hard cap) | $1,500 a month, so $18,000 a year |
| Setup and upkeep of context (Nupur's `CLAUDE.md` work, Tara's settings) | About 100 hours a year at $75, so $7,500 |
| **Total cost** | **$25,500** |
| Net hours saved per engineer per week, after the fixes below | 4 |
| Value (7 engineers times 4 hours times 46 weeks times $75) | $96,600 |
| **ROI** | **Value about 3.8 times the cost**, so net benefit over cost (the ApexBank formula) is about plus 279% |

That looks great. But look at the constraint: 61% of lead time was waiting for Pranav's review, and a third of the work came back. More generated code doesn't fix either. So you send Pranav three changes:

1. **Spread review.** Nupur and Ojas become required reviewers for front-end and payments respectively. Pranav reviews only architecture and T2 paths.
2. **Shrink PRs and work spec-first.** Leela's one-liners become three-line specs with acceptance criteria before any agent starts ([Chapter 3](#agentic-requirements)).
3. **Keep the hire, change the job description.** The constraint is review and product judgement, not typing. Hire a senior engineer who reviews well and can mentor Uday, not another pair of hands.

Six weeks later: median lead time 1.6 days, deploys per week up from 9 to 22, change failure rate down from 14% to 9%, rework down from 34% to 15%. Leela keeps the hire. She also deletes the "AI-written code" tile from her dashboard.

> **Small team tip:** In a team of seven, one person's review time **is** the system. Measure the share of lead time spent waiting for review. If it's over half, more agents will make things slower, not faster.

And Uday? Ojas sets one rule for him and anyone else in their first six months: before you open a PR, explain the change to a teammate or to a recording without the agent open. If you can't, it isn't ready. Uday hates it for two weeks. By month 8 he's the one who spots a missing idempotency key in Chirag's agent's PR.

Notice what the SwiftLaunch sum leaves out: a realisation factor. Apply ApexBank's 60% and value falls to about $57,960, still more than twice the cost (about plus 127% on the same formula). The conclusion survives a harsher assumption, which is the test a small-team estimate should pass.

> **Boundary check:** at seven people, one holiday or one big customer escalation moves every number, so read these as directions over four-week windows. And founders' time isn't in the cost table: Pranav's review hours and Leela's spec-writing are often the scarcest hours at a startup. Count them in the decision even if they're not in the sum.

### Girish's board update

**In plain English:** a board update is a decision document, not a celebration: what was spent, what changed, what it's worth, what could go wrong and what you're asking for, on one page a director can read in three minutes. **The everyday analogy:** a house surveyor's report. You trust it because it lists the problems; one that only says "lovely house" sends you to a second surveyor.

Two weeks before the board, Girish sends you his draft. The headline is "58% of ApexBank code is now written by AI." You sit down with him and rewrite it together into one page:

| Section | What it says |
|---|---|
| **Headline** | Agentic development is live for 300 engineers on a zero-trust platform. Year 1 is near break-even by design. Year 2 is projected strongly positive. Delivery is faster, and quality has recovered after a dip we caught and fixed. |
| **What we invested** | $2.4M in year 1: 16% model usage, 49% platform team, 24% enablement, 11% infrastructure and review. |
| **What changed** | Median lead time for changes down from 9.5 to 6.1 days. Deployment frequency up 40%. Change failure rate rose from 11% to 12.5%, then fell to 10% after the review redesign. Recovery time unchanged. Developers who say agents make their work better rose from 34% to 52%. |
| **What it's worth** | Expected year-1 ROI of minus 12% (range minus 58% to plus 50%). About $750,000 of year-1 value is cash: contractors not hired. Year 2 expected plus 57% as costs stay flat and usage doubles. |
| **Risks and controls** | Zero-trust platform signed off by the CISO and model risk. One Severity 2 near miss (no customer impact) led to a redesign of code review. |
| **What we are not claiming** | Not "% of code written by AI", which measures activity, not value. Not headcount reduction: freed capacity is going into the regulatory and modernisation backlog. Not long-term quality: we have two quarters of data. |
| **What's next** | Wave 3 (350 engineers) over the next two quarters. Ask: approve the wave 3 budget and keep the platform team funded. |

The board meeting runs eleven minutes on this item. One director asks, "So, is it working?" Girish answers: "Delivery is faster, quality dipped and recovered, and year 1 is an investment year. Here's the year-2 case and the indicators we'll report each quarter." The board approves wave 3.

> **Aha!** The "What we are not claiming" row did more for credibility than any other. Boards have seen a lot of AI hype. A sponsor who volunteers the limits of the evidence gets believed about the rest.

> **Boundary check:** the one-pager is a summary, not the evidence. Keep the model, the queries and the survey results ready behind it, because a director or an auditor may ask about any line. And label the year-2 number as a forecast with its assumptions (usage doubling, costs flat), so nobody remembers it as a promise.

> **Mini-challenge:** Girish's first draft had a line: "Agents saved $4,752,000 of engineering time this year." Where does that number come from, and what's wrong with it?

<details><summary>Answer</summary>

It's 300 engineers × 4.0 net hours × 44 weeks × $90: the **optimistic** net hours, with **no** realisation factor and **no** costs subtracted. It takes the best case, assumes every freed hour shipped something and ignores the $2.4M spent. The honest version is the range: realised value of $1.2M to $3.6M against $2.4M of cost.

</details>

### The anti-pattern catalogue

Here are 28 ways agent rollouts go wrong, grouped by where they bite. Each has a symptom you can spot, the usual cause and the fix.

**In plain English:** an anti-pattern is a mistake that looks like a good idea at the time. Naming them lets a team say "that's mega-PRs again" in two words instead of rediscovering the problem in a post-incident review.

**The everyday analogy:** a pilot's list of known traps. Pilots don't learn about icing by flying into it; they learn the warning signs on the ground, and a checklist reminds them at the moment it matters. Where the analogy breaks: aviation checklists have been tested for decades, while agent practice is a few years old, so expect this list to change.

#### Operating agents

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **YOLO mode on laptops** | Agents run any command unprompted on machines with production credentials | Bypass mode set as a personal default "because prompts are slow" | Managed settings that disable bypass and auto modes; bypass only in disposable sandboxes ([Chapter 9](#agentic-enterprise)) |
| **One-shot mega-prompts** | "Build the referrals feature" produces 40 files of plausible slop | No spec, no plan, no checkpoints | Spec first, plan mode, small steps with a human checkpoint after the plan ([Chapter 3](#agentic-requirements)) |
| **Parallel agents without isolation** | Two agents overwrite each other's changes; flaky "works on my branch" bugs | Several sessions in one working copy | Git worktrees or separate containers per agent ([Chapter 5](#agentic-coding)) |
| **Self-healing CI without limits** | A pipeline agent loops for hours, or edits tests until they pass | No turn, budget or scope limits; tests writable by the fixer | `--max-turns`, `--max-budget-usd`, deny edits to test files in the fix job, a human after N attempts ([Chapter 6](#agentic-testing-review)) |
| **Secrets in context** | `.env` values appear in transcripts, logs or PR descriptions | The agent can read secret files; secrets live in files at all | Deny rules for secret files, managed identity and Key Vault, secret scanning with push protection |

#### Context and configuration

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **`CLAUDE.md` bloat** | A 2,000-line `CLAUDE.md`; agents follow half of it; rules contradict each other | Every incident adds a rule; nothing is ever removed | Keep the root file short, move detail into path-scoped rules and skills, prune every quarter ([Chapter 4](#agentic-context)) |
| **Copy-pasted `CLAUDE.md`** | Rules about frameworks the repo doesn't use | Copied from a blog or another team | Generate a draft with `/init`, then edit it to fit the real repo |
| **MCP sprawl** | 40 MCP servers, overlapping tools, slow sessions, unknown owners | Anyone can add a server | An allow-list in managed settings, an owner for every server, quarterly review ([Chapter 11](#agentic-security)) |
| **Auto-updating models in regulated paths** | Behaviour changes overnight with no code change | Deployments set to "latest" | Pin deployment versions; upgrade deliberately behind evals |
| **No evals** | "Did the new `CLAUDE.md` help?" Nobody knows | Prompts, skills and settings changed without tests | Golden tasks and regression evals for context changes ([Chapter 12](#agentic-evals)) |

#### Review and quality

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **Mega-PRs** | 1,000-line PRs approved in minutes | No size policy; agents happily write everything at once | Soft 400, hard 800 reviewable lines; stacked PRs |
| **AI reviewing AI with no human** | Agent-written code approved by an agent reviewer, merged, nobody read it | Review automation seen as a replacement, not a filter | Agent review filters and annotates; a human approves T1 and above |
| **Rubber-stamp approvals** | Large PRs approved in under two minutes | Review overload; one hero reviewer | Review budgets, rotas, owner groups, rubber-stamp signal on the dashboard |
| **"The agent tested it"** | Tests exist but assert nothing useful | Tests written after the code, by the same agent, to pass | Test-first evidence, acceptance criteria mapped to tests, mutation testing for T2 |
| **Scaling generation, not verification** | PR volume triples; review time and change failure rate rise | Investment in writing code but not in checking it | Fund the review redesign before (or with) the rollout |
| **Auto-merge on weak tests** | A "safe" category merges a breaking change | Categories defined loosely; thin test coverage | Narrow, path-based T0 definitions, canary deploys, weekly sample audits |

#### Cost and security

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **Budget-less API keys** | A surprise bill after a weekend loop | Keys with no limits; no per-team quotas | Gateway token quotas, `--max-budget-usd` on headless jobs, budget alerts |
| **Shadow AI** | Code pasted into personal accounts | The approved path is slow or missing | A fast paved road; clear policy; block what you must, but make the approved path easier |
| **Over-restriction** | So many prompts and denials that nobody uses the tool | Every risk treated as maximum risk | Tier controls by blast radius; allow the safe, common commands; review the deny list with users |

#### People and organisation

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **Mandate without enablement** | "Everyone must use AI by quarter 2"; usage spikes, then quality drops | Tool targets without training, time or context | Opt-in waves, protected learning time, mandate outcomes not tools |
| **Juniors who can't debug** | Fast PRs, but nobody can explain them during an incident | Juniors skip the struggle that builds understanding | "Explain it without the agent" before PRs, pairing, debugging katas with agents off |
| **The hero champion** | One enthusiast answers every question and burns out | Champion role unofficial and unrotated | A network with official time, recognition and rotation |
| **Pilot purgatory** | The pilot never ends; no decision is ever made | No exit criteria | Define success, failure and the decision date before the pilot starts |
| **"The AI wrote it"** | Nobody owns a bug in agent-written code | Accountability blurred by the tool | The committing engineer is the author of record, always |
| **Tool-of-the-month churn** | A new tool every few weeks; nothing gets good | Chasing novelty instead of building context and skill | Standardise on one stack; evaluate new tools on a schedule with evals |

#### Measurement

| Anti-pattern | Symptom | Cause | Fix |
|---|---|---|---|
| **Metrics theatre** | "% AI-written" and lines of code on the executive dashboard | Activity is easy to count | DORA plus SPACE plus rework and escaped defects |
| **Individual leaderboards** | Token or PR leaderboards; people split PRs to climb them | Measuring individuals, not systems | Team-level metrics only, with a written telemetry promise |
| **Judging too early** | The programme is cancelled in month 2 because productivity dipped | Every new practice has a learning dip before it pays off | Expect the dip, measure leading indicators, decide at a pre-agreed date |

> **Try this yourself:** pick the five anti-patterns from this list that you've seen in real life. For each, write down which of the nine review changes or which chapter's blueprint would have prevented it. If none would, you've found a gap worth telling your platform team about.

> **Boundary check:** the catalogue lists symptoms, and one symptom can have several causes. A rising change failure rate could be mega-PRs, weak tests or a deploy pipeline problem that has nothing to do with agents. Confirm the cause before applying the fix, and add your own rows when a post-incident review names a new pattern.

**Edge cases and exceptions:**

- **Fixes that collide.** More controls (the YOLO fix) can tip into over-restriction. Tune by blast radius.
- **A fix that becomes the next anti-pattern.** Adding a `CLAUDE.md` rule after every incident is how bloat starts. Each new rule should name the rule it replaces, or a date to review it.

> **Mini-challenge:** a team's PR count doubles in a month, its median PR shrinks to a dozen lines, and change failure rate rises. Which two anti-patterns are most likely, and what's your first question?

<details><summary>Answer</summary>

**Individual leaderboards** (people splitting PRs to climb a chart) and the **metrics theatre** that put them there, as in the leaderboard war story below. Ask: "Is any number about individuals being shown or discussed?" If so, take it down first. The splitting stops once nobody is rewarded for it.

</details>

## Small team vs enterprise: the trade-offs

### SwiftLaunch

| | SwiftLaunch (7 engineers) |
|---|---|
| **Challenges** | One person's review time is the whole system. Activity numbers look amazing and fool the CEO. A junior is learning with agents. No time for heavy process. |
| **Available solutions** | 1. Spread review across three owners with `CODEOWNERS`. 2. A PR size check and risk tiers in GitHub Actions. 3. Auto-merge for docs and tests only. 4. A four-number dashboard: lead time, waiting share, rework, change failure rate. 5. A short survey every quarter. |
| **How to choose** | Fix the biggest wait first. If more than half of lead time is waiting for review, spread review before anything else. Add auto-merge only once tests are trusted. |
| **Advantages** | Cheap and fast. Everyone sees the same four numbers. The hire decision rests on evidence. |
| **Disadvantages** | Small samples make metrics noisy week to week; look at four-week trends. Owners on a team of seven overlap heavily. |
| **Hidden costs** | Nupur's and Ojas's review time (it's real work, so plan for it). Uday's slower path to mastery while he learns to explain before he ships. |

### ApexBank

| | ApexBank (about 650 engineers) |
|---|---|
| **Challenges** | Review volume up 300%. Hero reviewers burning out. A quarter of developers resent the change. A board that wants ROI. Regulators who want named approvers. |
| **Available solutions** | 1. The nine-part review redesign. 2. ADKAR-based change plan with a champions network. 3. DORA plus SPACE plus rework and escaped defects, compared against control teams. 4. An ROI model with ranges. 5. The anti-pattern catalogue as a quarterly health check. |
| **How to choose** | Do the review redesign **before** each new wave, not after. Fund enablement as a line item, not as goodwill. Report ranges and leading indicators until year 2. |
| **Advantages** | Sustainable review load. Evidence the board believes. Sceptics turned into owners of quality. |
| **Disadvantages** | More process on paper (tiers, templates, rotas). Year-1 ROI looks weak. Survey fatigue if you over-ask. |
| **Hidden costs** | Champions' time (10% of 20 people is two full-time engineers). Data engineering for the metrics pipeline. Retraining owners. Leadership time to repeat the telemetry promise until people believe it. |

> **How to choose:** find the slowest step between "idea" and "running in production", and spend your effort there. Agents speed up writing code. If writing code wasn't your bottleneck, the agent's gains will pile up in front of whatever was.

> **Mini-challenge:** a 60-engineer scale-up asks which column to copy. It has one platform engineer, a SOC 2 audit next quarter and review queues averaging two days. What would you take from each?

<details><summary>Answer</summary>

From SwiftLaunch: the four-number dashboard, owner groups in `CODEOWNERS` and a simple size check, because one platform engineer can't run ApexBank's full process. From ApexBank: risk tiers and written evidence in the PR template, because the auditor will ask who approved what and why. Skip the board-level ROI model and a big champions network; three champions and a quarterly survey are enough at 60 people.

</details>

## The Claude + Azure blueprint

### 1. SwiftLaunch: `CODEOWNERS`, a ruleset and a PR size check (GitHub)

**In plain English:** three files make GitHub enforce the review policy: who owns which folders, what `main` requires, and a check that measures size and risk on every PR. **The everyday analogy:** keycard zones in an office. Anyone can walk into the kitchen (docs and tests), but the server room needs IT's card. The door checks the card, so nobody has to remember the rule.

Three owners instead of one, and docs and tests with no owner, so they can auto-merge:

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

A ruleset on the default branch that requires code-owner review, resets approvals on new pushes, and requires the size check. The shape follows GitHub's rulesets API; check the current schema, and check that your plan allows code-owner review with a zero approval count.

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

`require_last_push_approval` matters more with agents than without them: whoever pushed last can't be the one who approves, so an engineer can't push an agent's final change and approve it in the same breath.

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

Turn on "Allow auto-merge" in the repo settings for the last step to work. GitHub only merges when every required check and rule is satisfied, so auto-merge never skips a gate; it just stops a human from having to click the button.

> **Boundary check:** `CODEOWNERS` uses the **last** matching pattern, so a broad line near the bottom silently overrides a careful one above it. Unowned paths need zero approvals under this ruleset. That's the point for T0, but any folder you forget to own becomes T0 by accident.

**Edge cases and exceptions:**

- **Binary files and renames.** `git diff --numstat` prints `-` for binary files, which `awk` counts as zero, and a pure rename counts as no lines. A PR that swaps a large binary looks empty, so flag binary changes outside an allow-list.
- **Auto-merge stays armed.** If the agent pushes an `apps/api/` change to a PR that already has auto-merge on, it usually stays on. The code-owner rule is what saves you: the new path needs an owner's approval before GitHub will merge.

> **Mini-challenge:** an agent opens a PR that deletes 30 assertions from `tests/refund.test.ts` and changes nothing else. Can it reach `main` without a human reading it?

<details><summary>Answer</summary>

Yes, with one careless click. The tier check counts 30 deleted test lines (the limit is under 20), so the PR stays T1 and auto-merge isn't switched on. But `/tests/` has no owner and the ruleset requires zero approvals, so once the checks pass anyone with write access can merge it unreviewed. Close the gap with a gate, not a habit: a required check that fails at 20 or more deleted test lines until a code owner adds a reviewed label, or an owner for `/tests/`, accepting that test-only PRs then need one approval.

</details>

### 2. ApexBank: branch policies and PR checks (Azure Repos and Azure Pipelines)

Azure Repos has no `CODEOWNERS` file. Required-reviewer policies with path filters do the same job.

**The everyday analogy:** the two-person rule on a bank vault. One person can't open it alone, and the second key belongs to a different team. The branch policy is the vault door: it doesn't care how trusted the first person is.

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

Check how your organisation references Entra groups in `--required-reviewer-ids`. One more Azure Repos detail: the approver-count policy applies to the whole branch, so on Azure Repos "T0 auto-merge" means **auto-complete**. The pipeline sets the PR to complete itself, and the rota reviewer's approval is a one-click confirmation that it really is T0. Repos that hold nothing but docs can run fully unattended. Check whether newer policy options let you scope approval counts by path.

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

The self-hosted agents need the Azure CLI with the `azure-devops` extension installed in their image, because they can't download it at run time. The build service identity needs permission to update PRs, and it still can't **approve** one.

> **Boundary check:** branch policies protect only the branches you set them on; a hotfix branch without them is a side door. And they can't tell a careful approval from a rubber stamp. That's what the review-load metrics are for.

**Edge cases and exceptions:**

- **Moved folders escape.** Path filters are literal patterns. Move `/src/Settlement` under `/src/Payments/` and the T2 policy silently stops applying. Re-run the policy script in the same PR that moves code.
- **Automation that votes.** If the agent review job runs as an identity allowed to vote, its approval could count towards the minimum. Let automation comment, never approve, and exclude it from review-load queries.

### 3. The pre-review subagent and the PR rules in `CLAUDE.md`

**In plain English:** rules every agent reads before opening a PR, plus a read-only reviewer agent that checks the branch against its spec and writes a report for the human. **The everyday analogy:** a first officer's walk-around before a flight. She checks tyres and fuel caps so the captain can focus on decisions only a captain makes, and the captain still signs the log.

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

The pre-reviewer, delivered through the private plugin marketplace:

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

Step 4 exists because of the rounding incident. It wouldn't replace Alok's judgement. It would have put the one line that mattered at the top of his screen.

> **Boundary check:** the pre-reviewer is a filter, not a verdict. It can share the blind spots of the agent that wrote the code, and a clean report proves nothing. It must never approve, and "no Must fix items" is never permission to skim a T2 change.

**Edge cases and exceptions:**

- **Read-only by prompt, not by tool.** `disallowedTools` removes Edit and Write, but `Bash` can still change files (`sed -i`, `git checkout`). Pair it with permission rules that allow only read commands such as `git diff` and `git log`, or run it where the working copy is read-only.
- **Turn limits on huge diffs.** At 30 turns, a very large diff may not be read in full. Tell it to head the report "partial review" when it runs out, so silence never looks like approval.

### 4. A PR template with AI disclosure and evidence

**In plain English:** the template asks the author to do the reviewer's first twenty minutes: what changed in their own words, the risk tier, how much an agent wrote, the evidence, and where to look first. It works like a nurse's shift handover: "bed 4, new insulin dose, check her sugar at 2 a.m." points attention at the risk.

Put it at `.azuredevops/pull_request_template.md` in Azure Repos or `.github/pull_request_template.md` on GitHub.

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

The "Reviewer guide" section is the cheapest review accelerator there is. The author (helped by the agent) knows where the risk is. Saying so up front saves the reviewer twenty minutes of searching.

> **Enterprise tip:** treat disclosure as a **segment**, never a score. Use it to compare rework and change-failure rates between agent-authored, AI-assisted and unassisted PRs. Never put "share of agent-authored PRs" on a dashboard as a goal.

> **Boundary check:** a template can't make anyone honest; an agent can fill in "in your own words" as easily as it writes code. Its value is that a false claim becomes a visible, deliberate act that reviewers can spot-check.

### 5. Review-load metrics

**In plain English:** four queries turn PR events into system-health signals: how concentrated review is, how long PRs wait, how often big PRs are approved suspiciously fast, and how PR size is trending. Think of the waiting-time board in an emergency department: it judges no doctor, it shows the shift manager where patients are piling up.

Here's where each team's review data comes from before any query runs:

```mermaid
flowchart LR
  subgraph apex["ApexBank"]
    ado["Azure DevOps<br/>PR and vote events"] -->|"service hooks"| fn["Azure Functions<br/>a small ingestion function"]
    fn -->|"Logs Ingestion API"| la["Log Analytics<br/>two custom tables"]
    la --> kql["KQL queries<br/>load, first review, rubber stamps"]
  end
  subgraph swift["SwiftLaunch"]
    gh["GitHub API<br/>PRs, reviews, changed files"] -->|"nightly job"| pg["PostgreSQL<br/>pr, pr_review, pr_file"]
    pg --> sql["SQL queries<br/>load, waiting share, rework"]
  end
```

**ApexBank (KQL).** Azure DevOps service hooks send PR and vote events to a small Azure Function, which writes them to two custom tables in Log Analytics through the Logs Ingestion API. Table and column names are ApexBank's own.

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

**SwiftLaunch (SQL on its PostgreSQL).** A nightly job copies PRs, reviews and changed files from the GitHub API into three tables: `pr`, `pr_review` and `pr_file`.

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

**Reading query 1 for one team-week (illustrative).** Six Settlement reviewers did 22, 15, 9, 4, 3 and 2 reviews: 55 in total, 46 by the top three, so `Top3SharePct` is 83.6. That's a hero team in all but name. After rotas and owner groups, the same 55 reviews might split 14, 12, 10, 9, 6 and 4: the top three do 36, a share of 65.5, and nobody burns out.

> **Boundary check:** these signals measure timing and volume, never review quality, and never individuals. The rubber-stamp query is a lower bound, and `dcount()` in KQL is an estimate (very close at these sizes; check the docs for its accuracy levels).

**Edge cases and exceptions:**

- **Unreviewed PRs vanish from query 2.** The left-outer join leaves PRs with no vote yet with an empty `FirstVote`, percentiles skip empty values, and the longest waits drop out, so the p90 looks better than reality. Use `coalesce(FirstVote, now())` to count them as still waiting.
- **Votes reset on push.** One reviewer may approve the same PR three times. Query 1's `dcount(PrId)` handles it; a plain `count()` would triple it.

### 6. A developer-experience survey template

**In plain English:** a short, repeated survey is the only early warning for the Satisfaction and well-being side of SPACE, like a routine blood-pressure check: one reading says little, the trend says a lot.

Run it quarterly, anonymously, with the same questions every time so trends mean something. Use a five-point scale from "strongly disagree" to "strongly agree" unless shown otherwise.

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
| 10 | I can stay focused on one task for long stretches. | Efficiency and flow |
| 11 | Waiting for reviews or builds blocks me less than last quarter. | Efficiency and flow |
| 12 | I could debug the code my agent wrote without the agent's help. | Skills (an addition to SPACE) |
| 13 | I have enough time to learn these tools properly. | Skills |
| 14 | The one thing that would make agents more useful here is... (free text) | All |
| 15 | The one thing we should stop doing is... (free text) | All |

The rules that make people answer honestly:

- Report only groups of five or more people.
- Publish the results within two weeks, including the bad ones.
- Pick the top three problems and say what you'll do about each.
- Never add a question you aren't prepared to act on.

> **Boundary check:** surveys measure perception, not time, so questions 6 and 7 are context beside telemetry, never the ROI input alone. For question 3 agreeing is bad news: flip its scale before averaging.

### 7. The ROI spreadsheet layout

One sheet, four blocks, three scenario columns. Every input has an owner and a source, so anyone can challenge it.

| Row | Item | Formula or source | Conservative | Expected | Optimistic |
|---|---|---|---|---|---|
| I1 | Engineers in scope | Input (HR) | 300 | 300 | 300 |
| I2 | Fully loaded cost per hour | Input (Finance) | $90 | $90 | $90 |
| I3 | Working weeks per year | Input (HR) | 44 | 44 | 44 |
| I4 | Model cost per engineer per month | Showback (Bhavna) | $110 | $110 | $110 |
| C1 | Model usage | `=I1*I4*12` | $396,000 | $396,000 | $396,000 |
| C2 | Platform team | Input (Madhav) | $1,200,000 | $1,200,000 | $1,200,000 |
| C3 | Infrastructure | Cost Management | $180,000 | $180,000 | $180,000 |
| C4 | Enablement | Training plus champions time | $576,000 | $576,000 | $576,000 |
| C5 | Legal and model-risk review | Input (Rekha) | $80,000 | $80,000 | $80,000 |
| C6 | **Total cost** | `=SUM(C1:C5)` | $2,432,000 | $2,432,000 | $2,432,000 |
| B1 | Gross hours saved per engineer per week | Time sample, survey, telemetry | 4.0 | 5.0 | 5.5 |
| B2 | Extra review hours per engineer per week | Review-load query | 1.4 | 1.2 | 1.0 |
| B3 | Rework hours per engineer per week | Rework query times average fix time | 0.6 | 0.8 | 0.5 |
| B4 | Net hours | `=B1-B2-B3` | 2.0 | 3.0 | 4.0 |
| B5 | Realisation factor | Roadmap delivered versus plan | 50% | 60% | 75% |
| B6 | Realised value | `=I1*B4*I3*I2*B5` | $1,188,000 | $2,138,400 | $3,564,000 |
| B7 | Quality adjustment | Change in failed changes times cost per failure | minus $160,000 | $0 | $80,000 |
| R1 | Net benefit | `=B6+B7-C6` | minus $1,404,000 | minus $293,600 | $1,212,000 |
| R2 | ROI | `=R1/C6` | minus 58% | minus 12% | 50% |
| R3 | Run cost per merged PR | `=(C1+C3)/merged PRs` (82,800 a year) | $6.96 | $6.96 | $6.96 |
| R4 | Value of one net hour per week | `=I1*1*I3*I2*B5` | $594,000 | $712,800 | $891,000 |

All figures are illustrative. Row R4 is the one to show leaders: it says how much each hour of review tax or rework costs, in money they recognise.

> **Boundary check:** a spreadsheet makes guesses look precise, so keep the three scenario columns: the range is the honest answer. Watch R3 in particular. It divides run cost by merged PRs, so when the redesign makes PRs smaller and more numerous, cost per PR falls even though nothing got cheaper. Read it next to median PR size.

### 8. A 90-day change plan for ApexBank

**In plain English:** the plan puts trust first, has the review system ready before more volume arrives, and grounds the board update in twelve weeks of evidence, the way a wedding planner books the caterer before the invitations go out.

| Weeks | Workstream | Actions | Owner | Done when |
|---|---|---|---|---|
| 1 to 2 | Baseline and trust | Baseline DORA, review load and rework. Run the survey. Publish the signed telemetry promise. Remove "% AI-written" from every dashboard. | You and Madhav | Baselines published; promise signed by Girish, Shalini and HR |
| 1 to 2 | Champions | Name 20 champions (10% time, in their objectives). Start two office-hour slots a week. | Sachin | Every wave team has a named champion |
| 3 to 4 | Review redesign v1 | Size check in warning mode. Risk tiers and path policies. Review rotas. PR template. Owner groups replace single owners. | Alok and Madhav | Every wave repo has tiers and a rota |
| 3 to 4 | Agent self-checks | Ship the pre-reviewer subagent and the PR rules through the private marketplace and managed `CLAUDE.md`. | Madhav | Pre-review report on 80% of new PRs |
| 5 to 6 | Enforcement | Size check blocks at 800 lines. T0 auto-complete in five pilot repos. First demo day, including one failure story. | Alok and Sachin | Median PR size under 300 lines |
| 7 to 8 | Listen and fix | Pulse survey (five questions). Fix the top three friction items. Spec-first required for T2. | You | Top three fixes shipped and announced |
| 9 to 10 | Next wave | Opt-in wave 3 teams onboard through the paved road, after their repos get tiers and rotas. Rotate the first champions. | Madhav and Sachin | Wave 3 teams have a first merged agent PR |
| 11 to 12 | Readout | ROI model v1 with ranges. Board update. Decide wave 4 and the review-redesign backlog. | You, Bhavna and Girish | Board update delivered; wave 4 decision recorded |

The same plan on a calendar, so the parallel workstreams show:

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
| 1 | `CODEOWNERS` with three owners; Leela's dashboard replaced with the four numbers | Pranav and Tara |
| 2 | Size check and tiers in GitHub Actions; the PR template; "explain it without the agent" rule for Uday's first six months | Tara and Ojas |
| 3 | Three-line specs with acceptance criteria before any agent work; auto-merge for docs and tests | Leela and Nupur |
| 4 | First survey; re-measure the four numbers; decide the hire's job description | Pranav |

> **Boundary check:** the plan assumes no major incident or change freeze lands in the twelve weeks. If one does, slip the next wave, never the review redesign: adding teams to an unready review system is exactly how week 5 happened.

### Guardrails checklist

- [ ] Review capacity is planned **before** each rollout wave, not after the queue explodes.
- [ ] PR size limits: a warning at 400 reviewable lines and a block at 800, with a labelled exception path.
- [ ] Risk tiers by path, with owner **groups** of at least three people, never a single owner.
- [ ] Every T1-and-above PR links a spec and maps acceptance criteria to tests.
- [ ] Agents run self-checks and a pre-review before a PR leaves draft.
- [ ] Auto-merge only for narrowly defined T0 changes, with weekly sample audits.
- [ ] WIP limits and review rotas are in place, and review time is protected on calendars.
- [ ] Review load, time to first review and the rubber-stamp signal are on a team dashboard.
- [ ] The telemetry promise is written, signed and repeated. No individual leaderboards.
- [ ] DORA, SPACE, rework and escaped defects are measured, with control groups where possible.
- [ ] No "% AI-written" or lines-of-code metric on any leadership dashboard.
- [ ] The ROI model shows ranges, sources and the double-counting rule.
- [ ] Champions have official time, recognition and rotation.
- [ ] Juniors explain their changes without the agent before opening a PR.
- [ ] The anti-pattern catalogue is reviewed as a health check every quarter.

## War stories

> **Production war story: the leaderboard.** A mid-size software company (a pattern seen in many places) put "AI-assisted PRs per engineer" on a team-room screen to celebrate adoption. Within a month, PR count rose 2.5 times and the median PR shrank to a dozen lines. Related changes were split across PRs that deployed separately, so half-finished features reached production, and change failure rate rose. The leaderboard came down in week 6. **Lesson:** any number you display will be optimised. Display outcomes at team level, never activity at individual level.

> **Production war story: the "test cleanup" that wasn't T0.** In month 7, SwiftLaunch's agent opened a PR titled "Remove redundant assertions in refund tests". It touched only test files, so the first version of the tier check called it T0 and auto-merged it. Three weeks later, a change to partial-refund rounding shipped green, because the assertion that would have caught it was one of the 30 "redundant" ones. Ojas found it from a customer email. **Lesson:** deleting assertions is a change to your safety net, not a test-only chore. That's why the tier check above counts deleted test lines, and why the `CLAUDE.md` rules say to call out weakened tests.

> **Production war story: the hero champion.** During ApexBank's pilot, one payments developer became everyone's unofficial agent help desk. Questions arrived in chat at all hours, nobody counted the time, and their own delivery slipped. By the end of the pilot they had quietly stopped answering, and two teams' adoption stalled overnight. **Lesson:** champions are a **network** with official time, recognition in performance reviews and rotation, not a person.

## Interview corner

**1. PR volume tripled after an agent rollout and your best reviewers are burning out. What do you do?**
Treat review as the bottleneck it is. Enforce smaller PRs, make agents run self-checks and a pre-review, tier review by risk with owner groups instead of single owners, require spec links so reviewers check intent, auto-merge only narrow low-risk categories with strong tests, add WIP limits and rotas, and measure review load. More rollout questions are in [Tier 2](#agentic-interview-tier2).

**2. How would you measure the ROI of agentic development?**
Count all costs, including the platform team, enablement and review time, not just tokens. Measure gross time saved, subtract extra review and rework, and apply a realisation factor for capacity that actually ships. Track DORA and SPACE alongside rework and escaped defects, compare with control teams, and present a range. See [Tier 3](#agentic-interview-tier3) for the board-level version.

**3. Why is "% of code written by AI" a bad metric?**
It measures activity, not value. It says nothing about whether the code was correct, kept or useful, it rewards verbosity, and it's trivial to game. Use it, if at all, as a segment to compare quality between agent-authored and other changes.

**4. A team of senior engineers refuses to use agents. How do you handle it?**
Find out which kind of resistance it is: fear, craft identity, a bad first experience or overload. Don't mandate. Give them ownership of the things they care about (review standards, `CLAUDE.md`, skills and evals), fix the context that caused the bad experience, and let opt-in peers show results. Sceptics often become the best quality owners.

**5. When is auto-merging agent-authored PRs acceptable?**
Only for narrowly defined, path-based low-risk categories (docs, test additions without deleted assertions, patch updates from an approved feed), with strong required checks, canary deployment and a regular after-the-fact sample audit. Never for money, auth, data access, regulatory logic or schema changes.

## Check your understanding

1. Alok could do about 25 careful reviews a week, and 140 arrived. What two things can happen, and which happened?

<details><summary>Answer</summary>

The queue grows without limit, or each review gets shallower. Both happened: time to first review reached 3.4 days, and approvals fell to under two minutes.

</details>

2. Why is "% of code written by AI" a poor board metric, and what would you show instead?

<details><summary>Answer</summary>

It measures activity, not value: it says nothing about whether the code was right or kept, and it's easy to game. Show the DORA metrics, rework and escaped defects.

</details>

3. What happens if a PR touches both `docs/` and `src/Shared/Money/`?

<details><summary>Answer</summary>

It's T2: the highest tier wins. It needs a Settlement owner plus a rota reviewer, and it can't auto-merge.

</details>

4. What does the realisation factor stand for, and why does the expected year-1 ROI come out negative?

<details><summary>Answer</summary>

The share of freed hours that turned into shipped work or avoided spend (60% in the expected case). Year 1 carries front-loaded costs (platform team, enablement, legal) against 3 net hours, giving minus 12%.

</details>

5. Agent teams' lead time fell 20%, and so did the control group's. What did the agents do to lead time?

<details><summary>Answer</summary>

Nothing you can measure. Something both groups shared, such as a new pipeline, caused the improvement.

</details>

6. SwiftLaunch spends 61% of lead time waiting for review. Which would you fund first: more agent seats or spreading review?

<details><summary>Answer</summary>

Spreading review. More generated code just lengthens the queue in front of Pranav.

</details>

## Key takeaways

- **Agents move the bottleneck.** Writing code gets cheap; review, trust and deployment become the constraint. Plan for that before each rollout wave.
- **Resistance has causes.** Fear, craft identity, bad first experiences and overload each need a different response, and sceptics make excellent quality owners.
- **Use ADKAR and a champions network:** opt-in waves, office hours, honest demos, protected learning time and official champion time.
- **Redesign review as a system:** small PRs, agent self-checks, risk tiers with owner groups, spec-first intent checks, test evidence, narrow auto-merge, WIP limits, rotas and load metrics.
- **Measure outcomes, not activity.** DORA for delivery, SPACE for people, plus rework, escaped defects and cost per merged PR. Never "% AI-written".
- **ROI is a model with ranges.** Net hours after review and rework, a realisation factor, no double counting, and an honest year-1 versus year-2 story.
- **Tell the board what you're not claiming.** It's what makes the rest believable.
- **Learn the anti-patterns** and check for them every quarter.

Next: ApexBank's platform is governed and its review system is healthy. Now someone hides an instruction in a GitHub issue. On to [Chapter 11 · Agent security and the threat model](#agentic-security).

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
