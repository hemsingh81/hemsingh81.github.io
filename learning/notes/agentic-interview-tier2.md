---
title: Interview bank · Tier 2, CI/CD, evaluation, testing and rollout
track: Agentic SDLC
date: 2026-12-01
summary: Twenty-two senior questions. They cover Claude in GitHub and Azure DevOps pipelines, code review by agents, builds that fix themselves, useful tests, evals, DORA and SPACE, rollout, budgets, spec-driven work, multi-agent patterns, IaC, canaries and on-call agents. Each has SwiftLaunch and ApexBank answers and follow-ups.
---

The candidate has talked for a long time about agents that review, test and repair builds. It's a good story, and a proud one. Then the interviewer asks four words: "And did it help?" With these twenty-two senior questions, you practise naming the limit, the gate and the proof before anybody asks.

## Learning objectives

After reading this page, you'll be able to:

- Explain how to run Claude in a pipeline with hard limits.
- Describe safe review, testing and self-healing builds.
- Choose measures that prove results instead of activity.
- Explain rollout, budgets, specs, operations and platform choices.

## In short

This is part 2 of the Agentic SDLC (software development life cycle) interview bank: **Q19–Q40, CI/CD, evaluation, testing and rollout**.

- Tier 1 asked "can you use an agent safely at your desk?"
- Tier 2 asks "can you put agents into a team's delivery system and **prove** it helped?"

That means:

- headless runs (no person watching) with hard limits;
- automated review that people trust;
- tests that catch real bugs;
- evals (tests of the agent) that show whether a `CLAUDE.md` change made things better;
- numbers that a CIO can show a board with confidence.

> **Aha!** At this level, every answer needs three things. The **automation**: what the agent does. The **gate**: what fixed check or human decision comes after it. The **evidence**: numbers that show it works. Without the gate you sound careless. Without the evidence you sound like a salesperson.

## How to use this tier

This part shows how answers are scored and where this tier fits. Read it before the questions.

> [!TIP]
> In each answer, say the limit as well as the feature. Interviewers want to hear what stops things going wrong.

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Pipeline mechanics** | You give exact flags, inputs, permissions and identities: `--max-budget-usd`, `id-token: write`, a workload identity service connection. |
| **Limits and gates** | You name turn limits, budget limits, protected paths, required approvals, and who can override them. |
| **Human ownership** | You say what people still own, and why automating it would be a mistake. |
| **Measurement** | You use starting values (baselines), DORA and SPACE, eval pass rates and cost per merged PR (pull request). You say how you avoid numbers that only look good. |
| **Scale** | You give a six-engineer version and a 650-engineer version of the same idea. |

### The answer framework

The five steps from Tier 1 still work: clarify, mechanism, guardrails, failure modes, mapping. For questions about pipelines and rollout, follow this chain instead:

```mermaid
flowchart LR
  T["1 · Trigger<br/>What starts the agent?"]
  J["2 · Agent job<br/>Tools, model, limits"]
  G["3 · Deterministic gate<br/>Tests, policies, what-if"]
  H["4 · Human decision<br/>Who approves, and what they see"]
  E["5 · Evidence<br/>Metric, baseline, eval"]
  T --> J --> G --> H --> E
```

### Where this sits

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#agentic-interview-tier1) | Q1–Q18 | Agentic workflows, context and MCP |
| **Tier 2 (this page)** | Q19–Q40 | CI/CD, evaluation, testing and rollout |
| [Tier 3](#agentic-interview-tier3) | Q41 onward | Enterprise platform, security, governance and cost |

These chapters teach the material for this tier:

- [Chapter 3](#agentic-requirements): requirements;
- [Chapter 6](#agentic-testing-review): testing and review;
- [Chapter 7](#agentic-deploy-sre): deployment and SRE (keeping systems running);
- [Chapter 8](#agentic-small-team): the plan for a small team;
- [Chapter 10](#agentic-change-roi): change and ROI (return on investment);
- [Chapter 12](#agentic-evals): evaluation.

> **Try this yourself:** Pick a question and answer it. Then answer each follow-up **without** reading its answer first. In senior interviews, the follow-ups decide the result.

---

## Claude in the pipeline

### Q19. How do you run Claude Code headless in CI, and what limits do you set?

> **The idea:** Headless means no person is there to answer. So you decide the tools, turns, money and time before the run starts.

**Short answer:** Use print mode, `claude -p "<prompt>"`. It runs the agent loop with no screen interface and then exits. Nobody can answer a question during the run, so decide everything before it:

- the allowed tools (`--allowedTools`);
- the permission mode;
- `--max-turns` and `--max-budget-usd`;
- the output format (`--output-format json` or `stream-json`, or `--json-schema` for results in a fixed shape);
- a job timeout in CI around all of it.

Use `--bare` for calls from scripts that must not load hooks, skills, MCP servers or `CLAUDE.md`.

**Full answer:**

This is Ritu's first headless job at SwiftLaunch. Every night it finds API routes that have no tests:

```bash
claude -p "List API routes in apps/api that have no test. For each, give the file, the route and a one-line test idea." \
  --model sonnet \
  --allowedTools "Read,Grep,Glob" \
  --permission-mode dontAsk \
  --max-turns 25 \
  --max-budget-usd 2 \
  --output-format json > untested-routes.json

jq -r '.result' untested-routes.json
```

The flags, and what each one protects against:

| Flag | Protects against |
|---|---|
| `--allowedTools` | The agent using tools that the job does not need. Read-only jobs get only `Read,Grep,Glob`. |
| `--permission-mode` | The job waiting on a question that nobody will answer. `dontAsk` refuses anything not allowed in advance (check the docs for its exact behaviour). |
| `--max-turns` | Loops that never finish |
| `--max-budget-usd` | Very high cost. It uses Claude Code's own cost estimate. So it is a safety net, not an invoice |
| `--output-format json` | Breaking when you read free text. The JSON has the final result and facts about the run, such as cost and turns (check exact field names) |
| `--json-schema` | Later scripts breaking on an unexpected shape. The result must match your schema |
| `--bare` | Results that change because of hooks, skills, MCP servers or `CLAUDE.md` that happen to be in the repo |

Output in a fixed shape lets other scripts use a headless run. A review job that must return findings can force the shape:

```bash
claude -p "Review the diff in pr.diff against CLAUDE.md. Report only real defects." \
  --allowedTools "Read,Grep,Glob" \
  --max-turns 15 --max-budget-usd 2 \
  --output-format json \
  --json-schema '{"type":"object","properties":{"findings":{"type":"array","items":{"type":"object","properties":{"file":{"type":"string"},"line":{"type":"integer"},"severity":{"type":"string","enum":["high","medium","low"]},"message":{"type":"string"}},"required":["file","severity","message"]}}},"required":["findings"]}'
```

The CI job around the CLI (command line) also needs the normal safety habits:

- a build machine that is deleted after the job;
- a short-lived token with the smallest rights;
- limited outgoing network;
- a job timeout;
- a fixed (pinned) version of Claude Code.

A headless run cannot complete an interactive MCP OAuth sign-in. So any MCP server used by a CI job must sign in with a header you prepare, or with a local identity ([Tier 1 Q12](#agentic-interview-tier1)).

At ApexBank, Manoj's platform team publishes these flags as a pipeline template. So 1,400 repos do not each invent their own limits. The template also sets `CLAUDE_CODE_USE_FOUNDRY=1` and fixes the model deployments (Q21). More in [Chapter 6](#agentic-testing-review).

**What great candidates add:**
- Decide on `--bare` on purpose. A review job *wants* the repo's `CLAUDE.md`. A sorting step inside a script usually does not.
- Keep the prompt in a file with version history, not inside the YAML. Then changes are reviewed and tested like code.
- Make the job fail clearly when it hits the budget or turn limit. A silent half result is worse than a failed build.

**Red flags:**
- `--permission-mode bypassPermissions` on a shared build machine that holds secrets.
- No turn or budget limit "because it usually finishes".
- Reading free-text output with regular expressions.

**Interviewer / CTO follow-up:** *The nightly job sometimes hits `--max-turns` and produces nothing. Raise the limit?*

**Answer:** Not first. Find out why it needs more turns:

- Is the task too big (all routes in one run)?
- Is the context full of noise?
- Is it reading whole files when a search is enough?

Split the task, for example one package per run. Give it a better starting point. Only then change the limit, and write down what it will cost.

**Interviewer / CTO follow-up:** *Vikram asks: "How much will running this on every PR cost us?"*

**Answer:** Measure it, then estimate.

1. Run the job on 20 recent PRs.
2. Read the cost of each run from the JSON output.
3. Multiply by the number of PRs per month.

Say a review costs around $1 on average. This uses Sonnet 5.5 at $2 input and $10 output per million tokens (list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units). SwiftLaunch merges about 80 PRs a month. So that is about $80 a month. `--max-budget-usd` limits each run.

---

### Q20. How does the Claude Code GitHub Action work, and which inputs matter?

> **The idea:** The action runs Claude inside a GitHub job. It either answers a mention or runs a fixed prompt on an event.

**Short answer:** `anthropics/claude-code-action@v1` runs Claude Code inside a GitHub Actions job. It can work in two ways. It can reply to a mention in issues and PRs (the `trigger_phrase`, `@claude` by default). Or it can run a fixed `prompt` on any workflow event.

The main inputs are:

- sign-in: `anthropic_api_key`, `claude_code_oauth_token`, or `use_bedrock`, `use_vertex`, `use_foundry` for cloud providers;
- `prompt`;
- `claude_args` (turn limits, tools and model go here);
- `github_token`, `settings` and `plugins`.

On github.com, the quick setup is `/install-github-app`.

**Full answer:**

This is SwiftLaunch's PR review workflow, using an API key:

```yaml
name: Claude PR review
on:
  pull_request:
    types: [opened, synchronize, ready_for_review]

permissions:
  contents: read
  pull-requests: write

jobs:
  review:
    if: github.event.pull_request.draft == false
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          github_token: ${{ secrets.GITHUB_TOKEN }}
          prompt: |
            Review this pull request using CLAUDE.md and REVIEW.md.
            Comment only on real defects: bugs, missing tests for changed behaviour,
            security problems, and violations of our conventions. No style nits.
            Post one summary comment with at most 8 findings, most severe first.
          claude_args: >-
            --model sonnet
            --max-turns 15
            --allowedTools "Read,Grep,Glob,Bash(gh pr diff *),Bash(gh pr view *),Bash(gh pr comment *)"
```

The inputs, in groups:

| Group | Inputs | Notes |
|---|---|---|
| **Auth** | `anthropic_api_key`, `claude_code_oauth_token`, `use_bedrock`, `use_vertex`, `use_foundry` | With `use_foundry`, first sign in to Azure with OIDC (`azure/login` plus `id-token: write`) and set the Foundry resource. Check the action's docs for the exact variables |
| **What to do** | `prompt`, `trigger_phrase` | With no `prompt`, it runs only when mentioned. `trigger_phrase` is `@claude` by default |
| **How** | `claude_args` | Any CLI flags: `--model`, `--max-turns`, `--allowedTools`, `--max-budget-usd` |
| **Environment** | `github_token`, `settings`, `plugins` | `settings` gives a settings JSON for the run. `plugins` installs plugins |

**There are two modes, with different risks.**

- **Automation mode** (a fixed `prompt` on `pull_request`) is predictable. It does the same task with the same tools on every PR.
- **Mention mode** (`@claude fix this`) is powerful. Anyone who can comment can start an agent with your token. Check who is allowed to trigger it. The action's docs describe how it checks the commenter's access by default. Give it few tools that can write.

**Permissions are the real security boundary.** The `permissions:` block limits what `GITHUB_TOKEN` can do, whatever the agent tries.

- A review job needs `pull-requests: write` and `contents: read`.
- Only a "fix it" job needs `contents: write`. Even then it should push to a branch and open a PR. It must never push to `main`. Branch protection enforces that.

There is also a managed product, **Claude Code Review**, for GitHub on Team and Enterprise plans. You adjust it with `REVIEW.md` and `CLAUDE.md`. Organisations with zero data retention (ZDR) or HIPAA rules cannot use it. SwiftLaunch could use either option. ApexBank uses Azure DevOps, so it can use neither (Q21). See [Chapter 6](#agentic-testing-review).

**What great candidates add:**
- On `pull_request`, PRs from forks do not get repository secrets by default. So the review job will not run with your key on forks. Do not "fix" that with `pull_request_target`.
- Keep the prompt and `REVIEW.md` in the repo, so changes to them are reviewed and tested.
- Draft PRs are a cheap filter. Skip review until the author marks the PR as ready.

**Red flags:**
- `contents: write` on a job that only reviews.
- Mention mode on a public repo, without thinking about who can start it.
- No `timeout-minutes`.

**Interviewer / CTO follow-up:** *How would SwiftLaunch bill this through Azure instead of an Anthropic API key?*

**Answer:**

1. Set `use_foundry: "true"`.
2. Add `id-token: write` to the workflow permissions.
3. Sign in with `azure/login`, using a federated credential on an Entra app registration. No secret is stored.
4. Point the run at the Foundry resource.

The identity needs the Foundry User or Cognitive Services User role on that resource. The cost then appears in the Azure bill as Claude Consumption Units. It can count towards a MACC (Microsoft Azure Consumption Commitment).

**Interviewer / CTO follow-up:** *A developer comments "@claude merge this when green". What happens, and what should happen?*

**Answer:** With a good setup, nothing dangerous happens. The job's token has no right to merge into a protected branch. Branch protection also needs a human approval.

What *should* happen is that the agent replies that it does not merge. Make sure of this through permissions and branch protection, not because the prompt asks nicely.

Follow the comment, and see where it stops. A token with few rights and a human approval stand between the comment and `main`:

```mermaid
sequenceDiagram
  participant Dev as Developer
  participant GH as GitHub
  participant Act as Claude Code Action
  participant BP as Branch protection
  Dev->>GH: Comments @claude merge this when green
  GH->>Act: Trigger phrase found, commenter's access checked
  Act->>Act: Runs with a token capped by the permissions block
  Act-->>GH: Replies that merging isn't something it does
  Note over GH,BP: A merge to main still needs a human approval
```

---

### Q21. ApexBank uses Azure Pipelines. How do you run Claude there?

> **The idea:** There's no ready-made link, so say so honestly. You install the command line tool in the job, run it with limits and post the result yourself.

**Short answer:** There is no official Claude Code integration for Azure Pipelines. Say that clearly, and build it yourself. The pipeline job:

- installs Node;
- installs a pinned version of `@anthropic-ai/claude-code` from an internal package feed;
- signs in to Claude on Microsoft Foundry through a workload identity service connection (or uses a key from Key Vault);
- runs `claude -p` with strict limits;
- posts the results with the Azure DevOps REST API or the Azure DevOps MCP server.

**Full answer:**

ApexBank's limits shape the design:

- build machines are the bank's own (self-hosted), in a spoke virtual network with **no direct internet access**;
- data must stay in Azure;
- every identity is an Entra identity.

```yaml
# Runs as a build-validation branch policy on main (Azure Repos ignores YAML pr: triggers).
trigger: none

pool:
  name: apex-build-agents-spoke   # self-hosted, no direct internet egress

variables:
  CLAUDE_CODE_USE_FOUNDRY: "1"
  ANTHROPIC_FOUNDRY_RESOURCE: apex-foundry-eastus2
  ANTHROPIC_DEFAULT_SONNET_MODEL: apex-sonnet-5-5-pinned   # a deployment name, not auto-update
  CLAUDE_CODE_VERSION: "x.y.z"                             # pin, and upgrade deliberately

steps:
  - checkout: self
    fetchDepth: 0

  - task: NodeTool@0
    inputs:
      versionSpec: "20.x"

  - task: npmAuthenticate@0
    inputs:
      workingFile: .npmrc   # points at the internal Azure Artifacts feed

  - script: npm install -g @anthropic-ai/claude-code@$(CLAUDE_CODE_VERSION)
    displayName: Install Claude Code from the internal feed

  - task: AzureCLI@2
    displayName: Claude review
    timeoutInMinutes: 15
    inputs:
      azureSubscription: sc-foundry-claude-wif   # workload identity federation
      scriptType: bash
      scriptLocation: inlineScript
      inlineScript: |
        git diff origin/main...HEAD > pr.diff
        claude -p "$(cat .pipelines/prompts/review.md)" \
          --model sonnet \
          --allowedTools "Read,Grep,Glob" \
          --max-turns 15 \
          --max-budget-usd 2 \
          --output-format json > review.json
        python3 .pipelines/post_review.py review.json
    env:
      SYSTEM_ACCESSTOKEN: $(System.AccessToken)
```

This is how each requirement is met:

| Requirement | How |
|---|---|
| No internet egress (outgoing access) | npm packages come through an Azure Artifacts feed that has an upstream source. The Foundry endpoint is reached through a Private Endpoint (a private network address) |
| Entra-only auth | The `AzureCLI@2` task signs in with the workload identity service connection. Claude Code then uses the Azure default credential chain (it finds the signed-in identity). The identity needs Foundry User or Cognitive Services User on the resource |
| Stable behaviour | Fixed Claude Code version, fixed model deployments, prompt in a file with version history |
| Results in the PR | `post_review.py` calls the Azure DevOps REST API (pull request threads) with the job's access token |
| Cost control | `--max-budget-usd` per run. APIM `llm-token-limit` per team if traffic goes through the gateway |

This is the job's path, from the package feed to the PR thread:

```mermaid
flowchart LR
  subgraph spoke["Spoke network, no direct internet egress"]
    agent["Self-hosted build agent<br/>claude -p with strict limits"]
    pe["Private Endpoint"]
  end
  feed["Internal package feed<br/>pinned Claude Code version"]
  entra["Entra ID<br/>workload identity federation"]
  foundry["Microsoft Foundry<br/>pinned Sonnet deployment"]
  ado["Azure DevOps<br/>PR threads through the REST API"]
  feed -->|"npm install"| agent
  agent -->|"sign in, no stored secret"| entra
  agent -->|"model calls"| pe
  pe --> foundry
  agent -->|"post_review.py"| ado
```

There is another way to sign in: `ANTHROPIC_FOUNDRY_API_KEY`, read from Key Vault by a variable group. It is simpler, but it means a secret that lives a long time. ApexBank prefers workload identity, because there is nothing to replace or leak.

Remember the facts about data handling too. Claude on Foundry has two hosting options: "Hosted on Azure" and "Hosted on Anthropic infrastructure". In both cases, Anthropic is the seller.

It is also an independent data processor under its own commercial terms. Before this pipeline went live, Rekha and Shweta reviewed Anthropic's terms, not only Microsoft's. See [Chapter 6](#agentic-testing-review) and [Chapter 9](#agentic-enterprise).

**What great candidates add:**
- In Azure Repos, PR checks come from **branch policies**, not from YAML `pr:` triggers.
- On Foundry, telemetry, error reporting and `/feedback` are off by default. If you want usage numbers, turn on OpenTelemetry yourself.
- Make it a shared pipeline template owned by the platform team. Then you fix problems in one place.

**Red flags:**
- Saying there is an official Azure Pipelines task for Claude Code.
- `npm install -g @anthropic-ai/claude-code` with no version, straight from the public registry, on a bank's build machine.
- A personal access token with full rights saved as a plain pipeline variable.

**Interviewer / CTO follow-up:** *Why not just use the managed Claude Code Review product?*

**Answer:** It runs on GitHub, and ApexBank's code is in Azure Repos. Also, organisations with zero data retention or HIPAA rules cannot use it. So if ApexBank arranges ZDR, it cannot use it in any case.

Your own pipeline also keeps everything inside ApexBank's network and identity system. Shweta needs that before she can approve it.

**Interviewer / CTO follow-up:** *How would you post inline comments instead of one summary?*

**Answer:**

1. Make the review return findings in a fixed shape (file, line, severity, message) with `--json-schema`.
2. Let the script create one PR thread per finding through the Azure DevOps REST API, attached to its file and line.
3. Limit the number of threads (say, eight).
4. Drop findings below a severity level, so the reviewer does not get too many.

---

## Review, tests and self-healing builds

### Q22. What parts of code review should agents automate, and what must humans own?

> **The idea:** Give agents the routine searching and checking. People keep the judgement about purpose, design and the final approval.

**Short answer:** Automate the routine work and the things that can be searched for:

- summarising the change;
- checking it against written team rules;
- finding common bug patterns, missing tests, secrets and clear security warning signs;
- marking risk.

People own the purpose (is this the right change?), the design, the final security decision on risky code, and responsibility: the approval and the merge.

**Full answer:**

**The crisis.** At SwiftLaunch, PRs waited two days for review while agents produced more of them. Invented APIs (function calls that do not exist) kept breaking the build ([Chapter 6](#agentic-testing-review)). At ApexBank, the review queue was nine days long.

This split of work is effective:

| Agent does | Deterministic tools (same result every time) do | Humans own |
|---|---|---|
| A summary of what changed and why, linked to the work item | Formatting, linting, type checks | "Is this the right change for the business?" |
| Checks the diff (the changes) against the rules in `CLAUDE.md` and `REVIEW.md` | Secret scanning and push protection | Architecture and design trade-offs |
| Likely bugs: null handling, off-by-one, missing awaits, error paths | Scanning of libraries and licences | Security approval for auth, payments and crypto code |
| Missing or weak tests for changed behaviour | Minimum levels for coverage and mutation tests | The approval and the merge |
| A risk label: which files are sensitive, how much could be affected | Required checks and branch policies | Exceptions to policy |

Three design rules make people trust agent review instead of ignoring it:

1. **Useful comments, not many comments.** Limit the number. Require a severity on each. Ban style complaints, because linters handle style. A reviewer who sees 25 low-value comments stops reading them all.
2. **Proof on every finding.** Give the file, line and a clear reason. "Consider error handling" is noise. "`refund()` ignores a rejected promise from `PaymentsClientV2.refund` on line 88" is a finding.
3. **Measure acceptance.** Track what share of agent comments lead to a code change. If it falls, improve the prompt or `REVIEW.md`, and test the change (Q26).

**The options:**

- the managed Claude Code Review product (GitHub; Team and Enterprise plans; adjusted with `REVIEW.md` and `CLAUDE.md`; not available to ZDR or HIPAA organisations);
- `/code-review`, run by the author on their own computer before pushing;
- your own CI job (Q19 to Q21).

SwiftLaunch uses `/code-review` by the author plus a CI job. ApexBank uses its own Azure Pipelines job, plus a security-review subagent (helper agent) on payments repos.

**What great candidates add:**
- Move review earlier. An author who runs `/code-review` first fixes the obvious things before a person sees them.
- The agent's PR summary is the most undervalued feature. It shortens the time a reviewer spends asking "what am I looking at?"
- An agent that reviews its own output misses the same things again. For review, use a new context and, if possible, a different model.

**Red flags:**
- "The agent approves, the human rubber-stamps." (The person approves without really looking.)
- Measuring the review bot by the number of comments.
- Letting the bot comment on style that the linter already handles.

**Interviewer / CTO follow-up:** *Deepak, ApexBank's lead reviewer, says the bot's comments waste his time. What do you do?*

**Answer:** Treat it as useful information.

1. Take his last 50 PRs.
2. Label each bot comment as useful, wrong, or noise.

Usually the noise falls into a few groups: style, guesses that start with "consider", or findings on generated files. Fix those in `REVIEW.md` and in the severity level. Run the eval set again. Show Deepak the numbers before and after. If few comments are still accepted on a repo, turn the bot off there.

**Interviewer / CTO follow-up:** *Could agent review let you drop to one human reviewer instead of two on Tier A repos?*

**Answer:** Not to save money. On Tier A code (the most critical), the second reviewer is there so that duties are separated, and for auditors. It is not only for finding bugs.

Agent review can make each human review faster and better focused. If you want to change the two-reviewer rule, that is a change to a control. Rekha's model-risk team and the auditors decide it, based on evidence. It is not a tool decision.

---

### Q23. How do you build self-healing CI without it doing damage?

> **The idea:** The danger is a "fix" that only hides the failure. So the repair loop needs strict limits, protected files and a human approval.

**Short answer:** Let an agent read the logs of a failed build, suggest a fix and push it to the PR branch, but only inside hard limits:

- a small number of tries;
- a budget;
- an allow list of failure types;
- a maximum diff size;
- protected paths it may never edit (tests, pipeline definitions, migrations);
- a human approval before merge.

Its fixes pass the same checks and review as human code.

**Full answer:**

"My bot turns every red build green," says a candidate. "How?" asks the interviewer. That short question needs a good answer, and SwiftLaunch had to find it.

**What went wrong once.** In month 2, SwiftLaunch's first self-healing bot "fixed" a failing refund test by deleting the assertion (the line that checks the result). The build passed. Vivek noticed it in review, by luck. Ritu rebuilt the bot with limits:

```mermaid
flowchart TB
  F["CI fails on a PR"]
  C{"Failure type<br/>on the allow list?"}
  N["Notify the author<br/>no agent run"]
  A["Agent reads logs<br/>and proposes a fix"]
  L{"Within limits?<br/>attempts, budget, diff size"}
  P["Push fix commit<br/>labelled self-heal"]
  R["CI runs again"]
  H["Human reviews<br/>before merge"]
  S["Stop and hand back<br/>to the author"]
  F --> C
  C -->|"no"| N
  C -->|"yes"| A --> L
  L -->|"yes"| P --> R --> H
  L -->|"no"| S
```

The limits:

| Limit | SwiftLaunch value | Why |
|---|---|---|
| Failure types | Lint, type errors, a unit test in the changed package | Infrastructure failures and flaky (random) failures are not code problems |
| Attempts | 2 per PR | A third try in the same situation rarely helps |
| Budget | `--max-budget-usd 1` per attempt | You know the cost in advance |
| Diff size | 40 changed lines | A big fix is a new design, not a repair |
| Protected paths | Tests, `.github/workflows/`, `prisma/migrations/` | The bot must fix the code, not change the target |
| Branches | PR branches only, never `main` | People merge |

A hook (a script that runs before a tool) protects these paths. It is not just a polite instruction:

```python
#!/usr/bin/env python3
"""PreToolUse hook for self-healing runs: tests, pipelines and migrations are off limits."""
import json
import sys

call = json.load(sys.stdin)
path = call.get("tool_input", {}).get("file_path", "")
protected = (".test.ts", ".spec.ts", "/tests/", ".github/workflows/", "prisma/migrations/")

if any(p in path for p in protected):
    print(f"Blocked: {path} is protected in self-healing runs. Fix the code under test, "
          "or stop and explain why the test itself is wrong.", file=sys.stderr)
    sys.exit(2)   # exit code 2 blocks the tool call and shows this message to Claude
sys.exit(0)
```

Register the hook under `PreToolUse` with the matcher `Edit|Write` in the settings file that the CI job uses. Also add `permissions.deny` rules for the same paths.

At ApexBank, self-healing works only on repos that are not Tier A, and only for lint and compile failures. The agent does not push. It suggests a patch as a PR comment, and the author applies it. More in [Chapter 6](#agentic-testing-review).

**What great candidates add:**
- Self-healing is a **tool that suggests fixes quickly**. It is not an autopilot.
- Track how often fixes are accepted without changes, edited or reverted. That is your proof for giving it more freedom.
- If the bot decides the test is wrong, it should explain that to a person, not edit the test.

**Red flags:**
- Letting the agent edit tests so that they pass.
- No limit on tries (loops that waste money all night).
- Self-healing that pushes straight to `main`.

**Interviewer / CTO follow-up:** *What if the test really is wrong?*

**Answer:** Then a person decides that. The bot's job is to stop and say so, with its reasons, in a PR comment. The author or a reviewer changes the test in a normal commit. There, the change in expected behaviour is visible and reviewed.

Tests describe what the system must do (the specification). If the bot can edit tests, the bot is editing the specification.

**Interviewer / CTO follow-up:** *How do you stop the healer and a human pushing to the same branch at once?*

**Answer:**

- Run the healer only when the latest commit is the failing one and the author has not pushed since.
- Check the newest commit on the branch again just before pushing. Stop if it has changed.
- Put a label on the PR while the healer is running, so the author knows to wait a few minutes.

---

### Q24. How do you get agent-generated tests that aren't useless?

> **The idea:** A test is useful only if it can fail when the behaviour is wrong. Write it from what the code should do, not from the code itself.

**Short answer:** Write tests from the **specification** (acceptance criteria, contracts, bug reports), not from the code. Then they check what the code should do, not what it happens to do. Measure them with something stronger than coverage (how many lines run), such as mutation testing (break the code on purpose and see if tests fail).

A test for a bug fix must fail on the old code and pass on the new code.

**Full answer:**

**What useless agent tests look like:**
- Tests that copy the code line by line, so they pass whatever the code does.
- Checks that mocks (fake parts) were called, with no check on the result.
- Snapshot tests (saved copies of output) of everything, updated at every change.
- Tests that record a bug as correct, because the agent read the broken code and wrote down what it does.

In month 2 at SwiftLaunch, an agent raised API coverage from 41% to 78% in one week. Then a mutation-testing run with Stryker showed that most new tests would still pass if the code was broken. Coverage showed which lines ran. It said nothing about whether anything was checked.

**What works:**

| Practice | How |
|---|---|
| **Spec first** | Give the agent the acceptance criteria (often Gherkin from [Chapter 3](#agentic-requirements)). Ask for one test per criterion *before* it reads the code |
| **Fail first for bugs** | A bug-fix test must fail on the parent commit (before the fix) and pass with the fix. CI can check this automatically |
| **Mutation testing** | Stryker for TypeScript, Stryker.NET for C#, PIT for Java. A mutant (broken copy of the code) that survives means a check is missing |
| **Property-based tests** | fast-check, for rules that must always be true, like "a refund never exceeds the original charge" |
| **Characterisation tests for legacy code** | Record how the old code behaves now, before changing it, and label the tests that way ([Chapter 13](#agentic-legacy)) |
| **Right level** | Unit tests for logic, integration tests against a real Postgres container, Playwright for a few critical user paths |

A `test-writer` subagent with a clear prompt turns these into habits:

```markdown
---
name: test-writer
description: Writes tests from acceptance criteria and bug reports. Use when a change needs new tests.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Write tests from the acceptance criteria or bug report you are given, not from the
implementation. Assert on outcomes and state, not on which mocks were called.
For a bug fix, show that the new test fails before the fix and passes after it.
No snapshot tests unless asked. Never change existing assertions.
```

At ApexBank, the payments team requires a minimum mutation score on changed files, not a minimum coverage. The agent's tests are reviewed like any other code. See [Chapter 6](#agentic-testing-review).

Here are the same habits as one pipeline for a single change:

```mermaid
flowchart TB
  spec["Acceptance criteria<br/>or a bug report"] --> tw["test-writer subagent<br/>one test per criterion, before reading the code"]
  tw --> ff{"Bug fix: fails on the parent<br/>commit, passes on the fix?"}
  ff -->|"no"| redo["Not a test of the bug<br/>rewrite it"]
  redo --> tw
  ff -->|"yes"| mut{"Mutants survive<br/>on the changed files?"}
  mut -->|"yes"| add["Add the missing assertions"]
  add --> mut
  mut -->|"no"| rev["Human review<br/>like any other code"]
```

**What great candidates add:**
- If one agent writes both the code and its tests, the same misunderstanding can be in both. Separate them: use a different session, or write tests first from the spec.
- Mutation testing is slow. So run it on changed files in PRs, and on everything every night.
- Test names matter. A test named after the business rule is also documentation and context for the next agent.

**Red flags:**
- "Coverage went up, so quality went up."
- Accepting large numbers of generated snapshot tests.
- Tests that expect the current, wrong behaviour.

**Interviewer / CTO follow-up:** *Mutation testing is slow. Is it worth it for a six-person startup?*

**Answer:** Yes, for code where bugs cost money. SwiftLaunch runs Stryker only on `src/payments/`, and only on changed files in PRs. That takes a few minutes. For other code, the cheaper checks (prompts that start from the spec, and bug tests that fail first) catch most useless tests.

**Interviewer / CTO follow-up:** *How do you stop the agent writing tests that lock in a bug?*

**Answer:** Do not let it take expected values from the code. Expected values come from the spec, the bug report or a person. If there is no spec, ask the agent to list the behaviours it is going to record. A person confirms which ones are intended, before the agent writes any check.

---

### Q25. How do flaky tests interact with agents, and how do you handle them?

> **The idea:** A test that fails by chance confuses the agent. It may change good code to chase a problem that isn't there.

**Short answer:** A flaky test is one that sometimes passes and sometimes fails with no code change. Flaky tests damage agent loops. An agent cannot tell "my change broke this" from "this fails one run in ten".

So it may "fix" good code, add sleeps and retries that hide real bugs, or waste turns on noise. Sort failures before an agent acts (run again, check history). Quarantine known flaky tests (move them aside) with an owner and a deadline.

Use agents to **find the cause**, not to hide it.

**Full answer:**

**Why agents make flakiness worse:**
- The self-healing bot (Q23) treats a timing failure as a code bug and changes working code.
- Agents choose the fastest way to make the test pass: a `sleep(2000)`, a retry wrapper, a weaker check.
- The turn and budget limits from Tier 1 are spent on noise, so real failures stay unfixed.
- Amit's first auth agent removed SwiftLaunch's login rate limiter because "it made an integration test flaky" ([Chapter 1](#agentic-what-is)). That is the worst case. The agent deleted a security control to stop a flaky test.

**The process that works:**

| Step | What happens | Who or what |
|---|---|---|
| 1. Detect | Run failed tests again once. If it passes, mark the test as possibly flaky | CI |
| 2. Confirm | Check the test's history in recent runs on `main` | Azure Pipelines test analytics and flaky-test detection (check the current feature set), or a script over GitHub Actions results |
| 3. Quarantine | Move it to a job that does not block, with an owner and a due date | A human decides |
| 4. Diagnose | An agent reads the test, the code and the failure logs, and names the type of cause | Agent, read-only |
| 5. Fix | A normal PR that fixes the root cause, reviewed by a human | Agent drafts, human approves |

This is the same process as the life of one failing test:

```mermaid
stateDiagram-v2
  state "Failed in CI" as Failed
  state "Real failure" as Real
  state "Suspected flaky" as Suspected
  state "Confirmed flaky" as Confirmed
  state "Quarantined with an owner and a due date" as Quarantined
  state "Diagnosed by a read-only agent" as Diagnosed
  state "Fixed in a reviewed PR" as Fixed
  [*] --> Failed
  Failed --> Real: fails again on one rerun
  Failed --> Suspected: passes on the rerun
  Suspected --> Confirmed: history on main shows it flapping
  Confirmed --> Quarantined: a human moves it to a non-blocking job
  Quarantined --> Diagnosed: agent names the cause
  Diagnosed --> Fixed: root-cause fix, no new sleeps or retries
  Fixed --> [*]: back in the blocking suite
  Real --> [*]: the author fixes the code
```

Agents are really good at step 4. Give Claude ten failure logs and the test code, and it can usually name the type:

- state shared between tests;
- results that depend on test order;
- real clock time or time zones;
- promises that nobody waits for;
- network calls to a real service;
- competition for resources.

At ApexBank, a Java integration test set in payments had 14 tests marked flaky. A read-only agent found the cause of 11 of them in one afternoon. Most were shared database test data and time-zone assumptions. This is the same kind of bug as the midnight-UTC counter in [Chapter 3](#agentic-requirements).

Safety rules for the fix step:

- no new sleeps or retries unless a person approves them;
- Playwright tests use automatic waiting and checks made for web pages, not fixed waiting times.

See [Chapter 6](#agentic-testing-review).

**What great candidates add:**
- The flaky rate shows the health of the pipeline. Track it next to the DORA numbers. Agents make it matter more.
- Quarantine with no owner and no deadline is the same as deleting the test, only slower.
- Some "flaky" tests are real race conditions (timing bugs) in production code. Find the cause before you ignore them.

**Red flags:**
- "Add retries to the CI step."
- Letting the self-healing agent change tests that it thinks are flaky.
- Ignoring flakiness because "it passes on rerun".

**Interviewer / CTO follow-up:** *Why not just retry failed tests automatically?*

**Answer:** One extra run to *sort* the failure is fine. But silent retries as a rule hide real bugs that happen only sometimes, including race conditions that will happen in production. They also weaken the agent's signal.

A test that passes on retry tells the agent nothing. So: run again, record the flaky test, quarantine it with an owner, and fix the root cause.

**Interviewer / CTO follow-up:** *How would you use an agent to reduce the flaky backlog at ApexBank's scale?*

**Answer:** Run a headless job on a schedule. It:

1. takes the flaky tests that fail most often;
2. runs a read-only diagnosis on each one;
3. creates a work item in Azure Boards with the likely cause, the evidence and a suggested fix;
4. assigns it to the team that owns the test.

People fix them in normal PRs. To measure the result, track the number of waiting items and the time to fix.

---

## Evaluation and measurement

### Q26. How do you evaluate a coding agent setup?

> **The idea:** Use real tasks you already solved as the exam. Run each one several times, and run the exam again when the setup changes.

**Short answer:** Build an eval suite (a set of tests for the agent) from **golden tasks** taken from your own history. A golden task is a real issue, with the repo at its old commit, plus hidden tests that define success.

Run each task several times, because agents give different results each time. Score with fixed checks first. Use a checked **LLM-as-judge** (a model that scores the output) only for what tests cannot measure.

Then run the suite again on every change to the agent's setup: `CLAUDE.md`, skills, hooks, MCP servers, model or Claude Code version.

**Full answer:**

**The crisis.** At SwiftLaunch, Pooja rewrote `CLAUDE.md`. A week later nobody could say if things were better or worse. At ApexBank, Rekha's model-risk team asked for evidence before agents could work on more repos ([Chapter 12](#agentic-evals)).

This is **a golden task**, taken from a merged PR:

```yaml
id: sl-golden-017
source_pr: 388                     # the merged PR this task was mined from
start_commit: parent-of-merge      # the repo as it was before the fix
task: >
  Refunds on discounted orders are off by one cent in some cases.
  Fix the rounding so refunds never exceed the amount charged.
hidden_tests:                      # from the real PR; not visible to the agent
  - apps/api/src/payments/refunds.golden.test.ts
checks:
  - pnpm --filter api test
  - pnpm typecheck
rubric: rubrics/payments-change.md # for the LLM judge: scope, clarity, conventions
limits: { max_turns: 40, max_budget_usd: 3 }
runs: 5
```

**What to measure:**

| Metric | Why |
|---|---|
| Pass rate on hidden tests | The main result |
| Pass rate across all repeated runs | Reliability. A task that passes three runs in five is not solved |
| Cost and turns per task | Efficiency. Quality drops often show here first |
| Diff size compared with the human PR | Shows when the agent did more than asked |
| Judge score on the rubric (scoring guide) | Quality that tests cannot see: scope, readability, following team rules |

**Checking the LLM judge.** A judge model that scores against a rubric is useful only if it agrees with people.

1. Two engineers score 50 to 100 outputs.
2. The judge scores the same outputs.
3. Measure how much they agree (a statistic such as Cohen's kappa).
4. Make the rubric clearer until the agreement is good enough.

Then protect against known biases:

- when comparing two answers, change their order at random;
- watch whether it prefers longer answers;
- use a stronger or different model as the judge (Opus judging Sonnet's work);
- check it against people again whenever the judge model changes.

**Testing setup changes.** Any PR that changes `CLAUDE.md`, `.claude/`, `.mcp.json`, the fixed model deployment or the Claude Code version starts the suite. The result is compared with the baseline (the earlier result). The PR is blocked only if the drop is bigger than the normal difference between runs.

The cost, step by step:

- 40 tasks × 5 runs each = 200 runs.
- Each run costs roughly $1 to $3.
- So a full run costs a few hundred dollars.

(This is the list price, Dec 2026. Check current pricing. Foundry bills in Claude Consumption Units.) That is why SwiftLaunch runs a small set of 10 tasks on every change, and the full set every week.

For testing models on Azure, see [Production AI on Azure](#azure-production). The full method is in [Chapter 12](#agentic-evals).

**What great candidates add:**
- Contamination: tasks from public repos may already be in the model's training data. Your private history is a better source.
- Keep some tasks aside that you never tune against. If not, `CLAUDE.md` will fit only the test set.
- Evals are evidence for model risk. Rekha's team accepts a suite with versions and recorded results, not stories.

**Red flags:**
- "We tried it on a few tasks and it looked good."
- Only one run per task.
- A judge that was never checked against people, used as the only measure.

**Interviewer / CTO follow-up:** *Pooja's new `CLAUDE.md` raised the pass rate from 62% to 66%. Ship it?*

**Answer:** First check whether this is just noise. With 40 tasks and 5 runs each, a change of 4 points can be normal variation between runs.

Look at the changes task by task. Did it fix a group of tasks (say, payments tasks now use the right client)? Or did random tasks just change? Check cost and diff size too. If the gain is where the change was aimed, and nothing else got worse, ship it.

**Interviewer / CTO follow-up:** *How do you build golden tasks for Arjun's COBOL batch, where there are no tests?*

**Answer:** Make understanding the task. For example, "Explain what this job does to accounts with a negative balance". Arjun writes the correct answer once, and you score against it.

For tasks that change code, first build characterisation tests from recorded inputs and outputs of real batch runs. Then use those as the hidden tests. This takes longer to set up. That is the real cost of testing agents on old code ([Chapter 13](#agentic-legacy)).

**Interviewer / CTO follow-up:** *Who should own the eval suite?*

**Answer:** The team that owns the agent setup owns the suite. That is Pooja at SwiftLaunch. At ApexBank it is Manoj's platform team for the shared layer, and each repo team adds tasks from its own incidents. Rekha's team reviews the method, not every result.

---

### Q27. How do you measure the impact of agents with DORA and SPACE?

> **The idea:** You can't show a change without a "before" picture. Measure delivery first, then add how people feel and work.

**Short answer:** Measure the four DORA metrics **before** you bring in agents (this is your baseline):

- deployment frequency;
- lead time for changes;
- change failure rate;
- failed-deployment recovery time.

Then compare groups of teams over months, not weeks. Add SPACE to cover what DORA misses: satisfaction and well-being, performance, activity, communication and collaboration, and efficiency and flow. Report trends for teams. Never rank individual people.

**Full answer:**

"We're faster now," says a candidate. "Faster than what?" asks the interviewer. Without a number from before, the answer ends there.

**DORA, using data you already have:**

| DORA metric | SwiftLaunch source | ApexBank source |
|---|---|---|
| Deployment frequency | GitHub Actions deploys to Container Apps | Azure Pipelines release runs per service |
| Lead time for changes | From first commit to production deploy | The same, plus waiting time for the CAB (change advisory board) shown separately |
| Change failure rate | Deploys followed by a rollback or hotfix | Change records marked failed, incidents linked to a change |
| Failed-deployment recovery time | Time from the bad deploy to recovery | From incident start until service is back, from the incident tool |

DORA's own research on AI-assisted development (see dora.dev) gives a useful warning. AI use does not automatically improve delivery. It can hurt stability if it encourages bigger batches of change. For example, a release with 41 changed files breaks the checkout. Which of the 41 was it? You would expect this if agents produce large PRs faster than teams can review them (Q39).

**SPACE covers the human side:**

| Dimension | What to measure |
|---|---|
| **Satisfaction and well-being** | A short survey every quarter: "agents help me do good work", how loaded reviewers are, signs of burnout |
| **Performance** | Bugs that reach users, change failure rate, incidents that customers see |
| **Activity** | PRs merged, reviews done. For context only, never a target |
| **Communication and collaboration** | Review turnaround time, how many people work on a change, how widely knowledge is shared |
| **Efficiency and flow** | Time waiting for review, waiting time compared with working time, interruptions |

**A method that the board will accept:**
1. Measure a full quarter before the rollout (or rebuild it from history).
2. Roll out in waves. Then you can compare early teams with later teams over the same period.
3. Expect a drop first. New tools often slow teams for a few weeks before they help.
4. Report ranges and trends, and write down the limits of the data.

At ApexBank, Sandeep wanted one ROI number for the board. You gave him three:

- lead time for changes in the first two waves (down);
- change failure rate (flat, which is the point: faster without breaking more);
- reviewer load (up, with the fix in Q39).

At SwiftLaunch, the question was "velocity feels faster, but is it?" ([Chapter 10](#agentic-change-roi)). Velocity means speed of delivery. Ritu had a 30-day DORA baseline from [the small-team playbook](#agentic-small-team). So the team could answer with lead time and change failure rate side by side, not with a feeling.

**What great candidates add:**
- DORA metrics are made for teams. Using them to rank people destroys their value.
- Always put a stability measure next to a speed measure. Then nobody can win by shipping bad work faster.
- Claude Code's OpenTelemetry metrics (`claude_code.pull_request.count`, `claude_code.commit.count`) show how much it is used, not what it achieved.

**Red flags:**
- No baseline.
- Measuring after two weeks and saying it succeeded.
- Ranking tables of developers.

**Interviewer / CTO follow-up:** *Sandeep asks for a single ROI figure. What do you give him?*

**Answer:** A range, with the assumptions behind it:

- engineering hours saved on certain task types, measured from evals and from cycle times before and after;
- priced at full employee cost;
- minus licence cost, token cost and platform team time.

Put it next to the stability numbers that prove quality did not drop. A single figure without stability is how a board ends up paying for faster incidents.

**Interviewer / CTO follow-up:** *Lead time dropped but change failure rate rose. Is the rollout a success?*

**Answer:** Not yet. It means you ship faster and break more, which DORA's research warns about. Look at what failed.

Was it bigger batches, weaker tests, or review skipped because there was too much? Usually the fix is smaller PRs and stronger gates. After that, lead time often stays better and the failure rate comes down again.

---

### Q28. Which metrics are vanity metrics for agentic development, and what do you use instead?

> **The idea:** Some numbers rise even when nothing improves. Count what reaches users and what it costs, not how much was typed.

**Short answer:** A vanity metric looks good but proves nothing. Examples: lines of code generated, the percentage of code "written by AI", number of prompts, how often suggestions are accepted, and number of PRs. All of these can go up while nothing gets better.

People also start to game them. Use result metrics instead: lead time, change failure rate, rework and revert rate, and bugs that reach users. Add review time, cost per merged PR and developer satisfaction.

**Full answer:**

| Vanity metric | Why it lies | Use instead |
|---|---|---|
| Lines of code generated | More code means more to review and look after. Deleting code is often the real gain | Lead time for changes; rework rate |
| % of code written by AI | Says nothing about whether the code was right or needed | Change failure rate; escaped defects (bugs that reach users) |
| Number of prompts or sessions | Measures activity, and rewards trying again and again | Task success rate on evals |
| Suggestion acceptance rate | People accept and then rewrite | Code still unchanged after 30 days |
| PRs opened | Agents make PRs cheap. Reviewing them is not cheap | PRs merged without rework; review time per PR |
| Tokens consumed as "adoption" | Using many tokens is not using them well | Cost per merged PR that was not reverted |

**Goodhart's law** is the basic problem: when a measure becomes a target, it stops being a good measure. If you announce that "AI-written lines" matter, you will get more of them. For example, a job that needs 40 lines arrives with 400, and somebody has to read them all.

At ApexBank, the first draft of Sandeep's board slides started with "4.1 million lines of AI-generated code in quarter 1". You persuaded him to change it. An auditor would ask who reviewed 4.1 million lines, and the honest answer would be worrying.

The slides that went to the board started with lead time, change failure rate and cost per merged PR. Usage figures were in an appendix. Seema's FinOps team calculates cost per merged PR by joining APIM token counts with Azure DevOps PR data.

Claude Code's OpenTelemetry metrics, such as `claude_code.lines_of_code.count` and `claude_code.code_edit_tool.decision`, are still worth collecting. They help you find teams that are not using it, and unusual use. They are just not results. More in [Chapter 10](#agentic-change-roi).

**What great candidates add:**
- Vanity metrics are fine to **find problems**, as long as nobody is rewarded for them.
- Rework rate (code changed again within a few weeks of merging) is one of the best quality signals that agents affect.
- Before you publish a metric, ask "what behaviour does this reward?"

**Red flags:**
- "Our developers accepted 60% of AI suggestions, so we saved 60% of the time."
- Giving teams targets for AI use.
- Reporting tokens as a sign of success.

**Interviewer / CTO follow-up:** *How exactly do you compute cost per merged PR?*

**Answer:**

1. Add up model cost for a period. Take it from the invoice or Foundry's CCU billing, and split it by team using APIM token counts or OpenTelemetry cost estimates.
2. Add licence costs.
3. Divide by the PRs merged in the same period that were not reverted within 30 days.

Track it per team and per task type. It goes down when agents help and up when they struggle. That is what you want a metric to do.

**Interviewer / CTO follow-up:** *A VP wants "% AI-written code" on a dashboard anyway. What do you do?*

**Answer:** Put it on a usage page, clearly labelled as a sign of use. Show change failure rate and rework rate for the same teams next to it. Never set a target on it. If it is shown alone, people will read it as a score.

---

## Rolling out

### Q29. Walk me through a 30-day agentic rollout for a small team.

> **The idea:** Measure first, then set up, then add the pipeline, then compare. Each week builds on the one before it.

**Short answer:**

- **Week 1:** measure the DORA baseline, choose the tools, set budget limits, and write a shared `CLAUDE.md` and settings file.
- **Week 2:** add skills and hooks, start review by the author, and work in pairs on real tasks.
- **Week 3:** bring Claude into CI with hard limits, and add one or two read-only MCP servers.
- **Week 4:** compare with the baseline, hold a retro (review meeting), and decide what to keep, change or drop.

**Full answer:**

SwiftLaunch's plan in [Chapter 8](#agentic-small-team) has this shape. They buy directly from Anthropic, on a Team plan, with a hard budget of $1,500 a month, CI included.

| Week | Goal | Concrete actions | Owner |
|---|---|---|---|
| **1** | Foundations | DORA baseline from GitHub data; Claude Code on every laptop; shared `CLAUDE.md` and `.claude/settings.json` with deny rules; budget alerts; one trial task type (tests for routes without tests) | Vikram, Ritu |
| **2** | Habits | Skills for the team's common steps; hooks (formatter after edits, block migrations); `/code-review` before every PR; two pairing sessions a week | Pooja, Amit |
| **3** | Pipeline | Claude review job in GitHub Actions with `--max-turns` and `--max-budget-usd`; read-only Postgres MCP server; worktrees for work in parallel | Ritu, Vivek |
| **4** | Evidence | Compare DORA and review time with the baseline; small eval set from recent PRs; retro; plan the next month | Whole team |

**Exit criteria for day 30** (conditions for success), agreed on day 1:
- Lead time for changes is no worse, and ideally better.
- Change failure rate has not gone up.
- Monthly spending is inside the limit.
- Every engineer can explain the permission and hook setup.
- The team really uses at least one skill and one hook.

Here are the 30 days on a calendar:

```mermaid
gantt
  title SwiftLaunch's first 30 days
  dateFormat YYYY-MM-DD
  axisFormat Day %d
  section Foundations
  Exit criteria agreed :milestone, m1, 2026-01-01, 0d
  Baseline, CLAUDE.md, settings, budget alerts :f1, 2026-01-01, 7d
  section Habits
  Skills, hooks, code-review, pairing :h1, after f1, 7d
  section Pipeline
  CI review with caps, read-only MCP, worktrees :p1, after h1, 7d
  section Evidence
  Compare with baseline, small eval set, retro :e1, after p1, 9d
  Keep, change or drop :milestone, m2, 2026-01-30, 0d
```

**What is left out of the first 30 days on purpose:**

- self-healing CI;
- multi-agent flows;
- PRs on payments code made with no person involved;
- anything at L3 or above on the autonomy ladder ([Tier 1 Q4](#agentic-interview-tier1)).

Those come after the evidence.

**What ApexBank learned by watching** ([Chapter 8](#agentic-small-team)): the order works for them too (baseline, foundations, habits, pipeline, evidence). The time needed and the controls do not. Before week 1 could start, ApexBank needed managed settings, a gateway, model-risk approval and a data-processing review. So its "30 days" became a quarter for the first wave.

**What great candidates add:**
- Choose one trial task type with a clear signal, so week 4 has something to measure.
- A rollout is about helping people change. The doubter (Pooja) is your best early reviewer.
- Write down the exit criteria before you start. Then nobody can change the target at the retro.

**Red flags:**
- "Install it and see what happens."
- No baseline and no budget limit.
- Starting with the most ambitious automation.

**Interviewer / CTO follow-up:** *Day 30 arrives and the metrics are flat. Now what?*

**Answer:** Flat is not failure if spending is within budget and quality held. It often means the team is still learning.

Look deeper. Which task types got better and which got worse? Do more of what worked, drop what did not, and run another 30 days with the eval set as the score. If nothing has moved after 60 days, change the method, not only the prompts.

**Interviewer / CTO follow-up:** *Amit wants to skip straight to week 3. Do you let him?*

**Answer:** He can try out the CI job on a branch. It does not run on the team's PRs until the week 1 basics exist: shared settings, deny rules and the budget limit. A CI agent without those can use a startup's whole monthly budget in one night.

---

### Q30. How do you onboard junior engineers safely when agents write much of the code?

> **The idea:** The agent should teach before it writes. A junior must still be able to explain every line they submit.

**Short answer:** Use the agent first as a teacher and a guide to the code, and only second as a code writer.

- Juniors start in plan mode and chat.
- They must be able to explain every line they submit.
- They do some tasks without the agent on purpose.
- For the first months they get stricter permissions and closer review.

The risk is that skills never develop. The chance is that they learn a codebase much faster than by reading alone.

**Full answer:**

Rohan joined SwiftLaunch in month 2 as its first junior. Within a week, he was sending PRs written by the agent that passed review. In week 3, Vivek asked him why a webhook handler checked the signature before reading the message body.

Rohan did not know. The agent had written it. That is when the team wrote its onboarding rules ([Chapter 8](#agentic-small-team)):

| Practice | What it looks like |
|---|---|
| **Explain before merge** | The PR description includes Rohan's own explanation of the change. A reviewer can ask him to explain any line |
| **Plan mode by default** | His first month runs with `"defaultMode": "plan"`. So he reads and agrees to every plan before any edit |
| **Agent as tutor** | "Explain this module", "why does this test exist?", "what would break if I removed this?" Claude Code's output styles, including ones made for learning, help here (check current options) |
| **Deliberate no-agent tasks** | One small task a week done by hand, then compared with what the agent would have done |
| **Pairing** | Two sessions a week with a senior. The senior says out loud how they review agent output |
| **Narrower permissions** | No `git push` without a question first. No access to payments folders for the first month |
| **A review checklist** | "Can the author explain it? Are the tests from the spec? Is the scope what was asked?" |

At ApexBank, junior developers get the same pattern at large scale:

- a managed-settings profile for their first 90 days;
- no agent edits in Tier A repos;
- a mentoring programme where people review agent output together.

Manoj's team watches one signal closely: after the first quarter, do juniors' PRs need more rework than seniors' PRs?

**What great candidates add:**
- The rare skill now is **judging** code, not typing it. Juniors need practice in review from day one.
- Agents can make juniors productive in new code faster than ever. The aim is to keep that benefit without skipping understanding.
- Watch for "learned helplessness": a junior who cannot debug when the agent is not available.

**Red flags:**
- "Juniors don't need to understand the code if the tests pass."
- Banning agents completely for juniors.
- The same permissions and review depth as seniors from day one.

**Interviewer / CTO follow-up:** *Vikram asks: "Will we even need juniors in three years?"*

**Answer:** Yes. Seniors come from juniors. Also, someone must understand and own the code that agents produce.

What changes is how juniors spend time: more reading, testing, reviewing and writing specs, and less repeated standard code. Teams that stop hiring juniors will find, in a few years, that nobody is ready to become the senior reviewers they depend on.

**Interviewer / CTO follow-up:** *How do you tell whether a junior is learning or just prompting?*

**Answer:** Ask them to do one of these without the agent:

- explain a recent PR;
- debug a small failure by hand;
- say what a change will break, before running the tests.

Also track rework on their PRs over time. A junior who is learning gets faster **and** needs less rework. One who only writes prompts gets faster, but rework stays the same or goes up.

---

### Q31. How do you put budget caps on agent usage?

> **The idea:** One limit can't catch every problem. Set limits for a single run, for each team and for the whole company.

**Short answer:** Set limits in layers, because each layer catches a different problem:

- per run: `--max-budget-usd`, `--max-turns`;
- per person or team: Azure API Management's `llm-token-limit` policy (keyed on a subscription or header), or spend limits at the provider;
- per organisation: Azure budgets and alerts in Cost Management, plus a monthly review.

Then show each team its own spending, so the people who cause the cost can see it.

**Full answer:**

"We have a monthly budget," says a candidate. "And if one job loops all night?" asks the interviewer. "We see it at the end of the month." That's why there are four layers:

| Layer | Catches | SwiftLaunch | ApexBank |
|---|---|---|---|
| **Per run** | A CI job stuck in a loop, a session out of control | `--max-budget-usd 2` and `--max-turns` on every CI call | The same, set in the shared pipeline template |
| **Per person or team** | One heavy user or one noisy pipeline | Spend limits and usage reports in the Anthropic console (check current options) | APIM `llm-token-limit` per subscription, one subscription per team |
| **Per organisation** | Total overspending | Monthly review against $1,500 | Azure budgets with alerts in Cost Management; Foundry quotas per deployment |
| **Attribution** (who spent it) | Nobody noticing the cost | OpenTelemetry cost estimates per engineer, shared weekly | Chargeback (teams pay their own share) from APIM token counts, run by Seema's FinOps team |

This is ApexBank's gateway policy, in front of the Foundry endpoint, with one APIM subscription per team:

```xml
<policies>
  <inbound>
    <base />
    <!-- Per-team limits: a rate per minute and a monthly quota. Check attribute names in the current docs. -->
    <llm-token-limit
        counter-key="@(context.Subscription.Id)"
        tokens-per-minute="400000"
        token-quota="300000000"
        token-quota-period="Monthly"
        estimate-prompt-tokens="false"
        remaining-quota-tokens-header-name="x-team-quota-remaining" />
    <!-- Token metrics for chargeback. Check Anthropic API support for this policy. -->
    <llm-emit-token-metric namespace="claude-chargeback">
      <dimension name="Subscription ID" />
      <dimension name="API ID" />
    </llm-emit-token-metric>
  </inbound>
</policies>
```

`llm-token-limit` supports the Anthropic Messages API on APIM v2 tiers. Two things to know about the organisation layer:

- Azure budgets **alert** you. They do not stop spending by themselves. You can connect an action to an alert, but you must build that automation.
- Claude Code's `--max-budget-usd` and `claude_code.cost.usage` are estimates. So compare them with the real bill.

**Worked example for SwiftLaunch** (list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units). There are six engineers on Team plan seats, plus CI.

- The review job averages about $1 per PR on Sonnet 5.5.
- The team merges about 80 PRs a month.
- So CI review costs about $80 a month.
- The rest of the $1,500 is left for seats and any usage-based cost.

One job with no limit, looping all night, could use a large part of that. That is why the per-run limit came first. See [Chapter 2](#agentic-stack) and [tokens and cost on Azure](#azure-tokens-cost).

**What great candidates add:**
- Limits need a way to **override** them (who can raise a limit, and for how long). If not, teams find ways around them.
- Warnings at 50% and 80% are better than a hard stop at 100% in the middle of an incident.
- With leaders, talk about budget per **result** (cost per merged PR). Limits are the safety net.

**Red flags:**
- Only one monthly budget for the whole organisation.
- Expecting developers to watch their own spending.
- Treating cost estimates as invoices.

**Interviewer / CTO follow-up:** *A team hits its APIM quota during a production incident. What happens?*

**Answer:** Requests are refused with a rate-limit or quota response. So the agent stops at the worst possible moment.

Plan for this. Keep an emergency APIM product with a separate, higher quota. The on-call lead can switch to it. Log it and review it afterwards. Spending controls must never make an incident last longer.

**Interviewer / CTO follow-up:** *Seema asks why chargeback, not just a central budget?*

**Answer:** Because people manage what they can see. With a central budget, a team whose CI agent loops makes everyone pay and notices nothing. With chargeback, the team sees its own cost per merged PR. (If real internal billing is too much work, use showback: only show the numbers.) Then the people who can fix the expensive habits do fix them.

---

## Requirements, planning and work items

### Q32. What is spec-driven development, and why does it matter more with agents?

> **The idea:** You agree what "done" means before any code exists. Agents build unclear requests very fast, so gaps become real behaviour quickly.

**Short answer:** In spec-driven development, the requirement is written down in a form that can be reviewed and has versions. This can be a short PRD (product requirements document), user stories, Given/When/Then acceptance criteria, and ADRs for decisions.

**A person approves it before any code exists.** The agent then plans and builds from the spec, and tests link back to its acceptance criteria.

It matters more with agents because they build exactly what they are told, and fast. So an unclear point becomes released behaviour within hours. Before, someone would have caught it in a short chat.

**Full answer:**

**ApexBank's crisis** ([Chapter 3](#agentic-requirements)). A fictional regulator has this rule. A consumer account that has been open for fewer than 60 days may send at most $2,500 in outgoing instant payments.

The limit applies to any **rolling 24-hour period** (the last 24 hours, counted from now). It is **added up across all channels**, including payments that branch staff start for the customer.

The rule was handed over four times before it was built. In the end, mobile, web and branch each built a third of it, with three separate counters. A compliance tester sent $7,200 in seven minutes from a 10-day-old account.

**The spec-driven flow:**

```mermaid
flowchart LR
  R["Regulatory clause<br/>or product idea"]
  P["PRD draft<br/>agent drafts, human edits"]
  A["Acceptance criteria<br/>Given When Then"]
  D["ADRs<br/>one counter service"]
  H["Human approval<br/>Compliance and product"]
  T["Tasks in Azure Boards"]
  C["Code and tests<br/>traced to criteria"]
  R --> P --> A --> D --> H --> T --> C
```

Claude drafts the PRD, stories and acceptance criteria from the rule. It also asks the questions that people skipped. Here is a part of the result, approved by the compliance team:

```gherkin
Feature: New-account limit on outbound instant payments

  Scenario: Payments across channels share one rolling 24-hour limit
    Given a consumer account opened 10 days ago
    And outbound instant payments of 2,400.00 USD on mobile in the last 24 hours
    When the customer starts a 200.00 USD instant payment on the web
    Then the payment is declined with reason "NEW_ACCOUNT_24H_LIMIT"
    And the customer sees a remaining amount of 100.00 USD before confirming
    And the limit decision is recorded with the account, amount, channel and time

  Scenario: Branch-initiated payments count towards the same limit
    Given a consumer account opened 10 days ago
    And outbound instant payments of 2,400.00 USD on mobile in the last 24 hours
    When branch staff start a 200.00 USD instant payment for the customer
    Then the payment is declined with reason "NEW_ACCOUNT_24H_LIMIT"
```

Writing these forced the decisions that had been lost in the hand-overs:

- one shared counter (recorded in an ADR);
- "rolling" means a window that moves with time, not a calendar day;
- a clear open question about which date starts the 60 days.

Each scenario became a test. Each task in Azure Boards links back to the criteria it builds.

At SwiftLaunch, the same idea is lighter. A one-page `specs/referrals.md` holds goals, non-goals (what will not be done), abuse rules and acceptance criteria. Sunita approves it in a PR before any agent writes code.

**What great candidates add:**
- The spec lives **in the repo** (or is linked from the work item) and has versions. So the agent and the reviewer read the same text.
- Agents are very good at **drafting** specs and **asking questions** about them. Approval stays with people, because the goal and the responsibility are human.
- A link from rule to criterion to test is exactly what auditors and model-risk teams ask for.

**Red flags:**
- "The agent writes the spec and then implements it" with no human approval in between.
- 40-page PRDs that nobody reads. A spec should be as short as the risk allows.
- Specs that stop matching the code because nobody updates them.

**Interviewer / CTO follow-up:** *Vikram says: "Don't make me write a 40-page PRD. There are six of us."*

**Answer:** He does not need to. For SwiftLaunch, a spec is one page:

- what and why;
- non-goals;
- the abuse cases and edge cases;
- five to ten Given/When/Then criteria.

Claude drafts it from Sunita's one line in ten minutes. The real time cost is the 20-minute talk it forces between Sunita, Vivek and whoever builds it. That talk is what was missing before the referrals incident.

**Interviewer / CTO follow-up:** *How do you keep the spec and the code from drifting apart?*

**Answer:**

- Make the acceptance criteria runnable. They are the tests.
- Link every PR to the criteria it builds.
- A spec change goes in the same PR as the code change that needs it.

A review agent can flag a PR that changes behaviour covered by a criterion but does not touch the spec.

---

### Q33. How do you use agents to hunt for edge cases in requirements?

> **The idea:** Ask the agent to attack the idea before anyone builds it. It raises questions, and people decide which ones matter.

**Short answer:** Ask the agent to attack the requirement before anyone builds it. It should:

- list edge cases (unusual situations) by type: abuse and fraud, money flows like refunds and chargebacks, limits and time, concurrency, privacy, failures, accessibility;
- act as an attacker and as an auditor;
- compare with past incidents;
- turn the results into **questions for the product owner**, not decisions.

People decide which cases matter.

**Full answer:**

This is what Sunita's first referrals feature cost one candle brand in nine days at SwiftLaunch ([Chapter 3](#agentic-requirements)):

| What happened | Count |
|---|---|
| Self-referrals (same card, new email address) | 138 |
| Rewards paid on orders that were later refunded | 31 |
| Referral discount added on top of the brand's own launch code | 54 |
| Gift cards bought with the referral discount, turning credit into cash | 17 |

Each of these could have been found in ten minutes with the right prompt. SwiftLaunch now has an `edge-case-hunt` skill:

```markdown
---
name: edge-case-hunt
description: Use before building any feature that touches money, identity, limits or user-generated content. Produces edge cases and open questions for the product owner.
disable-model-invocation: true
---
Read the request and any spec. Then list edge cases under each heading:
1. Abuse and fraud: how would a dishonest customer, merchant or insider profit?
2. Money flows: refunds, partial refunds, chargebacks, discounts stacking, gift cards, currency.
3. Limits and time: time zones, rolling versus calendar windows, expiry, retries.
4. Concurrency: double submits, two devices, race between redeem and refund.
5. Privacy and compliance: what personal data is stored, shown or shared?
6. Failure modes: what if the payment provider times out halfway?
For each case, say what the request currently implies, and write one question
for the product owner. Do not decide the answers. End with the top five risks.
```

`disable-model-invocation: true` means the skill runs only when someone types the slash command. This is on purpose. It is a fixed step at the start of a feature, not something the agent should start by itself.

Look for the numbers first. Those are the candle brand's losses, each under the type that would have found it. The lines without a number are example questions:

```mermaid
mindmap
  root((edge-case-hunt))
    Abuse and fraud
      Self-referrals with the same card, 138
    Money flows
      Rewards on orders later refunded, 31
      Stacked on the launch code, 54
      Gift cards turned credit into cash, 17
    Limits and time
      Rolling or calendar windows
      Which date starts the 60 days
    Concurrency
      Race between redeem and refund
    Privacy and compliance
      Personal data stored or shared
    Failure modes
      Provider times out halfway
```

At ApexBank, the same pattern runs for each Feature (a large work item) in Azure Boards:

1. The agent reads the Feature and its attachments through the Azure DevOps MCP server (Q34).
2. It writes the list of edge cases and open questions.
3. It posts them as a comment for the business analyst and Compliance.

The payment-limit rule had gone through four hand-offs, and one question was missed. The agent asked it: "Which date starts the 60 days: application, approval or first funding?" People answered it, not the agent.

**What great candidates add:**
- Give the agent your own incident history. The best edge cases are the ones that already hurt you.
- Role prompts help: "you're a fraudster with ten email addresses", "you're the auditor reading this in a year".
- Keep the output as questions. An agent that decides business policy repeats the failure in Q32.

**Red flags:**
- Asking the agent to "handle all edge cases" in the coding prompt.
- Accepting the agent's suggested policy answers without the product owner.
- Doing it after the code is written.

**Interviewer / CTO follow-up:** *The agent produced 60 edge cases. Sunita won't read 60. What do you do?*

**Answer:** Make the agent rank them by how likely they are and what they cost. Show the top ten, with one question each. Put the rest at the end of the spec, so builders and reviewers can see them. The aim is a 20-minute talk, not homework.

**Interviewer / CTO follow-up:** *How do you know the edge-case hunt is actually working?*

**Answer:** Count bugs that reached users because of a "requirement gap": the code did what was asked, but the request was wrong. Compare before and after. At SwiftLaunch, also add every such incident to the skill's examples. Then the hunt gets better with each mistake.

---

### Q34. How would you use the Azure DevOps MCP server for work-item automation?

> **The idea:** Let the agent read freely and write only with approval. Block anything that destroys data.

**Short answer:** The Azure DevOps MCP Server lets Claude read Azure DevOps data and, with permission, write it: work items, repos, pipelines and more. Use it to draft stories from specs, link work items to PRs, sort new bugs and summarise sprint status.

Allow read tools freely. Put create and update tools behind `ask`. Deny anything that destroys data.

People approve anything that changes the backlog (the list of planned work).

**Full answer:**

**There are two ways to run it** (check the current status; some parts may still be in preview):

| Option | How | Auth | Best for |
|---|---|---|---|
| **Remote** | `https://mcp.dev.azure.com/{organization}` over Streamable HTTP | Entra ID. Needs an organisation backed by Entra, and Claude Code needs its own Entra app registration | Developers working interactively |
| **Local** | `npx @azure-devops/mcp` as a stdio server | A PAT (personal access token) or Entra | CI and script jobs, where interactive OAuth is not possible |

This is ApexBank's project `.mcp.json` for developers:

```json
{
  "mcpServers": {
    "ado": {
      "type": "http",
      "url": "https://mcp.dev.azure.com/apexbank"
    }
  }
}
```

The first `/mcp` call (or `claude mcp login ado`) runs the Entra sign-in. The server then acts with the developer's own Azure DevOps permissions.

Set permissions in `.claude/settings.json`, so that reading is easy and writing is a conscious choice:

```json
{
  "permissions": {
    "allow": ["mcp__ado__wit_get_work_item"]
  }
}
```

This allows the read tool named in the rule. Every other tool on the server uses the default mode, which asks you. Check the server's tool list for the exact names of other read tools to allow. Put any delete-type tools in `deny`.

One trap: do not add `mcp__ado` to `ask` to make writing a conscious choice. Ask is checked before allow. So an ask rule for the whole server would also catch the read tool you wanted to allow.

**What ApexBank automates with it:**

| Workflow | Agent does | Human does |
|---|---|---|
| Spec to backlog | Drafts stories and acceptance criteria from an approved spec (Q32) | The product owner edits and accepts them |
| PR linking | Finds the work item for a branch and links the PR | Nothing, unless it is wrong |
| Bug triage (first sorting) | Reads new bugs, finds duplicates, suggests area and severity | The team lead confirms |
| Sprint summary | Summarises what moved, what is blocked and why | Reads it before stand-up |

For scheduled jobs (nightly triage), the pipeline runs the local server. Its identity can read and comment but not delete. This is because headless runs cannot complete the remote server's OAuth sign-in. See [Chapter 3](#agentic-requirements) and [Chapter 5](#agentic-coding).

**What great candidates add:**
- The remote server acts as the signed-in user. So the agent can never do more than that person can.
- Work items are untrusted content. Anyone can write a bug report, and it can carry a prompt injection ([Tier 1 Q16](#agentic-interview-tier1)).
- Use Haiku for triage and summaries in large numbers. It is cheap and good at classifying.

**Red flags:**
- One full-rights PAT shared across teams for the agent.
- Letting the agent close or delete work items without review.
- Assuming the remote server works headless.

**Interviewer / CTO follow-up:** *Why not just let the agent create all the stories directly?*

**Answer:** Because the backlog is a promise, and stories are where the goal gets fixed. A wrong story made by an agent looks just as official as a correct one.

So draft it in a comment or a holding area. The product owner accepts it. Then create it. The agent saves 90% of the typing. The person keeps 100% of the decision.

**Interviewer / CTO follow-up:** *A developer's agent can see work items from another team's restricted project. Problem?*

**Answer:** It can happen only if the developer can see them too, because the remote server acts with the developer's permissions. If the developer should not see them, the mistake is in Azure DevOps permissions, not in the agent.

Either way, remember this: the agent's access equals the user's access. So giving people the smallest rights now also limits their agents.

---

## Multi-agent, infrastructure and operations

### Q35. When do you use a multi-agent planner, coder and reviewer pattern?

> **The idea:** Split agents only when the split gives you something, such as fresh eyes or fewer rights. It also costs more.

**Short answer:** Split work between specialist agents when you need:

- **fresh eyes** (a reviewer that did not write the code);
- **least privilege** (a planner and a reviewer that cannot edit);
- **different models** (Opus to plan and review, Sonnet to code);
- a flow that can be repeated and audited.

Pass files between them (a plan, a diff, a structured review), not a shared chat. It costs more tokens and is more complex. So measure if the reviewer really catches what a single session misses.

**Full answer:**

```mermaid
flowchart LR
  W["Work item<br/>from Azure DevOps"]
  P["Planner<br/>Opus, read-only"]
  H1["Human approves<br/>the plan"]
  C["Coder<br/>Sonnet, edit and test"]
  R["Reviewer<br/>Opus, read-only"]
  H2["Human reviews<br/>the PR"]
  W --> P --> H1 --> C --> R
  R -.->|"changes needed"| C
  R --> H2
```

ApexBank builds this with the Claude Agent SDK. There are three separate runs with different settings. Normal code controls the order. So every hand-over is a file that you can inspect and audit:

```python
import asyncio
import json
from pathlib import Path

from claude_agent_sdk import ClaudeAgentOptions, ResultMessage, query

READ_ONLY = ["Read", "Grep", "Glob"]


async def run(prompt: str, options: ClaudeAgentOptions) -> str:
    """Run one agent to completion and return its final text."""
    result = ""
    async for message in query(prompt=prompt, options=options):
        if isinstance(message, ResultMessage):
            result = message.result or ""
    return result


async def main(item_id: str) -> None:
    spec = Path(f"specs/{item_id}.md").read_text()

    plan = await run(
        f"Write an implementation plan for this spec. Files, steps, tests, risks.\n\n{spec}",
        ClaudeAgentOptions(model="opus", allowed_tools=READ_ONLY, max_turns=30),
    )
    Path(f"plans/{item_id}.md").write_text(plan)
    input("Plan written. Review it, then press Enter to continue.")  # the human gate

    await run(
        f"Implement plans/{item_id}.md exactly. Run the tests. Do not widen scope.",
        ClaudeAgentOptions(
            model="sonnet",
            allowed_tools=READ_ONLY + ["Edit", "Write", "Bash(dotnet test *)"],
            permission_mode="acceptEdits",
            max_turns=60,
        ),
    )

    review = await run(
        f"Review the working-tree diff against plans/{item_id}.md, CLAUDE.md and the "
        'security checklist. Answer only with JSON: {"approve": bool, "findings": [...]}',
        ClaudeAgentOptions(model="opus", allowed_tools=READ_ONLY + ["Bash(git diff *)"], max_turns=20),
    )
    Path(f"reviews/{item_id}.json").write_text(review)
    print(json.loads(review)["approve"])   # a real pipeline validates the JSON first


asyncio.run(main("PAY-1432"))
```

In production, this changes:

- the `input()` gate becomes an approval in Azure DevOps;
- the runs happen in a container on Azure Container Apps, with Claude on Foundry (`CLAUDE_CODE_USE_FOUNDRY=1` and fixed model deployments);
- a person reviews the final PR as usual.

**When it is worth it.** The worked example in Chapter 5 compares one medium ApexBank change:

- one single Sonnet session: about $3.60;
- planner, coder and reviewer: about $5.76.

That is roughly 60% more (list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units). The extra cost is worth it only if the reviewer catches real defects that the single session misses.

For example, the coder forgets partial refunds. If the same session checks its own work, it can easily forget them again. A reviewer with fresh eyes may ask. Check this with the eval suite (Q26). At SwiftLaunch, one session in plan mode plus a review subagent is usually enough. See [Chapter 5](#agentic-coding).

**What great candidates add:**
- Errors grow from agent to agent. A wrong plan produces wrong code that sounds sure, and a review that checks against the wrong plan. That is why a person approves the plan.
- Controlling the order in code (as above) is easier to debug and audit than agents freely handing work to agents.
- Give the reviewer a different context and, if possible, a different model. If not, it misses the same things as the coder.

**Red flags:**
- Using multiple agents by default for every task.
- Agents passing long chat records to each other instead of files.
- A reviewer agent that has edit tools.

**Interviewer / CTO follow-up:** *The reviewer and coder disagree three times in a row. What happens?*

**Answer:** Stop the loop and take it to a person, with both positions. When they keep disagreeing, the plan or spec is usually unclear. Another round of arguing only spends tokens. In the controlling code, allow at most two rounds between reviewer and coder.

**Interviewer / CTO follow-up:** *Why not use Claude Code subagents instead of the SDK for this?*

**Answer:** For a developer working interactively, subagents in `.claude/agents/` are the right tool. ApexBank also provides planner, coder and reviewer definitions there.

The SDK version is for the flow that runs **with nobody watching and repeats**. A work item starts it. It runs in a container. Every file is stored for audit, and there is a formal approval step. It is the same pattern in a different place.

---

### Q36. How do you let agents generate infrastructure as code safely?

> **The idea:** The agent writes the change but never applies it. A preview, a person and a pipeline identity stand between them.

**Short answer:** Let the agent write the Bicep (Azure's language for describing infrastructure), but never deploy it. The pipeline:

1. checks and lints it;
2. runs `az deployment group what-if`, which shows exactly what would change;
3. posts that list of changes on the PR;
4. waits for a person to approve through a protected environment;
5. deploys with a pipeline identity (not the agent, not a developer).

Look in the what-if for deletes and replacements of stateful resources (things that hold data).

**Full answer:**

```mermaid
flowchart TB
  A["Agent writes Bicep<br/>in a PR"]
  B["Build and lint<br/>bicep build, PSRule"]
  W["What-if against<br/>the target resource group"]
  P["What-if diff posted<br/>to the PR"]
  H["Human approval<br/>protected environment"]
  D["Pipeline identity deploys<br/>workload identity"]
  M["Azure Monitor<br/>checks after deploy"]
  A --> B --> W --> P --> H --> D --> M
```

These are the commands that the pipeline runs. The agent may also run the first two on a developer's computer:

```bash
az bicep build --file infra/main.bicep
az deployment group what-if \
  --resource-group rg-swiftlaunch-prod \
  --template-file infra/main.bicep \
  --parameters infra/prod.bicepparam
```

**The safety controls, layer by layer:**

| Layer | Control |
|---|---|
| Agent permissions | Allow `Bash(az bicep build *)` and `Bash(az deployment group what-if *)`. Deny `Bash(az deployment * create *)` and `Bash(az * delete *)`. The developer's agent has no deploy rights anyway |
| Policy as code (rules checked automatically) | PSRule for Azure or Checkov in CI. Azure Policy in the subscription as the last safety net |
| What-if review | The list of changes is posted on the PR. Any `Delete`, or a replace of a database, Key Vault or storage account, needs a second approver |
| Approval | GitHub environments with required reviewers at SwiftLaunch. Azure DevOps environment approvals and checks at ApexBank |
| Deploy identity | A pipeline service principal or managed identity with workload identity federation, limited to the target resource group |

At SwiftLaunch, Ritu uses an agent to write Bicep for new Container Apps environments. The what-if output on the PR is what she really reviews.

At ApexBank, infrastructure changes also go through the change-advisory process. The what-if output is attached to the change record as evidence. See [Chapter 7](#agentic-deploy-sre).

**What great candidates add:**
- What-if can be noisy (values set by Azure itself show up as changes). Teach reviewers, and the agent, to read it. Keep a list of known noise.
- Agents are good at **explaining** a what-if result in plain English to the approver. This is a great job for a cheap model.
- Make the agent run `bicep build` and what-if itself before it opens the PR. Then people see fewer broken templates.

**Red flags:**
- The agent has Owner or Contributor rights on production.
- Skipping what-if "because it's just a tag change".
- On Tier A infrastructure, approval by the same person who prompted the agent.

**Interviewer / CTO follow-up:** *The what-if shows the PostgreSQL flexible server will be replaced. The agent says it's fine. What do you do?*

**Answer:** Stop. Replacing a resource that holds data can mean losing the data.

Find which setting change forces the replacement. Often it is a setting that cannot be changed on an existing server. Then either change the template so it updates the server in place, or plan a proper migration with backup and restore. Never approve a replacement of a data resource because the agent says so.

**Interviewer / CTO follow-up:** *Can the agent fix the template when PSRule fails?*

**Answer:** Yes. This is a good case for self-healing (Q23). The rule message is exact and the fix is usually small. Keep the same limits (tries, diff size). Never let the agent switch a rule off without a person approving. Switching off a rule is the infrastructure version of deleting an assertion.

---

### Q37. How would you use an agent to verify a canary release?

> **The idea:** Fixed rules decide whether the new version stays. The agent only explains what the rules might miss.

**Short answer:** A canary release sends a small share of traffic to the new version first. Let fixed checks decide whether to keep or undo it. These compare error rate, latency (response time) and saturation (how full the system is) between the canary and the stable version.

Use the agent for what fixed limits miss. It reads logs and traces for new kinds of errors. It links strange behaviour to the code changes and writes a short result with proof.

On Azure Container Apps, use multiple-revision mode and send a little traffic to the new revision. Give the agent read-only access to Application Insights.

**Full answer:**

**SwiftLaunch's 1 a.m. deploy** ([Chapter 7](#agentic-deploy-sre)) went straight to 100% of traffic. It broke part of checkout, and nobody was on call. The fix was canaries with a verifier (an agent that checks the result).

**How it works on Container Apps:**

```bash
# Run old and new revisions side by side
az containerapp revision set-mode --name api --resource-group rg-swiftlaunch-prod --mode multiple

# Send 10% of traffic to the new revision
az containerapp ingress traffic set --name api --resource-group rg-swiftlaunch-prod \
  --revision-weight api--v42=90 api--v43=10
```

**The comparison** assumes that each request is marked with its revision name, as a custom dimension (an extra field in the telemetry):

```kusto
requests
| where timestamp > ago(15m)
| extend revision = tostring(customDimensions["revision"])
| summarize total = count(),
            failed = countif(success == false),
            p95_ms = percentile(duration, 95) by revision
| extend error_rate_pct = round(100.0 * failed / total, 2)
```

**Who decides what:**

| Decision | Made by | Why |
|---|---|---|
| Roll back if the canary's error rate or p95 latency crosses a limit | The pipeline, automatically | Fast, predictable and easy to explain |
| "Is something new and weird happening?" | The agent: new error types, new log patterns, a dependency failing only on the canary | Fixed limits miss new kinds of failure |
| Move to 100% | The pipeline, when the checks pass and the agent raises no serious concern | Moving to 100% should be boring |
| Overrule either way | A human | Someone is responsible |

p95 latency means 95 out of 100 requests are faster than this time. The agent's output is a short result, such as one of these:

- "Canary healthy: error rate 0.4% versus 0.5% stable, p95 within 5%, no new exception types"
- "Hold: 23 new `InvalidCurrencyCode` exceptions on the canary only, first seen 4 minutes after the shift, likely from the change to `formatPrice` in this release."

The agent gets read-only access to Application Insights and Log Analytics (through an Azure Monitor MCP server or a narrow query tool). It never has permission to change traffic shares.

At ApexBank, Kiran's SRE team uses the same pattern on internal services. The agent's result is attached to the change record. See [Chapter 7](#agentic-deploy-sre) and [blue-green and canary deployments](#services-deployments).

**What great candidates add:**
- The canary needs enough traffic for the numbers to mean something. With 10% of a quiet service, wait longer or use automatic test requests.
- Database changes (schema migrations) need "expand and contract": add the new shape first, remove the old one later. If not, you cannot roll back a canary cleanly.
- The agent's result is only as good as the telemetry. Mark the revision on every request and log.

**Red flags:**
- An LLM as the only check before moving to 100%.
- Giving the checking agent permission to move traffic.
- Canaries with no revision field in telemetry, so nobody can compare.

**Interviewer / CTO follow-up:** *Why not let the agent roll back on its own? It's faster.*

**Answer:** Automatic rollback is fine, and the pipeline already does it when a limit is crossed. The question is whether rollback should depend on an LLM's judgement.

- For clear metric problems, a fixed rule is faster and more predictable.
- For "something weird" cases, a false alarm that rolls back a good release costs less than a missed failure.

So the right default is that the agent holds the release and pages a person, who decides in minutes.

**Interviewer / CTO follow-up:** *What does canary verification cost?*

**Answer:** Very little. One check is a few queries and a summary. That suits Haiku or Sonnet: cents per deploy at list price (list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units). Compare that with one bad release reaching 100% of SwiftLaunch's merchants at 1 a.m.

---

### Q38. How would you design an on-call SRE agent, and how does it compare with Azure SRE Agent?

> **The idea:** Start with an agent that only reads and explains. Any change to the live system still needs a person.

**Short answer:** Start with read-only triage (first investigation). When alerts fire, the agent groups them and links them to recent deployments and changes. It searches logs and metrics.

Then it posts a summary with likely causes and proof. It may draft a temporary fix or a hotfix PR. But a person approves every action that changes production.

Microsoft's Azure SRE Agent is a managed option with Review and Autonomous modes. If you build your own with the Claude Agent SDK, you control models, tools and data flow more. The price is that you must build and run it.

**Full answer:**

**ApexBank's 3 a.m. alert storm** ([Chapter 7](#agentic-deploy-sre)): well over a hundred alerts arrived in a few minutes. Most were results of one single failure earlier in the chain. Kiran's on-call engineer spent most of the first hour finding the one alert that mattered.

```mermaid
sequenceDiagram
  participant AM as Azure Monitor alerts
  participant AG as SRE agent on Container Apps
  participant LA as Log Analytics and App Insights
  participant DO as Azure DevOps
  participant OC as On-call engineer
  AM->>AG: Alert group fires
  AG->>LA: Read-only queries for errors, traces, dependencies
  AG->>DO: Recent deployments and changes for affected services
  AG-->>OC: Summary, likely cause, evidence, proposed runbook step
  OC->>AG: Approve runbook step or ask for more
  AG->>DO: Draft hotfix PR when a code change is needed
  OC->>DO: Review, approve and deploy through the normal pipeline
```

**What the agent may do, by risk:**

| Action | Allowed? |
|---|---|
| Read logs, metrics, traces, deployment history | Yes, always |
| Group alerts and write an incident summary | Yes |
| Suggest a runbook step (restart, scale out, move traffic back) | Yes, as a suggestion |
| Run a runbook step that was approved in advance | Only after a person approves that exact step |
| Draft a hotfix PR | Yes. It goes through normal review and deploy |
| Change production configuration or data directly | No |

A runbook is a written list of steps for handling a problem.

**Build or buy:**

| | Azure SRE Agent | Your own with the Claude Agent SDK |
|---|---|---|
| What it is | Microsoft's managed agent. It investigates incidents, links deployments and suggests fixes | An agent you build, host on Container Apps and run with Claude on Foundry |
| Control | Review or Autonomous modes; managed identity plus RBAC (role-based access) | Exactly the tools, models, prompts and limits you choose |
| Effort | Set it up and connect it | You build, test and run it yourself |
| Fit | Companies mostly on Azure that want value quickly | Your own runbooks, mainframe or non-Azure signals, special data rules |

Check the current status, regions and price of Azure SRE Agent before you decide.

ApexBank is trying both:

- Azure SRE Agent on a group of cloud-native services;
- its own Agent SDK agent where COBOL batch signals and internal runbooks matter.

SwiftLaunch has nobody on call, so it starts much smaller. A scheduled headless job summarises night alerts and recent deploys and posts to the team channel at 7 a.m. Real outages also page someone. See [Chapter 7](#agentic-deploy-sre) and [observability](#services-observability).

**What great candidates add:**
- Alert data and log lines are untrusted content. An attacker who can write a log line can try to inject instructions into the agent.
- The agent's best early value is the **summary**. An hour of linking things by hand becomes a few minutes of reading.
- Test it on past incidents. Replay the alerts and logs from closed incidents and check if it names the real cause.

**Red flags:**
- Production changes with no human approval in a first version.
- An SRE agent with write access to production databases.
- No replay testing before it goes live.

**Interviewer / CTO follow-up:** *Kiran asks: "When would you turn on autonomous actions?"*

**Answer:** Only for a short list of approved actions that can be undone. For example: restart a stateless revision (one that holds no data), scale out, or move traffic back.

First the agent must suggest these correctly in Review mode over enough real incidents. Every action it takes alone is logged and sent to a person. Never for data changes. Never for Tier A systems without Rekha's model-risk approval.

**Interviewer / CTO follow-up:** *How do you stop the agent making an incident worse?*

**Answer:**

- give it the smallest rights (read-only by default);
- a person approves each action;
- limit how often it can act;
- the on-call engineer has a switch that turns it off;
- the agent stops acting when a person takes charge of the incident.

Then review its behaviour after every incident, like any other responder.

---

## People and platform choices

### Q39. How do you handle review fatigue when agents multiply PR volume?

> **The idea:** Writing got cheap but reviewing did not. Change the flow of work instead of asking reviewers to try harder.

**Short answer:** Agents make code cheap to write, but review stays expensive. So the queue grows until reviewers are worn out or start approving without reading. Fix the flow, not the people:

- limit work in progress;
- keep PRs small;
- authors review their own work and explain their changes;
- an agent reviews first to remove noise;
- choose the review path by risk, so low-risk changes get a lighter one;
- measure reviewer load as an important number.

**Full answer:**

**ApexBank's version** ([Chapter 10](#agentic-change-roi)): a few months into the rollout, the number of PRs on Deepak's teams was up 300%. Deepak is the staff engineer and lead reviewer. He got about 140 review requests a week, up from 35. Many were large and written by agents. He told Manoj he was done.

The queue grew because PRs arrived faster than people could review them. This is basic queueing: when work arrives faster than it is handled, the waiting time does not just rise a little. It grows without limit.

**The fixes:**

| Fix | What it means |
|---|---|
| **WIP limits** (work in progress) | Each author has at most three PRs waiting for review. The pipeline warns at a fourth |
| **Small PRs** | A diff budget (around 400 changed lines), written in `CLAUDE.md` and enforced in CI |
| **Author responsibility** | The author runs `/code-review`, fixes the findings, and writes "what, why, how tested" in their own words |
| **Agent pre-review** | Bugs and rule problems are fixed before a person looks (Q22) |
| **Risk routing** | Tier 0 (docs, tests that do not delete checks, configuration with tests) merges after automated checks, with a weekly check of a sample. Low-risk code gets one reviewer. Code that handles money keeps two |
| **Spread the load** | Take turns reviewing, and use CODEOWNERS (a file that says who reviews what), so it is not always Deepak |
| **Measure it** | Review time per PR, age of the queue, PRs reviewed per person, and a monthly well-being check |

In the interview, describe the goal like this. The number of PRs settles at what the team can really review. That means smaller PRs, shorter waits, and a lead reviewer who can keep up. The goal is not fewer PRs. It is PRs that fit the team's review capacity.

**What great candidates add:**
- Review capacity is the real limit of agentic development. Plan for it like any other capacity.
- Approving without reading is the silent failure. Review gets faster and quality falls. Watch change failure rate and escaped defects next to review speed.
- Recognition matters. Make review work visible and valued, not hidden extra work.

**Red flags:**
- "Just add an AI reviewer and drop the human."
- Celebrating the number of PRs.
- Treating burnout as one person not being strong enough.

**Interviewer / CTO follow-up:** *Sandeep says: "PR volume is up 300%. That's great, isn't it?"*

**Answer:** Not by itself. The number of PRs is what goes in, not the result. Check:

- Did merged PRs, lead time and change failure rate move in the same way?
- Did PRs get bigger?
- How long do PRs wait?

At ApexBank, merged work rose much less than opened PRs. PRs waited longer, and the lead reviewer was burning out. That is a system that produces work faster than it can check it. DORA's research warns that this tends to hurt stability. The goal is more **verified** change, not more PRs.

**Interviewer / CTO follow-up:** *PR volume keeps growing even after the WIP limits. What next?*

**Answer:** Find where the PRs come from.

- If they are routine jobs made by agents (library updates, extra tests), group them into fewer, scheduled PRs. Give them their own lighter review path with strong automated checks.
- If they are features, the limit is working as planned. The waiting work shows in the planning queue, where product owners can set priority. It is not hidden in a review queue.

**Interviewer / CTO follow-up:** *Vikram asks: "We're six people. Does any of this apply to us?"*

**Answer:** The small version does. SwiftLaunch's two-day PR backlog in [Chapter 6](#agentic-testing-review) was the same problem at a smaller size. Two rules solve most of it for a team of six:

- the 400-line diff budget;
- "review before you start something new". So nobody opens a fourth PR while three teammates' PRs are waiting.

---

### Q40. Claude Code, the Claude Agent SDK or Claude Managed Agents: which do you use for an internal tool?

> **The idea:** All three run an agent, but they differ in who builds it and who hosts it. Your users and your data rules decide.

**Short answer:**

- **Claude Code** is the ready-made agent for developers, used interactively or headless in CI.
- The **Agent SDK** (`claude-agent-sdk` in Python, `@anthropic-ai/claude-agent-sdk` in TypeScript) puts the same harness inside your own app. You host it, for example on Container Apps with Claude on Foundry.
- With **Claude Managed Agents** (beta), Anthropic hosts the agent harness, with a managed or self-hosted sandbox. It is not on Foundry. It is not eligible for zero data retention (ZDR) unless the sandbox is self-hosted.

Choose by who uses it, where it must run and what data it touches.

**Full answer:**

| | Claude Code | Claude Agent SDK | Claude Managed Agents (beta) |
|---|---|---|---|
| **What it is** | The agent in the CLI, desktop, web and IDE, plus `claude -p` for scripts | A library with the Claude Code harness: tools, hooks, subagents, MCP, permissions, sessions, skills | Anthropic hosts the agent harness with a managed cloud sandbox, or you run a self-hosted sandbox |
| **Who uses it** | Developers, and CI jobs | Your app's users, or a service | Your app's users, or a service |
| **Where it runs** | Developer computers, CI runners | Wherever you deploy it: Container Apps, a job, a function | Anthropic's managed sandbox, or your self-hosted one |
| **Foundry** | Yes, with `CLAUDE_CODE_USE_FOUNDRY=1` | Yes, through the same provider settings | Not supported |
| **Data notes** | Your provider's terms | Your provider's terms. You control the hosting | Not ZDR-eligible except self-hosted. Check current terms |
| **Effort** | Lowest | Medium: you build, host and run it | Less hosting work, but newer and in beta |

**SwiftLaunch's internal tool** is a "launch checklist" agent. It checks a new brand's storefront settings before it goes live.

- Version 1 is a `claude -p` script with a skill, run from GitHub Actions when asked. It takes an afternoon to build.
- When customer-success staff need a web form for it, it becomes a small Agent SDK service on Container Apps.
- Managed Agents is also a fair choice if SwiftLaunch wants no hosting at all and the data terms fit, because SwiftLaunch does not have to use Foundry.

**ApexBank's internal tools** are the Planner, Coder and Reviewer flow (Q35) and the SRE agent (Q38). Both use the Agent SDK on Container Apps, with Claude on Foundry hosted on Azure, behind APIM, with managed identity and private networking.

The reason: data must stay in Azure and every call must pass the gateway. Managed Agents is not the default. It is not available on Foundry, and Rekha and Shweta would need to review how it keeps data.

This is a small TypeScript Agent SDK service, to show the shape:

```ts
import { query } from "@anthropic-ai/claude-agent-sdk";

export async function reviewStorefront(configPath: string): Promise<string> {
  let result = "";
  for await (const message of query({
    prompt: `Check ${configPath} against docs/launch-checklist.md. List blocking issues first.`,
    options: {
      model: "sonnet",
      allowedTools: ["Read", "Grep", "Glob"],
      maxTurns: 20,
    },
  })) {
    if (message.type === "result" && message.subtype === "success") {
      result = message.result;
    }
  }
  return result;
}
```

Also compare the Azure route: Microsoft Foundry Agent Service and the Microsoft Agent Framework ([agents on Azure](#azure-agents)). They fit well when the agent is mostly a workflow that fetches Azure data. The Claude Agent SDK fits best when the agent needs Claude Code's file, shell and coding tools. See [Chapter 2](#agentic-stack) and [Chapter 5](#agentic-coding).

**What great candidates add:**
- Start with Claude Code headless. Move to the SDK only when you need a real app around the agent (users, an API, saved state, scale).
- The SDK has Claude Code's safety features (permissions, hooks, `can_use_tool` callbacks). So you do not build them again.
- For products, sign in with an API key or a cloud provider, not with one person's Claude subscription.

**Red flags:**
- Building your own agent framework from nothing before trying Claude Code headless.
- Choosing Managed Agents for work that must run on Foundry.
- Not checking where the agent's sandbox runs and what data it can reach.

**Interviewer / CTO follow-up:** *When would ApexBank seriously consider Managed Agents?*

**Answer:** For work that does not need to stay on Foundry and has no regulated data. An example is a helper for developer documentation that uses public material. Rekha and Shweta must also review the terms.

The self-hosted sandbox option changes how data is handled, so test that version first. Until then, the Agent SDK on Container Apps meets every limit the bank has.

Here is the choice as a decision tree:

```mermaid
flowchart TB
  q1{"For developers at their desk<br/>or in CI?"}
  q1 -->|"yes"| cc["Claude Code<br/>interactive or claude -p"]
  q1 -->|"no, an app or a service"| q2{"Needs a loop, files, shell,<br/>permissions or hooks?"}
  q2 -->|"no, one call"| api["Raw Messages API"]
  q2 -->|"yes"| q3{"Must data stay in Azure,<br/>with every call through the gateway?"}
  q3 -->|"yes"| sdk["Claude Agent SDK<br/>you host it"]
  q3 -->|"no, and the terms fit"| q4{"Want no hosting at all?"}
  q4 -->|"yes"| ma["Claude Managed Agents<br/>beta"]
  q4 -->|"no"| sdk
```

**Interviewer / CTO follow-up:** *Vikram asks: "Can't we just build the internal tool on the raw Messages API?"*

**Answer:** You can. For a single call (classify this, summarise that) you should, because it is simpler. But once the tool needs a loop, file access, shell commands, permissions and hooks, you would be rebuilding the Agent SDK badly. Use the raw API for one-call tasks and the SDK for agents.

---

## Rapid-fire round

These are quick questions with one-line answers. Use them to warm up before an interview.

| Question | One-line answer |
|---|---|
| Flag that caps spend on a headless run? | `--max-budget-usd` |
| Flag that enforces a result shape? | `--json-schema` |
| What does `--bare` skip? | Hooks, skills, MCP servers and `CLAUDE.md` |
| Default trigger phrase for the GitHub Action? | `@claude` |
| Official Claude Code integration for Azure Pipelines? | None. Run the CLI headless yourself |
| Can a headless run complete MCP OAuth? | No. Use tokens prepared in advance or a local identity |
| What may a self-healing agent never edit? | Tests, pipeline definitions and migrations |
| Better than coverage for test quality? | Mutation testing |
| Why run each eval task several times? | Agent results change between runs. Reliability needs repeats |
| How do you trust an LLM judge? | Check it against scores from people |
| The four DORA metrics? | Deployment frequency, lead time, change failure rate, failed-deployment recovery time |
| A vanity metric to avoid? | Percentage of code written by AI |
| APIM policy for per-team token limits? | `llm-token-limit` |
| Azure command that previews infrastructure changes? | `az deployment group what-if` |
| Is Managed Agents available on Foundry? | No |

## Summary

- Decide tools, turns, budget and timeout before a headless run starts.
- Agents do the routine review, while people own purpose, design and the merge.
- Protect tests from being edited just to turn a build green.
- Take a baseline and judge results, not lines of code or number of prompts.
- Let agents draft and explain, and let people approve changes to production.

## Next steps

- [Interview bank · Tier 3, enterprise platform, security, governance and cost](#agentic-interview-tier3)
- [Chapter 6 · Testing, self-healing builds and agentic code review](#agentic-testing-review)
- [Chapter 12 · Evaluating agents and measuring quality](#agentic-evals)

## Sources

- Claude Code documentation, https://code.claude.com/docs. Topics: headless mode and CLI reference, GitHub Actions, GitLab CI/CD, Code Review, settings, permissions, hooks, skills and subagents. Also MCP, Microsoft Foundry setup, costs and OpenTelemetry monitoring.
- Claude Developer Platform documentation, https://platform.claude.com/docs: Claude Agent SDK (Python and TypeScript), Claude Managed Agents, models and pricing.
- `anthropics/claude-code-action` on GitHub, https://github.com/anthropics/claude-code-action: inputs and examples.
- Model Context Protocol specification, version 2025-11-25, https://modelcontextprotocol.io.
- Microsoft Learn, https://learn.microsoft.com. Topics: Claude in Microsoft Foundry, and Azure Pipelines (YAML schema, workload identity service connections, environments and approvals, test analytics). Also Azure DevOps MCP Server, and Azure API Management `llm-token-limit` and `llm-emit-token-metric` policies. Also Bicep and deployment what-if, Azure Container Apps revisions and traffic splitting. Also Azure SRE Agent, Microsoft Foundry Agent Service and Cost Management budgets.
- GitHub Docs, https://docs.github.com: workflow permissions, OpenID Connect with Azure, environments and required reviewers, events that trigger workflows (fork pull requests and secrets).
- DORA research, https://dora.dev: the four key metrics and research on AI-assisted software development.
- Nicole Forsgren and others, "The SPACE of Developer Productivity", ACM Queue (2021).
- Stryker Mutator, https://stryker-mutator.io; PIT mutation testing, https://pitest.org; Playwright, https://playwright.dev.
- OWASP Top 10 for LLM Applications, https://genai.owasp.org.

**Next:** [Interview bank · Tier 3, enterprise platform, security, governance and cost](#agentic-interview-tier3). **Earlier:** [Tier 1, agentic workflows, context and MCP](#agentic-interview-tier1).
