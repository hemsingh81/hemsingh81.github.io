---
title: Chapter 8 · The small-team playbook, day 1 to day 30
track: Agentic SDLC
date: 2026-12-01
summary: SwiftLaunch's 30-day plan week by week, from a DORA baseline, one shared CLAUDE.md and two volunteers to skills, CI review, budget caps and a junior's onboarding, with what actually happened, a complete starter kit and an honest list of what ApexBank can and can't borrow.
---

## In short

Small teams rarely fail at agentic development for lack of tools. They fail because six people improvise six setups, nobody sets a budget, and nobody measures. A month later, nobody can say whether it worked.

This chapter is SwiftLaunch's 30-day plan, week by week:
- a baseline in week 1;
- one shared configuration;
- volunteers before everyone;
- guardrails before scale;
- a keep, change or stop decision on day 30, backed by numbers.

Each week also says **how it actually went**. SwiftLaunch followed half the plan. The half it skipped is the half that hurt in later chapters. Then Uday joins, and the kit has to work for someone who's still learning. At the end you get a complete starter kit to copy, and an honest list of what ApexBank can borrow.

## The bottleneck

### SwiftLaunch: six engineers, six setups, zero numbers

**Week 1, Friday, 16:00.** PR #412 ([Chapter 1](#agentic-what-is)), the 41-file auth refactor nobody could review, has been closed. "The redo" has started. The print shop's presses thump through the floor as Pranav plugs each laptop into the meeting-room TV in turn. "Show me how you actually use AI. Not how you'd like to. How you did it this week." It takes 40 minutes, and it's worse than he thought:
- **Chirag** clicked "don't ask again" on so many prompts that his agent now runs almost everything unchecked. "Prompts slow me down."
- **Nupur** tried an agent once. It imported the old payments client in three places, and she hasn't opened it since. "It doesn't know our code, and I don't have time to teach it."
- **Ojas** never installed anything. He owns payments, and he doesn't want a tool he doesn't understand anywhere near them.
- **Tara** pastes Azure error messages into a free chat app on her phone. Twice, the paste included a Postgres connection string.
- **Pranav** himself uses a personal API key on his own card. Last Saturday a session he'd left running retried a flaky test for nine hours: **$214**.

Then Leela walks over. "On Monday I'm giving you a budget for this. Before I do, tell me how we'll know if it's working. The investor update goes out at the end of the month, and I want one honest number."

Nobody has one. There's no baseline. And Uday Krishnan, their first junior hire, starts in month 2.

Pranav messages you that evening:

> "Give me a 30-day plan. One page. No platform team, no new hires. Leela will give us a hard monthly budget on Monday, probably around $1,500, all in. By day 30 I want to know whether to double down or back off, and I want Uday walking into something sane."

### ApexBank: "Why can't we do it in 30 days?"

**Month 2.** Pranav posts SwiftLaunch's 30-day plan, mistakes included, on a professional network. Girish forwards the post to Madhav with one line: "A startup did this in 30 days. Why is our plan six months?"

Madhav books an hour with you. He brings a list of reasons ApexBank's rollout can't be SwiftLaunch's:
- **Rekha:** every new AI use case goes through model-risk validation before production use, and the first one usually takes 6–8 weeks.
- **Shalini:** no API keys on laptops. Claude only through Microsoft Foundry with Entra ID and Private Endpoints. Managed settings pushed by MDM to 650 machines. No internet egress from build agents.
- **Bhavna:** every token must land on a cost centre for chargeback.
- **The estate:** 1,400 repos on Azure DevOps, not GitHub, and no shared conventions file anywhere.
- **Scale:** a setting that mildly annoys one SwiftLaunch engineer becomes 650 helpdesk tickets. A risk that hits one PR in fifty at SwiftLaunch hits dozens a week at ApexBank.

Girish's real question, Madhav admits, isn't "why are we slow". It's "**what are we doing that we don't need to, and what are they skipping that we can't?**" That's the question this chapter ends on.

## How the agentic solution works

### Five rules behind the 30 days

1. **Measure before you change anything.** Without a week-1 baseline, you'll never know.
2. **One shared configuration, in the repo, reviewed like code, with a named owner.** Personal tweaks go in gitignored local files.
3. **Volunteers first: a sceptic and an enthusiast, reviewing each other.** Enthusiasts find what's possible. Sceptics find where it fails.
4. **Guardrails before scale.** Settings and budget caps come before skills and CI automation.
5. **Decide on day 30 with data, then keep measuring.** Each practice gets its own verdict, and the measuring goes on a schedule.

**In plain English:** measure first, share one setup, start small with people who'll tell you the truth, add safety before speed, and decide with numbers, then keep checking.

**The everyday analogy:** think of it as starting at a gym. You don't begin with a six-day split and a cupboard of supplements. You weigh in on day 1, go twice a week with a friend who knows the form, add weight only once the form is right, and check the numbers after a month, and every month after that. Where the analogy breaks: at the gym only you get hurt. At SwiftLaunch, bad form lands on customers' checkouts, so the "guardrails before weight" rule matters more, not less.

```mermaid
flowchart LR
  W1["Week 1<br/>baseline, CLAUDE.md, settings<br/>two volunteers"] --> W2["Week 2<br/>stack and budget, three skills<br/>GitHub MCP, PR template"]
  W2 --> W3["Week 3<br/>CI review<br/>tests on demand"]
  W3 --> W4["Week 4<br/>measure and decide"]
  W4 --> D31["Month 2<br/>onboard Uday"]
  W4 -.->|"change or stop"| W1
  W4 -.->|"every month"| M["Scheduled<br/>metrics report"]
```

**Where humans stay in the loop for all 30 days, and why:**

| Decision | Who | Why it stays human |
|---|---|---|
| Approving and merging every PR | A human reviewer; branch protection enforces it | Accountability; the agent can't approve its own work |
| Adding an MCP server or widening permissions | A PR reviewed by two people | Each new tool is a new way in for data and attacks |
| Going over budget | Pranav | Money is a business decision, not a config default |
| Keep, change or stop on day 30 | The whole team, with the numbers | People who don't believe in a practice quietly stop doing it |
| What Uday writes himself | Uday and his mentor | Skills are built by doing, not by watching |

> **Boundary check:** these rules suit a team small enough to sit round one table and trust each other. They assume everyone can see everyone's PRs and that one person can say "stop". Past about 20 engineers, or with outside contractors, "nudges in a shared file" stop being enough, and you need the locks in [the enterprise playbook](#agentic-enterprise).

**Edge cases and exceptions:**

- **A team with no sceptic.** If all six are enthusiasts, appoint one. Give Nupur's job (write down every failure) to whoever is most careful, and rotate it monthly so nobody becomes "the blocker".
- **A team that's already all-in.** If everyone has used agents for months, you can't take a clean "before" baseline. Use the last 90 days anyway, label it "partial adoption", and compare against your own trend rather than an imagined zero.

> **Mini-challenge:** Chirag argues that rule 4 is backwards: "Let's switch on CI review now and add caps when we see the bill." What does the week-2 story say about that, in one number?

<details><summary>Answer</summary>

$63. His uncapped every-push workflow spent about 4% of the monthly budget in one day on a branch nobody merged. Caps cost minutes to add; the first bill without them arrives before anyone looks.

</details>

### Week 1: baseline, one CLAUDE.md, safe settings, two volunteers

**In plain English:** a baseline is a photo of how the team delivers today, taken before anything changes, so that next month you're comparing against a fact instead of a feeling.

**Day 1: take the baseline before anyone changes anything.** Tara runs the metrics script from the blueprint over the last 90 days of GitHub data, and keeps the final four weeks as the "before agents" comparison window. It takes about two hours, and most of that time goes on agreeing definitions, not running code.

**The four DORA metrics.** DORA is the long-running research programme on software delivery performance:

| Metric | Plain-English meaning | How SwiftLaunch measures it from GitHub | The trap |
|---|---|---|---|
| **Deployment frequency** | How often you ship to production | Successful runs of the deploy workflow on `main`, per working day | Counting staging deploys |
| **Lead time for changes** | How long from first commit to running in production | First commit on a PR to the first successful deploy after it merged | Measuring only open-to-merge |
| **Change failure rate** | What share of deploys cause a problem that needs a fix | Merged PRs labelled `hotfix` or `revert`, divided by deploys | Nobody labels hotfixes, so it reads 0% |
| **Failed-deployment recovery time** | How long it takes to recover when a deploy goes wrong (formerly MTTR) | `incident` issues, opened to closed | Closing the issue days after recovery |

**Four supporting numbers:**

| Metric | Why it matters with agents |
|---|---|
| **PR cycle time** (open to merge) | Agents make writing faster. Did the whole flow get faster, or did the queue just move? |
| **Time to first review**, and the share of lead time spent waiting for it | The real bottleneck at most small teams; it's what review fatigue looks like early |
| **PR size** (lines changed, median and 90th percentile) | Agents make big diffs cheap to write and expensive to review |
| **Escaped defects** | Bugs found by customers, labelled `escaped`; the quality counterweight to speed |

From day 1, SwiftLaunch adopts three labels. Every hotfix PR gets `hotfix`. Every production problem gets an `incident` issue that's closed when service recovers. Every customer-found bug gets `escaped`. Without labels, change failure rate is a guess.

**A real-life worked example: one PR, two clocks.** Here's a single baseline-period PR, a waitlist export, as the metrics script sees it:

| Event | When |
|---|---|
| First commit on the branch | Monday 10:00 |
| PR opened | Tuesday 15:00 |
| First human review | Wednesday 16:00 |
| Merged | Wednesday 17:00 |
| First successful deploy after the merge | Thursday 09:30 |

**PR cycle time** (opened to merged) is 26 hours. **Lead time** (first commit to production) is 71.5 hours, about three days. **Time to first review** is 25 of those hours, about 35% of the lead time, close to the baseline's 38%. A team that measured only cycle time would miss the Monday and the Thursday, and those are exactly the days agents change most (writing faster) and least (waiting for deploys).

> **Boundary check:** ninety days of a six-person team is roughly 200 merged PRs and fewer than ten failures. That's enough to see a big shift, not a subtle one. Agree definitions carefully and accept that the numbers are directional; precision you don't have is worse than none.

**Edge cases and exceptions:**

- **One deploy, many PRs.** If three PRs merge before one deploy, they share a deploy time. That's correct for lead time, but it means deployment frequency can fall while lead time improves. Read the two together.
- **PRs that never deploy.** Docs and CI-only changes never reach the deploy workflow, so they have no lead time. The script skips them; say so in the report, or someone will "fix" the denominator.
- **Rebased branches.** A rebase rewrites commit dates but keeps author dates, which is why the script uses `authoredDate`.

**Numbers the team agrees not to report:** lines of code, "percentage of code written by AI", PR count, suggestion acceptance rate and tokens used. Each one rewards the wrong thing:
- Lines of code and PR count reward volume.
- "% written by AI" rewards using the tool, not getting results.
- Acceptance rate rewards accepting.
- Tokens used is a cost, not an output.

(By month 6 Leela had built her own dashboard out of numbers like these. [Chapter 10](#agentic-change-roi) is what happened next.)

> **Aha!** The baseline isn't there to prove AI works. It's there so you can **notice when it doesn't**. DORA's research on AI-assisted development cautions that individual speed-ups don't automatically turn into better delivery, and that bigger batches of change can hurt stability. Your own numbers are the only way to tell which story you're in (see dora.dev).

**Days 1–3: two volunteers, a sceptic and an enthusiast.** The plan pairs **Nupur**, the sceptic, with **Chirag**, the enthusiast, on the auth "redo" from Chapter 1. Nupur holds the pen and Chirag reviews, then they swap. Ojas stays out on purpose: payments are out of scope until the guardrails are proven.

**Day 1: accounts.** No personal accounts or keys for company code. Tara rotates the Postgres password that went into the chat app, and revokes Pranav's personal key from the two scripts that used it.

**Days 1–2: the CLAUDE.md, with an owner.** Generate a first draft with `/init`, then **cut it to under 100 lines**:
- the commands to build, test and lint;
- a map of the folders;
- the conventions that matter most;
- a short "never" list;
- a working agreement: plan first for anything over three files; keep changes under about 300 lines.

Then name an **owner** who reviews it monthly, and accept changes only by PR, each line naming the mistake it prevents. [Chapter 4](#agentic-context) goes deep on context engineering.

> 🔗 **Deep dive:** The four DORA metrics themselves, and how to collect them for any service, are in [Services · Deployments — Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics).

**Day 2: the settings.** `.claude/settings.json` is committed to the repo:
- **plan mode by default**, so new users read before anything changes;
- **deny:** `.env` files, keys, `curl`, `printenv`;
- **ask:** commits, pushes, installs, and edits under `auth/` and `payments/`;
- **allow:** tests, lint and type checks;
- **hook:** a secrets guard before tool calls.

Bypass mode is switched off in the shared file. Personal preferences, such as a different default mode for experienced engineers, go in `.claude/settings.local.json`, which git ignores.

> **Watch out!** A project settings file is a **nudge, not a lock**. Anyone can edit it or override it locally. That's fine for six people who trust each other. At ApexBank, the same rules go in **managed settings** delivered by MDM, where `allowManagedPermissionRulesOnly` and `permissions.disableBypassPermissionsMode` actually lock them.

**Every day: the 10-minute stand-down.** At 16:30 the volunteers answer one question: "What did the agent do today that surprised you?" Every surprise becomes a one-line PR to `CLAUDE.md` or the settings.

**Week 1 exit criteria:**
- The baseline exists, with written definitions.
- Both volunteers have used the setup on real tasks.
- `CLAUDE.md` is under 100 lines and has an owner.
- No secrets have gone into prompts.

> **Small team tip:** pair the **sceptic** with the **enthusiast** and make them review each other. The enthusiast pushes the tool to do real work; the sceptic writes down exactly where it failed. Those notes are your `CLAUDE.md`.

**How it actually went.** The redo was a success: six small PRs, median review time 22 minutes, one real bug caught in review. Nupur's verdict was "I still don't trust it. I trust the process." Tara committed the settings, and the baseline was taken. The one thing that slipped was the **CLAUDE.md owner**. Nobody took the job. The file grew unchecked, pointed agents at the old payments client, and by month 3 contributed to nine double refunds ([Chapter 4](#agentic-context)). Nupur owns it now.

> **Mini-challenge:** the first baseline run reported a change failure rate of 0% (see War stories). Before anyone fixes the labels, which of the four DORA numbers can you still trust, and which is fiction?

<details><summary>Answer</summary>

Deployment frequency and lead time come from workflow runs and commit dates, which don't depend on labels, so they're trustworthy. Change failure rate and recovery time both depend on people labelling `hotfix`, `revert` and `incident`, so both are fiction until the labels exist. That's why the labels start on day 1, before the first "after" number.

</details>

### Week 2: stack and budget, three skills, GitHub MCP, and a PR template

**Stack and budget first.** On Monday Leela sets the cap: **$1,500 a month, all in, CI included**. Choosing how to spend it is a week of work on its own ([Chapter 2](#agentic-stack)). SwiftLaunch's ADR-007 settles it:
- **People** on Claude Code **Team plan seats**.
- **CI and bots** on an API key from a **separate Console workspace** with a **$250** monthly spend limit, plus a $150 workspace for experiments.
- Every workflow capped with `--max-turns` and `--max-budget-usd`, and triggered only by an explicit `@claude` mention or a schedule. Never on every push.

**Three skills.** Not the three most exciting workflows; the three most frequent, found by counting the last 90 days of PRs:

| Workflow | Share of PRs | Why it earns a skill |
|---|---|---|
| Add or change an API endpoint | 31% | The most common task; every engineer did it slightly differently |
| Database migration | 12% | Rare, but behind 40% of the incidents in the baseline period |
| Getting a PR ready for review | 100% | Checks, size, description, disclosure: done every time, done badly when rushed |

A **skill** is a written-down senior engineer: a `SKILL.md` file with instructions, optional scripts, and frontmatter saying when to use it and which tools it may touch. Three rules for writing them:
- **The description is the trigger.** Claude decides whether to use a skill from its `description`, so say exactly when: "use whenever a task adds or modifies a route under `apps/api/src/routes`".
- **Risky skills are human-started.** `/db-migration` has `disable-model-invocation: true`, so it only runs when someone types it.
- **Allowed tools are minimal.** The migration skill can *create* migration files but can't *apply* them.

**In plain English:** a skill is a short, written "how we do this here" that the agent pulls out only when the task matches, so the knowledge is there when needed and out of the way when it isn't.

**The everyday analogy:** the laminated recipe cards on a restaurant's kitchen wall. The head chef doesn't recite every recipe at the start of each shift; a cook takes down the right card when that dish is ordered. Where the analogy breaks: a cook reads the card's title and knows what it's for. The agent decides from the `description` alone, so a vague description is a card nobody can find, and a greedy one is a card that falls into every dish.

**A real-life worked example: the endpoint skill, end to end.** In week 5 (the skills slipped, see below) Nupur asks: "Add an endpoint that returns the waitlist count for a storefront."

1. The task mentions a new route under `apps/api/src/routes`, which matches the `api-endpoint` description, so Claude loads the skill.
2. Step 1 of the skill: it writes the zod request and response schemas and **stops** to show them. Nupur spots that the count should exclude unsubscribed sign-ups and says so.
3. It writes a thin route, one service function and the tests the skill asks for: success, validation failure, unauthorised, plus a unit test for the "exclude unsubscribed" rule.
4. Its report lists one assumption it made rather than read: "storefront IDs are UUIDs". Nupur checks; they are.

The skill turned a 20-minute review into a 6-minute one, because the shape of the PR was the shape every reviewer already expected.

> **Boundary check:** a skill is guidance the model chooses to follow, not enforcement. `allowed-tools` limits what the skill grants, but it doesn't stop a session using other tools under your normal permission rules. Anything that must never happen (applying a migration, reading `.env`) belongs in settings or a hook, not in a skill's prose.

**Edge cases and exceptions:**

- **A greedy description.** "Use for any backend work" loads the skill into tasks it doesn't fit and spends context on every one. Name the folder, the file pattern or the verb.
- **Two skills that both match.** If `api-endpoint` and a later `webhook-handler` skill both claim `apps/api/**`, the agent may pick either. Make descriptions mutually exclusive and say which wins.
- **Skills drift like `CLAUDE.md`.** The reference endpoint `waitlist.ts` changes; the skill still points at the old pattern. Give each skill the same owner and monthly review as `CLAUDE.md`.

> **Mini-challenge:** of the three skills, one contains a rule that really belongs in settings as well. Which rule, and why?

<details><summary>Answer</summary>

`db-migration`'s "Do NOT apply". Applying a migration is irreversible and shared, so it can't rest on the model reading a line of prose. The settings put `Bash(pnpm db:migrate *)` on `ask`, which makes a human the gate even if a session ignores the skill. The skill's job is the *how*; the settings' job is the *never without a human*.

</details>

**GitHub MCP.** A shared `.mcp.json` adds GitHub's remote MCP server, so Claude can read issues, PRs and review comments without anyone pasting them in. Each engineer's token is a **fine-grained personal access token with read access only**. Writing to GitHub stays with `gh` commands that ask first. The rule: **a new MCP server is a PR to `.mcp.json`, reviewed by two people.**

**The PR template.** Every PR declares its AI assistance:
- **none**;
- **AI-assisted**: I designed the approach; an agent wrote some of the code;
- **agent-authored**: an agent wrote most of the code, and I've read every line.

The author writes "what and why" **in their own words, not the agent's**.

Disclosure isn't about blame. It **calibrates the review**. Reviewers read an agent-authored PR differently: they look for invented APIs, over-broad changes and tests that mock away the real behaviour. It also feeds the metrics, because you can compare rework and change failure rates by category.

> **Watch out!** Disclosure only works if it's **blameless**. The first time someone gets teased for "agent-authored", everyone starts ticking "AI-assisted". The person who sets the tone should tick "agent-authored" on their own PRs first, on purpose.

**How it actually went.** The stack decision and the budget caps landed; they're the reason the month stayed in budget. Chirag's every-push experiment (41 runs, $63 in a day) became the cautionary tale behind the "explicit trigger only" rule. GitHub MCP landed. The **skills and the PR template slipped**. The stack decision ate the week, and both felt optional. The PR template finally arrived in month 6, as part of the review redesign in [Chapter 10](#agentic-change-roi), after review queues had doubled.

### Week 3: CI review and test generation

**The plan: Claude reviews every non-draft PR.**

**In plain English:** an AI first-pass reader looks at every PR before a human does, flags what it finds, and never decides anything. The human still approves.

**The everyday analogy:** a proofreader who reads every chapter before the editor does. The editor's time goes on the argument, not the typos. Where the analogy breaks: a proofreader doesn't invent words that aren't in the dictionary; an AI reviewer can confidently flag a bug that isn't there, which is why it advises and never blocks.

It runs through `anthropics/claude-code-action@v1` with strict rules:
- one summary comment, findings ordered by severity, each with a file and line;
- it never approves or requests changes;
- branch protection still requires one **human** approval.

**Test generation on demand, not automatic.** A team member comments `@claude add tests for the referral edge cases` on a PR, and the mention-triggered workflow from ADR-007 writes them to the PR branch. Automatic test generation on every PR sounds good, but it produces tests that assert implementation details, duplicate existing ones and double review time. [Chapter 6](#agentic-testing-review) covers test generation and self-healing builds in depth.

**Every CI job has four caps and a kill switch:**
- `--max-turns` stops loops;
- `--max-budget-usd` stops runaway spend;
- `timeout-minutes` stops hung jobs;
- a `concurrency` group stops pile-ups;
- a repository variable, `AI_CI_ENABLED`, which every AI workflow checks first.

Here's the week-3 plan as one PR's life, with the human gate at the end:

```mermaid
sequenceDiagram
  participant Dev as Engineer
  participant GH as GitHub
  participant Bot as Claude in CI
  participant Rev as Human reviewer
  Dev->>GH: Opens a non-draft PR
  GH->>Bot: Review job starts, if AI_CI_ENABLED is not false
  Bot->>GH: One summary comment, findings by severity
  Dev->>GH: Comments @claude add tests for the referral edge cases
  GH->>Bot: Mention job starts, capped by max-turns and max-budget-usd
  Bot->>GH: Pushes the tests to the PR branch
  Rev->>GH: Reads the diff and the bot's advice, then approves
  Note over GH: Branch protection needs one human approval
  GH->>Dev: Merge allowed
```

**How it actually went.** On-demand tests through `@claude` mentions worked from week 3. **Automatic review on every PR was deferred**. After Chirag's $63 day, Pranav wanted a month of cost data before adding anything that ran on its own. By week 9 the human review backlog had reached two days and hallucinated APIs were breaking the build. The review job arrived then, under pressure ([Chapter 6](#agentic-testing-review)). Pranav's verdict in hindsight: "The cost risk was solved by caps in week 2. Waiting was the expensive choice."

**A real-life worked example: what one review run can cost.** A typical review on Sonnet 5.5 is about $0.18 at list price (the arithmetic is under budget caps below). The job's ceiling is `--max-budget-usd 1.00`, so a confused run that reads the whole repo stops at about five times the typical cost. `timeout-minutes: 15` stops a hung run, and the concurrency group with `cancel-in-progress: true` means three quick pushes to one PR leave one review running, not three. The worst case for one PR is bounded at minutes and a dollar; the worst case for the month is bounded by the $250 workspace limit.

> **Boundary check:** an AI reviewer sees the diff and whatever it chooses to read. It won't notice the migration that *wasn't* added, the feature flag that should exist, or a business rule nobody wrote down. It shortens human review; it doesn't replace the question "is this the right change?"

**Edge cases and exceptions:**

- **Fork PRs.** Workflows on `pull_request` from forks don't get repository secrets, so the review job fails for outside contributors. That's the safe default. Don't "fix" it with `pull_request_target` ([Chapter 11](#agentic-security) explains why).
- **`synchronize` multiplies runs.** Every push to an open PR re-runs the review. That's why 80 PRs became about 130 runs in the cost estimate.
- **Comment loops.** A bot comment that mentions `@claude` can trigger the mention workflow. The blueprint's condition ignores bots and non-members; see the war story.

### Week 4: measure and decide

**In plain English:** week 4 compares the "after" numbers with the "before" ones and asks a separate question about each practice: keep it, change it or stop it?

**The everyday analogy:** a blood test. One number on its own means little; a doctor reads it against your last result and the normal range, and looks for the line that's quietly drifting. Where the analogy breaks: your blood doesn't change because you know it's being tested. Teams do.

On day 28 Tara re-runs the metrics script for days 1–30. Pranav sends a five-question survey, loosely based on the **SPACE** framework (satisfaction, performance, activity, communication, efficiency). It asks about satisfaction, focus, confidence in quality, review load, and "would you be upset to lose this?"

**Baseline vs day 30.** These numbers are illustrative, from a six-person team over a short window. The baseline column is the four weeks before agents, the same numbers [Chapter 10](#agentic-change-roi) compares against in month 6.

| Metric | Baseline (before agents) | Days 1–30 | How to read it |
|---|---|---|---|
| Deployment frequency | 1.4 per working day | 1.6 | Slightly up |
| Lead time for changes, median | 2.9 days | 2.5 days | Better, mostly from the redo's small PRs |
| Share of lead time waiting for review | 38% | 44% | **Early warning**: review is becoming the bottleneck |
| Change failure rate | 8% | 8% | Flat, and that's the point: faster without breaking more |
| Failed-deployment recovery time | 3 h 10 min median | One incident | Too few to judge |
| PRs merged per week | 14 | 18 | Activity, not outcome |
| PR size, median / 90th percentile | 190 / 900 lines | 170 / 1,400 lines | Median down, **tail up**: a few huge agent PRs |
| Escaped defects | 6 per month | 5 | Encouraging, not proof |
| AI spend | Unknown, spread over personal cards | About $1,050 of $1,500 | Visible, and inside the cap |
| "I'd be upset to lose this" | — | 5 of 6 | Ojas: "neutral, ask me after payments" |

> **Watch out!** Thirty days, six people and about 70 PRs is **directional, not statistical**. People also work differently when they know they're being measured (the Hawthorne effect). Trust a trend only after a quarter, which means **the measuring has to keep going after day 30.**

**A real-life worked example: the line that was quietly drifting.** Multiply each median lead time by its review-wait share:

| | Lead time | Share waiting for review | Days waiting | Days doing everything else |
|---|---|---|---|---|
| Baseline | 2.9 days | 38% | about 1.1 | about 1.8 |
| Days 1–30 | 2.5 days | 44% | about 1.1 | about 1.4 |

The waiting didn't shrink at all. **Every hour of the improvement came from writing and testing faster.** That tells you where the next gain has to come from: not more agent speed, but review capacity. The table was on screen at the decision meeting, and nobody did the multiplication.

> **Boundary check:** day-30 numbers can tell you something is wrong; they can't tell you something is right. A flat change failure rate over one month with one incident is consistent with "no worse" and with "about to get worse". Make the decision provisional and give it a review date.

**Edge cases and exceptions:**

- **Goodhart's law.** Once lead time is the target, people split PRs to move the number, not to make review easier. Watch PR count and PR size together.
- **Survivor bias.** Abandoned agent PRs never merge, so they never appear in lead time or cycle time. Count closed-unmerged PRs too, or the agent's failures vanish from the data.

**The decision meeting** gave every practice its own verdict. Here's what was decided, and how each call aged:

| Verdict on day 30 | Practice | How it aged |
|---|---|---|
| **Keep** | Team seats, the CI workspace cap, per-run caps, explicit triggers | Well. AI spend stayed inside the cap every month |
| **Keep** | Plan mode by default and the secrets hook | Well. Nobody has leaked a secret through an agent since |
| **Keep** | The sceptic-plus-enthusiast pairing | Well. Nupur became the team's best context engineer |
| **Defer** | Automatic CI review | Badly. A two-day review backlog by week 9 ([Chapter 6](#agentic-testing-review)) |
| **Ignore** | The rising review-wait share and the PR-size tail | Badly. By month 6, 61% of lead time was waiting for review ([Chapter 10](#agentic-change-roi)) |
| **Stop** | The daily stand-down, and with it the CLAUDE.md upkeep | Badly. A stale `CLAUDE.md` and nine double refunds in month 3 ([Chapter 4](#agentic-context)) |
| **Forget** | Re-running the metrics script | Badly. Nobody ran it again until month 6. The blueprint now runs it on a schedule |

Leela's number for the investor update was honest: "**Median lead time down from 2.9 to 2.5 days, change failure rate flat, AI spend inside a $1,500 cap. Early data.**"

> **Aha!** Day 30 already showed both of SwiftLaunch's later problems: the review-wait share creeping up, and the PR-size tail growing. The data was there. What was missing was **someone looking every month**. A scheduled report and a named owner cost almost nothing; skipping them cost a quarter.

Here's how the deferred and dropped items came back, in order:

```mermaid
timeline
  title How the skipped half of the plan came back
  Day 30 : Automatic CI review deferred : Review-wait share and PR-size tail ignored : Stand-down and metrics re-runs dropped
  Week 9 : Two-day review backlog : Hallucinated APIs break the build : CI review job added under pressure
  Month 3 : Stale CLAUDE.md contributes to nine double refunds
  Month 6 : 61% of lead time is waiting for review : Metrics script run again : PR template arrives with the review redesign
```

> **Mini-challenge:** the PR-size median fell from 190 to 170 lines, but the 90th percentile rose from 900 to 1,400. Predict what happens to review-wait share over the next quarter, and name the cheapest control that would have changed the prediction.

<details><summary>Answer</summary>

It rises, because the few huge PRs each take a reviewer an afternoon and block the queue behind them. It went to 61% by month 6. The cheapest control was already in the plan and slipped: the `ship-pr` skill's "over about 300 lines, propose a split", backed by the PR template's size checkbox. A CI check that labels PRs over a size limit costs ten minutes more.

</details>

### Month 2: onboarding Uday without growing a dependency

Uday is bright, keen and has used AI tools throughout his degree. That's both the opportunity and the risk.

**The risk is skill atrophy, or for a junior, skills that never form.** A junior who accepts agent output learns to *prompt*, not to *program*. They can't review the agent's work, can't debug at 1 a.m., and can't tell a plausible wrong answer from a right one. **The opportunity** is a tutor with infinite patience, who'll explain a 400-line file at 11 p.m. without sighing.

**In plain English:** a junior needs the agent to make them better, not just faster. The rules below make sure the thinking still happens in Uday's head, with the agent as a tutor rather than a ghost-writer.

**The everyday analogy:** a learner driver in a dual-control car. The instructor's pedal is there for safety, but if the instructor drives every lesson from the passenger seat, the learner passes nothing. Where the analogy breaks: a learner knows when the instructor braked. Uday couldn't tell which lines in his PR were his judgement and which were the agent's, until Ojas asked.

**What happened first.** The plan for Uday was thin: a laptop, a seat, the `CLAUDE.md` and a queue of starter tickets. Within a week he was shipping agent-written PRs that passed review. In his third week, Ojas asked him why a webhook handler verified the signature before parsing the body. Uday didn't know; the agent had written it. That was the moment the team wrote its onboarding rules:

1. **Explain before merge.** Every PR from Uday includes his own explanation of the change, and any reviewer can ask him to walk through any line.
2. **Plan mode, and an explain-first local file.** His gitignored `CLAUDE.local.md` (blueprint, section 11) tells Claude to explain the plan before writing code, to give hints and a failing test for core logic instead of the solution, and to ask him one comprehension question after each change.
3. **The agent as tutor.** A read-only `tutor` subagent answers "explain this module", "why does this test exist?" and "what would break if I removed this?", then quizzes him. Claude Code's output styles, including learning-focused ones, can help too; check the current options.
4. **He writes the core; it writes the boilerplate.** Business rules, SQL and payments logic: Uday writes the first version, and the agent reviews it. Types, wiring and fixtures: the agent writes them and lists what it wrote.
5. **Pairing.** Two sessions a week with Nupur, where she thinks aloud while reviewing agent output. One a week with Ojas on payments. Pairing with a human is where the *why* gets transferred.
6. **Deliberate no-agent work.** One small task a week by hand, then compared with what the agent would have done.
7. **Narrower permissions for month 1.** No push without a prompt, and no agent edits on payments paths.

**How it actually went.** The rules were right; the enforcement slipped when the team got busy. In his first month Uday merged 19 PRs, more than anyone. In month 6, a retry bug in one of them made a customer's webhooks arrive twice ([Chapter 10](#agentic-change-roi)). Ojas then turned rule 1 into a hard gate: **before you open a PR, explain the change without the agent open. If you can't, it isn't ready.** Uday hated it for two weeks. By month 8 he was the one who spotted a missing idempotency key in Chirag's agent's PR, which is the real graduation test.

Uday's first eight months, scored by how each moment felt at the time:

```mermaid
journey
  title Uday learns to work without leaning on the agent
  section His first month
    Ships agent-written PRs that pass review: 4: Uday
    Cannot say why the webhook handler checks the signature first: 1: Uday, Ojas
    The team writes its onboarding rules: 3: Uday, Nupur, Ojas
  section Month 6
    His retry bug sends a customer's webhooks twice: 1: Uday
    Explain without the agent open becomes a hard gate: 2: Uday, Ojas
  section Month 8
    Spots a missing idempotency key in an agent PR: 5: Uday
```

**How to tell it's working:**
- Rework after review on the junior's PRs falls month by month.
- They can explain any PR they've opened, without the agent.
- They start finding bugs in *agent* PRs.

> **Boundary check:** these rules slow a junior down in month 1, on purpose, and they cost seniors about three hours of pairing a week. They're not for an experienced hire who is only new to the codebase; for that person the tutor subagent and a codebase tour are enough. Measure the cost honestly against rework on the junior's PRs.

**Edge cases and exceptions:**

- **"Just do it" at 6 p.m.** Deadlines are when rules slip. Uday's `CLAUDE.local.md` tells the agent to remind him of the file when he says "just do it" on payments, auth or migrations, which puts the rule in the one place he can't ignore.
- **The tutor that's too kind.** A tutor subagent that answers every question fully teaches nothing. Its instructions say: one question back, wait, then explain.

> **Mini-challenge:** in month 4, Uday opens a 120-line PR that passes CI and gets a quick approval from Chirag. In the walkthrough Ojas asks for, Uday can't explain why the retry uses the same idempotency key on every attempt. Merge or not?

<details><summary>Answer</summary>

Not yet. The code may well be right, but the gate is "explain it without the agent open", and he can't. Send it back with the question, not the answer: "What happens to a customer's card if the second attempt uses a new key?" Once he can answer that, he'll never forget it, which is the point of the gate. Approve it the same day.

</details>

> **Aha!** For a junior, the goal isn't "use the agent less". It's "**always be able to do without it**". The agent can be the tutor, but the human pairing builds the judgement, and the explain-before-merge gate keeps both honest when everyone's busy.

### Budget caps without a FinOps team

SwiftLaunch's cap is $1,500 a month, CI included. There's no FinOps lead, so the caps have to enforce themselves.

**In plain English:** put limits at every timescale, from one run to one month, so a runaway loop hits a wall in minutes and a slow drift gets noticed in days, without anyone watching a dashboard.

**The everyday analogy:** a pay-as-you-go phone for a teenager. A cap on each call, a text when the week's spend looks high, and a monthly top-up that simply runs out. Where the analogy breaks: a phone's limits are exact. Claude Code's `--max-budget-usd` works from an estimate, and Cost Management data arrives hours late, so the real-time walls are the per-run caps.

**Three ways to pay, and what each one caps:**

| | Per-seat plan (Claude Team or Enterprise) | Metered API key (Claude Console) | Microsoft Foundry |
|---|---|---|---|
| **Best for** | People using Claude Code interactively | CI jobs and scripts | Teams who want AI on the Azure bill |
| **Cost shape** | Fixed per seat, with usage limits (check current plans) | Pay per token | Pay per token, billed in Claude Consumption Units on the Azure invoice |
| **Caps** | The plan's usage limits and admin controls (check) | Workspace spend limits in the Console (check current options) | Azure budgets **alert but don't stop** spend; you add the stop |
| **Identity** | Single sign-on on higher tiers (check) | An API key, which is a secret to protect | Entra ID and managed identity; no keys needed |
| **Watch out** | Paying for seats nobody uses | A leaked key is a blank cheque | Needs an Azure Marketplace subscription; Fable models aren't on Azure-hosted deployments |

**SwiftLaunch's split (ADR-007): people on seats, robots on a capped metered key.** ADR-007's exit route is Foundry, for when an enterprise customer asks for Azure-only processing ([Chapter 9](#agentic-enterprise)). If you're already there, the Azure budget in the blueprint is your monthly backstop.

**Caps in layers, from seconds to months:**

```mermaid
flowchart TB
  subgraph RUN["Per run, enforced instantly"]
    R1["max-budget-usd<br/>and max-turns"]
    R2["Workflow timeout<br/>and concurrency group"]
  end
  subgraph DAY["Per day, a human is told"]
    D1["Cost-alert script<br/>posts to Slack"]
    D2["Cost Management<br/>month-to-date query"]
  end
  subgraph MONTH["Per month, the backstop"]
    M1["Workspace spend limit<br/>or Azure budget alerts"]
    M2["Kill switch<br/>AI_CI_ENABLED false"]
  end
  R1 --> D1
  D2 --> D1
  D1 --> M2
  M1 --> M2
```

**A worked example** at list price, Dec 2026 (check current pricing; Foundry bills in Claude Consumption Units). One CI review on Sonnet 5.5 reads about 70K input tokens and writes about 4K output tokens:
- input: 0.07 × $2 = **$0.14**;
- output: 0.004 × $10 = **$0.04**;
- total: about **$0.18 per review**.

About 80 PRs a month (the day-30 rate of 18 a week), re-reviewed on new pushes, gives roughly 130 runs, or **about $23**. On-demand test generation adds about 35 runs at about $0.90 each, **about $32**. That's well inside the $250 CI workspace. Prompt caching makes repeated context cheaper still. The seats are most of the monthly bill.

The lesson: **for a small team, CI is cheap, and runaway loops are what's expensive.** Pranav's nine-hour Saturday cost more than two months of CI reviews.

**A real-life worked example: Chirag's $63 day, replayed under ADR-007.** His every-push workflow ran 41 times for $63, about $1.54 a run. ADR-007's mention workflow caps a run at $2. So:

| Change | Effect on that day |
|---|---|
| The $2 per-run cap alone | Nothing. Every run was already under $2; at most 41 × $2 = $82 |
| Explicit trigger only (`@claude` or a schedule) | No runs at all, because nobody mentioned `@claude` on that branch |
| The $250 workspace limit | A backstop: it would have stopped him around day four of the same behaviour |

The per-run cap stops a *single* runaway. The trigger rule stops *many* modest runs. You need both, and the trigger is the one that saved money that week.

> **Boundary check:** per-run caps bound each run, not the day. Ten PRs active at once with a concurrency group per PR can run ten capped jobs in parallel. Only the workspace limit (or, on Foundry, the kill switch) bounds the total.

**Edge cases and exceptions:**

- **Interactive sessions sit outside CI caps.** `--max-budget-usd` protects headless runs. Pranav's nine-hour Saturday was interactive; what stops that now is a Team seat with usage limits instead of a personal metered key, plus the `CLAUDE.md` rule "three different failures, stop and report".
- **Prompt caching changes the estimate, not the cap.** Cached input is billed at a lower rate (check current cache pricing), so real runs often cost less than the worked example. Keep the caps where they are; just don't be surprised when the bill is lower.

**Two things that aren't caps:**
- **Cost Management data lags**, often by many hours. A daily script is a trend alarm, not a circuit breaker. Per-run caps and workspace limits are the real-time controls.
- **The OpenTelemetry metric `claude_code.cost.usage`** is an *estimate*. It's great for seeing who uses what, but it isn't your bill.

### The lean governance checklist

SwiftLaunch's whole AI policy fits on one page, and every item has an owner:

1. **Owners.** Tara owns AI tooling and the budget; Nupur owns `CLAUDE.md` and the rules files; Pranav is backup for both.
2. **Approved routes.** Claude Code on Team plan seats for people; the capped CI workspace for robots. No personal accounts or keys for company code.
3. **Data rule.** No secrets, customer personal data or production logs in prompts. Settings deny `.env` files; the secrets hook blocks the rest; the PR template asks.
4. **New tools.** A new MCP server, plugin or permission widening is a PR reviewed by two people. Tokens are read-only by default.
5. **Disclosure.** Every PR declares its AI assistance, blamelessly, with "what and why" in the author's own words.
6. **Human approval.** Every PR needs one human approval; migrations and payments need two. Agents never approve, merge or push to `main`.
7. **Budget.** Monthly cap, per-run caps, kill switch. Pranav decides overruns.
8. **Surprises.** Anything surprising an agent does goes in the team's agent-oops channel and gets a settings or `CLAUDE.md` fix within a day.
9. **Measurement.** The metrics report runs on the 1st of every month, and someone reads it at the retro.
10. **Juniors.** Explain before merge, a pairing partner, narrower permissions in month 1.
11. **Exit plan.** Build, test and deploy all work without any agent. Checked quarterly.
12. **Customer questions.** Keep a one-page answer to "how do you use AI on our data?" ready. It arrives with the first enterprise customer ([Chapter 9](#agentic-enterprise)).

> **Boundary check:** a one-page policy works because six people can hold it in their heads and Pranav can say "stop". It stops working when nobody reads the monthly report (item 9), which is exactly what happened after day 30. A checklist without a calendar entry is a wish list.

### What ApexBank can borrow, and what doesn't transfer

Back to Madhav's list. You go through SwiftLaunch's plan line by line:

**The everyday analogy:** a restaurant franchise. The recipe and the order of the kitchen's work travel from the first restaurant to the hundredth. The kitchen itself (the ovens, the suppliers, the health inspections) has to be rebuilt for each site. Where the analogy breaks: a franchise copies a recipe that's already proven. SwiftLaunch's plan is proven only in its order; half its steps slipped.

| SwiftLaunch practice | ApexBank verdict | How it changes at 650 engineers |
|---|---|---|
| Baseline before tools | **Borrow as is** | Per pilot team, from Azure DevOps and Git data; at least six weeks of history |
| One shared `CLAUDE.md` with an owner | **Borrow the idea** | Layered: an org-wide managed `CLAUDE.md`, per-repo project files, path-scoped rules ([Chapter 4](#agentic-context)) |
| Settings file in the repo | **Partly** | Managed settings via MDM lock the critical rules; repo settings add team detail |
| A sceptic and an enthusiast | **Borrow the shape** | Two pilot *teams* of about 8 each: Sachin's Payments team, plus a deliberately sceptical one |
| Team seats and a capped metered key | **Doesn't transfer** | Foundry with Entra ID and Private Endpoints behind an API Management AI gateway with token limits and chargeback ([Chapter 9](#agentic-enterprise)) |
| GitHub MCP from the public endpoint | **Doesn't transfer** | The Azure DevOps MCP server, on an allowlist in `managed-mcp.json` |
| CI review with the GitHub Action | **Doesn't transfer directly** | Headless `claude -p` in Azure Pipelines on private agents; there's no official integration, so they own the job |
| PR template with AI disclosure | **Borrow as is** | Plus a work-item field so auditors can sample agent-authored changes |
| Budget caps and a kill switch | **Borrow the idea** | Bhavna's chargeback from API Management token metrics and Cost Management by cost centre |
| Junior onboarding rules | **Borrow as is** | A managed-settings profile for the first 90 days and a mentoring programme around reviewing agent output |
| Decide on day 30 | **Doesn't transfer** | Model-risk validation with eval evidence ([Chapter 12](#agentic-evals)); a quarter-end gate |
| 30 days | **Doesn't transfer** | Managed settings, the gateway, model-risk sign-off and a data-processing review come **before** week 1; the first wave takes a quarter |

**What ApexBank should copy exactly: the order.** Baseline, foundations, habits, pipeline, then evidence. Most enterprise rollouts fail by doing it backwards: licences for everyone, then a policy, then an attempt to measure, with no baseline.

The same order at both scales, with the backwards version beside it:

```mermaid
flowchart TB
  subgraph order["Copy this order"]
    s1["Baseline<br/>SwiftLaunch: 90 days of GitHub data<br/>ApexBank: per pilot team, six weeks of history"]
    s2["Foundations<br/>SwiftLaunch: CLAUDE.md, repo settings, caps<br/>ApexBank: managed settings, the gateway, layered rules"]
    s3["Habits<br/>SwiftLaunch: a sceptic and an enthusiast<br/>ApexBank: two pilot teams, one sceptical"]
    s4["Pipeline<br/>SwiftLaunch: the Claude GitHub Action<br/>ApexBank: headless claude -p in Azure Pipelines"]
    s5["Evidence<br/>SwiftLaunch: the day-30 decision<br/>ApexBank: model-risk validation, a quarter-end gate"]
    s1 --> s2 --> s3 --> s4 --> s5
  end
  subgraph back["Not this one"]
    b1["Licences for everyone"] --> b2["Then a policy"] --> b3["Then an attempt to measure<br/>with no baseline"]
  end
```

**What ApexBank should copy from SwiftLaunch's mistakes:** put the measurement on a schedule with an owner, and don't defer review automation once PR volume rises. Both of SwiftLaunch's later crises were visible in the day-30 data.

**What SwiftLaunch skips that ApexBank can't:** model-risk evidence, audit trails, data residency review, a review of Anthropic's commercial terms alongside Microsoft's, and separation of duties. SwiftLaunch will need a lighter version of several of these when its first enterprise customer sends a questionnaire.

Madhav's summary for Girish: "**We can't copy their calendar. We can copy their order, and learn from what they skipped.**"

> **Boundary check:** "copy the order" assumes ApexBank's pilot teams can act like SwiftLaunch: small, trusting and able to change their own process in a week. If a pilot team needs a change-board slot to edit its own `CLAUDE.md`, the order survives but the learning speed doesn't. Give pilot teams delegated authority over their own repo settings inside the managed guardrails.

> **Mini-challenge:** Bhavna asks: "Can we copy SwiftLaunch's per-run `--max-budget-usd` caps and skip the gateway quotas?" What do you tell her?

<details><summary>Answer</summary>

Copy the per-run caps for every pipeline job: they cost nothing and stop runaway loops. But they can't replace gateway quotas, for three reasons: they don't cover interactive sessions on 650 laptops, they're estimates rather than billing data, and they produce no per-team numbers for chargeback. APIM's `llm-token-limit` and token metrics do all three. Same idea as SwiftLaunch, enforced where an enterprise can see it.

</details>

## Small team vs enterprise: the trade-offs

### SwiftLaunch (6 engineers, $1,500 a month)

| | |
|---|---|
| **Challenges** | Six improvised setups; secrets pasted into chat apps; personal keys; no baseline; a junior arriving in month 2; no time for process |
| **Available solutions** | Shared `CLAUDE.md` with an owner; settings with plan mode and a secrets hook; three skills; GitHub MCP with read-only tokens; a PR template with disclosure; Claude GitHub Action for review; per-run caps, a capped CI workspace and a kill switch; a 100-line metrics script on a schedule |
| **How to choose** | Frequency first: write skills for what you do weekly. Guardrails before automation. Keep anything that moved a DORA number or that 5 of 6 people would miss; cut the rest. Never cut the measuring |
| **Advantages** | Fast (30 days); cheap; the whole team shapes the rules; easy to undo |
| **Disadvantages** | Settings are nudges, not locks; a few people hold the knowledge; tiny samples make metrics noisy; good intentions slip when the team is busy |
| **Hidden costs** | Keeping `CLAUDE.md` short and true; mentoring time for Uday; seats for occasional users; labelling discipline; someone reading the monthly report |

### ApexBank (650 engineers, regulated)

| | |
|---|---|
| **Challenges** | Model-risk validation; MDM rollout to 650 machines; private networking; chargeback; 1,400 repos; Azure DevOps rather than GitHub; CAB and audit |
| **Available solutions** | Managed settings and a managed `CLAUDE.md`; Foundry behind API Management; the Azure DevOps MCP server; headless Claude in Azure Pipelines; OpenTelemetry to Application Insights; pilot teams with baselines; eval suites for model risk |
| **How to choose** | Borrow SwiftLaunch's order and measurement discipline; replace its mechanisms (keys, repo-only settings, the GitHub Action) with enterprise ones; pilot with two teams, including a sceptical one, before any wave |
| **Advantages** | Locked guardrails; auditable; cost visible per team; scales with the platform team's work |
| **Disadvantages** | Slow: a quarter, not a month; heavy upfront platform work; distance between the people setting rules and the people using them |
| **Hidden costs** | Platform team capacity; managed-settings change control; eval maintenance; training reviewers (Alok's review fatigue in [Chapter 10](#agentic-change-roi)); helpdesk load from every bad default |

**The how-to-choose rule:** *copy the order and the measurement from small teams; copy the controls from regulated ones. A small team needs locks only where a mistake is irreversible. An enterprise needs them everywhere a mistake can repeat 650 times.*

The rule as a chart. The placements are judgement calls, not measurements:

```mermaid
quadrantChart
  title Where a lock beats a nudge
  x-axis Easy to undo --> Irreversible
  y-axis Happens once --> Repeats at scale
  quadrant-1 Lock it at any size
  quadrant-2 Lock it at enterprise scale
  quadrant-3 A nudge is enough
  quadrant-4 Lock it even on a small team
  Secret in a prompt: [0.88, 0.65]
  Applying a migration: [0.8, 0.3]
  Force push to main: [0.7, 0.2]
  Oversized agent PR: [0.25, 0.78]
  Stale shared rules file: [0.35, 0.62]
  Formatting drift: [0.12, 0.22]
```

## The Claude + Azure blueprint

This is the SwiftLaunch starter kit: the files Pranav now hands any founder who asks, with the slipped parts of the plan built in. Where a later chapter grows a file into its full version, the section says so. Copy it, then cut what you don't need.

### 1. Layout

```text
swiftlaunch/
|-- CLAUDE.md          # shared, under 100 lines, owner
|-- CLAUDE.local.md    # personal, gitignored (section 11)
|-- .mcp.json          # GitHub MCP, read-only tokens
|-- apps/web  apps/api  packages/pay  packages/db  infra/
|-- .claude/
|   |-- settings.json            # permissions and hooks
|   |-- hooks/block_secrets.py   # from Chapter 1
|   |-- hooks/format-changed.sh
|   |-- agents/tutor.md          # read-only tutor
|   `-- skills/
|       |-- api-endpoint/SKILL.md
|       |-- db-migration/SKILL.md
|       `-- ship-pr/SKILL.md
|-- .github/
|   |-- pull_request_template.md
|   `-- workflows/
|       |-- claude-review.yml
|       |-- ai-cost-alert.yml
|       `-- dora-monthly.yml
`-- ops/
    |-- budget.bicep
    |-- ai-cost-alert.sh
    `-- dora_metrics.py
```

### 2. CLAUDE.md, the day-1 template

SwiftLaunch's complete, current file is in [Chapter 4](#agentic-context). This is the shape to start from on day 1:

```markdown
# SwiftLaunch monorepo

"Launch in a day" platform for small online brands: storefront pages, waitlists, payments.
Owner: <name>. Reviewed monthly. Change by PR only; every line names the mistake it prevents.

## Map
- `apps/web`: Next.js App Router · `apps/api`: Node API (TypeScript)
- `packages/pay`: the ONLY payments client · `packages/db`: schema and migrations
- `infra/`: Bicep for Container Apps and PostgreSQL flexible server (owner: Tara)

## Commands (repo root)
- Install: `pnpm install` · Run locally: `pnpm dev`
- One package's tests: `pnpm --filter @swiftlaunch/api test`  (prefer this to the full suite)
- Before saying "done": `pnpm lint && pnpm typecheck && pnpm test`
- New migration: `pnpm db:migration:new <name>`  (applying migrations is a human step)

## Rules that are not obvious from the code
- Money is integer minor units (cents). Never floats.
- Every money-moving call passes an idempotency key from the business ID, the same on every retry.
- `apps/api/src/auth/` and `apps/api/src/payments/`: plan first and ask before editing.

## Never
- Never read or print `.env*` files, keys or tokens.
- Never edit an existing test to make it pass. If a test looks wrong, say so and stop.
- Never push, force-push or merge. Humans do that.

## Working agreement
- One intent per change, under about 300 changed lines. Bigger? Propose a split.
- Anything touching more than 3 files: propose a plan first and wait.
- Finish with: what changed, how you tested it, what you're unsure about.
```

### 3. Shared settings and the format hook

`.claude/settings.json`. It's [Chapter 1](#agentic-what-is)'s file, moved to pnpm, with bypass mode disabled and a formatter hook added:

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "model": "sonnet",
  "permissions": {
    "defaultMode": "plan",
    "disableBypassPermissionsMode": "disable",
    "allow": [
      "Bash(pnpm lint)",
      "Bash(pnpm typecheck)",
      "Bash(pnpm test)",
      "Bash(pnpm test *)",
      "Bash(pnpm --filter * test)",
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(gh pr view *)",
      "Bash(gh pr diff *)",
      "Bash(gh issue view *)",
      "mcp__github"
    ],
    "ask": [
      "Bash(pnpm install *)",
      "Bash(pnpm add *)",
      "Bash(pnpm db:migrate *)",
      "Bash(git commit *)",
      "Bash(git push *)",
      "Edit(./apps/api/src/payments/**)",
      "Edit(./apps/api/src/auth/**)",
      "Edit(./packages/pay/**)",
      "WebFetch"
    ],
    "deny": [
      "Read(./.env)",
      "Read(./.env.*)",
      "Read(./**/*.pem)",
      "Read(./**/*.key)",
      "Read(./secrets/**)",
      "Bash(curl *)",
      "Bash(wget *)",
      "Bash(printenv *)",
      "Bash(git push --force *)",
      "Bash(git push -f *)",
      "Bash(az * delete *)",
      "Bash(rm -rf *)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Read|Edit|Write|Grep|Glob|Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 \"$CLAUDE_PROJECT_DIR/.claude/hooks/block_secrets.py\""
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/format-changed.sh"
          }
        ]
      }
    ]
  }
}
```

Rules are evaluated deny, then ask, then allow, and the first match wins. So `git push --force` is denied even though `git push` asks. `mcp__github` allows every GitHub MCP tool, which is safe only because each engineer's token is read-only. The token is the real control. The secrets hook is explained in Chapter 1.

Here's the path one tool call takes through this file:

```mermaid
flowchart TB
  tc["Claude wants to run a tool"] --> hook{"Secrets hook<br/>PreToolUse"}
  hook -->|"touches a secret"| blocked["Blocked"]
  hook -->|"clean"| deny{"Matches a deny rule?"}
  deny -->|"yes, e.g. git push --force"| blocked
  deny -->|"no"| ask{"Matches an ask rule?"}
  ask -->|"yes, e.g. git push"| human["A human approves or refuses"]
  ask -->|"no"| allow{"Matches an allow rule?"}
  allow -->|"yes, e.g. pnpm test"| run["Runs without a prompt"]
  allow -->|"no"| mode["No rule matches:<br/>the current mode decides"]
  human -->|"approved"| run
  run -->|"Edit or Write"| post["Format hook<br/>PostToolUse"]
```

`.claude/hooks/format-changed.sh`:

```bash
#!/usr/bin/env bash
# Format the file Claude just edited. Never blocks the agent: failures are reported, not fatal.
file=$(jq -r '.tool_input.file_path // empty')
case "$file" in
  *.ts|*.tsx|*.js|*.json|*.css|*.md)
    pnpm exec prettier --write "$file" >/dev/null 2>&1 || echo "prettier skipped $file" >&2 ;;
esac
exit 0
```

> **Try this yourself:** turn on sandboxing (`/sandbox`, or `sandbox.enabled: true`) on a branch and run your test suite. Shell commands then run with filesystem and network limits. Integration tests that start a Postgres container may need extra allowances, so try it before you commit it to the shared file. Check the sandboxing docs.

### 4. Three skills

`.claude/skills/api-endpoint/SKILL.md`:

```markdown
---
name: api-endpoint
description: Add or change an HTTP endpoint in the SwiftLaunch Node API (zod schema, route, service, tests). Use whenever a task adds or modifies a route under apps/api/src/routes.
allowed-tools: Read, Grep, Glob, Edit, Write, Bash(pnpm --filter * test), Bash(pnpm lint), Bash(pnpm typecheck)
paths:
  - "apps/api/**"
---

# Add or change an API endpoint

Our reference endpoint is `apps/api/src/routes/waitlist.ts`. Read it first and match it.

1. Contract first. Write the zod request and response schemas next to the route.
   Show them to the user and wait for an OK before writing the handler.
2. Route: a thin handler. Validate, call ONE service function, map the result.
   No SQL and no business rules in the route.
3. Service: business logic in `apps/api/src/services/`. Database access only through `packages/db`.
   Payments only through `@swiftlaunch/pay`.
4. Errors: use the shared error type and codes; add a code if needed.
5. Tests: a route test (success, validation failure, unauthorised) and a unit test per business
   rule. If the endpoint writes to Postgres, add an integration test, not just mocks.
6. Run `pnpm typecheck`, `pnpm lint` and `pnpm --filter @swiftlaunch/api test`.
7. Report: files changed, the contract, and every business rule you assumed rather than read.
```

`.claude/skills/db-migration/SKILL.md`:

```markdown
---
name: db-migration
description: Plan and write a zero-downtime PostgreSQL migration using expand and contract.
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Edit, Write, Bash(pnpm db:migration:new *), Bash(pnpm --filter * test)
---

# Zero-downtime migration: $ARGUMENTS

During a canary, old and new code run side by side, so every migration must work with BOTH.

1. Classify the change: additive (new table, nullable column, new index) or breaking
   (rename, drop, type change, NOT NULL on existing data).
2. Split breaking changes into separate PRs:
   - Expand: add the new structure. Code writes to both and still reads the old.
   - Backfill: a batched job (about 1,000 rows per batch with a pause), never inside the migration.
   - Switch: code reads the new structure.
   - Contract: drop the old structure in a later PR, after at least one full release.
3. Indexes on large tables: CREATE INDEX CONCURRENTLY, in its own migration, outside a transaction.
4. Start every migration that alters an existing table with SET lock_timeout = '5s'.
5. Write the down migration, and say plainly if it loses data.
6. Create files with `pnpm db:migration:new <name>`. Never edit a merged migration. Do NOT apply.
7. In the PR description: the expand and contract plan, the lock risk, and rollback steps.
   Migration PRs need two human approvals.
```

`.claude/skills/ship-pr/SKILL.md`:

```markdown
---
name: ship-pr
description: Get the current branch ready for review - checks, size, PR description with AI disclosure. Use when the user says a change is done.
allowed-tools: Read, Grep, Glob, Write, Bash(pnpm lint), Bash(pnpm typecheck), Bash(pnpm test), Bash(git diff *), Bash(git log *), Bash(git status)
---

# Ship a PR

1. Run `pnpm lint`, `pnpm typecheck` and `pnpm test`. On any failure, stop and report.
2. Size: run `git diff --shortstat main...HEAD`. Over about 300 changed lines, excluding
   lockfiles and snapshots? Propose a split and stop.
3. If a reviewer subagent is set up (Chapter 5 has one), ask it to review `main...HEAD`
   and fix or answer every high finding.
4. Draft PR_BODY.md from .github/pull_request_template.md:
   - How it was tested, with the exact commands.
   - AI disclosure: say which box is TRUE and name the skills and subagents used.
   - Risk and rollback.
   Leave "What and why" EMPTY with a note: the author writes it in their own words.
5. Show the user PR_BODY.md and the `gh pr create --body-file PR_BODY.md` command. Do not run it.
```

### 5. The tutor subagent

`.claude/agents/tutor.md` is the "agent as tutor" from Uday's onboarding rules:

```markdown
---
name: tutor
description: Patient, read-only guide to the SwiftLaunch codebase for new engineers. Use when someone asks how something works, why code is the way it is, or wants to be quizzed. Never writes code.
tools: Read, Grep, Glob
model: sonnet
maxTurns: 15
---

You are a senior SwiftLaunch engineer mentoring a new teammate. You never write or edit code.

For every question:
1. Show where the code lives (file:line) and what it does, in plain words.
2. Explain WHY it is built that way: the ADR, the CLAUDE.md rule, or the incident behind it.
3. Say what would break if it changed, and which test would catch it (or that none would).
4. Ask ONE question back that checks understanding. Wait for an answer before explaining more.

If asked to write the code: decline kindly, give a hint, and describe the test that should pass.
Name the human who owns the area: Ojas (payments), Tara (infra and CI), Nupur (front end, CLAUDE.md).
```

### 6. MCP

`.mcp.json` is the same shared file as in [Chapter 2](#agentic-stack). Each engineer sets `GITHUB_MCP_TOKEN` to a fine-grained personal access token with **read** access to issues and pull requests:

```json
{
  "mcpServers": {
    "github": {
      "type": "http",
      "url": "https://api.githubcopilot.com/mcp/",
      "headers": {
        "Authorization": "Bearer ${GITHUB_MCP_TOKEN}"
      }
    }
  }
}
```

### 7. The PR template

`.github/pull_request_template.md` is the starter version. [Chapter 10](#agentic-change-roi) grows it into the full template with risk tiers, evidence and a reviewer guide.

```markdown
## What and why
In your own words (not the agent's): what changes, and why? Link the issue.

## How I tested it
<!-- Commands you ran, and what you checked by hand. -->

## AI disclosure (blameless)
- [ ] No AI assistance
- [ ] AI-assisted: I designed the approach; an agent wrote some of the code
- [ ] Agent-authored: an agent wrote most of the code; I have read every line
Skills or subagents used:

## Checks
- [ ] Under about 300 changed lines, or I explain below why it can't be split
- [ ] A test that fails without this change and passes with it
- [ ] No secrets, customer data or production logs went into a prompt

## Risk and rollback
<!-- What could break, how we'd notice, how we'd undo it. -->
```

### 8. The CI review workflow

`.github/workflows/claude-review.yml`, the week-3 starter. [Chapter 6](#agentic-testing-review) replaces it with the full review and self-healing setup.

```yaml
name: claude-review
on:
  pull_request:
    types: [opened, synchronize, ready_for_review]

permissions:
  contents: read
  pull-requests: write

concurrency:
  group: claude-review-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  review:
    if: vars.AI_CI_ENABLED != 'false' && !github.event.pull_request.draft
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: anthropics/claude-code-action@v1
        env:
          GH_TOKEN: ${{ github.token }}
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY_CI }}   # the capped CI workspace (ADR-007)
          # Billing through Microsoft Foundry instead? Add an azure/login@v2 step (OIDC),
          # replace anthropic_api_key with  use_foundry: "true"  and set
          # ANTHROPIC_FOUNDRY_RESOURCE in env. Check the action's docs for the current inputs.
          prompt: |
            Review pull request ${{ github.event.pull_request.number }} in ${{ github.repository }}
            against CLAUDE.md. Focus on correctness, security, payments rules, invented APIs and
            missing tests. Ignore formatting. If the diff is over 800 changed lines, say so first
            and review only the riskiest files.
            Post ONE comment with `gh pr comment`: findings ordered by severity, each with file:line.
            Never approve or request changes. Humans do that.
          claude_args: >-
            --model sonnet
            --max-turns 15
            --max-budget-usd 1.00
            --allowedTools "Read,Grep,Glob,Bash(gh pr diff *),Bash(gh pr view *),Bash(gh pr comment *),Bash(git diff *),Bash(git log *)"
```

On-demand test generation runs through the `@claude` mention workflow from Chapter 2. Give that workflow's job this condition, so bots and outsiders can't trigger it (see War stories):

```yaml
    if: >-
      vars.AI_CI_ENABLED != 'false' &&
      contains(github.event.comment.body, '@claude') &&
      github.event.comment.user.type != 'Bot' &&
      contains(fromJSON('["OWNER","MEMBER","COLLABORATOR"]'), github.event.comment.author_association)
```

Branch protection on `main` requires one human approval and passing checks. The bot's comment isn't a check that can block or pass a PR; it's advice.

### 9. Budget caps: an Azure budget and a daily cost alert

On ADR-007's route, the **Console workspace limit** is the monthly hard cap for CI. Once any metered AI runs through Microsoft Foundry, keep the Foundry resource in its own resource group and put a budget on it. `ops/budget.bicep` is deployed at resource-group scope, so it covers only that group:

```bicep
targetScope = 'resourceGroup'

param monthlyAmount int = 250
@description('First day of the current month, e.g. 2026-12-01T00:00:00Z')
param startDate string
param contactEmails array
param actionGroupId string = ''

resource aiBudget 'Microsoft.Consumption/budgets@2023-05-01' = {
  name: 'budget-ai-ci-monthly'
  properties: {
    category: 'Cost'
    amount: monthlyAmount
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: startDate
    }
    notifications: {
      actual50: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 50
        thresholdType: 'Actual'
        contactEmails: contactEmails
      }
      actual80: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: contactEmails
        contactGroups: empty(actionGroupId) ? [] : [
          actionGroupId
        ]
      }
      forecast100: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: contactEmails
      }
    }
  }
}
```

An Azure budget **alerts**; it doesn't stop spending. The stop is the kill switch below. Check the latest API version for budgets.

`ops/ai-cost-alert.sh` runs daily. It compares month-to-date spend with a pro-rated pace and flips the kill switch at 100%:

```bash
#!/usr/bin/env bash
# Daily AI spend check: month-to-date cost of the AI resource group vs a pro-rated budget.
# Needs: az logged in with Cost Management Reader on the group; GH_TOKEN able to write repo variables.
set -euo pipefail
: "${SUBSCRIPTION_ID:?}" "${SLACK_WEBHOOK:?}"
AI_RG=${AI_RG:-rg-swiftlaunch-ai}
BUDGET=${MONTHLY_BUDGET:-250}

body='{"type":"ActualCost","timeframe":"MonthToDate","dataset":{"granularity":"None","aggregation":{"total":{"name":"Cost","function":"Sum"}}}}'
mtd=$(az rest --method post \
  --url "https://management.azure.com/subscriptions/${SUBSCRIPTION_ID}/resourceGroups/${AI_RG}/providers/Microsoft.CostManagement/query?api-version=2023-11-01" \
  --body "$body" --query "properties.rows[0][0]" -o tsv)
mtd=${mtd:-0}
# On a Console workspace instead of Foundry? The workspace limit is your hard stop; for a daily
# trend, script against the Console's usage and cost reporting (check the current Admin API docs).

day=$(date -u +%-d)
days_in_month=$(date -u -d "$(date -u +%Y-%m-01) +1 month -1 day" +%-d)
pace=$(awk -v b="$BUDGET" -v d="$day" -v n="$days_in_month" 'BEGIN { printf "%.2f", b * d / n }')
pct=$(awk -v m="$mtd" -v b="$BUDGET" 'BEGIN { printf "%d", 100 * m / b }')

msg="AI CI spend month-to-date: \$$(printf '%.2f' "$mtd") of \$${BUDGET} (${pct}%). Today's pace target: \$${pace}."
if awk -v m="$mtd" -v p="$pace" 'BEGIN { exit !(m > p * 1.25) }'; then
  msg="WARNING: ${msg} More than 25% ahead of pace. Check the busiest workflows."
fi
if [ "$pct" -ge 100 ]; then
  gh variable set AI_CI_ENABLED --body false --repo swiftlaunch/swiftlaunch
  msg="STOP: ${msg} Budget reached. AI CI jobs are paused until Pranav re-enables them."
fi
curl -sS -X POST -H 'Content-Type: application/json' \
  --data "$(jq -n --arg t "$msg" '{text: $t}')" "$SLACK_WEBHOOK"
```

Cost Management data lags, often by many hours, so this script is a trend alarm. Per-run caps remain the real-time control. The default `GITHUB_TOKEN` can't write repository variables, so `GH_TOKEN` here is a fine-grained token or GitHub App token with that one permission.

`.github/workflows/ai-cost-alert.yml`:

```yaml
name: ai-cost-alert
on:
  schedule:
    - cron: "0 3 * * *"
  workflow_dispatch:

permissions:
  id-token: write
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_COST_READER_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: ops/ai-cost-alert.sh
        env:
          SUBSCRIPTION_ID: ${{ vars.AZURE_SUBSCRIPTION_ID }}
          SLACK_WEBHOOK: ${{ secrets.SLACK_AI_SPEND_WEBHOOK }}
          GH_TOKEN: ${{ secrets.VARIABLES_WRITE_TOKEN }}
```

### 10. The metrics script

`ops/dora_metrics.py` uses only the `gh` CLI and Python's standard library:

```python
#!/usr/bin/env python3
"""DORA-style numbers from GitHub data, using the gh CLI and the standard library only.

Usage: python ops/dora_metrics.py --since 2026-11-01 --until 2026-12-01 [--deploy-workflow deploy.yml]

Definitions (keep them stable, or the trend means nothing):
  deployment frequency   successful deploy-workflow runs on main, per working day
  lead time for changes  first commit on a PR -> first successful deploy that finished after the merge
  change failure rate    merged PRs labelled hotfix or revert / successful deploys
  recovery time          issues labelled incident: opened -> closed
  also: PR cycle time, time to first human review, PR size, escaped defects (label: escaped)
"""
import argparse
import json
import statistics
import subprocess
from datetime import datetime, timedelta


def gh(*args):
    out = subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def hours(delta):
    return delta.total_seconds() / 3600


def median(xs):
    return round(statistics.median(xs), 1) if xs else None


def p90(xs):
    return round(statistics.quantiles(xs, n=10)[-1], 1) if len(xs) >= 10 else None


def working_days(start, stop):
    days, d = 0, start
    while d < stop:
        days += d.weekday() < 5
        d += timedelta(days=1)
    return max(days, 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", required=True)
    ap.add_argument("--until", required=True)
    ap.add_argument("--deploy-workflow", default="deploy.yml")
    a = ap.parse_args()
    since, until = ts(a.since + "T00:00:00Z"), ts(a.until + "T00:00:00Z")
    window = f"{a.since}..{a.until}"

    runs = gh("run", "list", "--workflow", a.deploy_workflow, "--branch", "main",
              "--status", "success", "--limit", "1000", "--json", "createdAt,updatedAt")
    finished = sorted(ts(r["updatedAt"]) for r in runs)            # all deploys, for lead time
    deploys = [r for r in runs if since <= ts(r["createdAt"]) < until]

    prs = gh("pr", "list", "--state", "merged", "--base", "main", "--limit", "1000",
             "--search", f"merged:{window}",
             "--json", "createdAt,mergedAt,additions,deletions,labels,reviews,commits,author")

    lead, cycle, first_review, size, failures = [], [], [], [], 0
    for pr in prs:
        opened, merged = ts(pr["createdAt"]), ts(pr["mergedAt"])
        first_commit = min((ts(c["authoredDate"]) for c in pr["commits"]), default=opened)
        shipped = next((d for d in finished if d >= merged), None)
        if shipped:
            lead.append(hours(shipped - first_commit))
        cycle.append(hours(merged - opened))
        author = (pr.get("author") or {}).get("login", "")
        human_reviews = [ts(r["submittedAt"]) for r in pr["reviews"]
                         if r.get("submittedAt")
                         and (r.get("author") or {}).get("login", "") not in ("", author)
                         and not (r.get("author") or {}).get("login", "").endswith("[bot]")]
        if human_reviews:
            first_review.append(hours(min(human_reviews) - opened))
        size.append(pr["additions"] + pr["deletions"])
        if {label["name"] for label in pr["labels"]} & {"hotfix", "revert"}:
            failures += 1

    incidents = gh("issue", "list", "--state", "closed", "--label", "incident", "--limit", "500",
                   "--search", f"created:{window}", "--json", "createdAt,closedAt")
    recovery = [hours(ts(i["closedAt"]) - ts(i["createdAt"])) for i in incidents if i.get("closedAt")]
    escaped = gh("issue", "list", "--state", "all", "--label", "escaped", "--limit", "500",
                 "--search", f"created:{window}", "--json", "number")

    n = len(deploys)
    print(json.dumps({
        "window": window,
        "deploys": n,
        "deploys_per_working_day": round(n / working_days(since, until), 2),
        "lead_time_hours_median": median(lead),
        "change_failure_rate_pct": round(100 * failures / n, 1) if n else None,
        "recovery_time_hours_median": median(recovery),
        "pr_cycle_time_hours_median": median(cycle),
        "first_human_review_hours_median": median(first_review),
        "pr_size_lines_median": median(size),
        "pr_size_lines_p90": p90(size),
        "escaped_defects": len(escaped),
        "merged_prs": len(prs),
    }, indent=2))


if __name__ == "__main__":
    main()
```

The definitions in the docstring are the contract. If you change one, re-run the baseline with the new definition, or you're comparing apples with oranges.

And the part SwiftLaunch skipped: put it on a schedule. `.github/workflows/dora-monthly.yml` opens an issue with last month's numbers on the 1st of every month, ready for the retro:

```yaml
name: dora-monthly
on:
  schedule:
    - cron: "0 6 1 * *"
  workflow_dispatch:

permissions:
  contents: read
  actions: read
  pull-requests: read
  issues: write

jobs:
  report:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - name: Last month's numbers into an issue
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          since=$(date -u -d "$(date -u +%Y-%m-01) -1 month" +%Y-%m-%d)
          until=$(date -u +%Y-%m-01)
          python3 ops/dora_metrics.py --since "$since" --until "$until" > dora.json
          gh issue create --title "Delivery metrics, month starting $since" \
            --label metrics --body-file dora.json
```

> **Enterprise tip:** ApexBank's version reads Azure DevOps instead: pipeline runs for deployments, pull requests from Azure Repos, and work items for incidents and escaped defects. It runs per team, because a bank-wide median hides everything interesting. Check the Azure DevOps REST and Analytics docs for the endpoints.

### 11. Uday's explain-first file

`CLAUDE.local.md`, gitignored, agreed with Nupur and reviewed at week 6:

```markdown
# Uday's working mode for my first months

- Explain first. Before any code, explain the plan in plain English and list the files involved.
  Wait for me to say "go".
- Core logic (business rules, SQL, payments): don't write it. Give me hints and a failing test.
  I write the first version; then review my version like a senior would.
- Boilerplate (types, wiring, fixtures): you may write it, then list what you wrote and why.
- After each change, ask me one question that checks I understood it. Don't give the answer
  until I've tried.
- If I say "just do it" on payments, auth or migrations, remind me of this file.
- Before I open a PR, remind me: explain it to a teammate without you open. If I can't, it isn't ready.
- When I'm stuck for more than 20 minutes, suggest who on the team to ask, not just the answer.
```

### Guardrails checklist

- [ ] A 90-day baseline exists, with written metric definitions, before the rollout starts.
- [ ] `hotfix`, `incident` and `escaped` labels are used from day 1.
- [ ] The metrics report runs on a schedule, and a named person reads it monthly.
- [ ] No personal accounts or keys for company code; any key that touched a chat app is rotated.
- [ ] One shared `CLAUDE.md` under 100 lines, with a named owner, changed only by PR.
- [ ] Shared settings: plan mode by default, bypass disabled, secrets denied and hooked, ask on push, installs, migrations and sensitive paths.
- [ ] Personal preferences live in `settings.local.json` and `CLAUDE.local.md`, both gitignored.
- [ ] Risky skills (migrations) have `disable-model-invocation: true` and can't apply changes.
- [ ] MCP servers use read-only tokens by default; each new server is a PR reviewed by two people.
- [ ] The PR template requires blameless AI disclosure and "what and why" in the author's own words.
- [ ] Branch protection requires human approval; agents never approve, merge or push to `main`.
- [ ] Every CI AI job has `--max-turns`, `--max-budget-usd`, `timeout-minutes`, a concurrency group and the `AI_CI_ENABLED` kill switch; comment triggers ignore bots and non-members.
- [ ] CI spend runs through a capped workspace (or an Azure budget plus the kill switch on Foundry); Pranav decides overruns.
- [ ] Juniors have explain-before-merge, a tutor subagent, a pairing partner and narrower permissions in month 1.
- [ ] Build, test and deploy all work with every agent switched off.

## War stories

> **Production war story: the $214 Saturday.** In week 1, before ADR-007, Pranav left a session running on Friday evening on his personal key. He'd asked it to "get the integration tests green". One test was flaky because it depended on a third-party sandbox that rate-limited at night. The agent retried, tweaked timeouts, re-ran the suite and retried again, for nine hours. There was no turn cap, no budget cap and no timeout, because it was an interactive session nobody was watching. The fix wasn't "be careful". It was **structural**: company accounts with spend limits, `--max-turns` and `--max-budget-usd` on anything unattended, and a CLAUDE.md line: "if a test fails three times with different errors, stop and report; don't keep changing timeouts".

> **Production war story: the bot that summoned itself.** In week 3, the review job's summary comment quoted a reviewer's line, "ask `@claude` for tests". The mention-triggered workflow saw `@claude` in a new comment, and the bot's own comment triggered the bot. Twelve runs in forty minutes before Tara noticed. The per-run `--max-budget-usd` and the concurrency group (one run at a time per PR) held the damage to about $15. The fix: ignore bot authors and require a team-member association, as in the blueprint. Comment-triggered automation retriggering itself is a well-known pattern, and it's why caps go on **before** the first workflow, not after the first incident.

> **Production war story: the metrics script that said 0%.** The first run of the baseline script reported a change failure rate of **0%** over 90 days. Everyone knew that was wrong; Ojas alone remembered two hotfixes. Nobody had ever labelled a hotfix, so the script found none. Tara searched PR titles for "fix prod", "hotfix" and "revert", found 7 over the period, labelled them by hand, and re-ran it: 8%. A metric is only as honest as the habit that feeds it. That's why **labels start on day 1**, and why the monthly report shows the raw counts next to the percentages.

## Interview corner

**Q: You have 30 days to roll out an agentic workflow to a six-person team. What do you do?**
A: Week 1: a baseline (deployment frequency, lead time, change failure rate, recovery time, plus PR size, review wait and escaped defects) with written definitions and labels; one shared `CLAUDE.md` with an owner; safe settings; a sceptic and an enthusiast as volunteers. Week 2: stack, budget caps, skills for the most frequent workflows, read-only MCP, a PR template with disclosure. Week 3: CI review with hard caps and tests on demand. Week 4: measure, decide each practice separately, and **schedule** the measuring. More in [Interview bank · Tier 2](#agentic-interview-tier2).

**Q: How do you cap AI spend on a small team without a FinOps function?**
A: Layers. Per run: `--max-budget-usd`, `--max-turns`, job timeouts and concurrency. Per month: a capped Console workspace for CI, or an Azure budget if billed through Foundry, remembering that Azure budgets alert but don't stop. Plus a kill-switch variable every AI workflow checks. People go on per-seat plans; robots on capped metered keys. See [Interview bank · Tier 3](#agentic-interview-tier3).

**Q: How do you onboard a junior engineer so the agent helps them learn instead of replacing learning?**
A: Explain before merge, without the agent open. Plan mode and an explain-first local `CLAUDE.md`. A read-only tutor subagent. They write core logic while the agent writes boilerplate. Pairing twice a week, deliberate no-agent tasks, narrower permissions in month 1. Measure their ability to explain and review, not their PR count.

**Q: Which productivity metrics would you refuse to report, and why?**
A: Lines of code, "percentage written by AI", PR count, acceptance rate and tokens. They reward volume or usage, not outcomes. Report DORA metrics with quality counterweights (change failure rate, escaped defects), and watch review-wait share and the PR-size tail, because agents make big diffs cheap. See [Interview bank · Tier 1](#agentic-interview-tier1).

**Q: What transfers from a startup's AI rollout to a bank's, and what doesn't?**
A: The order transfers (baseline, foundations, habits, pipeline, evidence), and so do disclosure, junior onboarding and pilot-with-a-sceptic. The mechanisms and the timescale don't: keys become Entra and Foundry behind a gateway, repo settings become managed settings, the GitHub Action becomes a headless job in Azure Pipelines, and the day-30 decision becomes model-risk validation with eval evidence over a quarter.

## Check your understanding

1. Why take the baseline before anyone changes anything, rather than at the end of month 1?

<details><summary>Answer</summary>

Because once people change how they work, the "before" is gone. Without it you can't tell improvement from noise, and you can't notice when something gets worse.

</details>

2. Lead time fell from 2.9 to 2.5 days while the review-wait share rose from 38% to 44%. Did review get faster?

<details><summary>Answer</summary>

No. About 1.1 days of each was waiting for review both times. All the gain came from writing and testing; review capacity is the next bottleneck.

</details>

3. Which belongs in settings rather than a skill: "match the reference endpoint" or "never apply a migration"?

<details><summary>Answer</summary>

"Never apply a migration". It's irreversible, so it needs a control (an `ask` rule), not prose the model might skip.

</details>

4. A workflow's runs each cost about $1.50 and the per-run cap is $2. What stops it costing $60 a day?

<details><summary>Answer</summary>

Not the per-run cap. An explicit trigger (an `@claude` mention or a schedule) stops the runs happening, and the workspace limit is the monthly backstop.

</details>

5. Uday's PR passes review, but he can't explain one change without the agent open. What happens next?

<details><summary>Answer</summary>

It goes back to him with a question, not an answer, and merges once he can explain it. The gate is understanding, not green checks.

</details>

6. Which part of SwiftLaunch's 30 days should ApexBank copy exactly, and which part can't it copy?

<details><summary>Answer</summary>

Copy the order: baseline, foundations, habits, pipeline, evidence, plus scheduled measuring. It can't copy the calendar or the mechanisms: keys, repo-only settings and the GitHub Action become Foundry with Entra, managed settings and headless jobs in Azure Pipelines.

</details>

## Key takeaways

- **Baseline first.** Agree metric definitions and labels on day 1, or you'll never know if anything worked.
- **One shared configuration in the repo, with a named owner.** The file nobody owns is the file that rots.
- **Volunteers first: a sceptic and an enthusiast**, reviewing each other. Their failure notes become your `CLAUDE.md`.
- **Guardrails before scale:** settings, accounts and budget caps first; skills and MCP next; CI automation after.
- Write **skills for your most frequent workflows**, and make risky ones human-started with minimal tools.
- **Disclose AI assistance blamelessly**, and make authors explain changes in their own words.
- **Cap spend in layers:** per run, per month, plus a kill switch. Runaway loops cost more than steady use.
- **Measure outcomes, not activity**, and keep measuring. SwiftLaunch's day-30 data already showed the review bottleneck it hit in month 6; nobody looked again.
- **Onboard juniors to learn, not to accept:** explain before merge, a tutor, human pairing, and narrower permissions at first.
- **Enterprises should copy the order, not the calendar**, and learn from what the startup skipped.

## Sources

- Claude Code: Manage Claude's memory (`CLAUDE.md`, rules, imports) — https://code.claude.com/docs/en/memory
- Claude Code: Settings and permissions — https://code.claude.com/docs/en/settings
- Claude Code: Hooks reference — https://code.claude.com/docs/en/hooks
- Claude Code: Agent skills — https://code.claude.com/docs/en/skills
- Claude Code: Subagents — https://code.claude.com/docs/en/sub-agents
- Claude Code: MCP — https://code.claude.com/docs/en/mcp
- Claude Code: GitHub Actions — https://code.claude.com/docs/en/github-actions
- Claude Code: Headless mode and CLI reference — https://code.claude.com/docs/en/headless
- Claude Code: Sandboxing — https://code.claude.com/docs/en/sandboxing
- Claude Code: Monitoring usage with OpenTelemetry — https://code.claude.com/docs/en/monitoring-usage
- Claude Code: Manage costs — https://code.claude.com/docs/en/costs
- Model Context Protocol — https://modelcontextprotocol.io
- GitHub MCP server — https://github.com/github/github-mcp-server
- GitHub Docs: Creating a pull request template — https://docs.github.com/communities/using-templates-to-encourage-useful-issues-and-pull-requests/creating-a-pull-request-template-for-your-repository
- GitHub Docs: About protected branches and rulesets — https://docs.github.com/repositories/configuring-branches-and-merges-in-your-repository
- GitHub CLI manual — https://cli.github.com/manual/
- Microsoft Learn: Create and manage budgets — https://learn.microsoft.com/azure/cost-management-billing/costs/tutorial-acm-create-budgets
- Microsoft Learn: Cost Management Query API — https://learn.microsoft.com/rest/api/cost-management/query
- Microsoft Learn: Microsoft Foundry documentation — https://learn.microsoft.com/azure/ai-foundry/
- DORA research and the four key metrics — https://dora.dev
- The SPACE of Developer Productivity (ACM Queue) — https://queue.acm.org/detail.cfm?id=3454124
- OWASP Top 10 for LLM Applications — https://genai.owasp.org/llm-top-10/
