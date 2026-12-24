---
title: Chapter 8 · The small-team playbook, day 1 to day 30
track: Agentic SDLC
date: 2026-12-01
summary: SwiftLaunch's 30-day plan week by week, from a DORA baseline, one shared CLAUDE.md and two volunteers to skills, CI review, budget limits and a new junior developer. Also what really happened, a complete starter kit and an honest list of what ApexBank can and cannot copy.
---

Four good weeks. The new tool works, people smile, and then somebody asks one simple question: what did it bring us? After this chapter, you can plan the first 30 days of a small team so that you have an answer, and no surprise on the bill.

## Learning objectives

After reading this page, you'll be able to:

- Explain why you take a baseline before changing anything.
- Plan the four weeks of a small-team rollout.
- Set budget limits without a cost team.
- Help a junior engineer learn without depending on the agent.

## In short

Small teams rarely fail with agentic development (working with AI agents) because they lack tools. They fail because six people build six different setups, nobody sets a budget and nobody measures. A month later, nobody can say if it worked.

This chapter is SwiftLaunch's 30-day plan, week by week:
- a baseline (starting measurement) in week 1;
- one shared setup;
- volunteers before everyone;
- safety rules before growth;
- a keep, change or stop decision on day 30, based on numbers.

Each week also says **how it really went**. SwiftLaunch followed half the plan. The half it skipped is the half that caused pain in later chapters.

Then Rohan joins, and the kit must work for someone who is still learning. At the end you get a complete starter kit to copy, and an honest list of what ApexBank can borrow.

## Words you need

| Word | Simple meaning |
|---|---|
| Baseline | A measurement taken before anything changes |
| DORA metrics | Four standard scores for how well a team delivers software |
| Repo | The place where code is stored |
| PR (pull request) | A request to add your change to the main code |
| CLAUDE.md | A file of project rules that Claude reads |
| Settings file | A file that says what the agent may do |
| Skill | Written steps the agent loads for one kind of task |
| Hook | A command that runs automatically at a set moment |
| MCP server | A connector that gives the agent access to another tool |
| CI | A system that builds and tests each change automatically |
| Guardrail | A safety rule or limit |
| Deploy | Put a new version on the live servers |
| Token | A small piece of text; models are priced by tokens |
| Onboarding | Helping a new person start work |

## The bottleneck

One small team is full of energy and has no numbers. One bank looks at that team and asks why everything takes so long at home.

### SwiftLaunch: six engineers, six setups, zero numbers

It is **week 1, Friday, 16:00.** PR #412 ([Chapter 1](#agentic-what-is)), the 41-file sign-in code rewrite that nobody could review, has been closed. A new try, "the redo", has started. The floor shakes from the print shop's machines downstairs.

Vikram connects each laptop to the meeting room TV, one after another. "Show me how you really use AI. Not how you would like to. How you did it this week." It takes 40 minutes, and it is worse than he thought:
- **Amit** clicked "don't ask again" on so many questions that his agent now runs almost everything without a check. "The questions slow me down."
- **Pooja** tried an agent once. It imported the old payments client in three places, and she has not opened it since. "It does not know our code, and I do not have time to teach it."
- **Vivek** never installed anything. He owns payments, and he does not want a tool he does not understand anywhere near them.
- **Ritu** pastes Azure error messages into a free chat app on her phone. Twice, the text she pasted included a Postgres connection string (database address and password).
- **Vikram** himself uses a personal API key (access key) paid with his own card. Last Saturday a session he left running kept retrying a flaky test (one that fails at random) for nine hours: **$214**.

Then Sunita walks over. "On Monday I will give you a budget for this. Before I do, tell me how we will know if it is working. The report to investors goes out at the end of the month, and I want one honest number."

Nobody has one. There is no baseline. And Rohan, their first junior developer, starts in month 2.

That evening Vikram sends you a message:

> "Give me a 30-day plan. One page. No platform team, no new people. Sunita will give us a strict monthly budget on Monday, probably around $1,500 for everything. By day 30 I want to know whether to do more or do less, and I want Rohan to join a sensible setup."

### ApexBank: "Why can't we do it in 30 days?"

It is **month 2.** Vikram posts SwiftLaunch's 30-day plan, with its mistakes, on a professional network. Sandeep sends the post to Manoj with one line: "A startup did this in 30 days. Why is our plan six months?"

Manoj books an hour with you. He brings a list of reasons why ApexBank's rollout (release to everyone) cannot be like SwiftLaunch's:
- **Rekha:** every new AI use must pass model risk approval before real use, and the first one usually takes 6–8 weeks.
- **Shweta:** no API keys on laptops. Claude only through Microsoft Foundry with Entra ID and Private Endpoints (private network addresses). Managed settings (locked company settings) sent to 650 machines by MDM (device management tool). No internet access from build machines.
- **Seema:** every token must be charged to a cost centre (a team budget).
- **What they have:** 1,400 repos on Azure DevOps, not GitHub, and no shared rules file anywhere.
- **Size:** a setting that slightly annoys one SwiftLaunch engineer becomes 650 helpdesk tickets. A risk that hits one PR in fifty at SwiftLaunch hits dozens every week at ApexBank.

Manoj admits that Sandeep's real question is not "why are we slow". It is "**what do we do that we do not need to, and what do they skip that we cannot?**" This chapter ends on that question.

## How the agentic solution works

Here is the plan, week by week, followed by month two. A **baseline** is a record of how the team works today, taken before anything changes.

> [!IMPORTANT]
> Take the baseline in week 1, before anyone changes how they work. You can't rebuild the "before" picture later.

### Five rules behind the 30 days

1. **Measure before you change anything.** Without a baseline in week 1, you will never know.
2. **One shared setup, in the repo, reviewed like code, with a named owner.** Personal changes go in local files that git ignores. For example, the way the agent talks to Vikram is private. The list of blocked files isn't.
3. **Volunteers first: a doubter and a keen person, reviewing each other.** Keen people find what is possible. Doubters find where it fails.
4. **Safety rules before growth.** Settings and budget limits come before skills and CI automation.
5. **Decide on day 30 with data, then keep measuring.** Each practice gets its own decision, and measuring happens on a schedule.

**In plain English:** measure first and share one setup. Start small with people who will tell you the truth. Add safety before speed. Decide with numbers, and then keep checking.

**The everyday analogy:** think of starting at a gym. You do not begin with six training days a week and a cupboard full of supplements. You weigh yourself on day 1. You go twice a week with a friend who knows the right technique. You add weight only when your technique is right. You check the numbers after a month, and every month after that. But at the gym only you get hurt. At SwiftLaunch, bad technique harms customers' checkout pages. So the "safety rules before weight" rule matters more, not less.

```mermaid
flowchart LR
  W1["Week 1<br/>baseline, CLAUDE.md, settings<br/>two volunteers"] --> W2["Week 2<br/>stack and budget, three skills<br/>GitHub MCP, PR template"]
  W2 --> W3["Week 3<br/>CI review<br/>tests on demand"]
  W3 --> W4["Week 4<br/>measure and decide"]
  W4 --> D31["Month 2<br/>onboard Rohan"]
  W4 -.->|"change or stop"| W1
  W4 -.->|"every month"| M["Scheduled<br/>metrics report"]
```

**Where people stay involved for all 30 days, and why:**

| Decision | Who | Why it stays human |
|---|---|---|
| Approving and merging every PR | A human reviewer; branch protection (rules for the main branch) requires it | Someone is responsible; the agent cannot approve its own work |
| Adding an MCP server or giving more permissions | A PR reviewed by two people | Each new tool is a new way in for data and attacks |
| Going over budget | Vikram | Money is a business decision, not a default setting |
| Keep, change or stop on day 30 | The whole team, with the numbers | People who do not believe in a practice quietly stop doing it |
| What Rohan writes himself | Rohan and his mentor (guide) | You learn skills by doing, not by watching |

> **Boundary check:** these rules suit a team small enough to sit around one table and trust each other. They assume everyone can see everyone's PRs and that one person can say "stop". With more than about 20 engineers, or with outside contractors, "soft rules in a shared file" are no longer enough. You need the locks in [the enterprise playbook](#agentic-enterprise).

**Edge cases and exceptions:**

- **A team with no doubter.** If all six are keen, choose one. Give Pooja's job (write down every failure) to the most careful person. Change it every month, so nobody becomes "the person who blocks things".
- **A team that already uses agents fully.** If everyone has used agents for months, you cannot take a clean "before" baseline. Use the last 90 days anyway, label it "partial adoption", and compare with your own trend, not with an imagined zero.

> **Mini-challenge:** Amit says rule 4 is the wrong way round: "Let's turn on CI review now and add limits when we see the bill." What does the week 2 story say about that, in one number?

<details><summary>Answer</summary>

$63. His workflow (automated job) ran on every push with no limit. It spent about 4% of the monthly budget in one day, on a branch that nobody merged. Adding limits takes minutes. Without them, the first bill arrives before anyone looks.

</details>

### Week 1: baseline, one CLAUDE.md, safe settings, two volunteers

**In plain English:** a baseline is a photo of how the team delivers today, taken before anything changes. Next month you then compare with a fact, not a feeling.

**Day 1: take the baseline before anyone changes anything.** Ritu runs the metrics script from the blueprint (ready-made files) on the last 90 days of GitHub data. She keeps the final four weeks as the "before agents" period to compare with.

It takes about two hours. Most of that time is spent agreeing what the words mean, not running code.

"Does a release to the test copy count as a deploy?" asks Pooja.

"No," says Ritu. "Only what a customer can use."

"Then we deploy less often than I thought."

**The four DORA metrics.** DORA is a long-running research programme on how well teams deliver software:

| Metric | Plain-English meaning | How SwiftLaunch measures it from GitHub | The trap |
|---|---|---|---|
| **Deployment frequency** | How often you release to production (the live system) | Successful runs of the deploy workflow on `main`, per working day | Counting releases to staging (test copy) |
| **Lead time for changes** | How long from the first commit to running in production | From the first commit on a PR to the first successful deploy after it was merged | Measuring only from opening to merging |
| **Change failure rate** | What share of deploys cause a problem that needs a fix | Merged PRs labelled `hotfix` or `revert` (undo), divided by deploys | Nobody labels hotfixes, so it shows 0% |
| **Failed-deployment recovery time** | How long it takes to recover when a deploy goes wrong (earlier called MTTR) | `incident` issues, from opened to closed | Closing the issue days after recovery |

**Four extra numbers:**

| Metric | Why it matters with agents |
|---|---|
| **PR cycle time** (from open to merge) | Agents make writing faster. Did the whole process get faster, or did the queue only move? |
| **Time to first review**, and the share of lead time spent waiting for it | The real slow step in most small teams; it is an early sign of tired reviewers |
| **PR size** (lines changed, median and 90th percentile) | Agents make big changes cheap to write and costly to review |
| **Escaped defects** | Bugs found by customers, labelled `escaped`; the quality check against speed |

From day 1, SwiftLaunch uses three labels:

- every hotfix (urgent fix) PR gets `hotfix`;
- every production problem gets an `incident` issue, closed when the service works again;
- every bug found by a customer gets `escaped`.

Without labels, change failure rate is a guess.

**A real-life worked example: one PR, two clocks.** This is one PR from the baseline period, a waitlist export, as the metrics script sees it:

| Event | When |
|---|---|
| First commit on the branch | Monday 10:00 |
| PR opened | Tuesday 15:00 |
| First human review | Wednesday 16:00 |
| Merged | Wednesday 17:00 |
| First successful deploy after the merge | Thursday 09:30 |

- **PR cycle time** (opened to merged) is 26 hours.
- **Lead time** (first commit to production) is 71.5 hours, about three days.
- **Time to first review** is 25 of those hours. That is about 35% of the lead time, close to the baseline's 38%.

A team that measured only cycle time would miss the Monday and the Thursday. Those are exactly the days that agents change the most (writing faster) and the least (waiting for deploys).

> **Boundary check:** ninety days for a team of six is about 200 merged PRs and fewer than ten failures. That is enough to see a big change, not a small one. For example, 7 failures give a rate of about 8%. One failure more, and it's already about 9%. Agree the definitions carefully and accept that the numbers only show a direction. False precision is worse than none.

**Edge cases and exceptions:**

- **One deploy, many PRs.** If three PRs are merged before one deploy, they share a deploy time. That is correct for lead time. But deployment frequency can then fall while lead time improves. Read the two together.
- **PRs that are never deployed.** Changes to only documents or CI never reach the deploy workflow, so they have no lead time. The script skips them. Say so in the report, or someone will "fix" the total used for dividing.
- **Rebased branches.** A rebase (moving commits onto a newer base) changes commit dates but keeps author dates. That is why the script uses `authoredDate`.

**Numbers the team agrees not to report:** lines of code, "percentage of code written by AI", number of PRs, suggestion acceptance rate and tokens used. Each one rewards the wrong thing:
- Lines of code and number of PRs reward volume. For example, an agent can write 900 lines where 90 do the job.
- "% written by AI" rewards using the tool, not getting results.
- Acceptance rate rewards accepting.
- Tokens used is a cost, not a result.

(By month 6, Sunita had built her own dashboard from numbers like these. [Chapter 10](#agentic-change-roi) shows what happened next.)

> **Aha!** The baseline is not there to prove that AI works. It is there so you can **notice when it does not**. DORA's research on AI-assisted development warns that faster individuals do not automatically mean better delivery, and that bigger batches of change can reduce stability. Your own numbers are the only way to know which is true for you (see dora.dev).

**Days 1–3: two volunteers, a doubter and a keen person.** The plan puts **Pooja**, the doubter, with **Amit**, the keen one, on the sign-in "redo" from Chapter 1. Pooja does the writing and Amit reviews, then they swap. Vivek stays out on purpose: payments are not included until the safety rules are proven.

**Day 1: accounts.** No personal accounts or keys for company code. Ritu changes the Postgres password that went into the chat app. She also turns off Vikram's personal key in the two scripts that used it.

**Days 1–2: the CLAUDE.md, with an owner.** Create a first draft with `/init`, then **cut it to under 100 lines**:
- the commands to build, test and lint (style check);
- a map of the folders;
- the rules that matter most;
- a short "never" list;
- a working agreement: plan first for anything over three files; keep changes under about 300 lines.

Then name an **owner** who reviews it every month. Accept changes only by PR, and each line must name the mistake it prevents. [Chapter 4](#agentic-context) explains context engineering (giving the agent the right information) in detail.

> 🔗 **Deep dive:** The four DORA metrics, and how to collect them for any service, are in [Services · Deployments — Measuring delivery: the DORA metrics](#services-deployments/h-measuring-delivery-the-dora-metrics).

**Day 2: the settings.** `.claude/settings.json` is committed (saved) in the repo:
- **plan mode by default**, so new users read the plan before anything changes;
- **deny:** `.env` files, keys, `curl`, `printenv`;
- **ask:** commits, pushes, installs, and edits under `auth/` and `payments/`;
- **allow:** tests, lint and type checks;
- **hook:** a secrets guard before tool calls.

Bypass mode (no permission questions) is turned off in the shared file. Personal choices, such as a different default mode for experienced engineers, go in `.claude/settings.local.json`, which git ignores.

> **Watch out!** A project settings file is a **soft rule, not a lock**. Anyone can edit it or override it on their own machine. That is fine for six people who trust each other. At ApexBank, the same rules go in **managed settings** sent by MDM. There, `allowManagedPermissionRulesOnly` and `permissions.disableBypassPermissionsMode` really lock them.

**Every day: a 10-minute check.** At 16:30 the volunteers answer one question: "What did the agent do today that surprised you?" Every surprise becomes a one-line PR to `CLAUDE.md` or the settings.

**What must be true at the end of week 1:**
- The baseline exists, with written definitions.
- Both volunteers have used the setup on real tasks.
- `CLAUDE.md` is under 100 lines and has an owner.
- No secrets have gone into prompts.

> **Small team tip:** pair the **doubter** with the **keen person** and make them review each other. The keen one pushes the tool to do real work. The doubter writes down exactly where it failed. Those notes are your `CLAUDE.md`.

**How it really went.** The redo was a success: six small PRs, a median review time of 22 minutes and one real bug found in review. Pooja said: "I still don't trust it. I trust the process." Ritu committed the settings, and the baseline was taken.

One thing was missed: the **CLAUDE.md owner**. Nobody took the job. The file grew without checks and pointed agents to the old payments client.

By month 3 this helped cause nine double refunds ([Chapter 4](#agentic-context)). Pooja owns it now.

> **Mini-challenge:** the first baseline run showed a change failure rate of 0% (see War stories). Before anyone fixes the labels, which of the four DORA numbers can you still trust, and which is not real?

<details><summary>Answer</summary>

You can trust deployment frequency and lead time. They come from workflow runs and commit dates, which do not depend on labels.

Change failure rate and recovery time depend on people adding `hotfix`, `revert` and `incident` labels. So both are not real until the labels exist. That is why the labels start on day 1, before the first "after" number.

</details>

### Week 2: stack and budget, three skills, GitHub MCP, and a PR template

**Stack and budget first.** On Monday Sunita sets the limit: **$1,500 a month for everything, CI included**. Deciding how to spend it takes a week of work ([Chapter 2](#agentic-stack)). SwiftLaunch records the choice in ADR-007 (a decision record):
- **People** use Claude Code **Team plan seats**.
- **CI and bots** use an API key from a **separate Console workspace** with a monthly spending limit of **$250**, plus a $150 workspace for experiments.
- Every workflow is limited with `--max-turns` and `--max-budget-usd`. It starts only from a clear `@claude` mention or a schedule. Never on every push.

**Three skills.** Not the three most exciting tasks, but the three most common. They found them by counting the PRs of the last 90 days:

| Workflow | Share of PRs | Why it earns a skill |
|---|---|---|
| Add or change an API endpoint (web address the app answers) | 31% | The most common task; every engineer did it a bit differently |
| Database migration (change to the database structure) | 12% | Rare, but it caused 40% of the incidents in the baseline period |
| Getting a PR ready for review | 100% | Checks, size, description, AI note: done every time, done badly when in a hurry |

A **skill** is like a senior engineer's advice written down. It is a `SKILL.md` file with instructions, optional scripts, and frontmatter (settings at the top) that says when to use it and which tools it may use. Three rules for writing one:
- **The description starts it.** Claude decides whether to use a skill from its `description`. So say exactly when: "use whenever a task adds or modifies a route under `apps/api/src/routes`".
- **People start risky skills.** `/db-migration` has `disable-model-invocation: true`, so it only runs when someone types it.
- **Give as few tools as possible.** The migration skill can *create* migration files but cannot *apply* them (run them on the database).

**In plain English:** a skill is a short written "this is how we do it here". The agent reads it only when the task matches. So the knowledge is there when needed and out of the way when not.

**The everyday analogy:** recipe cards on the wall of a restaurant kitchen. The head chef does not read out every recipe at the start of each shift. A cook takes the right card when that dish is ordered. But a cook reads the card's title and knows what it is for. The agent decides from the `description` alone. A vague description is a card nobody can find. A description that is too wide is a card that gets into every dish.

**A real-life worked example: the endpoint skill, from start to end.** It is week 5, because the skills were late (see below). Pooja asks: "Add an endpoint that returns the waitlist count for a storefront."

1. The task is about a new route under `apps/api/src/routes`. This matches the `api-endpoint` description, so Claude loads the skill.
2. Step 1 of the skill: it writes the zod (data checking library) request and response schemas and **stops** to show them. Pooja sees that the count should not include people who unsubscribed, and says so.
3. It writes a small route, one service function and the tests that the skill asks for. These are success, bad input and not allowed. It also writes a unit test for the "leave out unsubscribed" rule.
4. Its report lists one thing it assumed and did not check: "storefront IDs are UUIDs" (long unique codes). Pooja checks; they are.

The skill cut a 20-minute review to 6 minutes, because the PR had the shape every reviewer already expected.

> **Boundary check:** a skill is advice the model chooses to follow. It is not enforced. `allowed-tools` limits what the skill allows. But it does not stop a session from using other tools under your normal permission rules. Anything that must never happen (applying a migration, reading `.env`) belongs in settings or a hook, not in the skill's text.

**Edge cases and exceptions:**

- **A description that is too wide.** Say the description is "Use for any backend work". It loads the skill into tasks that it does not fit. It also uses context (the model's working memory) every time. Name the folder, the file pattern or the action.
- **Two skills that both match.** If `api-endpoint` and a later `webhook-handler` skill both claim `apps/api/**`, the agent may choose either. Write the descriptions so they do not overlap, and say which one wins.
- **Skills get out of date like `CLAUDE.md`.** The example endpoint `waitlist.ts` changes, but the skill still points to the old pattern. Give each skill the same owner and monthly review as `CLAUDE.md`.

> **Mini-challenge:** one of the three skills has a rule that should really also be in settings. Which rule, and why?

<details><summary>Answer</summary>

The "Do NOT apply" rule in `db-migration`. Applying a migration cannot be undone and affects shared data. So it cannot depend on the model reading one line of text.

The settings put `Bash(pnpm db:migrate *)` on `ask`. That makes a person the gate, even if a session ignores the skill. The skill's job is the *how*. The settings' job is *never without a person*.

</details>

**GitHub MCP.** A shared `.mcp.json` file adds GitHub's remote MCP server. Claude can then read issues, PRs and review comments without anyone pasting them in. Each engineer's token is a **fine-grained personal access token with read access only**.

Writing to GitHub stays with `gh` commands that ask first. The rule: **a new MCP server is a PR to `.mcp.json`, reviewed by two people.**

**The PR template.** Every PR says how much AI helped:
- **none**;
- **AI-assisted**: I designed the approach; an agent wrote some of the code;
- **agent-authored**: an agent wrote most of the code, and I have read every line.

The author writes "what and why" **in their own words, not the agent's**.

Saying how AI helped is not about blame. It **sets how to review**. Reviewers read an agent-authored PR differently. For example, Pooja first checks if every function that it calls really exists. They look for invented APIs, changes that are too wide and tests that mock (fake) the real behaviour away. It also helps the metrics: you can compare rework and change failure rates for each type.

> **Watch out!** This only works if there is **no blame**. The first time someone is laughed at for "agent-authored", everyone starts choosing "AI-assisted". The person who leads the team should choose "agent-authored" on their own PRs first, on purpose.

**How it really went.** The stack choice and the budget limits were done. They are why the month stayed within budget. Amit's test of running on every push (41 runs, $63 in a day) became the warning story behind the "clear start only" rule.

GitHub MCP was done. The **skills and the PR template were late**. The stack choice took the whole week, and both felt optional.

The PR template finally arrived in month 6, as part of the new review design in [Chapter 10](#agentic-change-roi), after review queues had doubled.

### Week 3: CI review and test generation

**The plan: Claude reviews every PR that is not a draft.**

**In plain English:** an AI reads every PR first, before a person. It marks what it finds and never decides anything. A person still approves.

**The everyday analogy:** a proofreader (error checker) who reads every chapter before the editor. The editor's time goes to the ideas, not the spelling. But a proofreader does not invent words. An AI reviewer can report, with confidence, a bug that does not exist. That is why it only advises and never blocks.

It runs through `anthropics/claude-code-action@v1` with strict rules:
- one summary comment, with findings ordered by how serious they are, each with a file and line;
- it never approves or asks for changes;
- branch protection still needs one **human** approval.

**Tests are written when asked, not automatically.** A team member comments `@claude add tests for the referral edge cases` on a PR. The workflow from ADR-007 that reacts to mentions writes them to the PR branch.

Writing tests automatically on every PR sounds good. But it makes tests that check inner details, repeats tests that exist and doubles review time. [Chapter 6](#agentic-testing-review) explains test writing and self-healing builds in detail.

**Every CI job has four limits and an off switch:**
- `--max-turns` stops endless loops;
- `--max-budget-usd` stops spending that gets out of control;
- `timeout-minutes` stops jobs that hang;
- a `concurrency` group stops jobs piling up;
- a repository variable, `AI_CI_ENABLED`, which every AI workflow checks first.

This is the week 3 plan shown as the life of one PR, with a person as the final gate:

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

**How it really went.** Tests on request through `@claude` mentions worked from week 3. **Automatic review on every PR was put off**. After Amit's $63 day, Vikram wanted a month of cost data before adding anything that ran by itself.

By week 9 the queue of human reviews had reached two days, and invented APIs were breaking the build. The review job arrived then, under pressure ([Chapter 6](#agentic-testing-review)). Vikram said later: "The limits in week 2 had already solved the cost risk. Waiting was the expensive choice."

**A real-life worked example: what one review run can cost.**

- A typical review on Sonnet 5.5 costs about $0.18 at list price (the maths is under the budget limits below).
- The job's limit is `--max-budget-usd 1.00`. So a confused run that reads the whole repo stops at about five times the typical cost.
- `timeout-minutes: 15` stops a run that hangs.
- The concurrency group with `cancel-in-progress: true` means three quick pushes to one PR leave one review running, not three.

The worst case for one PR is a few minutes and a dollar. The worst case for the month is the $250 workspace limit.

> **Boundary check:** an AI reviewer sees the change and whatever it chooses to read. It will not notice a migration that was *not* added, a missing feature flag (on/off switch) or a business rule that nobody wrote down. It makes human review shorter. It does not replace the question "is this the right change?"

**Edge cases and exceptions:**

- **PRs from forks.** `pull_request` workflows from forks (outside copies of the repo) get no repository secrets, so the review job fails for outside contributors. That is the safe default. Do not "fix" it with `pull_request_target` ([Chapter 11](#agentic-security) explains why).
- **`synchronize` causes many runs.** Every push to an open PR runs the review again. That is why 80 PRs became about 130 runs in the cost estimate.
- **Comment loops.** A bot comment that mentions `@claude` can start the mention workflow. The blueprint's condition ignores bots and people who are not members; see the war story.

### Week 4: measure and decide

**In plain English:** week 4 compares the "after" numbers with the "before" numbers. For each practice it asks: keep it, change it or stop it?

**The everyday analogy:** a blood test. One number alone means little. A doctor compares it with your last result and the normal range, and looks for the value that is slowly moving the wrong way. But your blood does not change because you know it is being tested. Teams do.

On day 28 Ritu runs the metrics script again for days 1–30. Vikram sends a survey of five questions, loosely based on **SPACE** (a way to measure developer work: satisfaction, performance, activity, communication, efficiency). It asks about satisfaction, focus, trust in quality, review load, and "would you be upset to lose this?"

**Baseline vs day 30.** These numbers are illustrative, from a team of six over a short period. The baseline column is the four weeks before agents. [Chapter 10](#agentic-change-roi) compares month 6 with the same numbers.

| Metric | Baseline (before agents) | Days 1–30 | How to read it |
|---|---|---|---|
| Deployment frequency | 1.4 per working day | 1.6 | A little higher |
| Lead time for changes, median | 2.9 days | 2.5 days | Better, mostly because of the small PRs in the redo |
| Share of lead time waiting for review | 38% | 44% | **Early warning**: review is becoming the slow step |
| Change failure rate | 8% | 8% | No change, and that is the point: faster without breaking more |
| Failed-deployment recovery time | 3 h 10 min median | One incident | Too few to judge |
| PRs merged per week | 14 | 18 | Shows activity, not results |
| PR size, median / 90th percentile | 190 / 900 lines | 170 / 1,400 lines | Median down, **biggest PRs up**: a few very large agent PRs |
| Escaped defects | 6 per month | 5 | Good sign, not proof |
| AI spend | Unknown, spread over personal cards | About $1,050 of $1,500 | Visible, and within the limit |
| "I'd be upset to lose this" | — | 5 of 6 | Vivek: "neutral, ask me after payments" |

> **Watch out!** Thirty days, six people and about 70 PRs **shows a direction. It is not strong statistics**. People also work differently when they know they are being measured (the Hawthorne effect). Trust a trend only after three months. So **you must keep measuring after day 30.**

"Lead time is down!" says Amit. "It works."

"Then why is my pile of reviews not getting smaller?" asks Pooja.

It's a good question. Nobody picks it up.

**A real-life worked example: the number that was slowly getting worse.** Multiply each median lead time by its share of time waiting for review:

| | Lead time | Share waiting for review | Days waiting | Days doing everything else |
|---|---|---|---|---|
| Baseline | 2.9 days | 38% | about 1.1 | about 1.8 |
| Days 1–30 | 2.5 days | 44% | about 1.1 | about 1.4 |

The waiting time did not get shorter at all. **All of the improvement came from writing and testing faster.** So the next gain must come from more review time, not from more agent speed. The table was on screen at the decision meeting, and nobody did the multiplication.

> **Boundary check:** day 30 numbers can tell you something is wrong. They cannot tell you something is right. A change failure rate that stays flat for one month with one incident can mean "no worse". It can also mean "about to get worse". So make the decision for now only, and set a date to review it.

**Edge cases and exceptions:**

- **Goodhart's law** (when a measure becomes a target, people game it). Once lead time is the target, people split PRs to change the number, not to make review easier. For example, one change becomes three small PRs, and the reviewer must read all three together anyway. Watch PR count and PR size together.
- **You only see what survived.** Agent PRs that are given up never merge, so they never appear in lead time or cycle time. Also count PRs closed without merging. If not, the agent's failures disappear from the data.

**The decision meeting** gave every practice its own decision. This is what they decided, and how each choice turned out later:

| Verdict on day 30 | Practice | How it aged |
|---|---|---|
| **Keep** | Team seats, the CI workspace limit, limits per run, clear starts only | Good. AI spend stayed within the limit every month |
| **Keep** | Plan mode by default and the secrets hook | Good. Nobody has leaked a secret through an agent since then |
| **Keep** | Pairing a doubter with a keen person | Good. Pooja became the team's best context engineer |
| **Defer** (do later) | Automatic CI review | Bad. A two-day review queue by week 9 ([Chapter 6](#agentic-testing-review)) |
| **Ignore** | The rising share of review waiting and the very large PRs | Bad. By month 6, 61% of lead time was waiting for review ([Chapter 10](#agentic-change-roi)) |
| **Stop** | The daily 10-minute check, and with it the care of CLAUDE.md | Bad. An out-of-date `CLAUDE.md` and nine double refunds in month 3 ([Chapter 4](#agentic-context)) |
| **Forget** | Running the metrics script again | Bad. Nobody ran it until month 6. The blueprint now runs it on a schedule |

Sunita's number for the investor report was honest: "**Median lead time down from 2.9 to 2.5 days, change failure rate flat, AI spend inside a $1,500 cap. Early data.**"

> **Aha!** Day 30 already showed both of SwiftLaunch's later problems: the share of review waiting was rising, and the biggest PRs were growing. The data was there. **Nobody looked every month.** A scheduled report and a named owner cost almost nothing. Skipping them cost three months.

This is how the delayed and dropped items came back, in order:

```mermaid
timeline
  title How the skipped half of the plan came back
  Day 30 : Automatic CI review deferred : Review-wait share and PR-size tail ignored : Stand-down and metrics re-runs dropped
  Week 9 : Two-day review backlog : Hallucinated APIs break the build : CI review job added under pressure
  Month 3 : Stale CLAUDE.md contributes to nine double refunds
  Month 6 : 61% of lead time is waiting for review : Metrics script run again : PR template arrives with the review redesign
```

> **Mini-challenge:** the median PR size fell from 190 to 170 lines, but the 90th percentile rose from 900 to 1,400. Guess what happens to the share of review waiting over the next three months. Name the cheapest control that would have changed your answer.

<details><summary>Answer</summary>

It rises. The few very large PRs each take a reviewer a whole afternoon and block the queue behind them. It reached 61% by month 6.

The cheapest control was already in the plan and was missed. It was the `ship-pr` skill's rule "over about 300 lines, propose a split", with the size checkbox in the PR template. A CI check that labels PRs over a size limit costs ten minutes more.

</details>

### Month 2: onboarding Rohan without growing a dependency

Rohan is bright and keen, and used AI tools all through his degree. That is both the chance and the risk.

**The risk is losing skills, or for a junior, never building them.** A junior who just accepts agent output learns to *prompt* (write requests), not to *program*. He cannot review the agent's work, cannot debug at 1 a.m. and cannot tell a likely-looking wrong answer from a right one.

**The chance** is a teacher with endless patience, who will explain a 400-line file at 11 p.m. without getting annoyed.

**In plain English:** the agent must make a junior better, not only faster. The rules below make sure Rohan still does the thinking, with the agent as a teacher, not a secret writer.

**The everyday analogy:** a learner driver in a car with two sets of pedals. The instructor's pedal is for safety. But if the instructor drives every lesson from the passenger seat, the learner cannot pass anything. And a learner at least knows when the instructor braked. Rohan could not say which lines in his PR came from his own judgement and which from the agent, until Vivek asked.

**What happened first.** The plan for Rohan was very light: a laptop, a seat, the `CLAUDE.md` and some easy starter tickets. Within a week he was shipping agent-written PRs that passed review. In his third week, Vivek asked him a question.

Why did a webhook handler (code that receives messages from another service) check the signature before reading the message body? Rohan did not know. The agent had written it.

That was when the team wrote its rules for new people:

1. **Explain before merge.** Every PR from Rohan includes his own explanation of the change. Any reviewer can ask him to explain any line.
2. **Plan mode, and a local file that says explain first.** His `CLAUDE.local.md`, which git ignores (blueprint, section 11), tells Claude to explain the plan before writing code. For core logic it gives hints and a failing test, not the answer. After each change it asks him one question to check he understands.
3. **The agent as teacher.** A read-only `tutor` subagent (helper agent) answers questions, then tests him. Examples are "explain this module", "why does this test exist?" and "what would break if I removed this?" Claude Code's output styles, including ones made for learning, can help too. Check the current choices.
4. **He writes the core; it writes the routine code.** Business rules, SQL and payments logic: Rohan writes the first version, and the agent reviews it. Types, connecting code and test data: the agent writes them and lists what it wrote.
5. **Pairing** (two people working together). Two sessions a week with Pooja, where she says her thoughts aloud while reviewing agent output. One a week with Vivek on payments. Working with a person is how the *why* is passed on.
6. **Some work with no agent, on purpose.** One small task a week by hand, then compared with what the agent would have done.
7. **Fewer permissions in month 1.** No push without a question, and no agent edits in payments folders.

**How it really went.** The rules were right, but they were not enforced when the team got busy. In his first month Rohan merged 19 PRs, more than anyone. In month 6, a bug in the retry code in one of them made a customer's webhooks arrive twice ([Chapter 10](#agentic-change-roi)).

Vivek then made rule 1 a strict gate: **before you open a PR, explain the change without the agent open. If you can't, it isn't ready.** Rohan hated it for two weeks. By month 8 he was the one who found a missing idempotency key (ID that stops double actions) in a PR by Amit's agent.

That is the real test that he has grown up.

Rohan's first eight months, scored by how each moment felt at the time:

```mermaid
journey
  title Rohan learns to work without leaning on the agent
  section His first month
    Ships agent-written PRs that pass review: 4: Rohan
    Cannot say why the webhook handler checks the signature first: 1: Rohan, Vivek
    The team writes its onboarding rules: 3: Rohan, Pooja, Vivek
  section Month 6
    His retry bug sends a customer's webhooks twice: 1: Rohan
    Explain without the agent open becomes a hard gate: 2: Rohan, Vivek
  section Month 8
    Spots a missing idempotency key in an agent PR: 5: Rohan
```

**How to tell it's working:**
- Rework after review on the junior's PRs falls every month.
- They can explain any PR they have opened, without the agent.
- They start finding bugs in *agent* PRs.

> **Boundary check:** these rules slow a junior down in month 1, on purpose. They also cost seniors about three hours of pairing a week. They are not for an experienced new person who only needs to learn this code. For that person, the tutor subagent and a tour of the code are enough. Measure the cost honestly against rework on the junior's PRs.

**Edge cases and exceptions:**

- **"Just do it" at 6 p.m.** Deadlines are when rules are dropped. Rohan's `CLAUDE.local.md` tells the agent to remind him of the file when he says "just do it" about payments, auth or migrations. This puts the rule where he cannot ignore it.
- **A tutor that is too kind.** A tutor subagent that answers every question fully teaches nothing. Its instructions say: ask one question back, wait, then explain.

> **Mini-challenge:** in month 4, Rohan opens a 120-line PR. It passes CI and Amit approves it quickly. In the walkthrough that Vivek asks for, Rohan cannot explain why the retry uses the same idempotency key on every try. Merge or not?

<details><summary>Answer</summary>

Not yet. The code may well be right. But the gate is "explain it without the agent open", and he cannot.

Send it back with the question, not the answer: "What happens to a customer's card if the second try uses a new key?" When he can answer that, he will never forget it. That is why the gate exists. Approve it the same day.

</details>

> **Aha!** For a junior, the goal is not "use the agent less". It is "**always be able to work without it**". The agent can be the teacher. Working with a person builds judgement. The explain-before-merge gate keeps both honest when everyone is busy.

### Budget caps without a FinOps team

SwiftLaunch's limit is $1,500 a month, CI included. There is no person in charge of FinOps (cloud cost management). So the limits must work by themselves.

**In plain English:** set limits for every time period, from one run to one month. Then a loop that gets out of control stops in minutes, and slow growth is noticed in days, with nobody watching a dashboard.

**The everyday analogy:** a pay-as-you-go phone for a teenager. There is a limit on each call, a text message when the week's spending looks high, and a monthly top-up that simply runs out. But a phone's limits are exact. Claude Code's `--max-budget-usd` works from an estimate, and Cost Management data arrives hours late. So the instant walls are the limits on each run.

**Three ways to pay, and what each one limits:**

| | Per-seat plan (Claude Team or Enterprise) | Metered API key (Claude Console) | Microsoft Foundry |
|---|---|---|---|
| **Best for** | People using Claude Code by hand | CI jobs and scripts | Teams who want AI on the Azure bill |
| **Cost shape** | Fixed price per seat, with usage limits (check current plans) | Pay per token | Pay per token, billed in Claude Consumption Units on the Azure invoice |
| **Caps** | The plan's usage limits and admin controls (check) | Spending limits for each workspace in the Console (check current choices) | Azure budgets **send alerts but do not stop** spending; you add the stop |
| **Identity** | Single sign-on on higher plans (check) | An API key, which is a secret you must protect | Entra ID and managed identity; no keys needed |
| **Watch out** | Paying for seats nobody uses | A leaked key lets anyone spend your money | Needs an Azure Marketplace subscription; Fable models are not on Azure-hosted deployments |

**SwiftLaunch's split (ADR-007): people use seats, automated jobs use a metered key with a limit.** ADR-007's plan for later is to move to Foundry. That happens if a business customer asks for processing only on Azure ([Chapter 9](#agentic-enterprise)). If you are already there, the Azure budget in the blueprint is your monthly safety net.

**Limits in layers, from seconds to months:**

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

There are about 80 PRs a month (the day 30 rate of 18 a week). They are reviewed again after new pushes, which gives about 130 runs, or **about $23**. Tests written on request add about 35 runs at about $0.90 each, **about $32**.

That is well within the $250 CI workspace. Prompt caching (re-using text already sent) makes repeated context cheaper still. The seats are most of the monthly bill.

The lesson: **for a small team, CI is cheap, and loops that run out of control are expensive.** Vikram's nine-hour Saturday cost more than two months of CI reviews.

**A real-life worked example: Amit's $63 day, run again under ADR-007.** His every-push workflow ran 41 times for $63, about $1.54 a run. ADR-007's mention workflow limits a run to $2. So:

| Change | Effect on that day |
|---|---|
| Only the $2 limit per run | Nothing. Every run was already under $2; at most 41 × $2 = $82 |
| Clear start only (`@claude` or a schedule) | No runs at all, because nobody mentioned `@claude` on that branch |
| The $250 workspace limit | A safety net: it would have stopped him around day four of the same behaviour |

The limit per run stops *one* run that goes wild. The start rule stops *many* normal runs. You need both, and the start rule is the one that saved money that week.

> **Boundary check:** limits per run limit each run, not the day. With ten PRs active at once and one concurrency group per PR, ten limited jobs can run side by side. Only the workspace limit (or, on Foundry, the off switch) limits the total.

**Edge cases and exceptions:**

- **Chat sessions are outside the CI limits.** `--max-budget-usd` protects headless runs (runs with no person). Vikram's nine-hour Saturday was a chat session. What stops that now is a Team seat with usage limits instead of a personal metered key, plus the `CLAUDE.md` rule "three different failures, stop and report".
- **Prompt caching changes the estimate, not the limit.** Cached input is billed at a lower rate (check current cache pricing). So real runs often cost less than the example. Keep the limits as they are. Just do not be surprised when the bill is lower.

**Two things that are not limits:**
- **Cost Management data is late**, often by many hours. A daily script warns about trends; it cannot stop anything at once. Limits per run and per workspace are the instant controls.
- **The OpenTelemetry metric `claude_code.cost.usage`** is an *estimate*. It is very good for seeing who uses what, but it is not your bill.

### The lean governance checklist

SwiftLaunch's whole AI policy fits on one page, and every item has an owner.

"Why do we need names?" asks Amit. "The whole team can look after it."

"On a busy day, the whole team does nothing," says Pooja. "One person with a date in the calendar does."

1. **Owners.** Ritu owns AI tools and the budget; Pooja owns `CLAUDE.md` and the rules files; Vikram is the backup for both.
2. **Approved routes.** Claude Code on Team plan seats for people; the limited CI workspace for automated jobs. No personal accounts or keys for company code.
3. **Data rule.** No secrets, customer personal data or production logs in prompts. Settings deny `.env` files; the secrets hook blocks the rest; the PR template asks.
4. **New tools.** A new MCP server, plugin or wider permission is a PR reviewed by two people. Tokens are read-only by default.
5. **Say how AI helped.** Every PR says how much AI helped, without blame, with "what and why" in the author's own words.
6. **Human approval.** Every PR needs one approval from a person; migrations and payments need two. Agents never approve, merge or push to `main`.
7. **Budget.** Monthly limit, limits per run, off switch. Vikram decides about going over.
8. **Surprises.** Anything surprising an agent does goes in the team's agent-oops channel and gets a settings or `CLAUDE.md` fix within a day.
9. **Measurement.** The metrics report runs on the 1st of every month, and someone reads it at the retro (team review meeting).
10. **Juniors.** Explain before merge, a partner to work with, fewer permissions in month 1.
11. **Exit plan.** Build, test and deploy all work without any agent. Checked every three months. For example, Ritu turns the AI jobs off for a day, and the team still releases.
12. **Customer questions.** Keep a one-page answer to "how do you use AI on our data?" ready. The question arrives with the first large business customer ([Chapter 9](#agentic-enterprise)).

> **Boundary check:** a one-page policy works because six people can remember it and Vikram can say "stop". It stops working when nobody reads the monthly report (item 9). That is exactly what happened after day 30. A checklist with no date in the calendar is only a wish list.

### What ApexBank can borrow, and what doesn't transfer

Back to Manoj's list. You go through SwiftLaunch's plan line by line:

**The everyday analogy:** a restaurant chain. The recipe and the order of kitchen work travel from the first restaurant to the hundredth. The kitchen itself (ovens, suppliers, health checks) must be built again at each site. But a chain copies a recipe that is already proven. In SwiftLaunch's plan only the order is proven; half the steps were missed.

| SwiftLaunch practice | ApexBank verdict | How it changes at 650 engineers |
|---|---|---|
| Baseline before tools | **Borrow as is** | For each trial team, from Azure DevOps and Git data; at least six weeks of history |
| One shared `CLAUDE.md` with an owner | **Borrow the idea** | In layers: one managed `CLAUDE.md` for the whole company, project files in each repo, rules for certain paths ([Chapter 4](#agentic-context)) |
| Settings file in the repo | **Partly** | Managed settings sent by MDM lock the key rules; repo settings add team details |
| A doubter and a keen person | **Borrow the shape** | Two trial *teams* of about 8 people each: Karan's Payments team, plus one that is doubtful on purpose |
| Team seats and a limited metered key | **Doesn't transfer** | Foundry with Entra ID and Private Endpoints behind an API Management AI gateway (one controlled entry point) with token limits and charging teams ([Chapter 9](#agentic-enterprise)) |
| GitHub MCP from the public address | **Doesn't transfer** | The Azure DevOps MCP server, on an approved list in `managed-mcp.json` |
| CI review with the GitHub Action | **Doesn't transfer directly** | Headless `claude -p` in Azure Pipelines on private build machines; there is no official integration, so they own the job |
| PR template with AI note | **Borrow as is** | Plus a field on the work item so auditors can check samples of agent-written changes |
| Budget limits and an off switch | **Borrow the idea** | Seema charges teams using API Management token numbers and Cost Management by cost centre |
| Rules for new juniors | **Borrow as is** | A managed settings profile for the first 90 days, and a mentoring programme about reviewing agent output |
| Decide on day 30 | **Doesn't transfer** | Model risk approval with test proof ([Chapter 12](#agentic-evals)); a check at the end of the quarter |
| 30 days | **Doesn't transfer** | Managed settings, the gateway, model risk approval and a data handling review come **before** week 1; the first group takes three months |

**What ApexBank should copy exactly: the order.** Baseline, foundations, habits, pipeline, then proof. Most large company rollouts fail by doing it backwards: licences for everyone, then a policy, then trying to measure with no baseline.

The same order at both sizes, with the backwards version next to it:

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

**What ApexBank should learn from SwiftLaunch's mistakes:** put measuring on a schedule with an owner. Do not delay automatic review when the number of PRs rises. The day 30 data showed both of SwiftLaunch's later crises.

**What SwiftLaunch skips but ApexBank cannot:**

- proof for model risk;
- audit records;
- a review of data residency (where data is processed);
- a review of Anthropic's business terms together with Microsoft's;
- separation of duties (no single person controls every step).

SwiftLaunch will need a lighter form of several of these when its first large business customer sends a list of questions.

Manoj's summary for Sandeep: "**We can't copy their calendar. We can copy their order, and learn from what they skipped.**"

> **Boundary check:** "copy the order" assumes ApexBank's trial teams can act like SwiftLaunch: small, trusting and able to change their own process in a week. A trial team may need a slot on the change board to edit its own `CLAUDE.md`. Then the order still works, but learning is much slower. Give trial teams the right to change their own repo settings inside the managed safety rules.

> **Mini-challenge:** Seema asks: "Can we copy SwiftLaunch's per-run `--max-budget-usd` caps and skip the gateway quotas?" What do you tell her?

<details><summary>Answer</summary>

Copy the limits per run for every pipeline job. They cost nothing and stop loops that run out of control. But they cannot replace gateway quotas (usage limits), for three reasons:

- they do not cover chat sessions on 650 laptops;
- they are estimates, not billing data;
- they give no numbers per team for charging.

APIM's `llm-token-limit` and token measurements do all three. It is the same idea as SwiftLaunch, enforced where a large company can see it.

</details>

## Small team vs enterprise: the trade-offs

The six-person team and the bank have very different needs. Look for the parts of the plan that do not travel.

### SwiftLaunch (6 engineers, $1,500 a month)

"So what do we keep?" asks Sunita.

"Everything that five of us would miss," says Vikram.

"And the sixth one?" asks Vivek.

"The sixth one is you. We'll ask you again after payments."

| | |
|---|---|
| **Challenges** | Six different home-made setups; secrets pasted into chat apps; personal keys; no baseline; a junior arriving in month 2; no time for process |
| **Available solutions** | Shared `CLAUDE.md` with an owner; settings with plan mode and a secrets hook; three skills; GitHub MCP with read-only tokens; a PR template with AI note; Claude GitHub Action for review; limits per run, a limited CI workspace and an off switch; a 100-line metrics script on a schedule |
| **How to choose** | Most frequent first: write skills for what you do every week. Safety rules before automation. Keep anything that moved a DORA number or that 5 of 6 people would miss; remove the rest. Never stop measuring |
| **Advantages** | Fast (30 days); cheap; the whole team makes the rules; easy to undo |
| **Disadvantages** | Settings are soft rules, not locks; only a few people hold the knowledge; very small samples make numbers unstable; good plans slip when the team is busy |
| **Hidden costs** | Keeping `CLAUDE.md` short and true; time to guide Rohan; seats for people who use them rarely; care with labels; someone reading the monthly report |

### ApexBank (650 engineers, regulated)

"Which of their files can we copy?" asks Sandeep.

"Almost none," says Manoj. "But we can copy the order. And we get their mistakes for free."

| | |
|---|---|
| **Challenges** | Model-risk validation; MDM rollout to 650 machines; private networking; chargeback; 1,400 repos; Azure DevOps rather than GitHub; CAB and audit |
| **Available solutions** | Managed settings and a managed `CLAUDE.md`; Foundry behind API Management; the Azure DevOps MCP server; headless Claude in Azure Pipelines; OpenTelemetry to Application Insights; trial teams with baselines; test sets for model risk |
| **How to choose** | Borrow SwiftLaunch's order and care with measuring. Replace its tools (keys, repo-only settings, the GitHub Action) with large company ones. Try with two teams, one of them doubtful, before any wider rollout |
| **Advantages** | Locked safety rules; can be audited; cost visible for each team; grows with the platform team's work |
| **Disadvantages** | Slow: three months, not one; lots of platform work at the start; distance between the people who set rules and the people who use them |
| **Hidden costs** | Platform team time; controlled changes to managed settings; keeping tests up to date; training reviewers (Deepak's tired reviewing in [Chapter 10](#agentic-change-roi)); helpdesk work from every bad default |

**The how-to-choose rule:** *copy the order and the measuring from small teams. Copy the controls from regulated ones. A small team needs locks only where a mistake cannot be undone. A large company needs them everywhere a mistake can happen again 650 times.*

The rule as a chart. Where each point is placed is a judgement, not a measurement:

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

This is a starter kit of real files. Copy the shape, then change it to fit your own repo.

Vikram now gives these files to any founder who asks, with the missed parts of the plan included. Where a later chapter grows a file into its full form, the section says so.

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

SwiftLaunch's full, current file is in [Chapter 4](#agentic-context). This is the shape to start with on day 1:

```markdown
# SwiftLaunch monorepo

"Launch in a day" platform for small online brands: storefront pages, waitlists, payments.
Owner: <name>. Reviewed monthly. Change by PR only; every line names the mistake it prevents.

## Map
- `apps/web`: Next.js App Router · `apps/api`: Node API (TypeScript)
- `packages/pay`: the ONLY payments client · `packages/db`: schema and migrations
- `infra/`: Bicep for Container Apps and PostgreSQL flexible server (owner: Ritu)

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

`.claude/settings.json`. It is the file from [Chapter 1](#agentic-what-is), changed to use pnpm (package manager), with bypass mode turned off and a formatter hook (tidies code layout) added:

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

Rules are checked in this order: deny, then ask, then allow. The first match wins. So `git push --force` is denied even though `git push` asks. `mcp__github` allows every GitHub MCP tool. That is only safe because each engineer's token is read-only. The token is the real control. Chapter 1 explains the secrets hook.

This is the path one tool call takes through this file:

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

> **Try this yourself:** turn on sandboxing (a fenced area for commands; `/sandbox`, or `sandbox.enabled: true`) on a branch and run your tests. Shell commands then have limits on files and network. Integration tests that start a Postgres container may need extra permissions. So try it before you commit it to the shared file. Check the sandboxing docs.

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

`.claude/agents/tutor.md` is the "agent as teacher" from Rohan's rules for new people:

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
Name the human who owns the area: Vivek (payments), Ritu (infra and CI), Pooja (front end, CLAUDE.md).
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

`.github/pull_request_template.md` is the starting version. [Chapter 10](#agentic-change-roi) grows it into the full template with risk levels, proof and a guide for reviewers.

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

`.github/workflows/claude-review.yml` is the week 3 starting version. [Chapter 6](#agentic-testing-review) replaces it with the full review and self-healing setup.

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

Tests written on request run through the `@claude` mention workflow from Chapter 2. Give that workflow's job this condition, so bots and outsiders cannot start it (see War stories):

```yaml
    if: >-
      vars.AI_CI_ENABLED != 'false' &&
      contains(github.event.comment.body, '@claude') &&
      github.event.comment.user.type != 'Bot' &&
      contains(fromJSON('["OWNER","MEMBER","COLLABORATOR"]'), github.event.comment.author_association)
```

Branch protection on `main` needs one human approval and passing checks. The bot's comment is not a check that can block or pass a PR. It is only advice.

### 9. Budget caps: an Azure budget and a daily cost alert

With the ADR-007 approach, the **Console workspace limit** is the hard monthly limit for CI. Once any pay-per-token AI runs through Microsoft Foundry, keep the Foundry resource in its own resource group and set a budget on it. `ops/budget.bicep` is deployed to a resource group, so it covers only that group:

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

An Azure budget **sends alerts**. It does not stop spending. The stop is the off switch below. Check the latest API version for budgets.

`ops/ai-cost-alert.sh` runs every day. It compares spending so far this month with the expected share for this day, and turns on the off switch at 100%:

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
  msg="STOP: ${msg} Budget reached. AI CI jobs are paused until Vikram re-enables them."
fi
curl -sS -X POST -H 'Content-Type: application/json' \
  --data "$(jq -n --arg t "$msg" '{text: $t}')" "$SLACK_WEBHOOK"
```

Cost Management data is late, often by many hours, so this script only warns about trends. Limits per run are still the instant control. The default `GITHUB_TOKEN` cannot write repository variables. So `GH_TOKEN` here is a fine-grained token or GitHub App token with that one permission.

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

`ops/dora_metrics.py` uses only the `gh` command-line tool and Python's standard library. Look for the labels in it. Without `hotfix` and `incident`, the script finds no failures, and the team looks perfect:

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

The definitions in the docstring (the text at the top of the script) are the agreement. If you change one, run the baseline again with the new definition. If not, you are comparing two different things.

Now the part SwiftLaunch skipped: put it on a schedule. `.github/workflows/dora-monthly.yml` opens an issue with last month's numbers on the 1st of every month, ready for the team review:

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

> **Enterprise tip:** ApexBank's version reads Azure DevOps instead: pipeline runs for deployments, pull requests from Azure Repos, and work items for incidents and escaped defects. It runs for each team, because one median for the whole bank hides everything interesting. Check the Azure DevOps REST and Analytics docs for the endpoints.

### 11. Rohan's explain-first file

`CLAUDE.local.md` is ignored by git. Rohan agreed it with Pooja and they review it in week 6:

```markdown
# Rohan's working mode for my first months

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

If you can look after only one box, take the third one. It's the box that SwiftLaunch forgot.

- [ ] A 90-day baseline exists, with written metric definitions, before the rollout starts.
- [ ] `hotfix`, `incident` and `escaped` labels are used from day 1.
- [ ] The metrics report runs on a schedule, and a named person reads it every month.
- [ ] No personal accounts or keys for company code; any key that went into a chat app is changed.
- [ ] One shared `CLAUDE.md` under 100 lines, with a named owner, changed only by PR.
- [ ] Shared settings: plan mode by default, bypass turned off, secrets denied and guarded by a hook, ask on push, installs, migrations and sensitive folders.
- [ ] Personal choices go in `settings.local.json` and `CLAUDE.local.md`, both ignored by git.
- [ ] Risky skills (migrations) have `disable-model-invocation: true` and cannot apply changes.
- [ ] MCP servers use read-only tokens by default; each new server is a PR reviewed by two people.
- [ ] The PR template requires a no-blame note on AI help, and "what and why" in the author's own words.
- [ ] Branch protection requires human approval; agents never approve, merge or push to `main`.
- [ ] Every CI AI job has `--max-turns`, `--max-budget-usd`, `timeout-minutes`, a concurrency group and the `AI_CI_ENABLED` off switch; comment triggers ignore bots and non-members.
- [ ] CI spending goes through a limited workspace (or an Azure budget plus the off switch on Foundry); Vikram decides about going over.
- [ ] Juniors have explain-before-merge, a tutor subagent, a partner to work with and fewer permissions in month 1.
- [ ] Build, test and deploy all work with every agent turned off.

## War stories

This story shows how a session left running can spend money while nobody watches.

> [!WARNING]
> Set a hard spending limit before you start. A warning alone does not stop a session that runs all night.

> **Production war story: the $214 Saturday.** In week 1, before ADR-007, Vikram left a session running on Friday evening on his personal key. He had asked it to "get the integration tests green". One test was flaky because it used another company's test system. That system slowed requests (rate limit) at night. For nine hours, the agent retried, changed timeouts, ran all tests again and retried again. It was a chat session that nobody was watching. So there was no turn limit, no budget limit and no timeout. The fix was not "be careful". It was **built into the system**. It added company accounts with spending limits, and `--max-turns` and `--max-budget-usd` on anything running alone. It also added a CLAUDE.md line: "if a test fails three times with different errors, stop and report; don't keep changing timeouts".

> **Production war story: the bot that called itself.** In week 3, the review job's summary comment quoted a reviewer's line, "ask `@claude` for tests". The workflow that reacts to mentions saw `@claude` in a new comment. So the bot's own comment started the bot. It ran twelve times in forty minutes before Ritu noticed. The limit per run (`--max-budget-usd`) and the concurrency group (one run at a time per PR) kept the damage to about $15. The fix: ignore comments from bots and require a team member, as in the blueprint. Automation that starts itself from its own comments is a well-known problem. That is why limits are added **before** the first workflow, not after the first incident.

> **Production war story: the metrics script that said 0%.** The first run of the baseline script reported a change failure rate of **0%** over 90 days. Everyone knew that was wrong; Vivek alone remembered two hotfixes. Nobody had ever labelled a hotfix, so the script found none. Ritu searched PR titles for "fix prod", "hotfix" and "revert". She found 7 in the period, labelled them by hand and ran it again: 8%. A metric is only as honest as the habit that feeds it. That is why **labels start on day 1**, and why the monthly report shows the raw counts next to the percentages.

## Interview corner

These questions ask you to defend a rollout plan. Answer in order: what you measure, what you set up and how you decide.

**Q: You have 30 days to roll out an agentic workflow to a six-person team. What do you do?**
A:

- **Week 1:** make a baseline with written definitions and labels. It covers deployment frequency, lead time, change failure rate, recovery time, PR size, review wait and escaped defects. Also set up one shared `CLAUDE.md` with an owner and safe settings. Pick a doubter and a keen person as volunteers.
- **Week 2:** tool choice, budget limits, skills for the most common tasks, read-only MCP, a PR template with an AI note.
- **Week 3:** CI review with strict limits, and tests on request.
- **Week 4:** measure, decide about each practice separately, and **schedule** the measuring.

More in [Interview bank · Tier 2](#agentic-interview-tier2).

**Q: How do you cap AI spend on a small team without a FinOps function?**
A: Use layers.

- Per run: `--max-budget-usd`, `--max-turns`, job timeouts and concurrency.
- Per month: a limited Console workspace for CI, or an Azure budget if billed through Foundry. Remember that Azure budgets send alerts but do not stop spending.
- An off switch variable that every AI workflow checks.

People use plans with a price per seat; automated jobs use limited pay-per-token keys. See [Interview bank · Tier 3](#agentic-interview-tier3).

**Q: How do you onboard a junior engineer so the agent helps them learn instead of replacing learning?**
A:

- Explain before merge, without the agent open.
- Plan mode and a local `CLAUDE.md` that says explain first.
- A read-only tutor subagent.
- They write the core logic; the agent writes the routine code.
- Work with a person twice a week, do some tasks with no agent on purpose, and give fewer permissions in month 1.

Measure if they can explain and review, not how many PRs they make.

**Q: Which productivity metrics would you refuse to report, and why?**
A: Lines of code, "percentage written by AI", PR count, acceptance rate and tokens. They reward volume or use, not results. Report DORA metrics with quality checks next to them (change failure rate, escaped defects). Also watch the share of time waiting for review and the very large PRs, because agents make big changes cheap. See [Interview bank · Tier 1](#agentic-interview-tier1).

**Q: What transfers from a startup's AI rollout to a bank's, and what doesn't?**
A: The order can be copied (baseline, foundations, habits, pipeline, proof). So can the AI note, the junior rules and trying first with a doubter. The tools and the time plan cannot:

- keys become Entra and Foundry behind a gateway;
- repo settings become managed settings;
- the GitHub Action becomes a headless job in Azure Pipelines;
- the day 30 decision becomes model risk approval with test proof, over three months.

## Check your understanding

1. Why take the baseline before anyone changes anything, rather than at the end of month 1?

<details><summary>Answer</summary>

Because once people change how they work, the "before" is gone. Without it you cannot tell a real improvement from normal changes, and you cannot notice when something gets worse.

</details>

2. Lead time fell from 2.9 to 2.5 days, and the share of time waiting for review rose from 38% to 44%. Did review get faster?

<details><summary>Answer</summary>

No. Both times, about 1.1 days was waiting for review. All the gain came from writing and testing. Review time is the next slow step.

</details>

3. Which belongs in settings rather than a skill: "match the reference endpoint" or "never apply a migration"?

<details><summary>Answer</summary>

"Never apply a migration". It cannot be undone, so it needs a real control (an `ask` rule), not text the model might skip.

</details>

4. A workflow's runs each cost about $1.50 and the per-run cap is $2. What stops it costing $60 a day?

<details><summary>Answer</summary>

Not the limit per run. A clear start rule (an `@claude` mention or a schedule) stops the runs from happening. The workspace limit is the monthly safety net.

</details>

5. Rohan's PR passes review, but he cannot explain one change without the agent open. What happens next?

<details><summary>Answer</summary>

It goes back to him with a question, not an answer. It is merged once he can explain it. The gate is understanding, not green checks.

</details>

6. Which part of SwiftLaunch's 30 days should ApexBank copy exactly, and which part can't it copy?

<details><summary>Answer</summary>

Copy the order: baseline, foundations, habits, pipeline, proof, plus measuring on a schedule. It cannot copy the calendar or the tools: keys, repo-only settings and the GitHub Action become Foundry with Entra, managed settings and headless jobs in Azure Pipelines.

</details>

## Key takeaways

- **Baseline first.** Agree metric definitions and labels on day 1, or you will never know if anything worked.
- **One shared setup in the repo, with a named owner.** A file that nobody owns slowly becomes wrong.
- **Volunteers first: a doubter and a keen person**, reviewing each other. Their notes on failures become your `CLAUDE.md`.
- **Safety rules before growth:** settings, accounts and budget limits first; skills and MCP next; CI automation after.
- Write **skills for your most common tasks**. Let only people start the risky ones, and give them few tools.
- **Say how AI helped, without blame**, and make authors explain changes in their own words.
- **Limit spending in layers:** per run, per month, plus an off switch. Loops out of control cost more than steady use.
- **Measure results, not activity**, and keep measuring. SwiftLaunch's day 30 data already showed the review problem it hit in month 6; nobody looked again.
- **Help juniors learn, not just accept:** explain before merge, a tutor, work with a person, and fewer permissions at first.
- **Large companies should copy the order, not the calendar**, and learn from what the startup skipped.

## Next steps

- [Chapter 9 · The enterprise playbook: zero trust, governance and platform engineering](#agentic-enterprise)
- [Chapter 10 · Change management, ROI and anti-patterns](#agentic-change-roi)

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
